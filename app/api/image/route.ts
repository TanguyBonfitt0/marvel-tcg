import { NextRequest, NextResponse } from 'next/server';
import {
    checkRateLimit,
    getClientIp,
    rateLimitResponse,
} from '@/lib/security';

const ALLOWED_HOST_PATH_PREFIXES: ReadonlyArray<{
    hostname: string;
    prefixes: ReadonlyArray<string>;
}> = [
    {
        hostname: 'cdn.jsdelivr.net',
        prefixes: ['/gh/akabab/superhero-api@'],
    },
    {
        hostname: 'raw.githubusercontent.com',
        prefixes: ['/akabab/superhero-api/'],
    },
    {
        hostname: 'www.superherodb.com',
        prefixes: ['/pictures2/', '/pictures/'],
    },
];

/**
 * Uniquement des formats d'images raster (jamais de SVG/HTML/XML exécutables).
 */
const ALLOWED_RASTER_MIME_TYPES = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/avif',
]);

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 Mo max
const FETCH_TIMEOUT_MS = 8_000;

function isAllowedImageUrl(parsed: URL): boolean {
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password || parsed.port) return false;

    const normalizedPath = parsed.pathname;
    if (
        normalizedPath.includes('..') ||
        normalizedPath.includes('\\') ||
        normalizedPath.includes('%2e') ||
        normalizedPath.includes('%2E')
    ) {
        return false;
    }

    const hostRule = ALLOWED_HOST_PATH_PREFIXES.find(
        (rule) => rule.hostname === parsed.hostname.toLowerCase()
    );
    if (!hostRule) return false;

    return hostRule.prefixes.some((prefix) =>
        normalizedPath.startsWith(prefix)
    );
}

export async function GET(request: NextRequest) {
    const ip = getClientIp(request);
    const rate = checkRateLimit('image-proxy', ip, 120, 60_000);
    if (!rate.allowed) {
        return rateLimitResponse(rate.retryAfterSeconds);
    }

    const url = request.nextUrl.searchParams.get('url');
    if (!url || url.length > 512) {
        return new NextResponse('URL manquante ou trop longue', {
            status: 400,
        });
    }

    let parsed: URL;
    try {
        parsed = new URL(url);
    } catch {
        return new NextResponse('URL invalide', { status: 400 });
    }

    if (!isAllowedImageUrl(parsed)) {
        return new NextResponse('Source image non autorisée', { status: 400 });
    }

    try {
        const res = await fetch(parsed.toString(), {
            redirect: 'manual',
            signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
            headers: {
                'User-Agent':
                    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                Accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif',
            },
        });

        // Refuser les redirections pour empêcher les contournements SSRF
        if (res.status >= 300 && res.status < 400) {
            return new NextResponse('Redirection image refusée', {
                status: 400,
            });
        }

        if (!res.ok) {
            return new NextResponse('Image introuvable', { status: 404 });
        }

        const rawContentType = (res.headers.get('content-type') || '')
            .split(';')[0]
            .trim()
            .toLowerCase();

        if (!ALLOWED_RASTER_MIME_TYPES.has(rawContentType)) {
            return new NextResponse('Format média non autorisé', {
                status: 415,
            });
        }

        const contentLengthHeader = res.headers.get('content-length');
        if (contentLengthHeader) {
            const declaredLength = Number(contentLengthHeader);
            if (
                Number.isFinite(declaredLength) &&
                declaredLength > MAX_IMAGE_BYTES
            ) {
                return new NextResponse('Image trop volumineuse', {
                    status: 413,
                });
            }
        }

        const buffer = await res.arrayBuffer();
        if (buffer.byteLength === 0 || buffer.byteLength > MAX_IMAGE_BYTES) {
            return new NextResponse('Taille image invalide', { status: 413 });
        }

        const safeMime =
            rawContentType === 'image/jpg' ? 'image/jpeg' : rawContentType;

        return new NextResponse(buffer, {
            status: 200,
            headers: {
                'Content-Type': safeMime,
                'Cache-Control':
                    'public, max-age=604800, s-maxage=2592000, stale-while-revalidate=86400',
                'X-Content-Type-Options': 'nosniff',
                'Content-Security-Policy': "default-src 'none'; sandbox",
                'Cross-Origin-Resource-Policy': 'same-origin',
            },
        });
    } catch {
        return new NextResponse('Erreur proxy image', { status: 502 });
    }
}