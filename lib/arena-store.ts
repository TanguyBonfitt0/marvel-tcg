import type { SupabaseClient } from '@supabase/supabase-js';
import { AlignmentCamp, ArenaDeck, HearthstoneMatchState } from '@/types/tcg';
import { DECK_SIZE } from '@/services/hearthstone-engine';

const ARENA_BUCKET = 'marvel-tcg-arena';

let bucketReady = false;
let decksSqlState: 'unknown' | 'available' | 'missing' = 'unknown';

interface SqlDeckRow {
    id: string;
    user_id: string;
    username: string;
    name: string;
    camp: AlignmentCamp;
    card_ids: number[];
    average_cost?: number;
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
        averageCost: Number(row.average_cost ?? 4.5),
        updatedAt: row.updated_at,
    };
}

async function hasDecksTable(admin: SupabaseClient): Promise<boolean> {
    if (decksSqlState !== 'unknown') return decksSqlState === 'available';
    const { error } = await admin
        .from('arena_decks')
        .select('id, average_cost')
        .limit(1);
    decksSqlState = error ? 'missing' : 'available';
    return decksSqlState === 'available';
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
        return ((data as SqlDeckRow[]) || [])
            .map(mapRowToDeck)
            .filter((d) => d.cardIds.length === DECK_SIZE);
    }

    await ensureArenaBucket(admin);
    const folder = `decks-v2/${userId}`;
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
        .filter(
            (d): d is ArenaDeck =>
                d !== null &&
                Array.isArray(d.cardIds) &&
                d.cardIds.length === DECK_SIZE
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
    if (await hasDecksTable(admin)) {
        const { error } = await admin.from('arena_decks').upsert(
            {
                id: deck.id,
                user_id: deck.userId,
                username: deck.username,
                name: deck.name,
                camp: deck.camp,
                card_ids: deck.cardIds,
                average_cost: deck.averageCost,
                updated_at: deck.updatedAt,
            },
            { onConflict: 'id' }
        );
        if (error) throw error;
        return;
    }

    await ensureArenaBucket(admin);
    const path = `decks-v2/${deck.userId}/${deck.id}.json`;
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
        .remove([`decks-v2/${userId}/${deckId}.json`]);
}

export async function saveArenaMatchSnapshot(
    admin: SupabaseClient,
    match: HearthstoneMatchState
): Promise<void> {
    await ensureArenaBucket(admin);
    const path = `matches-v2/${match.id}.json`;
    await admin.storage.from(ARENA_BUCKET).remove([path]);
    await admin.storage
        .from(ARENA_BUCKET)
        .upload(path, JSON.stringify(match), {
            contentType: 'application/json',
            upsert: true,
        });
}
