import { NextRequest, NextResponse } from 'next/server';
import { MARVEL_CARD_BY_ID } from '@/lib/marvel-catalog';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { countCardOccurrences, enrichTradeOffer } from '@/lib/trade-helpers';
import { createTradeRecord, listStoredTrades } from '@/lib/trades-store';
import {
    PlayerProfile,
    PublicPlayerInventoryItem,
    TradeOffer,
} from '@/types/tcg';

const MAX_CARDS_PER_SIDE = 3;
const MAX_ACTIVE_TRADES_PER_USER = 10;

function parseCardIdList(raw: unknown): number[] | null {
    if (!Array.isArray(raw)) return null;
    if (raw.length < 1 || raw.length > MAX_CARDS_PER_SIDE) return null;

    const cleaned: number[] = [];
    for (const item of raw) {
        const num = Number(item);
        if (!Number.isInteger(num) || !MARVEL_CARD_BY_ID.has(num)) {
            return null;
        }
        cleaned.push(num);
    }
    return cleaned;
}

export async function GET(request: NextRequest) {
    try {
        if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
            return NextResponse.json({
                configured: false,
                pendingTrades: [],
                historyTrades: [],
                incomingPendingCount: 0,
                viewerId: null,
                viewerProfile: null,
                viewerInventory: [],
            });
        }

        const summaryOnly =
            request.nextUrl.searchParams.get('summaryOnly') === '1';

        const supabase = await createServerSupabaseClient();
        const {
            data: { user },
        } = await supabase.auth.getUser();
        const viewerId = user?.id ?? null;

        const admin = createAdminSupabaseClient();

        if (summaryOnly) {
            if (!viewerId) {
                return NextResponse.json({
                    configured: true,
                    incomingPendingCount: 0,
                });
            }
            const { pending } = await listStoredTrades(admin);
            const incomingPendingCount = pending.filter(
                (t) => t.status === 'pending' && t.receiverId === viewerId
            ).length;

            return NextResponse.json({
                configured: true,
                incomingPendingCount,
            });
        }

        let viewerProfile: PlayerProfile | null = null;
        const viewerOwnedMap = new Map<number, number>();
        const viewerInventory: PublicPlayerInventoryItem[] = [];

        const [{ pending, history }] = await Promise.all([
            listStoredTrades(admin),
            (async () => {
                if (!viewerId) return;
                const [{ data: prof }, { data: invRows }] = await Promise.all([
                    admin
                        .from('profiles')
                        .select('*')
                        .eq('id', viewerId)
                        .single(),
                    admin
                        .from('user_cards')
                        .select('card_id, quantity')
                        .eq('user_id', viewerId)
                        .gt('quantity', 0),
                ]);

                if (prof) viewerProfile = prof as PlayerProfile;
                for (const row of invRows || []) {
                    viewerOwnedMap.set(row.card_id, row.quantity);
                    viewerInventory.push({
                        cardId: row.card_id,
                        quantity: row.quantity,
                    });
                }
            })(),
        ]);

        // Visibilité :
        // - Les annonces publiques (`receiverId === null`) sont visibles par tous.
        // - Les offres directes (`receiverId !== null`) sont visibles par l'expéditeur et le destinataire.
        const visiblePending = pending
            .filter(
                (t) =>
                    t.receiverId === null ||
                    (viewerId !== null &&
                        (t.senderId === viewerId || t.receiverId === viewerId))
            )
            .map((t) => enrichTradeOffer(t, viewerId, viewerOwnedMap));

        const visibleHistory = history
            .filter(
                (t) =>
                    t.receiverId === null ||
                    (viewerId !== null &&
                        (t.senderId === viewerId ||
                            t.receiverId === viewerId ||
                            t.acceptedById === viewerId))
            )
            .map((t) => enrichTradeOffer(t, viewerId, viewerOwnedMap));

        const incomingPendingCount = viewerId
            ? visiblePending.filter((t) => t.receiverId === viewerId).length
            : 0;

        return NextResponse.json({
            configured: true,
            pendingTrades: visiblePending,
            historyTrades: visibleHistory,
            incomingPendingCount,
            viewerId,
            viewerProfile,
            viewerInventory,
        });
    } catch (err) {
        console.error('Erreur GET /api/trades:', err);
        return NextResponse.json(
            { error: 'Impossible de charger les offres d’échange.' },
            { status: 500 }
        );
    }
}

export async function POST(request: Request) {
    try {
        if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
            return NextResponse.json(
                { error: 'Supabase non configuré sur ce serveur.' },
                { status: 503 }
            );
        }

        const body = await request.json().catch(() => ({}));
        const offeredCardIds = parseCardIdList(body.offeredCardIds);
        const requestedCardIds = parseCardIdList(body.requestedCardIds);
        const rawReceiverId =
            typeof body.receiverId === 'string' && body.receiverId.trim()
                ? body.receiverId.trim()
                : null;
        const rawMessage =
            typeof body.message === 'string' && body.message.trim()
                ? body.message.trim().slice(0, 90)
                : null;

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

        if (rawReceiverId && rawReceiverId === user.id) {
            return NextResponse.json(
                { error: 'Tu ne peux pas t’envoyer une offre à toi-même.' },
                { status: 400 }
            );
        }

        const admin = createAdminSupabaseClient();

        const [{ data: senderProfile }, { data: senderCards }, { pending }] =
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
                    .gt('quantity', 0),
                listStoredTrades(admin),
            ]);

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

        const senderOwnedMap = new Map<number, number>();
        for (const row of senderCards || []) {
            senderOwnedMap.set(row.card_id, row.quantity);
        }

        const offeredCounts = countCardOccurrences(offeredCardIds);
        for (const [cardId, neededQty] of offeredCounts.entries()) {
            const ownedQty = senderOwnedMap.get(cardId) || 0;
            if (ownedQty < neededQty) {
                const cardName = MARVEL_CARD_BY_ID.get(cardId)?.name || `#${cardId}`;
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
                        .gt('quantity', 0),
                ]);

            if (!receiverProf) {
                return NextResponse.json(
                    { error: 'Le joueur destinataire est introuvable.' },
                    { status: 404 }
                );
            }
            receiverUsername = receiverProf.username || 'Agent';

            const receiverOwnedMap = new Map<number, number>();
            for (const row of receiverCards || []) {
                receiverOwnedMap.set(row.card_id, row.quantity);
            }

            const reqCounts = countCardOccurrences(requestedCardIds);
            for (const [cardId, neededQty] of reqCounts.entries()) {
                if ((receiverOwnedMap.get(cardId) || 0) < neededQty) {
                    const cardName =
                        MARVEL_CARD_BY_ID.get(cardId)?.name || `#${cardId}`;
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
            trade: enrichTradeOffer(newOffer, user.id, senderOwnedMap),
        });
    } catch (err) {
        console.error('Erreur POST /api/trades:', err);
        return NextResponse.json(
            { error: 'Erreur serveur lors de la création de l’offre.' },
            { status: 500 }
        );
    }
}
