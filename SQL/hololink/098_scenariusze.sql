-- 098 · Misje solo: tabela scenariuszy (źródło: api/migracje/178_scenariusze.sql).
-- Gdzie: tylko hololink, po 087. Najpierw wgrać pliki. Ponowne wykonanie bezpieczne.
-- Misje solo: scenariusze na scenie wypraw (api/scenariusz.php, js/rdzen/misje/scenariusz.js).
--   dane: cała treść misji (osoby, plany dnia, teksty, dowody, oś zdarzeń); opis pól: narzedzia/misje/SCENARIUSZE.md. Treść jest tajna
--     i przychodzi z osobnych plików SQL/hololink/*.prywatne.sql, których nie ma w repozytorium.
--   dostep: mg = widzi tylko MG, gracze = misja otwarta dla wszystkich. Zmienia to MG w aplikacji „Misje solo”.
-- Wykonać po wgraniu plików. Ponowne wykonanie bezpieczne.

CREATE TABLE IF NOT EXISTS scenariusze (
  kod VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  tytul VARCHAR(120) NOT NULL,
  opis VARCHAR(600) NOT NULL DEFAULT '',
  dostep ENUM('mg','gracze') NOT NULL DEFAULT 'mg',
  dane JSON NOT NULL,
  zmieniono TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (kod)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v178-scenariusze', 'Misje solo: scenariusze z treścią w bazie i dostępem dla MG albo graczy')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
