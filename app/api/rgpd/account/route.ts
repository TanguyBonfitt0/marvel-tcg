import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
    createAdminSupabaseClient,
    hasServiceRoleKey,
} from '@/lib/supabase/admin';
import { deleteUserArenaDeck, listUserArenaDecks } from '@/lib/arena-store';
import { deleteAllUserShowcases } from '@/lib/showcases-store';
import { invalidateHiddenDirectoryCache } from '@/lib/rgpd-server';
import { listStoredTrades, resolveTradeRecord } from '@/lib/trades-store';
import {
    assertSameOrigin,
    checkRateLimit,
    NO_STORE_SECURITY_HEADERS,
    rateLimitResponse,
    readJsonBodyWithLimit,
} from '@/lib/security';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = NO_STORE_SECURITY_HEADERS;

/**
 * Article 17 du RGPD : Droit à l'effacement (« Droit à l'oubli »).
 * Supprime définitivement le compte, l'inventaire de cartes, les escouades d'Arène,
 * annule les échanges en attente et efface le compte d'authentification Supabase.
 */
export async function DELETE(request: Request) {
    try {
        const csrfErr = assertSameOrigin(request);
        if (csrfErr) return csrfErr;

        if (!isSupabaseConfigured()) {
            return NextResponse.json(
                { error: 'Supabase non configuré.' },
                { status: 503, headers: NO_STORE_HEADERS }
            );
        }

        const parsedBody = await readJsonBodyWithLimit<{
            confirmation?: unknown;
        }>(request, 2_048);
        if (!parsedBody.ok) return parsedBody.response;
        const body = parsedBody.data;

        if (
            typeof body.confirmation !== 'string' ||
            body.confirmation.trim().toUpperCase() !== 'SUPPRIMER'
        ) {
            return NextResponse.json(
                {
                    error: 'Confirmation invalide. Saisis exactement le mot SUPPRIMER.',
                },
                { status: 400, headers: NO_STORE_HEADERS }
            );
        }

        const supabase = await createServerSupabaseClient();
        const {
            data: { user },
            error: authErr,
        } = await supabase.auth.getUser();

        if (authErr || !user) {
            return NextResponse.json(
                { error: 'Connexion requise pour supprimer ton compte.' },
                { status: 401, headers: NO_STORE_HEADERS }
            );
        }

        const rate = checkRateLimit('rgpd-account-delete', user.id, 3, 5 * 60_000);
        if (!rate.allowed) {
            return rateLimitResponse(rate.retryAfterSeconds);
        }

        const serviceRole = hasServiceRoleKey();
        const db = serviceRole ? createAdminSupabaseClient() : supabase;

        // 1. Annuler les offres d'échange en attente créées par cet utilisateur
        if (serviceRole) {
            try {
                const { pending } = await listStoredTrades(db);
                const ownPending = pending.filter(
                    (t) => t.senderId === user.id || t.receiverId === user.id
                );
                await Promise.all(
                    ownPending.map((offer) =>
                        resolveTradeRecord(db, {
                            ...offer,
                            senderUsername:
                                offer.senderId === user.id
                                    ? 'Agent supprimé'
                                    : offer.senderUsername,
                            receiverUsername:
                                offer.receiverId === user.id
                                    ? 'Agent supprimé'
                                    : offer.receiverUsername,
                            status:
                                offer.senderId === user.id
                                    ? 'cancelled'
                                    : 'declined',
                            resolvedAt: new Date().toISOString(),
                        }).catch(() => undefined)
                    )
                );
            } catch {
                // Poursuivre la suppression même si la table/bucket d'échanges est vide
            }

            // 2. Supprimer les escouades d'Arène dans le bucket `marvel-tcg-arena`
            try {
                const decks = await listUserArenaDecks(db, user.id);
                await Promise.all(
                    decks.map((d) =>
                        deleteUserArenaDeck(db, user.id, d.id).catch(
                            () => undefined
                        )
                    )
                );
            } catch {
                // Ignorer si aucune escouade
            }

            // 2b. Supprimer les vitrines d'exposition dans le bucket `marvel-tcg-showcases`
            try {
                await deleteAllUserShowcases(db, user.id);
            } catch {
                // Ignorer si aucune vitrine
            }
            invalidateHiddenDirectoryCache();

            // 3. Nettoyer les salons PvP ouverts dans `arena_matches` (si la table existe)
            try {
                await db
                    .from('arena_matches')
                    .delete()
                    .eq('host_id', user.id);
            } catch {
                // Table optionnelle
            }
        }

        // 4. Supprimer toutes les cartes de l'inventaire (`user_cards`)
        await db.from('user_cards').delete().eq('user_id', user.id);

        // 5. Supprimer le profil (`profiles`)
        await db.from('profiles').delete().eq('id', user.id);

        // 6. Supprimer définitivement le compte Supabase Auth (`auth.users`)
        let authDeleted = false;
        if (serviceRole) {
            const { error: delAuthErr } = await db.auth.admin.deleteUser(
                user.id
            );
            if (!delAuthErr) {
                authDeleted = true;
            }
        }

        // 7. Fermer proprement la session et effacer les cookies d'authentification
        await supabase.auth.signOut().catch(() => undefined);

        return NextResponse.json(
            {
                deleted: true,
                authDeleted,
                message: authDeleted
                    ? 'Ton compte et l’ensemble de tes données personnelles ont été définitivement supprimés.'
                    : 'Tes données de jeu (profil, album, escouades) ont été supprimées et ta session fermée. Contacte le responsable de traitement pour finaliser l’effacement du compte d’authentification (clé serveur absente).',
            },
            { status: 200, headers: NO_STORE_HEADERS }
        );
    } catch (err) {
        console.error('Erreur DELETE /api/rgpd/account:', err);
        return NextResponse.json(
            {
                error: 'Erreur serveur lors de la suppression définitive du compte.',
            },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}
