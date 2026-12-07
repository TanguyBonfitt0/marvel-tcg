import { NextResponse } from 'next/server';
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
    rawJoinedCard: JoinedCardStats | JoinedCardStats[] | null | undefined
): CardRarity {
    const cardData = Array.isArray(rawJoinedCard)
        ? rawJoinedCard[0]
        : rawJoinedCard;
    if (cardData) {
        return normalizeCardRarity(cardData.rarity, cardData);
    }
    const catalogFallback = MARVEL_CARD_BY_ID.get(cardId);
    if (catalogFallback) {
        return normalizeCardRarity(catalogFallback.rarity, catalogFallback);
    }
    return 'common';
}

export async function POST(request: Request) {
    try {
        const body = await request.json().catch(() => ({}));
        const mode = body.mode as
            | 'single'
            | 'all-duplicates'
            | 'by-rarities'
            | undefined;
        const cardId = body.cardId as number | undefined;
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

        const admin = hasServiceRoleKey()
            ? createAdminSupabaseClient()
            : supabase;
        if (hasServiceRoleKey()) {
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

        // Récupérer l'inventaire avec la rareté et les stats réelles des cartes en BDD
        const { data: userCards, error: invError } = await admin
            .from('user_cards')
            .select(
                'id, card_id, quantity, card:cards(rarity, intelligence, strength, speed, durability, power, combat)'
            )
            .eq('user_id', user.id)
            .gt('quantity', 1)
            .range(0, 4999);

        if (invError) throw invError;

        let earnedCredits = 0;
        let recycledCount = 0;
        const recycledByRarity: Partial<Record<CardRarity, number>> = {};

        if (mode === 'single') {
            if (!cardId) {
                return NextResponse.json(
                    { error: 'cardId manquant.' },
                    { status: 400 }
                );
            }
            const target = (userCards || []).find(
                (row) => row.card_id === cardId
            );
            if (!target || target.quantity <= 1) {
                return NextResponse.json(
                    { error: 'Aucun doublon disponible pour cette carte.' },
                    { status: 400 }
                );
            }

            const rarity = resolveRowRarity(
                target.card_id,
                target.card as JoinedCardStats | JoinedCardStats[] | null
            );
            earnedCredits = RECYCLE_VALUES[rarity];
            recycledCount = 1;
            recycledByRarity[rarity] = 1;

            const { error: updErr } = await admin
                .from('user_cards')
                .update({ quantity: target.quantity - 1 })
                .eq('id', target.id)
                .eq('user_id', user.id);
            if (updErr) throw updErr;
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

            const targetRowIds: number[] = [];

            for (const row of userCards || []) {
                const duplicates = row.quantity - 1;
                if (duplicates <= 0) continue;

                const rarity = resolveRowRarity(
                    row.card_id,
                    row.card as JoinedCardStats | JoinedCardStats[] | null
                );

                if (allowedRarities && !allowedRarities.has(rarity)) {
                    continue;
                }

                earnedCredits += duplicates * RECYCLE_VALUES[rarity];
                recycledCount += duplicates;
                recycledByRarity[rarity] =
                    (recycledByRarity[rarity] || 0) + duplicates;
                targetRowIds.push(row.id);
            }

            // Mise à jour groupée rapide en base (conserve 1 exemplaire dans l'album)
            const CHUNK_SIZE = 200;
            for (let i = 0; i < targetRowIds.length; i += CHUNK_SIZE) {
                const batchIds = targetRowIds.slice(i, i + CHUNK_SIZE);
                const { error: batchErr } = await admin
                    .from('user_cards')
                    .update({ quantity: 1 })
                    .in('id', batchIds)
                    .eq('user_id', user.id);
                if (batchErr) throw batchErr;
            }
        } else {
            return NextResponse.json(
                { error: 'Mode invalide.' },
                { status: 400 }
            );
        }

        if (recycledCount === 0) {
            return NextResponse.json(
                {
                    error: 'Aucun doublon correspondant aux raretés sélectionnées.',
                },
                { status: 400 }
            );
        }

        const newCredits = profile.credits + earnedCredits;

        const { error: profErr } = await admin
            .from('profiles')
            .update({ credits: newCredits })
            .eq('id', user.id);
        if (profErr) throw profErr;

        return NextResponse.json({
            recycledCount,
            earnedCredits,
            credits: newCredits,
            recycledByRarity,
        });
    } catch (err) {
        console.error('Erreur /api/recycle:', err);
        return NextResponse.json(
            { error: 'Erreur serveur lors du recyclage.' },
            { status: 500 }
        );
    }
}