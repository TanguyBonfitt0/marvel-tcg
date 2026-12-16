import crypto from 'crypto';
import { NextResponse } from 'next/server';

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROOM_CODE_REGEX = /^[A-Z0-9]{4}$/;
const SAFE_SEGMENT_REGEX = /^[A-Za-z0-9_-]{1,64}$/;

export function isValidUuid(value: unknown): value is string {
    return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function isValidRoomCode(value: unknown): value is string {
    return (
        typeof value === 'string' &&
        ROOM_CODE_REGEX.test(value.trim().toUpperCase())
    );
}

export function isSafeStorageSegment(value: unknown): value is string {
    return (
        typeof value === 'string' &&
        SAFE_SEGMENT_REGEX.test(value) &&
        !value.includes('..')
    );
}

/**
 * Comparaison en temps constant contre les attaques par analyse temporelle.
 */
export function safeTimingEqual(a: string, b: string): boolean {
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Extrait une identité IP normalisée pour le rate limiting.
 */
export function getClientIp(request: Request): string {
    const cfIp = request.headers.get('cf-connecting-ip');
    if (cfIp) return cfIp.trim().slice(0, 64);

    const forwarded = request.headers.get('x-forwarded-for');
    if (forwarded) {
        const firstHop = forwarded.split(',')[0]?.trim();
        if (firstHop) return firstHop.slice(0, 64);
    }

    const realIp = request.headers.get('x-real-ip');
    if (realIp) return realIp.trim().slice(0, 64);

    return 'unknown';
}

/**
 * Protection CSRF stricte (défense en profondeur) sur les mutations (POST/PATCH/PUT/DELETE) :
 * 1. Rejette toute requête cross-site signalée par `Sec-Fetch-Site`
 * 2. Exige un en-tête `Origin` ou `Referer` correspondant exactement à l'hôte du serveur
 */
export function assertSameOrigin(request: Request): NextResponse | null {
    const fetchSite = request.headers.get('sec-fetch-site')?.trim().toLowerCase();
    if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
        return NextResponse.json(
            { error: 'Requête cross-site refusée (protection CSRF).' },
            { status: 403 }
        );
    }

    const hostHeader =
        request.headers.get('x-forwarded-host') || request.headers.get('host');
    if (!hostHeader) {
        return NextResponse.json(
            { error: 'En-tête Host manquant (protection CSRF).' },
            { status: 403 }
        );
    }

    const expectedHost = hostHeader.split(',')[0].trim().toLowerCase();
    const originHeader = request.headers.get('origin');
    const refererHeader = request.headers.get('referer');

    if (originHeader) {
        try {
            const originUrl = new URL(originHeader);
            if (originUrl.host.toLowerCase() !== expectedHost) {
                return NextResponse.json(
                    { error: 'Requête cross-origin refusée (protection CSRF).' },
                    { status: 403 }
                );
            }
            return null;
        } catch {
            return NextResponse.json(
                { error: 'En-tête Origin invalide.' },
                { status: 403 }
            );
        }
    }

    if (refererHeader) {
        try {
            const refererUrl = new URL(refererHeader);
            if (refererUrl.host.toLowerCase() !== expectedHost) {
                return NextResponse.json(
                    { error: 'En-tête Referer cross-origin refusé (protection CSRF).' },
                    { status: 403 }
                );
            }
            return null;
        } catch {
            return NextResponse.json(
                { error: 'En-tête Referer invalide.' },
                { status: 403 }
            );
        }
    }

    return NextResponse.json(
        { error: 'Origine de requête requise (protection CSRF).' },
        { status: 403 }
    );
}

// ============================================================================
// Rate Limiter borné en mémoire (anti-spam / anti-DoS)
// ============================================================================

interface RateLimitBucket {
    count: number;
    resetAt: number;
}

const MAX_BUCKETS = 10_000;
const rateLimitStore = new Map<string, RateLimitBucket>();

function pruneExpiredBuckets(now: number): void {
    if (rateLimitStore.size < MAX_BUCKETS) return;
    for (const [key, bucket] of rateLimitStore.entries()) {
        if (bucket.resetAt <= now) {
            rateLimitStore.delete(key);
        }
    }
    // Si toujours trop plein sous attaque DDoS, supprimer les plus anciens
    if (rateLimitStore.size >= MAX_BUCKETS) {
        const excess = rateLimitStore.size - Math.floor(MAX_BUCKETS * 0.75);
        let removed = 0;
        for (const key of rateLimitStore.keys()) {
            rateLimitStore.delete(key);
            removed += 1;
            if (removed >= excess) break;
        }
    }
}

export interface RateLimitResult {
    allowed: boolean;
    remaining: number;
    retryAfterSeconds: number;
}

export function checkRateLimit(
    namespace: string,
    subject: string,
    maxRequests: number,
    windowMs: number
): RateLimitResult {
    const now = Date.now();
    pruneExpiredBuckets(now);

    const key = `${namespace}:${subject}`;
    const existing = rateLimitStore.get(key);

    if (!existing || existing.resetAt <= now) {
        rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
        return {
            allowed: true,
            remaining: Math.max(0, maxRequests - 1),
            retryAfterSeconds: Math.ceil(windowMs / 1000),
        };
    }

    if (existing.count >= maxRequests) {
        return {
            allowed: false,
            remaining: 0,
            retryAfterSeconds: Math.max(
                1,
                Math.ceil((existing.resetAt - now) / 1000)
            ),
        };
    }

    existing.count += 1;
    return {
        allowed: true,
        remaining: Math.max(0, maxRequests - existing.count),
        retryAfterSeconds: Math.max(
            1,
            Math.ceil((existing.resetAt - now) / 1000)
        ),
    };
}

export function rateLimitResponse(retryAfterSeconds: number): NextResponse {
    return NextResponse.json(
        {
            error: `Trop de requêtes envoyées. Patiente ${retryAfterSeconds} seconde(s) avant de réessayer.`,
        },
        {
            status: 429,
            headers: {
                'Retry-After': String(retryAfterSeconds),
                'Cache-Control': 'no-store',
            },
        }
    );
}

// ============================================================================
// Verrou asynchrone par clé (anti Race Condition en mémoire)
// ============================================================================

const activeLocks = new Map<string, Promise<void>>();

/**
 * Sérialise l'exécution pour une même clé (ex: `economy:<userId>`, `trade:<id>`).
 * Empêche deux requêtes parallèles sur la même instance de lire le même solde simultanément.
 * À combiner avec un contrôle CAS en base de données pour couvrir le multi-instances.
 */
export async function withResourceLock<T>(
    lockKey: string,
    fn: () => Promise<T>
): Promise<T> {
    const previous = activeLocks.get(lockKey) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
        release = resolve;
    });

    const tail = previous.then(() => current);
    activeLocks.set(lockKey, tail);

    await previous;
    try {
        return await fn();
    } finally {
        release();
        if (activeLocks.get(lockKey) === tail) {
            activeLocks.delete(lockKey);
        }
    }
}
