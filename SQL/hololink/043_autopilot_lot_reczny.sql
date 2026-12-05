-- 043 · Autopilot w układzie na fizyce steru (migracja api/migracje/137_autopilot_lot_reczny.sql) — 05|12|16.
-- Gdzie: hololink i hololink_i1 (mechanika wspólna z instancją). Po 042 (w hololink_i1 — po ostatniej wykonanej).
-- Autopilot w układzie na fizyce steru ręcznego: okręt z mostkiem leci do celu tymi samymi silnikami co ręcznie
-- (rozpęd, hamowanie, skręt po łuku), a komputer sam ustawia ciąg na pulpicie silników (L5).
-- auto_cel_* — punkt docelowy (km) albo planeta (wtedy cel liczony na bieżąco, z zapasem auto_orbita_km);
-- auto_trasa_json — omijająca ciała łamana [[kx,ky],...], auto_krok — indeks bieżącego punktu tej łamanej.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'okrety_lot_reczny' AND column_name = 'auto_od_utc');
SET @sql := IF(@jest = 0, 'ALTER TABLE okrety_lot_reczny
  ADD COLUMN auto_cel_kx DOUBLE NULL,
  ADD COLUMN auto_cel_ky DOUBLE NULL,
  ADD COLUMN auto_cel_planeta_id INT NULL,
  ADD COLUMN auto_orbita_km DOUBLE NULL,
  ADD COLUMN auto_trasa_json MEDIUMTEXT NULL,
  ADD COLUMN auto_krok INT NOT NULL DEFAULT 0,
  ADD COLUMN auto_od_utc DATETIME NULL', 'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v137-autopilot-lot-reczny', 'Autopilot w układzie na fizyce steru ręcznego (cel, trasa, krok w okrety_lot_reczny)')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
