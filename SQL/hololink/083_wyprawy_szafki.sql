-- 083 · Wyprawy: 12 szafek z właścicielem i zamkiem, rzeczy na kratkach (źródło: api/migracje/163_wyprawy_szafki.sql).
-- Gdzie: tylko hololink, po 082. Najpierw wgrać pliki. Ponowne wykonanie bezpieczne.
-- Wyprawy: 12 szafek na statku z właścicielem i zamkiem, rzeczy położone na kratkach siatki 6 × 12 (narzedzia/misje/PROJEKT.md 24a).
--   wyprawy_rzeczy.szafka: numer szafki 1–12, poz: kratka lewego górnego rogu (wiersz × 6 + kolumna), obr: 1 = rzecz dwukratkowa stoi pionowo.
--     NULL = rzecz jeszcze nie położona; przeglądarka sama kładzie ją w wolne miejsce (zdarzenie „uklad”).
--   wyprawy_szafki: szafka nr należy do postaci (gracza albo kompana); zamek: otwarta, klucz (otwiera tylko właściciel) albo szyfr (4 cyfry).
--     MG otwiera każdą. Serwer przydziela szafki sam, w kolejności postaci.
-- Wykonać po wgraniu plików. Ponowne wykonanie bezpieczne.

SET @brak := (SELECT COUNT(*) = 0 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'wyprawy_rzeczy' AND COLUMN_NAME = 'szafka');
SET @sql := IF(@brak, 'ALTER TABLE wyprawy_rzeczy ADD COLUMN szafka TINYINT UNSIGNED NULL, ADD COLUMN poz SMALLINT UNSIGNED NULL, ADD COLUMN obr TINYINT UNSIGNED NOT NULL DEFAULT 0', 'DO 0');
PREPARE zmiana FROM @sql;
EXECUTE zmiana;
DEALLOCATE PREPARE zmiana;

CREATE TABLE IF NOT EXISTS wyprawy_szafki (
  wyprawa_id INT UNSIGNED NOT NULL,
  nr TINYINT UNSIGNED NOT NULL,
  postac_id INT UNSIGNED NULL,
  zamek ENUM('otwarta','klucz','szyfr') NOT NULL DEFAULT 'otwarta',
  szyfr CHAR(4) CHARACTER SET ascii COLLATE ascii_bin NULL,
  PRIMARY KEY (wyprawa_id, nr),
  CONSTRAINT fk_wyprawy_szafki_wyprawa FOREIGN KEY (wyprawa_id) REFERENCES wyprawy (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v163-wyprawy-szafki', 'Wyprawy: 12 szafek z właścicielem i zamkiem, rzeczy na kratkach')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
