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
    CLASH_ROLE_META,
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
    ringMid: THREE.Mesh;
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
    pedestalMesh: THREE.Mesh;
    pedestalMat: THREE.MeshStandardMaterial;
    teamRingMesh: THREE.Mesh;
    teamRingMat: THREE.MeshBasicMaterial;
    rarityAuraRing: THREE.Mesh;
    rarityAuraMat: THREE.MeshBasicMaterial;
    roleTankShield: THREE.Mesh;
    roleMageOrbs: THREE.Group;
    roleRushChevron: THREE.Mesh;
    billboardGroup: THREE.Group;
    portraitMesh: THREE.Mesh;
    portraitMat: THREE.MeshBasicMaterial;
    hpFillMesh: THREE.Mesh;
    hpFillMat: THREE.MeshBasicMaterial;
    basePedestalColor: THREE.Color;
    inUse: boolean;
    boundUnitId: number | null;
    boundCardId: number | null;
}

interface PooledProjectileVisual {
    orbGroup: THREE.Group;
    orbCoreMat: THREE.MeshBasicMaterial;
    orbHaloMat: THREE.MeshBasicMaterial;
    beamGroup: THREE.Group;
    beamCoreMat: THREE.MeshBasicMaterial;
    beamHaloMat: THREE.MeshBasicMaterial;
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
    heavy: boolean;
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
const MAX_PARTICLE_POOL = 280;
const MAX_UNIT_POOL = 44;
const MAX_SHOCKWAVE_POOL = 24;
const MAX_BEAM_POOL = 12;
const MAX_SLASH_POOL = 16;
const MAX_POPUP_POOL = 18;

// =============================================================================
// TEXTURES PROCÉDURALES HAUTE RÉSOLUTION (0 ASSET EXTERNE REQUIS)
// =============================================================================

function createArenaFloorTexture(): THREE.CanvasTexture {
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

        // 1. Dalles tactiques Battleworld : côté Ennemi (crimson-ardoise) vs Joueur (S.H.I.E.L.D. bleu-acier)
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const isDark = (r + c) % 2 === 0;
                const isEnemyHalf = r < rows / 2;
                if (isEnemyHalf) {
                    ctx.fillStyle = isDark ? '#1a121d' : '#221726';
                } else {
                    ctx.fillStyle = isDark ? '#0f1f2e' : '#14293c';
                }
                ctx.fillRect(c * cw, r * ch, cw + 1, ch + 1);

                // Micro-biseau de dalle métallique
                ctx.strokeStyle = isEnemyHalf
                    ? 'rgba(236, 29, 36, 0.08)'
                    : 'rgba(56, 189, 248, 0.09)';
                ctx.lineWidth = 2;
                ctx.strokeRect(c * cw + 2, r * ch + 2, cw - 4, ch - 4);
            }
        }

        // 2. Halo radial ambiant autour des 2 camps
        const topGlow = ctx.createRadialGradient(w / 2, h * 0.14, 40, w / 2, h * 0.14, w * 0.65);
        topGlow.addColorStop(0, 'rgba(236, 29, 36, 0.24)');
        topGlow.addColorStop(1, 'rgba(236, 29, 36, 0)');
        ctx.fillStyle = topGlow;
        ctx.fillRect(0, 0, w, h / 2);

        const botGlow = ctx.createRadialGradient(w / 2, h * 0.86, 40, w / 2, h * 0.86, w * 0.65);
        botGlow.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
        botGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = botGlow;
        ctx.fillRect(0, h / 2, w, h / 2);

        // 3. Chaussées blindées des 2 voies + raccords QG
        const laneLeftX =
            w * ((CLASH_ARENA.leftLaneX + CLASH_ARENA.halfWidth) / (CLASH_ARENA.halfWidth * 2));
        const laneRightX =
            w * ((CLASH_ARENA.rightLaneX + CLASH_ARENA.halfWidth) / (CLASH_ARENA.halfWidth * 2));
        const laneW = 104;

        const drawLaneRoad = (lx: number) => {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
            ctx.fillRect(lx - laneW / 2, 130, laneW, h - 260);
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.28)';
            ctx.lineWidth = 3;
            ctx.strokeRect(lx - laneW / 2, 130, laneW, h - 260);

            // Chevrons lumineux directionnels vers la rivière
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.22)';
            ctx.lineWidth = 4;
            for (let y = 260; y < h - 260; y += 140) {
                if (Math.abs(y - h / 2) < 120) continue;
                const dir = y > h / 2 ? -1 : 1;
                ctx.beginPath();
                ctx.moveTo(lx - 22, y - dir * 12);
                ctx.lineTo(lx, y + dir * 10);
                ctx.lineTo(lx + 22, y - dir * 12);
                ctx.stroke();
            }
        };
        drawLaneRoad(laneLeftX);
        drawLaneRoad(laneRightX);

        // Conduits d'énergie reliant QG <-> Tours de Flanc
        ctx.strokeStyle = 'rgba(236, 29, 36, 0.42)';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(laneLeftX, 240);
        ctx.lineTo(w / 2, 175);
        ctx.lineTo(laneRightX, 240);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(laneLeftX, h - 240);
        ctx.lineTo(w / 2, h - 175);
        ctx.lineTo(laneRightX, h - 240);
        ctx.stroke();

        // Emblèmes circulaires au sol sous les 6 emplacements de tours
        const towerMarks: Array<[number, number, string, number]> = [
            [laneLeftX, h * 0.205, 'rgba(236,29,36,0.4)', 78],
            [laneRightX, h * 0.205, 'rgba(236,29,36,0.4)', 78],
            [w / 2, h * 0.095, 'rgba(250,204,21,0.45)', 106],
            [laneLeftX, h * 0.795, 'rgba(56,189,248,0.4)', 78],
            [laneRightX, h * 0.795, 'rgba(56,189,248,0.4)', 78],
            [w / 2, h * 0.905, 'rgba(250,204,21,0.45)', 106],
        ];
        for (const [mx, my, col, rad] of towerMarks) {
            ctx.beginPath();
            ctx.arc(mx, my, rad, 0, Math.PI * 2);
            ctx.strokeStyle = col;
            ctx.lineWidth = 5;
            ctx.stroke();
        }

        // Trame comics subtile sur les bordures
        ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
        for (let y = 24; y < h; y += 36) {
            ctx.beginPath();
            ctx.arc(24, y, 4, 0, Math.PI * 2);
            ctx.arc(w - 24, y, 4, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
}

function createRiverBaseTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const grad = ctx.createLinearGradient(0, 0, 0, 128);
        grad.addColorStop(0, '#082f49');
        grad.addColorStop(0.25, '#0369a1');
        grad.addColorStop(0.5, '#0ea5e9');
        grad.addColorStop(0.75, '#0369a1');
        grad.addColorStop(1, '#082f49');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 512, 128);

        ctx.fillStyle = 'rgba(125, 211, 252, 0.28)';
        for (let i = 0; i < 32; i++) {
            const x = (i * 47) % 512;
            const y = 12 + ((i * 23) % 104);
            const rw = 36 + (i % 5) * 16;
            ctx.beginPath();
            ctx.ellipse(x, y, rw, 3.5, 0, 0, Math.PI * 2);
            ctx.fill();
            if (x + rw > 512) {
                ctx.beginPath();
                ctx.ellipse(x - 512, y, rw, 3.5, 0, 0, Math.PI * 2);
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

function createRiverShimmerTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        ctx.clearRect(0, 0, 512, 128);
        for (let i = 0; i < 22; i++) {
            const x = (i * 71) % 512;
            const y = 16 + ((i * 37) % 96);
            const g = ctx.createLinearGradient(x - 36, y, x + 36, y);
            g.addColorStop(0, 'rgba(224,242,254,0)');
            g.addColorStop(0.5, 'rgba(224,242,254,0.55)');
            g.addColorStop(1, 'rgba(224,242,254,0)');
            ctx.fillStyle = g;
            ctx.fillRect(x - 36, y - 2, 72, 4);
        }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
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
    const isHighRarity =
        stats.rarity === 'mythic' || stats.rarity === 'legendary';

    ctx.clearRect(0, 0, w, h);

    // Ombre comics + cadre métallique de rareté
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(8, 8, w - 16, h - 16, 28);
    ctx.fillStyle = '#070a12';
    ctx.fill();

    // Dégradé métallique du cadre
    const borderGrad = ctx.createLinearGradient(0, 0, w, h);
    if (stats.rarity === 'mythic') {
        borderGrad.addColorStop(0, '#ec1d24');
        borderGrad.addColorStop(0.5, '#facc15');
        borderGrad.addColorStop(1, '#ec1d24');
    } else if (stats.rarity === 'legendary') {
        borderGrad.addColorStop(0, '#fef08a');
        borderGrad.addColorStop(0.5, '#f59e0b');
        borderGrad.addColorStop(1, '#fde047');
    } else {
        borderGrad.addColorStop(0, frameHex);
        borderGrad.addColorStop(1, '#ffffff');
    }
    ctx.lineWidth = isHighRarity ? 13 : 10;
    ctx.strokeStyle = borderGrad;
    ctx.stroke();

    // Liséré noir comics extérieur
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#000000';
    ctx.stroke();

    // Clip intérieur illustration
    ctx.beginPath();
    ctx.roundRect(18, 18, w - 36, h - 36, 20);
    ctx.clip();

    const bg = ctx.createRadialGradient(w / 2, h * 0.35, 16, w / 2, h * 0.45, h * 0.6);
    bg.addColorStop(0, isHighRarity ? '#3b1525' : '#1e293b');
    bg.addColorStop(1, '#070a12');
    ctx.fillStyle = bg;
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
        ctx.fillText(stats.card.name.slice(0, 2).toUpperCase(), w / 2, h / 2 - 14);
    }

    // Reflet diagonal brillant sur les Légendaires & Mythiques
    if (isHighRarity) {
        const sheen = ctx.createLinearGradient(0, 0, w, h);
        sheen.addColorStop(0, 'rgba(255,255,255,0)');
        sheen.addColorStop(0.45, 'rgba(250,204,21,0.16)');
        sheen.addColorStop(0.55, 'rgba(255,255,255,0.22)');
        sheen.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sheen;
        ctx.fillRect(18, 18, w - 36, h - 36);
    }

    // Dégradé bas + Plaque de nom comics
    const botGrad = ctx.createLinearGradient(0, h * 0.56, 0, h);
    botGrad.addColorStop(0, 'rgba(7,9,15,0)');
    botGrad.addColorStop(0.55, 'rgba(7,9,15,0.82)');
    botGrad.addColorStop(1, 'rgba(7,9,15,0.98)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(18, h * 0.56, w - 36, h * 0.44);

    ctx.fillStyle = isHighRarity ? '#fef08a' : '#ffffff';
    ctx.font = 'italic 900 32px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#000000';
    ctx.strokeText(stats.card.name.toUpperCase(), w / 2, h - 26, w - 48);
    ctx.fillText(stats.card.name.toUpperCase(), w / 2, h - 26, w - 48);

    // Badge Rôle haut-gauche
    ctx.fillStyle = 'rgba(0,0,0,0.88)';
    ctx.fillRect(24, 24, 114, 34);
    ctx.strokeStyle = CLASH_ROLE_META[stats.role].accentHex;
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, 114, 34);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 17px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
        CLASH_ROLE_META[stats.role].shortLabel.toUpperCase(),
        81,
        42
    );

    // Pastille Alignement haut-droite
    ctx.beginPath();
    ctx.arc(w - 44, 42, 16, 0, Math.PI * 2);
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
        ? 'italic 900 58px Impact, sans-serif'
        : 'italic 900 44px Impact, sans-serif';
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
        renderer.toneMappingExposure = 1.18;
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.display = 'block';
        container.innerHTML = '';
        container.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        scene.background = new THREE.Color('#050812');
        scene.fog = new THREE.FogExp2('#050812', 0.0135);

        const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.5, 130);
        const baseCamPos = new THREE.Vector3(0, 23.2, 22.4);
        const baseLookAt = new THREE.Vector3(0, 0, 1.3);

        const updateCameraFraming = (w: number, h: number) => {
            const aspect = Math.max(0.55, w / Math.max(1, h));
            camera.aspect = aspect;
            if (aspect < 0.85) {
                baseCamPos.set(0, 29.8, 27.8);
                baseLookAt.set(0, 0, 1.0);
            } else if (aspect < 1.25) {
                baseCamPos.set(0, 25.8, 24.4);
                baseLookAt.set(0, 0, 1.2);
            } else {
                baseCamPos.set(0, 22.6, 21.6);
                baseLookAt.set(0, 0, 1.35);
            }
            camera.position.copy(baseCamPos);
            camera.lookAt(baseLookAt);
            camera.updateProjectionMatrix();
        };
        updateCameraFraming(initW, initH);

        // Éclairage cinématique Battleworld
        const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x1e112a, 1.15);
        scene.add(hemi);

        const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.8);
        dirLight.position.set(13, 28, 16);
        dirLight.castShadow = true;
        dirLight.shadow.mapSize.set(1024, 1024);
        dirLight.shadow.camera.near = 5;
        dirLight.shadow.camera.far = 70;
        dirLight.shadow.camera.left = -16;
        dirLight.shadow.camera.right = 16;
        dirLight.shadow.camera.top = 20;
        dirLight.shadow.camera.bottom = -20;
        scene.add(dirLight);

        const playerRimLight = new THREE.PointLight(0x38bdf8, 2.8, 34);
        playerRimLight.position.set(0, 6.5, 15.5);
        scene.add(playerRimLight);

        const enemyRimLight = new THREE.PointLight(0xec1d24, 2.8, 34);
        enemyRimLight.position.set(0, 6.5, -15.5);
        scene.add(enemyRimLight);

        const riverGlowLight = new THREE.PointLight(0x0ea5e9, 1.8, 24);
        riverGlowLight.position.set(0, 2.5, 0);
        scene.add(riverGlowLight);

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

        // =====================================================================
        // 0. CHAMP D'ÉTOILES COSMIQUES BATTLEWORLD
        // =====================================================================
        const starCount = 260;
        const starPositions = new Float32Array(starCount * 3);
        for (let i = 0; i < starCount; i++) {
            starPositions[i * 3] = (Math.random() - 0.5) * 84;
            starPositions[i * 3 + 1] = -8 + Math.random() * 24;
            starPositions[i * 3 + 2] = (Math.random() - 0.5) * 84;
        }
        const starGeom = trackGeom(new THREE.BufferGeometry());
        starGeom.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
        const starMat = trackMat(
            new THREE.PointsMaterial({
                color: '#bae6fd',
                size: 0.24,
                transparent: true,
                opacity: 0.65,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            })
        );
        const starField = new THREE.Points(starGeom, starMat);
        scene.add(starField);

        // =====================================================================
        // 1. ÎLE FLOTTANTE, PLATEAU TACTIQUE, PYLÔNES, RIVIÈRE & 2 PONTS ARCHÉS
        // =====================================================================
        const floorTex = trackTex(createArenaFloorTexture());
        const boardGeom = trackGeom(
            new THREE.BoxGeometry(
                CLASH_ARENA.halfWidth * 2,
                1.0,
                CLASH_ARENA.halfLength * 2
            )
        );
        const boardMat = trackMat(
            new THREE.MeshStandardMaterial({
                map: floorTex,
                roughness: 0.72,
                metalness: 0.22,
            })
        );
        const boardMesh = new THREE.Mesh(boardGeom, boardMat);
        boardMesh.position.set(0, -0.5, 0);
        boardMesh.receiveShadow = true;
        scene.add(boardMesh);

        // Socle flottant biseauté sous le plateau
        const islandUnderGeom = trackGeom(
            new THREE.BoxGeometry(
                CLASH_ARENA.halfWidth * 2 - 1.2,
                2.2,
                CLASH_ARENA.halfLength * 2 - 1.2
            )
        );
        const islandUnderMat = trackMat(
            new THREE.MeshStandardMaterial({
                color: '#090d18',
                roughness: 0.85,
                metalness: 0.35,
            })
        );
        const islandUnder = new THREE.Mesh(islandUnderGeom, islandUnderMat);
        islandUnder.position.set(0, -2.1, 0);
        scene.add(islandUnder);

        const raycastPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

        // Murs blindés périmétriques + Néons de camp
        const borderMat = trackMat(
            new THREE.MeshStandardMaterial({
                color: '#0f172a',
                roughness: 0.35,
                metalness: 0.78,
            })
        );
        const sideWallGeom = trackGeom(
            new THREE.BoxGeometry(0.85, 1.35, CLASH_ARENA.halfLength * 2 + 1.7)
        );
        const leftWall = new THREE.Mesh(sideWallGeom, borderMat);
        leftWall.position.set(-CLASH_ARENA.halfWidth - 0.42, 0.1, 0);
        scene.add(leftWall);
        const rightWall = new THREE.Mesh(sideWallGeom, borderMat);
        rightWall.position.set(CLASH_ARENA.halfWidth + 0.42, 0.1, 0);
        scene.add(rightWall);

        const endWallGeom = trackGeom(
            new THREE.BoxGeometry(CLASH_ARENA.halfWidth * 2 + 1.7, 1.35, 0.85)
        );
        const topWall = new THREE.Mesh(endWallGeom, borderMat);
        topWall.position.set(0, 0.1, -CLASH_ARENA.halfLength - 0.42);
        scene.add(topWall);
        const botWall = new THREE.Mesh(endWallGeom, borderMat);
        botWall.position.set(0, 0.1, CLASH_ARENA.halfLength + 0.42);
        scene.add(botWall);

        // Bandeaux néon sur les murs (Rouge côté Bot, Cyan côté Joueur)
        const neonSideGeom = trackGeom(
            new THREE.BoxGeometry(0.14, 0.18, CLASH_ARENA.halfLength - 0.5)
        );
        const neonBlueMat = trackMat(
            new THREE.MeshBasicMaterial({ color: '#38bdf8' })
        );
        const neonRedMat = trackMat(
            new THREE.MeshBasicMaterial({ color: '#ec1d24' })
        );
        for (const sx of [-CLASH_ARENA.halfWidth - 0.05, CLASH_ARENA.halfWidth + 0.05]) {
            const topStrip = new THREE.Mesh(neonSideGeom, neonRedMat);
            topStrip.position.set(sx, 0.82, -CLASH_ARENA.halfLength / 2 - 0.2);
            scene.add(topStrip);

            const botStrip = new THREE.Mesh(neonSideGeom, neonBlueMat);
            botStrip.position.set(sx, 0.82, CLASH_ARENA.halfLength / 2 + 0.2);
            scene.add(botStrip);
        }

        // 4 Pylônes d'énergie lumineux aux 4 coins du stade
        const pylonCrystals: THREE.Mesh[] = [];
        const pylonBaseGeom = trackGeom(new THREE.CylinderGeometry(0.55, 0.82, 2.2, 6));
        const pylonCrystalGeom = trackGeom(new THREE.OctahedronGeometry(0.42, 0));
        const pylonBeamGeom = trackGeom(new THREE.CylinderGeometry(0.08, 0.55, 4.2, 8, 1, true));

        const corners: Array<[number, number, string]> = [
            [-CLASH_ARENA.halfWidth - 0.55, -CLASH_ARENA.halfLength - 0.55, '#ec1d24'],
            [CLASH_ARENA.halfWidth + 0.55, -CLASH_ARENA.halfLength - 0.55, '#ec1d24'],
            [-CLASH_ARENA.halfWidth - 0.55, CLASH_ARENA.halfLength + 0.55, '#38bdf8'],
            [CLASH_ARENA.halfWidth + 0.55, CLASH_ARENA.halfLength + 0.55, '#38bdf8'],
        ];
        for (const [cx, cz, hex] of corners) {
            const pylon = new THREE.Group();
            pylon.position.set(cx, 0, cz);
            const pBase = new THREE.Mesh(pylonBaseGeom, borderMat);
            pBase.position.y = 1.1;
            pylon.add(pBase);

            const cMat = trackMat(new THREE.MeshBasicMaterial({ color: hex }));
            const crystal = new THREE.Mesh(pylonCrystalGeom, cMat);
            crystal.position.y = 2.8;
            pylon.add(crystal);
            pylonCrystals.push(crystal);

            const bMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: hex,
                    transparent: true,
                    opacity: 0.14,
                    blending: THREE.AdditiveBlending,
                    side: THREE.DoubleSide,
                    depthWrite: false,
                })
            );
            const beam = new THREE.Mesh(pylonBeamGeom, bMat);
            beam.position.y = 4.6;
            pylon.add(beam);
            scene.add(pylon);
        }

        // Rivière cosmique double-couche animée
        const riverTex = trackTex(createRiverBaseTexture());
        riverTex.repeat.set(3, 1);
        const riverShimmerTex = trackTex(createRiverShimmerTexture());
        riverShimmerTex.repeat.set(3, 1);

        const riverGeom = trackGeom(
            new THREE.PlaneGeometry(
                CLASH_ARENA.halfWidth * 2,
                CLASH_ARENA.riverHalfDepth * 2
            )
        );
        const riverMat = trackMat(
            new THREE.MeshStandardMaterial({
                map: riverTex,
                roughness: 0.14,
                metalness: 0.4,
                emissive: new THREE.Color('#0284c7'),
                emissiveIntensity: 0.42,
            })
        );
        const riverMesh = new THREE.Mesh(riverGeom, riverMat);
        riverMesh.rotation.x = -Math.PI / 2;
        riverMesh.position.set(0, 0.03, 0);
        scene.add(riverMesh);

        const riverShimmerMat = trackMat(
            new THREE.MeshBasicMaterial({
                map: riverShimmerTex,
                transparent: true,
                opacity: 0.72,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            })
        );
        const riverShimmerMesh = new THREE.Mesh(riverGeom, riverShimmerMat);
        riverShimmerMesh.rotation.x = -Math.PI / 2;
        riverShimmerMesh.position.set(0, 0.045, 0);
        scene.add(riverShimmerMesh);

        // Berges métalliques lumineuses
        const bankGeom = trackGeom(
            new THREE.BoxGeometry(CLASH_ARENA.halfWidth * 2, 0.18, 0.28)
        );
        const bankMat = trackMat(
            new THREE.MeshStandardMaterial({
                color: '#0f172a',
                roughness: 0.5,
                metalness: 0.65,
            })
        );
        const bankN = new THREE.Mesh(bankGeom, bankMat);
        bankN.position.set(0, 0.06, -CLASH_ARENA.riverHalfDepth);
        scene.add(bankN);
        const bankS = new THREE.Mesh(bankGeom, bankMat);
        bankS.position.set(0, 0.06, CLASH_ARENA.riverHalfDepth);
        scene.add(bankS);

        // 2 Ponts blindés avec arches dorées et bandeaux lumineux
        const bridgeDeckGeom = trackGeom(
            new THREE.BoxGeometry(CLASH_ARENA.bridgeHalfWidth * 2, 0.24, 2.95)
        );
        const bridgeDeckMat = trackMat(
            new THREE.MeshStandardMaterial({
                color: '#263244',
                roughness: 0.45,
                metalness: 0.65,
            })
        );
        const bridgeGuideGeom = trackGeom(new THREE.PlaneGeometry(0.24, 2.85));
        const bridgeGuideMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: '#facc15',
                transparent: true,
                opacity: 0.75,
            })
        );
        const bridgeArchGeom = trackGeom(
            new THREE.TorusGeometry(1.42, 0.08, 8, 20, Math.PI)
        );
        const bridgeGoldMat = trackMat(
            new THREE.MeshStandardMaterial({
                color: '#facc15',
                roughness: 0.22,
                metalness: 0.88,
            })
        );
        const bollardGeom = trackGeom(new THREE.CylinderGeometry(0.12, 0.15, 0.52, 8));

        for (const bx of [CLASH_ARENA.leftLaneX, CLASH_ARENA.rightLaneX]) {
            const bridgeGroup = new THREE.Group();
            const deck = new THREE.Mesh(bridgeDeckGeom, bridgeDeckMat);
            deck.position.y = 0.16;
            deck.receiveShadow = true;
            deck.castShadow = true;
            bridgeGroup.add(deck);

            const guide = new THREE.Mesh(bridgeGuideGeom, bridgeGuideMat);
            guide.rotation.x = -Math.PI / 2;
            guide.position.y = 0.29;
            bridgeGroup.add(guide);

            // Arches latérales dorées
            for (const side of [-1, 1]) {
                const arch = new THREE.Mesh(bridgeArchGeom, bridgeGoldMat);
                arch.rotation.y = Math.PI / 2;
                arch.position.set(
                    side * (CLASH_ARENA.bridgeHalfWidth - 0.08),
                    0.26,
                    0
                );
                bridgeGroup.add(arch);

                for (const bz of [-1.35, 1.35]) {
                    const post = new THREE.Mesh(bollardGeom, bridgeGoldMat);
                    post.position.set(
                        side * (CLASH_ARENA.bridgeHalfWidth - 0.08),
                        0.4,
                        bz
                    );
                    bridgeGroup.add(post);
                }
            }

            bridgeGroup.position.set(bx, 0, 0);
            scene.add(bridgeGroup);
        }

        // =====================================================================
        // 2. ZONES DE POSE SURLIGNÉES + RÉTICULE DE PLACEMENT 3D
        // =====================================================================
        const deployHighlightGroup = new THREE.Group();
        deployHighlightGroup.visible = false;
        scene.add(deployHighlightGroup);

        const zoneMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: '#22c55e',
                transparent: true,
                opacity: 0.2,
                depthWrite: false,
            })
        );
        const mainZoneGeom = trackGeom(
            new THREE.PlaneGeometry(
                CLASH_ARENA.halfWidth * 2 - 1.4,
                CLASH_ARENA.deployMaxZ - CLASH_ARENA.deployMinZ
            )
        );
        const mainZoneMesh = new THREE.Mesh(mainZoneGeom, zoneMat);
        mainZoneMesh.rotation.x = -Math.PI / 2;
        mainZoneMesh.position.set(
            0,
            0.06,
            (CLASH_ARENA.deployMinZ + CLASH_ARENA.deployMaxZ) / 2
        );
        deployHighlightGroup.add(mainZoneMesh);

        const pocketMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: '#facc15',
                transparent: true,
                opacity: 0.22,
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
        leftPocketMesh.position.set(
            -CLASH_ARENA.halfWidth / 2 + 0.1,
            0.06,
            pocketCenterZ
        );
        leftPocketMesh.visible = false;
        deployHighlightGroup.add(leftPocketMesh);

        const rightPocketMesh = new THREE.Mesh(pocketGeom, pocketMat);
        rightPocketMesh.rotation.x = -Math.PI / 2;
        rightPocketMesh.position.set(
            CLASH_ARENA.halfWidth / 2 - 0.1,
            0.06,
            pocketCenterZ
        );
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
            trackGeom(new THREE.RingGeometry(0.62, 0.88, 28)),
            reticleRingMat
        );
        reticleRing.rotation.x = -Math.PI / 2;
        reticleRing.position.y = 0.1;
        reticleGroup.add(reticleRing);

        const reticleBeaconMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: '#22c55e',
                transparent: true,
                opacity: 0.28,
                blending: THREE.AdditiveBlending,
                side: THREE.DoubleSide,
                depthWrite: false,
            })
        );
        const reticleBeacon = new THREE.Mesh(
            trackGeom(new THREE.CylinderGeometry(0.15, 0.6, 3.2, 12, 1, true)),
            reticleBeaconMat
        );
        reticleBeacon.position.y = 1.6;
        reticleGroup.add(reticleBeacon);

        const rangePreviewMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: '#38bdf8',
                transparent: true,
                opacity: 0.22,
                side: THREE.DoubleSide,
                depthWrite: false,
            })
        );
        const rangePreviewMesh = new THREE.Mesh(
            trackGeom(new THREE.RingGeometry(0.93, 1.0, 36)),
            rangePreviewMat
        );
        rangePreviewMesh.rotation.x = -Math.PI / 2;
        rangePreviewMesh.position.y = 0.085;
        reticleGroup.add(rangePreviewMesh);

        // =====================================================================
        // 3. TOURS 3D SCULPTÉES (ANNEAUX GYROSCOPIQUES, BOUCLIER QG, CRATÈRE)
        // =====================================================================
        const towerVisuals = new Map<string, TowerVisual>();
        const hpBarBgGeom = trackGeom(new THREE.PlaneGeometry(1.85, 0.25));
        const hpBarFillGeom = trackGeom(new THREE.PlaneGeometry(1.75, 0.17));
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

            const baseBodyColor = new THREE.Color(
                isPlayer ? '#16355a' : '#4a1019'
            );
            const baseCoreColor = new THREE.Color(
                isPlayer ? '#38bdf8' : '#ec1d24'
            );

            const bodyMat = trackMat(
                new THREE.MeshStandardMaterial({
                    color: baseBodyColor.clone(),
                    roughness: 0.3,
                    metalness: 0.72,
                })
            );
            const trimMat = trackMat(
                new THREE.MeshStandardMaterial({
                    color: isQg ? '#facc15' : '#cbd5e1',
                    roughness: 0.22,
                    metalness: 0.9,
                })
            );
            const coreMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: baseCoreColor.clone(),
                })
            );

            const baseRadius = isQg ? 1.6 : 1.22;
            const towerHeight = isQg ? 3.25 : 2.45;

            // Socle octogonal blindé + 4 contreforts verticaux
            const plinth = new THREE.Mesh(
                trackGeom(
                    new THREE.CylinderGeometry(
                        baseRadius * 0.95,
                        baseRadius * 1.18,
                        0.72,
                        8
                    )
                ),
                trimMat
            );
            plinth.position.y = 0.36;
            plinth.castShadow = true;
            plinth.receiveShadow = true;
            intactGroup.add(plinth);

            const body = new THREE.Mesh(
                trackGeom(
                    new THREE.CylinderGeometry(
                        baseRadius * 0.74,
                        baseRadius * 0.88,
                        towerHeight,
                        8
                    )
                ),
                bodyMat
            );
            body.position.y = 0.72 + towerHeight / 2;
            body.castShadow = true;
            body.receiveShadow = true;
            intactGroup.add(body);

            // 4 contreforts architecturaux autour du fût
            const ribGeom = trackGeom(
                new THREE.BoxGeometry(0.22, towerHeight * 0.92, 0.36)
            );
            for (let r = 0; r < 4; r++) {
                const ang = (r / 4) * Math.PI * 2 + Math.PI / 4;
                const rib = new THREE.Mesh(ribGeom, trimMat);
                rib.position.set(
                    Math.cos(ang) * baseRadius * 0.78,
                    0.72 + towerHeight / 2,
                    Math.sin(ang) * baseRadius * 0.78
                );
                rib.rotation.y = -ang;
                intactGroup.add(rib);
            }

            // Couronne supérieure
            const crown = new THREE.Mesh(
                trackGeom(
                    new THREE.CylinderGeometry(
                        baseRadius * 0.92,
                        baseRadius * 0.75,
                        0.4,
                        8
                    )
                ),
                trimMat
            );
            crown.position.y = 0.72 + towerHeight + 0.16;
            crown.castShadow = true;
            intactGroup.add(crown);

            // Réacteur / Cristal énergétique flottant au sommet
            const coreMesh = new THREE.Mesh(
                trackGeom(new THREE.OctahedronGeometry(isQg ? 0.6 : 0.45, 0)),
                coreMat
            );
            coreMesh.position.y = 0.72 + towerHeight + 0.95;
            intactGroup.add(coreMesh);

            // 3 Anneaux d'énergie gyroscopiques
            const ringMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: baseCoreColor.clone(),
                    transparent: true,
                    opacity: 0.88,
                    blending: THREE.AdditiveBlending,
                })
            );
            const ringUpper = new THREE.Mesh(
                trackGeom(
                    new THREE.TorusGeometry(isQg ? 1.02 : 0.78, 0.065, 8, 28)
                ),
                ringMat
            );
            ringUpper.position.y = 0.72 + towerHeight + 0.92;
            ringUpper.rotation.x = Math.PI / 2;
            intactGroup.add(ringUpper);

            const ringMid = new THREE.Mesh(
                trackGeom(
                    new THREE.TorusGeometry(isQg ? 0.82 : 0.62, 0.045, 8, 24)
                ),
                ringMat
            );
            ringMid.position.y = 0.72 + towerHeight + 0.92;
            ringMid.rotation.x = Math.PI / 3;
            intactGroup.add(ringMid);

            const ringLower = new THREE.Mesh(
                trackGeom(
                    new THREE.TorusGeometry(baseRadius * 1.12, 0.06, 8, 28)
                ),
                ringMat
            );
            ringLower.position.y = 0.76;
            ringLower.rotation.x = Math.PI / 2;
            intactGroup.add(ringLower);

            // Dôme de bouclier holographique sur le QG tant qu'il est en veille
            let shieldDome: THREE.Mesh | null = null;
            if (isQg) {
                const domeMat = trackMat(
                    new THREE.MeshBasicMaterial({
                        color: baseCoreColor.clone(),
                        transparent: true,
                        opacity: 0.14,
                        wireframe: true,
                        blending: THREE.AdditiveBlending,
                        depthWrite: false,
                    })
                );
                shieldDome = new THREE.Mesh(
                    trackGeom(new THREE.SphereGeometry(2.15, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.65)),
                    domeMat
                );
                shieldDome.position.y = 0.5;
                intactGroup.add(shieldDome);
            }

            // Cratère & braises incandescentes après destruction
            const rubbleMat = trackMat(
                new THREE.MeshStandardMaterial({
                    color: '#181c26',
                    roughness: 0.92,
                    metalness: 0.25,
                })
            );
            const rubbleBase = new THREE.Mesh(
                trackGeom(
                    new THREE.CylinderGeometry(
                        baseRadius * 0.9,
                        baseRadius * 1.12,
                        0.36,
                        8
                    )
                ),
                rubbleMat
            );
            rubbleBase.position.y = 0.18;
            rubbleGroup.add(rubbleBase);

            const emberGlowMesh = new THREE.Mesh(
                trackGeom(new THREE.CircleGeometry(baseRadius * 0.72, 16)),
                trackMat(
                    new THREE.MeshBasicMaterial({
                        color: '#f97316',
                        transparent: true,
                        opacity: 0.65,
                        blending: THREE.AdditiveBlending,
                    })
                )
            );
            emberGlowMesh.rotation.x = -Math.PI / 2;
            emberGlowMesh.position.y = 0.37;
            rubbleGroup.add(emberGlowMesh);

            for (let k = 0; k < 5; k++) {
                const chunk = new THREE.Mesh(
                    trackGeom(
                        new THREE.DodecahedronGeometry(0.28 + (k % 2) * 0.12, 0)
                    ),
                    rubbleMat
                );
                const ang = (k / 5) * Math.PI * 2 + 0.3;
                chunk.position.set(
                    Math.cos(ang) * 0.65,
                    0.35,
                    Math.sin(ang) * 0.65
                );
                rubbleGroup.add(chunk);
            }

            // Barre de PV 3D au-dessus de la tour
            const hpBarGroup = new THREE.Group();
            hpBarGroup.position.set(0, 0.72 + towerHeight + 2.0, 0);
            const hpBg = new THREE.Mesh(hpBarBgGeom, hpBarBgMat);
            hpBarGroup.add(hpBg);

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
                ringMid,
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
        // 4. PORTRAITS 3D HAUTE DÉFINITION + POOL D'UNITÉS AVEC ACCESSOIRES DE RÔLE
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

        const unitPedestalGeom = trackGeom(
            new THREE.CylinderGeometry(0.64, 0.76, 0.28, 20)
        );
        const unitTeamRingGeom = trackGeom(
            new THREE.RingGeometry(0.74, 0.9, 24)
        );
        const rarityAuraGeom = trackGeom(
            new THREE.RingGeometry(0.92, 1.08, 24)
        );
        const unitPortraitGeom = trackGeom(new THREE.PlaneGeometry(1.48, 1.84));
        const unitHpBgGeom = trackGeom(new THREE.PlaneGeometry(1.26, 0.18));
        const unitHpFillGeom = trackGeom(new THREE.PlaneGeometry(1.18, 0.12));

        // Géométries partagées pour les accessoires de rôle 3D
        const tankShieldGeom = trackGeom(
            new THREE.CylinderGeometry(0.86, 0.86, 0.85, 12, 1, true, -0.7, 1.4)
        );
        const tankShieldMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: '#facc15',
                transparent: true,
                opacity: 0.32,
                blending: THREE.AdditiveBlending,
                side: THREE.DoubleSide,
                depthWrite: false,
            })
        );
        const mageOrbGeom = trackGeom(new THREE.SphereGeometry(0.14, 8, 8));
        const mageOrbMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: '#c084fc',
                transparent: true,
                opacity: 0.9,
            })
        );
        const rushChevronGeom = trackGeom(new THREE.TorusGeometry(0.84, 0.045, 6, 18));
        const rushChevronMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: '#38bdf8',
                transparent: true,
                opacity: 0.65,
                blending: THREE.AdditiveBlending,
            })
        );

        const unitPool: UnitVisual[] = [];
        for (let i = 0; i < MAX_UNIT_POOL; i++) {
            const group = new THREE.Group();
            group.visible = false;

            const pedestalMat = trackMat(
                new THREE.MeshStandardMaterial({
                    color: '#2563eb',
                    roughness: 0.25,
                    metalness: 0.72,
                })
            );
            const pedestalMesh = new THREE.Mesh(unitPedestalGeom, pedestalMat);
            pedestalMesh.position.y = 0.14;
            pedestalMesh.castShadow = true;
            pedestalMesh.receiveShadow = true;
            group.add(pedestalMesh);

            const teamRingMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: '#38bdf8',
                    side: THREE.DoubleSide,
                })
            );
            const teamRingMesh = new THREE.Mesh(unitTeamRingGeom, teamRingMat);
            teamRingMesh.rotation.x = -Math.PI / 2;
            teamRingMesh.position.y = 0.045;
            group.add(teamRingMesh);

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
            rarityAuraRing.position.y = 0.06;
            rarityAuraRing.visible = false;
            group.add(rarityAuraRing);

            // Accessoires 3D selon le rôle
            const roleTankShield = new THREE.Mesh(tankShieldGeom, tankShieldMat);
            roleTankShield.position.y = 0.72;
            roleTankShield.visible = false;
            group.add(roleTankShield);

            const roleMageOrbs = new THREE.Group();
            roleMageOrbs.position.y = 1.2;
            const orbA = new THREE.Mesh(mageOrbGeom, mageOrbMat);
            orbA.position.set(0.85, 0.1, 0);
            const orbB = new THREE.Mesh(mageOrbGeom, mageOrbMat);
            orbB.position.set(-0.85, -0.1, 0);
            roleMageOrbs.add(orbA, orbB);
            roleMageOrbs.visible = false;
            group.add(roleMageOrbs);

            const roleRushChevron = new THREE.Mesh(rushChevronGeom, rushChevronMat);
            roleRushChevron.rotation.x = Math.PI / 2;
            roleRushChevron.position.y = 0.35;
            roleRushChevron.visible = false;
            group.add(roleRushChevron);

            const billboardGroup = new THREE.Group();
            billboardGroup.position.set(0, 1.24, 0);
            group.add(billboardGroup);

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
            hpBg.position.set(0, 1.15, 0.02);
            billboardGroup.add(hpBg);

            const hpFillMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: '#22c55e',
                    side: THREE.DoubleSide,
                })
            );
            const hpFillMesh = new THREE.Mesh(unitHpFillGeom, hpFillMat);
            hpFillMesh.position.set(0, 1.15, 0.03);
            billboardGroup.add(hpFillMesh);

            scene.add(group);
            unitPool.push({
                group,
                pedestalMesh,
                pedestalMat,
                teamRingMesh,
                teamRingMat,
                rarityAuraRing,
                rarityAuraMat,
                roleTankShield,
                roleMageOrbs,
                roleRushChevron,
                billboardGroup,
                portraitMesh,
                portraitMat,
                hpFillMesh,
                hpFillMat,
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

            const showAura =
                u.stats.rarity === 'epic' ||
                u.stats.rarity === 'legendary' ||
                u.stats.rarity === 'mythic';
            free.rarityAuraRing.visible = showAura;
            if (showAura) {
                free.rarityAuraMat.color.set(RARITY_FRAME_HEX[u.stats.rarity]);
            }

            free.roleTankShield.visible = u.stats.role === 'tank';
            free.roleMageOrbs.visible = u.stats.role === 'mage';
            free.roleRushChevron.visible = u.stats.role === 'rush';

            if (free.boundCardId !== u.stats.cardId) {
                free.portraitMat.map = getUnitPortraitTexture(u.stats);
                free.portraitMat.needsUpdate = true;
                free.boundCardId = u.stats.cardId;
            }

            unitVisualById.set(u.id, free);
            return free;
        };

        // =====================================================================
        // 5. POOLS VFX (PROJECTILES, ONDES DE CHOC, FAISCEAUX, SLASH, POPUPS, PARTICULES)
        // =====================================================================
        // 5a. Projectiles double-couche (noyau blanc + halo additif)
        const projCoreGeom = trackGeom(new THREE.SphereGeometry(0.16, 8, 8));
        const projHaloGeom = trackGeom(new THREE.SphereGeometry(0.32, 10, 10));
        const beamCoreGeom = trackGeom(new THREE.CylinderGeometry(0.06, 0.09, 1.45, 6));
        beamCoreGeom.rotateX(Math.PI / 2);
        const beamHaloGeom = trackGeom(new THREE.CylinderGeometry(0.15, 0.22, 1.6, 6));
        beamHaloGeom.rotateX(Math.PI / 2);

        const projectilePool: PooledProjectileVisual[] = [];
        for (let i = 0; i < MAX_PROJECTILE_POOL; i++) {
            const orbGroup = new THREE.Group();
            orbGroup.visible = false;
            const orbCoreMat = trackMat(new THREE.MeshBasicMaterial({ color: '#ffffff' }));
            const orbHaloMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: '#c084fc',
                    transparent: true,
                    opacity: 0.65,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                })
            );
            orbGroup.add(new THREE.Mesh(projCoreGeom, orbCoreMat));
            orbGroup.add(new THREE.Mesh(projHaloGeom, orbHaloMat));
            scene.add(orbGroup);

            const beamGroup = new THREE.Group();
            beamGroup.visible = false;
            const beamCoreMat = trackMat(new THREE.MeshBasicMaterial({ color: '#ffffff' }));
            const beamHaloMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: '#38bdf8',
                    transparent: true,
                    opacity: 0.68,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                })
            );
            beamGroup.add(new THREE.Mesh(beamCoreGeom, beamCoreMat));
            beamGroup.add(new THREE.Mesh(beamHaloGeom, beamHaloMat));
            scene.add(beamGroup);

            projectilePool.push({
                orbGroup,
                orbCoreMat,
                orbHaloMat,
                beamGroup,
                beamCoreMat,
                beamHaloMat,
            });
        }

        // 5b. Ondes de choc au sol (Shockwave Pool)
        const shockwaveGeom = trackGeom(new THREE.RingGeometry(0.76, 1.0, 28));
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
            s.mat.opacity = 0.85;
            s.mesh.position.set(x, 0.11, z);
            s.mesh.scale.setScalar(startRadius);
            s.mesh.visible = true;
        };

        // 5c. Faisceaux de déploiement orbital (Drop Beam Pool)
        const dropBeamGeom = trackGeom(
            new THREE.CylinderGeometry(0.35, 0.85, 11, 12, 1, true)
        );
        const dropBeamPool: PooledDropBeam[] = [];
        for (let i = 0; i < MAX_BEAM_POOL; i++) {
            const mat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: '#38bdf8',
                    transparent: true,
                    opacity: 0.5,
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
        let beamCursor = 0;
        const spawnDropBeam = (x: number, z: number, colorHex: string) => {
            const b = dropBeamPool[beamCursor];
            beamCursor = (beamCursor + 1) % MAX_BEAM_POOL;
            b.active = true;
            b.life = 0.36;
            b.maxLife = 0.36;
            b.mat.color.set(colorHex);
            b.mat.opacity = 0.52;
            b.mesh.position.set(x, 5.5, z);
            b.mesh.scale.set(1, 1, 1);
            b.mesh.visible = true;
        };

        // 5d. Arcs de frappe mêlée 3D (Slash Arc Pool)
        const slashGeom = trackGeom(
            new THREE.RingGeometry(0.55, 1.15, 14, 1, -0.95, 1.9)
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
                heavy: false,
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
            sl.heavy = heavy;
            sl.mat.color.set(colorHex);
            sl.mat.opacity = 0.9;
            sl.mesh.position.set(x, 1.05, z);
            sl.mesh.scale.setScalar(heavy ? 1.45 : 1.05);
            sl.mesh.visible = true;
        };

        // 5e. Popups flottants Comics (-DMG, KO!, BOOM!)
        const popupGeom = trackGeom(new THREE.PlaneGeometry(1.65, 0.82));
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
            pop.x = x + (Math.random() - 0.5) * 0.5;
            pop.y = y;
            pop.z = z;
            pop.maxLife = big ? 0.95 : 0.65;
            pop.life = pop.maxLife;
            pop.scale = big ? 1.45 : 0.92;
            pop.mat.opacity = 1;
            pop.mesh.position.set(pop.x, pop.y, pop.z);
            pop.mesh.visible = true;
        };

        // 5f. Pool de Particules InstancedMesh (280 particules, 0 allocation/frame)
        const particleGeom = trackGeom(new THREE.OctahedronGeometry(0.19, 0));
        const particleMat = trackMat(
            new THREE.MeshBasicMaterial({ color: '#ffffff' })
        );
        const particleInstanced = new THREE.InstancedMesh(
            particleGeom,
            particleMat,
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

        // Objets scratch pré-alloués (0 allocation dans animate())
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
                const horiz = (0.55 + Math.random() * 1.55) * speedScale;
                p.active = true;
                p.x = x;
                p.y = y;
                p.z = z;
                p.vx = Math.cos(angle) * horiz;
                p.vy = (1.9 + Math.random() * 3.1) * speedScale;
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
        // 6. INTERACTIONS SOURIS / TACTILE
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
        // 7. BOUCLE PRINCIPALE (TICK FIXE + VFX + RENDU 3D)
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

            // Drag-and-drop depuis le HUD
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

            // Consommer les événements simulation -> VFX + SFX + Bannières
            const events = engine.consumeEvents();
            let forceHudSync = false;
            for (let i = 0; i < events.length; i++) {
                const ev = events[i];
                if (ev.type === 'unit_spawn') {
                    spawnDropBeam(ev.x, ev.z, ev.colorHex);
                    spawnShockwave(ev.x, ev.z, ev.colorHex, 0.35, 2.2, 0.42);
                    spawnParticleBurst(ev.x, 0.35, ev.z, ev.colorHex, 14, 1.2, 0.95);
                    clashSound.playDeploy(ev.side === 'player');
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
                        ev.splashRadius > 0 ? 16 : 7,
                        ev.splashRadius > 0 ? 1.6 : 1.0,
                        ev.splashRadius > 0 ? 1.2 : 0.72
                    );
                    if (ev.damage >= 55) {
                        spawnPopup(
                            ev.x,
                            2.1,
                            ev.z,
                            `-${ev.damage}`,
                            ev.splashRadius > 0 ? '#e879f9' : '#fef08a',
                            ev.damage >= 135
                        );
                    }
                } else if (ev.type === 'unit_ko') {
                    spawnShockwave(ev.x, ev.z, ev.colorHex, 0.4, 2.6, 0.45);
                    spawnParticleBurst(ev.x, 1.0, ev.z, ev.colorHex, 22, 1.7, 1.15);
                    spawnParticleBurst(ev.x, 1.1, ev.z, '#facc15', 10, 1.45, 0.95);
                    spawnPopup(ev.x, 2.4, ev.z, 'K.O.!', '#facc15', true);
                    clashSound.playUnitKo();
                } else if (ev.type === 'tower_destroyed') {
                    shakeIntensity = ev.kind === 'qg' ? 0.85 : 0.55;
                    spawnShockwave(ev.x, ev.z, '#facc15', 0.6, 5.4, 0.65);
                    spawnShockwave(ev.x, ev.z, '#ec1d24', 0.4, 3.8, 0.5);
                    spawnParticleBurst(ev.x, 1.8, ev.z, '#facc15', 32, 2.5, 1.7, 9.5);
                    spawnParticleBurst(ev.x, 1.5, ev.z, '#ec1d24', 28, 2.2, 1.5, 9.5);
                    spawnPopup(ev.x, 3.5, ev.z, 'BOOM!', '#facc15', true);
                    clashSound.playTowerDestroyed(ev.kind === 'qg');
                    onBannerEventRef.current?.({
                        id: bannerCounter++,
                        title:
                            ev.kind === 'qg'
                                ? 'QG DÉTRUIT !'
                                : ev.side === 'enemy'
                                  ? 'TOUR ENNEMIE DÉTRUITE !'
                                  : 'TOUR PERDUE !',
                        subtitle:
                            ev.side === 'enemy'
                                ? '+1 Couronne • Zone avancée débloquée'
                                : 'Défends ton QG !',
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

            // Animation ambiance stade (étoiles, rivière double couche, pylônes)
            starField.rotation.y = tNow * 0.015;
            riverTex.offset.x = (tNow * 0.14) % 1;
            riverShimmerTex.offset.x = (tNow * 0.28) % 1;
            riverGlowLight.intensity = 1.6 + Math.sin(tNow * 2.5) * 0.35;
            for (let i = 0; i < pylonCrystals.length; i++) {
                pylonCrystals[i].rotation.y = tNow * 1.4 + i;
                pylonCrystals[i].position.y = 2.8 + Math.sin(tNow * 2.4 + i) * 0.18;
            }

            // Zones de pose & réticule 3D
            const activeCardIdx =
                draggingHandIndexRef.current !== null
                    ? draggingHandIndexRef.current
                    : selectedHandIndexRef.current;

            if (activeCardIdx !== null && engine.phase !== 'finished') {
                deployHighlightGroup.visible = true;
                leftPocketMesh.visible = engine.isEnemyFlankDestroyed('left');
                rightPocketMesh.visible = engine.isEnemyFlankDestroyed('right');
                zoneMat.opacity = 0.18 + Math.sin(tNow * 5.5) * 0.06;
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
                    const validPlacement = canAfford && clamped.valid;
                    reticleGroup.visible = true;
                    reticleGroup.position.set(clamped.x, 0, clamped.z);
                    reticleRing.rotation.z = tNow * 2.8;
                    const colHex = validPlacement ? '#22c55e' : '#ef4444';
                    reticleRingMat.color.set(colHex);
                    reticleBeaconMat.color.set(colHex);
                    const previewRadius = cardStats
                        ? Math.max(1.2, cardStats.range)
                        : 1.5;
                    rangePreviewMesh.scale.set(previewRadius, previewRadius, 1);
                } else {
                    reticleGroup.visible = false;
                }
            } else {
                deployHighlightGroup.visible = false;
                reticleGroup.visible = false;
            }

            // Mise à jour des 6 Tours 3D
            for (let i = 0; i < engine.towers.length; i++) {
                const t = engine.towers[i];
                const vis = towerVisuals.get(t.id);
                if (!vis) continue;

                vis.intactGroup.visible = !t.destroyed;
                vis.rubbleGroup.visible = t.destroyed;
                vis.hpBarGroup.visible = !t.destroyed;

                if (!t.destroyed) {
                    const spin = t.active ? 1.85 : 0.6;
                    vis.ringUpper.rotation.z = tNow * spin;
                    vis.ringMid.rotation.y = -tNow * spin * 1.2;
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
                    vis.hpFillMesh.position.x = -(1 - ratio) * 0.875;
                } else {
                    vis.emberGlowMesh.scale.setScalar(
                        0.92 + Math.sin(tNow * 4 + i) * 0.08
                    );
                }
            }

            // Mise à jour des Unités 3D
            activeUnitIdsScratch.clear();
            for (let i = 0; i < engine.units.length; i++) {
                const u = engine.units[i];
                if (!u.alive) continue;
                activeUnitIdsScratch.add(u.id);

                const vis = acquireUnitVisual(u);
                if (!vis) continue;

                const lunge = Math.sin(u.attackAnim * Math.PI) * 0.48;
                const lungeX = Math.sin(u.facingAngle) * lunge;
                const lungeZ = Math.cos(u.facingAngle) * lunge;

                const bobY = u.isMoving
                    ? Math.abs(Math.sin(u.walkPhase)) * 0.17
                    : Math.sin(tNow * 2.8 + u.id) * 0.035;
                const spawnDropY = u.spawnAnim * u.spawnAnim * 3.4;
                const squashY =
                    u.spawnAnim > 0.01
                        ? 1 + Math.sin(u.spawnAnim * Math.PI) * 0.18
                        : 1;
                const scaleFactor = u.stats.scale;

                vis.group.position.set(
                    u.x + u.knockX + lungeX,
                    bobY + spawnDropY,
                    u.z + u.knockZ + lungeZ
                );
                vis.group.scale.set(
                    scaleFactor,
                    scaleFactor * squashY,
                    scaleFactor
                );

                // Animations des accessoires de rôle
                if (vis.rarityAuraRing.visible) {
                    vis.rarityAuraRing.rotation.z = tNow * 1.8;
                }
                if (vis.roleTankShield.visible) {
                    vis.roleTankShield.rotation.y = u.facingAngle;
                }
                if (vis.roleMageOrbs.visible) {
                    vis.roleMageOrbs.rotation.y = tNow * 3.2 + u.id;
                }
                if (vis.roleRushChevron.visible) {
                    vis.roleRushChevron.scale.setScalar(
                        0.95 + Math.sin(tNow * 9 + u.id) * 0.1
                    );
                }

                vis.billboardGroup.quaternion.copy(camera.quaternion);
                vis.portraitMesh.rotation.z = u.isMoving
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
                vis.hpFillMesh.position.x = -(1 - hpRatio) * 0.59;
                if (u.side === 'player') {
                    vis.hpFillMat.color.copy(
                        hpRatio > 0.5 ? hpGreen : hpRatio > 0.25 ? hpAmber : hpRed
                    );
                } else {
                    vis.hpFillMat.color.copy(hpRed);
                }
            }

            for (const [uid, vis] of unitVisualById.entries()) {
                if (!activeUnitIdsScratch.has(uid)) {
                    vis.inUse = false;
                    vis.boundUnitId = null;
                    vis.group.visible = false;
                    unitVisualById.delete(uid);
                }
            }

            // Pool Projectiles double-couche
            for (let i = 0; i < MAX_PROJECTILE_POOL; i++) {
                const slot = projectilePool[i];
                const proj = engine.projectiles[i];
                if (proj && proj.alive) {
                    if (proj.isTowerShot) {
                        slot.orbGroup.visible = false;
                        slot.beamGroup.visible = true;
                        slot.beamGroup.position.set(proj.x, proj.y, proj.z);
                        slot.beamGroup.lookAt(proj.targetX, 1.0, proj.targetZ);
                        slot.beamHaloMat.color.set(proj.colorHex);
                    } else {
                        slot.beamGroup.visible = false;
                        slot.orbGroup.visible = true;
                        slot.orbGroup.position.set(proj.x, proj.y, proj.z);
                        slot.orbHaloMat.color.set(proj.colorHex);
                        const pulse = 1 + Math.sin(tNow * 22) * 0.18;
                        slot.orbGroup.scale.setScalar(
                            proj.splashRadius > 0 ? pulse * 1.45 : pulse
                        );
                    }
                } else {
                    slot.orbGroup.visible = false;
                    slot.beamGroup.visible = false;
                }
            }

            // Pool Ondes de choc au sol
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
                s.mat.opacity = (1 - progress) * 0.82;
            }

            // Pool Faisceaux orbitaux
            for (let i = 0; i < MAX_BEAM_POOL; i++) {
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

            // Pool Arcs de frappe mêlée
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

            // Pool Popups flottants Comics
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
                pop.y += frameDt * 2.1;
                pop.mesh.position.set(pop.x, pop.y, pop.z);
                pop.mesh.quaternion.copy(camera.quaternion);
                const popScale =
                    pop.scale * (p < 0.2 ? 0.7 + (p / 0.2) * 0.45 : 1.15 - p * 0.2);
                pop.mesh.scale.setScalar(popScale);
                pop.mat.opacity = p > 0.6 ? Math.max(0, (1 - p) / 0.4) : 1;
            }

            // Pool Particules InstancedMesh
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

            // Micro-shake caméra à la chute d'une tour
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
