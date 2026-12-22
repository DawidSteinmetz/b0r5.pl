-- 048 · Księżyce dalej od planety i mniejsze (migracja api/migracje/139_ksiezyce_dalej_mniejsze.sql) — 06|12|16.
-- Gdzie: hololink i hololink_i1 (mechanika wspólna z instancją). Po 047. Bezpieczna do ponowienia.
-- Księżyce dalej od planety i mniejsze. Wygenerowane księżyce (z liczby na mapie, api/astro.php astro_cykl) miały
-- orbity 15–60 promieni planety i średnicę do 0,3 planety — w oknie i w Desancie wisiały tuż przy planecie i były
-- za duże. Teraz: orbita 40 + 20·i + (0…9) promieni planety (księżyc I: 40–49, II: 60–69 … VI: 140–149; Księżyc
-- Ziemi: 60), średnica z nazwy 300–2000 km, najwyżej 0,12 średnicy planety (ksiezyc_srednica).
--
-- Przeliczane są tylko księżyce zapisane starym wzorem (migracja 132, ksiezyce_jako_ciala): orbita równa staremu
-- wzorowi — nowa orbita i okres obiegu (Kepler jak w astro_cykl); średnica równa staremu wzorowi albo pusta — nowa
-- średnica. Księżyce ustawione przez MG i kanoniczne (np. Nar Shaddaa) zostają bez zmian. To samo w wierszach
-- księżyca jako ciała (planety_cykle: orbita wokół planety, doba; mapa_planety: średnica, grawitacja, doba), o ile
-- te wiersze też mają stare wartości. CRC32 w MySQL liczy to samo co crc32() w PHP.
-- Ponowny import niczego nie zmienia (przeliczone wartości nie pasują już do starego wzoru).

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

DROP TEMPORARY TABLE IF EXISTS tmp_nr_ksiezyca;
CREATE TEMPORARY TABLE tmp_nr_ksiezyca (i TINYINT UNSIGNED PRIMARY KEY, rzym VARCHAR(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL);
INSERT INTO tmp_nr_ksiezyca VALUES (0,'I'),(1,'II'),(2,'III'),(3,'IV'),(4,'V'),(5,'VI');

DROP TEMPORARY TABLE IF EXISTS tmp_ksiezyce_skala;
CREATE TEMPORARY TABLE tmp_ksiezyce_skala AS
SELECT b.*,
       ROUND(b.sr / 2 * (40 + b.i * 20 + b.hp % 10), 1) AS r_nowy,
       GREATEST(0.2, ROUND(27.32 * POW(b.sr / 2 * (40 + b.i * 20 + b.hp % 10) / 384400, 1.5) * POW(12742 / b.sr, 1.5), 3)) AS okres_nowy,
       ROUND(LEAST(0.12 * b.sr, 300 + b.hs % 1700)) AS s_nowa,
       ABS(b.r_stary - ROUND(b.sr / 2 * (15 + b.i * 9 + b.hp % 6), 1)) < 0.2 AS zmien_r,
       (b.s_stara IS NULL OR b.s_stara <= 0 OR ABS(b.s_stara - ROUND(LEAST(0.3 * b.sr, 600 + b.hs % 3400))) < 0.6) AS zmien_s
FROM (
    SELECT k.planeta_id, k.nazwa, n.i, k.promien_orbity_km AS r_stary, k.srednica_km AS s_stara,
           COALESCE(NULLIF(c.srednica_km, 0), NULLIF(p.srednica, 0), 8000 + CRC32(CONCAT('1|', LOWER(TRIM(p.nazwa)))) % 9000) AS sr,
           CRC32(CONCAT(10 + n.i, '|', LOWER(TRIM(p.nazwa)))) AS hp,
           CRC32(CONCAT('40|', LOWER(TRIM(k.nazwa)))) AS hs
    FROM planety_ksiezyce k
    JOIN mapa_planety p ON p.id = k.planeta_id
    LEFT JOIN planety_cykle c ON c.planeta_id = p.id
    JOIN tmp_nr_ksiezyca n ON k.nazwa = CONCAT(p.nazwa, ' ', n.rzym) COLLATE utf8mb4_unicode_ci
    WHERE c.macierz_planeta_id IS NULL
) b;

-- Wiersz księżyca jako ciała (planety_cykle i mapa_planety) — najpierw, póki planety_ksiezyce ma stare wartości.
-- Osobne zapytania: w UPDATE kilku tabel MySQL nie gwarantuje kolejności przypisań, więc żaden warunek nie czyta
-- kolumny zmienianej w tym samym zapytaniu (poza nią samą).
UPDATE mapa_planety m
JOIN planety_cykle c ON c.planeta_id = m.id
JOIN tmp_ksiezyce_skala t ON t.planeta_id = c.macierz_planeta_id AND t.nazwa = m.nazwa COLLATE utf8mb4_unicode_ci
SET m.doba = IF(t.zmien_r AND ABS(c.promien_wokol_km - t.r_stary) < 0.2, ROUND(t.okres_nowy * 24, 2), m.doba),
    m.grawitacja = IF(t.zmien_s AND (m.srednica IS NULL OR m.srednica <= 0 OR m.srednica = t.s_stara), ROUND(t.s_nowa / 12742, 3), m.grawitacja)
WHERE t.zmien_r OR t.zmien_s;

UPDATE mapa_planety m
JOIN planety_cykle c ON c.planeta_id = m.id
JOIN tmp_ksiezyce_skala t ON t.planeta_id = c.macierz_planeta_id AND t.nazwa = m.nazwa COLLATE utf8mb4_unicode_ci
SET m.srednica = t.s_nowa
WHERE t.zmien_s AND (m.srednica IS NULL OR m.srednica <= 0 OR m.srednica = t.s_stara);

UPDATE planety_cykle c
JOIN mapa_planety m ON m.id = c.planeta_id
JOIN tmp_ksiezyce_skala t ON t.planeta_id = c.macierz_planeta_id AND t.nazwa = m.nazwa COLLATE utf8mb4_unicode_ci
SET c.okres_wokol_dni = IF(t.zmien_r AND ABS(c.promien_wokol_km - t.r_stary) < 0.2, t.okres_nowy, c.okres_wokol_dni),
    c.doba_h = IF(t.zmien_r AND ABS(c.promien_wokol_km - t.r_stary) < 0.2, ROUND(t.okres_nowy * 24, 4), c.doba_h),
    c.srednica_km = IF(t.zmien_s AND (c.srednica_km IS NULL OR c.srednica_km <= 0 OR c.srednica_km = t.s_stara), t.s_nowa, c.srednica_km)
WHERE t.zmien_r OR t.zmien_s;

UPDATE planety_cykle c
JOIN mapa_planety m ON m.id = c.planeta_id
JOIN tmp_ksiezyce_skala t ON t.planeta_id = c.macierz_planeta_id AND t.nazwa = m.nazwa COLLATE utf8mb4_unicode_ci
SET c.promien_wokol_km = t.r_nowy
WHERE t.zmien_r AND ABS(c.promien_wokol_km - t.r_stary) < 0.2;

UPDATE planety_ksiezyce k
JOIN tmp_ksiezyce_skala t ON t.planeta_id = k.planeta_id AND t.nazwa = k.nazwa COLLATE utf8mb4_unicode_ci
SET k.promien_orbity_km = IF(t.zmien_r, t.r_nowy, k.promien_orbity_km),
    k.okres_dni = IF(t.zmien_r, t.okres_nowy, k.okres_dni),
    k.srednica_km = IF(t.zmien_s, t.s_nowa, k.srednica_km)
WHERE t.zmien_r OR t.zmien_s;

DROP TEMPORARY TABLE IF EXISTS tmp_ksiezyce_skala;
DROP TEMPORARY TABLE IF EXISTS tmp_nr_ksiezyca;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v139-ksiezyce-dalej-mniejsze', 'Wygenerowane księżyce: orbity 40–150 promieni planety, średnica do 0,12 planety')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
