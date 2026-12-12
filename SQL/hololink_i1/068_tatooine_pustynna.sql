-- 068 · Tatooine pustynna (migracja api/migracje/149_tatooine_pustynna.sql).
-- Tatooine: w całości pustynna — 12|12|26.
-- Gdzie: hololink_i1. Ponowne wykonanie jest bezpieczne.
-- Typ planety „pustynna” (okno okrętu, mapa, sceny).

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO planety_gry (planeta_id, typ_planety)
SELECT id, 'pustynna' FROM mapa_planety WHERE nazwa = 'Tatooine'
ON DUPLICATE KEY UPDATE typ_planety = 'pustynna';

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v149-tatooine-pustynna', 'Tatooine w całości pustynna, z burzami piaskowymi')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
