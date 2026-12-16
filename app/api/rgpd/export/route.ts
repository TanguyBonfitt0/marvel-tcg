import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
    createAdminSupabaseClient,
    hasServiceRoleKey,
} from '@/lib/supabase/admin';
import { fetchLiveCatalogCards } from '@/lib/server-cards';
import { deduplicateInventoryItems } from '@/lib/trade-helpers';
import { listUserArenaDecks } from '@/lib/arena-store';
import { listUserShowcases } from '@/lib/showcases-store';
import { listStoredTrades } from '@/lib/trades-store';
import { RGPD_POLICY_VERSION } from '@/lib/rgpd';
import {
    checkRateLimit,
    getClientIp,
    NO_STORE_SECURITY_HEADERS,
    rateLimitResponse,
} from '@/lib/security';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = NO_STORE_SECURITY_HEADERS;

/**
 * Article 15 (Droit d'accès) & Article 20 (Droit à la portabilité) du RGPD.
 * Exporte l'intégralité des données personnelles associées à l'utilisateur connecté au format JSON structuré.
 */
export async function GET(request: Request) {
    try {
        const ip = getClientIp(request);
        const ipRate = checkRateLimit('rgpd-export-ip', ip, 10, 5 * 60_000);
        if (!ipRate.allowed) {
            return rateLimitResponse(ipRate.retryAfterSeconds);
        }

        if (!isSupabaseConfigured()) {
            return NextResponse.json(
                { error: 'Supabase non configuré sur cet environnement.' },
                { status: 503, headers: NO_STORE_HEADERS }
            );
        }

        const supabase = await createServerSupabaseClient();
        const {
            data: { user },
            error: authErr,
        } = await supabase.auth.getUser();

        if (authErr || !user) {
            return NextResponse.json(
                {
                    error: 'Connexion requise pour exporter tes données personnelles.',
                },
                { status: 401, headers: NO_STORE_HEADERS }
            );
        }

        const rate = checkRateLimit('rgpd-export', user.id, 5, 5 * 60_000);
        if (!rate.allowed) {
            return rateLimitResponse(rate.retryAfterSeconds);
        }

        const serviceRole = hasServiceRoleKey();
        const db = serviceRole ? createAdminSupabaseClient() : supabase;

        const [
            { cardMap },
            { data: profile },
            { data: rawCards },
            decks,
            showcases,
            tradesBundle,
        ] = await Promise.all([
            fetchLiveCatalogCards(db, { includeUnreleased: true }),
            db.from('profiles').select('*').eq('id', user.id).single(),
            db
                .from('user_cards')
                .select('card_id, quantity, obtained_at')
                .eq('user_id', user.id)
                .gt('quantity', 0)
                .order('card_id', { ascending: true })
                .range(0, 4999),
            serviceRole
                ? listUserArenaDecks(db, user.id).catch(() => [])
                : Promise.resolve([]),
            serviceRole
                ? listUserShowcases(db, user.id).catch(() => [])
                : Promise.resolve([]),
            serviceRole
                ? listStoredTrades(db).catch(() => ({
                      pending: [],
                      history: [],
                  }))
                : Promise.resolve({ pending: [], history: [] }),
        ]);

        const deduplicated = deduplicateInventoryItems(
            (rawCards || []).map((r) => ({
                cardId: r.card_id,
                quantity: r.quantity,
            })),
            cardMap
        );

        const enrichedInventory = deduplicated.map((item) => {
            const card = cardMap.get(item.cardId);
            return {
                cardId: item.cardId,
                name: card?.name ?? `Carte #${item.cardId}`,
                rarity: card?.rarity ?? 'common',
                quantity: item.quantity,
            };
        });

        const userPendingTrades = tradesBundle.pending.filter(
            (t) => t.senderId === user.id || t.receiverId === user.id
        );
        const userHistoryTrades = tradesBundle.history.filter(
            (t) =>
                t.senderId === user.id ||
                t.receiverId === user.id ||
                t.acceptedById === user.id
        );

        const metadata = (user.user_metadata || {}) as Record<string, unknown>;

        const exportPayload = {
            meta: {
                service: 'MARVEL TCG',
                regulation: 'RGPD (Règlement UE 2016/679) — Art. 15 & Art. 20',
                policyVersion: RGPD_POLICY_VERSION,
                exportedAt: new Date().toISOString(),
            },
            account: {
                id: user.id,
                email: user.email ?? null,
                emailConfirmedAt: user.email_confirmed_at ?? null,
                createdAt: user.created_at,
                lastSignInAt: user.last_sign_in_at ?? null,
            },
            privacyAndConsent: {
                policyConsentAt:
                    typeof metadata.rgpd_consent_at === 'string'
                        ? metadata.rgpd_consent_at
                        : null,
                policyConsentVersion:
                    typeof metadata.rgpd_policy_version === 'string'
                        ? metadata.rgpd_policy_version
                        : null,
                hideFromPublicDirectory: Boolean(
                    metadata.rgpd_hide_from_directory
                ),
            },
            profile: profile ?? null,
            inventorySummary: {
                uniqueCards: enrichedInventory.length,
                totalCopies: enrichedInventory.reduce(
                    (sum, c) => sum + c.quantity,
                    0
                ),
            },
            inventory: enrichedInventory,
            showcases,
            arenaSquads: decks,
            trades: {
                pending: userPendingTrades,
                history: userHistoryTrades,
            },
        };

        const dateStamp = new Date().toISOString().slice(0, 10);

        return new NextResponse(JSON.stringify(exportPayload, null, 2), {
            status: 200,
            headers: {
                ...NO_STORE_HEADERS,
                'Content-Type': 'application/json; charset=utf-8',
                'Content-Disposition': `attachment; filename="marvel-tcg-donnees-rgpd-${dateStamp}.json"`,
            },
        });
    } catch (err) {
        console.error('Erreur GET /api/rgpd/export:', err);
        return NextResponse.json(
            { error: 'Erreur lors de la génération de l’export RGPD.' },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}
