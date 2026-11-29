-- 001 · Zegar świata instancji (migracja api/migracje/100_zegar_instancji.sql) — 29|11|16.
-- Gdzie: hololink ORAZ hololink_i1. W hololink tabela zostaje pusta — gra płynie z czasem realnym.
-- Instancja to osobna baza (np. hololink_i1) z tym samym schematem i tym samym kodem. Jedyna różnica
-- w mechanice między grą właściwą a instancją to aktualny czas i tempo — oba trzyma ta tabela.
--
-- Bez wiersza (gra właściwa) świat płynie 1:1 z czasem realnym. Z wierszem (instancja):
--   teraz = wirtualny_utc + (czas realny − realny_utc) × tempo      (wstrzymany = 1: teraz = wirtualny_utc)
--   dogania = 1: czas instancji nie wyprzedza realnego — po dogonieniu „dzisiaj” płynie dalej x1.
-- Zmiana tempa albo pauza (MG, api ?a=mg_zegar) przepina punkt odniesienia: realny_utc = teraz realne,
-- wirtualny_utc = bieżący czas instancji, więc zegar nie skacze.
-- PHP (polaczenie.php) ustawia w połączeniu instancji SET timestamp = czas instancji, więc NOW(),
-- UTC_TIMESTAMP() i CURRENT_TIMESTAMP w zapytaniach też podają czas świata.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS instancja_zegar (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY CHECK (id = 1),
  realny_utc DATETIME NOT NULL COMMENT 'chwila realna punktu odniesienia',
  wirtualny_utc DATETIME NOT NULL COMMENT 'czas świata w tej chwili',
  tempo DECIMAL(10,3) NOT NULL DEFAULT 60.000 CHECK (tempo > 0),
  wstrzymany TINYINT(1) NOT NULL DEFAULT 0,
  dogania TINYINT(1) NOT NULL DEFAULT 1 COMMENT '1 = po dogonieniu czasu realnego płynie x1'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v100-zegar-instancji', 'Zegar świata instancji: punkt odniesienia, tempo, pauza, doganianie czasu realnego')
ON DUPLICATE KEY UPDATE opis=VALUES(opis);
