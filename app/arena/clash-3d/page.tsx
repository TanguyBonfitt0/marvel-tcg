'use client';

import React, {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import {
    MARVEL_CATALOG,
    normalizeCardAlignment,
    resolveMarvelCardImage,
} from '@/lib/marvel-catalog';
import {
    buildAutoClashDeck,
    buildClashUnitStats,
    CLASH_DECK_SIZE,
    CLASH_MAX_NEUTRAL_JOKERS,
    CLASH_ROLE_META,
    getCuratedClashCards,
    loadSavedClashDeckIds,
    RARITY_FRAME_HEX,
    saveClashDeckIds,
    validateClashDeck,
} from '@/services/clash-stats';
import {
    CLASH_BOT_LEVELS,
    CLASH_RULES,
    ClashEngine,
    ClashHudSnapshot,
} from '@/services/clash-engine';
import { clashSound } from '@/services/clash-audio';
import type { ClashBannerEvent } from '@/components/ClashScene3D';
import { Navbar } from '@/components/ui/Navbar';
import { AIDifficulty, MarvelCard, PlayableCamp, PlayerProfile } from '@/types/tcg';
import {
    ArrowLeft,
    Bot,
    Check,
    Crown,
    Droplets,
    Flame,
    Pause,
    Play,
    RotateCcw,
    Search,
    Shield,
    Skull,
    Sparkles,
    Swords,
    Trophy,
    Volume2,
    VolumeX,
    Wand2,
    Wrench,
    X,
    Zap,
} from 'lucide-react';

const ClashScene3D = dynamic(
    () =>
        import('@/components/ClashScene3D').then((m) => m.ClashScene3D),
    {
        ssr: false,
        loading: () => (
            <div className="flex h-full w-full items-center justify-center bg-[#070b14] text-sm font-mono text-zinc-400">
                Préparation de l’arène…
            </div>
        ),
    }
);

function formatClock(seconds: number): string {
    const clamped = Math.max(0, Math.ceil(seconds));
    const m = Math.floor(clamped / 60);
    const s = clamped % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
}

export default function Clash3DArenaPage() {
    const supabaseReady = isSupabaseConfigured();

    const [loading, setLoading] = useState<boolean>(supabaseReady);
    const [viewerProfile, setViewerProfile] = useState<PlayerProfile | null>(
        null
    );
    const [catalogCards, setCatalogCards] =
        useState<MarvelCard[]>(MARVEL_CATALOG);
    const [ownedCardIds, setOwnedCardIds] = useState<Set<number>>(
        () => new Set()
    );

    // Paramètres pré-match
    const [camp, setCamp] = useState<PlayableCamp>('good');
    const [difficulty, setDifficulty] = useState<AIDifficulty>('veteran');
    const [deckCards, setDeckCards] = useState<MarvelCard[]>(() =>
        buildAutoClashDeck(MARVEL_CATALOG, 'good')
    );
    const [deckEditorOpen, setDeckEditorOpen] = useState(false);
    const [editorSearch, setEditorSearch] = useState('');

    // État du match actif
    const [inMatch, setInMatch] = useState(false);
    const [matchKey, setMatchKey] = useState(0);
    const [selectedHandIdx, setSelectedHandIdx] = useState<number | null>(null);
    const [hud, setHud] = useState<ClashHudSnapshot | null>(null);
    const [soundMuted, setSoundMuted] = useState(false);
    const [activeBanner, setActiveBanner] = useState<ClashBannerEvent | null>(
        null
    );
    const bannerTimerRef = useRef<number | null>(null);

    // Refs partagées avec ClashScene3D (évite tout re-render Three.js)
    const engineRef = useRef<ClashEngine | null>(null);
    const selectedHandIndexRef = useRef<number | null>(null);
    const draggingHandIndexRef = useRef<number | null>(null);
    const dragPointerRef = useRef<{ x: number; y: number } | null>(null);
    const dragDropSignalRef = useRef<{
        seq: number;
        handIndex: number;
        clientX: number;
        clientY: number;
    }>({ seq: 0, handIndex: 0, clientX: 0, clientY: 0 });
    const dragOriginRef = useRef<{ x: number; y: number; moved: boolean } | null>(
        null
    );

    // Synchroniser la ref sélectionnée
    const selectHandIndex = useCallback((idx: number | null) => {
        selectedHandIndexRef.current = idx;
        setSelectedHandIdx(idx);
    }, []);

    // Chargement du catalogue réel et des cartes possédées du joueur
    useEffect(() => {
        if (!supabaseReady) return;
        let cancelled = false;

        fetch('/api/arena/decks', { cache: 'no-store' })
            .then((r) => (r.ok ? r.json() : {}))
            .then(
                (data: {
                    viewerProfile?: PlayerProfile | null;
                    catalogCards?: MarvelCard[];
                    ownedCollection?: Array<{ card: MarvelCard }>;
                }) => {
                    if (cancelled) return;
                    if (data.viewerProfile) {
                        setViewerProfile(data.viewerProfile);
                    }
                    const liveCatalog =
                        Array.isArray(data.catalogCards) &&
                        data.catalogCards.length > 0
                            ? data.catalogCards
                            : MARVEL_CATALOG;
                    setCatalogCards(liveCatalog);

                    const liveOwnedIds = new Set<number>();
                    if (Array.isArray(data.ownedCollection)) {
                        for (const item of data.ownedCollection) {
                            if (item?.card?.id) {
                                liveOwnedIds.add(item.card.id);
                            }
                        }
                    }
                    setOwnedCardIds(liveOwnedIds);
                    setLoading(false);
                }
            )
            .catch(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [supabaseReady]);

    // Roster concentré de 24 héros & vilains Marvel aux pouvoirs signatures
    const curatedCards = useMemo(
        () => getCuratedClashCards(catalogCards),
        [catalogCards]
    );

    // Pool éligible pour le camp choisi (10 personnages du camp + 4 jokers Neutres)
    const eligiblePool = useMemo(() => {
        return curatedCards.filter((c) => {
            const align = normalizeCardAlignment(c.alignment);
            return align === camp || align === 'neutral';
        });
    }, [camp, curatedCards]);

    const cardById = useMemo(() => {
        const m = new Map<number, MarvelCard>();
        for (const c of curatedCards) m.set(c.id, c);
        return m;
    }, [curatedCards]);

    // Initialiser / restaurer le deck sauvegardé quand le camp ou le catalogue change
    useEffect(() => {
        const timer = window.setTimeout(() => {
            const savedIds = loadSavedClashDeckIds(camp);
            if (savedIds) {
                const resolved = savedIds
                    .map((id) => cardById.get(id))
                    .filter((c): c is MarvelCard => Boolean(c));
                if (validateClashDeck(resolved, camp).valid) {
                    setDeckCards(resolved);
                    return;
                }
            }
            setDeckCards(buildAutoClashDeck(catalogCards, camp));
        }, 0);
        return () => window.clearTimeout(timer);
    }, [camp, cardById, catalogCards]);

    const deckValidation = useMemo(
        () => validateClashDeck(deckCards, camp),
        [deckCards, camp]
    );

    const deckUnitStats = useMemo(
        () => deckCards.map((c) => buildClashUnitStats(c)),
        [deckCards]
    );

    const triggerBanner = useCallback((banner: ClashBannerEvent) => {
        setActiveBanner(banner);
        if (bannerTimerRef.current !== null) {
            window.clearTimeout(bannerTimerRef.current);
        }
        bannerTimerRef.current = window.setTimeout(() => {
            setActiveBanner(null);
            bannerTimerRef.current = null;
        }, 2200);
    }, []);

    useEffect(() => {
        return () => {
            if (bannerTimerRef.current !== null) {
                window.clearTimeout(bannerTimerRef.current);
            }
        };
    }, []);

    // Bloquer le scroll de page pendant le match plein écran (évite la barre de défilement)
    useEffect(() => {
        if (!inMatch) return;
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = prev;
        };
    }, [inMatch]);

    // Lancer ou relancer une partie Clash 3D
    const startMatch = useCallback(
        (overrideDifficulty?: AIDifficulty) => {
            if (!deckValidation.valid) return;
            clashSound.unlock();
            const activeDiff = overrideDifficulty ?? difficulty;
            const enemyCamp: PlayableCamp = camp === 'good' ? 'bad' : 'good';
            const enemyDeck = buildAutoClashDeck(catalogCards, enemyCamp);

            saveClashDeckIds(
                camp,
                deckCards.map((c) => c.id)
            );

            const engine = new ClashEngine({
                playerCamp: camp,
                playerDeck: deckCards,
                enemyCamp,
                enemyDeck,
                difficulty: activeDiff,
            });
            engineRef.current = engine;
            selectHandIndex(null);
            draggingHandIndexRef.current = null;
            dragPointerRef.current = null;
            setHud(engine.getHudSnapshot());
            setMatchKey((k) => k + 1);
            setInMatch(true);
            triggerBanner({
                id: Date.now(),
                title: 'COMBAT !',
                subtitle: `${CLASH_BOT_LEVELS[activeDiff].botName} • 2 min 30`,
                tone: 'sky',
            });
        },
        [
            camp,
            catalogCards,
            deckCards,
            deckValidation.valid,
            difficulty,
            selectHandIndex,
            triggerBanner,
        ]
    );

    const toggleMute = useCallback(() => {
        setSoundMuted((prev) => {
            const next = !prev;
            clashSound.muted = next;
            if (!next) clashSound.unlock();
            return next;
        });
    }, []);

    // Raccourcis clavier 1-4 (sélection carte) & Échap (annuler sélection)
    useEffect(() => {
        if (!inMatch) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
                const idx = Number(e.key) - 1;
                selectHandIndex(selectedHandIndexRef.current === idx ? null : idx);
            } else if (e.key === 'Escape') {
                selectHandIndex(null);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [inMatch, selectHandIndex]);

    // Gestion globale du Drag-and-Drop depuis les cartes du HUD vers le plateau 3D
    useEffect(() => {
        if (!inMatch) return;

        const onWindowPointerMove = (e: PointerEvent) => {
            if (draggingHandIndexRef.current === null) return;
            dragPointerRef.current = { x: e.clientX, y: e.clientY };
            if (dragOriginRef.current) {
                const dist = Math.hypot(
                    e.clientX - dragOriginRef.current.x,
                    e.clientY - dragOriginRef.current.y
                );
                if (dist > 14) {
                    dragOriginRef.current.moved = true;
                }
            }
        };

        const onWindowPointerUp = (e: PointerEvent) => {
            const dragIdx = draggingHandIndexRef.current;
            if (dragIdx === null) return;

            const wasDragged = Boolean(dragOriginRef.current?.moved);
            draggingHandIndexRef.current = null;
            dragPointerRef.current = null;
            dragOriginRef.current = null;

            if (wasDragged) {
                dragDropSignalRef.current = {
                    seq: dragDropSignalRef.current.seq + 1,
                    handIndex: dragIdx,
                    clientX: e.clientX,
                    clientY: e.clientY,
                };
            }
        };

        window.addEventListener('pointermove', onWindowPointerMove);
        window.addEventListener('pointerup', onWindowPointerUp);
        window.addEventListener('pointercancel', onWindowPointerUp);
        return () => {
            window.removeEventListener('pointermove', onWindowPointerMove);
            window.removeEventListener('pointerup', onWindowPointerUp);
            window.removeEventListener('pointercancel', onWindowPointerUp);
        };
    }, [inMatch]);

    const handleHudSync = useCallback((snapshot: ClashHudSnapshot) => {
        setHud(snapshot);
    }, []);

    const handleCardDeployed = useCallback(() => {
        selectHandIndex(null);
    }, [selectHandIndex]);

    const togglePause = useCallback(() => {
        const eng = engineRef.current;
        if (!eng || eng.phase === 'finished') return;
        eng.paused = !eng.paused;
        setHud(eng.getHudSnapshot());
    }, []);

    const toggleDeckCard = (card: MarvelCard) => {
        setDeckCards((prev) => {
            const exists = prev.some((c) => c.id === card.id);
            if (exists) {
                return prev.filter((c) => c.id !== card.id);
            }
            if (prev.length >= CLASH_DECK_SIZE) return prev;
            const align = normalizeCardAlignment(card.alignment);
            if (align === 'neutral') {
                const currentNeutrals = prev.filter(
                    (c) => normalizeCardAlignment(c.alignment) === 'neutral'
                ).length;
                if (currentNeutrals >= CLASH_MAX_NEUTRAL_JOKERS) return prev;
            }
            return [...prev, card];
        });
    };

    const filteredEditorPool = useMemo(() => {
        const q = editorSearch.trim().toLowerCase();
        return eligiblePool
            .map((c) => buildClashUnitStats(c))
            .filter((st) => {
                if (!q) return true;
                return (
                    st.card.name.toLowerCase().includes(q) ||
                    st.roleLabel.toLowerCase().includes(q) ||
                    st.power.name.toLowerCase().includes(q) ||
                    st.power.shortTag.toLowerCase().includes(q) ||
                    st.power.description.toLowerCase().includes(q)
                );
            })
            .sort((a, b) => a.cost - b.cost || b.ovr - a.ovr);
    }, [editorSearch, eligiblePool]);

    // =========================================================================
    // VUE 1 : ARÈNE EN COURS DE PARTIE (PLEIN ÉCRAN + HUD MINIMALISTE)
    // =========================================================================
    if (inMatch && hud) {
        const botMeta = CLASH_BOT_LEVELS[difficulty];
        const elixirWhole = Math.floor(hud.playerElixir);
        const elixirPct = (hud.playerElixir / CLASH_RULES.maxElixir) * 100;

        return (
            <div className="fixed inset-0 z-50 h-[100dvh] w-full overflow-hidden bg-[#050812] text-white select-none">
                {/* Scène 3D Three.js plein écran (0 re-render lié au HUD) */}
                <div className="absolute inset-0">
                    <ClashScene3D
                        engineRef={engineRef}
                        selectedHandIndexRef={selectedHandIndexRef}
                        matchKey={matchKey}
                        onHudSync={handleHudSync}
                        onCardDeployed={handleCardDeployed}
                        onBannerEvent={triggerBanner}
                        draggingHandIndexRef={draggingHandIndexRef}
                        dragPointerRef={dragPointerRef}
                        dragDropSignalRef={dragDropSignalRef}
                    />
                </div>

                {/* BANNIÈRE COMICS D'ÉVÉNEMENT AU CENTRE DE L'ARÈNE */}
                {activeBanner && hud.phase !== 'finished' && (
                    <div
                        key={activeBanner.id}
                        className="pointer-events-none absolute inset-x-0 top-20 sm:top-24 z-30 flex justify-center px-4 animate-bounce"
                    >
                        <div
                            className={`-skew-x-6 rounded-2xl border-2 border-black px-6 py-2.5 text-center shadow-[6px_6px_0_#000] ${
                                activeBanner.tone === 'gold'
                                    ? 'bg-gradient-to-r from-amber-400 via-[#facc15] to-amber-300 text-zinc-950'
                                    : activeBanner.tone === 'red'
                                      ? 'bg-gradient-to-r from-[#b91c1c] via-[#ec1d24] to-red-500 text-white'
                                      : activeBanner.tone === 'purple'
                                        ? 'bg-gradient-to-r from-purple-700 via-fuchsia-600 to-pink-500 text-white'
                                        : 'bg-gradient-to-r from-sky-600 via-cyan-500 to-sky-400 text-zinc-950'
                            }`}
                        >
                            <div className="font-comic-display italic text-xl sm:text-3xl font-black uppercase tracking-wider leading-none">
                                {activeBanner.title}
                            </div>
                            {activeBanner.subtitle && (
                                <div className="mt-0.5 font-mono text-[10px] sm:text-xs font-extrabold uppercase tracking-wider opacity-90">
                                    {activeBanner.subtitle}
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* HUD SUPÉRIEUR : COURONNES, TIMER, PHASE & CONTRÔLES */}
                <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-2.5 sm:p-4">
                    {/* Adversaire & Couronnes */}
                    <div className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-red-400/25 bg-[#070b15]/78 px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.55)] backdrop-blur-xl ring-1 ring-black/60">
                        <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-red-500/40 bg-gradient-to-br from-red-600/35 to-red-950/60 text-red-300">
                            <Bot className="h-4 w-4" />
                        </div>
                        <div className="leading-tight">
                            <div className="font-comic-display text-xs sm:text-sm font-black tracking-wide text-white">
                                {botMeta.botName}
                            </div>
                            <div className="flex items-center gap-1 mt-0.5">
                                {[0, 1, 2].map((i) => (
                                    <Crown
                                        key={`ec-${i}`}
                                        className={`h-3.5 w-3.5 ${
                                            i < hud.enemyCrowns
                                                ? 'fill-[#ef4444] text-[#ef4444] drop-shadow-[0_0_6px_rgba(239,68,68,0.75)]'
                                                : 'text-zinc-600'
                                        }`}
                                    />
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Timer central + Indicateur ×2 / Mort Subite */}
                    <div className="flex flex-col items-center gap-1">
                        <div
                            className={`rounded-2xl border px-4 py-1.5 font-mono text-base sm:text-xl font-black tracking-widest shadow-[0_8px_24px_rgba(0,0,0,0.55)] backdrop-blur-xl ring-1 ring-black/60 ${
                                hud.phase === 'sudden_death'
                                    ? 'border-red-300/60 bg-gradient-to-r from-red-700 to-rose-600 text-white animate-pulse'
                                    : hud.doubleElixir
                                      ? 'border-fuchsia-300/50 bg-gradient-to-r from-purple-700/90 to-fuchsia-600/90 text-white'
                                      : 'border-white/15 bg-[#070b15]/80 text-white'
                            }`}
                        >
                            {formatClock(hud.timeRemaining)}
                        </div>
                        {hud.phase === 'sudden_death' ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-black bg-[#facc15] px-2.5 py-0.5 font-comic-display text-[10px] font-black uppercase tracking-wider text-zinc-950 shadow-md">
                                <Flame className="h-3 w-3" />
                                MORT SUBITE • 1 TOUR = VICTOIRE
                            </span>
                        ) : hud.doubleElixir ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-fuchsia-300/40 bg-fuchsia-600/90 px-2.5 py-0.5 font-comic-display text-[10px] font-black uppercase tracking-wider text-white shadow-md">
                                <Zap className="h-3 w-3" />
                                ×2 ÉLIXIR
                            </span>
                        ) : null}
                    </div>

                    {/* Couronnes Joueur + Boutons rapides */}
                    <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
                        <div className="hidden sm:flex items-center gap-2 rounded-2xl border border-sky-400/25 bg-[#070b15]/78 px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.55)] backdrop-blur-xl ring-1 ring-black/60">
                            <div className="text-right leading-tight">
                                <div className="font-comic-display text-xs font-black text-sky-300">
                                    {viewerProfile?.username || 'TOI'}
                                </div>
                                <div className="flex items-center justify-end gap-1 mt-0.5">
                                    {[0, 1, 2].map((i) => (
                                        <Crown
                                            key={`pc-${i}`}
                                            className={`h-3.5 w-3.5 ${
                                                i < hud.playerCrowns
                                                    ? 'fill-[#facc15] text-[#facc15] drop-shadow-[0_0_6px_rgba(250,204,21,0.75)]'
                                                    : 'text-zinc-600'
                                            }`}
                                        />
                                    ))}
                                </div>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={toggleMute}
                            title={soundMuted ? 'Activer les effets sonores' : 'Couper le son'}
                            className="rounded-xl border border-white/15 bg-[#070b15]/78 hover:bg-white/15 p-2 text-zinc-200 shadow-lg backdrop-blur-xl transition cursor-pointer"
                        >
                            {soundMuted ? (
                                <VolumeX className="h-4 w-4 text-zinc-500" />
                            ) : (
                                <Volume2 className="h-4 w-4 text-sky-400" />
                            )}
                        </button>
                        <button
                            type="button"
                            onClick={togglePause}
                            title={hud.paused ? 'Reprendre' : 'Pause'}
                            className="rounded-xl border border-white/15 bg-[#070b15]/78 hover:bg-white/15 p-2 text-zinc-200 shadow-lg backdrop-blur-xl transition cursor-pointer"
                        >
                            {hud.paused ? (
                                <Play className="h-4 w-4 text-[#facc15]" />
                            ) : (
                                <Pause className="h-4 w-4" />
                            )}
                        </button>
                        <button
                            type="button"
                            onClick={() => startMatch()}
                            title="Rejouer"
                            className="rounded-xl border border-white/15 bg-[#070b15]/78 hover:bg-white/15 p-2 text-zinc-200 shadow-lg backdrop-blur-xl transition cursor-pointer"
                        >
                            <RotateCcw className="h-4 w-4 text-[#facc15]" />
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setInMatch(false);
                                selectHandIndex(null);
                            }}
                            title="Quitter le combat"
                            className="rounded-xl border border-white/15 bg-[#070b15]/78 hover:bg-[#ec1d24] p-2 text-zinc-200 hover:text-white shadow-lg backdrop-blur-xl transition cursor-pointer"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                </header>

                {/* HUD INFÉRIEUR : BARRE D'ÉLIXIR + MAIN DE 4 CARTES + SUIVANTE */}
                <footer className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-1.5 px-2 pb-2 sm:px-4 sm:pb-2.5">
                    {/* Indication compacte avec pouvoir signature de la carte sélectionnée */}
                    {selectedHandIdx !== null &&
                        hud.phase !== 'finished' &&
                        hud.playerHand[selectedHandIdx] && (
                            <div className="flex items-center gap-2 rounded-full border border-emerald-400/50 bg-[#050811]/88 px-3.5 py-1 text-[11px] font-semibold text-emerald-200 shadow-xl backdrop-blur-xl">
                                <span
                                    className="rounded px-1.5 py-0.5 font-mono text-[9px] font-black uppercase text-zinc-950"
                                    style={{
                                        backgroundColor:
                                            hud.playerHand[selectedHandIdx].power
                                                .vfxColor,
                                    }}
                                >
                                    {
                                        hud.playerHand[selectedHandIdx].power
                                            .shortTag
                                    }
                                </span>
                                <span className="truncate max-w-[75vw] sm:max-w-md">
                                    <strong className="text-white">
                                        {
                                            hud.playerHand[selectedHandIdx].card
                                                .name
                                        }
                                    </strong>{' '}
                                    —{' '}
                                    {
                                        hud.playerHand[selectedHandIdx].power
                                            .name
                                    }
                                </span>
                            </div>
                        )}

                    <div className="pointer-events-auto w-full max-w-xl rounded-2xl border border-white/15 bg-[#070b15]/82 p-2 sm:p-2.5 shadow-[0_14px_40px_rgba(0,0,0,0.7)] backdrop-blur-xl ring-1 ring-black/70 space-y-2">
                        {/* Barre d'Élixir (0–10) */}
                        <div className="flex items-center gap-2">
                            <div
                                className={`flex h-7 w-9 shrink-0 items-center justify-center rounded-xl border border-white/25 font-comic-display text-base font-black text-white shadow-[0_0_16px_rgba(217,70,239,0.5)] ${
                                    hud.doubleElixir
                                        ? 'bg-gradient-to-br from-[#facc15] via-fuchsia-500 to-purple-700'
                                        : 'bg-gradient-to-br from-fuchsia-500 to-purple-700'
                                }`}
                            >
                                {elixirWhole}
                            </div>

                            <div className="relative h-4 flex-1 overflow-hidden rounded-full border border-white/15 bg-black/70 shadow-inner">
                                <div
                                    style={{ width: `${elixirPct}%` }}
                                    className={`h-full transition-[width] duration-75 ${
                                        hud.doubleElixir
                                            ? 'bg-gradient-to-r from-fuchsia-500 via-purple-400 to-[#facc15] shadow-[0_0_18px_rgba(250,204,21,0.75)]'
                                            : 'bg-gradient-to-r from-purple-600 via-fuchsia-500 to-pink-400 shadow-[0_0_14px_rgba(217,70,239,0.6)]'
                                    }`}
                                />
                                {/* Graduations 1..9 */}
                                <div className="pointer-events-none absolute inset-0 grid grid-cols-10">
                                    {Array.from({ length: 10 }).map((_, idx) => (
                                        <div
                                            key={idx}
                                            className="border-r border-black/50 last:border-r-0"
                                        />
                                    ))}
                                </div>
                            </div>

                            <span className="hidden sm:inline-flex items-center gap-1 font-mono text-[10px] font-bold text-fuchsia-300">
                                <Droplets className="h-3 w-3" />
                                {hud.doubleElixir ? '×2' : '×1'}
                            </span>
                        </div>

                        {/* Main de 4 cartes + Prochaine carte */}
                        <div className="flex items-end justify-between gap-2">
                            <div className="grid grid-cols-4 gap-1.5 sm:gap-2 flex-1">
                                {hud.playerHand.map((st, idx) => {
                                    const canAfford =
                                        hud.playerElixir >= st.cost;
                                    const chargeRatio = Math.min(
                                        1,
                                        hud.playerElixir / Math.max(1, st.cost)
                                    );
                                    const isSelected = selectedHandIdx === idx;
                                    const imgUrl = resolveMarvelCardImage(
                                        st.card.id,
                                        st.card.image_url
                                    );
                                    const frameHex = RARITY_FRAME_HEX[st.rarity];

                                    return (
                                        <button
                                            key={`${st.cardId}-${idx}`}
                                            type="button"
                                            title={`${st.card.name} — ${st.power.name} : ${st.power.description}`}
                                            onPointerDown={(e) => {
                                                clashSound.unlock();
                                                if (!canAfford || hud.phase === 'finished') {
                                                    return;
                                                }
                                                draggingHandIndexRef.current = idx;
                                                dragPointerRef.current = {
                                                    x: e.clientX,
                                                    y: e.clientY,
                                                };
                                                dragOriginRef.current = {
                                                    x: e.clientX,
                                                    y: e.clientY,
                                                    moved: false,
                                                };
                                            }}
                                            onClick={() => {
                                                if (!canAfford) return;
                                                selectHandIndex(
                                                    isSelected ? null : idx
                                                );
                                            }}
                                            style={{
                                                borderColor: isSelected
                                                    ? '#facc15'
                                                    : frameHex,
                                            }}
                                            className={`group relative flex flex-col overflow-hidden rounded-xl border-2 bg-zinc-950 text-left transition-transform touch-none cursor-pointer ${
                                                isSelected
                                                    ? '-translate-y-2 scale-[1.03] shadow-[0_0_22px_rgba(250,204,21,0.65)]'
                                                    : canAfford
                                                      ? 'hover:-translate-y-1 shadow-[3px_3px_0_#000]'
                                                      : 'cursor-not-allowed'
                                            }`}
                                        >
                                            <div className="relative h-[78px] sm:h-[88px] w-full overflow-hidden bg-zinc-900">
                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                <img
                                                    src={imgUrl}
                                                    alt={st.card.name}
                                                    draggable={false}
                                                    className={`h-full w-full object-cover object-top transition ${
                                                        canAfford
                                                            ? ''
                                                            : 'grayscale-[55%] brightness-75'
                                                    }`}
                                                />
                                                <div className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black via-black/70 to-transparent" />

                                                {/* Rideau de charge élixir en direct */}
                                                {!canAfford && (
                                                    <div
                                                        style={{
                                                            height: `${Math.round(
                                                                (1 - chargeRatio) *
                                                                    100
                                                            )}%`,
                                                        }}
                                                        className="pointer-events-none absolute inset-x-0 top-0 bg-black/65 transition-[height] duration-75"
                                                    />
                                                )}

                                                {/* Coût élixir */}
                                                <span
                                                    className={`absolute left-1 top-1 flex h-5 w-5 sm:h-6 sm:w-6 items-center justify-center rounded-full border-2 border-black font-comic-display text-[11px] sm:text-xs font-black text-white shadow ${
                                                        canAfford
                                                            ? 'bg-fuchsia-600'
                                                            : 'bg-zinc-700'
                                                    }`}
                                                >
                                                    {st.cost}
                                                </span>

                                                {/* Raccourci clavier */}
                                                <span className="hidden sm:flex absolute right-1 top-1 h-4 w-4 items-center justify-center rounded bg-black/75 font-mono text-[9px] font-bold text-zinc-300">
                                                    {idx + 1}
                                                </span>

                                                <div className="absolute inset-x-1 bottom-1 space-y-0.5">
                                                    <div className="truncate font-comic-display text-[11px] sm:text-xs font-black text-white leading-tight">
                                                        {st.card.name}
                                                    </div>
                                                    <div
                                                        className="inline-block max-w-full truncate rounded px-1 py-[1px] font-mono text-[7.5px] sm:text-[8px] font-black uppercase text-zinc-950"
                                                        style={{
                                                            backgroundColor:
                                                                st.power.vfxColor,
                                                        }}
                                                    >
                                                        {st.power.shortTag}
                                                    </div>
                                                </div>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Prochaine carte en file */}
                            {hud.playerNextCard && (
                                <div className="flex flex-col items-center gap-0.5 shrink-0 pl-1.5 border-l border-white/10">
                                    <span className="font-mono text-[8px] font-bold uppercase text-zinc-400">
                                        Suiv.
                                    </span>
                                    <div className="relative h-12 w-10 overflow-hidden rounded-lg border border-white/20 bg-zinc-900 opacity-85">
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                            src={resolveMarvelCardImage(
                                                hud.playerNextCard.card.id,
                                                hud.playerNextCard.card.image_url
                                            )}
                                            alt={hud.playerNextCard.card.name}
                                            className="h-full w-full object-cover object-top"
                                        />
                                        <span className="absolute bottom-0.5 right-0.5 rounded bg-fuchsia-700 px-1 font-mono text-[8px] font-black text-white">
                                            {hud.playerNextCard.cost}
                                        </span>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </footer>

                {/* OVERLAY PAUSE */}
                {hud.paused && hud.phase !== 'finished' && (
                    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
                        <div className="w-full max-w-sm rounded-2xl border-2 border-black bg-[#0b101c] p-6 text-center shadow-[8px_8px_0_#000] space-y-4">
                            <h2 className="font-comic-display italic text-3xl font-black uppercase text-white">
                                Combat en Pause
                            </h2>
                            <div className="flex flex-col gap-2.5">
                                <button
                                    type="button"
                                    onClick={togglePause}
                                    className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-black bg-[#facc15] hover:bg-amber-300 px-5 py-3 font-comic-display text-sm font-black uppercase tracking-wider text-zinc-950 shadow-[3px_3px_0_#000] cursor-pointer"
                                >
                                    <Play className="h-4 w-4" />
                                    Reprendre
                                </button>
                                <button
                                    type="button"
                                    onClick={() => startMatch()}
                                    className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-black bg-white/10 hover:bg-white/15 px-5 py-2.5 font-comic-display text-sm font-black uppercase tracking-wider text-white cursor-pointer"
                                >
                                    <RotateCcw className="h-4 w-4" />
                                    Recommencer
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setInMatch(false)}
                                    className="rounded-xl border border-white/15 bg-black/40 hover:bg-[#ec1d24] px-5 py-2 text-xs font-bold text-zinc-300 hover:text-white cursor-pointer"
                                >
                                    Retour au Lobby Clash
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* OVERLAY FIN DE MATCH */}
                {hud.phase === 'finished' && (
                    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
                        <div className="w-full max-w-md overflow-hidden rounded-2xl border-2 border-black bg-[#0b101c] shadow-[8px_8px_0_#000]">
                            <div
                                className={`h-2 w-full ${
                                    hud.winner === 'player'
                                        ? 'bg-gradient-to-r from-[#facc15] via-amber-400 to-emerald-400'
                                        : hud.winner === 'enemy'
                                          ? 'bg-gradient-to-r from-[#b91c1c] via-[#ec1d24] to-orange-500'
                                          : 'bg-gradient-to-r from-sky-400 to-zinc-400'
                                }`}
                            />
                            <div className="p-6 text-center space-y-5">
                                <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-black bg-black/60 shadow-[3px_3px_0_#000]">
                                    {hud.winner === 'player' ? (
                                        <Trophy className="h-9 w-9 text-[#facc15]" />
                                    ) : hud.winner === 'enemy' ? (
                                        <Skull className="h-9 w-9 text-[#ec1d24]" />
                                    ) : (
                                        <Swords className="h-9 w-9 text-sky-400" />
                                    )}
                                </div>

                                <div className="space-y-1">
                                    <h2 className="font-comic-display italic text-4xl font-black uppercase text-white comic-text-outline">
                                        {hud.winner === 'player'
                                            ? 'VICTOIRE !'
                                            : hud.winner === 'enemy'
                                              ? 'DÉFAITE'
                                              : 'ÉGALITÉ'}
                                    </h2>
                                    {hud.winReason && (
                                        <p className="text-xs sm:text-sm text-zinc-300">
                                            {hud.winReason}
                                        </p>
                                    )}
                                </div>

                                {/* Score des Couronnes */}
                                <div className="flex items-center justify-center gap-6 rounded-xl border border-white/10 bg-black/45 py-3 px-4">
                                    <div className="text-center">
                                        <div className="font-mono text-[10px] uppercase text-sky-300">
                                            Toi
                                        </div>
                                        <div className="font-comic-display text-3xl font-black text-[#facc15]">
                                            {hud.playerCrowns}
                                        </div>
                                    </div>
                                    <span className="font-comic-display text-xl font-black text-zinc-500">
                                        —
                                    </span>
                                    <div className="text-center">
                                        <div className="font-mono text-[10px] uppercase text-red-300">
                                            {botMeta.botName}
                                        </div>
                                        <div className="font-comic-display text-3xl font-black text-red-400">
                                            {hud.enemyCrowns}
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-2.5 text-xs">
                                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                                        <div className="font-mono text-[10px] uppercase text-zinc-400">
                                            Unités déployées
                                        </div>
                                        <div className="font-comic-display text-lg font-black text-white">
                                            {hud.playerUnitsDeployed}
                                        </div>
                                    </div>
                                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                                        <div className="font-mono text-[10px] uppercase text-zinc-400">
                                            Dégâts infligés
                                        </div>
                                        <div className="font-comic-display text-lg font-black text-[#facc15]">
                                            {hud.playerDamageDealt.toLocaleString(
                                                'fr-FR'
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                                    <button
                                        type="button"
                                        onClick={() => startMatch()}
                                        className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border-2 border-black bg-[#ec1d24] hover:bg-red-500 px-5 py-3 font-comic-display text-base font-black uppercase tracking-wider text-white shadow-[3px_3px_0_#000] transition cursor-pointer"
                                    >
                                        <RotateCcw className="h-4 w-4" />
                                        Rejouer
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setInMatch(false)}
                                        className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border-2 border-black bg-[#facc15] hover:bg-amber-300 px-5 py-3 font-comic-display text-sm font-black uppercase tracking-wider text-zinc-950 shadow-[3px_3px_0_#000] transition cursor-pointer"
                                    >
                                        <Wrench className="h-4 w-4" />
                                        Modifier Deck
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        );
    }

    // =========================================================================
    // VUE 2 : LOBBY PRÉ-MATCH & COMPOSITEUR DE DECK 8 CARTES
    // =========================================================================
    return (
        <div className="min-h-screen bg-[#07090f] text-zinc-100 pb-20 md:pb-10">
            <Navbar
                isLoggedIn={Boolean(viewerProfile) || !supabaseReady}
                username={viewerProfile?.username ?? (supabaseReady ? null : 'Agent Stark')}
                credits={viewerProfile?.credits ?? (supabaseReady ? null : 1250)}
            />

            <main className="mx-auto max-w-6xl px-4 py-7 space-y-7">
                {/* Bannière Héro Clash Marvel */}
                <section className="surface-comic-panel relative overflow-hidden rounded-3xl p-6 sm:p-8">
                    <div className="h-[3px] absolute inset-x-0 top-0 bg-gradient-to-r from-[#b91c1c] via-[#ec1d24] to-[#facc15]" />
                    <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(236,29,36,0.22),transparent_65%)]" />
                    <div className="pointer-events-none absolute inset-0 bg-comic-halftone opacity-35" />

                    <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                        <div className="max-w-2xl space-y-3">
                            <div className="flex flex-wrap items-center gap-2">
                                <Link
                                    href="/arena"
                                    className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-black/50 hover:bg-white/10 px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-zinc-300 transition"
                                >
                                    <ArrowLeft className="h-3 w-3" />
                                    Arène
                                </Link>
                                <span className="comics-brick rounded-[3px] px-2.5 py-0.5 text-[10px]">
                                    NOUVEAU MODE TEMPS RÉEL
                                </span>
                            </div>

                            <h1 className="font-comic-display italic text-3xl sm:text-5xl font-black uppercase leading-none text-white comic-text-outline">
                                MARVEL CLASH{' '}
                                <span className="text-[#facc15]">ARENA</span>
                            </h1>

                            <p className="text-sm text-zinc-300 leading-relaxed">
                                Défends la <strong>Tour des Avengers</strong>{' '}
                                face au <strong>Château Fatalis</strong> !
                                Choisis <strong>8 personnages iconiques</strong>{' '}
                                parmi nos <strong>24 héros &amp; vilains</strong>{' '}
                                dotés chacun d’un pouvoir signature (Bond Gamma
                                de Hulk, Éclairs en chaîne de Thor, Rayon
                                Unibeam d’Iron Man…).
                            </p>
                        </div>

                        <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
                            <button
                                type="button"
                                disabled={loading || !deckValidation.valid}
                                onClick={() => startMatch()}
                                className="inline-flex items-center justify-center gap-2.5 rounded-2xl border-2 border-black bg-[#ec1d24] hover:bg-red-500 disabled:opacity-45 px-7 py-4 font-comic-display text-lg font-black uppercase tracking-wider text-white shadow-[5px_5px_0_#000] transition cursor-pointer"
                            >
                                <Play className="h-5 w-5 fill-white" />
                                <span>Lancer le Combat</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setDeckEditorOpen(true)}
                                className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-black bg-[#facc15] hover:bg-amber-300 px-6 py-3 font-comic-display text-sm font-black uppercase tracking-wider text-zinc-950 shadow-[4px_4px_0_#000] transition cursor-pointer"
                            >
                                <Wrench className="h-4 w-4" />
                                <span>Modifier mon Deck (8)</span>
                            </button>
                        </div>
                    </div>
                </section>

                {/* Sélecteurs Camp & Difficulté du Bot */}
                <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Choix du Camp */}
                    <div className="surface-comic-panel rounded-2xl p-5 space-y-4">
                        <div>
                            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                                1. TON CAMP (0–2 JOKERS NEUTRES)
                            </span>
                            <h2 className="font-comic-display text-2xl font-black text-white">
                                Choisis ton Alliance
                            </h2>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <button
                                type="button"
                                onClick={() => setCamp('good')}
                                className={`flex flex-col items-start gap-2 rounded-2xl border-2 p-4 text-left transition cursor-pointer ${
                                    camp === 'good'
                                        ? 'border-sky-400 bg-sky-500/15 shadow-[4px_4px_0_#000]'
                                        : 'border-white/10 bg-black/45 hover:border-white/25'
                                }`}
                            >
                                <div className="flex items-center gap-2">
                                    <Shield className="h-5 w-5 text-sky-400" />
                                    <span className="font-comic-display text-xl font-black text-white">
                                        HÉROS
                                    </span>
                                </div>
                                <p className="text-xs text-zinc-400">
                                    10 Avengers &amp; Héros + jusqu’à 2 Neutres
                                    en renfort.
                                </p>
                            </button>

                            <button
                                type="button"
                                onClick={() => setCamp('bad')}
                                className={`flex flex-col items-start gap-2 rounded-2xl border-2 p-4 text-left transition cursor-pointer ${
                                    camp === 'bad'
                                        ? 'border-[#ec1d24] bg-[#ec1d24]/15 shadow-[4px_4px_0_#000]'
                                        : 'border-white/10 bg-black/45 hover:border-white/25'
                                }`}
                            >
                                <div className="flex items-center gap-2">
                                    <Skull className="h-5 w-5 text-[#ec1d24]" />
                                    <span className="font-comic-display text-xl font-black text-white">
                                        VILAINS
                                    </span>
                                </div>
                                <p className="text-xs text-zinc-400">
                                    10 Super-Vilains + jusqu’à 2 Neutres en
                                    renfort.
                                </p>
                            </button>
                        </div>
                    </div>

                    {/* Difficulté du Bot */}
                    <div className="surface-comic-panel rounded-2xl p-5 space-y-4">
                        <div>
                            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                                2. ADVERSAIRE IA
                            </span>
                            <h2 className="font-comic-display text-2xl font-black text-white">
                                Niveau du Bot
                            </h2>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            {(['recruit', 'veteran', 'omega'] as AIDifficulty[]).map(
                                (lvl) => {
                                    const meta = CLASH_BOT_LEVELS[lvl];
                                    const active = difficulty === lvl;
                                    return (
                                        <button
                                            key={lvl}
                                            type="button"
                                            onClick={() => setDifficulty(lvl)}
                                            className={`flex flex-col justify-between gap-2 rounded-xl border-2 p-3.5 text-left transition cursor-pointer ${
                                                active
                                                    ? 'border-[#facc15] bg-[#facc15]/12 shadow-[3px_3px_0_#000]'
                                                    : 'border-white/10 bg-black/45 hover:border-white/25'
                                            }`}
                                        >
                                            <div className="space-y-1">
                                                <span
                                                    className={`inline-block rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${meta.badgeClass}`}
                                                >
                                                    {meta.label}
                                                </span>
                                                <div className="font-comic-display text-base font-black text-white">
                                                    {meta.botName}
                                                </div>
                                            </div>
                                            <p className="text-[11px] text-zinc-400 leading-snug">
                                                {meta.description}
                                            </p>
                                        </button>
                                    );
                                }
                            )}
                        </div>
                    </div>
                </section>

                {/* Aperçu du Deck 8 Cartes + Pouvoirs Signatures */}
                <section className="surface-comic-panel rounded-2xl p-5 sm:p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="font-comic-display text-2xl font-black text-white">
                                Ton Deck de Combat ({deckCards.length}/
                                {CLASH_DECK_SIZE})
                            </h2>
                            <div className="mt-1 flex flex-wrap items-center gap-3 font-mono text-xs text-zinc-400">
                                <span>
                                    Coût moyen :{' '}
                                    <strong className="text-fuchsia-300">
                                        {deckValidation.averageCost} Élixir
                                    </strong>
                                </span>
                                <span>•</span>
                                <span>
                                    Jokers Neutres :{' '}
                                    <strong className="text-[#facc15]">
                                        {deckValidation.neutralCount}/
                                        {CLASH_MAX_NEUTRAL_JOKERS}
                                    </strong>
                                </span>
                                <span>•</span>
                                <span>
                                    Tank {deckValidation.roleCounts.tank} • Dist.{' '}
                                    {deckValidation.roleCounts.mage} • Duel{' '}
                                    {deckValidation.roleCounts.duelist} • Rush{' '}
                                    {deckValidation.roleCounts.rush}
                                </span>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() =>
                                    setDeckCards(
                                        buildAutoClashDeck(catalogCards, camp)
                                    )
                                }
                                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] px-3.5 py-2 text-xs font-bold text-zinc-200 transition cursor-pointer"
                            >
                                <Wand2 className="h-3.5 w-3.5 text-[#facc15]" />
                                Auto-Deck
                            </button>
                            <button
                                type="button"
                                onClick={() => setDeckEditorOpen(true)}
                                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-black bg-[#facc15] hover:bg-amber-300 px-4 py-2 font-comic-display text-xs font-black uppercase tracking-wider text-zinc-950 shadow-[2px_2px_0_#000] transition cursor-pointer"
                            >
                                <Wrench className="h-3.5 w-3.5" />
                                Changer les cartes ({eligiblePool.length})
                            </button>
                        </div>
                    </div>

                    {!deckValidation.valid && (
                        <div className="rounded-xl border border-red-400/50 bg-red-950/60 px-4 py-3 text-xs font-semibold text-red-200">
                            {deckValidation.errors.join(' ')}
                        </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                        {deckUnitStats.map((st) => (
                            <div
                                key={st.cardId}
                                style={{
                                    borderColor: RARITY_FRAME_HEX[st.rarity],
                                }}
                                className="group relative flex flex-col overflow-hidden rounded-2xl border-2 bg-[#0b101b] shadow-[4px_4px_0_#000] transition hover:-translate-y-0.5"
                            >
                                <div className="relative h-36 w-full overflow-hidden bg-zinc-900">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={resolveMarvelCardImage(
                                            st.card.id,
                                            st.card.image_url
                                        )}
                                        alt={st.card.name}
                                        className="h-full w-full object-cover object-top transition duration-300 group-hover:scale-105"
                                        loading="lazy"
                                    />
                                    <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-[#0b101b] via-[#0b101b]/55 to-transparent" />

                                    <span className="absolute left-2 top-2 flex h-7 w-7 items-center justify-center rounded-full border-2 border-black bg-fuchsia-600 font-comic-display text-sm font-black text-white shadow-[2px_2px_0_#000]">
                                        {st.cost}
                                    </span>

                                    <div className="absolute right-2 top-2 flex items-center gap-1">
                                        {st.alignment === 'neutral' && (
                                            <span className="rounded border border-black bg-[#facc15] px-1.5 py-0.5 font-mono text-[9px] font-black uppercase text-zinc-950">
                                                JOKER
                                            </span>
                                        )}
                                        <span
                                            className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${CLASH_ROLE_META[st.role].badgeClass}`}
                                        >
                                            {CLASH_ROLE_META[st.role].shortLabel}
                                        </span>
                                    </div>

                                    <div className="absolute inset-x-2.5 bottom-1.5 flex items-end justify-between gap-2">
                                        <div className="truncate font-comic-display text-base font-black text-white drop-shadow">
                                            {st.card.name}
                                        </div>
                                        <div className="shrink-0 font-mono text-[10px] font-bold text-zinc-300">
                                            {st.maxHp} PV • {st.damage} ATQ
                                        </div>
                                    </div>
                                </div>

                                <div className="flex flex-1 flex-col gap-1.5 px-3 py-2.5 border-t border-white/10">
                                    <div className="flex items-center justify-between gap-2">
                                        <span
                                            className="truncate font-comic-display text-xs font-black uppercase tracking-wide"
                                            style={{
                                                color: st.power.vfxColor,
                                            }}
                                        >
                                            {st.power.name}
                                        </span>
                                        <span
                                            className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[8.5px] font-black uppercase text-zinc-950"
                                            style={{
                                                backgroundColor:
                                                    st.power.vfxColor,
                                            }}
                                        >
                                            {st.power.shortTag}
                                        </span>
                                    </div>
                                    <p className="text-[11px] leading-snug text-zinc-300">
                                        {st.power.description}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>
            </main>

            {/* MODALE ÉDITEUR DE DECK 8 CARTES (ROSTER CURATÉ 24 MARVEL) */}
            {deckEditorOpen && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Composer mon deck 8 cartes"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-5 backdrop-blur-sm"
                    onClick={() => setDeckEditorOpen(false)}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border-2 border-black bg-[#0b0f19] shadow-[8px_8px_0_#000]"
                    >
                        <div className="h-[3px] w-full bg-gradient-to-r from-[#b91c1c] via-[#ec1d24] to-[#facc15]" />
                        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
                            <div>
                                <h2 className="font-comic-display italic text-2xl font-black uppercase text-white">
                                    Roster {camp === 'good' ? 'Héros' : 'Vilains'}{' '}
                                    ({deckCards.length}/{CLASH_DECK_SIZE})
                                </h2>
                                <p className="text-xs text-zinc-400">
                                    Choisis 8 champions parmi les{' '}
                                    {eligiblePool.length} disponibles (
                                    {deckValidation.neutralCount}/
                                    {CLASH_MAX_NEUTRAL_JOKERS} jokers Neutres) •
                                    Coût moy. {deckValidation.averageCost} Élixir
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setDeckEditorOpen(false)}
                                className="rounded-lg border border-white/15 bg-white/5 p-2 text-zinc-300 hover:text-white cursor-pointer"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="border-b border-white/10 bg-black/35 px-5 py-3">
                            <div className="relative max-w-md">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                                <input
                                    type="text"
                                    value={editorSearch}
                                    onChange={(e) =>
                                        setEditorSearch(e.target.value)
                                    }
                                    placeholder="Rechercher un héros, un rôle ou un pouvoir (Bond, Éclair, Rayon…)"
                                    className="w-full rounded-xl border border-white/15 bg-black/60 py-2 pl-9 pr-3 text-xs text-white placeholder-zinc-500 focus:border-[#facc15] focus:outline-none"
                                />
                            </div>
                        </div>

                        <div className="flex-1 overflow-y-auto p-5">
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                                {filteredEditorPool.map((st) => {
                                    const selected = deckCards.some(
                                        (c) => c.id === st.cardId
                                    );
                                    const ownedInAlbum = ownedCardIds.has(
                                        st.cardId
                                    );
                                    const neutralFull =
                                        !selected &&
                                        st.alignment === 'neutral' &&
                                        deckValidation.neutralCount >=
                                            CLASH_MAX_NEUTRAL_JOKERS;
                                    const deckFull =
                                        !selected &&
                                        deckCards.length >= CLASH_DECK_SIZE;
                                    const disabled = neutralFull || deckFull;

                                    return (
                                        <button
                                            key={st.cardId}
                                            type="button"
                                            disabled={disabled}
                                            onClick={() =>
                                                toggleDeckCard(st.card)
                                            }
                                            className={`relative flex flex-col overflow-hidden rounded-2xl border-2 text-left transition cursor-pointer ${
                                                selected
                                                    ? 'border-[#facc15] bg-[#facc15]/12 shadow-[4px_4px_0_#000]'
                                                    : disabled
                                                      ? 'border-white/5 bg-black/40 opacity-40 cursor-not-allowed'
                                                      : 'border-white/10 bg-white/[0.03] hover:border-white/30'
                                            }`}
                                        >
                                            <div className="flex items-stretch gap-3 p-3">
                                                <div className="relative h-24 w-20 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-zinc-900">
                                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                                    <img
                                                        src={resolveMarvelCardImage(
                                                            st.card.id,
                                                            st.card.image_url
                                                        )}
                                                        alt={st.card.name}
                                                        className="h-full w-full object-cover object-top"
                                                        loading="lazy"
                                                    />
                                                    <span className="absolute left-1 top-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-black bg-fuchsia-600 font-comic-display text-xs font-black text-white">
                                                        {st.cost}
                                                    </span>
                                                    {selected && (
                                                        <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full border border-black bg-[#facc15] text-zinc-950">
                                                            <Check className="h-3 w-3 stroke-[3]" />
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="min-w-0 flex-1 space-y-1">
                                                    <div className="flex items-center justify-between gap-1.5">
                                                        <div className="truncate font-comic-display text-base font-black text-white">
                                                            {st.card.name}
                                                        </div>
                                                        {st.alignment ===
                                                            'neutral' && (
                                                            <span className="shrink-0 rounded bg-[#facc15] px-1.5 py-0.5 font-mono text-[8.5px] font-black uppercase text-zinc-950">
                                                                JOKER
                                                            </span>
                                                        )}
                                                    </div>

                                                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                                                        <span
                                                            className={`rounded border px-1.5 py-0.5 text-[8.5px] font-bold uppercase ${CLASH_ROLE_META[st.role].badgeClass}`}
                                                        >
                                                            {
                                                                CLASH_ROLE_META[
                                                                    st.role
                                                                ].shortLabel
                                                            }
                                                        </span>
                                                        <span className="text-zinc-300">
                                                            {st.maxHp} PV •{' '}
                                                            {st.damage} ATQ
                                                        </span>
                                                        {ownedInAlbum && (
                                                            <span className="text-emerald-400">
                                                                • Album
                                                            </span>
                                                        )}
                                                    </div>

                                                    <div className="flex items-center gap-1.5 pt-0.5">
                                                        <span
                                                            className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[8px] font-black uppercase text-zinc-950"
                                                            style={{
                                                                backgroundColor:
                                                                    st.power
                                                                        .vfxColor,
                                                            }}
                                                        >
                                                            {st.power.shortTag}
                                                        </span>
                                                        <span
                                                            className="truncate font-comic-display text-xs font-black uppercase"
                                                            style={{
                                                                color: st.power
                                                                    .vfxColor,
                                                            }}
                                                        >
                                                            {st.power.name}
                                                        </span>
                                                    </div>

                                                    <p className="text-[11px] leading-snug text-zinc-300">
                                                        {st.power.description}
                                                    </p>
                                                </div>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="flex items-center justify-between gap-3 border-t border-white/10 bg-black/50 px-5 py-3.5">
                            <span className="font-mono text-xs text-zinc-400">
                                {deckValidation.valid
                                    ? 'Deck prêt pour l’arène !'
                                    : deckValidation.errors[0]}
                            </span>
                            <button
                                type="button"
                                disabled={!deckValidation.valid}
                                onClick={() => {
                                    saveClashDeckIds(
                                        camp,
                                        deckCards.map((c) => c.id)
                                    );
                                    setDeckEditorOpen(false);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-black bg-[#ec1d24] hover:bg-red-500 disabled:opacity-45 px-5 py-2 font-comic-display text-sm font-black uppercase tracking-wider text-white shadow-[3px_3px_0_#000] transition cursor-pointer"
                            >
                                <Sparkles className="h-4 w-4" />
                                Valider le Deck
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
