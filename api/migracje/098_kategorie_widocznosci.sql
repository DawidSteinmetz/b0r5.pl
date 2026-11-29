-- Kategorie widoczności planet, wiedza kont o planetach i kartridże z danymi nawigacyjnymi — 28|11|16.
-- 1) planety_kategorie: słownik kategorii; tryb mówi, kto widzi planetę danej kategorii:
--      wszyscy    — każdy, także gość (publiczny panel, giełda publiczna)
--      zalogowani — każde zalogowane konto
--      wiedza     — MG oraz konta, które znają planetę (planety_wiedza) albo całą kategorię (planety_wiedza_kategorie)
--      mg         — tylko MG
--      nikt       — nikt, także MG (planety zapieczętowane; te leżą wyłącznie w mapa_planety_ukryte)
--    Nową kategorię dodaje się wierszem w słowniku, bez zmian w kodzie. Regułę liczy api/widocznosc.php.
-- 2) mapa_planety.kategoria (domyślnie 'jawna'); planety_gry.zastrzezona = 1 przechodzi na 'zastrzezona'.
--    Kolumna planety_gry.zastrzezona przestaje być czytana przez grę (zostaje dla zgodności starszych narzędzi).
-- 3) planety_wiedza zastępuje planety_widocznosc_konta (wiersze przepisane ze źródłem 'migracja').
-- 4) Kartridże: definicja (kartridze + kartridze_planety / kartridze_kategorie) i egzemplarze na kontach.
--    Wgranie egzemplarza w datapadzie nadaje wiedzę ze źródłem 'kartridz'. Treść kartridży jest tylko w bazie.
-- Wymaga 097.

USE hololink;
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS planety_kategorie (
  kod VARCHAR(40) NOT NULL PRIMARY KEY,
  nazwa VARCHAR(120) NOT NULL,
  opis VARCHAR(500) NOT NULL DEFAULT '',
  tryb ENUM('wszyscy','zalogowani','wiedza','mg','nikt') NOT NULL DEFAULT 'wiedza',
  znacznik VARCHAR(60) NOT NULL DEFAULT '',
  kolejnosc SMALLINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO planety_kategorie (kod, nazwa, opis, tryb, znacznik, kolejnosc) VALUES
('jawna', 'Jawna', 'Planeta z ogólnodostępnych map galaktyki.', 'wszyscy', '', 10),
('zastrzezona', 'Zastrzeżona', 'Dane nawigacyjne zastrzeżone; widzą ją konta z nadanym dostępem.', 'wiedza', 'Dane zastrzeżone', 20),
('nieznana', 'Nieznana', 'Mały, nieskatalogowany świat; poznaje się go z kartridża, od MG albo przez odkrycie.', 'wiedza', 'Dane z kartridża', 30),
('katalog_mg', 'Katalog MG', 'Planeta przygotowana przez MG, jeszcze niewidoczna dla graczy.', 'mg', 'Katalog MG', 40),
('zapieczetowana', 'Zapieczętowana', 'Nikt (także MG) nie widzi; leży w mapa_planety_ukryte do odsłonięcia migracją.', 'nikt', '', 90)
ON DUPLICATE KEY UPDATE nazwa=VALUES(nazwa), opis=VALUES(opis), tryb=VALUES(tryb), znacznik=VALUES(znacznik), kolejnosc=VALUES(kolejnosc);

-- Zmiany struktury warunkowo (information_schema), żeby migrację można było bezpiecznie ponowić po przerwaniu.
SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'mapa_planety' AND column_name = 'kategoria');
SET @sql := IF(@jest = 0,
  'ALTER TABLE mapa_planety ADD COLUMN kategoria VARCHAR(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT ''jawna''',
  'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @jest := (SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema = DATABASE() AND table_name = 'mapa_planety' AND index_name = 'ix_mapa_planety_kategoria');
SET @sql := IF(@jest = 0, 'ALTER TABLE mapa_planety ADD KEY ix_mapa_planety_kategoria (kategoria)', 'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @jest := (SELECT COUNT(*) FROM information_schema.table_constraints
  WHERE table_schema = DATABASE() AND table_name = 'mapa_planety' AND constraint_name = 'fk_mapa_planety_kategoria');
SET @sql := IF(@jest = 0,
  'ALTER TABLE mapa_planety ADD CONSTRAINT fk_mapa_planety_kategoria FOREIGN KEY (kategoria) REFERENCES planety_kategorie (kod) ON UPDATE CASCADE',
  'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

UPDATE mapa_planety p JOIN planety_gry g ON g.planeta_id = p.id
SET p.kategoria = 'zastrzezona'
WHERE g.zastrzezona = 1 AND p.kategoria = 'jawna';

-- mapa_planety_ukryte (097) — klucz obcy kategorii, jeśli tabela jest i klucza jeszcze nie ma.
SET @jest := (SELECT COUNT(*) FROM information_schema.tables
  WHERE table_schema = DATABASE() AND table_name = 'mapa_planety_ukryte')
  - (SELECT COUNT(*) FROM information_schema.table_constraints
  WHERE table_schema = DATABASE() AND table_name = 'mapa_planety_ukryte' AND constraint_name = 'fk_mapa_planety_ukryte_kategoria');
SET @sql := IF(@jest = 1,
  'ALTER TABLE mapa_planety_ukryte ADD CONSTRAINT fk_mapa_planety_ukryte_kategoria FOREIGN KEY (kategoria) REFERENCES planety_kategorie (kod) ON UPDATE CASCADE',
  'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

CREATE TABLE IF NOT EXISTS planety_wiedza (
  konto_login VARCHAR(64) NOT NULL,
  planeta_id INT UNSIGNED NOT NULL,
  zrodlo ENUM('mg','kartridz','odkrycie','migracja') NOT NULL DEFAULT 'mg',
  zrodlo_id BIGINT UNSIGNED NULL,
  nadano TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (konto_login, planeta_id),
  KEY ix_planety_wiedza_planeta (planeta_id),
  FOREIGN KEY (planeta_id) REFERENCES mapa_planety (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @jest := (SELECT COUNT(*) FROM information_schema.tables
  WHERE table_schema = DATABASE() AND table_name = 'planety_widocznosc_konta');
SET @sql := IF(@jest = 1,
  'INSERT IGNORE INTO planety_wiedza (konto_login, planeta_id, zrodlo, nadano) SELECT LOWER(konto_login), planeta_id, ''migracja'', nadano FROM planety_widocznosc_konta',
  'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

CREATE TABLE IF NOT EXISTS planety_wiedza_kategorie (
  konto_login VARCHAR(64) NOT NULL,
  kategoria VARCHAR(40) NOT NULL,
  zrodlo ENUM('mg','kartridz','odkrycie','migracja') NOT NULL DEFAULT 'mg',
  zrodlo_id BIGINT UNSIGNED NULL,
  nadano TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (konto_login, kategoria),
  FOREIGN KEY (kategoria) REFERENCES planety_kategorie (kod) ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS kartridze (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  kod VARCHAR(40) NOT NULL,
  nazwa VARCHAR(160) NOT NULL,
  opis VARCHAR(1000) NOT NULL DEFAULT '',
  utworzono TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_kartridze_kod (kod)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS kartridze_planety (
  kartridz_id BIGINT UNSIGNED NOT NULL,
  planeta_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (kartridz_id, planeta_id),
  FOREIGN KEY (kartridz_id) REFERENCES kartridze (id) ON DELETE CASCADE,
  FOREIGN KEY (planeta_id) REFERENCES mapa_planety (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS kartridze_kategorie (
  kartridz_id BIGINT UNSIGNED NOT NULL,
  kategoria VARCHAR(40) NOT NULL,
  PRIMARY KEY (kartridz_id, kategoria),
  FOREIGN KEY (kartridz_id) REFERENCES kartridze (id) ON DELETE CASCADE,
  FOREIGN KEY (kategoria) REFERENCES planety_kategorie (kod) ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Egzemplarz kartridża na koncie. wgrano = NULL: jeszcze nie wgrany do datapadu.
CREATE TABLE IF NOT EXISTS kartridze_egzemplarze (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  kartridz_id BIGINT UNSIGNED NOT NULL,
  konto_login VARCHAR(64) NOT NULL,
  otrzymano TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  wgrano DATETIME NULL,
  KEY ix_kartridze_egzemplarze_konto (konto_login),
  FOREIGN KEY (kartridz_id) REFERENCES kartridze (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v098-kategorie-widocznosci', 'Kategorie widoczności planet, wiedza kont o planetach, kartridże')
ON DUPLICATE KEY UPDATE opis=VALUES(opis);
