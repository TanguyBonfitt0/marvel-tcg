import { NextResponse } from 'next/server';
import { normalizeCardRarity } from '@/lib/marvel-catalog';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
    createAdminSupabaseClient,
    hasServiceRoleKey,
} from '@/lib/supabase/admin';
import { repairDuplicateCardsInSupabase } from '@/lib/server-cards';
import { RECYCLE_VALUES } from '@/services/tcg-config';

export async function POST(request: Request) {
    try {
        const body = await request.json().catch(() => ({}));
        const mode = body.mode as 'single' | 'all-duplicates';
        const cardId = body.cardId as number | undefined;

        const supabase = await createServerSupabaseClient();
        const {
            data: { user },
            error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) {
            return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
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
            return NextResponse.json({ error: 'Profil introuvable.' }, { status: 404 });
        }

        // Récupérer l'inventaire avec la rareté réelle des cartes en BDD
        const { data: userCards, error: invError } = await admin
            .from('user_cards')
            .select('id, card_id, quantity, card:cards(rarity)')
            .eq('user_id', user.id)
            .gt('quantity', 1);

        if (invError) throw invError;

        let earnedCredits = 0;
        let recycledCount = 0;

        if (mode === 'single') {
            if (!cardId) {
                return NextResponse.json({ error: 'cardId manquant.' }, { status: 400 });
            }
            const target = (userCards || []).find((row) => row.card_id === cardId);
            if (!target || target.quantity <= 1) {
                return NextResponse.json(
                    { error: 'Aucun doublon disponible pour cette carte.' },
                    { status: 400 }
                );
            }

            const cardData = Array.isArray(target.card) ? target.card[0] : target.card;
            const rarity = normalizeCardRarity(cardData?.rarity);
            earnedCredits = RECYCLE_VALUES[rarity];
            recycledCount = 1;

            await admin
                .from('user_cards')
                .update({ quantity: target.quantity - 1 })
                .eq('id', target.id);
        } else if (mode === 'all-duplicates') {
            for (const row of userCards || []) {
                const duplicates = row.quantity - 1;
                if (duplicates <= 0) continue;

                const cardData = Array.isArray(row.card) ? row.card[0] : row.card;
                const rarity = normalizeCardRarity(cardData?.rarity);

                earnedCredits += duplicates * RECYCLE_VALUES[rarity];
                recycledCount += duplicates;

                await admin
                    .from('user_cards')
                    .update({ quantity: 1 })
                    .eq('id', row.id);
            }
        } else {
            return NextResponse.json({ error: 'Mode invalide.' }, { status: 400 });
        }

        if (recycledCount === 0) {
            return NextResponse.json(
                { error: 'Aucun doublon à recycler.' },
                { status: 400 }
            );
        }

        const newCredits = profile.credits + earnedCredits;

        await admin
            .from('profiles')
            .update({ credits: newCredits })
            .eq('id', user.id);

        return NextResponse.json({
            recycledCount,
            earnedCredits,
            credits: newCredits,
        });
    } catch (err) {
        console.error('Erreur /api/recycle:', err);
        return NextResponse.json(
            { error: 'Erreur serveur lors du recyclage.' },
            { status: 500 }
        );
    }
}