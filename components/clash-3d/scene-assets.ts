import * as THREE from 'three';
import {
    ALIGNMENT_PEDESTAL_HEX,
    ClashUnitStats,
    RARITY_FRAME_HEX,
} from '@/services/clash-stats';

export interface AssetTracker {
    trackGeom: <T extends THREE.BufferGeometry>(g: T) => T;
    trackMat: <T extends THREE.Material>(m: T) => T;
    trackTex: <T extends THREE.Texture>(t: T) => T;
}

// Chemins des assets 2K peints studio générés dans public/clash/
export const CLASH_STUDIO_ASSETS = {
    arenaGround: '/clash/arena-ground.webp',
    manhattanBackdrop: '/clash/manhattan-backdrop.webp',
    towers: {
        avengers: '/clash/towers/avengers-tower.webp',
        doom: '/clash/towers/castle-doom.webp',
        shield: '/clash/towers/shield-bastion.webp',
        hydra: '/clash/towers/hydra-outpost.webp',
    },
    props: {
        bridge: '/clash/props/bridge.webp',
        rubble: '/clash/props/rubble.webp',
        tree: '/clash/props/tree.webp',
    },
} as const;

// IDs disposant déjà d'un détourage transparent haute qualité dans public/mythic-holo/<id>.webp
export const MYTHIC_CUTOUT_CARD_IDS = new Set<number>([
    36, 120, 180, 256, 260, 265, 326, 335, 388, 389, 397, 398, 405, 414, 415,
    416, 419, 420, 438, 439,
]);

export function loadStudioTexture(
    loader: THREE.TextureLoader,
    tracker: AssetTracker,
    url: string,
    anisotropy = 4
): THREE.Texture {
    const tex = tracker.trackTex(loader.load(url));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = anisotropy;
    return tex;
}

/**
 * Voile d'eau GLSL translucide posé par-dessus la rivière peinte de l'arène
 * pour animer les caustiques, le courant et les reflets en temps réel.
 */
export function createWaterShimmerOverlayMaterial(
    tracker: AssetTracker
): THREE.ShaderMaterial {
    return tracker.trackMat(
        new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            uniforms: {
                uTime: { value: 0 },
            },
            vertexShader: `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                uniform float uTime;
                varying vec2 vUv;

                float wave(vec2 p, float t) {
                    return sin(p.x * 11.0 + t * 2.1) * cos(p.y * 5.0 - t * 1.4) * 0.5 + 0.5;
                }

                void main() {
                    vec2 f1 = vec2(vUv.x * 6.5 - uTime * 0.16, vUv.y * 3.0);
                    vec2 f2 = vec2(vUv.x * 10.5 - uTime * 0.25, vUv.y * 4.8);
                    float w = wave(f1, uTime) * wave(f2, -uTime * 0.85);

                    float edgeFade = smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.8, vUv.y);
                    float caustic = smoothstep(0.55, 0.92, w) * edgeFade;
                    vec3 col = mix(vec3(0.22, 0.74, 0.97), vec3(0.95, 0.99, 1.0), smoothstep(0.75, 0.96, w));
                    gl_FragColor = vec4(col * 0.65, caustic * 0.55);
                }
            `,
        })
    );
}

/** Texture Mandala mystique doré (Doctor Strange / Scarlet Witch / Thor / Phoenix) */
export function createEldritchMandalaTexture(
    tracker: AssetTracker
): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    const cx = 256;
    const cy = 256;

    ctx.clearRect(0, 0, 512, 512);
    ctx.strokeStyle = '#ffffff';
    ctx.lineCap = 'round';

    for (const [r, lw] of [
        [232, 8],
        [206, 4],
        [164, 6],
        [102, 4],
    ] as const) {
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
    }

    for (const rot of [0, Math.PI / 4]) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.lineWidth = 5;
        ctx.strokeRect(-144, -144, 288, 288);
        ctx.restore();
    }

    ctx.lineWidth = 4;
    for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 170, cy + Math.sin(a) * 170);
        ctx.lineTo(cx + Math.cos(a) * 200, cy + Math.sin(a) * 200);
        ctx.stroke();
    }

    const tex = tracker.trackTex(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/** Texture de cratère / fractures lumineuses au sol (Bond de Hulk, Thanos, Nova) */
export function createGroundCraterTexture(
    tracker: AssetTracker
): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    const cx = 256;
    const cy = 256;

    const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, 235);
    g.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
    g.addColorStop(0.55, 'rgba(15, 23, 42, 0.55)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 14; i++) {
        const angle = (i / 14) * Math.PI * 2 + (i % 3) * 0.12;
        const len = 155 + (i % 4) * 24;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 5 - (i % 3);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        let r = 0;
        let a = angle;
        while (r < len) {
            r += 28;
            a += ((i * 19 + r) % 2 === 0 ? 1 : -1) * 0.14;
            ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        ctx.stroke();
    }

    const tex = tracker.trackTex(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/** Texture Bouclier Captain America HD métallique */
export function createCapShieldTexture(
    tracker: AssetTracker
): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    const cx = 256;
    const cy = 256;
    const rings: Array<[number, string]> = [
        [250, '#991b1b'],
        [240, '#dc2626'],
        [192, '#e2e8f0'],
        [142, '#dc2626'],
        [92, '#1d4ed8'],
    ];
    for (const [r, col] of rings) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
    }
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
        const a1 = (i * 72 - 90) * (Math.PI / 180);
        const a2 = (i * 72 + 36 - 90) * (Math.PI / 180);
        const x1 = cx + Math.cos(a1) * 76;
        const y1 = cy + Math.sin(a1) * 76;
        const x2 = cx + Math.cos(a2) * 30;
        const y2 = cy + Math.sin(a2) * 30;
        if (i === 0) ctx.moveTo(x1, y1);
        else ctx.lineTo(x1, y1);
        ctx.lineTo(x2, y2);
    }
    ctx.closePath();
    ctx.fill();

    const tex = tracker.trackTex(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/**
 * Dessine une figurine Blason Héroïque Marvel (3:4) haute définition :
 * - Silhouette écusson blindé (pointe inférieure qui s'ancre dans le socle)
 * - Portrait saturé net + liseré métallique rareté + pastille pouvoir
 * - Si un détourage transparent (cutoutImg) est disponible (ex: Thor, Phoenix),
 *   le personnage JAIILLIT hors du blason en relief !
 */
export function drawHeroCrestStandeeCanvas(
    canvas: HTMLCanvasElement,
    stats: ClashUnitStats,
    portraitImg: HTMLImageElement | null,
    cutoutImg: HTMLImageElement | null
) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const frameHex = RARITY_FRAME_HEX[stats.rarity];
    const alignHex = ALIGNMENT_PEDESTAL_HEX[stats.alignment];

    ctx.clearRect(0, 0, w, h);

    // Tracer la silhouette d'écusson héroïque (laisse un espace haut de 68px pour le dépassement des détourages !)
    const topY = 66;
    const botY = h - 18;
    const leftX = 48;
    const rightX = w - 48;
    const midX = w / 2;

    const traceShieldPath = (inset = 0) => {
        const l = leftX + inset;
        const r = rightX - inset;
        const t = topY + inset;
        const b = botY - inset;
        const shoulderY = t + 48;
        const taperY = b - 110;

        ctx.beginPath();
        ctx.moveTo(midX, t - 12);
        ctx.lineTo(r - 24, t + 14);
        ctx.quadraticCurveTo(r, t + 24, r, shoulderY);
        ctx.lineTo(r, taperY);
        ctx.quadraticCurveTo(r, b - 42, midX, b);
        ctx.quadraticCurveTo(l, b - 42, l, taperY);
        ctx.lineTo(l, shoulderY);
        ctx.quadraticCurveTo(l, t + 24, l + 24, t + 14);
        ctx.closePath();
    };

    // Ombre de contour extérieur noire comics
    ctx.save();
    traceShieldPath(-6);
    ctx.fillStyle = '#05070e';
    ctx.fill();
    ctx.restore();

    // Corps du blason avec portrait héroïque
    ctx.save();
    traceShieldPath(6);
    ctx.clip();

    const bgGrad = ctx.createLinearGradient(0, topY, 0, botY);
    bgGrad.addColorStop(0, '#1e293b');
    bgGrad.addColorStop(0.55, '#0f172a');
    bgGrad.addColorStop(1, '#050811');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Aura radiale colorée derrière le personnage
    const aura = ctx.createRadialGradient(
        midX,
        topY + 180,
        20,
        midX,
        topY + 180,
        240
    );
    aura.addColorStop(0, stats.power.vfxColor);
    aura.addColorStop(1, 'rgba(7,10,18,0)');
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;

    if (portraitImg && portraitImg.naturalWidth > 0) {
        const boxW = rightX - leftX;
        const boxH = botY - topY;
        const imgRatio = portraitImg.naturalWidth / portraitImg.naturalHeight;
        const boxRatio = boxW / boxH;
        let sx = 0;
        let sy = 0;
        let sw = portraitImg.naturalWidth;
        let sh = portraitImg.naturalHeight;
        if (imgRatio > boxRatio) {
            sw = portraitImg.naturalHeight * boxRatio;
            sx = (portraitImg.naturalWidth - sw) / 2;
        } else {
            sh = portraitImg.naturalWidth / boxRatio;
            sy = Math.max(0, (portraitImg.naturalHeight - sh) * 0.08);
        }
        ctx.drawImage(
            portraitImg,
            sx,
            sy,
            sw,
            sh,
            leftX,
            topY - 12,
            boxW,
            boxH + 14
        );
    } else {
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 130px Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(stats.card.name.slice(0, 2).toUpperCase(), midX, h * 0.48);
    }

    // Ombre basse pour lisibilité du nom
    const botGrad = ctx.createLinearGradient(0, botY - 170, 0, botY);
    botGrad.addColorStop(0, 'rgba(5,8,16,0)');
    botGrad.addColorStop(0.5, 'rgba(5,8,16,0.88)');
    botGrad.addColorStop(1, 'rgba(5,8,16,1)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(leftX, botY - 170, rightX - leftX, 175);
    ctx.restore();

    // Double bordure métallique rareté + alignement
    ctx.save();
    traceShieldPath(2);
    const rimGrad = ctx.createLinearGradient(leftX, topY, rightX, botY);
    rimGrad.addColorStop(0, frameHex);
    rimGrad.addColorStop(0.45, '#fef08a');
    rimGrad.addColorStop(1, frameHex);
    ctx.lineWidth = 14;
    ctx.strokeStyle = rimGrad;
    ctx.stroke();

    traceShieldPath(11);
    ctx.lineWidth = 4;
    ctx.strokeStyle = alignHex;
    ctx.stroke();
    ctx.restore();

    // Si on dispose d'un vrai détourage transparent (Thor, Phoenix...), le héros sort du cadre !
    if (cutoutImg && cutoutImg.naturalWidth > 0) {
        const aspect = cutoutImg.naturalWidth / cutoutImg.naturalHeight;
        const drawH = h - 75;
        const drawW = Math.min(w - 16, drawH * aspect);
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.75)';
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 8;
        ctx.drawImage(
            cutoutImg,
            midX - drawW / 2,
            8,
            drawW,
            drawW / aspect
        );
        ctx.restore();
    }

    // Bandeau nom Comics en relief en bas du blason
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 900 44px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#000000';
    ctx.strokeText(
        stats.card.name.toUpperCase(),
        midX,
        botY - 58,
        rightX - leftX - 44
    );
    ctx.fillText(
        stats.card.name.toUpperCase(),
        midX,
        botY - 58,
        rightX - leftX - 44
    );

    // Gemme de pouvoir en pointe inférieure du blason
    ctx.beginPath();
    ctx.arc(midX, botY - 26, 18, 0, Math.PI * 2);
    ctx.fillStyle = stats.power.vfxColor;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#05070e';
    ctx.stroke();
    ctx.restore();
}

export function createSoftShadowTexture(
    tracker: AssetTracker
): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    g.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    g.addColorStop(0.55, 'rgba(0, 0, 0, 0.32)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return tracker.trackTex(new THREE.CanvasTexture(canvas));
}

export function createSoftGlowTexture(
    tracker: AssetTracker
): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    g.addColorStop(0.45, 'rgba(255, 255, 255, 0.34)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return tracker.trackTex(new THREE.CanvasTexture(canvas));
}

export function createSculptedPedestalGeometry(
    tracker: AssetTracker
): THREE.LatheGeometry {
    const pts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.78, 0.0),
        new THREE.Vector2(0.76, 0.08),
        new THREE.Vector2(0.66, 0.14),
        new THREE.Vector2(0.62, 0.22),
        new THREE.Vector2(0.52, 0.26),
        new THREE.Vector2(0.0, 0.26),
    ];
    return tracker.trackGeom(new THREE.LatheGeometry(pts, 24));
}

export function createDomedCapShieldGeometry(
    tracker: AssetTracker
): THREE.LatheGeometry {
    const pts = [
        new THREE.Vector2(0.0, 0.14),
        new THREE.Vector2(0.18, 0.13),
        new THREE.Vector2(0.35, 0.09),
        new THREE.Vector2(0.48, 0.03),
        new THREE.Vector2(0.49, 0.0),
        new THREE.Vector2(0.44, 0.0),
        new THREE.Vector2(0.0, 0.08),
    ];
    return tracker.trackGeom(new THREE.LatheGeometry(pts, 24));
}
