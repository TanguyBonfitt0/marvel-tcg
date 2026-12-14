import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getServerDoomsdayStatus } from '@/lib/doomsday-server';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET() {
    const cookieStore = await cookies();
    const status = getServerDoomsdayStatus(cookieStore);

    let incursionFreeAvailable = true;
    if (isSupabaseConfigured()) {
        try {
            const supabase = await createServerSupabaseClient();
            const {
                data: { user },
            } = await supabase.auth.getUser();
            if (user) {
                const meta = (user.user_metadata || {}) as Record<
                    string,
                    unknown
                >;
                incursionFreeAvailable = !Boolean(
                    meta.incursion_free_claimed_at
                );
            }
        } catch {
            // Repli silencieux si session absente
        }
    }

    return NextResponse.json(
        {
            ...status,
            incursionFreeAvailable,
        },
        {
            headers: {
                'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
            },
        }
    );
}
