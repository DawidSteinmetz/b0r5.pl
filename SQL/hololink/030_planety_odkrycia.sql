-- 030 · Odkrycia dzikich planet etapami (migracja api/migracje/122_planety_odkrycia.sql) — 30|11|16.
-- Gdzie: TYLKO hololink (gra właściwa), nie hololink_i1. Po 029.
-- Odkrycia dzikich planet etapami (narzedzia/planety/MECHANIKA.md 22). Wymaga 118.
--   etap 1 (skok floty kataloguje gwiazdę): nazwa, średnica, doba, liczba księżyców i stopnie terenu. Wynikają z ziarna
--          planety po stronie serwera i zostają zapisane, więc są takie same dla wszystkich. Stopnie terenu gracz
--          poznaje dopiero ze skanu.
--   etap 2 (pierwszy ukończony skan z orbity): udziały lądów, mórz, lodu, lasów i gór.
--   etap 3 (pierwsze lądowanie): ziarno powierzchni (losowe, od tej chwili stałe) i miejsce lądowania.
-- Gwiazdy skatalogowane wcześniej dostają wiersze same, gdy ktoś otworzy ich kartę na mapie.

CREATE TABLE IF NOT EXISTS planety_odkrycia (
  wersja TINYINT UNSIGNED NOT NULL,
  tx SMALLINT UNSIGNED NOT NULL,
  ty SMALLINT UNSIGNED NOT NULL,
  nr SMALLINT UNSIGNED NOT NULL,
  planeta_nr TINYINT UNSIGNED NOT NULL,
  ziarno INT UNSIGNED NOT NULL,
  gwiazda VARCHAR(40) NOT NULL,
  gwiazda_typ VARCHAR(12) NOT NULL,
  gwiazda_klasa VARCHAR(4) NOT NULL,
  nazwa VARCHAR(40) NOT NULL,
  typ VARCHAR(40) NOT NULL DEFAULT 'umiarkowana',
  srednica_km INT UNSIGNED NOT NULL,
  doba_h SMALLINT UNSIGNED NOT NULL,
  ksiezyce TINYINT UNSIGNED NOT NULL,
  st_lady TINYINT UNSIGNED NOT NULL,
  st_brzeg TINYINT UNSIGNED NOT NULL,
  st_las TINYINT UNSIGNED NOT NULL,
  st_gory TINYINT UNSIGNED NOT NULL,
  odkryl_obiekt_id BIGINT UNSIGNED NULL,
  odkryto_utc DATETIME NOT NULL,
  skan_lad TINYINT UNSIGNED NULL,
  skan_morze TINYINT UNSIGNED NULL,
  skan_lod TINYINT UNSIGNED NULL,
  skan_las TINYINT UNSIGNED NULL,
  skan_gory TINYINT UNSIGNED NULL,
  skan_konto VARCHAR(64) NULL,
  skan_utc DATETIME NULL,
  powierzchnia_ziarno INT UNSIGNED NULL,
  lad_x DOUBLE NULL,
  lad_y DOUBLE NULL,
  lad_konto VARCHAR(64) NULL,
  lad_utc DATETIME NULL,
  PRIMARY KEY (wersja, tx, ty, nr, planeta_nr),
  KEY ix_planety_odkrycia_ziarno (ziarno)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v122-planety-odkrycia', 'Odkrycia dzikich planet etapami: katalog, skan z orbity, ziarno powierzchni przy pierwszym lądowaniu')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
