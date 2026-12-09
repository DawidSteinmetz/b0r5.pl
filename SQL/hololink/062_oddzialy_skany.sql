-- 062 · Skoordynowana analiza obszaru, skany oddziałów w bazie (migracja api/migracje/144_oddzialy_skany.sql) — 09|12|26.
-- Gdzie: TYLKO hololink (gra właściwa), nie hololink_i1. Po 041.
-- Skoordynowana analiza obszaru i skany oddziałów zapisane w bazie (narzedzia/planety/MECHANIKA.md 27, api/desant_oddzial.php).
-- Wymaga 135.
--   oddzialy_skany — skan terenu wykonany przez oddział: środek (m), zasięg (m) i chwila skanu. Rozkaz zapisuje skany
--     z góry, z chwilą, w której drużyna stanie w punkcie skanu; przerwanie rozkazu usuwa skany jeszcze niewykonane.
--     Skan zostaje po powrocie desantu na okręt (desant_id i rozkaz_id bez klucza obcego), bo to wiedza o planecie.
--   desanty_rozkazy.trasa — MEDIUMTEXT: analiza obszaru zapisuje osobną trasę każdej drużyny.

ALTER TABLE desanty_rozkazy MODIFY trasa MEDIUMTEXT NOT NULL;

CREATE TABLE IF NOT EXISTS oddzialy_skany (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  planeta_id INT UNSIGNED NOT NULL,
  desant_id BIGINT UNSIGNED NULL,
  rozkaz_id BIGINT UNSIGNED NULL,
  x DOUBLE NOT NULL,
  y DOUBLE NOT NULL,
  r FLOAT NOT NULL,
  czas_utc DATETIME NOT NULL,
  KEY ix_oddzialy_skany_planeta (planeta_id, czas_utc),
  KEY ix_oddzialy_skany_rozkaz (rozkaz_id, czas_utc),
  FOREIGN KEY (planeta_id) REFERENCES mapa_planety (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v144-oddzialy-skany', 'Desant: skoordynowana analiza obszaru, skany oddziałów zapisane w bazie')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
