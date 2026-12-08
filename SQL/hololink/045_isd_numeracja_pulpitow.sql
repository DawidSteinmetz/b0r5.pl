-- 045 · Mostek ISD: nowa numeracja pulpitów — konsole L1–L5 obok siebie (narzedzia/mostek/PULPITY_ISD_NOWE.md) — 05|12|16.
-- Gdzie: hololink i hololink_i1 (mechanika wspólna z instancją). Po 044. Bezpieczna do ponowienia (znacznik w `ustawienia`).
-- Przydziały załogi do pulpitów ISD przechodzą na nowe numery:
--   L3 Osłony → L2, L5 Silniki → L3, L6 Nawigacja → L4, P3 Kontrola ognia → L5, L2 Desant → P3, L4 Flota → L6.
-- Zamiana dwufazowa (najpierw '~' + nowy numer), żeby nie trafić na klucz główny (obiekt, pulpit) w trakcie.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @zrob := (SELECT COUNT(*) = 0 FROM ustawienia WHERE klucz = 'isd_numeracja_pulpitow');

UPDATE okrety_stanowiska SET pulpit = CONCAT('~', CASE pulpit
    WHEN 'L3' THEN 'L2' WHEN 'L5' THEN 'L3' WHEN 'L6' THEN 'L4' WHEN 'P3' THEN 'L5' WHEN 'L2' THEN 'P3' WHEN 'L4' THEN 'L6' END)
  WHERE @zrob AND pulpit IN ('L2', 'L3', 'L4', 'L5', 'L6', 'P3');
UPDATE okrety_stanowiska SET pulpit = SUBSTRING(pulpit, 2) WHERE @zrob AND pulpit LIKE '~%';

UPDATE bitwy_stanowiska SET pulpit = CONCAT('~', CASE pulpit
    WHEN 'L3' THEN 'L2' WHEN 'L5' THEN 'L3' WHEN 'L6' THEN 'L4' WHEN 'P3' THEN 'L5' WHEN 'L2' THEN 'P3' WHEN 'L4' THEN 'L6' END)
  WHERE @zrob AND pulpit IN ('L2', 'L3', 'L4', 'L5', 'L6', 'P3');
UPDATE bitwy_stanowiska SET pulpit = SUBSTRING(pulpit, 2) WHERE @zrob AND pulpit LIKE '~%';

INSERT IGNORE INTO ustawienia (klucz, wartosc, opis)
  VALUES ('isd_numeracja_pulpitow', '2', 'Mostek ISD: przydziały załogi przeniesione na numerację pulpitów z 05|12|16 (SQL 045)');
