import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import {
    MARVEL_CATALOG,
    MARVEL_CATALOG_COUNT,
    resolveMarvelCardImage,
} from '@/lib/marvel-catalog';
import {
    consumeFreePackCharge,
    drawCardsFromPool,
    getFreePackStackState,
    PACK_DEFINITIONS,
} from '@/services/tcg-config';
import { MarvelCard, OpenedCardResult, PackType } from '@/types/tcg';

export async function POST(request: Request) {
    try {
        const body = await request.json().catch(() => ({}));
        const packType = body.packType as PackType;

        if (!packType || !PACK_DEFINITIONS[packType]) {
            return NextResponse.json(
                { error: 'Type de booster invalide.' },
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

        const admin = createAdminSupabaseClient();
        const packDef = PACK_DEFINITIONS[packType];

        // 2. Récupérer le profil du joueur et le catalogue de cartes en parallèle
        const [
            { data: profile, error: profileError },
            { data: dbCards, error: cardsError },
        ] = await Promise.all([
            admin.from('profiles').select('*').eq('id', user.id).single(),
            admin.from('cards').select('*'),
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
            const consumed = consumeFreePackCharge(profile.last_free_pack, nowMs);

            if (!consumed) {
                const stackState = getFreePackStackState(profile.last_free_pack, nowMs);
                const totalSec = Math.ceil(stackState.nextChargeRemainingMs / 1000);
                const mins = Math.floor(totalSec / 60);
                const secs = totalSec % 60;
                return NextResponse.json(
                    {
                        error: `Réserve S.H.I.E.L.D. vide (0/${stackState.maxStack}). Prochain booster dans ${mins}m ${String(secs).padStart(2, '0')}s.`,
                    },
                    { status: 429 }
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

        // 4. Synchroniser uniquement les cartes manquantes sans jamais écraser les cartes personnalisées en base
        let poolCards: MarvelCard[] = (dbCards as MarvelCard[]) || [];
        if (cardsError || poolCards.length < MARVEL_CATALOG_COUNT) {
            const chunks = [];
            for (let i = 0; i < MARVEL_CATALOG.length; i += 100) {
                chunks.push(MARVEL_CATALOG.slice(i, i + 100));
            }
            await Promise.all(
                chunks.map((chunk) =>
                    admin.from('cards').upsert(chunk, {
                        onConflict: 'id',
                        ignoreDuplicates: true,
                    })
                )
            );
            const merged = new Map<number, MarvelCard>();
            for (const c of MARVEL_CATALOG) merged.set(c.id, c);
            for (const c of poolCards) {
                merged.set(c.id, {
                    ...c,
                    image_url: resolveMarvelCardImage(c.id, c.image_url),
                });
            }
            poolCards = Array.from(merged.values());
        } else {
            poolCards = poolCards.map((c) => ({
                ...c,
                image_url: resolveMarvelCardImage(c.id, c.image_url),
            }));
        }

        const drawnCards = drawCardsFromPool(poolCards, packDef);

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