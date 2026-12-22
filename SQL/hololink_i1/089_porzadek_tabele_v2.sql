-- 089 · Porządek: usunięcie 23 nieużywanych tabel schematu v2 (źródło: api/migracje/169_porzadek_tabele_v2.sql).
-- Gdzie: hololink i hololink_i1, po 064 i 088. NIE DA SIĘ COFNĄĆ: najpierw eksport bazy.
-- Economy 2.0, etap E1: usunięcie 23 nieużywanych tabel dawnego schematu v2 (docs/economy2/05_architektura_wdrozenie.md, rozdz. 35.4).
-- Nie czyta ich ani nie zapisuje żaden plik gry: bank, firmy i wydarzenia działają na bank_konta, firmy_graczy, wydarzenia_mg itd.
-- NIE DA SIĘ COFNĄĆ. Przed wykonaniem eksport bazy w phpMyAdmin.
-- Znikają też dwa widoki kontrolne oparte na tych tabelach. W tabelach, które zostają (transakcje_gieldowe,
-- zuzycie_zasobow_pozycje), znika tylko klucz obcy; kolumny i dane są bez zmian.
-- Ponowne wykonanie nic nie robi.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

DROP VIEW IF EXISTS v_ksiegowania_niezbilansowane;
DROP VIEW IF EXISTS v_rozjazd_sald;

-- Klucze obce wskazujące na usuwane tabele. Nazwy nadał serwer, więc procedura szuka ich w information_schema.
DROP PROCEDURE IF EXISTS p_169_klucze;
DELIMITER $$
CREATE PROCEDURE p_169_klucze()
BEGIN
  petla: LOOP
    SET @sql_169 = NULL;
    SELECT CONCAT('ALTER TABLE `', k.TABLE_NAME, '` DROP FOREIGN KEY `', k.CONSTRAINT_NAME, '`') INTO @sql_169
      FROM information_schema.KEY_COLUMN_USAGE k
      WHERE k.TABLE_SCHEMA = DATABASE() AND k.REFERENCED_TABLE_SCHEMA = DATABASE()
        AND k.REFERENCED_TABLE_NAME IN ('odbiorcy_stali', 'rachunki_waluty', 'wymiany_walut', 'obiegi_automatow', 'podroze',
          'misje_zmiany_magazynow', 'kanaly_wiadomosci', 'holonet_komunikaty', 'inspekcje_znaleziska', 'magazyn_partie',
          'ksiegowania_pozycje', 'przelewy', 'dochody_stale', 'kredyty', 'wyplaty', 'wydarzenia_skutki_cen', 'inspekcje',
          'magazyny', 'ksiegowania', 'rachunki', 'portfele', 'wydarzenia', 'firmy_bilans')
      LIMIT 1;
    IF @sql_169 IS NULL THEN LEAVE petla; END IF;
    PREPARE z_169 FROM @sql_169;
    EXECUTE z_169;
    DEALLOCATE PREPARE z_169;
  END LOOP;
END$$
DELIMITER ;
CALL p_169_klucze();
DROP PROCEDURE IF EXISTS p_169_klucze;

DROP TABLE IF EXISTS odbiorcy_stali;
DROP TABLE IF EXISTS rachunki_waluty;
DROP TABLE IF EXISTS wymiany_walut;
DROP TABLE IF EXISTS obiegi_automatow;
DROP TABLE IF EXISTS podroze;
DROP TABLE IF EXISTS misje_zmiany_magazynow;
DROP TABLE IF EXISTS kanaly_wiadomosci;
DROP TABLE IF EXISTS holonet_komunikaty;
DROP TABLE IF EXISTS inspekcje_znaleziska;
DROP TABLE IF EXISTS magazyn_partie;
DROP TABLE IF EXISTS ksiegowania_pozycje;
DROP TABLE IF EXISTS przelewy;
DROP TABLE IF EXISTS dochody_stale;
DROP TABLE IF EXISTS kredyty;
DROP TABLE IF EXISTS wyplaty;
DROP TABLE IF EXISTS wydarzenia_skutki_cen;
DROP TABLE IF EXISTS inspekcje;
DROP TABLE IF EXISTS magazyny;
DROP TABLE IF EXISTS ksiegowania;
DROP TABLE IF EXISTS rachunki;
DROP TABLE IF EXISTS portfele;
DROP TABLE IF EXISTS wydarzenia;
DROP TABLE IF EXISTS firmy_bilans;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v169-porzadek-tabele-v2', 'Usunięte 23 nieużywane tabele schematu v2 (finanse, magazyny, dawne wydarzenia)')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
