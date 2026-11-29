import { AlignmentCamp, LocationId, MarvelCard } from '@/types/tcg';

export const MAX_CARDS_PER_LOCATION = 4;

export interface MarvelLocationDefinition {
    id: LocationId;
    name: string;
    regionTag: string;
    ruleText: string;
    shortBadge: string;
    artworkUrl: string;
    accentHex: string;
    isRestrictiveDeploy: boolean;
    headerGradient: string;
    borderClass: string;
    badgeClass: string;
}

export const MARVEL_LOCATIONS: Record<LocationId, MarvelLocationDefinition> = {
    avengers_tower: {
        id: 'avengers_tower',
        name: 'Tour Avengers',
        regionTag: 'MANHATTAN • S.H.I.E.L.D.',
        ruleText: '+15 % de puissance aux cartes Héros (Good) sur ce lieu.',
        shortBadge: 'Good +15 %',
        artworkUrl: '/arena/locations/avengers_tower.jpg',
        accentHex: '#38bdf8',
        isRestrictiveDeploy: false,
        headerGradient: 'from-sky-900/90 via-blue-950/90 to-zinc-950',
        borderClass: 'border-sky-400/60',
        badgeClass: 'border-sky-300/70 bg-sky-950/90 text-sky-200',
    },
    asteroid_m_latveria: {
        id: 'asteroid_m_latveria',
        name: 'Astéroïde M / Latvéria',
        regionTag: 'BASTION SOUVERAIN',
        ruleText: '+15 % de puissance aux cartes Vilains (Bad) sur ce lieu.',
        shortBadge: 'Bad +15 %',
        artworkUrl: '/arena/locations/asteroid_m_latveria.jpg',
        accentHex: '#ef4444',
        isRestrictiveDeploy: false,
        headerGradient: 'from-red-900/90 via-rose-950/90 to-zinc-950',
        borderClass: 'border-red-500/60',
        badgeClass: 'border-red-300/70 bg-red-950/90 text-red-200',
    },
    dark_dimension: {
        id: 'dark_dimension',
        name: 'Dimension Noire',
        regionTag: 'DOMAINE DE DORMAMMU',
        ruleText:
            '+20 points de puissance aux cartes Neutral ou ayant Pouvoir ≥ 85.',
        shortBadge: 'Neutral / PWR≥85 : +20',
        artworkUrl: '/arena/locations/dark_dimension.jpg',
        accentHex: '#d946ef',
        isRestrictiveDeploy: false,
        headerGradient: 'from-purple-900/90 via-fuchsia-950/90 to-zinc-950',
        borderClass: 'border-fuchsia-400/60',
        badgeClass: 'border-fuchsia-300/70 bg-fuchsia-950/90 text-fuchsia-200',
    },
    danger_room: {
        id: 'danger_room',
        name: 'Salle du Danger',
        regionTag: 'INSTITUT XAVIER',
        ruleText: '+15 % de puissance aux cartes ayant Combat ≥ 80.',
        shortBadge: 'CBT ≥ 80 : +15 %',
        artworkUrl: '/arena/locations/danger_room.jpg',
        accentHex: '#f59e0b',
        isRestrictiveDeploy: false,
        headerGradient: 'from-amber-900/85 via-orange-950/90 to-zinc-950',
        borderClass: 'border-amber-400/60',
        badgeClass: 'border-amber-300/70 bg-amber-950/90 text-amber-200',
    },
    baxter_building: {
        id: 'baxter_building',
        name: 'Baxter Building',
        regionTag: 'QG 4 FANTASTIQUES',
        ruleText:
            'Le joueur en tête sur ce lieu donne +12 points de bonus aux deux autres lieux.',
        shortBadge: 'Leader : +12 aux 2 autres',
        artworkUrl: '/arena/locations/baxter_building.jpg',
        accentHex: '#22d3ee',
        isRestrictiveDeploy: false,
        headerGradient: 'from-cyan-900/90 via-sky-950/90 to-zinc-950',
        borderClass: 'border-cyan-400/60',
        badgeClass: 'border-cyan-300/70 bg-cyan-950/90 text-cyan-200',
    },
    the_raft: {
        id: 'the_raft',
        name: 'Prison du Raft',
        regionTag: 'HAUTE SÉCURITÉ',
        ruleText: 'Interdit de déployer des cartes de 80 OVR ou plus ici.',
        shortBadge: 'OVR < 80 requis',
        artworkUrl: '/arena/locations/the_raft.jpg',
        accentHex: '#94a3b8',
        isRestrictiveDeploy: true,
        headerGradient: 'from-slate-800/95 via-zinc-900/95 to-zinc-950',
        borderClass: 'border-slate-400/60',
        badgeClass: 'border-slate-300/60 bg-slate-900/90 text-slate-200',
    },
    sanctum_sanctorum: {
        id: 'sanctum_sanctorum',
        name: 'Sanctum Sanctorum',
        regionTag: '177A BLEECKER STREET',
        ruleText:
            'Seules les cartes avec Intelligence ≥ 75 ou Pouvoir ≥ 75 peuvent être posées ici.',
        shortBadge: 'INT ≥ 75 ou PWR ≥ 75',
        artworkUrl: '/arena/locations/sanctum_sanctorum.jpg',
        accentHex: '#818cf8',
        isRestrictiveDeploy: true,
        headerGradient: 'from-indigo-900/90 via-violet-950/90 to-zinc-950',
        borderClass: 'border-indigo-400/60',
        badgeClass: 'border-indigo-300/70 bg-indigo-950/90 text-indigo-200',
    },
    wakanda: {
        id: 'wakanda',
        name: 'Wakanda',
        regionTag: 'DÔME DE VIBRANIUM',
        ruleText:
            'Les cartes posées ici ne peuvent pas voir leur puissance réduite par les capacités adverses.',
        shortBadge: 'Immunité malus',
        artworkUrl: '/arena/locations/wakanda.jpg',
        accentHex: '#10b981',
        isRestrictiveDeploy: false,
        headerGradient: 'from-emerald-900/90 via-teal-950/90 to-zinc-950',
        borderClass: 'border-emerald-400/60',
        badgeClass: 'border-emerald-300/70 bg-emerald-950/90 text-emerald-200',
    },
    asgard: {
        id: 'asgard',
        name: 'Asgard — Pont Bifrost',
        regionTag: 'ROYAUME ÉTERNEL',
        ruleText:
            'Le joueur qui possède la carte au plus haut OVR sur ce lieu gagne +15 points ici.',
        shortBadge: 'Meilleur OVR : +15',
        artworkUrl: '/arena/locations/asgard.jpg',
        accentHex: '#facc15',
        isRestrictiveDeploy: false,
        headerGradient: 'from-yellow-800/85 via-amber-950/90 to-zinc-950',
        borderClass: 'border-yellow-400/65',
        badgeClass: 'border-yellow-300/70 bg-yellow-950/90 text-yellow-200',
    },
    sakaar: {
        id: 'sakaar',
        name: 'Sakaar — Grande Arène',
        regionTag: 'TOURNOI DU GRAND MAÎTRE',
        ruleText:
            'La première carte déployée par chaque joueur sur ce lieu gagne +15 points de puissance.',
        shortBadge: '1re carte : +15',
        artworkUrl: '/arena/locations/sakaar.jpg',
        accentHex: '#fb923c',
        isRestrictiveDeploy: false,
        headerGradient: 'from-orange-900/90 via-red-950/90 to-zinc-950',
        borderClass: 'border-orange-400/60',
        badgeClass: 'border-orange-300/70 bg-orange-950/90 text-orange-200',
    },
    knowhere: {
        id: 'knowhere',
        name: 'Knowhere',
        regionTag: 'CONFINS COSMIQUES',
        ruleText:
            '+15 % de puissance aux cartes ayant Vitesse ≥ 80 ou Endurance ≥ 85.',
        shortBadge: 'SPD≥80 / DUR≥85 : +15 %',
        artworkUrl: '/arena/locations/knowhere.jpg',
        accentHex: '#2dd4bf',
        isRestrictiveDeploy: false,
        headerGradient: 'from-teal-900/90 via-cyan-950/90 to-zinc-950',
        borderClass: 'border-teal-400/60',
        badgeClass: 'border-teal-300/70 bg-teal-950/90 text-teal-200',
    },
};

export const ALL_LOCATION_IDS: LocationId[] = Object.keys(
    MARVEL_LOCATIONS
) as LocationId[];

export function normalizeAlignment(
    raw: string | null | undefined
): AlignmentCamp {
    const cleaned = (raw || '').trim().toLowerCase();
    if (cleaned === 'good') return 'good';
    if (cleaned === 'bad') return 'bad';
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
 * Vérifie si un joueur a le droit de déployer `card` sur `locationId` (max 4 cartes + restrictions du Raft / Sanctum).
 */
export function canDeployCardToLocation(
    card: MarvelCard,
    ovr: number,
    locationId: LocationId,
    existingAndStagedCount: number
): { allowed: boolean; reason?: string } {
    if (existingAndStagedCount >= MAX_CARDS_PER_LOCATION) {
        return {
            allowed: false,
            reason: `Ce lieu est complet (${MAX_CARDS_PER_LOCATION}/${MAX_CARDS_PER_LOCATION} cartes max).`,
        };
    }

    if (locationId === 'the_raft' && ovr >= 80) {
        return {
            allowed: false,
            reason: `Prison du Raft : interdit aux cartes de 80 OVR ou plus (${card.name} = ${ovr} OVR).`,
        };
    }

    if (
        locationId === 'sanctum_sanctorum' &&
        card.intelligence < 75 &&
        card.power < 75
    ) {
        return {
            allowed: false,
            reason: `Sanctum Sanctorum : exige Intelligence ≥ 75 ou Pouvoir ≥ 75 (${card.name} : INT ${card.intelligence} / PWR ${card.power}).`,
        };
    }

    return { allowed: true };
}

/**
 * Calcule le bonus individuel accordé par le Lieu à une carte posée à la position `slotIndex` (0..3).
 */
export function computeLocationCardBonus(
    card: MarvelCard,
    ovr: number,
    slotIndex: number,
    locationId: LocationId
): number {
    const align = normalizeAlignment(card.alignment);

    switch (locationId) {
        case 'avengers_tower':
            return align === 'good' ? Math.round(ovr * 0.15) : 0;

        case 'asteroid_m_latveria':
            return align === 'bad' ? Math.round(ovr * 0.15) : 0;

        case 'dark_dimension':
            return align === 'neutral' || card.power >= 85 ? 20 : 0;

        case 'danger_room':
            return card.combat >= 80 ? Math.round(ovr * 0.15) : 0;

        case 'sakaar':
            return slotIndex === 0 ? 15 : 0;

        case 'knowhere':
            return card.speed >= 80 || card.durability >= 85
                ? Math.round(ovr * 0.15)
                : 0;

        default:
            return 0;
    }
}

/**
 * Tire aléatoirement 3 Lieux Marvel distincts (en limitant à 1 lieu à déploiement restrictif max par partie).
 */
export function drawThreeRandomLocations(): [
    LocationId,
    LocationId,
    LocationId,
] {
    const pool = [...ALL_LOCATION_IDS];
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    const chosen: LocationId[] = [];
    let restrictiveUsed = false;

    for (const locId of pool) {
        if (chosen.length >= 3) break;
        const meta = MARVEL_LOCATIONS[locId];
        if (meta.isRestrictiveDeploy && restrictiveUsed) {
            continue;
        }
        if (meta.isRestrictiveDeploy) {
            restrictiveUsed = true;
        }
        chosen.push(locId);
    }

    return [chosen[0], chosen[1], chosen[2]];
}
