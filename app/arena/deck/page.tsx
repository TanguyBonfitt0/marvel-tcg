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
    DEMO_ARENA_OWNED_CARD_IDS,
    loadDemoArenaDecks,
    saveDemoArenaDecks,
} from '@/lib/arena-demo';
import { DEMO_SELF_ID, DEMO_SELF_USERNAME } from '@/lib/trade-helpers';
import {
    buildSmartValidDeck,
    CAMP_METADATA,
    canAddCardToDraftDeck,
    computeBaseCardOvr,
    computeDeckTotalOvr,
    computeFighterMaxHp,
    countDeckAlignments,
    MAX_DECK_CARDS,
    MAX_DECK_TOTAL_OVR,
    normalizeAlignment,
    STARTER_CARDS_COUNT,
    validateArenaDeck,
} from '@/services/battle-engine';
import {
    computeCardEffectiveStats,
    detectDeckSynergies,
    detectDraftSynergyProgress,
    formatSynergyBonuses,
    getCardSynergyIds,
    SYNERGY_DEFINITIONS,
} from '@/services/synergies';
import { Navbar } from '@/components/ui/Navbar';
import { CARD_RARITY_THEME } from '@/components/cards/MarvelCard';
import { CardDetailModal } from '@/components/cards/CardDetailModal';
import {
    AlignmentCamp,
    ArenaDeck,
    CardRarity,
    MarvelCard,
    PlayerProfile,
    SynergyId,
} from '@/types/tcg';
import {
    AlertCircle,
    ArrowLeft,
    BookOpen,
    CheckCircle2,
    Eye,
    Heart,
    Plus,
    Save,
    Search,
    Shield,
    Sparkles,
    Star,
    Swords,
    Trash2,
    Wand2,
    X,
    Zap,
} from 'lucide-react';

type CollectionSort = 'ovr_desc' | 'ovr_asc' | 'speed' | 'hp';

const ALIGNMENT_BADGE: Record<
    AlignmentCamp,
    { label: string; className: string }
> = {
    good: {
        label: 'GOOD',
        className: 'border-sky-400/50 bg-sky-500/20 text-sky-200',
    },
    bad: {
        label: 'BAD',
        className: 'border-red-400/50 bg-red-500/20 text-red-200',
    },
    neutral: {
        label: 'NEUTRAL',
        className: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
    },
};

export default function ArenaDeckbuilderPage() {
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
    const [ownedCards, setOwnedCards] = useState<MarvelCard[]>(
        () => initialDemoOwned
    );
    const [savedDecks, setSavedDecks] = useState<ArenaDeck[]>(
        () => initialDemoDecks
    );
    const [loading, setLoading] = useState<boolean>(supabaseReady);

    // État du deck en cours d'édition
    const [editingDeckId, setEditingDeckId] = useState<string | null>(
        () => initialDemoDecks[0]?.id ?? null
    );
    const [deckName, setDeckName] = useState<string>(
        () => initialDemoDecks[0]?.name ?? 'Escouade S.H.I.E.L.D.'
    );
    const [camp, setCamp] = useState<AlignmentCamp>(
        () => initialDemoDecks[0]?.camp ?? 'good'
    );
    const [selectedCardIds, setSelectedCardIds] = useState<number[]>(
        () => initialDemoDecks[0]?.cardIds ?? []
    );
    const [starterCardIds, setStarterCardIds] = useState<number[]>(
        () => initialDemoDecks[0]?.starterCardIds ?? []
    );

    // Filtres collection
    const [searchQuery, setSearchQuery] = useState('');
    const [alignFilter, setAlignFilter] = useState<'compatible' | AlignmentCamp>(
        'compatible'
    );
    const [synergyFilter, setSynergyFilter] = useState<'all' | SynergyId>(
        'all'
    );
    const [rarityFilter, setRarityFilter] = useState<'all' | CardRarity>('all');
    const [sortBy, setSortBy] = useState<CollectionSort>('ovr_desc');
    const [showCodex, setShowCodex] = useState(false);

    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState<{
        type: 'success' | 'error';
        text: string;
    } | null>(null);
    const [zoomedCard, setZoomedCard] = useState<MarvelCard | null>(null);

    useEffect(() => {
        if (!supabaseReady) return;
        let cancelled = false;

        fetch('/api/arena/decks', { cache: 'no-store' })
            .then(async (res) => {
                if (res.status === 401) {
                    router.push('/login');
                    return;
                }
                const data = (await res.json()) as {
                    decks?: ArenaDeck[];
                    ownedCards?: MarvelCard[];
                    viewerProfile?: PlayerProfile | null;
                };
                if (cancelled) return;

                const loadedOwned = data.ownedCards || [];
                const loadedDecks = data.decks || [];

                setOwnedCards(loadedOwned);
                setSavedDecks(loadedDecks);
                setViewerProfile(data.viewerProfile ?? null);

                if (loadedDecks[0]) {
                    const first = loadedDecks[0];
                    setEditingDeckId(first.id);
                    setDeckName(first.name);
                    setCamp(first.camp);
                    setSelectedCardIds(first.cardIds);
                    setStarterCardIds(first.starterCardIds);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setFeedback({
                        type: 'error',
                        text: 'Erreur réseau lors du chargement de ta collection.',
                    });
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [supabaseReady, router]);

    const ownedById = useMemo(() => {
        const m = new Map<number, MarvelCard>();
        for (const c of MARVEL_CATALOG) m.set(c.id, c);
        for (const c of ownedCards) m.set(c.id, c);
        return m;
    }, [ownedCards]);

    const selectedCards = useMemo(
        () =>
            selectedCardIds
                .map((id) => ownedById.get(id))
                .filter((c): c is MarvelCard => Boolean(c)),
        [selectedCardIds, ownedById]
    );

    const totalOvr = useMemo(
        () => computeDeckTotalOvr(selectedCards),
        [selectedCards]
    );
    const remainingOvr = MAX_DECK_TOTAL_OVR - totalOvr;
    const slotsRemaining = MAX_DECK_CARDS - selectedCards.length;
    const alignCounts = useMemo(
        () => countDeckAlignments(selectedCards),
        [selectedCards]
    );

    const activeSynergies = useMemo(
        () => detectDeckSynergies(selectedCards),
        [selectedCards]
    );
    const synergyProgress = useMemo(
        () => detectDraftSynergyProgress(selectedCards),
        [selectedCards]
    );
    const deckValidation = useMemo(
        () => validateArenaDeck(selectedCards, camp),
        [selectedCards, camp]
    );

    function handleSelectSavedDeck(deck: ArenaDeck) {
        setFeedback(null);
        setEditingDeckId(deck.id);
        setDeckName(deck.name);
        setCamp(deck.camp);
        setSelectedCardIds(deck.cardIds);
        setStarterCardIds(deck.starterCardIds);
    }

    function handleNewBlankDeck() {
        setFeedback(null);
        setEditingDeckId(null);
        setDeckName(`Escouade #${savedDecks.length + 1}`);
        setSelectedCardIds([]);
        setStarterCardIds([]);
    }

    function handleChangeCamp(nextCamp: AlignmentCamp) {
        setFeedback(null);
        setCamp(nextCamp);

        // Conserver uniquement les cartes déjà choisies qui restent compatibles avec le nouveau camp
        const kept: MarvelCard[] = [];
        for (const c of selectedCards) {
            if (canAddCardToDraftDeck(kept, c, nextCamp).allowed) {
                kept.push(c);
            }
        }
        const keptIds = kept.map((c) => c.id);
        setSelectedCardIds(keptIds);
        setStarterCardIds((prev) => prev.filter((id) => keptIds.includes(id)));
    }

    function handleAddCard(card: MarvelCard) {
        setFeedback(null);
        const check = canAddCardToDraftDeck(selectedCards, card, camp);
        if (!check.allowed) {
            setFeedback({
                type: 'error',
                text: check.reason || 'Impossible d’ajouter cette carte.',
            });
            return;
        }
        setSelectedCardIds((prev) => [...prev, card.id]);
        setStarterCardIds((prev) =>
            prev.length < STARTER_CARDS_COUNT ? [...prev, card.id] : prev
        );
    }

    function handleRemoveCard(cardId: number) {
        setFeedback(null);
        const nextIds = selectedCardIds.filter((id) => id !== cardId);
        setSelectedCardIds(nextIds);
        setStarterCardIds((prev) => {
            const filtered = prev.filter((id) => id !== cardId);
            for (const id of nextIds) {
                if (filtered.length >= STARTER_CARDS_COUNT) break;
                if (!filtered.includes(id)) filtered.push(id);
            }
            return filtered;
        });
    }

    function handleToggleStarter(cardId: number) {
        if (!selectedCardIds.includes(cardId)) return;
        setStarterCardIds((prev) => {
            if (prev.includes(cardId)) {
                return prev.filter((id) => id !== cardId);
            }
            if (prev.length >= STARTER_CARDS_COUNT) {
                return [...prev.slice(1), cardId];
            }
            return [...prev, cardId];
        });
    }

    function handleAutoBuild() {
        setFeedback(null);
        const built = buildSmartValidDeck(
            ownedCards,
            camp,
            MAX_DECK_TOTAL_OVR,
            true
        );
        if (!built) {
            setFeedback({
                type: 'error',
                text: `Ta collection actuelle ne contient pas assez de cartes compatibles pour former un deck complet en ${CAMP_METADATA[camp].label} sous 450 OVR.`,
            });
            return;
        }
        const ids = built.map((c) => c.id);
        setSelectedCardIds(ids);
        setStarterCardIds(ids.slice(0, STARTER_CARDS_COUNT));
        setFeedback({
            type: 'success',
            text: `Escouade optimisée générée (${computeDeckTotalOvr(
                built
            )} / 450 OVR) !`,
        });
    }

    async function handleSaveDeck() {
        setFeedback(null);
        if (!deckValidation.valid) {
            setFeedback({
                type: 'error',
                text: deckValidation.errors[0] || 'Le deck n’est pas encore valide.',
            });
            return;
        }

        const normalizedStarters = starterCardIds
            .filter((id) => selectedCardIds.includes(id))
            .slice(0, STARTER_CARDS_COUNT);
        for (const id of selectedCardIds) {
            if (normalizedStarters.length >= STARTER_CARDS_COUNT) break;
            if (!normalizedStarters.includes(id)) normalizedStarters.push(id);
        }

        if (!supabaseReady) {
            const nextDeck: ArenaDeck = {
                id: editingDeckId || `demo-deck-${Date.now()}`,
                userId: DEMO_SELF_ID,
                username: DEMO_SELF_USERNAME,
                name: deckName.trim() || 'Escouade Tactique',
                camp,
                cardIds: selectedCardIds,
                starterCardIds: normalizedStarters,
                totalOvr,
                updatedAt: new Date().toISOString(),
            };
            const others = savedDecks.filter((d) => d.id !== nextDeck.id);
            const updatedList = [nextDeck, ...others].slice(0, 5);
            setSavedDecks(updatedList);
            setEditingDeckId(nextDeck.id);
            saveDemoArenaDecks(updatedList);
            setFeedback({
                type: 'success',
                text: `Deck « ${nextDeck.name} » sauvegardé et prêt au combat !`,
            });
            return;
        }

        setSaving(true);
        try {
            const res = await fetch('/api/arena/decks', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: editingDeckId,
                    name: deckName.trim() || 'Escouade Tactique',
                    camp,
                    cardIds: selectedCardIds,
                    starterCardIds: normalizedStarters,
                }),
            });
            const data = (await res.json()) as {
                deck?: ArenaDeck;
                error?: string;
            };
            if (!res.ok || !data.deck) {
                throw new Error(data.error || 'Échec de sauvegarde.');
            }

            const saved = data.deck;
            setSavedDecks((prev) => [
                saved,
                ...prev.filter((d) => d.id !== saved.id),
            ]);
            setEditingDeckId(saved.id);
            setStarterCardIds(saved.starterCardIds);
            setFeedback({
                type: 'success',
                text: `Deck « ${saved.name} » enregistré dans tes archives S.H.I.E.L.D. !`,
            });
        } catch (err) {
            setFeedback({
                type: 'error',
                text:
                    err instanceof Error
                        ? err.message
                        : 'Impossible de sauvegarder le deck.',
            });
        } finally {
            setSaving(false);
        }
    }

    async function handleDeleteDeck(deckId: string) {
        if (!supabaseReady) {
            const remaining = savedDecks.filter((d) => d.id !== deckId);
            setSavedDecks(remaining);
            saveDemoArenaDecks(remaining);
            if (editingDeckId === deckId) {
                handleNewBlankDeck();
            }
            return;
        }

        const res = await fetch(
            `/api/arena/decks?id=${encodeURIComponent(deckId)}`,
            { method: 'DELETE' }
        );
        if (res.ok) {
            const remaining = savedDecks.filter((d) => d.id !== deckId);
            setSavedDecks(remaining);
            if (editingDeckId === deckId) {
                handleNewBlankDeck();
            }
        }
    }

    const filteredCollection = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();

        return ownedCards
            .filter((card) => {
                const a = normalizeAlignment(card.alignment);
                if (alignFilter === 'compatible') {
                    if (camp === 'good' && a === 'bad') return false;
                    if (camp === 'bad' && a === 'good') return false;
                } else if (a !== alignFilter) {
                    return false;
                }

                if (rarityFilter !== 'all' && card.rarity !== rarityFilter) {
                    return false;
                }
                if (synergyFilter !== 'all') {
                    const cardSyns = getCardSynergyIds(card);
                    if (!cardSyns.includes(synergyFilter)) return false;
                }
                if (
                    q &&
                    !card.name.toLowerCase().includes(q) &&
                    !(card.full_name || '').toLowerCase().includes(q)
                ) {
                    return false;
                }
                return true;
            })
            .sort((a, b) => {
                if (sortBy === 'ovr_asc') {
                    return computeBaseCardOvr(a) - computeBaseCardOvr(b);
                }
                if (sortBy === 'speed') return b.speed - a.speed;
                if (sortBy === 'hp') return b.durability - a.durability;
                return computeBaseCardOvr(b) - computeBaseCardOvr(a);
            });
    }, [
        ownedCards,
        camp,
        alignFilter,
        rarityFilter,
        synergyFilter,
        searchQuery,
        sortBy,
    ]);

    const ovrRatio = Math.min(100, Math.round((totalOvr / MAX_DECK_TOTAL_OVR) * 100));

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
                {/* En-tête Deckbuilder */}
                <section className="surface-vault relative overflow-hidden rounded-2xl border border-white/15 p-5 sm:p-7">
                    <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#ec1d24] via-amber-400 to-sky-400" />

                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="space-y-1.5">
                            <Link
                                href="/arena"
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white transition"
                            >
                                <ArrowLeft className="h-3.5 w-3.5" />
                                <span>Retour à l’Arène de Combat 3v3</span>
                            </Link>
                            <h1 className="font-comic-display text-2xl sm:text-3xl font-black uppercase tracking-wide text-white">
                                Forge d’Escouade Tactique (6 Cartes • 450 OVR Max)
                            </h1>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            <button
                                type="button"
                                onClick={() => setShowCodex((v) => !v)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-purple-400/35 bg-purple-500/15 px-3.5 py-2.5 text-xs font-bold text-purple-200 hover:bg-purple-500/25 transition cursor-pointer"
                            >
                                <BookOpen className="h-4 w-4" />
                                <span>Codex des 7 Ententes</span>
                            </button>

                            <button
                                type="button"
                                onClick={handleAutoBuild}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25 transition cursor-pointer"
                            >
                                <Wand2 className="h-4 w-4" />
                                <span>Auto-Compléter</span>
                            </button>

                            <Link
                                href="/arena"
                                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#ec1d24] via-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 px-4 py-2.5 font-comic-display text-xs sm:text-sm font-bold uppercase tracking-wider text-white shadow-[0_6px_20px_rgba(236,29,36,0.35)] transition"
                            >
                                <Swords className="h-4 w-4" />
                                <span>Aller Combattre</span>
                            </Link>
                        </div>
                    </div>

                    {/* Barre des decks sauvegardés */}
                    <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 mr-1">
                            Mes Decks :
                        </span>
                        {savedDecks.map((d) => (
                            <div
                                key={d.id}
                                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                                    editingDeckId === d.id
                                        ? 'border-[#ec1d24] bg-[#ec1d24]/20 text-white'
                                        : 'border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08]'
                                }`}
                            >
                                <button
                                    type="button"
                                    onClick={() => handleSelectSavedDeck(d)}
                                    className="cursor-pointer"
                                >
                                    {d.name}{' '}
                                    <span className="font-mono text-[10px] text-amber-300">
                                        ({d.totalOvr} OVR)
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => void handleDeleteDeck(d.id)}
                                    title="Supprimer ce deck"
                                    className="ml-1 text-zinc-500 hover:text-red-400 cursor-pointer"
                                >
                                    <Trash2 className="h-3 w-3" />
                                </button>
                            </div>
                        ))}

                        <button
                            type="button"
                            onClick={handleNewBlankDeck}
                            className="inline-flex items-center gap-1 rounded-xl border border-dashed border-white/20 px-3 py-1.5 text-xs font-bold text-zinc-300 hover:border-white/40 hover:text-white transition cursor-pointer"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Nouveau Deck</span>
                        </button>
                    </div>

                    {/* Codex des 7 Ententes (repliable) */}
                    {showCodex && (
                        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-xl border border-purple-400/25 bg-black/55 p-4">
                            {SYNERGY_DEFINITIONS.map((syn) => (
                                <div
                                    key={syn.id}
                                    className="rounded-lg border border-white/10 bg-white/[0.03] p-3 space-y-1.5"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-comic-display text-sm font-bold text-white">
                                            {syn.name}
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-zinc-400">
                                        {syn.tagline}
                                    </p>
                                    <div className="space-y-1 pt-1">
                                        {syn.tiers.map((t) => (
                                            <div
                                                key={t.tierLabel}
                                                className="text-[10px] font-mono text-amber-200"
                                            >
                                                <span className="text-zinc-400">
                                                    {t.minCount}+ :{' '}
                                                </span>
                                                {formatSynergyBonuses(
                                                    t.bonusesPct
                                                ).join(' • ')}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </section>

                {/* Choix du Camp + Jauge 450 OVR */}
                <section className="grid grid-cols-1 lg:grid-cols-[1.45fr_1fr] gap-5">
                    {/* 3 Camps */}
                    <div className="surface-vault rounded-2xl border border-white/12 p-5 space-y-3">
                        <div className="flex items-center justify-between">
                            <h2 className="font-comic-display text-sm font-extrabold uppercase tracking-wider text-zinc-200">
                                1. Choisis ton Allégeance (Camp)
                            </h2>
                            <div className="flex items-center gap-2 font-mono text-[11px]">
                                <span className="text-sky-300">
                                    Good: {alignCounts.good}
                                </span>
                                <span className="text-amber-300">
                                    Neutral: {alignCounts.neutral}
                                </span>
                                <span className="text-red-300">
                                    Bad: {alignCounts.bad}
                                </span>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            {(['good', 'bad', 'neutral'] as AlignmentCamp[]).map(
                                (cId) => {
                                    const meta = CAMP_METADATA[cId];
                                    const active = camp === cId;
                                    return (
                                        <button
                                            key={cId}
                                            type="button"
                                            onClick={() =>
                                                handleChangeCamp(cId)
                                            }
                                            className={`rounded-xl border p-3.5 text-left transition cursor-pointer ${
                                                active
                                                    ? `${meta.borderGlow} bg-white/[0.07]`
                                                    : 'border-white/10 bg-black/35 hover:border-white/25'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between">
                                                <span className="font-comic-display text-base font-black uppercase text-white">
                                                    {meta.label}
                                                </span>
                                                {active && (
                                                    <Shield className="h-4 w-4 text-amber-300" />
                                                )}
                                            </div>
                                            <p className="mt-1 text-[11px] leading-snug text-zinc-300">
                                                {meta.ruleSummary}
                                            </p>
                                        </button>
                                    );
                                }
                            )}
                        </div>
                    </div>

                    {/* Budget OVR & Sauvegarde */}
                    <div className="surface-vault rounded-2xl border border-white/12 p-5 flex flex-col justify-between gap-4">
                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <span className="font-comic-display text-sm font-extrabold uppercase tracking-wider text-zinc-200">
                                    2. Plafond de Puissance OVR
                                </span>
                                <span
                                    className={`font-mono text-base font-black ${
                                        totalOvr > MAX_DECK_TOTAL_OVR
                                            ? 'text-red-400'
                                            : totalOvr >= 420
                                            ? 'text-amber-300'
                                            : 'text-emerald-300'
                                    }`}
                                >
                                    {totalOvr} / {MAX_DECK_TOTAL_OVR} OVR
                                </span>
                            </div>

                            <div className="h-3 w-full overflow-hidden rounded-full bg-black/60 border border-white/10">
                                <div
                                    className={`h-full transition-all duration-300 ${
                                        totalOvr > MAX_DECK_TOTAL_OVR
                                            ? 'bg-red-500'
                                            : totalOvr >= 415
                                            ? 'bg-gradient-to-r from-emerald-400 via-amber-400 to-orange-500'
                                            : 'bg-gradient-to-r from-sky-400 to-emerald-400'
                                    }`}
                                    style={{ width: `${ovrRatio}%` }}
                                />
                            </div>

                            <div className="flex items-center justify-between font-mono text-[11px] text-zinc-400">
                                <span>
                                    Cartes : {selectedCards.length}/
                                    {MAX_DECK_CARDS} • Titulaires ★ :{' '}
                                    {
                                        starterCardIds.filter((id) =>
                                            selectedCardIds.includes(id)
                                        ).length
                                    }
                                    /{STARTER_CARDS_COUNT}
                                </span>
                                <span>
                                    {slotsRemaining > 0
                                        ? `Reste ${remainingOvr} OVR (~${Math.floor(
                                              remainingOvr / slotsRemaining
                                          )}/slot)`
                                        : 'Escouade 6/6 prête'}
                                </span>
                            </div>
                        </div>

                        <div className="flex items-center gap-2">
                            <input
                                type="text"
                                maxLength={36}
                                value={deckName}
                                onChange={(e) => setDeckName(e.target.value)}
                                placeholder="Nom de ton escouade…"
                                className="flex-1 rounded-xl border border-white/15 bg-black/55 px-3 py-2.5 text-xs font-bold text-white placeholder-zinc-500 focus:border-[#ec1d24] focus:outline-none"
                            />
                            <button
                                id="save-arena-deck-btn"
                                type="button"
                                disabled={!deckValidation.valid || saving}
                                onClick={() => void handleSaveDeck()}
                                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-40 px-4 py-2.5 font-comic-display text-xs sm:text-sm font-black uppercase tracking-wider text-slate-950 shadow-lg transition cursor-pointer"
                            >
                                <Save className="h-4 w-4" />
                                <span>
                                    {saving ? 'Sauvegarde…' : 'Sauvegarder'}
                                </span>
                            </button>
                        </div>
                    </div>
                </section>

                {/* Retour validation / feedback */}
                {feedback && (
                    <div
                        className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs sm:text-sm font-semibold ${
                            feedback.type === 'success'
                                ? 'border-emerald-400/45 bg-emerald-950/45 text-emerald-200'
                                : 'border-red-400/45 bg-red-950/45 text-red-200'
                        }`}
                    >
                        {feedback.type === 'success' ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                        ) : (
                            <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
                        )}
                        <span>{feedback.text}</span>
                    </div>
                )}

                {/* Les 6 Slots de l'Escouade + Ententes détectées */}
                <section className="surface-vault rounded-2xl border border-white/15 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="font-comic-display text-lg font-extrabold uppercase tracking-wide text-white">
                                3. Ton Escouade de 6 Cartes
                            </h2>
                            <p className="text-xs text-zinc-400">
                                Clique sur l’étoile ★ pour désigner tes 3
                                titulaires par défaut (modifiable aussi avant
                                chaque combat).
                            </p>
                        </div>

                        {/* Badges d'Ententes actives ou en progression */}
                        <div className="flex flex-wrap items-center gap-2">
                            {synergyProgress.length === 0 ? (
                                <span className="rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 font-mono text-[11px] text-zinc-400">
                                    Aucune Entente d’équipe détectée pour
                                    l’instant
                                </span>
                            ) : (
                                synergyProgress.map(
                                    ({
                                        definition,
                                        matchedCardIds,
                                        activeTier,
                                        nextTier,
                                    }) =>
                                        activeTier ? (
                                            <div
                                                key={definition.id}
                                                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${definition.accentColor}`}
                                            >
                                                <Sparkles className="h-3.5 w-3.5" />
                                                <span>
                                                    {definition.name} (
                                                    {matchedCardIds.length}) :
                                                </span>
                                                <span className="font-mono text-[11px]">
                                                    {formatSynergyBonuses(
                                                        activeTier.bonusesPct
                                                    ).join(' ')}
                                                </span>
                                            </div>
                                        ) : (
                                            <div
                                                key={definition.id}
                                                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-zinc-400"
                                            >
                                                <span>
                                                    {definition.name}{' '}
                                                    {matchedCardIds.length}/
                                                    {nextTier?.minCount ?? 2}
                                                </span>
                                            </div>
                                        )
                                )
                            )}
                        </div>
                    </div>

                    {/* Grille des 6 Slots */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                        {Array.from({ length: MAX_DECK_CARDS }).map(
                            (_, slotIdx) => {
                                const card = selectedCards[slotIdx];
                                if (!card) {
                                    return (
                                        <div
                                            key={`empty-deck-slot-${slotIdx}`}
                                            className="flex aspect-[3/4.3] flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-white/[0.02] p-3 text-center text-zinc-500"
                                        >
                                            <Plus className="h-6 w-6 mb-1.5 opacity-50" />
                                            <span className="font-comic-display text-xs font-bold uppercase">
                                                Slot #{slotIdx + 1}
                                            </span>
                                            <span className="font-mono text-[10px]">
                                                Libre
                                            </span>
                                        </div>
                                    );
                                }

                                const ovr = computeBaseCardOvr(card);
                                const align = normalizeAlignment(
                                    card.alignment
                                );
                                const isStarter = starterCardIds.includes(
                                    card.id
                                );
                                const { effectiveStats, totalBonusPct } =
                                    computeCardEffectiveStats(
                                        card,
                                        activeSynergies
                                    );
                                const hp = computeFighterMaxHp(
                                    effectiveStats.durability
                                );
                                const hasBoost =
                                    Object.keys(totalBonusPct).length > 0;
                                const img = resolveMarvelCardImage(
                                    card.id,
                                    card.image_url
                                );
                                const theme = CARD_RARITY_THEME[card.rarity];

                                return (
                                    <div
                                        key={card.id}
                                        className={`group relative flex flex-col overflow-hidden rounded-xl border bg-zinc-950 transition ${
                                            isStarter
                                                ? 'border-amber-400 ring-1 ring-amber-400/55 shadow-[0_10px_28px_-8px_rgba(251,191,36,0.4)]'
                                                : 'border-white/15'
                                        }`}
                                    >
                                        <div className="relative aspect-[3/3.6] w-full overflow-hidden">
                                            <Image
                                                src={img}
                                                alt={card.name}
                                                fill
                                                sizes="200px"
                                                unoptimized
                                                className="object-cover object-top"
                                            />
                                            <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black via-black/70 to-transparent" />

                                            {/* OVR */}
                                            <span
                                                className={`absolute left-1.5 top-1.5 rounded border bg-gradient-to-b px-1.5 py-0.5 font-mono text-[11px] font-black ${theme.ovrBg}`}
                                            >
                                                {ovr}
                                            </span>

                                            {/* Boutons Titulaire ★ & Retrait × */}
                                            <div className="absolute right-1.5 top-1.5 flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        handleToggleStarter(
                                                            card.id
                                                        )
                                                    }
                                                    title={
                                                        isStarter
                                                            ? 'Titulaire de départ'
                                                            : 'Définir comme titulaire'
                                                    }
                                                    className={`flex h-6 w-6 items-center justify-center rounded-full border transition cursor-pointer ${
                                                        isStarter
                                                            ? 'border-amber-300 bg-amber-400 text-slate-950'
                                                            : 'border-white/25 bg-black/75 text-zinc-400 hover:text-amber-300'
                                                    }`}
                                                >
                                                    <Star className="h-3.5 w-3.5 fill-current" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        handleRemoveCard(
                                                            card.id
                                                        )
                                                    }
                                                    title="Retirer du deck"
                                                    className="flex h-6 w-6 items-center justify-center rounded-full border border-white/25 bg-black/75 text-zinc-300 hover:bg-[#ec1d24] hover:text-white transition cursor-pointer"
                                                >
                                                    <X className="h-3.5 w-3.5" />
                                                </button>
                                            </div>

                                            <div className="absolute inset-x-2 bottom-1.5 space-y-0.5">
                                                <div className="flex items-center gap-1">
                                                    <span
                                                        className={`rounded border px-1 py-[1px] font-mono text-[8px] font-bold ${ALIGNMENT_BADGE[align].className}`}
                                                    >
                                                        {
                                                            ALIGNMENT_BADGE[
                                                                align
                                                            ].label
                                                        }
                                                    </span>
                                                    {isStarter && (
                                                        <span className="rounded bg-amber-400 px-1 py-[1px] font-mono text-[8px] font-black text-slate-950">
                                                            TITULAIRE
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="truncate font-comic-display text-xs font-bold text-white">
                                                    {card.name}
                                                </p>
                                            </div>
                                        </div>

                                        {/* Stats de combat calculées (PV & Initiative + Bonus Synergie) */}
                                        <div className="flex items-center justify-between border-t border-white/10 bg-black/80 px-2 py-1.5 font-mono text-[10px]">
                                            <span className="inline-flex items-center gap-1 text-emerald-300 font-bold">
                                                <Heart className="h-3 w-3" />
                                                {hp}
                                            </span>
                                            <span className="inline-flex items-center gap-1 text-sky-300 font-bold">
                                                <Zap className="h-3 w-3" />
                                                {effectiveStats.speed}
                                            </span>
                                            {hasBoost && (
                                                <span
                                                    title="Boosté par Entente"
                                                    className="rounded bg-purple-500/25 px-1 text-[9px] font-bold text-purple-200"
                                                >
                                                    +SYN
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                );
                            }
                        )}
                    </div>
                </section>

                {/* Sélecteur depuis la Collection du Joueur */}
                <section className="surface-vault rounded-2xl border border-white/15 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h2 className="font-comic-display text-lg font-extrabold uppercase tracking-wide text-white">
                            4. Ta Collection Disponible (
                            {filteredCollection.length} cartes)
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
                                    placeholder="Héros ou alter-ego…"
                                    className="w-44 rounded-xl border border-white/10 bg-black/55 py-1.5 pl-8 pr-3 text-xs text-white placeholder-zinc-500 focus:border-[#ec1d24] focus:outline-none"
                                />
                            </div>

                            <select
                                aria-label="Filtrer par alignement"
                                value={alignFilter}
                                onChange={(e) =>
                                    setAlignFilter(
                                        e.target.value as
                                            | 'compatible'
                                            | AlignmentCamp
                                    )
                                }
                                className="rounded-xl border border-white/10 bg-black/60 px-2.5 py-1.5 text-xs font-bold text-zinc-200 focus:outline-none"
                            >
                                <option value="compatible">
                                    Compatibles avec le camp
                                </option>
                                <option value="good">Good uniquement</option>
                                <option value="neutral">
                                    Neutral uniquement
                                </option>
                                <option value="bad">Bad uniquement</option>
                            </select>

                            <select
                                aria-label="Filtrer par Entente"
                                value={synergyFilter}
                                onChange={(e) =>
                                    setSynergyFilter(
                                        e.target.value as 'all' | SynergyId
                                    )
                                }
                                className="rounded-xl border border-white/10 bg-black/60 px-2.5 py-1.5 text-xs font-bold text-purple-200 focus:outline-none"
                            >
                                <option value="all">Toutes les équipes</option>
                                {SYNERGY_DEFINITIONS.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.name}
                                    </option>
                                ))}
                            </select>

                            <select
                                aria-label="Filtrer par rareté"
                                value={rarityFilter}
                                onChange={(e) =>
                                    setRarityFilter(
                                        e.target.value as 'all' | CardRarity
                                    )
                                }
                                className="rounded-xl border border-white/10 bg-black/60 px-2.5 py-1.5 text-xs font-bold text-zinc-200 focus:outline-none"
                            >
                                <option value="all">Toutes raretés</option>
                                <option value="mythic">Mythique</option>
                                <option value="legendary">Légendaire</option>
                                <option value="epic">Épique</option>
                                <option value="rare">Rare</option>
                                <option value="common">Commune</option>
                            </select>

                            <select
                                aria-label="Trier la collection"
                                value={sortBy}
                                onChange={(e) =>
                                    setSortBy(e.target.value as CollectionSort)
                                }
                                className="rounded-xl border border-white/10 bg-black/60 px-2.5 py-1.5 text-xs font-bold text-amber-200 focus:outline-none"
                            >
                                <option value="ovr_desc">OVR décroissant</option>
                                <option value="ovr_asc">
                                    OVR croissant (éco budget)
                                </option>
                                <option value="speed">
                                    Initiative (Vitesse)
                                </option>
                                <option value="hp">PV max (Endurance)</option>
                            </select>
                        </div>
                    </div>

                    {loading ? (
                        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
                            {Array.from({ length: 12 }).map((_, i) => (
                                <div
                                    key={i}
                                    className="aspect-[3/4] animate-pulse rounded-xl bg-white/[0.04]"
                                />
                            ))}
                        </div>
                    ) : filteredCollection.length === 0 ? (
                        <div className="rounded-xl border border-white/10 bg-black/35 py-12 text-center text-xs sm:text-sm text-zinc-400">
                            Aucune carte débloquée ne correspond à ces filtres.
                            Ouvre des boosters ou fais un échange pour agrandir
                            ton escouade !
                        </div>
                    ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-3">
                            {filteredCollection.map((card) => {
                                const inDeck = selectedCardIds.includes(
                                    card.id
                                );
                                const check = canAddCardToDraftDeck(
                                    selectedCards,
                                    card,
                                    camp
                                );
                                const ovr = computeBaseCardOvr(card);
                                const align = normalizeAlignment(
                                    card.alignment
                                );
                                const hp = computeFighterMaxHp(card.durability);
                                const cardSyns = getCardSynergyIds(card);
                                const img = resolveMarvelCardImage(
                                    card.id,
                                    card.image_url
                                );
                                const theme = CARD_RARITY_THEME[card.rarity];

                                return (
                                    <div
                                        key={card.id}
                                        className={`group relative flex flex-col overflow-hidden rounded-xl border bg-zinc-950 transition ${
                                            inDeck
                                                ? 'border-emerald-400/70 opacity-60'
                                                : check.allowed
                                                ? 'border-white/15 hover:border-amber-400/60 hover:-translate-y-0.5'
                                                : 'border-white/10 opacity-50'
                                        }`}
                                    >
                                        <div
                                            onClick={() => {
                                                if (inDeck) {
                                                    handleRemoveCard(card.id);
                                                } else if (check.allowed) {
                                                    handleAddCard(card);
                                                }
                                            }}
                                            className={`relative aspect-[3/3.7] w-full overflow-hidden ${
                                                inDeck || check.allowed
                                                    ? 'cursor-pointer'
                                                    : 'cursor-not-allowed'
                                            }`}
                                        >
                                            <Image
                                                src={img}
                                                alt={card.name}
                                                fill
                                                sizes="180px"
                                                unoptimized
                                                className="object-cover object-top"
                                            />
                                            <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black via-black/65 to-transparent" />

                                            <span
                                                className={`absolute left-1.5 top-1.5 rounded border bg-gradient-to-b px-1.5 py-0.5 font-mono text-[11px] font-black ${theme.ovrBg}`}
                                            >
                                                {ovr}
                                            </span>

                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setZoomedCard(card);
                                                }}
                                                title="Inspecter en 3D"
                                                className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-zinc-300 hover:text-white cursor-pointer"
                                            >
                                                <Eye className="h-3 w-3" />
                                            </button>

                                            <div className="absolute inset-x-2 bottom-1.5 space-y-0.5">
                                                <div className="flex flex-wrap items-center gap-1">
                                                    <span
                                                        className={`rounded border px-1 py-[1px] font-mono text-[8px] font-bold ${ALIGNMENT_BADGE[align].className}`}
                                                    >
                                                        {
                                                            ALIGNMENT_BADGE[
                                                                align
                                                            ].label
                                                        }
                                                    </span>
                                                    {cardSyns.length > 0 && (
                                                        <span className="rounded bg-purple-500/35 border border-purple-400/40 px-1 py-[1px] font-mono text-[8px] font-bold text-purple-100">
                                                            {
                                                                SYNERGY_DEFINITIONS.find(
                                                                    (s) =>
                                                                        s.id ===
                                                                        cardSyns[0]
                                                                )?.name.split(
                                                                    ' '
                                                                )[0]
                                                            }
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="truncate font-comic-display text-xs font-bold text-white">
                                                    {card.name}
                                                </p>
                                                <p className="font-mono text-[9px] text-zinc-300">
                                                    PV {hp} • VIT {card.speed}
                                                </p>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (inDeck) {
                                                    handleRemoveCard(card.id);
                                                } else if (check.allowed) {
                                                    handleAddCard(card);
                                                }
                                            }}
                                            disabled={!inDeck && !check.allowed}
                                            className={`w-full border-t border-white/10 px-2 py-1.5 font-mono text-[10px] font-bold uppercase transition ${
                                                inDeck
                                                    ? 'bg-emerald-500/20 text-emerald-200 cursor-pointer'
                                                    : check.allowed
                                                    ? 'bg-white/[0.04] hover:bg-[#ec1d24] text-zinc-200 hover:text-white cursor-pointer'
                                                    : 'bg-black/60 text-zinc-500 cursor-not-allowed truncate'
                                            }`}
                                        >
                                            {inDeck
                                                ? '✓ Dans le Deck (Retirer)'
                                                : check.allowed
                                                ? '+ Ajouter au Deck'
                                                : check.reason}
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>
            </main>

            <CardDetailModal
                card={zoomedCard}
                quantity={1}
                onClose={() => setZoomedCard(null)}
            />
        </div>
    );
}
