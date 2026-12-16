import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
    createAdminSupabaseClient,
    hasServiceRoleKey,
} from '@/lib/supabase/admin';
import { fetchLiveCatalogCards } from '@/lib/server-cards';
import {
    assertSameOrigin,
    checkRateLimit,
    getClientIp,
    isValidUuid,
    NO_STORE_SECURITY_HEADERS,
    rateLimitResponse,
    readJsonBodyWithLimit,
    withResourceLock,
} from '@/lib/security';
import { deduplicateInventoryItems } from '@/lib/trade-helpers';
import {
    deleteUserArenaDeck,
    listUserArenaDecks,
    saveUserArenaDeck,
} from '@/lib/arena-store';
import {
    countSquadStats,
    validate6CardSquad,
} from '@/services/conquest-engine';
import {
    ArenaDeck,
    MarvelCard,
    PlayableCamp,
    PlayerProfile,
} from '@/types/tcg';

export const dynamic = 'force-dynamic';

const MAX_SAVED_SQUADS_PER_USER = 6;

const NO_STORE_HEADERS = NO_STORE_SECURITY_HEADERS;

export async function GET(request: Request) {
    try {
        const ip = getClientIp(request);
        const rate = checkRateLimit('arena-decks-read', ip, 60, 60_000);
        if (!rate.allowed) {
            return rateLimitResponse(rate.retryAfterSeconds);
        }

        if (!isSupabaseConfigured()) {
            return NextResponse.json(
                { error: 'Service indisponible.' },
                { status: 503, headers: NO_STORE_HEADERS }
            );
        }

        const supabase = await createServerSupabaseClient();
        const {
            data: { user },
            error: authErr,
        } = await supabase.auth.getUser();

        if (authErr || !user) {
            return NextResponse.json(
                { error: 'Authentification requise.' },
                { status: 401, headers: NO_STORE_HEADERS }
            );
        }

        const db = hasServiceRoleKey() ? createAdminSupabaseClient() : supabase;

        const [{ cards: catalogCards, cardMap }, { data: prof }, { data: invRows }, decks] =
            await Promise.all([
                fetchLiveCatalogCards(db),
                db.from('profiles').select('*').eq('id', user.id).single(),
                db
                    .from('user_cards')
                    .select('card_id, quantity')
                    .eq('user_id', user.id)
                    .gt('quantity', 0)
                    .order('card_id', { ascending: true })
                    .range(0, 4999),
                hasServiceRoleKey()
                    ? listUserArenaDecks(createAdminSupabaseClient(), user.id)
                    : Promise.resolve([]),
            ]);

        const cleanInv = deduplicateInventoryItems(
            (invRows || []).map((r) => ({
                cardId: r.card_id,
                quantity: r.quantity,
            })),
            cardMap
        );

        const ownedCollection: Array<{ card: MarvelCard; quantity: number }> =
            [];
        for (const item of cleanInv) {
            const card = cardMap.get(item.cardId);
            if (card) {
                ownedCollection.push({ card, quantity: item.quantity });
            }
        }

        return NextResponse.json(
            {
                configured: true,
                authenticated: true,
                serviceRoleMissing: !hasServiceRoleKey(),
                decks,
                ownedCollection,
                catalogCards,
                viewerProfile: (prof as PlayerProfile) ?? null,
            },
            { headers: NO_STORE_HEADERS }
        );
    } catch (err) {
        console.error('Erreur GET /api/arena/decks:', err);
        return NextResponse.json(
            { error: 'Impossible de charger tes escouades.' },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}

export async function POST(request: Request) {
    try {
        const csrfErr = assertSameOrigin(request);
        if (csrfErr) return csrfErr;

        if (!isSupabaseConfigured() || !hasServiceRoleKey()) {
            return NextResponse.json(
                {
                    error: 'Service d’escouades temporairement indisponible.',
                },
                { status: 503 }
            );
        }

        const parsedBody = await readJsonBodyWithLimit(request, 16_384);
        if (!parsedBody.ok) return parsedBody.response;
        const body = parsedBody.data;

        const rawId =
            typeof body.id === 'string' && body.id.trim()
                ? body.id.trim()
                : null;
        if (rawId && !isValidUuid(rawId)) {
            return NextResponse.json(
                { error: 'Identifiant d’escouade invalide.' },
                { status: 400 }
            );
        }

        const name =
            typeof body.name === 'string' && body.name.trim()
                ? body.name.trim().slice(0, 40)
                : 'Escouade Tactique';
        const camp = body.camp as PlayableCamp;
        const cardIds: number[] = Array.isArray(body.cardIds)
            ? body.cardIds.map(Number)
            : [];

        if (camp !== 'good' && camp !== 'bad') {
            return NextResponse.json(
                {
                    error: 'Camp invalide : seuls Héros (good) et Vilains (bad) sont des camps jouables.',
                },
                { status: 400 }
            );
        }

        const supabase = await createServerSupabaseClient();
        const {
            data: { user },
            error: authErr,
        } = await supabase.auth.getUser();

        if (authErr || !user) {
            return NextResponse.json(
                { error: 'Non authentifié.' },
                { status: 401 }
            );
        }

        const rate = checkRateLimit('arena-decks', user.id, 20, 60_000);
        if (!rate.allowed) {
            return rateLimitResponse(rate.retryAfterSeconds);
        }

        const admin = createAdminSupabaseClient();

        return await withResourceLock(`arena-decks:${user.id}`, async () => {
            const { cardMap } = await fetchLiveCatalogCards(admin);

            const [{ data: prof }, { data: invRows }, existingDecks] =
                await Promise.all([
                    admin
                        .from('profiles')
                        .select('id, username')
                        .eq('id', user.id)
                        .single(),
                    admin
                        .from('user_cards')
                        .select('card_id, quantity')
                        .eq('user_id', user.id)
                        .gt('quantity', 0)
                        .range(0, 4999),
                    listUserArenaDecks(admin, user.id),
                ]);

            const cleanInv = deduplicateInventoryItems(
                (invRows || []).map((r) => ({
                    cardId: r.card_id,
                    quantity: r.quantity,
                })),
                cardMap
            );
            const ownedCardIds = new Set(cleanInv.map((i) => i.cardId));

            const squadCards: MarvelCard[] = [];
            for (const id of cardIds) {
                const card = cardMap.get(id);
                if (!card) {
                    return NextResponse.json(
                        { error: `Carte #${id} introuvable dans le catalogue.` },
                        { status: 400 }
                    );
                }
                squadCards.push(card);
            }

            const validation = validate6CardSquad(
                squadCards,
                camp,
                ownedCardIds
            );
            if (!validation.valid) {
                return NextResponse.json(
                    {
                        error:
                            validation.errors[0] ||
                            'Escouade de 6 cartes invalide.',
                    },
                    { status: 400 }
                );
            }

            const isUpdate =
                rawId !== null && existingDecks.some((d) => d.id === rawId);
            if (!isUpdate && existingDecks.length >= MAX_SAVED_SQUADS_PER_USER) {
                return NextResponse.json(
                    {
                        error: `Maximum ${MAX_SAVED_SQUADS_PER_USER} escouades sauvegardées.`,
                    },
                    { status: 400 }
                );
            }

            const savedDeck: ArenaDeck = {
                id: isUpdate && rawId ? rawId : crypto.randomUUID(),
                userId: user.id,
                username: prof?.username || 'Agent',
                name,
                camp,
                cardIds,
                averageOvr: countSquadStats(squadCards).averageOvr,
                updatedAt: new Date().toISOString(),
            };

            await saveUserArenaDeck(admin, savedDeck);

            return NextResponse.json({ deck: savedDeck });
        });
    } catch (err) {
        console.error('Erreur POST /api/arena/decks:', err);
        return NextResponse.json(
            { error: 'Erreur serveur lors de la sauvegarde de l’escouade.' },
            { status: 500 }
        );
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const csrfErr = assertSameOrigin(request);
        if (csrfErr) return csrfErr;

        const deckId = request.nextUrl.searchParams.get('id');
        if (!deckId || !isValidUuid(deckId)) {
            return NextResponse.json(
                { error: 'ID de l’escouade manquant ou invalide.' },
                { status: 400 }
            );
        }

        if (!isSupabaseConfigured() || !hasServiceRoleKey()) {
            return NextResponse.json(
                { error: 'Non configuré.' },
                { status: 503 }
            );
        }

        const supabase = await createServerSupabaseClient();
        const {
            data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
            return NextResponse.json(
                { error: 'Non authentifié.' },
                { status: 401 }
            );
        }

        const rate = checkRateLimit('arena-decks', user.id, 20, 60_000);
        if (!rate.allowed) {
            return rateLimitResponse(rate.retryAfterSeconds);
        }

        const admin = createAdminSupabaseClient();
        await deleteUserArenaDeck(admin, user.id, deckId);

        return NextResponse.json({ deleted: true });
    } catch (err) {
        console.error('Erreur DELETE /api/arena/decks:', err);
        return NextResponse.json(
            { error: 'Impossible de supprimer l’escouade.' },
            { status: 500 }
        );
    }
}
