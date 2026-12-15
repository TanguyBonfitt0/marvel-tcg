import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
    createAdminSupabaseClient,
    hasServiceRoleKey,
} from '@/lib/supabase/admin';
import { fetchLiveCatalogCards } from '@/lib/server-cards';
import {
    checkRateLimit,
    getClientIp,
    isValidUuid,
    rateLimitResponse,
} from '@/lib/security';
import {
    buildPublicPlayerSummary,
    deduplicateInventoryItems,
} from '@/lib/trade-helpers';
import {
    countUserShowcasesBatch,
    listUserShowcases,
} from '@/lib/showcases-store';
import {
    PlayerProfile,
    PublicPlayerDetail,
    PublicPlayerInventoryItem,
} from '@/types/tcg';

export const dynamic = 'force-dynamic';

interface RawUserCardRow {
    id: string;
    user_id: string;
    card_id: number;
    quantity: number;
}

const NO_STORE_HEADERS = {
    'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
};

async function fetchAllPositiveUserCards(
    db: SupabaseClient
): Promise<RawUserCardRow[]> {
    const allRows: RawUserCardRow[] = [];
    const pageSize = 1000;
    let offset = 0;

    while (offset < 50000) {
        const { data, error } = await db
            .from('user_cards')
            .select('id, user_id, card_id, quantity')
            .gt('quantity', 0)
            .order('user_id', { ascending: true })
            .order('card_id', { ascending: true })
            .order('id', { ascending: true })
            .range(offset, offset + pageSize - 1);

        if (error) throw error;
        const batch = (data as RawUserCardRow[]) || [];
        allRows.push(...batch);

        if (batch.length < pageSize) break;
        offset += pageSize;
    }

    return allRows;
}

async function fetchSingleUserCards(
    db: SupabaseClient,
    userId: string
): Promise<PublicPlayerInventoryItem[]> {
    const items: PublicPlayerInventoryItem[] = [];
    const pageSize = 1000;
    let offset = 0;

    while (offset < 10000) {
        const { data, error } = await db
            .from('user_cards')
            .select('id, card_id, quantity')
            .eq('user_id', userId)
            .gt('quantity', 0)
            .order('card_id', { ascending: true })
            .order('id', { ascending: true })
            .range(offset, offset + pageSize - 1);

        if (error) throw error;
        const batch =
            (data as Array<{ id: string; card_id: number; quantity: number }>) ||
            [];
        for (const row of batch) {
            items.push({ cardId: row.card_id, quantity: row.quantity });
        }

        if (batch.length < pageSize) break;
        offset += pageSize;
    }

    return items;
}

export async function GET(request: NextRequest) {
    try {
        const ip = getClientIp(request);
        const rate = checkRateLimit('players-directory', ip, 30, 60_000);
        if (!rate.allowed) {
            return rateLimitResponse(rate.retryAfterSeconds);
        }

        const targetPlayerId = request.nextUrl.searchParams.get('playerId');
        if (targetPlayerId && !isValidUuid(targetPlayerId)) {
            return NextResponse.json(
                { error: 'Identifiant joueur invalide.' },
                { status: 400, headers: NO_STORE_HEADERS }
            );
        }

        if (!isSupabaseConfigured()) {
            return NextResponse.json(
                {
                    configured: false,
                    players: [],
                    catalogCards: [],
                    totalCatalogCount: 0,
                    viewerId: null,
                    viewerProfile: null,
                    viewerInventory: [],
                },
                { headers: NO_STORE_HEADERS }
            );
        }

        const serverClient = await createServerSupabaseClient();
        const {
            data: { user },
        } = await serverClient.auth.getUser();
        const viewerId = user?.id ?? null;

        const serviceRoleReady = hasServiceRoleKey();
        const db: SupabaseClient = serviceRoleReady
            ? createAdminSupabaseClient()
            : serverClient;

        // 1. Charger le vrai catalogue `cards` de Supabase (incluant God Doom, Knull, US Agent, etc.)
        const { cards: catalogCards, cardMap } = await fetchLiveCatalogCards(db);

        // 2. Charger le profil et l'inventaire réel dédupliqué du visiteur connecté
        let viewerProfile: PlayerProfile | null = null;
        const viewerOwnedMap = new Map<number, number>();
        let viewerInventory: PublicPlayerInventoryItem[] = [];

        if (viewerId) {
            const [{ data: prof }, rawViewerCards] = await Promise.all([
                db.from('profiles').select('*').eq('id', viewerId).single(),
                fetchSingleUserCards(db, viewerId),
            ]);

            if (prof) viewerProfile = prof as PlayerProfile;
            viewerInventory = deduplicateInventoryItems(rawViewerCards, cardMap);
            for (const item of viewerInventory) {
                viewerOwnedMap.set(item.cardId, item.quantity);
            }
        }

        // Helper RGPD Art. 21 : liste des utilisateurs ayant choisi de masquer leur profil dans l'annuaire public
        const hiddenUserIds = new Set<string>();
        if (serviceRoleReady) {
            try {
                let page = 1;
                while (page <= 10) {
                    const { data: usersPage, error: usersErr } =
                        await db.auth.admin.listUsers({
                            page,
                            perPage: 1000,
                        });
                    if (usersErr || !usersPage?.users?.length) break;
                    for (const u of usersPage.users) {
                        const meta = (u.user_metadata || {}) as Record<
                            string,
                            unknown
                        >;
                        if (meta.rgpd_hide_from_directory === true) {
                            hiddenUserIds.add(u.id);
                        }
                    }
                    if (usersPage.users.length < 1000) break;
                    page += 1;
                }
            } catch {
                // Ne pas bloquer l'annuaire en cas d'indisponibilité ponctuelle de l'API Admin Auth
            }
        }

        // 3. Mode inspection de l'album d'un joueur précis
        if (targetPlayerId) {
            if (
                hiddenUserIds.has(targetPlayerId) &&
                targetPlayerId !== viewerId
            ) {
                return NextResponse.json(
                    {
                        error: 'Ce joueur a choisi de masquer son album (préférence RGPD).',
                    },
                    { status: 404, headers: NO_STORE_HEADERS }
                );
            }

            const [
                { data: targetProf, error: profErr },
                rawTargetCards,
                rawTargetShowcases,
            ] = await Promise.all([
                db
                    .from('profiles')
                    .select('id, username, created_at')
                    .eq('id', targetPlayerId)
                    .single(),
                fetchSingleUserCards(db, targetPlayerId),
                serviceRoleReady
                    ? listUserShowcases(db, targetPlayerId).catch(() => [])
                    : Promise.resolve([]),
            ]);

            if (profErr || !targetProf) {
                return NextResponse.json(
                    { error: 'Joueur introuvable.' },
                    { status: 404, headers: NO_STORE_HEADERS }
                );
            }

            const cleanInventory = deduplicateInventoryItems(
                rawTargetCards,
                cardMap
            );
            const targetOwnedSet = new Set(cleanInventory.map((i) => i.cardId));

            const visibleShowcases = rawTargetShowcases
                .map((sc) => ({
                    ...sc,
                    cardIds: sc.cardIds.filter(
                        (id) => cardMap.has(id) && targetOwnedSet.has(id)
                    ),
                }))
                .filter((sc) => sc.cardIds.length > 0);

            const summary = buildPublicPlayerSummary(
                targetProf,
                cleanInventory,
                viewerId,
                viewerOwnedMap,
                cardMap
            );

            const detail: PublicPlayerDetail = {
                ...summary,
                showcaseCount: visibleShowcases.length,
                inventory: cleanInventory,
                showcases: visibleShowcases,
            };

            return NextResponse.json(
                {
                    configured: true,
                    serviceRoleMissing: !serviceRoleReady,
                    player: detail,
                    catalogCards,
                    totalCatalogCount: catalogCards.length,
                    viewerId,
                    viewerProfile,
                    viewerInventory,
                },
                { headers: NO_STORE_HEADERS }
            );
        }

        // 4. Mode annuaire global : tous les profils visibles + toutes leurs cartes débloquées
        const [{ data: profilesData, error: profilesErr }, allUserCards] =
            await Promise.all([
                db
                    .from('profiles')
                    .select('id, username, created_at')
                    .order('created_at', { ascending: true }),
                fetchAllPositiveUserCards(db),
            ]);

        if (profilesErr) throw profilesErr;

        const visibleProfiles = (profilesData || []).filter(
            (prof) => !hiddenUserIds.has(prof.id) || prof.id === viewerId
        );

        const showcaseCounts = serviceRoleReady
            ? await countUserShowcasesBatch(
                  db,
                  visibleProfiles.map((p) => p.id)
              )
            : new Map<string, number>();

        const rawCardsByUser = new Map<string, PublicPlayerInventoryItem[]>();
        for (const row of allUserCards) {
            const list = rawCardsByUser.get(row.user_id) || [];
            list.push({ cardId: row.card_id, quantity: row.quantity });
            rawCardsByUser.set(row.user_id, list);
        }

        const summaries = visibleProfiles
            .map((prof) => ({
                ...buildPublicPlayerSummary(
                    prof,
                    rawCardsByUser.get(prof.id) || [],
                    viewerId,
                    viewerOwnedMap,
                    cardMap
                ),
                showcaseCount: showcaseCounts.get(prof.id) || 0,
            }))
            .sort((a, b) => {
                if (b.uniqueCount !== a.uniqueCount) {
                    return b.uniqueCount - a.uniqueCount;
                }
                return b.totalCards - a.totalCards;
            });

        return NextResponse.json(
            {
                configured: true,
                serviceRoleMissing: !serviceRoleReady,
                players: summaries,
                catalogCards,
                totalCatalogCount: catalogCards.length,
                viewerId,
                viewerProfile,
                viewerInventory,
            },
            { headers: NO_STORE_HEADERS }
        );
    } catch (err) {
        console.error('Erreur GET /api/players:', err);
        return NextResponse.json(
            { error: 'Impossible de charger la liste des joueurs.' },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}
