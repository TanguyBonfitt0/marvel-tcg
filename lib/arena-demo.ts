import { MARVEL_CARD_BY_ID } from '@/lib/marvel-catalog';
import { computeDeckTotalOvr } from '@/services/battle-engine';
import { DEMO_SELF_ID, DEMO_SELF_USERNAME } from '@/lib/trade-helpers';
import { ArenaDeck, MarvelCard } from '@/types/tcg';

const DEMO_ARENA_DECKS_KEY = 'marvel_tcg_demo_arena_decks_v1';

/**
 * Collection de démonstration enrichie (Good, Bad et Neutral) utilisée uniquement
 * pour l'aperçu hors-ligne lorsque `.env.local` est absent, afin de pouvoir tester
 * immédiatement les 3 camps et les 7 Ententes dans `/arena/deck` et `/arena`.
 */
export const DEMO_ARENA_OWNED_CARD_IDS: number[] = [
    // Good (Avengers, 4 Fantastiques, X-Men, Gardiens)
    346, // Iron Man (OVR 82)
    149, // Captain America (OVR 57)
    659, // Thor (OVR 92)
    332, // Hulk (OVR 89)
    107, // Black Widow (OVR 48)
    313, // Hawkeye (OVR 35)
    30, // Ant-Man (OVR 39)
    708, // Wasp (OVR 44)
    456, // Mister Fantastic (OVR 49)
    344, // Invisible Woman (OVR 60)
    333, // Human Torch (OVR 56)
    658, // Thing (OVR 66)
    717, // Wolverine (OVR 72)
    196, // Cyclops (OVR 51)
    638, // Storm (OVR 54)
    274, // Gambit (OVR 44)
    630, // Star-Lord (OVR 45)
    275, // Gamora (OVR 73)
    234, // Drax (OVR 60)
    566, // Rocket Raccoon (OVR 33)
    303, // Groot (OVR 71)
    620, // Spider-Man (OVR 74)
    714, // Winter Soldier (OVR 55)
    108, // Black Widow II (OVR 29)
    // Bad (Sinister Six, Symbiotes, Thunderbolts)
    225, // Doctor Octopus (OVR 56)
    237, // Electro (OVR 53)
    479, // Mysterio (OVR 50)
    701, // Vulture (OVR 37)
    299, // Green Goblin (OVR 57)
    395, // Kraven the Hunter (OVR 47)
    687, // Venom (OVR 75)
    162, // Carnage (OVR 76)
    222, // Doctor Doom (OVR 73)
    379, // Kang (OVR 72)
    653, // Taskmaster (OVR 53)
    141, // Bullseye (OVR 41)
    // Neutral (Mercenaires & Cosmiques)
    213, // Deadpool (OVR 75)
    547, // Red Hulk (OVR 73)
    572, // Sandman (OVR 69)
    583, // Sentry (OVR 83)
    34, // Anti-Venom (OVR 78)
    670, // Toad (OVR 49)
    186, // Copycat (OVR 38)
];

function createDefaultDemoDecks(): ArenaDeck[] {
    // Deck par défaut Avengers Originaux : Iron Man (82) + Thor (92) + Captain America (57) + Black Widow (48) + Hawkeye (35) + Deadpool Neutral (75) = 389 OVR <= 450 !
    const cardIds = [346, 659, 149, 107, 313, 213];
    const cards = cardIds
        .map((id) => MARVEL_CARD_BY_ID.get(id))
        .filter((c): c is MarvelCard => Boolean(c));

    return [
        {
            id: 'demo-deck-avengers',
            userId: DEMO_SELF_ID,
            username: DEMO_SELF_USERNAME,
            name: 'Initiative Avengers',
            camp: 'good',
            cardIds,
            starterCardIds: [346, 659, 149],
            totalOvr: computeDeckTotalOvr(cards),
            updatedAt: '2026-11-28T12:00:00.000Z',
        },
    ];
}

export function loadDemoArenaDecks(): ArenaDeck[] {
    if (typeof window === 'undefined') return createDefaultDemoDecks();
    try {
        const raw = window.localStorage.getItem(DEMO_ARENA_DECKS_KEY);
        if (!raw) {
            const initial = createDefaultDemoDecks();
            window.localStorage.setItem(
                DEMO_ARENA_DECKS_KEY,
                JSON.stringify(initial)
            );
            return initial;
        }
        return JSON.parse(raw) as ArenaDeck[];
    } catch {
        return createDefaultDemoDecks();
    }
}

export function saveDemoArenaDecks(decks: ArenaDeck[]): void {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(
            DEMO_ARENA_DECKS_KEY,
            JSON.stringify(decks)
        );
    } catch {
        // Ignoré
    }
}
