'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Navbar } from '@/components/ui/Navbar';
import { MarvelCard } from '@/components/cards/MarvelCard';
import { RECYCLE_VALUES } from '@/services/tcg-config';
import { CardRarity, MarvelCard as MarvelCardType, PlayerProfile } from '@/types/tcg';
import { Coins, Filter, Recycle, Search } from 'lucide-react';

export default function CollectionPage() {
    const router = useRouter();
    const supabase = createClient();

    const [profile, setProfile] = useState<PlayerProfile | null>(null);
    const [allCards, setAllCards] = useState<MarvelCardType[]>([]);
    const [ownedMap, setOwnedMap] = useState(new Map());
    const [loading, setLoading] = useState(true);
    const [recycling, setRecycling] = useState(false);

    const [searchQuery, setSearchQuery] = useState('');
    const [rarityFilter, setRarityFilter] = useState<'all' | CardRarity>('all');
    const [onlyOwned, setOnlyOwned] = useState(false);
    const [onlyDuplicates, setOnlyDuplicates] = useState(false);
    const [feedback, setFeedback] = useState<string | null>(null);

    const loadCollection = useCallback(async () => {
        setLoading(true);
        try {
            const { data: cardsData } = await supabase
                .from('cards')
                .select('*')
                .order('id', { ascending: true });

            setAllCards((cardsData as MarvelCardType[]) || []);

            const {
                data: { user },
            } = await supabase.auth.getUser();

            if (!user) {
                router.push('/login');
                return;
            }

            const { data: prof } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', user.id)
                .single();

            if (prof) setProfile(prof as PlayerProfile);

            const { data: invData } = await supabase
                .from('user_cards')
                .select('card_id, quantity')
                .eq('user_id', user.id);

            const map = new Map<number, number>();
            for (const row of invData || []) {
                if (row.quantity > 0) {
                    map.set(row.card_id, row.quantity);
                }
            }
            setOwnedMap(map);
        } finally {
            setLoading(false);
        }
    }, [router, supabase]);

    useEffect(() => {
        loadCollection();
    }, [loadCollection]);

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

    async function handleRecycle(mode: 'single' | 'all-duplicates', cardId?: number) {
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

            setProfile((prev) => (prev ? { ...prev, credits: data.credits } : prev));
            setFeedback(
                `${data.recycledCount} doublon(s) recyclé(s) pour +${data.earnedCredits} crédits !`
            );
            await loadCollection();
        } finally {
            setRecycling(false);
        }
    }

    const filteredCards = useMemo(() => {
        return allCards.filter((card) => {
            const qty = ownedMap.get(card.id) || 0;
            const isOwned = qty > 0;

            if (onlyOwned && !isOwned) return false;
            if (onlyDuplicates && qty <= 1) return false;
            if (rarityFilter !== 'all' && card.rarity !== rarityFilter) return false;
            if (
                searchQuery.trim() &&
                !card.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
            ) {
                return false;
            }
            return true;
        });
    }, [allCards, ownedMap, onlyOwned, onlyDuplicates, rarityFilter, searchQuery]);

    return (
        <div className="min-h-screen bg-[#09090b] text-zinc-100">
            <Navbar
                isLoggedIn={Boolean(profile)}
                username={profile?.username}
                credits={profile?.credits}
            />

            <main className="mx-auto max-w-7xl px-4 py-8 space-y-6">
                {/* Barre supérieure : Statistiques & Recyclage global */}
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 rounded-2xl border border-zinc-800 bg-zinc-950 p-6">
                    <div>
                        <h1 className="text-2xl font-black text-white">Album Marvel</h1>
                        <p className="text-sm text-zinc-400">
                            {ownedMap.size} / {allCards.length} personnages uniques débloqués •{' '}
                            {duplicateCount} doublon(s)
                        </p>
                    </div>

                    {duplicateCount > 0 && (
                        <button
                            type="button"
                            disabled={recycling}
                            onClick={() => handleRecycle('all-duplicates')}
                            className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 px-4 py-2.5 text-sm font-bold text-zinc-950 transition cursor-pointer"
                        >
                            <Recycle className="w-4 h-4" />
                            <span>Recycler tous les doublons</span>
                            <span className="inline-flex items-center gap-1 rounded-md bg-zinc-950/20 px-2 py-0.5 font-mono text-xs">
                <Coins className="w-3.5 h-3.5" />+{totalDuplicateCredits}
              </span>
                        </button>
                    )}
                </div>

                {feedback && (
                    <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/50 px-4 py-3 text-sm text-emerald-200">
                        {feedback}
                    </div>
                )}

                {/* Filtres */}
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-800/90 bg-zinc-950/70 p-4">
                    <div className="relative flex-1 min-w-[200px]">
                        <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Rechercher un héros ou vilain..."
                            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 pl-9 pr-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-red-500 focus:outline-none"
                        />
                    </div>

                    <div className="flex items-center gap-2">
                        <Filter className="w-4 h-4 text-zinc-400" />
                        <select
                            value={rarityFilter}
                            onChange={(e) => setRarityFilter(e.target.value as 'all' | CardRarity)}
                            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-red-500 focus:outline-none"
                        >
                            <option value="all">Toutes raretés</option>
                            <option value="common">Commune</option>
                            <option value="rare">Rare</option>
                            <option value="epic">Épique</option>
                            <option value="legendary">Légendaire</option>
                            <option value="mythic">Mythique</option>
                        </select>
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-300 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={onlyOwned}
                            onChange={(e) => setOnlyOwned(e.target.checked)}
                            className="rounded border-zinc-700 bg-zinc-900 text-red-600"
                        />
                        Possédées uniquement
                    </label>

                    <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-300 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={onlyDuplicates}
                            onChange={(e) => setOnlyDuplicates(e.target.checked)}
                            className="rounded border-zinc-700 bg-zinc-900 text-red-600"
                        />
                        Doublons uniquement
                    </label>
                </div>

                {/* Grille de cartes */}
                {loading ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
                        {Array.from({ length: 10 }).map((_, i) => (
                            <div
                                key={i}
                                className="h-80 rounded-2xl border border-zinc-800/70 bg-zinc-900/40 animate-pulse"
                            />
                        ))}
                    </div>
                ) : filteredCards.length === 0 ? (
                    <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-12 text-center text-zinc-400">
                        Aucune carte ne correspond à ces filtres.
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
                        {filteredCards.map((card) => {
                            const qty = ownedMap.get(card.id) || 0;
                            return (
                                <MarvelCard
                                    key={card.id}
                                    card={card}
                                    quantity={qty > 0 ? qty : undefined}
                                    locked={qty === 0}
                                    recycling={recycling}
                                    onRecycleOne={
                                        qty > 1 ? (id) => handleRecycle('single', id) : undefined
                                    }
                                />
                            );
                        })}
                    </div>
                )}
            </main>
        </div>
    );
}