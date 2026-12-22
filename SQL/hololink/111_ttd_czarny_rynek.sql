-- 111 · OPEN TTD: czarny rynek, przesyłki w skrytkach, kontrole celne, reputacja firmy (źródło: api/migracje/186_ttd_czarny_rynek.sql).
-- Gdzie: hololink i hololink_i1. Wgrać razem z api/ttd_przemyt.php i api/ttd.php. Bez tej aktualizacji skrytki nic nie dają, reszta działa. Ponowne wykonanie bezpieczne.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'ttd_trasy' AND column_name = 'przesylka');
SET @sql := IF(@jest = 0,
  'ALTER TABLE ttd_trasy
     ADD COLUMN przesylka VARCHAR(24) NULL COMMENT ''zakazana przesyłka w skrytkach A do B (api/ttd_przemyt.php)'',
     ADD COLUMN p_przesylka VARCHAR(24) NULL COMMENT ''zakazana przesyłka w skrytkach B do A'',
     ADD COLUMN przesylka_od_s BIGINT NULL COMMENT ''jedzie od załadunku po tej chwili świata'',
     ADD COLUMN p_przesylka_od_s BIGINT NULL COMMENT ''jedzie od załadunku po tej chwili świata'',
     ADD COLUMN rozkaz_kontrola VARCHAR(10) NULL COMMENT ''NULL: liczyć na skrytki, lapowka, wyrzuc''',
  'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

CREATE TABLE IF NOT EXISTS ttd_polswiatek (
  firma_id VARCHAR(40) NOT NULL PRIMARY KEY,
  podejrzenia DECIMAL(5,2) NOT NULL DEFAULT 0 COMMENT 'podejrzenia Imperium 0-100, spadają z czasem',
  zaufanie DECIMAL(5,2) NOT NULL DEFAULT 0 COMMENT 'zaufanie półświatka 0-100',
  dostaw INT UNSIGNED NOT NULL DEFAULT 0,
  wpadek INT UNSIGNED NOT NULL DEFAULT 0,
  zmiana_s BIGINT NOT NULL COMMENT 'czas świata, z którego są podejrzenia'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ttd_kontrole (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  trasa_id BIGINT UNSIGNED NOT NULL,
  firma_id VARCHAR(40) NOT NULL,
  statek_id VARCHAR(40) NOT NULL,
  czas_s BIGINT NOT NULL,
  planeta VARCHAR(160) NOT NULL,
  przesylka VARCHAR(24) NOT NULL,
  ilosc_t DECIMAL(8,1) NOT NULL,
  wynik VARCHAR(12) NOT NULL COMMENT 'czysto, lapowka, wyrzucono, konfiskata',
  lapowka_kr BIGINT NOT NULL DEFAULT 0,
  grzywna_kr BIGINT NOT NULL DEFAULT 0,
  odszkodowanie_kr BIGINT NOT NULL DEFAULT 0,
  opis VARCHAR(400) NOT NULL,
  UNIQUE KEY uq_ttd_kontrole (trasa_id, czas_s),
  KEY ix_ttd_kontrole_firma (firma_id, czas_s)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v186-ttd-czarny-rynek', 'OPEN TTD: czarny rynek, kontrole celne, reputacja firmy')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
