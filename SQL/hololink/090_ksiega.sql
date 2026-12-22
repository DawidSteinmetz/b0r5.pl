-- 090 · Economy 2.0 E2: księga bankowa (źródło: api/migracje/170_ksiega.sql).
-- Gdzie: hololink i hololink_i1, po 088. Ponowne wykonanie bezpieczne.
-- Economy 2.0, etap E2: księga bankowa (docs/economy2/04_finanse_polityka.md, rozdz. 3 i 4; api/ksiega.php).
-- Samo wykonanie tego pliku niczego nie przełącza: bank działa po staremu, dopóki MG nie kliknie „Otwórz księgę”
-- (panel MG → Gospodarka → Księga). Wtedy salda, kredyty, dochody stałe i odbiorcy przechodzą do tych tabel.
--   ksiega_rachunki: rachunki graczy, firm, NPC oraz techniczne rachunki świata (druga strona emisji pieniądza).
--     Linia kredytowa leży przy rachunku, bo zmienia się zawsze razem z saldem i pod tą samą blokadą.
--   ksiega_operacje + ksiega_pozycje: podwójny zapis. Suma pozycji każdej operacji = 0, klucz op nie może się powtórzyć.
--   ksiega_zaleglosci: koszty, na które zabrakło salda i kredytu. Saldo nigdy nie schodzi poniżej zera.
--   ksiega_salda_okresu: stare operacje zsumowane w okresy (tabele nie rosną bez końca).
--   ksiega_dochody_stale, ksiega_odbiorcy: to, co dawniej leżało obok sald w dokumencie banku.
-- Ponowne wykonanie bezpieczne.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ksiega_rachunki (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  podmiot_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL,
  podmiot_id VARCHAR(40) NOT NULL,
  rodzaj ENUM('glowny','techniczny') NOT NULL DEFAULT 'glowny',
  numer CHAR(14) NOT NULL COMMENT 'NNNN-NNNN-NNNN',
  saldo BIGINT NOT NULL DEFAULT 0 COMMENT 'techniczny: zawsze 0, stan liczy się z pozycji',
  zalegle BIGINT NOT NULL DEFAULT 0 COMMENT 'suma otwartych zaległości',
  kredyt_limit BIGINT NULL COMMENT 'NULL = rachunek nie ma linii kredytowej',
  kredyt_limit_s BIGINT NOT NULL DEFAULT 0 COMMENT 'kiedy ostatnio policzono limit (czas świata)',
  kredyt_uzyto BIGINT NOT NULL DEFAULT 0,
  odsetki_narosle DECIMAL(20,6) NOT NULL DEFAULT 0 COMMENT 'naliczone, jeszcze nie pobrane; ułamki zostają tutaj',
  odsetki_do_s BIGINT NOT NULL DEFAULT 0 COMMENT 'odsetki naliczone do tej chwili świata',
  zalozono_s BIGINT NOT NULL,
  UNIQUE KEY uq_ksiega_rachunki_podmiot (podmiot_rodzaj, podmiot_id),
  UNIQUE KEY uq_ksiega_rachunki_numer (numer),
  CONSTRAINT ck_ksiega_saldo CHECK (saldo >= 0),
  CONSTRAINT ck_ksiega_kredyt CHECK (kredyt_uzyto >= 0 AND zalegle >= 0),
  CONSTRAINT fk_ksiega_rachunki_podmiot FOREIGN KEY (podmiot_rodzaj, podmiot_id) REFERENCES gosp_podmioty (rodzaj, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Rachunki techniczne świata: rynki, gospodarka tła, Bank Galaktyczny, korekty MG, gotówka.
INSERT IGNORE INTO ksiega_rachunki (podmiot_rodzaj, podmiot_id, rodzaj, numer, zalozono_s) VALUES
  ('swiat', 'rynek', 'techniczny', '0000-0000-0001', 0),
  ('swiat', 'tlo', 'techniczny', '0000-0000-0002', 0),
  ('swiat', 'bank', 'techniczny', '0000-0000-0003', 0),
  ('swiat', 'mg', 'techniczny', '0000-0000-0004', 0),
  ('swiat', 'gotowka', 'techniczny', '0000-0000-0005', 0);

CREATE TABLE IF NOT EXISTS ksiega_operacje (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  op VARCHAR(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'klucz idempotencji',
  rodzaj VARCHAR(24) NOT NULL COMMENT 'przelew, uslugi, sprzedaz, utrzymanie, kredyt, splata, odsetki, dochod, korekta, otwarcie, npc…',
  tytul VARCHAR(200) NOT NULL DEFAULT '',
  strona VARCHAR(120) NOT NULL DEFAULT '' COMMENT 'nazwa drugiej strony, gdy jest nią rachunek techniczny',
  czas_s BIGINT NOT NULL COMMENT 'czas świata (operacja zbiorcza: ostatnie dopisanie)',
  real_s BIGINT NOT NULL COMMENT 'czas realny, podaje serwer PHP',
  masowa TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = kursy i koszty floty: krótsze przechowywanie',
  wpisow INT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'ile rozliczeń zebrano w tej operacji',
  autor_id VARCHAR(40) NULL COMMENT 'konto, które zleciło; NULL = serwer',
  zrodlo VARCHAR(48) NOT NULL DEFAULT '' COMMENT 'akcja API albo krok crona',
  UNIQUE KEY uq_ksiega_operacje_op (op),
  KEY ix_ksiega_operacje_wiek (masowa, real_s)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ksiega_pozycje (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  operacja_id BIGINT UNSIGNED NOT NULL,
  rachunek_id BIGINT UNSIGNED NOT NULL,
  kwota BIGINT NOT NULL COMMENT '+ wpływ, − wypływ',
  czas_s BIGINT NOT NULL COMMENT 'kopia z operacji: wyciąg bez sortowania całej tabeli',
  rodzaj VARCHAR(24) NOT NULL COMMENT 'kopia z operacji: bilans bez łączenia',
  UNIQUE KEY uq_ksiega_pozycje_op_rach (operacja_id, rachunek_id),
  KEY ix_ksiega_pozycje_rach_czas (rachunek_id, czas_s, id),
  CONSTRAINT fk_ksiega_pozycje_op FOREIGN KEY (operacja_id) REFERENCES ksiega_operacje (id),
  CONSTRAINT fk_ksiega_pozycje_rach FOREIGN KEY (rachunek_id) REFERENCES ksiega_rachunki (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ksiega_zaleglosci (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  rachunek_id BIGINT UNSIGNED NOT NULL COMMENT 'dłużnik',
  wierzyciel_id BIGINT UNSIGNED NOT NULL,
  okres_s BIGINT NOT NULL COMMENT 'początek okresu: niedopłaty tego samego rodzaju z jednego okresu to jeden wiersz',
  strona VARCHAR(120) NOT NULL DEFAULT '',
  kwota BIGINT NOT NULL,
  splacono BIGINT NOT NULL DEFAULT 0,
  powstala_s BIGINT NOT NULL,
  status ENUM('otwarta','splacona','umorzona') NOT NULL DEFAULT 'otwarta',
  UNIQUE KEY uq_ksiega_zaleglosci (rachunek_id, wierzyciel_id, okres_s, strona),
  KEY ix_ksiega_zaleglosci_otwarte (rachunek_id, status, powstala_s),
  CONSTRAINT fk_ksiega_zaleglosci_rach FOREIGN KEY (rachunek_id) REFERENCES ksiega_rachunki (id),
  CONSTRAINT fk_ksiega_zaleglosci_wierz FOREIGN KEY (wierzyciel_id) REFERENCES ksiega_rachunki (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ksiega_salda_okresu (
  rachunek_id BIGINT UNSIGNED NOT NULL,
  okres_od_s BIGINT NOT NULL,
  okres_do_s BIGINT NOT NULL,
  rodzaj VARCHAR(24) NOT NULL,
  wplywy BIGINT NOT NULL DEFAULT 0,
  wyplywy BIGINT NOT NULL DEFAULT 0 COMMENT 'kwota dodatnia',
  pozycji INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (rachunek_id, okres_od_s, rodzaj),
  CONSTRAINT fk_ksiega_salda_okresu_rach FOREIGN KEY (rachunek_id) REFERENCES ksiega_rachunki (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ksiega_dochody_stale (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  rachunek_id BIGINT UNSIGNED NOT NULL,
  kwota BIGINT NOT NULL COMMENT 'ujemna = stała opłata',
  dzien TINYINT UNSIGNED NOT NULL COMMENT 'dzień miesiąca 1–28',
  zrodlo VARCHAR(80) NOT NULL DEFAULT '',
  tytul VARCHAR(140) NOT NULL DEFAULT '',
  nastepna_s BIGINT NOT NULL COMMENT 'najbliższa niewypłacona wypłata (czas świata)',
  KEY ix_ksiega_dochody_termin (nastepna_s),
  CONSTRAINT fk_ksiega_dochody_rach FOREIGN KEY (rachunek_id) REFERENCES ksiega_rachunki (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ksiega_odbiorcy (
  rachunek_id BIGINT UNSIGNED NOT NULL COMMENT 'czyja lista',
  numer CHAR(14) NOT NULL,
  nazwa VARCHAR(60) NOT NULL DEFAULT '',
  PRIMARY KEY (rachunek_id, numer),
  CONSTRAINT fk_ksiega_odbiorcy_rach FOREIGN KEY (rachunek_id) REFERENCES ksiega_rachunki (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO gosp_oplaty_slownik (klucz, wartosc, jednostka, opis) VALUES
  ('ksiega_wl', 0, '0 albo 1', 'czy bank działa na księdze; ustawia „Otwórz księgę” w panelu MG, 0 = powrót do dawnego banku');

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v170-ksiega', 'Economy 2.0 E2: księga bankowa (rachunki, operacje, pozycje, zaległości, dochody stałe, odbiorcy)')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
