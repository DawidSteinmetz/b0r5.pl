-- 093 · Economy 2.0 E6: rozwój zakładów (źródło: api/migracje/173_zaklady_rozwoj.sql).
-- Gdzie: hololink i hololink_i1, po 092. Ponowne wykonanie bezpieczne.
-- Economy 2.0, etap E6: rozwój zakładów (docs/economy2/02_obiekty_towary.md, rozdz. 6.5, 7 i 10; api/zaklady.php).
--   gosp_kolejka: co zakład ma wytwarzać i w jakiej kolejności. Pusta kolejka = receptura z gosp_zaklady, bez końca.
--   gosp_budowy: trwająca budowa, podniesienie poziomu albo montaż ulepszenia; najwyżej jedna na zakład.
--   gosp_budowy_materialy: ile czego trzeba. Zebrane leży w gosp_stany, strefa 'bud'.
--   gosp_technologie, gosp_technologie_firm: nadaje MG. Receptura albo ulepszenie bez technologii jest dla każdego.
--   gosp_ulepszenia, gosp_zaklady_ulepszenia: słownik i zamontowane. Liczby to mnożniki.
-- Same nowe tabele. Po 172. Ponowne wykonanie bezpieczne.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_kolejka (
  zaklad_id INT UNSIGNED NOT NULL,
  poz TINYINT UNSIGNED NOT NULL,
  receptura VARCHAR(40) NOT NULL,
  ilosc_t DOUBLE NULL COMMENT 'NULL = bez końca',
  zostalo_t DOUBLE NULL,
  PRIMARY KEY (zaklad_id, poz),
  CONSTRAINT fk_gosp_kolejka_zaklad FOREIGN KEY (zaklad_id) REFERENCES gosp_zaklady (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_budowy (
  zaklad_id INT UNSIGNED NOT NULL PRIMARY KEY,
  rodzaj ENUM('nowy','poziom','ulepszenie') NOT NULL,
  kod VARCHAR(40) NOT NULL DEFAULT '' COMMENT 'kod ulepszenia',
  gotowka_kr BIGINT NOT NULL COMMENT 'zapłacone z góry',
  wartosc_kr BIGINT NOT NULL COMMENT 'o tyle wzrośnie cena zakładu',
  doby DECIMAL(6,1) NOT NULL,
  zlecono_s BIGINT NOT NULL,
  koniec_s BIGINT NULL COMMENT 'NULL = czeka na materiały',
  CONSTRAINT fk_gosp_budowy_zaklad FOREIGN KEY (zaklad_id) REFERENCES gosp_zaklady (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_budowy_materialy (
  zaklad_id INT UNSIGNED NOT NULL,
  towar VARCHAR(40) NOT NULL,
  potrzeba_t DOUBLE NOT NULL,
  PRIMARY KEY (zaklad_id, towar),
  CONSTRAINT fk_gosp_budowy_mat FOREIGN KEY (zaklad_id) REFERENCES gosp_budowy (zaklad_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_technologie (
  kod VARCHAR(40) NOT NULL PRIMARY KEY,
  nazwa VARCHAR(120) NOT NULL,
  opis VARCHAR(300) NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO gosp_technologie (kod, nazwa, opis) VALUES
  ('wiercenie_glebokie', 'Wiercenie głębokie', 'Pozwala montować głowice głębinowe w kopalniach i szybach.'),
  ('hutnictwo_prozniowe', 'Hutnictwo próżniowe', 'Pozwala montować piece próżniowe w hutach.');

CREATE TABLE IF NOT EXISTS gosp_technologie_firm (
  firma_id VARCHAR(40) NOT NULL,
  technologia VARCHAR(40) NOT NULL,
  nadano_s BIGINT NOT NULL,
  PRIMARY KEY (firma_id, technologia)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_ulepszenia (
  kod VARCHAR(40) NOT NULL PRIMARY KEY,
  nazwa VARCHAR(80) NOT NULL,
  opis VARCHAR(200) NOT NULL,
  profile VARCHAR(160) NOT NULL DEFAULT '' COMMENT 'po przecinku; puste = każdy',
  wydajnosc DECIMAL(5,3) NOT NULL DEFAULT 1,
  personel DECIMAL(5,3) NOT NULL DEFAULT 1,
  energia DECIMAL(5,3) NOT NULL DEFAULT 1,
  strata DECIMAL(5,3) NOT NULL DEFAULT 1 COMMENT 'zużycie surowców',
  pojemnosc DECIMAL(5,3) NOT NULL DEFAULT 1,
  cena_wsp DECIMAL(5,3) NOT NULL COMMENT 'część kosztu budowy zakładu',
  doby DECIMAL(6,1) NOT NULL,
  technologia VARCHAR(40) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO gosp_ulepszenia (kod, nazwa, opis, profile, wydajnosc, personel, energia, strata, pojemnosc, cena_wsp, doby, technologia) VALUES
  ('automatyka', 'Automatyka', 'Załoga mniejsza o 30%', '', 1, 0.7, 1, 1, 1, 0.12, 8, NULL),
  ('odzysk_energii', 'Odzysk energii', 'Pobór prądu mniejszy o 25%', 'kopalnia,wydobycie_gazu,huta,fabryka,przetwornia', 1, 1, 0.75, 1, 1, 0.10, 6, NULL),
  ('wieksze_magazyny', 'Większe magazyny', 'Magazyny dwa razy większe', '', 1, 1, 1, 1, 2, 0.08, 6, NULL),
  ('glowice_glebinowe', 'Głowice głębinowe', 'Wydobycie większe o 15%', 'kopalnia,wydobycie_gazu', 1.15, 1, 1, 1, 1, 0.20, 10, 'wiercenie_glebokie'),
  ('piece_prozniowe', 'Piece próżniowe', 'Zużycie surowców mniejsze o 8%', 'huta', 1, 1, 1, 0.92, 1, 0.25, 12, 'hutnictwo_prozniowe');

INSERT IGNORE INTO gosp_oplaty_slownik (klucz, wartosc, jednostka, opis) VALUES
  ('budowa_nowa', 1.25, 'mnożnik', 'budowa od zera kosztuje tyle razy cenę takiego samego zakładu z rynku'),
  ('budowa_gotowka', 0.6, 'udział', 'jaką część budowy płaci się od razu; reszta to materiały'),
  ('poziom_koszt', 0.8, 'mnożnik', 'podniesienie poziomu: × koszt budowy × obecny poziom');

CREATE TABLE IF NOT EXISTS gosp_zaklady_ulepszenia (
  zaklad_id INT UNSIGNED NOT NULL,
  kod VARCHAR(40) NOT NULL,
  od_s BIGINT NOT NULL,
  PRIMARY KEY (zaklad_id, kod),
  CONSTRAINT fk_gosp_zaklady_ulepszenia FOREIGN KEY (zaklad_id) REFERENCES gosp_zaklady (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v173-zaklady-rozwoj', 'Economy 2.0 E6: kolejka produkcji, budowa zakładów, poziomy, ulepszenia i technologie')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
