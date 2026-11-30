-- 023 · Wywiad, etap 3: rynek raportów i awans szpiegów (migracja api/migracje/115_wywiad_rynek.sql) — 30|11|16.
-- Gdzie: hololink ORAZ hololink_i1. Po 022.
-- Wywiad, etap 3: rynek raportów, spreparowane raporty, awans szpiegów — 30|11|16.
-- Projekt: narzedzia/szpiedzy/PROJEKT.md (rozdz. 7b). Logika: api/wywiad.php. Po migracjach 113 i 114. Gra właściwa i instancje.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Oferta sprzedaży raportu (kopii albo na wyłączność). Sprzedawca anonimowy dla kupujących.
CREATE TABLE IF NOT EXISTS wywiad_oferty (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  raport_id BIGINT UNSIGNED NOT NULL,
  sprzedawca_uid VARCHAR(64) NOT NULL,
  cena_kr BIGINT UNSIGNED NOT NULL,
  wylacznosc TINYINT(1) NOT NULL DEFAULT 0,
  opis VARCHAR(500) NOT NULL DEFAULT '',
  wystawiono_s BIGINT NOT NULL,
  wygasa_s BIGINT NOT NULL,
  status ENUM('aktywna','sprzedana','wycofana') NOT NULL DEFAULT 'aktywna',
  sprzedano INT UNSIGNED NOT NULL DEFAULT 0,
  KEY ix_wywiad_oferty_status (status, wygasa_s),
  KEY ix_wywiad_oferty_sprzedawca (sprzedawca_uid, status),
  FOREIGN KEY (raport_id) REFERENCES wywiad_raporty (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Zakup: kopia w teczce kupującego i jego ocena (1 zgodny, -1 podejrzany).
CREATE TABLE IF NOT EXISTS wywiad_zakupy (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  oferta_id BIGINT UNSIGNED NOT NULL,
  kupujacy_uid VARCHAR(64) NOT NULL,
  sprzedawca_uid VARCHAR(64) NOT NULL,
  raport_id BIGINT UNSIGNED NULL,
  cena_kr BIGINT UNSIGNED NOT NULL,
  chwila_s BIGINT NOT NULL,
  ocena TINYINT NULL,
  UNIQUE KEY uq_wywiad_zakupy (oferta_id, kupujacy_uid),
  KEY ix_wywiad_zakupy_sprzedawca (sprzedawca_uid),
  FOREIGN KEY (oferta_id) REFERENCES wywiad_oferty (id) ON DELETE CASCADE,
  FOREIGN KEY (raport_id) REFERENCES wywiad_raporty (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Losowy pseudonim sprzedawcy. Nie wolno go liczyć z uid: gracze znają cudze uid (lista celów), więc dałoby się go odtworzyć.
CREATE TABLE IF NOT EXISTS wywiad_sprzedawcy (
  uid VARCHAR(64) NOT NULL PRIMARY KEY,
  pseudonim CHAR(6) NOT NULL,
  UNIQUE KEY uq_wywiad_sprzedawcy (pseudonim)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Nowe źródła raportu: kupiony na rynku, spreparowany przez cel (fałszywka o sobie).
ALTER TABLE wywiad_raporty MODIFY zrodlo ENUM('misja','mg','przekaz','rynek','spreparowany') NOT NULL DEFAULT 'misja';

-- Doświadczenie szpiega: JSON {umiejętność: punkty} — awans rangi w karcie EotE.
SET @jest := (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'wywiad_szpiedzy' AND column_name = 'doswiadczenie');
SET @sql := IF(@jest = 0, 'ALTER TABLE wywiad_szpiedzy ADD COLUMN doswiadczenie VARCHAR(1000) NULL', 'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v115-wywiad-rynek', 'Wywiad, etap 3: rynek raportów, spreparowane raporty, awans szpiegów')
ON DUPLICATE KEY UPDATE opis=VALUES(opis);
