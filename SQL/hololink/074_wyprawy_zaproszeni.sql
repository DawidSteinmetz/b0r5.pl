-- 074 · Wyprawy: skład wybiera MG (źródło: api/migracje/154_wyprawy_zaproszeni.sql).
-- Gdzie: tylko hololink, po 072 i 073. Ponowne wykonanie bezpieczne.
-- Wyprawy: skład wybiera MG (api/wyprawy.php, „wyprawa_zapros”). Wejść na pokład może tylko konto z tej listy.
-- Ponowne wykonanie bezpieczne.

CREATE TABLE IF NOT EXISTS wyprawy_zaproszeni (
  wyprawa_id INT UNSIGNED NOT NULL,
  login VARCHAR(64) NOT NULL,
  dodano_utc DATETIME NOT NULL,
  PRIMARY KEY (wyprawa_id, login),
  CONSTRAINT fk_wyprawy_zaproszeni_wyprawa FOREIGN KEY (wyprawa_id) REFERENCES wyprawy (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v154-wyprawy-zaproszeni', 'Wyprawy: skład wybiera MG')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
