-- 047 · RESET świata „Od Proklamacji”: start od nowa 01|01|00, tempo x60.
-- Gdzie: TYLKO hololink_i1. Wykonać po 046 i po wgraniu plików PHP. Zegar rusza w chwili wykonania.
-- NIE DA SIĘ COFNĄĆ. Najpierw kopia: phpMyAdmin → hololink_i1 → Eksport.
-- Kasuje: firmy i floty transportowe, rachunki bankowe (także prywatne), trasy, kursy, zapasy, rozwój planet, rankingi,
--   kapitanów i szpiegów, misje i raporty wywiadu, portfele i notowania giełdy, archiwum cen, powiadomienia, wydarzenia
--   i komunikaty holonetu, ładownie, łączność statków, skoki, patrole, desanty, naprawy, starcia i bitwy w toku.
-- Zostają: konta (są w hololink), karty postaci, mapa, szlaki, odkrycia, rynki, towary, spółki, skrzynki, dokumenty,
--   kanały, kalendarz sesji i okręty na mapie (tam, gdzie stoją; przerwany skok zostawia okręt w miejscu startu).
-- Zabezpieczenia: w bazie gry właściwej (są w niej konta, nie ma zegara) przerywa z błędem i nic nie kasuje.
--   Drugie wykonanie nic nie robi. Kolejny reset: DELETE FROM schema_migracje WHERE wersja = 'i1-reset-047'; i plik od nowa.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

DROP PROCEDURE IF EXISTS p_047_wyczysc;
DROP PROCEDURE IF EXISTS p_047_reset;
DELIMITER $$
-- Czyści tabelę, jeśli istnieje (DELETE, nie TRUNCATE: mieści się w transakcji i kasuje wiersze zależne).
CREATE PROCEDURE p_047_wyczysc(IN p_tabela VARCHAR(64) CHARACTER SET utf8mb4)
BEGIN
  IF (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = p_tabela COLLATE utf8mb4_unicode_ci AND TABLE_TYPE = 'BASE TABLE') > 0 THEN
    SET @sql_047 = CONCAT('DELETE FROM `', p_tabela, '`');
    PREPARE z_047 FROM @sql_047;
    EXECUTE z_047;
    DEALLOCATE PREPARE z_047;
  END IF;
END$$

CREATE PROCEDURE p_047_reset()
reset_047: BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;

  IF (SELECT COUNT(*) FROM instancja_zegar WHERE id = 1) = 0 OR (SELECT COUNT(*) FROM datapad_dane WHERE nazwa = 'uzytkownicy') > 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'To nie jest baza hololink_i1. Nic nie skasowano.';
  END IF;
  IF (SELECT COUNT(*) FROM schema_migracje WHERE wersja = 'i1-reset-047') > 0 THEN
    SELECT 'Reset 047 był już wykonany. Nic nie zmieniono.' AS wynik;
    LEAVE reset_047;
  END IF;

  -- Kapitanowie i szpiedzy to osoby z generatora: lista przed skasowaniem ich umów.
  DROP TEMPORARY TABLE IF EXISTS t_047_osoby;
  CREATE TEMPORARY TABLE t_047_osoby (id BIGINT UNSIGNED NOT NULL PRIMARY KEY);

  START TRANSACTION;
  INSERT IGNORE INTO t_047_osoby SELECT osoba_id FROM ttd_kapitanowie;
  INSERT IGNORE INTO t_047_osoby SELECT osoba_id FROM wywiad_szpiedzy;

  -- Transport
  CALL p_047_wyczysc('ttd_kursy');
  CALL p_047_wyczysc('ttd_trasy');
  CALL p_047_wyczysc('ttd_zapasy');
  CALL p_047_wyczysc('ttd_wklad');
  CALL p_047_wyczysc('ttd_chlonnosc');
  CALL p_047_wyczysc('ttd_kapitanowie');
  -- Wywiad
  CALL p_047_wyczysc('wywiad_zakupy');
  CALL p_047_wyczysc('wywiad_oferty');
  CALL p_047_wyczysc('wywiad_sprzedawcy');
  CALL p_047_wyczysc('wywiad_pulapki');
  CALL p_047_wyczysc('wywiad_ochrona_kupiona');
  CALL p_047_wyczysc('wywiad_ochrona');
  CALL p_047_wyczysc('wywiad_slady');
  CALL p_047_wyczysc('wywiad_raporty');
  CALL p_047_wyczysc('wywiad_misje');
  CALL p_047_wyczysc('wywiad_szpiedzy');
  -- Osoby z generatora (IGNORE: kogoś powiązanego z inną częścią gry zostawia)
  DELETE s FROM osoby_statystyki s JOIN t_047_osoby t ON t.id = s.osoba_id;
  DELETE k FROM eote_cv_karty k JOIN t_047_osoby t ON t.id = k.osoba_id;
  DELETE IGNORE o FROM osoby o JOIN t_047_osoby t ON t.id = o.podmiot_id;
  DELETE IGNORE p FROM podmioty p JOIN t_047_osoby t ON t.id = p.id LEFT JOIN osoby o ON o.podmiot_id = p.id WHERE o.podmiot_id IS NULL;
  -- Giełda: instrumenty zostają, historię kursów od nowej daty dopisze serwer
  CALL p_047_wyczysc('transakcje_gieldowe');
  CALL p_047_wyczysc('portfele_gieldowe');
  CALL p_047_wyczysc('kursy_dzienne');
  CALL p_047_wyczysc('archiwum_cen');
  CALL p_047_wyczysc('archiwum_cen_stan');
  -- Rozkazy i zdarzenia z datami ze starego biegu świata
  CALL p_047_wyczysc('powiadomienia');
  CALL p_047_wyczysc('mapa_wykrycia_skokow');
  CALL p_047_wyczysc('mapa_patrole');
  CALL p_047_wyczysc('mapa_rozkazy_skokow');
  CALL p_047_wyczysc('okrety_lot_nad');
  CALL p_047_wyczysc('okrety_lot_reczny');
  CALL p_047_wyczysc('okrety_alarmy');
  CALL p_047_wyczysc('desanty');
  CALL p_047_wyczysc('stocznia_naprawy');
  CALL p_047_wyczysc('starcia');
  CALL p_047_wyczysc('mapa_bitwy');
  -- Dokumenty świata: firmy, bank i reszta wracają do pustych wartości domyślnych
  DELETE FROM datapad_dane WHERE nazwa IN ('firmy', 'bank', 'lacznosc', 'ladownie', 'wydarzenia', 'holonet', 'morale', 'kokpit_oslony', 'kokpit_reaktor', 'kandydaci');

  -- 01|01|00 00:00 (01.01.2010 00:00 Europe/Warsaw), x60, po dogonieniu dzisiaj x1. Zarządca czasu bez zmian.
  UPDATE instancja_zegar SET realny_utc = UTC_TIMESTAMP(), wirtualny_utc = '2009-12-31 23:00:00', tempo = 60, wstrzymany = 0, dogania = 1 WHERE id = 1;
  INSERT INTO schema_migracje (wersja, opis) VALUES ('i1-reset-047', 'Reset świata Od Proklamacji: start od nowa 01|01|00');
  COMMIT;
  DROP TEMPORARY TABLE t_047_osoby;
  SELECT 'Świat Od Proklamacji ruszył od nowa: 01|01|00.' AS wynik;
END$$
DELIMITER ;

CALL p_047_reset();
DROP PROCEDURE IF EXISTS p_047_reset;
DROP PROCEDURE IF EXISTS p_047_wyczysc;
