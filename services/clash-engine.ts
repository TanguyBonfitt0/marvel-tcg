import {
    buildClashUnitStats,
    ClashUnitStats,
    CLASH_DECK_SIZE,
} from '@/services/clash-stats';
import { AIDifficulty, MarvelCard, PlayableCamp } from '@/types/tcg';

export type ClashSide = 'player' | 'enemy';
export type ClashLane = 'left' | 'right';
export type ClashTowerKind = 'left' | 'right' | 'qg';
export type ClashPhase = 'playing' | 'sudden_death' | 'finished';

export const CLASH_ARENA = {
    halfWidth: 9.0,
    halfLength: 16.0,
    riverHalfDepth: 1.05,
    leftLaneX: -4.6,
    rightLaneX: 4.6,
    bridgeHalfWidth: 1.5,
    flankTowerZ: 9.2,
    qgTowerZ: 12.8,
    deployMinZ: 1.85,
    deployMaxZ: 14.1,
    pocketMaxZ: -4.4,
} as const;

export const CLASH_RULES = {
    fixedDt: 1 / 30,
    maxElixir: 10,
    startElixir: 5,
    elixirPerSecondNormal: 1 / 2.6,
    elixirPerSecondDouble: 1 / 1.3,
    regulationSeconds: 150,
    doubleElixirThreshold: 60,
    suddenDeathSeconds: 60,
    flankTowerHp: 2100,
    flankTowerDamage: 78,
    flankTowerRange: 6.0,
    flankTowerAtkInterval: 0.84,
    qgTowerHp: 3600,
    qgTowerDamage: 102,
    qgTowerRange: 6.8,
    qgTowerAtkInterval: 0.96,
} as const;

export const CLASH_BOT_LEVELS: Record<
    AIDifficulty,
    {
        id: AIDifficulty;
        label: string;
        botName: string;
        description: string;
        decisionMinSec: number;
        decisionMaxSec: number;
        elixirRateMult: number;
        defenseSmartness: number;
        pushAggression: number;
        badgeClass: string;
    }
> = {
    recruit: {
        id: 'recruit',
        label: 'Recrue',
        botName: 'Sentinelle Mk-I',
        description: 'Rythme accessible pour découvrir les pouvoirs des héros.',
        decisionMinSec: 2.3,
        decisionMaxSec: 3.4,
        elixirRateMult: 0.85,
        defenseSmartness: 0.45,
        pushAggression: 0.4,
        badgeClass: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
    },
    veteran: {
        id: 'veteran',
        label: 'Vétéran',
        botName: 'Ultron Tactique',
        description: 'Défend la voie menacée et lance des contre-attaques rapides.',
        decisionMinSec: 1.45,
        decisionMaxSec: 2.25,
        elixirRateMult: 1.0,
        defenseSmartness: 0.78,
        pushAggression: 0.72,
        badgeClass: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
    },
    omega: {
        id: 'omega',
        label: 'Oméga',
        botName: 'Docteur Fatalis AI',
        description: 'Contres optimisés et pression constante sur les deux ponts.',
        decisionMinSec: 0.95,
        decisionMaxSec: 1.55,
        elixirRateMult: 1.08,
        defenseSmartness: 0.95,
        pushAggression: 0.9,
        badgeClass: 'border-red-500/60 bg-[#ec1d24]/20 text-red-200',
    },
};

export interface ClashTowerEntity {
    id: string;
    side: ClashSide;
    kind: ClashTowerKind;
    lane: ClashLane | 'center';
    x: number;
    z: number;
    radius: number;
    hp: number;
    maxHp: number;
    damage: number;
    range: number;
    attackInterval: number;
    attackCooldown: number;
    active: boolean;
    destroyed: boolean;
    hitFlash: number;
    fireFlash: number;
}

export interface ClashUnitEntity {
    id: number;
    side: ClashSide;
    stats: ClashUnitStats;
    lane: ClashLane;
    x: number;
    z: number;
    hp: number;
    maxHp: number;
    shieldHp: number;
    maxShieldHp: number;
    facingAngle: number;
    attackCooldown: number;
    attackAnim: number;
    hitFlash: number;
    knockX: number;
    knockZ: number;
    spawnAnim: number;
    walkPhase: number;
    isMoving: boolean;
    alive: boolean;
    isClone: boolean;

    // Pouvoirs spéciaux Marvel
    stunTimer: number;
    slowTimer: number;
    slowFactor: number;

    // Bond façon Méga Chevalier (Hulk, Venom, Spider-Man)
    isLeaping: boolean;
    leapProgress: number; // 0..1
    leapDuration: number;
    leapStartX: number;
    leapStartZ: number;
    leapTargetX: number;
    leapTargetZ: number;
    leapCooldown: number;
    leapPeakHeight: number;

    // Charge façon Prince (Black Panther, Juggernaut)
    moveRunTime: number;
    isCharging: boolean;

    // Rayon continu à surchauffe (Iron Man Unibeam, Ultron Encephalo)
    beamActive: boolean;
    beamTargetKey: string | null;
    beamLockTime: number;
    beamTargetX: number;
    beamTargetZ: number;

    // Compteur visuel pour particules de régénération
    regenVfxAccum: number;
}

export interface ClashProjectileEntity {
    id: number;
    side: ClashSide;
    x: number;
    y: number;
    z: number;
    startX: number;
    startZ: number;
    targetX: number;
    targetZ: number;
    targetUnitId: number | null;
    targetTowerId: string | null;
    speed: number;
    damage: number;
    splashRadius: number;
    colorHex: string;
    isTowerShot: boolean;
    isShieldThrow: boolean;
    remainingBounces: number;
    hitUnitIds: number[];
    knockbackMult: number;
    slowSec: number;
    slowFactor: number;
    alive: boolean;
}

export type ClashSimEvent =
    | {
          type: 'unit_spawn';
          x: number;
          z: number;
          colorHex: string;
          side: ClashSide;
      }
    | {
          type: 'spawn_slam';
          x: number;
          z: number;
          radius: number;
          colorHex: string;
          heavy: boolean;
          label: string;
      }
    | {
          type: 'leap_slam';
          x: number;
          z: number;
          radius: number;
          colorHex: string;
          heavy: boolean;
      }
    | {
          type: 'lightning_arc';
          fromX: number;
          fromZ: number;
          toX: number;
          toZ: number;
          colorHex: string;
      }
    | {
          type: 'unit_melee_swing';
          x: number;
          z: number;
          angle: number;
          colorHex: string;
          heavy: boolean;
      }
    | {
          type: 'projectile_fired';
          isTower: boolean;
      }
    | {
          type: 'unit_hit';
          x: number;
          z: number;
          damage: number;
          colorHex: string;
          splashRadius: number;
          isCrit?: boolean;
      }
    | {
          type: 'unit_heal';
          x: number;
          z: number;
      }
    | {
          type: 'unit_ko';
          x: number;
          z: number;
          colorHex: string;
          side: ClashSide;
      }
    | {
          type: 'death_nova';
          x: number;
          z: number;
          radius: number;
          colorHex: string;
      }
    | {
          type: 'tower_destroyed';
          x: number;
          z: number;
          side: ClashSide;
          kind: ClashTowerKind;
      }
    | {
          type: 'phase_banner';
          banner: 'double_elixir' | 'sudden_death';
      };

export interface ClashDeckCycleState {
    side: ClashSide;
    camp: PlayableCamp;
    elixir: number;
    hand: ClashUnitStats[];
    queue: ClashUnitStats[];
    crowns: number;
    unitsDeployed: number;
    totalDamageDealt: number;
}

export interface ClashHudSnapshot {
    phase: ClashPhase;
    timeRemaining: number;
    doubleElixir: boolean;
    winner: ClashSide | 'draw' | null;
    winReason: string | null;
    playerElixir: number;
    playerCrowns: number;
    enemyCrowns: number;
    playerHand: ClashUnitStats[];
    playerNextCard: ClashUnitStats | null;
    playerLeftPocketOpen: boolean;
    playerRightPocketOpen: boolean;
    playerUnitsDeployed: number;
    enemyUnitsDeployed: number;
    playerDamageDealt: number;
    enemyDamageDealt: number;
    paused: boolean;
}

function shuffleArray<T>(items: T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
    }
    return copy;
}

function dist2D(ax: number, az: number, bx: number, bz: number): number {
    return Math.hypot(bx - ax, bz - az);
}

export class ClashEngine {
    public phase: ClashPhase = 'playing';
    public timeRemaining: number = CLASH_RULES.regulationSeconds;
    public doubleElixir = false;
    public winner: ClashSide | 'draw' | null = null;
    public winReason: string | null = null;
    public paused = false;
    public elapsedTime = 0;

    public readonly difficulty: AIDifficulty;
    public readonly player: ClashDeckCycleState;
    public readonly enemy: ClashDeckCycleState;

    public towers: ClashTowerEntity[] = [];
    public units: ClashUnitEntity[] = [];
    public projectiles: ClashProjectileEntity[] = [];
    private pendingEvents: ClashSimEvent[] = [];

    private accumulator = 0;
    private nextEntityId = 1;
    private botDecisionTimer = 1.6;
    private lastBotPushLane: ClashLane = 'left';

    constructor(config: {
        playerCamp: PlayableCamp;
        playerDeck: MarvelCard[];
        enemyCamp: PlayableCamp;
        enemyDeck: MarvelCard[];
        difficulty: AIDifficulty;
    }) {
        this.difficulty = config.difficulty;

        const playerStats = shuffleArray(
            config.playerDeck
                .slice(0, CLASH_DECK_SIZE)
                .map((c) => buildClashUnitStats(c))
        );
        const enemyStats = shuffleArray(
            config.enemyDeck
                .slice(0, CLASH_DECK_SIZE)
                .map((c) => buildClashUnitStats(c))
        );

        this.player = {
            side: 'player',
            camp: config.playerCamp,
            elixir: CLASH_RULES.startElixir,
            hand: playerStats.slice(0, 4),
            queue: playerStats.slice(4),
            crowns: 0,
            unitsDeployed: 0,
            totalDamageDealt: 0,
        };

        this.enemy = {
            side: 'enemy',
            camp: config.enemyCamp,
            elixir: CLASH_RULES.startElixir,
            hand: enemyStats.slice(0, 4),
            queue: enemyStats.slice(4),
            crowns: 0,
            unitsDeployed: 0,
            totalDamageDealt: 0,
        };

        this.initTowers();
        this.botDecisionTimer =
            CLASH_BOT_LEVELS[config.difficulty].decisionMinSec;
    }

    private initTowers() {
        const makeFlank = (
            side: ClashSide,
            lane: ClashLane
        ): ClashTowerEntity => ({
            id: `${side}-${lane}`,
            side,
            kind: lane,
            lane,
            x:
                lane === 'left'
                    ? CLASH_ARENA.leftLaneX
                    : CLASH_ARENA.rightLaneX,
            z:
                side === 'player'
                    ? CLASH_ARENA.flankTowerZ
                    : -CLASH_ARENA.flankTowerZ,
            radius: 1.35,
            hp: CLASH_RULES.flankTowerHp,
            maxHp: CLASH_RULES.flankTowerHp,
            damage: CLASH_RULES.flankTowerDamage,
            range: CLASH_RULES.flankTowerRange,
            attackInterval: CLASH_RULES.flankTowerAtkInterval,
            attackCooldown: 0,
            active: true,
            destroyed: false,
            hitFlash: 0,
            fireFlash: 0,
        });

        const makeQg = (side: ClashSide): ClashTowerEntity => ({
            id: `${side}-qg`,
            side,
            kind: 'qg',
            lane: 'center',
            x: 0,
            z:
                side === 'player'
                    ? CLASH_ARENA.qgTowerZ
                    : -CLASH_ARENA.qgTowerZ,
            radius: 1.75,
            hp: CLASH_RULES.qgTowerHp,
            maxHp: CLASH_RULES.qgTowerHp,
            damage: CLASH_RULES.qgTowerDamage,
            range: CLASH_RULES.qgTowerRange,
            attackInterval: CLASH_RULES.qgTowerAtkInterval,
            attackCooldown: 0,
            active: false,
            destroyed: false,
            hitFlash: 0,
            fireFlash: 0,
        });

        this.towers = [
            makeFlank('player', 'left'),
            makeFlank('player', 'right'),
            makeQg('player'),
            makeFlank('enemy', 'left'),
            makeFlank('enemy', 'right'),
            makeQg('enemy'),
        ];
    }

    public consumeEvents(): ClashSimEvent[] {
        if (this.pendingEvents.length === 0) return [];
        const out = this.pendingEvents;
        this.pendingEvents = [];
        return out;
    }

    public isEnemyFlankDestroyed(lane: ClashLane): boolean {
        const tower = this.towers.find(
            (t) => t.side === 'enemy' && t.kind === lane
        );
        return Boolean(tower?.destroyed);
    }

    public isValidPlayerDeployPoint(x: number, z: number): boolean {
        if (this.phase === 'finished') return false;
        if (
            x < -CLASH_ARENA.halfWidth + 0.7 ||
            x > CLASH_ARENA.halfWidth - 0.7
        ) {
            return false;
        }
        if (z > CLASH_ARENA.deployMaxZ) return false;

        let minAllowedZ: number = CLASH_ARENA.deployMinZ;
        if (x < 0 && this.isEnemyFlankDestroyed('left')) {
            minAllowedZ = CLASH_ARENA.pocketMaxZ;
        } else if (x >= 0 && this.isEnemyFlankDestroyed('right')) {
            minAllowedZ = CLASH_ARENA.pocketMaxZ;
        }

        if (z < minAllowedZ) return false;
        if (Math.abs(z) < CLASH_ARENA.riverHalfDepth + 0.35) return false;

        for (const t of this.towers) {
            if (!t.destroyed && dist2D(x, z, t.x, t.z) < t.radius + 0.55) {
                return false;
            }
        }
        return true;
    }

    public clampPlayerDeployPoint(
        rawX: number,
        rawZ: number
    ): { x: number; z: number; valid: boolean } {
        const x = Math.max(
            -CLASH_ARENA.halfWidth + 0.85,
            Math.min(CLASH_ARENA.halfWidth - 0.85, rawX)
        );
        let minZ: number = CLASH_ARENA.deployMinZ;
        if (x < 0 && this.isEnemyFlankDestroyed('left')) {
            minZ = CLASH_ARENA.pocketMaxZ;
        } else if (x >= 0 && this.isEnemyFlankDestroyed('right')) {
            minZ = CLASH_ARENA.pocketMaxZ;
        }
        let z = Math.max(minZ, Math.min(CLASH_ARENA.deployMaxZ, rawZ));
        if (Math.abs(z) < CLASH_ARENA.riverHalfDepth + 0.5) {
            z =
                z >= 0
                    ? CLASH_ARENA.deployMinZ
                    : -CLASH_ARENA.riverHalfDepth - 0.65;
        }

        for (const t of this.towers) {
            if (t.destroyed) continue;
            const d = dist2D(x, z, t.x, t.z);
            const minDist = t.radius + 0.72;
            if (d < minDist) {
                const angle = d > 0.01 ? Math.atan2(z - t.z, x - t.x) : 0;
                z = Math.min(
                    CLASH_ARENA.deployMaxZ,
                    t.z + Math.sin(angle) * minDist
                );
            }
        }

        return { x, z, valid: this.isValidPlayerDeployPoint(x, z) };
    }

    public deployPlayerCard(
        handIndex: number,
        rawX: number,
        rawZ: number
    ): boolean {
        if (this.phase === 'finished' || this.paused) return false;
        if (handIndex < 0 || handIndex >= this.player.hand.length) return false;
        const cardStats = this.player.hand[handIndex];
        if (!cardStats || this.player.elixir < cardStats.cost) return false;

        const clamped = this.clampPlayerDeployPoint(rawX, rawZ);
        if (!clamped.valid) return false;

        return this.spawnFromHand(this.player, handIndex, clamped.x, clamped.z);
    }

    private createUnitEntity(
        side: ClashSide,
        stats: ClashUnitStats,
        x: number,
        z: number,
        isClone = false
    ): ClashUnitEntity {
        const hpScale = isClone ? 0.45 : 1;
        const maxHp = Math.round(stats.maxHp * hpScale);
        const shieldHp = isClone ? 0 : stats.power.shieldHp ?? 0;

        return {
            id: this.nextEntityId++,
            side,
            stats: isClone
                ? {
                      ...stats,
                      damage: Math.round(stats.damage * 0.65),
                      scale: stats.scale * 0.86,
                  }
                : stats,
            lane: x < 0 ? 'left' : 'right',
            x,
            z,
            hp: maxHp,
            maxHp,
            shieldHp,
            maxShieldHp: shieldHp,
            facingAngle: side === 'player' ? Math.PI : 0,
            attackCooldown: 0.25,
            attackAnim: 0,
            hitFlash: 0,
            knockX: 0,
            knockZ: 0,
            spawnAnim: 1,
            walkPhase: Math.random() * Math.PI * 2,
            isMoving: false,
            alive: true,
            isClone,
            stunTimer: 0,
            slowTimer: 0,
            slowFactor: 1,
            isLeaping: false,
            leapProgress: 0,
            leapDuration: 0.58,
            leapStartX: x,
            leapStartZ: z,
            leapTargetX: x,
            leapTargetZ: z,
            leapCooldown: 0.6,
            leapPeakHeight: stats.power.id === 'gamma_leap' ? 4.4 : 3.2,
            moveRunTime: 0,
            isCharging: false,
            beamActive: false,
            beamTargetKey: null,
            beamLockTime: 0,
            beamTargetX: x,
            beamTargetZ: z,
            regenVfxAccum: 0,
        };
    }

    private spawnFromHand(
        actor: ClashDeckCycleState,
        handIndex: number,
        x: number,
        z: number
    ): boolean {
        const stats = actor.hand[handIndex];
        if (!stats || actor.elixir < stats.cost) return false;

        actor.elixir = Math.max(0, actor.elixir - stats.cost);
        actor.unitsDeployed += 1;

        const nextCard = actor.queue.shift();
        if (nextCard) {
            actor.hand[handIndex] = nextCard;
        }
        actor.queue.push(stats);

        const unit = this.createUnitEntity(actor.side, stats, x, z, false);
        this.units.push(unit);

        this.pendingEvents.push({
            type: 'unit_spawn',
            x,
            z,
            colorHex: stats.power.vfxColor,
            side: actor.side,
        });

        // Loki : invoque un clone illusoire à ses côtés
        if (stats.power.spawnClone) {
            const offset = x < 0 ? 1.15 : -1.15;
            const cloneX = Math.max(
                -CLASH_ARENA.halfWidth + 0.8,
                Math.min(CLASH_ARENA.halfWidth - 0.8, x + offset)
            );
            const clone = this.createUnitEntity(
                actor.side,
                stats,
                cloneX,
                z,
                true
            );
            this.units.push(clone);
            this.pendingEvents.push({
                type: 'unit_spawn',
                x: cloneX,
                z,
                colorHex: '#10b981',
                side: actor.side,
            });
        }

        // Dégâts / Éclair d'atterrissage (Hulk Méga-Chevalier, Thor, Thanos, Electro, Sentry)
        if (stats.power.spawnDamage && stats.power.spawnRadius) {
            const enemySide: ClashSide =
                actor.side === 'player' ? 'enemy' : 'player';
            const r = stats.power.spawnRadius;
            const dmg = stats.power.spawnDamage;
            const stun = stats.power.spawnStunSec ?? 0;

            this.pendingEvents.push({
                type: 'spawn_slam',
                x,
                z,
                radius: r,
                colorHex: stats.power.vfxColor,
                heavy: dmg >= 200,
                label: stats.power.shortTag,
            });

            for (const other of this.units) {
                if (
                    other.alive &&
                    other.side === enemySide &&
                    dist2D(x, z, other.x, other.z) <= r + other.stats.hitRadius
                ) {
                    if (stats.power.chainTargets) {
                        this.pendingEvents.push({
                            type: 'lightning_arc',
                            fromX: x,
                            fromZ: z,
                            toX: other.x,
                            toZ: other.z,
                            colorHex: stats.power.vfxColor,
                        });
                    }
                    this.hurtUnit(
                        actor.side,
                        other,
                        dmg,
                        x,
                        z,
                        stats.power.knockbackMult ?? 1.5,
                        stun,
                        0,
                        1
                    );
                }
            }
            for (const t of this.towers) {
                if (
                    !t.destroyed &&
                    t.side === enemySide &&
                    dist2D(x, z, t.x, t.z) <= r + t.radius
                ) {
                    this.hurtTower(actor.side, t, Math.round(dmg * 0.6));
                }
            }
        }

        return true;
    }

    public step(frameDtSeconds: number): void {
        if (this.paused || this.phase === 'finished') return;

        const safeDt = Math.min(Math.max(frameDtSeconds, 0), 0.15);
        this.accumulator += safeDt;

        const dt = CLASH_RULES.fixedDt;
        while (this.accumulator >= dt) {
            this.fixedTick(dt);
            this.accumulator -= dt;
            if ((this.phase as ClashPhase) === 'finished') {
                this.accumulator = 0;
                break;
            }
        }
    }

    private fixedTick(dt: number): void {
        this.elapsedTime += dt;

        // 1. Timer & Phases
        this.timeRemaining = Math.max(0, this.timeRemaining - dt);
        if (
            this.phase === 'playing' &&
            !this.doubleElixir &&
            this.timeRemaining <= CLASH_RULES.doubleElixirThreshold
        ) {
            this.doubleElixir = true;
            this.pendingEvents.push({
                type: 'phase_banner',
                banner: 'double_elixir',
            });
        }

        if (this.timeRemaining <= 0) {
            if (this.phase === 'playing') {
                if (this.player.crowns !== this.enemy.crowns) {
                    this.finishMatch(
                        this.player.crowns > this.enemy.crowns
                            ? 'player'
                            : 'enemy',
                        'Victoire aux couronnes à la fin du temps réglementaire !'
                    );
                    return;
                }
                this.phase = 'sudden_death';
                this.doubleElixir = true;
                this.timeRemaining = CLASH_RULES.suddenDeathSeconds;
                this.pendingEvents.push({
                    type: 'phase_banner',
                    banner: 'sudden_death',
                });
            } else if (this.phase === 'sudden_death') {
                const minPlayerRatio = this.getLowestAliveTowerRatio('player');
                const minEnemyRatio = this.getLowestAliveTowerRatio('enemy');
                if (Math.abs(minPlayerRatio - minEnemyRatio) < 0.001) {
                    this.finishMatch(
                        'draw',
                        'Égalité parfaite à l’issue de la Mort Subite !'
                    );
                } else {
                    this.finishMatch(
                        minPlayerRatio > minEnemyRatio ? 'player' : 'enemy',
                        'Victoire au départage (PV restants des tours) !'
                    );
                }
                return;
            }
        }

        // 2. Régénération d'Élixir
        const baseRate = this.doubleElixir
            ? CLASH_RULES.elixirPerSecondDouble
            : CLASH_RULES.elixirPerSecondNormal;
        const botMult = CLASH_BOT_LEVELS[this.difficulty].elixirRateMult;

        this.player.elixir = Math.min(
            CLASH_RULES.maxElixir,
            this.player.elixir + baseRate * dt
        );
        this.enemy.elixir = Math.min(
            CLASH_RULES.maxElixir,
            this.enemy.elixir + baseRate * botMult * dt
        );

        // 3. Bot IA
        this.updateBotAI(dt);

        // 4. Unités & Pouvoirs Marvel
        this.updateUnits(dt);

        // 5. Tours
        this.updateTowers(dt);

        // 6. Projectiles (dont ricochet Bouclier Captain America)
        this.updateProjectiles(dt);

        // 7. Nettoyage
        this.cleanupDeadEntities();
    }

    private getLowestAliveTowerRatio(side: ClashSide): number {
        let minRatio = 1;
        for (const t of this.towers) {
            if (t.side === side && !t.destroyed) {
                minRatio = Math.min(minRatio, t.hp / t.maxHp);
            }
        }
        return minRatio;
    }

    private updateBotAI(dt: number): void {
        this.botDecisionTimer -= dt;
        if (this.botDecisionTimer > 0) return;

        const cfg = CLASH_BOT_LEVELS[this.difficulty];
        this.botDecisionTimer =
            cfg.decisionMinSec +
            Math.random() * (cfg.decisionMaxSec - cfg.decisionMinSec);

        let leftThreat = 0;
        let rightThreat = 0;
        let frontLeftThreatUnit: ClashUnitEntity | null = null;
        let frontRightThreatUnit: ClashUnitEntity | null = null;

        for (const u of this.units) {
            if (!u.alive || u.side !== 'player') continue;
            const dangerWeight = u.z < 2.5 ? (4.5 - u.z) * 0.25 : 0.3;
            const score = (u.hp * 0.42 + u.stats.damage * 3.4) * dangerWeight;
            if (u.lane === 'left') {
                leftThreat += score;
                if (!frontLeftThreatUnit || u.z < frontLeftThreatUnit.z) {
                    frontLeftThreatUnit = u;
                }
            } else {
                rightThreat += score;
                if (!frontRightThreatUnit || u.z < frontRightThreatUnit.z) {
                    frontRightThreatUnit = u;
                }
            }
        }

        const affordableIndices: number[] = [];
        this.enemy.hand.forEach((st, idx) => {
            if (st.cost <= this.enemy.elixir) affordableIndices.push(idx);
        });
        if (affordableIndices.length === 0) return;

        const threatenedLane: ClashLane | null =
            leftThreat > 220 || rightThreat > 220
                ? leftThreat >= rightThreat
                    ? 'left'
                    : 'right'
                : null;

        if (threatenedLane && Math.random() < cfg.defenseSmartness) {
            const threatUnit =
                threatenedLane === 'left'
                    ? frontLeftThreatUnit
                    : frontRightThreatUnit;
            const chosenIdx = this.pickBotCardIndex(affordableIndices, 'defend');
            const chosen = this.enemy.hand[chosenIdx];
            const laneX =
                threatenedLane === 'left'
                    ? CLASH_ARENA.leftLaneX
                    : CLASH_ARENA.rightLaneX;

            let spawnZ = -6.4;
            if (chosen.power.spawnDamage && threatUnit && threatUnit.z < -1.8) {
                // Poser Hulk/Thanos/Thor/Electro directement sur la menace !
                spawnZ = Math.max(-10.5, Math.min(-2.1, threatUnit.z));
            } else if (chosen.role === 'mage') {
                spawnZ = -10.5;
            } else if (threatUnit) {
                spawnZ = Math.max(-10.5, Math.min(-2.4, threatUnit.z - 2.0));
            }
            const jitterX = (Math.random() - 0.5) * 1.2;
            this.spawnFromHand(
                this.enemy,
                chosenIdx,
                Math.max(-7.8, Math.min(7.8, laneX + jitterX)),
                spawnZ
            );
            this.lastBotPushLane =
                threatenedLane === 'left' ? 'right' : 'left';
            return;
        }

        const shouldPush =
            this.enemy.elixir >= 7.8 ||
            (this.enemy.elixir >= 5.2 && Math.random() < cfg.pushAggression);

        if (!shouldPush) return;

        let pushLane: ClashLane;
        if (threatenedLane) {
            pushLane = threatenedLane === 'left' ? 'right' : 'left';
        } else {
            const pLeft = this.towers.find(
                (t) => t.side === 'player' && t.kind === 'left'
            );
            const pRight = this.towers.find(
                (t) => t.side === 'player' && t.kind === 'right'
            );
            if (pLeft && pRight && !pLeft.destroyed && !pRight.destroyed) {
                if (pLeft.hp < pRight.hp - 250) pushLane = 'left';
                else if (pRight.hp < pLeft.hp - 250) pushLane = 'right';
                else pushLane = this.lastBotPushLane === 'left' ? 'right' : 'left';
            } else {
                pushLane = this.lastBotPushLane === 'left' ? 'right' : 'left';
            }
        }
        this.lastBotPushLane = pushLane;

        const chosenIdx = this.pickBotCardIndex(affordableIndices, 'push');
        const chosen = this.enemy.hand[chosenIdx];
        const laneX =
            pushLane === 'left'
                ? CLASH_ARENA.leftLaneX
                : CLASH_ARENA.rightLaneX;

        const spawnZ =
            chosen.role === 'rush'
                ? -2.5
                : chosen.role === 'tank'
                  ? -4.8
                  : -6.8;
        const jitterX = (Math.random() - 0.5) * 1.3;
        this.spawnFromHand(
            this.enemy,
            chosenIdx,
            Math.max(-7.8, Math.min(7.8, laneX + jitterX)),
            spawnZ
        );
    }

    private pickBotCardIndex(
        indices: number[],
        intent: 'defend' | 'push'
    ): number {
        if (this.difficulty === 'recruit') {
            return indices[Math.floor(Math.random() * indices.length)];
        }
        let bestIdx = indices[0];
        let bestScore = -Infinity;
        for (const idx of indices) {
            const st = this.enemy.hand[idx];
            let score = st.cost * 1.15 + Math.random() * 1.8;
            if (intent === 'defend') {
                if (st.power.chainTargets || st.power.beamRampMaxMult) score += 4.5;
                if (st.role === 'duelist' || st.role === 'mage') score += 3.5;
                if (st.power.spawnDamage) score += 4.2;
            } else {
                if (st.role === 'tank' || st.power.leapMaxRange) score += 4.4;
                if (st.role === 'rush' || st.power.chargeDelaySec) score += 3.8;
            }
            if (score > bestScore) {
                bestScore = score;
                bestIdx = idx;
            }
        }
        return bestIdx;
    }

    private updateUnits(dt: number): void {
        const aggroRadius = 5.4;

        for (const u of this.units) {
            if (!u.alive) continue;

            // Décroissance des timers visuels & statuts
            if (u.attackAnim > 0) u.attackAnim = Math.max(0, u.attackAnim - dt * 3.8);
            if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt * 4.5);
            if (u.spawnAnim > 0) u.spawnAnim = Math.max(0, u.spawnAnim - dt * 3.0);
            if (u.leapCooldown > 0) u.leapCooldown = Math.max(0, u.leapCooldown - dt);
            u.knockX *= Math.pow(0.06, dt);
            u.knockZ *= Math.pow(0.06, dt);

            if (u.slowTimer > 0) {
                u.slowTimer = Math.max(0, u.slowTimer - dt);
                if (u.slowTimer <= 0) u.slowFactor = 1;
            }

            // Régénération passive (Wolverine, Deadpool)
            if (u.stats.power.regenPerSec && u.hp < u.maxHp) {
                u.hp = Math.min(u.maxHp, u.hp + u.stats.power.regenPerSec * dt);
                u.regenVfxAccum += dt;
                if (u.regenVfxAccum >= 0.75) {
                    u.regenVfxAccum = 0;
                    this.pendingEvents.push({ type: 'unit_heal', x: u.x, z: u.z });
                }
            }

            // Si en plein saut parabolique (Hulk / Venom / Spider-Man)
            if (u.isLeaping) {
                u.beamActive = false;
                u.leapProgress += dt / u.leapDuration;
                const p = Math.min(1, u.leapProgress);
                u.x = u.leapStartX + (u.leapTargetX - u.leapStartX) * p;
                u.z = u.leapStartZ + (u.leapTargetZ - u.leapStartZ) * p;
                u.isMoving = true;

                if (p >= 1) {
                    u.isLeaping = false;
                    u.leapProgress = 0;
                    u.leapCooldown = 2.6;
                    u.attackCooldown = u.stats.attackInterval * 0.75;
                    u.attackAnim = 1.0;

                    const pwr = u.stats.power;
                    const dmg = Math.round(
                        u.stats.damage * (pwr.leapDamageMult ?? 1.5)
                    );
                    const splash = pwr.leapSplashRadius ?? Math.max(1.5, u.stats.splashRadius);

                    this.pendingEvents.push({
                        type: 'leap_slam',
                        x: u.x,
                        z: u.z,
                        radius: splash,
                        colorHex: pwr.vfxColor,
                        heavy: pwr.id === 'gamma_leap',
                    });

                    this.applyAreaDamage(
                        u,
                        u.x,
                        u.z,
                        dmg,
                        splash,
                        pwr.vfxColor,
                        pwr.knockbackMult ?? 1.8,
                        pwr.stunSec ?? 0,
                        pwr.slowSec ?? 0,
                        pwr.slowFactor ?? 1,
                        true
                    );
                }
                continue;
            }

            // Étourdissement (Thor, Electro, Thanos)
            if (u.stunTimer > 0) {
                u.stunTimer = Math.max(0, u.stunTimer - dt);
                u.isMoving = false;
                u.isCharging = false;
                u.moveRunTime = 0;
                u.beamActive = false;
                u.beamLockTime = 0;
                u.beamTargetKey = null;
                continue;
            }

            const speedMult = u.slowTimer > 0 ? u.slowFactor : 1;
            if (u.attackCooldown > 0) {
                u.attackCooldown = Math.max(0, u.attackCooldown - dt * speedMult);
            }

            const enemySide: ClashSide = u.side === 'player' ? 'enemy' : 'player';

            // 1. Recherche de cible
            let targetUnit: ClashUnitEntity | null = null;
            let bestUnitDist = Infinity;

            if (!u.stats.targetBuildingsPriority) {
                for (const other of this.units) {
                    if (!other.alive || other.side !== enemySide || other.isLeaping) {
                        continue;
                    }
                    const d = dist2D(u.x, u.z, other.x, other.z);
                    const detectRange = Math.max(
                        aggroRadius,
                        u.stats.range + 0.8,
                        u.stats.power.leapMaxRange ?? 0
                    );
                    if (d <= detectRange && d < bestUnitDist) {
                        bestUnitDist = d;
                        targetUnit = other;
                    }
                }
            }

            let targetTower: ClashTowerEntity | null = null;
            if (!targetUnit) {
                const laneTower = this.towers.find(
                    (t) =>
                        t.side === enemySide &&
                        t.kind === u.lane &&
                        !t.destroyed
                );
                const qgTower = this.towers.find(
                    (t) =>
                        t.side === enemySide && t.kind === 'qg' && !t.destroyed
                );
                targetTower =
                    laneTower ||
                    qgTower ||
                    this.towers.find(
                        (t) => t.side === enemySide && !t.destroyed
                    ) ||
                    null;
            }

            const targetX = targetUnit ? targetUnit.x : targetTower?.x ?? u.x;
            const targetZ = targetUnit ? targetUnit.z : targetTower?.z ?? u.z;
            const targetDist = dist2D(u.x, u.z, targetX, targetZ);

            // 2. Déclenchement du Bond (Hulk Méga Chevalier, Venom, Spider-Man)
            const pwr = u.stats.power;
            if (
                pwr.leapMinRange &&
                pwr.leapMaxRange &&
                u.leapCooldown <= 0 &&
                (targetUnit || targetTower) &&
                targetDist >= pwr.leapMinRange &&
                targetDist <= pwr.leapMaxRange
            ) {
                u.isLeaping = true;
                u.leapProgress = 0;
                u.leapDuration = pwr.id === 'gamma_leap' ? 0.62 : 0.44;
                u.leapStartX = u.x;
                u.leapStartZ = u.z;
                // Atterrir juste devant la tour si c'est une tour
                if (targetTower) {
                    const ang = Math.atan2(u.z - targetTower.z, u.x - targetTower.x);
                    u.leapTargetX = targetTower.x + Math.cos(ang) * (targetTower.radius + 0.45);
                    u.leapTargetZ = targetTower.z + Math.sin(ang) * (targetTower.radius + 0.45);
                } else {
                    u.leapTargetX = targetX;
                    u.leapTargetZ = targetZ;
                }
                u.facingAngle = Math.atan2(
                    u.leapTargetX - u.x,
                    u.leapTargetZ - u.z
                );
                u.beamActive = false;
                continue;
            }

            // 3. Portée d'attaque
            const effectiveRange = targetUnit
                ? u.stats.range + targetUnit.stats.hitRadius * 0.65
                : targetTower
                  ? u.stats.range + targetTower.radius
                  : u.stats.range;

            if ((targetUnit || targetTower) && targetDist <= effectiveRange) {
                u.isMoving = false;
                u.moveRunTime = 0;
                u.facingAngle = Math.atan2(targetX - u.x, targetZ - u.z);

                // Gestion du rayon continu à surchauffe (Iron Man / Ultron)
                if (pwr.beamRampMaxMult) {
                    const key = targetUnit
                        ? `u:${targetUnit.id}`
                        : `t:${targetTower!.id}`;
                    if (u.beamTargetKey === key) {
                        u.beamLockTime = Math.min(3.2, u.beamLockTime + dt);
                    } else {
                        u.beamTargetKey = key;
                        u.beamLockTime = 0;
                    }
                    u.beamActive = true;
                    u.beamTargetX = targetX;
                    u.beamTargetZ = targetZ;
                }

                if (u.attackCooldown <= 0) {
                    this.performUnitAttack(u, targetUnit, targetTower);
                }
                continue;
            }

            // Hors de portée -> couper le rayon continu
            u.beamActive = false;
            u.beamTargetKey = null;
            u.beamLockTime = 0;

            // 4. Déplacement & Ponts (ne marche pas dans la rivière)
            let destX = targetUnit
                ? targetUnit.x
                : targetTower
                  ? targetTower.x
                  : u.lane === 'left'
                    ? CLASH_ARENA.leftLaneX
                    : CLASH_ARENA.rightLaneX;
            let destZ = targetUnit
                ? targetUnit.z
                : targetTower
                  ? targetTower.z
                  : u.side === 'player'
                    ? -CLASH_ARENA.flankTowerZ
                    : CLASH_ARENA.flankTowerZ;

            const needsBridge =
                (u.z > CLASH_ARENA.riverHalfDepth &&
                    destZ < -CLASH_ARENA.riverHalfDepth) ||
                (u.z < -CLASH_ARENA.riverHalfDepth &&
                    destZ > CLASH_ARENA.riverHalfDepth);

            if (needsBridge) {
                const bridgeX =
                    u.lane === 'left'
                        ? CLASH_ARENA.leftLaneX
                        : CLASH_ARENA.rightLaneX;
                if (Math.abs(u.x - bridgeX) > CLASH_ARENA.bridgeHalfWidth * 0.72) {
                    destX = bridgeX;
                    destZ =
                        u.z > 0
                            ? CLASH_ARENA.riverHalfDepth + 0.65
                            : -CLASH_ARENA.riverHalfDepth - 0.65;
                } else {
                    destX = bridgeX;
                    destZ =
                        u.z > 0
                            ? -CLASH_ARENA.riverHalfDepth - 1.2
                            : CLASH_ARENA.riverHalfDepth + 1.2;
                }
            }

            // Montée en Charge (Black Panther, Juggernaut)
            if (pwr.chargeDelaySec && speedMult >= 0.8) {
                u.moveRunTime += dt;
                if (u.moveRunTime >= pwr.chargeDelaySec) {
                    u.isCharging = true;
                }
            }

            const chargeBoost =
                u.isCharging && pwr.chargeSpeedMult ? pwr.chargeSpeedMult : 1;

            const dx = destX - u.x;
            const dz = destZ - u.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 0.05) {
                const effSpeed = u.stats.moveSpeed * speedMult * chargeBoost;
                const stepDist = Math.min(dist, effSpeed * dt);
                u.x += (dx / dist) * stepDist;
                u.z += (dz / dist) * stepDist;
                u.facingAngle = Math.atan2(dx, dz);
                u.walkPhase += dt * (effSpeed * 3.4);
                u.isMoving = true;
            } else {
                u.isMoving = false;
            }
        }

        // Séparation douce entre unités au sol
        for (let i = 0; i < this.units.length; i++) {
            const a = this.units[i];
            if (!a.alive || a.isLeaping) continue;
            for (let j = i + 1; j < this.units.length; j++) {
                const b = this.units[j];
                if (!b.alive || b.isLeaping) continue;
                const dx = b.x - a.x;
                const dz = b.z - a.z;
                const d = Math.hypot(dx, dz);
                const minSep = (a.stats.hitRadius + b.stats.hitRadius) * 0.92;
                if (d > 0.001 && d < minSep) {
                    const push = ((minSep - d) / minSep) * 2.2 * dt;
                    const nx = dx / d;
                    const nz = dz / d;
                    a.x -= nx * push;
                    a.z -= nz * push;
                    b.x += nx * push;
                    b.z += nz * push;
                }
            }
            a.x = Math.max(
                -CLASH_ARENA.halfWidth + 0.6,
                Math.min(CLASH_ARENA.halfWidth - 0.6, a.x)
            );
            a.z = Math.max(
                -CLASH_ARENA.halfLength + 0.8,
                Math.min(CLASH_ARENA.halfLength - 0.8, a.z)
            );
        }
    }

    private performUnitAttack(
        attacker: ClashUnitEntity,
        targetUnit: ClashUnitEntity | null,
        targetTower: ClashTowerEntity | null
    ): void {
        attacker.attackCooldown = attacker.stats.attackInterval;
        attacker.attackAnim = 1.0;

        const pwr = attacker.stats.power;
        const enemySide: ClashSide =
            attacker.side === 'player' ? 'enemy' : 'player';
        const tx = targetUnit ? targetUnit.x : targetTower!.x;
        const tz = targetUnit ? targetUnit.z : targetTower!.z;

        // 1. Pouvoir Éclairs en Chaîne (Thor / Electro — style Sorcier Électrique)
        if (pwr.chainTargets && pwr.chainTargets > 0) {
            this.pendingEvents.push({ type: 'projectile_fired', isTower: false });
            const hitUnits: ClashUnitEntity[] = [];

            if (targetUnit && targetUnit.alive) {
                hitUnits.push(targetUnit);
            }
            // Trouver une 2e unité ennemie à portée
            const nearbyUnits = this.units
                .filter(
                    (o) =>
                        o.alive &&
                        o.side === enemySide &&
                        !o.isLeaping &&
                        o.id !== targetUnit?.id &&
                        dist2D(attacker.x, attacker.z, o.x, o.z) <=
                            attacker.stats.range + 1.4
                )
                .sort(
                    (a, b) =>
                        dist2D(attacker.x, attacker.z, a.x, a.z) -
                        dist2D(attacker.x, attacker.z, b.x, b.z)
                );

            for (const extra of nearbyUnits) {
                if (hitUnits.length >= pwr.chainTargets) break;
                hitUnits.push(extra);
            }

            if (hitUnits.length > 0) {
                for (const uHit of hitUnits) {
                    this.pendingEvents.push({
                        type: 'lightning_arc',
                        fromX: attacker.x,
                        fromZ: attacker.z,
                        toX: uHit.x,
                        toZ: uHit.z,
                        colorHex: pwr.vfxColor,
                    });
                    this.hurtUnit(
                        attacker.side,
                        uHit,
                        attacker.stats.damage,
                        attacker.x,
                        attacker.z,
                        1.0,
                        pwr.stunSec ?? 0.4,
                        0,
                        1
                    );
                    this.pendingEvents.push({
                        type: 'unit_hit',
                        x: uHit.x,
                        z: uHit.z,
                        damage: attacker.stats.damage,
                        colorHex: pwr.vfxColor,
                        splashRadius: 0,
                    });
                }
            } else if (targetTower && !targetTower.destroyed) {
                this.pendingEvents.push({
                    type: 'lightning_arc',
                    fromX: attacker.x,
                    fromZ: attacker.z,
                    toX: targetTower.x,
                    toZ: targetTower.z,
                    colorHex: pwr.vfxColor,
                });
                this.hurtTower(attacker.side, targetTower, attacker.stats.damage);
                this.pendingEvents.push({
                    type: 'unit_hit',
                    x: targetTower.x,
                    z: targetTower.z,
                    damage: attacker.stats.damage,
                    colorHex: pwr.vfxColor,
                    splashRadius: 0,
                });
            }
            return;
        }

        // 2. Pouvoir Rayon Continu à Surchauffe (Iron Man Unibeam / Ultron Encephalo)
        if (pwr.beamRampMaxMult) {
            const rampProgress = Math.min(1, attacker.beamLockTime / 3.0);
            const mult = 1 + (pwr.beamRampMaxMult - 1) * rampProgress;
            const dmg = Math.round(attacker.stats.damage * mult);
            if (targetUnit && targetUnit.alive) {
                this.hurtUnit(
                    attacker.side,
                    targetUnit,
                    dmg,
                    attacker.x,
                    attacker.z,
                    0.4,
                    0,
                    0,
                    1
                );
            } else if (targetTower && !targetTower.destroyed) {
                this.hurtTower(attacker.side, targetTower, dmg);
            }
            this.pendingEvents.push({
                type: 'unit_hit',
                x: tx,
                z: tz,
                damage: dmg,
                colorHex: pwr.vfxColor,
                splashRadius: 0,
                isCrit: rampProgress > 0.75,
            });
            return;
        }

        // 3. Projectile classique ou Bouclier ricochet (Captain America, Strange, Scarlet Witch, Phoenix, etc.)
        if (attacker.stats.projectileSpeed > 0) {
            this.pendingEvents.push({ type: 'projectile_fired', isTower: false });
            this.projectiles.push({
                id: this.nextEntityId++,
                side: attacker.side,
                x: attacker.x,
                y: 1.45,
                z: attacker.z,
                startX: attacker.x,
                startZ: attacker.z,
                targetX: tx,
                targetZ: tz,
                targetUnitId: targetUnit ? targetUnit.id : null,
                targetTowerId: targetTower ? targetTower.id : null,
                speed: attacker.stats.projectileSpeed,
                damage: attacker.stats.damage,
                splashRadius: attacker.stats.splashRadius,
                colorHex: pwr.vfxColor,
                isTowerShot: false,
                isShieldThrow: pwr.id === 'vibranium_shield',
                remainingBounces: pwr.bounceTargets ? pwr.bounceTargets - 1 : 0,
                hitUnitIds: [],
                knockbackMult: pwr.knockbackMult ?? 1,
                slowSec: pwr.slowSec ?? 0,
                slowFactor: pwr.slowFactor ?? 1,
                alive: true,
            });
            return;
        }

        // 4. Mêlée (avec gestion Charge ×2, Vol de vie, Zone 360°, Slow/Stun)
        const isChargeHit = attacker.isCharging && Boolean(pwr.chargeDamageMult);
        const finalDamage = isChargeHit
            ? Math.round(attacker.stats.damage * (pwr.chargeDamageMult ?? 2))
            : attacker.stats.damage;

        if (isChargeHit) {
            attacker.isCharging = false;
            attacker.moveRunTime = 0;
        }

        this.pendingEvents.push({
            type: 'unit_melee_swing',
            x: (attacker.x + tx) * 0.5,
            z: (attacker.z + tz) * 0.5,
            angle: attacker.facingAngle,
            colorHex: pwr.vfxColor,
            heavy:
                isChargeHit ||
                attacker.stats.role === 'tank' ||
                attacker.stats.splashRadius > 0,
        });

        if (attacker.stats.splashRadius > 0) {
            this.applyAreaDamage(
                attacker,
                tx,
                tz,
                finalDamage,
                attacker.stats.splashRadius,
                pwr.vfxColor,
                pwr.knockbackMult ?? 1,
                pwr.stunSec ?? 0,
                pwr.slowSec ?? 0,
                pwr.slowFactor ?? 1,
                isChargeHit
            );
        } else {
            if (targetUnit && targetUnit.alive) {
                this.hurtUnit(
                    attacker.side,
                    targetUnit,
                    finalDamage,
                    attacker.x,
                    attacker.z,
                    pwr.knockbackMult ?? 1,
                    pwr.stunSec ?? 0,
                    pwr.slowSec ?? 0,
                    pwr.slowFactor ?? 1
                );
            } else if (targetTower && !targetTower.destroyed) {
                this.hurtTower(attacker.side, targetTower, finalDamage);
            }
            if (pwr.lifestealPct) {
                attacker.hp = Math.min(
                    attacker.maxHp,
                    attacker.hp + finalDamage * pwr.lifestealPct
                );
            }
            this.pendingEvents.push({
                type: 'unit_hit',
                x: tx,
                z: tz,
                damage: finalDamage,
                colorHex: pwr.vfxColor,
                splashRadius: isChargeHit ? 1.8 : 0,
                isCrit: isChargeHit,
            });
        }
    }

    private applyAreaDamage(
        attacker: ClashUnitEntity,
        impactX: number,
        impactZ: number,
        damage: number,
        splashRadius: number,
        colorHex: string,
        knockbackMult: number,
        stunSec: number,
        slowSec: number,
        slowFactor: number,
        isCrit: boolean
    ): void {
        const enemySide: ClashSide =
            attacker.side === 'player' ? 'enemy' : 'player';
        let totalDealt = 0;

        for (const u of this.units) {
            if (
                u.alive &&
                u.side === enemySide &&
                !u.isLeaping &&
                dist2D(impactX, impactZ, u.x, u.z) <=
                    splashRadius + u.stats.hitRadius
            ) {
                this.hurtUnit(
                    attacker.side,
                    u,
                    damage,
                    attacker.x,
                    attacker.z,
                    knockbackMult,
                    stunSec,
                    slowSec,
                    slowFactor
                );
                totalDealt += damage;
            }
        }
        for (const t of this.towers) {
            if (
                !t.destroyed &&
                t.side === enemySide &&
                dist2D(impactX, impactZ, t.x, t.z) <= splashRadius + t.radius
            ) {
                this.hurtTower(attacker.side, t, damage);
                totalDealt += damage;
            }
        }

        if (attacker.stats.power.lifestealPct && totalDealt > 0) {
            attacker.hp = Math.min(
                attacker.maxHp,
                attacker.hp + Math.min(damage, totalDealt) * attacker.stats.power.lifestealPct
            );
        }

        this.pendingEvents.push({
            type: 'unit_hit',
            x: impactX,
            z: impactZ,
            damage,
            colorHex,
            splashRadius,
            isCrit,
        });
    }

    private updateTowers(dt: number): void {
        for (const t of this.towers) {
            if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt * 4.2);
            if (t.fireFlash > 0) t.fireFlash = Math.max(0, t.fireFlash - dt * 5.0);
            if (t.destroyed || !t.active) continue;

            if (t.attackCooldown > 0) {
                t.attackCooldown = Math.max(0, t.attackCooldown - dt);
                continue;
            }

            const enemySide: ClashSide = t.side === 'player' ? 'enemy' : 'player';
            let closest: ClashUnitEntity | null = null;
            let bestDist = Infinity;

            for (const u of this.units) {
                if (!u.alive || u.side !== enemySide || u.isLeaping) continue;
                const d = dist2D(t.x, t.z, u.x, u.z);
                if (d <= t.range && d < bestDist) {
                    bestDist = d;
                    closest = u;
                }
            }

            if (closest) {
                t.attackCooldown = t.attackInterval;
                t.fireFlash = 1.0;
                this.pendingEvents.push({
                    type: 'projectile_fired',
                    isTower: true,
                });
                this.projectiles.push({
                    id: this.nextEntityId++,
                    side: t.side,
                    x: t.x,
                    y: t.kind === 'qg' ? 4.2 : 3.2,
                    z: t.z,
                    startX: t.x,
                    startZ: t.z,
                    targetX: closest.x,
                    targetZ: closest.z,
                    targetUnitId: closest.id,
                    targetTowerId: null,
                    speed: 20,
                    damage: t.damage,
                    splashRadius: 0,
                    colorHex: t.side === 'player' ? '#38bdf8' : '#ec1d24',
                    isTowerShot: true,
                    isShieldThrow: false,
                    remainingBounces: 0,
                    hitUnitIds: [],
                    knockbackMult: 0.7,
                    slowSec: 0,
                    slowFactor: 1,
                    alive: true,
                });
            }
        }
    }

    private updateProjectiles(dt: number): void {
        for (const p of this.projectiles) {
            if (!p.alive) continue;

            let targetUnit: ClashUnitEntity | null = null;
            let targetTower: ClashTowerEntity | null = null;

            if (p.targetUnitId !== null) {
                targetUnit =
                    this.units.find(
                        (u) => u.id === p.targetUnitId && u.alive
                    ) || null;
                if (targetUnit) {
                    p.targetX = targetUnit.x;
                    p.targetZ = targetUnit.z;
                }
            } else if (p.targetTowerId !== null) {
                targetTower =
                    this.towers.find(
                        (t) => t.id === p.targetTowerId && !t.destroyed
                    ) || null;
                if (targetTower) {
                    p.targetX = targetTower.x;
                    p.targetZ = targetTower.z;
                }
            }

            const dx = p.targetX - p.x;
            const dz = p.targetZ - p.z;
            const dist = Math.hypot(dx, dz);
            const move = p.speed * dt;

            if (dist <= move + 0.38) {
                const enemySide: ClashSide =
                    p.side === 'player' ? 'enemy' : 'player';

                if (p.splashRadius > 0) {
                    for (const u of this.units) {
                        if (
                            u.alive &&
                            u.side === enemySide &&
                            dist2D(p.targetX, p.targetZ, u.x, u.z) <=
                                p.splashRadius + u.stats.hitRadius
                        ) {
                            this.hurtUnit(
                                p.side,
                                u,
                                p.damage,
                                p.startX,
                                p.startZ,
                                p.knockbackMult,
                                0,
                                p.slowSec,
                                p.slowFactor
                            );
                        }
                    }
                    for (const t of this.towers) {
                        if (
                            !t.destroyed &&
                            t.side === enemySide &&
                            dist2D(p.targetX, p.targetZ, t.x, t.z) <=
                                p.splashRadius + t.radius
                        ) {
                            this.hurtTower(p.side, t, p.damage);
                        }
                    }
                } else if (targetUnit && targetUnit.alive) {
                    this.hurtUnit(
                        p.side,
                        targetUnit,
                        p.damage,
                        p.startX,
                        p.startZ,
                        p.knockbackMult,
                        0,
                        p.slowSec,
                        p.slowFactor
                    );
                    p.hitUnitIds.push(targetUnit.id);
                } else if (targetTower && !targetTower.destroyed) {
                    this.hurtTower(p.side, targetTower, p.damage);
                }

                this.pendingEvents.push({
                    type: 'unit_hit',
                    x: p.targetX,
                    z: p.targetZ,
                    damage: Math.round(p.damage),
                    colorHex: p.colorHex,
                    splashRadius: p.splashRadius,
                });

                // Ricochet du Bouclier de Captain America !
                if (p.remainingBounces > 0) {
                    const nextTarget = this.units.find(
                        (u) =>
                            u.alive &&
                            u.side === enemySide &&
                            !p.hitUnitIds.includes(u.id) &&
                            dist2D(p.targetX, p.targetZ, u.x, u.z) <= 4.8
                    );
                    if (nextTarget) {
                        p.remainingBounces -= 1;
                        p.startX = p.targetX;
                        p.startZ = p.targetZ;
                        p.x = p.targetX;
                        p.z = p.targetZ;
                        p.targetUnitId = nextTarget.id;
                        p.targetTowerId = null;
                        p.targetX = nextTarget.x;
                        p.targetZ = nextTarget.z;
                        continue;
                    }
                }

                p.alive = false;
            } else {
                p.x += (dx / dist) * move;
                p.z += (dz / dist) * move;
                const targetY = targetTower ? 2.2 : 1.15;
                p.y += (targetY - p.y) * Math.min(1, dt * 6);
            }
        }
    }

    private hurtUnit(
        attackerSide: ClashSide,
        u: ClashUnitEntity,
        dmg: number,
        fromX: number,
        fromZ: number,
        knockbackMult: number,
        stunSec: number,
        slowSec: number,
        slowFactor: number
    ): void {
        if (!u.alive) return;
        const actor = attackerSide === 'player' ? this.player : this.enemy;
        actor.totalDamageDealt += dmg;
        u.hitFlash = 1.0;

        // Bouclier absorbant (Captain America, Doctor Doom) : encaisse le coup jusqu'à se briser
        if (u.shieldHp > 0) {
            u.shieldHp = Math.max(0, u.shieldHp - dmg);
        } else {
            u.hp = Math.max(0, u.hp - dmg);
        }

        if (stunSec > 0) {
            u.stunTimer = Math.max(u.stunTimer, stunSec);
        }
        if (slowSec > 0 && slowFactor < 1) {
            u.slowTimer = Math.max(u.slowTimer, slowSec);
            u.slowFactor = Math.min(u.slowFactor, slowFactor);
        }

        const dx = u.x - fromX;
        const dz = u.z - fromZ;
        const d = Math.hypot(dx, dz) || 1;
        const resist = u.stats.role === 'tank' ? 0.14 : 0.3;
        u.knockX += (dx / d) * resist * knockbackMult;
        u.knockZ += (dz / d) * resist * knockbackMult;

        if (u.hp <= 0) {
            u.alive = false;
            this.pendingEvents.push({
                type: 'unit_ko',
                x: u.x,
                z: u.z,
                colorHex: u.stats.power.vfxColor,
                side: u.side,
            });

            // Explosion Nova au KO (Phoenix!)
            if (
                u.stats.power.deathNovaDamage &&
                u.stats.power.deathNovaRadius
            ) {
                const novaR = u.stats.power.deathNovaRadius;
                const novaD = u.stats.power.deathNovaDamage;
                const oppSide: ClashSide =
                    u.side === 'player' ? 'enemy' : 'player';
                this.pendingEvents.push({
                    type: 'death_nova',
                    x: u.x,
                    z: u.z,
                    radius: novaR,
                    colorHex: u.stats.power.vfxColor,
                });
                for (const other of this.units) {
                    if (
                        other.alive &&
                        other.side === oppSide &&
                        dist2D(u.x, u.z, other.x, other.z) <=
                            novaR + other.stats.hitRadius
                    ) {
                        this.hurtUnit(
                            u.side,
                            other,
                            novaD,
                            u.x,
                            u.z,
                            1.8,
                            0,
                            0,
                            1
                        );
                    }
                }
                for (const t of this.towers) {
                    if (
                        !t.destroyed &&
                        t.side === oppSide &&
                        dist2D(u.x, u.z, t.x, t.z) <= novaR + t.radius
                    ) {
                        this.hurtTower(u.side, t, Math.round(novaD * 0.6));
                    }
                }
            }
        }
    }

    private hurtTower(
        attackerSide: ClashSide,
        t: ClashTowerEntity,
        dmg: number
    ): void {
        if (t.destroyed) return;
        const actor = attackerSide === 'player' ? this.player : this.enemy;
        t.hp = Math.max(0, t.hp - dmg);
        t.hitFlash = 1.0;
        if (t.kind === 'qg') t.active = true;
        actor.totalDamageDealt += dmg;

        if (t.hp <= 0) {
            t.destroyed = true;
            t.active = false;
            this.onTowerDestroyed(t);
        }
    }

    private onTowerDestroyed(tower: ClashTowerEntity): void {
        const scorer = tower.side === 'enemy' ? this.player : this.enemy;

        this.pendingEvents.push({
            type: 'tower_destroyed',
            x: tower.x,
            z: tower.z,
            side: tower.side,
            kind: tower.kind,
        });

        if (tower.kind !== 'qg') {
            const qg = this.towers.find(
                (t) => t.side === tower.side && t.kind === 'qg'
            );
            if (qg && !qg.destroyed) qg.active = true;
            scorer.crowns = Math.min(3, scorer.crowns + 1);
        } else {
            scorer.crowns = 3;
            this.finishMatch(
                scorer.side,
                scorer.side === 'player'
                    ? 'Citadelle ennemie détruite — Victoire 3 Couronnes !'
                    : 'Ta Tour Avengers a été détruite !'
            );
            return;
        }

        if (this.phase === 'sudden_death') {
            this.finishMatch(
                scorer.side,
                scorer.side === 'player'
                    ? 'Tour détruite en Mort Subite — Victoire !'
                    : 'Tour perdue en Mort Subite — Défaite !'
            );
        }
    }

    private finishMatch(winner: ClashSide | 'draw', reason: string): void {
        this.phase = 'finished';
        this.winner = winner;
        this.winReason = reason;
    }

    private cleanupDeadEntities(): void {
        if (this.units.some((u) => !u.alive)) {
            this.units = this.units.filter((u) => u.alive);
        }
        if (this.projectiles.some((p) => !p.alive)) {
            this.projectiles = this.projectiles.filter((p) => p.alive);
        }
    }

    public getHudSnapshot(): ClashHudSnapshot {
        return {
            phase: this.phase,
            timeRemaining: this.timeRemaining,
            doubleElixir: this.doubleElixir,
            winner: this.winner,
            winReason: this.winReason,
            playerElixir: this.player.elixir,
            playerCrowns: this.player.crowns,
            enemyCrowns: this.enemy.crowns,
            playerHand: [...this.player.hand],
            playerNextCard: this.player.queue[0] ?? null,
            playerLeftPocketOpen: this.isEnemyFlankDestroyed('left'),
            playerRightPocketOpen: this.isEnemyFlankDestroyed('right'),
            playerUnitsDeployed: this.player.unitsDeployed,
            enemyUnitsDeployed: this.enemy.unitsDeployed,
            playerDamageDealt: Math.round(this.player.totalDamageDealt),
            enemyDamageDealt: Math.round(this.enemy.totalDamageDealt),
            paused: this.paused,
        };
    }
}
