-- 078 · Wyprawy: części ubioru i szafka statku na łupy (źródło: api/migracje/158_wyprawy_ubior.sql).
-- Gdzie: tylko hololink, po 072. Najpierw wgrać pliki. Ponowne wykonanie bezpieczne.
-- Wyprawy: części ubioru i szafka statku na łupy (js/rdzen/misje/ubior.js, api/wyprawy.php zdarzenia „ubierz”, „zdejmij”, „schowek”).
--   wyprawy.schowek: JSON {skoraD, skoraR, plyty, krysztaly: [{kolor, j}]}, wspólny dla całej załogi. NULL = pusta szafka.
--   wyprawy_rzeczy: części ubioru to rzeczy o typie „zestaw_miejsce” (np. zwiad_barki). Nowe wyprawy dostają je od serwera,
--   trwającym dokłada je ta migracja: 4 komplety zwiadowcy, 2 piechura i 2 łowcy.
-- Wykonać po wgraniu plików: starsza wersja gry nie zna tych rzeczy. Ponowne wykonanie bezpieczne.

SET @brak := (SELECT COUNT(*) = 0 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'wyprawy' AND COLUMN_NAME = 'schowek');
SET @sql := IF(@brak, 'ALTER TABLE wyprawy ADD COLUMN schowek TEXT NULL AFTER medpakiety', 'DO 0');
PREPARE zmiana FROM @sql;
EXECUTE zmiana;
DEALLOCATE PREPARE zmiana;

INSERT INTO wyprawy_rzeczy (wyprawa_id, typ)
SELECT w.id, CONCAT(z.zestaw, '_', m.miejsce)
FROM wyprawy w
JOIN (
  SELECT 'zwiad' AS zestaw, 1 AS nr UNION ALL SELECT 'zwiad', 2 UNION ALL SELECT 'zwiad', 3 UNION ALL SELECT 'zwiad', 4
  UNION ALL SELECT 'kompozyt', 1 UNION ALL SELECT 'kompozyt', 2 UNION ALL SELECT 'lowca', 1 UNION ALL SELECT 'lowca', 2
) z
JOIN (
  SELECT 'glowa' AS miejsce UNION ALL SELECT 'gora' UNION ALL SELECT 'pas' UNION ALL SELECT 'spodnie' UNION ALL SELECT 'buty' UNION ALL SELECT 'kolana'
  UNION ALL SELECT 'barki' UNION ALL SELECT 'ramiona' UNION ALL SELECT 'przedramie' UNION ALL SELECT 'uda' UNION ALL SELECT 'golenie'
) m
WHERE EXISTS (SELECT 1 FROM wyprawy_rzeczy r WHERE r.wyprawa_id = w.id)
  AND NOT EXISTS (SELECT 1 FROM wyprawy_rzeczy r WHERE r.wyprawa_id = w.id AND r.typ LIKE 'zwiad\_%');

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v158-wyprawy-ubior', 'Wyprawy: części ubioru i szafka statku na łupy')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
