import {
    AIDifficulty,
    AlignmentCamp,
    BoardMinion,
    HandCardInstance,
    HearthstoneLogEntry,
    HearthstoneMatchState,
    HearthstonePlayerSide,
    MarvelCard,
} from '@/types/tcg';
import {
    computeEnergyCurve,
    getCardBattleStats,
    KEYWORD_METADATA,
    normalizeAlignment,
} from '@/services/card-battle-stats';
import {
    getCardSynergyIds,
    isCardInSynergy,
    recomputeBoardSynergyAuras,
    SYNERGY_DEFINITIONS,
} from '@/services/synergies';

export const DECK_SIZE = 12;
export const MAX_COPIES_PER_CARD = 2;
export const STARTING_HERO_HP = 25;
export const STARTING_HAND_SIZE = 3;
export const MAX_BOARD_MINIONS = 5;
export const MAX_HAND_CARDS = 8;
export const MAX_ENERGY_CRYSTALS = 10;

export interface CampDeckRuleMeta {
    id: AlignmentCamp;
    label: string;
    subtitle: string;
    ruleSummary: string;
    accentBadge: string;
    borderGlow: string;
}

export const CAMP_DECK_RULES: Record<AlignmentCamp, CampDeckRuleMeta> = {
    good: {
        id: 'good',
        label: 'Camp Héros',
        subtitle: 'S.H.I.E.L.D. & Avengers',
        ruleSummary: 'Min. 8 cartes Good + max. 4 Neutral (aucune Bad)',
        accentBadge: 'border-sky-400/50 bg-sky-500/15 text-sky-200',
        borderGlow: 'border-sky-400/50 shadow-[0_0_26px_rgba(56,189,248,0.22)]',
    },
    bad: {
        id: 'bad',
        label: 'Camp Vilains',
        subtitle: 'Cabal, Hydra & Sinister',
        ruleSummary: 'Min. 8 cartes Bad + max. 4 Neutral (aucune Good)',
        accentBadge: 'border-red-400/50 bg-red-500/15 text-red-200',
        borderGlow:
            'border-[#ec1d24]/55 shadow-[0_0_26px_rgba(236,29,36,0.25)]',
    },
    neutral: {
        id: 'neutral',
        label: 'Camp Mercenaires',
        subtitle: 'Anti-Héros & Entités Cosmiques',
        ruleSummary:
            'Min. 4 cartes Neutral + max. 8 Good OU Bad (sans mélanger Good et Bad)',
        accentBadge: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
        borderGlow:
            'border-amber-400/50 shadow-[0_0_26px_rgba(251,191,36,0.22)]',
    },
};

export interface AIDifficultyInfo {
    id: AIDifficulty;
    title: string;
    codename: string;
    description: string;
    badgeClass: string;
}

export const AI_SIMULATOR_LEVELS: Record<AIDifficulty, AIDifficultyInfo> = {
    recruit: {
        id: 'recruit',
        title: 'Recrue S.H.I.E.L.D.',
        codename: 'SIM-01 • INITIATION',
        description:
            'Deck d’entraînement équilibré. Idéal pour découvrir la courbe d’Énergie, Rempart et les échanges de plateau.',
        badgeClass: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
    },
    veteran: {
        id: 'veteran',
        title: 'Vétéran Tactique',
        codename: 'SIM-02 • AVENGERS',
        description:
            'Deck construit autour d’Ententes d’équipes Marvel. Gère sa courbe de mana et prend les échanges favorables.',
        badgeClass: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
    },
    omega: {
        id: 'omega',
        title: 'Protocole Oméga',
        codename: 'SIM-03 • MAÎTRE DU PLATEAU',
        description:
            'Deck d’élite avec doublons synergiques : brise les Armures avec ses petits serviteurs, protège ses synergies et calcule le létal.',
        badgeClass: 'border-[#ec1d24]/60 bg-[#ec1d24]/20 text-red-200',
    },
};

// ============================================================================
// Validation Deckbuilder 12 Cartes (Max 2 copies possédées + Règles de Camp)
// ============================================================================

export function countAlignments(cards: MarvelCard[]): {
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

export function canAddCardTo12Deck(
    currentCards: MarvelCard[],
    candidate: MarvelCard,
    camp: AlignmentCamp,
    ownedQuantity: number = 2
): { allowed: boolean; reason?: string } {
    if (currentCards.length >= DECK_SIZE) {
        return { allowed: false, reason: `Deck complet (${DECK_SIZE}/12)` };
    }

    const copiesInDeck = currentCards.filter(
        (c) => c.id === candidate.id
    ).length;
    if (copiesInDeck >= MAX_COPIES_PER_CARD) {
        return { allowed: false, reason: 'Max 2 copies par carte' };
    }
    if (copiesInDeck >= ownedQuantity) {
        return {
            allowed: false,
            reason: `Possédée en ×${ownedQuantity} seulement`,
        };
    }

    const counts = countAlignments(currentCards);
    const align = normalizeAlignment(candidate.alignment);

    if (camp === 'good') {
        if (align === 'bad') {
            return { allowed: false, reason: 'Bad interdit en camp Good' };
        }
        if (align === 'neutral' && counts.neutral >= 4) {
            return { allowed: false, reason: 'Max 4 cartes Neutral atteint' };
        }
    } else if (camp === 'bad') {
        if (align === 'good') {
            return { allowed: false, reason: 'Good interdit en camp Bad' };
        }
        if (align === 'neutral' && counts.neutral >= 4) {
            return { allowed: false, reason: 'Max 4 cartes Neutral atteint' };
        }
    } else {
        // Camp neutral : min 4 neutral + max 8 good OU max 8 bad (sans mélanger good et bad)
        if (align === 'good' && counts.bad > 0) {
            return {
                allowed: false,
                reason: 'Mélange Good + Bad interdit en camp Neutral',
            };
        }
        if (align === 'bad' && counts.good > 0) {
            return {
                allowed: false,
                reason: 'Mélange Good + Bad interdit en camp Neutral',
            };
        }

        const neutralsAfter = counts.neutral + (align === 'neutral' ? 1 : 0);
        const remainingSlotsAfter = DECK_SIZE - (currentCards.length + 1);
        if (neutralsAfter + remainingSlotsAfter < 4) {
            return {
                allowed: false,
                reason: 'Réserve au moins 4 places pour des cartes Neutral',
            };
        }
    }

    return { allowed: true };
}

export function validate12CardDeck(
    cards: MarvelCard[],
    camp: AlignmentCamp,
    ownedQuantities?: ReadonlyMap<number, number>
): { valid: boolean; errors: string[]; averageCost: number } {
    const errors: string[] = [];

    if (cards.length !== DECK_SIZE) {
        errors.push(
            `Le deck doit contenir exactement ${DECK_SIZE} cartes (${cards.length}/${DECK_SIZE}).`
        );
    }

    const copyCounts = new Map<number, number>();
    for (const c of cards) {
        copyCounts.set(c.id, (copyCounts.get(c.id) || 0) + 1);
    }

    for (const [cardId, count] of copyCounts.entries()) {
        if (count > MAX_COPIES_PER_CARD) {
            errors.push(`Maximum ${MAX_COPIES_PER_CARD} copies d’une même carte.`);
            break;
        }
        if (ownedQuantities && count > (ownedQuantities.get(cardId) || 0)) {
            errors.push(
                `Tu ne possèdes pas assez d’exemplaires de la carte #${cardId}.`
            );
            break;
        }
    }

    const counts = countAlignments(cards);
    if (camp === 'good') {
        if (counts.bad > 0) {
            errors.push('Aucune carte Bad n’est autorisée en camp Good.');
        }
        if (counts.neutral > 4) {
            errors.push('Maximum 4 cartes Neutral en camp Good.');
        }
        if (cards.length === DECK_SIZE && counts.good < 8) {
            errors.push('Minimum 8 cartes Good requises en camp Good.');
        }
    } else if (camp === 'bad') {
        if (counts.good > 0) {
            errors.push('Aucune carte Good n’est autorisée en camp Bad.');
        }
        if (counts.neutral > 4) {
            errors.push('Maximum 4 cartes Neutral en camp Bad.');
        }
        if (cards.length === DECK_SIZE && counts.bad < 8) {
            errors.push('Minimum 8 cartes Bad requises en camp Bad.');
        }
    } else {
        if (counts.good > 0 && counts.bad > 0) {
            errors.push(
                'En camp Neutral, les alliés non-neutres doivent être uniquement Good OU uniquement Bad.'
            );
        }
        if (cards.length === DECK_SIZE && counts.neutral < 4) {
            errors.push('Minimum 4 cartes Neutral requises en camp Neutral.');
        }
    }

    const curve = computeEnergyCurve(cards);
    return {
        valid: errors.length === 0,
        errors,
        averageCost: curve.averageCost,
    };
}

/**
 * Construit automatiquement un deck valide de 12 cartes avec une vraie courbe d'Énergie
 * (1–3, 4–6, 7–9) et des Ententes Marvel, en respectant les quantités possédées.
 */
export function buildAuto12CardDeck(
    availableCards: Array<{ card: MarvelCard; quantity: number }>,
    camp: AlignmentCamp,
    preferSynergies: boolean = true
): MarvelCard[] | null {
    // Aplatir selon max 2 copies possédées
    let poolEntries: MarvelCard[] = [];
    for (const { card, quantity } of availableCards) {
        const copies = Math.min(MAX_COPIES_PER_CARD, Math.max(0, quantity));
        const align = normalizeAlignment(card.alignment);
        if (camp === 'good' && align === 'bad') continue;
        if (camp === 'bad' && align === 'good') continue;

        for (let i = 0; i < copies; i++) {
            poolEntries.push(card);
        }
    }

    if (camp === 'neutral') {
        const gTotal = poolEntries.filter(
            (c) => normalizeAlignment(c.alignment) === 'good'
        ).length;
        const bTotal = poolEntries.filter(
            (c) => normalizeAlignment(c.alignment) === 'bad'
        ).length;
        const partner: AlignmentCamp = bTotal > gTotal ? 'bad' : 'good';
        poolEntries = poolEntries.filter((c) => {
            const a = normalizeAlignment(c.alignment);
            return a === 'neutral' || a === partner;
        });
    }

    if (poolEntries.length < DECK_SIZE) return null;

    const qtyMap = new Map<number, number>();
    for (const { card, quantity } of availableCards) {
        qtyMap.set(card.id, quantity);
    }

    // Prioriser une équipe synergique bien représentée dans le pool
    let prioritySynId: string | null = null;
    if (preferSynergies) {
        let bestCount = 0;
        for (const syn of SYNERGY_DEFINITIONS) {
            const c = poolEntries.filter((card) =>
                isCardInSynergy(card, syn)
            ).length;
            if (c > bestCount) {
                bestCount = c;
                prioritySynId = syn.id;
            }
        }
    }

    // Trier le pool pour équilibrer synergies + courbe d'énergie (idéal : 5 early, 4 mid, 3 late)
    const uniquePool = Array.from(
        new Map(poolEntries.map((c) => [c.id, c])).values()
    );

    const scoredPool = uniquePool
        .map((card) => {
            const stats = getCardBattleStats(card);
            const syns = getCardSynergyIds(card);
            const synBoost =
                prioritySynId && syns.includes(prioritySynId as never) ? 25 : 0;
            const neutralPriority =
                camp === 'neutral' &&
                normalizeAlignment(card.alignment) === 'neutral'
                    ? 40
                    : 0;
            return { card, stats, score: synBoost + neutralPriority };
        })
        .sort((a, b) => b.score - a.score || a.stats.cost - b.stats.cost);

    const draft: MarvelCard[] = [];
    const targetBuckets = { early: 5, mid: 4, late: 3 };
    const currentBuckets = { early: 0, mid: 0, late: 0 };

    // Passe 1 : remplir en respectant les quotas idéaux de courbe d'énergie
    for (const { card, stats } of scoredPool) {
        if (draft.length >= DECK_SIZE) break;
        const bucket =
            stats.cost <= 3 ? 'early' : stats.cost <= 6 ? 'mid' : 'late';
        if (currentBuckets[bucket] >= targetBuckets[bucket]) continue;

        const maxCopies = Math.min(
            MAX_COPIES_PER_CARD,
            qtyMap.get(card.id) || 1
        );
        for (let copy = 0; copy < maxCopies; copy++) {
            if (
                draft.length >= DECK_SIZE ||
                currentBuckets[bucket] >= targetBuckets[bucket]
            ) {
                break;
            }
            const check = canAddCardTo12Deck(draft, card, camp, maxCopies);
            if (check.allowed) {
                draft.push(card);
                currentBuckets[bucket] += 1;
            }
        }
    }

    // Passe 2 : compléter les éventuels slots restants avec n'importe quelle carte légale
    for (const { card } of scoredPool) {
        if (draft.length >= DECK_SIZE) break;
        const maxCopies = Math.min(
            MAX_COPIES_PER_CARD,
            qtyMap.get(card.id) || 1
        );
        for (let copy = 0; copy < maxCopies; copy++) {
            if (draft.length >= DECK_SIZE) break;
            if (canAddCardTo12Deck(draft, card, camp, maxCopies).allowed) {
                draft.push(card);
            }
        }
    }

    const checkFinal = validate12CardDeck(draft, camp, qtyMap);
    return checkFinal.valid ? draft : null;
}

// ============================================================================
// Moteur de Jeu Hearthstone Simplifié (25 PV, 12 Cartes, 5 Plateau, 1–10⚡)
// ============================================================================

function shuffleList<T>(items: T[]): T[] {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function cloneState(state: HearthstoneMatchState): HearthstoneMatchState {
    return JSON.parse(JSON.stringify(state)) as HearthstoneMatchState;
}

function makeDeckInstances(
    cards: MarvelCard[],
    prefix: string
): HandCardInstance[] {
    return shuffleList(cards).map((card, index) => ({
        instanceId: `${prefix}-card-${index}-${card.id}-${Math.random()
            .toString(36)
            .slice(2, 6)}`,
        card,
        stats: getCardBattleStats(card),
    }));
}

function drawOneCard(
    side: HearthstonePlayerSide,
    sideKey: 'player' | 'opponent',
    turn: number,
    logs: HearthstoneLogEntry[]
): void {
    if (side.deck.length === 0) {
        side.fatigueCounter += 1;
        side.heroHp = Math.max(0, side.heroHp - side.fatigueCounter);
        logs.unshift({
            id: `fatigue-${turn}-${sideKey}-${side.fatigueCounter}-${Math.random()}`,
            turn,
            side: sideKey,
            actorUsername: side.username,
            type: 'fatigue',
            summary: `Deck épuisé ! ${side.username} subit -${side.fatigueCounter} PV de fatigue.`,
        });
        return;
    }

    const [nextCard, ...rest] = side.deck;
    side.deck = rest;

    if (side.hand.length >= MAX_HAND_CARDS) {
        logs.unshift({
            id: `burn-${turn}-${nextCard.instanceId}`,
            turn,
            side: sideKey,
            actorUsername: side.username,
            type: 'turn',
            summary: `Main pleine (${MAX_HAND_CARDS}) ! ${nextCard.card.name} est défaussée.`,
        });
        return;
    }

    side.hand.push(nextCard);
}

function checkAndApplyWinner(state: HearthstoneMatchState): void {
    const pDead = state.player.heroHp <= 0;
    const oDead = state.opponent.heroHp <= 0;
    if (pDead && oDead) {
        state.status = 'finished';
        state.winner = 'draw';
    } else if (oDead) {
        state.status = 'finished';
        state.winner = 'player';
    } else if (pDead) {
        state.status = 'finished';
        state.winner = 'opponent';
    }
}

export function createHearthstoneMatch(params: {
    playerUsername: string;
    playerCamp: AlignmentCamp;
    playerDeckCards: MarvelCard[];
    opponentUsername: string;
    opponentCamp: AlignmentCamp;
    opponentDeckCards: MarvelCard[];
    aiDifficulty: AIDifficulty;
}): HearthstoneMatchState {
    const pAll = makeDeckInstances(params.playerDeckCards, 'p');
    const oAll = makeDeckInstances(params.opponentDeckCards, 'ai');

    const playerSide: HearthstonePlayerSide = {
        playerId: 'local-player',
        username: params.playerUsername,
        camp: params.playerCamp,
        heroHp: STARTING_HERO_HP,
        maxHeroHp: STARTING_HERO_HP,
        energy: 1,
        maxEnergy: 1,
        hand: pAll.slice(0, STARTING_HAND_SIZE),
        deck: pAll.slice(STARTING_HAND_SIZE),
        board: [],
        fatigueCounter: 0,
        activeSynergies: [],
    };

    const opponentSide: HearthstonePlayerSide = {
        playerId: `ai-${params.aiDifficulty}`,
        username: params.opponentUsername,
        camp: params.opponentCamp,
        heroHp: STARTING_HERO_HP,
        maxHeroHp: STARTING_HERO_HP,
        energy: 0,
        maxEnergy: 0,
        hand: oAll.slice(0, STARTING_HAND_SIZE),
        deck: oAll.slice(STARTING_HAND_SIZE),
        board: [],
        fatigueCounter: 0,
        activeSynergies: [],
    };

    const logs: HearthstoneLogEntry[] = [
        {
            id: 'match-start',
            turn: 1,
            side: 'player',
            actorUsername: params.playerUsername,
            type: 'turn',
            summary: `Duel engagé sur Battleworld ! Main de départ : 3 cartes + pioche du Tour 1 (1 ⚡).`,
        },
    ];

    // Pioche du Tour 1 pour le joueur qui commence
    drawOneCard(playerSide, 'player', 1, logs);

    const nowIso = new Date().toISOString();
    return {
        id: `hs-${Date.now()}`,
        mode: 'ai',
        aiDifficulty: params.aiDifficulty,
        status: 'in_progress',
        turn: 1,
        activeSide: 'player',
        player: playerSide,
        opponent: opponentSide,
        winner: null,
        logs,
        createdAt: nowIso,
        updatedAt: nowIso,
    };
}

export interface PlayMinionEffectReport {
    playedMinionId: string;
    cardName: string;
    keywordTriggered?: 'deflagration' | 'stratege';
    deflagrationTarget?:
        | { type: 'hero'; damage: number }
        | { type: 'minion'; instanceId: string; cardName: string; damage: number };
}

/**
 * Pose une carte depuis la main sur le plateau, applique son Cri de guerre éventuel
 * (Déflagration / Stratège) et recalcule dynamiquement les Synergies de plateau (2+ vivants).
 */
export function playCardFromHand(
    currentState: HearthstoneMatchState,
    sideKey: 'player' | 'opponent',
    handInstanceId: string
): { state: HearthstoneMatchState; effect: PlayMinionEffectReport | null } {
    if (
        currentState.status !== 'in_progress' ||
        currentState.activeSide !== sideKey
    ) {
        return { state: currentState, effect: null };
    }

    const next = cloneState(currentState);
    const acting = sideKey === 'player' ? next.player : next.opponent;
    const enemy = sideKey === 'player' ? next.opponent : next.player;

    const handIdx = acting.hand.findIndex(
        (c) => c.instanceId === handInstanceId
    );
    if (handIdx === -1) return { state: currentState, effect: null };

    const handItem = acting.hand[handIdx];
    if (
        acting.energy < handItem.stats.cost ||
        acting.board.length >= MAX_BOARD_MINIONS
    ) {
        return { state: currentState, effect: null };
    }

    acting.energy -= handItem.stats.cost;
    acting.hand.splice(handIdx, 1);

    const prevSynCount = acting.activeSynergies.length;

    const newMinion: BoardMinion = {
        instanceId: handItem.instanceId,
        card: handItem.card,
        baseCost: handItem.stats.cost,
        baseAtk: handItem.stats.atk,
        baseHp: handItem.stats.hp,
        auraAtkBonus: 0,
        auraHpBonus: 0,
        effectiveAtk: handItem.stats.atk,
        maxHp: handItem.stats.hp,
        currentHp: handItem.stats.hp,
        keyword: handItem.stats.keyword,
        deflagrationDamage: handItem.stats.deflagrationDamage,
        hasArmor: handItem.stats.keyword === 'armure',
        canAttack: handItem.stats.keyword === 'celerite',
        attacksMadeThisTurn: 0,
        synergyIds: [],
    };

    acting.board.push(newMinion);

    const auraRes = recomputeBoardSynergyAuras(acting.board);
    acting.board = auraRes.updatedBoard;
    acting.activeSynergies = auraRes.activeSynergies;

    const kwLabel = KEYWORD_METADATA[newMinion.keyword].label;
    next.logs.unshift({
        id: `play-${next.turn}-${newMinion.instanceId}`,
        turn: next.turn,
        side: sideKey,
        actorUsername: acting.username,
        type: 'play',
        summary: `${acting.username} invoque ${newMinion.card.name} (${newMinion.baseCost}⚡ • ${newMinion.effectiveAtk}/${newMinion.currentHp} • ${kwLabel}).`,
    });

    if (acting.activeSynergies.length > prevSynCount) {
        const latestSyn = acting.activeSynergies[0];
        if (latestSyn) {
            next.logs.unshift({
                id: `syn-${next.turn}-${newMinion.instanceId}`,
                turn: next.turn,
                side: sideKey,
                actorUsername: acting.username,
                type: 'synergy',
                summary: `Entente activée : ${latestSyn.name} (+${latestSyn.atkBonus} ATK / +${latestSyn.hpBonus} PV tant qu’ils restent en vie) !`,
            });
        }
    }

    const effect: PlayMinionEffectReport = {
        playedMinionId: newMinion.instanceId,
        cardName: newMinion.card.name,
    };

    // Résolution des mots-clés à l'arrivée (Battlecry)
    if (newMinion.keyword === 'stratege') {
        effect.keywordTriggered = 'stratege';
        drawOneCard(acting, sideKey, next.turn, next.logs);
        next.logs.unshift({
            id: `kw-strat-${next.turn}-${newMinion.instanceId}`,
            turn: next.turn,
            side: sideKey,
            actorUsername: acting.username,
            type: 'keyword',
            summary: `Stratège (${newMinion.card.name}) : ${acting.username} pioche 1 carte.`,
        });
    } else if (newMinion.keyword === 'deflagration') {
        effect.keywordTriggered = 'deflagration';
        const dmg = newMinion.deflagrationDamage;

        // Choisir une cible ennemie aléatoire (serviteurs ennemis vivants ou Héros ennemi)
        const targets: Array<
            { type: 'hero' } | { type: 'minion'; index: number }
        > = [{ type: 'hero' }];
        enemy.board.forEach((m, idx) => {
            if (m.currentHp > 0) targets.push({ type: 'minion', index: idx });
        });

        const chosen = targets[Math.floor(Math.random() * targets.length)];
        if (chosen.type === 'hero') {
            enemy.heroHp = Math.max(0, enemy.heroHp - dmg);
            effect.deflagrationTarget = { type: 'hero', damage: dmg };
            next.logs.unshift({
                id: `kw-def-${next.turn}-${newMinion.instanceId}`,
                turn: next.turn,
                side: sideKey,
                actorUsername: acting.username,
                type: 'keyword',
                summary: `Déflagration (${newMinion.card.name}) : inflige ${dmg} dégât(s) à ${enemy.username} !`,
            });
        } else {
            const victim = enemy.board[chosen.index];
            effect.deflagrationTarget = {
                type: 'minion',
                instanceId: victim.instanceId,
                cardName: victim.card.name,
                damage: dmg,
            };
            if (victim.hasArmor) {
                victim.hasArmor = false;
                next.logs.unshift({
                    id: `kw-def-${next.turn}-${newMinion.instanceId}`,
                    turn: next.turn,
                    side: sideKey,
                    actorUsername: acting.username,
                    type: 'keyword',
                    summary: `Déflagration (${newMinion.card.name}) brise l’Armure de ${victim.card.name} !`,
                });
            } else {
                victim.currentHp -= dmg;
                const died = victim.currentHp <= 0;
                next.logs.unshift({
                    id: `kw-def-${next.turn}-${newMinion.instanceId}`,
                    turn: next.turn,
                    side: sideKey,
                    actorUsername: acting.username,
                    type: 'keyword',
                    summary: `Déflagration (${newMinion.card.name}) touche ${victim.card.name} (-${dmg} PV)${
                        died ? ' et l’élimine !' : '.'
                    }`,
                });
                const enemyAura = recomputeBoardSynergyAuras(enemy.board);
                enemy.board = enemyAura.updatedBoard;
                enemy.activeSynergies = enemyAura.activeSynergies;
            }
        }
    }

    checkAndApplyWinner(next);
    next.logs = next.logs.slice(0, 60);
    next.updatedAt = new Date().toISOString();

    return { state: next, effect };
}

export type AttackTargetSpec =
    | { type: 'hero' }
    | { type: 'minion'; instanceId: string };

/**
 * Vérifie si une cible ennemie est légalement attaquable (en tenant compte de Rempart / Provocation).
 */
export function isTargetBlockedByRempart(
    enemyBoard: BoardMinion[],
    target: AttackTargetSpec
): boolean {
    const remparts = enemyBoard.filter(
        (m) => m.currentHp > 0 && m.keyword === 'rempart'
    );
    if (remparts.length === 0) return false;

    if (target.type === 'hero') return true;
    const targetMinion = enemyBoard.find(
        (m) => m.instanceId === target.instanceId
    );
    return !targetMinion || targetMinion.keyword !== 'rempart';
}

/**
 * Résout l'attaque d'un serviteur prêt contre un serviteur ennemi ou le Héros adverse.
 */
export function attackWithMinion(
    currentState: HearthstoneMatchState,
    sideKey: 'player' | 'opponent',
    attackerInstanceId: string,
    target: AttackTargetSpec
): { state: HearthstoneMatchState; valid: boolean; blockedReason?: string } {
    if (
        currentState.status !== 'in_progress' ||
        currentState.activeSide !== sideKey
    ) {
        return { state: currentState, valid: false };
    }

    const next = cloneState(currentState);
    const acting = sideKey === 'player' ? next.player : next.opponent;
    const enemy = sideKey === 'player' ? next.opponent : next.player;

    const attacker = acting.board.find(
        (m) => m.instanceId === attackerInstanceId
    );
    if (!attacker || !attacker.canAttack || attacker.currentHp <= 0) {
        return {
            state: currentState,
            valid: false,
            blockedReason: 'Ce personnage ne peut pas attaquer ce tour-ci.',
        };
    }

    if (isTargetBlockedByRempart(enemy.board, target)) {
        return {
            state: currentState,
            valid: false,
            blockedReason:
                'Bloqué par Rempart ! Tu dois d’abord éliminer le personnage ennemi avec Rempart.',
        };
    }

    attacker.canAttack = false;
    attacker.attacksMadeThisTurn += 1;

    if (target.type === 'hero') {
        const dmg = attacker.effectiveAtk;
        enemy.heroHp = Math.max(0, enemy.heroHp - dmg);
        next.logs.unshift({
            id: `atk-hero-${next.turn}-${attacker.instanceId}-${Math.random()}`,
            turn: next.turn,
            side: sideKey,
            actorUsername: acting.username,
            type: 'attack',
            summary: `${attacker.card.name} frappe directement ${enemy.username} (-${dmg} PV) !`,
        });
    } else {
        const defender = enemy.board.find(
            (m) => m.instanceId === target.instanceId
        );
        if (!defender) return { state: currentState, valid: false };

        const atkDamage = attacker.effectiveAtk;
        const counterDamage = defender.effectiveAtk;

        let defNote = `-${atkDamage} PV`;
        if (defender.hasArmor && atkDamage > 0) {
            defender.hasArmor = false;
            defNote = 'Armure brisée (0 PV)';
        } else {
            defender.currentHp -= atkDamage;
        }

        let atkNote = `-${counterDamage} PV`;
        if (attacker.hasArmor && counterDamage > 0) {
            attacker.hasArmor = false;
            atkNote = 'Armure brisée (0 PV)';
        } else {
            attacker.currentHp -= counterDamage;
        }

        const defDied = defender.currentHp <= 0;
        const atkDied = attacker.currentHp <= 0;

        next.logs.unshift({
            id: `atk-min-${next.turn}-${attacker.instanceId}-${Math.random()}`,
            turn: next.turn,
            side: sideKey,
            actorUsername: acting.username,
            type: 'attack',
            summary: `${attacker.card.name} (${atkNote}) affronte ${
                defender.card.name
            } (${defNote})${defDied ? ` — ${defender.card.name} K.O.` : ''}${
                atkDied ? ` — ${attacker.card.name} K.O.` : ''
            }.`,
        });

        // Recalcul dynamique des Synergies de plateau après les éventuelles morts !
        const nextActingAura = recomputeBoardSynergyAuras(acting.board);
        acting.board = nextActingAura.updatedBoard;
        acting.activeSynergies = nextActingAura.activeSynergies;

        const nextEnemyAura = recomputeBoardSynergyAuras(enemy.board);
        enemy.board = nextEnemyAura.updatedBoard;
        enemy.activeSynergies = nextEnemyAura.activeSynergies;
    }

    checkAndApplyWinner(next);
    next.logs = next.logs.slice(0, 60);
    next.updatedAt = new Date().toISOString();

    return { state: next, valid: true };
}

/**
 * Termine le tour du côté actif et prépare le début du tour de l'autre joueur :
 * +1 Énergie max (jusqu'à 10), recharge complète d'Énergie, réveil des serviteurs et pioche d'1 carte.
 */
export function switchActiveTurn(
    currentState: HearthstoneMatchState
): HearthstoneMatchState {
    if (currentState.status !== 'in_progress') return currentState;

    const next = cloneState(currentState);
    const nextActiveSide: 'player' | 'opponent' =
        next.activeSide === 'player' ? 'opponent' : 'player';

    if (nextActiveSide === 'player') {
        next.turn += 1;
    }

    next.activeSide = nextActiveSide;
    const incoming = nextActiveSide === 'player' ? next.player : next.opponent;

    incoming.maxEnergy = Math.min(MAX_ENERGY_CRYSTALS, incoming.maxEnergy + 1);
    incoming.energy = incoming.maxEnergy;

    for (const minion of incoming.board) {
        minion.canAttack = true;
        minion.attacksMadeThisTurn = 0;
    }

    drawOneCard(incoming, nextActiveSide, next.turn, next.logs);
    checkAndApplyWinner(next);

    next.logs = next.logs.slice(0, 60);
    next.updatedAt = new Date().toISOString();
    return next;
}

// ============================================================================
// IA S.H.I.E.L.D. Simulator (3 Difficultés : Recrue, Vétéran, Protocole Oméga)
// ============================================================================

export function generateAISimulator12Deck(
    catalogCards: MarvelCard[],
    difficulty: AIDifficulty,
    playerCamp: AlignmentCamp
): {
    username: string;
    camp: AlignmentCamp;
    deckCards: MarvelCard[];
} {
    const campOrder: AlignmentCamp[] =
        playerCamp === 'good'
            ? ['bad', 'neutral', 'good']
            : playerCamp === 'bad'
            ? ['good', 'neutral', 'bad']
            : ['good', 'bad'];

    const poolWithQty = catalogCards
        .filter((c) => {
            if (difficulty === 'recruit') {
                return c.rarity === 'common' || c.rarity === 'rare' || c.rarity === 'epic';
            }
            return true;
        })
        .map((card) => ({
            card,
            quantity: difficulty === 'omega' ? 2 : difficulty === 'veteran' ? 2 : 1,
        }));

    let chosenCamp: AlignmentCamp = campOrder[0];
    let deckCards: MarvelCard[] | null = null;

    for (const c of campOrder) {
        const built = buildAuto12CardDeck(
            poolWithQty,
            c,
            difficulty !== 'recruit'
        );
        if (built && built.length === DECK_SIZE) {
            chosenCamp = c;
            deckCards = built;
            break;
        }
    }

    if (!deckCards) {
        chosenCamp = 'good';
        deckCards = catalogCards
            .filter((c) => normalizeAlignment(c.alignment) === 'good')
            .slice(0, DECK_SIZE);
    }

    const aiNames: Record<AIDifficulty, string> = {
        recruit: 'S.H.I.E.L.D. Bot Mk-I (Recrue)',
        veteran: 'Simulateur Stark Mk-IV (Vétéran)',
        omega: 'Docteur Fatalis IA (Oméga)',
    };

    return {
        username: aiNames[difficulty],
        camp: chosenCamp,
        deckCards,
    };
}

export type AIPlannedStep =
    | { type: 'play'; handInstanceId: string }
    | {
          type: 'attack';
          attackerInstanceId: string;
          target: AttackTargetSpec;
      }
    | { type: 'end_turn' };

/**
 * Calcule la prochaine micro-action de l'IA pendant son tour (jouée séquentiellement
 * avec animations sur le plateau `/arena/battle`).
 */
export function computeNextAIMove(
    state: HearthstoneMatchState
): AIPlannedStep {
    if (state.status !== 'in_progress' || state.activeSide !== 'opponent') {
        return { type: 'end_turn' };
    }

    const ai = state.opponent;
    const player = state.player;
    const difficulty = state.aiDifficulty;

    // 1. Jouer des cartes depuis la main tant qu'il reste de l'Énergie et de la place sur le plateau (< 5)
    if (ai.board.length < MAX_BOARD_MINIONS) {
        const playable = ai.hand.filter((c) => c.stats.cost <= ai.energy);
        if (playable.length > 0) {
            if (difficulty === 'recruit') {
                const randomCard =
                    playable[Math.floor(Math.random() * playable.length)];
                return { type: 'play', handInstanceId: randomCard.instanceId };
            }

            // Vétéran & Oméga : prioriser Synergies de plateau, Célérité/Stratège et coût d'énergie optimal
            const boardCardSyns = new Set(
                ai.board.flatMap((m) => getCardSynergyIds(m.card))
            );

            const scored = [...playable].sort((a, b) => {
                const aSyn = getCardSynergyIds(a.card).some((s) =>
                    boardCardSyns.has(s)
                )
                    ? 3
                    : 0;
                const bSyn = getCardSynergyIds(b.card).some((s) =>
                    boardCardSyns.has(s)
                )
                    ? 3
                    : 0;
                const scoreA = a.stats.cost * 2 + aSyn;
                const scoreB = b.stats.cost * 2 + bSyn;
                return scoreB - scoreA;
            });

            return { type: 'play', handInstanceId: scored[0].instanceId };
        }
    }

    // 2. Attaquer avec les serviteurs prêts (`canAttack === true`)
    const readyAttackers = ai.board.filter(
        (m) => m.canAttack && m.currentHp > 0
    );
    if (readyAttackers.length === 0) {
        return { type: 'end_turn' };
    }

    const playerTaunts = player.board.filter(
        (m) => m.currentHp > 0 && m.keyword === 'rempart'
    );

    // S'il y a au moins un Rempart en face, l'IA est obligée de l'attaquer
    if (playerTaunts.length > 0) {
        const targetTaunt = playerTaunts[0];

        // Oméga : si la cible a Armure, utiliser d'abord le plus petit attaquant pour briser l'Armure !
        if (difficulty === 'omega' && targetTaunt.hasArmor) {
            const weakest = [...readyAttackers].sort(
                (a, b) => a.effectiveAtk - b.effectiveAtk
            )[0];
            return {
                type: 'attack',
                attackerInstanceId: weakest.instanceId,
                target: { type: 'minion', instanceId: targetTaunt.instanceId },
            };
        }

        // Chercher un échange exact qui tue le Rempart en survivant si possible
        const smartKiller = readyAttackers.find(
            (m) =>
                !targetTaunt.hasArmor &&
                m.effectiveAtk >= targetTaunt.currentHp &&
                (m.hasArmor || m.currentHp > targetTaunt.effectiveAtk)
        );
        const chosen = smartKiller || readyAttackers[0];

        return {
            type: 'attack',
            attackerInstanceId: chosen.instanceId,
            target: { type: 'minion', instanceId: targetTaunt.instanceId },
        };
    }

    // Pas de Rempart en face : vérifier d'abord si l'IA a le LÉTAL direct sur le Héros joueur !
    const totalReadyDamage = readyAttackers.reduce(
        (s, m) => s + m.effectiveAtk,
        0
    );
    if (difficulty !== 'recruit' && totalReadyDamage >= player.heroHp) {
        return {
            type: 'attack',
            attackerInstanceId: readyAttackers[0].instanceId,
            target: { type: 'hero' },
        };
    }

    const attacker =
        difficulty === 'omega'
            ? [...readyAttackers].sort(
                  (a, b) => a.effectiveAtk - b.effectiveAtk
              )[0]
            : readyAttackers[0];

    // Recrue attaque majoritairement le Héros ou une cible aléatoire
    if (difficulty === 'recruit') {
        if (player.board.length > 0 && Math.random() < 0.45) {
            const rnd =
                player.board[Math.floor(Math.random() * player.board.length)];
            return {
                type: 'attack',
                attackerInstanceId: attacker.instanceId,
                target: { type: 'minion', instanceId: rnd.instanceId },
            };
        }
        return {
            type: 'attack',
            attackerInstanceId: attacker.instanceId,
            target: { type: 'hero' },
        };
    }

    // Vétéran & Oméga : chercher un échange de valeur (tuer un serviteur dangereux en survivant)
    if (difficulty === 'omega') {
        const armoredThreat = player.board.find(
            (m) => m.hasArmor && m.effectiveAtk >= 4
        );
        if (armoredThreat && attacker.effectiveAtk <= 3) {
            return {
                type: 'attack',
                attackerInstanceId: attacker.instanceId,
                target: {
                    type: 'minion',
                    instanceId: armoredThreat.instanceId,
                },
            };
        }
    }

    const valueTrade = player.board
        .filter(
            (m) =>
                !m.hasArmor &&
                attacker.effectiveAtk >= m.currentHp &&
                (attacker.hasArmor || attacker.currentHp > m.effectiveAtk)
        )
        .sort((a, b) => b.effectiveAtk - a.effectiveAtk)[0];

    if (valueTrade) {
        return {
            type: 'attack',
            attackerInstanceId: attacker.instanceId,
            target: { type: 'minion', instanceId: valueTrade.instanceId },
        };
    }

    // Si un serviteur ennemi menace de gros dégâts (>= 6 ATK), l'éliminer même en échange 1-pour-1
    const bigThreat = player.board.find(
        (m) =>
            !m.hasArmor &&
            m.effectiveAtk >= 6 &&
            attacker.effectiveAtk >= m.currentHp
    );
    if (bigThreat) {
        return {
            type: 'attack',
            attackerInstanceId: attacker.instanceId,
            target: { type: 'minion', instanceId: bigThreat.instanceId },
        };
    }

    // Sinon : pression directe sur les 25 PV du Héros joueur !
    return {
        type: 'attack',
        attackerInstanceId: attacker.instanceId,
        target: { type: 'hero' },
    };
}
