'use client';

import React, { useMemo, useState } from 'react';
import {
    MarvelCard as MarvelCardType,
    PlayerShowcase,
} from '@/types/tcg';
import {
    SHOWCASE_FRAME_BY_ID,
    SHOWCASE_LAYOUT_BY_ID,
    SHOWCASE_THEME_BY_ID,
} from '@/lib/showcases-config';
import { RARITY_METADATA } from '@/services/tcg-config';
import { detectSquadSynergyProgress } from '@/services/synergies';
import { MarvelCard, computeCardOvr } from '@/components/cards/MarvelCard';
import {
    ArrowDown,
    ArrowUp,
    BookOpen,
    Crown,
    Edit3,
    EyeOff,
    Film,
    GalleryHorizontalEnd,
    Handshake,
    LayoutGrid,
    Pyramid,
    Shield,
    Sparkles,
    Star,
    Swords,
    Trash2,
    Trophy,
    Users,
    Zap,
} from 'lucide-react';

interface ShowcaseLayoutDisplayProps {
    showcase: PlayerShowcase;
    cardById: ReadonlyMap<number, MarvelCardType>;
    ownedMap?: ReadonlyMap<number, number>;
    editable?: boolean;
    canMoveUp?: boolean;
    canMoveDown?: boolean;
    onEdit?: (showcase: PlayerShowcase) => void;
    onDelete?: (showcase: PlayerShowcase) => void;
    onMoveUp?: (showcase: PlayerShowcase) => void;
    onMoveDown?: (showcase: PlayerShowcase) => void;
    onInspectCard?: (card: MarvelCardType, quantity: number) => void;
}

const STAT_LABELS: Array<{
    key: keyof Pick<
        MarvelCardType,
        'intelligence' | 'strength' | 'speed' | 'durability' | 'power' | 'combat'
    >;
    short: string;
    label: string;
    barClass: string;
}> = [
    { key: 'intelligence', short: 'INT', label: 'Intelligence', barClass: 'bg-sky-400' },
    { key: 'strength', short: 'FOR', label: 'Force', barClass: 'bg-red-500' },
    { key: 'speed', short: 'VIT', label: 'Vitesse', barClass: 'bg-amber-400' },
    { key: 'durability', short: 'END', label: 'Endurance', barClass: 'bg-emerald-400' },
    { key: 'power', short: 'POU', label: 'Pouvoir', barClass: 'bg-purple-400' },
    { key: 'combat', short: 'CBT', label: 'Combat', barClass: 'bg-lime-400' },
];

function ShowcaseLayoutIcon({
    layout,
    className,
}: {
    layout: PlayerShowcase['layout'];
    className?: string;
}) {
    switch (layout) {
        case 'podium':
            return <Trophy className={className} />;
        case 'vedette':
            return <Star className={className} />;
        case 'frise':
            return <Film className={className} />;
        case 'equipe':
            return <Users className={className} />;
        case 'duel':
            return <Swords className={className} />;
        case 'grille':
            return <LayoutGrid className={className} />;
        case 'trilogie':
            return <BookOpen className={className} />;
        case 'pyramide':
            return <Pyramid className={className} />;
        case 'alliance':
            return <Handshake className={className} />;
        case 'panoramique':
            return <GalleryHorizontalEnd className={className} />;
    }
}

function getAlignmentLabel(alignment: string): {
    label: string;
    badgeClass: string;
} {
    if (alignment === 'good') {
        return {
            label: 'Héros',
            badgeClass: 'border-sky-400/45 bg-sky-500/15 text-sky-200',
        };
    }
    if (alignment === 'bad') {
        return {
            label: 'Vilain',
            badgeClass: 'border-red-400/45 bg-red-500/15 text-red-200',
        };
    }
    return {
        label: 'Anti-Héros / Neutre',
        badgeClass: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
    };
}

export function ShowcaseLayoutDisplay({
    showcase,
    cardById,
    ownedMap,
    editable = false,
    canMoveUp = false,
    canMoveDown = false,
    onEdit,
    onDelete,
    onMoveUp,
    onMoveDown,
    onInspectCard,
}: ShowcaseLayoutDisplayProps) {
    const [confirmingDelete, setConfirmingDelete] = useState(false);

    const layoutDef = SHOWCASE_LAYOUT_BY_ID[showcase.layout];
    const theme = SHOWCASE_THEME_BY_ID[showcase.theme] ?? SHOWCASE_THEME_BY_ID.marvel;
    const frameDef =
        SHOWCASE_FRAME_BY_ID[showcase.frameStyle ?? 'comics'] ??
        SHOWCASE_FRAME_BY_ID.comics;
    const showStats = showcase.showStats !== false;
    const isPrivate = showcase.isPublic === false;

    const cards = useMemo(() => {
        const resolved: MarvelCardType[] = [];
        for (const id of showcase.cardIds) {
            const c = cardById.get(id);
            if (c) resolved.push(c);
        }
        return resolved;
    }, [showcase.cardIds, cardById]);

    const averageOvr = useMemo(() => {
        if (cards.length === 0) return 0;
        const sum = cards.reduce((acc, c) => acc + computeCardOvr(c), 0);
        return Math.round(sum / cards.length);
    }, [cards]);

    const teamSynergies = useMemo(() => {
        if (showcase.layout !== 'equipe') return [];
        return detectSquadSynergyProgress(cards).filter((s) => s.isActive);
    }, [showcase.layout, cards]);

    const getQty = (cardId: number) => ownedMap?.get(cardId) ?? 1;

    if (cards.length === 0) {
        return null;
    }

    return (
        <article
            data-showcase-id={showcase.id}
            data-showcase-layout={showcase.layout}
            className={`surface-vault relative overflow-hidden rounded-2xl ${frameDef.containerClass} ${
                showcase.frameStyle === 'comics' || !showcase.frameStyle
                    ? theme.borderClass
                    : ''
            }`}
        >
            {/* Ligne lumineuse supérieure aux couleurs du thème Marvel choisi */}
            <div
                className={`h-[3px] w-full bg-gradient-to-r ${theme.topBarClass}`}
            />

            {/* Halo d'ambiance thématique & trame comic halftone */}
            <div
                aria-hidden="true"
                style={{ background: theme.glowStyle }}
                className="pointer-events-none absolute inset-0"
            />
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-comic-halftone opacity-25"
            />

            {/* En-tête de la Vitrine */}
            <div className="relative z-10 flex flex-wrap items-start justify-between gap-3 border-b border-white/10 bg-black/35 px-4 sm:px-6 py-4">
                <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <span
                            className={`inline-flex items-center gap-1 -skew-x-6 rounded-[3px] border-2 px-2 py-0.5 font-comic-display text-[10px] font-black uppercase tracking-wider ${theme.badgeClass}`}
                        >
                            <ShowcaseLayoutIcon
                                layout={showcase.layout}
                                className="h-3 w-3"
                            />
                            <span>{layoutDef.badgeLabel}</span>
                        </span>
                        {showStats && (
                            <span className="rounded border border-white/10 bg-black/50 px-2 py-0.5 font-mono text-[10px] font-bold text-zinc-300">
                                {cards.length} carte
                                {cards.length > 1 ? 's' : ''} •{' '}
                                <strong className="text-white">
                                    {averageOvr} OVR moy.
                                </strong>
                            </span>
                        )}
                        {editable && isPrivate && (
                            <span className="inline-flex items-center gap-1 rounded border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-amber-200">
                                <EyeOff className="h-3 w-3" />
                                Privée
                            </span>
                        )}
                    </div>

                    <h3 className="font-comic-display italic text-xl sm:text-2xl font-black tracking-wide text-white leading-tight break-words">
                        {showcase.title}
                    </h3>

                    {showcase.subtitle && (
                        <p className="text-xs sm:text-sm text-zinc-400">
                            {showcase.subtitle}
                        </p>
                    )}
                </div>

                {editable && (
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {canMoveUp && onMoveUp && (
                            <button
                                type="button"
                                onClick={() => onMoveUp(showcase)}
                                title="Monter cette vitrine"
                                className="rounded-lg border border-white/10 bg-white/[0.05] hover:bg-white/10 p-2 text-zinc-300 hover:text-white transition cursor-pointer"
                            >
                                <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                        )}
                        {canMoveDown && onMoveDown && (
                            <button
                                type="button"
                                onClick={() => onMoveDown(showcase)}
                                title="Descendre cette vitrine"
                                className="rounded-lg border border-white/10 bg-white/[0.05] hover:bg-white/10 p-2 text-zinc-300 hover:text-white transition cursor-pointer"
                            >
                                <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                        )}
                        {onEdit && (
                            <button
                                type="button"
                                onClick={() => onEdit(showcase)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-1.5 text-xs font-bold text-amber-200 transition cursor-pointer"
                            >
                                <Edit3 className="h-3.5 w-3.5" />
                                <span>Modifier</span>
                            </button>
                        )}
                        {onDelete &&
                            (confirmingDelete ? (
                                <div className="flex items-center gap-1">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setConfirmingDelete(false);
                                            onDelete(showcase);
                                        }}
                                        className="rounded-lg border border-red-400/60 bg-red-600 hover:bg-red-500 px-2.5 py-1.5 text-xs font-extrabold text-white transition cursor-pointer"
                                    >
                                        Confirmer
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setConfirmingDelete(false)
                                        }
                                        className="rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1.5 text-xs font-semibold text-zinc-300 hover:text-white transition cursor-pointer"
                                    >
                                        Non
                                    </button>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setConfirmingDelete(true)}
                                    title="Supprimer cette vitrine"
                                    className="rounded-lg border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 p-2 text-red-300 hover:text-red-200 transition cursor-pointer"
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                </button>
                            ))}
                    </div>
                )}
            </div>

            {/* Corps de mise en scène selon le format */}
            <div className="relative z-10 p-4 sm:p-6">
                {/* ============================================================
                    1. PODIUM TOP 3 (Marches 2e • 1er Or • 3e)
                   ============================================================ */}
                {showcase.layout === 'podium' && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-5 items-end pt-2">
                        {[
                            {
                                card: cards[1],
                                rank: 2,
                                label: '2E • ARGENT',
                                orderClass: 'order-2 md:order-1',
                                plinthHeight: 'h-12',
                                plinthStyle:
                                    'border-slate-300/45 bg-gradient-to-b from-slate-400/25 via-slate-700/30 to-black/80 text-slate-200',
                                badgeStyle:
                                    'border-black bg-slate-200 text-zinc-950 shadow-[2px_2px_0_#000]',
                                cardWrapClass: 'max-w-[245px] mx-auto w-full',
                            },
                            {
                                card: cards[0],
                                rank: 1,
                                label: '1ER • CHAMPION',
                                orderClass: 'order-1 md:order-2',
                                plinthHeight: 'h-20',
                                plinthStyle:
                                    'border-amber-300/65 bg-gradient-to-b from-amber-400/35 via-amber-700/30 to-black/85 text-amber-200 shadow-[0_0_35px_rgba(251,191,36,0.22)]',
                                badgeStyle:
                                    'border-black bg-gradient-to-r from-amber-300 to-yellow-200 text-zinc-950 shadow-[3px_3px_0_#000]',
                                cardWrapClass:
                                    'max-w-[268px] mx-auto w-full md:-translate-y-1',
                            },
                            {
                                card: cards[2],
                                rank: 3,
                                label: '3E • BRONZE',
                                orderClass: 'order-3',
                                plinthHeight: 'h-8',
                                plinthStyle:
                                    'border-orange-400/45 bg-gradient-to-b from-orange-500/25 via-orange-900/30 to-black/80 text-orange-200',
                                badgeStyle:
                                    'border-black bg-orange-400 text-zinc-950 shadow-[2px_2px_0_#000]',
                                cardWrapClass: 'max-w-[245px] mx-auto w-full',
                            },
                        ].map((slot) => {
                            if (!slot.card) return null;
                            const card = slot.card;
                            return (
                                <div
                                    key={`${slot.rank}-${card.id}`}
                                    className={`${slot.orderClass} flex flex-col items-center`}
                                >
                                    <div className="mb-2.5 flex items-center gap-1.5">
                                        {slot.rank === 1 && (
                                            <Crown className="h-4 w-4 text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.85)]" />
                                        )}
                                        <span
                                            className={`-skew-x-6 rounded-[3px] border-2 px-2.5 py-0.5 font-comic-display text-xs font-black tracking-wider ${slot.badgeStyle}`}
                                        >
                                            {slot.label}
                                        </span>
                                    </div>

                                    <div className={slot.cardWrapClass}>
                                        <MarvelCard
                                            card={card}
                                            quantity={getQty(card.id)}
                                            onSelect={(c) =>
                                                onInspectCard?.(
                                                    c,
                                                    getQty(c.id)
                                                )
                                            }
                                        />
                                    </div>

                                    {/* Marche métallique du podium */}
                                    <div
                                        className={`mt-3 w-full max-w-[270px] ${slot.plinthHeight} rounded-t-xl border-2 border-b-0 ${slot.plinthStyle} flex items-center justify-center relative overflow-hidden`}
                                    >
                                        <div className="pointer-events-none absolute inset-0 bg-comic-halftone opacity-35" />
                                        <span className="relative font-comic-display italic text-2xl sm:text-3xl font-black tracking-widest opacity-90">
                                            #{slot.rank}
                                        </span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                {/* ============================================================
                    2. VEDETTE #1 (Cover Marvel Collector + Fiche Stats complète)
                   ============================================================ */}
                {showcase.layout === 'vedette' && cards[0] && (() => {
                    const star = cards[0];
                    const ovr = computeCardOvr(star);
                    const rarityMeta = RARITY_METADATA[star.rarity];
                    const alignInfo = getAlignmentLabel(star.alignment);
                    return (
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                            <div className="lg:col-span-5 flex flex-col items-center">
                                <div className="relative flex flex-col items-center">
                                    <div
                                        aria-hidden="true"
                                        style={{
                                            background: `radial-gradient(circle, ${theme.accentHex}38 0%, transparent 68%)`,
                                        }}
                                        className="pointer-events-none absolute -inset-10 rounded-full"
                                    />
                                    <span className="relative z-10 mb-3 -skew-x-6 inline-flex items-center gap-1.5 rounded-[3px] border-2 border-black bg-[#facc15] px-3 py-0.5 font-comic-display text-xs font-black uppercase tracking-widest text-zinc-950 shadow-[3px_3px_0_#000]">
                                        <Star className="h-3.5 w-3.5 fill-zinc-950" />
                                        PIÈCE MAÎTRESSE • ISSUE #
                                        {String(star.id).padStart(3, '0')}
                                    </span>
                                    <div className="relative z-10 w-[265px] sm:w-[290px]">
                                        <MarvelCard
                                            card={star}
                                            quantity={getQty(star.id)}
                                            onSelect={(c) =>
                                                onInspectCard?.(
                                                    c,
                                                    getQty(c.id)
                                                )
                                            }
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-black/50 p-5 sm:p-6 space-y-5">
                                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
                                    <div className="space-y-1.5">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span
                                                className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase ${alignInfo.badgeClass}`}
                                            >
                                                {alignInfo.label}
                                            </span>
                                            <span
                                                className={`inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase ${rarityMeta.colorText}`}
                                            >
                                                <span
                                                    className={`h-2 w-2 rounded-full ${rarityMeta.dotColor}`}
                                                />
                                                {rarityMeta.label}
                                            </span>
                                        </div>
                                        <h4 className="font-comic-display italic text-3xl sm:text-4xl font-black text-white leading-none">
                                            {star.name}
                                        </h4>
                                        {star.full_name && (
                                            <p className="font-mono text-xs text-zinc-400">
                                                Identité secrète :{' '}
                                                <span className="text-zinc-200">
                                                    {star.full_name}
                                                </span>
                                            </p>
                                        )}
                                    </div>

                                    <div className="flex flex-col items-center justify-center rounded-xl border-2 border-black bg-gradient-to-b from-amber-300 to-amber-500 px-4 py-2 text-zinc-950 shadow-[3px_3px_0_#000]">
                                        <span className="font-mono text-[9px] font-black uppercase tracking-widest">
                                            INDICE OVR
                                        </span>
                                        <span className="font-comic-display text-3xl font-black leading-none">
                                            {ovr}
                                        </span>
                                    </div>
                                </div>

                                {/* Barres de stats Marvel */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {STAT_LABELS.map((st) => {
                                        const val = star[st.key];
                                        return (
                                            <div
                                                key={st.key}
                                                className="space-y-1"
                                            >
                                                <div className="flex items-center justify-between font-mono text-[11px]">
                                                    <span className="font-bold text-zinc-300">
                                                        {st.label}
                                                    </span>
                                                    <span className="font-black text-white">
                                                        {val} / 100
                                                    </span>
                                                </div>
                                                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                                                    <div
                                                        style={{
                                                            width: `${Math.max(4, Math.min(100, val))}%`,
                                                        }}
                                                        className={`h-full rounded-full ${st.barClass}`}
                                                    />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    );
                })()}

                {/* ============================================================
                    3. FRISE SAGA COMICS (Planche horizontale numérotée #01..#06)
                   ============================================================ */}
                {showcase.layout === 'frise' && (
                    <div className="space-y-3">
                        <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.22em] text-zinc-400">
                            <span>◀ PLANCHE SAGA MARVEL</span>
                            <span>{cards.length} ÉPISODES EXPOSÉS ▶</span>
                        </div>

                        <div className="flex gap-4 overflow-x-auto pb-3 pt-1 snap-x snap-mandatory">
                            {cards.map((card, idx) => (
                                <div
                                    key={`frise-${card.id}-${idx}`}
                                    className="snap-start shrink-0 w-[225px] sm:w-[235px] flex flex-col gap-2"
                                >
                                    <div className="flex items-center justify-between rounded-lg border border-white/10 bg-black/60 px-2.5 py-1">
                                        <span className="font-comic-display text-xs font-black tracking-wider text-[#facc15]">
                                            CHAPITRE #{String(idx + 1).padStart(2, '0')}
                                        </span>
                                        <span className="font-mono text-[10px] font-bold text-zinc-400">
                                            OVR {computeCardOvr(card)}
                                        </span>
                                    </div>
                                    <MarvelCard
                                        card={card}
                                        quantity={getQty(card.id)}
                                        onSelect={(c) =>
                                            onInspectCard?.(c, getQty(c.id))
                                        }
                                    />
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* ============================================================
                    4. ÉQUIPE DE SUPER-HÉROS (Avengers Assemble + Synergies Auto)
                   ============================================================ */}
                {showcase.layout === 'equipe' && (() => {
                    const heroesCount = cards.filter(
                        (c) => c.alignment === 'good'
                    ).length;
                    const villainsCount = cards.filter(
                        (c) => c.alignment === 'bad'
                    ).length;
                    const neutralCount =
                        cards.length - heroesCount - villainsCount;

                    return (
                        <div className="space-y-5">
                            {/* Bandeau Tactique d'Escouade & Synergies Marvel */}
                            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/50 px-4 py-3">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 font-mono font-extrabold text-amber-200">
                                        <Shield className="h-3.5 w-3.5 text-amber-300" />
                                        PUISSANCE ESCOUADE : {averageOvr} OVR
                                    </span>
                                    {heroesCount > 0 && (
                                        <span className="rounded-lg border border-sky-400/35 bg-sky-500/10 px-2.5 py-1 font-mono text-[11px] font-bold text-sky-200">
                                            {heroesCount} Héros
                                        </span>
                                    )}
                                    {villainsCount > 0 && (
                                        <span className="rounded-lg border border-red-400/35 bg-red-500/10 px-2.5 py-1 font-mono text-[11px] font-bold text-red-200">
                                            {villainsCount} Vilain
                                            {villainsCount > 1 ? 's' : ''}
                                        </span>
                                    )}
                                    {neutralCount > 0 && (
                                        <span className="rounded-lg border border-zinc-500/35 bg-white/[0.05] px-2.5 py-1 font-mono text-[11px] font-bold text-zinc-300">
                                            {neutralCount} Neutre
                                            {neutralCount > 1 ? 's' : ''}
                                        </span>
                                    )}
                                </div>

                                {teamSynergies.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        {teamSynergies.map((syn) => (
                                            <span
                                                key={syn.definition.id}
                                                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-[10px] font-extrabold uppercase ${syn.definition.accentColor}`}
                                            >
                                                <Sparkles className="h-3 w-3" />
                                                {syn.definition.name} (×
                                                {syn.countInSquad})
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Formation d'équipe : Leader en tête + escouade (largeur confortable sans rognage des badges OVR) */}
                            <div className="flex flex-wrap items-end justify-center gap-5">
                                {cards.map((card, idx) => {
                                    const isLeader = idx === 0;
                                    return (
                                        <div
                                            key={`team-${card.id}-${idx}`}
                                            className="flex flex-col items-center w-full max-w-[252px]"
                                        >
                                            <div className="mb-2">
                                                {isLeader ? (
                                                    <span className="-skew-x-6 inline-flex items-center gap-1 rounded-[3px] border-2 border-black bg-[#facc15] px-2.5 py-0.5 font-comic-display text-[11px] font-black uppercase tracking-wider text-zinc-950 shadow-[2px_2px_0_#000]">
                                                        <Crown className="h-3 w-3" />
                                                        LEADER
                                                    </span>
                                                ) : (
                                                    <span className="rounded border border-white/10 bg-black/55 px-2 py-0.5 font-mono text-[10px] font-bold text-zinc-400">
                                                        MEMBRE #{idx + 1}
                                                    </span>
                                                )}
                                            </div>
                                            <div
                                                className={`w-full ${
                                                    isLeader
                                                        ? 'ring-2 ring-[#facc15]/60 rounded-2xl'
                                                        : ''
                                                }`}
                                            >
                                                <MarvelCard
                                                    card={card}
                                                    quantity={getQty(card.id)}
                                                    onSelect={(c) =>
                                                        onInspectCard?.(
                                                            c,
                                                            getQty(c.id)
                                                        )
                                                    }
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    );
                })()}

                {/* ============================================================
                    5. DUEL VS (Face-à-Face Comics + Comparateur de Puissance)
                   ============================================================ */}
                {showcase.layout === 'duel' && cards.length >= 2 && (() => {
                    const left = cards[0];
                    const right = cards[1];
                    const leftOvr = computeCardOvr(left);
                    const rightOvr = computeCardOvr(right);
                    const totalOvr = Math.max(1, leftOvr + rightOvr);
                    const leftPct = Math.round((leftOvr / totalOvr) * 100);
                    return (
                        <div className="space-y-6">
                            <div className="grid grid-cols-1 md:grid-cols-11 gap-4 items-center">
                                <div className="md:col-span-5 flex flex-col items-center">
                                    <span className="mb-2 -skew-x-6 rounded-[3px] border-2 border-black bg-sky-400 px-2.5 py-0.5 font-comic-display text-xs font-black uppercase tracking-wider text-zinc-950 shadow-[2px_2px_0_#000]">
                                        CHALLENGER 1 • {leftOvr} OVR
                                    </span>
                                    <div className="w-full max-w-[260px]">
                                        <MarvelCard
                                            card={left}
                                            quantity={getQty(left.id)}
                                            onSelect={(c) =>
                                                onInspectCard?.(
                                                    c,
                                                    getQty(c.id)
                                                )
                                            }
                                        />
                                    </div>
                                </div>

                                {/* Emblème central VS */}
                                <div className="md:col-span-1 flex items-center justify-center py-2">
                                    <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl -rotate-6 border-[3px] border-black bg-gradient-to-br from-[#ec1d24] via-red-600 to-[#facc15] shadow-[4px_4px_0_#000]">
                                        <Zap className="pointer-events-none absolute -top-2.5 -right-2.5 h-5 w-5 text-yellow-300 fill-yellow-300 drop-shadow-[0_0_8px_#facc15]" />
                                        <span className="font-comic-display italic text-3xl font-black text-white comic-text-outline">
                                            VS
                                        </span>
                                    </div>
                                </div>

                                <div className="md:col-span-5 flex flex-col items-center">
                                    <span className="mb-2 -skew-x-6 rounded-[3px] border-2 border-black bg-[#ec1d24] px-2.5 py-0.5 font-comic-display text-xs font-black uppercase tracking-wider text-white shadow-[2px_2px_0_#000]">
                                        CHALLENGER 2 • {rightOvr} OVR
                                    </span>
                                    <div className="w-full max-w-[260px]">
                                        <MarvelCard
                                            card={right}
                                            quantity={getQty(right.id)}
                                            onSelect={(c) =>
                                                onInspectCard?.(
                                                    c,
                                                    getQty(c.id)
                                                )
                                            }
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Jauge de rapport de force */}
                            <div className="rounded-xl border border-white/10 bg-black/55 p-4 space-y-2">
                                <div className="flex items-center justify-between font-mono text-xs font-bold">
                                    <span className="text-sky-300 truncate max-w-[42%]">
                                        {left.name} ({leftOvr})
                                    </span>
                                    <span className="text-[10px] uppercase tracking-widest text-zinc-400">
                                        Rapport de force OVR
                                    </span>
                                    <span className="text-red-300 truncate max-w-[42%] text-right">
                                        ({rightOvr}) {right.name}
                                    </span>
                                </div>
                                <div className="flex h-3 w-full overflow-hidden rounded-full border border-black bg-zinc-900">
                                    <div
                                        style={{ width: `${leftPct}%` }}
                                        className="h-full bg-gradient-to-r from-sky-500 to-cyan-300 transition-all"
                                    />
                                    <div
                                        style={{ width: `${100 - leftPct}%` }}
                                        className="h-full bg-gradient-to-r from-red-500 to-[#ec1d24] transition-all"
                                    />
                                </div>
                            </div>
                        </div>
                    );
                })()}

                {/* ============================================================
                    6. MUR COLLECTOR (Grille vitrée 4 à 8 cartes favorites)
                   ============================================================ */}
                {showcase.layout === 'grille' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
                        {cards.map((card, idx) => (
                            <div
                                key={`grid-${card.id}-${idx}`}
                                className="flex flex-col items-center"
                            >
                                <div className="w-full max-w-[260px]">
                                    <MarvelCard
                                        card={card}
                                        quantity={getQty(card.id)}
                                        onSelect={(c) =>
                                            onInspectCard?.(c, getQty(c.id))
                                        }
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* ============================================================
                    7. TRILOGIE COMICS (Triptyque numéroté 3 cartes)
                   ============================================================ */}
                {showcase.layout === 'trilogie' && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
                        {cards.slice(0, 3).map((card, idx) => (
                            <div
                                key={`trilogy-${card.id}-${idx}`}
                                className={`flex flex-col items-center gap-2.5 ${
                                    idx === 1 ? 'md:-translate-y-2' : ''
                                }`}
                            >
                                <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-black bg-[#facc15] px-3 py-0.5 font-comic-display text-xs font-black uppercase tracking-wider text-zinc-950 shadow-[2px_2px_0_#000]">
                                    TOME #{idx + 1}
                                </span>
                                <div className="w-full max-w-[260px]">
                                    <MarvelCard
                                        card={card}
                                        quantity={getQty(card.id)}
                                        onSelect={(c) =>
                                            onInspectCard?.(c, getQty(c.id))
                                        }
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* ============================================================
                    8. PYRAMIDE SUPRÊME (1 Sommet / 2 Lieutenants / 3 Gardiens)
                   ============================================================ */}
                {showcase.layout === 'pyramide' && (
                    <div className="space-y-6">
                        {cards[0] && (
                            <div className="flex flex-col items-center gap-2">
                                <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-black bg-gradient-to-r from-[#facc15] to-amber-300 px-3.5 py-1 font-comic-display text-xs font-black uppercase tracking-wider text-zinc-950 shadow-[2px_2px_0_#000]">
                                    <Crown className="h-3.5 w-3.5" />
                                    SOMMET SUPRÊME
                                </span>
                                <div className="w-full max-w-[265px]">
                                    <MarvelCard
                                        card={cards[0]}
                                        quantity={getQty(cards[0].id)}
                                        onSelect={(c) =>
                                            onInspectCard?.(c, getQty(c.id))
                                        }
                                    />
                                </div>
                            </div>
                        )}

                        {cards.length > 1 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 max-w-xl mx-auto">
                                {cards.slice(1, 3).map((card, idx) => (
                                    <div
                                        key={`pyr-mid-${card.id}-${idx}`}
                                        className="flex flex-col items-center gap-1.5"
                                    >
                                        <span className="rounded border border-white/15 bg-black/55 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-sky-300">
                                            LIEUTENANT {idx + 1}
                                        </span>
                                        <div className="w-full max-w-[235px]">
                                            <MarvelCard
                                                card={card}
                                                quantity={getQty(card.id)}
                                                onSelect={(c) =>
                                                    onInspectCard?.(
                                                        c,
                                                        getQty(c.id)
                                                    )
                                                }
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {cards.length > 3 && (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 max-w-4xl mx-auto">
                                {cards.slice(3, 6).map((card, idx) => (
                                    <div
                                        key={`pyr-bot-${card.id}-${idx}`}
                                        className="flex flex-col items-center gap-1.5"
                                    >
                                        <span className="rounded border border-white/10 bg-black/55 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-zinc-400">
                                            GARDIEN {idx + 1}
                                        </span>
                                        <div className="w-full max-w-[225px]">
                                            <MarvelCard
                                                card={card}
                                                quantity={getQty(card.id)}
                                                onSelect={(c) =>
                                                    onInspectCard?.(
                                                        c,
                                                        getQty(c.id)
                                                    )
                                                }
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* ============================================================
                    9. DUO DYNAMIQUE (2 Alliés + Puissance Combinée)
                   ============================================================ */}
                {showcase.layout === 'alliance' &&
                    cards.length >= 2 &&
                    (() => {
                        const first = cards[0];
                        const second = cards[1];
                        const combinedOvr =
                            computeCardOvr(first) + computeCardOvr(second);
                        const sameCamp =
                            first.alignment === second.alignment;
                        return (
                            <div className="space-y-6">
                                <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-5">
                                    <div className="flex flex-col items-center gap-2">
                                        <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-0.5 font-mono text-[10px] font-bold uppercase text-emerald-200">
                                            PARTENAIRE 1
                                        </span>
                                        <div className="w-full max-w-[265px]">
                                            <MarvelCard
                                                card={first}
                                                quantity={getQty(first.id)}
                                                onSelect={(c) =>
                                                    onInspectCard?.(
                                                        c,
                                                        getQty(c.id)
                                                    )
                                                }
                                            />
                                        </div>
                                    </div>

                                    <div className="flex flex-col items-center justify-center gap-2 py-2">
                                        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-black bg-gradient-to-br from-[#facc15] to-amber-500 text-zinc-950 shadow-[3px_3px_0_#000]">
                                            <Handshake className="h-7 w-7" />
                                        </div>
                                        <span className="font-comic-display text-xs font-black uppercase tracking-widest text-[#facc15]">
                                            ALLIANCE
                                        </span>
                                    </div>

                                    <div className="flex flex-col items-center gap-2">
                                        <span className="rounded-full border border-sky-400/40 bg-sky-500/15 px-3 py-0.5 font-mono text-[10px] font-bold uppercase text-sky-200">
                                            PARTENAIRE 2
                                        </span>
                                        <div className="w-full max-w-[265px]">
                                            <MarvelCard
                                                card={second}
                                                quantity={getQty(second.id)}
                                                onSelect={(c) =>
                                                    onInspectCard?.(
                                                        c,
                                                        getQty(c.id)
                                                    )
                                                }
                                            />
                                        </div>
                                    </div>
                                </div>

                                {showStats && (
                                    <div className="mx-auto max-w-xl rounded-xl border border-white/10 bg-black/50 p-3.5 flex flex-wrap items-center justify-between gap-3">
                                        <div className="flex items-center gap-2 text-xs text-zinc-300">
                                            <Sparkles className="h-4 w-4 text-[#facc15]" />
                                            <span>
                                                Puissance combinée du duo :
                                            </span>
                                            <strong className="font-comic-display text-base text-[#facc15]">
                                                {combinedOvr} OVR
                                            </strong>
                                        </div>
                                        {sameCamp && (
                                            <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-emerald-200">
                                                Synergie d’alignement active
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })()}

                {/* ============================================================
                    10. GALERIE PRESTIGE (1 Pièce Centrale + 4 Gardes)
                   ============================================================ */}
                {showcase.layout === 'panoramique' && (
                    <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 items-center">
                        {[1, 2, 0, 3, 4].map((cardIdx) => {
                            const card = cards[cardIdx];
                            if (!card) return null;
                            const isCenter = cardIdx === 0;
                            return (
                                <div
                                    key={`pano-${card.id}-${cardIdx}`}
                                    className={`flex flex-col items-center gap-2 ${
                                        isCenter
                                            ? 'order-first lg:order-none lg:scale-105 z-10'
                                            : 'opacity-95'
                                    }`}
                                >
                                    {isCenter && (
                                        <span className="inline-flex items-center gap-1 rounded-full border-2 border-black bg-[#facc15] px-3 py-0.5 font-comic-display text-[10px] font-black uppercase tracking-wider text-zinc-950 shadow-[2px_2px_0_#000]">
                                            <Crown className="h-3 w-3" />
                                            PIÈCE CENTRALE
                                        </span>
                                    )}
                                    <div
                                        className={`w-full ${
                                            isCenter
                                                ? 'max-w-[260px]'
                                                : 'max-w-[215px]'
                                        }`}
                                    >
                                        <MarvelCard
                                            card={card}
                                            quantity={getQty(card.id)}
                                            onSelect={(c) =>
                                                onInspectCard?.(c, getQty(c.id))
                                            }
                                        />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </article>
    );
}
