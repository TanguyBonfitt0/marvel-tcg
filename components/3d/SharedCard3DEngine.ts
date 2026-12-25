'use client';

import * as THREE from 'three';
import { CardRarity, MarvelCard as MarvelCardType } from '@/types/tcg';
import {
    MARVEL_IMAGE_BY_ID,
    normalizeCardRarity,
    resolveMarvelCardImage,
} from '@/lib/marvel-catalog';
import {
    createCardBackTexture,
    drawCardFrontCanvas,
    IRIDESCENCE_BY_RARITY,
    RARITY_EDGE_COLORS,
} from '@/components/3d/card3d-textures';

export interface Card3DRegistration {
    id: string;
    canvas: HTMLCanvasElement;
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
}

const OFFSCREEN_W = 340;
const OFFSCREEN_H = 490;
const MAX_TEXTURE_CACHE = 96;

class SharedCard3DEngine {
    private renderer: THREE.WebGLRenderer | null = null;
    private scene: THREE.Scene | null = null;
    private camera: THREE.PerspectiveCamera | null = null;
    private mesh: THREE.Mesh | null = null;
    private keyLight: THREE.DirectionalLight | null = null;
    private holoLight: THREE.PointLight | null = null;
    private edgeMat: THREE.MeshPhysicalMaterial | null = null;
    private frontMat: THREE.MeshPhysicalMaterial | null = null;
    private backMat: THREE.MeshPhysicalMaterial | null = null;
    private backTexCache = new Map<CardRarity, THREE.CanvasTexture>();
    private frontTexCache = new Map<
        string,
        { tex: THREE.CanvasTexture; canvas: HTMLCanvasElement; loaded: boolean }
    >();
    private items = new Map<string, Card3DRegistration>();
    private rafId: number | null = null;
    private clock = new THREE.Clock();
    private initialized = false;
    private failed = false;

    private ensureInit(): boolean {
        if (this.initialized) return true;
        if (this.failed || typeof window === 'undefined') return false;

        try {
            const renderer = new THREE.WebGLRenderer({
                antialias: true,
                alpha: true,
                powerPreference: 'high-performance',
            });
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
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
            camera.position.set(0, 0, 5.25);

            scene.add(new THREE.AmbientLight(0xffffff, 1.45));

            const keyLight = new THREE.DirectionalLight(0xffffff, 1.75);
            keyLight.position.set(2.5, 3.4, 5.0);
            scene.add(keyLight);

            const holoLight = new THREE.PointLight(0xffffff, 2.3, 12);
            holoLight.position.set(-2.2, 1.4, 3.0);
            scene.add(holoLight);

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
            scene.add(mesh);

            this.renderer = renderer;
            this.scene = scene;
            this.camera = camera;
            this.mesh = mesh;
            this.keyLight = keyLight;
            this.holoLight = holoLight;
            this.edgeMat = edgeMat;
            this.frontMat = frontMat;
            this.backMat = backMat;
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

    private getFrontTexture(
        card: MarvelCardType,
        quantity?: number,
        isNew?: boolean
    ): THREE.CanvasTexture {
        const key = `${card.id}:${quantity ?? 0}:${isNew ? 1 : 0}`;
        const existing = this.frontTexCache.get(key);
        if (existing) {
            // LRU refresh
            this.frontTexCache.delete(key);
            this.frontTexCache.set(key, existing);
            return existing.tex;
        }

        // Evict oldest texture si le cache dépasse la limite
        if (this.frontTexCache.size >= MAX_TEXTURE_CACHE) {
            const oldestKey = this.frontTexCache.keys().next().value;
            if (oldestKey) {
                const old = this.frontTexCache.get(oldestKey);
                old?.tex.dispose();
                this.frontTexCache.delete(oldestKey);
            }
        }

        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 736;
        drawCardFrontCanvas(canvas, card, null, quantity, isNew);

        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;

        const entry = { tex, canvas, loaded: false };
        this.frontTexCache.set(key, entry);

        const primaryUrl = resolveMarvelCardImage(card.id, card.image_url);
        const backupUrl = MARVEL_IMAGE_BY_ID.get(card.id) || '';

        const loadImg = (url: string, triedBackup = false) => {
            if (!url) return;
            const img = new window.Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                if (!this.frontTexCache.has(key)) return;
                drawCardFrontCanvas(canvas, card, img, quantity, isNew);
                tex.needsUpdate = true;
                entry.loaded = true;
            };
            img.onerror = () => {
                if (!triedBackup && backupUrl && backupUrl !== url) {
                    loadImg(backupUrl, true);
                }
            };
            img.src = url;
        };
        loadImg(primaryUrl);

        return tex;
    }

    public register(item: Card3DRegistration): boolean {
        if (!this.ensureInit()) return false;
        this.items.set(item.id, item);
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

    private lastIdleRenderAt = 0;

    private startLoop() {
        if (this.rafId !== null) return;
        const tick = (now: number) => {
            this.rafId = window.requestAnimationFrame(tick);
            if (
                document.visibilityState === 'hidden' ||
                !this.renderer ||
                !this.scene ||
                !this.camera ||
                !this.mesh ||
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

                const ctx = item.canvas.getContext('2d');
                if (!ctx) continue;

                const rarity = normalizeCardRarity(item.card.rarity, item.card);
                const edgeHex = RARITY_EDGE_COLORS[rarity];

                const targetRy = item.isHovered
                    ? item.hoverX * 0.42
                    : Math.sin(t * 1.15 + item.phase) * 0.14;
                const targetRx = item.isHovered
                    ? item.hoverY * 0.3
                    : Math.cos(t * 0.95 + item.phase) * 0.055;

                item.curRy += (targetRy - item.curRy) * 0.18;
                item.curRx += (targetRx - item.curRx) * 0.18;

                this.mesh.rotation.y = item.curRy;
                this.mesh.rotation.x = item.curRx;
                this.mesh.position.y =
                    Math.sin(t * 1.45 + item.phase) * 0.04;

                this.edgeMat.color.set(edgeHex);
                this.frontMat.map = this.getFrontTexture(
                    item.card,
                    item.quantity,
                    item.isNew
                );
                this.frontMat.metalness = rarity === 'common' ? 0.08 : 0.24;
                this.frontMat.roughness = rarity === 'common' ? 0.35 : 0.18;
                this.frontMat.iridescence = IRIDESCENCE_BY_RARITY[rarity];
                this.frontMat.needsUpdate = false;

                this.backMat.map = this.getBackTexture(rarity);

                this.holoLight.color.set(edgeHex);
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
