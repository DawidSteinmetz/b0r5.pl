-- 020 · Archiwum cen (migracja api/migracje/112_archiwum_cen.sql) — 29|11|16.
-- Gdzie: TYLKO hololink_i1. Po 019.
-- Archiwum cen: punkty przegięcia kursów w czasie świata — 29|11|16.
-- Instancja „Od Proklamacji” notuje historię cen, żeby ją potem pokazać jako archiwum (punkty + szum między nimi).
-- 1) archiwum_cen: punkty przegięcia serii (zygzak: ekstremum po zwrocie o więcej niż próg, a w długim trendzie
--    punkt co 30 dni świata). rodzaj: gielda (klucz = symbol instrumentu CDEX) albo rynek (klucz = „Planeta|KOD”,
--    cena rynku planety z zapasem po dostawach transportowców). czas_s — czas świata (unix).
-- 2) archiwum_cen_stan: bieżący stan serii — ostatni punkt, kandydat na ekstremum, ostatnia próbka, kierunek ruchu.
-- Zapisuje api/archiwum_cen.php (archiwum_notuj) z api/gielda.php (gielda_dociagnij) i api/ttd.php (ttd_zapas_zmien).

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS archiwum_cen (
  rodzaj VARCHAR(10) NOT NULL,
  klucz VARCHAR(100) NOT NULL,
  czas_s BIGINT NOT NULL,
  cena DECIMAL(18,4) NOT NULL,
  PRIMARY KEY (rodzaj, klucz, czas_s)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS archiwum_cen_stan (
  rodzaj VARCHAR(10) NOT NULL,
  klucz VARCHAR(100) NOT NULL,
  kierunek TINYINT NOT NULL DEFAULT 0,
  punkt_s BIGINT NOT NULL,
  punkt_cena DECIMAL(18,4) NOT NULL,
  ekstr_s BIGINT NOT NULL,
  ekstr_cena DECIMAL(18,4) NOT NULL,
  probka_s BIGINT NOT NULL,
  probka_cena DECIMAL(18,4) NOT NULL,
  PRIMARY KEY (rodzaj, klucz)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis) VALUES ('v112-archiwum-cen', 'Archiwum cen: punkty przegięcia kursów giełdy i rynków planet')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
