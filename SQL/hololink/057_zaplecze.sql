-- 057 · Gdzie: TYLKO hololink (migracja api/migracje/141_zaplecze.sql). Bezpieczne do ponowienia.
-- Zaplecze (api/zaplecze.php): stan jednego zaplecza to dokument JSON, policzono = czas ostatniej godziny (sekundy).

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS zaplecza (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  konto_login VARCHAR(64) NOT NULL,
  stan LONGTEXT NOT NULL,
  policzono BIGINT UNSIGNED NOT NULL DEFAULT 0,
  UNIQUE KEY uq_zaplecza_konto (konto_login)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v141-zaplecze', 'Zaplecze: wydobycie, magazyny i partie prowadzone przez poruczników')
ON DUPLICATE KEY UPDATE opis=VALUES(opis);
