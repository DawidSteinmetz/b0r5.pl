-- 071 · Prawdziwy obwód wszystkich planet: lądowiska i oddziały na swoje miejsce na kuli (migracja api/migracje/151_prawdziwy_obwod_wszystkie.sql).
-- Prawdziwy obwód wszystkich planet — 13|12|26 (narzedzia/planety/MECHANIKA.md 37).
-- Gdzie: hololink. Importować razem z wgraniem plików. Ponowne wykonanie niczego nie zmienia (znacznik w schema_migracje).
-- Od tej wersji kodu prawdziwy obwód (π · średnica) ma każda planeta, także z gwiazd szumu; sam obwód nie wymaga wpisów w bazie.
-- Tu tylko współrzędne zapisane w metrach pomniejszonej kuli: ląd leży teraz π · 12742 / 64 ≈ 625 razy dalej od punktu (0, 0).
--   lądowiska (desanty, planety_odkrycia): × 625, więc to samo miejsce na kuli;
--   rozkazy oddziału, trasy i skany: przesunięte razem ze swoim promem, więc odległości wokół promu zostają.
-- Bez zmian: planety, które miały już prawdziwy obwód (pustynne bez mórz z e = 1 albo bez wpisu MG), i te z wpisem e = 0.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;
SET SESSION group_concat_max_len = 16000000;
SET @nowe := NOT EXISTS (SELECT 1 FROM schema_migracje WHERE wersja = 'v151-prawdziwy-obwod-wszystkie');
SET @k := PI() * 12742 / 64;

-- Planety z desantami, które zmieniają obwód. id z gwiazd szumu (od 1000000000): typ z odkrycia, jak w api/planety_mg.php.
DROP TEMPORARY TABLE IF EXISTS tmp_obwod_odkrycia;
CREATE TEMPORARY TABLE tmp_obwod_odkrycia (
  planeta_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  typ VARCHAR(64) NULL
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
INSERT IGNORE INTO tmp_obwod_odkrycia
SELECT 1000000000 + ((ty * 208 + tx) * 10000 + nr) * 2 + planeta_nr, typ FROM planety_odkrycia WHERE wersja = 2;

DROP TEMPORARY TABLE IF EXISTS tmp_obwod;
CREATE TEMPORARY TABLE tmp_obwod (planeta_id BIGINT UNSIGNED NOT NULL PRIMARY KEY);
INSERT IGNORE INTO tmp_obwod
SELECT p.id
FROM mapa_planety p
LEFT JOIN planety_powierzchnia w ON w.planeta_id = p.id
LEFT JOIN planety_gry g ON g.planeta_id = p.id
LEFT JOIN tmp_obwod_odkrycia o ON o.planeta_id = p.id
WHERE @nowe AND IF(w.planeta_id IS NOT NULL,
  JSON_EXTRACT(w.parametry, '$.e') IS NULL,
  COALESCE(IF(p.id >= 1000000000, o.typ, g.typ_planety), '') COLLATE utf8mb4_unicode_ci <> 'pustynna');

-- O ile przesuwa się prom każdego desantu na tych planetach (także zakończonego: skany po nim zostają).
DROP TEMPORARY TABLE IF EXISTS tmp_desant;
CREATE TEMPORARY TABLE tmp_desant (id BIGINT UNSIGNED NOT NULL PRIMARY KEY, dx DOUBLE NOT NULL, dy DOUBLE NOT NULL);
INSERT INTO tmp_desant
SELECT d.id, d.cel_x * (@k - 1), d.cel_y * (@k - 1) FROM desanty d JOIN tmp_obwod t ON t.planeta_id = d.planeta_id;

-- Trasy rozkazów (JSON): m marsz, p pas przeczesywania, d trasy drużyn ([x, y, skan]).
DROP TEMPORARY TABLE IF EXISTS tmp_trasa_m;
CREATE TEMPORARY TABLE tmp_trasa_m (id BIGINT UNSIGNED NOT NULL PRIMARY KEY, j LONGTEXT NOT NULL) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
INSERT INTO tmp_trasa_m
SELECT r.id, CONCAT('[', GROUP_CONCAT(CONCAT('[', ROUND(q.x + t.dx, 1), ',', ROUND(q.y + t.dy, 1), ']') ORDER BY q.n SEPARATOR ','), ']')
FROM tmp_desant t JOIN desanty_rozkazy r ON r.desant_id = t.id
JOIN JSON_TABLE(IF(JSON_VALID(r.trasa), r.trasa, '{}'), '$.m[*]' COLUMNS (n FOR ORDINALITY, x DOUBLE PATH '$[0]', y DOUBLE PATH '$[1]')) AS q
GROUP BY r.id;

DROP TEMPORARY TABLE IF EXISTS tmp_trasa_p;
CREATE TEMPORARY TABLE tmp_trasa_p (id BIGINT UNSIGNED NOT NULL PRIMARY KEY, j LONGTEXT NOT NULL) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
INSERT INTO tmp_trasa_p
SELECT r.id, CONCAT('[', GROUP_CONCAT(CONCAT('[', ROUND(q.x + t.dx, 1), ',', ROUND(q.y + t.dy, 1), ']') ORDER BY q.n SEPARATOR ','), ']')
FROM tmp_desant t JOIN desanty_rozkazy r ON r.desant_id = t.id
JOIN JSON_TABLE(IF(JSON_VALID(r.trasa), r.trasa, '{}'), '$.p[*]' COLUMNS (n FOR ORDINALITY, x DOUBLE PATH '$[0]', y DOUBLE PATH '$[1]')) AS q
GROUP BY r.id;

DROP TEMPORARY TABLE IF EXISTS tmp_trasa_d;
CREATE TEMPORARY TABLE tmp_trasa_d (id BIGINT UNSIGNED NOT NULL PRIMARY KEY, j LONGTEXT NOT NULL) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
INSERT INTO tmp_trasa_d
SELECT s.id, CONCAT('[', GROUP_CONCAT(s.j ORDER BY s.i SEPARATOR ','), ']')
FROM (
  SELECT r.id, q.i, CONCAT('[', GROUP_CONCAT(CONCAT('[', ROUND(q.x + t.dx, 1), ',', ROUND(q.y + t.dy, 1), ',', COALESCE(q.s, 0), ']') ORDER BY q.n SEPARATOR ','), ']') AS j
  FROM tmp_desant t JOIN desanty_rozkazy r ON r.desant_id = t.id
  JOIN JSON_TABLE(IF(JSON_VALID(r.trasa), r.trasa, '{}'), '$.d[*]' COLUMNS (i FOR ORDINALITY,
    NESTED PATH '$[*]' COLUMNS (n FOR ORDINALITY, x DOUBLE PATH '$[0]', y DOUBLE PATH '$[1]', s INT PATH '$[2]'))) AS q
  WHERE q.n IS NOT NULL
  GROUP BY r.id, q.i
) s
GROUP BY s.id;

START TRANSACTION;

UPDATE desanty_rozkazy r JOIN tmp_trasa_m j ON j.id = r.id SET r.trasa = JSON_SET(r.trasa, '$.m', CAST(j.j AS JSON));
UPDATE desanty_rozkazy r JOIN tmp_trasa_p j ON j.id = r.id SET r.trasa = JSON_SET(r.trasa, '$.p', CAST(j.j AS JSON));
UPDATE desanty_rozkazy r JOIN tmp_trasa_d j ON j.id = r.id SET r.trasa = JSON_SET(r.trasa, '$.d', CAST(j.j AS JSON));

UPDATE desanty_rozkazy r JOIN tmp_desant t ON t.id = r.desant_id
SET r.start_x = r.start_x + t.dx, r.start_y = r.start_y + t.dy, r.cel_x = r.cel_x + t.dx, r.cel_y = r.cel_y + t.dy;

UPDATE oddzialy_skany s JOIN tmp_desant t ON t.id = s.desant_id SET s.x = s.x + t.dx, s.y = s.y + t.dy;

UPDATE desanty d JOIN tmp_obwod t ON t.planeta_id = d.planeta_id SET d.cel_x = d.cel_x * @k, d.cel_y = d.cel_y * @k;

-- Pierwsze lądowania na planetach z gwiazd szumu.
UPDATE planety_odkrycia o
LEFT JOIN planety_powierzchnia w ON w.planeta_id = 1000000000 + ((o.ty * 208 + o.tx) * 10000 + o.nr) * 2 + o.planeta_nr
SET o.lad_x = o.lad_x * @k, o.lad_y = o.lad_y * @k
WHERE @nowe AND o.wersja = 2 AND o.lad_x IS NOT NULL AND o.lad_y IS NOT NULL AND IF(w.planeta_id IS NOT NULL,
  JSON_EXTRACT(w.parametry, '$.e') IS NULL, COALESCE(o.typ, '') COLLATE utf8mb4_unicode_ci <> 'pustynna');

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v151-prawdziwy-obwod-wszystkie', 'Prawdziwy obwód wszystkich planet: lądowiska i oddziały na swoje miejsce na kuli')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);

COMMIT;
