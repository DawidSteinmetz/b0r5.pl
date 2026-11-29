-- Patrol floty na mapie, alarm okrętu i powiadomienia kont — 28|11|16.
-- 1) mapa_patrole: patrol floty (kolejka punktów po stronie serwera; trwa, gdy gracz zamknie mapę).
--    Postęp liczy api/patrol.php (patrol_aktualizuj) przy każdym odczycie ruchu i przy odpytywaniu „scena”.
--    status: trwa — leci albo skanuje; alarm — zatrzymany po wykryciu nieznanej jednostki;
--            zakonczony — przeszedł wszystkie punkty; anulowany — przerwany przez dowódcę albo przez błąd rozkazu.
--    faza:   czeka — nic nie leci (następny odcinek do wydania); w_drodze — skok albo lot do punktu `nr`;
--            skan — jednostki stoją w punkcie `nr` i skanują do skan_do_utc.
--    zajety_do_utc: krótka blokada ticku (dwa żądania naraz nie wydają rozkazu dwa razy).
-- 2) mapa_patrole_punkty: punkty trasy w kolejności (x, y — mapa w pc; kx, ky — km od słońca w układzie).
--    rodzaj: skok (odcinek w nadprzestrzeni) albo lot (podświetlny, w obrębie układu).
-- 3) okrety_alarmy: stan alarmu okrętu (brak wiersza = normalny). Żółty ogłasza patrol, odwołuje kapitan albo MG.
-- 4) powiadomienia: skrzynka powiadomień konta (np. kapitan floty: alarm patrolu); pulpit pokazuje nieprzeczytane.
-- Wymaga 098.

USE hololink;
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mapa_patrole (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  flota_id BIGINT UNSIGNED NOT NULL,
  jednostki_json TEXT NOT NULL,
  kapitan_login VARCHAR(64) NOT NULL,
  status ENUM('trwa','alarm','zakonczony','anulowany') NOT NULL DEFAULT 'trwa',
  faza ENUM('czeka','w_drodze','skan') NOT NULL DEFAULT 'czeka',
  nr INT UNSIGNED NOT NULL DEFAULT 0,
  skan_do_utc DATETIME NULL,
  zajety_do_utc DATETIME NULL,
  powod VARCHAR(400) NULL,
  utworzono_utc DATETIME NOT NULL,
  zakonczono_utc DATETIME NULL,
  KEY idx_patrole_status (status),
  KEY idx_patrole_flota (flota_id, status),
  FOREIGN KEY (flota_id) REFERENCES mapa_floty (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mapa_patrole_punkty (
  patrol_id BIGINT UNSIGNED NOT NULL,
  nr INT UNSIGNED NOT NULL,
  x DOUBLE NOT NULL,
  y DOUBLE NOT NULL,
  kx DOUBLE NULL,
  ky DOUBLE NULL,
  rodzaj ENUM('skok','lot') NOT NULL,
  status ENUM('czeka','w_drodze','skan','czysto','wykryto','pominiety') NOT NULL DEFAULT 'czeka',
  wynik VARCHAR(400) NULL,
  dotarl_utc DATETIME NULL,
  PRIMARY KEY (patrol_id, nr),
  FOREIGN KEY (patrol_id) REFERENCES mapa_patrole (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS okrety_alarmy (
  obiekt_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  poziom ENUM('zolty','czerwony') NOT NULL,
  powod VARCHAR(400) NOT NULL,
  kontakt_json TEXT NULL,
  ogloszono_utc DATETIME NOT NULL,
  ogloszony_przez VARCHAR(64) NOT NULL,
  FOREIGN KEY (obiekt_id) REFERENCES mapa_obiekty (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS powiadomienia (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  konto_login VARCHAR(64) NOT NULL,
  rodzaj VARCHAR(40) NOT NULL,
  tytul VARCHAR(200) NOT NULL,
  tresc TEXT NOT NULL,
  obiekt_id BIGINT UNSIGNED NULL,
  utworzono_utc DATETIME NOT NULL,
  przeczytano_utc DATETIME NULL,
  KEY idx_powiadomienia_konto (konto_login, przeczytano_utc)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v099-patrole', 'Patrol floty na mapie (kolejka punktów, skan), alarm okrętu, powiadomienia kont')
ON DUPLICATE KEY UPDATE opis=VALUES(opis);
