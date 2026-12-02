-- 038 · Przelot między lądowiskami po niskiej orbicie (migracja api/migracje/131_przelot_orbitalny.sql) — 02|12|16.
-- Gdzie: TYLKO hololink (gra właściwa), nie hololink_i1. Po 037.
-- Przelot statku z lądowiska na inne lądowisko tej samej planety po niskiej orbicie (narzedzia/planety/MECHANIKA.md 34,
-- api/ladowanie.php). Wymaga 046 (lot w atmosferze) i 035 (ladowanie_cel_id).
--   mapa_obiekty.atm_rodzaj: nowa wartość 'przelot' — wznoszenie z lądowiska, łuk wielkiego koła z prędkością orbitalną
--     (atm_szer0, atm_dl0 → atm_szer1, atm_dl1), zejście nad lądowiskiem docelowym (ladowanie_cel_id). MODIFY można powtórzyć.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE mapa_obiekty
  MODIFY COLUMN atm_rodzaj ENUM('ladowanie','start','przelot') NULL;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v131-przelot-orbitalny', 'Przelot statku między lądowiskami planety po niskiej orbicie (atm_rodzaj przelot)')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
