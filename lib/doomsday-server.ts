import crypto from 'crypto';
import type { ReadonlyRequestCookies } from 'next/dist/server/web/spec-extension/adapters/request-cookies';
import {
    DOOMSDAY_PREVIEW_COOKIE,
    DOOMSDAY_UNLOCK_ISO,
    DOOMSDAY_UNLOCK_MS,
    DoomsdayEventStatus,
    isDoomsdayLiveAt,
} from '@/lib/doomsday-event';
import { safeTimingEqual } from '@/lib/security';

const DEV_FALLBACK_PREVIEW_SECRET = 'latveria-1612-doom';

/**
 * Clé secrète strictement côté serveur (jamais exposée dans le bundle navigateur).
 * En production, `DOOMSDAY_PREVIEW_SECRET` doit être explicitement défini (aucun secret par défaut).
 */
export function getDoomsdayPreviewSecret(): string {
    const envSecret = process.env.DOOMSDAY_PREVIEW_SECRET?.trim();
    if (envSecret) return envSecret;
    return process.env.NODE_ENV === 'production'
        ? ''
        : DEV_FALLBACK_PREVIEW_SECRET;
}

export function computeDoomsdayPreviewCookieToken(): string {
    const secret = getDoomsdayPreviewSecret();
    if (!secret) return '';
    return crypto
        .createHmac('sha256', secret)
        .update('marvel-tcg-doomsday-preview-v1')
        .digest('hex');
}

export function verifyDoomsdayPreviewKey(candidate: string): boolean {
    const secret = getDoomsdayPreviewSecret();
    if (!secret) return false;
    const cleaned = candidate.trim();
    if (!cleaned) return false;
    return safeTimingEqual(cleaned, secret);
}

export function hasValidDoomsdayPreviewCookie(
    cookieStore: ReadonlyRequestCookies
): boolean {
    const expected = computeDoomsdayPreviewCookieToken();
    if (!expected) return false;
    const rawCookie = cookieStore.get(DOOMSDAY_PREVIEW_COOKIE)?.value;
    if (!rawCookie) return false;
    return safeTimingEqual(rawCookie, expected);
}

export function getServerDoomsdayStatus(
    cookieStore: ReadonlyRequestCookies
): DoomsdayEventStatus {
    const serverNowMs = Date.now();
    const isRealLive = isDoomsdayLiveAt(serverNowMs);
    const isPreview = !isRealLive && hasValidDoomsdayPreviewCookie(cookieStore);

    return {
        isLive: isRealLive || isPreview,
        isRealLive,
        isPreview,
        incursionFreeAvailable: true,
        serverNowMs,
        unlockAtMs: DOOMSDAY_UNLOCK_MS,
        unlockAtIso: DOOMSDAY_UNLOCK_ISO,
    };
}
