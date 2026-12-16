import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { MARVEL_CARD_BY_ID } from '@/lib/marvel-catalog';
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
    isValidUuid,
    rateLimitResponse,
    readJsonBodyWithLimit,
    withResourceLock,
} from '@/lib/security';
import { countCardOccurrences } from '@/lib/trade-helpers';
import {
    claimPendingTradeRecord,
    getPendingTradeById,
    revertClaimedTradeRecord,
} from '@/lib/trades-store';
import { TradeOffer } from '@/types/tcg';

interface UserCardDbRow {
    id: string;
    card_id: number;
    quantity: number;
}

class InventoryConflictError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'InventoryConflictError';
    }
}

/**
 * Phase 1 : Applique toutes les déductions (delta < 0) avec vérification CAS exacte
 * sur `quantity` pour empêcher toute double-dépense multi-instances (ex: forge + échange simultanés).
 * Retourne une fonction de rollback pour restaurer l'inventaire en cas d'échec de l'autre joueur.
 */
async function applyCasDeductions(
    admin: SupabaseClient,
    userId: string,
    existingRows: UserCardDbRow[],
    deltas: Map<number, number>
): Promise<() => Promise<void>> {
    const rowsByCardId = new Map<number, UserCardDbRow[]>();
    for (const row of existingRows) {
        const group = rowsByCardId.get(row.card_id) || [];
        group.push(row);
        rowsByCardId.set(row.card_id, group);
    }

    const rollbackSteps: Array<() => Promise<void>> = [];

    const runRollback = async () => {
        for (let i = rollbackSteps.length - 1; i >= 0; i--) {
            await rollbackSteps[i]().catch(() => undefined);
        }
    };

    try {
        for (const [cardId, delta] of deltas.entries()) {
            if (delta >= 0) continue;
            const group = rowsByCardId.get(cardId) || [];
            const currentTotal = group.reduce(
                (sum, r) => sum + Math.max(0, r.quantity),
                0
            );
            const nextQty = currentTotal + delta;

            if (group.length === 0 || nextQty < 0) {
                throw new InventoryConflictError(
                    `Inventaire insuffisant pour transférer la carte #${cardId}.`
                );
            }

            const [primaryRow, ...extraDuplicateRows] = group;

            for (const extra of extraDuplicateRows) {
                const { data: deletedExtra, error: extraErr } = await admin
                    .from('user_cards')
                    .delete()
                    .eq('id', extra.id)
                    .eq('user_id', userId)
                    .eq('quantity', extra.quantity)
                    .select('id')
                    .maybeSingle();

                if (extraErr) throw extraErr;
                if (!deletedExtra) {
                    throw new InventoryConflictError(
                        `Conflit concurrent détecté sur la carte #${cardId}.`
                    );
                }

                rollbackSteps.push(async () => {
                    await admin.from('user_cards').insert({
                        user_id: userId,
                        card_id: cardId,
                        quantity: extra.quantity,
                    });
                });
            }

            if (nextQty === 0) {
                const { data: deletedPrimary, error: delErr } = await admin
                    .from('user_cards')
                    .delete()
                    .eq('id', primaryRow.id)
                    .eq('user_id', userId)
                    .eq('quantity', primaryRow.quantity)
                    .select('id')
                    .maybeSingle();

                if (delErr) throw delErr;
                if (!deletedPrimary) {
                    throw new InventoryConflictError(
                        `Conflit concurrent détecté sur la carte #${cardId}.`
                    );
                }

                rollbackSteps.push(async () => {
                    await admin.from('user_cards').insert({
                        user_id: userId,
                        card_id: cardId,
                        quantity: primaryRow.quantity,
                    });
                });
            } else {
                const { data: updatedPrimary, error: updErr } = await admin
                    .from('user_cards')
                    .update({ quantity: nextQty })
                    .eq('id', primaryRow.id)
                    .eq('user_id', userId)
                    .eq('quantity', primaryRow.quantity)
                    .select('id')
                    .maybeSingle();

                if (updErr) throw updErr;
                if (!updatedPrimary) {
                    throw new InventoryConflictError(
                        `Conflit concurrent détecté sur la carte #${cardId}.`
                    );
                }

                rollbackSteps.push(async () => {
                    await admin
                        .from('user_cards')
                        .update({ quantity: primaryRow.quantity })
                        .eq('id', primaryRow.id)
                        .eq('user_id', userId);
                });
            }
        }

        return runRollback;
    } catch (err) {
        await runRollback();
        throw err;
    }
}

/**
 * Phase 2 : Crédite toutes les cartes reçues (delta > 0) une fois les deux déductions CAS validées.
 */
async function applyInventoryAdditions(
    admin: SupabaseClient,
    userId: string,
    existingRows: UserCardDbRow[],
    deltas: Map<number, number>,
    nowIso: string
): Promise<void> {
    const rowsByCardId = new Map<number, UserCardDbRow[]>();
    for (const row of existingRows) {
        const group = rowsByCardId.get(row.card_id) || [];
        group.push(row);
        rowsByCardId.set(row.card_id, group);
    }

    const operations: PromiseLike<unknown>[] = [];
    const toInsert: Array<{
        user_id: string;
        card_id: number;
        quantity: number;
        obtained_at: string;
    }> = [];

    for (const [cardId, delta] of deltas.entries()) {
        if (delta <= 0) continue;
        const group = rowsByCardId.get(cardId) || [];
        const currentTotal = group.reduce(
            (sum, r) => sum + Math.max(0, r.quantity),
            0
        );
        const nextQty = currentTotal + delta;

        if (group.length > 0) {
            const [primaryRow, ...extraDuplicateRows] = group;

            for (const extra of extraDuplicateRows) {
                operations.push(
                    admin
                        .from('user_cards')
                        .delete()
                        .eq('id', extra.id)
                        .eq('user_id', userId)
                );
            }

            operations.push(
                admin
                    .from('user_cards')
                    .update({
                        quantity: nextQty,
                        obtained_at: nowIso,
                    })
                    .eq('id', primaryRow.id)
                    .eq('user_id', userId)
            );
        } else {
            toInsert.push({
                user_id: userId,
                card_id: cardId,
                quantity: nextQty,
                obtained_at: nowIso,
            });
        }
    }

    if (toInsert.length > 0) {
        operations.push(admin.from('user_cards').insert(toInsert));
    }

    if (operations.length > 0) {
        const results = await Promise.all(operations);
        for (const res of results) {
            const err = (res as { error?: unknown })?.error;
            if (err) throw err;
        }
    }
}

export async function POST(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const csrfErr = assertSameOrigin(request);
        if (csrfErr) return csrfErr;

        const { id: tradeId } = await params;
        if (!isValidUuid(tradeId)) {
            return NextResponse.json(
                { error: 'Identifiant d’échange invalide.' },
                { status: 400 }
            );
        }

        if (!isSupabaseConfigured() || !hasServiceRoleKey()) {
            return NextResponse.json(
                { error: 'Service indisponible.' },
                { status: 503 }
            );
        }

        const parsedBody = await readJsonBodyWithLimit(request, 2_048);
        if (!parsedBody.ok) return parsedBody.response;
        const body = parsedBody.data;
        const action = body.action as 'accept' | 'decline' | 'cancel';

        if (!['accept', 'decline', 'cancel'].includes(action)) {
            return NextResponse.json(
                { error: 'Action invalide.' },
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

        const rate = checkRateLimit('trade-action', user.id, 20, 60_000);
        if (!rate.allowed) {
            return rateLimitResponse(rate.retryAfterSeconds);
        }

        const admin = createAdminSupabaseClient();

        // Verrouillage par tradeId pour empêcher toute exécution concurrente sur cette offre
        return await withResourceLock(`trade:${tradeId}`, async () => {
            const offer = await getPendingTradeById(admin, tradeId);

            if (!offer || offer.status !== 'pending') {
                return NextResponse.json(
                    {
                        error: 'Cette offre n’est plus disponible ou a déjà été résolue.',
                    },
                    { status: 404 }
                );
            }

            const nowIso = new Date().toISOString();

            if (action === 'cancel') {
                if (offer.senderId !== user.id) {
                    return NextResponse.json(
                        {
                            error: 'Seul le créateur peut annuler cette offre.',
                        },
                        { status: 403 }
                    );
                }

                const cancelled: TradeOffer = {
                    ...offer,
                    status: 'cancelled',
                    resolvedAt: nowIso,
                };
                const claimed = await claimPendingTradeRecord(admin, cancelled);
                if (!claimed) {
                    return NextResponse.json(
                        {
                            error: 'Cette offre vient déjà d’être traitée.',
                        },
                        { status: 409 }
                    );
                }

                return NextResponse.json({
                    trade: cancelled,
                    message: 'Ton offre d’échange a été annulée.',
                });
            }

            if (action === 'decline') {
                if (offer.receiverId !== user.id) {
                    return NextResponse.json(
                        {
                            error: 'Seul le destinataire direct peut refuser cette offre.',
                        },
                        { status: 403 }
                    );
                }

                const declined: TradeOffer = {
                    ...offer,
                    status: 'declined',
                    resolvedAt: nowIso,
                };
                const claimed = await claimPendingTradeRecord(admin, declined);
                if (!claimed) {
                    return NextResponse.json(
                        {
                            error: 'Cette offre vient déjà d’être traitée.',
                        },
                        { status: 409 }
                    );
                }

                return NextResponse.json({
                    trade: declined,
                    message: 'Offre refusée.',
                });
            }

            if (offer.senderId === user.id) {
                return NextResponse.json(
                    { error: 'Tu ne peux pas accepter ta propre offre.' },
                    { status: 400 }
                );
            }

            if (offer.receiverId !== null && offer.receiverId !== user.id) {
                return NextResponse.json(
                    {
                        error: 'Cette offre privée est réservée à un autre agent.',
                    },
                    { status: 403 }
                );
            }

            // Sérialiser aussi les inventaires des 2 joueurs dans un ordre déterministe (anti-deadlock)
            const [firstLockUser, secondLockUser] = [
                offer.senderId,
                user.id,
            ].sort();

            return await withResourceLock(`economy:${firstLockUser}`, () =>
                withResourceLock(`economy:${secondLockUser}`, async () => {
                    const offeredCounts = countCardOccurrences(
                        offer.offeredCardIds
                    );
                    const requestedCounts = countCardOccurrences(
                        offer.requestedCardIds
                    );
                    const involvedCardIds = Array.from(
                        new Set([
                            ...offeredCounts.keys(),
                            ...requestedCounts.keys(),
                        ])
                    );

                    const [
                        { cardMap },
                        { data: acceptorProfile },
                        { data: senderRows, error: senderErr },
                        { data: acceptorRows, error: acceptorErr },
                    ] = await Promise.all([
                        fetchLiveCatalogCards(admin),
                        admin
                            .from('profiles')
                            .select('id, username')
                            .eq('id', user.id)
                            .single(),
                        admin
                            .from('user_cards')
                            .select('id, card_id, quantity')
                            .eq('user_id', offer.senderId)
                            .in('card_id', involvedCardIds),
                        admin
                            .from('user_cards')
                            .select('id, card_id, quantity')
                            .eq('user_id', user.id)
                            .in('card_id', involvedCardIds),
                    ]);

                    if (senderErr) throw senderErr;
                    if (acceptorErr) throw acceptorErr;
                    if (!acceptorProfile) {
                        return NextResponse.json(
                            { error: 'Profil joueur introuvable.' },
                            { status: 404 }
                        );
                    }

                    const senderList = (senderRows as UserCardDbRow[]) || [];
                    const acceptorList =
                        (acceptorRows as UserCardDbRow[]) || [];

                    const senderQtyMap = new Map<number, number>();
                    for (const r of senderList) {
                        if (r.quantity > 0) {
                            senderQtyMap.set(
                                r.card_id,
                                (senderQtyMap.get(r.card_id) || 0) + r.quantity
                            );
                        }
                    }

                    const acceptorQtyMap = new Map<number, number>();
                    for (const r of acceptorList) {
                        if (r.quantity > 0) {
                            acceptorQtyMap.set(
                                r.card_id,
                                (acceptorQtyMap.get(r.card_id) || 0) +
                                    r.quantity
                            );
                        }
                    }

                    for (const [cardId, needed] of offeredCounts.entries()) {
                        if ((senderQtyMap.get(cardId) || 0) < needed) {
                            const cardName =
                                cardMap.get(cardId)?.name ||
                                MARVEL_CARD_BY_ID.get(cardId)?.name ||
                                `#${cardId}`;
                            return NextResponse.json(
                                {
                                    error: `${offer.senderUsername} ne possède plus ${cardName}. L’offre ne peut plus être honorée.`,
                                },
                                { status: 409 }
                            );
                        }
                    }

                    for (const [cardId, needed] of requestedCounts.entries()) {
                        if ((acceptorQtyMap.get(cardId) || 0) < needed) {
                            const cardName =
                                cardMap.get(cardId)?.name ||
                                MARVEL_CARD_BY_ID.get(cardId)?.name ||
                                `#${cardId}`;
                            return NextResponse.json(
                                {
                                    error: `Il te manque ${cardName} pour accepter cet échange.`,
                                },
                                { status: 400 }
                            );
                        }
                    }

                    const acceptedOffer: TradeOffer = {
                        ...offer,
                        status: 'accepted',
                        resolvedAt: nowIso,
                        acceptedById: user.id,
                        acceptedByUsername: acceptorProfile.username || 'Agent',
                    };

                    // VERROU ATOMIQUE EN BASE / STORAGE AVANT TOUT TRANSFERT DE CARTES
                    const claimed = await claimPendingTradeRecord(
                        admin,
                        acceptedOffer
                    );
                    if (!claimed) {
                        return NextResponse.json(
                            {
                                error: 'Cette offre vient déjà d’être acceptée ou annulée.',
                            },
                            { status: 409 }
                        );
                    }

                    const senderDeltas = new Map<number, number>();
                    const acceptorDeltas = new Map<number, number>();

                    for (const [cardId, qty] of offeredCounts.entries()) {
                        senderDeltas.set(
                            cardId,
                            (senderDeltas.get(cardId) || 0) - qty
                        );
                        acceptorDeltas.set(
                            cardId,
                            (acceptorDeltas.get(cardId) || 0) + qty
                        );
                    }
                    for (const [cardId, qty] of requestedCounts.entries()) {
                        senderDeltas.set(
                            cardId,
                            (senderDeltas.get(cardId) || 0) + qty
                        );
                        acceptorDeltas.set(
                            cardId,
                            (acceptorDeltas.get(cardId) || 0) - qty
                        );
                    }

                    let rollbackSender: (() => Promise<void>) | null = null;
                    let rollbackAcceptor: (() => Promise<void>) | null = null;

                    try {
                        rollbackSender = await applyCasDeductions(
                            admin,
                            offer.senderId,
                            senderList,
                            senderDeltas
                        );
                        rollbackAcceptor = await applyCasDeductions(
                            admin,
                            user.id,
                            acceptorList,
                            acceptorDeltas
                        );

                        await Promise.all([
                            applyInventoryAdditions(
                                admin,
                                offer.senderId,
                                senderList,
                                senderDeltas,
                                nowIso
                            ),
                            applyInventoryAdditions(
                                admin,
                                user.id,
                                acceptorList,
                                acceptorDeltas,
                                nowIso
                            ),
                        ]);
                    } catch (transferErr) {
                        if (rollbackAcceptor) {
                            await rollbackAcceptor().catch(() => undefined);
                        }
                        if (rollbackSender) {
                            await rollbackSender().catch(() => undefined);
                        }
                        await revertClaimedTradeRecord(admin, offer).catch(
                            () => undefined
                        );
                        if (transferErr instanceof InventoryConflictError) {
                            return NextResponse.json(
                                {
                                    error: 'Un inventaire a changé simultanément pendant la transaction. Réessaie dans un instant.',
                                },
                                { status: 409 }
                            );
                        }
                        throw transferErr;
                    }

                    return NextResponse.json({
                        trade: acceptedOffer,
                        message: `Échange conclu avec ${offer.senderUsername} ! Tes nouvelles cartes sont dans ton Album.`,
                    });
                })
            );
        });
    } catch (err) {
        console.error('Erreur POST /api/trades/[id]:', err);
        return NextResponse.json(
            { error: 'Erreur serveur lors du traitement de l’échange.' },
            { status: 500 }
        );
    }
}
