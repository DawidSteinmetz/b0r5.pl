-- 065 · Śledztwa: archetyp bogacza (migracja api/migracje/147_archetyp_bogacz.sql) — 11|12|26.
-- Gdzie: obie bazy (hololink i hololink_i1). Po 064.

-- Śledztwa: archetyp bogacza (Nar Shaddaa) — 11|12|26.
-- Gdzie: obie bazy (hololink, hololink_i1). Ponowne wykonanie jest bezpieczne (ON DUPLICATE KEY UPDATE).
-- Bogacz bywa w kasynie, hotelu i biurze, jak każdy archetyp: jako przypadkowy gość lokalu (gen_archetypy.rodzaje_miejsc)
-- i jako postać sprawy. Jego wygląd w scenie to „bogacz”, więc mężczyzna dostaje sylwetkę w szatach
-- (js/aplikacje/sledztwa_scena.js: BOGACZ, assets/sledztwa/mezczyzna_bogaty.webp).

INSERT INTO gen_archetypy (kod, nazwa, tryb, premie_cech, umiejetnosci, bronie, ekwipunek, rodzaje_miejsc, waga) VALUES
('bogacz','Bogacz','rywal','prezencja+1','negocjacje:3,urok:2,oszustwo:1,przywodztwo:1','Pistolet kieszonkowy',
 'sygnet rodowy,kredytowa karta bez limitu,osobisty komunikator','kasyno,hotel,biuro',6)
ON DUPLICATE KEY UPDATE nazwa = VALUES(nazwa), tryb = VALUES(tryb), premie_cech = VALUES(premie_cech), umiejetnosci = VALUES(umiejetnosci),
  bronie = VALUES(bronie), ekwipunek = VALUES(ekwipunek), rodzaje_miejsc = VALUES(rodzaje_miejsc), waga = VALUES(waga);

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v147-archetyp-bogacz', 'Śledztwa: archetyp bogacza (kasyno, hotel, biuro)')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
