import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
    createAdminSupabaseClient,
    hasServiceRoleKey,
} from '@/lib/supabase/admin';
import { fetchLiveCatalogCards } from '@/lib/server-cards';
import {
    getPvpMatchById,
    listOpenPvpMatches,
    listUserArenaDecks,
    savePvpMatchState,
} from '@/lib/arena-store';
import {
    createBattleSide,
    DEFAULT_MAX_TURNS,
    resolveBattleTurn,
} from '@/services/battle-engine';
import {
    BattleActionCommand,
    BattleMatchState,
    MarvelCard,
} from '@/types/tcg';

export const dynamic = 'force-dynamic';

/**
 * Endpoint PvP prêt pour Supabase :
 * - GET : liste les salons ouverts ou récupère l'état d'un match (`?matchId=...`)
 * - POST : `action: 'create_room' | 'join_room' | 'submit_turn'` (résolution serveur via `resolveBattleTurn`)
 */
export async function GET(request: NextRequest) {
    try {
        if (!isSupabaseConfigured() || !hasServiceRoleKey()) {
            return NextResponse.json({ configured: false, matches: [] });
        }

        const matchId = request.nextUrl.searchParams.get('matchId');
        const admin = createAdminSupabaseClient();

        if (matchId) {
            const match = await getPvpMatchById(admin, matchId);
            if (!match) {
                return NextResponse.json(
                    { error: 'Salon introuvable.' },
                    { status: 404 }
                );
            }
            return NextResponse.json({ configured: true, match });
        }

        const matches = await listOpenPvpMatches(admin);
        return NextResponse.json({ configured: true, matches });
    } catch (err) {
        console.error('Erreur GET /api/arena/matches:', err);
        return NextResponse.json(
            { error: 'Impossible de charger les salons PvP.' },
            { status: 500 }
        );
    }
}

export async function POST(request: Request) {
    try {
        if (!isSupabaseConfigured() || !hasServiceRoleKey()) {
            return NextResponse.json(
                { error: 'Supabase non configuré.' },
                { status: 503 }
            );
        }

        const body = await request.json().catch(() => ({}));
        const op = body.op as 'create_room' | 'join_room' | 'submit_turn';

        const supabase = await createServerSupabaseClient();
        const {
            data: { user },
        } = await supabase.auth.getUser();
        if (!user) {
            return NextResponse.json(
                { error: 'Non authentifié.' },
                { status: 401 }
            );
        }

        const admin = createAdminSupabaseClient();

        if (op === 'create_room') {
            const deckId = String(body.deckId || '');
            const [{ cardMap }, decks] = await Promise.all([
                fetchLiveCatalogCards(admin),
                listUserArenaDecks(admin, user.id),
            ]);

            const deck = decks.find((d) => d.id === deckId) || decks[0];
            if (!deck) {
                return NextResponse.json(
                    { error: 'Crée d’abord un deck valide dans /arena/deck.' },
                    { status: 400 }
                );
            }

            const deckCards = deck.cardIds
                .map((id) => cardMap.get(id))
                .filter((c): c is MarvelCard => Boolean(c));

            const sideA = createBattleSide({
                playerId: user.id,
                username: deck.username,
                camp: deck.camp,
                deckCards,
                starterCardIds: deck.starterCardIds,
            });

            const emptySideB = createBattleSide({
                playerId: '',
                username: 'En attente d’un adversaire…',
                camp: 'neutral',
                deckCards: [],
                starterCardIds: [],
            });

            const nowIso = new Date().toISOString();
            const match: BattleMatchState = {
                id: crypto.randomUUID(),
                mode: 'pvp',
                status: 'waiting_opponent',
                turn: 1,
                maxTurns: DEFAULT_MAX_TURNS,
                playerA: sideA,
                playerB: emptySideB,
                pendingActions: {},
                winnerSide: null,
                logs: [],
                createdAt: nowIso,
                updatedAt: nowIso,
            };

            await savePvpMatchState(admin, match);
            return NextResponse.json({ match });
        }

        if (op === 'join_room') {
            const matchId = String(body.matchId || '');
            const deckId = String(body.deckId || '');

            const [match, { cardMap }, decks] = await Promise.all([
                getPvpMatchById(admin, matchId),
                fetchLiveCatalogCards(admin),
                listUserArenaDecks(admin, user.id),
            ]);

            if (!match || match.status !== 'waiting_opponent') {
                return NextResponse.json(
                    { error: 'Ce salon n’est plus disponible.' },
                    { status: 404 }
                );
            }
            if (match.playerA.playerId === user.id) {
                return NextResponse.json(
                    { error: 'Tu es déjà l’hôte de ce salon.' },
                    { status: 400 }
                );
            }

            const deck = decks.find((d) => d.id === deckId) || decks[0];
            if (!deck) {
                return NextResponse.json(
                    { error: 'Crée d’abord un deck valide dans /arena/deck.' },
                    { status: 400 }
                );
            }

            const deckCards = deck.cardIds
                .map((id) => cardMap.get(id))
                .filter((c): c is MarvelCard => Boolean(c));

            match.playerB = createBattleSide({
                playerId: user.id,
                username: deck.username,
                camp: deck.camp,
                deckCards,
                starterCardIds: deck.starterCardIds,
            });
            match.status = 'in_progress';
            match.updatedAt = new Date().toISOString();

            await savePvpMatchState(admin, match);
            return NextResponse.json({ match });
        }

        if (op === 'submit_turn') {
            const matchId = String(body.matchId || '');
            const command = body.command as BattleActionCommand;

            const match = await getPvpMatchById(admin, matchId);
            if (!match || match.status !== 'in_progress') {
                return NextResponse.json(
                    { error: 'Match introuvable ou terminé.' },
                    { status: 404 }
                );
            }

            const isA = match.playerA.playerId === user.id;
            const isB = match.playerB.playerId === user.id;
            if (!isA && !isB) {
                return NextResponse.json(
                    { error: 'Non autorisé.' },
                    { status: 403 }
                );
            }

            match.pendingActions = match.pendingActions || {};
            if (isA) match.pendingActions.playerA = command;
            if (isB) match.pendingActions.playerB = command;

            if (match.pendingActions.playerA && match.pendingActions.playerB) {
                const resolved = resolveBattleTurn(
                    match,
                    match.pendingActions.playerA,
                    match.pendingActions.playerB
                );
                resolved.pendingActions = {};
                await savePvpMatchState(admin, resolved);
                return NextResponse.json({ match: resolved });
            }

            match.updatedAt = new Date().toISOString();
            await savePvpMatchState(admin, match);
            return NextResponse.json({ match });
        }

        return NextResponse.json(
            { error: 'Opération invalide.' },
            { status: 400 }
        );
    } catch (err) {
        console.error('Erreur POST /api/arena/matches:', err);
        return NextResponse.json(
            { error: 'Erreur serveur PvP.' },
            { status: 500 }
        );
    }
}
