import crypto from 'crypto';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { isValidUuid } from '@/lib/security';

const SECURITY_BUCKET = 'marvel-tcg-security';
const CLAIM_FOLDER = 'incursion-free-claims-v1';

let securityBucketVerified = false;

/**
 * Cache positif uniquement (monotone) : une fois qu'un utilisateur a consommé
 * son 1er Booster Incursion offert, il ne peut JAMAIS redevenir éligible.
 * Accélère /api/doomsday/status sans jamais risquer de faux négatif.
 */
const MAX_CLAIMED_CACHE = 5000;
const confirmedClaimedUsers = new Set<string>();

function rememberClaimed(userId: string): void {
    if (confirmedClaimedUsers.size >= MAX_CLAIMED_CACHE) {
        confirmedClaimedUsers.clear();
    }
    confirmedClaimedUsers.add(userId);
}

/**
 * Normalise une adresse email pour l'empreinte anti-fraude (RGPD Art. 6.1(f)) :
 * - minuscules + trim
 * - supprime les sous-adresses `+alias`
 * - pour Gmail/Googlemail, ignore les points dans la partie locale (`a.b+1@gmail.com` -> `ab@gmail.com`)
 * Aucun email en clair n'est jamais stocké dans le bucket de sécurité.
 */
export function canonicalizeEmailForAntiFraud(
    email: string | null | undefined
): string | null {
    if (!email || typeof email !== 'string') return null;
    const cleaned = email.trim().toLowerCase();
    const atIdx = cleaned.lastIndexOf('@');
    if (atIdx <= 0 || atIdx === cleaned.length - 1) return null;

    let local = cleaned.slice(0, atIdx);
    let domain = cleaned.slice(atIdx + 1);

    const plusIdx = local.indexOf('+');
    if (plusIdx !== -1) {
        local = local.slice(0, plusIdx);
    }

    if (domain === 'googlemail.com') {
        domain = 'gmail.com';
    }
    if (domain === 'gmail.com') {
        local = local.replace(/\./g, '');
    }

    if (!local || !domain) return null;
    return `${local}@${domain}`;
}

/**
 * Empreinte HMAC-SHA256 non réversible liée à la clé serveur Supabase.
 */
export function computeEmailAntiFraudHash(
    email: string | null | undefined
): string | null {
    const canonical = canonicalizeEmailForAntiFraud(email);
    if (!canonical) return null;

    const rawSecret =
        process.env.INCURSION_CLAIM_HMAC_SECRET?.trim() ||
        process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!rawSecret) return null;

    const derivedKey = crypto
        .createHash('sha256')
        .update(`marvel-tcg-anti-fraud-key-v1:${rawSecret}`)
        .digest();

    return crypto
        .createHmac('sha256', derivedKey)
        .update(`incursion-free-email-v1:${canonical}`)
        .digest('hex');
}

function isAlreadyExistsError(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false;
    const e = err as {
        message?: string;
        statusCode?: string | number;
        status?: number;
        error?: string;
    };
    if (
        e.statusCode === '409' ||
        e.statusCode === 409 ||
        e.status === 409
    ) {
        return true;
    }
    const msg = `${e.message || ''} ${e.error || ''}`.toLowerCase();
    return (
        msg.includes('already exists') ||
        msg.includes('duplicate') ||
        msg.includes('resource already exists')
    );
}

async function ensureSecurityBucket(admin: SupabaseClient): Promise<void> {
    if (securityBucketVerified) return;

    const { data, error } = await admin.storage.getBucket(SECURITY_BUCKET);
    if (data && !error) {
        securityBucketVerified = true;
        return;
    }

    const { error: createErr } = await admin.storage.createBucket(
        SECURITY_BUCKET,
        {
            public: false,
            fileSizeLimit: 4096,
        }
    );

    if (createErr && !isAlreadyExistsError(createErr)) {
        throw createErr;
    }

    securityBucketVerified = true;
}

async function securityReceiptExists(
    admin: SupabaseClient,
    filename: string
): Promise<boolean> {
    const { data: files, error } = await admin.storage
        .from(SECURITY_BUCKET)
        .list(CLAIM_FOLDER, {
            limit: 10,
            search: filename,
        });

    if (error) {
        throw error;
    }

    return Boolean(files?.some((f) => f.name === filename));
}

function hasAppMetadataClaim(user: Pick<User, 'app_metadata'>): boolean {
    const appMeta = (user.app_metadata || {}) as Record<string, unknown>;
    return Boolean(appMeta.incursion_free_claimed_at);
}

function hasLegacyUserMetadataClaim(
    user: Pick<User, 'user_metadata'>
): boolean {
    const userMeta = (user.user_metadata || {}) as Record<string, unknown>;
    return Boolean(userMeta.incursion_free_claimed_at);
}

async function writeAppMetadataClaim(
    admin: SupabaseClient,
    user: Pick<User, 'id' | 'app_metadata'>,
    claimedAtIso: string
): Promise<void> {
    const currentAppMeta = (user.app_metadata || {}) as Record<string, unknown>;
    if (currentAppMeta.incursion_free_claimed_at) return;

    await admin.auth.admin.updateUserById(user.id, {
        app_metadata: {
            ...currentAppMeta,
            incursion_free_claimed_at: claimedAtIso,
        },
    });
}

async function backfillSecurityReceipts(
    admin: SupabaseClient,
    user: Pick<User, 'id' | 'email' | 'app_metadata'>,
    claimedAtIso: string
): Promise<void> {
    try {
        await ensureSecurityBucket(admin);
        const userPayload = JSON.stringify({
            v: 1,
            userId: user.id,
            claimedAt: claimedAtIso,
            source: 'backfill',
        });
        const emailHash = computeEmailAntiFraudHash(user.email);

        await Promise.all([
            admin.storage
                .from(SECURITY_BUCKET)
                .upload(`${CLAIM_FOLDER}/user-${user.id}.json`, userPayload, {
                    contentType: 'application/json',
                    upsert: false,
                })
                .catch(() => undefined),
            emailHash
                ? admin.storage
                      .from(SECURITY_BUCKET)
                      .upload(
                          `${CLAIM_FOLDER}/email-${emailHash}.json`,
                          JSON.stringify({
                              v: 1,
                              claimedAt: claimedAtIso,
                              source: 'backfill',
                          }),
                          {
                              contentType: 'application/json',
                              upsert: false,
                          }
                      )
                      .catch(() => undefined)
                : Promise.resolve(),
            writeAppMetadataClaim(admin, user, claimedAtIso).catch(
                () => undefined
            ),
        ]);
    } catch {
        // Backfill non bloquant
    }
}

/**
 * Vérifie de façon infalsifiable (server-only) si un utilisateur a déjà consommé
 * son 1er Booster Incursion Doomsday gratuit :
 * 1. Cache positif en mémoire
 * 2. `app_metadata` (non modifiable par le joueur via `/auth/v1/user`)
 * 3. Reçu privé `user-<id>.json` dans le bucket `marvel-tcg-security` (`service_role` uniquement)
 * 4. Empreinte HMAC d'email `email-<hmac>.json` (anti suppression/recréation & alias Gmail `+tag`)
 * 5. Rétrocompatibilité `user_metadata` (avec migration immédiate vers les couches 2, 3 et 4)
 */
export async function hasClaimedFreeIncursion(
    admin: SupabaseClient,
    user: Pick<User, 'id' | 'email' | 'app_metadata' | 'user_metadata'>
): Promise<boolean> {
    if (!isValidUuid(user.id)) return true;
    if (confirmedClaimedUsers.has(user.id)) return true;

    let authoritativeUser: Pick<
        User,
        'id' | 'email' | 'app_metadata' | 'user_metadata'
    > = user;

    try {
        const { data: fresh } = await admin.auth.admin.getUserById(user.id);
        if (fresh?.user) {
            authoritativeUser = fresh.user;
        }
    } catch {
        // Repli sur l'objet user issu de getUser() + vérification Storage ci-dessous
    }

    if (hasAppMetadataClaim(authoritativeUser)) {
        rememberClaimed(user.id);
        return true;
    }

    if (hasLegacyUserMetadataClaim(authoritativeUser)) {
        rememberClaimed(user.id);
        const legacyDate =
            typeof (
                authoritativeUser.user_metadata as Record<string, unknown>
            )?.incursion_free_claimed_at === 'string'
                ? String(
                      (
                          authoritativeUser.user_metadata as Record<
                              string,
                              unknown
                          >
                      ).incursion_free_claimed_at
                  )
                : new Date().toISOString();
        void backfillSecurityReceipts(admin, authoritativeUser, legacyDate);
        return true;
    }

    await ensureSecurityBucket(admin);

    const userFilename = `user-${user.id}.json`;
    const emailHash = computeEmailAntiFraudHash(authoritativeUser.email);
    const emailFilename = emailHash ? `email-${emailHash}.json` : null;

    const [userReceiptFound, emailReceiptFound] = await Promise.all([
        securityReceiptExists(admin, userFilename),
        emailFilename
            ? securityReceiptExists(admin, emailFilename)
            : Promise.resolve(false),
    ]);

    if (userReceiptFound || emailReceiptFound) {
        rememberClaimed(user.id);
        void writeAppMetadataClaim(
            admin,
            authoritativeUser,
            new Date().toISOString()
        ).catch(() => undefined);
        return true;
    }

    return false;
}

export interface AtomicIncursionClaimResult {
    claimed: boolean;
    reason?: 'already_claimed' | 'duplicate_email';
    claimedAt?: string;
}

/**
 * Tente de réclamer ATOMIQUEMENT le 1er Booster Incursion Doomsday gratuit.
 * Repose sur la contrainte UNIQUE PostgreSQL de `storage.objects` (`upsert: false`) :
 * même si 50 requêtes arrivent à la même milliseconde sur plusieurs instances Vercel,
 * UNE SEULE au monde peut obtenir `claimed: true`.
 */
export async function tryClaimFreeIncursionAtomically(
    admin: SupabaseClient,
    user: Pick<User, 'id' | 'email' | 'app_metadata' | 'user_metadata'>
): Promise<AtomicIncursionClaimResult> {
    if (!isValidUuid(user.id)) {
        return { claimed: false, reason: 'already_claimed' };
    }

    if (confirmedClaimedUsers.has(user.id)) {
        return { claimed: false, reason: 'already_claimed' };
    }

    const { data: freshData, error: freshErr } =
        await admin.auth.admin.getUserById(user.id);
    if (freshErr || !freshData?.user) {
        throw freshErr || new Error('Utilisateur introuvable dans Supabase Auth.');
    }

    const freshUser = freshData.user;

    if (hasAppMetadataClaim(freshUser)) {
        rememberClaimed(user.id);
        return { claimed: false, reason: 'already_claimed' };
    }

    if (hasLegacyUserMetadataClaim(freshUser)) {
        const legacyDate =
            typeof (freshUser.user_metadata as Record<string, unknown>)
                ?.incursion_free_claimed_at === 'string'
                ? String(
                      (freshUser.user_metadata as Record<string, unknown>)
                          .incursion_free_claimed_at
                  )
                : new Date().toISOString();
        rememberClaimed(user.id);
        await backfillSecurityReceipts(admin, freshUser, legacyDate);
        return { claimed: false, reason: 'already_claimed' };
    }

    await ensureSecurityBucket(admin);

    const nowIso = new Date().toISOString();
    const userPath = `${CLAIM_FOLDER}/user-${user.id}.json`;
    const userPayload = JSON.stringify({
        v: 1,
        userId: user.id,
        claimedAt: nowIso,
    });

    // VERROU ATOMIQUE #1 (PostgreSQL UNIQUE sur storage.objects via upsert: false)
    const { error: userUploadErr } = await admin.storage
        .from(SECURITY_BUCKET)
        .upload(userPath, userPayload, {
            contentType: 'application/json',
            upsert: false,
        });

    if (userUploadErr) {
        if (isAlreadyExistsError(userUploadErr)) {
            rememberClaimed(user.id);
            void writeAppMetadataClaim(admin, freshUser, nowIso).catch(
                () => undefined
            );
            return { claimed: false, reason: 'already_claimed' };
        }
        throw userUploadErr;
    }

    // VERROU ATOMIQUE #2 : Anti multi-compte / suppression+recréation / alias Gmail `+tag`
    const emailHash = computeEmailAntiFraudHash(freshUser.email);
    if (emailHash) {
        const emailPath = `${CLAIM_FOLDER}/email-${emailHash}.json`;
        const emailPayload = JSON.stringify({
            v: 1,
            claimedAt: nowIso,
        });

        const { error: emailUploadErr } = await admin.storage
            .from(SECURITY_BUCKET)
            .upload(emailPath, emailPayload, {
                contentType: 'application/json',
                upsert: false,
            });

        if (emailUploadErr) {
            if (isAlreadyExistsError(emailUploadErr)) {
                rememberClaimed(user.id);
                await writeAppMetadataClaim(admin, freshUser, nowIso).catch(
                    () => undefined
                );
                return { claimed: false, reason: 'duplicate_email' };
            }
            // Erreur réseau transitoire : annuler le verrou utilisateur pour ne pas pénaliser un joueur légitime
            await admin.storage
                .from(SECURITY_BUCKET)
                .remove([userPath])
                .catch(() => undefined);
            throw emailUploadErr;
        }
    }

    // COUCHE #3 : Persistance dans `app_metadata` (strictement non modifiable par le joueur)
    await writeAppMetadataClaim(admin, freshUser, nowIso).catch((err) => {
        console.warn(
            'Avertissement écriture app_metadata incursion_free_claimed_at:',
            err
        );
    });

    rememberClaimed(user.id);
    return { claimed: true, claimedAt: nowIso };
}
