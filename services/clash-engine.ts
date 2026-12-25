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
    bridgeHalfWidth: 1.45,
    flankTowerZ: 9.4,
    qgTowerZ: 13.0,
    deployMinZ: 1.85,
    deployMaxZ: 14.3,
    pocketMaxZ: -4.4, // Débloqué sur la voie quand la tour de flanc adverse tombe
} as const;

export const CLASH_RULES = {
    fixedDt: 1 / 30,
    maxElixir: 10,
    startElixir: 5,
    elixirPerSecondNormal: 1 / 2.6,
    elixirPerSecondDouble: 1 / 1.3,
    regulationSeconds: 150, // 2 min 30
    doubleElixirThreshold: 60, // ×2 dans la dernière minute
    suddenDeathSeconds: 60,
    flankTowerHp: 1850,
    flankTowerDamage: 74,
    flankTowerRange: 5.9,
    flankTowerAtkInterval: 0.85,
    qgTowerHp: 3200,
    qgTowerDamage: 96,
    qgTowerRange: 6.7,
    qgTowerAtkInterval: 0.98,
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
        defenseSmartness: number; // 0..1
        pushAggression: number; // 0..1
        badgeClass: string;
    }
> = {
    recruit: {
        id: 'recruit',
        label: 'Recrue',
        botName: 'Sentinelle Mk-I',
        description: 'Rythme accessible pour tester ton deck et tes placements.',
        decisionMinSec: 2.3,
        decisionMaxSec: 3.4,
        elixirRateMult: 0.84,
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
        pushAggression: 0.7,
        badgeClass: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
    },
    omega: {
        id: 'omega',
        label: 'Oméga',
        botName: 'Docteur Fatalis AI',
        description: 'Contres optimisés et pression constante sur les deux ponts.',
        decisionMinSec: 0.95,
        decisionMaxSec: 1.6,
        elixirRateMult: 1.08,
        defenseSmartness: 0.96,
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
    active: boolean; // QG activé si endommagé ou si un flanc tombe
    destroyed: boolean;
    hitFlash: number; // 0..1
    fireFlash: number; // 0..1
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
    facingAngle: number;
    attackCooldown: number;
    /** 0..1 : progression du dash d'attaque procédural */
    attackAnim: number;
    /** 0..1 : flash lumineux sur impact reçu */
    hitFlash: number;
    /** décalage de recul procédural sur impact */
    knockX: number;
    knockZ: number;
    /** 0..1 : apparition avec léger rebond */
    spawnAnim: number;
    walkPhase: number;
    isMoving: boolean;
    alive: boolean;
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
      }
    | {
          type: 'unit_ko';
          x: number;
          z: number;
          colorHex: string;
          side: ClashSide;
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
    hand: ClashUnitStats[]; // 4 cartes en main
    queue: ClashUnitStats[]; // 4 cartes en file (queue[0] = suivante)
    crowns: number;
    unitsDeployed: number;
    totalDamageDealt: number;
}

export interface ClashHudSnapshot {
    phase: ClashPhase;
    timeRemaining: number; // secondes restantes dans la phase courante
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
    const dx = bx - ax;
    const dz = bz - az;
    return Math.hypot(dx, dz);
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
            config.playerDeck.slice(0, CLASH_DECK_SIZE).map((c) => buildClashUnitStats(c))
        );
        const enemyStats = shuffleArray(
            config.enemyDeck.slice(0, CLASH_DECK_SIZE).map((c) => buildClashUnitStats(c))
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
            radius: 1.32,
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
            radius: 1.72,
            hp: CLASH_RULES.qgTowerHp,
            maxHp: CLASH_RULES.qgTowerHp,
            damage: CLASH_RULES.qgTowerDamage,
            range: CLASH_RULES.qgTowerRange,
            attackInterval: CLASH_RULES.qgTowerAtkInterval,
            attackCooldown: 0,
            active: false, // s'active si endommagé ou si une tour de flanc tombe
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

    /**
     * Vérifie si le point (x, z) est une zone de pose valide pour le joueur.
     */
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
        // Éviter de poser directement dans l'eau de la rivière
        if (Math.abs(z) < CLASH_ARENA.riverHalfDepth + 0.35) {
            return false;
        }

        // Éviter de poser exactement sur le socle d'une tour debout
        for (const t of this.towers) {
            if (!t.destroyed && dist2D(x, z, t.x, t.z) < t.radius + 0.55) {
                return false;
            }
        }
        return true;
    }

    /**
     * Ramène un point cliqué/glissé dans la zone de pose la plus proche autorisée.
     */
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
            z = z >= 0 ? CLASH_ARENA.deployMinZ : -CLASH_ARENA.riverHalfDepth - 0.65;
        }

        // Repousser légèrement hors des tours debout
        for (const t of this.towers) {
            if (t.destroyed) continue;
            const d = dist2D(x, z, t.x, t.z);
            const minDist = t.radius + 0.7;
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

    /**
     * Joue une carte de la main du joueur à la position (x, z).
     */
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

        // Cycle de la main : la carte jouée repart en fin de file, la suivante entre en main
        const nextCard = actor.queue.shift();
        if (nextCard) {
            actor.hand[handIndex] = nextCard;
        }
        actor.queue.push(stats);

        const lane: ClashLane = x < 0 ? 'left' : 'right';
        const unit: ClashUnitEntity = {
            id: this.nextEntityId++,
            side: actor.side,
            stats,
            lane,
            x,
            z,
            hp: stats.maxHp,
            maxHp: stats.maxHp,
            facingAngle: actor.side === 'player' ? Math.PI : 0,
            attackCooldown: 0.25, // court délai d'atterrissage
            attackAnim: 0,
            hitFlash: 0,
            knockX: 0,
            knockZ: 0,
            spawnAnim: 1,
            walkPhase: Math.random() * Math.PI * 2,
            isMoving: false,
            alive: true,
        };
        this.units.push(unit);

        this.pendingEvents.push({
            type: 'unit_spawn',
            x,
            z,
            colorHex: actor.side === 'player' ? '#38bdf8' : '#ec1d24',
            side: actor.side,
        });

        return true;
    }

    /**
     * Avance la simulation avec un pas de temps fixe (indépendant du framerate).
     */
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

        // 1. Timer & Phases (2 min 30 -> ×2 dernière minute -> Mort Subite si égalité)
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
                // Égalité -> Mort Subite (×2 élixir, première tour détruite gagne)
                this.phase = 'sudden_death';
                this.doubleElixir = true;
                this.timeRemaining = CLASH_RULES.suddenDeathSeconds;
                this.pendingEvents.push({
                    type: 'phase_banner',
                    banner: 'sudden_death',
                });
            } else if (this.phase === 'sudden_death') {
                // Tiebreaker aux PV de la tour la plus faible restante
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

        // 2. Régénération d'Élixir (0..10)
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

        // 3. Décision du Bot IA
        this.updateBotAI(dt);

        // 4. Mise à jour des Unités (déplacement, ponts, combats)
        this.updateUnits(dt);

        // 5. Mise à jour des Tours (tirs & animations)
        this.updateTowers(dt);

        // 6. Mise à jour des Projectiles
        this.updateProjectiles(dt);

        // 7. Nettoyage des entités mortes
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

    /**
     * Bot IA tactique (3 difficultés) :
     * - Évalue la menace sur chaque voie (gauche / droite).
     * - Défend en priorité la voie menacée avec une carte adaptée.
     * - Push sur la voie opposée dès que la défense est stable ou qu'il a l'avantage d'élixir.
     */
    private updateBotAI(dt: number): void {
        this.botDecisionTimer -= dt;
        if (this.botDecisionTimer > 0) return;

        const cfg = CLASH_BOT_LEVELS[this.difficulty];
        this.botDecisionTimer =
            cfg.decisionMinSec +
            Math.random() * (cfg.decisionMaxSec - cfg.decisionMinSec);

        // Calculer la menace par voie côté ennemi (unités joueur proches du côté Z < 3)
        let leftThreat = 0;
        let rightThreat = 0;
        let frontLeftThreatUnit: ClashUnitEntity | null = null;
        let frontRightThreatUnit: ClashUnitEntity | null = null;

        for (const u of this.units) {
            if (!u.alive || u.side !== 'player') continue;
            const dangerWeight = u.z < 2.5 ? (4.5 - u.z) * 0.25 : 0.3;
            const score = (u.hp * 0.45 + u.stats.damage * 3.5) * dangerWeight;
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

        // Cas A : Défendre la voie menacée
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
            if (chosen.role === 'mage') {
                spawnZ = -10.8; // Distance derrière la tour pour sniper en sécurité
            } else if (threatUnit) {
                spawnZ = Math.max(-10.5, Math.min(-2.4, threatUnit.z - 2.2));
            }
            const jitterX = (Math.random() - 0.5) * 1.4;
            this.spawnFromHand(
                this.enemy,
                chosenIdx,
                Math.max(-7.8, Math.min(7.8, laneX + jitterX)),
                spawnZ
            );
            // Marquer l'autre voie comme cible du prochain contre-push
            this.lastBotPushLane =
                threatenedLane === 'left' ? 'right' : 'left';
            return;
        }

        // Cas B : Push offensif sur l'autre voie (ou si élixir élevé >= 6.8)
        const shouldPush =
            this.enemy.elixir >= 7.8 ||
            (this.enemy.elixir >= 5.2 && Math.random() < cfg.pushAggression);

        if (!shouldPush) return;

        // Choisir la voie opposée à la menace (ou alterner)
        let pushLane: ClashLane;
        if (threatenedLane) {
            pushLane = threatenedLane === 'left' ? 'right' : 'left';
        } else {
            // Cibler la tour de flanc joueur la plus affaiblie ou alterner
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

        // Tank / Rush au pont ou en fond pour construire un push ; Mage légèrement en retrait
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
            let score = st.cost * 1.2 + Math.random() * 1.8;
            if (intent === 'defend') {
                if (st.role === 'duelist') score += 4.2;
                if (st.role === 'mage') score += 3.8;
                if (st.role === 'tank') score += 2.6;
            } else {
                if (st.role === 'tank') score += 4.4;
                if (st.role === 'rush') score += 3.8;
                if (st.role === 'mage') score += 2.5;
            }
            if (score > bestScore) {
                bestScore = score;
                bestIdx = idx;
            }
        }
        return bestIdx;
    }

    private updateUnits(dt: number): void {
        const aggroRadius = 4.6;

        for (const u of this.units) {
            if (!u.alive) continue;

            // Décroissance des animations procédurales
            if (u.attackCooldown > 0) u.attackCooldown = Math.max(0, u.attackCooldown - dt);
            if (u.attackAnim > 0) u.attackAnim = Math.max(0, u.attackAnim - dt * 3.8);
            if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt * 4.5);
            if (u.spawnAnim > 0) u.spawnAnim = Math.max(0, u.spawnAnim - dt * 3.2);
            u.knockX *= Math.pow(0.06, dt);
            u.knockZ *= Math.pow(0.06, dt);

            const enemySide: ClashSide = u.side === 'player' ? 'enemy' : 'player';

            // 1. Sélection de cible (unité ennemie proche OU tour)
            let targetUnit: ClashUnitEntity | null = null;
            let bestUnitDist = Infinity;

            if (!u.stats.targetBuildingsPriority) {
                for (const other of this.units) {
                    if (!other.alive || other.side !== enemySide) continue;
                    const d = dist2D(u.x, u.z, other.x, other.z);
                    if (
                        d <= Math.max(aggroRadius, u.stats.range + 0.8) &&
                        d < bestUnitDist
                    ) {
                        bestUnitDist = d;
                        targetUnit = other;
                    }
                }
            }

            // Sinon cibler la tour de sa voie (ou le QG si la tour de flanc est détruite)
            let targetTower: ClashTowerEntity | null = null;
            if (!targetUnit) {
                const laneTower = this.towers.find(
                    (t) =>
                        t.side === enemySide &&
                        t.kind === u.lane &&
                        !t.destroyed
                );
                const qgTower = this.towers.find(
                    (t) => t.side === enemySide && t.kind === 'qg' && !t.destroyed
                );
                targetTower = laneTower || qgTower || null;

                // Si aucune tour de sa voie ni QG, prendre n'importe quelle tour restante
                if (!targetTower) {
                    targetTower =
                        this.towers.find(
                            (t) => t.side === enemySide && !t.destroyed
                        ) || null;
                }
            }

            // 2. Portée effective & Combat
            if (targetUnit) {
                const d = dist2D(u.x, u.z, targetUnit.x, targetUnit.z);
                const effectiveRange =
                    u.stats.range + targetUnit.stats.hitRadius * 0.6;
                u.facingAngle = Math.atan2(
                    targetUnit.x - u.x,
                    targetUnit.z - u.z
                );

                if (d <= effectiveRange) {
                    u.isMoving = false;
                    if (u.attackCooldown <= 0) {
                        this.performUnitAttack(u, targetUnit, null);
                    }
                    continue;
                }
            } else if (targetTower) {
                const d = dist2D(u.x, u.z, targetTower.x, targetTower.z);
                const effectiveRange = u.stats.range + targetTower.radius;
                u.facingAngle = Math.atan2(
                    targetTower.x - u.x,
                    targetTower.z - u.z
                );

                if (d <= effectiveRange) {
                    u.isMoving = false;
                    if (u.attackCooldown <= 0) {
                        this.performUnitAttack(u, null, targetTower);
                    }
                    continue;
                }
            }

            // 3. Pathfinding vers le pont puis la cible (empêche de marcher dans la rivière)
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
                // Si pas encore aligné avec le pont, viser l'entrée du pont
                if (Math.abs(u.x - bridgeX) > CLASH_ARENA.bridgeHalfWidth * 0.72) {
                    destX = bridgeX;
                    destZ =
                        u.z > 0
                            ? CLASH_ARENA.riverHalfDepth + 0.65
                            : -CLASH_ARENA.riverHalfDepth - 0.65;
                } else {
                    destX = bridgeX;
                    destZ = u.z > 0 ? -CLASH_ARENA.riverHalfDepth - 1.2 : CLASH_ARENA.riverHalfDepth + 1.2;
                }
            }

            const dx = destX - u.x;
            const dz = destZ - u.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 0.05) {
                const stepDist = Math.min(dist, u.stats.moveSpeed * dt);
                u.x += (dx / dist) * stepDist;
                u.z += (dz / dist) * stepDist;
                u.facingAngle = Math.atan2(dx, dz);
                u.walkPhase += dt * (u.stats.moveSpeed * 3.4);
                u.isMoving = true;
            } else {
                u.isMoving = false;
            }
        }

        // 4. Séparation douce entre unités pour éviter les empilements
        for (let i = 0; i < this.units.length; i++) {
            const a = this.units[i];
            if (!a.alive) continue;
            for (let j = i + 1; j < this.units.length; j++) {
                const b = this.units[j];
                if (!b.alive) continue;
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
            // Contraindre dans les limites du plateau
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

        const tx = targetUnit ? targetUnit.x : targetTower!.x;
        const tz = targetUnit ? targetUnit.z : targetTower!.z;

        if (attacker.stats.projectileSpeed > 0) {
            this.pendingEvents.push({
                type: 'projectile_fired',
                isTower: false,
            });
            this.projectiles.push({
                id: this.nextEntityId++,
                side: attacker.side,
                x: attacker.x,
                y: 1.4,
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
                colorHex:
                    attacker.stats.role === 'mage'
                        ? '#c084fc'
                        : attacker.side === 'player'
                          ? '#38bdf8'
                          : '#ec1d24',
                isTowerShot: false,
                alive: true,
            });
        } else {
            this.pendingEvents.push({
                type: 'unit_melee_swing',
                x: (attacker.x + tx) * 0.5,
                z: (attacker.z + tz) * 0.5,
                angle: attacker.facingAngle,
                colorHex:
                    attacker.stats.role === 'tank'
                        ? '#facc15'
                        : attacker.side === 'player'
                          ? '#38bdf8'
                          : '#ec1d24',
                heavy: attacker.stats.role === 'tank' || attacker.stats.damage >= 115,
            });
            // Attaque de mêlée instantanée avec recul procédural
            this.applyDamageAtImpact(
                attacker.side,
                tx,
                tz,
                attacker.stats.damage,
                attacker.stats.splashRadius,
                targetUnit,
                targetTower,
                attacker.x,
                attacker.z,
                attacker.side === 'player' ? '#facc15' : '#ef4444'
            );
        }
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
                if (!u.alive || u.side !== enemySide) continue;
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
                    y: t.kind === 'qg' ? 3.8 : 3.0,
                    z: t.z,
                    startX: t.x,
                    startZ: t.z,
                    targetX: closest.x,
                    targetZ: closest.z,
                    targetUnitId: closest.id,
                    targetTowerId: null,
                    speed: 19.5,
                    damage: t.damage,
                    splashRadius: 0,
                    colorHex: t.side === 'player' ? '#38bdf8' : '#ec1d24',
                    isTowerShot: true,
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

            if (dist <= move + 0.35) {
                p.alive = false;
                this.applyDamageAtImpact(
                    p.side,
                    p.targetX,
                    p.targetZ,
                    p.damage,
                    p.splashRadius,
                    targetUnit,
                    targetTower,
                    p.startX,
                    p.startZ,
                    p.colorHex
                );
            } else {
                p.x += (dx / dist) * move;
                p.z += (dz / dist) * move;
                // Légère courbe en arc ou descente douce vers la cible
                const targetY = targetTower ? 2.1 : 1.1;
                p.y += (targetY - p.y) * Math.min(1, dt * 6);
            }
        }
    }

    private applyDamageAtImpact(
        attackerSide: ClashSide,
        impactX: number,
        impactZ: number,
        damage: number,
        splashRadius: number,
        directUnit: ClashUnitEntity | null,
        directTower: ClashTowerEntity | null,
        fromX: number,
        fromZ: number,
        colorHex: string
    ): void {
        const enemySide: ClashSide =
            attackerSide === 'player' ? 'enemy' : 'player';
        const actor = attackerSide === 'player' ? this.player : this.enemy;

        this.pendingEvents.push({
            type: 'unit_hit',
            x: impactX,
            z: impactZ,
            damage: Math.round(damage),
            colorHex,
            splashRadius,
        });

        const hurtUnit = (u: ClashUnitEntity, dmg: number) => {
            if (!u.alive) return;
            u.hp = Math.max(0, u.hp - dmg);
            u.hitFlash = 1.0;
            actor.totalDamageDealt += dmg;

            // Recul procédural proportionnel à l'impact (les Tanks résistent mieux)
            const dx = u.x - fromX;
            const dz = u.z - fromZ;
            const d = Math.hypot(dx, dz) || 1;
            const resist = u.stats.role === 'tank' ? 0.14 : 0.32;
            u.knockX += (dx / d) * resist;
            u.knockZ += (dz / d) * resist;

            if (u.hp <= 0) {
                u.alive = false;
                this.pendingEvents.push({
                    type: 'unit_ko',
                    x: u.x,
                    z: u.z,
                    colorHex:
                        u.side === 'player' ? '#38bdf8' : '#ef4444',
                    side: u.side,
                });
            }
        };

        const hurtTower = (t: ClashTowerEntity, dmg: number) => {
            if (t.destroyed) return;
            t.hp = Math.max(0, t.hp - dmg);
            t.hitFlash = 1.0;
            if (t.kind === 'qg') t.active = true;
            actor.totalDamageDealt += dmg;

            if (t.hp <= 0) {
                t.destroyed = true;
                t.active = false;
                this.onTowerDestroyed(t);
            }
        };

        if (splashRadius > 0) {
            for (const u of this.units) {
                if (
                    u.alive &&
                    u.side === enemySide &&
                    dist2D(impactX, impactZ, u.x, u.z) <=
                        splashRadius + u.stats.hitRadius
                ) {
                    hurtUnit(u, damage);
                }
            }
            for (const t of this.towers) {
                if (
                    !t.destroyed &&
                    t.side === enemySide &&
                    dist2D(impactX, impactZ, t.x, t.z) <=
                        splashRadius + t.radius
                ) {
                    hurtTower(t, damage);
                }
            }
        } else {
            if (directUnit && directUnit.alive) {
                hurtUnit(directUnit, damage);
            } else if (directTower && !directTower.destroyed) {
                hurtTower(directTower, damage);
            }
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

        // Activer le QG du camp qui vient de perdre une tour de flanc
        if (tower.kind !== 'qg') {
            const qg = this.towers.find(
                (t) => t.side === tower.side && t.kind === 'qg'
            );
            if (qg && !qg.destroyed) qg.active = true;
            scorer.crowns = Math.min(3, scorer.crowns + 1);
        } else {
            // Destruction du QG = 3 couronnes instantanées !
            scorer.crowns = 3;
            this.finishMatch(
                scorer.side,
                scorer.side === 'player'
                    ? 'QG ennemi détruit — Victoire 3 Couronnes !'
                    : 'Ton QG a été détruit par l’adversaire !'
            );
            return;
        }

        // En Mort Subite, la première tour détruite scelle immédiatement la victoire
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
