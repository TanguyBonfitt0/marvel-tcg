'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { MARVEL_CATALOG } from '@/lib/marvel-catalog';
import {
    getCatalogCardsMemorySnapshot,
    primeCatalogCardsCache,
} from '@/lib/client-cache';
import {
    countCardOccurrences,
    DEMO_SELF_ID,
    DEMO_SELF_USERNAME,
    enrichTradeOffer,
    getDemoPlayersSnapshot,
    loadDemoCommunityState,
    notifyTradesUpdated,
    saveDemoCommunityState,
} from '@/lib/trade-helpers';
import { Navbar } from '@/components/ui/Navbar';
import { CardDetailModal } from '@/components/cards/CardDetailModal';
import { TradeCardTile } from '@/components/trades/TradeCardTile';
import { TradeComposerModal } from '@/components/trades/TradeComposerModal';
import {
    CardRarity,
    EnrichedTradeOffer,
    MarvelCard,
    PlayerProfile,
    PublicPlayerInventoryItem,
    PublicPlayerSummary,
    TradeOffer,
} from '@/types/tcg';
import {
    AlertCircle,
    AlertTriangle,
    ArrowLeftRight,
    Check,
    CheckCircle2,
    Clock,
    Globe,
    History,
    Inbox,
    Plus,
    Search,
    Send,
    Sparkles,
    Trash2,
    UserCheck,
    Users,
    XCircle,
} from 'lucide-react';

type TradeTab = 'market' | 'incoming' | 'outgoing' | 'history';

function formatRelativeDate(iso: string): string {
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.max(1, Math.floor(diffMs / 60000));
    if (mins < 60) return `il y a ${mins} min`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `il y a ${hours} h`;
    const days = Math.floor(hours / 24);
    return `il y a ${days} j`;
}

function buildDemoTradesView(): {
    pendingTrades: EnrichedTradeOffer[];
    historyTrades: EnrichedTradeOffer[];
    viewerInventory: PublicPlayerInventoryItem[];
    players: PublicPlayerSummary[];
} {
    const state = loadDemoCommunityState();
    const snap = getDemoPlayersSnapshot();
    const viewerMap = snap.viewerOwnedMap;

    const pendingTrades = state.trades
        .filter((t) => t.status === 'pending')
        .sort(
            (a, b) =>
                new Date(b.createdAt).getTime() -
                new Date(a.createdAt).getTime()
        )
        .map((t) => enrichTradeOffer(t, DEMO_SELF_ID, viewerMap));

    const historyTrades = state.trades
        .filter((t) => t.status !== 'pending')
        .sort(
            (a, b) =>
                new Date(b.resolvedAt || b.createdAt).getTime() -
                new Date(a.resolvedAt || a.createdAt).getTime()
        )
        .map((t) => enrichTradeOffer(t, DEMO_SELF_ID, viewerMap));

    return {
        pendingTrades,
        historyTrades,
        viewerInventory: state.viewerInventory,
        players: snap.players,
    };
}

export default function TradesPage() {
    const router = useRouter();
    const supabaseReady = isSupabaseConfigured();

    const initialDemo = useMemo(
        () => (supabaseReady ? null : buildDemoTradesView()),
        [supabaseReady]
    );

    const [viewerId, setViewerId] = useState<string | null>(() =>
        supabaseReady ? null : DEMO_SELF_ID
    );
    const [viewerProfile, setViewerProfile] = useState<PlayerProfile | null>(
        null
    );
    const [viewerInventory, setViewerInventory] = useState<
        PublicPlayerInventoryItem[]
    >(() => (supabaseReady ? [] : initialDemo?.viewerInventory || []));
    const [availablePlayers, setAvailablePlayers] = useState<
        PublicPlayerSummary[]
    >(() => (supabaseReady ? [] : initialDemo?.players || []));
    const [catalogCards, setCatalogCards] = useState<MarvelCard[]>(() =>
        supabaseReady ? [] : MARVEL_CATALOG
    );
    const [serviceRoleMissing, setServiceRoleMissing] = useState(false);

    const [pendingTrades, setPendingTrades] = useState<EnrichedTradeOffer[]>(
        () => (supabaseReady ? [] : initialDemo?.pendingTrades || [])
    );
    const [historyTrades, setHistoryTrades] = useState<EnrichedTradeOffer[]>(
        () => (supabaseReady ? [] : initialDemo?.historyTrades || [])
    );
    const [loading, setLoading] = useState<boolean>(supabaseReady);

    const [activeTab, setActiveTab] = useState<TradeTab>('market');
    const [searchQuery, setSearchQuery] = useState('');
    const [rarityFilter, setRarityFilter] = useState<'all' | CardRarity>('all');
    const [onlyAcceptable, setOnlyAcceptable] = useState(false);
    const [onlyGivesNewCard, setOnlyGivesNewCard] = useState(false);

    const [processingTradeId, setProcessingTradeId] = useState<string | null>(
        null
    );
    const [feedback, setFeedback] = useState<{
        type: 'success' | 'error';
        text: string;
    } | null>(null);

    const [zoomedCard, setZoomedCard] = useState<MarvelCard | null>(null);
    const [authRequired, setAuthRequired] = useState(false);
    const [composerSession, setComposerSession] = useState<{
        open: boolean;
        key: number;
    }>({ open: false, key: 0 });

    const viewerOwnedMap = useMemo(() => {
        const m = new Map<number, number>();
        for (const item of viewerInventory) {
            if (item.quantity > 0) m.set(item.cardId, item.quantity);
        }
        return m;
    }, [viewerInventory]);

    const fetchRemoteTrades = useCallback(async () => {
        try {
            const cachedCatalog = getCatalogCardsMemorySnapshot();
            if (cachedCatalog && cachedCatalog.length > 0) {
                setCatalogCards(cachedCatalog);
            }

            const tradesUrl = cachedCatalog
                ? '/api/trades?omitCatalog=1'
                : '/api/trades';

            const [tradesRes, playersRes] = await Promise.all([
                fetch(tradesUrl, { cache: 'no-store' }),
                fetch('/api/players?omitCatalog=1', { cache: 'no-store' }),
            ]);

            if (tradesRes.status === 401) {
                setAuthRequired(true);
                setViewerId(null);
                setViewerProfile(null);
                setViewerInventory([]);
                setPendingTrades([]);
                setHistoryTrades([]);
                setAvailablePlayers([]);
                return;
            }

            setAuthRequired(false);
            if (!tradesRes.ok) {
                return;
            }

            const tradesData = (await tradesRes.json()) as {
                configured?: boolean;
                serviceRoleMissing?: boolean;
                pendingTrades?: EnrichedTradeOffer[];
                historyTrades?: EnrichedTradeOffer[];
                catalogCards?: MarvelCard[];
                viewerId?: string | null;
                viewerProfile?: PlayerProfile | null;
                viewerInventory?: PublicPlayerInventoryItem[];
            };

            setServiceRoleMissing(Boolean(tradesData.serviceRoleMissing));
            if (tradesData.catalogCards && tradesData.catalogCards.length > 0) {
                primeCatalogCardsCache(tradesData.catalogCards);
                setCatalogCards(tradesData.catalogCards);
            }
            setViewerId(tradesData.viewerId ?? null);
            setViewerProfile(tradesData.viewerProfile ?? null);
            setViewerInventory(tradesData.viewerInventory || []);
            setPendingTrades(tradesData.pendingTrades || []);
            setHistoryTrades(tradesData.historyTrades || []);

            if (playersRes.ok) {
                const playersData = (await playersRes.json()) as {
                    players?: PublicPlayerSummary[];
                    catalogCards?: MarvelCard[];
                };
                setAvailablePlayers(playersData.players || []);
                if (
                    playersData.catalogCards &&
                    playersData.catalogCards.length > 0
                ) {
                    primeCatalogCardsCache(playersData.catalogCards);
                    setCatalogCards(playersData.catalogCards);
                }
            }
        } finally {
            setLoading(false);
        }
    }, []);

    const loadAllData = useCallback(async () => {
        if (!supabaseReady) {
            const demoView = buildDemoTradesView();
            setPendingTrades(demoView.pendingTrades);
            setHistoryTrades(demoView.historyTrades);
            setViewerInventory(demoView.viewerInventory);
            setAvailablePlayers(demoView.players);
            setLoading(false);
            return;
        }
        await fetchRemoteTrades();
    }, [supabaseReady, fetchRemoteTrades]);

    useEffect(() => {
        if (!supabaseReady) return;
        void fetchRemoteTrades();
    }, [supabaseReady, fetchRemoteTrades]);

    const marketOffers = useMemo(
        () => pendingTrades.filter((t) => t.receiverId === null),
        [pendingTrades]
    );

    const incomingDirectOffers = useMemo(
        () =>
            pendingTrades.filter(
                (t) => viewerId !== null && t.receiverId === viewerId
            ),
        [pendingTrades, viewerId]
    );

    const myOutgoingOffers = useMemo(
        () =>
            pendingTrades.filter(
                (t) => viewerId !== null && t.senderId === viewerId
            ),
        [pendingTrades, viewerId]
    );

    const displayedTrades = useMemo(() => {
        const source =
            activeTab === 'market'
                ? marketOffers
                : activeTab === 'incoming'
                ? incomingDirectOffers
                : activeTab === 'outgoing'
                ? myOutgoingOffers
                : historyTrades;

        const q = searchQuery.trim().toLowerCase();

        return source.filter((offer) => {
            if (activeTab === 'market' || activeTab === 'incoming') {
                if (onlyAcceptable && !offer.canViewerAccept) return false;
                if (
                    onlyGivesNewCard &&
                    !offer.offeredCards.some(
                        (c) => (viewerOwnedMap.get(c.id) || 0) === 0
                    )
                ) {
                    return false;
                }
            }

            if (rarityFilter !== 'all') {
                const hasRarity =
                    offer.offeredCards.some((c) => c.rarity === rarityFilter) ||
                    offer.requestedCards.some((c) => c.rarity === rarityFilter);
                if (!hasRarity) return false;
            }

            if (q) {
                const inUser =
                    offer.senderUsername.toLowerCase().includes(q) ||
                    (offer.receiverUsername || '').toLowerCase().includes(q);
                const inCards =
                    offer.offeredCards.some((c) =>
                        c.name.toLowerCase().includes(q)
                    ) ||
                    offer.requestedCards.some((c) =>
                        c.name.toLowerCase().includes(q)
                    );
                if (!inUser && !inCards) return false;
            }

            return true;
        });
    }, [
        activeTab,
        marketOffers,
        incomingDirectOffers,
        myOutgoingOffers,
        historyTrades,
        onlyAcceptable,
        onlyGivesNewCard,
        rarityFilter,
        searchQuery,
        viewerOwnedMap,
    ]);

    function handleOpenComposer() {
        if (supabaseReady && !viewerId) {
            router.push('/login');
            return;
        }
        setFeedback(null);
        setComposerSession((prev) => ({ open: true, key: prev.key + 1 }));
    }

    async function handleCreateOffer(payload: {
        offeredCardIds: number[];
        requestedCardIds: number[];
        receiverId: string | null;
        receiverUsername: string | null;
        message: string;
    }) {
        if (!supabaseReady) {
            const state = loadDemoCommunityState();
            const newOffer: TradeOffer = {
                id: `demo-trade-${Date.now()}`,
                senderId: DEMO_SELF_ID,
                senderUsername: DEMO_SELF_USERNAME,
                receiverId: payload.receiverId,
                receiverUsername: payload.receiverUsername,
                offeredCardIds: payload.offeredCardIds,
                requestedCardIds: payload.requestedCardIds,
                message: payload.message || null,
                status: 'pending',
                createdAt: new Date().toISOString(),
                resolvedAt: null,
                acceptedById: null,
                acceptedByUsername: null,
            };
            state.trades = [newOffer, ...state.trades];
            saveDemoCommunityState(state);
            await loadAllData();
            setActiveTab(payload.receiverId ? 'outgoing' : 'market');
            setFeedback({
                type: 'success',
                text: payload.receiverUsername
                    ? `Proposition directe envoyée à ${payload.receiverUsername} !`
                    : 'Ton annonce est en ligne sur le Marché Global !',
            });
            return;
        }

        const res = await fetch('/api/trades', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
            throw new Error(data.error || 'Impossible de créer l’offre.');
        }

        notifyTradesUpdated();
        await loadAllData();
        setActiveTab(payload.receiverId ? 'outgoing' : 'market');
        setFeedback({
            type: 'success',
            text: payload.receiverUsername
                ? `Proposition directe envoyée à ${payload.receiverUsername} !`
                : 'Ton annonce est en ligne sur le Marché Global !',
        });
    }

    async function handleTradeAction(
        offer: EnrichedTradeOffer,
        action: 'accept' | 'decline' | 'cancel'
    ) {
        if (supabaseReady && !viewerId) {
            router.push('/login');
            return;
        }

        setFeedback(null);
        setProcessingTradeId(offer.id);

        try {
            if (!supabaseReady) {
                const state = loadDemoCommunityState();
                const idx = state.trades.findIndex((t) => t.id === offer.id);
                if (idx === -1) {
                    throw new Error('Offre introuvable.');
                }

                const nowIso = new Date().toISOString();
                if (action === 'cancel' || action === 'decline') {
                    state.trades[idx] = {
                        ...state.trades[idx],
                        status: action === 'cancel' ? 'cancelled' : 'declined',
                        resolvedAt: nowIso,
                    };
                    saveDemoCommunityState(state);
                    await loadAllData();
                    setFeedback({
                        type: 'success',
                        text:
                            action === 'cancel'
                                ? 'Ton offre a bien été annulée.'
                                : 'Offre déclinée.',
                    });
                    return;
                }

                // Simulation complète du transfert de cartes en mode aperçu
                const viewerMap = new Map<number, number>();
                for (const item of state.viewerInventory) {
                    viewerMap.set(item.cardId, item.quantity);
                }

                const reqCounts = countCardOccurrences(offer.requestedCardIds);
                for (const [cid, qty] of reqCounts.entries()) {
                    if ((viewerMap.get(cid) || 0) < qty) {
                        throw new Error(
                            'Tu ne possèdes pas toutes les cartes demandées.'
                        );
                    }
                }

                for (const [cid, qty] of reqCounts.entries()) {
                    viewerMap.set(cid, (viewerMap.get(cid) || 0) - qty);
                }
                for (const cid of offer.offeredCardIds) {
                    viewerMap.set(cid, (viewerMap.get(cid) || 0) + 1);
                }

                state.viewerInventory = Array.from(viewerMap.entries())
                    .filter(([, q]) => q > 0)
                    .map(([cardId, quantity]) => ({ cardId, quantity }));

                const senderPlayer = state.otherPlayers.find(
                    (p) => p.id === offer.senderId
                );
                if (senderPlayer) {
                    const sMap = new Map<number, number>();
                    for (const item of senderPlayer.inventory) {
                        sMap.set(item.cardId, item.quantity);
                    }
                    for (const cid of offer.offeredCardIds) {
                        sMap.set(cid, Math.max(0, (sMap.get(cid) || 0) - 1));
                    }
                    for (const cid of offer.requestedCardIds) {
                        sMap.set(cid, (sMap.get(cid) || 0) + 1);
                    }
                    senderPlayer.inventory = Array.from(sMap.entries())
                        .filter(([, q]) => q > 0)
                        .map(([cardId, quantity]) => ({ cardId, quantity }));
                }

                state.trades[idx] = {
                    ...state.trades[idx],
                    status: 'accepted',
                    resolvedAt: nowIso,
                    acceptedById: DEMO_SELF_ID,
                    acceptedByUsername: DEMO_SELF_USERNAME,
                };

                saveDemoCommunityState(state);
                await loadAllData();
                setFeedback({
                    type: 'success',
                    text: `Échange validé avec ${offer.senderUsername} ! Les nouvelles cartes ont rejoint ton Album.`,
                });
                return;
            }

            const res = await fetch(`/api/trades/${offer.id}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action }),
            });
            const data = (await res.json()) as {
                error?: string;
                message?: string;
            };

            if (!res.ok) {
                throw new Error(data.error || 'Action impossible.');
            }

            notifyTradesUpdated();
            await loadAllData();
            setFeedback({
                type: 'success',
                text: data.message || 'Opération effectuée avec succès.',
            });
        } catch (err) {
            setFeedback({
                type: 'error',
                text:
                    err instanceof Error
                        ? err.message
                        : 'Une erreur est survenue.',
            });
        } finally {
            setProcessingTradeId(null);
        }
    }

    return (
        <div className="min-h-screen flex flex-col">
            <Navbar
                username={
                    viewerProfile?.username ??
                    (!supabaseReady ? DEMO_SELF_USERNAME : null)
                }
                credits={viewerProfile?.credits ?? (!supabaseReady ? 1250 : 0)}
                isLoggedIn={Boolean(viewerId)}
            />

            <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 space-y-7">
                {/* En-tête Centre d'Échanges */}
                <section className="surface-vault relative overflow-hidden rounded-2xl border-2 border-black p-6 sm:p-8 shadow-[6px_6px_0_#000000]">
                    <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#15803d] via-[#4ade80] to-[#a3e635]" />
                    <div
                        aria-hidden="true"
                        style={{
                            background:
                                'radial-gradient(circle, rgba(16,185,129,0.14) 0%, transparent 68%)',
                        }}
                        className="pointer-events-none absolute -left-24 -bottom-24 h-72 w-72 rounded-full"
                    />

                    <div className="relative flex flex-wrap items-center justify-between gap-6">
                        <div className="max-w-2xl space-y-2.5">
                            <div className="inline-flex items-center gap-2 -skew-x-6 rounded-sm border-2 border-black bg-[#a3e635] px-2.5 py-0.5 font-mono text-[11px] font-black uppercase tracking-widest text-black shadow-[2px_2px_0_#000]">
                                <ArrowLeftRight className="h-3.5 w-3.5" />
                                <span>BOURSE D’ÉCHANGES • DOOMSDAY</span>
                            </div>
                            <h1 className="font-comic-display italic text-3xl sm:text-4xl font-black uppercase tracking-wide text-white comic-text-outline">
                                Centre d’Échanges & Marché Global
                            </h1>
                            <p className="text-sm text-zinc-300 leading-relaxed">
                                Échange tes doublons contre les cartes qui
                                manquent à ton Album Collector : publie une
                                annonce ouverte à tous ou réponds aux offres
                                directes des autres joueurs.
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            <Link
                                href="/players"
                                className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-white/[0.05] hover:bg-white/[0.1] px-4 py-3 text-xs sm:text-sm font-bold text-zinc-100 transition"
                            >
                                <Users className="h-4 w-4 text-[#4ade80]" />
                                <span>Explorer les Joueurs</span>
                            </Link>

                            <button
                                id="create-trade-btn"
                                type="button"
                                onClick={handleOpenComposer}
                                className="inline-flex items-center gap-2 rounded-xl border-2 border-black bg-gradient-to-r from-[#15803d] to-[#16a34a] hover:from-[#16a34a] hover:to-[#22c55e] px-5 py-3 font-comic-display text-sm font-black uppercase tracking-wider text-white shadow-[4px_4px_0_#000000] transition cursor-pointer"
                            >
                                <Plus className="h-4 w-4" />
                                <span>Créer une Offre d’Échange</span>
                            </button>
                        </div>
                    </div>

                    {/* Onglets de navigation */}
                    <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
                        <div className="flex flex-wrap gap-2">
                            <button
                                type="button"
                                onClick={() => setActiveTab('market')}
                                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold transition cursor-pointer ${
                                    activeTab === 'market'
                                        ? 'bg-[#16a34a] text-white shadow-[0_4px_16px_rgba(34,197,94,0.35)]'
                                        : 'border border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/[0.08]'
                                }`}
                            >
                                <Globe className="h-4 w-4" />
                                <span>Marché Global</span>
                                <span className="rounded-full bg-black/35 px-2 py-0.5 font-mono text-[11px]">
                                    {marketOffers.length}
                                </span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setActiveTab('incoming')}
                                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold transition cursor-pointer ${
                                    activeTab === 'incoming'
                                        ? 'bg-[#a3e635] text-slate-950 shadow-[0_4px_16px_rgba(163,230,53,0.35)]'
                                        : 'border border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/[0.08]'
                                }`}
                            >
                                <Inbox className="h-4 w-4" />
                                <span>Offres Reçues</span>
                                <span
                                    className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-extrabold ${
                                        incomingDirectOffers.length > 0
                                            ? activeTab === 'incoming'
                                                ? 'bg-slate-950 text-[#a3e635]'
                                                : 'bg-[#16a34a] text-white'
                                            : 'bg-black/35 text-zinc-400'
                                    }`}
                                >
                                    {incomingDirectOffers.length}
                                </span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setActiveTab('outgoing')}
                                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold transition cursor-pointer ${
                                    activeTab === 'outgoing'
                                        ? 'bg-amber-400 text-slate-950 shadow-[0_4px_16px_rgba(251,191,36,0.35)]'
                                        : 'border border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/[0.08]'
                                }`}
                            >
                                <Send className="h-4 w-4" />
                                <span>Mes Offres</span>
                                <span className="rounded-full bg-black/30 px-2 py-0.5 font-mono text-[11px]">
                                    {myOutgoingOffers.length}
                                </span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setActiveTab('history')}
                                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold transition cursor-pointer ${
                                    activeTab === 'history'
                                        ? 'bg-white text-slate-950 shadow'
                                        : 'border border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/[0.08]'
                                }`}
                            >
                                <History className="h-4 w-4" />
                                <span>Historique</span>
                                <span className="rounded-full bg-black/25 px-2 py-0.5 font-mono text-[11px]">
                                    {historyTrades.length}
                                </span>
                            </button>
                        </div>

                        {/* Filtres rapides */}
                        <div className="flex flex-wrap items-center gap-2.5">
                            {(activeTab === 'market' ||
                                activeTab === 'incoming') && (
                                <>
                                    <label className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/25 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-200 cursor-pointer select-none">
                                        <input
                                            type="checkbox"
                                            checked={onlyAcceptable}
                                            onChange={(e) =>
                                                setOnlyAcceptable(
                                                    e.target.checked
                                                )
                                            }
                                            className="accent-sky-400 rounded"
                                        />
                                        <span>Acceptables immédiatement</span>
                                    </label>

                                    <label className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-200 cursor-pointer select-none">
                                        <input
                                            type="checkbox"
                                            checked={onlyGivesNewCard}
                                            onChange={(e) =>
                                                setOnlyGivesNewCard(
                                                    e.target.checked
                                                )
                                            }
                                            className="accent-emerald-400 rounded"
                                        />
                                        <Sparkles className="h-3 w-3 text-emerald-300" />
                                        <span>Nouvelles cartes</span>
                                    </label>
                                </>
                            )}

                            <div className="relative">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) =>
                                        setSearchQuery(e.target.value)
                                    }
                                    placeholder="Carte ou joueur…"
                                    className="w-44 sm:w-52 rounded-xl border border-white/10 bg-black/55 py-1.5 pl-8 pr-3 text-xs text-white placeholder-zinc-500 focus:border-[#22c55e]/60 focus:outline-none"
                                />
                            </div>

                            <select
                                aria-label="Filtrer par rareté"
                                value={rarityFilter}
                                onChange={(e) =>
                                    setRarityFilter(
                                        e.target.value as 'all' | CardRarity
                                    )
                                }
                                className="rounded-xl border border-white/10 bg-black/60 px-3 py-1.5 text-xs font-bold text-zinc-200 focus:outline-none"
                            >
                                <option value="all">Toutes raretés</option>
                                <option value="mythic">Mythique</option>
                                <option value="legendary">Légendaire</option>
                                <option value="epic">Épique</option>
                                <option value="rare">Rare</option>
                                <option value="common">Commune</option>
                            </select>
                        </div>
                    </div>
                </section>

                {serviceRoleMissing && (
                    <div className="flex items-start gap-3 rounded-xl border border-amber-400/45 bg-amber-950/50 px-4 py-3 text-xs sm:text-sm text-amber-200">
                        <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                        <div>
                            <p className="font-bold">
                                Clé serveur SUPABASE_SERVICE_ROLE_KEY absente sur cet hébergement
                            </p>
                            <p className="text-amber-200/85 mt-0.5">
                                Ajoute <code className="font-mono bg-black/40 px-1.5 py-0.5 rounded">SUPABASE_SERVICE_ROLE_KEY</code> dans les variables d’environnement serveur (ex: Vercel) pour activer le stockage et la validation sécurisée des échanges.
                            </p>
                        </div>
                    </div>
                )}

                {/* Message de retour d'action */}
                {feedback && (
                    <div
                        className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-semibold ${
                            feedback.type === 'success'
                                ? 'border-emerald-400/40 bg-emerald-950/40 text-emerald-200'
                                : 'border-red-400/40 bg-red-950/40 text-red-200'
                        }`}
                    >
                        {feedback.type === 'success' ? (
                            <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                        ) : (
                            <AlertCircle className="h-5 w-5 text-red-400 shrink-0" />
                        )}
                        <span>{feedback.text}</span>
                    </div>
                )}

                {/* Liste des Échanges */}
                {loading ? (
                    <div className="space-y-4">
                        {Array.from({ length: 3 }).map((_, idx) => (
                            <div
                                key={idx}
                                className="h-56 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]"
                            />
                        ))}
                    </div>
                ) : authRequired ? (
                    <div className="surface-vault rounded-2xl border-2 border-emerald-500/35 p-10 text-center space-y-4">
                        <ArrowLeftRight className="mx-auto h-10 w-10 text-[#4ade80]" />
                        <h2 className="font-comic-display text-2xl font-black uppercase tracking-wide text-white">
                            Connexion requise — Bourse S.H.I.E.L.D.
                        </h2>
                        <p className="mx-auto max-w-md text-xs sm:text-sm text-zinc-300">
                            Pour protéger la confidentialité des échanges et des
                            agents, l’accès au Marché Global et aux offres
                            directes est réservé aux joueurs connectés.
                        </p>
                        <Link
                            href="/login"
                            className="mt-2 inline-flex items-center gap-2 rounded-xl border-2 border-black bg-gradient-to-r from-[#15803d] to-[#22c55e] hover:brightness-110 px-6 py-3 font-comic-display text-sm font-black uppercase tracking-wider text-white shadow-[4px_4px_0_#000000] transition"
                        >
                            <span>Se connecter</span>
                        </Link>
                    </div>
                ) : displayedTrades.length === 0 ? (
                    <div className="surface-vault rounded-2xl border border-white/10 p-12 text-center space-y-3">
                        <ArrowLeftRight className="mx-auto h-9 w-9 text-zinc-500" />
                        <h2 className="font-comic-display text-xl font-bold uppercase text-white">
                            Aucune offre dans cet onglet
                        </h2>
                        <p className="mx-auto max-w-md text-xs sm:text-sm text-zinc-400">
                            {activeTab === 'incoming'
                                ? 'Tu n’as aucune proposition directe en attente pour le moment.'
                                : activeTab === 'outgoing'
                                ? 'Tu n’as aucune offre active en cours. Lance ton premier échange !'
                                : 'Publie une annonce sur le Marché Global ou ajuste tes filtres de recherche.'}
                        </p>
                        <button
                            type="button"
                            onClick={handleOpenComposer}
                            className="mt-2 inline-flex items-center gap-2 rounded-xl border-2 border-black bg-[#16a34a] hover:bg-[#22c55e] px-5 py-2.5 font-comic-display text-xs font-black uppercase tracking-wider text-white shadow-[3px_3px_0_#000000] transition cursor-pointer"
                        >
                            <Plus className="h-4 w-4" />
                            <span>Nouvelle Offre</span>
                        </button>
                    </div>
                ) : (
                    <section className="space-y-4">
                        {displayedTrades.map((offer) => {
                            const isMine =
                                viewerId !== null &&
                                offer.senderId === viewerId;
                            const isDirectToMe =
                                viewerId !== null &&
                                offer.receiverId === viewerId;
                            const busy = processingTradeId === offer.id;
                            const reqCounts = countCardOccurrences(
                                offer.requestedCardIds
                            );

                            return (
                                <article
                                    key={offer.id}
                                    className={`surface-vault relative overflow-hidden rounded-2xl border p-5 transition ${
                                        offer.canViewerAccept
                                            ? 'border-emerald-400/40 shadow-[0_14px_40px_-16px_rgba(16,185,129,0.28)]'
                                            : isDirectToMe
                                            ? 'border-sky-400/40'
                                            : 'border-white/12'
                                    }`}
                                >
                                    {/* En-tête de l'annonce */}
                                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
                                        <div className="flex flex-wrap items-center gap-2.5">
                                            <span
                                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                                                    offer.receiverId
                                                        ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                                                        : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                                                }`}
                                            >
                                                {offer.receiverId ? (
                                                    <>
                                                        <UserCheck className="h-3 w-3" />
                                                        Offre Directe
                                                    </>
                                                ) : (
                                                    <>
                                                        <Globe className="h-3 w-3" />
                                                        Marché Global
                                                    </>
                                                )}
                                            </span>

                                            <span className="text-sm font-bold text-white">
                                                Proposée par{' '}
                                                <span className="text-amber-300">
                                                    {offer.senderUsername}
                                                </span>
                                                {isMine && (
                                                    <span className="ml-1.5 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9px] uppercase text-zinc-300">
                                                        Toi
                                                    </span>
                                                )}
                                            </span>

                                            {offer.receiverUsername && (
                                                <span className="text-xs text-zinc-400">
                                                    → pour{' '}
                                                    <strong className="text-sky-300">
                                                        {offer.receiverUsername}
                                                    </strong>
                                                </span>
                                            )}

                                            {offer.message && (
                                                <span className="rounded-lg border border-white/10 bg-black/45 px-2.5 py-1 text-xs italic text-zinc-300">
                                                    « {offer.message} »
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-2 text-xs text-zinc-400">
                                            <Clock className="h-3.5 w-3.5" />
                                            <span>
                                                {formatRelativeDate(
                                                    offer.resolvedAt ||
                                                        offer.createdAt
                                                )}
                                            </span>

                                            {offer.status === 'accepted' && (
                                                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/45 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-emerald-300">
                                                    <Check className="h-3 w-3" />
                                                    Validé
                                                    {offer.acceptedByUsername
                                                        ? ` par ${offer.acceptedByUsername}`
                                                        : ''}
                                                </span>
                                            )}
                                            {offer.status === 'declined' && (
                                                <span className="inline-flex items-center gap-1 rounded-md border border-red-400/45 bg-red-500/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-red-300">
                                                    <XCircle className="h-3 w-3" />
                                                    Refusé
                                                </span>
                                            )}
                                            {offer.status === 'cancelled' && (
                                                <span className="inline-flex items-center gap-1 rounded-md border border-zinc-500/45 bg-zinc-700/25 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-zinc-300">
                                                    Annulé
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Plateau visuel Cartes Offertes ⇄ Cartes Demandées + Actions */}
                                    <div className="mt-4 grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr_auto] items-center gap-4">
                                        {/* Côté Offert */}
                                        <div className="rounded-xl border border-white/8 bg-black/35 p-3">
                                            <p className="mb-2.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300">
                                                {isMine
                                                    ? 'Tu cèdes'
                                                    : `${offer.senderUsername} propose`}{' '}
                                                ({offer.offeredCards.length})
                                            </p>
                                            <div className="flex flex-wrap items-center gap-2.5">
                                                {offer.offeredCards.map(
                                                    (card, i) => {
                                                        const myQty =
                                                            viewerOwnedMap.get(
                                                                card.id
                                                            ) || 0;
                                                        return (
                                                            <TradeCardTile
                                                                key={`${offer.id}-off-${card.id}-${i}`}
                                                                card={card}
                                                                onInspect={(
                                                                    c
                                                                ) =>
                                                                    setZoomedCard(
                                                                        c
                                                                    )
                                                                }
                                                                statusTag={
                                                                    !isMine
                                                                        ? myQty ===
                                                                          0
                                                                            ? {
                                                                                  label: 'NOUVELLE',
                                                                                  tone: 'emerald',
                                                                              }
                                                                            : {
                                                                                  label: `Possédée ×${myQty}`,
                                                                                  tone: 'zinc',
                                                                              }
                                                                        : null
                                                                }
                                                            />
                                                        );
                                                    }
                                                )}
                                            </div>
                                        </div>

                                        {/* Flèche centrale */}
                                        <div className="flex lg:flex-col items-center justify-center gap-1.5 py-1">
                                            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-emerald-400/45 bg-emerald-500/15 text-[#4ade80]">
                                                <ArrowLeftRight className="h-4 w-4" />
                                            </div>
                                            <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-zinc-500">
                                                CONTRE
                                            </span>
                                        </div>

                                        {/* Côté Demandé */}
                                        <div className="rounded-xl border border-white/8 bg-black/35 p-3">
                                            <p className="mb-2.5 font-mono text-[10px] font-bold uppercase tracking-wider text-sky-300">
                                                {isMine
                                                    ? 'Tu reçois'
                                                    : 'En échange de'}{' '}
                                                ({offer.requestedCards.length})
                                            </p>
                                            <div className="flex flex-wrap items-center gap-2.5">
                                                {offer.requestedCards.map(
                                                    (card, i) => {
                                                        const myQty =
                                                            viewerOwnedMap.get(
                                                                card.id
                                                            ) || 0;
                                                        const needed =
                                                            reqCounts.get(
                                                                card.id
                                                            ) || 1;
                                                        const hasEnough =
                                                            myQty >= needed;
                                                        return (
                                                            <TradeCardTile
                                                                key={`${offer.id}-req-${card.id}-${i}`}
                                                                card={card}
                                                                onInspect={(
                                                                    c
                                                                ) =>
                                                                    setZoomedCard(
                                                                        c
                                                                    )
                                                                }
                                                                statusTag={
                                                                    !isMine &&
                                                                    offer.status ===
                                                                        'pending'
                                                                        ? hasEnough
                                                                            ? {
                                                                                  label: `Dispo ×${myQty}`,
                                                                                  tone: 'sky',
                                                                              }
                                                                            : {
                                                                                  label: 'Manquante',
                                                                                  tone: 'red',
                                                                              }
                                                                        : isMine &&
                                                                          myQty ===
                                                                              0
                                                                        ? {
                                                                              label: 'NOUVELLE',
                                                                              tone: 'emerald',
                                                                          }
                                                                        : null
                                                                }
                                                            />
                                                        );
                                                    }
                                                )}
                                            </div>
                                        </div>

                                        {/* Colonne Actions */}
                                        {offer.status === 'pending' && (
                                            <div className="flex flex-row lg:flex-col items-stretch justify-end gap-2 lg:min-w-[185px]">
                                                {isMine ? (
                                                    <button
                                                        type="button"
                                                        disabled={busy}
                                                        onClick={() =>
                                                            void handleTradeAction(
                                                                offer,
                                                                'cancel'
                                                            )
                                                        }
                                                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-400/35 bg-red-500/15 hover:bg-red-500/25 px-4 py-2.5 text-xs font-bold text-red-200 transition cursor-pointer disabled:opacity-50"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                        <span>
                                                            {busy
                                                                ? 'Annulation…'
                                                                : 'Annuler l’offre'}
                                                        </span>
                                                    </button>
                                                ) : (
                                                    <>
                                                        <button
                                                            type="button"
                                                            disabled={
                                                                busy ||
                                                                (Boolean(
                                                                    viewerId
                                                                ) &&
                                                                    !offer.canViewerAccept)
                                                            }
                                                            onClick={() =>
                                                                void handleTradeAction(
                                                                    offer,
                                                                    'accept'
                                                                )
                                                            }
                                                            className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-3 font-comic-display text-xs sm:text-sm font-bold uppercase tracking-wider transition ${
                                                                !viewerId ||
                                                                offer.canViewerAccept
                                                                    ? 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 shadow-[0_6px_20px_rgba(16,185,129,0.35)] cursor-pointer'
                                                                    : 'border border-white/10 bg-white/[0.04] text-zinc-500 cursor-not-allowed'
                                                            }`}
                                                        >
                                                            <Check className="h-4 w-4" />
                                                            <span>
                                                                {busy
                                                                    ? 'Validation…'
                                                                    : !viewerId
                                                                    ? 'Se connecter'
                                                                    : offer.canViewerAccept
                                                                    ? 'Accepter l’Échange'
                                                                    : 'Carte(s) manquante(s)'}
                                                            </span>
                                                        </button>

                                                        {isDirectToMe && (
                                                            <button
                                                                type="button"
                                                                disabled={busy}
                                                                onClick={() =>
                                                                    void handleTradeAction(
                                                                        offer,
                                                                        'decline'
                                                                    )
                                                                }
                                                                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] hover:bg-red-500/20 hover:border-red-400/40 px-4 py-2 text-xs font-bold text-zinc-300 hover:text-red-200 transition cursor-pointer"
                                                            >
                                                                <XCircle className="h-3.5 w-3.5" />
                                                                <span>
                                                                    Refuser
                                                                </span>
                                                            </button>
                                                        )}
                                                    </>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </article>
                            );
                        })}
                    </section>
                )}
            </main>

            {/* Modale Inspection 3D d'une carte */}
            <CardDetailModal
                card={zoomedCard}
                quantity={
                    zoomedCard ? viewerOwnedMap.get(zoomedCard.id) || 1 : 1
                }
                onClose={() => setZoomedCard(null)}
            />

            {/* Modale Création d'Échange */}
            {composerSession.open && (
                <TradeComposerModal
                    key={composerSession.key}
                    onClose={() =>
                        setComposerSession((prev) => ({ ...prev, open: false }))
                    }
                    viewerInventory={viewerInventory}
                    catalogCards={catalogCards}
                    availablePlayers={availablePlayers}
                    onSubmitOffer={handleCreateOffer}
                />
            )}
        </div>
    );
}
