-- ============================================================================
-- MARVEL TCG — Migration BDD : Système de Cartes Bâtiments (`card_type`)
-- ============================================================================
-- Exécute ce script dans le SQL Editor de Supabase (idempotent / sans danger).
-- 1. Ajoute la colonne `card_type` ('character' | 'building') sur `public.cards`
--    avec 'character' par défaut pour toutes les cartes existantes.
-- 2. Pose une contrainte CHECK stricte et un index pour filtrer rapidement
--    les catalogues Personnages / Bâtiments et les tirages de boosters.
-- 3. Fournit un modèle d'insertion prêt à l'emploi pour les premières cartes
--    Bâtiments (Avengers Tower, Baxter Building, Aunt May's House, etc.).
-- ============================================================================

-- 1. Ajout de la colonne `card_type` (toutes les cartes existantes restent en 'character')
ALTER TABLE public.cards
    ADD COLUMN IF NOT EXISTS card_type TEXT NOT NULL DEFAULT 'character';

-- 2. Sécurité : s'assurer qu'aucune ligne existante n'a de valeur nulle ou vide
UPDATE public.cards
SET card_type = 'character'
WHERE card_type IS NULL OR btrim(card_type) = '';

-- 3. Contrainte CHECK stricte ('character' ou 'building') — idempotente
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'cards_card_type_check'
          AND conrelid = 'public.cards'::regclass
    ) THEN
        ALTER TABLE public.cards
            ADD CONSTRAINT cards_card_type_check
            CHECK (card_type IN ('character', 'building'));
    END IF;
END $$;

-- 4. Index sur `card_type` (et combo `card_type, rarity`) pour accélérer les tirages et l'Album
CREATE INDEX IF NOT EXISTS idx_cards_card_type
    ON public.cards (card_type);

CREATE INDEX IF NOT EXISTS idx_cards_card_type_rarity
    ON public.cards (card_type, rarity);

-- 5. Vérification rapide après migration (optionnel)
-- SELECT card_type, COUNT(*) AS total FROM public.cards GROUP BY card_type;

-- ============================================================================
-- MODÈLE D'INSERTION — Premières cartes Bâtiments Marvel
-- ============================================================================
-- Conseil ID : démarre à 1001+ pour ne jamais entrer en conflit avec les cartes
-- Personnages existantes (#1..#390+ et ajouts perso).
-- Remplace les `image_url` par tes visuels hébergés (ou `/cards-extra/...`).
-- Décommente le bloc INSERT ci-dessous dès que tes visuels sont prêts !
-- ============================================================================

/*
INSERT INTO public.cards (
    id,
    name,
    full_name,
    image_url,
    alignment,
    intelligence,
    strength,
    speed,
    durability,
    power,
    combat,
    rarity,
    card_type
)
VALUES
    (
        1001,
        'Avengers Tower',
        '200 Park Avenue, Manhattan (QG des Avengers)',
        '/cards-extra/avengers-tower.webp',
        'good',
        95,
        82,
        45,
        92,
        88,
        78,
        'legendary',
        'building'
    ),
    (
        1002,
        'Baxter Building',
        '42nd Street & Madison Ave (QG des Quatre Fantastiques)',
        '/cards-extra/baxter-building.webp',
        'good',
        100,
        70,
        52,
        86,
        90,
        64,
        'epic',
        'building'
    ),
    (
        1003,
        'Aunt May''s House',
        '20 Ingram Street, Forest Hills, Queens',
        '/cards-extra/aunt-mays-house.webp',
        'good',
        62,
        35,
        30,
        48,
        28,
        32,
        'common',
        'building'
    ),
    (
        1004,
        'Sanctum Sanctorum',
        '177A Bleecker Street, Greenwich Village',
        '/cards-extra/sanctum-sanctorum.webp',
        'good',
        96,
        65,
        60,
        94,
        100,
        72,
        'mythic',
        'building'
    ),
    (
        1005,
        'Castle Doom',
        'Doomstadt, Latvérie (Forteresse de Victor von Doom)',
        '/cards-extra/castle-doom.webp',
        'bad',
        98,
        88,
        40,
        96,
        95,
        85,
        'legendary',
        'building'
    ),
    (
        1006,
        'The Daily Bugle',
        '39th Street & 2nd Ave, Manhattan',
        '/cards-extra/daily-bugle.webp',
        'neutral',
        78,
        42,
        55,
        58,
        34,
        40,
        'rare',
        'building'
    )
ON CONFLICT (id) DO NOTHING;
*/
