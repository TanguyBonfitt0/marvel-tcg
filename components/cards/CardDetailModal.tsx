'use client';

import React, { useCallback, useState } from 'react';
import dynamic from 'next/dynamic';
import { AnimatePresence, motion } from 'framer-motion';
import { normalizeCardRarity, normalizeCardType } from '@/lib/marvel-catalog';
import { MarvelCard as MarvelCardType } from '@/types/tcg';
import { MarvelCard, CARD_RARITY_THEME, computeCardOvr } from '@/components/cards/MarvelCard';
import { useDisplayMode } from '@/components/providers/DisplayModeProvider';
import { RECYCLE_VALUES } from '@/services/tcg-config';
import { Building2, Coins, Recycle, Shield, X } from 'lucide-react';

const ThreeCardCanvas = dynamic(
    () =>
        import('@/components/3d/ThreeCardCanvas').then(
            (m) => m.ThreeCardCanvas
        ),
    { ssr: false }
);

interface CardDetailModalProps {
    card: MarvelCardType | null;
    quantity?: number;
    onClose: () => void;
    onRecycleOne?: (cardId: number) => void;
    recycling?: boolean;
}

export function CardDetailModal({
    card,
    quantity = 0,
    onClose,
    onRecycleOne,
    recycling = false,
}: CardDetailModalProps) {
    const { effectiveMode } = useDisplayMode();
    const [webglBroken, setWebglBroken] = useState(false);

    const handleFallback = useCallback(() => {
        setWebglBroken(true);
    }, []);

    if (!card) return null;

    const rarity = normalizeCardRarity(card.rarity, card);
    const isBuilding = normalizeCardType(card.card_type) === 'building';
    const theme = CARD_RARITY_THEME[rarity];
    const ovr = computeCardOvr(card);
    const recycleValue = RECYCLE_VALUES[rarity];

    const detailedStats = [
        { label: 'Intelligence Tactique', code: 'INT', value: card.intelligence },
        { label: 'Force Brute', code: 'FOR', value: card.strength },
        { label: 'Vitesse & Réflexes', code: 'VIT', value: card.speed },
        { label: 'Endurance & Armure', code: 'END', value: card.durability },
        { label: 'Projection Énergétique', code: 'PUI', value: card.power },
        { label: 'Maîtrise du Combat', code: 'CMB', value: card.combat },
    ];

    const showThreeD = effectiveMode === '3d' && !webglBroken;

    return (
        <AnimatePresence>
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={onClose}
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/92 p-3 sm:p-4"
            >
                <motion.div
                    initial={{ opacity: 0, scale: 0.92, y: 16 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.94, y: 12 }}
                    onClick={(e) => e.stopPropagation()}
                    className="relative max-h-[90dvh] overflow-y-auto md:max-h-none md:overflow-hidden w-full max-w-3xl rounded-2xl surface-comic-panel p-4 sm:p-6 md:p-8"
                >
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Fermer"
                        className="absolute right-3 top-3 md:right-4 md:top-4 z-20 rounded-lg border-2 border-black bg-zinc-900 hover:bg-[#ec1d24] p-2 text-zinc-200 hover:text-white shadow-[2px_2px_0_#000] transition cursor-pointer"
                    >
                        <X className="w-4 h-4" />
                    </button>

                    <div className="grid grid-cols-1 md:grid-cols-[290px_1fr] gap-5 md:gap-7 items-center">
                        {/* Visuel de la carte */}
                        <div className="mx-auto flex w-full max-w-[290px] flex-col items-center">
                            {showThreeD ? (
                                <ThreeCardCanvas
                                    card={card}
                                    quantity={quantity > 0 ? quantity : undefined}
                                    onFallback={handleFallback}
                                />
                            ) : (
                                <div className="w-full max-w-[240px] md:max-w-[265px]">
                                    <MarvelCard
                                        card={card}
                                        quantity={quantity > 0 ? quantity : undefined}
                                    />
                                </div>
                            )}
                        </div>

                        {/* Dossier Analytique S.H.I.E.L.D. */}
                        <div className="space-y-5">
                            <div>
                                <div className="flex flex-wrap items-center gap-2 mb-2">
                                    <span className="marvel-brick px-2 py-0.5 text-xs">MARVEL</span>
                                    <span
                                        className={`rounded border px-2 py-0.5 font-comic-display text-xs font-bold tracking-wider ${theme.badgeClass}`}
                                    >
                                        {theme.label}
                                    </span>
                                    {isBuilding && (
                                        <span className="inline-flex items-center gap-1 rounded border border-sky-400/50 bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] font-black uppercase tracking-wider text-sky-200">
                                            <Building2 className="w-3 h-3" />
                                            BÂTIMENT
                                        </span>
                                    )}
                                    <span className="font-mono text-xs text-zinc-400">
                                        DOSSIER #{String(card.id).padStart(3, '0')}
                                    </span>
                                </div>

                                <h2 className="font-comic-display italic text-3xl sm:text-4xl font-black text-white leading-none">
                                    {card.name}
                                </h2>
                                <p className="mt-1 text-sm text-zinc-400">
                                    {isBuilding
                                        ? 'Localisation :'
                                        : 'Identité civile :'}{' '}
                                    <span className="text-zinc-200 font-medium">
                                        {card.full_name && card.full_name !== '-'
                                            ? card.full_name
                                            : isBuilding
                                              ? 'Coordonnées classifiées'
                                              : 'Confidentielle / Inconnue'}
                                    </span>
                                </p>
                            </div>

                            {/* Résumé OVR & Exemplaires */}
                            <div className="grid grid-cols-3 gap-3">
                                <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                                    <div className="font-mono text-[10px] uppercase text-zinc-400">
                                        Indice OVR
                                    </div>
                                    <div className="mt-0.5 font-mono text-xl font-black text-white">
                                        {ovr}{' '}
                                        <span className="text-xs font-normal text-zinc-500">
                                            / 100
                                        </span>
                                    </div>
                                </div>
                                <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                                    <div className="font-mono text-[10px] uppercase text-zinc-400">
                                        Exemplaires
                                    </div>
                                    <div className="mt-0.5 font-mono text-xl font-black text-white">
                                        ×{quantity}
                                    </div>
                                </div>
                                <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                                    <div className="font-mono text-[10px] uppercase text-zinc-400">
                                        Valeur Forge
                                    </div>
                                    <div className="mt-0.5 flex items-center gap-1 font-mono text-xl font-black text-amber-300">
                                        <Coins className="w-4 h-4 text-amber-400" />
                                        {recycleValue}
                                    </div>
                                </div>
                            </div>

                            {/* Barres détaillées */}
                            <div className="space-y-2.5 rounded-xl border border-white/10 bg-black/35 p-4">
                                <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-300">
                                    <Shield className="w-3.5 h-3.5 text-sky-400" />
                                    Évaluation Biométrique S.H.I.E.L.D.
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                    {detailedStats.map((st) => (
                                        <div key={st.code} className="space-y-1">
                                            <div className="flex justify-between text-xs">
                                                <span className="text-zinc-400">{st.label}</span>
                                                <span className="font-mono font-bold text-white">
                                                    {st.value}
                                                </span>
                                            </div>
                                            <div className="h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
                                                <div
                                                    style={{ width: `${st.value}%` }}
                                                    className={`h-full rounded-full bg-gradient-to-r ${theme.statBar}`}
                                                />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {quantity > 1 && onRecycleOne && (
                                <button
                                    type="button"
                                    disabled={recycling}
                                    onClick={() => onRecycleOne(card.id)}
                                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 py-3 font-comic-display text-base font-extrabold tracking-wider text-zinc-950 transition cursor-pointer"
                                >
                                    <Recycle className="w-4 h-4" />
                                    <span>
                                        Recycler 1 doublon (+{recycleValue} Crédits)
                                    </span>
                                </button>
                            )}
                        </div>
                    </div>
                </motion.div>
            </motion.div>
        </AnimatePresence>
    );
}
