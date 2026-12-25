'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { CardRarity, MarvelCard as MarvelCardType } from '@/types/tcg';
import {
    MARVEL_IMAGE_BY_ID,
    normalizeCardAlignment,
    normalizeCardRarity,
    resolveMarvelCardImage,
} from '@/lib/marvel-catalog';
import { computeCardOvr } from '@/components/cards/MarvelCard';
import { RotateCw } from 'lucide-react';

interface ThreeCardCanvasProps {
    card: MarvelCardType;
    quantity?: number;
    onFallback?: () => void;
}

const RARITY_EDGE_COLORS: Record<CardRarity, string> = {
    common: '#64748b',
    rare: '#38bdf8',
    epic: '#a855f7',
    legendary: '#fbbf24',
    mythic: '#ec1d24',
};

const RARITY_LABELS: Record<CardRarity, string> = {
    common: 'COMMUNE',
    rare: 'RARE',
    epic: 'ÉPIQUE',
    legendary: 'LÉGENDAIRE',
    mythic: 'MYTHIQUE',
};

function drawCardFrontCanvas(
    canvas: HTMLCanvasElement,
    card: MarvelCardType,
    artImg: HTMLImageElement | null,
    quantity?: number
) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const rarity = normalizeCardRarity(card.rarity, card);
    const alignment = normalizeCardAlignment(card.alignment);
    const edgeColor = RARITY_EDGE_COLORS[rarity];
    const ovr = computeCardOvr(card);
    const serial = `#${String(card.id).padStart(3, '0')}`;

    // Cadre extérieur métallique selon rareté
    const frameGrad = ctx.createLinearGradient(0, 0, w, h);
    if (rarity === 'mythic') {
        frameGrad.addColorStop(0, '#ec1d24');
        frameGrad.addColorStop(0.5, '#fde047');
        frameGrad.addColorStop(1, '#ec1d24');
    } else if (rarity === 'legendary') {
        frameGrad.addColorStop(0, '#fef08a');
        frameGrad.addColorStop(0.5, '#f59e0b');
        frameGrad.addColorStop(1, '#92400e');
    } else if (rarity === 'epic') {
        frameGrad.addColorStop(0, '#e879f9');
        frameGrad.addColorStop(0.5, '#7e22ce');
        frameGrad.addColorStop(1, '#312e81');
    } else if (rarity === 'rare') {
        frameGrad.addColorStop(0, '#38bdf8');
        frameGrad.addColorStop(0.5, '#0284c7');
        frameGrad.addColorStop(1, '#0f172a');
    } else {
        frameGrad.addColorStop(0, '#94a3b8');
        frameGrad.addColorStop(0.5, '#475569');
        frameGrad.addColorStop(1, '#1e293b');
    }

    ctx.fillStyle = frameGrad;
    ctx.fillRect(0, 0, w, h);

    // Marge papier comics crème pour Mythique, sinon obsidienne
    const pad = 16;
    ctx.fillStyle = rarity === 'mythic' ? '#f7f1df' : '#090b12';
    ctx.fillRect(pad, pad, w - pad * 2, h - pad * 2);

    const innerPad = rarity === 'mythic' ? 28 : 22;
    const ix = innerPad;
    const iy = innerPad;
    const iw = w - innerPad * 2;
    const ih = h - innerPad * 2;

    ctx.save();
    ctx.beginPath();
    ctx.rect(ix, iy, iw, ih);
    ctx.clip();

    // Fond intérieur
    ctx.fillStyle = '#0e131f';
    ctx.fillRect(ix, iy, iw, ih);

    // Illustration personnage
    if (artImg && artImg.naturalWidth > 0) {
        const imgRatio = artImg.naturalWidth / artImg.naturalHeight;
        const boxRatio = iw / ih;
        let sx = 0;
        let sy = 0;
        let sw = artImg.naturalWidth;
        let sh = artImg.naturalHeight;

        if (imgRatio > boxRatio) {
            sw = artImg.naturalHeight * boxRatio;
            sx = (artImg.naturalWidth - sw) / 2;
        } else {
            sh = artImg.naturalWidth / boxRatio;
            sy = 0; // Aligner sur le haut du portrait
        }
        ctx.drawImage(artImg, sx, sy, sw, sh, ix, iy, iw, ih);
    }

    // Dégradé sombre bas pour lisibilité du nom et des stats
    const botGrad = ctx.createLinearGradient(0, iy + ih * 0.48, 0, iy + ih);
    botGrad.addColorStop(0, 'rgba(7, 9, 15, 0)');
    botGrad.addColorStop(0.45, 'rgba(7, 9, 15, 0.72)');
    botGrad.addColorStop(1, 'rgba(7, 9, 15, 0.97)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(ix, iy + ih * 0.48, iw, ih * 0.52);

    // En-tête : Badge Rareté + Numéro
    ctx.fillStyle = '#000000';
    ctx.fillRect(ix + 18, iy + 18, 176, 40);
    ctx.fillStyle = edgeColor;
    ctx.fillRect(ix + 14, iy + 14, 176, 40);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 3;
    ctx.strokeRect(ix + 14, iy + 14, 176, 40);

    ctx.fillStyle =
        rarity === 'legendary' || rarity === 'rare' ? '#09090b' : '#ffffff';
    ctx.font = '900 22px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(RARITY_LABELS[rarity], ix + 102, iy + 35);

    ctx.fillStyle = 'rgba(0,0,0,0.82)';
    ctx.fillRect(ix + 14, iy + 62, 86, 28);
    ctx.fillStyle = '#e4e4e7';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(serial, ix + 57, iy + 76);

    // Médaillon OVR en haut à droite
    const ovrX = ix + iw - 92;
    const ovrY = iy + 14;
    ctx.fillStyle = '#000000';
    ctx.fillRect(ovrX + 4, ovrY + 4, 78, 76);
    ctx.fillStyle = rarity === 'mythic' ? '#facc15' : edgeColor;
    ctx.fillRect(ovrX, ovrY, 78, 76);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 3;
    ctx.strokeRect(ovrX, ovrY, 78, 76);

    ctx.fillStyle =
        rarity === 'mythic' || rarity === 'legendary' || rarity === 'rare'
            ? '#09090b'
            : '#ffffff';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('OVR', ovrX + 39, ovrY + 20);
    ctx.font = '900 36px Impact, sans-serif';
    ctx.fillText(String(ovr), ovrX + 39, ovrY + 52);

    if (quantity && quantity > 0) {
        ctx.fillStyle = '#000000';
        ctx.fillRect(ovrX + 16, ovrY + 84, 62, 28);
        ctx.strokeStyle = 'rgba(255,255,255,0.4)';
        ctx.lineWidth = 2;
        ctx.strokeRect(ovrX + 16, ovrY + 84, 62, 28);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 16px monospace';
        ctx.fillText(`×${quantity}`, ovrX + 47, ovrY + 98);
    }

    // Bas de carte : Brick MARVEL + Alignement + Nom + Stats
    const alignLabel =
        alignment === 'good'
            ? 'HÉROS'
            : alignment === 'bad'
              ? 'VILAIN'
              : 'ANTI-HÉROS';

    ctx.fillStyle = '#ec1d24';
    ctx.fillRect(ix + 18, iy + ih - 246, 94, 28);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 18px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MARVEL', ix + 65, iy + ih - 231);

    ctx.fillStyle = '#facc15';
    ctx.fillRect(ix + 120, iy + ih - 246, 126, 28);
    ctx.fillStyle = '#09090b';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(alignLabel, ix + 183, iy + ih - 231);

    // Nom du personnage
    ctx.textAlign = 'left';
    ctx.font = 'italic 900 46px Impact, sans-serif';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#000000';
    ctx.strokeText(card.name.toUpperCase(), ix + 18, iy + ih - 178, iw - 36);
    ctx.fillStyle = rarity === 'mythic' || rarity === 'legendary' ? '#fef08a' : '#ffffff';
    ctx.fillText(card.name.toUpperCase(), ix + 18, iy + ih - 178, iw - 36);

    ctx.fillStyle = '#d4d4d8';
    ctx.font = '600 18px sans-serif';
    const sub =
        card.full_name && card.full_name !== '-'
            ? card.full_name
            : 'Archive Officielle Marvel Comics';
    ctx.fillText(sub, ix + 18, iy + ih - 140, iw - 36);

    // Grille des 6 stats
    const stats = [
        { k: 'INT', v: card.intelligence },
        { k: 'FOR', v: card.strength },
        { k: 'VIT', v: card.speed },
        { k: 'END', v: card.durability },
        { k: 'PUI', v: card.power },
        { k: 'CMB', v: card.combat },
    ];

    const boxW = (iw - 36 - 5 * 8) / 6;
    const boxY = iy + ih - 110;
    stats.forEach((st, idx) => {
        const bx = ix + 18 + idx * (boxW + 8);
        ctx.fillStyle = rarity === 'mythic' ? '#f7f1df' : 'rgba(15, 23, 42, 0.92)';
        ctx.fillRect(bx, boxY, boxW, 84);
        ctx.strokeStyle = rarity === 'mythic' ? '#000000' : 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, boxY, boxW, 84);

        ctx.textAlign = 'center';
        ctx.fillStyle = rarity === 'mythic' ? '#52525b' : '#94a3b8';
        ctx.font = 'bold 15px monospace';
        ctx.fillText(st.k, bx + boxW / 2, boxY + 24);

        ctx.fillStyle = rarity === 'mythic' ? '#b91c1c' : '#ffffff';
        ctx.font = '900 28px Impact, sans-serif';
        ctx.fillText(String(st.v), bx + boxW / 2, boxY + 58);
    });

    ctx.restore();

    // Contour encré noir net
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 5;
    ctx.strokeRect(ix, iy, iw, ih);
}

function createCardBackTexture(rarity: CardRarity): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 920;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const w = canvas.width;
        const h = canvas.height;
        const accent = RARITY_EDGE_COLORS[rarity];

        // Fond obsidienne & rouge profond
        const bg = ctx.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, h * 0.65);
        bg.addColorStop(0, '#2a0b12');
        bg.addColorStop(0.55, '#100c18');
        bg.addColorStop(1, '#07090f');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // Trame Ben-Day subtile
        ctx.fillStyle = 'rgba(236, 29, 36, 0.16)';
        for (let y = 24; y < h - 24; y += 18) {
            for (let x = 24; x < w - 24; x += 18) {
                ctx.beginPath();
                ctx.arc(x, y, 2.2, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Double cadre collector
        ctx.strokeStyle = accent;
        ctx.lineWidth = 10;
        ctx.strokeRect(22, 22, w - 44, h - 44);
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 3;
        ctx.strokeRect(42, 42, w - 84, h - 84);

        // Emblème circulaire central
        const cx = w / 2;
        const cy = h / 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 175, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(7, 9, 15, 0.9)';
        ctx.fill();
        ctx.lineWidth = 6;
        ctx.strokeStyle = accent;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, cy, 154, 0, Math.PI * 2);
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
        ctx.stroke();

        // Brique MARVEL
        ctx.fillStyle = '#000000';
        ctx.fillRect(cx - 118 + 5, cy - 52 + 5, 236, 82);
        ctx.fillStyle = '#ec1d24';
        ctx.fillRect(cx - 118, cy - 52, 236, 82);
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 4;
        ctx.strokeRect(cx - 118, cy - 52, 236, 82);

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 58px Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('MARVEL', cx, cy - 9);

        // Cartouche COMICS
        ctx.fillStyle = '#facc15';
        ctx.fillRect(cx - 88, cy + 44, 176, 36);
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 3;
        ctx.strokeRect(cx - 88, cy + 44, 176, 36);
        ctx.fillStyle = '#09090b';
        ctx.font = '900 22px monospace';
        ctx.fillText('COMICS TCG', cx, cy + 63);

        // Mentions haut & bas
        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 20px monospace';
        ctx.fillText('SÉRIE OFFICIELLE • EDITION 01', cx, 92);
        ctx.fillStyle = 'rgba(228,228,231,0.65)';
        ctx.font = 'bold 17px monospace';
        ctx.fillText('OFFICIAL COLLECTOR CARD', cx, h - 84);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

export function ThreeCardCanvas({
    card,
    quantity,
    onFallback,
}: ThreeCardCanvasProps) {
    const mountRef = useRef<HTMLDivElement>(null);
    const [flipped, setFlipped] = useState(false);
    const flippedRef = useRef(false);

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

        const rarity = normalizeCardRarity(card.rarity, card);
        const edgeHex = RARITY_EDGE_COLORS[rarity];

        const width = container.clientWidth || 280;
        const height = container.clientHeight || 400;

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
        camera.position.set(0, 0, 5.4);

        const ambient = new THREE.AmbientLight(0xffffff, 1.45);
        scene.add(ambient);

        const keyLight = new THREE.DirectionalLight(0xffffff, 1.75);
        keyLight.position.set(2.5, 3.5, 5);
        scene.add(keyLight);

        const holoLight = new THREE.PointLight(new THREE.Color(edgeHex), 2.5, 12);
        holoLight.position.set(-2.5, 1.5, 3);
        scene.add(holoLight);

        // Textures
        const frontCanvas = document.createElement('canvas');
        frontCanvas.width = 640;
        frontCanvas.height = 920;
        drawCardFrontCanvas(frontCanvas, card, null, quantity);

        const frontTex = new THREE.CanvasTexture(frontCanvas);
        frontTex.colorSpace = THREE.SRGBColorSpace;
        frontTex.anisotropy = 4;

        const backTex = createCardBackTexture(rarity);

        // Chargement CORS-safe de l'image de la carte
        let disposed = false;
        const primaryUrl = resolveMarvelCardImage(card.id, card.image_url);
        const backupUrl = MARVEL_IMAGE_BY_ID.get(card.id) || '';

        const loadCardArt = (url: string, triedBackup = false) => {
            if (!url || disposed) return;
            const img = new window.Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                if (disposed) return;
                drawCardFrontCanvas(frontCanvas, card, img, quantity);
                frontTex.needsUpdate = true;
            };
            img.onerror = () => {
                if (!triedBackup && backupUrl && backupUrl !== url) {
                    loadCardArt(backupUrl, true);
                }
            };
            img.src = url;
        };
        loadCardArt(primaryUrl);

        const iridescenceByRarity: Record<CardRarity, number> = {
            common: 0.12,
            rare: 0.35,
            epic: 0.6,
            legendary: 0.85,
            mythic: 1.0,
        };

        const edgeMat = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(edgeHex),
            metalness: 0.9,
            roughness: 0.18,
            clearcoat: 1.0,
        });

        const frontMat = new THREE.MeshPhysicalMaterial({
            map: frontTex,
            metalness: rarity === 'common' ? 0.08 : 0.24,
            roughness: rarity === 'common' ? 0.36 : 0.18,
            clearcoat: 1.0,
            clearcoatRoughness: 0.12,
            iridescence: iridescenceByRarity[rarity],
            iridescenceIOR: 1.45,
        });

        const backMat = new THREE.MeshPhysicalMaterial({
            map: backTex,
            metalness: 0.35,
            roughness: 0.24,
            clearcoat: 0.9,
            clearcoatRoughness: 0.15,
            iridescence: 0.45,
            iridescenceIOR: 1.35,
        });

        // Géométrie carte 3D épaisse avec tranche métallisée
        const cardGeom = new THREE.BoxGeometry(2.05, 2.95, 0.065);
        const cardMesh = new THREE.Mesh(cardGeom, [
            edgeMat,
            edgeMat,
            edgeMat,
            edgeMat,
            frontMat,
            backMat,
        ]);
        scene.add(cardMesh);

        // Contrôles drag 360° + survol
        let isDragging = false;
        let lastX = 0;
        let lastY = 0;
        let userRotY = 0;
        let userRotX = 0;
        let curRotY = 0;
        let curRotX = 0;

        const onPointerDown = (e: PointerEvent) => {
            isDragging = true;
            lastX = e.clientX;
            lastY = e.clientY;
            (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        };

        const onPointerMove = (e: PointerEvent) => {
            const rect = renderer.domElement.getBoundingClientRect();
            if (isDragging) {
                const dx = e.clientX - lastX;
                const dy = e.clientY - lastY;
                userRotY += dx * 0.014;
                userRotX = Math.max(-0.7, Math.min(0.7, userRotX + dy * 0.011));
                lastX = e.clientX;
                lastY = e.clientY;
            } else if (e.pointerType === 'mouse' && rect.width > 0 && rect.height > 0) {
                const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
                const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
                keyLight.position.set(2.5 + nx * 3.5, 3.2 - ny * 2.5, 5.2);
            }
        };

        const onPointerUp = () => {
            isDragging = false;
        };

        const domEl = renderer.domElement;
        domEl.addEventListener('pointerdown', onPointerDown);
        domEl.addEventListener('pointermove', onPointerMove);
        domEl.addEventListener('pointerup', onPointerUp);
        domEl.addEventListener('pointerleave', onPointerUp);

        const clock = new THREE.Clock();
        let rafId = 0;

        const animate = () => {
            if (disposed) return;
            rafId = window.requestAnimationFrame(animate);
            if (document.visibilityState === 'hidden') return;

            const t = clock.getElapsedTime();
            const flipOffset = flippedRef.current ? Math.PI : 0;

            const targetY = flipOffset + userRotY + Math.sin(t * 1.0) * 0.1;
            const targetX = userRotX + Math.cos(t * 0.85) * 0.04;

            curRotY += (targetY - curRotY) * 0.12;
            curRotX += (targetX - curRotX) * 0.12;

            cardMesh.rotation.y = curRotY;
            cardMesh.rotation.x = curRotX;
            cardMesh.position.y = Math.sin(t * 1.5) * 0.05;

            holoLight.position.x = Math.sin(t * 1.4) * 2.8;
            holoLight.position.y = Math.cos(t * 1.1) * 1.8;

            renderer.render(scene, camera);
        };

        animate();

        return () => {
            disposed = true;
            window.cancelAnimationFrame(rafId);
            domEl.removeEventListener('pointerdown', onPointerDown);
            domEl.removeEventListener('pointermove', onPointerMove);
            domEl.removeEventListener('pointerup', onPointerUp);
            domEl.removeEventListener('pointerleave', onPointerUp);

            cardGeom.dispose();
            edgeMat.dispose();
            frontMat.dispose();
            backMat.dispose();
            frontTex.dispose();
            backTex.dispose();
            renderer.dispose();
            if (container.contains(domEl)) {
                container.removeChild(domEl);
            }
        };
    }, [card, quantity, onFallback]);

    return (
        <div className="flex flex-col items-center gap-2.5">
            <div
                ref={mountRef}
                className="relative h-[360px] w-[250px] sm:h-[410px] sm:w-[285px] cursor-grab active:cursor-grabbing select-none touch-none"
                title="Glisse pour faire pivoter la carte en 3D"
            />
            <div className="flex items-center gap-2">
                <button
                    type="button"
                    onClick={() => setFlipped((f) => !f)}
                    className="inline-flex items-center gap-1.5 rounded-full border-2 border-black bg-[#facc15] hover:bg-amber-300 px-3 py-1 font-comic-display text-xs font-black uppercase tracking-wider text-zinc-950 shadow-[2px_2px_0_#000] transition cursor-pointer"
                >
                    <RotateCw
                        className={`w-3.5 h-3.5 transition-transform duration-300 ${
                            flipped ? 'rotate-180' : ''
                        }`}
                    />
                    {flipped ? 'Voir Face Avant' : 'Retourner (Dos 3D)'}
                </button>
            </div>
        </div>
    );
}
