-- 097 · OPEN TTD: załadunek z własnego zakładu (źródło: api/migracje/177_ttd_zaladunek_z_zakladu.sql).
-- Gdzie: hololink i hololink_i1, po 096. Ponowne wykonanie bezpieczne.
-- OPEN TTD: załadunek z magazynu własnego zakładu (kopalni, huty, fabryki) zamiast zakupu na rynku.
-- ttd_trasy.z_zakladu, p_z_zakladu = 1: towar w drogę A → B (p_: z powrotem) pochodzi z magazynów wyrobów zakładów tej samej
-- firmy na planecie załadunku; czego tam brakuje, firma kupuje na rynku. Zakład odkłada towar dla takich statków.
-- Logika: api/ttd.php (ttd_rozlicz), api/zaklady_silnik.php (zak_zabierz, zak_rezerwy). Po 176. Ponowne wykonanie bezpieczne.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'ttd_trasy' AND column_name = 'z_zakladu');
SET @sql := IF(@jest = 0,
  'ALTER TABLE ttd_trasy ADD COLUMN z_zakladu TINYINT(1) NOT NULL DEFAULT 0, ADD COLUMN p_z_zakladu TINYINT(1) NOT NULL DEFAULT 0',
  'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v177-ttd-zaladunek-z-zakladu', 'OPEN TTD: załadunek z magazynu własnego zakładu')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
