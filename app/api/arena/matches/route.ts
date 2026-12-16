import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
    createAdminSupabaseClient,
    hasServiceRoleKey,
} from '@/lib/supabase/admin';
import { fetchLiveCatalogCards } from '@/lib/server-cards';
import {
    assertSameOrigin,
    checkRateLimit,
    getClientIp,
    isValidRoomCode,
    NO_STORE_SECURITY_HEADERS,
    rateLimitResponse,
    readJsonBodyWithLimit,
    withResourceLock,
} from '@/lib/security';
import { deduplicateInventoryItems } from '@/lib/trade-helpers';
import {
    listOpenChallengeRooms,
    loadConquestRoomByCode,
    saveConquestRoom,
} from '@/lib/arena-store';
import {
    applySubmittedTurnPlacements,
    attachPlayerBToRoom,
    createConquestMatch,
    generateRoomCode,
    resolveSimultaneousTurn,
    sanitizeMatchForViewer,
    validate6CardSquad,
} from '@/services/conquest-engine';
import { MarvelCard, MatchSideKey, PlayableCamp } from '@/types/tcg';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = NO_STORE_SECURITY_HEADERS;

export async function GET(request: NextRequest) {
    try {
        const ip = getClientIp(request);
        const ipRate = checkRateLimit('arena-match-ip', ip, 120, 60_000);
        if (!ipRate.allowed) {
            return rateLimitResponse(ipRate.retryAfterSeconds);
        }

        if (!isSupabaseConfigured() || !hasServiceRoleKey()) {
            return NextResponse.json(
                { error: 'Service PvP indisponible.' },
                { status: 503, headers: NO_STORE_HEADERS }
            );
        }

        const supabase = await createServerSupabaseClient();
        const {
            data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
            return NextResponse.json(
                { error: 'Non authentifié.' },
                { status: 401, headers: NO_STORE_HEADERS }
            );
        }

        const rate = checkRateLimit('arena-match-read', user.id, 120, 60_000);
        if (!rate.allowed) {
            return rateLimitResponse(rate.retryAfterSeconds);
        }

        const admin = createAdminSupabaseClient();
        const listOpen = request.nextUrl.searchParams.get('list') === 'open';
        const code = request.nextUrl.searchParams.get('code');

        if (listOpen) {
            const openRooms = await listOpenChallengeRooms(admin);
            return NextResponse.json(
                { configured: true, openRooms },
                { headers: NO_STORE_HEADERS }
            );
        }

        if (!code || !isValidRoomCode(code)) {
            return NextResponse.json(
                {
                    error: 'Code de salon manquant ou invalide (4 caractères alphanumériques).',
                },
                { status: 400, headers: NO_STORE_HEADERS }
            );
        }

        const room = await loadConquestRoomByCode(admin, code);
        if (!room) {
            return NextResponse.json(
                { error: `Salon ${code.toUpperCase()} introuvable.` },
                { status: 404, headers: NO_STORE_HEADERS }
            );
        }

        const viewerSide: MatchSideKey | null =
            room.playerA.playerId === user.id
                ? 'playerA'
                : room.playerB?.playerId === user.id
                  ? 'playerB'
                  : null;

        // Protection anti-espionnage / anti-énumération :
        // Un joueur extérieur ne peut JAMAIS lire l'état d'un salon privé ou d'un match déjà lancé
        if (!viewerSide) {
            const probeRate = checkRateLimit(
                'arena-room-probe',
                user.id,
                20,
                60_000
            );
            if (!probeRate.allowed) {
                return rateLimitResponse(probeRate.retryAfterSeconds);
            }

            if (room.status === 'waiting_opponent') {
                return NextResponse.json(
                    {
                        configured: true,
                        viewerSide: null,
                        joinable: true,
                        match: null,
                    },
                    { headers: NO_STORE_HEADERS }
                );
            }

            return NextResponse.json(
                { error: 'Accès refusé : tu ne participes pas à ce match.' },
                { status: 403, headers: NO_STORE_HEADERS }
            );
        }

        return NextResponse.json(
            {
                configured: true,
                viewerSide,
                match: sanitizeMatchForViewer(room, user.id),
            },
            { headers: NO_STORE_HEADERS }
        );
    } catch (err) {
        console.error('Erreur GET /api/arena/matches:', err);
        return NextResponse.json(
            { error: 'Impossible de synchroniser le salon PvP.' },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}

export async function POST(request: Request) {
    try {
        const csrfErr = assertSameOrigin(request);
        if (csrfErr) return csrfErr;

        if (!isSupabaseConfigured() || !hasServiceRoleKey()) {
            return NextResponse.json(
                {
                    error: 'Service PvP temporairement indisponible.',
                },
                { status: 503 }
            );
        }

        const parsedBody = await readJsonBodyWithLimit(request, 16_384);
        if (!parsedBody.ok) return parsedBody.response;
        const body = parsedBody.data;
        const action = body.action as 'create' | 'join' | 'submit_turn';

        const supabase = await createServerSupabaseClient();
        const {
            data: { user },
            error: authErr,
        } = await supabase.auth.getUser();

        if (authErr || !user) {
            return NextResponse.json(
                { error: 'Tu dois être connecté pour jouer en PvP.' },
                { status: 401 }
            );
        }

        const rate = checkRateLimit('arena-match-write', user.id, 40, 60_000);
        if (!rate.allowed) {
            return rateLimitResponse(rate.retryAfterSeconds);
        }

        if (action === 'join') {
            const joinRate = checkRateLimit(
                'arena-match-join',
                user.id,
                15,
                60_000
            );
            if (!joinRate.allowed) {
                return rateLimitResponse(joinRate.retryAfterSeconds);
            }
        }

        const admin = createAdminSupabaseClient();

        // --------------------------------------------------------------------
        // ACTION 1 : Créer un Salon PvP avec code court à 4 lettres
        // --------------------------------------------------------------------
        if (action === 'create') {
            const camp = (body.camp === 'bad' ? 'bad' : 'good') as PlayableCamp;
            const cardIds: number[] = Array.isArray(body.cardIds)
                ? body.cardIds.map(Number)
                : [];
            const isPublicRoom = body.isPublicRoom !== false;

            const { cardMap } = await fetchLiveCatalogCards(admin);
            const [{ data: prof }, { data: invRows }] = await Promise.all([
                admin
                    .from('profiles')
                    .select('id, username')
                    .eq('id', user.id)
                    .single(),
                admin
                    .from('user_cards')
                    .select('card_id, quantity')
                    .eq('user_id', user.id)
                    .gt('quantity', 0)
                    .range(0, 4999),
            ]);

            const cleanInv = deduplicateInventoryItems(
                (invRows || []).map((r) => ({
                    cardId: r.card_id,
                    quantity: r.quantity,
                })),
                cardMap
            );
            const ownedIds = new Set(cleanInv.map((i) => i.cardId));

            const squadCards: MarvelCard[] = [];
            for (const id of cardIds) {
                const c = cardMap.get(id);
                if (!c) {
                    return NextResponse.json(
                        { error: `Carte #${id} introuvable.` },
                        { status: 400 }
                    );
                }
                squadCards.push(c);
            }

            const check = validate6CardSquad(squadCards, camp, ownedIds);
            if (!check.valid) {
                return NextResponse.json(
                    { error: check.errors[0] || 'Escouade invalide.' },
                    { status: 400 }
                );
            }

            // Générer un code à 4 lettres libre
            let roomCode = generateRoomCode();
            for (let attempt = 0; attempt < 5; attempt++) {
                const existing = await loadConquestRoomByCode(admin, roomCode);
                if (!existing || existing.status === 'finished') break;
                roomCode = generateRoomCode();
            }

            const match = createConquestMatch({
                id: crypto.randomUUID(),
                roomCode,
                isPublicRoom,
                mode: 'pvp',
                playerA: {
                    id: user.id,
                    username: prof?.username || 'Agent_A',
                    camp,
                    squadCards,
                },
            });

            await saveConquestRoom(admin, match);

            return NextResponse.json({
                roomCode,
                viewerSide: 'playerA' as MatchSideKey,
                match: sanitizeMatchForViewer(match, user.id),
            });
        }

        // --------------------------------------------------------------------
        // ACTION 2 : Rejoindre un Salon PvP via son code à 4 lettres
        // --------------------------------------------------------------------
        if (action === 'join') {
            const code =
                typeof body.roomCode === 'string'
                    ? body.roomCode.trim().toUpperCase()
                    : '';
            if (!isValidRoomCode(code)) {
                return NextResponse.json(
                    {
                        error: 'Le code du salon doit comporter 4 caractères alphanumériques.',
                    },
                    { status: 400 }
                );
            }

            return await withResourceLock(`arena-room:${code}`, async () => {
                const existingRoom = await loadConquestRoomByCode(admin, code);
                if (!existingRoom) {
                    return NextResponse.json(
                        {
                            error: `Aucun salon actif trouvé pour le code ${code}.`,
                        },
                        { status: 404 }
                    );
                }

                // Reconnexion transparente si le joueur est déjà dans le salon
                if (existingRoom.playerA.playerId === user.id) {
                    return NextResponse.json({
                        roomCode: existingRoom.roomCode,
                        viewerSide: 'playerA' as MatchSideKey,
                        match: sanitizeMatchForViewer(existingRoom, user.id),
                    });
                }
                if (existingRoom.playerB?.playerId === user.id) {
                    return NextResponse.json({
                        roomCode: existingRoom.roomCode,
                        viewerSide: 'playerB' as MatchSideKey,
                        match: sanitizeMatchForViewer(existingRoom, user.id),
                    });
                }

                if (existingRoom.status !== 'waiting_opponent') {
                    return NextResponse.json(
                        {
                            error: `Le salon ${code} est déjà complet ou terminé.`,
                        },
                        { status: 400 }
                    );
                }

                const camp = (
                    body.camp === 'bad' ? 'bad' : 'good'
                ) as PlayableCamp;
                const cardIds: number[] = Array.isArray(body.cardIds)
                    ? body.cardIds.map(Number)
                    : [];

                const { cardMap } = await fetchLiveCatalogCards(admin);
                const [{ data: prof }, { data: invRows }] = await Promise.all([
                    admin
                        .from('profiles')
                        .select('id, username')
                        .eq('id', user.id)
                        .single(),
                    admin
                        .from('user_cards')
                        .select('card_id, quantity')
                        .eq('user_id', user.id)
                        .gt('quantity', 0)
                        .range(0, 4999),
                ]);

                const cleanInv = deduplicateInventoryItems(
                    (invRows || []).map((r) => ({
                        cardId: r.card_id,
                        quantity: r.quantity,
                    })),
                    cardMap
                );
                const ownedIds = new Set(cleanInv.map((i) => i.cardId));

                const squadCards: MarvelCard[] = [];
                for (const id of cardIds) {
                    const c = cardMap.get(id);
                    if (!c) {
                        return NextResponse.json(
                            { error: `Carte #${id} introuvable.` },
                            { status: 400 }
                        );
                    }
                    squadCards.push(c);
                }

                const check = validate6CardSquad(squadCards, camp, ownedIds);
                if (!check.valid) {
                    return NextResponse.json(
                        { error: check.errors[0] || 'Escouade invalide.' },
                        { status: 400 }
                    );
                }

                const startedMatch = attachPlayerBToRoom(existingRoom, {
                    id: user.id,
                    username: prof?.username || 'Agent_B',
                    camp,
                    squadCards,
                });

                await saveConquestRoom(admin, startedMatch);

                return NextResponse.json({
                    roomCode: startedMatch.roomCode,
                    viewerSide: 'playerB' as MatchSideKey,
                    match: sanitizeMatchForViewer(startedMatch, user.id),
                });
            });
        }

        // --------------------------------------------------------------------
        // ACTION 3 : Valider le tour simultané (et révéler si les 2 ont validé)
        // --------------------------------------------------------------------
        if (action === 'submit_turn') {
            const code =
                typeof body.roomCode === 'string'
                    ? body.roomCode.trim().toUpperCase()
                    : '';
            if (!isValidRoomCode(code)) {
                return NextResponse.json(
                    { error: 'Code de salon invalide.' },
                    { status: 400 }
                );
            }

            const placements: Array<{
                instanceId: string;
                locationIndex: 0 | 1 | 2;
            }> = Array.isArray(body.placements) ? body.placements : [];

            return await withResourceLock(`arena-room:${code}`, async () => {
                const room = await loadConquestRoomByCode(admin, code);
                if (!room) {
                    return NextResponse.json(
                        { error: 'Salon introuvable.' },
                        { status: 404 }
                    );
                }

                const sideKey: MatchSideKey | null =
                    room.playerA.playerId === user.id
                        ? 'playerA'
                        : room.playerB?.playerId === user.id
                        ? 'playerB'
                        : null;

                if (!sideKey || !room.playerB) {
                    return NextResponse.json(
                        { error: 'Tu ne participes pas à ce match.' },
                        { status: 403 }
                    );
                }

                if (room.status !== 'in_progress') {
                    return NextResponse.json({
                        turnResolved: false,
                        viewerSide: sideKey,
                        match: sanitizeMatchForViewer(room, user.id),
                    });
                }

                const applied = applySubmittedTurnPlacements(
                    room,
                    sideKey,
                    placements
                );
                if (!applied.valid) {
                    return NextResponse.json(
                        { error: applied.reason || 'Placements invalides.' },
                        { status: 400 }
                    );
                }

                let finalState = applied.state;
                let turnResolved = false;

                if (
                    finalState.playerA.lockedTurn === finalState.turn &&
                    finalState.playerB?.lockedTurn === finalState.turn
                ) {
                    finalState = resolveSimultaneousTurn(finalState);
                    turnResolved = true;
                }

                await saveConquestRoom(admin, finalState);

                return NextResponse.json({
                    turnResolved,
                    viewerSide: sideKey,
                    match: sanitizeMatchForViewer(finalState, user.id),
                });
            });
        }

        return NextResponse.json(
            { error: 'Action inconnue.' },
            { status: 400 }
        );
    } catch (err) {
        console.error('Erreur POST /api/arena/matches:', err);
        return NextResponse.json(
            { error: 'Erreur serveur lors du traitement du match PvP.' },
            { status: 500 }
        );
    }
}
