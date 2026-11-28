import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { buildPublicPlayerSummary } from '@/lib/trade-helpers';
import {
    PlayerProfile,
    PublicPlayerDetail,
    PublicPlayerInventoryItem,
} from '@/types/tcg';

interface RawUserCardRow {
    user_id: string;
    card_id: number;
    quantity: number;
}

async function fetchAllPositiveUserCards(
    admin: SupabaseClient
): Promise<RawUserCardRow[]> {
    const allRows: RawUserCardRow[] = [];
    const pageSize = 1000;
    let offset = 0;

    while (offset < 20000) {
        const { data, error } = await admin
            .from('user_cards')
            .select('user_id, card_id, quantity')
            .gt('quantity', 0)
            .range(offset, offset + pageSize - 1);

        if (error) throw error;
        const batch = (data as RawUserCardRow[]) || [];
        allRows.push(...batch);

        if (batch.length < pageSize) break;
        offset += pageSize;
    }

    return allRows;
}

export async function GET(request: NextRequest) {
    try {
        if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
            return NextResponse.json({
                configured: false,
                players: [],
                viewerId: null,
                viewerProfile: null,
                viewerInventory: [],
            });
        }

        const targetPlayerId = request.nextUrl.searchParams.get('playerId');

        const supabase = await createServerSupabaseClient();
        const {
            data: { user },
        } = await supabase.auth.getUser();
        const viewerId = user?.id ?? null;

        const admin = createAdminSupabaseClient();

        let viewerProfile: PlayerProfile | null = null;
        const viewerOwnedMap = new Map<number, number>();
        const viewerInventory: PublicPlayerInventoryItem[] = [];

        if (viewerId) {
            const [{ data: prof }, { data: viewerCards }] = await Promise.all([
                admin.from('profiles').select('*').eq('id', viewerId).single(),
                admin
                    .from('user_cards')
                    .select('card_id, quantity')
                    .eq('user_id', viewerId)
                    .gt('quantity', 0),
            ]);

            if (prof) viewerProfile = prof as PlayerProfile;
            for (const row of viewerCards || []) {
                viewerOwnedMap.set(row.card_id, row.quantity);
                viewerInventory.push({
                    cardId: row.card_id,
                    quantity: row.quantity,
                });
            }
        }

        if (targetPlayerId) {
            const [{ data: targetProf, error: profErr }, { data: targetCards }] =
                await Promise.all([
                    admin
                        .from('profiles')
                        .select('id, username, created_at')
                        .eq('id', targetPlayerId)
                        .single(),
                    admin
                        .from('user_cards')
                        .select('card_id, quantity')
                        .eq('user_id', targetPlayerId)
                        .gt('quantity', 0),
                ]);

            if (profErr || !targetProf) {
                return NextResponse.json(
                    { error: 'Joueur introuvable.' },
                    { status: 404 }
                );
            }

            const inventory: PublicPlayerInventoryItem[] = (
                targetCards || []
            ).map((r) => ({
                cardId: r.card_id,
                quantity: r.quantity,
            }));

            const summary = buildPublicPlayerSummary(
                targetProf,
                inventory,
                viewerId,
                viewerOwnedMap
            );

            const detail: PublicPlayerDetail = {
                ...summary,
                inventory,
            };

            return NextResponse.json({
                configured: true,
                player: detail,
                viewerId,
                viewerProfile,
                viewerInventory,
            });
        }

        const [{ data: profilesData, error: profilesErr }, allUserCards] =
            await Promise.all([
                admin
                    .from('profiles')
                    .select('id, username, created_at')
                    .order('created_at', { ascending: true }),
                fetchAllPositiveUserCards(admin),
            ]);

        if (profilesErr) throw profilesErr;

        const cardsByUser = new Map<string, PublicPlayerInventoryItem[]>();
        for (const row of allUserCards) {
            const list = cardsByUser.get(row.user_id) || [];
            list.push({ cardId: row.card_id, quantity: row.quantity });
            cardsByUser.set(row.user_id, list);
        }

        const summaries = (profilesData || [])
            .map((prof) =>
                buildPublicPlayerSummary(
                    prof,
                    cardsByUser.get(prof.id) || [],
                    viewerId,
                    viewerOwnedMap
                )
            )
            .sort((a, b) => {
                if (b.uniqueCount !== a.uniqueCount) {
                    return b.uniqueCount - a.uniqueCount;
                }
                return b.totalCards - a.totalCards;
            });

        return NextResponse.json({
            configured: true,
            players: summaries,
            viewerId,
            viewerProfile,
            viewerInventory,
        });
    } catch (err) {
        console.error('Erreur GET /api/players:', err);
        return NextResponse.json(
            { error: 'Impossible de charger la liste des joueurs.' },
            { status: 500 }
        );
    }
}
