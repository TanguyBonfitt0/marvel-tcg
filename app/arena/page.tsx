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
    ActiveBattleAnimationCue,
    BattleworldArenaStage,
} from '@/components/arena/BattleworldArenaStage';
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
    Flame,
    Globe,
    Layers,
    RefreshCw,
    Shield,
    Sparkles,
    Swords,
    Trophy,
    Wand2,
    Wrench,
} from 'lucide-react';

const sleep = (ms: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, ms));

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

    // État du combat & Chorégraphie Battleworld
    const [match, setMatch] = useState<BattleMatchState | null>(null);
    const [activeCue, setActiveCue] =
        useState<ActiveBattleAnimationCue | null>(null);
    const [pickedStarters, setPickedStarters] = useState<number[]>([]);
    const [showRelayMenu, setShowRelayMenu] = useState(false);
    const [logsOpen, setLogsOpen] = useState(false);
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

    // Synchronisation périodique légère en PvP lorsqu'on attend l'adversaire
    useEffect(() => {
        if (!supabaseReady || !match || match.mode !== 'pvp' || busyTurn) {
            return;
        }
        if (match.status === 'finished') return;

        const interval = setInterval(() => {
            fetch(`/api/arena/matches?matchId=${encodeURIComponent(match.id)}`, {
                cache: 'no-store',
            })
                .then((r) => (r.ok ? r.json() : null))
                .then((d: { match?: BattleMatchState } | null) => {
                    if (d?.match && d.match.turn !== match.turn) {
                        setMatch(d.match);
                    } else if (
                        d?.match &&
                        match.status === 'waiting_opponent' &&
                        d.match.status !== 'waiting_opponent'
                    ) {
                        setMatch(d.match);
                    }
                })
                .catch(() => undefined);
        }, 2500);

        return () => clearInterval(interval);
    }, [supabaseReady, match, busyTurn]);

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
        setLogsOpen(false);
        setActiveCue(null);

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
                    summary: `Les portails de Battleworld s’ouvrent ! ${updatedPlayerSide.fighters[0].card.name} fait face à ${match.playerB.fighters[0].card.name}.`,
                },
            ],
        });
    }

    /**
     * Séquenceur chorégraphique : rejoue visuellement chaque action du tour dans l'ordre exact
     * d'Initiative (ruée physique, rayon Perce-Armure, bouclier -50%, relais et impact PV).
     */
    async function playChoreographedTurn(
        beforeState: BattleMatchState,
        afterState: BattleMatchState,
        localSideKey: 'playerA' | 'playerB'
    ) {
        const turnEvents = afterState.logs.filter(
            (entry) =>
                entry.turn === beforeState.turn && entry.id !== 'intro-log'
        );

        const staged = JSON.parse(
            JSON.stringify(beforeState)
        ) as BattleMatchState;

        for (const f of [
            ...staged.playerA.fighters,
            ...staged.playerB.fighters,
        ]) {
            f.damageReductionRatio = 0;
            f.stanceLabel = null;
        }
        setMatch(JSON.parse(JSON.stringify(staged)) as BattleMatchState);

        for (const event of turnEvents) {
            const cueSide: 'left' | 'right' =
                event.actorSide === localSideKey ? 'left' : 'right';
            const actingSide =
                event.actorSide === 'playerA' ? staged.playerA : staged.playerB;
            const defendingSide =
                event.actorSide === 'playerA' ? staged.playerB : staged.playerA;

            if (event.actionType === 'defend') {
                actingSide.energy = Math.max(0, actingSide.energy - 1);
                const defender = actingSide.fighters[actingSide.activeIndex];
                if (defender) {
                    defender.damageReductionRatio = 0.5;
                    defender.stanceLabel = 'Garde -50%';
                    if (event.healedHp) {
                        defender.currentHp = Math.min(
                            defender.maxHp,
                            defender.currentHp + event.healedHp
                        );
                    }
                }
                setActiveCue({
                    actorSide: cueSide,
                    actionType: 'defend',
                    phase: 'impact',
                    fighterName: event.fighterName,
                    healedHp: event.healedHp,
                });
                setMatch(
                    JSON.parse(JSON.stringify(staged)) as BattleMatchState
                );
                await sleep(560);
            } else if (event.actionType === 'relay') {
                actingSide.energy = Math.max(0, actingSide.energy - 1);
                const incomingIdx = actingSide.fighters.findIndex(
                    (f) => f.card.name === event.fighterName && !f.isKO
                );
                if (incomingIdx !== -1) {
                    actingSide.activeIndex = incomingIdx;
                    actingSide.fighters[incomingIdx].damageReductionRatio = 0.5;
                    actingSide.fighters[incomingIdx].stanceLabel =
                        'Relais -50%';
                }
                setActiveCue({
                    actorSide: cueSide,
                    actionType: 'relay',
                    phase: 'impact',
                    fighterName: event.fighterName,
                });
                setMatch(
                    JSON.parse(JSON.stringify(staged)) as BattleMatchState
                );
                await sleep(580);
            } else {
                // Attaque Physique ou Attaque Pouvoir : Phase 1 (Élan / Rayon) -> Phase 2 (Impact & Perte PV)
                if (event.actionType === 'power') {
                    actingSide.energy = Math.max(0, actingSide.energy - 2);
                } else {
                    actingSide.energy = Math.min(
                        actingSide.maxEnergy,
                        actingSide.energy + 1
                    );
                }

                setActiveCue({
                    actorSide: cueSide,
                    actionType: event.actionType,
                    phase: 'windup',
                    fighterName: event.fighterName,
                });
                setMatch(
                    JSON.parse(JSON.stringify(staged)) as BattleMatchState
                );
                await sleep(260);

                const target =
                    defendingSide.fighters[defendingSide.activeIndex];
                if (target && typeof event.damageDealt === 'number') {
                    target.currentHp = Math.max(
                        0,
                        target.currentHp - event.damageDealt
                    );
                    if (target.currentHp <= 0) {
                        target.isKO = true;
                    }
                }

                setActiveCue({
                    actorSide: cueSide,
                    actionType: event.actionType,
                    phase: 'impact',
                    fighterName: event.fighterName,
                    damageDealt: event.damageDealt,
                    isCrit: event.isCrit,
                    armorPierced: event.armorPierced,
                    mitigated: event.mitigated,
                    koTargetName: event.koTargetName,
                });
                setMatch(
                    JSON.parse(JSON.stringify(staged)) as BattleMatchState
                );
                await sleep(620);

                if (target?.isKO) {
                    const nextIdx = defendingSide.fighters.findIndex(
                        (f) => !f.isKO
                    );
                    if (nextIdx !== -1) {
                        defendingSide.activeIndex = nextIdx;
                        setMatch(
                            JSON.parse(
                                JSON.stringify(staged)
                            ) as BattleMatchState
                        );
                        await sleep(240);
                    }
                }
            }
        }

        setActiveCue(null);
        setMatch(afterState);
    }

    const viewerSideKey: 'playerA' | 'playerB' =
        match &&
        viewerProfile &&
        match.playerB.playerId === viewerProfile.id
            ? 'playerB'
            : 'playerA';

    async function handleExecuteAction(command: BattleActionCommand) {
        if (!match || match.status !== 'in_progress' || busyTurn) return;
        setShowRelayMenu(false);

        if (match.mode === 'ai') {
            setBusyTurn(true);
            try {
                const snapshotBefore = match;
                const aiDecision = chooseAIBattleAction(
                    snapshotBefore,
                    'playerB'
                );
                const resolved = resolveBattleTurn(
                    snapshotBefore,
                    command,
                    aiDecision
                );
                await playChoreographedTurn(
                    snapshotBefore,
                    resolved,
                    viewerSideKey
                );
            } finally {
                setBusyTurn(false);
            }
            return;
        }

        // Mode PvP serveur via /api/arena/matches
        setBusyTurn(true);
        try {
            const snapshotBefore = match;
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
                if (data.match.turn !== snapshotBefore.turn || data.match.status === 'finished') {
                    await playChoreographedTurn(
                        snapshotBefore,
                        data.match,
                        viewerSideKey
                    );
                } else {
                    setMatch(data.match);
                }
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

            <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 space-y-5">
                {errorBanner && (
                    <div className="rounded-xl border border-red-400/45 bg-red-950/45 px-4 py-3 text-xs sm:text-sm font-semibold text-red-200">
                        {errorBanner}
                    </div>
                )}

                {/* =============================================================
                    ÉCRAN 1 : HUB ARÈNE BATTLEWORLD (CHOIX DU DECK & NIVEAU IA / PVP)
                   ============================================================= */}
                {!match && (
                    <>
                        <section className="relative overflow-hidden rounded-2xl border border-white/15 p-6 sm:p-8 shadow-2xl">
                            <Image
                                src="/arena/battleworld.jpg"
                                alt="Battleworld Arena"
                                fill
                                sizes="1280px"
                                unoptimized
                                className="object-cover object-center opacity-40"
                            />
                            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#07080c] via-[#07080c]/85 to-[#07080c]/55" />
                            <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#ec1d24] via-amber-400 to-sky-400" />

                            <div className="relative flex flex-wrap items-center justify-between gap-6">
                                <div className="max-w-2xl space-y-2.5">
                                    <div className="inline-flex items-center gap-2 rounded-md border border-[#ec1d24]/45 bg-[#ec1d24]/20 px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-widest text-red-200">
                                        <Swords className="h-3.5 w-3.5" />
                                        <span>BATTLEWORLD • ARÈNE 3v3</span>
                                    </div>
                                    <h1 className="font-comic-display text-3xl sm:text-4xl font-black uppercase tracking-wide text-white">
                                        Arène Battleworld & S.H.I.E.L.D. Simulator
                                    </h1>
                                    <p className="text-sm text-zinc-200 leading-relaxed">
                                        Déploie tes héros et vilains face à face
                                        sur les falaises fracturées du
                                        Battleworld : compose une escouade de 6
                                        cartes sous 450 OVR, active tes Ententes
                                        et enchaîne assauts physiques, rayons
                                        Perce-Armure et relais tactiques.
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
                                        1. Ton Escouade Active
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
                                                Entrer dans le Battleworld 3v3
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
                                                autre agent connecté : les deux
                                                escouades s’affrontent en direct
                                                dans le Battleworld.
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
                            Portail Battleworld ouvert — En attente d’un
                            adversaire…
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
                    ÉCRAN 2 : SÉLECTION TACTIQUE DES 3 TITULAIRES AVANT DÉPLOIEMENT
                   ============================================================= */}
                {match && match.status === 'selecting_starters' && mySide && oppSide && (
                    <section className="relative overflow-hidden rounded-2xl border border-white/15 p-6 space-y-6">
                        <Image
                            src="/arena/battleworld.jpg"
                            alt="Battleworld Briefing"
                            fill
                            sizes="1280px"
                            unoptimized
                            className="object-cover object-center opacity-25"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-[#080a11]/85" />

                        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
                            <div>
                                <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-amber-300">
                                    DÉPLOIEMENT BATTLEWORLD
                                </span>
                                <h2 className="font-comic-display text-2xl sm:text-3xl font-black uppercase text-white">
                                    Choisis tes 3 Combattants Titulaires (sur 6)
                                </h2>
                                <p className="text-xs sm:text-sm text-zinc-300">
                                    Le #1 prendra la pointe sur la falaise
                                    gauche face à l’escouade adverse.
                                </p>
                            </div>

                            <div className="flex items-center gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => setMatch(null)}
                                    className="rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2.5 text-xs font-bold text-zinc-200 cursor-pointer"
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
                                        Déployer sur Battleworld (
                                        {pickedStarters.length}/3)
                                    </span>
                                </button>
                            </div>
                        </div>

                        {/* Radar escouade adverse */}
                        <div className="relative z-10 rounded-xl border border-red-400/25 bg-red-950/20 p-4 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-mono text-xs font-bold uppercase text-red-300">
                                    Escouade Adverse Détectée :{' '}
                                    {oppSide.username} (
                                    {computeDeckTotalOvr(oppSide.deckCards)} OVR)
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                    {oppSide.activeSynergies.map((s) => (
                                        <span
                                            key={s.id}
                                            className="rounded border border-red-400/35 bg-black/60 px-2 py-0.5 font-mono text-[10px] text-red-200"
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
                                            className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/55 p-1.5"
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

                        {/* Grille de tes 6 cartes */}
                        <div className="relative z-10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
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
                                                        : `#${orderIdx + 1} AILIER`}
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
                    ÉCRAN 3 : ARÈNE BATTLEWORLD 3v3 AVEC PERSONNAGES FACE À FACE
                   ============================================================= */}
                {match &&
                    (match.status === 'in_progress' ||
                        match.status === 'finished') &&
                    mySide &&
                    oppSide &&
                    myActiveFighter &&
                    oppActiveFighter && (
                        <div className="space-y-4">
                            {/* SCÈNE VISUELLE BATTLEWORLD 3v3 */}
                            <BattleworldArenaStage
                                turn={match.turn}
                                maxTurns={match.maxTurns}
                                leftSide={mySide}
                                rightSide={oppSide}
                                activeCue={activeCue}
                                onInspectCard={(c) => setZoomedCard(c)}
                                onQuickRelay={
                                    match.status === 'in_progress' &&
                                    !busyTurn &&
                                    mySide.energy >= 1
                                        ? (targetIdx) =>
                                              void handleExecuteAction({
                                                  type: 'relay',
                                                  targetFighterIndex: targetIdx,
                                              })
                                        : undefined
                                }
                                onQuitBattle={() => {
                                    setActiveCue(null);
                                    setMatch(null);
                                }}
                                onToggleLogs={() => setLogsOpen((v) => !v)}
                                logsOpen={logsOpen}
                                logsCount={match.logs.length}
                            />

                            {/* Écran de Victoire / Défaite */}
                            {match.status === 'finished' ? (
                                <motion.section
                                    initial={{ opacity: 0, y: 12 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className={`rounded-2xl border p-6 text-center space-y-3 ${
                                        didViewerWin
                                            ? 'border-emerald-400/50 bg-gradient-to-b from-emerald-950/75 to-black shadow-[0_0_45px_rgba(16,185,129,0.28)]'
                                            : 'border-red-400/50 bg-gradient-to-b from-red-950/75 to-black'
                                    }`}
                                >
                                    <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/50 px-3.5 py-1 font-mono text-xs font-bold uppercase text-amber-300">
                                        <Trophy className="h-4 w-4" />
                                        <span>
                                            {match.winnerSide === 'draw'
                                                ? 'ÉGALITÉ SUR BATTLEWORLD'
                                                : didViewerWin
                                                ? 'CHAMPION DU BATTLEWORLD !'
                                                : 'ESCOUADE VAINCUE'}
                                        </span>
                                    </div>
                                    <h2 className="font-comic-display text-3xl sm:text-4xl font-black uppercase text-white">
                                        {didViewerWin
                                            ? `Triomphe de ${mySide.username} !`
                                            : `${oppSide.username} remporte l’affrontement`}
                                    </h2>
                                    {mvpFighter && (
                                        <p className="text-xs sm:text-sm text-zinc-300">
                                            MVP du combat :{' '}
                                            <strong className="text-amber-300">
                                                {mvpFighter.card.name}
                                            </strong>{' '}
                                            ({mvpFighter.totalDamageDealt} PV
                                            infligés)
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
                                                <span>Rejouer un Duel</span>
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
                            ) : (
                                /* CONSOLE D'ACTIONS ARCADE SOUS L'ARÈNE */
                                <section className="surface-vault rounded-2xl border border-white/15 p-4 sm:p-5">
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                                        {/* ACTION 1 : ATTAQUE PHYSIQUE */}
                                        <button
                                            id="action-physical-btn"
                                            type="button"
                                            disabled={busyTurn}
                                            onClick={() =>
                                                void handleExecuteAction({
                                                    type: 'physical',
                                                })
                                            }
                                            className="group flex flex-col justify-between rounded-xl border border-amber-400/50 bg-gradient-to-b from-amber-500/20 to-black/70 hover:from-amber-500/30 p-3.5 text-left transition cursor-pointer disabled:opacity-45"
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="inline-flex items-center gap-1.5 font-comic-display text-base font-black uppercase text-white">
                                                    <Swords className="h-4 w-4 text-amber-400" />
                                                    Attaque Physique
                                                </span>
                                                <span className="rounded bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 font-mono text-[10px] font-extrabold text-emerald-300">
                                                    0 ⚡ • +1 ⚡
                                                </span>
                                            </div>
                                            <div className="mt-2 flex items-center justify-between text-xs">
                                                <span className="text-zinc-300">
                                                    Ruée CàC (
                                                    <strong>FOR + CMB</strong>)
                                                </span>
                                                {physPreview && (
                                                    <span className="font-mono font-black text-amber-300">
                                                        ~
                                                        {
                                                            physPreview.expectedDamage
                                                        }{' '}
                                                        PV
                                                    </span>
                                                )}
                                            </div>
                                        </button>

                                        {/* ACTION 2 : ATTAQUE POUVOIR PERCE-ARMURE */}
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
                                            className={`group flex flex-col justify-between rounded-xl border p-3.5 text-left transition ${
                                                mySide.energy >= 2 && !busyTurn
                                                    ? 'border-purple-400/75 bg-gradient-to-b from-purple-600/30 to-black/70 hover:from-purple-500/40 cursor-pointer shadow-[0_8px_24px_-8px_rgba(168,85,247,0.5)]'
                                                    : 'border-white/10 bg-black/45 opacity-45 cursor-not-allowed'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="inline-flex items-center gap-1.5 font-comic-display text-base font-black uppercase text-white">
                                                    <Flame className="h-4 w-4 text-purple-300" />
                                                    Attaque Pouvoir
                                                </span>
                                                <span className="rounded bg-purple-500/25 border border-purple-400/50 px-2 py-0.5 font-mono text-[10px] font-extrabold text-purple-200">
                                                    2 ⚡ • PERCE-ARMURE
                                                </span>
                                            </div>
                                            <div className="mt-2 flex items-center justify-between text-xs">
                                                <span className="text-zinc-300">
                                                    Rayon cosmique (
                                                    <strong>PUI + INT</strong>)
                                                </span>
                                                {powerPreview && (
                                                    <span className="font-mono font-black text-purple-300">
                                                        ~
                                                        {
                                                            powerPreview.expectedDamage
                                                        }{' '}
                                                        PV
                                                    </span>
                                                )}
                                            </div>
                                        </button>

                                        {/* ACTION 3 : RELAIS / GARDE -50% */}
                                        <div
                                            className={`flex flex-col justify-between rounded-xl border p-3.5 transition ${
                                                mySide.energy >= 1 && !busyTurn
                                                    ? 'border-sky-400/60 bg-gradient-to-b from-sky-600/25 to-black/70'
                                                    : 'border-white/10 bg-black/45 opacity-45'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="inline-flex items-center gap-1.5 font-comic-display text-base font-black uppercase text-white">
                                                    <Shield className="h-4 w-4 text-sky-300" />
                                                    Relais / Défense
                                                </span>
                                                <span className="rounded bg-sky-500/25 border border-sky-400/50 px-2 py-0.5 font-mono text-[10px] font-extrabold text-sky-200">
                                                    1 ⚡ • VIT + INT
                                                </span>
                                            </div>
                                            <div className="mt-2 flex gap-2">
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
                                                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 px-2.5 py-1.5 font-mono text-[11px] font-black text-slate-950 cursor-pointer"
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
                                                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-sky-300/50 bg-sky-950/70 hover:bg-sky-900/80 disabled:opacity-40 px-2.5 py-1.5 font-mono text-[11px] font-bold text-sky-200 cursor-pointer"
                                                    >
                                                        <ArrowRightLeft className="h-3.5 w-3.5" />
                                                        <span>Relayer</span>
                                                    </button>
                                                )}
                                            </div>

                                            {showRelayMenu &&
                                                myBenchAlive.length > 0 && (
                                                    <div className="mt-2 flex flex-wrap gap-1.5 border-t border-white/10 pt-2">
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
                                                                    className="flex-1 rounded-lg bg-emerald-500/20 border border-emerald-400/45 px-2 py-1 text-left font-mono text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/30 cursor-pointer"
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

                            {/* Tiroir Journal Tactique (affiché à la demande ou en fin de match) */}
                            {(logsOpen || match.status === 'finished') && (
                                <section className="surface-vault rounded-2xl border border-white/12 p-4 space-y-2.5">
                                    <h3 className="font-comic-display text-xs font-extrabold uppercase tracking-wider text-zinc-300">
                                        Historique des Échanges Battleworld
                                    </h3>
                                    <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                                        {match.logs.map((entry) => (
                                            <div
                                                key={entry.id}
                                                className={`flex items-start justify-between gap-3 rounded-lg border px-3 py-1.5 text-xs ${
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
                            )}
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
