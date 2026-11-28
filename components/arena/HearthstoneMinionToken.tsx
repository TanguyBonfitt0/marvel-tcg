'use client';

import React from 'react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { resolveMarvelCardImage } from '@/lib/marvel-catalog';
import { KEYWORD_METADATA } from '@/services/card-battle-stats';
import { CARD_RARITY_THEME } from '@/components/cards/MarvelCard';
import {
    BattleCardProfile,
    BoardMinion,
    MarvelCard,
} from '@/types/tcg';
import {
    BookOpen,
    Eye,
    Flame,
    Heart,
    Lock,
    Shield,
    Sparkles,
    Swords,
    Zap,
} from 'lucide-react';

function KeywordMiniIcon({ keyword }: { keyword: BoardMinion['keyword'] }) {
    if (keyword === 'rempart') return <Shield className="h-3 w-3 text-sky-300" />;
    if (keyword === 'celerite') return <Zap className="h-3 w-3 text-emerald-300" />;
    if (keyword === 'deflagration') return <Flame className="h-3 w-3 text-purple-300" />;
    if (keyword === 'stratege') return <BookOpen className="h-3 w-3 text-cyan-300" />;
    return <Shield className="h-3 w-3 text-amber-300" />;
}

// ============================================================================
// 1. Carte en Main (Éventail inférieur du joueur)
// ============================================================================

export function HearthstoneHandCard({
    card,
    stats,
    canPlay,
    onPlay,
    onInspect,
}: {
    card: MarvelCard;
    stats: BattleCardProfile;
    canPlay: boolean;
    onPlay: () => void;
    onInspect: () => void;
}) {
    const img = resolveMarvelCardImage(card.id, card.image_url);
    const kw = KEYWORD_METADATA[stats.keyword];
    const theme = CARD_RARITY_THEME[card.rarity];

    return (
        <motion.div
            layout
            whileHover={canPlay ? { y: -16, scale: 1.06 } : { y: -4 }}
            transition={{ type: 'spring', stiffness: 360, damping: 24 }}
            onClick={() => {
                if (canPlay) onPlay();
            }}
            className={`group relative w-[106px] sm:w-[122px] shrink-0 overflow-hidden rounded-xl border-2 bg-zinc-950 select-none transition-shadow ${
                canPlay
                    ? 'border-emerald-400 shadow-[0_0_22px_rgba(16,185,129,0.65)] cursor-pointer'
                    : 'border-white/15 opacity-75 cursor-not-allowed'
            }`}
        >
            {/* Cristal de Coût d'Énergie (Haut-Gauche) */}
            <div
                className={`absolute left-1.5 top-1.5 z-20 flex h-7 w-7 items-center justify-center rounded-full border-2 font-comic-display text-sm font-black shadow-lg ${
                    canPlay
                        ? 'border-white bg-gradient-to-b from-sky-400 to-blue-700 text-white'
                        : 'border-zinc-500 bg-zinc-900 text-zinc-400'
                }`}
            >
                {stats.cost}
            </div>

            {/* Bouton zoom 3D (Haut-Droite) */}
            <button
                type="button"
                onClick={(e) => {
                    e.stopPropagation();
                    onInspect();
                }}
                title="Voir la carte en détail"
                className="absolute right-1.5 top-1.5 z-20 flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-zinc-300 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
            >
                <Eye className="h-3 w-3" />
            </button>

            <div className="relative aspect-[3/3.6] w-full overflow-hidden">
                <Image
                    src={img}
                    alt={card.name}
                    fill
                    sizes="140px"
                    unoptimized
                    className="object-cover object-top"
                />
                <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black via-black/75 to-transparent" />

                {/* Nom + Mot-clé */}
                <div className="absolute inset-x-1.5 bottom-7 text-center">
                    <p className="truncate font-comic-display text-xs font-black uppercase text-white leading-tight">
                        {card.name}
                    </p>
                    <span
                        title={kw.fullDesc}
                        className={`mt-0.5 inline-flex items-center gap-1 rounded border px-1.5 py-[1px] font-mono text-[8px] font-bold uppercase ${kw.badgeClass}`}
                    >
                        <KeywordMiniIcon keyword={stats.keyword} />
                        {kw.label}
                        {stats.keyword === 'deflagration'
                            ? ` (${stats.deflagrationDamage})`
                            : ''}
                    </span>
                </div>

                {/* Gemmes ATK (Bas-Gauche) & HP (Bas-Droite) style Hearthstone */}
                <div className="absolute inset-x-1.5 bottom-1 flex items-center justify-between">
                    <div className="flex h-6 min-w-[26px] items-center justify-center gap-0.5 rounded-full border border-amber-200/80 bg-gradient-to-b from-amber-400 to-amber-700 px-1.5 font-comic-display text-xs font-black text-slate-950 shadow">
                        <Swords className="h-2.5 w-2.5" />
                        <span>{stats.atk}</span>
                    </div>

                    <span
                        className={`rounded border px-1 font-mono text-[7px] font-bold uppercase ${theme.badgeClass}`}
                    >
                        {theme.label.slice(0, 4)}
                    </span>

                    <div className="flex h-6 min-w-[26px] items-center justify-center gap-0.5 rounded-full border border-red-200/80 bg-gradient-to-b from-[#ec1d24] to-red-900 px-1.5 font-comic-display text-xs font-black text-white shadow">
                        <Heart className="h-2.5 w-2.5" />
                        <span>{stats.hp}</span>
                    </div>
                </div>
            </div>
        </motion.div>
    );
}

// ============================================================================
// 2. Serviteur Posé sur le Plateau Battleworld (Max 5 par camp)
// ============================================================================

export function HearthstoneBoardToken({
    minion,
    isFriendly,
    isReadyHalo,
    isSelectedAttacker,
    isValidAttackTarget,
    isBlockedByRempart,
    floatingDelta,
    onClick,
    onInspect,
}: {
    minion: BoardMinion;
    isFriendly: boolean;
    isReadyHalo: boolean;
    isSelectedAttacker: boolean;
    isValidAttackTarget: boolean;
    isBlockedByRempart: boolean;
    floatingDelta?: string | null;
    onClick: () => void;
    onInspect: () => void;
}) {
    const img = resolveMarvelCardImage(minion.card.id, minion.card.image_url);
    const kw = KEYWORD_METADATA[minion.keyword];
    const isRempart = minion.keyword === 'rempart';

    const atkBoosted = minion.effectiveAtk > minion.baseAtk;
    const hpDamaged = minion.currentHp < minion.maxHp;
    const hpBoosted = !hpDamaged && minion.maxHp > minion.baseHp;

    return (
        <motion.div
            layout
            initial={{ opacity: 0, scale: 0.6, y: isFriendly ? 24 : -24 }}
            animate={{
                opacity: 1,
                scale: isSelectedAttacker ? 1.09 : 1,
                y: isSelectedAttacker ? -10 : 0,
            }}
            exit={{ opacity: 0, scale: 0.35 }}
            transition={{ type: 'spring', stiffness: 340, damping: 22 }}
            onClick={onClick}
            className="group relative flex flex-col items-center select-none"
        >
            {/* Popup flottant de dégâts / effet */}
            {floatingDelta && (
                <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.7 }}
                    animate={{ opacity: 1, y: -24, scale: 1.15 }}
                    className="pointer-events-none absolute -top-6 z-40 whitespace-nowrap rounded-lg border-2 border-yellow-200 bg-[#ec1d24] px-2.5 py-0.5 font-comic-display text-base font-black italic text-white shadow-xl"
                >
                    {floatingDelta}
                </motion.div>
            )}

            {/* Badge supérieur Rempart (Provocation) */}
            {isRempart && (
                <div className="z-20 -mb-2 flex items-center gap-1 rounded-full border-2 border-sky-200 bg-sky-900 px-2.5 py-0.5 font-mono text-[8px] font-black uppercase tracking-wider text-sky-100 shadow-lg">
                    <Shield className="h-2.5 w-2.5 text-sky-300" />
                    <span>REMPART</span>
                </div>
            )}

            {/* Jeton médaillon du serviteur sur le plateau */}
            <div
                className={`relative h-[126px] w-[100px] sm:h-[144px] sm:w-[114px] overflow-hidden transition-all ${
                    isRempart ? 'rounded-t-3xl rounded-b-xl border-[3px]' : 'rounded-2xl border-2'
                } bg-zinc-950 ${
                    isSelectedAttacker
                        ? 'border-amber-300 ring-4 ring-amber-400/75 shadow-[0_0_32px_#fbbf24] cursor-pointer'
                        : isReadyHalo
                        ? 'border-emerald-400 ring-2 ring-emerald-400/80 shadow-[0_0_26px_rgba(16,185,129,0.85)] cursor-pointer hover:-translate-y-1'
                        : isValidAttackTarget
                        ? 'border-[#ec1d24] ring-2 ring-[#ec1d24]/85 shadow-[0_0_26px_rgba(236,29,36,0.8)] cursor-crosshair hover:scale-105'
                        : isRempart
                        ? 'border-sky-300/85 shadow-[0_10px_24px_rgba(56,189,248,0.4)]'
                        : 'border-white/25 shadow-lg'
                }`}
            >
                <Image
                    src={img}
                    alt={minion.card.name}
                    fill
                    sizes="130px"
                    unoptimized
                    className="object-cover object-top"
                />

                {/* Dôme doré translucide si Armure (bloque le 1er coup) est active */}
                {minion.hasArmor && (
                    <div
                        title="Armure active : bloque intégralement le prochain coup"
                        className={`pointer-events-none absolute inset-0 z-10 ${
                            isRempart
                                ? 'rounded-t-3xl rounded-b-xl'
                                : 'rounded-2xl'
                        } border-2 border-amber-300/90 bg-gradient-to-tr from-amber-400/25 via-yellow-200/15 to-amber-300/35 shadow-[inset_0_0_22px_rgba(251,191,36,0.65)]`}
                    />
                )}

                {/* Voile de blocage visuel si protégé par un autre serviteur Rempart */}
                {isBlockedByRempart && (
                    <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/70 backdrop-blur-[1px] px-1 text-center">
                        <Lock className="h-4 w-4 text-sky-300 mb-0.5" />
                        <span className="font-mono text-[8px] font-bold uppercase text-sky-200 leading-tight">
                            Protégé par Rempart
                        </span>
                    </div>
                )}

                {/* Indicateur Synergie de plateau active (+ATK / +PV) */}
                {minion.synergyIds.length > 0 && (
                    <div
                        title="Bonus d'Entente actif sur le plateau !"
                        className="absolute left-1.5 top-1.5 z-20 flex items-center gap-0.5 rounded-full border border-purple-300/70 bg-purple-900/90 px-1.5 py-0.5 font-mono text-[8px] font-black text-purple-100 shadow"
                    >
                        <Sparkles className="h-2.5 w-2.5 text-amber-300" />
                        <span>SYN</span>
                    </div>
                )}

                {/* Inspection 3D */}
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        onInspect();
                    }}
                    title="Inspecter"
                    className="absolute right-1.5 top-1.5 z-20 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-zinc-300 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                >
                    <Eye className="h-3 w-3" />
                </button>

                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black via-black/75 to-transparent" />

                {/* Bandeau Nom + Mot-clé */}
                <div className="absolute inset-x-1 bottom-7 z-20 text-center">
                    <p className="truncate font-comic-display text-[11px] sm:text-xs font-black uppercase text-white leading-none">
                        {minion.card.name}
                    </p>
                    <span
                        title={kw.fullDesc}
                        className="mt-0.5 inline-flex items-center gap-0.5 font-mono text-[8px] font-bold text-zinc-300"
                    >
                        <KeywordMiniIcon keyword={minion.keyword} />
                        {minion.hasArmor ? 'Armure active' : kw.label}
                    </span>
                </div>

                {/* Gemmes ATK & PV en bas du jeton (codes couleurs Hearthstone : vert = boosté, rouge = blessé) */}
                <div className="absolute inset-x-1.5 bottom-1 z-20 flex items-center justify-between">
                    <div className="flex h-6 min-w-[28px] items-center justify-center gap-0.5 rounded-full border border-amber-200 bg-gradient-to-b from-amber-400 to-amber-700 px-1.5 font-comic-display text-xs sm:text-sm font-black shadow">
                        <Swords className="h-2.5 w-2.5 text-slate-950" />
                        <span
                            className={
                                atkBoosted
                                    ? 'text-emerald-950 underline'
                                    : 'text-slate-950'
                            }
                        >
                            {minion.effectiveAtk}
                        </span>
                    </div>

                    {!minion.canAttack && isFriendly && (
                        <span
                            title="En récupération ce tour-ci"
                            className="font-mono text-[9px] font-bold text-zinc-400"
                        >
                            zZz
                        </span>
                    )}

                    <div
                        className={`flex h-6 min-w-[28px] items-center justify-center gap-0.5 rounded-full border px-1.5 font-comic-display text-xs sm:text-sm font-black shadow ${
                            hpDamaged
                                ? 'border-yellow-200 bg-red-950 text-red-300'
                                : hpBoosted
                                ? 'border-emerald-200 bg-emerald-700 text-white'
                                : 'border-red-200 bg-gradient-to-b from-[#ec1d24] to-red-900 text-white'
                        }`}
                    >
                        <Heart className="h-2.5 w-2.5" />
                        <span>{minion.currentHp}</span>
                    </div>
                </div>
            </div>
        </motion.div>
    );
}
