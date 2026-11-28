'use client';

import React from 'react';
import Image from 'next/image';
import { AnimatePresence, motion } from 'framer-motion';
import { resolveMarvelCardImage } from '@/lib/marvel-catalog';
import { CAMP_METADATA, computeBaseCardOvr } from '@/services/battle-engine';
import { CARD_RARITY_THEME } from '@/components/cards/MarvelCard';
import {
    BattleActionType,
    BattleFighterState,
    BattleMatchState,
    MarvelCard,
} from '@/types/tcg';
import {
    ArrowRightLeft,
    Crown,
    Eye,
    Flame,
    Heart,
    ScrollText,
    Shield,
    Skull,
    Sparkles,
    Swords,
    Zap,
} from 'lucide-react';

export interface ActiveBattleAnimationCue {
    actorSide: 'left' | 'right';
    actionType: BattleActionType;
    phase: 'windup' | 'impact';
    fighterName: string;
    damageDealt?: number;
    healedHp?: number;
    isCrit?: boolean;
    armorPierced?: boolean;
    mitigated?: boolean;
    koTargetName?: string;
}

interface BattleworldArenaStageProps {
    turn: number;
    maxTurns: number;
    leftSide: BattleMatchState['playerA'];
    rightSide: BattleMatchState['playerB'];
    activeCue: ActiveBattleAnimationCue | null;
    onInspectCard: (card: MarvelCard) => void;
    onQuickRelay?: (targetFighterIndex: number) => void;
    onQuitBattle: () => void;
    onToggleLogs: () => void;
    logsOpen: boolean;
    logsCount: number;
}

export function BattleworldArenaStage({
    turn,
    maxTurns,
    leftSide,
    rightSide,
    activeCue,
    onInspectCard,
    onQuickRelay,
    onQuitBattle,
    onToggleLogs,
    logsOpen,
    logsCount,
}: BattleworldArenaStageProps) {
    const leftActive = leftSide.fighters[leftSide.activeIndex];
    const rightActive = rightSide.fighters[rightSide.activeIndex];

    const leftBench = leftSide.fighters
        .map((fighter, idx) => ({ fighter, idx }))
        .filter((x) => x.idx !== leftSide.activeIndex);

    const rightBench = rightSide.fighters
        .map((fighter, idx) => ({ fighter, idx }))
        .filter((x) => x.idx !== rightSide.activeIndex);

    const isImpact = activeCue?.phase === 'impact';
    const isPowerAttack = activeCue?.actionType === 'power';
    const isHeavyShake =
        isImpact &&
        (activeCue?.actionType === 'physical' ||
            activeCue?.actionType === 'power');

    const leftHasInitiative =
        (leftActive?.effectiveStats.speed ?? 0) >=
        (rightActive?.effectiveStats.speed ?? 0);

    return (
        <motion.section
            animate={
                isHeavyShake
                    ? {
                          x: activeCue?.isCrit || isPowerAttack
                              ? [0, -14, 14, -10, 10, -4, 0]
                              : [0, -8, 8, -5, 5, 0],
                          y: activeCue?.isCrit || isPowerAttack
                              ? [0, 7, -7, 4, -2, 0]
                              : [0, 4, -4, 0],
                      }
                    : { x: 0, y: 0 }
            }
            transition={{ duration: 0.36 }}
            className="relative w-full overflow-hidden rounded-2xl border-2 border-white/15 bg-[#06070d] shadow-[0_28px_80px_rgba(0,0,0,0.92)] select-none"
        >
            {/* =================================================================
                1. DÉCOR BATTLEWORLD SECRET WARS (16:9) + AMBIANCE COSMIQUE
               ================================================================= */}
            <div className="relative min-h-[500px] sm:min-h-[545px] lg:min-h-[575px] w-full flex flex-col justify-between">
                <Image
                    src="/arena/battleworld.jpg"
                    alt="Arène Battleworld Marvel"
                    fill
                    priority
                    sizes="1280px"
                    unoptimized
                    className="object-cover object-center scale-[1.02]"
                />

                {/* Vignette dramatique + assombrissement lors d'une Attaque Pouvoir cosmique */}
                <div
                    className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${
                        isPowerAttack
                            ? 'bg-purple-950/55 opacity-100'
                            : 'bg-gradient-to-b from-black/70 via-black/15 to-black/80 opacity-100'
                    }`}
                />

                {/* Lueur énergétique de la faille centrale Battleworld */}
                <div
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-44 opacity-60"
                    style={{
                        background:
                            'radial-gradient(ellipse at 50% 100%, rgba(168,85,247,0.42), rgba(251,191,36,0.16) 35%, transparent 70%)',
                    }}
                />

                {/* =============================================================
                    2. HUD DE COMBAT ARCADE SUPÉRIEUR (STYLE FIGHTING GAME)
                   ============================================================= */}
                <div className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-black/65 px-4 py-2.5 backdrop-blur-md">
                    {/* Infos Équipe Gauche (Joueur) */}
                    <div className="flex items-center gap-3">
                        <div className="flex flex-col">
                            <div className="flex items-center gap-2">
                                <span className="font-comic-display text-sm sm:text-base font-black uppercase tracking-wider text-sky-300">
                                    {leftSide.username}
                                </span>
                                <span className="hidden sm:inline rounded border border-sky-400/40 bg-sky-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-sky-200">
                                    {CAMP_METADATA[leftSide.camp].label}
                                </span>
                            </div>
                            {leftSide.activeSynergies.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-0.5">
                                    {leftSide.activeSynergies.map((syn) => (
                                        <span
                                            key={syn.id}
                                            className="inline-flex items-center gap-0.5 text-[9px] font-mono font-bold text-purple-200"
                                        >
                                            <Sparkles className="h-2.5 w-2.5 text-amber-300" />
                                            {syn.name} ({syn.matchedCount})
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Cellules d'Énergie Gauche */}
                        <div className="flex items-center gap-1 rounded-lg border border-amber-400/35 bg-black/70 px-2.5 py-1">
                            <Zap className="h-3.5 w-3.5 text-amber-400" />
                            {Array.from({ length: leftSide.maxEnergy }).map(
                                (_, i) => (
                                    <span
                                        key={i}
                                        className={`h-2.5 w-3 rounded-xs transition-all ${
                                            i < leftSide.energy
                                                ? 'bg-amber-400 shadow-[0_0_8px_#fbbf24]'
                                                : 'bg-white/15'
                                        }`}
                                    />
                                )
                            )}
                            <span className="ml-1 font-mono text-[11px] font-black text-amber-200">
                                {leftSide.energy}
                            </span>
                        </div>
                    </div>

                    {/* Médaillon Central : TOUR & INITIATIVE */}
                    <div className="flex items-center gap-2.5">
                        <div className="flex flex-col items-center rounded-xl border border-[#ec1d24]/60 bg-gradient-to-b from-[#ec1d24]/30 to-black/80 px-3.5 py-1 shadow-[0_0_20px_rgba(236,29,36,0.35)]">
                            <span className="font-comic-display text-xs sm:text-sm font-black uppercase tracking-widest text-white">
                                BATTLEWORLD • TOUR {turn}/{maxTurns}
                            </span>
                            {leftActive && rightActive && (
                                <span className="font-mono text-[9px] font-bold text-amber-200">
                                    {leftHasInitiative
                                        ? `⚡ Initiative : ${leftActive.card.name} (VIT ${leftActive.effectiveStats.speed} vs ${rightActive.effectiveStats.speed})`
                                        : `⚠️ Initiative : ${rightActive.card.name} (VIT ${rightActive.effectiveStats.speed} vs ${leftActive.effectiveStats.speed})`}
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Infos Équipe Droite (Adversaire) + Boutons Log/Quitter */}
                    <div className="flex items-center gap-2.5">
                        <div className="flex items-center gap-1 rounded-lg border border-red-400/35 bg-black/70 px-2.5 py-1">
                            <span className="mr-1 font-mono text-[11px] font-black text-amber-200">
                                {rightSide.energy}
                            </span>
                            {Array.from({ length: rightSide.maxEnergy }).map(
                                (_, i) => (
                                    <span
                                        key={i}
                                        className={`h-2.5 w-3 rounded-xs transition-all ${
                                            i < rightSide.energy
                                                ? 'bg-red-400 shadow-[0_0_8px_#f87171]'
                                                : 'bg-white/15'
                                        }`}
                                    />
                                )
                            )}
                            <Zap className="h-3.5 w-3.5 text-red-400" />
                        </div>

                        <div className="hidden md:flex flex-col text-right">
                            <span className="font-comic-display text-sm sm:text-base font-black uppercase tracking-wider text-red-300">
                                {rightSide.username}
                            </span>
                            {rightSide.activeSynergies.length > 0 && (
                                <span className="font-mono text-[9px] font-bold text-purple-200">
                                    {rightSide.activeSynergies
                                        .map((s) => `${s.name} (${s.matchedCount})`)
                                        .join(' • ')}
                                </span>
                            )}
                        </div>

                        <button
                            type="button"
                            onClick={onToggleLogs}
                            title="Journal de combat"
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-mono text-[10px] font-bold transition cursor-pointer ${
                                logsOpen
                                    ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                                    : 'border-white/15 bg-white/[0.06] text-zinc-200 hover:bg-white/15'
                            }`}
                        >
                            <ScrollText className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">
                                Logs ({logsCount})
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={onQuitBattle}
                            className="rounded-lg border border-white/15 bg-white/[0.06] hover:bg-red-500/25 hover:border-red-400/50 px-2.5 py-1.5 text-[11px] font-bold text-zinc-200 cursor-pointer"
                        >
                            Quitter
                        </button>
                    </div>
                </div>

                {/* =============================================================
                    3. BANNIÈRE D'ACTION CINÉMATIQUE (ANNONCE D'ATTAQUE / RELAIS)
                   ============================================================= */}
                <div className="pointer-events-none relative z-30 flex h-12 items-center justify-center px-4">
                    <AnimatePresence mode="wait">
                        {activeCue && (
                            <motion.div
                                key={`${activeCue.actorSide}-${activeCue.fighterName}-${activeCue.actionType}-${activeCue.phase}`}
                                initial={{ opacity: 0, y: -14, scale: 0.9 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -10, scale: 0.95 }}
                                transition={{ duration: 0.18 }}
                                className={`inline-flex items-center gap-2 rounded-full border-2 px-5 py-1.5 font-comic-display text-sm sm:text-base font-black uppercase tracking-wider shadow-[0_10px_30px_rgba(0,0,0,0.85)] ${
                                    activeCue.actionType === 'power'
                                        ? 'border-purple-300 bg-gradient-to-r from-purple-900/95 via-fuchsia-800/95 to-amber-600/90 text-white'
                                        : activeCue.actionType === 'defend'
                                        ? 'border-sky-300 bg-sky-950/95 text-sky-100'
                                        : activeCue.actionType === 'relay'
                                        ? 'border-emerald-300 bg-emerald-950/95 text-emerald-100'
                                        : 'border-amber-300 bg-gradient-to-r from-[#ec1d24]/95 to-amber-600/95 text-white'
                                }`}
                            >
                                {activeCue.actionType === 'power' && (
                                    <Flame className="h-4 w-4 text-amber-200" />
                                )}
                                {activeCue.actionType === 'physical' && (
                                    <Swords className="h-4 w-4 text-amber-200" />
                                )}
                                {activeCue.actionType === 'defend' && (
                                    <Shield className="h-4 w-4 text-sky-300" />
                                )}
                                {activeCue.actionType === 'relay' && (
                                    <ArrowRightLeft className="h-4 w-4 text-emerald-300" />
                                )}
                                <span>
                                    {activeCue.fighterName} —{' '}
                                    {activeCue.actionType === 'power'
                                        ? 'ATTAQUE POUVOIR (PERCE-ARMURE) !'
                                        : activeCue.actionType === 'physical'
                                        ? 'ASSAUT PHYSIQUE !'
                                        : activeCue.actionType === 'defend'
                                        ? 'GARDE BOUCLIER -50% !'
                                        : 'RELAIS TACTIQUE !'}
                                </span>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>

                {/* =============================================================
                    4. SCÈNE PRINCIPALE : LES 2 ÉQUIPES 3v3 FACE À FACE SUR BATTLEWORLD
                   ============================================================= */}
                <div className="relative z-20 flex-1 grid grid-cols-2 items-end px-3 sm:px-8 pb-7 pt-2 gap-2 sm:gap-8">
                    {/* RAYON ÉNERGÉTIQUE PERCE-ARMURE TRAVERSANT LA FAILLE */}
                    <AnimatePresence>
                        {activeCue && activeCue.actionType === 'power' && (
                            <motion.div
                                key="cosmic-power-beam"
                                initial={{ opacity: 0, scaleX: 0 }}
                                animate={{ opacity: 1, scaleX: 1 }}
                                exit={{ opacity: 0 }}
                                transition={{ duration: 0.22 }}
                                style={{
                                    transformOrigin:
                                        activeCue.actorSide === 'left'
                                            ? 'left center'
                                            : 'right center',
                                }}
                                className="pointer-events-none absolute left-[24%] right-[24%] top-[48%] z-30 -translate-y-1/2"
                            >
                                <div className="relative h-10 w-full">
                                    {/* Halo externe plasma violet/or */}
                                    <div className="absolute inset-0 rounded-full bg-gradient-to-r from-purple-500 via-fuchsia-400 to-amber-300 blur-md opacity-95" />
                                    {/* Coeur laser blanc incandescent */}
                                    <div className="absolute inset-x-0 top-1/2 h-3.5 -translate-y-1/2 rounded-full bg-white shadow-[0_0_30px_#e879f9,0_0_55px_#fbbf24]" />
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* =========================================================
                        ÉQUIPE GAUCHE (JOUEUR : 2 AILIERS EN RETRAIT + 1 POINTE AVANT)
                       ========================================================= */}
                    <div className="relative flex items-end justify-between sm:justify-around gap-2 sm:gap-4">
                        {/* Colonne arrière : Les 2 Ailiers en réserve sur la falaise bleue */}
                        <div className="flex flex-col gap-4 sm:gap-5 pb-3 sm:pb-6">
                            {leftBench.map(({ fighter, idx }) => (
                                <WingmanAvatar
                                    key={fighter.card.id}
                                    fighter={fighter}
                                    side="left"
                                    onInspect={() =>
                                        onInspectCard(fighter.card)
                                    }
                                    onRelay={
                                        !fighter.isKO && onQuickRelay
                                            ? () => onQuickRelay(idx)
                                            : undefined
                                    }
                                />
                            ))}
                        </div>

                        {/* Combattant Actif de Pointe (Gauche -> regarde vers la droite) */}
                        {leftActive && (
                            <VanguardAvatar
                                fighter={leftActive}
                                side="left"
                                activeCue={activeCue}
                                onInspect={() => onInspectCard(leftActive.card)}
                            />
                        )}
                    </div>

                    {/* =========================================================
                        ÉQUIPE DROITE (ADVERSAIRE : 1 POINTE AVANT + 2 AILIERS EN RETRAIT)
                       ========================================================= */}
                    <div className="relative flex items-end justify-between sm:justify-around gap-2 sm:gap-4">
                        {/* Combattant Actif de Pointe Adverse (Droite -> regarde vers la gauche) */}
                        {rightActive && (
                            <VanguardAvatar
                                fighter={rightActive}
                                side="right"
                                activeCue={activeCue}
                                onInspect={() =>
                                    onInspectCard(rightActive.card)
                                }
                            />
                        )}

                        {/* Colonne arrière droite : Les 2 Ailiers adverses sur la falaise rouge */}
                        <div className="flex flex-col gap-4 sm:gap-5 pb-3 sm:pb-6">
                            {rightBench.map(({ fighter }) => (
                                <WingmanAvatar
                                    key={fighter.card.id}
                                    fighter={fighter}
                                    side="right"
                                    onInspect={() =>
                                        onInspectCard(fighter.card)
                                    }
                                />
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </motion.section>
    );
}

// ============================================================================
// Avatar de Pointe (Combattant Actif au bord de la faille Battleworld)
// ============================================================================

function VanguardAvatar({
    fighter,
    side,
    activeCue,
    onInspect,
}: {
    fighter: BattleFighterState;
    side: 'left' | 'right';
    activeCue: ActiveBattleAnimationCue | null;
    onInspect: () => void;
}) {
    const img = resolveMarvelCardImage(fighter.card.id, fighter.card.image_url);
    const theme = CARD_RARITY_THEME[fighter.card.rarity];
    const hpPct = Math.max(
        0,
        Math.min(100, Math.round((fighter.currentHp / fighter.maxHp) * 100))
    );

    const isActor = activeCue?.actorSide === side;
    const isTarget =
        activeCue !== null &&
        activeCue.actorSide !== side &&
        (activeCue.actionType === 'physical' ||
            activeCue.actionType === 'power');

    const isDashingPhysical = isActor && activeCue?.actionType === 'physical';
    const isChargingPower = isActor && activeCue?.actionType === 'power';
    const isRelayingIn = isActor && activeCue?.actionType === 'relay';
    const isBeingHit = isTarget && activeCue?.phase === 'impact';
    const hasShield =
        fighter.damageReductionRatio > 0 ||
        (isActor && activeCue?.actionType === 'defend');

    // Mouvement chorégraphié selon l'action en cours
    const dashDistance = side === 'left' ? 165 : -165;
    const recoilDistance = side === 'left' ? -28 : 28;

    let animX = 0;
    let animY = 0;
    let animScale = 1;
    let animRotate = 0;

    if (isDashingPhysical) {
        animX = dashDistance;
        animY = -14;
        animScale = 1.12;
        animRotate = side === 'left' ? 6 : -6;
    } else if (isChargingPower) {
        animY = -18;
        animScale = 1.1;
    } else if (isBeingHit) {
        animX = recoilDistance;
        animRotate = side === 'left' ? -7 : 7;
    }

    const stats = fighter.effectiveStats;

    return (
        <div className="relative flex flex-col items-center">
            {/* POPUP DE DÉGÂTS / CRITIQUE / SOIN / K.O. FLOTTANT */}
            <AnimatePresence>
                {isBeingHit && activeCue?.damageDealt !== undefined && (
                    <motion.div
                        key={`dmg-${side}-${activeCue.damageDealt}`}
                        initial={{ opacity: 0, y: 12, scale: 0.5 }}
                        animate={{ opacity: 1, y: -34, scale: 1.15 }}
                        exit={{ opacity: 0, y: -56, scale: 0.9 }}
                        transition={{ duration: 0.42 }}
                        className="pointer-events-none absolute -top-10 z-40 flex flex-col items-center whitespace-nowrap"
                    >
                        {activeCue.koTargetName ? (
                            <span className="rounded-lg bg-[#ec1d24] border-2 border-yellow-300 px-3 py-0.5 font-comic-display text-xl sm:text-2xl font-black italic uppercase text-white shadow-[0_6px_25px_rgba(236,29,36,0.9)]">
                                💥 K.O. ! -{activeCue.damageDealt}
                            </span>
                        ) : activeCue.isCrit ? (
                            <span className="rounded-lg bg-amber-400 border-2 border-white px-3 py-0.5 font-comic-display text-lg sm:text-2xl font-black italic uppercase text-slate-950 shadow-[0_6px_25px_rgba(251,191,36,0.9)]">
                                CRITIQUE ! -{activeCue.damageDealt}
                            </span>
                        ) : activeCue.armorPierced ? (
                            <span className="rounded-lg bg-purple-600 border-2 border-amber-200 px-3 py-0.5 font-comic-display text-lg sm:text-xl font-black italic uppercase text-white shadow-[0_6px_25px_rgba(168,85,247,0.9)]">
                                ⚡ -{activeCue.damageDealt} PV
                            </span>
                        ) : (
                            <span className="rounded-lg bg-black/90 border-2 border-red-400 px-3 py-0.5 font-comic-display text-lg sm:text-xl font-black italic text-red-300 shadow-xl">
                                -{activeCue.damageDealt} PV
                            </span>
                        )}
                        {activeCue.mitigated && (
                            <span className="mt-0.5 rounded bg-sky-500 px-1.5 py-0.5 font-mono text-[9px] font-black uppercase text-slate-950">
                                BOUCLIER -50%
                            </span>
                        )}
                    </motion.div>
                )}

                {isActor &&
                    activeCue?.actionType === 'defend' &&
                    (activeCue.healedHp ?? 0) > 0 && (
                        <motion.div
                            key={`heal-${side}`}
                            initial={{ opacity: 0, y: 8, scale: 0.7 }}
                            animate={{ opacity: 1, y: -26, scale: 1 }}
                            exit={{ opacity: 0, y: -44 }}
                            className="pointer-events-none absolute -top-8 z-40 rounded-lg border border-emerald-300 bg-emerald-950/90 px-2.5 py-0.5 font-comic-display text-sm font-black text-emerald-300 shadow-lg"
                        >
                            +{activeCue.healedHp} PV
                        </motion.div>
                    )}
            </AnimatePresence>

            {/* BARRE DE PV & NOM FLOTTANTE AU-DESSUS DU PERSONNAGE */}
            <div className="relative z-30 mb-3.5 w-[148px] sm:w-[184px] rounded-xl border border-white/20 bg-black/85 px-2.5 py-1.5 backdrop-blur-md shadow-[0_8px_20px_rgba(0,0,0,0.85)]">
                <div className="flex items-center justify-between gap-1">
                    <span className="truncate font-comic-display text-xs sm:text-sm font-black uppercase text-white">
                        {fighter.card.name}
                    </span>
                    <span className="inline-flex items-center gap-0.5 font-mono text-[10px] font-black text-amber-300 shrink-0">
                        <Crown className="h-3 w-3" />
                        {computeBaseCardOvr(fighter.card)}
                    </span>
                </div>

                <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full border border-white/15 bg-zinc-900">
                    <div
                        className={`h-full transition-all duration-300 ${
                            hpPct > 55
                                ? 'bg-gradient-to-r from-emerald-500 to-teal-300'
                                : hpPct > 25
                                ? 'bg-gradient-to-r from-amber-500 to-yellow-300'
                                : 'bg-gradient-to-r from-red-600 to-rose-400'
                        }`}
                        style={{ width: `${hpPct}%` }}
                    />
                </div>

                <div className="mt-1 flex items-center justify-between whitespace-nowrap font-mono text-[9px] text-zinc-300">
                    <span className="inline-flex items-center gap-0.5 font-bold text-emerald-300">
                        <Heart className="h-2.5 w-2.5" />
                        {fighter.currentHp}/{fighter.maxHp}
                    </span>
                    <span className="text-sky-200 font-bold">
                        VIT {stats.speed} • END {stats.durability}
                    </span>
                </div>
            </div>

            {/* CORPS DU PERSONNAGE ANIMÉ SUR LE SOL BATTLEWORLD */}
            <motion.div
                key={fighter.card.id}
                initial={
                    isRelayingIn
                        ? { opacity: 0, y: -45, scale: 0.85 }
                        : { opacity: 1, y: 0, scale: 1 }
                }
                animate={{
                    opacity: fighter.isKO ? 0.35 : 1,
                    x: animX,
                    y: animY,
                    scale: animScale,
                    rotate: animRotate,
                }}
                transition={{
                    type: 'spring',
                    stiffness: 340,
                    damping: 22,
                }}
                className="relative z-20"
            >
                {/* Respiration / Lévitation héroïque continue au repos */}
                <motion.div
                    animate={
                        fighter.isKO
                            ? { y: 8 }
                            : { y: [0, -6, 0] }
                    }
                    transition={{
                        duration: 2.6,
                        repeat: Infinity,
                        ease: 'easeInOut',
                    }}
                    className="group relative"
                >
                    {/* Aura de charge cosmique lors d'une Attaque Pouvoir */}
                    {isChargingPower && (
                        <div className="pointer-events-none absolute -inset-4 rounded-3xl bg-gradient-to-t from-purple-600/70 via-fuchsia-500/50 to-amber-300/60 blur-xl animate-pulse" />
                    )}

                    {/* Dôme Bouclier Hexagonal S.H.I.E.L.D. (-50% dégâts) */}
                    {hasShield && !fighter.isKO && (
                        <motion.div
                            initial={{ opacity: 0, scale: 0.85 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="pointer-events-none absolute -inset-2.5 z-30 rounded-2xl border-2 border-sky-300/85 bg-sky-400/15 shadow-[0_0_28px_rgba(56,189,248,0.65),inset_0_0_20px_rgba(56,189,248,0.35)]"
                        >
                            <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-sky-400 px-2 py-0.5 font-mono text-[8px] font-black uppercase text-slate-950 shadow">
                                {fighter.stanceLabel || 'GARDE -50%'}
                            </span>
                        </motion.div>
                    )}

                    {/* EFFET D'IMPACT EXPLOSIF SUR LA CIBLE FRAPPÉE */}
                    <AnimatePresence>
                        {isBeingHit && (
                            <motion.div
                                key="hit-burst"
                                initial={{ opacity: 1, scale: 0.4 }}
                                animate={{ opacity: 1, scale: 1.35 }}
                                exit={{ opacity: 0, scale: 1.6 }}
                                transition={{ duration: 0.28 }}
                                className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center"
                            >
                                <div
                                    className={`h-28 w-28 rounded-full blur-sm ${
                                        activeCue?.armorPierced
                                            ? 'bg-gradient-to-tr from-purple-500 via-fuchsia-300 to-white'
                                            : 'bg-gradient-to-tr from-[#ec1d24] via-amber-300 to-white'
                                    } opacity-85 mix-blend-screen`}
                                />
                                {/* Griffures / éclairs d'impact comics */}
                                <div className="absolute h-1 w-32 rotate-45 bg-white shadow-[0_0_14px_#fbbf24]" />
                                <div className="absolute h-1 w-28 -rotate-45 bg-amber-300 shadow-[0_0_14px_#ec1d24]" />
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Silhouette Hero Standee découpée */}
                    <div
                        onClick={onInspect}
                        className={`relative h-[175px] w-[132px] sm:h-[222px] sm:w-[166px] overflow-hidden rounded-2xl border-2 bg-zinc-950 transition cursor-pointer ${
                            side === 'left'
                                ? 'border-sky-400/80 shadow-[0_18px_40px_-8px_rgba(56,189,248,0.55)]'
                                : 'border-[#ec1d24]/85 shadow-[0_18px_40px_-8px_rgba(236,29,36,0.6)]'
                        } ${
                            isBeingHit
                                ? 'brightness-150 ring-4 ring-white'
                                : ''
                        }`}
                    >
                        <Image
                            src={img}
                            alt={fighter.card.name}
                            fill
                            sizes="200px"
                            unoptimized
                            className={`object-cover object-top transition-transform duration-300 group-hover:scale-105 ${
                                side === 'right' ? '-scale-x-100' : ''
                            }`}
                        />

                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black via-black/45 to-transparent" />

                        {/* Bouton zoom fiche 3D */}
                        <div className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-zinc-200 opacity-0 group-hover:opacity-100 transition-opacity">
                            <Eye className="h-3.5 w-3.5" />
                        </div>

                        {/* Mini-barre de stats rapides en bas du standee */}
                        <div className="absolute inset-x-2 bottom-2 flex items-center justify-between">
                            <span
                                className={`rounded border px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase ${theme.badgeClass}`}
                            >
                                {theme.label}
                            </span>
                            <span className="rounded bg-black/85 px-1.5 py-0.5 font-mono text-[8px] font-bold text-zinc-200">
                                FOR {stats.strength} • PUI {stats.power}
                            </span>
                        </div>
                    </div>
                </motion.div>
            </motion.div>

            {/* SOCLE HOLOGRAPHIQUE PROJETÉ AU SOL DE L'ARÈNE BATTLEWORLD */}
            <div
                className={`-mt-2.5 h-5 w-[136px] sm:w-[172px] rounded-full blur-[2px] ${
                    side === 'left'
                        ? 'bg-sky-400/45 shadow-[0_0_26px_#38bdf8]'
                        : 'bg-[#ec1d24]/50 shadow-[0_0_26px_#ec1d24]'
                }`}
            />
        </div>
    );
}

// ============================================================================
// Avatar d'Ailier en Réserve (sur les flancs arrière des falaises Battleworld)
// ============================================================================

function WingmanAvatar({
    fighter,
    side,
    onInspect,
    onRelay,
}: {
    fighter: BattleFighterState;
    side: 'left' | 'right';
    onInspect: () => void;
    onRelay?: () => void;
}) {
    const img = resolveMarvelCardImage(fighter.card.id, fighter.card.image_url);
    const hpPct = Math.max(
        0,
        Math.min(100, Math.round((fighter.currentHp / fighter.maxHp) * 100))
    );

    return (
        <div className="relative flex flex-col items-center">
            {/* Mini barre RPG au-dessus de l'ailier */}
            <div className="mb-1 w-[92px] sm:w-[112px] rounded-lg border border-white/15 bg-black/80 px-1.5 py-1 backdrop-blur-sm">
                <p className="truncate font-comic-display text-[10px] font-bold uppercase text-white leading-none">
                    {fighter.card.name}
                </p>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-zinc-900">
                    <div
                        className={`h-full ${
                            fighter.isKO ? 'bg-red-800' : 'bg-emerald-400'
                        }`}
                        style={{ width: `${hpPct}%` }}
                    />
                </div>
            </div>

            <motion.div
                animate={fighter.isKO ? { y: 4 } : { y: [0, -3.5, 0] }}
                transition={{
                    duration: 3.1,
                    repeat: Infinity,
                    ease: 'easeInOut',
                }}
                className="group relative"
            >
                <div
                    onClick={onRelay ?? onInspect}
                    className={`relative h-[94px] w-[74px] sm:h-[116px] sm:w-[92px] overflow-hidden rounded-xl border bg-zinc-950 transition cursor-pointer ${
                        fighter.isKO
                            ? 'border-red-900/50 grayscale opacity-45'
                            : side === 'left'
                            ? 'border-sky-400/50 hover:border-amber-300 shadow-[0_10px_24px_-8px_rgba(56,189,248,0.4)]'
                            : 'border-red-400/50 shadow-[0_10px_24px_-8px_rgba(236,29,36,0.4)]'
                    }`}
                >
                    <Image
                        src={img}
                        alt={fighter.card.name}
                        fill
                        sizes="110px"
                        unoptimized
                        className={`object-cover object-top ${
                            side === 'right' ? '-scale-x-100' : ''
                        }`}
                    />
                    <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/90 to-transparent" />

                    {fighter.isKO ? (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60">
                            <Skull className="h-5 w-5 text-red-500" />
                            <span className="font-comic-display text-[10px] font-black text-red-400">
                                K.O.
                            </span>
                        </div>
                    ) : onRelay ? (
                        <span className="absolute inset-x-1 bottom-1 rounded bg-sky-500/90 py-0.5 text-center font-mono text-[8px] font-black uppercase text-slate-950 opacity-90 group-hover:bg-amber-400 transition">
                            ⇄ Relais 1⚡
                        </span>
                    ) : (
                        <span className="absolute inset-x-1 bottom-1 text-center font-mono text-[8px] font-bold text-zinc-200">
                            {fighter.currentHp} PV
                        </span>
                    )}
                </div>
            </motion.div>

            {/* Petit disque énergétique au sol */}
            <div
                className={`-mt-1.5 h-2.5 w-[74px] sm:w-[92px] rounded-full blur-[1px] ${
                    fighter.isKO
                        ? 'bg-zinc-700/30'
                        : side === 'left'
                        ? 'bg-sky-400/35'
                        : 'bg-red-500/35'
                }`}
            />
        </div>
    );
}
