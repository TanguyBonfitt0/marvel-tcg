-- ============================================================================
-- MARVEL TCG — Tables Arène Tactique 5 Tours & PvP Realtime (Optionnel)
-- ============================================================================
-- Note : Le jeu fonctionne immédiatement sans exécuter ce script grâce au
-- stockage automatique dans le coffre privé `marvel-tcg-arena` + Supabase Realtime Broadcast.
-- Exécuter ce script active en plus la persistance relationnelle SQL `arena_matches`.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.arena_matches (
    id UUID PRIMARY KEY,
    room_code TEXT NOT NULL UNIQUE,
    is_public BOOLEAN NOT NULL DEFAULT TRUE,
    mode TEXT NOT NULL DEFAULT 'pvp' CHECK (mode IN ('ai', 'pvp')),
    status TEXT NOT NULL CHECK (status IN ('waiting_opponent', 'in_progress', 'finished')),
    player_a_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    player_b_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    winner TEXT CHECK (winner IN ('playerA', 'playerB', 'draw')),
    state_json JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_arena_matches_room_code ON public.arena_matches (room_code);
CREATE INDEX IF NOT EXISTS idx_arena_matches_open ON public.arena_matches (status, is_public, created_at DESC);

ALTER PUBLICATION supabase_realtime ADD TABLE public.arena_matches;

-- Sécurité : accès exclusif via le backend Next.js (`service_role`) pour protéger les mains cachées dans `state_json`
ALTER TABLE public.arena_matches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.arena_matches FROM anon, authenticated;
