'use client';

import React, { useMemo, useState } from 'react';
import { CardRarity, MarvelCard as MarvelCardType } from '@/types/tcg';
import {
    normalizeCardRarity,
    resolveMarvelCardImage,
} from '@/lib/marvel-catalog';
import { RARITY_METADATA } from '@/services/tcg-config';
import { PlayerAvatar } from '@/components/profile/PlayerAvatar';
import { Check, Search, Trash2, X } from 'lucide-react';

interface AvatarCardPickerModalProps {
    isOpen: boolean;
    username: string;
    currentAvatarCardId: number | null;
    ownedCards: MarvelCardType[];
    saving?: boolean;
    onClose: () => void;
    onSelect: (cardId: number | null) => void;
}

const RARITY_FILTERS: Array<{ id: 'all' | CardRarity; label: string }> = [
    { id: 'all', label: 'Toutes' },
    { id: 'mythic', label: 'Mythique' },
    { id: 'legendary', label: 'Légendaire' },
    { id: 'epic', label: 'Épique' },
    { id: 'rare', label: 'Rare' },
    { id: 'common', label: 'Commune' },
];

const RARITY_ORDER: Record<CardRarity, number> = {
    mythic: 0,
    legendary: 1,
    epic: 2,
    rare: 3,
    common: 4,
};

export function AvatarCardPickerModal({
    isOpen,
    username,
    currentAvatarCardId,
    ownedCards,
    saving = false,
    onClose,
    onSelect,
}: AvatarCardPickerModalProps) {
    const [search, setSearch] = useState('');
    const [rarityFilter, setRarityFilter] = useState<'all' | CardRarity>('all');
    const [selectedId, setSelectedId] = useState<number | null>(
        currentAvatarCardId
    );

    const cardById = useMemo(() => {
        const m = new Map<number, MarvelCardType>();
        for (const c of ownedCards) m.set(c.id, c);
        return m;
    }, [ownedCards]);

    const filteredCards = useMemo(() => {
        const q = search.trim().toLowerCase();
        return ownedCards
            .filter((card) => {
                const r = normalizeCardRarity(card.rarity, card);
                if (rarityFilter !== 'all' && r !== rarityFilter) return false;
                if (q) {
                    const matchName = card.name.toLowerCase().includes(q);
                    const matchFull = (card.full_name || '')
                        .toLowerCase()
                        .includes(q);
                    if (!matchName && !matchFull) return false;
                }
                return true;
            })
            .sort((a, b) => {
                const ra = RARITY_ORDER[normalizeCardRarity(a.rarity, a)];
                const rb = RARITY_ORDER[normalizeCardRarity(b.rarity, b)];
                if (ra !== rb) return ra - rb;
                return a.name.localeCompare(b.name, 'fr');
            });
    }, [ownedCards, search, rarityFilter]);

    if (!isOpen) return null;

    const selectedCard = selectedId ? cardById.get(selectedId) ?? null : null;

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label="Choisir une photo de profil"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5 backdrop-blur-sm"
            onClick={onClose}
        >
            <div
                onClick={(e) => e.stopPropagation()}
                className="relative flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border-2 border-black bg-[#0b0f19] shadow-[8px_8px_0_#000]"
            >
                <div className="h-[3px] w-full bg-gradient-to-r from-[#b91c1c] via-[#ec1d24] to-[#facc15]" />

                {/* En-tête */}
                <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                        <PlayerAvatar
                            username={username}
                            avatarCard={selectedCard}
                            size="md"
                        />
                        <div className="min-w-0">
                            <h2 className="font-comic-display italic text-xl font-black uppercase tracking-wide text-white">
                                Choisir ta Photo de Profil
                            </h2>
                            <p className="text-xs text-zinc-400 truncate">
                                {selectedCard
                                    ? `Sélectionnée : ${selectedCard.name}`
                                    : 'Sélectionne une carte débloquée de ton album'}
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Fermer"
                        className="rounded-lg border border-white/15 bg-white/[0.05] p-2 text-zinc-300 hover:bg-white/[0.12] hover:text-white transition cursor-pointer"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {/* Filtres */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-black/30 px-5 py-3">
                    <div className="relative flex-1 min-w-[180px]">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Rechercher un héros ou vilain…"
                            className="w-full rounded-xl border border-white/15 bg-black/60 py-2 pl-9 pr-3 text-xs text-white placeholder-zinc-500 focus:border-[#facc15] focus:outline-none"
                        />
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                        {RARITY_FILTERS.map((rf) => (
                            <button
                                key={rf.id}
                                type="button"
                                onClick={() => setRarityFilter(rf.id)}
                                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                                    rarityFilter === rf.id
                                        ? 'border border-black bg-[#ec1d24] text-white shadow-[2px_2px_0_#000]'
                                        : 'border border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.1]'
                                }`}
                            >
                                {rf.label}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Grille des cartes débloquées */}
                <div className="flex-1 overflow-y-auto p-5">
                    {ownedCards.length === 0 ? (
                        <div className="py-12 text-center text-sm text-zinc-400">
                            Ouvre ton premier booster pour débloquer des cartes
                            et choisir ta photo de profil !
                        </div>
                    ) : filteredCards.length === 0 ? (
                        <div className="py-12 text-center text-sm text-zinc-400">
                            Aucune carte débloquée ne correspond à ta recherche.
                        </div>
                    ) : (
                        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
                            {filteredCards.map((card) => {
                                const isSelected = selectedId === card.id;
                                const r = normalizeCardRarity(card.rarity, card);
                                const imgUrl = resolveMarvelCardImage(
                                    card.id,
                                    card.image_url
                                );
                                return (
                                    <button
                                        key={card.id}
                                        type="button"
                                        onClick={() => setSelectedId(card.id)}
                                        className={`group relative flex flex-col items-center rounded-xl border-2 p-2 text-center transition cursor-pointer ${
                                            isSelected
                                                ? 'border-[#facc15] bg-[#facc15]/12 shadow-[3px_3px_0_#000]'
                                                : 'border-white/10 bg-white/[0.03] hover:border-white/30 hover:bg-white/[0.07]'
                                        }`}
                                    >
                                        <div className="relative h-20 w-20 overflow-hidden rounded-xl border border-black bg-zinc-900">
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img
                                                src={imgUrl}
                                                alt={card.name}
                                                className="h-full w-full object-cover object-top transition-transform duration-200 group-hover:scale-105"
                                                loading="lazy"
                                            />
                                            {isSelected && (
                                                <div className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full border border-black bg-[#facc15] text-zinc-950">
                                                    <Check className="h-3 w-3 stroke-[3]" />
                                                </div>
                                            )}
                                        </div>
                                        <span className="mt-1.5 w-full truncate text-[11px] font-bold text-white">
                                            {card.name}
                                        </span>
                                        <span
                                            className={`font-mono text-[9px] font-bold uppercase ${RARITY_METADATA[r].colorText}`}
                                        >
                                            {RARITY_METADATA[r].label}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Pied de modale */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-black/40 px-5 py-3.5">
                    <button
                        type="button"
                        disabled={saving || selectedId === null}
                        onClick={() => setSelectedId(null)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] hover:bg-red-500/15 hover:border-red-400/40 px-3 py-2 text-xs font-semibold text-zinc-300 hover:text-red-200 disabled:opacity-40 transition cursor-pointer"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                        Retirer la photo
                    </button>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-xl border border-white/15 bg-white/[0.04] hover:bg-white/[0.1] px-4 py-2 text-xs font-bold text-zinc-300 transition cursor-pointer"
                        >
                            Annuler
                        </button>
                        <button
                            type="button"
                            disabled={saving}
                            onClick={() => onSelect(selectedId)}
                            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-black bg-[#facc15] hover:bg-amber-300 px-5 py-2 font-comic-display text-sm font-black uppercase tracking-wider text-zinc-950 shadow-[3px_3px_0_#000] disabled:opacity-50 transition cursor-pointer"
                        >
                            <Check className="h-4 w-4" />
                            {saving ? 'Enregistrement…' : 'Valider la PP'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
