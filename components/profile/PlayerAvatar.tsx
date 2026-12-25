'use client';

import React from 'react';
import { CardRarity, MarvelCard as MarvelCardType } from '@/types/tcg';
import {
    normalizeCardRarity,
    resolveMarvelCardImage,
} from '@/lib/marvel-catalog';
import { Camera } from 'lucide-react';

interface PlayerAvatarProps {
    username: string;
    avatarCard?: MarvelCardType | null;
    size?: 'sm' | 'md' | 'lg' | 'xl';
    onClick?: () => void;
    editable?: boolean;
    className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg' | 'xl', string> = {
    sm: 'h-10 w-10 rounded-xl text-sm',
    md: 'h-12 w-12 rounded-xl text-base',
    lg: 'h-16 w-16 rounded-2xl text-xl',
    xl: 'h-20 w-20 sm:h-24 sm:w-24 rounded-2xl text-2xl sm:text-3xl',
};

const RARITY_RING_CLASSES: Record<CardRarity, string> = {
    common: 'border-slate-400/70 shadow-[3px_3px_0_#000]',
    rare: 'border-sky-400 shadow-[3px_3px_0_#000,0_0_16px_rgba(56,189,248,0.3)]',
    epic: 'border-purple-400 shadow-[3px_3px_0_#000,0_0_18px_rgba(168,85,247,0.35)]',
    legendary:
        'border-[#facc15] shadow-[3px_3px_0_#000,0_0_20px_rgba(250,204,21,0.4)]',
    mythic: 'border-[#ec1d24] ring-2 ring-[#facc15]/70 shadow-[3px_3px_0_#000,0_0_24px_rgba(236,29,36,0.5)]',
};

export function PlayerAvatar({
    username,
    avatarCard,
    size = 'md',
    onClick,
    editable = false,
    className = '',
}: PlayerAvatarProps) {
    const rarity = avatarCard
        ? normalizeCardRarity(avatarCard.rarity, avatarCard)
        : null;
    const imgSrc = avatarCard
        ? resolveMarvelCardImage(avatarCard.id, avatarCard.image_url)
        : null;
    const initial = (username || 'A').trim().charAt(0).toUpperCase() || 'A';

    const ringClass = rarity
        ? RARITY_RING_CLASSES[rarity]
        : 'border-black bg-gradient-to-br from-[#ec1d24] to-[#b91c1c] shadow-[3px_3px_0_#000]';

    const inner = (
        <div
            className={`relative overflow-hidden border-2 shrink-0 flex items-center justify-center bg-[#0d1220] ${SIZE_CLASSES[size]} ${ringClass} ${
                onClick ? 'group cursor-pointer' : ''
            } ${className}`}
        >
            {imgSrc ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                    src={imgSrc}
                    alt={avatarCard?.name || username}
                    className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                    loading="lazy"
                />
            ) : (
                <span className="font-comic-display font-black text-white select-none">
                    {initial}
                </span>
            )}

            {editable && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Camera className="h-5 w-5 text-[#facc15]" />
                </div>
            )}
        </div>
    );

    if (onClick) {
        return (
            <button
                type="button"
                onClick={onClick}
                title={
                    editable
                        ? 'Changer ma photo de profil'
                        : avatarCard?.name || username
                }
                className="focus:outline-none shrink-0"
            >
                {inner}
            </button>
        );
    }

    return inner;
}
