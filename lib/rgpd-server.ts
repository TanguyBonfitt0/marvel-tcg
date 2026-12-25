import type { SupabaseClient } from '@supabase/supabase-js';
import { extractProfileCustomizationFromMetadata } from '@/lib/profile-customization';
import { ProfileCustomization } from '@/types/tcg';

const DIRECTORY_META_TTL_MS = 45_000;

export interface DirectoryUsersMeta {
    hiddenUserIds: Set<string>;
    customizationByUserId: Map<string, ProfileCustomization>;
}

let cachedDirectoryMeta: {
    data: DirectoryUsersMeta;
    fetchedAt: number;
} | null = null;
let inFlightDirectoryMeta: Promise<DirectoryUsersMeta> | null = null;

export function invalidateHiddenDirectoryCache(): void {
    cachedDirectoryMeta = null;
}

/**
 * Charge et met en cache (45 s) les préférences RGPD (Art. 21) et les
 * personnalisations publiques (PP, bio, bannière, titre d'agent) de tous les
 * utilisateurs en un seul parcours admin.auth.listUsers.
 */
export async function getDirectoryUsersMeta(
    admin: SupabaseClient
): Promise<DirectoryUsersMeta> {
    const now = Date.now();
    if (
        cachedDirectoryMeta &&
        now - cachedDirectoryMeta.fetchedAt < DIRECTORY_META_TTL_MS
    ) {
        return cachedDirectoryMeta.data;
    }

    if (inFlightDirectoryMeta) {
        return inFlightDirectoryMeta;
    }

    inFlightDirectoryMeta = (async () => {
        const hiddenUserIds = new Set<string>();
        const customizationByUserId = new Map<string, ProfileCustomization>();
        try {
            let page = 1;
            while (page <= 10) {
                const { data: usersPage, error: usersErr } =
                    await admin.auth.admin.listUsers({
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
                    customizationByUserId.set(
                        u.id,
                        extractProfileCustomizationFromMetadata(meta)
                    );
                }
                if (usersPage.users.length < 1000) break;
                page += 1;
            }
            cachedDirectoryMeta = {
                data: { hiddenUserIds, customizationByUserId },
                fetchedAt: Date.now(),
            };
        } catch {
            // Ne pas bloquer l'annuaire en cas d'indisponibilité ponctuelle de l'API Admin Auth
        }
        return { hiddenUserIds, customizationByUserId };
    })().finally(() => {
        inFlightDirectoryMeta = null;
    });

    return inFlightDirectoryMeta;
}

/**
 * Liste les utilisateurs ayant activé l'opt-out RGPD Art. 21 (`rgpd_hide_from_directory`).
 */
export async function getHiddenDirectoryUserIds(
    admin: SupabaseClient
): Promise<Set<string>> {
    const meta = await getDirectoryUsersMeta(admin);
    return meta.hiddenUserIds;
}
