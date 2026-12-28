'use client';

import * as THREE from 'three';
import { PackType } from '@/types/tcg';
import {
    PACK_DEFINITIONS,
    PACK_VISUALS,
    RARITY_METADATA,
} from '@/services/tcg-config';

export interface Booster3DRegistration {
    id: string;
    canvas: HTMLCanvasElement;
    ctx2d: CanvasRenderingContext2D | null;
    packType: PackType;
    flipped: boolean;
    hideTopSeal: boolean;
    visible: boolean;
    isDragging: boolean;
    isHovered: boolean;
    hoverX: number; // -1..1
    hoverY: number; // -1..1
    dragRotY: number;
    dragRotX: number;
    curRotY: number;
    curRotX: number;
    phase: number;
}

interface PackTextureBundle {
    frontTex: THREE.CanvasTexture;
    backTex: THREE.CanvasTexture;
    crimpTex: THREE.CanvasTexture;
    sideColor: THREE.Color;
    accentColor: THREE.Color;
    secondaryColor: THREE.Color;
    iridescence: number;
}

const OFFSCREEN_W = 310;
const OFFSCREEN_H = 476;
const BOOSTER_ART_CACHE = new Map<string, HTMLImageElement>();

/**
 * Construit une géométrie de sachet Mylar bombé réaliste ("pillow pack")
 * avec bords pincés sur les 4 côtés et renflement central rempli de cartes.
 */
function createPillowPackGeometry(
    width: number,
    height: number,
    depth: number
): THREE.BufferGeometry {
    const geom = new THREE.BoxGeometry(width, height, depth, 20, 28, 3);
    const pos = geom.attributes.position;
    const halfW = width / 2;
    const halfH = height / 2;
    const halfD = depth / 2;

    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);

        const nx = Math.max(-1, Math.min(1, x / halfW));
        const ny = Math.max(-1, Math.min(1, y / halfH));

        const bulgeX = Math.cos(nx * (Math.PI * 0.5));
        const bulgeY = Math.pow(Math.cos(ny * (Math.PI * 0.5)), 0.72);
        const pillowFactor = 0.16 + 0.84 * bulgeX * bulgeY;

        const sealPinch = Math.abs(ny) > 0.88 ? 0.14 : 1.0;
        const nextZ = (z / halfD) * halfD * pillowFactor * sealPinch;

        pos.setZ(i, nextZ);
    }

    geom.computeVertexNormals();
    return geom;
}

/**
 * Génère la texture des rainures métalliques pressées à chaud (soudures haut & bas).
 */
function createCrimpTexture(
    accentHex: string,
    secondaryHex: string
): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const grad = ctx.createLinearGradient(0, 0, canvas.width, 0);
        grad.addColorStop(0, '#090d16');
        grad.addColorStop(0.22, accentHex);
        grad.addColorStop(0.5, '#f8fafc');
        grad.addColorStop(0.78, secondaryHex);
        grad.addColorStop(1, '#090d16');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        for (let x = 0; x < canvas.width; x += 6) {
            ctx.fillStyle = 'rgba(255,255,255,0.28)';
            ctx.fillRect(x, 0, 2, canvas.height);
            ctx.fillStyle = 'rgba(0,0,0,0.48)';
            ctx.fillRect(x + 2, 0, 2, canvas.height);
        }

        ctx.fillStyle = 'rgba(0,0,0,0.75)';
        ctx.fillRect(0, canvas.height - 4, canvas.width, 4);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

/**
 * Dessine la face avant haute définition du booster Marvel Comics sur un Canvas2D.
 */
function drawBoosterFrontCanvas(
    canvas: HTMLCanvasElement,
    packType: PackType,
    artImg: HTMLImageElement | null
) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const def = PACK_DEFINITIONS[packType];
    const vis = PACK_VISUALS[packType];

    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, '#111827');
    bgGrad.addColorStop(0.5, '#07090f');
    bgGrad.addColorStop(1, '#05070c');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    if (artImg && artImg.naturalWidth > 0) {
        const imgRatio = artImg.naturalWidth / artImg.naturalHeight;
        const canvasRatio = w / h;
        let sx = 0;
        let sy = 0;
        let sw = artImg.naturalWidth;
        let sh = artImg.naturalHeight;

        if (imgRatio > canvasRatio) {
            sw = artImg.naturalHeight * canvasRatio;
            sx = (artImg.naturalWidth - sw) / 2;
        } else {
            sh = artImg.naturalWidth / canvasRatio;
            sy = (artImg.naturalHeight - sh) / 2;
        }
        ctx.drawImage(artImg, sx, sy, sw, sh, 0, 0, w, h);
    }

    const topGrad = ctx.createLinearGradient(0, 0, 0, h * 0.34);
    topGrad.addColorStop(0, 'rgba(5, 7, 12, 0.88)');
    topGrad.addColorStop(0.65, 'rgba(5, 7, 12, 0.36)');
    topGrad.addColorStop(1, 'rgba(5, 7, 12, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, w, h * 0.34);

    const botGrad = ctx.createLinearGradient(0, h * 0.58, 0, h);
    botGrad.addColorStop(0, 'rgba(5, 7, 12, 0)');
    botGrad.addColorStop(0.45, 'rgba(5, 7, 12, 0.58)');
    botGrad.addColorStop(1, 'rgba(5, 7, 12, 0.96)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, h * 0.58, w, h * 0.42);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 24, w - 44, h - 48);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.84)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.lineWidth = 2;
    const tagW = w - 130;
    const tagX = (w - tagW) / 2;
    ctx.fillRect(tagX, 34, tagW, 34);
    ctx.strokeRect(tagX, 34, tagW, 34);

    ctx.fillStyle = '#f4f4f5';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(vis.editionTag, w / 2, 51);

    const brickW = 196;
    const brickH = 68;
    const tcgW = 86;
    const totalLogoW = brickW + 12 + tcgW;
    const logoStartX = (w - totalLogoW) / 2;
    const logoY = 84;

    ctx.fillStyle = '#000000';
    ctx.fillRect(logoStartX + 5, logoY + 5, brickW, brickH);
    ctx.fillStyle = '#ec1d24';
    ctx.fillRect(logoStartX, logoY, brickW, brickH);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 4;
    ctx.strokeRect(logoStartX, logoY, brickW, brickH);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 48px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MARVEL', logoStartX + brickW / 2, logoY + brickH / 2 + 2);

    const tcgX = logoStartX + brickW + 12;
    ctx.fillStyle = '#000000';
    ctx.fillRect(tcgX + 5, logoY + 5, tcgW, brickH);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(tcgX, logoY, tcgW, brickH);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 4;
    ctx.strokeRect(tcgX, logoY, tcgW, brickH);

    ctx.fillStyle = '#09090b';
    ctx.font = '900 34px Impact, sans-serif';
    ctx.fillText('TCG', tcgX + tcgW / 2, logoY + brickH / 2 + 2);

    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(vis.seriesLabel, w / 2, logoY + brickH + 26);

    const badgeX = 36;
    const badgeY = h - 196;
    ctx.save();
    ctx.fillStyle = '#000000';
    ctx.fillRect(badgeX + 4, badgeY + 4, 218, 34);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(badgeX, badgeY, 218, 34);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 3;
    ctx.strokeRect(badgeX, badgeY, 218, 34);
    ctx.fillStyle = '#09090b';
    ctx.font = '900 18px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(vis.guaranteeBadge, badgeX + 109, badgeY + 17);
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.font = 'italic 900 54px Impact, sans-serif';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#000000';
    ctx.strokeText(vis.shortTitle, 36, h - 118, w - 190);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(vis.shortTitle, 36, h - 118, w - 190);

    const cx = w - 92;
    const cy = h - 134;
    const radius = 56;
    ctx.beginPath();
    ctx.arc(cx + 4, cy + 5, radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.fill();

    const sealGrad = ctx.createLinearGradient(
        cx - radius,
        cy - radius,
        cx + radius,
        cy + radius
    );
    sealGrad.addColorStop(0, vis.accentHex);
    sealGrad.addColorStop(1, vis.secondaryHex);
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = sealGrad;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    ctx.fillStyle =
        packType === 'elite' || packType === 'free' ? '#09090b' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '900 44px Impact, sans-serif';
    ctx.fillText(String(def.cardCount), cx, cy - 8);
    ctx.font = 'bold 16px monospace';
    ctx.fillText('CARTES', cx, cy + 26);

    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(36, h - 62);
    ctx.lineTo(w - 36, h - 62);
    ctx.stroke();

    ctx.fillStyle = 'rgba(228, 228, 231, 0.88)';
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('© MARVEL COMICS', 36, h - 36);
    ctx.textAlign = 'right';
    ctx.fillText('COLLECTOR EDITION', w - 36, h - 36);
}

/**
 * Dessine le verso du booster avec la languette dorsale, les taux officiels et le code-barres.
 */
function createBoosterBackTexture(packType: PackType): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 960;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const w = canvas.width;
        const h = canvas.height;
        const def = PACK_DEFINITIONS[packType];
        const vis = PACK_VISUALS[packType];

        const bg = ctx.createLinearGradient(0, 0, 0, h);
        if (packType === 'buildings') {
            bg.addColorStop(0, '#0f223d');
            bg.addColorStop(0.5, '#0b1729');
            bg.addColorStop(1, '#070d18');
        } else {
            bg.addColorStop(0, '#161e2e');
            bg.addColorStop(0.5, '#0d121e');
            bg.addColorStop(1, '#070a12');
        }
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        if (packType === 'buildings') {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
            ctx.lineWidth = 1;
            for (let gx = 0; gx < w; gx += 32) {
                ctx.beginPath();
                ctx.moveTo(gx, 0);
                ctx.lineTo(gx, h);
                ctx.stroke();
            }
            for (let gy = 0; gy < h; gy += 32) {
                ctx.beginPath();
                ctx.moveTo(0, gy);
                ctx.lineTo(w, gy);
                ctx.stroke();
            }
        }

        const finGrad = ctx.createLinearGradient(w / 2 - 14, 0, w / 2 + 14, 0);
        finGrad.addColorStop(0, 'rgba(0,0,0,0.65)');
        finGrad.addColorStop(0.5, 'rgba(255,255,255,0.14)');
        finGrad.addColorStop(1, 'rgba(0,0,0,0.72)');
        ctx.fillStyle = finGrad;
        ctx.fillRect(w / 2 - 14, 0, 28, h);

        ctx.fillStyle = '#ec1d24';
        ctx.fillRect(36, 44, 118, 40);
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 3;
        ctx.strokeRect(36, 44, 118, 40);
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 26px Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('MARVEL', 95, 65);

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 28px Impact, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(vis.shortTitle, 170, 66);

        ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 2;
        ctx.fillRect(36, 130, w - 72, 540);
        ctx.strokeRect(36, 130, w - 72, 540);

        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 22px monospace';
        ctx.textAlign = 'left';
        ctx.fillText('TAUX OFFICIELS DE TIRAGE', 62, 174);

        const rarities = ['mythic', 'legendary', 'epic', 'rare', 'common'] as const;
        const barColors: Record<(typeof rarities)[number], string> = {
            mythic: '#ec1d24',
            legendary: '#fbbf24',
            epic: '#a855f7',
            rare: '#38bdf8',
            common: '#94a3b8',
        };

        rarities.forEach((rar, idx) => {
            const y = 235 + idx * 82;
            const pct = def.weights[rar];
            const meta = RARITY_METADATA[rar];

            ctx.fillStyle = barColors[rar];
            ctx.font = 'bold 22px sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText(meta.label.toUpperCase(), 62, y);

            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 24px monospace';
            ctx.textAlign = 'right';
            ctx.fillText(`${pct}%`, w - 62, y);

            ctx.fillStyle = '#1e293b';
            ctx.fillRect(62, y + 18, w - 124, 16);

            const fillW = Math.max(
                pct > 0 ? 12 : 0,
                Math.min(w - 124, ((w - 124) * pct) / 100)
            );
            ctx.fillStyle = barColors[rar];
            ctx.fillRect(62, y + 18, fillW, 16);
        });

        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 18px monospace';
        ctx.textAlign = 'left';
        ctx.fillText('S.H.I.E.L.D. VERIFIED', 36, h - 120);
        ctx.fillText(`LOT: ${vis.lotCode}`, 36, h - 90);
        ctx.fillText(`${def.cardCount} CARTES / PACK`, 36, h - 60);

        const bcX = w - 256;
        const bcY = h - 146;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(bcX, bcY, 220, 92);
        ctx.fillStyle = '#09090b';
        for (let bx = bcX + 14; bx < bcX + 206; bx += 7) {
            const barW = bx % 3 === 0 ? 4 : 2;
            ctx.fillRect(bx, bcY + 12, barW, 50);
        }
        ctx.font = 'bold 16px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(vis.barcode, bcX + 110, bcY + 78);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

/**
 * Moteur WebGL unique partagé pour tous les sachets boosters 3D du site.
 * Évite d'instancier 4 WebGLRenderers simultanés sur /boosters/special,
 * réduit la VRAM de ~75% et met en cache les textures par type de booster.
 */
class SharedBooster3DEngine {
    private renderer: THREE.WebGLRenderer | null = null;
    private scene: THREE.Scene | null = null;
    private camera: THREE.PerspectiveCamera | null = null;
    private packGroup: THREE.Group | null = null;
    private topCrimp: THREE.Mesh | null = null;
    private keyLight: THREE.DirectionalLight | null = null;
    private accentLight: THREE.PointLight | null = null;
    private rimLight: THREE.PointLight | null = null;
    private sideMat: THREE.MeshPhysicalMaterial | null = null;
    private frontMat: THREE.MeshPhysicalMaterial | null = null;
    private backMat: THREE.MeshPhysicalMaterial | null = null;
    private crimpMat: THREE.MeshPhysicalMaterial | null = null;

    private bundleCache = new Map<PackType, PackTextureBundle>();
    private items = new Map<string, Booster3DRegistration>();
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
            camera.position.set(0, 0, 5.8);

            scene.add(new THREE.AmbientLight(0xffffff, 1.35));

            const keyLight = new THREE.DirectionalLight(0xffffff, 1.85);
            keyLight.position.set(2.8, 3.6, 5.2);
            scene.add(keyLight);

            const accentLight = new THREE.PointLight(0xffffff, 2.4, 12);
            accentLight.position.set(-2.6, 1.5, 3.2);
            scene.add(accentLight);

            const rimLight = new THREE.PointLight(0xffffff, 1.9, 12);
            rimLight.position.set(2.8, -2.0, 2.5);
            scene.add(rimLight);

            const packGroup = new THREE.Group();
            scene.add(packGroup);

            const sideMat = new THREE.MeshPhysicalMaterial({
                color: 0x334155,
                metalness: 0.85,
                roughness: 0.24,
                clearcoat: 1.0,
                clearcoatRoughness: 0.16,
                iridescence: 0.65,
                iridescenceIOR: 1.35,
            });

            const frontMat = new THREE.MeshPhysicalMaterial({
                metalness: 0.28,
                roughness: 0.22,
                clearcoat: 0.95,
                clearcoatRoughness: 0.15,
                iridescence: 0.55,
                iridescenceIOR: 1.4,
            });

            const backMat = new THREE.MeshPhysicalMaterial({
                metalness: 0.42,
                roughness: 0.28,
                clearcoat: 0.75,
                clearcoatRoughness: 0.2,
                iridescence: 0.35,
                iridescenceIOR: 1.3,
            });

            const bodyGeom = createPillowPackGeometry(1.88, 2.72, 0.26);
            const bodyMesh = new THREE.Mesh(bodyGeom, [
                sideMat,
                sideMat,
                sideMat,
                sideMat,
                frontMat,
                backMat,
            ]);
            packGroup.add(bodyMesh);

            const crimpGeom = new THREE.BoxGeometry(1.9, 0.22, 0.045);
            const crimpMat = new THREE.MeshPhysicalMaterial({
                metalness: 0.82,
                roughness: 0.22,
                clearcoat: 0.9,
                clearcoatRoughness: 0.15,
            });

            const bottomCrimp = new THREE.Mesh(crimpGeom, crimpMat);
            bottomCrimp.position.y = -1.45;
            packGroup.add(bottomCrimp);

            const topCrimp = new THREE.Mesh(crimpGeom, crimpMat);
            topCrimp.position.y = 1.45;
            packGroup.add(topCrimp);

            this.renderer = renderer;
            this.scene = scene;
            this.camera = camera;
            this.packGroup = packGroup;
            this.topCrimp = topCrimp;
            this.keyLight = keyLight;
            this.accentLight = accentLight;
            this.rimLight = rimLight;
            this.sideMat = sideMat;
            this.frontMat = frontMat;
            this.backMat = backMat;
            this.crimpMat = crimpMat;
            this.initialized = true;
            return true;
        } catch {
            this.failed = true;
            return false;
        }
    }

    private getPackBundle(packType: PackType): PackTextureBundle {
        const cached = this.bundleCache.get(packType);
        if (cached) return cached;

        const vis = PACK_VISUALS[packType];
        const frontCanvas = document.createElement('canvas');
        frontCanvas.width = 640;
        frontCanvas.height = 960;

        const cachedArt = BOOSTER_ART_CACHE.get(vis.artworkUrl) ?? null;
        drawBoosterFrontCanvas(frontCanvas, packType, cachedArt);
        const frontTex = new THREE.CanvasTexture(frontCanvas);
        frontTex.colorSpace = THREE.SRGBColorSpace;
        frontTex.anisotropy = 4;

        const backTex = createBoosterBackTexture(packType);
        const crimpTex = createCrimpTexture(vis.accentHex, vis.secondaryHex);

        const bundle: PackTextureBundle = {
            frontTex,
            backTex,
            crimpTex,
            sideColor: new THREE.Color(vis.accentHex).multiplyScalar(0.45),
            accentColor: new THREE.Color(vis.accentHex),
            secondaryColor: new THREE.Color(vis.secondaryHex),
            iridescence:
                packType === 'cosmic' || packType === 'elite'
                    ? 0.85
                    : packType === 'buildings'
                      ? 0.65
                      : 0.45,
        };
        this.bundleCache.set(packType, bundle);

        if (!cachedArt) {
            const artImg = new window.Image();
            artImg.crossOrigin = 'anonymous';
            artImg.onload = () => {
                BOOSTER_ART_CACHE.set(vis.artworkUrl, artImg);
                drawBoosterFrontCanvas(frontCanvas, packType, artImg);
                frontTex.needsUpdate = true;
                // Force un rafraîchissement au prochain tick même si idle
                this.lastIdleRenderAt = 0;
            };
            artImg.src = vis.artworkUrl;
        }

        return bundle;
    }

    public register(item: Booster3DRegistration): boolean {
        if (!this.ensureInit()) return false;
        // Pré-charge immédiatement le bundle de ce booster
        this.getPackBundle(item.packType);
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
                !this.packGroup ||
                !this.topCrimp ||
                !this.keyLight ||
                !this.accentLight ||
                !this.rimLight ||
                !this.sideMat ||
                !this.frontMat ||
                !this.backMat ||
                !this.crimpMat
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
                const ctx = item.ctx2d;
                if (!ctx) continue;

                const baseFlipY = item.flipped ? Math.PI : 0;
                const isFlipping = Math.abs(baseFlipY - item.curRotY) > 0.08;
                const isInteractive =
                    item.isDragging || item.isHovered || isFlipping;

                if (!isInteractive && !shouldRenderIdle) continue;

                if (!item.isDragging) {
                    item.dragRotY *= 0.92;
                    item.dragRotX *= 0.92;
                }

                const hoverRotY = item.isHovered ? item.hoverX * 0.34 : 0;
                const hoverRotX = item.isHovered ? item.hoverY * 0.22 : 0;

                const targetY =
                    baseFlipY +
                    hoverRotY +
                    item.dragRotY +
                    Math.sin(t * 1.1 + item.phase) * 0.07;
                const targetX =
                    hoverRotX +
                    item.dragRotX +
                    Math.cos(t * 0.9 + item.phase) * 0.035;

                item.curRotY += (targetY - item.curRotY) * 0.12;
                item.curRotX += (targetX - item.curRotX) * 0.12;

                this.packGroup.rotation.y = item.curRotY;
                this.packGroup.rotation.x = item.curRotX;
                this.packGroup.position.y =
                    Math.sin(t * 1.6 + item.phase) * 0.055;
                this.topCrimp.visible = !item.hideTopSeal;

                const bundle = this.getPackBundle(item.packType);
                this.sideMat.color.copy(bundle.sideColor);
                this.frontMat.map = bundle.frontTex;
                this.frontMat.iridescence = bundle.iridescence;
                this.backMat.map = bundle.backTex;
                this.crimpMat.map = bundle.crimpTex;

                this.accentLight.color.copy(bundle.accentColor);
                this.accentLight.position.x =
                    -2.4 + Math.sin(t * 1.3 + item.phase) * 1.4;
                this.rimLight.color.copy(bundle.secondaryColor);
                this.rimLight.position.y =
                    -1.6 + Math.cos(t * 1.1 + item.phase) * 1.1;

                if (item.isHovered) {
                    this.keyLight.position.set(
                        2.5 + item.hoverX * 3.2,
                        3.2 - item.hoverY * 2.5,
                        5.2
                    );
                } else {
                    this.keyLight.position.set(2.8, 3.6, 5.2);
                }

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

let singleton: SharedBooster3DEngine | null = null;

export function getSharedBooster3DEngine(): SharedBooster3DEngine {
    if (!singleton) {
        singleton = new SharedBooster3DEngine();
    }
    return singleton;
}
