-- 091 · Economy 2.0 E4: rynek planetarny (źródło: api/migracje/171_rynek_planety.sql).
-- Gdzie: hololink i hololink_i1, po 090. Ponowne wykonanie bezpieczne.
-- Economy 2.0, etap E4: rynek planetarny (docs/economy2/03_rynek_transport.md, rozdz. 3–7; api/rynek.php).
--   gosp_planety: ustawienia MG i budżet NPC planety. Wiersz powstaje przy pierwszej zmianie; brak wiersza = wartości domyślne.
--   gosp_rynek_stan: to, czego nie ma ttd_zapasy — cena referencyjna, zajęta chłonność skupu, limity NPC, liczniki obrotu.
--   gosp_rynek_korekty: mnożniki MG (cena, popyt, podaż, chłonność) dla planety i towaru, z terminem.
--   gosp_transakcje_rynku: zakupy i sprzedaż zakładów na rynku i u NPC, zbiorczo w oknach czasu.
-- Same nowe tabele: dawne zostają bez zmian. Ponowne wykonanie bezpieczne.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_planety (
  planeta_id INT UNSIGNED NOT NULL PRIMARY KEY,
  planeta VARCHAR(160) NOT NULL,
  bezpieczenstwo TINYINT UNSIGNED NULL COMMENT '1 bezprawie … 5 Jądro; NULL = według regionu',
  sytuacja ENUM('stabilna','napieta','kryzys','wojna','blokada') NOT NULL DEFAULT 'stabilna',
  rynek_otwarty TINYINT(1) NOT NULL DEFAULT 1 COMMENT '0 = zakłady nie kupują i nie sprzedają na miejscu',
  udzial_max DECIMAL(4,3) NULL COMMENT 'limit udziału jednego gracza w produkcji towaru; NULL = wartość ogólna',
  placa_kr_doba INT UNSIGNED NULL COMMENT 'NULL = wartość ogólna',
  npc_mnoznik DECIMAL(4,2) NOT NULL DEFAULT 1 COMMENT 'budżet NPC ostatniej szansy; 0 = NPC nie działają',
  npc_budzet_kr DECIMAL(16,2) NULL COMMENT 'stan w chwili npc_s; NULL = pełny',
  npc_s BIGINT NOT NULL DEFAULT 0,
  npc_skup_kr DECIMAL(20,2) NOT NULL DEFAULT 0 COMMENT 'licznik: NPC zapłacili zakładom',
  npc_dostawy_kr DECIMAL(20,2) NOT NULL DEFAULT 0 COMMENT 'licznik: zakłady zapłaciły NPC',
  zmieniono_s BIGINT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_gosp_planety_nazwa (planeta)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_rynek_stan (
  planeta VARCHAR(160) NOT NULL,
  towar VARCHAR(40) NOT NULL,
  cena_ref DECIMAL(16,4) NULL COMMENT 'średnia wykładnicza ceny, półokres 1 doba',
  ref_s BIGINT NOT NULL DEFAULT 0,
  skup_t DOUBLE NOT NULL DEFAULT 0 COMMENT 'zajęta chłonność rynku w chwili stan_s; maleje liniowo',
  npc_skup_t DOUBLE NOT NULL DEFAULT 0 COMMENT 'wykorzystany dobowy limit skupu NPC',
  npc_dost_t DOUBLE NOT NULL DEFAULT 0 COMMENT 'wykorzystany dobowy limit dostaw NPC',
  stan_s BIGINT NOT NULL DEFAULT 0,
  kupiono_t DOUBLE NOT NULL DEFAULT 0 COMMENT 'licznik: zakłady kupiły',
  sprzedano_t DOUBLE NOT NULL DEFAULT 0 COMMENT 'licznik: zakłady sprzedały',
  PRIMARY KEY (planeta, towar)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_rynek_korekty (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  planeta VARCHAR(160) NOT NULL DEFAULT '' COMMENT 'pusta = wszystkie',
  towar VARCHAR(40) NOT NULL DEFAULT '' COMMENT 'pusty = wszystkie',
  co ENUM('cena','popyt','podaz','chlonnosc') NOT NULL,
  mnoznik DECIMAL(6,3) NOT NULL,
  od_s BIGINT NOT NULL,
  do_s BIGINT NULL COMMENT 'NULL = do odwołania',
  powod VARCHAR(500) NOT NULL,
  mg_id VARCHAR(40) NOT NULL,
  KEY ix_gosp_korekty_do (do_s)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gosp_transakcje_rynku (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  okno_s BIGINT NOT NULL COMMENT 'początek okna, w którym wiersz zbiera transakcje',
  planeta VARCHAR(160) NOT NULL,
  towar VARCHAR(40) NOT NULL,
  strona ENUM('kupno','sprzedaz') NOT NULL COMMENT 'z punktu widzenia zakładu',
  kontrahent ENUM('rynek','npc') NOT NULL,
  zaklad_id INT UNSIGNED NOT NULL,
  ilosc_t DOUBLE NOT NULL,
  wartosc_kr DOUBLE NOT NULL,
  do_s BIGINT NOT NULL,
  UNIQUE KEY uq_gosp_transakcje (zaklad_id, towar, strona, kontrahent, okno_s),
  KEY ix_gosp_transakcje_planeta (planeta, do_s)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO gosp_oplaty_slownik (klucz, wartosc, jednostka, opis) VALUES
  ('wyd_losowe', 1, '0 albo 1', 'losowe wydarzenia gospodarcze na planetach (strajki, awarie, ożywienie)'),
  ('rynek_prowizja', 0.1, 'marży', 'różnica między ceną rynkową a ceną skupu i sprzedaży dla zakładów'),
  ('rynek_k_eksport', 0.03, 'obrotu/doba', 'ile rynek eksportera kupi od zakładów na dobę'),
  ('rynek_k_srodek', 0.06, 'obrotu/doba', 'to samo dla planety w równowadze'),
  ('rynek_k_import', 0.15, 'obrotu/doba', 'to samo dla importera'),
  ('rynek_min_kr', 100000, 'kr/doba', 'najmniejsza chłonność rynku w wartości towaru (planety bez notowań)'),
  ('npc_skup_udzial', 0.03, 'obrotu/doba', 'dobowy limit skupu NPC ostatniej szansy'),
  ('npc_dostawy_udzial', 0.05, 'obrotu/doba', 'dobowy limit dostaw NPC ostatniej szansy'),
  ('npc_dostawy_min_kr', 400000, 'kr/doba', 'najmniejszy limit dostaw NPC w wartości towaru'),
  ('npc_budzet_beta', 0.0005, 'PKB doby', 'najwyższy budżet skupu NPC; odnawia się w 7 dób');

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v171-rynek-planety', 'Economy 2.0 E4: rynek planetarny (ustawienia planet, stan rynku, korekty MG, transakcje zakładów, NPC ostatniej szansy)')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
