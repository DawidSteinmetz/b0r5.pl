-- 016 · OPEN TTD: zatrzymanie statku po zleceniu, zarządca czasu instancji (migracja api/migracje/109_ttd_zatrzymaj_zarzadca_czasu.sql) — 29|11|16.
-- Gdzie: hololink ORAZ hololink_i1 (w hololink kolumna zarządcy zostaje nieużywana — gra właściwa nie ma zegara instancji).
-- OPEN TTD: zatrzymanie statku po zleceniu i zarządca czasu instancji — 29|11|16.
-- 1) ttd_trasy.zatrzymaj_po — statek kończy bieżące zlecenie i staje (jak „zatrzymaj w zajezdni” w OpenTTD):
--      'rozladunek' — po najbliższym rozładunku zostaje w porcie docelowym (B);
--      'powrot'     — po najbliższym rozładunku wraca pusty i staje w porcie załadunku (A);
--      'na_a'       — stan przejściowy: kurs rozliczony, statek leci pusty na A (start_s = przylot), potem trasa staje.
--    zatrzymaj_od_s — od kiedy obowiązuje (chwila świata): liczy się rozładunek nie wcześniej niż wtedy.
-- 2) instancja_zegar.zarzadca_login — gracz wyznaczony przez MG, który w tej instancji zmienia tempo (x60, x3600)
--    i pauzuje zegar. Tempo jest jedno dla całego świata. Gra właściwa nie ma wiersza zegara — kolumna nieużywana.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'ttd_trasy' AND column_name = 'zatrzymaj_po');
SET @sql := IF(@jest = 0,
  'ALTER TABLE ttd_trasy ADD COLUMN zatrzymaj_po VARCHAR(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL, ADD COLUMN zatrzymaj_od_s BIGINT NULL',
  'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'instancja_zegar' AND column_name = 'zarzadca_login');
SET @sql := IF(@jest = 0,
  'ALTER TABLE instancja_zegar ADD COLUMN zarzadca_login VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL',
  'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v109-ttd-zatrzymaj-zarzadca', 'OPEN TTD: zatrzymanie statku po zleceniu, zarządca czasu instancji (x60 / x3600)')
ON DUPLICATE KEY UPDATE opis=VALUES(opis);
