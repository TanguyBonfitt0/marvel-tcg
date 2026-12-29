'use client';

/**
 * Moteur audio procédural Web Audio API (0 fichier audio externe)
 * pour donner de l'impact aux poses, tirs, coups de mêlée, KO et chutes de tours.
 */
class ClashSoundEngine {
    private ctx: AudioContext | null = null;
    public muted = false;
    private lastHitAt = 0;

    private ensureContext(): AudioContext | null {
        if (this.muted || typeof window === 'undefined') return null;
        if (!this.ctx) {
            const AudioCtx =
                window.AudioContext ||
                (
                    window as unknown as {
                        webkitAudioContext?: typeof AudioContext;
                    }
                ).webkitAudioContext;
            if (!AudioCtx) return null;
            this.ctx = new AudioCtx();
        }
        if (this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
        return this.ctx;
    }

    public unlock(): void {
        this.ensureContext();
    }

    public playDeploy(isPlayer: boolean): void {
        const ctx = this.ensureContext();
        if (!ctx) return;
        const now = ctx.currentTime;

        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(isPlayer ? 220 : 170, now);
        osc.frequency.exponentialRampToValueAtTime(
            isPlayer ? 520 : 310,
            now + 0.14
        );

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.14, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.19);
    }

    public playMeleeHit(heavy = false): void {
        const ctx = this.ensureContext();
        if (!ctx) return;
        const nowMs = performance.now();
        if (nowMs - this.lastHitAt < 45) return;
        this.lastHitAt = nowMs;

        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = heavy ? 'sawtooth' : 'square';
        osc.frequency.setValueAtTime(heavy ? 150 : 240, now);
        osc.frequency.exponentialRampToValueAtTime(48, now + 0.09);

        gain.gain.setValueAtTime(heavy ? 0.12 : 0.075, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.11);
    }

    public playLaserShot(isTower: boolean): void {
        const ctx = this.ensureContext();
        if (!ctx) return;
        const nowMs = performance.now();
        if (nowMs - this.lastHitAt < 40) return;
        this.lastHitAt = nowMs;

        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(isTower ? 880 : 660, now);
        osc.frequency.exponentialRampToValueAtTime(
            isTower ? 260 : 220,
            now + 0.08
        );

        gain.gain.setValueAtTime(isTower ? 0.065 : 0.055, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.095);
    }

    public playUnitKo(): void {
        const ctx = this.ensureContext();
        if (!ctx) return;
        const now = ctx.currentTime;

        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(65, now + 0.18);

        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.21);
    }

    public playTowerDestroyed(isQg: boolean): void {
        const ctx = this.ensureContext();
        if (!ctx) return;
        const now = ctx.currentTime;

        // Onde de choc basse
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(isQg ? 120 : 145, now);
        osc.frequency.exponentialRampToValueAtTime(28, now + (isQg ? 0.65 : 0.45));

        gain.gain.setValueAtTime(0.24, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + (isQg ? 0.7 : 0.48));

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + (isQg ? 0.72 : 0.5));

        // Éclat métallique couronne
        const chime = ctx.createOscillator();
        const cGain = ctx.createGain();
        chime.type = 'triangle';
        chime.frequency.setValueAtTime(523.25, now + 0.08);
        chime.frequency.setValueAtTime(659.25, now + 0.18);
        chime.frequency.setValueAtTime(783.99, now + 0.28);

        cGain.gain.setValueAtTime(0.001, now + 0.08);
        cGain.gain.linearRampToValueAtTime(0.14, now + 0.12);
        cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

        chime.connect(cGain);
        cGain.connect(ctx.destination);
        chime.start(now + 0.08);
        chime.stop(now + 0.58);
    }

    public playDoubleElixir(): void {
        const ctx = this.ensureContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        const notes = [440, 554.37, 659.25, 880];
        notes.forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            const t = now + i * 0.07;
            osc.frequency.setValueAtTime(freq, t);
            gain.gain.setValueAtTime(0.001, t);
            gain.gain.linearRampToValueAtTime(0.11, t + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.24);
        });
    }

    public playMatchEnd(victory: boolean): void {
        const ctx = this.ensureContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        const notes = victory
            ? [523.25, 659.25, 783.99, 1046.5]
            : [392.0, 349.23, 311.13, 261.63];
        notes.forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = victory ? 'triangle' : 'sawtooth';
            const t = now + i * 0.11;
            osc.frequency.setValueAtTime(freq, t);
            gain.gain.setValueAtTime(0.001, t);
            gain.gain.linearRampToValueAtTime(0.14, t + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.45);
        });
    }
}

export const clashSound = new ClashSoundEngine();
