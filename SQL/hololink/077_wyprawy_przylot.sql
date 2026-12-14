-- 077 · Wyprawy: premium „Leć do mnie” (źródło: api/migracje/157_wyprawy_przylot.sql).
-- Gdzie: tylko hololink, po 072. Ponowne wykonanie bezpieczne.
-- Wyprawy: „Leć do mnie” (premium, api/wyprawy.php i js/rdzen/misje/lot.js).
--   wyprawy_premium: co ma konto gracza na wyprawach. przylot: 1 = może wezwać statek kuriera w miejsce, w którym stoi.
--   Zaznacza MG w aplikacji „Wyprawa”. Konto bez wiersza nie ma żadnej funkcji premium. MG może wezwać statek zawsze.
-- Ponowne wykonanie bezpieczne.

CREATE TABLE IF NOT EXISTS wyprawy_premium (
  login VARCHAR(64) NOT NULL PRIMARY KEY,
  przylot TINYINT UNSIGNED NOT NULL DEFAULT 0,
  zmieniono_utc DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v157-wyprawy-przylot', 'Wyprawy: funkcja premium „Leć do mnie”, zaznaczana graczowi przez MG')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
