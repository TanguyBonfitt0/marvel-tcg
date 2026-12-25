import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
    createAdminSupabaseClient,
    hasServiceRoleKey,
} from '@/lib/supabase/admin';
import { fetchLiveCatalogCards } from '@/lib/server-cards';
import { getHiddenDirectoryUserIds } from '@/lib/rgpd-server';
import { deduplicateInventoryItems } from '@/lib/trade-helpers';
import {
    assertSameOrigin,
    checkRateLimit,
    getClientIp,
    isValidUuid,
    NO_STORE_SECURITY_HEADERS,
    rateLimitResponse,
    readJsonBodyWithLimit,
    withResourceLock,
} from '@/lib/security';
import {
    MAX_SHOWCASES_PER_USER,
    validateShowcaseInput,
} from '@/lib/showcases-config';
import {
    deleteUserShowcase,
    listUserShowcases,
    saveUserShowcase,
} from '@/lib/showcases-store';
import { MarvelCard, PlayerShowcase } from '@/types/tcg';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = NO_STORE_SECURITY_HEADERS;

function sanitizeShowcasesForCatalog(
    showcases: PlayerShowcase[],
    cardMap: ReadonlyMap<number, MarvelCard>
): PlayerShowcase[] {
    return showcases
        .map((sc) => ({
            ...sc,
            cardIds: sc.cardIds.filter((id) => cardMap.has(id)),
        }))
        .filter((sc) => sc.cardIds.length > 0);
}

export async function GET(request: NextRequest) {
    try {
        const ip = getClientIp(request);
        const rate = checkRateLimit('showcases-read', ip, 60, 60_000);
        if (!rate.allowed) {
            return rateLimitResponse(rate.retryAfterSeconds);
        }

        if (!isSupabaseConfigured() || !hasServiceRoleKey()) {
            return NextResponse.json(
                { error: 'Service indisponible.' },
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
                { error: 'Authentification requise.' },
                { status: 401, headers: NO_STORE_HEADERS }
            );
        }

        const viewerId = user.id;
        const requestedPlayerId =
            request.nextUrl.searchParams.get('playerId')?.trim() || null;
        if (requestedPlayerId && !isValidUuid(requestedPlayerId)) {
            return NextResponse.json(
                { error: 'Identifiant joueur invalide.' },
                { status: 400, headers: NO_STORE_HEADERS }
            );
        }

        const targetUserId = requestedPlayerId ?? viewerId;
        const admin = createAdminSupabaseClient();

        // Respect RGPD Art. 21 (FAIL-CLOSED) : ne jamais exposer les vitrines d'un joueur masqué
        if (targetUserId !== viewerId) {
            const hiddenIds = await getHiddenDirectoryUserIds(admin);
            if (hiddenIds.has(targetUserId)) {
                return NextResponse.json(
                    { error: 'Vitrines indisponibles.' },
                    { status: 404, headers: NO_STORE_HEADERS }
                );
            }
        }

        const [{ cardMap }, rawShowcases] = await Promise.all([
            fetchLiveCatalogCards(admin),
            listUserShowcases(admin, targetUserId),
        ]);

        const showcases = sanitizeShowcasesForCatalog(rawShowcases, cardMap).filter(
            (sc) => targetUserId === viewerId || sc.isPublic !== false
        );

        return NextResponse.json(
            {
                configured: true,
                showcases,
            },
            { headers: NO_STORE_HEADERS }
        );
    } catch (err) {
        console.error('Erreur GET /api/showcases:', err);
        return NextResponse.json(
            { error: 'Impossible de charger les vitrines.' },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}

export async function POST(request: Request) {
    try {
        const csrfErr = assertSameOrigin(request);
        if (csrfErr) return csrfErr;

        if (!isSupabaseConfigured() || !hasServiceRoleKey()) {
            return NextResponse.json(
                {
                    error: 'Clé serveur SUPABASE_SERVICE_ROLE_KEY requise pour sauvegarder tes vitrines.',
                },
                { status: 503 }
            );
        }

        const supabase = await createServerSupabaseClient();
        const {
            data: { user },
            error: authErr,
        } = await supabase.auth.getUser();

        if (authErr || !user) {
            return NextResponse.json(
                { error: 'Tu dois être connecté pour gérer tes vitrines.' },
                { status: 401 }
            );
        }

        const rate = checkRateLimit('showcases-write', user.id, 25, 60_000);
        if (!rate.allowed) {
            return rateLimitResponse(rate.retryAfterSeconds);
        }

        const parsedBody = await readJsonBodyWithLimit(request, 16_384);
        if (!parsedBody.ok) return parsedBody.response;
        const body = parsedBody.data;
        const admin = createAdminSupabaseClient();

        return await withResourceLock(`showcases:${user.id}`, async () => {
            // Action spéciale : réordonner l'ordre d'affichage des vitrines existantes
            if (body.action === 'reorder') {
                const orderedIds = Array.isArray(body.orderedIds)
                    ? body.orderedIds.filter(
                          (id): id is string =>
                              typeof id === 'string' && isValidUuid(id)
                      )
                    : [];

                const existing = await listUserShowcases(admin, user.id);
                const existingById = new Map(existing.map((s) => [s.id, s]));
                const nowIso = new Date().toISOString();

                const nextList: PlayerShowcase[] = [];
                const placed = new Set<string>();

                for (const id of orderedIds) {
                    const found = existingById.get(id);
                    if (found && !placed.has(id)) {
                        placed.add(id);
                        nextList.push({
                            ...found,
                            orderIndex: nextList.length,
                            updatedAt: nowIso,
                        });
                    }
                }
                for (const s of existing) {
                    if (!placed.has(s.id)) {
                        nextList.push({
                            ...s,
                            orderIndex: nextList.length,
                        });
                    }
                }

                await Promise.all(
                    nextList.map((s) => saveUserShowcase(admin, s))
                );

                return NextResponse.json({ showcases: nextList });
            }

            const rawId =
                typeof body.id === 'string' && body.id.trim()
                    ? body.id.trim()
                    : null;
            if (rawId && !isValidUuid(rawId)) {
                return NextResponse.json(
                    { error: 'Identifiant de vitrine invalide.' },
                    { status: 400 }
                );
            }

            const validated = validateShowcaseInput({
                title: body.title,
                subtitle: body.subtitle,
                layout: body.layout,
                theme: body.theme,
                frameStyle: body.frameStyle,
                showStats: body.showStats,
                isPublic: body.isPublic,
                cardIds: body.cardIds,
            });

            if (!validated.valid) {
                return NextResponse.json(
                    { error: validated.error },
                    { status: 400 }
                );
            }

            const [{ cardMap }, { data: invRows }, existingShowcases] =
                await Promise.all([
                    fetchLiveCatalogCards(admin),
                    admin
                        .from('user_cards')
                        .select('card_id, quantity')
                        .eq('user_id', user.id)
                        .gt('quantity', 0)
                        .range(0, 4999),
                    listUserShowcases(admin, user.id),
                ]);

            const cleanInv = deduplicateInventoryItems(
                (invRows || []).map((r) => ({
                    cardId: r.card_id,
                    quantity: r.quantity,
                })),
                cardMap
            );
            const ownedIds = new Set(cleanInv.map((i) => i.cardId));

            for (const cardId of validated.cardIds) {
                if (!cardMap.has(cardId)) {
                    return NextResponse.json(
                        {
                            error: `Carte #${cardId} introuvable dans le catalogue.`,
                        },
                        { status: 400 }
                    );
                }
                if (!ownedIds.has(cardId)) {
                    const name = cardMap.get(cardId)?.name || `#${cardId}`;
                    return NextResponse.json(
                        {
                            error: `Tu dois posséder ${name} dans ton album pour l’exposer en vitrine.`,
                        },
                        { status: 403 }
                    );
                }
            }

            const existingMatch = rawId
                ? existingShowcases.find((s) => s.id === rawId) ?? null
                : null;

            if (
                !existingMatch &&
                existingShowcases.length >= MAX_SHOWCASES_PER_USER
            ) {
                return NextResponse.json(
                    {
                        error: `Tu as atteint la limite de ${MAX_SHOWCASES_PER_USER} vitrines. Modifie ou supprime une vitrine existante pour en créer une nouvelle.`,
                    },
                    { status: 400 }
                );
            }

            const nowIso = new Date().toISOString();
            const saved: PlayerShowcase = {
                id: existingMatch ? existingMatch.id : crypto.randomUUID(),
                userId: user.id,
                title: validated.title,
                subtitle: validated.subtitle,
                layout: validated.layout,
                theme: validated.theme,
                frameStyle: validated.frameStyle,
                showStats: validated.showStats,
                isPublic: validated.isPublic,
                cardIds: validated.cardIds,
                orderIndex: existingMatch
                    ? existingMatch.orderIndex
                    : existingShowcases.length,
                createdAt: existingMatch ? existingMatch.createdAt : nowIso,
                updatedAt: nowIso,
            };

            await saveUserShowcase(admin, saved);
            const updatedList = await listUserShowcases(admin, user.id);

            return NextResponse.json({
                showcase: saved,
                showcases: sanitizeShowcasesForCatalog(updatedList, cardMap),
            });
        });
    } catch (err) {
        console.error('Erreur POST /api/showcases:', err);
        return NextResponse.json(
            { error: 'Erreur serveur lors de la sauvegarde de la vitrine.' },
            { status: 500 }
        );
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const csrfErr = assertSameOrigin(request);
        if (csrfErr) return csrfErr;

        const showcaseId = request.nextUrl.searchParams.get('id')?.trim() || '';
        if (!showcaseId || !isValidUuid(showcaseId)) {
            return NextResponse.json(
                { error: 'Identifiant de vitrine manquant ou invalide.' },
                { status: 400 }
            );
        }

        if (!isSupabaseConfigured() || !hasServiceRoleKey()) {
            return NextResponse.json(
                { error: 'Service non configuré.' },
                { status: 503 }
            );
        }

        const supabase = await createServerSupabaseClient();
        const {
            data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
            return NextResponse.json(
                { error: 'Non authentifié.' },
                { status: 401 }
            );
        }

        const rate = checkRateLimit('showcases-write', user.id, 25, 60_000);
        if (!rate.allowed) {
            return rateLimitResponse(rate.retryAfterSeconds);
        }

        const admin = createAdminSupabaseClient();
        await deleteUserShowcase(admin, user.id, showcaseId);
        const remaining = await listUserShowcases(admin, user.id);

        return NextResponse.json({ deleted: true, showcases: remaining });
    } catch (err) {
        console.error('Erreur DELETE /api/showcases:', err);
        return NextResponse.json(
            { error: 'Impossible de supprimer la vitrine.' },
            { status: 500 }
        );
    }
}
