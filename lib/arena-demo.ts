import { MARVEL_CARD_BY_ID } from '@/lib/marvel-catalog';
import { computeEnergyCurve } from '@/services/card-battle-stats';
import { DEMO_SELF_ID, DEMO_SELF_USERNAME } from '@/lib/trade-helpers';
import { ArenaDeck, MarvelCard } from '@/types/tcg';

const DEMO_HS_DECKS_KEY = 'marvel_tcg_hs_arena_decks_v1';

export interface DemoOwnedCardEntry {
    cardId: number;
    quantity: number;
}

/**
 * Inventaire de démonstration hors-ligne (avec exemplaires ×1 et ×2 pour tester
 * la règle « max 2 copies d'une carte possédée » ainsi que les 3 camps Good / Bad / Neutral).
 */
export const DEMO_HS_OWNED_INVENTORY: DemoOwnedCardEntry[] = [
    // Good (Avengers, 4 Fantastiques, X-Men, Gardiens)
    { cardId: 313, quantity: 2 }, // Hawkeye (2⚡)
    { cardId: 30, quantity: 2 }, // Ant-Man (3⚡)
    { cardId: 708, quantity: 2 }, // Wasp (3⚡)
    { cardId: 107, quantity: 2 }, // Black Widow (4⚡)
    { cardId: 149, quantity: 2 }, // Captain America (5⚡)
    { cardId: 346, quantity: 2 }, // Iron Man (8⚡)
    { cardId: 659, quantity: 1 }, // Thor (9⚡)
    { cardId: 332, quantity: 1 }, // Hulk (9⚡)
    { cardId: 456, quantity: 2 }, // Mister Fantastic (4⚡)
    { cardId: 333, quantity: 2 }, // Human Torch (5⚡)
    { cardId: 344, quantity: 1 }, // Invisible Woman (5⚡)
    { cardId: 658, quantity: 2 }, // Thing (6⚡)
    { cardId: 196, quantity: 2 }, // Cyclops (4⚡)
    { cardId: 638, quantity: 2 }, // Storm (5⚡)
    { cardId: 717, quantity: 2 }, // Wolverine (7⚡)
    { cardId: 620, quantity: 2 }, // Spider-Man (7⚡)
    { cardId: 630, quantity: 2 }, // Star-Lord (4⚡)
    { cardId: 566, quantity: 2 }, // Rocket Raccoon (2⚡)
    { cardId: 303, quantity: 1 }, // Groot (6⚡)
    // Bad (Sinister Six, Symbiotes, Thunderbolts)
    { cardId: 701, quantity: 2 }, // Vulture (3⚡)
    { cardId: 395, quantity: 2 }, // Kraven the Hunter (4⚡)
    { cardId: 479, quantity: 2 }, // Mysterio (4⚡)
    { cardId: 237, quantity: 2 }, // Electro (4⚡)
    { cardId: 225, quantity: 2 }, // Doctor Octopus (5⚡)
    { cardId: 299, quantity: 2 }, // Green Goblin (5⚡)
    { cardId: 687, quantity: 2 }, // Venom (7⚡)
    { cardId: 162, quantity: 1 }, // Carnage (7⚡)
    { cardId: 222, quantity: 1 }, // Doctor Doom (7⚡)
    { cardId: 141, quantity: 2 }, // Bullseye (3⚡)
    { cardId: 653, quantity: 2 }, // Taskmaster (4⚡)
    // Neutral (Mercenaires & Entités)
    { cardId: 111, quantity: 2 }, // Blackwulf (2⚡)
    { cardId: 186, quantity: 2 }, // Copycat (3⚡)
    { cardId: 670, quantity: 2 }, // Toad (4⚡)
    { cardId: 572, quantity: 2 }, // Sandman (6⚡)
    { cardId: 547, quantity: 1 }, // Red Hulk (7⚡)
    { cardId: 213, quantity: 2 }, // Deadpool (7⚡)
    { cardId: 34, quantity: 1 }, // Anti-Venom (7⚡)
    { cardId: 583, quantity: 1 }, // Sentry (8⚡)
];

function createDefaultDemo12Decks(): ArenaDeck[] {
    // 12 cartes : 10 Good (Avengers Originaux) + 2 Neutral (Deadpool x2)
    const cardIds = [
        313,
        313, // 2× Hawkeye (2⚡)
        30, // Ant-Man (3⚡)
        708,
        708, // 2× Wasp (3⚡)
        107,
        107, // 2× Black Widow (4⚡)
        149, // Captain America (5⚡)
        213,
        213, // 2× Deadpool Neutral (7⚡)
        346, // Iron Man (8⚡)
        659, // Thor (9⚡)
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
            const initial = createDefaultDemo12Decks();
            window.localStorage.setItem(
                DEMO_HS_DECKS_KEY,
                JSON.stringify(initial)
            );
            return initial;
        }
        const parsed = JSON.parse(raw) as ArenaDeck[];
        return parsed.filter(
            (d) => Array.isArray(d.cardIds) && d.cardIds.length === 12
        );
    } catch {
        return createDefaultDemo12Decks();
    }
}

export function saveDemoArenaDecks(decks: ArenaDeck[]): void {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(DEMO_HS_DECKS_KEY, JSON.stringify(decks));
    } catch {
        // Ignoré
    }
}
