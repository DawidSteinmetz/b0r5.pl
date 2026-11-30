-- 031 · Odkryte układy gwiazd szumu w bazie (migracja api/migracje/123_odkryte_uklady.sql) — 30|11|16.
-- Gdzie: TYLKO hololink (gra właściwa), nie hololink_i1. Po 030.
-- Odkryte układy gwiazd szumu jako układy w bazie (narzedzia/planety/MECHANIKA.md 23). Wymaga 098, 118 i 122.
-- Nowa kategoria planet „odkryta”, tryb „wiedza”: na mapie widzi ją MG i konto, które było przy gwieździe i dodało
-- układ do swojej mapy (planety_wiedza). Planety układów dopisuje gra (api/planety_uklady.php): przy katalogowaniu
-- gwiazdy, a dla gwiazd skatalogowanych wcześniej przy otwarciu ich karty albo dodaniu układu do mapy.

INSERT INTO planety_kategorie (kod, nazwa, opis, tryb, znacznik, kolejnosc) VALUES
('odkryta', 'Odkryta', 'Układ gwiazdy szumu odkryty skokiem floty. Na mapie ma go MG i konto, które było na miejscu i dodało go do swojej mapy.', 'wiedza', 'Własne odkrycie', 35)
ON DUPLICATE KEY UPDATE nazwa=VALUES(nazwa), opis=VALUES(opis), tryb=VALUES(tryb), znacznik=VALUES(znacznik), kolejnosc=VALUES(kolejnosc);

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v123-odkryte-uklady', 'Odkryte układy gwiazd szumu w mapa_planety, ukryte na mapie do czasu dodania przez gracza')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
