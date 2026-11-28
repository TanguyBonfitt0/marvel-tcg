import {
    ActiveBoardSynergy,
    BoardMinion,
    MarvelCard,
    SynergyId,
} from '@/types/tcg';

export interface BoardSynergyTier {
    minCount: number;
    tierLabel: string;
    atkBonus: number;
    hpBonus: number;
}

export interface SynergyDefinition {
    id: SynergyId;
    name: string;
    tagline: string;
    accentColor: string;
    memberCardIds: ReadonlySet<number>;
    exactMemberNames: ReadonlySet<string>;
    tiers: BoardSynergyTier[];
}

export const SYNERGY_DEFINITIONS: SynergyDefinition[] = [
    {
        id: 'original_avengers',
        name: 'Avengers Originaux',
        tagline: 'Initiative Fondatrice S.H.I.E.L.D.',
        accentColor: 'border-sky-400/60 bg-sky-500/15 text-sky-200',
        memberCardIds: new Set([
            346, // Iron Man
            149, // Captain America
            659, // Thor
            332, // Hulk
            107, // Black Widow
            313, // Hawkeye
            30, // Ant-Man
            282, // Giant-Man
            708, // Wasp
            489, // Nick Fury
        ]),
        exactMemberNames: new Set([
            'iron man',
            'captain america',
            'thor',
            'hulk',
            'black widow',
            'hawkeye',
            'ant-man',
            'wasp',
            'nick fury',
        ]),
        tiers: [
            {
                minCount: 2,
                tierLabel: 'Duo Avengers (2+)',
                atkBonus: 1,
                hpBonus: 1,
            },
            {
                minCount: 3,
                tierLabel: 'Rassemblement (3+)',
                atkBonus: 2,
                hpBonus: 2,
            },
        ],
    },
    {
        id: 'fantastic_four',
        name: '4 Fantastiques',
        tagline: 'Cohésion Cosmique du Baxter Building',
        accentColor: 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200',
        memberCardIds: new Set([
            456, // Mister Fantastic
            344, // Invisible Woman
            333, // Human Torch
            658, // Thing
            598, // Silver Surfer
            269, // Franklin Richards
            589, // She-Hulk
        ]),
        exactMemberNames: new Set([
            'mister fantastic',
            'mr fantastic',
            'reed richards',
            'invisible woman',
            'susan storm',
            'human torch',
            'johnny storm',
            'thing',
            'ben grimm',
        ]),
        tiers: [
            {
                minCount: 2,
                tierLabel: 'Tandem Baxter (2+)',
                atkBonus: 1,
                hpBonus: 2,
            },
            {
                minCount: 3,
                tierLabel: 'Famille Fantastique (3+)',
                atkBonus: 2,
                hpBonus: 3,
            },
        ],
    },
    {
        id: 'sinister_six',
        name: 'Sinister Six',
        tagline: 'Embuscade Coordonnée de Super-Vilains',
        accentColor: 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200',
        memberCardIds: new Set([
            225, // Doctor Octopus
            237, // Electro
            395, // Kraven the Hunter
            394, // Kraven II
            479, // Mysterio
            572, // Sandman
            701, // Vulture
            299, // Green Goblin
            300, // Green Goblin II
            328, // Hobgoblin
            412, // Lizard
            581, // Scorpion
            556, // Rhino
            591, // Shocker
        ]),
        exactMemberNames: new Set([
            'doctor octopus',
            'otto octavius',
            'electro',
            'kraven the hunter',
            'mysterio',
            'sandman',
            'vulture',
            'green goblin',
            'hobgoblin',
            'lizard',
            'scorpion',
            'rhino',
            'shocker',
        ]),
        tiers: [
            {
                minCount: 2,
                tierLabel: 'Pacte Sinistre (2+)',
                atkBonus: 2,
                hpBonus: 0,
            },
            {
                minCount: 3,
                tierLabel: 'Assaut Sinister (3+)',
                atkBonus: 3,
                hpBonus: 1,
            },
        ],
    },
    {
        id: 'x_men',
        name: 'X-Men',
        tagline: 'Fraternité Mutante de Krakoa',
        accentColor: 'border-amber-400/60 bg-amber-500/15 text-amber-200',
        memberCardIds: new Set([
            527, // Professor X
            196, // Cyclops
            356, // Jean Grey
            517, // Phoenix
            717, // Wolverine
            638, // Storm
            75, // Beast
            567, // Rogue
            274, // Gambit
            490, // Nightcrawler
            185, // Colossus
            339, // Iceman
            24, // Angel
            40, // Archangel
            529, // Psylocke
            241, // Emma Frost
            586, // Shadowcat
            372, // Jubilee
            92, // Bishop
            145, // Cable
            723, // X-23
            45, // Armor
            423, // Magneto
        ]),
        exactMemberNames: new Set([
            'professor x',
            'cyclops',
            'jean grey',
            'phoenix',
            'wolverine',
            'storm',
            'beast',
            'rogue',
            'gambit',
            'nightcrawler',
            'colossus',
            'iceman',
            'psylocke',
            'emma frost',
            'shadowcat',
            'kitty pryde',
            'jubilee',
            'bishop',
            'cable',
            'x-23',
        ]),
        tiers: [
            {
                minCount: 2,
                tierLabel: 'Gène X (2+)',
                atkBonus: 1,
                hpBonus: 1,
            },
            {
                minCount: 3,
                tierLabel: 'Unité Krakoa (3+)',
                atkBonus: 2,
                hpBonus: 2,
            },
        ],
    },
    {
        id: 'guardians_of_galaxy',
        name: 'Gardiens de la Galaxie',
        tagline: 'Escouade Stellaire du Milano',
        accentColor: 'border-purple-400/60 bg-purple-500/15 text-purple-200',
        memberCardIds: new Set([
            630, // Star-Lord
            275, // Gamora
            234, // Drax
            566, // Rocket Raccoon
            303, // Groot
            431, // Mantis
            487, // Nebula
            705, // Warlock
            496, // Nova
            497, // Nova
        ]),
        exactMemberNames: new Set([
            'star-lord',
            'peter quill',
            'gamora',
            'drax',
            'drax the destroyer',
            'rocket raccoon',
            'groot',
            'mantis',
            'nebula',
            'adam warlock',
            'yondu',
            'cosmo',
            'moondragon',
        ]),
        tiers: [
            {
                minCount: 2,
                tierLabel: 'Équipage Spatial (2+)',
                atkBonus: 2,
                hpBonus: 0,
            },
            {
                minCount: 3,
                tierLabel: 'Escadron Milano (3+)',
                atkBonus: 2,
                hpBonus: 2,
            },
        ],
    },
    {
        id: 'symbiotes',
        name: 'Symbiotes',
        tagline: 'Esprit de Ruche de Klyntar',
        accentColor: 'border-rose-400/60 bg-rose-500/15 text-rose-200',
        memberCardIds: new Set([
            687, // Venom
            688, // Venom II
            689, // Venom III
            690, // Venompool
            162, // Carnage
            617, // Spider-Carnage
            34, // Anti-Venom
            671, // Toxin
            672, // Toxin
            336, // Hybrid
        ]),
        exactMemberNames: new Set([
            'venom',
            'carnage',
            'anti-venom',
            'toxin',
            'hybrid',
            'venompool',
            'knull',
            'agent venom',
            'scream',
            'riot',
            'lasher',
            'phage',
            'agony',
            'she-venom',
            'mania',
        ]),
        tiers: [
            {
                minCount: 2,
                tierLabel: 'Lien Klyntar (2+)',
                atkBonus: 2,
                hpBonus: 1,
            },
            {
                minCount: 3,
                tierLabel: 'Ruche de Knull (3+)',
                atkBonus: 3,
                hpBonus: 2,
            },
        ],
    },
    {
        id: 'thunderbolts',
        name: 'Thunderbolts',
        tagline: 'Force d’Intervention Black-Ops',
        accentColor: 'border-orange-400/60 bg-orange-500/15 text-orange-200',
        memberCardIds: new Set([
            714, // Winter Soldier
            108, // Black Widow II
            653, // Taskmaster
            583, // Sentry
            547, // Red Hulk
            141, // Bullseye
            610, // Songbird
            48, // Atlas
            471, // Moonstone
            421, // Mach-IV
            530, // Punisher
            213, // Deadpool
            238, // Elektra
            416, // Luke Cage
        ]),
        exactMemberNames: new Set([
            'winter soldier',
            'bucky barnes',
            'yelena belova',
            'black widow ii',
            'us agent',
            'u.s. agent',
            'john walker',
            'red guardian',
            'alexis shostakov',
            'alexei shostakov',
            'taskmaster',
            'ghost',
            'ava starr',
            'sentry',
            'baron zemo',
            'helmut zemo',
            'red hulk',
            'bullseye',
            'songbird',
            'moonstone',
            'crossbones',
            'punisher',
        ]),
        tiers: [
            {
                minCount: 2,
                tierLabel: 'Escouade Tactique (2+)',
                atkBonus: 1,
                hpBonus: 2,
            },
            {
                minCount: 3,
                tierLabel: 'Frappe Thunderbolts (3+)',
                atkBonus: 2,
                hpBonus: 2,
            },
        ],
    },
];

function normalizeHeroLabel(value: string | null | undefined): string {
    return (value || '').trim().toLowerCase();
}

export function isCardInSynergy(
    card: MarvelCard,
    synergy: SynergyDefinition
): boolean {
    if (synergy.memberCardIds.has(card.id)) return true;

    const normName = normalizeHeroLabel(card.name);
    const normFull = normalizeHeroLabel(card.full_name);

    if (normName && synergy.exactMemberNames.has(normName)) return true;
    if (normFull && synergy.exactMemberNames.has(normFull)) return true;

    return false;
}

export function getCardSynergyIds(card: MarvelCard): SynergyId[] {
    const matched: SynergyId[] = [];
    for (const def of SYNERGY_DEFINITIONS) {
        if (isCardInSynergy(card, def)) {
            matched.push(def.id);
        }
    }
    return matched;
}

export function formatBoardBonusLabel(
    atkBonus: number,
    hpBonus: number
): string {
    const parts: string[] = [];
    if (atkBonus > 0) parts.push(`+${atkBonus} ATK`);
    if (hpBonus > 0) parts.push(`+${hpBonus} PV`);
    return parts.join(' / ');
}

/**
 * Évalue les Ententes actives parmi une liste de cartes (soit sur le plateau en vie,
 * soit dans le Deckbuilder 12 cartes pour prévisualiser les synergies du deck).
 */
export function detectActiveSynergiesFromCards(
    cards: MarvelCard[]
): ActiveBoardSynergy[] {
    const active: ActiveBoardSynergy[] = [];

    for (const def of SYNERGY_DEFINITIONS) {
        const matchedCards = cards.filter((c) => isCardInSynergy(c, def));
        if (matchedCards.length < 2) continue;

        let chosenTier: BoardSynergyTier | null = null;
        for (const tier of def.tiers) {
            if (matchedCards.length >= tier.minCount) {
                chosenTier = tier;
            }
        }

        if (chosenTier) {
            active.push({
                id: def.id,
                name: def.name,
                tagline: def.tagline,
                tierLabel: chosenTier.tierLabel,
                accentColor: def.accentColor,
                matchedCount: matchedCards.length,
                minRequired: chosenTier.minCount,
                matchedCardIds: Array.from(
                    new Set(matchedCards.map((c) => c.id))
                ),
                atkBonus: chosenTier.atkBonus,
                hpBonus: chosenTier.hpBonus,
            });
        }
    }

    return active.sort((a, b) => b.matchedCount - a.matchedCount);
}

/**
 * Pour le Deckbuilder `/arena/deck` : détecte à la fois les Ententes prêtes (2+ cartes dans le deck)
 * et les Ententes en approche (1/2) pour guider la construction du deck de 12 cartes.
 */
export function detectDeckSynergyProgress(deckCards: MarvelCard[]): Array<{
    definition: SynergyDefinition;
    countInDeck: number;
    activeTier: BoardSynergyTier | null;
    nextTier: BoardSynergyTier | null;
}> {
    const progress: Array<{
        definition: SynergyDefinition;
        countInDeck: number;
        activeTier: BoardSynergyTier | null;
        nextTier: BoardSynergyTier | null;
    }> = [];

    for (const def of SYNERGY_DEFINITIONS) {
        const matched = deckCards.filter((c) => isCardInSynergy(c, def));
        if (matched.length === 0) continue;

        let activeTier: BoardSynergyTier | null = null;
        let nextTier: BoardSynergyTier | null = null;

        for (const tier of def.tiers) {
            if (matched.length >= tier.minCount) {
                activeTier = tier;
            } else if (!nextTier) {
                nextTier = tier;
            }
        }

        progress.push({
            definition: def,
            countInDeck: matched.length,
            activeTier,
            nextTier,
        });
    }

    return progress.sort((a, b) => {
        if (Boolean(b.activeTier) !== Boolean(a.activeTier)) {
            return b.activeTier ? 1 : -1;
        }
        return b.countInDeck - a.countInDeck;
    });
}

/**
 * Recalcule dynamiquement en direct les auras passives sur les serviteurs vivants d'un côté du plateau :
 * - Dès que 2+ membres d'une équipe Marvel sont présents ensemble en vie sur le plateau,
 *   chaque membre de cette équipe reçoit son bonus passif `+ATK / +PV`.
 * - Si l'un d'eux meurt et fait repasser l'équipe sous 2 membres, l'aura se retire proprement.
 */
export function recomputeBoardSynergyAuras(board: BoardMinion[]): {
    updatedBoard: BoardMinion[];
    activeSynergies: ActiveBoardSynergy[];
} {
    const livingMinions = board.filter((m) => m.currentHp > 0);
    const activeSynergies = detectActiveSynergiesFromCards(
        livingMinions.map((m) => m.card)
    );

    const updatedBoard = livingMinions.map((minion) => {
        let nextAtkBonus = 0;
        let nextHpBonus = 0;
        const activeIds: SynergyId[] = [];

        for (const syn of activeSynergies) {
            const def = SYNERGY_DEFINITIONS.find((d) => d.id === syn.id);
            if (def && isCardInSynergy(minion.card, def)) {
                nextAtkBonus += syn.atkBonus;
                nextHpBonus += syn.hpBonus;
                activeIds.push(syn.id);
            }
        }

        const hpBonusDelta = nextHpBonus - minion.auraHpBonus;
        const nextMaxHp = minion.baseHp + nextHpBonus;

        // Si un nouveau bonus d'aura s'active (+PV), les PV actuels montent d'autant ;
        // si une aura disparaît, les PV actuels sont plafonnés au nouveau maxHp sans descendre sous 1.
        let nextCurrentHp = minion.currentHp;
        if (hpBonusDelta > 0) {
            nextCurrentHp += hpBonusDelta;
        } else if (hpBonusDelta < 0) {
            nextCurrentHp = Math.min(nextCurrentHp, nextMaxHp);
        }

        return {
            ...minion,
            auraAtkBonus: nextAtkBonus,
            auraHpBonus: nextHpBonus,
            effectiveAtk: Math.max(1, minion.baseAtk + nextAtkBonus),
            maxHp: nextMaxHp,
            currentHp: nextCurrentHp,
            synergyIds: activeIds,
        };
    });

    return {
        updatedBoard,
        activeSynergies,
    };
}
