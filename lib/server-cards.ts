import type { SupabaseClient } from '@supabase/supabase-js';
import {
    LEGACY_DUPLICATE_ID_TO_CANONICAL,
    MAX_OFFICIAL_CARD_ID,
    remapDuplicateCardId,
} from '@/lib/legacy-card-map';
import { MARVEL_CATALOG, resolveMarvelCardImage } from '@/lib/marvel-catalog';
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

function normText(val: string | null | undefined): string {
    return (val || '').trim().toLowerCase();
}

async function fetchAllCardRows(db: SupabaseClient): Promise<MarvelCard[]> {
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
        allCards.push(...batch);
        if (batch.length < pageSize) break;
        offset += pageSize;
    }

    return allCards;
}

interface RawDuplicateUserCard {
    id: string;
    user_id: string;
    card_id: number;
    quantity: number;
}

async function fetchDuplicateUserCards(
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
 * Transfère sans aucune perte toutes les cartes obtenues sur un ID doublon (> 390, ex: 709 Watcher)
 * vers leur vraie carte officielle Supabase (1..390, ex: 372 Watcher), met à jour les échanges et decks,
 * puis supprime définitivement les cartes doublons (> 390) de `public.cards`.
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
            const [allCards, dupUserCards] = await Promise.all([
                fetchAllCardRows(admin),
                fetchDuplicateUserCards(admin),
            ]);

            const canonicalCards = allCards.filter(
                (c) => c.id >= 1 && c.id <= MAX_OFFICIAL_CARD_ID
            );
            const duplicateCards = allCards.filter(
                (c) => c.id > MAX_OFFICIAL_CARD_ID
            );

            if (duplicateCards.length === 0 && dupUserCards.length === 0) {
                verifiedCleanInProcess = true;
                return {
                    repaired: true,
                    transferredUserRows: 0,
                    deletedDuplicateCards: 0,
                    remappedTrades: 0,
                    remappedDecks: 0,
                };
            }

            // Garde-fou absolu : ne rien supprimer si les 390 cartes canoniques ne sont pas présentes
            if (canonicalCards.length === 0) {
                return {
                    repaired: false,
                    transferredUserRows: 0,
                    deletedDuplicateCards: 0,
                    remappedTrades: 0,
                    remappedDecks: 0,
                };
            }

            const canonicalById = new Map<number, MarvelCard>();
            const canonicalByNameAndFull = new Map<string, MarvelCard>();
            const canonicalByImage = new Map<string, MarvelCard>();
            const canonicalByName = new Map<string, MarvelCard>();

            for (const canon of canonicalCards) {
                canonicalById.set(canon.id, canon);
                const nfKey = `${normText(canon.name)}||${normText(canon.full_name)}`;
                if (!canonicalByNameAndFull.has(nfKey)) {
                    canonicalByNameAndFull.set(nfKey, canon);
                }
                const imgKey = normText(canon.image_url);
                if (imgKey && !canonicalByImage.has(imgKey)) {
                    canonicalByImage.set(imgKey, canon);
                }
                const nameKey = normText(canon.name);
                if (nameKey && !canonicalByName.has(nameKey)) {
                    canonicalByName.set(nameKey, canon);
                }
            }

            // Construire la table de transfert dupId (> 390) -> canonicalId (1..390)
            const dupToCanonical = new Map<number, number>();

            for (const [legacyStr, fallbackCanonId] of Object.entries(
                LEGACY_DUPLICATE_ID_TO_CANONICAL
            )) {
                const legacyId = Number(legacyStr);
                if (canonicalById.has(fallbackCanonId)) {
                    dupToCanonical.set(legacyId, fallbackCanonId);
                }
            }

            for (const dup of duplicateCards) {
                const nfKey = `${normText(dup.name)}||${normText(dup.full_name)}`;
                const imgKey = normText(dup.image_url);
                const nameKey = normText(dup.name);

                const matched =
                    canonicalByNameAndFull.get(nfKey) ||
                    (imgKey ? canonicalByImage.get(imgKey) : undefined) ||
                    canonicalByName.get(nameKey);

                if (matched) {
                    dupToCanonical.set(dup.id, matched.id);
                }
            }

            // 1. Transférer toutes les trouvailles des joueurs (`user_cards` avec card_id > 390)
            let transferredUserRows = 0;
            let unmigratedDupRows = 0;

            if (dupUserCards.length > 0) {
                // Grouper par user_id -> canonicalId -> { addQty, sourceRowIds }
                const perUserTransfers = new Map<
                    string,
                    Map<number, { addQty: number; sourceRowIds: string[] }>
                >();

                for (const row of dupUserCards) {
                    const targetCanonId =
                        dupToCanonical.get(row.card_id) ??
                        remapDuplicateCardId(row.card_id);

                    if (
                        targetCanonId > MAX_OFFICIAL_CARD_ID ||
                        !canonicalById.has(targetCanonId)
                    ) {
                        unmigratedDupRows += 1;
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
                                console.error(
                                    `Erreur fusion user_cards (${userId}, ${canonId}):`,
                                    updErr
                                );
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
                                console.error(
                                    `Erreur insertion transfert user_cards (${userId}, ${canonId}):`,
                                    insErr
                                );
                                unmigratedDupRows += sourceRowIds.length;
                            }
                        }
                    }
                }

                // Supprimer uniquement les lignes `user_cards > 390` dont le transfert a réussi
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

            // 2. Mettre à jour les offres d'échange (`trade_offers`) contenant des IDs > 390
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

                    const hasOldId =
                        offered.some((id) => id > MAX_OFFICIAL_CARD_ID) ||
                        requested.some((id) => id > MAX_OFFICIAL_CARD_ID);

                    if (hasOldId) {
                        const nextOffered = offered.map(
                            (id) =>
                                dupToCanonical.get(id) ??
                                remapDuplicateCardId(id)
                        );
                        const nextRequested = requested.map(
                            (id) =>
                                dupToCanonical.get(id) ??
                                remapDuplicateCardId(id)
                        );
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

            // 3. Mettre à jour les decks d'arène (`arena_decks`) contenant des IDs > 390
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
                    if (cardIds.some((id) => id > MAX_OFFICIAL_CARD_ID)) {
                        const nextCardIds = cardIds.map(
                            (id) =>
                                dupToCanonical.get(id) ??
                                remapDuplicateCardId(id)
                        );
                        const { error: dErr } = await admin
                            .from('arena_decks')
                            .update({ card_ids: nextCardIds })
                            .eq('id', deck.id);
                        if (!dErr) remappedDecks += 1;
                    }
                }
            }

            // 4. Supprimer uniquement les cartes confirmées comme doublons (jamais une nouvelle carte perso #391+)
            const confirmedDuplicateIds = Array.from(dupToCanonical.keys()).filter(
                (dupId) => duplicateCards.some((c) => c.id === dupId)
            );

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
                    } else {
                        console.error(
                            'Erreur suppression doublons cards:',
                            delCardsErr
                        );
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
 * Charge l'intégralité des cartes réelles depuis Supabase `public.cards`
 * (les 390 cartes de base + toute nouvelle carte ajoutée manuellement en base #391, #392, etc.),
 * après avoir automatiquement transféré et supprimé les anciens doublons SuperheroAPI.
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

    const rawAll = await fetchAllCardRows(db);

    const liveCards = rawAll.map((raw) => ({
        ...raw,
        image_url: resolveMarvelCardImage(raw.id, raw.image_url),
    }));

    const finalCards = liveCards.length > 0 ? liveCards : MARVEL_CATALOG;
    const cardMap = new Map<number, MarvelCard>(
        finalCards.map((c) => [c.id, c])
    );

    return {
        cards: finalCards,
        cardMap,
    };
}
