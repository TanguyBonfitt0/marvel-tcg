import {
    normalizeBuildingCard,
    normalizeMarvelCard,
} from '@/lib/marvel-catalog';
import { MarvelCard } from '@/types/tcg';

const CATALOG_CARDS_TTL_MS = 5 * 60_000;

let cachedCatalogCards: {
    cards: MarvelCard[];
    fetchedAt: number;
} | null = null;
let cachedCatalogBuildings: {
    buildings: MarvelCard[];
    fetchedAt: number;
} | null = null;
let inFlightCatalogBundle: Promise<{
    cards: MarvelCard[] | null;
    buildings: MarvelCard[];
}> | null = null;

/**
 * Lecture synchrone du cache catalogue personnages client.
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
 * Lecture synchrone du cache catalogue bâtiments client.
 */
export function getCatalogBuildingsMemorySnapshot(): MarvelCard[] | null {
    if (
        cachedCatalogBuildings &&
        Date.now() - cachedCatalogBuildings.fetchedAt < CATALOG_CARDS_TTL_MS
    ) {
        return cachedCatalogBuildings.buildings;
    }
    return null;
}

/**
 * Alimente le cache catalogue client depuis une route API qui l'a déjà retourné.
 */
export function primeCatalogCardsCache(cards: MarvelCard[]): void {
    if (!Array.isArray(cards) || cards.length === 0) return;
    cachedCatalogCards = {
        cards: cards.map((c) => normalizeMarvelCard(c, 'character')),
        fetchedAt: Date.now(),
    };
}

function fetchCatalogBundle(
    forceRefresh = false
): Promise<{ cards: MarvelCard[] | null; buildings: MarvelCard[] }> {
    if (!forceRefresh && inFlightCatalogBundle) {
        return inFlightCatalogBundle;
    }

    const req = fetch(
        '/api/cards',
        forceRefresh ? { cache: 'no-store' } : undefined
    )
        .then(async (res) => {
            if (!res.ok) return { cards: null, buildings: [] };
            const data = (await res.json()) as {
                cards?: MarvelCard[];
                buildings?: MarvelCard[];
            };
            const nowTs = Date.now();
            const normalizedBuildings = Array.isArray(data.buildings)
                ? data.buildings.map((b) => normalizeBuildingCard(b))
                : [];
            cachedCatalogBuildings = {
                buildings: normalizedBuildings,
                fetchedAt: nowTs,
            };

            if (!Array.isArray(data.cards) || data.cards.length === 0) {
                return { cards: null, buildings: normalizedBuildings };
            }
            const normalizedCards = data.cards.map((c) =>
                normalizeMarvelCard(c, 'character')
            );
            cachedCatalogCards = { cards: normalizedCards, fetchedAt: nowTs };
            return { cards: normalizedCards, buildings: normalizedBuildings };
        })
        .catch(() => ({ cards: null, buildings: [] }))
        .finally(() => {
            inFlightCatalogBundle = null;
        });

    inFlightCatalogBundle = req;
    return req;
}

/**
 * Déduplique et met en cache mémoire (5 min) les cartes personnages retournées par `/api/cards`.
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
    const bundle = await fetchCatalogBundle(forceRefresh);
    return bundle.cards;
}

/**
 * Déduplique et met en cache mémoire (5 min) les bâtiments retournés par `/api/cards`.
 */
export async function getCatalogBuildingsCached(
    forceRefresh = false
): Promise<MarvelCard[]> {
    const now = Date.now();
    if (
        !forceRefresh &&
        cachedCatalogBuildings &&
        now - cachedCatalogBuildings.fetchedAt < CATALOG_CARDS_TTL_MS
    ) {
        return cachedCatalogBuildings.buildings;
    }
    const bundle = await fetchCatalogBundle(forceRefresh);
    return bundle.buildings;
}

export function invalidateClientCatalogCache(): void {
    cachedCatalogCards = null;
    cachedCatalogBuildings = null;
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

