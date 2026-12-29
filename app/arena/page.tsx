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
import {
    DEMO_CONQUEST_OWNED_INVENTORY,
    loadDemoArenaDecks,
    saveDemoConquestRoom,
} from '@/lib/arena-demo';
import { DEMO_SELF_ID, DEMO_SELF_USERNAME } from '@/lib/trade-helpers';
import { ALL_LOCATION_IDS, MARVEL_LOCATIONS } from '@/services/locations';
import {
    AI_CONQUEST_LEVELS,
    buildAuto6CardSquad,
    countSquadStats,
    createConquestMatch,
    generateRoomCode,
    MAX_CONQUEST_TURNS,
    MAX_ELITE_85_CARDS,
    PLAYABLE_CAMP_RULES,
    REVEAL_POWER_METADATA,
    SQUAD_SIZE,
} from '@/services/conquest-engine';
import {
    detectSquadSynergies,
    SYNERGY_DEFINITIONS,
} from '@/services/synergies';
import { RevealPowerMiniIcon } from '@/components/arena/ConquestLocationColumn';
import { Navbar } from '@/components/ui/Navbar';
import {
    AIDifficulty,
    ArenaDeck,
    MarvelCard,
    OpenChallengeRoomSummary,
    PlayableCamp,
    PlayerProfile,
    RevealPowerId,
} from '@/types/tcg';
import {
    AlertCircle,
    Bot,
    CheckCircle2,
    Globe,
    KeyRound,
    Layers,
    MapPin,
    Play,
    Plus,
    RefreshCw,
    Sparkles,
    Swords,
    Users,
    Wrench,
} from 'lucide-react';

export default function ConquestArenaHubPage() {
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
        return loadDemoArenaDecks()[0]?.id || '';
    });

    // État PvP Défi entre Potes
    const [joinCodeInput, setJoinCodeInput] = useState<string>('');
    const [isPublicRoom, setIsPublicRoom] = useState<boolean>(true);
    const [openRooms, setOpenRooms] = useState<OpenChallengeRoomSummary[]>([]);
    const [pvpBusy, setPvpBusy] = useState<boolean>(false);
    const [pvpError, setPvpError] = useState<string | null>(null);

    const refreshOpenRooms = async () => {
        if (!supabaseReady) return;
        try {
            const res = await fetch('/api/arena/matches?list=open', {
                cache: 'no-store',
            });
            if (!res.ok) return;
            const data = await res.json();
            if (Array.isArray(data.openRooms)) {
                setOpenRooms(data.openRooms);
            }
        } catch {
            // Ignorer erreurs silencieuses
        }
    };

    useEffect(() => {
        if (!supabaseReady) return;
        let cancelled = false;

        type ArenaDecksFallback = {
            viewerProfile?: PlayerProfile | null;
            catalogCards?: MarvelCard[];
            decks?: ArenaDeck[];
            ownedCollection?: Array<{ card: MarvelCard }>;
        };

        Promise.all([
            fetch('/api/arena/decks', { cache: 'no-store' })
                .then(
                    (r) =>
                        (r.ok
                            ? r.json()
                            : {}) as Promise<ArenaDecksFallback>
                )
                .catch((): ArenaDecksFallback => ({})),
            fetch('/api/arena/matches?list=open', { cache: 'no-store' })
                .then((r) => (r.ok ? r.json() : { openRooms: [] }))
                .catch(() => ({ openRooms: [] })),
        ])
            .then(([deckData, roomsData]) => {
                if (cancelled) return;

                if (deckData.viewerProfile) {
                    setViewerProfile(deckData.viewerProfile as PlayerProfile);
                }
                const liveCatalog: MarvelCard[] =
                    Array.isArray(deckData.catalogCards) &&
                    deckData.catalogCards.length > 0
                        ? deckData.catalogCards
                        : MARVEL_CATALOG;
                setCatalogCards(liveCatalog);
                const liveMap = new Map(liveCatalog.map((c) => [c.id, c]));

                let userDecks: ArenaDeck[] = Array.isArray(deckData.decks)
                    ? deckData.decks
                    : [];

                if (userDecks.length === 0) {
                    const ownedCards: MarvelCard[] = Array.isArray(
                        deckData.ownedCollection
                    )
                        ? deckData.ownedCollection.map(
                              (x: { card: MarvelCard }) => x.card
                          )
                        : [];
                    const source =
                        ownedCards.length >= SQUAD_SIZE
                            ? ownedCards
                            : DEMO_CONQUEST_OWNED_INVENTORY.map(
                                  (i) =>
                                      liveMap.get(i.cardId) ||
                                      MARVEL_CARD_BY_ID.get(i.cardId)
                              ).filter((c): c is MarvelCard => Boolean(c));

                    for (const cKey of ['good', 'bad'] as PlayableCamp[]) {
                        const auto = buildAuto6CardSquad(source, cKey, true);
                        if (auto && auto.length === SQUAD_SIZE) {
                            userDecks = [
                                {
                                    id: 'auto-hub-squad',
                                    userId:
                                        deckData.viewerProfile?.id ||
                                        DEMO_SELF_ID,
                                    username:
                                        deckData.viewerProfile?.username ||
                                        'Agent',
                                    name: `Escouade ${PLAYABLE_CAMP_RULES[cKey].label} (Auto)`,
                                    camp: cKey,
                                    cardIds: auto.map((c) => c.id),
                                    averageOvr: countSquadStats(auto).averageOvr,
                                    updatedAt: new Date().toISOString(),
                                },
                            ];
                            break;
                        }
                    }
                }

                const finalDecks =
                    userDecks.length > 0 ? userDecks : loadDemoArenaDecks();
                setDecks(finalDecks);
                if (finalDecks[0]) setSelectedDeckId(finalDecks[0].id);

                if (Array.isArray(roomsData?.openRooms)) {
                    setOpenRooms(roomsData.openRooms);
                }
                setLoading(false);
            })
            .catch(() => {
                if (!cancelled) {
                    const fallback = loadDemoArenaDecks();
                    setDecks(fallback);
                    if (fallback[0]) setSelectedDeckId(fallback[0].id);
                    setLoading(false);
                }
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

    function startBotBattle(difficulty: AIDifficulty) {
        const params = new URLSearchParams();
        params.set('difficulty', difficulty);
        if (selectedDeck) {
            params.set('deckId', selectedDeck.id);
        }
        router.push(`/arena/battle?${params.toString()}`);
    }

    async function handleCreatePvpRoom() {
        if (!selectedDeck || pvpBusy) return;
        setPvpError(null);
        setPvpBusy(true);

        try {
            if (!supabaseReady) {
                const code = generateRoomCode();
                const squadCards = selectedDeck.cardIds
                    .map((id) => cardMap.get(id) || MARVEL_CARD_BY_ID.get(id))
                    .filter((c): c is MarvelCard => Boolean(c));
                const demoMatch = createConquestMatch({
                    roomCode: code,
                    isPublicRoom,
                    mode: 'pvp',
                    playerA: {
                        id: DEMO_SELF_ID,
                        username: DEMO_SELF_USERNAME,
                        camp: selectedDeck.camp,
                        squadCards,
                    },
                });
                saveDemoConquestRoom(demoMatch);
                router.push(`/arena/battle?room=${code}`);
                return;
            }

            const res = await fetch('/api/arena/matches', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'create',
                    camp: selectedDeck.camp,
                    cardIds: selectedDeck.cardIds,
                    isPublicRoom,
                }),
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(
                    data.error || 'Impossible de créer le salon PvP.'
                );
            }
            router.push(
                `/arena/battle?room=${encodeURIComponent(data.roomCode)}&deckId=${encodeURIComponent(selectedDeck.id)}`
            );
        } catch (err) {
            setPvpError(
                err instanceof Error
                    ? err.message
                    : 'Erreur lors de la création du salon.'
            );
        } finally {
            setPvpBusy(false);
        }
    }

    async function handleJoinPvpRoom(rawCode: string) {
        const clean = rawCode.trim().toUpperCase();
        if (clean.length !== 4 || !selectedDeck || pvpBusy) {
            setPvpError('Saisis un code de salon valide à 4 lettres.');
            return;
        }
        setPvpError(null);
        setPvpBusy(true);

        try {
            if (!supabaseReady) {
                router.push(`/arena/battle?room=${clean}`);
                return;
            }

            const res = await fetch('/api/arena/matches', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'join',
                    roomCode: clean,
                    camp: selectedDeck.camp,
                    cardIds: selectedDeck.cardIds,
                }),
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(
                    data.error || `Impossible de rejoindre le salon ${clean}.`
                );
            }
            router.push(
                `/arena/battle?room=${encodeURIComponent(clean)}&deckId=${encodeURIComponent(selectedDeck.id)}`
            );
        } catch (err) {
            setPvpError(
                err instanceof Error
                    ? err.message
                    : 'Erreur lors de la connexion au salon.'
            );
        } finally {
            setPvpBusy(false);
        }
    }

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
                {/* BANNIÈRE HÉROÏQUE : CONQUÊTE DES 3 LIEUX MARVEL           */}
                {/* ========================================================= */}
                <section className="relative overflow-hidden rounded-3xl border-2 border-black bg-[#0d111b] shadow-[7px_7px_0_#000000]">
                    <Image
                        src="/arena/battleworld.jpg"
                        alt="Conquête des 3 Lieux Marvel — Battleworld"
                        fill
                        priority
                        unoptimized
                        className="object-cover object-center opacity-45 pointer-events-none"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#07090f]/92 via-[#07090f]/75 to-[#07090f]/45" />
                    <div className="pointer-events-none absolute inset-0 bg-comic-halftone opacity-35" />

                    <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 p-6 sm:p-10">
                        <div className="max-w-2xl space-y-3">
                            <div className="inline-flex items-center gap-2 -skew-x-6 rounded-sm border-2 border-black bg-[#facc15] px-3 py-0.5 font-mono text-xs font-black uppercase tracking-wider text-black shadow-[2.5px_2.5px_0_#000]">
                                <MapPin className="h-3.5 w-3.5 text-black" />
                                <span>
                                    ARÈNE MARVEL COMICS • {MAX_CONQUEST_TURNS} Tours • 3 Lieux
                                </span>
                            </div>

                            <h1 className="font-comic-display italic text-3xl sm:text-5xl font-black uppercase tracking-wide text-white leading-tight comic-text-outline">
                                Conquête Tactique :{' '}
                                <span className="text-[#facc15]">Battleworld</span>
                            </h1>

                            <p className="text-sm sm:text-base text-zinc-200 leading-relaxed">
                                Compose ton escouade de <strong>{SQUAD_SIZE} cartes</strong>{' '}
                                directement en main (zéro RNG de pioche), déploie tes héros ou
                                vilains face cachée selon le budget OVR du tour (
                                <strong>65 → 85 → 120 → 165 → Illimité</strong>) et prends le
                                contrôle d’au moins <strong>2 des 3 Lieux Marvel</strong> !
                            </p>

                            <div className="flex flex-wrap gap-2 pt-1">
                                <span className="inline-flex items-center gap-1.5 rounded-xl border-2 border-black bg-black/75 px-3 py-1.5 text-xs font-mono text-zinc-200 shadow-[2px_2px_0_#000]">
                                    <Layers className="h-3.5 w-3.5 text-[#facc15]" />
                                    6 cartes en main • Max {MAX_ELITE_85_CARDS} de 85+ OVR
                                </span>
                                <span className="inline-flex items-center gap-1.5 rounded-xl border-2 border-black bg-black/75 px-3 py-1.5 text-xs font-mono text-zinc-200 shadow-[2px_2px_0_#000]">
                                    <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                                    Combo d’Équipe : +20 % sur le Lieu
                                </span>
                                <span className="inline-flex items-center gap-1.5 rounded-xl border-2 border-black bg-black/75 px-3 py-1.5 text-xs font-mono text-zinc-200 shadow-[2px_2px_0_#000]">
                                    <Users className="h-3.5 w-3.5 text-sky-400" />
                                    Bot 3 Niveaux & Défi PvP (Code 4 Lettres)
                                </span>
                            </div>
                        </div>

                        <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
                            <Link
                                href="/arena/clash-3d"
                                className="inline-flex items-center justify-center gap-2.5 rounded-2xl border-2 border-black bg-gradient-to-r from-[#ec1d24] via-red-500 to-amber-500 hover:brightness-110 px-6 py-3.5 font-comic-display text-base font-black uppercase tracking-wider text-white shadow-[4px_4px_0_#000000] transition"
                            >
                                <Swords className="h-5 w-5" />
                                <span>Marvel Clash (Temps Réel)</span>
                            </Link>

                            <button
                                id="quick-launch-conquest-btn"
                                type="button"
                                onClick={() => startBotBattle('veteran')}
                                className="inline-flex items-center justify-center gap-2.5 rounded-2xl border-2 border-black bg-[#161d2d] hover:bg-[#1f2940] px-6 py-3 font-comic-display text-sm font-black uppercase tracking-wider text-white shadow-[4px_4px_0_#000000] transition cursor-pointer"
                            >
                                <Play className="h-4 w-4 fill-white" />
                                <span>Conquête 5 Tours (vs Bot)</span>
                            </button>

                            <Link
                                href="/arena/deck"
                                className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-black bg-[#facc15] hover:bg-yellow-300 px-6 py-3 font-comic-display text-sm font-black uppercase tracking-wider text-zinc-950 shadow-[4px_4px_0_#000000] transition"
                            >
                                <Wrench className="h-4 w-4" />
                                <span>Escouade 6 Cartes</span>
                            </Link>
                        </div>
                    </div>
                </section>

                {/* ========================================================= */}
                {/* 1. CHOIX DE L'ESCOUADE ACTIVE (6 CARTES)                   */}
                {/* ========================================================= */}
                <section className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="font-comic-display text-2xl font-black uppercase tracking-wide text-white">
                                1. Choisis ton Escouade Active (6 Cartes)
                            </h2>
                            <p className="text-xs sm:text-sm text-zinc-400">
                                2 camps jouables : <strong>Héros (Good)</strong> ou{' '}
                                <strong>Vilains (Bad)</strong>, avec 0 à 2 mercenaires{' '}
                                <strong>Neutral</strong> recrutables et max 2 cartes 85+ OVR.
                            </p>
                        </div>

                        <Link
                            href="/arena/deck"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-zinc-900 hover:bg-zinc-800 px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-white transition"
                        >
                            <Plus className="h-4 w-4 text-emerald-400" />
                            <span>Créer / Modifier une Escouade</span>
                        </Link>
                    </div>

                    {loading ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {[1, 2].map((n) => (
                                <div
                                    key={n}
                                    className="h-40 animate-pulse rounded-2xl border border-white/10 bg-zinc-900/60"
                                />
                            ))}
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {decks.map((deck) => {
                                const isSelected = selectedDeck?.id === deck.id;
                                const campMeta = PLAYABLE_CAMP_RULES[deck.camp];
                                const cards = deck.cardIds
                                    .map(
                                        (id) =>
                                            cardMap.get(id) ||
                                            MARVEL_CARD_BY_ID.get(id)
                                    )
                                    .filter((c): c is MarvelCard => Boolean(c));
                                const st = countSquadStats(cards);
                                const synergies = detectSquadSynergies(cards);

                                return (
                                    <div
                                        key={deck.id}
                                        onClick={() => setSelectedDeckId(deck.id)}
                                        className={`rounded-2xl border-2 p-4 transition-all cursor-pointer ${
                                            isSelected
                                                ? 'border-emerald-400 bg-zinc-900/95 shadow-[0_0_26px_rgba(16,185,129,0.25)]'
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
                                                    <span className="font-mono text-[11px] text-amber-300">
                                                        85+ : {st.elite85Count}/2
                                                    </span>
                                                </div>
                                                <h3 className="mt-1.5 font-comic-display text-lg font-black uppercase text-white">
                                                    {deck.name}
                                                </h3>
                                            </div>

                                            {isSelected && (
                                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/60 bg-emerald-500/20 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
                                                    <CheckCircle2 className="h-3 w-3" />
                                                    Active
                                                </span>
                                            )}
                                        </div>

                                        <div className="mt-3 flex items-center gap-2">
                                            {cards.map((c) => (
                                                <div
                                                    key={c.id}
                                                    title={c.name}
                                                    className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-white/20 bg-zinc-800"
                                                >
                                                    <Image
                                                        src={resolveMarvelCardImage(
                                                            c.id,
                                                            c.image_url
                                                        )}
                                                        alt={c.name}
                                                        fill
                                                        sizes="44px"
                                                        unoptimized
                                                        className="object-cover object-top"
                                                    />
                                                </div>
                                            ))}
                                        </div>

                                        <div className="mt-3 flex flex-wrap gap-1.5">
                                            {synergies.length > 0 ? (
                                                synergies.map((syn) => (
                                                    <span
                                                        key={syn.id}
                                                        className="inline-flex items-center gap-1 rounded-full border border-purple-400/50 bg-purple-950/75 px-2.5 py-0.5 font-mono text-[9px] font-bold text-purple-200"
                                                    >
                                                        <Sparkles className="h-2.5 w-2.5 text-amber-300" />
                                                        {syn.name} ({syn.matchedCount})
                                                    </span>
                                                ))
                                            ) : (
                                                <span className="font-mono text-[10px] text-zinc-500">
                                                    Moyenne : {st.averageOvr} OVR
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
                {/* 2. DÉFI ENTRE POTES (PVP TEMPS RÉEL • CODE À 4 LETTRES)    */}
                {/* ========================================================= */}
                <section className="rounded-3xl surface-comic-panel p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h2 className="font-comic-display text-2xl font-black uppercase tracking-wide text-white flex items-center gap-2">
                                <Users className="h-6 w-6 text-[#facc15]" />
                                <span>2. Mode Défi entre Potes (PvP Temps Réel)</span>
                            </h2>
                            <p className="text-xs sm:text-sm text-zinc-300">
                                Crée un salon avec un code court à <strong>4 lettres</strong>{' '}
                                ou rejoins un ami en direct : chaque tour attend la validation
                                des deux joueurs avant de révéler simultanément toutes les
                                cartes !
                            </p>
                        </div>

                        {supabaseReady && (
                            <button
                                type="button"
                                onClick={() => void refreshOpenRooms()}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] hover:bg-white/[0.1] px-3 py-1.5 text-xs font-semibold text-zinc-200 cursor-pointer"
                            >
                                <RefreshCw className="h-3.5 w-3.5 text-[#facc15]" />
                                <span>Actualiser les salons</span>
                            </button>
                        )}
                    </div>

                    {pvpError && (
                        <div className="flex items-center gap-2 rounded-xl border border-red-400/50 bg-red-950/60 px-3.5 py-2 text-xs font-semibold text-red-200">
                            <AlertCircle className="h-4 w-4 shrink-0" />
                            <span>{pvpError}</span>
                        </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Créer un Salon */}
                        <div className="rounded-2xl border-2 border-black bg-black/55 p-5 flex flex-col justify-between space-y-4 shadow-[3px_3px_0_#000]">
                            <div>
                                <h3 className="font-comic-display text-lg font-black uppercase text-white">
                                    Créer un Salon à 4 Lettres
                                </h3>
                                <p className="mt-1 text-xs text-zinc-400">
                                    Génère un code unique à envoyer à ton pote ou affiche ton
                                    défi dans le lobby public.
                                </p>

                                <label className="mt-3 inline-flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={isPublicRoom}
                                        onChange={(e) =>
                                            setIsPublicRoom(e.target.checked)
                                        }
                                        className="accent-[#ec1d24] rounded border-white/25 bg-zinc-900"
                                    />
                                    <Globe className="h-3.5 w-3.5 text-sky-400" />
                                    <span>Afficher dans les défis ouverts aux joueurs</span>
                                </label>
                            </div>

                            <button
                                type="button"
                                disabled={pvpBusy || !selectedDeck}
                                onClick={() => void handleCreatePvpRoom()}
                                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border-2 border-black bg-[#ec1d24] hover:bg-red-500 disabled:opacity-45 py-2.5 font-comic-display text-sm font-black uppercase tracking-wider text-white shadow-[3px_3px_0_#000000] cursor-pointer"
                            >
                                <Swords className="h-4 w-4" />
                                <span>
                                    {pvpBusy
                                        ? 'Création…'
                                        : 'Créer un Salon PvP'}
                                </span>
                            </button>
                        </div>

                        {/* Rejoindre avec un code à 4 lettres */}
                        <div className="rounded-2xl border-2 border-black bg-black/55 p-5 flex flex-col justify-between space-y-4 shadow-[3px_3px_0_#000]">
                            <div>
                                <h3 className="font-comic-display text-lg font-black uppercase text-white">
                                    Rejoindre le Code d’un Pote
                                </h3>
                                <p className="mt-1 text-xs text-zinc-400">
                                    Entre le code à 4 lettres communiqué par ton adversaire pour
                                    lancer immédiatement le Tour 1.
                                </p>
                            </div>

                            <div className="flex items-center gap-2">
                                <div className="relative flex-1">
                                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#facc15]" />
                                    <input
                                        type="text"
                                        maxLength={4}
                                        value={joinCodeInput}
                                        onChange={(e) =>
                                            setJoinCodeInput(
                                                e.target.value
                                                    .toUpperCase()
                                                    .replace(/[^A-Z]/g, '')
                                            )
                                        }
                                        placeholder="SNAP"
                                        className="w-full rounded-xl border border-white/20 bg-[#090d16] py-2.5 pl-9 pr-3 font-mono text-base font-black uppercase tracking-[0.35em] text-[#facc15] placeholder-zinc-600 focus:border-[#facc15] focus:outline-none"
                                    />
                                </div>

                                <button
                                    type="button"
                                    disabled={
                                        pvpBusy || joinCodeInput.length !== 4
                                    }
                                    onClick={() =>
                                        void handleJoinPvpRoom(joinCodeInput)
                                    }
                                    className="rounded-xl border-2 border-black bg-[#facc15] hover:bg-yellow-300 disabled:opacity-40 px-5 py-2.5 font-comic-display text-sm font-black uppercase tracking-wider text-zinc-950 shadow-[3px_3px_0_#000000] cursor-pointer"
                                >
                                    Rejoindre
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Défis publics ouverts en temps réel */}
                    {openRooms.length > 0 && (
                        <div className="space-y-2 pt-2">
                            <p className="font-mono text-xs uppercase text-amber-300">
                                Salons en attente d’un adversaire ({openRooms.length}) :
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                {openRooms.map((room) => (
                                    <div
                                        key={room.id}
                                        className="flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-[#0e1320] px-3.5 py-2.5"
                                    >
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <span className="font-mono text-sm font-black tracking-widest text-[#facc15]">
                                                    {room.roomCode}
                                                </span>
                                                <span
                                                    className={`rounded border px-1.5 py-[1px] font-mono text-[9px] font-bold uppercase ${
                                                        PLAYABLE_CAMP_RULES[
                                                            room.hostCamp
                                                        ].accentBadge
                                                    }`}
                                                >
                                                    {
                                                        PLAYABLE_CAMP_RULES[
                                                            room.hostCamp
                                                        ].label
                                                    }
                                                </span>
                                            </div>
                                            <p className="text-xs text-zinc-300">
                                                Hôte :{' '}
                                                <strong>{room.hostUsername}</strong>
                                            </p>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() =>
                                                void handleJoinPvpRoom(
                                                    room.roomCode
                                                )
                                            }
                                            className="rounded-lg border border-black bg-[#ec1d24] hover:bg-red-500 px-3 py-1.5 font-comic-display text-xs font-black uppercase text-white cursor-pointer"
                                        >
                                            Défier
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </section>

                {/* ========================================================= */}
                {/* 3. MODE ENTRAÎNEMENT VS BOT (3 NIVEAUX DE DIFFICULTÉ)      */}
                {/* ========================================================= */}
                <section className="space-y-4">
                    <div>
                        <h2 className="font-comic-display text-2xl font-black uppercase tracking-wide text-white flex items-center gap-2">
                            <Bot className="h-6 w-6 text-sky-400" />
                            <span>3. Entraînement vs Bot IA (3 Niveaux)</span>
                        </h2>
                        <p className="text-xs sm:text-sm text-zinc-400">
                            Teste tes combos de lieux et tes Pouvoirs de Révélation face à
                            l’IA S.H.I.E.L.D. (0 CR).
                        </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {(
                            ['recruit', 'veteran', 'omega'] as AIDifficulty[]
                        ).map((lvl) => {
                            const info = AI_CONQUEST_LEVELS[lvl];
                            return (
                                <div
                                    key={lvl}
                                    className="flex flex-col justify-between rounded-2xl surface-comic-panel p-5 hover:-translate-y-0.5 transition"
                                >
                                    <div>
                                        <span
                                            className={`inline-block rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${info.badgeClass}`}
                                        >
                                            {info.codename}
                                        </span>
                                        <h3 className="mt-3 font-comic-display text-xl font-black uppercase text-white">
                                            {info.title}
                                        </h3>
                                        <p className="mt-2 text-xs sm:text-sm text-zinc-300 leading-relaxed">
                                            {info.description}
                                        </p>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => startBotBattle(lvl)}
                                        className="mt-5 w-full inline-flex items-center justify-center gap-2 rounded-xl border-2 border-black bg-[#161c2a] hover:bg-[#ec1d24] py-2.5 font-comic-display text-sm font-black uppercase tracking-wider text-white shadow-[3px_3px_0_#000000] transition cursor-pointer"
                                    >
                                        <Swords className="h-4 w-4" />
                                        <span>Lancer ({info.title})</span>
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                </section>

                {/* ========================================================= */}
                {/* 4. ENCYCLOPÉDIE : 11 LIEUX MARVEL & 5 POUVOIRS             */}
                {/* ========================================================= */}
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Pool des 11 Lieux Marvel */}
                    <div className="lg:col-span-7 rounded-3xl surface-comic-panel p-6 space-y-4">
                        <div className="flex items-center gap-2">
                            <MapPin className="h-5 w-5 text-[#facc15]" />
                            <h2 className="font-comic-display text-xl font-black uppercase text-white">
                                Les {ALL_LOCATION_IDS.length} Lieux Marvel (3 tirés par match)
                            </h2>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {ALL_LOCATION_IDS.map((locId) => {
                                const loc = MARVEL_LOCATIONS[locId];
                                return (
                                    <div
                                        key={loc.id}
                                        className="group relative overflow-hidden rounded-2xl border-2 border-black outline outline-1 outline-white/15 bg-zinc-950 shadow-[4px_4px_0_#000]"
                                    >
                                        <div className="relative h-24 w-full overflow-hidden border-b-2 border-black">
                                            <Image
                                                src={loc.artworkUrl}
                                                alt={loc.name}
                                                fill
                                                sizes="320px"
                                                unoptimized
                                                className="object-cover object-center transition-transform duration-500 group-hover:scale-105"
                                            />
                                            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
                                            <span className="absolute left-2 top-2 rounded-sm border border-black bg-amber-300 px-1.5 py-[1px] font-mono text-[8px] font-black uppercase text-slate-950 shadow-[1px_1px_0_#000]">
                                                {loc.regionTag}
                                            </span>
                                            <div className="absolute inset-x-2.5 bottom-1.5 flex items-end justify-between gap-2">
                                                <span className="font-comic-display text-base font-black uppercase text-white drop-shadow-[0_2px_2px_#000]">
                                                    {loc.name}
                                                </span>
                                                <span
                                                    className={`shrink-0 rounded border border-black px-1.5 py-0.5 font-mono text-[8px] font-black uppercase ${loc.badgeClass}`}
                                                >
                                                    {loc.shortBadge}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="p-2.5">
                                            <p className="text-[11px] text-zinc-200 leading-snug">
                                                {loc.ruleText}
                                            </p>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* 5 Pouvoirs de Révélation + 7 Ententes */}
                    <div className="lg:col-span-5 rounded-3xl border border-white/10 bg-zinc-950/90 p-6 space-y-5">
                        <div className="space-y-2.5">
                            <h2 className="font-comic-display text-xl font-black uppercase text-white">
                                5 Pouvoirs de Révélation
                            </h2>
                            {(
                                Object.keys(
                                    REVEAL_POWER_METADATA
                                ) as RevealPowerId[]
                            ).map((pid) => {
                                const meta = REVEAL_POWER_METADATA[pid];
                                return (
                                    <div
                                        key={pid}
                                        className="rounded-xl border border-white/10 bg-zinc-900/75 p-2.5"
                                    >
                                        <div className="flex items-center justify-between">
                                            <span
                                                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[9px] font-bold uppercase ${meta.badgeClass}`}
                                            >
                                                <RevealPowerMiniIcon
                                                    power={pid}
                                                />
                                                {meta.label}
                                            </span>
                                            <span className="font-mono text-[9px] text-zinc-400">
                                                {meta.dominantStatLabel}
                                            </span>
                                        </div>
                                        <p className="mt-1 text-[11px] text-zinc-300">
                                            {meta.fullDesc}
                                        </p>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="space-y-2 border-t border-white/10 pt-4">
                            <h3 className="font-comic-display text-base font-black uppercase text-amber-300 flex items-center gap-1.5">
                                <Sparkles className="h-4 w-4" />
                                <span>7 Ententes Marvel (+20 % sur un Lieu)</span>
                            </h3>
                            <div className="flex flex-wrap gap-1.5">
                                {SYNERGY_DEFINITIONS.map((syn) => (
                                    <span
                                        key={syn.id}
                                        className={`rounded-lg border px-2.5 py-1 font-mono text-[10px] font-bold ${syn.accentColor}`}
                                    >
                                        {syn.name}
                                    </span>
                                ))}
                            </div>
                        </div>
                    </div>
                </section>
            </main>
        </div>
    );
}
