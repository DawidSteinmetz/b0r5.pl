-- 039 · Księżyce jako ciała mapy (migracja api/migracje/132_ksiezyce_jako_ciala.sql) — 04|12|26.
-- Gdzie: TYLKO hololink (gra właściwa), nie hololink_i1. Po 038. Wymaga MySQL 8.
-- Wszystkie księżyce jako osobne ciała, tak jak Nar Shaddaa (migracje 026–027): można je zaznaczyć na mapie,
-- wyznaczyć jako cel lotu i wejść na ich orbitę.
--
-- Księżyc to wiersz mapa_planety we współrzędnych planety macierzystej (ten sam układ, wyższe id, więc okręt
-- przylatujący na współrzędne układu dalej trafia do planety) i wiersz planety_cykle z macierz_planeta_id oraz orbitą
-- wokół planety. Mapa rysuje go wtedy na orbicie planety, a okno okrętu pokazuje planetę macierzystą na niebie.
--
-- 1. Planety bez wpisów w planety_ksiezyce (księżyce wyliczane z liczby na mapie, api/astro.php astro_cykl) dostają
--    te wpisy z identycznymi parametrami: CRC32 w MySQL liczy to samo co crc32() w PHP, więc żaden księżyc nie zmienia
--    nazwy, orbity ani fazy.
-- 2. Księżyce bez średnicy dostają ją z nazwy (do 0,3 średnicy planety).
-- 3. Każdy księżyc dostaje wiersz mapa_planety (kategoria widoczności, region i słońca jak planeta; doba = obieg, bo
--    księżyc jest zwrócony do planety jedną stroną), planety_cykle, planety_gry i wiedzę graczy, którzy znają planetę.
--    Planety z map dostają id poniżej 1 000 000 000, księżyce planet z gwiazd szumu — od 2 000 000 000
--    (KSIEZYC_SZUM_ID_OD w api/astro.php). Nowe układy z szumu tworzą księżyce same (ksiezyce_jako_ciala).
-- Pomija: czarne dziury, księżyce księżyców, nieodkryte układy questów (dostaną księżyce przy odkryciu) i nazwy już
-- zajęte przez inną planetę (np. kanoniczna planeta o tej samej nazwie zostaje sobą).
--
-- Wymaga MySQL 8 (ROW_NUMBER) i migracji 026, 098 oraz 129 (typ_ciala). Ponowny import niczego nie psuje.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ---------- 1. wygenerowane księżyce do planety_ksiezyce ----------
DROP TEMPORARY TABLE IF EXISTS tmp_nr_ksiezyca;
CREATE TEMPORARY TABLE tmp_nr_ksiezyca (i TINYINT UNSIGNED PRIMARY KEY, rzym VARCHAR(3) NOT NULL);
INSERT INTO tmp_nr_ksiezyca VALUES (0,'I'),(1,'II'),(2,'III'),(3,'IV'),(4,'V'),(5,'VI');

DROP TEMPORARY TABLE IF EXISTS tmp_planety_z_ksiezycami;
CREATE TEMPORARY TABLE tmp_planety_z_ksiezycami AS
SELECT p.id, p.nazwa, LEAST(6, p.ksiezyce) AS ile,
       COALESCE(NULLIF(c.srednica_km, 0), NULLIF(p.srednica, 0), 8000 + CRC32(CONCAT('1|', LOWER(TRIM(p.nazwa)))) % 9000) AS sr
FROM mapa_planety p
LEFT JOIN planety_cykle c ON c.planeta_id = p.id
WHERE p.ksiezyce > 0 AND p.typ_ciala <> 'czarna_dziura' AND p.kategoria <> 'nieodkryta'
  AND c.macierz_planeta_id IS NULL
  AND NOT EXISTS (SELECT 1 FROM planety_ksiezyce k WHERE k.planeta_id = p.id);

INSERT IGNORE INTO planety_ksiezyce (planeta_id, nazwa, promien_orbity_km, okres_dni, faza_deg, srednica_km)
SELECT g.id, CONCAT(g.nazwa, ' ', n.rzym),
       ROUND(g.sr / 2 * (15 + n.i * 9 + CRC32(CONCAT(10 + n.i, '|', LOWER(TRIM(g.nazwa)))) % 6), 1),
       GREATEST(0.2, ROUND(27.32 * POW(g.sr / 2 * (15 + n.i * 9 + CRC32(CONCAT(10 + n.i, '|', LOWER(TRIM(g.nazwa)))) % 6) / 384400, 1.5)
                           * POW(12742 / g.sr, 1.5), 3)),
       CRC32(CONCAT(20 + n.i, '|', LOWER(TRIM(g.nazwa)))) % 360,
       NULL
FROM tmp_planety_z_ksiezycami g JOIN tmp_nr_ksiezyca n ON n.i < g.ile;

-- ---------- 2. średnica księżyca z nazwy (ksiezyc_srednica w api/astro.php) ----------
UPDATE planety_ksiezyce k
JOIN mapa_planety p ON p.id = k.planeta_id
LEFT JOIN planety_cykle c ON c.planeta_id = p.id
SET k.srednica_km = ROUND(LEAST(0.3 * COALESCE(NULLIF(c.srednica_km, 0), NULLIF(p.srednica, 0), 8000 + CRC32(CONCAT('1|', LOWER(TRIM(p.nazwa)))) % 9000),
                                600 + CRC32(CONCAT('40|', LOWER(TRIM(k.nazwa)))) % 3400))
WHERE k.srednica_km IS NULL OR k.srednica_km <= 0;

-- ---------- 3. księżyce jako wiersze mapy ----------
DROP TEMPORARY TABLE IF EXISTS tmp_nowe_ksiezyce;
CREATE TEMPORARY TABLE tmp_nowe_ksiezyce AS
SELECT k.planeta_id AS macierz, k.nazwa, k.promien_orbity_km, k.okres_dni, k.faza_deg, k.srednica_km,
       p.region, p.x, p.y, p.slonca, p.rok, p.kategoria, p.id >= 1000000000 AS szum,
       ROW_NUMBER() OVER (PARTITION BY p.id >= 1000000000 ORDER BY p.id, k.promien_orbity_km, k.nazwa) AS nr
FROM planety_ksiezyce k
JOIN mapa_planety p ON p.id = k.planeta_id
LEFT JOIN planety_cykle c ON c.planeta_id = p.id
WHERE p.typ_ciala <> 'czarna_dziura' AND p.kategoria <> 'nieodkryta' AND c.macierz_planeta_id IS NULL
  AND NOT EXISTS (SELECT 1 FROM mapa_planety m WHERE m.nazwa = k.nazwa);

SET @max_mapa := (SELECT COALESCE(MAX(id), 0) FROM mapa_planety WHERE id < 1000000000);
SET @max_szum := (SELECT GREATEST(1999999999, COALESCE(MAX(id), 0)) FROM mapa_planety WHERE id >= 2000000000);

INSERT IGNORE INTO mapa_planety (id, nazwa, region, x, y, grawitacja, slonca, ksiezyce, doba, rok, srednica, kategoria)
SELECT IF(t.szum, @max_szum, @max_mapa) + t.nr, t.nazwa, t.region, t.x, t.y, ROUND(t.srednica_km / 12742, 3), t.slonca, 0,
       ROUND(t.okres_dni * 24, 2), t.rok, t.srednica_km, t.kategoria
FROM tmp_nowe_ksiezyce t;

-- Cykl: orbita wokół planety macierzystej (tylko nowe wiersze — w tym samym miejscu mapy co planeta).
INSERT IGNORE INTO planety_cykle (planeta_id, macierz_planeta_id, promien_wokol_km, okres_wokol_dni, faza_wokol_deg, doba_h, srednica_km)
SELECT m.id, t.macierz, t.promien_orbity_km, t.okres_dni, t.faza_deg, ROUND(t.okres_dni * 24, 4), t.srednica_km
FROM tmp_nowe_ksiezyce t JOIN mapa_planety m ON m.nazwa = t.nazwa AND m.x = t.x AND m.y = t.y;

INSERT IGNORE INTO planety_gry (planeta_id, typ_planety, zastrzezona)
SELECT m.id, ELT(1 + CRC32(CONCAT('41|', LOWER(TRIM(t.nazwa)))) % 4, 'skalista', 'lodowa', 'pustynna', 'wulkaniczna'),
       COALESCE((SELECT g.zastrzezona FROM planety_gry g WHERE g.planeta_id = t.macierz), 0)
FROM tmp_nowe_ksiezyce t JOIN mapa_planety m ON m.nazwa = t.nazwa AND m.x = t.x AND m.y = t.y;

-- Kto zna planetę, zna i jej księżyce.
INSERT IGNORE INTO planety_wiedza (konto_login, planeta_id, zrodlo, zrodlo_id)
SELECT w.konto_login, c.planeta_id, w.zrodlo, w.zrodlo_id
FROM planety_cykle c JOIN planety_wiedza w ON w.planeta_id = c.macierz_planeta_id
WHERE c.macierz_planeta_id IS NOT NULL;

DROP TEMPORARY TABLE IF EXISTS tmp_nowe_ksiezyce;
DROP TEMPORARY TABLE IF EXISTS tmp_planety_z_ksiezycami;
DROP TEMPORARY TABLE IF EXISTS tmp_nr_ksiezyca;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v132-ksiezyce-jako-ciala', 'Wszystkie księżyce jako ciała mapy (cel lotu i orbity), jak Nar Shaddaa')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
