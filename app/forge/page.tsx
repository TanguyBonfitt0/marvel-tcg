'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { Navbar } from '@/components/ui/Navbar';
import { MarvelCard, computeCardOvr } from '@/components/cards/MarvelCard';
import { remapDuplicateCardId } from '@/lib/legacy-card-map';
import {
    MARVEL_CATALOG,
    normalizeCardType,
    normalizeMarvelCard,
} from '@/lib/marvel-catalog';
import {
    getCatalogBuildingsCached,
    getCatalogBuildingsMemorySnapshot,
    getCatalogCardsCached,
    getCatalogCardsMemorySnapshot,
    getShopSessionSnapshot,
    invalidateShopSessionCache,
} from '@/lib/client-cache';
import { RARITY_METADATA, RECYCLE_VALUES } from '@/services/tcg-config';
import {
    CardRarity,
    CardType,
    MarvelCard as MarvelCardType,
    PlayerProfile,
} from '@/types/tcg';
import {
    AlertCircle,
    ArrowLeftRight,
    ArrowUpDown,
    Building2,
    Check,
    Coins,
    Cpu,
    Flame,
    Lock,
    Package,
    Recycle,
    Search,
    ShieldCheck,
    Sparkles,
    Users,
    Zap,
} from 'lucide-react';

const CardDetailModal = dynamic(
    () =>
        import('@/components/cards/CardDetailModal').then(
            (m) => m.CardDetailModal
        ),
    { ssr: false }
);

type ForgeSortMode = 'credits' | 'duplicates' | 'rarity' | 'name';

const FORGE_RARITY_ORDER: CardRarity[] = [
    'common',
    'rare',
    'epic',
    'legendary',
    'mythic',
];

const FORGE_PRESETS: Array<{
    id: string;
    label: string;
    rarities: CardRarity[];
}> = [
    {
        id: 'all',
        label: 'Toutes',
        rarities: ['common', 'rare', 'epic', 'legendary', 'mythic'],
    },
    {
        id: 'only-common',
        label: 'Communes',
        rarities: ['common'],
    },
    {
        id: 'common-rare',
        label: 'Communes & Rares',
        rarities: ['common', 'rare'],
    },
    {
        id: 'except-high',
        label: 'Sauf Lég. & Myth.',
        rarities: ['common', 'rare', 'epic'],
    },
    {
        id: 'except-legendary',
        label: 'Sauf Légendaires',
        rarities: ['common', 'rare', 'epic', 'mythic'],
    },
    {
        id: 'none',
        label: 'Aucune',
        rarities: [],
    },
];

const DEMO_OWNED_CHARACTERS: Array<[number, number]> = [
    [5, 4],
    [6, 3],
    [1, 3],
    [198, 3],
    [185, 2],
    [335, 2],
    [265, 1],
    [362, 1],
    [372, 1],
    [316, 1],
];

/**
 * Réacteur Arc MK-85 SVG animé pour le Laboratoire Stark.
 */
function StarkArcReactor({
    active,
    charging,
    forgedCredits,
    forgedCount,
}: {
    active: boolean;
    charging: boolean;
    forgedCredits: number;
    forgedCount: number;
}) {
    return (
        <div className="relative flex flex-col items-center justify-center shrink-0">
            <div className="relative h-44 w-44 sm:h-52 sm:w-52 flex items-center justify-center">
                {/* Halo énergétique cyan */}
                <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 rounded-full blur-2xl transition-opacity duration-500 ${
                        charging
                            ? 'bg-amber-400/35 opacity-100'
                            : active
                              ? 'bg-sky-400/28 opacity-100'
                              : 'bg-sky-500/12 opacity-60'
                    }`}
                />

                {/* Anneau HUD extérieur rotatif */}
                <svg
                    viewBox="0 0 220 220"
                    className="absolute inset-0 h-full w-full animate-stark-spin"
                    aria-hidden="true"
                >
                    <circle
                        cx="110"
                        cy="110"
                        r="102"
                        fill="none"
                        stroke="rgba(56, 189, 248, 0.32)"
                        strokeWidth="2"
                        strokeDasharray="16 10 4 10"
                    />
                    <circle
                        cx="110"
                        cy="110"
                        r="88"
                        fill="none"
                        stroke="rgba(250, 204, 21, 0.25)"
                        strokeWidth="1.5"
                        strokeDasharray="6 14"
                    />
                </svg>

                {/* Anneau bobines cuivre/cyan contre-rotatif */}
                <svg
                    viewBox="0 0 220 220"
                    className="absolute inset-0 h-full w-full animate-stark-spin-reverse"
                    aria-hidden="true"
                >
                    <circle
                        cx="110"
                        cy="110"
                        r="74"
                        fill="none"
                        stroke={
                            charging
                                ? 'rgba(250, 204, 21, 0.85)'
                                : active
                                  ? 'rgba(56, 189, 248, 0.8)'
                                  : 'rgba(56, 189, 248, 0.35)'
                        }
                        strokeWidth="6"
                        strokeDasharray="12 11.2"
                    />
                </svg>

                {/* Cœur Palladium central */}
                <div
                    className={`relative z-10 flex h-28 w-28 sm:h-32 sm:w-32 flex-col items-center justify-center rounded-full border-2 border-black shadow-[inset_0_0_24px_rgba(56,189,248,0.55),0_0_28px_rgba(56,189,248,0.35)] transition-all duration-300 ${
                        charging
                            ? 'bg-gradient-to-br from-amber-300 via-sky-300 to-sky-700 scale-105'
                            : active
                              ? 'bg-gradient-to-br from-sky-200 via-sky-500 to-[#0a1a35]'
                              : 'bg-gradient-to-br from-slate-700 via-[#0d1c34] to-[#050a14]'
                    }`}
                >
                    <div className="flex h-[84%] w-[84%] flex-col items-center justify-center rounded-full border border-sky-200/50 bg-[#040b18]/85 px-2 text-center">
                        <span className="font-mono text-[9px] font-black uppercase tracking-[0.2em] text-sky-300">
                            {charging ? 'FUSION' : 'RENDEMENT'}
                        </span>
                        <span className="mt-0.5 font-comic-display text-2xl sm:text-3xl font-black leading-none text-white">
                            +{forgedCredits.toLocaleString('fr-FR')}
                        </span>
                        <span className="mt-0.5 font-mono text-[10px] font-bold text-[#facc15]">
                            CR • {forgedCount} DOUBL.
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default function StarkForgePage() {
    const router = useRouter();
    const supabaseReady = isSupabaseConfigured();

    const [profile, setProfile] = useState<PlayerProfile | null>(() =>
        supabaseReady ? (getShopSessionSnapshot()?.profile ?? null) : null
    );
    const [demoCredits, setDemoCredits] = useState<number>(1250);
    const [characterCards, setCharacterCards] = useState<MarvelCardType[]>(() =>
        supabaseReady
            ? (getCatalogCardsMemorySnapshot() ?? [])
            : MARVEL_CATALOG
    );
    const [buildingCards, setBuildingCards] = useState<MarvelCardType[]>(() =>
        supabaseReady ? (getCatalogBuildingsMemorySnapshot() ?? []) : []
    );
    const [ownedCharactersMap, setOwnedCharactersMap] = useState<
        Map<number, number>
    >(() =>
        supabaseReady ? new Map() : new Map<number, number>(DEMO_OWNED_CHARACTERS)
    );
    const [ownedBuildingsMap, setOwnedBuildingsMap] = useState<
        Map<number, number>
    >(() => new Map());
    const [loading, setLoading] = useState<boolean>(supabaseReady);
    const [recycling, setRecycling] = useState<boolean>(false);

    const [activeCatalog, setActiveCatalog] = useState<CardType>('character');
    const [selectedForgeRarities, setSelectedForgeRarities] = useState<
        CardRarity[]
    >(() => ['common', 'rare', 'epic']);

    const [searchQuery, setSearchQuery] = useState('');
    const [rarityFilter, setRarityFilter] = useState<'all' | CardRarity>('all');
    const [sortMode, setSortMode] = useState<ForgeSortMode>('credits');
    const [inspectedCard, setInspectedCard] = useState<MarvelCardType | null>(
        null
    );
    const [feedback, setFeedback] = useState<{
        type: 'success' | 'error';
        text: string;
    } | null>(null);

    const previewOffline = !supabaseReady;

    const fetchForgeInventory = useCallback(async () => {
        const supabase = createClient();
        try {
            const {
                data: { user },
            } = await supabase.auth.getUser();

            if (!user) {
                router.push('/login');
                return;
            }

            const [
                cachedCards,
                cachedBuildings,
                { data: prof },
                { data: initialInv },
                buildingsInvRes,
            ] = await Promise.all([
                getCatalogCardsCached(),
                getCatalogBuildingsCached(),
                supabase
                    .from('profiles')
                    .select('*')
                    .eq('id', user.id)
                    .single(),
                supabase
                    .from('user_cards')
                    .select('card_id, quantity')
                    .eq('user_id', user.id)
                    .gt('quantity', 0)
                    .range(0, 4999),
                supabase
                    .from('user_buildings')
                    .select('building_id, quantity')
                    .eq('user_id', user.id)
                    .gt('quantity', 0)
                    .range(0, 4999),
            ]);

            if (prof) setProfile(prof as PlayerProfile);

            let liveCards: MarvelCardType[] = cachedCards ?? [];
            if (liveCards.length === 0) {
                const { data: cardsData } = await supabase
                    .from('cards')
                    .select('*')
                    .order('id', { ascending: true })
                    .range(0, 4999);
                if (cardsData && cardsData.length > 0) {
                    liveCards = (cardsData as MarvelCardType[]).map((c) =>
                        normalizeMarvelCard(c, 'character')
                    );
                }
            }

            const liveBuildings: MarvelCardType[] = cachedBuildings ?? [];
            setCharacterCards(liveCards);
            setBuildingCards(liveBuildings);

            const validCharIds = new Set(liveCards.map((c) => c.id));
            const charMap = new Map<number, number>();
            for (const row of initialInv || []) {
                if (row.quantity <= 0) continue;
                const resolvedId = remapDuplicateCardId(
                    row.card_id,
                    validCharIds
                );
                if (validCharIds.has(resolvedId)) {
                    charMap.set(
                        resolvedId,
                        (charMap.get(resolvedId) || 0) + row.quantity
                    );
                }
            }
            setOwnedCharactersMap(charMap);

            const validBuildingIds = new Set(liveBuildings.map((b) => b.id));
            const bldMap = new Map<number, number>();
            if (!buildingsInvRes.error && Array.isArray(buildingsInvRes.data)) {
                for (const row of buildingsInvRes.data as Array<{
                    building_id: number;
                    quantity: number;
                }>) {
                    if (row.quantity <= 0) continue;
                    const bid = Number(row.building_id);
                    if (validBuildingIds.has(bid)) {
                        bldMap.set(bid, (bldMap.get(bid) || 0) + row.quantity);
                    }
                }
            }
            setOwnedBuildingsMap(bldMap);
        } finally {
            setLoading(false);
        }
    }, [router]);

    useEffect(() => {
        if (!supabaseReady) return;
        void fetchForgeInventory();
    }, [supabaseReady, fetchForgeInventory]);

    const activeCatalogCards =
        activeCatalog === 'building' ? buildingCards : characterCards;
    const activeOwnedMap =
        activeCatalog === 'building' ? ownedBuildingsMap : ownedCharactersMap;

    const charDuplicateCount = useMemo(() => {
        let n = 0;
        for (const qty of ownedCharactersMap.values()) {
            if (qty > 1) n += qty - 1;
        }
        return n;
    }, [ownedCharactersMap]);

    const buildingDuplicateCount = useMemo(() => {
        let n = 0;
        for (const qty of ownedBuildingsMap.values()) {
            if (qty > 1) n += qty - 1;
        }
        return n;
    }, [ownedBuildingsMap]);

    const totalDuplicateCount = charDuplicateCount + buildingDuplicateCount;
    const duplicateCount =
        activeCatalog === 'building'
            ? buildingDuplicateCount
            : charDuplicateCount;

    const duplicateStatsByRarity = useMemo(() => {
        const counts: Record<
            CardRarity,
            { duplicateCopies: number; cardsWithDupes: number; credits: number }
        > = {
            common: { duplicateCopies: 0, cardsWithDupes: 0, credits: 0 },
            rare: { duplicateCopies: 0, cardsWithDupes: 0, credits: 0 },
            epic: { duplicateCopies: 0, cardsWithDupes: 0, credits: 0 },
            legendary: { duplicateCopies: 0, cardsWithDupes: 0, credits: 0 },
            mythic: { duplicateCopies: 0, cardsWithDupes: 0, credits: 0 },
        };

        for (const card of activeCatalogCards) {
            const qty = activeOwnedMap.get(card.id) || 0;
            if (qty > 1) {
                const extra = qty - 1;
                const bucket = counts[card.rarity];
                bucket.duplicateCopies += extra;
                bucket.cardsWithDupes += 1;
                bucket.credits += extra * RECYCLE_VALUES[card.rarity];
            }
        }

        return FORGE_RARITY_ORDER.map((rarity) => ({
            rarity,
            ...counts[rarity],
            unitValue: RECYCLE_VALUES[rarity],
        }));
    }, [activeCatalogCards, activeOwnedMap]);

    const selectedForgeSet = useMemo(
        () => new Set<CardRarity>(selectedForgeRarities),
        [selectedForgeRarities]
    );

    const forgeSelectionSummary = useMemo(() => {
        let forgedDuplicates = 0;
        let forgedCredits = 0;
        const activeRarityLabels: string[] = [];
        const keptRarityLabels: string[] = [];

        for (const entry of duplicateStatsByRarity) {
            if (selectedForgeSet.has(entry.rarity)) {
                forgedDuplicates += entry.duplicateCopies;
                forgedCredits += entry.credits;
                if (entry.duplicateCopies > 0) {
                    activeRarityLabels.push(RARITY_METADATA[entry.rarity].label);
                }
            } else if (entry.duplicateCopies > 0) {
                keptRarityLabels.push(RARITY_METADATA[entry.rarity].label);
            }
        }

        const keptDuplicates = Math.max(0, duplicateCount - forgedDuplicates);

        return {
            forgedDuplicates,
            forgedCredits,
            keptDuplicates,
            activeRarityLabels,
            keptRarityLabels,
        };
    }, [duplicateStatsByRarity, selectedForgeSet, duplicateCount]);

    const totalPotentialCredits = useMemo(
        () =>
            duplicateStatsByRarity.reduce((acc, item) => acc + item.credits, 0),
        [duplicateStatsByRarity]
    );

    function toggleForgeRarity(rarity: CardRarity) {
        setSelectedForgeRarities((prev) =>
            prev.includes(rarity)
                ? prev.filter((r) => r !== rarity)
                : FORGE_RARITY_ORDER.filter(
                      (r) => r === rarity || prev.includes(r)
                  )
        );
    }

    function matchesPreset(presetRarities: CardRarity[]): boolean {
        if (presetRarities.length !== selectedForgeRarities.length) {
            return false;
        }
        return presetRarities.every((r) => selectedForgeSet.has(r));
    }

    async function handleRecycle(
        mode: 'single' | 'by-rarities',
        cardId?: number,
        raritiesToForge?: CardRarity[],
        targetCardType: CardType = activeCatalog
    ) {
        setFeedback(null);

        const targetCards =
            targetCardType === 'building' ? buildingCards : characterCards;
        const targetOwnedMap =
            targetCardType === 'building'
                ? ownedBuildingsMap
                : ownedCharactersMap;
        const setTargetOwnedMap =
            targetCardType === 'building'
                ? setOwnedBuildingsMap
                : setOwnedCharactersMap;

        if (mode === 'by-rarities') {
            const chosen = raritiesToForge ?? selectedForgeRarities;
            if (chosen.length === 0) {
                setFeedback({
                    type: 'error',
                    text: 'Sélectionne au moins une rareté sur la console Stark.',
                });
                return;
            }
        }

        if (previewOffline) {
            if (mode === 'single' && typeof cardId === 'number') {
                const currentQty = targetOwnedMap.get(cardId) || 0;
                const cardObj = targetCards.find((c) => c.id === cardId);
                if (currentQty <= 1 || !cardObj) return;

                const gain = RECYCLE_VALUES[cardObj.rarity];
                setTargetOwnedMap((prev) => {
                    const next = new Map(prev);
                    next.set(cardId, currentQty - 1);
                    return next;
                });
                setDemoCredits((c) => c + gain);
                setFeedback({
                    type: 'success',
                    text: `Synthèse réussie : 1 doublon (${cardObj.name}) converti en +${gain} crédits S.H.I.E.L.D.`,
                });
                return;
            }

            if (mode === 'by-rarities') {
                const chosenSet = new Set<CardRarity>(
                    raritiesToForge ?? selectedForgeRarities
                );
                let forgedCount = 0;
                let earned = 0;
                const nextMap = new Map(targetOwnedMap);

                for (const card of targetCards) {
                    const qty = nextMap.get(card.id) || 0;
                    if (qty <= 1) continue;
                    if (chosenSet.has(card.rarity)) {
                        const extra = qty - 1;
                        forgedCount += extra;
                        earned += extra * RECYCLE_VALUES[card.rarity];
                        nextMap.set(card.id, 1);
                    }
                }

                if (forgedCount === 0) {
                    setFeedback({
                        type: 'error',
                        text: 'Aucun doublon disponible dans les raretés armées.',
                    });
                    return;
                }

                setTargetOwnedMap(nextMap);
                setDemoCredits((c) => c + earned);
                setFeedback({
                    type: 'success',
                    text: `Réacteur Stark : ${forgedCount} doublon(s) converti(s) en +${earned} crédits S.H.I.E.L.D. !`,
                });
            }
            return;
        }

        setRecycling(true);
        try {
            const payload =
                mode === 'single'
                    ? { mode: 'single', cardId, cardType: targetCardType }
                    : {
                          mode: 'by-rarities',
                          cardType: targetCardType,
                          rarities: raritiesToForge ?? selectedForgeRarities,
                      };

            const res = await fetch('/api/recycle', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            const data = await res.json();
            if (!res.ok) {
                setFeedback({
                    type: 'error',
                    text: data.error || 'Erreur lors de la conversion.',
                });
                return;
            }

            setProfile((prev) =>
                prev ? { ...prev, credits: data.credits } : prev
            );
            invalidateShopSessionCache();

            const activeForgedRarities =
                mode === 'by-rarities'
                    ? (raritiesToForge ?? selectedForgeRarities)
                    : null;
            setTargetOwnedMap((prev) => {
                const next = new Map(prev);
                if (mode === 'single' && cardId !== undefined) {
                    const cur = next.get(cardId) || 0;
                    if (cur > 1) next.set(cardId, cur - 1);
                } else {
                    const targetSet = activeForgedRarities
                        ? new Set(activeForgedRarities)
                        : null;
                    for (const card of targetCards) {
                        const cur = next.get(card.id) || 0;
                        if (cur <= 1) continue;
                        if (!targetSet || targetSet.has(card.rarity)) {
                            next.set(card.id, 1);
                        }
                    }
                }
                return next;
            });

            setFeedback({
                type: 'success',
                text: `Réacteur Stark : ${data.recycledCount} doublon(s) converti(s) en +${data.earnedCredits} crédits S.H.I.E.L.D. !`,
            });
            void fetchForgeInventory();
        } finally {
            setRecycling(false);
        }
    }

    const deferredSearch = React.useDeferredValue(searchQuery);

    const duplicateCardsList = useMemo(() => {
        const q = deferredSearch.trim().toLowerCase();
        const dupes = activeCatalogCards.filter((card) => {
            const qty = activeOwnedMap.get(card.id) || 0;
            if (qty <= 1) return false;
            if (rarityFilter !== 'all' && card.rarity !== rarityFilter) {
                return false;
            }
            if (q) {
                const matchName = card.name.toLowerCase().includes(q);
                const matchFull = card.full_name?.toLowerCase().includes(q);
                if (!matchName && !matchFull) return false;
            }
            return true;
        });

        return [...dupes].sort((a, b) => {
            const qtyA = (activeOwnedMap.get(a.id) || 1) - 1;
            const qtyB = (activeOwnedMap.get(b.id) || 1) - 1;
            if (sortMode === 'credits') {
                const gainDiff =
                    qtyB * RECYCLE_VALUES[b.rarity] -
                    qtyA * RECYCLE_VALUES[a.rarity];
                return gainDiff !== 0
                    ? gainDiff
                    : computeCardOvr(b) - computeCardOvr(a);
            }
            if (sortMode === 'duplicates') {
                return qtyB !== qtyA
                    ? qtyB - qtyA
                    : RECYCLE_VALUES[b.rarity] - RECYCLE_VALUES[a.rarity];
            }
            if (sortMode === 'rarity') {
                const diff =
                    RARITY_METADATA[b.rarity].rank -
                    RARITY_METADATA[a.rarity].rank;
                return diff !== 0 ? diff : qtyB - qtyA;
            }
            return a.name.localeCompare(b.name, 'fr');
        });
    }, [
        activeCatalogCards,
        activeOwnedMap,
        deferredSearch,
        rarityFilter,
        sortMode,
    ]);

    const handleRecycleRef = useRef(handleRecycle);
    useEffect(() => {
        handleRecycleRef.current = handleRecycle;
    });
    const activeCatalogRef = useRef(activeCatalog);
    useEffect(() => {
        activeCatalogRef.current = activeCatalog;
    }, [activeCatalog]);

    const handleSelectCard = useCallback((card: MarvelCardType) => {
        setInspectedCard(card);
    }, []);

    const handleRecycleOneCard = useCallback((id: number) => {
        void handleRecycleRef.current(
            'single',
            id,
            undefined,
            activeCatalogRef.current
        );
    }, []);

    const displayedCredits = previewOffline
        ? demoCredits
        : (profile?.credits ?? 0);

    return (
        <div className="min-h-screen bg-[#050914] text-zinc-100 pb-24 md:pb-12 relative overflow-x-clip">
            {/* Fond Blueprint Laboratoire Stark */}
            <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 bg-stark-blueprint opacity-70"
            />
            <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(56,189,248,0.14),transparent_58%),radial-gradient(ellipse_at_bottom_right,rgba(236,29,36,0.12),transparent_55%)]"
            />

            <Navbar
                isLoggedIn={Boolean(profile)}
                username={
                    previewOffline ? 'Agent Stark (Aperçu)' : profile?.username
                }
                credits={displayedCredits}
            />

            <main className="relative z-10 mx-auto max-w-7xl px-3.5 sm:px-4 py-7 sm:py-8 space-y-6">
                {/* =========================================================
                    HERO LABORATOIRE STARK + RÉACTEUR ARC MK-85
                   ========================================================= */}
                <section className="relative overflow-hidden rounded-2xl surface-stark-panel p-6 sm:p-8">
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-comic-halftone opacity-25"
                    />
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-sky-500/15 blur-3xl"
                    />
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute left-0 top-0 h-1 w-full bg-gradient-to-r from-[#ec1d24] via-sky-400 to-[#facc15]"
                    />

                    <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                        <div className="space-y-3 max-w-2xl">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="marvel-brick px-2 py-0.5 text-xs">
                                    STARK
                                </span>
                                <span className="inline-flex items-center gap-1 rounded-[3px] border border-black bg-sky-400 px-2 py-0.5 font-comic-display text-[10px] font-black tracking-[0.18em] text-zinc-950 shadow-[2px_2px_0_#000]">
                                    <Cpu className="w-3 h-3" />
                                    INDUSTRIES • LABO
                                </span>
                                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-sky-300">
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    1 EXEMPLAIRE TOUJOURS PROTÉGÉ
                                </span>
                            </div>

                            <h1 className="font-comic-display italic text-3xl sm:text-5xl font-black leading-[0.94] text-white comic-text-outline">
                                LABORATOIRE{' '}
                                <span className="text-sky-400">STARK</span>{' '}
                                <span className="text-[#facc15]">• FORGE</span>
                            </h1>

                            <p className="text-sm text-zinc-300 leading-relaxed max-w-xl">
                                Convertis tes cartes en double en Crédits
                                S.H.I.E.L.D. via le réacteur de synthèse. Ton
                                exemplaire d&apos;album reste intact, et tu
                                choisis librement quelles raretés conserver pour
                                tes échanges.
                            </p>

                            {/* Compteurs rapides Laboratoire */}
                            <div className="flex flex-wrap items-center gap-2.5 pt-1">
                                <div className="inline-flex items-center gap-2 rounded-xl border-2 border-black bg-black/65 px-3.5 py-2 shadow-[3px_3px_0_#000]">
                                    <Flame className="w-4 h-4 text-sky-400" />
                                    <span className="font-mono text-xs text-zinc-400">
                                        Doublons totaux :
                                    </span>
                                    <strong className="font-mono text-sm font-black text-white">
                                        {totalDuplicateCount}
                                    </strong>
                                </div>

                                <div className="inline-flex items-center gap-2 rounded-xl border-2 border-black bg-black/65 px-3.5 py-2 shadow-[3px_3px_0_#000]">
                                    <Coins className="w-4 h-4 text-[#facc15]" />
                                    <span className="font-mono text-xs text-zinc-400">
                                        Valeur potentielle :
                                    </span>
                                    <strong className="font-mono text-sm font-black text-[#facc15]">
                                        +
                                        {totalPotentialCredits.toLocaleString(
                                            'fr-FR'
                                        )}{' '}
                                        CR
                                    </strong>
                                </div>

                                <Link
                                    href="/trades"
                                    className="inline-flex items-center gap-1.5 rounded-xl border-2 border-black bg-white/[0.08] hover:bg-white/[0.15] px-3.5 py-2 font-comic-display text-xs font-black uppercase tracking-wider text-zinc-100 shadow-[2px_2px_0_#000] transition"
                                >
                                    <ArrowLeftRight className="w-3.5 h-3.5 text-sky-300" />
                                    <span>Échanger des doublons</span>
                                </Link>
                            </div>
                        </div>

                        <StarkArcReactor
                            active={forgeSelectionSummary.forgedDuplicates > 0}
                            charging={recycling}
                            forgedCredits={forgeSelectionSummary.forgedCredits}
                            forgedCount={forgeSelectionSummary.forgedDuplicates}
                        />
                    </div>

                    {/* Sélecteur de module : Personnages | Bâtiments */}
                    <div className="relative z-10 mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-sky-400/20 pt-4">
                        <div
                            role="tablist"
                            aria-label="Catalogue de la Forge Stark"
                            className="inline-flex items-center gap-2"
                        >
                            <button
                                id="forge-catalog-characters"
                                type="button"
                                role="tab"
                                aria-selected={activeCatalog === 'character'}
                                onClick={() => setActiveCatalog('character')}
                                className={`inline-flex items-center gap-2 rounded-xl border-2 px-4 py-2 font-comic-display text-sm font-black uppercase tracking-wider transition cursor-pointer ${
                                    activeCatalog === 'character'
                                        ? 'border-black bg-[#ec1d24] text-white shadow-[3px_3px_0_#000]'
                                        : 'border-sky-400/20 bg-black/50 text-zinc-300 hover:border-sky-400/45 hover:text-white'
                                }`}
                            >
                                <Users className="w-4 h-4" />
                                <span>Personnages</span>
                                <span className="rounded bg-black/35 px-1.5 py-0.5 font-mono text-[11px]">
                                    {charDuplicateCount}
                                </span>
                            </button>

                            <button
                                id="forge-catalog-buildings"
                                type="button"
                                role="tab"
                                aria-selected={activeCatalog === 'building'}
                                onClick={() => setActiveCatalog('building')}
                                className={`inline-flex items-center gap-2 rounded-xl border-2 px-4 py-2 font-comic-display text-sm font-black uppercase tracking-wider transition cursor-pointer ${
                                    activeCatalog === 'building'
                                        ? 'border-black bg-sky-400 text-zinc-950 shadow-[3px_3px_0_#000]'
                                        : 'border-sky-400/20 bg-black/50 text-zinc-300 hover:border-sky-400/45 hover:text-white'
                                }`}
                            >
                                <Building2 className="w-4 h-4" />
                                <span>Bâtiments</span>
                                <span
                                    className={`rounded px-1.5 py-0.5 font-mono text-[11px] ${
                                        activeCatalog === 'building'
                                            ? 'bg-black/20 text-zinc-950'
                                            : 'bg-sky-500/20 text-sky-200'
                                    }`}
                                >
                                    {buildingDuplicateCount}
                                </span>
                            </button>
                        </div>

                        <div className="flex items-center gap-2 font-mono text-xs text-sky-300/90">
                            <span className="h-2 w-2 rounded-full bg-sky-400 animate-pulse" />
                            <span>
                                PROTOCOLE J.A.R.V.I.S. •{' '}
                                {activeCatalog === 'building'
                                    ? 'MODULE BÂTIMENTS'
                                    : 'MODULE PERSONNAGES'}
                            </span>
                        </div>
                    </div>
                </section>

                {feedback && (
                    <div
                        className={`animate-ui-slide-up flex items-center justify-between gap-3 rounded-xl border-2 border-black px-4 py-3.5 text-sm font-semibold shadow-[4px_4px_0_#000] ${
                            feedback.type === 'error'
                                ? 'bg-red-950/90 text-red-200'
                                : 'bg-sky-950/90 text-sky-100'
                        }`}
                    >
                        <div className="flex items-center gap-2.5">
                            {feedback.type === 'error' ? (
                                <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                            ) : (
                                <Zap className="w-4 h-4 text-[#facc15] shrink-0" />
                            )}
                            <span>{feedback.text}</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setFeedback(null)}
                            className="font-mono text-xs underline opacity-80 hover:opacity-100 cursor-pointer"
                        >
                            OK
                        </button>
                    </div>
                )}

                {/* =========================================================
                    CONSOLE DE SYNTHÈSE SÉLECTIVE PAR RARETÉ
                   ========================================================= */}
                <section
                    id="stark-selective-forge-panel"
                    aria-label="Console de Forge Sélective Stark"
                    className="relative overflow-hidden rounded-2xl surface-stark-panel p-5 sm:p-6 space-y-5"
                >
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-b border-sky-400/20 pb-4">
                        <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="-skew-x-6 border-2 border-black bg-[#facc15] px-2.5 py-0.5 font-comic-display text-xs font-black tracking-wider text-black shadow-[2px_2px_0_#000]">
                                    CONSOLE DE FORGE PAR RARETÉ
                                </span>
                                <span className="font-mono text-[11px] font-bold text-sky-300">
                                    Synthèse en un clic
                                </span>
                            </div>
                            <p className="text-xs sm:text-sm text-zinc-300">
                                Arme les raretés que tu souhaites convertir. Les
                                raretés verrouillées restent intactes dans ta
                                réserve.
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                            {FORGE_PRESETS.map((preset) => {
                                const active = matchesPreset(preset.rarities);
                                return (
                                    <button
                                        key={preset.id}
                                        id={`forge-preset-${preset.id}`}
                                        type="button"
                                        onClick={() =>
                                            setSelectedForgeRarities([
                                                ...preset.rarities,
                                            ])
                                        }
                                        className={`rounded-lg border px-2.5 py-1.5 font-mono text-[11px] font-bold transition cursor-pointer ${
                                            active
                                                ? 'border-black bg-sky-400 text-zinc-950 shadow-[2px_2px_0_#000]'
                                                : 'border-sky-400/20 bg-black/55 text-zinc-300 hover:border-sky-400/50 hover:text-white'
                                        }`}
                                    >
                                        {preset.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* 5 Modules Raretés */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                        {duplicateStatsByRarity.map(
                            ({
                                rarity,
                                duplicateCopies,
                                credits,
                                unitValue,
                            }) => {
                                const meta = RARITY_METADATA[rarity];
                                const isSelected = selectedForgeSet.has(rarity);
                                const hasDupes = duplicateCopies > 0;

                                return (
                                    <button
                                        key={rarity}
                                        id={`forge-rarity-toggle-${rarity}`}
                                        type="button"
                                        role="checkbox"
                                        aria-checked={isSelected}
                                        onClick={() =>
                                            toggleForgeRarity(rarity)
                                        }
                                        className={`group relative flex flex-col justify-between rounded-xl border-2 p-4 text-left transition cursor-pointer ${
                                            isSelected
                                                ? 'border-sky-400 bg-gradient-to-b from-sky-500/[0.16] via-[#0c182d] to-[#060c18] shadow-[3px_3px_0_#000]'
                                                : 'border-black bg-black/55 opacity-75 hover:opacity-100 hover:border-sky-400/35'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <span
                                                    className={`flex h-5 w-5 items-center justify-center rounded border ${
                                                        isSelected
                                                            ? 'border-black bg-sky-400 text-zinc-950'
                                                            : 'border-white/25 bg-zinc-900 text-transparent'
                                                    }`}
                                                >
                                                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                                                </span>
                                                <span
                                                    className={`font-comic-display text-base font-black tracking-wider ${meta.colorText}`}
                                                >
                                                    {meta.label}
                                                </span>
                                            </div>
                                            <span className="font-mono text-[10px] font-bold text-zinc-400">
                                                +{unitValue}/u
                                            </span>
                                        </div>

                                        <div className="mt-3.5 flex items-end justify-between gap-2 border-t border-white/10 pt-2.5">
                                            <div>
                                                <div
                                                    className={`font-mono text-base font-black ${
                                                        hasDupes
                                                            ? 'text-white'
                                                            : 'text-zinc-500'
                                                    }`}
                                                >
                                                    ×{duplicateCopies}{' '}
                                                    <span className="text-[11px] font-semibold text-zinc-400">
                                                        doublon
                                                        {duplicateCopies > 1
                                                            ? 's'
                                                            : ''}
                                                    </span>
                                                </div>
                                                <div className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase">
                                                    {isSelected ? (
                                                        <span
                                                            className={
                                                                hasDupes
                                                                    ? 'text-sky-300'
                                                                    : 'text-zinc-500'
                                                            }
                                                        >
                                                            {hasDupes
                                                                ? 'Armé pour forge'
                                                                : 'Aucun doublon'}
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1 text-amber-300/90">
                                                            <Lock className="w-2.5 h-2.5" />
                                                            Verrouillé
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            <span
                                                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-xs font-black ${
                                                    isSelected && hasDupes
                                                        ? 'bg-[#facc15]/20 text-[#facc15] border border-[#facc15]/40'
                                                        : 'bg-white/[0.04] text-zinc-500'
                                                }`}
                                            >
                                                <Coins className="w-3 h-3" />+
                                                {credits}
                                            </span>
                                        </div>
                                    </button>
                                );
                            }
                        )}
                    </div>

                    {/* Barre de déclenchement du Réacteur */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border-2 border-black bg-[#040914]/95 px-4 py-3.5 shadow-[3px_3px_0_#000]">
                        <div className="space-y-0.5 text-xs sm:text-sm">
                            {selectedForgeRarities.length === 0 ? (
                                <p className="font-semibold text-zinc-400">
                                    Aucune rareté armée — sélectionne au moins
                                    un module ci-dessus.
                                </p>
                            ) : forgeSelectionSummary.forgedDuplicates === 0 ? (
                                <p className="font-semibold text-zinc-400">
                                    Aucun doublon à convertir dans les raretés
                                    sélectionnées.
                                </p>
                            ) : (
                                <p className="text-zinc-200">
                                    Séquence prête :{' '}
                                    <strong className="text-sky-300">
                                        {forgeSelectionSummary.forgedDuplicates}{' '}
                                        doublon(s)
                                    </strong>{' '}
                                    <span className="text-zinc-400">
                                        (
                                        {forgeSelectionSummary.activeRarityLabels.join(
                                            ', '
                                        )}
                                        )
                                    </span>
                                    {forgeSelectionSummary.keptDuplicates >
                                        0 && (
                                        <span className="ml-2 inline-flex items-center gap-1 text-amber-300 font-semibold">
                                            •{' '}
                                            <Lock className="w-3 h-3 shrink-0" />
                                            {
                                                forgeSelectionSummary.keptDuplicates
                                            }{' '}
                                            conservé(s)
                                        </span>
                                    )}
                                </p>
                            )}
                        </div>

                        <button
                            id="forge-selected-rarities-btn"
                            type="button"
                            disabled={
                                recycling ||
                                forgeSelectionSummary.forgedDuplicates <= 0
                            }
                            onClick={() =>
                                void handleRecycle(
                                    'by-rarities',
                                    undefined,
                                    selectedForgeRarities
                                )
                            }
                            className="shrink-0 inline-flex items-center justify-center gap-2.5 rounded-xl border-2 border-black bg-gradient-to-r from-sky-400 via-cyan-300 to-[#facc15] hover:brightness-105 disabled:opacity-40 disabled:cursor-not-allowed px-5 py-3 font-comic-display text-base font-black tracking-wider text-zinc-950 shadow-[3px_3px_0_#000] transition cursor-pointer"
                        >
                            <Zap className="w-4 h-4 fill-zinc-950" />
                            <span>
                                {recycling
                                    ? 'Synthèse en cours…'
                                    : forgeSelectionSummary.forgedDuplicates > 0
                                      ? `Forger ${forgeSelectionSummary.forgedDuplicates} doublon(s)`
                                      : 'Activer la Forge'}
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-md bg-black/20 px-2 py-0.5 font-mono text-xs font-black">
                                <Coins className="w-3.5 h-3.5" />+
                                {forgeSelectionSummary.forgedCredits}
                            </span>
                        </button>
                    </div>
                </section>

                {/* =========================================================
                    BANC D'ANALYSE INDIVIDUEL — FORGE CARTE PAR CARTE
                   ========================================================= */}
                <section className="space-y-4">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-2xl surface-stark-panel p-4">
                        <div className="space-y-0.5">
                            <h2 className="font-comic-display italic text-xl sm:text-2xl font-black text-white flex items-center gap-2">
                                <Recycle className="w-5 h-5 text-sky-400" />
                                <span>
                                    DOUBLONS DISPONIBLES ({duplicateCardsList.length}{' '}
                                    carte{duplicateCardsList.length > 1 ? 's' : ''})
                                </span>
                            </h2>
                            <p className="text-xs text-zinc-400">
                                Forge individuellement les doublons de ton choix
                                en un clic.
                            </p>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                            <div className="relative min-w-0 sm:w-56">
                                <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    id="forge-search-input"
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) =>
                                        setSearchQuery(e.target.value)
                                    }
                                    placeholder="Filtrer un doublon..."
                                    className="w-full rounded-xl border border-sky-400/20 bg-black/55 pl-9 pr-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
                                />
                            </div>

                            <select
                                id="forge-rarity-filter"
                                value={rarityFilter}
                                onChange={(e) =>
                                    setRarityFilter(
                                        e.target.value as 'all' | CardRarity
                                    )
                                }
                                className="rounded-xl border border-sky-400/20 bg-black/55 px-3 py-2 text-xs font-semibold text-zinc-200 focus:border-sky-400 focus:outline-none"
                            >
                                <option value="all">Toutes raretés</option>
                                <option value="common">Commune</option>
                                <option value="rare">Rare</option>
                                <option value="epic">Épique</option>
                                <option value="legendary">Légendaire</option>
                                <option value="mythic">Mythique</option>
                            </select>

                            <div className="relative flex items-center">
                                <ArrowUpDown className="w-3.5 h-3.5 text-zinc-400 absolute left-3 pointer-events-none" />
                                <select
                                    id="forge-sort-select"
                                    value={sortMode}
                                    onChange={(e) =>
                                        setSortMode(
                                            e.target.value as ForgeSortMode
                                        )
                                    }
                                    className="w-full rounded-xl border border-sky-400/20 bg-black/55 pl-8 pr-3 py-2 text-xs font-semibold text-zinc-200 focus:border-sky-400 focus:outline-none"
                                >
                                    <option value="credits">
                                        Gain en Crédits
                                    </option>
                                    <option value="duplicates">
                                        Nb de doublons
                                    </option>
                                    <option value="rarity">Rareté</option>
                                    <option value="name">Nom A–Z</option>
                                </select>
                            </div>
                        </div>
                    </div>

                    {loading ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
                            {Array.from({ length: 5 }).map((_, i) => (
                                <div
                                    key={i}
                                    className="h-[372px] rounded-2xl border border-sky-400/15 bg-sky-950/20 animate-pulse"
                                />
                            ))}
                        </div>
                    ) : duplicateCardsList.length === 0 ? (
                        <div className="rounded-2xl surface-stark-panel p-10 sm:p-14 text-center space-y-4">
                            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-black bg-sky-400/20 text-sky-300 shadow-[4px_4px_0_#000]">
                                <Cpu className="h-7 w-7" />
                            </div>
                            <div className="space-y-1.5 max-w-md mx-auto">
                                <h3 className="font-comic-display italic text-2xl font-black uppercase text-white">
                                    Réacteur au repos
                                </h3>
                                <p className="text-xs sm:text-sm text-zinc-400">
                                    {duplicateCount === 0
                                        ? 'Tu n’as aucun doublon disponible dans ce module. Ouvre de nouveaux boosters pour alimenter le Laboratoire Stark.'
                                        : 'Aucun doublon ne correspond à tes filtres actuels.'}
                                </p>
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-3">
                                <Link
                                    href="/"
                                    className="inline-flex items-center gap-2 rounded-xl border-2 border-black bg-[#ec1d24] hover:bg-red-500 px-5 py-2.5 font-comic-display text-sm font-black uppercase tracking-wider text-white shadow-[3px_3px_0_#000] transition"
                                >
                                    <Sparkles className="w-4 h-4 text-[#facc15]" />
                                    <span>Booster Quotidien</span>
                                </Link>
                                <Link
                                    href="/boosters/special"
                                    className="inline-flex items-center gap-2 rounded-xl border-2 border-black bg-[#facc15] hover:bg-amber-300 px-5 py-2.5 font-comic-display text-sm font-black uppercase tracking-wider text-zinc-950 shadow-[3px_3px_0_#000] transition"
                                >
                                    <Package className="w-4 h-4" />
                                    <span>Boosters</span>
                                </Link>
                            </div>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
                            {duplicateCardsList.map((card) => {
                                const qty = activeOwnedMap.get(card.id) || 0;
                                return (
                                    <MarvelCard
                                        key={`forge-${activeCatalog}-${card.id}`}
                                        card={card}
                                        quantity={qty}
                                        recycling={recycling}
                                        onSelect={handleSelectCard}
                                        onRecycleOne={handleRecycleOneCard}
                                    />
                                );
                            })}
                        </div>
                    )}
                </section>
            </main>

            <CardDetailModal
                card={inspectedCard}
                quantity={
                    inspectedCard
                        ? (normalizeCardType(inspectedCard.card_type) ===
                          'building'
                              ? ownedBuildingsMap
                              : ownedCharactersMap
                          ).get(inspectedCard.id) || 0
                        : 0
                }
                onClose={() => setInspectedCard(null)}
                recycling={recycling}
                onRecycleOne={
                    inspectedCard &&
                    ((normalizeCardType(inspectedCard.card_type) === 'building'
                        ? ownedBuildingsMap
                        : ownedCharactersMap
                    ).get(inspectedCard.id) || 0) > 1
                        ? (id) =>
                              void handleRecycle(
                                  'single',
                                  id,
                                  undefined,
                                  normalizeCardType(inspectedCard.card_type)
                              )
                        : undefined
                }
            />
        </div>
    );
}
