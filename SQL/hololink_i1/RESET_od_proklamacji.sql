-- RESET świata „Od Proklamacji”: start od nowa 01|01|00, tempo x30.
-- Gdzie: TYLKO hololink_i1. Poza numeracją: KAŻDE wykonanie kasuje świat i zaczyna od nowa. Zegar rusza w chwili wykonania.
-- NIE DA SIĘ COFNĄĆ. Najpierw kopia: phpMyAdmin → hololink_i1 → Eksport.
-- Kasuje: firmy i floty transportowe, rachunki bankowe (także prywatne), trasy, kursy, zapasy, rozwój planet, rankingi,
--   rejestr działań MG w gospodarce, kapitanów i szpiegów, misje i raporty wywiadu, portfele i notowania giełdy, archiwum cen, powiadomienia, wydarzenia
--   i komunikaty holonetu, ładownie, łączność statków, skoki, patrole, desanty (rozkazy, grupy, XP drużyn, skany),
--   naprawy, starcia i bitwy w toku.
-- Zostają: konta (są w hololink), karty postaci, mapa, szlaki, odkrycia, rynki, towary, spółki, skrzynki, dokumenty,
--   kanały, kalendarz sesji i okręty na mapie (tam, gdzie stoją; przerwany skok zostawia okręt w miejscu startu).
-- Zabezpieczenia: w bazie gry właściwej (są w niej konta, nie ma zegara) przerywa z błędem i nic nie kasuje.
-- Działa przed 063, między 063 a 064 i po 064: czyści dokumenty świata w tabelach i w datapad_dane, jeśli jeszcze jest.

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
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;

  -- Konta graczy są tylko w bazie gry właściwej: w tabeli uzytkownicy (po 063) albo w dokumencie datapad_dane (przed 064).
  SET @konta_047 = 0;
  IF (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'uzytkownicy') > 0 THEN
    SET @sql_047 = 'SELECT COUNT(*) INTO @konta_047 FROM uzytkownicy';
    PREPARE z_047 FROM @sql_047; EXECUTE z_047; DEALLOCATE PREPARE z_047;
  END IF;
  IF (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'datapad_dane') > 0 THEN
    SET @sql_047 = 'SELECT @konta_047 + COUNT(*) INTO @konta_047 FROM datapad_dane WHERE nazwa = ''uzytkownicy''';
    PREPARE z_047 FROM @sql_047; EXECUTE z_047; DEALLOCATE PREPARE z_047;
  END IF;
  IF (SELECT COUNT(*) FROM instancja_zegar WHERE id = 1) = 0 OR @konta_047 > 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'To nie jest baza hololink_i1. Nic nie skasowano.';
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
  CALL p_047_wyczysc('ttd_magazyny');
  CALL p_047_wyczysc('ttd_magazyny_towary');
  CALL p_047_wyczysc('ttd_magazyny_sprzedaz');
  CALL p_047_wyczysc('ttd_napady');
  CALL p_047_wyczysc('ttd_kontrole');
  CALL p_047_wyczysc('ttd_polswiatek');
  CALL p_047_wyczysc('ttd_kapitanowie');
  -- Economy 2.0 (po 088): zegar wraca do początku, więc chwila rozliczenia też; wiersz gosp_rozliczenie założy serwer.
  -- Z rejestru podmiotów znikają gracze, firmy i NPC; zostają Imperium, frakcje, rachunki świata i słownik opłat.
  CALL p_047_wyczysc('gosp_rozliczenie');
  CALL p_047_wyczysc('swiat_kroki');
  CALL p_047_wyczysc('gosp_interwencje_mg');
  -- Księga bankowa (po 090): znikają wszystkie operacje i rachunki poza technicznymi rachunkami świata. Wyłącznik ksiega_wl zostaje:
  -- świat, w którym księga była otwarta, dalej na niej działa i zaczyna od zera.
  -- Rynek planetarny (po 091).
  CALL p_047_wyczysc('gosp_planety');
  CALL p_047_wyczysc('gosp_rynek_stan');
  CALL p_047_wyczysc('gosp_rynek_korekty');
  CALL p_047_wyczysc('gosp_transakcje_rynku');
  -- Zakłady graczy (po 092); magazyny i wyniki znikają razem z zakładami.
  CALL p_047_wyczysc('gosp_zaklady');
  CALL p_047_wyczysc('gosp_energia');
  CALL p_047_wyczysc('gosp_zaklady_windykacja');
  CALL p_047_wyczysc('gosp_zaklady_historia');
  CALL p_047_wyczysc('gosp_technologie_firm');
  -- Kontrakty Imperialne (po 102); etapy, pozycje i dostawy znikają razem z kontraktem.
  CALL p_047_wyczysc('gosp_kontrakty');
  CALL p_047_wyczysc('gosp_przepisy');
  CALL p_047_wyczysc('gosp_licencje');
  CALL p_047_wyczysc('gosp_dotacje_salda');
  CALL p_047_wyczysc('gosp_zlomowanie'); -- po 103; zasady automatu zostają
  CALL p_047_wyczysc('ksiega_pozycje');
  CALL p_047_wyczysc('ksiega_operacje');
  CALL p_047_wyczysc('ksiega_zaleglosci');
  CALL p_047_wyczysc('ksiega_salda_okresu');
  CALL p_047_wyczysc('ksiega_dochody_stale');
  CALL p_047_wyczysc('ksiega_odbiorcy');
  IF (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ksiega_rachunki') > 0 THEN
    SET @sql_047 = 'DELETE FROM ksiega_rachunki WHERE rodzaj = ''glowny''';
    PREPARE z_047 FROM @sql_047; EXECUTE z_047; DEALLOCATE PREPARE z_047;
  END IF;
  IF (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'gosp_podmioty') > 0 THEN
    SET @sql_047 = 'DELETE FROM gosp_podmioty WHERE rodzaj IN (''gracz'', ''firma'', ''npc'')';
    PREPARE z_047 FROM @sql_047; EXECUTE z_047; DEALLOCATE PREPARE z_047;
  END IF;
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
  CALL p_047_wyczysc('oddzialy_skany');
  CALL p_047_wyczysc('oddzialy_xp');
  CALL p_047_wyczysc('desanty_grupy');
  CALL p_047_wyczysc('desanty_rozkazy');
  CALL p_047_wyczysc('desanty');
  CALL p_047_wyczysc('stocznia_naprawy');
  CALL p_047_wyczysc('starcia');
  CALL p_047_wyczysc('mapa_bitwy');
  -- Dokumenty świata: firmy, bank i reszta wracają do pustych wartości domyślnych
  CALL p_047_wyczysc('firmy_graczy');
  CALL p_047_wyczysc('firmy_graczy_czlonkowie');
  CALL p_047_wyczysc('firmy_flota');
  CALL p_047_wyczysc('firmy_budynki');
  CALL p_047_wyczysc('firmy_zaloga');
  CALL p_047_wyczysc('firmy_szlaki');
  CALL p_047_wyczysc('firmy_magazyn');
  CALL p_047_wyczysc('firmy_pojazdy');
  CALL p_047_wyczysc('firmy_zaklady');
  CALL p_047_wyczysc('firmy_misje');
  CALL p_047_wyczysc('firmy_cele');
  CALL p_047_wyczysc('bank_konta');
  CALL p_047_wyczysc('bank_transakcje');
  CALL p_047_wyczysc('bank_odbiorcy_konta');
  CALL p_047_wyczysc('bank_odbiorcy');
  CALL p_047_wyczysc('bank_dochody');
  CALL p_047_wyczysc('ttd_swiat');
  CALL p_047_wyczysc('ttd_stocznie');
  CALL p_047_wyczysc('ttd_stocznie_budowa');
  CALL p_047_wyczysc('ttd_stocznie_kolejka');
  CALL p_047_wyczysc('ttd_wlasciciele');
  CALL p_047_wyczysc('ttd_wlasciciele_statki');
  CALL p_047_wyczysc('ttd_rynek_statkow');
  CALL p_047_wyczysc('ttd_historia');
  CALL p_047_wyczysc('ttd_historia_wartosci');
  CALL p_047_wyczysc('lacznosc_kontrola');
  CALL p_047_wyczysc('lacznosc_kontrola_wiadomosci');
  CALL p_047_wyczysc('ladownie_okretow');
  CALL p_047_wyczysc('ladownie_rzeczy');
  CALL p_047_wyczysc('wydarzenia_mg');
  CALL p_047_wyczysc('wydarzenia_mg_skutki');
  CALL p_047_wyczysc('wydarzenia_mg_wyslane');
  CALL p_047_wyczysc('holonet_wpisy');
  CALL p_047_wyczysc('morale_okretow');
  CALL p_047_wyczysc('morale_grup');
  CALL p_047_wyczysc('kokpit_oslony');
  CALL p_047_wyczysc('kokpit_reaktor');
  CALL p_047_wyczysc('kandydaci_pula');
  CALL p_047_wyczysc('kandydaci_statystyki');
  IF (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dane_reszta') > 0 THEN
    SET @sql_047 = 'DELETE FROM dane_reszta WHERE tabela IN (''firmy_graczy'', ''firmy_graczy_czlonkowie'', ''firmy_flota'', ''firmy_budynki'', ''firmy_zaloga'', ''firmy_szlaki'', ''firmy_magazyn'', ''firmy_pojazdy'', ''firmy_zaklady'', ''firmy_misje'', ''firmy_cele'', ''bank_konta'', ''bank_transakcje'', ''bank_odbiorcy_konta'', ''bank_odbiorcy'', ''bank_dochody'', ''ttd_swiat'', ''ttd_stocznie'', ''ttd_stocznie_budowa'', ''ttd_stocznie_kolejka'', ''ttd_wlasciciele'', ''ttd_wlasciciele_statki'', ''ttd_rynek_statkow'', ''ttd_historia'', ''ttd_historia_wartosci'', ''lacznosc_kontrola'', ''lacznosc_kontrola_wiadomosci'', ''ladownie_okretow'', ''ladownie_rzeczy'', ''wydarzenia_mg'', ''wydarzenia_mg_skutki'', ''wydarzenia_mg_wyslane'', ''holonet_wpisy'', ''morale_okretow'', ''morale_grup'', ''kokpit_oslony'', ''kokpit_reaktor'', ''kandydaci_pula'', ''kandydaci_statystyki'', ''#firmy'', ''#bank'', ''#ttd_swiat'', ''#lacznosc'', ''#ladownie'', ''#wydarzenia'', ''#holonet'', ''#morale'', ''#kokpit_oslony'', ''#kokpit_reaktor'', ''#kandydaci'')';
    PREPARE z_047 FROM @sql_047; EXECUTE z_047; DEALLOCATE PREPARE z_047;
  END IF;
  -- Przed 064: te same dokumenty mogą jeszcze leżeć w datapad_dane (serwer przeniósłby je z powrotem do tabel).
  IF (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'datapad_dane') > 0 THEN
    SET @sql_047 = 'DELETE FROM datapad_dane WHERE nazwa IN (''firmy'', ''bank'', ''ttd_swiat'', ''lacznosc'', ''ladownie'', ''wydarzenia'', ''holonet'', ''morale'', ''kokpit_oslony'', ''kokpit_reaktor'', ''kandydaci'')';
    PREPARE z_047 FROM @sql_047; EXECUTE z_047; DEALLOCATE PREPARE z_047;
  END IF;

  -- 01|01|00 00:00 (01.01.2010 00:00 Europe/Warsaw), x60, po dogonieniu dzisiaj x1. Zarządca czasu bez zmian.
  UPDATE instancja_zegar SET realny_utc = UTC_TIMESTAMP(), wirtualny_utc = '2009-12-31 23:00:00', tempo = 30, wstrzymany = 0, dogania = 1 WHERE id = 1;
  INSERT INTO schema_migracje (wersja, opis) VALUES ('i1-reset-047', 'Reset świata Od Proklamacji: start od nowa 01|01|00') ON DUPLICATE KEY UPDATE opis = VALUES(opis);
  COMMIT;
  DROP TEMPORARY TABLE t_047_osoby;
  SELECT 'Świat Od Proklamacji ruszył od nowa: 01|01|00.' AS wynik;
END$$
DELIMITER ;

CALL p_047_reset();
DROP PROCEDURE IF EXISTS p_047_reset;
DROP PROCEDURE IF EXISTS p_047_wyczysc;
