-- 079 · Wyprawy: ulepszenia zbroi w warsztacie (źródło: api/migracje/159_wyprawy_zbroja.sql).
-- Gdzie: tylko hololink, po 078. Najpierw wgrać pliki. Ponowne wykonanie bezpieczne.
-- Wyprawy: ulepszenia zbroi w warsztacie (js/rdzen/misje/ubior.js, wzm; api/wyprawy.php zdarzenie „ulepsz”).
--   wyprawy_rzeczy.ulepszenia: JSON {miejsce: materiał}, np. {"barki:l": "plyty", "gora": "skoraD"}. NULL = bez ulepszeń.
--   Miejsca parzyste (barki, ramiona, przedramię, uda, kolana, golenie, buty) mają osobno lewe i prawe.
-- Nowe zdarzenia „uchwyt” (broń w ręku i przy pasie) i „plecak” (zdjęty plecak) zapisują się w plecaku postaci, bez zmian w tabelach.
-- Wykonać po wgraniu plików. Ponowne wykonanie bezpieczne.

SET @brak := (SELECT COUNT(*) = 0 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'wyprawy_rzeczy' AND COLUMN_NAME = 'ulepszenia');
SET @sql := IF(@brak, 'ALTER TABLE wyprawy_rzeczy ADD COLUMN ulepszenia TEXT NULL AFTER krysztaly', 'DO 0');
PREPARE zmiana FROM @sql;
EXECUTE zmiana;
DEALLOCATE PREPARE zmiana;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v159-wyprawy-zbroja', 'Wyprawy: ulepszenia zbroi w warsztacie')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
