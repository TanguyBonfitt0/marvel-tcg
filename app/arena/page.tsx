'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import {
    MARVEL_CATALOG,
    MARVEL_CARD_BY_ID,
    resolveMarvelCardImage,
} from '@/lib/marvel-catalog';
import {
    DEMO_ARENA_OWNED_CARD_IDS,
    loadDemoArenaDecks,
    saveDemoArenaDecks,
} from '@/lib/arena-demo';
import { DEMO_SELF_ID, DEMO_SELF_USERNAME } from '@/lib/trade-helpers';
import {
    AI_DIFFICULTY_METADATA,
    buildSmartValidDeck,
    CAMP_METADATA,
    chooseAIBattleAction,
    computeBaseCardOvr,
    computeDeckTotalOvr,
    computeFighterMaxHp,
    createBattleSide,
    DEFAULT_MAX_TURNS,
    estimateAttackDamage,
    generateAISimulatorSquad,
    resolveBattleTurn,
    STARTER_CARDS_COUNT,
} from '@/services/battle-engine';
import {
    computeCardEffectiveStats,
    detectDeckSynergies,
    formatSynergyBonuses,
} from '@/services/synergies';
import { Navbar } from '@/components/ui/Navbar';
import { CARD_RARITY_THEME } from '@/components/cards/MarvelCard';
import { CardDetailModal } from '@/components/cards/CardDetailModal';
import {
    AIDifficulty,
    ArenaDeck,
    BattleActionCommand,
    BattleFighterState,
    BattleMatchState,
    MarvelCard,
    PlayerProfile,
} from '@/types/tcg';
import {
    ArrowRightLeft,
    Bot,
    Check,
    Crown,
    Flame,
    Globe,
    Heart,
    Layers,
    RefreshCw,
    Shield,
    Sparkles,
    Swords,
    Trophy,
    Wand2,
    Wrench,
    Zap,
} from 'lucide-react';

export default function ArenaBattlePage() {
    const router = useRouter();
    const supabaseReady = isSupabaseConfigured();

    const initialDemoDecks = useMemo(
        () => (supabaseReady ? [] : loadDemoArenaDecks()),
        [supabaseReady]
    );
    const initialDemoOwned = useMemo(
        () =>
            supabaseReady
                ? []
                : DEMO_ARENA_OWNED_CARD_IDS.map((id) =>
                      MARVEL_CARD_BY_ID.get(id)
                  ).filter((c): c is MarvelCard => Boolean(c)),
        [supabaseReady]
    );

    const [viewerProfile, setViewerProfile] = useState<PlayerProfile | null>(
        null
    );
    const [catalogCards, setCatalogCards] = useState<MarvelCard[]>(() =>
        supabaseReady ? [] : MARVEL_CATALOG
    );
    const [ownedCards, setOwnedCards] = useState<MarvelCard[]>(
        () => initialDemoOwned
    );
    const [decks, setDecks] = useState<ArenaDeck[]>(() => initialDemoDecks);
    const [selectedDeckId, setSelectedDeckId] = useState<string>(
        () => initialDemoDecks[0]?.id ?? ''
    );
    const [loading, setLoading] = useState<boolean>(supabaseReady);

    // Paramètres du mode de jeu
    const [arenaTab, setArenaTab] = useState<'ai' | 'pvp'>('ai');
    const [difficulty, setDifficulty] = useState<AIDifficulty>('veteran');
    const [pvpLobbies, setPvpLobbies] = useState<BattleMatchState[]>([]);
    const [loadingPvp, setLoadingPvp] = useState(false);

    // État du combat en cours
    const [match, setMatch] = useState<BattleMatchState | null>(null);
    const [pickedStarters, setPickedStarters] = useState<number[]>([]);
    const [showRelayMenu, setShowRelayMenu] = useState(false);
    const [busyTurn, setBusyTurn] = useState(false);
    const [errorBanner, setErrorBanner] = useState<string | null>(null);
    const [zoomedCard, setZoomedCard] = useState<MarvelCard | null>(null);

    useEffect(() => {
        if (!supabaseReady) return;
        let cancelled = false;

        Promise.all([
            fetch('/api/arena/decks', { cache: 'no-store' }),
            fetch('/api/arena/matches', { cache: 'no-store' }).catch(
                () => null
            ),
        ])
            .then(async ([decksRes, matchesRes]) => {
                if (decksRes.status === 401) {
                    router.push('/login');
                    return;
                }
                const data = (await decksRes.json()) as {
                    decks?: ArenaDeck[];
                    ownedCards?: MarvelCard[];
                    catalogCards?: MarvelCard[];
                    viewerProfile?: PlayerProfile | null;
                };
                if (cancelled) return;

                const loadedDecks = data.decks || [];
                setDecks(loadedDecks);
                if (loadedDecks[0]) setSelectedDeckId(loadedDecks[0].id);
                setOwnedCards(data.ownedCards || []);
                if (data.catalogCards && data.catalogCards.length > 0) {
                    setCatalogCards(data.catalogCards);
                }
                setViewerProfile(data.viewerProfile ?? null);

                if (matchesRes && matchesRes.ok) {
                    const mData = (await matchesRes.json()) as {
                        matches?: BattleMatchState[];
                    };
                    if (!cancelled) setPvpLobbies(mData.matches || []);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setErrorBanner(
                        'Impossible de charger les données de l’Arène.'
                    );
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [supabaseReady, router]);

    // Rafraîchissement périodique léger lorsqu'un match PvP attend l'action adverse
    useEffect(() => {
        if (!supabaseReady || !match || match.mode !== 'pvp') return;
        if (match.status === 'finished') return;

        const interval = setInterval(() => {
            fetch(`/api/arena/matches?matchId=${encodeURIComponent(match.id)}`, {
                cache: 'no-store',
            })
                .then((r) => (r.ok ? r.json() : null))
                .then((d: { match?: BattleMatchState } | null) => {
                    if (d?.match) setMatch(d.match);
                })
                .catch(() => undefined);
        }, 2500);

        return () => clearInterval(interval);
    }, [supabaseReady, match]);

    const cardMap = useMemo(() => {
        const m = new Map<number, MarvelCard>();
        const source = catalogCards.length > 0 ? catalogCards : MARVEL_CATALOG;
        for (const c of source) m.set(c.id, c);
        for (const c of ownedCards) m.set(c.id, c);
        return m;
    }, [catalogCards, ownedCards]);

    const selectedDeck = useMemo(
        () => decks.find((d) => d.id === selectedDeckId) || decks[0] || null,
        [decks, selectedDeckId]
    );

    const selectedDeckCards = useMemo(() => {
        if (!selectedDeck) return [];
        return selectedDeck.cardIds
            .map((id) => cardMap.get(id) ?? MARVEL_CARD_BY_ID.get(id))
            .filter((c): c is MarvelCard => Boolean(c));
    }, [selectedDeck, cardMap]);

    const selectedDeckSynergies = useMemo(
        () => detectDeckSynergies(selectedDeckCards),
        [selectedDeckCards]
    );

    async function handleQuickGenerateStarterDeck() {
        setErrorBanner(null);
        const built =
            buildSmartValidDeck(ownedCards, 'good') ||
            buildSmartValidDeck(ownedCards, 'bad') ||
            buildSmartValidDeck(ownedCards, 'neutral');

        if (!built) {
            setErrorBanner(
                'Il te faut au moins 6 cartes compatibles sous 450 OVR dans ton Album pour former une escouade. Ouvre quelques boosters d’abord !'
            );
            return;
        }

        const cardIds = built.map((c) => c.id);
        const starterCardIds = cardIds.slice(0, STARTER_CARDS_COUNT);
        const totalOvr = computeDeckTotalOvr(built);

        if (!supabaseReady) {
            const demoDeck: ArenaDeck = {
                id: `demo-quick-${Date.now()}`,
                userId: DEMO_SELF_ID,
                username: DEMO_SELF_USERNAME,
                name: 'Escouade Rapide S.H.I.E.L.D.',
                camp: 'good',
                cardIds,
                starterCardIds,
                totalOvr,
                updatedAt: new Date().toISOString(),
            };
            const next = [demoDeck, ...decks];
            setDecks(next);
            setSelectedDeckId(demoDeck.id);
            saveDemoArenaDecks(next);
            return;
        }

        const res = await fetch('/api/arena/decks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: 'Escouade Rapide S.H.I.E.L.D.',
                camp: 'good',
                cardIds,
                starterCardIds,
            }),
        });
        const data = (await res.json()) as { deck?: ArenaDeck; error?: string };
        if (!res.ok || !data.deck) {
            setErrorBanner(data.error || 'Impossible de générer le deck.');
            return;
        }
        setDecks((prev) => [data.deck!, ...prev]);
        setSelectedDeckId(data.deck.id);
    }

    function handleLaunchAISimulator() {
        setErrorBanner(null);
        if (!selectedDeck || selectedDeckCards.length < 6) {
            setErrorBanner(
                'Sélectionne ou crée d’abord un deck valide de 6 cartes.'
            );
            return;
        }

        const pool = catalogCards.length > 0 ? catalogCards : MARVEL_CATALOG;
        const aiSquad = generateAISimulatorSquad(
            pool,
            difficulty,
            selectedDeck.camp
        );

        const defaultStarters = selectedDeck.starterCardIds
            .filter((id) => selectedDeck.cardIds.includes(id))
            .slice(0, STARTER_CARDS_COUNT);
        for (const id of selectedDeck.cardIds) {
            if (defaultStarters.length >= STARTER_CARDS_COUNT) break;
            if (!defaultStarters.includes(id)) defaultStarters.push(id);
        }

        setPickedStarters(defaultStarters);
        setShowRelayMenu(false);

        const playerSide = createBattleSide({
            playerId: viewerProfile?.id || DEMO_SELF_ID,
            username: viewerProfile?.username || DEMO_SELF_USERNAME,
            camp: selectedDeck.camp,
            deckCards: selectedDeckCards,
            starterCardIds: defaultStarters,
        });

        const aiSide = createBattleSide({
            playerId: `ai-${difficulty}`,
            username: aiSquad.username,
            camp: aiSquad.camp,
            deckCards: aiSquad.deckCards,
            starterCardIds: aiSquad.starterCardIds,
        });

        const nowIso = new Date().toISOString();
        setMatch({
            id: `sim-${Date.now()}`,
            mode: 'ai',
            aiDifficulty: difficulty,
            status: 'selecting_starters',
            turn: 1,
            maxTurns: DEFAULT_MAX_TURNS,
            playerA: playerSide,
            playerB: aiSide,
            winnerSide: null,
            logs: [],
            createdAt: nowIso,
            updatedAt: nowIso,
        });
    }

    function handleToggleStarterPick(cardId: number) {
        setPickedStarters((prev) => {
            if (prev.includes(cardId)) {
                return prev.filter((id) => id !== cardId);
            }
            if (prev.length >= STARTER_CARDS_COUNT) {
                return [...prev.slice(1), cardId];
            }
            return [...prev, cardId];
        });
    }

    function handleConfirmStartersAndBegin() {
        if (!match || pickedStarters.length !== STARTER_CARDS_COUNT) return;

        const updatedPlayerSide = createBattleSide({
            playerId: match.playerA.playerId,
            username: match.playerA.username,
            camp: match.playerA.camp,
            deckCards: match.playerA.deckCards,
            starterCardIds: pickedStarters,
        });

        setMatch({
            ...match,
            status: 'in_progress',
            playerA: updatedPlayerSide,
            logs: [
                {
                    id: 'intro-log',
                    turn: 1,
                    actorSide: 'playerA',
                    actorUsername: updatedPlayerSide.username,
                    fighterName: updatedPlayerSide.fighters[0].card.name,
                    actionType: 'physical',
                    summary: `Déploiement confirmé ! ${updatedPlayerSide.fighters[0].card.name} entre en pointe face à ${match.playerB.fighters[0].card.name}.`,
                },
            ],
        });
    }

    async function handleExecuteAction(command: BattleActionCommand) {
        if (!match || match.status !== 'in_progress' || busyTurn) return;
        setShowRelayMenu(false);

        if (match.mode === 'ai') {
            setBusyTurn(true);
            const aiDecision = chooseAIBattleAction(match, 'playerB');
            const resolved = resolveBattleTurn(match, command, aiDecision);
            setMatch(resolved);
            setBusyTurn(false);
            return;
        }

        // Mode PvP serveur via /api/arena/matches
        setBusyTurn(true);
        try {
            const res = await fetch('/api/arena/matches', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    op: 'submit_turn',
                    matchId: match.id,
                    command,
                }),
            });
            const data = (await res.json()) as {
                match?: BattleMatchState;
                error?: string;
            };
            if (res.ok && data.match) {
                setMatch(data.match);
            } else if (data.error) {
                setErrorBanner(data.error);
            }
        } finally {
            setBusyTurn(false);
        }
    }

    async function handleCreatePvpLobby() {
        if (!selectedDeck) return;
        setLoadingPvp(true);
        setErrorBanner(null);
        try {
            const res = await fetch('/api/arena/matches', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    op: 'create_room',
                    deckId: selectedDeck.id,
                }),
            });
            const data = (await res.json()) as {
                match?: BattleMatchState;
                error?: string;
            };
            if (!res.ok || !data.match) {
                setErrorBanner(
                    data.error || 'Impossible de créer le salon PvP.'
                );
                return;
            }
            setMatch(data.match);
        } finally {
            setLoadingPvp(false);
        }
    }

    async function handleJoinPvpLobby(matchId: string) {
        if (!selectedDeck) return;
        setLoadingPvp(true);
        setErrorBanner(null);
        try {
            const res = await fetch('/api/arena/matches', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    op: 'join_room',
                    matchId,
                    deckId: selectedDeck.id,
                }),
            });
            const data = (await res.json()) as {
                match?: BattleMatchState;
                error?: string;
            };
            if (!res.ok || !data.match) {
                setErrorBanner(data.error || 'Impossible de rejoindre ce salon.');
                return;
            }
            setMatch(data.match);
        } finally {
            setLoadingPvp(false);
        }
    }

    // Déterminer de quel côté se trouve le joueur local (utile en PvP quand on rejoint en tant que playerB)
    const viewerSideKey: 'playerA' | 'playerB' =
        match &&
        viewerProfile &&
        match.playerB.playerId === viewerProfile.id
            ? 'playerB'
            : 'playerA';

    const mySide = match
        ? viewerSideKey === 'playerA'
            ? match.playerA
            : match.playerB
        : null;
    const oppSide = match
        ? viewerSideKey === 'playerA'
            ? match.playerB
            : match.playerA
        : null;

    const myActiveFighter: BattleFighterState | null = mySide
        ? mySide.fighters[mySide.activeIndex] ?? null
        : null;
    const oppActiveFighter: BattleFighterState | null = oppSide
        ? oppSide.fighters[oppSide.activeIndex] ?? null
        : null;

    const physPreview =
        myActiveFighter && oppActiveFighter
            ? estimateAttackDamage(myActiveFighter, oppActiveFighter, 'physical')
            : null;
    const powerPreview =
        myActiveFighter && oppActiveFighter
            ? estimateAttackDamage(myActiveFighter, oppActiveFighter, 'power')
            : null;

    const myBenchAlive = useMemo(() => {
        if (!mySide) return [];
        return mySide.fighters
            .map((fighter, idx) => ({ fighter, idx }))
            .filter((x) => !x.fighter.isKO && x.idx !== mySide.activeIndex);
    }, [mySide]);

    const didViewerWin =
        match?.status === 'finished' && match.winnerSide === viewerSideKey;

    const mvpFighter = useMemo(() => {
        if (!match || match.status !== 'finished') return null;
        const all = [...match.playerA.fighters, ...match.playerB.fighters];
        return (
            [...all].sort(
                (a, b) => b.totalDamageDealt - a.totalDamageDealt
            )[0] ?? null
        );
    }, [match]);

    return (
        <div className="min-h-screen flex flex-col">
            <Navbar
                username={
                    viewerProfile?.username ??
                    (!supabaseReady ? DEMO_SELF_USERNAME : null)
                }
                credits={viewerProfile?.credits ?? (!supabaseReady ? 1250 : 0)}
                isLoggedIn={Boolean(viewerProfile) || !supabaseReady}
            />

            <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-7 space-y-6">
                {errorBanner && (
                    <div className="rounded-xl border border-red-400/45 bg-red-950/45 px-4 py-3 text-xs sm:text-sm font-semibold text-red-200">
                        {errorBanner}
                    </div>
                )}

                {/* =============================================================
                    ÉCRAN 1 : HUB ARÈNE (CHOIX DU DECK & NIVEAU IA / PVP)
                   ============================================================= */}
                {!match && (
                    <>
                        <section className="surface-vault relative overflow-hidden rounded-2xl border border-white/15 p-6 sm:p-8">
                            <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#ec1d24] via-amber-400 to-sky-400" />
                            <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#ec1d24]/15 blur-3xl" />

                            <div className="relative flex flex-wrap items-center justify-between gap-6">
                                <div className="max-w-2xl space-y-2.5">
                                    <div className="inline-flex items-center gap-2 rounded-md border border-[#ec1d24]/45 bg-[#ec1d24]/15 px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-widest text-red-300">
                                        <Swords className="h-3.5 w-3.5" />
                                        <span>ARÈNE TACTIQUE MARVEL 3v3</span>
                                    </div>
                                    <h1 className="font-comic-display text-3xl sm:text-4xl font-black uppercase tracking-wide text-white">
                                        S.H.I.E.L.D. Battle Simulator & PvP
                                    </h1>
                                    <p className="text-sm text-zinc-300 leading-relaxed">
                                        Compose une escouade de 6 cartes sous
                                        450 OVR, active des Ententes d’équipe
                                        officielles, déploie tes 3 titulaires et
                                        domine l’arène grâce à l’Initiative, au
                                        Perce-Armure et aux Relais tactiques.
                                    </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-3">
                                    <Link
                                        href="/arena/deck"
                                        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 px-5 py-3.5 font-comic-display text-sm font-black uppercase tracking-wider text-slate-950 shadow-lg transition"
                                    >
                                        <Wrench className="h-4 w-4" />
                                        <span>Deckbuilder (/arena/deck)</span>
                                    </Link>
                                </div>
                            </div>
                        </section>

                        <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_1.35fr] gap-6">
                            {/* Colonne Gauche : Deck sélectionné */}
                            <section className="surface-vault rounded-2xl border border-white/15 p-5 space-y-4">
                                <div className="flex items-center justify-between">
                                    <h2 className="font-comic-display text-lg font-extrabold uppercase tracking-wide text-white">
                                        1. Ton Deck de Combat
                                    </h2>
                                    <Link
                                        href="/arena/deck"
                                        className="text-xs font-bold text-amber-300 hover:underline"
                                    >
                                        Modifier / Créer →
                                    </Link>
                                </div>

                                {loading ? (
                                    <div className="h-48 animate-pulse rounded-xl bg-white/[0.04]" />
                                ) : decks.length === 0 ? (
                                    <div className="rounded-xl border border-dashed border-white/15 bg-black/40 p-6 text-center space-y-3">
                                        <Layers className="mx-auto h-8 w-8 text-zinc-500" />
                                        <p className="text-sm font-bold text-white">
                                            Aucune escouade enregistrée
                                        </p>
                                        <p className="text-xs text-zinc-400">
                                            Forge ton deck personnalisé de 6
                                            cartes ou génère une escouade
                                            automatique depuis ta collection.
                                        </p>
                                        <div className="flex flex-wrap justify-center gap-2 pt-1">
                                            <Link
                                                href="/arena/deck"
                                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#ec1d24] px-4 py-2 text-xs font-bold text-white"
                                            >
                                                <Wrench className="h-3.5 w-3.5" />
                                                <span>Ouvrir le Deckbuilder</span>
                                            </Link>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    void handleQuickGenerateStarterDeck()
                                                }
                                                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-200 cursor-pointer"
                                            >
                                                <Wand2 className="h-3.5 w-3.5" />
                                                <span>Auto-Générer un Deck</span>
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <>
                                        <div className="flex flex-wrap gap-2">
                                            {decks.map((d) => (
                                                <button
                                                    key={d.id}
                                                    type="button"
                                                    onClick={() =>
                                                        setSelectedDeckId(d.id)
                                                    }
                                                    className={`rounded-xl border px-3.5 py-2 text-left text-xs font-bold transition cursor-pointer ${
                                                        selectedDeck?.id ===
                                                        d.id
                                                            ? 'border-[#ec1d24] bg-[#ec1d24]/20 text-white'
                                                            : 'border-white/10 bg-black/40 text-zinc-300 hover:bg-white/[0.06]'
                                                    }`}
                                                >
                                                    <span>{d.name}</span>
                                                    <span className="ml-2 font-mono text-[10px] text-amber-300">
                                                        {d.totalOvr}/450 OVR
                                                    </span>
                                                </button>
                                            ))}
                                        </div>

                                        {selectedDeck && (
                                            <div className="space-y-3 rounded-xl border border-white/10 bg-black/40 p-4">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <span
                                                        className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                                                            CAMP_METADATA[
                                                                selectedDeck
                                                                    .camp
                                                            ].accentBadge
                                                        }`}
                                                    >
                                                        {
                                                            CAMP_METADATA[
                                                                selectedDeck
                                                                    .camp
                                                            ].label
                                                        }
                                                    </span>
                                                    <span className="font-mono text-xs font-bold text-emerald-300">
                                                        Total :{' '}
                                                        {selectedDeck.totalOvr}{' '}
                                                        / 450 OVR
                                                    </span>
                                                </div>

                                                {/* Miniatures des 6 cartes */}
                                                <div className="grid grid-cols-6 gap-2">
                                                    {selectedDeckCards.map(
                                                        (card) => {
                                                            const img =
                                                                resolveMarvelCardImage(
                                                                    card.id,
                                                                    card.image_url
                                                                );
                                                            const isStarter =
                                                                selectedDeck.starterCardIds.includes(
                                                                    card.id
                                                                );
                                                            return (
                                                                <button
                                                                    key={
                                                                        card.id
                                                                    }
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setZoomedCard(
                                                                            card
                                                                        )
                                                                    }
                                                                    className={`relative aspect-[3/4] overflow-hidden rounded-lg border bg-zinc-950 cursor-pointer ${
                                                                        isStarter
                                                                            ? 'border-amber-400 ring-1 ring-amber-400/50'
                                                                            : 'border-white/15'
                                                                    }`}
                                                                >
                                                                    <Image
                                                                        src={
                                                                            img
                                                                        }
                                                                        alt={
                                                                            card.name
                                                                        }
                                                                        fill
                                                                        sizes="90px"
                                                                        unoptimized
                                                                        className="object-cover object-top"
                                                                    />
                                                                    <div className="absolute inset-x-0 bottom-0 bg-black/75 px-1 py-0.5">
                                                                        <p className="truncate font-comic-display text-[9px] font-bold text-white">
                                                                            {
                                                                                card.name
                                                                            }
                                                                        </p>
                                                                    </div>
                                                                </button>
                                                            );
                                                        }
                                                    )}
                                                </div>

                                                {/* Ententes actives */}
                                                <div className="flex flex-wrap gap-1.5 pt-1">
                                                    {selectedDeckSynergies.length ===
                                                    0 ? (
                                                        <span className="font-mono text-[10px] text-zinc-400">
                                                            Aucune Entente active
                                                        </span>
                                                    ) : (
                                                        selectedDeckSynergies.map(
                                                            (syn) => (
                                                                <span
                                                                    key={syn.id}
                                                                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold ${syn.accentColor}`}
                                                                >
                                                                    <Sparkles className="h-3 w-3" />
                                                                    {syn.name} (
                                                                    {
                                                                        syn.matchedCount
                                                                    }
                                                                    ) •{' '}
                                                                    {formatSynergyBonuses(
                                                                        syn.bonusesPct
                                                                    ).join(' ')}
                                                                </span>
                                                            )
                                                        )
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                    </>
                                )}
                            </section>

                            {/* Colonne Droite : Choix du Mode (Simulateur IA vs PvP) */}
                            <section className="surface-vault rounded-2xl border border-white/15 p-5 space-y-4">
                                <div className="flex items-center justify-between gap-2">
                                    <h2 className="font-comic-display text-lg font-extrabold uppercase tracking-wide text-white">
                                        2. Mode d’Affrontement
                                    </h2>

                                    <div className="inline-flex rounded-xl border border-white/10 bg-black/50 p-1">
                                        <button
                                            type="button"
                                            onClick={() => setArenaTab('ai')}
                                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                                                arenaTab === 'ai'
                                                    ? 'bg-[#ec1d24] text-white'
                                                    : 'text-zinc-400 hover:text-white'
                                            }`}
                                        >
                                            <Bot className="h-3.5 w-3.5" />
                                            <span>S.H.I.E.L.D. Simulator</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setArenaTab('pvp')}
                                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                                                arenaTab === 'pvp'
                                                    ? 'bg-sky-500 text-slate-950'
                                                    : 'text-zinc-400 hover:text-white'
                                            }`}
                                        >
                                            <Globe className="h-3.5 w-3.5" />
                                            <span>Salons PvP</span>
                                        </button>
                                    </div>
                                </div>

                                {arenaTab === 'ai' ? (
                                    <div className="space-y-4">
                                        <div className="grid grid-cols-1 gap-3">
                                            {(
                                                [
                                                    'recruit',
                                                    'veteran',
                                                    'omega',
                                                ] as AIDifficulty[]
                                            ).map((lvl) => {
                                                const meta =
                                                    AI_DIFFICULTY_METADATA[lvl];
                                                const active =
                                                    difficulty === lvl;
                                                return (
                                                    <button
                                                        key={lvl}
                                                        type="button"
                                                        onClick={() =>
                                                            setDifficulty(lvl)
                                                        }
                                                        className={`rounded-xl border p-4 text-left transition cursor-pointer ${
                                                            active
                                                                ? 'border-[#ec1d24] bg-[#ec1d24]/15 shadow-[0_0_25px_rgba(236,29,36,0.2)]'
                                                                : 'border-white/10 bg-black/40 hover:border-white/25'
                                                        }`}
                                                    >
                                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                                            <div className="flex items-center gap-2">
                                                                <span className="font-comic-display text-base font-black uppercase text-white">
                                                                    {meta.title}
                                                                </span>
                                                                <span
                                                                    className={`rounded border px-2 py-0.5 font-mono text-[10px] font-bold ${meta.badgeClass}`}
                                                                >
                                                                    {
                                                                        meta.codename
                                                                    }
                                                                </span>
                                                            </div>
                                                            <span className="font-mono text-[10px] text-zinc-400">
                                                                Entraînement • 0
                                                                CR
                                                            </span>
                                                        </div>
                                                        <p className="mt-1.5 text-xs text-zinc-300">
                                                            {meta.description}
                                                        </p>
                                                    </button>
                                                );
                                            })}
                                        </div>

                                        <button
                                            id="start-ai-battle-btn"
                                            type="button"
                                            disabled={!selectedDeck}
                                            onClick={handleLaunchAISimulator}
                                            className="w-full flex items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-[#ec1d24] via-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 disabled:opacity-40 py-3.5 font-comic-display text-base font-black uppercase tracking-wider text-white shadow-[0_10px_30px_rgba(236,29,36,0.4)] transition cursor-pointer"
                                        >
                                            <Swords className="h-5 w-5" />
                                            <span>
                                                Lancer la Simulation 3v3
                                            </span>
                                        </button>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        <div className="rounded-xl border border-sky-400/25 bg-sky-950/20 p-4 space-y-2">
                                            <p className="text-xs sm:text-sm font-semibold text-sky-200">
                                                Infrastructure PvP Supabase
                                                active
                                            </p>
                                            <p className="text-xs text-zinc-300">
                                                Ouvre un salon avec ton deck
                                                actuel ou rejoins le défi d’un
                                                autre agent connecté : le moteur
                                                serveur résout simultanément les
                                                tours et l’initiative.
                                            </p>
                                            {supabaseReady && (
                                                <button
                                                    type="button"
                                                    disabled={
                                                        !selectedDeck ||
                                                        loadingPvp
                                                    }
                                                    onClick={() =>
                                                        void handleCreatePvpLobby()
                                                    }
                                                    className="mt-2 inline-flex items-center gap-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 px-4 py-2.5 font-comic-display text-xs font-black uppercase tracking-wider text-slate-950 transition cursor-pointer"
                                                >
                                                    <Swords className="h-4 w-4" />
                                                    <span>
                                                        Ouvrir un Salon de Défi
                                                        3v3
                                                    </span>
                                                </button>
                                            )}
                                        </div>

                                        <div className="space-y-2">
                                            <p className="font-mono text-[11px] uppercase text-zinc-400">
                                                Salons ouverts (
                                                {
                                                    pvpLobbies.filter(
                                                        (m) =>
                                                            m.status ===
                                                            'waiting_opponent'
                                                    ).length
                                                }
                                                )
                                            </p>
                                            {pvpLobbies.filter(
                                                (m) =>
                                                    m.status ===
                                                    'waiting_opponent'
                                            ).length === 0 ? (
                                                <div className="rounded-xl border border-white/10 bg-black/35 py-6 text-center text-xs text-zinc-400">
                                                    Aucun adversaire en attente
                                                    actuellement. Ouvre un salon
                                                    ou entraîne-toi sur le
                                                    S.H.I.E.L.D. Simulator !
                                                </div>
                                            ) : (
                                                pvpLobbies
                                                    .filter(
                                                        (m) =>
                                                            m.status ===
                                                            'waiting_opponent'
                                                    )
                                                    .map((room) => (
                                                        <div
                                                            key={room.id}
                                                            className="flex items-center justify-between rounded-xl border border-white/10 bg-black/45 px-4 py-3"
                                                        >
                                                            <div>
                                                                <p className="font-comic-display text-sm font-bold text-white">
                                                                    Défi de{' '}
                                                                    {
                                                                        room
                                                                            .playerA
                                                                            .username
                                                                    }
                                                                </p>
                                                                <p className="font-mono text-[10px] text-zinc-400">
                                                                    {
                                                                        CAMP_METADATA[
                                                                            room
                                                                                .playerA
                                                                                .camp
                                                                        ].label
                                                                    }{' '}
                                                                    •{' '}
                                                                    {computeDeckTotalOvr(
                                                                        room
                                                                            .playerA
                                                                            .deckCards
                                                                    )}{' '}
                                                                    OVR
                                                                </p>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                disabled={
                                                                    !selectedDeck ||
                                                                    loadingPvp
                                                                }
                                                                onClick={() =>
                                                                    void handleJoinPvpLobby(
                                                                        room.id
                                                                    )
                                                                }
                                                                className="rounded-xl bg-[#ec1d24] px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                                                            >
                                                                Relever le Défi
                                                            </button>
                                                        </div>
                                                    ))
                                            )}
                                        </div>
                                    </div>
                                )}
                            </section>
                        </div>
                    </>
                )}

                {/* =============================================================
                    ÉCRAN 1.5 : SALON PVP EN ATTENTE D'ADVERSAIRE
                   ============================================================= */}
                {match && match.status === 'waiting_opponent' && (
                    <section className="surface-vault rounded-2xl border border-sky-400/40 p-10 text-center space-y-4">
                        <RefreshCw className="mx-auto h-10 w-10 animate-spin text-sky-400" />
                        <h2 className="font-comic-display text-2xl font-black uppercase text-white">
                            Salon PvP ouvert — En attente d’un challenger…
                        </h2>
                        <p className="text-xs sm:text-sm text-zinc-300">
                            Un autre joueur connecté peut rejoindre ton défi
                            depuis l’onglet Salons PvP de l’Arène.
                        </p>
                        <button
                            type="button"
                            onClick={() => setMatch(null)}
                            className="rounded-xl border border-white/15 bg-white/[0.06] px-4 py-2 text-xs font-bold text-zinc-200 cursor-pointer"
                        >
                            Quitter le salon
                        </button>
                    </section>
                )}

                {/* =============================================================
                    ÉCRAN 2 : SÉLECTION TACTIQUE DES 3 TITULAIRES PARMI LES 6
                   ============================================================= */}
                {match && match.status === 'selecting_starters' && mySide && oppSide && (
                    <section className="surface-vault rounded-2xl border border-white/15 p-6 space-y-6">
                        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
                            <div>
                                <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-amber-300">
                                    BRIEFING PRÉ-COMBAT S.H.I.E.L.D.
                                </span>
                                <h2 className="font-comic-display text-2xl sm:text-3xl font-black uppercase text-white">
                                    Choisis tes 3 Titulaires (sur 6)
                                </h2>
                                <p className="text-xs sm:text-sm text-zinc-400">
                                    Le 1er sélectionné entrera en pointe. Les
                                    Ententes de tes 6 cartes restent actives sur
                                    tes 3 combattants !
                                </p>
                            </div>

                            <div className="flex items-center gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => setMatch(null)}
                                    className="rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-bold text-zinc-300 cursor-pointer"
                                >
                                    Annuler
                                </button>
                                <button
                                    id="confirm-starters-btn"
                                    type="button"
                                    disabled={
                                        pickedStarters.length !==
                                        STARTER_CARDS_COUNT
                                    }
                                    onClick={handleConfirmStartersAndBegin}
                                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#ec1d24] via-red-600 to-rose-600 disabled:opacity-40 px-5 py-3 font-comic-display text-sm font-black uppercase tracking-wider text-white shadow-lg cursor-pointer"
                                >
                                    <Swords className="h-4 w-4" />
                                    <span>
                                        Engager le Combat (
                                        {pickedStarters.length}/3)
                                    </span>
                                </button>
                            </div>
                        </div>

                        {/* Radar escouade adverse */}
                        <div className="rounded-xl border border-red-400/25 bg-red-950/15 p-4 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-mono text-xs font-bold uppercase text-red-300">
                                    Radar Adverse : {oppSide.username} (
                                    {computeDeckTotalOvr(oppSide.deckCards)} OVR)
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                    {oppSide.activeSynergies.map((s) => (
                                        <span
                                            key={s.id}
                                            className="rounded border border-red-400/35 bg-black/50 px-2 py-0.5 font-mono text-[10px] text-red-200"
                                        >
                                            {s.name} ({s.matchedCount})
                                        </span>
                                    ))}
                                </div>
                            </div>
                            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                                {oppSide.deckCards.map((c) => {
                                    const img = resolveMarvelCardImage(
                                        c.id,
                                        c.image_url
                                    );
                                    return (
                                        <div
                                            key={c.id}
                                            className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/50 p-1.5"
                                        >
                                            <div className="relative h-10 w-8 shrink-0 overflow-hidden rounded">
                                                <Image
                                                    src={img}
                                                    alt={c.name}
                                                    fill
                                                    sizes="48px"
                                                    unoptimized
                                                    className="object-cover object-top"
                                                />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="truncate font-comic-display text-[11px] font-bold text-white">
                                                    {c.name}
                                                </p>
                                                <p className="font-mono text-[9px] text-zinc-400">
                                                    OVR {computeBaseCardOvr(c)}{' '}
                                                    • VIT {c.speed}
                                                </p>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Grille de tes 6 cartes pour choisir les 3 titulaires */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
                            {mySide.deckCards.map((card) => {
                                const orderIdx = pickedStarters.indexOf(card.id);
                                const isPicked = orderIdx !== -1;
                                const { effectiveStats } =
                                    computeCardEffectiveStats(
                                        card,
                                        mySide.activeSynergies
                                    );
                                const hp = computeFighterMaxHp(
                                    effectiveStats.durability
                                );
                                const img = resolveMarvelCardImage(
                                    card.id,
                                    card.image_url
                                );
                                const theme = CARD_RARITY_THEME[card.rarity];

                                return (
                                    <button
                                        key={card.id}
                                        type="button"
                                        onClick={() =>
                                            handleToggleStarterPick(card.id)
                                        }
                                        className={`group relative flex flex-col overflow-hidden rounded-xl border bg-zinc-950 text-left transition cursor-pointer ${
                                            isPicked
                                                ? 'border-amber-400 ring-2 ring-amber-400/60 -translate-y-1 shadow-[0_14px_32px_-8px_rgba(251,191,36,0.45)]'
                                                : 'border-white/15 opacity-75 hover:opacity-100'
                                        }`}
                                    >
                                        <div className="relative aspect-[3/3.8] w-full overflow-hidden">
                                            <Image
                                                src={img}
                                                alt={card.name}
                                                fill
                                                sizes="200px"
                                                unoptimized
                                                className="object-cover object-top"
                                            />
                                            <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black via-black/65 to-transparent" />

                                            <span
                                                className={`absolute left-2 top-2 rounded border bg-gradient-to-b px-1.5 py-0.5 font-mono text-[11px] font-black ${theme.ovrBg}`}
                                            >
                                                {computeBaseCardOvr(card)}
                                            </span>

                                            {isPicked && (
                                                <span className="absolute right-2 top-2 rounded-md bg-amber-400 px-2 py-0.5 font-mono text-[10px] font-black text-slate-950">
                                                    {orderIdx === 0
                                                        ? '#1 POINTE'
                                                        : `#${orderIdx + 1} RELAIS`}
                                                </span>
                                            )}

                                            <div className="absolute inset-x-2.5 bottom-2">
                                                <p className="truncate font-comic-display text-sm font-black text-white">
                                                    {card.name}
                                                </p>
                                                <p className="font-mono text-[10px] text-emerald-300">
                                                    PV {hp} • VIT{' '}
                                                    {effectiveStats.speed}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-2 gap-1 border-t border-white/10 bg-black/80 px-2.5 py-1.5 font-mono text-[9px] text-zinc-300">
                                            <span>
                                                PHY{' '}
                                                {effectiveStats.strength +
                                                    effectiveStats.combat}
                                            </span>
                                            <span>
                                                POU{' '}
                                                {effectiveStats.power +
                                                    effectiveStats.intelligence}
                                            </span>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </section>
                )}

                {/* =============================================================
                    ÉCRAN 3 : TERRAIN DE COMBAT 3v3 EN DIRECT
                   ============================================================= */}
                {match &&
                    (match.status === 'in_progress' ||
                        match.status === 'finished') &&
                    mySide &&
                    oppSide &&
                    myActiveFighter &&
                    oppActiveFighter && (
                        <div className="space-y-5">
                            {/* Barre HUD Supérieure : Tour, Initiative & Quitter */}
                            <section className="surface-vault flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 px-5 py-3.5">
                                <div className="flex items-center gap-3">
                                    <span className="rounded-lg bg-[#ec1d24] px-3 py-1 font-comic-display text-sm font-black uppercase tracking-wider text-white">
                                        Tour {match.turn} / {match.maxTurns}
                                    </span>
                                    <span className="font-mono text-xs text-zinc-300">
                                        {myActiveFighter.effectiveStats.speed >=
                                        oppActiveFighter.effectiveStats.speed ? (
                                            <strong className="text-emerald-300">
                                                ⚡ Initiative :{' '}
                                                {myActiveFighter.card.name} (VIT{' '}
                                                {
                                                    myActiveFighter
                                                        .effectiveStats.speed
                                                }{' '}
                                                vs{' '}
                                                {
                                                    oppActiveFighter
                                                        .effectiveStats.speed
                                                }
                                                )
                                            </strong>
                                        ) : (
                                            <strong className="text-amber-300">
                                                ⚠️ Initiative adverse :{' '}
                                                {oppActiveFighter.card.name}{' '}
                                                (VIT{' '}
                                                {
                                                    oppActiveFighter
                                                        .effectiveStats.speed
                                                }{' '}
                                                vs{' '}
                                                {
                                                    myActiveFighter
                                                        .effectiveStats.speed
                                                }
                                                )
                                            </strong>
                                        )}
                                    </span>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => setMatch(null)}
                                    className="rounded-lg border border-white/15 bg-white/[0.05] hover:bg-white/[0.12] px-3 py-1.5 text-xs font-bold text-zinc-300 cursor-pointer"
                                >
                                    Quitter le combat
                                </button>
                            </section>

                            {/* Bannière de Fin de Match */}
                            {match.status === 'finished' && (
                                <motion.section
                                    initial={{ opacity: 0, scale: 0.96 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    className={`rounded-2xl border p-6 text-center space-y-3 ${
                                        didViewerWin
                                            ? 'border-emerald-400/50 bg-gradient-to-b from-emerald-950/70 to-black shadow-[0_0_45px_rgba(16,185,129,0.25)]'
                                            : 'border-red-400/50 bg-gradient-to-b from-red-950/70 to-black'
                                    }`}
                                >
                                    <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/50 px-3.5 py-1 font-mono text-xs font-bold uppercase text-amber-300">
                                        <Trophy className="h-4 w-4" />
                                        <span>
                                            {match.winnerSide === 'draw'
                                                ? 'ÉGALITÉ TACTIQUE'
                                                : didViewerWin
                                                ? 'VICTOIRE DÉCISIVE S.H.I.E.L.D.'
                                                : 'ESCOUADE NEUTRALISÉE'}
                                        </span>
                                    </div>
                                    <h2 className="font-comic-display text-3xl sm:text-4xl font-black uppercase text-white">
                                        {didViewerWin
                                            ? `Triomphe de ${mySide.username} !`
                                            : `${oppSide.username} remporte le duel`}
                                    </h2>
                                    {mvpFighter && (
                                        <p className="text-xs sm:text-sm text-zinc-300">
                                            MVP du combat :{' '}
                                            <strong className="text-amber-300">
                                                {mvpFighter.card.name}
                                            </strong>{' '}
                                            ({mvpFighter.totalDamageDealt} PV
                                            infligés au total)
                                        </p>
                                    )}
                                    <div className="flex flex-wrap justify-center gap-3 pt-2">
                                        {match.mode === 'ai' && (
                                            <button
                                                type="button"
                                                onClick={
                                                    handleLaunchAISimulator
                                                }
                                                className="inline-flex items-center gap-2 rounded-xl bg-[#ec1d24] hover:bg-red-500 px-5 py-2.5 font-comic-display text-sm font-black uppercase text-white cursor-pointer"
                                            >
                                                <RefreshCw className="h-4 w-4" />
                                                <span>Rejouer la Simulation</span>
                                            </button>
                                        )}
                                        <Link
                                            href="/arena/deck"
                                            className="inline-flex items-center gap-2 rounded-xl border border-amber-400/45 bg-amber-500/15 px-5 py-2.5 font-comic-display text-sm font-bold uppercase text-amber-200"
                                        >
                                            <Wrench className="h-4 w-4" />
                                            <span>Ajuster mon Deck</span>
                                        </Link>
                                    </div>
                                </motion.section>
                            )}

                            {/* Arène Face-à-Face : Mon Combattant vs Combattant Adverse */}
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                                {/* CÔTÉ JOUEUR */}
                                <FighterStagePanel
                                    side={mySide}
                                    activeFighter={myActiveFighter}
                                    isPlayerSide
                                    onInspectCard={(c) => setZoomedCard(c)}
                                    onQuickRelay={
                                        match.status === 'in_progress' &&
                                        mySide.energy >= 1
                                            ? (targetIdx) =>
                                                  void handleExecuteAction({
                                                      type: 'relay',
                                                      targetFighterIndex:
                                                          targetIdx,
                                                  })
                                            : undefined
                                    }
                                />

                                {/* CÔTÉ ADVERSE */}
                                <FighterStagePanel
                                    side={oppSide}
                                    activeFighter={oppActiveFighter}
                                    isPlayerSide={false}
                                    onInspectCard={(c) => setZoomedCard(c)}
                                />
                            </div>

                            {/* Console des 3 Actions par Tour */}
                            {match.status === 'in_progress' && (
                                <section className="surface-vault rounded-2xl border border-white/15 p-5 space-y-4">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <h3 className="font-comic-display text-base sm:text-lg font-black uppercase tracking-wide text-white">
                                            Ordres Tactiques —{' '}
                                            {myActiveFighter.card.name}
                                        </h3>
                                        <span className="font-mono text-xs font-bold text-amber-300">
                                            Énergie disponible : ⚡{' '}
                                            {mySide.energy} / {mySide.maxEnergy}{' '}
                                            (+1 ⚡ passif en fin de tour)
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                                        {/* ACTION 1 : ATTAQUE PHYSIQUE (0 ÉNERGIE) */}
                                        <button
                                            id="action-physical-btn"
                                            type="button"
                                            disabled={busyTurn}
                                            onClick={() =>
                                                void handleExecuteAction({
                                                    type: 'physical',
                                                })
                                            }
                                            className="group flex flex-col justify-between rounded-xl border border-amber-400/45 bg-gradient-to-b from-amber-500/15 to-black/60 hover:from-amber-500/25 p-4 text-left transition cursor-pointer disabled:opacity-50"
                                        >
                                            <div className="flex items-center justify-between">
                                                <span className="inline-flex items-center gap-1.5 font-comic-display text-base font-black uppercase text-white">
                                                    <Swords className="h-4 w-4 text-amber-400" />
                                                    Attaque Physique
                                                </span>
                                                <span className="rounded-md bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 font-mono text-[10px] font-extrabold text-emerald-300">
                                                    0 ⚡ • +1 ⚡ ÉLAN
                                                </span>
                                            </div>
                                            <p className="mt-2 text-xs text-zinc-300">
                                                Frappe directe basée sur{' '}
                                                <strong>FOR + CMB</strong> (réduite
                                                par l’Endurance adverse).
                                            </p>
                                            {physPreview && (
                                                <p className="mt-3 font-mono text-xs font-bold text-amber-300">
                                                    Estimation : ~
                                                    {physPreview.expectedDamage}{' '}
                                                    PV
                                                </p>
                                            )}
                                        </button>

                                        {/* ACTION 2 : ATTAQUE POUVOIR (2 ÉNERGIE • PERCE-ARMURE) */}
                                        <button
                                            id="action-power-btn"
                                            type="button"
                                            disabled={
                                                busyTurn || mySide.energy < 2
                                            }
                                            onClick={() =>
                                                void handleExecuteAction({
                                                    type: 'power',
                                                })
                                            }
                                            className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition ${
                                                mySide.energy >= 2
                                                    ? 'border-purple-400/65 bg-gradient-to-b from-purple-600/25 to-black/60 hover:from-purple-500/35 cursor-pointer shadow-[0_8px_24px_-8px_rgba(168,85,247,0.45)]'
                                                    : 'border-white/10 bg-black/40 opacity-45 cursor-not-allowed'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between">
                                                <span className="inline-flex items-center gap-1.5 font-comic-display text-base font-black uppercase text-white">
                                                    <Flame className="h-4 w-4 text-purple-300" />
                                                    Attaque Pouvoir
                                                </span>
                                                <span className="rounded-md bg-purple-500/25 border border-purple-400/50 px-2 py-0.5 font-mono text-[10px] font-extrabold text-purple-200">
                                                    2 ⚡ • PERCE-ARMURE
                                                </span>
                                            </div>
                                            <p className="mt-2 text-xs text-zinc-300">
                                                Décharge basée sur{' '}
                                                <strong>PUI + INT</strong>{' '}
                                                ignorant 100% de l’armure
                                                passive adverse.
                                            </p>
                                            {powerPreview && (
                                                <p className="mt-3 font-mono text-xs font-bold text-purple-300">
                                                    Estimation : ~
                                                    {
                                                        powerPreview.expectedDamage
                                                    }{' '}
                                                    PV (Perce-Armure)
                                                </p>
                                            )}
                                        </button>

                                        {/* ACTION 3 : RELAIS / DÉFENSE (1 ÉNERGIE) */}
                                        <div
                                            className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                                                mySide.energy >= 1
                                                    ? 'border-sky-400/55 bg-gradient-to-b from-sky-600/20 to-black/60'
                                                    : 'border-white/10 bg-black/40 opacity-45'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between">
                                                <span className="inline-flex items-center gap-1.5 font-comic-display text-base font-black uppercase text-white">
                                                    <Shield className="h-4 w-4 text-sky-300" />
                                                    Relais / Défense
                                                </span>
                                                <span className="rounded-md bg-sky-500/25 border border-sky-400/50 px-2 py-0.5 font-mono text-[10px] font-extrabold text-sky-200">
                                                    1 ⚡ • VIT + INT
                                                </span>
                                            </div>
                                            <p className="mt-2 text-xs text-zinc-300">
                                                Réduit les dégâts subis de{' '}
                                                <strong>50%+</strong> (avec soin
                                                léger) ou permute avec un allié
                                                titulaire protégé.
                                            </p>
                                            <div className="mt-3 flex flex-wrap gap-2">
                                                <button
                                                    id="action-defend-btn"
                                                    type="button"
                                                    disabled={
                                                        busyTurn ||
                                                        mySide.energy < 1
                                                    }
                                                    onClick={() =>
                                                        void handleExecuteAction(
                                                            { type: 'defend' }
                                                        )
                                                    }
                                                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 px-3 py-2 font-mono text-[11px] font-black text-slate-950 cursor-pointer"
                                                >
                                                    <Shield className="h-3.5 w-3.5" />
                                                    <span>Garde -50%</span>
                                                </button>

                                                {myBenchAlive.length > 0 && (
                                                    <button
                                                        type="button"
                                                        disabled={
                                                            busyTurn ||
                                                            mySide.energy < 1
                                                        }
                                                        onClick={() =>
                                                            setShowRelayMenu(
                                                                (v) => !v
                                                            )
                                                        }
                                                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-sky-300/50 bg-sky-950/60 hover:bg-sky-900/70 disabled:opacity-40 px-3 py-2 font-mono text-[11px] font-bold text-sky-200 cursor-pointer"
                                                    >
                                                        <ArrowRightLeft className="h-3.5 w-3.5" />
                                                        <span>Relayer</span>
                                                    </button>
                                                )}
                                            </div>

                                            {showRelayMenu &&
                                                myBenchAlive.length > 0 && (
                                                    <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-white/10 pt-2.5">
                                                        {myBenchAlive.map(
                                                            ({
                                                                fighter,
                                                                idx,
                                                            }) => (
                                                                <button
                                                                    key={
                                                                        fighter
                                                                            .card
                                                                            .id
                                                                    }
                                                                    type="button"
                                                                    onClick={() =>
                                                                        void handleExecuteAction(
                                                                            {
                                                                                type: 'relay',
                                                                                targetFighterIndex:
                                                                                    idx,
                                                                            }
                                                                        )
                                                                    }
                                                                    className="flex-1 rounded-lg bg-emerald-500/20 border border-emerald-400/45 px-2.5 py-1.5 text-left font-mono text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/30 cursor-pointer"
                                                                >
                                                                    →{' '}
                                                                    {
                                                                        fighter
                                                                            .card
                                                                            .name
                                                                    }{' '}
                                                                    (
                                                                    {
                                                                        fighter.currentHp
                                                                    }{' '}
                                                                    PV)
                                                                </button>
                                                            )
                                                        )}
                                                    </div>
                                                )}
                                        </div>
                                    </div>
                                </section>
                            )}

                            {/* Journal Tactique de Combat */}
                            <section className="surface-vault rounded-2xl border border-white/12 p-5 space-y-3">
                                <h3 className="font-comic-display text-sm font-extrabold uppercase tracking-wider text-zinc-300">
                                    Journal Tactique S.H.I.E.L.D.
                                </h3>
                                <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                                    {match.logs.map((entry) => (
                                        <div
                                            key={entry.id}
                                            className={`flex items-start justify-between gap-3 rounded-lg border px-3 py-2 text-xs ${
                                                entry.actorSide ===
                                                viewerSideKey
                                                    ? 'border-sky-400/20 bg-sky-950/15 text-zinc-100'
                                                    : 'border-red-400/20 bg-red-950/15 text-zinc-200'
                                            }`}
                                        >
                                            <div>
                                                <span className="mr-2 rounded bg-black/50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                                                    T{entry.turn}
                                                </span>
                                                <span>{entry.summary}</span>
                                            </div>
                                            {entry.armorPierced && (
                                                <span className="shrink-0 rounded bg-purple-500/25 px-1.5 py-0.5 font-mono text-[9px] font-bold text-purple-200">
                                                    PERCE-ARMURE
                                                </span>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </section>
                        </div>
                    )}
            </main>

            <CardDetailModal
                card={zoomedCard}
                quantity={1}
                onClose={() => setZoomedCard(null)}
            />
        </div>
    );
}

// ============================================================================
// Sous-composant Panneau Combattant Actif + 2 Titulaires en Réserve
// ============================================================================

function FighterStagePanel({
    side,
    activeFighter,
    isPlayerSide,
    onInspectCard,
    onQuickRelay,
}: {
    side: BattleMatchState['playerA'];
    activeFighter: BattleFighterState;
    isPlayerSide: boolean;
    onInspectCard: (card: MarvelCard) => void;
    onQuickRelay?: (targetIndex: number) => void;
}) {
    const img = resolveMarvelCardImage(
        activeFighter.card.id,
        activeFighter.card.image_url
    );
    const theme = CARD_RARITY_THEME[activeFighter.card.rarity];
    const hpPct = Math.max(
        0,
        Math.min(
            100,
            Math.round((activeFighter.currentHp / activeFighter.maxHp) * 100)
        )
    );
    const stats = activeFighter.effectiveStats;
    const base = activeFighter.baseStats;

    return (
        <section
            className={`surface-vault rounded-2xl border p-5 space-y-4 ${
                isPlayerSide ? 'border-sky-400/35' : 'border-[#ec1d24]/35'
            }`}
        >
            {/* En-tête Camp + Jauge Énergie */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                    <div className="flex items-center gap-2">
                        <span
                            className={`font-comic-display text-base font-black uppercase ${
                                isPlayerSide ? 'text-sky-300' : 'text-red-300'
                            }`}
                        >
                            {side.username}
                        </span>
                        <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9px] uppercase text-zinc-300">
                            {CAMP_METADATA[side.camp].label}
                        </span>
                    </div>
                    {side.activeSynergies.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                            {side.activeSynergies.map((syn) => (
                                <span
                                    key={syn.id}
                                    className="inline-flex items-center gap-1 rounded border border-purple-400/35 bg-purple-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-purple-200"
                                >
                                    <Sparkles className="h-2.5 w-2.5" />
                                    {syn.name}
                                </span>
                            ))}
                        </div>
                    )}
                </div>

                {/* Cellules d'Énergie */}
                <div className="flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-black/50 px-3 py-1.5">
                    <Zap className="h-4 w-4 text-amber-400" />
                    <div className="flex items-center gap-1">
                        {Array.from({ length: side.maxEnergy }).map((_, i) => (
                            <span
                                key={i}
                                className={`h-2.5 w-4 rounded-sm transition-all ${
                                    i < side.energy
                                        ? 'bg-amber-400 shadow-[0_0_8px_#fbbf24]'
                                        : 'bg-white/10'
                                }`}
                            />
                        ))}
                    </div>
                    <span className="ml-1 font-mono text-xs font-black text-amber-200">
                        {side.energy}/{side.maxEnergy}
                    </span>
                </div>
            </div>

            {/* Combattant Actif */}
            <div className="grid grid-cols-1 sm:grid-cols-[155px_1fr] gap-4 items-center">
                <div
                    onClick={() => onInspectCard(activeFighter.card)}
                    className="relative mx-auto sm:mx-0 aspect-[3/4] w-[145px] sm:w-full overflow-hidden rounded-xl border-2 border-white/25 bg-zinc-950 shadow-xl cursor-pointer"
                >
                    <Image
                        src={img}
                        alt={activeFighter.card.name}
                        fill
                        sizes="180px"
                        unoptimized
                        className="object-cover object-top"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black to-transparent" />
                    <span
                        className={`absolute left-1.5 top-1.5 rounded border bg-gradient-to-b px-1.5 py-0.5 font-mono text-[10px] font-black ${theme.ovrBg}`}
                    >
                        {computeBaseCardOvr(activeFighter.card)}
                    </span>
                    {activeFighter.stanceLabel && (
                        <span className="absolute right-1.5 top-1.5 rounded bg-sky-400 px-1.5 py-0.5 font-mono text-[9px] font-black text-slate-950">
                            {activeFighter.stanceLabel}
                        </span>
                    )}
                    <div className="absolute inset-x-2 bottom-1.5">
                        <span
                            className={`inline-block rounded border px-1 font-mono text-[8px] font-bold uppercase ${theme.badgeClass}`}
                        >
                            {theme.label}
                        </span>
                    </div>
                </div>

                <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                        <h3 className="font-comic-display text-xl sm:text-2xl font-black uppercase text-white">
                            {activeFighter.card.name}
                        </h3>
                        <span className="inline-flex items-center gap-1 font-mono text-sm font-black text-emerald-300">
                            <Heart className="h-4 w-4 text-emerald-400" />
                            {activeFighter.currentHp} / {activeFighter.maxHp} PV
                        </span>
                    </div>

                    {/* Barre de PV animée */}
                    <div className="h-3.5 w-full overflow-hidden rounded-full border border-white/15 bg-black/65">
                        <div
                            className={`h-full transition-all duration-300 ${
                                hpPct > 50
                                    ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                                    : hpPct > 25
                                    ? 'bg-gradient-to-r from-amber-500 to-yellow-400'
                                    : 'bg-gradient-to-r from-red-600 to-rose-400'
                            }`}
                            style={{ width: `${hpPct}%` }}
                        />
                    </div>

                    {/* Grille des 6 Stats effectives (avec surbrillance si boostées par Entente) */}
                    <div className="grid grid-cols-3 gap-2">
                        {(
                            [
                                ['INT', stats.intelligence, base.intelligence],
                                ['FOR', stats.strength, base.strength],
                                ['VIT', stats.speed, base.speed],
                                ['END', stats.durability, base.durability],
                                ['PUI', stats.power, base.power],
                                ['CMB', stats.combat, base.combat],
                            ] as Array<[string, number, number]>
                        ).map(([code, val, raw]) => (
                            <div
                                key={code}
                                className="flex items-center justify-between rounded-lg border border-white/8 bg-black/45 px-2.5 py-1.5 font-mono text-xs"
                            >
                                <span className="text-zinc-400">{code}</span>
                                <span
                                    className={`font-bold ${
                                        val > raw
                                            ? 'text-emerald-300'
                                            : 'text-white'
                                    }`}
                                >
                                    {val}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Banc des 2 autres titulaires */}
            <div className="border-t border-white/10 pt-3">
                <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                    Escouade Titulaire (3v3)
                </p>
                <div className="grid grid-cols-3 gap-2.5">
                    {side.fighters.map((f, idx) => {
                        const isActive = idx === side.activeIndex;
                        const fPct = Math.round((f.currentHp / f.maxHp) * 100);
                        const fImg = resolveMarvelCardImage(
                            f.card.id,
                            f.card.image_url
                        );

                        return (
                            <div
                                key={f.card.id}
                                className={`relative flex items-center gap-2 rounded-xl border p-2 transition ${
                                    f.isKO
                                        ? 'border-red-900/40 bg-black/50 opacity-45 grayscale'
                                        : isActive
                                        ? 'border-amber-400/70 bg-amber-500/10'
                                        : 'border-white/10 bg-black/40'
                                }`}
                            >
                                <div className="relative h-11 w-9 shrink-0 overflow-hidden rounded-lg bg-zinc-900">
                                    <Image
                                        src={fImg}
                                        alt={f.card.name}
                                        fill
                                        sizes="50px"
                                        unoptimized
                                        className="object-cover object-top"
                                    />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="truncate font-comic-display text-xs font-bold text-white">
                                        {f.card.name}
                                    </p>
                                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                                        <div
                                            className="h-full bg-emerald-400"
                                            style={{ width: `${fPct}%` }}
                                        />
                                    </div>
                                    <div className="mt-0.5 flex items-center justify-between font-mono text-[9px] text-zinc-400">
                                        <span>
                                            {f.isKO
                                                ? 'K.O.'
                                                : `${f.currentHp}/${f.maxHp}`}
                                        </span>
                                        {isPlayerSide &&
                                            !isActive &&
                                            !f.isKO &&
                                            onQuickRelay && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        onQuickRelay(idx)
                                                    }
                                                    className="text-sky-300 hover:underline font-bold cursor-pointer"
                                                >
                                                    Relais 1⚡
                                                </button>
                                            )}
                                    </div>
                                </div>
                                {isActive && !f.isKO && (
                                    <Crown className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                                )}
                                {!isActive && !f.isKO && isPlayerSide && !onQuickRelay && (
                                    <Check className="h-3 w-3 text-zinc-500 shrink-0" />
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}
