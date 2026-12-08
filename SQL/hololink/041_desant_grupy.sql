-- 041 · Grupy oddziałów desantu i okopy (migracja api/migracje/135_desant_grupy.sql) — 04|12|26.
-- Gdzie: TYLKO hololink (gra właściwa), nie hololink_i1. Po 040.
-- Grupy oddziałów desantu i okopy (narzedzia/planety/MECHANIKA.md 27, api/desant_oddzial.php). Wymaga 127.
--   desanty_grupy — podział oddziału Sentinela na grupy z całych drużyn (6 drużyn po 12, dowodzenie zostaje w grupie 0).
--     druzyny: maska bitowa drużyn grupy (bit 0 = drużyna 1). Bez wierszy oddział jest jedną grupą 0 ze wszystkimi drużynami.
--     Połączona grupa znika z tabeli; jej rozkazy zostają jako historia (budowy baz i okopów liczą się z nich).
--   desanty_rozkazy.grupa — której grupy dotyczy rozkaz (0: grupa główna z dowodzeniem).
-- Okop to zwykły rozkaz („okop”), więc nie potrzebuje kolumny (`rodzaj` to VARCHAR).

-- Ponowne wykonanie bezpieczne: kolumna i indeks dodawane tylko, gdy ich nie ma.
SET @jest := (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'desanty_rozkazy' AND column_name = 'grupa');
SET @sql := IF(@jest = 0, 'ALTER TABLE desanty_rozkazy ADD COLUMN grupa TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER desant_id, ADD KEY ix_desanty_rozkazy_grupa (desant_id, grupa, id)', 'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

CREATE TABLE IF NOT EXISTS desanty_grupy (
  desant_id BIGINT UNSIGNED NOT NULL,
  nr TINYINT UNSIGNED NOT NULL,
  druzyny TINYINT UNSIGNED NOT NULL,
  utworzono_utc DATETIME NOT NULL,
  PRIMARY KEY (desant_id, nr),
  FOREIGN KEY (desant_id) REFERENCES desanty (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v135-desant-grupy', 'Desant: podział oddziału na grupy z drużyn, okopy')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
