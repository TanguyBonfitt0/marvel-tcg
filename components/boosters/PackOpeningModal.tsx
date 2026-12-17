'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import {
    ArrowUpDown,
    CheckCircle2,
    Crown,
    Eye,
    Scissors,
    Sparkles,
    X,
    Zap,
} from 'lucide-react';

interface PackOpeningModalProps {
    isOpen: boolean;
    sessionKey?: number;
    packType: PackType | null;
    packCount?: number;
    cards: OpenedCardResult[];
    isDemo?: boolean;
    isLoadingCards: boolean;
    onConfirmTear?: () => void;
    canOpenAnother?: boolean;
    openAnotherLabel?: string;
    onOpenAnother?: () => void;
    availableFreePacks?: number;
    onOpenFreeBatch?: (count: number) => void;
    onClose: () => void;
    onInspectCard?: (card: MarvelCardType, quantity: number) => void;
}

type CeremonyStage = 'sealed' | 'ripping' | 'cards';

const RARITY_GLOW_AURA: Record<CardRarity, string> = {
    common: 'rgba(148, 163, 184, 0.35)',
    rare: 'rgba(56, 189, 248, 0.5)',
    epic: 'rgba(168, 85, 247, 0.62)',
    legendary: 'rgba(251, 191, 36, 0.72)',
    mythic: 'rgba(236, 29, 36, 0.85)',
};

const CARD_BACK_EDGE: Record<CardRarity, string> = {
    common: 'border-slate-500/60 shadow-[0_0_20px_rgba(148,163,184,0.2)]',
    rare: 'border-sky-400/80 shadow-[0_0_26px_rgba(56,189,248,0.45)]',
    epic: 'border-purple-400/90 shadow-[0_0_34px_rgba(168,85,247,0.62)]',
    legendary: 'border-amber-300 shadow-[0_0_42px_rgba(251,191,36,0.78)]',
    mythic: 'border-[#ec1d24] shadow-[0_0_52px_rgba(236,29,36,0.92)]',
};

function MarvelCardBack({
    rarity,
    onFlip,
    index,
    isBulk = false,
}: {
    rarity: CardRarity;
    onFlip: () => void;
    index: number;
    isBulk?: boolean;
}) {
    const edgeClass = CARD_BACK_EDGE[rarity];
    const isMythic = rarity === 'mythic';
    const isLegendary = rarity === 'legendary';
    const isEpic = rarity === 'epic';

    return (
        <motion.button
            type="button"
            onClick={onFlip}
            aria-label={`Révéler la carte ${index + 1}`}
            animate={
                !isBulk && isMythic
                    ? { scale: [1, 1.025, 1], rotate: [0, -0.8, 0.8, 0] }
                    : !isBulk && isLegendary
                      ? { scale: [1, 1.018, 1] }
                      : undefined
            }
            transition={
                !isBulk && (isMythic || isLegendary)
                    ? { duration: 1.8, repeat: Infinity, ease: 'easeInOut' }
                    : undefined
            }
            className={`group relative w-full min-h-[380px] rounded-2xl border-2 ${edgeClass} bg-gradient-to-br from-[#102417] via-[#07110b] to-[#030704] p-3 transition-transform duration-300 hover:-translate-y-2 hover:scale-[1.03] cursor-pointer overflow-hidden flex flex-col justify-between`}
        >
            <div className="pointer-events-none absolute inset-0 bg-comic-halftone-doom opacity-45" />
            {isMythic && (
                <div className="pointer-events-none absolute inset-0 comic-speedlines opacity-55" />
            )}
            <div className="pointer-events-none absolute inset-3 rounded-xl border border-emerald-400/15" />

            {!isBulk && (
                <div className="pointer-events-none absolute inset-0 overflow-hidden">
                    <div className="h-full w-1/2 bg-gradient-to-r from-transparent via-emerald-200/20 to-transparent animate-foil-sweep" />
                </div>
            )}

            <div className="relative z-10 flex w-full items-center justify-between font-mono text-[9px] font-bold tracking-widest text-emerald-300/75">
                <span>DOOMSDAY • 16.12</span>
                {isMythic ? (
                    <span className="inline-flex items-center gap-1 rounded bg-[#ec1d24] px-1.5 py-0.5 text-[8px] font-black text-yellow-200 shadow-[0_0_12px_#ec1d24]">
                        <Zap className="w-2.5 h-2.5" />
                        OMEGA DÉTECTÉ !
                    </span>
                ) : isLegendary ? (
                    <span className="inline-flex items-center gap-1 text-amber-300">
                        <Crown className="w-3 h-3" />
                        AURA OR !
                    </span>
                ) : isEpic ? (
                    <span className="inline-flex items-center gap-1 text-purple-300">
                        <Sparkles className="w-3 h-3" />
                        AURA ÉPIQUE
                    </span>
                ) : null}
            </div>

            <div className="relative z-10 my-auto flex flex-col items-center justify-center">
                <div
                    className={`relative flex h-28 w-28 items-center justify-center rounded-full border-2 ${
                        isMythic
                            ? 'border-yellow-300 bg-gradient-to-b from-[#ec1d24]/45 to-black/90 shadow-[0_0_38px_rgba(236,29,36,0.75)]'
                            : isLegendary
                              ? 'border-amber-300/80 bg-gradient-to-b from-amber-500/30 to-black/90 shadow-[0_0_34px_rgba(251,191,36,0.55)]'
                              : isEpic
                                ? 'border-purple-400/75 bg-gradient-to-b from-purple-600/30 to-black/90 shadow-[0_0_30px_rgba(168,85,247,0.45)]'
                                : 'border-emerald-400/55 bg-gradient-to-b from-emerald-500/25 to-black/90 shadow-[0_0_30px_rgba(34,197,94,0.32)]'
                    } transition-transform duration-300 group-hover:scale-110`}
                >
                    <div className="absolute inset-2 rounded-full border border-emerald-200/20" />
                    <div className="flex flex-col items-center">
                        <span className="marvel-brick px-3 py-1 text-2xl">
                            MARVEL
                        </span>
                        <span className="mt-1 font-comic-display text-xs font-black tracking-[0.25em] text-emerald-300">
                            DOOMSDAY
                        </span>
                    </div>
                </div>

                <span className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/[0.08] px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-200 group-hover:bg-[#16a34a] group-hover:border-[#22c55e] group-hover:text-white transition">
                    Cliquer pour retourner
                </span>
            </div>

            <div className="relative z-10 flex w-full items-center justify-center font-mono text-[8px] tracking-[0.22em] text-zinc-500">
                AVENGERS : DOOMSDAY EDITION
            </div>
        </motion.button>
    );
}

/**
 * Animation spectaculaire plein écran lors de l'obtention d'une carte LÉGENDAIRE ou MYTHIQUE !
 */
function HighRaritySpotlightOverlay({
    item,
    onDismiss,
}: {
    item: OpenedCardResult;
    onDismiss: () => void;
}) {
    const isMythic = item.card.rarity === 'mythic';

    useEffect(() => {
        const timer = setTimeout(() => {
            onDismiss();
        }, 3200);
        return () => clearTimeout(timer);
    }, [item, onDismiss]);

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onDismiss}
            className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-black/94 px-4 cursor-pointer overflow-hidden"
        >
            {/* Flash d'impact initial */}
            <motion.div
                initial={{ opacity: 0.95, scale: 0.4 }}
                animate={{ opacity: 0, scale: 2.8 }}
                transition={{ duration: 0.75, ease: 'easeOut' }}
                style={{
                    background: isMythic
                        ? 'radial-gradient(circle, #fef08a 0%, #ec1d24 45%, transparent 72%)'
                        : 'radial-gradient(circle, #ffffff 0%, #fbbf24 45%, transparent 72%)',
                }}
                className="pointer-events-none absolute inset-0"
            />

            {/* Halo volumétrique central pré-adouci (zéro GPU blur-2xl) */}
            <div
                style={{
                    background: isMythic
                        ? 'radial-gradient(circle, rgba(236,29,36,0.48) 0%, rgba(251,191,36,0.2) 34%, transparent 68%)'
                        : 'radial-gradient(circle, rgba(251,191,36,0.44) 0%, rgba(245,158,11,0.16) 36%, transparent 68%)',
                }}
                className="pointer-events-none absolute h-[740px] w-[740px] rounded-full"
            />

            {/* Rayons volumétriques rotatifs avec fondu radial doux */}
            <div
                className={`pointer-events-none absolute h-[980px] w-[980px] animate-spin-rays ${
                    isMythic ? 'opacity-65' : 'opacity-55'
                }`}
                style={{
                    background: isMythic
                        ? 'repeating-conic-gradient(from 0deg, rgba(236,29,36,0.6) 0deg 7deg, transparent 7deg 17deg, rgba(250,204,21,0.55) 17deg 23deg, transparent 23deg 36deg)'
                        : 'repeating-conic-gradient(from 0deg, rgba(251,191,36,0.55) 0deg 9deg, transparent 9deg 24deg)',
                    maskImage:
                        'radial-gradient(circle, rgba(0,0,0,1) 0%, rgba(0,0,0,0.65) 32%, transparent 68%)',
                    WebkitMaskImage:
                        'radial-gradient(circle, rgba(0,0,0,1) 0%, rgba(0,0,0,0.65) 32%, transparent 68%)',
                }}
            />

            {/* Onde de choc circulaire */}
            <motion.div
                initial={{ scale: 0.2, opacity: 1 }}
                animate={{ scale: 2.4, opacity: 0 }}
                transition={{ duration: 1.1, ease: 'easeOut' }}
                className={`pointer-events-none absolute h-72 w-72 rounded-full border-4 ${
                    isMythic ? 'border-yellow-300' : 'border-amber-300'
                }`}
            />

            {/* Contenu central avec secousse d'impact pour Mythique */}
            <motion.div
                initial={{ scale: 0.7, y: 24 }}
                animate={
                    isMythic
                        ? {
                              scale: [0.65, 1.08, 1],
                              x: [0, -10, 10, -6, 6, 0],
                              y: 0,
                          }
                        : {
                              scale: [0.7, 1.06, 1],
                              y: 0,
                          }
                }
                transition={{ duration: 0.55, ease: 'easeOut' }}
                className="relative z-10 flex flex-col items-center text-center"
            >
                {/* Titre Splash spectaculaire */}
                {isMythic ? (
                    <div className="mb-5 flex flex-col items-center gap-1.5">
                        <div className="-skew-x-6 border-[3px] border-black bg-yellow-300 px-4 py-1 shadow-[4px_4px_0_#000]">
                            <span className="font-comic-display text-sm sm:text-base font-black tracking-widest text-black">
                                ★ MARVEL COMICS #1 • ÉDITION OMEGA ★
                            </span>
                        </div>
                        <h3 className="font-comic-display italic text-4xl sm:text-6xl font-black tracking-wider text-[#ec1d24] comic-text-outline drop-shadow-[0_8px_24px_rgba(236,29,36,0.9)]">
                            TIRAGE MYTHIQUE !!
                        </h3>
                    </div>
                ) : (
                    <div className="mb-5 flex flex-col items-center gap-1.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-yellow-200/70 bg-amber-500/25 px-4 py-1 font-mono text-xs font-bold uppercase tracking-[0.25em] text-yellow-200">
                            <Crown className="w-4 h-4 text-yellow-300" />
                            Relique Asgardienne Détectée
                        </span>
                        <h3 className="font-comic-display italic text-4xl sm:text-6xl font-black tracking-wider text-amber-300 drop-shadow-[0_6px_28px_rgba(251,191,36,0.85)]">
                            CARTE LÉGENDAIRE !
                        </h3>
                    </div>
                )}

                {/* Carte 3D qui tourne sur elle-même à l'apparition */}
                <motion.div
                    initial={{ rotateY: isMythic ? -360 : -180, scale: 0.55 }}
                    animate={{ rotateY: 0, scale: 1.06 }}
                    transition={{
                        type: 'spring',
                        stiffness: 150,
                        damping: 16,
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className="w-[265px] sm:w-[285px]"
                >
                    <MarvelCard
                        card={item.card}
                        quantity={item.quantity}
                        isNew={item.isNew}
                    />
                </motion.div>

                <button
                    type="button"
                    onClick={onDismiss}
                    className="mt-7 rounded-full border border-white/25 bg-white/10 hover:bg-white/20 px-6 py-2 font-mono text-xs font-bold uppercase tracking-widest text-white backdrop-blur-md transition cursor-pointer"
                >
                    Cliquer pour continuer
                </button>
            </motion.div>
        </motion.div>
    );
}

function PackOpeningCeremonyInner({
    packType,
    packCount = 1,
    cards,
    isDemo = false,
    isLoadingCards = false,
    onConfirmTear,
    canOpenAnother = false,
    openAnotherLabel,
    onOpenAnother,
    availableFreePacks,
    onOpenFreeBatch,
    onClose,
    onInspectCard,
}: {
    packType: PackType;
    packCount?: number;
    cards: OpenedCardResult[];
    isDemo?: boolean;
    isLoadingCards?: boolean;
    onConfirmTear?: () => void;
    canOpenAnother?: boolean;
    openAnotherLabel?: string;
    onOpenAnother?: () => void;
    availableFreePacks?: number;
    onOpenFreeBatch?: (count: number) => void;
    onClose: () => void;
    onInspectCard?: (card: MarvelCardType, quantity: number) => void;
}) {
    const [stage, setStage] = useState<CeremonyStage>('sealed');
    const [revealedIndices, setRevealedIndices] = useState<Set<number>>(
        () => new Set()
    );
    const [queuedIndices, setQueuedIndices] = useState<Set<number>>(
        () => new Set()
    );
    const [spotlightItem, setSpotlightItem] = useState<OpenedCardResult | null>(
        null
    );
    const [sortByRarity, setSortByRarity] = useState<boolean>(false);
    const ripTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const hasConfirmedTearRef = useRef(false);

    useEffect(() => {
        return () => {
            if (ripTimeoutRef.current) {
                clearTimeout(ripTimeoutRef.current);
            }
        };
    }, []);

    const def = PACK_DEFINITIONS[packType];
    const vis = PACK_VISUALS[packType];
    const safePackCount = Math.max(1, packCount);
    const expectedCardsCount = def.cardCount * safePackCount;

    const highestRarity: CardRarity = useMemo(() => {
        if (!cards.length) {
            return packType === 'elite' ? 'legendary' : 'rare';
        }
        return cards.reduce<CardRarity>((best, item) => {
            return RARITY_METADATA[item.card.rarity].rank >
                RARITY_METADATA[best].rank
                ? item.card.rarity
                : best;
        }, 'common');
    }, [cards, packType]);

    const rarityCounts = useMemo(() => {
        const counts: Record<CardRarity, number> = {
            mythic: 0,
            legendary: 0,
            epic: 0,
            rare: 0,
            common: 0,
        };
        for (const it of cards) {
            counts[it.card.rarity] = (counts[it.card.rarity] || 0) + 1;
        }
        return counts;
    }, [cards]);

    /* Si le joueur a cliqué sur un dos de carte quelques millisecondes avant la réponse API, on retourne dès réception */
    useEffect(() => {
        if (cards.length > 0 && queuedIndices.size > 0) {
            const toReveal = Array.from(queuedIndices);
            const timer = setTimeout(() => {
                setQueuedIndices(new Set());
                setRevealedIndices((prev) => {
                    const next = new Set(prev);
                    for (const idx of toReveal) next.add(idx);
                    return next;
                });

                const special = toReveal
                    .map((idx) => cards[idx])
                    .filter(
                        (it): it is OpenedCardResult =>
                            Boolean(it) &&
                            (it.card.rarity === 'mythic' ||
                                it.card.rarity === 'legendary')
                    )
                    .sort(
                        (a, b) =>
                            RARITY_METADATA[b.card.rarity].rank -
                            RARITY_METADATA[a.card.rarity].rank
                    )[0];

                if (special) {
                    setSpotlightItem(special);
                }
            }, 0);
            return () => clearTimeout(timer);
        }
    }, [cards, queuedIndices]);

    const totalSlots = cards.length > 0 ? cards.length : expectedCardsCount;
    const allRevealed =
        cards.length > 0 && revealedIndices.size === cards.length;
    const newCardsCount = cards.filter((c) => c.isNew).length;

    const displayedIndices = useMemo(() => {
        const base = Array.from({ length: totalSlots }, (_, i) => i);
        if (!sortByRarity || !allRevealed || cards.length === 0) {
            return base;
        }
        return [...base].sort((a, b) => {
            const ca = cards[a]?.card;
            const cb = cards[b]?.card;
            if (!ca || !cb) return a - b;
            const rDiff =
                RARITY_METADATA[cb.rarity].rank -
                RARITY_METADATA[ca.rarity].rank;
            if (rDiff !== 0) return rDiff;
            return Number(Boolean(cards[b]?.isNew)) - Number(Boolean(cards[a]?.isNew));
        });
    }, [totalSlots, sortByRarity, allRevealed, cards]);

    /* Ouverture déclenchée UNIQUEMENT au moment où le joueur déchire la soudure (fermer avant = annulation 100 %) */
    function handleTearPack() {
        if (stage !== 'sealed' || hasConfirmedTearRef.current) return;
        hasConfirmedTearRef.current = true;
        setStage('ripping');
        onConfirmTear?.();
        ripTimeoutRef.current = setTimeout(() => {
            setStage('cards');
        }, 680);
    }

    function revealOne(idx: number) {
        if (cards.length === 0) {
            setQueuedIndices((prev) => new Set(prev).add(idx));
            return;
        }
        const target = cards[idx];
        setRevealedIndices((prev) => {
            const next = new Set(prev);
            next.add(idx);
            return next;
        });

        if (
            target &&
            (target.card.rarity === 'legendary' ||
                target.card.rarity === 'mythic')
        ) {
            setSpotlightItem(target);
        }
    }

    function revealAll() {
        if (cards.length === 0) {
            const all = new Set<number>();
            for (let i = 0; i < totalSlots; i++) all.add(i);
            setQueuedIndices(all);
            return;
        }

        const unrevealedHigh = cards
            .filter(
                (it, idx) =>
                    !revealedIndices.has(idx) &&
                    (it.card.rarity === 'mythic' ||
                        it.card.rarity === 'legendary')
            )
            .sort(
                (a, b) =>
                    RARITY_METADATA[b.card.rarity].rank -
                    RARITY_METADATA[a.card.rarity].rank
            )[0];

        const stepMs = cards.length > 15 ? 22 : cards.length > 5 ? 45 : 110;
        cards.forEach((_, idx) => {
            setTimeout(() => {
                setRevealedIndices((prev) => {
                    const next = new Set(prev);
                    next.add(idx);
                    return next;
                });
            }, idx * stepMs);
        });

        if (unrevealedHigh) {
            setTimeout(() => {
                setSpotlightItem(unrevealedHigh);
            }, 350);
        }
    }

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 overflow-y-auto bg-[#030704]/97"
        >
            {/* Animation plein écran Légendaire / Mythique */}
            <AnimatePresence>
                {spotlightItem && (
                    <HighRaritySpotlightOverlay
                        item={spotlightItem}
                        onDismiss={() => setSpotlightItem(null)}
                    />
                )}
            </AnimatePresence>

            {/* Aura d'ambiance (Faille Multiverselle survoltée pour le Booster Incursion) */}
            <div
                style={{
                    background:
                        packType === 'incursion'
                            ? 'radial-gradient(circle at 50% 38%, rgba(163, 230, 53, 0.36), rgba(34, 197, 94, 0.16) 36%, transparent 66%)'
                            : `radial-gradient(circle at 50% 38%, ${RARITY_GLOW_AURA[highestRarity]}, transparent 62%)`,
                }}
                className="pointer-events-none fixed inset-0 opacity-75 transition-all duration-700"
            />
            <div className="pointer-events-none fixed inset-0 bg-comic-halftone opacity-40" />

            <div className="relative z-10 mx-auto flex min-h-screen max-w-7xl flex-col justify-between px-4 py-6 sm:px-6">
                <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <span className="marvel-brick px-2.5 py-0.5 text-xl">
                            MARVEL
                        </span>
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <h2 className="font-comic-display text-xl sm:text-2xl font-black text-white">
                                    {def.name}
                                </h2>
                                {packType === 'incursion' && (
                                    <span className="-skew-x-6 rounded border-2 border-black bg-[#a3e635] px-2 py-0.5 font-comic-display text-xs font-black tracking-wider text-black shadow-[2px_2px_0_#000]">
                                        ★ FAILLE INCURSION • 5e CARTE LÉG./MYTH. ★
                                    </span>
                                )}
                                {safePackCount > 1 && (
                                    <span className="rounded border border-sky-400/60 bg-sky-500/20 px-2 py-0.5 font-comic-display text-xs font-black tracking-wider text-sky-200">
                                        PACK ×{safePackCount} •{' '}
                                        {expectedCardsCount} CARTES
                                    </span>
                                )}
                                {isDemo && (
                                    <span className="rounded border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-amber-300">
                                        Simulation Aperçu • 0 CR débité (hors
                                        album)
                                    </span>
                                )}
                            </div>
                            <p className="font-mono text-[11px] text-zinc-400">
                                {stage === 'cards'
                                    ? cards.length === 0 && isLoadingCards
                                        ? 'Tirage officiel en cours...'
                                        : `${revealedIndices.size} / ${totalSlots} cartes révélées`
                                    : safePackCount > 1
                                      ? `Clique sur la pile de ${safePackCount} sachets pour tout déchirer d’un coup`
                                      : packType === 'incursion'
                                        ? '4 cartes Commune/Rare/Épique + 5e carte Légendaire (95 %) ou Mythique (5 %) garantie'
                                        : 'Clique sur le sachet pour déchirer immédiatement'}
                            </p>
                        </div>
                    </div>

                    {stage !== 'ripping' && (
                        <button
                            id="close-pack-modal-btn"
                            type="button"
                            onClick={onClose}
                            aria-label={
                                stage === 'sealed'
                                    ? 'Fermer et annuler l’ouverture du booster'
                                    : 'Fermer la fenêtre d’ouverture'
                            }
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
                            {/* Vortex énergétique persistant autour du sachet Incursion scellé */}
                            {packType === 'incursion' && stage === 'sealed' && (
                                <>
                                    <motion.div
                                        aria-hidden="true"
                                        animate={{
                                            rotate: 360,
                                            scale: [0.96, 1.06, 0.96],
                                        }}
                                        transition={{
                                            rotate: {
                                                duration: 14,
                                                repeat: Infinity,
                                                ease: 'linear',
                                            },
                                            scale: {
                                                duration: 3.2,
                                                repeat: Infinity,
                                                ease: 'easeInOut',
                                            },
                                        }}
                                        className="pointer-events-none absolute -inset-12 rounded-full border-2 border-dashed border-[#a3e635]/45 shadow-[0_0_55px_rgba(74,222,128,0.35)]"
                                    />
                                    <motion.div
                                        aria-hidden="true"
                                        animate={{
                                            rotate: -360,
                                            opacity: [0.35, 0.75, 0.35],
                                        }}
                                        transition={{
                                            rotate: {
                                                duration: 9,
                                                repeat: Infinity,
                                                ease: 'linear',
                                            },
                                            opacity: {
                                                duration: 2.2,
                                                repeat: Infinity,
                                                ease: 'easeInOut',
                                            },
                                        }}
                                        className="pointer-events-none absolute -inset-6 rounded-full border border-[#4ade80]/55 blur-[1px]"
                                    />
                                </>
                            )}

                            {/* Animation exclusive FAILLE MULTIVERSELLE lors de la déchirure du Booster Incursion */}
                            <AnimatePresence>
                                {stage === 'ripping' &&
                                    packType === 'incursion' && (
                                        <>
                                            <motion.div
                                                aria-hidden="true"
                                                initial={{
                                                    scale: 0.25,
                                                    opacity: 0.95,
                                                }}
                                                animate={{
                                                    scale: 3.6,
                                                    opacity: 0,
                                                }}
                                                transition={{
                                                    duration: 0.68,
                                                    ease: 'easeOut',
                                                }}
                                                className="pointer-events-none absolute inset-0 z-40 rounded-full border-[4px] border-[#a3e635] shadow-[0_0_80px_#4ade80]"
                                            />
                                            <motion.svg
                                                aria-hidden="true"
                                                viewBox="0 0 360 520"
                                                initial={{
                                                    scaleY: 0.1,
                                                    opacity: 0,
                                                }}
                                                animate={{
                                                    scaleY: [0.2, 1.18, 1.35],
                                                    opacity: [0, 1, 0],
                                                }}
                                                transition={{
                                                    duration: 0.62,
                                                    ease: 'easeOut',
                                                }}
                                                className="pointer-events-none absolute -inset-16 z-50 h-[520px] w-[360px] drop-shadow-[0_0_24px_#a3e635]"
                                            >
                                                <polyline
                                                    points="190,10 155,115 215,175 135,285 225,345 165,510"
                                                    fill="none"
                                                    stroke="#ecfccb"
                                                    strokeWidth="9"
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                />
                                                <polyline
                                                    points="190,10 155,115 215,175 135,285 225,345 165,510"
                                                    fill="none"
                                                    stroke="#22c55e"
                                                    strokeWidth="3.5"
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                />
                                            </motion.svg>
                                        </>
                                    )}
                            </AnimatePresence>

                            <AnimatePresence>
                                {stage === 'ripping' && (
                                    <motion.div
                                        initial={{ scale: 0.3, opacity: 0 }}
                                        animate={{
                                            scale:
                                                packType === 'incursion'
                                                    ? 3.2
                                                    : 2.6,
                                            opacity: [0, 1, 0],
                                        }}
                                        transition={{
                                            duration: 0.65,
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
                                            duration: 0.6,
                                            ease: 'easeOut',
                                        }}
                                        style={{ background: vis.crimpGradient }}
                                        className="absolute top-0 z-50 h-8 w-[252px] sm:w-[300px] booster-serrated-top shadow-2xl"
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
                                        : {
                                              y: [0, -8, 0],
                                              rotate: [0, -0.8, 0.8, 0],
                                          }
                                }
                                transition={
                                    stage === 'ripping'
                                        ? { duration: 0.65, ease: 'easeInOut' }
                                        : {
                                              duration: 2.6,
                                              repeat: Infinity,
                                              ease: 'easeInOut',
                                          }
                                }
                                className="relative"
                            >
                                {/* Éventail de sachets en arrière-plan pour les ouvertures ×5 et ×10 */}
                                {safePackCount > 1 && stage === 'sealed' && (
                                    <>
                                        <div className="pointer-events-none absolute inset-0 -translate-x-6 translate-y-2 -rotate-6 rounded-xl border border-sky-400/35 bg-gradient-to-b from-sky-900/50 to-slate-950/85 opacity-80 shadow-2xl" />
                                        <div className="pointer-events-none absolute inset-0 translate-x-6 translate-y-2 rotate-6 rounded-xl border border-sky-400/35 bg-gradient-to-b from-sky-900/50 to-slate-950/85 opacity-80 shadow-2xl" />
                                        <div className="pointer-events-none absolute -bottom-3 left-1/2 z-40 -translate-x-1/2 -skew-x-6 whitespace-nowrap rounded border-2 border-black bg-amber-300 px-3 py-0.5 font-comic-display text-xs font-black uppercase tracking-wider text-slate-950 shadow-[3px_3px_0_#000]">
                                            LOT ×{safePackCount} •{' '}
                                            {expectedCardsCount} CARTES
                                        </div>
                                    </>
                                )}

                                {stage === 'sealed' && (
                                    <div
                                        onClick={handleTearPack}
                                        className="absolute -inset-x-5 top-5 z-40 flex items-center justify-between cursor-pointer group"
                                    >
                                        <span className="rounded-full border border-black bg-[#16a34a] p-1.5 text-white shadow-[0_0_16px_#22c55e] transition-transform group-hover:scale-110">
                                            <Scissors className="w-3.5 h-3.5" />
                                        </span>
                                        <div className="mx-2 flex-1 border-t-2 border-dashed border-[#a3e635]/90 shadow-[0_0_10px_rgba(163,230,53,0.8)]" />
                                        <span className="rounded bg-black/85 border border-[#a3e635]/50 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-[#ecfccb]">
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

                            {/* Bouton d'ouverture disponible INSTANTANÉMENT (0 attente) */}
                            <div className="mt-8 text-center space-y-3">
                                <button
                                    id="rip-booster-confirm-btn"
                                    type="button"
                                    disabled={stage !== 'sealed'}
                                    onClick={handleTearPack}
                                    className={`inline-flex items-center gap-2.5 rounded-xl px-7 py-3.5 font-comic-display text-lg font-black tracking-wider shadow-2xl transition cursor-pointer ${vis.ctaGradient} ${vis.ctaText}`}
                                >
                                    <Scissors className="w-5 h-5" />
                                    <span>
                                        {safePackCount > 1
                                            ? `Déchirer les ${safePackCount} boosters (${expectedCardsCount} cartes)`
                                            : 'Déchirer la soudure du booster'}
                                    </span>
                                </button>
                                <p className="font-mono text-[11px] text-zinc-400">
                                    Astuce : clique directement sur le sachet pour
                                    l&apos;ouvrir instantanément
                                </p>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="my-auto py-6 space-y-6">
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/50 px-4 py-3">
                            <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm">
                                <span className="font-semibold text-zinc-200">
                                    {allRevealed
                                        ? `Tirage complet révélé (${cards.length} cartes) !`
                                        : 'Clique sur chaque carte Marvel pour la retourner'}
                                </span>
                                {allRevealed && newCardsCount > 0 && !isDemo && (
                                    <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-300">
                                        <CheckCircle2 className="w-3.5 h-3.5" />+
                                        {newCardsCount} nouvelle(s) dans l&apos;album
                                    </span>
                                )}
                                {allRevealed && cards.length > 5 && (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        {(
                                            [
                                                'mythic',
                                                'legendary',
                                                'epic',
                                                'rare',
                                                'common',
                                            ] as CardRarity[]
                                        ).map((r) => {
                                            const cnt = rarityCounts[r];
                                            if (!cnt) return null;
                                            const m = RARITY_METADATA[r];
                                            return (
                                                <span
                                                    key={r}
                                                    className={`inline-flex items-center gap-1 rounded border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] font-bold ${m.colorText}`}
                                                >
                                                    <span
                                                        className={`h-2 w-2 rounded-full ${m.dotColor}`}
                                                    />
                                                    {cnt} {m.label}
                                                </span>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                {!allRevealed && (
                                    <button
                                        id="reveal-all-cards-btn"
                                        type="button"
                                        onClick={revealAll}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 px-4 py-2 font-comic-display text-sm font-black tracking-wider text-zinc-950 transition cursor-pointer"
                                    >
                                        <Eye className="w-4 h-4" />
                                        <span>
                                            {totalSlots > 5
                                                ? `Tout révéler (${totalSlots})`
                                                : 'Tout révéler'}
                                        </span>
                                    </button>
                                )}

                                {allRevealed && cards.length > 5 && (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setSortByRarity((prev) => !prev)
                                        }
                                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 font-mono text-xs font-bold transition cursor-pointer ${
                                            sortByRarity
                                                ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                                                : 'border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200'
                                        }`}
                                    >
                                        <ArrowUpDown className="w-3.5 h-3.5" />
                                        <span>
                                            {sortByRarity
                                                ? 'Tri : Rareté ★'
                                                : 'Trier par rareté'}
                                        </span>
                                    </button>
                                )}

                                {allRevealed &&
                                    packType === 'free' &&
                                    typeof availableFreePacks === 'number' &&
                                    onOpenFreeBatch ? (
                                    <>
                                        {availableFreePacks >= 1 && (
                                            <button
                                                id="open-another-pack-btn"
                                                type="button"
                                                onClick={() => onOpenFreeBatch(1)}
                                                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-comic-display text-sm font-black tracking-wider shadow transition cursor-pointer ${vis.ctaGradient} ${vis.ctaText}`}
                                            >
                                                <Scissors className="w-4 h-4" />
                                                <span>
                                                    ×1 ({availableFreePacks}/10)
                                                </span>
                                            </button>
                                        )}
                                        {availableFreePacks >= 5 && (
                                            <button
                                                type="button"
                                                onClick={() => onOpenFreeBatch(5)}
                                                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/60 bg-sky-500/25 hover:bg-sky-500/40 px-3.5 py-2 font-comic-display text-sm font-black tracking-wider text-sky-100 shadow transition cursor-pointer"
                                            >
                                                <Zap className="w-4 h-4 text-sky-300" />
                                                <span>×5 (25c)</span>
                                            </button>
                                        )}
                                        {availableFreePacks >= 10 && (
                                            <button
                                                type="button"
                                                onClick={() => onOpenFreeBatch(10)}
                                                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/75 bg-amber-400/25 hover:bg-amber-400/35 px-3.5 py-2 font-comic-display text-sm font-black tracking-wider text-amber-200 shadow transition cursor-pointer"
                                            >
                                                <Sparkles className="w-4 h-4 text-amber-300" />
                                                <span>×10 (50c)</span>
                                            </button>
                                        )}
                                    </>
                                ) : (
                                    allRevealed &&
                                    canOpenAnother &&
                                    onOpenAnother && (
                                        <button
                                            id="open-another-pack-btn"
                                            type="button"
                                            onClick={onOpenAnother}
                                            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 font-comic-display text-sm font-black tracking-wider shadow transition cursor-pointer ${vis.ctaGradient} ${vis.ctaText}`}
                                        >
                                            <Scissors className="w-4 h-4" />
                                            <span>
                                                {openAnotherLabel ||
                                                    'Déchirer un autre'}
                                            </span>
                                        </button>
                                    )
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

                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-5">
                            {displayedIndices.map((idx, renderPos) => {
                                const item = cards[idx];
                                const isRevealed =
                                    Boolean(item) && revealedIndices.has(idx);
                                const rarity: CardRarity = item
                                    ? item.card.rarity
                                    : 'common';
                                const isBulk = totalSlots > 5;
                                const entryDelay = Math.min(
                                    renderPos * 0.06,
                                    0.45
                                );

                                if (isBulk) {
                                    return (
                                        <div
                                            key={
                                                item
                                                    ? `${item.card.id}-${idx}`
                                                    : `slot-${idx}`
                                            }
                                        >
                                            {!isRevealed || !item ? (
                                                <MarvelCardBack
                                                    rarity={rarity}
                                                    index={idx}
                                                    isBulk
                                                    onFlip={() => revealOne(idx)}
                                                />
                                            ) : (
                                                <MarvelCard
                                                    card={item.card}
                                                    quantity={item.quantity}
                                                    isNew={item.isNew}
                                                    onSelect={
                                                        onInspectCard
                                                            ? (c) =>
                                                                  onInspectCard(
                                                                      c,
                                                                      item.quantity
                                                                  )
                                                            : undefined
                                                    }
                                                />
                                            )}
                                        </div>
                                    );
                                }

                                return (
                                    <motion.div
                                        key={item ? `${item.card.id}-${idx}` : `slot-${idx}`}
                                        initial={{
                                            opacity: 0,
                                            y: 40,
                                            scale: 0.88,
                                        }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        transition={{
                                            delay: entryDelay,
                                            type: 'spring',
                                            stiffness: 240,
                                            damping: 20,
                                        }}
                                    >
                                        <AnimatePresence mode="wait">
                                            {!isRevealed || !item ? (
                                                <motion.div
                                                    key="card-back"
                                                    exit={{
                                                        rotateY: 90,
                                                        scale: 1.05,
                                                        opacity: 0,
                                                    }}
                                                    transition={{ duration: 0.2 }}
                                                >
                                                    <MarvelCardBack
                                                        rarity={rarity}
                                                        index={idx}
                                                        onFlip={() => revealOne(idx)}
                                                    />
                                                </motion.div>
                                            ) : (
                                                <motion.div
                                                    key="card-front"
                                                    initial={{
                                                        rotateY: -90,
                                                        scale: 1.08,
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
    packCount = 1,
    cards,
    isDemo = false,
    isLoadingCards,
    onConfirmTear,
    canOpenAnother = false,
    openAnotherLabel,
    onOpenAnother,
    availableFreePacks,
    onOpenFreeBatch,
    onClose,
    onInspectCard,
}: PackOpeningModalProps) {
    return (
        <AnimatePresence>
            {isOpen && packType && (
                <PackOpeningCeremonyInner
                    key={`${packType}-${packCount}-${sessionKey}`}
                    packType={packType}
                    packCount={packCount}
                    cards={cards}
                    isDemo={isDemo}
                    isLoadingCards={isLoadingCards}
                    onConfirmTear={onConfirmTear}
                    canOpenAnother={canOpenAnother}
                    openAnotherLabel={openAnotherLabel}
                    onOpenAnother={onOpenAnother}
                    availableFreePacks={availableFreePacks}
                    onOpenFreeBatch={onOpenFreeBatch}
                    onClose={onClose}
                    onInspectCard={onInspectCard}
                />
            )}
        </AnimatePresence>
    );
}
