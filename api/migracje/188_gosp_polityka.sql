-- 188 · Gospodarka: przepisy Imperium (cła, dotacje, licencje, blokady planet), docs/economy2/04_finanse_polityka.md rozdz. 8–9.
-- Bez tej migracji handel działa bez ceł, dotacji, licencji i blokad. Ponowne wykonanie bezpieczne.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_przepisy (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  rodzaj VARCHAR(12) NOT NULL COMMENT 'clo, dotacja, licencja, blokada',
  nazwa VARCHAR(120) NOT NULL,
  opis VARCHAR(500) NOT NULL DEFAULT '',
  planeta_id INT UNSIGNED NULL COMMENT 'NULL razem z region: cała galaktyka',
  region TINYINT UNSIGNED NULL,
  towar VARCHAR(40) NULL COMMENT 'NULL razem z kategoria: każdy towar',
  kategoria VARCHAR(40) NULL,
  kierunek VARCHAR(8) NULL COMMENT 'cło: przywoz, wywoz',
  stawka DECIMAL(12,4) NOT NULL DEFAULT 0 COMMENT 'cło: % wartości; dotacja: kr za tonę; licencja: opłata w kr',
  budzet_kr BIGINT NULL COMMENT 'dotacja',
  wyplacono_kr BIGINT NOT NULL DEFAULT 0,
  limit_kr BIGINT NULL COMMENT 'dotacja: najwyżej tyle dla jednego gracza',
  zgoda TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'licencja: wniosek rozpatruje MG',
  waznosc_dni SMALLINT UNSIGNED NULL COMMENT 'licencja: NULL bezterminowa',
  od_s BIGINT NOT NULL COMMENT 'czas świata',
  do_s BIGINT NULL,
  autor VARCHAR(64) NOT NULL,
  KEY ix_gosp_przepisy_czas (do_s, rodzaj)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_licencje (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  przepis_id INT UNSIGNED NOT NULL,
  firma_id VARCHAR(40) NOT NULL,
  status VARCHAR(12) NOT NULL COMMENT 'wniosek, aktywna, odrzucona, cofnieta',
  oplata_kr BIGINT NOT NULL DEFAULT 0,
  od_s BIGINT NOT NULL,
  do_s BIGINT NULL,
  powod VARCHAR(500) NULL,
  KEY ix_gosp_licencje_firma (firma_id, przepis_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dostawy netto gracza w programie dotacji: towar wożony w kółko nie zarobi dwa razy.
CREATE TABLE IF NOT EXISTS gosp_dotacje_salda (
  przepis_id INT UNSIGNED NOT NULL,
  grupa VARCHAR(48) NOT NULL COMMENT 'właściciel firmy',
  dostarczono DECIMAL(18,1) NOT NULL DEFAULT 0,
  wywieziono DECIMAL(18,1) NOT NULL DEFAULT 0,
  oplacono DECIMAL(18,1) NOT NULL DEFAULT 0,
  wyplacono_kr BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (przepis_id, grupa)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v188-gosp-polityka', 'Gospodarka: cła, dotacje, licencje i blokady planet')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
