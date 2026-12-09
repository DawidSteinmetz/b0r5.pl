-- 064 · Koniec dokumentów JSON: bez datapad_dane (migracja api/migracje/146_bez_datapad_dane.sql) — 09|12|26.
-- Gdzie: obie bazy. DOPIERO PO 063 i po przeniesieniu dokumentów przez serwer (cron albo wejście do gry).
-- Komunikat STOP w wyniku = jeszcze nie wszystko przeniesione; wtedy wykonaj ten plik ponownie później.

-- Koniec dokumentów JSON: usuwa tabelę datapad_dane i pustą osoby_karta_eote — 09|12|26.
-- Gdzie: obie bazy (hololink, hololink_i1). Wykonać PO migracji 145, gdy serwer przeniósł już dokumenty do tabel
-- (pierwszy krok crona „dane” albo pierwsze odczyty w grze). Ponowne wykonanie jest bezpieczne.
--
-- Bezpiecznik: jeśli w datapad_dane jest jeszcze dokument, który kod czyta (lista z api/dane_sql_specy.php),
-- tabela zostaje, a wynik pokazuje komunikat STOP z nazwami. Martwe dokumenty, których kod już nie czyta, znikają z tabelą:
--   gielda, gielda_notowania, gielda_portfele — giełda działa na tabelach (instrumenty, kursy_dzienne, portfele_gieldowe);
--   planety_ukryte — planety zapieczętowane są w mapa_planety_ukryte; kopie typu firmy_kopia_przed_023.
-- osoby_karta_eote (CV NPC w JSON sprzed tabel eote_cv_*) znika tylko pusta.

SET @jest := (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'datapad_dane');
SET @zostalo := NULL;
SET @sql := IF(@jest = 0, 'SELECT 0 INTO @zostalo',
  'SELECT GROUP_CONCAT(nazwa ORDER BY nazwa SEPARATOR '', '') INTO @zostalo FROM datapad_dane
     WHERE nazwa IN (''uzytkownicy'', ''bank'', ''holonet'', ''harmonogram'', ''dokumenty'', ''skrzynki'', ''kanaly'', ''instalacje'',
       ''wydarzenia'', ''frakcje'', ''lacznosc'', ''karty'', ''sceny'', ''morale'', ''ladownie'', ''kandydaci'', ''grafiki_lokacji'',
       ''okrety_klasy_mg'', ''ttd_klasy_mg'', ''katalog'', ''firmy'', ''ttd_swiat'', ''kokpit_oslony'', ''kokpit_reaktor'')
        OR nazwa REGEXP ''^kokpit_(biblioteka|nawigacja|maszynownia|uzbrojenie)_[0-9]+$''');
PREPARE z FROM @sql; EXECUTE z; DEALLOCATE PREPARE z;

SET @sql := IF(@jest = 1 AND @zostalo IS NULL, 'DROP TABLE datapad_dane',
  IF(@jest = 0, 'SELECT ''datapad_dane już usunięta'' AS wynik',
    CONCAT('SELECT ''STOP: w datapad_dane są jeszcze nieprzeniesione dokumenty: ', REPLACE(@zostalo, '''', ''), '. Uruchom cron albo wejdź do gry i wykonaj ten plik ponownie.'' AS wynik')));
PREPARE z FROM @sql; EXECUTE z; DEALLOCATE PREPARE z;

SET @jest := (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'osoby_karta_eote');
SET @sql := IF(@jest = 1, 'SELECT COUNT(*) INTO @zostalo FROM osoby_karta_eote', 'SELECT 0 INTO @zostalo');
PREPARE z FROM @sql; EXECUTE z; DEALLOCATE PREPARE z;
SET @sql := IF(@jest = 1 AND @zostalo = 0, 'DROP TABLE osoby_karta_eote',
  IF(@jest = 0, 'SELECT ''osoby_karta_eote już usunięta'' AS wynik', 'SELECT ''osoby_karta_eote ma wiersze — zostaje'' AS wynik'));
PREPARE z FROM @sql; EXECUTE z; DEALLOCATE PREPARE z;

INSERT INTO schema_migracje (wersja, opis)
SELECT 'v146-bez-datapad-dane', 'Koniec dokumentów JSON: bez datapad_dane'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'datapad_dane')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
