import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
    createAdminSupabaseClient,
    hasServiceRoleKey,
} from '@/lib/supabase/admin';
import { fetchLiveCatalogCards } from '@/lib/server-cards';
import { deduplicateInventoryItems } from '@/lib/trade-helpers';
import {
    deleteUserArenaDeck,
    listUserArenaDecks,
    saveUserArenaDeck,
} from '@/lib/arena-store';
import {
    STARTER_CARDS_COUNT,
    validateArenaDeck,
} from '@/services/battle-engine';
import {
    AlignmentCamp,
    ArenaDeck,
    MarvelCard,
    PlayerProfile,
} from '@/types/tcg';

export const dynamic = 'force-dynamic';

const MAX_SAVED_DECKS_PER_USER = 5;

const NO_STORE_HEADERS = {
    'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
};

export async function GET() {
    try {
        if (!isSupabaseConfigured()) {
            return NextResponse.json(
                {
                    configured: false,
                    decks: [],
                    ownedCards: [],
                    catalogCards: [],
                    viewerProfile: null,
                },
                { headers: NO_STORE_HEADERS }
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

        const db = hasServiceRoleKey() ? createAdminSupabaseClient() : supabase;

        const [
            { cards: catalogCards, cardMap },
            { data: prof },
            { data: invRows },
            decks,
        ] = await Promise.all([
            fetchLiveCatalogCards(db),
            db.from('profiles').select('*').eq('id', user.id).single(),
            db
                .from('user_cards')
                .select('card_id, quantity')
                .eq('user_id', user.id)
                .gt('quantity', 0)
                .order('card_id', { ascending: true })
                .range(0, 4999),
            hasServiceRoleKey()
                ? listUserArenaDecks(createAdminSupabaseClient(), user.id)
                : Promise.resolve([]),
        ]);

        const cleanInv = deduplicateInventoryItems(
            (invRows || []).map((r) => ({
                cardId: r.card_id,
                quantity: r.quantity,
            })),
            cardMap
        );

        const ownedCards: MarvelCard[] = cleanInv
            .map((item) => cardMap.get(item.cardId))
            .filter((c): c is MarvelCard => Boolean(c));

        return NextResponse.json(
            {
                configured: true,
                serviceRoleMissing: !hasServiceRoleKey(),
                decks,
                ownedCards,
                catalogCards,
                viewerProfile: (prof as PlayerProfile) ?? null,
            },
            { headers: NO_STORE_HEADERS }
        );
    } catch (err) {
        console.error('Erreur GET /api/arena/decks:', err);
        return NextResponse.json(
            { error: 'Impossible de charger tes decks d’arène.' },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}

export async function POST(request: Request) {
    try {
        if (!isSupabaseConfigured() || !hasServiceRoleKey()) {
            return NextResponse.json(
                {
                    error: 'Clé serveur SUPABASE_SERVICE_ROLE_KEY requise pour sauvegarder un deck.',
                },
                { status: 503 }
            );
        }

        const body = await request.json().catch(() => ({}));
        const rawId =
            typeof body.id === 'string' && body.id.trim()
                ? body.id.trim()
                : null;
        const name =
            typeof body.name === 'string' && body.name.trim()
                ? body.name.trim().slice(0, 40)
                : 'Escouade Tactique';
        const camp = body.camp as AlignmentCamp;
        const cardIds: number[] = Array.isArray(body.cardIds)
            ? body.cardIds.map(Number)
            : [];
        const starterCardIds: number[] = Array.isArray(body.starterCardIds)
            ? body.starterCardIds.map(Number)
            : [];

        if (!['good', 'bad', 'neutral'].includes(camp)) {
            return NextResponse.json(
                { error: 'Camp invalide.' },
                { status: 400 }
            );
        }

        const supabase = await createServerSupabaseClient();
        const {
            data: { user },
            error: authErr,
        } = await supabase.auth.getUser();

        if (authErr || !user) {
            return NextResponse.json(
                { error: 'Non authentifié.' },
                { status: 401 }
            );
        }

        const admin = createAdminSupabaseClient();
        const [
            { cardMap },
            { data: prof },
            { data: invRows },
            existingDecks,
        ] = await Promise.all([
            fetchLiveCatalogCards(admin),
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
            listUserArenaDecks(admin, user.id),
        ]);

        const ownedIds = new Set(
            (invRows || []).filter((r) => r.quantity > 0).map((r) => r.card_id)
        );

        const deckCards: MarvelCard[] = [];
        for (const id of cardIds) {
            if (!ownedIds.has(id)) {
                return NextResponse.json(
                    {
                        error: `Tu ne possèdes pas la carte #${id} dans ta collection.`,
                    },
                    { status: 400 }
                );
            }
            const card = cardMap.get(id);
            if (!card) {
                return NextResponse.json(
                    { error: `Carte #${id} introuvable dans le catalogue.` },
                    { status: 400 }
                );
            }
            deckCards.push(card);
        }

        const validation = validateArenaDeck(deckCards, camp);
        if (!validation.valid) {
            return NextResponse.json(
                { error: validation.errors[0] || 'Deck invalide.' },
                { status: 400 }
            );
        }

        const validStarters = starterCardIds.filter((id) =>
            cardIds.includes(id)
        );
        const normalizedStarters = Array.from(new Set(validStarters)).slice(
            0,
            STARTER_CARDS_COUNT
        );
        for (const id of cardIds) {
            if (normalizedStarters.length >= STARTER_CARDS_COUNT) break;
            if (!normalizedStarters.includes(id)) normalizedStarters.push(id);
        }

        const isUpdate =
            rawId !== null && existingDecks.some((d) => d.id === rawId);
        if (!isUpdate && existingDecks.length >= MAX_SAVED_DECKS_PER_USER) {
            return NextResponse.json(
                {
                    error: `Maximum ${MAX_SAVED_DECKS_PER_USER} decks sauvegardés. Modifie ou supprime un deck existant.`,
                },
                { status: 400 }
            );
        }

        const savedDeck: ArenaDeck = {
            id: isUpdate && rawId ? rawId : crypto.randomUUID(),
            userId: user.id,
            username: prof?.username || 'Agent',
            name,
            camp,
            cardIds,
            starterCardIds: normalizedStarters,
            totalOvr: validation.totalOvr,
            updatedAt: new Date().toISOString(),
        };

        await saveUserArenaDeck(admin, savedDeck);

        return NextResponse.json({ deck: savedDeck });
    } catch (err) {
        console.error('Erreur POST /api/arena/decks:', err);
        return NextResponse.json(
            { error: 'Erreur serveur lors de la sauvegarde du deck.' },
            { status: 500 }
        );
    }
}

export async function DELETE(request: NextRequest) {
    try {
        if (!isSupabaseConfigured() || !hasServiceRoleKey()) {
            return NextResponse.json(
                { error: 'Non configuré.' },
                { status: 503 }
            );
        }

        const deckId = request.nextUrl.searchParams.get('id');
        if (!deckId) {
            return NextResponse.json(
                { error: 'ID du deck manquant.' },
                { status: 400 }
            );
        }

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
        await deleteUserArenaDeck(admin, user.id, deckId);

        return NextResponse.json({ deleted: true });
    } catch (err) {
        console.error('Erreur DELETE /api/arena/decks:', err);
        return NextResponse.json(
            { error: 'Impossible de supprimer le deck.' },
            { status: 500 }
        );
    }
}
