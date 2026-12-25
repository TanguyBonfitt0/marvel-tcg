import type { SupabaseClient } from '@supabase/supabase-js';
import { isValidUuid } from '@/lib/security';
import {
    isValidShowcaseFrameStyle,
    isValidShowcaseLayout,
    isValidShowcaseTheme,
} from '@/lib/showcases-config';
import { PlayerShowcase } from '@/types/tcg';

const SHOWCASES_BUCKET = 'marvel-tcg-showcases';
const SHOWCASES_PREFIX = 'showcases-v1';

let bucketReady = false;

async function ensureShowcasesBucket(admin: SupabaseClient): Promise<void> {
    if (bucketReady) return;
    const { data, error } = await admin.storage.getBucket(SHOWCASES_BUCKET);
    if (data && !error) {
        bucketReady = true;
        return;
    }

    const { error: createErr } = await admin.storage.createBucket(
        SHOWCASES_BUCKET,
        {
            public: false,
            fileSizeLimit: 262144,
        }
    );
    if (
        createErr &&
        !createErr.message.toLowerCase().includes('already exists')
    ) {
        throw createErr;
    }
    bucketReady = true;
}

function normalizeStoredShowcase(raw: unknown): PlayerShowcase | null {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Partial<PlayerShowcase>;
    if (
        typeof obj.id !== 'string' ||
        typeof obj.userId !== 'string' ||
        typeof obj.title !== 'string' ||
        !isValidShowcaseLayout(obj.layout) ||
        !Array.isArray(obj.cardIds)
    ) {
        return null;
    }

    const cleanCardIds = obj.cardIds
        .map(Number)
        .filter((id) => Number.isInteger(id) && id > 0);

    if (cleanCardIds.length === 0) return null;

    return {
        id: obj.id,
        userId: obj.userId,
        title: obj.title.trim().slice(0, 48),
        subtitle:
            typeof obj.subtitle === 'string'
                ? obj.subtitle.trim().slice(0, 90)
                : '',
        layout: obj.layout,
        theme: isValidShowcaseTheme(obj.theme) ? obj.theme : 'marvel',
        frameStyle: isValidShowcaseFrameStyle(obj.frameStyle)
            ? obj.frameStyle
            : 'comics',
        showStats: typeof obj.showStats === 'boolean' ? obj.showStats : true,
        isPublic: typeof obj.isPublic === 'boolean' ? obj.isPublic : true,
        cardIds: cleanCardIds,
        orderIndex:
            typeof obj.orderIndex === 'number' && Number.isFinite(obj.orderIndex)
                ? obj.orderIndex
                : 0,
        createdAt:
            typeof obj.createdAt === 'string'
                ? obj.createdAt
                : new Date().toISOString(),
        updatedAt:
            typeof obj.updatedAt === 'string'
                ? obj.updatedAt
                : new Date().toISOString(),
    };
}

export async function listUserShowcases(
    admin: SupabaseClient,
    userId: string
): Promise<PlayerShowcase[]> {
    if (!isValidUuid(userId)) return [];
    await ensureShowcasesBucket(admin);
    const folder = `${SHOWCASES_PREFIX}/${userId}`;
    const { data: files, error } = await admin.storage
        .from(SHOWCASES_BUCKET)
        .list(folder, { limit: 25 });

    if (error || !files || files.length === 0) return [];

    const jsonFiles = files.filter((f) => f.name.endsWith('.json'));
    const loaded = await Promise.all(
        jsonFiles.map(async (f) => {
            const { data: blob } = await admin.storage
                .from(SHOWCASES_BUCKET)
                .download(`${folder}/${f.name}`);
            if (!blob) return null;
            try {
                return normalizeStoredShowcase(JSON.parse(await blob.text()));
            } catch {
                return null;
            }
        })
    );

    return loaded
        .filter((s): s is PlayerShowcase => s !== null)
        .sort((a, b) => {
            if (a.orderIndex !== b.orderIndex) {
                return a.orderIndex - b.orderIndex;
            }
            return (
                new Date(b.updatedAt).getTime() -
                new Date(a.updatedAt).getTime()
            );
        });
}

const SHOWCASE_COUNTS_TTL_MS = 60_000;
let cachedShowcaseCounts: {
    counts: Map<string, number>;
    fetchedAt: number;
} | null = null;
let inFlightShowcaseCounts: Promise<Map<string, number>> | null = null;

export function invalidateShowcaseCountsCache(): void {
    cachedShowcaseCounts = null;
}

export async function saveUserShowcase(
    admin: SupabaseClient,
    showcase: PlayerShowcase
): Promise<void> {
    if (!isValidUuid(showcase.userId) || !isValidUuid(showcase.id)) {
        throw new Error('Identifiant utilisateur ou vitrine invalide.');
    }
    await ensureShowcasesBucket(admin);
    const path = `${SHOWCASES_PREFIX}/${showcase.userId}/${showcase.id}.json`;

    const { error } = await admin.storage
        .from(SHOWCASES_BUCKET)
        .upload(path, JSON.stringify(showcase), {
            contentType: 'application/json',
            upsert: true,
        });
    if (error) throw error;
    invalidateShowcaseCountsCache();
}

export async function deleteUserShowcase(
    admin: SupabaseClient,
    userId: string,
    showcaseId: string
): Promise<void> {
    if (!isValidUuid(userId) || !isValidUuid(showcaseId)) {
        throw new Error('Identifiant utilisateur ou vitrine invalide.');
    }
    await ensureShowcasesBucket(admin);
    await admin.storage
        .from(SHOWCASES_BUCKET)
        .remove([`${SHOWCASES_PREFIX}/${userId}/${showcaseId}.json`]);
    invalidateShowcaseCountsCache();
}

export async function deleteAllUserShowcases(
    admin: SupabaseClient,
    userId: string
): Promise<void> {
    if (!isValidUuid(userId)) return;
    await ensureShowcasesBucket(admin);
    const folder = `${SHOWCASES_PREFIX}/${userId}`;
    const { data: files } = await admin.storage
        .from(SHOWCASES_BUCKET)
        .list(folder, { limit: 50 });

    if (!files || files.length === 0) return;
    const paths = files
        .filter((f) => f.name.endsWith('.json'))
        .map((f) => `${folder}/${f.name}`);

    if (paths.length > 0) {
        await admin.storage.from(SHOWCASES_BUCKET).remove(paths);
    }
    invalidateShowcaseCountsCache();
}

/**
 * Compte rapidement le nombre de vitrines par joueur pour l'annuaire `/players` :
 * 1 seul listage racine (`showcases-v1`) pour ne scanner que les joueurs ayant réellement des vitrines
 * + cache mémoire 60 s invalidé instantanément à chaque sauvegarde/suppression.
 */
export async function countUserShowcasesBatch(
    admin: SupabaseClient,
    userIds: string[]
): Promise<Map<string, number>> {
    const validSet = new Set(userIds.filter((id) => isValidUuid(id)));
    if (validSet.size === 0) return new Map();

    const now = Date.now();
    if (
        cachedShowcaseCounts &&
        now - cachedShowcaseCounts.fetchedAt < SHOWCASE_COUNTS_TTL_MS
    ) {
        const filtered = new Map<string, number>();
        for (const uid of validSet) {
            const c = cachedShowcaseCounts.counts.get(uid);
            if (c) filtered.set(uid, c);
        }
        return filtered;
    }

    if (!inFlightShowcaseCounts) {
        inFlightShowcaseCounts = (async () => {
            const counts = new Map<string, number>();
            try {
                await ensureShowcasesBucket(admin);
                const { data: rootFolders } = await admin.storage
                    .from(SHOWCASES_BUCKET)
                    .list(SHOWCASES_PREFIX, { limit: 500 });

                const activeUserFolders = (rootFolders || [])
                    .map((entry) => entry.name)
                    .filter((name) => isValidUuid(name));

                const batchSize = 20;
                for (let i = 0; i < activeUserFolders.length; i += batchSize) {
                    const slice = activeUserFolders.slice(i, i + batchSize);
                    await Promise.all(
                        slice.map(async (uid) => {
                            const { data: files } = await admin.storage
                                .from(SHOWCASES_BUCKET)
                                .list(`${SHOWCASES_PREFIX}/${uid}`, {
                                    limit: 15,
                                });
                            if (files && files.length > 0) {
                                const jsonCount = files.filter((f) =>
                                    f.name.endsWith('.json')
                                ).length;
                                if (jsonCount > 0) {
                                    counts.set(uid, jsonCount);
                                }
                            }
                        })
                    );
                }

                cachedShowcaseCounts = { counts, fetchedAt: Date.now() };
            } catch {
                // Ne jamais bloquer l'annuaire si le bucket n'est pas encore initialisé
            }
            return counts;
        })().finally(() => {
            inFlightShowcaseCounts = null;
        });
    }

    const allCounts = await inFlightShowcaseCounts;
    const filtered = new Map<string, number>();
    for (const uid of validSet) {
        const c = allCounts.get(uid);
        if (c) filtered.set(uid, c);
    }
    return filtered;
}
