'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
    CLASH_ARENA,
    ClashEngine,
    ClashHudSnapshot,
    ClashTowerEntity,
    ClashUnitEntity,
} from '@/services/clash-engine';
import {
    ALIGNMENT_PEDESTAL_HEX,
    ClashUnitStats,
    RARITY_FRAME_HEX,
} from '@/services/clash-stats';
import { clashSound } from '@/services/clash-audio';
import {
    MARVEL_IMAGE_BY_ID,
    resolveMarvelCardImage,
} from '@/lib/marvel-catalog';

export interface ClashBannerEvent {
    id: number;
    title: string;
    subtitle?: string;
    tone: 'gold' | 'red' | 'purple' | 'sky';
}

export interface ClashScene3DProps {
    engineRef: React.RefObject<ClashEngine | null>;
    selectedHandIndexRef: React.RefObject<number | null>;
    matchKey: number;
    onHudSync: (snapshot: ClashHudSnapshot) => void;
    onCardDeployed?: (handIndex: number) => void;
    onBannerEvent?: (banner: ClashBannerEvent) => void;
    draggingHandIndexRef: React.RefObject<number | null>;
    dragPointerRef: React.RefObject<{ x: number; y: number } | null>;
    dragDropSignalRef: React.RefObject<{
        seq: number;
        handIndex: number;
        clientX: number;
        clientY: number;
    }>;
}

interface TowerVisual {
    id: string;
    group: THREE.Group;
    intactGroup: THREE.Group;
    rubbleGroup: THREE.Group;
    shieldDome: THREE.Mesh | null;
    ringUpper: THREE.Mesh;
    ringLower: THREE.Mesh;
    coreMesh: THREE.Mesh;
    emberGlowMesh: THREE.Mesh;
    bodyMat: THREE.MeshStandardMaterial;
    coreMat: THREE.MeshBasicMaterial;
    hpBarGroup: THREE.Group;
    hpFillMesh: THREE.Mesh;
    hpFillMat: THREE.MeshBasicMaterial;
    baseBodyColor: THREE.Color;
    baseCoreColor: THREE.Color;
}

interface UnitVisual {
    group: THREE.Group;
    bodyGroup: THREE.Group;
    shadowMesh: THREE.Mesh;
    pedestalMesh: THREE.Mesh;
    pedestalMat: THREE.MeshStandardMaterial;
    teamRingMesh: THREE.Mesh;
    teamRingMat: THREE.MeshBasicMaterial;
    rarityAuraRing: THREE.Mesh;
    rarityAuraMat: THREE.MeshBasicMaterial;
    statusRingMesh: THREE.Mesh;
    statusRingMat: THREE.MeshBasicMaterial;
    chargeAuraMesh: THREE.Mesh;
    chargeAuraMat: THREE.MeshBasicMaterial;
    billboardGroup: THREE.Group;
    portraitMesh: THREE.Mesh;
    portraitMat: THREE.MeshBasicMaterial;
    hpFillMesh: THREE.Mesh;
    hpFillMat: THREE.MeshBasicMaterial;
    shieldBarBg: THREE.Mesh;
    shieldFillMesh: THREE.Mesh;
    basePedestalColor: THREE.Color;
    inUse: boolean;
    boundUnitId: number | null;
    boundCardId: number | null;
}

interface PooledProjectileVisual {
    orbGroup: THREE.Group;
    orbHaloMat: THREE.MeshBasicMaterial;
    beamGroup: THREE.Group;
    beamHaloMat: THREE.MeshBasicMaterial;
    shieldDiscMesh: THREE.Mesh;
}

interface PooledContinuousBeam {
    group: THREE.Group;
    outerMat: THREE.MeshBasicMaterial;
}

interface PooledLightningBolt {
    line: THREE.Line;
    geom: THREE.BufferGeometry;
    mat: THREE.LineBasicMaterial;
    active: boolean;
    life: number;
    maxLife: number;
}

interface PooledParticle {
    active: boolean;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    maxLife: number;
    scale: number;
    gravity: number;
    color: THREE.Color;
}

interface PooledShockwave {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    active: boolean;
    life: number;
    maxLife: number;
    startRadius: number;
    endRadius: number;
}

interface PooledDropBeam {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    active: boolean;
    life: number;
    maxLife: number;
}

interface PooledSlashArc {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    active: boolean;
    life: number;
    maxLife: number;
    baseAngle: number;
}

interface PooledPopup {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    tex: THREE.CanvasTexture;
    canvas: HTMLCanvasElement;
    active: boolean;
    x: number;
    y: number;
    z: number;
    life: number;
    maxLife: number;
    scale: number;
}

const MAX_PROJECTILE_POOL = 48;
const MAX_BEAM_CONTINUOUS_POOL = 8;
const MAX_LIGHTNING_POOL = 16;
const MAX_PARTICLE_POOL = 300;
const MAX_UNIT_POOL = 46;
const MAX_SHOCKWAVE_POOL = 28;
const MAX_DROP_BEAM_POOL = 12;
const MAX_SLASH_POOL = 16;
const MAX_POPUP_POOL = 20;

// =============================================================================
// TEXTURES MARVEL COMICS HAUTE DÉFINITION (STADE, AVENGERS TOWER, SKYLINE, BOUCLIER)
// =============================================================================

function createMarvelArenaFloorTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 2048;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const w = canvas.width;
        const h = canvas.height;
        const cols = 12;
        const rows = 24;
        const cw = w / cols;
        const ch = h / rows;

        // Damier lumineux style Clash Royale × Avengers Compound / Latveria
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const isDark = (r + c) % 2 === 0;
                const isEnemyHalf = r < rows / 2;
                if (isEnemyHalf) {
                    // Côté Ennemi : Pierre sombre de Latvérie & reflets rubis chauds
                    ctx.fillStyle = isDark ? '#3a2431' : '#462c3b';
                } else {
                    // Côté Joueur : Pelouse émeraude lumineuse du Complexe Avengers (Central Park)
                    ctx.fillStyle = isDark ? '#256c4c' : '#2d7f5a';
                }
                ctx.fillRect(c * cw, r * ch, cw + 1, ch + 1);
            }
        }

        // Lumière de soleil chaude au centre du terrain
        const sunGlow = ctx.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, h * 0.52);
        sunGlow.addColorStop(0, 'rgba(254, 240, 138, 0.14)');
        sunGlow.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
        ctx.fillStyle = sunGlow;
        ctx.fillRect(0, 0, w, h);

        // Chaussées dallées en granit clair sur les 2 voies (très lisibles!)
        const laneLeftX =
            w *
            ((CLASH_ARENA.leftLaneX + CLASH_ARENA.halfWidth) /
                (CLASH_ARENA.halfWidth * 2));
        const laneRightX =
            w *
            ((CLASH_ARENA.rightLaneX + CLASH_ARENA.halfWidth) /
                (CLASH_ARENA.halfWidth * 2));
        const laneW = 114;

        const drawStoneRoad = (lx: number) => {
            ctx.fillStyle = '#c8beaa';
            ctx.fillRect(lx - laneW / 2, 130, laneW, h - 260);

            // Jointures de dalles de pierre
            ctx.strokeStyle = 'rgba(42, 36, 30, 0.35)';
            ctx.lineWidth = 3;
            for (let y = 130; y < h - 130; y += 56) {
                ctx.beginPath();
                ctx.moveTo(lx - laneW / 2, y);
                ctx.lineTo(lx + laneW / 2, y);
                ctx.stroke();
            }
            // Bordures sombres comics
            ctx.strokeStyle = '#1f2937';
            ctx.lineWidth = 6;
            ctx.strokeRect(lx - laneW / 2, 130, laneW, h - 260);

            // Marquages dorés directionnels
            ctx.strokeStyle = 'rgba(234, 179, 8, 0.55)';
            ctx.lineWidth = 5;
            for (let y = 270; y < h - 270; y += 165) {
                if (Math.abs(y - h / 2) < 130) continue;
                const dir = y > h / 2 ? -1 : 1;
                ctx.beginPath();
                ctx.moveTo(lx - 20, y - dir * 10);
                ctx.lineTo(lx, y + dir * 10);
                ctx.lineTo(lx + 20, y - dir * 10);
                ctx.stroke();
            }
        };
        drawStoneRoad(laneLeftX);
        drawStoneRoad(laneRightX);

        // Allées transversales vers les QG
        ctx.fillStyle = '#c8beaa';
        ctx.fillRect(laneLeftX - laneW / 2, 170, laneRightX - laneLeftX + laneW, 74);
        ctx.fillRect(laneLeftX - laneW / 2, h - 244, laneRightX - laneLeftX + laneW, 74);
        ctx.strokeStyle = '#1f2937';
        ctx.lineWidth = 5;
        ctx.strokeRect(laneLeftX - laneW / 2, 170, laneRightX - laneLeftX + laneW, 74);
        ctx.strokeRect(laneLeftX - laneW / 2, h - 244, laneRightX - laneLeftX + laneW, 74);

        // Grand emblème « A » des Avengers peint au sol côté Joueur
        ctx.save();
        ctx.translate(w / 2, h * 0.72);
        ctx.beginPath();
        ctx.arc(0, 0, 126, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
        ctx.lineWidth = 14;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.font = 'italic 900 170px Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('A', 0, 10);
        ctx.restore();

        // Emblème Citadelle côté Ennemi
        ctx.save();
        ctx.translate(w / 2, h * 0.28);
        ctx.beginPath();
        ctx.arc(0, 0, 126, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(236, 29, 36, 0.34)';
        ctx.lineWidth = 14;
        ctx.stroke();
        ctx.fillStyle = 'rgba(236, 29, 36, 0.22)';
        ctx.font = 'italic 900 140px Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('V', 0, 6);
        ctx.restore();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
}

function createGlassTowerTexture(isAvengers: boolean): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const bg = ctx.createLinearGradient(0, 0, 0, 512);
        if (isAvengers) {
            bg.addColorStop(0, '#38bdf8');
            bg.addColorStop(0.45, '#1d4ed8');
            bg.addColorStop(1, '#0f172a');
        } else {
            bg.addColorStop(0, '#7f1d1d');
            bg.addColorStop(0.5, '#27131d');
            bg.addColorStop(1, '#09090b');
        }
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, 256, 512);

        // Fenêtres vitrées illuminées
        for (let y = 18; y < 495; y += 26) {
            for (let x = 14; x < 242; x += 28) {
                const lit = ((x * 7 + y * 13) % 5) !== 0;
                ctx.fillStyle = isAvengers
                    ? lit
                        ? 'rgba(186, 230, 253, 0.72)'
                        : 'rgba(15, 23, 42, 0.55)'
                    : lit
                      ? 'rgba(251, 146, 60, 0.65)'
                      : 'rgba(24, 24, 27, 0.75)';
                ctx.fillRect(x, y, 20, 14);
            }
        }
        // Reflet diagonal de verre
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(130, 0);
        ctx.lineTo(0, 260);
        ctx.closePath();
        ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createSkyscraperTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        ctx.fillStyle = '#18243b';
        ctx.fillRect(0, 0, 256, 512);
        for (let y = 16; y < 496; y += 24) {
            for (let x = 14; x < 242; x += 26) {
                const hash = (x * 17 + y * 31) % 11;
                if (hash < 5) ctx.fillStyle = 'rgba(254, 240, 138, 0.78)';
                else if (hash < 8) ctx.fillStyle = 'rgba(125, 211, 252, 0.55)';
                else ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
                ctx.fillRect(x, y, 16, 12);
            }
        }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createBillboardTexture(
    text: string,
    bgHex: string,
    fgHex: string
): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        ctx.fillStyle = bgHex;
        ctx.fillRect(0, 0, 512, 160);
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 14;
        ctx.strokeRect(7, 7, 498, 146);
        ctx.fillStyle = fgHex;
        ctx.font = 'italic 900 72px Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, 256, 84, 460);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createEmblemTexture(
    letter: string,
    bgHex: string,
    ringHex: string
): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        ctx.clearRect(0, 0, 256, 256);
        ctx.beginPath();
        ctx.arc(128, 128, 112, 0, Math.PI * 2);
        ctx.fillStyle = bgHex;
        ctx.fill();
        ctx.lineWidth = 16;
        ctx.strokeStyle = ringHex;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'italic 900 148px Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 10;
        ctx.strokeStyle = '#000000';
        ctx.strokeText(letter, 128, 136);
        ctx.fillText(letter, 128, 136);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createCapShieldTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const cx = 128;
        const cy = 128;
        const rings: Array<[number, string]> = [
            [124, '#dc2626'],
            [96, '#f8fafc'],
            [70, '#dc2626'],
            [44, '#1d4ed8'],
        ];
        for (const [r, col] of rings) {
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.fillStyle = col;
            ctx.fill();
        }
        // Étoile blanche centrale
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        for (let i = 0; i < 5; i++) {
            const a1 = (i * 72 - 90) * (Math.PI / 180);
            const a2 = ((i * 72 + 36) - 90) * (Math.PI / 180);
            const x1 = cx + Math.cos(a1) * 34;
            const y1 = cy + Math.sin(a1) * 34;
            const x2 = cx + Math.cos(a2) * 14;
            const y2 = cy + Math.sin(a2) * 14;
            if (i === 0) ctx.moveTo(x1, y1);
            else ctx.lineTo(x1, y1);
            ctx.lineTo(x2, y2);
        }
        ctx.closePath();
        ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createRiverBaseTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const grad = ctx.createLinearGradient(0, 0, 0, 128);
        grad.addColorStop(0, '#0284c7');
        grad.addColorStop(0.5, '#38bdf8');
        grad.addColorStop(1, '#0284c7');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 512, 128);

        // Écume blanche sur les berges
        ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
        ctx.fillRect(0, 0, 512, 8);
        ctx.fillRect(0, 120, 512, 8);

        ctx.fillStyle = 'rgba(224, 242, 254, 0.32)';
        for (let i = 0; i < 28; i++) {
            const x = (i * 49) % 512;
            const y = 18 + ((i * 23) % 92);
            const rw = 36 + (i % 4) * 18;
            ctx.beginPath();
            ctx.ellipse(x, y, rw, 4, 0, 0, Math.PI * 2);
            ctx.fill();
            if (x + rw > 512) {
                ctx.beginPath();
                ctx.ellipse(x - 512, y, rw, 4, 0, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
}

function createSkyBackdropTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const g = ctx.createLinearGradient(0, 0, 0, 512);
        g.addColorStop(0, '#0b1530');
        g.addColorStop(0.45, '#1d3566');
        g.addColorStop(0.78, '#4c2c57');
        g.addColorStop(1, '#7c2d3e');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 512, 512);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function drawUnitPortraitCanvas(
    canvas: HTMLCanvasElement,
    stats: ClashUnitStats,
    img: HTMLImageElement | null
) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const frameHex = RARITY_FRAME_HEX[stats.rarity];
    const alignHex = ALIGNMENT_PEDESTAL_HEX[stats.alignment];

    ctx.clearRect(0, 0, w, h);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(8, 8, w - 16, h - 16, 28);
    ctx.fillStyle = '#090d18';
    ctx.fill();

    const borderGrad = ctx.createLinearGradient(0, 0, w, h);
    borderGrad.addColorStop(0, frameHex);
    borderGrad.addColorStop(0.5, '#fef08a');
    borderGrad.addColorStop(1, frameHex);
    ctx.lineWidth = 12;
    ctx.strokeStyle = borderGrad;
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.strokeStyle = '#000000';
    ctx.stroke();

    ctx.beginPath();
    ctx.roundRect(18, 18, w - 36, h - 36, 20);
    ctx.clip();

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(18, 18, w - 36, h - 36);

    if (img && img.naturalWidth > 0) {
        const iw = w - 36;
        const ih = h - 36;
        const imgRatio = img.naturalWidth / img.naturalHeight;
        const boxRatio = iw / ih;
        let sx = 0;
        let sy = 0;
        let sw = img.naturalWidth;
        let sh = img.naturalHeight;
        if (imgRatio > boxRatio) {
            sw = img.naturalHeight * boxRatio;
            sx = (img.naturalWidth - sw) / 2;
        } else {
            sh = img.naturalWidth / boxRatio;
            sy = 0;
        }
        ctx.drawImage(img, sx, sy, sw, sh, 18, 18, iw, ih);
    } else {
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 84px Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(stats.card.name.slice(0, 2).toUpperCase(), w / 2, h / 2 - 12);
    }

    const botGrad = ctx.createLinearGradient(0, h * 0.56, 0, h);
    botGrad.addColorStop(0, 'rgba(7,9,15,0)');
    botGrad.addColorStop(0.5, 'rgba(7,9,15,0.82)');
    botGrad.addColorStop(1, 'rgba(7,9,15,0.98)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(18, h * 0.56, w - 36, h * 0.44);

    // Nom Comics
    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 900 32px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#000000';
    ctx.strokeText(stats.card.name.toUpperCase(), w / 2, h - 46, w - 46);
    ctx.fillText(stats.card.name.toUpperCase(), w / 2, h - 46, w - 46);

    // Pastille Pouvoir Signature en bas
    ctx.fillStyle = stats.power.vfxColor;
    ctx.fillRect(36, h - 42, w - 72, 24);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(36, h - 42, w - 72, 24);
    ctx.fillStyle = '#09090b';
    ctx.font = '900 14px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(stats.power.shortTag, w / 2, h - 30, w - 82);

    // Pastille alignement haut-droite
    ctx.beginPath();
    ctx.arc(w - 42, 42, 15, 0, Math.PI * 2);
    ctx.fillStyle = alignHex;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#000000';
    ctx.stroke();

    ctx.restore();
}

function drawPopupCanvas(
    canvas: HTMLCanvasElement,
    text: string,
    colorHex: string,
    big: boolean
) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = big
        ? 'italic 900 56px Impact, sans-serif'
        : 'italic 900 42px Impact, sans-serif';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#000000';
    ctx.strokeText(text, canvas.width / 2, canvas.height / 2);
    ctx.fillStyle = colorHex;
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
}

export const ClashScene3D = React.memo(function ClashScene3D({
    engineRef,
    selectedHandIndexRef,
    matchKey,
    onHudSync,
    onCardDeployed,
    onBannerEvent,
    draggingHandIndexRef,
    dragPointerRef,
    dragDropSignalRef,
}: ClashScene3DProps) {
    const mountRef = useRef<HTMLDivElement>(null);
    const onHudSyncRef = useRef(onHudSync);
    const onCardDeployedRef = useRef(onCardDeployed);
    const onBannerEventRef = useRef(onBannerEvent);

    useEffect(() => {
        onHudSyncRef.current = onHudSync;
    }, [onHudSync]);

    useEffect(() => {
        onCardDeployedRef.current = onCardDeployed;
    }, [onCardDeployed]);

    useEffect(() => {
        onBannerEventRef.current = onBannerEvent;
    }, [onBannerEvent]);

    useEffect(() => {
        const container = mountRef.current;
        if (!container) return;

        let renderer: THREE.WebGLRenderer;
        try {
            renderer = new THREE.WebGLRenderer({
                antialias: true,
                alpha: false,
                powerPreference: 'high-performance',
            });
        } catch {
            return;
        }

        const initW = container.clientWidth || 960;
        const initH = container.clientHeight || 620;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(initW, initH, false);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.24;
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.display = 'block';
        container.innerHTML = '';
        container.appendChild(renderer.domElement);

        const disposableGeoms: THREE.BufferGeometry[] = [];
        const disposableMats: THREE.Material[] = [];
        const disposableTexs: THREE.Texture[] = [];

        const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
            disposableGeoms.push(g);
            return g;
        };
        const trackMat = <T extends THREE.Material>(m: T): T => {
            disposableMats.push(m);
            return m;
        };
        const trackTex = <T extends THREE.Texture>(t: T): T => {
            disposableTexs.push(t);
            return t;
        };

        const scene = new THREE.Scene();
        scene.background = trackTex(createSkyBackdropTexture());
        scene.fog = new THREE.Fog('#1b2a4d', 44, 105);

        // Cadrage caméra optimisé : TOUTES les tours (y compris la Tour Avengers du joueur)
        // restent parfaitement visibles AU-DESSUS de la barre de cartes en bas !
        const camera = new THREE.PerspectiveCamera(39, initW / initH, 0.5, 160);
        const baseCamPos = new THREE.Vector3(0, 27.5, 29.0);
        const baseLookAt = new THREE.Vector3(0, 0, 3.0);

        const updateCameraFraming = (w: number, h: number) => {
            const aspect = Math.max(0.55, w / Math.max(1, h));
            camera.aspect = aspect;
            if (aspect < 0.85) {
                baseCamPos.set(0, 34.0, 34.5);
                baseLookAt.set(0, 0, 3.4);
            } else if (aspect < 1.3) {
                baseCamPos.set(0, 29.5, 30.8);
                baseLookAt.set(0, 0, 3.2);
            } else {
                baseCamPos.set(0, 26.8, 28.2);
                baseLookAt.set(0, 0, 3.1);
            }
            camera.position.copy(baseCamPos);
            camera.lookAt(baseLookAt);
            camera.updateProjectionMatrix();
        };
        updateCameraFraming(initW, initH);

        // Éclairage lumineux Marvel Golden-Hour (fini la scène trop sombre !)
        const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x3b2442, 1.45);
        scene.add(hemi);

        const sunLight = new THREE.DirectionalLight(0xfff5db, 1.95);
        sunLight.position.set(16, 32, 18);
        sunLight.castShadow = true;
        sunLight.shadow.mapSize.set(1024, 1024);
        sunLight.shadow.camera.near = 5;
        sunLight.shadow.camera.far = 85;
        sunLight.shadow.camera.left = -22;
        sunLight.shadow.camera.right = 22;
        sunLight.shadow.camera.top = 24;
        sunLight.shadow.camera.bottom = -24;
        scene.add(sunLight);

        const playerRimLight = new THREE.PointLight(0x38bdf8, 2.2, 34);
        playerRimLight.position.set(0, 7, 14);
        scene.add(playerRimLight);

        const enemyRimLight = new THREE.PointLight(0xec1d24, 2.2, 34);
        enemyRimLight.position.set(0, 7, -14);
        scene.add(enemyRimLight);

        // =====================================================================
        // 1. PLATEAU MARVEL COURTYARD + SKYLINE MANHATTAN 3D AUTOUR DE L'ARÈNE
        // =====================================================================
        const floorTex = trackTex(createMarvelArenaFloorTexture());
        const boardMesh = new THREE.Mesh(
            trackGeom(
                new THREE.BoxGeometry(
                    CLASH_ARENA.halfWidth * 2,
                    1.2,
                    CLASH_ARENA.halfLength * 2
                )
            ),
            trackMat(
                new THREE.MeshStandardMaterial({
                    map: floorTex,
                    roughness: 0.78,
                    metalness: 0.1,
                })
            )
        );
        boardMesh.position.set(0, -0.6, 0);
        boardMesh.receiveShadow = true;
        scene.add(boardMesh);

        // Sol urbain New York autour du terrain (remplit complètement les côtés gauche/droite!)
        const cityGround = new THREE.Mesh(
            trackGeom(new THREE.PlaneGeometry(130, 110)),
            trackMat(
                new THREE.MeshStandardMaterial({
                    color: '#121b2e',
                    roughness: 0.9,
                    metalness: 0.15,
                })
            )
        );
        cityGround.rotation.x = -Math.PI / 2;
        cityGround.position.set(0, -1.25, -4);
        scene.add(cityGround);

        // Skyline 3D de Manhattan (26 gratte-ciels illuminés + panneaux DAILY BUGLE / STARK / OSCORP / BAXTER)
        const skyscraperTex = trackTex(createSkyscraperTexture());
        const skyscraperMat = trackMat(
            new THREE.MeshStandardMaterial({
                map: skyscraperTex,
                roughness: 0.55,
                metalness: 0.35,
            })
        );
        const rooftopMat = trackMat(
            new THREE.MeshStandardMaterial({
                color: '#1e293b',
                roughness: 0.7,
                metalness: 0.4,
            })
        );

        const buildingDefs: Array<[number, number, number, number, number, string?]> = [
            // Côté gauche Manhattan
            [-13.5, -13, 4.2, 13.5, 4.4, 'OSCORP'],
            [-14.2, -7.2, 4.5, 9.2, 4.2],
            [-13.8, -1.5, 4.2, 7.5, 3.8],
            [-14.0, 4.5, 4.6, 11.5, 4.4, 'DAILY BUGLE'],
            [-13.6, 10.8, 4.4, 8.6, 4.2],
            [-19.5, -15, 5.2, 17.0, 5.0],
            [-20.0, -8.5, 5.0, 14.0, 5.0],
            [-19.2, -2.0, 4.8, 12.2, 4.8],
            [-20.2, 5.2, 5.4, 15.8, 5.2],
            [-19.5, 12.0, 5.0, 11.2, 5.0],
            [-26.0, -10, 6.0, 20.0, 6.0],
            [-25.5, 2.0, 5.8, 18.0, 5.8],
            // Côté droit Manhattan
            [13.5, -13, 4.4, 14.2, 4.4, 'HYDRA'],
            [14.2, -7.0, 4.4, 8.8, 4.2],
            [13.8, -1.2, 4.2, 7.8, 3.8],
            [14.0, 4.8, 4.6, 12.4, 4.4, 'STARK IND.'],
            [13.6, 11.0, 4.4, 9.4, 4.2, 'BAXTER'],
            [19.5, -15, 5.2, 18.0, 5.0],
            [20.0, -8.2, 5.0, 14.5, 5.0],
            [19.4, -1.8, 4.8, 12.8, 4.8],
            [20.2, 5.5, 5.4, 16.5, 5.2],
            [19.6, 12.2, 5.0, 11.8, 5.0],
            [26.0, -9, 6.0, 21.0, 6.0],
            [25.5, 3.0, 5.8, 18.5, 5.8],
            // Horizon nord derrière Castle Doom
            [-7.5, -22.5, 5.5, 16.0, 4.8],
            [7.5, -22.5, 5.5, 16.5, 4.8],
        ];

        for (const [bx, bz, bw, bh, bd, sign] of buildingDefs) {
            const bldg = new THREE.Mesh(
                trackGeom(new THREE.BoxGeometry(bw, bh, bd)),
                skyscraperMat
            );
            bldg.position.set(bx, bh / 2 - 1.25, bz);
            scene.add(bldg);

            const cap = new THREE.Mesh(
                trackGeom(new THREE.BoxGeometry(bw * 0.85, 0.35, bd * 0.85)),
                rooftopMat
            );
            cap.position.set(bx, bh - 1.05, bz);
            scene.add(cap);

            if (sign) {
                const bg =
                    sign === 'DAILY BUGLE'
                        ? '#ec1d24'
                        : sign === 'STARK IND.'
                          ? '#0284c7'
                          : sign === 'OSCORP'
                            ? '#15803d'
                            : sign === 'HYDRA'
                              ? '#991b1b'
                              : '#1d4ed8';
                const fg = sign === 'DAILY BUGLE' ? '#ffffff' : '#facc15';
                const signTex = trackTex(createBillboardTexture(sign, bg, fg));
                const signMesh = new THREE.Mesh(
                    trackGeom(new THREE.PlaneGeometry(3.8, 1.2)),
                    trackMat(new THREE.MeshBasicMaterial({ map: signTex }))
                );
                signMesh.position.set(bx, bh - 0.25, bz + bd / 2 + 0.08);
                signMesh.rotation.y = bx < 0 ? 0.35 : -0.35;
                scene.add(signMesh);
            }
        }

        const raycastPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

        // Bordures granit & acier autour de l'arène
        const parapetMat = trackMat(
            new THREE.MeshStandardMaterial({
                color: '#334155',
                roughness: 0.45,
                metalness: 0.55,
            })
        );
        const sideWallGeom = trackGeom(
            new THREE.BoxGeometry(0.9, 1.15, CLASH_ARENA.halfLength * 2 + 1.8)
        );
        const leftWall = new THREE.Mesh(sideWallGeom, parapetMat);
        leftWall.position.set(-CLASH_ARENA.halfWidth - 0.45, 0.05, 0);
        scene.add(leftWall);
        const rightWall = new THREE.Mesh(sideWallGeom, parapetMat);
        rightWall.position.set(CLASH_ARENA.halfWidth + 0.45, 0.05, 0);
        scene.add(rightWall);

        const endWallGeom = trackGeom(
            new THREE.BoxGeometry(CLASH_ARENA.halfWidth * 2 + 1.8, 1.15, 0.9)
        );
        const topWall = new THREE.Mesh(endWallGeom, parapetMat);
        topWall.position.set(0, 0.05, -CLASH_ARENA.halfLength - 0.45);
        scene.add(topWall);
        const botWall = new THREE.Mesh(endWallGeom, parapetMat);
        botWall.position.set(0, 0.05, CLASH_ARENA.halfLength + 0.45);
        scene.add(botWall);

        // Lisérés néon subtils de camp
        const neonBlueMat = trackMat(new THREE.MeshBasicMaterial({ color: '#38bdf8' }));
        const neonRedMat = trackMat(new THREE.MeshBasicMaterial({ color: '#ec1d24' }));
        const neonStripGeom = trackGeom(
            new THREE.BoxGeometry(0.16, 0.14, CLASH_ARENA.halfLength - 0.4)
        );
        for (const sx of [-CLASH_ARENA.halfWidth - 0.04, CLASH_ARENA.halfWidth + 0.04]) {
            const topStrip = new THREE.Mesh(neonStripGeom, neonRedMat);
            topStrip.position.set(sx, 0.68, -CLASH_ARENA.halfLength / 2 - 0.2);
            scene.add(topStrip);

            const botStrip = new THREE.Mesh(neonStripGeom, neonBlueMat);
            botStrip.position.set(sx, 0.68, CLASH_ARENA.halfLength / 2 + 0.2);
            scene.add(botStrip);
        }

        // Rivière Hudson brillante & animée
        const riverTex = trackTex(createRiverBaseTexture());
        riverTex.repeat.set(3, 1);
        const riverMesh = new THREE.Mesh(
            trackGeom(
                new THREE.PlaneGeometry(
                    CLASH_ARENA.halfWidth * 2,
                    CLASH_ARENA.riverHalfDepth * 2
                )
            ),
            trackMat(
                new THREE.MeshStandardMaterial({
                    map: riverTex,
                    roughness: 0.15,
                    metalness: 0.25,
                    emissive: new THREE.Color('#0284c7'),
                    emissiveIntensity: 0.3,
                })
            )
        );
        riverMesh.rotation.x = -Math.PI / 2;
        riverMesh.position.set(0, 0.04, 0);
        scene.add(riverMesh);

        // 2 Ponts Suspendus style New York (acier rouge Marvel + câbles dorés)
        const bridgeDeckGeom = trackGeom(
            new THREE.BoxGeometry(CLASH_ARENA.bridgeHalfWidth * 2, 0.24, 3.0)
        );
        const bridgeDeckMat = trackMat(
            new THREE.MeshStandardMaterial({
                color: '#475569',
                roughness: 0.6,
                metalness: 0.35,
            })
        );
        const bridgeRedSteelMat = trackMat(
            new THREE.MeshStandardMaterial({
                color: '#dc2626',
                roughness: 0.35,
                metalness: 0.72,
            })
        );
        const bridgeGoldMat = trackMat(
            new THREE.MeshStandardMaterial({
                color: '#facc15',
                roughness: 0.28,
                metalness: 0.82,
            })
        );
        const bridgeArchGeom = trackGeom(
            new THREE.TorusGeometry(1.42, 0.09, 8, 22, Math.PI)
        );
        const bridgePostGeom = trackGeom(new THREE.BoxGeometry(0.22, 1.15, 0.22));
        const roadLineGeom = trackGeom(new THREE.PlaneGeometry(0.18, 2.85));
        const roadLineMat = trackMat(new THREE.MeshBasicMaterial({ color: '#facc15' }));

        for (const bx of [CLASH_ARENA.leftLaneX, CLASH_ARENA.rightLaneX]) {
            const bridgeGroup = new THREE.Group();
            const deck = new THREE.Mesh(bridgeDeckGeom, bridgeDeckMat);
            deck.position.y = 0.16;
            deck.receiveShadow = true;
            deck.castShadow = true;
            bridgeGroup.add(deck);

            const line = new THREE.Mesh(roadLineGeom, roadLineMat);
            line.rotation.x = -Math.PI / 2;
            line.position.y = 0.29;
            bridgeGroup.add(line);

            for (const side of [-1, 1]) {
                const arch = new THREE.Mesh(bridgeArchGeom, bridgeRedSteelMat);
                arch.rotation.y = Math.PI / 2;
                arch.position.set(
                    side * (CLASH_ARENA.bridgeHalfWidth - 0.1),
                    0.26,
                    0
                );
                bridgeGroup.add(arch);

                for (const bz of [-1.35, 1.35]) {
                    const post = new THREE.Mesh(bridgePostGeom, bridgeRedSteelMat);
                    post.position.set(
                        side * (CLASH_ARENA.bridgeHalfWidth - 0.1),
                        0.6,
                        bz
                    );
                    bridgeGroup.add(post);

                    const lamp = new THREE.Mesh(
                        trackGeom(new THREE.SphereGeometry(0.14, 8, 8)),
                        bridgeGoldMat
                    );
                    lamp.position.set(
                        side * (CLASH_ARENA.bridgeHalfWidth - 0.1),
                        1.25,
                        bz
                    );
                    bridgeGroup.add(lamp);
                }
            }
            bridgeGroup.position.set(bx, 0, 0);
            scene.add(bridgeGroup);
        }

        // =====================================================================
        // 2. ZONES DE POSE + RÉTICULE 3D
        // =====================================================================
        const deployHighlightGroup = new THREE.Group();
        deployHighlightGroup.visible = false;
        scene.add(deployHighlightGroup);

        const zoneMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: '#4ade80',
                transparent: true,
                opacity: 0.22,
                depthWrite: false,
            })
        );
        const mainZoneMesh = new THREE.Mesh(
            trackGeom(
                new THREE.PlaneGeometry(
                    CLASH_ARENA.halfWidth * 2 - 1.4,
                    CLASH_ARENA.deployMaxZ - CLASH_ARENA.deployMinZ
                )
            ),
            zoneMat
        );
        mainZoneMesh.rotation.x = -Math.PI / 2;
        mainZoneMesh.position.set(
            0,
            0.07,
            (CLASH_ARENA.deployMinZ + CLASH_ARENA.deployMaxZ) / 2
        );
        deployHighlightGroup.add(mainZoneMesh);

        const pocketMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: '#facc15',
                transparent: true,
                opacity: 0.24,
                depthWrite: false,
            })
        );
        const pocketGeom = trackGeom(
            new THREE.PlaneGeometry(
                CLASH_ARENA.halfWidth - 0.8,
                Math.abs(CLASH_ARENA.pocketMaxZ) - CLASH_ARENA.riverHalfDepth - 0.5
            )
        );
        const pocketCenterZ =
            (CLASH_ARENA.pocketMaxZ - CLASH_ARENA.riverHalfDepth - 0.5) / 2;
        const leftPocketMesh = new THREE.Mesh(pocketGeom, pocketMat);
        leftPocketMesh.rotation.x = -Math.PI / 2;
        leftPocketMesh.position.set(-CLASH_ARENA.halfWidth / 2 + 0.1, 0.07, pocketCenterZ);
        leftPocketMesh.visible = false;
        deployHighlightGroup.add(leftPocketMesh);

        const rightPocketMesh = new THREE.Mesh(pocketGeom, pocketMat);
        rightPocketMesh.rotation.x = -Math.PI / 2;
        rightPocketMesh.position.set(CLASH_ARENA.halfWidth / 2 - 0.1, 0.07, pocketCenterZ);
        rightPocketMesh.visible = false;
        deployHighlightGroup.add(rightPocketMesh);

        const reticleGroup = new THREE.Group();
        reticleGroup.visible = false;
        scene.add(reticleGroup);

        const reticleRingMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: '#22c55e',
                transparent: true,
                opacity: 0.92,
                side: THREE.DoubleSide,
                depthWrite: false,
            })
        );
        const reticleRing = new THREE.Mesh(
            trackGeom(new THREE.RingGeometry(0.62, 0.9, 28)),
            reticleRingMat
        );
        reticleRing.rotation.x = -Math.PI / 2;
        reticleRing.position.y = 0.11;
        reticleGroup.add(reticleRing);

        const rangePreviewMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: '#38bdf8',
                transparent: true,
                opacity: 0.24,
                side: THREE.DoubleSide,
                depthWrite: false,
            })
        );
        const rangePreviewMesh = new THREE.Mesh(
            trackGeom(new THREE.RingGeometry(0.93, 1.0, 36)),
            rangePreviewMat
        );
        rangePreviewMesh.rotation.x = -Math.PI / 2;
        rangePreviewMesh.position.y = 0.095;
        reticleGroup.add(rangePreviewMesh);

        // =====================================================================
        // 3. TOURS ICONIQUES MARVEL : TOUR AVENGERS (STARK) & CITADELLE DOOM/HYDRA
        // =====================================================================
        const avengersGlassTex = trackTex(createGlassTowerTexture(true));
        const doomFortressTex = trackTex(createGlassTowerTexture(false));
        const avengersEmblemTex = trackTex(createEmblemTexture('A', '#1d4ed8', '#38bdf8'));
        const shieldEmblemTex = trackTex(createEmblemTexture('S', '#0369a1', '#facc15'));
        const doomEmblemTex = trackTex(createEmblemTexture('V', '#991b1b', '#facc15'));

        const towerVisuals = new Map<string, TowerVisual>();
        const hpBarBgGeom = trackGeom(new THREE.PlaneGeometry(1.95, 0.26));
        const hpBarFillGeom = trackGeom(new THREE.PlaneGeometry(1.85, 0.18));
        const hpBarBgMat = trackMat(
            new THREE.MeshBasicMaterial({ color: '#05070c', side: THREE.DoubleSide })
        );

        const createTowerVisual = (t: ClashTowerEntity): TowerVisual => {
            const isPlayer = t.side === 'player';
            const isQg = t.kind === 'qg';
            const group = new THREE.Group();
            group.position.set(t.x, 0, t.z);

            const intactGroup = new THREE.Group();
            const rubbleGroup = new THREE.Group();
            rubbleGroup.visible = false;
            group.add(intactGroup);
            group.add(rubbleGroup);

            const baseBodyColor = new THREE.Color('#ffffff');
            const baseCoreColor = new THREE.Color(
                isPlayer ? '#38bdf8' : '#ec1d24'
            );

            const bodyMat = trackMat(
                new THREE.MeshStandardMaterial({
                    map: isPlayer ? avengersGlassTex : doomFortressTex,
                    color: baseBodyColor.clone(),
                    roughness: isPlayer ? 0.2 : 0.45,
                    metalness: isPlayer ? 0.55 : 0.72,
                })
            );
            const steelMat = trackMat(
                new THREE.MeshStandardMaterial({
                    color: isPlayer ? '#e2e8f0' : '#27272a',
                    roughness: 0.28,
                    metalness: 0.85,
                })
            );
            const goldAccentMat = trackMat(
                new THREE.MeshStandardMaterial({
                    color: '#facc15',
                    roughness: 0.24,
                    metalness: 0.88,
                })
            );
            const coreMat = trackMat(
                new THREE.MeshBasicMaterial({ color: baseCoreColor.clone() })
            );

            let topY = 4.2;

            if (isPlayer && isQg) {
                // =============================================================
                // TOUR AVENGERS (STARK TOWER) — QG JOUEUR
                // =============================================================
                topY = 5.4;
                // Base de la tour
                const plinth = new THREE.Mesh(
                    trackGeom(new THREE.BoxGeometry(3.2, 0.65, 3.0)),
                    steelMat
                );
                plinth.position.y = 0.32;
                plinth.castShadow = true;
                intactGroup.add(plinth);

                // Corps principal gratte-ciel vitré bleu Stark
                const lowerTower = new THREE.Mesh(
                    trackGeom(new THREE.BoxGeometry(2.55, 2.35, 2.45)),
                    bodyMat
                );
                lowerTower.position.y = 0.65 + 1.17;
                lowerTower.castShadow = true;
                intactGroup.add(lowerTower);

                // Étage supérieur asymétrique iconique Stark Tower
                const upperTower = new THREE.Mesh(
                    trackGeom(new THREE.BoxGeometry(1.75, 2.1, 1.8)),
                    bodyMat
                );
                upperTower.position.set(-0.25, 3.0 + 1.05, 0.15);
                upperTower.castShadow = true;
                intactGroup.add(upperTower);

                // Plateforme d'atterrissage en porte-à-faux (Stark Helipad)
                const helipad = new THREE.Mesh(
                    trackGeom(new THREE.BoxGeometry(1.85, 0.22, 1.75)),
                    steelMat
                );
                helipad.position.set(0.65, 3.05, -0.55);
                helipad.castShadow = true;
                intactGroup.add(helipad);

                const helipadGlow = new THREE.Mesh(
                    trackGeom(new THREE.RingGeometry(0.45, 0.62, 24)),
                    coreMat
                );
                helipadGlow.rotation.x = -Math.PI / 2;
                helipadGlow.position.set(0.65, 3.18, -0.55);
                intactGroup.add(helipadGlow);

                // Grand emblème « A » lumineux sur la façade face caméra !
                const emblemMesh = new THREE.Mesh(
                    trackGeom(new THREE.PlaneGeometry(1.65, 1.65)),
                    trackMat(
                        new THREE.MeshBasicMaterial({
                            map: avengersEmblemTex,
                            transparent: true,
                        })
                    )
                );
                emblemMesh.position.set(-0.25, 3.9, 1.12);
                intactGroup.add(emblemMesh);

                // Antenne Arc Reactor au sommet
                const spire = new THREE.Mesh(
                    trackGeom(new THREE.CylinderGeometry(0.08, 0.22, 1.2, 8)),
                    steelMat
                );
                spire.position.set(-0.25, 5.5, 0.15);
                intactGroup.add(spire);
            } else if (!isPlayer && isQg) {
                // =============================================================
                // CITADELLE DOOM / HYDRA — QG ENNEMI
                // =============================================================
                topY = 5.3;
                const plinth = new THREE.Mesh(
                    trackGeom(new THREE.CylinderGeometry(1.75, 2.05, 0.72, 8)),
                    steelMat
                );
                plinth.position.y = 0.36;
                plinth.castShadow = true;
                intactGroup.add(plinth);

                const keep = new THREE.Mesh(
                    trackGeom(new THREE.BoxGeometry(2.7, 3.1, 2.6)),
                    bodyMat
                );
                keep.position.y = 0.72 + 1.55;
                keep.castShadow = true;
                intactGroup.add(keep);

                // 2 Flèches gothiques latérales
                for (const sx of [-1.2, 1.2]) {
                    const spire = new THREE.Mesh(
                        trackGeom(new THREE.ConeGeometry(0.52, 2.2, 6)),
                        steelMat
                    );
                    spire.position.set(sx, 4.4, 0);
                    intactGroup.add(spire);
                }

                // Couronne dorée Doom + Emblème face caméra
                const crown = new THREE.Mesh(
                    trackGeom(new THREE.BoxGeometry(2.9, 0.34, 2.8)),
                    goldAccentMat
                );
                crown.position.y = 3.95;
                intactGroup.add(crown);

                const emblemMesh = new THREE.Mesh(
                    trackGeom(new THREE.PlaneGeometry(1.65, 1.65)),
                    trackMat(
                        new THREE.MeshBasicMaterial({
                            map: doomEmblemTex,
                            transparent: true,
                        })
                    )
                );
                emblemMesh.position.set(0, 2.55, 1.36);
                intactGroup.add(emblemMesh);
            } else {
                // =============================================================
                // TOURS DE FLANC (BASTION S.H.I.E.L.D. vs FORTIN HYDRA/ULTRON)
                // =============================================================
                topY = 3.9;
                const plinth = new THREE.Mesh(
                    trackGeom(new THREE.CylinderGeometry(1.22, 1.48, 0.65, 8)),
                    steelMat
                );
                plinth.position.y = 0.32;
                plinth.castShadow = true;
                intactGroup.add(plinth);

                const shaft = new THREE.Mesh(
                    trackGeom(
                        isPlayer
                            ? new THREE.BoxGeometry(1.85, 2.35, 1.85)
                            : new THREE.CylinderGeometry(0.95, 1.15, 2.35, 6)
                    ),
                    bodyMat
                );
                shaft.position.y = 0.65 + 1.17;
                shaft.castShadow = true;
                intactGroup.add(shaft);

                const deck = new THREE.Mesh(
                    trackGeom(new THREE.CylinderGeometry(1.15, 0.98, 0.34, 8)),
                    isPlayer ? steelMat : goldAccentMat
                );
                deck.position.y = 3.15;
                intactGroup.add(deck);

                const emblem = new THREE.Mesh(
                    trackGeom(new THREE.PlaneGeometry(1.15, 1.15)),
                    trackMat(
                        new THREE.MeshBasicMaterial({
                            map: isPlayer ? shieldEmblemTex : doomEmblemTex,
                            transparent: true,
                        })
                    )
                );
                emblem.position.set(0, 2.0, isPlayer ? 0.96 : 1.05);
                intactGroup.add(emblem);
            }

            // Réacteur / Canon énergétique au sommet
            const coreMesh = new THREE.Mesh(
                trackGeom(new THREE.OctahedronGeometry(isQg ? 0.56 : 0.42, 0)),
                coreMat
            );
            coreMesh.position.y = topY;
            intactGroup.add(coreMesh);

            const ringMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: baseCoreColor.clone(),
                    transparent: true,
                    opacity: 0.85,
                    blending: THREE.AdditiveBlending,
                })
            );
            const ringUpper = new THREE.Mesh(
                trackGeom(
                    new THREE.TorusGeometry(isQg ? 0.95 : 0.72, 0.06, 8, 26)
                ),
                ringMat
            );
            ringUpper.position.y = topY;
            ringUpper.rotation.x = Math.PI / 2;
            intactGroup.add(ringUpper);

            const ringLower = new THREE.Mesh(
                trackGeom(
                    new THREE.TorusGeometry(isQg ? 1.85 : 1.38, 0.06, 8, 28)
                ),
                ringMat
            );
            ringLower.position.y = 0.72;
            ringLower.rotation.x = Math.PI / 2;
            intactGroup.add(ringLower);

            // Bouclier dôme QG en veille
            let shieldDome: THREE.Mesh | null = null;
            if (isQg) {
                shieldDome = new THREE.Mesh(
                    trackGeom(
                        new THREE.SphereGeometry(
                            2.4,
                            14,
                            10,
                            0,
                            Math.PI * 2,
                            0,
                            Math.PI * 0.65
                        )
                    ),
                    trackMat(
                        new THREE.MeshBasicMaterial({
                            color: baseCoreColor.clone(),
                            transparent: true,
                            opacity: 0.14,
                            wireframe: true,
                            blending: THREE.AdditiveBlending,
                            depthWrite: false,
                        })
                    )
                );
                shieldDome.position.y = 0.5;
                intactGroup.add(shieldDome);
            }

            // Ruines fumantes après destruction
            const rubbleMat = trackMat(
                new THREE.MeshStandardMaterial({
                    color: '#1e2430',
                    roughness: 0.9,
                    metalness: 0.25,
                })
            );
            const rubbleBase = new THREE.Mesh(
                trackGeom(
                    new THREE.CylinderGeometry(
                        isQg ? 1.5 : 1.1,
                        isQg ? 1.8 : 1.35,
                        0.36,
                        8
                    )
                ),
                rubbleMat
            );
            rubbleBase.position.y = 0.18;
            rubbleGroup.add(rubbleBase);

            const emberGlowMesh = new THREE.Mesh(
                trackGeom(new THREE.CircleGeometry(isQg ? 1.1 : 0.85, 16)),
                trackMat(
                    new THREE.MeshBasicMaterial({
                        color: '#f97316',
                        transparent: true,
                        opacity: 0.72,
                        blending: THREE.AdditiveBlending,
                    })
                )
            );
            emberGlowMesh.rotation.x = -Math.PI / 2;
            emberGlowMesh.position.y = 0.38;
            rubbleGroup.add(emberGlowMesh);

            // Barre de PV 3D au-dessus de la tour
            const hpBarGroup = new THREE.Group();
            hpBarGroup.position.set(0, topY + 1.25, 0);
            hpBarGroup.add(new THREE.Mesh(hpBarBgGeom, hpBarBgMat));

            const hpFillMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: isPlayer ? '#38bdf8' : '#ef4444',
                    side: THREE.DoubleSide,
                })
            );
            const hpFillMesh = new THREE.Mesh(hpBarFillGeom, hpFillMat);
            hpFillMesh.position.z = 0.015;
            hpBarGroup.add(hpFillMesh);
            group.add(hpBarGroup);

            scene.add(group);
            return {
                id: t.id,
                group,
                intactGroup,
                rubbleGroup,
                shieldDome,
                ringUpper,
                ringLower,
                coreMesh,
                emberGlowMesh,
                bodyMat,
                coreMat,
                hpBarGroup,
                hpFillMesh,
                hpFillMat,
                baseBodyColor,
                baseCoreColor,
            };
        };

        const initialEngine = engineRef.current;
        if (initialEngine) {
            for (const t of initialEngine.towers) {
                towerVisuals.set(t.id, createTowerVisual(t));
            }
        }

        // =====================================================================
        // 4. POOL D'UNITÉS 3D (OMBRE AU SOL, SOCLE, BARRE BOUCLIER, STATUTS)
        // =====================================================================
        const portraitTexCache = new Map<number, THREE.CanvasTexture>();
        let disposed = false;

        const getUnitPortraitTexture = (
            stats: ClashUnitStats
        ): THREE.CanvasTexture => {
            const cached = portraitTexCache.get(stats.cardId);
            if (cached) return cached;

            const canvas = document.createElement('canvas');
            canvas.width = 320;
            canvas.height = 400;
            drawUnitPortraitCanvas(canvas, stats, null);

            const tex = trackTex(new THREE.CanvasTexture(canvas));
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = 4;
            portraitTexCache.set(stats.cardId, tex);

            const primary = resolveMarvelCardImage(
                stats.card.id,
                stats.card.image_url
            );
            const backup = MARVEL_IMAGE_BY_ID.get(stats.card.id) || '';

            const loadArt = (url: string, triedBackup = false) => {
                if (!url || disposed) return;
                const img = new window.Image();
                img.crossOrigin = 'anonymous';
                img.onload = () => {
                    if (disposed) return;
                    drawUnitPortraitCanvas(canvas, stats, img);
                    tex.needsUpdate = true;
                };
                img.onerror = () => {
                    if (!triedBackup && backup && backup !== url) {
                        loadArt(backup, true);
                    }
                };
                img.src = url;
            };
            loadArt(primary);
            return tex;
        };

        const shadowGeom = trackGeom(new THREE.CircleGeometry(0.88, 18));
        const shadowMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: '#000000',
                transparent: true,
                opacity: 0.42,
                depthWrite: false,
            })
        );
        const unitPedestalGeom = trackGeom(
            new THREE.CylinderGeometry(0.66, 0.78, 0.28, 20)
        );
        const unitTeamRingGeom = trackGeom(
            new THREE.RingGeometry(0.76, 0.94, 24)
        );
        const rarityAuraGeom = trackGeom(
            new THREE.RingGeometry(0.96, 1.12, 24)
        );
        const statusRingGeom = trackGeom(
            new THREE.TorusGeometry(0.88, 0.06, 6, 20)
        );
        const unitPortraitGeom = trackGeom(new THREE.PlaneGeometry(1.56, 1.94));
        const unitHpBgGeom = trackGeom(new THREE.PlaneGeometry(1.32, 0.19));
        const unitHpFillGeom = trackGeom(new THREE.PlaneGeometry(1.24, 0.13));
        const shieldFillMat = trackMat(
            new THREE.MeshBasicMaterial({ color: '#38bdf8', side: THREE.DoubleSide })
        );

        const unitPool: UnitVisual[] = [];
        for (let i = 0; i < MAX_UNIT_POOL; i++) {
            const group = new THREE.Group();
            group.visible = false;

            // Ombre au sol (reste au sol quand Hulk bondit en l'air !)
            const shadowMesh = new THREE.Mesh(shadowGeom, shadowMat);
            shadowMesh.rotation.x = -Math.PI / 2;
            shadowMesh.position.y = 0.05;
            group.add(shadowMesh);

            const bodyGroup = new THREE.Group();
            group.add(bodyGroup);

            const pedestalMat = trackMat(
                new THREE.MeshStandardMaterial({
                    color: '#2563eb',
                    roughness: 0.24,
                    metalness: 0.72,
                })
            );
            const pedestalMesh = new THREE.Mesh(unitPedestalGeom, pedestalMat);
            pedestalMesh.position.y = 0.14;
            pedestalMesh.castShadow = true;
            bodyGroup.add(pedestalMesh);

            const teamRingMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: '#38bdf8',
                    side: THREE.DoubleSide,
                })
            );
            const teamRingMesh = new THREE.Mesh(unitTeamRingGeom, teamRingMat);
            teamRingMesh.rotation.x = -Math.PI / 2;
            teamRingMesh.position.y = 0.055;
            bodyGroup.add(teamRingMesh);

            const rarityAuraMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: '#facc15',
                    transparent: true,
                    opacity: 0.6,
                    blending: THREE.AdditiveBlending,
                    side: THREE.DoubleSide,
                    depthWrite: false,
                })
            );
            const rarityAuraRing = new THREE.Mesh(rarityAuraGeom, rarityAuraMat);
            rarityAuraRing.rotation.x = -Math.PI / 2;
            rarityAuraRing.position.y = 0.07;
            rarityAuraRing.visible = false;
            bodyGroup.add(rarityAuraRing);

            const statusRingMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: '#facc15',
                    transparent: true,
                    opacity: 0.88,
                    blending: THREE.AdditiveBlending,
                })
            );
            const statusRingMesh = new THREE.Mesh(statusRingGeom, statusRingMat);
            statusRingMesh.rotation.x = Math.PI / 2;
            statusRingMesh.position.y = 1.45;
            statusRingMesh.visible = false;
            bodyGroup.add(statusRingMesh);

            const chargeAuraMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: '#a855f7',
                    transparent: true,
                    opacity: 0.55,
                    blending: THREE.AdditiveBlending,
                    side: THREE.DoubleSide,
                    depthWrite: false,
                })
            );
            const chargeAuraMesh = new THREE.Mesh(
                trackGeom(new THREE.CylinderGeometry(0.4, 1.05, 1.6, 12, 1, true)),
                chargeAuraMat
            );
            chargeAuraMesh.position.y = 0.9;
            chargeAuraMesh.visible = false;
            bodyGroup.add(chargeAuraMesh);

            const billboardGroup = new THREE.Group();
            billboardGroup.position.set(0, 1.32, 0);
            bodyGroup.add(billboardGroup);

            const portraitMat = trackMat(
                new THREE.MeshBasicMaterial({
                    transparent: true,
                    alphaTest: 0.05,
                    side: THREE.DoubleSide,
                })
            );
            const portraitMesh = new THREE.Mesh(unitPortraitGeom, portraitMat);
            billboardGroup.add(portraitMesh);

            const hpBg = new THREE.Mesh(unitHpBgGeom, hpBarBgMat);
            hpBg.position.set(0, 1.22, 0.02);
            billboardGroup.add(hpBg);

            const hpFillMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: '#22c55e',
                    side: THREE.DoubleSide,
                })
            );
            const hpFillMesh = new THREE.Mesh(unitHpFillGeom, hpFillMat);
            hpFillMesh.position.set(0, 1.22, 0.03);
            billboardGroup.add(hpFillMesh);

            // Barre de Bouclier bleu (Captain America / Doctor Doom)
            const shieldBarBg = new THREE.Mesh(unitHpBgGeom, hpBarBgMat);
            shieldBarBg.position.set(0, 1.43, 0.02);
            shieldBarBg.visible = false;
            billboardGroup.add(shieldBarBg);

            const shieldFillMesh = new THREE.Mesh(unitHpFillGeom, shieldFillMat);
            shieldFillMesh.position.set(0, 1.43, 0.03);
            shieldFillMesh.visible = false;
            billboardGroup.add(shieldFillMesh);

            scene.add(group);
            unitPool.push({
                group,
                bodyGroup,
                shadowMesh,
                pedestalMesh,
                pedestalMat,
                teamRingMesh,
                teamRingMat,
                rarityAuraRing,
                rarityAuraMat,
                statusRingMesh,
                statusRingMat,
                chargeAuraMesh,
                chargeAuraMat,
                billboardGroup,
                portraitMesh,
                portraitMat,
                hpFillMesh,
                hpFillMat,
                shieldBarBg,
                shieldFillMesh,
                basePedestalColor: new THREE.Color('#2563eb'),
                inUse: false,
                boundUnitId: null,
                boundCardId: null,
            });
        }

        const unitVisualById = new Map<number, UnitVisual>();

        const acquireUnitVisual = (u: ClashUnitEntity): UnitVisual | null => {
            const existing = unitVisualById.get(u.id);
            if (existing) return existing;
            const free = unitPool.find((v) => !v.inUse);
            if (!free) return null;

            free.inUse = true;
            free.boundUnitId = u.id;
            free.group.visible = true;

            const alignColor = ALIGNMENT_PEDESTAL_HEX[u.stats.alignment];
            free.basePedestalColor.set(alignColor);
            free.pedestalMat.color.copy(free.basePedestalColor);
            free.teamRingMat.color.set(
                u.side === 'player' ? '#38bdf8' : '#ef4444'
            );

            free.rarityAuraRing.visible = true;
            free.rarityAuraMat.color.set(u.stats.power.vfxColor);
            free.chargeAuraMat.color.set(u.stats.power.vfxColor);

            if (free.boundCardId !== u.stats.cardId) {
                free.portraitMat.map = getUnitPortraitTexture(u.stats);
                free.portraitMat.needsUpdate = true;
                free.boundCardId = u.stats.cardId;
            }
            free.portraitMat.opacity = u.isClone ? 0.72 : 1.0;

            unitVisualById.set(u.id, free);
            return free;
        };

        // =====================================================================
        // 5. POOLS VFX : PROJECTILES + BOUCLIER CAP + ÉCLAIRS 3D + RAYONS CONTINUS + PARTICULES
        // =====================================================================
        const capShieldTex = trackTex(createCapShieldTexture());
        const capShieldGeom = trackGeom(new THREE.CylinderGeometry(0.46, 0.46, 0.08, 20));
        const capShieldMat = trackMat(
            new THREE.MeshBasicMaterial({ map: capShieldTex })
        );
        const projCoreGeom = trackGeom(new THREE.SphereGeometry(0.18, 8, 8));
        const projHaloGeom = trackGeom(new THREE.SphereGeometry(0.36, 10, 10));
        const beamCoreGeom = trackGeom(new THREE.CylinderGeometry(0.06, 0.09, 1.5, 6));
        beamCoreGeom.rotateX(Math.PI / 2);
        const beamHaloGeom = trackGeom(new THREE.CylinderGeometry(0.16, 0.24, 1.65, 6));
        beamHaloGeom.rotateX(Math.PI / 2);

        const projectilePool: PooledProjectileVisual[] = [];
        for (let i = 0; i < MAX_PROJECTILE_POOL; i++) {
            const orbGroup = new THREE.Group();
            orbGroup.visible = false;
            const orbHaloMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: '#c084fc',
                    transparent: true,
                    opacity: 0.68,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                })
            );
            orbGroup.add(
                new THREE.Mesh(
                    projCoreGeom,
                    trackMat(new THREE.MeshBasicMaterial({ color: '#ffffff' }))
                )
            );
            orbGroup.add(new THREE.Mesh(projHaloGeom, orbHaloMat));
            scene.add(orbGroup);

            const beamGroup = new THREE.Group();
            beamGroup.visible = false;
            const beamHaloMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: '#38bdf8',
                    transparent: true,
                    opacity: 0.72,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                })
            );
            beamGroup.add(
                new THREE.Mesh(
                    beamCoreGeom,
                    trackMat(new THREE.MeshBasicMaterial({ color: '#ffffff' }))
                )
            );
            beamGroup.add(new THREE.Mesh(beamHaloGeom, beamHaloMat));
            scene.add(beamGroup);

            const shieldDiscMesh = new THREE.Mesh(capShieldGeom, capShieldMat);
            shieldDiscMesh.visible = false;
            scene.add(shieldDiscMesh);

            projectilePool.push({
                orbGroup,
                orbHaloMat,
                beamGroup,
                beamHaloMat,
                shieldDiscMesh,
            });
        }

        // Pool Rayons Continus (Iron Man Unibeam / Ultron Encephalo)
        const contBeamInnerGeom = trackGeom(
            new THREE.CylinderGeometry(0.07, 0.07, 1, 8)
        );
        contBeamInnerGeom.rotateX(Math.PI / 2);
        contBeamInnerGeom.translate(0, 0, 0.5);
        const contBeamOuterGeom = trackGeom(
            new THREE.CylinderGeometry(0.18, 0.18, 1, 8)
        );
        contBeamOuterGeom.rotateX(Math.PI / 2);
        contBeamOuterGeom.translate(0, 0, 0.5);

        const continuousBeamPool: PooledContinuousBeam[] = [];
        for (let i = 0; i < MAX_BEAM_CONTINUOUS_POOL; i++) {
            const g = new THREE.Group();
            g.visible = false;
            g.add(
                new THREE.Mesh(
                    contBeamInnerGeom,
                    trackMat(new THREE.MeshBasicMaterial({ color: '#ffffff' }))
                )
            );
            const outerMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: '#38bdf8',
                    transparent: true,
                    opacity: 0.72,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                })
            );
            g.add(new THREE.Mesh(contBeamOuterGeom, outerMat));
            scene.add(g);
            continuousBeamPool.push({ group: g, outerMat });
        }

        // Pool Éclairs 3D Zigzag (Thor / Electro — style Sorcier Électrique!)
        const LIGHTNING_SEGMENTS = 9;
        const lightningPool: PooledLightningBolt[] = [];
        for (let i = 0; i < MAX_LIGHTNING_POOL; i++) {
            const pos = new Float32Array((LIGHTNING_SEGMENTS + 1) * 3);
            const geom = trackGeom(new THREE.BufferGeometry());
            geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
            const mat = trackMat(
                new THREE.LineBasicMaterial({
                    color: '#38bdf8',
                    transparent: true,
                    opacity: 1,
                })
            );
            const line = new THREE.Line(geom, mat);
            line.visible = false;
            scene.add(line);
            lightningPool.push({
                line,
                geom,
                mat,
                active: false,
                life: 0,
                maxLife: 0.24,
            });
        }
        let lightningCursor = 0;
        const spawnLightningBolt = (
            fromX: number,
            fromZ: number,
            toX: number,
            toZ: number,
            colorHex: string
        ) => {
            // Double éclair superposé (blanc + couleur) pour un rendu super vif
            for (let pass = 0; pass < 2; pass++) {
                const bolt = lightningPool[lightningCursor];
                lightningCursor = (lightningCursor + 1) % MAX_LIGHTNING_POOL;
                const attr = bolt.geom.getAttribute('position') as THREE.BufferAttribute;
                for (let s = 0; s <= LIGHTNING_SEGMENTS; s++) {
                    const t = s / LIGHTNING_SEGMENTS;
                    const jitter =
                        s === 0 || s === LIGHTNING_SEGMENTS ? 0 : 0.45;
                    const x =
                        fromX + (toX - fromX) * t + (Math.random() - 0.5) * jitter;
                    const y =
                        1.65 +
                        Math.sin(t * Math.PI) * 0.9 +
                        (Math.random() - 0.5) * jitter;
                    const z =
                        fromZ + (toZ - fromZ) * t + (Math.random() - 0.5) * jitter;
                    attr.setXYZ(s, x, y, z);
                }
                attr.needsUpdate = true;
                bolt.active = true;
                bolt.life = 0.26;
                bolt.maxLife = 0.26;
                bolt.mat.color.set(pass === 0 ? '#ffffff' : colorHex);
                bolt.mat.opacity = 1;
                bolt.line.visible = true;
            }
        };

        // Pool Ondes de choc
        const shockwaveGeom = trackGeom(new THREE.RingGeometry(0.75, 1.0, 28));
        const shockwavePool: PooledShockwave[] = [];
        for (let i = 0; i < MAX_SHOCKWAVE_POOL; i++) {
            const mat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: '#facc15',
                    transparent: true,
                    opacity: 0.85,
                    blending: THREE.AdditiveBlending,
                    side: THREE.DoubleSide,
                    depthWrite: false,
                })
            );
            const mesh = new THREE.Mesh(shockwaveGeom, mat);
            mesh.rotation.x = -Math.PI / 2;
            mesh.visible = false;
            scene.add(mesh);
            shockwavePool.push({
                mesh,
                mat,
                active: false,
                life: 0,
                maxLife: 0.45,
                startRadius: 0.4,
                endRadius: 2.5,
            });
        }
        let shockwaveCursor = 0;
        const spawnShockwave = (
            x: number,
            z: number,
            colorHex: string,
            startRadius: number,
            endRadius: number,
            duration: number
        ) => {
            const s = shockwavePool[shockwaveCursor];
            shockwaveCursor = (shockwaveCursor + 1) % MAX_SHOCKWAVE_POOL;
            s.active = true;
            s.life = duration;
            s.maxLife = duration;
            s.startRadius = startRadius;
            s.endRadius = endRadius;
            s.mat.color.set(colorHex);
            s.mat.opacity = 0.9;
            s.mesh.position.set(x, 0.12, z);
            s.mesh.scale.setScalar(startRadius);
            s.mesh.visible = true;
        };

        // Pool Faisceaux orbitaux
        const dropBeamGeom = trackGeom(
            new THREE.CylinderGeometry(0.35, 0.88, 12, 12, 1, true)
        );
        const dropBeamPool: PooledDropBeam[] = [];
        for (let i = 0; i < MAX_DROP_BEAM_POOL; i++) {
            const mat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: '#38bdf8',
                    transparent: true,
                    opacity: 0.52,
                    blending: THREE.AdditiveBlending,
                    side: THREE.DoubleSide,
                    depthWrite: false,
                })
            );
            const mesh = new THREE.Mesh(dropBeamGeom, mat);
            mesh.visible = false;
            scene.add(mesh);
            dropBeamPool.push({ mesh, mat, active: false, life: 0, maxLife: 0.35 });
        }
        let dropBeamCursor = 0;
        const spawnDropBeam = (x: number, z: number, colorHex: string) => {
            const b = dropBeamPool[dropBeamCursor];
            dropBeamCursor = (dropBeamCursor + 1) % MAX_DROP_BEAM_POOL;
            b.active = true;
            b.life = 0.36;
            b.maxLife = 0.36;
            b.mat.color.set(colorHex);
            b.mat.opacity = 0.55;
            b.mesh.position.set(x, 6.0, z);
            b.mesh.scale.set(1, 1, 1);
            b.mesh.visible = true;
        };

        // Pool Arcs de frappe mêlée
        const slashGeom = trackGeom(
            new THREE.RingGeometry(0.55, 1.2, 14, 1, -0.95, 1.9)
        );
        const slashPool: PooledSlashArc[] = [];
        for (let i = 0; i < MAX_SLASH_POOL; i++) {
            const mat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: '#facc15',
                    transparent: true,
                    opacity: 0.9,
                    blending: THREE.AdditiveBlending,
                    side: THREE.DoubleSide,
                    depthWrite: false,
                })
            );
            const mesh = new THREE.Mesh(slashGeom, mat);
            mesh.rotation.x = -Math.PI / 2;
            mesh.visible = false;
            scene.add(mesh);
            slashPool.push({
                mesh,
                mat,
                active: false,
                life: 0,
                maxLife: 0.22,
                baseAngle: 0,
            });
        }
        let slashCursor = 0;
        const spawnSlashArc = (
            x: number,
            z: number,
            angle: number,
            colorHex: string,
            heavy: boolean
        ) => {
            const sl = slashPool[slashCursor];
            slashCursor = (slashCursor + 1) % MAX_SLASH_POOL;
            sl.active = true;
            sl.life = heavy ? 0.28 : 0.2;
            sl.maxLife = sl.life;
            sl.baseAngle = angle;
            sl.mat.color.set(colorHex);
            sl.mat.opacity = 0.92;
            sl.mesh.position.set(x, 1.1, z);
            sl.mesh.scale.setScalar(heavy ? 1.55 : 1.08);
            sl.mesh.visible = true;
        };

        // Pool Popups Comics
        const popupGeom = trackGeom(new THREE.PlaneGeometry(1.75, 0.88));
        const popupPool: PooledPopup[] = [];
        for (let i = 0; i < MAX_POPUP_POOL; i++) {
            const canvas = document.createElement('canvas');
            canvas.width = 256;
            canvas.height = 128;
            const tex = trackTex(new THREE.CanvasTexture(canvas));
            tex.colorSpace = THREE.SRGBColorSpace;
            const mat = trackMat(
                new THREE.MeshBasicMaterial({
                    map: tex,
                    transparent: true,
                    depthWrite: false,
                    depthTest: false,
                })
            );
            const mesh = new THREE.Mesh(popupGeom, mat);
            mesh.renderOrder = 20;
            mesh.visible = false;
            scene.add(mesh);
            popupPool.push({
                mesh,
                mat,
                tex,
                canvas,
                active: false,
                x: 0,
                y: 0,
                z: 0,
                life: 0,
                maxLife: 0.7,
                scale: 1,
            });
        }
        let popupCursor = 0;
        const spawnPopup = (
            x: number,
            y: number,
            z: number,
            text: string,
            colorHex: string,
            big = false
        ) => {
            const pop = popupPool[popupCursor];
            popupCursor = (popupCursor + 1) % MAX_POPUP_POOL;
            drawPopupCanvas(pop.canvas, text, colorHex, big);
            pop.tex.needsUpdate = true;
            pop.active = true;
            pop.x = x + (Math.random() - 0.5) * 0.45;
            pop.y = y;
            pop.z = z;
            pop.maxLife = big ? 0.95 : 0.65;
            pop.life = pop.maxLife;
            pop.scale = big ? 1.48 : 0.92;
            pop.mat.opacity = 1;
            pop.mesh.position.set(pop.x, pop.y, pop.z);
            pop.mesh.visible = true;
        };

        // Pool Particules InstancedMesh (300)
        const particleGeom = trackGeom(new THREE.OctahedronGeometry(0.2, 0));
        const particleInstanced = new THREE.InstancedMesh(
            particleGeom,
            trackMat(new THREE.MeshBasicMaterial({ color: '#ffffff' })),
            MAX_PARTICLE_POOL
        );
        particleInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        scene.add(particleInstanced);

        const particles: PooledParticle[] = Array.from(
            { length: MAX_PARTICLE_POOL },
            () => ({
                active: false,
                x: 0,
                y: -50,
                z: 0,
                vx: 0,
                vy: 0,
                vz: 0,
                life: 0,
                maxLife: 1,
                scale: 0,
                gravity: 11.5,
                color: new THREE.Color('#ffffff'),
            })
        );
        let particleCursor = 0;

        const scratchDummy = new THREE.Object3D();
        const scratchColor = new THREE.Color();
        const whiteColor = new THREE.Color('#ffffff');
        const hitColor = new THREE.Color('#ffedd5');
        const hpGreen = new THREE.Color('#22c55e');
        const hpAmber = new THREE.Color('#facc15');
        const hpRed = new THREE.Color('#ef4444');
        const raycaster = new THREE.Raycaster();
        const pointerNdc = new THREE.Vector2();
        const intersectPoint = new THREE.Vector3();
        const activeUnitIdsScratch = new Set<number>();

        const spawnParticleBurst = (
            x: number,
            y: number,
            z: number,
            colorHex: string,
            count: number,
            speedScale: number,
            sizeScale: number,
            gravity = 11.5
        ) => {
            for (let i = 0; i < count; i++) {
                const p = particles[particleCursor];
                particleCursor = (particleCursor + 1) % MAX_PARTICLE_POOL;
                const angle = Math.random() * Math.PI * 2;
                const horiz = (0.55 + Math.random() * 1.6) * speedScale;
                p.active = true;
                p.x = x;
                p.y = y;
                p.z = z;
                p.vx = Math.cos(angle) * horiz;
                p.vy = (2.0 + Math.random() * 3.1) * speedScale;
                p.vz = Math.sin(angle) * horiz;
                p.maxLife = 0.4 + Math.random() * 0.42;
                p.life = p.maxLife;
                p.scale = sizeScale * (0.7 + Math.random() * 0.7);
                p.gravity = gravity;
                p.color.set(colorHex);
            }
        };

        scratchDummy.position.set(0, -100, 0);
        scratchDummy.scale.set(0, 0, 0);
        scratchDummy.updateMatrix();
        for (let i = 0; i < MAX_PARTICLE_POOL; i++) {
            particleInstanced.setMatrixAt(i, scratchDummy.matrix);
            particleInstanced.setColorAt(i, whiteColor);
        }
        particleInstanced.instanceMatrix.needsUpdate = true;
        if (particleInstanced.instanceColor) {
            particleInstanced.instanceColor.needsUpdate = true;
        }

        // =====================================================================
        // 6. INTERACTIONS PLATEAU (CLIC & DRAG-DROP)
        // =====================================================================
        let hoverWorldX = 0;
        let hoverWorldZ = 6;
        let hasHoverPoint = false;
        let lastDropSeq = dragDropSignalRef.current.seq;

        const raycastClientPoint = (
            clientX: number,
            clientY: number
        ): boolean => {
            const rect = renderer.domElement.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return false;
            pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
            pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
            raycaster.setFromCamera(pointerNdc, camera);
            const hit = raycaster.ray.intersectPlane(
                raycastPlane,
                intersectPoint
            );
            if (!hit) return false;
            hoverWorldX = intersectPoint.x;
            hoverWorldZ = intersectPoint.z;
            return true;
        };

        const onPointerMove = (e: PointerEvent) => {
            hasHoverPoint = raycastClientPoint(e.clientX, e.clientY);
        };
        const onPointerLeave = () => {
            hasHoverPoint = false;
        };
        const onPointerDown = (e: PointerEvent) => {
            clashSound.unlock();
            const engine = engineRef.current;
            const selIdx = selectedHandIndexRef.current;
            if (!engine || selIdx === null) return;
            if (!raycastClientPoint(e.clientX, e.clientY)) return;

            const deployed = engine.deployPlayerCard(
                selIdx,
                hoverWorldX,
                hoverWorldZ
            );
            if (deployed) {
                onCardDeployedRef.current?.(selIdx);
                onHudSyncRef.current(engine.getHudSnapshot());
            }
        };

        const domEl = renderer.domElement;
        domEl.addEventListener('pointermove', onPointerMove);
        domEl.addEventListener('pointerleave', onPointerLeave);
        domEl.addEventListener('pointerdown', onPointerDown);

        const resizeObserver = new ResizeObserver((entries) => {
            for (const entry of entries) {
                const { width, height } = entry.contentRect;
                if (width > 10 && height > 10) {
                    renderer.setSize(width, height, false);
                    updateCameraFraming(width, height);
                }
            }
        });
        resizeObserver.observe(container);

        // =====================================================================
        // 7. BOUCLE PRINCIPALE
        // =====================================================================
        let shakeIntensity = 0;
        let lastTimeMs = performance.now();
        let hudSyncAccumulator = 0;
        let bannerCounter = 1;
        let matchEndSoundPlayed = false;
        let rafId = 0;

        if (initialEngine) {
            onHudSyncRef.current(initialEngine.getHudSnapshot());
        }

        const animate = (nowMs: number) => {
            if (disposed) return;
            rafId = window.requestAnimationFrame(animate);

            const frameDt = Math.min(
                0.08,
                Math.max(0.001, (nowMs - lastTimeMs) / 1000)
            );
            lastTimeMs = nowMs;

            const engine = engineRef.current;
            if (!engine) return;

            const dropSig = dragDropSignalRef.current;
            if (dropSig.seq !== lastDropSeq) {
                lastDropSeq = dropSig.seq;
                clashSound.unlock();
                if (raycastClientPoint(dropSig.clientX, dropSig.clientY)) {
                    const deployed = engine.deployPlayerCard(
                        dropSig.handIndex,
                        hoverWorldX,
                        hoverWorldZ
                    );
                    if (deployed) {
                        onCardDeployedRef.current?.(dropSig.handIndex);
                        onHudSyncRef.current(engine.getHudSnapshot());
                    }
                }
            }

            engine.step(frameDt);

            if (engine.phase === 'finished' && !matchEndSoundPlayed) {
                matchEndSoundPlayed = true;
                clashSound.playMatchEnd(engine.winner === 'player');
            }

            // Événements VFX + SFX
            const events = engine.consumeEvents();
            let forceHudSync = false;
            for (let i = 0; i < events.length; i++) {
                const ev = events[i];
                if (ev.type === 'unit_spawn') {
                    spawnDropBeam(ev.x, ev.z, ev.colorHex);
                    spawnShockwave(ev.x, ev.z, ev.colorHex, 0.35, 2.2, 0.42);
                    spawnParticleBurst(ev.x, 0.35, ev.z, ev.colorHex, 14, 1.2, 0.95);
                    clashSound.playDeploy(ev.side === 'player');
                } else if (ev.type === 'spawn_slam') {
                    spawnShockwave(ev.x, ev.z, ev.colorHex, 0.45, ev.radius + 0.8, 0.5);
                    spawnParticleBurst(ev.x, 0.6, ev.z, ev.colorHex, 24, 1.8, 1.25);
                    spawnPopup(ev.x, 2.8, ev.z, ev.label, ev.colorHex, true);
                    if (ev.heavy) shakeIntensity = Math.max(shakeIntensity, 0.32);
                    clashSound.playMeleeHit(true);
                } else if (ev.type === 'leap_slam') {
                    spawnShockwave(ev.x, ev.z, ev.colorHex, 0.5, ev.radius + 1.0, 0.52);
                    spawnShockwave(ev.x, ev.z, '#facc15', 0.3, ev.radius * 0.8, 0.38);
                    spawnParticleBurst(ev.x, 0.5, ev.z, ev.colorHex, 26, 2.1, 1.35);
                    spawnPopup(
                        ev.x,
                        2.9,
                        ev.z,
                        ev.heavy ? 'SMASH!' : 'POUNCE!',
                        ev.colorHex,
                        true
                    );
                    if (ev.heavy) shakeIntensity = Math.max(shakeIntensity, 0.45);
                    clashSound.playMeleeHit(true);
                } else if (ev.type === 'lightning_arc') {
                    spawnLightningBolt(
                        ev.fromX,
                        ev.fromZ,
                        ev.toX,
                        ev.toZ,
                        ev.colorHex
                    );
                    spawnParticleBurst(ev.toX, 1.2, ev.toZ, ev.colorHex, 8, 1.2, 0.85);
                } else if (ev.type === 'unit_melee_swing') {
                    spawnSlashArc(ev.x, ev.z, ev.angle, ev.colorHex, ev.heavy);
                    clashSound.playMeleeHit(ev.heavy);
                } else if (ev.type === 'projectile_fired') {
                    clashSound.playLaserShot(ev.isTower);
                } else if (ev.type === 'unit_hit') {
                    if (ev.splashRadius > 0) {
                        spawnShockwave(
                            ev.x,
                            ev.z,
                            ev.colorHex,
                            0.3,
                            ev.splashRadius + 0.5,
                            0.35
                        );
                    }
                    spawnParticleBurst(
                        ev.x,
                        1.05,
                        ev.z,
                        ev.colorHex,
                        ev.splashRadius > 0 ? 14 : 6,
                        ev.splashRadius > 0 ? 1.55 : 0.95,
                        ev.splashRadius > 0 ? 1.15 : 0.7
                    );
                    if (ev.damage >= 60 || ev.isCrit) {
                        spawnPopup(
                            ev.x,
                            2.15,
                            ev.z,
                            ev.isCrit ? `CRIT -${ev.damage}` : `-${ev.damage}`,
                            ev.isCrit ? '#facc15' : '#ffffff',
                            Boolean(ev.isCrit || ev.damage >= 165)
                        );
                    }
                } else if (ev.type === 'unit_heal') {
                    spawnParticleBurst(ev.x, 1.3, ev.z, '#4ade80', 4, 0.65, 0.65, 2.0);
                } else if (ev.type === 'unit_ko') {
                    spawnShockwave(ev.x, ev.z, ev.colorHex, 0.4, 2.5, 0.45);
                    spawnParticleBurst(ev.x, 1.0, ev.z, ev.colorHex, 20, 1.65, 1.1);
                    spawnPopup(ev.x, 2.5, ev.z, 'K.O.!', '#facc15', true);
                    clashSound.playUnitKo();
                } else if (ev.type === 'death_nova') {
                    spawnShockwave(ev.x, ev.z, '#f97316', 0.5, ev.radius + 1.0, 0.6);
                    spawnParticleBurst(ev.x, 1.2, ev.z, '#f97316', 32, 2.3, 1.5);
                    spawnPopup(ev.x, 3.1, ev.z, 'NOVA!', '#f97316', true);
                    shakeIntensity = Math.max(shakeIntensity, 0.45);
                    clashSound.playTowerDestroyed(false);
                } else if (ev.type === 'tower_destroyed') {
                    shakeIntensity = ev.kind === 'qg' ? 0.9 : 0.58;
                    spawnShockwave(ev.x, ev.z, '#facc15', 0.6, 5.5, 0.65);
                    spawnShockwave(ev.x, ev.z, '#ec1d24', 0.4, 3.8, 0.5);
                    spawnParticleBurst(ev.x, 1.8, ev.z, '#facc15', 34, 2.5, 1.7, 9.5);
                    spawnParticleBurst(ev.x, 1.5, ev.z, '#ec1d24', 28, 2.2, 1.5, 9.5);
                    spawnPopup(ev.x, 3.8, ev.z, 'BOOM!', '#facc15', true);
                    clashSound.playTowerDestroyed(ev.kind === 'qg');
                    onBannerEventRef.current?.({
                        id: bannerCounter++,
                        title:
                            ev.kind === 'qg'
                                ? ev.side === 'enemy'
                                    ? 'CITADELLE DÉTRUITE !'
                                    : 'TOUR AVENGERS DÉTRUITE !'
                                : ev.side === 'enemy'
                                  ? 'TOUR ENNEMIE DÉTRUITE !'
                                  : 'TOUR PERDUE !',
                        subtitle:
                            ev.side === 'enemy'
                                ? '+1 Couronne • Zone avancée débloquée'
                                : 'Défends la Tour Avengers !',
                        tone: ev.side === 'enemy' ? 'gold' : 'red',
                    });
                    forceHudSync = true;
                } else if (ev.type === 'phase_banner') {
                    clashSound.playDoubleElixir();
                    onBannerEventRef.current?.({
                        id: bannerCounter++,
                        title:
                            ev.banner === 'double_elixir'
                                ? '×2 ÉLIXIR !'
                                : 'MORT SUBITE !',
                        subtitle:
                            ev.banner === 'double_elixir'
                                ? 'Dernière minute — Charge doublée'
                                : 'La première tour détruite gagne !',
                        tone:
                            ev.banner === 'double_elixir' ? 'purple' : 'red',
                    });
                    forceHudSync = true;
                }
            }

            const tNow = engine.elapsedTime;
            riverTex.offset.x = (tNow * 0.14) % 1;

            // Zones de pose
            const activeCardIdx =
                draggingHandIndexRef.current !== null
                    ? draggingHandIndexRef.current
                    : selectedHandIndexRef.current;

            if (activeCardIdx !== null && engine.phase !== 'finished') {
                deployHighlightGroup.visible = true;
                leftPocketMesh.visible = engine.isEnemyFlankDestroyed('left');
                rightPocketMesh.visible = engine.isEnemyFlankDestroyed('right');
                zoneMat.opacity = 0.2 + Math.sin(tNow * 5.5) * 0.06;
                pocketMat.opacity = zoneMat.opacity;

                const dragPtr = dragPointerRef.current;
                if (draggingHandIndexRef.current !== null && dragPtr) {
                    hasHoverPoint = raycastClientPoint(dragPtr.x, dragPtr.y);
                }

                if (hasHoverPoint) {
                    const clamped = engine.clampPlayerDeployPoint(
                        hoverWorldX,
                        hoverWorldZ
                    );
                    const cardStats = engine.player.hand[activeCardIdx];
                    const canAfford =
                        Boolean(cardStats) &&
                        engine.player.elixir >= cardStats.cost;
                    reticleGroup.visible = true;
                    reticleGroup.position.set(clamped.x, 0, clamped.z);
                    reticleRing.rotation.z = tNow * 2.8;
                    reticleRingMat.color.set(
                        canAfford && clamped.valid ? '#22c55e' : '#ef4444'
                    );
                    const previewRadius = cardStats
                        ? Math.max(
                              1.4,
                              cardStats.power.spawnRadius ?? cardStats.range
                          )
                        : 1.5;
                    rangePreviewMesh.scale.set(previewRadius, previewRadius, 1);
                } else {
                    reticleGroup.visible = false;
                }
            } else {
                deployHighlightGroup.visible = false;
                reticleGroup.visible = false;
            }

            // Mise à jour des 6 Tours Marvel
            for (let i = 0; i < engine.towers.length; i++) {
                const t = engine.towers[i];
                const vis = towerVisuals.get(t.id);
                if (!vis) continue;

                vis.intactGroup.visible = !t.destroyed;
                vis.rubbleGroup.visible = t.destroyed;
                vis.hpBarGroup.visible = !t.destroyed;

                if (!t.destroyed) {
                    const spin = t.active ? 1.9 : 0.65;
                    vis.ringUpper.rotation.z = tNow * spin;
                    vis.ringLower.rotation.z = -tNow * 0.85;
                    vis.coreMesh.rotation.y = tNow * 1.8;
                    vis.coreMesh.scale.setScalar(1 + t.fireFlash * 0.45);
                    if (vis.shieldDome) {
                        vis.shieldDome.visible = !t.active;
                        vis.shieldDome.rotation.y = tNow * 0.35;
                    }

                    vis.bodyMat.color.copy(vis.baseBodyColor);
                    if (t.hitFlash > 0.02) {
                        vis.bodyMat.color.lerp(hitColor, t.hitFlash * 0.78);
                    }
                    vis.coreMat.color.copy(vis.baseCoreColor);
                    if (t.fireFlash > 0.02) {
                        vis.coreMat.color.lerp(whiteColor, t.fireFlash * 0.85);
                    }

                    vis.hpBarGroup.quaternion.copy(camera.quaternion);
                    const ratio = Math.max(0.001, t.hp / t.maxHp);
                    vis.hpFillMesh.scale.x = ratio;
                    vis.hpFillMesh.position.x = -(1 - ratio) * 0.925;
                } else {
                    vis.emberGlowMesh.scale.setScalar(
                        0.92 + Math.sin(tNow * 4 + i) * 0.08
                    );
                }
            }

            // Mise à jour des Unités 3D + Rayons Continus (Iron Man / Ultron)
            activeUnitIdsScratch.clear();
            let beamSlotIdx = 0;

            for (let i = 0; i < engine.units.length; i++) {
                const u = engine.units[i];
                if (!u.alive) continue;
                activeUnitIdsScratch.add(u.id);

                const vis = acquireUnitVisual(u);
                if (!vis) continue;

                // Hauteur de bond parabolique (Hulk Méga Chevalier / Venom / Spider-Man)
                const leapArcY = u.isLeaping
                    ? Math.sin(u.leapProgress * Math.PI) * u.leapPeakHeight
                    : 0;

                const lunge = Math.sin(u.attackAnim * Math.PI) * 0.48;
                const lungeX = Math.sin(u.facingAngle) * lunge;
                const lungeZ = Math.cos(u.facingAngle) * lunge;

                const bobY =
                    u.isLeaping || u.stunTimer > 0
                        ? 0
                        : u.isMoving
                          ? Math.abs(Math.sin(u.walkPhase)) * 0.17
                          : Math.sin(tNow * 2.8 + u.id) * 0.035;
                const spawnDropY = u.spawnAnim * u.spawnAnim * 3.4;

                vis.group.position.set(
                    u.x + u.knockX + lungeX,
                    0,
                    u.z + u.knockZ + lungeZ
                );
                vis.bodyGroup.position.y = bobY + spawnDropY + leapArcY;
                vis.bodyGroup.scale.setScalar(u.stats.scale);

                // Ombre au sol rétrécit quand Hulk est haut dans les airs
                const shadowScale =
                    u.stats.scale * Math.max(0.45, 1 - leapArcY * 0.11);
                vis.shadowMesh.scale.setScalar(shadowScale);

                if (vis.rarityAuraRing.visible) {
                    vis.rarityAuraRing.rotation.z = tNow * 1.8;
                }

                // Indicateurs visuels Stun / Slow / Charge
                if (u.stunTimer > 0) {
                    vis.statusRingMesh.visible = true;
                    vis.statusRingMat.color.set('#facc15');
                    vis.statusRingMesh.rotation.z = tNow * 9;
                } else if (u.slowTimer > 0) {
                    vis.statusRingMesh.visible = true;
                    vis.statusRingMat.color.set('#e0f2fe');
                    vis.statusRingMesh.rotation.z = tNow * 2.2;
                } else {
                    vis.statusRingMesh.visible = false;
                }

                vis.chargeAuraMesh.visible = u.isCharging;
                if (u.isCharging) {
                    vis.chargeAuraMesh.rotation.y = tNow * 6;
                }

                vis.billboardGroup.quaternion.copy(camera.quaternion);
                vis.portraitMesh.rotation.z = u.isLeaping
                    ? Math.sin(u.leapProgress * Math.PI) * 0.18
                    : u.isMoving
                      ? Math.sin(u.walkPhase) * 0.075
                      : 0;

                vis.pedestalMat.color.copy(vis.basePedestalColor);
                if (u.hitFlash > 0.02) {
                    vis.pedestalMat.color.lerp(whiteColor, u.hitFlash * 0.85);
                    vis.portraitMat.color
                        .copy(whiteColor)
                        .lerp(hitColor, u.hitFlash * 0.65);
                } else {
                    vis.portraitMat.color.copy(whiteColor);
                }

                const hpRatio = Math.max(0.001, u.hp / u.maxHp);
                vis.hpFillMesh.scale.x = hpRatio;
                vis.hpFillMesh.position.x = -(1 - hpRatio) * 0.62;
                if (u.side === 'player') {
                    vis.hpFillMat.color.copy(
                        hpRatio > 0.5 ? hpGreen : hpRatio > 0.25 ? hpAmber : hpRed
                    );
                } else {
                    vis.hpFillMat.color.copy(hpRed);
                }

                // Barre de bouclier absorbant (Cap / Doom)
                if (u.maxShieldHp > 0 && u.shieldHp > 0) {
                    const shRatio = Math.max(0.01, u.shieldHp / u.maxShieldHp);
                    vis.shieldBarBg.visible = true;
                    vis.shieldFillMesh.visible = true;
                    vis.shieldFillMesh.scale.x = shRatio;
                    vis.shieldFillMesh.position.x = -(1 - shRatio) * 0.62;
                } else {
                    vis.shieldBarBg.visible = false;
                    vis.shieldFillMesh.visible = false;
                }

                // Rayon continu Iron Man / Ultron
                if (u.beamActive && beamSlotIdx < MAX_BEAM_CONTINUOUS_POOL) {
                    const bSlot = continuousBeamPool[beamSlotIdx++];
                    const dist = Math.hypot(
                        u.beamTargetX - u.x,
                        u.beamTargetZ - u.z
                    );
                    const ramp = 1 + Math.min(1, u.beamLockTime / 3.0) * 1.35;
                    bSlot.group.visible = true;
                    bSlot.group.position.set(u.x, 1.65, u.z);
                    bSlot.group.lookAt(u.beamTargetX, 1.35, u.beamTargetZ);
                    bSlot.group.scale.set(ramp, ramp, Math.max(0.4, dist));
                    bSlot.outerMat.color.set(u.stats.power.vfxColor);
                }
            }

            // Cacher les slots de rayons continus inutilisés
            for (let k = beamSlotIdx; k < MAX_BEAM_CONTINUOUS_POOL; k++) {
                continuousBeamPool[k].group.visible = false;
            }

            for (const [uid, vis] of unitVisualById.entries()) {
                if (!activeUnitIdsScratch.has(uid)) {
                    vis.inUse = false;
                    vis.boundUnitId = null;
                    vis.group.visible = false;
                    unitVisualById.delete(uid);
                }
            }

            // Pool Projectiles (dont Bouclier tournoyant de Captain America)
            for (let i = 0; i < MAX_PROJECTILE_POOL; i++) {
                const slot = projectilePool[i];
                const proj = engine.projectiles[i];
                if (proj && proj.alive) {
                    if (proj.isShieldThrow) {
                        slot.orbGroup.visible = false;
                        slot.beamGroup.visible = false;
                        slot.shieldDiscMesh.visible = true;
                        slot.shieldDiscMesh.position.set(proj.x, proj.y, proj.z);
                        slot.shieldDiscMesh.rotation.y = tNow * 18;
                    } else if (proj.isTowerShot) {
                        slot.orbGroup.visible = false;
                        slot.shieldDiscMesh.visible = false;
                        slot.beamGroup.visible = true;
                        slot.beamGroup.position.set(proj.x, proj.y, proj.z);
                        slot.beamGroup.lookAt(proj.targetX, 1.1, proj.targetZ);
                        slot.beamHaloMat.color.set(proj.colorHex);
                    } else {
                        slot.beamGroup.visible = false;
                        slot.shieldDiscMesh.visible = false;
                        slot.orbGroup.visible = true;
                        slot.orbGroup.position.set(proj.x, proj.y, proj.z);
                        slot.orbHaloMat.color.set(proj.colorHex);
                        const pulse = 1 + Math.sin(tNow * 22) * 0.18;
                        slot.orbGroup.scale.setScalar(
                            proj.splashRadius > 0 ? pulse * 1.4 : pulse
                        );
                    }
                } else {
                    slot.orbGroup.visible = false;
                    slot.beamGroup.visible = false;
                    slot.shieldDiscMesh.visible = false;
                }
            }

            // Pool Éclairs 3D (Thor / Electro)
            for (let i = 0; i < MAX_LIGHTNING_POOL; i++) {
                const bolt = lightningPool[i];
                if (!bolt.active) continue;
                bolt.life -= frameDt;
                if (bolt.life <= 0) {
                    bolt.active = false;
                    bolt.line.visible = false;
                } else {
                    bolt.mat.opacity = bolt.life / bolt.maxLife;
                }
            }

            // Pool Ondes de choc
            for (let i = 0; i < MAX_SHOCKWAVE_POOL; i++) {
                const s = shockwavePool[i];
                if (!s.active) continue;
                s.life -= frameDt;
                if (s.life <= 0) {
                    s.active = false;
                    s.mesh.visible = false;
                    continue;
                }
                const progress = 1 - s.life / s.maxLife;
                const radius =
                    s.startRadius + (s.endRadius - s.startRadius) * progress;
                s.mesh.scale.setScalar(radius);
                s.mat.opacity = (1 - progress) * 0.85;
            }

            // Pool Faisceaux orbitaux
            for (let i = 0; i < MAX_DROP_BEAM_POOL; i++) {
                const b = dropBeamPool[i];
                if (!b.active) continue;
                b.life -= frameDt;
                if (b.life <= 0) {
                    b.active = false;
                    b.mesh.visible = false;
                    continue;
                }
                const ratio = b.life / b.maxLife;
                b.mesh.scale.set(ratio * 1.15, 1, ratio * 1.15);
                b.mat.opacity = ratio * 0.55;
            }

            // Pool Arcs mêlée
            for (let i = 0; i < MAX_SLASH_POOL; i++) {
                const sl = slashPool[i];
                if (!sl.active) continue;
                sl.life -= frameDt;
                if (sl.life <= 0) {
                    sl.active = false;
                    sl.mesh.visible = false;
                    continue;
                }
                const p = 1 - sl.life / sl.maxLife;
                sl.mesh.rotation.z = -sl.baseAngle + (p - 0.5) * 1.6;
                sl.mat.opacity = (1 - p) * 0.92;
            }

            // Pool Popups Comics
            for (let i = 0; i < MAX_POPUP_POOL; i++) {
                const pop = popupPool[i];
                if (!pop.active) continue;
                pop.life -= frameDt;
                if (pop.life <= 0) {
                    pop.active = false;
                    pop.mesh.visible = false;
                    continue;
                }
                const p = 1 - pop.life / pop.maxLife;
                pop.y += frameDt * 2.2;
                pop.mesh.position.set(pop.x, pop.y, pop.z);
                pop.mesh.quaternion.copy(camera.quaternion);
                const popScale =
                    pop.scale *
                    (p < 0.2 ? 0.7 + (p / 0.2) * 0.45 : 1.15 - p * 0.2);
                pop.mesh.scale.setScalar(popScale);
                pop.mat.opacity = p > 0.6 ? Math.max(0, (1 - p) / 0.4) : 1;
            }

            // Pool Particules
            let anyParticleUpdated = false;
            for (let i = 0; i < MAX_PARTICLE_POOL; i++) {
                const p = particles[i];
                if (!p.active) continue;
                anyParticleUpdated = true;
                p.life -= frameDt;
                if (p.life <= 0) {
                    p.active = false;
                    scratchDummy.position.set(0, -100, 0);
                    scratchDummy.scale.set(0, 0, 0);
                    scratchDummy.updateMatrix();
                    particleInstanced.setMatrixAt(i, scratchDummy.matrix);
                    continue;
                }
                p.vy -= p.gravity * frameDt;
                p.x += p.vx * frameDt;
                p.y = Math.max(0.08, p.y + p.vy * frameDt);
                p.z += p.vz * frameDt;

                const tNorm = p.life / p.maxLife;
                scratchDummy.position.set(p.x, p.y, p.z);
                scratchDummy.rotation.set(p.life * 7, p.life * 6, 0);
                scratchDummy.scale.setScalar(p.scale * tNorm);
                scratchDummy.updateMatrix();
                particleInstanced.setMatrixAt(i, scratchDummy.matrix);
                scratchColor.copy(p.color);
                particleInstanced.setColorAt(i, scratchColor);
            }
            if (anyParticleUpdated) {
                particleInstanced.instanceMatrix.needsUpdate = true;
                if (particleInstanced.instanceColor) {
                    particleInstanced.instanceColor.needsUpdate = true;
                }
            }

            // Micro-shake caméra
            if (shakeIntensity > 0.005) {
                const sx = (Math.random() - 0.5) * 2 * shakeIntensity;
                const sy = (Math.random() - 0.5) * 1.6 * shakeIntensity;
                camera.position.set(
                    baseCamPos.x + sx,
                    baseCamPos.y + sy,
                    baseCamPos.z
                );
                camera.lookAt(baseLookAt);
                shakeIntensity *= Math.pow(0.025, frameDt);
            } else {
                camera.position.copy(baseCamPos);
                camera.lookAt(baseLookAt);
            }

            renderer.render(scene, camera);

            hudSyncAccumulator += frameDt;
            if (
                forceHudSync ||
                engine.phase === 'finished' ||
                hudSyncAccumulator >= 0.095
            ) {
                hudSyncAccumulator = 0;
                onHudSyncRef.current(engine.getHudSnapshot());
            }
        };

        rafId = window.requestAnimationFrame(animate);

        return () => {
            disposed = true;
            window.cancelAnimationFrame(rafId);
            resizeObserver.disconnect();
            domEl.removeEventListener('pointermove', onPointerMove);
            domEl.removeEventListener('pointerleave', onPointerLeave);
            domEl.removeEventListener('pointerdown', onPointerDown);

            disposableGeoms.forEach((g) => g.dispose());
            disposableMats.forEach((m) => m.dispose());
            disposableTexs.forEach((t) => t.dispose());
            renderer.dispose();
            if (container.contains(domEl)) {
                container.removeChild(domEl);
            }
        };
    }, [
        dragDropSignalRef,
        dragPointerRef,
        draggingHandIndexRef,
        engineRef,
        matchKey,
        selectedHandIndexRef,
    ]);

    return (
        <div
            ref={mountRef}
            className="h-full w-full select-none touch-none cursor-crosshair"
        />
    );
});
