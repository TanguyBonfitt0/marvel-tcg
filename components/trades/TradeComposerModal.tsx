'use client';

import React, { useCallback, useMemo, useState } from 'react';
import Image from 'next/image';
import { MARVEL_CATALOG, MARVEL_CARD_BY_ID, resolveMarvelCardImage } from '@/lib/marvel-catalog';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { getDemoPlayersSnapshot } from '@/lib/trade-helpers';
import { RARITY_METADATA } from '@/services/tcg-config';
import { CARD_RARITY_THEME, computeCardOvr } from '@/components/cards/MarvelCard';
import { TradeCardTile } from '@/components/trades/TradeCardTile';
import {
    CardRarity,
    MarvelCard,
    PublicPlayerDetail,
    PublicPlayerInventoryItem,
    PublicPlayerSummary,
} from '@/types/tcg';
import {
    ArrowLeftRight,
    Globe,
    Plus,
    Search,
    Send,
    Sparkles,
    UserCheck,
    X,
} from 'lucide-react';

interface TradeComposerModalProps {
    onClose: () => void;
    viewerInventory: PublicPlayerInventoryItem[];
    catalogCards?: MarvelCard[];
    availablePlayers?: PublicPlayerSummary[];
    initialTargetPlayer?: PublicPlayerDetail | null;
    initialRequestedCardId?: number | null;
    onSubmitOffer: (payload: {
        offeredCardIds: number[];
        requestedCardIds: number[];
        receiverId: string | null;
        receiverUsername: string | null;
        message: string;
    }) => Promise<void>;
}

const MAX_SLOTS = 3;
const RARITY_FILTERS: Array<'all' | CardRarity> = [
    'all',
    'mythic',
    'legendary',
    'epic',
    'rare',
    'common',
];

export function TradeComposerModal({
    onClose,
    viewerInventory,
    catalogCards = [],
    availablePlayers = [],
    initialTargetPlayer = null,
    initialRequestedCardId = null,
    onSubmitOffer,
}: TradeComposerModalProps) {
    const supabaseReady = isSupabaseConfigured();

    const effectiveCatalog = useMemo(
        () => (catalogCards.length > 0 ? catalogCards : MARVEL_CATALOG),
        [catalogCards]
    );

    const catalogById = useMemo(() => {
        const m = new Map<number, MarvelCard>();
        for (const c of effectiveCatalog) m.set(c.id, c);
        return m;
    }, [effectiveCatalog]);

    const viewerOwnedMap = useMemo(() => {
        const m = new Map<number, number>();
        for (const item of viewerInventory) {
            if (item.quantity > 0) m.set(item.cardId, item.quantity);
        }
        return m;
    }, [viewerInventory]);

    const viewerHasDuplicates = useMemo(
        () => viewerInventory.some((i) => i.quantity > 1),
        [viewerInventory]
    );

    const [mode, setMode] = useState<'market' | 'direct'>(() =>
        initialTargetPlayer ? 'direct' : 'market'
    );
    const [selectedPlayerId, setSelectedPlayerId] = useState<string>(() =>
        initialTargetPlayer ? initialTargetPlayer.id : ''
    );
    const [targetDetail, setTargetDetail] = useState<PublicPlayerDetail | null>(
        () => initialTargetPlayer
    );
    const [loadingTarget, setLoadingTarget] = useState(false);

    const [offeredCardIds, setOfferedCardIds] = useState<number[]>([]);
    const [requestedCardIds, setRequestedCardIds] = useState<number[]>(() =>
        initialRequestedCardId &&
        (catalogById.has(initialRequestedCardId) ||
            MARVEL_CARD_BY_ID.has(initialRequestedCardId))
            ? [initialRequestedCardId]
            : []
    );
    const [message, setMessage] = useState('');

    // Filtres colonne gauche (Mes cartes)
    const [offerSearch, setOfferSearch] = useState('');
    const [offerRarity, setOfferRarity] = useState<'all' | CardRarity>('all');
    const [offerDuplicatesOnly, setOfferDuplicatesOnly] = useState<boolean>(
        () => viewerHasDuplicates
    );

    // Filtres colonne droite (Cartes demandées)
    const [requestSearch, setRequestSearch] = useState('');
    const [requestRarity, setRequestRarity] = useState<'all' | CardRarity>('all');
    const [requestMissingOnly, setRequestMissingOnly] = useState<boolean>(true);
    const [requestTargetDupesOnly, setRequestTargetDupesOnly] =
        useState<boolean>(false);

    // Onglet mobile
    const [mobileStep, setMobileStep] = useState<'offer' | 'request'>('offer');
    const [submitting, setSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const otherPlayers = useMemo(
        () => availablePlayers.filter((p) => !p.isSelf),
        [availablePlayers]
    );

    const loadPlayerInventory = useCallback(
        async (playerId: string) => {
            if (!playerId) {
                setTargetDetail(null);
                return;
            }
            if (initialTargetPlayer && initialTargetPlayer.id === playerId) {
                setTargetDetail(initialTargetPlayer);
                return;
            }

            if (!supabaseReady) {
                const snap = getDemoPlayersSnapshot();
                setTargetDetail(snap.getPlayerDetail(playerId));
                return;
            }

            setLoadingTarget(true);
            try {
                const res = await fetch(
                    `/api/players?playerId=${encodeURIComponent(playerId)}`
                );
                const data = (await res.json()) as {
                    player?: PublicPlayerDetail;
                };
                if (res.ok && data.player) {
                    setTargetDetail(data.player);
                }
            } finally {
                setLoadingTarget(false);
            }
        },
        [initialTargetPlayer, supabaseReady]
    );

    const selectedOfferCounts = useMemo(() => {
        const m = new Map<number, number>();
        for (const id of offeredCardIds) m.set(id, (m.get(id) || 0) + 1);
        return m;
    }, [offeredCardIds]);

    const selectedRequestCounts = useMemo(() => {
        const m = new Map<number, number>();
        for (const id of requestedCardIds) m.set(id, (m.get(id) || 0) + 1);
        return m;
    }, [requestedCardIds]);

    const filteredOfferPool = useMemo(() => {
        const q = offerSearch.trim().toLowerCase();
        const items: Array<{ card: MarvelCard; ownedQty: number }> = [];

        for (const entry of viewerInventory) {
            if (entry.quantity <= 0) continue;
            if (offerDuplicatesOnly && entry.quantity < 2) continue;

            const card =
                catalogById.get(entry.cardId) ??
                MARVEL_CARD_BY_ID.get(entry.cardId);
            if (!card) continue;
            if (offerRarity !== 'all' && card.rarity !== offerRarity) continue;
            if (
                q &&
                !card.name.toLowerCase().includes(q) &&
                !(card.full_name || '').toLowerCase().includes(q)
            ) {
                continue;
            }

            items.push({ card, ownedQty: entry.quantity });
        }

        return items.sort((a, b) => {
            const rDiff =
                RARITY_METADATA[b.card.rarity].rank -
                RARITY_METADATA[a.card.rarity].rank;
            if (rDiff !== 0) return rDiff;
            return b.ownedQty - a.ownedQty;
        });
    }, [
        viewerInventory,
        offerDuplicatesOnly,
        offerRarity,
        offerSearch,
        catalogById,
    ]);

    const targetOwnedMap = useMemo(() => {
        const m = new Map<number, number>();
        if (!targetDetail) return m;
        for (const item of targetDetail.inventory) {
            if (item.quantity > 0) m.set(item.cardId, item.quantity);
        }
        return m;
    }, [targetDetail]);

    const filteredRequestPool = useMemo(() => {
        const q = requestSearch.trim().toLowerCase();
        const baseCards: MarvelCard[] =
            mode === 'direct'
                ? targetDetail
                    ? targetDetail.inventory
                          .filter((i) => i.quantity > 0)
                          .map(
                              (i) =>
                                  catalogById.get(i.cardId) ??
                                  MARVEL_CARD_BY_ID.get(i.cardId)
                          )
                          .filter((c): c is MarvelCard => Boolean(c))
                    : []
                : effectiveCatalog;

        return baseCards
            .filter((card) => {
                if (requestRarity !== 'all' && card.rarity !== requestRarity) {
                    return false;
                }
                if (requestMissingOnly && (viewerOwnedMap.get(card.id) || 0) > 0) {
                    return false;
                }
                if (
                    mode === 'direct' &&
                    requestTargetDupesOnly &&
                    (targetOwnedMap.get(card.id) || 0) < 2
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
            .sort((a, b) => {
                const rDiff =
                    RARITY_METADATA[b.rarity].rank -
                    RARITY_METADATA[a.rarity].rank;
                if (rDiff !== 0) return rDiff;
                return computeCardOvr(b) - computeCardOvr(a);
            });
    }, [
        mode,
        targetDetail,
        effectiveCatalog,
        catalogById,
        requestRarity,
        requestMissingOnly,
        requestTargetDupesOnly,
        requestSearch,
        viewerOwnedMap,
        targetOwnedMap,
    ]);

    function handleAddOffered(cardId: number, ownedQty: number) {
        setErrorMsg(null);
        if (offeredCardIds.length >= MAX_SLOTS) {
            setErrorMsg(`Maximum ${MAX_SLOTS} cartes proposées par échange.`);
            return;
        }
        if (requestedCardIds.includes(cardId)) {
            setErrorMsg(
                'Cette carte est déjà dans les cartes demandées.'
            );
            return;
        }
        const already = selectedOfferCounts.get(cardId) || 0;
        if (already >= ownedQty) {
            setErrorMsg('Tu as déjà sélectionné tous tes exemplaires de cette carte.');
            return;
        }
        setOfferedCardIds((prev) => [...prev, cardId]);
    }

    function handleAddRequested(cardId: number) {
        setErrorMsg(null);
        if (requestedCardIds.length >= MAX_SLOTS) {
            setErrorMsg(`Maximum ${MAX_SLOTS} cartes demandées par échange.`);
            return;
        }
        if (offeredCardIds.includes(cardId)) {
            setErrorMsg('Cette carte est déjà dans tes cartes proposées.');
            return;
        }
        if (mode === 'direct' && targetDetail) {
            const targetQty = targetOwnedMap.get(cardId) || 0;
            const already = selectedRequestCounts.get(cardId) || 0;
            if (already >= targetQty) {
                setErrorMsg(
                    `${targetDetail.username} ne possède que ${targetQty} exemplaire(s) de cette carte.`
                );
                return;
            }
        }
        setRequestedCardIds((prev) => [...prev, cardId]);
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setErrorMsg(null);

        if (offeredCardIds.length === 0) {
            setErrorMsg('Sélectionne au moins 1 carte de ton album à proposer.');
            return;
        }
        if (requestedCardIds.length === 0) {
            setErrorMsg('Sélectionne au moins 1 carte souhaitée en échange.');
            return;
        }
        if (mode === 'direct' && !selectedPlayerId) {
            setErrorMsg('Choisis le joueur destinataire ou passe en Marché Global.');
            return;
        }

        const receiverUsername =
            mode === 'direct'
                ? targetDetail?.username ||
                  otherPlayers.find((p) => p.id === selectedPlayerId)?.username ||
                  'Agent'
                : null;

        setSubmitting(true);
        try {
            await onSubmitOffer({
                offeredCardIds,
                requestedCardIds,
                receiverId: mode === 'direct' ? selectedPlayerId : null,
                receiverUsername,
                message: message.trim(),
            });
            onClose();
        } catch (err) {
            setErrorMsg(
                err instanceof Error
                    ? err.message
                    : 'Impossible de créer l’offre d’échange.'
            );
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-5 backdrop-blur-md">
            <div className="surface-vault relative flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border-2 border-black bg-[#060f0a] shadow-[0_30px_90px_rgba(0,0,0,0.9)]">
                {/* Ligne supérieure Doomsday HUD */}
                <div className="h-[3px] w-full bg-gradient-to-r from-[#15803d] via-[#4ade80] to-[#a3e635]" />

                {/* En-tête */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-emerald-300">
                                <ArrowLeftRight className="h-3 w-3" />
                                TERMINAL D’ÉCHANGE • DOOMSDAY
                            </span>
                        </div>
                        <h2 className="mt-1 font-comic-display text-xl sm:text-2xl font-extrabold uppercase tracking-wide text-white">
                            Nouvelle Proposition d’Échange
                        </h2>
                    </div>

                    {/* Sélecteur de Mode : Marché Global vs Direct */}
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex rounded-xl border border-white/10 bg-black/50 p-1">
                            <button
                                type="button"
                                onClick={() => {
                                    setMode('market');
                                    setErrorMsg(null);
                                }}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                                    mode === 'market'
                                        ? 'bg-[#16a34a] text-white shadow'
                                        : 'text-zinc-400 hover:text-white'
                                }`}
                            >
                                <Globe className="h-3.5 w-3.5" />
                                Marché Global
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setMode('direct');
                                    const targetId =
                                        selectedPlayerId ||
                                        otherPlayers[0]?.id ||
                                        '';
                                    if (targetId && targetId !== selectedPlayerId) {
                                        setSelectedPlayerId(targetId);
                                    }
                                    if (targetId) {
                                        void loadPlayerInventory(targetId);
                                    }
                                    setRequestedCardIds([]);
                                    setErrorMsg(null);
                                }}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                                    mode === 'direct'
                                        ? 'bg-[#a3e635] text-slate-950 shadow'
                                        : 'text-zinc-400 hover:text-white'
                                }`}
                            >
                                <UserCheck className="h-3.5 w-3.5" />
                                Offre Directe Joueur
                            </button>
                        </div>

                        {mode === 'direct' && (
                            <select
                                aria-label="Joueur destinataire"
                                value={selectedPlayerId}
                                onChange={(e) => {
                                    const nextId = e.target.value;
                                    setSelectedPlayerId(nextId);
                                    setRequestedCardIds([]);
                                    void loadPlayerInventory(nextId);
                                }}
                                className="rounded-xl border border-emerald-400/40 bg-[#050d08] px-3 py-2 text-xs font-bold text-emerald-200 focus:border-emerald-400 focus:outline-none"
                            >
                                <option value="">Choisir un joueur…</option>
                                {initialTargetPlayer &&
                                    !otherPlayers.some(
                                        (p) => p.id === initialTargetPlayer.id
                                    ) && (
                                        <option value={initialTargetPlayer.id}>
                                            {initialTargetPlayer.username} (
                                            {initialTargetPlayer.uniqueCount}{' '}
                                            cartes)
                                        </option>
                                    )}
                                {otherPlayers.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.username} ({p.uniqueCount} cartes •{' '}
                                        {p.duplicateCount} doublons)
                                    </option>
                                ))}
                            </select>
                        )}

                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Fermer"
                            className="rounded-lg border border-white/10 bg-white/[0.04] p-2 text-zinc-400 hover:bg-white/10 hover:text-white transition cursor-pointer"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                {/* Plateau central Face-à-Face (1..3 cartes offertes ⇄ 1..3 cartes demandées) */}
                <div className="border-b border-white/10 bg-gradient-to-b from-white/[0.03] to-transparent px-5 py-3.5">
                    <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-4">
                        {/* Slots Offerts */}
                        <div className="rounded-xl border border-amber-400/20 bg-amber-950/10 p-3">
                            <div className="mb-2 flex items-center justify-between">
                                <span className="font-comic-display text-xs font-extrabold uppercase tracking-wider text-amber-300">
                                    Tu proposes ({offeredCardIds.length}/
                                    {MAX_SLOTS})
                                </span>
                                <span className="font-mono text-[10px] text-zinc-400">
                                    Retirées uniquement si accepté
                                </span>
                            </div>
                            <div className="flex min-h-[148px] items-center gap-2.5 overflow-x-auto">
                                {offeredCardIds.map((cid, idx) => {
                                    const card =
                                        catalogById.get(cid) ??
                                        MARVEL_CARD_BY_ID.get(cid);
                                    if (!card) return null;
                                    return (
                                        <TradeCardTile
                                            key={`offer-${cid}-${idx}`}
                                            card={card}
                                            compact
                                            onRemove={() =>
                                                setOfferedCardIds((prev) =>
                                                    prev.filter(
                                                        (_, i) => i !== idx
                                                    )
                                                )
                                            }
                                        />
                                    );
                                })}
                                {Array.from({
                                    length: Math.max(
                                        0,
                                        MAX_SLOTS - offeredCardIds.length
                                    ),
                                }).map((_, idx) => (
                                    <div
                                        key={`empty-offer-${idx}`}
                                        className="flex h-[142px] w-[104px] shrink-0 flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-white/[0.02] text-zinc-500"
                                    >
                                        <Plus className="h-4 w-4 mb-1 opacity-60" />
                                        <span className="font-mono text-[9px] uppercase">
                                            Slot libre
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Connecteur central */}
                        <div className="hidden md:flex flex-col items-center justify-center gap-1 px-1">
                            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-emerald-400/50 bg-emerald-500/15 text-[#4ade80] shadow-[0_0_20px_rgba(34,197,94,0.35)]">
                                <ArrowLeftRight className="h-5 w-5" />
                            </div>
                            <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-zinc-400">
                                CONTRE
                            </span>
                        </div>

                        {/* Slots Demandés */}
                        <div className="rounded-xl border border-sky-400/25 bg-sky-950/10 p-3">
                            <div className="mb-2 flex items-center justify-between">
                                <span className="font-comic-display text-xs font-extrabold uppercase tracking-wider text-sky-300">
                                    Tu demandes ({requestedCardIds.length}/
                                    {MAX_SLOTS})
                                </span>
                                <span className="font-mono text-[10px] text-zinc-400">
                                    {mode === 'direct' && targetDetail
                                        ? `Collection de ${targetDetail.username}`
                                        : `Catalogue Marvel (${effectiveCatalog.length} cartes)`}
                                </span>
                            </div>
                            <div className="flex min-h-[148px] items-center gap-2.5 overflow-x-auto">
                                {requestedCardIds.map((cid, idx) => {
                                    const card =
                                        catalogById.get(cid) ??
                                        MARVEL_CARD_BY_ID.get(cid);
                                    if (!card) return null;
                                    const isMissing =
                                        (viewerOwnedMap.get(cid) || 0) === 0;
                                    return (
                                        <TradeCardTile
                                            key={`req-${cid}-${idx}`}
                                            card={card}
                                            compact
                                            statusTag={
                                                isMissing
                                                    ? {
                                                          label: 'NOUVELLE',
                                                          tone: 'emerald',
                                                      }
                                                    : null
                                            }
                                            onRemove={() =>
                                                setRequestedCardIds((prev) =>
                                                    prev.filter(
                                                        (_, i) => i !== idx
                                                    )
                                                )
                                            }
                                        />
                                    );
                                })}
                                {Array.from({
                                    length: Math.max(
                                        0,
                                        MAX_SLOTS - requestedCardIds.length
                                    ),
                                }).map((_, idx) => (
                                    <div
                                        key={`empty-req-${idx}`}
                                        className="flex h-[142px] w-[104px] shrink-0 flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-white/[0.02] text-zinc-500"
                                    >
                                        <Plus className="h-4 w-4 mb-1 opacity-60" />
                                        <span className="font-mono text-[9px] uppercase">
                                            Slot libre
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Switch mobile entre les 2 colonnes */}
                <div className="flex lg:hidden border-b border-white/10 bg-black/40 p-2 gap-2">
                    <button
                        type="button"
                        onClick={() => setMobileStep('offer')}
                        className={`flex-1 rounded-lg py-2 text-xs font-bold uppercase ${
                            mobileStep === 'offer'
                                ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                                : 'text-zinc-400'
                        }`}
                    >
                        1. Ton Album ({offeredCardIds.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setMobileStep('request')}
                        className={`flex-1 rounded-lg py-2 text-xs font-bold uppercase ${
                            mobileStep === 'request'
                                ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                                : 'text-zinc-400'
                        }`}
                    >
                        2. Cartes souhaitées ({requestedCardIds.length})
                    </button>
                </div>

                {/* Double sélecteur de cartes */}
                <div className="grid flex-1 min-h-0 grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-white/10 overflow-hidden">
                    {/* COLONNE GAUCHE : TON INVENTAIRE */}
                    <div
                        className={`flex flex-col min-h-0 p-4 ${
                            mobileStep !== 'offer' ? 'hidden lg:flex' : 'flex'
                        }`}
                    >
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <h3 className="font-comic-display text-sm font-bold uppercase tracking-wider text-amber-200">
                                1. Choisis dans ton Album
                            </h3>
                            <label className="inline-flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={offerDuplicatesOnly}
                                    onChange={(e) =>
                                        setOfferDuplicatesOnly(e.target.checked)
                                    }
                                    className="accent-[#22c55e] rounded"
                                />
                                <span>Doublons uniquement (×2+)</span>
                            </label>
                        </div>

                        <div className="mb-2.5 flex flex-wrap items-center gap-2">
                            <div className="relative flex-1 min-w-[150px]">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                                <input
                                    type="text"
                                    value={offerSearch}
                                    onChange={(e) =>
                                        setOfferSearch(e.target.value)
                                    }
                                    placeholder="Filtrer tes cartes…"
                                    className="w-full rounded-lg border border-white/10 bg-black/50 py-1.5 pl-8 pr-3 text-xs text-white placeholder-zinc-500 focus:border-amber-400/50 focus:outline-none"
                                />
                            </div>
                            <div className="flex flex-wrap gap-1">
                                {RARITY_FILTERS.map((r) => (
                                    <button
                                        key={`offer-rar-${r}`}
                                        type="button"
                                        onClick={() => setOfferRarity(r)}
                                        className={`rounded-md px-2 py-1 font-mono text-[10px] font-bold uppercase transition cursor-pointer ${
                                            offerRarity === r
                                                ? 'bg-white/15 text-white border border-white/30'
                                                : 'bg-white/[0.03] text-zinc-400 hover:text-zinc-200'
                                        }`}
                                    >
                                        {r === 'all'
                                            ? 'Toutes'
                                            : RARITY_METADATA[r].label.slice(
                                                  0,
                                                  4
                                              )}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="flex-1 overflow-y-auto pr-1">
                            {filteredOfferPool.length === 0 ? (
                                <div className="flex h-40 flex-col items-center justify-center rounded-xl border border-white/5 bg-white/[0.02] p-4 text-center text-xs text-zinc-400">
                                    <p>Aucune carte ne correspond à ce filtre.</p>
                                    {offerDuplicatesOnly && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setOfferDuplicatesOnly(false)
                                            }
                                            className="mt-2 text-amber-300 underline cursor-pointer"
                                        >
                                            Afficher aussi mes cartes en ×1
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                                    {filteredOfferPool.map(
                                        ({ card, ownedQty }) => {
                                            const picked =
                                                selectedOfferCounts.get(
                                                    card.id
                                                ) || 0;
                                            const img = resolveMarvelCardImage(
                                                card.id,
                                                card.image_url
                                            );
                                            const theme =
                                                CARD_RARITY_THEME[card.rarity];
                                            return (
                                                <button
                                                    key={`pick-offer-${card.id}`}
                                                    type="button"
                                                    onClick={() =>
                                                        handleAddOffered(
                                                            card.id,
                                                            ownedQty
                                                        )
                                                    }
                                                    disabled={
                                                        picked >= ownedQty
                                                    }
                                                    className={`group relative overflow-hidden rounded-lg border text-left transition cursor-pointer ${
                                                        picked > 0
                                                            ? 'border-amber-400 ring-1 ring-amber-400/60'
                                                            : 'border-white/10 hover:border-white/35'
                                                    } ${
                                                        picked >= ownedQty
                                                            ? 'opacity-45 cursor-not-allowed'
                                                            : ''
                                                    }`}
                                                >
                                                    <div className="relative aspect-[3/4] w-full bg-zinc-950">
                                                        <Image
                                                            src={img}
                                                            alt={card.name}
                                                            fill
                                                            sizes="120px"
                                                            unoptimized
                                                            className="object-cover object-top"
                                                        />
                                                        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black via-black/60 to-transparent" />
                                                        <span className="absolute right-1 top-1 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-300">
                                                            ×{ownedQty}
                                                        </span>
                                                        {picked > 0 && (
                                                            <span className="absolute left-1 top-1 rounded bg-amber-400 px-1.5 py-0.5 font-mono text-[9px] font-black text-black">
                                                                +{picked}
                                                            </span>
                                                        )}
                                                        <div className="absolute inset-x-1.5 bottom-1">
                                                            <p className="truncate font-comic-display text-[11px] font-bold text-white">
                                                                {card.name}
                                                            </p>
                                                            <span
                                                                className={`inline-block rounded border px-1 font-mono text-[7px] font-bold uppercase ${theme.badgeClass}`}
                                                            >
                                                                {theme.label}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </button>
                                            );
                                        }
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* COLONNE DROITE : CARTES DEMANDÉES */}
                    <div
                        className={`flex flex-col min-h-0 p-4 ${
                            mobileStep !== 'request' ? 'hidden lg:flex' : 'flex'
                        }`}
                    >
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <h3 className="font-comic-display text-sm font-bold uppercase tracking-wider text-sky-200">
                                2. Choisis les cartes demandées
                            </h3>
                            <div className="flex flex-wrap items-center gap-3">
                                <label className="inline-flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer select-none">
                                    <input
                                        type="checkbox"
                                        checked={requestMissingOnly}
                                        onChange={(e) =>
                                            setRequestMissingOnly(
                                                e.target.checked
                                            )
                                        }
                                        className="accent-sky-400 rounded"
                                    />
                                    <span>Manquantes à mon album</span>
                                </label>
                                {mode === 'direct' && (
                                    <label className="inline-flex items-center gap-1.5 text-xs text-emerald-300 cursor-pointer select-none">
                                        <input
                                            type="checkbox"
                                            checked={requestTargetDupesOnly}
                                            onChange={(e) =>
                                                setRequestTargetDupesOnly(
                                                    e.target.checked
                                                )
                                            }
                                            className="accent-emerald-400 rounded"
                                        />
                                        <span>Ses doublons (×2+)</span>
                                    </label>
                                )}
                            </div>
                        </div>

                        <div className="mb-2.5 flex flex-wrap items-center gap-2">
                            <div className="relative flex-1 min-w-[150px]">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                                <input
                                    type="text"
                                    value={requestSearch}
                                    onChange={(e) =>
                                        setRequestSearch(e.target.value)
                                    }
                                    placeholder="Rechercher un héros Marvel…"
                                    className="w-full rounded-lg border border-white/10 bg-black/50 py-1.5 pl-8 pr-3 text-xs text-white placeholder-zinc-500 focus:border-sky-400/50 focus:outline-none"
                                />
                            </div>
                            <div className="flex flex-wrap gap-1">
                                {RARITY_FILTERS.map((r) => (
                                    <button
                                        key={`req-rar-${r}`}
                                        type="button"
                                        onClick={() => setRequestRarity(r)}
                                        className={`rounded-md px-2 py-1 font-mono text-[10px] font-bold uppercase transition cursor-pointer ${
                                            requestRarity === r
                                                ? 'bg-white/15 text-white border border-white/30'
                                                : 'bg-white/[0.03] text-zinc-400 hover:text-zinc-200'
                                        }`}
                                    >
                                        {r === 'all'
                                            ? 'Toutes'
                                            : RARITY_METADATA[r].label.slice(
                                                  0,
                                                  4
                                              )}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="flex-1 overflow-y-auto pr-1">
                            {loadingTarget ? (
                                <div className="flex h-40 items-center justify-center text-xs text-zinc-400">
                                    Chargement de l’album du joueur…
                                </div>
                            ) : filteredRequestPool.length === 0 ? (
                                <div className="flex h-40 flex-col items-center justify-center rounded-xl border border-white/5 bg-white/[0.02] p-4 text-center text-xs text-zinc-400">
                                    <p>
                                        Aucune carte disponible avec ces filtres.
                                    </p>
                                    {requestMissingOnly && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setRequestMissingOnly(false)
                                            }
                                            className="mt-2 text-sky-300 underline cursor-pointer"
                                        >
                                            Afficher aussi les cartes déjà
                                            possédées
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                                    {filteredRequestPool
                                        .slice(0, 120)
                                        .map((card) => {
                                            const picked =
                                                selectedRequestCounts.get(
                                                    card.id
                                                ) || 0;
                                            const targetQty =
                                                targetOwnedMap.get(card.id) ||
                                                0;
                                            const isMissing =
                                                (viewerOwnedMap.get(card.id) ||
                                                    0) === 0;
                                            const img = resolveMarvelCardImage(
                                                card.id,
                                                card.image_url
                                            );
                                            const theme =
                                                CARD_RARITY_THEME[card.rarity];

                                            return (
                                                <button
                                                    key={`pick-req-${card.id}`}
                                                    type="button"
                                                    onClick={() =>
                                                        handleAddRequested(
                                                            card.id
                                                        )
                                                    }
                                                    className={`group relative overflow-hidden rounded-lg border text-left transition cursor-pointer ${
                                                        picked > 0
                                                            ? 'border-sky-400 ring-1 ring-sky-400/60'
                                                            : 'border-white/10 hover:border-white/35'
                                                    }`}
                                                >
                                                    <div className="relative aspect-[3/4] w-full bg-zinc-950">
                                                        <Image
                                                            src={img}
                                                            alt={card.name}
                                                            fill
                                                            sizes="120px"
                                                            unoptimized
                                                            className="object-cover object-top"
                                                        />
                                                        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black via-black/60 to-transparent" />

                                                        {mode === 'direct' &&
                                                            targetQty > 0 && (
                                                                <span className="absolute right-1 top-1 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[9px] font-bold text-sky-300">
                                                                    ×{targetQty}
                                                                </span>
                                                            )}

                                                        {picked > 0 ? (
                                                            <span className="absolute left-1 top-1 rounded bg-sky-400 px-1.5 py-0.5 font-mono text-[9px] font-black text-slate-950">
                                                                +{picked}
                                                            </span>
                                                        ) : isMissing ? (
                                                            <span className="absolute left-1 top-1 inline-flex items-center gap-0.5 rounded bg-emerald-500/85 px-1 py-0.5 font-mono text-[8px] font-bold text-slate-950">
                                                                <Sparkles className="h-2 w-2" />
                                                                NEW
                                                            </span>
                                                        ) : null}

                                                        <div className="absolute inset-x-1.5 bottom-1">
                                                            <p className="truncate font-comic-display text-[11px] font-bold text-white">
                                                                {card.name}
                                                            </p>
                                                            <span
                                                                className={`inline-block rounded border px-1 font-mono text-[7px] font-bold uppercase ${theme.badgeClass}`}
                                                            >
                                                                {theme.label}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </button>
                                            );
                                        })}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Pied de modale : Message + Validation */}
                <form
                    onSubmit={handleSubmit}
                    className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-between gap-2.5 sm:gap-3 border-t border-white/10 bg-black/60 px-4 sm:px-5 py-3 sm:py-3.5"
                >
                    <div className="flex-1 min-w-0 sm:min-w-[220px]">
                        <input
                            type="text"
                            maxLength={90}
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            placeholder="Message optionnel (ex: Doublon dispo pour finir mon set Avengers !)"
                            className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:border-[#22c55e]/60 focus:outline-none"
                        />
                        {errorMsg && (
                            <p className="mt-1 text-xs font-semibold text-red-400">
                                {errorMsg}
                            </p>
                        )}
                    </div>

                    <div className="flex items-center justify-end gap-2.5">
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-xs font-bold text-zinc-300 hover:bg-white/10 transition cursor-pointer"
                        >
                            Annuler
                        </button>
                        <button
                            type="submit"
                            disabled={
                                submitting ||
                                offeredCardIds.length === 0 ||
                                requestedCardIds.length === 0
                            }
                            className="inline-flex items-center gap-2 rounded-xl border-2 border-black bg-gradient-to-r from-[#15803d] to-[#16a34a] hover:from-[#16a34a] hover:to-[#22c55e] disabled:opacity-45 px-5 py-2.5 font-comic-display text-sm font-black uppercase tracking-wider text-white shadow-[3px_3px_0_#000000] transition cursor-pointer"
                        >
                            <Send className="h-4 w-4" />
                            <span>
                                {submitting
                                    ? 'Transmission…'
                                    : mode === 'direct'
                                    ? 'Envoyer au Joueur'
                                    : 'Publier sur le Marché'}
                            </span>
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
