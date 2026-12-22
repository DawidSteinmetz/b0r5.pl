-- 085 · Rozmawiający NPC: relacje, wiedza i pamięć (źródło: api/migracje/165_npc_wiedza.sql).
-- Gdzie: tylko hololink. Ponowne wykonanie bezpieczne.
-- Rozmawiający NPC, wspólny rdzeń (narzedzia/npc/PROJEKT.md, sekcja 2a): relacje, wiedza w zdaniach i pamięć rozmów.
-- Zakres = gra + id (Śledztwa: id sprawy). osoba: id postaci w tabeli gry (Śledztwa: sledztwo_postacie.id).
--   npc_relacje — kto z kim i jak (szef, kolega z pracy, poszukiwany…). jawna = 1: NPC mówią o niej ogólnie i chętnie.
--   npc_wiedza  — pojedyncze zdania: kto wie (kto), o kim, temat, chęć 1–3 (1 chętnie, 2 średnio, 3 niechętnie: dopiero
--     po udanym teście). tresc: zdanie do promptu („Wiesz, że…”, formy {eś|aś} wg płci wiedzącego), wersje: JSON listy
--     wypowiedzi w pierwszej osobie, żeby różni NPC nie mówili tego samego słowo w słowo; bez AI NPC mówi jedną z nich.
--   npc_pamiec  — pamięć NPC o graczu po każdej rozmowie: streszczenie (robi model, bez AI serwer), zdania, które padły
--     (id z npc_wiedza), zaufanie 0–5.
-- W Śledztwach relacje i wiedza powstają razem ze sprawą (12 osób, dwunasta to poszukiwany albo podejrzany),
-- a w sprawach sprzed tej migracji przy pierwszej rozmowie. Ponowne wykonanie bezpieczne.

CREATE TABLE IF NOT EXISTS npc_relacje (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  gra VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  zakres_id BIGINT UNSIGNED NOT NULL,
  osoba_a BIGINT UNSIGNED NOT NULL,
  osoba_b BIGINT UNSIGNED NULL,
  rodzaj VARCHAR(60) NOT NULL,
  jawna TINYINT(1) NOT NULL DEFAULT 1,
  KEY ix_npc_relacje (gra, zakres_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS npc_wiedza (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  gra VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  zakres_id BIGINT UNSIGNED NOT NULL,
  kto BIGINT UNSIGNED NOT NULL,
  o_kim BIGINT UNSIGNED NULL,
  temat VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  chec TINYINT UNSIGNED NOT NULL DEFAULT 1,
  tresc VARCHAR(500) NOT NULL,
  wersje JSON NOT NULL,
  KEY ix_npc_wiedza (gra, zakres_id, kto)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS npc_pamiec (
  gra VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  zakres_id BIGINT UNSIGNED NOT NULL,
  osoba BIGINT UNSIGNED NOT NULL,
  login VARCHAR(64) NOT NULL,
  zaufanie TINYINT UNSIGNED NOT NULL DEFAULT 0,
  streszczenie TEXT NULL,
  padlo JSON NULL,
  zmieniono_utc DATETIME NOT NULL,
  PRIMARY KEY (gra, zakres_id, osoba, login)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Szablon streszczenia rozmowy (pamięć NPC): po rozmowie model streszcza, o co pytał droid, co NPC powiedział i jak się
-- rozstali. Bez AI streszczenie składa serwer.
SET @sys := 'Streszczasz rozmowę w grze fabularnej (uniwersum Gwiezdnych Wojen, Nar Shaddaa) z punktu widzenia postaci {{npc.imie}}.
Piszesz po polsku, w drugiej osobie („droid pytał cię o…, powiedziałeś/aś mu…”), 2–4 krótkie zdania, bez ozdobników.
Zachowaj: o co pytał rozmówca, co mu zdradzono (konkrety: imiona, miejsca), czy groził, kłamał, płacił, i jak się rozstaliście.
Nie dodawaj niczego, czego nie ma w zapisie. Odpowiadasz wyłącznie obiektem JSON.';
SET @usr := 'Wcześniejsza pamięć tej postaci o tym rozmówcy:
{{pamiec.dotad}}

Zapis rozmowy:
{{rozmowa.zapis}}

Napisz nowe streszczenie całej znajomości (wcześniejsza pamięć + ta rozmowa), wyłącznie obiektem JSON.';

INSERT INTO ai_szablony (kod, opis, system_prompt, uzytkownik_prompt, schemat_wyjscia, temperatura, max_tokeny)
VALUES ('npc_streszczenie', 'Pamięć NPC: streszczenie rozmowy po jej zakończeniu', @sys, @usr, 'streszczenie:tekst', 0.30, 220)
ON DUPLICATE KEY UPDATE
  wersja = wersja + IF(system_prompt <> VALUES(system_prompt) OR uzytkownik_prompt <> VALUES(uzytkownik_prompt)
                       OR schemat_wyjscia <> VALUES(schemat_wyjscia), 1, 0),
  opis = VALUES(opis), system_prompt = VALUES(system_prompt), uzytkownik_prompt = VALUES(uzytkownik_prompt),
  schemat_wyjscia = VALUES(schemat_wyjscia), temperatura = VALUES(temperatura), max_tokeny = VALUES(max_tokeny);

-- Stały zapis rozmów (na zawsze, bez kluczy obcych: zostaje także po skasowaniu sprawy). Jeden wiersz = jedna rozmowa:
-- gracz (login) rozmawiał z NPC (osoba; 0 = przechodzień, wtedy tylko opis) w chwili kiedy_gry (czas gry) o tym: zapis.
-- zapis — pełny dialog, nigdy niezmieniany. pamiec — to, co NPC z tej rozmowy pamięta; skrypt api/npc_rozmycie.php
-- (krok crona) rozmywa ją z czasem gry: 0 tego samego dnia pełny dialog, 1 po dniu streszczenie, 2 po tygodniu jedno
-- zdanie, 3 po miesiącu ogólnik, 4 po roku tylko to, że rozmowa była.
CREATE TABLE IF NOT EXISTS npc_rozmowy_zapis (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  gra VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  zakres_id BIGINT UNSIGNED NOT NULL,
  osoba BIGINT UNSIGNED NOT NULL DEFAULT 0,
  osoba_opis VARCHAR(200) NOT NULL DEFAULT '',
  login VARCHAR(64) NOT NULL,
  kiedy_gry BIGINT NOT NULL,
  kiedy_utc DATETIME NOT NULL,
  zapis MEDIUMTEXT NOT NULL,
  pamiec TEXT NOT NULL,
  rozmycie TINYINT UNSIGNED NOT NULL DEFAULT 0,
  rozmyto_utc DATETIME NULL,
  KEY ix_npc_zapis_osoba (gra, zakres_id, osoba, login, kiedy_gry),
  KEY ix_npc_zapis_rozmycie (rozmycie, kiedy_gry)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Szablon rozmywania pamięci (poziomy 1–2; 3–4 robi serwer bez AI).
SET @sys := 'Jesteś pamięcią postaci {{npc.imie}} w grze fabularnej (Gwiezdne Wojny, Nar Shaddaa). Dostajesz to, co postać
dotąd pamiętała z jednej rozmowy z droidem śledczym, i przepisujesz to tak, jak pamięta się rozmowę sprzed {{rozmycie.ile}}:
{{rozmycie.jak}}
Piszesz po polsku, w drugiej osobie („droid pytał cię o…”). Nie dodajesz niczego nowego. Odpowiadasz wyłącznie obiektem JSON.';
SET @usr := 'Co postać dotąd pamiętała:
{{pamiec.dotad}}

Przepisz to w wersji rozmytej, wyłącznie obiektem JSON.';
INSERT INTO ai_szablony (kod, opis, system_prompt, uzytkownik_prompt, schemat_wyjscia, temperatura, max_tokeny)
VALUES ('npc_rozmycie', 'Pamięć NPC: rozmywanie zapisu rozmowy z upływem czasu', @sys, @usr, 'pamiec:tekst', 0.40, 200)
ON DUPLICATE KEY UPDATE
  wersja = wersja + IF(system_prompt <> VALUES(system_prompt) OR uzytkownik_prompt <> VALUES(uzytkownik_prompt)
                       OR schemat_wyjscia <> VALUES(schemat_wyjscia), 1, 0),
  opis = VALUES(opis), system_prompt = VALUES(system_prompt), uzytkownik_prompt = VALUES(uzytkownik_prompt),
  schemat_wyjscia = VALUES(schemat_wyjscia), temperatura = VALUES(temperatura), max_tokeny = VALUES(max_tokeny);

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v165-npc-wiedza', 'Rozmawiający NPC: relacje, wiedza w zdaniach z chęcią 1–3 i wersjami, pamięć rozmów')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
