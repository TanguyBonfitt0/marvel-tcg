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

const DEFAULT_PREVIEW_SECRET = 'latveria-1612-doom';

/**
 * Clé secrète strictement côté serveur (jamais exposée dans le bundle navigateur).
 * Surchargeable via la variable d'environnement `DOOMSDAY_PREVIEW_SECRET`.
 */
export function getDoomsdayPreviewSecret(): string {
    return process.env.DOOMSDAY_PREVIEW_SECRET?.trim() || DEFAULT_PREVIEW_SECRET;
}

export function computeDoomsdayPreviewCookieToken(): string {
    return crypto
        .createHmac('sha256', getDoomsdayPreviewSecret())
        .update('marvel-tcg-doomsday-preview-v1')
        .digest('hex');
}

export function verifyDoomsdayPreviewKey(candidate: string): boolean {
    const cleaned = candidate.trim();
    if (!cleaned) return false;
    return safeTimingEqual(cleaned, getDoomsdayPreviewSecret());
}

export function hasValidDoomsdayPreviewCookie(
    cookieStore: ReadonlyRequestCookies
): boolean {
    const rawCookie = cookieStore.get(DOOMSDAY_PREVIEW_COOKIE)?.value;
    if (!rawCookie) return false;
    return safeTimingEqual(rawCookie, computeDoomsdayPreviewCookieToken());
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
