-- 075 · Wyprawy: eskorta szturmowców (źródło: api/migracje/155_wyprawy_eskorta.sql).
-- Gdzie: tylko hololink, po 072. Ponowne wykonanie bezpieczne.
-- Wyprawy: eskorta szturmowców (premium, api/wyprawy.php i js/rdzen/misje/eskorta.js).
--   eskorta: 1 = kompanami są szturmowcy ochraniający oficera Imperium, 0 = niezależni poszukiwacze. Ustawia MG w aplikacji „Wyprawa”.
-- Ponowne wykonanie bezpieczne.

SET @brak := (SELECT COUNT(*) = 0 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'wyprawy' AND COLUMN_NAME = 'eskorta');
SET @sql := IF(@brak, 'ALTER TABLE wyprawy ADD COLUMN eskorta TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER medpakiety', 'DO 0');
PREPARE zmiana FROM @sql;
EXECUTE zmiana;
DEALLOCATE PREPARE zmiana;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v155-wyprawy-eskorta', 'Wyprawy: eskorta szturmowców (premium)')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
