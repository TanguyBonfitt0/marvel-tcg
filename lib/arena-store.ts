import type { SupabaseClient } from '@supabase/supabase-js';
import {
    ArenaDeck,
    ConquestMatchState,
    OpenChallengeRoomSummary,
    PlayableCamp,
} from '@/types/tcg';
import { isValidRoomCode, isValidUuid } from '@/lib/security';
import { normalizePlayableCamp, SQUAD_SIZE } from '@/services/conquest-engine';

const ARENA_BUCKET = 'marvel-tcg-arena';
const SQUADS_PREFIX = 'squads-v3';
const ROOMS_PREFIX = 'rooms-v3';

let bucketReady = false;
let matchesTableState: 'unknown' | 'available' | 'missing' = 'unknown';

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
            fileSizeLimit: 524288,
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

async function hasArenaMatchesTable(admin: SupabaseClient): Promise<boolean> {
    if (matchesTableState !== 'unknown') {
        return matchesTableState === 'available';
    }
    const { error } = await admin
        .from('arena_matches')
        .select('id, room_code, state_json')
        .limit(1);
    matchesTableState = error ? 'missing' : 'available';
    return matchesTableState === 'available';
}

// ============================================================================
// 1. Persistance des Escouades de 6 Cartes (Coffre Supabase `squads-v3/`)
// ============================================================================

export async function listUserArenaDecks(
    admin: SupabaseClient,
    userId: string
): Promise<ArenaDeck[]> {
    if (!isValidUuid(userId)) return [];
    await ensureArenaBucket(admin);
    const folder = `${SQUADS_PREFIX}/${userId}`;
    const { data: files, error } = await admin.storage
        .from(ARENA_BUCKET)
        .list(folder, { limit: 25 });

    if (error || !files || files.length === 0) return [];

    const jsonFiles = files.filter((f) => f.name.endsWith('.json'));
    const loaded = await Promise.all(
        jsonFiles.map(async (f) => {
            const { data: blob } = await admin.storage
                .from(ARENA_BUCKET)
                .download(`${folder}/${f.name}`);
            if (!blob) return null;
            try {
                const raw = JSON.parse(await blob.text()) as ArenaDeck;
                return {
                    ...raw,
                    camp: normalizePlayableCamp(raw.camp),
                };
            } catch {
                return null;
            }
        })
    );

    return loaded
        .filter(
            (d): d is ArenaDeck =>
                d !== null &&
                Array.isArray(d.cardIds) &&
                d.cardIds.length === SQUAD_SIZE
        )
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
    if (!isValidUuid(deck.userId) || !isValidUuid(deck.id)) {
        throw new Error('Identifiant utilisateur ou escouade invalide.');
    }
    await ensureArenaBucket(admin);
    const path = `${SQUADS_PREFIX}/${deck.userId}/${deck.id}.json`;
    const payload: ArenaDeck = {
        ...deck,
        camp: normalizePlayableCamp(deck.camp),
    };

    const { error } = await admin.storage
        .from(ARENA_BUCKET)
        .upload(path, JSON.stringify(payload), {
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
    if (!isValidUuid(userId) || !isValidUuid(deckId)) {
        throw new Error('Identifiant utilisateur ou escouade invalide.');
    }
    await ensureArenaBucket(admin);
    await admin.storage
        .from(ARENA_BUCKET)
        .remove([`${SQUADS_PREFIX}/${userId}/${deckId}.json`]);
}

// ============================================================================
// 2. Salons PvP « Défi entre Potes » (Table `arena_matches` + Coffre `rooms-v3/`)
// ============================================================================

export async function loadConquestRoomByCode(
    admin: SupabaseClient,
    rawCode: string
): Promise<ConquestMatchState | null> {
    const code = rawCode.trim().toUpperCase();
    if (!isValidRoomCode(code)) return null;

    if (await hasArenaMatchesTable(admin)) {
        const { data } = await admin
            .from('arena_matches')
            .select('state_json')
            .eq('room_code', code)
            .maybeSingle();

        if (data?.state_json) {
            return data.state_json as ConquestMatchState;
        }
    }

    await ensureArenaBucket(admin);
    const { data: blob, error } = await admin.storage
        .from(ARENA_BUCKET)
        .download(`${ROOMS_PREFIX}/${code}.json`);

    if (error || !blob) return null;
    try {
        return JSON.parse(await blob.text()) as ConquestMatchState;
    } catch {
        return null;
    }
}

export async function saveConquestRoom(
    admin: SupabaseClient,
    match: ConquestMatchState
): Promise<void> {
    const code = match.roomCode.trim().toUpperCase();
    if (!isValidRoomCode(code)) {
        throw new Error('Code de salon invalide.');
    }

    if (await hasArenaMatchesTable(admin)) {
        const { error } = await admin.from('arena_matches').upsert(
            {
                id: match.id,
                room_code: code,
                is_public: match.isPublicRoom,
                mode: match.mode,
                status: match.status,
                player_a_id: match.playerA.playerId,
                player_b_id: match.playerB?.playerId ?? null,
                winner: match.winner,
                state_json: match,
                created_at: match.createdAt,
                updated_at: match.updatedAt,
            },
            { onConflict: 'id' }
        );
        if (!error) return;
    }

    await ensureArenaBucket(admin);
    const path = `${ROOMS_PREFIX}/${code}.json`;
    const { error } = await admin.storage
        .from(ARENA_BUCKET)
        .upload(path, JSON.stringify(match), {
            contentType: 'application/json',
            upsert: true,
        });
    if (error) throw error;
}

export async function listOpenChallengeRooms(
    admin: SupabaseClient
): Promise<OpenChallengeRoomSummary[]> {
    const cutoffMs = Date.now() - 2 * 60 * 60 * 1000; // Salons de moins de 2 heures

    if (await hasArenaMatchesTable(admin)) {
        const { data } = await admin
            .from('arena_matches')
            .select('state_json, created_at')
            .eq('status', 'waiting_opponent')
            .eq('is_public', true)
            .order('created_at', { ascending: false })
            .limit(15);

        if (data) {
            return data
                .map((row) => row.state_json as ConquestMatchState)
                .filter(
                    (m) =>
                        m &&
                        m.status === 'waiting_opponent' &&
                        new Date(m.createdAt).getTime() >= cutoffMs
                )
                .map((m) => ({
                    id: m.id,
                    roomCode: m.roomCode,
                    hostId: m.playerA.playerId,
                    hostUsername: m.playerA.username,
                    hostCamp: m.playerA.camp as PlayableCamp,
                    createdAt: m.createdAt,
                }));
        }
    }

    await ensureArenaBucket(admin);
    const { data: files, error } = await admin.storage
        .from(ARENA_BUCKET)
        .list(ROOMS_PREFIX, {
            limit: 25,
            sortBy: { column: 'updated_at', order: 'desc' },
        });

    if (error || !files || files.length === 0) return [];

    const rooms = await Promise.all(
        files
            .filter((f) => f.name.endsWith('.json'))
            .slice(0, 15)
            .map(async (f) => {
                const { data: blob } = await admin.storage
                    .from(ARENA_BUCKET)
                    .download(`${ROOMS_PREFIX}/${f.name}`);
                if (!blob) return null;
                try {
                    return JSON.parse(await blob.text()) as ConquestMatchState;
                } catch {
                    return null;
                }
            })
    );

    return rooms
        .filter(
            (m): m is ConquestMatchState =>
                m !== null &&
                m.status === 'waiting_opponent' &&
                m.isPublicRoom &&
                new Date(m.createdAt).getTime() >= cutoffMs
        )
        .sort(
            (a, b) =>
                new Date(b.createdAt).getTime() -
                new Date(a.createdAt).getTime()
        )
        .map((m) => ({
            id: m.id,
            roomCode: m.roomCode,
            hostId: m.playerA.playerId,
            hostUsername: m.playerA.username,
            hostCamp: m.playerA.camp,
            createdAt: m.createdAt,
        }));
}
