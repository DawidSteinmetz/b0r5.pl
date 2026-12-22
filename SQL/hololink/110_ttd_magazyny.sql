-- 110 · OPEN TTD: magazyny firm na planetach (źródło: api/migracje/185_ttd_magazyny.sql).
-- Gdzie: hololink i hololink_i1. Wgrać razem z api/ttd_magazyny.php i api/ttd.php. Bez tej aktualizacji magazynów nie ma, reszta działa. Ponowne wykonanie bezpieczne.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ttd_magazyny (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  firma_id VARCHAR(40) NOT NULL,
  planeta_id BIGINT UNSIGNED NOT NULL,
  pojemnosc_t INT UNSIGNED NOT NULL COMMENT 'rozmiar z TTD_MAGAZYNY (api/ttd_magazyny.php)',
  auto TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'wyprzedaż sama, gdy cena wzrośnie',
  zysk_pct DECIMAL(5,2) NOT NULL DEFAULT 0 COMMENT 'o ile cena ma przekroczyć koszt zakupu',
  zbudowano_s BIGINT NOT NULL,
  sprawdzono_s BIGINT NOT NULL DEFAULT 0 COMMENT 'ostatnia próba wyprzedaży (czas świata)',
  UNIQUE KEY uq_ttd_magazyny (firma_id, planeta_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ttd_magazyny_towary (
  magazyn_id BIGINT UNSIGNED NOT NULL,
  towar VARCHAR(40) NOT NULL,
  ilosc_t DECIMAL(12,1) NOT NULL,
  koszt_kr BIGINT NOT NULL COMMENT 'zapłacono za cały leżący towar',
  PRIMARY KEY (magazyn_id, towar)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Sprzedaż z magazynów, zbiorczo na dobę świata: historia w panelu i wykres finansów firmy.
CREATE TABLE IF NOT EXISTS ttd_magazyny_sprzedaz (
  firma_id VARCHAR(40) NOT NULL,
  magazyn_id BIGINT UNSIGNED NOT NULL,
  towar VARCHAR(40) NOT NULL,
  doba INT NOT NULL COMMENT 'czas świata / 86400',
  ilosc_t DECIMAL(14,1) NOT NULL,
  kwota_kr BIGINT NOT NULL,
  koszt_kr BIGINT NOT NULL,
  PRIMARY KEY (firma_id, doba, magazyn_id, towar)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'ttd_trasy' AND column_name = 'magazyn_strata');
SET @sql := IF(@jest = 0,
  'ALTER TABLE ttd_trasy ADD COLUMN magazyn_strata TINYINT(1) NOT NULL DEFAULT 0 COMMENT ''zamiast sprzedaży ze stratą towar do magazynu firmy''',
  'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v185-ttd-magazyny', 'OPEN TTD: magazyny firm na planetach, towar zamiast sprzedaży ze stratą')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
