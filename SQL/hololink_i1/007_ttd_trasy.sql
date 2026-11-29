-- 007 · Transport galaktyczny: tabela tras (migracja api/migracje/101_ttd_trasy.sql) — 29|11|16.
-- Gdzie: hololink ORAZ hololink_i1 (mechanika wspólna, różni się tylko zegar).
-- Transport galaktyczny (wątek „OPEN TTD”), etap 1: trasy transportowców projektowane na mapie — 29|11|16.
-- Trasa łączy dwie planety (mapa_planety), wozi jeden towar rynku (gosp_towary) jednym statkiem firmy
-- (firmy i ich flota są w datapad_dane 'firmy', stąd identyfikatory tekstowe).
-- oplata_kr_t: opłata tranzytowa — stawka za tonę, którą przewoźnik pobiera od nadawcy ładunku.
-- status: szkic — zapisany projekt; aktywna — do obsługi (kursy w czasie świata dojdą w etapie 2); wstrzymana.
-- Ta sama tabela w grze właściwej i w instancjach: mechanika jest wspólna, różni się tylko zegar.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ttd_trasy (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  firma_id VARCHAR(40) NOT NULL COMMENT 'id firmy z datapad_dane firmy',
  statek_id VARCHAR(40) NOT NULL COMMENT 'id statku z floty firmy',
  planeta_a INT UNSIGNED NOT NULL,
  planeta_b INT UNSIGNED NOT NULL,
  towar VARCHAR(40) NOT NULL COMMENT 'gosp_towary.kod',
  ilosc_t DECIMAL(12,1) NOT NULL CHECK (ilosc_t > 0),
  oplata_kr_t DECIMAL(12,2) NOT NULL DEFAULT 0 CHECK (oplata_kr_t >= 0),
  status ENUM('szkic','aktywna','wstrzymana') NOT NULL DEFAULT 'szkic',
  autor_login VARCHAR(64) NOT NULL,
  utworzono_utc DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  zmieniono_utc DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_ttd_trasy_firma (firma_id),
  KEY ix_ttd_trasy_statek (firma_id, statek_id),
  CHECK (planeta_a <> planeta_b),
  FOREIGN KEY (planeta_a) REFERENCES mapa_planety (id),
  FOREIGN KEY (planeta_b) REFERENCES mapa_planety (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v101-ttd-trasy', 'Transport galaktyczny: trasy transportowców projektowane na mapie (etap 1)')
ON DUPLICATE KEY UPDATE opis=VALUES(opis);
