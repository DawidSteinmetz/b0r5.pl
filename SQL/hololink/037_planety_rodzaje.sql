-- 037 · Rodzaje planet i historia wyglądu (migracja api/migracje/130_planety_rodzaje.sql) — 02|12|16.
-- Gdzie: TYLKO hololink (gra właściwa), nie hololink_i1. Po 036.
-- Rodzaje planet i historia wyglądu ustalanego przez MG (narzedzia/planety/MECHANIKA.md 32, api/planety_mg.php). Wymaga 032.
--   planety_powierzchnia_historia — stan planety_powierzchnia sprzed każdej zmiany MG (zapis w edytorze, „Usuń ustawienia”,
--     „Wygeneruj ponownie”). „Cofnij” przywraca ostatni wiersz i go usuwa. ziarno NULL: planeta nie miała wpisu MG
--     (wygląd z typu planety, bez desantu). zastapil_login, zastapiono_utc: kto i kiedy go zastąpił.
-- Rodzaj dzikiej planety trafia do istniejącej kolumny planety_odkrycia.typ (tylko nowe odkrycia), więc bez zmian w tej tabeli.

CREATE TABLE IF NOT EXISTS planety_powierzchnia_historia (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  planeta_id INT UNSIGNED NOT NULL,
  ziarno INT UNSIGNED NULL,
  parametry VARCHAR(500) NULL,
  zmienil_login VARCHAR(64) NULL,
  zmieniono_utc DATETIME NULL,
  zastapil_login VARCHAR(64) NOT NULL,
  zastapiono_utc DATETIME NOT NULL,
  KEY ix_planety_powierzchnia_historia (planeta_id, id),
  FOREIGN KEY (planeta_id) REFERENCES mapa_planety (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v130-planety-rodzaje', 'Rodzaje planet z ziarna i historia wyglądu ustalanego przez MG (cofanie zmian)')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
