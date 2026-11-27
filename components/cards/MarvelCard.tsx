'use client';

import React, { useRef, useState } from 'react';
import {
    motion,
    useMotionTemplate,
    useMotionValue,
    useSpring,
} from 'framer-motion';
import { CardRarity, MarvelCard as MarvelCardType } from '@/types/tcg';
import { Sparkles, ShieldAlert, Swords } from 'lucide-react';

interface MarvelCardProps {
    card: MarvelCardType;
    quantity?: number;
    isNew?: boolean;
    locked?: boolean;
    onRecycleOne?: (cardId: number) => void;
    recycling?: boolean;
}

const RARITY_STYLES: Record<
    CardRarity,
    {
        label: string;
        border: string;
        badgeBg: string;
        glow: string;
        accentText: string;
        holoOpacity: number;
    }
> = {
    common: {
        label: 'COMMUNE',
        border: 'border-zinc-600/80',
        badgeBg: 'bg-zinc-800 text-zinc-200 border-zinc-600',
        glow: 'shadow-zinc-950/60',
        accentText: 'text-zinc-300',
        holoOpacity: 0,
    },
    rare: {
        label: 'RARE',
        border: 'border-sky-500/80',
        badgeBg: 'bg-sky-950/90 text-sky-300 border-sky-500/50',
        glow: 'shadow-sky-950/50',
        accentText: 'text-sky-400',
        holoOpacity: 0.12,
    },
    epic: {
        label: 'ÉPIQUE',
        border: 'border-purple-500/90',
        badgeBg: 'bg-purple-950/90 text-purple-300 border-purple-500/50',
        glow: 'shadow-purple-900/50',
        accentText: 'text-purple-400',
        holoOpacity: 0.25,
    },
    legendary: {
        label: 'LÉGENDAIRE',
        border: 'border-amber-400',
        badgeBg: 'bg-amber-950/90 text-amber-300 border-amber-400/60',
        glow: 'shadow-amber-900/50',
        accentText: 'text-amber-300',
        holoOpacity: 0.38,
    },
    mythic: {
        label: 'MYTHIQUE',
        border: 'border-rose-500',
        badgeBg: 'bg-gradient-to-r from-rose-600/90 to-orange-500/90 text-white border-rose-300/60',
        glow: 'shadow-rose-900/60',
        accentText: 'text-rose-400',
        holoOpacity: 0.5,
    },
};

export function MarvelCard({
                               card,
                               quantity,
                               isNew = false,
                               locked = false,
                               onRecycleOne,
                               recycling = false,
                           }: MarvelCardProps) {
    const cardRef = useRef<HTMLDivElement>(null);
    const [imgError, setImgError] = useState(false);

    const mouseX = useMotionValue(0.5);
    const mouseY = useMotionValue(0.5);
    const sheenX = useMotionValue(50);
    const sheenY = useMotionValue(50);

    const rotateX = useSpring(useMotionValue(0), { stiffness: 260, damping: 24 });
    const rotateY = useSpring(useMotionValue(0), { stiffness: 260, damping: 24 });

    const sheenBackground = useMotionTemplate`radial-gradient(circle at ${sheenX}% ${sheenY}%, rgba(255,255,255,0.42), transparent 58%)`;

    const style = RARITY_STYLES[card.rarity];
    const avgPower = Math.round(
        (card.intelligence +
            card.strength +
            card.speed +
            card.durability +
            card.power +
            card.combat) / 6
    );

    function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
        if (locked || !cardRef.current) return;
        const rect = cardRef.current.getBoundingClientRect();
        const xPct = (e.clientX - rect.left) / rect.width;
        const yPct = (e.clientY - rect.top) / rect.height;

        mouseX.set(xPct);
        mouseY.set(yPct);
        sheenX.set(xPct * 100);
        sheenY.set(yPct * 100);

        rotateX.set((0.5 - yPct) * 18);
        rotateY.set((xPct - 0.5) * 18);
    }

    function handleMouseLeave() {
        rotateX.set(0);
        rotateY.set(0);
        sheenX.set(50);
        sheenY.set(50);
    }

    const statList = [
        { label: 'INT', value: card.intelligence },
        { label: 'STR', value: card.strength },
        { label: 'SPD', value: card.speed },
        { label: 'DUR', value: card.durability },
        { label: 'PWR', value: card.power },
        { label: 'CMB', value: card.combat },
    ];
    const imgSrc = card.image_url?.includes('superherodb.com')
        ? `/api/image?url=${encodeURIComponent(card.image_url)}`
        : card.image_url;

    return (
        <div style={{ perspective: 900 }} className="relative select-none">
            <motion.div
                ref={cardRef}
                onMouseMove={handleMouseMove}
                onMouseLeave={handleMouseLeave}
                style={{
                    rotateX,
                    rotateY,
                    transformStyle: 'preserve-3d',
                }}
                className={`group relative overflow-hidden rounded-2xl border-2 ${style.border} bg-zinc-950 shadow-xl ${style.glow} transition-shadow duration-300 ${
                    locked ? 'opacity-45 grayscale' : ''
                }`}
            >
                {/* Reflet holographique dynamique */}
                {!locked && style.holoOpacity > 0 && (
                    <motion.div
                        style={{
                            background: sheenBackground,
                            opacity: style.holoOpacity,
                        }}
                        className="pointer-events-none absolute inset-0 z-20 mix-blend-screen transition-opacity duration-300"
                    />
                )}

                {/* En-tête : Rareté & Score moyen */}
                <div className="relative z-10 flex items-center justify-between px-3 pt-2.5 pb-1.5 bg-gradient-to-b from-zinc-900 to-zinc-950">
          <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold tracking-wider ${style.badgeBg}`}
          >
            {card.rarity === 'mythic' && <Sparkles className="w-3 h-3" />}
              {style.label}
          </span>

                    <div className="flex items-center gap-1.5">
                        {isNew && (
                            <span className="rounded-md bg-emerald-500/20 border border-emerald-400/50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                NEW
              </span>
                        )}
                        {typeof quantity === 'number' && quantity > 0 && (
                            <span className="rounded-md bg-zinc-800 border border-zinc-700 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-zinc-200">
                x{quantity}
              </span>
                        )}
                        <span className="rounded-md bg-zinc-900 border border-zinc-800 px-2 py-0.5 text-xs font-mono font-bold text-white">
              OVR {avgPower}
            </span>
                    </div>
                </div>

                {/* Visuel du personnage */}
                <div className="relative h-48 w-full bg-zinc-900 overflow-hidden border-y border-zinc-800/80">
                    {!imgError && imgSrc ? (
                        <img
                            src={imgSrc}
                            alt={card.name}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={() => setImgError(true)}
                            className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
                        />
                    ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-zinc-800 to-zinc-950 text-zinc-500">
                            <Swords className="w-8 h-8 mb-1 opacity-60" />
                            <span className="text-xs font-medium">{card.name}</span>
                        </div>
                    )}

                    {/* Badge alignement */}
                    <span
                        className={`absolute bottom-2 left-2 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide backdrop-blur-md ${
                            card.alignment === 'good'
                                ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/30'
                                : card.alignment === 'bad'
                                    ? 'bg-red-950/80 text-red-300 border border-red-500/30'
                                    : 'bg-zinc-900/80 text-zinc-300 border border-zinc-700/50'
                        }`}
                    >
            {card.alignment === 'good'
                ? 'Héros'
                : card.alignment === 'bad'
                    ? 'Vilain'
                    : 'Neutre'}
          </span>
                </div>

                {/* Nom & Statistiques */}
                <div className="relative z-10 p-3 space-y-2.5 bg-zinc-950">
                    <div>
                        <h3 className={`font-bold text-sm truncate ${style.accentText}`}>
                            {card.name}
                        </h3>
                        <p className="text-[11px] text-zinc-500 truncate">
                            {card.full_name && card.full_name !== '-'
                                ? card.full_name
                                : 'Archive Marvel'}
                        </p>
                    </div>

                    <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                        {statList.map((st) => (
                            <div key={st.label} className="space-y-0.5">
                                <div className="flex justify-between text-[10px] font-mono">
                                    <span className="text-zinc-400">{st.label}</span>
                                    <span className="text-zinc-200">{st.value}</span>
                                </div>
                                <div className="h-1 w-full rounded-full bg-zinc-800 overflow-hidden">
                                    <div
                                        style={{ width: `${st.value}%` }}
                                        className="h-full rounded-full bg-gradient-to-r from-red-600 to-amber-400"
                                    />
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Bouton rapide recycler 1 doublon si quantity > 1 */}
                    {typeof quantity === 'number' && quantity > 1 && onRecycleOne && (
                        <button
                            type="button"
                            disabled={recycling}
                            onClick={() => onRecycleOne(card.id)}
                            className="mt-1 w-full flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 disabled:opacity-50 py-1.5 text-[11px] font-semibold text-amber-300 transition cursor-pointer"
                        >
                            <ShieldAlert className="w-3.5 h-3.5" />
                            Recycler 1 doublon
                        </button>
                    )}
                </div>
            </motion.div>
        </div>
    );
}