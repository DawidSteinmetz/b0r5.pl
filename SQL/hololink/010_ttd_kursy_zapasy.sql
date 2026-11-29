-- 010 · Transport galaktyczny, etap 2: kursy tras, zapasy rynku, dziennik kursów (migracja api/migracje/104_ttd_kursy_zapasy.sql) — 29|11|16.
-- Gdzie: hololink ORAZ hololink_i1. Wymaga 007.
-- Transport galaktyczny, etap 2: kursy tras w czasie świata, rynek z zapasami, dziennik kursów — 29|11|16.
-- Logika: api/ttd.php (ttd_rozlicz). Wspólne dla gry właściwej i instancji; czasy w sekundach świata (czas_teraz()).
--
-- ttd_trasy (dopisane kolumny):
--   tryb      — handel: firma kupuje towar na A po cenie lokalnej i sprzedaje na B;
--               fracht: wozi cudzy ładunek za opłatę tranzytową (nadawcy płacą najwyżej 60% różnicy cen B − A).
--   start_s   — chwila świata, od której liczą się cykle (po dolocie statku na A); NULL, gdy trasa nie działa.
--   obieg_s   — długość cyklu: załadunek 3 h, lot A → B, rozładunek 3 h, powrót.
--   lot_s     — sam lot A → B (do rysowania statku na mapie).
--   cykle_od_startu — kursy rozliczone od ostatniego uruchomienia (indeks cyklu); kursow — wszystkie kursy; przychod / koszt — sumy (kr); komunikat — ostatni problem.
-- ttd_zapasy: zapas ponad normę (dodatni — nadwyżka po dostawach, ujemny — drenaż po zakupach) towaru na planecie.
--   Cena lokalna × (1 − 0,5 × zapas / skala), skala = 3 doby obrotu planety; zapas wygasa z półokresem 2 dni świata.
-- ttd_kursy: dziennik rozliczonych kursów (raporty tras).

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'ttd_trasy' AND column_name = 'tryb');
SET @sql := IF(@jest = 0,
  'ALTER TABLE ttd_trasy
     ADD COLUMN tryb ENUM(''handel'',''fracht'') NOT NULL DEFAULT ''handel'' AFTER towar,
     ADD COLUMN start_s BIGINT NULL,
     ADD COLUMN obieg_s INT UNSIGNED NULL,
     ADD COLUMN lot_s INT UNSIGNED NULL,
     ADD COLUMN kursow INT UNSIGNED NOT NULL DEFAULT 0,
     ADD COLUMN cykle_od_startu INT UNSIGNED NOT NULL DEFAULT 0,
     ADD COLUMN przychod BIGINT NOT NULL DEFAULT 0,
     ADD COLUMN koszt BIGINT NOT NULL DEFAULT 0,
     ADD COLUMN ostatni_kurs_s BIGINT NULL,
     ADD COLUMN komunikat VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL',
  'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

CREATE TABLE IF NOT EXISTS ttd_zapasy (
  planeta VARCHAR(160) NOT NULL,
  towar VARCHAR(40) NOT NULL,
  zapas_t DECIMAL(16,1) NOT NULL DEFAULT 0,
  czas_s BIGINT NOT NULL COMMENT 'chwila świata ostatniej zmiany (do wygaszania)',
  PRIMARY KEY (planeta, towar)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ttd_kursy (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  trasa_id BIGINT UNSIGNED NOT NULL,
  koniec_s BIGINT NOT NULL COMMENT 'chwila świata rozładunku na B',
  ilosc_t DECIMAL(12,1) NOT NULL,
  cena_a DECIMAL(12,2) NOT NULL,
  cena_b DECIMAL(12,2) NOT NULL,
  przychod BIGINT NOT NULL,
  koszt BIGINT NOT NULL,
  uwagi VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL,
  KEY ix_ttd_kursy_trasa (trasa_id, koniec_s),
  FOREIGN KEY (trasa_id) REFERENCES ttd_trasy (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v104-ttd-kursy-zapasy', 'Transport galaktyczny, etap 2: kursy tras w czasie świata, rynek z zapasami, dziennik kursów')
ON DUPLICATE KEY UPDATE opis=VALUES(opis);
