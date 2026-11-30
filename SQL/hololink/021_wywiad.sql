-- 021 · Wywiad: szpiedzy, misje, raporty (migracja api/migracje/113_wywiad.sql) — 30|11|16.
-- Gdzie: hololink ORAZ hololink_i1. Po 020 (w hololink po 018). Wymaga tabel osoby i osoby_statystyki; artefakty_zlecenia_dostep (012) — opcjonalnie.
-- Wywiad: szpiedzy, misje szpiegowskie, raporty, ochrona celów i ślady — 30|11|16.
-- Projekt: narzedzia/szpiedzy/PROJEKT.md. Logika: api/wywiad.php. Wspólne dla gry właściwej i instancji.
--
-- Szpieg to zwykły NPC (podmioty + osoby, rola „Szpieg”, karta EotE w eote_cv_*, ukryte cechy w osoby_statystyki),
-- tak jak kapitan transportowca. Kandydaci na planecie są losowani deterministycznie z czasu świata; do bazy trafia
-- dopiero wynajęty (wywiad_szpiedzy, klucz „planeta|okres|nr”).
-- Misja (wywiad_misje): cel + kategoria (12) + podejście (ciąg testów EotE). Serwer rozgrywa ją przy starcie z ziarna
-- i zapisuje plan etapów z chwilami świata (plan, JSON w tekście); migawka danych celu powstaje w chwili pozyskania.
-- Tryb 'sesja' — misję prowadzi MG i zamyka ją ręcznie. Czasy w sekundach świata (czas_teraz()).

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS wywiad_szpiedzy (
  osoba_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  klucz VARCHAR(200) NOT NULL COMMENT 'planeta|okres|nr wylosowanego kandydata',
  wlasciciel_uid VARCHAR(64) NOT NULL COMMENT 'konto, w którego siatce jest szpieg',
  planeta VARCHAR(160) NOT NULL COMMENT 'gdzie teraz przebywa',
  stawka_kr_doba INT UNSIGNED NOT NULL,
  zatrudniono_s BIGINT NOT NULL,
  stan ENUM('wolny','w_misji','spalony','zatrzymany','zwolniony') NOT NULL DEFAULT 'wolny',
  misje_udane INT UNSIGNED NOT NULL DEFAULT 0,
  UNIQUE KEY uq_wywiad_szpiedzy_klucz (klucz),
  KEY ix_wywiad_szpiedzy_wlasciciel (wlasciciel_uid, stan),
  FOREIGN KEY (osoba_id) REFERENCES osoby (podmiot_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS wywiad_misje (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  zleceniodawca_uid VARCHAR(64) NOT NULL,
  tryb ENUM('npc','sam','sesja') NOT NULL,
  szpieg_osoba_id BIGINT UNSIGNED NULL,
  cel_typ ENUM('gracz','npc','firma','statek') NOT NULL,
  cel_id VARCHAR(80) NOT NULL COMMENT 'uid gracza, osoba_id, id firmy, o:<mapa_obiekty.id> albo t:<firma>:<statek>',
  cel_nazwa VARCHAR(200) NOT NULL,
  kategoria VARCHAR(20) NOT NULL,
  podejscie VARCHAR(20) NULL,
  ochrona TINYINT UNSIGNED NOT NULL DEFAULT 2,
  ziarno INT UNSIGNED NOT NULL DEFAULT 0,
  plan MEDIUMTEXT NULL COMMENT 'rozegrane etapy (JSON): chwile świata, rzuty, podejrzenie, wynik',
  opis VARCHAR(4000) NOT NULL DEFAULT '' COMMENT 'plan gracza (tryb sesja) albo uwagi',
  start_s BIGINT NOT NULL,
  pozyskanie_s BIGINT NULL COMMENT 'chwila zamrożenia danych celu',
  koniec_s BIGINT NULL,
  wynik ENUM('sukces','porazka','spalony','zatrzymany') NULL COMMENT 'rozstrzygnięty w planie (ujawniany po koniec_s)',
  status ENUM('w_toku','oczekuje_mg','zakonczona','anulowana') NOT NULL DEFAULT 'w_toku',
  jakosc TINYINT UNSIGNED NULL,
  koszt_kr BIGINT UNSIGNED NOT NULL DEFAULT 0,
  migawka MEDIUMTEXT NULL COMMENT 'dane celu z chwili pozyskania (JSON)',
  raport_id BIGINT UNSIGNED NULL,
  utworzono TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_wywiad_misje_zleceniodawca (zleceniodawca_uid, status),
  KEY ix_wywiad_misje_cel (cel_typ, cel_id),
  KEY ix_wywiad_misje_status (status, koniec_s),
  FOREIGN KEY (szpieg_osoba_id) REFERENCES osoby (podmiot_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS wywiad_raporty (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  wlasciciel_uid VARCHAR(64) NOT NULL,
  misja_id BIGINT UNSIGNED NULL,
  zrodlo ENUM('misja','mg','przekaz') NOT NULL DEFAULT 'misja',
  cel_typ ENUM('gracz','npc','firma','statek') NOT NULL,
  cel_id VARCHAR(80) NOT NULL,
  cel_nazwa VARCHAR(200) NOT NULL,
  kategoria VARCHAR(20) NOT NULL,
  jakosc TINYINT UNSIGNED NOT NULL CHECK (jakosc BETWEEN 1 AND 5),
  chwila_s BIGINT NOT NULL COMMENT 'z kiedy są dane (czas świata)',
  dane MEDIUMTEXT NOT NULL COMMENT 'zamrożona treść raportu (JSON)',
  przekazal_uid VARCHAR(64) NULL,
  utworzono_s BIGINT NOT NULL,
  KEY ix_wywiad_raporty_wlasciciel (wlasciciel_uid, utworzono_s),
  KEY ix_wywiad_raporty_cel (cel_typ, cel_id, kategoria),
  FOREIGN KEY (misja_id) REFERENCES wywiad_misje (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Poziom ochrony celu 1–5 (bez wpisu: wartość domyślna z typu celu, api/wywiad.php wywiad_ochrona()).
CREATE TABLE IF NOT EXISTS wywiad_ochrona (
  cel_typ ENUM('gracz','npc','firma','statek') NOT NULL,
  cel_id VARCHAR(80) NOT NULL,
  poziom TINYINT UNSIGNED NOT NULL CHECK (poziom BETWEEN 1 AND 5),
  uwagi VARCHAR(500) NOT NULL DEFAULT '',
  PRIMARY KEY (cel_typ, cel_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Co cel zauważył: próby infiltracji, zatrzymani szpiedzy, ujawnieni zleceniodawcy.
CREATE TABLE IF NOT EXISTS wywiad_slady (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  cel_typ ENUM('gracz','npc','firma','statek') NOT NULL,
  cel_id VARCHAR(80) NOT NULL,
  misja_id BIGINT UNSIGNED NULL,
  chwila_s BIGINT NOT NULL,
  rodzaj ENUM('slad','proba','zatrzymanie','ujawnienie') NOT NULL DEFAULT 'slad',
  kategoria VARCHAR(20) NULL,
  opis VARCHAR(1000) NOT NULL,
  szpieg_nazwa VARCHAR(160) NULL,
  zleceniodawca_uid VARCHAR(64) NULL,
  KEY ix_wywiad_slady_cel (cel_typ, cel_id, chwila_s),
  FOREIGN KEY (misja_id) REFERENCES wywiad_misje (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Raport „zlecenia specjalne” daje dostęp do zlecenia na artefakt (źródło: wywiad).
SET @jest := (SELECT COUNT(*) FROM information_schema.tables
  WHERE table_schema = DATABASE() AND table_name = 'artefakty_zlecenia_dostep');
SET @sql := IF(@jest = 1, "ALTER TABLE artefakty_zlecenia_dostep MODIFY zrodlo ENUM('kartridz','mg','wywiad') NOT NULL DEFAULT 'kartridz'", 'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v113-wywiad', 'Wywiad: szpiedzy (NPC z kartą EotE), misje szpiegowskie w 12 kategoriach, raporty, ochrona i ślady')
ON DUPLICATE KEY UPDATE opis=VALUES(opis);
