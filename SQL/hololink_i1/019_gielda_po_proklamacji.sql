-- 019 · Giełda CDEX po Proklamacji (instancja) — 29|11|16.
-- Gdzie: TYLKO hololink_i1. Po 018. Gra właściwa ma giełdę od dawna (api/migracje/gielda_migracja.sql + gielda_00_naprawa.sql).
-- Fabuła: w chaosie po Proklamacji Imperium giełdy CDEX zawiesiły notowania. Teraz otwierają się ponownie
-- (Coruscant, Coronet, Kuat, Bespin, Nar Shaddaa, Hune) i znów można handlować towarem.
-- Zawartość: z gielda_migracja.sql kroki 1–8 i 11 (schemat, ustawienia, giełdy, towary, firmy spółek, notowania, widoki),
-- BEZ kroku 9 (historia kursów z gry właściwej — daty 2025/26) i BEZ kroku 10 (portfel gracza z gry właściwej).
-- Z gielda_00_naprawa.sql kroki 1–3 i 5 (ceny z gospodarki), BEZ kroku 4 (historia). Historię kursów od daty świata
-- dociąga sam serwer przy pierwszym odczycie giełdy (api/gielda.php: gielda_dociagnij).
-- Na końcu: powiadomienie fabularne dla kont, które mają już skrzynkę powiadomień w tej instancji.
-- Ponowne wykonanie bezpieczne (kroki sprawdzają stan bazy; powiadomienie tylko raz).

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 1. Schemat (każdy krok sprawdza stan bazy, więc skrypt można uruchomić ponownie) --
-- Uwaga: ALTER TABLE w MySQL zatwierdza się natychmiast, transakcja go nie cofnie.
DROP PROCEDURE IF EXISTS `p_gielda_schemat`;
DELIMITER $$
CREATE PROCEDURE `p_gielda_schemat`()
BEGIN
  DECLARE ix VARCHAR(64);

  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gielde' AND COLUMN_NAME='kod') THEN
    ALTER TABLE `gielde` ADD COLUMN `kod` VARCHAR(8) NOT NULL DEFAULT '' AFTER `id`;
  END IF;

  -- indeks pod klucz obcy towar_id musi istnieć, zanim zdejmiemy unikalność
  IF NOT EXISTS (SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='instrumenty' AND INDEX_NAME='idx_instrumenty_towar') THEN
    ALTER TABLE `instrumenty` ADD KEY `idx_instrumenty_towar` (`towar_id`);
  END IF;

  -- unikalny indeks na samym towar_id, pod dowolną nazwą
  SELECT INDEX_NAME INTO ix FROM information_schema.STATISTICS
   WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='instrumenty' AND NON_UNIQUE=0 AND INDEX_NAME<>'PRIMARY'
   GROUP BY INDEX_NAME HAVING COUNT(*)=1 AND MAX(COLUMN_NAME)='towar_id' LIMIT 1;
  IF ix IS NOT NULL THEN
    SET @q := CONCAT('ALTER TABLE `instrumenty` DROP INDEX `', ix, '`');
    PREPARE st FROM @q; EXECUTE st; DEALLOCATE PREPARE st;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='instrumenty' AND INDEX_NAME='uq_instrumenty_gielda_towar') THEN
    ALTER TABLE `instrumenty` ADD UNIQUE KEY `uq_instrumenty_gielda_towar` (`gielda_id`,`towar_id`);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='instrumenty' AND COLUMN_NAME='kategoria') THEN
    ALTER TABLE `instrumenty` ADD COLUMN `kategoria` VARCHAR(40) NOT NULL DEFAULT '' AFTER `rodzaj`;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='instrumenty' AND COLUMN_NAME='jednostka') THEN
    ALTER TABLE `instrumenty` ADD COLUMN `jednostka` VARCHAR(30) NOT NULL DEFAULT 'szt' AFTER `kategoria`;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='instrumenty' AND COLUMN_NAME='pochodzenie') THEN
    ALTER TABLE `instrumenty` ADD COLUMN `pochodzenie` VARCHAR(80) NULL AFTER `jednostka`;
  END IF;

  ALTER TABLE `instrumenty`         MODIFY `cena_bazowa` DECIMAL(18,4) UNSIGNED NOT NULL;
  ALTER TABLE `kursy_dzienne`       MODIFY `kurs`        DECIMAL(18,4) UNSIGNED NOT NULL;
  ALTER TABLE `transakcje_gieldowe` MODIFY `kurs`        DECIMAL(18,4) UNSIGNED NOT NULL;

  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gosp_towary' AND COLUMN_NAME='towar_id') THEN
    ALTER TABLE `gosp_towary` ADD COLUMN `towar_id` BIGINT UNSIGNED NULL AFTER `kod`;
    ALTER TABLE `gosp_towary` ADD UNIQUE KEY `uq_gosp_towary_towar` (`towar_id`);
    ALTER TABLE `gosp_towary` ADD CONSTRAINT `gosp_towary_ibfk_1` FOREIGN KEY (`towar_id`) REFERENCES `towary` (`id`);
  END IF;
END$$
DELIMITER ;
CALL `p_gielda_schemat`();
DROP PROCEDURE `p_gielda_schemat`;

START TRANSACTION;

-- 1b. Sprzątanie po wcześniejszym skrypcie tylko dla Kuat (kuat_gielda.sql) ------
-- Usuwa notowania giełdy Kuat i towary, które tamten skrypt dodał pod innymi nazwami.
-- Rekord giełdy Kuat zostaje i jest ponownie użyty. Przy pustej bazie nic nie robi.
DELETE k FROM `kursy_dzienne` k JOIN `instrumenty` i ON i.id=k.instrument_id JOIN `gielde` g ON g.id=i.gielda_id WHERE g.nazwa='Giełda Stoczniowa Kuat';
DELETE i FROM `instrumenty` i JOIN `gielde` g ON g.id=i.gielda_id WHERE g.nazwa='Giełda Stoczniowa Kuat';
UPDATE `gosp_towary` SET `towar_id`=NULL WHERE `towar_id` IN (SELECT id FROM `towary` WHERE `nazwa` IN ('Metale rzadkie (doonium, kammris, dolowit)','Durastal (blachy, profile)','Gaz tibanna','Żywność'));
DELETE FROM `towary_kategorie` WHERE `towar_id` IN (SELECT id FROM `towary` WHERE `nazwa` IN ('Metale rzadkie (doonium, kammris, dolowit)','Durastal (blachy, profile)','Gaz tibanna','Żywność'));
DELETE FROM `towary` WHERE `nazwa` IN ('Metale rzadkie (doonium, kammris, dolowit)','Durastal (blachy, profile)','Gaz tibanna','Żywność')
  AND NOT EXISTS (SELECT 1 FROM `instrumenty` x WHERE x.towar_id=`towary`.id);

-- 2. Ustawienia giełdy -------------------------------------------------------
INSERT INTO `ustawienia` (`klucz`,`wartosc`,`opis`) VALUES ('gielda.powrot','0.08','siła powrotu kursu do ceny bazowej') ON DUPLICATE KEY UPDATE `wartosc`=VALUES(`wartosc`),`opis`=VALUES(`opis`);
INSERT INTO `ustawienia` (`klucz`,`wartosc`,`opis`) VALUES ('gielda.prowizja','0.005','prowizja od transakcji (ułamek wartości)') ON DUPLICATE KEY UPDATE `wartosc`=VALUES(`wartosc`),`opis`=VALUES(`opis`);
INSERT INTO `ustawienia` (`klucz`,`wartosc`,`opis`) VALUES ('gielda.historia_dni','365','liczba dni historii kursów') ON DUPLICATE KEY UPDATE `wartosc`=VALUES(`wartosc`),`opis`=VALUES(`opis`);
INSERT INTO `ustawienia` (`klucz`,`wartosc`,`opis`) VALUES ('gielda.zmiennosc_towar','0.025','bazowa dzienna zmienność towarów') ON DUPLICATE KEY UPDATE `wartosc`=VALUES(`wartosc`),`opis`=VALUES(`opis`);
INSERT INTO `ustawienia` (`klucz`,`wartosc`,`opis`) VALUES ('gielda.zmiennosc_spolka','0.018','bazowa dzienna zmienność spółek') ON DUPLICATE KEY UPDATE `wartosc`=VALUES(`wartosc`),`opis`=VALUES(`opis`);

-- 3. Giełdy (kod = dawne id z JSON; używany przez frontend) -------------------
INSERT INTO `gielde` (`kod`,`planeta_id`,`nazwa`,`aktywna`) SELECT 'cor',505,'Galaktyczna Giełda Coruscant',1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `gielde` WHERE `nazwa`='Galaktyczna Giełda Coruscant');  -- Coruscant
UPDATE `gielde` SET `kod`='cor',`planeta_id`=505,`aktywna`=1 WHERE `nazwa`='Galaktyczna Giełda Coruscant';
INSERT INTO `gielde` (`kod`,`planeta_id`,`nazwa`,`aktywna`) SELECT 'crl',499,'Giełda Coronet',1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `gielde` WHERE `nazwa`='Giełda Coronet');  -- Corellia
UPDATE `gielde` SET `kod`='crl',`planeta_id`=499,`aktywna`=1 WHERE `nazwa`='Giełda Coronet';
INSERT INTO `gielde` (`kod`,`planeta_id`,`nazwa`,`aktywna`) SELECT 'kua',1262,'Giełda Stoczniowa Kuat',1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `gielde` WHERE `nazwa`='Giełda Stoczniowa Kuat');  -- Kuat
UPDATE `gielde` SET `kod`='kua',`planeta_id`=1262,`aktywna`=1 WHERE `nazwa`='Giełda Stoczniowa Kuat';
INSERT INTO `gielde` (`kod`,`planeta_id`,`nazwa`,`aktywna`) SELECT 'bsp',299,'Giełda Tibanny w Mieście w Chmurach',1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `gielde` WHERE `nazwa`='Giełda Tibanny w Mieście w Chmurach');  -- Bespin
UPDATE `gielde` SET `kod`='bsp',`planeta_id`=299,`aktywna`=1 WHERE `nazwa`='Giełda Tibanny w Mieście w Chmurach';
INSERT INTO `gielde` (`kod`,`planeta_id`,`nazwa`,`aktywna`) SELECT 'nar',2552,'Rynek Huttów na Nar Shaddaa',1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `gielde` WHERE `nazwa`='Rynek Huttów na Nar Shaddaa');  -- Nar Shaddaa
UPDATE `gielde` SET `kod`='nar',`planeta_id`=2552,`aktywna`=1 WHERE `nazwa`='Rynek Huttów na Nar Shaddaa';
INSERT INTO `gielde` (`kod`,`planeta_id`,`nazwa`,`aktywna`) SELECT 'hune',2537,'Giełda Hune — B0R5 Holding',1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `gielde` WHERE `nazwa`='Giełda Hune — B0R5 Holding');  -- Zephyria
UPDATE `gielde` SET `kod`='hune',`planeta_id`=2537,`aktywna`=1 WHERE `nazwa`='Giełda Hune — B0R5 Holding';
DROP PROCEDURE IF EXISTS `p_gielda_kod`;
DELIMITER $$
CREATE PROCEDURE `p_gielda_kod`()
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gielde' AND INDEX_NAME='uq_gielde_kod') THEN
    ALTER TABLE `gielde` ADD UNIQUE KEY `uq_gielde_kod` (`kod`);
  END IF;
END$$
DELIMITER ;
CALL `p_gielda_kod`();
DROP PROCEDURE `p_gielda_kod`;
START TRANSACTION;

-- 4. Towary: 22 z JSON (BCT i GLT już są w SQL) + 11 specyficznych dla Kuat ------
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Zboże','zywnosc',1.0000,'t',20,0,'Notowany jako ZBO.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Zboże');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Ogniwa paliwowe','paliwo',2.0000,'skrzynia',60,0,'Notowany jako OGN.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Ogniwa paliwowe');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Części hipernapędu','technika',5.0000,'kontener',950,0,'Notowany jako HIP.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Części hipernapędu');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Coaxium surowe','paliwo',1.0000,'kg',1200,0,'Notowany jako COAX.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Coaxium surowe');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Coaxium rafinowane','paliwo',1.0000,'kg',2600,0,'Notowany jako COAXR.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Coaxium rafinowane');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Gaz tibanna przemysłowy','paliwo',1.0000,'zbiornik',340,0,'Notowany jako TIBP.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Gaz tibanna przemysłowy');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Gaz tibanna wysokiej czystości','paliwo',1.0000,'zbiornik',720,0,'Notowany jako TIBW.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Gaz tibanna wysokiej czystości');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Plazma z Naboo','paliwo',1.0000,'ogniwo',480,0,'Notowany jako PLZ.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Plazma z Naboo');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Durastal','surowce',1.0000,'t',140,0,'Notowany jako DUR.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Durastal');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Doonium','surowce',1.0000,'t',260,0,'Notowany jako DOON.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Doonium');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Bronzium','surowce',1.0000,'t',180,0,'Notowany jako BRZ.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Bronzium');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Mięso nerfów','zywnosc',1.0000,'t',45,0,'Notowany jako NRF.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Mięso nerfów');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Kolto','medycyna',1.0000,'zbiornik',650,0,'Notowany jako KOL.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Kolto');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Moduły droidów','technika',1.0000,'skrzynia',300,0,'Notowany jako MDR.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Moduły droidów');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Blastery bez numerów','bron',1.0000,'skrzynia',500,0,'Notowany jako BLS.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Blastery bez numerów');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Wino koreliańskie','luksus',1.0000,'skrzynia',220,0,'Notowany jako WIN.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Wino koreliańskie');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Jedwab hapański','luksus',1.0000,'bela',380,0,'Notowany jako JED.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Jedwab hapański');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Ryll','przyprawy',1.0000,'kg',700,0,'Notowany jako RYL.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Ryll');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Cukier 99,7%','zywnosc',10.0000,'zgrzewka 10 kg',200000,0,'Notowany jako CUK997.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Cukier 99,7%');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Sól 97%','zywnosc',25.0000,'worek 25 kg',430000,0,'Notowany jako SOL097.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Sól 97%');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Ruda żelaza','surowce',1.0000,'t',30,0,'Podstawowy surowiec hut durastali. Kuat jest największym odbiorcą.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Ruda żelaza');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Węgiel','surowce',1.0000,'t',20,0,'Surowiec energetyczny i hutniczy.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Węgiel');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Lommit','surowce',1.0000,'t',120,0,'Ruda metali konstrukcyjnych dla hut.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Lommit');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Karwanium','surowce',1.0000,'t',210,0,'Surowiec do stopów pancernych.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Karwanium');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Meleenium','surowce',1.0000,'t',380,0,'Dodatek stopowy. Dwa źródła dostaw, wysokie ryzyko podaży.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Meleenium');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Zersium','surowce',1.0000,'t',450,0,'Dodatek stopowy. Dwa źródła dostaw, wysokie ryzyko podaży.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Zersium');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Neutronium','surowce',1.0000,'t',900,0,'Pancerze i reaktory. Dostawy rozproszone, niewielkie ilości.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Neutronium');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Paliwo reaktorowe','paliwo',1.0000,'t',180,0,'Paliwo reaktorowe dla stacji pierścienia i okrętów w dokach.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Paliwo reaktorowe');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Podzespoły elektroniczne','technika',1.0000,'t',1100,0,'Komponenty dla fabryk pierścienia i montowni pojazdów.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Podzespoły elektroniczne');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Żywność (zaopatrzenie)','zywnosc',1.0000,'t',20,0,'Zaopatrzenie miast powierzchni i terminali pierścienia.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Żywność (zaopatrzenie)');
INSERT INTO `towary` (`nazwa`,`kategoria`,`masa_t_na_jednostke`,`jednostka`,`cena_bazowa`,`kontrabanda`,`opis`)
SELECT 'Towary luksusowe','luksus',1.0000,'t',6000,0,'Dobra luksusowe dla Kuat City.' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `towary` WHERE `nazwa`='Towary luksusowe');
INSERT INTO `towary_kategorie` (`towar_id`,`kategoria_id`,`glowna`)
SELECT t.id,k.id,1 FROM `towary` t JOIN `kategorie_towarow` k ON k.kod=t.kategoria
WHERE NOT EXISTS (SELECT 1 FROM `towary_kategorie` x WHERE x.towar_id=t.id);

-- 5. Kody transportowe -> towary (metale_rzadkie reprezentuje Doonium) ----------
UPDATE `gosp_towary` SET `towar_id`=(SELECT id FROM `towary` WHERE `nazwa`='Ruda żelaza') WHERE `kod`='ruda_zelaza';
UPDATE `gosp_towary` SET `towar_id`=(SELECT id FROM `towary` WHERE `nazwa`='Węgiel') WHERE `kod`='wegiel';
UPDATE `gosp_towary` SET `towar_id`=(SELECT id FROM `towary` WHERE `nazwa`='Lommit') WHERE `kod`='lommit';
UPDATE `gosp_towary` SET `towar_id`=(SELECT id FROM `towary` WHERE `nazwa`='Karwanium') WHERE `kod`='karwanium';
UPDATE `gosp_towary` SET `towar_id`=(SELECT id FROM `towary` WHERE `nazwa`='Meleenium') WHERE `kod`='meleenium';
UPDATE `gosp_towary` SET `towar_id`=(SELECT id FROM `towary` WHERE `nazwa`='Zersium') WHERE `kod`='zersium';
UPDATE `gosp_towary` SET `towar_id`=(SELECT id FROM `towary` WHERE `nazwa`='Neutronium') WHERE `kod`='neutronium';
UPDATE `gosp_towary` SET `towar_id`=(SELECT id FROM `towary` WHERE `nazwa`='Paliwo reaktorowe') WHERE `kod`='paliwo';
UPDATE `gosp_towary` SET `towar_id`=(SELECT id FROM `towary` WHERE `nazwa`='Podzespoły elektroniczne') WHERE `kod`='elektronika';
UPDATE `gosp_towary` SET `towar_id`=(SELECT id FROM `towary` WHERE `nazwa`='Żywność (zaopatrzenie)') WHERE `kod`='zywnosc';
UPDATE `gosp_towary` SET `towar_id`=(SELECT id FROM `towary` WHERE `nazwa`='Towary luksusowe') WHERE `kod`='luksus';
UPDATE `gosp_towary` SET `towar_id`=(SELECT id FROM `towary` WHERE `nazwa`='Durastal') WHERE `kod`='durastal';
UPDATE `gosp_towary` SET `towar_id`=(SELECT id FROM `towary` WHERE `nazwa`='Doonium') WHERE `kod`='metale_rzadkie';
UPDATE `gosp_towary` SET `towar_id`=(SELECT id FROM `towary` WHERE `nazwa`='Gaz tibanna przemysłowy') WHERE `kod`='tibanna';

-- 6. Nowe firmy dla spółek (KDY, SFS, INC, CEC już są w SQL) -------------------
-- ZAŁOŻENIE: kapitał wg skali jak w SQL (duża 30 mld, średnia 12 mld, mała 4 mld).
INSERT INTO `podmioty` (`typ`,`nazwa`,`status`) SELECT 'firma','Nubian Design Collective','aktywny' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `podmioty` WHERE `typ`='firma' AND `nazwa`='Nubian Design Collective');
INSERT INTO `firmy` (`podmiot_id`,`typ`,`profil`,`kapital_zakladowy`,`skala`,`opis`) SELECT p.id,'firma','produkcja',12000000000,4,'Branża: stocznie. Spółka notowana jako NDC.' FROM `podmioty` p WHERE p.typ='firma' AND p.nazwa='Nubian Design Collective' AND NOT EXISTS (SELECT 1 FROM `firmy` f WHERE f.podmiot_id=p.id);
INSERT INTO `podmioty` (`typ`,`nazwa`,`status`) SELECT 'firma','Rendili StarDrive','aktywny' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `podmioty` WHERE `typ`='firma' AND `nazwa`='Rendili StarDrive');
INSERT INTO `firmy` (`podmiot_id`,`typ`,`profil`,`kapital_zakladowy`,`skala`,`opis`) SELECT p.id,'firma','produkcja',12000000000,4,'Branża: stocznie. Spółka notowana jako RSD.' FROM `podmioty` p WHERE p.typ='firma' AND p.nazwa='Rendili StarDrive' AND NOT EXISTS (SELECT 1 FROM `firmy` f WHERE f.podmiot_id=p.id);
INSERT INTO `podmioty` (`typ`,`nazwa`,`status`) SELECT 'firma','BlasTech Industries','aktywny' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `podmioty` WHERE `typ`='firma' AND `nazwa`='BlasTech Industries');
INSERT INTO `firmy` (`podmiot_id`,`typ`,`profil`,`kapital_zakladowy`,`skala`,`opis`) SELECT p.id,'firma','produkcja',12000000000,4,'Branża: uzbrojenie. Spółka notowana jako BLT.' FROM `podmioty` p WHERE p.typ='firma' AND p.nazwa='BlasTech Industries' AND NOT EXISTS (SELECT 1 FROM `firmy` f WHERE f.podmiot_id=p.id);
INSERT INTO `podmioty` (`typ`,`nazwa`,`status`) SELECT 'firma','Merr-Sonn Munitions','aktywny' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `podmioty` WHERE `typ`='firma' AND `nazwa`='Merr-Sonn Munitions');
INSERT INTO `firmy` (`podmiot_id`,`typ`,`profil`,`kapital_zakladowy`,`skala`,`opis`) SELECT p.id,'firma','produkcja',12000000000,4,'Branża: uzbrojenie. Spółka notowana jako MSM.' FROM `podmioty` p WHERE p.typ='firma' AND p.nazwa='Merr-Sonn Munitions' AND NOT EXISTS (SELECT 1 FROM `firmy` f WHERE f.podmiot_id=p.id);
INSERT INTO `podmioty` (`typ`,`nazwa`,`status`) SELECT 'firma','Czerka Corporation','aktywny' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `podmioty` WHERE `typ`='firma' AND `nazwa`='Czerka Corporation');
INSERT INTO `firmy` (`podmiot_id`,`typ`,`profil`,`kapital_zakladowy`,`skala`,`opis`) SELECT p.id,'firma','produkcja',4000000000,3,'Branża: uzbrojenie. Spółka notowana jako CZK.' FROM `podmioty` p WHERE p.typ='firma' AND p.nazwa='Czerka Corporation' AND NOT EXISTS (SELECT 1 FROM `firmy` f WHERE f.podmiot_id=p.id);
INSERT INTO `podmioty` (`typ`,`nazwa`,`status`) SELECT 'firma','Cybot Galactica','aktywny' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `podmioty` WHERE `typ`='firma' AND `nazwa`='Cybot Galactica');
INSERT INTO `firmy` (`podmiot_id`,`typ`,`profil`,`kapital_zakladowy`,`skala`,`opis`) SELECT p.id,'firma','produkcja',12000000000,4,'Branża: droidy. Spółka notowana jako CYB.' FROM `podmioty` p WHERE p.typ='firma' AND p.nazwa='Cybot Galactica' AND NOT EXISTS (SELECT 1 FROM `firmy` f WHERE f.podmiot_id=p.id);
INSERT INTO `podmioty` (`typ`,`nazwa`,`status`) SELECT 'firma','Industrial Automaton','aktywny' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `podmioty` WHERE `typ`='firma' AND `nazwa`='Industrial Automaton');
INSERT INTO `firmy` (`podmiot_id`,`typ`,`profil`,`kapital_zakladowy`,`skala`,`opis`) SELECT p.id,'firma','produkcja',12000000000,4,'Branża: droidy. Spółka notowana jako IAU.' FROM `podmioty` p WHERE p.typ='firma' AND p.nazwa='Industrial Automaton' AND NOT EXISTS (SELECT 1 FROM `firmy` f WHERE f.podmiot_id=p.id);
INSERT INTO `podmioty` (`typ`,`nazwa`,`status`) SELECT 'firma','SoroSuub Corporation','aktywny' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `podmioty` WHERE `typ`='firma' AND `nazwa`='SoroSuub Corporation');
INSERT INTO `firmy` (`podmiot_id`,`typ`,`profil`,`kapital_zakladowy`,`skala`,`opis`) SELECT p.id,'firma','produkcja',12000000000,4,'Branża: elektronika. Spółka notowana jako SRS.' FROM `podmioty` p WHERE p.typ='firma' AND p.nazwa='SoroSuub Corporation' AND NOT EXISTS (SELECT 1 FROM `firmy` f WHERE f.podmiot_id=p.id);
INSERT INTO `podmioty` (`typ`,`nazwa`,`status`) SELECT 'firma','Loronar Corporation','aktywny' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `podmioty` WHERE `typ`='firma' AND `nazwa`='Loronar Corporation');
INSERT INTO `firmy` (`podmiot_id`,`typ`,`profil`,`kapital_zakladowy`,`skala`,`opis`) SELECT p.id,'firma','produkcja',4000000000,3,'Branża: elektronika. Spółka notowana jako LOR.' FROM `podmioty` p WHERE p.typ='firma' AND p.nazwa='Loronar Corporation' AND NOT EXISTS (SELECT 1 FROM `firmy` f WHERE f.podmiot_id=p.id);
INSERT INTO `podmioty` (`typ`,`nazwa`,`status`) SELECT 'firma','Gildia Górnicza','aktywny' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `podmioty` WHERE `typ`='firma' AND `nazwa`='Gildia Górnicza');
INSERT INTO `firmy` (`podmiot_id`,`typ`,`profil`,`kapital_zakladowy`,`skala`,`opis`) SELECT p.id,'firma','wydobycie',4000000000,3,'Branża: górnictwo. Spółka notowana jako MGU.' FROM `podmioty` p WHERE p.typ='firma' AND p.nazwa='Gildia Górnicza' AND NOT EXISTS (SELECT 1 FROM `firmy` f WHERE f.podmiot_id=p.id);
INSERT INTO `podmioty` (`typ`,`nazwa`,`status`) SELECT 'firma','Bespin Motors i Tibanna','aktywny' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `podmioty` WHERE `typ`='firma' AND `nazwa`='Bespin Motors i Tibanna');
INSERT INTO `firmy` (`podmiot_id`,`typ`,`profil`,`kapital_zakladowy`,`skala`,`opis`) SELECT p.id,'firma','wydobycie',12000000000,4,'Branża: górnictwo. Spółka notowana jako BES.' FROM `podmioty` p WHERE p.typ='firma' AND p.nazwa='Bespin Motors i Tibanna' AND NOT EXISTS (SELECT 1 FROM `firmy` f WHERE f.podmiot_id=p.id);
INSERT INTO `podmioty` (`typ`,`nazwa`,`status`) SELECT 'firma','Xizor Transport Systems','aktywny' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `podmioty` WHERE `typ`='firma' AND `nazwa`='Xizor Transport Systems');
INSERT INTO `firmy` (`podmiot_id`,`typ`,`profil`,`kapital_zakladowy`,`skala`,`opis`) SELECT p.id,'firma','transport',12000000000,4,'Branża: transport. Spółka notowana jako XTS.' FROM `podmioty` p WHERE p.typ='firma' AND p.nazwa='Xizor Transport Systems' AND NOT EXISTS (SELECT 1 FROM `firmy` f WHERE f.podmiot_id=p.id);
INSERT INTO `podmioty` (`typ`,`nazwa`,`status`) SELECT 'firma','Kartel Huttów — Logistyka','aktywny' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `podmioty` WHERE `typ`='firma' AND `nazwa`='Kartel Huttów — Logistyka');
INSERT INTO `firmy` (`podmiot_id`,`typ`,`profil`,`kapital_zakladowy`,`skala`,`opis`) SELECT p.id,'firma','transport',4000000000,3,'Branża: transport. Spółka notowana jako HCL.' FROM `podmioty` p WHERE p.typ='firma' AND p.nazwa='Kartel Huttów — Logistyka' AND NOT EXISTS (SELECT 1 FROM `firmy` f WHERE f.podmiot_id=p.id);
INSERT INTO `podmioty` (`typ`,`nazwa`,`status`) SELECT 'firma','Międzygalaktyczny Klan Bankowy','aktywny' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `podmioty` WHERE `typ`='firma' AND `nazwa`='Międzygalaktyczny Klan Bankowy');
INSERT INTO `firmy` (`podmiot_id`,`typ`,`profil`,`kapital_zakladowy`,`skala`,`opis`) SELECT p.id,'firma','finanse',30000000000,5,'Branża: finanse. Spółka notowana jako IBC.' FROM `podmioty` p WHERE p.typ='firma' AND p.nazwa='Międzygalaktyczny Klan Bankowy' AND NOT EXISTS (SELECT 1 FROM `firmy` f WHERE f.podmiot_id=p.id);
INSERT INTO `podmioty` (`typ`,`nazwa`,`status`) SELECT 'firma','Gizer Żywność i Napoje','aktywny' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `podmioty` WHERE `typ`='firma' AND `nazwa`='Gizer Żywność i Napoje');
INSERT INTO `firmy` (`podmiot_id`,`typ`,`profil`,`kapital_zakladowy`,`skala`,`opis`) SELECT p.id,'firma','produkcja',4000000000,3,'Branża: żywność. Spółka notowana jako GIZ.' FROM `podmioty` p WHERE p.typ='firma' AND p.nazwa='Gizer Żywność i Napoje' AND NOT EXISTS (SELECT 1 FROM `firmy` f WHERE f.podmiot_id=p.id);

-- 7. Instrumenty z JSON (zmienność: dawna wartość bezwzględna / bazowa = mnożnik) --
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'KDY','Kuat Drive Yards','spolka','stocznie','akcja','Kuat',ge.id,NULL,f.podmiot_id,520.0000,1.000,1 FROM `gielde` ge, `firmy` f JOIN `podmioty` p ON p.id=f.podmiot_id WHERE ge.kod='kua' AND p.typ='firma' AND p.nazwa='Kuat Drive Yards' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'SFS','Sienar Fleet Systems','spolka','stocznie','akcja','Lothal',ge.id,NULL,f.podmiot_id,310.0000,1.000,1 FROM `gielde` ge, `firmy` f JOIN `podmioty` p ON p.id=f.podmiot_id WHERE ge.kod='cor' AND p.typ='firma' AND p.nazwa='Sienar Fleet Systems' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'CEC','Corellian Engineering Corporation','spolka','stocznie','akcja','Corellia',ge.id,NULL,f.podmiot_id,280.0000,1.000,1 FROM `gielde` ge, `firmy` f JOIN `podmioty` p ON p.id=f.podmiot_id WHERE ge.kod='crl' AND p.typ='firma' AND p.nazwa='Corellian Engineering Corporation' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'INC','Incom Corporation','spolka','stocznie','akcja','Fresia',ge.id,NULL,f.podmiot_id,240.0000,1.000,1 FROM `gielde` ge, `firmy` f JOIN `podmioty` p ON p.id=f.podmiot_id WHERE ge.kod='cor' AND p.typ='firma' AND p.nazwa='Incom Corporation' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'NDC','Nubian Design Collective','spolka','stocznie','akcja','Naboo',ge.id,NULL,f.podmiot_id,150.0000,1.000,1 FROM `gielde` ge, `firmy` f JOIN `podmioty` p ON p.id=f.podmiot_id WHERE ge.kod='cor' AND p.typ='firma' AND p.nazwa='Nubian Design Collective' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'RSD','Rendili StarDrive','spolka','stocznie','akcja','Rendili',ge.id,NULL,f.podmiot_id,190.0000,1.000,1 FROM `gielde` ge, `firmy` f JOIN `podmioty` p ON p.id=f.podmiot_id WHERE ge.kod='kua' AND p.typ='firma' AND p.nazwa='Rendili StarDrive' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'BLT','BlasTech Industries','spolka','uzbrojenie','akcja','Coruscant',ge.id,NULL,f.podmiot_id,175.0000,1.000,1 FROM `gielde` ge, `firmy` f JOIN `podmioty` p ON p.id=f.podmiot_id WHERE ge.kod='cor' AND p.typ='firma' AND p.nazwa='BlasTech Industries' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'MSM','Merr-Sonn Munitions','spolka','uzbrojenie','akcja','Carida',ge.id,NULL,f.podmiot_id,140.0000,1.000,1 FROM `gielde` ge, `firmy` f JOIN `podmioty` p ON p.id=f.podmiot_id WHERE ge.kod='cor' AND p.typ='firma' AND p.nazwa='Merr-Sonn Munitions' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'CZK','Czerka Corporation','spolka','uzbrojenie','akcja','Coruscant',ge.id,NULL,f.podmiot_id,95.0000,1.333,1 FROM `gielde` ge, `firmy` f JOIN `podmioty` p ON p.id=f.podmiot_id WHERE ge.kod='cor' AND p.typ='firma' AND p.nazwa='Czerka Corporation' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'CYB','Cybot Galactica','spolka','droidy','akcja','Affa',ge.id,NULL,f.podmiot_id,160.0000,1.000,1 FROM `gielde` ge, `firmy` f JOIN `podmioty` p ON p.id=f.podmiot_id WHERE ge.kod='cor' AND p.typ='firma' AND p.nazwa='Cybot Galactica' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'IAU','Industrial Automaton','spolka','droidy','akcja','Coruscant',ge.id,NULL,f.podmiot_id,130.0000,1.000,1 FROM `gielde` ge, `firmy` f JOIN `podmioty` p ON p.id=f.podmiot_id WHERE ge.kod='cor' AND p.typ='firma' AND p.nazwa='Industrial Automaton' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'SRS','SoroSuub Corporation','spolka','elektronika','akcja','Sullust',ge.id,NULL,f.podmiot_id,150.0000,1.000,1 FROM `gielde` ge, `firmy` f JOIN `podmioty` p ON p.id=f.podmiot_id WHERE ge.kod='cor' AND p.typ='firma' AND p.nazwa='SoroSuub Corporation' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'LOR','Loronar Corporation','spolka','elektronika','akcja','Loronar',ge.id,NULL,f.podmiot_id,90.0000,1.000,1 FROM `gielde` ge, `firmy` f JOIN `podmioty` p ON p.id=f.podmiot_id WHERE ge.kod='crl' AND p.typ='firma' AND p.nazwa='Loronar Corporation' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'MGU','Gildia Górnicza','spolka','górnictwo','akcja','Coruscant',ge.id,NULL,f.podmiot_id,85.0000,1.000,1 FROM `gielde` ge, `firmy` f JOIN `podmioty` p ON p.id=f.podmiot_id WHERE ge.kod='cor' AND p.typ='firma' AND p.nazwa='Gildia Górnicza' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'BES','Bespin Motors i Tibanna','spolka','górnictwo','akcja','Bespin',ge.id,NULL,f.podmiot_id,210.0000,1.000,1 FROM `gielde` ge, `firmy` f JOIN `podmioty` p ON p.id=f.podmiot_id WHERE ge.kod='bsp' AND p.typ='firma' AND p.nazwa='Bespin Motors i Tibanna' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'XTS','Xizor Transport Systems','spolka','transport','akcja','Coruscant',ge.id,NULL,f.podmiot_id,120.0000,1.000,1 FROM `gielde` ge, `firmy` f JOIN `podmioty` p ON p.id=f.podmiot_id WHERE ge.kod='cor' AND p.typ='firma' AND p.nazwa='Xizor Transport Systems' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'HCL','Kartel Huttów — Logistyka','spolka','transport','akcja','Nal Hutta',ge.id,NULL,f.podmiot_id,70.0000,1.667,1 FROM `gielde` ge, `firmy` f JOIN `podmioty` p ON p.id=f.podmiot_id WHERE ge.kod='nar' AND p.typ='firma' AND p.nazwa='Kartel Huttów — Logistyka' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'IBC','Międzygalaktyczny Klan Bankowy','spolka','finanse','akcja','Muunilinst',ge.id,NULL,f.podmiot_id,400.0000,0.667,1 FROM `gielde` ge, `firmy` f JOIN `podmioty` p ON p.id=f.podmiot_id WHERE ge.kod='cor' AND p.typ='firma' AND p.nazwa='Międzygalaktyczny Klan Bankowy' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'GIZ','Gizer Żywność i Napoje','spolka','żywność','akcja','Gizer',ge.id,NULL,f.podmiot_id,60.0000,1.000,1 FROM `gielde` ge, `firmy` f JOIN `podmioty` p ON p.id=f.podmiot_id WHERE ge.kod='crl' AND p.typ='firma' AND p.nazwa='Gizer Żywność i Napoje' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'COAX','Coaxium surowe','towar','paliwo','kg','Kessel',ge.id,t.id,NULL,1200.0000,1.600,1 FROM `gielde` ge, `towary` t WHERE ge.kod='nar' AND t.nazwa='Coaxium surowe' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'COAXR','Coaxium rafinowane','towar','paliwo','kg','Kessel',ge.id,t.id,NULL,2600.0000,1.200,1 FROM `gielde` ge, `towary` t WHERE ge.kod='cor' AND t.nazwa='Coaxium rafinowane' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'TIBP','Gaz tibanna przemysłowy','towar','paliwo','zbiornik','Bespin',ge.id,t.id,NULL,340.0000,1.000,1 FROM `gielde` ge, `towary` t WHERE ge.kod='bsp' AND t.nazwa='Gaz tibanna przemysłowy' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'TIBW','Gaz tibanna wysokiej czystości','towar','paliwo','zbiornik','Bespin',ge.id,t.id,NULL,720.0000,1.000,1 FROM `gielde` ge, `towary` t WHERE ge.kod='bsp' AND t.nazwa='Gaz tibanna wysokiej czystości' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'PLZ','Plazma z Naboo','towar','paliwo','ogniwo','Naboo',ge.id,t.id,NULL,480.0000,1.000,1 FROM `gielde` ge, `towary` t WHERE ge.kod='cor' AND t.nazwa='Plazma z Naboo' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'OGN','Ogniwa paliwowe','towar','paliwo','skrzynia','Corellia',ge.id,t.id,NULL,60.0000,1.000,1 FROM `gielde` ge, `towary` t WHERE ge.kod='crl' AND t.nazwa='Ogniwa paliwowe' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'DUR','Durastal','towar','surowce','t','Kuat',ge.id,t.id,NULL,140.0000,1.000,1 FROM `gielde` ge, `towary` t WHERE ge.kod='kua' AND t.nazwa='Durastal' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'DOON','Doonium','towar','surowce','t','Kuat',ge.id,t.id,NULL,260.0000,1.000,1 FROM `gielde` ge, `towary` t WHERE ge.kod='kua' AND t.nazwa='Doonium' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'BRZ','Bronzium','towar','surowce','t','Corellia',ge.id,t.id,NULL,180.0000,1.000,1 FROM `gielde` ge, `towary` t WHERE ge.kod='crl' AND t.nazwa='Bronzium' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'ZBO','Zboże','towar','żywność','t','Agamar',ge.id,t.id,NULL,20.0000,1.000,1 FROM `gielde` ge, `towary` t WHERE ge.kod='cor' AND t.nazwa='Zboże' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'NRF','Mięso nerfów','towar','żywność','t','Naboo',ge.id,t.id,NULL,45.0000,1.000,1 FROM `gielde` ge, `towary` t WHERE ge.kod='cor' AND t.nazwa='Mięso nerfów' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'BCT','Bacta','towar','medycyna','zbiornik','Thyferra',ge.id,t.id,NULL,900.0000,1.200,1 FROM `gielde` ge, `towary` t WHERE ge.kod='cor' AND t.nazwa='Bacta' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'KOL','Kolto','towar','medycyna','zbiornik','Manaan',ge.id,t.id,NULL,650.0000,1.000,1 FROM `gielde` ge, `towary` t WHERE ge.kod='cor' AND t.nazwa='Kolto' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'HIP','Części hipernapędu','towar','technika','kontener','Corellia',ge.id,t.id,NULL,950.0000,1.000,1 FROM `gielde` ge, `towary` t WHERE ge.kod='crl' AND t.nazwa='Części hipernapędu' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'MDR','Moduły droidów','towar','technika','skrzynia','Affa',ge.id,t.id,NULL,300.0000,1.000,1 FROM `gielde` ge, `towary` t WHERE ge.kod='cor' AND t.nazwa='Moduły droidów' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'BLS','Blastery bez numerów','towar','broń','skrzynia','Nar Shaddaa',ge.id,t.id,NULL,500.0000,1.400,1 FROM `gielde` ge, `towary` t WHERE ge.kod='nar' AND t.nazwa='Blastery bez numerów' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'WIN','Wino koreliańskie','towar','luksus','skrzynia','Corellia',ge.id,t.id,NULL,220.0000,1.000,1 FROM `gielde` ge, `towary` t WHERE ge.kod='crl' AND t.nazwa='Wino koreliańskie' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'JED','Jedwab hapański','towar','luksus','bela','Hapes',ge.id,t.id,NULL,380.0000,1.000,1 FROM `gielde` ge, `towary` t WHERE ge.kod='cor' AND t.nazwa='Jedwab hapański' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'GLT','Glitterstim','towar','przyprawy','kg','Kessel',ge.id,t.id,NULL,1500.0000,2.000,1 FROM `gielde` ge, `towary` t WHERE ge.kod='nar' AND t.nazwa='Glitterstim' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'RYL','Ryll','towar','przyprawy','kg','Ryloth',ge.id,t.id,NULL,700.0000,1.800,1 FROM `gielde` ge, `towary` t WHERE ge.kod='nar' AND t.nazwa='Ryll' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'CUK997','Cukier 99,7%','towar','żywność','zgrzewka 10 kg','Zephyria',ge.id,t.id,NULL,200000.0000,1.000,1 FROM `gielde` ge, `towary` t WHERE ge.kod='hune' AND t.nazwa='Cukier 99,7%' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`) SELECT 'SOL097','Sól 97%','towar','żywność','worek 25 kg','Zephyria',ge.id,t.id,NULL,430000.0000,1.000,1 FROM `gielde` ge, `towary` t WHERE ge.kod='hune' AND t.nazwa='Sól 97%' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);

-- 8. Nowe notowania na Kuat: cena lokalna = cena globalna x mnożnik Kuat --------
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`)
SELECT 'FEO','Ruda żelaza','towar','surowce','t',NULL,ge.id,t.id,NULL,33.0000,0.800,1 FROM `gielde` ge, `towary` t WHERE ge.kod='kua' AND t.nazwa='Ruda żelaza' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);  -- mnożnik Kuat 1.1
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`)
SELECT 'WEG','Węgiel','towar','surowce','t',NULL,ge.id,t.id,NULL,22.0000,0.800,1 FROM `gielde` ge, `towary` t WHERE ge.kod='kua' AND t.nazwa='Węgiel' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);  -- mnożnik Kuat 1.1
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`)
SELECT 'LOM','Lommit','towar','surowce','t',NULL,ge.id,t.id,NULL,126.0000,1.000,1 FROM `gielde` ge, `towary` t WHERE ge.kod='kua' AND t.nazwa='Lommit' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);  -- mnożnik Kuat 1.05
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`)
SELECT 'KAR','Karwanium','towar','surowce','t',NULL,ge.id,t.id,NULL,210.0000,1.100,1 FROM `gielde` ge, `towary` t WHERE ge.kod='kua' AND t.nazwa='Karwanium' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);  -- mnożnik Kuat 1.0
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`)
SELECT 'MEL','Meleenium','towar','surowce','t',NULL,ge.id,t.id,NULL,425.6000,1.400,1 FROM `gielde` ge, `towary` t WHERE ge.kod='kua' AND t.nazwa='Meleenium' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);  -- mnożnik Kuat 1.12
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`)
SELECT 'ZER','Zersium','towar','surowce','t',NULL,ge.id,t.id,NULL,504.0000,1.400,1 FROM `gielde` ge, `towary` t WHERE ge.kod='kua' AND t.nazwa='Zersium' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);  -- mnożnik Kuat 1.12
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`)
SELECT 'NEU','Neutronium','towar','surowce','t',NULL,ge.id,t.id,NULL,900.0000,1.200,1 FROM `gielde` ge, `towary` t WHERE ge.kod='kua' AND t.nazwa='Neutronium' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);  -- mnożnik Kuat 1.0
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`)
SELECT 'PRE','Paliwo reaktorowe','towar','paliwo','t',NULL,ge.id,t.id,NULL,189.0000,0.900,1 FROM `gielde` ge, `towary` t WHERE ge.kod='kua' AND t.nazwa='Paliwo reaktorowe' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);  -- mnożnik Kuat 1.05
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`)
SELECT 'ELK','Podzespoły elektroniczne','towar','technika','t',NULL,ge.id,t.id,NULL,1188.0000,1.000,1 FROM `gielde` ge, `towary` t WHERE ge.kod='kua' AND t.nazwa='Podzespoły elektroniczne' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);  -- mnożnik Kuat 1.08
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`)
SELECT 'ZYW','Żywność (zaopatrzenie)','towar','zywnosc','t',NULL,ge.id,t.id,NULL,25.0000,0.600,1 FROM `gielde` ge, `towary` t WHERE ge.kod='kua' AND t.nazwa='Żywność (zaopatrzenie)' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);  -- mnożnik Kuat 1.25
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`)
SELECT 'LUX','Towary luksusowe','towar','luksus','t',NULL,ge.id,t.id,NULL,7800.0000,1.200,1 FROM `gielde` ge, `towary` t WHERE ge.kod='kua' AND t.nazwa='Towary luksusowe' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);  -- mnożnik Kuat 1.3
INSERT INTO `instrumenty` (`symbol`,`nazwa`,`rodzaj`,`kategoria`,`jednostka`,`pochodzenie`,`gielda_id`,`towar_id`,`firma_id`,`cena_bazowa`,`zmiennosc`,`notowany`)
SELECT 'TIBP.KUA','Gaz tibanna przemysłowy','towar','paliwo','zbiornik','Bespin',ge.id,t.id,NULL,380.8000,1.200,1 FROM `gielde` ge, `towary` t WHERE ge.kod='kua' AND t.nazwa='Gaz tibanna przemysłowy' ON DUPLICATE KEY UPDATE `nazwa`=VALUES(`nazwa`),`rodzaj`=VALUES(`rodzaj`),`kategoria`=VALUES(`kategoria`),`jednostka`=VALUES(`jednostka`),`pochodzenie`=VALUES(`pochodzenie`),`gielda_id`=VALUES(`gielda_id`),`towar_id`=VALUES(`towar_id`),`firma_id`=VALUES(`firma_id`),`cena_bazowa`=VALUES(`cena_bazowa`),`zmiennosc`=VALUES(`zmiennosc`),`notowany`=VALUES(`notowany`);  -- mnożnik Kuat 1.12

COMMIT;

START TRANSACTION;
-- 11. Widoki dla API (zastępują obliczenia z JSON) ----------------------------
-- Zwraca instrument z ostatnim i poprzednim kursem; serię do wykresu pobiera
-- zapytanie po kursy_dzienne (instrument_id, data).
CREATE OR REPLACE VIEW `v_gielda_instrumenty` AS
SELECT i.id AS instrument_id, i.symbol, i.nazwa, i.rodzaj, i.kategoria, i.jednostka, i.pochodzenie,
       ge.kod AS gielda, i.notowany,
       k1.data AS dzien, k1.kurs AS kurs,
       (SELECT k2.kurs FROM `kursy_dzienne` k2 WHERE k2.instrument_id=i.id AND k2.data<k1.data ORDER BY k2.data DESC LIMIT 1) AS poprzedni
FROM `instrumenty` i
JOIN `gielde` ge ON ge.id=i.gielda_id
JOIN `kursy_dzienne` k1 ON k1.instrument_id=i.id AND k1.data=(SELECT MAX(x.data) FROM `kursy_dzienne` x WHERE x.instrument_id=i.id);

-- Wartość dostaw na Kuat po bieżących kursach giełdy Kuat.
CREATE OR REPLACE VIEW `v_kuat_dostawy_wartosc` AS
SELECT l.id AS linia_id, o.nazwa AS obiekt, o.rodzaj AS rodzaj_obiektu, l.towar AS kod_towaru, l.producent,
       l.t_doba, v.jednostka, tw.masa_t_na_jednostke,
       v.kurs AS kurs_kuat, ROUND(l.t_doba/tw.masa_t_na_jednostke*v.kurs,2) AS wartosc_doba
FROM `gosp_linie` l
JOIN `gosp_obiekty` o ON o.id=l.obiekt_id AND o.planeta='Kuat'
JOIN `gosp_towary` gt ON gt.kod=l.towar
JOIN `towary` tw ON tw.id=gt.towar_id
JOIN `instrumenty` i ON i.towar_id=gt.towar_id
JOIN `v_gielda_instrumenty` v ON v.instrument_id=i.id AND v.gielda='kua';

COMMIT;

-- ---- z gielda_00_naprawa.sql: kroki 1–3 i 5 ----
START TRANSACTION;

-- 1. Masy jednostek
UPDATE `towary` SET `masa_t_na_jednostke` = 0.0100 WHERE `nazwa` = 'Cukier 99,7%' AND `masa_t_na_jednostke` = 10;
UPDATE `towary` SET `masa_t_na_jednostke` = 0.0250 WHERE `nazwa` = 'Sól 97%' AND `masa_t_na_jednostke` = 25;

-- 2. Notowania powiązane z gospodarką: stara i nowa cena
DROP TEMPORARY TABLE IF EXISTS `tmp_gielda_uzgodnienie`;
CREATE TEMPORARY TABLE `tmp_gielda_uzgodnienie` (
  `instrument_id` BIGINT UNSIGNED PRIMARY KEY, `symbol` VARCHAR(16), `stara` DECIMAL(18,4), `nowa` DECIMAL(18,4));
INSERT INTO `tmp_gielda_uzgodnienie` (`instrument_id`, `symbol`, `stara`, `nowa`)
SELECT i.id, i.symbol, i.cena_bazowa, ROUND(r.cena_kr_t * tw.masa_t_na_jednostke, 4)
FROM `instrumenty` i
JOIN `gielde` ge ON ge.id = i.gielda_id
JOIN `mapa_planety` p ON p.id = ge.planeta_id
JOIN `towary` tw ON tw.id = i.towar_id
JOIN `gosp_towary` gt ON gt.towar_id = i.towar_id
JOIN `gosp_rynek` r ON r.planeta = p.nazwa AND r.towar = gt.kod AND r.obieg = 'oficjalny_hurt'
WHERE i.rodzaj = 'towar' AND r.cena_kr_t > 0 AND i.cena_bazowa > 0;
-- TIBW: ten sam mnożnik co TIBP (ta sama tibanna z Bespin, wyższa czystość). Mnożnik przez zmienną — MySQL nie
-- pozwala czytać tabeli tymczasowej w tym samym zapytaniu, które do niej wstawia.
SET @gielda_k_tibp := (SELECT nowa / stara FROM `tmp_gielda_uzgodnienie` WHERE `symbol` = 'TIBP' AND stara > 0);
INSERT INTO `tmp_gielda_uzgodnienie` (`instrument_id`, `symbol`, `stara`, `nowa`)
SELECT w.id, w.symbol, w.cena_bazowa, ROUND(w.cena_bazowa * @gielda_k_tibp, 4)
FROM `instrumenty` w WHERE w.symbol = 'TIBW' AND @gielda_k_tibp IS NOT NULL;

UPDATE `kursy_dzienne` k JOIN `tmp_gielda_uzgodnienie` u ON u.instrument_id = k.instrument_id
SET k.kurs = ROUND(k.kurs * u.nowa / u.stara, 4) WHERE u.nowa <> u.stara;
UPDATE `instrumenty` i JOIN `tmp_gielda_uzgodnienie` u ON u.instrument_id = i.id
SET i.cena_bazowa = u.nowa WHERE u.nowa <> u.stara;

-- 3. Ceny odniesienia towarów (najpierw tibanna wysokiej czystości — mnożnik liczony ze starej ceny tibanny)
UPDATE `towary` w JOIN `towary` t ON t.nazwa = 'Gaz tibanna przemysłowy'
JOIN `gosp_towary` gt ON gt.towar_id = t.id
SET w.cena_bazowa = ROUND(w.cena_bazowa * gt.cena_bazowa_kr_t * t.masa_t_na_jednostke / t.cena_bazowa)
WHERE w.nazwa = 'Gaz tibanna wysokiej czystości' AND t.cena_bazowa > 0;
UPDATE `towary` tw JOIN `gosp_towary` gt ON gt.towar_id = tw.id
SET tw.cena_bazowa = ROUND(gt.cena_bazowa_kr_t * tw.masa_t_na_jednostke);

DROP TEMPORARY TABLE IF EXISTS `tmp_gielda_uzgodnienie`;

-- 5. Kategoria ZYW
UPDATE `instrumenty` SET `kategoria` = 'żywność' WHERE `symbol` = 'ZYW' AND `kategoria` = 'zywnosc';

COMMIT;

-- ---- Powiadomienie fabularne (raz) ----
INSERT INTO powiadomienia (konto_login, rodzaj, tytul, tresc, utworzono_utc)
SELECT DISTINCT p.konto_login, 'ttd', 'CDEX wznawia notowania',
  'Po Proklamacji Imperium giełdy CDEX zawiesiły handel i ładunki czekały w ładowniach. Notowania ruszyły ponownie — Coruscant, Coronet, Kuat, Bespin, Nar Shaddaa i Hune przyjmują towar. Kursy transportowców rozliczają się przy rozładunku.',
  UTC_TIMESTAMP()
FROM powiadomienia p
WHERE NOT EXISTS (SELECT 1 FROM powiadomienia x WHERE x.konto_login = p.konto_login AND x.tytul = 'CDEX wznawia notowania');

INSERT INTO schema_migracje (wersja, opis) VALUES ('i1-019-gielda', 'Instancja: giełda CDEX po Proklamacji (bez historii i portfela gry właściwej)')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
