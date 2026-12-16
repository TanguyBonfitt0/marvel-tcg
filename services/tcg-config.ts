import { normalizeMarvelCard } from '@/lib/marvel-catalog';
import { CardRarity, MarvelCard, PackType } from '@/types/tcg';

export interface PackDefinition {
    id: PackType;
    name: string;
    description: string;
    cost: number;
    cardCount: number;
    cooldownMinutes?: number;
    maxStack?: number;
    weights: Record<CardRarity, number>;
    /** Si défini, remplace `weights` exclusivement pour la dernière carte (slot #5) de chaque booster */
    lastSlotWeights?: Record<CardRarity, number>;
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
}

export const PACK_DEFINITIONS: Record<PackType, PackDefinition> = {
    free: {
        id: 'free',
        name: 'Booster Quotidien S.H.I.E.L.D.',
        description:
            '5 cartes tactiques gratuites • +1 booster toutes les 10 min, cumulable jusqu’à 10.',
        cost: 0,
        cardCount: 5,
        cooldownMinutes: 10, // +1 toutes les 10 minutes
        maxStack: 10, // Cumulable jusqu'à 10 boosters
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
        name: 'Booster Marvel Origins',
        description: '5 cartes officielles Marvel Comics avec chances équilibrées de tirage.',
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
        name: 'Booster Élite Doomsday',
        description:
            '5 cartes collector édition spéciale 16 décembre en foil Latvérien avec taux Épique, Légendaire et Mythique survoltés.',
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
    incursion: {
        id: 'incursion',
        name: 'Booster Incursion Doomsday',
        description:
            'Édition Spéciale 16 Décembre (1er offert puis 1 500 CR) • 4 cartes Commune/Rare/Épique + 5e carte Légendaire (95 %) ou Mythique (5 %) garantie !',
        cost: 1500,
        cardCount: 5,
        weights: {
            common: 25,
            rare: 40,
            epic: 35,
            legendary: 0,
            mythic: 0,
        },
        lastSlotWeights: {
            common: 0,
            rare: 0,
            epic: 0,
            legendary: 95,
            mythic: 5,
        },
    },
};

export const PACK_VISUALS: Record<PackType, PackVisualTheme> = {
    free: {
        editionTag: 'RAVITAILLEMENT TACTIQUE',
        shortTitle: 'S.H.I.E.L.D. OPS',
        seriesLabel: 'RECHARGE 10 MIN • STACK ×10',
        lotCode: 'SHD-10M-STK10',
        barcode: '7 59606 00104 9',
        artworkUrl: '/boosters/shield-pack.jpg',
        guaranteeBadge: 'CUMULABLE ×10',
        crimpGradient:
            'linear-gradient(90deg, #1e293b 0%, #64748b 22%, #cbd5e1 48%, #475569 78%, #0f172a 100%)',
        foilOverlay:
            'linear-gradient(135deg, rgba(20, 184, 166, 0.28) 0%, rgba(226, 232, 240, 0.12) 45%, rgba(6, 24, 18, 0.48) 100%)',
        pedestalGlow:
            'radial-gradient(ellipse at center, rgba(45, 212, 191, 0.32), transparent 70%)',
        sealBg: 'linear-gradient(135deg, #0d9488 0%, #042f2e 100%)',
        sealText: 'text-teal-100',
        ctaGradient:
            'bg-gradient-to-r from-teal-500 via-emerald-500 to-teal-400 hover:from-teal-400 hover:to-emerald-400',
        ctaText: 'text-zinc-950',
        accentHex: '#2dd4bf',
    },
    standard: {
        editionTag: 'ÉDITION COMICS OFFICIELLE',
        shortTitle: 'MARVEL ORIGINS',
        seriesLabel: 'TRUE BELIEVERS • DOOMSDAY',
        lotCode: 'MVL-DOOM-1961',
        barcode: '7 59606 01961 8',
        artworkUrl: '/boosters/standard-pack.jpg',
        guaranteeBadge: 'ÉDITION FOIL',
        crimpGradient:
            'linear-gradient(90deg, #052e16 0%, #16a34a 24%, #bbf7d0 50%, #15803d 76%, #022c22 100%)',
        foilOverlay:
            'linear-gradient(135deg, rgba(34, 197, 94, 0.32) 0%, rgba(203, 213, 225, 0.14) 50%, rgba(6, 18, 11, 0.48) 100%)',
        pedestalGlow:
            'radial-gradient(ellipse at center, rgba(34, 197, 94, 0.4), transparent 70%)',
        sealBg: 'linear-gradient(135deg, #16a34a 0%, #052e16 100%)',
        sealText: 'text-white',
        ctaGradient:
            'bg-gradient-to-r from-[#15803d] via-[#16a34a] to-[#22c55e] hover:from-[#16a34a] hover:to-[#4ade80]',
        ctaText: 'text-white',
        accentHex: '#22c55e',
    },
    elite: {
        editionTag: 'ÉDITION SPÉCIALE 16 DÉC.',
        shortTitle: 'AVENGERS DOOMSDAY',
        seriesLabel: 'LATVÉRIE • OMEGA FOIL',
        lotCode: 'DOOM-16DEC-26',
        barcode: '7 59606 16122 6',
        artworkUrl: '/boosters/doomsday-elite-pack.jpg',
        guaranteeBadge: 'TAUX BOOSTÉS ×3',
        crimpGradient:
            'linear-gradient(90deg, #1e293b 0%, #84cc16 24%, #ecfccb 50%, #22c55e 78%, #052e16 100%)',
        foilOverlay:
            'linear-gradient(135deg, rgba(163, 230, 53, 0.34) 0%, rgba(34, 197, 94, 0.24) 52%, rgba(5, 16, 10, 0.5) 100%)',
        pedestalGlow:
            'radial-gradient(ellipse at center, rgba(163, 230, 53, 0.44), transparent 70%)',
        sealBg: 'linear-gradient(135deg, #a3e635 0%, #15803d 100%)',
        sealText: 'text-zinc-950',
        ctaGradient:
            'bg-gradient-to-r from-[#4ade80] via-[#a3e635] to-[#22c55e] hover:brightness-110',
        ctaText: 'text-zinc-950',
        accentHex: '#a3e635',
    },
    incursion: {
        editionTag: '★ FAILLE 16 DÉC. • INCURSION ★',
        shortTitle: 'INCURSION DOOM',
        seriesLabel: '1er OFFERT • LÉG./MYTH. GARANTIE',
        lotCode: 'INC-616-838-16D',
        barcode: '7 59606 61683 8',
        artworkUrl: '/boosters/doomsday-incursion-comic-v2.jpg',
        guaranteeBadge: '5e CARTE : LÉG. 95% / MYTH. 5%',
        crimpGradient:
            'linear-gradient(90deg, #022c22 0%, #22c55e 18%, #bef264 42%, #fde047 56%, #4ade80 78%, #052e16 100%)',
        foilOverlay:
            'linear-gradient(135deg, rgba(190, 242, 100, 0.38) 0%, rgba(34, 197, 94, 0.3) 45%, rgba(250, 204, 21, 0.22) 72%, rgba(4, 12, 7, 0.52) 100%)',
        pedestalGlow:
            'radial-gradient(ellipse at center, rgba(163, 230, 53, 0.58), rgba(34, 197, 94, 0.22) 45%, transparent 72%)',
        sealBg: 'linear-gradient(135deg, #bef264 0%, #22c55e 52%, #052e16 100%)',
        sealText: 'text-zinc-950',
        ctaGradient:
            'bg-gradient-to-r from-[#a3e635] via-[#4ade80] to-[#facc15] hover:brightness-110',
        ctaText: 'text-zinc-950',
        accentHex: '#bef264',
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

export function drawCardsFromPool(
    allCards: MarvelCard[],
    pack: PackDefinition,
    packCount: number = 1
): MarvelCard[] {
    const safePackCount = Math.max(1, Math.floor(packCount));
    const normalizedAll = allCards.map((c) => normalizeMarvelCard(c));

    const byRarity: Record<CardRarity, MarvelCard[]> = {
        common: [],
        rare: [],
        epic: [],
        legendary: [],
        mythic: [],
    };

    for (const card of normalizedAll) {
        byRarity[card.rarity]?.push(card);
    }

    const drawn: MarvelCard[] = [];

    for (let p = 0; p < safePackCount; p++) {
        for (let slot = 0; slot < pack.cardCount; slot++) {
            const isLastSlot = slot === pack.cardCount - 1;
            const slotWeights =
                isLastSlot && pack.lastSlotWeights
                    ? pack.lastSlotWeights
                    : pack.weights;
            const targetRarity = rollRarity(slotWeights);

            // Sécurité si jamais un pool de rareté est vide
            let pool = byRarity[targetRarity];
            if (!pool || pool.length === 0) {
                pool = normalizedAll;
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