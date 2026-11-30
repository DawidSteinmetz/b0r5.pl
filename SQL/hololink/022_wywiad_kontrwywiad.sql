-- 022 · Wywiad, etap 2: kontrwywiad (migracja api/migracje/114_wywiad_kontrwywiad.sql) — 30|11|16.
-- Gdzie: hololink ORAZ hololink_i1. Po 021 (wymaga tabel wywiad_* z 021).
-- Wywiad, etap 2: kontrwywiad — wykupiona ochrona, fałszywki (pułapki dezinformacyjne), zatrzymani i podwójni agenci — 30|11|16.
-- Projekt: narzedzia/szpiedzy/PROJEKT.md (rozdz. 7a). Logika: api/wywiad.php. Po migracji 113. Wspólne dla gry właściwej i instancji.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Ochrona wykupiona przez cel: +1/+2 do poziomu na czas świata od_s–do_s.
CREATE TABLE IF NOT EXISTS wywiad_ochrona_kupiona (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  cel_typ ENUM('gracz','npc','firma','statek') NOT NULL,
  cel_id VARCHAR(80) NOT NULL,
  plus TINYINT UNSIGNED NOT NULL CHECK (plus BETWEEN 1 AND 2),
  od_s BIGINT NOT NULL,
  do_s BIGINT NOT NULL,
  koszt_kr BIGINT UNSIGNED NOT NULL DEFAULT 0,
  oplacil_uid VARCHAR(64) NOT NULL,
  KEY ix_wywiad_ochrona_kupiona_cel (cel_typ, cel_id, do_s)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Pułapka dezinformacyjna: fałszywe wartości (nadpisania: JSON {etykieta: wartość}) dla jednej kategorii o jednym celu.
CREATE TABLE IF NOT EXISTS wywiad_pulapki (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  cel_typ ENUM('gracz','npc','firma','statek') NOT NULL,
  cel_id VARCHAR(80) NOT NULL,
  kategoria VARCHAR(20) NOT NULL,
  poziom TINYINT UNSIGNED NOT NULL DEFAULT 1 CHECK (poziom BETWEEN 1 AND 3),
  nadpisania MEDIUMTEXT NULL,
  znieksztalc TINYINT(1) NOT NULL DEFAULT 1,
  ukryj_tabele TINYINT(1) NOT NULL DEFAULT 0,
  od_s BIGINT NOT NULL,
  do_s BIGINT NOT NULL,
  koszt_kr BIGINT UNSIGNED NOT NULL DEFAULT 0,
  autor_uid VARCHAR(64) NOT NULL,
  zadzialala INT UNSIGNED NOT NULL DEFAULT 0,
  przejrzana INT UNSIGNED NOT NULL DEFAULT 0,
  KEY ix_wywiad_pulapki_cel (cel_typ, cel_id, kategoria, do_s)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Raport fałszywy (widzi tylko MG) i pułapka, z której pochodzi.
SET @jest := (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'wywiad_raporty' AND column_name = 'falszywy');
SET @sql := IF(@jest = 0, 'ALTER TABLE wywiad_raporty ADD COLUMN falszywy TINYINT(1) NOT NULL DEFAULT 0 AFTER dane, ADD COLUMN pulapka_id BIGINT UNSIGNED NULL AFTER falszywy', 'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- Szpieg: kto go zatrzymał (cel), czy próbowano go przewerbować, dla kogo pracuje jako podwójny agent.
SET @jest := (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'wywiad_szpiedzy' AND column_name = 'zatrzymal_cel_typ');
SET @sql := IF(@jest = 0, "ALTER TABLE wywiad_szpiedzy
  ADD COLUMN zatrzymal_cel_typ ENUM('gracz','npc','firma','statek') NULL,
  ADD COLUMN zatrzymal_cel_id VARCHAR(80) NULL,
  ADD COLUMN zatrzymany_s BIGINT NULL,
  ADD COLUMN przewerbowanie_proba TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN podwojny_cel_typ ENUM('gracz','npc','firma','statek') NULL,
  ADD COLUMN podwojny_cel_id VARCHAR(80) NULL,
  ADD KEY ix_wywiad_szpiedzy_zatrzymal (zatrzymal_cel_typ, zatrzymal_cel_id),
  ADD KEY ix_wywiad_szpiedzy_podwojny (podwojny_cel_typ, podwojny_cel_id)", 'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- Nowe rodzaje śladów: przejrzana/udana dezinformacja, meldunek podwójnego agenta, przewerbowanie.
ALTER TABLE wywiad_slady MODIFY rodzaj ENUM('slad','proba','zatrzymanie','ujawnienie','dezinformacja','przejrzana','meldunek','przewerbowanie') NOT NULL DEFAULT 'slad';

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v114-wywiad-kontrwywiad', 'Wywiad, etap 2: wykupiona ochrona, pułapki dezinformacyjne, zatrzymani i podwójni agenci')
ON DUPLICATE KEY UPDATE opis=VALUES(opis);
