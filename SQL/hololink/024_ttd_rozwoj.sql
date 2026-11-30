-- 024 · Rozwój planet i rankingi firm (migracja api/migracje/116_ttd_rozwoj.sql) — 30|11|16.
-- Gdzie: hololink ORAZ hololink_i1. Po 010.
-- Transport galaktyczny: rozwój planet od dostaw i rankingi firm — 30|11|16.
-- ttd_wklad: wkład firmy w planetę (jeden wiersz na firmę i planetę), zapisywany przy każdym rozliczonym kursie
-- (api/ttd.php: ttd_wklad_kursu). Rozwój planety = suma przyrostów wszystkich firm; mnoży jej produkcję i zużycie.
--   przyrost      — ułamek PKB bazowego (0,01 = 1% = 1 punkt rankingu), trwały;
--   dostarczono_t — tony rozładowane na planecie, nadano_t — tony z niej wywiezione;
--   tonoparseki   — tony × parseki kursów zakończonych na planecie; zysk_kr — przychód − zakup ładunku tych kursów.
-- ttd_chlonnosc: ile ton towaru planeta już przyjęła na poczet rozwoju (maleje o jej dobowe zużycie na dobę świata).
-- Wiersze ttd_wklad zostają po usunięciu trasy. Wymaga 104 (ttd_kursy).
-- Na start: tonaż, tonoparseki i zysk z dotychczasowych kursów (rozwój bez historii — liczy się od teraz).
-- Przenosi je tylko do pustej tabeli, więc ponowne wykonanie niczego nie podwaja.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ttd_wklad (
  firma_id VARCHAR(40) NOT NULL COMMENT 'id firmy z datapad_dane firmy',
  planeta VARCHAR(160) NOT NULL,
  przyrost DOUBLE NOT NULL DEFAULT 0,
  dostarczono_t DOUBLE NOT NULL DEFAULT 0,
  nadano_t DOUBLE NOT NULL DEFAULT 0,
  tonoparseki DOUBLE NOT NULL DEFAULT 0,
  zysk_kr BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (firma_id, planeta),
  KEY ix_ttd_wklad_planeta (planeta)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ttd_chlonnosc (
  planeta VARCHAR(160) NOT NULL,
  towar VARCHAR(40) NOT NULL,
  zajete_t DOUBLE NOT NULL DEFAULT 0,
  czas_s BIGINT NOT NULL COMMENT 'chwila świata ostatniej zmiany',
  PRIMARY KEY (planeta, towar)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @pusta := (SELECT COUNT(*) = 0 FROM ttd_wklad);

INSERT INTO ttd_wklad (firma_id, planeta, dostarczono_t, nadano_t, tonoparseki, zysk_kr)
SELECT x.firma_id, x.planeta, SUM(x.dost), SUM(x.nad), SUM(x.tpc), SUM(x.zysk)
FROM (
  SELECT t.firma_id, pb.nazwa AS planeta, k.ilosc_t AS dost, 0 AS nad,
    k.ilosc_t * SQRT(POW(pb.x - pa.x, 2) + POW(pb.y - pa.y, 2)) AS tpc, k.przychod - k.koszt AS zysk
  FROM ttd_kursy k JOIN ttd_trasy t ON t.id = k.trasa_id
  JOIN mapa_planety pa ON pa.id = t.planeta_a JOIN mapa_planety pb ON pb.id = t.planeta_b
  WHERE k.ilosc_t > 0
  UNION ALL
  SELECT t.firma_id, pa.nazwa, 0, k.ilosc_t, 0, 0
  FROM ttd_kursy k JOIN ttd_trasy t ON t.id = k.trasa_id
  JOIN mapa_planety pa ON pa.id = t.planeta_a
  WHERE k.ilosc_t > 0
) x
WHERE @pusta = 1
GROUP BY x.firma_id, x.planeta;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v116-ttd-rozwoj', 'Transport galaktyczny: rozwój planet od dostaw i rankingi firm (wkład firm w planety)')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
