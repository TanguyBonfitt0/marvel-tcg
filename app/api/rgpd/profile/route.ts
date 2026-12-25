import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
    createAdminSupabaseClient,
    hasServiceRoleKey,
} from '@/lib/supabase/admin';
import { RGPD_POLICY_VERSION } from '@/lib/rgpd';
import { invalidateHiddenDirectoryCache } from '@/lib/rgpd-server';
import {
    extractProfileCustomizationFromMetadata,
    isValidProfileBannerTheme,
    sanitizeAgentTitle,
    sanitizeProfileBio,
} from '@/lib/profile-customization';
import {
    assertSameOrigin,
    checkRateLimit,
    getClientIp,
    NO_STORE_SECURITY_HEADERS,
    rateLimitResponse,
    readJsonBodyWithLimit,
} from '@/lib/security';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = NO_STORE_SECURITY_HEADERS;

/**
 * Récupère les informations personnelles, personnalisations et préférences RGPD de l'utilisateur connecté.
 * Accès strictement authentifié (401 sans session valide).
 */
export async function GET(request: Request) {
    try {
        const ip = getClientIp(request);
        const rate = checkRateLimit('rgpd-profile-read', ip, 30, 60_000);
        if (!rate.allowed) {
            return rateLimitResponse(rate.retryAfterSeconds);
        }

        if (!isSupabaseConfigured()) {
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

        const db = hasServiceRoleKey() ? createAdminSupabaseClient() : supabase;
        const { data: profile } = await db
            .from('profiles')
            .select('id, username, credits, created_at')
            .eq('id', user.id)
            .single();

        const meta = (user.user_metadata || {}) as Record<string, unknown>;
        const customization = extractProfileCustomizationFromMetadata(meta);

        return NextResponse.json(
            {
                configured: true,
                authenticated: true,
                serviceRoleReady: hasServiceRoleKey(),
                account: {
                    id: user.id,
                    email: user.email ?? null,
                    username:
                        profile?.username ??
                        (typeof meta.username === 'string'
                            ? meta.username
                            : ''),
                    credits: profile?.credits ?? 0,
                    createdAt: profile?.created_at ?? user.created_at,
                    hideFromDirectory: Boolean(meta.rgpd_hide_from_directory),
                    consentAt:
                        typeof meta.rgpd_consent_at === 'string'
                            ? meta.rgpd_consent_at
                            : null,
                    consentVersion:
                        typeof meta.rgpd_policy_version === 'string'
                            ? meta.rgpd_policy_version
                            : null,
                    avatarCardId: customization.avatarCardId,
                    bio: customization.bio,
                    bannerTheme: customization.bannerTheme,
                    agentTitle: customization.agentTitle,
                },
            },
            { status: 200, headers: NO_STORE_HEADERS }
        );
    } catch (err) {
        console.error('Erreur GET /api/rgpd/profile:', err);
        return NextResponse.json(
            { error: 'Impossible de charger les préférences RGPD.' },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}

/**
 * Article 16 (Droit de rectification du pseudo) & Article 21 (Droit d'opposition à l'annuaire public).
 */
export async function PATCH(request: Request) {
    try {
        const csrfErr = assertSameOrigin(request);
        if (csrfErr) return csrfErr;

        if (!isSupabaseConfigured()) {
            return NextResponse.json(
                { error: 'Supabase non configuré.' },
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
                { error: 'Connexion requise.' },
                { status: 401, headers: NO_STORE_HEADERS }
            );
        }

        const rate = checkRateLimit('rgpd-profile-patch', user.id, 15, 60_000);
        if (!rate.allowed) {
            return rateLimitResponse(rate.retryAfterSeconds);
        }

        const parsedBody = await readJsonBodyWithLimit<{
            username?: unknown;
            hideFromDirectory?: unknown;
            acknowledgePolicy?: unknown;
            avatarCardId?: unknown;
            bio?: unknown;
            bannerTheme?: unknown;
            agentTitle?: unknown;
        }>(request, 6_144);
        if (!parsedBody.ok) return parsedBody.response;
        const body = parsedBody.data;

        const currentMeta = (user.user_metadata || {}) as Record<
            string,
            unknown
        >;
        const nextMeta: Record<string, unknown> = { ...currentMeta };
        let updatedUsername: string | undefined;

        if (typeof body.username === 'string') {
            const cleaned = body.username.trim();
            if (cleaned.length < 3 || cleaned.length > 24) {
                return NextResponse.json(
                    {
                        error: 'Le nom de code doit contenir entre 3 et 24 caractères.',
                    },
                    { status: 400, headers: NO_STORE_HEADERS }
                );
            }
            if (!/^[\p{L}\p{N}_\- .]+$/u.test(cleaned)) {
                return NextResponse.json(
                    {
                        error: 'Le nom de code ne peut contenir que des lettres, chiffres, espaces, tirets, points ou underscores.',
                    },
                    { status: 400, headers: NO_STORE_HEADERS }
                );
            }
            updatedUsername = cleaned;
            nextMeta.username = cleaned;
        }

        if (typeof body.hideFromDirectory === 'boolean') {
            nextMeta.rgpd_hide_from_directory = body.hideFromDirectory;
            nextMeta.rgpd_privacy_updated_at = new Date().toISOString();
        }

        if (body.acknowledgePolicy === true) {
            nextMeta.rgpd_consent_at = new Date().toISOString();
            nextMeta.rgpd_policy_version = RGPD_POLICY_VERSION;
        }

        if (typeof body.bio === 'string') {
            nextMeta.profile_bio = sanitizeProfileBio(body.bio);
        }

        if (body.bannerTheme !== undefined) {
            if (!isValidProfileBannerTheme(body.bannerTheme)) {
                return NextResponse.json(
                    { error: 'Thème de bannière invalide.' },
                    { status: 400, headers: NO_STORE_HEADERS }
                );
            }
            nextMeta.profile_banner_theme = body.bannerTheme;
        }

        if (body.agentTitle !== undefined) {
            nextMeta.profile_agent_title =
                body.agentTitle === null || body.agentTitle === ''
                    ? null
                    : sanitizeAgentTitle(body.agentTitle);
        }

        const useServiceRole = hasServiceRoleKey();
        if (
            updatedUsername &&
            !useServiceRole &&
            process.env.NODE_ENV === 'production'
        ) {
            return NextResponse.json(
                {
                    error: 'Service de mise à jour du profil indisponible (clé serveur requise).',
                },
                { status: 503, headers: NO_STORE_HEADERS }
            );
        }

        const db = useServiceRole ? createAdminSupabaseClient() : supabase;

        // Vérification côté serveur que la carte choisie en photo de profil est bien débloquée
        if (body.avatarCardId !== undefined) {
            if (body.avatarCardId === null) {
                nextMeta.profile_avatar_card_id = null;
            } else {
                const candidateId = Number(body.avatarCardId);
                if (!Number.isInteger(candidateId) || candidateId <= 0) {
                    return NextResponse.json(
                        { error: 'Identifiant de carte avatar invalide.' },
                        { status: 400, headers: NO_STORE_HEADERS }
                    );
                }
                const { data: ownedRows } = await db
                    .from('user_cards')
                    .select('id, quantity')
                    .eq('user_id', user.id)
                    .eq('card_id', candidateId)
                    .gt('quantity', 0)
                    .limit(1);

                if (!ownedRows || ownedRows.length === 0) {
                    return NextResponse.json(
                        {
                            error: 'Tu dois avoir débloqué cette carte pour la choisir en photo de profil.',
                        },
                        { status: 403, headers: NO_STORE_HEADERS }
                    );
                }
                nextMeta.profile_avatar_card_id = candidateId;
            }
        }

        if (updatedUsername) {
            const { error: profErr } = await db
                .from('profiles')
                .update({ username: updatedUsername })
                .eq('id', user.id);

            if (profErr) {
                return NextResponse.json(
                    {
                        error:
                            profErr.code === '23505'
                                ? 'Ce nom de code est déjà utilisé par un autre agent.'
                                : 'Impossible de mettre à jour le nom de code.',
                    },
                    { status: 400, headers: NO_STORE_HEADERS }
                );
            }
        }

        const { error: metaErr } = await supabase.auth.updateUser({
            data: nextMeta,
        });

        if (metaErr) {
            throw metaErr;
        }

        invalidateHiddenDirectoryCache();

        const finalCustomization =
            extractProfileCustomizationFromMetadata(nextMeta);

        return NextResponse.json(
            {
                ok: true,
                username: updatedUsername ?? (currentMeta.username as string),
                hideFromDirectory: Boolean(nextMeta.rgpd_hide_from_directory),
                consentAt:
                    typeof nextMeta.rgpd_consent_at === 'string'
                        ? nextMeta.rgpd_consent_at
                        : null,
                avatarCardId: finalCustomization.avatarCardId,
                bio: finalCustomization.bio,
                bannerTheme: finalCustomization.bannerTheme,
                agentTitle: finalCustomization.agentTitle,
            },
            { status: 200, headers: NO_STORE_HEADERS }
        );
    } catch (err) {
        console.error('Erreur PATCH /api/rgpd/profile:', err);
        return NextResponse.json(
            { error: 'Erreur lors de la mise à jour de tes préférences RGPD.' },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}
