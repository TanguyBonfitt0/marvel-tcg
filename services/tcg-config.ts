import { CardRarity, MarvelCard, PackType } from '@/types/tcg';

export interface PackDefinition {
    id: PackType;
    name: string;
    description: string;
    cost: number;
    cardCount: number;
    cooldownMinutes?: number;
    weights: Record<CardRarity, number>;
}

export const PACK_DEFINITIONS: Record<PackType, PackDefinition> = {
    free: {
        id: 'free',
        name: 'Booster Quotidien S.H.I.E.L.D.',
        description: '3 cartes gratuites toutes les 4 heures.',
        cost: 0,
        cardCount: 3,
        cooldownMinutes: 240, // 4 heures
        weights: {
            common: 62,
            rare: 26,
            epic: 9,
            legendary: 2.5,
            mythic: 0.5,
        },
    },
    standard: {
        id: 'standard',
        name: 'Booster Standard',
        description: '5 cartes Marvel avec chances équilibrées.',
        cost: 100,
        cardCount: 5,
        weights: {
            common: 55,
            rare: 25,
            epic: 13,
            legendary: 5,
            mythic: 2,
        },
    },
    elite: {
        id: 'elite',
        name: 'Booster Élite Avengers',
        description: '5 cartes avec taux Épique, Légendaire et Mythique boostés.',
        cost: 280,
        cardCount: 5,
        weights: {
            common: 20,
            rare: 38,
            epic: 25,
            legendary: 12,
            mythic: 5,
        },
    },
};

export const RECYCLE_VALUES: Record<CardRarity, number> = {
    common: 10,
    rare: 25,
    epic: 60,
    legendary: 150,
    mythic: 400,
};

export function rollRarity(weights: Record<CardRarity, number>): CardRarity {
    const entries = Object.entries(weights) as [CardRarity, number][];
    const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
    let random = Math.random() * total;

    for (const [rarity, weight] of entries) {
        if (random < weight) return rarity;
        random -= weight;
    }
    return 'common';
}

export function drawCardsFromPool(
    allCards: MarvelCard[],
    pack: PackDefinition
): MarvelCard[] {
    const byRarity: Record<CardRarity, MarvelCard[]> = {
        common: [],
        rare: [],
        epic: [],
        legendary: [],
        mythic: [],
    };

    for (const card of allCards) {
        byRarity[card.rarity]?.push(card);
    }

    const drawn: MarvelCard[] = [];

    for (let i = 0; i < pack.cardCount; i++) {
        let targetRarity = rollRarity(pack.weights);

        // Sécurité si jamais un pool de rareté est vide
        let pool = byRarity[targetRarity];
        if (!pool || pool.length === 0) {
            pool = allCards;
        }

        const chosen = pool[Math.floor(Math.random() * pool.length)];
        drawn.push(chosen);
    }

    return drawn;
}