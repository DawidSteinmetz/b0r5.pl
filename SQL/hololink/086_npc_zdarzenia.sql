-- 086 · Zdarzenia i występki osób sprawy, analiza monitoringu (źródło: api/migracje/166_npc_zdarzenia.sql).
-- Gdzie: tylko hololink. Ponowne wykonanie bezpieczne.
-- Co robiły osoby sprawy i czego nie wolno im było robić (narzedzia/npc/PROJEKT.md, sekcja 2a; Śledztwa).
--   npc_zdarzenia — zdarzenia z dnia osób z kręgu (12 osób) i poszukiwanego: kiedy (czas gry), gdzie, co.
--     nielegalne = 1: występek (przemyt, łapówka, kradzież…), który gracz może wyciągnąć i użyć jako szantażu.
--     trudnosc 1–3: od jakiej analizy monitoringu droid to wyłapie (1 powierzchowna, 2 średnia, 3 dokładna).
--   sledztwo_monitoring — analizy monitoringu obiektu przez droida (z urzędu ma zgodę lokalnych władz):
--     poziom 1–3 trwa 1, 3 albo 5 minut; pierwszy raport po 10 s, potem kolejne fakty, im dłużej, tym więcej.
-- Zdarzenia powstają razem ze sprawą, a w starszych sprawach przy pierwszej analizie. Ponowne wykonanie bezpieczne.

CREATE TABLE IF NOT EXISTS npc_zdarzenia (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  gra VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  zakres_id BIGINT UNSIGNED NOT NULL,
  osoba BIGINT UNSIGNED NOT NULL,
  kiedy_gry BIGINT NOT NULL,
  miejsce VARCHAR(160) NOT NULL,
  opis VARCHAR(500) NOT NULL,
  nielegalne TINYINT(1) NOT NULL DEFAULT 0,
  trudnosc TINYINT UNSIGNED NOT NULL DEFAULT 1,
  KEY ix_npc_zdarzenia (gra, zakres_id, trudnosc)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sledztwo_monitoring (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sledztwo_id BIGINT UNSIGNED NOT NULL,
  poziom TINYINT UNSIGNED NOT NULL,
  start_utc DATETIME NOT NULL,
  koniec_utc DATETIME NOT NULL,
  KEY ix_sledztwo_monitoring (sledztwo_id, id),
  FOREIGN KEY (sledztwo_id) REFERENCES sledztwa (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v166-npc-zdarzenia', 'Zdarzenia i występki osób sprawy, analiza monitoringu droida (Śledztwa)')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
