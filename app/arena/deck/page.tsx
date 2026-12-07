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
    saveDemoArenaDecks,
} from '@/lib/arena-demo';
import { DEMO_SELF_ID, DEMO_SELF_USERNAME } from '@/lib/trade-helpers';
import { computeCardOvrScore, normalizeAlignment } from '@/services/locations';
import {
    buildAuto6CardSquad,
    canAddCardToSquad,
    countSquadStats,
    MAX_ELITE_85_CARDS,
    MAX_NEUTRAL_MERCENARIES,
    PLAYABLE_CAMP_RULES,
    REVEAL_POWER_METADATA,
    resolveRevealPower,
    SQUAD_SIZE,
    validate6CardSquad,
} from '@/services/conquest-engine';
import {
    detectSquadSynergyProgress,
    getCardSynergyIds,
    SYNERGY_DEFINITIONS,
} from '@/services/synergies';
import { RevealPowerMiniIcon } from '@/components/arena/ConquestLocationColumn';
import { Navbar } from '@/components/ui/Navbar';
import { CardDetailModal } from '@/components/cards/CardDetailModal';
import { CARD_RARITY_THEME } from '@/components/cards/MarvelCard';
import {
    ArenaDeck,
    MarvelCard,
    PlayableCamp,
    PlayerProfile,
    RevealPowerId,
    SynergyId,
} from '@/types/tcg';
import {
    AlertCircle,
    ArrowLeft,
    BookOpen,
    CheckCircle2,
    Eye,
    Plus,
    Save,
    Search,
    Shield,
    Sparkles,
    Swords,
    Trash2,
    Users,
    Wand2,
    X,
} from 'lucide-react';

type OvrTierFilter = 'all' | 't1_65' | 'mid_66_84' | 'elite_85';
type AlignViewFilter = 'compatible' | 'camp_only' | 'mercenaries';

export default function SquadBuilderPage() {
    const router = useRouter();
    const supabaseReady = isSupabaseConfigured();

    const [loading, setLoading] = useState<boolean>(supabaseReady);
    const [saving, setSaving] = useState<boolean>(false);
    const [viewerProfile, setViewerProfile] = useState<PlayerProfile | null>(
        null
    );
    const [catalogCards, setCatalogCards] =
        useState<MarvelCard[]>(MARVEL_CATALOG);

    const [ownedCollection, setOwnedCollection] = useState<
        Array<{ card: MarvelCard; quantity: number }>
    >(() =>
        supabaseReady
            ? []
            : DEMO_CONQUEST_OWNED_INVENTORY.map((item) => {
                  const card = MARVEL_CARD_BY_ID.get(item.cardId);
                  return card ? { card, quantity: item.quantity } : null;
              }).filter(
                  (x): x is { card: MarvelCard; quantity: number } =>
                      Boolean(x)
              )
    );

    const [savedDecks, setSavedDecks] = useState<ArenaDeck[]>(() =>
        supabaseReady ? [] : loadDemoArenaDecks()
    );

    const [editingDeckId, setEditingDeckId] = useState<string | null>(() => {
        if (supabaseReady) return null;
        return loadDemoArenaDecks()[0]?.id ?? null;
    });
    const [squadName, setSquadName] = useState<string>(() => {
        if (supabaseReady) return 'Escouade Avengers';
        return loadDemoArenaDecks()[0]?.name ?? 'Escouade Avengers';
    });
    const [camp, setCamp] = useState<PlayableCamp>(() => {
        if (supabaseReady) return 'good';
        return loadDemoArenaDecks()[0]?.camp ?? 'good';
    });
    const [squadCardIds, setSquadCardIds] = useState<number[]>(() => {
        if (supabaseReady) return [];
        return loadDemoArenaDecks()[0]?.cardIds ?? [];
    });

    // Filtres de recherche dans la collection
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [ovrFilter, setOvrFilter] = useState<OvrTierFilter>('all');
    const [powerFilter, setPowerFilter] = useState<'all' | RevealPowerId>('all');
    const [synergyFilter, setSynergyFilter] = useState<'all' | SynergyId>('all');
    const [alignFilter, setAlignFilter] =
        useState<AlignViewFilter>('compatible');

    const [feedback, setFeedback] = useState<{
        type: 'success' | 'error';
        text: string;
    } | null>(null);
    const [showRulesModal, setShowRulesModal] = useState<boolean>(false);
    const [zoomedCard, setZoomedCard] = useState<MarvelCard | null>(null);

    useEffect(() => {
        if (!supabaseReady) return;
        let cancelled = false;

        fetch('/api/arena/decks', { cache: 'no-store' })
            .then((res) => {
                if (res.status === 401) {
                    router.push('/login');
                    return null;
                }
                return res.json();
            })
            .then((data) => {
                if (!data || cancelled) return;

                if (data.authenticated === false) {
                    router.push('/login');
                    return;
                }

                if (data.viewerProfile) {
                    setViewerProfile(data.viewerProfile as PlayerProfile);
                }
                if (
                    Array.isArray(data.catalogCards) &&
                    data.catalogCards.length > 0
                ) {
                    setCatalogCards(data.catalogCards);
                }
                if (Array.isArray(data.ownedCollection)) {
                    setOwnedCollection(data.ownedCollection);
                }

                const decks: ArenaDeck[] = Array.isArray(data.decks)
                    ? data.decks
                    : [];
                setSavedDecks(decks);

                if (decks[0]) {
                    setEditingDeckId(decks[0].id);
                    setSquadName(decks[0].name);
                    setCamp(decks[0].camp);
                    setSquadCardIds(decks[0].cardIds);
                }
                setLoading(false);
            })
            .catch(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [supabaseReady, router]);

    const cardMap = useMemo(() => {
        const m = new Map<number, MarvelCard>();
        for (const c of catalogCards) m.set(c.id, c);
        for (const { card } of ownedCollection) m.set(card.id, card);
        return m;
    }, [catalogCards, ownedCollection]);

    const ownedCardIds = useMemo(
        () => new Set(ownedCollection.map((x) => x.card.id)),
        [ownedCollection]
    );

    const squadCards = useMemo(
        () =>
            squadCardIds
                .map((id) => cardMap.get(id) || MARVEL_CARD_BY_ID.get(id))
                .filter((c): c is MarvelCard => Boolean(c)),
        [squadCardIds, cardMap]
    );

    const squadStats = useMemo(
        () => countSquadStats(squadCards),
        [squadCards]
    );

    const validation = useMemo(
        () => validate6CardSquad(squadCards, camp, ownedCardIds),
        [squadCards, camp, ownedCardIds]
    );

    const synergyProgress = useMemo(
        () => detectSquadSynergyProgress(squadCards),
        [squadCards]
    );

    function handleSwitchCamp(nextCamp: PlayableCamp) {
        setFeedback(null);
        setCamp(nextCamp);
        // Conserver uniquement les cartes compatibles avec le nouveau camp (cartes du camp + mercenaires Neutral <= 2)
        let keptNeutrals = 0;
        const nextIds = squadCards
            .filter((c) => {
                const a = normalizeAlignment(c.alignment);
                if (a === nextCamp) return true;
                if (a === 'neutral' && keptNeutrals < MAX_NEUTRAL_MERCENARIES) {
                    keptNeutrals += 1;
                    return true;
                }
                return false;
            })
            .map((c) => c.id);
        setSquadCardIds(nextIds);
    }

    function handleLoadSavedSquad(deck: ArenaDeck) {
        setFeedback(null);
        setEditingDeckId(deck.id);
        setSquadName(deck.name);
        setCamp(deck.camp);
        setSquadCardIds(deck.cardIds);
    }

    function handleNewSquad() {
        setFeedback(null);
        setEditingDeckId(null);
        setSquadName(
            camp === 'good' ? 'Nouvelle Escouade Héros' : 'Nouvelle Cabal Vilains'
        );
        setSquadCardIds([]);
    }

    function handleToggleCard(card: MarvelCard) {
        setFeedback(null);
        if (squadCardIds.includes(card.id)) {
            setSquadCardIds((prev) => prev.filter((id) => id !== card.id));
            return;
        }

        const check = canAddCardToSquad(squadCards, card, camp);
        if (!check.allowed) {
            setFeedback({
                type: 'error',
                text: check.reason || 'Impossible d’ajouter cette carte.',
            });
            return;
        }
        setSquadCardIds((prev) => [...prev, card.id]);
    }

    function handleAutoComplete() {
        setFeedback(null);
        const built = buildAuto6CardSquad(
            ownedCollection.map((x) => x.card),
            camp,
            true
        );
        if (!built) {
            setFeedback({
                type: 'error',
                text: `Tu n’as pas encore assez de cartes débloquées pour former une escouade de ${SQUAD_SIZE} cartes en ${PLAYABLE_CAMP_RULES[camp].label}.`,
            });
            return;
        }
        setSquadCardIds(built.map((c) => c.id));
        setFeedback({
            type: 'success',
            text: `Escouade tactique de 6 cartes générée (moy. ${
                countSquadStats(built).averageOvr
            } OVR) !`,
        });
    }

    async function handleSaveSquad(andPlay: boolean = false) {
        setFeedback(null);
        if (!validation.valid) {
            setFeedback({
                type: 'error',
                text: validation.errors[0] || 'Escouade incomplète.',
            });
            return;
        }

        setSaving(true);
        try {
            if (!supabaseReady) {
                const saved: ArenaDeck = {
                    id: editingDeckId || `demo-squad-${Date.now()}`,
                    userId: DEMO_SELF_ID,
                    username: DEMO_SELF_USERNAME,
                    name: squadName.trim() || 'Escouade Tactique',
                    camp,
                    cardIds: squadCardIds,
                    averageOvr: squadStats.averageOvr,
                    updatedAt: new Date().toISOString(),
                };
                const updatedList = editingDeckId
                    ? savedDecks.map((d) => (d.id === editingDeckId ? saved : d))
                    : [saved, ...savedDecks];
                setSavedDecks(updatedList);
                setEditingDeckId(saved.id);
                saveDemoArenaDecks(updatedList);
                setFeedback({
                    type: 'success',
                    text: 'Escouade sauvegardée !',
                });
                if (andPlay) {
                    router.push(
                        `/arena/battle?deckId=${encodeURIComponent(saved.id)}&difficulty=veteran`
                    );
                }
                return;
            }

            const res = await fetch('/api/arena/decks', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: editingDeckId,
                    name: squadName.trim() || 'Escouade Tactique',
                    camp,
                    cardIds: squadCardIds,
                }),
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || 'Erreur lors de la sauvegarde.');
            }

            const saved = data.deck as ArenaDeck;
            setSavedDecks((prev) => {
                const exists = prev.some((d) => d.id === saved.id);
                return exists
                    ? prev.map((d) => (d.id === saved.id ? saved : d))
                    : [saved, ...prev];
            });
            setEditingDeckId(saved.id);
            setFeedback({
                type: 'success',
                text: 'Escouade de 6 cartes enregistrée avec succès !',
            });

            if (andPlay) {
                router.push(
                    `/arena/battle?deckId=${encodeURIComponent(saved.id)}&difficulty=veteran`
                );
            }
        } catch (err) {
            setFeedback({
                type: 'error',
                text:
                    err instanceof Error
                        ? err.message
                        : 'Impossible de sauvegarder l’escouade.',
            });
        } finally {
            setSaving(false);
        }
    }

    async function handleDeleteSquad(deckId: string) {
        if (!supabaseReady) {
            const nextList = savedDecks.filter((d) => d.id !== deckId);
            setSavedDecks(nextList);
            saveDemoArenaDecks(nextList);
            if (editingDeckId === deckId) handleNewSquad();
            return;
        }

        const res = await fetch(
            `/api/arena/decks?id=${encodeURIComponent(deckId)}`,
            { method: 'DELETE' }
        );
        if (res.ok) {
            const nextList = savedDecks.filter((d) => d.id !== deckId);
            setSavedDecks(nextList);
            if (editingDeckId === deckId) handleNewSquad();
        }
    }

    const filteredCollection = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();

        return ownedCollection
            .map(({ card, quantity }) => ({
                card,
                quantity,
                ovr: computeCardOvrScore(card),
                revealPower: resolveRevealPower(card),
                alignment: normalizeAlignment(card.alignment),
            }))
            .filter(({ card, ovr, revealPower, alignment }) => {
                if (alignFilter === 'compatible') {
                    if (alignment !== camp && alignment !== 'neutral') {
                        return false;
                    }
                } else if (alignFilter === 'camp_only') {
                    if (alignment !== camp) return false;
                } else if (alignFilter === 'mercenaries') {
                    if (alignment !== 'neutral') return false;
                }

                if (ovrFilter === 't1_65' && ovr > 65) return false;
                if (ovrFilter === 'mid_66_84' && (ovr <= 65 || ovr >= 85)) {
                    return false;
                }
                if (ovrFilter === 'elite_85' && ovr < 85) return false;

                if (powerFilter !== 'all' && revealPower !== powerFilter) {
                    return false;
                }

                if (synergyFilter !== 'all') {
                    const syns = getCardSynergyIds(card);
                    if (!syns.includes(synergyFilter)) return false;
                }

                if (q) {
                    const hay = `${card.name} ${card.full_name || ''}`.toLowerCase();
                    if (!hay.includes(q)) return false;
                }

                return true;
            })
            .sort((a, b) => b.ovr - a.ovr || a.card.name.localeCompare(b.card.name));
    }, [
        ownedCollection,
        camp,
        alignFilter,
        ovrFilter,
        powerFilter,
        synergyFilter,
        searchQuery,
    ]);

    const mainCampCount = camp === 'good' ? squadStats.good : squadStats.bad;

    return (
        <div className="min-h-screen bg-[#040906] text-white">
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

            <main className="mx-auto max-w-7xl px-4 sm:px-6 py-6 space-y-6">
                {/* En-tête du Deckbuilder d'Escouade 6 Cartes */}
                <section className="rounded-3xl border-2 border-black surface-vault p-5 sm:p-6 shadow-[6px_6px_0_#000000] space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <Link
                                href="/arena"
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white transition"
                            >
                                <ArrowLeft className="h-3.5 w-3.5" />
                                <span>Retour au Hub de l’Arène</span>
                            </Link>
                            <h1 className="mt-1 font-comic-display text-2xl sm:text-3xl font-black uppercase tracking-wide text-white">
                                Composition d’Escouade (6 Cartes • 3 Lieux)
                            </h1>
                            <p className="mt-0.5 text-xs sm:text-sm text-zinc-400">
                                Choisis ton camp (Héros ou Vilains), recrute jusqu’à 2
                                mercenaires Anti-Héros (Neutral) et respecte l’équilibrage :{' '}
                                <strong className="text-[#a3e635]">
                                    max {MAX_ELITE_85_CARDS} cartes de 85+ OVR
                                </strong>
                                .
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setShowRulesModal((v) => !v)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/15 hover:bg-emerald-500/25 px-3.5 py-2 text-xs font-bold text-emerald-200 transition cursor-pointer"
                            >
                                <BookOpen className="h-4 w-4" />
                                <span>Pouvoirs & Ententes</span>
                            </button>

                            <button
                                type="button"
                                onClick={handleAutoComplete}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 px-3.5 py-2 text-xs font-bold text-amber-200 transition cursor-pointer"
                            >
                                <Wand2 className="h-4 w-4" />
                                <span>Auto-Compléter (6)</span>
                            </button>

                            <button
                                type="button"
                                disabled={!validation.valid || saving}
                                onClick={() => void handleSaveSquad(true)}
                                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-black bg-gradient-to-r from-[#15803d] to-[#22c55e] disabled:opacity-40 px-4 py-2 font-comic-display text-sm font-black uppercase tracking-wider text-white shadow-[3px_3px_0_#000000] cursor-pointer hover:brightness-110"
                            >
                                <Swords className="h-4 w-4" />
                                <span>Sauvegarder & Jouer</span>
                            </button>
                        </div>
                    </div>

                    {/* Onglets des escouades sauvegardées */}
                    <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                        <span className="font-mono text-[11px] uppercase text-zinc-400">
                            Escouades :
                        </span>
                        {savedDecks.map((d) => {
                            const active = editingDeckId === d.id;
                            return (
                                <div
                                    key={d.id}
                                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition ${
                                        active
                                            ? 'border-[#22c55e] bg-[#16a34a]/25 text-white'
                                            : 'border-white/15 bg-zinc-900 text-zinc-300 hover:border-white/30'
                                    }`}
                                >
                                    <button
                                        type="button"
                                        onClick={() => handleLoadSavedSquad(d)}
                                        className="cursor-pointer"
                                    >
                                        {d.name}{' '}
                                        <span className="font-mono text-[10px] text-sky-300">
                                            ({d.averageOvr} OVR moy.)
                                        </span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            void handleDeleteSquad(d.id)
                                        }
                                        title="Supprimer cette escouade"
                                        className="text-zinc-400 hover:text-red-400 cursor-pointer"
                                    >
                                        <Trash2 className="h-3 w-3" />
                                    </button>
                                </div>
                            );
                        })}

                        <button
                            type="button"
                            onClick={handleNewSquad}
                            className="inline-flex items-center gap-1 rounded-full border border-dashed border-white/25 hover:border-white/45 px-3 py-1 text-xs font-semibold text-zinc-300 cursor-pointer"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Nouvelle Escouade</span>
                        </button>
                    </div>

                    {feedback && (
                        <div
                            className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                                feedback.type === 'success'
                                    ? 'border-emerald-400/50 bg-emerald-950/60 text-emerald-200'
                                    : 'border-red-400/50 bg-red-950/60 text-red-200'
                            }`}
                        >
                            {feedback.type === 'success' ? (
                                <CheckCircle2 className="h-4 w-4 shrink-0" />
                            ) : (
                                <AlertCircle className="h-4 w-4 shrink-0" />
                            )}
                            <span>{feedback.text}</span>
                        </div>
                    )}
                </section>

                {/* Aide-mémoire repliable des Pouvoirs de Révélation & Ententes */}
                {showRulesModal && (
                    <section className="rounded-3xl border border-purple-400/40 bg-zinc-950/95 p-5 space-y-4">
                        <div className="flex items-center justify-between">
                            <h2 className="font-comic-display text-lg font-black uppercase text-white">
                                Référentiel : 5 Pouvoirs de Révélation & 7 Ententes (+20 %)
                            </h2>
                            <button
                                type="button"
                                onClick={() => setShowRulesModal(false)}
                                className="rounded-lg border border-white/15 p-1 text-zinc-400 hover:text-white cursor-pointer"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
                            {(
                                Object.keys(
                                    REVEAL_POWER_METADATA
                                ) as RevealPowerId[]
                            ).map((pid) => {
                                const meta = REVEAL_POWER_METADATA[pid];
                                return (
                                    <div
                                        key={pid}
                                        className="rounded-xl border border-white/10 bg-zinc-900/80 p-3"
                                    >
                                        <span
                                            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${meta.badgeClass}`}
                                        >
                                            <RevealPowerMiniIcon power={pid} />
                                            {meta.label}
                                        </span>
                                        <p className="mt-1 font-mono text-[10px] text-zinc-400">
                                            {meta.dominantStatLabel}
                                        </p>
                                        <p className="mt-1 text-xs text-zinc-200 leading-snug">
                                            {meta.fullDesc}
                                        </p>
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* ===================================================== */}
                    {/* COLONNE GAUCHE : CHOIX DU CAMP (2 CAMPS) & COLLECTION */}
                    {/* ===================================================== */}
                    <div className="lg:col-span-8 space-y-5">
                        {/* 1. Sélection parmi les 2 seuls camps jouables : Héros (good) ou Vilains (bad) */}
                        <section className="rounded-2xl border border-white/12 bg-zinc-950/90 p-4 sm:p-5 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h2 className="font-comic-display text-base sm:text-lg font-black uppercase text-white">
                                    1. Choisis ton Camp (Héros ou Vilains)
                                </h2>
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/10 px-3 py-0.5 font-mono text-[11px] text-amber-200">
                                    <Users className="h-3.5 w-3.5" />
                                    Anti-Héros (Neutral) = Mercenaires recrutables (0 à 2 max)
                                </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {(['good', 'bad'] as PlayableCamp[]).map((cKey) => {
                                    const meta = PLAYABLE_CAMP_RULES[cKey];
                                    const active = camp === cKey;
                                    return (
                                        <button
                                            key={cKey}
                                            type="button"
                                            onClick={() =>
                                                handleSwitchCamp(cKey)
                                            }
                                            className={`rounded-2xl border-2 p-4 text-left transition cursor-pointer ${
                                                active
                                                    ? `${meta.borderGlow} bg-zinc-900`
                                                    : 'border-white/10 bg-black/40 hover:border-white/25'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between">
                                                <span className="font-comic-display text-lg font-black uppercase text-white">
                                                    {meta.label}
                                                </span>
                                                <span
                                                    className={`rounded border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${meta.accentBadge}`}
                                                >
                                                    {cKey === 'good'
                                                        ? 'HÉROS'
                                                        : 'VILAINS'}
                                                </span>
                                            </div>
                                            <p className="mt-1 text-xs text-zinc-300 leading-snug">
                                                {meta.ruleSummary}
                                            </p>
                                        </button>
                                    );
                                })}
                            </div>
                        </section>

                        {/* 2. Grille de ta Collection */}
                        <section className="rounded-2xl border border-white/12 bg-zinc-950/90 p-4 sm:p-5 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h2 className="font-comic-display text-base sm:text-lg font-black uppercase text-white">
                                    2. Cartes Disponibles ({filteredCollection.length})
                                </h2>

                                <div className="flex flex-wrap items-center gap-2">
                                    <div className="relative">
                                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                                        <input
                                            type="text"
                                            value={searchQuery}
                                            onChange={(e) =>
                                                setSearchQuery(e.target.value)
                                            }
                                            placeholder="Rechercher…"
                                            className="w-36 sm:w-44 rounded-xl border border-white/10 bg-black/60 py-1.5 pl-8 pr-3 text-xs text-white placeholder-zinc-500 focus:border-[#22c55e] focus:outline-none"
                                        />
                                    </div>

                                    <select
                                        aria-label="Filtre d'alignement"
                                        value={alignFilter}
                                        onChange={(e) =>
                                            setAlignFilter(
                                                e.target.value as AlignViewFilter
                                            )
                                        }
                                        className="rounded-xl border border-white/10 bg-black/60 px-2.5 py-1.5 text-xs font-bold text-zinc-200 focus:outline-none"
                                    >
                                        <option value="compatible">
                                            Compatibles ({camp === 'good' ? 'Good + Neutral' : 'Bad + Neutral'})
                                        </option>
                                        <option value="camp_only">
                                            {camp === 'good'
                                                ? 'Héros (Good) seuls'
                                                : 'Vilains (Bad) seuls'}
                                        </option>
                                        <option value="mercenaries">
                                            Mercenaires Neutral seuls
                                        </option>
                                    </select>

                                    <select
                                        aria-label="Tranche d'OVR"
                                        value={ovrFilter}
                                        onChange={(e) =>
                                            setOvrFilter(
                                                e.target.value as OvrTierFilter
                                            )
                                        }
                                        className="rounded-xl border border-white/10 bg-black/60 px-2.5 py-1.5 text-xs font-bold text-amber-200 focus:outline-none"
                                    >
                                        <option value="all">Tous OVR</option>
                                        <option value="t1_65">
                                            ≤ 65 OVR (Jouable Tour 1)
                                        </option>
                                        <option value="mid_66_84">
                                            66–84 OVR (Milieu)
                                        </option>
                                        <option value="elite_85">
                                            85+ OVR (Élite max 2)
                                        </option>
                                    </select>

                                    <select
                                        aria-label="Pouvoir de Révélation"
                                        value={powerFilter}
                                        onChange={(e) =>
                                            setPowerFilter(
                                                e.target.value as
                                                    | 'all'
                                                    | RevealPowerId
                                            )
                                        }
                                        className="rounded-xl border border-white/10 bg-black/60 px-2.5 py-1.5 text-xs font-bold text-cyan-200 focus:outline-none"
                                    >
                                        <option value="all">Tous pouvoirs</option>
                                        <option value="cogneur">Cogneur</option>
                                        <option value="tacticien">Tacticien</option>
                                        <option value="vitesse">Vitesse</option>
                                        <option value="cosmique">Cosmique</option>
                                        <option value="colosse">Colosse</option>
                                    </select>

                                    <select
                                        aria-label="Entente Marvel"
                                        value={synergyFilter}
                                        onChange={(e) =>
                                            setSynergyFilter(
                                                e.target.value as 'all' | SynergyId
                                            )
                                        }
                                        className="rounded-xl border border-white/10 bg-black/60 px-2.5 py-1.5 text-xs font-bold text-purple-200 focus:outline-none"
                                    >
                                        <option value="all">Toutes équipes</option>
                                        {SYNERGY_DEFINITIONS.map((syn) => (
                                            <option key={syn.id} value={syn.id}>
                                                {syn.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {loading ? (
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                    {Array.from({ length: 8 }).map((_, i) => (
                                        <div
                                            key={i}
                                            className="aspect-[3/4] animate-pulse rounded-2xl bg-white/[0.04]"
                                        />
                                    ))}
                                </div>
                            ) : filteredCollection.length === 0 ? (
                                <div className="rounded-xl border border-white/10 bg-black/40 py-12 text-center text-xs text-zinc-400">
                                    Aucune carte débloquée ne correspond à ces filtres.
                                </div>
                            ) : (
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                                    {filteredCollection.map(
                                        ({ card, ovr, revealPower, alignment }) => {
                                            const inSquad =
                                                squadCardIds.includes(card.id);
                                            const check = canAddCardToSquad(
                                                squadCards,
                                                card,
                                                camp
                                            );
                                            const pwMeta =
                                                REVEAL_POWER_METADATA[
                                                    revealPower
                                                ];
                                            const img = resolveMarvelCardImage(
                                                card.id,
                                                card.image_url
                                            );
                                            const rarityTheme =
                                                CARD_RARITY_THEME[card.rarity];
                                            const isElite85 = ovr >= 85;

                                            return (
                                                <div
                                                    key={card.id}
                                                    onClick={() =>
                                                        handleToggleCard(card)
                                                    }
                                                    className={`group relative flex flex-col overflow-hidden rounded-2xl border-2 bg-zinc-950 transition cursor-pointer ${
                                                        inSquad
                                                            ? 'border-emerald-400 ring-2 ring-emerald-400/50 shadow-[0_0_24px_rgba(16,185,129,0.3)]'
                                                            : check.allowed
                                                            ? 'border-white/15 hover:border-amber-400/60'
                                                            : 'border-white/10 opacity-75'
                                                    }`}
                                                >
                                                    <div className="relative aspect-[3/3.5] w-full overflow-hidden">
                                                        <Image
                                                            src={img}
                                                            alt={card.name}
                                                            fill
                                                            sizes="180px"
                                                            unoptimized
                                                            className="object-cover object-top"
                                                        />
                                                        <div className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-black via-black/80 to-transparent" />

                                                        {/* Badge OVR */}
                                                        <div
                                                            className={`absolute left-1.5 top-1.5 flex h-7 min-w-[30px] items-center justify-center rounded-full border-2 px-1.5 font-comic-display text-xs font-black shadow ${
                                                                isElite85
                                                                    ? 'border-amber-200 bg-gradient-to-b from-[#ec1d24] to-amber-600 text-white'
                                                                    : 'border-white bg-zinc-900/95 text-white'
                                                            }`}
                                                        >
                                                            {ovr}
                                                        </div>

                                                        <div className="absolute right-1.5 top-1.5 flex items-center gap-1">
                                                            {alignment ===
                                                                'neutral' && (
                                                                <span className="rounded border border-amber-300/60 bg-amber-950/90 px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase text-amber-200">
                                                                    MERC
                                                                </span>
                                                            )}
                                                            <button
                                                                type="button"
                                                                onClick={(
                                                                    e
                                                                ) => {
                                                                    e.stopPropagation();
                                                                    setZoomedCard(
                                                                        card
                                                                    );
                                                                }}
                                                                className="flex h-6 w-6 items-center justify-center rounded-full bg-black/80 text-zinc-300 hover:text-white cursor-pointer"
                                                            >
                                                                <Eye className="h-3 w-3" />
                                                            </button>
                                                        </div>

                                                        <div className="absolute inset-x-1.5 bottom-1.5 text-center space-y-1">
                                                            <p className="truncate font-comic-display text-xs font-black uppercase text-white">
                                                                {card.name}
                                                            </p>
                                                            <span
                                                                title={
                                                                    pwMeta.fullDesc
                                                                }
                                                                className={`inline-flex items-center gap-1 rounded border px-1.5 py-[1px] font-mono text-[8px] font-bold uppercase ${pwMeta.badgeClass}`}
                                                            >
                                                                <RevealPowerMiniIcon
                                                                    power={
                                                                        revealPower
                                                                    }
                                                                    className="h-2.5 w-2.5"
                                                                />
                                                                {pwMeta.label}
                                                            </span>
                                                            <div className="flex items-center justify-between pt-0.5 px-1">
                                                                <span
                                                                    className={`rounded border px-1 font-mono text-[7px] font-bold uppercase ${rarityTheme.badgeClass}`}
                                                                >
                                                                    {rarityTheme.label.slice(
                                                                        0,
                                                                        4
                                                                    )}
                                                                </span>
                                                                <span className="font-mono text-[8px] font-bold uppercase text-zinc-300">
                                                                    {inSquad
                                                                        ? '✓ RETENU'
                                                                        : '+ AJOUTER'}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        }
                                    )}
                                </div>
                            )}
                        </section>
                    </div>

                    {/* ===================================================== */}
                    {/* COLONNE DROITE : ESCOUADE 6 CARTES, COURBE & ENTENTES */}
                    {/* ===================================================== */}
                    <aside className="lg:col-span-4 lg:sticky lg:top-20 rounded-3xl border border-white/15 bg-zinc-950/95 p-5 shadow-2xl space-y-4">
                        <div className="flex items-center justify-between">
                            <h2 className="font-comic-display text-xl font-black uppercase text-white">
                                Ton Escouade ({squadCards.length}/{SQUAD_SIZE})
                            </h2>
                            <span className="rounded-full border border-sky-400/45 bg-sky-950/80 px-2.5 py-0.5 font-mono text-xs font-bold text-sky-200">
                                Moy. {squadStats.averageOvr} OVR
                            </span>
                        </div>

                        <input
                            type="text"
                            value={squadName}
                            onChange={(e) => setSquadName(e.target.value)}
                            maxLength={40}
                            placeholder="Nom de l’escouade…"
                            className="w-full rounded-xl border border-white/15 bg-black/60 px-3 py-2 text-sm font-bold text-white focus:border-[#22c55e] focus:outline-none"
                        />

                        {/* Jauges de conformité : Camp + Mercenaires Neutral + Règle max 2 cartes 85+ OVR */}
                        <div className="grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-zinc-900/80 p-3 text-center font-mono text-[10px]">
                            <div>
                                <span className="block text-zinc-400">
                                    {camp === 'good' ? 'Good (≥4)' : 'Bad (≥4)'}
                                </span>
                                <strong
                                    className={`text-sm ${
                                        mainCampCount >= 4
                                            ? 'text-emerald-300'
                                            : 'text-amber-300'
                                    }`}
                                >
                                    {mainCampCount}/6
                                </strong>
                            </div>
                            <div>
                                <span className="block text-zinc-400">
                                    Neutral (≤2)
                                </span>
                                <strong className="text-sm text-sky-300">
                                    {squadStats.neutral}/{MAX_NEUTRAL_MERCENARIES}
                                </strong>
                            </div>
                            <div>
                                <span className="block text-zinc-400">
                                    85+ OVR (≤2)
                                </span>
                                <strong
                                    className={`text-sm ${
                                        squadStats.elite85Count <=
                                        MAX_ELITE_85_CARDS
                                            ? 'text-amber-300'
                                            : 'text-red-400'
                                    }`}
                                >
                                    {squadStats.elite85Count}/{MAX_ELITE_85_CARDS}
                                </strong>
                            </div>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-black/50 px-3 py-2 font-mono text-[10px] text-zinc-300 flex items-center justify-between">
                            <span>Cartes jouables dès le Tour 1 (≤ 65 OVR) :</span>
                            <strong
                                className={
                                    squadStats.playableTurn1Count >= 1
                                        ? 'text-emerald-300'
                                        : 'text-amber-300'
                                }
                            >
                                {squadStats.playableTurn1Count} carte(s)
                            </strong>
                        </div>

                        {/* Ententes Marvel détectées en temps réel */}
                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <span className="font-mono text-[11px] font-bold uppercase text-purple-200 flex items-center gap-1">
                                    <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                                    Ententes Marvel de l’Escouade
                                </span>
                                <span className="font-mono text-[9px] text-zinc-400">
                                    2+ sur un Lieu = +20 %
                                </span>
                            </div>

                            {synergyProgress.length === 0 ? (
                                <p className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-[11px] text-zinc-500">
                                    Ajoute des membres d’une même équipe (Avengers, 4
                                    Fantastiques, Sinister Six, X-Men, Gardiens,
                                    Symbiotes, Thunderbolts) pour débloquer +20 % sur
                                    un lieu !
                                </p>
                            ) : (
                                <div className="space-y-1.5">
                                    {synergyProgress.map((item) => (
                                        <div
                                            key={item.definition.id}
                                            className={`rounded-xl border px-3 py-1.5 text-xs ${
                                                item.isActive
                                                    ? item.definition.accentColor
                                                    : 'border-white/10 bg-zinc-900/60 text-zinc-400'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between font-bold">
                                                <span>
                                                    {item.definition.name} (
                                                    {item.countInSquad})
                                                </span>
                                                <span className="font-mono text-[10px]">
                                                    {item.isActive
                                                        ? 'PRÊT (+20 % / Lieu)'
                                                        : '1/2'}
                                                </span>
                                            </div>
                                            <p className="text-[10px] opacity-80 truncate">
                                                {item.matchedNames.join(', ')}
                                            </p>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Liste des 6 cartes sélectionnées */}
                        <div className="space-y-2">
                            {squadCards.map((c) => {
                                const ovr = computeCardOvrScore(c);
                                const pw = resolveRevealPower(c);
                                const pwMeta = REVEAL_POWER_METADATA[pw];
                                const align = normalizeAlignment(c.alignment);
                                return (
                                    <div
                                        key={c.id}
                                        className="flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-zinc-900/90 px-2.5 py-2"
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-white/20">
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
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="truncate font-comic-display text-sm font-black uppercase text-white">
                                                        {c.name}
                                                    </span>
                                                    {align === 'neutral' && (
                                                        <span className="rounded bg-amber-500/20 px-1 font-mono text-[8px] font-bold text-amber-200">
                                                            MERC
                                                        </span>
                                                    )}
                                                </div>
                                                <span className="font-mono text-[10px] text-zinc-400">
                                                    {ovr} OVR
                                                    {ovr >= 85 ? ' ★' : ''} •{' '}
                                                    {pwMeta.label}
                                                </span>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => handleToggleCard(c)}
                                            title="Retirer de l'escouade"
                                            className="rounded-lg border border-white/10 bg-black/50 p-1.5 text-zinc-400 hover:text-red-400 cursor-pointer"
                                        >
                                            <X className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                );
                            })}

                            {Array.from({
                                length: Math.max(
                                    0,
                                    SQUAD_SIZE - squadCards.length
                                ),
                            }).map((_, idx) => (
                                <div
                                    key={`empty-slot-${idx}`}
                                    className="flex h-12 items-center justify-center rounded-xl border border-dashed border-white/15 bg-black/35 font-mono text-[11px] text-zinc-500"
                                >
                                    Emplacement libre #{squadCards.length + idx + 1}
                                </div>
                            ))}
                        </div>

                        {!validation.valid && squadCards.length > 0 && (
                            <div className="rounded-xl border border-amber-400/40 bg-amber-950/40 p-2.5 text-[11px] text-amber-200">
                                <Shield className="inline h-3.5 w-3.5 mr-1" />
                                {validation.errors[0]}
                            </div>
                        )}

                        <button
                            id="save-squad-btn"
                            type="button"
                            disabled={!validation.valid || saving}
                            onClick={() => void handleSaveSquad(false)}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-40 py-2.5 font-comic-display text-sm font-black uppercase tracking-wider text-slate-950 shadow-lg cursor-pointer"
                        >
                            <Save className="h-4 w-4" />
                            <span>
                                {saving
                                    ? 'Sauvegarde…'
                                    : `Sauvegarder l’Escouade (${squadCards.length}/${SQUAD_SIZE})`}
                            </span>
                        </button>
                    </aside>
                </div>
            </main>

            <CardDetailModal
                card={zoomedCard}
                quantity={1}
                onClose={() => setZoomedCard(null)}
            />
        </div>
    );
}
