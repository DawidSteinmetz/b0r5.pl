-- 068 · Tatooine pustynna (migracja api/migracje/149_tatooine_pustynna.sql).
-- Tatooine: w całości pustynna — 12|12|26.
-- Gdzie: hololink. Ponowne wykonanie jest bezpieczne.
-- Typ planety „pustynna” (okno okrętu, mapa, sceny) i wygląd zapisany w edytorze MG. Ziarno (układ terenu) zostaje.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO planety_gry (planeta_id, typ_planety)
SELECT id, 'pustynna' FROM mapa_planety WHERE nazwa = 'Tatooine'
ON DUPLICATE KEY UPDATE typ_planety = 'pustynna';

-- Wpis z edytora MG (jeśli jest): stary stan do historii, żeby działało „Cofnij” w konsoli MG.
INSERT INTO planety_powierzchnia_historia (planeta_id, ziarno, parametry, zmienil_login, zmieniono_utc, zastapil_login, zastapiono_utc)
SELECT s.planeta_id, s.ziarno, s.parametry, s.zmienil_login, s.zmieniono_utc, 'sql-068', UTC_TIMESTAMP()
FROM planety_powierzchnia s JOIN mapa_planety p ON p.id = s.planeta_id
WHERE p.nazwa = 'Tatooine' AND s.zmienil_login <> 'sql-068';

-- y 1: pustynna, v 1: sam ląd bez mórz, rzek i lodu, l 1: bez lasów, h 1: prawie bez chmur, j 4: burze piaskowe.
UPDATE planety_powierzchnia s JOIN mapa_planety p ON p.id = s.planeta_id
SET s.parametry = JSON_SET(JSON_REMOVE(s.parametry, '$.p', '$.c', '$.u', '$.o', '$.r'), '$.y', 1, '$.v', 1, '$.l', 1, '$.h', 1, '$.j', 4),
    s.zmienil_login = 'sql-068', s.zmieniono_utc = UTC_TIMESTAMP()
WHERE p.nazwa = 'Tatooine' AND s.zmienil_login <> 'sql-068';

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v149-tatooine-pustynna', 'Tatooine w całości pustynna, z burzami piaskowymi')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
