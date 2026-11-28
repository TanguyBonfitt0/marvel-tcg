import { MARVEL_CARD_BY_ID } from '@/lib/marvel-catalog';
import { computeEnergyCurve } from '@/services/card-battle-stats';
import { DEMO_SELF_ID, DEMO_SELF_USERNAME } from '@/lib/trade-helpers';
import { ArenaDeck, MarvelCard } from '@/types/tcg';

const DEMO_HS_DECKS_KEY = 'marvel_tcg_hs_arena_decks_v2';

export interface DemoOwnedCardEntry {
    cardId: number;
    quantity: number;
}

/**
 * Inventaire de démonstration hors-ligne aligné sur les 390 cartes officielles (IDs 1..390).
 */
export const DEMO_HS_OWNED_INVENTORY: DemoOwnedCardEntry[] = [
    // Good (Avengers, 4 Fantastiques, X-Men, Gardiens)
    { cardId: 165, quantity: 2 }, // Hawkeye (#165)
    { cardId: 15, quantity: 2 }, // Ant-Man (#15)
    { cardId: 371, quantity: 2 }, // Wasp (#371)
    { cardId: 50, quantity: 2 }, // Black Widow (#50)
    { cardId: 78, quantity: 2 }, // Captain America (#78)
    { cardId: 185, quantity: 2 }, // Iron Man (#185)
    { cardId: 335, quantity: 1 }, // Thor (#335)
    { cardId: 175, quantity: 1 }, // Hulk (#175)
    { cardId: 372, quantity: 1 }, // Watcher (#372)
    { cardId: 231, quantity: 2 }, // Mister Fantastic (#231)
    { cardId: 176, quantity: 2 }, // Human Torch (#176)
    { cardId: 183, quantity: 1 }, // Invisible Woman (#183)
    { cardId: 334, quantity: 2 }, // Thing (#334)
    { cardId: 101, quantity: 2 }, // Cyclops (#101)
    { cardId: 327, quantity: 2 }, // Storm (#327)
    { cardId: 378, quantity: 2 }, // Wolverine (#378)
    { cardId: 316, quantity: 2 }, // Spider-Man (#316)
    { cardId: 325, quantity: 2 }, // Star-Lord (#325)
    { cardId: 281, quantity: 2 }, // Rocket Raccoon (#281)
    { cardId: 162, quantity: 1 }, // Groot (#162)
    // Bad (Sinister Six, Symbiotes, Thunderbolts)
    { cardId: 365, quantity: 2 }, // Vulture (#365)
    { cardId: 202, quantity: 2 }, // Kraven the Hunter (#202)
    { cardId: 245, quantity: 2 }, // Mysterio (#245)
    { cardId: 123, quantity: 2 }, // Electro (#123)
    { cardId: 116, quantity: 2 }, // Doctor Octopus (#116)
    { cardId: 158, quantity: 2 }, // Green Goblin (#158)
    { cardId: 355, quantity: 2 }, // Venom (#355)
    { cardId: 84, quantity: 1 }, // Carnage (#84)
    { cardId: 114, quantity: 1 }, // Doctor Doom (#114)
    { cardId: 388, quantity: 1 }, // God Doom (#388)
    { cardId: 389, quantity: 1 }, // Knull (#389)
    { cardId: 73, quantity: 2 }, // Bullseye (#73)
    { cardId: 331, quantity: 2 }, // Taskmaster (#331)
    // Neutral (Mercenaires & Entités)
    { cardId: 54, quantity: 2 }, // Blackwulf (#54)
    { cardId: 95, quantity: 2 }, // Copycat (#95)
    { cardId: 345, quantity: 2 }, // Toad (#345)
    { cardId: 286, quantity: 2 }, // Sandman (#286)
    { cardId: 277, quantity: 1 }, // Red Hulk (#277)
    { cardId: 108, quantity: 2 }, // Deadpool (#108)
    { cardId: 17, quantity: 1 }, // Anti-Venom (#17)
    { cardId: 294, quantity: 1 }, // Sentry (#294)
    { cardId: 390, quantity: 1 }, // US Agent (#390)
];

function createDefaultDemo12Decks(): ArenaDeck[] {
    // 12 cartes : 10 Good (Avengers Originaux) + 2 Neutral (Deadpool x2)
    const cardIds = [
        165,
        165, // 2× Hawkeye (#165)
        15, // Ant-Man (#15)
        371,
        371, // 2× Wasp (#371)
        50,
        50, // 2× Black Widow (#50)
        78, // Captain America (#78)
        108,
        108, // 2× Deadpool Neutral (#108)
        185, // Iron Man (#185)
        335, // Thor (#335)
    ];

    const cards = cardIds
        .map((id) => MARVEL_CARD_BY_ID.get(id))
        .filter((c): c is MarvelCard => Boolean(c));

    const curve = computeEnergyCurve(cards);

    return [
        {
            id: 'demo-hs-avengers-12',
            userId: DEMO_SELF_ID,
            username: DEMO_SELF_USERNAME,
            name: 'Rassemblement Avengers',
            camp: 'good',
            cardIds,
            averageCost: curve.averageCost,
            updatedAt: '2026-11-28T13:30:00.000Z',
        },
    ];
}

export function loadDemoArenaDecks(): ArenaDeck[] {
    if (typeof window === 'undefined') return createDefaultDemo12Decks();
    try {
        const raw = window.localStorage.getItem(DEMO_HS_DECKS_KEY);
        if (!raw) {
            const defaults = createDefaultDemo12Decks();
            window.localStorage.setItem(
                DEMO_HS_DECKS_KEY,
                JSON.stringify(defaults)
            );
            return defaults;
        }
        const parsed = JSON.parse(raw) as ArenaDeck[];
        if (!Array.isArray(parsed) || parsed.length === 0) {
            return createDefaultDemo12Decks();
        }
        return parsed;
    } catch {
        return createDefaultDemo12Decks();
    }
}

export function saveDemoArenaDecks(decks: ArenaDeck[]): void {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(DEMO_HS_DECKS_KEY, JSON.stringify(decks));
    } catch {
        // Ignore storage quota errors
    }
}
