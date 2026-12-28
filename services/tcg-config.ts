import { normalizeCardType, normalizeMarvelCard } from '@/lib/marvel-catalog';
import { CardRarity, CardType, MarvelCard, PackType } from '@/types/tcg';

export type PackCategory = 'classic' | 'special';

export interface PackDefinition {
    id: PackType;
    category: PackCategory;
    /** Type de cartes strictement autorisé au tirage pour ce booster */
    targetCardType: CardType;
    name: string;
    description: string;
    cost: number;
    cardCount: number;
    cooldownMinutes?: number;
    maxStack?: number;
    weights: Record<CardRarity, number>;
}

export interface PackVisualTheme {
    editionTag: string;
    shortTitle: string;
    seriesLabel: string;
    lotCode: string;
    barcode: string;
    artworkUrl: string;
    guaranteeBadge: string;
    crimpGradient: string;
    foilOverlay: string;
    pedestalGlow: string;
    sealBg: string;
    sealText: string;
    ctaGradient: string;
    ctaText: string;
    accentHex: string;
    secondaryHex: string;
}

export const CLASSIC_PACK_IDS: PackType[] = ['free'];
export const SPECIAL_PACK_IDS: PackType[] = [
    'standard',
    'elite',
    'buildings',
    'cosmic',
];

/** Active temporairement le mode teaser « Bientôt disponible » sur le Booster Lieux & Bâtiments */
export const BUILDINGS_PACK_COMING_SOON = true;

export const PACK_DEFINITIONS: Record<PackType, PackDefinition> = {
    free: {
        id: 'free',
        category: 'classic',
        targetCardType: 'character',
        name: 'Booster Quotidien S.H.I.E.L.D.',
        description:
            '5 personnages offerts • +1 booster toutes les 10 min, cumulable jusqu’à 10.',
        cost: 0,
        cardCount: 5,
        cooldownMinutes: 10,
        maxStack: 10,
        weights: {
            common: 69.495,
            rare: 25,
            epic: 5,
            legendary: 0.5,
            mythic: 0.005,
        },
    },
    standard: {
        id: 'standard',
        category: 'special',
        targetCardType: 'character',
        name: 'Booster Marvel Origins',
        description:
            '5 personnages Marvel Comics avec des taux équilibrés sur toutes les raretés.',
        cost: 250,
        cardCount: 5,
        weights: {
            common: 57,
            rare: 25,
            epic: 15,
            legendary: 2.5,
            mythic: 0.5,
        },
    },
    elite: {
        id: 'elite',
        category: 'special',
        targetCardType: 'character',
        name: 'Booster Élite Avengers',
        description:
            '5 personnages édition Or Asgardien avec taux Épique, Légendaire et Mythique augmentés.',
        cost: 500,
        cardCount: 5,
        weights: {
            common: 24,
            rare: 35,
            epic: 35,
            legendary: 5,
            mythic: 1,
        },
    },
    cosmic: {
        id: 'cosmic',
        category: 'special',
        targetCardType: 'character',
        name: 'Booster Cosmique Infinity',
        description:
            'Édition Prestige Multivers : 0 % Commune, 32 % Rare, 50 % Épique, 15 % Légendaire et 3 % Mythique.',
        cost: 1500,
        cardCount: 5,
        weights: {
            common: 0,
            rare: 32,
            epic: 50,
            legendary: 15,
            mythic: 3,
        },
    },
    buildings: {
        id: 'buildings',
        category: 'special',
        targetCardType: 'building',
        name: 'Booster Lieux & Bâtiments',
        description:
            '100 % lieux et bâtiments emblématiques Marvel (Avengers Tower, Baxter Building, Sanctum Sanctorum…).',
        cost: 750,
        cardCount: 5,
        weights: {
            common: 40,
            rare: 32,
            epic: 20,
            legendary: 7,
            mythic: 1,
        },
    },
};

export const PACK_VISUALS: Record<PackType, PackVisualTheme> = {
    free: {
        editionTag: 'RAVITAILLEMENT QUOTIDIEN',
        shortTitle: 'S.H.I.E.L.D. OPS',
        seriesLabel: 'RECHARGE 10 MIN • STACK ×10',
        lotCode: 'SHD-10M-STK10',
        barcode: '7 59606 00104 9',
        artworkUrl: '/boosters/shield-pack-v2.webp',
        guaranteeBadge: 'CUMULABLE ×10',
        crimpGradient:
            'linear-gradient(90deg, #0f172a 0%, #38bdf8 24%, #e0f2fe 50%, #0284c7 78%, #0c4a6e 100%)',
        foilOverlay:
            'linear-gradient(135deg, rgba(56, 189, 248, 0.24) 0%, rgba(226, 232, 240, 0.1) 45%, rgba(7, 15, 28, 0.45) 100%)',
        pedestalGlow:
            'radial-gradient(ellipse at center, rgba(56, 189, 248, 0.36), transparent 70%)',
        sealBg: 'linear-gradient(135deg, #0284c7 0%, #0c4a6e 100%)',
        sealText: 'text-sky-100',
        ctaGradient:
            'border-2 border-black bg-gradient-to-r from-sky-500 via-cyan-400 to-sky-400 hover:brightness-110 shadow-[3px_3px_0_#000]',
        ctaText: 'text-zinc-950',
        accentHex: '#38bdf8',
        secondaryHex: '#0284c7',
    },
    standard: {
        editionTag: 'SÉRIE MARVEL ORIGINS',
        shortTitle: 'MARVEL ORIGINS',
        seriesLabel: 'TRUE BELIEVERS • SÉRIE 01',
        lotCode: 'MVL-STD-1961',
        barcode: '7 59606 01961 8',
        artworkUrl: '/boosters/standard-pack-v2.webp',
        guaranteeBadge: 'ÉDITION #1',
        crimpGradient:
            'linear-gradient(90deg, #450a0a 0%, #ec1d24 24%, #fecaca 50%, #b91c1c 76%, #450a0a 100%)',
        foilOverlay:
            'linear-gradient(135deg, rgba(236, 29, 36, 0.28) 0%, rgba(254, 240, 138, 0.14) 50%, rgba(15, 10, 16, 0.45) 100%)',
        pedestalGlow:
            'radial-gradient(ellipse at center, rgba(236, 29, 36, 0.42), transparent 70%)',
        sealBg: 'linear-gradient(135deg, #ec1d24 0%, #7f1d1d 100%)',
        sealText: 'text-white',
        ctaGradient:
            'border-2 border-black bg-gradient-to-r from-[#b91c1c] via-[#ec1d24] to-[#ef4444] hover:brightness-110 shadow-[3px_3px_0_#000]',
        ctaText: 'text-white',
        accentHex: '#ec1d24',
        secondaryHex: '#facc15',
    },
    elite: {
        editionTag: 'COLLECTOR OMEGA',
        shortTitle: 'AVENGERS ÉLITE',
        seriesLabel: 'ÉDITION OR ASGARDIEN • SÉRIE 01',
        lotCode: 'AVG-ELT-0616',
        barcode: '7 59606 00616 7',
        artworkUrl: '/boosters/elite-pack-v2.webp',
        guaranteeBadge: 'TAUX BOOSTÉS ×3',
        crimpGradient:
            'linear-gradient(90deg, #451a03 0%, #f59e0b 24%, #fef9c3 50%, #d97706 78%, #451a03 100%)',
        foilOverlay:
            'linear-gradient(135deg, rgba(251, 191, 36, 0.3) 0%, rgba(236, 29, 36, 0.16) 52%, rgba(15, 12, 6, 0.48) 100%)',
        pedestalGlow:
            'radial-gradient(ellipse at center, rgba(251, 191, 36, 0.44), transparent 70%)',
        sealBg: 'linear-gradient(135deg, #facc15 0%, #b45309 100%)',
        sealText: 'text-zinc-950',
        ctaGradient:
            'border-2 border-black bg-gradient-to-r from-amber-400 via-[#facc15] to-amber-300 hover:brightness-105 shadow-[3px_3px_0_#000]',
        ctaText: 'text-zinc-950',
        accentHex: '#fbbf24',
        secondaryHex: '#ec1d24',
    },
    cosmic: {
        editionTag: 'ÉDITION PRESTIGE MULTIVERS',
        shortTitle: 'COSMIC INFINITY',
        seriesLabel: '0% COMMUNE • 15% LÉGENDAIRE',
        lotCode: 'CSM-INF-0616',
        barcode: '7 59606 09999 4',
        artworkUrl: '/boosters/cosmic-pack-v2.webp',
        guaranteeBadge: '15% LÉGENDAIRE',
        crimpGradient:
            'linear-gradient(90deg, #172554 0%, #facc15 26%, #fef08a 50%, #ec1d24 76%, #0f172a 100%)',
        foilOverlay:
            'linear-gradient(135deg, rgba(250, 204, 21, 0.25) 0%, rgba(56, 189, 248, 0.2) 50%, rgba(236, 29, 36, 0.25) 100%)',
        pedestalGlow:
            'radial-gradient(ellipse at center, rgba(250, 204, 21, 0.45), transparent 70%)',
        sealBg: 'linear-gradient(135deg, #ec1d24 0%, #f59e0b 100%)',
        sealText: 'text-white',
        ctaGradient:
            'border-2 border-black bg-gradient-to-r from-[#ec1d24] via-amber-400 to-[#facc15] hover:brightness-105 shadow-[3px_3px_0_#000]',
        ctaText: 'text-zinc-950',
        accentHex: '#facc15',
        secondaryHex: '#38bdf8',
    },
    buildings: {
        editionTag: 'SPÉCIAL BÂTIMENTS',
        shortTitle: 'ARCHITECTES',
        seriesLabel: 'LIEUX & QG MARVEL • 100% BÂTIMENTS',
        lotCode: 'ARC-BLD-0616',
        barcode: '7 59606 00750 8',
        artworkUrl: '/boosters/buildings-pack-v2.webp',
        guaranteeBadge: 'SPÉCIAL BÂTIMENTS',
        crimpGradient:
            'linear-gradient(90deg, #0f172a 0%, #64748b 22%, #e2e8f0 48%, #f59e0b 76%, #1e293b 100%)',
        foilOverlay:
            'linear-gradient(135deg, rgba(56, 189, 248, 0.22) 0%, rgba(226, 232, 240, 0.14) 48%, rgba(245, 158, 11, 0.25) 100%)',
        pedestalGlow:
            'radial-gradient(ellipse at center, rgba(56, 189, 248, 0.34), rgba(245, 158, 11, 0.2) 45%, transparent 72%)',
        sealBg: 'linear-gradient(135deg, #f59e0b 0%, #334155 100%)',
        sealText: 'text-white',
        ctaGradient:
            'border-2 border-black bg-gradient-to-r from-slate-200 via-amber-300 to-sky-300 hover:brightness-105 shadow-[3px_3px_0_#000]',
        ctaText: 'text-zinc-950',
        accentHex: '#38bdf8',
        secondaryHex: '#f59e0b',
    },
};

export const RECYCLE_VALUES: Record<CardRarity, number> = {
    common: 5,
    rare: 10,
    epic: 40,
    legendary: 100,
    mythic: 200,
};

export const RARITY_METADATA: Record<
    CardRarity,
    {
        label: string;
        rank: number;
        colorText: string;
        dotColor: string;
        barColor: string;
    }
> = {
    common: {
        label: 'Commune',
        rank: 1,
        colorText: 'text-slate-300',
        dotColor: 'bg-slate-400',
        barColor: 'bg-slate-400',
    },
    rare: {
        label: 'Rare',
        rank: 2,
        colorText: 'text-sky-400',
        dotColor: 'bg-sky-400',
        barColor: 'bg-sky-400',
    },
    epic: {
        label: 'Épique',
        rank: 3,
        colorText: 'text-purple-300',
        dotColor: 'bg-purple-500',
        barColor: 'bg-gradient-to-r from-purple-600 to-violet-400',
    },
    legendary: {
        label: 'Légendaire',
        rank: 4,
        colorText: 'text-amber-400',
        dotColor: 'bg-amber-400',
        barColor: 'bg-amber-400',
    },
    mythic: {
        label: 'Mythique',
        rank: 5,
        colorText: 'text-red-400',
        dotColor: 'bg-[#ec1d24]',
        barColor: 'bg-gradient-to-r from-[#ec1d24] to-amber-400',
    },
};

/**
 * Pool de démonstration fidèle au catalogue Marvel (utilisé uniquement pour l'aperçu hors-ligne / visiteur non connecté)
 */
export const DEMO_SHOWCASE_CARDS: MarvelCard[] = [
    {
        id: 346,
        name: 'Iron Man',
        full_name: 'Tony Stark',
        image_url: 'https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/images/lg/346-iron-man.jpg',
        alignment: 'good',
        intelligence: 100,
        strength: 85,
        speed: 58,
        durability: 85,
        power: 100,
        combat: 64,
        rarity: 'legendary',
    },
    {
        id: 620,
        name: 'Spider-Man',
        full_name: 'Peter Parker',
        image_url: 'https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/images/lg/620-spider-man.jpg',
        alignment: 'good',
        intelligence: 90,
        strength: 55,
        speed: 67,
        durability: 75,
        power: 74,
        combat: 85,
        rarity: 'epic',
    },
    {
        id: 659,
        name: 'Thor',
        full_name: 'Thor Odinson',
        image_url: 'https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/images/lg/659-thor.jpg',
        alignment: 'good',
        intelligence: 69,
        strength: 100,
        speed: 83,
        durability: 100,
        power: 100,
        combat: 100,
        rarity: 'mythic',
    },
    {
        id: 655,
        name: 'Thanos',
        full_name: 'Thanos de Titan',
        image_url: 'https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/images/lg/655-thanos.jpg',
        alignment: 'bad',
        intelligence: 100,
        strength: 100,
        speed: 33,
        durability: 100,
        power: 100,
        combat: 80,
        rarity: 'legendary',
    },
    {
        id: 717,
        name: 'Wolverine',
        full_name: 'Logan',
        image_url: 'https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/images/lg/717-wolverine.jpg',
        alignment: 'good',
        intelligence: 63,
        strength: 32,
        speed: 50,
        durability: 100,
        power: 89,
        combat: 100,
        rarity: 'epic',
    },
    {
        id: 222,
        name: 'Doctor Doom',
        full_name: 'Victor von Doom',
        image_url: 'https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/images/lg/222-doctor-doom.jpg',
        alignment: 'bad',
        intelligence: 100,
        strength: 32,
        speed: 20,
        durability: 100,
        power: 100,
        combat: 84,
        rarity: 'epic',
    },
    {
        id: 106,
        name: 'Black Panther',
        full_name: "T'Challa",
        image_url: 'https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/images/lg/106-black-panther.jpg',
        alignment: 'good',
        intelligence: 88,
        strength: 16,
        speed: 30,
        durability: 60,
        power: 41,
        combat: 100,
        rarity: 'rare',
    },
    {
        id: 149,
        name: 'Captain America',
        full_name: 'Steve Rogers',
        image_url: 'https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/images/lg/149-captain-america.jpg',
        alignment: 'good',
        intelligence: 69,
        strength: 19,
        speed: 38,
        durability: 55,
        power: 60,
        combat: 100,
        rarity: 'rare',
    },
    {
        id: 213,
        name: 'Deadpool',
        full_name: 'Wade Wilson',
        image_url: 'https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/images/lg/213-deadpool.jpg',
        alignment: 'neutral',
        intelligence: 69,
        strength: 32,
        speed: 50,
        durability: 100,
        power: 100,
        combat: 100,
        rarity: 'epic',
    },
    {
        id: 107,
        name: 'Black Widow',
        full_name: 'Natasha Romanoff',
        image_url: 'https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/images/lg/107-black-widow.jpg',
        alignment: 'good',
        intelligence: 75,
        strength: 13,
        speed: 33,
        durability: 30,
        power: 36,
        combat: 100,
        rarity: 'common',
    },
    {
        id: 313,
        name: 'Hawkeye',
        full_name: 'Clint Barton',
        image_url: 'https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/images/lg/313-hawkeye.jpg',
        alignment: 'good',
        intelligence: 56,
        strength: 12,
        speed: 21,
        durability: 10,
        power: 29,
        combat: 80,
        rarity: 'common',
    },
    {
        id: 601,
        name: 'Silver Surfer',
        full_name: 'Norrin Radd',
        image_url: 'https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/images/lg/601-silver-surfer.jpg',
        alignment: 'good',
        intelligence: 56,
        strength: 100,
        speed: 100,
        durability: 90,
        power: 100,
        combat: 32,
        rarity: 'legendary',
    },
];

/**
 * Génère un flottant cryptographiquement sûr dans [0, 1[ (Web Crypto CSPRNG, Node & navigateur).
 */
function secureRandomFloat(): number {
    if (
        typeof globalThis !== 'undefined' &&
        globalThis.crypto &&
        typeof globalThis.crypto.getRandomValues === 'function'
    ) {
        const buf = new Uint32Array(2);
        globalThis.crypto.getRandomValues(buf);
        // 53 bits d'entropie (précision IEEE 754 complète)
        const hi = buf[0] >>> 5; // 27 bits
        const lo = buf[1] >>> 6; // 26 bits
        return (hi * 67108864 + lo) / 9007199254740992;
    }
    return Math.random();
}

/**
 * Génère un entier uniforme sans biais modulo dans [0, maxExclusive[ via CSPRNG.
 */
function secureRandomInt(maxExclusive: number): number {
    if (maxExclusive <= 1) return 0;
    if (
        typeof globalThis !== 'undefined' &&
        globalThis.crypto &&
        typeof globalThis.crypto.getRandomValues === 'function'
    ) {
        const maxUint32 = 0x100000000;
        const limit = maxUint32 - (maxUint32 % maxExclusive);
        const buf = new Uint32Array(1);
        let value = 0;
        do {
            globalThis.crypto.getRandomValues(buf);
            value = buf[0];
        } while (value >= limit);
        return value % maxExclusive;
    }
    return Math.floor(Math.random() * maxExclusive);
}

export function rollRarity(weights: Record<CardRarity, number>): CardRarity {
    const entries = Object.entries(weights) as [CardRarity, number][];
    const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
    let random = secureRandomFloat() * total;

    for (const [rarity, weight] of entries) {
        if (random < weight) return rarity;
        random -= weight;
    }
    return 'common';
}

/**
 * Filtre strictement le pool de cartes selon `pack.targetCardType` :
 * - Les boosters classiques / Origins / Élite / Cosmique ne tirent QUE `card_type = 'character'`.
 * - Le booster Bâtiments ne tire QUE `card_type = 'building'`.
 */
export function getEligibleCardsForPack(
    allCards: MarvelCard[],
    pack: PackDefinition
): MarvelCard[] {
    return allCards
        .map((c) => normalizeMarvelCard(c))
        .filter((c) => normalizeCardType(c.card_type) === pack.targetCardType);
}

export function drawCardsFromPool(
    allCards: MarvelCard[],
    pack: PackDefinition,
    packCount: number = 1
): MarvelCard[] {
    const safePackCount = Math.max(1, Math.floor(packCount));
    const eligibleCards = getEligibleCardsForPack(allCards, pack);

    if (eligibleCards.length === 0) {
        return [];
    }

    const byRarity: Record<CardRarity, MarvelCard[]> = {
        common: [],
        rare: [],
        epic: [],
        legendary: [],
        mythic: [],
    };

    for (const card of eligibleCards) {
        byRarity[card.rarity]?.push(card);
    }

    const drawn: MarvelCard[] = [];

    for (let p = 0; p < safePackCount; p++) {
        for (let slot = 0; slot < pack.cardCount; slot++) {
            const targetRarity = rollRarity(pack.weights);

            // Sécurité si jamais un pool de rareté est vide (reste strictement dans le même card_type)
            let pool = byRarity[targetRarity];
            if (!pool || pool.length === 0) {
                pool = eligibleCards;
            }

            const chosen = pool[secureRandomInt(pool.length)];
            drawn.push(chosen);
        }
    }

    return drawn;
}

export interface FreePackStackState {
    available: number;
    maxStack: number;
    isFull: boolean;
    /** Millisecondes restantes avant le prochain +1 booster (0 si plein à 10/10) */
    nextChargeRemainingMs: number;
    /** Progression [0..1] de la recharge actuelle */
    currentChargeProgress: number;
    /** Ancre temporelle normalisée (ms) correspondant à un stock à 0 */
    effectiveAnchorMs: number;
    /** Durée d'une recharge unitaire en ms */
    rechargeMs: number;
}

/**
 * Calcule le nombre exact de boosters S.H.I.E.L.D. cumulés (0 à 10) et le temps restant
 * avant le prochain +1 à partir du seul horodatage `last_free_pack`, sans migration SQL requise.
 */
export function getFreePackStackState(
    lastFreePackIso: string | null | undefined,
    nowMs: number = Date.now()
): FreePackStackState {
    const def = PACK_DEFINITIONS.free;
    const maxStack = def.maxStack ?? 10;
    const rechargeMs = (def.cooldownMinutes ?? 10) * 60 * 1000;
    const fullWindowMs = maxStack * rechargeMs;
    const minAnchorMs = nowMs - fullWindowMs;

    let effectiveAnchorMs = minAnchorMs;
    if (lastFreePackIso) {
        const parsed = new Date(lastFreePackIso).getTime();
        if (!Number.isNaN(parsed)) {
            effectiveAnchorMs = Math.min(nowMs, Math.max(minAnchorMs, parsed));
        }
    }

    const elapsedMs = Math.max(0, nowMs - effectiveAnchorMs);
    const available = Math.min(maxStack, Math.floor(elapsedMs / rechargeMs));
    const isFull = available >= maxStack;

    if (isFull) {
        return {
            available: maxStack,
            maxStack,
            isFull: true,
            nextChargeRemainingMs: 0,
            currentChargeProgress: 1,
            effectiveAnchorMs: minAnchorMs,
            rechargeMs,
        };
    }

    const msIntoCurrent = elapsedMs % rechargeMs;
    const nextChargeRemainingMs = Math.max(0, rechargeMs - msIntoCurrent);
    const currentChargeProgress = Math.min(
        1,
        Math.max(0, msIntoCurrent / rechargeMs)
    );

    return {
        available,
        maxStack,
        isFull: false,
        nextChargeRemainingMs,
        currentChargeProgress,
        effectiveAnchorMs,
        rechargeMs,
    };
}

/**
 * Consomme `count` booster(s) (1, 5 ou 10) dans la réserve gratuite tout en conservant
 * la progression exacte de recharge vers le suivant, et retourne le nouvel ISO `last_free_pack`.
 */
export function consumeFreePackCharge(
    lastFreePackIso: string | null | undefined,
    nowMs: number = Date.now(),
    count: number = 1
): { nextLastFreePackIso: string; stateAfter: FreePackStackState } | null {
    const safeCount = Math.max(1, Math.floor(count));
    const current = getFreePackStackState(lastFreePackIso, nowMs);
    if (current.available < safeCount) {
        return null;
    }

    const nextAnchorMs =
        current.effectiveAnchorMs + safeCount * current.rechargeMs;
    const nextLastFreePackIso = new Date(nextAnchorMs).toISOString();
    const stateAfter = getFreePackStackState(nextLastFreePackIso, nowMs);

    return {
        nextLastFreePackIso,
        stateAfter,
    };
}