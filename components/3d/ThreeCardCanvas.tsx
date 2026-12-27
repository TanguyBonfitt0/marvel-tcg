'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { MarvelCard as MarvelCardType } from '@/types/tcg';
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
    RARITY_EDGE_COLORS,
} from '@/components/3d/card3d-textures';
import { RotateCw } from 'lucide-react';

interface ThreeCardCanvasProps {
    card: MarvelCardType;
    quantity?: number;
    onFallback?: () => void;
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
        const isBuilding = normalizeCardType(card.card_type) === 'building';
        const cutoutUrl =
            !isBuilding && rarity === 'mythic'
                ? getMythicHoloCutoutUrl(card.id)
                : null;
        const isMythicHolo = Boolean(cutoutUrl);
        const edgeHex = RARITY_EDGE_COLORS[rarity];

        const width = container.clientWidth || 285;
        const height = container.clientHeight || 410;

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
        camera.position.set(
            0,
            isMythicHolo ? 0.14 : 0,
            isMythicHolo ? 6.35 : 5.4
        );

        const ambient = new THREE.AmbientLight(0xffffff, 1.45);
        scene.add(ambient);

        const keyLight = new THREE.DirectionalLight(0xffffff, 1.75);
        keyLight.position.set(2.5, 3.5, 5);
        scene.add(keyLight);

        const holoLight = new THREE.PointLight(new THREE.Color(edgeHex), 2.5, 12);
        holoLight.position.set(-2.5, 1.5, 3);
        scene.add(holoLight);

        const cardGroup = new THREE.Group();
        scene.add(cardGroup);

        // Textures carte
        const frontCanvas = document.createElement('canvas');
        frontCanvas.width = 640;
        frontCanvas.height = 920;
        drawCardFrontCanvas(frontCanvas, card, null, quantity, false, {
            mythicPortalBackdrop: isMythicHolo,
        });

        const frontTex = new THREE.CanvasTexture(frontCanvas);
        frontTex.colorSpace = THREE.SRGBColorSpace;
        frontTex.anisotropy = 4;

        const backTex = createCardBackTexture(rarity);

        // Calques Hologramme 3D Frame-Break exclusifs aux cartes MYTHIQUES
        let holoGroup: THREE.Group | null = null;
        let holoCharCanvas: HTMLCanvasElement | null = null;
        let holoCharTex: THREE.CanvasTexture | null = null;
        let holoRingTex: THREE.CanvasTexture | null = null;
        let holoShimmerTex: THREE.CanvasTexture | null = null;
        let holoShimmerMat: THREE.MeshBasicMaterial | null = null;
        let holoRingMesh: THREE.Mesh | null = null;
        let holoCharMesh: THREE.Mesh | null = null;
        let holoEchoMesh: THREE.Mesh | null = null;
        let holoParticles: THREE.Points | null = null;
        const disposableGeoms: THREE.BufferGeometry[] = [];
        const disposableMats: THREE.Material[] = [];

        if (isMythicHolo) {
            holoGroup = new THREE.Group();
            cardGroup.add(holoGroup);

            // 0. Reflet holographique prismatique léger sur la surface de la carte
            holoShimmerTex = createMythicHoloShimmerTexture();
            const shimmerGeom = new THREE.PlaneGeometry(1.96, 2.86);
            holoShimmerMat = new THREE.MeshBasicMaterial({
                map: holoShimmerTex,
                transparent: true,
                opacity: 0.24,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            });
            const holoShimmerMesh = new THREE.Mesh(shimmerGeom, holoShimmerMat);
            holoShimmerMesh.position.set(0, 0, 0.042);
            holoGroup.add(holoShimmerMesh);
            disposableGeoms.push(shimmerGeom);
            disposableMats.push(holoShimmerMat);

            // 1. Halo lumineux doux derrière le personnage
            holoRingTex = createMythicHoloRingTexture();
            const ringGeom = new THREE.PlaneGeometry(2.2, 2.2);
            const ringMat = new THREE.MeshBasicMaterial({
                map: holoRingTex,
                transparent: true,
                opacity: 0.72,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            });
            holoRingMesh = new THREE.Mesh(ringGeom, ringMat);
            holoRingMesh.position.set(0, 0.35, 0.1);
            holoGroup.add(holoRingMesh);
            disposableGeoms.push(ringGeom);
            disposableMats.push(ringMat);

            // 2. Canvas texture transparente du personnage détouré
            holoCharCanvas = document.createElement('canvas');
            holoCharCanvas.width = 512;
            holoCharCanvas.height = 680;
            holoCharTex = new THREE.CanvasTexture(holoCharCanvas);
            holoCharTex.colorSpace = THREE.SRGBColorSpace;
            holoCharTex.anisotropy = 4;

            // 3. Écho holographique cyan subtil légèrement derrière le personnage
            const echoGeom = new THREE.PlaneGeometry(2.12, 2.66);
            const echoMat = new THREE.MeshBasicMaterial({
                map: holoCharTex,
                color: new THREE.Color('#38bdf8'),
                transparent: true,
                opacity: 0.28,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            });
            holoEchoMesh = new THREE.Mesh(echoGeom, echoMat);
            holoEchoMesh.position.set(0.04, 0.44, 0.23);
            holoGroup.add(holoEchoMesh);
            disposableGeoms.push(echoGeom);
            disposableMats.push(echoMat);

            // 4. Personnage principal en hologramme jaillissant AU-DESSUS du bord de la carte (Frame-Break!)
            const charGeom = new THREE.PlaneGeometry(2.15, 2.7);
            const charMat = new THREE.MeshBasicMaterial({
                map: holoCharTex,
                transparent: true,
                opacity: 0.98,
                depthWrite: false,
            });
            holoCharMesh = new THREE.Mesh(charGeom, charMat);
            holoCharMesh.position.set(0, 0.46, 0.35);
            holoGroup.add(holoCharMesh);
            disposableGeoms.push(charGeom);
            disposableMats.push(charMat);

            // 5. Particules d'énergie 3D en orbite autour du personnage
            const particleCount = 26;
            const positions = new Float32Array(particleCount * 3);
            for (let i = 0; i < particleCount; i++) {
                const angle = (i / particleCount) * Math.PI * 2;
                const radius = 0.72 + (i % 5) * 0.14;
                positions[i * 3] = Math.cos(angle) * radius;
                positions[i * 3 + 1] = ((i % 7) - 3) * 0.42 + 0.32;
                positions[i * 3 + 2] = 0.16 + (i % 4) * 0.09;
            }
            const partGeom = new THREE.BufferGeometry();
            partGeom.setAttribute(
                'position',
                new THREE.BufferAttribute(positions, 3)
            );
            const partMat = new THREE.PointsMaterial({
                color: 0xfacc15,
                size: 0.055,
                transparent: true,
                opacity: 0.85,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            });
            holoParticles = new THREE.Points(partGeom, partMat);
            holoGroup.add(holoParticles);
            disposableGeoms.push(partGeom);
            disposableMats.push(partMat);
        }

        // Chargement de l'illustration d'origine pour la carte (y compris fond Mythique)
        let disposed = false;
        const primaryUrl = resolveMarvelCardImage(
            card.id,
            card.image_url,
            isBuilding ? 'building' : 'character'
        );
        const backupUrl = isBuilding
            ? ''
            : MARVEL_IMAGE_BY_ID.get(card.id) || '';

        const loadCardArt = (url: string, triedBackup = false) => {
            if (!url || disposed) return;
            const img = new window.Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                if (disposed) return;
                drawCardFrontCanvas(frontCanvas, card, img, quantity, false, {
                    mythicPortalBackdrop: isMythicHolo,
                });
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

        // Chargement du détourage transparent 3D pour les cartes Mythiques
        if (isMythicHolo && cutoutUrl && holoCharCanvas && holoCharTex) {
            const cImg = new window.Image();
            cImg.crossOrigin = 'anonymous';
            cImg.onload = () => {
                if (disposed || !holoCharCanvas || !holoCharTex) return;
                drawMythicHoloCharacterCanvas(holoCharCanvas, cImg);
                holoCharTex.needsUpdate = true;
            };
            cImg.src = cutoutUrl;
        }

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
            iridescence: IRIDESCENCE_BY_RARITY[rarity],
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

        const cardGeom = new THREE.BoxGeometry(2.05, 2.95, 0.065);
        const cardMesh = new THREE.Mesh(cardGeom, [
            edgeMat,
            edgeMat,
            edgeMat,
            edgeMat,
            frontMat,
            backMat,
        ]);
        cardGroup.add(cardMesh);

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
            } else if (
                e.pointerType === 'mouse' &&
                rect.width > 0 &&
                rect.height > 0
            ) {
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

            const targetY =
                flipOffset +
                userRotY +
                Math.sin(t * 1.0) * (isMythicHolo ? 0.18 : 0.1);
            const targetX = userRotX + Math.cos(t * 0.85) * 0.045;

            curRotY += (targetY - curRotY) * 0.12;
            curRotX += (targetX - curRotX) * 0.12;

            cardGroup.rotation.y = curRotY;
            cardGroup.rotation.x = curRotX;
            cardGroup.position.y = Math.sin(t * 1.5) * 0.05;

            // Animation hologramme Mythique (masqué automatiquement quand on regarde le dos)
            if (holoGroup) {
                const facingFront = Math.cos(curRotY) > 0.08;
                holoGroup.visible = facingFront;

                if (facingFront) {
                    if (holoShimmerTex && holoShimmerMat) {
                        holoShimmerTex.offset.x = (curRotY * 0.45 + t * 0.12) % 1;
                        holoShimmerTex.offset.y = (curRotX * 0.35 + t * 0.07) % 1;
                        holoShimmerMat.opacity =
                            0.2 + Math.abs(Math.sin(curRotY * 2.2 + t * 1.1)) * 0.1;
                    }
                    if (holoRingMesh) {
                        holoRingMesh.rotation.z = t * 0.4;
                        const s = 1 + Math.sin(t * 2.1) * 0.035;
                        holoRingMesh.scale.set(s, s, 1);
                    }
                    if (holoCharMesh) {
                        holoCharMesh.position.z =
                            0.35 + Math.sin(t * 2.2) * 0.03;
                    }
                    if (holoEchoMesh) {
                        holoEchoMesh.position.x = Math.sin(t * 3.1) * 0.045;
                        holoEchoMesh.position.z =
                            0.23 + Math.cos(t * 2.2) * 0.02;
                    }
                    if (holoParticles) {
                        holoParticles.rotation.z = -t * 0.35;
                        holoParticles.position.y = Math.sin(t * 1.8) * 0.06;
                    }
                }
            }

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
            holoCharTex?.dispose();
            holoRingTex?.dispose();
            holoShimmerTex?.dispose();
            disposableGeoms.forEach((g) => g.dispose());
            disposableMats.forEach((m) => m.dispose());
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
            />
            <div className="flex items-center gap-2">
                <button
                    type="button"
                    onClick={() => setFlipped((f) => !f)}
                    className="inline-flex items-center gap-1.5 rounded-full border-2 border-black bg-[#facc15] hover:bg-amber-300 px-3.5 py-1 font-comic-display text-xs font-black uppercase tracking-wider text-zinc-950 shadow-[2px_2px_0_#000] transition cursor-pointer"
                >
                    <RotateCw
                        className={`w-3.5 h-3.5 transition-transform duration-300 ${
                            flipped ? 'rotate-180' : ''
                        }`}
                    />
                    {flipped ? 'Face avant' : 'Retourner'}
                </button>
            </div>
        </div>
    );
}
