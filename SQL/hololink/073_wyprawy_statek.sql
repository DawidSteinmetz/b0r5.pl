-- 073 · Wyprawy: statek kuriera zmienia lądowisko (źródło: api/migracje/153_wyprawy_statek.sql).
-- Gdzie: tylko hololink, po 072. Ponowne wykonanie bezpieczne.
-- Wyprawy: statek kuriera może odlecieć z pierwszego lądowiska (api/wyprawy.php, zdarzenia „lot” i „wezwij”).
--   stat_x, stat_y: gdzie stoi teraz. NULL: nadal na pierwszym lądowisku (lad_x, lad_y), od którego liczą się złoża.
-- Ponowne wykonanie bezpieczne.

SET @brak := (SELECT COUNT(*) = 0 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'wyprawy' AND COLUMN_NAME = 'stat_x');
SET @sql := IF(@brak, 'ALTER TABLE wyprawy ADD COLUMN stat_x DOUBLE NULL AFTER lad_y, ADD COLUMN stat_y DOUBLE NULL AFTER stat_x', 'DO 0');
PREPARE zmiana FROM @sql;
EXECUTE zmiana;
DEALLOCATE PREPARE zmiana;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v153-wyprawy-statek', 'Wyprawy: statek kuriera zmienia lądowisko')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
