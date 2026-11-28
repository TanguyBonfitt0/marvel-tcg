import {
    AlignmentCamp,
    BattleCardProfile,
    BattleKeyword,
    MarvelCard,
    StatKey,
} from '@/types/tcg';

export interface KeywordMetadata {
    id: BattleKeyword;
    label: string;
    shortDesc: string;
    fullDesc: string;
    badgeClass: string;
    dominantSource: string;
}

export const KEYWORD_METADATA: Record<BattleKeyword, KeywordMetadata> = {
    rempart: {
        id: 'rempart',
        label: 'Rempart',
        shortDesc: 'Provocation',
        fullDesc:
            'Provocation : les ennemis doivent attaquer ce personnage avant toute autre cible.',
        badgeClass: 'border-sky-300/70 bg-sky-950/90 text-sky-200',
        dominantSource: 'Endurance',
    },
    celerite: {
        id: 'celerite',
        label: 'Célérité',
        shortDesc: 'Charge immédiate',
        fullDesc:
            'Charge : peut attaquer dès le tour où il est déployé sur le plateau.',
        badgeClass: 'border-emerald-300/70 bg-emerald-950/90 text-emerald-200',
        dominantSource: 'Vitesse',
    },
    deflagration: {
        id: 'deflagration',
        label: 'Déflagration',
        shortDesc: '1–2 dégâts à l’arrivée',
        fullDesc:
            'Cri de guerre : inflige 1 à 2 dégâts à un ennemi aléatoire dès son arrivée en jeu.',
        badgeClass: 'border-purple-300/70 bg-purple-950/90 text-purple-200',
        dominantSource: 'Puissance',
    },
    stratege: {
        id: 'stratege',
        label: 'Stratège',
        shortDesc: 'Pioche 1 carte',
        fullDesc:
            'Cri de guerre : fait piocher 1 carte supplémentaire dès son arrivée en jeu.',
        badgeClass: 'border-cyan-300/70 bg-cyan-950/90 text-cyan-200',
        dominantSource: 'Intelligence',
    },
    armure: {
        id: 'armure',
        label: 'Armure',
        shortDesc: 'Bloque le 1er coup',
        fullDesc:
            'Bouclier Stark : annule complètement la toute première source de dégâts subie.',
        badgeClass: 'border-amber-300/80 bg-amber-950/90 text-amber-200',
        dominantSource: 'Force / Combat',
    },
};

export function normalizeAlignment(
    raw: string | null | undefined
): AlignmentCamp {
    const val = (raw || '').trim().toLowerCase();
    if (val === 'good') return 'good';
    if (val === 'bad') return 'bad';
    return 'neutral';
}

export function computeCardOvrScore(card: MarvelCard): number {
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

/**
 * Convertit l'OVR d'une carte (10..100) en coût d'Énergie équilibré de 1 à 9
 * garantissant une vraie courbe Early (1–3), Mid (4–6) et Late (7–9).
 */
export function computeEnergyCostFromOvr(ovr: number): number {
    if (ovr <= 26) return 1;
    if (ovr <= 35) return 2;
    if (ovr <= 44) return 3;
    if (ovr <= 53) return 4;
    if (ovr <= 62) return 5;
    if (ovr <= 71) return 6;
    if (ovr <= 79) return 7;
    if (ovr <= 88) return 8;
    return 9;
}

/**
 * Détermine le Mot-clé signature selon la statistique dominante de la carte :
 * - durability -> Rempart (Provocation)
 * - speed -> Célérité (Charge)
 * - power -> Déflagration (1-2 dégâts à l'arrivée)
 * - intelligence -> Stratège (pioche 1 carte à l'arrivée)
 * - strength ou combat -> Armure (bloque le 1er coup)
 */
export function resolveDominantKeyword(card: MarvelCard): BattleKeyword {
    const candidates: Array<{ stat: StatKey; val: number; kw: BattleKeyword }> =
        [
            { stat: 'durability', val: card.durability, kw: 'rempart' },
            { stat: 'speed', val: card.speed, kw: 'celerite' },
            { stat: 'power', val: card.power, kw: 'deflagration' },
            { stat: 'intelligence', val: card.intelligence, kw: 'stratege' },
            {
                stat: 'strength',
                val: Math.max(card.strength, card.combat),
                kw: 'armure',
            },
        ];

    const maxVal = Math.max(...candidates.map((c) => c.val));
    const tied = candidates.filter((c) => c.val >= maxVal - 2);

    if (tied.length === 1) {
        return tied[0].kw;
    }

    // Départage déterministe basé sur l'ID pour éviter que toutes les cartes à 100 partout aient le même mot-clé
    return tied[card.id % tied.length].kw;
}

/**
 * Convertit automatiquement n'importe quelle carte Marvel en profil de combat Hearthstone :
 * - Coût d'Énergie : 1 à 9 (selon OVR)
 * - ATK : 1 à 10 (via strength / power / combat)
 * - HP : 1 à 10 (via durability / intelligence)
 * - Mot-clé signature : Rempart, Célérité, Déflagration, Stratège ou Armure
 */
export function getCardBattleStats(card: MarvelCard): BattleCardProfile {
    const ovr = computeCardOvrScore(card);
    const cost = computeEnergyCostFromOvr(ovr);

    // ATK (1–10) basé sur strength, power et combat
    const peakOffense = Math.max(card.strength, card.power, card.combat);
    const avgOffense = (card.strength + card.power + card.combat) / 3;
    const rawAtkScore = peakOffense * 0.52 + avgOffense * 0.48;
    const unclampedAtk = Math.round(rawAtkScore / 10);
    const atk = Math.min(
        10,
        Math.max(
            1,
            Math.min(cost + 2, Math.max(Math.max(1, cost - 2), unclampedAtk))
        )
    );

    // HP (1–10) basé sur durability et intelligence
    const rawHpScore = card.durability * 0.65 + card.intelligence * 0.35;
    const unclampedHp = Math.round(rawHpScore / 10) + 1;
    const hp = Math.min(
        10,
        Math.max(
            1,
            Math.min(cost + 3, Math.max(Math.max(1, cost - 2), unclampedHp))
        )
    );

    const keyword = resolveDominantKeyword(card);
    const deflagrationDamage =
        card.power >= 80 || cost >= 6 ? 2 : 1;

    return {
        cardId: card.id,
        ovr,
        cost,
        atk,
        hp,
        keyword,
        deflagrationDamage,
    };
}

/**
 * Calcule la courbe d'Énergie d'une liste de cartes sur les 3 paliers (1–3, 4–6, 7–9)
 * ainsi que le détail par coût individuel (1 à 9).
 */
export function computeEnergyCurve(cards: MarvelCard[]): {
    early1to3: number;
    mid4to6: number;
    late7to9: number;
    byExactCost: Record<number, number>;
    averageCost: number;
} {
    const byExactCost: Record<number, number> = {
        1: 0,
        2: 0,
        3: 0,
        4: 0,
        5: 0,
        6: 0,
        7: 0,
        8: 0,
        9: 0,
    };
    let early1to3 = 0;
    let mid4to6 = 0;
    let late7to9 = 0;
    let sumCost = 0;

    for (const card of cards) {
        const { cost } = getCardBattleStats(card);
        byExactCost[cost] = (byExactCost[cost] || 0) + 1;
        sumCost += cost;
        if (cost <= 3) early1to3 += 1;
        else if (cost <= 6) mid4to6 += 1;
        else late7to9 += 1;
    }

    const averageCost =
        cards.length > 0 ? Math.round((sumCost / cards.length) * 10) / 10 : 0;

    return {
        early1to3,
        mid4to6,
        late7to9,
        byExactCost,
        averageCost,
    };
}
