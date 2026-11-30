-- 035 · Oddziały desantu: rozkazy i porucznicy (migracja api/migracje/127_desant_oddzialy.sql) — 01|12|16.
-- Gdzie: TYLKO hololink (gra właściwa), nie hololink_i1. Po 034.
-- Oddziały desantu: rozkazy i porucznicy (narzedzia/planety/MECHANIKA.md 27, api/desant_oddzial.php). Wymaga 126.
--   desanty.porucznik_login — gracz, któremu kapitan oddał oddział tego Sentinela (NULL: dowodzi kapitan)
--   desanty_rozkazy — rozkazy oddziałów. Liczy się ostatni wiersz desantu, wcześniejsze zostają jako historia.
--     start_*: gdzie oddział był przy wydaniu rozkazu, trasa: JSON {m: marsz, p: przeczesywanie}
--     narada_s, marsz_s, zadanie_s: czasy etapów; miejsce i stan oddziału wynikają z nich i z trasy
--     od_porucznika = 1: rozkaz porucznika (0: kapitana, pierwszego oficera albo MG)
--     przerwano_utc: kiedy nowy rozkaz albo „Stój” przerwał ten rozkaz lub zwinął trzymane pozycje
-- Obozu nie ma w bazie: oddział obozuje, gdy nie ma rozkazu ani trzymanych pozycji.

-- Ponowne wykonanie bezpieczne: kolumna dodawana tylko, gdy jej nie ma.
SET @jest := (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'desanty' AND column_name = 'porucznik_login');
SET @sql := IF(@jest = 0, 'ALTER TABLE desanty ADD COLUMN porucznik_login VARCHAR(64) NULL AFTER wydal_login', 'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

CREATE TABLE IF NOT EXISTS desanty_rozkazy (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  desant_id BIGINT UNSIGNED NOT NULL,
  rodzaj VARCHAR(16) NOT NULL,
  start_x DOUBLE NOT NULL,
  start_y DOUBLE NOT NULL,
  cel_x DOUBLE NOT NULL,
  cel_y DOUBLE NOT NULL,
  trasa TEXT NOT NULL,
  login VARCHAR(64) NOT NULL,
  od_porucznika TINYINT(1) NOT NULL DEFAULT 0,
  wydano_utc DATETIME NOT NULL,
  narada_s SMALLINT UNSIGNED NOT NULL,
  marsz_s SMALLINT UNSIGNED NOT NULL,
  zadanie_s SMALLINT UNSIGNED NOT NULL,
  przerwano_utc DATETIME NULL,
  KEY ix_desanty_rozkazy_desant (desant_id, id),
  FOREIGN KEY (desant_id) REFERENCES desanty (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v127-desant-oddzialy', 'Desant: rozkazy oddziałów liczone z czasu i porucznicy')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
