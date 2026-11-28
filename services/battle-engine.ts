import {
    ActiveSynergy,
    AIDifficulty,
    AlignmentCamp,
    BattleActionCommand,
    BattleFighterState,
    BattleLogEntry,
    BattleMatchState,
    BattleSideState,
    MarvelCard,
} from '@/types/tcg';
import {
    computeCardEffectiveStats,
    detectDeckSynergies,
    SYNERGY_DEFINITIONS,
} from '@/services/synergies';

export const MAX_DECK_CARDS = 6;
export const STARTER_CARDS_COUNT = 3;
export const MAX_DECK_TOTAL_OVR = 450;
export const INITIAL_BATTLE_ENERGY = 1;
export const MAX_BATTLE_ENERGY = 5;
export const DEFAULT_MAX_TURNS = 30;

export interface CampRuleMetadata {
    id: AlignmentCamp;
    label: string;
    subtitle: string;
    ruleSummary: string;
    accentBadge: string;
    borderGlow: string;
}

export const CAMP_METADATA: Record<AlignmentCamp, CampRuleMetadata> = {
    good: {
        id: 'good',
        label: 'Camp Héros',
        subtitle: 'Alliance S.H.I.E.L.D. & Avengers',
        ruleSummary: '4 à 6 cartes Good + 0 à 2 Neutral (aucune Bad)',
        accentBadge: 'border-sky-400/50 bg-sky-500/15 text-sky-200',
        borderGlow: 'border-sky-400/45 shadow-[0_0_28px_rgba(56,189,248,0.2)]',
    },
    bad: {
        id: 'bad',
        label: 'Camp Vilains',
        subtitle: 'Cabal, Hydra & Conquérants',
        ruleSummary: '4 à 6 cartes Bad + 0 à 2 Neutral (aucune Good)',
        accentBadge: 'border-red-400/50 bg-red-500/15 text-red-200',
        borderGlow: 'border-[#ec1d24]/50 shadow-[0_0_28px_rgba(236,29,36,0.24)]',
    },
    neutral: {
        id: 'neutral',
        label: 'Camp Mercenaires',
        subtitle: 'Entités Cosmiques & Anti-Héros',
        ruleSummary:
            'Min. 3 cartes Neutral + 0 à 3 Good OU Bad (sans mélanger Good et Bad)',
        accentBadge: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
        borderGlow: 'border-amber-400/45 shadow-[0_0_28px_rgba(251,191,36,0.2)]',
    },
};

export interface AIDifficultyMetadata {
    id: AIDifficulty;
    title: string;
    codename: string;
    description: string;
    targetOvrRange: [number, number];
    badgeClass: string;
}

export const AI_DIFFICULTY_METADATA: Record<AIDifficulty, AIDifficultyMetadata> =
    {
        recruit: {
            id: 'recruit',
            title: 'Recrue S.H.I.E.L.D.',
            codename: 'SIM-01 • INITIATION',
            description:
                'Hologrammes d’entraînement (~320 OVR). Idéal pour tester tes premiers trios et maîtriser le cycle d’énergie.',
            targetOvrRange: [285, 355],
            badgeClass: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
        },
        veteran: {
            id: 'veteran',
            title: 'Vétéran Tactique',
            codename: 'SIM-02 • AVENGERS',
            description:
                'Escouade thématique (~405 OVR) exploitant les Ententes d’équipe, le Perce-Armure et les Relais défensifs.',
            targetOvrRange: [375, 425],
            badgeClass: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
        },
        omega: {
            id: 'omega',
            title: 'Protocole Oméga',
            codename: 'SIM-03 • NIVEAU MAX',
            description:
                'Deck optimisé au plafond des 450 OVR avec synergies maximales et IA prédictive calculant l’initiative et les létaux.',
            targetOvrRange: [430, 450],
            badgeClass: 'border-[#ec1d24]/60 bg-[#ec1d24]/20 text-red-200',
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

export function computeBaseCardOvr(card: MarvelCard): number {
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

export function computeDeckTotalOvr(cards: MarvelCard[]): number {
    return cards.reduce((sum, c) => sum + computeBaseCardOvr(c), 0);
}

export function countDeckAlignments(cards: MarvelCard[]): {
    good: number;
    bad: number;
    neutral: number;
} {
    const counts = { good: 0, bad: 0, neutral: 0 };
    for (const c of cards) {
        counts[normalizeAlignment(c.alignment)] += 1;
    }
    return counts;
}

/**
 * Vérifie en temps réel dans le Deckbuilder si une carte candidate peut être ajoutée
 * à l'escouade en cours sans violer le plafond de 450 OVR ni les règles du camp choisi.
 */
export function canAddCardToDraftDeck(
    currentCards: MarvelCard[],
    candidate: MarvelCard,
    camp: AlignmentCamp
): { allowed: boolean; reason?: string } {
    if (currentCards.some((c) => c.id === candidate.id)) {
        return { allowed: false, reason: 'Déjà dans le deck' };
    }
    if (currentCards.length >= MAX_DECK_CARDS) {
        return { allowed: false, reason: 'Deck complet (6/6)' };
    }

    const nextOvr =
        computeDeckTotalOvr(currentCards) + computeBaseCardOvr(candidate);
    if (nextOvr > MAX_DECK_TOTAL_OVR) {
        return {
            allowed: false,
            reason: `Plafond ${MAX_DECK_TOTAL_OVR} OVR dépassé (${nextOvr})`,
        };
    }

    const counts = countDeckAlignments(currentCards);
    const candAlign = normalizeAlignment(candidate.alignment);

    if (camp === 'good') {
        if (candAlign === 'bad') {
            return { allowed: false, reason: 'Carte Bad interdite en camp Good' };
        }
        if (candAlign === 'neutral' && counts.neutral >= 2) {
            return { allowed: false, reason: 'Max 2 cartes Neutral atteint' };
        }
    } else if (camp === 'bad') {
        if (candAlign === 'good') {
            return { allowed: false, reason: 'Carte Good interdite en camp Bad' };
        }
        if (candAlign === 'neutral' && counts.neutral >= 2) {
            return { allowed: false, reason: 'Max 2 cartes Neutral atteint' };
        }
    } else {
        // Camp === 'neutral' : min 3 neutral + 0..3 good OU bad (sans mélange)
        if (candAlign === 'good' && counts.bad > 0) {
            return {
                allowed: false,
                reason: 'Mélange Good + Bad interdit en camp Neutral',
            };
        }
        if (candAlign === 'bad' && counts.good > 0) {
            return {
                allowed: false,
                reason: 'Mélange Good + Bad interdit en camp Neutral',
            };
        }

        const neutralsAfter = counts.neutral + (candAlign === 'neutral' ? 1 : 0);
        const remainingSlotsAfter =
            MAX_DECK_CARDS - (currentCards.length + 1);
        if (neutralsAfter + remainingSlotsAfter < 3) {
            return {
                allowed: false,
                reason: 'Réserve au moins 3 places pour des cartes Neutral',
            };
        }
    }

    return { allowed: true };
}

/**
 * Valide un deck complet de 6 cartes selon toutes les règles officielles de l'Arène.
 */
export function validateArenaDeck(
    cards: MarvelCard[],
    camp: AlignmentCamp
): { valid: boolean; errors: string[]; totalOvr: number } {
    const errors: string[] = [];
    const uniqueIds = new Set(cards.map((c) => c.id));

    if (cards.length !== MAX_DECK_CARDS || uniqueIds.size !== MAX_DECK_CARDS) {
        errors.push(
            `Le deck doit contenir exactement ${MAX_DECK_CARDS} cartes distinctes (${uniqueIds.size}/${MAX_DECK_CARDS}).`
        );
    }

    const totalOvr = computeDeckTotalOvr(cards);
    if (totalOvr > MAX_DECK_TOTAL_OVR) {
        errors.push(
            `Le total OVR (${totalOvr}) dépasse la limite autorisée de ${MAX_DECK_TOTAL_OVR} OVR.`
        );
    }

    const counts = countDeckAlignments(cards);
    if (camp === 'good') {
        if (counts.bad > 0) {
            errors.push('Aucune carte Bad n’est autorisée dans un deck Good.');
        }
        if (counts.neutral > 2) {
            errors.push('Maximum 2 cartes Neutral dans un deck Good.');
        }
        if (cards.length === MAX_DECK_CARDS && counts.good < 4) {
            errors.push('Au moins 4 cartes Good sont requises.');
        }
    } else if (camp === 'bad') {
        if (counts.good > 0) {
            errors.push('Aucune carte Good n’est autorisée dans un deck Bad.');
        }
        if (counts.neutral > 2) {
            errors.push('Maximum 2 cartes Neutral dans un deck Bad.');
        }
        if (cards.length === MAX_DECK_CARDS && counts.bad < 4) {
            errors.push('Au moins 4 cartes Bad sont requises.');
        }
    } else {
        if (cards.length === MAX_DECK_CARDS && counts.neutral < 3) {
            errors.push('Au moins 3 cartes Neutral sont requises en camp Neutral.');
        }
        if (counts.good > 0 && counts.bad > 0) {
            errors.push(
                'En camp Neutral, les alliés non-neutres doivent être uniquement Good OU uniquement Bad.'
            );
        }
    }

    return {
        valid: errors.length === 0,
        errors,
        totalOvr,
    };
}

/**
 * Construit automatiquement un deck valide de 6 cartes (<= 450 OVR) à partir
 * d'un pool de cartes (utilisé à la fois pour l'auto-complétion joueur et l'IA).
 */
export function buildSmartValidDeck(
    poolCards: MarvelCard[],
    camp: AlignmentCamp,
    targetMaxOvr: number = MAX_DECK_TOTAL_OVR,
    preferSynergies: boolean = true
): MarvelCard[] | null {
    const capOvr = Math.min(MAX_DECK_TOTAL_OVR, targetMaxOvr);

    const eligible = poolCards.filter((c) => {
        const a = normalizeAlignment(c.alignment);
        if (camp === 'good') return a === 'good' || a === 'neutral';
        if (camp === 'bad') return a === 'bad' || a === 'neutral';
        return true;
    });

    if (eligible.length < MAX_DECK_CARDS) return null;

    // Pour le camp neutral, choisir le sous-camp allié le plus fourni (good ou bad)
    let neutralPartnerAlign: 'good' | 'bad' = 'good';
    if (camp === 'neutral') {
        const gCount = eligible.filter(
            (c) => normalizeAlignment(c.alignment) === 'good'
        ).length;
        const bCount = eligible.filter(
            (c) => normalizeAlignment(c.alignment) === 'bad'
        ).length;
        neutralPartnerAlign = bCount > gCount ? 'bad' : 'good';
    }

    const filteredPool =
        camp === 'neutral'
            ? eligible.filter((c) => {
                  const a = normalizeAlignment(c.alignment);
                  return a === 'neutral' || a === neutralPartnerAlign;
              })
            : eligible;

    // Essayer plusieurs compositions candidates et garder la meilleure sous `capOvr`
    const candidates: MarvelCard[][] = [];

    if (preferSynergies) {
        for (const syn of SYNERGY_DEFINITIONS) {
            const synMembers = filteredPool.filter((c) =>
                syn.memberCardIds.has(c.id)
            );
            if (synMembers.length >= 2) {
                const draft = tryGreedyFill(
                    [...synMembers, ...filteredPool],
                    camp,
                    capOvr
                );
                if (draft) candidates.push(draft);
            }
        }
    }

    // Tri par OVR proche de la moyenne idéale (capOvr / 6)
    const idealAvg = capOvr / MAX_DECK_CARDS;
    const byClosestAvg = [...filteredPool].sort(
        (a, b) =>
            Math.abs(computeBaseCardOvr(a) - idealAvg) -
            Math.abs(computeBaseCardOvr(b) - idealAvg)
    );
    const balancedDraft = tryGreedyFill(byClosestAvg, camp, capOvr);
    if (balancedDraft) candidates.push(balancedDraft);

    // Fallback tri croissant par OVR (garantit de passer sous 450 OVR même avec une petite collection)
    const ascOvr = [...filteredPool].sort(
        (a, b) => computeBaseCardOvr(a) - computeBaseCardOvr(b)
    );
    const lowOvrDraft = tryGreedyFill(ascOvr, camp, capOvr);
    if (lowOvrDraft) candidates.push(lowOvrDraft);

    if (candidates.length === 0) return null;

    candidates.sort((deckA, deckB) => {
        const synA = detectDeckSynergies(deckA).reduce(
            (s, x) => s + x.matchedCount * 18,
            0
        );
        const synB = detectDeckSynergies(deckB).reduce(
            (s, x) => s + x.matchedCount * 18,
            0
        );
        const scoreA = computeDeckTotalOvr(deckA) + synA;
        const scoreB = computeDeckTotalOvr(deckB) + synB;
        return scoreB - scoreA;
    });

    return candidates[0];
}

function tryGreedyFill(
    orderedPool: MarvelCard[],
    camp: AlignmentCamp,
    capOvr: number
): MarvelCard[] | null {
    const picked: MarvelCard[] = [];
    const seen = new Set<number>();
    const minOvrPool = [...orderedPool].sort(
        (a, b) => computeBaseCardOvr(a) - computeBaseCardOvr(b)
    );

    for (const card of orderedPool) {
        if (picked.length >= MAX_DECK_CARDS) break;
        if (seen.has(card.id)) continue;

        const check = canAddCardToDraftDeck(picked, card, camp);
        if (!check.allowed) continue;

        const currentOvr =
            computeDeckTotalOvr(picked) + computeBaseCardOvr(card);
        if (currentOvr > capOvr) continue;

        // Vérifier qu'il reste assez de budget OVR pour finir les slots restants avec les cartes les moins coûteuses
        const slotsLeft = MAX_DECK_CARDS - (picked.length + 1);
        if (slotsLeft > 0) {
            const cheapestRest = minOvrPool
                .filter((c) => !seen.has(c.id) && c.id !== card.id)
                .slice(0, slotsLeft);
            if (cheapestRest.length < slotsLeft) continue;
            const minNeeded = cheapestRest.reduce(
                (s, c) => s + computeBaseCardOvr(c),
                0
            );
            if (currentOvr + minNeeded > capOvr) continue;
        }

        picked.push(card);
        seen.add(card.id);
    }

    const validation = validateArenaDeck(picked, camp);
    if (!validation.valid || validation.totalOvr > capOvr) return null;
    return picked;
}

// ============================================================================
// Moteur de Combat 3v3 (Formules officielles PV, Initiative, Énergie & Actions)
// ============================================================================

export function computeFighterMaxHp(effectiveDurability: number): number {
    return 100 + effectiveDurability * 2;
}

export function createBattleFighter(
    card: MarvelCard,
    activeSynergies: ActiveSynergy[]
): BattleFighterState {
    const { baseStats, effectiveStats, synergyIds } = computeCardEffectiveStats(
        card,
        activeSynergies
    );
    const maxHp = computeFighterMaxHp(effectiveStats.durability);

    return {
        card,
        baseStats,
        effectiveStats,
        synergyIds,
        maxHp,
        currentHp: maxHp,
        isKO: false,
        damageReductionRatio: 0,
        stanceLabel: null,
        totalDamageDealt: 0,
    };
}

export function createBattleSide(params: {
    playerId: string;
    username: string;
    camp: AlignmentCamp;
    deckCards: MarvelCard[];
    starterCardIds: number[];
}): BattleSideState {
    const activeSynergies = detectDeckSynergies(params.deckCards);
    const byId = new Map(params.deckCards.map((c) => [c.id, c]));

    const starterCards: MarvelCard[] = [];
    for (const id of params.starterCardIds) {
        const c = byId.get(id);
        if (c && !starterCards.some((x) => x.id === c.id)) {
            starterCards.push(c);
        }
    }
    for (const c of params.deckCards) {
        if (starterCards.length >= STARTER_CARDS_COUNT) break;
        if (!starterCards.some((x) => x.id === c.id)) {
            starterCards.push(c);
        }
    }

    const fighters = starterCards
        .slice(0, STARTER_CARDS_COUNT)
        .map((c) => createBattleFighter(c, activeSynergies));

    return {
        playerId: params.playerId,
        username: params.username,
        camp: params.camp,
        deckCards: params.deckCards,
        fighters,
        activeIndex: 0,
        energy: INITIAL_BATTLE_ENERGY,
        maxEnergy: MAX_BATTLE_ENERGY,
        activeSynergies,
    };
}

/**
 * Estime les dégâts moyens d'une Attaque Physique ou Attaque Pouvoir pour l'interface et l'IA.
 */
export function estimateAttackDamage(
    attacker: BattleFighterState,
    defender: BattleFighterState,
    type: 'physical' | 'power'
): { minDamage: number; expectedDamage: number; piercesArmor: boolean } {
    const atk = attacker.effectiveStats;
    const def = defender.effectiveStats;

    if (type === 'physical') {
        const raw = 22 + atk.strength * 0.42 + atk.combat * 0.36;
        const armorMitigation = def.durability * 0.22;
        const net = Math.max(12, Math.round(raw - armorMitigation));
        const afterShield = Math.max(
            8,
            Math.round(net * (1 - defender.damageReductionRatio))
        );
        return {
            minDamage: Math.max(8, Math.round(afterShield * 0.94)),
            expectedDamage: afterShield,
            piercesArmor: false,
        };
    }

    // Attaque Pouvoir (2 énergie) : Perce-Armure intégral (ignore durability)
    const rawPower = 38 + atk.power * 0.5 + atk.intelligence * 0.4;
    const netPower = Math.max(24, Math.round(rawPower));
    const afterShield = Math.max(
        14,
        Math.round(netPower * (1 - defender.damageReductionRatio))
    );
    return {
        minDamage: Math.max(14, Math.round(afterShield * 0.95)),
        expectedDamage: afterShield,
        piercesArmor: true,
    };
}

function cloneMatchState(state: BattleMatchState): BattleMatchState {
    return JSON.parse(JSON.stringify(state)) as BattleMatchState;
}

function normalizePlayerAction(
    side: BattleSideState,
    cmd: BattleActionCommand
): BattleActionCommand {
    if (cmd.type === 'power' && side.energy < 2) {
        return { type: 'physical' };
    }
    if ((cmd.type === 'defend' || cmd.type === 'relay') && side.energy < 1) {
        return { type: 'physical' };
    }
    if (cmd.type === 'relay') {
        const idx = cmd.targetFighterIndex;
        if (
            typeof idx !== 'number' ||
            idx < 0 ||
            idx >= side.fighters.length ||
            idx === side.activeIndex ||
            side.fighters[idx]?.isKO
        ) {
            return { type: 'defend' };
        }
    }
    return cmd;
}

/**
 * Résout simultanément un tour complet de combat 3v3 :
 * 1. Actions tactiques de Relais / Défense (1 énergie, réduction 50 % + bonus speed + intelligence).
 * 2. Actions offensives ordonnées par l'Initiative (`speed` effective).
 * 3. Remplacement automatique des combattants K.O., vérification de victoire et régénération +1 énergie.
 */
export function resolveBattleTurn(
    currentMatch: BattleMatchState,
    rawActionA: BattleActionCommand,
    rawActionB: BattleActionCommand
): BattleMatchState {
    if (currentMatch.status !== 'in_progress') {
        return currentMatch;
    }

    const next = cloneMatchState(currentMatch);
    const turn = next.turn;
    const newLogs: BattleLogEntry[] = [];

    // Réinitialiser les postures du tour précédent
    for (const f of [...next.playerA.fighters, ...next.playerB.fighters]) {
        f.damageReductionRatio = 0;
        f.stanceLabel = null;
    }

    const actionA = normalizePlayerAction(next.playerA, rawActionA);
    const actionB = normalizePlayerAction(next.playerB, rawActionB);

    type SideKey = 'playerA' | 'playerB';
    const getSide = (k: SideKey) =>
        k === 'playerA' ? next.playerA : next.playerB;
    const getOpponent = (k: SideKey) =>
        k === 'playerA' ? next.playerB : next.playerA;

    const getInitiativeScore = (k: SideKey): number => {
        const active = getSide(k).fighters[getSide(k).activeIndex];
        if (!active) return 0;
        return (
            active.effectiveStats.speed * 1000 +
            active.effectiveStats.combat +
            active.effectiveStats.intelligence +
            (k === 'playerA' ? (turn % 2 === 1 ? 0.5 : 0) : turn % 2 === 0 ? 0.5 : 0)
        );
    };

    const orderedSides: SideKey[] =
        getInitiativeScore('playerA') >= getInitiativeScore('playerB')
            ? ['playerA', 'playerB']
            : ['playerB', 'playerA'];

    // PHASE 1 : Postures Défensives & Relais d'Escouade (coût 1 énergie)
    for (const sideKey of orderedSides) {
        const side = getSide(sideKey);
        const cmd = sideKey === 'playerA' ? actionA : actionB;
        if (cmd.type !== 'defend' && cmd.type !== 'relay') continue;

        side.energy = Math.max(0, side.energy - 1);

        if (cmd.type === 'defend') {
            const fighter = side.fighters[side.activeIndex];
            const bonusRatio = Math.min(
                0.12,
                ((fighter.effectiveStats.speed +
                    fighter.effectiveStats.intelligence) /
                    200) *
                    0.12
            );
            fighter.damageReductionRatio = Number(
                (0.5 + bonusRatio).toFixed(2)
            );
            fighter.stanceLabel = `Garde -${Math.round(
                fighter.damageReductionRatio * 100
            )}%`;

            const healAmount = Math.round(
                8 +
                    (fighter.effectiveStats.speed +
                        fighter.effectiveStats.intelligence) *
                        0.08
            );
            const actualHeal = Math.min(
                healAmount,
                fighter.maxHp - fighter.currentHp
            );
            fighter.currentHp += actualHeal;

            newLogs.push({
                id: `${turn}-${sideKey}-defend`,
                turn,
                actorSide: sideKey,
                actorUsername: side.username,
                fighterName: fighter.card.name,
                actionType: 'defend',
                healedHp: actualHeal,
                summary: `${fighter.card.name} active une Garde Tactique (-${Math.round(
                    fighter.damageReductionRatio * 100
                )}% dégâts${actualHeal > 0 ? `, +${actualHeal} PV` : ''}).`,
            });
        } else if (
            cmd.type === 'relay' &&
            typeof cmd.targetFighterIndex === 'number'
        ) {
            const outgoing = side.fighters[side.activeIndex];
            side.activeIndex = cmd.targetFighterIndex;
            const incoming = side.fighters[side.activeIndex];

            // Couverture de relais basée sur speed + intelligence (50 % de réduction)
            const bonusRatio = Math.min(
                0.1,
                ((incoming.effectiveStats.speed +
                    incoming.effectiveStats.intelligence) /
                    200) *
                    0.1
            );
            incoming.damageReductionRatio = Number(
                (0.45 + bonusRatio).toFixed(2)
            );
            incoming.stanceLabel = `Relais -${Math.round(
                incoming.damageReductionRatio * 100
            )}%`;

            newLogs.push({
                id: `${turn}-${sideKey}-relay`,
                turn,
                actorSide: sideKey,
                actorUsername: side.username,
                fighterName: incoming.card.name,
                actionType: 'relay',
                summary: `${outgoing.card.name} passe le relais à ${incoming.card.name} (couverture d’entrée -${Math.round(
                    incoming.damageReductionRatio * 100
                )}%).`,
            });
        }
    }

    // Recalculer l'initiative après d'éventuels Relais pour les attaques
    const attackOrder: SideKey[] =
        getInitiativeScore('playerA') >= getInitiativeScore('playerB')
            ? ['playerA', 'playerB']
            : ['playerB', 'playerA'];

    // PHASE 2 : Attaques Physiques & Attaques Pouvoir
    for (const sideKey of attackOrder) {
        const side = getSide(sideKey);
        const opp = getOpponent(sideKey);
        const cmd = sideKey === 'playerA' ? actionA : actionB;

        if (cmd.type !== 'physical' && cmd.type !== 'power') continue;

        const attacker = side.fighters[side.activeIndex];
        // Si ce combattant vient d'être mis K.O. par un adversaire plus rapide (Initiative supérieure), il ne peut plus frapper !
        if (!attacker || attacker.isKO) continue;

        const defender = opp.fighters[opp.activeIndex];
        if (!defender || defender.isKO) continue;

        const atkStats = attacker.effectiveStats;
        const defStats = defender.effectiveStats;

        let baseDamage = 0;
        let isCrit = false;
        let armorPierced = false;

        if (cmd.type === 'physical') {
            const raw = 22 + atkStats.strength * 0.42 + atkStats.combat * 0.36;
            const armor = defStats.durability * 0.22;
            const variance = 0.96 + Math.random() * 0.08;
            baseDamage = Math.max(12, Math.round((raw - armor) * variance));

            const critChance = Math.min(0.26, (atkStats.combat / 100) * 0.2);
            if (Math.random() < critChance) {
                isCrit = true;
                baseDamage = Math.round(baseDamage * 1.25);
            }

            // L'Attaque Physique génère +1 énergie d'élan
            side.energy = Math.min(side.maxEnergy, side.energy + 1);
        } else {
            // Attaque Pouvoir : coûte 2 énergie, Perce-Armure (ignore durability)
            side.energy = Math.max(0, side.energy - 2);
            armorPierced = true;

            const raw =
                38 + atkStats.power * 0.5 + atkStats.intelligence * 0.4;
            const variance = 0.96 + Math.random() * 0.08;
            baseDamage = Math.max(24, Math.round(raw * variance));

            const critChance = Math.min(
                0.22,
                (atkStats.intelligence / 100) * 0.18
            );
            if (Math.random() < critChance) {
                isCrit = true;
                baseDamage = Math.round(baseDamage * 1.2);
            }
        }

        const mitigated = defender.damageReductionRatio > 0;
        const finalDamage = Math.max(
            6,
            Math.round(baseDamage * (1 - defender.damageReductionRatio))
        );

        defender.currentHp = Math.max(0, defender.currentHp - finalDamage);
        attacker.totalDamageDealt += finalDamage;

        let koTargetName: string | undefined;
        if (defender.currentHp <= 0) {
            defender.currentHp = 0;
            defender.isKO = true;
            koTargetName = defender.card.name;
        }

        const moveLabel =
            cmd.type === 'power'
                ? 'Attaque Pouvoir (Perce-Armure)'
                : 'Attaque Physique';

        newLogs.push({
            id: `${turn}-${sideKey}-atk`,
            turn,
            actorSide: sideKey,
            actorUsername: side.username,
            fighterName: attacker.card.name,
            actionType: cmd.type,
            damageDealt: finalDamage,
            isCrit,
            armorPierced,
            mitigated,
            koTargetName,
            summary: `${attacker.card.name} lance ${moveLabel} sur ${
                defender.card.name
            } : -${finalDamage} PV${isCrit ? ' (CRITIQUE !)' : ''}${
                mitigated ? ' [Garde adverse]' : ''
            }${koTargetName ? ` — ${koTargetName} est K.O. !` : '.'}`,
        });

        // Si le défenseur tombe K.O. et qu'il reste un allié vivant en réserve, le faire entrer pour la suite
        if (defender.isKO) {
            const nextAliveIdx = opp.fighters.findIndex((f) => !f.isKO);
            if (nextAliveIdx !== -1) {
                opp.activeIndex = nextAliveIdx;
            }
        }
    }

    // PHASE 3 : Vérifier K.O. total ou limite de tours
    const aliveA = next.playerA.fighters.some((f) => !f.isKO);
    const aliveB = next.playerB.fighters.some((f) => !f.isKO);

    if (!aliveA || !aliveB) {
        next.status = 'finished';
        next.winnerSide =
            aliveA && !aliveB ? 'playerA' : !aliveA && aliveB ? 'playerB' : 'draw';
    } else if (turn >= next.maxTurns) {
        next.status = 'finished';
        const ratioA =
            next.playerA.fighters.reduce((s, f) => s + f.currentHp, 0) /
            next.playerA.fighters.reduce((s, f) => s + f.maxHp, 0);
        const ratioB =
            next.playerB.fighters.reduce((s, f) => s + f.currentHp, 0) /
            next.playerB.fighters.reduce((s, f) => s + f.maxHp, 0);
        next.winnerSide =
            ratioA > ratioB ? 'playerA' : ratioB > ratioA ? 'playerB' : 'draw';
    } else {
        // Régénération passive de fin de tour (+1 énergie pour chaque camp)
        next.playerA.energy = Math.min(
            next.playerA.maxEnergy,
            next.playerA.energy + 1
        );
        next.playerB.energy = Math.min(
            next.playerB.maxEnergy,
            next.playerB.energy + 1
        );
        next.turn = turn + 1;
    }

    next.logs = [...newLogs, ...next.logs].slice(0, 80);
    next.updatedAt = new Date().toISOString();

    return next;
}

// ============================================================================
// IA S.H.I.E.L.D. Simulator (3 Niveaux : Recrue, Vétéran, Protocole Oméga)
// ============================================================================

export function generateAISimulatorSquad(
    allCatalogCards: MarvelCard[],
    difficulty: AIDifficulty,
    playerCamp: AlignmentCamp
): {
    username: string;
    camp: AlignmentCamp;
    deckCards: MarvelCard[];
    starterCardIds: number[];
} {
    const meta = AI_DIFFICULTY_METADATA[difficulty];
    const [minOvr, maxOvr] = meta.targetOvrRange;

    // Varier le camp de l'IA (souvent opposé au joueur pour l'immersion Marvel)
    const campChoices: AlignmentCamp[] =
        playerCamp === 'good'
            ? ['bad', 'neutral', 'good']
            : playerCamp === 'bad'
            ? ['good', 'neutral', 'bad']
            : ['good', 'bad'];

    let chosenCamp: AlignmentCamp = campChoices[0];
    let deckCards: MarvelCard[] | null = null;

    // Filtrer le pool selon la difficulté pour obtenir naturellement la bonne tranche OVR
    const cardMaxSingleOvr =
        difficulty === 'recruit' ? 66 : difficulty === 'veteran' ? 82 : 100;
    const cardMinSingleOvr =
        difficulty === 'recruit' ? 32 : difficulty === 'veteran' ? 52 : 62;

    const tunedPool = allCatalogCards.filter((c) => {
        const ovr = computeBaseCardOvr(c);
        return ovr >= cardMinSingleOvr && ovr <= cardMaxSingleOvr;
    });

    for (const candidateCamp of campChoices) {
        const built = buildSmartValidDeck(
            tunedPool.length >= 12 ? tunedPool : allCatalogCards,
            candidateCamp,
            maxOvr,
            difficulty !== 'recruit'
        );
        if (built && computeDeckTotalOvr(built) >= minOvr - 40) {
            chosenCamp = candidateCamp;
            deckCards = built;
            break;
        }
    }

    if (!deckCards) {
        chosenCamp = 'good';
        deckCards =
            buildSmartValidDeck(allCatalogCards, 'good', maxOvr, true) ||
            allCatalogCards.slice(0, 6);
    }

    // Choisir les 3 meilleurs titulaires (avec en pointe un combattant rapide ou endurant)
    const activeSyns = detectDeckSynergies(deckCards);
    const scored = deckCards
        .map((card) => {
            const eff = computeCardEffectiveStats(card, activeSyns).effectiveStats;
            const score =
                eff.speed * 0.25 +
                eff.durability * 0.25 +
                Math.max(
                    eff.strength + eff.combat,
                    eff.power + eff.intelligence
                ) *
                    0.35;
            return { card, score };
        })
        .sort((a, b) => b.score - a.score);

    const starters =
        difficulty === 'recruit'
            ? deckCards.slice(0, 3).map((c) => c.id)
            : scored.slice(0, 3).map((x) => x.card.id);

    const botNames: Record<AIDifficulty, string> = {
        recruit: 'Hologramme S.H.I.E.L.D. Mk-I',
        veteran: 'Simulateur Tactique Stark Mk-IV',
        omega: 'C.E.R.E.B.R.O. Protocole Oméga',
    };

    return {
        username: botNames[difficulty],
        camp: chosenCamp,
        deckCards,
        starterCardIds: starters,
    };
}

/**
 * Décide de l'action de l'IA pour le tour en cours selon son niveau de difficulté.
 */
export function chooseAIBattleAction(
    match: BattleMatchState,
    aiSideKey: 'playerA' | 'playerB' = 'playerB'
): BattleActionCommand {
    const ai = aiSideKey === 'playerA' ? match.playerA : match.playerB;
    const opp = aiSideKey === 'playerA' ? match.playerB : match.playerA;
    const difficulty = match.aiDifficulty ?? 'veteran';

    const active = ai.fighters[ai.activeIndex];
    const target = opp.fighters[opp.activeIndex];
    if (!active || !target) return { type: 'physical' };

    const benchAlive = ai.fighters
        .map((f, index) => ({ fighter: f, index }))
        .filter((x) => !x.fighter.isKO && x.index !== ai.activeIndex);

    const physEst = estimateAttackDamage(active, target, 'physical');
    const powEst = estimateAttackDamage(active, target, 'power');

    // Niveau 1 : Recrue (comportement simple et prévisible)
    if (difficulty === 'recruit') {
        if (ai.energy >= 2 && Math.random() < 0.55) {
            return { type: 'power' };
        }
        if (
            ai.energy >= 1 &&
            active.currentHp < active.maxHp * 0.3 &&
            Math.random() < 0.35
        ) {
            return { type: 'defend' };
        }
        return { type: 'physical' };
    }

    const hpRatio = active.currentHp / active.maxHp;
    const isFaster = active.effectiveStats.speed >= target.effectiveStats.speed;

    // 1. Vérifier un K.O. immédiat garanti (surtout si l'IA a l'Initiative !)
    if (physEst.expectedDamage >= target.currentHp && isFaster) {
        return { type: 'physical' };
    }
    if (ai.energy >= 2 && powEst.expectedDamage >= target.currentHp) {
        return { type: 'power' };
    }

    // 2. Danger critique si l'adversaire a >= 2 énergie (risque d'Attaque Pouvoir adverse)
    const oppPowerThreat = estimateAttackDamage(
        target,
        active,
        opp.energy >= 2 ? 'power' : 'physical'
    ).expectedDamage;

    if (
        ai.energy >= 1 &&
        oppPowerThreat >= active.currentHp &&
        !isFaster
    ) {
        // Protocole Oméga préfère relayer vers un tank frais si disponible, sinon défendre
        if (difficulty === 'omega' && benchAlive.length > 0 && hpRatio < 0.38) {
            const tankiest = [...benchAlive].sort(
                (a, b) => b.fighter.currentHp - a.fighter.currentHp
            )[0];
            if (tankiest.fighter.currentHp > oppPowerThreat * 0.85) {
                return {
                    type: 'relay',
                    targetFighterIndex: tankiest.index,
                };
            }
        }
        if (Math.random() < (difficulty === 'omega' ? 0.85 : 0.55)) {
            return { type: 'defend' };
        }
    }

    // 3. Relais tactique si PV bas et allié en pleine forme sur le banc
    if (
        ai.energy >= 1 &&
        hpRatio < 0.28 &&
        benchAlive.length > 0 &&
        Math.random() < (difficulty === 'omega' ? 0.75 : 0.5)
    ) {
        const bestBench = [...benchAlive].sort(
            (a, b) =>
                b.fighter.currentHp / b.fighter.maxHp -
                a.fighter.currentHp / a.fighter.maxHp
        )[0];
        if (bestBench.fighter.currentHp / bestBench.fighter.maxHp > 0.6) {
            return { type: 'relay', targetFighterIndex: bestBench.index };
        }
    }

    // 4. Utilisation intelligente de l'Attaque Pouvoir (Perce-Armure)
    if (ai.energy >= 2) {
        const gainOverPhysical = powEst.expectedDamage - physEst.expectedDamage;
        const targetIsTank = target.effectiveStats.durability >= 65;

        if (difficulty === 'omega') {
            if (gainOverPhysical >= 18 || targetIsTank || ai.energy >= 4) {
                return { type: 'power' };
            }
        } else if (gainOverPhysical >= 12 || Math.random() < 0.7) {
            return { type: 'power' };
        }
    }

    return { type: 'physical' };
}
