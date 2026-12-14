import {
    PRE_DOOMSDAY_MAX_CARD_ID,
    isDoomsdayLiveAt,
} from '@/lib/doomsday-event';
import { remapDuplicateCardId } from '@/lib/legacy-card-map';
import { MARVEL_CARD_BY_ID } from '@/lib/marvel-catalog';
import { canUseOptionalLocalStorage } from '@/lib/rgpd';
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

export function countCardOccurrences(
    cardIds: number[],
    validCardMap?: ReadonlyMap<number, MarvelCard>
): Map<number, number> {
    const counts = new Map<number, number>();
    for (const id of cardIds) {
        const canonId = remapDuplicateCardId(id, validCardMap);
        counts.set(canonId, (counts.get(canonId) || 0) + 1);
    }
    return counts;
}

/**
 * Regroupe et déduplique proprement les entrées d'inventaire par `cardId` réel de Supabase
 * (1..390 + toutes les cartes ajoutées manuellement #391+), tout en récupérant d'éventuels anciens IDs orphelins.
 */
export function deduplicateInventoryItems(
    items: PublicPlayerInventoryItem[],
    validCardMap?: ReadonlyMap<number, MarvelCard>
): PublicPlayerInventoryItem[] {
    const byCard = new Map<number, number>();
    const unlockedNow = isDoomsdayLiveAt(Date.now());
    for (const item of items) {
        if (!item || item.quantity <= 0) continue;
        if (
            !unlockedNow &&
            item.cardId > PRE_DOOMSDAY_MAX_CARD_ID &&
            validCardMap &&
            !validCardMap.has(item.cardId)
        ) {
            continue;
        }
        const resolvedId = remapDuplicateCardId(item.cardId, validCardMap);
        if (validCardMap && !validCardMap.has(resolvedId)) continue;
        byCard.set(
            resolvedId,
            (byCard.get(resolvedId) || 0) + item.quantity
        );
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
        .map((rawId) => {
            const id = remapDuplicateCardId(rawId, cardLookupMap);
            return cardLookupMap.get(id) ?? MARVEL_CARD_BY_ID.get(id);
        })
        .filter((c): c is MarvelCard => Boolean(c));

    const requestedCards: MarvelCard[] = offer.requestedCardIds
        .map((rawId) => {
            const id = remapDuplicateCardId(rawId, cardLookupMap);
            return cardLookupMap.get(id) ?? MARVEL_CARD_BY_ID.get(id);
        })
        .filter((c): c is MarvelCard => Boolean(c));

    const reqCounts = countCardOccurrences(
        offer.requestedCardIds,
        cardLookupMap
    );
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

const DEMO_STORAGE_KEY = 'marvel_tcg_demo_community_v2';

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
            { cardId: 335, quantity: 2 }, // Thor (#335)
            { cardId: 265, quantity: 1 }, // Phoenix (#265)
            { cardId: 185, quantity: 2 }, // Iron Man (#185)
            { cardId: 362, quantity: 1 }, // Vision (#362)
            { cardId: 372, quantity: 1 }, // Watcher (#372)
            { cardId: 198, quantity: 3 }, // Kang (#198)
            { cardId: 316, quantity: 2 }, // Spider-Man (#316)
            { cardId: 378, quantity: 1 }, // Wolverine (#378)
            { cardId: 78, quantity: 2 }, // Captain America (#78)
            { cardId: 49, quantity: 1 }, // Black Panther (#49)
            { cardId: 317, quantity: 2 }, // Spider-Man 2099 (#317)
            { cardId: 318, quantity: 2 }, // Miles Morales (#318)
            { cardId: 50, quantity: 3 }, // Black Widow (#50)
        ],
        otherPlayers: [
            {
                id: 'demo-stark-archives',
                username: 'StarkArchives',
                created_at: '2026-10-02T14:20:00.000Z',
                inventory: [
                    { cardId: 260, quantity: 1 }, // One-Above-All (#260)
                    { cardId: 36, quantity: 2 }, // Beyonder (#36)
                    { cardId: 333, quantity: 2 }, // Thanos (#333)
                    { cardId: 143, quantity: 2 }, // Galactus (#143)
                    { cardId: 175, quantity: 1 }, // Hulk (#175)
                    { cardId: 81, quantity: 2 }, // Captain Marvel (#81)
                    { cardId: 114, quantity: 3 }, // Doctor Doom (#114)
                    { cardId: 218, quantity: 2 }, // Magneto (#218)
                    { cardId: 350, quantity: 2 }, // Ultron (#350)
                    { cardId: 108, quantity: 2 }, // Deadpool (#108)
                    { cardId: 117, quantity: 3 }, // Doctor Strange (#117)
                    { cardId: 290, quantity: 2 }, // Scarlet Witch (#290)
                    { cardId: 104, quantity: 2 }, // Daredevil (#104)
                    { cardId: 15, quantity: 4 }, // Ant-Man (#15)
                    { cardId: 16, quantity: 3 }, // Ant-Man II (#16)
                    { cardId: 165, quantity: 3 }, // Hawkeye (#165)
                ],
            },
            {
                id: 'demo-wakanda-vault',
                username: 'WakandaPrime',
                created_at: '2026-10-11T09:15:00.000Z',
                inventory: [
                    { cardId: 326, quantity: 2 }, // Stardust (#326)
                    { cardId: 44, quantity: 2 }, // Black Bolt (#44)
                    { cardId: 120, quantity: 2 }, // Dormammu (#120)
                    { cardId: 355, quantity: 3 }, // Venom (#355)
                    { cardId: 211, quantity: 2 }, // Loki (#211)
                    { cardId: 305, quantity: 2 }, // Silver Surfer (#305)
                    { cardId: 49, quantity: 4 }, // Black Panther (#49)
                    { cardId: 20, quantity: 2 }, // Archangel (#20)
                    { cardId: 25, quantity: 3 }, // Armor (#25)
                    { cardId: 5, quantity: 4 }, // Agent 13 (#5)
                    { cardId: 11, quantity: 3 }, // Angel (#11)
                ],
            },
            {
                id: 'demo-latveria-doom',
                username: 'VictorVonDoom',
                created_at: '2026-10-19T18:45:00.000Z',
                inventory: [
                    { cardId: 388, quantity: 1 }, // God Doom (#388)
                    { cardId: 18, quantity: 2 }, // Apocalypse (#18)
                    { cardId: 333, quantity: 1 }, // Thanos (#333)
                    { cardId: 114, quantity: 4 }, // Doctor Doom (#114)
                    { cardId: 218, quantity: 3 }, // Magneto (#218)
                    { cardId: 17, quantity: 2 }, // Anti-Venom (#17)
                    { cardId: 35, quantity: 2 }, // Beta Ray Bill (#35)
                    { cardId: 14, quantity: 3 }, // Annihilus (#14)
                    { cardId: 117, quantity: 2 }, // Doctor Strange (#117)
                    { cardId: 6, quantity: 5 }, // Agent Bob (#6)
                ],
            },
            {
                id: 'demo-cerebro-x',
                username: 'CerebroMutant',
                created_at: '2026-11-01T11:30:00.000Z',
                inventory: [
                    { cardId: 265, quantity: 2 }, // Phoenix (#265)
                    { cardId: 18, quantity: 1 }, // Apocalypse (#18)
                    { cardId: 378, quantity: 3 }, // Wolverine (#378)
                    { cardId: 108, quantity: 3 }, // Deadpool (#108)
                    { cardId: 290, quantity: 3 }, // Scarlet Witch (#290)
                    { cardId: 20, quantity: 3 }, // Archangel (#20)
                    { cardId: 12, quantity: 4 }, // Angel Dust (#12)
                    { cardId: 13, quantity: 2 }, // Angel Salvadore (#13)
                ],
            },
            {
                id: 'demo-sanctum-ny',
                username: 'SanctumSorcerer',
                created_at: '2026-11-14T20:05:00.000Z',
                inventory: [
                    { cardId: 389, quantity: 1 }, // Knull (#389)
                    { cardId: 390, quantity: 2 }, // US Agent (#390)
                    { cardId: 120, quantity: 2 }, // Dormammu (#120)
                    { cardId: 211, quantity: 3 }, // Loki (#211)
                    { cardId: 117, quantity: 4 }, // Doctor Strange (#117)
                    { cardId: 104, quantity: 3 }, // Daredevil (#104)
                    { cardId: 1, quantity: 2 }, // A-Bomb (#1)
                    { cardId: 16, quantity: 3 }, // Ant-Man II (#16)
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
                offeredCardIds: [333], // Thanos (#333)
                requestedCardIds: [185], // Iron Man (#185)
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
                offeredCardIds: [355, 290], // Venom + Scarlet Witch
                requestedCardIds: [198, 78], // Kang + Captain America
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
                offeredCardIds: [114], // Doctor Doom (#114)
                requestedCardIds: [316], // Spider-Man (#316)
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
                offeredCardIds: [36], // Beyonder (#36)
                requestedCardIds: [335], // Thor (#335)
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
                offeredCardIds: [108, 20], // Deadpool + Archangel
                requestedCardIds: [218], // Magneto (#218)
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
                offeredCardIds: [198], // Kang (#198)
                requestedCardIds: [211], // Loki (#211)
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
                offeredCardIds: [362], // Vision (#362)
                requestedCardIds: [175], // Hulk (#175)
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

let memoryDemoCommunityState: DemoCommunityState | null = null;

export function loadDemoCommunityState(): DemoCommunityState {
    if (typeof window === 'undefined') {
        return createInitialDemoState();
    }
    if (!canUseOptionalLocalStorage()) {
        if (!memoryDemoCommunityState) {
            memoryDemoCommunityState = createInitialDemoState();
        }
        return memoryDemoCommunityState;
    }
    try {
        const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
        if (!raw) {
            const initial =
                memoryDemoCommunityState ?? createInitialDemoState();
            window.localStorage.setItem(
                DEMO_STORAGE_KEY,
                JSON.stringify(initial)
            );
            memoryDemoCommunityState = initial;
            return initial;
        }
        return JSON.parse(raw) as DemoCommunityState;
    } catch {
        return memoryDemoCommunityState ?? createInitialDemoState();
    }
}

export function saveDemoCommunityState(nextState: DemoCommunityState): void {
    memoryDemoCommunityState = nextState;
    if (typeof window === 'undefined') return;
    try {
        if (canUseOptionalLocalStorage()) {
            window.localStorage.setItem(
                DEMO_STORAGE_KEY,
                JSON.stringify(nextState)
            );
        }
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
