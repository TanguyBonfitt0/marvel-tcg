/**
 * Configuration officielle du déclenchement de l'événement « AVENGERS : DOOMSDAY — INCURSION ».
 * Cible exacte : 16 décembre 2026 à 00:00:00 heure de Paris (CET, UTC+01:00).
 */
export const DOOMSDAY_UNLOCK_ISO = '2026-12-16T00:00:00+01:00';
export const DOOMSDAY_UNLOCK_MS = Date.parse(DOOMSDAY_UNLOCK_ISO);

export const DOOMSDAY_PREVIEW_COOKIE = 'marvel_tcg_doomsday_preview';

export interface DoomsdayEventStatus {
    /** True si on a passé le 16 décembre 00:00 (Paris) OU si le mode aperçu admin est actif */
    isLive: boolean;
    /** True uniquement si l'heure serveur réelle a dépassé le 16 décembre 00:00 (Paris) */
    isRealLive: boolean;
    /** True si le navigateur dispose du cookie signé d'aperçu administrateur */
    isPreview: boolean;
    /** True si le joueur n'a pas encore réclamé son 1er Booster Incursion offert */
    incursionFreeAvailable: boolean;
    serverNowMs: number;
    unlockAtMs: number;
    unlockAtIso: string;
}

/**
 * Dernier ID de carte disponible avant l'événement du 16 décembre 2026.
 * Toutes les cartes ayant un `id > 393` (#394, #395, ...) ne sortent qu'à partir
 * du 16 décembre 2026 à 00:00:00 (heure de Paris).
 */
export const PRE_DOOMSDAY_MAX_CARD_ID = 393;

export function isDoomsdayLiveAt(nowMs: number): boolean {
    return nowMs >= DOOMSDAY_UNLOCK_MS;
}

export function isCardReleasedAt(
    cardId: number,
    isDoomsdayUnlocked: boolean
): boolean {
    if (cardId <= PRE_DOOMSDAY_MAX_CARD_ID) return true;
    return isDoomsdayUnlocked;
}

export function filterReleasedCards<T extends { id: number }>(
    cards: T[],
    isDoomsdayUnlocked: boolean
): T[] {
    if (isDoomsdayUnlocked) return cards;
    return cards.filter((c) => c.id <= PRE_DOOMSDAY_MAX_CARD_ID);
}
