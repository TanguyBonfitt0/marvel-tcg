import catalogData from '@/lib/marvel-catalog.json';
import { CardRarity, CardType, MarvelCard } from '@/types/tcg';

export const MARVEL_CATALOG: MarvelCard[] = (catalogData as MarvelCard[]).map(
    (c) => ({
        ...c,
        card_type: c.card_type === 'building' ? 'building' : 'character',
    })
);

export const MARVEL_CATALOG_COUNT = MARVEL_CATALOG.length;

export const MARVEL_CARD_BY_ID: ReadonlyMap<number, MarvelCard> = new Map(
    MARVEL_CATALOG.map((c) => [c.id, c])
);

export const MARVEL_IMAGE_BY_ID: ReadonlyMap<number, string> = new Map(
    MARVEL_CATALOG.map((c) => [c.id, c.image_url])
);

function stripAccentsLower(val: unknown): string {
    if (typeof val !== 'string') return '';
    return val
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

export function normalizeStatValue(raw: unknown, fallback = 50): number {
    const n = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(0, Math.min(100, Math.round(n)));
}

/**
 * Normalise la rareté issue de Supabase (`public.cards`), y compris si elle a été saisie
 * à la main avec majuscules, espaces ou en français (`Mythic`, `Mythique`, `Légendaire`, `Épique`, etc.).
 */
export function normalizeCardRarity(
    rawRarity: unknown,
    stats?: {
        intelligence?: number;
        strength?: number;
        speed?: number;
        durability?: number;
        power?: number;
        combat?: number;
    }
): CardRarity {
    const key = stripAccentsLower(rawRarity);

    if (key === 'mythic' || key === 'mythique') return 'mythic';
    if (key === 'legendary' || key === 'legendaire') return 'legendary';
    if (key === 'epic' || key === 'epique') return 'epic';
    if (key === 'rare') return 'rare';
    if (key === 'common' || key === 'commune' || key === 'commun') {
        return 'common';
    }

    if (stats) {
        const avg = Math.round(
            (normalizeStatValue(stats.intelligence) +
                normalizeStatValue(stats.strength) +
                normalizeStatValue(stats.speed) +
                normalizeStatValue(stats.durability) +
                normalizeStatValue(stats.power) +
                normalizeStatValue(stats.combat)) /
                6
        );
        if (avg >= 90) return 'mythic';
        if (avg >= 80) return 'legendary';
        if (avg >= 68) return 'epic';
        if (avg >= 52) return 'rare';
    }

    return 'common';
}

/**
 * Normalise l'alignement (`good`, `bad`, `neutral`) issu de Supabase (`public.cards`).
 */
export function normalizeCardAlignment(
    rawAlignment: unknown
): 'good' | 'bad' | 'neutral' {
    const key = stripAccentsLower(rawAlignment);
    if (key === 'good' || key === 'hero' || key === 'heros') return 'good';
    if (
        key === 'bad' ||
        key === 'villain' ||
        key === 'vilain' ||
        key === 'evil'
    ) {
        return 'bad';
    }
    return 'neutral';
}

/**
 * Normalise le type de carte (`character` ou `building`) issu de Supabase (`public.cards`).
 * Toutes les cartes existantes ou sans type explicite restent en `'character'` par défaut.
 */
export function normalizeCardType(rawType: unknown): CardType {
    const key = stripAccentsLower(rawType);
    if (
        key === 'building' ||
        key === 'batiment' ||
        key === 'location' ||
        key === 'lieu'
    ) {
        return 'building';
    }
    return 'character';
}

/**
 * Résout systématiquement une URL d'image 100% fonctionnelle pour n'importe quelle carte Marvel
 * (cartes 1..390 comme nouvelles cartes ajoutées à la main #391, #392, etc.) :
 * - Priorise toujours l'image renseignée en base Supabase (`rawImageUrl`) lorsqu'elle est valide.
 * - Gère `/cards-extra/729.jpg`, `cards-extra/729.jpg`, `public/cards-extra/729.jpg` ou juste `729.jpg`.
 * - Pour `superherodb.com` : utilise le CDN jsDelivr si connu (1..390), sinon passe par `/api/image?url=...` pour les cartes #391+.
 */
export function resolveMarvelCardImage(
    cardId: number,
    rawImageUrl?: string | null,
    cardType: CardType = 'character'
): string {
    const catalogImg =
        cardType === 'building' ? undefined : MARVEL_IMAGE_BY_ID.get(cardId);

    if (!rawImageUrl || rawImageUrl.includes('no-portrait')) {
        return catalogImg || '';
    }

    let cleaned = rawImageUrl.trim();
    if (!cleaned) return catalogImg || '';

    if (cleaned.includes('superherodb.com')) {
        if (catalogImg) return catalogImg;
        return `/api/image?url=${encodeURIComponent(cleaned)}`;
    }

    if (cleaned.startsWith('public/')) {
        cleaned = '/' + cleaned.slice('public/'.length);
    } else if (
        !cleaned.startsWith('/') &&
        !cleaned.startsWith('http://') &&
        !cleaned.startsWith('https://') &&
        !cleaned.startsWith('data:')
    ) {
        // Si l'utilisateur a saisi uniquement le nom de fichier (ex: "729.jpg"), pointer vers /cards-extra/
        if (
            !cleaned.includes('/') &&
            /\.(jpe?g|png|webp|gif|avif|svg)$/i.test(cleaned)
        ) {
            cleaned = '/cards-extra/' + cleaned;
        } else {
            cleaned = '/' + cleaned;
        }
    }

    return cleaned;
}

/**
 * Normalise une ligne brute `public.cards` (personnage) ou `public.buildings` (bâtiment)
 * issue de Supabase tout en conservant à 100 % ses vraies données BDD et sans jamais
 * mélanger les IDs de `public.buildings` (0, 1, 2...) avec ceux des personnages.
 */
export function normalizeMarvelCard(
    raw: Partial<MarvelCard> & { id: number | string },
    forcedCardType?: CardType
): MarvelCard {
    const id = Number(raw.id);
    const cardType: CardType = forcedCardType ?? normalizeCardType(raw.card_type);
    const intelligence = normalizeStatValue(raw.intelligence);
    const strength = normalizeStatValue(raw.strength);
    const speed = normalizeStatValue(raw.speed);
    const durability = normalizeStatValue(raw.durability);
    const power = normalizeStatValue(raw.power);
    const combat = normalizeStatValue(raw.combat);

    const name =
        typeof raw.name === 'string' && raw.name.trim()
            ? raw.name.trim()
            : cardType === 'building'
              ? `Bâtiment #${id}`
              : MARVEL_CARD_BY_ID.get(id)?.name || `Carte #${id}`;

    const fullName =
        raw.full_name === null || raw.full_name === undefined
            ? ''
            : String(raw.full_name).trim();

    return {
        id,
        name,
        full_name: fullName,
        image_url: resolveMarvelCardImage(id, raw.image_url, cardType),
        alignment: normalizeCardAlignment(raw.alignment),
        intelligence,
        strength,
        speed,
        durability,
        power,
        combat,
        rarity: normalizeCardRarity(raw.rarity, {
            intelligence,
            strength,
            speed,
            durability,
            power,
            combat,
        }),
        card_type: cardType,
    };
}

export function normalizeBuildingCard(
    raw: Partial<MarvelCard> & { id: number | string }
): MarvelCard {
    return normalizeMarvelCard(raw, 'building');
}
