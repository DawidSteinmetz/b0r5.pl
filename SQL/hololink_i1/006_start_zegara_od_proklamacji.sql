-- 006 · Start zegara instancji „Od Proklamacji”.
-- Gdzie: TYLKO hololink_i1. Wymaga 001 (tabela instancja_zegar).
-- Start świata: 1|1|0 00:00 czasu gry (01.01.2010 00:00 Europe/Warsaw = 31.12.2009 23:00 UTC), tempo x60,
-- po dogonieniu dzisiaj płynie x1. Zegar rusza w chwili wykonania.
-- Ponowne uruchomienie NIE restartuje świata (INSERT IGNORE). Restart od zera: najpierw DELETE FROM instancja_zegar;
-- Tempo i pauzę zmienia MG w grze: Ustawienia → Świat.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT IGNORE INTO instancja_zegar (id, realny_utc, wirtualny_utc, tempo, wstrzymany, dogania)
VALUES (1, UTC_TIMESTAMP(), '2009-12-31 23:00:00', 60, 0, 1);
