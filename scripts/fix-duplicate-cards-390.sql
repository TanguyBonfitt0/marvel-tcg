-- ============================================================================
-- MARVEL TCG — Transfert sans perte des doublons (> 390 -> 1..390) & Nettoyage
-- ============================================================================
-- Ce script (également exécuté automatiquement côté serveur par l'application) :
-- 1. Associe chaque carte doublon (id > 390, ex: 709 Watcher) à sa vraie carte
--    officielle parmi les 390 premières (id <= 390, ex: 372 Watcher).
-- 2. Transfère toutes les trouvailles des joueurs (`public.user_cards`) de l'ID
--    doublon (> 390) vers le vrai ID (1..390) en additionnant les quantités si le
--    joueur possédait déjà les deux versions, ou en créant la ligne s'il n'avait
--    que la version doublon.
-- 3. Met à jour les éventuels échanges (`trade_offers`) et decks (`arena_decks`).
-- 4. Supprime définitivement toutes les cartes doublons (`id > 390`) de `public.cards`.
-- ============================================================================

BEGIN;

-- 1. Table temporaire de correspondance dup_id (> 390) -> canon_id (1..390)
-- Match uniquement sur (name + full_name) identiques ou image_url identique
-- (permet d'avoir des variantes comme Captain America - Sam Wilson vs Steve Rogers).
CREATE TEMP TABLE _dup_card_mapping ON COMMIT DROP AS
SELECT DISTINCT ON (dup.id)
    dup.id AS dup_id,
    canon.id AS canon_id,
    dup.name AS card_name
FROM public.cards AS dup
JOIN public.cards AS canon
    ON canon.id <= 390
   AND (
        (
            LOWER(TRIM(canon.name)) = LOWER(TRIM(dup.name))
            AND COALESCE(LOWER(TRIM(canon.full_name)), '') = COALESCE(LOWER(TRIM(dup.full_name)), '')
        )
        OR LOWER(TRIM(canon.image_url)) = LOWER(TRIM(dup.image_url))
   )
WHERE dup.id > 390
ORDER BY
    dup.id,
    CASE
        WHEN LOWER(TRIM(canon.name)) = LOWER(TRIM(dup.name))
         AND COALESCE(LOWER(TRIM(canon.full_name)), '') = COALESCE(LOWER(TRIM(dup.full_name)), '') THEN 1
        ELSE 2
    END,
    canon.id ASC;

-- 2. Agréger les quantités possédées sur les IDs doublons (> 390) par (user_id, canon_id)
CREATE TEMP TABLE _user_card_transfers ON COMMIT DROP AS
SELECT
    uc.user_id,
    m.canon_id,
    SUM(uc.quantity)::INT AS add_quantity
FROM public.user_cards AS uc
JOIN _dup_card_mapping AS m
    ON m.dup_id = uc.card_id
WHERE uc.quantity > 0
GROUP BY uc.user_id, m.canon_id;

-- 2a. Si le joueur possédait déjà la vraie carte (1..390), additionner la quantité
UPDATE public.user_cards AS target
SET quantity = target.quantity + t.add_quantity
FROM _user_card_transfers AS t
WHERE target.user_id = t.user_id
  AND target.card_id = t.canon_id;

-- 2b. Si le joueur n'avait QUE la version doublon (> 390), lui créer sa vraie carte (1..390)
INSERT INTO public.user_cards (user_id, card_id, quantity)
SELECT
    t.user_id,
    t.canon_id,
    t.add_quantity
FROM _user_card_transfers AS t
WHERE NOT EXISTS (
    SELECT 1
    FROM public.user_cards AS existing
    WHERE existing.user_id = t.user_id
      AND existing.card_id = t.canon_id
);

-- 2c. Supprimer les anciennes lignes doublons (> 390) de `user_cards` maintenant transférées
DELETE FROM public.user_cards
WHERE card_id IN (SELECT dup_id FROM _dup_card_mapping);

-- 3. Mettre à jour `trade_offers` et `arena_decks` si ces tables existent
DO $$
BEGIN
    IF to_regclass('public.trade_offers') IS NOT NULL THEN
        UPDATE public.trade_offers AS tr
        SET
            offered_card_ids = ARRAY(
                SELECT COALESCE(m.canon_id, elem)
                FROM unnest(tr.offered_card_ids) WITH ORDINALITY AS u(elem, ord)
                LEFT JOIN _dup_card_mapping AS m ON m.dup_id = u.elem
                ORDER BY u.ord
            ),
            requested_card_ids = ARRAY(
                SELECT COALESCE(m.canon_id, elem)
                FROM unnest(tr.requested_card_ids) WITH ORDINALITY AS u(elem, ord)
                LEFT JOIN _dup_card_mapping AS m ON m.dup_id = u.elem
                ORDER BY u.ord
            )
        WHERE EXISTS (
            SELECT 1 FROM unnest(tr.offered_card_ids || tr.requested_card_ids) AS x WHERE x > 390
        );
    END IF;

    IF to_regclass('public.arena_decks') IS NOT NULL THEN
        UPDATE public.arena_decks AS ad
        SET
            card_ids = ARRAY(
                SELECT COALESCE(m.canon_id, elem)
                FROM unnest(ad.card_ids) WITH ORDINALITY AS u(elem, ord)
                LEFT JOIN _dup_card_mapping AS m ON m.dup_id = u.elem
                ORDER BY u.ord
            )
        WHERE EXISTS (
            SELECT 1 FROM unnest(ad.card_ids) AS x WHERE x > 390
        );
    END IF;
END $$;

-- 4. Supprimer uniquement les cartes confirmées comme doublons (jamais une nouvelle carte perso #391+)
DELETE FROM public.cards AS c
WHERE c.id IN (SELECT dup_id FROM _dup_card_mapping)
  AND NOT EXISTS (
      SELECT 1 FROM public.user_cards AS uc WHERE uc.card_id = c.id
  );

COMMIT;
