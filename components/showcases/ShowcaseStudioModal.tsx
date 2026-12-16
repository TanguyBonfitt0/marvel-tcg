'use client';

import React, { useMemo, useState } from 'react';
import {
    CardRarity,
    MarvelCard as MarvelCardType,
    PlayerShowcase,
    ShowcaseLayoutId,
    ShowcaseThemeId,
} from '@/types/tcg';
import {
    MAX_SHOWCASE_SUBTITLE_LENGTH,
    MAX_SHOWCASE_TITLE_LENGTH,
    SHOWCASE_LAYOUTS,
    SHOWCASE_LAYOUT_BY_ID,
    SHOWCASE_THEMES,
} from '@/lib/showcases-config';
import { RARITY_METADATA } from '@/services/tcg-config';
import { resolveMarvelCardImage } from '@/lib/marvel-catalog';
import { computeCardOvr } from '@/components/cards/MarvelCard';
import {
    AlertCircle,
    ArrowLeft,
    ArrowRight,
    Check,
    Search,
    Sparkles,
    X,
} from 'lucide-react';

interface ShowcaseStudioModalProps {
    isOpen: boolean;
    editingShowcase: PlayerShowcase | null;
    ownedCards: MarvelCardType[];
    saving: boolean;
    errorMsg: string | null;
    onClose: () => void;
    onSave: (payload: {
        id?: string;
        title: string;
        subtitle: string;
        layout: ShowcaseLayoutId;
        theme: ShowcaseThemeId;
        cardIds: number[];
    }) => void;
}

/**
 * Mini pictogrammes filaires fidèles au Studio Vitrine pour choisir la forme en 1 coup d'œil.
 */
function LayoutWireframeIcon({
    layout,
    active,
}: {
    layout: ShowcaseLayoutId;
    active: boolean;
}) {
    const hi = active ? 'bg-[#a3e635]' : 'bg-zinc-400/75';
    const mid = active ? 'bg-emerald-400/65' : 'bg-zinc-600/70';
    const low = active ? 'bg-emerald-500/40' : 'bg-zinc-700/75';

    if (layout === 'podium') {
        return (
            <div className="flex h-10 items-end justify-center gap-1.5">
                <div className={`h-5 w-4 rounded-t-[3px] ${mid}`} />
                <div className="relative h-8 w-5 rounded-t-[3px] bg-gradient-to-b from-[#a3e635] to-emerald-600">
                    <span className="absolute inset-x-0 top-0 h-1 rounded-t-[3px] bg-yellow-300" />
                </div>
                <div className={`h-4 w-4 rounded-t-[3px] ${low}`} />
            </div>
        );
    }

    if (layout === 'vedette') {
        return (
            <div className="flex h-10 items-center justify-center gap-1.5 px-1">
                <div
                    className={`h-8 w-6 rounded-[3px] border ${
                        active
                            ? 'border-[#a3e635] bg-emerald-400/25'
                            : 'border-zinc-400/60 bg-zinc-700/50'
                    }`}
                />
                <div className="flex flex-col gap-1">
                    <div className={`h-1.5 w-7 rounded-full ${hi}`} />
                    <div className={`h-1 w-6 rounded-full ${mid}`} />
                    <div className={`h-1 w-5 rounded-full ${low}`} />
                </div>
            </div>
        );
    }

    if (layout === 'frise') {
        return (
            <div className="flex h-10 items-center justify-center gap-1">
                <div className={`h-7 w-3.5 rounded-[3px] ${hi}`} />
                <div className={`h-7 w-3.5 rounded-[3px] ${mid}`} />
                <div className={`h-7 w-3.5 rounded-[3px] ${mid}`} />
                <div className={`h-7 w-3.5 rounded-[3px] ${low}`} />
            </div>
        );
    }

    if (layout === 'equipe') {
        return (
            <div className="flex h-10 items-center justify-center gap-1">
                <div className={`h-6 w-2.5 rounded-[2px] ${low}`} />
                <div className={`h-7 w-3 rounded-[2px] ${mid}`} />
                <div className="relative h-9 w-4 rounded-[3px] bg-gradient-to-b from-amber-300 to-emerald-500" />
                <div className={`h-7 w-3 rounded-[2px] ${mid}`} />
                <div className={`h-6 w-2.5 rounded-[2px] ${low}`} />
            </div>
        );
    }

    if (layout === 'duel') {
        return (
            <div className="flex h-10 items-center justify-center gap-1.5">
                <div className={`h-8 w-5 rounded-[3px] ${hi}`} />
                <span
                    className={`font-comic-display text-[10px] font-black ${
                        active ? 'text-[#facc15]' : 'text-zinc-400'
                    }`}
                >
                    VS
                </span>
                <div className={`h-8 w-5 rounded-[3px] ${mid}`} />
            </div>
        );
    }

    return (
        <div className="grid h-10 grid-cols-3 gap-1 place-content-center w-14 mx-auto">
            <div className={`h-3.5 rounded-[2px] ${hi}`} />
            <div className={`h-3.5 rounded-[2px] ${mid}`} />
            <div className={`h-3.5 rounded-[2px] ${mid}`} />
            <div className={`h-3.5 rounded-[2px] ${low}`} />
            <div className={`h-3.5 rounded-[2px] ${low}`} />
            <div className={`h-3.5 rounded-[2px] ${low}`} />
        </div>
    );
}

const RARITY_FILTERS: Array<{ id: 'all' | CardRarity; label: string }> = [
    { id: 'all', label: 'Toutes' },
    { id: 'mythic', label: 'Mythique' },
    { id: 'legendary', label: 'Légendaire' },
    { id: 'epic', label: 'Épique' },
    { id: 'rare', label: 'Rare' },
    { id: 'common', label: 'Commune' },
];

function ShowcaseStudioModalInner({
    editingShowcase,
    ownedCards,
    saving,
    errorMsg,
    onClose,
    onSave,
}: Omit<ShowcaseStudioModalProps, 'isOpen'>) {
    const initialLayout: ShowcaseLayoutId = editingShowcase?.layout ?? 'podium';
    const [layout, setLayout] = useState<ShowcaseLayoutId>(initialLayout);
    const [theme, setTheme] = useState<ShowcaseThemeId>(
        editingShowcase?.theme ?? 'doomsday'
    );
    const [title, setTitle] = useState<string>(
        editingShowcase?.title ?? SHOWCASE_LAYOUT_BY_ID[initialLayout].defaultTitle
    );
    const [hasEditedTitle, setHasEditedTitle] = useState<boolean>(
        Boolean(editingShowcase)
    );
    const [subtitle, setSubtitle] = useState<string>(
        editingShowcase?.subtitle ?? ''
    );
    const [selectedCardIds, setSelectedCardIds] = useState<number[]>(
        editingShowcase?.cardIds ?? []
    );
    const [searchQuery, setSearchQuery] = useState('');
    const [rarityFilter, setRarityFilter] = useState<'all' | CardRarity>('all');
    const [visibleLimit, setVisibleLimit] = useState(48);

    const layoutDef = SHOWCASE_LAYOUT_BY_ID[layout];

    const ownedById = useMemo(
        () => new Map(ownedCards.map((c) => [c.id, c])),
        [ownedCards]
    );

    const sortedOwnedCards = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return ownedCards
            .filter((card) => {
                if (rarityFilter !== 'all' && card.rarity !== rarityFilter) {
                    return false;
                }
                if (q) {
                    const matchName = card.name.toLowerCase().includes(q);
                    const matchFull = (card.full_name || '')
                        .toLowerCase()
                        .includes(q);
                    const matchId = String(card.id) === q;
                    return matchName || matchFull || matchId;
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
    }, [ownedCards, rarityFilter, searchQuery]);

    function handleSelectLayout(nextLayout: ShowcaseLayoutId) {
        setLayout(nextLayout);
        const nextDef = SHOWCASE_LAYOUT_BY_ID[nextLayout];
        if (!hasEditedTitle) {
            setTitle(nextDef.defaultTitle);
        }
        setSelectedCardIds((prev) => prev.slice(0, nextDef.maxCards));
    }

    function toggleCard(cardId: number) {
        setSelectedCardIds((prev) => {
            if (prev.includes(cardId)) {
                return prev.filter((id) => id !== cardId);
            }
            if (prev.length >= layoutDef.maxCards) {
                if (layoutDef.maxCards === 1) {
                    return [cardId];
                }
                return prev;
            }
            return [...prev, cardId];
        });
    }

    function moveSelectedCard(index: number, delta: -1 | 1) {
        const target = index + delta;
        setSelectedCardIds((prev) => {
            if (target < 0 || target >= prev.length) return prev;
            const copy = [...prev];
            const tmp = copy[index];
            copy[index] = copy[target];
            copy[target] = tmp;
            return copy;
        });
    }

    const canSubmit =
        !saving &&
        title.trim().length > 0 &&
        selectedCardIds.length >= layoutDef.minCards &&
        selectedCardIds.length <= layoutDef.maxCards;

    return (
        <div
            id="showcase-studio-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="showcase-studio-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-2 sm:p-4 backdrop-blur-md"
        >
            <div className="relative flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-2 border-black bg-[#070d09] shadow-[0_24px_80px_rgba(0,0,0,0.9),0_0_0_1px_rgba(74,222,128,0.22)]">
                {/* Ligne supérieure Marvel Doomsday */}
                <div className="h-[3px] w-full bg-gradient-to-r from-[#15803d] via-[#4ade80] to-[#a3e635] shrink-0" />

                {/* En-tête Studio Vitrine */}
                <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-black/45 px-5 py-4 shrink-0">
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="font-mono text-[10px] font-extrabold uppercase tracking-[0.26em] text-[#4ade80]">
                                STUDIO VITRINE MARVEL
                            </span>
                            <span className="marvel-brick px-1.5 py-0.5 text-[10px]">
                                COMICS
                            </span>
                        </div>
                        <h2
                            id="showcase-studio-title"
                            className="mt-0.5 font-comic-display italic text-2xl sm:text-3xl font-black uppercase tracking-wide text-white leading-none"
                        >
                            {editingShowcase
                                ? 'MODIFIER LA VITRINE'
                                : 'NOUVELLE VITRINE'}
                        </h2>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Fermer le Studio Vitrine"
                        className="rounded-full border border-white/15 bg-white/[0.06] hover:bg-white/15 p-2 text-zinc-300 hover:text-white transition cursor-pointer"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                {/* Corps scrollable */}
                <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
                    {errorMsg && (
                        <div className="flex items-center gap-2.5 rounded-xl border border-red-400/50 bg-red-950/60 px-4 py-3 text-xs sm:text-sm font-semibold text-red-200">
                            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
                            <span>{errorMsg}</span>
                        </div>
                    )}

                    {/* 1. FORMAT DE MISE EN SCÈNE */}
                    <section className="space-y-2.5">
                        <label className="block font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                            1. FORMAT DE MISE EN SCÈNE
                        </label>
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                            {SHOWCASE_LAYOUTS.map((item) => {
                                const active = layout === item.id;
                                return (
                                    <button
                                        key={item.id}
                                        id={`showcase-layout-${item.id}`}
                                        type="button"
                                        onClick={() =>
                                            handleSelectLayout(item.id)
                                        }
                                        className={`flex flex-col items-center justify-between gap-2 rounded-xl border-2 px-2 py-3 text-center transition cursor-pointer ${
                                            active
                                                ? 'border-[#4ade80] bg-emerald-500/15 shadow-[0_0_20px_rgba(34,197,94,0.25)]'
                                                : 'border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.06]'
                                        }`}
                                    >
                                        <LayoutWireframeIcon
                                            layout={item.id}
                                            active={active}
                                        />
                                        <span
                                            className={`font-comic-display text-xs font-black tracking-wide ${
                                                active
                                                    ? 'text-white'
                                                    : 'text-zinc-400'
                                            }`}
                                        >
                                            {item.shortLabel}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                        <p className="text-xs text-zinc-400">
                            {layoutDef.description}
                        </p>
                    </section>

                    {/* 2. TITRE & AMBIANCE MARVEL */}
                    <section className="space-y-3">
                        <label
                            htmlFor="showcase-title-input"
                            className="block font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-400"
                        >
                            2. TITRE & AMBIANCE DE LA VITRINE
                        </label>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <input
                                id="showcase-title-input"
                                type="text"
                                value={title}
                                maxLength={MAX_SHOWCASE_TITLE_LENGTH}
                                onChange={(e) => {
                                    setHasEditedTitle(true);
                                    setTitle(e.target.value);
                                }}
                                placeholder={layoutDef.defaultTitle}
                                className="w-full rounded-xl border border-white/15 bg-black/65 px-4 py-3 text-sm font-bold text-white placeholder-zinc-500 focus:border-[#4ade80] focus:outline-none"
                            />
                            <input
                                id="showcase-subtitle-input"
                                type="text"
                                value={subtitle}
                                maxLength={MAX_SHOWCASE_SUBTITLE_LENGTH}
                                onChange={(e) => setSubtitle(e.target.value)}
                                placeholder="Sous-titre / légende (optionnel)…"
                                className="w-full rounded-xl border border-white/10 bg-black/50 px-4 py-3 text-sm text-zinc-200 placeholder-zinc-500 focus:border-[#4ade80] focus:outline-none"
                            />
                        </div>

                        {/* Sélecteur d'ambiance Marvel */}
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                                Ambiance :
                            </span>
                            {SHOWCASE_THEMES.map((th) => {
                                const active = theme === th.id;
                                return (
                                    <button
                                        key={th.id}
                                        type="button"
                                        onClick={() => setTheme(th.id)}
                                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                                            active
                                                ? 'border-white/50 bg-white/12 text-white'
                                                : 'border-white/10 bg-black/40 text-zinc-400 hover:text-zinc-200'
                                        }`}
                                    >
                                        <span
                                            className={`h-3 w-3 rounded-full border border-black ${th.swatchClass}`}
                                        />
                                        <span>{th.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    {/* 3. CHOISIS TES CARTES */}
                    <section className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                                3. CHOISIS TES CARTES ({layoutDef.orderHint})
                            </label>
                            <span
                                className={`font-mono text-xs font-black ${
                                    selectedCardIds.length >= layoutDef.minCards
                                        ? 'text-[#4ade80]'
                                        : 'text-amber-300'
                                }`}
                            >
                                {selectedCardIds.length} / {layoutDef.maxCards}
                                {layoutDef.minCards !== layoutDef.maxCards
                                    ? ` (min ${layoutDef.minCards})`
                                    : ''}
                            </span>
                        </div>

                        {/* Barre des emplacements sélectionnés (avec réorganisation ← / →) */}
                        {selectedCardIds.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-950/25 p-2.5">
                                {selectedCardIds.map((cardId, idx) => {
                                    const card = ownedById.get(cardId);
                                    if (!card) return null;
                                    const slotLabel =
                                        layoutDef.slotLabels[idx] ||
                                        `#${idx + 1}`;
                                    return (
                                        <div
                                            key={`slot-${cardId}`}
                                            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/70 px-2 py-1 text-xs"
                                        >
                                            <span className="rounded bg-[#a3e635] px-1.5 py-0.5 font-mono text-[9px] font-black text-zinc-950">
                                                {slotLabel}
                                            </span>
                                            <span className="max-w-[105px] truncate font-bold text-white">
                                                {card.name}
                                            </span>
                                            {idx > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        moveSelectedCard(
                                                            idx,
                                                            -1
                                                        )
                                                    }
                                                    title="Déplacer à gauche"
                                                    className="rounded p-0.5 text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
                                                >
                                                    <ArrowLeft className="h-3 w-3" />
                                                </button>
                                            )}
                                            {idx <
                                                selectedCardIds.length - 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        moveSelectedCard(idx, 1)
                                                    }
                                                    title="Déplacer à droite"
                                                    className="rounded p-0.5 text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
                                                >
                                                    <ArrowRight className="h-3 w-3" />
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    toggleCard(cardId)
                                                }
                                                title="Retirer de la vitrine"
                                                className="rounded p-0.5 text-red-400 hover:bg-red-500/20 cursor-pointer"
                                            >
                                                <X className="h-3 w-3" />
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {/* Recherche + filtres de rareté */}
                        <div className="flex flex-wrap items-center gap-2">
                            <div className="relative flex-1 min-w-[180px]">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => {
                                        setSearchQuery(e.target.value);
                                        setVisibleLimit(48);
                                    }}
                                    placeholder="Rechercher dans tes cartes débloquées…"
                                    className="w-full rounded-xl border border-white/10 bg-black/55 py-2 pl-9 pr-3 text-xs text-white placeholder-zinc-500 focus:border-[#4ade80] focus:outline-none"
                                />
                            </div>
                            <div className="flex flex-wrap gap-1">
                                {RARITY_FILTERS.map((rf) => (
                                    <button
                                        key={rf.id}
                                        type="button"
                                        onClick={() => {
                                            setRarityFilter(rf.id);
                                            setVisibleLimit(48);
                                        }}
                                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                                            rarityFilter === rf.id
                                                ? 'border-[#4ade80] bg-emerald-500/20 text-white'
                                                : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white'
                                        }`}
                                    >
                                        {rf.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Grille de sélection des cartes possédées */}
                        {ownedCards.length === 0 ? (
                            <div className="rounded-xl border border-white/10 bg-black/45 p-8 text-center space-y-2">
                                <Sparkles className="mx-auto h-6 w-6 text-[#4ade80]" />
                                <p className="font-comic-display text-base font-bold text-white">
                                    Aucune carte débloquée pour l’instant
                                </p>
                                <p className="text-xs text-zinc-400">
                                    Ouvre des boosters pour débloquer des héros
                                    et vilains Marvel à exposer dans ta vitrine.
                                </p>
                            </div>
                        ) : sortedOwnedCards.length === 0 ? (
                            <div className="rounded-xl border border-white/10 bg-black/45 p-6 text-center text-xs text-zinc-400">
                                Aucune carte possédée ne correspond à ce filtre.
                            </div>
                        ) : (
                            <div className="space-y-3">
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-h-[340px] overflow-y-auto pr-1">
                                    {sortedOwnedCards
                                        .slice(0, visibleLimit)
                                        .map((card) => {
                                            const orderIdx =
                                                selectedCardIds.indexOf(card.id);
                                            const isSelected = orderIdx !== -1;
                                            const slotTag = isSelected
                                                ? layoutDef.slotLabels[
                                                      orderIdx
                                                  ] || `#${orderIdx + 1}`
                                                : null;
                                            const isFull =
                                                !isSelected &&
                                                selectedCardIds.length >=
                                                    layoutDef.maxCards &&
                                                layoutDef.maxCards > 1;
                                            const rarityMeta =
                                                RARITY_METADATA[card.rarity];
                                            const ovr = computeCardOvr(card);

                                            return (
                                                <button
                                                    key={card.id}
                                                    type="button"
                                                    disabled={isFull}
                                                    onClick={() =>
                                                        toggleCard(card.id)
                                                    }
                                                    className={`group relative flex flex-col overflow-hidden rounded-xl border-2 text-left transition ${
                                                        isSelected
                                                            ? 'border-[#4ade80] bg-emerald-950/45 shadow-[0_0_20px_rgba(34,197,94,0.3)] cursor-pointer'
                                                            : isFull
                                                              ? 'border-white/5 bg-black/40 opacity-45 cursor-not-allowed'
                                                              : 'border-white/10 bg-black/55 hover:border-white/30 cursor-pointer'
                                                    }`}
                                                >
                                                    <div className="relative aspect-[3/4] w-full overflow-hidden bg-zinc-950">
                                                        {(() => {
                                                            const resolvedImg =
                                                                resolveMarvelCardImage(
                                                                    card.id,
                                                                    card.image_url
                                                                );
                                                            return resolvedImg ? (
                                                                // eslint-disable-next-line @next/next/no-img-element
                                                                <img
                                                                    src={
                                                                        resolvedImg
                                                                    }
                                                                    alt={
                                                                        card.name
                                                                    }
                                                                    loading="lazy"
                                                                    decoding="async"
                                                                    className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                                                                />
                                                            ) : (
                                                                <div className="flex h-full w-full items-center justify-center font-comic-display text-xs text-zinc-500">
                                                                    #{card.id}
                                                                </div>
                                                            );
                                                        })()}
                                                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black via-black/75 to-transparent" />

                                                        {/* Badge OVR en haut à gauche */}
                                                        <span className="absolute left-1.5 top-1.5 rounded border border-black bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-black text-amber-300">
                                                            {ovr}
                                                        </span>

                                                        {/* Badge position choisie */}
                                                        {slotTag && (
                                                            <span className="absolute right-1.5 top-1.5 -skew-x-6 rounded-[3px] border-2 border-black bg-[#a3e635] px-1.5 py-0.5 font-comic-display text-[10px] font-black text-zinc-950 shadow-[2px_2px_0_#000]">
                                                                {slotTag}
                                                            </span>
                                                        )}

                                                        <div className="absolute inset-x-0 bottom-0 p-2">
                                                            <div className="flex items-center gap-1">
                                                                <span
                                                                    className={`h-1.5 w-1.5 rounded-full ${rarityMeta.dotColor}`}
                                                                />
                                                                <span
                                                                    className={`font-mono text-[9px] font-extrabold uppercase ${rarityMeta.colorText}`}
                                                                >
                                                                    {
                                                                        rarityMeta.label
                                                                    }
                                                                </span>
                                                            </div>
                                                            <p className="truncate font-comic-display text-sm font-black tracking-wide text-white leading-tight">
                                                                {card.name}
                                                            </p>
                                                            <p className="font-mono text-[9px] text-zinc-400">
                                                                #
                                                                {String(
                                                                    card.id
                                                                ).padStart(
                                                                    3,
                                                                    '0'
                                                                )}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </button>
                                            );
                                        })}
                                </div>
                                {sortedOwnedCards.length > visibleLimit && (
                                    <div className="flex justify-center">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setVisibleLimit(
                                                    (prev) => prev + 48
                                                )
                                            }
                                            className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 hover:bg-emerald-500/20 px-4 py-2 text-xs font-bold text-emerald-200 transition cursor-pointer"
                                        >
                                            Afficher plus de cartes (
                                            {Math.min(
                                                visibleLimit,
                                                sortedOwnedCards.length
                                            )}
                                            /{sortedOwnedCards.length})
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </section>
                </div>

                {/* Pied de page Annuler / Enregistrer */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-black/60 px-5 py-4 shrink-0">
                    <p className="font-mono text-[11px] text-zinc-400">
                        {selectedCardIds.length < layoutDef.minCards
                            ? `Sélectionne encore ${
                                  layoutDef.minCards - selectedCardIds.length
                              } carte(s) pour ce format.`
                            : 'Prêt à exposer sur ton album et ton profil public !'}
                    </p>

                    <div className="flex items-center gap-2.5">
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-xl border border-white/15 bg-white/[0.06] hover:bg-white/12 px-4 py-2.5 text-xs sm:text-sm font-bold text-zinc-200 transition cursor-pointer"
                        >
                            Annuler
                        </button>
                        <button
                            id="save-showcase-btn"
                            type="button"
                            disabled={!canSubmit}
                            onClick={() =>
                                onSave({
                                    id: editingShowcase?.id,
                                    title: title.trim(),
                                    subtitle: subtitle.trim(),
                                    layout,
                                    theme,
                                    cardIds: selectedCardIds,
                                })
                            }
                            className="inline-flex items-center gap-2 rounded-xl border-2 border-black bg-gradient-to-r from-[#15803d] via-[#16a34a] to-[#22c55e] hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed px-5 py-2.5 font-comic-display text-sm sm:text-base font-black uppercase tracking-wider text-white shadow-[3px_3px_0_#000000] transition cursor-pointer"
                        >
                            <Check className="h-4 w-4" />
                            <span>
                                {saving
                                    ? 'Enregistrement…'
                                    : editingShowcase
                                      ? 'Mettre à jour'
                                      : 'Enregistrer'}
                            </span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

export function ShowcaseStudioModal({
    isOpen,
    editingShowcase,
    ownedCards,
    saving,
    errorMsg,
    onClose,
    onSave,
}: ShowcaseStudioModalProps) {
    if (!isOpen) return null;

    return (
        <ShowcaseStudioModalInner
            key={editingShowcase?.id ?? 'new-showcase'}
            editingShowcase={editingShowcase}
            ownedCards={ownedCards}
            saving={saving}
            errorMsg={errorMsg}
            onClose={onClose}
            onSave={onSave}
        />
    );
}
