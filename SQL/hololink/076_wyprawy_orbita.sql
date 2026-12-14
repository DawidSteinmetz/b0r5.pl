-- 076 · Wyprawy: początek na orbicie, propozycje lądowiska (źródło: api/migracje/156_wyprawy_orbita.sql).
-- Gdzie: tylko hololink, po 072 i 073. Ponowne wykonanie bezpieczne.
-- Wyprawy: początek na orbicie (api/wyprawy.php „wyprawa_orbita” i „wyprawa_laduj”, ekran orbity w js/rdzen/misje/ekrany.js).
--   wyprawy.orbita: 1 = statek krąży nad planetą i nikt jeszcze nie wysiadł. Miejsce lądowania zatwierdza MG.
--   wyprawy_propozycje: gdzie chce siadać gracz, jedno miejsce na konto. Poparcie to wpisanie tych samych współrzędnych. Po lądowaniu znikają.
-- Wyprawy z planetą, na której nikt jeszcze nie stanął, przy pierwszym wykonaniu wracają na orbitę.
-- Ponowne wykonanie bezpieczne.

SET @brak := (SELECT COUNT(*) = 0 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'wyprawy' AND COLUMN_NAME = 'orbita');
SET @sql := IF(@brak, 'ALTER TABLE wyprawy ADD COLUMN orbita TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER medpakiety', 'DO 0');
PREPARE zmiana FROM @sql;
EXECUTE zmiana;
DEALLOCATE PREPARE zmiana;
SET @sql := IF(@brak, 'UPDATE wyprawy w SET w.orbita = 1 WHERE w.ziarno IS NOT NULL AND w.stan = ''otwarta'' AND NOT EXISTS (SELECT 1 FROM wyprawy_postacie p WHERE p.wyprawa_id = w.id AND (p.x IS NOT NULL OR p.stan <> ''zywa''))', 'DO 0');
PREPARE zmiana FROM @sql;
EXECUTE zmiana;
DEALLOCATE PREPARE zmiana;

CREATE TABLE IF NOT EXISTS wyprawy_propozycje (
  wyprawa_id INT UNSIGNED NOT NULL,
  login VARCHAR(64) NOT NULL,
  x DOUBLE NOT NULL,
  y DOUBLE NOT NULL,
  zmieniono_utc DATETIME NOT NULL,
  PRIMARY KEY (wyprawa_id, login),
  CONSTRAINT fk_wyprawy_propozycje_wyprawa FOREIGN KEY (wyprawa_id) REFERENCES wyprawy (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v156-wyprawy-orbita', 'Wyprawy: początek na orbicie i propozycje lądowiska')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
