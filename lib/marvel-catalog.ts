import catalogData from '@/lib/marvel-catalog.json';
import { MarvelCard } from '@/types/tcg';

export const MARVEL_CATALOG: MarvelCard[] = catalogData as MarvelCard[];

export const MARVEL_CATALOG_COUNT = MARVEL_CATALOG.length;

export const MARVEL_CARD_BY_ID: ReadonlyMap<number, MarvelCard> = new Map(
    MARVEL_CATALOG.map((c) => [c.id, c])
);

export const MARVEL_IMAGE_BY_ID: ReadonlyMap<number, string> = new Map(
    MARVEL_CATALOG.map((c) => [c.id, c.image_url])
);

/**
 * Résout systématiquement une URL d'image 100% fonctionnelle pour n'importe quelle carte Marvel :
 * - Remplace immédiatement toute ancienne URL `superherodb.com` (bloquée par Cloudflare 403)
 *   ou `no-portrait` par l'image CDN jsDelivr ou le portrait local `/cards-extra/<id>.jpg`.
 */
export function resolveMarvelCardImage(
    cardId: number,
    rawImageUrl?: string | null
): string {
    const catalogImg = MARVEL_IMAGE_BY_ID.get(cardId);

    if (
        !rawImageUrl ||
        rawImageUrl.includes('superherodb.com') ||
        rawImageUrl.includes('no-portrait')
    ) {
        return catalogImg || '';
    }

    let cleaned = rawImageUrl.trim();
    if (!cleaned) return catalogImg || '';

    if (cleaned.startsWith('public/')) {
        cleaned = '/' + cleaned.slice('public/'.length);
    } else if (
        !cleaned.startsWith('/') &&
        !cleaned.startsWith('http://') &&
        !cleaned.startsWith('https://') &&
        !cleaned.startsWith('data:')
    ) {
        cleaned = '/' + cleaned;
    }

    return cleaned;
}
