-- 095 · OPEN TTD: zmiana trasy po dokończeniu kursu (źródło: api/migracje/175_ttd_zmiana_trasy.sql).
-- Gdzie: hololink i hololink_i1, po 094. Ponowne wykonanie bezpieczne.
-- OPEN TTD: zmiana działającej trasy po dokończeniu kursu.
-- ttd_trasy.nastepna      — nowa trasa (JSON: planety, ładunki), na którą statek przejdzie po najbliższym rozładunku; NULL = brak zmiany.
-- ttd_trasy.nastepna_od_s — chwila świata, w której gracz zlecił zmianę: statek, który leciał wtedy pusty, zmienia trasę po przylocie.
-- Logika: api/ttd.php (ttd_rozlicz, ttd_przejdz). Ponowne wykonanie bezpieczne.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'ttd_trasy' AND column_name = 'nastepna');
SET @sql := IF(@jest = 0,
  'ALTER TABLE ttd_trasy ADD COLUMN nastepna TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL, ADD COLUMN nastepna_od_s BIGINT NULL',
  'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v175-ttd-zmiana-trasy', 'OPEN TTD: zmiana trasy po dokończeniu kursu, z dolotem na nowy start')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
