-- 115 · Widok z okna wybierany w bazie: kolumna lokalizacje.widok (źródło: api/migracje/190_widok_lokacji.sql).
-- Gdzie: hololink i hololink_i1. Razem z api/sceny.php i js/rdzen. Na końcu kontrola: ma pokazać 1 wiersz (widok). Ponowne wykonanie bezpieczne.
-- Najpierw kliknij w phpMyAdmin nazwę bazy po lewej (hololink albo hololink_i1, nie information_schema), dopiero potem Import albo SQL.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Strażnik: w złej bazie to zapytanie kończy się błędem o nieznanej tabeli lokalizacje i nic dalej się nie wykona.
SELECT id FROM lokalizacje LIMIT 0;

DROP PROCEDURE IF EXISTS p_190_widok;
DELIMITER $$
CREATE PROCEDURE p_190_widok()
BEGIN
  DECLARE CONTINUE HANDLER FOR 1060 BEGIN END;   -- kolumna już jest
  ALTER TABLE lokalizacje ADD COLUMN widok VARCHAR(60) NULL COMMENT 'klucz widoku z okna: WIDOKI_MIEJSC w js/rdzen/scena.js';
END$$
DELIMITER ;
CALL p_190_widok();
DROP PROCEDURE p_190_widok;

SHOW COLUMNS FROM lokalizacje LIKE 'widok';
