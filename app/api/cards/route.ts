import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
    createAdminSupabaseClient,
    hasServiceRoleKey,
} from '@/lib/supabase/admin';
import { MARVEL_CATALOG } from '@/lib/marvel-catalog';
import { fetchLiveCatalogCards } from '@/lib/server-cards';
import {
    checkRateLimit,
    getClientIp,
    NO_STORE_SECURITY_HEADERS,
    rateLimitResponse,
} from '@/lib/security';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = NO_STORE_SECURITY_HEADERS;

export async function GET(request: Request) {
    try {
        const ip = getClientIp(request);
        const rate = checkRateLimit('catalog-cards', ip, 60, 60_000);
        if (!rate.allowed) {
            return rateLimitResponse(rate.retryAfterSeconds);
        }

        if (!isSupabaseConfigured()) {
            return NextResponse.json(
                {
                    configured: false,
                    cards: MARVEL_CATALOG,
                    totalCatalogCount: MARVEL_CATALOG.length,
                },
                { headers: NO_STORE_HEADERS }
            );
        }

        const db = hasServiceRoleKey()
            ? createAdminSupabaseClient()
            : await createServerSupabaseClient();

        const { cards } = await fetchLiveCatalogCards(db);

        return NextResponse.json(
            {
                configured: true,
                cards,
                totalCatalogCount: cards.length,
            },
            { headers: NO_STORE_HEADERS }
        );
    } catch (err) {
        console.error('Erreur GET /api/cards:', err);
        return NextResponse.json(
            { error: 'Impossible de charger le catalogue Supabase.' },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}
