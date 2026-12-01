-- 036 · Lot okrętu nad współrzędne planety (migracja api/migracje/128_lot_nad.sql) — 01|12|16.
-- Gdzie: TYLKO hololink (gra właściwa), nie hololink_i1. Po 035.
-- Lot okrętu nad współrzędne planety (narzedzia/planety/MECHANIKA.md 31, api/lot_nad.php). Wymaga 016, 017, 028, 045 i 047.
--   okrety_lot_nad — jeden wiersz na okręt: lot po łuku albo utrzymywanie pozycji nad punktem obracającej się planety
--     szer0, dl0 → szer1, dl1: szerokość i długość geograficzna (°). Przelicza je z x_km, y_km lokacji astro_wsp_lokacji
--     rel0: kurs minus kąt orbity na początku; nos_d, nos_e, nos_n: dziób na początku (ku planecie, na wschód, na północ)
--     obrot_s, lot_s, powrot_s: czasy etapów. Miejsce i dziób zawsze wynikają z czasu, jak przy desantach
--     orbita_zapis, kurs_zapis: co gra ostatnio wpisała do mapa_obiekty. Inna wartość w mapa_obiekty oznacza, że okręt
--       przestawiło coś innego (skok, dok, MG): wtedy wiersz znika, a przy samym kursie kurs_wolny = 1

CREATE TABLE IF NOT EXISTS okrety_lot_nad (
  okret_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  planeta_id INT UNSIGNED NOT NULL,
  od_utc DATETIME NOT NULL,
  obrot_s INT UNSIGNED NOT NULL,
  lot_s INT UNSIGNED NOT NULL,
  powrot_s INT UNSIGNED NOT NULL,
  szer0 DECIMAL(9,5) NOT NULL,
  dl0 DECIMAL(9,5) NOT NULL,
  szer1 DECIMAL(9,5) NOT NULL,
  dl1 DECIMAL(9,5) NOT NULL,
  rel0 DECIMAL(8,3) NOT NULL,
  nos_d DOUBLE NOT NULL,
  nos_e DOUBLE NOT NULL,
  nos_n DOUBLE NOT NULL,
  orbita_zapis DECIMAL(6,2) NOT NULL,
  kurs_zapis DECIMAL(6,2) NOT NULL,
  kurs_wolny TINYINT(1) NOT NULL DEFAULT 0,
  wydal_login VARCHAR(64) NOT NULL,
  FOREIGN KEY (okret_id) REFERENCES mapa_obiekty (id) ON DELETE CASCADE,
  FOREIGN KEY (planeta_id) REFERENCES mapa_planety (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v128-lot-nad', 'Lot okrętu nad współrzędne planety: obrót, łuk i utrzymanie pozycji nad punktem')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
