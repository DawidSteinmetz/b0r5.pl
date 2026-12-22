-- 112 · OPEN TTD: uszkodzenia statku po abordażu, polisy na ładunek i statek (źródło: api/migracje/187_ttd_polisy.sql).
-- Gdzie: hololink i hololink_i1. Wykonać po 106 (piraci), razem z api/ttd_polisy.php i api/ttd.php. Bez tej aktualizacji polis nie ma, reszta działa. Ponowne wykonanie bezpieczne.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'ttd_trasy' AND column_name = 'polisa_ladunek_od_s');
SET @sql := IF(@jest = 0,
  'ALTER TABLE ttd_trasy
     ADD COLUMN polisa_ladunek_od_s BIGINT NULL COMMENT ''ubezpieczony ładunek kursów załadowanych od tej chwili świata; NULL: bez polisy'',
     ADD COLUMN polisa_statek_od_s BIGINT NULL COMMENT ''ubezpieczony statek w kursach zaczętych od tej chwili świata; NULL: bez polisy''',
  'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'ttd_napady' AND column_name = 'naprawa_kr');
SET @sql := IF(@jest = 0,
  'ALTER TABLE ttd_napady
     ADD COLUMN naprawa_kr BIGINT NOT NULL DEFAULT 0,
     ADD COLUMN odszkodowanie_kr BIGINT NOT NULL DEFAULT 0',
  'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v187-ttd-polisy', 'OPEN TTD: uszkodzenia po abordażu, polisy na ładunek i statek')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
