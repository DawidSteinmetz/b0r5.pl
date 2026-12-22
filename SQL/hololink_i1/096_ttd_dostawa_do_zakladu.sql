-- 096 · OPEN TTD: dostawa do własnego zakładu (źródło: api/migracje/176_ttd_dostawa_do_zakladu.sql).
-- Gdzie: hololink i hololink_i1, po 095. Ponowne wykonanie bezpieczne.
-- OPEN TTD: dostawa ładunku do własnego zakładu zamiast sprzedaży na rynku.
-- ttd_trasy.tryb, p_tryb = 'zaklad': towar kupiony na planecie załadunku trafia do magazynu surowców zakładów tej samej firmy
-- na planecie rozładunku (gosp_stany, strefa 'we'); co się nie zmieści, idzie na rynek.
-- Logika: api/ttd.php (ttd_rozlicz), api/zaklady_silnik.php (zak_przyjmij). Po 121 i 172. Ponowne wykonanie bezpieczne.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE ttd_trasy
  MODIFY COLUMN tryb ENUM('handel','fracht','zaklad') NOT NULL DEFAULT 'handel',
  MODIFY COLUMN p_tryb ENUM('handel','fracht','zaklad') NOT NULL DEFAULT 'handel';

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v176-ttd-dostawa-do-zakladu', 'OPEN TTD: rozładunek w magazynie własnego zakładu zamiast sprzedaży')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
