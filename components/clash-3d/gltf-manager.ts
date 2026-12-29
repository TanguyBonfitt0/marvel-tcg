import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export type ClashGltfAnimState = 'idle' | 'walk' | 'attack' | 'leap';

export interface ClashModelManifest {
    towers?: Partial<Record<'avengers' | 'doom' | 'shield' | 'hydra', string | null>>;
    props?: Partial<Record<'bridge' | 'tree' | 'helicarrier', string | null>>;
    /** Clé = cardId numérique (ex: "175" pour Hulk, "335" pour Thor) -> chemin "/models/clash/hulk.glb" */
    units?: Record<string, string | null>;
}

export interface LoadedGltfTemplate {
    scene: THREE.Object3D;
    animations: THREE.AnimationClip[];
    baseScale: number;
    offsetY: number;
    centerOffsetX: number;
    centerOffsetZ: number;
}

export interface AnimatedGltfInstance {
    root: THREE.Group;
    mixer: THREE.AnimationMixer | null;
    actions: Partial<Record<ClashGltfAnimState, THREE.AnimationAction>>;
    currentState: ClashGltfAnimState | null;
}

function matchClip(
    clips: THREE.AnimationClip[],
    patterns: RegExp[]
): THREE.AnimationClip | null {
    for (const pat of patterns) {
        const found = clips.find((c) => pat.test(c.name));
        if (found) return found;
    }
    return null;
}

/**
 * Gestionnaire GLTF / GLB plug-and-play pour Clash 3D :
 * - Lit /models/clash/manifest.json (zéro erreur 404 quand aucun .glb n'est installé)
 * - Supporte les modèles Draco compressés (Sketchfab / Mixamo / Poly Pizza)
 * - Auto-centre, normalise la hauteur et branche automatiquement AnimationMixer (idle/walk/attack/leap)
 */
export class ClashGltfManager {
    private loader: GLTFLoader;
    private draco: DRACOLoader;
    private manifest: ClashModelManifest | null = null;
    private manifestPromise: Promise<ClashModelManifest> | null = null;
    private templates = new Map<string, LoadedGltfTemplate>();
    private loading = new Map<string, Promise<LoadedGltfTemplate | null>>();

    constructor() {
        this.loader = new GLTFLoader();
        this.draco = new DRACOLoader();
        this.draco.setDecoderPath(
            'https://www.gstatic.com/draco/versioned/decoders/1.5.7/'
        );
        this.loader.setDRACOLoader(this.draco);
    }

    async loadManifest(): Promise<ClashModelManifest> {
        if (this.manifest) return this.manifest;
        if (!this.manifestPromise) {
            this.manifestPromise = fetch('/models/clash/manifest.json', {
                cache: 'no-store',
            })
                .then((r) => (r.ok ? (r.json() as Promise<ClashModelManifest>) : {}))
                .catch(() => ({}))
                .then((m) => {
                    this.manifest = m || {};
                    return this.manifest;
                });
        }
        return this.manifestPromise;
    }

    getUnitModelUrl(cardId: number, explicitUrl?: string): string | null {
        if (explicitUrl) return explicitUrl;
        const url = this.manifest?.units?.[String(cardId)];
        return typeof url === 'string' && url.trim().length > 0 ? url.trim() : null;
    }

    getTowerModelUrl(
        key: 'avengers' | 'doom' | 'shield' | 'hydra'
    ): string | null {
        const url = this.manifest?.towers?.[key];
        return typeof url === 'string' && url.trim().length > 0 ? url.trim() : null;
    }

    async loadTemplate(
        url: string,
        targetHeight: number
    ): Promise<LoadedGltfTemplate | null> {
        const cacheKey = `${url}::${targetHeight.toFixed(2)}`;
        const existing = this.templates.get(cacheKey);
        if (existing) return existing;

        const inflight = this.loading.get(cacheKey);
        if (inflight) return inflight;

        const p = new Promise<LoadedGltfTemplate | null>((resolve) => {
            this.loader.load(
                url,
                (gltf: GLTF) => {
                    const root = gltf.scene;
                    root.updateMatrixWorld(true);
                    const box = new THREE.Box3().setFromObject(root);
                    const size = new THREE.Vector3();
                    const center = new THREE.Vector3();
                    box.getSize(size);
                    box.getCenter(center);

                    const rawHeight = Math.max(0.001, size.y);
                    const baseScale = targetHeight / rawHeight;

                    root.traverse((obj) => {
                        if (obj instanceof THREE.Mesh) {
                            obj.castShadow = true;
                            obj.receiveShadow = true;
                        }
                    });

                    const tpl: LoadedGltfTemplate = {
                        scene: root,
                        animations: gltf.animations || [],
                        baseScale,
                        offsetY: -box.min.y * baseScale,
                        centerOffsetX: -center.x * baseScale,
                        centerOffsetZ: -center.z * baseScale,
                    };
                    this.templates.set(cacheKey, tpl);
                    resolve(tpl);
                },
                undefined,
                () => resolve(null)
            );
        });

        this.loading.set(cacheKey, p);
        return p;
    }

    instantiate(tpl: LoadedGltfTemplate): AnimatedGltfInstance {
        const clone = SkeletonUtils.clone(tpl.scene);
        clone.scale.setScalar(tpl.baseScale);
        clone.position.set(tpl.centerOffsetX, tpl.offsetY, tpl.centerOffsetZ);

        const root = new THREE.Group();
        root.add(clone);

        let mixer: THREE.AnimationMixer | null = null;
        const actions: Partial<Record<ClashGltfAnimState, THREE.AnimationAction>> =
            {};

        if (tpl.animations.length > 0) {
            mixer = new THREE.AnimationMixer(clone);
            const idleClip =
                matchClip(tpl.animations, [/idle/i, /stand/i, /breath/i]) ??
                tpl.animations[0];
            const walkClip =
                matchClip(tpl.animations, [/run/i, /walk/i, /move/i, /sprint/i]) ??
                idleClip;
            const attackClip =
                matchClip(tpl.animations, [
                    /attack/i,
                    /punch/i,
                    /smash/i,
                    /slash/i,
                    /hit/i,
                    /cast/i,
                    /shoot/i,
                ]) ?? idleClip;
            const leapClip =
                matchClip(tpl.animations, [/jump/i, /leap/i, /fly/i]) ??
                attackClip;

            if (idleClip) actions.idle = mixer.clipAction(idleClip);
            if (walkClip) actions.walk = mixer.clipAction(walkClip);
            if (attackClip) actions.attack = mixer.clipAction(attackClip);
            if (leapClip) actions.leap = mixer.clipAction(leapClip);
        }

        return { root, mixer, actions, currentState: null };
    }

    setAnimState(inst: AnimatedGltfInstance, state: ClashGltfAnimState): void {
        if (!inst.mixer || inst.currentState === state) return;
        const next = inst.actions[state] ?? inst.actions.idle;
        if (!next) return;

        const prev = inst.currentState ? inst.actions[inst.currentState] : null;
        if (prev && prev !== next) {
            prev.fadeOut(0.14);
        }
        next.reset().fadeIn(0.14).play();
        inst.currentState = state;
    }

    dispose(): void {
        this.draco.dispose();
        this.templates.clear();
        this.loading.clear();
    }
}
