-- 026 · Holokron na końcu śledztwa przy wraku (migracja api/migracje/118_wrak_holokron.sql) — 30|11|16.
-- Gdzie: TYLKO hololink (gra właściwa), nie hololink_i1. Po 025.
-- Śledztwo przy wraku Jedi (narzedzia/planety/MECHANIKA.md 13): kto pierwszy znalazł holokron na końcu tropu
-- (wrak → obóz ocalałych → jaskinia). Zgłasza prototyp przez api/?a=wrak_zglos {co: 'holokron'}. Wymaga 117.

-- Ponowne wykonanie bezpieczne: kolumny dodawane tylko, gdy ich nie ma.
SET @jest := (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'planety_wraki' AND column_name = 'holokron_utc');
SET @sql := IF(@jest = 0, 'ALTER TABLE planety_wraki ADD COLUMN holokron_utc DATETIME NULL AFTER odnalazl_konto, ADD COLUMN holokron_konto VARCHAR(64) NULL AFTER holokron_utc', 'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v118-wrak-holokron', 'Wrak Jedi: zapis pierwszego znalazcy holokronu')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
