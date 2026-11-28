import { NextResponse } from 'next/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { MARVEL_CATALOG } from '@/lib/marvel-catalog';

export async function POST() {
    try {
        const admin = createAdminSupabaseClient();

        const chunkSize = 100;
        const chunks = [];
        for (let i = 0; i < MARVEL_CATALOG.length; i += chunkSize) {
            chunks.push(MARVEL_CATALOG.slice(i, i + chunkSize));
        }

        const results = await Promise.all(
            chunks.map((chunk) =>
                admin
                    .from('cards')
                    .upsert(chunk, { onConflict: 'id', ignoreDuplicates: true })
            )
        );

        for (const res of results) {
            if (res.error) {
                throw res.error;
            }
        }

        return NextResponse.json({
            synced: true,
            totalCatalogCount: MARVEL_CATALOG.length,
        });
    } catch (err) {
        console.error('Erreur /api/sync-catalog:', err);
        return NextResponse.json(
            { error: 'Impossible de synchroniser le catalogue Marvel.' },
            { status: 500 }
        );
    }
}
