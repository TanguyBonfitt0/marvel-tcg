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
    normalizeCardAlignment,
    normalizeCardType,
    normalizeMarvelCard,
} from '@/lib/marvel-catalog';
import {
    getCatalogBuildingsCached,
    getCatalogBuildingsMemorySnapshot,
    getCatalogCardsCached,
    getCatalogCardsMemorySnapshot,
    getShopSessionSnapshot,
} from '@/lib/client-cache';
import {
    RARITY_METADATA,
    RECYCLE_VALUES,
} from '@/services/tcg-config';
import {
    AlignmentCamp,
    CardRarity,
    CardType,
    MarvelCard as MarvelCardType,
    PlayerProfile,
    PlayerShowcase,
    ShowcaseFrameStyle,
    ShowcaseLayoutId,
    ShowcaseThemeId,
} from '@/types/tcg';
import {
    MAX_SHOWCASES_PER_USER,
    createInitialDemoShowcases,
    loadDemoShowcases,
    saveDemoShowcases,
} from '@/lib/showcases-config';
import { ShowcaseLayoutDisplay } from '@/components/showcases/ShowcaseLayoutDisplay';

const CardDetailModal = dynamic(
    () =>
        import('@/components/cards/CardDetailModal').then(
            (m) => m.CardDetailModal
        ),
    { ssr: false }
);

const ShowcaseStudioModal = dynamic(
    () =>
        import('@/components/showcases/ShowcaseStudioModal').then(
            (m) => m.ShowcaseStudioModal
        ),
    { ssr: false }
);
import {
    AlertCircle,
    ArrowLeftRight,
    ArrowUpDown,
    Building2,
    Check,
    ChevronDown,
    ChevronUp,
    Coins,
    Flame,
    Layers,
    Lock,
    Plus,
    Recycle,
    Search,
    Sparkles,
    Trophy,
    Users,
} from 'lucide-react';

type OwnershipFilter = 'all' | 'owned' | 'missing' | 'duplicates';
type AlignmentFilter = 'all' | AlignmentCamp;
type SortMode = 'id' | 'ovr' | 'rarity' | 'name';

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
        label: 'Que Communes',
        rarities: ['common'],
    },
    {
        id: 'common-rare',
        label: 'Communes & Rares',
        rarities: ['common', 'rare'],
    },
    {
        id: 'except-legendary',
        label: 'Toutes sauf Légendaires',
        rarities: ['common', 'rare', 'epic', 'mythic'],
    },
    {
        id: 'except-high',
        label: 'Sauf Lég. & Mythiques',
        rarities: ['common', 'rare', 'epic'],
    },
    {
        id: 'epic-mythic',
        label: 'Épiques & Mythiques',
        rarities: ['epic', 'mythic'],
    },
    {
        id: 'none',
        label: 'Tout décocher',
        rarities: [],
    },
];

export default function CollectionPage() {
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
        supabaseReady
            ? new Map()
            : new Map<number, number>([
                  [5, 4], // Agent 13 (#5) — Commune ×4 (3 doublons)
                  [6, 3], // Agent Bob (#6) — Commune ×3 (2 doublons)
                  [1, 3], // A-Bomb (#1) — Rare ×3 (2 doublons)
                  [198, 3], // Kang (#198) — Épique ×3 (2 doublons)
                  [185, 2], // Iron Man (#185) — Légendaire ×2 (1 doublon)
                  [335, 2], // Thor (#335) — Mythique ×2 (1 doublon)
                  [265, 1], // Phoenix (#265)
                  [362, 1], // Vision (#362)
                  [372, 1], // Watcher (#372)
                  [316, 1], // Spider-Man Peter Parker (#316)
                  [317, 1], // Spider-Man Miguel O'Hara 2099 (#317)
                  [318, 1], // Spider-Man Miles Morales (#318)
                  [78, 1], // Captain America (#78)
                  [50, 1], // Black Widow (#50)
                  [388, 1], // God Emperor Doom (#388)
                  [390, 1], // US Agent (#390)
              ])
    );
    const [ownedBuildingsMap, setOwnedBuildingsMap] = useState<
        Map<number, number>
    >(() => new Map());
    const [loading, setLoading] = useState<boolean>(supabaseReady);
    const [recycling, setRecycling] = useState(false);
    const previewOffline = !supabaseReady;

    // Onglet principal : Album Collector vs Mes Vitrines d'Exposition
    const [activeSection, setActiveSection] = useState<'album' | 'vitrines'>(
        'album'
    );
    // Sous-catalogue Album : Personnages (par défaut) vs Bâtiments
    const [activeCatalog, setActiveCatalog] = useState<CardType>('character');
    const [showcases, setShowcases] = useState<PlayerShowcase[]>(() =>
        supabaseReady ? [] : createInitialDemoShowcases()
    );
    const [studioOpen, setStudioOpen] = useState(false);
    const [editingShowcase, setEditingShowcase] =
        useState<PlayerShowcase | null>(null);
    const [savingShowcase, setSavingShowcase] = useState(false);
    const [studioError, setStudioError] = useState<string | null>(null);

    // Permet d'arriver directement sur Vitrines (`/collection?tab=vitrines`) ou Bâtiments (`/collection?catalog=buildings`)
    // et synchronise les vitrines démo depuis localStorage sans mismatch d'hydratation SSR
    useEffect(() => {
        if (typeof window === 'undefined') return;
        const params = new URLSearchParams(window.location.search);
        const wantsVitrines = params.get('tab') === 'vitrines';
        const wantsBuildings =
            params.get('catalog') === 'buildings' ||
            params.get('catalog') === 'building';
        const timer = setTimeout(() => {
            if (wantsVitrines) setActiveSection('vitrines');
            if (wantsBuildings) setActiveCatalog('building');
            if (!supabaseReady) {
                setShowcases(loadDemoShowcases());
            }
        }, 0);
        return () => clearTimeout(timer);
    }, [supabaseReady]);

    // État de la Forge sélective multi-raretés
    const [selectedForgeRarities, setSelectedForgeRarities] = useState<
        CardRarity[]
    >(() => [...FORGE_RARITY_ORDER]);
    const [isForgeExpanded, setIsForgeExpanded] = useState<boolean>(true);

    const [searchQuery, setSearchQuery] = useState('');
    const [rarityFilter, setRarityFilter] = useState<'all' | CardRarity>('all');
    const [alignmentFilter, setAlignmentFilter] =
        useState<AlignmentFilter>('all');
    const [ownershipFilter, setOwnershipFilter] =
        useState<OwnershipFilter>('all');
    const [sortMode, setSortMode] = useState<SortMode>('id');
    const [feedback, setFeedback] = useState<{
        type: 'success' | 'error';
        text: string;
    } | null>(null);
    const [inspectedCard, setInspectedCard] =
        useState<MarvelCardType | null>(null);

    const fetchRemoteCollection = useCallback(async () => {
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
                showcasesRes,
                { data: prof },
                { data: initialInv },
                buildingsInvRes,
            ] = await Promise.all([
                getCatalogCardsCached(),
                getCatalogBuildingsCached(),
                fetch('/api/showcases', { cache: 'no-store' }).catch(
                    () => null
                ),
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

            if (showcasesRes && showcasesRes.ok) {
                const scJson = (await showcasesRes.json()) as {
                    showcases?: PlayerShowcase[];
                };
                if (Array.isArray(scJson.showcases)) {
                    setShowcases(scJson.showcases);
                }
            }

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
                } else {
                    await fetch('/api/sync-catalog', {
                        method: 'POST',
                    }).catch(() => undefined);

                    const { data: syncedCards } = await supabase
                        .from('cards')
                        .select('*')
                        .order('id', { ascending: true })
                        .range(0, 4999);

                    if (syncedCards) {
                        liveCards = (syncedCards as MarvelCardType[]).map((c) =>
                            normalizeMarvelCard(c, 'character')
                        );
                    }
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
        void fetchRemoteCollection();
    }, [supabaseReady, fetchRemoteCollection]);

    const activeCatalogCards =
        activeCatalog === 'building' ? buildingCards : characterCards;
    const activeOwnedMap =
        activeCatalog === 'building' ? ownedBuildingsMap : ownedCharactersMap;

    const totalDuplicateCount = useMemo(() => {
        let count = 0;
        for (const qty of ownedCharactersMap.values()) {
            if (qty > 1) count += qty - 1;
        }
        for (const qty of ownedBuildingsMap.values()) {
            if (qty > 1) count += qty - 1;
        }
        return count;
    }, [ownedCharactersMap, ownedBuildingsMap]);

    const duplicateCount = useMemo(() => {
        let count = 0;
        for (const qty of activeOwnedMap.values()) {
            if (qty > 1) count += qty - 1;
        }
        return count;
    }, [activeOwnedMap]);

    /** Répartition détaillée des doublons et crédits par rareté pour la Forge sélective du catalogue actif */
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

    const ownedCharacterCount = ownedCharactersMap.size;
    const ownedBuildingCount = ownedBuildingsMap.size;
    const activeCatalogOwnedCount =
        activeCatalog === 'building' ? ownedBuildingCount : ownedCharacterCount;
    const activeCatalogCompletionPct =
        activeCatalogCards.length > 0
            ? Math.min(
                  100,
                  Math.round(
                      (activeCatalogOwnedCount / activeCatalogCards.length) *
                          100
                  )
              )
            : 0;

    const rarityStats = useMemo(() => {
        const totals: Record<CardRarity, number> = {
            common: 0,
            rare: 0,
            epic: 0,
            legendary: 0,
            mythic: 0,
        };
        const owneds: Record<CardRarity, number> = {
            common: 0,
            rare: 0,
            epic: 0,
            legendary: 0,
            mythic: 0,
        };
        for (const c of activeCatalogCards) {
            totals[c.rarity] += 1;
            if ((activeOwnedMap.get(c.id) || 0) > 0) {
                owneds[c.rarity] += 1;
            }
        }
        return FORGE_RARITY_ORDER.map((rar) => ({
            rarity: rar,
            owned: owneds[rar],
            total: totals[rar],
        }));
    }, [activeCatalogCards, activeOwnedMap]);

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
                    text: 'Coche au moins une rareté dans l’Atelier de Forge.',
                });
                return;
            }
        }

        // Simulation locale instantanée lorsque Supabase n'est pas configuré (mode Aperçu)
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
                    text: `1 doublon (${cardObj.name} • ${RARITY_METADATA[cardObj.rarity].label}) forgé pour +${gain} crédits S.H.I.E.L.D. !`,
                });
                return;
            }

            if (mode === 'by-rarities') {
                const chosenSet = new Set<CardRarity>(
                    raritiesToForge ?? selectedForgeRarities
                );
                let forgedCount = 0;
                let earned = 0;
                let keptCount = 0;
                const forgedLabels = new Set<string>();
                const nextMap = new Map(targetOwnedMap);

                for (const card of targetCards) {
                    const qty = nextMap.get(card.id) || 0;
                    if (qty <= 1) continue;
                    const extra = qty - 1;
                    if (chosenSet.has(card.rarity)) {
                        forgedCount += extra;
                        earned += extra * RECYCLE_VALUES[card.rarity];
                        forgedLabels.add(RARITY_METADATA[card.rarity].label);
                        nextMap.set(card.id, 1);
                    } else {
                        keptCount += extra;
                    }
                }

                if (forgedCount === 0) {
                    setFeedback({
                        type: 'error',
                        text: 'Aucun doublon disponible dans les raretés cochées.',
                    });
                    return;
                }

                setTargetOwnedMap(nextMap);
                setDemoCredits((c) => c + earned);
                const labelsText = Array.from(forgedLabels).join(', ');
                const keptSuffix =
                    keptCount > 0
                        ? ` (${keptCount} doublon(s) des autres raretés conservé(s))`
                        : '';
                setFeedback({
                    type: 'success',
                    text: `${forgedCount} doublon(s) forgé(s) [${labelsText}] pour +${earned} crédits S.H.I.E.L.D. !${keptSuffix}`,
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

            const keptBefore =
                mode === 'by-rarities'
                    ? forgeSelectionSummary.keptDuplicates
                    : 0;
            const labelsBefore =
                mode === 'by-rarities'
                    ? forgeSelectionSummary.activeRarityLabels.join(', ')
                    : '';

            const res = await fetch('/api/recycle', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            const data = await res.json();
            if (!res.ok) {
                setFeedback({
                    type: 'error',
                    text: data.error || 'Erreur lors du recyclage.',
                });
                return;
            }

            setProfile((prev) =>
                prev ? { ...prev, credits: data.credits } : prev
            );

            // Mise à jour optimiste immédiate de l'inventaire (0 flash de chargement squelette !)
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

            const rarityTag = labelsBefore ? ` [${labelsBefore}]` : '';
            const keptTag =
                keptBefore > 0
                    ? ` (${keptBefore} doublon(s) des autres raretés conservé(s))`
                    : '';

            setFeedback({
                type: 'success',
                text: `${data.recycledCount} doublon(s) forgé(s)${rarityTag} pour +${data.earnedCredits} crédits S.H.I.E.L.D. !${keptTag}`,
            });
            // Resynchronisation silencieuse en arrière-plan sans effacer la grille
            void fetchRemoteCollection();
        } finally {
            setRecycling(false);
        }
    }

    const deferredSearchQuery = React.useDeferredValue(searchQuery);

    const filteredCards = useMemo(() => {
        const q = deferredSearchQuery.trim().toLowerCase();
        const list = activeCatalogCards.filter((card) => {
            const qty = activeOwnedMap.get(card.id) || 0;
            const isOwned = qty > 0;

            if (ownershipFilter === 'owned' && !isOwned) return false;
            if (ownershipFilter === 'missing' && isOwned) return false;
            if (ownershipFilter === 'duplicates' && qty <= 1) return false;
            if (rarityFilter !== 'all' && card.rarity !== rarityFilter)
                return false;
            if (
                alignmentFilter !== 'all' &&
                normalizeCardAlignment(card.alignment) !== alignmentFilter
            ) {
                return false;
            }
            if (q) {
                const matchName = card.name.toLowerCase().includes(q);
                const matchFull = card.full_name?.toLowerCase().includes(q);
                if (!matchName && !matchFull) return false;
            }
            return true;
        });

        return [...list].sort((a, b) => {
            if (sortMode === 'ovr')
                return computeCardOvr(b) - computeCardOvr(a);
            if (sortMode === 'rarity') {
                const diff =
                    RARITY_METADATA[b.rarity].rank -
                    RARITY_METADATA[a.rarity].rank;
                return diff !== 0
                    ? diff
                    : computeCardOvr(b) - computeCardOvr(a);
            }
            if (sortMode === 'name') return a.name.localeCompare(b.name, 'fr');
            return a.id - b.id;
        });
    }, [
        activeCatalogCards,
        activeOwnedMap,
        ownershipFilter,
        rarityFilter,
        alignmentFilter,
        deferredSearchQuery,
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

    const collectionRenderKey = `${activeCatalog}|${ownershipFilter}|${rarityFilter}|${alignmentFilter}|${sortMode}|${deferredSearchQuery.trim()}`;
    const [collectionRenderBatch, setCollectionRenderBatch] = useState<{
        key: string;
        count: number;
    }>({ key: '', count: 40 });
    const collectionLoadMoreRef = useRef<HTMLDivElement | null>(null);

    const effectiveCollectionLimit =
        collectionRenderBatch.key === collectionRenderKey
            ? collectionRenderBatch.count
            : 40;
    const visibleFilteredCards = useMemo(
        () => filteredCards.slice(0, effectiveCollectionLimit),
        [filteredCards, effectiveCollectionLimit]
    );
    const hasMoreFilteredCards =
        effectiveCollectionLimit < filteredCards.length;

    useEffect(() => {
        if (activeSection !== 'album' || !hasMoreFilteredCards) return;
        const sentinel = collectionLoadMoreRef.current;
        if (!sentinel || typeof IntersectionObserver === 'undefined') return;
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((e) => e.isIntersecting)) {
                    setCollectionRenderBatch((prev) => ({
                        key: collectionRenderKey,
                        count:
                            (prev.key === collectionRenderKey
                                ? prev.count
                                : 40) + 40,
                    }));
                }
            },
            { rootMargin: '500px 0px' }
        );
        observer.observe(sentinel);
        return () => observer.disconnect();
    }, [activeSection, hasMoreFilteredCards, collectionRenderKey]);

    const totalCatalogCount = characterCards.length + buildingCards.length;
    const totalOwnedCount = ownedCharactersMap.size + ownedBuildingsMap.size;
    const completionPct =
        totalCatalogCount > 0
            ? Math.min(
                  100,
                  Math.round((totalOwnedCount / totalCatalogCount) * 100)
              )
            : 0;

    // Vitrines exposent les cartes personnages (card_id -> public.cards)
    const cardById = useMemo(
        () => new Map(characterCards.map((c) => [c.id, c])),
        [characterCards]
    );

    const ownedCards = useMemo(
        () => characterCards.filter((c) => (ownedCharactersMap.get(c.id) || 0) > 0),
        [characterCards, ownedCharactersMap]
    );

    function handleOpenNewShowcase() {
        setStudioError(null);
        setEditingShowcase(null);
        setStudioOpen(true);
    }

    function handleEditShowcase(sc: PlayerShowcase) {
        setStudioError(null);
        setEditingShowcase(sc);
        setStudioOpen(true);
    }

    async function handleSaveShowcase(payload: {
        id?: string;
        title: string;
        subtitle: string;
        layout: ShowcaseLayoutId;
        theme: ShowcaseThemeId;
        frameStyle: ShowcaseFrameStyle;
        showStats: boolean;
        isPublic: boolean;
        cardIds: number[];
    }) {
        setStudioError(null);

        if (previewOffline) {
            const nowIso = new Date().toISOString();
            let nextList: PlayerShowcase[];
            if (payload.id) {
                nextList = showcases.map((sc) =>
                    sc.id === payload.id
                        ? {
                              ...sc,
                              title: payload.title,
                              subtitle: payload.subtitle,
                              layout: payload.layout,
                              theme: payload.theme,
                              frameStyle: payload.frameStyle,
                              showStats: payload.showStats,
                              isPublic: payload.isPublic,
                              cardIds: payload.cardIds,
                              updatedAt: nowIso,
                          }
                        : sc
                );
            } else {
                if (showcases.length >= MAX_SHOWCASES_PER_USER) {
                    setStudioError(
                        `Limite de ${MAX_SHOWCASES_PER_USER} vitrines atteinte.`
                    );
                    return;
                }
                const created: PlayerShowcase = {
                    id: `demo-showcase-${Date.now()}`,
                    userId: 'demo-agent-self',
                    title: payload.title,
                    subtitle: payload.subtitle,
                    layout: payload.layout,
                    theme: payload.theme,
                    frameStyle: payload.frameStyle,
                    showStats: payload.showStats,
                    isPublic: payload.isPublic,
                    cardIds: payload.cardIds,
                    orderIndex: showcases.length,
                    createdAt: nowIso,
                    updatedAt: nowIso,
                };
                nextList = [...showcases, created];
            }
            setShowcases(nextList);
            saveDemoShowcases(nextList);
            setStudioOpen(false);
            setEditingShowcase(null);
            setActiveSection('vitrines');
            setFeedback({
                type: 'success',
                text: `Vitrine « ${payload.title} » enregistrée (mode aperçu).`,
            });
            return;
        }

        setSavingShowcase(true);
        try {
            const res = await fetch('/api/showcases', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            const data = (await res.json()) as {
                showcases?: PlayerShowcase[];
                error?: string;
            };
            if (!res.ok) {
                setStudioError(
                    data.error || 'Impossible d’enregistrer cette vitrine.'
                );
                return;
            }
            if (Array.isArray(data.showcases)) {
                setShowcases(data.showcases);
            }
            setStudioOpen(false);
            setEditingShowcase(null);
            setActiveSection('vitrines');
            setFeedback({
                type: 'success',
                text: payload.id
                    ? `Vitrine « ${payload.title} » mise à jour !`
                    : `Nouvelle vitrine « ${payload.title} » exposée sur ton profil !`,
            });
        } catch {
            setStudioError('Erreur réseau lors de la sauvegarde.');
        } finally {
            setSavingShowcase(false);
        }
    }

    async function handleDeleteShowcase(target: PlayerShowcase) {
        if (previewOffline) {
            const nextList = showcases
                .filter((s) => s.id !== target.id)
                .map((s, idx) => ({ ...s, orderIndex: idx }));
            setShowcases(nextList);
            saveDemoShowcases(nextList);
            setFeedback({
                type: 'success',
                text: `Vitrine « ${target.title} » supprimée.`,
            });
            return;
        }

        try {
            const res = await fetch(
                `/api/showcases?id=${encodeURIComponent(target.id)}`,
                { method: 'DELETE' }
            );
            const data = (await res.json()) as {
                showcases?: PlayerShowcase[];
                error?: string;
            };
            if (!res.ok) {
                setFeedback({
                    type: 'error',
                    text: data.error || 'Suppression impossible.',
                });
                return;
            }
            if (Array.isArray(data.showcases)) {
                setShowcases(data.showcases);
            } else {
                setShowcases((prev) => prev.filter((s) => s.id !== target.id));
            }
            setFeedback({
                type: 'success',
                text: `Vitrine « ${target.title} » supprimée.`,
            });
        } catch {
            setFeedback({
                type: 'error',
                text: 'Erreur réseau lors de la suppression.',
            });
        }
    }

    async function handleMoveShowcase(
        target: PlayerShowcase,
        direction: -1 | 1
    ) {
        const idx = showcases.findIndex((s) => s.id === target.id);
        const swapIdx = idx + direction;
        if (idx === -1 || swapIdx < 0 || swapIdx >= showcases.length) return;

        const nextList = [...showcases];
        const tmp = nextList[idx];
        nextList[idx] = nextList[swapIdx];
        nextList[swapIdx] = tmp;
        const normalized = nextList.map((s, i) => ({ ...s, orderIndex: i }));
        setShowcases(normalized);

        if (previewOffline) {
            saveDemoShowcases(normalized);
            return;
        }

        try {
            const res = await fetch('/api/showcases', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'reorder',
                    orderedIds: normalized.map((s) => s.id),
                }),
            });
            if (res.ok) {
                const data = (await res.json()) as {
                    showcases?: PlayerShowcase[];
                };
                if (Array.isArray(data.showcases)) {
                    setShowcases(data.showcases);
                }
            }
        } catch {
            // Keep optimistic order
        }
    }

    return (
        <div className="min-h-screen bg-[#07090f] text-zinc-100">
            <Navbar
                isLoggedIn={Boolean(profile) || previewOffline}
                username={
                    profile?.username ?? (previewOffline ? 'Agent_Stark' : null)
                }
                credits={
                    profile?.credits ?? (previewOffline ? demoCredits : null)
                }
            />

            <main className="mx-auto max-w-7xl px-4 py-8 space-y-6">
                {previewOffline && (
                    <div className="rounded-xl border border-sky-400/35 bg-sky-950/40 px-4 py-3 text-xs sm:text-sm text-sky-200">
                        Aperçu du classeur collector, de la Forge multi-raretés
                        et du Studio Vitrine (variables Supabase non configurées
                        sur cet environnement).
                    </div>
                )}

                {/* En-tête de l'Album Collector */}
                <section className="relative overflow-hidden rounded-2xl surface-comic-panel p-6 sm:p-7 space-y-5">
                    <div className="pointer-events-none absolute inset-0 bg-comic-halftone opacity-35" />

                    <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
                        <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="marvel-brick px-2 py-0.5 text-xs">
                                    MARVEL
                                </span>
                                <span className="comics-brick rounded-[3px] px-2 py-0.5 text-[10px]">
                                    COMICS
                                </span>
                                <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300/90">
                                    CLASSEUR OFFICIEL • VITRINES & FORGE
                                </span>
                            </div>
                            <h1 className="font-comic-display italic text-3xl sm:text-4xl font-black text-white leading-none comic-text-outline">
                                ALBUM COLLECTOR & VITRINES MARVEL
                            </h1>
                            <p className="text-sm text-zinc-300">
                                {totalOwnedCount} / {totalCatalogCount} cartes
                                uniques débloquées ({completionPct}%) •{' '}
                                <strong className="text-[#facc15]">
                                    {totalDuplicateCount} doublon(s)
                                </strong>{' '}
                                •{' '}
                                <strong className="text-sky-300">
                                    {showcases.length} vitrine
                                    {showcases.length > 1 ? 's' : ''}
                                </strong>
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            <button
                                id="open-showcase-studio-btn"
                                type="button"
                                disabled={
                                    showcases.length >= MAX_SHOWCASES_PER_USER
                                }
                                onClick={handleOpenNewShowcase}
                                className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-black bg-[#facc15] hover:bg-yellow-300 disabled:opacity-50 disabled:cursor-not-allowed px-4 py-3 font-comic-display text-sm sm:text-base font-black uppercase tracking-wider text-zinc-950 shadow-[3px_3px_0_#000000] transition cursor-pointer"
                            >
                                <Plus className="w-4 h-4" />
                                <span>Nouvelle Vitrine</span>
                            </button>

                            <Link
                                href="/trades"
                                className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-black bg-[#ec1d24] hover:bg-red-500 px-4 py-3 font-comic-display text-sm sm:text-base font-black uppercase tracking-wider text-white shadow-[3px_3px_0_#000000] transition"
                            >
                                <ArrowLeftRight className="w-4 h-4 text-yellow-200" />
                                <span>Échanger</span>
                            </Link>

                            {activeSection === 'album' && (
                                <button
                                    id="toggle-selective-forge-btn"
                                    type="button"
                                    onClick={() =>
                                        setIsForgeExpanded((prev) => !prev)
                                    }
                                    className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-black bg-amber-400 hover:bg-amber-300 px-4 py-3 font-comic-display text-sm sm:text-base font-black uppercase tracking-wider text-zinc-950 shadow-[3px_3px_0_#000000] transition cursor-pointer"
                                >
                                    <Flame className="w-4 h-4" />
                                    <span>Forge ({duplicateCount})</span>
                                    {isForgeExpanded ? (
                                        <ChevronUp className="w-4 h-4" />
                                    ) : (
                                        <ChevronDown className="w-4 h-4" />
                                    )}
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Sélecteur principal : Mon Album vs Mes Vitrines */}
                    <div className="relative z-10 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
                        <button
                            id="collection-tab-album"
                            type="button"
                            onClick={() => setActiveSection('album')}
                            className={`inline-flex items-center gap-2 rounded-xl border-2 px-4 py-2.5 font-comic-display text-sm sm:text-base font-black uppercase tracking-wider transition cursor-pointer ${
                                activeSection === 'album'
                                    ? 'border-black bg-[#ec1d24] text-white shadow-[3px_3px_0_#000]'
                                    : 'border-white/10 bg-black/45 text-zinc-300 hover:border-white/25 hover:text-white'
                            }`}
                        >
                            <Layers className="w-4 h-4" />
                            <span>Mon Album</span>
                            <span className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-[11px]">
                                {totalOwnedCount}/{totalCatalogCount}
                            </span>
                        </button>

                        <button
                            id="collection-tab-vitrines"
                            type="button"
                            onClick={() => setActiveSection('vitrines')}
                            className={`inline-flex items-center gap-2 rounded-xl border-2 px-4 py-2.5 font-comic-display text-sm sm:text-base font-black uppercase tracking-wider transition cursor-pointer ${
                                activeSection === 'vitrines'
                                    ? 'border-black bg-[#facc15] text-zinc-950 shadow-[3px_3px_0_#000]'
                                    : 'border-white/10 bg-black/45 text-zinc-300 hover:border-white/25 hover:text-white'
                            }`}
                        >
                            <Sparkles className="w-4 h-4" />
                            <span>Mes Vitrines</span>
                            <span
                                className={`rounded px-1.5 py-0.5 font-mono text-[11px] ${
                                    activeSection === 'vitrines'
                                        ? 'bg-black/20 text-zinc-950'
                                        : 'bg-white/10 text-zinc-200'
                                }`}
                            >
                                {showcases.length}/{MAX_SHOWCASES_PER_USER}
                            </span>
                        </button>
                    </div>

                    {/* Sélecteur de Catalogue (Personnages | Bâtiments) + Progression & Raretés dédiées */}
                    {activeSection === 'album' && (
                        <div className="relative z-10 space-y-3.5 pt-1">
                            {/* Onglets Personnages | Bâtiments */}
                            <div
                                role="tablist"
                                aria-label="Catalogues de l'Album"
                                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-white/10 bg-black/45 p-2.5"
                            >
                                <div className="grid grid-cols-2 sm:inline-flex items-center gap-2">
                                    <button
                                        id="album-catalog-characters"
                                        type="button"
                                        role="tab"
                                        aria-selected={
                                            activeCatalog === 'character'
                                        }
                                        onClick={() =>
                                            setActiveCatalog('character')
                                        }
                                        className={`inline-flex items-center justify-center gap-2 rounded-lg border-2 px-4 py-2 font-comic-display text-sm sm:text-base font-black uppercase tracking-wider transition cursor-pointer ${
                                            activeCatalog === 'character'
                                                ? 'border-black bg-[#ec1d24] text-white shadow-[2.5px_2.5px_0_#000]'
                                                : 'border-white/10 bg-black/45 text-zinc-300 hover:border-white/25 hover:text-white'
                                        }`}
                                    >
                                        <Users className="w-4 h-4 shrink-0" />
                                        <span>Personnages</span>
                                        <span className="rounded bg-black/35 px-1.5 py-0.5 font-mono text-[11px]">
                                            {ownedCharacterCount}/
                                            {characterCards.length}
                                        </span>
                                    </button>

                                    <button
                                        id="album-catalog-buildings"
                                        type="button"
                                        role="tab"
                                        aria-selected={
                                            activeCatalog === 'building'
                                        }
                                        onClick={() =>
                                            setActiveCatalog('building')
                                        }
                                        className={`inline-flex items-center justify-center gap-2 rounded-lg border-2 px-4 py-2 font-comic-display text-sm sm:text-base font-black uppercase tracking-wider transition cursor-pointer ${
                                            activeCatalog === 'building'
                                                ? 'border-black bg-gradient-to-r from-sky-400 via-slate-200 to-amber-300 text-zinc-950 shadow-[2.5px_2.5px_0_#000]'
                                                : 'border-white/10 bg-black/45 text-zinc-300 hover:border-sky-400/40 hover:text-white'
                                        }`}
                                    >
                                        <Building2 className="w-4 h-4 shrink-0" />
                                        <span>Bâtiments</span>
                                        <span
                                            className={`rounded px-1.5 py-0.5 font-mono text-[11px] ${
                                                activeCatalog === 'building'
                                                    ? 'bg-black/20 text-zinc-950'
                                                    : 'bg-sky-500/20 text-sky-200'
                                            }`}
                                        >
                                            {ownedBuildingCount}/
                                            {buildingCards.length}
                                        </span>
                                    </button>
                                </div>

                                <div className="flex items-center justify-between sm:justify-end gap-3 px-1 font-mono text-xs">
                                    <span className="text-zinc-300">
                                        <strong className="text-white">
                                            {activeCatalogOwnedCount}
                                        </strong>{' '}
                                        / {activeCatalogCards.length}{' '}
                                        {activeCatalog === 'building'
                                            ? 'bâtiments collectés'
                                            : 'personnages collectés'}
                                    </span>
                                    <span
                                        className={`rounded-md px-2 py-0.5 font-black ${
                                            activeCatalog === 'building'
                                                ? 'bg-sky-500/20 text-sky-300 border border-sky-400/35'
                                                : 'bg-amber-400/15 text-[#facc15] border border-amber-400/30'
                                        }`}
                                    >
                                        {activeCatalogCompletionPct}%
                                    </span>
                                </div>
                            </div>

                            <div className="h-2.5 w-full rounded-full bg-black/75 border border-black overflow-hidden">
                                <div
                                    style={{
                                        width: `${activeCatalogCompletionPct}%`,
                                    }}
                                    className={`h-full rounded-full transition-all duration-500 ${
                                        activeCatalog === 'building'
                                            ? 'bg-gradient-to-r from-sky-400 via-slate-200 to-amber-400'
                                            : 'bg-gradient-to-r from-[#ec1d24] via-amber-400 to-[#facc15]'
                                    }`}
                                />
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                                {rarityStats.map(({ rarity, owned, total }) => {
                                    const meta = RARITY_METADATA[rarity];
                                    return (
                                        <button
                                            key={rarity}
                                            type="button"
                                            onClick={() =>
                                                setRarityFilter((prev) =>
                                                    prev === rarity
                                                        ? 'all'
                                                        : rarity
                                                )
                                            }
                                            className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                                                rarityFilter === rarity
                                                    ? 'border-[#facc15] bg-[#ec1d24]/20'
                                                    : 'border-white/[0.06] bg-black/35 hover:bg-white/[0.05]'
                                            }`}
                                        >
                                            <span
                                                className={`font-comic-display text-xs font-bold tracking-wider ${meta.colorText}`}
                                            >
                                                {meta.label}
                                            </span>
                                            <span className="font-mono text-xs font-bold text-white">
                                                {owned}
                                                <span className="text-zinc-500">
                                                    /{total}
                                                </span>
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </section>

                {/* =========================================================
                    ONGLET « MES VITRINES » — GALERIE D'EXPOSITION MARVEL
                   ========================================================= */}
                {activeSection === 'vitrines' && (
                    <section id="vitrines-gallery-section" className="space-y-6">
                        {feedback && (
                            <div
                                className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs sm:text-sm font-semibold ${
                                    feedback.type === 'success'
                                        ? 'border-sky-400/45 bg-sky-950/50 text-sky-200'
                                        : 'border-red-400/45 bg-red-950/50 text-red-200'
                                }`}
                            >
                                <span>{feedback.text}</span>
                                <button
                                    type="button"
                                    onClick={() => setFeedback(null)}
                                    className="font-mono text-xs underline opacity-80 hover:opacity-100 cursor-pointer"
                                >
                                    OK
                                </button>
                            </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl surface-comic-panel px-5 py-4">
                            <div className="space-y-0.5">
                                <p className="font-comic-display text-lg font-black uppercase tracking-wide text-white">
                                    Studio Vitrine • Expose tes cartes favorites
                                </p>
                                <p className="text-xs text-zinc-400">
                                    Crée jusqu’à {MAX_SHOWCASES_PER_USER}{' '}
                                    vitrines personnalisées (Podium, Vedette #1,
                                    Frise Saga, Équipe Héros, Duel VS, Mur
                                    Collector). Elles s’affichent aussi sur ton
                                    profil public dans l’annuaire{' '}
                                    <Link
                                        href="/players"
                                        className="font-bold text-[#facc15] hover:underline"
                                    >
                                        Joueurs
                                    </Link>
                                    .
                                </p>
                            </div>

                            {showcases.length < MAX_SHOWCASES_PER_USER && (
                                <button
                                    type="button"
                                    onClick={handleOpenNewShowcase}
                                    className="inline-flex items-center gap-2 rounded-xl border-2 border-black bg-[#facc15] hover:bg-yellow-300 px-4 py-2.5 font-comic-display text-sm font-black uppercase tracking-wider text-zinc-950 shadow-[3px_3px_0_#000] transition cursor-pointer"
                                >
                                    <Plus className="h-4 w-4" />
                                    <span>Créer une Vitrine</span>
                                </button>
                            )}
                        </div>

                        {showcases.length === 0 ? (
                            <div className="surface-vault rounded-2xl border-2 border-dashed border-white/20 p-10 sm:p-14 text-center space-y-4">
                                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-black bg-[#facc15] text-zinc-950 shadow-[4px_4px_0_#000]">
                                    <Sparkles className="h-7 w-7" />
                                </div>
                                <div className="space-y-1.5 max-w-md mx-auto">
                                    <h2 className="font-comic-display italic text-2xl font-black uppercase text-white">
                                        Aucune vitrine exposée pour l’instant
                                    </h2>
                                    <p className="text-xs sm:text-sm text-zinc-400">
                                        Monte ton Podium Top 3, mets une Mythique
                                        en Vedette #1, assemble ton Équipe
                                        Avengers ou lance un Duel VS !
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleOpenNewShowcase}
                                    className="inline-flex items-center gap-2 rounded-xl border-2 border-black bg-[#ec1d24] hover:bg-red-500 px-6 py-3 font-comic-display text-base font-black uppercase tracking-wider text-white shadow-[4px_4px_0_#000] transition cursor-pointer"
                                >
                                    <Plus className="h-5 w-5" />
                                    <span>Créer ma première Vitrine</span>
                                </button>
                            </div>
                        ) : (
                            <div className="space-y-6">
                                {showcases.map((sc, idx) => (
                                    <ShowcaseLayoutDisplay
                                        key={sc.id}
                                        showcase={sc}
                                        cardById={cardById}
                                        ownedMap={ownedCharactersMap}
                                        editable
                                        canMoveUp={idx > 0}
                                        canMoveDown={idx < showcases.length - 1}
                                        onEdit={handleEditShowcase}
                                        onDelete={(target) =>
                                            void handleDeleteShowcase(target)
                                        }
                                        onMoveUp={(target) =>
                                            void handleMoveShowcase(target, -1)
                                        }
                                        onMoveDown={(target) =>
                                            void handleMoveShowcase(target, 1)
                                        }
                                        onInspectCard={(c) =>
                                            setInspectedCard(c)
                                        }
                                    />
                                ))}
                            </div>
                        )}
                    </section>
                )}

                {/* =========================================================
                    ATELIER DE FORGE SÉLECTIVE PAR RARETÉ (CHOIX LIBRE)
                   ========================================================= */}
                {activeSection === 'album' && isForgeExpanded && (
                    <section
                        id="selective-forge-panel"
                        aria-label="Atelier de Forge sélective par rareté"
                        className="relative overflow-hidden rounded-2xl surface-comic-panel p-5 sm:p-6 space-y-4"
                    >
                        <div className="pointer-events-none absolute inset-0 bg-comic-halftone-gold opacity-35" />

                        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-b border-white/10 pb-3.5">
                            <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="-skew-x-6 border-2 border-black bg-[#facc15] px-2.5 py-0.5 font-comic-display text-xs font-black tracking-wider text-black shadow-[2px_2px_0_#000000]">
                                        FORGE SÉLECTIVE DES DOUBLONS
                                    </span>
                                    <span className="font-mono text-[11px] font-bold text-sky-300">
                                        1 exemplaire conservé dans l&apos;album
                                    </span>
                                </div>
                                <p className="text-xs sm:text-sm text-zinc-300">
                                    Choisis exactement quelles raretés de
                                    doublons forger en Crédits S.H.I.E.L.D. Les
                                    raretés décochées restent intactes pour tes
                                    échanges !
                                </p>
                            </div>

                            {/* Raccourcis tactiques en 1 clic */}
                            <div className="flex flex-wrap items-center gap-1.5">
                                {FORGE_PRESETS.map((preset) => {
                                    const active = matchesPreset(
                                        preset.rarities
                                    );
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
                                                    ? 'border-black bg-[#facc15] text-zinc-950 shadow-[2px_2px_0_#000000]'
                                                    : 'border-white/15 bg-black/55 text-zinc-300 hover:border-amber-300/50 hover:text-white'
                                            }`}
                                        >
                                            {preset.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Grille interactive des 5 Raretés cochables indépendamment */}
                        <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                            {duplicateStatsByRarity.map(
                                ({
                                    rarity,
                                    duplicateCopies,
                                    credits,
                                    unitValue,
                                }) => {
                                    const meta = RARITY_METADATA[rarity];
                                    const isSelected =
                                        selectedForgeSet.has(rarity);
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
                                            className={`group relative flex flex-col justify-between rounded-xl border-2 p-3.5 text-left transition cursor-pointer ${
                                                isSelected
                                                    ? 'border-amber-400 bg-gradient-to-b from-amber-500/[0.16] via-[#131826] to-[#080b12] shadow-[3px_3px_0_#000000]'
                                                    : 'border-black bg-black/55 opacity-75 hover:opacity-100 hover:border-white/25'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-2">
                                                    <span
                                                        className={`flex h-5 w-5 items-center justify-center rounded border ${
                                                            isSelected
                                                                ? 'border-black bg-amber-400 text-zinc-950'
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

                                            <div className="mt-3 flex items-end justify-between gap-2 border-t border-white/10 pt-2.5">
                                                <div>
                                                    <div
                                                        className={`font-mono text-sm font-black ${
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
                                                                        ? 'text-amber-300'
                                                                        : 'text-zinc-500'
                                                                }
                                                            >
                                                                {hasDupes
                                                                    ? 'À forger'
                                                                    : 'Aucun doublon'}
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1 text-sky-300">
                                                                <Lock className="w-2.5 h-2.5" />
                                                                Conservé
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>

                                                <span
                                                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-xs font-black ${
                                                        isSelected && hasDupes
                                                            ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                                                            : 'bg-white/[0.04] text-zinc-500'
                                                    }`}
                                                >
                                                    <Coins className="w-3 h-3" />
                                                    +{credits}
                                                </span>
                                            </div>
                                        </button>
                                    );
                                }
                            )}
                        </div>

                        {/* Barre de récapitulatif & bouton d'exécution de la Forge */}
                        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border-2 border-black bg-[#070a11]/95 px-4 py-3.5 shadow-[3px_3px_0_#000000]">
                            <div className="space-y-0.5 text-xs sm:text-sm">
                                {selectedForgeRarities.length === 0 ? (
                                    <p className="font-semibold text-zinc-400">
                                        Aucune rareté sélectionnée — coche une
                                        ou plusieurs raretés ci-dessus pour
                                        préparer la forge.
                                    </p>
                                ) : forgeSelectionSummary.forgedDuplicates ===
                                  0 ? (
                                    <p className="font-semibold text-zinc-400">
                                        Tu n&apos;as aucun doublon dans les
                                        raretés cochées actuellement.
                                    </p>
                                ) : (
                                    <p className="text-zinc-200">
                                        Prêt à forger :{' '}
                                        <strong className="text-amber-300">
                                            {
                                                forgeSelectionSummary.forgedDuplicates
                                            }{' '}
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
                                            <span className="ml-2 inline-flex items-center gap-1 text-sky-300 font-semibold">
                                                •{' '}
                                                <Lock className="w-3 h-3 shrink-0" />
                                                {
                                                    forgeSelectionSummary.keptDuplicates
                                                }{' '}
                                                conservé(s) (
                                                {forgeSelectionSummary.keptRarityLabels.join(
                                                    ', '
                                                )}
                                                )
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
                                className="shrink-0 inline-flex items-center justify-center gap-2.5 rounded-xl border-2 border-black bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-40 disabled:cursor-not-allowed px-5 py-3 font-comic-display text-base font-black tracking-wider text-zinc-950 shadow-[3px_3px_0_#000000] transition cursor-pointer"
                            >
                                <Recycle className="w-4 h-4" />
                                <span>
                                    {recycling
                                        ? 'Forge en cours…'
                                        : forgeSelectionSummary.forgedDuplicates >
                                            0
                                          ? `Forger ${forgeSelectionSummary.forgedDuplicates} doublon(s)`
                                          : 'Forger la sélection'}
                                </span>
                                <span className="inline-flex items-center gap-1 rounded-md bg-black/20 px-2 py-0.5 font-mono text-xs font-black">
                                    <Coins className="w-3.5 h-3.5" />+
                                    {forgeSelectionSummary.forgedCredits}
                                </span>
                            </button>
                        </div>
                    </section>
                )}

                {activeSection === 'album' && (
                    <>
                        {feedback && (
                            <div
                                className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
                                    feedback.type === 'error'
                                        ? 'border-red-500/40 bg-red-950/60 text-red-200'
                                        : 'border-sky-500/40 bg-sky-950/60 text-sky-200'
                                }`}
                            >
                                {feedback.type === 'error' ? (
                                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                                ) : (
                                    <Trophy className="w-4 h-4 text-[#facc15] shrink-0" />
                                )}
                                <span>{feedback.text}</span>
                            </div>
                        )}

                        {/* Barre tactique de recherche, filtres et tri */}
                        <section className="flex flex-col lg:flex-row lg:items-center gap-3 rounded-2xl surface-comic-panel p-3.5 sm:p-4">
                            <div className="relative flex-1 min-w-0 sm:min-w-[220px]">
                                <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                <input
                                    id="collection-search-input"
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) =>
                                        setSearchQuery(e.target.value)
                                    }
                                    placeholder={
                                        activeCatalog === 'building'
                                            ? 'Rechercher un lieu, QG ou bâtiment Marvel...'
                                            : 'Rechercher un héros, vilain ou identité secrète...'
                                    }
                                    className="w-full rounded-xl border border-white/10 bg-black/50 pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#facc15] focus:outline-none"
                                />
                            </div>

                            {/* Filtre de possession */}
                            <div className="grid grid-cols-4 sm:flex sm:flex-wrap items-center gap-1 sm:gap-1.5 rounded-xl border border-white/[0.08] bg-black/40 p-1">
                                {(
                                    [
                                        { id: 'all', label: 'Toutes' },
                                        { id: 'owned', label: 'Possédées' },
                                        { id: 'missing', label: 'Manquantes' },
                                        { id: 'duplicates', label: 'Doublons' },
                                    ] as const
                                ).map((tab) => (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() =>
                                            setOwnershipFilter(tab.id)
                                        }
                                        className={`rounded-lg px-1.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold text-center truncate transition cursor-pointer ${
                                            ownershipFilter === tab.id
                                                ? 'bg-[#ec1d24] text-white shadow'
                                                : 'text-zinc-400 hover:text-white'
                                        }`}
                                    >
                                        {tab.label}
                                    </button>
                                ))}
                            </div>

                            {/* Sélecteurs Rareté, Alignement & Tri */}
                            <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2">
                                <select
                                    id="collection-rarity-select"
                                    value={rarityFilter}
                                    onChange={(e) =>
                                        setRarityFilter(
                                            e.target.value as
                                                | 'all'
                                                | CardRarity
                                        )
                                    }
                                    className="w-full sm:w-auto rounded-xl border border-white/10 bg-black/50 px-2.5 sm:px-3 py-2.5 text-xs font-semibold text-zinc-200 focus:border-[#facc15] focus:outline-none"
                                >
                                    <option value="all">Toutes raretés</option>
                                    <option value="common">Commune</option>
                                    <option value="rare">Rare</option>
                                    <option value="epic">Épique</option>
                                    <option value="legendary">Légendaire</option>
                                    <option value="mythic">Mythique</option>
                                </select>

                                <select
                                    id="collection-alignment-select"
                                    value={alignmentFilter}
                                    onChange={(e) =>
                                        setAlignmentFilter(
                                            e.target.value as AlignmentFilter
                                        )
                                    }
                                    className="w-full sm:w-auto rounded-xl border border-white/10 bg-black/50 px-2.5 sm:px-3 py-2.5 text-xs font-semibold text-zinc-200 focus:border-[#facc15] focus:outline-none"
                                >
                                    <option value="all">
                                        Tous alignements
                                    </option>
                                    <option value="good">Héros</option>
                                    <option value="bad">Vilains</option>
                                    <option value="neutral">Neutre</option>
                                </select>

                                <div className="relative flex items-center w-full sm:w-auto">
                                    <ArrowUpDown className="w-3.5 h-3.5 text-zinc-400 absolute left-3 pointer-events-none" />
                                    <select
                                        id="collection-sort-select"
                                        value={sortMode}
                                        onChange={(e) =>
                                            setSortMode(
                                                e.target.value as SortMode
                                            )
                                        }
                                        className="w-full sm:w-auto rounded-xl border border-white/10 bg-black/50 pl-8 pr-3 py-2.5 text-xs font-semibold text-zinc-200 focus:border-[#facc15] focus:outline-none"
                                    >
                                        <option value="id">Numéro #</option>
                                        <option value="ovr">
                                            Puissance OVR
                                        </option>
                                        <option value="rarity">Rareté</option>
                                        <option value="name">Nom A–Z</option>
                                    </select>
                                </div>
                            </div>
                        </section>

                        {/* Grille de cartes de l'Album */}
                        {loading ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
                                {Array.from({ length: 10 }).map((_, i) => (
                                    <div
                                        key={i}
                                        className="h-[372px] rounded-2xl border border-white/[0.06] bg-white/[0.03] animate-pulse"
                                    />
                                ))}
                            </div>
                        ) : activeCatalog === 'building' &&
                          buildingCards.length === 0 ? (
                            <div className="rounded-2xl border border-sky-400/25 surface-vault p-10 sm:p-14 text-center space-y-4">
                                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-black bg-gradient-to-br from-sky-400 via-slate-200 to-amber-300 text-zinc-950 shadow-[4px_4px_0_#000]">
                                    <Building2 className="h-7 w-7" />
                                </div>
                                <div className="space-y-1.5 max-w-md mx-auto">
                                    <p className="font-comic-display italic text-2xl font-black uppercase text-white">
                                        Catalogue Bâtiments en préparation
                                    </p>
                                    <p className="text-xs sm:text-sm text-zinc-400">
                                        Aucun lieu ni bâtiment Marvel n&apos;est
                                        encore répertorié dans l&apos;album.
                                        Dès qu&apos;ils seront ajoutés, tu
                                        pourras les collectionner ici et dans le
                                        Booster Lieux &amp; Bâtiments.
                                    </p>
                                </div>
                                <Link
                                    href="/boosters/special"
                                    className="inline-flex items-center gap-2 rounded-xl border-2 border-black bg-gradient-to-r from-sky-400 via-slate-200 to-amber-300 hover:brightness-105 px-5 py-2.5 font-comic-display text-sm font-black uppercase tracking-wider text-zinc-950 shadow-[3px_3px_0_#000] transition"
                                >
                                    <Building2 className="w-4 h-4" />
                                    <span>Voir le Booster Bâtiments</span>
                                </Link>
                            </div>
                        ) : filteredCards.length === 0 ? (
                            <div className="rounded-2xl border border-white/10 surface-vault p-12 text-center space-y-2">
                                <p className="font-comic-display text-xl font-bold text-white">
                                    {activeCatalog === 'building'
                                        ? 'Aucun bâtiment Marvel trouvé'
                                        : 'Aucun dossier Marvel trouvé'}
                                </p>
                                <p className="text-xs text-zinc-400">
                                    Modifie tes filtres ou ouvre de nouveaux
                                    boosters pour enrichir ton classeur.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-6">
                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
                                    {visibleFilteredCards.map((card) => {
                                        const qty =
                                            activeOwnedMap.get(card.id) || 0;
                                        const isUnlocked = qty > 0;
                                        return (
                                            <MarvelCard
                                                key={`${activeCatalog}-${card.id}`}
                                                card={card}
                                                quantity={
                                                    isUnlocked ? qty : undefined
                                                }
                                                locked={!isUnlocked}
                                                recycling={recycling}
                                                onSelect={
                                                    isUnlocked
                                                        ? handleSelectCard
                                                        : undefined
                                                }
                                                onRecycleOne={
                                                    qty > 1
                                                        ? handleRecycleOneCard
                                                        : undefined
                                                }
                                            />
                                        );
                                    })}
                                </div>

                                {hasMoreFilteredCards && (
                                    <div
                                        ref={collectionLoadMoreRef}
                                        className="flex justify-center pt-2"
                                    >
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setCollectionRenderBatch(
                                                    (prev) => ({
                                                        key: collectionRenderKey,
                                                        count:
                                                            (prev.key ===
                                                            collectionRenderKey
                                                                ? prev.count
                                                                : 40) + 40,
                                                    })
                                                )
                                            }
                                            className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-5 py-2.5 font-comic-display text-sm font-black uppercase tracking-wider text-emerald-200 transition cursor-pointer"
                                        >
                                            Afficher plus de cartes (
                                            {filteredCards.length -
                                                visibleFilteredCards.length}{' '}
                                            restantes)
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </>
                )}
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

            <ShowcaseStudioModal
                isOpen={studioOpen}
                editingShowcase={editingShowcase}
                ownedCards={ownedCards}
                saving={savingShowcase}
                errorMsg={studioError}
                onClose={() => {
                    setStudioOpen(false);
                    setEditingShowcase(null);
                    setStudioError(null);
                }}
                onSave={(payload) => void handleSaveShowcase(payload)}
            />
        </div>
    );
}