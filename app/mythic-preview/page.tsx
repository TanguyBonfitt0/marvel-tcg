'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { Navbar } from '@/components/ui/Navbar';
import { MarvelCard } from '@/components/cards/MarvelCard';
import { getCatalogCardsCached } from '@/lib/client-cache';
import { normalizeCardRarity, normalizeMarvelCard } from '@/lib/marvel-catalog';
import { MarvelCard as MarvelCardType } from '@/types/tcg';

const CardDetailModal = dynamic(
    () =>
        import('@/components/cards/CardDetailModal').then(
            (m) => m.CardDetailModal
        ),
    { ssr: false }
);

const FALLBACK_MYTHICS: MarvelCardType[] = [
    {
        id: 36,
        name: 'Beyonder',
        full_name: 'Beyonder',
        image_url:
            'https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/images/lg/80-beyonder.jpg',
        alignment: 'neutral',
        intelligence: 100,
        strength: 100,
        speed: 100,
        durability: 100,
        power: 100,
        combat: 84,
        rarity: 'mythic',
    },
    {
        id: 120,
        name: 'Dormammu',
        full_name: 'Dormammu',
        image_url:
            'https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/images/lg/232-dormammu.jpg',
        alignment: 'bad',
        intelligence: 88,
        strength: 95,
        speed: 83,
        durability: 100,
        power: 100,
        combat: 80,
        rarity: 'mythic',
    },
    {
        id: 180,
        name: 'Hyperion',
        full_name: 'Marcus Milton',
        image_url:
            'https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/images/lg/338-hyperion.jpg',
        alignment: 'good',
        intelligence: 75,
        strength: 100,
        speed: 100,
        durability: 100,
        power: 100,
        combat: 75,
        rarity: 'mythic',
    },
    {
        id: 256,
        name: 'Nova',
        full_name: 'Richard Rider',
        image_url:
            'https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/images/lg/496-nova.jpg',
        alignment: 'good',
        intelligence: 100,
        strength: 85,
        speed: 75,
        durability: 100,
        power: 100,
        combat: 85,
        rarity: 'mythic',
    },
    {
        id: 260,
        name: 'One-Above-All',
        full_name: 'One-Above-All',
        image_url:
            'https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/images/lg/503-one-above-all.jpg',
        alignment: 'good',
        intelligence: 100,
        strength: 100,
        speed: 100,
        durability: 100,
        power: 100,
        combat: 100,
        rarity: 'mythic',
    },
    {
        id: 265,
        name: 'Phoenix',
        full_name: 'Jean Grey',
        image_url:
            'https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/images/lg/517-phoenix.jpg',
        alignment: 'good',
        intelligence: 100,
        strength: 100,
        speed: 83,
        durability: 100,
        power: 100,
        combat: 80,
        rarity: 'mythic',
    },
    {
        id: 326,
        name: 'Stardust',
        full_name: 'Stardust',
        image_url:
            'https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/images/lg/631-stardust.jpg',
        alignment: 'good',
        intelligence: 88,
        strength: 85,
        speed: 100,
        durability: 100,
        power: 100,
        combat: 85,
        rarity: 'mythic',
    },
    {
        id: 335,
        name: 'Thor (God Of Thunder)',
        full_name: 'Thor Odinson',
        image_url:
            'https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/images/lg/659-thor.jpg',
        alignment: 'good',
        intelligence: 69,
        strength: 100,
        speed: 83,
        durability: 100,
        power: 100,
        combat: 100,
        rarity: 'mythic',
    },
    {
        id: 388,
        name: 'God Emperor Doom',
        full_name: 'Victor von Doom',
        image_url: '/cards-extra/726.jpg',
        alignment: 'bad',
        intelligence: 100,
        strength: 100,
        speed: 90,
        durability: 100,
        power: 100,
        combat: 95,
        rarity: 'mythic',
    },
    {
        id: 389,
        name: 'Knull',
        full_name: 'Knull',
        image_url: '/cards-extra/727.jpg',
        alignment: 'bad',
        intelligence: 90,
        strength: 100,
        speed: 85,
        durability: 100,
        power: 100,
        combat: 95,
        rarity: 'mythic',
    },
    {
        id: 397,
        name: 'Gorr the God Butcher',
        full_name: 'Gorr',
        image_url: '/cards-extra/735.jpg',
        alignment: 'bad',
        intelligence: 80,
        strength: 100,
        speed: 90,
        durability: 100,
        power: 100,
        combat: 95,
        rarity: 'mythic',
    },
    {
        id: 398,
        name: 'The One Below All',
        full_name: 'The One Below All',
        image_url: '/cards-extra/736.jpg',
        alignment: 'bad',
        intelligence: 100,
        strength: 100,
        speed: 100,
        durability: 100,
        power: 100,
        combat: 95,
        rarity: 'mythic',
    },
    {
        id: 405,
        name: 'Cyclops (Phoenix Force)',
        full_name: 'Scott Summers',
        image_url: '/cards-extra/743.jpg',
        alignment: 'good',
        intelligence: 85,
        strength: 95,
        speed: 90,
        durability: 95,
        power: 100,
        combat: 90,
        rarity: 'mythic',
    },
    {
        id: 414,
        name: 'Loki (God of Stories)',
        full_name: 'Loki Laufeyson',
        image_url: '/cards-extra/752.jpg',
        alignment: 'neutral',
        intelligence: 100,
        strength: 85,
        speed: 90,
        durability: 95,
        power: 100,
        combat: 85,
        rarity: 'mythic',
    },
    {
        id: 415,
        name: 'TOBA Hulk',
        full_name: 'Bruce Banner',
        image_url: '/cards-extra/753.jpg',
        alignment: 'bad',
        intelligence: 85,
        strength: 100,
        speed: 90,
        durability: 100,
        power: 100,
        combat: 95,
        rarity: 'mythic',
    },
    {
        id: 416,
        name: 'Cosmic Spider-Man',
        full_name: 'Peter Parker',
        image_url: '/cards-extra/754.jpg',
        alignment: 'good',
        intelligence: 95,
        strength: 100,
        speed: 95,
        durability: 95,
        power: 100,
        combat: 90,
        rarity: 'mythic',
    },
    {
        id: 419,
        name: 'Magus',
        full_name: 'Adam Warlock',
        image_url: '/cards-extra/757.jpg',
        alignment: 'bad',
        intelligence: 95,
        strength: 90,
        speed: 90,
        durability: 95,
        power: 100,
        combat: 90,
        rarity: 'mythic',
    },
    {
        id: 420,
        name: 'Loki (All-Black Necrosword)',
        full_name: 'Loki Laufeyson',
        image_url: '/cards-extra/758.jpg',
        alignment: 'bad',
        intelligence: 95,
        strength: 95,
        speed: 90,
        durability: 95,
        power: 100,
        combat: 90,
        rarity: 'mythic',
    },
    {
        id: 438,
        name: 'Magik (Phoenix Force)',
        full_name: 'Illyana Rasputin',
        image_url: '/cards-extra/776.jpg',
        alignment: 'good',
        intelligence: 85,
        strength: 90,
        speed: 90,
        durability: 95,
        power: 100,
        combat: 90,
        rarity: 'mythic',
    },
    {
        id: 439,
        name: 'Thor (Herald of Thunder)',
        full_name: 'Thor Odinson',
        image_url: '/cards-extra/777.jpg',
        alignment: 'good',
        intelligence: 85,
        strength: 100,
        speed: 95,
        durability: 100,
        power: 100,
        combat: 100,
        rarity: 'mythic',
    },
];

export default function MythicPreviewPage() {
    const [mythics, setMythics] = useState<MarvelCardType[]>(FALLBACK_MYTHICS);
    const [inspected, setInspected] = useState<MarvelCardType | null>(null);

    useEffect(() => {
        let cancelled = false;
        getCatalogCardsCached()
            .then((cards) => {
                if (cancelled || !cards || cards.length === 0) return;
                const liveMythics = cards
                    .map((c) => normalizeMarvelCard(c))
                    .filter((c) => normalizeCardRarity(c.rarity, c) === 'mythic');
                if (liveMythics.length >= 10) {
                    setMythics(liveMythics);
                }
            })
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, []);

    return (
        <div className="min-h-screen bg-[#07090f] text-zinc-100 pb-20 md:pb-12">
            <Navbar isLoggedIn={false} />

            <main className="mx-auto max-w-7xl px-4 py-8 space-y-6">
                <div className="rounded-2xl surface-comic-panel p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <span className="comics-brick rounded-[3px] px-2 py-0.5 text-[10px]">
                            GALERIE DE VALIDATION
                        </span>
                        <h1 className="mt-2 font-comic-display italic text-3xl font-black text-white">
                            TOUTES LES MYTHIQUES ({mythics.length})
                        </h1>
                        <p className="text-xs text-zinc-400">
                            Clique sur une carte pour l&apos;examiner à 360° et
                            note les numéros #ID à garder ou à retravailler.
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
                    {mythics.map((card) => (
                        <div key={card.id} className="space-y-2">
                            <MarvelCard
                                card={card}
                                quantity={1}
                                onSelect={(c) => setInspected(c)}
                            />
                            <div className="text-center font-mono text-xs font-bold text-zinc-300">
                                <span className="text-[#facc15]">
                                    #{card.id}
                                </span>{' '}
                                — {card.name}
                            </div>
                        </div>
                    ))}
                </div>
            </main>

            {inspected && (
                <CardDetailModal
                    card={inspected}
                    quantity={1}
                    onClose={() => setInspected(null)}
                />
            )}
        </div>
    );
}
