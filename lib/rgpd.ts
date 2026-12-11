export const RGPD_POLICY_VERSION = '2026-12-11-v1';
export const RGPD_POLICY_LAST_UPDATED = '11 décembre 2026';

/** Durée maximale recommandée par la CNIL : 6 mois (180 jours) */
export const RGPD_CONSENT_TTL_DAYS = 180;
export const RGPD_CONSENT_STORAGE_KEY = 'marvel_tcg_rgpd_consent_v1';
export const RGPD_OPEN_MODAL_EVENT = 'marvel-tcg-open-cookie-settings';
export const RGPD_CONSENT_UPDATED_EVENT = 'marvel-tcg-rgpd-consent-updated';

export const RGPD_CONTACT_EMAIL =
    process.env.NEXT_PUBLIC_PRIVACY_CONTACT_EMAIL ||
    'tanguybonfitto@gmail.com';

/** Clés localStorage optionnelles (purgées si l'utilisateur refuse la catégorie Préférences locales) */
export const OPTIONAL_LOCAL_STORAGE_KEYS = [
    'marvel_tcg_demo_community_v2',
    'marvel_tcg_conquest_squads_v3',
    'marvel_tcg_conquest_rooms_v3',
] as const;

export interface RgpdConsentRecord {
    version: string;
    decidedAt: string;
    expiresAt: string;
    /** Cookies strictement nécessaires (session Supabase Auth, sécurité, choix RGPD) — exemptés CNIL */
    essential: true;
    /** Sauvegarde locale navigateur (mode aperçu, escouades locales, filtres) */
    localPreferences: boolean;
    /** Préférences de confort visuel & animations réduites */
    uiComfort: boolean;
    /** Signal navigateur Global Privacy Control / Do Not Track détecté lors du choix */
    gpcDetected: boolean;
}

export function detectPrivacySignals(): {
    gpc: boolean;
    dnt: boolean;
    anySignal: boolean;
} {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
        return { gpc: false, dnt: false, anySignal: false };
    }
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
    const gpc = Boolean(nav.globalPrivacyControl);
    const dnt =
        navigator.doNotTrack === '1' ||
        (window as Window & { doNotTrack?: string }).doNotTrack === '1';
    return { gpc, dnt, anySignal: gpc || dnt };
}

function readCookieValue(name: string): string | null {
    if (typeof document === 'undefined') return null;
    const prefix = `${encodeURIComponent(name)}=`;
    const parts = document.cookie.split(';');
    for (const part of parts) {
        const trimmed = part.trim();
        if (trimmed.startsWith(prefix)) {
            try {
                return decodeURIComponent(trimmed.slice(prefix.length));
            } catch {
                return null;
            }
        }
    }
    return null;
}

function writeConsentCookie(record: RgpdConsentRecord): void {
    if (typeof document === 'undefined') return;
    const maxAgeSec = RGPD_CONSENT_TTL_DAYS * 24 * 60 * 60;
    const secureFlag =
        typeof window !== 'undefined' && window.location.protocol === 'https:'
            ? '; Secure'
            : '';
    const compact = JSON.stringify({
        v: record.version,
        d: record.decidedAt,
        e: record.expiresAt,
        lp: record.localPreferences ? 1 : 0,
        ui: record.uiComfort ? 1 : 0,
        gpc: record.gpcDetected ? 1 : 0,
    });
    document.cookie = `${RGPD_CONSENT_STORAGE_KEY}=${encodeURIComponent(compact)}; Max-Age=${maxAgeSec}; Path=/; SameSite=Lax${secureFlag}`;
}

export function readConsentRecord(): RgpdConsentRecord | null {
    if (typeof window === 'undefined') return null;

    let parsed: RgpdConsentRecord | null = null;

    try {
        const raw = window.localStorage.getItem(RGPD_CONSENT_STORAGE_KEY);
        if (raw) {
            const candidate = JSON.parse(raw) as Partial<RgpdConsentRecord>;
            if (
                candidate &&
                typeof candidate.version === 'string' &&
                typeof candidate.decidedAt === 'string' &&
                typeof candidate.expiresAt === 'string'
            ) {
                parsed = {
                    version: candidate.version,
                    decidedAt: candidate.decidedAt,
                    expiresAt: candidate.expiresAt,
                    essential: true,
                    localPreferences: Boolean(candidate.localPreferences),
                    uiComfort: Boolean(candidate.uiComfort),
                    gpcDetected: Boolean(candidate.gpcDetected),
                };
            }
        }
    } catch {
        // Fallback sur le cookie ci-dessous
    }

    if (!parsed) {
        const cookieVal = readCookieValue(RGPD_CONSENT_STORAGE_KEY);
        if (cookieVal) {
            try {
                const c = JSON.parse(cookieVal) as {
                    v?: string;
                    d?: string;
                    e?: string;
                    lp?: number;
                    ui?: number;
                    gpc?: number;
                };
                if (c.v && c.d && c.e) {
                    parsed = {
                        version: c.v,
                        decidedAt: c.d,
                        expiresAt: c.e,
                        essential: true,
                        localPreferences: c.lp === 1,
                        uiComfort: c.ui === 1,
                        gpcDetected: c.gpc === 1,
                    };
                }
            } catch {
                return null;
            }
        }
    }

    if (!parsed) return null;

    // Invalidation automatique si expiré (> 6 mois CNIL) ou si la version de politique a changé
    const expiresMs = new Date(parsed.expiresAt).getTime();
    if (
        Number.isNaN(expiresMs) ||
        Date.now() > expiresMs ||
        parsed.version !== RGPD_POLICY_VERSION
    ) {
        return null;
    }

    return parsed;
}

export function purgeOptionalLocalStorage(): number {
    if (typeof window === 'undefined') return 0;
    let removed = 0;
    try {
        for (const key of OPTIONAL_LOCAL_STORAGE_KEYS) {
            if (window.localStorage.getItem(key) !== null) {
                window.localStorage.removeItem(key);
                removed += 1;
            }
        }
    } catch {
        // Ignorer restrictions navigateur
    }
    return removed;
}

export function saveConsentRecord(choices: {
    localPreferences: boolean;
    uiComfort: boolean;
}): RgpdConsentRecord {
    const now = new Date();
    const expires = new Date(
        now.getTime() + RGPD_CONSENT_TTL_DAYS * 24 * 60 * 60 * 1000
    );
    const signals = detectPrivacySignals();

    const record: RgpdConsentRecord = {
        version: RGPD_POLICY_VERSION,
        decidedAt: now.toISOString(),
        expiresAt: expires.toISOString(),
        essential: true,
        localPreferences: choices.localPreferences,
        uiComfort: choices.uiComfort,
        gpcDetected: signals.anySignal,
    };

    if (!choices.localPreferences) {
        purgeOptionalLocalStorage();
    }

    if (typeof window !== 'undefined') {
        try {
            window.localStorage.setItem(
                RGPD_CONSENT_STORAGE_KEY,
                JSON.stringify(record)
            );
        } catch {
            // Fallback cookie seul
        }
        writeConsentCookie(record);
        window.dispatchEvent(
            new CustomEvent(RGPD_CONSENT_UPDATED_EVENT, { detail: record })
        );
    }

    return record;
}

/**
 * Retourne true uniquement si l'utilisateur a expressément consenti aux préférences locales
 * (conformément au principe CNIL d'opt-in / absence de dépôt non essentiel avant consentement).
 */
export function canUseOptionalLocalStorage(): boolean {
    if (typeof window === 'undefined') return false;
    const record = readConsentRecord();
    return Boolean(record?.localPreferences);
}

export function openCookieSettingsModal(): void {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new Event(RGPD_OPEN_MODAL_EVENT));
}
