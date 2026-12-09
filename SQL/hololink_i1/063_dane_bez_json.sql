-- 063 · Dane aplikacji w tabelach zamiast dokumentów JSON (migracja api/migracje/145_dane_bez_json.sql) — 09|12|26.
-- Gdzie: obie bazy (hololink i hololink_i1). Po 062 (hololink) / 061 (hololink_i1). Przed 064.
-- Po imporcie serwer sam przenosi dokumenty z datapad_dane do tabel (pierwszy krok crona „dane” albo pierwsze odczyty).

-- Dane aplikacji w tabelach zamiast dokumentów JSON w datapad_dane — 09|12|26.
-- Gdzie: obie bazy (hololink, hololink_i1). Ponowne wykonanie jest bezpieczne (CREATE TABLE IF NOT EXISTS).
-- Kod: api/dane_sql.php (wczytaj/zmien składają tablicę z tabel i zapisują różnicę), opis tabel: api/dane_sql_specy.php,
-- ten plik buduje narzedzia/sql/dane_sql_schemat.php.
--
-- Każda tabela kolekcji ma kolumny:
--   _rodzic — ścieżka rekordu nadrzędnego (np. „.firmy/<id firmy>/.dane/.flota” dla statków firmy; '' na najwyższym poziomie),
--   _klucz  — klucz rekordu (konto gracza, id wpisu, symbol spółki; „#3” — czwarta pozycja listy bez identyfikatora),
--   _nr     — kolejność na liście.
-- dane_reszta — pola bez własnej kolumny (dopisane przez edytor MG, rzadkie, innego typu) jako ścieżka–typ–wartość
--   (typ: s napis, i liczba, f ułamek, b tak/nie, n null, a pusta lista). Właściciel: tabela + _rodzic + _klucz rekordu.
-- dane_blokady — wiersz na dokument, blokowany na czas zmiany (SELECT … FOR UPDATE).
--
-- Dane z datapad_dane przenosi sam serwer: przy pierwszym odczycie dokumentu albo w kroku „dane” crona.
-- Przeniesiony wiersz znika z datapad_dane. Po przeniesieniu wszystkiego tabelę usuwa migracja 146.

CREATE TABLE IF NOT EXISTS dane_reszta (
  h BINARY(16) NOT NULL PRIMARY KEY,
  tabela VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  rodzic VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  klucz VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  sciezka VARCHAR(1000) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  typ CHAR(1) NOT NULL,
  wartosc MEDIUMTEXT NULL,
  KEY ix_dane_reszta_wlasciciel (tabela, rodzic)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS dane_blokady (
  nazwa VARCHAR(120) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL PRIMARY KEY
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `uzytkownicy` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `login` VARCHAR(255) NULL,
  `hash` VARCHAR(255) NULL,
  `rola` VARCHAR(255) NULL,
  `postac` VARCHAR(255) NULL,
  `frakcja` VARCHAR(255) NULL,
  `oddzial` VARCHAR(255) NULL,
  `ranga` VARCHAR(255) NULL,
  `poziom` BIGINT NULL,
  `premium` TINYINT(1) NULL,
  `zaproszenie__hash` VARCHAR(255) NULL,
  `zaproszenie__wazne_do` BIGINT NULL,
  `zaproszenie__wydano` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_uzytkownicy_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `bank_konta` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `numer` VARCHAR(255) NULL,
  `saldo` BIGINT NULL,
  `zalozono` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_bank_konta_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `bank_transakcje` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `czas` VARCHAR(255) NULL,
  `typ` VARCHAR(255) NULL,
  `od` VARCHAR(255) NULL,
  `od_nazwa` VARCHAR(255) NULL,
  `od_numer` VARCHAR(255) NULL,
  `do` VARCHAR(255) NULL,
  `do_nazwa` VARCHAR(255) NULL,
  `do_numer` VARCHAR(255) NULL,
  `kwota` BIGINT NULL,
  `tytul` MEDIUMTEXT NULL,
  `ttd` VARCHAR(255) NULL,
  `ttd_real` BIGINT NULL,
  `ttd_n` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_bank_transakcje_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `bank_odbiorcy_konta` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_bank_odbiorcy_konta_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `bank_odbiorcy` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `numer` VARCHAR(255) NULL,
  `nazwa` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_bank_odbiorcy_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `bank_dochody` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `uid` VARCHAR(255) NULL,
  `kwota` BIGINT NULL,
  `dzien` BIGINT NULL,
  `zrodlo` VARCHAR(255) NULL,
  `tytul` VARCHAR(255) NULL,
  `ostatnio` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_bank_dochody_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `holonet_wpisy` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `data` VARCHAR(255) NULL,
  `tytul` VARCHAR(255) NULL,
  `tresc` MEDIUMTEXT NULL,
  `zrodlo` VARCHAR(255) NULL,
  `publiczny` TINYINT(1) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_holonet_wpisy_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `harmonogram_wpisy` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `data` VARCHAR(255) NULL,
  `status` VARCHAR(255) NULL,
  `notatka` VARCHAR(255) NULL,
  `uid` VARCHAR(255) NULL,
  `postac` VARCHAR(255) NULL,
  `czas` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_harmonogram_wpisy_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `dekoder_dokumenty` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `sygnatura` VARCHAR(255) NULL,
  `tytul` VARCHAR(255) NULL,
  `tresc` MEDIUMTEXT NULL,
  `poziom` BIGINT NULL,
  `frakcja` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_dekoder_dokumenty_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `dekoder_slownik` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `znaczenie` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_dekoder_slownik_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `dekoder_slownik_kody` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `wartosc` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_dekoder_slownik_kody_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `dekoder_skrzynki` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_dekoder_skrzynki_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `dekoder_foldery` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `wartosc` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_dekoder_foldery_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `dekoder_pliki` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `sygnatura` VARCHAR(255) NULL,
  `folder` VARCHAR(255) NULL,
  `odebrano` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_dekoder_pliki_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wtyczki_kanaly` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `nazwa` VARCHAR(255) NULL,
  `klucz` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_wtyczki_kanaly_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wtyczki_wpisy` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `data` VARCHAR(255) NULL,
  `tresc` MEDIUMTEXT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_wtyczki_wpisy_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wtyczki_instalacje` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_wtyczki_instalacje_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wtyczki_instalacje_kanaly` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `wartosc` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_wtyczki_instalacje_kanaly_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wydarzenia_mg` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `nazwa` VARCHAR(255) NULL,
  `opis` MEDIUMTEXT NULL,
  `od` VARCHAR(255) NULL,
  `do` VARCHAR(255) NULL,
  `wlaczone` TINYINT(1) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_wydarzenia_mg_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wydarzenia_mg_skutki` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `rodzaj_skutku` VARCHAR(255) NULL,
  `kiedy` VARCHAR(255) NULL,
  `planeta` VARCHAR(255) NULL,
  `rodzaj` VARCHAR(255) NULL,
  `kategoria` VARCHAR(255) NULL,
  `cel` VARCHAR(255) NULL,
  `zmiana` DOUBLE NULL,
  `narastanie` BIGINT NULL,
  `niepewnosc` DOUBLE NULL,
  `tytul` VARCHAR(255) NULL,
  `tresc` MEDIUMTEXT NULL,
  `zrodlo` VARCHAR(255) NULL,
  `kanal` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_wydarzenia_mg_skutki_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wydarzenia_mg_wyslane` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `wartosc` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_wydarzenia_mg_wyslane_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `frakcje_siec` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_frakcje_siec_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `frakcje_siec_planety` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `nazwa` VARCHAR(255) NULL,
  `opis` MEDIUMTEXT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_frakcje_siec_planety_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `frakcje_siec_instalacje` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `nazwa` VARCHAR(255) NULL,
  `opis` MEDIUMTEXT NULL,
  `typ` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_frakcje_siec_instalacje_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `frakcje_siec_zasoby` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `nazwa` VARCHAR(255) NULL,
  `miejsce` VARCHAR(255) NULL,
  `ilosc` BIGINT NULL,
  `jednostka` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_frakcje_siec_zasoby_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `frakcje_siec_kadry` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `imie` VARCHAR(255) NULL,
  `ranga` VARCHAR(255) NULL,
  `funkcja` VARCHAR(255) NULL,
  `przelozony` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_frakcje_siec_kadry_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `lacznosc_kontrola` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `planeta` VARCHAR(255) NULL,
  `kontrola` VARCHAR(255) NULL,
  `przydzial` VARCHAR(255) NULL,
  `czeka` TINYINT(1) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_lacznosc_kontrola_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `lacznosc_kontrola_wiadomosci` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `od` VARCHAR(255) NULL,
  `autor` VARCHAR(255) NULL,
  `tresc` MEDIUMTEXT NULL,
  `czas` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_lacznosc_kontrola_wiadomosci_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `karty_postaci` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `pozycja__lokacja` VARCHAR(255) NULL,
  `pozycja__miejsce` VARCHAR(255) NULL,
  `pozycja__planeta` VARCHAR(255) NULL,
  `pozycja__budynek` VARCHAR(255) NULL,
  `pozycja__wspolrzedne` VARCHAR(255) NULL,
  `pozycja__zmieniono` BIGINT NULL,
  `wnetrze__okret` BIGINT NULL,
  `wnetrze__pomieszczenie` BIGINT NULL,
  `wnetrze__przejscie` BIGINT NULL,
  `podroz__cel` VARCHAR(255) NULL,
  `podroz__cel_nazwa` VARCHAR(255) NULL,
  `podroz__planeta` VARCHAR(255) NULL,
  `podroz__start` BIGINT NULL,
  `podroz__koniec` BIGINT NULL,
  `gotowka` BIGINT NULL,
  `pd_bez_karty` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_karty_postaci_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `karty_ekwipunek` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `nazwa` VARCHAR(255) NULL,
  `opis` MEDIUMTEXT NULL,
  `ilosc` BIGINT NULL,
  `cena` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_karty_ekwipunek_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `karty_naprawy_polowe` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `wartosc` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_karty_naprawy_polowe_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sceny_graczy` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `scena` VARCHAR(255) NULL,
  `planeta` VARCHAR(255) NULL,
  `odleglosc` VARCHAR(255) NULL,
  `miejsce` VARCHAR(255) NULL,
  `opis` VARCHAR(255) NULL,
  `wnetrze` VARCHAR(255) NULL,
  `zmieniono` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_sceny_graczy_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `morale_okretow` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_morale_okretow_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `morale_grup` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `wartosc` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_morale_grup_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ladownie_okretow` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_ladownie_okretow_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ladownie_rzeczy` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `nazwa` VARCHAR(255) NULL,
  `opis` MEDIUMTEXT NULL,
  `ilosc` BIGINT NULL,
  `cena` BIGINT NULL,
  `odlozyl` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_ladownie_rzeczy_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `kandydaci_pula` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `imie` VARCHAR(255) NULL,
  `funkcja` VARCHAR(255) NULL,
  `pensja` BIGINT NULL,
  `opis` MEDIUMTEXT NULL,
  `pula` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_kandydaci_pula_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `kandydaci_statystyki` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `wartosc` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_kandydaci_statystyki_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `grafiki_lokacji_przypisania` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `wartosc` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_grafiki_lokacji_przypisania_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `grafiki_lokacji_reguly` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `wzor` VARCHAR(255) NULL,
  `grafika` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_grafiki_lokacji_reguly_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `klasy_okretow_mg` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `nazwa` VARCHAR(255) NULL,
  `typ` VARCHAR(255) NULL,
  `opis` MEDIUMTEXT NULL,
  `dlugosc_m` BIGINT NULL,
  `zaloga` BIGINT NULL,
  `mysliwce` BIGINT NULL,
  `lambdy` BIGINT NULL,
  `sentinele` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_klasy_okretow_mg_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `klasy_statkow_ttd_mg` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `nazwa` VARCHAR(255) NULL,
  `opis` MEDIUMTEXT NULL,
  `ladownosc` BIGINT NULL,
  `cena` BIGINT NULL,
  `predkosc` DOUBLE NULL,
  `wycofany` TINYINT(1) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_klasy_statkow_ttd_mg_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `klasy_statkow_ttd_mg_stocznie` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `wartosc` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_klasy_statkow_ttd_mg_stocznie_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `katalog` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `ustawienia__tempo` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_katalog_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `katalog_towary` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `nazwa` VARCHAR(255) NULL,
  `kategoria` VARCHAR(255) NULL,
  `jednostka` VARCHAR(255) NULL,
  `cena` BIGINT NULL,
  `masa` BIGINT NULL,
  `gielda_symbol` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_katalog_towary_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `katalog_planety` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `nazwa` VARCHAR(255) NULL,
  `typ` VARCHAR(255) NULL,
  `sektor` VARCHAR(255) NULL,
  `kontrola` VARCHAR(255) NULL,
  `taksowka` BIGINT NULL,
  `urbanizacja` VARCHAR(255) NULL,
  `wspolrzedne` VARCHAR(255) NULL,
  `opis` MEDIUMTEXT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_katalog_planety_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `katalog_planety_specyfika` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `wartosc` DOUBLE NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_katalog_planety_specyfika_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `katalog_oferty` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `typ` VARCHAR(255) NULL,
  `nazwa` VARCHAR(255) NULL,
  `opis` MEDIUMTEXT NULL,
  `planeta` VARCHAR(255) NULL,
  `wspolrzedne` VARCHAR(255) NULL,
  `cena` BIGINT NULL,
  `pensja` BIGINT NULL,
  `pietra` BIGINT NULL,
  `szyby` BIGINT NULL,
  `pojemnosc` BIGINT NULL,
  `powierzchnia` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_katalog_oferty_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `katalog_lokacje` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `typ` VARCHAR(255) NULL,
  `nazwa` VARCHAR(255) NULL,
  `planeta` VARCHAR(255) NULL,
  `x` DOUBLE NULL,
  `y` DOUBLE NULL,
  `publiczna` TINYINT(1) NULL,
  `jakosc` BIGINT NULL,
  `paliwo` BIGINT NULL,
  `cena_paliwa` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_katalog_lokacje_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `katalog_lokacje_oferta` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `nazwa` VARCHAR(255) NULL,
  `cena` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_katalog_lokacje_oferta_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `katalog_spolki` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `symbol` VARCHAR(255) NULL,
  `nazwa` VARCHAR(255) NULL,
  `branza` VARCHAR(255) NULL,
  `gielda` VARCHAR(255) NULL,
  `profil` VARCHAR(255) NULL,
  `skala` VARCHAR(255) NULL,
  `status` VARCHAR(255) NULL,
  `cena` BIGINT NULL,
  `firma_id` VARCHAR(255) NULL,
  `menedzer` VARCHAR(255) NULL,
  `menedzer_id` VARCHAR(255) NULL,
  `funkcja_menedzera` VARCHAR(255) NULL,
  `kapital_startowy` BIGINT NULL,
  `pochodzenie` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_katalog_spolki_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `katalog_npc` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `npc` TINYINT(1) NULL,
  `typ` VARCHAR(255) NULL,
  `imie` VARCHAR(255) NULL,
  `funkcja` VARCHAR(255) NULL,
  `spolka_symbol` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_katalog_npc_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `firmy_graczy` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `nazwa` VARCHAR(255) NULL,
  `profil` VARCHAR(255) NULL,
  `skala` VARCHAR(255) NULL,
  `menedzer_id` VARCHAR(255) NULL,
  `spolka_symbol` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_firmy_graczy_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `firmy_graczy_czlonkowie` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `uid` VARCHAR(255) NULL,
  `rola` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_firmy_graczy_czlonkowie_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `firmy_flota` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `nazwa` VARCHAR(255) NULL,
  `klasa` VARCHAR(255) NULL,
  `kapitan` VARCHAR(255) NULL,
  `lokalizacja` VARCHAR(255) NULL,
  `hangar` VARCHAR(255) NULL,
  `stan` VARCHAR(255) NULL,
  `paliwo` BIGINT NULL,
  `ladownosc` BIGINT NULL,
  `w_locie` TINYINT(1) NULL,
  `cel` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_firmy_flota_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `firmy_budynki` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `typ` VARCHAR(255) NULL,
  `nazwa` VARCHAR(255) NULL,
  `opis` MEDIUMTEXT NULL,
  `planeta` VARCHAR(255) NULL,
  `wspolrzedne` VARCHAR(255) NULL,
  `x` DOUBLE NULL,
  `y` DOUBLE NULL,
  `menedzer` VARCHAR(255) NULL,
  `jakosc` BIGINT NULL,
  `pensja` BIGINT NULL,
  `pietra` BIGINT NULL,
  `szyby` BIGINT NULL,
  `pojemnosc` BIGINT NULL,
  `powierzchnia` BIGINT NULL,
  `pracownicy` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_firmy_budynki_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `firmy_zaloga` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `imie` VARCHAR(255) NULL,
  `kryptonim` VARCHAR(255) NULL,
  `funkcja` VARCHAR(255) NULL,
  `pensja` BIGINT NULL,
  `statek` VARCHAR(255) NULL,
  `budynek` VARCHAR(255) NULL,
  `stan` VARCHAR(255) NULL,
  `gracz` VARCHAR(255) NULL,
  `npc_id` VARCHAR(255) NULL,
  `statystyki__logistyka` BIGINT NULL,
  `statystyki__lojalnosc` BIGINT NULL,
  `statystyki__zarzadzanie` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_firmy_zaloga_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `firmy_szlaki` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `nazwa` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_firmy_szlaki_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `firmy_magazyn` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `towar` VARCHAR(255) NULL,
  `nazwa` VARCHAR(255) NULL,
  `ilosc` BIGINT NULL,
  `planeta` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_firmy_magazyn_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `firmy_pojazdy` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `nazwa` VARCHAR(255) NULL,
  `typ` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_firmy_pojazdy_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `firmy_zaklady` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `nazwa` VARCHAR(255) NULL,
  `typ` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_firmy_zaklady_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `firmy_misje` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `nazwa` VARCHAR(255) NULL,
  `stan` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_firmy_misje_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `firmy_cele` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `nazwa` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_firmy_cele_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ttd_swiat` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `nr` BIGINT NULL,
  `nrk` BIGINT NULL,
  `gracze` BIGINT NULL,
  `doba_s` BIGINT NULL,
  `nast_s` BIGINT NULL,
  `start_s` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_ttd_swiat_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ttd_stocznie` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `metal` DOUBLE NULL,
  `zbudowano` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_ttd_stocznie_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ttd_stocznie_budowa` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `klasa` VARCHAR(255) NULL,
  `postep` DOUBLE NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_ttd_stocznie_budowa_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ttd_stocznie_kolejka` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `klasa` VARCHAR(255) NULL,
  `zamowil` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_ttd_stocznie_kolejka_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ttd_wlasciciele` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `imie` VARCHAR(255) NULL,
  `kasa` BIGINT NULL,
  `rangi__astronawigacja` BIGINT NULL,
  `rangi__mechanika` BIGINT NULL,
  `rangi__negocjacje` BIGINT NULL,
  `rangi__pilotaz_kosm` BIGINT NULL,
  `rangi__przywodztwo` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_ttd_wlasciciele_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ttd_wlasciciele_statki` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `id` VARCHAR(255) NULL,
  `klasa` VARCHAR(255) NULL,
  `planeta` VARCHAR(255) NULL,
  `czeka_s` BIGINT NULL,
  `kurs__a` VARCHAR(255) NULL,
  `kurs__b` VARCHAR(255) NULL,
  `kurs__z` VARCHAR(255) NULL,
  `kurs__nazwa` VARCHAR(255) NULL,
  `kurs__towar` VARCHAR(255) NULL,
  `kurs__ax` DOUBLE NULL,
  `kurs__ay` DOUBLE NULL,
  `kurs__bx` DOUBLE NULL,
  `kurs__by` DOUBLE NULL,
  `kurs__zx` DOUBLE NULL,
  `kurs__zy` DOUBLE NULL,
  `kurs__t` BIGINT NULL,
  `kurs__plan` BIGINT NULL,
  `kurs__koszt` BIGINT NULL,
  `kurs__od_s` BIGINT NULL,
  `kurs__start_s` BIGINT NULL,
  `kurs__lot_s` BIGINT NULL,
  `kurs__port_s` BIGINT NULL,
  `kurs__koniec_s` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_ttd_wlasciciele_statki_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ttd_rynek_statkow` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `klasa` VARCHAR(255) NULL,
  `st` VARCHAR(255) NULL,
  `od` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_ttd_rynek_statkow_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ttd_historia` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_ttd_historia_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ttd_historia_wartosci` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `wartosc` DOUBLE NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_ttd_historia_wartosci_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `kokpit_oslony` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `kto` VARCHAR(255) NULL,
  `zmieniono` BIGINT NULL,
  `hz__LP` BIGINT NULL,
  `hz__LT` BIGINT NULL,
  `hz__PP` BIGINT NULL,
  `hz__PT` BIGINT NULL,
  `odl__L` DOUBLE NULL,
  `odl__P` DOUBLE NULL,
  `L__pelna` TINYINT(1) NULL,
  `L__rownaj` TINYINT(1) NULL,
  `L__wylacz` TINYINT(1) NULL,
  `L__fluktuacje` TINYINT(1) NULL,
  `P__pelna` TINYINT(1) NULL,
  `P__rownaj` TINYINT(1) NULL,
  `P__wylacz` TINYINT(1) NULL,
  `P__fluktuacje` TINYINT(1) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_kokpit_oslony_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `kokpit_reaktor` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `kto` VARCHAR(255) NULL,
  `zmieniono` BIGINT NULL,
  `hz__R1` BIGINT NULL,
  `hz__R2` BIGINT NULL,
  `hz__R3` BIGINT NULL,
  `hz__R4` BIGINT NULL,
  `wl__R1` TINYINT(1) NULL,
  `wl__R2` TINYINT(1) NULL,
  `wl__R3` TINYINT(1) NULL,
  `wl__R4` TINYINT(1) NULL,
  `podzial__naped` DOUBLE NULL,
  `podzial__oslony` DOUBLE NULL,
  `chlodz__L` DOUBLE NULL,
  `chlodz__P` DOUBLE NULL,
  `tlum__L` TINYINT(1) NULL,
  `tlum__P` TINYINT(1) NULL,
  `zrzut__L` TINYINT(1) NULL,
  `zrzut__P` TINYINT(1) NULL,
  `regen` TINYINT(1) NULL,
  `maks` TINYINT(1) NULL,
  `regen_od` DOUBLE NULL,
  `reset_od` DOUBLE NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_kokpit_reaktor_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `kokpit_biblioteka` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `planeta` VARCHAR(255) NULL,
  `nastawy__skan` TINYINT(1) NULL,
  `nastawy__sledz` VARCHAR(255) NULL,
  `nastawy__autozapis` TINYINT(1) NULL,
  `nastawy__filtry__wrog` TINYINT(1) NULL,
  `nastawy__filtry__nieznany` TINYINT(1) NULL,
  `nastawy__filtry__neutralny` TINYINT(1) NULL,
  `nastawy__filtry__sojusznik` TINYINT(1) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_kokpit_biblioteka_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `kokpit_biblioteka_archiwum` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `nazwa` VARCHAR(255) NULL,
  `rodzaj` VARCHAR(255) NULL,
  `opis` MEDIUMTEXT NULL,
  `zapisany` TINYINT(1) NULL,
  `ostatni` BIGINT NULL,
  `pierwszy` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_kokpit_biblioteka_archiwum_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `kokpit_biblioteka_dziennik` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `t` BIGINT NULL,
  `tekst` VARCHAR(255) NULL,
  `rodzaj` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_kokpit_biblioteka_dziennik_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `kokpit_biblioteka_migawki` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `t` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_kokpit_biblioteka_migawki_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `kokpit_biblioteka_migawki_kontakty` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `klucz` VARCHAR(255) NULL,
  `x` DOUBLE NULL,
  `y` DOUBLE NULL,
  `iff` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_kokpit_biblioteka_migawki_kontakty_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `kokpit_nawigacja` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `nastawy__auto` TINYINT(1) NULL,
  `nastawy__uklad` TINYINT(1) NULL,
  `nastawy__bliska` TINYINT(1) NULL,
  `nastawy__wrogowie` TINYINT(1) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_kokpit_nawigacja_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `kokpit_nawigacja_etapy` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `kod` VARCHAR(255) NULL,
  `rodzaj` VARCHAR(255) NULL,
  `nazwa` VARCHAR(255) NULL,
  `cel_id` BIGINT NULL,
  `wariant` VARCHAR(255) NULL,
  `lokacja_id` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_kokpit_nawigacja_etapy_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `kokpit_nawigacja_wykonane` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `t` BIGINT NULL,
  `opis` VARCHAR(255) NULL,
  `rodzaj` VARCHAR(255) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_kokpit_nawigacja_wykonane_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `kokpit_maszynownia` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `nastawy__strefa` VARCHAR(255) NULL,
  `nastawy__rezerwa` BIGINT NULL,
  `nastawy__ostrzegaj` TINYINT(1) NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_kokpit_maszynownia_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `kokpit_uzbrojenie` (
  `_rodzic` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  `_klucz` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `_nr` INT NOT NULL DEFAULT 0,
  `kto` VARCHAR(255) NULL,
  `rakiety__0` BIGINT NULL,
  `rakiety__1` BIGINT NULL,
  `nastawy__cel` VARCHAR(255) NULL,
  `nastawy__tryb` VARCHAR(255) NULL,
  `nastawy__grupa` VARCHAR(255) NULL,
  `nastawy__uzbrojone` TINYINT(1) NULL,
  `nastawy__sync__iff` TINYINT(1) NULL,
  `nastawy__sync__radar` TINYINT(1) NULL,
  `nastawy__sync__oslony` TINYINT(1) NULL,
  `nastawy__grupy__jon__wl` TINYINT(1) NULL,
  `nastawy__grupy__jon__hz` BIGINT NULL,
  `nastawy__grupy__jon__stozek` BIGINT NULL,
  `nastawy__grupy__dziob__wl` TINYINT(1) NULL,
  `nastawy__grupy__dziob__hz` BIGINT NULL,
  `nastawy__grupy__dziob__stozek` BIGINT NULL,
  `nastawy__grupy__wiez_d__wl` TINYINT(1) NULL,
  `nastawy__grupy__wiez_d__hz` BIGINT NULL,
  `nastawy__grupy__wiez_d__stozek` BIGINT NULL,
  `nastawy__grupy__wiez_g__wl` TINYINT(1) NULL,
  `nastawy__grupy__wiez_g__hz` BIGINT NULL,
  `nastawy__grupy__wiez_g__stozek` BIGINT NULL,
  `nastawy__grupy__rakiety__wl` TINYINT(1) NULL,
  `nastawy__grupy__rakiety__hz` BIGINT NULL,
  `nastawy__grupy__rakiety__stozek` BIGINT NULL,
  PRIMARY KEY (`_rodzic`, `_klucz`),
  KEY `ix_kokpit_uzbrojenie_nr` (`_rodzic`, `_nr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v145-dane-bez-json', 'Dane aplikacji w tabelach zamiast dokumentów JSON w datapad_dane')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
