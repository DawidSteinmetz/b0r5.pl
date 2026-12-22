-- 102 · OPEN TTD: kontrakty Imperialne (źródło: api/migracje/180_kontrakty_imperialne.sql).
-- Gdzie: hololink i hololink_i1, po 097. Ponowne wykonanie bezpieczne.
-- OPEN TTD: kontrakty Imperialne. MG (Imperium) zleca budowę okrętu w stoczni, a firmy graczy wspólnie dowożą materiały do doku.
-- ttd_trasy.tryb, p_tryb = 'kontrakt': ładunek trafia do otwartego kontraktu na planecie rozładunku; czego kontrakt nie potrzebuje,
-- idzie na rynek. Towar oddany do kontraktu nie zbija ceny rynku.
--   gosp_kontrakty          kontrakt: planeta, okręty serii, zasady zapłaty, bieżący okręt i etap
--   gosp_kontrakty_etapy    etapy każdego okrętu z terminami
--   gosp_kontrakty_pozycje  ile którego towaru potrzebuje etap (lekkie = 1: pula tylko dla małych statków)
--   gosp_kontrakty_dostawy  suma dostaw firmy w jednej pozycji i premia czekająca na koniec etapu
-- Logika: api/kontrakty.php, api/ttd.php (ttd_rozlicz). Po 176 i 177. Ponowne wykonanie bezpieczne.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE ttd_trasy
  MODIFY COLUMN tryb ENUM('handel','fracht','zaklad','kontrakt') NOT NULL DEFAULT 'handel',
  MODIFY COLUMN p_tryb ENUM('handel','fracht','zaklad','kontrakt') NOT NULL DEFAULT 'handel';

CREATE TABLE IF NOT EXISTS gosp_kontrakty (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  typ VARCHAR(120) NOT NULL COMMENT 'typ okrętu, np. Gwiezdny Niszczyciel typu Imperial II',
  nazwy VARCHAR(2000) NOT NULL DEFAULT '' COMMENT 'nazwy kolejnych okrętów serii, po jednej w wierszu',
  opis VARCHAR(1000) NOT NULL DEFAULT '',
  planeta_id INT UNSIGNED NOT NULL,
  planeta VARCHAR(160) NOT NULL,
  stanowisko_id BIGINT UNSIGNED NULL COMMENT 'dok na pierścieniu (stocznia_stanowiska), w którym widać postęp',
  seria SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  sztuka SMALLINT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'który okręt serii jest teraz budowany',
  etap TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'bieżący etap',
  premia DECIMAL(4,2) NOT NULL DEFAULT 0.50 COMMENT 'dopłata ponad cenę nienasyconego rynku, w marżach towaru',
  na_koniec DECIMAL(3,2) NOT NULL DEFAULT 0.30 COMMENT 'część premii wypłacana po etapie ukończonym w terminie',
  udzial_max DECIMAL(3,2) NOT NULL DEFAULT 0.50 COMMENT 'najwięcej, ile pozycji wypełni jedna firma w pierwszej połowie terminu',
  status ENUM('otwarty','ukonczony','zamkniety') NOT NULL DEFAULT 'otwarty',
  postep TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'procent budowy bieżącego okrętu',
  od_s BIGINT NOT NULL,
  koniec_s BIGINT NULL,
  mg_id VARCHAR(40) NOT NULL DEFAULT '',
  KEY ix_gosp_kontrakty_status (status, planeta_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_kontrakty_etapy (
  kontrakt_id INT UNSIGNED NOT NULL,
  sztuka SMALLINT UNSIGNED NOT NULL,
  etap TINYINT UNSIGNED NOT NULL,
  nazwa VARCHAR(80) NOT NULL,
  dni DECIMAL(7,1) NOT NULL COMMENT 'termin w dniach świata',
  od_s BIGINT NULL COMMENT 'NULL: etap jeszcze nie ruszył',
  do_s BIGINT NULL,
  koniec_s BIGINT NULL,
  w_terminie TINYINT(1) NULL,
  PRIMARY KEY (kontrakt_id, sztuka, etap),
  CONSTRAINT fk_gosp_kontrakty_etapy FOREIGN KEY (kontrakt_id) REFERENCES gosp_kontrakty (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_kontrakty_pozycje (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  kontrakt_id INT UNSIGNED NOT NULL,
  sztuka SMALLINT UNSIGNED NOT NULL,
  etap TINYINT UNSIGNED NOT NULL,
  towar VARCHAR(40) NOT NULL,
  lekkie TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1: przyjmuje tylko dostawy małych statków',
  ilosc_t DECIMAL(16,1) NOT NULL,
  dostarczono_t DECIMAL(16,1) NOT NULL DEFAULT 0,
  UNIQUE KEY uq_gosp_kontrakty_pozycja (kontrakt_id, sztuka, etap, towar, lekkie),
  CONSTRAINT fk_gosp_kontrakty_pozycje FOREIGN KEY (kontrakt_id) REFERENCES gosp_kontrakty (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_kontrakty_dostawy (
  pozycja_id BIGINT UNSIGNED NOT NULL,
  firma_id VARCHAR(40) NOT NULL,
  ilosc_t DECIMAL(16,1) NOT NULL DEFAULT 0,
  wyplacono_kr BIGINT NOT NULL DEFAULT 0 COMMENT 'zapłata przy rozładunkach i premia końcowa',
  czeka_kr BIGINT NOT NULL DEFAULT 0 COMMENT 'premia do wypłaty po etapie ukończonym w terminie',
  ostatnia_s BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (pozycja_id, firma_id),
  KEY ix_gosp_kontrakty_dostawy_firma (firma_id),
  CONSTRAINT fk_gosp_kontrakty_dostawy FOREIGN KEY (pozycja_id) REFERENCES gosp_kontrakty_pozycje (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v180-kontrakty-imperialne', 'OPEN TTD: kontrakty Imperialne na budowę okrętów')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
