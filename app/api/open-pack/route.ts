import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
    createAdminSupabaseClient,
    hasServiceRoleKey,
} from '@/lib/supabase/admin';
import {
    fetchLiveBuildingCards,
    fetchLiveCatalogCards,
} from '@/lib/server-cards';
import {
    assertSameOrigin,
    checkRateLimit,
    rateLimitResponse,
    readJsonBodyWithLimit,
    withResourceLock,
} from '@/lib/security';
import {
    BUILDINGS_PACK_COMING_SOON,
    consumeFreePackCharge,
    drawCardsFromPool,
    getEligibleCardsForPack,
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

        if (packType === 'buildings' && BUILDINGS_PACK_COMING_SOON) {
            return NextResponse.json(
                {
                    error: 'Le Booster Lieux & Bâtiments arrive très bientôt !',
                },
                { status: 400 }
            );
        }

        if (!Number.isInteger(requestedCount) || requestedCount < 1) {
            return NextResponse.json(
                { error: 'Quantité de boosters invalide.' },
                { status: 400 }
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
        const isBuildingPack = packDef.targetCardType === 'building';

        return await withResourceLock(`economy:${user.id}`, async () => {
            // 2. Récupérer le profil du joueur et le pool dédié (`public.buildings` vs `public.cards`)
            const [{ data: profile, error: profileError }, poolCards] =
                await Promise.all([
                    admin.from('profiles').select('*').eq('id', user.id).single(),
                    isBuildingPack
                        ? fetchLiveBuildingCards(admin).then((r) => r.buildings)
                        : fetchLiveCatalogCards(admin).then((r) => r.cards),
                ]);

            if (profileError || !profile) {
                return NextResponse.json(
                    { error: 'Profil joueur introuvable.' },
                    { status: 404 }
                );
            }

            // 2b. Filtrer STRICTEMENT le pool selon card_type AVANT tout débit de crédits
            const eligiblePool = getEligibleCardsForPack(poolCards, packDef);
            if (eligiblePool.length === 0) {
                return NextResponse.json(
                    {
                        error: isBuildingPack
                            ? 'Aucune carte Bâtiment n’est encore disponible dans le catalogue. Ajoute des bâtiments dans la table buildings pour ouvrir ce booster.'
                            : 'Aucune carte disponible pour ce booster actuellement.',
                    },
                    { status: 400 }
                );
            }

            // 3. Vérifier les conditions & effectuer le débit ATOMIQUE (CAS) AVANT d'attribuer les cartes
            let updatedCredits = profile.credits;
            let updatedLastFreePack = profile.last_free_pack;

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

            // 4. Tirage des cartes (uniquement après validation atomique du paiement/charge, strictement filtré par card_type)
            const drawnCards = drawCardsFromPool(
                eligiblePool,
                packDef,
                packCount
            );

            // 5. Récupérer les cartes/bâtiments déjà possédés dans la table dédiée
            const uniqueItemIds = Array.from(
                new Set(drawnCards.map((c) => c.id))
            );
            const inventoryTable = isBuildingPack
                ? 'user_buildings'
                : 'user_cards';
            const fkColumn = isBuildingPack ? 'building_id' : 'card_id';

            const { data: existingRows, error: existingErr } = await admin
                .from(inventoryTable)
                .select(`id, ${fkColumn}, quantity`)
                .eq('user_id', user.id)
                .in(fkColumn, uniqueItemIds);

            if (existingErr) throw existingErr;

            const existingMap = new Map<
                number,
                { id: string; quantity: number }
            >();
            for (const rawRow of (existingRows || []) as unknown as Array<
                Record<string, unknown>
            >) {
                const itemId = Number(rawRow[fkColumn]);
                existingMap.set(itemId, {
                    id: String(rawRow.id),
                    quantity: Number(rawRow.quantity) || 0,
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

            // 7. Sauvegarder l'inventaire (`user_buildings` pour les bâtiments, `user_cards` pour les personnages)
            const nowIso = new Date().toISOString();
            const toInsert: Array<Record<string, unknown>> = [];
            const updatePromises: PromiseLike<unknown>[] = [];

            for (const [itemId, info] of existingMap.entries()) {
                if (info.id) {
                    updatePromises.push(
                        admin
                            .from(inventoryTable)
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
                        [fkColumn]: itemId,
                        quantity: info.quantity,
                    });
                }
            }

            if (toInsert.length > 0) {
                updatePromises.push(admin.from(inventoryTable).insert(toInsert));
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