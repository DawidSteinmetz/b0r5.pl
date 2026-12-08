-- 054 · Planety, które leżały na mapie osobno, wracają do swoich układów: 72 planet — 08|12|26.
-- Gdzie: hololink i hololink_i1. Po 048 (kolumny w planety_cykle). Ponowny import nic nie zmienia.
-- Np. Drall, Selonia, Talus i Tralus do układu Corellii. Planeta dostaje współrzędne, region i słońce głównej planety
-- układu oraz własną orbitę. Razem z nią przechodzą jej księżyce i jednostki, które przy nich stoją.
-- Przynależność do układów: Wookieepedia, starwars.fandom.com, CC BY-SA.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

DROP TEMPORARY TABLE IF EXISTS tmp_przenosiny;
CREATE TEMPORARY TABLE tmp_przenosiny (nazwa VARCHAR(160) PRIMARY KEY, glowna VARCHAR(160) NOT NULL, orbita DECIMAL(10,4) NOT NULL)
  DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO tmp_przenosiny VALUES
  ('Radix', 'Abraxas', 1.6000),
  ('Delaya', 'Alderaan', 1.6000),
  ('Ieria', 'Andara', 1.6000),
  ('Gentes', 'Anoat', 0.7200),
  ('Deyer', 'Anoat', 1.6000),
  ('Tanalou', 'Baralou', 4.0960),
  ('Churba', 'New Cov', 1.6000),
  ('Bith', 'Clak''dor', 2.5600),
  ('Drall', 'Corellia', 1.6000),
  ('Talus', 'Corellia', 2.5600),
  ('Tralus', 'Corellia', 4.0960),
  ('Selonia', 'Corellia', 6.5536),
  ('Coyn', 'D''Skar', 1.6000),
  ('Almas', 'Cularin', 4.0960),
  ('Umgul', 'Dargul', 1.6000),
  ('Laseel', 'Dathomir', 0.7200),
  ('Seatos', 'Denab', 1.6000),
  ('Dorvalla IV', 'Dorvalla', 1.6000),
  ('Thosa', 'Brosi', 1.6000),
  ('Destrillion', 'Dubrillion', 0.7200),
  ('Acatal', 'Elrood', 0.7200),
  ('Akana', 'Elrood', 1.6000),
  ('Ithona', 'Esseles', 2.5600),
  ('Brembo', 'Felucia', 0.5184),
  ('Alc', 'Gacerian', 0.7200),
  ('Corva', 'Galaan', 1.6000),
  ('Despayre', 'Horuz', 0.7200),
  ('Hosnian', 'Hosnian Prime', 0.5916),
  ('Gap Nine', 'Iast', 1.2500),
  ('Iktotchon', 'Iktotch', 1.2500),
  ('Gamandar', 'Iskalon', 1.6000),
  ('NaJedha', 'Jedha', 1.2500),
  ('Pillio', 'Vardos', 0.7200),
  ('Ignacia', 'Kalinda', 1.6000),
  ('Maramere', 'Lok', 1.6000),
  ('Trandosha', 'Kashyyyk', 1.6000),
  ('Alaris', 'Kashyyyk', 2.5600),
  ('Kuantar', 'Kidron', 1.6000),
  ('Kiffu', 'Kiffex', 1.6000),
  ('Kile II', 'Kile', 1.2500),
  ('Atrisia', 'Kitel Phard', 1.2500),
  ('Acorvus', 'Lazerian', 0.5916),
  ('Kalevala', 'Mandalore', 0.7692),
  ('Mandallia', 'Mandalore', 1.6000),
  ('Monor II', 'Monor', 1.2500),
  ('Jestefad', 'Mustafar', 0.7200),
  ('Nimbia', 'Nubia', 1.6000),
  ('Krann', 'Opiteihr', 1.2500),
  ('Rhommamool', 'Osarian', 1.6000),
  ('Orto Plutonia', 'Pantora', 1.2500),
  ('Pyria VI', 'Borleias', 1.6000),
  ('Raxus (Secundus)', 'Raxus Prime', 1.6000),
  ('Recopia', 'Inner Los', 4.0960),
  ('Basho', 'Rhinnal', 1.6000),
  ('Iqoon', 'Roon', 1.6000),
  ('Seltaya Minor', 'Ropagi II', 1.6000),
  ('Ryndellia', 'Kaliida Shoals', 1.6000),
  ('Sakiya', 'Saki', 0.7200),
  ('Dimok', 'Sepan 8', 0.3500),
  ('Neftali', 'Socorro', 1.6000),
  ('Cinnatar', 'Sorrus', 0.7200),
  ('Tarabba Prime', 'Tarabba', 1.2500),
  ('Kuan', 'Taroon', 0.7200),
  ('Fyodos', 'Tatrang', 1.2500),
  ('Acherin', 'The Red Twins', 0.7200),
  ('Typha-Dor', 'Vanqor', 1.6000),
  ('Dakuyl', 'Verkuyl', 1.6000),
  ('Danar', 'Vernet', 0.7200),
  ('Nar Hekka', 'Nal Hutta', 4.0960),
  ('Uhanayih', 'Yinchorr', 1.6000),
  ('Aargau', 'Aaghra', 2.3403),
  ('Faargau', 'Aaghra', 12.8186);

-- Planety z nowym miejscem (już przypisane do układu pomijamy), potem ich księżyce.
DROP TEMPORARY TABLE IF EXISTS tmp_ciala;
CREATE TEMPORARY TABLE tmp_ciala (PRIMARY KEY (id)) AS
SELECT p.id, p.x AS x0, p.y AS y0, g.x, g.y, g.region, g.slonca, g.id AS glowna_id, t.orbita
FROM tmp_przenosiny t
JOIN mapa_planety p ON p.nazwa = t.nazwa
JOIN mapa_planety g ON g.nazwa = t.glowna
LEFT JOIN planety_cykle pc ON pc.planeta_id = p.id
WHERE pc.uklad_planeta_id IS NULL AND pc.macierz_planeta_id IS NULL AND g.kategoria = p.kategoria;
DROP TEMPORARY TABLE IF EXISTS tmp_ksiezyce;
CREATE TEMPORARY TABLE tmp_ksiezyce (PRIMARY KEY (id)) AS
SELECT b.id, b.x AS x0, b.y AS y0, c.x, c.y, c.region, c.slonca
FROM tmp_ciala c JOIN planety_cykle k ON k.macierz_planeta_id = c.id JOIN mapa_planety b ON b.id = k.planeta_id;

START TRANSACTION;
UPDATE mapa_obiekty o JOIN tmp_ciala c ON c.id = o.planeta_id SET o.x = c.x, o.y = c.y
WHERE o.x IS NOT NULL AND ABS(o.x - c.x0) < 0.05 AND ABS(o.y - c.y0) < 0.05;
UPDATE mapa_obiekty o JOIN tmp_ksiezyce c ON c.id = o.planeta_id SET o.x = c.x, o.y = c.y
WHERE o.x IS NOT NULL AND ABS(o.x - c.x0) < 0.05 AND ABS(o.y - c.y0) < 0.05;
UPDATE mapa_planety p JOIN tmp_ciala c ON c.id = p.id SET p.x = c.x, p.y = c.y, p.region = c.region, p.slonca = c.slonca;
UPDATE mapa_planety p JOIN tmp_ksiezyce c ON c.id = p.id SET p.x = c.x, p.y = c.y, p.region = c.region, p.slonca = c.slonca;
INSERT INTO planety_cykle (planeta_id, uklad_planeta_id, orbita_wzgledna)
SELECT id, glowna_id, orbita FROM tmp_ciala
ON DUPLICATE KEY UPDATE uklad_planeta_id = VALUES(uklad_planeta_id), orbita_wzgledna = VALUES(orbita_wzgledna);
COMMIT;

DROP TEMPORARY TABLE tmp_ksiezyce;
DROP TEMPORARY TABLE tmp_ciala;
DROP TEMPORARY TABLE tmp_przenosiny;
