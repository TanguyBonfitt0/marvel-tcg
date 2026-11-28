'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import {
    MARVEL_CATALOG,
    MARVEL_CARD_BY_ID,
    resolveMarvelCardImage,
} from '@/lib/marvel-catalog';
import {
    DEMO_HS_OWNED_INVENTORY,
    loadDemoArenaDecks,
} from '@/lib/arena-demo';
import { DEMO_SELF_ID, DEMO_SELF_USERNAME } from '@/lib/trade-helpers';
import { computeEnergyCurve } from '@/services/card-battle-stats';
import {
    AI_SIMULATOR_LEVELS,
    attackWithMinion,
    AttackTargetSpec,
    buildAuto12CardDeck,
    CAMP_DECK_RULES,
    computeNextAIMove,
    createHearthstoneMatch,
    DECK_SIZE,
    generateAISimulator12Deck,
    isTargetBlockedByRempart,
    MAX_BOARD_MINIONS,
    MAX_ENERGY_CRYSTALS,
    playCardFromHand,
    switchActiveTurn,
} from '@/services/hearthstone-engine';
import { Navbar } from '@/components/ui/Navbar';
import { CardDetailModal } from '@/components/cards/CardDetailModal';
import {
    HearthstoneBoardToken,
    HearthstoneHandCard,
} from '@/components/arena/HearthstoneMinionToken';
import {
    AIDifficulty,
    AlignmentCamp,
    ArenaDeck,
    HearthstoneMatchState,
    MarvelCard,
    PlayerProfile,
} from '@/types/tcg';
import {
    AlertTriangle,
    ArrowLeft,
    Bot,
    Crosshair,
    Flame,
    Heart,
    History,
    Layers,
    Lock,
    RotateCcw,
    Shield,
    Sparkles,
    Swords,
    Trophy,
    Wrench,
    Zap,
} from 'lucide-react';

function parseDifficulty(raw: string | null): AIDifficulty {
    if (raw === 'veteran' || raw === 'omega' || raw === 'recruit') {
        return raw;
    }
    return 'veteran';
}

function resolveDeckCards(
    deck: ArenaDeck,
    cardMap: Map<number, MarvelCard>
): MarvelCard[] {
    const resolved: MarvelCard[] = [];
    for (const id of deck.cardIds) {
        const card = cardMap.get(id) || MARVEL_CARD_BY_ID.get(id);
        if (card) resolved.push(card);
    }
    return resolved;
}

function buildFallbackDeckFromCollection(
    ownedCollection: Array<{ card: MarvelCard; quantity: number }>,
    catalogCards: MarvelCard[],
    userId: string,
    username: string
): ArenaDeck {
    const camps: AlignmentCamp[] = ['good', 'bad', 'neutral'];
    const sourcePool =
        ownedCollection.length >= 6
            ? ownedCollection
            : catalogCards.map((card) => ({ card, quantity: 2 }));

    for (const camp of camps) {
        const autoCards = buildAuto12CardDeck(sourcePool, camp, true);
        if (autoCards && autoCards.length === DECK_SIZE) {
            const curve = computeEnergyCurve(autoCards);
            return {
                id: 'auto-temp-12deck',
                userId,
                username,
                name: `Escouade ${CAMP_DECK_RULES[camp].label} (Auto)`,
                camp,
                cardIds: autoCards.map((c) => c.id),
                averageCost: curve.averageCost,
                updatedAt: new Date().toISOString(),
            };
        }
    }

    const fallbackGood = catalogCards.slice(0, DECK_SIZE);
    const curve = computeEnergyCurve(fallbackGood);
    return {
        id: 'auto-temp-12deck',
        userId,
        username,
        name: 'Escouade S.H.I.E.L.D. (Secours)',
        camp: 'good',
        cardIds: fallbackGood.map((c) => c.id),
        averageCost: curve.averageCost,
        updatedAt: new Date().toISOString(),
    };
}

function EnergyCrystalsBar({
    current,
    max,
    compact = false,
}: {
    current: number;
    max: number;
    compact?: boolean;
}) {
    return (
        <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-1 rounded-full border border-sky-400/50 bg-sky-950/85 px-2.5 py-0.5 font-comic-display text-xs sm:text-sm font-black text-sky-200 shadow">
                <Zap className="h-3.5 w-3.5 text-sky-300 fill-sky-300" />
                <span>
                    {current}/{max}
                </span>
            </div>
            {!compact && (
                <div className="hidden md:flex items-center gap-1">
                    {Array.from({ length: MAX_ENERGY_CRYSTALS }).map((_, idx) => {
                        const slot = idx + 1;
                        const isFilled = slot <= current;
                        const isUnlockedEmpty = slot > current && slot <= max;
                        return (
                            <span
                                key={slot}
                                title={`Cristal d'Énergie ${slot}`}
                                className={`h-3 w-3 rotate-45 rounded-[2px] border transition-all ${
                                    isFilled
                                        ? 'border-white bg-gradient-to-b from-sky-300 to-blue-600 shadow-[0_0_8px_#38bdf8]'
                                        : isUnlockedEmpty
                                        ? 'border-sky-400/60 bg-sky-950/70'
                                        : 'border-white/10 bg-zinc-900/50 opacity-45'
                                }`}
                            />
                        );
                    })}
                </div>
            )}
        </div>
    );
}

function BattleBoardContent() {
    const searchParams = useSearchParams();
    const supabaseReady = isSupabaseConfigured();

    const initialDifficulty = parseDifficulty(searchParams.get('difficulty'));
    const requestedDeckId = searchParams.get('deckId');

    const [loading, setLoading] = useState<boolean>(true);
    const [catalogCards, setCatalogCards] =
        useState<MarvelCard[]>(MARVEL_CATALOG);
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

    // État temps réel du duel Hearthstone (initialisé côté client après montage pour éviter tout décalage SSR)
    const [match, setMatch] = useState<HearthstoneMatchState | null>(null);

    const [selectedAttackerId, setSelectedAttackerId] = useState<string | null>(
        null
    );
    const [aiThinking, setAiThinking] = useState<boolean>(false);
    const [calloutBanner, setCalloutBanner] = useState<string | null>(null);
    const [warningToast, setWarningToast] = useState<string | null>(null);
    const [floatingDeltas, setFloatingDeltas] = useState<
        Record<string, string>
    >({});
    const [heroDelta, setHeroDelta] = useState<{
        player?: string | null;
        opponent?: string | null;
    }>({});
    const [zoomedCard, setZoomedCard] = useState<MarvelCard | null>(null);
    const [mobileLogOpen, setMobileLogOpen] = useState<boolean>(false);

    const matchSessionRef = useRef<number>(0);
    const timersRef = useRef<number[]>([]);

    const clearAllTimers = useCallback(() => {
        for (const id of timersRef.current) {
            window.clearTimeout(id);
        }
        timersRef.current = [];
    }, []);

    useEffect(() => {
        return () => clearAllTimers();
    }, [clearAllTimers]);

    const cardMap = useMemo(() => {
        const m = new Map<number, MarvelCard>();
        for (const c of catalogCards) m.set(c.id, c);
        return m;
    }, [catalogCards]);

    const triggerBanner = useCallback((text: string) => {
        setCalloutBanner(text);
        const t = window.setTimeout(() => {
            setCalloutBanner((prev) => (prev === text ? null : prev));
        }, 1650);
        timersRef.current.push(t);
    }, []);

    const triggerWarning = useCallback((text: string) => {
        setWarningToast(text);
        const t = window.setTimeout(() => {
            setWarningToast((prev) => (prev === text ? null : prev));
        }, 2300);
        timersRef.current.push(t);
    }, []);

    const flashMinionDelta = useCallback((instanceId: string, label: string) => {
        setFloatingDeltas((prev) => ({ ...prev, [instanceId]: label }));
        const t = window.setTimeout(() => {
            setFloatingDeltas((prev) => {
                const copy = { ...prev };
                delete copy[instanceId];
                return copy;
            });
        }, 1150);
        timersRef.current.push(t);
    }, []);

    const flashHeroDelta = useCallback(
        (side: 'player' | 'opponent', label: string) => {
            setHeroDelta((prev) => ({ ...prev, [side]: label }));
            const t = window.setTimeout(() => {
                setHeroDelta((prev) => ({ ...prev, [side]: null }));
            }, 1150);
            timersRef.current.push(t);
        },
        []
    );

    const launchNewMatch = useCallback(
        (
            targetDeck: ArenaDeck,
            targetDifficulty: AIDifficulty,
            activeCatalog: MarvelCard[],
            activeMap: Map<number, MarvelCard>,
            username: string
        ) => {
            clearAllTimers();
            matchSessionRef.current += 1;
            setAiThinking(false);
            setSelectedAttackerId(null);
            setCalloutBanner(null);
            setWarningToast(null);
            setFloatingDeltas({});
            setHeroDelta({});

            const pCards = resolveDeckCards(targetDeck, activeMap);
            const aiSetup = generateAISimulator12Deck(
                activeCatalog,
                targetDifficulty,
                targetDeck.camp
            );

            const fresh = createHearthstoneMatch({
                playerUsername: username,
                playerCamp: targetDeck.camp,
                playerDeckCards: pCards,
                opponentUsername: aiSetup.username,
                opponentCamp: aiSetup.camp,
                opponentDeckCards: aiSetup.deckCards,
                aiDifficulty: targetDifficulty,
            });
            setMatch(fresh);
        },
        [clearAllTimers]
    );

    // Chargement initial côté client (Supabase connecté ou mode démo hors-ligne)
    useEffect(() => {
        if (!supabaseReady) {
            const initTimer = window.setTimeout(() => {
                const demoDecks = loadDemoArenaDecks();
                const chosen =
                    demoDecks.find((d) => d.id === requestedDeckId) ||
                    demoDecks[0];
                if (chosen) {
                    const fallbackMap = new Map(
                        MARVEL_CATALOG.map((c) => [c.id, c])
                    );
                    setDecks(demoDecks);
                    setSelectedDeckId(chosen.id);
                    launchNewMatch(
                        chosen,
                        initialDifficulty,
                        MARVEL_CATALOG,
                        fallbackMap,
                        DEMO_SELF_USERNAME
                    );
                }
                setLoading(false);
            }, 0);
            return () => window.clearTimeout(initTimer);
        }

        let cancelled = false;

        fetch('/api/arena/decks', { cache: 'no-store' })
            .then((res) => res.json())
            .then((data) => {
                if (cancelled) return;
                const liveCatalog: MarvelCard[] =
                    Array.isArray(data.catalogCards) &&
                    data.catalogCards.length > 0
                        ? data.catalogCards
                        : MARVEL_CATALOG;
                const liveMap = new Map(liveCatalog.map((c) => [c.id, c]));

                const prof = data.viewerProfile as PlayerProfile | null;
                const uname = prof?.username || 'Agent S.H.I.E.L.D.';
                const owned: Array<{ card: MarvelCard; quantity: number }> =
                    Array.isArray(data.ownedCollection)
                        ? data.ownedCollection
                        : [];

                let loadedDecks: ArenaDeck[] = Array.isArray(data.decks)
                    ? data.decks
                    : [];

                if (loadedDecks.length === 0) {
                    const localFallback = loadDemoArenaDecks();
                    if (owned.length >= 8) {
                        loadedDecks = [
                            buildFallbackDeckFromCollection(
                                owned,
                                liveCatalog,
                                prof?.id || DEMO_SELF_ID,
                                uname
                            ),
                        ];
                    } else {
                        loadedDecks = localFallback.length
                            ? localFallback
                            : [
                                  buildFallbackDeckFromCollection(
                                      DEMO_HS_OWNED_INVENTORY.map((item) => ({
                                          card:
                                              liveMap.get(item.cardId) ||
                                              MARVEL_CATALOG[0],
                                          quantity: item.quantity,
                                      })),
                                      liveCatalog,
                                      prof?.id || DEMO_SELF_ID,
                                      uname
                                  ),
                              ];
                    }
                }

                const picked =
                    loadedDecks.find((d) => d.id === requestedDeckId) ||
                    loadedDecks[0];

                setCatalogCards(liveCatalog);
                setViewerUsername(uname);
                setViewerCredits(prof?.credits ?? null);
                setIsLoggedIn(Boolean(prof));
                setDecks(loadedDecks);
                setSelectedDeckId(picked.id);
                launchNewMatch(
                    picked,
                    initialDifficulty,
                    liveCatalog,
                    liveMap,
                    uname
                );
                setLoading(false);
            })
            .catch(() => {
                if (cancelled) return;
                const fallbackDecks = loadDemoArenaDecks();
                const picked = fallbackDecks[0];
                const fallbackMap = new Map(
                    MARVEL_CATALOG.map((c) => [c.id, c])
                );
                setDecks(fallbackDecks);
                setSelectedDeckId(picked.id);
                launchNewMatch(
                    picked,
                    initialDifficulty,
                    MARVEL_CATALOG,
                    fallbackMap,
                    DEMO_SELF_USERNAME
                );
                setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [supabaseReady, requestedDeckId, initialDifficulty, launchNewMatch]);

    const currentDeck = useMemo(
        () => decks.find((d) => d.id === selectedDeckId) || decks[0] || null,
        [decks, selectedDeckId]
    );

    // ------------------------------------------------------------------------
    // Actions du Joueur : Poser une carte / Sélectionner attaquant / Attaquer
    // ------------------------------------------------------------------------

    function handlePlayHandCard(handInstanceId: string) {
        if (
            !match ||
            match.status !== 'in_progress' ||
            match.activeSide !== 'player' ||
            aiThinking
        ) {
            return;
        }

        const handItem = match.player.hand.find(
            (h) => h.instanceId === handInstanceId
        );
        if (!handItem) return;

        if (match.player.board.length >= MAX_BOARD_MINIONS) {
            triggerWarning(
                `Plateau complet (${MAX_BOARD_MINIONS}/${MAX_BOARD_MINIONS} personnages max) !`
            );
            return;
        }
        if (match.player.energy < handItem.stats.cost) {
            triggerWarning(
                `Énergie insuffisante (${match.player.energy}/${handItem.stats.cost} ⚡) !`
            );
            return;
        }

        const prevSynergies = match.player.activeSynergies.length;
        const { state: nextState, effect } = playCardFromHand(
            match,
            'player',
            handInstanceId
        );
        setSelectedAttackerId(null);
        setMatch(nextState);

        if (effect?.keywordTriggered === 'deflagration' && effect.deflagrationTarget) {
            if (effect.deflagrationTarget.type === 'hero') {
                flashHeroDelta(
                    'opponent',
                    `-${effect.deflagrationTarget.damage} PV`
                );
                triggerBanner(
                    `💥 DÉFLAGRATION : ${effect.cardName} inflige ${effect.deflagrationTarget.damage} dégât(s) au Héros adverse !`
                );
            } else {
                flashMinionDelta(
                    effect.deflagrationTarget.instanceId,
                    `-${effect.deflagrationTarget.damage} PV`
                );
                triggerBanner(
                    `💥 DÉFLAGRATION : ${effect.cardName} frappe ${effect.deflagrationTarget.cardName} (-${effect.deflagrationTarget.damage}) !`
                );
            }
        } else if (effect?.keywordTriggered === 'stratege') {
            triggerBanner(`📘 STRATÈGE : ${effect.cardName} pioche 1 carte !`);
        } else if (nextState.player.activeSynergies.length > prevSynergies) {
            const syn = nextState.player.activeSynergies[0];
            if (syn) {
                triggerBanner(
                    `✨ ENTENTE ACTIVÉE : ${syn.name} (+${syn.atkBonus} ATK / +${syn.hpBonus} PV) !`
                );
            }
        }
    }

    function handleSelectPlayerMinion(minionId: string) {
        if (
            !match ||
            match.status !== 'in_progress' ||
            match.activeSide !== 'player' ||
            aiThinking
        ) {
            return;
        }

        const minion = match.player.board.find(
            (m) => m.instanceId === minionId
        );
        if (!minion) return;

        if (!minion.canAttack) {
            if (minion.attacksMadeThisTurn > 0) {
                triggerWarning(`${minion.card.name} a déjà attaqué ce tour-ci.`);
            } else {
                triggerWarning(
                    `${minion.card.name} vient d’arriver : il pourra attaquer au prochain tour (sauf Célérité).`
                );
            }
            return;
        }

        setSelectedAttackerId((prev) =>
            prev === minionId ? null : minionId
        );
    }

    function executePlayerAttack(target: AttackTargetSpec) {
        if (
            !match ||
            !selectedAttackerId ||
            match.status !== 'in_progress' ||
            match.activeSide !== 'player' ||
            aiThinking
        ) {
            return;
        }

        const attacker = match.player.board.find(
            (m) => m.instanceId === selectedAttackerId
        );
        if (!attacker) {
            setSelectedAttackerId(null);
            return;
        }

        if (isTargetBlockedByRempart(match.opponent.board, target)) {
            triggerWarning(
                '🛡️ Bloqué par REMPART ! Tu dois d’abord attaquer un personnage ennemi avec Rempart.'
            );
            return;
        }

        const defenderBefore =
            target.type === 'minion'
                ? match.opponent.board.find(
                      (m) => m.instanceId === target.instanceId
                  )
                : null;

        const res = attackWithMinion(
            match,
            'player',
            selectedAttackerId,
            target
        );

        if (!res.valid) {
            if (res.blockedReason) triggerWarning(res.blockedReason);
            return;
        }

        if (target.type === 'hero') {
            flashHeroDelta('opponent', `-${attacker.effectiveAtk} PV`);
            triggerBanner(
                `⚔️ ${attacker.card.name} frappe ${match.opponent.username} (-${attacker.effectiveAtk} PV) !`
            );
        } else if (defenderBefore) {
            flashMinionDelta(
                defenderBefore.instanceId,
                defenderBefore.hasArmor
                    ? 'ARMURE BRISÉE'
                    : `-${attacker.effectiveAtk} PV`
            );
            flashMinionDelta(
                attacker.instanceId,
                attacker.hasArmor
                    ? 'ARMURE BRISÉE'
                    : `-${defenderBefore.effectiveAtk} PV`
            );
        }

        setSelectedAttackerId(null);
        setMatch(res.state);
    }

    // ------------------------------------------------------------------------
    // Fin du Tour & Boucle Séquentielle Animée de l'IA S.H.I.E.L.D. Simulator
    // ------------------------------------------------------------------------

    function runSequentialAITurn(
        startingOpponentState: HearthstoneMatchState,
        sessionToken: number
    ) {
        const stepDelayMs = 700;

        const scheduleNextStep = (currentState: HearthstoneMatchState) => {
            const timerId = window.setTimeout(() => {
                if (matchSessionRef.current !== sessionToken) return;

                if (
                    currentState.status !== 'in_progress' ||
                    currentState.activeSide !== 'opponent'
                ) {
                    setAiThinking(false);
                    return;
                }

                const decision = computeNextAIMove(currentState);

                if (decision.type === 'play') {
                    const { state: afterPlay, effect } = playCardFromHand(
                        currentState,
                        'opponent',
                        decision.handInstanceId
                    );
                    setMatch(afterPlay);

                    if (effect) {
                        if (
                            effect.keywordTriggered === 'deflagration' &&
                            effect.deflagrationTarget
                        ) {
                            if (effect.deflagrationTarget.type === 'hero') {
                                flashHeroDelta(
                                    'player',
                                    `-${effect.deflagrationTarget.damage} PV`
                                );
                            } else {
                                flashMinionDelta(
                                    effect.deflagrationTarget.instanceId,
                                    `-${effect.deflagrationTarget.damage} PV`
                                );
                            }
                            triggerBanner(
                                `🤖 IA — DÉFLAGRATION : ${effect.cardName} !`
                            );
                        } else {
                            triggerBanner(
                                `🤖 ${afterPlay.opponent.username} invoque ${effect.cardName} !`
                            );
                        }
                    }

                    if (afterPlay.status !== 'in_progress') {
                        setAiThinking(false);
                        return;
                    }
                    scheduleNextStep(afterPlay);
                    return;
                }

                if (decision.type === 'attack') {
                    const aiAttacker = currentState.opponent.board.find(
                        (m) => m.instanceId === decision.attackerInstanceId
                    );
                    const pDefender =
                        decision.target.type === 'minion'
                            ? currentState.player.board.find(
                                  (m) =>
                                      m.instanceId ===
                                      (
                                          decision.target as {
                                              type: 'minion';
                                              instanceId: string;
                                          }
                                      ).instanceId
                              )
                            : null;

                    const atkRes = attackWithMinion(
                        currentState,
                        'opponent',
                        decision.attackerInstanceId,
                        decision.target
                    );

                    if (!atkRes.valid) {
                        // Sécurité anti-boucle : passer au tour du joueur
                        const backToPlayer = switchActiveTurn(currentState);
                        setMatch(backToPlayer);
                        setAiThinking(false);
                        triggerBanner(
                            `⚡ À TON TOUR — Tour ${backToPlayer.turn} (${backToPlayer.player.energy}/${backToPlayer.player.maxEnergy} ⚡)`
                        );
                        return;
                    }

                    if (aiAttacker) {
                        if (decision.target.type === 'hero') {
                            flashHeroDelta(
                                'player',
                                `-${aiAttacker.effectiveAtk} PV`
                            );
                            triggerBanner(
                                `💥 ${aiAttacker.card.name} attaque ton Héros (-${aiAttacker.effectiveAtk} PV) !`
                            );
                        } else if (pDefender) {
                            flashMinionDelta(
                                pDefender.instanceId,
                                pDefender.hasArmor
                                    ? 'ARMURE BRISÉE'
                                    : `-${aiAttacker.effectiveAtk} PV`
                            );
                            flashMinionDelta(
                                aiAttacker.instanceId,
                                aiAttacker.hasArmor
                                    ? 'ARMURE BRISÉE'
                                    : `-${pDefender.effectiveAtk} PV`
                            );
                        }
                    }

                    setMatch(atkRes.state);

                    if (atkRes.state.status !== 'in_progress') {
                        setAiThinking(false);
                        return;
                    }
                    scheduleNextStep(atkRes.state);
                    return;
                }

                // Fin du tour de l'IA -> Retour au joueur (+1 Énergie max, recharge & pioche)
                const nextPlayerTurn = switchActiveTurn(currentState);
                setMatch(nextPlayerTurn);
                setAiThinking(false);
                if (nextPlayerTurn.status === 'in_progress') {
                    triggerBanner(
                        `⚡ À TON TOUR — Tour ${nextPlayerTurn.turn} (${nextPlayerTurn.player.energy}/${nextPlayerTurn.player.maxEnergy} ⚡)`
                    );
                }
            }, stepDelayMs);

            timersRef.current.push(timerId);
        };

        scheduleNextStep(startingOpponentState);
    }

    function handleEndTurn() {
        if (
            !match ||
            match.status !== 'in_progress' ||
            match.activeSide !== 'player' ||
            aiThinking
        ) {
            return;
        }

        setSelectedAttackerId(null);
        const aiTurnState = switchActiveTurn(match);
        setMatch(aiTurnState);

        if (aiTurnState.status !== 'in_progress') return;

        setAiThinking(true);
        triggerBanner(`🤖 Tour de ${aiTurnState.opponent.username}…`);
        runSequentialAITurn(aiTurnState, matchSessionRef.current);
    }

    // Portrait représentatif de chaque Héros (première carte ou avatar par défaut)
    const playerAvatarUrl = useMemo(() => {
        const sampleId = currentDeck?.cardIds[0] || 149;
        const sample = cardMap.get(sampleId) || MARVEL_CARD_BY_ID.get(sampleId);
        return resolveMarvelCardImage(sampleId, sample?.image_url);
    }, [currentDeck, cardMap]);

    const opponentAvatarUrl = useMemo(() => {
        const firstMinion = match?.opponent.board[0]?.card;
        const firstDeckCard =
            firstMinion ||
            match?.opponent.hand[0]?.card ||
            match?.opponent.deck[0]?.card ||
            MARVEL_CARD_BY_ID.get(222);
        return resolveMarvelCardImage(
            firstDeckCard?.id || 222,
            firstDeckCard?.image_url
        );
    }, [match]);

    const hasAnyMoveLeft = useMemo(() => {
        if (!match || match.activeSide !== 'player' || match.status !== 'in_progress') {
            return false;
        }
        const canPlayCard =
            match.player.board.length < MAX_BOARD_MINIONS &&
            match.player.hand.some((c) => c.stats.cost <= match.player.energy);
        const canAttackWithMinion = match.player.board.some((m) => m.canAttack);
        return canPlayCard || canAttackWithMinion;
    }, [match]);

    const enemyHasRempart = useMemo(() => {
        if (!match) return false;
        return match.opponent.board.some(
            (m) => m.currentHp > 0 && m.keyword === 'rempart'
        );
    }, [match]);

    if (loading || !match) {
        return (
            <div className="min-h-screen bg-[#07090f] text-white">
                <Navbar
                    username={viewerUsername}
                    credits={viewerCredits}
                    isLoggedIn={isLoggedIn}
                />
                <div className="mx-auto flex max-w-4xl flex-col items-center justify-center px-4 py-28 text-center">
                    <div className="h-12 w-12 animate-spin rounded-full border-4 border-[#ec1d24] border-t-transparent mb-4" />
                    <p className="font-comic-display text-2xl uppercase tracking-wider text-white">
                        Initialisation du Plateau Battleworld…
                    </p>
                    <p className="mt-1 text-sm text-zinc-400">
                        Préparation des decks de 12 cartes et calibrage du simulateur S.H.I.E.L.D.
                    </p>
                </div>
            </div>
        );
    }

    const isPlayerTurn =
        match.status === 'in_progress' &&
        match.activeSide === 'player' &&
        !aiThinking;
    const heroBlockedByRempart =
        Boolean(selectedAttackerId) && enemyHasRempart;
    const heroValidTarget =
        Boolean(selectedAttackerId) && !enemyHasRempart && isPlayerTurn;

    return (
        <div className="min-h-screen bg-[#06080e] text-white flex flex-col">
            <Navbar
                username={viewerUsername}
                credits={viewerCredits}
                isLoggedIn={isLoggedIn}
            />

            {/* Barre supérieure compacte de contrôle du Simulateur */}
            <header className="border-b border-white/10 bg-zinc-950/90 backdrop-blur-md px-3 sm:px-6 py-2">
                <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 sm:gap-3">
                        <Link
                            href="/arena"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 transition"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            <span>Hub Arène</span>
                        </Link>
                        <Link
                            href="/arena/deck"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 hover:bg-amber-500/20 px-2.5 py-1.5 text-xs font-semibold text-amber-200 transition"
                        >
                            <Wrench className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Deckbuilder 12c</span>
                            <span className="sm:hidden">Deck</span>
                        </Link>

                        <div className="hidden lg:flex items-center gap-1.5 rounded-full border border-white/10 bg-zinc-900/90 px-3 py-1 text-[11px] text-zinc-300">
                            <Bot className="h-3.5 w-3.5 text-sky-400" />
                            <span>S.H.I.E.L.D. Simulator (Entraînement • 0 CR)</span>
                        </div>
                    </div>

                    {/* Sélecteurs rapides Deck + Difficulté IA + Rejouer */}
                    <div className="flex flex-wrap items-center gap-2">
                        {decks.length > 0 && (
                            <select
                                aria-label="Choisir ton deck de 12 cartes"
                                value={selectedDeckId}
                                onChange={(e) => {
                                    const nextId = e.target.value;
                                    setSelectedDeckId(nextId);
                                    const found = decks.find(
                                        (d) => d.id === nextId
                                    );
                                    if (found) {
                                        launchNewMatch(
                                            found,
                                            difficulty,
                                            catalogCards,
                                            cardMap,
                                            viewerUsername
                                        );
                                    }
                                }}
                                className="rounded-lg border border-white/15 bg-zinc-900 px-2.5 py-1 text-xs font-semibold text-white focus:border-sky-400 focus:outline-none"
                            >
                                {decks.map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {d.name} ({CAMP_DECK_RULES[d.camp].label})
                                    </option>
                                ))}
                            </select>
                        )}

                        <div className="inline-flex rounded-lg border border-white/15 bg-zinc-900 p-0.5">
                            {(['recruit', 'veteran', 'omega'] as AIDifficulty[]).map(
                                (lvl) => {
                                    const active = difficulty === lvl;
                                    const labels: Record<AIDifficulty, string> = {
                                        recruit: 'Recrue',
                                        veteran: 'Vétéran',
                                        omega: 'Oméga',
                                    };
                                    return (
                                        <button
                                            key={lvl}
                                            type="button"
                                            onClick={() => {
                                                setDifficulty(lvl);
                                                if (currentDeck) {
                                                    launchNewMatch(
                                                        currentDeck,
                                                        lvl,
                                                        catalogCards,
                                                        cardMap,
                                                        viewerUsername
                                                    );
                                                }
                                            }}
                                            className={`rounded-md px-2.5 py-1 text-[11px] font-bold uppercase transition cursor-pointer ${
                                                active
                                                    ? 'bg-[#ec1d24] text-white shadow'
                                                    : 'text-zinc-400 hover:text-white'
                                            }`}
                                        >
                                            {labels[lvl]}
                                        </button>
                                    );
                                }
                            )}
                        </div>

                        <button
                            type="button"
                            onClick={() => {
                                if (currentDeck) {
                                    launchNewMatch(
                                        currentDeck,
                                        difficulty,
                                        catalogCards,
                                        cardMap,
                                        viewerUsername
                                    );
                                }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 px-2.5 py-1.5 text-xs font-bold text-white transition cursor-pointer"
                        >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Rejouer</span>
                        </button>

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

            {/* Corps principal : Plateau Battleworld + Journal d'actions à droite */}
            <div className="mx-auto flex w-full max-w-[1440px] flex-1 gap-3 px-2 sm:px-4 py-3">
                {/* ========================================================= */}
                {/* PLATEAU DE JEU HEARTHSTONE SUR FOND BATTLEWORLD            */}
                {/* ========================================================= */}
                <div className="relative flex-1 overflow-hidden rounded-3xl border-2 border-white/15 bg-zinc-950 shadow-[0_24px_70px_rgba(0,0,0,0.85)] flex flex-col justify-between min-h-[700px]">
                    {/* Image d'arrière-plan Battleworld */}
                    <Image
                        src="/arena/battleworld.jpg"
                        alt="Arène Battleworld"
                        fill
                        priority
                        unoptimized
                        className="object-cover object-center opacity-50 pointer-events-none select-none"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/75 via-black/35 to-black/85" />

                    {/* Bannière Callout d'action / Toast d'avertissement */}
                    <AnimatePresence>
                        {calloutBanner && (
                            <motion.div
                                key={calloutBanner}
                                initial={{ opacity: 0, y: -14, scale: 0.92 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -10 }}
                                className="pointer-events-none absolute left-1/2 top-20 z-40 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-amber-300/80 bg-zinc-950/95 px-4 py-1.5 font-comic-display text-xs sm:text-sm font-black uppercase tracking-wider text-amber-200 shadow-2xl"
                            >
                                {calloutBanner}
                            </motion.div>
                        )}
                    </AnimatePresence>

                    <AnimatePresence>
                        {warningToast && (
                            <motion.div
                                key={warningToast}
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: 8 }}
                                className="pointer-events-none absolute left-1/2 bottom-44 z-40 -translate-x-1/2 flex items-center gap-2 rounded-xl border-2 border-red-400 bg-red-950/95 px-4 py-2 text-xs sm:text-sm font-bold text-red-100 shadow-2xl"
                            >
                                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
                                <span>{warningToast}</span>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* ----------------------------------------------------- */}
                    {/* 1. ZONE DU HÉROS ADVERSE (HAUT)                       */}
                    {/* ----------------------------------------------------- */}
                    <section className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-black/55 px-3 sm:px-5 py-2.5 backdrop-blur-sm">
                        {/* Main cachée + Pioche de l'adversaire */}
                        <div className="flex items-center gap-2.5">
                            <div className="flex -space-x-2">
                                {match.opponent.hand.map((h) => (
                                    <div
                                        key={h.instanceId}
                                        title="Carte secrète dans la main de l'IA"
                                        className="h-9 w-6 rounded-md border border-red-400/60 bg-gradient-to-br from-[#ec1d24] via-red-900 to-zinc-950 shadow"
                                    />
                                ))}
                                {match.opponent.hand.length === 0 && (
                                    <span className="text-[11px] font-mono text-zinc-500">
                                        Main vide
                                    </span>
                                )}
                            </div>
                            <div className="rounded-lg border border-white/10 bg-zinc-900/90 px-2.5 py-1 text-[11px] font-mono text-zinc-300">
                                Deck IA :{' '}
                                <strong className="text-white">
                                    {match.opponent.deck.length}
                                </strong>
                            </div>
                        </div>

                        {/* Portrait Médaillon du Héros Adverse (Cible cliquable !) */}
                        <div className="relative flex items-center gap-3">
                            {heroDelta.opponent && (
                                <motion.div
                                    initial={{ opacity: 0, y: 6, scale: 0.7 }}
                                    animate={{ opacity: 1, y: -18, scale: 1.15 }}
                                    className="pointer-events-none absolute -top-4 left-1/2 -translate-x-1/2 z-50 whitespace-nowrap rounded-lg border-2 border-yellow-200 bg-[#ec1d24] px-3 py-0.5 font-comic-display text-base font-black text-white shadow-xl"
                                >
                                    {heroDelta.opponent}
                                </motion.div>
                            )}

                            <button
                                id="enemy-hero-target"
                                type="button"
                                onClick={() => {
                                    if (selectedAttackerId) {
                                        executePlayerAttack({ type: 'hero' });
                                    }
                                }}
                                className={`relative flex items-center gap-3 rounded-2xl border-2 px-3.5 py-1.5 transition-all ${
                                    heroValidTarget
                                        ? 'border-[#ec1d24] bg-red-950/75 ring-4 ring-[#ec1d24]/60 shadow-[0_0_30px_rgba(236,29,36,0.85)] cursor-crosshair scale-[1.03]'
                                        : heroBlockedByRempart
                                        ? 'border-sky-400/50 bg-zinc-900/90 opacity-80 cursor-not-allowed'
                                        : 'border-white/20 bg-zinc-900/85'
                                }`}
                            >
                                <div className="relative h-12 w-12 overflow-hidden rounded-xl border-2 border-red-400/70 bg-zinc-950">
                                    <Image
                                        src={opponentAvatarUrl}
                                        alt={match.opponent.username}
                                        fill
                                        sizes="56px"
                                        unoptimized
                                        className="object-cover object-top"
                                    />
                                    {heroBlockedByRempart && (
                                        <div className="absolute inset-0 flex items-center justify-center bg-black/75">
                                            <Lock className="h-4 w-4 text-sky-300" />
                                        </div>
                                    )}
                                </div>

                                <div className="text-left">
                                    <div className="flex items-center gap-1.5">
                                        <span className="font-comic-display text-sm sm:text-base font-black uppercase text-white">
                                            {match.opponent.username}
                                        </span>
                                        <span
                                            className={`rounded border px-1.5 py-[1px] font-mono text-[9px] font-bold uppercase ${
                                                AI_SIMULATOR_LEVELS[difficulty]
                                                    .badgeClass
                                            }`}
                                        >
                                            {CAMP_DECK_RULES[match.opponent.camp].label}
                                        </span>
                                    </div>

                                    {heroValidTarget ? (
                                        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase text-red-300">
                                            <Crosshair className="h-3 w-3" />
                                            Cliquer pour attaquer le Héros !
                                        </span>
                                    ) : heroBlockedByRempart ? (
                                        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase text-sky-300">
                                            <Shield className="h-3 w-3" />
                                            Protégé par Rempart
                                        </span>
                                    ) : (
                                        <span className="font-mono text-[10px] text-zinc-400">
                                            Héros adverse • Objectif : tomber à 0 PV
                                        </span>
                                    )}
                                </div>

                                {/* Badge 25 PV du Héros adverse */}
                                <div className="flex h-11 min-w-[52px] items-center justify-center gap-1 rounded-xl border-2 border-red-200/80 bg-gradient-to-b from-[#ec1d24] to-red-950 px-2.5 font-comic-display text-lg font-black text-white shadow-lg">
                                    <Heart className="h-4 w-4 fill-white/90" />
                                    <span>{match.opponent.heroHp}</span>
                                </div>
                            </button>
                        </div>

                        {/* Énergie & Synergies actives de l'IA */}
                        <div className="flex flex-wrap items-center gap-2">
                            {match.opponent.activeSynergies.map((syn) => (
                                <span
                                    key={syn.id}
                                    title={`${syn.tagline} — ${syn.tierLabel}`}
                                    className="inline-flex items-center gap-1 rounded-full border border-purple-400/60 bg-purple-950/90 px-2.5 py-0.5 font-mono text-[10px] font-bold text-purple-200 shadow"
                                >
                                    <Sparkles className="h-3 w-3 text-amber-300" />
                                    {syn.name} (+{syn.atkBonus}/+{syn.hpBonus})
                                </span>
                            ))}
                            <EnergyCrystalsBar
                                current={match.opponent.energy}
                                max={match.opponent.maxEnergy}
                                compact
                            />
                        </div>
                    </section>

                    {/* ----------------------------------------------------- */}
                    {/* 2. RANGÉE DU PLATEAU ADVERSE (MAX 5 SERVITEURS)       */}
                    {/* ----------------------------------------------------- */}
                    <section className="relative z-20 flex min-h-[168px] flex-col items-center justify-center px-3 py-2">
                        {match.opponent.board.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-white/15 bg-black/35 px-5 py-3 text-center">
                                <p className="font-mono text-xs uppercase tracking-wider text-zinc-400">
                                    Aucun personnage ennemi sur Battleworld (0/{MAX_BOARD_MINIONS})
                                </p>
                            </div>
                        ) : (
                            <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-5">
                                <AnimatePresence mode="popLayout">
                                    {match.opponent.board.map((minion) => {
                                        const blocked =
                                            Boolean(selectedAttackerId) &&
                                            isTargetBlockedByRempart(
                                                match.opponent.board,
                                                {
                                                    type: 'minion',
                                                    instanceId:
                                                        minion.instanceId,
                                                }
                                            );
                                        const validTarget =
                                            Boolean(selectedAttackerId) &&
                                            !blocked &&
                                            isPlayerTurn;

                                        return (
                                            <HearthstoneBoardToken
                                                key={minion.instanceId}
                                                minion={minion}
                                                isFriendly={false}
                                                isReadyHalo={false}
                                                isSelectedAttacker={false}
                                                isValidAttackTarget={validTarget}
                                                isBlockedByRempart={blocked}
                                                floatingDelta={
                                                    floatingDeltas[
                                                        minion.instanceId
                                                    ]
                                                }
                                                onClick={() => {
                                                    if (selectedAttackerId) {
                                                        executePlayerAttack({
                                                            type: 'minion',
                                                            instanceId:
                                                                minion.instanceId,
                                                        });
                                                    } else {
                                                        setZoomedCard(
                                                            minion.card
                                                        );
                                                    }
                                                }}
                                                onInspect={() =>
                                                    setZoomedCard(minion.card)
                                                }
                                            />
                                        );
                                    })}
                                </AnimatePresence>
                            </div>
                        )}
                    </section>

                    {/* ----------------------------------------------------- */}
                    {/* 3. LIGNE DE FRONT CENTRALE + BOUTON FIN DU TOUR       */}
                    {/* ----------------------------------------------------- */}
                    <div className="relative z-20 flex items-center justify-between gap-3 px-4 sm:px-8 py-1.5">
                        <div className="flex items-center gap-2">
                            <span className="rounded-full border border-white/20 bg-black/75 px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-200">
                                Tour {match.turn}
                            </span>
                            {selectedAttackerId ? (
                                <button
                                    type="button"
                                    onClick={() => setSelectedAttackerId(null)}
                                    className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/80 bg-amber-500/20 px-3 py-1 font-mono text-[11px] font-bold text-amber-200 cursor-pointer"
                                >
                                    <Crosshair className="h-3.5 w-3.5 animate-pulse" />
                                    <span>
                                        Choisis une cible ennemie (ou clique ici pour annuler)
                                    </span>
                                </button>
                            ) : isPlayerTurn ? (
                                <span className="hidden sm:inline-block font-mono text-[11px] text-emerald-300">
                                    Clique sur une carte en main pour l’invoquer, ou sur un allié au halo vert pour attaquer.
                                </span>
                            ) : (
                                <span className="font-mono text-[11px] text-amber-300">
                                    L’IA calcule sa séquence tactique…
                                </span>
                            )}
                        </div>

                        <div className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-white/25 to-transparent hidden md:block" />

                        <button
                            id="end-turn-btn"
                            type="button"
                            disabled={!isPlayerTurn}
                            onClick={handleEndTurn}
                            className={`rounded-2xl border-2 px-5 py-2 font-comic-display text-sm sm:text-base font-black uppercase tracking-wider transition-all ${
                                !isPlayerTurn
                                    ? 'border-zinc-600 bg-zinc-900/90 text-zinc-400 cursor-not-allowed'
                                    : !hasAnyMoveLeft
                                    ? 'border-emerald-200 bg-gradient-to-b from-emerald-400 to-emerald-600 text-slate-950 shadow-[0_0_28px_rgba(16,185,129,0.9)] animate-pulse cursor-pointer hover:scale-105'
                                    : 'border-amber-200/90 bg-gradient-to-b from-amber-400 to-amber-600 text-slate-950 shadow-[0_0_20px_rgba(251,191,36,0.55)] cursor-pointer hover:scale-105'
                            }`}
                        >
                            {aiThinking
                                ? "Tour de l'IA…"
                                : match.status === 'finished'
                                ? 'Duel Terminé'
                                : 'Fin du Tour'}
                        </button>
                    </div>

                    {/* ----------------------------------------------------- */}
                    {/* 4. RANGÉE DU PLATEAU JOUEUR (MAX 5 SERVITEURS)        */}
                    {/* ----------------------------------------------------- */}
                    <section className="relative z-20 flex min-h-[168px] flex-col items-center justify-center px-3 py-2">
                        {match.player.board.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-emerald-400/25 bg-black/35 px-5 py-3 text-center">
                                <p className="font-mono text-xs uppercase tracking-wider text-zinc-300">
                                    Ton plateau est vide (0/{MAX_BOARD_MINIONS}) — clique sur une carte illuminée en vert dans ta main !
                                </p>
                            </div>
                        ) : (
                            <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-5">
                                <AnimatePresence mode="popLayout">
                                    {match.player.board.map((minion) => {
                                        const isSelected =
                                            selectedAttackerId ===
                                            minion.instanceId;
                                        const showReadyHalo =
                                            isPlayerTurn &&
                                            minion.canAttack &&
                                            !isSelected;

                                        return (
                                            <HearthstoneBoardToken
                                                key={minion.instanceId}
                                                minion={minion}
                                                isFriendly
                                                isReadyHalo={showReadyHalo}
                                                isSelectedAttacker={isSelected}
                                                isValidAttackTarget={false}
                                                isBlockedByRempart={false}
                                                floatingDelta={
                                                    floatingDeltas[
                                                        minion.instanceId
                                                    ]
                                                }
                                                onClick={() =>
                                                    handleSelectPlayerMinion(
                                                        minion.instanceId
                                                    )
                                                }
                                                onInspect={() =>
                                                    setZoomedCard(minion.card)
                                                }
                                            />
                                        );
                                    })}
                                </AnimatePresence>
                            </div>
                        )}
                    </section>

                    {/* ----------------------------------------------------- */}
                    {/* 5. ZONE DU JOUEUR : HÉROS 25 PV + ÉNERGIE + MAIN      */}
                    {/* ----------------------------------------------------- */}
                    <section className="relative z-20 border-t border-white/15 bg-black/75 px-3 sm:px-5 pt-2.5 pb-3 backdrop-blur-md">
                        {/* Barre d'état du Héros Joueur + Cristaux 1–10 + Synergies de plateau */}
                        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                            <div className="relative flex items-center gap-2.5">
                                {heroDelta.player && (
                                    <motion.div
                                        initial={{ opacity: 0, y: 6, scale: 0.7 }}
                                        animate={{ opacity: 1, y: -18, scale: 1.15 }}
                                        className="pointer-events-none absolute -top-4 left-10 z-50 whitespace-nowrap rounded-lg border-2 border-yellow-200 bg-[#ec1d24] px-3 py-0.5 font-comic-display text-base font-black text-white shadow-xl"
                                    >
                                        {heroDelta.player}
                                    </motion.div>
                                )}

                                <div className="relative h-11 w-11 overflow-hidden rounded-xl border-2 border-emerald-400/75 bg-zinc-950">
                                    <Image
                                        src={playerAvatarUrl}
                                        alt={match.player.username}
                                        fill
                                        sizes="48px"
                                        unoptimized
                                        className="object-cover object-top"
                                    />
                                </div>

                                <div>
                                    <div className="flex items-center gap-1.5">
                                        <span className="font-comic-display text-sm sm:text-base font-black uppercase text-white">
                                            {match.player.username}
                                        </span>
                                        <span
                                            className={`rounded border px-1.5 py-[1px] font-mono text-[9px] font-bold uppercase ${
                                                CAMP_DECK_RULES[match.player.camp]
                                                    .accentBadge
                                            }`}
                                        >
                                            {CAMP_DECK_RULES[match.player.camp].label}
                                        </span>
                                    </div>
                                    <p className="font-mono text-[10px] text-zinc-400">
                                        Plateau : {match.player.board.length}/
                                        {MAX_BOARD_MINIONS} • Main :{' '}
                                        {match.player.hand.length}
                                    </p>
                                </div>

                                {/* Badge 25 PV du Joueur */}
                                <div className="flex h-10 min-w-[50px] items-center justify-center gap-1 rounded-xl border-2 border-emerald-200/80 bg-gradient-to-b from-emerald-500 to-emerald-900 px-2.5 font-comic-display text-lg font-black text-white shadow-lg">
                                    <Heart className="h-4 w-4 fill-white/90" />
                                    <span>{match.player.heroHp}</span>
                                </div>
                            </div>

                            {/* Synergies dynamiques actives sur le plateau du joueur */}
                            <div className="flex flex-wrap items-center gap-1.5">
                                {match.player.activeSynergies.map((syn) => (
                                    <span
                                        key={syn.id}
                                        title={`${syn.tagline} (${syn.tierLabel}) — Actif tant que ${syn.matchedCount} membres sont en vie sur ton plateau`}
                                        className="inline-flex items-center gap-1 rounded-full border border-amber-300/80 bg-gradient-to-r from-purple-950 to-indigo-950 px-2.5 py-0.5 font-mono text-[10px] font-bold text-amber-200 shadow"
                                    >
                                        <Sparkles className="h-3 w-3 text-amber-300" />
                                        {syn.name} ({syn.matchedCount}) : +{syn.atkBonus}{' '}
                                        ATK / +{syn.hpBonus} PV
                                    </span>
                                ))}
                            </div>

                            {/* Cristaux d'Énergie 1..10 + Compteur de Deck */}
                            <div className="flex items-center gap-2.5">
                                <EnergyCrystalsBar
                                    current={match.player.energy}
                                    max={match.player.maxEnergy}
                                />
                                <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-zinc-900 px-2.5 py-1 text-xs font-mono text-zinc-200">
                                    <Layers className="h-3.5 w-3.5 text-amber-300" />
                                    <span>
                                        Deck :{' '}
                                        <strong className="text-white">
                                            {match.player.deck.length}
                                        </strong>
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Éventail de cartes en main du joueur */}
                        <div className="flex items-center justify-center gap-2 sm:gap-3 overflow-x-auto pt-2 pb-1">
                            {match.player.hand.length === 0 ? (
                                <p className="py-6 font-mono text-xs text-zinc-400">
                                    Ta main est vide — tu piocheras 1 carte au début de ton prochain tour.
                                </p>
                            ) : (
                                match.player.hand.map((item) => {
                                    const canPlay =
                                        isPlayerTurn &&
                                        match.player.board.length <
                                            MAX_BOARD_MINIONS &&
                                        item.stats.cost <= match.player.energy;

                                    return (
                                        <HearthstoneHandCard
                                            key={item.instanceId}
                                            card={item.card}
                                            stats={item.stats}
                                            canPlay={canPlay}
                                            onPlay={() =>
                                                handlePlayHandCard(
                                                    item.instanceId
                                                )
                                            }
                                            onInspect={() =>
                                                setZoomedCard(item.card)
                                            }
                                        />
                                    );
                                })
                            )}
                        </div>
                    </section>

                    {/* ----------------------------------------------------- */}
                    {/* ÉCRAN DE VICTOIRE / DÉFAITE EN SURIMPRESSION          */}
                    {/* ----------------------------------------------------- */}
                    <AnimatePresence>
                        {match.status === 'finished' && (
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
                            >
                                <motion.div
                                    initial={{ scale: 0.85, y: 18 }}
                                    animate={{ scale: 1, y: 0 }}
                                    className="w-full max-w-md rounded-3xl border-2 border-amber-300/70 bg-zinc-950 p-6 text-center shadow-[0_0_60px_rgba(251,191,36,0.35)]"
                                >
                                    <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-amber-300 bg-amber-500/20">
                                        {match.winner === 'player' ? (
                                            <Trophy className="h-9 w-9 text-amber-300" />
                                        ) : (
                                            <Swords className="h-9 w-9 text-red-400" />
                                        )}
                                    </div>

                                    <h2 className="font-comic-display text-3xl font-black uppercase tracking-wide text-white">
                                        {match.winner === 'player'
                                            ? 'Victoire sur Battleworld !'
                                            : match.winner === 'draw'
                                            ? 'Double K.O. Épique !'
                                            : 'Défaite Tactique'}
                                    </h2>

                                    <p className="mt-2 text-sm text-zinc-300">
                                        {match.winner === 'player'
                                            ? `Tu as réduit ${match.opponent.username} à 0 PV en ${match.turn} tours !`
                                            : `${match.opponent.username} a remporté ce duel au tour ${match.turn}. Ajuste ta courbe d’Énergie ou tes Synergies et retente ta chance !`}
                                    </p>

                                    <div className="mt-4 rounded-xl border border-white/10 bg-zinc-900/90 px-3 py-2 text-xs font-mono text-zinc-400">
                                        Mode S.H.I.E.L.D. Simulator • {AI_SIMULATOR_LEVELS[difficulty].title} (0 CR)
                                    </div>

                                    <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (currentDeck) {
                                                    launchNewMatch(
                                                        currentDeck,
                                                        difficulty,
                                                        catalogCards,
                                                        cardMap,
                                                        viewerUsername
                                                    );
                                                }
                                            }}
                                            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#ec1d24] to-amber-500 px-5 py-2.5 font-comic-display text-sm font-black uppercase tracking-wider text-white shadow-lg cursor-pointer hover:brightness-110"
                                        >
                                            <RotateCcw className="h-4 w-4" />
                                            <span>Rejouer</span>
                                        </button>

                                        <Link
                                            href="/arena/deck"
                                            className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 px-4 py-2.5 text-xs font-bold uppercase text-zinc-200 transition"
                                        >
                                            <Wrench className="h-4 w-4" />
                                            <span>Modifier le Deck</span>
                                        </Link>
                                    </div>
                                </motion.div>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>

                {/* ========================================================= */}
                {/* PANNEAU LATÉRAL : HISTORIQUE D'ACTIONS & MÉMO MOTS-CLÉS    */}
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
                                Historique du Duel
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

                    {/* Légende rapide des 5 Mots-clés */}
                    <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-2xl border border-white/10 bg-zinc-900/75 p-2.5 text-[10px]">
                        <div className="flex items-center gap-1 text-sky-200">
                            <Shield className="h-3 w-3 shrink-0 text-sky-400" />
                            <span>
                                <strong>Rempart</strong> : Provocation
                            </span>
                        </div>
                        <div className="flex items-center gap-1 text-emerald-200">
                            <Zap className="h-3 w-3 shrink-0 text-emerald-400" />
                            <span>
                                <strong>Célérité</strong> : Attaque T1
                            </span>
                        </div>
                        <div className="flex items-center gap-1 text-purple-200">
                            <Flame className="h-3 w-3 shrink-0 text-purple-400" />
                            <span>
                                <strong>Déflagration</strong> : 1-2 dég.
                            </span>
                        </div>
                        <div className="flex items-center gap-1 text-amber-200">
                            <Shield className="h-3 w-3 shrink-0 text-amber-400" />
                            <span>
                                <strong>Armure</strong> : Bloque 1 coup
                            </span>
                        </div>
                        <div className="col-span-2 flex items-center gap-1 text-cyan-200">
                            <Sparkles className="h-3 w-3 shrink-0 text-cyan-400" />
                            <span>
                                <strong>Stratège</strong> : Pioche 1 carte à l’arrivée
                            </span>
                        </div>
                    </div>

                    {/* Liste chronologique inversée des actions */}
                    <div className="flex-1 space-y-2 overflow-y-auto pr-1">
                        {match.logs.map((entry) => {
                            const isPlayer = entry.side === 'player';
                            const badgeTone =
                                entry.type === 'synergy'
                                    ? 'border-purple-400/50 bg-purple-950/60 text-purple-100'
                                    : entry.type === 'keyword'
                                    ? 'border-amber-400/45 bg-amber-950/50 text-amber-100'
                                    : entry.type === 'attack'
                                    ? isPlayer
                                        ? 'border-emerald-400/35 bg-emerald-950/40 text-zinc-100'
                                        : 'border-red-400/40 bg-red-950/45 text-red-100'
                                    : 'border-white/10 bg-zinc-900/80 text-zinc-300';

                            return (
                                <div
                                    key={entry.id}
                                    className={`rounded-xl border px-3 py-2 text-xs leading-snug ${badgeTone}`}
                                >
                                    <div className="mb-0.5 flex items-center justify-between font-mono text-[9px] uppercase opacity-75">
                                        <span>
                                            {isPlayer ? 'Toi' : 'IA S.H.I.E.L.D.'}
                                        </span>
                                        <span>Tour {entry.turn}</span>
                                    </div>
                                    <p>{entry.summary}</p>
                                </div>
                            );
                        })}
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

export default function HearthstoneArenaBattlePage() {
    return (
        <Suspense
            fallback={
                <div className="min-h-screen bg-[#06080e] text-white flex items-center justify-center">
                    <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#ec1d24] border-t-transparent" />
                </div>
            }
        >
            <BattleBoardContent />
        </Suspense>
    );
}
