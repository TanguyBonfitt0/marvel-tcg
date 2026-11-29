'use client';

import React, {
    Suspense,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { MARVEL_CATALOG, MARVEL_CARD_BY_ID } from '@/lib/marvel-catalog';
import {
    DEMO_CONQUEST_OWNED_INVENTORY,
    loadDemoArenaDecks,
    loadDemoConquestRoom,
} from '@/lib/arena-demo';
import { DEMO_SELF_ID, DEMO_SELF_USERNAME } from '@/lib/trade-helpers';
import {
    applySubmittedTurnPlacements,
    buildAuto6CardSquad,
    canStageCardPlacement,
    computeAIPlacementsForTurn,
    countSquadStats,
    createConquestMatch,
    generateAIBotSquad,
    getTurnOvrBudget,
    getUsedTurnBudget,
    MAX_CONQUEST_TURNS,
    PLAYABLE_CAMP_RULES,
    resolveSimultaneousTurn,
    SQUAD_SIZE,
    stageCardOnLocation,
    TURN_OVR_BUDGETS,
    unstageCardFromLocation,
} from '@/services/conquest-engine';
import {
    ConquestHandCardTile,
    ConquestLocationColumn,
} from '@/components/arena/ConquestLocationColumn';
import { Navbar } from '@/components/ui/Navbar';
import { CardDetailModal } from '@/components/cards/CardDetailModal';
import {
    AIDifficulty,
    ArenaDeck,
    ConquestMatchState,
    MarvelCard,
    MatchSideKey,
    PlayableCamp,
    PlayerProfile,
} from '@/types/tcg';
import {
    AlertTriangle,
    ArrowLeft,
    Bot,
    CheckCircle2,
    Clock,
    Copy,
    Crown,
    History,
    RotateCcw,
    Sparkles,
    Swords,
    Trophy,
    Users,
    Wrench,
} from 'lucide-react';

function parseDifficulty(raw: string | null): AIDifficulty {
    if (raw === 'recruit' || raw === 'veteran' || raw === 'omega') return raw;
    return 'veteran';
}

function resolveSquadCards(
    deck: ArenaDeck,
    cardMap: Map<number, MarvelCard>
): MarvelCard[] {
    const out: MarvelCard[] = [];
    for (const id of deck.cardIds) {
        const c = cardMap.get(id) || MARVEL_CARD_BY_ID.get(id);
        if (c) out.push(c);
    }
    return out;
}

function buildFallbackSquad(
    ownedCards: MarvelCard[],
    catalogCards: MarvelCard[],
    userId: string,
    username: string
): ArenaDeck {
    const pool = ownedCards.length >= SQUAD_SIZE ? ownedCards : catalogCards;
    for (const camp of ['good', 'bad'] as PlayableCamp[]) {
        const built = buildAuto6CardSquad(pool, camp, true);
        if (built && built.length === SQUAD_SIZE) {
            return {
                id: 'auto-temp-squad',
                userId,
                username,
                name: `Escouade ${PLAYABLE_CAMP_RULES[camp].label} (Auto)`,
                camp,
                cardIds: built.map((c) => c.id),
                averageOvr: countSquadStats(built).averageOvr,
                updatedAt: new Date().toISOString(),
            };
        }
    }

    const firstSix = catalogCards.slice(0, SQUAD_SIZE);
    return {
        id: 'auto-temp-squad',
        userId,
        username,
        name: 'Escouade S.H.I.E.L.D.',
        camp: 'good',
        cardIds: firstSix.map((c) => c.id),
        averageOvr: countSquadStats(firstSix).averageOvr,
        updatedAt: new Date().toISOString(),
    };
}

function ConquestBattleContent() {
    const searchParams = useSearchParams();
    const supabaseReady = isSupabaseConfigured();

    const roomParam = (searchParams.get('room') || '').trim().toUpperCase();
    const isPvpMode = roomParam.length === 4;
    const requestedDeckId = searchParams.get('deckId');
    const initialDifficulty = parseDifficulty(searchParams.get('difficulty'));

    const [loading, setLoading] = useState<boolean>(true);
    const [catalogCards, setCatalogCards] =
        useState<MarvelCard[]>(MARVEL_CATALOG);
    const [viewerId, setViewerId] = useState<string>(
        supabaseReady ? '' : DEMO_SELF_ID
    );
    const [viewerUsername, setViewerUsername] = useState<string>(
        supabaseReady ? 'Agent S.H.I.E.L.D.' : DEMO_SELF_USERNAME
    );
    const [viewerCredits, setViewerCredits] = useState<number | null>(
        supabaseReady ? null : 1250
    );
    const [isLoggedIn, setIsLoggedIn] = useState<boolean>(!supabaseReady);

    const [decks, setDecks] = useState<ArenaDeck[]>([]);
    const [selectedDeckId, setSelectedDeckId] = useState<string>(
        requestedDeckId || ''
    );
    const [difficulty, setDifficulty] =
        useState<AIDifficulty>(initialDifficulty);

    const [viewerSide, setViewerSide] = useState<MatchSideKey>('playerA');
    const [match, setMatch] = useState<ConquestMatchState | null>(null);
    const [selectedHandInstanceId, setSelectedHandInstanceId] = useState<
        string | null
    >(null);
    const [submittingTurn, setSubmittingTurn] = useState<boolean>(false);
    const [revealBanner, setRevealBanner] = useState<string | null>(null);
    const [warningMsg, setWarningMsg] = useState<string | null>(null);
    const [copiedCode, setCopiedCode] = useState<boolean>(false);
    const [zoomedCard, setZoomedCard] = useState<MarvelCard | null>(null);
    const [mobileLogOpen, setMobileLogOpen] = useState<boolean>(false);

    const channelRef = useRef<RealtimeChannel | null>(null);
    const lastSeenResolvedRef = useRef<number>(0);

    const cardMap = useMemo(() => {
        const m = new Map<number, MarvelCard>();
        for (const c of catalogCards) m.set(c.id, c);
        return m;
    }, [catalogCards]);

    const flashWarning = useCallback((msg: string) => {
        setWarningMsg(msg);
        window.setTimeout(() => {
            setWarningMsg((prev) => (prev === msg ? null : prev));
        }, 2500);
    }, []);

    const flashRevealBanner = useCallback((msg: string) => {
        setRevealBanner(msg);
        window.setTimeout(() => {
            setRevealBanner((prev) => (prev === msg ? null : prev));
        }, 2400);
    }, []);

    const startSoloBotMatch = useCallback(
        (
            squad: ArenaDeck,
            botDiff: AIDifficulty,
            activeCatalog: MarvelCard[],
            activeMap: Map<number, MarvelCard>,
            uid: string,
            uname: string
        ) => {
            const pCards = resolveSquadCards(squad, activeMap);
            const bot = generateAIBotSquad(activeCatalog, botDiff, squad.camp);
            const created = createConquestMatch({
                mode: 'ai',
                aiDifficulty: botDiff,
                playerA: {
                    id: uid,
                    username: uname,
                    camp: squad.camp,
                    squadCards: pCards,
                },
                playerB: {
                    id: bot.id,
                    username: bot.username,
                    camp: bot.camp,
                    squadCards: bot.squadCards,
                },
            });
            lastSeenResolvedRef.current = 0;
            setViewerSide('playerA');
            setSelectedHandInstanceId(null);
            setMatch(created);
        },
        []
    );

    // Chargement initial (Mode Solo Bot ou Salon PvP à 4 lettres)
    useEffect(() => {
        if (!supabaseReady) {
            const timer = window.setTimeout(() => {
                const demoDecks = loadDemoArenaDecks();
                const picked =
                    demoDecks.find((d) => d.id === requestedDeckId) ||
                    demoDecks[0];
                setDecks(demoDecks);
                if (picked) setSelectedDeckId(picked.id);

                if (isPvpMode) {
                    const demoRoom = loadDemoConquestRoom(roomParam);
                    if (demoRoom) {
                        setMatch(demoRoom);
                        setLoading(false);
                        return;
                    }
                }

                if (picked) {
                    const fallbackMap = new Map(
                        MARVEL_CATALOG.map((c) => [c.id, c])
                    );
                    startSoloBotMatch(
                        picked,
                        initialDifficulty,
                        MARVEL_CATALOG,
                        fallbackMap,
                        DEMO_SELF_ID,
                        DEMO_SELF_USERNAME
                    );
                }
                setLoading(false);
            }, 0);
            return () => window.clearTimeout(timer);
        }

        let cancelled = false;

        async function initOnline() {
            try {
                const decksRes = await fetch('/api/arena/decks', {
                    cache: 'no-store',
                });
                const decksData = await decksRes.json();
                if (cancelled) return;

                const liveCatalog: MarvelCard[] =
                    Array.isArray(decksData.catalogCards) &&
                    decksData.catalogCards.length > 0
                        ? decksData.catalogCards
                        : MARVEL_CATALOG;
                const liveMap = new Map(liveCatalog.map((c) => [c.id, c]));

                const prof = decksData.viewerProfile as PlayerProfile | null;
                const uid = prof?.id || DEMO_SELF_ID;
                const uname = prof?.username || 'Agent S.H.I.E.L.D.';
                const ownedCards: MarvelCard[] = Array.isArray(
                    decksData.ownedCollection
                )
                    ? decksData.ownedCollection.map(
                          (x: { card: MarvelCard }) => x.card
                      )
                    : [];

                let userDecks: ArenaDeck[] = Array.isArray(decksData.decks)
                    ? decksData.decks
                    : [];
                if (userDecks.length === 0) {
                    const sourceOwned =
                        ownedCards.length >= SQUAD_SIZE
                            ? ownedCards
                            : DEMO_CONQUEST_OWNED_INVENTORY.map((i) =>
                                  liveMap.get(i.cardId)
                              ).filter((c): c is MarvelCard => Boolean(c));
                    userDecks = [
                        buildFallbackSquad(sourceOwned, liveCatalog, uid, uname),
                    ];
                }

                const chosenSquad =
                    userDecks.find((d) => d.id === requestedDeckId) ||
                    userDecks[0];

                setCatalogCards(liveCatalog);
                setViewerId(uid);
                setViewerUsername(uname);
                setViewerCredits(prof?.credits ?? null);
                setIsLoggedIn(Boolean(prof));
                setDecks(userDecks);
                setSelectedDeckId(chosenSquad.id);

                if (isPvpMode) {
                    const roomRes = await fetch(
                        `/api/arena/matches?code=${encodeURIComponent(roomParam)}`,
                        { cache: 'no-store' }
                    );
                    const roomData = await roomRes.json();
                    if (!cancelled && roomRes.ok && roomData.match) {
                        // Si l'utilisateur n'est pas encore dans le salon et que le salon attend un adversaire, rejoindre automatiquement !
                        if (
                            !roomData.viewerSide &&
                            roomData.match.status === 'waiting_opponent'
                        ) {
                            const joinRes = await fetch('/api/arena/matches', {
                                method: 'POST',
                                headers: {
                                    'Content-Type': 'application/json',
                                },
                                body: JSON.stringify({
                                    action: 'join',
                                    roomCode: roomParam,
                                    camp: chosenSquad.camp,
                                    cardIds: chosenSquad.cardIds,
                                }),
                            });
                            const joinData = await joinRes.json();
                            if (!cancelled && joinRes.ok && joinData.match) {
                                setViewerSide(joinData.viewerSide || 'playerB');
                                setMatch(joinData.match as ConquestMatchState);
                                setLoading(false);
                                return;
                            }
                        }

                        setViewerSide(roomData.viewerSide || 'playerA');
                        lastSeenResolvedRef.current =
                            roomData.match.lastResolvedTurn || 0;
                        setMatch(roomData.match as ConquestMatchState);
                        setLoading(false);
                        return;
                    }
                }

                startSoloBotMatch(
                    chosenSquad,
                    initialDifficulty,
                    liveCatalog,
                    liveMap,
                    uid,
                    uname
                );
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        void initOnline();
        return () => {
            cancelled = true;
        };
    }, [
        supabaseReady,
        isPvpMode,
        roomParam,
        requestedDeckId,
        initialDifficulty,
        startSoloBotMatch,
    ]);

    // Synchronisation Temps Réel PvP (Supabase Realtime Broadcast + postgres_changes + polling de sécurité 2s)
    const fetchLatestPvpRoom = useCallback(async () => {
        if (!supabaseReady || !isPvpMode || !roomParam) return;
        try {
            const res = await fetch(
                `/api/arena/matches?code=${encodeURIComponent(roomParam)}`,
                { cache: 'no-store' }
            );
            if (!res.ok) return;
            const data = await res.json();
            if (!data.match) return;

            const nextMatch = data.match as ConquestMatchState;
            if (data.viewerSide) {
                setViewerSide(data.viewerSide as MatchSideKey);
            }

            if (nextMatch.lastResolvedTurn > lastSeenResolvedRef.current) {
                lastSeenResolvedRef.current = nextMatch.lastResolvedTurn;
                setSelectedHandInstanceId(null);
                flashRevealBanner(
                    `⚡ RÉVÉLATION DU TOUR ${nextMatch.lastResolvedTurn} !`
                );
            }

            setMatch((prev) => {
                // Conserver les placements locaux non encore verrouillés pendant la phase de réflexion du même tour
                if (
                    prev &&
                    prev.status === 'in_progress' &&
                    nextMatch.status === 'in_progress' &&
                    prev.turn === nextMatch.turn
                ) {
                    const mySideKey = data.viewerSide || viewerSide;
                    const myPrev =
                        mySideKey === 'playerA' ? prev.playerA : prev.playerB;
                    const myNext =
                        mySideKey === 'playerA'
                            ? nextMatch.playerA
                            : nextMatch.playerB;
                    if (
                        myPrev &&
                        myNext &&
                        myPrev.lockedTurn !== prev.turn &&
                        myNext.lockedTurn !== nextMatch.turn
                    ) {
                        if (mySideKey === 'playerA') {
                            return { ...nextMatch, playerA: myPrev };
                        }
                        return { ...nextMatch, playerB: myPrev };
                    }
                }
                return nextMatch;
            });
        } catch {
            // Ignorer les micro-coupures réseau
        }
    }, [supabaseReady, isPvpMode, roomParam, viewerSide, flashRevealBanner]);

    useEffect(() => {
        if (!supabaseReady || !isPvpMode || !roomParam) return;

        const supabase = createClient();
        const channel = supabase
            .channel(`conquest-room:${roomParam}`)
            .on('broadcast', { event: 'room_sync' }, () => {
                void fetchLatestPvpRoom();
            })
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'arena_matches',
                    filter: `room_code=eq.${roomParam}`,
                },
                () => {
                    void fetchLatestPvpRoom();
                }
            )
            .subscribe();

        channelRef.current = channel;

        // Notifier immédiatement l'hôte lorsqu'on vient de rejoindre le salon
        void channel.send({
            type: 'broadcast',
            event: 'room_sync',
            payload: { code: roomParam },
        });

        const pollId = window.setInterval(() => {
            void fetchLatestPvpRoom();
        }, 2000);

        return () => {
            window.clearInterval(pollId);
            channelRef.current = null;
            void supabase.removeChannel(channel);
        };
    }, [supabaseReady, isPvpMode, roomParam, fetchLatestPvpRoom]);

    const currentDeck = useMemo(
        () => decks.find((d) => d.id === selectedDeckId) || decks[0] || null,
        [decks, selectedDeckId]
    );

    const mySide = useMemo(() => {
        if (!match) return null;
        return viewerSide === 'playerA' ? match.playerA : match.playerB;
    }, [match, viewerSide]);

    const opponentSide = useMemo(() => {
        if (!match) return null;
        return viewerSide === 'playerA' ? match.playerB : match.playerA;
    }, [match, viewerSide]);

    const isTurnLocked = Boolean(
        match && mySide && mySide.lockedTurn === match.turn
    );

    const turnBudget = match ? getTurnOvrBudget(match.turn) : 65;
    const usedOvrThisTurn = mySide ? getUsedTurnBudget(mySide.staged) : 0;
    const remainingOvrBudget =
        turnBudget === null ? null : Math.max(0, turnBudget - usedOvrThisTurn);

    // ------------------------------------------------------------------------
    // Interactions de placement : Clic / Drag-and-Drop / Retrait / Validation
    // ------------------------------------------------------------------------

    function handleDeploySelectedToLocation(locationIndex: 0 | 1 | 2) {
        if (!match || !selectedHandInstanceId || isTurnLocked) return;

        const res = stageCardOnLocation(
            match,
            viewerSide,
            selectedHandInstanceId,
            locationIndex
        );
        if (!res.valid) {
            if (res.reason) flashWarning(res.reason);
            return;
        }
        setSelectedHandInstanceId(null);
        setMatch(res.state);
    }

    function handleUnstageCard(instanceId: string) {
        if (!match || isTurnLocked) return;
        setMatch(unstageCardFromLocation(match, viewerSide, instanceId));
    }

    async function handleValidateTurn() {
        if (
            !match ||
            !mySide ||
            match.status !== 'in_progress' ||
            isTurnLocked ||
            submittingTurn
        ) {
            return;
        }

        setSelectedHandInstanceId(null);

        // Mode Solo vs Bot IA : résolution simultanée directe avec animation
        if (match.mode === 'ai') {
            setSubmittingTurn(true);
            const aiMoves = computeAIPlacementsForTurn(match, 'playerB');
            const withPlayerLocked: ConquestMatchState = {
                ...match,
                playerA: {
                    ...match.playerA,
                    lockedTurn: match.turn,
                },
            };
            const withBotApplied = applySubmittedTurnPlacements(
                withPlayerLocked,
                'playerB',
                aiMoves
            );
            setMatch(withBotApplied.state);

            window.setTimeout(() => {
                const resolved = resolveSimultaneousTurn(withBotApplied.state);
                lastSeenResolvedRef.current = resolved.lastResolvedTurn;
                setMatch(resolved);
                setSubmittingTurn(false);
                flashRevealBanner(
                    `⚡ TOUR ${resolved.lastResolvedTurn} RÉVÉLÉ !`
                );
            }, 650);
            return;
        }

        // Mode PvP en ligne : envoyer les placements au serveur et notifier l'adversaire
        setSubmittingTurn(true);
        try {
            const placements = mySide.staged.map((s) => ({
                instanceId: s.instanceId,
                locationIndex: s.locationIndex,
            }));

            const res = await fetch('/api/arena/matches', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'submit_turn',
                    roomCode: match.roomCode,
                    placements,
                }),
            });
            const data = await res.json();
            if (!res.ok) {
                flashWarning(data.error || 'Impossible de valider ce tour.');
                return;
            }

            const updated = data.match as ConquestMatchState;
            if (updated.lastResolvedTurn > lastSeenResolvedRef.current) {
                lastSeenResolvedRef.current = updated.lastResolvedTurn;
                flashRevealBanner(
                    `⚡ RÉVÉLATION SIMULTANÉE DU TOUR ${updated.lastResolvedTurn} !`
                );
            }
            setMatch(updated);

            if (channelRef.current) {
                void channelRef.current.send({
                    type: 'broadcast',
                    event: 'room_sync',
                    payload: { code: match.roomCode },
                });
            }
        } catch {
            flashWarning('Erreur réseau lors de la validation du tour.');
        } finally {
            setSubmittingTurn(false);
        }
    }

    function handleCopyRoomCode() {
        if (!match) return;
        void navigator.clipboard?.writeText(match.roomCode);
        setCopiedCode(true);
        window.setTimeout(() => setCopiedCode(false), 1800);
    }

    if (loading || !match || !mySide) {
        return (
            <div className="min-h-screen bg-[#06080e] text-white">
                <Navbar
                    username={viewerUsername}
                    credits={viewerCredits}
                    isLoggedIn={isLoggedIn}
                />
                <div className="mx-auto flex max-w-4xl flex-col items-center justify-center px-4 py-28 text-center">
                    <div className="h-12 w-12 animate-spin rounded-full border-4 border-[#ec1d24] border-t-transparent mb-4" />
                    <p className="font-comic-display text-2xl uppercase tracking-wider text-white">
                        Ouverture des 3 Lieux Marvel…
                    </p>
                </div>
            </div>
        );
    }

    const myLocationsWon = match.locations.filter((l) =>
        viewerSide === 'playerA'
            ? l.playerAScore > l.playerBScore
            : l.playerBScore > l.playerAScore
    ).length;
    const oppLocationsWon = match.locations.filter((l) =>
        viewerSide === 'playerA'
            ? l.playerBScore > l.playerAScore
            : l.playerAScore > l.playerBScore
    ).length;

    const didViewerWin = match.winner === viewerSide;
    const isDraw = match.winner === 'draw';

    return (
        <div className="min-h-screen bg-[#06080e] text-white flex flex-col">
            <Navbar
                username={viewerUsername}
                credits={viewerCredits}
                isLoggedIn={isLoggedIn}
            />

            {/* Barre de commande supérieure */}
            <header className="border-b border-white/10 bg-zinc-950/90 backdrop-blur-md px-3 sm:px-6 py-2">
                <div className="mx-auto flex max-w-[1460px] flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <Link
                            href="/arena"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 transition"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            <span>Hub Arène</span>
                        </Link>
                        <Link
                            href="/arena/deck"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 px-2.5 py-1.5 text-xs font-semibold text-amber-200 transition"
                        >
                            <Wrench className="h-3.5 w-3.5" />
                            <span>Escouade (6c)</span>
                        </Link>

                        {match.mode === 'pvp' ? (
                            <button
                                type="button"
                                onClick={handleCopyRoomCode}
                                className="inline-flex items-center gap-1.5 rounded-full border border-purple-400/50 bg-purple-950/80 px-3 py-1 font-mono text-xs font-bold text-purple-200 cursor-pointer hover:border-purple-300"
                            >
                                <Users className="h-3.5 w-3.5 text-amber-300" />
                                <span>Salon : {match.roomCode}</span>
                                <Copy className="h-3 w-3 opacity-80" />
                                {copiedCode && (
                                    <span className="text-emerald-300">
                                        Copié !
                                    </span>
                                )}
                            </button>
                        ) : (
                            <span className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-zinc-900 px-3 py-1 text-[11px] text-zinc-300">
                                <Bot className="h-3.5 w-3.5 text-sky-400" />
                                <span>Entraînement Tactique vs Bot</span>
                            </span>
                        )}
                    </div>

                    {/* Sélecteurs Mode Solo (Escouade + Difficulté Bot + Rejouer) */}
                    <div className="flex flex-wrap items-center gap-2">
                        {match.mode === 'ai' && (
                            <>
                                {decks.length > 0 && (
                                    <select
                                        aria-label="Choisir ton escouade"
                                        value={selectedDeckId}
                                        onChange={(e) => {
                                            const id = e.target.value;
                                            setSelectedDeckId(id);
                                            const found = decks.find(
                                                (d) => d.id === id
                                            );
                                            if (found) {
                                                startSoloBotMatch(
                                                    found,
                                                    difficulty,
                                                    catalogCards,
                                                    cardMap,
                                                    viewerId,
                                                    viewerUsername
                                                );
                                            }
                                        }}
                                        className="rounded-lg border border-white/15 bg-zinc-900 px-2.5 py-1 text-xs font-semibold text-white focus:outline-none"
                                    >
                                        {decks.map((d) => (
                                            <option key={d.id} value={d.id}>
                                                {d.name} (
                                                {PLAYABLE_CAMP_RULES[d.camp].label}
                                                )
                                            </option>
                                        ))}
                                    </select>
                                )}

                                <div className="inline-flex rounded-lg border border-white/15 bg-zinc-900 p-0.5">
                                    {(
                                        [
                                            'recruit',
                                            'veteran',
                                            'omega',
                                        ] as AIDifficulty[]
                                    ).map((lvl) => {
                                        const active = difficulty === lvl;
                                        const labels: Record<
                                            AIDifficulty,
                                            string
                                        > = {
                                            recruit: 'Niv.1',
                                            veteran: 'Niv.2',
                                            omega: 'Oméga',
                                        };
                                        return (
                                            <button
                                                key={lvl}
                                                type="button"
                                                onClick={() => {
                                                    setDifficulty(lvl);
                                                    if (currentDeck) {
                                                        startSoloBotMatch(
                                                            currentDeck,
                                                            lvl,
                                                            catalogCards,
                                                            cardMap,
                                                            viewerId,
                                                            viewerUsername
                                                        );
                                                    }
                                                }}
                                                className={`rounded-md px-2.5 py-1 text-[11px] font-bold uppercase transition cursor-pointer ${
                                                    active
                                                        ? 'bg-[#ec1d24] text-white'
                                                        : 'text-zinc-400 hover:text-white'
                                                }`}
                                            >
                                                {labels[lvl]}
                                            </button>
                                        );
                                    })}
                                </div>

                                <button
                                    type="button"
                                    onClick={() => {
                                        if (currentDeck) {
                                            startSoloBotMatch(
                                                currentDeck,
                                                difficulty,
                                                catalogCards,
                                                cardMap,
                                                viewerId,
                                                viewerUsername
                                            );
                                        }
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    <span>Nouveaux Lieux</span>
                                </button>
                            </>
                        )}

                        <button
                            type="button"
                            onClick={() => setMobileLogOpen((v) => !v)}
                            className="xl:hidden inline-flex items-center gap-1 rounded-lg border border-white/15 bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 cursor-pointer"
                        >
                            <History className="h-3.5 w-3.5 text-amber-300" />
                            <span>Journal ({match.logs.length})</span>
                        </button>
                    </div>
                </div>
            </header>

            {/* Corps principal : Plateau 3 Lieux Marvel + Journal des Révélations */}
            <div className="mx-auto flex w-full max-w-[1460px] flex-1 gap-3 px-2 sm:px-4 py-3">
                {/* ========================================================= */}
                {/* PLATEAU CENTRAL : 3 COLONNES DE LIEUX + MAIN DE 6 CARTES   */}
                {/* ========================================================= */}
                <div className="relative flex-1 overflow-hidden rounded-3xl border-2 border-white/15 bg-zinc-950 shadow-2xl flex flex-col justify-between">
                    <Image
                        src="/arena/battleworld.jpg"
                        alt="Arène Marvel"
                        fill
                        priority
                        unoptimized
                        className="object-cover object-center opacity-35 pointer-events-none select-none"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/80 via-black/45 to-black/90" />

                    {/* Notifications animées */}
                    <AnimatePresence>
                        {revealBanner && (
                            <motion.div
                                key={revealBanner}
                                initial={{ opacity: 0, y: -14, scale: 0.9 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -8 }}
                                className="pointer-events-none absolute left-1/2 top-16 z-40 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-amber-300 bg-zinc-950/95 px-5 py-1.5 font-comic-display text-sm font-black uppercase tracking-wider text-amber-200 shadow-2xl"
                            >
                                {revealBanner}
                            </motion.div>
                        )}
                    </AnimatePresence>

                    <AnimatePresence>
                        {warningMsg && (
                            <motion.div
                                key={warningMsg}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: 6 }}
                                className="pointer-events-none absolute left-1/2 bottom-44 z-40 -translate-x-1/2 flex items-center gap-2 rounded-xl border-2 border-red-400 bg-red-950/95 px-4 py-2 text-xs sm:text-sm font-bold text-red-100 shadow-2xl"
                            >
                                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
                                <span>{warningMsg}</span>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* 1. Bandeau HUD Supérieur : Adversaire + Compteur de Tour (1..5) + Lieux contrôlés */}
                    <section className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-black/65 px-4 py-2.5 backdrop-blur-md">
                        <div className="flex items-center gap-2.5">
                            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-red-400/50 bg-red-950/70 font-comic-display text-sm font-black text-red-200">
                                VS
                            </span>
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="font-comic-display text-sm sm:text-base font-black uppercase text-white">
                                        {opponentSide
                                            ? opponentSide.username
                                            : 'En attente d’un pote…'}
                                    </span>
                                    {opponentSide && (
                                        <span
                                            className={`rounded border px-1.5 py-[1px] font-mono text-[9px] font-bold uppercase ${
                                                PLAYABLE_CAMP_RULES[
                                                    opponentSide.camp
                                                ].accentBadge
                                            }`}
                                        >
                                            {
                                                PLAYABLE_CAMP_RULES[
                                                    opponentSide.camp
                                                ].label
                                            }
                                        </span>
                                    )}
                                </div>
                                {opponentSide && (
                                    <p className="font-mono text-[10px] text-zinc-400">
                                        {opponentSide.lockedTurn === match.turn
                                            ? '✓ Adversaire prêt pour la révélation !'
                                            : 'Prépare ses placements secrets…'}
                                    </p>
                                )}
                            </div>
                        </div>

                        {/* Progression des 5 Tours & Budgets OVR */}
                        <div className="flex items-center gap-1.5">
                            {[1, 2, 3, 4, 5].map((t) => {
                                const b = TURN_OVR_BUDGETS[t];
                                const isCurrent = match.turn === t;
                                const isPast = match.turn > t;
                                return (
                                    <div
                                        key={t}
                                        className={`rounded-xl border px-2.5 py-1 text-center font-mono transition ${
                                            isCurrent
                                                ? 'border-amber-300 bg-amber-500/20 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.3)]'
                                                : isPast
                                                ? 'border-emerald-400/35 bg-emerald-950/40 text-emerald-300/80'
                                                : 'border-white/10 bg-zinc-900/70 text-zinc-500'
                                        }`}
                                    >
                                        <span className="block text-[9px] font-bold uppercase">
                                            T{t}
                                        </span>
                                        <span className="text-[10px] font-black">
                                            {b === null ? '∞' : b}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Score global de contrôle des 3 Lieux */}
                        <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-zinc-900/90 px-3 py-1.5 font-mono text-xs">
                            <Crown className="h-3.5 w-3.5 text-amber-300" />
                            <span>
                                Lieux :{' '}
                                <strong className="text-emerald-300">
                                    {myLocationsWon}
                                </strong>{' '}
                                -{' '}
                                <strong className="text-red-400">
                                    {oppLocationsWon}
                                </strong>
                            </span>
                        </div>
                    </section>

                    {/* 2. Salle d'attente PvP (si un ami n'a pas encore rejoint le code 4 lettres) */}
                    {match.status === 'waiting_opponent' ? (
                        <div className="relative z-20 flex flex-1 flex-col items-center justify-center p-6 text-center">
                            <div className="max-w-md rounded-3xl border-2 border-purple-400/60 bg-zinc-950/95 p-7 shadow-2xl space-y-4">
                                <Users className="mx-auto h-12 w-12 text-amber-300" />
                                <h2 className="font-comic-display text-2xl sm:text-3xl font-black uppercase text-white">
                                    Salon PvP Ouvert !
                                </h2>
                                <p className="text-sm text-zinc-300">
                                    Partage ce code à 4 lettres à ton pote pour qu’il
                                    rejoigne immédiatement les 3 Lieux :
                                </p>

                                <div className="flex items-center justify-center gap-3">
                                    <span className="rounded-2xl border-2 border-amber-300 bg-black px-6 py-3 font-mono text-3xl font-black tracking-[0.35em] text-amber-300 shadow-lg">
                                        {match.roomCode}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={handleCopyRoomCode}
                                        className="rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 px-4 py-3 text-xs font-bold uppercase text-white cursor-pointer"
                                    >
                                        {copiedCode ? 'Copié ✓' : 'Copier'}
                                    </button>
                                </div>

                                <p className="font-mono text-xs text-sky-300 flex items-center justify-center gap-1.5">
                                    <Clock className="h-3.5 w-3.5 animate-spin" />
                                    Synchronisation en direct active…
                                </p>
                            </div>
                        </div>
                    ) : (
                        /* 3. LES 3 GRANDES COLONNES DE LIEUX MARVEL AU CENTRE */
                        <section className="relative z-20 grid flex-1 grid-cols-1 md:grid-cols-3 gap-3 p-3 sm:p-4 items-stretch">
                            {match.locations.map((loc) => {
                                const myStagedHere = mySide.staged.filter(
                                    (s) => s.locationIndex === loc.index
                                );
                                const oppStagedCount = opponentSide
                                    ? opponentSide.stagedCountByLocation[
                                          loc.index
                                      ] || 0
                                    : 0;

                                const checkDeploy = selectedHandInstanceId
                                    ? canStageCardPlacement(
                                          match,
                                          viewerSide,
                                          selectedHandInstanceId,
                                          loc.index
                                      )
                                    : { allowed: false };

                                return (
                                    <ConquestLocationColumn
                                        key={loc.index}
                                        location={loc}
                                        viewerSide={viewerSide}
                                        currentTurn={match.turn}
                                        lastResolvedTurn={match.lastResolvedTurn}
                                        myStagedHere={myStagedHere}
                                        opponentStagedCount={oppStagedCount}
                                        canDropSelectedHere={checkDeploy.allowed}
                                        dropRestrictionReason={
                                            checkDeploy.reason
                                        }
                                        isSelectionActive={Boolean(
                                            selectedHandInstanceId
                                        )}
                                        isTurnLocked={isTurnLocked}
                                        onDeploySelectedHere={() =>
                                            handleDeploySelectedToLocation(
                                                loc.index
                                            )
                                        }
                                        onUnstageCard={handleUnstageCard}
                                        onInspectCard={(c) => setZoomedCard(c)}
                                    />
                                );
                            })}
                        </section>
                    )}

                    {/* 4. ZONE INFÉRIEURE : BUDGET OVR DU TOUR + MAIN DE 6 CARTES + BOUTON VALIDER LE TOUR */}
                    <section className="relative z-20 border-t border-white/15 bg-black/80 px-3 sm:px-5 py-3 backdrop-blur-md space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            {/* Jauge de Budget OVR du Tour courant */}
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-xl border border-amber-400/60 bg-amber-950/80 px-3 py-1 font-comic-display text-sm sm:text-base font-black uppercase text-amber-200">
                                    Tour {match.turn}/{MAX_CONQUEST_TURNS} • Budget :{' '}
                                    {turnBudget === null
                                        ? `${usedOvrThisTurn} / ILLIMITÉ`
                                        : `${usedOvrThisTurn} / ${turnBudget} OVR`}
                                </span>

                                {remainingOvrBudget !== null && (
                                    <span className="font-mono text-xs text-zinc-300">
                                        Reste :{' '}
                                        <strong className="text-emerald-300">
                                            {remainingOvrBudget} OVR
                                        </strong>
                                    </span>
                                )}

                                {selectedHandInstanceId && !isTurnLocked && (
                                    <span className="font-mono text-xs text-amber-300">
                                        → Clique sur l’un des 3 Lieux pour y poser ta
                                        carte face cachée !
                                    </span>
                                )}
                            </div>

                            {/* Bouton VALIDER LE TOUR */}
                            <button
                                id="validate-turn-btn"
                                type="button"
                                disabled={
                                    match.status !== 'in_progress' ||
                                    isTurnLocked ||
                                    submittingTurn
                                }
                                onClick={() => void handleValidateTurn()}
                                className={`inline-flex items-center gap-2 rounded-2xl border-2 px-5 py-2 font-comic-display text-sm sm:text-base font-black uppercase tracking-wider transition-all ${
                                    isTurnLocked || submittingTurn
                                        ? 'border-sky-400/50 bg-sky-950/80 text-sky-200 cursor-wait'
                                        : match.status !== 'in_progress'
                                        ? 'border-zinc-700 bg-zinc-900 text-zinc-500 cursor-not-allowed'
                                        : 'border-emerald-200 bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 shadow-[0_0_26px_rgba(16,185,129,0.65)] hover:scale-105 cursor-pointer'
                                }`}
                            >
                                <CheckCircle2 className="h-4 w-4" />
                                <span>
                                    {submittingTurn
                                        ? 'Révélation en cours…'
                                        : isTurnLocked
                                        ? 'Tour Validé — Attente adverse…'
                                        : `Valider le Tour ${match.turn}`}
                                </span>
                            </button>
                        </div>

                        {/* Main du joueur (6 cartes dès le départ, zéro RNG de pioche) */}
                        <div className="flex items-center justify-center gap-2.5 sm:gap-3 overflow-x-auto pt-1 pb-1">
                            {mySide.hand.length === 0 ? (
                                <p className="py-4 font-mono text-xs text-zinc-400">
                                    Toutes les cartes de ton escouade ont été déployées sur
                                    les Lieux !
                                </p>
                            ) : (
                                mySide.hand.map((hc) => {
                                    const fitsBudget =
                                        remainingOvrBudget === null ||
                                        hc.ovr <= remainingOvrBudget;
                                    const isSelected =
                                        selectedHandInstanceId === hc.instanceId;

                                    return (
                                        <ConquestHandCardTile
                                            key={hc.instanceId}
                                            handCard={hc}
                                            isSelected={isSelected}
                                            fitsTurnBudget={fitsBudget}
                                            isLockedTurn={isTurnLocked}
                                            onSelect={() =>
                                                setSelectedHandInstanceId(
                                                    (prev) =>
                                                        prev === hc.instanceId
                                                            ? null
                                                            : hc.instanceId
                                                )
                                            }
                                            onDragStartCard={() =>
                                                setSelectedHandInstanceId(
                                                    hc.instanceId
                                                )
                                            }
                                            onInspect={() =>
                                                setZoomedCard(hc.card)
                                            }
                                        />
                                    );
                                })
                            )}
                        </div>
                    </section>

                    {/* 5. Écran de Fin de Partie (Fin du Tour 5) */}
                    <AnimatePresence>
                        {match.status === 'finished' && (
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
                            >
                                <motion.div
                                    initial={{ scale: 0.86, y: 16 }}
                                    animate={{ scale: 1, y: 0 }}
                                    className="w-full max-w-md rounded-3xl border-2 border-amber-300/75 bg-zinc-950 p-6 text-center shadow-[0_0_60px_rgba(251,191,36,0.35)] space-y-4"
                                >
                                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-amber-300 bg-amber-500/20">
                                        {didViewerWin ? (
                                            <Trophy className="h-9 w-9 text-amber-300" />
                                        ) : (
                                            <Swords className="h-9 w-9 text-red-400" />
                                        )}
                                    </div>

                                    <h2 className="font-comic-display text-3xl font-black uppercase tracking-wide text-white">
                                        {didViewerWin
                                            ? 'Victoire Tactique !'
                                            : isDraw
                                            ? 'Égalité Cosmique !'
                                            : 'Défaite sur les Lieux'}
                                    </h2>

                                    <p className="text-sm text-zinc-200 leading-relaxed">
                                        {match.winReason}
                                    </p>

                                    <div className="grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-zinc-900/90 p-3 font-mono text-xs">
                                        {match.locations.map((l) => {
                                            const mSc =
                                                viewerSide === 'playerA'
                                                    ? l.playerAScore
                                                    : l.playerBScore;
                                            const oSc =
                                                viewerSide === 'playerA'
                                                    ? l.playerBScore
                                                    : l.playerAScore;
                                            return (
                                                <div key={l.index}>
                                                    <span className="block text-[10px] text-zinc-400">
                                                        Lieu {l.index + 1}
                                                    </span>
                                                    <strong
                                                        className={
                                                            mSc > oSc
                                                                ? 'text-emerald-300'
                                                                : mSc < oSc
                                                                ? 'text-red-400'
                                                                : 'text-zinc-200'
                                                        }
                                                    >
                                                        {mSc} - {oSc}
                                                    </strong>
                                                </div>
                                            );
                                        })}
                                    </div>

                                    <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                                        {match.mode === 'ai' ? (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (currentDeck) {
                                                        startSoloBotMatch(
                                                            currentDeck,
                                                            difficulty,
                                                            catalogCards,
                                                            cardMap,
                                                            viewerId,
                                                            viewerUsername
                                                        );
                                                    }
                                                }}
                                                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#ec1d24] to-amber-500 px-5 py-2.5 font-comic-display text-sm font-black uppercase tracking-wider text-white shadow-lg cursor-pointer"
                                            >
                                                <RotateCcw className="h-4 w-4" />
                                                <span>Rejouer</span>
                                            </button>
                                        ) : (
                                            <Link
                                                href="/arena"
                                                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#ec1d24] to-amber-500 px-5 py-2.5 font-comic-display text-sm font-black uppercase tracking-wider text-white shadow-lg"
                                            >
                                                <Users className="h-4 w-4" />
                                                <span>Nouveau Salon PvP</span>
                                            </Link>
                                        )}

                                        <Link
                                            href="/arena/deck"
                                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 px-4 py-2.5 text-xs font-bold uppercase text-zinc-200"
                                        >
                                            <Wrench className="h-4 w-4" />
                                            <span>Modifier l’Escouade</span>
                                        </Link>
                                    </div>
                                </motion.div>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>

                {/* ========================================================= */}
                {/* PANNEAU LATÉRAL : JOURNAL D'ACTIONS ANIMÉ DES RÉVÉLATIONS */}
                {/* ========================================================= */}
                <aside
                    className={`${
                        mobileLogOpen
                            ? 'fixed inset-x-3 bottom-3 top-20 z-50 flex'
                            : 'hidden xl:flex'
                    } w-auto xl:w-[310px] shrink-0 flex-col rounded-3xl border border-white/15 bg-zinc-950/95 p-4 shadow-2xl`}
                >
                    <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
                        <div className="flex items-center gap-2">
                            <History className="h-4 w-4 text-amber-400" />
                            <h2 className="font-comic-display text-base font-black uppercase tracking-wider text-white">
                                Journal des Révélations
                            </h2>
                        </div>
                        {mobileLogOpen && (
                            <button
                                type="button"
                                onClick={() => setMobileLogOpen(false)}
                                className="rounded-lg border border-white/15 px-2 py-0.5 text-xs text-zinc-300 cursor-pointer"
                            >
                                Fermer
                            </button>
                        )}
                    </div>

                    <div className="mb-3 rounded-2xl border border-white/10 bg-zinc-900/80 p-2.5 text-[10px] space-y-1 text-zinc-300">
                        <p>
                            <strong className="text-amber-300">Cogneur</strong> : -20 %
                            ennemi faible •{' '}
                            <strong className="text-purple-300">Cosmique</strong> : -8
                            tous ennemis
                        </p>
                        <p>
                            <strong className="text-cyan-300">Tacticien</strong> : coupe
                            Entente •{' '}
                            <strong className="text-sky-300">Colosse</strong> : +10 /
                            ennemi
                        </p>
                        <p>
                            <strong className="text-emerald-300">Vitesse</strong> :
                            sprinte T+1 si lieu perdu •{' '}
                            <Sparkles className="inline h-2.5 w-2.5 text-amber-300" />{' '}
                            <strong>Entente</strong> : +20 %
                        </p>
                    </div>

                    <div className="flex-1 space-y-2 overflow-y-auto pr-1">
                        <AnimatePresence initial={false}>
                            {match.logs.map((entry) => {
                                const isMine = entry.side === viewerSide;
                                const tone =
                                    entry.type === 'synergy'
                                        ? 'border-purple-400/55 bg-purple-950/65 text-purple-100'
                                        : entry.type === 'power'
                                        ? 'border-amber-400/50 bg-amber-950/50 text-amber-100'
                                        : entry.type === 'move'
                                        ? 'border-emerald-400/55 bg-emerald-950/55 text-emerald-100'
                                        : entry.type === 'reveal'
                                        ? isMine
                                            ? 'border-sky-400/40 bg-sky-950/45 text-zinc-100'
                                            : 'border-red-400/40 bg-red-950/45 text-red-100'
                                        : 'border-white/10 bg-zinc-900/80 text-zinc-300';

                                return (
                                    <motion.div
                                        key={entry.id}
                                        initial={{ opacity: 0, x: 12 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        className={`rounded-xl border px-3 py-2 text-xs leading-snug ${tone}`}
                                    >
                                        <div className="mb-0.5 flex items-center justify-between font-mono text-[9px] uppercase opacity-75">
                                            <span>{entry.actorUsername}</span>
                                            <span>Tour {entry.turn}</span>
                                        </div>
                                        <p>{entry.summary}</p>
                                    </motion.div>
                                );
                            })}
                        </AnimatePresence>
                    </div>
                </aside>
            </div>

            <CardDetailModal
                card={zoomedCard}
                quantity={1}
                onClose={() => setZoomedCard(null)}
            />
        </div>
    );
}

export default function ConquestBattlePage() {
    return (
        <Suspense
            fallback={
                <div className="min-h-screen bg-[#06080e] text-white flex items-center justify-center">
                    <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#ec1d24] border-t-transparent" />
                </div>
            }
        >
            <ConquestBattleContent />
        </Suspense>
    );
}
