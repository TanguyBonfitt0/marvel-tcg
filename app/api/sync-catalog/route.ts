import { NextResponse } from 'next/server';
import { createAdminSupabaseClient, hasServiceRoleKey } from '@/lib/supabase/admin';
import { MARVEL_CATALOG } from '@/lib/marvel-catalog';
import {
    fetchLiveCatalogCards,
    repairDuplicateCardsInSupabase,
} from '@/lib/server-cards';

export async function POST() {
    try {
        if (!hasServiceRoleKey()) {
            return NextResponse.json(
                { error: 'SUPABASE_SERVICE_ROLE_KEY manquant.' },
                { status: 500 }
            );
        }

        const admin = createAdminSupabaseClient();

        // Vérifier uniquement le cas d'une base totalement vide (0 carte)
        const { count } = await admin
            .from('cards')
            .select('*', { count: 'exact', head: true });

        if ((count ?? 0) === 0) {
            const chunkSize = 100;
            for (let i = 0; i < MARVEL_CATALOG.length; i += chunkSize) {
                const chunk = MARVEL_CATALOG.slice(i, i + chunkSize);
                const { error } = await admin
                    .from('cards')
                    .upsert(chunk, { onConflict: 'id', ignoreDuplicates: true });
                if (error) throw error;
            }
        }

        // Transférer les trouvailles sur IDs doublons (> 390 -> 1..390) et supprimer les doublons > 390
        const repair = await repairDuplicateCardsInSupabase(admin);
        const { cards } = await fetchLiveCatalogCards(admin);

        return NextResponse.json({
            synced: true,
            ...repair,
            totalCatalogCount: cards.length,
        });
    } catch (err) {
        console.error('Erreur /api/sync-catalog:', err);
        return NextResponse.json(
            { error: 'Impossible de nettoyer / synchroniser le catalogue Marvel.' },
            { status: 500 }
        );
    }
}
