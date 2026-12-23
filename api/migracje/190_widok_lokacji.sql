-- 190 · Widok z okna wybierany w bazie: lokalizacje.widok = klucz z WIDOKI_MIEJSC (js/rdzen/scena.js).
-- Dziedziczą go miejsca wewnątrz lokacji (rodzic_id), chyba że mają własny. Czyta scena_widok_miejsca (api/sceny.php).
-- Ponowne wykonanie bezpieczne.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'lokalizacje' AND column_name = 'widok');
SET @sql := IF(@jest = 0,
  'ALTER TABLE lokalizacje ADD COLUMN widok VARCHAR(60) NULL COMMENT ''klucz widoku z okna: WIDOKI_MIEJSC w js/rdzen/scena.js''',
  'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v190-widok-lokacji', 'Lokacje: kolumna widok (klucz widoku z okna)')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
