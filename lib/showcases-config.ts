import { canUseOptionalLocalStorage } from '@/lib/rgpd';
import {
    PlayerShowcase,
    ShowcaseLayoutId,
    ShowcaseThemeId,
} from '@/types/tcg';

export const MAX_SHOWCASES_PER_USER = 6;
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
        id: 'doomsday',
        label: 'Latvérie Doomsday',
        swatchClass: 'bg-gradient-to-br from-[#22c55e] to-[#a3e635]',
        topBarClass: 'from-[#15803d] via-[#4ade80] to-[#a3e635]',
        borderClass: 'border-emerald-500/35',
        badgeClass:
            'border-black bg-[#a3e635] text-zinc-950 shadow-[2px_2px_0_#000]',
        glowStyle:
            'radial-gradient(ellipse at 50% 0%, rgba(34, 197, 94, 0.24), transparent 68%)',
        accentHex: '#4ade80',
    },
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
    cardIds: unknown;
}):
    | {
          valid: true;
          title: string;
          subtitle: string;
          layout: ShowcaseLayoutId;
          theme: ShowcaseThemeId;
          cardIds: number[];
      }
    | { valid: false; error: string } {
    if (!isValidShowcaseLayout(input.layout)) {
        return { valid: false, error: 'Format de vitrine invalide.' };
    }
    const theme: ShowcaseThemeId = isValidShowcaseTheme(input.theme)
        ? input.theme
        : 'doomsday';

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
            theme: 'doomsday',
            cardIds: [335, 265, 185], // Thor, Phoenix, Iron Man
            orderIndex: 0,
            createdAt: now,
            updatedAt: now,
        },
        {
            id: 'demo-showcase-equipe-2',
            userId: 'demo-agent-self',
            title: 'Avengers Assemble',
            subtitle: 'Escouade d’élite prête pour le 16 décembre',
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
                theme: 'doomsday',
                cardIds: [388], // God Doom
                orderIndex: 0,
                createdAt: now,
                updatedAt: now,
            },
        ];
    }
    return [];
}
