import type { SupabaseClient } from '@supabase/supabase-js';
import { MARVEL_CATALOG, resolveMarvelCardImage } from '@/lib/marvel-catalog';
import { MarvelCard } from '@/types/tcg';

/**
 * Charge l'intégralité de la table `cards` réelle depuis Supabase (incluant toutes
 * les cartes personnalisées ajoutées ou modifiées en base comme God Doom, Knull, US Agent, etc.).
 * Ne retombe sur `MARVEL_CATALOG` que si la table `cards` est vide.
 */
export async function fetchLiveCatalogCards(
    db: SupabaseClient
): Promise<{
    cards: MarvelCard[];
    cardMap: Map<number, MarvelCard>;
}> {
    const allCards: MarvelCard[] = [];
    const pageSize = 1000;
    let offset = 0;

    while (offset < 10000) {
        const { data, error } = await db
            .from('cards')
            .select('*')
            .order('id', { ascending: true })
            .range(offset, offset + pageSize - 1);

        if (error) {
            console.error('Erreur lecture table cards:', error);
            break;
        }

        const batch = (data as MarvelCard[]) || [];
        for (const raw of batch) {
            allCards.push({
                ...raw,
                image_url: resolveMarvelCardImage(raw.id, raw.image_url),
            });
        }

        if (batch.length < pageSize) break;
        offset += pageSize;
    }

    const finalCards = allCards.length > 0 ? allCards : MARVEL_CATALOG;
    const cardMap = new Map<number, MarvelCard>(
        finalCards.map((c) => [c.id, c])
    );

    return {
        cards: finalCards,
        cardMap,
    };
}
