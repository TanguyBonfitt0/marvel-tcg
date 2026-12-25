import * as THREE from 'three';
import { CardRarity, MarvelCard as MarvelCardType } from '@/types/tcg';
import {
    normalizeCardAlignment,
    normalizeCardRarity,
} from '@/lib/marvel-catalog';

export const RARITY_EDGE_COLORS: Record<CardRarity, string> = {
    common: '#64748b',
    rare: '#38bdf8',
    epic: '#a855f7',
    legendary: '#fbbf24',
    mythic: '#ec1d24',
};

export const RARITY_LABELS: Record<CardRarity, string> = {
    common: 'COMMUNE',
    rare: 'RARE',
    epic: 'ÉPIQUE',
    legendary: 'LÉGENDAIRE',
    mythic: 'MYTHIQUE',
};

export const IRIDESCENCE_BY_RARITY: Record<CardRarity, number> = {
    common: 0.12,
    rare: 0.35,
    epic: 0.6,
    legendary: 0.85,
    mythic: 1.0,
};

function computeOvrLocal(card: MarvelCardType): number {
    return Math.round(
        (card.intelligence +
            card.strength +
            card.speed +
            card.durability +
            card.power +
            card.combat) /
            6
    );
}

export function drawCardFrontCanvas(
    canvas: HTMLCanvasElement,
    card: MarvelCardType,
    artImg: HTMLImageElement | null,
    quantity?: number,
    isNew?: boolean
) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const rarity = normalizeCardRarity(card.rarity, card);
    const alignment = normalizeCardAlignment(card.alignment);
    const edgeColor = RARITY_EDGE_COLORS[rarity];
    const ovr = computeOvrLocal(card);
    const serial = `#${String(card.id).padStart(3, '0')}`;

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

    ctx.fillStyle = '#0e131f';
    ctx.fillRect(ix, iy, iw, ih);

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
            sy = 0;
        }
        ctx.drawImage(artImg, sx, sy, sw, sh, ix, iy, iw, ih);
    }

    const botGrad = ctx.createLinearGradient(0, iy + ih * 0.48, 0, iy + ih);
    botGrad.addColorStop(0, 'rgba(7, 9, 15, 0)');
    botGrad.addColorStop(0.45, 'rgba(7, 9, 15, 0.72)');
    botGrad.addColorStop(1, 'rgba(7, 9, 15, 0.97)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(ix, iy + ih * 0.48, iw, ih * 0.52);

    // En-tête : Rareté + Numéro + Nouveau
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

    if (isNew) {
        ctx.fillStyle = '#ec1d24';
        ctx.fillRect(ix + 108, iy + 62, 98, 28);
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2;
        ctx.strokeRect(ix + 108, iy + 62, 98, 28);
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 15px Impact, sans-serif';
        ctx.fillText('NOUVEAU', ix + 157, iy + 77);
    }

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

    // Bas de carte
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

    ctx.textAlign = 'left';
    ctx.font = 'italic 900 46px Impact, sans-serif';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#000000';
    ctx.strokeText(card.name.toUpperCase(), ix + 18, iy + ih - 178, iw - 36);
    ctx.fillStyle =
        rarity === 'mythic' || rarity === 'legendary' ? '#fef08a' : '#ffffff';
    ctx.fillText(card.name.toUpperCase(), ix + 18, iy + ih - 178, iw - 36);

    ctx.fillStyle = '#d4d4d8';
    ctx.font = '600 18px sans-serif';
    const sub =
        card.full_name && card.full_name !== '-'
            ? card.full_name
            : 'Marvel Comics';
    ctx.fillText(sub, ix + 18, iy + ih - 140, iw - 36);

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
        ctx.fillStyle =
            rarity === 'mythic' ? '#f7f1df' : 'rgba(15, 23, 42, 0.92)';
        ctx.fillRect(bx, boxY, boxW, 84);
        ctx.strokeStyle =
            rarity === 'mythic' ? '#000000' : 'rgba(255,255,255,0.18)';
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

    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 5;
    ctx.strokeRect(ix, iy, iw, ih);
}

export function createCardBackTexture(rarity: CardRarity): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 736;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const w = canvas.width;
        const h = canvas.height;
        const accent = RARITY_EDGE_COLORS[rarity];

        const bg = ctx.createRadialGradient(
            w / 2,
            h / 2,
            30,
            w / 2,
            h / 2,
            h * 0.65
        );
        bg.addColorStop(0, '#2a0b12');
        bg.addColorStop(0.55, '#100c18');
        bg.addColorStop(1, '#07090f');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        ctx.fillStyle = 'rgba(236, 29, 36, 0.16)';
        for (let y = 20; y < h - 20; y += 16) {
            for (let x = 20; x < w - 20; x += 16) {
                ctx.beginPath();
                ctx.arc(x, y, 2, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        ctx.strokeStyle = accent;
        ctx.lineWidth = 8;
        ctx.strokeRect(18, 18, w - 36, h - 36);
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 2;
        ctx.strokeRect(34, 34, w - 68, h - 68);

        const cx = w / 2;
        const cy = h / 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 140, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(7, 9, 15, 0.9)';
        ctx.fill();
        ctx.lineWidth = 5;
        ctx.strokeStyle = accent;
        ctx.stroke();

        ctx.fillStyle = '#000000';
        ctx.fillRect(cx - 94 + 4, cy - 42 + 4, 188, 66);
        ctx.fillStyle = '#ec1d24';
        ctx.fillRect(cx - 94, cy - 42, 188, 66);
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 3;
        ctx.strokeRect(cx - 94, cy - 42, 188, 66);

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 46px Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('MARVEL', cx, cy - 8);

        ctx.fillStyle = '#facc15';
        ctx.fillRect(cx - 72, cy + 34, 144, 30);
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(cx - 72, cy + 34, 144, 30);
        ctx.fillStyle = '#09090b';
        ctx.font = '900 18px monospace';
        ctx.fillText('COMICS TCG', cx, cy + 50);

        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 16px monospace';
        ctx.fillText('MARVEL COMICS • SÉRIE 01', cx, 74);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

/**
 * Dessine le personnage d'une carte Mythique détouré en hologramme flottant
 * (masque portrait adouci + scanlines holographiques + halo doré/cyan)
 * pour jaillir en avant de la carte en 3D (effet Frame-Break).
 */
export function drawMythicHoloCharacterCanvas(
    canvas: HTMLCanvasElement,
    artImg: HTMLImageElement | null
) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (!artImg || artImg.naturalWidth <= 0) return;

    // 1. Dessiner le portrait centré sur le haut (tête & buste du héros)
    const imgRatio = artImg.naturalWidth / artImg.naturalHeight;
    const boxRatio = w / h;
    let sx = 0;
    let sy = 0;
    let sw = artImg.naturalWidth;
    let sh = artImg.naturalHeight;

    if (imgRatio > boxRatio) {
        sw = artImg.naturalHeight * boxRatio;
        sx = (artImg.naturalWidth - sw) / 2;
    } else {
        sh = artImg.naturalWidth / boxRatio;
        sy = 0;
    }

    ctx.save();
    ctx.filter = 'contrast(1.12) saturate(1.22) brightness(1.06)';
    ctx.drawImage(artImg, sx, sy, sw, sh, 0, 0, w, h);
    ctx.restore();

    // 2. Légères scanlines holographiques + teinte lumineuse dorée/cyan sur le personnage
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';

    const holoTint = ctx.createLinearGradient(0, 0, w, h);
    holoTint.addColorStop(0, 'rgba(250, 204, 21, 0.16)');
    holoTint.addColorStop(0.45, 'rgba(56, 189, 248, 0.12)');
    holoTint.addColorStop(1, 'rgba(236, 29, 36, 0.22)');
    ctx.fillStyle = holoTint;
    ctx.fillRect(0, 0, w, h);

    // Fines lignes de balayage hologramme
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    for (let y = 0; y < h; y += 6) {
        ctx.fillRect(0, y, w, 1.5);
    }
    ctx.restore();

    // 3. Masque de détourage doux en silhouette héroïque (net au centre/tête, fondu sur les bords & la base)
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';

    // Masque radial elliptique centré sur le buste/visage
    ctx.save();
    ctx.translate(w * 0.5, h * 0.46);
    ctx.scale(0.86, 1.0);
    const radMask = ctx.createRadialGradient(0, 0, w * 0.14, 0, 0, w * 0.54);
    radMask.addColorStop(0, 'rgba(0,0,0,1)');
    radMask.addColorStop(0.58, 'rgba(0,0,0,0.98)');
    radMask.addColorStop(0.82, 'rgba(0,0,0,0.52)');
    radMask.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = radMask;
    ctx.fillRect(-w, -h, w * 2, h * 2);
    ctx.restore();

    // Fondu doux en bas pour se fondre dans la base de la carte sans coupure nette
    const bottomFade = ctx.createLinearGradient(0, h * 0.62, 0, h);
    bottomFade.addColorStop(0, 'rgba(0,0,0,1)');
    bottomFade.addColorStop(0.55, 'rgba(0,0,0,0.68)');
    bottomFade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bottomFade;
    ctx.fillRect(0, h * 0.62, w, h * 0.38);

    ctx.restore();
}

/**
 * Crée un anneau d'énergie holographique (projection Stark / Cosmique) flottant derrière le personnage Mythique.
 */
export function createMythicHoloRingTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const cx = 128;
        const cy = 128;

        // Aura radiale centrale chaude
        const glow = ctx.createRadialGradient(cx, cy, 12, cx, cy, 122);
        glow.addColorStop(0, 'rgba(250, 204, 21, 0.55)');
        glow.addColorStop(0.45, 'rgba(236, 29, 36, 0.35)');
        glow.addColorStop(0.75, 'rgba(56, 189, 248, 0.22)');
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, 256, 256);

        // Anneau principal doré
        ctx.beginPath();
        ctx.arc(cx, cy, 98, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
        ctx.lineWidth = 3.5;
        ctx.stroke();

        // Anneau segmenté intérieur cyan/rouge façon HUD holographique
        ctx.setLineDash([14, 10]);
        ctx.beginPath();
        ctx.arc(cx, cy, 82, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Petits rayons comics
        ctx.setLineDash([]);
        for (let i = 0; i < 16; i++) {
            const angle = (i / 16) * Math.PI * 2;
            const r1 = 102;
            const r2 = i % 2 === 0 ? 118 : 110;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
            ctx.lineTo(cx + Math.cos(angle) * r2, cy + Math.sin(angle) * r2);
            ctx.strokeStyle = 'rgba(254, 240, 138, 0.7)';
            ctx.lineWidth = 2;
            ctx.stroke();
        }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

