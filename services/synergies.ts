import {
    ActiveSquadSynergy,
    LocationSynergyBadge,
    MarvelCard,
    SynergyId,
} from '@/types/tcg';

export const LOCATION_TEAM_COMBO_PCT = 0.2; // +20 % de puissance sur toute la zone

export interface SynergyDefinition {
    id: SynergyId;
    name: string;
    tagline: string;
    accentColor: string;
    exactMemberNames: ReadonlySet<string>;
}

export const SYNERGY_DEFINITIONS: SynergyDefinition[] = [
    {
        id: 'original_avengers',
        name: 'Avengers Originaux',
        tagline: 'Initiative Fondatrice S.H.I.E.L.D.',
        accentColor: 'border-sky-400/60 bg-sky-500/15 text-sky-200',
        exactMemberNames: new Set([
            'iron man',
            'tony stark',
            'captain america',
            'steve rogers',
            'sam wilson',
            'falcon',
            'thor',
            'thor odinson',
            'hulk',
            'bruce banner',
            'black widow',
            'natasha romanoff',
            'hawkeye',
            'clint barton',
            'ant-man',
            'hank pym',
            'scott lang',
            'giant-man',
            'wasp',
            'janet van dyne',
            'nick fury',
        ]),
    },
    {
        id: 'fantastic_four',
        name: '4 Fantastiques',
        tagline: 'Cohésion Cosmique du Baxter Building',
        accentColor: 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200',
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
            'silver surfer',
            'franklin richards',
            'she-hulk',
        ]),
    },
    {
        id: 'sinister_six',
        name: 'Sinister Six',
        tagline: 'Embuscade Coordonnée de Super-Vilains',
        accentColor: 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200',
        exactMemberNames: new Set([
            'doctor octopus',
            'otto octavius',
            'electro',
            'max dillon',
            'kraven the hunter',
            'kraven ii',
            'sergei kravinoff',
            'mysterio',
            'quentin beck',
            'sandman',
            'flint marko',
            'vulture',
            'adrian toomes',
            'green goblin',
            'green goblin ii',
            'norman osborn',
            'hobgoblin',
            'lizard',
            'curt connors',
            'scorpion',
            'mac gargan',
            'rhino',
            'shocker',
        ]),
    },
    {
        id: 'x_men',
        name: 'X-Men',
        tagline: 'Fraternité Mutante de Krakoa',
        accentColor: 'border-amber-400/60 bg-amber-500/15 text-amber-200',
        exactMemberNames: new Set([
            'professor x',
            'charles xavier',
            'cyclops',
            'scott summers',
            'jean grey',
            'phoenix',
            'wolverine',
            'logan',
            'james howlett',
            'storm',
            'ororo munroe',
            'beast',
            'hank mccoy',
            'rogue',
            'gambit',
            'remy lebeau',
            'nightcrawler',
            'kurt wagner',
            'colossus',
            'piotr rasputin',
            'iceman',
            'bobby drake',
            'angel',
            'archangel',
            'psylocke',
            'emma frost',
            'shadowcat',
            'kitty pryde',
            'jubilee',
            'bishop',
            'cable',
            'x-23',
            'laura kinney',
            'armor',
            'magneto',
            'erik lehnsherr',
        ]),
    },
    {
        id: 'guardians_of_galaxy',
        name: 'Gardiens de la Galaxie',
        tagline: 'Escouade Stellaire du Milano',
        accentColor: 'border-purple-400/60 bg-purple-500/15 text-purple-200',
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
            'warlock',
            'adam warlock',
            'nova',
            'richard rider',
            'yondu',
            'cosmo',
            'moondragon',
        ]),
    },
    {
        id: 'symbiotes',
        name: 'Symbiotes',
        tagline: 'Esprit de Ruche de Klyntar',
        accentColor: 'border-rose-400/60 bg-rose-500/15 text-rose-200',
        exactMemberNames: new Set([
            'venom',
            'venom ii',
            'venom iii',
            'eddie brock',
            'carnage',
            'cletus kasady',
            'spider-carnage',
            'anti-venom',
            'toxin',
            'hybrid',
            'venompool',
            'knull',
            'agent venom',
            'flash thompson',
            'scream',
            'riot',
            'lasher',
            'phage',
            'agony',
            'she-venom',
            'mania',
        ]),
    },
    {
        id: 'thunderbolts',
        name: 'Thunderbolts',
        tagline: 'Force d’Intervention Black-Ops',
        accentColor: 'border-orange-400/60 bg-orange-500/15 text-orange-200',
        exactMemberNames: new Set([
            'winter soldier',
            'bucky barnes',
            'james buchanan barnes',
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
            'robert reynolds',
            'baron zemo',
            'helmut zemo',
            'red hulk',
            'thunderbolt ross',
            'bullseye',
            'songbird',
            'atlas',
            'moonstone',
            'mach-iv',
            'crossbones',
            'punisher',
            'frank castle',
            'deadpool',
            'wade wilson',
            'elektra',
            'luke cage',
        ]),
    },
];

function normalizeHeroLabel(value: string | null | undefined): string {
    return (value || '').trim().toLowerCase();
}

function stripVariantSuffix(label: string): string {
    return label.replace(/\s*\([^)]*\)\s*$/g, '').trim();
}

export function isCardInSynergy(
    card: MarvelCard,
    synergy: SynergyDefinition
): boolean {
    const normName = normalizeHeroLabel(card.name);
    const baseName = stripVariantSuffix(normName);
    const normFull = normalizeHeroLabel(card.full_name);
    const baseFull = stripVariantSuffix(normFull);

    if (normName && synergy.exactMemberNames.has(normName)) return true;
    if (baseName && synergy.exactMemberNames.has(baseName)) return true;
    if (normFull && synergy.exactMemberNames.has(normFull)) return true;
    if (baseFull && synergy.exactMemberNames.has(baseFull)) return true;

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
 * Détecte les Ententes Marvel présentes (2+ membres) dans une escouade de 6 cartes.
 */
export function detectSquadSynergies(cards: MarvelCard[]): ActiveSquadSynergy[] {
    const active: ActiveSquadSynergy[] = [];

    for (const def of SYNERGY_DEFINITIONS) {
        const matched = cards.filter((c) => isCardInSynergy(c, def));
        if (matched.length >= 2) {
            active.push({
                id: def.id,
                name: def.name,
                tagline: def.tagline,
                accentColor: def.accentColor,
                matchedCount: matched.length,
                matchedCardIds: matched.map((c) => c.id),
            });
        }
    }

    return active.sort((a, b) => b.matchedCount - a.matchedCount);
}

/**
 * Pour `/arena/deck` : affiche à la fois les Ententes prêtes (2+ membres) et en approche (1/2).
 */
export function detectSquadSynergyProgress(squadCards: MarvelCard[]): Array<{
    definition: SynergyDefinition;
    countInSquad: number;
    isActive: boolean;
    matchedNames: string[];
}> {
    const progress: Array<{
        definition: SynergyDefinition;
        countInSquad: number;
        isActive: boolean;
        matchedNames: string[];
    }> = [];

    for (const def of SYNERGY_DEFINITIONS) {
        const matched = squadCards.filter((c) => isCardInSynergy(c, def));
        if (matched.length === 0) continue;

        progress.push({
            definition: def,
            countInSquad: matched.length,
            isActive: matched.length >= 2,
            matchedNames: matched.map((c) => c.name),
        });
    }

    return progress.sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        return b.countInSquad - a.countInSquad;
    });
}

/**
 * Détecte les Combos d'Équipe actifs sur un Lieu précis (2+ membres d'une même équipe posés par le même joueur).
 */
export function detectLocationSynergies(
    cardsOnLocation: MarvelCard[],
    nullified: boolean
): LocationSynergyBadge[] {
    const badges: LocationSynergyBadge[] = [];

    for (const def of SYNERGY_DEFINITIONS) {
        const matched = cardsOnLocation.filter((c) => isCardInSynergy(c, def));
        if (matched.length >= 2) {
            badges.push({
                id: def.id,
                name: def.name,
                accentColor: def.accentColor,
                matchedCount: matched.length,
                matchedCardIds: matched.map((c) => c.id),
                nullified,
            });
        }
    }

    return badges;
}
