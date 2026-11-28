import { MARVEL_CARD_BY_ID } from '@/lib/marvel-catalog';
import { RARITY_METADATA } from '@/services/tcg-config';
import {
    CardRarity,
    EnrichedTradeOffer,
    MarvelCard,
    PublicPlayerDetail,
    PublicPlayerInventoryItem,
    PublicPlayerSummary,
    TradeOffer,
} from '@/types/tcg';

export function computeCardPowerScore(card: MarvelCard): number {
    return Math.round(
        (card.intelligence +
            card.strength +
            card.speed +
            card.durability +
            card.power +
            card.combat) /
            6
    );
}

export interface ShieldRankInfo {
    title: string;
    levelCode: string;
    badgeClass: string;
}

export function getPlayerShieldRank(uniqueCount: number): ShieldRankInfo {
    if (uniqueCount >= 340) {
        return {
            title: 'Directeur Suprême',
            levelCode: 'NIV. OMEGA',
            badgeClass:
                'border-red-500/50 bg-gradient-to-r from-[#ec1d24]/25 to-amber-500/20 text-amber-200',
        };
    }
    if (uniqueCount >= 200) {
        return {
            title: 'Vengeur Cosmique',
            levelCode: 'NIV. 10',
            badgeClass:
                'border-amber-400/45 bg-amber-500/15 text-amber-300',
        };
    }
    if (uniqueCount >= 100) {
        return {
            title: 'Commandant S.H.I.E.L.D.',
            levelCode: 'NIV. 08',
            badgeClass:
                'border-purple-400/45 bg-purple-500/15 text-purple-200',
        };
    }
    if (uniqueCount >= 35) {
        return {
            title: 'Agent Tactique',
            levelCode: 'NIV. 05',
            badgeClass: 'border-sky-400/45 bg-sky-500/15 text-sky-200',
        };
    }
    return {
        title: 'Recrue S.H.I.E.L.D.',
        levelCode: 'NIV. 01',
        badgeClass: 'border-white/15 bg-white/[0.05] text-zinc-300',
    };
}

export function countCardOccurrences(cardIds: number[]): Map<number, number> {
    const counts = new Map<number, number>();
    for (const id of cardIds) {
        counts.set(id, (counts.get(id) || 0) + 1);
    }
    return counts;
}

/**
 * Regroupe et déduplique proprement les entrées d'inventaire par `cardId`
 * (évite tout doublon de comptage si plusieurs lignes existent pour un même `(user_id, card_id)`).
 */
export function deduplicateInventoryItems(
    items: PublicPlayerInventoryItem[],
    validCardMap?: ReadonlyMap<number, MarvelCard>
): PublicPlayerInventoryItem[] {
    const byCard = new Map<number, number>();
    for (const item of items) {
        if (!item || item.quantity <= 0) continue;
        if (validCardMap && !validCardMap.has(item.cardId)) continue;
        byCard.set(item.cardId, (byCard.get(item.cardId) || 0) + item.quantity);
    }
    return Array.from(byCard.entries()).map(([cardId, quantity]) => ({
        cardId,
        quantity,
    }));
}

export function enrichTradeOffer(
    offer: TradeOffer,
    viewerId: string | null,
    viewerOwnedMap: ReadonlyMap<number, number>,
    cardLookupMap: ReadonlyMap<number, MarvelCard> = MARVEL_CARD_BY_ID
): EnrichedTradeOffer {
    const offeredCards: MarvelCard[] = offer.offeredCardIds
        .map((id) => cardLookupMap.get(id) ?? MARVEL_CARD_BY_ID.get(id))
        .filter((c): c is MarvelCard => Boolean(c));

    const requestedCards: MarvelCard[] = offer.requestedCardIds
        .map((id) => cardLookupMap.get(id) ?? MARVEL_CARD_BY_ID.get(id))
        .filter((c): c is MarvelCard => Boolean(c));

    const reqCounts = countCardOccurrences(offer.requestedCardIds);
    const missingRequestedCardIdsForViewer: number[] = [];

    for (const [cardId, neededQty] of reqCounts.entries()) {
        const ownedQty = viewerOwnedMap.get(cardId) || 0;
        if (ownedQty < neededQty) {
            missingRequestedCardIdsForViewer.push(cardId);
        }
    }

    const isEligibleTarget =
        offer.receiverId === null ||
        (viewerId !== null && offer.receiverId === viewerId);

    const canViewerAccept =
        offer.status === 'pending' &&
        viewerId !== null &&
        viewerId !== offer.senderId &&
        isEligibleTarget &&
        offeredCards.length === offer.offeredCardIds.length &&
        requestedCards.length === offer.requestedCardIds.length &&
        missingRequestedCardIdsForViewer.length === 0;

    return {
        ...offer,
        offeredCards,
        requestedCards,
        canViewerAccept,
        missingRequestedCardIdsForViewer,
    };
}

export function buildPublicPlayerSummary(
    profile: { id: string; username: string; created_at: string },
    rawInventory: PublicPlayerInventoryItem[],
    viewerId: string | null,
    viewerOwnedMap: ReadonlyMap<number, number>,
    cardLookupMap: ReadonlyMap<number, MarvelCard> = MARVEL_CARD_BY_ID
): PublicPlayerSummary {
    const isSelf = viewerId !== null && profile.id === viewerId;
    const rarityCounts: Record<CardRarity, number> = {
        common: 0,
        rare: 0,
        epic: 0,
        legendary: 0,
        mythic: 0,
    };

    const inventory = deduplicateInventoryItems(rawInventory, cardLookupMap);

    let uniqueCount = 0;
    let totalCards = 0;
    let duplicateCount = 0;
    let usefulDuplicatesForViewer = 0;
    const ownedCards: MarvelCard[] = [];

    for (const item of inventory) {
        const card = cardLookupMap.get(item.cardId);
        if (!card) continue;

        uniqueCount += 1;
        totalCards += item.quantity;
        if (item.quantity > 1) {
            duplicateCount += item.quantity - 1;
            if (!isSelf && (viewerOwnedMap.get(card.id) || 0) === 0) {
                usefulDuplicatesForViewer += 1;
            }
        }
        rarityCounts[card.rarity] = (rarityCounts[card.rarity] || 0) + 1;
        ownedCards.push(card);
    }

    ownedCards.sort((a, b) => {
        const rankDiff =
            RARITY_METADATA[b.rarity].rank - RARITY_METADATA[a.rarity].rank;
        if (rankDiff !== 0) return rankDiff;
        return computeCardPowerScore(b) - computeCardPowerScore(a);
    });

    return {
        id: profile.id,
        username: profile.username || 'Agent Anonyme',
        createdAt: profile.created_at,
        isSelf,
        uniqueCount,
        totalCards,
        duplicateCount,
        rarityCounts,
        showcaseCards: ownedCards.slice(0, 3),
        usefulDuplicatesForViewer,
    };
}

// ============================================================================
// Mode Aperçu Interactif (utilisé uniquement lorsque Supabase `.env.local` est absent)
// ============================================================================

export const DEMO_SELF_ID = 'demo-agent-self';
export const DEMO_SELF_USERNAME = 'Agent_Fury';

const DEMO_STORAGE_KEY = 'marvel_tcg_demo_community_v1';

interface DemoCommunityState {
    viewerInventory: PublicPlayerInventoryItem[];
    otherPlayers: Array<{
        id: string;
        username: string;
        created_at: string;
        inventory: PublicPlayerInventoryItem[];
    }>;
    trades: TradeOffer[];
}

function createInitialDemoState(): DemoCommunityState {
    return {
        viewerInventory: [
            { cardId: 659, quantity: 2 }, // Thor (Mythique)
            { cardId: 517, quantity: 1 }, // Phoenix (Mythique)
            { cardId: 346, quantity: 2 }, // Iron Man (Légendaire)
            { cardId: 697, quantity: 1 }, // Vision (Légendaire)
            { cardId: 379, quantity: 3 }, // Kang (Épique)
            { cardId: 620, quantity: 2 }, // Spider-Man (Épique)
            { cardId: 717, quantity: 1 }, // Wolverine (Épique)
            { cardId: 149, quantity: 2 }, // Captain America (Rare)
            { cardId: 106, quantity: 1 }, // Black Panther (Rare)
            { cardId: 621, quantity: 2 }, // Spider-Man 2099 (Commune)
            { cardId: 622, quantity: 2 }, // Miles Morales (Commune)
            { cardId: 107, quantity: 3 }, // Black Widow (Commune)
        ],
        otherPlayers: [
            {
                id: 'demo-stark-archives',
                username: 'StarkArchives',
                created_at: '2026-10-02T14:20:00.000Z',
                inventory: [
                    { cardId: 503, quantity: 1 }, // One-Above-All (Mythique)
                    { cardId: 80, quantity: 2 }, // Beyonder (Mythique - doublon !)
                    { cardId: 655, quantity: 2 }, // Thanos (Légendaire - doublon !)
                    { cardId: 273, quantity: 2 }, // Galactus (Légendaire - doublon !)
                    { cardId: 332, quantity: 1 }, // Hulk (Légendaire)
                    { cardId: 157, quantity: 2 }, // Captain Marvel (Légendaire)
                    { cardId: 222, quantity: 3 }, // Doctor Doom (Épique)
                    { cardId: 423, quantity: 2 }, // Magneto (Épique)
                    { cardId: 680, quantity: 2 }, // Ultron (Épique)
                    { cardId: 213, quantity: 2 }, // Deadpool (Épique)
                    { cardId: 226, quantity: 3 }, // Doctor Strange (Rare)
                    { cardId: 579, quantity: 2 }, // Scarlet Witch (Rare)
                    { cardId: 201, quantity: 2 }, // Daredevil (Rare)
                    { cardId: 30, quantity: 4 }, // Ant-Man (Commune)
                    { cardId: 31, quantity: 3 }, // Ant-Man II (Commune)
                    { cardId: 313, quantity: 3 }, // Hawkeye (Commune)
                ],
            },
            {
                id: 'demo-wakanda-vault',
                username: 'WakandaPrime',
                created_at: '2026-10-11T09:15:00.000Z',
                inventory: [
                    { cardId: 631, quantity: 2 }, // Stardust (Mythique - doublon !)
                    { cardId: 96, quantity: 2 }, // Black Bolt (Légendaire)
                    { cardId: 232, quantity: 2 }, // Dormammu (Légendaire)
                    { cardId: 687, quantity: 3 }, // Venom (Épique)
                    { cardId: 414, quantity: 2 }, // Loki (Épique)
                    { cardId: 598, quantity: 2 }, // Silver Surfer (Épique)
                    { cardId: 106, quantity: 4 }, // Black Panther (Rare)
                    { cardId: 40, quantity: 2 }, // Archangel (Rare)
                    { cardId: 45, quantity: 3 }, // Armor (Rare)
                    { cardId: 9, quantity: 4 }, // Agent 13 (Commune)
                    { cardId: 24, quantity: 3 }, // Angel (Commune)
                ],
            },
            {
                id: 'demo-latveria-doom',
                username: 'VictorVonDoom',
                created_at: '2026-10-19T18:45:00.000Z',
                inventory: [
                    { cardId: 35, quantity: 2 }, // Apocalypse (Légendaire)
                    { cardId: 655, quantity: 1 }, // Thanos (Légendaire)
                    { cardId: 222, quantity: 4 }, // Doctor Doom (Épique)
                    { cardId: 423, quantity: 3 }, // Magneto (Épique)
                    { cardId: 34, quantity: 2 }, // Anti-Venom (Épique)
                    { cardId: 79, quantity: 2 }, // Beta Ray Bill (Épique)
                    { cardId: 29, quantity: 3 }, // Annihilus (Rare)
                    { cardId: 226, quantity: 2 }, // Doctor Strange (Rare)
                    { cardId: 10, quantity: 5 }, // Agent Bob (Commune)
                ],
            },
            {
                id: 'demo-cerebro-x',
                username: 'CerebroMutant',
                created_at: '2026-11-01T11:30:00.000Z',
                inventory: [
                    { cardId: 517, quantity: 2 }, // Phoenix (Mythique)
                    { cardId: 35, quantity: 1 }, // Apocalypse (Légendaire)
                    { cardId: 717, quantity: 3 }, // Wolverine (Épique)
                    { cardId: 213, quantity: 3 }, // Deadpool (Épique)
                    { cardId: 579, quantity: 3 }, // Scarlet Witch (Rare)
                    { cardId: 40, quantity: 3 }, // Archangel (Rare)
                    { cardId: 25, quantity: 4 }, // Angel Dust (Commune)
                    { cardId: 26, quantity: 2 }, // Angel Salvadore (Commune)
                ],
            },
            {
                id: 'demo-sanctum-ny',
                username: 'SanctumSorcerer',
                created_at: '2026-11-14T20:05:00.000Z',
                inventory: [
                    { cardId: 232, quantity: 2 }, // Dormammu (Légendaire)
                    { cardId: 414, quantity: 3 }, // Loki (Épique)
                    { cardId: 226, quantity: 4 }, // Doctor Strange (Rare)
                    { cardId: 201, quantity: 3 }, // Daredevil (Rare)
                    { cardId: 1, quantity: 2 }, // A-Bomb (Rare)
                    { cardId: 31, quantity: 3 }, // Ant-Man II (Commune)
                ],
            },
        ],
        trades: [
            {
                id: 'demo-trade-direct-1',
                senderId: 'demo-stark-archives',
                senderUsername: 'StarkArchives',
                receiverId: DEMO_SELF_ID,
                receiverUsername: DEMO_SELF_USERNAME,
                offeredCardIds: [655], // Thanos (Légendaire)
                requestedCardIds: [346], // Iron Man (Légendaire - possédé en x2 par le joueur démo !)
                message: 'Il me manque Tony Stark pour boucler mon escouade Avengers !',
                status: 'pending',
                createdAt: '2026-11-28T09:40:00.000Z',
                resolvedAt: null,
                acceptedById: null,
                acceptedByUsername: null,
            },
            {
                id: 'demo-trade-direct-2',
                senderId: 'demo-wakanda-vault',
                senderUsername: 'WakandaPrime',
                receiverId: DEMO_SELF_ID,
                receiverUsername: DEMO_SELF_USERNAME,
                offeredCardIds: [687, 579], // Venom + Scarlet Witch
                requestedCardIds: [379, 149], // Kang + Captain America (possédés en doublon !)
                message: 'Échange 2 contre 2 équitable pour nos albums respectifs.',
                status: 'pending',
                createdAt: '2026-11-28T08:15:00.000Z',
                resolvedAt: null,
                acceptedById: null,
                acceptedByUsername: null,
            },
            {
                id: 'demo-trade-market-1',
                senderId: 'demo-latveria-doom',
                senderUsername: 'VictorVonDoom',
                receiverId: null,
                receiverUsername: null,
                offeredCardIds: [222], // Doctor Doom (Épique)
                requestedCardIds: [620], // Spider-Man (Épique - possédé en x2 !)
                message: 'Mon doublon Fatalis contre Spider-Man Peter Parker.',
                status: 'pending',
                createdAt: '2026-11-28T10:12:00.000Z',
                resolvedAt: null,
                acceptedById: null,
                acceptedByUsername: null,
            },
            {
                id: 'demo-trade-market-2',
                senderId: 'demo-stark-archives',
                senderUsername: 'StarkArchives',
                receiverId: null,
                receiverUsername: null,
                offeredCardIds: [80], // Beyonder (Mythique)
                requestedCardIds: [659], // Thor (Mythique - possédé en x2 !)
                message: 'Échange Mythique Comics #1 : Beyonder contre Thor Odinson !',
                status: 'pending',
                createdAt: '2026-11-28T07:50:00.000Z',
                resolvedAt: null,
                acceptedById: null,
                acceptedByUsername: null,
            },
            {
                id: 'demo-trade-market-3',
                senderId: 'demo-cerebro-x',
                senderUsername: 'CerebroMutant',
                receiverId: null,
                receiverUsername: null,
                offeredCardIds: [213, 40], // Deadpool + Archangel
                requestedCardIds: [423], // Magneto (manquant au joueur démo)
                message: 'Je cherche Magneto pour compléter la confrérie mutante.',
                status: 'pending',
                createdAt: '2026-11-28T06:20:00.000Z',
                resolvedAt: null,
                acceptedById: null,
                acceptedByUsername: null,
            },
            {
                id: 'demo-trade-outgoing-1',
                senderId: DEMO_SELF_ID,
                senderUsername: DEMO_SELF_USERNAME,
                receiverId: null,
                receiverUsername: null,
                offeredCardIds: [379], // Kang
                requestedCardIds: [414], // Loki
                message: 'Kang le Conquérant dispo contre Loki Laufeyson.',
                status: 'pending',
                createdAt: '2026-11-28T05:30:00.000Z',
                resolvedAt: null,
                acceptedById: null,
                acceptedByUsername: null,
            },
            {
                id: 'demo-trade-history-1',
                senderId: 'demo-sanctum-ny',
                senderUsername: 'SanctumSorcerer',
                receiverId: DEMO_SELF_ID,
                receiverUsername: DEMO_SELF_USERNAME,
                offeredCardIds: [697],
                requestedCardIds: [332],
                message: 'Merci pour Hulk !',
                status: 'accepted',
                createdAt: '2026-11-27T19:00:00.000Z',
                resolvedAt: '2026-11-27T19:14:00.000Z',
                acceptedById: DEMO_SELF_ID,
                acceptedByUsername: DEMO_SELF_USERNAME,
            },
        ],
    };
}

export function loadDemoCommunityState(): DemoCommunityState {
    if (typeof window === 'undefined') {
        return createInitialDemoState();
    }
    try {
        const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
        if (!raw) {
            const initial = createInitialDemoState();
            window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(initial));
            return initial;
        }
        return JSON.parse(raw) as DemoCommunityState;
    } catch {
        return createInitialDemoState();
    }
}

export function saveDemoCommunityState(nextState: DemoCommunityState): void {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(nextState));
        window.dispatchEvent(new Event('marvel-tcg-trades-updated'));
    } catch {
        // Ignore quota errors in restricted environments
    }
}

export function notifyTradesUpdated(): void {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new Event('marvel-tcg-trades-updated'));
}

export function getDemoPlayersSnapshot(): {
    players: PublicPlayerSummary[];
    viewerOwnedMap: Map<number, number>;
    getPlayerDetail: (playerId: string) => PublicPlayerDetail | null;
} {
    const state = loadDemoCommunityState();
    const viewerMap = new Map<number, number>();
    for (const item of state.viewerInventory) {
        if (item.quantity > 0) viewerMap.set(item.cardId, item.quantity);
    }

    const allProfiles = [
        {
            id: DEMO_SELF_ID,
            username: DEMO_SELF_USERNAME,
            created_at: '2026-10-01T10:00:00.000Z',
            inventory: state.viewerInventory,
        },
        ...state.otherPlayers,
    ];

    const summaries = allProfiles.map((p) =>
        buildPublicPlayerSummary(p, p.inventory, DEMO_SELF_ID, viewerMap)
    );

    return {
        players: summaries,
        viewerOwnedMap: viewerMap,
        getPlayerDetail: (playerId: string) => {
            const target = allProfiles.find((p) => p.id === playerId);
            if (!target) return null;
            const summary = buildPublicPlayerSummary(
                target,
                target.inventory,
                DEMO_SELF_ID,
                viewerMap
            );
            return {
                ...summary,
                inventory: target.inventory.filter((i) => i.quantity > 0),
            };
        },
    };
}
