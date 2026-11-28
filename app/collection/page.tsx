'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { Navbar } from '@/components/ui/Navbar';
import { MarvelCard, computeCardOvr } from '@/components/cards/MarvelCard';
import { CardDetailModal } from '@/components/cards/CardDetailModal';
import {
    MAX_OFFICIAL_CARD_ID,
    remapDuplicateCardId,
} from '@/lib/legacy-card-map';
import {
    MARVEL_CATALOG,
    resolveMarvelCardImage,
} from '@/lib/marvel-catalog';
import {
    RARITY_METADATA,
    RECYCLE_VALUES,
} from '@/services/tcg-config';
import {
    CardRarity,
    MarvelCard as MarvelCardType,
    PlayerProfile,
} from '@/types/tcg';
import { ArrowLeftRight, ArrowUpDown, Coins, Recycle, Search, Trophy } from 'lucide-react';

type OwnershipFilter = 'all' | 'owned' | 'missing' | 'duplicates';
type SortMode = 'id' | 'ovr' | 'rarity' | 'name';

export default function CollectionPage() {
    const router = useRouter();
    const supabaseReady = isSupabaseConfigured();

    const [profile, setProfile] = useState<PlayerProfile | null>(null);
    const [allCards, setAllCards] = useState<MarvelCardType[]>(() =>
        supabaseReady ? [] : MARVEL_CATALOG
    );
    const [ownedMap, setOwnedMap] = useState<Map<number, number>>(() =>
        supabaseReady
            ? new Map()
            : new Map<number, number>([
                  [335, 2], // Thor (#335)
                  [265, 1], // Phoenix (#265)
                  [185, 2], // Iron Man (#185)
                  [362, 1], // Vision (#362)
                  [372, 1], // Watcher (#372)
                  [198, 2], // Kang (#198)
                  [316, 1], // Spider-Man Peter Parker (#316)
                  [317, 1], // Spider-Man Miguel O'Hara 2099 (#317)
                  [318, 1], // Spider-Man Miles Morales (#318)
                  [388, 1], // God Doom (#388)
                  [390, 1], // US Agent (#390)
              ])
    );
    const [loading, setLoading] = useState<boolean>(supabaseReady);
    const [recycling, setRecycling] = useState(false);
    const previewOffline = !supabaseReady;

    const [searchQuery, setSearchQuery] = useState('');
    const [rarityFilter, setRarityFilter] = useState<'all' | CardRarity>('all');
    const [ownershipFilter, setOwnershipFilter] = useState<OwnershipFilter>('all');
    const [sortMode, setSortMode] = useState<SortMode>('id');
    const [feedback, setFeedback] = useState<string | null>(null);
    const [inspectedCard, setInspectedCard] = useState<MarvelCardType | null>(null);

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

            const [{ data: cardsData }, { data: prof }, { data: initialInv }] =
                await Promise.all([
                    supabase
                        .from('cards')
                        .select('*')
                        .order('id', { ascending: true })
                        .range(0, 4999),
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

            let rawAllCards = (cardsData as MarvelCardType[]) || [];
            let invRows = initialInv || [];

            const canonicalKeys = new Set(
                rawAllCards
                    .filter((c) => c.id <= MAX_OFFICIAL_CARD_ID)
                    .map(
                        (c) =>
                            `${c.name.trim().toLowerCase()}||${(c.full_name || '').trim().toLowerCase()}`
                    )
            );

            const hasConfirmedDuplicateAbove390 =
                rawAllCards.length === 0 ||
                rawAllCards.some(
                    (c) =>
                        c.id > MAX_OFFICIAL_CARD_ID &&
                        canonicalKeys.has(
                            `${c.name.trim().toLowerCase()}||${(c.full_name || '').trim().toLowerCase()}`
                        )
                );

            if (hasConfirmedDuplicateAbove390) {
                // Transfère automatiquement les vrais doublons (> 390 -> 1..390) sans jamais toucher aux nouvelles cartes perso (#391+)
                await fetch('/api/sync-catalog', { method: 'POST' }).catch(
                    () => undefined
                );

                const [{ data: cleanedCards }, { data: cleanedInv }] =
                    await Promise.all([
                        supabase
                            .from('cards')
                            .select('*')
                            .order('id', { ascending: true })
                            .range(0, 4999),
                        supabase
                            .from('user_cards')
                            .select('card_id, quantity')
                            .eq('user_id', user.id)
                            .gt('quantity', 0)
                            .range(0, 4999),
                    ]);

                if (cleanedCards) {
                    rawAllCards = cleanedCards as MarvelCardType[];
                }
                if (cleanedInv) {
                    invRows = cleanedInv;
                }
            }

            const liveCards = rawAllCards.map((c) => ({
                ...c,
                image_url: resolveMarvelCardImage(c.id, c.image_url),
            }));

            setAllCards(liveCards);
            const validIds = new Set(liveCards.map((c) => c.id));

            const map = new Map<number, number>();
            for (const row of invRows) {
                if (row.quantity <= 0) continue;
                const resolvedId = validIds.has(row.card_id)
                    ? row.card_id
                    : remapDuplicateCardId(row.card_id);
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

    const totalDuplicateCredits = useMemo(() => {
        let sum = 0;
        for (const card of allCards) {
            const qty = ownedMap.get(card.id) || 0;
            if (qty > 1) {
                sum += (qty - 1) * RECYCLE_VALUES[card.rarity];
            }
        }
        return sum;
    }, [allCards, ownedMap]);

    const duplicateCount = useMemo(() => {
        let count = 0;
        for (const qty of ownedMap.values()) {
            if (qty > 1) count += qty - 1;
        }
        return count;
    }, [ownedMap]);

    const rarityStats = useMemo(() => {
        const tiers: CardRarity[] = [
            'common',
            'rare',
            'epic',
            'legendary',
            'mythic',
        ];
        return tiers.map((rar) => {
            const total = allCards.filter((c) => c.rarity === rar).length;
            const owned = allCards.filter(
                (c) => c.rarity === rar && (ownedMap.get(c.id) || 0) > 0
            ).length;
            return { rarity: rar, owned, total };
        });
    }, [allCards, ownedMap]);

    async function handleRecycle(
        mode: 'single' | 'all-duplicates',
        cardId?: number
    ) {
        if (previewOffline) return;
        setFeedback(null);
        setRecycling(true);
        try {
            const res = await fetch('/api/recycle', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mode, cardId }),
            });

            const data = await res.json();
            if (!res.ok) {
                setFeedback(data.error || 'Erreur lors du recyclage.');
                return;
            }

            setProfile((prev) =>
                prev ? { ...prev, credits: data.credits } : prev
            );
            setFeedback(
                `${data.recycledCount} doublon(s) forgé(s) pour +${data.earnedCredits} crédits S.H.I.E.L.D. !`
            );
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
            if (rarityFilter !== 'all' && card.rarity !== rarityFilter) return false;
            if (searchQuery.trim()) {
                const q = searchQuery.trim().toLowerCase();
                const matchName = card.name.toLowerCase().includes(q);
                const matchFull = card.full_name?.toLowerCase().includes(q);
                if (!matchName && !matchFull) return false;
            }
            return true;
        });

        return [...list].sort((a, b) => {
            if (sortMode === 'ovr') return computeCardOvr(b) - computeCardOvr(a);
            if (sortMode === 'rarity') {
                const diff =
                    RARITY_METADATA[b.rarity].rank - RARITY_METADATA[a.rarity].rank;
                return diff !== 0 ? diff : computeCardOvr(b) - computeCardOvr(a);
            }
            if (sortMode === 'name') return a.name.localeCompare(b.name, 'fr');
            return a.id - b.id;
        });
    }, [allCards, ownedMap, ownershipFilter, rarityFilter, searchQuery, sortMode]);

    const completionPct =
        allCards.length > 0
            ? Math.min(100, Math.round((ownedMap.size / allCards.length) * 100))
            : 0;

    return (
        <div className="min-h-screen bg-[#07080c] text-zinc-100">
            <Navbar
                isLoggedIn={Boolean(profile)}
                username={profile?.username}
                credits={profile?.credits}
            />

            <main className="mx-auto max-w-7xl px-4 py-8 space-y-6">
                {previewOffline && (
                    <div className="rounded-xl border border-amber-400/35 bg-amber-950/40 px-4 py-3 text-xs sm:text-sm text-amber-200">
                        Aperçu du classeur collector (variables Supabase non configurées sur cet
                        environnement). Clique sur n&apos;importe quelle carte débloquée pour
                        ouvrir le dossier biométrique 3D.
                    </div>
                )}

                {/* En-tête de l'Album Collector & Forge Stark */}
                <section className="relative overflow-hidden rounded-2xl border border-white/10 surface-vault p-6 sm:p-7 space-y-5">
                    <div className="pointer-events-none absolute inset-0 bg-comic-halftone opacity-25" />

                    <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
                        <div className="space-y-1.5">
                            <div className="flex items-center gap-2">
                                <span className="marvel-brick px-2 py-0.5 text-xs">
                                    MARVEL
                                </span>
                                <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                                    CLASSEUR OFFICIEL SÉRIE 01
                                </span>
                            </div>
                            <h1 className="font-comic-display italic text-3xl sm:text-4xl font-black text-white leading-none">
                                ALBUM COLLECTOR & FORGE STARK
                            </h1>
                            <p className="text-sm text-zinc-400">
                                {ownedMap.size} / {allCards.length} personnages uniques débloqués
                                ({completionPct}%) • {duplicateCount} doublon(s) en réserve
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            <Link
                                href="/trades"
                                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#ec1d24]/50 bg-[#ec1d24]/15 hover:bg-[#ec1d24]/25 px-4 py-3 font-comic-display text-sm sm:text-base font-bold uppercase tracking-wider text-white transition"
                            >
                                <ArrowLeftRight className="w-4 h-4 text-[#ec1d24]" />
                                <span>Échanger mes doublons</span>
                            </Link>

                            {duplicateCount > 0 && !previewOffline && (
                                <button
                                    id="recycle-all-duplicates-btn"
                                    type="button"
                                    disabled={recycling}
                                    onClick={() => handleRecycle('all-duplicates')}
                                    className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-50 px-5 py-3 font-comic-display text-base font-black tracking-wider text-zinc-950 shadow-lg transition cursor-pointer"
                                >
                                    <Recycle className="w-4 h-4" />
                                    <span>Forger tous les doublons</span>
                                    <span className="inline-flex items-center gap-1 rounded-md bg-black/20 px-2 py-0.5 font-mono text-xs font-bold">
                                        <Coins className="w-3.5 h-3.5" />+{totalDuplicateCredits}
                                    </span>
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Barre de progression globale & compteurs par rareté */}
                    <div className="relative z-10 space-y-3 pt-1">
                        <div className="h-2.5 w-full rounded-full bg-black/60 border border-white/[0.06] overflow-hidden">
                            <div
                                style={{ width: `${completionPct}%` }}
                                className="h-full rounded-full bg-gradient-to-r from-[#ec1d24] via-amber-500 to-amber-300 transition-all duration-500"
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
                                                ? 'border-white/35 bg-white/[0.09]'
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
                                            <span className="text-zinc-500">/{total}</span>
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </section>

                {feedback && (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/60 px-4 py-3 text-sm text-emerald-200">
                        <Trophy className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>{feedback}</span>
                    </div>
                )}

                {/* Barre tactique de recherche, filtres et tri */}
                <section className="flex flex-col lg:flex-row lg:items-center gap-3 rounded-2xl border border-white/[0.08] surface-vault p-4">
                    <div className="relative flex-1 min-w-[220px]">
                        <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                            id="collection-search-input"
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Rechercher un héros, vilain ou identité secrète..."
                            className="w-full rounded-xl border border-white/10 bg-black/50 pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#ec1d24] focus:outline-none"
                        />
                    </div>

                    {/* Filtre de possession */}
                    <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/[0.08] bg-black/40 p-1">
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
                                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                                    ownershipFilter === tab.id
                                        ? 'bg-[#ec1d24] text-white'
                                        : 'text-zinc-400 hover:text-white'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {/* Sélecteur Rareté & Tri */}
                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            id="collection-rarity-select"
                            value={rarityFilter}
                            onChange={(e) =>
                                setRarityFilter(e.target.value as 'all' | CardRarity)
                            }
                            className="rounded-xl border border-white/10 bg-black/50 px-3 py-2.5 text-xs font-semibold text-zinc-200 focus:border-[#ec1d24] focus:outline-none"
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
                                id="collection-sort-select"
                                value={sortMode}
                                onChange={(e) => setSortMode(e.target.value as SortMode)}
                                className="rounded-xl border border-white/10 bg-black/50 pl-8 pr-3 py-2.5 text-xs font-semibold text-zinc-200 focus:border-[#ec1d24] focus:outline-none"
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
                            Modifie tes filtres ou ouvre de nouveaux boosters pour enrichir ton
                            classeur.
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
                                        isUnlocked ? (c) => setInspectedCard(c) : undefined
                                    }
                                    onRecycleOne={
                                        qty > 1 && !previewOffline
                                            ? (id) => handleRecycle('single', id)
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
                quantity={inspectedCard ? ownedMap.get(inspectedCard.id) || 0 : 0}
                onClose={() => setInspectedCard(null)}
                recycling={recycling}
                onRecycleOne={
                    inspectedCard &&
                    (ownedMap.get(inspectedCard.id) || 0) > 1 &&
                    !previewOffline
                        ? (id) => handleRecycle('single', id)
                        : undefined
                }
            />
        </div>
    );
}