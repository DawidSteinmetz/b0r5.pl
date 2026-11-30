-- 029 · Ładunek powrotny (migracja api/migracje/121_ttd_powrot.sql) — 30|11|16.
-- Gdzie: hololink ORAZ hololink_i1. Po 010 i 011.
-- OPEN TTD: ładunek powrotny — trasa wozi towar w obie strony — 30|11|16.
-- ttd_trasy:
--   p_towar, p_ilosc_t, p_tryb, p_oplata_kr_t — ładunek z B na A (jak towar, ilosc_t, tryb, oplata_kr_t w drogę A → B);
--                    p_towar NULL — statek wraca pusty, jak dotąd;
--   p_ladunek_s    — załadunek powrotny na B, p_rozladunek_s — rozładunek na A (sekundy świata);
--                    obieg_s trasy w dwie strony obejmuje oba loty i cztery postoje;
--   noga           — która część cyklu czeka na rozliczenie: 0 — kurs A → B, 1 — powrót B → A z ładunkiem.
-- ttd_kursy: powrot — kurs z ładunkiem powrotnym (wtedy cena_a to cena zakupu na B, cena_b — sprzedaży na A);
--   towar — co przewieziono (dotychczasowe kursy dostają obecny towar trasy).
-- Wymaga 104 (ttd_kursy), 105 (rozladunek_s).

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'ttd_trasy' AND column_name = 'p_towar');
SET @sql := IF(@jest = 0,
  'ALTER TABLE ttd_trasy
     ADD COLUMN p_towar VARCHAR(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL,
     ADD COLUMN p_ilosc_t DECIMAL(12,1) NULL,
     ADD COLUMN p_tryb ENUM(''handel'',''fracht'') NOT NULL DEFAULT ''handel'',
     ADD COLUMN p_oplata_kr_t DECIMAL(12,2) NOT NULL DEFAULT 0,
     ADD COLUMN p_ladunek_s INT UNSIGNED NULL,
     ADD COLUMN p_rozladunek_s INT UNSIGNED NULL,
     ADD COLUMN noga TINYINT UNSIGNED NOT NULL DEFAULT 0',
  'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'ttd_kursy' AND column_name = 'powrot');
SET @sql := IF(@jest = 0,
  'ALTER TABLE ttd_kursy
     ADD COLUMN powrot TINYINT UNSIGNED NOT NULL DEFAULT 0,
     ADD COLUMN towar VARCHAR(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL',
  'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

UPDATE ttd_kursy k JOIN ttd_trasy t ON t.id = k.trasa_id SET k.towar = t.towar WHERE k.towar IS NULL;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v121-ttd-powrot', 'OPEN TTD: ładunek powrotny — trasa wozi towar w obie strony')
ON DUPLICATE KEY UPDATE opis=VALUES(opis);
