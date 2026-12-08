-- 042 · Doświadczenie drużyn desantu (migracja api/migracje/136_oddzialy_xp.sql) — 04|12|26.
-- Gdzie: TYLKO hololink (gra właściwa), nie hololink_i1. Po 041.
-- Doświadczenie drużyn desantu (narzedzia/planety/MECHANIKA.md 27, api/desant_xp.php). Wymaga 135.
--   oddzialy_xp — wpisy XP drużyn. Drużyna to drużyna d (0–5) Sentinela o numerze `sentinel` z okrętu `okret_id`:
--     przechodzi z desantu na desant, więc XP zostaje po powrocie na okręt. XP drużyny = suma jej wpisów.
--     klucz: znacznik zdarzenia, które daje XP raz (rozkaz, cel questa); NULL dla premii od MG.
--   desanty_rozkazy.xp_utc — kiedy serwer rozliczył XP za ten rozkaz (NULL: jeszcze nie).
--   desanty_rozkazy.tempo — tempo pracy grupy przy budowie bazy i kopaniu okopów (poziom drużyn, 1 = podstawowe).

-- Ponowne wykonanie bezpieczne: kolumny dodawane tylko, gdy ich nie ma.
SET @jest := (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'desanty_rozkazy' AND column_name = 'xp_utc');
SET @sql := IF(@jest = 0, 'ALTER TABLE desanty_rozkazy ADD COLUMN xp_utc DATETIME NULL, ADD COLUMN tempo FLOAT NOT NULL DEFAULT 1, ADD KEY ix_desanty_rozkazy_xp (xp_utc)', 'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

CREATE TABLE IF NOT EXISTS oddzialy_xp (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  okret_id BIGINT UNSIGNED NOT NULL,
  sentinel SMALLINT UNSIGNED NOT NULL,
  druzyna TINYINT UNSIGNED NOT NULL,
  xp INT NOT NULL,
  powod VARCHAR(160) NOT NULL,
  klucz VARCHAR(80) NULL,
  login VARCHAR(64) NULL,
  utworzono_utc DATETIME NOT NULL,
  UNIQUE KEY ux_oddzialy_xp_klucz (klucz),
  KEY ix_oddzialy_xp_druzyna (okret_id, sentinel, druzyna),
  FOREIGN KEY (okret_id) REFERENCES mapa_obiekty (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v136-oddzialy-xp', 'Desant: doświadczenie drużyn za rozkazy w terenie i cele questów')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
