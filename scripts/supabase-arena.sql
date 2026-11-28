-- Optionnel : L'Arène 3v3 sauvegarde nativement les decks sans migration SQL grâce au coffre privé
-- Supabase Storage (`marvel-tcg-arena`). Exécutez ce script dans le SQL Editor de Supabase
-- pour activer les tables SQL natives `arena_decks` et `arena_matches` ainsi que Supabase Realtime PvP.

CREATE TABLE IF NOT EXISTS public.arena_decks (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    username TEXT NOT NULL,
    name TEXT NOT NULL,
    camp TEXT NOT NULL CHECK (camp IN ('good', 'bad', 'neutral')),
    card_ids INTEGER[] NOT NULL,
    starter_card_ids INTEGER[] NOT NULL,
    total_ovr INTEGER NOT NULL CHECK (total_ovr <= 450),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_arena_decks_user ON public.arena_decks (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.arena_matches (
    id UUID PRIMARY KEY,
    mode TEXT NOT NULL DEFAULT 'pvp' CHECK (mode IN ('ai', 'pvp')),
    status TEXT NOT NULL CHECK (status IN ('waiting_opponent', 'selecting_starters', 'in_progress', 'finished')),
    player_a_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    player_b_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    winner_side TEXT CHECK (winner_side IN ('playerA', 'playerB', 'draw')),
    state_json JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_arena_matches_status ON public.arena_matches (status, updated_at DESC);

-- Active la synchronisation temps réel Supabase Realtime pour le mode PvP en direct
ALTER PUBLICATION supabase_realtime ADD TABLE public.arena_matches;
