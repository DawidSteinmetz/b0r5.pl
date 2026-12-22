-- 088 · Economy 2.0 E1: fundamenty gospodarki (źródło: api/migracje/168_gosp_fundament.sql).
-- Gdzie: hololink i hololink_i1. Ponowne wykonanie bezpieczne.
-- Economy 2.0, etap E1: fundamenty gospodarki (docs/economy2/05_architektura_wdrozenie.md, rozdz. 33.2 i 36; api/gosp_rdzen.php).
--   gosp_podmioty: kto jest kim w gospodarce świata. Klucz to para (rodzaj, id); gracz ma tu ID konta, firma id z dokumentu
--     firmy. Nazwa służy tylko do wyświetlania, nigdy do łączenia. Wiersze graczy i firm zakłada serwer przy pierwszej czynności.
--   swiat_kroki: znak życia crona i kroków świata (kiedy ostatnio, ile trwało, z jakim wynikiem).
--   gosp_rozliczenie: jeden wiersz. Do jakiej chwili świata gospodarka jest rozliczona; zarazem blokada nr 0 rozliczeń.
--     0 = jeszcze nigdy: pierwszy przebieg ustawia chwilę sam (czas świata zna serwer, nie ten plik).
--   gosp_interwencje_mg: rejestr działań MG w gospodarce, tylko dopisywany.
--   gosp_oplaty_slownik: wartości do strojenia bez wdrożenia. Ponowne wykonanie nie nadpisuje wartości zmienionych przez MG.
-- Ponowne wykonanie bezpieczne.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_podmioty (
  rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL,
  id VARCHAR(40) NOT NULL COMMENT 'gracz: ID konta; firma: id z dokumentu firmy; npc: stały kod',
  nazwa VARCHAR(160) NOT NULL COMMENT 'tylko do wyświetlania, nigdy do łączenia',
  status ENUM('aktywny','zawieszony','zlikwidowany') NOT NULL DEFAULT 'aktywny',
  utworzono_s BIGINT NOT NULL COMMENT 'czas świata; 0 = od początku świata',
  PRIMARY KEY (rodzaj, id),
  KEY ix_gosp_podmioty_nazwa (nazwa)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO gosp_podmioty (rodzaj, id, nazwa, utworzono_s) VALUES
  ('imperium', 'imperium', 'Imperium Galaktyczne', 0),
  ('swiat', 'swiat', 'Nikt (obiekty porzucone)', 0),
  ('swiat', 'rynek', 'Rynki planet', 0),
  ('swiat', 'tlo', 'Gospodarka tła', 0),
  ('swiat', 'bank', 'Bank Galaktyczny', 0),
  ('swiat', 'mg', 'Korekty MG', 0),
  ('swiat', 'gotowka', 'Gotówka w obiegu', 0);

CREATE TABLE IF NOT EXISTS swiat_kroki (
  klucz VARCHAR(40) NOT NULL PRIMARY KEY COMMENT 'cron:<krok>, pora:gosp (odczyt gracza), mg:gosp (polecenie MG)',
  ostatni_real_s BIGINT NOT NULL,
  ostatni_swiat_s BIGINT NOT NULL,
  trwal_ms INT UNSIGNED NOT NULL DEFAULT 0,
  wynik VARCHAR(200) NOT NULL DEFAULT '' COMMENT 'krótki opis albo treść błędu'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_rozliczenie (
  id TINYINT UNSIGNED NOT NULL DEFAULT 1 PRIMARY KEY,
  rynek_do_s BIGINT NOT NULL DEFAULT 0 COMMENT 'wszystkie zdarzenia gospodarki do tej chwili świata są rozliczone',
  zalegle_zdarzen INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'ile zostało przy ostatnim przebiegu (0 = na bieżąco)',
  przebieg_real_s BIGINT NOT NULL DEFAULT 0,
  CONSTRAINT ck_gosp_rozl_jeden CHECK (id = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO gosp_rozliczenie (id) VALUES (1);

CREATE TABLE IF NOT EXISTS gosp_interwencje_mg (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  mg_id VARCHAR(40) NOT NULL COMMENT 'ID konta MG',
  czas_s BIGINT NOT NULL COMMENT 'czas świata',
  czas_utc DATETIME NOT NULL COMMENT 'czas realny; podaje serwer PHP, bo w instancji NOW() to czas świata',
  akcja VARCHAR(48) NOT NULL,
  cel_rodzaj VARCHAR(24) NOT NULL,
  cel_id VARCHAR(64) NOT NULL,
  powod VARCHAR(500) NOT NULL,
  przed JSON NULL,
  po JSON NULL,
  op VARCHAR(96) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT 'klucz operacji księgi, jeśli były pieniądze',
  KEY ix_gosp_interwencje_cel (cel_rodzaj, cel_id, id),
  KEY ix_gosp_interwencje_mg (mg_id, id),
  KEY ix_gosp_interwencje_akcja (akcja, id),
  KEY ix_gosp_interwencje_czas (czas_s)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_oplaty_slownik (
  klucz VARCHAR(48) NOT NULL PRIMARY KEY,
  wartosc DECIMAL(20,6) NOT NULL,
  jednostka VARCHAR(24) NOT NULL DEFAULT '',
  opis VARCHAR(255) NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Wartości startowe do kalibracji (część 5, rozdz. 30.3; źródła w części 4). Czytają je dopiero kolejne etapy.
INSERT IGNORE INTO gosp_oplaty_slownik (klucz, wartosc, jednostka, opis) VALUES
  ('r_wyd', 0.5, 'udział', 'opłata wydobywcza: część ceny bazowej urobku dla skarbu Imperium'),
  ('udzial_max', 0.25, 'udział', 'najwyższy udział jednego właściciela w puli towaru na planecie'),
  ('obiekt_zwrot_dob', 120, 'doby', 'N: ile dób dochodu netto kosztuje obiekt kupowany od NPC'),
  ('obiekt_zbyt', 0.5, 'udział', 'u: jaka część nominalnej produkcji liczy się w cenie obiektu'),
  ('obiekt_odkup', 0.65, 'udział', 'cena odkupu obiektu przez NPC względem ceny zakupu'),
  ('placa_kr_doba', 150, 'kr/doba', 'płaca pracownika (planeta może mieć własną)'),
  ('f_postoju', 0.3, 'udział', 'płace postojowe przy zatrzymanym obiekcie'),
  ('taryfa_marza', 1.25, 'mnożnik', 'marża węzła energii nad kosztem paliwa'),
  ('stawka_portowa_proc', 0.004, 'udział', 'opłata portowa od wartości ładunku za przeładunek'),
  ('stawka_portowa_min_t', 0.05, 'kr/t', 'najniższa opłata portowa'),
  ('kredyt_stopa', 0.04, 'na rok', 'oprocentowanie linii kredytowej na rok świata'),
  ('limit_kredytu_min', 1000000, 'kr', 'najniższy limit linii kredytowej'),
  ('limit_kredytu_wsp', 0.5, 'udział', 'część wyceny majątku doliczana do limitu'),
  ('limit_kredytu_max', 50000000, 'kr', 'najwyższy limit linii kredytowej'),
  ('limit_kredytu_spadek', 0.1, 'na dobę', 'o ile najwyżej limit może spaść w ciągu doby'),
  ('windykacja_ostrzezenie_dob', 7, 'doby', 'etap 1: zapas środków krótszy niż tyle dób kosztów'),
  ('windykacja_stopa_mnoznik', 2, 'mnożnik', 'etap 2: oprocentowanie zaległości względem kredytu'),
  ('windykacja_ograniczenie_dob', 3, 'doby', 'etap 3: moc obiektów 50% po tylu dobach zaległości'),
  ('windykacja_zatrzymanie_dob', 10, 'doby', 'etap 4: moc obiektów 0 po tylu dobach zaległości'),
  ('windykacja_zajecie_dob', 30, 'doby', 'etap 5: zajęcie majątku po tylu dobach zaległości'),
  ('windykacja_zajecie_real_h', 24, 'h realne', 'etap 5: najmniej tyle czasu realnego od wejścia w etap 4'),
  ('npc_kasa_pulap_dob', 60, 'doby', 'pułap kasy NPC: tyle dobowych dochodów, nadwyżka wraca do tła'),
  ('skarb_prog_kr', 500000000, 'kr', 'próg skarbu Imperium, nadwyżka wraca do tła'),
  ('isb_kontrola_p0', 0.02, 'szansa', 'podstawowa szansa kontroli ładunku przy rozładunku');

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v168-gosp-fundament', 'Economy 2.0 E1: podmioty gospodarcze, rozliczenie świata, kroki świata, rejestr działań MG, słownik opłat')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
