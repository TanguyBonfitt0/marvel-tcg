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
    NO_STORE_SECURITY_HEADERS,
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
import { getDirectoryUsersMeta } from '@/lib/rgpd-server';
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

const NO_STORE_HEADERS = NO_STORE_SECURITY_HEADERS;

interface PublicProfileDirectoryRow {
    id: string;
    username: string;
    created_at: string;
}

interface DirectorySnapshot {
    profilesData: PublicProfileDirectoryRow[];
    allUserCards: RawUserCardRow[];
}

const DIRECTORY_SNAPSHOT_TTL_MS = 20_000;
let directorySnapshotCache: {
    data: DirectorySnapshot;
    expiresAt: number;
} | null = null;
let directorySnapshotInflight: Promise<DirectorySnapshot> | null = null;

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

async function fetchGlobalDirectorySnapshot(
    db: SupabaseClient,
    canCache: boolean
): Promise<DirectorySnapshot> {
    if (canCache) {
        const now = Date.now();
        if (
            directorySnapshotCache &&
            directorySnapshotCache.expiresAt > now
        ) {
            return directorySnapshotCache.data;
        }
        if (directorySnapshotInflight) {
            return directorySnapshotInflight;
        }
    }

    const loadPromise = (async (): Promise<DirectorySnapshot> => {
        const [{ data: profilesData, error: profilesErr }, allUserCards] =
            await Promise.all([
                db
                    .from('profiles')
                    .select('id, username, created_at')
                    .order('created_at', { ascending: true }),
                fetchAllPositiveUserCards(db),
            ]);

        if (profilesErr) throw profilesErr;
        const normalizedProfiles: PublicProfileDirectoryRow[] = (
            (profilesData as Array<{
                id: string;
                username: string | null;
                created_at: string;
            }>) || []
        ).map((row) => ({
            id: row.id,
            username: row.username || 'Agent',
            created_at: row.created_at,
        }));
        return {
            profilesData: normalizedProfiles,
            allUserCards,
        };
    })();

    if (!canCache) {
        return loadPromise;
    }

    directorySnapshotInflight = loadPromise;
    try {
        const result = await loadPromise;
        directorySnapshotCache = {
            data: result,
            expiresAt: Date.now() + DIRECTORY_SNAPSHOT_TTL_MS,
        };
        return result;
    } finally {
        if (directorySnapshotInflight === loadPromise) {
            directorySnapshotInflight = null;
        }
    }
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
        const omitCatalog =
            request.nextUrl.searchParams.get('omitCatalog') === '1';
        if (targetPlayerId && !isValidUuid(targetPlayerId)) {
            return NextResponse.json(
                { error: 'Identifiant joueur invalide.' },
                { status: 400, headers: NO_STORE_HEADERS }
            );
        }

        if (!isSupabaseConfigured()) {
            return NextResponse.json(
                { error: 'Service indisponible.' },
                { status: 503, headers: NO_STORE_HEADERS }
            );
        }

        const serverClient = await createServerSupabaseClient();
        const {
            data: { user },
            error: authErr,
        } = await serverClient.auth.getUser();

        if (authErr || !user) {
            return NextResponse.json(
                {
                    error: 'Authentification requise pour consulter l’annuaire des agents.',
                },
                { status: 401, headers: NO_STORE_HEADERS }
            );
        }

        const viewerId = user.id;

        const serviceRoleReady = hasServiceRoleKey();
        const db: SupabaseClient = serviceRoleReady
            ? createAdminSupabaseClient()
            : serverClient;

        // 1. Mode inspection du profil public d'un joueur précis — toutes les requêtes Supabase indépendantes en 1 seul aller-retour parallèle
        if (targetPlayerId) {
            const isSelf = targetPlayerId === viewerId;
            const [
                { cards: catalogCards, cardMap },
                { data: prof },
                rawViewerCards,
                directoryMeta,
                targetProfRes,
                rawTargetCardsOrNull,
                rawTargetShowcases,
            ] = await Promise.all([
                fetchLiveCatalogCards(db),
                db.from('profiles').select('*').eq('id', viewerId).single(),
                fetchSingleUserCards(db, viewerId),
                serviceRoleReady
                    ? getDirectoryUsersMeta(db)
                    : Promise.resolve({
                          hiddenUserIds: new Set<string>(),
                          customizationByUserId: new Map(),
                      }),
                isSelf
                    ? Promise.resolve(null)
                    : db
                          .from('profiles')
                          .select('id, username, created_at')
                          .eq('id', targetPlayerId)
                          .single(),
                isSelf
                    ? Promise.resolve(null)
                    : fetchSingleUserCards(db, targetPlayerId),
                serviceRoleReady
                    ? listUserShowcases(db, targetPlayerId).catch(() => [])
                    : Promise.resolve([]),
            ]);

            const { hiddenUserIds, customizationByUserId } = directoryMeta;

            if (hiddenUserIds.has(targetPlayerId) && !isSelf) {
                return NextResponse.json(
                    {
                        error: 'Ce joueur a choisi de masquer son profil (préférence RGPD).',
                    },
                    { status: 404, headers: NO_STORE_HEADERS }
                );
            }

            const viewerProfile: PlayerProfile | null = prof
                ? (prof as PlayerProfile)
                : null;
            const viewerInventory = deduplicateInventoryItems(
                rawViewerCards,
                cardMap
            );
            const viewerOwnedMap = new Map<number, number>();
            for (const item of viewerInventory) {
                viewerOwnedMap.set(item.cardId, item.quantity);
            }

            const targetProf = isSelf
                ? viewerProfile
                    ? {
                          id: viewerProfile.id,
                          username: viewerProfile.username,
                          created_at: viewerProfile.created_at,
                      }
                    : null
                : (targetProfRes?.data ?? null);

            if ((!isSelf && targetProfRes?.error) || !targetProf) {
                return NextResponse.json(
                    { error: 'Joueur introuvable.' },
                    { status: 404, headers: NO_STORE_HEADERS }
                );
            }

            const cleanInventory = isSelf
                ? viewerInventory
                : deduplicateInventoryItems(
                      rawTargetCardsOrNull || [],
                      cardMap
                  );
            const targetOwnedSet = new Set(cleanInventory.map((i) => i.cardId));

            const visibleShowcases = rawTargetShowcases
                .filter((sc) => isSelf || sc.isPublic !== false)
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
            const custom = customizationByUserId.get(targetPlayerId);

            const detail: PublicPlayerDetail = {
                ...summary,
                showcaseCount: visibleShowcases.length,
                avatarCardId:
                    custom?.avatarCardId &&
                    targetOwnedSet.has(custom.avatarCardId)
                        ? custom.avatarCardId
                        : null,
                bio: custom?.bio ?? '',
                bannerTheme: custom?.bannerTheme ?? 'marvel',
                agentTitle: custom?.agentTitle ?? null,
                inventory: cleanInventory,
                showcases: visibleShowcases,
            };

            return NextResponse.json(
                {
                    configured: true,
                    serviceRoleMissing: !serviceRoleReady,
                    player: detail,
                    ...(omitCatalog ? {} : { catalogCards }),
                    totalCatalogCount: catalogCards.length,
                    viewerId,
                    viewerProfile,
                    viewerInventory,
                },
                { headers: NO_STORE_HEADERS }
            );
        }

        // 2. Mode annuaire global : toutes les sources indépendantes chargées en parallèle
        const [
            { cards: catalogCards, cardMap },
            { data: prof },
            rawViewerCards,
            directoryMeta,
            { profilesData, allUserCards },
        ] = await Promise.all([
            fetchLiveCatalogCards(db),
            db.from('profiles').select('*').eq('id', viewerId).single(),
            fetchSingleUserCards(db, viewerId),
            serviceRoleReady
                ? getDirectoryUsersMeta(db)
                : Promise.resolve({
                      hiddenUserIds: new Set<string>(),
                      customizationByUserId: new Map(),
                  }),
            fetchGlobalDirectorySnapshot(db, serviceRoleReady),
        ]);

        const viewerProfile: PlayerProfile | null = prof
            ? (prof as PlayerProfile)
            : null;
        const viewerInventory = deduplicateInventoryItems(
            rawViewerCards,
            cardMap
        );
        const viewerOwnedMap = new Map<number, number>();
        for (const item of viewerInventory) {
            viewerOwnedMap.set(item.cardId, item.quantity);
        }
        const { hiddenUserIds, customizationByUserId } = directoryMeta;

        const visibleProfiles = profilesData.filter(
            (p) => !hiddenUserIds.has(p.id) || p.id === viewerId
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
            .map((prof) => {
                const custom = customizationByUserId.get(prof.id);
                return {
                    ...buildPublicPlayerSummary(
                        prof,
                        rawCardsByUser.get(prof.id) || [],
                        viewerId,
                        viewerOwnedMap,
                        cardMap
                    ),
                    showcaseCount: showcaseCounts.get(prof.id) || 0,
                    avatarCardId: custom?.avatarCardId ?? null,
                    bio: custom?.bio ?? '',
                    bannerTheme: custom?.bannerTheme ?? 'marvel',
                    agentTitle: custom?.agentTitle ?? null,
                };
            })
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
                ...(omitCatalog ? {} : { catalogCards }),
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
