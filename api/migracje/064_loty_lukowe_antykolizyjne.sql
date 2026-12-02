-- Zapis trasy lotu podświetlnego jako punktów stycznych omijających planety i gwiazdy.
-- Dzięki temu mapa, pokład i przerwanie lotu korzystają z tej samej krzywej.
USE hololink;
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Kolumna warunkowo (information_schema), żeby migrację można było bezpiecznie ponowić.
SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'mapa_obiekty' AND column_name = 'lot_trasa_json');
SET @sql := IF(@jest = 0, 'ALTER TABLE mapa_obiekty ADD COLUMN lot_trasa_json MEDIUMTEXT NULL AFTER lot_cel_ky', 'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v64-loty-lukowe-antykolizyjne', 'Trasy lotów podświetlnych omijają ciała układu łukiem')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
