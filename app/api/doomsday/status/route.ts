import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getServerDoomsdayStatus } from '@/lib/doomsday-server';
import { hasClaimedFreeIncursion } from '@/lib/incursion-claim-store';
import {
    checkRateLimit,
    getClientIp,
    NO_STORE_SECURITY_HEADERS,
    rateLimitResponse,
} from '@/lib/security';
import {
    createAdminSupabaseClient,
    hasServiceRoleKey,
} from '@/lib/supabase/admin';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    const ip = getClientIp(request);
    const rate = checkRateLimit('doomsday-status', ip, 60, 60_000);
    if (!rate.allowed) {
        return rateLimitResponse(rate.retryAfterSeconds);
    }

    const cookieStore = await cookies();
    const status = getServerDoomsdayStatus(cookieStore);

    let incursionFreeAvailable = false;
    if (isSupabaseConfigured()) {
        try {
            const supabase = await createServerSupabaseClient();
            const {
                data: { user },
            } = await supabase.auth.getUser();
            if (!user) {
                // Visiteur non connecté : afficher l'offre promotionnelle sur l'interface
                incursionFreeAvailable = true;
            } else if (hasServiceRoleKey()) {
                const admin = createAdminSupabaseClient();
                const alreadyClaimed = await hasClaimedFreeIncursion(
                    admin,
                    user
                );
                incursionFreeAvailable = !alreadyClaimed;
            } else {
                // Fail-closed : jamais d'offre gratuite sans clé serveur vérifiable
                incursionFreeAvailable = false;
            }
        } catch {
            // Fail-closed en cas d'erreur de lecture sécurité
            incursionFreeAvailable = false;
        }
    } else {
        // Mode démo locale hors-ligne sans Supabase
        incursionFreeAvailable = true;
    }

    return NextResponse.json(
        {
            ...status,
            incursionFreeAvailable,
        },
        {
            headers: NO_STORE_SECURITY_HEADERS,
        }
    );
}
