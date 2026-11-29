-- 014 · Transport galaktyczny: miejsce i chwila wylotu dolotu statku (migracja 107).
-- Gdzie: hololink i hololink_i1 (ten sam plik w obu folderach). Wymaga 010 (tabela ttd_trasy).

-- Transport galaktyczny: skąd i kiedy statek wyleciał do portu załadunku (dolot) — 29|11|16.
-- Przed pierwszym kursem trasy statek leci pusty z miejsca postoju (np. stoczni) na planetę A. Trasa pamięta
-- dotąd tylko start_s (koniec dolotu = początek załadunku); dolot_z i dolot_od_s pozwalają pokazać graczowi pełną
-- drogę: skąd leci, kiedy wyleciał, dokąd i kiedy doleci. Logika: api/ttd.php (ttd_uruchom, ttd_trasy_firm).

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'ttd_trasy' AND column_name = 'dolot_z');
SET @sql := IF(@jest = 0, 'ALTER TABLE ttd_trasy ADD COLUMN dolot_z VARCHAR(160) NULL COMMENT ''planeta wylotu dolotu do A'', ADD COLUMN dolot_od_s BIGINT NULL COMMENT ''chwila wylotu dolotu (czas świata)''', 'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v107-ttd-dolot', 'Transport galaktyczny: miejsce i chwila wylotu dolotu statku do portu załadunku')
ON DUPLICATE KEY UPDATE opis=VALUES(opis);
