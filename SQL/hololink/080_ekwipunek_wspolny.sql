-- 080 · Wspólny ekwipunek Śledztw i Desantu (źródło: api/migracje/160_ekwipunek_wspolny.sql).
-- Gdzie: tylko hololink. Ponowne wykonanie bezpieczne.
-- Wspólny rdzeń ekwipunku dla Śledztw i Desantu (narzedzia/misje/PROJEKT.md, sekcja 23; js/rdzen/misje/gospodarz.js).
-- Ten sam układ co rzeczy wypraw (wyprawy_rzeczy, wyprawy_postacie.plecak, wyprawy.schowek), więc rdzeń sprzetu, ubioru
-- i strzelania zapisuje się tu tak samo. Wyprawy zostają przy swoich tabelach.
--   ekwipunek_bazy      — baza, przy której są szafki, stojak i schowek materiałów (GOSPODARZ.wBazie()).
--     gra 'sledztwa': wlasciciel = login detektywa (biuro i dok droida). gra 'desant': wlasciciel = id okrętu (mapa_obiekty),
--     zbrojownia okrętu i ładownia Sentinela. schowek: JSON {skoraD, skoraR, plyty, krysztaly: [{kolor, j}]}, NULL = pusty.
--     zmiana: rośnie przy każdej zmianie wspólnej bazy (szafki, stojak, schowek).
--   ekwipunek_nosiciele — kto nosi rzeczy. Śledztwa: klucz 'droid' i 'agent'. Desant: klucz = numer żołnierza w garnizonie okrętu.
--     plecak: ten sam JSON co wyprawy_postacie.plecak (kryształy, skóry, płyty, medpakiety, strój, ręka i pas, zdjęty plecak).
--     U droida plecak to ładownia. wyglad: wygląd z kreatora (dla modelu 3D), NULL = domyślny dla roli.
--     zeton: otwarta karta przeglądarki, która może zapisywać. ostatnie: ostatnie przyjęte zdarzenie.
--   ekwipunek_rzeczy    — każda sztuka osobno, kolumny jak w wyprawy_rzeczy (w_id: urządzenie, w którym tkwi magazynek;
--     energia: zostało strzałów; od_utc: od kiedy ładuje się w stojaku; ulepszenia: wzmocnienia zbroi).
-- Ponowne wykonanie bezpieczne.

CREATE TABLE IF NOT EXISTS ekwipunek_bazy (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  gra ENUM('sledztwa','desant') NOT NULL,
  wlasciciel VARCHAR(64) NOT NULL,
  schowek TEXT NULL,
  zmiana INT UNSIGNED NOT NULL DEFAULT 1,
  utworzono_utc DATETIME NOT NULL,
  UNIQUE KEY ux_ekwipunek_bazy (gra, wlasciciel)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ekwipunek_nosiciele (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  baza_id INT UNSIGNED NOT NULL,
  klucz VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  rola ENUM('droid','agent','zolnierz','oficer') NOT NULL,
  imie VARCHAR(60) NOT NULL,
  wyglad JSON NULL,
  plecak JSON NOT NULL,
  stan ENUM('zywy','ranny','polegly') NOT NULL DEFAULT 'zywy',
  rany SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  krytyczne TINYINT UNSIGNED NOT NULL DEFAULT 0,
  zeton CHAR(16) NULL,
  ostatnie INT UNSIGNED NOT NULL DEFAULT 0,
  zapisano_utc DATETIME NOT NULL,
  UNIQUE KEY ux_ekwipunek_nosiciele (baza_id, klucz),
  CONSTRAINT fk_ekwipunek_nosiciele_baza FOREIGN KEY (baza_id) REFERENCES ekwipunek_bazy (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ekwipunek_rzeczy (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  baza_id INT UNSIGNED NOT NULL,
  typ VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  miejsce ENUM('szafka','stojak','postac','ziemia') NOT NULL DEFAULT 'szafka',
  nosiciel_id INT UNSIGNED NULL,
  w_id INT UNSIGNED NULL,
  x DOUBLE NULL,
  y DOUBLE NULL,
  energia DOUBLE NULL,
  krysztaly JSON NULL,
  ulepszenia TEXT NULL,
  od_utc DATETIME NULL,
  KEY ix_ekwipunek_rzeczy_baza (baza_id, miejsce),
  CONSTRAINT fk_ekwipunek_rzeczy_baza FOREIGN KEY (baza_id) REFERENCES ekwipunek_bazy (id) ON DELETE CASCADE,
  CONSTRAINT fk_ekwipunek_rzeczy_nosiciel FOREIGN KEY (nosiciel_id) REFERENCES ekwipunek_nosiciele (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v160-ekwipunek-wspolny', 'Wspólny ekwipunek Śledztw i Desantu: bazy (biuro, okręt), nosiciele (droid, agent, żołnierze), rzeczy jak na wyprawach')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
