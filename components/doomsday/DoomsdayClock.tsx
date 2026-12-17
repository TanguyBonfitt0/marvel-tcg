'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
    DOOMSDAY_UNLOCK_MS,
    DoomsdayEventStatus,
} from '@/lib/doomsday-event';
import { getDoomsdayStatusCached } from '@/lib/client-cache';

export interface DoomsdayCountdownState {
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
    totalRemainingMs: number;
    isArrived: boolean;
    /** Progression dramatique vers Minuit (16 décembre) sur une fenêtre de 30 jours */
    midnightProximityPct: number;
}

/**
 * Cible officielle synchronisée avec le serveur : 16 décembre 2026 à 00:00:00 (heure de Paris, CET).
 */
export function getDoomsdayTargetDate(): Date {
    return new Date(DOOMSDAY_UNLOCK_MS);
}

export function computeDoomsdayCountdown(
    nowMs: number,
    forceArrived = false
): DoomsdayCountdownState {
    const target = DOOMSDAY_UNLOCK_MS;
    const diffMs = forceArrived ? 0 : Math.max(0, target - nowMs);
    const isArrived = forceArrived || diffMs <= 0;

    const totalSeconds = Math.floor(diffMs / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    // Fenêtre dramatique de 30 jours avant le 16 décembre (entre 72% et 100%)
    const window30DaysMs = 30 * 86400 * 1000;
    const rawProgress = 1 - Math.min(1, diffMs / window30DaysMs);
    const midnightProximityPct = isArrived
        ? 100
        : Math.round((72 + rawProgress * 27.6) * 10) / 10;

    return {
        days,
        hours,
        minutes,
        seconds,
        totalRemainingMs: diffMs,
        isArrived,
        midnightProximityPct,
    };
}

function pad2(n: number): string {
    return String(n).padStart(2, '0');
}

const STATIC_TICK_INDICES = Array.from({ length: 60 }, (_, idx) => idx);

const StaticClockTicks = React.memo(function StaticClockTicks() {
    return (
        <>
            {STATIC_TICK_INDICES.map((idx) => {
                const isMajor = idx % 5 === 0;
                return (
                    <line
                        key={idx}
                        x1="80"
                        y1={isMajor ? '15' : '17.5'}
                        x2="80"
                        y2={isMajor ? '24' : '21.5'}
                        stroke={isMajor ? '#cbd5e1' : 'rgba(148,163,184,0.35)'}
                        strokeWidth={isMajor ? '2' : '1'}
                        transform={`rotate(${idx * 6} 80 80)`}
                    />
                );
            })}
        </>
    );
});

/**
 * Cadran mécanique & arcanique Latvérien (SVG encré style Marvel Comics + Armure de Fatalis).
 * Optimisé GPU : zéro `blur-md`, zéro `drop-shadow` SVG, graduations statiques mémoïsées.
 */
const LatverianChronoDial = React.memo(function LatverianChronoDial({
    seconds,
    proximityPct,
    mounted,
    isArrived,
}: {
    seconds: number;
    proximityPct: number;
    mounted: boolean;
    isArrived: boolean;
}) {
    const secAngle = mounted ? (isArrived ? 0 : seconds * 6) : 0;
    const doomHandAngle = isArrived
        ? 360
        : 328 + ((proximityPct - 72) / 28) * 30;

    return (
        <div className="relative flex h-28 w-28 sm:h-40 sm:w-40 shrink-0 items-center justify-center select-none">
            {/* Halo émeraude pré-adouci (zéro GPU blur) */}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-2 rounded-full bg-[radial-gradient(circle,rgba(74,222,128,0.28)_0%,rgba(22,163,74,0.1)_48%,transparent_72%)]"
            />

            <svg
                viewBox="0 0 160 160"
                className="relative z-10 h-full w-full"
                role="img"
                aria-label="Cadran de la Doomsday Clock pointant vers minuit le 16 décembre"
            >
                <defs>
                    <radialGradient id="doomDialBg" cx="50%" cy="45%" r="55%">
                        <stop offset="0%" stopColor="#122b1b" />
                        <stop offset="65%" stopColor="#07130b" />
                        <stop offset="100%" stopColor="#030805" />
                    </radialGradient>
                    <linearGradient
                        id="doomTitaniumRing"
                        x1="0%"
                        y1="0%"
                        x2="100%"
                        y2="100%"
                    >
                        <stop offset="0%" stopColor="#e2e8f0" />
                        <stop offset="35%" stopColor="#64748b" />
                        <stop offset="70%" stopColor="#cbd5e1" />
                        <stop offset="100%" stopColor="#1e293b" />
                    </linearGradient>
                </defs>

                {/* Lunette extérieure en titane brossé encrée Comics */}
                <circle
                    cx="80"
                    cy="80"
                    r="76"
                    fill="url(#doomTitaniumRing)"
                    stroke="#000000"
                    strokeWidth="3.5"
                />
                <circle
                    cx="80"
                    cy="80"
                    r="69"
                    fill="url(#doomDialBg)"
                    stroke="#000000"
                    strokeWidth="2.5"
                />

                {/* Secteur critique "Minutes avant Minuit" entre XI (330°) et XII (360°) */}
                <path
                    d="M 80 80 L 49 26.3 A 62 62 0 0 1 80 18 Z"
                    fill="rgba(74, 222, 128, 0.22)"
                />

                {/* Anneau runique intérieur façon vitrail gothique d'Avengers: Doomsday */}
                <circle
                    cx="80"
                    cy="80"
                    r="48"
                    fill="none"
                    stroke="rgba(134, 239, 172, 0.22)"
                    strokeWidth="1"
                    strokeDasharray="4 3"
                />
                <circle
                    cx="80"
                    cy="80"
                    r="32"
                    fill="none"
                    stroke="rgba(134, 239, 172, 0.14)"
                    strokeWidth="1"
                />

                <StaticClockTicks />

                {/* Repères cardinaux Comics (XII = Minuit Fatidique) */}
                <text
                    x="80"
                    y="36"
                    textAnchor="middle"
                    fill="#a3e635"
                    fontSize="11"
                    fontWeight="900"
                    fontFamily="var(--font-display), sans-serif"
                    letterSpacing="0.08em"
                >
                    XII
                </text>
                <text
                    x="131"
                    y="84"
                    textAnchor="middle"
                    fill="#94a3b8"
                    fontSize="9.5"
                    fontWeight="800"
                    fontFamily="var(--font-display), sans-serif"
                >
                    III
                </text>
                <text
                    x="80"
                    y="134"
                    textAnchor="middle"
                    fill="#94a3b8"
                    fontSize="9.5"
                    fontWeight="800"
                    fontFamily="var(--font-display), sans-serif"
                >
                    VI
                </text>
                <text
                    x="29"
                    y="84"
                    textAnchor="middle"
                    fill="#94a3b8"
                    fontSize="9.5"
                    fontWeight="800"
                    fontFamily="var(--font-display), sans-serif"
                >
                    IX
                </text>

                {/* Emblème Masque de Fatalis stylisé au coeur du cadran */}
                <path
                    d="M80 63 L90 69 L88 86 L80 93 L72 86 L70 69 Z"
                    fill="rgba(203,213,225,0.12)"
                    stroke="rgba(134,239,172,0.35)"
                    strokeWidth="1.2"
                />

                {/* Aiguille lourde Doomsday (Minuit) */}
                <g transform={`rotate(${doomHandAngle} 80 80)`}>
                    <polygon
                        points="77.5,86 80,27 82.5,86"
                        fill="#e2e8f0"
                        stroke="#000000"
                        strokeWidth="1.5"
                    />
                    <line
                        x1="80"
                        y1="34"
                        x2="80"
                        y2="66"
                        stroke="#4ade80"
                        strokeWidth="1.4"
                    />
                </g>

                {/* Trotteuse Émeraude */}
                <g transform={`rotate(${secAngle} 80 80)`}>
                    <line
                        x1="80"
                        y1="94"
                        x2="80"
                        y2="21"
                        stroke="#4ade80"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                    />
                    <circle
                        cx="80"
                        cy="24"
                        r="2.5"
                        fill="#a3e635"
                        stroke="#000000"
                        strokeWidth="1"
                    />
                </g>

                {/* Pivot central riveté en acier de Latvérie */}
                <circle
                    cx="80"
                    cy="80"
                    r="6.5"
                    fill="#1e293b"
                    stroke="#000000"
                    strokeWidth="2"
                />
                <circle cx="80" cy="80" r="2.6" fill="#4ade80" />
            </svg>
        </div>
    );
});

/**
 * Bloc numérique monolithique façon plaque d'armure de Fatalis + case de Comics encrée (CSS pur, 0 Framer Motion).
 */
const DoomCountdownDigitBlock = React.memo(function DoomCountdownDigitBlock({
    value,
    label,
    highlight = false,
}: {
    value: string;
    label: string;
    highlight?: boolean;
}) {
    return (
        <div className="flex flex-col items-center gap-1.5">
            <div
                className={`relative flex h-[62px] sm:h-[88px] w-full min-w-0 sm:min-w-[86px] items-center justify-center overflow-hidden rounded-xl border-[2.5px] border-black px-1 sm:px-2 shadow-[4px_4px_0_#000000] ${
                    highlight
                        ? 'bg-gradient-to-b from-[#143821] via-[#0a2013] to-[#040c07]'
                        : 'bg-gradient-to-b from-[#16271c] via-[#0b150f] to-[#050a07]'
                }`}
            >
                <div className="pointer-events-none absolute inset-0 bg-comic-halftone opacity-45" />
                <span className="pointer-events-none absolute left-1.5 top-1.5 h-1.5 w-1.5 rounded-full border border-black bg-slate-400/70" />
                <span className="pointer-events-none absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full border border-black bg-slate-400/70" />
                <span className="pointer-events-none absolute bottom-1.5 left-1.5 h-1.5 w-1.5 rounded-full border border-black bg-slate-400/70" />
                <span className="pointer-events-none absolute bottom-1.5 right-1.5 h-1.5 w-1.5 rounded-full border border-black bg-slate-400/70" />
                <div className="pointer-events-none absolute inset-x-0 top-1/2 h-[1.5px] -translate-y-1/2 bg-black/85 shadow-[0_1px_0_rgba(134,239,172,0.14)] z-20" />

                <span
                    className={`relative z-10 font-mono text-2xl sm:text-5xl font-black tracking-tight tabular-nums comic-text-outline ${
                        highlight ? 'text-[#4ade80]' : 'text-zinc-100'
                    }`}
                >
                    {value}
                </span>
            </div>

            <span
                className={`-skew-x-6 rounded-[3px] border-[1.5px] border-black px-1.5 sm:px-2 py-0.5 font-comic-display text-[9px] sm:text-xs font-black tracking-[0.12em] sm:tracking-[0.16em] shadow-[2px_2px_0_#000000] ${
                    highlight
                        ? 'bg-[#4ade80] text-black'
                        : 'bg-[#0e2015] text-emerald-200'
                }`}
            >
                {label}
            </span>
        </div>
    );
});

export interface DoomsdayClockProps {
    forceArrived?: boolean;
    serverOffsetMs?: number;
}

/**
 * Composant principal : DOOMSDAY CLOCK (Décompte officiel jusqu'au 16 décembre 00:00 Paris).
 * Stoppe automatiquement le timer (0 % CPU) dès que le 16 décembre est atteint.
 */
export const DoomsdayClock = React.memo(function DoomsdayClock({
    forceArrived = false,
    serverOffsetMs = 0,
}: DoomsdayClockProps = {}) {
    const [nowMs, setNowMs] = useState<number | null>(null);

    useEffect(() => {
        const initNow = Date.now();
        const initTimer = window.setTimeout(() => setNowMs(initNow), 0);

        if (forceArrived || initNow + serverOffsetMs >= DOOMSDAY_UNLOCK_MS) {
            return () => window.clearTimeout(initTimer);
        }

        const timer = window.setInterval(() => {
            if (document.visibilityState === 'hidden') return;
            const current = Date.now();
            setNowMs(current);
            if (current + serverOffsetMs >= DOOMSDAY_UNLOCK_MS) {
                window.clearInterval(timer);
            }
        }, 1000);

        return () => {
            window.clearTimeout(initTimer);
            window.clearInterval(timer);
        };
    }, [forceArrived, serverOffsetMs]);

    const mounted = nowMs !== null;
    const syncedNowMs =
        (nowMs ?? Date.UTC(2026, 11, 14, 12, 0, 0)) + serverOffsetMs;
    const state = computeDoomsdayCountdown(syncedNowMs, forceArrived);

    const daysText = mounted ? pad2(state.days) : '--';
    const hoursText = mounted ? pad2(state.hours) : '--';
    const minsText = mounted ? pad2(state.minutes) : '--';
    const secsText = mounted ? pad2(state.seconds) : '--';

    const showArrived = mounted && state.isArrived;

    return (
        <section
            id="doomsday-clock"
            aria-label="Doomsday Clock — Compte à rebours jusqu'au 16 décembre"
            className="relative overflow-hidden rounded-2xl surface-comic-doom p-3.5 sm:p-6"
        >
            {/* Motif architectural de vitrail gothique vert inspiré de l'affiche Avengers: Doomsday */}
            <svg
                aria-hidden="true"
                viewBox="0 0 800 240"
                preserveAspectRatio="xMidYMid slice"
                className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
            >
                <defs>
                    <radialGradient
                        id="cathedralBacklight"
                        cx="72%"
                        cy="35%"
                        r="55%"
                    >
                        <stop offset="0%" stopColor="#a3e635" stopOpacity="0.55" />
                        <stop
                            offset="45%"
                            stopColor="#22c55e"
                            stopOpacity="0.22"
                        />
                        <stop offset="100%" stopColor="#040906" stopOpacity="0" />
                    </radialGradient>
                </defs>
                <rect width="800" height="240" fill="url(#cathedralBacklight)" />
                {[90, 210, 330, 450, 570, 690].map((x) => (
                    <g
                        key={x}
                        stroke="#4ade80"
                        strokeOpacity="0.35"
                        strokeWidth="1.5"
                        fill="none"
                    >
                        <path
                            d={`M${x - 42},240 L${x - 42},68 Q${x},4 ${x + 42},68 L${x + 42},240`}
                        />
                        <path
                            d={`M${x - 22},240 L${x - 22},78 Q${x},28 ${x + 22},78 L${x + 22},240`}
                        />
                        <line x1={x} y1="18" x2={x} y2="240" />
                        <line x1={x - 42} y1="125" x2={x + 42} y2="125" />
                    </g>
                ))}
            </svg>

            {/* Trame Comics Ben-Day verte */}
            <div className="pointer-events-none absolute inset-0 bg-comic-halftone-doom opacity-40" />

            {/* En-tête Comics de la Doomsday Clock */}
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b-2 border-black/80 pb-3 sm:pb-3.5">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="-skew-x-6 border-2 border-black bg-[#a3e635] px-2.5 py-0.5 font-comic-display text-xs sm:text-sm font-black tracking-wider text-black shadow-[2.5px_2.5px_0_#000000]">
                        {showArrived
                            ? '★ INCURSION DÉCLENCHÉE ★'
                            : '★ DOOMSDAY CLOCK ★'}
                    </span>
                    <span className="doomsday-brick rounded-[3px] px-2.5 py-1 text-[10px] sm:text-xs">
                        DOOMSDAY
                    </span>
                </div>

                <div className="flex items-center gap-2 font-mono text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.14em] sm:tracking-[0.18em] text-emerald-300">
                    <span className="inline-block h-2 w-2 rounded-full border border-black bg-[#a3e635] shadow-[0_0_8px_#a3e635]" />
                    <span>
                        {showArrived
                            ? 'FAILLE ACTIVE • 16 DÉCEMBRE'
                            : 'ÉCHÉANCE : 16 DÉCEMBRE'}
                    </span>
                </div>
            </div>

            {/* Corps : Cadran Latvérien à gauche + 4 Monolithes de Décompte à droite */}
            <div className="relative z-10 mt-4 flex flex-col md:flex-row items-center justify-between gap-4 sm:gap-5 lg:gap-7">
                <div className="flex flex-col sm:flex-row items-center text-center sm:text-left gap-3 sm:gap-5">
                    <LatverianChronoDial
                        seconds={state.seconds}
                        proximityPct={state.midnightProximityPct}
                        mounted={mounted}
                        isArrived={showArrived}
                    />

                    <div className="max-w-[260px] sm:max-w-[230px] space-y-1.5">
                        <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#a3e635]">
                            {showArrived
                                ? 'ALERTE MULTIVERS • MINUIT'
                                : 'PROTOCOLE LATVÉRIE'}
                        </div>
                        <h2 className="font-comic-display italic text-2xl sm:text-3xl font-black leading-[0.94] text-white comic-text-outline">
                            {showArrived
                                ? 'L’INCURSION DOOMSDAY A COMMENCÉ !'
                                : 'AVANT L’ARRIVÉE DE DOOMSDAY'}
                        </h2>
                        <p className="text-xs text-zinc-300 leading-snug">
                            {showArrived
                                ? 'La Faille Multiverselle est ouverte ! Le Booster Spécial Incursion Doomsday est désormais déverrouillé ci-dessous.'
                                : 'Chaque seconde rapproche le Multivers Marvel de la collision finale du 16 décembre.'}
                        </p>
                    </div>
                </div>

                {/* Grille des 4 blocs : JOURS : HEURES : MINUTES : SECONDES */}
                <div
                    role="timer"
                    aria-live="off"
                    className="grid w-full md:w-auto grid-cols-4 gap-1.5 sm:gap-3 items-start"
                >
                    <DoomCountdownDigitBlock value={daysText} label="JOURS" />
                    <DoomCountdownDigitBlock value={hoursText} label="HEURES" />
                    <DoomCountdownDigitBlock value={minsText} label="MINUTES" />
                    <DoomCountdownDigitBlock
                        value={secsText}
                        label="SECONDES"
                        highlight
                    />
                </div>
            </div>

            {/* Pied de case Comics : Encadré narratif jaune/chartreuse + Jauge Minuit (ou CTA Incursion) */}
            <div className="relative z-10 mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t-2 border-black/80 pt-3.5">
                <div className="-skew-x-3 self-start rounded-[3px] border-2 border-black bg-[#ecfccb] px-2.5 sm:px-3 py-1 text-[10px] sm:text-xs font-extrabold uppercase tracking-wide text-zinc-950 shadow-[3px_3px_0_#000000]">
                    {showArrived
                        ? '« LA FAILLE EST OUVERTE — OUVRE LE BOOSTER INCURSION ! »'
                        : '« LE 16 DÉCEMBRE, TOUS LES MONDES PLIERONT DEVANT DOOM. »'}
                </div>

                {showArrived ? (
                    <a
                        href="#incursion-event-section"
                        className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-black bg-gradient-to-r from-[#a3e635] via-[#4ade80] to-[#22c55e] px-4 py-1.5 font-comic-display text-xs sm:text-sm font-black uppercase tracking-wider text-zinc-950 shadow-[3px_3px_0_#000000] transition hover:brightness-110"
                    >
                        <span>Voir le Booster Incursion ↓</span>
                    </a>
                ) : (
                    <div className="flex items-center gap-2.5 w-full sm:w-64 sm:min-w-[210px]">
                        <span className="shrink-0 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                            INCURSION{' '}
                            {mounted ? `${state.midnightProximityPct}%` : '---'}
                        </span>
                        <div className="h-2.5 flex-1 overflow-hidden rounded-sm border-[1.5px] border-black bg-black/85">
                            <div
                                style={{
                                    width: `${mounted ? state.midnightProximityPct : 85}%`,
                                }}
                                className="h-full bg-gradient-to-r from-[#15803d] via-[#22c55e] to-[#a3e635] transition-all duration-700"
                            />
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
});

/**
 * Bandeau supérieur persistant de la Doomsday Clock intégré à la navigation sur toutes les pages.
 * Zéro timer actif après le 16 décembre (0 % CPU sur toutes les pages).
 */
export const DoomsdayNavbarStrip = React.memo(function DoomsdayNavbarStrip() {
    const [nowMs, setNowMs] = useState<number | null>(null);
    const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);
    const [isPreview, setIsPreview] = useState<boolean>(false);

    useEffect(() => {
        let cancelled = false;
        let intervalId: number | null = null;
        const initNow = Date.now();
        const initTimer = window.setTimeout(() => {
            if (!cancelled) setNowMs(initNow);
        }, 0);

        const startTickerIfNeeded = (offsetMs: number, preview: boolean) => {
            if (preview || Date.now() + offsetMs >= DOOMSDAY_UNLOCK_MS) {
                if (intervalId !== null) {
                    window.clearInterval(intervalId);
                    intervalId = null;
                }
                return;
            }
            if (intervalId === null) {
                intervalId = window.setInterval(() => {
                    if (document.visibilityState === 'hidden') return;
                    const cur = Date.now();
                    setNowMs(cur);
                    if (cur + offsetMs >= DOOMSDAY_UNLOCK_MS && intervalId !== null) {
                        window.clearInterval(intervalId);
                        intervalId = null;
                    }
                }, 1000);
            }
        };

        startTickerIfNeeded(0, false);

        getDoomsdayStatusCached()
            .then((data: DoomsdayEventStatus | null) => {
                if (cancelled || !data) return;
                const offset = data.serverNowMs - Date.now();
                const preview = Boolean(data.isPreview);
                setServerOffsetMs(offset);
                setIsPreview(preview);
                startTickerIfNeeded(offset, preview);
            })
            .catch(() => undefined);

        return () => {
            cancelled = true;
            window.clearTimeout(initTimer);
            if (intervalId !== null) window.clearInterval(intervalId);
        };
    }, []);

    const mounted = nowMs !== null;
    const syncedNowMs =
        (nowMs ?? Date.UTC(2026, 11, 14, 12, 0, 0)) + serverOffsetMs;
    const st = computeDoomsdayCountdown(syncedNowMs, isPreview);

    return (
        <div className="border-b border-emerald-400/20 bg-[#020604] px-3 sm:px-4 py-1 sm:py-1.5">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2 min-w-0">
                    <span className="hidden sm:inline-block -skew-x-6 border border-black bg-[#a3e635] px-1.5 py-[1px] font-comic-display text-[10px] font-black tracking-wider text-black shadow-[1.5px_1.5px_0_#000]">
                        {mounted && st.isArrived
                            ? 'INCURSION ACTIVE'
                            : 'ÉVÉNEMENT COMICS'}
                    </span>
                    <span className="truncate font-comic-display text-[11px] sm:text-sm font-black tracking-[0.1em] sm:tracking-[0.14em] text-emerald-300">
                        AVENGERS : DOOMSDAY
                    </span>
                    <span className="hidden sm:inline font-mono text-[10px] text-zinc-400">
                        • LE 16 DÉCEMBRE AU CINÉMA
                    </span>
                </div>

                <Link
                    href={
                        mounted && st.isArrived
                            ? '/#incursion-event-section'
                            : '/#doomsday-clock'
                    }
                    id="navbar-doomsday-clock-link"
                    className="group shrink-0 inline-flex items-center gap-1.5 sm:gap-2 rounded-md border border-emerald-500/35 bg-[#08180e] hover:bg-[#0d2616] px-2 sm:px-2.5 py-0.5 font-mono text-[10px] sm:text-[11px] font-bold text-zinc-100 transition"
                >
                    <span className="hidden sm:inline text-[10px] uppercase tracking-wider text-emerald-400">
                        Doomsday Clock
                    </span>
                    <span className="hidden sm:inline text-emerald-500/50">|</span>
                    {mounted && st.isArrived ? (
                        <span className="font-extrabold text-[#a3e635]">
                            ★ INCURSION • 16 DÉC.
                        </span>
                    ) : (
                        <span className="tabular-nums font-extrabold tracking-wider text-[#a3e635]">
                            {mounted
                                ? `${pad2(st.days)}J ${pad2(st.hours)}H ${pad2(st.minutes)}M ${pad2(st.seconds)}S`
                                : '--J --H --M --S'}
                        </span>
                    )}
                </Link>
            </div>
        </div>
    );
});
