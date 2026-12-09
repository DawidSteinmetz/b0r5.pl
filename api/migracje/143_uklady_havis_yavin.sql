-- Migracja 143 · Układy Havis i Yavin, nazwa układu przy słońcu (SQL/hololink/061_uklady_havis_yavin.sql) — 09|12|26.
-- Gdzie: hololink i instancje. Po migracji 139. Wymaga MySQL 8 i migracji 098 (kategorie widoczności), 132 (księżyce jako
-- ciała) i 139 (uklad_planeta_id). Ponowny import niczego nie psuje.
--
-- 1. planety_cykle.nazwa_ukladu: nazwa układu (słońca) przy głównej planecie układu. Mapa podpisuje nią słońce,
--    kolejne planety i księżyce układu dziedziczą ją (api/astro.php, astro_cykl → cykl.uklad).
-- 2. Havis: słońce Havis, Havis III jest trzecią planetą od słońca — dochodzą Havis I i II (bliżej) oraz Havis IV i V
--    (dalej) z tą samą kategorią widoczności i wiedzą graczy co Havis III. Księżyce Havis III (2) dostają nowe nazwy
--    z tabeli tmp_143_nazwy_ksiezycow niżej — tam je zmieniać przed importem.
-- 3. Yavin: gazowy olbrzym Yavin Prime nazywa się Yavin, słońce też Yavin. Układ (z Fiddanl) przechodzi na miejsce
--    Yavin 4 z mapy wzorcowej (tam kończy się szlak Yavin Bypass), a Yavin 4 jako Yavin IV staje się czwartym
--    księżycem Yavina. Id planet zostają, więc rynki, giełda, floty i pozycje dalej pasują.
-- Nazwa zmienia się też w tabelach, które trzymają nazwę planety tekstem (kolumny planeta, port_a, port_b,
-- cel_planeta, odbior_planeta), np. trasy NPC i rynki.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Nowe nazwy księżyców Havis III (stara → nowa).
DROP TEMPORARY TABLE IF EXISTS tmp_143_nazwy_ksiezycow;
CREATE TEMPORARY TABLE tmp_143_nazwy_ksiezycow (
  stara VARCHAR(120) PRIMARY KEY, nowa VARCHAR(120) NOT NULL
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO tmp_143_nazwy_ksiezycow VALUES
  ('Havis III I',  'Havis IIIa'),
  ('Havis III II', 'Havis IIIb');

DROP TEMPORARY TABLE IF EXISTS tmp_143_rzym;
CREATE TEMPORARY TABLE tmp_143_rzym (i TINYINT UNSIGNED PRIMARY KEY, rzym VARCHAR(3) NOT NULL)
  DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO tmp_143_rzym VALUES (0,'I'),(1,'II'),(2,'III'),(3,'IV'),(4,'V'),(5,'VI');

-- ---------- procedury pomocnicze ----------
DROP PROCEDURE IF EXISTS p_143_kolumna;
DROP PROCEDURE IF EXISTS p_143_nazwa;
DROP PROCEDURE IF EXISTS p_143_ksiezyce;
DROP PROCEDURE IF EXISTS p_143_widocznosc_konta;
DELIMITER $$
CREATE PROCEDURE p_143_kolumna()
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'planety_cykle' AND COLUMN_NAME = 'nazwa_ukladu') THEN
    ALTER TABLE planety_cykle ADD COLUMN nazwa_ukladu VARCHAR(160) NULL COMMENT 'nazwa układu (słońca), przy głównej planecie układu';
  END IF;
END$$

-- Zmiana nazwy ciała: mapa_planety, planety_ksiezyce i kolumny z nazwą planety w innych tabelach.
-- Nic nie robi, gdy nowa nazwa jest już zajęta na mapie.
CREATE PROCEDURE p_143_nazwa(IN stara VARCHAR(160) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
                             IN nowa VARCHAR(160) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci)
BEGIN
  DECLARE koniec INT DEFAULT 0;
  DECLARE t VARCHAR(64);
  DECLARE k VARCHAR(64);
  DECLARE kur CURSOR FOR
    SELECT c.TABLE_NAME, c.COLUMN_NAME FROM information_schema.COLUMNS c
    JOIN information_schema.TABLES tb ON tb.TABLE_SCHEMA = c.TABLE_SCHEMA AND tb.TABLE_NAME = c.TABLE_NAME AND tb.TABLE_TYPE = 'BASE TABLE'
    WHERE c.TABLE_SCHEMA = DATABASE() AND c.DATA_TYPE IN ('varchar', 'char')
      AND c.COLUMN_NAME IN ('planeta', 'port_a', 'port_b', 'cel_planeta', 'odbior_planeta');
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET koniec = 1;
  IF stara <> nowa AND NOT EXISTS (SELECT 1 FROM mapa_planety WHERE nazwa = nowa) THEN
    UPDATE IGNORE planety_ksiezyce SET nazwa = nowa WHERE nazwa = stara;
    IF EXISTS (SELECT 1 FROM mapa_planety WHERE nazwa = stara) THEN
      UPDATE mapa_planety SET nazwa = nowa WHERE nazwa = stara;
      SET @s_143 = stara, @n_143 = nowa;
      OPEN kur;
      petla: LOOP
        FETCH kur INTO t, k;
        IF koniec THEN LEAVE petla; END IF;
        SET @sql_143 = CONCAT('UPDATE IGNORE `', t, '` SET `', k, '` = ? WHERE `', k,
                              '` = CAST(? AS CHAR CHARACTER SET utf8mb4) COLLATE utf8mb4_unicode_ci');
        PREPARE zmiana FROM @sql_143;
        EXECUTE zmiana USING @n_143, @s_143;
        DEALLOCATE PREPARE zmiana;
      END LOOP;
      CLOSE kur;
    END IF;
  END IF;
END$$

-- Księżyce planety jak w api/astro.php: wpisy planety_ksiezyce wyliczone z liczby na mapie (gdy planeta ich nie ma;
-- te same wzory co astro_cykl i migracja 138), potem każdy księżyc jako ciało mapy (jak ksiezyce_jako_ciala).
CREATE PROCEDURE p_143_ksiezyce(IN pid INT UNSIGNED, IN tylko_wpisy TINYINT)
BEGIN
  INSERT IGNORE INTO planety_ksiezyce (planeta_id, nazwa, promien_orbity_km, okres_dni, faza_deg, srednica_km)
  SELECT b.id, b.nazwa_k, b.r,
         GREATEST(0.2, ROUND(27.32 * POW(b.r / 384400, 1.5) * POW(12742 / b.sr, 1.5), 3)),
         b.faza, ROUND(LEAST(0.12 * b.sr, 300 + CRC32(CONCAT('40|', LOWER(TRIM(b.nazwa_k)))) % 1700))
  FROM (
    SELECT p.id, CONCAT(p.nazwa, ' ', n.rzym) AS nazwa_k, s.sr,
           ROUND(s.sr / 2 * (40 + n.i * 20 + CRC32(CONCAT(10 + n.i, '|', LOWER(TRIM(p.nazwa)))) % 10), 1) AS r,
           CRC32(CONCAT(20 + n.i, '|', LOWER(TRIM(p.nazwa)))) % 360 AS faza
    FROM mapa_planety p
    JOIN (SELECT pp.id, COALESCE(NULLIF(c.srednica_km, 0), NULLIF(pp.srednica, 0), 8000 + CRC32(CONCAT('1|', LOWER(TRIM(pp.nazwa)))) % 9000) AS sr
          FROM mapa_planety pp LEFT JOIN planety_cykle c ON c.planeta_id = pp.id WHERE pp.id = pid) s ON s.id = p.id
    JOIN tmp_143_rzym n ON n.i < LEAST(6, p.ksiezyce)
    WHERE p.id = pid AND NOT EXISTS (SELECT 1 FROM planety_ksiezyce k WHERE k.planeta_id = pid)
  ) b;

  IF tylko_wpisy = 0 THEN
    INSERT INTO mapa_planety (id, nazwa, region, x, y, grawitacja, slonca, ksiezyce, doba, rok, srednica, kategoria)
    SELECT m.max_id + ROW_NUMBER() OVER (ORDER BY k.promien_orbity_km, k.nazwa), k.nazwa, p.region, p.x, p.y,
           ROUND(k.srednica_km / 12742, 3), p.slonca, 0, ROUND(k.okres_dni * 24, 2), p.rok, k.srednica_km, p.kategoria
    FROM planety_ksiezyce k
    JOIN mapa_planety p ON p.id = k.planeta_id
    CROSS JOIN (SELECT COALESCE(MAX(id), 0) AS max_id FROM mapa_planety WHERE id < 1000000000) m
    WHERE k.planeta_id = pid AND NOT EXISTS (SELECT 1 FROM mapa_planety x WHERE x.nazwa = k.nazwa);

    INSERT IGNORE INTO planety_cykle (planeta_id, macierz_planeta_id, promien_wokol_km, okres_wokol_dni, faza_wokol_deg, doba_h, srednica_km)
    SELECT m.id, pid, k.promien_orbity_km, k.okres_dni, k.faza_deg, ROUND(k.okres_dni * 24, 4), k.srednica_km
    FROM planety_ksiezyce k
    JOIN mapa_planety p ON p.id = pid
    JOIN mapa_planety m ON m.nazwa = k.nazwa AND m.x = p.x AND m.y = p.y
    WHERE k.planeta_id = pid;

    INSERT IGNORE INTO planety_gry (planeta_id, typ_planety, zastrzezona)
    SELECT c.planeta_id, ELT(1 + CRC32(CONCAT('41|', LOWER(TRIM(m.nazwa)))) % 4, 'skalista', 'lodowa', 'pustynna', 'wulkaniczna'),
           COALESCE((SELECT g.zastrzezona FROM planety_gry g WHERE g.planeta_id = pid), 0)
    FROM planety_cykle c JOIN mapa_planety m ON m.id = c.planeta_id
    WHERE c.macierz_planeta_id = pid;

    -- Kto zna planetę, zna i jej księżyce.
    INSERT IGNORE INTO planety_wiedza (konto_login, planeta_id, zrodlo, zrodlo_id)
    SELECT w.konto_login, c.planeta_id, w.zrodlo, w.zrodlo_id
    FROM planety_cykle c JOIN planety_wiedza w ON w.planeta_id = pid
    WHERE c.macierz_planeta_id = pid;
  END IF;
END$$

-- Starsze prywatne paczki dawały dostęp przez planety_widocznosc_konta: nowe ciała układu dostają ten sam dostęp.
CREATE PROCEDURE p_143_widocznosc_konta(IN zrodlo_id INT UNSIGNED)
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'planety_widocznosc_konta') THEN
    SET @z_143 = zrodlo_id;
    PREPARE kopia FROM 'INSERT IGNORE INTO planety_widocznosc_konta (planeta_id, konto_login)
      SELECT c.planeta_id, w.konto_login FROM planety_cykle c JOIN planety_widocznosc_konta w ON w.planeta_id = ?
      WHERE c.uklad_planeta_id = w.planeta_id OR c.macierz_planeta_id = w.planeta_id';
    EXECUTE kopia USING @z_143;
    DEALLOCATE PREPARE kopia;
  END IF;
END$$
DELIMITER ;

-- ---------- 1. nazwa układu ----------
CALL p_143_kolumna();

-- ---------- 2. Havis ----------
SET @havis := (SELECT id FROM mapa_planety WHERE nazwa = 'Havis III' LIMIT 1);

DROP TEMPORARY TABLE IF EXISTS tmp_143_havis;
CREATE TEMPORARY TABLE tmp_143_havis (
  lp TINYINT UNSIGNED PRIMARY KEY, nazwa VARCHAR(160) NOT NULL, typ VARCHAR(20) NOT NULL, orbita DECIMAL(10,4) NOT NULL,
  srednica DECIMAL(12,2) NOT NULL, grawitacja DECIMAL(6,3) NOT NULL, doba DECIMAL(10,2) NOT NULL
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- Orbity jako wielokrotność orbity Havis III (1,0): dwie skaliste bliżej słońca, mała skalista i gazowy olbrzym dalej.
INSERT INTO tmp_143_havis VALUES
  (1, 'Havis I',  'wulkaniczna', 0.3871,   5100, 0.390, 46.00),
  (2, 'Havis II', 'pustynna',    0.7233,  11900, 0.900, 31.50),
  (4, 'Havis IV', 'skalista',    1.5237,   6800, 0.380, 24.60),
  (5, 'Havis V',  'gazowa',      5.2028, 139800, 2.530,  9.90);
DELETE t FROM tmp_143_havis t JOIN mapa_planety p ON p.nazwa = t.nazwa;
DELETE t FROM tmp_143_havis t JOIN mapa_planety_ukryte u ON u.nazwa = t.nazwa;
DELETE FROM tmp_143_havis WHERE @havis IS NULL;

START TRANSACTION;
INSERT INTO planety_cykle (planeta_id, nazwa_ukladu) SELECT id, 'Havis' FROM mapa_planety WHERE id = @havis
ON DUPLICATE KEY UPDATE nazwa_ukladu = VALUES(nazwa_ukladu);

DROP TEMPORARY TABLE IF EXISTS tmp_143_havis_nowe;
CREATE TEMPORARY TABLE tmp_143_havis_nowe AS
SELECT (SELECT COALESCE(MAX(m.id), 0) FROM mapa_planety m WHERE m.id < 1000000000) + ROW_NUMBER() OVER (ORDER BY t.lp) AS id,
       t.*, g.region, g.x, g.y, g.slonca, g.kategoria, COALESCE(NULLIF(c.rok_dni, 0), NULLIF(g.rok, 0), 365) AS grok
FROM tmp_143_havis t
JOIN mapa_planety g ON g.id = @havis
LEFT JOIN planety_cykle c ON c.planeta_id = g.id;

INSERT INTO mapa_planety (id, nazwa, region, x, y, grawitacja, slonca, ksiezyce, doba, rok, srednica, kategoria)
SELECT id, nazwa, region, x, y, grawitacja, slonca, 0, doba, ROUND(GREATEST(2, grok * POW(orbita, 1.5)), 2), srednica, kategoria
FROM tmp_143_havis_nowe;
INSERT INTO planety_cykle (planeta_id, uklad_planeta_id, orbita_wzgledna) SELECT id, @havis, orbita FROM tmp_143_havis_nowe;
INSERT IGNORE INTO planety_gry (planeta_id, typ_planety, zastrzezona)
SELECT n.id, n.typ, COALESCE(g.zastrzezona, 0) FROM tmp_143_havis_nowe n LEFT JOIN planety_gry g ON g.planeta_id = @havis;
-- Kto zna Havis III, zna też resztę układu.
INSERT IGNORE INTO planety_wiedza (konto_login, planeta_id, zrodlo, zrodlo_id)
SELECT w.konto_login, n.id, w.zrodlo, w.zrodlo_id FROM tmp_143_havis_nowe n JOIN planety_wiedza w ON w.planeta_id = @havis;
COMMIT;
DROP TEMPORARY TABLE tmp_143_havis_nowe;
DROP TEMPORARY TABLE tmp_143_havis;

-- Księżyce Havis III: wpisy (gdy ich nie ma), nowe nazwy, potem ciała mapy.
CALL p_143_ksiezyce(@havis, 1);
SET @k1s := (SELECT stara FROM tmp_143_nazwy_ksiezycow WHERE stara = 'Havis III I'),
    @k1n := (SELECT nowa FROM tmp_143_nazwy_ksiezycow WHERE stara = 'Havis III I'),
    @k2s := (SELECT stara FROM tmp_143_nazwy_ksiezycow WHERE stara = 'Havis III II'),
    @k2n := (SELECT nowa FROM tmp_143_nazwy_ksiezycow WHERE stara = 'Havis III II');
CALL p_143_nazwa(@k1s, @k1n);
CALL p_143_nazwa(@k2s, @k2n);
CALL p_143_ksiezyce(@havis, 0);
CALL p_143_widocznosc_konta(@havis);

-- ---------- 3. Yavin ----------
SET @yavin := COALESCE((SELECT id FROM mapa_planety WHERE nazwa = 'Yavin Prime' LIMIT 1),
                       (SELECT p.id FROM mapa_planety p JOIN planety_cykle c ON c.planeta_id = p.id WHERE p.nazwa = 'Yavin' AND c.nazwa_ukladu = 'Yavin' LIMIT 1));
SET @y4 := COALESCE((SELECT id FROM mapa_planety WHERE nazwa = 'Yavin 4' LIMIT 1),
                    (SELECT p.id FROM mapa_planety p JOIN planety_cykle c ON c.planeta_id = p.id WHERE p.nazwa = 'Yavin IV' AND c.macierz_planeta_id = @yavin LIMIT 1));
-- Bez obu ciał (np. inna baza) cały punkt 3 nic nie zmienia.
SET @yavin := IF(@y4 IS NULL, NULL, @yavin), @y4 := IF(@yavin IS NULL, NULL, @y4);

CALL p_143_nazwa(IF(@yavin IS NULL, '', 'Yavin Prime'), IF(@yavin IS NULL, '', 'Yavin'));

-- Układ Yavina na miejsce Yavin 4: Yavin, jego kolejne planety (Fiddanl), ich księżyce i jednostki przy nich.
DROP TEMPORARY TABLE IF EXISTS tmp_143_yavin;
CREATE TEMPORARY TABLE tmp_143_yavin (PRIMARY KEY (id)) AS
SELECT p.id, p.x AS x0, p.y AS y0, d.x, d.y, d.region
FROM mapa_planety p
JOIN mapa_planety d ON d.id = @y4
LEFT JOIN planety_cykle c ON c.planeta_id = p.id
WHERE (p.id = @yavin OR c.uklad_planeta_id = @yavin) AND (ABS(p.x - d.x) > 0.05 OR ABS(p.y - d.y) > 0.05);
DROP TEMPORARY TABLE IF EXISTS tmp_143_yavin_ks;
CREATE TEMPORARY TABLE tmp_143_yavin_ks (PRIMARY KEY (id)) AS
SELECT b.id, b.x AS x0, b.y AS y0, t.x, t.y, t.region
FROM tmp_143_yavin t JOIN planety_cykle k ON k.macierz_planeta_id = t.id JOIN mapa_planety b ON b.id = k.planeta_id
WHERE b.id <> @y4;

START TRANSACTION;
UPDATE mapa_obiekty o JOIN tmp_143_yavin t ON t.id = o.planeta_id SET o.x = t.x, o.y = t.y
WHERE o.x IS NOT NULL AND ABS(o.x - t.x0) < 0.05 AND ABS(o.y - t.y0) < 0.05;
UPDATE mapa_obiekty o JOIN tmp_143_yavin_ks t ON t.id = o.planeta_id SET o.x = t.x, o.y = t.y
WHERE o.x IS NOT NULL AND ABS(o.x - t.x0) < 0.05 AND ABS(o.y - t.y0) < 0.05;
UPDATE mapa_planety p JOIN tmp_143_yavin t ON t.id = p.id SET p.x = t.x, p.y = t.y, p.region = t.region;
UPDATE mapa_planety p JOIN tmp_143_yavin_ks t ON t.id = p.id SET p.x = t.x, p.y = t.y, p.region = t.region;
UPDATE mapa_planety m JOIN mapa_planety g ON g.id = @yavin SET m.slonca = g.slonca WHERE m.id = @y4;
INSERT INTO planety_cykle (planeta_id, nazwa_ukladu) SELECT id, 'Yavin' FROM mapa_planety WHERE id = @yavin
ON DUPLICATE KEY UPDATE nazwa_ukladu = VALUES(nazwa_ukladu);
COMMIT;
DROP TEMPORARY TABLE tmp_143_yavin_ks;
DROP TEMPORARY TABLE tmp_143_yavin;

-- Księżyce, które Yavin miał jeszcze jako Yavin Prime: nazwy bez „Prime”. Czwarty (Yavin Prime IV) ustępuje
-- miejsca Yavin 4 — zostaje tylko jego orbita.
UPDATE IGNORE planety_ksiezyce SET nazwa = 'Yavin IV' WHERE planeta_id = @yavin AND nazwa = 'Yavin Prime IV';
DELETE FROM planety_ksiezyce WHERE planeta_id = @yavin AND nazwa = 'Yavin Prime IV';
DELETE IGNORE m FROM mapa_planety m JOIN planety_cykle c ON c.planeta_id = m.id
WHERE m.nazwa = 'Yavin Prime IV' AND c.macierz_planeta_id = @yavin AND m.id <> @y4
  AND NOT EXISTS (SELECT 1 FROM mapa_obiekty o WHERE o.planeta_id = m.id);
CALL p_143_nazwa(IF(@yavin IS NULL, '', 'Yavin Prime I'),   IF(@yavin IS NULL, '', 'Yavin I'));
CALL p_143_nazwa(IF(@yavin IS NULL, '', 'Yavin Prime II'),  IF(@yavin IS NULL, '', 'Yavin II'));
CALL p_143_nazwa(IF(@yavin IS NULL, '', 'Yavin Prime III'), IF(@yavin IS NULL, '', 'Yavin III'));
CALL p_143_nazwa(IF(@yavin IS NULL, '', 'Yavin Prime V'),   IF(@yavin IS NULL, '', 'Yavin V'));
CALL p_143_nazwa(IF(@yavin IS NULL, '', 'Yavin Prime VI'),  IF(@yavin IS NULL, '', 'Yavin VI'));

-- Wpisy księżyców Yavina (gdy ich nie ma) i czwarty księżyc, gdyby go brakowało.
CALL p_143_ksiezyce(@yavin, 1);
INSERT IGNORE INTO planety_ksiezyce (planeta_id, nazwa, promien_orbity_km, okres_dni, faza_deg, srednica_km)
SELECT b.id, 'Yavin IV', b.r, GREATEST(0.2, ROUND(27.32 * POW(b.r / 384400, 1.5) * POW(12742 / b.sr, 1.5), 3)), b.faza, 10200
FROM (
  SELECT p.id, s.sr, ROUND(s.sr / 2 * (40 + 3 * 20 + CRC32(CONCAT(13, '|', LOWER(TRIM(p.nazwa)))) % 10), 1) AS r,
         CRC32(CONCAT(23, '|', LOWER(TRIM(p.nazwa)))) % 360 AS faza
  FROM mapa_planety p
  JOIN (SELECT pp.id, COALESCE(NULLIF(c.srednica_km, 0), NULLIF(pp.srednica, 0), 8000 + CRC32(CONCAT('1|', LOWER(TRIM(pp.nazwa)))) % 9000) AS sr
        FROM mapa_planety pp LEFT JOIN planety_cykle c ON c.planeta_id = pp.id WHERE pp.id = @yavin) s ON s.id = p.id
  WHERE p.id = @yavin
) b;

-- Yavin 4 → Yavin IV: księżyc Yavina na orbicie czwartego księżyca. Średnica 10 200 km, doba 24 h, rok jak Yavin.
CALL p_143_nazwa(IF(@yavin IS NULL, '', 'Yavin 4'), IF(@yavin IS NULL, '', 'Yavin IV'));
START TRANSACTION;
UPDATE mapa_planety m JOIN mapa_planety g ON g.id = @yavin
SET m.srednica = IF(m.srednica > 0, m.srednica, 10200), m.grawitacja = IF(m.grawitacja > 0, m.grawitacja, 1),
    m.doba = IF(m.doba > 0, m.doba, 24), m.rok = g.rok, m.ksiezyce = 0
WHERE m.id = @y4;
UPDATE planety_ksiezyce k JOIN mapa_planety m ON m.id = @y4
SET k.srednica_km = m.srednica
WHERE k.planeta_id = @yavin AND k.nazwa = 'Yavin IV';
INSERT INTO planety_cykle (planeta_id, macierz_planeta_id, promien_wokol_km, okres_wokol_dni, faza_wokol_deg, srednica_km)
SELECT @y4, @yavin, k.promien_orbity_km, k.okres_dni, k.faza_deg, k.srednica_km
FROM planety_ksiezyce k WHERE k.planeta_id = @yavin AND k.nazwa = 'Yavin IV' AND @y4 IS NOT NULL
ON DUPLICATE KEY UPDATE macierz_planeta_id = VALUES(macierz_planeta_id), promien_wokol_km = VALUES(promien_wokol_km),
  okres_wokol_dni = VALUES(okres_wokol_dni), faza_wokol_deg = VALUES(faza_wokol_deg), srednica_km = VALUES(srednica_km),
  uklad_planeta_id = NULL, orbita_wzgledna = NULL, promien_orbity_au = NULL, rok_dni = NULL, faza_orbity_deg = NULL;
COMMIT;

-- Pozostałe księżyce Yavina jako ciała mapy (Yavin IV już jest).
CALL p_143_ksiezyce(@yavin, 0);

-- ---------- sprzątanie ----------
DROP PROCEDURE p_143_kolumna;
DROP PROCEDURE p_143_nazwa;
DROP PROCEDURE p_143_ksiezyce;
DROP PROCEDURE p_143_widocznosc_konta;
DROP TEMPORARY TABLE tmp_143_rzym;
DROP TEMPORARY TABLE tmp_143_nazwy_ksiezycow;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v143-uklady-havis-yavin', 'Nazwa układu przy słońcu; układ Havis (Havis I–V, księżyce Havis III); Yavin z księżycem Yavin IV')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
