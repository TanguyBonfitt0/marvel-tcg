'use client';

import React, { useCallback, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import { CardRarity, MarvelCard as MarvelCardType } from '@/types/tcg';
import { useDisplayMode } from '@/components/providers/DisplayModeProvider';

const ThreeCardGridItem = dynamic(
    () =>
        import('@/components/3d/ThreeCardGridItem').then(
            (m) => m.ThreeCardGridItem
        ),
    { ssr: false }
);
import {
    MARVEL_IMAGE_BY_ID,
    normalizeCardAlignment,
    normalizeCardRarity,
    normalizeCardType,
    resolveMarvelCardImage,
} from '@/lib/marvel-catalog';
import { RECYCLE_VALUES } from '@/services/tcg-config';
import {
    Coins,
    Crown,
    Diamond,
    Lock,
    Recycle,
    Sparkles,
    Swords,
} from 'lucide-react';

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
        holoOpacity: 0.12,
        shadowClass: 'shadow-[0_12px_26px_-10px_rgba(0,0,0,0.85)]',
    },
    rare: {
        label: 'RARE',
        frameGradient: 'from-sky-400 via-sky-600 to-slate-900',
        innerTrim: 'border-sky-400/40',
        badgeClass: 'bg-sky-950/95 text-sky-200 border-sky-400/60',
        ovrBg: 'from-sky-500 to-sky-900 text-white border-sky-300/70',
        nameAccent: 'text-sky-200',
        statBar: 'from-sky-500 to-cyan-300',
        holoOpacity: 0.24,
        shadowClass: 'shadow-[0_14px_30px_-10px_rgba(14,165,233,0.35)]',
    },
    epic: {
        label: 'ÉPIQUE',
        frameGradient: 'from-fuchsia-400 via-purple-600 to-indigo-950',
        innerTrim: 'border-purple-400/55',
        badgeClass:
            'bg-gradient-to-r from-purple-900/95 to-fuchsia-900/90 text-purple-100 border-purple-300/70',
        ovrBg: 'from-purple-500 via-violet-600 to-indigo-950 text-white border-purple-200/80',
        nameAccent: 'text-purple-200',
        statBar: 'from-purple-500 via-violet-400 to-fuchsia-300',
        holoOpacity: 0.45,
        shadowClass: 'shadow-[0_16px_36px_-8px_rgba(168,85,247,0.48)]',
    },
    legendary: {
        label: 'LÉGENDAIRE',
        frameGradient: 'from-yellow-200 via-amber-400 to-amber-800',
        innerTrim: 'border-amber-300/70',
        badgeClass:
            'bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-zinc-950 border-yellow-100',
        ovrBg: 'from-yellow-300 via-amber-400 to-amber-600 text-zinc-950 border-white',
        nameAccent: 'text-amber-200',
        statBar: 'from-amber-500 via-yellow-300 to-amber-100',
        holoOpacity: 0.65,
        shadowClass: 'shadow-[0_20px_42px_-8px_rgba(245,158,11,0.55)]',
    },
    mythic: {
        label: 'MYTHIQUE',
        frameGradient: 'from-[#ec1d24] via-amber-300 to-[#ec1d24]',
        innerTrim: 'border-amber-200/85',
        badgeClass:
            'bg-gradient-to-r from-[#ec1d24] via-orange-500 to-amber-400 text-white border-yellow-200',
        ovrBg: 'from-[#ec1d24] via-red-600 to-amber-500 text-white border-amber-200',
        nameAccent: 'text-amber-200',
        statBar: 'from-[#ec1d24] via-orange-400 to-yellow-300',
        holoOpacity: 0.78,
        shadowClass: 'shadow-[0_22px_46px_-6px_rgba(236,29,36,0.65)]',
    },
};

export function getCardImageSrc(
    imageUrl: string | undefined | null,
    cardId?: number,
    cardType: 'character' | 'building' = 'character'
): string {
    if (typeof cardId === 'number') {
        return resolveMarvelCardImage(cardId, imageUrl, cardType);
    }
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

/**
 * Carte verrouillée ultra-légère : 0 hook, 0 animation JS, `content-visibility: auto`.
 */
const LockedMarvelCard = React.memo(function LockedMarvelCard({
    card,
}: {
    card: MarvelCardType;
}) {
    const normalizedRarity = normalizeCardRarity(card.rarity, card);
    const isBuilding = normalizeCardType(card.card_type) === 'building';
    const theme = CARD_RARITY_THEME[normalizedRarity];
    const serialNumber = `#${String(card.id).padStart(3, '0')}`;

    return (
        <div className="card-virtualized relative select-none rounded-2xl p-[2px] bg-gradient-to-b from-slate-800/85 to-[#07090f] shadow-lg">
            <div className="relative flex flex-col justify-between overflow-hidden rounded-[14px] bg-[#0b0f18] border border-white/[0.08] min-h-[382px] p-4 bg-comic-halftone">
                <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-bold tracking-widest text-zinc-500">
                        {serialNumber}
                    </span>
                    <span className="rounded border border-white/10 bg-black/70 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                        {theme.label}
                    </span>
                </div>

                <div className="my-auto flex flex-col items-center justify-center py-8 text-center">
                    <div className="relative mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/10 bg-[#111724] text-slate-500 shadow-inner">
                        <Lock className="w-7 h-7" />
                    </div>
                    <span className="font-comic-display text-base font-bold tracking-wider text-zinc-400">
                        {isBuilding ? 'LIEU CLASSIFIÉ' : 'DOSSIER CLASSIFIÉ'}
                    </span>
                    <span className="mt-1 font-mono text-[11px] text-zinc-500 max-w-[160px] truncate">
                        {card.name}
                    </span>
                </div>

                <div className="flex items-center justify-between border-t border-white/[0.07] pt-2.5 text-[10px] font-mono text-zinc-500">
                    <span>
                        {isBuilding ? 'ARCHIVES LIEUX' : 'ARCHIVES S.H.I.E.L.D.'}
                    </span>
                    <span>NON DÉBLOQUÉ</span>
                </div>
            </div>
        </div>
    );
});

const UnlockedMarvelCard = React.memo(function UnlockedMarvelCard({
    card,
    quantity,
    isNew = false,
    onRecycleOne,
    recycling = false,
    onSelect,
}: Omit<MarvelCardProps, 'locked'>) {
    const cardRef = useRef<HTMLDivElement>(null);
    const rafRef = useRef<number | null>(null);
    const [fallbackCardId, setFallbackCardId] = useState<number | null>(null);
    const [errorCardId, setErrorCardId] = useState<number | null>(null);
    const useCatalogFallback = fallbackCardId === card.id;
    const imgError = errorCardId === card.id;

    const normalizedRarity = normalizeCardRarity(card.rarity, card);
    const normalizedAlignment = normalizeCardAlignment(card.alignment);
    const isBuilding = normalizeCardType(card.card_type) === 'building';

    const theme = CARD_RARITY_THEME[normalizedRarity];
    const avgPower = computeCardOvr(card);
    const serialNumber = `#${String(card.id).padStart(3, '0')}`;
    const recycleGain = RECYCLE_VALUES[normalizedRarity];
    const primarySrc = getCardImageSrc(
        card.image_url,
        card.id,
        isBuilding ? 'building' : 'character'
    );
    const catalogBackupSrc = isBuilding
        ? ''
        : MARVEL_IMAGE_BY_ID.get(card.id) || '';
    const imgSrc = useCatalogFallback ? catalogBackupSrc : primarySrc;

    function handleImageError() {
        if (
            !useCatalogFallback &&
            catalogBackupSrc &&
            catalogBackupSrc !== primarySrc
        ) {
            setFallbackCardId(card.id);
            return;
        }
        setErrorCardId(card.id);
    }

    function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
        // Inclinaison 3D réservée uniquement aux pointeurs souris (0 surcharge sur mobile tactile)
        if (e.pointerType !== 'mouse' || !cardRef.current) return;
        const el = cardRef.current;
        const clientX = e.clientX;
        const clientY = e.clientY;

        if (rafRef.current !== null) return;
        rafRef.current = window.requestAnimationFrame(() => {
            rafRef.current = null;
            const rect = el.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;
            const xPct = Math.max(
                0,
                Math.min(1, (clientX - rect.left) / rect.width)
            );
            const yPct = Math.max(
                0,
                Math.min(1, (clientY - rect.top) / rect.height)
            );

            el.classList.add('is-tilting');
            el.style.setProperty('--rx', `${((0.5 - yPct) * 16).toFixed(2)}deg`);
            el.style.setProperty('--ry', `${((xPct - 0.5) * 16).toFixed(2)}deg`);
            el.style.setProperty('--sx', `${(xPct * 100).toFixed(1)}%`);
            el.style.setProperty('--sy', `${(yPct * 100).toFixed(1)}%`);
            el.style.setProperty('--fa', `${(95 + xPct * 70).toFixed(1)}deg`);
        });
    }

    function handlePointerLeave() {
        if (rafRef.current !== null) {
            window.cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
        }
        const el = cardRef.current;
        if (!el) return;
        el.classList.remove('is-tilting');
        el.style.setProperty('--rx', '0deg');
        el.style.setProperty('--ry', '0deg');
        el.style.setProperty('--sx', '50%');
        el.style.setProperty('--sy', '50%');
    }

    const statList = [
        { label: 'INT', value: card.intelligence },
        { label: 'FOR', value: card.strength },
        { label: 'VIT', value: card.speed },
        { label: 'END', value: card.durability },
        { label: 'PUI', value: card.power },
        { label: 'CMB', value: card.combat },
    ];

    const baseAlignmentLabel =
        normalizedAlignment === 'good'
            ? 'Héros'
            : normalizedAlignment === 'bad'
              ? 'Vilain'
              : isBuilding
                ? 'Neutre'
                : 'Anti-Héros';
    const alignmentLabel = isBuilding
        ? `Bâtiment • ${baseAlignmentLabel}`
        : baseAlignmentLabel;

    /* =========================================================================
       DESIGN 1 : MYTHIQUE — VÉRITABLE COUVERTURE MARVEL COMICS #1 HOLOGRAPHIQUE
       ========================================================================= */
    if (normalizedRarity === 'mythic') {
        return (
            <div className="card-virtualized relative select-none">
                <div
                    ref={cardRef}
                    onPointerMove={handlePointerMove}
                    onPointerLeave={handlePointerLeave}
                    onClick={() => onSelect?.(card)}
                    className={`group card-3d-tilt relative rounded-2xl p-[3px] bg-gradient-to-br from-[#ec1d24] via-yellow-300 to-[#ec1d24] mythic-foil-sheen ${theme.shadowClass} ${
                        onSelect ? 'cursor-pointer' : ''
                    }`}
                >
                    {/* Marge papier comics authentique crème/blanche + cadre encré noir */}
                    <div className="relative rounded-[13px] bg-[#f7f1df] p-[3.5px] shadow-inner">
                        <div className="relative flex min-h-[374px] flex-col justify-between overflow-hidden rounded-[9px] border-[2.5px] border-[#09090b] bg-[#12090c]">
                            {/* Illustration Splash Comics Plein Cadre */}
                            <div className="absolute inset-0">
                                {!imgError && imgSrc ? (
                                    <Image
                                        src={imgSrc}
                                        alt={card.name}
                                        fill
                                        sizes="(max-width: 640px) 90vw, 280px"
                                        loading="lazy"
                                        decoding="async"
                                        unoptimized
                                        referrerPolicy="no-referrer"
                                        onError={handleImageError}
                                        className="object-cover object-top saturate-125 contrast-110 transition-transform duration-500 ease-out group-hover:scale-108"
                                    />
                                ) : (
                                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#3b0a10] to-[#09090b] text-amber-200">
                                        <Swords className="w-12 h-12 mb-2 text-[#ec1d24]" />
                                        <span className="font-comic-display text-lg font-black">
                                            {card.name}
                                        </span>
                                    </div>
                                )}

                                {/* Rayons d'action Comics + Trame Ben-Day Halftone */}
                                <div className="pointer-events-none absolute inset-0 comic-speedlines opacity-55" />
                                <div className="pointer-events-none absolute inset-0 comic-ben-day-light opacity-30" />
                                <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.42)_0%,transparent_28%,transparent_52%,rgba(9,9,11,0.92)_86%,#09090b_100%)]" />
                            </div>

                            {/* HOLOGRAPHIE PRISMATIQUE + PAILLETTES + REFLET CURSEUR 3D (compositing GPU pur) */}
                            <div className="pointer-events-none absolute inset-0 z-20 holo-mythic-prismatic opacity-35" />
                            <div className="pointer-events-none absolute inset-0 z-20 holo-sparkle-dots" />
                            <div
                                style={
                                    {
                                        '--prism-opacity': 0.58,
                                    } as React.CSSProperties
                                }
                                className="pointer-events-none absolute inset-0 z-20 card-cursor-prismatic"
                            />
                            <div
                                style={
                                    {
                                        '--sheen-opacity': 0.55,
                                    } as React.CSSProperties
                                }
                                className="pointer-events-none absolute inset-0 z-20 card-cursor-sheen"
                            />

                            {/* EN-TÊTE COUVERTURE MARVEL COMICS : CORNER BOX + MASTHEAD + STARBURST OVR */}
                            <div className="relative z-30 flex items-start justify-between p-2">
                                <div className="flex items-start gap-1.5">
                                    {/* Authentique "Marvel Corner Box" d'édition #1 */}
                                    <div className="flex flex-col items-center rounded-[3px] border-2 border-black bg-[#f7f1df] px-1.5 py-1 text-black shadow-[2.5px_2.5px_0_#000]">
                                        <span className="marvel-brick px-1 py-[1px] text-[9px] leading-none">
                                            MARVEL
                                        </span>
                                        <span className="mt-0.5 font-comic-display text-[11px] font-black leading-none text-black">
                                            {serialNumber}
                                        </span>
                                        <span className="mt-0.5 border-t border-black/40 pt-[1px] font-mono text-[7px] font-extrabold uppercase leading-none text-[#b91c1c]">
                                            ÉD. #1
                                        </span>
                                    </div>

                                    {/* Bandeau titre de couverture Comics */}
                                    <div className="flex flex-col gap-1">
                                        <div className="-skew-x-6 border-2 border-black bg-[#ec1d24] px-2 py-0.5 shadow-[2.5px_2.5px_0_#000]">
                                            <span className="inline-flex items-center gap-1 font-comic-display text-[11px] font-black tracking-wider text-yellow-200">
                                                <Sparkles className="w-3 h-3 text-yellow-300" />
                                                MYTHIQUE • COMICS
                                            </span>
                                        </div>
                                        {isNew && (
                                            <span className="self-start -skew-x-6 border-[1.5px] border-black bg-yellow-300 px-1.5 py-[1px] font-comic-display text-[10px] font-black text-black shadow-[2px_2px_0_#000]">
                                                1ST PRINT • NEW!
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Étoile d'impact Comics 12 branches pour l'OVR */}
                                <div className="flex flex-col items-end gap-1">
                                    <div className="relative flex h-13 w-13 items-center justify-center bg-black p-[2px] clip-comic-starburst drop-shadow-[2px_3px_0_rgba(0,0,0,0.95)]">
                                        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-yellow-300 via-amber-400 to-orange-500 clip-comic-starburst text-black">
                                            <span className="font-mono text-[7px] font-black leading-none">
                                                OVR
                                            </span>
                                            <span className="font-comic-display text-base font-black leading-none">
                                                {avgPower}
                                            </span>
                                        </div>
                                    </div>
                                    {typeof quantity === 'number' &&
                                        quantity > 0 && (
                                            <span className="border-[1.5px] border-black bg-[#f7f1df] px-1.5 py-[1px] font-mono text-[10px] font-black text-black shadow-[2px_2px_0_#000]">
                                                ×{quantity}
                                            </span>
                                        )}
                                </div>
                            </div>

                            {/* BAS DE COUVERTURE : CAPTION BOX JAUNE + TITRE ENCRÉ + CASES DE STATS COMICS */}
                            <div className="relative z-30 mt-auto p-2.5 pt-8 space-y-2">
                                <div className="space-y-0.5">
                                    <div className="inline-flex items-center gap-1.5 -skew-x-6 border-[1.5px] border-black bg-yellow-300 px-2 py-[1px] text-[9px] font-black uppercase tracking-wider text-black shadow-[2px_2px_0_#000]">
                                        <span>{alignmentLabel}</span>
                                        <span>•</span>
                                        <span>VARIANT FOIL</span>
                                    </div>

                                    <h3 className="font-comic-display italic text-[24px] font-black leading-[0.95] tracking-wide text-yellow-200 comic-text-outline truncate pt-0.5">
                                        {card.name}
                                    </h3>
                                    <p className="font-mono text-[10px] font-bold text-amber-100/90 truncate drop-shadow">
                                        {card.full_name &&
                                        card.full_name !== '-'
                                            ? card.full_name
                                            : 'Édition Collector Marvel Comics'}
                                    </p>
                                </div>

                                {/* Bandeau de stats façon cases de bande dessinée encrées */}
                                <div className="rounded border-2 border-black bg-[#f7f1df] p-1.5 text-black shadow-[2.5px_2.5px_0_#000]">
                                    <div className="grid grid-cols-6 gap-1 text-center">
                                        {statList.map((st) => (
                                            <div
                                                key={st.label}
                                                className="rounded-[2px] border border-black/80 bg-white px-0.5 py-0.5"
                                            >
                                                <div className="font-mono text-[7.5px] font-extrabold text-zinc-600 leading-none">
                                                    {st.label}
                                                </div>
                                                <div className="mt-0.5 font-comic-display text-xs font-black text-[#b91c1c] leading-none">
                                                    {st.value}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {typeof quantity === 'number' &&
                                    quantity > 1 &&
                                    onRecycleOne && (
                                        <button
                                            type="button"
                                            disabled={recycling}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onRecycleOne(card.id);
                                            }}
                                            className="w-full flex items-center justify-between rounded border-2 border-black bg-amber-300 hover:bg-yellow-200 disabled:opacity-50 px-2.5 py-1 text-[11px] font-extrabold text-black shadow-[2px_2px_0_#000] transition cursor-pointer"
                                        >
                                            <span className="inline-flex items-center gap-1">
                                                <Recycle className="w-3.5 h-3.5" />
                                                Forger 1 doublon
                                            </span>
                                            <span className="inline-flex items-center gap-0.5 font-mono text-[10px] font-black">
                                                <Coins className="w-3 h-3" />+
                                                {recycleGain}
                                            </span>
                                        </button>
                                    )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    /* =========================================================================
       DESIGN 2 : LÉGENDAIRE — SHOWCASE FULL-ART OR ASGARDIEN HOLOGRAPHIQUE
       ========================================================================= */
    if (normalizedRarity === 'legendary') {
        return (
            <div className="card-virtualized relative select-none">
                <div
                    ref={cardRef}
                    onPointerMove={handlePointerMove}
                    onPointerLeave={handlePointerLeave}
                    onClick={() => onSelect?.(card)}
                    className={`group card-3d-tilt relative rounded-2xl p-[3px] bg-gradient-to-br ${theme.frameGradient} ${theme.shadowClass} ${
                        onSelect ? 'cursor-pointer' : ''
                    }`}
                >
                    <div className="relative flex min-h-[378px] flex-col justify-between overflow-hidden rounded-[13px] bg-[#120e05] border border-yellow-200/60">
                        {/* Illustration Full-Bleed du haut jusqu'en bas de la carte */}
                        <div className="absolute inset-0">
                            {!imgError && imgSrc ? (
                                <Image
                                    src={imgSrc}
                                    alt={card.name}
                                    fill
                                    sizes="(max-width: 640px) 90vw, 280px"
                                    loading="lazy"
                                    decoding="async"
                                    unoptimized
                                    referrerPolicy="no-referrer"
                                    onError={handleImageError}
                                    className="object-cover object-top saturate-115 transition-transform duration-500 ease-out group-hover:scale-108"
                                />
                            ) : (
                                <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-amber-950 to-black text-amber-300">
                                    <Swords className="w-10 h-10 mb-2" />
                                    <span className="font-comic-display text-base font-bold">
                                        {card.name}
                                    </span>
                                </div>
                            )}

                            {/* Vignettage doré royal */}
                            <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(20,14,4,0.52)_0%,transparent_28%,rgba(16,11,3,0.45)_58%,rgba(12,9,3,0.95)_84%,#0b0803_100%)]" />
                        </div>

                        {/* Cadre filigrane intérieur Or Asgardien ciselé */}
                        <div className="pointer-events-none absolute inset-2 z-20 rounded-[10px] border border-amber-300/55 shadow-[inset_0_0_18px_rgba(251,191,36,0.25)]" />

                        {/* HOLOGRAPHIE OR & ARC-EN-CIEL + REFLET CURSEUR (compositing GPU pur) */}
                        <div className="pointer-events-none absolute inset-0 z-20 holo-legendary-foil opacity-35" />
                        <div className="pointer-events-none absolute inset-0 z-20 holo-sparkle-dots" />
                        <div
                            style={
                                {
                                    '--prism-opacity': 0.55,
                                } as React.CSSProperties
                            }
                            className="pointer-events-none absolute inset-0 z-20 card-cursor-prismatic"
                        />
                        <div
                            style={
                                {
                                    '--sheen-opacity': 0.52,
                                } as React.CSSProperties
                            }
                            className="pointer-events-none absolute inset-0 z-20 card-cursor-sheen"
                        />

                        {/* En-tête Couronne Légendaire */}
                        <div className="relative z-30 flex items-start justify-between p-3.5">
                            <div className="flex flex-col items-start gap-1">
                                <span
                                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-comic-display text-[11px] font-black tracking-wider shadow-[0_4px_14px_rgba(245,158,11,0.5)] ${theme.badgeClass}`}
                                >
                                    <Crown className="w-3 h-3" />
                                    {theme.label}
                                </span>
                                <div className="flex items-center gap-1">
                                    <span className="rounded border border-amber-300/35 bg-black/80 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-200">
                                        {serialNumber}
                                    </span>
                                    {isNew && (
                                        <span className="rounded bg-[#ec1d24] px-1.5 py-0.5 font-comic-display text-[10px] font-black tracking-wider text-white shadow-[0_0_10px_rgba(236,29,36,0.9)]">
                                            NOUVEAU
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div className="flex flex-col items-end gap-1">
                                <div
                                    className={`flex flex-col items-center justify-center rounded-lg border-2 bg-gradient-to-b px-2.5 py-1 leading-none shadow-[0_6px_16px_rgba(245,158,11,0.5)] ${theme.ovrBg}`}
                                >
                                    <span className="font-mono text-[8px] font-black uppercase">
                                        OVR
                                    </span>
                                    <span className="font-mono text-sm font-black">
                                        {avgPower}
                                    </span>
                                </div>
                                {typeof quantity === 'number' &&
                                    quantity > 0 && (
                                        <span className="rounded border border-amber-300/40 bg-black/85 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                                            ×{quantity}
                                        </span>
                                    )}
                            </div>
                        </div>

                        {/* Plaque Showcase Or & Obsidienne en bas */}
                        <div className="relative z-30 mt-auto p-3.5 pt-6 space-y-2.5">
                            <div>
                                <div className="mb-1 flex items-center gap-1.5">
                                    <span className="marvel-brick px-1.5 py-[1px] text-[9px]">
                                        MARVEL
                                    </span>
                                    <span className="rounded border border-amber-300/45 bg-amber-950/85 px-1.5 py-[1px] font-mono text-[9px] font-bold uppercase tracking-wider text-amber-200">
                                        {alignmentLabel} • GOLD FOIL
                                    </span>
                                </div>
                                <h3 className="font-comic-display italic text-2xl font-black leading-none tracking-wide text-amber-200 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] truncate">
                                    {card.name}
                                </h3>
                                <p className="text-[11px] font-medium text-amber-100/75 truncate">
                                    {card.full_name && card.full_name !== '-'
                                        ? card.full_name
                                        : 'Édition Légendaire Marvel'}
                                </p>
                            </div>

                            <div className="rounded-xl border border-amber-300/30 bg-black/80 p-2.5">
                                <div className="grid grid-cols-3 gap-x-2.5 gap-y-1.5">
                                    {statList.map((st) => (
                                        <div
                                            key={st.label}
                                            className="space-y-0.5"
                                        >
                                            <div className="flex items-center justify-between font-mono text-[9px]">
                                                <span className="text-amber-200/70 font-bold">
                                                    {st.label}
                                                </span>
                                                <span className="text-amber-100 font-bold">
                                                    {st.value}
                                                </span>
                                            </div>
                                            <div className="h-1 w-full rounded-full bg-zinc-800 overflow-hidden">
                                                <div
                                                    style={{
                                                        width: `${st.value}%`,
                                                    }}
                                                    className={`h-full rounded-full bg-gradient-to-r ${theme.statBar}`}
                                                />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {typeof quantity === 'number' &&
                                quantity > 1 &&
                                onRecycleOne && (
                                    <button
                                        type="button"
                                        disabled={recycling}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onRecycleOne(card.id);
                                        }}
                                        className="w-full flex items-center justify-between rounded-lg border border-amber-300/50 bg-amber-400/20 hover:bg-amber-400/30 disabled:opacity-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-100 transition cursor-pointer"
                                    >
                                        <span className="inline-flex items-center gap-1.5">
                                            <Recycle className="w-3.5 h-3.5 text-amber-300" />
                                            Recycler 1 doublon
                                        </span>
                                        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-amber-200">
                                            <Coins className="w-3 h-3" />+
                                            {recycleGain}
                                        </span>
                                    </button>
                                )}
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    /* =========================================================================
       DESIGN 3 : COMMUNE, RARE & ÉPIQUE (ÉPIQUE EN VIOLET AMÉLIORÉ + RUNES FOIL)
       ========================================================================= */
    const isEpic = normalizedRarity === 'epic';

    return (
        <div className="card-virtualized relative select-none">
            <div
                ref={cardRef}
                onPointerMove={handlePointerMove}
                onPointerLeave={handlePointerLeave}
                onClick={() => onSelect?.(card)}
                className={`group card-3d-tilt relative rounded-2xl ${
                    isEpic ? 'p-[3px]' : 'p-[2.5px]'
                } bg-gradient-to-br ${theme.frameGradient} ${theme.shadowClass} ${
                    onSelect ? 'cursor-pointer' : ''
                }`}
            >
                <div
                    className={`relative flex min-h-[378px] flex-col justify-between overflow-hidden rounded-[13.5px] ${
                        isEpic ? 'bg-[#0e0818]' : 'bg-[#090b10]'
                    } border ${theme.innerTrim}`}
                >
                    {/* Coins d'armure lumineux exclusifs à l'édition Épique Violette */}
                    {isEpic && (
                        <>
                            <div className="pointer-events-none absolute left-1.5 top-1.5 z-30 h-3.5 w-3.5 rounded-tl-md border-l-2 border-t-2 border-purple-300/85" />
                            <div className="pointer-events-none absolute right-1.5 top-1.5 z-30 h-3.5 w-3.5 rounded-tr-md border-r-2 border-t-2 border-purple-300/85" />
                            <div className="pointer-events-none absolute bottom-1.5 left-1.5 z-30 h-3.5 w-3.5 rounded-bl-md border-b-2 border-l-2 border-purple-300/85" />
                            <div className="pointer-events-none absolute bottom-1.5 right-1.5 z-30 h-3.5 w-3.5 rounded-br-md border-b-2 border-r-2 border-purple-300/85" />
                            <div className="pointer-events-none absolute inset-0 z-20 holo-epic-foil opacity-32" />
                        </>
                    )}

                    {/* Reflet dynamique au curseur (actif au survol souris uniquement) */}
                    <div
                        style={
                            {
                                '--sheen-opacity': theme.holoOpacity,
                            } as React.CSSProperties
                        }
                        className="pointer-events-none absolute inset-0 z-30 card-cursor-sheen"
                    />
                    {normalizedRarity !== 'common' && (
                        <div
                            style={
                                {
                                    '--prism-opacity': isEpic ? 0.42 : 0.18,
                                } as React.CSSProperties
                            }
                            className="pointer-events-none absolute inset-0 z-30 card-cursor-prismatic"
                        />
                    )}

                    {/* Zone Portrait agrandie pour un format TCG uniforme */}
                    <div className="relative flex-1 min-h-[268px] w-full overflow-hidden bg-[#111520]">
                        {!imgError && imgSrc ? (
                            <Image
                                src={imgSrc}
                                alt={card.name}
                                fill
                                sizes="(max-width: 640px) 90vw, 280px"
                                loading="lazy"
                                decoding="async"
                                unoptimized
                                referrerPolicy="no-referrer"
                                onError={handleImageError}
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

                        <div
                            className={`pointer-events-none absolute inset-0 bg-gradient-to-t ${
                                isEpic
                                    ? 'from-[#0e0818] via-purple-950/20 to-black/35'
                                    : 'from-[#090b10] via-[#090b10]/20 to-black/35'
                            }`}
                        />

                        {/* En-tête : Rareté + Numéro + Médaillon OVR */}
                        <div className="absolute inset-x-2.5 top-2.5 z-20 flex items-start justify-between gap-1.5">
                            <div className="flex flex-col items-start gap-1">
                                <span
                                    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-comic-display text-[11px] font-extrabold tracking-wider shadow-md ${theme.badgeClass}`}
                                >
                                    {isEpic && (
                                        <Diamond className="w-2.5 h-2.5 text-fuchsia-300" />
                                    )}
                                    {theme.label}
                                </span>

                                <div className="flex items-center gap-1">
                                    <span className="rounded bg-black/80 px-1.5 py-0.5 font-mono text-[9px] font-bold text-zinc-300">
                                        {serialNumber}
                                    </span>
                                    {isNew && (
                                        <span className="rounded bg-[#ec1d24] px-1.5 py-0.5 font-comic-display text-[10px] font-black tracking-wider text-white shadow-[0_0_10px_rgba(236,29,36,0.8)]">
                                            NOUVEAU
                                        </span>
                                    )}
                                </div>
                            </div>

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

                                {typeof quantity === 'number' &&
                                    quantity > 0 && (
                                        <span className="rounded border border-white/20 bg-black/85 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                                            ×{quantity}
                                        </span>
                                    )}
                            </div>
                        </div>

                        {/* Cartouche Nom du Personnage */}
                        <div className="absolute inset-x-3 bottom-2 z-20 flex items-end justify-between gap-2">
                            <div className="min-w-0">
                                <div className="mb-1 flex items-center gap-1.5">
                                    <span className="marvel-brick px-1.5 py-[1px] text-[9px]">
                                        MARVEL
                                    </span>
                                    <span
                                        className={`rounded px-1.5 py-[1px] font-mono text-[9px] font-bold uppercase tracking-wider ${
                                            isEpic
                                                ? 'bg-purple-950/90 text-purple-200 border border-purple-400/45'
                                                : card.alignment === 'good'
                                                  ? 'bg-sky-950/90 text-sky-300 border border-sky-400/30'
                                                  : card.alignment === 'bad'
                                                    ? 'bg-red-950/90 text-red-300 border border-red-400/30'
                                                    : 'bg-zinc-900/90 text-amber-200 border border-amber-400/30'
                                        }`}
                                    >
                                        {alignmentLabel}
                                        {isEpic ? ' • FOIL' : ''}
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

                    {/* Panneau des 6 Powerstats */}
                    <div
                        className={`relative z-20 space-y-2.5 ${
                            isEpic
                                ? 'bg-gradient-to-b from-[#130a22] to-[#090512] border-t border-purple-400/25'
                                : 'bg-[#090b10] border-t border-white/[0.06]'
                        } px-3 pb-3 pt-2.5`}
                    >
                        <div className="grid grid-cols-3 gap-x-2.5 gap-y-1.5">
                            {statList.map((st) => (
                                <div key={st.label} className="space-y-0.5">
                                    <div className="flex items-center justify-between font-mono text-[9px]">
                                        <span
                                            className={
                                                isEpic
                                                    ? 'text-purple-300/75 font-bold'
                                                    : 'text-zinc-500 font-bold'
                                            }
                                        >
                                            {st.label}
                                        </span>
                                        <span className="text-zinc-100 font-bold">
                                            {st.value}
                                        </span>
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

                        {typeof quantity === 'number' &&
                            quantity > 1 &&
                            onRecycleOne && (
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
                                        <Coins className="w-3 h-3" />+
                                        {recycleGain}
                                    </span>
                                </button>
                            )}
                    </div>
                </div>
            </div>
        </div>
    );
});

export const MarvelCard = React.memo(function MarvelCard(
    props: MarvelCardProps
) {
    const { effectiveMode } = useDisplayMode();
    const [fallback2D, setFallback2D] = useState(false);

    const handleFallback = useCallback(() => {
        setFallback2D(true);
    }, []);

    if (props.locked) {
        return <LockedMarvelCard card={props.card} />;
    }

    if (effectiveMode === '3d' && !fallback2D) {
        return (
            <ThreeCardGridItem
                card={props.card}
                quantity={props.quantity}
                isNew={props.isNew}
                onRecycleOne={props.onRecycleOne}
                recycling={props.recycling}
                onSelect={props.onSelect}
                onFallback={handleFallback}
            />
        );
    }

    return <UnlockedMarvelCard {...props} />;
});