-- 040 · Wygląd słońc i księżyców (migracja api/migracje/134_ciala_wyglad.sql) — 04|12|26.
-- Gdzie: TYLKO hololink (gra właściwa), nie hololink_i1. Po 039.
-- Wygląd słońc i księżyców ustalany przez MG (api/ciala_wyglad.php, edytor narzedzia/planety/ciala.html, rysuje
-- js/rdzen/ciala.js). Tylko nadpisania: kilka liczb na ciało. Bez wpisu wygląd wynika z nazwy ciała.
--   rodzaj 'slonce': klucz = nazwa planety małymi literami + '#' + numer słońca (0 główne).
--   rodzaj 'ksiezyc': klucz = nazwa księżyca małymi literami.
-- Ponowny import niczego nie psuje.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ciala_wyglad (
  rodzaj ENUM('slonce','ksiezyc') NOT NULL,
  klucz VARCHAR(120) NOT NULL,
  parametry VARCHAR(500) NOT NULL,
  zmienil_login VARCHAR(64) NOT NULL,
  zmieniono_utc DATETIME NOT NULL,
  PRIMARY KEY (rodzaj, klucz)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO schema_migracje (wersja, opis)
VALUES ('v134-ciala-wyglad', 'Wygląd słońc i księżyców ustalany przez MG (ciala_wyglad)');
