-- 115 · Widok z okna wybierany w bazie: kolumna lokalizacje.widok (źródło: api/migracje/190_widok_lokacji.sql).
-- Gdzie: hololink i hololink_i1. Razem z api/sceny.php i js/rdzen. Na końcu kontrola: ma pokazać 1 wiersz. Ponowne wykonanie bezpieczne.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'lokalizacje' AND column_name = 'widok');
SET @sql := IF(@jest = 0,
  'ALTER TABLE lokalizacje ADD COLUMN widok VARCHAR(60) NULL COMMENT ''klucz widoku z okna: WIDOKI_MIEJSC w js/rdzen/scena.js''',
  'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SELECT column_name, column_type FROM information_schema.columns
WHERE table_schema = DATABASE() AND table_name = 'lokalizacje' AND column_name = 'widok';
