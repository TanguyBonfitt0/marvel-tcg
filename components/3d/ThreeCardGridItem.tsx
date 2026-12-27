'use client';

import React, { useEffect, useId, useRef } from 'react';
import { MarvelCard as MarvelCardType } from '@/types/tcg';
import { normalizeCardRarity } from '@/lib/marvel-catalog';
import { RECYCLE_VALUES } from '@/services/tcg-config';
import {
    Card3DRegistration,
    getSharedCard3DEngine,
} from '@/components/3d/SharedCard3DEngine';
import { Coins, Recycle } from 'lucide-react';

interface ThreeCardGridItemProps {
    card: MarvelCardType;
    quantity?: number;
    isNew?: boolean;
    onRecycleOne?: (cardId: number) => void;
    recycling?: boolean;
    onSelect?: (card: MarvelCardType) => void;
    onFallback?: () => void;
}

export const ThreeCardGridItem = React.memo(function ThreeCardGridItem({
    card,
    quantity,
    isNew = false,
    onRecycleOne,
    recycling = false,
    onSelect,
    onFallback,
}: ThreeCardGridItemProps) {
    const reactId = useId();
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const regRef = useRef<Card3DRegistration | null>(null);

    const normalizedRarity = normalizeCardRarity(card.rarity, card);
    const recycleGain = RECYCLE_VALUES[normalizedRarity];

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const engine = getSharedCard3DEngine();
        const reg: Card3DRegistration = {
            id: `${reactId}-${card.card_type ?? 'character'}-${card.id}`,
            canvas,
            card,
            quantity,
            isNew,
            visible: true,
            hoverX: 0,
            hoverY: 0,
            isHovered: false,
            curRx: 0,
            curRy: 0,
            phase: ((card.id * 1.37) % (Math.PI * 2)),
        };
        regRef.current = reg;

        const ok = engine.register(reg);
        if (!ok) {
            onFallback?.();
            return;
        }

        const obs = new IntersectionObserver(
            (entries) => {
                reg.visible = entries[0]?.isIntersecting ?? true;
            },
            { rootMargin: '120px 0px', threshold: 0.01 }
        );
        obs.observe(canvas);

        return () => {
            obs.disconnect();
            engine.unregister(reg.id);
            regRef.current = null;
        };
    }, [reactId, card, quantity, isNew, onFallback]);

    function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
        if (e.pointerType !== 'mouse' || !regRef.current) return;
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
        regRef.current.isHovered = true;
        regRef.current.hoverX = Math.max(-1, Math.min(1, nx));
        regRef.current.hoverY = Math.max(-1, Math.min(1, ny));
    }

    function handlePointerLeave() {
        if (!regRef.current) return;
        regRef.current.isHovered = false;
        regRef.current.hoverX = 0;
        regRef.current.hoverY = 0;
    }

    return (
        <div className="card-virtualized relative flex flex-col items-center select-none">
            <div
                onPointerMove={handlePointerMove}
                onPointerLeave={handlePointerLeave}
                onClick={() => onSelect?.(card)}
                className={`relative w-full aspect-[340/490] ${
                    onSelect ? 'cursor-pointer' : ''
                }`}
            >
                <canvas
                    ref={canvasRef}
                    width={340}
                    height={490}
                    className="h-full w-full block"
                />
            </div>

            {typeof quantity === 'number' && quantity > 1 && onRecycleOne && (
                <button
                    type="button"
                    disabled={recycling}
                    onClick={(e) => {
                        e.stopPropagation();
                        onRecycleOne(card.id);
                    }}
                    className="mt-1.5 w-full flex items-center justify-between rounded-lg border-2 border-black bg-[#facc15] hover:bg-amber-300 disabled:opacity-50 px-2.5 py-1.5 text-[11px] font-extrabold text-zinc-950 shadow-[2px_2px_0_#000] transition cursor-pointer"
                >
                    <span className="inline-flex items-center gap-1">
                        <Recycle className="w-3.5 h-3.5" />
                        Forger 1 doublon
                    </span>
                    <span className="inline-flex items-center gap-0.5 font-mono text-[10px] font-black">
                        <Coins className="w-3 h-3" />+{recycleGain}
                    </span>
                </button>
            )}
        </div>
    );
});
