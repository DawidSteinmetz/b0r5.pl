-- 028 · Nasłuch sygnału awaryjnego: kartridż ISB NS-12 i dziennik czujników (migracja api/migracje/120_nasluch_sygnal.sql) — 30|11|16.
-- Gdzie: TYLKO hololink (gra właściwa), nie hololink_i1. Po 027.
-- Nasłuch sygnału awaryjnego wraku Jedi (narzedzia/planety/MECHANIKA.md 14). Wymaga 118.
--   nasluch_moduly     — kartridż nasłuchu przyznany kontu (artefakt); po instalacji w HOLOLINK pojawia się
--                        aplikacja „Nasłuch”. Kapitan Dave Stingert (ISB-2137) dostaje go od razu.
--   czujniki_odkrycia  — co czujniki jednostki zobaczyły po wyjściu ze skoku poza znanym układem: gwiazda szumu,
--                        ukryta planeta z bazy (od razu staje się widoczna dla kont jednostki) albo pusta przestrzeń.

CREATE TABLE IF NOT EXISTS nasluch_moduly (
  konto_login VARCHAR(64) NOT NULL,
  przyznano_utc DATETIME NOT NULL,
  przyznal VARCHAR(64) NULL,
  zainstalowano_utc DATETIME NULL,
  proby INT UNSIGNED NOT NULL DEFAULT 0,
  odkodowano_utc DATETIME NULL,
  PRIMARY KEY (konto_login)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS czujniki_odkrycia (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  obiekt_id BIGINT UNSIGNED NOT NULL,
  rodzaj VARCHAR(16) NOT NULL,          -- gwiazda | planeta | pusto
  opis VARCHAR(255) NOT NULL,
  x DOUBLE NOT NULL,
  y DOUBLE NOT NULL,
  planeta_id INT UNSIGNED NULL,
  utc DATETIME NOT NULL,
  PRIMARY KEY (id),
  KEY ix_czujniki_obiekt (obiekt_id, utc)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO nasluch_moduly (konto_login, przyznano_utc, przyznal) VALUES ('ISB-2137', UTC_TIMESTAMP(), 'fabuła: wrak Jedi');

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v120-nasluch-sygnal', 'Kartridż nasłuchu, sygnał awaryjny wraku Jedi, odkrycia czujników po skoku')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
