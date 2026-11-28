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
    DEMO_HS_OWNED_INVENTORY,
    loadDemoArenaDecks,
    saveDemoArenaDecks,
} from '@/lib/arena-demo';
import { DEMO_SELF_ID, DEMO_SELF_USERNAME } from '@/lib/trade-helpers';
import {
    computeEnergyCurve,
    getCardBattleStats,
    KEYWORD_METADATA,
    normalizeAlignment,
} from '@/services/card-battle-stats';
import {
    buildAuto12CardDeck,
    CAMP_DECK_RULES,
    canAddCardTo12Deck,
    countAlignments,
    DECK_SIZE,
    MAX_COPIES_PER_CARD,
    validate12CardDeck,
} from '@/services/hearthstone-engine';
import {
    detectDeckSynergyProgress,
    formatBoardBonusLabel,
    getCardSynergyIds,
    SYNERGY_DEFINITIONS,
} from '@/services/synergies';
import { Navbar } from '@/components/ui/Navbar';
import { CardDetailModal } from '@/components/cards/CardDetailModal';
import {
    AlignmentCamp,
    ArenaDeck,
    BattleKeyword,
    MarvelCard,
    PlayerProfile,
    SynergyId,
} from '@/types/tcg';
import {
    AlertCircle,
    ArrowLeft,
    BarChart3,
    BookOpen,
    CheckCircle2,
    Eye,
    Heart,
    Minus,
    Plus,
    Save,
    Search,
    Shield,
    Sparkles,
    Swords,
    Trash2,
    Wand2,
} from 'lucide-react';

type EnergyBracketFilter = 'all' | '1-3' | '4-6' | '7-9';

export default function HearthstoneDeckbuilderPage() {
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
                : DEMO_HS_OWNED_INVENTORY.map((entry) => {
                      const card = MARVEL_CARD_BY_ID.get(entry.cardId);
                      return card ? { card, quantity: entry.quantity } : null;
                  }).filter(
                      (x): x is { card: MarvelCard; quantity: number } =>
                          Boolean(x)
                  ),
        [supabaseReady]
    );

    const [viewerProfile, setViewerProfile] = useState<PlayerProfile | null>(
        null
    );
    const [ownedCollection, setOwnedCollection] = useState<
        Array<{ card: MarvelCard; quantity: number }>
    >(() => initialDemoOwned);
    const [savedDecks, setSavedDecks] = useState<ArenaDeck[]>(
        () => initialDemoDecks
    );
    const [loading, setLoading] = useState<boolean>(supabaseReady);

    // État du deck 12 cartes en édition
    const [editingDeckId, setEditingDeckId] = useState<string | null>(
        () => initialDemoDecks[0]?.id ?? null
    );
    const [deckName, setDeckName] = useState<string>(
        () => initialDemoDecks[0]?.name ?? 'Rassemblement Avengers'
    );
    const [camp, setCamp] = useState<AlignmentCamp>(
        () => initialDemoDecks[0]?.camp ?? 'good'
    );
    const [deckCardIds, setDeckCardIds] = useState<number[]>(
        () => initialDemoDecks[0]?.cardIds ?? []
    );

    // Filtres collection
    const [searchQuery, setSearchQuery] = useState('');
    const [bracketFilter, setBracketFilter] =
        useState<EnergyBracketFilter>('all');
    const [keywordFilter, setKeywordFilter] = useState<'all' | BattleKeyword>(
        'all'
    );
    const [synergyFilter, setSynergyFilter] = useState<'all' | SynergyId>(
        'all'
    );
    const [alignFilter, setAlignFilter] = useState<
        'compatible' | AlignmentCamp
    >('compatible');
    const [showGuide, setShowGuide] = useState(false);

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
                    ownedCollection?: Array<{
                        card: MarvelCard;
                        quantity: number;
                    }>;
                    viewerProfile?: PlayerProfile | null;
                };
                if (cancelled) return;

                const loadedOwned = data.ownedCollection || [];
                const loadedDecks = data.decks || [];

                setOwnedCollection(loadedOwned);
                setSavedDecks(loadedDecks);
                setViewerProfile(data.viewerProfile ?? null);

                if (loadedDecks[0]) {
                    const first = loadedDecks[0];
                    setEditingDeckId(first.id);
                    setDeckName(first.name);
                    setCamp(first.camp);
                    setDeckCardIds(first.cardIds);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setFeedback({
                        type: 'error',
                        text: 'Impossible de charger ta collection.',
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

    const cardById = useMemo(() => {
        const m = new Map<number, MarvelCard>();
        for (const c of MARVEL_CATALOG) m.set(c.id, c);
        for (const entry of ownedCollection) m.set(entry.card.id, entry.card);
        return m;
    }, [ownedCollection]);

    const ownedQuantityMap = useMemo(() => {
        const m = new Map<number, number>();
        for (const entry of ownedCollection) {
            m.set(entry.card.id, entry.quantity);
        }
        return m;
    }, [ownedCollection]);

    const deckCards = useMemo(
        () =>
            deckCardIds
                .map((id) => cardById.get(id))
                .filter((c): c is MarvelCard => Boolean(c)),
        [deckCardIds, cardById]
    );

    const copiesInDeckMap = useMemo(() => {
        const m = new Map<number, number>();
        for (const id of deckCardIds) {
            m.set(id, (m.get(id) || 0) + 1);
        }
        return m;
    }, [deckCardIds]);

    const groupedDeckRows = useMemo(() => {
        const rows: Array<{
            card: MarvelCard;
            count: number;
            stats: ReturnType<typeof getCardBattleStats>;
        }> = [];
        for (const [cardId, count] of copiesInDeckMap.entries()) {
            const card = cardById.get(cardId);
            if (!card) continue;
            rows.push({
                card,
                count,
                stats: getCardBattleStats(card),
            });
        }
        return rows.sort(
            (a, b) =>
                a.stats.cost - b.stats.cost ||
                a.card.name.localeCompare(b.card.name, 'fr')
        );
    }, [copiesInDeckMap, cardById]);

    const curve = useMemo(() => computeEnergyCurve(deckCards), [deckCards]);
    const alignCounts = useMemo(() => countAlignments(deckCards), [deckCards]);
    const synergyProgress = useMemo(
        () => detectDeckSynergyProgress(deckCards),
        [deckCards]
    );
    const validation = useMemo(
        () => validate12CardDeck(deckCards, camp, ownedQuantityMap),
        [deckCards, camp, ownedQuantityMap]
    );

    function handleSelectSavedDeck(d: ArenaDeck) {
        setFeedback(null);
        setEditingDeckId(d.id);
        setDeckName(d.name);
        setCamp(d.camp);
        setDeckCardIds(d.cardIds);
    }

    function handleNewDeck() {
        setFeedback(null);
        setEditingDeckId(null);
        setDeckName(`Deck #${savedDecks.length + 1}`);
        setDeckCardIds([]);
    }

    function handleChangeCamp(nextCamp: AlignmentCamp) {
        setFeedback(null);
        setCamp(nextCamp);

        const kept: MarvelCard[] = [];
        for (const c of deckCards) {
            const qty = ownedQuantityMap.get(c.id) || 1;
            if (canAddCardTo12Deck(kept, c, nextCamp, qty).allowed) {
                kept.push(c);
            }
        }
        setDeckCardIds(kept.map((c) => c.id));
    }

    function handleAddCopy(card: MarvelCard) {
        setFeedback(null);
        const ownedQty = ownedQuantityMap.get(card.id) || 0;
        const check = canAddCardTo12Deck(deckCards, card, camp, ownedQty);
        if (!check.allowed) {
            setFeedback({
                type: 'error',
                text: check.reason || 'Impossible d’ajouter cette carte.',
            });
            return;
        }
        setDeckCardIds((prev) => [...prev, card.id]);
    }

    function handleRemoveOneCopy(cardId: number) {
        setFeedback(null);
        setDeckCardIds((prev) => {
            const idx = prev.lastIndexOf(cardId);
            if (idx === -1) return prev;
            const copy = [...prev];
            copy.splice(idx, 1);
            return copy;
        });
    }

    function handleAutoComplete() {
        setFeedback(null);
        const built = buildAuto12CardDeck(ownedCollection, camp, true);
        if (!built) {
            setFeedback({
                type: 'error',
                text: `Pas assez de cartes possédées pour compléter un deck de 12 cartes en ${CAMP_DECK_RULES[camp].label}.`,
            });
            return;
        }
        setDeckCardIds(built.map((c) => c.id));
        setFeedback({
            type: 'success',
            text: `Deck 12 cartes équilibré généré (coût moyen ${
                computeEnergyCurve(built).averageCost
            } ⚡) !`,
        });
    }

    async function handleSaveDeck(andBattle: boolean = false) {
        setFeedback(null);
        if (!validation.valid) {
            setFeedback({
                type: 'error',
                text:
                    validation.errors[0] ||
                    'Ton deck de 12 cartes n’est pas encore valide.',
            });
            return;
        }

        if (!supabaseReady) {
            const nextDeck: ArenaDeck = {
                id: editingDeckId || `demo-hs-${Date.now()}`,
                userId: DEMO_SELF_ID,
                username: DEMO_SELF_USERNAME,
                name: deckName.trim() || 'Deck Tactique',
                camp,
                cardIds: deckCardIds,
                averageCost: curve.averageCost,
                updatedAt: new Date().toISOString(),
            };
            const updatedList = [
                nextDeck,
                ...savedDecks.filter((d) => d.id !== nextDeck.id),
            ].slice(0, 6);
            setSavedDecks(updatedList);
            setEditingDeckId(nextDeck.id);
            saveDemoArenaDecks(updatedList);

            if (andBattle) {
                router.push(
                    `/arena/battle?deckId=${encodeURIComponent(nextDeck.id)}`
                );
                return;
            }
            setFeedback({
                type: 'success',
                text: `Deck « ${nextDeck.name} » sauvegardé (12/12 cartes) !`,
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
                    name: deckName.trim() || 'Deck Tactique',
                    camp,
                    cardIds: deckCardIds,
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

            if (andBattle) {
                router.push(
                    `/arena/battle?deckId=${encodeURIComponent(saved.id)}`
                );
                return;
            }
            setFeedback({
                type: 'success',
                text: `Deck « ${saved.name} » sauvegardé avec succès !`,
            });
        } catch (err) {
            setFeedback({
                type: 'error',
                text:
                    err instanceof Error
                        ? err.message
                        : 'Erreur lors de la sauvegarde.',
            });
        } finally {
            setSaving(false);
        }
    }

    async function handleDeleteDeck(deckId: string) {
        if (!supabaseReady) {
            const rest = savedDecks.filter((d) => d.id !== deckId);
            setSavedDecks(rest);
            saveDemoArenaDecks(rest);
            if (editingDeckId === deckId) handleNewDeck();
            return;
        }

        const res = await fetch(
            `/api/arena/decks?id=${encodeURIComponent(deckId)}`,
            { method: 'DELETE' }
        );
        if (res.ok) {
            const rest = savedDecks.filter((d) => d.id !== deckId);
            setSavedDecks(rest);
            if (editingDeckId === deckId) handleNewDeck();
        }
    }

    const filteredCollection = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();

        return ownedCollection
            .map(({ card, quantity }) => ({
                card,
                quantity,
                stats: getCardBattleStats(card),
            }))
            .filter(({ card, stats }) => {
                const a = normalizeAlignment(card.alignment);
                if (alignFilter === 'compatible') {
                    if (camp === 'good' && a === 'bad') return false;
                    if (camp === 'bad' && a === 'good') return false;
                } else if (a !== alignFilter) {
                    return false;
                }

                if (bracketFilter === '1-3' && stats.cost > 3) return false;
                if (
                    bracketFilter === '4-6' &&
                    (stats.cost < 4 || stats.cost > 6)
                ) {
                    return false;
                }
                if (bracketFilter === '7-9' && stats.cost < 7) return false;

                if (
                    keywordFilter !== 'all' &&
                    stats.keyword !== keywordFilter
                ) {
                    return false;
                }
                if (
                    synergyFilter !== 'all' &&
                    !getCardSynergyIds(card).includes(synergyFilter)
                ) {
                    return false;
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
            .sort(
                (a, b) =>
                    a.stats.cost - b.stats.cost ||
                    b.stats.ovr - a.stats.ovr
            );
    }, [
        ownedCollection,
        camp,
        alignFilter,
        bracketFilter,
        keywordFilter,
        synergyFilter,
        searchQuery,
    ]);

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

            <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 space-y-6">
                {/* En-tête Deckbuilder 12 cartes */}
                <section className="surface-vault relative overflow-hidden rounded-2xl border border-white/15 p-5 sm:p-6">
                    <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#ec1d24] via-amber-400 to-sky-400" />

                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="space-y-1">
                            <Link
                                href="/arena"
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white transition"
                            >
                                <ArrowLeft className="h-3.5 w-3.5" />
                                <span>Retour au Hub de l’Arène</span>
                            </Link>
                            <h1 className="font-comic-display text-2xl sm:text-3xl font-black uppercase tracking-wide text-white">
                                Deckbuilder Battleworld (12 Cartes • Max 2 Copies)
                            </h1>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            <button
                                type="button"
                                onClick={() => setShowGuide((v) => !v)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-purple-400/40 bg-purple-500/15 px-3.5 py-2.5 text-xs font-bold text-purple-200 hover:bg-purple-500/25 cursor-pointer"
                            >
                                <BookOpen className="h-4 w-4" />
                                <span>Mots-Clés & Ententes</span>
                            </button>

                            <button
                                type="button"
                                onClick={handleAutoComplete}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 px-3.5 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
                            >
                                <Wand2 className="h-4 w-4" />
                                <span>Auto-Compléter (12)</span>
                            </button>

                            <button
                                type="button"
                                disabled={!validation.valid || saving}
                                onClick={() => void handleSaveDeck(true)}
                                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#ec1d24] via-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 disabled:opacity-40 px-4 py-2.5 font-comic-display text-xs sm:text-sm font-black uppercase tracking-wider text-white shadow-lg cursor-pointer"
                            >
                                <Swords className="h-4 w-4" />
                                <span>Sauvegarder & Jouer</span>
                            </button>
                        </div>
                    </div>

                    {/* Liste des decks enregistrés */}
                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                            Decks :
                        </span>
                        {savedDecks.map((d) => (
                            <div
                                key={d.id}
                                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                                    editingDeckId === d.id
                                        ? 'border-[#ec1d24] bg-[#ec1d24]/20 text-white'
                                        : 'border-white/10 bg-white/[0.04] text-zinc-300'
                                }`}
                            >
                                <button
                                    type="button"
                                    onClick={() => handleSelectSavedDeck(d)}
                                    className="cursor-pointer"
                                >
                                    {d.name}{' '}
                                    <span className="font-mono text-[10px] text-sky-300">
                                        ({d.averageCost}⚡ moy.)
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => void handleDeleteDeck(d.id)}
                                    className="ml-1 text-zinc-500 hover:text-red-400 cursor-pointer"
                                >
                                    <Trash2 className="h-3 w-3" />
                                </button>
                            </div>
                        ))}
                        <button
                            type="button"
                            onClick={handleNewDeck}
                            className="inline-flex items-center gap-1 rounded-xl border border-dashed border-white/20 px-3 py-1.5 text-xs font-bold text-zinc-300 hover:text-white cursor-pointer"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Nouveau Deck</span>
                        </button>
                    </div>

                    {/* Guide des 5 Mots-Clés & 7 Ententes de Plateau */}
                    {showGuide && (
                        <div className="mt-4 space-y-4 rounded-xl border border-purple-400/25 bg-black/65 p-4">
                            <div>
                                <p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300">
                                    Les 5 Mots-Clés Signature (selon la stat
                                    dominante)
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                                    {Object.values(KEYWORD_METADATA).map(
                                        (kw) => (
                                            <div
                                                key={kw.id}
                                                className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5"
                                            >
                                                <span
                                                    className={`inline-block rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${kw.badgeClass}`}
                                                >
                                                    {kw.label} (
                                                    {kw.dominantSource})
                                                </span>
                                                <p className="mt-1.5 text-[11px] text-zinc-300 leading-snug">
                                                    {kw.fullDesc}
                                                </p>
                                            </div>
                                        )
                                    )}
                                </div>
                            </div>

                            <div>
                                <p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-wider text-purple-300">
                                    Les 7 Ententes de Plateau (actives dès que
                                    2+ membres sont en vie ensemble sur le
                                    terrain)
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                                    {SYNERGY_DEFINITIONS.map((syn) => (
                                        <div
                                            key={syn.id}
                                            className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5 space-y-1"
                                        >
                                            <p className="font-comic-display text-xs font-bold uppercase text-white">
                                                {syn.name}
                                            </p>
                                            {syn.tiers.map((t) => (
                                                <p
                                                    key={t.tierLabel}
                                                    className="font-mono text-[10px] text-emerald-300"
                                                >
                                                    {t.minCount}+ sur le terrain
                                                    :{' '}
                                                    {formatBoardBonusLabel(
                                                        t.atkBonus,
                                                        t.hpBonus
                                                    )}
                                                </p>
                                            ))}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}
                </section>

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

                {/* Mise en page 2 Colonnes : Collection à Gauche + Deck 12 Cartes & Courbe d'Énergie à Droite */}
                <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
                    {/* =========================================================
                        COLONNE PRINCIPALE : CAMP + COLLECTION DU JOUEUR
                       ========================================================= */}
                    <div className="space-y-5">
                        {/* Sélecteur des 3 Camps */}
                        <section className="surface-vault rounded-2xl border border-white/12 p-4 sm:p-5 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h2 className="font-comic-display text-sm font-extrabold uppercase tracking-wider text-zinc-200">
                                    1. Camp d’Allégeance
                                </h2>
                                <div className="flex items-center gap-3 font-mono text-xs">
                                    <span className="text-sky-300 font-bold">
                                        Good: {alignCounts.good}
                                    </span>
                                    <span className="text-amber-300 font-bold">
                                        Neutral: {alignCounts.neutral}
                                    </span>
                                    <span className="text-red-300 font-bold">
                                        Bad: {alignCounts.bad}
                                    </span>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                {(
                                    [
                                        'good',
                                        'bad',
                                        'neutral',
                                    ] as AlignmentCamp[]
                                ).map((cId) => {
                                    const meta = CAMP_DECK_RULES[cId];
                                    const active = camp === cId;
                                    return (
                                        <button
                                            key={cId}
                                            type="button"
                                            onClick={() =>
                                                handleChangeCamp(cId)
                                            }
                                            className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                                                active
                                                    ? `${meta.borderGlow} bg-white/[0.08]`
                                                    : 'border-white/10 bg-black/40 hover:border-white/25'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between">
                                                <span className="font-comic-display text-sm sm:text-base font-black uppercase text-white">
                                                    {meta.label}
                                                </span>
                                                {active && (
                                                    <Shield className="h-4 w-4 text-amber-300" />
                                                )}
                                            </div>
                                            <p className="mt-1 text-[11px] text-zinc-300 leading-snug">
                                                {meta.ruleSummary}
                                            </p>
                                        </button>
                                    );
                                })}
                            </div>
                        </section>

                        {/* Collection de Cartes */}
                        <section className="surface-vault rounded-2xl border border-white/12 p-4 sm:p-5 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <h2 className="font-comic-display text-base sm:text-lg font-extrabold uppercase text-white">
                                    2. Tes Cartes ({filteredCollection.length})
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
                                            className="w-36 sm:w-44 rounded-xl border border-white/10 bg-black/55 py-1.5 pl-8 pr-3 text-xs text-white placeholder-zinc-500 focus:border-[#ec1d24] focus:outline-none"
                                        />
                                    </div>

                                    <select
                                        aria-label="Coût d'Énergie"
                                        value={bracketFilter}
                                        onChange={(e) =>
                                            setBracketFilter(
                                                e.target
                                                    .value as EnergyBracketFilter
                                            )
                                        }
                                        className="rounded-xl border border-white/10 bg-black/60 px-2.5 py-1.5 text-xs font-bold text-sky-200 focus:outline-none"
                                    >
                                        <option value="all">Tous coûts ⚡</option>
                                        <option value="1-3">1–3 ⚡ (Début)</option>
                                        <option value="4-6">4–6 ⚡ (Milieu)</option>
                                        <option value="7-9">7–9 ⚡ (Fin)</option>
                                    </select>

                                    <select
                                        aria-label="Mot-clé"
                                        value={keywordFilter}
                                        onChange={(e) =>
                                            setKeywordFilter(
                                                e.target.value as
                                                    | 'all'
                                                    | BattleKeyword
                                            )
                                        }
                                        className="rounded-xl border border-white/10 bg-black/60 px-2.5 py-1.5 text-xs font-bold text-amber-200 focus:outline-none"
                                    >
                                        <option value="all">
                                            Tous mots-clés
                                        </option>
                                        <option value="rempart">Rempart</option>
                                        <option value="celerite">
                                            Célérité
                                        </option>
                                        <option value="deflagration">
                                            Déflagration
                                        </option>
                                        <option value="stratege">
                                            Stratège
                                        </option>
                                        <option value="armure">Armure</option>
                                    </select>

                                    <select
                                        aria-label="Entente"
                                        value={synergyFilter}
                                        onChange={(e) =>
                                            setSynergyFilter(
                                                e.target.value as
                                                    | 'all'
                                                    | SynergyId
                                            )
                                        }
                                        className="rounded-xl border border-white/10 bg-black/60 px-2.5 py-1.5 text-xs font-bold text-purple-200 focus:outline-none"
                                    >
                                        <option value="all">
                                            Toutes équipes
                                        </option>
                                        {SYNERGY_DEFINITIONS.map((s) => (
                                            <option key={s.id} value={s.id}>
                                                {s.name}
                                            </option>
                                        ))}
                                    </select>

                                    <select
                                        aria-label="Alignement"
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
                                            Compatibles
                                        </option>
                                        <option value="good">Good</option>
                                        <option value="neutral">Neutral</option>
                                        <option value="bad">Bad</option>
                                    </select>
                                </div>
                            </div>

                            {loading ? (
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                    {Array.from({ length: 8 }).map((_, i) => (
                                        <div
                                            key={i}
                                            className="aspect-[3/4] animate-pulse rounded-xl bg-white/[0.04]"
                                        />
                                    ))}
                                </div>
                            ) : filteredCollection.length === 0 ? (
                                <div className="rounded-xl border border-white/10 bg-black/35 py-12 text-center text-xs text-zinc-400">
                                    Aucune carte débloquée ne correspond à ces
                                    filtres.
                                </div>
                            ) : (
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                                    {filteredCollection.map(
                                        ({ card, quantity, stats }) => {
                                            const usedCopies =
                                                copiesInDeckMap.get(card.id) ||
                                                0;
                                            const maxAllowedForUser = Math.min(
                                                MAX_COPIES_PER_CARD,
                                                quantity
                                            );
                                            const check = canAddCardTo12Deck(
                                                deckCards,
                                                card,
                                                camp,
                                                quantity
                                            );
                                            const kw =
                                                KEYWORD_METADATA[stats.keyword];
                                            const img = resolveMarvelCardImage(
                                                card.id,
                                                card.image_url
                                            );
                                            const align = normalizeAlignment(
                                                card.alignment
                                            );

                                            return (
                                                <div
                                                    key={card.id}
                                                    className={`group relative flex flex-col overflow-hidden rounded-xl border bg-zinc-950 transition ${
                                                        usedCopies > 0
                                                            ? 'border-amber-400/75 shadow-[0_8px_20px_-8px_rgba(251,191,36,0.4)]'
                                                            : check.allowed
                                                            ? 'border-white/15 hover:border-sky-400/60'
                                                            : 'border-white/10 opacity-80'
                                                    }`}
                                                >
                                                    <div
                                                        onClick={() => {
                                                            if (check.allowed) {
                                                                handleAddCopy(
                                                                    card
                                                                );
                                                            }
                                                        }}
                                                        className={`relative aspect-[3/3.6] w-full overflow-hidden ${
                                                            check.allowed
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
                                                        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black via-black/75 to-transparent" />

                                                        {/* Cristal de Coût (1–9) */}
                                                        <div className="absolute left-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-gradient-to-b from-sky-400 to-blue-700 font-comic-display text-sm font-black text-white shadow">
                                                            {stats.cost}
                                                        </div>

                                                        {/* Quantité en deck / max possédé */}
                                                        <div className="absolute right-1.5 top-1.5 flex items-center gap-1">
                                                            <span className="rounded bg-black/80 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-300">
                                                                {usedCopies}/
                                                                {
                                                                    maxAllowedForUser
                                                                }
                                                            </span>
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
                                                                className="flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-zinc-300 hover:text-white cursor-pointer"
                                                            >
                                                                <Eye className="h-3 w-3" />
                                                            </button>
                                                        </div>

                                                        {/* Infos Carte */}
                                                        <div className="absolute inset-x-1.5 bottom-7 text-center">
                                                            <p className="truncate font-comic-display text-xs font-black uppercase text-white">
                                                                {card.name}
                                                            </p>
                                                            <span
                                                                title={
                                                                    kw.fullDesc
                                                                }
                                                                className={`mt-0.5 inline-block rounded border px-1.5 py-[1px] font-mono text-[8px] font-bold uppercase ${kw.badgeClass}`}
                                                            >
                                                                {kw.label}
                                                                {stats.keyword ===
                                                                'deflagration'
                                                                    ? ` (${stats.deflagrationDamage})`
                                                                    : ''}
                                                            </span>
                                                        </div>

                                                        {/* Gemmes ATK / Align / HP */}
                                                        <div className="absolute inset-x-1.5 bottom-1 flex items-center justify-between">
                                                            <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-400 px-1.5 py-0.5 font-comic-display text-xs font-black text-slate-950">
                                                                <Swords className="h-2.5 w-2.5" />
                                                                {stats.atk}
                                                            </span>
                                                            <span className="font-mono text-[8px] font-bold uppercase text-zinc-400">
                                                                {align}
                                                            </span>
                                                            <span className="inline-flex items-center gap-0.5 rounded-full bg-[#ec1d24] px-1.5 py-0.5 font-comic-display text-xs font-black text-white">
                                                                <Heart className="h-2.5 w-2.5" />
                                                                {stats.hp}
                                                            </span>
                                                        </div>
                                                    </div>

                                                    <div className="flex border-t border-white/10 bg-black/70">
                                                        {usedCopies > 0 && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    handleRemoveOneCopy(
                                                                        card.id
                                                                    )
                                                                }
                                                                className="px-2.5 py-1.5 text-red-300 hover:bg-red-500/20 cursor-pointer"
                                                                title="Retirer 1 copie"
                                                            >
                                                                <Minus className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            disabled={
                                                                !check.allowed
                                                            }
                                                            onClick={() =>
                                                                handleAddCopy(
                                                                    card
                                                                )
                                                            }
                                                            className={`flex-1 px-2 py-1.5 font-mono text-[10px] font-bold uppercase truncate transition ${
                                                                check.allowed
                                                                    ? 'text-zinc-200 hover:bg-[#ec1d24] hover:text-white cursor-pointer'
                                                                    : 'text-zinc-500 cursor-not-allowed'
                                                            }`}
                                                        >
                                                            {check.allowed
                                                                ? `+ Ajouter (${usedCopies}/${maxAllowedForUser})`
                                                                : check.reason}
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        }
                                    )}
                                </div>
                            )}
                        </section>
                    </div>

                    {/* =========================================================
                        COLONNE DROITE : DECK 12 CARTES, COURBE D'ÉNERGIE & SYNERGIES
                       ========================================================= */}
                    <aside className="surface-vault sticky top-20 rounded-2xl border border-white/15 p-5 space-y-4">
                        <div className="flex items-center justify-between">
                            <span className="font-comic-display text-lg font-black uppercase text-white">
                                Ton Deck ({deckCards.length}/{DECK_SIZE})
                            </span>
                            <span className="rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 py-0.5 font-mono text-xs font-bold text-sky-200">
                                Moy. {curve.averageCost} ⚡
                            </span>
                        </div>

                        <input
                            type="text"
                            maxLength={36}
                            value={deckName}
                            onChange={(e) => setDeckName(e.target.value)}
                            placeholder="Nom du deck…"
                            className="w-full rounded-xl border border-white/15 bg-black/55 px-3 py-2 text-xs font-bold text-white focus:border-[#ec1d24] focus:outline-none"
                        />

                        {/* COURBE DE COÛT D'ÉNERGIE (1–3, 4–6, 7–9) */}
                        <div className="rounded-xl border border-white/10 bg-black/45 p-3.5 space-y-2.5">
                            <div className="flex items-center justify-between">
                                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-300">
                                    <BarChart3 className="h-3.5 w-3.5 text-sky-400" />
                                    Courbe d’Énergie
                                </span>
                            </div>

                            <div className="grid grid-cols-3 gap-2 text-center">
                                {(
                                    [
                                        {
                                            label: '1–3 ⚡',
                                            sub: 'Début',
                                            val: curve.early1to3,
                                            color: 'from-sky-400 to-cyan-300',
                                        },
                                        {
                                            label: '4–6 ⚡',
                                            sub: 'Milieu',
                                            val: curve.mid4to6,
                                            color: 'from-amber-400 to-yellow-300',
                                        },
                                        {
                                            label: '7–9 ⚡',
                                            sub: 'Fin',
                                            val: curve.late7to9,
                                            color: 'from-purple-500 to-rose-400',
                                        },
                                    ] as const
                                ).map((b) => {
                                    const barPct = Math.min(
                                        100,
                                        Math.round((b.val / 8) * 100)
                                    );
                                    return (
                                        <div
                                            key={b.label}
                                            className="rounded-lg border border-white/8 bg-white/[0.02] p-2"
                                        >
                                            <div className="mx-auto flex h-14 w-6 items-end overflow-hidden rounded bg-zinc-900 p-0.5">
                                                <div
                                                    className={`w-full rounded-xs bg-gradient-to-t ${b.color} transition-all duration-300`}
                                                    style={{
                                                        height: `${Math.max(
                                                            b.val > 0 ? 14 : 0,
                                                            barPct
                                                        )}%`,
                                                    }}
                                                />
                                            </div>
                                            <p className="mt-1 font-mono text-xs font-black text-white">
                                                {b.val}
                                            </p>
                                            <p className="font-mono text-[9px] font-bold text-sky-300">
                                                {b.label}
                                            </p>
                                            <p className="text-[9px] text-zinc-500">
                                                {b.sub}
                                            </p>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* ENTENTES MARVEL DÉTECTÉES DANS LE DECK */}
                        <div className="space-y-1.5">
                            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                                Ententes Marvel du Deck
                            </span>
                            {synergyProgress.length === 0 ? (
                                <p className="rounded-lg border border-white/8 bg-black/35 px-3 py-2 text-[11px] text-zinc-500">
                                    Ajoute 2+ héros d’une même équipe Marvel
                                    pour débloquer leurs bonus de plateau.
                                </p>
                            ) : (
                                <div className="flex flex-wrap gap-1.5">
                                    {synergyProgress.map(
                                        ({
                                            definition,
                                            countInDeck,
                                            activeTier,
                                            nextTier,
                                        }) =>
                                            activeTier ? (
                                                <span
                                                    key={definition.id}
                                                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold ${definition.accentColor}`}
                                                >
                                                    <Sparkles className="h-3 w-3" />
                                                    {definition.name} (
                                                    {countInDeck}) •{' '}
                                                    {formatBoardBonusLabel(
                                                        activeTier.atkBonus,
                                                        activeTier.hpBonus
                                                    )}
                                                </span>
                                            ) : (
                                                <span
                                                    key={definition.id}
                                                    className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-0.5 font-mono text-[9px] text-zinc-400"
                                                >
                                                    {definition.name}{' '}
                                                    {countInDeck}/
                                                    {nextTier?.minCount ?? 2}
                                                </span>
                                            )
                                    )}
                                </div>
                            )}
                        </div>

                        {/* LISTE COMPACTE FAÇON HEARTHSTONE DES 12 CARTES */}
                        <div className="max-h-[300px] space-y-1.5 overflow-y-auto pr-1">
                            {groupedDeckRows.length === 0 ? (
                                <div className="rounded-xl border border-dashed border-white/15 py-8 text-center text-xs text-zinc-500">
                                    Clique sur tes cartes à gauche pour remplir
                                    les 12 emplacements.
                                </div>
                            ) : (
                                groupedDeckRows.map(({ card, count, stats }) => (
                                    <div
                                        key={card.id}
                                        onClick={() =>
                                            handleRemoveOneCopy(card.id)
                                        }
                                        title="Cliquer pour retirer 1 exemplaire"
                                        className="group flex items-center justify-between gap-2 rounded-lg border border-white/12 bg-black/55 hover:border-red-400/50 px-2.5 py-1.5 cursor-pointer transition"
                                    >
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-600 font-comic-display text-xs font-black text-white">
                                                {stats.cost}
                                            </span>
                                            <div className="min-w-0">
                                                <p className="truncate font-comic-display text-xs font-bold uppercase text-white">
                                                    {card.name}
                                                </p>
                                                <p className="font-mono text-[9px] text-zinc-400">
                                                    {stats.atk}/{stats.hp} •{' '}
                                                    {
                                                        KEYWORD_METADATA[
                                                            stats.keyword
                                                        ].label
                                                    }
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-1.5 shrink-0">
                                            {count > 1 && (
                                                <span className="rounded bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-black text-slate-950">
                                                    ×{count}
                                                </span>
                                            )}
                                            <Minus className="h-3.5 w-3.5 text-zinc-500 group-hover:text-red-400" />
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>

                        <button
                            id="save-12deck-btn"
                            type="button"
                            disabled={!validation.valid || saving}
                            onClick={() => void handleSaveDeck(false)}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-40 py-2.5 font-comic-display text-sm font-black uppercase tracking-wider text-slate-950 shadow-lg cursor-pointer"
                        >
                            <Save className="h-4 w-4" />
                            <span>
                                {saving
                                    ? 'Sauvegarde…'
                                    : `Sauvegarder (${deckCards.length}/12)`}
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
