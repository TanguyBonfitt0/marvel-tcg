'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { PackType } from '@/types/tcg';
import {
    PACK_DEFINITIONS,
    PACK_VISUALS,
    RARITY_METADATA,
} from '@/services/tcg-config';

interface ThreeBoosterCanvasProps {
    packType: PackType;
    flipped?: boolean;
    hideTopSeal?: boolean;
    size?: 'md' | 'lg';
    onClickPack?: () => void;
    onFallback?: () => void;
}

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
    const geom = new THREE.BoxGeometry(width, height, depth, 24, 34, 4);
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

        // Profil cosinus lisse : plat près des soudures haut/bas et bords latéraux, bombé au centre
        const bulgeX = Math.cos(nx * (Math.PI * 0.5));
        const bulgeY = Math.pow(Math.cos(ny * (Math.PI * 0.5)), 0.72);
        const pillowFactor = 0.16 + 0.84 * bulgeX * bulgeY;

        // Pincement net tout en haut et tout en bas (zone de soudure thermique)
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
function createCrimpTexture(accentHex: string, secondaryHex: string): THREE.CanvasTexture {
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

        // Rainures verticales pressées à chaud
        for (let x = 0; x < canvas.width; x += 6) {
            ctx.fillStyle = 'rgba(255,255,255,0.28)';
            ctx.fillRect(x, 0, 2, canvas.height);
            ctx.fillStyle = 'rgba(0,0,0,0.48)';
            ctx.fillRect(x + 2, 0, 2, canvas.height);
        }

        // Ligne d'encre noire en bordure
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

    // Fond de secours sombre
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, '#111827');
    bgGrad.addColorStop(0.5, '#07090f');
    bgGrad.addColorStop(1, '#05070c');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Artwork plein cadre (cover)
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

    // Vignettage haut & bas pour lisibilité comics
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

    // Cadre intérieur métallique subtil
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 24, w - 44, h - 48);

    // Bandeau supérieur d'édition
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

    // Bloc iconique MARVEL + TCG
    const brickW = 196;
    const brickH = 68;
    const tcgW = 86;
    const totalLogoW = brickW + 12 + tcgW;
    const logoStartX = (w - totalLogoW) / 2;
    const logoY = 84;

    // Ombre noire encrée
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

    // Cartouche TCG jaune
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

    // Sous-titre série
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(vis.seriesLabel, w / 2, logoY + brickH + 26);

    // Badge garantie comics jaune (bas gauche)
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

    // Titre principal du booster (bas gauche)
    ctx.textAlign = 'left';
    ctx.font = 'italic 900 54px Impact, sans-serif';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#000000';
    ctx.strokeText(vis.shortTitle, 36, h - 118, w - 190);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(vis.shortTitle, 36, h - 118, w - 190);

    // Macaron rond "5 CARTES" (bas droite)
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

    ctx.fillStyle = packType === 'elite' || packType === 'free' ? '#09090b' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '900 44px Impact, sans-serif';
    ctx.fillText(String(def.cardCount), cx, cy - 8);
    ctx.font = 'bold 16px monospace';
    ctx.fillText('CARTES', cx, cy + 26);

    // Pied de sachet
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

        // Languette centrale de soudure arrière
        const finGrad = ctx.createLinearGradient(w / 2 - 14, 0, w / 2 + 14, 0);
        finGrad.addColorStop(0, 'rgba(0,0,0,0.65)');
        finGrad.addColorStop(0.5, 'rgba(255,255,255,0.14)');
        finGrad.addColorStop(1, 'rgba(0,0,0,0.72)');
        ctx.fillStyle = finGrad;
        ctx.fillRect(w / 2 - 14, 0, 28, h);

        // En-tête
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

        // Encadré taux de tirage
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

            // Barre de fond
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(62, y + 18, w - 124, 16);

            // Barre remplie
            const fillW = Math.max(
                pct > 0 ? 12 : 0,
                Math.min(w - 124, ((w - 124) * pct) / 100)
            );
            ctx.fillStyle = barColors[rar];
            ctx.fillRect(62, y + 18, fillW, 16);
        });

        // Mentions & Code-barres UPC
        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 18px monospace';
        ctx.textAlign = 'left';
        ctx.fillText('S.H.I.E.L.D. VERIFIED', 36, h - 120);
        ctx.fillText(`LOT: ${vis.lotCode}`, 36, h - 90);
        ctx.fillText(`${def.cardCount} CARTES / PACK`, 36, h - 60);

        // Code-barres blanc
        const bcX = w - 256;
        const bcY = h - 146;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(bcX, bcY, 220, 92);
        ctx.fillStyle = '#09090b';
        for (let bx = bcX + 14; bx < bcX + 206; bx += 7) {
            const barW = (bx % 3 === 0 ? 4 : 2);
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

export function ThreeBoosterCanvas({
    packType,
    flipped = false,
    hideTopSeal = false,
    size = 'md',
    onClickPack,
    onFallback,
}: ThreeBoosterCanvasProps) {
    const mountRef = useRef<HTMLDivElement>(null);
    const flippedRef = useRef(flipped);

    useEffect(() => {
        flippedRef.current = flipped;
    }, [flipped]);

    useEffect(() => {
        const container = mountRef.current;
        if (!container) return;

        let renderer: THREE.WebGLRenderer;
        try {
            renderer = new THREE.WebGLRenderer({
                antialias: true,
                alpha: true,
                powerPreference: 'high-performance',
            });
        } catch {
            onFallback?.();
            return;
        }

        const vis = PACK_VISUALS[packType];
        const width = container.clientWidth || (size === 'lg' ? 300 : 272);
        const height = container.clientHeight || (size === 'lg' ? 460 : 430);

        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height, false);
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.15;
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.display = 'block';
        container.innerHTML = '';
        container.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
        camera.position.set(0, 0, 5.8);

        // Éclairage studio foil métallisé
        const ambient = new THREE.AmbientLight(0xffffff, 1.35);
        scene.add(ambient);

        const keyLight = new THREE.DirectionalLight(0xffffff, 1.85);
        keyLight.position.set(2.8, 3.6, 5.2);
        scene.add(keyLight);

        const accentLight = new THREE.PointLight(
            new THREE.Color(vis.accentHex),
            2.4,
            12
        );
        accentLight.position.set(-2.6, 1.5, 3.2);
        scene.add(accentLight);

        const rimLight = new THREE.PointLight(
            new THREE.Color(vis.secondaryHex),
            1.9,
            12
        );
        rimLight.position.set(2.8, -2.0, 2.5);
        scene.add(rimLight);

        // Groupe racine du booster 3D
        const packGroup = new THREE.Group();
        scene.add(packGroup);

        // Textures procédurales avec cache image mémoire pour rendu instantané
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

        // Chargement asynchrone de l'artwork HD uniquement si pas encore en cache
        let disposed = false;
        if (!cachedArt) {
            const artImg = new window.Image();
            artImg.crossOrigin = 'anonymous';
            artImg.onload = () => {
                BOOSTER_ART_CACHE.set(vis.artworkUrl, artImg);
                if (disposed) return;
                drawBoosterFrontCanvas(frontCanvas, packType, artImg);
                frontTex.needsUpdate = true;
            };
            artImg.src = vis.artworkUrl;
        }

        // Matériaux PBR métallisés & irisés (véritable effet Mylar foil)
        const sideMat = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(vis.accentHex).multiplyScalar(0.45),
            metalness: 0.85,
            roughness: 0.24,
            clearcoat: 1.0,
            clearcoatRoughness: 0.16,
            iridescence: 0.65,
            iridescenceIOR: 1.35,
        });

        const frontMat = new THREE.MeshPhysicalMaterial({
            map: frontTex,
            metalness: 0.28,
            roughness: 0.22,
            clearcoat: 0.95,
            clearcoatRoughness: 0.15,
            iridescence:
                packType === 'cosmic' || packType === 'elite'
                    ? 0.85
                    : packType === 'buildings'
                      ? 0.65
                      : 0.45,
            iridescenceIOR: 1.4,
        });

        const backMat = new THREE.MeshPhysicalMaterial({
            map: backTex,
            metalness: 0.42,
            roughness: 0.28,
            clearcoat: 0.75,
            clearcoatRoughness: 0.2,
            iridescence: 0.35,
            iridescenceIOR: 1.3,
        });

        // Corps bombé du booster (6 faces de BoxGeometry : +x, -x, +y, -y, +z front, -z back)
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

        // Soudures thermiques crantées (haut & bas)
        const crimpGeom = new THREE.BoxGeometry(1.9, 0.22, 0.045);
        const crimpMat = new THREE.MeshPhysicalMaterial({
            map: crimpTex,
            metalness: 0.82,
            roughness: 0.22,
            clearcoat: 0.9,
            clearcoatRoughness: 0.15,
        });

        const bottomCrimp = new THREE.Mesh(crimpGeom, crimpMat);
        bottomCrimp.position.y = -1.45;
        packGroup.add(bottomCrimp);

        let topCrimp: THREE.Mesh | null = null;
        if (!hideTopSeal) {
            topCrimp = new THREE.Mesh(crimpGeom, crimpMat);
            topCrimp.position.y = 1.45;
            packGroup.add(topCrimp);
        }

        // Interaction souris / drag 360°
        let isDragging = false;
        let dragMoved = false;
        let lastX = 0;
        let lastY = 0;
        let dragRotY = 0;
        let dragRotX = 0;
        let hoverRotY = 0;
        let hoverRotX = 0;
        let currentRotY = 0;
        let currentRotX = 0;

        const onPointerDown = (e: PointerEvent) => {
            isDragging = true;
            dragMoved = false;
            lastX = e.clientX;
            lastY = e.clientY;
            (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        };

        const onPointerMove = (e: PointerEvent) => {
            const rect = renderer.domElement.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;

            if (isDragging) {
                const dx = e.clientX - lastX;
                const dy = e.clientY - lastY;
                if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
                    dragMoved = true;
                }
                dragRotY += dx * 0.012;
                dragRotX = Math.max(
                    -0.55,
                    Math.min(0.55, dragRotX + dy * 0.009)
                );
                lastX = e.clientX;
                lastY = e.clientY;
            } else if (e.pointerType === 'mouse') {
                const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
                const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
                hoverRotY = nx * 0.34;
                hoverRotX = ny * 0.22;
                keyLight.position.set(2.5 + nx * 3.2, 3.2 - ny * 2.5, 5.2);
            }
        };

        const onPointerUp = () => {
            if (isDragging && !dragMoved && onClickPack) {
                onClickPack();
            }
            isDragging = false;
        };

        const onPointerLeave = () => {
            isDragging = false;
            hoverRotX = 0;
            hoverRotY = 0;
        };

        const domEl = renderer.domElement;
        domEl.addEventListener('pointerdown', onPointerDown);
        domEl.addEventListener('pointermove', onPointerMove);
        domEl.addEventListener('pointerup', onPointerUp);
        domEl.addEventListener('pointerleave', onPointerLeave);

        // Pause hors écran pour économiser GPU/batterie
        let isVisible = true;
        const observer = new IntersectionObserver(
            (entries) => {
                isVisible = entries[0]?.isIntersecting ?? true;
            },
            { threshold: 0.05 }
        );
        observer.observe(container);

        // Resize observer
        const resizeObs = new ResizeObserver(() => {
            if (disposed || !container) return;
            const nw = container.clientWidth;
            const nh = container.clientHeight;
            if (nw > 0 && nh > 0) {
                camera.aspect = nw / nh;
                camera.updateProjectionMatrix();
                renderer.setSize(nw, nh, false);
            }
        });
        resizeObs.observe(container);

        const clock = new THREE.Clock();
        let rafId = 0;

        const animate = () => {
            if (disposed) return;
            rafId = window.requestAnimationFrame(animate);

            if (!isVisible || document.visibilityState === 'hidden') return;

            const t = clock.getElapsedTime();
            const baseFlipY = flippedRef.current ? Math.PI : 0;

            // Retour doux du drag quand on relâche
            if (!isDragging) {
                dragRotY *= 0.92;
                dragRotX *= 0.92;
            }

            const targetY = baseFlipY + hoverRotY + dragRotY + Math.sin(t * 1.1) * 0.07;
            const targetX = hoverRotX + dragRotX + Math.cos(t * 0.9) * 0.035;

            currentRotY += (targetY - currentRotY) * 0.1;
            currentRotX += (targetX - currentRotX) * 0.1;

            packGroup.rotation.y = currentRotY;
            packGroup.rotation.x = currentRotX;
            packGroup.position.y = Math.sin(t * 1.6) * 0.055;

            // Mouvement subtil de la lumière d'accent pour faire danser le foil
            accentLight.position.x = -2.4 + Math.sin(t * 1.3) * 1.4;
            rimLight.position.y = -1.6 + Math.cos(t * 1.1) * 1.1;

            renderer.render(scene, camera);
        };

        animate();

        return () => {
            disposed = true;
            window.cancelAnimationFrame(rafId);
            observer.disconnect();
            resizeObs.disconnect();
            domEl.removeEventListener('pointerdown', onPointerDown);
            domEl.removeEventListener('pointermove', onPointerMove);
            domEl.removeEventListener('pointerup', onPointerUp);
            domEl.removeEventListener('pointerleave', onPointerLeave);

            bodyGeom.dispose();
            crimpGeom.dispose();
            sideMat.dispose();
            frontMat.dispose();
            backMat.dispose();
            crimpMat.dispose();
            frontTex.dispose();
            backTex.dispose();
            crimpTex.dispose();
            renderer.dispose();
            if (container.contains(domEl)) {
                container.removeChild(domEl);
            }
        };
    }, [packType, hideTopSeal, size, onClickPack, onFallback]);

    const dimensions =
        size === 'lg'
            ? 'w-[260px] sm:w-[310px] h-[410px] sm:h-[476px]'
            : 'w-[260px] sm:w-[280px] h-[418px] sm:h-[440px]';

    return (
        <div
            ref={mountRef}
            className={`relative mx-auto select-none touch-pan-y cursor-grab active:cursor-grabbing ${dimensions}`}
        />
    );
}
