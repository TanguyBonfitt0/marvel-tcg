import {
    AIDifficulty,
    ConquestBoardCard,
    ConquestHandCard,
    ConquestLocationState,
    ConquestLogEntry,
    ConquestMatchState,
    ConquestPlayerSide,
    LocationId,
    MarvelCard,
    MatchSideKey,
    PlayableCamp,
    RevealPowerId,
    StagedPlacement,
} from '@/types/tcg';
import {
    canDeployCardToLocation,
    computeCardOvrScore,
    computeLocationCardBonus,
    drawThreeRandomLocations,
    MARVEL_LOCATIONS,
    MAX_CARDS_PER_LOCATION,
    normalizeAlignment,
} from '@/services/locations';
import {
    detectLocationSynergies,
    getCardSynergyIds,
    isCardInSynergy,
    LOCATION_TEAM_COMBO_PCT,
    SYNERGY_DEFINITIONS,
} from '@/services/synergies';

export const SQUAD_SIZE = 6;
export const MAX_ELITE_85_CARDS = 2;
export const MAX_NEUTRAL_MERCENARIES = 2;
export const MIN_CAMP_CORE_CARDS = 4;
export const MAX_CONQUEST_TURNS = 5;

export const TURN_OVR_BUDGETS: Readonly<Record<number, number | null>> = {
    1: 65,
    2: 85,
    3: 120,
    4: 165,
    5: null, // Illimité au Tour 5
};

export function getTurnOvrBudget(turn: number): number | null {
    if (turn >= 5) return null;
    return TURN_OVR_BUDGETS[turn] ?? 65;
}

export interface PlayableCampMeta {
    id: PlayableCamp;
    label: string;
    subtitle: string;
    ruleSummary: string;
    accentBadge: string;
    borderGlow: string;
}

/**
 * Seuls 2 camps sont jouables : Héros (good) et Vilains (bad).
 * Les cartes Neutral (Anti-Héros) servent de mercenaires recrutables par les deux camps (0 à 2 max).
 */
export const PLAYABLE_CAMP_RULES: Record<PlayableCamp, PlayableCampMeta> = {
    good: {
        id: 'good',
        label: 'Camp Héros',
        subtitle: 'Avengers, X-Men & Gardiens',
        ruleSummary:
            '4 à 6 cartes Good + 0 à 2 Mercenaires Neutral (aucun Bad • max 2 cartes 85+ OVR)',
        accentBadge: 'border-sky-400/55 bg-sky-500/15 text-sky-200',
        borderGlow: 'border-sky-400/60 shadow-[0_0_26px_rgba(56,189,248,0.22)]',
    },
    bad: {
        id: 'bad',
        label: 'Camp Vilains',
        subtitle: 'Cabal, Sinister Six & Klyntar',
        ruleSummary:
            '4 à 6 cartes Bad + 0 à 2 Mercenaires Neutral (aucun Good • max 2 cartes 85+ OVR)',
        accentBadge: 'border-red-400/55 bg-red-500/15 text-red-200',
        borderGlow:
            'border-[#ec1d24]/60 shadow-[0_0_26px_rgba(236,29,36,0.25)]',
    },
};

export interface RevealPowerMeta {
    id: RevealPowerId;
    label: string;
    dominantStatLabel: string;
    shortDesc: string;
    fullDesc: string;
    badgeClass: string;
}

export const REVEAL_POWER_METADATA: Record<RevealPowerId, RevealPowerMeta> = {
    cogneur: {
        id: 'cogneur',
        label: 'Cogneur',
        dominantStatLabel: 'Force max',
        shortDesc: '-20 % ennemi faible',
        fullDesc:
            'Révélation : réduit de 20 % la puissance de la carte ennemie la plus faible sur ce lieu.',
        badgeClass: 'border-amber-400/70 bg-amber-950/90 text-amber-200',
    },
    tacticien: {
        id: 'tacticien',
        label: 'Tacticien',
        dominantStatLabel: 'Intelligence max',
        shortDesc: 'Coupe Entente ennemie',
        fullDesc:
            'Révélation : annule le bonus d’Entente adverse (+20 %) sur ce lieu pour ce tour.',
        badgeClass: 'border-cyan-400/70 bg-cyan-950/90 text-cyan-200',
    },
    vitesse: {
        id: 'vitesse',
        label: 'Vitesse',
        dominantStatLabel: 'Vitesse max',
        shortDesc: 'Sprint tactique T+1',
        fullDesc:
            'Si tu perds ce lieu à la fin du tour suivant, se déplace automatiquement vers un autre lieu gagnable.',
        badgeClass: 'border-emerald-400/70 bg-emerald-950/90 text-emerald-200',
    },
    cosmique: {
        id: 'cosmique',
        label: 'Cosmique',
        dominantStatLabel: 'Pouvoir max',
        shortDesc: '-8 à tous les ennemis',
        fullDesc:
            'Révélation : inflige -8 de puissance à toutes les cartes adverses présentes sur ce lieu.',
        badgeClass: 'border-purple-400/70 bg-purple-950/90 text-purple-200',
    },
    colosse: {
        id: 'colosse',
        label: 'Colosse',
        dominantStatLabel: 'Endurance max',
        shortDesc: '+10 / ennemi en face',
        fullDesc:
            'Gagne +10 de puissance pour chaque carte ennemie présente en face sur ce lieu.',
        badgeClass: 'border-sky-400/70 bg-sky-950/90 text-sky-200',
    },
};

export interface AIConquestLevelInfo {
    id: AIDifficulty;
    title: string;
    codename: string;
    description: string;
    badgeClass: string;
}

export const AI_CONQUEST_LEVELS: Record<AIDifficulty, AIConquestLevelInfo> = {
    recruit: {
        id: 'recruit',
        title: 'Drone S.H.I.E.L.D.',
        codename: 'BOT NIV. 1 • INITIATION',
        description:
            'Déploie ses cartes dans la limite du budget OVR sans optimiser toutes les synergies de lieux.',
        badgeClass: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
    },
    veteran: {
        id: 'veteran',
        title: 'Tacticien Avengers',
        codename: 'BOT NIV. 2 • CONTESTATION',
        description:
            'Exploite les modificateurs des 3 Lieux Marvel et réunit ses duos d’équipes pour déclencher +20 %.',
        badgeClass: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
    },
    omega: {
        id: 'omega',
        title: 'Cerveau Oméga',
        codename: 'BOT NIV. 3 • MAÎTRE SNAP',
        description:
            'Verrouille le Baxter Building, évite de gaspiller ses malus sur Wakanda et concentre sa force sur 2 lieux clés.',
        badgeClass: 'border-[#ec1d24]/60 bg-[#ec1d24]/20 text-red-200',
    },
};

/**
 * Détermine le Pouvoir de Révélation d'une carte selon sa statistique dominante
 * parmi Force (Cogneur), Intelligence (Tacticien), Vitesse (Vitesse), Pouvoir (Cosmique), Endurance (Colosse).
 */
export function resolveRevealPower(card: MarvelCard): RevealPowerId {
    const candidates: Array<{
        power: RevealPowerId;
        score: number;
        tieOrder: number;
    }> = [
        {
            power: 'cogneur',
            score: card.strength + (card.combat >= 85 ? 2 : 0),
            tieOrder: 3,
        },
        {
            power: 'tacticien',
            score: card.intelligence,
            tieOrder: 4,
        },
        {
            power: 'vitesse',
            score: card.speed,
            tieOrder: 5,
        },
        {
            power: 'cosmique',
            score: card.power,
            tieOrder: 6,
        },
        {
            power: 'colosse',
            score: card.durability,
            tieOrder: 2,
        },
    ];

    candidates.sort((a, b) => b.score - a.score || b.tieOrder - a.tieOrder);
    return candidates[0].power;
}

// ============================================================================
// 1. Validation d'Escouade 6 Cartes (2 Camps : Good / Bad + Mercenaires Neutral)
// ============================================================================

export function normalizePlayableCamp(
    raw: string | null | undefined
): PlayableCamp {
    return raw === 'bad' ? 'bad' : 'good';
}

export function countSquadStats(cards: MarvelCard[]): {
    good: number;
    bad: number;
    neutral: number;
    elite85Count: number;
    playableTurn1Count: number;
    averageOvr: number;
} {
    let good = 0;
    let bad = 0;
    let neutral = 0;
    let elite85Count = 0;
    let playableTurn1Count = 0;
    let totalOvr = 0;

    for (const c of cards) {
        const align = normalizeAlignment(c.alignment);
        if (align === 'good') good += 1;
        else if (align === 'bad') bad += 1;
        else neutral += 1;

        const ovr = computeCardOvrScore(c);
        totalOvr += ovr;
        if (ovr >= 85) elite85Count += 1;
        if (ovr <= 65) playableTurn1Count += 1;
    }

    return {
        good,
        bad,
        neutral,
        elite85Count,
        playableTurn1Count,
        averageOvr:
            cards.length > 0 ? Math.round((totalOvr / cards.length) * 10) / 10 : 0,
    };
}

export function canAddCardToSquad(
    currentSquad: MarvelCard[],
    candidate: MarvelCard,
    camp: PlayableCamp
): { allowed: boolean; reason?: string } {
    if (currentSquad.length >= SQUAD_SIZE) {
        return {
            allowed: false,
            reason: `Escouade complète (${SQUAD_SIZE}/${SQUAD_SIZE} cartes).`,
        };
    }

    if (currentSquad.some((c) => c.id === candidate.id)) {
        return {
            allowed: false,
            reason: 'Cette carte fait déjà partie de ton escouade.',
        };
    }

    const candAlign = normalizeAlignment(candidate.alignment);
    const stats = countSquadStats(currentSquad);

    if (camp === 'good' && candAlign === 'bad') {
        return {
            allowed: false,
            reason: 'Camp Héros : les cartes Vilains (Bad) sont interdites.',
        };
    }

    if (camp === 'bad' && candAlign === 'good') {
        return {
            allowed: false,
            reason: 'Camp Vilains : les cartes Héros (Good) sont interdites.',
        };
    }

    if (candAlign === 'neutral' && stats.neutral >= MAX_NEUTRAL_MERCENARIES) {
        return {
            allowed: false,
            reason: `Maximum ${MAX_NEUTRAL_MERCENARIES} mercenaires Neutral autorisés par escouade.`,
        };
    }

    const candOvr = computeCardOvrScore(candidate);
    if (candOvr >= 85 && stats.elite85Count >= MAX_ELITE_85_CARDS) {
        return {
            allowed: false,
            reason: `Équilibrage de courbe : max ${MAX_ELITE_85_CARDS} cartes de 85+ OVR dans l’escouade.`,
        };
    }

    return { allowed: true };
}

export function validate6CardSquad(
    cards: MarvelCard[],
    camp: PlayableCamp,
    ownedCardIds?: ReadonlySet<number>
): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (cards.length !== SQUAD_SIZE) {
        errors.push(
            `L’escouade doit contenir exactement ${SQUAD_SIZE} cartes (${cards.length}/${SQUAD_SIZE}).`
        );
    }

    const uniqueIds = new Set(cards.map((c) => c.id));
    if (uniqueIds.size !== cards.length) {
        errors.push('Chaque carte de l’escouade doit être unique (1 exemplaire max).');
    }

    if (ownedCardIds) {
        for (const c of cards) {
            if (!ownedCardIds.has(c.id)) {
                errors.push(`Tu ne possèdes pas la carte ${c.name}.`);
            }
        }
    }

    const stats = countSquadStats(cards);

    if (stats.elite85Count > MAX_ELITE_85_CARDS) {
        errors.push(
            `Maximum ${MAX_ELITE_85_CARDS} cartes de 85+ OVR autorisées (${stats.elite85Count} actuellement).`
        );
    }

    if (camp === 'good') {
        if (stats.bad > 0) {
            errors.push('Camp Héros : aucune carte Bad n’est autorisée.');
        }
        if (stats.neutral > MAX_NEUTRAL_MERCENARIES) {
            errors.push(
                `Camp Héros : maximum ${MAX_NEUTRAL_MERCENARIES} mercenaires Neutral (${stats.neutral}/2).`
            );
        }
        if (cards.length === SQUAD_SIZE && stats.good < MIN_CAMP_CORE_CARDS) {
            errors.push(
                `Camp Héros : il faut au moins ${MIN_CAMP_CORE_CARDS} cartes Good (${stats.good}/4).`
            );
        }
    } else {
        if (stats.good > 0) {
            errors.push('Camp Vilains : aucune carte Good n’est autorisée.');
        }
        if (stats.neutral > MAX_NEUTRAL_MERCENARIES) {
            errors.push(
                `Camp Vilains : maximum ${MAX_NEUTRAL_MERCENARIES} mercenaires Neutral (${stats.neutral}/2).`
            );
        }
        if (cards.length === SQUAD_SIZE && stats.bad < MIN_CAMP_CORE_CARDS) {
            errors.push(
                `Camp Vilains : il faut au moins ${MIN_CAMP_CORE_CARDS} cartes Bad (${stats.bad}/4).`
            );
        }
    }

    return {
        valid: errors.length === 0,
        errors,
    };
}

/**
 * Construit automatiquement une escouade légale et équilibrée de 6 cartes
 * (au moins 2 cartes ≤ 65 OVR pour le Tour 1, synergies d'équipes et max 2 cartes 85+ OVR).
 */
export function buildAuto6CardSquad(
    ownedCards: MarvelCard[],
    camp: PlayableCamp,
    preferSynergies: boolean = true
): MarvelCard[] | null {
    const compatible = ownedCards.filter((c) => {
        const align = normalizeAlignment(c.alignment);
        return align === camp || align === 'neutral';
    });

    const uniquePool = Array.from(
        new Map(compatible.map((c) => [c.id, c])).values()
    );
    if (uniquePool.length < SQUAD_SIZE) return null;

    let bestSynId: string | null = null;
    if (preferSynergies) {
        let bestCount = 0;
        for (const syn of SYNERGY_DEFINITIONS) {
            const count = uniquePool.filter((c) => isCardInSynergy(c, syn)).length;
            if (count > bestCount) {
                bestCount = count;
                bestSynId = syn.id;
            }
        }
    }

    const scored = uniquePool
        .map((card) => {
            const ovr = computeCardOvrScore(card);
            const syns = getCardSynergyIds(card);
            const synBonus =
                bestSynId && syns.includes(bestSynId as never) ? 35 : 0;
            const campBonus = normalizeAlignment(card.alignment) === camp ? 12 : 0;
            return { card, ovr, score: ovr + synBonus + campBonus };
        })
        .sort((a, b) => b.score - a.score);

    const draft: MarvelCard[] = [];

    // 1. Sécuriser jusqu'à 2 cartes jouables dès le Tour 1 (≤ 65 OVR) du camp principal
    const t1Candidates = scored.filter(
        (x) =>
            x.ovr <= 65 && normalizeAlignment(x.card.alignment) === camp
    );
    for (const item of t1Candidates.slice(0, 2)) {
        if (canAddCardToSquad(draft, item.card, camp).allowed) {
            draft.push(item.card);
        }
    }

    // 2. Sécuriser 2 cartes Mid-Curve (66..84 OVR)
    const midCandidates = scored.filter((x) => x.ovr > 65 && x.ovr < 85);
    for (const item of midCandidates) {
        if (draft.length >= 4) break;
        if (canAddCardToSquad(draft, item.card, camp).allowed) {
            draft.push(item.card);
        }
    }

    // 3. Compléter jusqu'à 6 cartes (incluant jusqu'à 2 stars 85+ OVR)
    for (const item of scored) {
        if (draft.length >= SQUAD_SIZE) break;
        if (canAddCardToSquad(draft, item.card, camp).allowed) {
            draft.push(item.card);
        }
    }

    return validate6CardSquad(draft, camp).valid ? draft : null;
}

// ============================================================================
// 2. Moteur de Partie en 5 Tours Simultanés sur 3 Lieux Marvel
// ============================================================================

function cloneMatch(state: ConquestMatchState): ConquestMatchState {
    return JSON.parse(JSON.stringify(state)) as ConquestMatchState;
}

function createPlayerSide(
    playerId: string,
    username: string,
    camp: PlayableCamp,
    squadCards: MarvelCard[],
    prefix: string
): ConquestPlayerSide {
    const hand: ConquestHandCard[] = squadCards.map((card, idx) => ({
        instanceId: `${prefix}-${idx}-${card.id}`,
        card,
        ovr: computeCardOvrScore(card),
        revealPower: resolveRevealPower(card),
    }));

    return {
        playerId,
        username,
        camp,
        hand,
        staged: [],
        stagedCountByLocation: [0, 0, 0],
        lockedTurn: null,
    };
}

function makeEmptyLocation(
    index: 0 | 1 | 2,
    locationId: LocationId
): ConquestLocationState {
    return {
        index,
        locationId,
        playerACards: [],
        playerBCards: [],
        playerAScore: 0,
        playerBScore: 0,
        playerASynergies: [],
        playerBSynergies: [],
        playerASynergyBonus: 0,
        playerBSynergyBonus: 0,
        playerABaxterBonus: 0,
        playerBBaxterBonus: 0,
        playerALocationFlatBonus: 0,
        playerBLocationFlatBonus: 0,
        nullifyPlayerASynergyTurn: null,
        nullifyPlayerBSynergyTurn: null,
    };
}

export function generateRoomCode(): string {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // Sans I ni O pour éviter toute confusion visuelle
    const len = alphabet.length;
    let code = '';
    if (
        typeof globalThis !== 'undefined' &&
        globalThis.crypto &&
        typeof globalThis.crypto.getRandomValues === 'function'
    ) {
        const limit = 256 - (256 % len);
        const buf = new Uint8Array(1);
        for (let i = 0; i < 4; i++) {
            let v = 0;
            do {
                globalThis.crypto.getRandomValues(buf);
                v = buf[0];
            } while (v >= limit);
            code += alphabet[v % len];
        }
        return code;
    }
    for (let i = 0; i < 4; i++) {
        code += alphabet[Math.floor(Math.random() * len)];
    }
    return code;
}

export function createConquestMatch(params: {
    id?: string;
    roomCode?: string;
    isPublicRoom?: boolean;
    mode: 'ai' | 'pvp';
    aiDifficulty?: AIDifficulty;
    playerA: {
        id: string;
        username: string;
        camp: PlayableCamp;
        squadCards: MarvelCard[];
    };
    playerB?: {
        id: string;
        username: string;
        camp: PlayableCamp;
        squadCards: MarvelCard[];
    } | null;
    fixedLocations?: [LocationId, LocationId, LocationId];
}): ConquestMatchState {
    const locIds = params.fixedLocations ?? drawThreeRandomLocations();
    const nowIso = new Date().toISOString();
    const roomCode =
        params.roomCode ?? (params.mode === 'pvp' ? generateRoomCode() : 'SOLO');

    const sideA = createPlayerSide(
        params.playerA.id,
        params.playerA.username,
        params.playerA.camp,
        params.playerA.squadCards,
        'pA'
    );

    const sideB = params.playerB
        ? createPlayerSide(
              params.playerB.id,
              params.playerB.username,
              params.playerB.camp,
              params.playerB.squadCards,
              'pB'
          )
        : null;

    const status = sideB ? 'in_progress' : 'waiting_opponent';
    const locNames = locIds.map((id) => MARVEL_LOCATIONS[id].name).join(' • ');

    return {
        id: params.id ?? `conq-${Date.now()}`,
        roomCode,
        isPublicRoom: Boolean(params.isPublicRoom),
        mode: params.mode,
        aiDifficulty: params.aiDifficulty ?? 'veteran',
        status,
        turn: 1,
        lastResolvedTurn: 0,
        locations: [
            makeEmptyLocation(0, locIds[0]),
            makeEmptyLocation(1, locIds[1]),
            makeEmptyLocation(2, locIds[2]),
        ],
        playerA: sideA,
        playerB: sideB,
        winner: null,
        winReason: null,
        logs: [
            {
                id: `init-${Date.now()}`,
                turn: 1,
                side: 'neutral',
                actorUsername: 'S.H.I.E.L.D.',
                type: 'system',
                summary:
                    status === 'in_progress'
                        ? `Lieux révélés : ${locNames}. Tour 1 — Budget max : 65 OVR !`
                        : `Salon ${roomCode} ouvert ! En attente d’un adversaire sur ${locNames}…`,
            },
        ],
        createdAt: nowIso,
        updatedAt: nowIso,
    };
}

export function attachPlayerBToRoom(
    match: ConquestMatchState,
    playerB: {
        id: string;
        username: string;
        camp: PlayableCamp;
        squadCards: MarvelCard[];
    }
): ConquestMatchState {
    const next = cloneMatch(match);
    next.playerB = createPlayerSide(
        playerB.id,
        playerB.username,
        playerB.camp,
        playerB.squadCards,
        'pB'
    );
    next.status = 'in_progress';
    next.turn = 1;
    next.updatedAt = new Date().toISOString();
    next.logs.unshift({
        id: `join-${Date.now()}`,
        turn: 1,
        side: 'playerB',
        actorUsername: playerB.username,
        type: 'system',
        summary: `${playerB.username} a rejoint le salon ${next.roomCode} ! Tour 1 simultané — Budget : 65 OVR.`,
    });
    return next;
}

/**
 * Recalcule intégralement les puissances effectives des cartes, les Combos d'Équipe (+20 %),
 * les modificateurs spéciaux (Wakanda, Asgard, Sakaar, Dimension Noire…) et le bonus croisé du Baxter Building (+12).
 */
export function recomputeAllLocationScores(state: ConquestMatchState): void {
    const currentTurn = state.turn;

    // Passe 1 : Calculer le sous-total de chaque lieu avant le bonus croisé du Baxter Building
    for (const loc of state.locations) {
        loc.playerABaxterBonus = 0;
        loc.playerBBaxterBonus = 0;

        const isWakanda = loc.locationId === 'wakanda';

        // Évaluer chaque carte de Player A sur ce lieu
        let sumCardsA = 0;
        loc.playerACards.forEach((entry, idx) => {
            entry.locationCardBonus = computeLocationCardBonus(
                entry.card,
                entry.ovr,
                idx,
                loc.locationId
            );
            entry.colosseBonus =
                entry.revealPower === 'colosse'
                    ? loc.playerBCards.length * 10
                    : 0;
            const debuff = isWakanda ? 0 : entry.debuffPenalty;
            entry.effectivePower = Math.max(
                0,
                entry.ovr +
                    entry.locationCardBonus +
                    entry.colosseBonus -
                    debuff
            );
            sumCardsA += entry.effectivePower;
        });

        // Évaluer chaque carte de Player B sur ce lieu
        let sumCardsB = 0;
        loc.playerBCards.forEach((entry, idx) => {
            entry.locationCardBonus = computeLocationCardBonus(
                entry.card,
                entry.ovr,
                idx,
                loc.locationId
            );
            entry.colosseBonus =
                entry.revealPower === 'colosse'
                    ? loc.playerACards.length * 10
                    : 0;
            const debuff = isWakanda ? 0 : entry.debuffPenalty;
            entry.effectivePower = Math.max(
                0,
                entry.ovr +
                    entry.locationCardBonus +
                    entry.colosseBonus -
                    debuff
            );
            sumCardsB += entry.effectivePower;
        });

        // Modificateur global de lieu : Asgard (+15 au détenteur strict de la carte au plus haut OVR)
        loc.playerALocationFlatBonus = 0;
        loc.playerBLocationFlatBonus = 0;
        if (loc.locationId === 'asgard') {
            const maxOvrA = loc.playerACards.reduce(
                (m, c) => Math.max(m, c.ovr),
                0
            );
            const maxOvrB = loc.playerBCards.reduce(
                (m, c) => Math.max(m, c.ovr),
                0
            );
            if (maxOvrA > maxOvrB) loc.playerALocationFlatBonus = 15;
            else if (maxOvrB > maxOvrA) loc.playerBLocationFlatBonus = 15;
        }

        // Ententes sur le Lieu (+20 % sur toute la zone si 2+ coéquipiers présents et non annulé par Tacticien)
        const nullifiedA = loc.nullifyPlayerASynergyTurn === currentTurn;
        const nullifiedB = loc.nullifyPlayerBSynergyTurn === currentTurn;

        loc.playerASynergies = detectLocationSynergies(
            loc.playerACards.map((c) => c.card),
            nullifiedA
        );
        loc.playerBSynergies = detectLocationSynergies(
            loc.playerBCards.map((c) => c.card),
            nullifiedB
        );

        const preSynA = sumCardsA + loc.playerALocationFlatBonus;
        const preSynB = sumCardsB + loc.playerBLocationFlatBonus;

        loc.playerASynergyBonus =
            loc.playerASynergies.length > 0 && !nullifiedA
                ? Math.round(preSynA * LOCATION_TEAM_COMBO_PCT)
                : 0;
        loc.playerBSynergyBonus =
            loc.playerBSynergies.length > 0 && !nullifiedB
                ? Math.round(preSynB * LOCATION_TEAM_COMBO_PCT)
                : 0;

        loc.playerAScore = preSynA + loc.playerASynergyBonus;
        loc.playerBScore = preSynB + loc.playerBSynergyBonus;
    }

    // Passe 2 : Baxter Building -> Le joueur strictement en tête sur ce lieu donne +12 aux 2 autres lieux
    for (const loc of state.locations) {
        if (loc.locationId !== 'baxter_building') continue;

        if (loc.playerAScore > loc.playerBScore) {
            for (const other of state.locations) {
                if (other.index !== loc.index) {
                    other.playerABaxterBonus += 12;
                    other.playerAScore += 12;
                }
            }
        } else if (loc.playerBScore > loc.playerAScore) {
            for (const other of state.locations) {
                if (other.index !== loc.index) {
                    other.playerBBaxterBonus += 12;
                    other.playerBScore += 12;
                }
            }
        }
    }
}

export function getUsedTurnBudget(staged: StagedPlacement[]): number {
    return staged.reduce((sum, item) => sum + item.ovr, 0);
}

/**
 * Vérifie si une carte en main peut être placée (en attente) sur `locationIndex` à ce tour.
 */
export function canStageCardPlacement(
    state: ConquestMatchState,
    sideKey: MatchSideKey,
    handInstanceId: string,
    locationIndex: 0 | 1 | 2
): { allowed: boolean; reason?: string } {
    if (state.status !== 'in_progress') {
        return { allowed: false, reason: 'La partie n’est pas en cours.' };
    }

    const side = sideKey === 'playerA' ? state.playerA : state.playerB;
    if (!side) return { allowed: false, reason: 'Côté joueur introuvable.' };

    if (side.lockedTurn === state.turn) {
        return {
            allowed: false,
            reason: 'Tu as déjà validé tes placements pour ce tour.',
        };
    }

    const handCard = side.hand.find((h) => h.instanceId === handInstanceId);
    if (!handCard) {
        return { allowed: false, reason: 'Carte introuvable dans ta main.' };
    }

    const turnBudget = getTurnOvrBudget(state.turn);
    const currentUsed = getUsedTurnBudget(side.staged);
    if (turnBudget !== null && currentUsed + handCard.ovr > turnBudget) {
        return {
            allowed: false,
            reason: `Budget du Tour ${state.turn} dépassé (${currentUsed + handCard.ovr}/${turnBudget} OVR max) !`,
        };
    }

    const loc = state.locations[locationIndex];
    const revealedOnLoc =
        sideKey === 'playerA' ? loc.playerACards.length : loc.playerBCards.length;
    const stagedOnLoc = side.staged.filter(
        (s) => s.locationIndex === locationIndex
    ).length;

    return canDeployCardToLocation(
        handCard.card,
        handCard.ovr,
        loc.locationId,
        revealedOnLoc + stagedOnLoc
    );
}

export function stageCardOnLocation(
    state: ConquestMatchState,
    sideKey: MatchSideKey,
    handInstanceId: string,
    locationIndex: 0 | 1 | 2
): { state: ConquestMatchState; valid: boolean; reason?: string } {
    const check = canStageCardPlacement(
        state,
        sideKey,
        handInstanceId,
        locationIndex
    );
    if (!check.allowed) {
        return { state, valid: false, reason: check.reason };
    }

    const next = cloneMatch(state);
    const side = sideKey === 'playerA' ? next.playerA : next.playerB!;
    const idx = side.hand.findIndex((h) => h.instanceId === handInstanceId);
    const [picked] = side.hand.splice(idx, 1);

    side.staged.push({
        instanceId: picked.instanceId,
        card: picked.card,
        ovr: picked.ovr,
        revealPower: picked.revealPower,
        locationIndex,
    });
    side.stagedCountByLocation = [
        side.staged.filter((s) => s.locationIndex === 0).length,
        side.staged.filter((s) => s.locationIndex === 1).length,
        side.staged.filter((s) => s.locationIndex === 2).length,
    ];

    return { state: next, valid: true };
}

export function unstageCardFromLocation(
    state: ConquestMatchState,
    sideKey: MatchSideKey,
    stagedInstanceId: string
): ConquestMatchState {
    const sideCheck = sideKey === 'playerA' ? state.playerA : state.playerB;
    if (!sideCheck || sideCheck.lockedTurn === state.turn) return state;

    const next = cloneMatch(state);
    const side = sideKey === 'playerA' ? next.playerA : next.playerB!;
    const idx = side.staged.findIndex((s) => s.instanceId === stagedInstanceId);
    if (idx === -1) return state;

    const [removed] = side.staged.splice(idx, 1);
    side.hand.push({
        instanceId: removed.instanceId,
        card: removed.card,
        ovr: removed.ovr,
        revealPower: removed.revealPower,
    });
    side.stagedCountByLocation = [
        side.staged.filter((s) => s.locationIndex === 0).length,
        side.staged.filter((s) => s.locationIndex === 1).length,
        side.staged.filter((s) => s.locationIndex === 2).length,
    ];

    return next;
}

/**
 * Applique et vérifie côté serveur une liste de placements soumis pour le tour courant (PvP ou IA).
 */
export function applySubmittedTurnPlacements(
    state: ConquestMatchState,
    sideKey: MatchSideKey,
    placements: Array<{ instanceId: string; locationIndex: 0 | 1 | 2 }>
): { state: ConquestMatchState; valid: boolean; reason?: string } {
    let working = cloneMatch(state);
    const side = sideKey === 'playerA' ? working.playerA : working.playerB;
    if (!side) return { state, valid: false, reason: 'Joueur introuvable.' };

    if (side.lockedTurn === working.turn) {
        return { state: working, valid: true };
    }

    // Remettre en main tout éventuel brouillon précédent avant de rejouer proprement la sélection
    while (side.staged.length > 0) {
        const item = side.staged.pop()!;
        side.hand.push({
            instanceId: item.instanceId,
            card: item.card,
            ovr: item.ovr,
            revealPower: item.revealPower,
        });
    }
    side.stagedCountByLocation = [0, 0, 0];

    for (const p of placements) {
        if (
            p.locationIndex !== 0 &&
            p.locationIndex !== 1 &&
            p.locationIndex !== 2
        ) {
            return { state, valid: false, reason: 'Indice de lieu invalide.' };
        }
        const res = stageCardOnLocation(
            working,
            sideKey,
            p.instanceId,
            p.locationIndex
        );
        if (!res.valid) {
            return { state, valid: false, reason: res.reason };
        }
        working = res.state;
    }

    const lockedSide =
        sideKey === 'playerA' ? working.playerA : working.playerB!;
    lockedSide.lockedTurn = working.turn;
    working.updatedAt = new Date().toISOString();

    return { state: working, valid: true };
}

/**
 * Résout simultanément le Tour courant lorsque les deux joueurs ont verrouillé leurs actions :
 * 1. Révélation simultanée des cartes posées sur les 3 Lieux.
 * 2. Déclenchement des 5 Pouvoirs de Révélation (Tacticien, Cogneur, Cosmique, Colosse, Vitesse).
 * 3. Recalcul des Lieux + Combos d'Équipe (+20 %) + Baxter Building (+12).
 * 4. Déplacement automatique des cartes Vitesse révélées au tour précédent si leur lieu est perdu.
 * 5. Passage au tour suivant ou verdict final à l'issue du Tour 5.
 */
export function resolveSimultaneousTurn(
    currentState: ConquestMatchState
): ConquestMatchState {
    if (currentState.status !== 'in_progress' || !currentState.playerB) {
        return currentState;
    }

    const next = cloneMatch(currentState);
    const turn = next.turn;
    const pA = next.playerA;
    const pB = next.playerB!;
    const turnEvents: ConquestLogEntry[] = [];

    const newlyRevealed: Array<{
        side: MatchSideKey;
        username: string;
        locationIndex: 0 | 1 | 2;
        boardCard: ConquestBoardCard;
    }> = [];

    // 1. Retourner toutes les cartes posées ce tour-ci sur les 3 Lieux
    for (const staged of pA.staged) {
        const loc = next.locations[staged.locationIndex];
        const boardCard: ConquestBoardCard = {
            instanceId: staged.instanceId,
            card: staged.card,
            ovr: staged.ovr,
            revealPower: staged.revealPower,
            revealedTurn: turn,
            locationCardBonus: 0,
            colosseBonus: 0,
            debuffPenalty: 0,
            effectivePower: staged.ovr,
            speedTriggerTurn:
                staged.revealPower === 'vitesse' && turn < MAX_CONQUEST_TURNS
                    ? turn + 1
                    : null,
            hasMovedViaSpeed: false,
            movedFromLocationIndex: null,
        };
        loc.playerACards.push(boardCard);
        newlyRevealed.push({
            side: 'playerA',
            username: pA.username,
            locationIndex: staged.locationIndex,
            boardCard,
        });
    }

    for (const staged of pB.staged) {
        const loc = next.locations[staged.locationIndex];
        const boardCard: ConquestBoardCard = {
            instanceId: staged.instanceId,
            card: staged.card,
            ovr: staged.ovr,
            revealPower: staged.revealPower,
            revealedTurn: turn,
            locationCardBonus: 0,
            colosseBonus: 0,
            debuffPenalty: 0,
            effectivePower: staged.ovr,
            speedTriggerTurn:
                staged.revealPower === 'vitesse' && turn < MAX_CONQUEST_TURNS
                    ? turn + 1
                    : null,
            hasMovedViaSpeed: false,
            movedFromLocationIndex: null,
        };
        loc.playerBCards.push(boardCard);
        newlyRevealed.push({
            side: 'playerB',
            username: pB.username,
            locationIndex: staged.locationIndex,
            boardCard,
        });
    }

    pA.staged = [];
    pA.stagedCountByLocation = [0, 0, 0];
    pA.lockedTurn = null;

    pB.staged = [];
    pB.stagedCountByLocation = [0, 0, 0];
    pB.lockedTurn = null;

    if (newlyRevealed.length === 0) {
        turnEvents.push({
            id: `empty-${turn}-${Date.now()}`,
            turn,
            side: 'neutral',
            actorUsername: 'Arbitre',
            type: 'reveal',
            summary: `Tour ${turn} : aucune carte déployée des deux côtés.`,
        });
    }

    for (const rev of newlyRevealed) {
        const locName =
            MARVEL_LOCATIONS[next.locations[rev.locationIndex].locationId].name;
        const pwLabel = REVEAL_POWER_METADATA[rev.boardCard.revealPower].label;
        turnEvents.push({
            id: `rev-${turn}-${rev.boardCard.instanceId}`,
            turn,
            side: rev.side,
            actorUsername: rev.username,
            type: 'reveal',
            locationIndex: rev.locationIndex,
            summary: `${rev.username} révèle ${rev.boardCard.card.name} (${rev.boardCard.ovr} OVR • ${pwLabel}) sur ${locName}.`,
        });
    }

    // Recalcul initial avant application des pouvoirs de révélation
    recomputeAllLocationScores(next);

    // 2. Exécuter les Pouvoirs de Révélation des cartes dévoilées à ce tour
    for (const rev of newlyRevealed) {
        const loc = next.locations[rev.locationIndex];
        const locName = MARVEL_LOCATIONS[loc.locationId].name;
        const isWakanda = loc.locationId === 'wakanda';
        const enemyCards =
            rev.side === 'playerA' ? loc.playerBCards : loc.playerACards;

        switch (rev.boardCard.revealPower) {
            case 'tacticien': {
                if (rev.side === 'playerA') {
                    loc.nullifyPlayerBSynergyTurn = turn;
                } else {
                    loc.nullifyPlayerASynergyTurn = turn;
                }
                turnEvents.push({
                    id: `pw-tac-${turn}-${rev.boardCard.instanceId}`,
                    turn,
                    side: rev.side,
                    actorUsername: rev.username,
                    type: 'power',
                    locationIndex: rev.locationIndex,
                    summary: `🧠 Tacticien (${rev.boardCard.card.name}) : coupe tout bonus d’Entente adverse sur ${locName} pour ce tour !`,
                });
                break;
            }

            case 'cogneur': {
                if (enemyCards.length === 0) break;
                if (isWakanda) {
                    turnEvents.push({
                        id: `pw-cog-wak-${turn}-${rev.boardCard.instanceId}`,
                        turn,
                        side: rev.side,
                        actorUsername: rev.username,
                        type: 'location',
                        locationIndex: rev.locationIndex,
                        summary: `🛡️ Wakanda protège les cartes adverses contre Cogneur (${rev.boardCard.card.name}) !`,
                    });
                    break;
                }

                // Trouver la carte ennemie la plus faible sur ce lieu
                const weakestEnemy = [...enemyCards].sort(
                    (a, b) => a.effectivePower - b.effectivePower
                )[0];
                const reduction = Math.max(
                    1,
                    Math.round(weakestEnemy.effectivePower * 0.2)
                );
                weakestEnemy.debuffPenalty += reduction;

                turnEvents.push({
                    id: `pw-cog-${turn}-${rev.boardCard.instanceId}`,
                    turn,
                    side: rev.side,
                    actorUsername: rev.username,
                    type: 'power',
                    locationIndex: rev.locationIndex,
                    summary: `🥊 Cogneur (${rev.boardCard.card.name}) : réduit ${weakestEnemy.card.name} de 20 % (-${reduction} pts) sur ${locName} !`,
                });
                break;
            }

            case 'cosmique': {
                if (enemyCards.length === 0) break;
                if (isWakanda) {
                    turnEvents.push({
                        id: `pw-cos-wak-${turn}-${rev.boardCard.instanceId}`,
                        turn,
                        side: rev.side,
                        actorUsername: rev.username,
                        type: 'location',
                        locationIndex: rev.locationIndex,
                        summary: `🛡️ Le dôme de Wakanda dissipe l’onde Cosmique de ${rev.boardCard.card.name} !`,
                    });
                    break;
                }

                for (const enemy of enemyCards) {
                    enemy.debuffPenalty += 8;
                }
                turnEvents.push({
                    id: `pw-cos-${turn}-${rev.boardCard.instanceId}`,
                    turn,
                    side: rev.side,
                    actorUsername: rev.username,
                    type: 'power',
                    locationIndex: rev.locationIndex,
                    summary: `🌌 Cosmique (${rev.boardCard.card.name}) : inflige -8 de puissance à ${enemyCards.length} carte(s) ennemie(s) sur ${locName} !`,
                });
                break;
            }

            case 'colosse': {
                if (enemyCards.length > 0) {
                    turnEvents.push({
                        id: `pw-col-${turn}-${rev.boardCard.instanceId}`,
                        turn,
                        side: rev.side,
                        actorUsername: rev.username,
                        type: 'power',
                        locationIndex: rev.locationIndex,
                        summary: `🧱 Colosse (${rev.boardCard.card.name}) : +${
                            enemyCards.length * 10
                        } de puissance face à ${enemyCards.length} ennemi(s) sur ${locName} !`,
                    });
                }
                break;
            }

            case 'vitesse': {
                if (turn < MAX_CONQUEST_TURNS) {
                    turnEvents.push({
                        id: `pw-vit-${turn}-${rev.boardCard.instanceId}`,
                        turn,
                        side: rev.side,
                        actorUsername: rev.username,
                        type: 'power',
                        locationIndex: rev.locationIndex,
                        summary: `💨 Vitesse (${rev.boardCard.card.name}) : sprintera vers un autre lieu à la fin du Tour ${
                            turn + 1
                        } si ${locName} est perdu.`,
                    });
                }
                break;
            }
        }
    }

    // 3. Recalculer tous les scores et journaliser les nouveaux Combos d'Équipe (+20 %)
    recomputeAllLocationScores(next);

    for (const loc of next.locations) {
        const locName = MARVEL_LOCATIONS[loc.locationId].name;
        for (const syn of loc.playerASynergies) {
            if (
                !syn.nullified &&
                newlyRevealed.some(
                    (r) =>
                        r.side === 'playerA' &&
                        r.locationIndex === loc.index &&
                        syn.matchedCardIds.includes(r.boardCard.card.id)
                )
            ) {
                turnEvents.push({
                    id: `syn-A-${turn}-${loc.index}-${syn.id}`,
                    turn,
                    side: 'playerA',
                    actorUsername: pA.username,
                    type: 'synergy',
                    locationIndex: loc.index,
                    summary: `✨ Combo d’Équipe ${syn.name} (${pA.username}) : +20 % de puissance sur ${locName} (+${loc.playerASynergyBonus} pts) !`,
                });
            }
        }
        for (const syn of loc.playerBSynergies) {
            if (
                !syn.nullified &&
                newlyRevealed.some(
                    (r) =>
                        r.side === 'playerB' &&
                        r.locationIndex === loc.index &&
                        syn.matchedCardIds.includes(r.boardCard.card.id)
                )
            ) {
                turnEvents.push({
                    id: `syn-B-${turn}-${loc.index}-${syn.id}`,
                    turn,
                    side: 'playerB',
                    actorUsername: pB.username,
                    type: 'synergy',
                    locationIndex: loc.index,
                    summary: `✨ Combo d’Équipe ${syn.name} (${pB.username}) : +20 % de puissance sur ${locName} (+${loc.playerBSynergyBonus} pts) !`,
                });
            }
        }
    }

    // 4. Vérifier les déplacements automatiques Vitesse (cartes révélées au tour T-1 dont le lieu est perdu à la fin de T)
    const speedMovers: Array<{
        side: MatchSideKey;
        username: string;
        fromIndex: 0 | 1 | 2;
        cardInstanceId: string;
    }> = [];

    for (const loc of next.locations) {
        if (loc.playerAScore < loc.playerBScore) {
            for (const c of loc.playerACards) {
                if (c.speedTriggerTurn === turn && !c.hasMovedViaSpeed) {
                    speedMovers.push({
                        side: 'playerA',
                        username: pA.username,
                        fromIndex: loc.index,
                        cardInstanceId: c.instanceId,
                    });
                }
            }
        }
        if (loc.playerBScore < loc.playerAScore) {
            for (const c of loc.playerBCards) {
                if (c.speedTriggerTurn === turn && !c.hasMovedViaSpeed) {
                    speedMovers.push({
                        side: 'playerB',
                        username: pB.username,
                        fromIndex: loc.index,
                        cardInstanceId: c.instanceId,
                    });
                }
            }
        }
    }

    for (const mover of speedMovers) {
        const fromLoc = next.locations[mover.fromIndex];
        const fromList =
            mover.side === 'playerA'
                ? fromLoc.playerACards
                : fromLoc.playerBCards;
        const cardIdx = fromList.findIndex(
            (c) => c.instanceId === mover.cardInstanceId
        );
        if (cardIdx === -1) continue;

        const myScoreNow =
            mover.side === 'playerA'
                ? fromLoc.playerAScore
                : fromLoc.playerBScore;
        const enemyScoreNow =
            mover.side === 'playerA'
                ? fromLoc.playerBScore
                : fromLoc.playerAScore;
        if (myScoreNow >= enemyScoreNow) continue;

        // Simuler le déplacement vers les 2 autres lieux pour trouver un lieu gagnable
        let bestTargetIndex: (0 | 1 | 2) | null = null;
        let bestFlipPriority = -1;

        for (const candidateIndex of [0, 1, 2] as Array<0 | 1 | 2>) {
            if (candidateIndex === mover.fromIndex) continue;
            const destLoc = next.locations[candidateIndex];
            const destList =
                mover.side === 'playerA'
                    ? destLoc.playerACards
                    : destLoc.playerBCards;
            if (destList.length >= MAX_CARDS_PER_LOCATION) continue;

            const wasWinningBefore =
                mover.side === 'playerA'
                    ? destLoc.playerAScore > destLoc.playerBScore
                    : destLoc.playerBScore > destLoc.playerAScore;

            const sim = cloneMatch(next);
            const simFrom =
                mover.side === 'playerA'
                    ? sim.locations[mover.fromIndex].playerACards
                    : sim.locations[mover.fromIndex].playerBCards;
            const simDest =
                mover.side === 'playerA'
                    ? sim.locations[candidateIndex].playerACards
                    : sim.locations[candidateIndex].playerBCards;
            const idxInSim = simFrom.findIndex(
                (c) => c.instanceId === mover.cardInstanceId
            );
            if (idxInSim === -1) continue;

            const [movingCard] = simFrom.splice(idxInSim, 1);
            simDest.push(movingCard);
            recomputeAllLocationScores(sim);

            const winsAfterMove =
                mover.side === 'playerA'
                    ? sim.locations[candidateIndex].playerAScore >
                      sim.locations[candidateIndex].playerBScore
                    : sim.locations[candidateIndex].playerBScore >
                      sim.locations[candidateIndex].playerAScore;

            if (winsAfterMove) {
                const priority = wasWinningBefore ? 1 : 2; // Priorité absolue à un lieu qu'on renverse !
                if (priority > bestFlipPriority) {
                    bestFlipPriority = priority;
                    bestTargetIndex = candidateIndex;
                }
            }
        }

        if (bestTargetIndex !== null) {
            const [movedCard] = fromList.splice(cardIdx, 1);
            movedCard.hasMovedViaSpeed = true;
            movedCard.movedFromLocationIndex = mover.fromIndex;

            const targetLoc = next.locations[bestTargetIndex];
            if (mover.side === 'playerA') {
                targetLoc.playerACards.push(movedCard);
            } else {
                targetLoc.playerBCards.push(movedCard);
            }

            recomputeAllLocationScores(next);

            const fromName = MARVEL_LOCATIONS[fromLoc.locationId].name;
            const toName = MARVEL_LOCATIONS[targetLoc.locationId].name;
            turnEvents.push({
                id: `move-${turn}-${movedCard.instanceId}`,
                turn,
                side: mover.side,
                actorUsername: mover.username,
                type: 'move',
                locationIndex: bestTargetIndex,
                summary: `💨 VITESSE : ${movedCard.card.name} quitte ${fromName} et sprinte vers ${toName} pour prendre le contrôle !`,
            });
        }
    }

    next.lastResolvedTurn = turn;

    // 5. Fin du Tour 5 -> Verdict de Victoire, sinon passage au Tour T+1
    if (turn >= MAX_CONQUEST_TURNS) {
        next.status = 'finished';
        let winsA = 0;
        let winsB = 0;
        let totalA = 0;
        let totalB = 0;

        for (const loc of next.locations) {
            totalA += loc.playerAScore;
            totalB += loc.playerBScore;
            if (loc.playerAScore > loc.playerBScore) winsA += 1;
            else if (loc.playerBScore > loc.playerAScore) winsB += 1;
        }

        if (winsA > winsB) {
            next.winner = 'playerA';
            next.winReason = `${pA.username} contrôle ${winsA} lieu(x) contre ${winsB} (${totalA} à ${totalB} pts cumulés).`;
        } else if (winsB > winsA) {
            next.winner = 'playerB';
            next.winReason = `${pB.username} contrôle ${winsB} lieu(x) contre ${winsA} (${totalB} à ${totalA} pts cumulés).`;
        } else if (totalA > totalB) {
            next.winner = 'playerA';
            next.winReason = `Égalité sur les lieux (${winsA}-${winsB}) ! ${pA.username} l’emporte au total cumulé (${totalA} à ${totalB} pts).`;
        } else if (totalB > totalA) {
            next.winner = 'playerB';
            next.winReason = `Égalité sur les lieux (${winsA}-${winsB}) ! ${pB.username} l’emporte au total cumulé (${totalB} à ${totalA} pts).`;
        } else {
            next.winner = 'draw';
            next.winReason = `Égalité parfaite sur les lieux (${winsA}-${winsB}) et aux points cumulés (${totalA} partout) !`;
        }

        turnEvents.push({
            id: `end-${Date.now()}`,
            turn,
            side: next.winner === 'draw' || !next.winner ? 'neutral' : next.winner,
            actorUsername: 'Arbitre',
            type: 'system',
            summary: `🏆 FIN DU MATCH : ${next.winReason}`,
        });
    } else {
        next.turn = turn + 1;
        // Re-calculer au début du nouveau tour pour expirer l'effet temporaire Tacticien du tour précédent
        recomputeAllLocationScores(next);
        const nextBudget = getTurnOvrBudget(next.turn);
        turnEvents.push({
            id: `next-turn-${next.turn}-${Date.now()}`,
            turn: next.turn,
            side: 'neutral',
            actorUsername: 'S.H.I.E.L.D.',
            type: 'system',
            summary: `Tour ${next.turn}/${MAX_CONQUEST_TURNS} — Budget de déploiement : ${
                nextBudget === null ? 'ILLIMITÉ' : `${nextBudget} OVR max`
            }.`,
        });
    }

    // Insérer les événements du tour en tête de l'historique (dans l'ordre de lecture naturel)
    next.logs = [...turnEvents.reverse(), ...next.logs].slice(0, 80);
    next.updatedAt = new Date().toISOString();

    return next;
}

/**
 * Masque la main et les cartes en attente de l'adversaire pour garantir l'équité des tours simultanés en PvP.
 */
export function sanitizeMatchForViewer(
    match: ConquestMatchState,
    viewerId: string | null
): ConquestMatchState {
    const safe = cloneMatch(match);
    const isPlayerA = viewerId !== null && safe.playerA.playerId === viewerId;
    const isPlayerB =
        viewerId !== null &&
        safe.playerB !== null &&
        safe.playerB.playerId === viewerId;

    if (isPlayerA && safe.playerB) {
        safe.playerB.staged = [];
        safe.playerB.hand = [];
    } else if (isPlayerB) {
        safe.playerA.staged = [];
        safe.playerA.hand = [];
    } else {
        // Spectateur éventuel : masquer les deux mains non jouées
        safe.playerA.staged = [];
        safe.playerA.hand = [];
        if (safe.playerB) {
            safe.playerB.staged = [];
            safe.playerB.hand = [];
        }
    }

    return safe;
}

// ============================================================================
// 3. Bot IA Tactique (3 Niveaux : Drone, Tacticien Avengers, Cerveau Oméga)
// ============================================================================

export function generateAIBotSquad(
    catalogCards: MarvelCard[],
    difficulty: AIDifficulty,
    playerCamp: PlayableCamp
): {
    id: string;
    username: string;
    camp: PlayableCamp;
    squadCards: MarvelCard[];
} {
    const aiCamp: PlayableCamp = playerCamp === 'good' ? 'bad' : 'good';

    const filteredPool = catalogCards.filter((c) => {
        if (difficulty === 'recruit') {
            return c.rarity !== 'mythic';
        }
        return true;
    });

    const built =
        buildAuto6CardSquad(filteredPool, aiCamp, difficulty !== 'recruit') ||
        catalogCards
            .filter((c) => normalizeAlignment(c.alignment) === aiCamp)
            .slice(0, SQUAD_SIZE);

    const botNames: Record<AIDifficulty, string> = {
        recruit: 'Drone S.H.I.E.L.D. Mk-I',
        veteran: 'Tacticien Stark IA',
        omega: 'Cerveau Oméga Ultron',
    };

    return {
        id: `bot-${difficulty}`,
        username: botNames[difficulty],
        camp: aiCamp,
        squadCards: built,
    };
}

function scoreAICardOnLocation(
    state: ConquestMatchState,
    aiSideKey: MatchSideKey,
    handCard: ConquestHandCard,
    locIndex: 0 | 1 | 2,
    alreadyStagedOnLoc: MarvelCard[],
    difficulty: AIDifficulty
): number {
    const loc = state.locations[locIndex];
    const myBoard =
        aiSideKey === 'playerA' ? loc.playerACards : loc.playerBCards;
    const enemyBoard =
        aiSideKey === 'playerA' ? loc.playerBCards : loc.playerACards;
    const myScore =
        aiSideKey === 'playerA' ? loc.playerAScore : loc.playerBScore;
    const enemyScore =
        aiSideKey === 'playerA' ? loc.playerBScore : loc.playerAScore;

    let value = handCard.ovr;

    if (difficulty === 'recruit') {
        return value + Math.random() * 18;
    }

    // Bonus de modificateur du Lieu
    const slotIdx = myBoard.length + alreadyStagedOnLoc.length;
    value +=
        computeLocationCardBonus(
            handCard.card,
            handCard.ovr,
            slotIdx,
            loc.locationId
        ) * 1.4;

    if (loc.locationId === 'baxter_building') {
        value += 22; // Contrôler Baxter donne +24 cumulés sur les 2 autres lieux !
    }
    if (loc.locationId === 'asgard' && handCard.ovr >= 78) {
        value += 14;
    }

    // Bonus Combo d'Équipe (+20 %) si un coéquipier est déjà présent sur ce lieu
    const cardSyns = getCardSynergyIds(handCard.card);
    if (cardSyns.length > 0) {
        const alliesHere = [
            ...myBoard.map((b) => b.card),
            ...alreadyStagedOnLoc,
        ];
        const completesCombo = alliesHere.some((ally) =>
            getCardSynergyIds(ally).some((s) => cardSyns.includes(s))
        );
        if (completesCombo) {
            value += 28;
        }
    }

    // Intelligence Oméga sur les Pouvoirs de Révélation et la contestation des lieux
    if (difficulty === 'omega') {
        const isWakanda = loc.locationId === 'wakanda';
        if (
            !isWakanda &&
            (handCard.revealPower === 'cosmique' ||
                handCard.revealPower === 'cogneur') &&
            enemyBoard.length >= 2
        ) {
            value += enemyBoard.length * 9;
        }
        if (
            isWakanda &&
            (handCard.revealPower === 'cosmique' ||
                handCard.revealPower === 'cogneur')
        ) {
            value -= 12; // Éviter de gaspiller ses malus sur Wakanda
        }
        if (handCard.revealPower === 'colosse' && enemyBoard.length >= 2) {
            value += enemyBoard.length * 10;
        }

        // Prioriser un lieu contestable plutôt qu'un lieu déjà largement gagné (> +35) ou perdu (> -55 au T5)
        const diff = myScore - enemyScore;
        if (diff > 35) value -= 18;
        else if (diff >= -28 && diff <= 12) value += 16;
    }

    return value;
}

/**
 * Calcule la liste des placements simultanés du Bot IA pour le tour courant.
 */
export function computeAIPlacementsForTurn(
    state: ConquestMatchState,
    aiSideKey: MatchSideKey = 'playerB'
): Array<{ instanceId: string; locationIndex: 0 | 1 | 2 }> {
    const aiSide = aiSideKey === 'playerA' ? state.playerA : state.playerB;
    if (!aiSide || state.status !== 'in_progress') return [];

    const budget = getTurnOvrBudget(state.turn);
    const remainingHand = [...aiSide.hand];
    const chosen: Array<{
        instanceId: string;
        locationIndex: 0 | 1 | 2;
        card: MarvelCard;
        ovr: number;
    }> = [];

    let usedOvr = 0;

    // Sélection gloutonne pondérée jusqu'à épuisement du budget OVR du tour
    while (remainingHand.length > 0) {
        let bestOption: {
            handIdx: number;
            locIndex: 0 | 1 | 2;
            score: number;
        } | null = null;

        for (let hIdx = 0; hIdx < remainingHand.length; hIdx++) {
            const candidate = remainingHand[hIdx];
            if (budget !== null && usedOvr + candidate.ovr > budget) continue;

            for (const locIndex of [0, 1, 2] as Array<0 | 1 | 2>) {
                const loc = state.locations[locIndex];
                const existingCount =
                    (aiSideKey === 'playerA'
                        ? loc.playerACards.length
                        : loc.playerBCards.length) +
                    chosen.filter((c) => c.locationIndex === locIndex).length;

                const check = canDeployCardToLocation(
                    candidate.card,
                    candidate.ovr,
                    loc.locationId,
                    existingCount
                );
                if (!check.allowed) continue;

                const stagedCardsHere = chosen
                    .filter((c) => c.locationIndex === locIndex)
                    .map((c) => c.card);

                const sc = scoreAICardOnLocation(
                    state,
                    aiSideKey,
                    candidate,
                    locIndex,
                    stagedCardsHere,
                    state.aiDifficulty
                );

                if (!bestOption || sc > bestOption.score) {
                    bestOption = { handIdx: hIdx, locIndex, score: sc };
                }
            }
        }

        if (!bestOption) break;

        const [picked] = remainingHand.splice(bestOption.handIdx, 1);
        usedOvr += picked.ovr;
        chosen.push({
            instanceId: picked.instanceId,
            locationIndex: bestOption.locIndex,
            card: picked.card,
            ovr: picked.ovr,
        });
    }

    return chosen.map(({ instanceId, locationIndex }) => ({
        instanceId,
        locationIndex,
    }));
}
