import { NextRequest, NextResponse } from 'next/server';
import { DOOMSDAY_PREVIEW_COOKIE } from '@/lib/doomsday-event';
import {
    computeDoomsdayPreviewCookieToken,
    verifyDoomsdayPreviewKey,
} from '@/lib/doomsday-server';
import {
    checkRateLimit,
    getClientIp,
    rateLimitResponse,
} from '@/lib/security';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    const exit = request.nextUrl.searchParams.get('exit');
    if (exit === '1' || exit === 'true') {
        const res = NextResponse.redirect(new URL('/', request.url));
        res.cookies.set(DOOMSDAY_PREVIEW_COOKIE, '', {
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production',
            path: '/',
            maxAge: 0,
        });
        return res;
    }

    const ip = getClientIp(request);
    const rate = checkRateLimit('doomsday-preview-auth', ip, 10, 5 * 60_000);
    if (!rate.allowed) {
        return rateLimitResponse(rate.retryAfterSeconds);
    }

    const key = request.nextUrl.searchParams.get('key') || '';
    if (!verifyDoomsdayPreviewKey(key)) {
        // Réponse 404 neutre pour ne pas révéler l'existence de l'endpoint aux curieux
        return new NextResponse('Not Found', { status: 404 });
    }

    const res = NextResponse.redirect(new URL('/', request.url));
    res.cookies.set(
        DOOMSDAY_PREVIEW_COOKIE,
        computeDoomsdayPreviewCookieToken(),
        {
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production',
            path: '/',
            maxAge: 60 * 60 * 12, // 12 heures d'aperçu admin
        }
    );
    return res;
}
