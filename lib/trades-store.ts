import type { SupabaseClient } from '@supabase/supabase-js';
import { TradeOffer, TradeStatus } from '@/types/tcg';

const TRADES_BUCKET = 'marvel-tcg-trades';

let bucketVerified = false;
let sqlTableAvailability: 'unknown' | 'available' | 'missing' = 'unknown';

interface SqlTradeRow {
    id: string;
    sender_id: string;
    sender_username: string;
    receiver_id: string | null;
    receiver_username: string | null;
    offered_card_ids: number[];
    requested_card_ids: number[];
    message: string | null;
    status: TradeStatus;
    created_at: string;
    resolved_at: string | null;
    accepted_by_id: string | null;
    accepted_by_username: string | null;
}

function mapSqlRowToOffer(row: SqlTradeRow): TradeOffer {
    return {
        id: row.id,
        senderId: row.sender_id,
        senderUsername: row.sender_username,
        receiverId: row.receiver_id,
        receiverUsername: row.receiver_username,
        offeredCardIds: row.offered_card_ids || [],
        requestedCardIds: row.requested_card_ids || [],
        message: row.message,
        status: row.status,
        createdAt: row.created_at,
        resolvedAt: row.resolved_at,
        acceptedById: row.accepted_by_id,
        acceptedByUsername: row.accepted_by_username,
    };
}

async function hasNativeTradesTable(admin: SupabaseClient): Promise<boolean> {
    if (sqlTableAvailability === 'available') return true;
    if (sqlTableAvailability === 'missing') return false;

    const { error } = await admin.from('trades').select('id').limit(1);
    if (!error) {
        sqlTableAvailability = 'available';
        return true;
    }

    sqlTableAvailability = 'missing';
    return false;
}

async function ensureTradesBucket(admin: SupabaseClient): Promise<void> {
    if (bucketVerified) return;

    const { data, error } = await admin.storage.getBucket(TRADES_BUCKET);
    if (data && !error) {
        bucketVerified = true;
        return;
    }

    const { error: createErr } = await admin.storage.createBucket(
        TRADES_BUCKET,
        {
            public: false,
            fileSizeLimit: 65536,
        }
    );

    if (
        createErr &&
        !createErr.message.toLowerCase().includes('already exists')
    ) {
        throw createErr;
    }

    bucketVerified = true;
}

async function downloadFolderOffers(
    admin: SupabaseClient,
    folder: 'pending' | 'history',
    limit: number
): Promise<TradeOffer[]> {
    const { data: files, error } = await admin.storage
        .from(TRADES_BUCKET)
        .list(folder, {
            limit,
            sortBy: { column: 'created_at', order: 'desc' },
        });

    if (error || !files || files.length === 0) {
        return [];
    }

    const jsonFiles = files.filter((f) => f.name.endsWith('.json'));
    const downloaded = await Promise.all(
        jsonFiles.map(async (file) => {
            const { data: blob, error: dlErr } = await admin.storage
                .from(TRADES_BUCKET)
                .download(`${folder}/${file.name}`);
            if (dlErr || !blob) return null;
            try {
                const text = await blob.text();
                return JSON.parse(text) as TradeOffer;
            } catch {
                return null;
            }
        })
    );

    return downloaded
        .filter((item): item is TradeOffer => item !== null)
        .sort(
            (a, b) =>
                new Date(b.createdAt).getTime() -
                new Date(a.createdAt).getTime()
        );
}

export async function listStoredTrades(admin: SupabaseClient): Promise<{
    pending: TradeOffer[];
    history: TradeOffer[];
}> {
    if (await hasNativeTradesTable(admin)) {
        const [{ data: pendingRows }, { data: historyRows }] =
            await Promise.all([
                admin
                    .from('trades')
                    .select('*')
                    .eq('status', 'pending')
                    .order('created_at', { ascending: false })
                    .limit(100),
                admin
                    .from('trades')
                    .select('*')
                    .neq('status', 'pending')
                    .order('resolved_at', { ascending: false })
                    .limit(60),
            ]);

        return {
            pending: ((pendingRows as SqlTradeRow[]) || []).map(
                mapSqlRowToOffer
            ),
            history: ((historyRows as SqlTradeRow[]) || []).map(
                mapSqlRowToOffer
            ),
        };
    }

    await ensureTradesBucket(admin);
    const [pending, history] = await Promise.all([
        downloadFolderOffers(admin, 'pending', 100),
        downloadFolderOffers(admin, 'history', 50),
    ]);

    return { pending, history };
}

export async function getPendingTradeById(
    admin: SupabaseClient,
    tradeId: string
): Promise<TradeOffer | null> {
    if (await hasNativeTradesTable(admin)) {
        const { data, error } = await admin
            .from('trades')
            .select('*')
            .eq('id', tradeId)
            .eq('status', 'pending')
            .single();
        if (error || !data) return null;
        return mapSqlRowToOffer(data as SqlTradeRow);
    }

    await ensureTradesBucket(admin);
    const { data: blob, error } = await admin.storage
        .from(TRADES_BUCKET)
        .download(`pending/${tradeId}.json`);

    if (error || !blob) return null;
    try {
        const text = await blob.text();
        const parsed = JSON.parse(text) as TradeOffer;
        return parsed.status === 'pending' ? parsed : null;
    } catch {
        return null;
    }
}

export async function createTradeRecord(
    admin: SupabaseClient,
    offer: TradeOffer
): Promise<void> {
    if (await hasNativeTradesTable(admin)) {
        const { error } = await admin.from('trades').insert({
            id: offer.id,
            sender_id: offer.senderId,
            sender_username: offer.senderUsername,
            receiver_id: offer.receiverId,
            receiver_username: offer.receiverUsername,
            offered_card_ids: offer.offeredCardIds,
            requested_card_ids: offer.requestedCardIds,
            message: offer.message,
            status: offer.status,
            created_at: offer.createdAt,
            resolved_at: offer.resolvedAt,
            accepted_by_id: offer.acceptedById,
            accepted_by_username: offer.acceptedByUsername,
        });
        if (error) throw error;
        return;
    }

    await ensureTradesBucket(admin);
    const payload = JSON.stringify(offer);
    const { error } = await admin.storage
        .from(TRADES_BUCKET)
        .upload(`pending/${offer.id}.json`, payload, {
            contentType: 'application/json',
            upsert: false,
        });

    if (error) throw error;
}

export async function resolveTradeRecord(
    admin: SupabaseClient,
    offer: TradeOffer
): Promise<void> {
    if (await hasNativeTradesTable(admin)) {
        const { error } = await admin
            .from('trades')
            .update({
                status: offer.status,
                resolved_at: offer.resolvedAt,
                accepted_by_id: offer.acceptedById,
                accepted_by_username: offer.acceptedByUsername,
            })
            .eq('id', offer.id);
        if (error) throw error;
        return;
    }

    await ensureTradesBucket(admin);
    const payload = JSON.stringify(offer);

    const { error: uploadErr } = await admin.storage
        .from(TRADES_BUCKET)
        .upload(`history/${offer.id}.json`, payload, {
            contentType: 'application/json',
            upsert: true,
        });

    if (uploadErr) throw uploadErr;

    const { error: removeErr } = await admin.storage
        .from(TRADES_BUCKET)
        .remove([`pending/${offer.id}.json`]);

    if (removeErr) {
        console.warn('Avertissement suppression offre pending:', removeErr);
    }
}
