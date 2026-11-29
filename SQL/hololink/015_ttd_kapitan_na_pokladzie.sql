-- 015 · Transport galaktyczny: kapitan premium wchodzi na pokład w porcie, w którym czeka (migracja 108).
-- Gdzie: hololink i hololink_i1 (ten sam plik w obu folderach). Wymaga 011 (kapitanowie) i 014.

-- Transport galaktyczny: kapitan premium wchodzi na pokład dopiero w porcie, w którym czeka — 29|11|16.
-- Kapitan czeka na planecie ttd_kapitanowie.planeta (port zatrudnienia albo port, w którym zszedł ze statku). Po przydziale
-- do statku (przydzielono_s) wchodzi na pokład, gdy statek jest w tym porcie (załadunek na A, rozładunek na B albo postój)
-- — na_pokladzie_od_s. Do tej chwili statek prowadzi kapitan z przydziału. Bonusy cenowe i ranga do unikatów działają
-- od wejścia na pokład; czasowe (skok, wznoszenie, załadunek) od najbliższego nowego cyklu na A: ttd_trasy.przelicz_od_s
-- — wtedy rozliczanie zamyka stary rytm kursów i liczy nowy. Logika: api/ttd.php (ttd_kapitanowie_zaokretuj, ttd_rozlicz).

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'ttd_kapitanowie' AND column_name = 'na_pokladzie_od_s');
SET @sql := IF(@jest = 0, 'ALTER TABLE ttd_kapitanowie ADD COLUMN przydzielono_s BIGINT NULL COMMENT ''chwila świata przydziału do statku'', ADD COLUMN na_pokladzie_od_s BIGINT NULL COMMENT ''chwila świata wejścia na pokład (NULL — czeka w porcie)''', 'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- Kapitanowie przydzieleni przed tą zmianą są już na pokładzie.
UPDATE ttd_kapitanowie SET przydzielono_s = zatrudniono_s, na_pokladzie_od_s = zatrudniono_s
WHERE statek_id IS NOT NULL AND zwolniony = 0 AND na_pokladzie_od_s IS NULL AND przydzielono_s IS NULL;

SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'ttd_trasy' AND column_name = 'przelicz_od_s');
SET @sql := IF(@jest = 0, 'ALTER TABLE ttd_trasy ADD COLUMN przelicz_od_s BIGINT NULL COMMENT ''od tej chwili (początek cyklu na A) nowe czasy kursu — zmiana kapitana''', 'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v108-ttd-kapitan-na-pokladzie', 'Transport galaktyczny: kapitan premium wchodzi na pokład w porcie, w którym czeka; nowe czasy kursu od następnego cyklu')
ON DUPLICATE KEY UPDATE opis=VALUES(opis);
