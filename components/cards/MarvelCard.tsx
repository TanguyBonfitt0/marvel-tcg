'use client';

import React, { useRef, useState } from 'react';
import Image from 'next/image';
import {
    motion,
    useMotionTemplate,
    useMotionValue,
    useSpring,
} from 'framer-motion';
import { CardRarity, MarvelCard as MarvelCardType } from '@/types/tcg';
import { RECYCLE_VALUES } from '@/services/tcg-config';
import { Coins, Lock, Recycle, Sparkles, Swords } from 'lucide-react';

interface MarvelCardProps {
    card: MarvelCardType;
    quantity?: number;
    isNew?: boolean;
    locked?: boolean;
    onRecycleOne?: (cardId: number) => void;
    recycling?: boolean;
    onSelect?: (card: MarvelCardType) => void;
}

export const CARD_RARITY_THEME: Record<
    CardRarity,
    {
        label: string;
        frameGradient: string;
        innerTrim: string;
        badgeClass: string;
        ovrBg: string;
        nameAccent: string;
        statBar: string;
        holoOpacity: number;
        shadowClass: string;
    }
> = {
    common: {
        label: 'COMMUNE',
        frameGradient: 'from-slate-500 via-slate-700 to-slate-900',
        innerTrim: 'border-slate-500/30',
        badgeClass: 'bg-slate-800/95 text-slate-200 border-slate-500/50',
        ovrBg: 'from-slate-700 to-slate-900 text-slate-100 border-slate-400/50',
        nameAccent: 'text-white',
        statBar: 'from-slate-400 to-slate-200',
        holoOpacity: 0.08,
        shadowClass: 'shadow-[0_14px_30px_-10px_rgba(0,0,0,0.85)]',
    },
    rare: {
        label: 'RARE',
        frameGradient: 'from-sky-400 via-sky-600 to-slate-900',
        innerTrim: 'border-sky-400/40',
        badgeClass: 'bg-sky-950/95 text-sky-200 border-sky-400/60',
        ovrBg: 'from-sky-500 to-sky-900 text-white border-sky-300/70',
        nameAccent: 'text-sky-200',
        statBar: 'from-sky-500 to-cyan-300',
        holoOpacity: 0.2,
        shadowClass: 'shadow-[0_16px_34px_-10px_rgba(14,165,233,0.35)]',
    },
    epic: {
        label: 'ÉPIQUE',
        frameGradient: 'from-emerald-300 via-emerald-600 to-teal-950',
        innerTrim: 'border-emerald-400/45',
        badgeClass: 'bg-emerald-950/95 text-emerald-200 border-emerald-400/60',
        ovrBg: 'from-emerald-500 to-teal-900 text-white border-emerald-300/70',
        nameAccent: 'text-emerald-200',
        statBar: 'from-emerald-500 to-teal-300',
        holoOpacity: 0.3,
        shadowClass: 'shadow-[0_18px_36px_-10px_rgba(16,185,129,0.38)]',
    },
    legendary: {
        label: 'LÉGENDAIRE',
        frameGradient: 'from-amber-200 via-amber-500 to-amber-900',
        innerTrim: 'border-amber-300/55',
        badgeClass: 'bg-amber-950/95 text-amber-200 border-amber-400/70',
        ovrBg: 'from-amber-400 to-amber-700 text-zinc-950 border-amber-200',
        nameAccent: 'text-amber-200',
        statBar: 'from-amber-500 to-yellow-300',
        holoOpacity: 0.42,
        shadowClass: 'shadow-[0_20px_42px_-10px_rgba(245,158,11,0.46)]',
    },
    mythic: {
        label: 'MYTHIQUE',
        frameGradient: 'from-[#ec1d24] via-amber-400 to-[#9e0e13]',
        innerTrim: 'border-amber-300/65',
        badgeClass:
            'bg-gradient-to-r from-[#ec1d24] to-amber-600 text-white border-amber-200/80',
        ovrBg: 'from-[#ec1d24] via-red-600 to-amber-500 text-white border-amber-200',
        nameAccent: 'text-amber-100',
        statBar: 'from-[#ec1d24] via-orange-400 to-amber-300',
        holoOpacity: 0.55,
        shadowClass: 'shadow-[0_22px_48px_-8px_rgba(236,29,36,0.55)]',
    },
};

export function getCardImageSrc(imageUrl: string | undefined | null): string {
    if (!imageUrl) return '';
    return imageUrl.includes('superherodb.com')
        ? `/api/image?url=${encodeURIComponent(imageUrl)}`
        : imageUrl;
}

export function computeCardOvr(card: MarvelCardType): number {
    return Math.round(
        (card.intelligence +
            card.strength +
            card.speed +
            card.durability +
            card.power +
            card.combat) /
            6
    );
}

export function MarvelCard({
    card,
    quantity,
    isNew = false,
    locked = false,
    onRecycleOne,
    recycling = false,
    onSelect,
}: MarvelCardProps) {
    const cardRef = useRef<HTMLDivElement>(null);
    const [imgError, setImgError] = useState(false);

    const sheenX = useMotionValue(50);
    const sheenY = useMotionValue(50);
    const foilAngle = useMotionValue(125);

    const rotateX = useSpring(useMotionValue(0), { stiffness: 260, damping: 22 });
    const rotateY = useSpring(useMotionValue(0), { stiffness: 260, damping: 22 });

    const sheenBackground = useMotionTemplate`radial-gradient(circle at ${sheenX}% ${sheenY}%, rgba(255,255,255,0.52), rgba(255,255,255,0.12) 28%, transparent 62%)`;
    const foilBandBackground = useMotionTemplate`linear-gradient(${foilAngle}deg, transparent 22%, rgba(255,255,255,0.22) 44%, rgba(251,191,36,0.24) 50%, rgba(56,189,248,0.2) 56%, transparent 78%)`;

    const theme = CARD_RARITY_THEME[card.rarity];
    const avgPower = computeCardOvr(card);
    const serialNumber = `#${String(card.id).padStart(3, '0')}`;
    const recycleGain = RECYCLE_VALUES[card.rarity];
    const imgSrc = getCardImageSrc(card.image_url);

    function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
        if (locked || !cardRef.current) return;
        const rect = cardRef.current.getBoundingClientRect();
        const xPct = (e.clientX - rect.left) / rect.width;
        const yPct = (e.clientY - rect.top) / rect.height;

        sheenX.set(xPct * 100);
        sheenY.set(yPct * 100);
        foilAngle.set(105 + xPct * 50);

        rotateX.set((0.5 - yPct) * 16);
        rotateY.set((xPct - 0.5) * 16);
    }

    function handleMouseLeave() {
        rotateX.set(0);
        rotateY.set(0);
        sheenX.set(50);
        sheenY.set(50);
    }

    const statList = [
        { label: 'INT', value: card.intelligence },
        { label: 'FOR', value: card.strength },
        { label: 'VIT', value: card.speed },
        { label: 'END', value: card.durability },
        { label: 'PUI', value: card.power },
        { label: 'CMB', value: card.combat },
    ];

    /* État verrouillé : véritable emplacement d'album classifié S.H.I.E.L.D. */
    if (locked) {
        return (
            <div className="relative select-none rounded-2xl p-[2px] bg-gradient-to-b from-zinc-800/80 to-zinc-950 shadow-lg">
                <div className="relative flex flex-col justify-between overflow-hidden rounded-[14px] bg-[#0a0d14] border border-white/[0.04] min-h-[372px] p-4 bg-comic-halftone">
                    <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] font-bold tracking-widest text-zinc-500">
                            {serialNumber}
                        </span>
                        <span className="rounded border border-zinc-800 bg-zinc-900/90 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                            {theme.label}
                        </span>
                    </div>

                    <div className="my-auto flex flex-col items-center justify-center py-8 text-center">
                        <div className="relative mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900/80 text-zinc-600 shadow-inner">
                            <Lock className="w-7 h-7" />
                        </div>
                        <span className="font-comic-display text-base font-bold tracking-wider text-zinc-500">
                            DOSSIER CLASSIFIÉ
                        </span>
                        <span className="mt-1 font-mono text-[11px] text-zinc-600 max-w-[160px] truncate">
                            {card.name}
                        </span>
                    </div>

                    <div className="flex items-center justify-between border-t border-zinc-800/80 pt-2.5 text-[10px] font-mono text-zinc-600">
                        <span>ARCHIVES S.H.I.E.L.D.</span>
                        <span>NON DÉBLOQUÉ</span>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div style={{ perspective: 1000 }} className="relative select-none">
            <motion.div
                ref={cardRef}
                onMouseMove={handleMouseMove}
                onMouseLeave={handleMouseLeave}
                onClick={() => onSelect?.(card)}
                style={{
                    rotateX,
                    rotateY,
                    transformStyle: 'preserve-3d',
                }}
                className={`group relative rounded-2xl p-[2.5px] bg-gradient-to-br ${theme.frameGradient} ${theme.shadowClass} transition-shadow duration-300 ${
                    onSelect ? 'cursor-pointer' : ''
                } ${card.rarity === 'mythic' ? 'mythic-foil-sheen' : ''}`}
            >
                <div
                    className={`relative overflow-hidden rounded-[14px] bg-[#090b10] border ${theme.innerTrim}`}
                >
                    {/* Double reflet holographique réactif (Foil Collector) */}
                    <motion.div
                        style={{
                            background: sheenBackground,
                            opacity: theme.holoOpacity,
                        }}
                        className="pointer-events-none absolute inset-0 z-30 mix-blend-screen"
                    />
                    {card.rarity !== 'common' && (
                        <motion.div
                            style={{
                                background: foilBandBackground,
                                opacity: theme.holoOpacity * 0.85,
                            }}
                            className="pointer-events-none absolute inset-0 z-30 mix-blend-color-dodge"
                        />
                    )}

                    {/* Zone Portrait Full-Art façon Marvel Snap / Upper Deck */}
                    <div className="relative h-60 w-full overflow-hidden bg-[#111520]">
                        {!imgError && imgSrc ? (
                            <Image
                                src={imgSrc}
                                alt={card.name}
                                fill
                                sizes="280px"
                                unoptimized
                                referrerPolicy="no-referrer"
                                onError={() => setImgError(true)}
                                className="object-cover object-top transition-transform duration-500 ease-out group-hover:scale-108"
                            />
                        ) : (
                            <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#1a1f2e] to-[#090b10] text-zinc-400 bg-comic-halftone">
                                <Swords className="w-10 h-10 mb-2 text-[#ec1d24]/80" />
                                <span className="font-comic-display text-base font-bold">
                                    {card.name}
                                </span>
                            </div>
                        )}

                        {/* Trame comics subtile et vignettage cinématique */}
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090b10] via-[#090b10]/20 to-black/35" />

                        {/* Barre supérieure flottante : Rareté + Numéro + Médaillon OVR */}
                        <div className="absolute inset-x-2.5 top-2.5 z-20 flex items-start justify-between gap-1.5">
                            <div className="flex flex-col items-start gap-1">
                                <span
                                    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-comic-display text-[11px] font-extrabold tracking-wider backdrop-blur-md shadow-md ${theme.badgeClass}`}
                                >
                                    {(card.rarity === 'mythic' || card.rarity === 'legendary') && (
                                        <Sparkles className="w-3 h-3" />
                                    )}
                                    {theme.label}
                                </span>

                                <div className="flex items-center gap-1">
                                    <span className="rounded bg-black/70 px-1.5 py-0.5 font-mono text-[9px] font-bold text-zinc-300 backdrop-blur-sm">
                                        {serialNumber}
                                    </span>
                                    {isNew && (
                                        <span className="rounded bg-[#ec1d24] px-1.5 py-0.5 font-comic-display text-[10px] font-black tracking-wider text-white shadow-[0_0_10px_rgba(236,29,36,0.8)]">
                                            NOUVEAU
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Médaillon Puissance OVR & Quantité */}
                            <div className="flex flex-col items-end gap-1">
                                <div
                                    className={`flex flex-col items-center justify-center rounded-lg border bg-gradient-to-b px-2 py-1 leading-none shadow-lg ${theme.ovrBg}`}
                                >
                                    <span className="font-mono text-[8px] font-bold uppercase opacity-80">
                                        OVR
                                    </span>
                                    <span className="font-mono text-sm font-black">
                                        {avgPower}
                                    </span>
                                </div>

                                {typeof quantity === 'number' && quantity > 0 && (
                                    <span className="rounded border border-white/20 bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white backdrop-blur-md">
                                        ×{quantity}
                                    </span>
                                )}
                            </div>
                        </div>

                        {/* Cartouche Nom du Personnage façon couverture Marvel */}
                        <div className="absolute inset-x-3 bottom-2 z-20 flex items-end justify-between gap-2">
                            <div className="min-w-0">
                                <div className="mb-1 flex items-center gap-1.5">
                                    <span className="marvel-brick px-1.5 py-[1px] text-[9px]">
                                        MARVEL
                                    </span>
                                    <span
                                        className={`rounded px-1.5 py-[1px] font-mono text-[9px] font-bold uppercase tracking-wider backdrop-blur-md ${
                                            card.alignment === 'good'
                                                ? 'bg-sky-950/85 text-sky-300 border border-sky-400/30'
                                                : card.alignment === 'bad'
                                                  ? 'bg-red-950/85 text-red-300 border border-red-400/30'
                                                  : 'bg-zinc-900/85 text-amber-200 border border-amber-400/30'
                                        }`}
                                    >
                                        {card.alignment === 'good'
                                            ? 'Héros'
                                            : card.alignment === 'bad'
                                              ? 'Vilain'
                                              : 'Anti-Héros'}
                                    </span>
                                </div>
                                <h3
                                    className={`font-comic-display italic text-xl font-black leading-none tracking-wide truncate drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] ${theme.nameAccent}`}
                                >
                                    {card.name}
                                </h3>
                                <p className="text-[11px] font-medium text-zinc-400 truncate">
                                    {card.full_name && card.full_name !== '-'
                                        ? card.full_name
                                        : 'Archives Officielles Marvel'}
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Panneau Tactique des 6 Powerstats */}
                    <div className="relative z-20 space-y-2.5 bg-[#090b10] px-3 pb-3 pt-2 border-t border-white/[0.06]">
                        <div className="grid grid-cols-3 gap-x-2.5 gap-y-1.5">
                            {statList.map((st) => (
                                <div key={st.label} className="space-y-0.5">
                                    <div className="flex items-center justify-between font-mono text-[9px]">
                                        <span className="text-zinc-500 font-bold">{st.label}</span>
                                        <span className="text-zinc-200 font-bold">{st.value}</span>
                                    </div>
                                    <div className="h-1 w-full rounded-full bg-zinc-800/90 overflow-hidden">
                                        <div
                                            style={{ width: `${st.value}%` }}
                                            className={`h-full rounded-full bg-gradient-to-r ${theme.statBar}`}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Bouton rapide Forge / Recyclage si doublon */}
                        {typeof quantity === 'number' && quantity > 1 && onRecycleOne && (
                            <button
                                type="button"
                                disabled={recycling}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onRecycleOne(card.id);
                                }}
                                className="w-full flex items-center justify-between rounded-lg border border-amber-400/30 bg-amber-500/10 hover:bg-amber-500/20 disabled:opacity-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 transition cursor-pointer"
                            >
                                <span className="inline-flex items-center gap-1.5">
                                    <Recycle className="w-3.5 h-3.5 text-amber-400" />
                                    Recycler 1 doublon
                                </span>
                                <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-amber-300">
                                    <Coins className="w-3 h-3" />+{recycleGain}
                                </span>
                            </button>
                        )}
                    </div>
                </div>
            </motion.div>
        </div>
    );
}