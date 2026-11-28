'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import {
    MARVEL_CATALOG,
    MARVEL_CARD_BY_ID,
    resolveMarvelCardImage,
} from '@/lib/marvel-catalog';
import { loadDemoArenaDecks } from '@/lib/arena-demo';
import { DEMO_SELF_USERNAME } from '@/lib/trade-helpers';
import {
    computeEnergyCurve,
    KEYWORD_METADATA,
} from '@/services/card-battle-stats';
import {
    AI_SIMULATOR_LEVELS,
    CAMP_DECK_RULES,
    DECK_SIZE,
    MAX_BOARD_MINIONS,
    MAX_COPIES_PER_CARD,
    MAX_ENERGY_CRYSTALS,
    STARTING_HAND_SIZE,
    STARTING_HERO_HP,
} from '@/services/hearthstone-engine';
import {
    detectActiveSynergiesFromCards,
    SYNERGY_DEFINITIONS,
} from '@/services/synergies';
import { Navbar } from '@/components/ui/Navbar';
import {
    AIDifficulty,
    ArenaDeck,
    BattleKeyword,
    MarvelCard,
    PlayerProfile,
} from '@/types/tcg';
import {
    BarChart3,
    BookOpen,
    Bot,
    CheckCircle2,
    Flame,
    Heart,
    Layers,
    Play,
    Plus,
    Shield,
    Sparkles,
    Swords,
    Wrench,
    Zap,
} from 'lucide-react';

export default function ArenaHubPage() {
    const router = useRouter();
    const supabaseReady = isSupabaseConfigured();

    const [loading, setLoading] = useState<boolean>(supabaseReady);
    const [viewerProfile, setViewerProfile] = useState<PlayerProfile | null>(
        null
    );
    const [catalogCards, setCatalogCards] =
        useState<MarvelCard[]>(MARVEL_CATALOG);
    const [decks, setDecks] = useState<ArenaDeck[]>(() =>
        supabaseReady ? [] : loadDemoArenaDecks()
    );
    const [selectedDeckId, setSelectedDeckId] = useState<string>(() => {
        if (supabaseReady) return '';
        const demo = loadDemoArenaDecks();
        return demo[0]?.id || '';
    });

    useEffect(() => {
        if (!supabaseReady) return;
        let cancelled = false;

        fetch('/api/arena/decks', { cache: 'no-store' })
            .then((res) => res.json())
            .then((data) => {
                if (cancelled) return;
                if (data.viewerProfile) {
                    setViewerProfile(data.viewerProfile as PlayerProfile);
                }
                if (
                    Array.isArray(data.catalogCards) &&
                    data.catalogCards.length > 0
                ) {
                    setCatalogCards(data.catalogCards);
                }
                const apiDecks: ArenaDeck[] = Array.isArray(data.decks)
                    ? data.decks
                    : [];
                const effectiveDecks =
                    apiDecks.length > 0 ? apiDecks : loadDemoArenaDecks();
                setDecks(effectiveDecks);
                if (effectiveDecks[0]) {
                    setSelectedDeckId(effectiveDecks[0].id);
                }
                setLoading(false);
            })
            .catch(() => {
                if (cancelled) return;
                const demo = loadDemoArenaDecks();
                setDecks(demo);
                if (demo[0]) setSelectedDeckId(demo[0].id);
                setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [supabaseReady]);

    const cardMap = useMemo(() => {
        const m = new Map<number, MarvelCard>();
        for (const c of catalogCards) m.set(c.id, c);
        return m;
    }, [catalogCards]);

    const selectedDeck = useMemo(
        () => decks.find((d) => d.id === selectedDeckId) || decks[0] || null,
        [decks, selectedDeckId]
    );

    function startBattle(difficulty: AIDifficulty) {
        const params = new URLSearchParams();
        params.set('difficulty', difficulty);
        if (selectedDeck) {
            params.set('deckId', selectedDeck.id);
        }
        router.push(`/arena/battle?${params.toString()}`);
    }

    const keywordOrder: BattleKeyword[] = [
        'rempart',
        'celerite',
        'deflagration',
        'stratege',
        'armure',
    ];

    return (
        <div className="min-h-screen bg-[#07090f] text-white">
            <Navbar
                username={
                    viewerProfile?.username ??
                    (supabaseReady ? null : DEMO_SELF_USERNAME)
                }
                credits={
                    viewerProfile?.credits ?? (supabaseReady ? null : 1250)
                }
                isLoggedIn={Boolean(viewerProfile) || !supabaseReady}
            />

            <main className="mx-auto max-w-7xl px-4 sm:px-6 py-8 space-y-10">
                {/* ========================================================= */}
                {/* BANNIÈRE HÉROÏQUE BATTLEWORLD — MODE HEARTHSTONE MARVEL    */}
                {/* ========================================================= */}
                <section className="relative overflow-hidden rounded-3xl border-2 border-white/15 bg-zinc-950 shadow-2xl">
                    <Image
                        src="/arena/battleworld.jpg"
                        alt="Battleworld Marvel Arena"
                        fill
                        priority
                        unoptimized
                        className="object-cover object-center opacity-40 pointer-events-none"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/75 to-black/50" />

                    <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 p-6 sm:p-10">
                        <div className="max-w-2xl space-y-3">
                            <div className="inline-flex items-center gap-2 rounded-full border border-[#ec1d24]/60 bg-[#ec1d24]/20 px-3.5 py-1 font-mono text-xs font-bold uppercase tracking-wider text-red-200">
                                <Swords className="h-3.5 w-3.5 text-[#ec1d24]" />
                                <span>Arène Tactique Battleworld • Mode Plateau</span>
                            </div>

                            <h1 className="font-comic-display text-3xl sm:text-5xl font-black uppercase tracking-wide text-white leading-tight">
                                Duel de Cartes Marvel
                            </h1>

                            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
                                Affronte le <strong>S.H.I.E.L.D. Simulator</strong> sur un
                                plateau façon Hearthstone :{' '}
                                <strong>{STARTING_HERO_HP} PV</strong> par Héros, deck de{' '}
                                <strong>{DECK_SIZE} cartes</strong> (max ×
                                {MAX_COPIES_PER_CARD}), main de départ de{' '}
                                <strong>{STARTING_HAND_SIZE} cartes</strong>, jusqu’à{' '}
                                <strong>{MAX_BOARD_MINIONS} personnages</strong> sur le
                                terrain et <strong>1 à {MAX_ENERGY_CRYSTALS} ⚡</strong>{' '}
                                d’Énergie.
                            </p>

                            {/* Piliers des règles */}
                            <div className="flex flex-wrap gap-2 pt-1">
                                <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/60 px-3 py-1.5 text-xs font-mono text-zinc-200">
                                    <Heart className="h-3.5 w-3.5 text-[#ec1d24]" />
                                    {STARTING_HERO_HP} PV par Héros
                                </span>
                                <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/60 px-3 py-1.5 text-xs font-mono text-zinc-200">
                                    <Layers className="h-3.5 w-3.5 text-amber-300" />
                                    Deck {DECK_SIZE} cartes (max ×{MAX_COPIES_PER_CARD})
                                </span>
                                <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/60 px-3 py-1.5 text-xs font-mono text-zinc-200">
                                    <Zap className="h-3.5 w-3.5 text-sky-300" />
                                    Énergie 1 → {MAX_ENERGY_CRYSTALS} (+1/tour)
                                </span>
                                <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/60 px-3 py-1.5 text-xs font-mono text-zinc-200">
                                    <Sparkles className="h-3.5 w-3.5 text-purple-300" />
                                    Synergies de plateau (2+ en vie)
                                </span>
                            </div>
                        </div>

                        <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
                            <button
                                id="quick-launch-battle-btn"
                                type="button"
                                onClick={() => startBattle('veteran')}
                                className="inline-flex items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#ec1d24] to-amber-500 px-6 py-3.5 font-comic-display text-base font-black uppercase tracking-wider text-white shadow-[0_0_30px_rgba(236,29,36,0.45)] hover:brightness-110 transition cursor-pointer"
                            >
                                <Play className="h-5 w-5 fill-white" />
                                <span>Lancer un Duel Immédiat</span>
                            </button>

                            <Link
                                href="/arena/deck"
                                className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-amber-400/50 bg-amber-500/10 hover:bg-amber-500/20 px-6 py-3 font-comic-display text-sm font-black uppercase tracking-wider text-amber-200 transition"
                            >
                                <Wrench className="h-4 w-4" />
                                <span>Deckbuilder 12 Cartes</span>
                            </Link>
                        </div>
                    </div>
                </section>

                {/* ========================================================= */}
                {/* 1. CHOIX DU DECK DE 12 CARTES                              */}
                {/* ========================================================= */}
                <section className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="font-comic-display text-2xl font-black uppercase tracking-wide text-white">
                                1. Sélectionne ton Deck de 12 Cartes
                            </h2>
                            <p className="text-xs sm:text-sm text-zinc-400">
                                Choisis l’escouade que tu souhaites emmener sur Battleworld
                                ou forge un nouveau deck selon ton camp (Héros, Vilains ou
                                Mercenaires).
                            </p>
                        </div>

                        <Link
                            href="/arena/deck"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-zinc-900 hover:bg-zinc-800 px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-white transition"
                        >
                            <Plus className="h-4 w-4 text-emerald-400" />
                            <span>Créer / Éditer un Deck</span>
                        </Link>
                    </div>

                    {loading ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {[1, 2].map((n) => (
                                <div
                                    key={n}
                                    className="h-44 animate-pulse rounded-2xl border border-white/10 bg-zinc-900/60"
                                />
                            ))}
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {decks.map((deck) => {
                                const isSelected = selectedDeck?.id === deck.id;
                                const campMeta = CAMP_DECK_RULES[deck.camp];
                                const cards = deck.cardIds
                                    .map(
                                        (id) =>
                                            cardMap.get(id) ||
                                            MARVEL_CARD_BY_ID.get(id)
                                    )
                                    .filter((c): c is MarvelCard => Boolean(c));
                                const curve = computeEnergyCurve(cards);
                                const uniqueCards = Array.from(
                                    new Map(cards.map((c) => [c.id, c])).values()
                                );
                                const detectedSynergies =
                                    detectActiveSynergiesFromCards(uniqueCards);

                                return (
                                    <div
                                        key={deck.id}
                                        onClick={() => setSelectedDeckId(deck.id)}
                                        className={`group relative rounded-2xl border-2 p-4 transition-all cursor-pointer ${
                                            isSelected
                                                ? 'border-emerald-400 bg-zinc-900/95 shadow-[0_0_28px_rgba(16,185,129,0.25)]'
                                                : 'border-white/10 bg-zinc-950/90 hover:border-white/25'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <span
                                                        className={`rounded border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${campMeta.accentBadge}`}
                                                    >
                                                        {campMeta.label}
                                                    </span>
                                                    <span className="font-mono text-[11px] text-sky-300">
                                                        Moy. {curve.averageCost} ⚡
                                                    </span>
                                                </div>
                                                <h3 className="mt-1.5 font-comic-display text-lg font-black uppercase text-white">
                                                    {deck.name}
                                                </h3>
                                            </div>

                                            {isSelected && (
                                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/60 bg-emerald-500/20 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
                                                    <CheckCircle2 className="h-3 w-3" />
                                                    Actif
                                                </span>
                                            )}
                                        </div>

                                        {/* Mini aperçu portraits */}
                                        <div className="mt-3 flex -space-x-2 overflow-hidden py-1">
                                            {uniqueCards.slice(0, 8).map((c) => (
                                                <div
                                                    key={c.id}
                                                    title={c.name}
                                                    className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full border-2 border-zinc-900 bg-zinc-800"
                                                >
                                                    <Image
                                                        src={resolveMarvelCardImage(
                                                            c.id,
                                                            c.image_url
                                                        )}
                                                        alt={c.name}
                                                        fill
                                                        sizes="40px"
                                                        unoptimized
                                                        className="object-cover object-top"
                                                    />
                                                </div>
                                            ))}
                                        </div>

                                        {/* Courbe d'Énergie 1–3 / 4–6 / 7–9 */}
                                        <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-black/50 p-2 text-center font-mono text-[10px]">
                                            <div>
                                                <span className="text-zinc-400 block">
                                                    1–3 ⚡
                                                </span>
                                                <strong className="text-emerald-300 text-xs">
                                                    {curve.early1to3}
                                                </strong>
                                            </div>
                                            <div>
                                                <span className="text-zinc-400 block">
                                                    4–6 ⚡
                                                </span>
                                                <strong className="text-sky-300 text-xs">
                                                    {curve.mid4to6}
                                                </strong>
                                            </div>
                                            <div>
                                                <span className="text-zinc-400 block">
                                                    7–9 ⚡
                                                </span>
                                                <strong className="text-amber-300 text-xs">
                                                    {curve.late7to9}
                                                </strong>
                                            </div>
                                        </div>

                                        {/* Ententes Marvel détectées */}
                                        <div className="mt-3 flex flex-wrap gap-1.5">
                                            {detectedSynergies.length > 0 ? (
                                                detectedSynergies.map((syn) => (
                                                    <span
                                                        key={syn.id}
                                                        className="inline-flex items-center gap-1 rounded-full border border-purple-400/50 bg-purple-950/70 px-2 py-0.5 font-mono text-[9px] font-bold text-purple-200"
                                                    >
                                                        <Sparkles className="h-2.5 w-2.5 text-amber-300" />
                                                        {syn.name} ({syn.matchedCount})
                                                    </span>
                                                ))
                                            ) : (
                                                <span className="font-mono text-[10px] text-zinc-500">
                                                    Deck polyvalent sans entente spécifique
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>

                {/* ========================================================= */}
                {/* 2. S.H.I.E.L.D. SIMULATOR — 3 DIFFICULTÉS IA               */}
                {/* ========================================================= */}
                <section className="space-y-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <h2 className="font-comic-display text-2xl font-black uppercase tracking-wide text-white flex items-center gap-2">
                                <Bot className="h-6 w-6 text-sky-400" />
                                <span>2. S.H.I.E.L.D. Simulator (IA • 3 Difficultés)</span>
                            </h2>
                            <p className="text-xs sm:text-sm text-zinc-400">
                                Mode d’entraînement tactique illimité (0 CR) pour tester ta
                                courbe de coût d’Énergie, les contres de Rempart et tes
                                Synergies de plateau.
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {(['recruit', 'veteran', 'omega'] as AIDifficulty[]).map(
                            (lvl) => {
                                const info = AI_SIMULATOR_LEVELS[lvl];
                                return (
                                    <div
                                        key={lvl}
                                        className="flex flex-col justify-between rounded-2xl border border-white/15 bg-zinc-950/90 p-5 shadow-xl hover:border-white/30 transition"
                                    >
                                        <div>
                                            <div className="flex items-center justify-between gap-2">
                                                <span
                                                    className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${info.badgeClass}`}
                                                >
                                                    {info.codename}
                                                </span>
                                                <span className="font-mono text-[10px] text-zinc-500">
                                                    0 CR • Simulation
                                                </span>
                                            </div>

                                            <h3 className="mt-3 font-comic-display text-xl font-black uppercase text-white">
                                                {info.title}
                                            </h3>

                                            <p className="mt-2 text-xs sm:text-sm text-zinc-300 leading-relaxed">
                                                {info.description}
                                            </p>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => startBattle(lvl)}
                                            className="mt-5 w-full inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-gradient-to-r from-zinc-800 to-zinc-900 hover:from-[#ec1d24] hover:to-amber-600 hover:border-transparent py-2.5 font-comic-display text-sm font-black uppercase tracking-wider text-white transition cursor-pointer"
                                        >
                                            <Swords className="h-4 w-4" />
                                            <span>Affronter ({info.title.split(' ')[0]})</span>
                                        </button>
                                    </div>
                                );
                            }
                        )}
                    </div>
                </section>

                {/* ========================================================= */}
                {/* 3. RÉFÉRENTIEL : MOTS-CLÉS SIGNATURES & ENTENTES DE PLATEAU */}
                {/* ========================================================= */}
                <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Mots-clés Signatures */}
                    <div className="rounded-3xl border border-white/10 bg-zinc-950/90 p-6 space-y-4">
                        <div className="flex items-center gap-2">
                            <BarChart3 className="h-5 w-5 text-amber-400" />
                            <h2 className="font-comic-display text-xl font-black uppercase text-white">
                                Conversion de Stats & Mots-clés Signatures
                            </h2>
                        </div>
                        <p className="text-xs text-zinc-400">
                            Chaque carte est convertie automatiquement en Coût d’Énergie (1 à
                            9 selon l’OVR), ATK (1–10), PV (1–10) et hérite d’un Mot-clé selon
                            sa statistique dominante :
                        </p>

                        <div className="space-y-2.5">
                            {keywordOrder.map((kwKey) => {
                                const meta = KEYWORD_METADATA[kwKey];
                                return (
                                    <div
                                        key={kwKey}
                                        className="flex items-start justify-between gap-3 rounded-xl border border-white/10 bg-zinc-900/70 p-3"
                                    >
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <span
                                                    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${meta.badgeClass}`}
                                                >
                                                    {kwKey === 'rempart' && (
                                                        <Shield className="h-3 w-3" />
                                                    )}
                                                    {kwKey === 'celerite' && (
                                                        <Zap className="h-3 w-3" />
                                                    )}
                                                    {kwKey === 'deflagration' && (
                                                        <Flame className="h-3 w-3" />
                                                    )}
                                                    {kwKey === 'stratege' && (
                                                        <BookOpen className="h-3 w-3" />
                                                    )}
                                                    {kwKey === 'armure' && (
                                                        <Shield className="h-3 w-3" />
                                                    )}
                                                    {meta.label}
                                                </span>
                                                <span className="font-mono text-[10px] text-zinc-400">
                                                    Stat : {meta.dominantSource}
                                                </span>
                                            </div>
                                            <p className="mt-1 text-xs text-zinc-300">
                                                {meta.fullDesc}
                                            </p>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* 7 Ententes Marvel de Plateau */}
                    <div className="rounded-3xl border border-white/10 bg-zinc-950/90 p-6 space-y-4">
                        <div className="flex items-center gap-2">
                            <Sparkles className="h-5 w-5 text-purple-400" />
                            <h2 className="font-comic-display text-xl font-black uppercase text-white">
                                Synergies Dynamiques de Plateau (7 Équipes)
                            </h2>
                        </div>
                        <p className="text-xs text-zinc-400">
                            Dès que <strong>2+ membres d’une même équipe</strong> sont posés
                            ensemble sur ton côté du plateau, ils gagnent un bonus d’aura
                            dynamique (+ATK / +PV) tant qu’ils restent en vie :
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {SYNERGY_DEFINITIONS.map((syn) => {
                                const tier2 = syn.tiers[0];
                                const tier3 = syn.tiers[1];
                                return (
                                    <div
                                        key={syn.id}
                                        className="rounded-xl border border-white/10 bg-zinc-900/70 p-3"
                                    >
                                        <div className="flex items-center justify-between gap-1">
                                            <span className="font-comic-display text-sm font-black uppercase text-white">
                                                {syn.name}
                                            </span>
                                            {tier2 && (
                                                <span className="rounded border border-purple-400/40 bg-purple-950/70 px-1.5 py-0.5 font-mono text-[9px] font-bold text-purple-200">
                                                    {tier2.minCount}+ en vie : +
                                                    {tier2.atkBonus}/+{tier2.hpBonus}
                                                </span>
                                            )}
                                        </div>
                                        <p className="mt-1 text-[11px] text-zinc-400 leading-snug">
                                            {syn.tagline}
                                        </p>
                                        {tier3 && (
                                            <p className="mt-1 font-mono text-[10px] text-amber-300">
                                                Palier {tier3.minCount}+ en vie : +
                                                {tier3.atkBonus} ATK / +{tier3.hpBonus}{' '}
                                                PV
                                            </p>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </section>
            </main>
        </div>
    );
}
