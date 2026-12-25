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
import {
    MARVEL_IMAGE_BY_ID,
    resolveMarvelCardImage,
} from '@/lib/marvel-catalog';

export interface ClashScene3DProps {
    engineRef: React.RefObject<ClashEngine | null>;
    /** Index de la carte sélectionnée dans la main (0..3) ou null */
    selectedHandIndexRef: React.RefObject<number | null>;
    /** Déclencheur incrémental pour réinitialiser la scène 3D lors d'un "Rejouer" */
    matchKey: number;
    /** Callback appelé à ~10Hz ou sur événement clé pour synchroniser le HUD React sans re-render Three.js */
    onHudSync: (snapshot: ClashHudSnapshot) => void;
    /** Appelé quand une carte est déployée depuis le plateau 3D */
    onCardDeployed?: (handIndex: number) => void;
    /** Indique si le joueur est en train de glisser une carte depuis le HUD */
    draggingHandIndexRef: React.RefObject<number | null>;
    /** Coordonnées client du curseur pendant un drag depuis le HUD */
    dragPointerRef: React.RefObject<{ x: number; y: number } | null>;
    /** Compteur qui s'incrémente quand le joueur relâche un drag pour poser la carte */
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
    ringUpper: THREE.Mesh;
    ringLower: THREE.Mesh;
    coreMesh: THREE.Mesh;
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
    orbMesh: THREE.Mesh;
    orbMat: THREE.MeshBasicMaterial;
    beamMesh: THREE.Mesh;
    beamMat: THREE.MeshBasicMaterial;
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
    color: THREE.Color;
}

const MAX_PROJECTILE_POOL = 48;
const MAX_PARTICLE_POOL = 180;
const MAX_UNIT_POOL = 44;

function createArenaFloorTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const w = canvas.width;
        const h = canvas.height;

        // Damier tactique Battleworld vert-ardoise / nuit Marvel
        const cols = 12;
        const rows = 24;
        const cw = w / cols;
        const ch = h / rows;

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const isDark = (r + c) % 2 === 0;
                const isEnemyHalf = r < rows / 2;
                if (isEnemyHalf) {
                    ctx.fillStyle = isDark ? '#1a1d2b' : '#202436';
                } else {
                    ctx.fillStyle = isDark ? '#16242d' : '#1b2d38';
                }
                ctx.fillRect(c * cw, r * ch, cw + 1, ch + 1);
            }
        }

        // Chemins lumineux des 2 voies (Gauche & Droite)
        const laneLeftX = w * ((CLASH_ARENA.leftLaneX + CLASH_ARENA.halfWidth) / (CLASH_ARENA.halfWidth * 2));
        const laneRightX = w * ((CLASH_ARENA.rightLaneX + CLASH_ARENA.halfWidth) / (CLASH_ARENA.halfWidth * 2));
        const laneW = 46;

        ctx.fillStyle = 'rgba(255, 255, 255, 0.065)';
        ctx.fillRect(laneLeftX - laneW / 2, 70, laneW, h - 140);
        ctx.fillRect(laneRightX - laneW / 2, 70, laneW, h - 140);
        // Chemins transversaux vers les QG
        ctx.fillRect(laneLeftX - laneW / 2, 85, laneRightX - laneLeftX + laneW, 34);
        ctx.fillRect(laneLeftX - laneW / 2, h - 119, laneRightX - laneLeftX + laneW, 34);

        // Lignes pointillées tactiques au centre des voies
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.22)';
        ctx.lineWidth = 3;
        ctx.setLineDash([12, 12]);
        ctx.beginPath();
        ctx.moveTo(laneLeftX, 90);
        ctx.lineTo(laneLeftX, h - 90);
        ctx.moveTo(laneRightX, 90);
        ctx.lineTo(laneRightX, h - 90);
        ctx.stroke();
        ctx.setLineDash([]);

        // Trame comics subtile
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.lineWidth = 2;
        ctx.strokeRect(4, 4, w - 8, h - 8);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

function createRiverTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const grad = ctx.createLinearGradient(0, 0, 0, 128);
        grad.addColorStop(0, '#075985');
        grad.addColorStop(0.5, '#0284c7');
        grad.addColorStop(1, '#0369a1');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 512, 128);

        // Reflets d'onde sans coupure horizontale
        ctx.fillStyle = 'rgba(186, 230, 253, 0.24)';
        for (let i = 0; i < 24; i++) {
            const x = (i * 53) % 512;
            const y = 14 + ((i * 29) % 98);
            const rw = 42 + (i % 4) * 18;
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

    // Cadre extérieur rareté façon jeton comics
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(6, 6, w - 12, h - 12, 24);
    ctx.fillStyle = '#07090f';
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = frameHex;
    ctx.stroke();

    // Clip intérieur pour l'illustration de la carte
    ctx.beginPath();
    ctx.roundRect(14, 14, w - 28, h - 28, 18);
    ctx.clip();

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#1e293b');
    bg.addColorStop(1, '#090d16');
    ctx.fillStyle = bg;
    ctx.fillRect(14, 14, w - 28, h - 28);

    if (img && img.naturalWidth > 0) {
        const iw = w - 28;
        const ih = h - 28;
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
            sy = 0; // priorité au visage en haut
        }
        ctx.drawImage(img, sx, sy, sw, sh, 14, 14, iw, ih);
    } else {
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 72px Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
            stats.card.name.slice(0, 2).toUpperCase(),
            w / 2,
            h / 2 - 12
        );
    }

    // Dégradé bas + Nom + Rôle
    const botGrad = ctx.createLinearGradient(0, h * 0.58, 0, h);
    botGrad.addColorStop(0, 'rgba(7,9,15,0)');
    botGrad.addColorStop(0.55, 'rgba(7,9,15,0.78)');
    botGrad.addColorStop(1, 'rgba(7,9,15,0.98)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(14, h * 0.58, w - 28, h * 0.42);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 900 26px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#000000';
    ctx.strokeText(stats.card.name.toUpperCase(), w / 2, h - 22, w - 38);
    ctx.fillText(stats.card.name.toUpperCase(), w / 2, h - 22, w - 38);

    // Pastille rôle en haut à gauche
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.fillRect(18, 18, 92, 28);
    ctx.strokeStyle = CLASH_ROLE_META[stats.role].accentHex;
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, 92, 28);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 14px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
        CLASH_ROLE_META[stats.role].shortLabel.toUpperCase(),
        64,
        32
    );

    // Pastille alignement en haut à droite
    ctx.beginPath();
    ctx.arc(w - 34, 34, 13, 0, Math.PI * 2);
    ctx.fillStyle = alignHex;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#000000';
    ctx.stroke();

    ctx.restore();
}

export const ClashScene3D = React.memo(function ClashScene3D({
    engineRef,
    selectedHandIndexRef,
    matchKey,
    onHudSync,
    onCardDeployed,
    draggingHandIndexRef,
    dragPointerRef,
    dragDropSignalRef,
}: ClashScene3DProps) {
    const mountRef = useRef<HTMLDivElement>(null);
    const onHudSyncRef = useRef(onHudSync);
    const onCardDeployedRef = useRef(onCardDeployed);

    useEffect(() => {
        onHudSyncRef.current = onHudSync;
    }, [onHudSync]);

    useEffect(() => {
        onCardDeployedRef.current = onCardDeployed;
    }, [onCardDeployed]);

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
        renderer.toneMappingExposure = 1.12;
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.display = 'block';
        container.innerHTML = '';
        container.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        scene.background = new THREE.Color('#070b14');
        scene.fog = new THREE.Fog('#070b14', 34, 62);

        const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.5, 110);
        const baseCamPos = new THREE.Vector3(0, 23.5, 22.8);
        const baseLookAt = new THREE.Vector3(0, 0, 1.4);

        const updateCameraFraming = (w: number, h: number) => {
            const aspect = Math.max(0.55, w / Math.max(1, h));
            camera.aspect = aspect;
            // Sur écran portrait / mobile, reculer légèrement la caméra pour voir les 2 voies en entier
            if (aspect < 0.85) {
                baseCamPos.set(0, 29.5, 27.5);
                baseLookAt.set(0, 0, 1.0);
            } else if (aspect < 1.25) {
                baseCamPos.set(0, 26.0, 24.5);
                baseLookAt.set(0, 0, 1.2);
            } else {
                baseCamPos.set(0, 22.8, 21.8);
                baseLookAt.set(0, 0, 1.4);
            }
            camera.position.copy(baseCamPos);
            camera.lookAt(baseLookAt);
            camera.updateProjectionMatrix();
        };
        updateCameraFraming(initW, initH);

        // Lumières arène Marvel Comics
        const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e1b2e, 1.15);
        scene.add(hemi);

        const dirLight = new THREE.DirectionalLight(0xffffff, 1.65);
        dirLight.position.set(12, 26, 16);
        dirLight.castShadow = true;
        dirLight.shadow.mapSize.set(1024, 1024);
        dirLight.shadow.camera.near = 5;
        dirLight.shadow.camera.far = 65;
        dirLight.shadow.camera.left = -16;
        dirLight.shadow.camera.right = 16;
        dirLight.shadow.camera.top = 20;
        dirLight.shadow.camera.bottom = -20;
        scene.add(dirLight);

        const playerRimLight = new THREE.PointLight(0x38bdf8, 1.8, 28);
        playerRimLight.position.set(0, 6, 15);
        scene.add(playerRimLight);

        const enemyRimLight = new THREE.PointLight(0xec1d24, 1.8, 28);
        enemyRimLight.position.set(0, 6, -15);
        scene.add(enemyRimLight);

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
        // 1. PLATEAU DE JEU 3D (2 VOIES, RIVIÈRE ANIMÉE, 2 PONTS, BORDURES)
        // =====================================================================
        const floorTex = trackTex(createArenaFloorTexture());
        const boardGeom = trackGeom(
            new THREE.BoxGeometry(
                CLASH_ARENA.halfWidth * 2,
                0.8,
                CLASH_ARENA.halfLength * 2
            )
        );
        const boardMat = trackMat(
            new THREE.MeshStandardMaterial({
                map: floorTex,
                roughness: 0.82,
                metalness: 0.12,
            })
        );
        const boardMesh = new THREE.Mesh(boardGeom, boardMat);
        boardMesh.position.set(0, -0.4, 0);
        boardMesh.receiveShadow = true;
        scene.add(boardMesh);

        // Plan invisible de raycast pour le clic / drag de pose
        const raycastPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

        // Bordures métalliques Comics autour du plateau
        const borderMat = trackMat(
            new THREE.MeshStandardMaterial({
                color: '#111827',
                roughness: 0.4,
                metalness: 0.72,
            })
        );
        const sideWallGeom = trackGeom(
            new THREE.BoxGeometry(0.7, 1.25, CLASH_ARENA.halfLength * 2 + 1.4)
        );
        const leftWall = new THREE.Mesh(sideWallGeom, borderMat);
        leftWall.position.set(-CLASH_ARENA.halfWidth - 0.35, 0.05, 0);
        scene.add(leftWall);
        const rightWall = new THREE.Mesh(sideWallGeom, borderMat);
        rightWall.position.set(CLASH_ARENA.halfWidth + 0.35, 0.05, 0);
        scene.add(rightWall);

        const endWallGeom = trackGeom(
            new THREE.BoxGeometry(CLASH_ARENA.halfWidth * 2 + 1.4, 1.25, 0.7)
        );
        const topWall = new THREE.Mesh(endWallGeom, borderMat);
        topWall.position.set(0, 0.05, -CLASH_ARENA.halfLength - 0.35);
        scene.add(topWall);
        const botWall = new THREE.Mesh(endWallGeom, borderMat);
        botWall.position.set(0, 0.05, CLASH_ARENA.halfLength + 0.35);
        scene.add(botWall);

        // Rivière animée au centre (Z = 0)
        const riverTex = trackTex(createRiverTexture());
        riverTex.repeat.set(3, 1);
        const riverGeom = trackGeom(
            new THREE.PlaneGeometry(
                CLASH_ARENA.halfWidth * 2,
                CLASH_ARENA.riverHalfDepth * 2
            )
        );
        const riverMat = trackMat(
            new THREE.MeshStandardMaterial({
                map: riverTex,
                roughness: 0.18,
                metalness: 0.35,
                emissive: new THREE.Color('#0284c7'),
                emissiveIntensity: 0.32,
            })
        );
        const riverMesh = new THREE.Mesh(riverGeom, riverMat);
        riverMesh.rotation.x = -Math.PI / 2;
        riverMesh.position.set(0, 0.03, 0);
        scene.add(riverMesh);

        // Berges sombres de la rivière
        const bankGeom = trackGeom(
            new THREE.BoxGeometry(CLASH_ARENA.halfWidth * 2, 0.14, 0.25)
        );
        const bankMat = trackMat(
            new THREE.MeshStandardMaterial({
                color: '#0f172a',
                roughness: 0.65,
                metalness: 0.4,
            })
        );
        const bankNorth = new THREE.Mesh(bankGeom, bankMat);
        bankNorth.position.set(0, 0.05, -CLASH_ARENA.riverHalfDepth);
        scene.add(bankNorth);
        const bankSouth = new THREE.Mesh(bankGeom, bankMat);
        bankSouth.position.set(0, 0.05, CLASH_ARENA.riverHalfDepth);
        scene.add(bankSouth);

        // 2 Ponts 3D (voie gauche & voie droite)
        const bridgeDeckGeom = trackGeom(
            new THREE.BoxGeometry(CLASH_ARENA.bridgeHalfWidth * 2, 0.22, 2.75)
        );
        const bridgeDeckMat = trackMat(
            new THREE.MeshStandardMaterial({
                color: '#334155',
                roughness: 0.55,
                metalness: 0.55,
            })
        );
        const bridgeRailGeom = trackGeom(new THREE.BoxGeometry(0.18, 0.42, 2.85));
        const bridgeRailMat = trackMat(
            new THREE.MeshStandardMaterial({
                color: '#facc15',
                roughness: 0.3,
                metalness: 0.8,
            })
        );

        for (const bx of [CLASH_ARENA.leftLaneX, CLASH_ARENA.rightLaneX]) {
            const bridgeGroup = new THREE.Group();
            const deck = new THREE.Mesh(bridgeDeckGeom, bridgeDeckMat);
            deck.position.y = 0.14;
            deck.receiveShadow = true;
            deck.castShadow = true;
            bridgeGroup.add(deck);

            const railL = new THREE.Mesh(bridgeRailGeom, bridgeRailMat);
            railL.position.set(-CLASH_ARENA.bridgeHalfWidth + 0.08, 0.34, 0);
            bridgeGroup.add(railL);

            const railR = new THREE.Mesh(bridgeRailGeom, bridgeRailMat);
            railR.position.set(CLASH_ARENA.bridgeHalfWidth - 0.08, 0.34, 0);
            bridgeGroup.add(railR);

            bridgeGroup.position.set(bx, 0, 0);
            scene.add(bridgeGroup);
        }

        // =====================================================================
        // 2. ZONES DE POSE SURLIGNÉES + RÉTICULE DE PLACEMENT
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
            0.055,
            (CLASH_ARENA.deployMinZ + CLASH_ARENA.deployMaxZ) / 2
        );
        deployHighlightGroup.add(mainZoneMesh);

        // Poches avancées débloquées quand une tour de flanc adverse tombe
        const pocketMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: '#facc15',
                transparent: true,
                opacity: 0.2,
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
        leftPocketMesh.position.set(-CLASH_ARENA.halfWidth / 2 + 0.1, 0.055, pocketCenterZ);
        leftPocketMesh.visible = false;
        deployHighlightGroup.add(leftPocketMesh);

        const rightPocketMesh = new THREE.Mesh(pocketGeom, pocketMat);
        rightPocketMesh.rotation.x = -Math.PI / 2;
        rightPocketMesh.position.set(CLASH_ARENA.halfWidth / 2 - 0.1, 0.055, pocketCenterZ);
        rightPocketMesh.visible = false;
        deployHighlightGroup.add(rightPocketMesh);

        // Réticule de pose 3D sous le curseur
        const reticleGroup = new THREE.Group();
        reticleGroup.visible = false;
        scene.add(reticleGroup);

        const reticleRingMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: '#facc15',
                transparent: true,
                opacity: 0.9,
                side: THREE.DoubleSide,
                depthWrite: false,
            })
        );
        const reticleRing = new THREE.Mesh(
            trackGeom(new THREE.RingGeometry(0.62, 0.86, 28)),
            reticleRingMat
        );
        reticleRing.rotation.x = -Math.PI / 2;
        reticleRing.position.y = 0.09;
        reticleGroup.add(reticleRing);

        const rangePreviewMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: '#38bdf8',
                transparent: true,
                opacity: 0.18,
                side: THREE.DoubleSide,
                depthWrite: false,
            })
        );
        const rangePreviewMesh = new THREE.Mesh(
            trackGeom(new THREE.RingGeometry(0.92, 1.0, 36)),
            rangePreviewMat
        );
        rangePreviewMesh.rotation.x = -Math.PI / 2;
        rangePreviewMesh.position.y = 0.08;
        reticleGroup.add(rangePreviewMesh);

        // =====================================================================
        // 3. TOURS 3D GÉOMÉTRIQUES AVEC ANNEAUX D'ÉNERGIE & BARRES DE PV
        // =====================================================================
        const towerVisuals = new Map<string, TowerVisual>();
        const hpBarBgGeom = trackGeom(new THREE.PlaneGeometry(1.7, 0.22));
        const hpBarFillGeom = trackGeom(new THREE.PlaneGeometry(1.62, 0.15));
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
                isPlayer ? '#1e3a5f' : '#4c1118'
            );
            const baseCoreColor = new THREE.Color(
                isPlayer ? '#38bdf8' : '#ec1d24'
            );

            const bodyMat = trackMat(
                new THREE.MeshStandardMaterial({
                    color: baseBodyColor.clone(),
                    roughness: 0.35,
                    metalness: 0.65,
                })
            );
            const trimMat = trackMat(
                new THREE.MeshStandardMaterial({
                    color: isQg ? '#facc15' : '#94a3b8',
                    roughness: 0.25,
                    metalness: 0.85,
                })
            );
            const coreMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: baseCoreColor.clone(),
                })
            );

            const baseRadius = isQg ? 1.55 : 1.18;
            const towerHeight = isQg ? 3.1 : 2.35;

            // Socle octogonal blindé
            const plinth = new THREE.Mesh(
                trackGeom(
                    new THREE.CylinderGeometry(
                        baseRadius * 0.92,
                        baseRadius * 1.12,
                        0.65,
                        8
                    )
                ),
                trimMat
            );
            plinth.position.y = 0.32;
            plinth.castShadow = true;
            plinth.receiveShadow = true;
            intactGroup.add(plinth);

            // Fût principal
            const body = new THREE.Mesh(
                trackGeom(
                    new THREE.CylinderGeometry(
                        baseRadius * 0.72,
                        baseRadius * 0.86,
                        towerHeight,
                        8
                    )
                ),
                bodyMat
            );
            body.position.y = 0.65 + towerHeight / 2;
            body.castShadow = true;
            body.receiveShadow = true;
            intactGroup.add(body);

            // Plateforme supérieure
            const crown = new THREE.Mesh(
                trackGeom(
                    new THREE.CylinderGeometry(
                        baseRadius * 0.86,
                        baseRadius * 0.74,
                        0.36,
                        8
                    )
                ),
                trimMat
            );
            crown.position.y = 0.65 + towerHeight + 0.14;
            crown.castShadow = true;
            intactGroup.add(crown);

            // Cristal / tourelle d'énergie flottante
            const coreMesh = new THREE.Mesh(
                trackGeom(new THREE.OctahedronGeometry(isQg ? 0.56 : 0.42, 0)),
                coreMat
            );
            coreMesh.position.y = 0.65 + towerHeight + 0.85;
            intactGroup.add(coreMesh);

            // 2 Anneaux d'énergie en rotation
            const ringMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: baseCoreColor.clone(),
                    transparent: true,
                    opacity: 0.82,
                })
            );
            const ringUpper = new THREE.Mesh(
                trackGeom(
                    new THREE.TorusGeometry(isQg ? 0.95 : 0.74, 0.065, 8, 28)
                ),
                ringMat
            );
            ringUpper.position.y = 0.65 + towerHeight + 0.78;
            ringUpper.rotation.x = Math.PI / 2;
            intactGroup.add(ringUpper);

            const ringLower = new THREE.Mesh(
                trackGeom(
                    new THREE.TorusGeometry(baseRadius * 1.04, 0.055, 8, 28)
                ),
                ringMat
            );
            ringLower.position.y = 0.72;
            ringLower.rotation.x = Math.PI / 2;
            intactGroup.add(ringLower);

            // Décombres lorsque la tour tombe
            const rubbleMat = trackMat(
                new THREE.MeshStandardMaterial({
                    color: '#1f2937',
                    roughness: 0.9,
                    metalness: 0.25,
                })
            );
            const rubbleBase = new THREE.Mesh(
                trackGeom(
                    new THREE.CylinderGeometry(
                        baseRadius * 0.85,
                        baseRadius * 1.05,
                        0.34,
                        7
                    )
                ),
                rubbleMat
            );
            rubbleBase.position.y = 0.17;
            rubbleGroup.add(rubbleBase);

            for (let k = 0; k < 4; k++) {
                const chunk = new THREE.Mesh(
                    trackGeom(new THREE.DodecahedronGeometry(0.28 + (k % 2) * 0.1, 0)),
                    rubbleMat
                );
                const ang = (k / 4) * Math.PI * 2 + 0.4;
                chunk.position.set(
                    Math.cos(ang) * 0.55,
                    0.32,
                    Math.sin(ang) * 0.55
                );
                rubbleGroup.add(chunk);
            }

            // Barre de PV 3D au-dessus de la tour
            const hpBarGroup = new THREE.Group();
            hpBarGroup.position.set(0, 0.65 + towerHeight + 1.8, 0);
            const hpBg = new THREE.Mesh(hpBarBgGeom, hpBarBgMat);
            hpBarGroup.add(hpBg);

            const hpFillMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: isPlayer ? '#38bdf8' : '#ef4444',
                    side: THREE.DoubleSide,
                })
            );
            const hpFillMesh = new THREE.Mesh(hpBarFillGeom, hpFillMat);
            hpFillMesh.position.z = 0.01;
            hpBarGroup.add(hpFillMesh);
            group.add(hpBarGroup);

            scene.add(group);
            return {
                id: t.id,
                group,
                intactGroup,
                rubbleGroup,
                ringUpper,
                ringLower,
                coreMesh,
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
        // 4. CACHE DE PORTRAITS + POOL D'UNITÉS 3D (0 .glb REQUIS)
        // =====================================================================
        const portraitTexCache = new Map<number, THREE.CanvasTexture>();
        let disposed = false;

        const getUnitPortraitTexture = (
            stats: ClashUnitStats
        ): THREE.CanvasTexture => {
            const cached = portraitTexCache.get(stats.cardId);
            if (cached) return cached;

            const canvas = document.createElement('canvas');
            canvas.width = 256;
            canvas.height = 310;
            drawUnitPortraitCanvas(canvas, stats, null);

            const tex = trackTex(new THREE.CanvasTexture(canvas));
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = 4;
            portraitTexCache.set(stats.cardId, tex);

            // Chargement asynchrone de l'image_url existante de la carte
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
            new THREE.CylinderGeometry(0.62, 0.72, 0.24, 18)
        );
        const unitTeamRingGeom = trackGeom(
            new THREE.RingGeometry(0.7, 0.84, 24)
        );
        const unitPortraitGeom = trackGeom(new THREE.PlaneGeometry(1.38, 1.66));
        const unitHpBgGeom = trackGeom(new THREE.PlaneGeometry(1.16, 0.16));
        const unitHpFillGeom = trackGeom(new THREE.PlaneGeometry(1.1, 0.11));

        const unitPool: UnitVisual[] = [];
        for (let i = 0; i < MAX_UNIT_POOL; i++) {
            const group = new THREE.Group();
            group.visible = false;

            const pedestalMat = trackMat(
                new THREE.MeshStandardMaterial({
                    color: '#2563eb',
                    roughness: 0.3,
                    metalness: 0.65,
                })
            );
            const pedestalMesh = new THREE.Mesh(unitPedestalGeom, pedestalMat);
            pedestalMesh.position.y = 0.12;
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
            teamRingMesh.position.y = 0.04;
            group.add(teamRingMesh);

            const billboardGroup = new THREE.Group();
            billboardGroup.position.set(0, 1.15, 0);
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
            hpBg.position.set(0, 1.06, 0.02);
            billboardGroup.add(hpBg);

            const hpFillMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: '#22c55e',
                    side: THREE.DoubleSide,
                })
            );
            const hpFillMesh = new THREE.Mesh(unitHpFillGeom, hpFillMat);
            hpFillMesh.position.set(0, 1.06, 0.03);
            billboardGroup.add(hpFillMesh);

            scene.add(group);
            unitPool.push({
                group,
                pedestalMesh,
                pedestalMat,
                teamRingMesh,
                teamRingMat,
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
            free.pedestalMat.emissive.set('#000000');

            free.teamRingMat.color.set(
                u.side === 'player' ? '#38bdf8' : '#ef4444'
            );
            free.hpFillMat.color.set(
                u.side === 'player' ? '#22c55e' : '#ef4444'
            );

            if (free.boundCardId !== u.stats.cardId) {
                free.portraitMat.map = getUnitPortraitTexture(u.stats);
                free.portraitMat.needsUpdate = true;
                free.boundCardId = u.stats.cardId;
            }

            unitVisualById.set(u.id, free);
            return free;
        };

        // =====================================================================
        // 5. POOL DE PROJECTILES & PARTICULES (ZÉRO ALLOCATION PAR FRAME)
        // =====================================================================
        const projOrbGeom = trackGeom(new THREE.SphereGeometry(0.24, 10, 10));
        const projBeamGeom = trackGeom(new THREE.CylinderGeometry(0.08, 0.12, 1.15, 6));
        projBeamGeom.rotateX(Math.PI / 2);

        const projectilePool: PooledProjectileVisual[] = [];
        for (let i = 0; i < MAX_PROJECTILE_POOL; i++) {
            const orbMat = trackMat(
                new THREE.MeshBasicMaterial({ color: '#c084fc' })
            );
            const orbMesh = new THREE.Mesh(projOrbGeom, orbMat);
            orbMesh.visible = false;
            scene.add(orbMesh);

            const beamMat = trackMat(
                new THREE.MeshBasicMaterial({ color: '#38bdf8' })
            );
            const beamMesh = new THREE.Mesh(projBeamGeom, beamMat);
            beamMesh.visible = false;
            scene.add(beamMesh);

            projectilePool.push({ orbMesh, orbMat, beamMesh, beamMat });
        }

        const particleGeom = trackGeom(new THREE.OctahedronGeometry(0.18, 0));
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
                color: new THREE.Color('#ffffff'),
            })
        );
        let particleCursor = 0;

        // Objets scratch pré-alloués pour la boucle de rendu (0 allocation/frame)
        const scratchDummy = new THREE.Object3D();
        const scratchColor = new THREE.Color();
        const whiteColor = new THREE.Color('#ffffff');
        const hitColor = new THREE.Color('#ffedd5');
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
            sizeScale: number
        ) => {
            for (let i = 0; i < count; i++) {
                const p = particles[particleCursor];
                particleCursor = (particleCursor + 1) % MAX_PARTICLE_POOL;
                const angle = Math.random() * Math.PI * 2;
                const horiz = (0.6 + Math.random() * 1.4) * speedScale;
                p.active = true;
                p.x = x;
                p.y = y;
                p.z = z;
                p.vx = Math.cos(angle) * horiz;
                p.vy = (1.8 + Math.random() * 2.8) * speedScale;
                p.vz = Math.sin(angle) * horiz;
                p.maxLife = 0.38 + Math.random() * 0.35;
                p.life = p.maxLife;
                p.scale = sizeScale * (0.7 + Math.random() * 0.6);
                p.color.set(colorHex);
            }
        };

        // Initialiser les matrices cachées de l'InstancedMesh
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
        // 6. INTERACTIONS SOURIS / TACTILE (CLIC & DRAG-DROP SUR LE PLATEAU)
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
        // 7. BOUCLE PRINCIPALE (SIMULATION FIXE + RENDU 3D + HUD THROTTLED)
        // =====================================================================
        let shakeIntensity = 0;
        let lastTimeMs = performance.now();
        let hudSyncAccumulator = 0;
        let rafId = 0;

        if (initialEngine) {
            onHudSyncRef.current(initialEngine.getHudSnapshot());
        }

        const animate = (nowMs: number) => {
            if (disposed) return;
            rafId = window.requestAnimationFrame(animate);

            const frameDt = Math.min(0.08, Math.max(0.001, (nowMs - lastTimeMs) / 1000));
            lastTimeMs = nowMs;

            const engine = engineRef.current;
            if (!engine) return;

            // Traiter un éventuel relâchement de drag-and-drop depuis le HUD
            const dropSig = dragDropSignalRef.current;
            if (dropSig.seq !== lastDropSeq) {
                lastDropSeq = dropSig.seq;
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

            // Avancer le moteur à tick fixe (indépendant du framerate)
            engine.step(frameDt);

            // Consommer les événements pour les effets 3D (particules + micro-shake)
            const events = engine.consumeEvents();
            let forceHudSync = false;
            for (let i = 0; i < events.length; i++) {
                const ev = events[i];
                if (ev.type === 'unit_spawn') {
                    spawnParticleBurst(ev.x, 0.35, ev.z, ev.colorHex, 12, 1.1, 0.9);
                } else if (ev.type === 'unit_hit') {
                    spawnParticleBurst(
                        ev.x,
                        1.0,
                        ev.z,
                        ev.colorHex,
                        ev.splashRadius > 0 ? 14 : 6,
                        ev.splashRadius > 0 ? 1.5 : 0.95,
                        ev.splashRadius > 0 ? 1.15 : 0.72
                    );
                } else if (ev.type === 'unit_ko') {
                    spawnParticleBurst(ev.x, 0.9, ev.z, ev.colorHex, 18, 1.55, 1.1);
                    spawnParticleBurst(ev.x, 1.0, ev.z, '#facc15', 8, 1.35, 0.9);
                } else if (ev.type === 'tower_destroyed') {
                    shakeIntensity = ev.kind === 'qg' ? 0.65 : 0.42;
                    spawnParticleBurst(ev.x, 1.6, ev.z, '#facc15', 26, 2.2, 1.6);
                    spawnParticleBurst(ev.x, 1.4, ev.z, '#ec1d24', 22, 2.0, 1.4);
                    forceHudSync = true;
                }
            }

            // Animation de la rivière
            riverTex.offset.x = (engine.elapsedTime * 0.14) % 1;

            // Zones de pose surlignées + réticule de placement (clic ou drag HUD)
            const activeCardIdx =
                draggingHandIndexRef.current !== null
                    ? draggingHandIndexRef.current
                    : selectedHandIndexRef.current;

            if (activeCardIdx !== null && engine.phase !== 'finished') {
                deployHighlightGroup.visible = true;
                leftPocketMesh.visible = engine.isEnemyFlankDestroyed('left');
                rightPocketMesh.visible = engine.isEnemyFlankDestroyed('right');
                zoneMat.opacity = 0.17 + Math.sin(engine.elapsedTime * 5) * 0.05;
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
                    reticleRing.rotation.z = engine.elapsedTime * 2.4;
                    reticleRingMat.color.set(
                        canAfford && clamped.valid ? '#22c55e' : '#ef4444'
                    );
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
                    const spin = t.active ? 1.6 : 0.55;
                    vis.ringUpper.rotation.z = engine.elapsedTime * spin;
                    vis.ringLower.rotation.z = -engine.elapsedTime * 0.8;
                    vis.coreMesh.rotation.y = engine.elapsedTime * 1.4;
                    vis.coreMesh.scale.setScalar(1 + t.fireFlash * 0.35);

                    vis.bodyMat.color.copy(vis.baseBodyColor);
                    if (t.hitFlash > 0.02) {
                        vis.bodyMat.color.lerp(hitColor, t.hitFlash * 0.7);
                    }
                    vis.coreMat.color.copy(vis.baseCoreColor);
                    if (t.fireFlash > 0.02) {
                        vis.coreMat.color.lerp(whiteColor, t.fireFlash * 0.75);
                    }

                    // Orientation barre de PV face caméra
                    vis.hpBarGroup.quaternion.copy(camera.quaternion);
                    const ratio = Math.max(0.001, t.hp / t.maxHp);
                    vis.hpFillMesh.scale.x = ratio;
                    vis.hpFillMesh.position.x = -(1 - ratio) * 0.81;
                }
            }

            // Mise à jour des Unités 3D (avec animations procédurales)
            activeUnitIdsScratch.clear();
            for (let i = 0; i < engine.units.length; i++) {
                const u = engine.units[i];
                if (!u.alive) continue;
                activeUnitIdsScratch.add(u.id);

                const vis = acquireUnitVisual(u);
                if (!vis) continue;

                // Dash d'attaque procédural vers l'avant + recul sur impact
                const lunge = Math.sin(u.attackAnim * Math.PI) * 0.42;
                const lungeX = Math.sin(u.facingAngle) * lunge;
                const lungeZ = Math.cos(u.facingAngle) * lunge;

                const bobY = u.isMoving
                    ? Math.abs(Math.sin(u.walkPhase)) * 0.15
                    : Math.sin(engine.elapsedTime * 2.5 + u.id) * 0.03;
                const spawnDropY = u.spawnAnim * u.spawnAnim * 2.6;
                const scaleFactor =
                    u.stats.scale * (1 - u.spawnAnim * 0.25);

                vis.group.position.set(
                    u.x + u.knockX + lungeX,
                    bobY + spawnDropY,
                    u.z + u.knockZ + lungeZ
                );
                vis.group.scale.setScalar(scaleFactor);

                // Portrait 3D toujours orienté face caméra
                vis.billboardGroup.quaternion.copy(camera.quaternion);
                // Légère inclinaison dynamique pendant la marche ou le dash
                vis.portraitMesh.rotation.z = u.isMoving
                    ? Math.sin(u.walkPhase) * 0.06
                    : 0;

                // Flash sur impact reçu
                vis.pedestalMat.color.copy(vis.basePedestalColor);
                if (u.hitFlash > 0.02) {
                    vis.pedestalMat.color.lerp(whiteColor, u.hitFlash * 0.8);
                    vis.portraitMat.color.copy(whiteColor).lerp(hitColor, u.hitFlash * 0.6);
                } else {
                    vis.portraitMat.color.copy(whiteColor);
                }

                // Barre de PV au-dessus du portrait
                const hpRatio = Math.max(0.001, u.hp / u.maxHp);
                vis.hpFillMesh.scale.x = hpRatio;
                vis.hpFillMesh.position.x = -(1 - hpRatio) * 0.55;
            }

            // Libérer les visuels des unités KO dans le pool
            for (const [uid, vis] of unitVisualById.entries()) {
                if (!activeUnitIdsScratch.has(uid)) {
                    vis.inUse = false;
                    vis.boundUnitId = null;
                    vis.group.visible = false;
                    unitVisualById.delete(uid);
                }
            }

            // Mise à jour du Pool de Projectiles / Rayons de Tours
            for (let i = 0; i < MAX_PROJECTILE_POOL; i++) {
                const slot = projectilePool[i];
                const proj = engine.projectiles[i];
                if (proj && proj.alive) {
                    if (proj.isTowerShot) {
                        slot.orbMesh.visible = false;
                        slot.beamMesh.visible = true;
                        slot.beamMesh.position.set(proj.x, proj.y, proj.z);
                        slot.beamMesh.lookAt(proj.targetX, 1.0, proj.targetZ);
                        slot.beamMat.color.set(proj.colorHex);
                    } else {
                        slot.beamMesh.visible = false;
                        slot.orbMesh.visible = true;
                        slot.orbMesh.position.set(proj.x, proj.y, proj.z);
                        slot.orbMat.color.set(proj.colorHex);
                        const pulse = 1 + Math.sin(engine.elapsedTime * 18) * 0.16;
                        slot.orbMesh.scale.setScalar(
                            proj.splashRadius > 0 ? pulse * 1.35 : pulse
                        );
                    }
                } else {
                    slot.orbMesh.visible = false;
                    slot.beamMesh.visible = false;
                }
            }

            // Mise à jour du Pool de Particules (InstancedMesh, 0 allocation)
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
                p.vy -= 11.5 * frameDt;
                p.x += p.vx * frameDt;
                p.y = Math.max(0.08, p.y + p.vy * frameDt);
                p.z += p.vz * frameDt;

                const tNorm = p.life / p.maxLife;
                scratchDummy.position.set(p.x, p.y, p.z);
                scratchDummy.rotation.set(p.life * 6, p.life * 5, 0);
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
                shakeIntensity *= Math.pow(0.03, frameDt);
            } else {
                camera.position.copy(baseCamPos);
                camera.lookAt(baseLookAt);
            }

            renderer.render(scene, camera);

            // Synchronisation HUD React throttled (~10Hz) ou immédiate sur fin/tour détruite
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
