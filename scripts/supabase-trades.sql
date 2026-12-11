-- Optionnel : Le système d'échanges fonctionne nativement sans migration grâce au coffre privé
-- Supabase Storage (`marvel-tcg-trades`). Si vous souhaitez basculer vers une table PostgreSQL dédiée,
-- exécutez simplement ce script dans le SQL Editor de Supabase : l'application la détectera automatiquement.

CREATE TABLE IF NOT EXISTS public.trades (
    id UUID PRIMARY KEY,
    sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    sender_username TEXT NOT NULL,
    receiver_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    receiver_username TEXT,
    offered_card_ids INTEGER[] NOT NULL,
    requested_card_ids INTEGER[] NOT NULL,
    message TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ,
    accepted_by_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    accepted_by_username TEXT
);

CREATE INDEX IF NOT EXISTS idx_trades_status_created ON public.trades (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_trades_sender ON public.trades (sender_id);
CREATE INDEX IF NOT EXISTS idx_trades_receiver ON public.trades (receiver_id);

-- Sécurité : accès exclusif via le backend Next.js (`service_role`)
ALTER TABLE public.trades ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.trades FROM anon, authenticated;
