import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
    createAdminSupabaseClient,
    hasServiceRoleKey,
} from '@/lib/supabase/admin';
import { fetchLiveCatalogCards } from '@/lib/server-cards';
import {
    consumeFreePackCharge,
    drawCardsFromPool,
    getFreePackStackState,
    PACK_DEFINITIONS,
} from '@/services/tcg-config';
import { OpenedCardResult, PackType } from '@/types/tcg';

export async function POST(request: Request) {
    try {
        const body = await request.json().catch(() => ({}));
        const packType = body.packType as PackType;
        const requestedCount =
            body.packCount === undefined ? 1 : Number(body.packCount);

        if (!packType || !PACK_DEFINITIONS[packType]) {
            return NextResponse.json(
                { error: 'Type de booster invalide.' },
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

        const admin = hasServiceRoleKey()
            ? createAdminSupabaseClient()
            : supabase;
        const packDef = PACK_DEFINITIONS[packType];

        // 2. Récupérer le profil du joueur et TOUTES les cartes de Supabase (1..390 + toutes les cartes ajoutées #391+)
        const [{ data: profile, error: profileError }, { cards: poolCards }] =
            await Promise.all([
                admin.from('profiles').select('*').eq('id', user.id).single(),
                fetchLiveCatalogCards(admin),
            ]);

        if (profileError || !profile) {
            return NextResponse.json(
                { error: 'Profil joueur introuvable.' },
                { status: 404 }
            );
        }

        // 3. Vérifier les conditions (stack rechargeable 10 min / max 10 pour le gratuit, crédits pour les autres)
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
        } else {
            if (profile.credits < packDef.cost) {
                return NextResponse.json(
                    { error: 'Crédits S.H.I.E.L.D. insuffisants.' },
                    { status: 400 }
                );
            }
            updatedCredits = profile.credits - packDef.cost;
        }

        const drawnCards = drawCardsFromPool(poolCards, packDef, packCount);

        // 5. Récupérer les cartes déjà possédées parmi celles tirées
        const uniqueCardIds = Array.from(new Set(drawnCards.map((c) => c.id)));
        const { data: existingRows } = await admin
            .from('user_cards')
            .select('id, card_id, quantity')
            .eq('user_id', user.id)
            .in('card_id', uniqueCardIds);

        const existingMap = new Map<number, { id: string; quantity: number }>();
        for (const row of existingRows || []) {
            existingMap.set(row.card_id, { id: row.id, quantity: row.quantity });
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
                existingMap.set(card.id, { id: current.id, quantity: nextQty });
                results.push({ card, quantity: nextQty, isNew: false });
            }
        }

        // 7. Sauvegarder l'inventaire et mettre à jour le profil en parallèle
        const nowIso = new Date().toISOString();
        const toInsert: Array<{ user_id: string; card_id: number; quantity: number }> = [];
        const updatePromises: PromiseLike<unknown>[] = [];

        for (const [cardId, info] of existingMap.entries()) {
            if (info.id) {
                updatePromises.push(
                    admin
                        .from('user_cards')
                        .update({ quantity: info.quantity, obtained_at: nowIso })
                        .eq('id', info.id)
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

        const profileUpdatePromise = admin
            .from('profiles')
            .update({
                credits: updatedCredits,
                last_free_pack: updatedLastFreePack,
            })
            .eq('id', user.id);

        const settled = await Promise.all([...updatePromises, profileUpdatePromise]);
        const profileResult = settled[settled.length - 1] as { error?: unknown };
        if (profileResult?.error) {
            throw profileResult.error;
        }

        return NextResponse.json({
            packType,
            packCount,
            cards: results,
            credits: updatedCredits,
            lastFreePack: updatedLastFreePack,
        });
    } catch (err) {
        console.error('Erreur /api/open-pack:', err);
        return NextResponse.json(
            { error: 'Erreur serveur lors de l’ouverture du booster.' },
            { status: 500 }
        );
    }
}