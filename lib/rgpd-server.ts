import type { SupabaseClient } from '@supabase/supabase-js';

const HIDDEN_USERS_TTL_MS = 45_000;

let cachedHiddenUsers: { ids: Set<string>; fetchedAt: number } | null = null;
let inFlightHiddenUsers: Promise<Set<string>> | null = null;

export function invalidateHiddenDirectoryCache(): void {
    cachedHiddenUsers = null;
}

/**
 * Liste les utilisateurs ayant activé l'opt-out RGPD Art. 21 (`rgpd_hide_from_directory`)
 * avec cache mémoire 45 s et invalidation immédiate dès qu'un joueur modifie son réglage.
 */
export async function getHiddenDirectoryUserIds(
    admin: SupabaseClient
): Promise<Set<string>> {
    const now = Date.now();
    if (
        cachedHiddenUsers &&
        now - cachedHiddenUsers.fetchedAt < HIDDEN_USERS_TTL_MS
    ) {
        return cachedHiddenUsers.ids;
    }

    if (inFlightHiddenUsers) {
        return inFlightHiddenUsers;
    }

    inFlightHiddenUsers = (async () => {
        const hiddenUserIds = new Set<string>();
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
                }
                if (usersPage.users.length < 1000) break;
                page += 1;
            }
            cachedHiddenUsers = { ids: hiddenUserIds, fetchedAt: Date.now() };
        } catch {
            // Ne pas bloquer l'annuaire en cas d'indisponibilité ponctuelle de l'API Admin Auth
        }
        return hiddenUserIds;
    })().finally(() => {
        inFlightHiddenUsers = null;
    });

    return inFlightHiddenUsers;
}
