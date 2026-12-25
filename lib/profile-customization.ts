import { canUseOptionalLocalStorage } from '@/lib/rgpd';
import {
    ProfileBannerThemeId,
    ProfileCustomization,
} from '@/types/tcg';

export const MAX_PROFILE_BIO_LENGTH = 180;

export interface ProfileBannerThemeDef {
    id: ProfileBannerThemeId;
    label: string;
    swatchClass: string;
    topBarClass: string;
    gradientClass: string;
    borderClass: string;
    accentHex: string;
}

export const PROFILE_BANNER_THEMES: ProfileBannerThemeDef[] = [
    {
        id: 'marvel',
        label: 'Marvel Comics',
        swatchClass: 'bg-gradient-to-br from-[#ec1d24] to-[#facc15]',
        topBarClass: 'from-[#b91c1c] via-[#ec1d24] to-[#facc15]',
        gradientClass:
            'bg-[radial-gradient(ellipse_at_top_left,rgba(236,29,36,0.28),transparent_65%)]',
        borderClass: 'border-[#ec1d24]/45',
        accentHex: '#ec1d24',
    },
    {
        id: 'asgard',
        label: 'Or d’Asgard',
        swatchClass: 'bg-gradient-to-br from-[#d97706] to-[#fde047]',
        topBarClass: 'from-[#b45309] via-[#fbbf24] to-[#fef08a]',
        gradientClass:
            'bg-[radial-gradient(ellipse_at_top_left,rgba(251,191,36,0.28),transparent_65%)]',
        borderClass: 'border-amber-400/45',
        accentHex: '#fbbf24',
    },
    {
        id: 'stark',
        label: 'Tour Stark',
        swatchClass: 'bg-gradient-to-br from-[#0284c7] to-[#38bdf8]',
        topBarClass: 'from-[#0369a1] via-[#38bdf8] to-[#bae6fd]',
        gradientClass:
            'bg-[radial-gradient(ellipse_at_top_left,rgba(56,189,248,0.26),transparent_65%)]',
        borderClass: 'border-sky-400/45',
        accentHex: '#38bdf8',
    },
    {
        id: 'wakanda',
        label: 'Vibranium',
        swatchClass: 'bg-gradient-to-br from-[#7c3aed] to-[#c084fc]',
        topBarClass: 'from-[#5b21b6] via-[#a855f7] to-[#e9d5ff]',
        gradientClass:
            'bg-[radial-gradient(ellipse_at_top_left,rgba(168,85,247,0.28),transparent_65%)]',
        borderClass: 'border-purple-400/45',
        accentHex: '#c084fc',
    },
    {
        id: 'cosmic',
        label: 'Multivers',
        swatchClass: 'bg-gradient-to-br from-[#ec4899] to-[#6366f1]',
        topBarClass: 'from-[#db2777] via-[#8b5cf6] to-[#38bdf8]',
        gradientClass:
            'bg-[radial-gradient(ellipse_at_top_left,rgba(217,70,239,0.26),transparent_65%)]',
        borderClass: 'border-fuchsia-400/45',
        accentHex: '#e879f9',
    },
    {
        id: 'spider',
        label: 'Spider-Verse',
        swatchClass: 'bg-gradient-to-br from-[#dc2626] to-[#2563eb]',
        topBarClass: 'from-[#dc2626] via-[#ef4444] to-[#3b82f6]',
        gradientClass:
            'bg-[radial-gradient(ellipse_at_top_left,rgba(239,68,68,0.24),rgba(37,99,235,0.14)_55%,transparent_75%)]',
        borderClass: 'border-blue-400/45',
        accentHex: '#3b82f6',
    },
    {
        id: 'xmen',
        label: 'Institut Xavier',
        swatchClass: 'bg-gradient-to-br from-[#eab308] to-[#1d4ed8]',
        topBarClass: 'from-[#1d4ed8] via-[#facc15] to-[#2563eb]',
        gradientClass:
            'bg-[radial-gradient(ellipse_at_top_left,rgba(250,204,21,0.24),rgba(29,78,216,0.18)_55%,transparent_75%)]',
        borderClass: 'border-yellow-400/45',
        accentHex: '#facc15',
    },
    {
        id: 'hydra',
        label: 'Symbiote & Hydra',
        swatchClass: 'bg-gradient-to-br from-[#059669] to-[#10b981]',
        topBarClass: 'from-[#065f46] via-[#10b981] to-[#6ee7b7]',
        gradientClass:
            'bg-[radial-gradient(ellipse_at_top_left,rgba(16,185,129,0.26),transparent_65%)]',
        borderClass: 'border-emerald-400/45',
        accentHex: '#10b981',
    },
];

export const PROFILE_BANNER_BY_ID: Readonly<
    Record<ProfileBannerThemeId, ProfileBannerThemeDef>
> = PROFILE_BANNER_THEMES.reduce(
    (acc, item) => {
        acc[item.id] = item;
        return acc;
    },
    {} as Record<ProfileBannerThemeId, ProfileBannerThemeDef>
);

export const AGENT_TITLE_PRESETS: readonly string[] = [
    'Chasseur de Mythiques',
    'Échangeur Actif',
    'Stratège d’Arène',
    'Archiviste S.H.I.E.L.D.',
    'Collectionneur Cosmique',
    'Gardien du Multivers',
    'Fan des Avengers',
    'Équipe X-Men',
    'Vilain Assumé',
];

export const DEFAULT_PROFILE_CUSTOMIZATION: ProfileCustomization = {
    avatarCardId: null,
    bio: '',
    bannerTheme: 'marvel',
    agentTitle: null,
};

export function isValidProfileBannerTheme(
    value: unknown
): value is ProfileBannerThemeId {
    return (
        typeof value === 'string' &&
        Object.prototype.hasOwnProperty.call(PROFILE_BANNER_BY_ID, value)
    );
}

export function sanitizeProfileBio(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    return raw
        .replace(/[\r\t]+/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
        .slice(0, MAX_PROFILE_BIO_LENGTH);
}

export function sanitizeAgentTitle(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    return AGENT_TITLE_PRESETS.includes(trimmed) ? trimmed : null;
}

export function extractProfileCustomizationFromMetadata(
    meta: Record<string, unknown> | null | undefined
): ProfileCustomization {
    if (!meta || typeof meta !== 'object') {
        return { ...DEFAULT_PROFILE_CUSTOMIZATION };
    }
    const rawAvatar = meta.profile_avatar_card_id;
    const parsedAvatar =
        typeof rawAvatar === 'number' &&
        Number.isInteger(rawAvatar) &&
        rawAvatar > 0
            ? rawAvatar
            : null;

    return {
        avatarCardId: parsedAvatar,
        bio: sanitizeProfileBio(meta.profile_bio),
        bannerTheme: isValidProfileBannerTheme(meta.profile_banner_theme)
            ? meta.profile_banner_theme
            : 'marvel',
        agentTitle: sanitizeAgentTitle(meta.profile_agent_title),
    };
}

const DEMO_PROFILE_CUSTOM_STORAGE_KEY = 'marvel_tcg_demo_profile_custom_v1';

export function loadDemoProfileCustomization(): ProfileCustomization {
    if (typeof window === 'undefined' || !canUseOptionalLocalStorage()) {
        return {
            avatarCardId: 265,
            bio: 'Collectionneur Marvel passionné, toujours partant pour échanger mes doublons !',
            bannerTheme: 'marvel',
            agentTitle: 'Chasseur de Mythiques',
        };
    }
    try {
        const raw = window.localStorage.getItem(DEMO_PROFILE_CUSTOM_STORAGE_KEY);
        if (!raw) {
            return {
                avatarCardId: 265,
                bio: 'Collectionneur Marvel passionné, toujours partant pour échanger mes doublons !',
                bannerTheme: 'marvel',
                agentTitle: 'Chasseur de Mythiques',
            };
        }
        const parsed = JSON.parse(raw) as Partial<ProfileCustomization>;
        return {
            avatarCardId:
                typeof parsed.avatarCardId === 'number' &&
                Number.isInteger(parsed.avatarCardId) &&
                parsed.avatarCardId > 0
                    ? parsed.avatarCardId
                    : null,
            bio: sanitizeProfileBio(parsed.bio),
            bannerTheme: isValidProfileBannerTheme(parsed.bannerTheme)
                ? parsed.bannerTheme
                : 'marvel',
            agentTitle: sanitizeAgentTitle(parsed.agentTitle),
        };
    } catch {
        return { ...DEFAULT_PROFILE_CUSTOMIZATION };
    }
}

export function saveDemoProfileCustomization(
    customization: ProfileCustomization
): void {
    if (typeof window === 'undefined' || !canUseOptionalLocalStorage()) return;
    try {
        window.localStorage.setItem(
            DEMO_PROFILE_CUSTOM_STORAGE_KEY,
            JSON.stringify(customization)
        );
    } catch {
        // Ignore storage errors
    }
}
