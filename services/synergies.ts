import {
    ActiveSynergy,
    MarvelCard,
    StatKey,
    SynergyBonusPct,
    SynergyId,
} from '@/types/tcg';

export interface SynergyTier {
    minCount: number;
    tierLabel: string;
    bonusesPct: SynergyBonusPct;
}

export interface SynergyDefinition {
    id: SynergyId;
    name: string;
    tagline: string;
    accentColor: string;
    memberCardIds: ReadonlySet<number>;
    exactMemberNames: ReadonlySet<string>;
    tiers: SynergyTier[];
}

export const STAT_SHORT_LABELS: Record<StatKey, string> = {
    intelligence: 'INT',
    strength: 'FOR',
    speed: 'VIT',
    durability: 'END',
    power: 'PUI',
    combat: 'CMB',
};

const ALL_STAT_KEYS: StatKey[] = [
    'intelligence',
    'strength',
    'speed',
    'durability',
    'power',
    'combat',
];

export const SYNERGY_DEFINITIONS: SynergyDefinition[] = [
    {
        id: 'original_avengers',
        name: 'Avengers Originaux',
        tagline: 'Initiative Fondatrice du S.H.I.E.L.D.',
        accentColor: 'border-sky-400/50 bg-sky-500/15 text-sky-200',
        memberCardIds: new Set([
            346, // Iron Man
            149, // Captain America
            659, // Thor
            332, // Hulk
            107, // Black Widow
            313, // Hawkeye
            30, // Ant-Man (Hank Pym)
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
                tierLabel: 'Duo Fondateur (2+)',
                bonusesPct: { combat: 8, durability: 8 },
            },
            {
                minCount: 4,
                tierLabel: 'Rassemblement Avengers (4+)',
                bonusesPct: { combat: 16, durability: 15, power: 10 },
            },
        ],
    },
    {
        id: 'fantastic_four',
        name: '4 Fantastiques',
        tagline: 'Explorateurs du Baxter Building',
        accentColor: 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200',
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
                tierLabel: 'Tandem Cosmique (2+)',
                bonusesPct: { intelligence: 10, durability: 8 },
            },
            {
                minCount: 4,
                tierLabel: 'Quatuor Baxter (4+)',
                bonusesPct: {
                    intelligence: 18,
                    durability: 16,
                    power: 12,
                },
            },
        ],
    },
    {
        id: 'sinister_six',
        name: 'Sinister Six',
        tagline: 'Coalition des Ennemis Jurés de Spider-Man',
        accentColor: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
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
                tierLabel: 'Conspiration Sinistre (2+)',
                bonusesPct: { intelligence: 8, combat: 8 },
            },
            {
                minCount: 4,
                tierLabel: 'Pacte Sinister (4+)',
                bonusesPct: {
                    intelligence: 14,
                    combat: 14,
                    speed: 10,
                },
            },
            {
                minCount: 6,
                tierLabel: 'Sinister Six au Complet (6)',
                bonusesPct: {
                    intelligence: 20,
                    combat: 18,
                    strength: 15,
                    speed: 15,
                },
            },
        ],
    },
    {
        id: 'x_men',
        name: 'X-Men',
        tagline: 'Institut Xavier & Génome Mutant X',
        accentColor: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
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
            423, // Magneto (Krakoa / X-Men)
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
                tierLabel: 'Cellule Mutante (2+)',
                bonusesPct: { power: 9, intelligence: 8 },
            },
            {
                minCount: 4,
                tierLabel: 'Protocole Krakoa (4+)',
                bonusesPct: { power: 16, intelligence: 14, combat: 10 },
            },
        ],
    },
    {
        id: 'guardians_of_galaxy',
        name: 'Gardiens de la Galaxie',
        tagline: 'Escadron Stellaire du Milano',
        accentColor: 'border-purple-400/50 bg-purple-500/15 text-purple-200',
        memberCardIds: new Set([
            630, // Star-Lord
            275, // Gamora
            234, // Drax the Destroyer
            566, // Rocket Raccoon
            303, // Groot
            431, // Mantis
            487, // Nebula
            705, // Warlock (Adam Warlock)
            496, // Nova (Richard Rider)
            497, // Nova (Frankie Raye)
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
                tierLabel: 'Patrouille Stellaire (2+)',
                bonusesPct: { speed: 10, combat: 8 },
            },
            {
                minCount: 4,
                tierLabel: 'Équipage du Milano (4+)',
                bonusesPct: { speed: 18, combat: 14, durability: 10 },
            },
        ],
    },
    {
        id: 'symbiotes',
        name: 'Symbiotes',
        tagline: 'Esprit de Ruche de Klyntar',
        accentColor: 'border-rose-400/50 bg-rose-500/15 text-rose-200',
        memberCardIds: new Set([
            687, // Venom
            688, // Venom II
            689, // Venom III
            690, // Venompool
            162, // Carnage
            617, // Spider-Carnage
            34, // Anti-Venom
            671, // Toxin
            672, // Toxin (Eddie Brock)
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
                tierLabel: 'Lien Symbiotique (2+)',
                bonusesPct: { strength: 12, durability: 10 },
            },
            {
                minCount: 4,
                tierLabel: 'Ruche de Knull (4+)',
                bonusesPct: {
                    strength: 20,
                    durability: 18,
                    speed: 12,
                },
            },
        ],
    },
    {
        id: 'thunderbolts',
        name: 'Thunderbolts',
        tagline: 'Opérations Clandestines & Rédemption Musclée',
        accentColor: 'border-orange-400/50 bg-orange-500/15 text-orange-200',
        memberCardIds: new Set([
            714, // Winter Soldier
            108, // Black Widow II (Yelena Belova)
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
                tierLabel: 'Cellule Black-Ops (2+)',
                bonusesPct: { combat: 10, strength: 8 },
            },
            {
                minCount: 4,
                tierLabel: 'Escouade Thunderbolts (4+)',
                bonusesPct: { combat: 18, strength: 15, speed: 12 },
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

/**
 * Détecte toutes les Ententes actives dans un deck (jusqu'à 6 cartes).
 */
export function detectDeckSynergies(deckCards: MarvelCard[]): ActiveSynergy[] {
    const uniqueById = new Map<number, MarvelCard>();
    for (const card of deckCards) {
        uniqueById.set(card.id, card);
    }
    const cards = Array.from(uniqueById.values());

    const active: ActiveSynergy[] = [];

    for (const def of SYNERGY_DEFINITIONS) {
        const matchedCardIds = cards
            .filter((c) => isCardInSynergy(c, def))
            .map((c) => c.id);

        if (matchedCardIds.length === 0) continue;

        let chosenTier: SynergyTier | null = null;
        for (const tier of def.tiers) {
            if (matchedCardIds.length >= tier.minCount) {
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
                matchedCount: matchedCardIds.length,
                minRequired: chosenTier.minCount,
                matchedCardIds,
                bonusesPct: chosenTier.bonusesPct,
            });
        }
    }

    return active.sort((a, b) => b.matchedCount - a.matchedCount);
}

/**
 * Retourne également les ententes en cours de construction (ex: 1/2 membres)
 * pour guider le joueur dans le Deckbuilder `/arena/deck`.
 */
export function detectDraftSynergyProgress(deckCards: MarvelCard[]): Array<{
    definition: SynergyDefinition;
    matchedCardIds: number[];
    activeTier: SynergyTier | null;
    nextTier: SynergyTier | null;
}> {
    const uniqueById = new Map<number, MarvelCard>();
    for (const card of deckCards) uniqueById.set(card.id, card);
    const cards = Array.from(uniqueById.values());

    const progress: Array<{
        definition: SynergyDefinition;
        matchedCardIds: number[];
        activeTier: SynergyTier | null;
        nextTier: SynergyTier | null;
    }> = [];

    for (const def of SYNERGY_DEFINITIONS) {
        const matchedCardIds = cards
            .filter((c) => isCardInSynergy(c, def))
            .map((c) => c.id);
        if (matchedCardIds.length === 0) continue;

        let activeTier: SynergyTier | null = null;
        let nextTier: SynergyTier | null = null;

        for (const tier of def.tiers) {
            if (matchedCardIds.length >= tier.minCount) {
                activeTier = tier;
            } else if (!nextTier) {
                nextTier = tier;
            }
        }

        progress.push({
            definition: def,
            matchedCardIds,
            activeTier,
            nextTier,
        });
    }

    return progress.sort((a, b) => {
        if (Boolean(b.activeTier) !== Boolean(a.activeTier)) {
            return b.activeTier ? 1 : -1;
        }
        return b.matchedCardIds.length - a.matchedCardIds.length;
    });
}

/**
 * Applique les bonus passifs en pourcentage des Ententes actives sur les 6 statistiques d'une carte.
 * - Chaque membre appartenant à une Entente active reçoit 100 % du bonus de cette équipe.
 * - Lorsqu'une Entente atteint un palier majeur (4+ membres), ses alliés hors-équipe du deck
 *   bénéficient aussi de 50 % d'aura tactique.
 */
export function computeCardEffectiveStats(
    card: MarvelCard,
    activeSynergies: ActiveSynergy[]
): {
    baseStats: Record<StatKey, number>;
    effectiveStats: Record<StatKey, number>;
    synergyIds: SynergyId[];
    totalBonusPct: Partial<Record<StatKey, number>>;
} {
    const baseStats: Record<StatKey, number> = {
        intelligence: card.intelligence,
        strength: card.strength,
        speed: card.speed,
        durability: card.durability,
        power: card.power,
        combat: card.combat,
    };

    const totalBonusPct: Partial<Record<StatKey, number>> = {};
    const cardSynergyIds: SynergyId[] = [];

    for (const syn of activeSynergies) {
        const isDirectMember = syn.matchedCardIds.includes(card.id);
        const auraFactor = isDirectMember
            ? 1
            : syn.matchedCount >= 4
            ? 0.5
            : 0;

        if (isDirectMember) {
            cardSynergyIds.push(syn.id);
        }
        if (auraFactor <= 0) continue;

        for (const stat of ALL_STAT_KEYS) {
            const pct = syn.bonusesPct[stat];
            if (!pct) continue;
            const nextPct = Math.min(
                40,
                (totalBonusPct[stat] || 0) + Math.round(pct * auraFactor)
            );
            totalBonusPct[stat] = nextPct;
        }
    }

    const effectiveStats = { ...baseStats };
    for (const stat of ALL_STAT_KEYS) {
        const bonus = totalBonusPct[stat] || 0;
        if (bonus > 0) {
            effectiveStats[stat] = Math.round(
                baseStats[stat] * (1 + bonus / 100)
            );
        }
    }

    return {
        baseStats,
        effectiveStats,
        synergyIds: cardSynergyIds,
        totalBonusPct,
    };
}

export function formatSynergyBonuses(bonusesPct: SynergyBonusPct): string[] {
    const parts: string[] = [];
    for (const stat of ALL_STAT_KEYS) {
        const val = bonusesPct[stat];
        if (val && val > 0) {
            parts.push(`+${val}% ${STAT_SHORT_LABELS[stat]}`);
        }
    }
    return parts;
}
