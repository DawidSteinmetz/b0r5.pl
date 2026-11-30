-- 033 · Nieodkryte planety questów (migracja api/migracje/125_planety_questow.sql) — 30|11|16.
-- Gdzie: TYLKO hololink (gra właściwa), nie hololink_i1. Po 032.
-- Nieodkryte planety questów (narzedzia/planety/MECHANIKA.md 25). Wymaga 098, 118, 122 i 123.
-- Quest z nową planetą zapisuje jej układ w mapa_planety od razu, gdy powstaje. Do odkrycia układ ma kategorię
-- „nieodkryta” (tryb „mg”: gracze jej nie widzą) i losową nazwę. Skatalogowanie gwiazdy skokiem floty zmienia kategorię
-- na „odkryta” i nadaje prawdziwą nazwę. Teren nie trafia do SQL: liczy go z ziarna przeglądarka.
--   questy_planety — która planeta należy do którego questa i jej ziarno
-- Planetę wraku Jedi dopisuje gra (api/planety_questy.php) w miejscu wraku z planety_wraki. Miejsca nie ma w repo.

INSERT INTO planety_kategorie (kod, nazwa, opis, tryb, znacznik, kolejnosc) VALUES
('nieodkryta', 'Nieodkryta', 'Układ planety z questa, którego nikt jeszcze nie odkrył. Widzi go tylko MG. Odkrywa go skok floty do jego gwiazdy.', 'mg', '', 36)
ON DUPLICATE KEY UPDATE nazwa=VALUES(nazwa), opis=VALUES(opis), tryb=VALUES(tryb), znacznik=VALUES(znacznik), kolejnosc=VALUES(kolejnosc);

CREATE TABLE IF NOT EXISTS questy_planety (
  quest VARCHAR(40) NOT NULL,
  planeta_id INT UNSIGNED NOT NULL,
  ziarno INT UNSIGNED NOT NULL,
  utworzono_utc DATETIME NOT NULL,
  PRIMARY KEY (quest, planeta_id),
  KEY ix_questy_planety_planeta (planeta_id),
  FOREIGN KEY (planeta_id) REFERENCES mapa_planety (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v125-planety-questow', 'Nieodkryte planety questów w mapa_planety, ukryte przed graczami do odkrycia')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
