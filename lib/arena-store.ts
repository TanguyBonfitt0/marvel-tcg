import type { SupabaseClient } from '@supabase/supabase-js';
import { AlignmentCamp, ArenaDeck, BattleMatchState } from '@/types/tcg';

const ARENA_BUCKET = 'marvel-tcg-arena';

let bucketReady = false;
let decksSqlState: 'unknown' | 'available' | 'missing' = 'unknown';
let matchesSqlState: 'unknown' | 'available' | 'missing' = 'unknown';

interface SqlDeckRow {
    id: string;
    user_id: string;
    username: string;
    name: string;
    camp: AlignmentCamp;
    card_ids: number[];
    starter_card_ids: number[];
    total_ovr: number;
    updated_at: string;
}

function mapRowToDeck(row: SqlDeckRow): ArenaDeck {
    return {
        id: row.id,
        userId: row.user_id,
        username: row.username,
        name: row.name,
        camp: row.camp,
        cardIds: row.card_ids || [],
        starterCardIds: row.starter_card_ids || [],
        totalOvr: row.total_ovr,
        updatedAt: row.updated_at,
    };
}

async function hasDecksTable(admin: SupabaseClient): Promise<boolean> {
    if (decksSqlState !== 'unknown') return decksSqlState === 'available';
    const { error } = await admin.from('arena_decks').select('id').limit(1);
    decksSqlState = error ? 'missing' : 'available';
    return decksSqlState === 'available';
}

async function hasMatchesTable(admin: SupabaseClient): Promise<boolean> {
    if (matchesSqlState !== 'unknown') return matchesSqlState === 'available';
    const { error } = await admin.from('arena_matches').select('id').limit(1);
    matchesSqlState = error ? 'missing' : 'available';
    return matchesSqlState === 'available';
}

async function ensureArenaBucket(admin: SupabaseClient): Promise<void> {
    if (bucketReady) return;
    const { data, error } = await admin.storage.getBucket(ARENA_BUCKET);
    if (data && !error) {
        bucketReady = true;
        return;
    }

    const { error: createErr } = await admin.storage.createBucket(
        ARENA_BUCKET,
        {
            public: false,
            fileSizeLimit: 262144,
        }
    );
    if (
        createErr &&
        !createErr.message.toLowerCase().includes('already exists')
    ) {
        throw createErr;
    }
    bucketReady = true;
}

export async function listUserArenaDecks(
    admin: SupabaseClient,
    userId: string
): Promise<ArenaDeck[]> {
    if (await hasDecksTable(admin)) {
        const { data } = await admin
            .from('arena_decks')
            .select('*')
            .eq('user_id', userId)
            .order('updated_at', { ascending: false });
        return ((data as SqlDeckRow[]) || []).map(mapRowToDeck);
    }

    await ensureArenaBucket(admin);
    const folder = `decks/${userId}`;
    const { data: files, error } = await admin.storage
        .from(ARENA_BUCKET)
        .list(folder, { limit: 20 });

    if (error || !files || files.length === 0) return [];

    const jsonFiles = files.filter((f) => f.name.endsWith('.json'));
    const decks = await Promise.all(
        jsonFiles.map(async (f) => {
            const { data: blob } = await admin.storage
                .from(ARENA_BUCKET)
                .download(`${folder}/${f.name}`);
            if (!blob) return null;
            try {
                return JSON.parse(await blob.text()) as ArenaDeck;
            } catch {
                return null;
            }
        })
    );

    return decks
        .filter((d): d is ArenaDeck => d !== null)
        .sort(
            (a, b) =>
                new Date(b.updatedAt).getTime() -
                new Date(a.updatedAt).getTime()
        );
}

export async function saveUserArenaDeck(
    admin: SupabaseClient,
    deck: ArenaDeck
): Promise<void> {
    if (await hasDecksTable(admin)) {
        const { error } = await admin.from('arena_decks').upsert(
            {
                id: deck.id,
                user_id: deck.userId,
                username: deck.username,
                name: deck.name,
                camp: deck.camp,
                card_ids: deck.cardIds,
                starter_card_ids: deck.starterCardIds,
                total_ovr: deck.totalOvr,
                updated_at: deck.updatedAt,
            },
            { onConflict: 'id' }
        );
        if (error) throw error;
        return;
    }

    await ensureArenaBucket(admin);
    const path = `decks/${deck.userId}/${deck.id}.json`;
    await admin.storage.from(ARENA_BUCKET).remove([path]);

    const { error } = await admin.storage
        .from(ARENA_BUCKET)
        .upload(path, JSON.stringify(deck), {
            contentType: 'application/json',
            upsert: true,
        });
    if (error) throw error;
}

export async function deleteUserArenaDeck(
    admin: SupabaseClient,
    userId: string,
    deckId: string
): Promise<void> {
    if (await hasDecksTable(admin)) {
        await admin
            .from('arena_decks')
            .delete()
            .eq('id', deckId)
            .eq('user_id', userId);
        return;
    }

    await ensureArenaBucket(admin);
    await admin.storage
        .from(ARENA_BUCKET)
        .remove([`decks/${userId}/${deckId}.json`]);
}

// ============================================================================
// Structure PvP : Salons de Match & Persistance d'État de Combat
// ============================================================================

export async function listOpenPvpMatches(
    admin: SupabaseClient
): Promise<BattleMatchState[]> {
    if (await hasMatchesTable(admin)) {
        const { data } = await admin
            .from('arena_matches')
            .select('state_json')
            .in('status', ['waiting_opponent', 'in_progress'])
            .order('updated_at', { ascending: false })
            .limit(25);
        return ((data as Array<{ state_json: BattleMatchState }>) || []).map(
            (r) => r.state_json
        );
    }

    await ensureArenaBucket(admin);
    const { data: files } = await admin.storage
        .from(ARENA_BUCKET)
        .list('matches', {
            limit: 25,
            sortBy: { column: 'created_at', order: 'desc' },
        });
    if (!files || files.length === 0) return [];

    const matches = await Promise.all(
        files
            .filter((f) => f.name.endsWith('.json'))
            .map(async (f) => {
                const { data: blob } = await admin.storage
                    .from(ARENA_BUCKET)
                    .download(`matches/${f.name}`);
                if (!blob) return null;
                try {
                    return JSON.parse(await blob.text()) as BattleMatchState;
                } catch {
                    return null;
                }
            })
    );

    return matches.filter(
        (m): m is BattleMatchState =>
            m !== null &&
            (m.status === 'waiting_opponent' || m.status === 'in_progress')
    );
}

export async function getPvpMatchById(
    admin: SupabaseClient,
    matchId: string
): Promise<BattleMatchState | null> {
    if (await hasMatchesTable(admin)) {
        const { data } = await admin
            .from('arena_matches')
            .select('state_json')
            .eq('id', matchId)
            .single();
        return (data as { state_json?: BattleMatchState } | null)?.state_json ?? null;
    }

    await ensureArenaBucket(admin);
    const { data: blob } = await admin.storage
        .from(ARENA_BUCKET)
        .download(`matches/${matchId}.json`);
    if (!blob) return null;
    try {
        return JSON.parse(await blob.text()) as BattleMatchState;
    } catch {
        return null;
    }
}

export async function savePvpMatchState(
    admin: SupabaseClient,
    match: BattleMatchState
): Promise<void> {
    if (await hasMatchesTable(admin)) {
        const { error } = await admin.from('arena_matches').upsert(
            {
                id: match.id,
                mode: match.mode,
                status: match.status,
                player_a_id: match.playerA.playerId,
                player_b_id: match.playerB.playerId || null,
                winner_side: match.winnerSide,
                state_json: match,
                updated_at: match.updatedAt,
            },
            { onConflict: 'id' }
        );
        if (error) throw error;
        return;
    }

    await ensureArenaBucket(admin);
    const path = `matches/${match.id}.json`;
    await admin.storage.from(ARENA_BUCKET).remove([path]);
    const { error } = await admin.storage
        .from(ARENA_BUCKET)
        .upload(path, JSON.stringify(match), {
            contentType: 'application/json',
            upsert: true,
        });
    if (error) throw error;
}
