-- 034 · Desant: Sentinele, loty, pierwszy oficer i zakaz desantu (migracja api/migracje/126_desant.sql) — 30|11|16.
-- Gdzie: TYLKO hololink (gra właściwa), nie hololink_i1. Po 033.
-- Desant z okrętu na planetę (narzedzia/planety/MECHANIKA.md 26, api/desant.php). Wymaga 066, 122 i 124.
--   mapa_floty_jednostki.sentinel_liczba — promy Sentinel w hangarze okrętu (ISD: 4; NULL = okręt bez ich hangaru)
--   desanty — loty Sentineli: miejsce lądowania, czasy etapów i powrót. Etap lotu wynika z czasów, nie ma go w bazie.
--             aktywny = 1 do powrotu do hangaru, potem NULL (wiersz zostaje jako historia).
--   okrety_zastepcy — pierwszy oficer wyznaczony przez kapitana; wydaje rozkazy, gdy kapitana nie ma na pokładzie
--   planety_desant_zakaz — planety z rozkazem MG „nie desantować się”

-- Ponowne wykonanie bezpieczne: kolumna i jej wartości początkowe tylko przy pierwszym wykonaniu.
SET @jest := (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'mapa_floty_jednostki' AND column_name = 'sentinel_liczba');
SET @sql := IF(@jest = 0, 'ALTER TABLE mapa_floty_jednostki ADD COLUMN sentinel_liczba SMALLINT UNSIGNED NULL', 'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;
UPDATE mapa_floty_jednostki j JOIN mapa_obiekty o ON o.id = j.obiekt_id
SET j.sentinel_liczba = 4
WHERE @jest = 0 AND o.okret_macierzysty_id IS NULL AND (o.klasa LIKE 'ISD%' OR o.klasa LIKE '%Star Destroyer%');

CREATE TABLE IF NOT EXISTS desanty (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  okret_id BIGINT UNSIGNED NOT NULL,
  numer SMALLINT UNSIGNED NOT NULL,
  planeta_id INT UNSIGNED NOT NULL,
  cel_x DOUBLE NOT NULL,
  cel_y DOUBLE NOT NULL,
  wydal_login VARCHAR(64) NOT NULL,
  start_utc DATETIME NOT NULL,
  hangar_s SMALLINT UNSIGNED NOT NULL,
  dolot_s SMALLINT UNSIGNED NOT NULL,
  przelot_s SMALLINT UNSIGNED NOT NULL,
  atmosfera_s SMALLINT UNSIGNED NOT NULL,
  ladowanie_utc DATETIME NOT NULL,
  wyladowano TINYINT(1) NOT NULL DEFAULT 0,
  powrot_od_utc DATETIME NULL,
  powrot_do_utc DATETIME NULL,
  aktywny TINYINT NULL DEFAULT 1,
  zakonczono_utc DATETIME NULL,
  UNIQUE KEY ux_desanty_sentinel (okret_id, numer, aktywny),
  KEY ix_desanty_planeta (planeta_id, aktywny),
  KEY ix_desanty_ladowanie (aktywny, wyladowano, ladowanie_utc),
  KEY ix_desanty_powrot (aktywny, powrot_do_utc),
  FOREIGN KEY (okret_id) REFERENCES mapa_obiekty (id) ON DELETE CASCADE,
  FOREIGN KEY (planeta_id) REFERENCES mapa_planety (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS okrety_zastepcy (
  obiekt_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  login VARCHAR(64) NOT NULL,
  wyznaczyl VARCHAR(64) NOT NULL,
  zmieniono_utc DATETIME NOT NULL,
  FOREIGN KEY (obiekt_id) REFERENCES mapa_obiekty (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS planety_desant_zakaz (
  planeta_id INT UNSIGNED NOT NULL PRIMARY KEY,
  ustawil_login VARCHAR(64) NOT NULL,
  ustawiono_utc DATETIME NOT NULL,
  FOREIGN KEY (planeta_id) REFERENCES mapa_planety (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v126-desant', 'Desant: Sentinele w hangarach ISD, loty liczone z czasu, pierwszy oficer, zakaz desantu na planecie')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
