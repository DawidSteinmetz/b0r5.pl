-- 026 · Gwiazdy szumu w katalogu, wrak Jedi koło Zephyrii (migracja api/migracje/118_gwiazdy_katalog_wrak_jedi.sql) — 30|11|16.
-- Gdzie: TYLKO hololink (gra właściwa), nie hololink_i1. Po 025.
-- Gwiazdy szumu w bazie (narzedzia/planety/MECHANIKA.md 13): gwiazda tła z ziarna (js/rdzen/gwiazdy_tla.js,
-- api/gwiazdy_tla.php) trafia do katalogu, gdy skok floty kończy się w odległości do 1 pc od niej. Klucz to
-- (wersja generatora, kafel, numer) — z niego serwer odtwarza gwiazdę, jej dzikie planety i ziarna planet.
-- planety_wraki: wraki na dzikich planetach. Wrak Jedi koło Zephyrii dostaje gwiazdę i ziarno losowo przy
-- pierwszym użyciu (nikt, także autor kodu, nie zna miejsca, MG widzi je w API). Wymaga 117.

CREATE TABLE IF NOT EXISTS gwiazdy_katalog (
  wersja TINYINT UNSIGNED NOT NULL,
  tx SMALLINT UNSIGNED NOT NULL,
  ty SMALLINT UNSIGNED NOT NULL,
  nr SMALLINT UNSIGNED NOT NULL,
  oznaczenie VARCHAR(40) NOT NULL,
  x DOUBLE NOT NULL,
  y DOUBLE NOT NULL,
  klasa VARCHAR(4) NOT NULL,
  typ VARCHAR(12) NOT NULL,
  towarzysz VARCHAR(12) NULL,
  planety TINYINT UNSIGNED NOT NULL DEFAULT 0,
  odkryl_obiekt_id BIGINT UNSIGNED NULL,
  odkryto_utc DATETIME NOT NULL,
  PRIMARY KEY (wersja, tx, ty, nr),
  KEY ix_gwiazdy_katalog_xy (x, y)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS planety_wraki (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  rodzaj VARCHAR(30) NOT NULL,
  wersja TINYINT UNSIGNED NOT NULL,
  tx SMALLINT UNSIGNED NOT NULL,
  ty SMALLINT UNSIGNED NOT NULL,
  nr SMALLINT UNSIGNED NOT NULL,
  planeta_nr TINYINT UNSIGNED NOT NULL DEFAULT 0,
  ziarno INT UNSIGNED NOT NULL,
  utworzono_utc DATETIME NOT NULL,
  odnaleziono_utc DATETIME NULL,
  odnalazl_konto VARCHAR(64) NULL,
  UNIQUE KEY ux_planety_wraki_rodzaj (rodzaj),
  KEY ix_planety_wraki_gwiazda (wersja, tx, ty, nr)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v118-gwiazdy-katalog-wrak-jedi', 'Katalog gwiazd szumu odkrytych skokiem floty i wraki na dzikich planetach (wrak Jedi koło Zephyrii)')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
