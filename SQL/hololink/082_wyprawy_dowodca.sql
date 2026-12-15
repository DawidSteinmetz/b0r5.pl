-- 082 · Wyprawy: dowódca i przydział eskorty (źródło: api/migracje/162_wyprawy_dowodca.sql).
-- Gdzie: tylko hololink, po 081. Najpierw wgrać pliki. Ponowne wykonanie bezpieczne.
-- Wyprawy: dowódca i przydział eskorty (js/rdzen/misje/ekrany.js, zakładka Załoga; api/wyprawy.php zdarzenia „dowodca” i „przydziel”).
--   wyprawy.dowodca: numer postaci gracza (wyprawy_postacie.id), który rozdziela eskortę. NULL = rozdziela kurier: szturmowców
--     po równo między grających, najwyżej 3 na gracza, reszta pilnuje statku. Dowódcę mianuje MG albo poprzedni dowódca.
--   wyprawy_postacie.przy: u kompana numer postaci gracza, przy którym idzie; 0 = pilnuje statku; NULL = jeszcze bez przydziału.
--     Liczy się tylko wtedy, gdy wyprawa ma dowódcę.
-- Wykonać po wgraniu plików. Ponowne wykonanie bezpieczne.

SET @brak := (SELECT COUNT(*) = 0 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'wyprawy' AND COLUMN_NAME = 'dowodca');
SET @sql := IF(@brak, 'ALTER TABLE wyprawy ADD COLUMN dowodca INT UNSIGNED NULL', 'DO 0');
PREPARE zmiana FROM @sql;
EXECUTE zmiana;
DEALLOCATE PREPARE zmiana;

SET @brak := (SELECT COUNT(*) = 0 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'wyprawy_postacie' AND COLUMN_NAME = 'przy');
SET @sql := IF(@brak, 'ALTER TABLE wyprawy_postacie ADD COLUMN przy INT UNSIGNED NULL', 'DO 0');
PREPARE zmiana FROM @sql;
EXECUTE zmiana;
DEALLOCATE PREPARE zmiana;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v162-wyprawy-dowodca', 'Wyprawy: dowódca i przydział eskorty')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
