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

export type ClashPowerId =
    | 'gamma_leap' // Hulk : Bond façon Méga Chevalier + onde Gamma à l'atterrissage
    | 'mjolnir_chain' // Thor : Éclairs en chaîne (2 cibles) + micro-stun façon Sorcier Électrique
    | 'unibeam_ramp' // Iron Man : Rayon continu qui surchauffe (×1 -> ×2.2) façon Dragon de l'Enfer
    | 'vibranium_shield' // Captain America : Bouclier absorbant + ricochet de bouclier
    | 'web_snare' // Spider-Man : Bond rapide + toiles qui ralentissent 50%
    | 'mystic_portal' // Doctor Strange : Orbes mystiques de zone avec repoussement
    | 'healing_claws' // Wolverine : Régénération continue + double taillade 360°
    | 'kinetic_charge' // Black Panther : Charge cinétique violette ×2 dégâts
    | 'explosive_arrows' // Hawkeye : Très longue portée + flèches explosives
    | 'phoenix_nova' // Phoenix : Boules de feu cosmiques + explosion Nova au KO
    | 'infinity_slam' // Thanos : Onde de l'Infini à la pose + frappes de zone étourdissantes
    | 'high_voltage' // Electro : Éclairs en chaîne (2 cibles) + micro-stun
    | 'doom_armor' // Doctor Doom : Bouclier arcanique + salves explosives vertes
    | 'symbiote_leap' // Venom : Bond symbiote + vol de vie 25%
    | 'chaos_hex' // Scarlet Witch : Sphères du Chaos à large zone explosive
    | 'magnetic_push' // Magneto : Projectiles métalliques + violent repoussement
    | 'pumpkin_bombs' // Green Goblin : Rapide + bombes citrouilles explosives
    | 'encephalo_beam' // Ultron : Rayon laser continu à surchauffe progressive
    | 'asgard_illusion' // Loki : Invoque un clone illusoire à ses côtés
    | 'blood_frenzy' // Carnage : Frénésie ultra-rapide + vol de vie
    | 'katana_regen' // Deadpool : Régénération rapide + frappes éclair
    | 'unstoppable_charge' // Juggernaut : Cible les tours + charge inarrêtable ×2 dégâts
    | 'sand_storm' // Sandman : Tourbillon de sable 360° qui ralentit les ennemis
    | 'million_suns'; // Sentry : Onde solaire à la pose + vitesse et coups explosifs

export interface ClashPowerProfile {
    id: ClashPowerId;
    name: string;
    shortTag: string;
    description: string;
    vfxColor: string;
    /** Dégâts de zone à l'apparition (ex: Hulk, Thor, Thanos, Sentry) */
    spawnDamage?: number;
    spawnRadius?: number;
    spawnStunSec?: number;
    /** Bond façon Méga Chevalier (Hulk, Venom, Spider-Man) */
    leapMinRange?: number;
    leapMaxRange?: number;
    leapDamageMult?: number;
    leapSplashRadius?: number;
    /** Éclairs en chaîne façon Sorcier Électrique (Thor, Electro) */
    chainTargets?: number;
    stunSec?: number;
    /** Rayon continu à surchauffe (Iron Man, Ultron) */
    beamRampMaxMult?: number;
    /** Bouclier absorbant au-dessus des PV (Captain America, Doctor Doom) */
    shieldHp?: number;
    /** Ricochet de projectile (Captain America) */
    bounceTargets?: number;
    /** Ralentissement infligé (Spider-Man, Sandman) */
    slowSec?: number;
    slowFactor?: number;
    /** Régénération PV / seconde (Wolverine, Deadpool) */
    regenPerSec?: number;
    /** Vol de vie en % des dégâts infligés (Venom, Carnage) */
    lifestealPct?: number;
    /** Charge façon Prince (Black Panther, Juggernaut) */
    chargeDelaySec?: number;
    chargeSpeedMult?: number;
    chargeDamageMult?: number;
    /** Repoussement renforcé (Magneto, Strange, Hulk, Thanos) */
    knockbackMult?: number;
    /** Explosion de dégâts au KO (Phoenix) */
    deathNovaDamage?: number;
    deathNovaRadius?: number;
    /** Invoque un clone illusoire (Loki) */
    spawnClone?: boolean;
}

export interface ClashRosterBlueprint {
    cardId: number;
    alignmentOverride?: AlignmentCamp;
    role: ClashRole;
    cost: number;
    hp: number;
    damage: number;
    attackInterval: number;
    range: number;
    moveSpeed: number;
    projectileSpeed: number;
    splashRadius: number;
    hitRadius: number;
    scale: number;
    targetBuildingsPriority?: boolean;
    power: ClashPowerProfile;
    modelUrl?: string;
}

/**
 * Roster concentré de 24 personnages Marvel iconiques (10 Héros, 10 Vilains, 4 Jokers Neutres)
 * avec des pouvoirs fidèles aux personnages façon Clash Royale !
 */
export const CLASH_ROSTER_BLUEPRINTS: ClashRosterBlueprint[] = [
    // ======================= HÉROS (10) =======================
    {
        cardId: 175, // Hulk
        alignmentOverride: 'good',
        role: 'tank',
        cost: 7,
        hp: 2150,
        damage: 185,
        attackInterval: 1.45,
        range: 1.55,
        moveSpeed: 1.85,
        projectileSpeed: 0,
        splashRadius: 2.1,
        hitRadius: 0.82,
        scale: 1.32,
        power: {
            id: 'gamma_leap',
            name: 'Bond Gamma',
            shortTag: 'BOND ZONE',
            description:
                'Écrase la zone à l’atterrissage puis bondit sur ses cibles comme le Méga Chevalier.',
            vfxColor: '#22c55e',
            spawnDamage: 240,
            spawnRadius: 2.8,
            leapMinRange: 2.6,
            leapMaxRange: 5.8,
            leapDamageMult: 1.75,
            leapSplashRadius: 2.4,
            knockbackMult: 2.2,
        },
    },
    {
        cardId: 335, // Thor
        alignmentOverride: 'good',
        role: 'mage',
        cost: 5,
        hp: 960,
        damage: 130,
        attackInterval: 1.25,
        range: 5.2,
        moveSpeed: 2.35,
        projectileSpeed: 0, // Éclair instantané en chaîne
        splashRadius: 0,
        hitRadius: 0.64,
        scale: 1.12,
        power: {
            id: 'mjolnir_chain',
            name: 'Foudre de Mjölnir',
            shortTag: 'ÉCLAIR ×2',
            description:
                'Électrocute 2 ennemis à la fois avec des éclairs qui étourdissent brièvement (style Sorcier Électrique).',
            vfxColor: '#38bdf8',
            spawnDamage: 145,
            spawnRadius: 2.4,
            spawnStunSec: 0.5,
            chainTargets: 2,
            stunSec: 0.45,
        },
    },
    {
        cardId: 185, // Iron Man
        alignmentOverride: 'good',
        role: 'mage',
        cost: 5,
        hp: 890,
        damage: 78,
        attackInterval: 0.42,
        range: 5.1,
        moveSpeed: 2.55,
        projectileSpeed: 0, // Rayon Unibeam continu
        splashRadius: 0,
        hitRadius: 0.62,
        scale: 1.06,
        power: {
            id: 'unibeam_ramp',
            name: 'Rayon Unibeam',
            shortTag: 'LASER ×2.2',
            description:
                'Tire un rayon répulseur continu dont les dégâts grimpent jusqu’à ×2,2 pour faire fondre les Tanks.',
            vfxColor: '#38bdf8',
            beamRampMaxMult: 2.25,
        },
    },
    {
        cardId: 78, // Captain America
        alignmentOverride: 'good',
        role: 'tank',
        cost: 4,
        hp: 1080,
        damage: 112,
        attackInterval: 1.05,
        range: 3.4,
        moveSpeed: 2.35,
        projectileSpeed: 15,
        splashRadius: 0,
        hitRadius: 0.66,
        scale: 1.08,
        power: {
            id: 'vibranium_shield',
            name: 'Bouclier Vibranium',
            shortTag: 'BOUCLIER',
            description:
                'Possède un bouclier absorbant (340 PV) et lance son bouclier qui ricoche sur 2 ennemis.',
            vfxColor: '#3b82f6',
            shieldHp: 340,
            bounceTargets: 2,
        },
    },
    {
        cardId: 316, // Spider-Man
        alignmentOverride: 'good',
        role: 'rush',
        cost: 3,
        hp: 670,
        damage: 98,
        attackInterval: 0.82,
        range: 1.65,
        moveSpeed: 3.85,
        projectileSpeed: 0,
        splashRadius: 0,
        hitRadius: 0.56,
        scale: 0.98,
        power: {
            id: 'web_snare',
            name: 'Toile Immobilisante',
            shortTag: 'BOND + SLOW',
            description:
                'Bondit sur l’ennemi et l’entoile, réduisant sa vitesse de 50 %.',
            vfxColor: '#e2e8f0',
            leapMinRange: 2.4,
            leapMaxRange: 4.8,
            leapDamageMult: 1.25,
            slowSec: 2.2,
            slowFactor: 0.5,
        },
    },
    {
        cardId: 117, // Doctor Strange
        alignmentOverride: 'good',
        role: 'mage',
        cost: 4,
        hp: 740,
        damage: 122,
        attackInterval: 1.28,
        range: 5.5,
        moveSpeed: 2.2,
        projectileSpeed: 13.5,
        splashRadius: 1.9,
        hitRadius: 0.58,
        scale: 1.04,
        power: {
            id: 'mystic_portal',
            name: 'Portail Mystique',
            shortTag: 'ZONE + RECUL',
            description:
                'Projette des anneaux arcaniques explosifs qui repoussent les ennemis.',
            vfxColor: '#f59e0b',
            knockbackMult: 2.1,
        },
    },
    {
        cardId: 378, // Wolverine
        alignmentOverride: 'good',
        role: 'duelist',
        cost: 4,
        hp: 1020,
        damage: 118,
        attackInterval: 0.85,
        range: 1.55,
        moveSpeed: 2.85,
        projectileSpeed: 0,
        splashRadius: 1.65,
        hitRadius: 0.62,
        scale: 1.02,
        power: {
            id: 'healing_claws',
            name: 'Griffes & Auto-Soin',
            shortTag: 'RÉGEN + 360°',
            description:
                'Régénère ses PV en continu et taille tous les ennemis autour de lui.',
            vfxColor: '#facc15',
            regenPerSec: 42,
        },
    },
    {
        cardId: 49, // Black Panther
        alignmentOverride: 'good',
        role: 'rush',
        cost: 3,
        hp: 760,
        damage: 105,
        attackInterval: 0.86,
        range: 1.55,
        moveSpeed: 3.3,
        projectileSpeed: 0,
        splashRadius: 0,
        hitRadius: 0.58,
        scale: 1.0,
        power: {
            id: 'kinetic_charge',
            name: 'Charge Cinétique',
            shortTag: 'CHARGE ×2',
            description:
                'Accélère après 1,8 s de course et inflige ×2 dégâts + onde violette au premier coup.',
            vfxColor: '#a855f7',
            chargeDelaySec: 1.8,
            chargeSpeedMult: 1.55,
            chargeDamageMult: 2.0,
        },
    },
    {
        cardId: 165, // Hawkeye
        alignmentOverride: 'good',
        role: 'mage',
        cost: 3,
        hp: 520,
        damage: 94,
        attackInterval: 1.05,
        range: 6.8,
        moveSpeed: 2.45,
        projectileSpeed: 18,
        splashRadius: 1.35,
        hitRadius: 0.52,
        scale: 0.94,
        power: {
            id: 'explosive_arrows',
            name: 'Flèches Explosives',
            shortTag: 'LONGUE PORTÉE',
            description:
                'Snipe à très longue portée (6,8) avec des flèches explosives.',
            vfxColor: '#c084fc',
        },
    },
    {
        cardId: 265, // Phoenix
        alignmentOverride: 'good',
        role: 'mage',
        cost: 6,
        hp: 860,
        damage: 168,
        attackInterval: 1.35,
        range: 5.4,
        moveSpeed: 2.45,
        projectileSpeed: 13.5,
        splashRadius: 2.25,
        hitRadius: 0.62,
        scale: 1.16,
        power: {
            id: 'phoenix_nova',
            name: 'Nova du Phénix',
            shortTag: 'FEU + NOVA KO',
            description:
                'Salves de feu cosmiques en zone et gigantesque explosion Nova lorsqu’elle tombe KO.',
            vfxColor: '#f97316',
            deathNovaDamage: 290,
            deathNovaRadius: 3.1,
        },
    },

    // ======================= VILAINS (10) =======================
    {
        cardId: 333, // Thanos
        alignmentOverride: 'bad',
        role: 'tank',
        cost: 7,
        hp: 2250,
        damage: 195,
        attackInterval: 1.5,
        range: 1.75,
        moveSpeed: 1.75,
        projectileSpeed: 0,
        splashRadius: 2.2,
        hitRadius: 0.85,
        scale: 1.34,
        power: {
            id: 'infinity_slam',
            name: 'Onde de l’Infini',
            shortTag: 'CHOC + STUN',
            description:
                'Onde cosmique à l’arrivée et frappes de zone qui repoussent et étourdissent.',
            vfxColor: '#a855f7',
            spawnDamage: 220,
            spawnRadius: 2.8,
            spawnStunSec: 0.45,
            stunSec: 0.35,
            knockbackMult: 2.1,
        },
    },
    {
        cardId: 123, // Electro
        alignmentOverride: 'bad',
        role: 'mage',
        cost: 4,
        hp: 760,
        damage: 112,
        attackInterval: 1.2,
        range: 5.1,
        moveSpeed: 2.5,
        projectileSpeed: 0,
        splashRadius: 0,
        hitRadius: 0.58,
        scale: 1.04,
        power: {
            id: 'high_voltage',
            name: 'Haute Tension',
            shortTag: 'ÉCLAIR ×2',
            description:
                'Envoie des éclairs simultanés sur 2 ennemis avec étourdissement (style Sorcier Électrique).',
            vfxColor: '#facc15',
            spawnDamage: 120,
            spawnRadius: 2.2,
            spawnStunSec: 0.45,
            chainTargets: 2,
            stunSec: 0.42,
        },
    },
    {
        cardId: 114, // Doctor Doom
        alignmentOverride: 'bad',
        role: 'mage',
        cost: 5,
        hp: 940,
        damage: 138,
        attackInterval: 1.25,
        range: 5.2,
        moveSpeed: 2.25,
        projectileSpeed: 14,
        splashRadius: 1.85,
        hitRadius: 0.64,
        scale: 1.12,
        power: {
            id: 'doom_armor',
            name: 'Armure de Fatalis',
            shortTag: 'BOUCLIER + ZONE',
            description:
                'Protégé par un champ de force (300 PV) et tire des salves arcaniques explosives.',
            vfxColor: '#22c55e',
            shieldHp: 300,
        },
    },
    {
        cardId: 355, // Venom
        alignmentOverride: 'bad',
        role: 'tank',
        cost: 5,
        hp: 1520,
        damage: 145,
        attackInterval: 1.15,
        range: 1.6,
        moveSpeed: 2.45,
        projectileSpeed: 0,
        splashRadius: 1.5,
        hitRadius: 0.72,
        scale: 1.2,
        power: {
            id: 'symbiote_leap',
            name: 'Bond Symbiote',
            shortTag: 'BOND + VOL VIE',
            description:
                'Bondit sur ses proies à mi-distance et récupère 25 % de ses dégâts en PV.',
            vfxColor: '#ef4444',
            leapMinRange: 2.6,
            leapMaxRange: 5.2,
            leapDamageMult: 1.55,
            leapSplashRadius: 1.85,
            lifestealPct: 0.25,
        },
    },
    {
        cardId: 290, // Scarlet Witch
        alignmentOverride: 'bad',
        role: 'mage',
        cost: 4,
        hp: 680,
        damage: 144,
        attackInterval: 1.32,
        range: 5.4,
        moveSpeed: 2.3,
        projectileSpeed: 13,
        splashRadius: 2.15,
        hitRadius: 0.56,
        scale: 1.04,
        power: {
            id: 'chaos_hex',
            name: 'Magie du Chaos',
            shortTag: 'LARGE ZONE',
            description:
                'Lance des sphères cramoisies du Chaos ravageant des groupes entiers.',
            vfxColor: '#ec1d24',
        },
    },
    {
        cardId: 218, // Magneto
        alignmentOverride: 'bad',
        role: 'mage',
        cost: 5,
        hp: 840,
        damage: 134,
        attackInterval: 1.28,
        range: 5.5,
        moveSpeed: 2.2,
        projectileSpeed: 14.5,
        splashRadius: 1.8,
        hitRadius: 0.62,
        scale: 1.08,
        power: {
            id: 'magnetic_push',
            name: 'Champ Magnétique',
            shortTag: 'REPOUSSE ×2.5',
            description:
                'Salves magnétiques qui repoussent violemment tous les assaillants.',
            vfxColor: '#e879f9',
            knockbackMult: 2.6,
        },
    },
    {
        cardId: 158, // Green Goblin
        alignmentOverride: 'bad',
        role: 'rush',
        cost: 3,
        hp: 580,
        damage: 102,
        attackInterval: 1.05,
        range: 4.5,
        moveSpeed: 3.45,
        projectileSpeed: 13.5,
        splashRadius: 1.65,
        hitRadius: 0.55,
        scale: 0.96,
        power: {
            id: 'pumpkin_bombs',
            name: 'Bombes Citrouilles',
            shortTag: 'RUSH EXPLOSIF',
            description:
                'Fonce sur son planeur en bombardant les ennemis à distance.',
            vfxColor: '#f97316',
        },
    },
    {
        cardId: 350, // Ultron
        alignmentOverride: 'bad',
        role: 'mage',
        cost: 5,
        hp: 930,
        damage: 76,
        attackInterval: 0.42,
        range: 5.1,
        moveSpeed: 2.45,
        projectileSpeed: 0,
        splashRadius: 0,
        hitRadius: 0.62,
        scale: 1.08,
        power: {
            id: 'encephalo_beam',
            name: 'Rayon Encephalo',
            shortTag: 'LASER ×2.2',
            description:
                'Faisceau rouge continu à surchauffe progressive — redoutable contre les Tanks.',
            vfxColor: '#ec1d24',
            beamRampMaxMult: 2.2,
        },
    },
    {
        cardId: 211, // Loki
        alignmentOverride: 'bad',
        role: 'duelist',
        cost: 3,
        hp: 620,
        damage: 88,
        attackInterval: 0.9,
        range: 1.6,
        moveSpeed: 2.95,
        projectileSpeed: 0,
        splashRadius: 0,
        hitRadius: 0.56,
        scale: 0.98,
        power: {
            id: 'asgard_illusion',
            name: 'Illusion d’Asgard',
            shortTag: 'DUO CLONE',
            description:
                'Déploie Loki accompagné d’un clone illusoire pour tromper les tours.',
            vfxColor: '#10b981',
            spawnClone: true,
        },
    },
    {
        cardId: 84, // Carnage
        alignmentOverride: 'bad',
        role: 'rush',
        cost: 3,
        hp: 660,
        damage: 96,
        attackInterval: 0.65,
        range: 1.5,
        moveSpeed: 3.75,
        projectileSpeed: 0,
        splashRadius: 0,
        hitRadius: 0.56,
        scale: 0.98,
        power: {
            id: 'blood_frenzy',
            name: 'Frénésie Sanglante',
            shortTag: 'ULTRA-RAPIDE',
            description:
                'Fonce à vitesse éclair avec des frappes frénétiques et 20 % de vol de vie.',
            vfxColor: '#dc2626',
            lifestealPct: 0.2,
        },
    },

    // ======================= JOKERS NEUTRES (4) =======================
    {
        cardId: 108, // Deadpool
        alignmentOverride: 'neutral',
        role: 'duelist',
        cost: 3,
        hp: 820,
        damage: 96,
        attackInterval: 0.72,
        range: 1.55,
        moveSpeed: 3.1,
        projectileSpeed: 0,
        splashRadius: 0,
        hitRadius: 0.58,
        scale: 1.0,
        power: {
            id: 'katana_regen',
            name: 'Katanas & Auto-Soin',
            shortTag: 'RÉGEN RAPIDE',
            description:
                'Régénère 48 PV/s en plein combat tout en enchaînant les coups de katana.',
            vfxColor: '#ef4444',
            regenPerSec: 48,
        },
    },
    {
        cardId: 195, // Juggernaut
        alignmentOverride: 'neutral',
        role: 'tank',
        cost: 6,
        hp: 2050,
        damage: 175,
        attackInterval: 1.35,
        range: 1.6,
        moveSpeed: 2.15,
        projectileSpeed: 0,
        splashRadius: 1.75,
        hitRadius: 0.82,
        scale: 1.3,
        targetBuildingsPriority: true,
        power: {
            id: 'unstoppable_charge',
            name: 'Charge Inarrêtable',
            shortTag: 'TOURS • ×2',
            description:
                'Ignore les troupes, fonce droit sur les tours et inflige ×2 dégâts à l’impact !',
            vfxColor: '#f59e0b',
            chargeDelaySec: 2.0,
            chargeSpeedMult: 1.65,
            chargeDamageMult: 2.0,
            knockbackMult: 2.2,
        },
    },
    {
        cardId: 286, // Sandman
        alignmentOverride: 'neutral',
        role: 'tank',
        cost: 4,
        hp: 1320,
        damage: 102,
        attackInterval: 1.15,
        range: 1.65,
        moveSpeed: 2.05,
        projectileSpeed: 0,
        splashRadius: 2.0,
        hitRadius: 0.7,
        scale: 1.14,
        power: {
            id: 'sand_storm',
            name: 'Tempête de Sable',
            shortTag: 'ZONE + SLOW',
            description:
                'Frappes de sable 360° qui ralentissent de 40 % tous les ennemis proches.',
            vfxColor: '#eab308',
            slowSec: 2.0,
            slowFactor: 0.6,
        },
    },
    {
        cardId: 294, // Sentry
        alignmentOverride: 'neutral',
        role: 'rush',
        cost: 6,
        hp: 1360,
        damage: 162,
        attackInterval: 0.92,
        range: 1.75,
        moveSpeed: 3.4,
        projectileSpeed: 0,
        splashRadius: 1.85,
        hitRadius: 0.68,
        scale: 1.18,
        power: {
            id: 'million_suns',
            name: 'Million de Soleils',
            shortTag: 'NOVA SOLAIRE',
            description:
                'Déclenche une explosion solaire à l’atterrissage puis enchaîne des coups explosifs.',
            vfxColor: '#facc15',
            spawnDamage: 200,
            spawnRadius: 2.6,
            spawnStunSec: 0.35,
        },
    },
];

export const CLASH_BLUEPRINT_BY_ID: ReadonlyMap<number, ClashRosterBlueprint> =
    new Map(CLASH_ROSTER_BLUEPRINTS.map((bp) => [bp.cardId, bp]));

export const CLASH_CURATED_CARD_IDS: ReadonlySet<number> = new Set(
    CLASH_ROSTER_BLUEPRINTS.map((bp) => bp.cardId)
);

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
    attackInterval: number;
    range: number;
    moveSpeed: number;
    projectileSpeed: number;
    splashRadius: number;
    hitRadius: number;
    scale: number;
    targetBuildingsPriority: boolean;
    power: ClashPowerProfile;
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
        description: 'Attaque à distance avec pouvoirs énergétiques.',
        badgeClass: 'border-purple-400/50 bg-purple-500/20 text-purple-200',
        accentHex: '#a855f7',
    },
    duelist: {
        label: 'Duelliste',
        shortLabel: 'Duelliste',
        description: 'Frappes rapides et redoutable en duel rapproché.',
        badgeClass: 'border-red-400/50 bg-red-500/20 text-red-200',
        accentHex: '#ec1d24',
    },
    rush: {
        label: 'Rush',
        shortLabel: 'Rush',
        description: 'Fonce sur les ponts pour mettre une pression immédiate.',
        badgeClass: 'border-sky-400/50 bg-sky-500/20 text-sky-200',
        accentHex: '#38bdf8',
    },
};

export const ALIGNMENT_PEDESTAL_HEX: Record<AlignmentCamp, string> = {
    good: '#2563eb',
    bad: '#dc2626',
    neutral: '#eab308',
};

export const RARITY_FRAME_HEX: Record<CardRarity, string> = {
    common: '#94a3b8',
    rare: '#38bdf8',
    epic: '#a855f7',
    legendary: '#facc15',
    mythic: '#ec1d24',
};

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

export function detectClashRole(card: MarvelCard): ClashRole {
    const bp = CLASH_BLUEPRINT_BY_ID.get(card.id);
    if (bp) return bp.role;
    const tankScore = Math.max(card.strength, card.durability) * 1.15;
    const mageScore = Math.max(card.power, card.intelligence) * 1.15;
    const duelistScore = card.combat * 1.2;
    const rushScore = card.speed * 1.2;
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
 * Résout le roster concentré de 24 cartes Marvel à partir du catalogue live.
 */
export function getCuratedClashCards(
    catalog: MarvelCard[] = MARVEL_CATALOG
): MarvelCard[] {
    const byId = new Map<number, MarvelCard>();
    for (const c of catalog) byId.set(c.id, c);
    for (const c of MARVEL_CATALOG) {
        if (!byId.has(c.id)) byId.set(c.id, c);
    }

    const result: MarvelCard[] = [];
    for (const bp of CLASH_ROSTER_BLUEPRINTS) {
        const found = byId.get(bp.cardId);
        if (found) {
            result.push({
                ...found,
                alignment: bp.alignmentOverride ?? found.alignment,
            });
        }
    }
    return result;
}

/**
 * Construit le profil complet d'une unité Clash 3D (avec son pouvoir signature Marvel).
 */
export function buildClashUnitStats(card: MarvelCard): ClashUnitStats {
    const bp = CLASH_BLUEPRINT_BY_ID.get(card.id);
    const alignment =
        bp?.alignmentOverride ?? normalizeCardAlignment(card.alignment);
    const rarity = normalizeCardRarity(card.rarity, card);
    const ovr = computeClashOvr(card);

    if (bp) {
        return {
            cardId: card.id,
            card: { ...card, alignment },
            alignment,
            rarity,
            ovr,
            role: bp.role,
            roleLabel: CLASH_ROLE_META[bp.role].label,
            cost: bp.cost,
            maxHp: bp.hp,
            damage: bp.damage,
            attackInterval: bp.attackInterval,
            range: bp.range,
            moveSpeed: bp.moveSpeed,
            projectileSpeed: bp.projectileSpeed,
            splashRadius: bp.splashRadius,
            hitRadius: bp.hitRadius,
            scale: bp.scale,
            targetBuildingsPriority: Boolean(bp.targetBuildingsPriority),
            power: bp.power,
            modelUrl: bp.modelUrl,
        };
    }

    // Fallback générique si une carte hors-roster est passée
    const role = detectClashRole(card);
    return {
        cardId: card.id,
        card,
        alignment,
        rarity,
        ovr,
        role,
        roleLabel: CLASH_ROLE_META[role].label,
        cost: 4,
        maxHp: 900,
        damage: 110,
        attackInterval: 1.1,
        range: role === 'mage' ? 5.0 : 1.55,
        moveSpeed: role === 'rush' ? 3.4 : 2.3,
        projectileSpeed: role === 'mage' ? 13 : 0,
        splashRadius: 0,
        hitRadius: 0.62,
        scale: 1.02,
        targetBuildingsPriority: false,
        power: {
            id: 'explosive_arrows',
            name: 'Frappe Héroïque',
            shortTag: 'STANDARD',
            description: 'Combattant Marvel équilibré.',
            vfxColor: '#38bdf8',
        },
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
            errors.push(`Carte en double : ${c.name}.`);
        }
        seen.add(c.id);

        const st = buildClashUnitStats(c);
        if (st.alignment === camp) campCount += 1;
        else if (st.alignment === 'neutral') neutralCount += 1;
        else if (st.alignment === opposite) oppositeCount += 1;

        costSum += st.cost;
        roleCounts[st.role] += 1;
    }

    if (cards.length !== CLASH_DECK_SIZE) {
        errors.push(
            `Ton deck doit contenir exactement ${CLASH_DECK_SIZE} cartes (${cards.length}/${CLASH_DECK_SIZE}).`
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
            `Maximum ${CLASH_MAX_NEUTRAL_JOKERS} jokers Neutres par deck.`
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
 * Construit un deck de 8 cartes iconiques super fun et équilibré depuis le roster curaté (24 cartes).
 */
export function buildAutoClashDeck(
    catalog: MarvelCard[],
    camp: PlayableCamp
): MarvelCard[] {
    const curated = getCuratedClashCards(catalog);
    const byId = new Map(curated.map((c) => [c.id, c]));

    // Decks signatures par défaut (hyper fun avec Hulk/Thor/Iron Man/Cap/Spidey vs Thanos/Electro/Doom/Venom/Loki)
    const signatureOrder =
        camp === 'good'
            ? [175, 335, 185, 78, 316, 117, 378, 108] // Hulk, Thor, Iron Man, Cap, Spider-Man, Strange, Wolverine, Deadpool
            : [333, 123, 114, 355, 290, 158, 211, 195]; // Thanos, Electro, Doom, Venom, Scarlet Witch, Green Goblin, Loki, Juggernaut

    const picked: MarvelCard[] = [];
    for (const id of signatureOrder) {
        const card = byId.get(id);
        if (card) picked.push(card);
    }

    if (picked.length < CLASH_DECK_SIZE) {
        const pickedIds = new Set(picked.map((c) => c.id));
        for (const c of curated) {
            if (picked.length >= CLASH_DECK_SIZE) break;
            if (pickedIds.has(c.id)) continue;
            const st = buildClashUnitStats(c);
            if (st.alignment === camp) {
                picked.push(c);
                pickedIds.add(c.id);
            }
        }
    }

    return picked.slice(0, CLASH_DECK_SIZE);
}

const CLASH_DECK_STORAGE_KEY = 'marvel_tcg_clash3d_curated_decks_v2';

export function loadSavedClashDeckIds(camp: PlayableCamp): number[] | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = window.localStorage.getItem(CLASH_DECK_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<Record<PlayableCamp, number[]>>;
        const ids = parsed[camp];
        if (!Array.isArray(ids) || ids.length !== CLASH_DECK_SIZE) return null;
        return ids
            .map(Number)
            .filter((n) => Number.isInteger(n) && CLASH_CURATED_CARD_IDS.has(n));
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
