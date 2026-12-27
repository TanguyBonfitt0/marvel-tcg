'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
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
import {
    AssetTracker,
    CLASH_STUDIO_ASSETS,
    createCapShieldTexture,
    createDomedCapShieldGeometry,
    createEldritchMandalaTexture,
    createGroundCraterTexture,
    createSculptedPedestalGeometry,
    createSoftGlowTexture,
    createSoftShadowTexture,
    createWaterShimmerOverlayMaterial,
    drawHeroCrestStandeeCanvas,
    loadStudioTexture,
    MYTHIC_CUTOUT_CARD_IDS,
} from './clash-3d/scene-assets';
import {
    AnimatedGltfInstance,
    ClashGltfAnimState,
    ClashGltfManager,
} from './clash-3d/gltf-manager';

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
    spriteGroup: THREE.Group;
    spriteMat: THREE.MeshBasicMaterial;
    glbSlot: THREE.Group;
    rubbleGroup: THREE.Group;
    rubbleSprite: THREE.Mesh;
    shieldDome: THREE.Mesh | null;
    ringLower: THREE.Mesh;
    muzzleFlashMesh: THREE.Mesh;
    muzzleFlashMat: THREE.MeshBasicMaterial;
    emberGlowMesh: THREE.Mesh;
    hpBarGroup: THREE.Group;
    hpFillMesh: THREE.Mesh;
    hpLagMesh: THREE.Mesh;
    hpFillMat: THREE.MeshBasicMaterial;
    lagRatio: number;
    baseSpriteScale: THREE.Vector3;
}

interface UnitVisual {
    group: THREE.Group;
    bodyGroup: THREE.Group;
    shadowMesh: THREE.Mesh;
    groundGlowMesh: THREE.Mesh;
    groundGlowMat: THREE.MeshBasicMaterial;
    pedestalMesh: THREE.Mesh;
    pedestalMat: THREE.MeshStandardMaterial;
    trimRingMesh: THREE.Mesh;
    trimRingMat: THREE.MeshStandardMaterial;
    teamRingMesh: THREE.Mesh;
    teamRingMat: THREE.MeshBasicMaterial;
    statusRingMesh: THREE.Mesh;
    statusRingMat: THREE.MeshBasicMaterial;
    chargeAuraMesh: THREE.Mesh;
    chargeAuraMat: THREE.MeshBasicMaterial;
    shieldDomeMesh: THREE.Mesh;
    shieldDomeMat: THREE.MeshBasicMaterial;
    billboardGroup: THREE.Group;
    standeeMesh: THREE.Mesh;
    standeeMat: THREE.MeshBasicMaterial;
    mandalaMesh: THREE.Mesh;
    mandalaMat: THREE.MeshBasicMaterial;
    glbSlot: THREE.Group;
    glbInstance: AnimatedGltfInstance | null;
    glbLoadedCardId: number | null;
    hpBarAnchor: THREE.Group;
    hpFillMesh: THREE.Mesh;
    hpLagMesh: THREE.Mesh;
    hpFillMat: THREE.MeshBasicMaterial;
    shieldBarBg: THREE.Mesh;
    shieldFillMesh: THREE.Mesh;
    lagHpRatio: number;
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
    shieldGroup: THREE.Group;
}

interface PooledContinuousBeam {
    group: THREE.Group;
    outerMat: THREE.MeshBasicMaterial;
    ringMesh: THREE.Mesh;
}

interface PooledVolumetricLightning {
    group: THREE.Group;
    coreSegments: THREE.Mesh[];
    haloSegments: THREE.Mesh[];
    haloMat: THREE.MeshBasicMaterial;
    coreMat: THREE.MeshBasicMaterial;
    active: boolean;
    life: number;
    maxLife: number;
}

interface PooledCraterDecal {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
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
const MAX_LIGHTNING_POOL = 12;
const LIGHTNING_SEGMENTS = 6;
const MAX_CRATER_POOL = 12;
const MAX_PARTICLE_POOL = 340;
const MAX_UNIT_POOL = 46;
const MAX_SHOCKWAVE_POOL = 28;
const MAX_DROP_BEAM_POOL = 12;
const MAX_SLASH_POOL = 16;
const MAX_POPUP_POOL = 20;

function drawPopupCanvas(
    canvas: HTMLCanvasElement,
    text: string,
    colorHex: string,
    big: boolean
) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;

    if (big) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.fillStyle = 'rgba(0,0,0,0.68)';
        ctx.beginPath();
        for (let i = 0; i < 14; i++) {
            const a = (i / 14) * Math.PI * 2;
            const r = i % 2 === 0 ? 58 : 34;
            const x = Math.cos(a) * r * 1.9;
            const y = Math.sin(a) * r;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = big
        ? 'italic 900 58px Impact, sans-serif'
        : 'italic 900 42px Impact, sans-serif';
    ctx.lineWidth = 9;
    ctx.strokeStyle = '#000000';
    ctx.strokeText(text, cx, cy);
    ctx.fillStyle = colorHex;
    ctx.fillText(text, cx, cy);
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
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.75);
        renderer.setPixelRatio(pixelRatio);
        renderer.setSize(initW, initH, false);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.0;
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.display = 'block';
        container.innerHTML = '';
        container.appendChild(renderer.domElement);

        const disposableGeoms: THREE.BufferGeometry[] = [];
        const disposableMats: THREE.Material[] = [];
        const disposableTexs: THREE.Texture[] = [];

        const tracker: AssetTracker = {
            trackGeom: <T extends THREE.BufferGeometry>(g: T): T => {
                disposableGeoms.push(g);
                return g;
            },
            trackMat: <T extends THREE.Material>(m: T): T => {
                disposableMats.push(m);
                return m;
            },
            trackTex: <T extends THREE.Texture>(t: T): T => {
                disposableTexs.push(t);
                return t;
            },
        };
        const { trackGeom, trackMat, trackTex } = tracker;

        const texLoader = new THREE.TextureLoader();
        const gltfManager = new ClashGltfManager();
        let disposed = false;

        const scene = new THREE.Scene();

        // Panorama Manhattan Golden-Hour + Héliporteur S.H.I.E.L.D. peint studio !
        const backdropTex = loadStudioTexture(
            texLoader,
            tracker,
            CLASH_STUDIO_ASSETS.manhattanBackdrop,
            4
        );
        scene.background = backdropTex;

        // Reflets PBR studio pour les socles métalliques et les modèles .glb
        const pmrem = new THREE.PMREMGenerator(renderer);
        const roomEnv = new RoomEnvironment();
        const envRT = pmrem.fromScene(roomEnv, 0.04);
        scene.environment = envRT.texture;
        scene.environmentIntensity = 0.45;
        roomEnv.dispose();
        pmrem.dispose();

        // Cadrage caméra calibré : île flottante large & nette, Tour Avengers dégagée au-dessus du HUD
        const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.5, 200);
        const baseCamPos = new THREE.Vector3(0, 31.5, 31.2);
        const baseLookAt = new THREE.Vector3(0, 0, 2.2);

        const updateCameraFraming = (w: number, h: number) => {
            const aspect = Math.max(0.55, w / Math.max(1, h));
            camera.aspect = aspect;
            if (aspect < 0.85) {
                baseCamPos.set(0, 38.5, 37.5);
                baseLookAt.set(0, 0, 2.8);
            } else if (aspect < 1.3) {
                baseCamPos.set(0, 34.0, 33.4);
                baseLookAt.set(0, 0, 2.4);
            } else {
                baseCamPos.set(0, 31.5, 31.2);
                baseLookAt.set(0, 0, 2.2);
            }
            camera.position.copy(baseCamPos);
            camera.lookAt(baseLookAt);
            camera.updateProjectionMatrix();
        };
        updateCameraFraming(initW, initH);

        // Post-processing HDR : Bloom STRICTEMENT sur les VFX HDR (> 1.25) — zéro voile sur l'art peint !
        const composer = new EffectComposer(renderer);
        composer.setPixelRatio(pixelRatio);
        composer.setSize(initW, initH);
        composer.addPass(new RenderPass(scene, camera));
        const bloomPass = new UnrealBloomPass(
            new THREE.Vector2(initW, initH),
            0.36,
            0.34,
            1.25
        );
        composer.addPass(bloomPass);
        composer.addPass(new OutputPass());

        // Éclairage naturel Golden-Hour
        const hemiLight = new THREE.HemisphereLight(0xfff4e0, 0x221b33, 0.92);
        scene.add(hemiLight);

        const sunLight = new THREE.DirectionalLight(0xffe8c8, 1.35);
        sunLight.position.set(16, 30, 14);
        sunLight.castShadow = true;
        sunLight.shadow.mapSize.set(1024, 1024);
        sunLight.shadow.bias = -0.0005;
        sunLight.shadow.camera.near = 6;
        sunLight.shadow.camera.far = 88;
        sunLight.shadow.camera.left = -16;
        sunLight.shadow.camera.right = 16;
        sunLight.shadow.camera.top = 20;
        sunLight.shadow.camera.bottom = -20;
        scene.add(sunLight);

        // =====================================================================
        // 1. ÎLE FLOTTANTE DE COMBAT 2K PEINTE STUDIO + RIVIÈRE SHIMMER + PONTS + ARBRES
        // =====================================================================
        const hw = CLASH_ARENA.halfWidth;
        const hl = CLASH_ARENA.halfLength;
        const boardW = hw * 2 + 0.8;
        const boardL = hl * 2 + 0.8;

        const arenaGroundTex = loadStudioTexture(
            texLoader,
            tracker,
            CLASH_STUDIO_ASSETS.arenaGround,
            8
        );

        // Surface supérieure 2K peinte studio (zéro damier fillRect !)
        const groundPlane = new THREE.Mesh(
            trackGeom(new THREE.PlaneGeometry(boardW, boardL)),
            trackMat(
                new THREE.MeshBasicMaterial({
                    map: arenaGroundTex,
                })
            )
        );
        groundPlane.rotation.x = -Math.PI / 2;
        groundPlane.position.y = 0;
        scene.add(groundPlane);

        // Plan d'ombres portées subtil par-dessus la surface peinte
        const shadowCatcher = new THREE.Mesh(
            trackGeom(new THREE.PlaneGeometry(boardW, boardL)),
            trackMat(
                new THREE.ShadowMaterial({
                    opacity: 0.34,
                })
            )
        );
        shadowCatcher.rotation.x = -Math.PI / 2;
        shadowCatcher.position.y = 0.008;
        shadowCatcher.receiveShadow = true;
        scene.add(shadowCatcher);

        // Socle rocheux/pierre sculpté 3D sous l'île flottante (donne une vraie épaisseur de diorama)
        const islandRimMat = trackMat(
            new THREE.MeshStandardMaterial({
                color: '#2b2d38',
                roughness: 0.78,
                metalness: 0.28,
            })
        );
        const islandSkirt = new THREE.Mesh(
            trackGeom(new THREE.BoxGeometry(boardW + 0.7, 1.35, boardL + 0.7)),
            islandRimMat
        );
        islandSkirt.position.y = -0.69;
        scene.add(islandSkirt);

        // Sous-socle biseauté sombre
        const islandUnder = new THREE.Mesh(
            trackGeom(new THREE.BoxGeometry(boardW - 0.6, 1.1, boardL - 0.6)),
            trackMat(
                new THREE.MeshStandardMaterial({
                    color: '#171923',
                    roughness: 0.9,
                    metalness: 0.2,
                })
            )
        );
        islandUnder.position.y = -1.85;
        scene.add(islandUnder);

        // Fin liseré lumineux de bordure (Bleu Avengers côté Sud / Rouge Fatalis côté Nord)
        const trimBlueMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: new THREE.Color('#38bdf8').multiplyScalar(1.45),
            })
        );
        const trimRedMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: new THREE.Color('#ef4444').multiplyScalar(1.45),
            })
        );
        const sideStripGeom = trackGeom(new THREE.BoxGeometry(0.14, 0.1, hl - 0.6));
        for (const sx of [-(boardW / 2 + 0.22), boardW / 2 + 0.22]) {
            const sNorth = new THREE.Mesh(sideStripGeom, trimRedMat);
            sNorth.position.set(sx, 0.02, -(hl / 2 + 0.1));
            scene.add(sNorth);

            const sSouth = new THREE.Mesh(sideStripGeom, trimBlueMat);
            sSouth.position.set(sx, 0.02, hl / 2 + 0.1);
            scene.add(sSouth);
        }

        // Voile d'eau GLSL animé sur la rivière peinte au centre
        const waterShimmerMat = createWaterShimmerOverlayMaterial(tracker);
        const waterShimmerMesh = new THREE.Mesh(
            trackGeom(new THREE.PlaneGeometry(boardW - 0.1, 2.35)),
            waterShimmerMat
        );
        waterShimmerMesh.rotation.x = -Math.PI / 2;
        waterShimmerMesh.position.set(0, 0.02, 0);
        scene.add(waterShimmerMesh);

        // 2 Ponts New York peints studio 3D alignés au pixel sur les voies dallées
        const bridgeTex = loadStudioTexture(
            texLoader,
            tracker,
            CLASH_STUDIO_ASSETS.props.bridge,
            4
        );
        const bridgeMat = trackMat(
            new THREE.MeshBasicMaterial({
                map: bridgeTex,
                transparent: true,
                alphaTest: 0.08,
                depthWrite: false,
            })
        );
        const bridgeGeom = trackGeom(new THREE.PlaneGeometry(3.65, 4.15));
        for (const bx of [-5.05, 5.05]) {
            const bMesh = new THREE.Mesh(bridgeGeom, bridgeMat);
            bMesh.rotation.x = -Math.PI / 2 + 0.14;
            bMesh.position.set(bx, 0.24, 0.12);
            bMesh.renderOrder = 2;
            scene.add(bMesh);
        }

        // Arbres Central Park peints studio posés solidement sur la terrasse verte de l'île
        const treeTex = loadStudioTexture(
            texLoader,
            tracker,
            CLASH_STUDIO_ASSETS.props.tree,
            4
        );
        const treeMat = trackMat(
            new THREE.MeshBasicMaterial({
                map: treeTex,
                transparent: true,
                alphaTest: 0.1,
            })
        );
        const softShadowTex = createSoftShadowTexture(tracker);
        const softGlowTex = createSoftGlowTexture(tracker);
        const shadowMat = trackMat(
            new THREE.MeshBasicMaterial({
                map: softShadowTex,
                transparent: true,
                depthWrite: false,
            })
        );

        const treeBillboards: THREE.Mesh[] = [];
        const treePositions: Array<[number, number, number]> = [
            [-(hw - 0.18), 4.6, 0.92],
            [-(hw - 0.18), 11.4, 0.98],
            [hw - 0.18, 4.6, 0.92],
            [hw - 0.18, 11.4, 0.98],
        ];
        const treeGeom = trackGeom(new THREE.PlaneGeometry(2.35, 3.05));
        const treeShadowGeom = trackGeom(new THREE.PlaneGeometry(2.2, 2.2));
        for (const [tx, tz, sc] of treePositions) {
            const tShadow = new THREE.Mesh(treeShadowGeom, shadowMat);
            tShadow.rotation.x = -Math.PI / 2;
            tShadow.position.set(tx, 0.03, tz);
            tShadow.scale.setScalar(sc);
            scene.add(tShadow);

            const tMesh = new THREE.Mesh(treeGeom, treeMat);
            tMesh.position.set(tx, 1.32 * sc, tz);
            tMesh.scale.setScalar(sc);
            scene.add(tMesh);
            treeBillboards.push(tMesh);
        }

        // Poussières / braises dorées d'ambiance flottant devant le panorama
        const AMBIENT_MOTES = 55;
        const motePositions = new Float32Array(AMBIENT_MOTES * 3);
        const motePhases = new Float32Array(AMBIENT_MOTES);
        for (let i = 0; i < AMBIENT_MOTES; i++) {
            motePositions[i * 3] = (Math.random() - 0.5) * 32;
            motePositions[i * 3 + 1] = 1.5 + Math.random() * 11;
            motePositions[i * 3 + 2] = (Math.random() - 0.5) * 30;
            motePhases[i] = Math.random() * Math.PI * 2;
        }
        const moteGeom = trackGeom(new THREE.BufferGeometry());
        moteGeom.setAttribute(
            'position',
            new THREE.BufferAttribute(motePositions, 3)
        );
        scene.add(
            new THREE.Points(
                moteGeom,
                trackMat(
                    new THREE.PointsMaterial({
                        color: '#fde68a',
                        size: 0.2,
                        transparent: true,
                        opacity: 0.45,
                        blending: THREE.AdditiveBlending,
                        depthWrite: false,
                    })
                )
            )
        );

        const raycastPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

        // =====================================================================
        // 2. ZONES DE POSE + RÉTICULE TACTIQUE 3D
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
                    hw * 2 - 1.2,
                    CLASH_ARENA.deployMaxZ - CLASH_ARENA.deployMinZ
                )
            ),
            zoneMat
        );
        mainZoneMesh.rotation.x = -Math.PI / 2;
        mainZoneMesh.position.set(
            0,
            0.05,
            (CLASH_ARENA.deployMinZ + CLASH_ARENA.deployMaxZ) / 2
        );
        deployHighlightGroup.add(mainZoneMesh);

        const pocketMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: '#facc15',
                transparent: true,
                opacity: 0.25,
                depthWrite: false,
            })
        );
        const pocketGeom = trackGeom(
            new THREE.PlaneGeometry(
                hw - 0.7,
                Math.abs(CLASH_ARENA.pocketMaxZ) -
                    CLASH_ARENA.riverHalfDepth -
                    0.5
            )
        );
        const pocketCenterZ =
            (CLASH_ARENA.pocketMaxZ - CLASH_ARENA.riverHalfDepth - 0.5) / 2;
        const leftPocketMesh = new THREE.Mesh(pocketGeom, pocketMat);
        leftPocketMesh.rotation.x = -Math.PI / 2;
        leftPocketMesh.position.set(-hw / 2 + 0.1, 0.05, pocketCenterZ);
        leftPocketMesh.visible = false;
        deployHighlightGroup.add(leftPocketMesh);

        const rightPocketMesh = new THREE.Mesh(pocketGeom, pocketMat);
        rightPocketMesh.rotation.x = -Math.PI / 2;
        rightPocketMesh.position.set(hw / 2 - 0.1, 0.05, pocketCenterZ);
        rightPocketMesh.visible = false;
        deployHighlightGroup.add(rightPocketMesh);

        const reticleGroup = new THREE.Group();
        reticleGroup.visible = false;
        scene.add(reticleGroup);

        const reticleRingMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: new THREE.Color('#22c55e').multiplyScalar(1.4),
                transparent: true,
                opacity: 0.92,
                side: THREE.DoubleSide,
                depthWrite: false,
            })
        );
        const reticleRing = new THREE.Mesh(
            trackGeom(new THREE.RingGeometry(0.62, 0.88, 32)),
            reticleRingMat
        );
        reticleRing.rotation.x = -Math.PI / 2;
        reticleRing.position.y = 0.09;
        reticleGroup.add(reticleRing);

        const rangePreviewMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: '#38bdf8',
                transparent: true,
                opacity: 0.28,
                side: THREE.DoubleSide,
                depthWrite: false,
            })
        );
        const rangePreviewMesh = new THREE.Mesh(
            trackGeom(new THREE.RingGeometry(0.94, 1.0, 40)),
            rangePreviewMat
        );
        rangePreviewMesh.rotation.x = -Math.PI / 2;
        rangePreviewMesh.position.y = 0.08;
        reticleGroup.add(rangePreviewMesh);

        // =====================================================================
        // 3. TOURS ICONIQUES STUDIO (AVENGERS TOWER, CASTLE DOOM, S.H.I.E.L.D., HYDRA) + SUPPORT .GLB
        // =====================================================================
        const towerTextures = {
            avengers: loadStudioTexture(
                texLoader,
                tracker,
                CLASH_STUDIO_ASSETS.towers.avengers,
                4
            ),
            doom: loadStudioTexture(
                texLoader,
                tracker,
                CLASH_STUDIO_ASSETS.towers.doom,
                4
            ),
            shield: loadStudioTexture(
                texLoader,
                tracker,
                CLASH_STUDIO_ASSETS.towers.shield,
                4
            ),
            hydra: loadStudioTexture(
                texLoader,
                tracker,
                CLASH_STUDIO_ASSETS.towers.hydra,
                4
            ),
            rubble: loadStudioTexture(
                texLoader,
                tracker,
                CLASH_STUDIO_ASSETS.props.rubble,
                4
            ),
        };

        const towerVisuals = new Map<string, TowerVisual>();
        const towerHpOuterGeom = trackGeom(new THREE.PlaneGeometry(2.2, 0.32));
        const towerHpInnerGeom = trackGeom(new THREE.PlaneGeometry(2.06, 0.2));
        const hpFrameMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: '#05070e',
                side: THREE.DoubleSide,
            })
        );
        const hpLagMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: '#fef08a',
                side: THREE.DoubleSide,
            })
        );

        const createTowerVisual = (t: ClashTowerEntity): TowerVisual => {
            const isPlayer = t.side === 'player';
            const isQg = t.kind === 'qg';
            const towerKey: 'avengers' | 'doom' | 'shield' | 'hydra' = isPlayer
                ? isQg
                    ? 'avengers'
                    : 'shield'
                : isQg
                  ? 'doom'
                  : 'hydra';

            const group = new THREE.Group();
            group.position.set(t.x, 0, t.z);

            const intactGroup = new THREE.Group();
            group.add(intactGroup);

            // Ombre douce d'ancrage au sol
            const baseShadow = new THREE.Mesh(
                trackGeom(
                    new THREE.PlaneGeometry(
                        isQg ? 5.6 : 4.2,
                        isQg ? 5.6 : 4.2
                    )
                ),
                shadowMat
            );
            baseShadow.rotation.x = -Math.PI / 2;
            baseShadow.position.y = 0.03;
            intactGroup.add(baseShadow);

            // Anneau d'énergie de camp au pied de la tour
            const coreColor = new THREE.Color(
                isPlayer ? '#38bdf8' : '#ef4444'
            ).multiplyScalar(1.65);
            const ringLower = new THREE.Mesh(
                trackGeom(
                    new THREE.TorusGeometry(isQg ? 2.15 : 1.58, 0.055, 8, 32)
                ),
                trackMat(
                    new THREE.MeshBasicMaterial({
                        color: coreColor,
                        transparent: true,
                        opacity: 0.72,
                        blending: THREE.AdditiveBlending,
                    })
                )
            );
            ringLower.rotation.x = Math.PI / 2;
            ringLower.position.y = 0.1;
            intactGroup.add(ringLower);

            // Dimensions exactes sans déformation selon le ratio de chaque tour studio
            let spriteW = 3.55;
            let spriteH = 4.85;
            let muzzleY = 4.2;
            let hpBarY = 5.4;

            if (towerKey === 'avengers') {
                spriteW = 4.35;
                spriteH = 6.8;
                muzzleY = 5.45;
                hpBarY = 7.25;
            } else if (towerKey === 'doom') {
                spriteW = 5.05;
                spriteH = 6.18;
                muzzleY = 5.1;
                hpBarY = 6.55;
            } else if (towerKey === 'shield') {
                spriteW = 3.45;
                spriteH = 4.75;
                muzzleY = 4.0;
                hpBarY = 5.35;
            } else {
                spriteW = 3.5;
                spriteH = 4.75;
                muzzleY = 4.0;
                hpBarY = 5.35;
            }

            const spriteGroup = new THREE.Group();
            spriteGroup.position.set(0, spriteH * 0.44, 0);
            intactGroup.add(spriteGroup);

            const spriteMat = trackMat(
                new THREE.MeshBasicMaterial({
                    map: towerTextures[towerKey],
                    transparent: true,
                    alphaTest: 0.12,
                })
            );
            const spriteMesh = new THREE.Mesh(
                trackGeom(new THREE.PlaneGeometry(spriteW, spriteH)),
                spriteMat
            );
            spriteGroup.add(spriteMesh);

            // Slot optionnel .glb (remplace automatiquement le sprite si défini dans manifest.json)
            const glbSlot = new THREE.Group();
            intactGroup.add(glbSlot);

            // Flash lumineux HDR au bout du canon de la tour lorsqu'elle tire !
            const muzzleFlashMat = trackMat(
                new THREE.MeshBasicMaterial({
                    map: softGlowTex,
                    color: new THREE.Color(
                        isPlayer
                            ? '#7dd3fc'
                            : isQg
                              ? '#4ade80'
                              : '#f87171'
                    ).multiplyScalar(2.2),
                    transparent: true,
                    opacity: 0,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                })
            );
            const muzzleFlashMesh = new THREE.Mesh(
                trackGeom(new THREE.PlaneGeometry(2.1, 2.1)),
                muzzleFlashMat
            );
            muzzleFlashMesh.position.set(0, muzzleY, 0.35);
            intactGroup.add(muzzleFlashMesh);

            // Anneau de veille lumineux discret au sol du QG (remplace le wireframe brut)
            let shieldDome: THREE.Mesh | null = null;
            if (isQg) {
                shieldDome = new THREE.Mesh(
                    trackGeom(new THREE.RingGeometry(2.28, 2.52, 36)),
                    trackMat(
                        new THREE.MeshBasicMaterial({
                            color: coreColor,
                            transparent: true,
                            opacity: 0.45,
                            blending: THREE.AdditiveBlending,
                            side: THREE.DoubleSide,
                            depthWrite: false,
                        })
                    )
                );
                shieldDome.rotation.x = -Math.PI / 2;
                shieldDome.position.y = 0.08;
                intactGroup.add(shieldDome);
            }

            // Ruines fumantes peintes studio (public/clash/props/rubble.webp)
            const rubbleGroup = new THREE.Group();
            rubbleGroup.visible = false;
            const rScale = isQg ? 4.4 : 3.45;
            const rubbleSprite = new THREE.Mesh(
                trackGeom(new THREE.PlaneGeometry(rScale, rScale * 0.91)),
                trackMat(
                    new THREE.MeshBasicMaterial({
                        map: towerTextures.rubble,
                        transparent: true,
                        alphaTest: 0.12,
                    })
                )
            );
            rubbleSprite.position.set(0, rScale * 0.38, 0);
            rubbleGroup.add(rubbleSprite);

            const emberGlowMesh = new THREE.Mesh(
                trackGeom(new THREE.PlaneGeometry(rScale * 0.85, rScale * 0.85)),
                trackMat(
                    new THREE.MeshBasicMaterial({
                        map: softGlowTex,
                        color: new THREE.Color('#f97316').multiplyScalar(1.85),
                        transparent: true,
                        opacity: 0.75,
                        blending: THREE.AdditiveBlending,
                        depthWrite: false,
                    })
                )
            );
            emberGlowMesh.rotation.x = -Math.PI / 2;
            emberGlowMesh.position.y = 0.08;
            rubbleGroup.add(emberGlowMesh);
            group.add(rubbleGroup);

            // Barre de PV 3D façon Clash Royale avec traînée de dégâts blanche
            const hpBarGroup = new THREE.Group();
            hpBarGroup.position.set(0, hpBarY, 0.25);
            hpBarGroup.add(new THREE.Mesh(towerHpOuterGeom, hpFrameMat));

            const hpLagMesh = new THREE.Mesh(towerHpInnerGeom, hpLagMat);
            hpLagMesh.position.z = 0.012;
            hpBarGroup.add(hpLagMesh);

            const hpFillMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: isPlayer ? '#38bdf8' : '#ef4444',
                    side: THREE.DoubleSide,
                })
            );
            const hpFillMesh = new THREE.Mesh(towerHpInnerGeom, hpFillMat);
            hpFillMesh.position.z = 0.022;
            hpBarGroup.add(hpFillMesh);
            group.add(hpBarGroup);

            scene.add(group);

            const visual: TowerVisual = {
                id: t.id,
                group,
                intactGroup,
                spriteGroup,
                spriteMat,
                glbSlot,
                rubbleGroup,
                rubbleSprite,
                shieldDome,
                ringLower,
                muzzleFlashMesh,
                muzzleFlashMat,
                emberGlowMesh,
                hpBarGroup,
                hpFillMesh,
                hpLagMesh,
                hpFillMat,
                lagRatio: 1,
                baseSpriteScale: new THREE.Vector3(1, 1, 1),
            };

            // Chargement asynchrone d'un éventuel modèle .glb pour cette tour
            void gltfManager.loadManifest().then(async () => {
                if (disposed) return;
                const url = gltfManager.getTowerModelUrl(towerKey);
                if (!url) return;
                const tpl = await gltfManager.loadTemplate(
                    url,
                    isQg ? 5.6 : 4.2
                );
                if (!tpl || disposed) return;
                const inst = gltfManager.instantiate(tpl);
                visual.glbSlot.clear();
                visual.glbSlot.add(inst.root);
                visual.spriteGroup.visible = false;
            });

            return visual;
        };

        const initialEngine = engineRef.current;
        if (initialEngine) {
            for (const t of initialEngine.towers) {
                towerVisuals.set(t.id, createTowerVisual(t));
            }
        }

        // =====================================================================
        // 4. POOL D'UNITÉS : BLASONS HÉROÏQUES + DÉTOURAGES MYTHIQUES + MODÈLES .GLB ANIMÉS
        // =====================================================================
        const standeeTexCache = new Map<number, THREE.CanvasTexture>();

        const getUnitStandeeTexture = (
            stats: ClashUnitStats
        ): THREE.CanvasTexture => {
            const cached = standeeTexCache.get(stats.cardId);
            if (cached) return cached;

            const canvas = document.createElement('canvas');
            canvas.width = 512;
            canvas.height = 640;
            drawHeroCrestStandeeCanvas(canvas, stats, null, null);

            const tex = trackTex(new THREE.CanvasTexture(canvas));
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = 4;
            standeeTexCache.set(stats.cardId, tex);

            let loadedPortrait: HTMLImageElement | null = null;
            let loadedCutout: HTMLImageElement | null = null;

            const redraw = () => {
                if (disposed) return;
                drawHeroCrestStandeeCanvas(
                    canvas,
                    stats,
                    loadedPortrait,
                    loadedCutout
                );
                tex.needsUpdate = true;
            };

            const primary = resolveMarvelCardImage(
                stats.card.id,
                stats.card.image_url
            );
            const backup = MARVEL_IMAGE_BY_ID.get(stats.card.id) || '';

            const loadPortrait = (url: string, triedBackup = false) => {
                if (!url || disposed) return;
                const img = new window.Image();
                img.crossOrigin = 'anonymous';
                img.onload = () => {
                    loadedPortrait = img;
                    redraw();
                };
                img.onerror = () => {
                    if (!triedBackup && backup && backup !== url) {
                        loadPortrait(backup, true);
                    }
                };
                img.src = url;
            };
            loadPortrait(primary);

            // Si un détourage transparent existe (ex: Thor #335, Phoenix #265), le superposer en relief !
            if (MYTHIC_CUTOUT_CARD_IDS.has(stats.cardId)) {
                const cutImg = new window.Image();
                cutImg.onload = () => {
                    loadedCutout = cutImg;
                    redraw();
                };
                cutImg.src = `/mythic-holo/${stats.cardId}.webp`;
            }

            return tex;
        };

        const mandalaTex = createEldritchMandalaTexture(tracker);
        const shadowGeom = trackGeom(new THREE.PlaneGeometry(2.15, 2.15));
        const groundGlowGeom = trackGeom(new THREE.PlaneGeometry(2.4, 2.4));
        const pedestalGeom = createSculptedPedestalGeometry(tracker);
        const trimRingGeom = trackGeom(
            new THREE.TorusGeometry(0.7, 0.04, 8, 28)
        );
        const unitTeamRingGeom = trackGeom(new THREE.RingGeometry(0.78, 0.9, 28));
        const statusRingGeom = trackGeom(
            new THREE.TorusGeometry(0.92, 0.055, 6, 24)
        );
        const shieldDomeGeom = trackGeom(new THREE.IcosahedronGeometry(1.22, 1));
        const standeeGeom = trackGeom(new THREE.PlaneGeometry(1.92, 2.4));
        const mandalaGeom = trackGeom(new THREE.PlaneGeometry(2.45, 2.45));

        const unitHpOuterGeom = trackGeom(new THREE.PlaneGeometry(1.48, 0.21));
        const unitHpInnerGeom = trackGeom(new THREE.PlaneGeometry(1.38, 0.13));
        const shieldFillMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: '#38bdf8',
                side: THREE.DoubleSide,
            })
        );

        const unitPool: UnitVisual[] = [];
        for (let i = 0; i < MAX_UNIT_POOL; i++) {
            const group = new THREE.Group();
            group.visible = false;

            const shadowMesh = new THREE.Mesh(shadowGeom, shadowMat);
            shadowMesh.rotation.x = -Math.PI / 2;
            shadowMesh.position.y = 0.03;
            group.add(shadowMesh);

            const groundGlowMat = trackMat(
                new THREE.MeshBasicMaterial({
                    map: softGlowTex,
                    color: '#38bdf8',
                    transparent: true,
                    opacity: 0.38,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                })
            );
            const groundGlowMesh = new THREE.Mesh(
                groundGlowGeom,
                groundGlowMat
            );
            groundGlowMesh.rotation.x = -Math.PI / 2;
            groundGlowMesh.position.y = 0.04;
            group.add(groundGlowMesh);

            const bodyGroup = new THREE.Group();
            group.add(bodyGroup);

            const pedestalMat = trackMat(
                new THREE.MeshStandardMaterial({
                    color: '#1e3a8a',
                    roughness: 0.26,
                    metalness: 0.8,
                })
            );
            const pedestalMesh = new THREE.Mesh(pedestalGeom, pedestalMat);
            pedestalMesh.castShadow = true;
            bodyGroup.add(pedestalMesh);

            const trimRingMat = trackMat(
                new THREE.MeshStandardMaterial({
                    color: '#facc15',
                    roughness: 0.22,
                    metalness: 0.9,
                })
            );
            const trimRingMesh = new THREE.Mesh(trimRingGeom, trimRingMat);
            trimRingMesh.rotation.x = Math.PI / 2;
            trimRingMesh.position.y = 0.13;
            bodyGroup.add(trimRingMesh);

            const teamRingMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: new THREE.Color('#38bdf8').multiplyScalar(1.35),
                    side: THREE.DoubleSide,
                })
            );
            const teamRingMesh = new THREE.Mesh(unitTeamRingGeom, teamRingMat);
            teamRingMesh.rotation.x = -Math.PI / 2;
            teamRingMesh.position.y = 0.05;
            bodyGroup.add(teamRingMesh);

            const statusRingMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: new THREE.Color('#facc15').multiplyScalar(1.9),
                    transparent: true,
                    opacity: 0.92,
                    blending: THREE.AdditiveBlending,
                })
            );
            const statusRingMesh = new THREE.Mesh(statusRingGeom, statusRingMat);
            statusRingMesh.rotation.x = Math.PI / 2;
            statusRingMesh.position.y = 1.9;
            statusRingMesh.visible = false;
            bodyGroup.add(statusRingMesh);

            const chargeAuraMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: new THREE.Color('#a855f7').multiplyScalar(1.75),
                    transparent: true,
                    opacity: 0.55,
                    blending: THREE.AdditiveBlending,
                    side: THREE.DoubleSide,
                    depthWrite: false,
                })
            );
            const chargeAuraMesh = new THREE.Mesh(
                trackGeom(
                    new THREE.CylinderGeometry(0.42, 1.05, 1.7, 14, 1, true)
                ),
                chargeAuraMat
            );
            chargeAuraMesh.position.y = 1.0;
            chargeAuraMesh.visible = false;
            bodyGroup.add(chargeAuraMesh);

            const shieldDomeMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: new THREE.Color('#38bdf8').multiplyScalar(1.55),
                    transparent: true,
                    opacity: 0.28,
                    wireframe: true,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                })
            );
            const shieldDomeMesh = new THREE.Mesh(shieldDomeGeom, shieldDomeMat);
            shieldDomeMesh.position.y = 1.35;
            shieldDomeMesh.visible = false;
            bodyGroup.add(shieldDomeMesh);

            // Slot 3D .glb optionnel (personnage animé complet dès qu'un .glb est installé)
            const glbSlot = new THREE.Group();
            glbSlot.position.y = 0.24;
            bodyGroup.add(glbSlot);

            // Standee Blason Héroïque 2.5D/3D (actif quand aucun .glb n'est assigné)
            const billboardGroup = new THREE.Group();
            billboardGroup.position.set(0, 1.38, 0);
            bodyGroup.add(billboardGroup);

            const mandalaMat = trackMat(
                new THREE.MeshBasicMaterial({
                    map: mandalaTex,
                    color: new THREE.Color('#f59e0b').multiplyScalar(1.75),
                    transparent: true,
                    opacity: 0.72,
                    blending: THREE.AdditiveBlending,
                    side: THREE.DoubleSide,
                    depthWrite: false,
                })
            );
            const mandalaMesh = new THREE.Mesh(mandalaGeom, mandalaMat);
            mandalaMesh.position.z = -0.14;
            mandalaMesh.visible = false;
            billboardGroup.add(mandalaMesh);

            const standeeMat = trackMat(
                new THREE.MeshBasicMaterial({
                    transparent: true,
                    alphaTest: 0.08,
                })
            );
            const standeeMesh = new THREE.Mesh(standeeGeom, standeeMat);
            billboardGroup.add(standeeMesh);

            // Barre PV flottante au-dessus de l'unité (partagée entre standee et .glb)
            const hpBarAnchor = new THREE.Group();
            hpBarAnchor.position.set(0, 2.68, 0);
            bodyGroup.add(hpBarAnchor);

            hpBarAnchor.add(new THREE.Mesh(unitHpOuterGeom, hpFrameMat));

            const hpLagMesh = new THREE.Mesh(unitHpInnerGeom, hpLagMat);
            hpLagMesh.position.z = 0.012;
            hpBarAnchor.add(hpLagMesh);

            const hpFillMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: '#22c55e',
                    side: THREE.DoubleSide,
                })
            );
            const hpFillMesh = new THREE.Mesh(unitHpInnerGeom, hpFillMat);
            hpFillMesh.position.z = 0.022;
            hpBarAnchor.add(hpFillMesh);

            const shieldBarBg = new THREE.Mesh(unitHpOuterGeom, hpFrameMat);
            shieldBarBg.position.set(0, 0.23, 0);
            shieldBarBg.visible = false;
            hpBarAnchor.add(shieldBarBg);

            const shieldFillMesh = new THREE.Mesh(unitHpInnerGeom, shieldFillMat);
            shieldFillMesh.position.set(0, 0.23, 0.02);
            shieldFillMesh.visible = false;
            hpBarAnchor.add(shieldFillMesh);

            scene.add(group);
            unitPool.push({
                group,
                bodyGroup,
                shadowMesh,
                groundGlowMesh,
                groundGlowMat,
                pedestalMesh,
                pedestalMat,
                trimRingMesh,
                trimRingMat,
                teamRingMesh,
                teamRingMat,
                statusRingMesh,
                statusRingMat,
                chargeAuraMesh,
                chargeAuraMat,
                shieldDomeMesh,
                shieldDomeMat,
                billboardGroup,
                standeeMesh,
                standeeMat,
                mandalaMesh,
                mandalaMat,
                glbSlot,
                glbInstance: null,
                glbLoadedCardId: null,
                hpBarAnchor,
                hpFillMesh,
                hpLagMesh,
                hpFillMat,
                shieldBarBg,
                shieldFillMesh,
                lagHpRatio: 1,
                basePedestalColor: new THREE.Color('#2563eb'),
                inUse: false,
                boundUnitId: null,
                boundCardId: null,
            });
        }

        // Pré-charger le manifest .glb dès le montage
        void gltfManager.loadManifest();

        const unitVisualById = new Map<number, UnitVisual>();

        const acquireUnitVisual = (u: ClashUnitEntity): UnitVisual | null => {
            const existing = unitVisualById.get(u.id);
            if (existing) return existing;
            const free = unitPool.find((v) => !v.inUse);
            if (!free) return null;

            free.inUse = true;
            free.boundUnitId = u.id;
            free.lagHpRatio = 1;
            free.group.visible = true;

            const alignColor = ALIGNMENT_PEDESTAL_HEX[u.stats.alignment];
            const frameColor = RARITY_FRAME_HEX[u.stats.rarity];
            free.basePedestalColor.set(alignColor);
            free.pedestalMat.color.copy(free.basePedestalColor);
            free.trimRingMat.color.set(frameColor);
            free.teamRingMat.color
                .set(u.side === 'player' ? '#38bdf8' : '#ef4444')
                .multiplyScalar(1.35);
            free.groundGlowMat.color.set(u.stats.power.vfxColor);
            free.chargeAuraMat.color
                .set(u.stats.power.vfxColor)
                .multiplyScalar(1.75);
            free.shieldDomeMat.color
                .set(
                    u.stats.power.id === 'doom_armor' ? '#22c55e' : '#38bdf8'
                )
                .multiplyScalar(1.55);

            const pid = u.stats.power.id;
            const hasMandala =
                pid === 'mystic_portal' ||
                pid === 'chaos_hex' ||
                pid === 'phoenix_nova' ||
                pid === 'infinity_slam' ||
                pid === 'mjolnir_chain';
            free.mandalaMesh.visible = hasMandala;
            if (hasMandala) {
                free.mandalaMat.color
                    .set(u.stats.power.vfxColor)
                    .multiplyScalar(1.7);
            }

            if (free.boundCardId !== u.stats.cardId) {
                free.standeeMat.map = getUnitStandeeTexture(u.stats);
                free.standeeMat.needsUpdate = true;
                free.boundCardId = u.stats.cardId;
            }
            free.standeeMat.opacity = u.isClone ? 0.68 : 1.0;

            // Vérifier si un modèle 3D .glb est configuré pour ce personnage dans manifest.json
            const modelUrl = gltfManager.getUnitModelUrl(
                u.stats.cardId,
                u.stats.modelUrl
            );
            if (modelUrl) {
                if (free.glbLoadedCardId === u.stats.cardId && free.glbInstance) {
                    free.glbSlot.visible = true;
                    free.standeeMesh.visible = false;
                } else {
                    free.glbSlot.visible = false;
                    free.standeeMesh.visible = true;
                    const expectedUnitId = u.id;
                    const expectedCardId = u.stats.cardId;
                    void gltfManager
                        .loadTemplate(modelUrl, 2.2)
                        .then((tpl) => {
                            if (
                                disposed ||
                                !tpl ||
                                free.boundUnitId !== expectedUnitId
                            ) {
                                return;
                            }
                            const inst = gltfManager.instantiate(tpl);
                            free.glbSlot.clear();
                            free.glbSlot.add(inst.root);
                            free.glbInstance = inst;
                            free.glbLoadedCardId = expectedCardId;
                            free.glbSlot.visible = true;
                            free.standeeMesh.visible = false;
                        });
                }
            } else {
                free.glbSlot.visible = false;
                free.standeeMesh.visible = true;
            }

            unitVisualById.set(u.id, free);
            return free;
        };

        // =====================================================================
        // 5. POOLS VFX CINÉMA : ÉCLAIRS 3D VOLUMÉTRIQUES, CRATÈRES, BOUCLIER CAP, UNIBEAM
        // =====================================================================
        const capShieldTex = createCapShieldTexture(tracker);
        const capShieldGeom = createDomedCapShieldGeometry(tracker);
        const capShieldMat = trackMat(
            new THREE.MeshStandardMaterial({
                map: capShieldTex,
                metalness: 0.85,
                roughness: 0.2,
            })
        );
        const shieldTrailGeom = trackGeom(new THREE.RingGeometry(0.48, 0.62, 24));
        const shieldTrailMat = trackMat(
            new THREE.MeshBasicMaterial({
                color: new THREE.Color('#38bdf8').multiplyScalar(1.85),
                transparent: true,
                opacity: 0.68,
                blending: THREE.AdditiveBlending,
                side: THREE.DoubleSide,
                depthWrite: false,
            })
        );

        const projCoreGeom = trackGeom(new THREE.SphereGeometry(0.2, 10, 10));
        const projHaloGeom = trackGeom(new THREE.SphereGeometry(0.42, 12, 12));
        const beamCoreGeom = trackGeom(
            new THREE.CylinderGeometry(0.065, 0.1, 1.75, 8)
        );
        beamCoreGeom.rotateX(Math.PI / 2);
        const beamHaloGeom = trackGeom(
            new THREE.CylinderGeometry(0.18, 0.26, 1.9, 8)
        );
        beamHaloGeom.rotateX(Math.PI / 2);

        const projectilePool: PooledProjectileVisual[] = [];
        for (let i = 0; i < MAX_PROJECTILE_POOL; i++) {
            const orbGroup = new THREE.Group();
            orbGroup.visible = false;
            const orbHaloMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: new THREE.Color('#c084fc').multiplyScalar(1.9),
                    transparent: true,
                    opacity: 0.78,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                })
            );
            orbGroup.add(
                new THREE.Mesh(
                    projCoreGeom,
                    trackMat(
                        new THREE.MeshBasicMaterial({
                            color: new THREE.Color('#ffffff').multiplyScalar(1.8),
                        })
                    )
                )
            );
            orbGroup.add(new THREE.Mesh(projHaloGeom, orbHaloMat));
            scene.add(orbGroup);

            const beamGroup = new THREE.Group();
            beamGroup.visible = false;
            const beamHaloMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: new THREE.Color('#38bdf8').multiplyScalar(1.9),
                    transparent: true,
                    opacity: 0.82,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                })
            );
            beamGroup.add(
                new THREE.Mesh(
                    beamCoreGeom,
                    trackMat(
                        new THREE.MeshBasicMaterial({
                            color: new THREE.Color('#ffffff').multiplyScalar(1.9),
                        })
                    )
                )
            );
            beamGroup.add(new THREE.Mesh(beamHaloGeom, beamHaloMat));
            scene.add(beamGroup);

            const shieldGroup = new THREE.Group();
            shieldGroup.visible = false;
            shieldGroup.add(new THREE.Mesh(capShieldGeom, capShieldMat));
            const shieldTrail = new THREE.Mesh(shieldTrailGeom, shieldTrailMat);
            shieldTrail.rotation.x = -Math.PI / 2;
            shieldTrail.position.y = 0.05;
            shieldGroup.add(shieldTrail);
            scene.add(shieldGroup);

            projectilePool.push({
                orbGroup,
                orbHaloMat,
                beamGroup,
                beamHaloMat,
                shieldGroup,
            });
        }

        // Pool Rayons Continus Superheated (Iron Man Unibeam / Ultron Encephalo)
        const contBeamInnerGeom = trackGeom(
            new THREE.CylinderGeometry(0.08, 0.08, 1, 8)
        );
        contBeamInnerGeom.rotateX(Math.PI / 2);
        contBeamInnerGeom.translate(0, 0, 0.5);
        const contBeamOuterGeom = trackGeom(
            new THREE.CylinderGeometry(0.22, 0.22, 1, 10)
        );
        contBeamOuterGeom.rotateX(Math.PI / 2);
        contBeamOuterGeom.translate(0, 0, 0.5);
        const contBeamRingGeom = trackGeom(
            new THREE.TorusGeometry(0.32, 0.04, 6, 16)
        );

        const continuousBeamPool: PooledContinuousBeam[] = [];
        for (let i = 0; i < MAX_BEAM_CONTINUOUS_POOL; i++) {
            const g = new THREE.Group();
            g.visible = false;
            g.add(
                new THREE.Mesh(
                    contBeamInnerGeom,
                    trackMat(
                        new THREE.MeshBasicMaterial({
                            color: new THREE.Color('#ffffff').multiplyScalar(2.1),
                        })
                    )
                )
            );
            const outerMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: new THREE.Color('#38bdf8').multiplyScalar(2.0),
                    transparent: true,
                    opacity: 0.78,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                })
            );
            g.add(new THREE.Mesh(contBeamOuterGeom, outerMat));

            const ringMesh = new THREE.Mesh(contBeamRingGeom, outerMat);
            ringMesh.position.z = 0.18;
            g.add(ringMesh);

            scene.add(g);
            continuousBeamPool.push({ group: g, outerMat, ringMesh });
        }

        // Pool Éclairs 3D Volumétriques (Thor / Electro)
        const boltCoreUnitGeom = trackGeom(
            new THREE.CylinderGeometry(0.045, 0.045, 1, 5)
        );
        boltCoreUnitGeom.rotateX(Math.PI / 2);
        const boltHaloUnitGeom = trackGeom(
            new THREE.CylinderGeometry(0.14, 0.14, 1, 6)
        );
        boltHaloUnitGeom.rotateX(Math.PI / 2);

        const lightningPool: PooledVolumetricLightning[] = [];
        for (let i = 0; i < MAX_LIGHTNING_POOL; i++) {
            const g = new THREE.Group();
            g.visible = false;
            const coreMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: new THREE.Color('#ffffff').multiplyScalar(2.2),
                    transparent: true,
                    opacity: 1,
                })
            );
            const haloMat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: new THREE.Color('#38bdf8').multiplyScalar(2.1),
                    transparent: true,
                    opacity: 0.85,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                })
            );
            const coreSegments: THREE.Mesh[] = [];
            const haloSegments: THREE.Mesh[] = [];
            for (let s = 0; s < LIGHTNING_SEGMENTS; s++) {
                const cm = new THREE.Mesh(boltCoreUnitGeom, coreMat);
                const hm = new THREE.Mesh(boltHaloUnitGeom, haloMat);
                g.add(cm);
                g.add(hm);
                coreSegments.push(cm);
                haloSegments.push(hm);
            }
            scene.add(g);
            lightningPool.push({
                group: g,
                coreSegments,
                haloSegments,
                haloMat,
                coreMat,
                active: false,
                life: 0,
                maxLife: 0.28,
            });
        }

        const boltPtsScratch = Array.from(
            { length: LIGHTNING_SEGMENTS + 1 },
            () => new THREE.Vector3()
        );
        const boltMidScratch = new THREE.Vector3();
        let lightningCursor = 0;

        const spawnLightningBolt = (
            fromX: number,
            fromZ: number,
            toX: number,
            toZ: number,
            colorHex: string
        ) => {
            const bolt = lightningPool[lightningCursor];
            lightningCursor = (lightningCursor + 1) % MAX_LIGHTNING_POOL;

            for (let s = 0; s <= LIGHTNING_SEGMENTS; s++) {
                const t = s / LIGHTNING_SEGMENTS;
                const jitter =
                    s === 0 || s === LIGHTNING_SEGMENTS ? 0 : 0.52;
                boltPtsScratch[s].set(
                    fromX + (toX - fromX) * t + (Math.random() - 0.5) * jitter,
                    1.65 +
                        Math.sin(t * Math.PI) * 0.95 +
                        (Math.random() - 0.5) * jitter * 0.65,
                    fromZ + (toZ - fromZ) * t + (Math.random() - 0.5) * jitter
                );
            }

            for (let s = 0; s < LIGHTNING_SEGMENTS; s++) {
                const a = boltPtsScratch[s];
                const b = boltPtsScratch[s + 1];
                const dist = Math.max(0.05, a.distanceTo(b));
                boltMidScratch.addVectors(a, b).multiplyScalar(0.5);

                const cm = bolt.coreSegments[s];
                cm.position.copy(boltMidScratch);
                cm.lookAt(b);
                cm.scale.set(1, 1, dist);

                const hm = bolt.haloSegments[s];
                hm.position.copy(boltMidScratch);
                hm.lookAt(b);
                hm.scale.set(1, 1, dist);
            }

            bolt.active = true;
            bolt.life = 0.28;
            bolt.maxLife = 0.28;
            bolt.haloMat.color.set(colorHex).multiplyScalar(2.1);
            bolt.haloMat.opacity = 0.9;
            bolt.coreMat.opacity = 1;
            bolt.group.visible = true;
        };

        // Pool Cratères / Fractures au sol
        const craterTex = createGroundCraterTexture(tracker);
        const craterGeom = trackGeom(new THREE.PlaneGeometry(1, 1));
        const craterPool: PooledCraterDecal[] = [];
        for (let i = 0; i < MAX_CRATER_POOL; i++) {
            const mat = trackMat(
                new THREE.MeshBasicMaterial({
                    map: craterTex,
                    color: new THREE.Color('#22c55e').multiplyScalar(1.6),
                    transparent: true,
                    opacity: 0.9,
                    depthWrite: false,
                })
            );
            const mesh = new THREE.Mesh(craterGeom, mat);
            mesh.rotation.x = -Math.PI / 2;
            mesh.visible = false;
            scene.add(mesh);
            craterPool.push({
                mesh,
                mat,
                active: false,
                life: 0,
                maxLife: 2.2,
            });
        }
        let craterCursor = 0;
        const spawnGroundCrater = (
            x: number,
            z: number,
            radius: number,
            colorHex: string
        ) => {
            const c = craterPool[craterCursor];
            craterCursor = (craterCursor + 1) % MAX_CRATER_POOL;
            c.active = true;
            c.maxLife = 2.4;
            c.life = c.maxLife;
            c.mat.color.set(colorHex).multiplyScalar(1.55);
            c.mat.opacity = 0.92;
            c.mesh.position.set(x, 0.05, z);
            c.mesh.rotation.z = Math.random() * Math.PI * 2;
            c.mesh.scale.setScalar(radius * 2.15);
            c.mesh.visible = true;
        };

        // Pool Ondes de choc
        const shockwaveGeom = trackGeom(new THREE.RingGeometry(0.72, 1.0, 32));
        const shockwavePool: PooledShockwave[] = [];
        for (let i = 0; i < MAX_SHOCKWAVE_POOL; i++) {
            const mat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: new THREE.Color('#facc15').multiplyScalar(1.8),
                    transparent: true,
                    opacity: 0.88,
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
            s.mat.color.set(colorHex).multiplyScalar(1.8);
            s.mat.opacity = 0.92;
            s.mesh.position.set(x, 0.1, z);
            s.mesh.scale.setScalar(startRadius);
            s.mesh.visible = true;
        };

        // Pool Faisceaux orbitaux
        const dropBeamGeom = trackGeom(
            new THREE.CylinderGeometry(0.28, 0.95, 14, 14, 1, true)
        );
        const dropBeamPool: PooledDropBeam[] = [];
        for (let i = 0; i < MAX_DROP_BEAM_POOL; i++) {
            const mat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: new THREE.Color('#38bdf8').multiplyScalar(1.75),
                    transparent: true,
                    opacity: 0.55,
                    blending: THREE.AdditiveBlending,
                    side: THREE.DoubleSide,
                    depthWrite: false,
                })
            );
            const mesh = new THREE.Mesh(dropBeamGeom, mat);
            mesh.visible = false;
            scene.add(mesh);
            dropBeamPool.push({
                mesh,
                mat,
                active: false,
                life: 0,
                maxLife: 0.36,
            });
        }
        let dropBeamCursor = 0;
        const spawnDropBeam = (x: number, z: number, colorHex: string) => {
            const b = dropBeamPool[dropBeamCursor];
            dropBeamCursor = (dropBeamCursor + 1) % MAX_DROP_BEAM_POOL;
            b.active = true;
            b.life = 0.38;
            b.maxLife = 0.38;
            b.mat.color.set(colorHex).multiplyScalar(1.75);
            b.mat.opacity = 0.58;
            b.mesh.position.set(x, 7.0, z);
            b.mesh.scale.set(1, 1, 1);
            b.mesh.visible = true;
        };

        // Pool Arcs de frappe mêlée
        const slashGeom = trackGeom(
            new THREE.RingGeometry(0.55, 1.25, 16, 1, -0.95, 1.9)
        );
        const slashPool: PooledSlashArc[] = [];
        for (let i = 0; i < MAX_SLASH_POOL; i++) {
            const mat = trackMat(
                new THREE.MeshBasicMaterial({
                    color: new THREE.Color('#facc15').multiplyScalar(1.8),
                    transparent: true,
                    opacity: 0.92,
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
            sl.mat.color.set(colorHex).multiplyScalar(1.8);
            sl.mat.opacity = 0.94;
            sl.mesh.position.set(x, 1.2, z);
            sl.mesh.scale.setScalar(heavy ? 1.6 : 1.12);
            sl.mesh.visible = true;
        };

        // Pool Popups Comics
        const popupGeom = trackGeom(new THREE.PlaneGeometry(1.9, 0.95));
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
            mesh.renderOrder = 25;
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
            pop.scale = big ? 1.55 : 0.95;
            pop.mat.opacity = 1;
            pop.mesh.position.set(pop.x, pop.y, pop.z);
            pop.mesh.visible = true;
        };

        // Pool Particules InstancedMesh (340 éclats HDR)
        const particleGeom = trackGeom(new THREE.OctahedronGeometry(0.19, 0));
        const particleInstanced = new THREE.InstancedMesh(
            particleGeom,
            trackMat(
                new THREE.MeshBasicMaterial({
                    color: new THREE.Color('#ffffff').multiplyScalar(1.55),
                })
            ),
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
                const horiz = (0.55 + Math.random() * 1.7) * speedScale;
                p.active = true;
                p.x = x;
                p.y = y;
                p.z = z;
                p.vx = Math.cos(angle) * horiz;
                p.vy = (2.1 + Math.random() * 3.3) * speedScale;
                p.vz = Math.sin(angle) * horiz;
                p.maxLife = 0.4 + Math.random() * 0.44;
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
                    composer.setSize(width, height);
                    bloomPass.setSize(width, height);
                    updateCameraFraming(width, height);
                }
            }
        });
        resizeObserver.observe(container);

        // =====================================================================
        // 7. BOUCLE PRINCIPALE 60 FPS + ANIMATIONS + GLB MIXER + BLOOM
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

            const events = engine.consumeEvents();
            let forceHudSync = false;
            for (let i = 0; i < events.length; i++) {
                const ev = events[i];
                if (ev.type === 'unit_spawn') {
                    spawnDropBeam(ev.x, ev.z, ev.colorHex);
                    spawnShockwave(ev.x, ev.z, ev.colorHex, 0.35, 2.3, 0.42);
                    spawnParticleBurst(
                        ev.x,
                        0.4,
                        ev.z,
                        ev.colorHex,
                        16,
                        1.25,
                        0.95
                    );
                    clashSound.playDeploy(ev.side === 'player');
                } else if (ev.type === 'spawn_slam') {
                    spawnGroundCrater(ev.x, ev.z, ev.radius, ev.colorHex);
                    spawnShockwave(
                        ev.x,
                        ev.z,
                        ev.colorHex,
                        0.45,
                        ev.radius + 1.0,
                        0.52
                    );
                    spawnParticleBurst(
                        ev.x,
                        0.6,
                        ev.z,
                        ev.colorHex,
                        28,
                        1.9,
                        1.3
                    );
                    spawnPopup(ev.x, 3.0, ev.z, ev.label, ev.colorHex, true);
                    if (ev.heavy) shakeIntensity = Math.max(shakeIntensity, 0.36);
                    clashSound.playMeleeHit(true);
                } else if (ev.type === 'leap_slam') {
                    spawnGroundCrater(ev.x, ev.z, ev.radius + 0.3, ev.colorHex);
                    spawnShockwave(
                        ev.x,
                        ev.z,
                        ev.colorHex,
                        0.5,
                        ev.radius + 1.2,
                        0.55
                    );
                    spawnShockwave(
                        ev.x,
                        ev.z,
                        '#facc15',
                        0.3,
                        ev.radius * 0.85,
                        0.38
                    );
                    spawnParticleBurst(
                        ev.x,
                        0.55,
                        ev.z,
                        ev.colorHex,
                        32,
                        2.25,
                        1.4
                    );
                    spawnPopup(
                        ev.x,
                        3.1,
                        ev.z,
                        ev.heavy ? 'SMASH!' : 'POUNCE!',
                        ev.colorHex,
                        true
                    );
                    if (ev.heavy) shakeIntensity = Math.max(shakeIntensity, 0.48);
                    clashSound.playMeleeHit(true);
                } else if (ev.type === 'lightning_arc') {
                    spawnLightningBolt(
                        ev.fromX,
                        ev.fromZ,
                        ev.toX,
                        ev.toZ,
                        ev.colorHex
                    );
                    spawnParticleBurst(
                        ev.toX,
                        1.35,
                        ev.toZ,
                        ev.colorHex,
                        10,
                        1.35,
                        0.9
                    );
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
                            ev.splashRadius + 0.6,
                            0.36
                        );
                    }
                    spawnParticleBurst(
                        ev.x,
                        1.1,
                        ev.z,
                        ev.colorHex,
                        ev.splashRadius > 0 ? 15 : 7,
                        ev.splashRadius > 0 ? 1.65 : 1.0,
                        ev.splashRadius > 0 ? 1.15 : 0.75
                    );
                    if (ev.damage >= 60 || ev.isCrit) {
                        spawnPopup(
                            ev.x,
                            2.4,
                            ev.z,
                            ev.isCrit ? `CRIT -${ev.damage}` : `-${ev.damage}`,
                            ev.isCrit ? '#facc15' : '#ffffff',
                            Boolean(ev.isCrit || ev.damage >= 165)
                        );
                    }
                } else if (ev.type === 'unit_heal') {
                    spawnParticleBurst(
                        ev.x,
                        1.35,
                        ev.z,
                        '#4ade80',
                        5,
                        0.7,
                        0.68,
                        1.5
                    );
                } else if (ev.type === 'unit_ko') {
                    spawnShockwave(ev.x, ev.z, ev.colorHex, 0.4, 2.7, 0.46);
                    spawnParticleBurst(
                        ev.x,
                        1.1,
                        ev.z,
                        ev.colorHex,
                        24,
                        1.8,
                        1.15
                    );
                    spawnPopup(ev.x, 2.7, ev.z, 'K.O.!', '#facc15', true);
                    clashSound.playUnitKo();
                } else if (ev.type === 'death_nova') {
                    spawnGroundCrater(ev.x, ev.z, ev.radius + 0.4, '#f97316');
                    spawnShockwave(
                        ev.x,
                        ev.z,
                        '#f97316',
                        0.5,
                        ev.radius + 1.2,
                        0.62
                    );
                    spawnParticleBurst(
                        ev.x,
                        1.3,
                        ev.z,
                        '#f97316',
                        36,
                        2.45,
                        1.55
                    );
                    spawnPopup(ev.x, 3.2, ev.z, 'NOVA!', '#f97316', true);
                    shakeIntensity = Math.max(shakeIntensity, 0.48);
                    clashSound.playTowerDestroyed(false);
                } else if (ev.type === 'tower_destroyed') {
                    shakeIntensity = ev.kind === 'qg' ? 0.95 : 0.62;
                    spawnGroundCrater(ev.x, ev.z, 2.6, '#f97316');
                    spawnShockwave(ev.x, ev.z, '#facc15', 0.6, 6.0, 0.68);
                    spawnShockwave(ev.x, ev.z, '#ef4444', 0.4, 4.2, 0.52);
                    spawnParticleBurst(
                        ev.x,
                        2.0,
                        ev.z,
                        '#facc15',
                        38,
                        2.65,
                        1.75,
                        9.5
                    );
                    spawnParticleBurst(
                        ev.x,
                        1.6,
                        ev.z,
                        '#ef4444',
                        32,
                        2.35,
                        1.55,
                        9.5
                    );
                    spawnPopup(ev.x, 4.2, ev.z, 'BOOM!', '#facc15', true);
                    clashSound.playTowerDestroyed(ev.kind === 'qg');
                    onBannerEventRef.current?.({
                        id: bannerCounter++,
                        title:
                            ev.kind === 'qg'
                                ? ev.side === 'enemy'
                                    ? 'CHÂTEAU FATALIS DÉTRUIT !'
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

            // Animations rivière shimmer + arbres face caméra + poussières dorées
            const tNow = nowMs * 0.001;
            waterShimmerMat.uniforms.uTime.value = tNow;

            for (let ti = 0; ti < treeBillboards.length; ti++) {
                treeBillboards[ti].quaternion.copy(camera.quaternion);
            }

            const mAttr = moteGeom.getAttribute('position') as THREE.BufferAttribute;
            for (let i = 0; i < AMBIENT_MOTES; i++) {
                let y = mAttr.getY(i) + frameDt * 0.32;
                if (y > 13.5) y = 1.2;
                mAttr.setY(i, y);
                mAttr.setX(
                    i,
                    mAttr.getX(i) +
                        Math.sin(tNow * 0.6 + motePhases[i]) * frameDt * 0.18
                );
            }
            mAttr.needsUpdate = true;

            // Zones de pose
            const activeCardIdx =
                draggingHandIndexRef.current !== null
                    ? draggingHandIndexRef.current
                    : selectedHandIndexRef.current;

            if (activeCardIdx !== null && engine.phase !== 'finished') {
                deployHighlightGroup.visible = true;
                leftPocketMesh.visible = engine.isEnemyFlankDestroyed('left');
                rightPocketMesh.visible = engine.isEnemyFlankDestroyed('right');
                zoneMat.opacity = 0.19 + Math.sin(tNow * 5.5) * 0.06;
                pocketMat.opacity = zoneMat.opacity + 0.04;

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
                    reticleRingMat.color
                        .set(canAfford && clamped.valid ? '#22c55e' : '#ef4444')
                        .multiplyScalar(1.4);
                    const previewRadius = cardStats
                        ? Math.max(
                              1.4,
                              cardStats.power.spawnRadius ?? cardStats.range
                          )
                        : 1.5;
                    rangePreviewMesh.scale.set(
                        previewRadius,
                        previewRadius,
                        1
                    );
                } else {
                    reticleGroup.visible = false;
                }
            } else {
                deployHighlightGroup.visible = false;
                reticleGroup.visible = false;
            }

            // Mise à jour des 6 Tours Studio Marvel (recul tir, flash canon, ruines, traînée PV)
            for (let i = 0; i < engine.towers.length; i++) {
                const t = engine.towers[i];
                const vis = towerVisuals.get(t.id);
                if (!vis) continue;

                vis.intactGroup.visible = !t.destroyed;
                vis.rubbleGroup.visible = t.destroyed;
                vis.hpBarGroup.visible = !t.destroyed;

                if (!t.destroyed) {
                    vis.ringLower.rotation.z = -tNow * 0.85;
                    vis.spriteGroup.quaternion.copy(camera.quaternion);
                    vis.muzzleFlashMesh.quaternion.copy(camera.quaternion);

                    // Recul élastique au tir & impact
                    const recoil = t.fireFlash * 0.09;
                    const hitBump = t.hitFlash * 0.06;
                    vis.spriteGroup.scale.set(
                        1 + recoil + hitBump,
                        1 - recoil * 0.8 + hitBump * 0.4,
                        1
                    );

                    vis.spriteMat.color.copy(whiteColor);
                    if (t.hitFlash > 0.02) {
                        vis.spriteMat.color.lerp(hitColor, t.hitFlash * 0.55);
                    }

                    vis.muzzleFlashMat.opacity = t.fireFlash * 0.95;
                    vis.muzzleFlashMesh.scale.setScalar(0.65 + t.fireFlash * 0.85);

                    if (vis.shieldDome) {
                        vis.shieldDome.visible = !t.active;
                        vis.shieldDome.rotation.z = tNow * 0.55;
                        vis.shieldDome.scale.setScalar(
                            0.96 + Math.sin(tNow * 2.5) * 0.05
                        );
                    }

                    vis.hpBarGroup.quaternion.copy(camera.quaternion);
                    const ratio = Math.max(0.001, t.hp / t.maxHp);
                    vis.lagRatio = Math.max(
                        ratio,
                        vis.lagRatio - frameDt * 0.45
                    );
                    vis.hpFillMesh.scale.x = ratio;
                    vis.hpFillMesh.position.x = -(1 - ratio) * 1.03;
                    vis.hpLagMesh.scale.x = vis.lagRatio;
                    vis.hpLagMesh.position.x = -(1 - vis.lagRatio) * 1.03;
                } else {
                    vis.rubbleSprite.quaternion.copy(camera.quaternion);
                    vis.emberGlowMesh.scale.setScalar(
                        0.92 + Math.sin(tNow * 4 + i) * 0.1
                    );
                }
            }

            // Mise à jour des Unités (Blasons Héroïques + Détourages + Modèles .glb animés)
            activeUnitIdsScratch.clear();
            let beamSlotIdx = 0;

            for (let i = 0; i < engine.units.length; i++) {
                const u = engine.units[i];
                if (!u.alive) continue;
                activeUnitIdsScratch.add(u.id);

                const vis = acquireUnitVisual(u);
                if (!vis) continue;

                const leapArcY = u.isLeaping
                    ? Math.sin(u.leapProgress * Math.PI) * u.leapPeakHeight
                    : 0;

                const lunge = Math.sin(u.attackAnim * Math.PI) * 0.5;
                const lungeX = Math.sin(u.facingAngle) * lunge;
                const lungeZ = Math.cos(u.facingAngle) * lunge;

                const bobY =
                    u.isLeaping || u.stunTimer > 0
                        ? 0
                        : u.isMoving
                          ? Math.abs(Math.sin(u.walkPhase)) * 0.22
                          : Math.sin(tNow * 3.0 + u.id) * 0.04;
                const spawnDropY = u.spawnAnim * u.spawnAnim * 3.6;

                vis.group.position.set(
                    u.x + u.knockX + lungeX,
                    0,
                    u.z + u.knockZ + lungeZ
                );
                vis.bodyGroup.position.y = bobY + spawnDropY + leapArcY;

                const baseScale = u.stats.scale;
                let sx = baseScale;
                let sy = baseScale;
                if (u.isLeaping) {
                    const stretch = Math.sin(u.leapProgress * Math.PI) * 0.2;
                    sy = baseScale * (1 + stretch);
                    sx = baseScale * (1 - stretch * 0.45);
                } else if (u.spawnAnim > 0.02) {
                    const sq = (1 - u.spawnAnim) * 0.16;
                    sy = baseScale * (1 - sq);
                    sx = baseScale * (1 + sq * 0.7);
                } else if (u.isMoving) {
                    const hop = Math.abs(Math.sin(u.walkPhase));
                    sy = baseScale * (0.94 + hop * 0.14);
                    sx = baseScale * (1.04 - hop * 0.07);
                }
                vis.bodyGroup.scale.set(sx, sy, sx);

                const shadowScale =
                    baseScale * Math.max(0.42, 1 - leapArcY * 0.11);
                vis.shadowMesh.scale.setScalar(shadowScale);
                vis.groundGlowMesh.scale.setScalar(
                    baseScale * (0.95 + Math.sin(tNow * 4 + u.id) * 0.08)
                );

                // Animation squelettique si modèle .glb actif !
                if (vis.glbSlot.visible && vis.glbInstance) {
                    vis.glbSlot.rotation.y = u.facingAngle;
                    const desiredState: ClashGltfAnimState = u.isLeaping
                        ? 'leap'
                        : u.attackAnim > 0.05
                          ? 'attack'
                          : u.isMoving
                            ? 'walk'
                            : 'idle';
                    gltfManager.setAnimState(vis.glbInstance, desiredState);
                    vis.glbInstance.mixer?.update(frameDt);
                }

                if (u.stunTimer > 0) {
                    vis.statusRingMesh.visible = true;
                    vis.statusRingMat.color
                        .set('#facc15')
                        .multiplyScalar(1.9);
                    vis.statusRingMesh.rotation.z = tNow * 10;
                } else if (u.slowTimer > 0) {
                    vis.statusRingMesh.visible = true;
                    vis.statusRingMat.color
                        .set('#bae6fd')
                        .multiplyScalar(1.4);
                    vis.statusRingMesh.rotation.z = tNow * 2.2;
                } else {
                    vis.statusRingMesh.visible = false;
                }

                vis.chargeAuraMesh.visible = u.isCharging;
                if (u.isCharging) {
                    vis.chargeAuraMesh.rotation.y = tNow * 7;
                }

                const hasActiveShield = u.maxShieldHp > 0 && u.shieldHp > 0;
                vis.shieldDomeMesh.visible = hasActiveShield;
                if (hasActiveShield) {
                    vis.shieldDomeMesh.rotation.y = tNow * 1.4;
                }

                vis.billboardGroup.quaternion.copy(camera.quaternion);
                vis.hpBarAnchor.quaternion.copy(camera.quaternion);

                if (vis.mandalaMesh.visible) {
                    vis.mandalaMesh.rotation.z = tNow * 1.3;
                }
                vis.standeeMesh.rotation.z = u.isLeaping
                    ? Math.sin(u.leapProgress * Math.PI) * 0.22
                    : u.isMoving
                      ? Math.sin(u.walkPhase) * 0.08
                      : 0;

                vis.pedestalMat.color.copy(vis.basePedestalColor);
                if (u.hitFlash > 0.02) {
                    vis.pedestalMat.color.lerp(whiteColor, u.hitFlash * 0.85);
                    vis.standeeMat.color
                        .copy(whiteColor)
                        .lerp(hitColor, u.hitFlash * 0.6);
                } else {
                    vis.standeeMat.color.copy(whiteColor);
                }

                const hpRatio = Math.max(0.001, u.hp / u.maxHp);
                vis.lagHpRatio = Math.max(
                    hpRatio,
                    vis.lagHpRatio - frameDt * 0.75
                );
                vis.hpFillMesh.scale.x = hpRatio;
                vis.hpFillMesh.position.x = -(1 - hpRatio) * 0.69;
                vis.hpLagMesh.scale.x = vis.lagHpRatio;
                vis.hpLagMesh.position.x = -(1 - vis.lagHpRatio) * 0.69;

                if (u.side === 'player') {
                    vis.hpFillMat.color.copy(
                        hpRatio > 0.5
                            ? hpGreen
                            : hpRatio > 0.25
                              ? hpAmber
                              : hpRed
                    );
                } else {
                    vis.hpFillMat.color.copy(hpRed);
                }

                if (hasActiveShield) {
                    const shRatio = Math.max(0.01, u.shieldHp / u.maxShieldHp);
                    vis.shieldBarBg.visible = true;
                    vis.shieldFillMesh.visible = true;
                    vis.shieldFillMesh.scale.x = shRatio;
                    vis.shieldFillMesh.position.x = -(1 - shRatio) * 0.69;
                } else {
                    vis.shieldBarBg.visible = false;
                    vis.shieldFillMesh.visible = false;
                }

                if (u.beamActive && beamSlotIdx < MAX_BEAM_CONTINUOUS_POOL) {
                    const bSlot = continuousBeamPool[beamSlotIdx++];
                    const dist = Math.hypot(
                        u.beamTargetX - u.x,
                        u.beamTargetZ - u.z
                    );
                    const ramp = 1 + Math.min(1, u.beamLockTime / 2.8) * 1.45;
                    bSlot.group.visible = true;
                    bSlot.group.position.set(u.x, 1.5, u.z);
                    bSlot.group.lookAt(u.beamTargetX, 1.35, u.beamTargetZ);
                    bSlot.group.scale.set(ramp, ramp, Math.max(0.4, dist));
                    bSlot.outerMat.color
                        .set(u.stats.power.vfxColor)
                        .multiplyScalar(2.0);
                    bSlot.ringMesh.rotation.z = tNow * 14;
                }
            }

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

            // Pool Projectiles + Bouclier 3D bombé de Captain America
            for (let i = 0; i < MAX_PROJECTILE_POOL; i++) {
                const slot = projectilePool[i];
                const proj = engine.projectiles[i];
                if (proj && proj.alive) {
                    if (proj.isShieldThrow) {
                        slot.orbGroup.visible = false;
                        slot.beamGroup.visible = false;
                        slot.shieldGroup.visible = true;
                        slot.shieldGroup.position.set(proj.x, proj.y, proj.z);
                        slot.shieldGroup.rotation.y = tNow * 20;
                    } else if (proj.isTowerShot) {
                        slot.orbGroup.visible = false;
                        slot.shieldGroup.visible = false;
                        slot.beamGroup.visible = true;
                        slot.beamGroup.position.set(proj.x, proj.y, proj.z);
                        slot.beamGroup.lookAt(proj.targetX, 1.2, proj.targetZ);
                        slot.beamHaloMat.color
                            .set(proj.colorHex)
                            .multiplyScalar(1.9);
                    } else {
                        slot.beamGroup.visible = false;
                        slot.shieldGroup.visible = false;
                        slot.orbGroup.visible = true;
                        slot.orbGroup.position.set(proj.x, proj.y, proj.z);
                        slot.orbHaloMat.color
                            .set(proj.colorHex)
                            .multiplyScalar(1.9);
                        const pulse = 1 + Math.sin(tNow * 24) * 0.18;
                        slot.orbGroup.scale.setScalar(
                            proj.splashRadius > 0 ? pulse * 1.45 : pulse
                        );
                    }
                } else {
                    slot.orbGroup.visible = false;
                    slot.beamGroup.visible = false;
                    slot.shieldGroup.visible = false;
                }
            }

            for (let i = 0; i < MAX_LIGHTNING_POOL; i++) {
                const bolt = lightningPool[i];
                if (!bolt.active) continue;
                bolt.life -= frameDt;
                if (bolt.life <= 0) {
                    bolt.active = false;
                    bolt.group.visible = false;
                } else {
                    const alpha = bolt.life / bolt.maxLife;
                    bolt.haloMat.opacity = alpha * 0.9;
                    bolt.coreMat.opacity = alpha;
                }
            }

            for (let i = 0; i < MAX_CRATER_POOL; i++) {
                const c = craterPool[i];
                if (!c.active) continue;
                c.life -= frameDt;
                if (c.life <= 0) {
                    c.active = false;
                    c.mesh.visible = false;
                } else {
                    c.mat.opacity = Math.min(1, (c.life / c.maxLife) * 1.6) * 0.9;
                }
            }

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
                s.mat.opacity = (1 - progress) * 0.9;
            }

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
                b.mat.opacity = ratio * 0.58;
            }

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
                sl.mesh.rotation.z = -sl.baseAngle + (p - 0.5) * 1.65;
                sl.mat.opacity = (1 - p) * 0.94;
            }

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
                pop.y += frameDt * 2.3;
                pop.mesh.position.set(pop.x, pop.y, pop.z);
                pop.mesh.quaternion.copy(camera.quaternion);
                const popScale =
                    pop.scale *
                    (p < 0.18 ? 0.65 + (p / 0.18) * 0.55 : 1.2 - p * 0.22);
                pop.mesh.scale.setScalar(popScale);
                pop.mat.opacity = p > 0.6 ? Math.max(0, (1 - p) / 0.4) : 1;
            }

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
                scratchDummy.rotation.set(p.life * 8, p.life * 7, 0);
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

            composer.render();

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

            gltfManager.dispose();
            envRT.dispose();
            composer.dispose();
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
