-- 066 · Śledztwa: gatunek Bith (migracja api/migracje/148_gatunek_bith.sql) — 11|12|26.
-- Gdzie: obie bazy (hololink i hololink_i1). Po 065.

-- Śledztwa: gatunek Bith na Nar Shaddaa — 11|12|26.
-- Gdzie: obie bazy (hololink, hololink_i1). Ponowne wykonanie jest bezpieczne (ON DUPLICATE KEY UPDATE / INSERT IGNORE).
-- Cechy wg EotE (Bith: Krzepa 1, reszta 2; próg ran 9, wysiłku 11). Waga w populacji 4 (rzadziej niż Bothanie).
-- W scenie Bith dostaje strój jak człowiek i własną głowę (js/aplikacje/sledztwa_scena.js: GLOWY.bith,
-- assets/sledztwa/glowy_bith.webp).

INSERT INTO gen_gatunki (kod, nazwa, krzepa, zwinnosc, intelekt, spryt, wola, prezencja, rany, wysilek) VALUES
('bith','Bith',1,2,2,2,2,2,9,11)
ON DUPLICATE KEY UPDATE nazwa = VALUES(nazwa), krzepa = VALUES(krzepa), zwinnosc = VALUES(zwinnosc), intelekt = VALUES(intelekt),
  spryt = VALUES(spryt), wola = VALUES(wola), prezencja = VALUES(prezencja), rany = VALUES(rany), wysilek = VALUES(wysilek);

SET @ns := (SELECT id FROM mapa_planety WHERE nazwa = 'Nar Shaddaa' LIMIT 1);
INSERT INTO gen_populacja (planeta_id, gatunek_kod, waga)
SELECT @ns, 'bith', 4 FROM DUAL WHERE @ns IS NOT NULL
ON DUPLICATE KEY UPDATE waga = VALUES(waga);

INSERT IGNORE INTO gen_imiona (gatunek_kod, plec, rodzaj, wartosc) VALUES
('bith','m','imie','Dovan'),('bith','m','imie','Tobbin'),('bith','m','imie','Arrek'),('bith','m','imie','Kelt'),
('bith','k','imie','Sefa'),('bith','k','imie','Imri'),('bith','k','imie','Talo'),('bith','k','imie','Nessa'),
('bith','n','nazwisko','Vosk'),('bith','n','nazwisko','Ralleth'),('bith','n','nazwisko','Durn'),('bith','n','nazwisko','Ma''quen');

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v148-gatunek-bith', 'Śledztwa: gatunek Bith (cechy, populacja Nar Shaddaa, imiona)')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
