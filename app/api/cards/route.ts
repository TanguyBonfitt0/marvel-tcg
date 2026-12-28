import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
    createAdminSupabaseClient,
    hasServiceRoleKey,
} from '@/lib/supabase/admin';
import { MARVEL_CATALOG } from '@/lib/marvel-catalog';
import {
    fetchLiveBuildingCards,
    fetchLiveCatalogCards,
} from '@/lib/server-cards';
import {
    checkRateLimit,
    getClientIp,
    NO_STORE_SECURITY_HEADERS,
    rateLimitResponse,
} from '@/lib/security';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = NO_STORE_SECURITY_HEADERS;
const PUBLIC_CATALOG_CACHE_HEADERS = {
    'Cache-Control':
        'public, max-age=30, s-maxage=60, stale-while-revalidate=300',
    'X-Content-Type-Options': 'nosniff',
} as const;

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
                    buildings: [],
                    totalCatalogCount: MARVEL_CATALOG.length,
                    totalBuildingCount: 0,
                },
                { headers: PUBLIC_CATALOG_CACHE_HEADERS }
            );
        }

        const db = hasServiceRoleKey()
            ? createAdminSupabaseClient()
            : await createServerSupabaseClient();

        const [{ cards }, { buildings }] = await Promise.all([
            fetchLiveCatalogCards(db),
            fetchLiveBuildingCards(db),
        ]);

        return NextResponse.json(
            {
                configured: true,
                cards,
                buildings,
                totalCatalogCount: cards.length,
                totalBuildingCount: buildings.length,
            },
            { headers: PUBLIC_CATALOG_CACHE_HEADERS }
        );
    } catch (err) {
        console.error('Erreur GET /api/cards:', err);
        return NextResponse.json(
            { error: 'Impossible de charger le catalogue Supabase.' },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}
