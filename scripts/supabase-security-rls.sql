-- ============================================================================
-- MARVEL TCG — Durcissement Sécurité RLS (Row Level Security) Supabase
-- ============================================================================
-- Exécute ce script dans le SQL Editor de Supabase pour bloquer toute triche
-- directe via la clé publique `NEXT_PUBLIC_SUPABASE_ANON_KEY` (modification
-- de crédits, ajout de cartes, falsification d'échanges ou de matchs PvP).
--
-- Architecture :
-- - Le navigateur (rôles `anon` / `authenticated`) peut UNIQUEMENT LIRE :
--     * le catalogue public `cards`
--     * SON PROPRE profil `profiles` (id = auth.uid())
--     * SON PROPRE inventaire `user_cards` (user_id = auth.uid())
-- - Toutes les écritures (boosters, forge, échanges, arène, profil RGPD)
--   passent exclusivement par les routes API Next.js avec `service_role`.
-- ============================================================================

-- 1. Table `cards` : lecture publique uniquement, aucune écriture client
ALTER TABLE public.cards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cards_select_public" ON public.cards;
DROP POLICY IF EXISTS "cards_insert_authenticated" ON public.cards;
DROP POLICY IF EXISTS "cards_update_authenticated" ON public.cards;
DROP POLICY IF EXISTS "cards_delete_authenticated" ON public.cards;

CREATE POLICY "cards_select_public"
    ON public.cards
    FOR SELECT
    TO anon, authenticated
    USING (
        id <= 393
        OR now() >= timestamptz '2026-12-16 00:00:00+01'
    );

REVOKE INSERT, UPDATE, DELETE ON public.cards FROM anon, authenticated;

-- 2. Table `profiles` : lecture de SON propre profil uniquement, aucune écriture directe
--    (empêche un joueur de s'ajouter des crédits ou réinitialiser `last_free_pack`)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_delete_own" ON public.profiles;

CREATE POLICY "profiles_select_own"
    ON public.profiles
    FOR SELECT
    TO authenticated
    USING (auth.uid() = id);

REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM anon, authenticated;

-- 3. Table `user_cards` : lecture de SON propre inventaire uniquement, aucune écriture directe
--    (empêche un joueur de s'injecter des cartes Mythiques ou modifier ses quantités)
ALTER TABLE public.user_cards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_cards_select_own" ON public.user_cards;
DROP POLICY IF EXISTS "user_cards_insert_own" ON public.user_cards;
DROP POLICY IF EXISTS "user_cards_update_own" ON public.user_cards;
DROP POLICY IF EXISTS "user_cards_delete_own" ON public.user_cards;

CREATE POLICY "user_cards_select_own"
    ON public.user_cards
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

REVOKE INSERT, UPDATE, DELETE ON public.user_cards FROM anon, authenticated;

-- 4. Table optionnelle `trades` : accès exclusif au backend (`service_role`)
DO $$
BEGIN
    IF to_regclass('public.trades') IS NOT NULL THEN
        EXECUTE 'ALTER TABLE public.trades ENABLE ROW LEVEL SECURITY';
        EXECUTE 'REVOKE ALL ON public.trades FROM anon, authenticated';
    END IF;
END $$;

-- 5. Table optionnelle `arena_matches` : accès exclusif au backend (`service_role`)
--    (empêche un adversaire de lire la main cachée de l'autre joueur dans `state_json`)
DO $$
BEGIN
    IF to_regclass('public.arena_matches') IS NOT NULL THEN
        EXECUTE 'ALTER TABLE public.arena_matches ENABLE ROW LEVEL SECURITY';
        EXECUTE 'REVOKE ALL ON public.arena_matches FROM anon, authenticated';
    END IF;
END $$;
