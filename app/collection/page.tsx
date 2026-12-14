'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { Navbar } from '@/components/ui/Navbar';
import { MarvelCard, computeCardOvr } from '@/components/cards/MarvelCard';
import { CardDetailModal } from '@/components/cards/CardDetailModal';
import { remapDuplicateCardId } from '@/lib/legacy-card-map';
import {
    MARVEL_CATALOG,
    normalizeMarvelCard,
} from '@/lib/marvel-catalog';
import {
    RARITY_METADATA,
    RECYCLE_VALUES,
} from '@/services/tcg-config';
import {
    PRE_DOOMSDAY_MAX_CARD_ID,
    filterReleasedCards,
    isDoomsdayLiveAt,
} from '@/lib/doomsday-event';
import {
    CardRarity,
    MarvelCard as MarvelCardType,
    PlayerProfile,
} from '@/types/tcg';
import {
    AlertCircle,
    ArrowLeftRight,
    ArrowUpDown,
    Check,
    ChevronDown,
    ChevronUp,
    Coins,
    Flame,
    Lock,
    Recycle,
    Search,
    Trophy,
} from 'lucide-react';

type OwnershipFilter = 'all' | 'owned' | 'missing' | 'duplicates';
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

    const [profile, setProfile] = useState<PlayerProfile | null>(null);
    const [demoCredits, setDemoCredits] = useState<number>(1250);
    const [allCards, setAllCards] = useState<MarvelCardType[]>(() =>
        supabaseReady ? [] : MARVEL_CATALOG
    );
    const [ownedMap, setOwnedMap] = useState<Map<number, number>>(() =>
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
                  [388, 1], // God Emperor Doom (#388)
                  [390, 1], // US Agent (#390)
              ])
    );
    const [loading, setLoading] = useState<boolean>(supabaseReady);
    const [recycling, setRecycling] = useState(false);
    const previewOffline = !supabaseReady;

    // État de la Forge sélective multi-raretés
    const [selectedForgeRarities, setSelectedForgeRarities] = useState<
        CardRarity[]
    >(() => [...FORGE_RARITY_ORDER]);
    const [isForgeExpanded, setIsForgeExpanded] = useState<boolean>(true);

    const [searchQuery, setSearchQuery] = useState('');
    const [rarityFilter, setRarityFilter] = useState<'all' | CardRarity>('all');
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

            const [apiRes, { data: prof }, { data: initialInv }] =
                await Promise.all([
                    fetch('/api/cards', { cache: 'no-store' }).catch(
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
                ]);

            if (prof) setProfile(prof as PlayerProfile);

            let liveCards: MarvelCardType[] = [];
            if (apiRes && apiRes.ok) {
                const apiJson = (await apiRes.json()) as {
                    cards?: MarvelCardType[];
                };
                if (Array.isArray(apiJson.cards) && apiJson.cards.length > 0) {
                    liveCards = apiJson.cards.map((c) => normalizeMarvelCard(c));
                }
            }

            if (liveCards.length === 0) {
                const isUnlockedNow = isDoomsdayLiveAt(Date.now());
                let directQuery = supabase
                    .from('cards')
                    .select('*')
                    .order('id', { ascending: true });
                if (!isUnlockedNow) {
                    directQuery = directQuery.lte(
                        'id',
                        PRE_DOOMSDAY_MAX_CARD_ID
                    );
                }
                const { data: cardsData } = await directQuery.range(0, 4999);

                if (cardsData && cardsData.length > 0) {
                    liveCards = filterReleasedCards(
                        (cardsData as MarvelCardType[]).map((c) =>
                            normalizeMarvelCard(c)
                        ),
                        isUnlockedNow
                    );
                } else {
                    await fetch('/api/sync-catalog', {
                        method: 'POST',
                    }).catch(() => undefined);

                    let syncedQuery = supabase
                        .from('cards')
                        .select('*')
                        .order('id', { ascending: true });
                    if (!isUnlockedNow) {
                        syncedQuery = syncedQuery.lte(
                            'id',
                            PRE_DOOMSDAY_MAX_CARD_ID
                        );
                    }
                    const { data: syncedCards } = await syncedQuery.range(
                        0,
                        4999
                    );

                    if (syncedCards) {
                        liveCards = filterReleasedCards(
                            (syncedCards as MarvelCardType[]).map((c) =>
                                normalizeMarvelCard(c)
                            ),
                            isUnlockedNow
                        );
                    }
                }
            }

            setAllCards(liveCards);
            const validIds = new Set(liveCards.map((c) => c.id));

            const map = new Map<number, number>();
            for (const row of initialInv || []) {
                if (row.quantity <= 0) continue;
                if (
                    row.card_id > PRE_DOOMSDAY_MAX_CARD_ID &&
                    !validIds.has(row.card_id)
                ) {
                    continue;
                }
                const resolvedId = remapDuplicateCardId(row.card_id, validIds);
                if (validIds.has(resolvedId)) {
                    map.set(
                        resolvedId,
                        (map.get(resolvedId) || 0) + row.quantity
                    );
                }
            }
            setOwnedMap(map);
        } finally {
            setLoading(false);
        }
    }, [router]);

    useEffect(() => {
        if (!supabaseReady) return;
        void fetchRemoteCollection();
    }, [supabaseReady, fetchRemoteCollection]);

    const duplicateCount = useMemo(() => {
        let count = 0;
        for (const qty of ownedMap.values()) {
            if (qty > 1) count += qty - 1;
        }
        return count;
    }, [ownedMap]);

    /** Répartition détaillée des doublons et crédits par rareté pour la Forge sélective */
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

        for (const card of allCards) {
            const qty = ownedMap.get(card.id) || 0;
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
    }, [allCards, ownedMap]);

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

    const rarityStats = useMemo(() => {
        return FORGE_RARITY_ORDER.map((rar) => {
            const total = allCards.filter((c) => c.rarity === rar).length;
            const owned = allCards.filter(
                (c) => c.rarity === rar && (ownedMap.get(c.id) || 0) > 0
            ).length;
            return { rarity: rar, owned, total };
        });
    }, [allCards, ownedMap]);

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
        raritiesToForge?: CardRarity[]
    ) {
        setFeedback(null);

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
                const currentQty = ownedMap.get(cardId) || 0;
                const cardObj = allCards.find((c) => c.id === cardId);
                if (currentQty <= 1 || !cardObj) return;

                const gain = RECYCLE_VALUES[cardObj.rarity];
                setOwnedMap((prev) => {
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
                const nextMap = new Map(ownedMap);

                for (const card of allCards) {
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

                setOwnedMap(nextMap);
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
                    ? { mode: 'single', cardId }
                    : {
                          mode: 'by-rarities',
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

            const rarityTag = labelsBefore ? ` [${labelsBefore}]` : '';
            const keptTag =
                keptBefore > 0
                    ? ` (${keptBefore} doublon(s) des autres raretés conservé(s))`
                    : '';

            setFeedback({
                type: 'success',
                text: `${data.recycledCount} doublon(s) forgé(s)${rarityTag} pour +${data.earnedCredits} crédits S.H.I.E.L.D. !${keptTag}`,
            });
            setLoading(true);
            await fetchRemoteCollection();
        } finally {
            setRecycling(false);
        }
    }

    const filteredCards = useMemo(() => {
        const list = allCards.filter((card) => {
            const qty = ownedMap.get(card.id) || 0;
            const isOwned = qty > 0;

            if (ownershipFilter === 'owned' && !isOwned) return false;
            if (ownershipFilter === 'missing' && isOwned) return false;
            if (ownershipFilter === 'duplicates' && qty <= 1) return false;
            if (rarityFilter !== 'all' && card.rarity !== rarityFilter)
                return false;
            if (searchQuery.trim()) {
                const q = searchQuery.trim().toLowerCase();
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
        allCards,
        ownedMap,
        ownershipFilter,
        rarityFilter,
        searchQuery,
        sortMode,
    ]);

    const completionPct =
        allCards.length > 0
            ? Math.min(100, Math.round((ownedMap.size / allCards.length) * 100))
            : 0;

    return (
        <div className="min-h-screen bg-[#040906] text-zinc-100">
            <Navbar
                isLoggedIn={Boolean(profile) || previewOffline}
                username={
                    profile?.username ?? (previewOffline ? 'Agent_Doom' : null)
                }
                credits={
                    profile?.credits ?? (previewOffline ? demoCredits : null)
                }
            />

            <main className="mx-auto max-w-7xl px-4 py-8 space-y-6">
                {previewOffline && (
                    <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/40 px-4 py-3 text-xs sm:text-sm text-emerald-200">
                        Aperçu du classeur collector & de la Forge multi-raretés
                        (variables Supabase non configurées sur cet
                        environnement). Tu peux tester la sélection de raretés à
                        forger en direct ci-dessous !
                    </div>
                )}

                {/* En-tête de l'Album Collector */}
                <section className="relative overflow-hidden rounded-2xl border-2 border-black surface-vault p-6 sm:p-7 shadow-[6px_6px_0_#000000] space-y-5">
                    <div className="pointer-events-none absolute inset-0 bg-comic-halftone opacity-35" />

                    <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
                        <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="marvel-brick px-2 py-0.5 text-xs">
                                    MARVEL
                                </span>
                                <span className="doomsday-brick rounded-[3px] px-2 py-0.5 text-[10px]">
                                    DOOMSDAY
                                </span>
                                <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-300/85">
                                    CLASSEUR OFFICIEL • 16 DÉCEMBRE
                                </span>
                            </div>
                            <h1 className="font-comic-display italic text-3xl sm:text-4xl font-black text-white leading-none comic-text-outline">
                                ALBUM COLLECTOR & FORGE MARVEL
                            </h1>
                            <p className="text-sm text-zinc-300">
                                {ownedMap.size} / {allCards.length} personnages
                                uniques débloqués ({completionPct}%) •{' '}
                                <strong className="text-[#a3e635]">
                                    {duplicateCount} doublon(s)
                                </strong>{' '}
                                en réserve
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            <Link
                                href="/trades"
                                className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-black bg-[#16a34a] hover:bg-[#22c55e] px-4 py-3 font-comic-display text-sm sm:text-base font-black uppercase tracking-wider text-white shadow-[3px_3px_0_#000000] transition"
                            >
                                <ArrowLeftRight className="w-4 h-4 text-[#ecfccb]" />
                                <span>Échanger mes doublons</span>
                            </Link>

                            <button
                                id="toggle-selective-forge-btn"
                                type="button"
                                onClick={() =>
                                    setIsForgeExpanded((prev) => !prev)
                                }
                                className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-black bg-amber-400 hover:bg-amber-300 px-4 py-3 font-comic-display text-sm sm:text-base font-black uppercase tracking-wider text-zinc-950 shadow-[3px_3px_0_#000000] transition cursor-pointer"
                            >
                                <Flame className="w-4 h-4" />
                                <span>
                                    Atelier de Forge ({duplicateCount})
                                </span>
                                {isForgeExpanded ? (
                                    <ChevronUp className="w-4 h-4" />
                                ) : (
                                    <ChevronDown className="w-4 h-4" />
                                )}
                            </button>
                        </div>
                    </div>

                    {/* Barre de progression globale & compteurs par rareté */}
                    <div className="relative z-10 space-y-3 pt-1">
                        <div className="h-2.5 w-full rounded-full bg-black/75 border border-black overflow-hidden">
                            <div
                                style={{ width: `${completionPct}%` }}
                                className="h-full rounded-full bg-gradient-to-r from-[#15803d] via-[#22c55e] to-[#a3e635] transition-all duration-500"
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
                                                prev === rarity ? 'all' : rarity
                                            )
                                        }
                                        className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                                            rarityFilter === rarity
                                                ? 'border-emerald-400/60 bg-emerald-500/[0.14]'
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
                </section>

                {/* =========================================================
                    ATELIER DE FORGE SÉLECTIVE PAR RARETÉ (CHOIX LIBRE)
                   ========================================================= */}
                {isForgeExpanded && (
                    <section
                        id="selective-forge-panel"
                        aria-label="Atelier de Forge sélective par rareté"
                        className="relative overflow-hidden rounded-2xl surface-comic-doom p-5 sm:p-6 space-y-4"
                    >
                        <div className="pointer-events-none absolute inset-0 bg-comic-halftone-doom opacity-30" />

                        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-b border-emerald-500/20 pb-3.5">
                            <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="-skew-x-6 border-2 border-black bg-amber-400 px-2.5 py-0.5 font-comic-display text-xs font-black tracking-wider text-black shadow-[2px_2px_0_#000000]">
                                        FORGE SÉLECTIVE DES DOUBLONS
                                    </span>
                                    <span className="font-mono text-[11px] font-bold text-emerald-300">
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
                                                    ? 'border-black bg-[#a3e635] text-zinc-950 shadow-[2px_2px_0_#000000]'
                                                    : 'border-white/15 bg-black/55 text-zinc-300 hover:border-emerald-400/50 hover:text-white'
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
                                                    ? 'border-amber-400 bg-gradient-to-b from-amber-500/[0.16] via-[#0c1d13] to-[#050c08] shadow-[3px_3px_0_#000000]'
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
                                                            <span className="inline-flex items-center gap-1 text-emerald-300">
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
                        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border-2 border-black bg-[#040a06]/90 px-4 py-3.5 shadow-[3px_3px_0_#000000]">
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
                                            <span className="ml-2 inline-flex items-center gap-1 text-emerald-300 font-semibold">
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

                {feedback && (
                    <div
                        className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
                            feedback.type === 'error'
                                ? 'border-red-500/40 bg-red-950/60 text-red-200'
                                : 'border-emerald-500/40 bg-emerald-950/60 text-emerald-200'
                        }`}
                    >
                        {feedback.type === 'error' ? (
                            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                        ) : (
                            <Trophy className="w-4 h-4 text-emerald-400 shrink-0" />
                        )}
                        <span>{feedback.text}</span>
                    </div>
                )}

                {/* Barre tactique de recherche, filtres et tri */}
                <section className="flex flex-col lg:flex-row lg:items-center gap-3 rounded-2xl border border-emerald-500/15 surface-vault p-3.5 sm:p-4">
                    <div className="relative flex-1 min-w-0 sm:min-w-[220px]">
                        <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                            id="collection-search-input"
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Rechercher un héros, vilain ou identité secrète..."
                            className="w-full rounded-xl border border-white/10 bg-black/50 pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#22c55e] focus:outline-none"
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
                                onClick={() => setOwnershipFilter(tab.id)}
                                className={`rounded-lg px-1.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold text-center truncate transition cursor-pointer ${
                                    ownershipFilter === tab.id
                                        ? 'bg-[#16a34a] text-white shadow'
                                        : 'text-zinc-400 hover:text-white'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {/* Sélecteur Rareté & Tri */}
                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
                        <select
                            id="collection-rarity-select"
                            value={rarityFilter}
                            onChange={(e) =>
                                setRarityFilter(
                                    e.target.value as 'all' | CardRarity
                                )
                            }
                            className="w-full sm:w-auto rounded-xl border border-white/10 bg-black/50 px-3 py-2.5 text-xs font-semibold text-zinc-200 focus:border-[#22c55e] focus:outline-none"
                        >
                            <option value="all">Toutes raretés</option>
                            <option value="common">Commune</option>
                            <option value="rare">Rare</option>
                            <option value="epic">Épique</option>
                            <option value="legendary">Légendaire</option>
                            <option value="mythic">Mythique</option>
                        </select>

                        <div className="relative flex items-center w-full sm:w-auto">
                            <ArrowUpDown className="w-3.5 h-3.5 text-zinc-400 absolute left-3 pointer-events-none" />
                            <select
                                id="collection-sort-select"
                                value={sortMode}
                                onChange={(e) =>
                                    setSortMode(e.target.value as SortMode)
                                }
                                className="w-full sm:w-auto rounded-xl border border-white/10 bg-black/50 pl-8 pr-3 py-2.5 text-xs font-semibold text-zinc-200 focus:border-[#22c55e] focus:outline-none"
                            >
                                <option value="id">Numéro #</option>
                                <option value="ovr">Puissance OVR</option>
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
                ) : filteredCards.length === 0 ? (
                    <div className="rounded-2xl border border-white/10 surface-vault p-12 text-center space-y-2">
                        <p className="font-comic-display text-xl font-bold text-white">
                            Aucun dossier Marvel trouvé
                        </p>
                        <p className="text-xs text-zinc-400">
                            Modifie tes filtres ou ouvre de nouveaux boosters
                            pour enrichir ton classeur.
                        </p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
                        {filteredCards.map((card) => {
                            const qty = ownedMap.get(card.id) || 0;
                            const isUnlocked = qty > 0;
                            return (
                                <MarvelCard
                                    key={card.id}
                                    card={card}
                                    quantity={isUnlocked ? qty : undefined}
                                    locked={!isUnlocked}
                                    recycling={recycling}
                                    onSelect={
                                        isUnlocked
                                            ? (c) => setInspectedCard(c)
                                            : undefined
                                    }
                                    onRecycleOne={
                                        qty > 1
                                            ? (id) =>
                                                  void handleRecycle(
                                                      'single',
                                                      id
                                                  )
                                            : undefined
                                    }
                                />
                            );
                        })}
                    </div>
                )}
            </main>

            <CardDetailModal
                card={inspectedCard}
                quantity={
                    inspectedCard ? ownedMap.get(inspectedCard.id) || 0 : 0
                }
                onClose={() => setInspectedCard(null)}
                recycling={recycling}
                onRecycleOne={
                    inspectedCard &&
                    (ownedMap.get(inspectedCard.id) || 0) > 1
                        ? (id) => void handleRecycle('single', id)
                        : undefined
                }
            />
        </div>
    );
}