import {
    MARVEL_CATALOG,
    normalizeCardAlignment,
    normalizeCardRarity,
} from '@/lib/marvel-catalog';
import {
    AlignmentCamp,
    CardRarity,
    MarvelCard,
    PlayableCamp,
} from '@/types/tcg';

export type ClashRole = 'tank' | 'mage' | 'duelist' | 'rush';

export interface ClashCardModelOverride {
    modelUrl?: string;
}

export interface ClashUnitStats {
    cardId: number;
    card: MarvelCard;
    alignment: AlignmentCamp;
    rarity: CardRarity;
    ovr: number;
    role: ClashRole;
    roleLabel: string;
    cost: number;
    maxHp: number;
    damage: number;
    attackInterval: number; // secondes entre deux attaques
    range: number; // portée en unités monde 3D
    moveSpeed: number; // unités monde / seconde
    projectileSpeed: number; // 0 = mêlée, >0 = projectile énergie
    splashRadius: number; // 0 = mono-cible, >0 = dégâts de zone
    hitRadius: number;
    scale: number;
    targetBuildingsPriority: boolean;
    /** Emplacement optionnel si un modèle .glb est ajouté plus tard */
    modelUrl?: string;
}

export const CLASH_DECK_SIZE = 8;
export const CLASH_MAX_NEUTRAL_JOKERS = 2;

export const CLASH_ROLE_META: Record<
    ClashRole,
    {
        label: string;
        shortLabel: string;
        description: string;
        badgeClass: string;
        accentHex: string;
    }
> = {
    tank: {
        label: 'Tank / Mêlée',
        shortLabel: 'Tank',
        description: 'Encaisse les coups et écrase la ligne de front.',
        badgeClass: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
        accentHex: '#f59e0b',
    },
    mage: {
        label: 'Distance / Mage',
        shortLabel: 'Distance',
        description: 'Attaque à distance avec des salves d’énergie.',
        badgeClass: 'border-purple-400/50 bg-purple-500/20 text-purple-200',
        accentHex: '#a855f7',
    },
    duelist: {
        label: 'Duelliste',
        shortLabel: 'Duelliste',
        description: 'Frappes rapides et redoutable en combat rapproché.',
        badgeClass: 'border-red-400/50 bg-red-500/20 text-red-200',
        accentHex: '#ec1d24',
    },
    rush: {
        label: 'Rush',
        shortLabel: 'Rush',
        description: 'Fonce à travers les ponts pour mettre la pression.',
        badgeClass: 'border-sky-400/50 bg-sky-500/20 text-sky-200',
        accentHex: '#38bdf8',
    },
};

export const ALIGNMENT_PEDESTAL_HEX: Record<AlignmentCamp, string> = {
    good: '#2563eb', // Bleu Héros
    bad: '#dc2626', // Rouge Vilains
    neutral: '#eab308', // Or Neutre / Joker
};

export const RARITY_FRAME_HEX: Record<CardRarity, string> = {
    common: '#94a3b8',
    rare: '#38bdf8',
    epic: '#a855f7',
    legendary: '#facc15',
    mythic: '#ec1d24',
};

const RARITY_POWER_BONUS: Record<CardRarity, number> = {
    common: 0,
    rare: 0.04,
    epic: 0.08,
    legendary: 0.13,
    mythic: 0.18,
};

function clamp(v: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, v));
}

export function computeClashOvr(card: MarvelCard): number {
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
 * Détecte automatiquement le rôle tactique selon la stat dominante :
 * - strength / durability -> Tank / Mêlée
 * - power / intelligence  -> Distance / Mage
 * - combat                -> Duelliste
 * - speed                 -> Rush
 */
export function detectClashRole(card: MarvelCard): ClashRole {
    const tankScore = Math.max(card.strength, card.durability) + (card.strength + card.durability) * 0.12;
    const mageScore = Math.max(card.power, card.intelligence) + (card.power + card.intelligence) * 0.12;
    const duelistScore = card.combat * 1.24;
    const rushScore = card.speed * 1.24;

    const entries: Array<{ role: ClashRole; score: number }> = [
        { role: 'tank', score: tankScore },
        { role: 'mage', score: mageScore },
        { role: 'duelist', score: duelistScore },
        { role: 'rush', score: rushScore },
    ];
    entries.sort((a, b) => b.score - a.score);
    return entries[0].role;
}

/**
 * Convertit les 6 stats + alignement + rareté d'une carte Marvel en profil jouable Clash 3D.
 */
export function buildClashUnitStats(
    card: MarvelCard,
    override?: ClashCardModelOverride
): ClashUnitStats {
    const alignment = normalizeCardAlignment(card.alignment);
    const rarity = normalizeCardRarity(card.rarity, card);
    const ovr = computeClashOvr(card);
    const role = detectClashRole(card);
    const rarityMult = 1 + RARITY_POWER_BONUS[rarity];

    // Coût en élixir équilibré entre 2 et 7 (courbe de coût tactique)
    const rawCost =
        2 +
        Math.round(((ovr - 32) / 68) * 4.5) +
        (role === 'tank' && card.durability >= 80 ? 1 : 0) -
        (role === 'rush' && ovr < 75 ? 1 : 0);
    const cost = clamp(rawCost, 2, 7);

    // Facteur de budget proportionnel au coût pour garder les cartes chères impactantes et les pas chères utiles
    const costBudget = 0.72 + cost * 0.16;

    let maxHp: number;
    let damage: number;
    let attackInterval: number;
    let range: number;
    let moveSpeed: number;
    let projectileSpeed: number;
    let splashRadius: number;
    let hitRadius: number;
    let scale: number;
    let targetBuildingsPriority = false;

    if (role === 'tank') {
        maxHp = Math.round(
            (460 + card.durability * 5.4 + card.strength * 2.8) *
                costBudget *
                rarityMult
        );
        damage = Math.round(
            (54 + card.strength * 0.95 + card.combat * 0.35) *
                (0.78 + cost * 0.08) *
                rarityMult
        );
        attackInterval = clamp(1.38 - card.speed * 0.0025, 1.0, 1.4);
        range = 1.45;
        moveSpeed = clamp(1.55 + card.speed * 0.012, 1.55, 2.55);
        projectileSpeed = 0;
        splashRadius = card.strength >= 88 ? 1.4 : 0;
        hitRadius = 0.72;
        scale = clamp(1.06 + (cost - 3) * 0.05, 1.02, 1.28);
        targetBuildingsPriority = card.durability >= 82 && card.strength >= 78;
    } else if (role === 'mage') {
        maxHp = Math.round(
            (240 + card.durability * 2.5 + card.intelligence * 1.4) *
                costBudget *
                rarityMult
        );
        damage = Math.round(
            (52 + card.power * 0.95 + card.intelligence * 0.55) *
                (0.8 + cost * 0.085) *
                rarityMult
        );
        attackInterval = clamp(1.25 - card.intelligence * 0.003, 0.85, 1.25);
        range = clamp(4.6 + card.intelligence * 0.016, 4.6, 6.1);
        moveSpeed = clamp(1.95 + card.speed * 0.013, 1.9, 3.0);
        projectileSpeed = 12.5;
        splashRadius = card.power >= 80 ? 1.75 : 0;
        hitRadius = 0.58;
        scale = clamp(0.94 + (cost - 3) * 0.035, 0.9, 1.12);
    } else if (role === 'duelist') {
        maxHp = Math.round(
            (340 + card.durability * 3.6 + card.combat * 2.4) *
                costBudget *
                rarityMult
        );
        damage = Math.round(
            (46 + card.combat * 0.85 + card.strength * 0.45) *
                (0.78 + cost * 0.08) *
                rarityMult
        );
        attackInterval = clamp(0.92 - card.combat * 0.0028, 0.62, 0.92);
        range = 1.55;
        moveSpeed = clamp(2.25 + card.speed * 0.016, 2.2, 3.5);
        projectileSpeed = 0;
        splashRadius = 0;
        hitRadius = 0.62;
        scale = clamp(0.98 + (cost - 3) * 0.035, 0.94, 1.16);
    } else {
        // rush
        maxHp = Math.round(
            (270 + card.durability * 2.8 + card.speed * 1.9) *
                costBudget *
                rarityMult
        );
        damage = Math.round(
            (44 + card.speed * 0.72 + card.combat * 0.55) *
                (0.78 + cost * 0.08) *
                rarityMult
        );
        attackInterval = clamp(0.88 - card.speed * 0.0026, 0.58, 0.88);
        range = 1.5;
        moveSpeed = clamp(3.05 + card.speed * 0.02, 3.1, 4.75);
        projectileSpeed = 0;
        splashRadius = 0;
        hitRadius = 0.56;
        scale = clamp(0.92 + (cost - 3) * 0.03, 0.88, 1.1);
        targetBuildingsPriority = card.speed >= 85;
    }

    return {
        cardId: card.id,
        card,
        alignment,
        rarity,
        ovr,
        role,
        roleLabel: CLASH_ROLE_META[role].label,
        cost,
        maxHp,
        damage,
        attackInterval,
        range,
        moveSpeed,
        projectileSpeed,
        splashRadius,
        hitRadius,
        scale,
        targetBuildingsPriority,
        modelUrl: override?.modelUrl,
    };
}

export interface ClashDeckValidation {
    valid: boolean;
    errors: string[];
    neutralCount: number;
    campCount: number;
    oppositeCount: number;
    averageCost: number;
    roleCounts: Record<ClashRole, number>;
}

/**
 * Valide un deck Clash Royale 3D de 8 cartes :
 * - exactement 8 cartes uniques
 * - camp Héros (good) ou Vilains (bad)
 * - 0 à 2 jokers Neutral autorisés
 * - 0 carte du camp opposé
 */
export function validateClashDeck(
    cards: MarvelCard[],
    camp: PlayableCamp
): ClashDeckValidation {
    const errors: string[] = [];
    const seen = new Set<number>();
    const opposite: PlayableCamp = camp === 'good' ? 'bad' : 'good';

    let campCount = 0;
    let neutralCount = 0;
    let oppositeCount = 0;
    let costSum = 0;
    const roleCounts: Record<ClashRole, number> = {
        tank: 0,
        mage: 0,
        duelist: 0,
        rush: 0,
    };

    for (const c of cards) {
        if (seen.has(c.id)) {
            errors.push(`Carte en double détectée : ${c.name}.`);
        }
        seen.add(c.id);

        const align = normalizeCardAlignment(c.alignment);
        if (align === camp) campCount += 1;
        else if (align === 'neutral') neutralCount += 1;
        else if (align === opposite) oppositeCount += 1;

        const st = buildClashUnitStats(c);
        costSum += st.cost;
        roleCounts[st.role] += 1;
    }

    if (cards.length !== CLASH_DECK_SIZE) {
        errors.push(
            `Un deck Clash 3D doit contenir exactement ${CLASH_DECK_SIZE} cartes (${cards.length}/${CLASH_DECK_SIZE}).`
        );
    }
    if (oppositeCount > 0) {
        errors.push(
            `Aucune carte du camp opposé (${
                opposite === 'good' ? 'Héros' : 'Vilains'
            }) n’est autorisée.`
        );
    }
    if (neutralCount > CLASH_MAX_NEUTRAL_JOKERS) {
        errors.push(
            `Maximum ${CLASH_MAX_NEUTRAL_JOKERS} cartes Neutres (jokers) par deck (${neutralCount}/${CLASH_MAX_NEUTRAL_JOKERS}).`
        );
    }

    const averageCost =
        cards.length > 0
            ? Math.round((costSum / cards.length) * 10) / 10
            : 0;

    return {
        valid: errors.length === 0,
        errors,
        neutralCount,
        campCount,
        oppositeCount,
        averageCost,
        roleCounts,
    };
}

/**
 * Construit automatiquement un deck équilibré de 8 cartes respectant le camp choisi
 * et la limite de 0 à 2 jokers Neutral, avec une belle diversité de rôles & coûts.
 */
export function buildAutoClashDeck(
    sourcePool: MarvelCard[],
    camp: PlayableCamp,
    fallbackCatalog: MarvelCard[] = MARVEL_CATALOG
): MarvelCard[] {
    const mergeUnique = (list: MarvelCard[]) => {
        const map = new Map<number, MarvelCard>();
        for (const c of list) {
            if (!map.has(c.id)) map.set(c.id, c);
        }
        return Array.from(map.values());
    };

    const filterEligible = (list: MarvelCard[]) =>
        list.filter((c) => {
            const a = normalizeCardAlignment(c.alignment);
            return a === camp || a === 'neutral';
        });

    let candidates = filterEligible(mergeUnique(sourcePool));
    const campCandidates = candidates.filter(
        (c) => normalizeCardAlignment(c.alignment) === camp
    );

    // Si le joueur ne possède pas encore assez de cartes du camp, on complète depuis le catalogue
    if (campCandidates.length < CLASH_DECK_SIZE - CLASH_MAX_NEUTRAL_JOKERS) {
        candidates = filterEligible(
            mergeUnique([...sourcePool, ...fallbackCatalog])
        );
    }

    const enriched = candidates.map((card) => buildClashUnitStats(card));

    const picked: ClashUnitStats[] = [];
    const pickedIds = new Set<number>();
    let neutralUsed = 0;

    const canPick = (st: ClashUnitStats) => {
        if (pickedIds.has(st.cardId)) return false;
        if (st.alignment === 'neutral' && neutralUsed >= CLASH_MAX_NEUTRAL_JOKERS) {
            return false;
        }
        return true;
    };

    const pickOne = (st: ClashUnitStats) => {
        picked.push(st);
        pickedIds.add(st.cardId);
        if (st.alignment === 'neutral') neutralUsed += 1;
    };

    // 1. Essayer de couvrir les 4 rôles (1 Tank, 2 Mages/Distance, 1 Duelliste, 1 Rush)
    const desiredRoles: ClashRole[] = ['tank', 'mage', 'duelist', 'rush', 'tank', 'mage'];
    for (const desired of desiredRoles) {
        if (picked.length >= CLASH_DECK_SIZE) break;
        const poolRole = enriched
            .filter((st) => st.role === desired && canPick(st))
            .sort((a, b) => {
                // Favorise une courbe équilibrée (3..5 en priorité) et bon OVR
                const aDist = Math.abs(a.cost - 4);
                const bDist = Math.abs(b.cost - 4);
                if (aDist !== bDist) return aDist - bDist;
                return b.ovr - a.ovr;
            });
        if (poolRole.length > 0) {
            pickOne(poolRole[0]);
        }
    }

    // 2. Compléter jusqu'à 8 cartes avec une variété de coûts (dont 1 carte peu chère <=3 et 1 grosse carte >=5)
    const remaining = enriched
        .filter((st) => canPick(st))
        .sort((a, b) => b.ovr - a.ovr);

    const cheap = remaining.find((st) => st.cost <= 3 && canPick(st));
    if (cheap && picked.length < CLASH_DECK_SIZE) {
        pickOne(cheap);
    }

    for (const st of remaining) {
        if (picked.length >= CLASH_DECK_SIZE) break;
        if (canPick(st)) pickOne(st);
    }

    return picked
        .sort((a, b) => a.cost - b.cost || b.ovr - a.ovr)
        .map((st) => st.card);
}

const CLASH_DECK_STORAGE_KEY = 'marvel_tcg_clash3d_decks_v1';

export function loadSavedClashDeckIds(camp: PlayableCamp): number[] | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = window.localStorage.getItem(CLASH_DECK_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<Record<PlayableCamp, number[]>>;
        const ids = parsed[camp];
        if (!Array.isArray(ids) || ids.length !== CLASH_DECK_SIZE) return null;
        return ids.map(Number).filter((n) => Number.isInteger(n) && n > 0);
    } catch {
        return null;
    }
}

export function saveClashDeckIds(camp: PlayableCamp, cardIds: number[]): void {
    if (typeof window === 'undefined') return;
    try {
        const raw = window.localStorage.getItem(CLASH_DECK_STORAGE_KEY);
        const parsed: Partial<Record<PlayableCamp, number[]>> = raw
            ? (JSON.parse(raw) as Partial<Record<PlayableCamp, number[]>>)
            : {};
        parsed[camp] = cardIds.slice(0, CLASH_DECK_SIZE);
        window.localStorage.setItem(
            CLASH_DECK_STORAGE_KEY,
            JSON.stringify(parsed)
        );
    } catch {
        // Ignore storage errors
    }
}
