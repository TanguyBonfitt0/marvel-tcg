'use client';

import React, { useEffect, useId, useRef } from 'react';
import { PackType } from '@/types/tcg';
import {
    Booster3DRegistration,
    getSharedBooster3DEngine,
} from '@/components/3d/SharedBooster3DEngine';

interface ThreeBoosterCanvasProps {
    packType: PackType;
    flipped?: boolean;
    hideTopSeal?: boolean;
    size?: 'md' | 'lg';
    onClickPack?: () => void;
    onFallback?: () => void;
}

const PACK_PHASE: Record<PackType, number> = {
    free: 0.2,
    standard: 1.4,
    buildings: 2.6,
    elite: 3.8,
    cosmic: 5.0,
};

export const ThreeBoosterCanvas = React.memo(function ThreeBoosterCanvas({
    packType,
    flipped = false,
    hideTopSeal = false,
    size = 'md',
    onClickPack,
    onFallback,
}: ThreeBoosterCanvasProps) {
    const reactId = useId();
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const regRef = useRef<Booster3DRegistration | null>(null);
    const onClickRef = useRef(onClickPack);
    const dragStateRef = useRef({
        active: false,
        moved: false,
        lastX: 0,
        lastY: 0,
    });

    useEffect(() => {
        onClickRef.current = onClickPack;
    }, [onClickPack]);

    useEffect(() => {
        if (regRef.current) {
            regRef.current.flipped = flipped;
            regRef.current.hideTopSeal = hideTopSeal;
        }
    }, [flipped, hideTopSeal]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const engine = getSharedBooster3DEngine();
        const reg: Booster3DRegistration = {
            id: `${reactId}-${packType}`,
            canvas,
            ctx2d: canvas.getContext('2d'),
            packType,
            flipped,
            hideTopSeal,
            visible: true,
            isDragging: false,
            isHovered: false,
            hoverX: 0,
            hoverY: 0,
            dragRotY: 0,
            dragRotX: 0,
            curRotY: flipped ? Math.PI : 0,
            curRotX: 0,
            phase: PACK_PHASE[packType] ?? 0,
        };
        regRef.current = reg;

        const ok = engine.register(reg);
        if (!ok) {
            onFallback?.();
            return;
        }

        const observer = new IntersectionObserver(
            (entries) => {
                reg.visible = entries[0]?.isIntersecting ?? true;
            },
            { rootMargin: '80px 0px', threshold: 0.05 }
        );
        observer.observe(canvas);

        return () => {
            observer.disconnect();
            engine.unregister(reg.id);
            regRef.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [reactId, packType, onFallback]);

    function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
        dragStateRef.current = {
            active: true,
            moved: false,
            lastX: e.clientX,
            lastY: e.clientY,
        };
        if (regRef.current) {
            regRef.current.isDragging = true;
        }
        e.currentTarget.setPointerCapture?.(e.pointerId);
    }

    function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
        const reg = regRef.current;
        if (!reg) return;

        const drag = dragStateRef.current;
        if (drag.active) {
            const dx = e.clientX - drag.lastX;
            const dy = e.clientY - drag.lastY;
            if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
                drag.moved = true;
            }
            reg.dragRotY += dx * 0.012;
            reg.dragRotX = Math.max(
                -0.55,
                Math.min(0.55, reg.dragRotX + dy * 0.009)
            );
            drag.lastX = e.clientX;
            drag.lastY = e.clientY;
        } else if (e.pointerType === 'mouse') {
            const rect = e.currentTarget.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;
            const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
            reg.isHovered = true;
            reg.hoverX = Math.max(-1, Math.min(1, nx));
            reg.hoverY = Math.max(-1, Math.min(1, ny));
        }
    }

    function handlePointerUp() {
        const drag = dragStateRef.current;
        if (drag.active && !drag.moved && onClickRef.current) {
            onClickRef.current();
        }
        drag.active = false;
        if (regRef.current) {
            regRef.current.isDragging = false;
        }
    }

    function handlePointerLeave() {
        dragStateRef.current.active = false;
        if (regRef.current) {
            regRef.current.isDragging = false;
            regRef.current.isHovered = false;
            regRef.current.hoverX = 0;
            regRef.current.hoverY = 0;
        }
    }

    const dimensions =
        size === 'lg'
            ? 'w-[260px] sm:w-[310px] h-[410px] sm:h-[476px]'
            : 'w-[260px] sm:w-[280px] h-[418px] sm:h-[440px]';

    return (
        <div
            className={`relative mx-auto select-none touch-pan-y cursor-grab active:cursor-grabbing ${dimensions}`}
        >
            <canvas
                ref={canvasRef}
                width={310}
                height={476}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={handlePointerLeave}
                className="h-full w-full block"
            />
        </div>
    );
});
