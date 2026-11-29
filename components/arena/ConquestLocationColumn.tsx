'use client';

import React from 'react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import {
    normalizeCardRarity,
    resolveMarvelCardImage,
} from '@/lib/marvel-catalog';
import { CARD_RARITY_THEME } from '@/components/cards/MarvelCard';
import {
    MARVEL_LOCATIONS,
    MAX_CARDS_PER_LOCATION,
} from '@/services/locations';
import { REVEAL_POWER_METADATA } from '@/services/conquest-engine';
import { getCardSynergyIds, SYNERGY_DEFINITIONS } from '@/services/synergies';
import {
    CardRarity,
    ConquestBoardCard,
    ConquestHandCard,
    ConquestLocationState,
    LocationId,
    MarvelCard,
    MatchSideKey,
    RevealPowerId,
    StagedPlacement,
} from '@/types/tcg';
import {
    Brain,
    Crown,
    Eye,
    Lock,
    Maximize2,
    Orbit,
    RotateCcw,
    Shield,
    Sparkles,
    Swords,
    Wind,
} from 'lucide-react';

const RARITY_FRAME_BORDER: Record<CardRarity, string> = {
    common: 'border-zinc-400/65',
    rare: 'border-sky-400/85 shadow-[0_0_12px_rgba(56,189,248,0.28)]',
    epic: 'border-purple-400/85 shadow-[0_0_14px_rgba(192,132,252,0.32)]',
    legendary: 'border-amber-300/95 shadow-[0_0_16px_rgba(251,191,36,0.4)]',
    mythic: 'border-[#ec1d24] ring-1 ring-amber-300/70 shadow-[0_0_18px_rgba(236,29,36,0.55)]',
};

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
// 1. Carte Collector dans la Main de Départ (6 Cartes — Style Comics)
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
    const normalizedRarity = normalizeCardRarity(card.rarity, card);
    const rarityTheme = CARD_RARITY_THEME[normalizedRarity];
    const synIds = getCardSynergyIds(card);
    const canInteract = fitsTurnBudget && !isLockedTurn;

    return (
        <motion.div
            layout
            draggable={canInteract}
            onDragStart={() => {
                if (canInteract) onDragStartCard();
            }}
            whileHover={
                canInteract ? { y: -12, scale: 1.06, rotate: -1 } : undefined
            }
            transition={{ type: 'spring', stiffness: 380, damping: 24 }}
            onClick={() => {
                if (canInteract) onSelect();
            }}
            className={`group relative w-[90px] sm:w-[102px] shrink-0 overflow-hidden rounded-xl border-2 bg-zinc-950 select-none transition-all ${
                isSelected
                    ? 'border-amber-300 ring-4 ring-amber-400/80 shadow-[0_0_30px_rgba(251,191,36,0.85)] -translate-y-2 cursor-pointer'
                    : canInteract
                    ? `${RARITY_FRAME_BORDER[normalizedRarity]} hover:border-emerald-300 cursor-grab active:cursor-grabbing`
                    : 'border-white/15 opacity-50 grayscale-[35%] cursor-not-allowed'
            }`}
        >
            {/* Médaillon OVR style Comics (Haut-Gauche) */}
            <div
                title={`OVR ${ovr} : coût sur le budget du tour & puissance de base`}
                className={`absolute left-1 top-1 z-20 flex h-5 min-w-[26px] items-center justify-center rounded-md border-2 border-black px-1 font-comic-display text-[11px] font-black shadow-[2px_2px_0_#000] ${
                    canInteract
                        ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950'
                        : 'bg-zinc-800 text-zinc-400'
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
                title="Inspecter la carte en 3D"
                className="absolute right-1 top-1 z-20 flex h-5 w-5 items-center justify-center rounded-full border border-white/25 bg-black/85 text-zinc-200 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
            >
                <Eye className="h-3 w-3" />
            </button>

            <div className="relative aspect-[3/2.65] w-full overflow-hidden">
                <Image
                    src={img}
                    alt={card.name}
                    fill
                    sizes="130px"
                    unoptimized
                    className="object-cover object-top transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-black via-black/80 to-transparent" />

                <div className="absolute inset-x-1 bottom-1 space-y-0.5 text-center">
                    <p className="truncate font-comic-display text-[11px] sm:text-xs font-black uppercase text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.95)] leading-tight">
                        {card.name}
                    </p>

                    <div
                        title={pwMeta.fullDesc}
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-[1px] font-mono text-[8px] font-bold uppercase ${pwMeta.badgeClass}`}
                    >
                        <RevealPowerMiniIcon
                            power={revealPower}
                            className="h-2.5 w-2.5"
                        />
                        <span>{pwMeta.label}</span>
                    </div>

                    <div className="flex items-center justify-between pt-0.5 px-0.5">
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
                                className="inline-flex items-center gap-0.5 rounded border border-amber-300/60 bg-amber-500/20 px-1 font-mono text-[7px] font-black text-amber-200"
                            >
                                <Sparkles className="h-2 w-2 text-amber-300" />
                                SYN
                            </span>
                        )}
                    </div>
                </div>
            </div>
        </motion.div>
    );
}

// ============================================================================
// 2. Jeton Collector de Carte Révélée sur un Lieu Marvel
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
    const slotRarity = normalizeCardRarity(
        boardCard.card.rarity,
        boardCard.card
    );
    const powerDelta = boardCard.effectivePower - boardCard.ovr;
    const isBuffed = powerDelta > 0;
    const isDebuffed = powerDelta < 0;

    return (
        <motion.div
            layout
            initial={
                justRevealed
                    ? { rotateY: 180, scale: 0.72, opacity: 0 }
                    : { scale: 0.9, opacity: 0 }
            }
            animate={{ rotateY: 0, scale: 1, opacity: 1 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            onClick={(e) => {
                e.stopPropagation();
                onInspect(boardCard.card);
            }}
            title={`${boardCard.card.name} — Base ${boardCard.ovr} OVR → ${boardCard.effectivePower} Puissance (${pwMeta.label} : ${pwMeta.shortDesc})`}
            className={`group relative h-[56px] sm:h-[60px] w-full overflow-hidden rounded-xl border-2 bg-zinc-950 shadow-[0_6px_16px_rgba(0,0,0,0.85)] hover:scale-[1.03] transition cursor-pointer ${
                justRevealed
                    ? 'border-amber-300 ring-2 ring-amber-300/60'
                    : RARITY_FRAME_BORDER[slotRarity]
            }`}
        >
            <Image
                src={img}
                alt={boardCard.card.name}
                fill
                sizes="130px"
                unoptimized
                className="object-cover object-top"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/30 to-black/25" />

            {/* Médaillon de Puissance Effective style Comics (Haut-Droite) */}
            <div className="absolute right-1 top-1 z-20 flex items-center gap-0.5">
                {powerDelta !== 0 && (
                    <span
                        className={`rounded px-1 font-mono text-[8px] font-black shadow ${
                            isBuffed
                                ? 'bg-emerald-950/95 text-emerald-300 border border-emerald-400/50'
                                : 'bg-red-950/95 text-red-200 border border-red-400/50'
                        }`}
                    >
                        {powerDelta > 0 ? `+${powerDelta}` : powerDelta}
                    </span>
                )}
                <div
                    className={`flex h-6 min-w-[26px] items-center justify-center rounded-md border-2 border-black px-1 font-comic-display text-xs font-black shadow-[2px_2px_0_#000] ${
                        isBuffed
                            ? 'bg-emerald-400 text-slate-950'
                            : isDebuffed
                            ? 'bg-[#ec1d24] text-white'
                            : 'bg-white text-slate-950'
                    }`}
                >
                    {boardCard.effectivePower}
                </div>
            </div>

            {/* Icône Pouvoir de Révélation (Haut-Gauche) */}
            <div
                className={`absolute left-1 top-1 z-20 flex h-5 w-5 items-center justify-center rounded-md border ${pwMeta.badgeClass}`}
            >
                <RevealPowerMiniIcon
                    power={boardCard.revealPower}
                    className="h-2.5 w-2.5"
                />
            </div>

            {boardCard.hasMovedViaSpeed && (
                <div className="absolute left-7 top-1 z-20 rounded border border-black bg-emerald-400 px-1 py-[1px] font-mono text-[7px] font-black uppercase text-slate-950">
                    Sprint
                </div>
            )}

            <div className="absolute inset-x-1.5 bottom-1 flex items-center justify-between">
                <p className="truncate font-comic-display text-[10px] sm:text-[11px] font-black uppercase text-white drop-shadow-[0_2px_2px_#000] leading-tight">
                    {boardCard.card.name}
                </p>
            </div>
        </motion.div>
    );
}

// ============================================================================
// 3. Grande Colonne Illustrée d'un Lieu Marvel (Décor Comics + Tug-of-War)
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
    onInspectLocation,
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
    onInspectLocation: (locId: LocationId) => void;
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

    const totalBoth = myScore + oppScore;
    const myRatioPct =
        totalBoth > 0 ? Math.round((myScore / totalBoth) * 100) : 50;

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
            className={`group/loc relative flex flex-col justify-between overflow-hidden rounded-2xl border-[3px] border-black p-2.5 transition-all shadow-[0_18px_40px_rgba(0,0,0,0.85)] ${
                isSelectionActive && canDropSelectedHere && !isTurnLocked
                    ? 'outline outline-[3px] outline-emerald-400 shadow-[0_0_34px_rgba(16,185,129,0.5)] cursor-pointer'
                    : iLead
                    ? 'outline outline-2 outline-emerald-400/75 shadow-[0_12px_34px_rgba(16,185,129,0.22)]'
                    : oppLeads
                    ? 'outline outline-2 outline-[#ec1d24]/80 shadow-[0_12px_34px_rgba(236,29,36,0.22)]'
                    : 'outline outline-1 outline-white/25'
            }`}
        >
            {/* ============================================================= */}
            {/* DÉCOR ILLUSTRÉ STYLE COMICS DU LIEU EN ARRIÈRE-PLAN INTÉGRAL   */}
            {/* ============================================================= */}
            <Image
                src={locMeta.artworkUrl}
                alt={locMeta.name}
                fill
                sizes="(max-width: 768px) 100vw, 33vw"
                unoptimized
                className="object-cover object-center opacity-60 transition-transform duration-700 group-hover/loc:scale-[1.03] pointer-events-none select-none"
            />
            {/* Vignette Comics + Trame Halftone Ben-Day subtile */}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/75 via-black/30 to-black/80" />
            <div className="pointer-events-none absolute inset-0 bg-comic-halftone opacity-40" />

            {/* ============================================================= */}
            {/* 1. ZONE ADVERSE (HAUT DU LIEU — MAX 4 CARTES)                 */}
            {/* ============================================================= */}
            <div className="relative z-10 space-y-1.5">
                {/* Badges de Synergies Adverses */}
                <div className="flex min-h-[18px] flex-wrap items-center justify-center gap-1">
                    {oppSynergies.map((syn) => (
                        <span
                            key={syn.id}
                            className={`inline-flex items-center gap-1 rounded border border-black px-2 py-0.5 font-mono text-[9px] font-black uppercase shadow-[2px_2px_0_#000] ${
                                syn.nullified
                                    ? 'bg-zinc-800 text-zinc-400 line-through'
                                    : 'bg-[#ec1d24] text-white'
                            }`}
                        >
                            <Sparkles className="h-2.5 w-2.5 text-yellow-200" />
                            {syn.name}{' '}
                            {syn.nullified ? '(Coupé)' : `+${oppSynBonus}`}
                        </span>
                    ))}
                    {oppBaxter > 0 && (
                        <span className="rounded border border-black bg-cyan-400 px-2 py-0.5 font-mono text-[9px] font-black text-slate-950 shadow-[2px_2px_0_#000]">
                            Baxter +{oppBaxter}
                        </span>
                    )}
                </div>

                {/* Grille 2×2 des 4 emplacements adverses */}
                <div className="grid grid-cols-2 gap-1">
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

                    {/* Dos de carte Comics "DOSSIER SECRET" pour les cartes adverses face cachée */}
                    {Array.from({ length: opponentStagedCount }).map((_, i) => (
                        <motion.div
                            key={`opp-staged-${i}`}
                            initial={{ scale: 0.8, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            className="relative flex h-[56px] sm:h-[60px] w-full flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-black bg-gradient-to-br from-[#ec1d24] via-red-900 to-zinc-950 p-1 text-center shadow-[3px_3px_0_#000]"
                        >
                            <div className="bg-comic-halftone absolute inset-0 opacity-35" />
                            <span className="marvel-brick relative z-10 rounded px-1.5 py-0.5 text-[10px] font-black tracking-tight">
                                SECRET
                            </span>
                            <span className="relative z-10 mt-0.5 font-mono text-[8px] font-bold uppercase text-red-100">
                                Prêt à révéler
                            </span>
                        </motion.div>
                    ))}

                    {Array.from({ length: emptyOppSlots }).map((_, i) => (
                        <div
                            key={`opp-empty-${i}`}
                            className="h-[56px] sm:h-[60px] w-full rounded-xl border border-white/20 bg-black/25 backdrop-blur-[1px]"
                        />
                    ))}
                </div>
            </div>

            {/* ============================================================= */}
            {/* 2. CARTOUCHE COMICS DU LIEU MARVEL & DUEL DES SCORES          */}
            {/* ============================================================= */}
            <div className="relative z-10 my-1.5 overflow-hidden rounded-2xl border-[2.5px] border-black bg-zinc-950/92 shadow-[0_6px_0_rgba(0,0,0,0.65)]">
                {/* Vignette panoramique nette de l'illustration Comics du Lieu */}
                <div className="relative h-[52px] sm:h-[56px] w-full overflow-hidden border-b-2 border-black">
                    <Image
                        src={locMeta.artworkUrl}
                        alt={locMeta.name}
                        fill
                        sizes="360px"
                        unoptimized
                        className="object-cover object-center"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/35" />

                    {/* Étiquette jaune classique de case de Comics (Haut-Gauche) */}
                    <span className="absolute left-2 top-1.5 rounded-sm border border-black bg-amber-300 px-1.5 py-[1px] font-mono text-[8px] font-black uppercase tracking-wider text-slate-950 shadow-[2px_2px_0_#000]">
                        {locMeta.regionTag}
                    </span>

                    {/* Bouton Agrandir l'illustration du Lieu (Haut-Droite) */}
                    <button
                        type="button"
                        data-zoom-location={location.locationId}
                        onClick={(e) => {
                            e.stopPropagation();
                            onInspectLocation(location.locationId);
                        }}
                        title="Voir le décor Comics du lieu en grand"
                        className="absolute right-1.5 top-1.5 z-20 flex h-6 w-6 items-center justify-center rounded-md border border-black bg-black/80 text-amber-300 hover:bg-amber-300 hover:text-black transition cursor-pointer"
                    >
                        <Maximize2 className="h-3 w-3" />
                    </button>

                    {/* Nom du Lieu en typographie Comics */}
                    <div className="absolute inset-x-2 bottom-1 flex items-end justify-between gap-2">
                        <h3 className="truncate font-comic-display text-base sm:text-lg font-black uppercase tracking-wide text-white drop-shadow-[0_2px_3px_#000] leading-none">
                            {locMeta.name}
                        </h3>
                        <span
                            className={`shrink-0 rounded border border-black px-1.5 py-[1px] font-mono text-[8px] font-black uppercase shadow-[1px_1px_0_#000] ${locMeta.badgeClass}`}
                        >
                            {locMeta.shortBadge}
                        </span>
                    </div>
                </div>

                {/* Barre de Tug-of-War & Boucliers de Scores (Adversaire vs Toi) */}
                <div className="px-2.5 py-1.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                        {/* Score Adversaire */}
                        <div
                            title="Puissance totale adverse sur ce lieu"
                            className={`inline-flex min-w-[54px] items-center justify-center gap-1 rounded-lg border-2 border-black px-2 py-0.5 font-comic-display text-sm sm:text-base font-black shadow-[2px_2px_0_#000] ${
                                oppLeads
                                    ? 'bg-[#ec1d24] text-white'
                                    : 'bg-zinc-800 text-zinc-300'
                            }`}
                        >
                            {oppLeads && (
                                <Crown className="h-3.5 w-3.5 text-amber-200" />
                            )}
                            <span>{oppScore}</span>
                        </div>

                        {/* Jauge dynamique d'équilibre des forces sur ce lieu */}
                        <div className="flex-1 px-1">
                            <div className="h-2.5 w-full overflow-hidden rounded-full border border-black bg-zinc-800 flex">
                                <div
                                    style={{ width: `${100 - myRatioPct}%` }}
                                    className="h-full bg-gradient-to-r from-red-700 to-[#ec1d24] transition-all duration-500"
                                />
                                <div
                                    style={{ width: `${myRatioPct}%` }}
                                    className="h-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-all duration-500"
                                />
                            </div>
                        </div>

                        {/* Ton Score */}
                        <div
                            title="Ta puissance totale sur ce lieu"
                            className={`inline-flex min-w-[54px] items-center justify-center gap-1 rounded-lg border-2 border-black px-2 py-0.5 font-comic-display text-sm sm:text-base font-black shadow-[2px_2px_0_#000] ${
                                iLead
                                    ? 'bg-emerald-400 text-slate-950'
                                    : 'bg-zinc-800 text-zinc-300'
                            }`}
                        >
                            {iLead && (
                                <Crown className="h-3.5 w-3.5 text-slate-950" />
                            )}
                            <span>{myScore}</span>
                        </div>
                    </div>

                    <p className="line-clamp-2 text-center text-[10px] font-medium text-zinc-200 leading-tight">
                        {locMeta.ruleText}
                    </p>
                </div>
            </div>

            {/* ============================================================= */}
            {/* 3. ZONE DU JOUEUR (BAS DU LIEU — MAX 4 CARTES + EN ATTENTE)   */}
            {/* ============================================================= */}
            <div className="relative z-10 space-y-1">
                {isSelectionActive && !isTurnLocked && (
                    <div
                        className={`rounded-lg border-2 border-black px-2 py-0.5 text-center font-mono text-[10px] font-black uppercase shadow-[2px_2px_0_#000] ${
                            canDropSelectedHere
                                ? 'bg-emerald-400 text-slate-950'
                                : 'bg-red-950 text-red-200'
                        }`}
                    >
                        {canDropSelectedHere ? (
                            <span>▼ Déployer sur {locMeta.name} ▼</span>
                        ) : (
                            <span className="inline-flex items-center justify-center gap-1">
                                <Lock className="h-3 w-3 shrink-0" />
                                <span className="truncate">
                                    {dropRestrictionReason ||
                                        'Déploiement interdit'}
                                </span>
                            </span>
                        )}
                    </div>
                )}

                {/* Grille 2×2 des 4 emplacements alliés */}
                <div className="grid grid-cols-2 gap-1">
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
                                className="relative h-[56px] sm:h-[60px] w-full overflow-hidden rounded-xl border-2 border-dashed border-amber-300 bg-zinc-950 shadow-[0_0_18px_rgba(251,191,36,0.4)]"
                            >
                                <Image
                                    src={img}
                                    alt={staged.card.name}
                                    fill
                                    sizes="120px"
                                    unoptimized
                                    className="object-cover object-top opacity-55"
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/50" />

                                <div className="absolute left-1 top-1 rounded border border-black bg-amber-300 px-1.5 py-[1px] font-comic-display text-[10px] font-black text-slate-950 shadow-[1px_1px_0_#000]">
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
                                        className="absolute right-1 top-1 z-20 flex h-5 w-5 items-center justify-center rounded-full border border-black bg-[#ec1d24] text-white hover:brightness-110 shadow cursor-pointer"
                                    >
                                        <RotateCcw className="h-2.5 w-2.5" />
                                    </button>
                                )}

                                <div className="absolute inset-x-1 bottom-0.5 text-center">
                                    <span className="inline-block rounded-sm border border-black bg-amber-300 px-1 font-mono text-[7px] font-black uppercase text-slate-950">
                                        {isTurnLocked
                                            ? 'VERROUILLÉ'
                                            : `T${currentTurn} • CACHÉE`}
                                    </span>
                                    <p className="truncate font-comic-display text-[10px] font-black uppercase text-white drop-shadow leading-tight">
                                        {staged.card.name}
                                    </p>
                                </div>
                            </motion.div>
                        );
                    })}

                    {Array.from({ length: emptyMySlots }).map((_, i) => (
                        <div
                            key={`my-empty-${i}`}
                            className={`h-[56px] sm:h-[60px] w-full rounded-xl border transition backdrop-blur-[1px] ${
                                isSelectionActive &&
                                canDropSelectedHere &&
                                !isTurnLocked
                                    ? 'border-2 border-dashed border-emerald-300 bg-emerald-500/20'
                                    : 'border-white/20 bg-black/25'
                            }`}
                        />
                    ))}
                </div>

                {/* Ruban lumineux de Combo d'Équipe (+20 %) du Joueur */}
                <div className="flex min-h-[20px] flex-wrap items-center justify-center gap-1 pt-0.5">
                    {mySynergies.map((syn) => (
                        <span
                            key={syn.id}
                            className={`inline-flex items-center gap-1 rounded border-2 border-black px-2.5 py-0.5 font-mono text-[9px] font-black uppercase shadow-[2px_2px_0_#000] ${
                                syn.nullified
                                    ? 'bg-zinc-800 text-zinc-400 line-through'
                                    : 'bg-amber-300 text-slate-950'
                            }`}
                        >
                            <Sparkles className="h-2.5 w-2.5 text-[#ec1d24]" />
                            {syn.name}{' '}
                            {syn.nullified
                                ? '(Coupé)'
                                : `+20 % (+${mySynBonus})`}
                        </span>
                    ))}
                    {myBaxter > 0 && (
                        <span className="rounded border-2 border-black bg-cyan-300 px-2 py-0.5 font-mono text-[9px] font-black text-slate-950 shadow-[2px_2px_0_#000]">
                            Baxter +{myBaxter}
                        </span>
                    )}
                </div>
            </div>
        </div>
    );
}
