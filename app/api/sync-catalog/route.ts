import { NextResponse } from 'next/server';
import {
    createAdminSupabaseClient,
    hasServiceRoleKey,
} from '@/lib/supabase/admin';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { MARVEL_CATALOG } from '@/lib/marvel-catalog';
import {
    fetchLiveCatalogCards,
    invalidateLiveCatalogCache,
    repairDuplicateCardsInSupabase,
} from '@/lib/server-cards';
import {
    assertSameOrigin,
    checkRateLimit,
    getClientIp,
    rateLimitResponse,
    safeTimingEqual,
    withResourceLock,
} from '@/lib/security';

const SYNC_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes entre deux synchros complètes
let lastSyncCompletedAt = 0;

function hasValidAdminSecret(request: Request): boolean {
    const expected = process.env.ADMIN_SYNC_SECRET?.trim();
    if (!expected) return false;
    const provided =
        request.headers.get('x-admin-sync-secret')?.trim() || '';
    if (!provided) return false;
    return safeTimingEqual(provided, expected);
}

export async function POST(request: Request) {
    try {
        const isAdminAuthorized = hasValidAdminSecret(request);
        if (!isAdminAuthorized) {
            const csrfErr = assertSameOrigin(request);
            if (csrfErr) return csrfErr;
        }

        const ip = getClientIp(request);
        const rate = checkRateLimit('sync-catalog', ip, 4, 60_000);
        if (!rate.allowed) {
            return rateLimitResponse(rate.retryAfterSeconds);
        }

        // Sans secret admin explicite, on exige un utilisateur connecté AVANT toute vérification de configuration
        if (!isAdminAuthorized) {
            if (!isSupabaseConfigured()) {
                return NextResponse.json(
                    { error: 'Accès non autorisé à la synchronisation.' },
                    { status: 401 }
                );
            }
            const supabase = await createServerSupabaseClient();
            const {
                data: { user },
                error: authErr,
            } = await supabase.auth.getUser();

            if (authErr || !user) {
                return NextResponse.json(
                    { error: 'Accès non autorisé à la synchronisation.' },
                    { status: 401 }
                );
            }
        }

        if (!hasServiceRoleKey()) {
            return NextResponse.json(
                { error: 'Service de synchronisation indisponible.' },
                { status: 503 }
            );
        }

        return await withResourceLock('global:sync-catalog', async () => {
            const now = Date.now();
            if (
                !isAdminAuthorized &&
                now - lastSyncCompletedAt < SYNC_COOLDOWN_MS
            ) {
                return NextResponse.json(
                    {
                        error: 'Synchronisation déjà effectuée récemment.',
                    },
                    { status: 429 }
                );
            }

            const admin = createAdminSupabaseClient();

            const { count } = await admin
                .from('cards')
                .select('*', { count: 'exact', head: true });

            // Un utilisateur standard ne peut déclencher la synchro que pour l'initialisation d'une BDD vide
            if (!isAdminAuthorized && (count ?? 0) > 0) {
                return NextResponse.json(
                    {
                        error: 'Catalogue déjà initialisé. Clé administrateur requise pour forcer une resynchronisation.',
                    },
                    { status: 403 }
                );
            }

            if ((count ?? 0) === 0) {
                const chunkSize = 100;
                for (let i = 0; i < MARVEL_CATALOG.length; i += chunkSize) {
                    const chunk = MARVEL_CATALOG.slice(i, i + chunkSize).map(
                        ({ card_type: _ignoredCardType, ...rest }) => {
                            void _ignoredCardType;
                            return rest;
                        }
                    );
                    const { error } = await admin
                        .from('cards')
                        .upsert(chunk, {
                            onConflict: 'id',
                            ignoreDuplicates: true,
                        });
                    if (error) throw error;
                }
            }

            const repair = await repairDuplicateCardsInSupabase(admin);
            invalidateLiveCatalogCache();
            const { cards } = await fetchLiveCatalogCards(admin);
            lastSyncCompletedAt = Date.now();

            return NextResponse.json({
                synced: true,
                ...repair,
                totalCatalogCount: cards.length,
            });
        });
    } catch (err) {
        console.error('Erreur /api/sync-catalog:', err);
        return NextResponse.json(
            {
                error: 'Impossible de nettoyer / synchroniser le catalogue Marvel.',
            },
            { status: 500 }
        );
    }
}
