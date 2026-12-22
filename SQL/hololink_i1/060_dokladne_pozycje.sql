-- 060 · Dokładne pozycje statków (migracja api/migracje/142_dokladne_pozycje.sql) — 09|12|16.
-- Gdzie: hololink i hololink_i1 (mechanika wspólna).
-- Dokładne pozycje statków (nawigacja, 09|12|16). Wymaga 005, 006, 016, 028 i 037.
--   Pozycje jednostek bez zaokrągleń: współrzędne mapy (pc), punkt w układzie i loty (km od słońca), miejsce na orbicie (°)
--   — DOUBLE zamiast DECIMAL(…,1). Statek poza orbitą ma zawsze bezwzględne współrzędne; na orbicie — ciało, wariant
--   orbity i kąt miejsca (trzyma się orbity, gdy ciało krąży). Bez tej migracji gra działa, tylko baza zaokrągla pozycje
--   do 0,1 km (w układzie) i 0,1 pc (między układami). Ponowny import niczego nie psuje.
--   lot_rama_planeta_id — lot w układzie odniesienia ciała (zmiana orbity, lot planeta ↔ księżyc): trasa względem ciała.
--   Bez tej kolumny zmiana orbity działa po staremu (dolot etapami).

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE mapa_obiekty
  MODIFY x DOUBLE NULL,
  MODIFY y DOUBLE NULL,
  MODIFY orbita_deg DOUBLE NULL,
  MODIFY uklad_kx DOUBLE NULL,
  MODIFY uklad_ky DOUBLE NULL,
  MODIFY lot_start_x DOUBLE NULL,
  MODIFY lot_start_y DOUBLE NULL,
  MODIFY lot_cel_x DOUBLE NULL,
  MODIFY lot_cel_y DOUBLE NULL,
  MODIFY lot_start_kx DOUBLE NULL,
  MODIFY lot_start_ky DOUBLE NULL,
  MODIFY lot_cel_kx DOUBLE NULL,
  MODIFY lot_cel_ky DOUBLE NULL;

ALTER TABLE mapa_rozkazy_skokow_jednostki
  MODIFY start_x DOUBLE NOT NULL,
  MODIFY start_y DOUBLE NOT NULL,
  MODIFY wyjscie_x DOUBLE NOT NULL,
  MODIFY wyjscie_y DOUBLE NOT NULL,
  MODIFY wyjscie_kx DOUBLE NULL,
  MODIFY wyjscie_ky DOUBLE NULL;

SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'mapa_obiekty' AND column_name = 'lot_rama_planeta_id');
SET @sql := IF(@jest = 0, 'ALTER TABLE mapa_obiekty ADD COLUMN lot_rama_planeta_id INT UNSIGNED NULL', 'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v142-dokladne-pozycje', 'Dokładne pozycje statków: współrzędne, punkt w układzie, loty i miejsce na orbicie bez zaokrągleń')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
