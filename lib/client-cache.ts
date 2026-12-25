import { normalizeMarvelCard } from '@/lib/marvel-catalog';
import { MarvelCard } from '@/types/tcg';

const CATALOG_CARDS_TTL_MS = 5 * 60_000;

let cachedCatalogCards: {
    cards: MarvelCard[];
    fetchedAt: number;
} | null = null;
let inFlightCatalogCards: Promise<MarvelCard[] | null> | null = null;

/**
 * Lecture synchrone du cache catalogue client (permet d'omettre le payload catalogue de 160 Ko sur /api/players & /api/trades).
 */
export function getCatalogCardsMemorySnapshot(): MarvelCard[] | null {
    if (
        cachedCatalogCards &&
        Date.now() - cachedCatalogCards.fetchedAt < CATALOG_CARDS_TTL_MS
    ) {
        return cachedCatalogCards.cards;
    }
    return null;
}

/**
 * Alimente le cache catalogue client depuis une route API qui l'a déjà retourné.
 */
export function primeCatalogCardsCache(cards: MarvelCard[]): void {
    if (!Array.isArray(cards) || cards.length === 0) return;
    cachedCatalogCards = {
        cards: cards.map((c) => normalizeMarvelCard(c)),
        fetchedAt: Date.now(),
    };
}

/**
 * Déduplique et met en cache mémoire (5 min) les cartes retournées par `/api/cards`
 * pour rendre les transitions entre Boosters, Album, Joueurs et Échanges instantanées.
 */
export async function getCatalogCardsCached(
    forceRefresh = false
): Promise<MarvelCard[] | null> {
    const now = Date.now();
    if (
        !forceRefresh &&
        cachedCatalogCards &&
        now - cachedCatalogCards.fetchedAt < CATALOG_CARDS_TTL_MS
    ) {
        return cachedCatalogCards.cards;
    }

    if (!forceRefresh && inFlightCatalogCards) {
        return inFlightCatalogCards;
    }

    const req = fetch('/api/cards', { cache: 'no-store' })
        .then(async (res) => {
            if (!res.ok) return null;
            const data = (await res.json()) as { cards?: MarvelCard[] };
            if (!Array.isArray(data.cards) || data.cards.length === 0) {
                return null;
            }
            const normalized = data.cards.map((c) => normalizeMarvelCard(c));
            cachedCatalogCards = { cards: normalized, fetchedAt: Date.now() };
            return normalized;
        })
        .catch(() => null)
        .finally(() => {
            inFlightCatalogCards = null;
        });

    inFlightCatalogCards = req;
    return req;
}

export function invalidateClientCatalogCache(): void {
    cachedCatalogCards = null;
}

const SHOP_SESSION_TTL_MS = 25_000;

export interface CachedShopSession {
    profile: import('@/types/tcg').PlayerProfile | null;
    ownedUniqueCount: number;
    fetchedAt: number;
}

let cachedShopSession: CachedShopSession | null = null;

export function getShopSessionSnapshot(): CachedShopSession | null {
    if (
        cachedShopSession &&
        Date.now() - cachedShopSession.fetchedAt < SHOP_SESSION_TTL_MS
    ) {
        return cachedShopSession;
    }
    return null;
}

export function setShopSessionCache(
    profile: import('@/types/tcg').PlayerProfile | null,
    ownedUniqueCount: number
): void {
    cachedShopSession = {
        profile,
        ownedUniqueCount,
        fetchedAt: Date.now(),
    };
}

export function invalidateShopSessionCache(): void {
    cachedShopSession = null;
}

