import { canUseOptionalLocalStorage } from '@/lib/rgpd';
import {
    PlayerShowcase,
    ShowcaseFrameStyle,
    ShowcaseLayoutId,
    ShowcaseThemeId,
} from '@/types/tcg';

export const MAX_SHOWCASES_PER_USER = 8;
export const MAX_SHOWCASE_TITLE_LENGTH = 48;
export const MAX_SHOWCASE_SUBTITLE_LENGTH = 90;

export interface ShowcaseLayoutDefinition {
    id: ShowcaseLayoutId;
    label: string;
    shortLabel: string;
    badgeLabel: string;
    description: string;
    defaultTitle: string;
    orderHint: string;
    minCards: number;
    maxCards: number;
    slotLabels: string[];
}

export const SHOWCASE_LAYOUTS: ShowcaseLayoutDefinition[] = [
    {
        id: 'podium',
        label: 'Podium Top 3',
        shortLabel: 'Podium',
        badgeLabel: 'PODIUM TOP 3',
        description: 'Tes 3 plus belles cartes hissées sur 3 marches métalliques',
        defaultTitle: 'Mon Podium Top 3',
        orderHint: 'Ordre : 1er (Centre Or), 2e (Gauche Argent), 3e (Droite Bronze)',
        minCards: 3,
        maxCards: 3,
        slotLabels: ['1ER • OR', '2E • ARGENT', '3E • BRONZE'],
    },
    {
        id: 'vedette',
        label: 'Vedette #1',
        shortLabel: 'Vedette',
        badgeLabel: 'COVER #1 • VEDETTE',
        description: '1 pièce maîtresse exposée façon couverture Marvel #1 + stats',
        defaultTitle: 'Ma Pièce Maîtresse',
        orderHint: 'Choisis ta carte star absolue (1 carte)',
        minCards: 1,
        maxCards: 1,
        slotLabels: ['VEDETTE #1'],
    },
    {
        id: 'frise',
        label: 'Frise Saga',
        shortLabel: 'Frise',
        badgeLabel: 'FRISE SAGA COMICS',
        description: 'Une fresque chronologique de 2 à 6 cartes alignées en planche',
        defaultTitle: 'Ma Frise Marvel',
        orderHint: 'Ordre de lecture de gauche à droite (2 à 6 cartes)',
        minCards: 2,
        maxCards: 6,
        slotLabels: ['#01', '#02', '#03', '#04', '#05', '#06'],
    },
    {
        id: 'equipe',
        label: 'Équipe Héros',
        shortLabel: 'Équipe',
        badgeLabel: 'ESCOUADE MARVEL',
        description: 'Ton équipe de 4 à 6 héros/vilains avec Leader & synergies auto',
        defaultTitle: 'Avengers Assemble',
        orderHint: '1er = Leader d’équipe + 3 à 5 coéquipiers (4 à 6 cartes)',
        minCards: 4,
        maxCards: 6,
        slotLabels: [
            '★ LEADER',
            'MEMBRE 2',
            'MEMBRE 3',
            'MEMBRE 4',
            'MEMBRE 5',
            'MEMBRE 6',
        ],
    },
    {
        id: 'duel',
        label: 'Duel VS',
        shortLabel: 'Duel VS',
        badgeLabel: 'FACE-À-FACE • VS',
        description: 'Un choc épique 1 contre 1 avec comparateur de puissance OVR',
        defaultTitle: 'Choc des Titans',
        orderHint: 'Challenger 1 (Gauche) VS Challenger 2 (Droite)',
        minCards: 2,
        maxCards: 2,
        slotLabels: ['CHALLENGER 1', 'CHALLENGER 2'],
    },
    {
        id: 'grille',
        label: 'Mur Collector',
        shortLabel: 'Grille',
        badgeLabel: 'MUR COLLECTOR',
        description: 'Galerie vitrée illuminée de 4 à 8 cartes favorites',
        defaultTitle: 'Mon Mur Collector',
        orderHint: 'Sélection libre de 4 à 8 cartes favorites',
        minCards: 4,
        maxCards: 8,
        slotLabels: ['#1', '#2', '#3', '#4', '#5', '#6', '#7', '#8'],
    },
    {
        id: 'trilogie',
        label: 'Trilogie Comics',
        shortLabel: 'Trilogie',
        badgeLabel: 'TRILOGIE • ÉDITION COLLECTOR',
        description: '3 cartes présentées en triptyque numéroté façon couvertures Variant',
        defaultTitle: 'Ma Trilogie Marvel',
        orderHint: 'Tome #1 (Gauche), Tome #2 (Centre), Tome #3 (Droite)',
        minCards: 3,
        maxCards: 3,
        slotLabels: ['TOME #1', 'TOME #2', 'TOME #3'],
    },
    {
        id: 'pyramide',
        label: 'Pyramide Suprême',
        shortLabel: 'Pyramide',
        badgeLabel: 'PYRAMIDE SUPRÊME',
        description: '6 cartes hiérarchisées sur 3 niveaux (1 Sommet, 2 Lieutenants, 3 Gardiens)',
        defaultTitle: 'Panthéon Suprême',
        orderHint: '1er = Sommet • 2e-3e = Lieutenants • 4e-6e = Base (6 cartes)',
        minCards: 6,
        maxCards: 6,
        slotLabels: [
            '★ SOMMET',
            'LIEUTENANT 1',
            'LIEUTENANT 2',
            'GARDIEN 1',
            'GARDIEN 2',
            'GARDIEN 3',
        ],
    },
    {
        id: 'alliance',
        label: 'Duo Dynamique',
        shortLabel: 'Alliance',
        badgeLabel: 'DUO DYNAMIQUE',
        description: '2 alliés inséparables en tandem avec score de puissance combinée',
        defaultTitle: 'Duo de Légende',
        orderHint: 'Choisis 2 cartes alliées (Partenaire 1 & Partenaire 2)',
        minCards: 2,
        maxCards: 2,
        slotLabels: ['PARTENAIRE 1', 'PARTENAIRE 2'],
    },
    {
        id: 'panoramique',
        label: 'Galerie Prestige',
        shortLabel: 'Prestige',
        badgeLabel: 'GALERIE PRESTIGE',
        description: '1 carte centrale mise en majesté, encadrée par 4 cartes d’honneur',
        defaultTitle: 'Galerie Prestige',
        orderHint: '1re = Pièce centrale + 4 cartes d’encadrement (5 cartes)',
        minCards: 5,
        maxCards: 5,
        slotLabels: ['★ CENTRE', 'GARDE 1', 'GARDE 2', 'GARDE 3', 'GARDE 4'],
    },
];

export const SHOWCASE_LAYOUT_BY_ID: Readonly<
    Record<ShowcaseLayoutId, ShowcaseLayoutDefinition>
> = SHOWCASE_LAYOUTS.reduce(
    (acc, item) => {
        acc[item.id] = item;
        return acc;
    },
    {} as Record<ShowcaseLayoutId, ShowcaseLayoutDefinition>
);

export interface ShowcaseThemeDefinition {
    id: ShowcaseThemeId;
    label: string;
    swatchClass: string;
    topBarClass: string;
    borderClass: string;
    badgeClass: string;
    glowStyle: string;
    accentHex: string;
}

export const SHOWCASE_THEMES: ShowcaseThemeDefinition[] = [
    {
        id: 'marvel',
        label: 'Comics #1',
        swatchClass: 'bg-gradient-to-br from-[#ec1d24] to-[#facc15]',
        topBarClass: 'from-[#b91c1c] via-[#ec1d24] to-[#facc15]',
        borderClass: 'border-[#ec1d24]/45',
        badgeClass:
            'border-black bg-[#ec1d24] text-white shadow-[2px_2px_0_#000]',
        glowStyle:
            'radial-gradient(ellipse at 50% 0%, rgba(236, 29, 36, 0.28), transparent 68%)',
        accentHex: '#ec1d24',
    },
    {
        id: 'asgard',
        label: 'Trône d’Asgard',
        swatchClass: 'bg-gradient-to-br from-[#d97706] to-[#fde047]',
        topBarClass: 'from-[#b45309] via-[#fbbf24] to-[#fef08a]',
        borderClass: 'border-amber-400/45',
        badgeClass:
            'border-black bg-amber-300 text-zinc-950 shadow-[2px_2px_0_#000]',
        glowStyle:
            'radial-gradient(ellipse at 50% 0%, rgba(251, 191, 36, 0.28), transparent 68%)',
        accentHex: '#fbbf24',
    },
    {
        id: 'stark',
        label: 'Tour Stark',
        swatchClass: 'bg-gradient-to-br from-[#0284c7] to-[#38bdf8]',
        topBarClass: 'from-[#0369a1] via-[#38bdf8] to-[#bae6fd]',
        borderClass: 'border-sky-400/40',
        badgeClass:
            'border-black bg-sky-400 text-zinc-950 shadow-[2px_2px_0_#000]',
        glowStyle:
            'radial-gradient(ellipse at 50% 0%, rgba(56, 189, 248, 0.26), transparent 68%)',
        accentHex: '#38bdf8',
    },
    {
        id: 'wakanda',
        label: 'Wakanda',
        swatchClass: 'bg-gradient-to-br from-[#7c3aed] to-[#c084fc]',
        topBarClass: 'from-[#5b21b6] via-[#a855f7] to-[#e9d5ff]',
        borderClass: 'border-purple-400/40',
        badgeClass:
            'border-black bg-purple-400 text-zinc-950 shadow-[2px_2px_0_#000]',
        glowStyle:
            'radial-gradient(ellipse at 50% 0%, rgba(168, 85, 247, 0.28), transparent 68%)',
        accentHex: '#c084fc',
    },
    {
        id: 'cosmic',
        label: 'Galaxie Cosmique',
        swatchClass: 'bg-gradient-to-br from-[#ec4899] to-[#6366f1]',
        topBarClass: 'from-[#db2777] via-[#8b5cf6] to-[#38bdf8]',
        borderClass: 'border-fuchsia-400/40',
        badgeClass:
            'border-black bg-[#facc15] text-zinc-950 shadow-[2px_2px_0_#000]',
        glowStyle:
            'radial-gradient(ellipse at 50% 0%, rgba(217, 70, 239, 0.26), transparent 68%)',
        accentHex: '#e879f9',
    },
    {
        id: 'spider',
        label: 'Spider-Verse',
        swatchClass: 'bg-gradient-to-br from-[#dc2626] to-[#2563eb]',
        topBarClass: 'from-[#dc2626] via-[#ef4444] to-[#3b82f6]',
        borderClass: 'border-blue-400/45',
        badgeClass:
            'border-black bg-red-600 text-white shadow-[2px_2px_0_#000]',
        glowStyle:
            'radial-gradient(ellipse at 50% 0%, rgba(239, 68, 68, 0.24), rgba(37, 99, 235, 0.14) 55%, transparent 72%)',
        accentHex: '#3b82f6',
    },
    {
        id: 'xmen',
        label: 'Institut Xavier',
        swatchClass: 'bg-gradient-to-br from-[#eab308] to-[#1d4ed8]',
        topBarClass: 'from-[#1d4ed8] via-[#facc15] to-[#2563eb]',
        borderClass: 'border-yellow-400/45',
        badgeClass:
            'border-black bg-[#facc15] text-zinc-950 shadow-[2px_2px_0_#000]',
        glowStyle:
            'radial-gradient(ellipse at 50% 0%, rgba(250, 204, 21, 0.25), rgba(29, 78, 216, 0.16) 55%, transparent 72%)',
        accentHex: '#facc15',
    },
    {
        id: 'hydra',
        label: 'Symbiote & Hydra',
        swatchClass: 'bg-gradient-to-br from-[#059669] to-[#10b981]',
        topBarClass: 'from-[#065f46] via-[#10b981] to-[#6ee7b7]',
        borderClass: 'border-emerald-400/45',
        badgeClass:
            'border-black bg-emerald-400 text-zinc-950 shadow-[2px_2px_0_#000]',
        glowStyle:
            'radial-gradient(ellipse at 50% 0%, rgba(16, 185, 129, 0.26), transparent 68%)',
        accentHex: '#10b981',
    },
];

export const SHOWCASE_THEME_BY_ID: Readonly<
    Record<ShowcaseThemeId, ShowcaseThemeDefinition>
> = SHOWCASE_THEMES.reduce(
    (acc, item) => {
        acc[item.id] = item;
        return acc;
    },
    {} as Record<ShowcaseThemeId, ShowcaseThemeDefinition>
);

export interface ShowcaseFrameStyleDef {
    id: ShowcaseFrameStyle;
    label: string;
    description: string;
    containerClass: string;
}

export const SHOWCASE_FRAME_STYLES: ShowcaseFrameStyleDef[] = [
    {
        id: 'comics',
        label: 'Comics Classique',
        description: 'Bordure encrée épaisse et ombre portée',
        containerClass: 'border-2 border-black shadow-[6px_6px_0_#000000]',
    },
    {
        id: 'neon',
        label: 'Néon Lumineux',
        description: 'Contour lumineux futuriste autour de la vitrine',
        containerClass:
            'border border-white/25 shadow-[0_0_32px_-6px_rgba(56,189,248,0.45)]',
    },
    {
        id: 'gold',
        label: 'Prestige Or',
        description: 'Finition dorée collector haut de gamme',
        containerClass:
            'border-2 border-amber-400/75 shadow-[0_12px_36px_-10px_rgba(250,204,21,0.4)]',
    },
    {
        id: 'minimal',
        label: 'Galerie Épurée',
        description: 'Cadre discret mettant 100 % l’accent sur les cartes',
        containerClass: 'border border-white/10 shadow-xl',
    },
];

export const SHOWCASE_FRAME_BY_ID: Readonly<
    Record<ShowcaseFrameStyle, ShowcaseFrameStyleDef>
> = SHOWCASE_FRAME_STYLES.reduce(
    (acc, item) => {
        acc[item.id] = item;
        return acc;
    },
    {} as Record<ShowcaseFrameStyle, ShowcaseFrameStyleDef>
);

export function isValidShowcaseLayout(value: unknown): value is ShowcaseLayoutId {
    return (
        typeof value === 'string' &&
        Object.prototype.hasOwnProperty.call(SHOWCASE_LAYOUT_BY_ID, value)
    );
}

export function isValidShowcaseTheme(value: unknown): value is ShowcaseThemeId {
    return (
        typeof value === 'string' &&
        Object.prototype.hasOwnProperty.call(SHOWCASE_THEME_BY_ID, value)
    );
}

export function isValidShowcaseFrameStyle(
    value: unknown
): value is ShowcaseFrameStyle {
    return (
        typeof value === 'string' &&
        Object.prototype.hasOwnProperty.call(SHOWCASE_FRAME_BY_ID, value)
    );
}

export function sanitizeShowcaseText(raw: unknown, maxLen: number): string {
    if (typeof raw !== 'string') return '';
    return raw
        .replace(/[\r\n\t]+/g, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim()
        .slice(0, maxLen);
}

export function validateShowcaseInput(input: {
    title: unknown;
    subtitle?: unknown;
    layout: unknown;
    theme: unknown;
    frameStyle?: unknown;
    showStats?: unknown;
    isPublic?: unknown;
    cardIds: unknown;
}):
    | {
          valid: true;
          title: string;
          subtitle: string;
          layout: ShowcaseLayoutId;
          theme: ShowcaseThemeId;
          frameStyle: ShowcaseFrameStyle;
          showStats: boolean;
          isPublic: boolean;
          cardIds: number[];
      }
    | { valid: false; error: string } {
    if (!isValidShowcaseLayout(input.layout)) {
        return { valid: false, error: 'Format de vitrine invalide.' };
    }
    const theme: ShowcaseThemeId = isValidShowcaseTheme(input.theme)
        ? input.theme
        : 'marvel';
    const frameStyle: ShowcaseFrameStyle = isValidShowcaseFrameStyle(
        input.frameStyle
    )
        ? input.frameStyle
        : 'comics';
    const showStats =
        typeof input.showStats === 'boolean' ? input.showStats : true;
    const isPublic =
        typeof input.isPublic === 'boolean' ? input.isPublic : true;

    const layoutDef = SHOWCASE_LAYOUT_BY_ID[input.layout];
    const title = sanitizeShowcaseText(input.title, MAX_SHOWCASE_TITLE_LENGTH);
    if (!title) {
        return {
            valid: false,
            error: 'Donne un titre à ta vitrine avant de l’enregistrer.',
        };
    }

    const subtitle = sanitizeShowcaseText(
        input.subtitle,
        MAX_SHOWCASE_SUBTITLE_LENGTH
    );

    if (!Array.isArray(input.cardIds)) {
        return { valid: false, error: 'Sélection de cartes invalide.' };
    }

    const uniqueIds: number[] = [];
    const seen = new Set<number>();
    for (const rawId of input.cardIds) {
        const num = Number(rawId);
        if (!Number.isInteger(num) || num <= 0) {
            return { valid: false, error: 'Identifiant de carte invalide.' };
        }
        if (seen.has(num)) {
            return {
                valid: false,
                error: 'Chaque carte ne peut apparaître qu’une seule fois dans une même vitrine.',
            };
        }
        seen.add(num);
        uniqueIds.push(num);
    }

    if (
        uniqueIds.length < layoutDef.minCards ||
        uniqueIds.length > layoutDef.maxCards
    ) {
        const rangeLabel =
            layoutDef.minCards === layoutDef.maxCards
                ? `exactement ${layoutDef.minCards}`
                : `entre ${layoutDef.minCards} et ${layoutDef.maxCards}`;
        return {
            valid: false,
            error: `Le format « ${layoutDef.label} » nécessite ${rangeLabel} carte(s).`,
        };
    }

    return {
        valid: true,
        title,
        subtitle,
        layout: input.layout,
        theme,
        frameStyle,
        showStats,
        isPublic,
        cardIds: uniqueIds,
    };
}

// ============================================================================
// Mode Aperçu Hors-Ligne (utilisé uniquement lorsque Supabase n'est pas configuré)
// ============================================================================

const DEMO_SHOWCASES_KEY = 'marvel_tcg_demo_showcases_v1';

let memoryDemoShowcases: PlayerShowcase[] | null = null;

export function createInitialDemoShowcases(): PlayerShowcase[] {
    const now = new Date().toISOString();
    return [
        {
            id: 'demo-showcase-podium-1',
            userId: 'demo-agent-self',
            title: 'Mon Podium Top 3',
            subtitle: 'Mes plus grosses prises Mythiques & Légendaires',
            layout: 'podium',
            theme: 'asgard',
            cardIds: [335, 265, 185], // Thor, Phoenix, Iron Man
            orderIndex: 0,
            createdAt: now,
            updatedAt: now,
        },
        {
            id: 'demo-showcase-equipe-2',
            userId: 'demo-agent-self',
            title: 'Avengers Assemble',
            subtitle: 'Escouade héroïque Marvel Comics #1',
            layout: 'equipe',
            theme: 'marvel',
            cardIds: [78, 185, 335, 316, 50], // Captain America, Iron Man, Thor, Spider-Man, Black Widow
            orderIndex: 1,
            createdAt: now,
            updatedAt: now,
        },
    ];
}

export function loadDemoShowcases(): PlayerShowcase[] {
    if (typeof window === 'undefined') {
        return createInitialDemoShowcases();
    }
    if (!canUseOptionalLocalStorage()) {
        if (!memoryDemoShowcases) {
            memoryDemoShowcases = createInitialDemoShowcases();
        }
        return memoryDemoShowcases;
    }
    try {
        const raw = window.localStorage.getItem(DEMO_SHOWCASES_KEY);
        if (!raw) {
            const initial =
                memoryDemoShowcases ?? createInitialDemoShowcases();
            window.localStorage.setItem(
                DEMO_SHOWCASES_KEY,
                JSON.stringify(initial)
            );
            memoryDemoShowcases = initial;
            return initial;
        }
        const parsed = JSON.parse(raw) as PlayerShowcase[];
        return Array.isArray(parsed) ? parsed : createInitialDemoShowcases();
    } catch {
        return memoryDemoShowcases ?? createInitialDemoShowcases();
    }
}

export function saveDemoShowcases(next: PlayerShowcase[]): void {
    memoryDemoShowcases = next;
    if (typeof window === 'undefined') return;
    try {
        if (canUseOptionalLocalStorage()) {
            window.localStorage.setItem(
                DEMO_SHOWCASES_KEY,
                JSON.stringify(next)
            );
        }
    } catch {
        // Ignore quota errors
    }
}

export function getDemoShowcasesForPlayer(playerId: string): PlayerShowcase[] {
    const now = '2026-12-10T18:00:00.000Z';
    if (playerId === 'demo-agent-self') {
        return loadDemoShowcases();
    }
    if (playerId === 'demo-stark-archives') {
        return [
            {
                id: 'demo-stark-podium',
                userId: playerId,
                title: 'Panthéon Cosmique',
                subtitle: 'Les entités ultimes du Multivers',
                layout: 'podium',
                theme: 'asgard',
                cardIds: [260, 36, 333], // One-Above-All, Beyonder, Thanos
                orderIndex: 0,
                createdAt: now,
                updatedAt: now,
            },
            {
                id: 'demo-stark-duel',
                userId: playerId,
                title: 'Titan vs Dévoreur',
                subtitle: 'Qui règne sur le cosmos ?',
                layout: 'duel',
                theme: 'marvel',
                cardIds: [333, 143], // Thanos vs Galactus
                orderIndex: 1,
                createdAt: now,
                updatedAt: now,
            },
        ];
    }
    if (playerId === 'demo-latveria-doom') {
        return [
            {
                id: 'demo-doom-vedette',
                userId: playerId,
                title: 'Gloire à Fatalis',
                subtitle: 'Empereur Suprême de Battleworld',
                layout: 'vedette',
                theme: 'cosmic',
                cardIds: [388], // God Doom
                orderIndex: 0,
                createdAt: now,
                updatedAt: now,
            },
        ];
    }
    return [];
}
