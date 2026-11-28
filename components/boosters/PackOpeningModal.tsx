'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
    CardRarity,
    MarvelCard as MarvelCardType,
    OpenedCardResult,
    PackType,
} from '@/types/tcg';
import {
    PACK_DEFINITIONS,
    PACK_VISUALS,
    RARITY_METADATA,
} from '@/services/tcg-config';
import { FoilBoosterVisual } from '@/components/boosters/BoosterPack3D';
import { MarvelCard } from '@/components/cards/MarvelCard';
import { CheckCircle2, Eye, Scissors, Sparkles, X } from 'lucide-react';

interface PackOpeningModalProps {
    isOpen: boolean;
    sessionKey?: number;
    packType: PackType | null;
    cards: OpenedCardResult[];
    isDemo?: boolean;
    isLoadingCards: boolean;
    canOpenAnother?: boolean;
    openAnotherLabel?: string;
    onOpenAnother?: () => void;
    onClose: () => void;
    onInspectCard?: (card: MarvelCardType, quantity: number) => void;
}

type CeremonyStage = 'sealed' | 'ripping' | 'cards';

const RARITY_GLOW_AURA: Record<CardRarity, string> = {
    common: 'rgba(148, 163, 184, 0.35)',
    rare: 'rgba(56, 189, 248, 0.5)',
    epic: 'rgba(16, 185, 129, 0.55)',
    legendary: 'rgba(251, 191, 36, 0.68)',
    mythic: 'rgba(236, 29, 36, 0.8)',
};

const CARD_BACK_EDGE: Record<CardRarity, string> = {
    common: 'border-slate-500/60 shadow-[0_0_20px_rgba(148,163,184,0.2)]',
    rare: 'border-sky-400/80 shadow-[0_0_26px_rgba(56,189,248,0.45)]',
    epic: 'border-emerald-400/85 shadow-[0_0_30px_rgba(16,185,129,0.5)]',
    legendary: 'border-amber-400 shadow-[0_0_36px_rgba(251,191,36,0.65)]',
    mythic: 'border-[#ec1d24] shadow-[0_0_44px_rgba(236,29,36,0.85)]',
};

function MarvelCardBack({
    rarity,
    onFlip,
    index,
}: {
    rarity: CardRarity;
    onFlip: () => void;
    index: number;
}) {
    const edgeClass = CARD_BACK_EDGE[rarity];
    const isHighTier =
        rarity === 'legendary' || rarity === 'mythic' || rarity === 'epic';

    return (
        <button
            type="button"
            onClick={onFlip}
            aria-label={`Révéler la carte ${index + 1}`}
            className={`group relative w-full min-h-[372px] rounded-2xl border-2 ${edgeClass} bg-gradient-to-br from-[#171c28] via-[#0b0e15] to-[#06070b] p-3 transition-transform duration-300 hover:-translate-y-2 hover:scale-[1.02] cursor-pointer overflow-hidden flex flex-col justify-between`}
        >
            <div className="pointer-events-none absolute inset-0 bg-comic-halftone-red opacity-45" />
            <div className="pointer-events-none absolute inset-3 rounded-xl border border-white/10" />

            <div className="pointer-events-none absolute inset-0 overflow-hidden">
                <div className="h-full w-1/2 bg-gradient-to-r from-transparent via-white/15 to-transparent animate-foil-sweep" />
            </div>

            <div className="relative z-10 flex w-full items-center justify-between font-mono text-[9px] font-bold tracking-widest text-zinc-500">
                <span>SÉRIE 01</span>
                {isHighTier && (
                    <span className="inline-flex items-center gap-1 text-amber-300">
                        <Sparkles className="w-3 h-3" />
                        AURA DÉTECTÉE
                    </span>
                )}
            </div>

            <div className="relative z-10 my-auto flex flex-col items-center justify-center">
                <div className="relative flex h-28 w-28 items-center justify-center rounded-full border-2 border-[#ec1d24]/50 bg-gradient-to-b from-[#ec1d24]/20 to-black/90 shadow-[0_0_30px_rgba(236,29,36,0.3)] transition-transform duration-300 group-hover:scale-110">
                    <div className="absolute inset-2 rounded-full border border-amber-400/25" />
                    <div className="flex flex-col items-center">
                        <span className="marvel-brick px-3 py-1 text-2xl">MARVEL</span>
                        <span className="mt-1 font-comic-display text-xs font-black tracking-[0.25em] text-zinc-200">
                            TRADING CARDS
                        </span>
                    </div>
                </div>

                <span className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-200 group-hover:bg-[#ec1d24] group-hover:border-[#ec1d24] group-hover:text-white transition">
                    Cliquer pour retourner
                </span>
            </div>

            <div className="relative z-10 flex w-full items-center justify-center font-mono text-[8px] tracking-[0.22em] text-zinc-500">
                OFFICIAL COLLECTOR EDITION
            </div>
        </button>
    );
}

function PackOpeningCeremonyInner({
    packType,
    cards,
    isDemo = false,
    isLoadingCards,
    canOpenAnother = false,
    openAnotherLabel,
    onOpenAnother,
    onClose,
    onInspectCard,
}: {
    packType: PackType;
    cards: OpenedCardResult[];
    isDemo?: boolean;
    isLoadingCards: boolean;
    canOpenAnother?: boolean;
    openAnotherLabel?: string;
    onOpenAnother?: () => void;
    onClose: () => void;
    onInspectCard?: (card: MarvelCardType, quantity: number) => void;
}) {
    const [stage, setStage] = useState<CeremonyStage>('sealed');
    const [revealedIndices, setRevealedIndices] = useState<Set<number>>(
        () => new Set()
    );

    const highestRarity: CardRarity = useMemo(() => {
        if (!cards.length) return 'rare';
        return cards.reduce<CardRarity>((best, item) => {
            return RARITY_METADATA[item.card.rarity].rank >
                RARITY_METADATA[best].rank
                ? item.card.rarity
                : best;
        }, 'common');
    }, [cards]);

    const def = PACK_DEFINITIONS[packType];
    const vis = PACK_VISUALS[packType];
    const readyToRip = !isLoadingCards && cards.length > 0;
    const allRevealed =
        cards.length > 0 && revealedIndices.size === cards.length;
    const newCardsCount = cards.filter((c) => c.isNew).length;

    function handleTearPack() {
        if (!readyToRip || stage !== 'sealed') return;
        setStage('ripping');
        setTimeout(() => {
            setStage('cards');
        }, 780);
    }

    function revealOne(idx: number) {
        setRevealedIndices((prev) => {
            const next = new Set(prev);
            next.add(idx);
            return next;
        });
    }

    function revealAll() {
        cards.forEach((_, idx) => {
            setTimeout(() => {
                setRevealedIndices((prev) => {
                    const next = new Set(prev);
                    next.add(idx);
                    return next;
                });
            }, idx * 130);
        });
    }

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 overflow-y-auto bg-[#05060a]/95 backdrop-blur-xl"
        >
            <div
                style={{
                    background: `radial-gradient(circle at 50% 38%, ${RARITY_GLOW_AURA[highestRarity]}, transparent 62%)`,
                }}
                className="pointer-events-none fixed inset-0 opacity-65 transition-all duration-700"
            />
            <div className="pointer-events-none fixed inset-0 bg-comic-halftone opacity-40" />

            <div className="relative z-10 mx-auto flex min-h-screen max-w-7xl flex-col justify-between px-4 py-6 sm:px-6">
                <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <span className="marvel-brick px-2.5 py-0.5 text-xl">
                            MARVEL
                        </span>
                        <div>
                            <div className="flex items-center gap-2">
                                <h2 className="font-comic-display text-xl sm:text-2xl font-black text-white">
                                    {def.name}
                                </h2>
                                {isDemo && (
                                    <span className="rounded border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-amber-300">
                                        Simulation Aperçu
                                    </span>
                                )}
                            </div>
                            <p className="font-mono text-[11px] text-zinc-400">
                                {stage === 'cards'
                                    ? `${revealedIndices.size} / ${cards.length} cartes révélées`
                                    : 'Sachet scellé • Prêt pour ouverture physique'}
                            </p>
                        </div>
                    </div>

                    {stage !== 'ripping' && !isLoadingCards && (
                        <button
                            type="button"
                            onClick={onClose}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] hover:bg-white/[0.14] px-3 py-2 text-xs font-semibold text-zinc-200 transition cursor-pointer"
                        >
                            <X className="w-4 h-4" />
                            <span>Fermer</span>
                        </button>
                    )}
                </div>

                {stage !== 'cards' ? (
                    <div className="my-auto flex flex-col items-center justify-center py-8">
                        <div className="relative flex flex-col items-center">
                            <AnimatePresence>
                                {stage === 'ripping' && (
                                    <motion.div
                                        initial={{ scale: 0.3, opacity: 0 }}
                                        animate={{
                                            scale: 2.6,
                                            opacity: [0, 1, 0],
                                        }}
                                        transition={{
                                            duration: 0.75,
                                            ease: 'easeOut',
                                        }}
                                        style={{
                                            background: `radial-gradient(circle, #ffffff 0%, ${vis.accentHex} 35%, transparent 70%)`,
                                        }}
                                        className="pointer-events-none absolute inset-0 z-40 rounded-full blur-md"
                                    />
                                )}
                            </AnimatePresence>

                            <AnimatePresence>
                                {stage === 'ripping' && (
                                    <motion.div
                                        initial={{
                                            x: 0,
                                            y: 0,
                                            rotate: 0,
                                            opacity: 1,
                                        }}
                                        animate={{
                                            x: 150,
                                            y: -120,
                                            rotate: 26,
                                            opacity: 0,
                                        }}
                                        transition={{
                                            duration: 0.65,
                                            ease: 'easeOut',
                                        }}
                                        style={{ background: vis.crimpGradient }}
                                        className="absolute top-0 z-50 h-8 w-[276px] sm:w-[300px] booster-serrated-top shadow-2xl"
                                    >
                                        <div className="absolute inset-0 booster-crimp-ridges" />
                                    </motion.div>
                                )}
                            </AnimatePresence>

                            <motion.div
                                animate={
                                    stage === 'ripping'
                                        ? {
                                              scale: [1, 1.07, 0.88],
                                              y: [0, -10, 160],
                                              opacity: [1, 1, 0],
                                          }
                                        : readyToRip
                                          ? {
                                                y: [0, -8, 0],
                                                rotate: [0, -0.8, 0.8, 0],
                                            }
                                          : { scale: [0.97, 1, 0.97] }
                                }
                                transition={
                                    stage === 'ripping'
                                        ? { duration: 0.72, ease: 'easeInOut' }
                                        : {
                                              duration: 2.6,
                                              repeat: Infinity,
                                              ease: 'easeInOut',
                                          }
                                }
                                className="relative"
                            >
                                {readyToRip && stage === 'sealed' && (
                                    <div
                                        onClick={handleTearPack}
                                        className="absolute -inset-x-5 top-5 z-40 flex items-center justify-between cursor-pointer group"
                                    >
                                        <span className="rounded-full bg-[#ec1d24] p-1.5 text-white shadow-[0_0_16px_#ec1d24] transition-transform group-hover:scale-110">
                                            <Scissors className="w-3.5 h-3.5" />
                                        </span>
                                        <div className="mx-2 flex-1 border-t-2 border-dashed border-amber-300/90 shadow-[0_0_10px_rgba(251,191,36,0.8)]" />
                                        <span className="rounded bg-black/85 border border-amber-300/50 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-amber-200">
                                            Déchirer ici
                                        </span>
                                    </div>
                                )}

                                <FoilBoosterVisual
                                    packType={packType}
                                    size="lg"
                                    hideTopSeal={stage === 'ripping'}
                                    onClickPack={handleTearPack}
                                />
                            </motion.div>

                            <div className="mt-8 text-center space-y-3">
                                {isLoadingCards ? (
                                    <div className="inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-white/[0.05] px-5 py-2.5 font-mono text-xs text-zinc-200">
                                        <Sparkles className="w-4 h-4 text-amber-400 animate-spin" />
                                        <span>
                                            Extraction sécurisée depuis les Archives S.H.I.E.L.D...
                                        </span>
                                    </div>
                                ) : (
                                    <>
                                        <button
                                            id="rip-booster-confirm-btn"
                                            type="button"
                                            disabled={stage !== 'sealed'}
                                            onClick={handleTearPack}
                                            className={`inline-flex items-center gap-2.5 rounded-xl px-7 py-3.5 font-comic-display text-lg font-black tracking-wider shadow-2xl transition cursor-pointer ${vis.ctaGradient} ${vis.ctaText}`}
                                        >
                                            <Scissors className="w-5 h-5" />
                                            <span>Déchirer la soudure du booster</span>
                                        </button>
                                        <p className="font-mono text-[11px] text-zinc-400">
                                            Astuce : clique directement sur le sachet pour
                                            l&apos;ouvrir
                                        </p>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="my-auto py-6 space-y-6">
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/50 px-4 py-3">
                            <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
                                <span className="font-semibold text-zinc-200">
                                    {allRevealed
                                        ? 'Tirage complet révélé !'
                                        : 'Clique sur chaque carte Marvel pour la retourner'}
                                </span>
                                {allRevealed && newCardsCount > 0 && !isDemo && (
                                    <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-300">
                                        <CheckCircle2 className="w-3.5 h-3.5" />+
                                        {newCardsCount} nouvelle(s) dans l&apos;album
                                    </span>
                                )}
                            </div>

                            <div className="flex items-center gap-2.5">
                                {!allRevealed && (
                                    <button
                                        id="reveal-all-cards-btn"
                                        type="button"
                                        onClick={revealAll}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 px-4 py-2 font-comic-display text-sm font-black tracking-wider text-zinc-950 transition cursor-pointer"
                                    >
                                        <Eye className="w-4 h-4" />
                                        <span>Tout révéler</span>
                                    </button>
                                )}
                                {allRevealed && canOpenAnother && onOpenAnother && (
                                    <button
                                        id="open-another-pack-btn"
                                        type="button"
                                        onClick={onOpenAnother}
                                        className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 font-comic-display text-sm font-black tracking-wider shadow transition cursor-pointer ${vis.ctaGradient} ${vis.ctaText}`}
                                    >
                                        <Scissors className="w-4 h-4" />
                                        <span>
                                            {openAnotherLabel || 'Déchirer un autre'}
                                        </span>
                                    </button>
                                )}
                                {allRevealed && (
                                    <button
                                        id="finish-opening-btn"
                                        type="button"
                                        onClick={onClose}
                                        className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/[0.08] hover:bg-white/[0.16] px-5 py-2 font-comic-display text-sm font-black tracking-wider text-white transition cursor-pointer"
                                    >
                                        <span>Continuer vers la boutique</span>
                                    </button>
                                )}
                            </div>
                        </div>

                        <div
                            className={`grid grid-cols-1 sm:grid-cols-2 ${
                                cards.length === 3
                                    ? 'lg:grid-cols-3 max-w-4xl mx-auto'
                                    : 'md:grid-cols-3 lg:grid-cols-5'
                            } gap-5`}
                        >
                            {cards.map((item, idx) => {
                                const isRevealed = revealedIndices.has(idx);
                                return (
                                    <motion.div
                                        key={`${item.card.id}-${idx}`}
                                        initial={{
                                            opacity: 0,
                                            y: 40,
                                            scale: 0.88,
                                        }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        transition={{
                                            delay: idx * 0.08,
                                            type: 'spring',
                                            stiffness: 220,
                                            damping: 20,
                                        }}
                                    >
                                        <AnimatePresence mode="wait">
                                            {!isRevealed ? (
                                                <motion.div
                                                    key="card-back"
                                                    exit={{
                                                        rotateY: 90,
                                                        scale: 1.05,
                                                        opacity: 0,
                                                    }}
                                                    transition={{ duration: 0.22 }}
                                                >
                                                    <MarvelCardBack
                                                        rarity={item.card.rarity}
                                                        index={idx}
                                                        onFlip={() => revealOne(idx)}
                                                    />
                                                </motion.div>
                                            ) : (
                                                <motion.div
                                                    key="card-front"
                                                    initial={{
                                                        rotateY: -90,
                                                        scale: 1.06,
                                                        opacity: 0,
                                                    }}
                                                    animate={{
                                                        rotateY: 0,
                                                        scale: 1,
                                                        opacity: 1,
                                                    }}
                                                    transition={{
                                                        type: 'spring',
                                                        stiffness: 240,
                                                        damping: 20,
                                                    }}
                                                >
                                                    <MarvelCard
                                                        card={item.card}
                                                        quantity={item.quantity}
                                                        isNew={item.isNew}
                                                        onSelect={(c) =>
                                                            onInspectCard?.(
                                                                c,
                                                                item.quantity
                                                            )
                                                        }
                                                    />
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                    </motion.div>
                                );
                            })}
                        </div>
                    </div>
                )}

                <div className="pt-4 text-center font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                    {isDemo
                        ? 'Mode démonstration — Connecte-toi pour conserver tes cartes et recevoir 500 crédits gratuits'
                        : 'Archives Officielles Marvel TCG • Tirage certifié côté serveur'}
                </div>
            </div>
        </motion.div>
    );
}

export function PackOpeningModal({
    isOpen,
    sessionKey = 0,
    packType,
    cards,
    isDemo = false,
    isLoadingCards,
    canOpenAnother = false,
    openAnotherLabel,
    onOpenAnother,
    onClose,
    onInspectCard,
}: PackOpeningModalProps) {
    return (
        <AnimatePresence>
            {isOpen && packType && (
                <PackOpeningCeremonyInner
                    key={`${packType}-${sessionKey}`}
                    packType={packType}
                    cards={cards}
                    isDemo={isDemo}
                    isLoadingCards={isLoadingCards}
                    canOpenAnother={canOpenAnother}
                    openAnotherLabel={openAnotherLabel}
                    onOpenAnother={onOpenAnother}
                    onClose={onClose}
                    onInspectCard={onInspectCard}
                />
            )}
        </AnimatePresence>
    );
}
