-- 025 · Wyprawy na dzikie planety z ziarna (migracja api/migracje/117_planety_wyprawy.sql) — 30|11|16.
-- Gdzie: TYLKO hololink (gra właściwa), nie hololink_i1. Po 024.
-- Wyprawy na dzikie planety z ziarna (narzedzia/planety/MECHANIKA.md 12, api/planety.php): kilku graczy ląduje
-- jednym statkiem desantowym na tej samej planecie (to samo ziarno) i każdy prowadzi innego szturmowca z oddziału
-- 12 miejsc (0–7 piesi, 8–11 na śmigaczach). planety_wyprawy — wyprawa (ziarno, start, ostatnia aktywność);
-- planety_wyprawy_gracze — zajęte miejsca i ostatni stan ruchu gracza (pozycja, śmigacz), odświeżany ok. 4 razy
-- na sekundę. Teren nie trafia do SQL: liczy się po stronie przeglądarki z ziarna.

CREATE TABLE IF NOT EXISTS planety_wyprawy (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ziarno INT UNSIGNED NOT NULL,
  utworzono_utc DATETIME(3) NOT NULL,
  aktywnosc_utc DATETIME(3) NOT NULL,
  KEY ix_planety_wyprawy_ziarno (ziarno, aktywnosc_utc)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS planety_wyprawy_gracze (
  wyprawa_id BIGINT UNSIGNED NOT NULL,
  slot TINYINT UNSIGNED NOT NULL,
  konto_login VARCHAR(64) NOT NULL,
  rola VARCHAR(20) NOT NULL DEFAULT 'zwiadowca',
  x FLOAT NOT NULL DEFAULT 0,
  y FLOAT NOT NULL DEFAULT 0,
  stan VARCHAR(500) NOT NULL DEFAULT '{}',
  dolaczyl_utc DATETIME(3) NOT NULL,
  ts_utc DATETIME(3) NOT NULL,
  PRIMARY KEY (wyprawa_id, slot),
  UNIQUE KEY ux_planety_wyprawy_gracz (wyprawa_id, konto_login),
  FOREIGN KEY (wyprawa_id) REFERENCES planety_wyprawy (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v117-planety-wyprawy', 'Wyprawy na dzikie planety z ziarna: wspólny desant, miejsca w oddziale i ruch graczy')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
