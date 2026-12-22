-- 108 · Redakcja HNN (źródło: api/migracje/184_holonet_redakcja.sql).
-- Gdzie: hololink i hololink_i1. Wykonać po wgraniu plików. Ponowne wykonanie bezpieczne.
-- Redakcja Holonetu: próbki do porównań i trwałe wydania wiadomości.
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS redakcja_probki (
  klucz VARCHAR(191) NOT NULL PRIMARY KEY,
  wartosc DOUBLE NOT NULL,
  czas_s BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS redakcja_news (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  odcisk CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  kategoria VARCHAR(32) NOT NULL,
  czas_s BIGINT NOT NULL,
  dane JSON NOT NULL,
  UNIQUE KEY uq_redakcja_odcisk (odcisk),
  KEY ix_redakcja_czas (czas_s, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO schema_migracje (wersja, opis)
VALUES ('v184-holonet-redakcja', 'Redakcja HNN: próbki i wydania wiadomości')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
