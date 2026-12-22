-- 055 · Skok ze studni na przeciążeniu (migracja api/migracje/140_skok_ze_studni.sql) — 08|12|16.
-- Gdzie: hololink i hololink_i1 (mechanika wspólna).
-- Skok ze studni grawitacyjnej na przeciążeniu hipernapędu (api/studnia.php, narzedzia/mostek/MECHANIKA.md 11.7). Wymaga 006.
--   mapa_rozkazy_skokow_jednostki.uszk_reaktor, uszk_naped — punkty sprawności, które jednostka straci po tym skoku
--   (losowane przy rozkazie; 0 — bez uszkodzeń). Bez tej migracji skoki działają, tylko przeciążenie jest niedostępne.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'mapa_rozkazy_skokow_jednostki' AND column_name = 'uszk_reaktor');
SET @sql := IF(@jest = 0, 'ALTER TABLE mapa_rozkazy_skokow_jednostki
  ADD COLUMN uszk_reaktor TINYINT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN uszk_naped TINYINT UNSIGNED NOT NULL DEFAULT 0', 'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v140-skok-ze-studni', 'Skok ze studni grawitacyjnej na przeciążeniu: uszkodzenia hipernapędu i reaktora po skoku')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
