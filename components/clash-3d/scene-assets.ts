import * as THREE from 'three';
import { CLASH_ARENA } from '@/services/clash-engine';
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

// =============================================================================
// 1. SHADERS HAUTE QUALITÉ : CIEL GOLDEN-HOUR MARVEL & RIVIÈRE HUDSON ANIMÉE
// =============================================================================

export function createMarvelSkyDome(tracker: AssetTracker): THREE.Mesh {
    const skyMat = tracker.trackMat(
        new THREE.ShaderMaterial({
            side: THREE.BackSide,
            depthWrite: false,
            uniforms: {
                uTopColor: { value: new THREE.Color('#070e22') },
                uMidColor: { value: new THREE.Color('#162b54') },
                uHorizonColor: { value: new THREE.Color('#9a4838') },
                uBottomColor: { value: new THREE.Color('#0d1224') },
                uSunDir: {
                    value: new THREE.Vector3(0.45, 0.22, -0.86).normalize(),
                },
            },
            vertexShader: `
                varying vec3 vWorldPos;
                void main() {
                    vec4 wp = modelMatrix * vec4(position, 1.0);
                    vWorldPos = wp.xyz;
                    gl_Position = projectionMatrix * viewMatrix * wp;
                }
            `,
            fragmentShader: `
                uniform vec3 uTopColor;
                uniform vec3 uMidColor;
                uniform vec3 uHorizonColor;
                uniform vec3 uBottomColor;
                uniform vec3 uSunDir;
                varying vec3 vWorldPos;

                float hash(vec2 p) {
                    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
                }
                float noise(vec2 p) {
                    vec2 i = floor(p);
                    vec2 f = fract(p);
                    f = f * f * (3.0 - 2.0 * f);
                    float a = hash(i);
                    float b = hash(i + vec2(1.0, 0.0));
                    float c = hash(i + vec2(0.0, 1.0));
                    float d = hash(i + vec2(1.0, 1.0));
                    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
                }

                void main() {
                    vec3 dir = normalize(vWorldPos);
                    float h = dir.y;
                    vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.3, h));
                    col = mix(col, uTopColor, smoothstep(0.24, 0.85, h));
                    col = mix(uBottomColor, col, smoothstep(-0.18, 0.04, h));

                    float sunAmt = max(dot(dir, uSunDir), 0.0);
                    col += vec3(0.95, 0.58, 0.28) * pow(sunAmt, 10.0) * 0.35;
                    col += vec3(1.0, 0.9, 0.72) * pow(sunAmt, 100.0) * 0.7;

                    if (h > 0.02) {
                        vec2 uv = dir.xz / (h + 0.25) * 1.8;
                        float n = noise(uv * 2.2) * 0.6 + noise(uv * 4.8 + 3.1) * 0.4;
                        float cloud = smoothstep(0.58, 0.8, n) * smoothstep(0.02, 0.22, h) * (1.0 - smoothstep(0.5, 0.9, h));
                        vec3 cloudCol = mix(vec3(0.32, 0.38, 0.56), vec3(0.88, 0.58, 0.42), pow(sunAmt, 2.0));
                        col = mix(col, cloudCol, cloud * 0.48);
                    }

                    gl_FragColor = vec4(col, 1.0);
                }
            `,
        })
    );

    return new THREE.Mesh(
        tracker.trackGeom(new THREE.SphereGeometry(130, 28, 18)),
        skyMat
    );
}

export function createAnimatedRiverMaterial(
    tracker: AssetTracker
): THREE.ShaderMaterial {
    return tracker.trackMat(
        new THREE.ShaderMaterial({
            uniforms: {
                uTime: { value: 0 },
                uDeepColor: { value: new THREE.Color('#063656') },
                uShallowColor: { value: new THREE.Color('#0c6999') },
                uCausticColor: { value: new THREE.Color('#7dd3fc') },
                uFoamColor: { value: new THREE.Color('#cbd5e1') },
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
                uniform vec3 uDeepColor;
                uniform vec3 uShallowColor;
                uniform vec3 uCausticColor;
                uniform vec3 uFoamColor;
                varying vec2 vUv;

                float wave(vec2 p, float t) {
                    return sin(p.x * 10.0 + t * 2.0) * cos(p.y * 5.5 - t * 1.3) * 0.5 + 0.5;
                }

                void main() {
                    vec2 uv = vUv;
                    vec2 flow1 = vec2(uv.x * 6.0 - uTime * 0.16, uv.y * 2.8 + sin(uv.x * 12.0 + uTime) * 0.04);
                    vec2 flow2 = vec2(uv.x * 9.0 - uTime * 0.24, uv.y * 4.5 - cos(uv.x * 16.0 - uTime * 1.2) * 0.04);

                    float w1 = wave(flow1, uTime);
                    float w2 = wave(flow2, -uTime * 0.8);
                    float pattern = (w1 + w2) * 0.5;

                    float edgeDist = min(uv.y, 1.0 - uv.y);
                    vec3 col = mix(uShallowColor, uDeepColor, smoothstep(0.0, 0.36, edgeDist));

                    float caustic = smoothstep(0.68, 0.94, pattern);
                    col = mix(col, uCausticColor, caustic * 0.32);

                    float sparkle = pow(smoothstep(0.82, 0.99, w1 * w2), 2.5);
                    col += vec3(0.75, 0.9, 1.0) * sparkle * 0.45;

                    float shoreWave = sin(uv.x * 46.0 + uTime * 2.6) * 0.02 + sin(uv.x * 23.0 - uTime * 1.8) * 0.012;
                    float foam = 1.0 - smoothstep(0.03, 0.11 + shoreWave, edgeDist);
                    col = mix(col, uFoamColor, foam * 0.62);

                    gl_FragColor = vec4(col, 1.0);
                }
            `,
        })
    );
}

// =============================================================================
// 2. TEXTURES PAINTERLY CALIBRÉES PBR (ZÉRO SUR-EXPOSITION, FORT CONTRASTE)
// =============================================================================

export function createArenaSurfaceTextures(tracker: AssetTracker): {
    playerMap: THREE.CanvasTexture;
    playerBump: THREE.CanvasTexture;
    enemyMap: THREE.CanvasTexture;
    enemyBump: THREE.CanvasTexture;
} {
    const buildHalf = (isPlayer: boolean) => {
        const w = 1024;
        const h = 1024;
        const colorCanvas = document.createElement('canvas');
        colorCanvas.width = w;
        colorCanvas.height = h;
        const ctx = colorCanvas.getContext('2d')!;

        const bumpCanvas = document.createElement('canvas');
        bumpCanvas.width = w;
        bumpCanvas.height = h;
        const bctx = bumpCanvas.getContext('2d')!;
        bctx.fillStyle = '#808080';
        bctx.fillRect(0, 0, w, h);

        // Damier riche & profond (vert pelouse Avengers Compound vs basalte sombre Latvérie)
        const cols = 12;
        const rows = 12;
        const cw = w / cols;
        const ch = h / rows;

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const odd = (r + c) % 2 === 0;
                if (isPlayer) {
                    ctx.fillStyle = odd ? '#245e37' : '#2d7042';
                } else {
                    ctx.fillStyle = odd ? '#2c2235' : '#362a42';
                }
                ctx.fillRect(c * cw, r * ch, cw + 1, ch + 1);
            }
        }

        // Grain naturel organique
        for (let i = 0; i < 4800; i++) {
            const x = (((i * 733) % 9973) / 9973) * w;
            const y = (((i * 1993) % 9967) / 9967) * h;
            if (isPlayer) {
                ctx.fillStyle =
                    i % 3 === 0
                        ? 'rgba(74, 222, 128, 0.14)'
                        : i % 3 === 1
                          ? 'rgba(12, 48, 25, 0.28)'
                          : 'rgba(202, 138, 4, 0.08)';
                ctx.fillRect(x, y, 3, 9);
                bctx.fillStyle = i % 2 === 0 ? '#9c9c9c' : '#646464';
                bctx.fillRect(x, y, 3, 7);
            } else {
                ctx.fillStyle =
                    i % 4 === 0
                        ? 'rgba(239, 68, 68, 0.11)'
                        : i % 2 === 0
                          ? 'rgba(15, 10, 20, 0.32)'
                          : 'rgba(148, 163, 184, 0.08)';
                ctx.fillRect(x, y, 6, 4);
                bctx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#525252';
                bctx.fillRect(x, y, 7, 5);
            }
        }

        // Veines de magma subtiles côté Doom / Latvérie
        if (!isPlayer) {
            ctx.strokeStyle = 'rgba(239, 68, 68, 0.3)';
            ctx.lineWidth = 3.5;
            for (let v = 0; v < 7; v++) {
                ctx.beginPath();
                let vx = 80 + v * 140;
                let vy = 90 + (v % 3) * 210;
                ctx.moveTo(vx, vy);
                for (let s = 0; s < 5; s++) {
                    vx += ((v * 31 + s * 17) % 70) - 35;
                    vy += 58;
                    ctx.lineTo(vx, vy);
                }
                ctx.stroke();
            }
        }

        // Emblème Avengers 'A' ou Crête Doom subtilement gravé au sol
        ctx.save();
        ctx.translate(w / 2, isPlayer ? h * 0.44 : h * 0.56);
        if (isPlayer) {
            ctx.strokeStyle = 'rgba(186, 230, 253, 0.22)';
            ctx.lineWidth = 14;
            ctx.beginPath();
            ctx.arc(0, 0, 142, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(0, 0, 124, 0, Math.PI * 2);
            ctx.stroke();
            drawAvengersAVector(ctx, 0, 0, 112, 'rgba(186, 230, 253, 0.2)');
        } else {
            ctx.strokeStyle = 'rgba(239, 68, 68, 0.3)';
            ctx.lineWidth = 14;
            ctx.beginPath();
            ctx.arc(0, 0, 138, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = 'rgba(234, 179, 8, 0.26)';
            ctx.lineWidth = 5;
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
                const a = (i * Math.PI) / 3 - Math.PI / 6;
                const px = Math.cos(a) * 104;
                const py = Math.sin(a) * 104;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.stroke();
        }
        ctx.restore();

        // Voies dallées en pierre ardoise/granit patiné (albedo calibré — zéro éblouissement blanc!)
        const laneLeftX =
            w *
            ((CLASH_ARENA.leftLaneX + CLASH_ARENA.halfWidth) /
                (CLASH_ARENA.halfWidth * 2));
        const laneRightX =
            w *
            ((CLASH_ARENA.rightLaneX + CLASH_ARENA.halfWidth) /
                (CLASH_ARENA.halfWidth * 2));
        const laneW = 122;

        const drawFlagstoneStrip = (
            x0: number,
            y0: number,
            rw: number,
            rh: number,
            vertical: boolean
        ) => {
            // Ombre portée des bordures sur l'herbe
            ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
            ctx.fillRect(x0 - 8, y0 - 4, rw + 16, rh + 8);

            // Mortier sombre entre les dalles
            ctx.fillStyle = isPlayer ? '#35312b' : '#1d1722';
            ctx.fillRect(x0, y0, rw, rh);

            const stepX = vertical ? rw / 2 : 52;
            const stepY = vertical ? 54 : rh / 2;
            let idx = 0;
            for (let y = y0; y < y0 + rh - 2; y += stepY) {
                for (let x = x0; x < x0 + rw - 2; x += stepX) {
                    idx++;
                    const shade = ((idx * 29) % 18) - 9;
                    // Pierre granit chaud moyen (non surexposé !) côté Héros vs ardoise sombre côté Vilains
                    const baseR = (isPlayer ? 124 : 84) + shade;
                    const baseG = (isPlayer ? 118 : 74) + shade;
                    const baseB = (isPlayer ? 106 : 90) + shade;
                    const pad = 4;
                    const dw = Math.min(stepX, x0 + rw - x) - pad * 2;
                    const dh = Math.min(stepY, y0 + rh - y) - pad * 2;
                    if (dw <= 4 || dh <= 4) continue;

                    ctx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
                    ctx.beginPath();
                    ctx.roundRect(x + pad, y + pad, dw, dh, 6);
                    ctx.fill();

                    ctx.fillStyle = 'rgba(255,255,255,0.12)';
                    ctx.fillRect(x + pad + 2, y + pad + 1, dw - 4, 4);
                    ctx.fillStyle = 'rgba(0,0,0,0.28)';
                    ctx.fillRect(x + pad + 2, y + pad + dh - 5, dw - 4, 4);

                    bctx.fillStyle = '#d4d4d4';
                    bctx.fillRect(x + pad, y + pad, dw, dh);
                }
            }

            // Bordure taillée sombre contrastée
            ctx.strokeStyle = isPlayer ? '#4c463c' : '#43384a';
            ctx.lineWidth = 6;
            ctx.strokeRect(x0 + 3, y0 + 3, rw - 6, rh - 6);
        };

        const yStart = isPlayer ? 0 : 195;
        const yLen = h - 195;
        drawFlagstoneStrip(laneLeftX - laneW / 2, yStart, laneW, yLen, true);
        drawFlagstoneStrip(laneRightX - laneW / 2, yStart, laneW, yLen, true);

        const crossY = isPlayer ? h - 275 : 195;
        drawFlagstoneStrip(
            laneLeftX - laneW / 2,
            crossY,
            laneRightX - laneLeftX + laneW,
            88,
            false
        );

        // Vignette douce périphérique
        const vig = ctx.createRadialGradient(
            w / 2,
            h / 2,
            w * 0.28,
            w / 2,
            h / 2,
            w * 0.75
        );
        vig.addColorStop(0, 'rgba(255,248,220,0.04)');
        vig.addColorStop(1, 'rgba(0,0,0,0.28)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, w, h);

        const map = tracker.trackTex(new THREE.CanvasTexture(colorCanvas));
        map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = 8;

        const bump = tracker.trackTex(new THREE.CanvasTexture(bumpCanvas));
        bump.anisotropy = 4;

        return { map, bump };
    };

    const player = buildHalf(true);
    const enemy = buildHalf(false);
    return {
        playerMap: player.map,
        playerBump: player.bump,
        enemyMap: enemy.map,
        enemyBump: enemy.bump,
    };
}

function drawAvengersAVector(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    size: number,
    fillStyle: string
) {
    ctx.save();
    ctx.translate(cx, cy);
    const s = size / 100;
    ctx.scale(s, s);
    ctx.fillStyle = fillStyle;
    ctx.beginPath();
    ctx.moveTo(-62, 72);
    ctx.lineTo(12, -88);
    ctx.lineTo(42, -88);
    ctx.lineTo(42, 72);
    ctx.lineTo(12, 72);
    ctx.lineTo(12, -32);
    ctx.lineTo(-30, 72);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-22, 16);
    ctx.lineTo(24, 16);
    ctx.lineTo(24, 3);
    ctx.lineTo(54, 26);
    ctx.lineTo(24, 49);
    ctx.lineTo(24, 36);
    ctx.lineTo(-32, 36);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

export function createSkyscraperFacadeTextures(
    tracker: AssetTracker
): THREE.CanvasTexture[] {
    const styles = [
        { base: '#141f36', band: '#0c1324', litA: '#fbbf24', litB: '#38bdf8', cols: 8, rows: 20 },
        { base: '#0f233b', band: '#091526', litA: '#7dd3fc', litB: '#38bdf8', cols: 10, rows: 24 },
        { base: '#211c2c', band: '#14111d', litA: '#fb923c', litB: '#f87171', cols: 6, rows: 16 },
        { base: '#172130', band: '#0c121c', litA: '#fde68a', litB: '#93c5fd', cols: 7, rows: 18 },
    ];

    return styles.map((st, idx) => {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 512;
        const ctx = canvas.getContext('2d')!;

        const grad = ctx.createLinearGradient(0, 0, 0, 512);
        grad.addColorStop(0, st.base);
        grad.addColorStop(1, st.band);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 256, 512);

        const padX = 14;
        const cellW = (256 - padX * 2) / st.cols;
        const cellH = (512 - 28) / st.rows;

        for (let r = 0; r < st.rows; r++) {
            ctx.fillStyle = 'rgba(0,0,0,0.4)';
            ctx.fillRect(0, 14 + r * cellH + cellH - 3, 256, 3);

            const floorBandLit = (r * 7 + idx * 3) % 5 === 0;
            for (let c = 0; c < st.cols; c++) {
                const hash = (c * 29 + r * 43 + idx * 19) % 13;
                const isLit = floorBandLit ? hash < 8 : hash < 4;
                const wx = padX + c * cellW + 3;
                const wy = 14 + r * cellH + 3;
                const ww = cellW - 6;
                const wh = cellH - 8;

                if (isLit) {
                    ctx.fillStyle = hash % 3 === 0 ? st.litB : st.litA;
                    ctx.globalAlpha = 0.38 + (hash % 4) * 0.14;
                    ctx.fillRect(wx, wy, ww, wh);
                    ctx.globalAlpha = 1;
                } else {
                    ctx.fillStyle = 'rgba(5, 8, 16, 0.78)';
                    ctx.fillRect(wx, wy, ww, wh);
                }
            }
        }

        const sheen = ctx.createLinearGradient(0, 0, 256, 0);
        sheen.addColorStop(0, 'rgba(255,255,255,0.05)');
        sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
        sheen.addColorStop(1, 'rgba(0,0,0,0.25)');
        ctx.fillStyle = sheen;
        ctx.fillRect(0, 0, 256, 512);

        const tex = tracker.trackTex(new THREE.CanvasTexture(canvas));
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        return tex;
    });
}

/** Façades haute précision sombre & riche pour Avengers Tower (verre saphir profond) & Castle Doom */
export function createHeroTowerFacadeTexture(
    tracker: AssetTracker,
    isAvengers: boolean
): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;

    if (isAvengers) {
        const bg = ctx.createLinearGradient(0, 0, 512, 1024);
        bg.addColorStop(0, '#0c4a6e');
        bg.addColorStop(0.45, '#0f294d');
        bg.addColorStop(1, '#091326');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, 512, 1024);

        for (let y = 0; y < 1024; y += 32) {
            ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
            ctx.fillRect(0, y, 512, 4);
            for (let x = 0; x < 512; x += 48) {
                const lit = (x * 3 + y * 5) % 7 > 3;
                ctx.fillStyle = lit
                    ? 'rgba(56, 189, 248, 0.42)'
                    : 'rgba(9, 15, 30, 0.55)';
                ctx.fillRect(x + 5, y + 6, 38, 20);
            }
        }
        ctx.fillStyle = 'rgba(148, 163, 184, 0.3)';
        for (let x = 0; x < 512; x += 48) {
            ctx.fillRect(x, 0, 4, 1024);
        }
        const glassRefl = ctx.createLinearGradient(0, 0, 512, 600);
        glassRefl.addColorStop(0, 'rgba(125,211,252,0.16)');
        glassRefl.addColorStop(0.5, 'rgba(255,255,255,0)');
        glassRefl.addColorStop(1, 'rgba(0,0,0,0.22)');
        ctx.fillStyle = glassRefl;
        ctx.fillRect(0, 0, 512, 1024);
    } else {
        ctx.fillStyle = '#181520';
        ctx.fillRect(0, 0, 512, 1024);

        for (let row = 0; row < 28; row++) {
            const y = row * 37;
            const offset = (row % 2) * 32;
            for (let col = -1; col < 9; col++) {
                const x = col * 64 + offset;
                const shade = ((row * 13 + col * 7) % 14) - 7;
                ctx.fillStyle = `rgb(${32 + shade},${28 + shade},${42 + shade})`;
                ctx.fillRect(x + 2, y + 2, 60, 33);
            }
        }

        for (let wy = 160; wy < 820; wy += 220) {
            for (const wx of [128, 384]) {
                const glow = ctx.createRadialGradient(wx, wy, 6, wx, wy, 62);
                glow.addColorStop(0, 'rgba(251, 146, 60, 0.85)');
                glow.addColorStop(0.45, 'rgba(220, 38, 38, 0.5)');
                glow.addColorStop(1, 'rgba(220, 38, 38, 0)');
                ctx.fillStyle = glow;
                ctx.fillRect(wx - 70, wy - 70, 140, 140);

                ctx.fillStyle = '#fdba74';
                ctx.beginPath();
                ctx.moveTo(wx - 18, wy + 42);
                ctx.lineTo(wx - 18, wy - 8);
                ctx.quadraticCurveTo(wx, wy - 46, wx + 18, wy - 8);
                ctx.lineTo(wx + 18, wy + 42);
                ctx.closePath();
                ctx.fill();
            }
        }
    }

    const tex = tracker.trackTex(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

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
        [192, '#cbd5e1'],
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

    const sheen = ctx.createLinearGradient(0, 0, 512, 512);
    sheen.addColorStop(0, 'rgba(255,255,255,0.28)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.3)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.arc(cx, cy, 250, 0, Math.PI * 2);
    ctx.fill();

    const tex = tracker.trackTex(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/** Portrait Médaillon 3D ultra-net & saturé (zéro voile blanc !) */
export function drawHeroMedallionCanvas(
    canvas: HTMLCanvasElement,
    stats: ClashUnitStats,
    img: HTMLImageElement | null
) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const radius = w * 0.45;
    const frameHex = RARITY_FRAME_HEX[stats.rarity];
    const alignHex = ALIGNMENT_PEDESTAL_HEX[stats.alignment];

    ctx.clearRect(0, 0, w, h);

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    const bg = ctx.createRadialGradient(cx, cy - 30, 10, cx, cy, radius);
    bg.addColorStop(0, '#1e293b');
    bg.addColorStop(1, '#070a12');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    if (img && img.naturalWidth > 0) {
        const iw = radius * 2;
        const ih = radius * 2;
        const imgRatio = img.naturalWidth / img.naturalHeight;
        let sx = 0;
        let sy = 0;
        let sw = img.naturalWidth;
        let sh = img.naturalHeight;
        if (imgRatio > 1) {
            sw = img.naturalHeight;
            sx = (img.naturalWidth - sw) / 2;
        } else {
            sh = img.naturalWidth;
            sy = Math.max(0, (img.naturalHeight - sh) * 0.1);
        }
        ctx.drawImage(img, sx, sy, sw, sh, cx - radius, cy - radius, iw, ih);
    } else {
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 130px Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(stats.card.name.slice(0, 2).toUpperCase(), cx, cy);
    }

    // Vignette fine pour faire ressortir le visage & le nom sans délaver
    const rimShadow = ctx.createRadialGradient(
        cx,
        cy,
        radius * 0.68,
        cx,
        cy,
        radius
    );
    rimShadow.addColorStop(0, 'rgba(0,0,0,0)');
    rimShadow.addColorStop(1, 'rgba(0,0,0,0.62)');
    ctx.fillStyle = rimShadow;
    ctx.fillRect(0, 0, w, h);

    const botGrad = ctx.createLinearGradient(0, cy + radius * 0.35, 0, cy + radius);
    botGrad.addColorStop(0, 'rgba(5,8,16,0)');
    botGrad.addColorStop(0.55, 'rgba(5,8,16,0.92)');
    botGrad.addColorStop(1, 'rgba(5,8,16,1)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, cy + radius * 0.35, w, radius * 0.68);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 900 46px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#000000';
    ctx.strokeText(
        stats.card.name.toUpperCase(),
        cx,
        cy + radius - 22,
        radius * 1.55
    );
    ctx.fillText(
        stats.card.name.toUpperCase(),
        cx,
        cy + radius - 22,
        radius * 1.55
    );
    ctx.restore();

    // Cerclage net comics + rareté
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#05070c';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, radius - 3, 0, Math.PI * 2);
    ctx.lineWidth = 7;
    ctx.strokeStyle = frameHex;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, radius + 6, 0, Math.PI * 2);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = alignHex;
    ctx.stroke();
}

export function createSoftShadowTexture(
    tracker: AssetTracker
): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    g.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
    g.addColorStop(0.6, 'rgba(0, 0, 0, 0.28)');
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
    g.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
    g.addColorStop(0.45, 'rgba(255, 255, 255, 0.3)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return tracker.trackTex(new THREE.CanvasTexture(canvas));
}

// =============================================================================
// 3. ARCHITECTURES 3D SCULPTÉES : AVENGERS TOWER, CASTLE DOOM, BASTIONS, CENTRAL PARK
// =============================================================================

function buildAvengers3DLogo(tracker: AssetTracker): THREE.Group {
    const g = new THREE.Group();
    const glowMat = tracker.trackMat(
        new THREE.MeshBasicMaterial({
            color: new THREE.Color('#38bdf8').multiplyScalar(1.65),
        })
    );
    const chromeMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({
            color: '#94a3b8',
            metalness: 0.9,
            roughness: 0.2,
            emissive: new THREE.Color('#0ea5e9'),
            emissiveIntensity: 0.65,
        })
    );

    const ring = new THREE.Mesh(
        tracker.trackGeom(new THREE.TorusGeometry(0.68, 0.085, 10, 32)),
        glowMat
    );
    g.add(ring);

    const aShape = new THREE.Shape();
    aShape.moveTo(-0.46, -0.52);
    aShape.lineTo(0.08, 0.68);
    aShape.lineTo(0.32, 0.68);
    aShape.lineTo(0.32, -0.52);
    aShape.lineTo(0.11, -0.52);
    aShape.lineTo(0.11, 0.24);
    aShape.lineTo(-0.22, -0.52);
    aShape.closePath();

    const aMesh = new THREE.Mesh(
        tracker.trackGeom(
            new THREE.ExtrudeGeometry(aShape, {
                depth: 0.12,
                bevelEnabled: true,
                bevelThickness: 0.025,
                bevelSize: 0.02,
                bevelSegments: 2,
            })
        ),
        chromeMat
    );
    aMesh.position.z = -0.06;
    g.add(aMesh);

    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(-0.18, -0.08);
    arrowShape.lineTo(0.18, -0.08);
    arrowShape.lineTo(0.18, 0.02);
    arrowShape.lineTo(0.42, -0.15);
    arrowShape.lineTo(0.18, -0.32);
    arrowShape.lineTo(0.18, -0.22);
    arrowShape.lineTo(-0.24, -0.22);
    arrowShape.closePath();

    const arrowMesh = new THREE.Mesh(
        tracker.trackGeom(
            new THREE.ExtrudeGeometry(arrowShape, {
                depth: 0.14,
                bevelEnabled: true,
                bevelThickness: 0.02,
                bevelSize: 0.015,
                bevelSegments: 2,
            })
        ),
        glowMat
    );
    arrowMesh.position.z = -0.05;
    g.add(arrowMesh);

    return g;
}

export function buildQuinjetMesh(tracker: AssetTracker, scale = 1): THREE.Group {
    const g = new THREE.Group();
    const hullMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({
            color: '#334155',
            metalness: 0.78,
            roughness: 0.3,
        })
    );
    const cockpitMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({
            color: '#0284c7',
            metalness: 0.9,
            roughness: 0.15,
            emissive: new THREE.Color('#38bdf8'),
            emissiveIntensity: 0.75,
        })
    );
    const thrusterMat = tracker.trackMat(
        new THREE.MeshBasicMaterial({
            color: new THREE.Color('#38bdf8').multiplyScalar(1.65),
        })
    );

    const fuselage = new THREE.Mesh(
        tracker.trackGeom(new THREE.ConeGeometry(0.28, 1.35, 6)),
        hullMat
    );
    fuselage.rotation.x = Math.PI / 2;
    g.add(fuselage);

    const cockpit = new THREE.Mesh(
        tracker.trackGeom(new THREE.BoxGeometry(0.26, 0.14, 0.36)),
        cockpitMat
    );
    cockpit.position.set(0, 0.12, 0.18);
    g.add(cockpit);

    const wing = new THREE.Mesh(
        tracker.trackGeom(new THREE.BoxGeometry(1.55, 0.06, 0.45)),
        hullMat
    );
    wing.position.set(0, 0.02, -0.1);
    g.add(wing);

    for (const sx of [-0.55, 0.55]) {
        const engine = new THREE.Mesh(
            tracker.trackGeom(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 12)),
            thrusterMat
        );
        engine.position.set(sx, 0.03, -0.1);
        g.add(engine);
    }

    g.scale.setScalar(scale);
    return g;
}

export function buildShieldHelicarrier(tracker: AssetTracker): {
    group: THREE.Group;
    turbines: THREE.Mesh[];
} {
    const group = new THREE.Group();
    const hullMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({
            color: '#1e293b',
            metalness: 0.74,
            roughness: 0.4,
        })
    );
    const deckMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({
            color: '#0f172a',
            metalness: 0.5,
            roughness: 0.6,
        })
    );
    const stripMat = tracker.trackMat(
        new THREE.MeshBasicMaterial({
            color: new THREE.Color('#38bdf8').multiplyScalar(1.5),
        })
    );
    const turbineGlowMat = tracker.trackMat(
        new THREE.MeshBasicMaterial({
            color: new THREE.Color('#38bdf8').multiplyScalar(1.75),
            transparent: true,
            opacity: 0.85,
            side: THREE.DoubleSide,
        })
    );

    const hull = new THREE.Mesh(
        tracker.trackGeom(new THREE.BoxGeometry(11.5, 1.35, 3.6)),
        hullMat
    );
    group.add(hull);

    const angledDeck = new THREE.Mesh(
        tracker.trackGeom(new THREE.BoxGeometry(8.5, 0.35, 2.2)),
        deckMat
    );
    angledDeck.position.set(0.4, 0.75, 0.35);
    angledDeck.rotation.y = 0.14;
    group.add(angledDeck);

    const bridge = new THREE.Mesh(
        tracker.trackGeom(new THREE.BoxGeometry(1.9, 1.4, 1.1)),
        hullMat
    );
    bridge.position.set(-1.8, 1.35, -1.1);
    group.add(bridge);

    const runway = new THREE.Mesh(
        tracker.trackGeom(new THREE.BoxGeometry(7.8, 0.08, 0.14)),
        stripMat
    );
    runway.position.set(0.4, 0.96, 0.35);
    runway.rotation.y = 0.14;
    group.add(runway);

    const turbines: THREE.Mesh[] = [];
    const podOffsets: Array<[number, number]> = [
        [-3.4, -2.5],
        [-3.4, 2.5],
        [3.4, -2.5],
        [3.4, 2.5],
    ];
    for (const [px, pz] of podOffsets) {
        const ring = new THREE.Mesh(
            tracker.trackGeom(new THREE.TorusGeometry(1.15, 0.22, 8, 20)),
            hullMat
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.set(px, 0, pz);
        group.add(ring);

        const rotor = new THREE.Mesh(
            tracker.trackGeom(new THREE.CircleGeometry(0.98, 6)),
            turbineGlowMat
        );
        rotor.rotation.x = -Math.PI / 2;
        rotor.position.set(px, 0.02, pz);
        group.add(rotor);
        turbines.push(rotor);
    }

    return { group, turbines };
}

export function buildMarvelSuspensionBridge(
    tracker: AssetTracker,
    xPos: number
): THREE.Group {
    const group = new THREE.Group();
    group.position.set(xPos, 0, 0);

    const bw = CLASH_ARENA.bridgeHalfWidth * 2;
    const bridgeLen = 3.55;

    const stoneMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({
            color: '#475569',
            roughness: 0.78,
            metalness: 0.2,
        })
    );
    const roadMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({
            color: '#262f3f',
            roughness: 0.84,
            metalness: 0.18,
        })
    );
    const steelRedMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({
            color: '#991b1b',
            roughness: 0.42,
            metalness: 0.68,
        })
    );
    const cableMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({
            color: '#64748b',
            roughness: 0.36,
            metalness: 0.8,
        })
    );
    const lampGlowMat = tracker.trackMat(
        new THREE.MeshBasicMaterial({
            color: new THREE.Color('#fbbf24').multiplyScalar(1.45),
        })
    );

    for (const pz of [-1.25, 1.25]) {
        const pier = new THREE.Mesh(
            tracker.trackGeom(new THREE.BoxGeometry(bw + 0.3, 0.9, 0.55)),
            stoneMat
        );
        pier.position.set(0, -0.34, pz);
        pier.receiveShadow = true;
        group.add(pier);
    }

    const deck = new THREE.Mesh(
        tracker.trackGeom(new THREE.BoxGeometry(bw, 0.22, bridgeLen)),
        roadMat
    );
    deck.position.y = 0.1;
    deck.receiveShadow = true;
    deck.castShadow = true;
    group.add(deck);

    for (const sx of [-0.09, 0.09]) {
        const stripe = new THREE.Mesh(
            tracker.trackGeom(new THREE.PlaneGeometry(0.06, bridgeLen - 0.16)),
            tracker.trackMat(new THREE.MeshBasicMaterial({ color: '#ca8a04' }))
        );
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(sx, 0.22, 0);
        group.add(stripe);
    }

    const railX = bw / 2 - 0.1;
    for (const side of [-1, 1]) {
        const x = side * railX;

        const rail = new THREE.Mesh(
            tracker.trackGeom(new THREE.BoxGeometry(0.14, 0.28, bridgeLen)),
            steelRedMat
        );
        rail.position.set(x, 0.28, 0);
        rail.castShadow = true;
        group.add(rail);

        for (const pz of [-1.45, 1.45]) {
            const tower = new THREE.Mesh(
                tracker.trackGeom(new THREE.BoxGeometry(0.22, 1.55, 0.24)),
                steelRedMat
            );
            tower.position.set(x, 0.85, pz);
            tower.castShadow = true;
            group.add(tower);

            const cap = new THREE.Mesh(
                tracker.trackGeom(new THREE.BoxGeometry(0.3, 0.12, 0.32)),
                cableMat
            );
            cap.position.set(x, 1.66, pz);
            group.add(cap);

            const bulb = new THREE.Mesh(
                tracker.trackGeom(new THREE.SphereGeometry(0.09, 8, 8)),
                lampGlowMat
            );
            bulb.position.set(x, 1.77, pz);
            group.add(bulb);
        }

        const curve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(x, 1.56, -1.45),
            new THREE.Vector3(x, 0.56, 0),
            new THREE.Vector3(x, 1.56, 1.45)
        );
        const cable = new THREE.Mesh(
            tracker.trackGeom(new THREE.TubeGeometry(curve, 14, 0.045, 6, false)),
            cableMat
        );
        group.add(cable);

        for (const sz of [-0.95, -0.48, 0, 0.48, 0.95]) {
            const t = (sz + 1.45) / 2.9;
            const pt = curve.getPoint(t);
            const h = Math.max(0.2, pt.y - 0.28);
            const rod = new THREE.Mesh(
                tracker.trackGeom(new THREE.CylinderGeometry(0.018, 0.018, h, 4)),
                cableMat
            );
            rod.position.set(x, 0.28 + h / 2, sz);
            group.add(rod);
        }
    }

    for (const pz of [-1.45, 1.45]) {
        const crossbar = new THREE.Mesh(
            tracker.trackGeom(new THREE.BoxGeometry(bw - 0.1, 0.14, 0.14)),
            steelRedMat
        );
        crossbar.position.set(0, 1.45, pz);
        group.add(crossbar);
    }

    return group;
}

/** Arbre Central Park riche multi-feuillages (vert forêt + feuillage automne/émeraude, bac en pierre) */
function buildStylizedTree(
    tracker: AssetTracker,
    scale = 1,
    variant = 0
): THREE.Group {
    const g = new THREE.Group();
    const planterMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.8 })
    );
    const trunkMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({ color: '#452b1f', roughness: 0.92 })
    );
    const foliagePalette =
        variant % 3 === 0
            ? ['#14532d', '#166534', '#228043']
            : variant % 3 === 1
              ? ['#1b4d3e', '#236b4a', '#2f855a']
              : ['#713f12', '#a16207', '#ca8a04']; // Touche automne Central Park !

    const mats = foliagePalette.map((hex) =>
        tracker.trackMat(
            new THREE.MeshStandardMaterial({ color: hex, roughness: 0.88 })
        )
    );

    const planter = new THREE.Mesh(
        tracker.trackGeom(new THREE.CylinderGeometry(0.55, 0.62, 0.42, 8)),
        planterMat
    );
    planter.position.y = 0.21;
    g.add(planter);

    const trunk = new THREE.Mesh(
        tracker.trackGeom(new THREE.CylinderGeometry(0.13, 0.22, 1.25, 7)),
        trunkMat
    );
    trunk.position.y = 0.82;
    trunk.castShadow = true;
    g.add(trunk);

    const clusters: Array<[number, number, number, number, number]> = [
        [0, 1.65, 0, 0.72, 0],
        [-0.36, 1.48, 0.22, 0.52, 1],
        [0.36, 1.54, -0.18, 0.54, 1],
        [0.08, 2.08, 0.08, 0.52, 2],
    ];
    for (const [cx, cy, cz, r, mIdx] of clusters) {
        const puff = new THREE.Mesh(
            tracker.trackGeom(new THREE.IcosahedronGeometry(r, 1)),
            mats[mIdx]
        );
        puff.position.set(cx, cy, cz);
        puff.castShadow = true;
        g.add(puff);
    }

    g.scale.setScalar(scale);
    return g;
}

function buildLatveriaBrazier(tracker: AssetTracker): {
    group: THREE.Group;
    flame: THREE.Mesh;
} {
    const g = new THREE.Group();
    const ironMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({
            color: '#1e1b24',
            metalness: 0.8,
            roughness: 0.38,
        })
    );
    const bowl = new THREE.Mesh(
        tracker.trackGeom(new THREE.CylinderGeometry(0.46, 0.22, 0.78, 6)),
        ironMat
    );
    bowl.position.y = 0.39;
    g.add(bowl);

    const flame = new THREE.Mesh(
        tracker.trackGeom(new THREE.ConeGeometry(0.28, 0.72, 6)),
        tracker.trackMat(
            new THREE.MeshBasicMaterial({
                color: new THREE.Color('#f97316').multiplyScalar(1.65),
            })
        )
    );
    flame.position.y = 0.98;
    g.add(flame);

    return { group: g, flame };
}

export function buildMarvelDioramaEnvironment(
    scene: THREE.Scene,
    tracker: AssetTracker
): {
    riverMat: THREE.ShaderMaterial;
    helicarrier: { group: THREE.Group; turbines: THREE.Mesh[] };
    patrolQuinjet: THREE.Group;
    braziers: THREE.Mesh[];
    beacons: THREE.Mesh[];
} {
    const hw = CLASH_ARENA.halfWidth;
    const hl = CLASH_ARENA.halfLength;
    const rhd = CLASH_ARENA.riverHalfDepth;

    const { playerMap, playerBump, enemyMap, enemyBump } =
        createArenaSurfaceTextures(tracker);

    const halfDepth = hl - rhd;
    const halfGeo = tracker.trackGeom(
        new THREE.BoxGeometry(hw * 2, 1.4, halfDepth)
    );

    const playerBoard = new THREE.Mesh(
        halfGeo,
        tracker.trackMat(
            new THREE.MeshStandardMaterial({
                map: playerMap,
                bumpMap: playerBump,
                bumpScale: 0.16,
                roughness: 0.92,
                metalness: 0.02,
            })
        )
    );
    playerBoard.position.set(0, -0.7, rhd + halfDepth / 2);
    playerBoard.receiveShadow = true;
    scene.add(playerBoard);

    const enemyBoard = new THREE.Mesh(
        halfGeo,
        tracker.trackMat(
            new THREE.MeshStandardMaterial({
                map: enemyMap,
                bumpMap: enemyBump,
                bumpScale: 0.2,
                roughness: 0.88,
                metalness: 0.08,
            })
        )
    );
    enemyBoard.position.set(0, -0.7, -(rhd + halfDepth / 2));
    enemyBoard.receiveShadow = true;
    scene.add(enemyBoard);

    const quayMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({
            color: '#334155',
            roughness: 0.75,
            metalness: 0.25,
        })
    );
    const quayGeom = tracker.trackGeom(
        new THREE.BoxGeometry(hw * 2 + 0.4, 0.36, 0.45)
    );
    for (const qz of [-rhd + 0.1, rhd - 0.1]) {
        const quay = new THREE.Mesh(quayGeom, quayMat);
        quay.position.set(0, -0.08, qz);
        quay.receiveShadow = true;
        scene.add(quay);
    }

    const riverBed = new THREE.Mesh(
        tracker.trackGeom(new THREE.PlaneGeometry(hw * 2 + 24, rhd * 2 + 1.2)),
        tracker.trackMat(
            new THREE.MeshStandardMaterial({ color: '#041c2c', roughness: 0.95 })
        )
    );
    riverBed.rotation.x = -Math.PI / 2;
    riverBed.position.set(0, -0.62, 0);
    scene.add(riverBed);

    const riverMat = createAnimatedRiverMaterial(tracker);
    const riverMesh = new THREE.Mesh(
        tracker.trackGeom(new THREE.PlaneGeometry(hw * 2 + 22, rhd * 2 + 0.4)),
        riverMat
    );
    riverMesh.rotation.x = -Math.PI / 2;
    riverMesh.position.set(0, -0.22, 0);
    scene.add(riverMesh);

    scene.add(buildMarvelSuspensionBridge(tracker, CLASH_ARENA.leftLaneX));
    scene.add(buildMarvelSuspensionBridge(tracker, CLASH_ARENA.rightLaneX));

    // Parapets en acier sombre & piliers rythmés le long des murs
    const stoneWallMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({
            color: '#1e293b',
            roughness: 0.58,
            metalness: 0.45,
        })
    );
    const trimBronzeMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({
            color: '#a16207',
            roughness: 0.32,
            metalness: 0.82,
        })
    );
    const trimCyanGlow = tracker.trackMat(
        new THREE.MeshBasicMaterial({
            color: new THREE.Color('#38bdf8').multiplyScalar(1.45),
        })
    );
    const trimRedGlow = tracker.trackMat(
        new THREE.MeshBasicMaterial({
            color: new THREE.Color('#ef4444').multiplyScalar(1.45),
        })
    );

    const wallSideGeom = tracker.trackGeom(
        new THREE.BoxGeometry(0.95, 1.35, hl * 2 + 1.8)
    );
    const pillarGeom = tracker.trackGeom(new THREE.BoxGeometry(1.18, 1.65, 0.72));
    for (const sx of [-(hw + 0.48), hw + 0.48]) {
        const wMesh = new THREE.Mesh(wallSideGeom, stoneWallMat);
        wMesh.position.set(sx, 0.05, 0);
        wMesh.receiveShadow = true;
        scene.add(wMesh);

        // Piliers architecturaux espacés sur le mur
        for (const pz of [-13, -7, -2.5, 2.5, 7, 13]) {
            const p = new THREE.Mesh(pillarGeom, stoneWallMat);
            p.position.set(sx, 0.2, pz);
            scene.add(p);
        }

        const stripN = new THREE.Mesh(
            tracker.trackGeom(new THREE.BoxGeometry(0.14, 0.08, hl - rhd - 0.3)),
            trimRedGlow
        );
        stripN.position.set(sx, 0.75, -(rhd + (hl - rhd) / 2));
        scene.add(stripN);

        const stripS = new THREE.Mesh(
            tracker.trackGeom(new THREE.BoxGeometry(0.14, 0.08, hl - rhd - 0.3)),
            trimCyanGlow
        );
        stripS.position.set(sx, 0.75, rhd + (hl - rhd) / 2);
        scene.add(stripS);
    }

    const wallEndGeom = tracker.trackGeom(
        new THREE.BoxGeometry(hw * 2 + 1.9, 1.35, 0.95)
    );
    for (const ez of [-(hl + 0.48), hl + 0.48]) {
        const wEnd = new THREE.Mesh(wallEndGeom, stoneWallMat);
        wEnd.position.set(0, 0.05, ez);
        scene.add(wEnd);
    }

    const cornerPositions: Array<[number, number, boolean]> = [
        [-(hw + 0.8), hl + 0.6, true],
        [hw + 0.8, hl + 0.6, true],
        [-(hw + 0.8), -(hl + 0.6), false],
        [hw + 0.8, -(hl + 0.6), false],
    ];
    for (const [cx, cz, isPlayerSide] of cornerPositions) {
        const pylon = new THREE.Mesh(
            tracker.trackGeom(new THREE.CylinderGeometry(0.28, 0.42, 3.8, 8)),
            stoneWallMat
        );
        pylon.position.set(cx, 1.8, cz);
        scene.add(pylon);

        const capRing = new THREE.Mesh(
            tracker.trackGeom(new THREE.CylinderGeometry(0.42, 0.36, 0.24, 8)),
            trimBronzeMat
        );
        capRing.position.set(cx, 3.75, cz);
        scene.add(capRing);

        const lamp = new THREE.Mesh(
            tracker.trackGeom(new THREE.SphereGeometry(0.26, 10, 10)),
            isPlayerSide ? trimCyanGlow : trimRedGlow
        );
        lamp.position.set(cx, 4.02, cz);
        scene.add(lamp);
    }

    const treeCoords: Array<[number, number, number, number]> = [
        [-(hw + 1.85), 3.4, 1.05, 0],
        [-(hw + 2.15), 7.6, 0.95, 2],
        [-(hw + 1.8), 11.8, 1.12, 1],
        [hw + 1.85, 3.6, 1.02, 1],
        [hw + 2.1, 8.0, 0.96, 0],
        [hw + 1.8, 12.0, 1.15, 2],
    ];
    for (const [tx, tz, sc, variant] of treeCoords) {
        const tree = buildStylizedTree(tracker, sc, variant);
        tree.position.set(tx, -0.45, tz);
        scene.add(tree);
    }

    const braziers: THREE.Mesh[] = [];
    const brazierCoords: Array<[number, number]> = [
        [-(hw + 1.45), -3.5],
        [-(hw + 1.45), -9.8],
        [hw + 1.45, -3.5],
        [hw + 1.45, -9.8],
    ];
    for (const [bx, bz] of brazierCoords) {
        const b = buildLatveriaBrazier(tracker);
        b.group.position.set(bx, 0.25, bz);
        scene.add(b.group);
        braziers.push(b.flame);
    }

    // Sol urbain New York + Skyline Art-Déco Manhattan
    const cityBase = new THREE.Mesh(
        tracker.trackGeom(new THREE.PlaneGeometry(180, 160)),
        tracker.trackMat(
            new THREE.MeshStandardMaterial({
                color: '#090f1d',
                roughness: 0.95,
                metalness: 0.08,
            })
        )
    );
    cityBase.rotation.x = -Math.PI / 2;
    cityBase.position.set(0, -1.45, -8);
    scene.add(cityBase);

    const facades = createSkyscraperFacadeTextures(tracker);
    const facadeMats = facades.map((tex, idx) =>
        tracker.trackMat(
            new THREE.MeshStandardMaterial({
                map: tex,
                roughness: idx === 1 ? 0.35 : 0.65,
                metalness: idx === 1 ? 0.55 : 0.25,
                emissiveMap: tex,
                emissive: new THREE.Color('#ffffff'),
                emissiveIntensity: 0.22,
            })
        )
    );
    const roofTrimMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({
            color: '#1e293b',
            metalness: 0.65,
            roughness: 0.42,
        })
    );
    const beaconMat = tracker.trackMat(
        new THREE.MeshBasicMaterial({
            color: new THREE.Color('#ef4444').multiplyScalar(1.9),
        })
    );
    const beacons: THREE.Mesh[] = [];

    const towers: Array<
        [number, number, number, number, number, number, boolean, boolean]
    > = [
        [-15.2, -14.5, 4.4, 14.5, 4.4, 0, true, true],
        [-15.8, -8.2, 4.2, 10.4, 4.0, 2, false, true],
        [-15.4, -2.5, 3.8, 7.6, 3.8, 1, false, false],
        [-15.6, 3.6, 4.6, 12.8, 4.4, 1, true, true],
        [-15.2, 10.5, 4.4, 9.2, 4.2, 3, false, true],
        [-21.8, -16.5, 5.4, 20.5, 5.2, 1, true, true],
        [-22.0, -9.0, 5.2, 15.8, 5.0, 0, false, true],
        [-21.5, -1.5, 4.8, 13.4, 4.8, 3, true, true],
        [-22.2, 6.2, 5.6, 17.5, 5.2, 2, true, true],
        [-21.8, 13.2, 5.0, 12.0, 5.0, 0, false, true],
        [-28.5, -11.0, 6.4, 24.5, 6.0, 1, true, true],
        [-28.2, 2.5, 6.0, 21.0, 5.8, 3, true, true],
        [15.2, -14.5, 4.4, 15.2, 4.4, 2, true, true],
        [15.8, -8.0, 4.2, 9.8, 4.0, 0, false, true],
        [15.4, -2.2, 3.8, 7.8, 3.8, 3, false, false],
        [15.6, 4.0, 4.6, 13.6, 4.4, 1, true, true],
        [15.2, 10.8, 4.4, 9.6, 4.2, 0, false, true],
        [21.8, -16.5, 5.4, 21.5, 5.2, 3, true, true],
        [22.0, -8.8, 5.2, 16.2, 5.0, 1, false, true],
        [21.5, -1.2, 4.8, 13.8, 4.8, 2, true, true],
        [22.2, 6.5, 5.6, 18.2, 5.2, 0, true, true],
        [21.8, 13.5, 5.0, 12.4, 5.0, 1, false, true],
        [28.5, -10.5, 6.4, 25.0, 6.0, 0, true, true],
        [28.2, 3.0, 6.0, 21.5, 5.8, 1, true, true],
        [-10.5, -24.5, 5.8, 19.5, 5.2, 0, true, true],
        [-3.5, -26.5, 5.4, 23.0, 5.0, 1, true, true],
        [4.2, -26.2, 5.2, 21.5, 5.0, 3, true, true],
        [11.0, -24.5, 5.8, 18.8, 5.2, 2, true, true],
    ];

    for (const [bx, bz, bw, bh, bd, stIdx, hasSpire, hasSetback] of towers) {
        const mat = facadeMats[stIdx % facadeMats.length];
        const lowerH = hasSetback ? bh * 0.68 : bh;
        const lower = new THREE.Mesh(
            tracker.trackGeom(new THREE.BoxGeometry(bw, lowerH, bd)),
            mat
        );
        lower.position.set(bx, lowerH / 2 - 1.45, bz);
        scene.add(lower);

        let topY = lowerH - 1.45;
        if (hasSetback) {
            const upperH = bh * 0.34;
            const upper = new THREE.Mesh(
                tracker.trackGeom(
                    new THREE.BoxGeometry(bw * 0.72, upperH, bd * 0.72)
                ),
                mat
            );
            upper.position.set(bx, topY + upperH / 2, bz);
            scene.add(upper);

            const ledge = new THREE.Mesh(
                tracker.trackGeom(
                    new THREE.BoxGeometry(bw * 1.04, 0.24, bd * 1.04)
                ),
                roofTrimMat
            );
            ledge.position.set(bx, topY, bz);
            scene.add(ledge);

            topY += upperH;
        }

        const crown = new THREE.Mesh(
            tracker.trackGeom(
                new THREE.BoxGeometry(bw * 0.68, 0.32, bd * 0.68)
            ),
            roofTrimMat
        );
        crown.position.set(bx, topY + 0.16, bz);
        scene.add(crown);

        if (hasSpire) {
            const spireH = 2.8;
            const spire = new THREE.Mesh(
                tracker.trackGeom(
                    new THREE.CylinderGeometry(0.05, 0.24, spireH, 6)
                ),
                roofTrimMat
            );
            spire.position.set(bx, topY + 0.32 + spireH / 2, bz);
            scene.add(spire);

            const beacon = new THREE.Mesh(
                tracker.trackGeom(new THREE.SphereGeometry(0.13, 6, 6)),
                beaconMat
            );
            beacon.position.set(bx, topY + 0.38 + spireH, bz);
            scene.add(beacon);
            beacons.push(beacon);
        }
    }

    const helicarrier = buildShieldHelicarrier(tracker);
    helicarrier.group.position.set(-16.5, 16.5, -21.0);
    helicarrier.group.rotation.y = 0.42;
    helicarrier.group.scale.setScalar(0.88);
    scene.add(helicarrier.group);

    const patrolQuinjet = buildQuinjetMesh(tracker, 1.35);
    patrolQuinjet.position.set(14, 13.5, -10);
    scene.add(patrolQuinjet);

    return { riverMat, helicarrier, patrolQuinjet, braziers, beacons };
}

/** Tour Avengers (Stark Tower) en verre bleu profond + titane foncé + grand 'A' 3D incliné vers la caméra ! */
export function buildAvengersTowerMesh(
    tracker: AssetTracker,
    glassMat: THREE.MeshStandardMaterial,
    steelMat: THREE.MeshStandardMaterial,
    coreMat: THREE.MeshBasicMaterial
): { intactGroup: THREE.Group; turretGroup: THREE.Group; topY: number } {
    const intactGroup = new THREE.Group();
    const topY = 5.4;

    const cyanGlowMat = tracker.trackMat(
        new THREE.MeshBasicMaterial({
            color: new THREE.Color('#38bdf8').multiplyScalar(1.6),
        })
    );

    // Socle blindé titane sombre
    const plinth = new THREE.Mesh(
        tracker.trackGeom(new THREE.CylinderGeometry(2.05, 2.38, 0.72, 8)),
        steelMat
    );
    plinth.position.y = 0.36;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    intactGroup.add(plinth);

    // Corps inférieur vitré bleu nuit Stark + piliers d'angle
    const lowerCore = new THREE.Mesh(
        tracker.trackGeom(new THREE.BoxGeometry(2.55, 2.25, 2.35)),
        glassMat
    );
    lowerCore.position.y = 0.72 + 1.12;
    lowerCore.castShadow = true;
    intactGroup.add(lowerCore);

    for (const sx of [-1.28, 1.28]) {
        for (const sz of [-1.18, 1.18]) {
            const pillar = new THREE.Mesh(
                tracker.trackGeom(new THREE.BoxGeometry(0.24, 2.35, 0.24)),
                steelMat
            );
            pillar.position.set(sx, 0.72 + 1.17, sz);
            intactGroup.add(pillar);
        }
    }

    // Tour supérieure asymétrique à toit biseauté (silhouette iconique Stark Tower)
    const slopeShape = new THREE.Shape();
    slopeShape.moveTo(-1.15, 0);
    slopeShape.lineTo(0.85, 0);
    slopeShape.lineTo(0.65, 2.35);
    slopeShape.lineTo(-0.95, 1.9);
    slopeShape.closePath();

    const upperTower = new THREE.Mesh(
        tracker.trackGeom(
            new THREE.ExtrudeGeometry(slopeShape, {
                depth: 1.78,
                bevelEnabled: true,
                bevelThickness: 0.08,
                bevelSize: 0.06,
                bevelSegments: 2,
            })
        ),
        glassMat
    );
    upperTower.position.set(-0.2, 2.85, -0.89);
    upperTower.castShadow = true;
    intactGroup.add(upperTower);

    // Plateforme Héliport Stark en porte-à-faux + anneau lumineux + mini Quinjet
    const helipad = new THREE.Mesh(
        tracker.trackGeom(new THREE.BoxGeometry(1.95, 0.22, 1.65)),
        steelMat
    );
    helipad.position.set(0.88, 2.95, -0.25);
    helipad.castShadow = true;
    intactGroup.add(helipad);

    const strut = new THREE.Mesh(
        tracker.trackGeom(new THREE.BoxGeometry(0.9, 0.18, 1.1)),
        steelMat
    );
    strut.position.set(0.65, 2.6, -0.25);
    strut.rotation.z = 0.58;
    intactGroup.add(strut);

    const padRing = new THREE.Mesh(
        tracker.trackGeom(new THREE.RingGeometry(0.45, 0.58, 24)),
        cyanGlowMat
    );
    padRing.rotation.x = -Math.PI / 2;
    padRing.position.set(0.92, 3.08, -0.25);
    intactGroup.add(padRing);

    const parkedQuinjet = buildQuinjetMesh(tracker, 0.72);
    parkedQuinjet.position.set(0.92, 3.22, -0.25);
    parkedQuinjet.rotation.y = -0.45;
    intactGroup.add(parkedQuinjet);

    // Logo Avengers « A » 3D incliné vers la caméra pour une reconnaissance immédiate !
    const avengersLogo = buildAvengers3DLogo(tracker);
    avengersLogo.position.set(-0.32, 4.15, 0.96);
    avengersLogo.rotation.x = -0.42;
    avengersLogo.scale.setScalar(1.08);
    intactGroup.add(avengersLogo);

    // Tourelle Arc-Reactor rotative
    const turretGroup = new THREE.Group();
    turretGroup.position.set(-0.2, topY - 0.12, 0);
    const turretHousing = new THREE.Mesh(
        tracker.trackGeom(new THREE.CylinderGeometry(0.46, 0.54, 0.4, 10)),
        steelMat
    );
    turretGroup.add(turretHousing);

    for (const bx of [-0.18, 0.18]) {
        const barrel = new THREE.Mesh(
            tracker.trackGeom(new THREE.CylinderGeometry(0.06, 0.08, 0.92, 8)),
            steelMat
        );
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(bx, 0.08, 0.46);
        turretGroup.add(barrel);
    }
    const muzzleGlow = new THREE.Mesh(
        tracker.trackGeom(new THREE.SphereGeometry(0.22, 10, 10)),
        coreMat
    );
    muzzleGlow.position.set(0, 0.12, 0.35);
    turretGroup.add(muzzleGlow);
    intactGroup.add(turretGroup);

    return { intactGroup, turretGroup, topY };
}

/** Château Fatalis / Citadelle Doom (fer noir + bronze patiné, zéro jaune aveuglant) */
export function buildCastleDoomMesh(
    tracker: AssetTracker,
    stoneMat: THREE.MeshStandardMaterial,
    ironMat: THREE.MeshStandardMaterial,
    bronzeMat: THREE.MeshStandardMaterial,
    coreMat: THREE.MeshBasicMaterial
): { intactGroup: THREE.Group; turretGroup: THREE.Group; topY: number } {
    const intactGroup = new THREE.Group();
    const topY = 5.25;

    const crimsonBannerMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({
            color: '#7f1d1d',
            roughness: 0.75,
            metalness: 0.12,
        })
    );

    const plinth = new THREE.Mesh(
        tracker.trackGeom(new THREE.CylinderGeometry(1.95, 2.35, 0.8, 8)),
        ironMat
    );
    plinth.position.y = 0.4;
    plinth.castShadow = true;
    intactGroup.add(plinth);

    const keep = new THREE.Mesh(
        tracker.trackGeom(new THREE.BoxGeometry(2.75, 3.05, 2.65)),
        stoneMat
    );
    keep.position.y = 0.8 + 1.52;
    keep.castShadow = true;
    intactGroup.add(keep);

    for (let i = -2; i <= 2; i++) {
        for (const sz of [-1.32, 1.32]) {
            const merlon = new THREE.Mesh(
                tracker.trackGeom(new THREE.BoxGeometry(0.36, 0.4, 0.24)),
                ironMat
            );
            merlon.position.set(i * 0.56, 4.02, sz);
            intactGroup.add(merlon);
        }
    }

    for (const sx of [-1.32, 1.32]) {
        for (const sz of [-1.25, 1.25]) {
            const shaft = new THREE.Mesh(
                tracker.trackGeom(new THREE.CylinderGeometry(0.35, 0.43, 3.45, 8)),
                ironMat
            );
            shaft.position.set(sx, 2.25, sz);
            shaft.castShadow = true;
            intactGroup.add(shaft);

            const spire = new THREE.Mesh(
                tracker.trackGeom(new THREE.ConeGeometry(0.46, 1.55, 8)),
                bronzeMat
            );
            spire.position.set(sx, 4.72, sz);
            intactGroup.add(spire);
        }
    }

    const banner = new THREE.Mesh(
        tracker.trackGeom(new THREE.BoxGeometry(1.1, 2.0, 0.08)),
        crimsonBannerMat
    );
    banner.position.set(0, 2.4, 1.36);
    intactGroup.add(banner);

    const emblemRing = new THREE.Mesh(
        tracker.trackGeom(new THREE.TorusGeometry(0.42, 0.075, 8, 6)),
        bronzeMat
    );
    emblemRing.position.set(0, 2.5, 1.44);
    intactGroup.add(emblemRing);

    const doomGem = new THREE.Mesh(
        tracker.trackGeom(new THREE.OctahedronGeometry(0.26, 0)),
        tracker.trackMat(
            new THREE.MeshBasicMaterial({
                color: new THREE.Color('#22c55e').multiplyScalar(1.6),
            })
        )
    );
    doomGem.position.set(0, 2.5, 1.44);
    intactGroup.add(doomGem);

    const turretGroup = new THREE.Group();
    turretGroup.position.set(0, 4.5, 0);
    const pedestal = new THREE.Mesh(
        tracker.trackGeom(new THREE.CylinderGeometry(0.56, 0.7, 0.52, 6)),
        ironMat
    );
    turretGroup.add(pedestal);

    const crystal = new THREE.Mesh(
        tracker.trackGeom(new THREE.OctahedronGeometry(0.42, 0)),
        coreMat
    );
    crystal.position.y = 0.62;
    turretGroup.add(crystal);

    intactGroup.add(turretGroup);

    return { intactGroup, turretGroup, topY };
}

/** Tours de flanc : Bastions S.H.I.E.L.D. titane bleu vs Forteresses Hydra obsidienne-crimson ! */
export function buildFlankTowerMesh(
    tracker: AssetTracker,
    isPlayer: boolean,
    bodyMat: THREE.MeshStandardMaterial,
    steelMat: THREE.MeshStandardMaterial,
    bronzeMat: THREE.MeshStandardMaterial,
    coreMat: THREE.MeshBasicMaterial
): { intactGroup: THREE.Group; turretGroup: THREE.Group; topY: number } {
    const intactGroup = new THREE.Group();
    const topY = 3.95;

    const accentMat = tracker.trackMat(
        new THREE.MeshBasicMaterial({
            color: new THREE.Color(
                isPlayer ? '#38bdf8' : '#ef4444'
            ).multiplyScalar(1.5),
        })
    );

    const plinth = new THREE.Mesh(
        tracker.trackGeom(new THREE.CylinderGeometry(1.32, 1.62, 0.68, 8)),
        steelMat
    );
    plinth.position.y = 0.34;
    plinth.castShadow = true;
    intactGroup.add(plinth);

    const body = new THREE.Mesh(
        tracker.trackGeom(
            isPlayer
                ? new THREE.CylinderGeometry(1.06, 1.24, 2.2, 8)
                : new THREE.CylinderGeometry(1.02, 1.26, 2.2, 6)
        ),
        bodyMat
    );
    body.position.y = 0.68 + 1.1;
    body.castShadow = true;
    intactGroup.add(body);

    // Nervures blindées foncées + fentes lumineuses d'énergie
    const ribs = isPlayer ? 4 : 6;
    for (let i = 0; i < ribs; i++) {
        const a = (i / ribs) * Math.PI * 2 + Math.PI / 4;
        const rib = new THREE.Mesh(
            tracker.trackGeom(new THREE.BoxGeometry(0.22, 2.28, 0.28)),
            steelMat
        );
        rib.position.set(Math.cos(a) * 1.12, 1.78, Math.sin(a) * 1.12);
        rib.rotation.y = -a;
        intactGroup.add(rib);

        const vent = new THREE.Mesh(
            tracker.trackGeom(new THREE.BoxGeometry(0.08, 1.1, 0.08)),
            accentMat
        );
        vent.position.set(Math.cos(a) * 1.24, 1.78, Math.sin(a) * 1.24);
        vent.rotation.y = -a;
        intactGroup.add(vent);
    }

    // Plateforme supérieure blindée + liseré bronze sombre
    const deck = new THREE.Mesh(
        tracker.trackGeom(new THREE.CylinderGeometry(1.26, 1.08, 0.34, 8)),
        steelMat
    );
    deck.position.y = 3.04;
    deck.castShadow = true;
    intactGroup.add(deck);

    const rim = new THREE.Mesh(
        tracker.trackGeom(new THREE.TorusGeometry(1.22, 0.06, 6, 16)),
        isPlayer ? steelMat : bronzeMat
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 3.2;
    intactGroup.add(rim);

    // Tourelle rotative
    const turretGroup = new THREE.Group();
    turretGroup.position.set(0, 3.48, 0);

    const turretHead = new THREE.Mesh(
        tracker.trackGeom(new THREE.BoxGeometry(0.82, 0.48, 0.92)),
        steelMat
    );
    turretGroup.add(turretHead);

    for (const bx of [-0.2, 0.2]) {
        const barrel = new THREE.Mesh(
            tracker.trackGeom(new THREE.CylinderGeometry(0.065, 0.08, 0.88, 8)),
            isPlayer ? steelMat : bronzeMat
        );
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(bx, 0.04, 0.56);
        turretGroup.add(barrel);
    }

    const coreOrb = new THREE.Mesh(
        tracker.trackGeom(new THREE.SphereGeometry(0.22, 10, 10)),
        coreMat
    );
    coreOrb.position.set(0, 0.25, 0);
    turretGroup.add(coreOrb);

    intactGroup.add(turretGroup);

    return { intactGroup, turretGroup, topY };
}

export function createSculptedPedestalGeometry(
    tracker: AssetTracker
): THREE.LatheGeometry {
    const pts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.84, 0.0),
        new THREE.Vector2(0.82, 0.1),
        new THREE.Vector2(0.72, 0.16),
        new THREE.Vector2(0.68, 0.26),
        new THREE.Vector2(0.56, 0.31),
        new THREE.Vector2(0.0, 0.31),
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
