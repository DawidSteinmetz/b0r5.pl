-- 117 · Miejsca na tarczy planety: kolumna lokalizacje.na_mapie (źródło: api/migracje/191_miejsca_na_mapie.sql).
-- Gdzie: hololink i hololink_i1. Razem z api/sceny.php, api/ruch.php i js/aplikacje/mapa.js. Na końcu kontrola: ma pokazać 1 wiersz (na_mapie). Ponowne wykonanie bezpieczne.
-- Najpierw kliknij w phpMyAdmin nazwę bazy po lewej (hololink albo hololink_i1, nie information_schema), dopiero potem Import albo SQL.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Strażnik: w złej bazie to zapytanie kończy się błędem o nieznanej tabeli lokalizacje i nic dalej się nie wykona.
SELECT id FROM lokalizacje LIMIT 0;

DROP PROCEDURE IF EXISTS p_191_na_mapie;
DELIMITER $$
CREATE PROCEDURE p_191_na_mapie()
BEGIN
  DECLARE CONTINUE HANDLER FOR 1060 BEGIN END;   -- kolumna już jest
  ALTER TABLE lokalizacje ADD COLUMN na_mapie TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = znacznik na tarczy planety (mapa)';
END$$
DELIMITER ;
CALL p_191_na_mapie();
DROP PROCEDURE p_191_na_mapie;

SHOW COLUMNS FROM lokalizacje LIKE 'na_mapie';
