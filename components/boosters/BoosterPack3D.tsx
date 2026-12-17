'use client';

import React, { useRef, useState } from 'react';
import Image from 'next/image';
import { PackType } from '@/types/tcg';
import {
    FreePackStackState,
    getFreePackStackState,
    PACK_DEFINITIONS,
    PACK_VISUALS,
    RARITY_METADATA,
} from '@/services/tcg-config';
import {
    Clock,
    Coins,
    Eye,
    RotateCw,
    Scissors,
    Sparkles,
    Zap,
} from 'lucide-react';

interface FoilBoosterVisualProps {
    packType: PackType;
    flipped?: boolean;
    hideTopSeal?: boolean;
    interactiveTilt?: boolean;
    size?: 'md' | 'lg';
    onClickPack?: () => void;
}

/**
 * Représentation physique réaliste d'un vrai sachet booster scellé en aluminium/Mylar :
 * Optimisée 60/120 FPS : inclinaison 3D CSS pure (rAF souris uniquement, 0 Framer Motion),
 * zéro `backdrop-blur` ni `filter: drop-shadow` dans les calques 3D.
 */
export const FoilBoosterVisual = React.memo(function FoilBoosterVisual({
    packType,
    flipped = false,
    hideTopSeal = false,
    interactiveTilt = true,
    size = 'md',
    onClickPack,
}: FoilBoosterVisualProps) {
    const def = PACK_DEFINITIONS[packType];
    const vis = PACK_VISUALS[packType];
    const tiltRef = useRef<HTMLDivElement>(null);
    const rafRef = useRef<number | null>(null);

    function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
        if (!interactiveTilt || e.pointerType !== 'mouse' || !tiltRef.current) {
            return;
        }
        const el = tiltRef.current;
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
            el.style.setProperty(
                '--brx',
                `${((0.5 - yPct) * 16).toFixed(2)}deg`
            );
            el.style.setProperty(
                '--bry',
                `${((xPct - 0.5) * 20).toFixed(2)}deg`
            );
            el.style.setProperty('--bsx', `${(xPct * 100).toFixed(1)}%`);
            el.style.setProperty('--bsy', `${(yPct * 100).toFixed(1)}%`);
        });
    }

    function handlePointerLeave() {
        if (rafRef.current !== null) {
            window.cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
        }
        const el = tiltRef.current;
        if (!el) return;
        el.classList.remove('is-tilting');
        el.style.setProperty('--brx', '0deg');
        el.style.setProperty('--bry', '0deg');
        el.style.setProperty('--bsx', '50%');
        el.style.setProperty('--bsy', '35%');
    }

    const dimensions =
        size === 'lg'
            ? 'w-[252px] sm:w-[300px] h-[402px] sm:h-[472px]'
            : 'w-[258px] sm:w-[272px] h-[416px] sm:h-[436px]';

    const rarityOrder = ['mythic', 'legendary', 'epic', 'rare', 'common'] as const;

    return (
        <div
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            onClick={onClickPack}
            style={{ perspective: 1200 }}
            className={`booster-hover-root relative mx-auto select-none ${dimensions} ${
                onClickPack ? 'cursor-pointer' : ''
            }`}
        >
            {/* Ombre portée douce pré-calculée (évite le coût GPU de `filter: drop-shadow` sur un élément 3D) */}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-x-3 -bottom-5 top-6 rounded-3xl bg-black/55 shadow-[0_24px_38px_rgba(0,0,0,0.85)]"
            />
            <div ref={tiltRef} className="booster-3d-tilt relative h-full w-full">
                <div
                    style={{
                        transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
                    }}
                    className="booster-flip-stage relative h-full w-full"
                >
                    {/* =========================================================
                        FACE AVANT DU BOOSTER PHYSIQUE
                       ========================================================= */}
                    <div
                        style={{
                            backfaceVisibility: 'hidden',
                            WebkitBackfaceVisibility: 'hidden',
                            transform: 'translateZ(1px)',
                        }}
                        className="absolute inset-0 flex flex-col"
                    >
                        {/* 1. SOUDURE THERMIQUE SUPÉRIEURE CRANTÉE */}
                        {!hideTopSeal ? (
                            <div
                                style={{ background: vis.crimpGradient }}
                                className="relative h-7 w-full shrink-0 booster-serrated-top overflow-hidden border-b border-black/70 shadow-[0_3px_6px_rgba(0,0,0,0.65)] z-20"
                            >
                                <div className="absolute inset-0 booster-crimp-ridges opacity-85" />
                                <div className="relative z-10 flex h-full items-end justify-between px-3 pb-1 font-mono text-[8px] font-bold tracking-[0.18em] text-white/85">
                                    <span>{vis.lotCode}</span>
                                    <span>SEALED FOIL</span>
                                </div>
                            </div>
                        ) : (
                            <div className="h-7 w-full shrink-0" />
                        )}

                        {/* 2. CORPS BOMBÉ EN ALUMINIUM / MYLAR DU SACHET */}
                        <div className="relative flex-1 w-full overflow-hidden bg-zinc-950">
                            {/* Illustration comic-book plein cadre */}
                            <Image
                                src={vis.artworkUrl}
                                alt={def.name}
                                fill
                                sizes="300px"
                                loading="eager"
                                decoding="async"
                                draggable={false}
                                className="object-cover object-center scale-[1.03] saturate-115 contrast-105"
                            />

                            {/* Vernis métallisé léger selon l'édition (compositing GPU alpha pur) */}
                            <div
                                style={{ background: vis.foilOverlay }}
                                className="pointer-events-none absolute inset-0 opacity-45"
                            />

                            {/* Vignettage haut & bas ciblé pour lisibilité sans assombrir le centre */}
                            <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.68)_0%,rgba(0,0,0,0.12)_26%,rgba(0,0,0,0.06)_64%,rgba(0,0,0,0.88)_100%)]" />

                            {/* Relief subtil du paquet de cartes rigides scellé à l'intérieur */}
                            <div className="pointer-events-none absolute inset-x-5 inset-y-6 rounded-md border border-white/[0.12]" />

                            {/* Ombrage cylindrique 3D & plis métalliques d'angle */}
                            <div className="pointer-events-none absolute inset-0 booster-pillow-shading z-10" />
                            <div className="pointer-events-none absolute inset-0 booster-foil-crinkles z-10" />

                            {/* Balayage lumineux périodique sur le film aluminium (desktop uniquement) */}
                            <div className="pointer-events-none absolute inset-0 overflow-hidden z-20">
                                <div className="h-full w-1/2 bg-gradient-to-r from-transparent via-white/22 to-transparent animate-foil-sweep" />
                            </div>

                            {/* Reflet spéculaire dynamique au survol souris (CSS pur) */}
                            <div className="pointer-events-none absolute inset-0 z-20 booster-cursor-glare" />

                            {/* Encoche latérale de déchirure ("Tear Notch") en haut à droite */}
                            <div
                                title="Encoche d'ouverture"
                                className="pointer-events-none absolute right-0 top-2.5 z-30 flex items-center"
                            >
                                <span className="mr-1 font-mono text-[7px] font-bold uppercase tracking-widest text-white/85">
                                    TEAR ▸
                                </span>
                                <div className="h-2.5 w-2 bg-[#040906] [clip-path:polygon(100%_0,0_50%,100%_100%)]" />
                            </div>

                            {/* CONTENU IMPRIMÉ SUR LE SACHET AVANT */}
                            <div className="relative z-20 flex h-full flex-col justify-between px-4 py-3.5">
                                {/* En-tête officiel MARVEL TCG */}
                                <div className="flex flex-col items-center text-center">
                                    <div className="rounded border border-emerald-300/35 bg-black/82 px-2 py-0.5 font-mono text-[8px] font-bold tracking-[0.2em] text-emerald-100">
                                        {vis.editionTag}
                                    </div>

                                    <div className="mt-2 flex items-center gap-1.5">
                                        <span className="marvel-brick px-2.5 py-0.5 text-2xl tracking-tight">
                                            MARVEL
                                        </span>
                                        <span className="rounded bg-black/85 border border-emerald-400/40 px-1.5 py-0.5 font-comic-display text-sm font-black tracking-widest text-[#4ade80]">
                                            TCG
                                        </span>
                                    </div>
                                    <span className="mt-1 font-mono text-[8px] font-bold tracking-[0.22em] text-zinc-200 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                                        {vis.seriesLabel}
                                    </span>
                                </div>

                                {/* Bas du sachet : Titre Comics + Sceau métallique embossé */}
                                <div className="space-y-2">
                                    <div className="flex items-end justify-between gap-2">
                                        <div className="min-w-0">
                                            <span className="inline-block rounded-sm border border-black bg-[#16a34a] px-1.5 py-[1px] font-mono text-[8px] font-bold uppercase tracking-wider text-white shadow-[1.5px_1.5px_0_#000]">
                                                {vis.guaranteeBadge}
                                            </span>
                                            <h3 className="mt-1 font-comic-display italic text-[24px] leading-[0.92] font-black text-white drop-shadow-[0_3px_10px_rgba(0,0,0,0.95)]">
                                                {vis.shortTitle}
                                            </h3>
                                        </div>

                                        {/* Macaron métallique embossé "X CARTES" */}
                                        <div
                                            style={{ background: vis.sealBg }}
                                            className={`shrink-0 flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 border-white/60 shadow-[0_6px_16px_rgba(0,0,0,0.85),inset_0_1px_2px_rgba(255,255,255,0.6)] ${vis.sealText}`}
                                        >
                                            <span className="font-comic-display text-xl font-black leading-none">
                                                {def.cardCount}
                                            </span>
                                            <span className="font-mono text-[7px] font-extrabold tracking-widest uppercase">
                                                CARTES
                                            </span>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between border-t border-white/20 pt-1.5 font-mono text-[7.5px] tracking-wider text-zinc-200/90">
                                        <span>© MARVEL • DOOMSDAY</span>
                                        <span>FOIL COLLECTOR PACK</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* 3. SOUDURE THERMIQUE INFÉRIEURE CRANTÉE */}
                        <div
                            style={{ background: vis.crimpGradient }}
                            className="relative h-6 w-full shrink-0 booster-serrated-bottom overflow-hidden border-t border-black/75 z-20"
                        >
                            <div className="absolute inset-0 booster-crimp-ridges opacity-85" />
                        </div>
                    </div>

                    {/* =========================================================
                        VERSO DU BOOSTER PHYSIQUE (SOUDURE DORSALE & TAUX)
                       ========================================================= */}
                    <div
                        style={{
                            backfaceVisibility: 'hidden',
                            WebkitBackfaceVisibility: 'hidden',
                            transform: 'rotateY(180deg) translateZ(1px)',
                        }}
                        className="absolute inset-0 flex flex-col"
                    >
                        {/* Soudure supérieure verso */}
                        <div
                            style={{ background: vis.crimpGradient }}
                            className="relative h-7 w-full shrink-0 booster-serrated-top overflow-hidden border-b border-black/70 z-20"
                        >
                            <div className="absolute inset-0 booster-crimp-ridges opacity-85" />
                        </div>

                        {/* Corps verso avec languette centrale de soudure dorsale ("Back Fin Seal") */}
                        <div className="relative flex-1 w-full overflow-hidden bg-gradient-to-b from-[#102418] via-[#09150e] to-[#050b07] px-4 py-3.5 text-left">
                            <div className="pointer-events-none absolute inset-0 booster-pillow-shading z-20 opacity-85" />

                            {/* Languette verticale centrale de soudure arrière typique d'un vrai sachet */}
                            <div className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-3.5 bg-gradient-to-r from-black/55 via-white/[0.09] to-black/70 border-x border-white/[0.08] shadow-[4px_0_10px_rgba(0,0,0,0.65)] z-10" />

                            <div className="relative z-30 flex h-full flex-col justify-between">
                                <div>
                                    <div className="flex items-center justify-between border-b border-white/15 pb-2">
                                        <div className="flex items-center gap-1.5">
                                            <span className="marvel-brick px-1.5 py-0.5 text-xs">
                                                MARVEL
                                            </span>
                                            <span className="font-comic-display text-xs font-extrabold tracking-wider text-white">
                                                {vis.shortTitle}
                                            </span>
                                        </div>
                                        <span className="font-mono text-[9px] font-bold text-zinc-400">
                                            {def.cardCount} CARTES / PACK
                                        </span>
                                    </div>

                                    <p className="mt-2 text-[11px] leading-snug text-zinc-300 bg-black/45 rounded-lg p-2 border border-white/[0.06]">
                                        {def.description}
                                    </p>

                                    {/* Tableau officiel des taux imprimé au dos du sachet */}
                                    <div className="mt-2.5 rounded-lg border border-white/15 bg-black/82 p-2.5 space-y-1.5">
                                        {def.lastSlotWeights ? (
                                            <>
                                                <div className="font-mono text-[9px] font-bold uppercase tracking-widest text-zinc-300 border-b border-white/10 pb-1">
                                                    Cartes 1 à 4 (C / R / É)
                                                </div>
                                                {(
                                                    [
                                                        'epic',
                                                        'rare',
                                                        'common',
                                                    ] as const
                                                ).map((rar) => {
                                                    const meta =
                                                        RARITY_METADATA[rar];
                                                    const pct =
                                                        def.weights[rar];
                                                    return (
                                                        <div
                                                            key={rar}
                                                            className="space-y-0.5"
                                                        >
                                                            <div className="flex items-center justify-between text-[10px]">
                                                                <span
                                                                    className={`font-semibold ${meta.colorText}`}
                                                                >
                                                                    {meta.label}
                                                                </span>
                                                                <span className="font-mono font-bold text-white">
                                                                    {pct}%
                                                                </span>
                                                            </div>
                                                            <div className="h-1 w-full rounded-full bg-zinc-800 overflow-hidden">
                                                                <div
                                                                    style={{
                                                                        width: `${Math.min(100, pct * 1.4)}%`,
                                                                    }}
                                                                    className={`h-full rounded-full ${meta.barColor}`}
                                                                />
                                                            </div>
                                                        </div>
                                                    );
                                                })}

                                                <div className="pt-1 font-mono text-[9px] font-bold uppercase tracking-widest text-[#a3e635] border-t border-white/10">
                                                    5e Carte (Garantie)
                                                </div>
                                                {(
                                                    [
                                                        'mythic',
                                                        'legendary',
                                                    ] as const
                                                ).map((rar) => {
                                                    const meta =
                                                        RARITY_METADATA[rar];
                                                    const pct =
                                                        def.lastSlotWeights?.[
                                                            rar
                                                        ] ?? 0;
                                                    return (
                                                        <div
                                                            key={`last-${rar}`}
                                                            className="space-y-0.5"
                                                        >
                                                            <div className="flex items-center justify-between text-[10px]">
                                                                <span
                                                                    className={`font-semibold ${meta.colorText}`}
                                                                >
                                                                    {meta.label}
                                                                </span>
                                                                <span className="font-mono font-bold text-white">
                                                                    {pct}%
                                                                </span>
                                                            </div>
                                                            <div className="h-1 w-full rounded-full bg-zinc-800 overflow-hidden">
                                                                <div
                                                                    style={{
                                                                        width: `${Math.max(4, pct)}%`,
                                                                    }}
                                                                    className={`h-full rounded-full ${meta.barColor}`}
                                                                />
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </>
                                        ) : (
                                            <>
                                                <div className="font-mono text-[9px] font-bold uppercase tracking-widest text-zinc-300 border-b border-white/10 pb-1">
                                                    Taux Officiels de Tirage
                                                </div>
                                                {rarityOrder.map((rar) => {
                                                    const meta =
                                                        RARITY_METADATA[rar];
                                                    const pct =
                                                        def.weights[rar];
                                                    return (
                                                        <div
                                                            key={rar}
                                                            className="space-y-0.5"
                                                        >
                                                            <div className="flex items-center justify-between text-[10px]">
                                                                <span
                                                                    className={`font-semibold ${meta.colorText}`}
                                                                >
                                                                    {meta.label}
                                                                </span>
                                                                <span className="font-mono font-bold text-white">
                                                                    {pct}%
                                                                </span>
                                                            </div>
                                                            <div className="h-1 w-full rounded-full bg-zinc-800 overflow-hidden">
                                                                <div
                                                                    style={{
                                                                        width: `${Math.max(pct > 0 ? 1.5 : 0, Math.min(100, pct * 1.4))}%`,
                                                                    }}
                                                                    className={`h-full rounded-full ${meta.barColor}`}
                                                                />
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </>
                                        )}
                                    </div>
                                </div>

                                {/* Code-barres collector UPC imprimé en bas du sachet */}
                                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                                    <div className="font-mono text-[8px] leading-tight text-zinc-400">
                                        <div>S.H.I.E.L.D. VERIFIED</div>
                                        <div>LOT: {vis.lotCode}</div>
                                    </div>

                                    <div className="rounded bg-white px-2 py-1 text-zinc-950 shadow">
                                        <div
                                            className="h-4 w-24"
                                            style={{
                                                backgroundImage:
                                                    'repeating-linear-gradient(90deg, #09090b 0px, #09090b 1.5px, transparent 1.5px, transparent 3px, #09090b 3px, #09090b 4px, transparent 4px, transparent 6.5px)',
                                            }}
                                        />
                                        <div className="mt-0.5 text-center font-mono text-[7px] font-bold tracking-widest">
                                            {vis.barcode}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Soudure inférieure verso */}
                        <div
                            style={{ background: vis.crimpGradient }}
                            className="relative h-6 w-full shrink-0 booster-serrated-bottom overflow-hidden border-t border-black/75 z-20"
                        >
                            <div className="absolute inset-0 booster-crimp-ridges opacity-85" />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
});

function formatFreePackCountdown(ms: number): string {
    const totalSec = Math.ceil(ms / 1000);
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (h > 0) {
        return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
    }
    return `${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

interface BoosterPackCardProps {
    packType: PackType;
    isLoggedIn: boolean;
    freeStack?: FreePackStackState;
    /** Horodatage ISO utilisé par le Booster Gratuit pour gérer son propre timer isolé (0 re-render parent) */
    lastFreePackIso?: string | null;
    isCoolingDown?: boolean;
    cooldownText?: string;
    notEnoughCredits: boolean;
    isBusy: boolean;
    isOpeningThis: boolean;
    /** True si le 1er booster de ce type est offert gratuitement au joueur */
    isFirstFree?: boolean;
    /** True en mode aperçu administrateur : force la simulation 0 CR / hors inventaire */
    previewSandbox?: boolean;
    onOpenPack: (packType: PackType, packCount?: number) => void;
    onDemoOpen?: (packType: PackType, packCount?: number) => void;
}

export const BoosterPackCard = React.memo(function BoosterPackCard({
    packType,
    isLoggedIn,
    freeStack: propFreeStack,
    lastFreePackIso,
    isCoolingDown: propIsCoolingDown,
    cooldownText: propCooldownText,
    notEnoughCredits,
    isBusy,
    isOpeningThis,
    isFirstFree = false,
    previewSandbox = false,
    onOpenPack,
    onDemoOpen,
}: BoosterPackCardProps) {
    const [flipped, setFlipped] = useState(false);
    const [localNowMs, setLocalNowMs] = useState<number>(() => Date.now());
    const def = PACK_DEFINITIONS[packType];
    const vis = PACK_VISUALS[packType];
    const isFree = packType === 'free';

    const selfManagedFree = isFree && propFreeStack === undefined;
    const computedFreeStack = selfManagedFree
        ? getFreePackStackState(lastFreePackIso, localNowMs)
        : propFreeStack;
    const freeStack = computedFreeStack;

    const needsSelfTick = Boolean(selfManagedFree && freeStack && !freeStack.isFull);

    React.useEffect(() => {
        if (!needsSelfTick) return;
        const timer = window.setInterval(() => {
            if (document.visibilityState === 'hidden') return;
            setLocalNowMs(Date.now());
        }, 1000);
        return () => window.clearInterval(timer);
    }, [needsSelfTick]);

    const isCoolingDown =
        propIsCoolingDown ?? Boolean(isFree && freeStack && freeStack.available <= 0);
    const cooldownText =
        propCooldownText ??
        (freeStack
            ? formatFreePackCountdown(freeStack.nextChargeRemainingMs)
            : '');

    const effectiveNotEnoughCredits =
        !previewSandbox && !isFirstFree && notEnoughCredits;
    const canTriggerPrimary =
        !isBusy && !isCoolingDown && !effectiveNotEnoughCredits;
    const canOpenFive = Boolean(
        isFree && freeStack && !isBusy && freeStack.available >= 5
    );
    const canOpenTen = Boolean(
        isFree && freeStack && !isBusy && freeStack.available >= 10
    );

    function triggerPrimaryAction() {
        if (previewSandbox && onDemoOpen) {
            onDemoOpen(packType, 1);
            return;
        }
        onOpenPack(packType, 1);
    }

    return (
        <article className="group relative flex flex-col justify-between items-center rounded-2xl border border-white/[0.08] surface-vault px-5 pb-6 pt-7 transition-transform duration-300 hover:-translate-y-1">
            <div className="flex w-full flex-col items-center">
                {/* En-tête du présentoir : Nom & Prix / Stack */}
                <div className="mb-5 flex w-full items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                        {def.cardCount} Cartes • Foil
                    </span>

                    {isFree ? (
                        <div className="flex items-center gap-1.5">
                            <span className="rounded-md border border-sky-400/35 bg-sky-500/15 px-2 py-1 font-comic-display text-xs font-extrabold tracking-wider text-sky-200">
                                GRATUIT
                            </span>
                            {freeStack && (
                                <span
                                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-xs font-bold ${
                                        freeStack.available > 0
                                            ? 'border-sky-400/50 bg-sky-950/80 text-sky-300'
                                            : 'border-zinc-700 bg-zinc-900 text-zinc-400'
                                    }`}
                                >
                                    <Zap className="w-3 h-3 text-sky-400" />
                                    {freeStack.available}/{freeStack.maxStack}
                                </span>
                            )}
                        </div>
                    ) : previewSandbox ? (
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-[#a3e635]/60 bg-[#a3e635]/15 px-2.5 py-1 font-mono text-xs font-bold text-[#a3e635]">
                            <Eye className="w-3.5 h-3.5" />
                            APERÇU • 0 CR
                        </span>
                    ) : isFirstFree ? (
                        <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] font-bold text-zinc-500 line-through">
                                {def.cost.toLocaleString('fr-FR')} CR
                            </span>
                            <span className="rounded-md border border-[#a3e635]/60 bg-[#a3e635]/20 px-2 py-1 font-comic-display text-xs font-black tracking-wider text-[#a3e635]">
                                1er OFFERT !
                            </span>
                        </div>
                    ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 font-mono text-xs font-bold text-amber-200">
                            <Coins className="w-3.5 h-3.5 text-amber-400" />
                            {def.cost.toLocaleString('fr-FR')} CR
                        </span>
                    )}
                </div>

                {/* Scène d'exposition du vrai sachet booster flottant au-dessus de son socle */}
                <div className="relative my-1 flex w-full flex-col items-center">
                    {/* Halo lumineux de socle pré-adouci (zéro GPU blur-xl) */}
                    <div
                        style={{ background: vis.pedestalGlow }}
                        className="pointer-events-none absolute -bottom-4 h-24 w-64 transition-opacity duration-300 opacity-75 group-hover:opacity-100"
                    />

                    <div className="transition-transform duration-300 ease-out group-hover:-translate-y-1.5">
                        <FoilBoosterVisual
                            packType={packType}
                            flipped={flipped}
                            onClickPack={() => {
                                if (canTriggerPrimary) {
                                    triggerPrimaryAction();
                                } else {
                                    setFlipped((f) => !f);
                                }
                            }}
                        />
                    </div>

                    {/* Socle métallique elliptique sous le sachet */}
                    <div
                        aria-hidden="true"
                        style={{
                            background:
                                'radial-gradient(ellipse at center, rgba(0,0,0,0.85) 0%, transparent 72%)',
                        }}
                        className="mt-4 h-4 w-52 rounded-full"
                    />
                </div>

                {/* Titre & Bouton retourner le sachet */}
                <div className="mt-4 w-full text-center space-y-1.5">
                    <h2 className="font-comic-display text-2xl font-black tracking-wide text-white">
                        {def.name}
                    </h2>
                    <p className="text-xs text-zinc-400 line-clamp-2 min-h-[32px]">
                        {def.description}
                    </p>

                    <div className="pt-1 flex items-center justify-center">
                        <button
                            type="button"
                            onClick={() => setFlipped((prev) => !prev)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] hover:bg-white/[0.1] px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-300 hover:text-white transition cursor-pointer"
                        >
                            <RotateCw
                                className={`w-3 h-3 transition-transform duration-300 ${
                                    flipped ? 'rotate-180 text-amber-400' : ''
                                }`}
                            />
                            {flipped
                                ? 'Voir la face avant'
                                : 'Retourner le sachet (Taux)'}
                        </button>
                    </div>
                </div>
            </div>

            {/* Jauge de stack 10 segments (pour S.H.I.E.L.D.) + Actions d'ouverture */}
            <div className="mt-5 w-full space-y-2.5">
                {isFree && freeStack ? (
                    <div className="rounded-xl border border-sky-400/20 bg-black/50 px-3 py-2.5 space-y-2">
                        <div className="flex items-center justify-between font-mono text-[10px]">
                            <span className="font-bold uppercase tracking-wider text-sky-200">
                                Réserve : {freeStack.available}/{freeStack.maxStack}
                            </span>
                            {freeStack.isFull ? (
                                <span className="font-bold uppercase tracking-wider text-emerald-300">
                                    Stock Max (10/10)
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                                    <Clock className="w-3 h-3" />
                                    +1 dans {cooldownText}
                                </span>
                            )}
                        </div>

                        {/* 10 cellules visuelles représentant les 10 boosters cumulables */}
                        <div
                            aria-label={`Réserve de boosters S.H.I.E.L.D. : ${freeStack.available} sur ${freeStack.maxStack}`}
                            className="grid grid-cols-10 gap-1"
                        >
                            {Array.from({ length: freeStack.maxStack }).map((_, idx) => {
                                const isCharged = idx < freeStack.available;
                                const isChargingNow =
                                    !freeStack.isFull && idx === freeStack.available;

                                return (
                                    <div
                                        key={idx}
                                        className="h-2 rounded-sm bg-zinc-800/95 overflow-hidden border border-white/[0.06]"
                                    >
                                        {isCharged ? (
                                            <div className="h-full w-full bg-gradient-to-r from-sky-400 to-cyan-300 shadow-[0_0_8px_rgba(56,189,248,0.8)]" />
                                        ) : isChargingNow ? (
                                            <div
                                                style={{
                                                    width: `${Math.round(
                                                        freeStack.currentChargeProgress * 100
                                                    )}%`,
                                                }}
                                                className="h-full bg-amber-400/90 transition-all duration-700"
                                            />
                                        ) : null}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                ) : (
                    <div className="rounded-xl border border-white/[0.07] bg-black/40 px-3 py-2.5 space-y-2">
                        <div className="flex items-center justify-between font-mono text-[10px]">
                            <span className="font-bold uppercase tracking-wider text-zinc-300">
                                {previewSandbox
                                    ? 'Bac à sable aperçu'
                                    : isFirstFree
                                      ? 'Offre lancement 16 Déc.'
                                      : 'Disponibilité immédiate'}
                            </span>
                            <span className="font-bold uppercase tracking-wider text-zinc-400">
                                {previewSandbox
                                    ? '0 CR • Hors album'
                                    : isFirstFree
                                      ? '1er OFFERT puis 1 500 CR'
                                      : 'Sans délai'}
                            </span>
                        </div>
                        <div className="h-2 w-full rounded-sm bg-zinc-800/90 overflow-hidden border border-white/[0.05]">
                            <div
                                className={`h-full w-full ${
                                    packType === 'incursion'
                                        ? 'bg-gradient-to-r from-[#22c55e] via-[#a3e635] to-[#facc15]'
                                        : packType === 'elite'
                                          ? 'bg-gradient-to-r from-[#22c55e]/80 to-[#a3e635]/90'
                                          : 'bg-gradient-to-r from-[#15803d]/85 to-[#22c55e]/90'
                                }`}
                            />
                        </div>
                    </div>
                )}

                <button
                    id={`open-pack-btn-${packType}`}
                    type="button"
                    disabled={
                        isBusy || isCoolingDown || effectiveNotEnoughCredits
                    }
                    onClick={triggerPrimaryAction}
                    className={`w-full flex items-center justify-center gap-2 rounded-xl py-3.5 px-4 font-comic-display text-base font-black tracking-wider shadow-lg transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${vis.ctaGradient} ${vis.ctaText}`}
                >
                    {isOpeningThis ? (
                        <>
                            <Sparkles className="w-4 h-4 animate-spin" />
                            <span>Préparation du sachet...</span>
                        </>
                    ) : isCoolingDown ? (
                        <>
                            <Clock className="w-4 h-4" />
                            <span className="font-mono text-sm">
                                Recharge : {cooldownText}
                            </span>
                        </>
                    ) : effectiveNotEnoughCredits ? (
                        <span>Crédits S.H.I.E.L.D. insuffisants</span>
                    ) : previewSandbox ? (
                        <>
                            <Eye className="w-4 h-4" />
                            <span>Tester en Aperçu (0 CR — Simulation)</span>
                        </>
                    ) : (
                        <>
                            <Scissors className="w-4 h-4" />
                            <span>
                                {isLoggedIn
                                    ? isFree && freeStack
                                        ? `Déchirer ×1 (${freeStack.available}/${freeStack.maxStack})`
                                        : isFirstFree
                                          ? 'Ouvrir mon 1er Booster OFFERT !'
                                          : 'Déchirer le booster'
                                    : isFirstFree
                                      ? 'Se connecter (1er OFFERT !)'
                                      : 'Se connecter pour ouvrir'}
                            </span>
                        </>
                    )}
                </button>

                {/* Ouverture groupée ×5 (25 cartes) et ×10 (50 cartes) pour les Boosters Gratuits S.H.I.E.L.D. */}
                {isLoggedIn && isFree && freeStack && (
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            id="open-pack-btn-free-x5"
                            type="button"
                            disabled={!canOpenFive}
                            onClick={() => onOpenPack('free', 5)}
                            title={
                                freeStack.available >= 5
                                    ? 'Ouvrir 5 boosters d’un coup (25 cartes)'
                                    : `Il faut au moins 5 boosters en réserve (${freeStack.available}/5)`
                            }
                            className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 font-comic-display text-xs sm:text-sm font-black tracking-wider transition ${
                                canOpenFive
                                    ? 'border-sky-400/60 bg-sky-500/20 hover:bg-sky-500/35 text-sky-100 shadow-[0_0_16px_rgba(14,165,233,0.25)] cursor-pointer'
                                    : 'border-white/[0.07] bg-black/35 text-zinc-500 cursor-not-allowed'
                            }`}
                        >
                            <Zap className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                            <span>
                                {freeStack.available >= 5
                                    ? 'Ouvrir ×5 (25c)'
                                    : `×5 (${freeStack.available}/5)`}
                            </span>
                        </button>

                        <button
                            id="open-pack-btn-free-x10"
                            type="button"
                            disabled={!canOpenTen}
                            onClick={() => onOpenPack('free', 10)}
                            title={
                                freeStack.available >= 10
                                    ? 'Ouvrir les 10 boosters d’un coup (50 cartes !)'
                                    : `Il faut la réserve pleine 10/10 (${freeStack.available}/10)`
                            }
                            className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 font-comic-display text-xs sm:text-sm font-black tracking-wider transition ${
                                canOpenTen
                                    ? 'border-amber-300/75 bg-gradient-to-r from-sky-500/30 via-cyan-400/25 to-amber-400/30 hover:brightness-115 text-amber-200 shadow-[0_0_20px_rgba(56,189,248,0.35)] cursor-pointer'
                                    : 'border-white/[0.07] bg-black/35 text-zinc-500 cursor-not-allowed'
                            }`}
                        >
                            <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                            <span>
                                {freeStack.available >= 10
                                    ? 'Ouvrir ×10 (50c)'
                                    : `×10 (${freeStack.available}/10)`}
                            </span>
                        </button>
                    </div>
                )}

                {/* Mode Aperçu immédiat pour les visiteurs non connectés (masqué si déjà en sandbox) */}
                {!isLoggedIn && !previewSandbox && onDemoOpen && (
                    isFree && freeStack ? (
                        <div className="grid grid-cols-3 gap-1.5">
                            {([1, 5, 10] as const).map((cnt) => {
                                const canSim =
                                    !isBusy && freeStack.available >= cnt;
                                return (
                                    <button
                                        key={cnt}
                                        id={
                                            cnt === 1
                                                ? 'demo-pack-btn-free'
                                                : `demo-pack-btn-free-x${cnt}`
                                        }
                                        type="button"
                                        disabled={!canSim}
                                        onClick={() => onDemoOpen('free', cnt)}
                                        className="flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] hover:bg-white/[0.08] disabled:opacity-40 py-2 text-[11px] font-semibold text-zinc-300 hover:text-white transition cursor-pointer disabled:cursor-not-allowed"
                                    >
                                        <Eye className="w-3 h-3 text-amber-400 shrink-0" />
                                        <span>Simuler ×{cnt}</span>
                                    </button>
                                );
                            })}
                        </div>
                    ) : (
                        <button
                            id={`demo-pack-btn-${packType}`}
                            type="button"
                            disabled={isBusy || (isFree && isCoolingDown)}
                            onClick={() => onDemoOpen(packType, 1)}
                            className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] hover:bg-white/[0.08] disabled:opacity-45 py-2 text-xs font-semibold text-zinc-300 hover:text-white transition cursor-pointer"
                        >
                            <Eye className="w-3.5 h-3.5 text-amber-400" />
                            <span>Simuler l&apos;ouverture (Aperçu gratuit)</span>
                        </button>
                    )
                )}
            </div>
        </article>
    );
});
