-- 084 · Wyprawy: 12 skanerów i 6 modułów przesyłu danych na statkach trwających wypraw (źródło: api/migracje/164_wyprawy_skanery_moduly.sql).
-- Gdzie: tylko hololink, po 083. Najpierw wgrać pliki. Ponowne wykonanie bezpieczne.
-- Wyprawy: więcej skanerów (12, po jednym na osobę) i moduły przesyłu danych mapy (6) na statkach trwających wypraw.
-- Nowe wyprawy dostają je same (api/wyprawy.php, WYPRAWY_SZAFKI). Rzeczy trafiają do szafek bez kratki; przeglądarka kładzie je sama.
-- Dokłada tylko brakujące sztuki, więc ponowne wykonanie niczego nie podwaja. Wykonać po wgraniu plików.

INSERT INTO wyprawy_rzeczy (wyprawa_id, typ, krysztaly)
SELECT w.id, 'skaner', JSON_ARRAY(NULL)
FROM wyprawy w
JOIN (SELECT 1 n UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9 UNION ALL SELECT 10 UNION ALL SELECT 11 UNION ALL SELECT 12) l
WHERE w.stan <> 'zamknieta' AND l.n <= 12 - (SELECT COUNT(*) FROM wyprawy_rzeczy r WHERE r.wyprawa_id = w.id AND r.typ = 'skaner');

INSERT INTO wyprawy_rzeczy (wyprawa_id, typ)
SELECT w.id, 'modul_danych'
FROM wyprawy w
JOIN (SELECT 1 n UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6) l
WHERE w.stan <> 'zamknieta' AND l.n <= 6 - (SELECT COUNT(*) FROM wyprawy_rzeczy r WHERE r.wyprawa_id = w.id AND r.typ = 'modul_danych');

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v164-wyprawy-skanery-moduly', 'Wyprawy: 12 skanerów i 6 modułów przesyłu danych na statkach trwających wypraw')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
