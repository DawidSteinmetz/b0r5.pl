-- 092 · Economy 2.0 E5: zakłady graczy (źródło: api/migracje/172_zaklady.sql).
-- Gdzie: hololink i hololink_i1, po 091. Ponowne wykonanie bezpieczne.
-- Economy 2.0, etap E5: obiekty gospodarcze graczy (docs/economy2/02_obiekty_towary.md; api/zaklady.php).
--   gosp_profile: rodzaje obiektów. Wartości dotyczą obiektu typowego (wielkość 1) na poziomie 1; mniejszy płaci proporcjonalnie mniej.
--   gosp_receptury, gosp_receptury_towary: z czego i co powstaje, w tonach na 1 t głównego wyrobu.
--   gosp_wylanianie: jaki obiekt stoi za produkcją towaru na planecie i ile typowo daje na dobę (ok. 300 000 kr po cenie bazowej).
--   gosp_zaklady: obiekty, które ktoś kiedyś kupił. Oferta NPC nie ma wierszy, serwer liczy ją z ziarna i z gosp_rynek.
--   gosp_stany: magazyn obiektu; strefa 'we' (surowce), 'wy' (wyroby), 'bud' (materiały budowy).
--   gosp_energia: zapas paliwa elektrowni planety. Wiersz powstaje przy pierwszym obiekcie gracza.
--   gosp_zaklady_dni: wyniki obiektu zbiorczo w oknach czasu. gosp_zaklady_historia: zakup, sprzedaż, zajęcie, wyczerpanie.
-- Same nowe tabele. Po 171. Ponowne wykonanie bezpieczne.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_profile (
  kod VARCHAR(30) NOT NULL PRIMARY KEY,
  nazwa VARCHAR(80) NOT NULL,
  nazwa_obiektu VARCHAR(40) NOT NULL COMMENT 'pierwszy człon nazwy, np. Kopalnia',
  wydobycie TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = pracuje na złożu',
  we_dob DECIMAL(6,2) NOT NULL DEFAULT 0 COMMENT 'magazyn surowców: na ile dób pracy',
  wy_dob DECIMAL(6,2) NOT NULL DEFAULT 0 COMMENT 'magazyn wyrobów: ile dób produkcji mieści',
  personel INT UNSIGNED NOT NULL,
  utrzymanie_kr INT UNSIGNED NOT NULL COMMENT 'na dobę świata',
  energia_mw DECIMAL(8,2) NOT NULL,
  budowa_kr BIGINT UNSIGNED NOT NULL,
  budowa_dob SMALLINT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO gosp_profile (kod, nazwa, nazwa_obiektu, wydobycie, we_dob, wy_dob, personel, utrzymanie_kr, energia_mw, budowa_kr, budowa_dob) VALUES
  ('kopalnia', 'kopalnia', 'Kopalnia', 1, 0, 4, 120, 12000, 15, 8000000, 20),
  ('wydobycie_gazu', 'wydobycie gazu i cieczy', 'Szyb', 1, 0, 4, 80, 15000, 18, 8000000, 20),
  ('huta', 'huta', 'Huta', 0, 5, 4, 140, 18000, 40, 9000000, 25),
  ('fabryka', 'fabryka', 'Fabryka', 0, 5, 4, 200, 18000, 20, 9000000, 25),
  ('przetwornia', 'rafineria', 'Rafineria', 0, 5, 4, 90, 16000, 30, 8000000, 20),
  ('elektrownia', 'elektrownia', 'Elektrownia', 0, 10, 0, 40, 6000, 0, 2500000, 15);

CREATE TABLE IF NOT EXISTS gosp_receptury (
  kod VARCHAR(40) NOT NULL PRIMARY KEY,
  nazwa VARCHAR(120) NOT NULL,
  profil VARCHAR(30) NOT NULL,
  wyrob VARCHAR(40) NOT NULL,
  typowa_t_doba DOUBLE NOT NULL COMMENT 'produkcja wyrobu w obiekcie typowym na poziomie 1',
  technologia VARCHAR(40) NULL COMMENT 'NULL = dla każdego',
  KEY ix_gosp_receptury_profil (profil)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_receptury_towary (
  receptura VARCHAR(40) NOT NULL,
  rola ENUM('we','wy') NOT NULL COMMENT 'we: surowiec, wy: produkt uboczny',
  towar VARCHAR(40) NOT NULL,
  na_tone DOUBLE NOT NULL COMMENT 't na 1 t wyrobu, ze stratami',
  PRIMARY KEY (receptura, rola, towar)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO gosp_receptury (kod, nazwa, profil, wyrob, typowa_t_doba, technologia) VALUES
  ('durastal_z_rudy', 'Durastal z rudy', 'huta', 'durastal', 720, NULL),
  ('durastal_ze_zlomu', 'Durastal ze złomu', 'huta', 'durastal', 560, NULL),
  ('czesci_maszyn', 'Części maszyn', 'fabryka', 'czesci_maszyn', 190, NULL),
  ('komponenty_stoczniowe', 'Komponenty stoczniowe', 'fabryka', 'komponenty_stoczniowe', 48, NULL),
  ('paliwo_reaktorowe', 'Paliwo z surowca', 'przetwornia', 'paliwo', 500, NULL);
INSERT IGNORE INTO gosp_receptury_towary (receptura, rola, towar, na_tone) VALUES
  ('durastal_z_rudy', 'we', 'ruda_zelaza', 1.736), ('durastal_z_rudy', 'we', 'wegiel', 0.694), ('durastal_z_rudy', 'wy', 'zlom_przemyslowy', 0.05),
  ('durastal_ze_zlomu', 'we', 'zlom_przemyslowy', 1.224), ('durastal_ze_zlomu', 'we', 'wegiel', 0.306),
  ('czesci_maszyn', 'we', 'durastal', 1.1), ('czesci_maszyn', 'we', 'elektronika', 0.02), ('czesci_maszyn', 'wy', 'zlom_przemyslowy', 0.08),
  ('komponenty_stoczniowe', 'we', 'durastal', 2.062), ('komponenty_stoczniowe', 'we', 'elektronika', 0.137), ('komponenty_stoczniowe', 'we', 'czesci_maszyn', 0.206),
  ('paliwo_reaktorowe', 'we', 'surowiec_paliwowy', 1.3);

CREATE TABLE IF NOT EXISTS gosp_wylanianie (
  towar VARCHAR(40) NOT NULL PRIMARY KEY COMMENT 'kod towaru albo energia (elektrownie)',
  profil VARCHAR(30) NOT NULL,
  receptura VARCHAR(40) NULL COMMENT 'NULL = wydobycie',
  typowa_doba DOUBLE NOT NULL COMMENT 't na dobę; elektrownia: MW'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO gosp_wylanianie (towar, profil, receptura, typowa_doba)
  SELECT kod, IF(kod IN ('tibanna', 'woda_lod', 'surowiec_paliwowy'), 'wydobycie_gazu', 'kopalnia'), NULL, ROUND(300000 / cena_bazowa_kr_t, 1)
  FROM gosp_towary WHERE cena_bazowa_kr_t > 0 AND kod IN ('ruda_zelaza', 'wegiel', 'lommit', 'karwanium', 'meleenium', 'zersium', 'neutronium', 'metale_rzadkie', 'bronzium',
    'mineraly_hiperpaliwowe', 'tibanna', 'woda_lod', 'surowiec_paliwowy');
INSERT IGNORE INTO gosp_wylanianie (towar, profil, receptura, typowa_doba) VALUES
  ('durastal', 'huta', 'durastal_z_rudy', 720),
  ('czesci_maszyn', 'fabryka', 'czesci_maszyn', 190),
  ('komponenty_stoczniowe', 'fabryka', 'komponenty_stoczniowe', 48),
  ('paliwo', 'przetwornia', 'paliwo_reaktorowe', 500),
  ('energia', 'elektrownia', NULL, 200);

CREATE TABLE IF NOT EXISTS gosp_zaklady (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  klucz VARCHAR(80) NOT NULL COMMENT 'planeta_id:towar:miejsce:pokolenie; zbudowany od zera: b:znacznik',
  planeta_id INT UNSIGNED NOT NULL,
  planeta VARCHAR(160) NOT NULL,
  towar VARCHAR(40) NOT NULL COMMENT 'główny wyrób albo energia',
  profil VARCHAR(30) NOT NULL,
  receptura VARCHAR(40) NULL,
  nazwa VARCHAR(120) NOT NULL,
  firma_id VARCHAR(40) NULL COMMENT 'NULL = NPC',
  status ENUM('budowa','czynny','wyczerpany','npc','porzucony') NOT NULL DEFAULT 'czynny',
  wielkosc DOUBLE NOT NULL COMMENT '1 = obiekt typowy',
  udzial DOUBLE NOT NULL DEFAULT 0 COMMENT 'część produkcji planety odjęta od tła',
  udzial_do_s BIGINT NULL COMMENT 'od tej chwili udział przejmuje następne złoże',
  poziom TINYINT UNSIGNED NOT NULL DEFAULT 1,
  jakosc DOUBLE NOT NULL DEFAULT 1,
  moc TINYINT UNSIGNED NOT NULL DEFAULT 100 COMMENT 'ustawia gracz, %',
  moc_limit TINYINT UNSIGNED NOT NULL DEFAULT 100 COMMENT 'ustawia MG, %',
  zasob0_t DOUBLE NULL, zasob_t DOUBLE NULL COMMENT 'złoże; NULL = nie dotyczy',
  auto_sprzedaz TINYINT(1) NOT NULL DEFAULT 1,
  auto_npc TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'nadwyżkę sprzedaje NPC, taniej',
  auto_zakup TINYINT(1) NOT NULL DEFAULT 1,
  zakup_npc TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'braki dokupuje od NPC, drożej',
  cena_min_kr DOUBLE NULL COMMENT 'nie sprzedawaj taniej',
  cena_zakupu BIGINT NOT NULL DEFAULT 0 COMMENT 'cena nietkniętego obiektu w chwili zakupu',
  kupiono_s BIGINT NOT NULL DEFAULT 0,
  stan_opis VARCHAR(40) NOT NULL DEFAULT '' COMMENT 'co hamowało obiekt w ostatnim rozliczeniu',
  UNIQUE KEY uq_gosp_zaklady_klucz (klucz),
  KEY ix_gosp_zaklady_firma (firma_id),
  KEY ix_gosp_zaklady_planeta (planeta, towar)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_stany (
  zaklad_id INT UNSIGNED NOT NULL,
  strefa ENUM('we','wy','bud') NOT NULL,
  towar VARCHAR(40) NOT NULL,
  ilosc_t DOUBLE NOT NULL,
  PRIMARY KEY (zaklad_id, strefa, towar),
  CONSTRAINT fk_gosp_stany_zaklad FOREIGN KEY (zaklad_id) REFERENCES gosp_zaklady (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_energia (
  planeta_id INT UNSIGNED NOT NULL PRIMARY KEY,
  planeta VARCHAR(160) NOT NULL,
  zapas_dob DOUBLE NOT NULL DEFAULT 30 COMMENT 'zapas paliwa elektrowni, w dobach zwykłego zużycia',
  moc_mnoznik DECIMAL(5,3) NOT NULL DEFAULT 1 COMMENT 'ustawia MG',
  zasilanie DOUBLE NOT NULL DEFAULT 1 COMMENT 'ostatnio: ile prądu dostał przemysł, 0–1',
  stan_s BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_zaklady_dni (
  zaklad_id INT UNSIGNED NOT NULL,
  okno_s BIGINT NOT NULL,
  czas_s BIGINT NOT NULL DEFAULT 0 COMMENT 'ile sekund świata obejmuje wiersz',
  produkcja_t DOUBLE NOT NULL DEFAULT 0,
  sprzedaz_t DOUBLE NOT NULL DEFAULT 0,
  przychod_kr DOUBLE NOT NULL DEFAULT 0,
  surowce_kr DOUBLE NOT NULL DEFAULT 0,
  oplata_kr DOUBLE NOT NULL DEFAULT 0,
  utrzymanie_kr DOUBLE NOT NULL DEFAULT 0 COMMENT 'konserwacja, płace, energia',
  PRIMARY KEY (zaklad_id, okno_s),
  CONSTRAINT fk_gosp_zaklady_dni FOREIGN KEY (zaklad_id) REFERENCES gosp_zaklady (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_zaklady_windykacja (
  firma_id VARCHAR(40) NOT NULL PRIMARY KEY,
  zatrzymano_real_s BIGINT NOT NULL COMMENT 'od kiedy (czas realny) zakłady stoją z powodu długu',
  odroczono_do_s BIGINT NOT NULL DEFAULT 0 COMMENT 'MG: do tej chwili świata bez ograniczeń i zajęcia'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_zaklady_historia (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  zaklad_id INT UNSIGNED NOT NULL,
  czas_s BIGINT NOT NULL,
  zdarzenie VARCHAR(24) NOT NULL,
  opis VARCHAR(300) NOT NULL DEFAULT '',
  kwota BIGINT NOT NULL DEFAULT 0,
  firma_id VARCHAR(40) NULL,
  konto_id VARCHAR(40) NULL COMMENT 'kto wydał polecenie; NULL = serwer',
  KEY ix_gosp_zaklady_historia (zaklad_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO gosp_oplaty_slownik (klucz, wartosc, jednostka, opis) VALUES
  ('energia_taryfa', 37.5, 'kr/MWh', 'cena prądu dla zakładów i dochód elektrowni graczy'),
  ('zaklad_zbyt', 0.85, 'udział', 'jaką część produkcji liczy się do ceny zakładu (część 4, 6.5: u)'),
  ('energia_mw_na_pkb', 50000, 'kr', 'na tyle PKB doby przypada 1 MW potrzeby planety'),
  ('zaklady_na_liscie', 24, 'sztuk', 'najwięcej obiektów jednego towaru w ofercie planety');

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v172-zaklady', 'Economy 2.0 E5: obiekty graczy (kopalnie, huty, fabryki, rafinerie, elektrownie), magazyny, złoża, energia, koszty')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
