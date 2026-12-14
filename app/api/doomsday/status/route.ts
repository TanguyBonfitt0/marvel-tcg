import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getServerDoomsdayStatus } from '@/lib/doomsday-server';

export const dynamic = 'force-dynamic';

export async function GET() {
    const cookieStore = await cookies();
    const status = getServerDoomsdayStatus(cookieStore);

    return NextResponse.json(status, {
        headers: {
            'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        },
    });
}
