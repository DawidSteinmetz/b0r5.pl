-- 032 · Wygląd powierzchni planet z konsoli MG (migracja api/migracje/124_planety_powierzchnia.sql) — 30|11|16.
-- Gdzie: TYLKO hololink (gra właściwa), nie hololink_i1. Po 031.
-- Wygląd powierzchni planet ustalany przez MG (narzedzia/planety/MECHANIKA.md 24). Wymaga 122 i 123.
-- Jeden wiersz na planetę z mapa_planety: znaną z map (np. Tatooine) albo odkrytą przy gwieździe szumu.
--   ziarno     — z niego powstaje teren; przy odkrytych planetach zawsze takie jak w planety_odkrycia,
--                przy planetach z map wyliczone z id albo nadane przez MG
--   parametry  — JSON z ustawieniami MG (sprawdza je api/planety_mg.php); brak wiersza = planeta bez ustawień MG
-- Zapisy odkrywców (planety_odkrycia: skan, lądowanie, ziarno powierzchni) zostają osobno i nie zmieniają się.

CREATE TABLE IF NOT EXISTS planety_powierzchnia (
  planeta_id INT UNSIGNED NOT NULL PRIMARY KEY,
  ziarno INT UNSIGNED NOT NULL,
  parametry VARCHAR(500) NOT NULL,
  zmienil_login VARCHAR(64) NOT NULL,
  zmieniono_utc DATETIME NOT NULL,
  UNIQUE KEY ux_planety_powierzchnia_ziarno (ziarno),
  FOREIGN KEY (planeta_id) REFERENCES mapa_planety (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v124-planety-powierzchnia', 'Wygląd powierzchni planet z konsoli MG (planety z map i odkryte układy)')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
