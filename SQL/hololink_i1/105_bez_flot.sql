-- 105 · „Od Proklamacji”: znikają wszystkie floty wojskowe z mapy. Gra właściwa bez zmian (pliku dla hololink nie ma).
-- Gdzie: TYLKO hololink_i1. Kopia przed wykonaniem: phpMyAdmin → hololink_i1 → Eksport.
-- Robi:
--   • każda flota (także podgrupy) zostaje rozwiązana jak przyciskiem MG „Usuń flotę”: bez okrętów i dowódcy, status nieaktywna,
--   • okręty tych flot i jednostki z ich hangarów (myśliwce, promy) znikają z mapy (aktywny = 0, nic nie jest kasowane),
--   • skoki w toku tych okrętów są przerwane (okręt zostaje w miejscu startu), patrole flot odwołane, lot ręczny i lot nad planetą zatrzymane.
-- Lista schowanych obiektów zostaje w tabeli i1_105_schowane: ich flota i skąd zniknęły.
-- Cofnięcie (okręty wracają na mapę, ale już bez floty):
--   UPDATE mapa_obiekty o JOIN i1_105_schowane s ON s.obiekt_id = o.id SET o.aktywny = 1;
-- Zabezpieczenie: w bazie gry właściwej (ma konta, nie ma zegara instancji) przerywa z błędem i nic nie zmienia.
-- Drugie wykonanie rozwiązuje tylko floty, które powstały od tamtej pory.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

DROP PROCEDURE IF EXISTS p_105_bez_flot;
DELIMITER $$
CREATE PROCEDURE p_105_bez_flot()
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;

  IF (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'instancja_zegar') = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'To nie jest baza hololink_i1 (brak zegara instancji). Nic nie zmieniono.';
  END IF;
  IF (SELECT COUNT(*) FROM instancja_zegar WHERE id = 1) = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'To nie jest baza hololink_i1 (zegar instancji pusty). Nic nie zmieniono.';
  END IF;
  -- Konta graczy są tylko w bazie gry właściwej: w tabeli uzytkownicy (po 063) albo w dokumencie datapad_dane (przed 064).
  SET @konta_105 = 0;
  IF (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'uzytkownicy') > 0 THEN
    PREPARE k_105 FROM 'SELECT COUNT(*) INTO @konta_105 FROM uzytkownicy'; EXECUTE k_105; DEALLOCATE PREPARE k_105;
  END IF;
  IF (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'datapad_dane') > 0 THEN
    PREPARE k_105 FROM 'SELECT @konta_105 + COUNT(*) INTO @konta_105 FROM datapad_dane WHERE nazwa = ''uzytkownicy'''; EXECUTE k_105; DEALLOCATE PREPARE k_105;
  END IF;
  IF @konta_105 > 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'W tej bazie są konta graczy, więc to gra właściwa. Nic nie zmieniono.';
  END IF;

  CREATE TABLE IF NOT EXISTS i1_105_schowane (
    obiekt_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    nazwa VARCHAR(160) NOT NULL DEFAULT '',
    flota VARCHAR(160) NOT NULL DEFAULT '',
    skad VARCHAR(20) NOT NULL DEFAULT 'flota',
    schowano_utc DATETIME NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

  START TRANSACTION;

  -- Okręty flot, potem to, co mają w hangarach (dwa poziomy: prom w hangarze okrętu z hangaru).
  INSERT IGNORE INTO i1_105_schowane (obiekt_id, nazwa, flota, skad, schowano_utc)
    SELECT o.id, o.nazwa, f.nazwa, 'flota', UTC_TIMESTAMP()
    FROM mapa_floty_jednostki j JOIN mapa_floty f ON f.id = j.flota_id JOIN mapa_obiekty o ON o.id = j.obiekt_id
    WHERE o.aktywny = 1;
  INSERT IGNORE INTO i1_105_schowane (obiekt_id, nazwa, flota, skad, schowano_utc)
    SELECT o.id, o.nazwa, s.flota, 'hangar', UTC_TIMESTAMP()
    FROM mapa_obiekty o JOIN i1_105_schowane s ON s.obiekt_id = o.okret_macierzysty_id
    WHERE o.aktywny = 1 AND o.typ <> 'postac';
  INSERT IGNORE INTO i1_105_schowane (obiekt_id, nazwa, flota, skad, schowano_utc)
    SELECT o.id, o.nazwa, s.flota, 'hangar', UTC_TIMESTAMP()
    FROM mapa_obiekty o JOIN i1_105_schowane s ON s.obiekt_id = o.okret_macierzysty_id
    WHERE o.aktywny = 1 AND o.typ <> 'postac';

  -- Skoki w toku: rozkazy flot i rozkazy, w których leci którykolwiek schowany okręt (jednostki skoku kasują się razem z rozkazem).
  DELETE FROM mapa_rozkazy_skokow WHERE status = 'w_nadprzestrzeni'
    AND (flota_id IS NOT NULL OR id IN (SELECT rozkaz_id FROM (SELECT j.rozkaz_id FROM mapa_rozkazy_skokow_jednostki j JOIN i1_105_schowane s ON s.obiekt_id = j.obiekt_id) x));
  UPDATE mapa_patrole SET status = 'anulowany', zakonczono_utc = UTC_TIMESTAMP(), powod = 'Flota rozwiązana.' WHERE status IN ('trwa', 'alarm');
  IF (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'okrety_lot_reczny') > 0 THEN
    DELETE r FROM okrety_lot_reczny r JOIN i1_105_schowane s ON s.obiekt_id = r.obiekt_id;
  END IF;
  IF (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'okrety_lot_nad') > 0 THEN
    DELETE l FROM okrety_lot_nad l JOIN i1_105_schowane s ON s.obiekt_id = l.okret_id;
  END IF;

  -- Floty rozwiązane tak samo jak w panelu MG (wiersze zostają, bo wskazują na nie dawne rozkazy i patrole).
  DELETE FROM mapa_floty_jednostki;
  UPDATE mapa_floty SET status = 'nieaktywna', dowodca_login = NULL WHERE status <> 'nieaktywna';

  UPDATE mapa_obiekty o JOIN i1_105_schowane s ON s.obiekt_id = o.id SET o.aktywny = 0 WHERE o.aktywny = 1;

  COMMIT;
  SELECT CONCAT('Floty rozwiązane. Schowane obiekty: ', (SELECT COUNT(*) FROM i1_105_schowane),
    ' (okręty flot: ', (SELECT COUNT(*) FROM i1_105_schowane WHERE skad = 'flota'),
    ', z hangarów: ', (SELECT COUNT(*) FROM i1_105_schowane WHERE skad = 'hangar'), ').') AS wynik;
  -- Postacie, które były na pokładzie schowanych okrętów: MG może je przenieść (zostają w bazie bez zmian).
  SELECT p.id, p.nazwa AS postac, s.nazwa AS okret FROM mapa_obiekty p JOIN i1_105_schowane s ON s.obiekt_id = p.na_pokladzie_id WHERE p.aktywny = 1;
END$$
DELIMITER ;

CALL p_105_bez_flot();
DROP PROCEDURE IF EXISTS p_105_bez_flot;
