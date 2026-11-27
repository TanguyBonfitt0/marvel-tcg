import { NextRequest, NextResponse } from 'next/server';

const ALLOWED_HOSTS = new Set([
    'cdn.jsdelivr.net',
    'raw.githubusercontent.com',
    'www.superherodb.com',
]);

export async function GET(request: NextRequest) {
    const url = request.nextUrl.searchParams.get('url');
    if (!url) {
        return new NextResponse('URL manquante', { status: 400 });
    }

    let parsed: URL;
    try {
        parsed = new URL(url);
    } catch {
        return new NextResponse('URL invalide', { status: 400 });
    }

    if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.hostname)) {
        return new NextResponse('URL non autorisée', { status: 400 });
    }

    try {
        const res = await fetch(parsed.toString(), {
            headers: {
                'User-Agent':
                    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
            },
        });

        if (!res.ok) {
            return new NextResponse('Image introuvable', { status: res.status });
        }

        const buffer = await res.arrayBuffer();
        const contentType = res.headers.get('content-type') || 'image/jpeg';

        return new NextResponse(buffer, {
            status: 200,
            headers: {
                'Content-Type': contentType,
                'Cache-Control': 'public, max-age=86400',
            },
        });
    } catch {
        return new NextResponse('Erreur proxy image', { status: 502 });
    }
}