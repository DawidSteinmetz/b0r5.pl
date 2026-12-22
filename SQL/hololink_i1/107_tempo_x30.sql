-- 107 · „Od Proklamacji”: domyślne tempo świata x30 (sekunda = pół minuty). Gra właściwa bez zmian (pliku dla hololink nie ma).
-- Gdzie: TYLKO hololink_i1. Wgrać razem z api/instancje.php (zarządca czasu dostaje przycisk x30).
-- Robi:
--   • zegar świata przechodzi na x30 bez skoku czasu: bieżąca chwila świata zostaje zapisana jako punkt startu nowego tempa,
--   • domyślne tempo nowego zegara (kolumna instancja_zegar.tempo) to 30.
-- Pauza zostaje pauzą (po wznowieniu świat płynie x30). Ponowne wykonanie bezpieczne.
-- Cofnięcie: zarządca czasu albo MG przełącza x60 w Ustawieniach → Świat.

SET NAMES utf8mb4;

-- Kolejność przypisań ma znaczenie: MySQL liczy je od lewej, więc czas świata liczy się jeszcze ze starym tempem i starym punktem startu.
UPDATE instancja_zegar SET
  wirtualny_utc = IF(wstrzymany, wirtualny_utc,
    IF(dogania,
      LEAST(TIMESTAMPADD(SECOND, FLOOR(TIMESTAMPDIFF(SECOND, realny_utc, UTC_TIMESTAMP()) * tempo), wirtualny_utc), UTC_TIMESTAMP()),
      TIMESTAMPADD(SECOND, FLOOR(TIMESTAMPDIFF(SECOND, realny_utc, UTC_TIMESTAMP()) * tempo), wirtualny_utc))),
  realny_utc = UTC_TIMESTAMP(),
  tempo = 30
WHERE id = 1 AND tempo <> 30;

ALTER TABLE instancja_zegar ALTER COLUMN tempo SET DEFAULT 30.000;
