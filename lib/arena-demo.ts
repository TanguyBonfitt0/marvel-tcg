import { MARVEL_CARD_BY_ID } from '@/lib/marvel-catalog';
import { canUseOptionalLocalStorage } from '@/lib/rgpd';
import { countSquadStats } from '@/services/conquest-engine';
import { DEMO_SELF_ID, DEMO_SELF_USERNAME } from '@/lib/trade-helpers';
import { ArenaDeck, ConquestMatchState, MarvelCard } from '@/types/tcg';

const DEMO_CONQUEST_SQUADS_KEY = 'marvel_tcg_conquest_squads_v3';
const DEMO_CONQUEST_ROOMS_KEY = 'marvel_tcg_conquest_rooms_v3';

export interface DemoOwnedCardEntry {
    cardId: number;
    quantity: number;
}

/**
 * Inventaire de démonstration hors-ligne aligné sur les 390 cartes officielles (IDs 1..390).
 */
export const DEMO_CONQUEST_OWNED_INVENTORY: DemoOwnedCardEntry[] = [
    // Héros (Good : Avengers, 4 Fantastiques, X-Men, Gardiens)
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
    // Vilains (Bad : Sinister Six, Symbiotes, Cabal)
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
    // Mercenaires Anti-Héros (Neutral — recrutables 0 à 2 par les deux camps)
    { cardId: 95, quantity: 2 }, // Copycat (#95)
    { cardId: 345, quantity: 2 }, // Toad (#345)
    { cardId: 286, quantity: 2 }, // Sandman (#286)
    { cardId: 277, quantity: 1 }, // Red Hulk (#277)
    { cardId: 108, quantity: 2 }, // Deadpool (#108)
    { cardId: 17, quantity: 1 }, // Anti-Venom (#17)
    { cardId: 294, quantity: 1 }, // Sentry (#294)
    { cardId: 390, quantity: 1 }, // US Agent (#390)
];

function createDefaultDemoSquads(): ArenaDeck[] {
    // Escouade 1 : Camp Héros (5 Good Avengers + 1 Mercenaire Neutral Deadpool — 2 cartes 85+ OVR max)
    const heroesIds = [165, 50, 78, 108, 185, 335];
    const heroesCards = heroesIds
        .map((id) => MARVEL_CARD_BY_ID.get(id))
        .filter((c): c is MarvelCard => Boolean(c));

    // Escouade 2 : Camp Vilains (5 Bad Sinister/Symbiotes + 1 Mercenaire Neutral Sandman)
    const villainsIds = [365, 123, 116, 286, 355, 114];
    const villainsCards = villainsIds
        .map((id) => MARVEL_CARD_BY_ID.get(id))
        .filter((c): c is MarvelCard => Boolean(c));

    return [
        {
            id: 'demo-squad-avengers-6',
            userId: DEMO_SELF_ID,
            username: DEMO_SELF_USERNAME,
            name: 'Escouade Avengers',
            camp: 'good',
            cardIds: heroesIds,
            averageOvr: countSquadStats(heroesCards).averageOvr,
            updatedAt: '2026-11-29T01:10:00.000Z',
        },
        {
            id: 'demo-squad-sinister-6',
            userId: DEMO_SELF_ID,
            username: DEMO_SELF_USERNAME,
            name: 'Cabal Sinister',
            camp: 'bad',
            cardIds: villainsIds,
            averageOvr: countSquadStats(villainsCards).averageOvr,
            updatedAt: '2026-11-29T01:05:00.000Z',
        },
    ];
}

let memoryDemoDecks: ArenaDeck[] | null = null;
const memoryDemoRooms: Record<string, ConquestMatchState> = {};

export function loadDemoArenaDecks(): ArenaDeck[] {
    if (typeof window === 'undefined') return createDefaultDemoSquads();
    if (!canUseOptionalLocalStorage()) {
        if (!memoryDemoDecks) memoryDemoDecks = createDefaultDemoSquads();
        return memoryDemoDecks;
    }
    try {
        const raw = window.localStorage.getItem(DEMO_CONQUEST_SQUADS_KEY);
        if (!raw) {
            const defaults = memoryDemoDecks ?? createDefaultDemoSquads();
            window.localStorage.setItem(
                DEMO_CONQUEST_SQUADS_KEY,
                JSON.stringify(defaults)
            );
            memoryDemoDecks = defaults;
            return defaults;
        }
        const parsed = JSON.parse(raw) as ArenaDeck[];
        if (!Array.isArray(parsed) || parsed.length === 0) {
            return createDefaultDemoSquads();
        }
        return parsed;
    } catch {
        return memoryDemoDecks ?? createDefaultDemoSquads();
    }
}

export function saveDemoArenaDecks(decks: ArenaDeck[]): void {
    memoryDemoDecks = decks;
    if (typeof window === 'undefined' || !canUseOptionalLocalStorage()) return;
    try {
        window.localStorage.setItem(
            DEMO_CONQUEST_SQUADS_KEY,
            JSON.stringify(decks)
        );
    } catch {
        // Ignore storage quota errors
    }
}

export function loadDemoConquestRoom(
    roomCode: string
): ConquestMatchState | null {
    const key = roomCode.toUpperCase();
    if (typeof window === 'undefined') return memoryDemoRooms[key] ?? null;
    if (!canUseOptionalLocalStorage()) {
        return memoryDemoRooms[key] ?? null;
    }
    try {
        const raw = window.localStorage.getItem(DEMO_CONQUEST_ROOMS_KEY);
        if (!raw) return memoryDemoRooms[key] ?? null;
        const map = JSON.parse(raw) as Record<string, ConquestMatchState>;
        return map[key] ?? memoryDemoRooms[key] ?? null;
    } catch {
        return memoryDemoRooms[key] ?? null;
    }
}

export function saveDemoConquestRoom(match: ConquestMatchState): void {
    const key = match.roomCode.toUpperCase();
    memoryDemoRooms[key] = match;
    if (typeof window === 'undefined' || !canUseOptionalLocalStorage()) return;
    try {
        const raw = window.localStorage.getItem(DEMO_CONQUEST_ROOMS_KEY);
        const map: Record<string, ConquestMatchState> = raw
            ? (JSON.parse(raw) as Record<string, ConquestMatchState>)
            : {};
        map[key] = match;
        window.localStorage.setItem(
            DEMO_CONQUEST_ROOMS_KEY,
            JSON.stringify(map)
        );
    } catch {
        // Ignore storage errors
    }
}
