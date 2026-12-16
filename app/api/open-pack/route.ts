import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
    createAdminSupabaseClient,
    hasServiceRoleKey,
} from '@/lib/supabase/admin';
import { fetchLiveCatalogCards } from '@/lib/server-cards';
import { getServerDoomsdayStatus } from '@/lib/doomsday-server';
import {
    hasClaimedFreeIncursion,
    tryClaimFreeIncursionAtomically,
} from '@/lib/incursion-claim-store';
import {
    assertSameOrigin,
    checkRateLimit,
    rateLimitResponse,
    readJsonBodyWithLimit,
    withResourceLock,
} from '@/lib/security';
import {
    consumeFreePackCharge,
    drawCardsFromPool,
    getFreePackStackState,
    PACK_DEFINITIONS,
} from '@/services/tcg-config';
import { OpenedCardResult, PackType } from '@/types/tcg';

export async function POST(request: Request) {
    try {
        const csrfErr = assertSameOrigin(request);
        if (csrfErr) return csrfErr;

        const parsedBody = await readJsonBodyWithLimit(request, 4_096);
        if (!parsedBody.ok) return parsedBody.response;
        const body = parsedBody.data;
        const packType = body.packType as PackType;
        const requestedCount =
            body.packCount === undefined ? 1 : Number(body.packCount);

        if (!packType || !PACK_DEFINITIONS[packType]) {
            return NextResponse.json(
                { error: 'Type de booster invalide.' },
                { status: 400 }
            );
        }

        if (!Number.isInteger(requestedCount) || requestedCount < 1) {
            return NextResponse.json(
                { error: 'Quantité de boosters invalide.' },
                { status: 400 }
            );
        }

        // Verrou serveur anti-triche :
        // - Le Booster Incursion Doomsday est bloqué avant le 16 décembre 00:00 (Paris) (sauf Aperçu Admin)
        // - Toutes les cartes id > 393 ne sortent en réel qu'à partir du 16 décembre 00:00 (Paris)
        const doomsdayStatus = getServerDoomsdayStatus(await cookies());

        if (packType === 'incursion' && !doomsdayStatus.isLive) {
            return NextResponse.json(
                {
                    error: 'Ce booster n’est pas disponible pour le moment.',
                },
                { status: 403 }
            );
        }

        const packCount = packType === 'free' ? requestedCount : 1;
        if (
            packType === 'free' &&
            packCount !== 1 &&
            packCount !== 5 &&
            packCount !== 10
        ) {
            return NextResponse.json(
                {
                    error: 'Quantité de boosters gratuits invalide (choisis ×1, ×5 ou ×10).',
                },
                { status: 400 }
            );
        }

        // 1. Vérifier que le joueur est connecté
        const supabase = await createServerSupabaseClient();
        const {
            data: { user },
            error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) {
            return NextResponse.json(
                { error: 'Tu dois être connecté pour ouvrir un booster.' },
                { status: 401 }
            );
        }

        const rate = checkRateLimit('open-pack', user.id, 20, 60_000);
        if (!rate.allowed) {
            return rateLimitResponse(rate.retryAfterSeconds);
        }

        const useServiceRole = hasServiceRoleKey();
        if (!useServiceRole && process.env.NODE_ENV === 'production') {
            return NextResponse.json(
                {
                    error: 'Service économique temporairement indisponible (clé serveur requise).',
                },
                { status: 503 }
            );
        }

        const admin = useServiceRole ? createAdminSupabaseClient() : supabase;
        const packDef = PACK_DEFINITIONS[packType];

        // MODE APERÇU ADMIN AVANT LE 16 DÉCEMBRE :
        // Simulation 100 % bac à sable — ZÉRO crédit débité, ZÉRO carte écrite en base, ZÉRO consommation du 1er offert !
        if (
            packType === 'incursion' &&
            !doomsdayStatus.isRealLive &&
            doomsdayStatus.isPreview
        ) {
            const [{ data: profile }, { cards: poolCards }, alreadyClaimed] =
                await Promise.all([
                    admin
                        .from('profiles')
                        .select('credits, last_free_pack')
                        .eq('id', user.id)
                        .single(),
                    fetchLiveCatalogCards(admin, { includeUnreleased: true }),
                    useServiceRole
                        ? hasClaimedFreeIncursion(admin, user).catch(() => true)
                        : Promise.resolve(true),
                ]);

            const simulatedCards: OpenedCardResult[] = drawCardsFromPool(
                poolCards,
                packDef,
                1
            ).map((card) => ({
                card,
                quantity: 1,
                isNew: true,
            }));

            return NextResponse.json({
                simulated: true,
                packType,
                packCount: 1,
                cards: simulatedCards,
                credits: profile?.credits ?? 0,
                lastFreePack: profile?.last_free_pack ?? null,
                incursionFreeAvailable: !alreadyClaimed,
            });
        }

        return await withResourceLock(`economy:${user.id}`, async () => {
            // 2. Récupérer le profil du joueur et les cartes officiellement sorties
            //    (les cartes id > 393 ne sont incluses qu'une fois l'heure réelle du 16/12 00:00 Paris atteinte)
            const [
                { data: profile, error: profileError },
                { cards: poolCards },
            ] = await Promise.all([
                admin.from('profiles').select('*').eq('id', user.id).single(),
                fetchLiveCatalogCards(admin, {
                    includeUnreleased: doomsdayStatus.isRealLive,
                }),
            ]);

            if (profileError || !profile) {
                return NextResponse.json(
                    { error: 'Profil joueur introuvable.' },
                    { status: 404 }
                );
            }

            // 3. Vérifier les conditions & effectuer le débit ATOMIQUE (CAS) AVANT d'attribuer les cartes
            let updatedCredits = profile.credits;
            let updatedLastFreePack = profile.last_free_pack;
            let usedFreeIncursionOffer = false;

            if (packType === 'free') {
                const nowMs = Date.now();
                const consumed = consumeFreePackCharge(
                    profile.last_free_pack,
                    nowMs,
                    packCount
                );

                if (!consumed) {
                    const stackState = getFreePackStackState(
                        profile.last_free_pack,
                        nowMs
                    );
                    if (stackState.available <= 0) {
                        const totalSec = Math.ceil(
                            stackState.nextChargeRemainingMs / 1000
                        );
                        const mins = Math.floor(totalSec / 60);
                        const secs = totalSec % 60;
                        return NextResponse.json(
                            {
                                error: `Réserve S.H.I.E.L.D. vide (0/${stackState.maxStack}). Prochain booster dans ${mins}m ${String(secs).padStart(2, '0')}s.`,
                            },
                            { status: 429 }
                        );
                    }

                    return NextResponse.json(
                        {
                            error: `Réserve S.H.I.E.L.D. insuffisante pour ouvrir ×${packCount} (${stackState.available}/${stackState.maxStack} disponible(s)).`,
                        },
                        { status: 400 }
                    );
                }

                updatedLastFreePack = consumed.nextLastFreePackIso;

                let freeCasQuery = admin
                    .from('profiles')
                    .update({ last_free_pack: updatedLastFreePack })
                    .eq('id', user.id);

                if (
                    profile.last_free_pack === null ||
                    profile.last_free_pack === undefined
                ) {
                    freeCasQuery = freeCasQuery.is('last_free_pack', null);
                } else {
                    freeCasQuery = freeCasQuery.eq(
                        'last_free_pack',
                        profile.last_free_pack
                    );
                }

                const { data: casFreeRow, error: casFreeErr } =
                    await freeCasQuery.select('id').maybeSingle();

                if (casFreeErr) throw casFreeErr;
                if (!casFreeRow) {
                    return NextResponse.json(
                        {
                            error: 'Opération simultanée détectée sur ta réserve de boosters. Réessaie dans un instant.',
                        },
                        { status: 409 }
                    );
                }
            } else {
                // Pour le Booster Incursion Doomsday : le 1er est OFFERT (0 CR), puis 1 500 CR
                // Verrou triple-couche infalsifiable (Storage privé upsert:false + HMAC email + app_metadata)
                let isFirstIncursionFree = false;
                if (packType === 'incursion' && useServiceRole) {
                    const claimResult = await tryClaimFreeIncursionAtomically(
                        admin,
                        user
                    );
                    if (claimResult.claimed) {
                        isFirstIncursionFree = true;
                        usedFreeIncursionOffer = true;
                    }
                }

                if (!isFirstIncursionFree) {
                    const currentCredits = Number(profile.credits);
                    if (
                        !Number.isFinite(currentCredits) ||
                        currentCredits < packDef.cost
                    ) {
                        return NextResponse.json(
                            { error: 'Crédits S.H.I.E.L.D. insuffisants.' },
                            { status: 400 }
                        );
                    }
                    updatedCredits = currentCredits - packDef.cost;

                    const { data: casPaidRow, error: casPaidErr } = await admin
                        .from('profiles')
                        .update({ credits: updatedCredits })
                        .eq('id', user.id)
                        .eq('credits', currentCredits)
                        .gte('credits', packDef.cost)
                        .select('id, credits')
                        .maybeSingle();

                    if (casPaidErr) throw casPaidErr;
                    if (!casPaidRow) {
                        return NextResponse.json(
                            {
                                error: 'Opération simultanée détectée sur tes crédits. Réessaie dans un instant.',
                            },
                            { status: 409 }
                        );
                    }
                }
            }

            // 4. Tirage des cartes (uniquement après validation atomique du paiement/charge)
            const drawnCards = drawCardsFromPool(poolCards, packDef, packCount);

            // 5. Récupérer les cartes déjà possédées parmi celles tirées
            const uniqueCardIds = Array.from(
                new Set(drawnCards.map((c) => c.id))
            );
            const { data: existingRows } = await admin
                .from('user_cards')
                .select('id, card_id, quantity')
                .eq('user_id', user.id)
                .in('card_id', uniqueCardIds);

            const existingMap = new Map<
                number,
                { id: string; quantity: number }
            >();
            for (const row of existingRows || []) {
                existingMap.set(row.card_id, {
                    id: row.id,
                    quantity: row.quantity,
                });
            }

            // 6. Construire le résultat et préparer la mise à jour d'inventaire
            const results: OpenedCardResult[] = [];

            for (const card of drawnCards) {
                const current = existingMap.get(card.id);
                if (!current) {
                    existingMap.set(card.id, { id: '', quantity: 1 });
                    results.push({ card, quantity: 1, isNew: true });
                } else {
                    const nextQty = current.quantity + 1;
                    existingMap.set(card.id, {
                        id: current.id,
                        quantity: nextQty,
                    });
                    results.push({ card, quantity: nextQty, isNew: false });
                }
            }

            // 7. Sauvegarder l'inventaire
            const nowIso = new Date().toISOString();
            const toInsert: Array<{
                user_id: string;
                card_id: number;
                quantity: number;
            }> = [];
            const updatePromises: PromiseLike<unknown>[] = [];

            for (const [cardId, info] of existingMap.entries()) {
                if (info.id) {
                    updatePromises.push(
                        admin
                            .from('user_cards')
                            .update({
                                quantity: info.quantity,
                                obtained_at: nowIso,
                            })
                            .eq('id', info.id)
                            .eq('user_id', user.id)
                    );
                } else {
                    toInsert.push({
                        user_id: user.id,
                        card_id: cardId,
                        quantity: info.quantity,
                    });
                }
            }

            if (toInsert.length > 0) {
                updatePromises.push(admin.from('user_cards').insert(toInsert));
            }

            const settled = await Promise.all(updatePromises);
            for (const res of settled) {
                const err = (res as { error?: unknown })?.error;
                if (err) throw err;
            }

            return NextResponse.json({
                packType,
                packCount,
                cards: results,
                credits: updatedCredits,
                lastFreePack: updatedLastFreePack,
                usedFreeIncursionOffer,
                ...(packType === 'incursion'
                    ? { incursionFreeAvailable: false }
                    : {}),
            });
        });
    } catch (err) {
        console.error('Erreur /api/open-pack:', err);
        return NextResponse.json(
            { error: 'Erreur serveur lors de l’ouverture du booster.' },
            { status: 500 }
        );
    }
}