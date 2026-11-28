'use client';

import React from 'react';
import Image from 'next/image';
import { CARD_RARITY_THEME, computeCardOvr } from '@/components/cards/MarvelCard';
import { resolveMarvelCardImage } from '@/lib/marvel-catalog';
import { CardRarity, MarvelCard } from '@/types/tcg';
import { Check, Eye, Sparkles, X } from 'lucide-react';

interface TradeCardTileProps {
    card: MarvelCard;
    /** Badge contextuel (ex: "NOUVELLE", "×2", "MANQUANTE") */
    statusTag?: {
        label: string;
        tone: 'emerald' | 'amber' | 'red' | 'sky' | 'zinc';
    } | null;
    onInspect?: (card: MarvelCard) => void;
    onRemove?: () => void;
    compact?: boolean;
}

const RARITY_BORDER_GLOW: Record<CardRarity, string> = {
    common: 'border-slate-500/45 bg-slate-900/90',
    rare: 'border-sky-400/55 bg-sky-950/60 shadow-[0_6px_18px_-6px_rgba(56,189,248,0.35)]',
    epic: 'border-purple-400/65 bg-purple-950/60 shadow-[0_6px_20px_-6px_rgba(168,85,247,0.45)]',
    legendary:
        'border-amber-400/75 bg-amber-950/55 shadow-[0_8px_24px_-6px_rgba(251,191,36,0.5)]',
    mythic: 'border-[#ec1d24]/85 bg-red-950/60 shadow-[0_8px_26px_-6px_rgba(236,29,36,0.6)]',
};

const TONE_CLASSES: Record<
    NonNullable<TradeCardTileProps['statusTag']>['tone'],
    string
> = {
    emerald:
        'border-emerald-400/50 bg-emerald-500/20 text-emerald-200',
    amber: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
    red: 'border-red-400/50 bg-red-500/20 text-red-200',
    sky: 'border-sky-400/50 bg-sky-500/20 text-sky-200',
    zinc: 'border-white/15 bg-black/65 text-zinc-300',
};

export function TradeCardTile({
    card,
    statusTag,
    onInspect,
    onRemove,
    compact = false,
}: TradeCardTileProps) {
    const theme = CARD_RARITY_THEME[card.rarity];
    const ovr = computeCardOvr(card);
    const imgSrc = resolveMarvelCardImage(card.id, card.image_url);

    return (
        <div
            className={`group relative overflow-hidden rounded-xl border transition-transform duration-200 hover:-translate-y-0.5 ${
                RARITY_BORDER_GLOW[card.rarity]
            } ${compact ? 'w-[104px] sm:w-[116px]' : 'w-[118px] sm:w-[134px]'}`}
        >
            {/* Bandeau supérieur Comics #1 pour les Mythiques */}
            {card.rarity === 'mythic' && (
                <div className="flex items-center justify-between bg-[#ec1d24] px-1.5 py-0.5 font-comic-display text-[8px] font-black tracking-wider text-white">
                    <span>MARVEL #1</span>
                    <span className="text-amber-200">MYTHIC</span>
                </div>
            )}

            <div
                onClick={() => onInspect?.(card)}
                role={onInspect ? 'button' : undefined}
                tabIndex={onInspect ? 0 : undefined}
                onKeyDown={(e) => {
                    if (onInspect && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        onInspect(card);
                    }
                }}
                className={`relative aspect-[3/4] w-full overflow-hidden bg-zinc-950 ${
                    onInspect ? 'cursor-pointer' : ''
                }`}
            >
                {imgSrc ? (
                    <Image
                        src={imgSrc}
                        alt={card.name}
                        fill
                        sizes="150px"
                        unoptimized
                        className="object-cover object-top transition-transform duration-300 group-hover:scale-105"
                    />
                ) : (
                    <div className="flex h-full w-full items-center justify-center font-comic-display text-xs text-zinc-500">
                        #{card.id}
                    </div>
                )}

                {/* Reflet foil subtil Épique / Légendaire / Mythique */}
                {(card.rarity === 'epic' ||
                    card.rarity === 'legendary' ||
                    card.rarity === 'mythic') && (
                    <div
                        className="pointer-events-none absolute inset-0 opacity-35 mix-blend-screen"
                        style={{
                            background:
                                card.rarity === 'epic'
                                    ? 'linear-gradient(125deg, transparent 20%, rgba(192,132,252,0.5) 48%, transparent 75%)'
                                    : card.rarity === 'legendary'
                                    ? 'linear-gradient(125deg, transparent 20%, rgba(251,191,36,0.55) 50%, transparent 78%)'
                                    : 'linear-gradient(125deg, rgba(236,29,36,0.45) 0%, rgba(251,191,36,0.55) 50%, rgba(56,189,248,0.45) 100%)',
                        }}
                    />
                )}

                {/* Dégradé bas lisibilité */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black via-black/65 to-transparent" />

                {/* OVR */}
                <div
                    className={`absolute left-1.5 top-1.5 rounded-md border bg-gradient-to-b px-1.5 py-0.5 font-mono text-[10px] font-extrabold leading-none ${theme.ovrBg}`}
                >
                    {ovr}
                </div>

                {/* Bouton retrait (dans le compositeur d'échange) */}
                {onRemove && (
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            onRemove();
                        }}
                        title="Retirer cette carte"
                        className="absolute right-1.5 top-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full border border-white/25 bg-black/80 text-zinc-200 hover:bg-[#ec1d24] hover:text-white transition cursor-pointer"
                    >
                        <X className="h-3 w-3" />
                    </button>
                )}

                {/* Icône inspection au survol */}
                {onInspect && !onRemove && (
                    <div className="pointer-events-none absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-zinc-200 opacity-0 transition-opacity group-hover:opacity-100">
                        <Eye className="h-3 w-3" />
                    </div>
                )}

                {/* Infos bas de carte */}
                <div className="absolute inset-x-1.5 bottom-1.5 flex flex-col gap-1">
                    {statusTag && (
                        <span
                            className={`inline-flex w-fit items-center gap-0.5 rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider leading-none ${
                                TONE_CLASSES[statusTag.tone]
                            }`}
                        >
                            {statusTag.tone === 'emerald' && (
                                <Sparkles className="h-2.5 w-2.5" />
                            )}
                            {statusTag.tone === 'sky' && (
                                <Check className="h-2.5 w-2.5" />
                            )}
                            {statusTag.label}
                        </span>
                    )}

                    <p className="truncate font-comic-display text-xs font-bold tracking-wide text-white leading-tight">
                        {card.name}
                    </p>
                    <span
                        className={`w-fit rounded border px-1 py-[1px] font-mono text-[8px] font-bold uppercase tracking-wider ${theme.badgeClass}`}
                    >
                        {theme.label}
                    </span>
                </div>
            </div>
        </div>
    );
}
