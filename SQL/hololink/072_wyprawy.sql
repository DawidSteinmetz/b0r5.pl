-- 072 · Wyprawy na nieznane planety: postacie i kompani, sprzęt z magazynkami, złoża (źródło: api/migracje/152_wyprawy.sql).
-- Gdzie: tylko hololink. Ponowne wykonanie bezpieczne.
-- Wyprawy na nieznane planety (narzedzia/misje/PROJEKT.md, api/wyprawy.php). Tylko gra właściwa.
--   wyprawy          — wyprawa, jej planeta i lądowisko. Ziarno i nazwa planety są tylko tutaj (repo jest publiczne).
--     ziarno NULL: kurier (MG) jeszcze nie wybrał planety. doba_przes: przesunięcie zegara planety, wspólne dla wszystkich.
--     jedzenie, medpakiety: wspólny zapas statku. zmiana: rośnie przy każdej zmianie wspólnego świata (złoża, ciała, szafki).
--   wyprawy_postacie — postacie graczy i kompani. login NULL: kompan. wyprawa_id NULL: postać z kreatora, jeszcze nie wyleciała.
--     Jedno konto ma najwyżej jedną żywą postać (ux_wyprawy_postacie_zywa). karta: format nowaKarta() z js/rdzen/eote.js.
--     plecak: kryształy, skóry, płyty, medpakiety i wzmocnienia pancerza. Zmarła zostaje, dopóki ktoś nie zabierze
--     wszystkiego (stan „pusta”). zeton: otwarta karta przeglądarki, która może zapisywać. ostatnie: ostatnie przyjęte zdarzenie.
--   wyprawy_rzeczy   — sprzęt, każda sztuka osobno: broń, lornetki, skanery, magazynki. w_id: urządzenie, w którym tkwi
--     magazynek. energia: zostało strzałów. od_utc: od kiedy magazynek ładuje się w stojaku.
--   wyprawy_zloza    — tylko ubytki: ile kryształów zabrano ze złoża. Samo złoże wynika z ziarna planety.
-- Ponowne wykonanie bezpieczne.

CREATE TABLE IF NOT EXISTS wyprawy (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nazwa VARCHAR(80) NOT NULL,
  stan ENUM('przygotowanie','otwarta','zamknieta') NOT NULL DEFAULT 'przygotowanie',
  ziarno INT UNSIGNED NULL,
  planeta_nazwa VARCHAR(80) NULL,
  lad_x DOUBLE NULL,
  lad_y DOUBLE NULL,
  doba_przes DOUBLE NOT NULL DEFAULT 0,
  jedzenie INT UNSIGNED NOT NULL DEFAULT 6,
  medpakiety INT UNSIGNED NOT NULL DEFAULT 12,
  zmiana INT UNSIGNED NOT NULL DEFAULT 1,
  utworzyl_login VARCHAR(64) NOT NULL,
  utworzono_utc DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS wyprawy_postacie (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  wyprawa_id INT UNSIGNED NULL,
  login VARCHAR(64) NULL,
  imie VARCHAR(60) NOT NULL,
  karta JSON NOT NULL,
  wyglad JSON NOT NULL,
  stan ENUM('zywa','martwa','pusta') NOT NULL DEFAULT 'zywa',
  zywa TINYINT GENERATED ALWAYS AS (IF(stan = 'zywa', 1, NULL)) STORED,
  rany SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  krytyczne TINYINT UNSIGNED NOT NULL DEFAULT 0,
  x DOUBLE NULL,
  y DOUBLE NULL,
  plecak JSON NOT NULL,
  zeton CHAR(16) NULL,
  ostatnie INT UNSIGNED NOT NULL DEFAULT 0,
  przyczyna VARCHAR(80) NULL,
  utworzono_utc DATETIME NOT NULL,
  zapisano_utc DATETIME NOT NULL,
  zmarla_utc DATETIME NULL,
  UNIQUE KEY ux_wyprawy_postacie_zywa (login, zywa),
  KEY ix_wyprawy_postacie_stan (wyprawa_id, stan),
  CONSTRAINT fk_wyprawy_postacie_wyprawa FOREIGN KEY (wyprawa_id) REFERENCES wyprawy (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS wyprawy_rzeczy (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  wyprawa_id INT UNSIGNED NOT NULL,
  typ VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  miejsce ENUM('szafka','stojak','postac','ziemia') NOT NULL DEFAULT 'szafka',
  postac_id INT UNSIGNED NULL,
  w_id INT UNSIGNED NULL,
  x DOUBLE NULL,
  y DOUBLE NULL,
  energia DOUBLE NULL,
  krysztaly JSON NULL,
  od_utc DATETIME NULL,
  KEY ix_wyprawy_rzeczy_wyprawa (wyprawa_id, miejsce),
  CONSTRAINT fk_wyprawy_rzeczy_wyprawa FOREIGN KEY (wyprawa_id) REFERENCES wyprawy (id) ON DELETE CASCADE,
  CONSTRAINT fk_wyprawy_rzeczy_postac FOREIGN KEY (postac_id) REFERENCES wyprawy_postacie (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS wyprawy_zloza (
  wyprawa_id INT UNSIGNED NOT NULL,
  klucz VARCHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  zabrane TINYINT UNSIGNED NOT NULL DEFAULT 0,
  zmieniono_utc DATETIME NOT NULL,
  PRIMARY KEY (wyprawa_id, klucz),
  CONSTRAINT fk_wyprawy_zloza_wyprawa FOREIGN KEY (wyprawa_id) REFERENCES wyprawy (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v152-wyprawy', 'Wyprawy na nieznane planety: postacie i kompani, sprzęt z magazynkami, zebrane złoża')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
