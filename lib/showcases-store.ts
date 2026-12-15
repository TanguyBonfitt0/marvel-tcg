import type { SupabaseClient } from '@supabase/supabase-js';
import { isValidUuid } from '@/lib/security';
import {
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
        theme: isValidShowcaseTheme(obj.theme) ? obj.theme : 'doomsday',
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
}

/**
 * Compte rapidement le nombre de vitrines par joueur pour l'annuaire `/players`
 * sans télécharger le contenu JSON de chaque vitrine.
 */
export async function countUserShowcasesBatch(
    admin: SupabaseClient,
    userIds: string[]
): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    const validIds = userIds.filter((id) => isValidUuid(id));
    if (validIds.length === 0) return counts;

    try {
        await ensureShowcasesBucket(admin);
        const batchSize = 20;
        for (let i = 0; i < validIds.length; i += batchSize) {
            const slice = validIds.slice(i, i + batchSize);
            await Promise.all(
                slice.map(async (uid) => {
                    const { data: files } = await admin.storage
                        .from(SHOWCASES_BUCKET)
                        .list(`${SHOWCASES_PREFIX}/${uid}`, { limit: 15 });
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
    } catch {
        // Ne jamais bloquer l'annuaire si le bucket n'est pas encore initialisé
    }

    return counts;
}
