'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import {
    getCatalogCardsMemorySnapshot,
    primeCatalogCardsCache,
} from '@/lib/client-cache';
import {
    MARVEL_CATALOG,
    MARVEL_CARD_BY_ID,
    MARVEL_CATALOG_COUNT,
    resolveMarvelCardImage,
} from '@/lib/marvel-catalog';
import {
    DEMO_SELF_ID,
    DEMO_SELF_USERNAME,
    getDemoPlayersSnapshot,
    getPlayerShieldRank,
    loadDemoCommunityState,
    notifyTradesUpdated,
    saveDemoCommunityState,
} from '@/lib/trade-helpers';
import { RARITY_METADATA } from '@/services/tcg-config';
import { Navbar } from '@/components/ui/Navbar';
import {
    CARD_RARITY_THEME,
    computeCardOvr,
    MarvelCard,
} from '@/components/cards/MarvelCard';
import { CardDetailModal } from '@/components/cards/CardDetailModal';
import { ShowcaseLayoutDisplay } from '@/components/showcases/ShowcaseLayoutDisplay';
import { TradeComposerModal } from '@/components/trades/TradeComposerModal';
import {
    createInitialDemoShowcases,
    getDemoShowcasesForPlayer,
} from '@/lib/showcases-config';
import {
    CardRarity,
    MarvelCard as MarvelCardType,
    PlayerProfile,
    PublicPlayerDetail,
    PublicPlayerInventoryItem,
    PublicPlayerSummary,
    TradeOffer,
} from '@/types/tcg';
import {
    AlertTriangle,
    ArrowLeft,
    ArrowLeftRight,
    CheckCircle2,
    Crown,
    Eye,
    Layers,
    Search,
    Shield,
    Sparkles,
    Trophy,
    Users,
} from 'lucide-react';

type PlayerSortMode = 'completion' | 'useful' | 'highRarity' | 'duplicates';
type InspectorFilter = 'all' | 'duplicates' | 'missingForMe' | 'idealTrade';

export default function PlayersPage() {
    const router = useRouter();
    const supabaseReady = isSupabaseConfigured();

    const initialDemo = useMemo(
        () => (supabaseReady ? null : getDemoPlayersSnapshot()),
        [supabaseReady]
    );

    const [viewerProfile, setViewerProfile] = useState<PlayerProfile | null>(
        null
    );
    const [viewerId, setViewerId] = useState<string | null>(() =>
        supabaseReady ? null : DEMO_SELF_ID
    );
    const [viewerInventory, setViewerInventory] = useState<
        PublicPlayerInventoryItem[]
    >(() =>
        supabaseReady
            ? []
            : Array.from(initialDemo?.viewerOwnedMap.entries() || []).map(
                  ([cardId, quantity]) => ({ cardId, quantity })
              )
    );
    const [players, setPlayers] = useState<PublicPlayerSummary[]>(() =>
        supabaseReady
            ? []
            : (initialDemo?.players || []).map((p) => ({
                  ...p,
                  showcaseCount:
                      p.id === DEMO_SELF_ID
                          ? createInitialDemoShowcases().length
                          : getDemoShowcasesForPlayer(p.id).length,
              }))
    );

    useEffect(() => {
        if (supabaseReady) return;
        const timer = setTimeout(() => {
            setPlayers((prev) =>
                prev.map((p) =>
                    p.id === DEMO_SELF_ID
                        ? {
                              ...p,
                              showcaseCount: getDemoShowcasesForPlayer(p.id)
                                  .length,
                          }
                        : p
                )
            );
        }, 0);
        return () => clearTimeout(timer);
    }, [supabaseReady]);
    const [catalogCards, setCatalogCards] = useState<MarvelCardType[]>(() =>
        supabaseReady ? [] : MARVEL_CATALOG
    );
    const [serviceRoleMissing, setServiceRoleMissing] = useState(false);
    const [apiError, setApiError] = useState<string | null>(null);
    const [loading, setLoading] = useState<boolean>(supabaseReady);

    // Filtres annuaire
    const [searchQuery, setSearchQuery] = useState('');
    const [sortMode, setSortMode] = useState<PlayerSortMode>('completion');
    const [onlyWithUsefulDupes, setOnlyWithUsefulDupes] = useState(false);

    // Inspection d'un joueur précis
    const [inspectedPlayer, setInspectedPlayer] =
        useState<PublicPlayerDetail | null>(null);
    const [loadingPlayerAlbum, setLoadingPlayerAlbum] = useState(false);
    const [albumFilter, setAlbumFilter] = useState<InspectorFilter>('all');
    const [albumRarity, setAlbumRarity] = useState<'all' | CardRarity>('all');
    const [albumSearch, setAlbumSearch] = useState('');

    // Modale zoom 3D carte & Modale proposition d'échange
    const [zoomedCard, setZoomedCard] = useState<{
        card: MarvelCardType;
        quantity: number;
    } | null>(null);

    const [tradeModalState, setTradeModalState] = useState<{
        open: boolean;
        sessionKey: number;
        targetPlayer: PublicPlayerDetail | null;
        requestedCardId: number | null;
    }>({
        open: false,
        sessionKey: 0,
        targetPlayer: null,
        requestedCardId: null,
    });

    const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

    const cardById = useMemo(() => {
        const source =
            catalogCards.length > 0 ? catalogCards : MARVEL_CATALOG;
        const m = new Map<number, MarvelCardType>();
        for (const c of source) m.set(c.id, c);
        return m;
    }, [catalogCards]);

    const totalCatalogCount =
        catalogCards.length > 0 ? catalogCards.length : MARVEL_CATALOG_COUNT;

    const viewerOwnedMap = useMemo(() => {
        const m = new Map<number, number>();
        for (const item of viewerInventory) {
            if (item.quantity > 0) m.set(item.cardId, item.quantity);
        }
        return m;
    }, [viewerInventory]);

    const [authRequired, setAuthRequired] = useState(false);

    useEffect(() => {
        if (!supabaseReady) return;
        let cancelled = false;

        const cachedCatalog = getCatalogCardsMemorySnapshot();
        const playersUrl = cachedCatalog
            ? '/api/players?omitCatalog=1'
            : '/api/players';

        fetch(playersUrl, { cache: 'no-store' })
            .then(async (res) => {
                if (cancelled) return;
                if (res.status === 401) {
                    setAuthRequired(true);
                    setApiError(null);
                    setPlayers([]);
                    setViewerId(null);
                    setViewerProfile(null);
                    setViewerInventory([]);
                    return;
                }

                const data = (await res.json()) as {
                    configured?: boolean;
                    serviceRoleMissing?: boolean;
                    error?: string;
                    players?: PublicPlayerSummary[];
                    catalogCards?: MarvelCardType[];
                    viewerId?: string | null;
                    viewerProfile?: PlayerProfile | null;
                    viewerInventory?: PublicPlayerInventoryItem[];
                };
                if (cancelled) return;

                if (!res.ok) {
                    setApiError(
                        data.error || 'Impossible de charger les albums publics.'
                    );
                    return;
                }

                setAuthRequired(false);
                setApiError(null);
                setServiceRoleMissing(Boolean(data.serviceRoleMissing));
                if (data.catalogCards && data.catalogCards.length > 0) {
                    primeCatalogCardsCache(data.catalogCards);
                    setCatalogCards(data.catalogCards);
                } else if (cachedCatalog && cachedCatalog.length > 0) {
                    setCatalogCards(cachedCatalog);
                }
                setPlayers(data.players || []);
                setViewerId(data.viewerId ?? null);
                setViewerProfile(data.viewerProfile ?? null);
                setViewerInventory(data.viewerInventory || []);
            })
            .catch(() => {
                if (!cancelled) {
                    setApiError('Erreur réseau lors du chargement des joueurs.');
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [supabaseReady]);

    async function handleInspectPlayer(playerId: string) {
        setFeedbackBanner(null);
        setAlbumFilter('all');
        setAlbumRarity('all');
        setAlbumSearch('');

        if (!supabaseReady) {
            const snap = getDemoPlayersSnapshot();
            const detail = snap.getPlayerDetail(playerId);
            if (detail) {
                const demoShowcases = getDemoShowcasesForPlayer(playerId);
                setInspectedPlayer({
                    ...detail,
                    showcases: demoShowcases,
                    showcaseCount: demoShowcases.length,
                });
            }
            return;
        }

        setLoadingPlayerAlbum(true);
        try {
            const res = await fetch(
                `/api/players?playerId=${encodeURIComponent(playerId)}`,
                { cache: 'no-store' }
            );
            const data = (await res.json()) as {
                player?: PublicPlayerDetail;
                catalogCards?: MarvelCardType[];
            };
            if (res.ok && data.player) {
                if (data.catalogCards && data.catalogCards.length > 0) {
                    setCatalogCards(data.catalogCards);
                }
                setInspectedPlayer(data.player);
            }
        } finally {
            setLoadingPlayerAlbum(false);
        }
    }

    async function handleOpenTradeWithPlayer(
        playerSummaryOrDetail: PublicPlayerSummary | PublicPlayerDetail,
        preselectedCardId: number | null = null
    ) {
        if (supabaseReady && !viewerId) {
            router.push('/login');
            return;
        }

        let detail: PublicPlayerDetail | null = null;
        if ('inventory' in playerSummaryOrDetail) {
            detail = playerSummaryOrDetail;
        } else if (!supabaseReady) {
            detail = getDemoPlayersSnapshot().getPlayerDetail(
                playerSummaryOrDetail.id
            );
        } else {
            const res = await fetch(
                `/api/players?playerId=${encodeURIComponent(
                    playerSummaryOrDetail.id
                )}`,
                { cache: 'no-store' }
            );
            const data = (await res.json()) as {
                player?: PublicPlayerDetail;
                catalogCards?: MarvelCardType[];
            };
            if (data.catalogCards && data.catalogCards.length > 0) {
                setCatalogCards(data.catalogCards);
            }
            detail = data.player || null;
        }

        setTradeModalState((prev) => ({
            open: true,
            sessionKey: prev.sessionKey + 1,
            targetPlayer: detail,
            requestedCardId: preselectedCardId,
        }));
    }

    async function handleSubmitOffer(payload: {
        offeredCardIds: number[];
        requestedCardIds: number[];
        receiverId: string | null;
        receiverUsername: string | null;
        message: string;
    }) {
        if (!supabaseReady) {
            const state = loadDemoCommunityState();
            const newTrade: TradeOffer = {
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
            state.trades = [newTrade, ...state.trades];
            saveDemoCommunityState(state);
            setFeedbackBanner(
                payload.receiverUsername
                    ? `Proposition d’échange envoyée à ${payload.receiverUsername} !`
                    : 'Annonce publiée sur le Marché Global !'
            );
            return;
        }

        const res = await fetch('/api/trades', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
            throw new Error(data.error || 'Erreur lors de l’envoi de l’offre.');
        }

        notifyTradesUpdated();
        setFeedbackBanner(
            payload.receiverUsername
                ? `Proposition d’échange envoyée à ${payload.receiverUsername} !`
                : 'Annonce publiée sur le Marché Global !'
        );
    }

    const filteredPlayers = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return players
            .filter((p) => {
                if (q && !p.username.toLowerCase().includes(q)) return false;
                if (onlyWithUsefulDupes && p.usefulDuplicatesForViewer <= 0) {
                    return false;
                }
                return true;
            })
            .sort((a, b) => {
                if (sortMode === 'useful') {
                    if (
                        b.usefulDuplicatesForViewer !==
                        a.usefulDuplicatesForViewer
                    ) {
                        return (
                            b.usefulDuplicatesForViewer -
                            a.usefulDuplicatesForViewer
                        );
                    }
                } else if (sortMode === 'highRarity') {
                    const scoreB =
                        b.rarityCounts.mythic * 10 + b.rarityCounts.legendary;
                    const scoreA =
                        a.rarityCounts.mythic * 10 + a.rarityCounts.legendary;
                    if (scoreB !== scoreA) return scoreB - scoreA;
                } else if (sortMode === 'duplicates') {
                    if (b.duplicateCount !== a.duplicateCount) {
                        return b.duplicateCount - a.duplicateCount;
                    }
                }

                if (b.uniqueCount !== a.uniqueCount) {
                    return b.uniqueCount - a.uniqueCount;
                }
                return b.totalCards - a.totalCards;
            });
    }, [players, searchQuery, onlyWithUsefulDupes, sortMode]);

    const inspectedAlbumCards = useMemo(() => {
        if (!inspectedPlayer) return [];
        const q = albumSearch.trim().toLowerCase();
        const list: Array<{
            card: MarvelCardType;
            quantity: number;
            missingForViewer: boolean;
        }> = [];

        for (const item of inspectedPlayer.inventory) {
            if (item.quantity <= 0) continue;
            const card =
                cardById.get(item.cardId) ??
                MARVEL_CARD_BY_ID.get(item.cardId);
            if (!card) continue;

            const missingForViewer =
                !inspectedPlayer.isSelf &&
                (viewerOwnedMap.get(card.id) || 0) === 0;

            if (albumFilter === 'duplicates' && item.quantity < 2) continue;
            if (albumFilter === 'missingForMe' && !missingForViewer) continue;
            if (
                albumFilter === 'idealTrade' &&
                !(item.quantity >= 2 && missingForViewer)
            ) {
                continue;
            }
            if (albumRarity !== 'all' && card.rarity !== albumRarity) continue;
            if (
                q &&
                !card.name.toLowerCase().includes(q) &&
                !(card.full_name || '').toLowerCase().includes(q)
            ) {
                continue;
            }

            list.push({ card, quantity: item.quantity, missingForViewer });
        }

        return list.sort((a, b) => {
            const rDiff =
                RARITY_METADATA[b.card.rarity].rank -
                RARITY_METADATA[a.card.rarity].rank;
            if (rDiff !== 0) return rDiff;
            return computeCardOvr(b.card) - computeCardOvr(a.card);
        });
    }, [
        inspectedPlayer,
        cardById,
        albumFilter,
        albumRarity,
        albumSearch,
        viewerOwnedMap,
    ]);

    const albumRenderKey = `${inspectedPlayer?.id ?? ''}|${albumFilter}|${albumRarity}|${albumSearch.trim()}`;
    const [albumRenderBatch, setAlbumRenderBatch] = useState<{
        key: string;
        count: number;
    }>({ key: '', count: 40 });
    const albumLoadMoreRef = useRef<HTMLDivElement | null>(null);

    const effectiveAlbumLimit =
        albumRenderBatch.key === albumRenderKey ? albumRenderBatch.count : 40;
    const visibleInspectedAlbumCards = useMemo(
        () => inspectedAlbumCards.slice(0, effectiveAlbumLimit),
        [inspectedAlbumCards, effectiveAlbumLimit]
    );
    const hasMoreInspectedAlbumCards =
        effectiveAlbumLimit < inspectedAlbumCards.length;

    useEffect(() => {
        if (!hasMoreInspectedAlbumCards) return;
        const sentinel = albumLoadMoreRef.current;
        if (!sentinel || typeof IntersectionObserver === 'undefined') return;
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((e) => e.isIntersecting)) {
                    setAlbumRenderBatch((prev) => ({
                        key: albumRenderKey,
                        count:
                            (prev.key === albumRenderKey ? prev.count : 40) +
                            40,
                    }));
                }
            },
            { rootMargin: '500px 0px' }
        );
        observer.observe(sentinel);
        return () => observer.disconnect();
    }, [hasMoreInspectedAlbumCards, albumRenderKey]);

    const totalUsefulOpportunities = useMemo(
        () =>
            players.reduce(
                (acc, p) => acc + (p.isSelf ? 0 : p.usefulDuplicatesForViewer),
                0
            ),
        [players]
    );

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
                {serviceRoleMissing && (
                    <div className="flex items-start gap-3 rounded-xl border border-amber-400/45 bg-amber-950/50 px-4 py-3 text-xs sm:text-sm text-amber-200">
                        <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                        <div>
                            <p className="font-bold">
                                Clé serveur SUPABASE_SERVICE_ROLE_KEY absente sur cet hébergement
                            </p>
                            <p className="text-amber-200/85 mt-0.5">
                                Sans cette variable d’environnement serveur (ex: dans les réglages Vercel), les politiques RLS de Supabase masquent les cartes des autres joueurs. Ajoute <code className="font-mono bg-black/40 px-1.5 py-0.5 rounded">SUPABASE_SERVICE_ROLE_KEY</code> puis redéploie pour afficher 100% des collections publiques.
                            </p>
                        </div>
                    </div>
                )}

                {apiError && (
                    <div className="flex items-center gap-3 rounded-xl border border-red-400/45 bg-red-950/50 px-4 py-3 text-xs sm:text-sm text-red-200">
                        <AlertTriangle className="h-5 w-5 text-red-400 shrink-0" />
                        <span>{apiError}</span>
                    </div>
                )}

                {/* Bannière de confirmation d'offre envoyée */}
                {feedbackBanner && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-400/40 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-200 shadow-lg">
                        <div className="flex items-center gap-2.5">
                            <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                            <span className="font-semibold">
                                {feedbackBanner}
                            </span>
                        </div>
                        <Link
                            href="/trades"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/30 transition"
                        >
                            <span>Voir mes Échanges</span>
                            <ArrowLeftRight className="h-3.5 w-3.5" />
                        </Link>
                    </div>
                )}

                {/* =========================================================
                    VUE INSPECTION D'ALBUM D'UN JOUEUR
                   ========================================================= */}
                {inspectedPlayer ? (
                    <section className="space-y-6">
                        <div className="surface-vault relative overflow-hidden rounded-2xl border-2 border-black p-5 sm:p-6 shadow-[6px_6px_0_#000000]">
                            <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#15803d] via-[#4ade80] to-[#a3e635]" />

                            <div className="flex flex-wrap items-center justify-between gap-4">
                                <div className="space-y-2">
                                    <button
                                        type="button"
                                        onClick={() => setInspectedPlayer(null)}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-white/10 hover:text-white transition cursor-pointer"
                                    >
                                        <ArrowLeft className="h-3.5 w-3.5" />
                                        <span>Retour à l’annuaire des joueurs</span>
                                    </button>

                                    <div className="flex flex-wrap items-center gap-3 pt-1">
                                        <h1 className="font-comic-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-white">
                                            Album de {inspectedPlayer.username}
                                        </h1>
                                        <span
                                            className={`rounded-md border px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase ${
                                                getPlayerShieldRank(
                                                    inspectedPlayer.uniqueCount
                                                ).badgeClass
                                            }`}
                                        >
                                            {
                                                getPlayerShieldRank(
                                                    inspectedPlayer.uniqueCount
                                                ).title
                                            }
                                        </span>
                                    </div>

                                    <p className="text-xs sm:text-sm text-zinc-400">
                                        Progression :{' '}
                                        <strong className="text-white">
                                            {inspectedPlayer.uniqueCount} /{' '}
                                            {totalCatalogCount}
                                        </strong>{' '}
                                        cartes uniques •{' '}
                                        <strong className="text-amber-300">
                                            {inspectedPlayer.duplicateCount}{' '}
                                            doublon(s)
                                        </strong>
                                        {!inspectedPlayer.isSelf &&
                                            inspectedPlayer.usefulDuplicatesForViewer >
                                                0 && (
                                                <span className="ml-2 inline-flex items-center gap-1 text-emerald-300 font-semibold">
                                                    •{' '}
                                                    <Sparkles className="h-3.5 w-3.5" />
                                                    {
                                                        inspectedPlayer.usefulDuplicatesForViewer
                                                    }{' '}
                                                    doublon(s) absent(s) de ton
                                                    album
                                                </span>
                                            )}
                                    </p>
                                </div>

                                {!inspectedPlayer.isSelf ? (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            void handleOpenTradeWithPlayer(
                                                inspectedPlayer,
                                                null
                                            )
                                        }
                                        className="inline-flex items-center gap-2 rounded-xl border-2 border-black bg-gradient-to-r from-[#15803d] to-[#16a34a] hover:from-[#16a34a] hover:to-[#22c55e] px-5 py-3 font-comic-display text-sm font-black uppercase tracking-wider text-white shadow-[4px_4px_0_#000000] transition cursor-pointer"
                                    >
                                        <ArrowLeftRight className="h-4 w-4" />
                                        <span>
                                            Proposer un Échange à{' '}
                                            {inspectedPlayer.username}
                                        </span>
                                    </button>
                                ) : (
                                    <Link
                                        href="/collection?tab=vitrines"
                                        className="inline-flex items-center gap-2 rounded-xl border-2 border-black bg-gradient-to-r from-[#a3e635] to-[#4ade80] hover:brightness-110 px-5 py-3 font-comic-display text-sm font-black uppercase tracking-wider text-zinc-950 shadow-[4px_4px_0_#000000] transition"
                                    >
                                        <Sparkles className="h-4 w-4" />
                                        <span>Gérer mes Vitrines</span>
                                    </Link>
                                )}
                            </div>

                            {/* Barre de filtres de l'album inspecté */}
                            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                                <div className="flex flex-wrap gap-1.5">
                                    {(
                                        [
                                            {
                                                id: 'all',
                                                label: `Toutes (${inspectedPlayer.uniqueCount})`,
                                            },
                                            {
                                                id: 'duplicates',
                                                label: 'Ses Doublons (×2+)',
                                            },
                                            ...(!inspectedPlayer.isSelf
                                                ? [
                                                      {
                                                          id: 'missingForMe',
                                                          label: 'Manquantes chez moi',
                                                      },
                                                      {
                                                          id: 'idealTrade',
                                                          label: `Doublons idéaux (${inspectedPlayer.usefulDuplicatesForViewer})`,
                                                      },
                                                  ]
                                                : []),
                                        ] as Array<{
                                            id: InspectorFilter;
                                            label: string;
                                        }>
                                    ).map((tab) => (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            onClick={() =>
                                                setAlbumFilter(tab.id)
                                            }
                                            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                                                albumFilter === tab.id
                                                    ? 'bg-[#16a34a] text-white shadow'
                                                    : 'border border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/[0.08]'
                                            }`}
                                        >
                                            {tab.label}
                                        </button>
                                    ))}
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    <div className="relative">
                                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                                        <input
                                            type="text"
                                            value={albumSearch}
                                            onChange={(e) =>
                                                setAlbumSearch(e.target.value)
                                            }
                                            placeholder="Rechercher une carte…"
                                            className="rounded-lg border border-white/10 bg-black/50 py-1.5 pl-8 pr-3 text-xs text-white placeholder-zinc-500 focus:border-[#22c55e]/60 focus:outline-none"
                                        />
                                    </div>
                                    <select
                                        aria-label="Filtrer par rareté"
                                        value={albumRarity}
                                        onChange={(e) =>
                                            setAlbumRarity(
                                                e.target.value as
                                                    | 'all'
                                                    | CardRarity
                                            )
                                        }
                                        className="rounded-lg border border-white/10 bg-black/60 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 focus:outline-none"
                                    >
                                        <option value="all">
                                            Toutes raretés
                                        </option>
                                        <option value="mythic">Mythique</option>
                                        <option value="legendary">
                                            Légendaire
                                        </option>
                                        <option value="epic">Épique</option>
                                        <option value="rare">Rare</option>
                                        <option value="common">Commune</option>
                                    </select>
                                </div>
                            </div>
                        </div>

                        {/* Vitrines d'Exposition personnalisées de ce joueur */}
                        {inspectedPlayer.showcases &&
                            inspectedPlayer.showcases.length > 0 && (() => {
                                const playerOwnedMap = new Map(
                                    inspectedPlayer.inventory.map((i) => [
                                        i.cardId,
                                        i.quantity,
                                    ])
                                );
                                return (
                                    <div
                                        id="inspected-player-showcases"
                                        className="space-y-5"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <span className="doomsday-brick rounded-[3px] px-2 py-0.5 text-[10px]">
                                                    EXPOSITION
                                                </span>
                                                <h2 className="font-comic-display italic text-xl sm:text-2xl font-black uppercase tracking-wide text-white">
                                                    Vitrines de{' '}
                                                    {inspectedPlayer.username} (
                                                    {
                                                        inspectedPlayer
                                                            .showcases.length
                                                    }
                                                    )
                                                </h2>
                                            </div>
                                        </div>

                                        <div className="space-y-5">
                                            {inspectedPlayer.showcases.map(
                                                (sc) => (
                                                    <ShowcaseLayoutDisplay
                                                        key={sc.id}
                                                        showcase={sc}
                                                        cardById={cardById}
                                                        ownedMap={
                                                            playerOwnedMap
                                                        }
                                                        onInspectCard={(
                                                            card,
                                                            quantity
                                                        ) =>
                                                            setZoomedCard({
                                                                card,
                                                                quantity,
                                                            })
                                                        }
                                                    />
                                                )
                                            )}
                                        </div>
                                    </div>
                                );
                            })()}

                        {/* Grille des cartes Marvel débloquées par ce joueur */}
                        {inspectedAlbumCards.length === 0 ? (
                            <div className="surface-vault rounded-2xl border border-white/10 p-10 text-center text-sm text-zinc-400">
                                Aucune carte de {inspectedPlayer.username} ne
                                correspond à ces critères.
                            </div>
                        ) : (
                            <div className="space-y-6">
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
                                    {visibleInspectedAlbumCards.map(
                                        ({
                                            card,
                                            quantity,
                                            missingForViewer,
                                        }) => (
                                            <div
                                                key={card.id}
                                                className="flex flex-col gap-2"
                                            >
                                                <MarvelCard
                                                    card={card}
                                                    quantity={quantity}
                                                    onSelect={(c) =>
                                                        setZoomedCard({
                                                            card: c,
                                                            quantity,
                                                        })
                                                    }
                                                />

                                                {!inspectedPlayer.isSelf && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            void handleOpenTradeWithPlayer(
                                                                inspectedPlayer,
                                                                card.id
                                                            )
                                                        }
                                                        className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                                                            missingForViewer
                                                                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                                                                : 'border-white/10 bg-white/[0.04] text-zinc-200 hover:border-emerald-400/50 hover:bg-emerald-500/15 hover:text-white'
                                                        }`}
                                                    >
                                                        <ArrowLeftRight className="h-3.5 w-3.5" />
                                                        <span>
                                                            {missingForViewer
                                                                ? 'Me manque • Demander'
                                                                : 'Demander en échange'}
                                                        </span>
                                                    </button>
                                                )}
                                            </div>
                                        )
                                    )}
                                </div>

                                {hasMoreInspectedAlbumCards && (
                                    <div
                                        ref={albumLoadMoreRef}
                                        className="flex justify-center pt-2"
                                    >
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setAlbumRenderBatch((prev) => ({
                                                    key: albumRenderKey,
                                                    count:
                                                        (prev.key ===
                                                        albumRenderKey
                                                            ? prev.count
                                                            : 40) + 40,
                                                }))
                                            }
                                            className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-5 py-2.5 font-comic-display text-sm font-black uppercase tracking-wider text-emerald-200 transition cursor-pointer"
                                        >
                                            Afficher plus de cartes (
                                            {inspectedAlbumCards.length -
                                                visibleInspectedAlbumCards.length}{' '}
                                            restantes)
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </section>
                ) : (
                    /* =========================================================
                        VUE ANNUAIRE GLOBAL DES JOUEURS & CLASSEMENT
                       ========================================================= */
                    <>
                        {/* Bandeau Héro Annuaire */}
                        <section className="surface-vault relative overflow-hidden rounded-2xl border-2 border-black p-6 sm:p-8 shadow-[6px_6px_0_#000000]">
                            <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#15803d] via-[#4ade80] to-[#a3e635]" />
                            <div
                                aria-hidden="true"
                                style={{
                                    background:
                                        'radial-gradient(circle, rgba(16,185,129,0.18) 0%, transparent 68%)',
                                }}
                                className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full"
                            />

                            <div className="relative flex flex-wrap items-center justify-between gap-6">
                                <div className="max-w-2xl space-y-2.5">
                                    <div className="inline-flex items-center gap-2 -skew-x-6 rounded-sm border-2 border-black bg-[#a3e635] px-2.5 py-0.5 font-mono text-[11px] font-black uppercase tracking-widest text-black shadow-[2px_2px_0_#000]">
                                        <Users className="h-3.5 w-3.5" />
                                        <span>RÉSEAU D’AGENTS • DOOMSDAY</span>
                                    </div>
                                    <h1 className="font-comic-display italic text-3xl sm:text-4xl font-black uppercase tracking-wide text-white comic-text-outline">
                                        Collectionneurs & Classement Marvel
                                    </h1>
                                    <p className="text-sm text-zinc-300 leading-relaxed">
                                        Explore les albums des autres joueurs,
                                        repère immédiatement leurs doublons qui
                                        manquent à ta collection et propose-leur
                                        un échange direct en un clic.
                                    </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-3">
                                    <div className="rounded-xl border border-white/10 bg-black/45 px-4 py-3 text-center">
                                        <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                                            Agents actifs
                                        </p>
                                        <p className="font-comic-display text-2xl font-black text-white">
                                            {players.length}
                                        </p>
                                    </div>

                                    <div className="rounded-xl border border-emerald-400/30 bg-emerald-950/25 px-4 py-3 text-center">
                                        <p className="font-mono text-[10px] uppercase tracking-wider text-emerald-300/80">
                                            Doublons utiles repérés
                                        </p>
                                        <p className="font-comic-display text-2xl font-black text-emerald-300">
                                            {totalUsefulOpportunities}
                                        </p>
                                    </div>

                                    <Link
                                        href="/trades"
                                        className="inline-flex items-center gap-2 rounded-xl border-2 border-black bg-gradient-to-r from-[#15803d] to-[#16a34a] hover:from-[#16a34a] hover:to-[#22c55e] px-5 py-3.5 font-comic-display text-sm font-black uppercase tracking-wider text-white shadow-[4px_4px_0_#000000] transition"
                                    >
                                        <ArrowLeftRight className="h-4 w-4" />
                                        <span>Ouvrir le Centre d’Échanges</span>
                                    </Link>
                                </div>
                            </div>

                            {/* Barre de recherche & tri */}
                            <div className="relative mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                                <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0 sm:min-w-[240px]">
                                    <div className="relative flex-1 w-full sm:max-w-sm min-w-0 sm:min-w-[200px]">
                                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                                        <input
                                            type="text"
                                            value={searchQuery}
                                            onChange={(e) =>
                                                setSearchQuery(e.target.value)
                                            }
                                            placeholder="Rechercher un pseudo d’agent…"
                                            className="w-full rounded-xl border border-white/10 bg-black/55 py-2 pl-9 pr-3 text-xs sm:text-sm text-white placeholder-zinc-500 focus:border-[#22c55e]/60 focus:outline-none"
                                        />
                                    </div>

                                    <label className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-200 cursor-pointer select-none">
                                        <input
                                            type="checkbox"
                                            checked={onlyWithUsefulDupes}
                                            onChange={(e) =>
                                                setOnlyWithUsefulDupes(
                                                    e.target.checked
                                                )
                                            }
                                            className="accent-emerald-400 rounded"
                                        />
                                        <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
                                        <span>
                                            Ont des doublons qu’il me manque
                                        </span>
                                    </label>
                                </div>

                                <div className="flex items-center gap-2">
                                    <span className="font-mono text-[11px] uppercase text-zinc-400">
                                        Trier par :
                                    </span>
                                    <select
                                        aria-label="Trier les joueurs"
                                        value={sortMode}
                                        onChange={(e) =>
                                            setSortMode(
                                                e.target.value as PlayerSortMode
                                            )
                                        }
                                        className="rounded-xl border border-white/15 bg-black/65 px-3 py-2 text-xs font-bold text-white focus:border-[#22c55e] focus:outline-none"
                                    >
                                        <option value="completion">
                                            Progression d’Album
                                        </option>
                                        <option value="useful">
                                            Doublons utiles pour moi
                                        </option>
                                        <option value="highRarity">
                                            Mythiques & Légendaires
                                        </option>
                                        <option value="duplicates">
                                            Volume de doublons
                                        </option>
                                    </select>
                                </div>
                            </div>
                        </section>

                        {/* Liste des cartes Joueurs */}
                        {loading || loadingPlayerAlbum ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                                {Array.from({ length: 6 }).map((_, i) => (
                                    <div
                                        key={i}
                                        className="h-72 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]"
                                    />
                                ))}
                            </div>
                        ) : authRequired ? (
                            <div className="surface-vault rounded-2xl border-2 border-emerald-500/35 p-10 text-center space-y-4">
                                <Users className="mx-auto h-10 w-10 text-[#4ade80]" />
                                <h2 className="font-comic-display text-2xl font-black uppercase tracking-wide text-white">
                                    Accès réservé aux Agents connectés
                                </h2>
                                <p className="mx-auto max-w-md text-xs sm:text-sm text-zinc-300">
                                    Pour protéger la vie privée des joueurs et
                                    empêcher toute collecte automatisée, connecte-toi
                                    pour consulter l’annuaire des agents, leurs
                                    albums et leurs vitrines.
                                </p>
                                <Link
                                    href="/login"
                                    className="mt-2 inline-flex items-center gap-2 rounded-xl border-2 border-black bg-gradient-to-r from-[#15803d] to-[#22c55e] hover:brightness-110 px-6 py-3 font-comic-display text-sm font-black uppercase tracking-wider text-white shadow-[4px_4px_0_#000000] transition"
                                >
                                    <span>Se connecter</span>
                                </Link>
                            </div>
                        ) : filteredPlayers.length === 0 ? (
                            <div className="surface-vault rounded-2xl border border-white/10 p-12 text-center space-y-2">
                                <p className="font-comic-display text-lg font-bold text-white">
                                    Aucun agent trouvé
                                </p>
                                <p className="text-xs text-zinc-400">
                                    Modifie ta recherche ou désactive le filtre
                                    de doublons utiles.
                                </p>
                            </div>
                        ) : (
                            <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                                {filteredPlayers.map((player, index) => {
                                    const rankInfo = getPlayerShieldRank(
                                        player.uniqueCount
                                    );
                                    const completionPct = Math.min(
                                        100,
                                        Math.round(
                                            (player.uniqueCount /
                                                totalCatalogCount) *
                                                1000
                                        ) / 10
                                    );

                                    return (
                                        <article
                                            key={player.id}
                                            className={`surface-vault relative flex flex-col justify-between overflow-hidden rounded-2xl border p-5 transition duration-200 hover:-translate-y-0.5 ${
                                                player.isSelf
                                                    ? 'border-sky-400/45 shadow-[0_12px_35px_-12px_rgba(56,189,248,0.3)]'
                                                    : 'border-white/12 hover:border-white/25'
                                            }`}
                                        >
                                            {/* En-tête du joueur */}
                                            <div>
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <div
                                                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border font-comic-display text-sm font-black ${
                                                                index === 0
                                                                    ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
                                                                    : index === 1
                                                                    ? 'border-slate-300/50 bg-slate-400/15 text-slate-200'
                                                                    : index === 2
                                                                    ? 'border-orange-400/50 bg-orange-500/15 text-orange-300'
                                                                    : 'border-white/10 bg-white/[0.04] text-zinc-400'
                                                            }`}
                                                        >
                                                            {index === 0 ? (
                                                                <Trophy className="h-4 w-4" />
                                                            ) : (
                                                                `#${index + 1}`
                                                            )}
                                                        </div>

                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-2">
                                                                <h2 className="truncate font-comic-display text-lg font-extrabold tracking-wide text-white">
                                                                    {
                                                                        player.username
                                                                    }
                                                                </h2>
                                                                {player.isSelf && (
                                                                    <span className="rounded bg-sky-500/25 border border-sky-400/40 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-sky-200">
                                                                        TOI
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                                                <span
                                                                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${rankInfo.badgeClass}`}
                                                                >
                                                                    <Shield className="h-2.5 w-2.5" />
                                                                    {rankInfo.title}
                                                                </span>
                                                                {(player.showcaseCount ??
                                                                    0) > 0 && (
                                                                    <span className="inline-flex items-center gap-1 rounded border border-[#a3e635]/45 bg-[#a3e635]/15 px-1.5 py-0.5 font-mono text-[9px] font-extrabold uppercase text-[#bef264]">
                                                                        <Sparkles className="h-2.5 w-2.5" />
                                                                        {
                                                                            player.showcaseCount
                                                                        }{' '}
                                                                        vitrine
                                                                        {(player.showcaseCount ??
                                                                            0) >
                                                                        1
                                                                            ? 's'
                                                                            : ''}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {!player.isSelf &&
                                                        player.usefulDuplicatesForViewer >
                                                            0 && (
                                                            <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-400/45 bg-emerald-500/15 px-2 py-1 font-mono text-[10px] font-extrabold text-emerald-200">
                                                                <Sparkles className="h-3 w-3 text-emerald-300" />
                                                                +
                                                                {
                                                                    player.usefulDuplicatesForViewer
                                                                }{' '}
                                                                utile(s)
                                                            </span>
                                                        )}
                                                </div>

                                                {/* Barre de progression Album */}
                                                <div className="mt-4 space-y-1.5">
                                                    <div className="flex items-center justify-between text-xs">
                                                        <span className="text-zinc-400 flex items-center gap-1.5">
                                                            <Layers className="h-3.5 w-3.5 text-zinc-500" />
                                                            Album Marvel
                                                        </span>
                                                        <span className="font-mono font-bold text-white">
                                                            {player.uniqueCount}{' '}
                                                            /{' '}
                                                            {totalCatalogCount}{' '}
                                                            <span className="text-zinc-400">
                                                                ({completionPct}
                                                                %)
                                                            </span>
                                                        </span>
                                                    </div>
                                                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
                                                        <div
                                                            className="h-full rounded-full bg-gradient-to-r from-[#15803d] via-[#22c55e] to-[#a3e635] transition-all duration-500"
                                                            style={{
                                                                width: `${Math.max(
                                                                    3,
                                                                    completionPct
                                                                )}%`,
                                                            }}
                                                        />
                                                    </div>
                                                </div>

                                                {/* Compteurs de rareté + Doublons */}
                                                <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-white/8 bg-black/40 px-3 py-2 text-[11px]">
                                                    <div className="flex items-center gap-2.5 font-mono">
                                                        <span
                                                            title="Mythiques"
                                                            className="font-bold text-red-400"
                                                        >
                                                            M:
                                                            {
                                                                player
                                                                    .rarityCounts
                                                                    .mythic
                                                            }
                                                        </span>
                                                        <span
                                                            title="Légendaires"
                                                            className="font-bold text-amber-300"
                                                        >
                                                            L:
                                                            {
                                                                player
                                                                    .rarityCounts
                                                                    .legendary
                                                            }
                                                        </span>
                                                        <span
                                                            title="Épiques"
                                                            className="font-bold text-purple-300"
                                                        >
                                                            E:
                                                            {
                                                                player
                                                                    .rarityCounts
                                                                    .epic
                                                            }
                                                        </span>
                                                        <span
                                                            title="Rares"
                                                            className="font-bold text-sky-300"
                                                        >
                                                            R:
                                                            {
                                                                player
                                                                    .rarityCounts
                                                                    .rare
                                                            }
                                                        </span>
                                                    </div>
                                                    <span className="font-mono text-[10px] font-bold text-zinc-300">
                                                        {player.duplicateCount}{' '}
                                                        doublon(s)
                                                    </span>
                                                </div>

                                                {/* Vitrine Top 3 Cartes */}
                                                <div className="mt-4">
                                                    <p className="mb-2 flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                                                        <Crown className="h-3 w-3 text-amber-400" />
                                                        Meilleures cartes
                                                        débloquées
                                                    </p>
                                                    {player.showcaseCards
                                                        .length === 0 ? (
                                                        <div className="rounded-xl border border-dashed border-white/10 py-5 text-center text-xs text-zinc-500">
                                                            Aucun booster ouvert
                                                            pour le moment
                                                        </div>
                                                    ) : (
                                                        <div className="grid grid-cols-3 gap-2">
                                                            {player.showcaseCards.map(
                                                                (card) => {
                                                                    const img =
                                                                        resolveMarvelCardImage(
                                                                            card.id,
                                                                            card.image_url
                                                                        );
                                                                    const theme =
                                                                        CARD_RARITY_THEME[
                                                                            card
                                                                                .rarity
                                                                        ];
                                                                    return (
                                                                        <button
                                                                            key={
                                                                                card.id
                                                                            }
                                                                            type="button"
                                                                            onClick={() =>
                                                                                setZoomedCard(
                                                                                    {
                                                                                        card,
                                                                                        quantity: 1,
                                                                                    }
                                                                                )
                                                                            }
                                                                            className="group relative aspect-[3/4] overflow-hidden rounded-lg border border-white/15 bg-zinc-950 text-left transition hover:border-amber-400/60 cursor-pointer"
                                                                        >
                                                                            <Image
                                                                                src={
                                                                                    img
                                                                                }
                                                                                alt={
                                                                                    card.name
                                                                                }
                                                                                fill
                                                                                sizes="110px"
                                                                                unoptimized
                                                                                className="object-cover object-top transition-transform duration-300 group-hover:scale-105"
                                                                            />
                                                                            <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black via-black/60 to-transparent" />
                                                                            <div className="absolute inset-x-1.5 bottom-1">
                                                                                <p className="truncate font-comic-display text-[10px] font-bold text-white">
                                                                                    {
                                                                                        card.name
                                                                                    }
                                                                                </p>
                                                                                <span
                                                                                    className={`inline-block rounded border px-1 font-mono text-[7px] font-bold uppercase ${theme.badgeClass}`}
                                                                                >
                                                                                    {
                                                                                        theme.label
                                                                                    }
                                                                                </span>
                                                                            </div>
                                                                        </button>
                                                                    );
                                                                }
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Actions bas de carte joueur */}
                                            <div className="mt-5 flex items-center gap-2 pt-2 border-t border-white/10">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        void handleInspectPlayer(
                                                            player.id
                                                        )
                                                    }
                                                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] hover:bg-white/[0.1] px-3 py-2.5 text-xs font-bold text-white transition cursor-pointer"
                                                >
                                                    <Eye className="h-3.5 w-3.5 text-sky-400" />
                                                    <span>Voir son Album</span>
                                                </button>

                                                {!player.isSelf && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            void handleOpenTradeWithPlayer(
                                                                player,
                                                                null
                                                            )
                                                        }
                                                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-black bg-gradient-to-r from-[#15803d] to-[#16a34a] hover:from-[#16a34a] hover:to-[#22c55e] px-3 py-2.5 text-xs font-bold text-white shadow-[2.5px_2.5px_0_#000000] transition cursor-pointer"
                                                    >
                                                        <ArrowLeftRight className="h-3.5 w-3.5" />
                                                        <span>Échanger</span>
                                                    </button>
                                                )}
                                            </div>
                                        </article>
                                    );
                                })}
                            </section>
                        )}
                    </>
                )}
            </main>

            {/* Modale Inspection 3D d'une carte */}
            <CardDetailModal
                card={zoomedCard?.card ?? null}
                quantity={zoomedCard?.quantity ?? 1}
                onClose={() => setZoomedCard(null)}
            />

            {/* Modale Compositeur d'Échange */}
            {tradeModalState.open && (
                <TradeComposerModal
                    key={tradeModalState.sessionKey}
                    onClose={() =>
                        setTradeModalState((prev) => ({ ...prev, open: false }))
                    }
                    viewerInventory={viewerInventory}
                    catalogCards={catalogCards}
                    availablePlayers={players}
                    initialTargetPlayer={tradeModalState.targetPlayer}
                    initialRequestedCardId={tradeModalState.requestedCardId}
                    onSubmitOffer={handleSubmitOffer}
                />
            )}
        </div>
    );
}
