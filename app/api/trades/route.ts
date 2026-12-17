import { NextRequest, NextResponse } from 'next/server';
import { MARVEL_CARD_BY_ID } from '@/lib/marvel-catalog';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
    createAdminSupabaseClient,
    hasServiceRoleKey,
} from '@/lib/supabase/admin';
import { fetchLiveCatalogCards } from '@/lib/server-cards';
import { getHiddenDirectoryUserIds } from '@/lib/rgpd-server';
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
import {
    countCardOccurrences,
    deduplicateInventoryItems,
    enrichTradeOffer,
} from '@/lib/trade-helpers';
import { createTradeRecord, listStoredTrades } from '@/lib/trades-store';
import {
    MarvelCard,
    PlayerProfile,
    PublicPlayerInventoryItem,
    TradeOffer,
} from '@/types/tcg';

export const dynamic = 'force-dynamic';

const MAX_CARDS_PER_SIDE = 3;
const MAX_ACTIVE_TRADES_PER_USER = 10;

const NO_STORE_HEADERS = NO_STORE_SECURITY_HEADERS;

function parseCardIdList(
    raw: unknown,
    validCardMap: ReadonlyMap<number, MarvelCard>
): number[] | null {
    if (!Array.isArray(raw)) return null;
    if (raw.length < 1 || raw.length > MAX_CARDS_PER_SIDE) return null;

    const cleaned: number[] = [];
    for (const item of raw) {
        const num = Number(item);
        if (
            !Number.isInteger(num) ||
            (!validCardMap.has(num) && !MARVEL_CARD_BY_ID.has(num))
        ) {
            return null;
        }
        cleaned.push(num);
    }
    return cleaned;
}

export async function GET(request: NextRequest) {
    try {
        const ip = getClientIp(request);
        const rate = checkRateLimit('trades-read', ip, 60, 60_000);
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
                { error: 'Authentification requise pour accéder aux échanges.' },
                { status: 401, headers: NO_STORE_HEADERS }
            );
        }

        const viewerId = user.id;
        const summaryOnly =
            request.nextUrl.searchParams.get('summaryOnly') === '1';
        const omitCatalog =
            request.nextUrl.searchParams.get('omitCatalog') === '1';

        if (!hasServiceRoleKey()) {
            return NextResponse.json(
                { error: 'Service d’échanges temporairement indisponible.' },
                { status: 503, headers: NO_STORE_HEADERS }
            );
        }

        const admin = createAdminSupabaseClient();

        if (summaryOnly) {
            const { pending } = await listStoredTrades(admin);
            const incomingPendingCount = pending.filter(
                (t) => t.status === 'pending' && t.receiverId === viewerId
            ).length;

            return NextResponse.json(
                {
                    configured: true,
                    incomingPendingCount,
                },
                { headers: NO_STORE_HEADERS }
            );
        }

        let viewerProfile: PlayerProfile | null = null;
        let rawViewerInventory: PublicPlayerInventoryItem[] = [];

        const [{ cards: catalogCards, cardMap }, { pending, history }] =
            await Promise.all([
                fetchLiveCatalogCards(admin),
                listStoredTrades(admin),
                (async () => {
                    const [{ data: prof }, { data: invRows }] =
                        await Promise.all([
                            admin
                                .from('profiles')
                                .select('*')
                                .eq('id', viewerId)
                                .single(),
                            admin
                                .from('user_cards')
                                .select('id, card_id, quantity')
                                .eq('user_id', viewerId)
                                .gt('quantity', 0)
                                .order('card_id', { ascending: true })
                                .range(0, 4999),
                        ]);

                    if (prof) viewerProfile = prof as PlayerProfile;
                    rawViewerInventory = (invRows || []).map((row) => ({
                        cardId: row.card_id,
                        quantity: row.quantity,
                    }));
                })(),
            ]);

        const viewerInventory = deduplicateInventoryItems(
            rawViewerInventory,
            cardMap
        );
        const viewerOwnedMap = new Map<number, number>();
        for (const item of viewerInventory) {
            viewerOwnedMap.set(item.cardId, item.quantity);
        }

        // Offres en cours : marché public + offres directes impliquant l'utilisateur connecté
        const visiblePending = pending
            .filter(
                (t) =>
                    t.receiverId === null ||
                    t.senderId === viewerId ||
                    t.receiverId === viewerId
            )
            .map((t) => enrichTradeOffer(t, viewerId, viewerOwnedMap, cardMap));

        // Historique strictement privé : uniquement les échanges auxquels le joueur a participé
        const visibleHistory = history
            .filter(
                (t) =>
                    t.senderId === viewerId ||
                    t.receiverId === viewerId ||
                    t.acceptedById === viewerId
            )
            .map((t) => enrichTradeOffer(t, viewerId, viewerOwnedMap, cardMap));

        const incomingPendingCount = visiblePending.filter(
            (t) => t.receiverId === viewerId
        ).length;

        return NextResponse.json(
            {
                configured: true,
                pendingTrades: visiblePending,
                historyTrades: visibleHistory,
                incomingPendingCount,
                ...(omitCatalog ? {} : { catalogCards }),
                viewerId,
                viewerProfile,
                viewerInventory,
            },
            { headers: NO_STORE_HEADERS }
        );
    } catch (err) {
        console.error('Erreur GET /api/trades:', err);
        return NextResponse.json(
            { error: 'Impossible de charger les offres d’échange.' },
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
                    error: 'Service d’échanges temporairement indisponible.',
                },
                { status: 503, headers: NO_STORE_HEADERS }
            );
        }

        const parsedBody = await readJsonBodyWithLimit(request, 16_384);
        if (!parsedBody.ok) return parsedBody.response;
        const body = parsedBody.data;

        const rawReceiverId =
            typeof body.receiverId === 'string' && body.receiverId.trim()
                ? body.receiverId.trim()
                : null;
        if (rawReceiverId && !isValidUuid(rawReceiverId)) {
            return NextResponse.json(
                { error: 'Identifiant du joueur destinataire invalide.' },
                { status: 400 }
            );
        }

        const rawMessage =
            typeof body.message === 'string' && body.message.trim()
                ? body.message.trim().slice(0, 90)
                : null;

        const supabase = await createServerSupabaseClient();
        const {
            data: { user },
            error: authErr,
        } = await supabase.auth.getUser();

        if (authErr || !user) {
            return NextResponse.json(
                { error: 'Tu dois être connecté pour proposer un échange.' },
                { status: 401 }
            );
        }

        const rate = checkRateLimit('trade-create', user.id, 15, 60_000);
        if (!rate.allowed) {
            return rateLimitResponse(rate.retryAfterSeconds);
        }

        if (rawReceiverId && rawReceiverId === user.id) {
            return NextResponse.json(
                { error: 'Tu ne peux pas t’envoyer une offre à toi-même.' },
                { status: 400 }
            );
        }

        const admin = createAdminSupabaseClient();

        return await withResourceLock(`trade-create:${user.id}`, async () => {
            const [
                { cardMap },
                { data: senderProfile },
                { data: senderCards },
                { pending },
            ] = await Promise.all([
                fetchLiveCatalogCards(admin),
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
                listStoredTrades(admin),
            ]);

            const offeredCardIds = parseCardIdList(
                body.offeredCardIds,
                cardMap
            );
            const requestedCardIds = parseCardIdList(
                body.requestedCardIds,
                cardMap
            );

            if (!offeredCardIds || !requestedCardIds) {
                return NextResponse.json(
                    {
                        error: `Sélectionne entre 1 et ${MAX_CARDS_PER_SIDE} cartes valides de chaque côté.`,
                    },
                    { status: 400 }
                );
            }

            const offeredSet = new Set(offeredCardIds);
            if (requestedCardIds.some((id) => offeredSet.has(id))) {
                return NextResponse.json(
                    {
                        error: 'Impossible de proposer et de demander la même carte dans un échange.',
                    },
                    { status: 400 }
                );
            }

            if (!senderProfile) {
                return NextResponse.json(
                    { error: 'Profil joueur introuvable.' },
                    { status: 404 }
                );
            }

            const userActiveTrades = pending.filter(
                (t) => t.senderId === user.id && t.status === 'pending'
            );
            if (userActiveTrades.length >= MAX_ACTIVE_TRADES_PER_USER) {
                return NextResponse.json(
                    {
                        error: `Tu as déjà ${MAX_ACTIVE_TRADES_PER_USER} offres actives en attente. Annule-en une avant d'en créer une nouvelle.`,
                    },
                    { status: 400 }
                );
            }

            const cleanSenderInv = deduplicateInventoryItems(
                (senderCards || []).map((r) => ({
                    cardId: r.card_id,
                    quantity: r.quantity,
                })),
                cardMap
            );
            const senderOwnedMap = new Map<number, number>();
            for (const item of cleanSenderInv) {
                senderOwnedMap.set(item.cardId, item.quantity);
            }

            const offeredCounts = countCardOccurrences(offeredCardIds);
            for (const [cardId, neededQty] of offeredCounts.entries()) {
                const ownedQty = senderOwnedMap.get(cardId) || 0;
                if (ownedQty < neededQty) {
                    const cardName = cardMap.get(cardId)?.name || `#${cardId}`;
                    return NextResponse.json(
                        {
                            error: `Quantité insuffisante pour proposer ${cardName} (${ownedQty}/${neededQty}).`,
                        },
                        { status: 400 }
                    );
                }
            }

            let receiverUsername: string | null = null;
            if (rawReceiverId) {
                // Respect RGPD Art. 21 : empêcher tout oracle d'inventaire/pseudo sur un profil masqué
                const hiddenUserIds = await getHiddenDirectoryUserIds(admin);
                if (hiddenUserIds.has(rawReceiverId)) {
                    return NextResponse.json(
                        { error: 'Le joueur destinataire est introuvable.' },
                        { status: 404 }
                    );
                }

                const [{ data: receiverProf }, { data: receiverCards }] =
                    await Promise.all([
                        admin
                            .from('profiles')
                            .select('id, username')
                            .eq('id', rawReceiverId)
                            .single(),
                        admin
                            .from('user_cards')
                            .select('card_id, quantity')
                            .eq('user_id', rawReceiverId)
                            .gt('quantity', 0)
                            .range(0, 4999),
                    ]);

                if (!receiverProf) {
                    return NextResponse.json(
                        { error: 'Le joueur destinataire est introuvable.' },
                        { status: 404 }
                    );
                }
                receiverUsername = receiverProf.username || 'Agent';

                const cleanReceiverInv = deduplicateInventoryItems(
                    (receiverCards || []).map((r) => ({
                        cardId: r.card_id,
                        quantity: r.quantity,
                    })),
                    cardMap
                );
                const receiverOwnedMap = new Map<number, number>();
                for (const item of cleanReceiverInv) {
                    receiverOwnedMap.set(item.cardId, item.quantity);
                }

                const reqCounts = countCardOccurrences(requestedCardIds);
                for (const [cardId, neededQty] of reqCounts.entries()) {
                    if ((receiverOwnedMap.get(cardId) || 0) < neededQty) {
                        const cardName =
                            cardMap.get(cardId)?.name || `#${cardId}`;
                        return NextResponse.json(
                            {
                                error: `${receiverUsername} ne possède pas assez d'exemplaires de ${cardName}.`,
                            },
                            { status: 400 }
                        );
                    }
                }
            }

            const newOffer: TradeOffer = {
                id: crypto.randomUUID(),
                senderId: user.id,
                senderUsername: senderProfile.username || 'Agent',
                receiverId: rawReceiverId,
                receiverUsername,
                offeredCardIds,
                requestedCardIds,
                message: rawMessage,
                status: 'pending',
                createdAt: new Date().toISOString(),
                resolvedAt: null,
                acceptedById: null,
                acceptedByUsername: null,
            };

            await createTradeRecord(admin, newOffer);

            return NextResponse.json({
                trade: enrichTradeOffer(
                    newOffer,
                    user.id,
                    senderOwnedMap,
                    cardMap
                ),
            });
        });
    } catch (err) {
        console.error('Erreur POST /api/trades:', err);
        return NextResponse.json(
            { error: 'Erreur serveur lors de la création de l’offre.' },
            { status: 500 }
        );
    }
}
