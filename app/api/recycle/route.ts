import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
    MARVEL_CARD_BY_ID,
    normalizeCardRarity,
} from '@/lib/marvel-catalog';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
    createAdminSupabaseClient,
    hasServiceRoleKey,
} from '@/lib/supabase/admin';
import { repairDuplicateCardsInSupabase } from '@/lib/server-cards';
import {
    assertSameOrigin,
    checkRateLimit,
    rateLimitResponse,
    readJsonBodyWithLimit,
    withResourceLock,
} from '@/lib/security';
import { RECYCLE_VALUES } from '@/services/tcg-config';
import { CardRarity } from '@/types/tcg';

const ALL_VALID_RARITIES: ReadonlySet<CardRarity> = new Set<CardRarity>([
    'common',
    'rare',
    'epic',
    'legendary',
    'mythic',
]);

interface JoinedCardStats {
    rarity?: unknown;
    intelligence?: number;
    strength?: number;
    speed?: number;
    durability?: number;
    power?: number;
    combat?: number;
}

function resolveRowRarity(
    cardId: number,
    rawJoinedCard: JoinedCardStats | JoinedCardStats[] | null | undefined,
    isBuilding: boolean
): CardRarity {
    const cardData = Array.isArray(rawJoinedCard)
        ? rawJoinedCard[0]
        : rawJoinedCard;
    if (cardData) {
        return normalizeCardRarity(cardData.rarity, cardData);
    }
    if (!isBuilding) {
        const catalogFallback = MARVEL_CARD_BY_ID.get(cardId);
        if (catalogFallback) {
            return normalizeCardRarity(catalogFallback.rarity, catalogFallback);
        }
    }
    return 'common';
}

/**
 * Crédite un joueur de manière atomique via CAS (jusqu'à 3 tentatives en cas de concurrence).
 */
async function addCreditsAtomically(
    admin: SupabaseClient,
    userId: string,
    delta: number
): Promise<number> {
    for (let attempt = 0; attempt < 3; attempt++) {
        const { data: prof, error: readErr } = await admin
            .from('profiles')
            .select('credits')
            .eq('id', userId)
            .single();
        if (readErr || !prof) throw readErr || new Error('Profil introuvable.');

        const currentCredits = Number(prof.credits) || 0;
        const nextCredits = currentCredits + delta;

        const { data: updated, error: updErr } = await admin
            .from('profiles')
            .update({ credits: nextCredits })
            .eq('id', userId)
            .eq('credits', currentCredits)
            .select('credits')
            .maybeSingle();

        if (updErr) throw updErr;
        if (updated) {
            return Number(updated.credits);
        }
    }
    throw new Error('Conflit concurrent persistant lors du crédit du profil.');
}

export async function POST(request: Request) {
    try {
        const csrfErr = assertSameOrigin(request);
        if (csrfErr) return csrfErr;

        const parsedBody = await readJsonBodyWithLimit(request, 8_192);
        if (!parsedBody.ok) return parsedBody.response;
        const body = parsedBody.data;
        const mode = body.mode as
            | 'single'
            | 'all-duplicates'
            | 'by-rarities'
            | undefined;
        const isBuilding = body.cardType === 'building';
        const cardId =
            body.cardId !== undefined ? Number(body.cardId) : undefined;
        const rawRarities = Array.isArray(body.rarities)
            ? (body.rarities as unknown[])
            : undefined;

        const supabase = await createServerSupabaseClient();
        const {
            data: { user },
            error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) {
            return NextResponse.json(
                { error: 'Non authentifié.' },
                { status: 401 }
            );
        }

        const rate = checkRateLimit('recycle', user.id, 15, 60_000);
        if (!rate.allowed) {
            return rateLimitResponse(rate.retryAfterSeconds);
        }

        const useServiceRole = hasServiceRoleKey();
        if (!useServiceRole && process.env.NODE_ENV === 'production') {
            return NextResponse.json(
                {
                    error: 'Service de forge temporairement indisponible (clé serveur requise).',
                },
                { status: 503 }
            );
        }

        const admin = useServiceRole ? createAdminSupabaseClient() : supabase;

        return await withResourceLock(`economy:${user.id}`, async () => {
            if (useServiceRole && !isBuilding) {
                await repairDuplicateCardsInSupabase(admin);
            }

            const { data: profile } = await admin
                .from('profiles')
                .select('credits')
                .eq('id', user.id)
                .single();

            if (!profile) {
                return NextResponse.json(
                    { error: 'Profil introuvable.' },
                    { status: 404 }
                );
            }

            const inventoryTable = isBuilding ? 'user_buildings' : 'user_cards';
            const fkColumn = isBuilding ? 'building_id' : 'card_id';
            const joinSelect = isBuilding
                ? 'id, building_id, quantity, card:buildings(rarity, intelligence, strength, speed, durability, power, combat)'
                : 'id, card_id, quantity, card:cards(rarity, intelligence, strength, speed, durability, power, combat)';

            const { data: rawUserCards, error: invError } = await admin
                .from(inventoryTable)
                .select(joinSelect)
                .eq('user_id', user.id)
                .gt('quantity', 1)
                .range(0, 4999);

            if (invError) throw invError;

            interface NormalizedInvRow {
                id: string | number;
                itemId: number;
                quantity: number;
                card: JoinedCardStats | JoinedCardStats[] | null;
            }

            const userCards: NormalizedInvRow[] = (
                (rawUserCards || []) as unknown as Array<
                    Record<string, unknown>
                >
            ).map((row) => ({
                id: row.id as string | number,
                itemId: Number(row[fkColumn]),
                quantity: Number(row.quantity) || 0,
                card: (row.card ?? null) as
                    | JoinedCardStats
                    | JoinedCardStats[]
                    | null,
            }));

            let earnedCredits = 0;
            let recycledCount = 0;
            const recycledByRarity: Partial<Record<CardRarity, number>> = {};

            if (mode === 'single') {
                const minValidId = isBuilding ? 0 : 1;
                if (
                    cardId === undefined ||
                    !Number.isInteger(cardId) ||
                    cardId < minValidId
                ) {
                    return NextResponse.json(
                        { error: 'cardId invalide.' },
                        { status: 400 }
                    );
                }
                const target = userCards.find((row) => row.itemId === cardId);
                if (!target || target.quantity <= 1) {
                    return NextResponse.json(
                        { error: 'Aucun doublon disponible pour cette carte.' },
                        { status: 400 }
                    );
                }

                // Décrément atomique avec CAS exact sur quantity
                const { data: updatedRow, error: updErr } = await admin
                    .from(inventoryTable)
                    .update({ quantity: target.quantity - 1 })
                    .eq('id', target.id)
                    .eq('user_id', user.id)
                    .eq('quantity', target.quantity)
                    .gt('quantity', 1)
                    .select('id')
                    .maybeSingle();

                if (updErr) throw updErr;
                if (!updatedRow) {
                    return NextResponse.json(
                        {
                            error: 'Ce doublon vient déjà d’être forgé ou modifié.',
                        },
                        { status: 409 }
                    );
                }

                const rarity = resolveRowRarity(
                    target.itemId,
                    target.card,
                    isBuilding
                );
                earnedCredits = RECYCLE_VALUES[rarity];
                recycledCount = 1;
                recycledByRarity[rarity] = 1;
            } else if (mode === 'all-duplicates' || mode === 'by-rarities') {
                let allowedRarities: Set<CardRarity> | null = null;

                if (mode === 'by-rarities' || rawRarities !== undefined) {
                    const parsed = (rawRarities || []).filter(
                        (r): r is CardRarity =>
                            typeof r === 'string' &&
                            ALL_VALID_RARITIES.has(r as CardRarity)
                    );
                    if (parsed.length === 0) {
                        return NextResponse.json(
                            {
                                error: 'Sélectionne au moins une rareté à forger.',
                            },
                            { status: 400 }
                        );
                    }
                    allowedRarities = new Set(parsed);
                }

                interface CandidateRow {
                    id: string | number;
                    quantity: number;
                    duplicates: number;
                    rarity: CardRarity;
                }

                const candidateById = new Map<string, CandidateRow>();
                const idsByQuantity = new Map<number, Array<string | number>>();

                for (const row of userCards) {
                    const duplicates = row.quantity - 1;
                    if (duplicates <= 0) continue;

                    const rarity = resolveRowRarity(
                        row.itemId,
                        row.card,
                        isBuilding
                    );

                    if (allowedRarities && !allowedRarities.has(rarity)) {
                        continue;
                    }

                    candidateById.set(String(row.id), {
                        id: row.id,
                        quantity: row.quantity,
                        duplicates,
                        rarity,
                    });

                    const bucket = idsByQuantity.get(row.quantity) || [];
                    bucket.push(row.id);
                    idsByQuantity.set(row.quantity, bucket);
                }

                if (candidateById.size === 0) {
                    return NextResponse.json(
                        {
                            error: 'Aucun doublon correspondant aux raretés sélectionnées.',
                        },
                        { status: 400 }
                    );
                }

                // Mise à jour CAS groupée par quantité exacte : seuls les doublons réellement consommés sont crédités
                const CHUNK_SIZE = 200;
                for (const [qty, rowIds] of idsByQuantity.entries()) {
                    for (let i = 0; i < rowIds.length; i += CHUNK_SIZE) {
                        const batchIds = rowIds.slice(i, i + CHUNK_SIZE);
                        const { data: updatedRows, error: batchErr } =
                            await admin
                                .from(inventoryTable)
                                .update({ quantity: 1 })
                                .in('id', batchIds)
                                .eq('user_id', user.id)
                                .eq('quantity', qty)
                                .select('id');

                        if (batchErr) throw batchErr;

                        for (const updated of updatedRows || []) {
                            const meta = candidateById.get(String(updated.id));
                            if (!meta) continue;
                            earnedCredits +=
                                meta.duplicates * RECYCLE_VALUES[meta.rarity];
                            recycledCount += meta.duplicates;
                            recycledByRarity[meta.rarity] =
                                (recycledByRarity[meta.rarity] || 0) +
                                meta.duplicates;
                        }
                    }
                }

                if (recycledCount === 0) {
                    return NextResponse.json(
                        {
                            error: 'Opération concurrente détectée : ces doublons ont déjà été forgés.',
                        },
                        { status: 409 }
                    );
                }
            } else {
                return NextResponse.json(
                    { error: 'Mode invalide.' },
                    { status: 400 }
                );
            }

            const newCredits = await addCreditsAtomically(
                admin,
                user.id,
                earnedCredits
            );

            return NextResponse.json({
                recycledCount,
                earnedCredits,
                credits: newCredits,
                recycledByRarity,
            });
        });
    } catch (err) {
        console.error('Erreur /api/recycle:', err);
        return NextResponse.json(
            { error: 'Erreur serveur lors du recyclage.' },
            { status: 500 }
        );
    }
}