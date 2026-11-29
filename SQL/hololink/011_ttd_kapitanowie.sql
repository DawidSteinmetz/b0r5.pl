-- 011 · Transport galaktyczny: kapitanowie statków i czas załadunku trasy (migracja 105).
-- Gdzie: hololink i hololink_i1 (ten sam plik w obu folderach). Po nim: 012.

-- Transport galaktyczny: kapitanowie statków (NPC do zatrudnienia w porcie siedziby firmy) — 29|11|16.
-- Logika: api/ttd.php (ttd_kapitanowie_w_porcie, ttd_bonusy). Wspólne dla gry właściwej i instancji.
--
-- Kapitan to zwykły NPC: podmioty + osoby (rola „Kapitan transportowca”), karta Edge of the Empire (eote_cv_*)
-- i ukryte cechy 1–10 (osoby_statystyki). Do bonusów statku liczą się tylko wybrane umiejętności EotE:
-- Astronawigacja (krótszy skok), Pilotaż kosmiczny (wznoszenie i dolot), Przywództwo (załadunek i rozładunek),
-- Negocjacje (ceny handlu i opłaty frachtu), Mechanika (niższe utrzymanie statku).
-- Kandydaci w porcie są losowani deterministycznie z czasu świata (ten sam port — ci sami kapitanowie dla wszystkich);
-- tabela zapisuje dopiero zatrudnionych. klucz — „planeta|okres|nr” wylosowanego kapitana (raz zatrudniony znika z portu).
-- ttd_trasy.ladunek_s, rozladunek_s: czas w porcie A i B w bieżącym cyklu (start_s — początek cyklu). Liczony przy każdym
-- cyklu: odprawa i przeładunek zależą od jakości portu planety i klasy statku, załadunek także od zapasu towaru
-- w magazynach planety (brak — statek czeka na produkcję); Przywództwo kapitana skraca. NULL — dawne stałe 3 h.

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ttd_kapitanowie (
  klucz VARCHAR(200) NOT NULL PRIMARY KEY,
  osoba_id BIGINT UNSIGNED NOT NULL,
  firma_id VARCHAR(40) NOT NULL,
  statek_id VARCHAR(40) NULL,
  pensja_kr_doba INT UNSIGNED NOT NULL,
  planeta VARCHAR(160) NOT NULL COMMENT 'port, w którym go zatrudniono',
  zatrudniono_s BIGINT NOT NULL COMMENT 'chwila świata',
  zwolniony TINYINT(1) NOT NULL DEFAULT 0,
  UNIQUE KEY uq_ttd_kapitanowie_osoba (osoba_id),
  KEY ix_ttd_kapitanowie_firma (firma_id, zwolniony),
  FOREIGN KEY (osoba_id) REFERENCES osoby (podmiot_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @jest := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'ttd_trasy' AND column_name = 'ladunek_s');
SET @sql := IF(@jest = 0, 'ALTER TABLE ttd_trasy ADD COLUMN ladunek_s INT UNSIGNED NULL AFTER lot_s, ADD COLUMN rozladunek_s INT UNSIGNED NULL AFTER ladunek_s', 'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v105-ttd-kapitanowie', 'Transport galaktyczny: kapitanowie statków (NPC z kartą EotE) i czas załadunku trasy')
ON DUPLICATE KEY UPDATE opis=VALUES(opis);
