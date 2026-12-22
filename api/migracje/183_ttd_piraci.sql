-- OPEN TTD: piraci na szlakach i ochrona kontrwywiadowcza (logika: api/ttd_piraci.php).
-- ttd_napady — napady przy wyjściu z nadprzestrzeni na krawędzi systemu docelowego: ultimatum na godzinę świata, decyzja gracza
--              (albo ustępstwo kapitana) i jej wynik. Plan powstaje na początku cyklu trasy, razem z czasami portów.
-- ttd_trasy.kontrwywiad — ochrona trasy: myli trop piratów (ryzyko ×0,1) za 1% wartości ładunku na kurs.
-- ttd_trasy.rozkaz_piraci — stały rozkaz na wypadek blokady, gdy gracza nie ma: NULL (ustąpić), targ, odmowa.
-- Najemna ochrona statku jest w danych floty firmy (pole ochrona), bez tabeli.
-- Ponowne wykonanie bezpieczne.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'ttd_trasy' AND column_name = 'kontrwywiad');
SET @sql := IF(@jest = 0,
  'ALTER TABLE ttd_trasy ADD COLUMN kontrwywiad TINYINT(1) NOT NULL DEFAULT 0 COMMENT ''ochrona kontrwywiadowcza ładunku''',
  'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

CREATE TABLE IF NOT EXISTS ttd_napady (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  trasa_id BIGINT UNSIGNED NOT NULL,
  firma_id VARCHAR(40) NOT NULL,
  statek_id VARCHAR(40) NOT NULL,
  noga TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '0: przylot na B, 1: przylot z ładunkiem powrotnym na A',
  przybycie_s BIGINT NOT NULL COMMENT 'wyjście z nadprzestrzeni: początek ultimatum (chwila świata)',
  planeta VARCHAR(160) NOT NULL COMMENT 'system, na którego krawędzi czekają piraci',
  towar VARCHAR(40) NOT NULL,
  ilosc_t DECIMAL(12,1) NOT NULL,
  zadanie_pct DECIMAL(5,2) NOT NULL COMMENT 'ile ładunku żądają wyrzucić',
  decyzja ENUM('wyrzuc','targ','odmowa') NULL COMMENT 'rozkaz gracza; NULL: kapitan ustępuje sam',
  decyzja_s BIGINT NULL,
  wynik VARCHAR(20) NULL COMMENT 'targ_ok, przebicie, abordaz… (rzut EotE kapitana)',
  strata_pct DECIMAL(5,2) NULL COMMENT 'wynik: utracona część ładunku',
  opis VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL,
  powiadomiono TINYINT(1) NOT NULL DEFAULT 0,
  rozliczono TINYINT(1) NOT NULL DEFAULT 0,
  UNIQUE KEY uq_ttd_napady_przylot (trasa_id, przybycie_s),
  KEY ix_ttd_napady_powiadom (powiadomiono, przybycie_s),
  KEY ix_ttd_napady_mapa (przybycie_s, planeta),
  FOREIGN KEY (trasa_id) REFERENCES ttd_trasy (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'ttd_trasy' AND column_name = 'rozkaz_piraci');
SET @sql := IF(@jest = 0,
  'ALTER TABLE ttd_trasy ADD COLUMN rozkaz_piraci VARCHAR(10) NULL COMMENT ''stały rozkaz na wypadek blokady piratów: targ, odmowa''',
  'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- Dla bazy, w której ttd_napady powstała przed dodaniem kolumny wynik.
SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'ttd_napady' AND column_name = 'wynik');
SET @sql := IF(@jest = 0,
  'ALTER TABLE ttd_napady ADD COLUMN wynik VARCHAR(20) NULL AFTER strata_pct',
  'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v183-ttd-piraci', 'OPEN TTD: piraci przy wyjściu z nadprzestrzeni, ultimatum i ochrona kontrwywiadowcza')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
