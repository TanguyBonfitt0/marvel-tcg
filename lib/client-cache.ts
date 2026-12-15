import { DoomsdayEventStatus } from '@/lib/doomsday-event';
import { normalizeMarvelCard } from '@/lib/marvel-catalog';
import { MarvelCard } from '@/types/tcg';

const DOOMSDAY_STATUS_TTL_MS = 30_000;
const CATALOG_CARDS_TTL_MS = 45_000;

let cachedDoomsdayStatus: {
    data: DoomsdayEventStatus;
    fetchedAt: number;
} | null = null;
let inFlightDoomsdayStatus: Promise<DoomsdayEventStatus | null> | null = null;

/**
 * Déduplique les appels simultanés à `/api/doomsday/status` (Navbar + DoomsdayClock + ShopPage)
 * avec un cache mémoire client de 30 s.
 */
export async function getDoomsdayStatusCached(
    forceRefresh = false
): Promise<DoomsdayEventStatus | null> {
    const now = Date.now();
    if (
        !forceRefresh &&
        cachedDoomsdayStatus &&
        now - cachedDoomsdayStatus.fetchedAt < DOOMSDAY_STATUS_TTL_MS
    ) {
        return cachedDoomsdayStatus.data;
    }

    if (!forceRefresh && inFlightDoomsdayStatus) {
        return inFlightDoomsdayStatus;
    }

    const req = fetch('/api/doomsday/status', { cache: 'no-store' })
        .then(async (res) => {
            if (!res.ok) return null;
            const data = (await res.json()) as DoomsdayEventStatus;
            cachedDoomsdayStatus = { data, fetchedAt: Date.now() };
            return data;
        })
        .catch(() => null)
        .finally(() => {
            inFlightDoomsdayStatus = null;
        });

    inFlightDoomsdayStatus = req;
    return req;
}

let cachedCatalogCards: {
    cards: MarvelCard[];
    fetchedAt: number;
} | null = null;
let inFlightCatalogCards: Promise<MarvelCard[] | null> | null = null;

/**
 * Déduplique et met en cache mémoire (45 s) les cartes retournées par `/api/cards`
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
