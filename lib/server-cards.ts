import type { SupabaseClient } from '@supabase/supabase-js';
import {
    LEGACY_DUPLICATE_ID_TO_CANONICAL,
    MAX_OFFICIAL_CARD_ID,
    remapDuplicateCardId,
} from '@/lib/legacy-card-map';
import {
    MARVEL_CATALOG,
    normalizeBuildingCard,
    normalizeMarvelCard,
} from '@/lib/marvel-catalog';
import {
    createAdminSupabaseClient,
    hasServiceRoleKey,
} from '@/lib/supabase/admin';
import { MarvelCard } from '@/types/tcg';

export interface DuplicateRepairSummary {
    repaired: boolean;
    transferredUserRows: number;
    deletedDuplicateCards: number;
    remappedTrades: number;
    remappedDecks: number;
}

let activeRepairPromise: Promise<DuplicateRepairSummary> | null = null;
let verifiedCleanInProcess = false;

const CATALOG_CACHE_TTL_MS = 60_000;
let cachedRawCards: { cards: MarvelCard[]; fetchedAt: number } | null = null;
let inFlightRawCardsFetch: Promise<MarvelCard[]> | null = null;

let cachedBuildingCards: { buildings: MarvelCard[]; fetchedAt: number } | null =
    null;
let inFlightBuildingCardsFetch: Promise<MarvelCard[]> | null = null;

export function invalidateLiveCatalogCache(): void {
    cachedRawCards = null;
    cachedBuildingCards = null;
}

function normText(val: string | null | undefined): string {
    return (val || '').trim().toLowerCase();
}

/**
 * Détecte exclusivement un ancien doublon accidentel issu du dump SuperheroAPI (391..728).
 * Ne matche JAMAIS une carte créée ou ajoutée à la main par l'utilisateur après #390 (#391, #392, etc.).
 */
export function detectLegacySuperheroDuplicateCanonId(
    card: Partial<MarvelCard> & { id: number },
    canonicalById: ReadonlyMap<number, MarvelCard>
): number | null {
    if (card.id <= MAX_OFFICIAL_CARD_ID) return null;

    const expectedCanonId = LEGACY_DUPLICATE_ID_TO_CANONICAL[card.id];
    if (!expectedCanonId) return null;

    const canon = canonicalById.get(expectedCanonId);
    if (!canon) return null;

    const rawImg = normText(card.image_url);
    const isOldSuperheroDump =
        rawImg.includes('akabab/superhero-api') ||
        rawImg.includes('superherodb.com');

    if (!isOldSuperheroDump) return null;

    if (
        normText(card.name) === normText(canon.name) &&
        normText(card.full_name) === normText(canon.full_name)
    ) {
        return canon.id;
    }

    return null;
}

async function fetchAllCardRows(db: SupabaseClient): Promise<MarvelCard[]> {
    const now = Date.now();
    if (
        cachedRawCards &&
        now - cachedRawCards.fetchedAt < CATALOG_CACHE_TTL_MS
    ) {
        return cachedRawCards.cards;
    }

    if (inFlightRawCardsFetch) {
        return inFlightRawCardsFetch;
    }

    inFlightRawCardsFetch = (async () => {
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

            const batch =
                (data as Array<Partial<MarvelCard> & { id: number }>) || [];
            for (const row of batch) {
                if (row && row.id !== undefined && row.id !== null) {
                    allCards.push(normalizeMarvelCard(row));
                }
            }
            if (batch.length < pageSize) break;
            offset += pageSize;
        }

        if (allCards.length > 0) {
            cachedRawCards = { cards: allCards, fetchedAt: Date.now() };
        }
        return allCards;
    })().finally(() => {
        inFlightRawCardsFetch = null;
    });

    return inFlightRawCardsFetch;
}

interface RawDuplicateUserCard {
    id: string;
    user_id: string;
    card_id: number;
    quantity: number;
}

async function fetchUserCardsAbove390(
    admin: SupabaseClient
): Promise<RawDuplicateUserCard[]> {
    const rows: RawDuplicateUserCard[] = [];
    const pageSize = 1000;
    let offset = 0;

    while (offset < 50000) {
        const { data, error } = await admin
            .from('user_cards')
            .select('id, user_id, card_id, quantity')
            .gt('card_id', MAX_OFFICIAL_CARD_ID)
            .order('id', { ascending: true })
            .range(offset, offset + pageSize - 1);

        if (error) {
            console.error('Erreur lecture user_cards > 390:', error);
            break;
        }

        const batch = (data as RawDuplicateUserCard[]) || [];
        rows.push(...batch);
        if (batch.length < pageSize) break;
        offset += pageSize;
    }

    return rows;
}

/**
 * Transfère sans aucune perte les éventuelles anciennes trouvailles orphelines (ex: 709 Watcher -> 372 Watcher)
 * tout en préservant à 100 % toutes les cartes ajoutées à la main après #390 (#391, #392, etc.)
 * ainsi que les exemplaires que les joueurs ont packés dans les boosters !
 */
export async function repairDuplicateCardsInSupabase(
    adminClient?: SupabaseClient
): Promise<DuplicateRepairSummary> {
    if (!hasServiceRoleKey() && !adminClient) {
        return {
            repaired: false,
            transferredUserRows: 0,
            deletedDuplicateCards: 0,
            remappedTrades: 0,
            remappedDecks: 0,
        };
    }

    if (activeRepairPromise) {
        return activeRepairPromise;
    }

    const admin = adminClient ?? createAdminSupabaseClient();

    activeRepairPromise = (async (): Promise<DuplicateRepairSummary> => {
        try {
            // Lire les lignes brutes (avant réécriture d'image_url) pour détecter d'éventuels anciens doublons akabab
            const { data: rawCheckRows } = await admin
                .from('cards')
                .select('*')
                .order('id', { ascending: true })
                .range(0, 4999);

            const rawCards =
                (rawCheckRows as Array<Partial<MarvelCard> & { id: number }>) ||
                [];
            const allCards = rawCards.map((r) => normalizeMarvelCard(r));

            const canonicalById = new Map<number, MarvelCard>();
            for (const c of allCards) {
                if (c.id >= 1 && c.id <= MAX_OFFICIAL_CARD_ID) {
                    canonicalById.set(c.id, c);
                }
            }

            if (canonicalById.size === 0) {
                return {
                    repaired: false,
                    transferredUserRows: 0,
                    deletedDuplicateCards: 0,
                    remappedTrades: 0,
                    remappedDecks: 0,
                };
            }

            // Identifier uniquement les vrais anciens doublons SuperheroAPI (jamais les cartes perso #391+)
            const dupToCanonical = new Map<number, number>();
            for (const raw of rawCards) {
                const id = Number(raw.id);
                if (id <= MAX_OFFICIAL_CARD_ID) continue;
                const canonId = detectLegacySuperheroDuplicateCanonId(
                    { ...raw, id },
                    canonicalById
                );
                if (canonId !== null) {
                    dupToCanonical.set(id, canonId);
                }
            }

            // Ensemble de TOUTES les vraies cartes valides de `public.cards` (1..390 + toutes les cartes perso #391+)
            const validCardIds = new Set<number>();
            for (const c of allCards) {
                if (!dupToCanonical.has(c.id)) {
                    validCardIds.add(c.id);
                }
            }

            const userCardsAbove390 = await fetchUserCardsAbove390(admin);

            // Filtrer uniquement les lignes user_cards qui pointent vers un ancien doublon supprimé/confirmé
            // (les vraies cartes #391+ présentes dans `validCardIds` sont 100 % conservées !)
            const orphanOrDupUserCards = userCardsAbove390.filter(
                (row) =>
                    dupToCanonical.has(row.card_id) ||
                    !validCardIds.has(row.card_id)
            );

            if (dupToCanonical.size === 0 && orphanOrDupUserCards.length === 0) {
                verifiedCleanInProcess = true;
                return {
                    repaired: true,
                    transferredUserRows: 0,
                    deletedDuplicateCards: 0,
                    remappedTrades: 0,
                    remappedDecks: 0,
                };
            }

            let transferredUserRows = 0;
            let unmigratedDupRows = 0;

            if (orphanOrDupUserCards.length > 0) {
                const perUserTransfers = new Map<
                    string,
                    Map<number, { addQty: number; sourceRowIds: string[] }>
                >();

                for (const row of orphanOrDupUserCards) {
                    const targetCanonId =
                        dupToCanonical.get(row.card_id) ??
                        remapDuplicateCardId(row.card_id, validCardIds);

                    if (
                        targetCanonId === row.card_id ||
                        !canonicalById.has(targetCanonId)
                    ) {
                        // Carte inconnue non mappable : on ne la supprime jamais par sécurité
                        continue;
                    }

                    let userMap = perUserTransfers.get(row.user_id);
                    if (!userMap) {
                        userMap = new Map();
                        perUserTransfers.set(row.user_id, userMap);
                    }

                    const existing = userMap.get(targetCanonId);
                    if (existing) {
                        existing.addQty += Math.max(0, row.quantity);
                        existing.sourceRowIds.push(row.id);
                    } else {
                        userMap.set(targetCanonId, {
                            addQty: Math.max(0, row.quantity),
                            sourceRowIds: [row.id],
                        });
                    }
                }

                const affectedUserIds = Array.from(perUserTransfers.keys());
                const existingCanonicalRows: RawDuplicateUserCard[] = [];

                for (let i = 0; i < affectedUserIds.length; i += 100) {
                    const userBatch = affectedUserIds.slice(i, i + 100);
                    const { data: canonRows } = await admin
                        .from('user_cards')
                        .select('id, user_id, card_id, quantity')
                        .in('user_id', userBatch)
                        .lte('card_id', MAX_OFFICIAL_CARD_ID)
                        .range(0, 9999);

                    if (canonRows) {
                        existingCanonicalRows.push(
                            ...(canonRows as RawDuplicateUserCard[])
                        );
                    }
                }

                const existingLookup = new Map<string, RawDuplicateUserCard>();
                for (const r of existingCanonicalRows) {
                    const key = `${r.user_id}::${r.card_id}`;
                    if (!existingLookup.has(key)) {
                        existingLookup.set(key, r);
                    }
                }

                const verifiedDupRowIdsToDelete: string[] = [];
                const nowIso = new Date().toISOString();

                for (const [userId, canonMap] of perUserTransfers.entries()) {
                    for (const [
                        canonId,
                        { addQty, sourceRowIds },
                    ] of canonMap.entries()) {
                        if (addQty <= 0) {
                            verifiedDupRowIdsToDelete.push(...sourceRowIds);
                            continue;
                        }

                        const existingCanon = existingLookup.get(
                            `${userId}::${canonId}`
                        );

                        if (existingCanon) {
                            const newQty = existingCanon.quantity + addQty;
                            const { error: updErr } = await admin
                                .from('user_cards')
                                .update({
                                    quantity: newQty,
                                    obtained_at: nowIso,
                                })
                                .eq('id', existingCanon.id);

                            if (!updErr) {
                                existingCanon.quantity = newQty;
                                verifiedDupRowIdsToDelete.push(...sourceRowIds);
                                transferredUserRows += sourceRowIds.length;
                            } else {
                                unmigratedDupRows += sourceRowIds.length;
                            }
                        } else {
                            const { error: insErr } = await admin
                                .from('user_cards')
                                .insert({
                                    user_id: userId,
                                    card_id: canonId,
                                    quantity: addQty,
                                    obtained_at: nowIso,
                                });

                            if (!insErr) {
                                verifiedDupRowIdsToDelete.push(...sourceRowIds);
                                transferredUserRows += sourceRowIds.length;
                            } else {
                                unmigratedDupRows += sourceRowIds.length;
                            }
                        }
                    }
                }

                for (
                    let i = 0;
                    i < verifiedDupRowIdsToDelete.length;
                    i += 200
                ) {
                    const idBatch = verifiedDupRowIdsToDelete.slice(
                        i,
                        i + 200
                    );
                    await admin.from('user_cards').delete().in('id', idBatch);
                }
            }

            // Mettre à jour uniquement les anciens IDs orphelins dans `trade_offers` (sans toucher aux cartes #391+ valides)
            let remappedTrades = 0;
            const { data: tradesData } = await admin
                .from('trade_offers')
                .select('id, offered_card_ids, requested_card_ids')
                .range(0, 4999);

            if (Array.isArray(tradesData)) {
                for (const trade of tradesData) {
                    const offered: number[] = Array.isArray(
                        trade.offered_card_ids
                    )
                        ? trade.offered_card_ids.map(Number)
                        : [];
                    const requested: number[] = Array.isArray(
                        trade.requested_card_ids
                    )
                        ? trade.requested_card_ids.map(Number)
                        : [];

                    const nextOffered = offered.map(
                        (id) =>
                            dupToCanonical.get(id) ??
                            remapDuplicateCardId(id, validCardIds)
                    );
                    const nextRequested = requested.map(
                        (id) =>
                            dupToCanonical.get(id) ??
                            remapDuplicateCardId(id, validCardIds)
                    );

                    const changed =
                        nextOffered.some((id, idx) => id !== offered[idx]) ||
                        nextRequested.some((id, idx) => id !== requested[idx]);

                    if (changed) {
                        const { error: tErr } = await admin
                            .from('trade_offers')
                            .update({
                                offered_card_ids: nextOffered,
                                requested_card_ids: nextRequested,
                            })
                            .eq('id', trade.id);
                        if (!tErr) remappedTrades += 1;
                    }
                }
            }

            // Mettre à jour uniquement les anciens IDs orphelins dans `arena_decks` (sans toucher aux cartes #391+ valides)
            let remappedDecks = 0;
            const { data: decksData } = await admin
                .from('arena_decks')
                .select('id, card_ids')
                .range(0, 4999);

            if (Array.isArray(decksData)) {
                for (const deck of decksData) {
                    const cardIds: number[] = Array.isArray(deck.card_ids)
                        ? deck.card_ids.map(Number)
                        : [];
                    const nextCardIds = cardIds.map(
                        (id) =>
                            dupToCanonical.get(id) ??
                            remapDuplicateCardId(id, validCardIds)
                    );
                    if (nextCardIds.some((id, idx) => id !== cardIds[idx])) {
                        const { error: dErr } = await admin
                            .from('arena_decks')
                            .update({ card_ids: nextCardIds })
                            .eq('id', deck.id);
                        if (!dErr) remappedDecks += 1;
                    }
                }
            }

            // Supprimer uniquement les anciens doublons SuperheroAPI confirmés (jamais une carte perso #391+)
            const confirmedDuplicateIds = Array.from(dupToCanonical.keys());
            let deletedDuplicateCards = 0;

            if (confirmedDuplicateIds.length > 0 && unmigratedDupRows === 0) {
                for (let i = 0; i < confirmedDuplicateIds.length; i += 200) {
                    const idBatch = confirmedDuplicateIds.slice(i, i + 200);
                    const { error: delCardsErr } = await admin
                        .from('cards')
                        .delete()
                        .in('id', idBatch);

                    if (!delCardsErr) {
                        deletedDuplicateCards += idBatch.length;
                    }
                }
                if (deletedDuplicateCards === confirmedDuplicateIds.length) {
                    verifiedCleanInProcess = true;
                }
            } else if (
                confirmedDuplicateIds.length === 0 &&
                unmigratedDupRows === 0
            ) {
                verifiedCleanInProcess = true;
            }

            return {
                repaired: unmigratedDupRows === 0,
                transferredUserRows,
                deletedDuplicateCards,
                remappedTrades,
                remappedDecks,
            };
        } finally {
            activeRepairPromise = null;
        }
    })();

    return activeRepairPromise;
}

/**
 * Charge l'intégralité des vraies cartes Personnages depuis Supabase `public.cards`
 * (les 390 cartes de base + toutes les cartes ajoutées après #390).
 */
export async function fetchLiveCatalogCards(
    db: SupabaseClient
): Promise<{
    cards: MarvelCard[];
    cardMap: Map<number, MarvelCard>;
}> {
    if (hasServiceRoleKey() && !verifiedCleanInProcess) {
        await repairDuplicateCardsInSupabase();
    }

    const liveCards = await fetchAllCardRows(db);
    const finalCards = liveCards.length > 0 ? liveCards : MARVEL_CATALOG;
    const cardMap = new Map<number, MarvelCard>(
        finalCards.map((c) => [c.id, c])
    );

    return {
        cards: finalCards,
        cardMap,
    };
}

async function fetchAllBuildingRows(db: SupabaseClient): Promise<MarvelCard[]> {
    const now = Date.now();
    if (
        cachedBuildingCards &&
        now - cachedBuildingCards.fetchedAt < CATALOG_CACHE_TTL_MS
    ) {
        return cachedBuildingCards.buildings;
    }

    if (inFlightBuildingCardsFetch) {
        return inFlightBuildingCardsFetch;
    }

    inFlightBuildingCardsFetch = (async () => {
        const allBuildings: MarvelCard[] = [];
        const pageSize = 1000;
        let offset = 0;

        while (offset < 10000) {
            const { data, error } = await db
                .from('buildings')
                .select('*')
                .order('id', { ascending: true })
                .range(offset, offset + pageSize - 1);

            if (error) {
                const code = (error as { code?: string }).code;
                // Table pas encore créée dans Supabase : retourner un tableau vide gracieusement
                if (code !== '42P01' && code !== 'PGRST205') {
                    console.error('Erreur lecture table buildings:', error);
                }
                break;
            }

            const batch =
                (data as Array<Partial<MarvelCard> & { id: number }>) || [];
            for (const row of batch) {
                if (row && row.id !== undefined && row.id !== null) {
                    allBuildings.push(normalizeBuildingCard(row));
                }
            }
            if (batch.length < pageSize) break;
            offset += pageSize;
        }

        if (allBuildings.length > 0) {
            cachedBuildingCards = {
                buildings: allBuildings,
                fetchedAt: Date.now(),
            };
        }
        return allBuildings;
    })().finally(() => {
        inFlightBuildingCardsFetch = null;
    });

    return inFlightBuildingCardsFetch;
}

/**
 * Charge l'intégralité des cartes Bâtiments depuis la table dédiée Supabase `public.buildings`
 * (IDs indépendants commençant à 0).
 */
export async function fetchLiveBuildingCards(
    db: SupabaseClient
): Promise<{
    buildings: MarvelCard[];
    buildingMap: Map<number, MarvelCard>;
}> {
    const buildings = await fetchAllBuildingRows(db);
    const buildingMap = new Map<number, MarvelCard>(
        buildings.map((b) => [b.id, b])
    );

    return {
        buildings,
        buildingMap,
    };
}
