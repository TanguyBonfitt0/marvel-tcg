'use client';

import * as THREE from 'three';
import { CardRarity, MarvelCard as MarvelCardType } from '@/types/tcg';
import {
    MARVEL_IMAGE_BY_ID,
    normalizeCardRarity,
    normalizeCardType,
    resolveMarvelCardImage,
} from '@/lib/marvel-catalog';
import {
    createCardBackTexture,
    createMythicHoloRingTexture,
    createMythicHoloShimmerTexture,
    drawCardFrontCanvas,
    drawMythicHoloCharacterCanvas,
    getMythicHoloCutoutUrl,
    IRIDESCENCE_BY_RARITY,
    loadCachedCardImage,
    RARITY_THREE_COLORS,
} from '@/components/3d/card3d-textures';

export interface Card3DRegistration {
    id: string;
    canvas: HTMLCanvasElement;
    ctx2d?: CanvasRenderingContext2D | null;
    card: MarvelCardType;
    quantity?: number;
    isNew?: boolean;
    visible: boolean;
    hoverX: number; // -1..1
    hoverY: number; // -1..1
    isHovered: boolean;
    curRx: number;
    curRy: number;
    phase: number;
    // Pré-calculés une seule fois à l'enregistrement pour zéro allocation en boucle rAF
    cachedRarity?: CardRarity;
    cachedIsMythic?: boolean;
    cachedCardType?: 'character' | 'building';
    cachedTextureKey?: string;
}

const OFFSCREEN_W = 340;
const OFFSCREEN_H = 490;
const MAX_TEXTURE_CACHE = 96;

class SharedCard3DEngine {
    private renderer: THREE.WebGLRenderer | null = null;
    private scene: THREE.Scene | null = null;
    private camera: THREE.PerspectiveCamera | null = null;
    private cardGroup: THREE.Group | null = null;
    private keyLight: THREE.DirectionalLight | null = null;
    private holoLight: THREE.PointLight | null = null;
    private edgeMat: THREE.MeshPhysicalMaterial | null = null;
    private frontMat: THREE.MeshPhysicalMaterial | null = null;
    private backMat: THREE.MeshPhysicalMaterial | null = null;

    // Calques hologramme 3D partagés pour les cartes Mythiques
    private mythicHoloGroup: THREE.Group | null = null;
    private mythicShimmerTex: THREE.CanvasTexture | null = null;
    private mythicShimmerMat: THREE.MeshBasicMaterial | null = null;
    private mythicRingMesh: THREE.Mesh | null = null;
    private mythicCharMat: THREE.MeshBasicMaterial | null = null;
    private mythicEchoMat: THREE.MeshBasicMaterial | null = null;
    private mythicCharMesh: THREE.Mesh | null = null;
    private mythicEchoMesh: THREE.Mesh | null = null;

    private backTexCache = new Map<CardRarity, THREE.CanvasTexture>();
    private frontTexCache = new Map<
        string,
        {
            tex: THREE.CanvasTexture;
            holoTex?: THREE.CanvasTexture;
            canvas: HTMLCanvasElement;
            holoCanvas?: HTMLCanvasElement;
            loaded: boolean;
        }
    >();
    private items = new Map<string, Card3DRegistration>();
    private rafId: number | null = null;
    private clock = new THREE.Clock();
    private initialized = false;
    private failed = false;
    private lastIdleRenderAt = 0;

    private ensureInit(): boolean {
        if (this.initialized) return true;
        if (this.failed || typeof window === 'undefined') return false;

        try {
            const renderer = new THREE.WebGLRenderer({
                antialias: true,
                alpha: true,
                powerPreference: 'high-performance',
            });
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
            renderer.setSize(OFFSCREEN_W, OFFSCREEN_H, false);
            renderer.toneMapping = THREE.ACESFilmicToneMapping;
            renderer.toneMappingExposure = 1.15;

            const scene = new THREE.Scene();
            const camera = new THREE.PerspectiveCamera(
                34,
                OFFSCREEN_W / OFFSCREEN_H,
                0.1,
                100
            );
            camera.position.set(0, 0.04, 5.55);

            scene.add(new THREE.AmbientLight(0xffffff, 1.45));

            const keyLight = new THREE.DirectionalLight(0xffffff, 1.75);
            keyLight.position.set(2.5, 3.4, 5.0);
            scene.add(keyLight);

            const holoLight = new THREE.PointLight(0xffffff, 2.3, 12);
            holoLight.position.set(-2.2, 1.4, 3.0);
            scene.add(holoLight);

            const cardGroup = new THREE.Group();
            scene.add(cardGroup);

            const edgeMat = new THREE.MeshPhysicalMaterial({
                color: 0xffffff,
                metalness: 0.9,
                roughness: 0.2,
                clearcoat: 1.0,
            });
            const frontMat = new THREE.MeshPhysicalMaterial({
                metalness: 0.2,
                roughness: 0.22,
                clearcoat: 1.0,
                clearcoatRoughness: 0.12,
                iridescence: 0.5,
                iridescenceIOR: 1.45,
            });
            const backMat = new THREE.MeshPhysicalMaterial({
                metalness: 0.35,
                roughness: 0.25,
                clearcoat: 0.85,
            });

            const geom = new THREE.BoxGeometry(2.05, 2.95, 0.068);
            const mesh = new THREE.Mesh(geom, [
                edgeMat,
                edgeMat,
                edgeMat,
                edgeMat,
                frontMat,
                backMat,
            ]);
            cardGroup.add(mesh);

            // Groupe Hologramme 3D Frame-Break exclusif aux cartes Mythiques
            const mythicHoloGroup = new THREE.Group();
            mythicHoloGroup.visible = false;
            cardGroup.add(mythicHoloGroup);

            const mythicShimmerTex = createMythicHoloShimmerTexture();
            const mythicShimmerMat = new THREE.MeshBasicMaterial({
                map: mythicShimmerTex,
                transparent: true,
                opacity: 0.22,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            });
            const mythicShimmerMesh = new THREE.Mesh(
                new THREE.PlaneGeometry(1.96, 2.86),
                mythicShimmerMat
            );
            mythicShimmerMesh.position.set(0, 0, 0.044);
            mythicHoloGroup.add(mythicShimmerMesh);

            const ringTex = createMythicHoloRingTexture();
            const mythicRingMesh = new THREE.Mesh(
                new THREE.PlaneGeometry(2.2, 2.2),
                new THREE.MeshBasicMaterial({
                    map: ringTex,
                    transparent: true,
                    opacity: 0.7,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                })
            );
            mythicRingMesh.position.set(0, 0.35, 0.1);
            mythicHoloGroup.add(mythicRingMesh);

            const mythicEchoMat = new THREE.MeshBasicMaterial({
                color: new THREE.Color('#38bdf8'),
                transparent: true,
                opacity: 0.28,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            });
            const mythicEchoMesh = new THREE.Mesh(
                new THREE.PlaneGeometry(2.1, 2.64),
                mythicEchoMat
            );
            mythicEchoMesh.position.set(0.04, 0.44, 0.23);
            mythicHoloGroup.add(mythicEchoMesh);

            const mythicCharMat = new THREE.MeshBasicMaterial({
                transparent: true,
                opacity: 0.98,
                depthWrite: false,
            });
            const mythicCharMesh = new THREE.Mesh(
                new THREE.PlaneGeometry(2.14, 2.68),
                mythicCharMat
            );
            mythicCharMesh.position.set(0, 0.46, 0.34);
            mythicHoloGroup.add(mythicCharMesh);

            this.renderer = renderer;
            this.scene = scene;
            this.camera = camera;
            this.cardGroup = cardGroup;
            this.keyLight = keyLight;
            this.holoLight = holoLight;
            this.edgeMat = edgeMat;
            this.frontMat = frontMat;
            this.backMat = backMat;
            this.mythicHoloGroup = mythicHoloGroup;
            this.mythicShimmerTex = mythicShimmerTex;
            this.mythicShimmerMat = mythicShimmerMat;
            this.mythicRingMesh = mythicRingMesh;
            this.mythicCharMat = mythicCharMat;
            this.mythicEchoMat = mythicEchoMat;
            this.mythicCharMesh = mythicCharMesh;
            this.mythicEchoMesh = mythicEchoMesh;
            this.initialized = true;
            return true;
        } catch {
            this.failed = true;
            return false;
        }
    }

    private getBackTexture(rarity: CardRarity): THREE.CanvasTexture {
        let tex = this.backTexCache.get(rarity);
        if (!tex) {
            tex = createCardBackTexture(rarity);
            this.backTexCache.set(rarity, tex);
        }
        return tex;
    }

    private getCardTextures(
        item: Card3DRegistration,
        rarity: CardRarity,
        cardType: 'character' | 'building',
        key: string
    ): { frontTex: THREE.CanvasTexture; holoTex?: THREE.CanvasTexture } {
        const existing = this.frontTexCache.get(key);
        if (existing) {
            this.frontTexCache.delete(key);
            this.frontTexCache.set(key, existing);
            return { frontTex: existing.tex, holoTex: existing.holoTex };
        }

        if (this.frontTexCache.size >= MAX_TEXTURE_CACHE) {
            const oldestKey = this.frontTexCache.keys().next().value;
            if (oldestKey) {
                const old = this.frontTexCache.get(oldestKey);
                old?.tex.dispose();
                old?.holoTex?.dispose();
                this.frontTexCache.delete(oldestKey);
            }
        }

        const { card, quantity, isNew } = item;
        const isBuilding = cardType === 'building';
        const cutoutUrl =
            !isBuilding && rarity === 'mythic'
                ? getMythicHoloCutoutUrl(card.id)
                : null;
        const isMythicHolo = Boolean(cutoutUrl);

        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 736;
        drawCardFrontCanvas(canvas, card, null, quantity, isNew, {
            mythicPortalBackdrop: isMythicHolo,
        });

        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;

        let holoCanvas: HTMLCanvasElement | undefined;
        let holoTex: THREE.CanvasTexture | undefined;
        if (isMythicHolo) {
            holoCanvas = document.createElement('canvas');
            holoCanvas.width = 384;
            holoCanvas.height = 512;
            holoTex = new THREE.CanvasTexture(holoCanvas);
            holoTex.colorSpace = THREE.SRGBColorSpace;
            holoTex.anisotropy = 4;
        }

        const entry = { tex, holoTex, canvas, holoCanvas, loaded: false };
        this.frontTexCache.set(key, entry);

        const primaryUrl = resolveMarvelCardImage(
            card.id,
            card.image_url,
            cardType
        );
        const backupUrl = isBuilding
            ? ''
            : MARVEL_IMAGE_BY_ID.get(card.id) || '';

        const onArtLoaded = (img: HTMLImageElement) => {
            if (!this.frontTexCache.has(key)) return;
            drawCardFrontCanvas(canvas, card, img, quantity, isNew, {
                mythicPortalBackdrop: isMythicHolo,
            });
            tex.needsUpdate = true;
            entry.loaded = true;
            this.lastIdleRenderAt = 0;
        };

        loadCachedCardImage(primaryUrl, onArtLoaded, () => {
            if (backupUrl && backupUrl !== primaryUrl) {
                loadCachedCardImage(backupUrl, onArtLoaded);
            }
        });

        if (isMythicHolo && cutoutUrl && holoCanvas && holoTex) {
            const targetHoloCanvas = holoCanvas;
            const targetHoloTex = holoTex;
            loadCachedCardImage(cutoutUrl, (cImg) => {
                if (!this.frontTexCache.has(key)) return;
                drawMythicHoloCharacterCanvas(targetHoloCanvas, cImg);
                targetHoloTex.needsUpdate = true;
                this.lastIdleRenderAt = 0;
            });
        }

        return { frontTex: tex, holoTex };
    }

    public register(item: Card3DRegistration): boolean {
        if (!this.ensureInit()) return false;
        const rarity = normalizeCardRarity(item.card.rarity, item.card);
        const cardType = normalizeCardType(item.card.card_type);
        item.ctx2d = item.canvas.getContext('2d');
        item.cachedRarity = rarity;
        item.cachedIsMythic = rarity === 'mythic';
        item.cachedCardType = cardType;
        item.cachedTextureKey = `${cardType}:${item.card.id}:${item.quantity ?? 0}:${item.isNew ? 1 : 0}`;
        this.items.set(item.id, item);
        this.lastIdleRenderAt = 0;
        this.startLoop();
        return true;
    }

    public unregister(id: string) {
        this.items.delete(id);
        if (this.items.size === 0 && this.rafId !== null) {
            window.cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
    }

    private startLoop() {
        if (this.rafId !== null) return;
        const tick = (now: number) => {
            this.rafId = window.requestAnimationFrame(tick);
            if (
                document.visibilityState === 'hidden' ||
                !this.renderer ||
                !this.scene ||
                !this.camera ||
                !this.cardGroup ||
                !this.edgeMat ||
                !this.frontMat ||
                !this.backMat ||
                !this.keyLight ||
                !this.holoLight
            ) {
                return;
            }

            const shouldRenderIdle = now - this.lastIdleRenderAt >= 33;
            if (shouldRenderIdle) {
                this.lastIdleRenderAt = now;
            }

            const t = this.clock.getElapsedTime();
            const srcCanvas = this.renderer.domElement;

            for (const item of this.items.values()) {
                if (!item.visible) continue;
                if (!item.isHovered && !shouldRenderIdle) continue;

                const ctx = item.ctx2d;
                if (!ctx) continue;

                const rarity = item.cachedRarity ?? 'common';
                const isMythic = item.cachedIsMythic ?? false;
                const cardType = item.cachedCardType ?? 'character';
                const textureKey = item.cachedTextureKey ?? `${cardType}:${item.card.id}:0:0`;
                const edgeColor = RARITY_THREE_COLORS[rarity];

                const targetRy = item.isHovered
                    ? item.hoverX * 0.44
                    : Math.sin(t * 1.15 + item.phase) *
                      (isMythic ? 0.2 : 0.14);
                const targetRx = item.isHovered
                    ? item.hoverY * 0.3
                    : Math.cos(t * 0.95 + item.phase) * 0.055;

                item.curRy += (targetRy - item.curRy) * 0.18;
                item.curRx += (targetRx - item.curRx) * 0.18;

                this.cardGroup.rotation.y = item.curRy;
                this.cardGroup.rotation.x = item.curRx;
                this.cardGroup.position.y =
                    Math.sin(t * 1.45 + item.phase) * 0.04;

                const { frontTex, holoTex } = this.getCardTextures(
                    item,
                    rarity,
                    cardType,
                    textureKey
                );

                this.edgeMat.color.copy(edgeColor);
                this.frontMat.map = frontTex;
                this.frontMat.metalness = rarity === 'common' ? 0.08 : 0.24;
                this.frontMat.roughness = rarity === 'common' ? 0.35 : 0.18;
                this.frontMat.iridescence = IRIDESCENCE_BY_RARITY[rarity];

                this.backMat.map = this.getBackTexture(rarity);

                // Activation de l'hologramme 3D jaillissant uniquement pour les cartes Mythiques
                if (
                    this.mythicHoloGroup &&
                    this.mythicCharMat &&
                    this.mythicEchoMat &&
                    this.mythicRingMesh &&
                    this.mythicCharMesh &&
                    this.mythicEchoMesh
                ) {
                    if (isMythic && holoTex) {
                        this.camera.position.set(0, 0.14, 6.25);
                        this.mythicHoloGroup.visible = true;
                        this.mythicCharMat.map = holoTex;
                        this.mythicEchoMat.map = holoTex;
                        if (this.mythicShimmerTex && this.mythicShimmerMat) {
                            this.mythicShimmerTex.offset.x =
                                (item.curRy * 0.55 + t * 0.12 + item.phase * 0.2) % 1;
                            this.mythicShimmerTex.offset.y =
                                (item.curRx * 0.4 + t * 0.07) % 1;
                            this.mythicShimmerMat.opacity =
                                0.18 +
                                Math.abs(
                                    Math.sin(item.curRy * 2.2 + t * 1.1 + item.phase)
                                ) *
                                    0.1;
                        }
                        this.mythicRingMesh.rotation.z =
                            t * 0.4 + item.phase;
                        this.mythicCharMesh.position.z =
                            0.34 + Math.sin(t * 2.1 + item.phase) * 0.03;
                        this.mythicEchoMesh.position.x =
                            Math.sin(t * 3.0 + item.phase) * 0.04;
                    } else {
                        this.camera.position.set(0, 0.02, 5.45);
                        this.mythicHoloGroup.visible = false;
                    }
                }

                this.holoLight.color.copy(edgeColor);
                this.holoLight.position.set(
                    item.isHovered
                        ? item.hoverX * 3.0
                        : Math.sin(t * 1.3 + item.phase) * 2.4,
                    item.isHovered
                        ? -item.hoverY * 2.2
                        : Math.cos(t * 1.1 + item.phase) * 1.6,
                    3.2
                );
                this.keyLight.position.set(
                    item.isHovered ? 2.0 + item.hoverX * 3.0 : 2.4,
                    item.isHovered ? 2.8 - item.hoverY * 2.2 : 3.2,
                    5.0
                );

                this.renderer.render(this.scene, this.camera);

                ctx.clearRect(0, 0, item.canvas.width, item.canvas.height);
                ctx.drawImage(
                    srcCanvas,
                    0,
                    0,
                    item.canvas.width,
                    item.canvas.height
                );
            }
        };
        this.rafId = window.requestAnimationFrame(tick);
    }
}

let singleton: SharedCard3DEngine | null = null;

export function getSharedCard3DEngine(): SharedCard3DEngine {
    if (!singleton) {
        singleton = new SharedCard3DEngine();
    }
    return singleton;
}
