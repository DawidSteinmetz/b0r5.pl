-- 191 · Miejsca na tarczy planety: lokalizacje.na_mapie = 1 pokazuje miejsce na mapie (potrzebne x_km i y_km).
-- Czyta scena_miejsca_mapy (api/sceny.php). Ponowne wykonanie bezpieczne.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'lokalizacje' AND column_name = 'na_mapie');
SET @sql := IF(@jest = 0,
  'ALTER TABLE lokalizacje ADD COLUMN na_mapie TINYINT(1) NOT NULL DEFAULT 0 COMMENT ''1 = znacznik na tarczy planety (mapa)''',
  'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v191-miejsca-na-mapie', 'Lokacje: kolumna na_mapie (znacznik na tarczy planety)')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
