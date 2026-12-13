-- 069 · Prawdziwy obwód planet pustynnych (migracja api/migracje/150_prawdziwy_obwod.sql).
-- Prawdziwy obwód planet pustynnych — 13|12|26 (narzedzia/planety/MECHANIKA.md 37).
-- Gdzie: hololink. Ponowne wykonanie jest bezpieczne.
-- Planety pustynne bez mórz z wpisem w edytorze MG dostają e = 1 (obwód ze średnicy, np. Tatooine 32 877 km). Pustynne bez wpisu
-- mają prawdziwy obwód z kodu (POWIERZCHNIA_Z_TYPU w api/planety_mg.php). Ziarno i reszta ustawień zostają.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO planety_powierzchnia_historia (planeta_id, ziarno, parametry, zmienil_login, zmieniono_utc, zastapil_login, zastapiono_utc)
SELECT planeta_id, ziarno, parametry, zmienil_login, zmieniono_utc, 'sql-069', UTC_TIMESTAMP()
FROM planety_powierzchnia
WHERE JSON_EXTRACT(parametry, '$.y') = 1 AND JSON_EXTRACT(parametry, '$.v') = 1 AND JSON_EXTRACT(parametry, '$.e') IS NULL;

UPDATE planety_powierzchnia
SET parametry = JSON_SET(parametry, '$.e', 1), zmienil_login = 'sql-069', zmieniono_utc = UTC_TIMESTAMP()
WHERE JSON_EXTRACT(parametry, '$.y') = 1 AND JSON_EXTRACT(parametry, '$.v') = 1 AND JSON_EXTRACT(parametry, '$.e') IS NULL;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v150-prawdziwy-obwod', 'Planety pustynne bez mórz: prawdziwy obwód')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
