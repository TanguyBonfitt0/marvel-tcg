'use client';

import React from 'react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { resolveMarvelCardImage } from '@/lib/marvel-catalog';
import { CARD_RARITY_THEME } from '@/components/cards/MarvelCard';
import {
    MARVEL_LOCATIONS,
    MAX_CARDS_PER_LOCATION,
} from '@/services/locations';
import { REVEAL_POWER_METADATA } from '@/services/conquest-engine';
import { getCardSynergyIds, SYNERGY_DEFINITIONS } from '@/services/synergies';
import {
    ConquestBoardCard,
    ConquestHandCard,
    ConquestLocationState,
    MarvelCard,
    MatchSideKey,
    RevealPowerId,
    StagedPlacement,
} from '@/types/tcg';
import {
    Brain,
    Crown,
    Eye,
    Flame,
    Lock,
    Orbit,
    RotateCcw,
    Shield,
    Sparkles,
    Swords,
    Wind,
} from 'lucide-react';

export function RevealPowerMiniIcon({
    power,
    className = 'h-3 w-3',
}: {
    power: RevealPowerId;
    className?: string;
}) {
    switch (power) {
        case 'cogneur':
            return <Swords className={className} />;
        case 'tacticien':
            return <Brain className={className} />;
        case 'vitesse':
            return <Wind className={className} />;
        case 'cosmique':
            return <Orbit className={className} />;
        case 'colosse':
            return <Shield className={className} />;
    }
}

// ============================================================================
// 1. Tuile de Carte dans la Main de Départ (6 Cartes — Zéro RNG de pioche)
// ============================================================================

export function ConquestHandCardTile({
    handCard,
    isSelected,
    fitsTurnBudget,
    isLockedTurn,
    onSelect,
    onDragStartCard,
    onInspect,
}: {
    handCard: ConquestHandCard;
    isSelected: boolean;
    fitsTurnBudget: boolean;
    isLockedTurn: boolean;
    onSelect: () => void;
    onDragStartCard: () => void;
    onInspect: () => void;
}) {
    const { card, ovr, revealPower } = handCard;
    const img = resolveMarvelCardImage(card.id, card.image_url);
    const pwMeta = REVEAL_POWER_METADATA[revealPower];
    const rarityTheme = CARD_RARITY_THEME[card.rarity];
    const synIds = getCardSynergyIds(card);
    const canInteract = fitsTurnBudget && !isLockedTurn;

    return (
        <motion.div
            layout
            draggable={canInteract}
            onDragStart={() => {
                if (canInteract) onDragStartCard();
            }}
            whileHover={canInteract ? { y: -12, scale: 1.05 } : undefined}
            transition={{ type: 'spring', stiffness: 360, damping: 24 }}
            onClick={() => {
                if (canInteract) onSelect();
            }}
            className={`group relative w-[98px] sm:w-[110px] shrink-0 overflow-hidden rounded-2xl border-2 bg-zinc-950 select-none transition-all ${
                isSelected
                    ? 'border-amber-300 ring-4 ring-amber-400/70 shadow-[0_0_28px_rgba(251,191,36,0.75)] -translate-y-2 cursor-pointer'
                    : canInteract
                    ? 'border-emerald-400/80 hover:border-emerald-300 shadow-[0_0_18px_rgba(16,185,129,0.35)] cursor-grab active:cursor-grabbing'
                    : 'border-white/15 opacity-55 cursor-not-allowed'
            }`}
        >
            {/* Médaillon OVR (Coût Budget & Puissance de Base) */}
            <div
                title={`OVR ${ovr} : coût sur le budget du tour & puissance de base`}
                className={`absolute left-1.5 top-1.5 z-20 flex h-6 min-w-[26px] items-center justify-center rounded-full border-2 px-1.5 font-comic-display text-xs font-black shadow-lg ${
                    canInteract
                        ? 'border-white bg-gradient-to-b from-amber-400 to-orange-700 text-slate-950'
                        : 'border-zinc-600 bg-zinc-900 text-zinc-400'
                }`}
            >
                {ovr}
            </div>

            {/* Bouton Zoom 3D */}
            <button
                type="button"
                onClick={(e) => {
                    e.stopPropagation();
                    onInspect();
                }}
                title="Inspecter la carte"
                className="absolute right-1.5 top-1.5 z-20 flex h-6 w-6 items-center justify-center rounded-full bg-black/80 text-zinc-300 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
            >
                <Eye className="h-3 w-3" />
            </button>

            <div className="relative aspect-[3/3.1] w-full overflow-hidden">
                <Image
                    src={img}
                    alt={card.name}
                    fill
                    sizes="140px"
                    unoptimized
                    className="object-cover object-top"
                />
                <div className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-black via-black/80 to-transparent" />

                <div className="absolute inset-x-1.5 bottom-1.5 space-y-1 text-center">
                    <p className="truncate font-comic-display text-xs font-black uppercase text-white leading-tight">
                        {card.name}
                    </p>

                    <div
                        title={pwMeta.fullDesc}
                        className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-[1px] font-mono text-[8px] font-bold uppercase ${pwMeta.badgeClass}`}
                    >
                        <RevealPowerMiniIcon
                            power={revealPower}
                            className="h-2.5 w-2.5"
                        />
                        <span>{pwMeta.label}</span>
                    </div>

                    <div className="flex items-center justify-between pt-0.5">
                        <span
                            className={`rounded border px-1 font-mono text-[7px] font-bold uppercase ${rarityTheme.badgeClass}`}
                        >
                            {rarityTheme.label.slice(0, 4)}
                        </span>
                        {synIds.length > 0 && (
                            <span
                                title={synIds
                                    .map(
                                        (id) =>
                                            SYNERGY_DEFINITIONS.find(
                                                (d) => d.id === id
                                            )?.name
                                    )
                                    .join(', ')}
                                className="inline-flex items-center gap-0.5 rounded border border-purple-400/50 bg-purple-950/90 px-1 font-mono text-[7px] font-bold text-purple-200"
                            >
                                <Sparkles className="h-2 w-2 text-amber-300" />
                                ÉQUIPE
                            </span>
                        )}
                    </div>
                </div>
            </div>
        </motion.div>
    );
}

// ============================================================================
// 2. Jeton de Carte Révélée sur un Lieu Marvel
// ============================================================================

function RevealedLocationCardSlot({
    boardCard,
    justRevealed,
    onInspect,
}: {
    boardCard: ConquestBoardCard;
    justRevealed: boolean;
    onInspect: (card: MarvelCard) => void;
}) {
    const img = resolveMarvelCardImage(
        boardCard.card.id,
        boardCard.card.image_url
    );
    const pwMeta = REVEAL_POWER_METADATA[boardCard.revealPower];
    const isBuffed = boardCard.effectivePower > boardCard.ovr;
    const isDebuffed = boardCard.effectivePower < boardCard.ovr;

    return (
        <motion.div
            layout
            initial={
                justRevealed
                    ? { rotateY: 180, scale: 0.78, opacity: 0 }
                    : { scale: 0.9, opacity: 0 }
            }
            animate={{ rotateY: 0, scale: 1, opacity: 1 }}
            transition={{ duration: 0.48, ease: 'easeOut' }}
            onClick={(e) => {
                e.stopPropagation();
                onInspect(boardCard.card);
            }}
            title={`${boardCard.card.name} — Base ${boardCard.ovr} OVR → ${boardCard.effectivePower} Puissance (${pwMeta.label} : ${pwMeta.shortDesc})`}
            className="group relative h-[68px] sm:h-[76px] w-full overflow-hidden rounded-xl border border-white/25 bg-zinc-950 shadow-lg hover:border-amber-300/80 cursor-pointer"
        >
            <Image
                src={img}
                alt={boardCard.card.name}
                fill
                sizes="120px"
                unoptimized
                className="object-cover object-top"
            />
            <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black via-black/75 to-transparent" />

            {/* Badge Puissance Effective en direct (Haut-Droite) */}
            <div
                className={`absolute right-1 top-1 z-20 flex h-6 min-w-[26px] items-center justify-center rounded-full border px-1.5 font-comic-display text-xs font-black shadow ${
                    isBuffed
                        ? 'border-emerald-200 bg-emerald-500 text-slate-950'
                        : isDebuffed
                        ? 'border-red-200 bg-[#ec1d24] text-white'
                        : 'border-white/80 bg-zinc-900/95 text-white'
                }`}
            >
                {boardCard.effectivePower}
            </div>

            {/* Icône Pouvoir de Révélation (Haut-Gauche) */}
            <div
                className={`absolute left-1 top-1 z-20 flex h-5 w-5 items-center justify-center rounded-full border ${pwMeta.badgeClass}`}
            >
                <RevealPowerMiniIcon
                    power={boardCard.revealPower}
                    className="h-2.5 w-2.5"
                />
            </div>

            {/* Badge Sprint Vitesse si déplacé ou armé */}
            {boardCard.hasMovedViaSpeed && (
                <div className="absolute left-1 top-7 z-20 rounded bg-emerald-500/90 px-1 py-[1px] font-mono text-[7px] font-black uppercase text-slate-950">
                    Sprint !
                </div>
            )}

            <div className="absolute inset-x-1 bottom-1 text-center">
                <p className="truncate font-comic-display text-[10px] sm:text-[11px] font-black uppercase text-white leading-tight">
                    {boardCard.card.name}
                </p>
            </div>
        </motion.div>
    );
}

// ============================================================================
// 3. Grande Colonne d'un Lieu Marvel (Adversaire en haut • Lieu • Joueur en bas)
// ============================================================================

export function ConquestLocationColumn({
    location,
    viewerSide,
    currentTurn,
    lastResolvedTurn,
    myStagedHere,
    opponentStagedCount,
    canDropSelectedHere,
    dropRestrictionReason,
    isSelectionActive,
    isTurnLocked,
    onDeploySelectedHere,
    onUnstageCard,
    onInspectCard,
}: {
    location: ConquestLocationState;
    viewerSide: MatchSideKey;
    currentTurn: number;
    lastResolvedTurn: number;
    myStagedHere: StagedPlacement[];
    opponentStagedCount: number;
    canDropSelectedHere: boolean;
    dropRestrictionReason?: string;
    isSelectionActive: boolean;
    isTurnLocked: boolean;
    onDeploySelectedHere: () => void;
    onUnstageCard: (instanceId: string) => void;
    onInspectCard: (card: MarvelCard) => void;
}) {
    const locMeta = MARVEL_LOCATIONS[location.locationId];

    const myRevealed =
        viewerSide === 'playerA'
            ? location.playerACards
            : location.playerBCards;
    const oppRevealed =
        viewerSide === 'playerA'
            ? location.playerBCards
            : location.playerACards;

    const myScore =
        viewerSide === 'playerA'
            ? location.playerAScore
            : location.playerBScore;
    const oppScore =
        viewerSide === 'playerA'
            ? location.playerBScore
            : location.playerAScore;

    const mySynergies =
        viewerSide === 'playerA'
            ? location.playerASynergies
            : location.playerBSynergies;
    const oppSynergies =
        viewerSide === 'playerA'
            ? location.playerBSynergies
            : location.playerASynergies;

    const mySynBonus =
        viewerSide === 'playerA'
            ? location.playerASynergyBonus
            : location.playerBSynergyBonus;
    const oppSynBonus =
        viewerSide === 'playerA'
            ? location.playerBSynergyBonus
            : location.playerASynergyBonus;

    const myBaxter =
        viewerSide === 'playerA'
            ? location.playerABaxterBonus
            : location.playerBBaxterBonus;
    const oppBaxter =
        viewerSide === 'playerA'
            ? location.playerBBaxterBonus
            : location.playerABaxterBonus;

    const iLead = myScore > oppScore;
    const oppLeads = oppScore > myScore;

    const emptyOppSlots = Math.max(
        0,
        MAX_CARDS_PER_LOCATION - oppRevealed.length - opponentStagedCount
    );
    const emptyMySlots = Math.max(
        0,
        MAX_CARDS_PER_LOCATION - myRevealed.length - myStagedHere.length
    );

    return (
        <div
            onDragOver={(e) => {
                if (canDropSelectedHere && !isTurnLocked) {
                    e.preventDefault();
                }
            }}
            onDrop={(e) => {
                e.preventDefault();
                if (canDropSelectedHere && !isTurnLocked) {
                    onDeploySelectedHere();
                }
            }}
            onClick={() => {
                if (isSelectionActive && canDropSelectedHere && !isTurnLocked) {
                    onDeploySelectedHere();
                }
            }}
            className={`relative flex flex-col justify-between rounded-3xl border-2 bg-zinc-950/90 backdrop-blur-md p-2.5 sm:p-3 transition-all ${
                isSelectionActive && canDropSelectedHere && !isTurnLocked
                    ? 'border-emerald-400 ring-4 ring-emerald-400/35 shadow-[0_0_32px_rgba(16,185,129,0.35)] cursor-pointer'
                    : iLead
                    ? 'border-emerald-400/55 shadow-[0_12px_34px_rgba(16,185,129,0.16)]'
                    : oppLeads
                    ? 'border-[#ec1d24]/55 shadow-[0_12px_34px_rgba(236,29,36,0.16)]'
                    : locMeta.borderClass
            }`}
        >
            {/* ============================================================= */}
            {/* ZONE ADVERSE (HAUT DU LIEU — MAX 4 CARTES)                     */}
            {/* ============================================================= */}
            <div className="space-y-1.5">
                {/* Badges de Synergies Adverses */}
                <div className="flex min-h-[20px] flex-wrap items-center justify-center gap-1">
                    {oppSynergies.map((syn) => (
                        <span
                            key={syn.id}
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9px] font-bold ${
                                syn.nullified
                                    ? 'border-zinc-600 bg-zinc-900 text-zinc-500 line-through'
                                    : 'border-red-400/60 bg-red-950/80 text-red-200'
                            }`}
                        >
                            <Sparkles className="h-2.5 w-2.5 text-amber-300" />
                            {syn.name}{' '}
                            {syn.nullified ? '(Coupé)' : `(+${oppSynBonus})`}
                        </span>
                    ))}
                    {oppBaxter > 0 && (
                        <span className="rounded-full border border-cyan-400/50 bg-cyan-950/80 px-2 py-0.5 font-mono text-[9px] font-bold text-cyan-200">
                            Baxter +{oppBaxter}
                        </span>
                    )}
                </div>

                {/* Grille 2×2 des 4 emplacements adverses */}
                <div className="grid grid-cols-2 gap-2">
                    {oppRevealed.map((card) => (
                        <RevealedLocationCardSlot
                            key={card.instanceId}
                            boardCard={card}
                            justRevealed={
                                card.revealedTurn === lastResolvedTurn &&
                                lastResolvedTurn > 0
                            }
                            onInspect={onInspectCard}
                        />
                    ))}

                    {Array.from({ length: opponentStagedCount }).map((_, i) => (
                        <motion.div
                            key={`opp-staged-${i}`}
                            initial={{ scale: 0.8, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            className="flex h-[68px] sm:h-[76px] w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-red-400/60 bg-gradient-to-br from-red-950/80 via-zinc-900 to-black p-1 text-center shadow-inner"
                        >
                            <Flame className="h-5 w-5 text-[#ec1d24] animate-pulse" />
                            <span className="mt-1 font-mono text-[8px] font-bold uppercase tracking-wider text-red-200">
                                Face cachée
                            </span>
                        </motion.div>
                    ))}

                    {Array.from({ length: emptyOppSlots }).map((_, i) => (
                        <div
                            key={`opp-empty-${i}`}
                            className="h-[68px] sm:h-[76px] w-full rounded-xl border border-white/[0.06] bg-black/35"
                        />
                    ))}
                </div>
            </div>

            {/* ============================================================= */}
            {/* MONUMENT CENTRAL DU LIEU MARVEL & DUEL DES SCORES              */}
            {/* ============================================================= */}
            <div
                className={`my-2.5 rounded-2xl border ${locMeta.borderClass} bg-gradient-to-b ${locMeta.headerGradient} p-2.5 text-center shadow-xl`}
            >
                {/* Score Adversaire (Haut) vs Ton Score (Bas) */}
                <div className="mb-1.5 flex items-center justify-between gap-2">
                    <div
                        title="Puissance totale adverse sur ce lieu"
                        className={`inline-flex min-w-[54px] items-center justify-center gap-1 rounded-xl border px-2 py-0.5 font-comic-display text-sm sm:text-base font-black ${
                            oppLeads
                                ? 'border-red-300 bg-[#ec1d24] text-white shadow-[0_0_16px_rgba(236,29,36,0.7)]'
                                : 'border-white/15 bg-black/65 text-zinc-300'
                        }`}
                    >
                        {oppLeads && <Crown className="h-3.5 w-3.5 text-amber-200" />}
                        <span>{oppScore}</span>
                    </div>

                    <span
                        className={`rounded-md border px-2 py-0.5 font-mono text-[9px] font-bold uppercase ${locMeta.badgeClass}`}
                    >
                        {locMeta.shortBadge}
                    </span>

                    <div
                        title="Ta puissance totale sur ce lieu"
                        className={`inline-flex min-w-[54px] items-center justify-center gap-1 rounded-xl border px-2 py-0.5 font-comic-display text-sm sm:text-base font-black ${
                            iLead
                                ? 'border-emerald-200 bg-emerald-500 text-slate-950 shadow-[0_0_16px_rgba(16,185,129,0.75)]'
                                : 'border-white/15 bg-black/65 text-zinc-200'
                        }`}
                    >
                        {iLead && <Crown className="h-3.5 w-3.5 text-slate-950" />}
                        <span>{myScore}</span>
                    </div>
                </div>

                <p className="font-mono text-[8px] uppercase tracking-widest text-zinc-400">
                    {locMeta.regionTag}
                </p>
                <h3 className="font-comic-display text-base sm:text-lg font-black uppercase tracking-wide text-white leading-tight">
                    {locMeta.name}
                </h3>
                <p className="mt-1 text-[11px] text-zinc-200 leading-snug">
                    {locMeta.ruleText}
                </p>
            </div>

            {/* ============================================================= */}
            {/* ZONE DU JOUEUR (BAS DU LIEU — MAX 4 CARTES + EN ATTENTE)       */}
            {/* ============================================================= */}
            <div className="space-y-1.5">
                {/* Indication de déploiement ou de restriction lorsque une carte est sélectionnée */}
                {isSelectionActive && !isTurnLocked && (
                    <div
                        className={`rounded-xl border px-2 py-1 text-center font-mono text-[10px] font-bold ${
                            canDropSelectedHere
                                ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                                : 'border-red-400/50 bg-red-950/65 text-red-200'
                        }`}
                    >
                        {canDropSelectedHere ? (
                            <span>+ Cliquer ou glisser ici pour déployer</span>
                        ) : (
                            <span className="inline-flex items-center justify-center gap-1">
                                <Lock className="h-3 w-3 shrink-0" />
                                <span className="truncate">
                                    {dropRestrictionReason || 'Déploiement interdit'}
                                </span>
                            </span>
                        )}
                    </div>
                )}

                {/* Grille 2×2 des 4 emplacements alliés */}
                <div className="grid grid-cols-2 gap-2">
                    {myRevealed.map((card) => (
                        <RevealedLocationCardSlot
                            key={card.instanceId}
                            boardCard={card}
                            justRevealed={
                                card.revealedTurn === lastResolvedTurn &&
                                lastResolvedTurn > 0
                            }
                            onInspect={onInspectCard}
                        />
                    ))}

                    {/* Cartes posées face cachée (en attente de validation du tour T) */}
                    {myStagedHere.map((staged) => {
                        const img = resolveMarvelCardImage(
                            staged.card.id,
                            staged.card.image_url
                        );
                        return (
                            <motion.div
                                key={staged.instanceId}
                                initial={{ scale: 0.85, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                className="relative h-[68px] sm:h-[76px] w-full overflow-hidden rounded-xl border-2 border-dashed border-amber-300/85 bg-zinc-900 shadow-[0_0_18px_rgba(251,191,36,0.3)]"
                            >
                                <Image
                                    src={img}
                                    alt={staged.card.name}
                                    fill
                                    sizes="120px"
                                    unoptimized
                                    className="object-cover object-top opacity-45 grayscale-[30%]"
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/60" />

                                <div className="absolute left-1 top-1 rounded-full border border-amber-300 bg-amber-500 px-1.5 py-[1px] font-comic-display text-[10px] font-black text-slate-950">
                                    {staged.ovr}
                                </div>

                                {!isTurnLocked && (
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onUnstageCard(staged.instanceId);
                                        }}
                                        title="Retirer et reprendre en main"
                                        className="absolute right-1 top-1 z-20 flex h-5 w-5 items-center justify-center rounded-full bg-[#ec1d24] text-white hover:brightness-110 shadow cursor-pointer"
                                    >
                                        <RotateCcw className="h-2.5 w-2.5" />
                                    </button>
                                )}

                                <div className="absolute inset-x-1 bottom-1 text-center">
                                    <span className="block rounded bg-amber-400/20 px-1 font-mono text-[8px] font-bold uppercase text-amber-200">
                                        {isTurnLocked
                                            ? 'Verrouillé'
                                            : `T${currentTurn} • Cachée`}
                                    </span>
                                    <p className="mt-0.5 truncate font-comic-display text-[10px] font-black uppercase text-white">
                                        {staged.card.name}
                                    </p>
                                </div>
                            </motion.div>
                        );
                    })}

                    {Array.from({ length: emptyMySlots }).map((_, i) => (
                        <div
                            key={`my-empty-${i}`}
                            className={`h-[68px] sm:h-[76px] w-full rounded-xl border transition ${
                                isSelectionActive &&
                                canDropSelectedHere &&
                                !isTurnLocked
                                    ? 'border-dashed border-emerald-400/60 bg-emerald-500/10'
                                    : 'border-white/[0.08] bg-black/35'
                            }`}
                        />
                    ))}
                </div>

                {/* Badges lumineux de Combo d'Équipe (+20 %) du Joueur */}
                <div className="flex min-h-[22px] flex-wrap items-center justify-center gap-1 pt-0.5">
                    {mySynergies.map((syn) => (
                        <span
                            key={syn.id}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[9px] font-bold shadow ${
                                syn.nullified
                                    ? 'border-zinc-600 bg-zinc-900 text-zinc-400 line-through'
                                    : 'border-amber-300/85 bg-gradient-to-r from-purple-950 to-indigo-950 text-amber-200 shadow-[0_0_14px_rgba(251,191,36,0.35)]'
                            }`}
                        >
                            <Sparkles className="h-2.5 w-2.5 text-amber-300" />
                            {syn.name}{' '}
                            {syn.nullified
                                ? '(Coupé par Tacticien)'
                                : `+20 % (+${mySynBonus})`}
                        </span>
                    ))}
                    {myBaxter > 0 && (
                        <span className="rounded-full border border-cyan-300/70 bg-cyan-950/85 px-2 py-0.5 font-mono text-[9px] font-bold text-cyan-200">
                            Baxter +{myBaxter}
                        </span>
                    )}
                </div>
            </div>
        </div>
    );
}
