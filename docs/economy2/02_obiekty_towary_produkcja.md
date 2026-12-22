# HOLOLINK ECONOMY 2.0 — część 2: obiekty, towary, magazyny, wydobycie i produkcja (17|12|16)

Zakres: rozdziały II–IV zadania (`00_prompt.md`, rozdz. 5–11): model własności, profile obiektów, uniwersalny katalog towarów, magazyny z rezerwacjami, wydobycie ze złóż, produkcja i receptury. Kryształy (rozdz. 8) są poza zakresem Economy 2.0 (decyzja autora, `01_audyt.md` rozdz. 9, P5). Ta część pokazuje tylko, że katalog nie blokuje ich późniejszego dodania (6.6).

**Wersja 2 (17|12|16):** uwzględnia odpowiedzi autora na pytania O1, O3, O4 i O6 (rozdz. 14). Najważniejsze skutki:
- obiekty **wyłaniają się z produkcji planety** i gracz je kupuje (4.5), zamiast budować od zera;
- energia jest **zasobem planety** z elektrowniami na paliwo (6.4);
- obiekty mają **drzewo udoskonaleń**, a technologie wprowadza MG ręcznie albo fabularnie (10.8);
- gracze mogą kupować **stocznie i porty** (5.2).

Podstawa: `01_audyt.md` (rozdz. 3, 5, 6 i wiążący rozdz. 9). Ta część niczego nie zmienia w kodzie ani w bazie. Rynek, ceny i transport należą do części 3, pieniądze, koszty i bankructwo do części 4. Styki z nimi wypisuje rozdział 12 jako listę „do ustalenia”. Tych styków ta część nie projektuje.

---

## 1. Jak czytać

### 1.1. Oznaczenia

| Znak | Znaczenie |
|---|---|
| **ISTNIEJE** | Działa w kodzie i zostaje bez zmian. |
| **ROZBUDOWA** | Jest w kodzie, ta część go zmienia albo dopisuje do niego kolumny lub funkcje. |
| **NOWE** | Nie ma tego w kodzie. |
| *[kalibracja]* | Wartość początkowa do testów, do ustalenia w grze. |
| *[założenie]* | Decyzja projektowa, której kod nie wymusza. Uzasadnienie jest obok. |

### 1.2. Co sprawdzono w kodzie (do tego odwołuje się projekt)

| Fakt | Gdzie |
|---|---|
| `gosp_towary`: `kod` VARCHAR(40) PK, `nazwa`, `kategoria` VARCHAR(40), `ladownosc_t`, `klasa_transportu`, `zrodlo`, `cena_bazowa_kr_t` DECIMAL(12,2) (050), `unikat`, `ladunek_max_t`, `kapitan_min_ranga`, `warunki_transportu` (106), `gielda_symbol`, `prog_rynku_t`, `kontrabanda` (138) | `api/schema.sql` z HEAD, l. 15676 i 23250; `api/migracje/138_rynki_gielda.sql` |
| Kategorie towarów w danych: `surowiec`, `przemysl`, `paliwo`, `zywnosc`, `luksus`, `medycyna`, `technika`, `rolnictwo`, `bron`, `przyprawy`, `chemia`, `budownictwo`, `pojazdy`, `tekstylia`, `kultura`. Są tylko napisami i nie mają słownika. | INSERT-y w migracjach 048–138 |
| Towary użyte w przykładach istnieją: `ruda_zelaza`, `wegiel`, `durastal`, `zlom_przemyslowy`, `komponenty_stoczniowe`, `czesci_maszyn`, `paliwo`, `woda_lod`, `tibanna`, `narzedzia_gornicze`, `prefabrykaty`. Towaru `energia` nie ma. | migracje 048, 138 i inne (grep) |
| `gosp_rynek`: PK (`planeta` VARCHAR(160) — **nazwa**, `towar`, `obieg`), `produkcja_t_doba`, `zuzycie_t_doba`, `cena_indeks`, `cena_kr_t`. Obiegi w kodzie: `oficjalny_hurt` (`TTD_OBIEG`), `wlasne` (`TTD_OBIEG_WLASNY`). | schema l. 16860; `api/ttd.php` l. 1125–1180 |
| `gosp_obiekty`: `id` INT UNSIGNED PK **bez** AUTO_INCREMENT, `planeta` (nazwa), `nazwa`, `rodzaj` VARCHAR(40), `miejsce` ENUM(powierzchnia, pierscien), `szer`, `dl`, `kat_deg`, `opis`, `lokalizacja_id` (dopisane później). Rodzaje w danych: fabryka 31, port 20, huta 18, zaklad 10, terminal 8, sklad_paliwa 4, stocznia 3, wojsko 2, szpital 2, handel 2, energetyka 2, rolnictwo 1. | schema l. 15694, 16822; INSERT-y w migracjach |
| `gosp_zuzycie` (`obiekt_id`, `towar`, `t_doba`), `gosp_produkcja` (`planeta`, `towar`, `wydajnosc_t_doba`), `gosp_linie`. Czyta je tylko gospodarka tła i dane publiczne. Kod niczego w nich nie zapisuje. | `api/gospodarka.php`, `api/publiczne.php`, `api/index.php:571` |
| `mapa_planety.id` INT UNSIGNED PK, `nazwa` UNIQUE. `ttd_trasy` łączy się z planetami przez **id**, a `gosp_*` przez **nazwę**. | schema l. 21; audyt 3.1 |
| `planety_gry.typ_planety` ENUM(pustynna, lodowa, oceaniczna, lesna, wulkaniczna, gazowa, miasto, bagienna, skalista), `urbanizacja` | schema l. 2873 |
| `lokalizacje`: `id` BIGINT, `typ`, `rodzaj` (… `magazyn`, `port` …), `planeta_id` | schema l. 2929 |
| Firmy: dokument `firmy` (tabele `firmy_graczy*` z migracji 145). Id firmy to napis z `id()` = `bin2hex(random_bytes(6))`. Role: `ROLE_FIRMY` = wlasciciel/menedzer/pracownik, `firma_rola($firma, $uid)`. Profile firm: `PROFILE_FIRM`. Profile wydobycie/produkcja/finanse mają listę `zaklady[] {id, nazwa, typ}` i nic więcej. | `api/firmy.php` l. 14, 32, 230–268; `api/index.php:291`; `145_dane_bez_json.sql` l. 681–811 |
| Id konta gracza to napis (`uzytkownicy.id` VARCHAR). Konta są wspólne dla światów (baza główna). | `api/dane_sql_specy.php` l. 10; audyt 6, R6 |
| Martwy schemat v2: `magazyny` (`wlasciciel_id` → `podmioty`, `pojemnosc_t`), `magazyn_partie` (`towar_id` → `towary`, `ilosc`, `wlasciciel_ladunku_id`). Żaden plik PHP ich nie używa. `podmioty` (`typ` postac/osoba/firma/frakcja/instytucja) **używa giełda**. | schema l. 2792, 3574–3610; audyt 3.1, R8 |
| Leniwe rozliczanie: `ttd_rozlicz()` (raz na żądanie, `static $zrobione`, `FOR UPDATE` na trasach `ORDER BY t.id`), `ttd_rozlicz_odczyt()` (= `swiat_pora('ttd')`), `ttd_rozlicz_jesli_trzeba()` (tanie `SELECT 1`). Koszty stałe firm idą najwyżej raz na `max(86400, tempo × 600)` s świata. | `api/ttd.php` l. 1312–1420, 1599–1603 |
| `swiat_pora($klucz)`: przy tempie ≤ x60 zawsze `true`. Powyżej tego progu najwyżej raz na 5 s realnych, ze znacznikiem w pliku `api/dane/krok_<świat>_<klucz>.txt`. | `api/czas.php` l. 31–39 |
| `ttd_magazyn()`: „dostępne od ręki” rynku = 2 × produkcja (albo 0,5 × obrót) + zapas. To wzór, nie magazyn. | `api/ttd.php` l. 937 |
| `ttd_dostarczone()`: przygotowane miejsce na straty w drodze, dziś zwraca całość. | `api/ttd.php` l. 1339 |
| `TTD_METALE`: towary, które stocznie zamieniają na „metal” budowy (durastal 1,0, komponenty stoczniowe 3,0 … ruda żelaza 0,2). To jedyny dziś łańcuch „surowiec → produkt”. | `api/ttd_swiat.php` l. 26 |
| `api/cron.php`: kroki w tablicy `$kroki`, `flock` na świat. Nie ma śladu ostatniego przebiegu, który dałoby się odczytać. | `api/cron.php` l. 39–75 |
| Do wersji 2: `ttd_statki_startowe()` daje firmie przewozowej `TTD_START_STATKI` = 5 statków `TTD_START_KLASA` = `yt1300`, tylko w instancjach (`instancja_kod() !== null`). `ttd_pkb_bazowe($planeta)` = Σ (produkcja + `PUBL_PRZETWORSTWO` × zużycie) × cena z `gosp_rynek`. `ttd_los($klucz, $co, $n)` = `crc32` z klucza mod n (ziarno deterministyczne). Towar `plazma_naboo` istnieje (106). |  `api/ttd.php` l. 471–473, 698–712, 1870–1879, 2023–2026 |

Nie uruchamiano niczego (lokalnie nie ma PHP ani MySQL). `api/schema.sql` w kopii roboczej ma niezatwierdzone zmiany innej pracy, więc projekt opiera się na wersji z HEAD i na plikach migracji.

### 1.3. Ustalenia wiążące (z części 1, rozdz. 9) i jak je stosuje ta część

| Ustalenie | Zastosowanie w tej części |
|---|---|
| Jedno źródło towarów: `gosp_towary` (+ `gosp_rynek`) | Katalog z rozdz. 6 to rozbudowa `gosp_towary`, nie nowa tabela. `katalog.towary` nie dostaje nic nowego. |
| ID konta gracza wszędzie, podmiot = (rodzaj, id), koniec łączenia po nazwie | Każda kolumna „kto” w nowych tabelach to para `*_rodzaj` + `*_id` z kluczem obcym do rejestru podmiotów (rozdz. 3). |
| Bank od zera (część 4), saldo ≥ 0, braki pokrywa linia kredytowa | Ta część **nie rusza pieniędzy**. Koszty obiektu opisuje jako stawki, a pobiera je część 4. Produkcja ma przełącznik „moc”, którym część 4 może ją dławić (4.4). |
| Cron to przyspieszenie, nie warunek poprawności | Rozliczenie obiektu jest czystą funkcją stanu i czasu (rozdz. 8). Ten sam wynik wychodzi niezależnie od tego, kto i kiedy je wywoła. |
| Przy wysokim tempie zapisy rzadsze i zbiorcze, sumy zgodne | Liczniki narastające zamiast sumowania zaokrąglonych przyrostów, historia zbiorcza w oknach zależnych od tempa (8.5). |
| Porządek w kodzie i danych | Jedna tabela obiektów (rozbudowa `gosp_obiekty`), jedna tabela stanów, jedna tabela rezerwacji i blokad, słowniki zamiast napisów bez kontroli. Wszystkie nowe tabele mają przedrostek `gosp_`. |

---

## 2. Przegląd: co powstaje

```
 gosp_podmioty (rejestr: gracz | firma | npc | frakcja | imperium | swiat)
        ▲ (rodzaj,id) — właściciel / zarządca / operator / finansujący / posiadacz towaru
        │
 gosp_profile ──► gosp_profile_poziomy
        │ profil
        ▼
 gosp_obiekty (ROZBUDOWA: tło + obiekty gry) ──► gosp_obiekty_uprawnienia, gosp_obiekty_umowy, gosp_obiekty_historia
        │                       │
        │ obiekt_id             │ obiekt_id
        ▼                       ▼
 gosp_stany ◄── gosp_rezerwacje   gosp_zloza (wydobycie)        gosp_kolejka ──► gosp_receptury ──► gosp_receptury_pozycje
        │                                                               (produkcja)
        ▼
 gosp_ruchy (historia zmian magazynu, idempotentna, zbiorcza przy wysokim tempie)

 gosp_towary (ROZBUDOWA) ──► gosp_kategorie (NOWE, słownik)
 swiat_kroki (NOWE, znak życia crona i kroków świata)

 gosp_rynek.produkcja_t_doba ──(ziarno planety)──► obiekty wyłonione (liczone, bez wierszy)
        ▲ minus udział obiektów w trybie 'gra'          │ zakup / odczyt szczegółu przez MG
        │                                               ▼
        └──────────────── gosp_obiekty (wiersz z kluczem `wylonienie`)

 gosp_energia (stan energetyczny planety: moc elektrowni, paliwo) ──► mnożnik zasilania E obiektów planety
 gosp_ulepszenia, gosp_obiekty_ulepszenia (drzewo udoskonaleń) ◄── gosp_technologie (wprowadza MG)
```

| Byt | Ocena | Rozdział |
|---|---|---|
| Rejestr podmiotów `gosp_podmioty` | NOWE | 3 |
| Własność i zarządzanie obiektem (`gosp_obiekty` + uprawnienia, umowy, historia) | ROZBUDOWA (`gosp_obiekty`), NOWE (reszta) | 4 |
| Obiekty wyłonione z produkcji planety (zakup zamiast budowy) | NOWE (funkcja liczona + kolumny `gosp_obiekty`) | 4.5 |
| Energia planety: elektrownie, paliwo, zasilanie | NOWE (`gosp_energia`) | 6.4 |
| Drzewo udoskonaleń i technologie | NOWE (`gosp_ulepszenia`, `gosp_obiekty_ulepszenia`, `gosp_technologie`) | 10.8 |
| Profile obiektów `gosp_profile`, `gosp_profile_poziomy` | NOWE (zastępują etykiety `PROFILE_FIRM`/`zaklady[].typ` na poziomie obiektu) | 5 |
| Katalog towarów | ROZBUDOWA `gosp_towary`, NOWE `gosp_kategorie` | 6 |
| Magazyny, rezerwacje, blokady, historia | NOWE (`gosp_stany`, `gosp_rezerwacje`, `gosp_ruchy`) | 7 |
| Wspólny silnik leniwego rozliczania obiektów | NOWE, spięte z `ttd_rozlicz` (ROZBUDOWA) | 8 |
| Złoża i wydobycie | NOWE (`gosp_zloza`) | 9 |
| Receptury, kolejki, rozbudowa | NOWE (`gosp_receptury*`, `gosp_kolejka`, `gosp_budowy`) | 10 |
| Działania MG | NOWE (akcje `mg_gosp_*`) | 11 |

---

## 3. Podmioty gospodarcze — fundament tożsamości (NOWE)

### 3.1. Problem

Dziś „kto” ma trzy postaci (audyt R7):
- id konta albo `f:<id firmy>` w banku;
- `podmioty.id` w giełdzie, łączone z kontem po nazwie postaci;
- napis `firma_id` w `ttd_trasy`.

Kasa NPC leży w `ttd_swiat.wl[]` poza jakimkolwiek rejestrem (R11). Obiekty Economy 2.0 potrzebują właściciela, zarządcy i posiadacza towaru, a każdy z nich może być graczem, firmą, NPC, frakcją albo Imperium.

### 3.2. Decyzja

Jeden rejestr na świat (w bazie świata, bo gospodarka jest per świat — R6). Klucz to para (`rodzaj`, `id`):

| `rodzaj` | `id` | Skąd |
|---|---|---|
| `gracz` | id konta (`uzytkownicy.id`) | konto, wiersz zakładany leniwie przy pierwszej czynności gospodarczej gracza w danym świecie |
| `firma` | id z dokumentu `firmy` (napis z `id()`) | `firmy_graczy.id`, wiersz zakładany przy założeniu firmy (także przez `firmy_npc_uzgodnij` dla spółek CDEX) |
| `npc` | stały kod, np. symbol spółki albo `k:<nr>` armatora z `ttd_swiat.wl` | flota świata (część 3/4 zdecyduje, czy armatorzy dostają rachunki) |
| `frakcja` | kod frakcji | MG |
| `imperium` | `imperium` (jeden wiersz) | migracja |
| `swiat` | `swiat` (jeden wiersz) | migracja. „Nikt”, czyli właściciel porzuconych obiektów i źródło korekt MG. |

```sql
CREATE TABLE gosp_podmioty (
  rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL,
  id VARCHAR(40) NOT NULL,
  nazwa VARCHAR(160) NOT NULL COMMENT 'tylko do wyświetlania, nigdy do łączenia',
  status ENUM('aktywny','zawieszony','zlikwidowany') NOT NULL DEFAULT 'aktywny',
  utworzono_s BIGINT NOT NULL,
  PRIMARY KEY (rodzaj, id),
  KEY ix_gosp_podmioty_nazwa (nazwa)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

Uzasadnienie:
- Klucz obcy (`*_rodzaj`, `*_id`) → `gosp_podmioty` daje integralność bez napisów `f:<id>`. Część 4 może zawiesić na nim rachunek (`rachunek` = podmiot).
- `id` VARCHAR(40) mieści id konta, 12-znakowe id firmy i kody NPC.
- Gracz też ma wiersz, choć jego konto leży w bazie głównej. Klucza obcego między bazami nie ma, więc rejestr w bazie świata jest jedynym miejscem, gdzie kontrola integralności jest możliwa. Funkcja `gosp_podmiot_gracza($uid)` sprawdza konto i zakłada wiersz (`INSERT IGNORE`).
- **Nie** przejmujemy tabeli `podmioty` (giełda, BIGINT AUTO_INCREMENT, łączenie po nazwie). Jej powiązanie z rejestrem rozstrzyga część 4 (lista w 12.2).

### 3.3. Funkcje (w nowym module, zob. 8.7)

- `gosp_podmiot(string $rodzaj, string $id): array` — odczyt; błąd 404, gdy nie ma wiersza.
- `gosp_podmiot_gracza(array $u): array` — `INSERT IGNORE` + odczyt.
- `gosp_podmiot_firmy(string $fid): array` — `INSERT IGNORE` z nazwą z dokumentu `firmy`. Wołana z `firmy.php` przy zakładaniu firmy (ROZBUDOWA, jedna linia) i leniwie dla firm istniejących.
- `gosp_moze(array $u, array $obiekt, string $zakres): bool` — uprawnienia (4.3).

---

## 4. Model własności obiektu (rozdz. 5)

### 4.1. Pięć ról

| Rola | Kolumna | Ile | Co może | Ocena |
|---|---|---|---|---|
| Właściciel | `wlasciciel_*` w `gosp_obiekty` | dokładnie 1 | sprzedać, wydzierżawić, przekazać zarządzanie, porzucić, rozbudować (zlecenie), zmienić finansującego | NOWE (dziś rola `wlasciciel` jest tylko w firmie) |
| Zarządca operacyjny | `zarzadca_*` w `gosp_obiekty` | dokładnie 1 | kolejka produkcji, moc, minimalne zapasy, sprzedaż i wydanie towaru, rezerwacje, nadawanie uprawnień pracownikom | NOWE |
| Operator | `operator_*` w `gosp_obiekty` (NULL = zarządca) | 0–1 | prowadzi codzienną pracę z ramienia zarządcy (np. NPC-kierownik albo firma na koncesji Imperium): kolejka i wydanie towaru, bez zmiany umów i uprawnień | NOWE |
| Uprawnieni pracownicy | `gosp_obiekty_uprawnienia` | 0–n | zakresy: `podglad`, `magazyn` (przyjęcie/wydanie), `produkcja` (kolejka), `sprzedaz` | NOWE |
| Podmiot finansujący | `finansujacy_*` w `gosp_obiekty` (NULL = zarządca) | 0–1 | jego rachunek pokrywa koszty obiektu; przychody idą do posiadacza towaru (część 3/4) | NOWE |

Zasada z zadania „jeden obiekt = jeden aktywny zarządca operacyjny” jest wymuszona strukturą (jedna kolumna, `NOT NULL`), a nie kodem.

Firma jako zarządca: gracz działa w imieniu firmy według swojej roli w dokumencie `firmy` (`firma_rola`, ISTNIEJE). `wlasciciel` i `menedzer` firmy mają pełne prawa zarządcy, a `pracownik` ma zakres `podglad` + `magazyn` *[założenie: to samo podejście co `TTD_ROLE_ZARZADU`]*.

### 4.2. Tabela obiektów — rozbudowa `gosp_obiekty` (ROZBUDOWA)

Dziś są dwa byty, które opisują „obiekt gospodarczy”:
- `gosp_obiekty`: ok. 100 obiektów tła NPC (103 id w migracjach) z rodzajem i zużyciem, bez stanu;
- `firmy…dane.zaklady[]`: etykieta {id, nazwa, typ} w dokumencie.

Opcje:

| Opcja | Zalety | Wady |
|---|---|---|
| A. Nowa tabela `gosp_zaklady` obok `gosp_obiekty` | tło nietknięte | dwa rejestry obiektów na mapie, radarze i w publicznych danych; gracz przejmujący hutę tła musiałby „przenieść” obiekt |
| **B. Rozbudowa `gosp_obiekty` o kolumny gry, tło jako `tryb = 'tlo'`** | jeden rejestr, mapa i radar (`gosp_obiekty_mapy`) od razu widzą obiekty graczy; MG może później „ożywić” obiekt tła (przejęcie, nacjonalizacja) zmianą trybu | trzeba dodać AUTO_INCREMENT do `id` i domyślne wartości dla ok. 100 wierszy tła |

**Rekomendacja: B.** Lista `zaklady[]` w dokumencie `firmy` przestaje być źródłem i do wygaszenia (rozdz. 13).

```sql
ALTER TABLE gosp_obiekty
  MODIFY id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  ADD COLUMN planeta_id INT UNSIGNED NULL COMMENT 'mapa_planety.id; kolumna planeta (nazwa) zostaje dla tła i odczytów',
  ADD COLUMN tryb ENUM('tlo','wylonione','gra') NOT NULL DEFAULT 'tlo' COMMENT 'tlo = obiekt NPC bez stanu (jak dziś); wylonione = wiersz obiektu z produkcji planety, prowadzony przez NPC, liczony w tle; gra = pełna symulacja',
  ADD COLUMN wylonienie VARCHAR(80) NULL COMMENT 'klucz obiektu wyłonionego: <planeta_id>:<towar>:<nr>, a dla następnej kopalni <planeta_id>:<towar>:<nr>:<pokolenie> (4.5, 4.5.8); NULL = obiekt nazwany z migracji albo zbudowany',
  ADD COLUMN towar_glowny VARCHAR(40) NULL COMMENT 'towar, którego produkcję planety obiekt przejmuje (4.5); NULL dla terminali portu i elektrowni (4.5.3)',
  ADD COLUMN udzial DECIMAL(10,9) NULL COMMENT 'ułamek puli planety, który obiekt wyłoniony przejmuje od tła, gdy tryb = gra: produkcji towar_glowny, ruchu portu (port) albo mocy elektrowni (elektrownia)',
  ADD COLUMN udzial_do_s BIGINT NULL COMMENT 'chwila, od której udział wraca do tła, bo odkryto następne złoże (4.5.8); NULL = bez końca',
  ADD COLUMN grupa_zasilania ENUM('imperium','szpitale','przemysl','cywile') NULL COMMENT 'nadpisanie MG; NULL = według właściciela i profilu (6.4.2)',
  ADD COLUMN profil VARCHAR(30) NULL COMMENT 'gosp_profile.kod; NULL tylko dla tła bez przypisanego profilu',
  ADD COLUMN poziom TINYINT UNSIGNED NOT NULL DEFAULT 1,
  ADD COLUMN status ENUM('projekt','budowa','aktywny','wstrzymany','zawieszony','zajety','porzucony','zniszczony') NOT NULL DEFAULT 'aktywny',
  ADD COLUMN status_powod VARCHAR(200) NOT NULL DEFAULT '',
  ADD COLUMN wlasciciel_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL DEFAULT 'swiat',
  ADD COLUMN wlasciciel_id VARCHAR(40) NOT NULL DEFAULT 'swiat',
  ADD COLUMN zarzadca_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL DEFAULT 'swiat',
  ADD COLUMN zarzadca_id VARCHAR(40) NOT NULL DEFAULT 'swiat',
  ADD COLUMN operator_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NULL,
  ADD COLUMN operator_id VARCHAR(40) NULL,
  ADD COLUMN finansujacy_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NULL,
  ADD COLUMN finansujacy_id VARCHAR(40) NULL,
  ADD COLUMN moc_ustawiona TINYINT UNSIGNED NOT NULL DEFAULT 100 COMMENT '% mocy wybrany przez zarządcę',
  ADD COLUMN moc_limit TINYINT UNSIGNED NOT NULL DEFAULT 100 COMMENT '% mocy dopuszczony przez system (finanse — część 4, wydarzenia, MG)',
  ADD COLUMN personel SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN pojemnosc_we_t DECIMAL(16,3) NULL COMMENT 'NULL = z profilu i poziomu; wartość = nadpisanie MG',
  ADD COLUMN pojemnosc_wy_t DECIMAL(16,3) NULL,
  ADD COLUMN rozliczono_s BIGINT NULL COMMENT 'stan obiektu (magazyn, złoże, kolejka) policzony do tej chwili świata',
  ADD COLUMN wersja INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'rośnie przy każdym zapisie — wykrywa nieaktualne formularze',
  ADD COLUMN zalozono_s BIGINT NULL,
  ADD UNIQUE KEY uq_gosp_obiekty_wylonienie (wylonienie),
  ADD KEY ix_gosp_obiekty_udzial (planeta_id, towar_glowny, profil, tryb),
  ADD KEY ix_gosp_obiekty_rozliczenie (tryb, status, rozliczono_s),
  ADD KEY ix_gosp_obiekty_zarzadca (zarzadca_rodzaj, zarzadca_id),
  ADD KEY ix_gosp_obiekty_wlasciciel (wlasciciel_rodzaj, wlasciciel_id),
  ADD CONSTRAINT fk_gosp_obiekty_wl FOREIGN KEY (wlasciciel_rodzaj, wlasciciel_id) REFERENCES gosp_podmioty (rodzaj, id),
  ADD CONSTRAINT fk_gosp_obiekty_za FOREIGN KEY (zarzadca_rodzaj, zarzadca_id) REFERENCES gosp_podmioty (rodzaj, id),
  ADD CONSTRAINT fk_gosp_obiekty_op FOREIGN KEY (operator_rodzaj, operator_id) REFERENCES gosp_podmioty (rodzaj, id),
  ADD CONSTRAINT fk_gosp_obiekty_fi FOREIGN KEY (finansujacy_rodzaj, finansujacy_id) REFERENCES gosp_podmioty (rodzaj, id),
  ADD CONSTRAINT fk_gosp_obiekty_pl FOREIGN KEY (planeta_id) REFERENCES mapa_planety (id),
  ADD CONSTRAINT fk_gosp_obiekty_pr FOREIGN KEY (profil) REFERENCES gosp_profile (kod);
```

Migracja danych: `UPDATE gosp_obiekty o JOIN mapa_planety p ON p.nazwa = o.planeta SET o.planeta_id = p.id` (jednorazowo; nazwy planet są UNIQUE). Obiekty tła dostają `tryb = 'tlo'`, właściciela i zarządcę `swiat` oraz profil według mapy z 5.3. **Tło nie ma stanu magazynu ani rozliczania**: zachowuje się dokładnie jak dziś (linie NPC, zużycie z `gosp_zuzycie`). Kolumna `planeta` (nazwa) zostaje, bo czytają ją `gospodarka.php` i `publiczne.php`. Nowe obiekty mają obie kolumny, a spójność pilnuje funkcja zapisu.

**Moc efektywna** = `min(moc_ustawiona, moc_limit) / 100`. Dwa pola zamiast jednego, bo zarządca i system muszą móc dławić obiekt niezależnie. Gdy finanse zdejmą limit (część 4), wraca wybór zarządcy bez pamiętania „co było”.

### 4.3. Uprawnienia, umowy, historia (NOWE)

```sql
CREATE TABLE gosp_obiekty_uprawnienia (
  obiekt_id INT UNSIGNED NOT NULL,
  podmiot_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL,
  podmiot_id VARCHAR(40) NOT NULL,
  zakres SET('podglad','magazyn','produkcja','sprzedaz') NOT NULL,
  nadal_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL,
  nadal_id VARCHAR(40) NOT NULL,
  od_s BIGINT NOT NULL,
  PRIMARY KEY (obiekt_id, podmiot_rodzaj, podmiot_id),
  KEY ix_gosp_upr_podmiot (podmiot_rodzaj, podmiot_id),
  FOREIGN KEY (obiekt_id) REFERENCES gosp_obiekty (id) ON DELETE CASCADE,
  FOREIGN KEY (podmiot_rodzaj, podmiot_id) REFERENCES gosp_podmioty (rodzaj, id)
);

-- Dzierżawa, koncesja, przekazanie zarządu: czasowe przypisanie roli zarządcy/operatora innemu podmiotowi.
CREATE TABLE gosp_obiekty_umowy (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  obiekt_id INT UNSIGNED NOT NULL,
  rodzaj ENUM('dzierzawa','koncesja','zarzad') NOT NULL,
  strona_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL COMMENT 'kto dostaje rolę',
  strona_id VARCHAR(40) NOT NULL,
  rola ENUM('zarzadca','operator') NOT NULL,
  od_s BIGINT NOT NULL,
  do_s BIGINT NULL COMMENT 'NULL = bezterminowo',
  stawka_kr_doba DECIMAL(14,2) NULL COMMENT 'rozlicza część 4',
  udzial_proc DECIMAL(5,2) NULL COMMENT 'koncesja: udział przychodu dla właściciela — część 4',
  poprzedni_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL COMMENT 'kto wraca na rolę po końcu umowy',
  poprzedni_id VARCHAR(40) NOT NULL,
  status ENUM('aktywna','zakonczona','zerwana') NOT NULL DEFAULT 'aktywna',
  klucz VARCHAR(64) NOT NULL COMMENT 'klucz idempotencji polecenia',
  UNIQUE KEY uq_gosp_umowy_klucz (klucz),
  KEY ix_gosp_umowy_obiekt (obiekt_id, status, do_s),
  FOREIGN KEY (obiekt_id) REFERENCES gosp_obiekty (id),
  FOREIGN KEY (strona_rodzaj, strona_id) REFERENCES gosp_podmioty (rodzaj, id)
);

-- Każda zmiana ról i statusu obiektu. Tylko dopisywanie.
CREATE TABLE gosp_obiekty_historia (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  obiekt_id INT UNSIGNED NOT NULL,
  czas_s BIGINT NOT NULL,
  zdarzenie ENUM('zalozenie','sprzedaz','przejecie','dzierzawa_start','dzierzawa_koniec','koncesja_start','koncesja_koniec',
                 'zarzad_przekazany','nacjonalizacja','zawieszenie','wznowienie','zajecie','zwolnienie','bankructwo',
                 'porzucenie','zniszczenie','rozbudowa','korekta_mg') NOT NULL,
  pole VARCHAR(30) NOT NULL DEFAULT '' COMMENT 'wlasciciel / zarzadca / operator / finansujacy / status / poziom',
  bylo VARCHAR(80) NOT NULL DEFAULT '' COMMENT 'np. firma:4f1c2a9b0d3e',
  jest VARCHAR(80) NOT NULL DEFAULT '',
  kto_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL,
  kto_id VARCHAR(40) NOT NULL,
  mg TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = działanie MG',
  powod VARCHAR(300) NOT NULL DEFAULT '',
  klucz VARCHAR(64) NULL,
  UNIQUE KEY uq_gosp_hist_klucz (klucz, pole),
  KEY ix_gosp_hist_obiekt (obiekt_id, czas_s)
);
```

Kolumny `bylo`/`jest` to jedyne miejsce, gdzie podmiot jest napisem `rodzaj:id`. To historia tylko do odczytu, nie klucz do łączenia.

### 4.4. Operacje na własności

Każda operacja to **jedna transakcja SQL**. Blokady idą w stałej kolejności (8.6). Każda ma klucz idempotencji `klucz` (z formularza, UUID przeglądarki). Powtórzone żądanie z tym samym kluczem zwraca wynik pierwszego (`UNIQUE` w historii albo umowach), więc niczego nie wykonuje drugi raz.

| Operacja | Kto | Skutek w danych | Pieniądze (część 4) | Ocena |
|---|---|---|---|---|
| **Zakup obiektu wyłonionego** (główna droga, 4.5) | dowolna firma albo gracz; profil firmy niczego nie ogranicza | materializacja wiersza (jeśli go nie ma), `wlasciciel = zarzadca = kupujący`, `tryb = 'gra'`, `rozliczono_s = t`; udział przechodzi z tła do obiektu | cena od NPC (część 4) | NOWE |
| **Budowa od zera** (droga uzupełniająca) | gracz/firma (z licencją profilu, 5.2), MG | `INSERT gosp_obiekty` (`status = 'projekt'` → `budowa` → `aktywny`, 10.7); **dodaje** zdolność planecie, nie odejmuje od tła. Kopalnia wymaga wolnego złoża (9.7). | koszt budowy | NOWE |
| **Sprzedaż** | właściciel | `wlasciciel_* = kupujący`. Jeśli zarządcą był sprzedający, zarządca też przechodzi. Aktywne umowy zostają (kupujący przejmuje je z obiektem). Towar zarządcy w magazynie przechodzi z obiektem tylko przy sprzedaży „z zapasem” (flaga w poleceniu), inaczej zostaje do wywiezienia (7.8). | cena, rozliczenie przez księgę | NOWE |
| **Przejęcie** | podmiot uprawniony decyzją: bankructwo (część 4), wyrok MG, zakup udziałów (część 4) | jak sprzedaż, ale bez zgody właściciela; wpis `przejecie` z powodem | wg tytułu przejęcia | NOWE |
| **Dzierżawa** | właściciel ↔ dzierżawca | `gosp_obiekty_umowy` (`rola = 'zarzadca'`), `zarzadca_* = dzierżawca`. Po `do_s` silnik (8.3) przywraca `poprzedni_*` w chwili `do_s`. | czynsz `stawka_kr_doba` | NOWE |
| **Koncesja** | Imperium/frakcja jako właściciel → operator | umowa `rola = 'operator'` albo `zarzadca`, z `udzial_proc` | udział w przychodzie | NOWE |
| **Nacjonalizacja** | MG (albo Imperium przez ISB — część 4) | `wlasciciel = imperium`; zarządca bez zmian albo `imperium`; aktywne umowy `zerwana`; wpis z powodem | odszkodowanie (lub brak) | NOWE |
| **Przekazanie zarządzania** | właściciel | `zarzadca_* = nowy` (bezterminowo) albo umowa `zarzad` z terminem | — | NOWE |
| **Zawieszenie** | zarządca (`wstrzymany`), MG/ISB (`zawieszony`) | silnik liczy stan do chwili zawieszenia, potem obiekt stoi: nie wydobywa i nie produkuje, magazyn zostaje. Rezerwacje zostają (transport może odebrać towar, chyba że MG ustawi blokadę, 7.6). | koszty stałe dalej biegną (część 4 decyduje o obniżce w postoju) | NOWE |
| **Zajęcie** | MG, ISB, komornik (część 4) | `status = 'zajety'`, blokada `zajecie` na całym magazynie (7.6). Zarządca widzi obiekt, ale nie może wydać towaru. | — | NOWE |
| **Bankructwo** | część 4 | `status = 'zajety'`, potem przejęcie albo porzucenie | — | punkt styku |
| **Porzucenie** | właściciel albo automat części 4 | `wlasciciel = zarzadca = swiat`, `status = 'porzucony'`, umowy zerwane; towar zostaje w magazynie jako własność `swiat` (do licytacji/przejęcia MG, część 3/4). Obiekt wyłoniony z niewyczerpanym złożem wraca do `tryb = 'wylonione'` (4.5.5), a z wyczerpanym zostaje w `gra` jako `porzucony` (4.5.8). | zobowiązania zostają przy byłym właścicielu (część 4) | NOWE |
| **Sprzedaż do NPC** | właściciel obiektu wyłonionego | jak sprzedaż, kupujący = NPC planety (`swiat`), `tryb = 'wylonione'`, udział wraca do tła od chwili sprzedaży. Kopalni z wyczerpanym złożem NPC nie kupuje (4.5.8). | cena skupu NPC (część 4) | NOWE |

Przykład: sprzedaż kopalni w JSON polecenia (endpointy dokładnie opisze część 5):

```json
POST api/?a=gosp_obiekt_przekaz
{ "klucz": "6f0e…", "obiekt": 214, "wersja": 37, "rodzaj": "sprzedaz",
  "komu": {"rodzaj": "firma", "id": "a81c3f2e9b10"}, "z_zapasem": true, "cena": 1800000 }
→ { "ok": true, "obiekt": 214, "wersja": 38, "historia": [9912, 9913] }
```

`wersja` chroni przed formularzem otwartym na nieaktualnym stanie (409 przy niezgodności).

### 4.5. Skąd biorą się obiekty: wyłanianie z produkcji planety (NOWE)

#### 4.5.1. Zasada (decyzja autora, O1)

Obiekty nie powstają głównie od zera. **Wyłaniają się z „szumu”** produkcji planety. Jeśli planeta X produkuje 5 mln t metalu na dobę (`gosp_rynek.produkcja_t_doba`), to stoją na niej setki kopalń i hut NPC, a gracz może kupić jedną z nich. Specjalizacja firmy (`PROFILE_FIRM`) niczego tu nie ogranicza: każda firma może kupić kopalnię czy hutę. Specjalizacja wybiera tylko pakiet startowy (5.3).

Wymagania techniczne:
1. Nie zapisujemy setek tysięcy wierszy. Obiekty wyłonione są **liczone** z danych planety i ziarna, a wiersz w `gosp_obiekty` powstaje dopiero wtedy, gdy jest potrzebny (materializacja, 4.5.4).
2. Lista jest **deterministyczna**: ta sama planeta zawsze pokazuje te same obiekty z tymi samymi nazwami i wielkościami. To samo podejście co kapitanowie w portach (`ttd_los`, `ttd_kapitan_losuj`: `crc32` z klucza, ISTNIEJE).
3. **Suma się zgadza**: średnia produkcja tła planety plus nominalna produkcja obiektów prowadzonych przez graczy = produkcja planety. Obiekt gracza przejmuje swój udział z tła, a nie dodaje go drugi raz. Jedyny wyjątek to czas między wyczerpaniem kopalni a odkryciem następnego złoża (4.5.8).

#### 4.5.2. Słownik wyłaniania (NOWE)

Który towar wyłania jaki obiekt i jak duży jest obiekt typowy:

```sql
CREATE TABLE gosp_wylanianie (
  towar VARCHAR(40) NOT NULL PRIMARY KEY,
  profil VARCHAR(30) NOT NULL COMMENT 'kopalnia, wydobycie_gazu, huta, fabryka, przetwornia, elektrownia…',
  receptura VARCHAR(40) NULL COMMENT 'dla profili przetwórczych: receptura obiektu po przejęciu; NULL = wydobycie',
  typowa_doba DECIMAL(18,3) NOT NULL COMMENT 'nominalna produkcja obiektu typowego (jedn./dobę)',
  rozrzut DECIMAL(4,2) NOT NULL DEFAULT 0.60 COMMENT 'σ logarytmu wielkości obiektów: 0 = wszystkie równe',
  max_obiektow SMALLINT UNSIGNED NOT NULL DEFAULT 400,
  FOREIGN KEY (towar) REFERENCES gosp_towary (kod),
  FOREIGN KEY (profil) REFERENCES gosp_profile (kod),
  FOREIGN KEY (receptura) REFERENCES gosp_receptury (kod)
);

-- Zamrożony podział (planeta, towar), zapisywany przy PIERWSZEJ materializacji na tej parze.
CREATE TABLE gosp_wylanianie_planet (
  planeta_id INT UNSIGNED NOT NULL,
  pula VARCHAR(40) NOT NULL COMMENT 'kod towaru (gosp_towary.kod) albo port / energia (4.5.3)',
  n SMALLINT UNSIGNED NOT NULL COMMENT 'liczba obiektów',
  suma_wag DECIMAL(20,9) NOT NULL,
  utworzono_s BIGINT NOT NULL,
  PRIMARY KEY (planeta_id, pula),
  FOREIGN KEY (planeta_id) REFERENCES mapa_planety (id)
);
```

Wiersze `gosp_wylanianie` zakłada migracja według kategorii *[kalibracja]*:
- `surowiec` → `kopalnia`;
- gazy i ciecze (`tibanna`, `woda_lod`, `chemikalia`) → `wydobycie_gazu`;
- metale przetworzone (`durastal`, `komponenty_stoczniowe`) → `huta`/`fabryka` z recepturą;
- `zywnosc`, `rolnictwo` → `przetwornia`;
- `technika`, `pojazdy`, `bron` → `fabryka`;
- `luksus`, `kultura`, `medycyna` i towary `unikat = 1` wyłaniają się z małym `max_obiektow` (np. 5–20), bo to rzadkie, cenne zakłady.

Towar bez wiersza się nie wyłania (zostaje czystym tłem).

#### 4.5.3. Algorytm listy (liczony, bez zapisu)

Dla planety P i towaru X z produkcją bazową `Q = gosp_rynek.produkcja_t_doba` (obieg `oficjalny_hurt`, bez mnożnika rozwoju):

```
n  = zamrożone n z gosp_wylanianie_planet, a gdy go nie ma:
     clamp(round(Q / typowa_doba), 1, max_obiektow)
dla i = 1..n:
   z_i   = normalny(ziarno "P:X:i")          — Box–Muller z dwóch crc32 (jak ttd_los)
   w_i   = exp(rozrzut × z_i)
udzial_i = w_i / Σ w_j                       — Σ udzial_i = 1 dokładnie
W0_i     = udzial_i × Q                      — nominalna produkcja obiektu
nazwa_i, jakosc_i (0,7–1,3), lata_zasobu_i (3–15), poziom_i (1–3)  — z tego samego ziarna
```

Przykład *[kalibracja]*: planeta z Q = 2 000 000 t rudy na dobę, `typowa_doba` = 40 000 t, więc n = 50 kopalń. Przy rozrzucie 0,6 udziały wynoszą zwykle od ok. 0,6% do 5%. Kopalnia „typowa” wydobywa ok. 40 000 t, a największa ok. 100 000 t. Na planecie z 5 mln t jest 125 kopalń. **To zastępuje skalę z wersji 1 (O5)**: udział gracza nie jest arbitralnym 1–8% dużego producenta, tylko wynika z podziału produkcji planety.

Koszt policzenia listy to O(n), n ≤ 400 na towar, bez zapytań poza jednym odczytem `gosp_rynek`. Lista planety może iść przez `odpowiedz_publiczna` z TTL. Obiekty już zmaterializowane nakłada się na listę po kluczu `wylonienie` (właściciel, stan).

**Pule bez towaru: terminale portu i elektrownie.** Ten sam algorytm dzieli dwie pule planety, które nie są produkcją towaru:

| Pula | Klucz `wylonienie` | n | `udzial` to ułamek | `towar_glowny` |
|---|---|---|---|---|
| terminale portu (profil `port`) | `P:port:i` | jakość portu planety (`ttd_port_jakosc`, 1–5) | ruchu portu planety: przeładunków i opłat portowych (część 3, 8.7, przydział z udziałów) | **NULL** |
| elektrownie (profil `elektrownia`) | `P:energia:i` | `moc_mw / GOSP_ELEKTROWNIA_TYPOWA_MW` (6.4.4) | mocy elektrowni tła `gosp_energia.moc_mw` | **NULL** |

Pulę wyznacza para (`planeta_id`, `profil`) przy `towar_glowny IS NULL`. Indeks `ix_gosp_obiekty_udzial` (`planeta_id`, `towar_glowny`, `profil`, `tryb`) obsługuje obie postaci zapytania: po towarze (kopalnie, huty, `gosp_zuzycie_tla` w części 3) i po profilu z NULL-em (terminale, elektrownie). Umownych kodów w `towar_glowny` nie ma, bo kolumna jest kluczem towaru i nie powinna zawierać wartości spoza `gosp_towary`. Środkowy człon klucza `wylonienie` (`port`, `energia`) to tylko etykieta puli. Kody `port` i `energia` są zarezerwowane i nie mogą zostać kodami towarów (`mg_towar_zapisz` odmawia), więc klucze się nie zderzą. Tabela `gosp_wylanianie_planet` zapisuje pulę w kolumnie `pula`: kod towaru albo `port` / `energia`. Dlatego ta kolumna nie ma klucza obcego do `gosp_towary`, a poprawność sprawdza funkcja zapisu. To jedyne miejsce, gdzie pula jest napisem *[założenie: prościej niż osobna tabela dla dwóch pul]*.

#### 4.5.4. Materializacja — kiedy powstaje wiersz

Wiersz powstaje **tylko** przy:
- zakupie przez gracza albo firmę;
- działaniu MG na konkretnym obiekcie (podgląd szczegółu z edycją, zmiana parametrów, zniszczenie);
- wydarzeniu, które dotyczy konkretnego obiektu (część 4, np. katastrofa w kopalni).

Odczyt listy i podgląd zwykłego gracza **nie** materializują (liczą z ziarna).

Przebieg, w jednej transakcji:
1. `INSERT IGNORE gosp_wylanianie_planet` (zamrożenie n i Σw przy pierwszym obiekcie na parze P, pula).
2. `INSERT IGNORE gosp_obiekty (... wylonienie = 'P:X:i', tryb = 'wylonione', wlasciciel = zarzadca = swiat, towar_glowny = X, udzial = udzial_i, profil, poziom_i, nazwa_i ...)`, potem `SELECT … FOR UPDATE` po kluczu. Dwa równoległe zakupy tego samego obiektu trafiają w `UNIQUE (wylonienie)`, a drugi widzi już właściciela.
3. Dla kopalni: `INSERT gosp_zloza` z ziarna: `wydajnosc_doba = W0_i`, `jakosc = jakosc_i`, `zasob = Z0 = W0_i × 368 × lata_zasobu_i`. Złoże obiektu NPC nie było dotąd eksploatowane w symulacji, więc startuje pełne *[założenie: prostota; „wiek” kopalni można dodać ziarnem]*.
4. Dla huty/fabryki: pozycja kolejki w trybie `ciagle` z recepturą z `gosp_wylanianie.receptura`. Magazyny startują puste.

Zamrożenie n chroni sumę. Gdyby MG zmienił Q migracją, udziały (ułamki) dalej sumują się do 1, a zmienia się tylko produkcja tła.

#### 4.5.5. Tryby i bilans produkcji planety

| Tryb | Kto prowadzi | Liczony w tle planety? | Symulacja (rozdz. 8) |
|---|---|---|---|
| (brak wiersza) | NPC | tak | nie |
| `wylonione` | NPC (`swiat`), wiersz istnieje | tak | nie; złoże i magazyn zamrożone |
| `gra` | gracz, firma albo podmiot prowadzony przez MG | **nie**: udział odjęty od tła | tak |

```
produkcja_tla(P, X, t) = Q × (1 + rozwoj(P)) × (1 − Σ udzial obiektów P, X w trybie 'gra',
                          dla których udzial_do_s IS NULL albo udzial_do_s > t)             — bez E i bez wahań
```

Funkcja `gosp_produkcja_tla()` zastępuje odczyt `produkcja_t_doba` w `ttd_rynek_bazowy` (ROZBUDOWA; wpięcie w części 3). **Zwraca wartość bez współczynnika zasilania E.** E (6.4) stosuje dopiero rynek, w jednym miejscu: część 3, 4.6 mnoży przez E zarówno `gosp_produkcja_tla()`, jak i `gosp_zuzycie_tla()` (część 3, 4.5). Funkcja zależy więc tylko od danych rynku, trybów obiektów i chwili `udzial_do_s`, a nie od węzła energetycznego, i nie trzeba rozliczać energii, żeby ją policzyć. Produkcja obiektów graczy wchodzi na rynek dopiero przez sprzedaż (część 3). Planeta, której kopalnie przejęli gracze, ma więc tyle podaży, ile gracze faktycznie wywiozą i sprzedadzą. O to chodzi w rozgrywce.

Przejścia:
- **NPC → gracz** (zakup): `tryb = 'gra'` od chwili zakupu, a udział znika z tła w tej samej chwili.
- **gracz → gracz**: tryb się nie zmienia.
- **gracz → NPC** (sprzedaż do NPC, porzucenie): `tryb = 'wylonione'`, udział wraca do tła, złoże zostaje zamrożone w stanie z chwili zmiany. **Wyjątek:** obiekt z wyczerpanym złożem nie wraca do NPC. Zostaje w `gra` (po porzuceniu jako `porzucony`), a zdolność planety odtwarza nowa kopalnia w tle (4.5.8).

Rozwój planety (`ttd_rozwoj`, ISTNIEJE) mnoży tylko tło, a obiekty graczy rosną własną rozbudową. Tak jest prościej i każdy przyrost ma jedną przyczynę.

#### 4.5.6. Obiekty nazwane i budowane

- **Ok. 100 obiektów nazwanych z migracji** (`tryb = 'tlo'`, np. huty Kuat) zostają punktami orientacyjnymi tła (zużycie, linie NPC). Nie biorą udziału w podziale produkcji. MG może jeden z nich „ożywić” jako obiekt gry, ale wtedy sam ustala jego udział (`towar_glowny`, `udzial`).
- **Budowa od zera** zostaje (4.4, 10.7). Dodaje nową zdolność ponad produkcję planety, więc niczego nie odejmuje od tła. Jest droższa niż zakup typowego obiektu, bo inaczej nikt by nie kupował *[kalibracja w części 4]*.

#### 4.5.7. Kopalnie i huty mogą należeć do spółek NPC

W etapie 1 właścicielem wszystkich obiektów wyłonionych jest `swiat` (anonimowy rynek NPC). Później część 4 może przypisać pulę obiektów planety do spółek CDEX (`firmy_npc`), np. „30% kopalń Kuat należy do KDY”. Kupno obiektu od spółki byłoby wtedy transakcją ze spółką. Podział jest deterministyczny (ziarno), więc też nie wymaga wierszy.

#### 4.5.8. Wyczerpane kopalnie, nowe złoża i wahania (decyzja autora, O7)

Autor (18|12|16): „zróbmy tak, że jak jedna się wyczerpuje ktoś znajduje drugą nową i produkcja jest w miare stabilna, ale fluktuuje”. Planeta nie traci więc trwale zdolności wydobywczej. Składają się na to dwa mechanizmy, oba liczone z ziarna i czasu świata.

**1. Następne złoże.** Gdy złoże kopalni wyłonionej w trybie `gra` wyczerpuje się w chwili `t_w` (9.4), ktoś po pewnym czasie odkrywa nowe:

```
opoznienie  = 20 + ttd_los(klucz następcy, 'odkrycie', 71)      [doby świata: 20–90, średnio 55]   [kalibracja]
udzial_do_s = t_w + opoznienie × 86 400
```

- Silnik zapisuje `udzial_do_s` w tej samej transakcji, w której złoże dostaje status `wyczerpane`. Od tej chwili udział starej kopalni przestaje być odejmowany od tła (wzór w 4.5.5), czyli wydobywa go nowa kopalnia NPC.
- Między `t_w` a `udzial_do_s` planeta produkuje mniej o ten udział. To widoczny dołek, a nie trwała strata.
- **Nowa kopalnia należy do tła, a nie do gracza, który wyczerpał starą** *[założenie: inaczej byłoby to darmowe złoże]*. Stoi na tym samym miejscu listy (4.5.3), więc ma ten sam `udzial_i` i `W0_i`, a Σ udziałów dalej wynosi 1. Klucz następcy to `P:X:i:2`, potem `P:X:i:3` i dalej. Nazwa, jakość, poziom i `lata_zasobu` są losowane z nowego klucza. Każdy, także poprzedni właściciel, może ją kupić na zwykłych warunkach (4.4), a wiersz i złoże powstają dopiero przy materializacji (4.5.4).
- **Wyczerpany obiekt gracza zostaje wyczerpany** *[założenie]*: właściciel dalej ma budynek i magazyn (9.6) i dalej płaci koszty stałe, dopóki go nie porzuci. NPC takiej kopalni nie kupuje, bo udział wróciłby do tła dwa razy. Przy windykacji bez oferty w przetargu zostaje `porzucony`, bez ceny odkupu (część 4, 6.4).
- Lista obiektów (4.5.3) pokazuje dla każdego miejsca najnowsze pokolenie. W czasie poszukiwań miejsce ma stan „złoże wyczerpane, trwają poszukiwania” i nie jest na sprzedaż. Dokładnego dnia odkrycia gracz nie widzi.
- MG odnawia starą kopalnię akcją `mg_zloze_zapisz`. Przed `udzial_do_s` odnowienie kasuje tę chwilę i następca nie powstaje. Po niej następca już działa, więc odnowiona kopalnia dodaje zdolność ponad Q, jak budowa od zera.

Mechanizm nie dotyczy kopalń bez udziału w produkcji planety (zbudowanych od zera, 4.5.6) ani złóż odnawialnych, które się nie wyczerpują.

**2. Wahania tła.** Anonimowe kopalnie NPC też się wyczerpują i są zastępowane, ale nie symulujemy ich pojedynczo. Ich łączny skutek to mnożnik wokół 1, tylko dla towarów wydobywanych (`gosp_wylanianie.receptura IS NULL`):

```
wahania(P, X, t) = 1 + A × s(t)
A    = clamp(0,30 / √n, 0,02, 0,10)                          n = liczba kopalń z 4.5.3               [kalibracja]
v_j  = (ttd_los('P:X:wahania', j, 2001) − 1000) / 1000       węzeł co 40 dób, v_j w [−1, 1]
s(t) = v_j + (v_(j+1) − v_j) × m / 8                         j = nr okresu 40 dób, m = nr okresu 5 dób w nim (0–7)
```

Im więcej kopalń, tym mniejsze wahania: n = 9 i mniej daje ±10%, n = 50 ±4,2%, n = 125 ±2,7%. Mnożnik zmienia się schodkiem co 5 dób świata, najwyżej o A/4. Średnia `v_j` wynosi 0, więc nie ma dryfu. Nie ma też zapisu ani stanu: to czysta funkcja czasu, jak kurs CDEX.

Wahania wchodzą **tylko** do ceny (`poziom₀`, część 3, 4.5) i do produkcji pokazywanej na karcie planety. Chłonność skupu, PKB, udziały i W0 kupowanych kopalń liczą się ze średniej. Dzięki temu schodki nie są zdarzeniami rynku, a zakup kopalni nie zmienia PKB (T10 części 4). Produkcji obiektów graczy wahania nie dotyczą.

**Ten sam wynik z cronem i bez.** `t_w` wynika ze wzoru (9.4), a nie z chwili rozliczenia. Opóźnienie ma co najmniej 20 dób, więc obiekt rozliczony do T − 20 dób lub dalej zna już każde odkrycie ≤ T. Dla kopalń z `rozliczono_s < T − 20 dób` rozliczenie rynku najpierw liczy `t_w` przez `gosp_obiekt_podglad` (8.3, bez zapisu). Chwila `udzial_do_s` jest zdarzeniem na osi czasu rynku (część 3, 6.3).

**Przykład.** Planeta z Q = 2 000 000 t rudy na dobę i n = 50. Kopalnia gracza ma udział 2% (40 000 t) i wyczerpuje się w dobie 1 000, a opóźnienie z ziarna to 55 dób. Dopóki działała, tło dawało średnio 1 960 000 t. Między dobą 1 000 a 1 055 planeta ma tylko tło, czyli o 2% mniej niż zwykle. Od doby 1 055 tło daje znowu 2 000 000 t z wahaniami do ±4,2%.

---

## 5. Profile gospodarcze (rozdz. 6)

### 5.1. Model (NOWE)

Profil to szablon obiektu. Wartości liczbowe zależne od poziomu leżą w osobnej tabeli, żeby rozbudowa była danymi, a nie kodem.

```sql
CREATE TABLE gosp_profile (
  kod VARCHAR(30) NOT NULL PRIMARY KEY,
  nazwa VARCHAR(80) NOT NULL,
  rodzaj ENUM('wydobycie','przetworstwo','produkcja','skladowanie','handel','transport','wojsko','energetyka') NOT NULL,
  grupa_zasilania ENUM('imperium','szpitale','przemysl','cywile') NOT NULL DEFAULT 'przemysl' COMMENT 'kolejność przy niedoborze energii (6.4.2)',
  miejsce SET('powierzchnia','pierscien','orbita') NOT NULL DEFAULT 'powierzchnia',
  typy_planet SET('pustynna','lodowa','oceaniczna','lesna','wulkaniczna','gazowa','miasto','bagienna','skalista') NULL COMMENT 'NULL = każda; planety_gry.typ_planety',
  urbanizacja_min ENUM('brak','niska','wysoka') NOT NULL DEFAULT 'brak',
  wymaga_portu TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'min. ttd_port_jakosc (0 = bez wymogu)',
  warunki_magazynu SET('zwykly','chlodzony','cisnieniowy','zabezpieczony','plynny') NOT NULL DEFAULT 'zwykly',
  licencja VARCHAR(40) NULL COMMENT 'kod licencji wymaganej do założenia/prowadzenia — słownik i wydawanie: część 4 (ISB)',
  kategorie_wejscia VARCHAR(300) NOT NULL DEFAULT '' COMMENT 'lista kategorii gosp_kategorie przyjmowanych do magazynu we (pusta = wg receptur)',
  poziom_maks TINYINT UNSIGNED NOT NULL DEFAULT 5,
  postoj_przy_rozbudowie DECIMAL(3,2) NOT NULL DEFAULT 0.50 COMMENT 'moc w czasie rozbudowy',
  dla_graczy TINYINT(1) NOT NULL DEFAULT 1 COMMENT '0 = tylko NPC/Imperium/MG (dziś: baza wojskowa i zarezerwowany profil kryształów)',
  opis VARCHAR(400) NOT NULL DEFAULT ''
);

CREATE TABLE gosp_profile_poziomy (
  profil VARCHAR(30) NOT NULL,
  poziom TINYINT UNSIGNED NOT NULL,
  pojemnosc_we_t DECIMAL(16,3) NOT NULL,
  pojemnosc_wy_t DECIMAL(16,3) NOT NULL,
  wydajnosc DECIMAL(6,3) NOT NULL DEFAULT 1 COMMENT 'mnożnik tempa wydobycia/produkcji',
  personel_wymagany SMALLINT UNSIGNED NOT NULL,
  energia_mw DECIMAL(10,2) NOT NULL DEFAULT 0 COMMENT 'pobór przy pełnej mocy — koszt w części 4',
  utrzymanie_kr_doba DECIMAL(14,2) NOT NULL DEFAULT 0 COMMENT 'czynsz/konserwacja/ochrona — pobiera część 4',
  koszt_budowy_kr DECIMAL(16,2) NOT NULL COMMENT 'dla poziomu 1: budowa, dla wyższych: rozbudowa z poprzedniego',
  czas_budowy_s INT UNSIGNED NOT NULL,
  PRIMARY KEY (profil, poziom),
  FOREIGN KEY (profil) REFERENCES gosp_profile (kod)
);

-- Materiały budowy/rozbudowy (towary dostarczane do magazynu we obiektu, 10.7).
CREATE TABLE gosp_profile_materialy (
  profil VARCHAR(30) NOT NULL,
  poziom TINYINT UNSIGNED NOT NULL,
  towar VARCHAR(40) NOT NULL,
  ilosc DECIMAL(18,3) NOT NULL,
  PRIMARY KEY (profil, poziom, towar),
  FOREIGN KEY (profil, poziom) REFERENCES gosp_profile_poziomy (profil, poziom),
  FOREIGN KEY (towar) REFERENCES gosp_towary (kod)
);
```

**Co profil określa (wymagania z rozdz. 6):**
- wymagane zasoby i produkty wyjściowe: przez receptury (10.2), które wskazują, w jakim profilu działają; kopalnia przez złoże (9);
- wydajność, czas pracy: `wydajnosc` i czas cyklu receptury; obiekty pracują w sposób ciągły, 24 h świata;
- zapotrzebowanie: wynika z kolejki i receptur (10.5), a sygnał dla rynku i transportu daje część 3;
- magazyny i pojemności: kolumny `pojemnosc_*`;
- koszty: `utrzymanie_kr_doba`, `energia_mw`, `personel_wymagany` (stawki płacy: część 4), koszt budowy;
- wymagania infrastrukturalne: `miejsce`, `urbanizacja_min`, `wymaga_portu`;
- licencje: `licencja`;
- rozbudowa: poziomy i materiały;
- ograniczenia planetarne: `typy_planet`, a dla wydobycia dodatkowo istnienie złoża.

### 5.2. Profile (czternaście z zadania + elektrownia) — wartości startowe *[kalibracja]*

Pojemności i koszty podano dla poziomu 1. Każdy kolejny poziom: pojemność ×1,6, wydajność +25%, personel ×1,4, utrzymanie ×1,5, koszt rozbudowy = koszt budowy × 0,8 × poziom.

| Kod | Nazwa | Rodzaj | Ograniczenia | Mag. we / wy (t) | Personel | Utrzymanie kr/doba | Budowa kr / czas | Licencja | Co robi |
|---|---|---|---|---|---|---|---|---|---|
| `kopalnia` | Kopalnia | wydobycie | złoże na planecie; powierzchnia | 0 / 20 000 | 120 | 4 000 | 2 500 000 / 10 dób | — (surowce `unikat`: `wydobycie_strategiczne`) | wydobycie ze złoża (9) |
| `wydobycie_gazu` | Wydobycie gazu i cieczy | wydobycie | `gazowa`, `oceaniczna`, `lodowa`; pierścień/orbita dla gazowych | 0 / 15 000 | 80 | 5 000 | 3 500 000 / 12 dób | — | złoża `tibanna`, `woda_lod`, `chemikalia` |
| `wydobycie_krysztalow` | (zarezerwowany) | wydobycie | — | — | — | — | — | — | **poza zakresem**: kod zarezerwowany, `dla_graczy = 0`, bez poziomów (6.6) |
| `przetwornia` | Zakład przetwórczy | przetworstwo | powierzchnia | 10 000 / 8 000 | 90 | 3 500 | 2 000 000 / 8 dób | — | proste receptury: żywność, chemia, tworzywa |
| `huta` | Huta | przetworstwo | powierzchnia, urbanizacja ≥ niska | 30 000 / 15 000 | 200 | 9 000 | 6 000 000 / 15 dób | — | ruda + węgiel → durastal; złom → durastal |
| `fabryka` | Fabryka | produkcja | urbanizacja ≥ niska | 8 000 / 5 000 | 150 | 7 000 | 5 000 000 / 12 dób | dla `bron`: `produkcja_zbrojeniowa` | części, elektronika, pojazdy |
| `kompleks` | Kompleks przemysłowy | produkcja | urbanizacja wysoka | 40 000 / 25 000 | 600 | 30 000 | 25 000 000 / 30 dób | — | kilka linii naraz (etap późniejszy, 10.8) |
| `stocznia` | Stocznia | produkcja | pierścień/orbita, port ≥ 4 | 50 000 / — | 1 500 | 60 000 | **zakup** jednej z istniejących stoczni (`TTD_STOCZNIE`), cena rzędu setek mln kr *[kalibracja]*; budowa od zera tylko MG | — (ISB może wprowadzić, część 4) | dziś `ttd_swiat.st[]` (`TTD_METALE`); integracja w 10.9 |
| `centrum_handlowe` | Centrum handlowe | handel | urbanizacja wysoka | 5 000 / 5 000 | 60 | 3 000 | 1 500 000 / 6 dób | — | sprzedaż detaliczna konsumentom planety (część 3) |
| `magazyn` | Magazyn | skladowanie | — | 0 / 50 000 (jedna strefa, 7.2) | 20 | 1 200 | 800 000 / 4 doby | — | składowanie własne i na zlecenie |
| `port` | Port kosmiczny (terminal) | transport | zakup: każda planeta (jakość 1–5); budowa od zera: port ≥ 3 | 0 / 100 000 | 300 | 15 000 | **zakup** terminalu: nazwane porty i terminale tła albo terminale wyłonione (liczba = jakość portu planety, 1–5, więc każda planeta ma co najmniej jeden), cena rzędu dziesiątek mln kr *[kalibracja]* | — (ISB może wprowadzić) | przeładunek i opłaty portowe (część 3); jakość portu z `ttd_port_jakosc` (ISTNIEJE) |
| `baza_wojskowa` | Baza wojskowa | wojsko | — | 20 000 / 5 000 | 500 | 20 000 | tylko Imperium/MG | — | odbiorca końcowy (popyt wojska, część 3) |
| `punkt_skupu` | Punkt skupu | handel | — | 0 / 10 000 | 15 | 800 | 400 000 / 3 doby | — | kupuje od wydobywców wg cennika zarządcy (część 3) |
| `punkt_dystrybucji` | Punkt dystrybucji | handel | — | 10 000 / 0 (jedna strefa) | 25 | 1 000 | 600 000 / 3 doby | — | wydaje towar odbiorcom lokalnym (część 3) |
| `baza_transportowa` | Przedsiębiorstwo transportowe | transport | port ≥ 2 | 0 / 5 000 | 40 | 2 500 | 1 000 000 / 5 dób | — | siedziba floty firmy (dziś `dane.ttd.siedziba`); magazyn paliwa i części |
| `elektrownia` | Elektrownia | energetyka | — | paliwo 20 000 / — | 100 | 6 000 | **zakup** jednej z elektrowni planety (6.4) | — | zamienia paliwo na moc dla planety (6.4); sprzedaż energii: część 4 |

Uzasadnienie skali: utrzymanie kopalni (4 000 kr/doba) leży w rzędzie utrzymania jednego średniego frachtowca z `TTD_KLASY` (3 500–6 500 kr/doba). Obiekt kosztuje tyle co statek, którym się z niego wozi. Koszt budowy to w przybliżeniu cena średniego statku (2–6 mln kr). To wszystko są wartości do kalibracji, gdy część 3 policzy marże.

### 5.3. Obiekty tła a profile

| `gosp_obiekty.rodzaj` (tło) | Profil |
|---|---|
| `huta` | `huta` |
| `fabryka`, `zaklad` | `fabryka` |
| `stocznia` | `stocznia` |
| `port`, `terminal` | `port` |
| `sklad_paliwa` | `magazyn` |
| `handel` | `centrum_handlowe` |
| `wojsko` | `baza_wojskowa` |
| `rolnictwo` | `przetwornia` |
| `energetyka` | `elektrownia` (6.4) |
| `szpital` | bez profilu (`NULL`). Zostaje tłem, bo nie ma profilu, który by go opisywał. Zasilanie: grupa `szpitale` (6.4.2). |

**Profil firmy a obiekty (decyzja autora, O1).** Profil firmy (`PROFILE_FIRM`, ISTNIEJE) **nie ogranicza** obiektów: każda firma może kupić kopalnię, hutę, stocznię czy port, jeśli ją na to stać. Specjalizacja wybiera tylko **pakiet startowy**. Dziś istnieje jeden: firma przewozowa w instancjach dostaje 5 statków `TTD_START_KLASA = 'yt1300'` (`ttd_statki_startowe`, `TTD_START_STATKI`). Autor chce „5 najtańszych małych kurierów”, czyli klasę wybieraną z `TTD_KLASY` po cenie, a nie stałą. Pakiety startowe pozostałych specjalizacji (np. drobny udział w kopalni dla `wydobycie`) i ich zakres w grze właściwej ustala część 4 (12.2).

### 5.4. Licencje

Ta część tylko odwołuje się do licencji (`gosp_profile.licencja`, `gosp_towary.licencja` w 6.2). Słownik licencji, ich wydawanie, cofanie i kontrole ISB należą do części 4 (rozdz. 21). Do tego czasu funkcja `gosp_licencja_ma($podmiot, $kod)` zwraca `true` dla MG i dla `NULL`, a dla pozostałych kodów `false`. Obiekty z licencją zakłada więc tylko MG.

---

## 6. Uniwersalny katalog towarów (rozdz. 7)

### 6.1. Decyzja

Katalog = `gosp_towary` (ROZBUDOWA). Uzasadnienie: transport, rynek, PKB, giełda (`gielda_symbol`) i archiwum cen już używają `gosp_towary.kod` (audyt R7, ustalenie P2). Druga tabela zmusiłaby wszystko do przepięcia. `katalog.towary` i `towary` (giełda) nie dostają nowych pól. Ich wygaszenie i powiązanie opisuje rozdz. 13.

### 6.2. Nowe kolumny `gosp_towary`

```sql
ALTER TABLE gosp_towary
  ADD COLUMN jednostka ENUM('t','kg','szt','l','m3') NOT NULL DEFAULT 't' COMMENT 'jednostka ilości we wszystkich tabelach stanu i ruchu',
  ADD COLUMN masa_t DECIMAL(18,9) NOT NULL DEFAULT 1 COMMENT 'masa jednej jednostki w tonach (t → 1, kg → 0,001)',
  ADD COLUMN objetosc_m3 DECIMAL(18,6) NULL COMMENT 'objętość jednostki; NULL = nie ogranicza (część 3 może użyć dla ładowni)',
  ADD COLUMN skladowanie ENUM('zwykly','chlodzony','cisnieniowy','zabezpieczony','plynny') NOT NULL DEFAULT 'zwykly',
  ADD COLUMN transportowalny TINYINT(1) NOT NULL DEFAULT 1 COMMENT '0 = nie opuszcza obiektu (np. półprodukt ciągły)',
  ADD COLUMN handlowy TINYINT(1) NOT NULL DEFAULT 1 COMMENT '0 = nie ma rynku (półprodukty wewnętrzne, odpady bez wartości)',
  ADD COLUMN legalnosc ENUM('wolny','licencja','zakazany') NOT NULL DEFAULT 'wolny',
  ADD COLUMN licencja VARCHAR(40) NULL COMMENT 'kod licencji, gdy legalnosc = licencja (część 4)',
  ADD COLUMN termin_przydatnosci_s BIGINT UNSIGNED NULL COMMENT 'NULL = nie psuje się; inaczej czas świata od wytworzenia do zepsucia partii (7.3a)',
  ADD COLUMN wlasciwosci SET('niebezpieczny','latwopalny','wybuchowy','kruchy','zywy','strategiczny') NOT NULL DEFAULT '',
  ADD COLUMN wycofany TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'nie wolno go tworzyć ani kupować; istniejące stany zostają',
  ADD CONSTRAINT fk_gosp_towary_kat FOREIGN KEY (kategoria) REFERENCES gosp_kategorie (kod);

CREATE TABLE gosp_kategorie (
  kod VARCHAR(40) NOT NULL PRIMARY KEY,
  nazwa VARCHAR(80) NOT NULL,
  skladowanie_domyslne ENUM('zwykly','chlodzony','cisnieniowy','zabezpieczony','plynny') NOT NULL DEFAULT 'zwykly',
  kolejnosc SMALLINT NOT NULL DEFAULT 0
);
-- wiersze: surowiec, przemysl, paliwo, zywnosc, luksus, medycyna, technika, rolnictwo, bron, przyprawy, chemia,
--          budownictwo, pojazdy, tekstylia, kultura (+ nowe: polprodukt, odpad)
```

Wymagania z rozdz. 7 odwzorowane na kolumny:

| Wymaganie | Kolumna | Ocena |
|---|---|---|
| unikalne ID | `kod` | ISTNIEJE |
| nazwa | `nazwa` | ISTNIEJE |
| kategoria | `kategoria` + słownik `gosp_kategorie` | ROZBUDOWA |
| jednostka | `jednostka` | NOWE |
| masa jednostkowa | `masa_t` | NOWE |
| cena bazowa | `cena_bazowa_kr_t` (kr **za tonę**, bez zmiany znaczenia) | ISTNIEJE |
| możliwość składowania | `skladowanie` (warunki) | NOWE |
| możliwość transportowania | `transportowalny`; dziś także `warunki_transportu`, `ladunek_max_t`, `kapitan_min_ranga`, `klasa_transportu` | ROZBUDOWA |
| możliwość przetwarzania | **wyliczana** z receptur (towar jest nakładem w co najmniej jednej aktywnej recepturze). Nie ma kolumny, bo byłaby kopią danych. | NOWE (widok) |
| ograniczenia prawne | `legalnosc`, `licencja`; dziś `kontrabanda` | ROZBUDOWA |
| właściwości specjalne | `wlasciwosci`, `termin_przydatnosci_s`; dziś `unikat` | ROZBUDOWA |

`kontrabanda` zostaje (obieg czarny rynku, część 3) i nie jest tym samym co `legalnosc = 'zakazany'`. Zakazany towar jest nielegalny wszędzie, a kontrabanda to towar, który ma czarny obieg. Część 4 (ISB) może je zbliżyć.

### 6.3. Jednostki i przeliczenia — zasady jednoznaczności

1. **Ilość w każdej tabeli stanu i ruchu** (`gosp_stany`, `gosp_ruchy`, `gosp_rezerwacje`, pozycje receptur, złoża) jest wyrażona **w jednostce towaru** (`gosp_towary.jednostka`), typ `DECIMAL(18,3)`.
2. **Masa** = ilość × `masa_t`, zawsze w tonach. Pojemności magazynów są w tonach (7.2), a ładowność statków w `TTD_KLASY` też.
3. **Cena** jest zawsze w kr/t (`cena_bazowa_kr_t`, a dziś także `gosp_rynek.cena_kr_t`). Cena za jednostkę = cena kr/t × `masa_t`. Nie dodajemy drugiej kolumny ceny, żeby nie było dwóch źródeł prawdy.
4. Wszystkie towary w bazie (ok. 90 kodów w migracjach) mają dziś `jednostka = 't'`, `masa_t = 1`, a rynek i transport liczą w tonach. Dlatego **domyślne wartości kolumn nic nie zmieniają** w działającym kodzie.
5. Zmiana jednostki istniejącego towaru jest zakazana, gdy ma on stany albo ruchy (funkcja MG odmawia). Inaczej stare ilości zmieniłyby znaczenie.
6. Przeliczniki: `kg` → `masa_t = 0,001`. `l` → `masa_t` = gęstość [kg/l] × 0,001 (np. chłodziwo 1,1 kg/l → 0,0011). `szt` → masa sztuki (np. astromech 0,032 t). `m3` → gęstość [t/m³].
7. Zaokrąglenia: 3 miejsca w jednostce towaru. Ten sam towar w kg ma precyzję 1 g, w t ma 1 kg. Sumy liczy się z liczników narastających (8.5), więc zaokrąglenie nie kumuluje się.

Przykład: towar `astromechy` mógłby przejść na sztuki, gdy nie ma jeszcze stanów: `jednostka = 'szt'`, `masa_t = 0,032`. Cena 95 000 kr/t daje 3 040 kr/szt. Ładunek 500 szt. waży 16 t.

### 6.4. Energia — zasób planety (NOWE, decyzja autora O3)

**Zasada.** Każda planeta ma swoje elektrownie. Elektrownie spalają paliwo (`paliwo`, `plazma_naboo`, `tibanna`, `ogniwa_paliwowe` — towary, które już są w katalogu). Gdy paliwa zabraknie, planeta ma realne problemy energetyczne: najpierw gasną cywile, potem przemysł, szpitale, a na końcu Imperium (6.4.2, decyzja autora O8).

Energia **nie jest towarem w magazynie**, bo nie da się jej przewieźć ani składować w skali tej gry, a wiersze stanów nic by nie dały. Jest **stanem planety**: moc elektrowni, zapas paliwa i zapotrzebowanie. Towarem jest paliwo.

#### 6.4.1. Tabela stanu energetycznego

```sql
CREATE TABLE gosp_energia (
  planeta_id INT UNSIGNED NOT NULL PRIMARY KEY,
  moc_mw DECIMAL(14,2) NOT NULL COMMENT 'moc zainstalowana elektrowni NPC (tło)',
  potrzeba_tla_mw DECIMAL(14,2) NOT NULL COMMENT 'zapotrzebowanie tła planety (ludność, przemysł NPC)',
  czesc_imperium DECIMAL(4,3) NOT NULL DEFAULT 0.050 COMMENT 'jaką część potrzeba_tla_mw zużywa wojsko i urzędy Imperium',
  czesc_szpitale DECIMAL(4,3) NOT NULL DEFAULT 0.040,
  czesc_przemysl DECIMAL(4,3) NOT NULL DEFAULT 0.350 COMMENT 'reszta do 1 = cywile',
  paliwo VARCHAR(40) NOT NULL COMMENT 'towar spalany przez elektrownie tła',
  paliwo_t_mwh DECIMAL(10,6) NOT NULL COMMENT 'zużycie paliwa na MWh',
  zapas_t DECIMAL(18,3) NOT NULL COMMENT 'zapas paliwa elektrowni tła w chwili rozliczono_s',
  zapas_maks_t DECIMAL(18,3) NOT NULL,
  dostawa_tla_t_doba DECIMAL(18,3) NOT NULL COMMENT 'stały dowóz paliwa przez NPC; w równowadze = zużycie tła',
  dostawa_mnoznik DECIMAL(5,3) NOT NULL DEFAULT 1 COMMENT 'wydarzenia: blokada 0, kryzys 0,5 (część 4)',
  rozliczono_s BIGINT NOT NULL,
  FOREIGN KEY (planeta_id) REFERENCES mapa_planety (id),
  FOREIGN KEY (paliwo) REFERENCES gosp_towary (kod)
);

-- Historia współczynnika zasilania (krótka: obiekty czytają z niej odcinki przy nadrabianiu).
CREATE TABLE gosp_energia_odcinki (
  planeta_id INT UNSIGNED NOT NULL,
  od_s BIGINT NOT NULL,
  zasilanie DECIMAL(5,4) NOT NULL COMMENT 'E całej planety: 0–1',
  e_imperium DECIMAL(5,4) NOT NULL COMMENT 'E_g grup odbiorców (6.4.2)',
  e_szpitale DECIMAL(5,4) NOT NULL,
  e_przemysl DECIMAL(5,4) NOT NULL,
  e_cywile DECIMAL(5,4) NOT NULL,
  PRIMARY KEY (planeta_id, od_s)
);
```

Wiersz powstaje leniwie przy pierwszym obiekcie gry na planecie (albo przy odczycie MG). Wartości startowe są liczone z danych, które już istnieją *[kalibracja]*:
- `potrzeba_tla_mw` = `ttd_pkb_bazowe(P)` / `GOSP_PKB_NA_MW` (np. 50 000 kr PKB na dobę na 1 MW);
- podział potrzeby tła na grupy: Imperium 0,05 (0,10, gdy planeta ma obiekt tła rodzaju `wojsko`), szpitale 0,04, przemysł 0,35 (0,55, gdy ma `huta`, `fabryka`, `zaklad` albo `stocznia`), cywile reszta. MG zmienia go w `mg_energia_zapisz`;
- `moc_mw` = potrzeba × rezerwa z ziarna planety (1,1–1,4);
- `paliwo`: jeśli `gosp_rynek` planety ma już zużycie paliwa elektrowni (np. Coruscant: `paliwo` 9 mln t na dobę, „import: energetyka i ruch orbitalny”, migracja 102; Denon: `plazma_naboo` 8 000 t, „import: energetyka miasta”, migracja 106), to ten towar. W przeciwnym razie z ziarna, z preferencją dla paliwa, które planeta sama produkuje (np. Naboo → `plazma_naboo`);
- `zapas_t` = 30 dób zużycia, `zapas_maks_t` = 60 dób;
- `dostawa_tla_t_doba` = zużycie tła (patrz niżej: to ten sam strumień, który już jest w `gosp_rynek`).

Planeta bez obiektów graczy jest więc w równowadze i nic się nie dzieje.

**Paliwo tła nie liczy się dwa razy.** Zużycie paliwa przez elektrownie tła już jest w danych rynku: w `gosp_rynek.zuzycie_t_doba` (np. Coruscant, Denon) i w `gosp_zuzycie` obiektów rodzaju `energetyka`. Ten popyt rynek dziś obsługuje liniami NPC. `gosp_energia.dostawa_tla_t_doba` **nie jest nowym popytem ani nową dostawą**. To ten sam strumień widziany od strony węzła: w równowadze NPC dowozi dokładnie tyle, ile elektrownie tła spalają, a rynek ma to już w swoim zużyciu. Rynek (część 3, 4.6) dolicza do popytu paliwa planety **tylko niedobór węzła** `N = max(0, zużycie węzła − dostawa_tla_t_doba × dostawa_mnoznik)`. Ten niedobór bierze się z obiektów graczy (wzrost D) albo z wydarzenia (spadek `dostawa_mnoznik`). Na planecie, której `gosp_rynek` nie ma wiersza zużycia paliwa, zużycie tła węzła jest abstrakcyjne (pokryte dowozem tła poza rynkiem), więc do rynku też trafia tylko N. W obu przypadkach popyt rynku = dane tła (bez zmian) + N.

#### 6.4.2. Bilans, współczynnik zasilania E i kolejność zasilania (decyzja autora, O8)

```
D_g = potrzeba_tla_mw × czesc_g + Σ (energia_mw obiektów gry grupy g × moc efektywna nominalna)   — popyt grupy
D   = Σ D_g                                                                              — popyt planety
C  = moc_mw × (1 − Σ udzial elektrowni gry) + Σ moc elektrowni graczy, które mają paliwo                           — moc dostępna
G  = min(C, D)                                                                           — wytwarzanie
zużycie paliwa tła [t/doba] = G_tla × 24 × paliwo_t_mwh
dZapas/dt = dostawa_tla_t_doba × dostawa_mnoznik + dostawy graczy − zużycie
E  = min(1, C / D)                        gdy zapas > 0
E  = min(1, C / D, G_z_dowozu / D)        gdy zapas = 0 (elektrownie pracują tylko na tym, co dowieziono)
A  = E × D                                                                               — moc dostarczona
E_g = clamp((A − Σ D_h grup przed g) / D_g, 0, 1)                                        — zasilanie grupy; 1, gdy D_g = 0
```

`G_z_dowozu` to moc z paliwa dowożonego na bieżąco plus moc elektrowni graczy, które mają paliwo. **E** opisuje całą planetę i służy do oceny kryzysu, cen i popytu na paliwo. **E_g** mówi, ile prądu dostaje konkretny odbiorca.

**Kolejność.** Autor (18|12|16): „Imperium > sztpitale > przemys > cywile”. Przy niedoborze grupa dostaje tyle, ile zostało po poprzednich, a wewnątrz grupy wszyscy dostają ten sam ułamek E_g:

| Kolejność | Grupa | Obiekty | Zużycie tła |
|---|---|---|---|
| 1 | `imperium` | profil `baza_wojskowa` i **każdy obiekt, którego właścicielem jest `imperium`**, bez względu na profil | `czesc_imperium`: garnizony, urzędy, obiekty tła `wojsko` |
| 2 | `szpitale` | obiekty wskazane przez MG (nie ma profilu szpitala dla graczy) | `czesc_szpitale`: obiekty tła `szpital` i opieka zdrowotna |
| 3 | `przemysl` | `kopalnia`, `wydobycie_gazu`, `przetwornia`, `huta`, `fabryka`, `kompleks`, `stocznia`, `magazyn`, `port`, `baza_transportowa` | `czesc_przemysl`: kopalnie, huty, fabryki i porty NPC |
| 4 | `cywile` | `centrum_handlowe`, `punkt_skupu`, `punkt_dystrybucji` | reszta: mieszkania, usługi, handel |

Grupę obiektu ustala się tak: nadpisanie MG (`gosp_obiekty.grupa_zasilania`), potem właściciel `imperium`, potem `gosp_profile.grupa_zasilania`. Przypisanie portów, magazynów i handlu to *[założenie]*. Dalsze *[założenia]*:
- Koncesja i dzierżawa od Imperium zostawiają obiekt w grupie 1, bo liczy się właściciel. To realna korzyść z takiej umowy.
- Baza wojskowa należąca do innej frakcji trafia do grupy `cywile`, bo sieć planety jej nie chroni.
- Fabryka leków to przemysł, nie szpital.
- Elektrownia nie należy do żadnej grupy. Jej moc jest podana netto, po odjęciu potrzeb własnych, więc nie zależy od E.

„Moc efektywna nominalna” to ustawienie zarządcy i limit systemu, a nie faktyczna praca w danej chwili. Dzięki temu popyt zmienia się tylko przy zdarzeniach (polecenie, zmiana statusu) i nie ma sprzężenia „E zależy od pracy, praca zależy od E”. Kolejność zasilania tego nie zmienia: E_g liczy się z nominalnych D_g, a niedobór nigdy nie obniża `moc_limit` (ten wchodzi do D). Obiekt, który stoi z braku surowca, dalej pobiera moc podtrzymania *[założenie]*.

Stan paliwa zmienia się liniowo, więc odcinki (8.2) mają dodatkowe punkty podziału: zapas = 0, zapas = maks, zmiana `dostawa_mnoznik` (wydarzenie), zmiana D albo podziału na grupy (zdarzenie na obiekcie planety, także zmiana właściciela na Imperium). Na odcinku wszystkie E_g są stałe.

#### 6.4.3. Skutki

- **Obiekty gry:** E_g grupy obiektu mnoży tempo wydobycia (9.3) i produkcji (10.3). Przy E_przemysl = 0,6 huta pracuje na 60%. Dopóki niedobór mieści się w zużyciu cywilów, przemysł pracuje normalnie.
- **Tło planety:** E_przemysl mnoży produkcję tła, a zużycie tła mnoży E_g grupy, która dany towar zużywa. Mnożenie robi **tylko rynek** (część 3, 4.6), na wynikach `gosp_produkcja_tla()` (4.5.5) i `gosp_zuzycie_tla()` (część 3, 4.5), które same zwracają wartości bez E. Płytki kryzys zmniejsza więc tylko popyt cywilny i podnosi cenę paliwa, a głębszy zmniejsza także podaż planety.
- **Popyt na paliwo:** obiekty graczy zwiększają D, a dowóz tła tego nie pokrywa. Planeta potrzebuje więc dodatkowego paliwa. Do rynku trafia **tylko niedobór N** (6.4.1, „Paliwo tła nie liczy się dwa razy”), dopisany w części 3 (4.6) do `gosp_zuzycie_tla(P, paliwo)`. Gracz, który przejmuje kopalnie na planecie, sam tworzy rynek dla przewoźników paliwa.
- **Koszt w kredytach:** taryfa za MWh dla obiektu (`energia_mw` profilu, `energia_mwh` receptury) zostaje kosztem w części 4. Płaci się tylko za energię faktycznie dostarczoną (× E_g).

#### 6.4.4. Elektrownie graczy

Elektrownie wyłaniają się z mocy planety tak samo jak kopalnie z produkcji (4.5): klucz `P:energia:i`, n = `moc_mw / GOSP_ELEKTROWNIA_TYPOWA_MW` (np. 500 MW), a udziały liczy się z ziarna. Po zakupie (`tryb = 'gra'`):
- udział mocy przechodzi z `moc_mw` tła do obiektu;
- elektrownia gracza spala paliwo z **własnego** magazynu `we`;
- bez paliwa jej moc znika z C, więc spada E planety, a prąd tracą najpierw cywile (6.4.2);
- przychód ze sprzedaży energii (taryfa) rozlicza część 4.

Silnik liczy planetę i jej elektrownie graczy razem, jako jeden węzeł energetyczny. Inaczej powstałoby sprzężenie: paliwo elektrowni zależy od D, a D od obiektów. Pozostałe obiekty planety tylko czytają E_g swojej grupy z `gosp_energia_odcinki`. Kolejność blokad i rozliczeń: 8.6.

#### 6.4.5. Przykład *[kalibracja]*

Planeta przemysłowa: D_tła = 8 000 MW, C = 10 000 MW, paliwo reaktorowe 0,05 t/MWh, więc tło spala 9 600 t na dobę, a dowóz NPC wynosi 9 600 t na dobę. Zapas to 288 000 t (30 dób). Podział potrzeby tła: Imperium 800 MW, szpitale 320, przemysł 4 400, cywile 2 480.
- Gracz kupuje 20 kopalń i 3 huty. Jego obiekty pobierają razem 1 500 MW, więc D = 9 500 MW, a zużycie rośnie do 11 400 t na dobę. Zapas spada o 1 800 t na dobę i wyczerpie się po **160 dobach**.
- Wtedy E = dowóz / potrzeba = 8 000 / 9 500 = **0,84**. Brakuje 1 500 MW i w całości oddają je cywile: Imperium, szpitale i przemysł (4 400 + 1 500 = 5 900 MW, razem z zakładami gracza) mają E_g = 1, a cywile 980 / 2 480 = **0,40**. Popyt cywilny spada, a paliwo drożeje (część 3).
- Przemysł zaczyna zwalniać dopiero wtedy, gdy moc spadnie poniżej 7 020 MW (E < 0,74). Przy 4 000 MW (E = 0,42) Imperium i szpitale mają 1, przemysł 2 880 / 5 900 = 0,49, a cywile 0.
- Gracz albo przewoźnik dowozi 1 800 t paliwa na dobę i równowaga wraca.
- Blokada planety (wydarzenie, `dostawa_mnoznik = 0`) przy zapasie 30 dób daje miesiąc spokoju, a potem E = 0. Planeta gaśnie, dopóki ktoś nie przerwie blokady.

### 6.5. Jakość towaru

Jakość **nie jest wymiarem stanu magazynu**. Różne jakości to osobne kody towaru, gdy różnica ma znaczenie rynkowe (np. `tibanna` i `tibanna_czysta`, które już istnieją). Receptura i złoże mają współczynnik jakości, który wpływa na wydajność i straty (9.3, 10.3), a nie na tożsamość wyrobu. Uzasadnienie:
- trzeci wymiar klucza (towar × jakość) mnożyłby rynki, ceny i rezerwacje;
- rynek nie potrafiłby porównać „durastalu 0,83” z „durastalem 0,91”;
- gospodarka OpenTTD działa na towarach dyskretnych.

### 6.6. Kryształy — dlaczego katalog ich nie blokuje (poza zakresem)

Gdyby autor wprowadził kryształy później:
- każdy wariant (kolor × czystość = 27) to **osobny kod**, np. `krysztal_<kolor>_<okruch|krysztal|rdzen>` z `jednostka = 'szt'`, `masa_t = 0,0003` (0,3 kg z `WYPRAWY_WAGI`), `skladowanie = 'zabezpieczony'`, `wlasciwosci` z `strategiczny`;
- handel, magazyny i produkcja rozpoznają je jak każdy inny towar, bo wszystkie klucze to `gosp_towary.kod`;
- nie ma tu żadnego tekstowego wariantu, czyli dokładnie to, czego zadanie wymaga w rozdz. 8;
- profil `wydobycie_krysztalow` jest zarezerwowany (5.2), a złoże (9.2) przyjmuje dowolny towar.

Wymagane byłyby tylko dane (INSERT) i ewentualnie kolumna grupy wariantów do filtrowania w UI. Schemat się nie zmienia. Kryształy z wypraw (`wyprawy.php`) zostają nietknięte.

### 6.7. Słownik w kodzie i pamięć

`gosp_towar(string $kod): array` z `static` pamięcią żądania czyta cały katalog jednym zapytaniem (ok. 90 wierszy). Wzór jak `ttd_prog_rynku`. Katalog zmienia się tylko migracją albo akcją MG, więc może trafić do `odpowiedz_publiczna` z TTL.

---

## 7. Magazyny, rezerwacje i historia (rozdz. 9)

### 7.1. Ocena

**NOWE.** Dziś jest tylko:
- `firmy…dane.magazyn[]` (ilości w dokumencie dla szlaków `handel.php`, do wygaszenia);
- wzór „dostępne od ręki” rynku (`ttd_magazyn`);
- martwe `magazyny`/`magazyn_partie`.

Tabel v2 **nie przejmujemy**. Klucze obce wskazują tam na `podmioty` (giełda, BIGINT) i `towary` (giełda), a obiekt nie ma w nich stref ani rezerwacji. Przerobienie ich kosztowałoby tyle co nowe tabele, a zostawiłoby mylące nazwy. Rekomendacja: usunąć je w migracji porządkowej (część 5).

### 7.2. Strefy i pojemność

Każdy obiekt w trybie `gra` ma dwie strefy:
- `we`: wejściowa, czyli nakłady produkcji, materiały budowy i towar przyjęty do składowania w profilach jednostrefowych;
- `wy`: wyjściowa, czyli wyroby, urobek i towar do wydania.

Profile `magazyn`, `port`, `punkt_skupu` mają pojemność tylko w `wy`, a `punkt_dystrybucji` tylko w `we`. Jedna strefa wystarcza, a kod nie ma przypadków szczególnych. Strefa o pojemności 0 po prostu nic nie przyjmie.

**Pojemność** w tonach na strefę:
- `pojemnosc_<strefa>_t` obiektu, gdy MG ją nadpisał;
- inaczej wartość z `gosp_profile_poziomy` dla bieżącego poziomu.

Zajętość = Σ (ilość × `masa_t`) po wszystkich towarach i posiadaczach w strefie, **łącznie z zarezerwowanym i zablokowanym** towarem (fizycznie leży w magazynie).

**Warunki składowania**: towar o `skladowanie = X` wejdzie tylko do obiektu, którego profil ma `X` w `warunki_magazynu`. Osobnych limitów na chłodnię itp. w etapie 1 nie ma *[założenie: prostota; podział pojemności na warunki to etap późniejszy]*.

### 7.3. Tabela stanów (NOWE)

```sql
CREATE TABLE gosp_stany (
  obiekt_id INT UNSIGNED NOT NULL,
  strefa ENUM('we','wy') NOT NULL,
  towar VARCHAR(40) NOT NULL,
  posiadacz_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL,
  posiadacz_id VARCHAR(40) NOT NULL,
  ilosc DECIMAL(18,3) NOT NULL DEFAULT 0,
  min_zapas DECIMAL(18,3) NOT NULL DEFAULT 0 COMMENT 'poniżej tego automaty (sprzedaż, załadunek) nie wydają towaru',
  zmieniono_s BIGINT NOT NULL,
  PRIMARY KEY (obiekt_id, strefa, towar, posiadacz_rodzaj, posiadacz_id),
  KEY ix_gosp_stany_towar (towar, obiekt_id),
  KEY ix_gosp_stany_posiadacz (posiadacz_rodzaj, posiadacz_id),
  CONSTRAINT ck_gosp_stany_ilosc CHECK (ilosc >= 0),
  FOREIGN KEY (obiekt_id) REFERENCES gosp_obiekty (id),
  FOREIGN KEY (towar) REFERENCES gosp_towary (kod),
  FOREIGN KEY (posiadacz_rodzaj, posiadacz_id) REFERENCES gosp_podmioty (rodzaj, id)
);
```

**Posiadacz towaru** jest osobny od zarządcy obiektu. Dzięki temu:
- magazyn i port mogą składować towar wielu firm;
- dzierżawca produkuje na swój rachunek w cudzym zakładzie;
- przewoźnik (część 3) może zostawić ładunek klienta w porcie bez zmiany własności.

Domyślnie posiadaczem urobku i wyrobów jest zarządca (albo operator, jeśli umowa koncesji tak stanowi — część 4). Typowy obiekt ma kilka do kilkunastu wierszy.

**Nie ma kolumn „zarezerwowano”/„zablokowano”.** Dostępne liczy się z tabeli rezerwacji pod tą samą blokadą (7.5), żeby nie było dwóch kopii tej samej liczby, które mogą się rozjechać.

### 7.3a. Partie z terminem przydatności (NOWE, decyzja autora 18|12|16)

Autor: towar ma **datę przydatności**, abstrakcyjnie długą (np. żywność), a popsuty towar **przepada**. Zastępuje to wcześniejszy model ciągłego ubytku z półokresem (część 5, konflikt K15).

Towar z `termin_przydatnosci_s` NULL (rudy, metale, paliwa, większość przemysłu) nie ma partii i działa wyłącznie na `gosp_stany`. Towar z terminem ma dodatkowo partie:

```sql
CREATE TABLE gosp_stany_partie (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  obiekt_id INT UNSIGNED NOT NULL,
  strefa ENUM('we','wy') NOT NULL,
  towar VARCHAR(40) NOT NULL,
  posiadacz_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL,
  posiadacz_id VARCHAR(40) NOT NULL,
  waznosc_s BIGINT NOT NULL COMMENT 'chwila zepsucia: wytworzenie (albo przyjęcie z zewnątrz) + termin',
  ilosc DECIMAL(18,3) NOT NULL,
  KEY ix_gosp_partie_stan (obiekt_id, strefa, towar, posiadacz_rodzaj, posiadacz_id, waznosc_s),
  KEY ix_gosp_partie_waznosc (waznosc_s),
  CONSTRAINT ck_gosp_partie_ilosc CHECK (ilosc > 0),
  FOREIGN KEY (obiekt_id, strefa, towar, posiadacz_rodzaj, posiadacz_id)
    REFERENCES gosp_stany (obiekt_id, strefa, towar, posiadacz_rodzaj, posiadacz_id)
);
```

Reguły:
1. **`gosp_stany.ilosc` = Σ partii** tego stanu (niezmiennik, sprawdzany w T13). Odczyty, rezerwacje, pojemność i bilans T10 części 3 korzystają dalej z `gosp_stany`, partie widzi tylko kod przyjęcia, wydania i psucia.
2. **Przyjęcie** tworzy partię (albo dokłada do partii o tej samej `waznosc_s`): z produkcji i wydobycia `waznosc_s` = chwila wytworzenia + termin; z rynku i od NPC = chwila zakupu + termin *[założenie: rynek sprzedaje świeży towar]*; z ładunku = `waznosc_s` partii, którą ładunek niesie (część 3).
3. **Produkcja zbiorcza** (cykle liczone hurtem, 10.4, i ruchy zbiorcze w oknie, 8.5) tworzy jedną partię na okno z `waznosc_s` = koniec okna + termin. Przesunięcie najwyżej o jedno okno jest pomijalne przy terminach rzędu dziesiątek dób i nie mnoży wierszy przy x3600.
4. **Wydanie** (sprzedaż, załadunek, pobranie do produkcji, budowa) zdejmuje **najpierw partie o najwcześniejszej `waznosc_s`** (FIFO). Rezerwacja wskazuje ilość, nie partię; o tym, które partie wyjdą, decyduje chwila wydania.
5. **Zepsucie** to granica odcinka (8.2) w chwili `waznosc_s`: cała pozostała ilość partii przepada ruchem `strata_psucie` (pojedynczym, `od_s = do_s = waznosc_s`), partia jest usuwana, `gosp_stany.ilosc` maleje. Najpierw schodzi z dostępnego, a jeśli to nie wystarcza, rezerwacje stają się `naruszona` (jak każda strata, 7.7).
6. Partie o tej samej `waznosc_s` w jednym stanie łączy się, a partie mniejsze niż 0,001 jednostki są pomijane. Liczba partii na stan jest więc ograniczona liczbą okien w terminie przydatności, a w praktyce liczbą dostaw.
7. **Zmiana posiadacza** (7.8) i **przesunięcie** między strefami przenoszą partie z ich `waznosc_s`, nie odnawiają terminu.
8. **Zmiana terminu towaru przez MG** działa tylko na nowe partie; istniejące zachowują `waznosc_s` (stąd termin zapisany w partii, a nie liczony z towaru).

Wartości startowe terminów (*[kalibracja]*, „abstrakcyjnie długie”): żywność 120 dób świata, leki i bakta 240 dób, reszta bez terminu. Terminy są w czasie świata, więc przy x7200 żywność psuje się po 24 min realnych (część 5, 32.3).

### 7.4. Rezerwacje i blokady — jedna tabela (NOWE)

```sql
CREATE TABLE gosp_rezerwacje (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  obiekt_id INT UNSIGNED NOT NULL,
  strefa ENUM('we','wy') NOT NULL,
  towar VARCHAR(40) NOT NULL,
  posiadacz_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL,
  posiadacz_id VARCHAR(40) NOT NULL,
  rodzaj ENUM('rezerwacja','blokada','zajecie') NOT NULL COMMENT 'rezerwacja = pod konkretne wydanie; blokada = zamrożenie przez zarządcę/MG; zajecie = ISB/komornik',
  cel ENUM('transport','kontrakt','produkcja','sprzedaz','budowa','mg','isb','dlug') NOT NULL,
  cel_id VARCHAR(64) NOT NULL DEFAULT '' COMMENT 'id transportu/kontraktu/kolejki — tabele części 3/4',
  ilosc DECIMAL(18,3) NOT NULL COMMENT 'ile zarezerwowano',
  pobrano DECIMAL(18,3) NOT NULL DEFAULT 0 COMMENT 'ile już wydano z tej rezerwacji',
  status ENUM('aktywna','zrealizowana','zwolniona','wygasla','naruszona') NOT NULL DEFAULT 'aktywna',
  utworzono_s BIGINT NOT NULL,
  wygasa_s BIGINT NULL COMMENT 'NULL = do odwołania',
  kto_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL,
  kto_id VARCHAR(40) NOT NULL,
  powod VARCHAR(200) NOT NULL DEFAULT '',
  klucz VARCHAR(64) NOT NULL,
  UNIQUE KEY uq_gosp_rez_klucz (klucz),
  KEY ix_gosp_rez_stan (obiekt_id, strefa, towar, posiadacz_rodzaj, posiadacz_id, status),
  KEY ix_gosp_rez_cel (cel, cel_id),
  KEY ix_gosp_rez_wygasa (status, wygasa_s),
  CONSTRAINT ck_gosp_rez CHECK (ilosc > 0 AND pobrano >= 0 AND pobrano <= ilosc),
  FOREIGN KEY (obiekt_id, strefa, towar, posiadacz_rodzaj, posiadacz_id)
    REFERENCES gosp_stany (obiekt_id, strefa, towar, posiadacz_rodzaj, posiadacz_id)
);
```

Definicje:
- **Zarezerwowane** (stanu) = Σ (`ilosc − pobrano`) aktywnych wierszy `rodzaj = 'rezerwacja'`.
- **Zablokowane** = Σ (`ilosc − pobrano`) aktywnych wierszy `blokada` i `zajecie`.
- **Dostępne** = `ilosc` stanu − zarezerwowane − zablokowane − `min_zapas` (to ostatnie tylko dla wydań automatycznych).
- Niezmiennik: zarezerwowane + zablokowane ≤ `ilosc`. Pilnują go funkcje zapisu (7.5) i test spójności (11.3).

Wymaganie zadania „towary zarezerwowane pod kontrakt lub transport nie mogą być ponownie sprzedane” spełnia jedna reguła: **każde wydanie** (sprzedaż, załadunek, pobranie do produkcji, przekazanie) albo pobiera z konkretnej rezerwacji (`pobrano += x`), albo z puli dostępnej. Obie ścieżki działają pod `FOR UPDATE` na wierszu stanu.

### 7.5. Funkcje zapisu — jedyna droga zmiany stanu

Nikt poza tymi funkcjami nie pisze do `gosp_stany`, `gosp_stany_partie`, `gosp_rezerwacje` ani `gosp_ruchy`. Wszystkie wymagają otwartej transakcji i obiektu zablokowanego `FOR UPDATE` (kolejność blokad w 8.6).

| Funkcja | Działanie | Błędy |
|---|---|---|
| `gosp_stan_przyjmij($ob, $strefa, $towar, $posiadacz, $ilosc, $rodzajRuchu, $op, $t, ?$waznosc)` | sprawdza warunki składowania i wolne miejsce, `INSERT … ON DUPLICATE KEY UPDATE ilosc = ilosc + ?`, ruch; dla towaru z terminem tworzy lub uzupełnia partię (`$waznosc` z ładunku albo `$t` + termin, 7.3a) | `miejsce` (zwraca, ile się zmieści), `warunki` |
| `gosp_stan_wydaj($ob, $strefa, $towar, $posiadacz, $ilosc, ?$rezerwacjaId, $rodzajRuchu, $op, $t)` | z rezerwacji: `pobrano += x` (gdy pełna, `zrealizowana`); bez rezerwacji: tylko z dostępnego; dla towaru z terminem zdejmuje partie od najwcześniejszej `waznosc_s` (FIFO) i zwraca je wołającemu (ładunek dziedziczy terminy) | `brak` (zwraca dostępne) |
| `gosp_rezerwuj($ob, $strefa, $towar, $posiadacz, $ilosc, $rodzaj, $cel, $celId, $wygasa, $klucz)` | sprawdza dostępne, `INSERT` (`klucz` UNIQUE, więc powtórka zwraca istniejący wiersz) | `brak` |
| `gosp_rezerwacja_zwolnij($id, $status)` | `zwolniona`/`wygasla`; reszta wraca do dostępnego | — |
| `gosp_stan_strata($ob, $strefa, $towar, $ilosc, $rodzajRuchu, $op, $t)` | zniszczenie/psucie/kradzież (7.7) | — |

`$op` to identyfikator operacji (klucz idempotencji polecenia albo deterministyczny klucz rozliczenia, 8.4). Trafia do `gosp_ruchy` z kluczem UNIQUE, więc druga próba tej samej operacji kończy się konfliktem klucza i wycofaniem całej transakcji.

### 7.6. Historia zmian (NOWE)

```sql
CREATE TABLE gosp_ruchy (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  obiekt_id INT UNSIGNED NOT NULL,
  strefa ENUM('we','wy') NOT NULL,
  towar VARCHAR(40) NOT NULL,
  posiadacz_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL,
  posiadacz_id VARCHAR(40) NOT NULL,
  rodzaj ENUM('wydobycie','produkcja_pobranie','produkcja_wyrob','przyjecie','wydanie','przesuniecie',
              'zmiana_posiadacza','strata_psucie','strata_zniszczenie','strata_kradziez','strata_przepelnienie',
              'zajecie','budowa_pobranie','korekta_mg') NOT NULL,
  zmiana DECIMAL(18,3) NOT NULL COMMENT 'znak: + przyjęcie, − wydanie',
  stan_po DECIMAL(18,3) NOT NULL,
  od_s BIGINT NOT NULL COMMENT 'początek okresu (ruch zbiorczy) albo chwila ruchu',
  do_s BIGINT NOT NULL COMMENT 'koniec okresu; = od_s dla ruchu pojedynczego',
  op VARCHAR(64) NOT NULL COMMENT 'identyfikator operacji (idempotencja)',
  zrodlo VARCHAR(80) NOT NULL DEFAULT '' COMMENT 'np. kolejka:812, zloze:33, rez:4410, transport:… (część 3)',
  kto_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NULL COMMENT 'NULL = silnik rozliczeń',
  kto_id VARCHAR(40) NULL,
  UNIQUE KEY uq_gosp_ruchy_op (op, obiekt_id, strefa, towar, posiadacz_rodzaj, posiadacz_id, rodzaj),
  KEY ix_gosp_ruchy_obiekt (obiekt_id, do_s),
  KEY ix_gosp_ruchy_towar (towar, do_s)
);
```

- Tylko dopisywanie. Korekty MG to nowy ruch `korekta_mg` z powodem, a nie zmiana starego wiersza.
- Ruchy z rozliczenia (wydobycie, produkcja, psucie) są **zbiorcze w oknie** (8.5): jeden wiersz na (obiekt, towar, rodzaj, okno), a nie na cykl.
- Przycinanie: ruchy starsze niż 90 dób świata można scalać do jednego wiersza na (obiekt, towar, rodzaj, doba). Robi to krok crona `gosp_archiwum`. Sumy się nie zmieniają, więc to bezpieczne. *[kalibracja: 90 dób]*
- Część 4 (PKB, rozdz. 24) czyta wartość wydobycia i produkcji z `gosp_ruchy` (rodzaje `wydobycie`, `produkcja_wyrob`, `produkcja_pobranie`). Przesunięcia i zmiany posiadacza **nie** są produkcją. To wymaganie z rozdz. 24 daje się spełnić bez dodatkowych danych.

### 7.7. Przepełnienie, straty, braki, zniszczenie, zajęcie

| Sytuacja | Zachowanie | Uzasadnienie |
|---|---|---|
| **Przepełnienie przy wydobyciu** | Wydobycie zwalnia do zera, gdy strefa `wy` jest pełna. Urobek, który by się nie zmieścił, **nie powstaje**, a złoże go nie traci. Status obiektu w odczycie: „magazyn pełny”. Wznawia się samo, gdy coś wyjedzie (silnik liczy od chwili wydania). | Gracz nie traci złoża za brak transportu. Kara to utracony czas i koszty stałe (część 4). |
| **Przepełnienie przy produkcji** | Cykl rusza tylko wtedy, gdy zmieści się cały wyrób. Miejsce na wyrób „rezerwuje” sam start cyklu: silnik liczy zajętość z wyrobami trwających cykli. Inaczej kolejka czeka ze statusem `wstrzymana_miejsce`. | Nic nie przepada w środku cyklu. Decyzja jest deterministyczna. |
| **Przepełnienie przy dostawie** (transport, przekazanie) | Przyjęcie częściowe: funkcja zwraca, ile weszło, a resztą zajmuje się nadawca (część 3: zostaje na statku i jest odstawiana na rynek). Ruch `strata_przepelnienie` tylko wtedy, gdy wołający jawnie każe zniszczyć nadmiar (np. zrzut awaryjny). | Brak „cichej” utraty towaru. |
| **Psucie** (`termin_przydatnosci_s` nie NULL) | Partia przepada w całości w chwili `waznosc_s` (granica odcinka, 8.2), ruch `strata_psucie`. Najpierw zmniejsza dostępne, potem rezerwacje (te są oznaczane `naruszona` z nową `ilosc`). Szczegóły w 7.3a. | Decyzja autora (18\|12\|16): data przydatności, popsuty towar przepada. Zdarzenie w jednej chwili mieści się w modelu odcinków bez nowych wzorów. |
| **Braki** (niedobór do rezerwacji) | Rezerwacja nie może powstać bez pokrycia, więc brak powstaje tylko po stracie albo zajęciu. Wtedy rezerwacje dostają status `naruszona` i właściciel celu (transport, kontrakt) dostaje powiadomienie. Skutek umowny rozstrzyga część 3/4. | Jednoznaczny stan zamiast ujemnej ilości. |
| **Zniszczenie** (wydarzenie, sabotaż, MG) | `gosp_stan_strata` z udziałem procentowym albo ilością, kolejno: dostępne, blokady, rezerwacje (naruszone). Ruch `strata_zniszczenie` z powodem. Może zmienić `status = 'zniszczony'`. | Kolejność chroni zobowiązania tak długo, jak się da. |
| **Zajęcie** (ISB, komornik, MG) | Rezerwacja `rodzaj = 'zajecie'` na wskazaną ilość albo na wszystko dostępne. Towar fizycznie zostaje, ale nikt poza zajmującym go nie wyda. Zwolnienie przywraca dostępność. Przepadek to wydanie z rezerwacji do podmiotu `imperium`/`swiat` (ruch `zmiana_posiadacza`). | Jedna tabela obsługuje i rezerwacje, i zajęcia. |
| **Minimalny zapas** | `min_zapas` w strefie `wy`: automaty sprzedaży i załadunku (część 3) nie schodzą poniżej. W strefie `we` to próg sygnału „zamów dostawę” (część 3). Gracz ręcznie może zejść poniżej. | Prosta, czytelna semantyka dla telefonu. |
| **Wygaśnięcie rezerwacji** | Silnik przy rozliczeniu obiektu oznacza `wygasla` każdą aktywną rezerwację z `wygasa_s ≤ t`. | Rezerwacje porzucone przez zerwany transport nie blokują towaru na zawsze. |

### 7.8. Towar przy zmianie ról

- **Zmiana zarządcy** (sprzedaż bez zapasu, dzierżawa) nie przenosi własności towaru. Stany poprzedniego zarządcy zostają z nim jako posiadaczem, a nowy zarządca nie może ich wydać. Poprzedni posiadacz ma prawo do wydania własnego towaru (wywóz) przez 30 dób świata *[kalibracja]*. Potem MG albo automat części 4 przenosi resztę do właściciela obiektu (`zmiana_posiadacza`).
- **Sprzedaż z zapasem**: ruchy `zmiana_posiadacza` dla wszystkich stanów sprzedającego, w tej samej transakcji co zmiana właściciela.
- Rezerwacje idą za stanem (klucz obcy na stan). Przy zmianie posiadacza aktywne rezerwacje sprzedającego są zwalniane, a cele (transport, kontrakt) dostają powiadomienie. *[założenie: nie przenosimy zobowiązań w etapie 1]*

---

## 8. Wspólny silnik leniwego rozliczania (rozdz. 4 w zakresie tej części)

### 8.1. Wymagania i odpowiedź

| Wymaganie | Rozwiązanie |
|---|---|
| nadrabianie zaległości | Stan obiektu w chwili T liczony analitycznie z odcinków (8.2), bez symulacji sekunda po sekundzie. |
| deterministyczna kolejność | Obiekty oddziałują na siebie tylko przez energię planety (6.4). Dlatego najpierw rozlicza się węzeł energetyczny planety, a potem obiekty, które czytają z niego E swojej grupy. Między obiektami tej samej planety kolejność nie ma znaczenia. Zdarzenia z zewnątrz (dostawa, odbiór, polecenie) zawsze najpierw rozliczają obiekt do swojej chwili (8.3). |
| brak podwójnego rozliczenia | `rozliczono_s` pod `FOR UPDATE` w tej samej transakcji co skutki, plus klucze `op` w `gosp_ruchy` (8.4). |
| uwzględnienie momentu zdarzenia | Odcinki dzielą się w chwilach zdarzeń, a każdy odcinek ma stałe parametry. |
| długa nieobecność | Koszt nadrobienia rośnie z liczbą **odcinków**, nie z czasem. Złoże bez zdarzeń to 1–3 odcinki niezależnie od długości przerwy. |
| bez stałego procesu PHP | Wyzwalacze przy żądaniach, a cron tylko przyspiesza (8.7). |
| co w harmonogramie, co przy żądaniu | 8.7. |

### 8.2. Odcinki (segmenty) i punkty podziału

Między dwiema chwilami **wszystkie wejścia są stałe**. Takie wejścia to:
- moc efektywna;
- personel;
- poziom;
- mnożnik wydarzeń;
- receptura na czele kolejki;
- umowy.

Na takim odcinku stan zmienia się według prostego wzoru (liniowo albo wykładniczo). Granice odcinków:

1. chwila zdarzenia zewnętrznego (polecenie gracza albo MG, dostawa, odbiór);
2. zmiana zasilania grupy obiektu E_g (`gosp_energia_odcinki`, 6.4);
3. początek i koniec wydarzenia gospodarczego z wpływem na obiekt (część 4 dostarcza funkcję z listą chwil, 12.2);
4. koniec umowy (`do_s`), wygaśnięcie rezerwacji (`wygasa_s`), upływ terminu przydatności partii (`waznosc_s`, 7.3a), koniec budowy albo rozbudowy;
5. punkty wewnętrzne liczone ze wzoru: zapełnienie strefy, próg złoża (30%), wyczerpanie, koniec cyklu produkcji, brak nakładów.

Silnik w pętli bierze **najbliższą** z tych chwil ≤ T, stosuje wzór do niej i przechodzi dalej. Liczba obrotów pętli = liczba zmian warunków, a nie liczba sekund ani cykli (cykle liczy się hurtem, 10.4).

### 8.3. Zasada „rozlicz przed zmianą”

Każda funkcja, która zmienia stan, parametry albo role obiektu, najpierw woła `gosp_obiekt_rozlicz($id, $t)` dla chwili tej zmiany. To jedyny warunek determinizmu. Stan przed zdarzeniem jest zawsze policzony według starych reguł, a po zdarzeniu według nowych.

**Energia planety przed obiektami.** `gosp_obiekt_rozlicz($id, $T)` najpierw woła `gosp_energia_rozlicz($planeta, $T)`. Węzeł energetyczny (zapas paliwa tła, elektrownie graczy) przesuwa się do T i dopisuje odcinki E do `gosp_energia_odcinki`. Dopiero potem obiekt liczy swoje odcinki z wartościami E_g swojej grupy. Każde zdarzenie, które zmienia popyt D (polecenie mocy, zmiana statusu, zakup, rozbudowa), albo moc C (paliwo elektrowni gracza), najpierw rozlicza węzeł do swojej chwili. Węzeł nie potrzebuje stanu innych obiektów, tylko ich nominalnego poboru z `gosp_obiekty`, który zmienia się wyłącznie przy zdarzeniach. Dlatego nie ma pętli zależności. Odcinki E starsze niż najstarsze `rozliczono_s` obiektów planety można usuwać.

**Zdarzenia w przeszłości (spóźnione).** Transport z części 3 rozliczany z opóźnieniem mógłby chcieć dostarczyć towar w chwili `tk < rozliczono_s` obiektu. Dziś `ttd_rozlicz` rozlicza kursy po id trasy, nie chronologicznie (audyt R4). Reguła na etap 1:

- Silnik rozliczeń (`gosp_rozlicz_do($T)`, 8.7) **najpierw** przetwarza zdarzenia zewnętrzne ≤ T w kolejności (`czas`, rodzaj, id), a **dopiero potem** przesuwa obiekty do T.
- Obiekt nigdy nie jest rozliczany dalej niż najstarsze nieprzetworzone zdarzenie, które go dotyczy.
- Dopóki część 3 nie przepnie transportu na ten porządek, dostawa ze spóźnionego kursu jest przyjmowana w chwili `max(tk, rozliczono_s)` i oznaczana w `gosp_ruchy.zrodlo` jako spóźniona. To jawne odstępstwo do usunięcia w części 3. Jest bezpieczne, bo przyjęcie nie zmienia przeszłości, a jedynie przesuwa początek produkcji z tej dostawy.

**Odczyt bez zapisu.** Lista obiektów, telefon i mapa potrzebują stanu „na teraz”, ale nie muszą go utrwalać. `gosp_obiekt_podglad($id, $t)` liczy ten sam wzór w pamięci, bez blokady i bez zapisu. Ponieważ wynik jest czystą funkcją (stan zapisany + czas), podgląd i późniejsze rozliczenie dają identyczne liczby. To ważne dla hostingu bez OPcache (R5), bo odczyty odpytywane co kilka sekund nie biorą blokad ani nie piszą.

### 8.4. Idempotencja rozliczeń

- `UPDATE gosp_obiekty SET rozliczono_s = ?, wersja = wersja + 1 WHERE id = ? AND rozliczono_s = ?` w tej samej transakcji co ruchy i stany. Gdyby inne żądanie zdążyło pierwsze, warunek nie trafi (0 wierszy) i transakcja jest wycofywana. Druga warstwa za `FOR UPDATE` na obiekcie.
- Klucz `op` ruchu z rozliczenia jest deterministyczny: `r:<obiekt>:<od_s>:<do_s>`. Ponowne rozliczenie tego samego okna (np. po błędzie w połowie, przy wycofanej transakcji) da ten sam klucz.
- Polecenia gracza: `op = klucz` z formularza.

### 8.5. Rzadsze zapisy przy wysokim tempie — sumy zgodne

Ustalenie P7: przy x3600 tnie się gęstość zapisów, a sumy mają być zgodne z rozliczeniem szczegółowym.

**Licznik narastający zamiast sumowania przyrostów.** Złoże i pozycja kolejki trzymają liczniki narastające od swojego początku (`wydobyto_t` w złożu, `cykli_wykonano` w kolejce). Przyrost w oknie = licznik(do) − licznik(od), a licznik(t) jest liczony wzorem z dokładnością do 0,001 tylko w chwili zapisu. Rozliczenie co 1 min i rozliczenie raz na 100 dób dają ten sam stan końcowy z dokładnością jednego zaokrąglenia, a nie N zaokrągleń.

**Okno zapisu historii** (ile czasu świata scala jeden wiersz `gosp_ruchy`):

```
okno_s = max(GOSP_OKNO_MIN_S, tempo × GOSP_OKNO_REALNE_S)
GOSP_OKNO_MIN_S     = 3600   (1 h świata)          [kalibracja]
GOSP_OKNO_REALNE_S  = 60     (1 min realna)        [kalibracja]
```

| Świat | Tempo | Okno | Wierszy ruchów na obiekt i towar na dobę świata |
|---|---|---|---|
| gra właściwa | x1 | 1 h | ≤ 24 |
| instancja | x60 | 1 h | ≤ 24 (doba = 24 min realne) |
| instancja | x3600 | 60 h | 0,4 (doba = 24 s realne) |

Okna są wyrównane do wielokrotności `okno_s` od epoki świata, więc dwa rozliczenia tego samego okna dopisują do tego samego wiersza (`INSERT … ON DUPLICATE KEY UPDATE zmiana = zmiana + ?`). Wtedy klucz `op` = `w:<obiekt>:<początek okna>`, a idempotencję zapewnia `rozliczono_s` (8.4). Zmiana tempa w trakcie okna niczego nie psuje, bo okno to tylko podział historii, a nie wejście wzoru.

**Kiedy w ogóle zapisywać.** Odczyty nie piszą (8.3). Zapis rozliczenia robią:
- polecenia (zawsze);
- krok świata `swiat_pora('gosp')` (ISTNIEJE: przy tempie > x60 najwyżej raz na 5 s realnych), który rozlicza najwyżej `GOSP_OBIEKTOW_NA_RAZ = 50` obiektów *[kalibracja]* o najstarszym `rozliczono_s`;
- cron (krok `gosp`).

Przy x3600 obiekt bez poleceń zapisuje się więc kilka razy na minutę realną, a nie przy każdym żądaniu.

### 8.6. Kolejność blokad (zapobiega zakleszczeniom)

W każdej transakcji gospodarki blokady idą zawsze w tej kolejności:

1. `ttd_trasy` (jeśli dotyczy — istniejące `ttd_rozlicz`);
2. `gosp_energia` planety (węzeł energetyczny, 6.4), a w nim elektrownie graczy tej planety rosnąco po `id`;
3. `gosp_obiekty` rosnąco po `id` (`SELECT … FOR UPDATE`);
4. `gosp_zloza` obiektu;
5. `gosp_stany` rosnąco po kluczu głównym, a przy towarze z terminem zaraz po nim jego `gosp_stany_partie` rosnąco po `waznosc_s`;
6. `gosp_rezerwacje` (po stanie);
7. `gosp_kolejka` obiektu;
8. księga finansowa (część 4) — **zawsze ostatnia**;
9. dokumenty `zmien()` (`firmy`, `bank`) — gospodarka obiektów **nie woła** `zmien()` wewnątrz swojej transakcji.

Uprawnienia z dokumentu `firmy` (`firma_rola`) czyta się przez `wczytaj()` przed transakcją. Rola w firmie nie jest częścią stanu obiektu, więc nieaktualny odczyt grozi najwyżej odmową albo zgodą na granicy jednego żądania. Nie grozi niespójnością danych.

### 8.7. Wyzwalacze i spięcie z `ttd_rozlicz`

Nowa funkcja `gosp_rozlicz_do(int $T, ?array $obiekty = null)`:
1. (od części 3) zdarzenia zewnętrzne ≤ T w porządku czasu;
2. obiekty `tryb = 'gra'`, `status IN ('budowa','aktywny')` z `rozliczono_s < T`, rosnąco po `rozliczono_s`, najwyżej `GOSP_OBIEKTOW_NA_RAZ`;
3. każdy obiekt w **osobnej, krótkiej transakcji** (8.6). Błąd jednego obiektu nie blokuje reszty i trafia do dziennika błędów (`mg_bledy`, ISTNIEJE).

| Wyzwalacz | Co | Ocena |
|---|---|---|
| polecenie na obiekcie (kolejka, wydanie, rezerwacja, zmiana ról) | `gosp_obiekt_rozlicz($id, czas_teraz())` w transakcji polecenia | NOWE |
| odczyt obiektu, listy, telefonu | `gosp_obiekt_podglad` (bez zapisu) | NOWE |
| `ttd_rozlicz()` | na końcu, poza transakcją tras, woła `gosp_rozlicz_do(czas_teraz())` z limitem. Jedno wejście dla obu rozliczeń, więc wszystkie dzisiejsze wyzwalacze `ttd_rozlicz` (bank, firma, sceny, mapa, cron) przesuwają też obiekty. | ROZBUDOWA (`ttd.php`, kilka linii) |
| krok świata | `swiat_pora('gosp')` w akcjach listy obiektów | ISTNIEJE mechanizm, NOWE klucz |
| cron | nowy krok `gosp` w `$kroki` (`api/cron.php`): `gosp_rozlicz_do(czas_teraz())` bez limitu obiektów (czas ograniczony do 20 s realnych) | ROZBUDOWA |

**Znak życia crona i kroków świata** (wymóg z P1):

```sql
CREATE TABLE swiat_kroki (
  klucz VARCHAR(40) NOT NULL PRIMARY KEY COMMENT 'cron:gosp, cron:ttd, pora:gosp …',
  ostatni_real_s BIGINT NOT NULL,
  ostatni_swiat_s BIGINT NOT NULL,
  trwal_ms INT UNSIGNED NOT NULL DEFAULT 0,
  wynik VARCHAR(200) NOT NULL DEFAULT '' COMMENT 'np. „obiektów 37, odcinków 112” albo treść błędu'
);
```

`api/cron.php` zapisuje wiersz po każdym kroku (`INSERT … ON DUPLICATE KEY UPDATE`). Panel MG (`gm/czas.js`, akcja `mg_procesy` — ROZBUDOWA) pokazuje „cron: ostatnio 3 min temu”, więc wątpliwość autora („podobno działa”) da się sprawdzić jednym spojrzeniem.

**Moduł.** Logika obiektów, magazynów, wydobycia i produkcji to jeden spójny obszar (jeden silnik, jedne blokady). Proponowana nazwa: `api/zaklady.php`, z akcjami `zaklad_*` i `mg_zaklad_*`. Nazwa `api/gospodarka.php` jest zajęta (R12). Ostateczny podział modułów należy do części 5. Z powodu braku OPcache (R5) lepszy jest jeden plik niż trzy.

---

## 9. Wydobycie ze złóż (rozdz. 10)

### 9.1. Ocena

**NOWE.** Dzisiejsza produkcja planet (`gosp_rynek.produkcja_t_doba`, `gosp_produkcja`) to **tło**: stała, bez złóż i bez wyczerpania. Dalej zasila rynek NPC (część 3), ale **pomniejszona o udział kopalń przejętych przez graczy** (4.5.5). Złoże kopalni wyłonionej powstaje z ziarna przy materializacji (4.5.4), a jego nominalna wydajność W0 to udział kopalni w produkcji planety. Urobek gracza wchodzi na rynek dopiero przez sprzedaż (część 3). Suma tła i obiektów graczy jest średnio stała, więc nie ma podwójnego liczenia (PKB, część 4). Gdy kopalnia gracza się wyczerpie, po 20–90 dobach zastępuje ją w tle nowa (4.5.8). Złoża dodatkowe (budowa od zera, prospekcja, 9.7) zwiększają zdolność planety ponad dane `gosp_rynek`.

### 9.2. Tabela złóż

```sql
CREATE TABLE gosp_zloza (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  planeta_id INT UNSIGNED NOT NULL,
  lokalizacja_id BIGINT UNSIGNED NULL,
  towar VARCHAR(40) NOT NULL,
  rodzaj ENUM('skonczone','odnawialne') NOT NULL,
  zasob_poczatkowy DECIMAL(18,3) NOT NULL COMMENT 'Z0, w jednostce towaru',
  zasob DECIMAL(18,3) NOT NULL COMMENT 'Z w chwili rozliczono_s obiektu',
  zasob_maks DECIMAL(18,3) NULL COMMENT 'odnawialne: górna granica',
  regeneracja_doba DECIMAL(18,3) NOT NULL DEFAULT 0 COMMENT 'odnawialne: przyrost na dobę świata',
  wydajnosc_doba DECIMAL(18,3) NOT NULL COMMENT 'W0: wydobycie przy wszystkich mnożnikach = 1',
  jakosc DECIMAL(4,2) NOT NULL DEFAULT 1.00 COMMENT '0,50–1,50: mnoży wydajność',
  trudnosc DECIMAL(4,2) NOT NULL DEFAULT 1.00 COMMENT 'mnoży energię i utrzymanie (część 4)',
  prog_spadku DECIMAL(4,3) NOT NULL DEFAULT 0.300 COMMENT 'poniżej Z/Z0 wydajność maleje',
  prog_konca DECIMAL(4,3) NOT NULL DEFAULT 0.020 COMMENT 'poniżej Z/Z0 złoże wyczerpane',
  wydobyto DECIMAL(20,3) NOT NULL DEFAULT 0 COMMENT 'licznik narastający (8.5)',
  obiekt_id INT UNSIGNED NULL COMMENT 'kopalnia, która je eksploatuje; jedno złoże = jeden obiekt',
  odkryte TINYINT(1) NOT NULL DEFAULT 1 COMMENT '0 = istnieje, ale nikt o nim nie wie (prospekcja, etap późniejszy)',
  status ENUM('wolne','eksploatowane','wyczerpane','zamkniete') NOT NULL DEFAULT 'wolne',
  zrodlo VARCHAR(80) NOT NULL DEFAULT 'mg',
  UNIQUE KEY uq_gosp_zloza_obiekt (obiekt_id),
  KEY ix_gosp_zloza_planeta (planeta_id, towar),
  CONSTRAINT ck_gosp_zloza CHECK (zasob >= 0 AND jakosc BETWEEN 0.5 AND 1.5),
  FOREIGN KEY (planeta_id) REFERENCES mapa_planety (id),
  FOREIGN KEY (towar) REFERENCES gosp_towary (kod),
  FOREIGN KEY (obiekt_id) REFERENCES gosp_obiekty (id)
);
```

Jedno złoże obsługuje jeden obiekt (`UNIQUE`). Obiekt z profilem wydobycia ma najwyżej jedno złoże *[założenie: prostota rozliczenia; kopalnia z wieloma złożami to po prostu kilka obiektów]*.

### 9.3. Wzór wydajności

Wydobycie chwilowe [jednostka/dobę]:

```
W = W0 × jakosc × wydajnosc_poziomu × ulepszenia × M × P × E × G × g(Z)

M  = moc efektywna = min(moc_ustawiona, moc_limit) / 100           (4.2)
P  = personel: min(1, personel / personel_wymagany); P = 0, gdy personel < 50% wymaganego
E  = zasilanie grupy obiektu E_g, 0–1 (6.4.2), stałe na odcinku; brak zapłaty za energię to osobna sprawa (część 4, przez moc_limit)
G  = warunki planety × wydarzenia = G_planeta(typ_planety, kategoria towaru) × G_wydarzenia(t)
g(Z) = 1                        dla Z ≥ prog_spadku × Z0   (złoże bogate)
     = Z / (prog_spadku × Z0)   dla prog_konca × Z0 < Z < prog_spadku × Z0   (złoże słabnie)
     = 0                        dla Z ≤ prog_konca × Z0    (wyczerpane)
```

`G_planeta` *[kalibracja]*: słownik mnożników (typ planety × kategoria), domyślnie 1. Przykłady: `lodowa` × `woda_lod` = 1,3, `wulkaniczna` × `surowiec` = 1,15, `miasto` × `surowiec` = 0,6 (koszt terenu). Leży w stałej PHP `GOSP_PLANETA_MNOZNIK` do czasu, aż MG będzie chciał go zmieniać (wtedy tabela).

`G_wydarzenia(t)`: funkcja części 4 (rozbudowa `wydarzenia.php`) zwraca mnożnik stały na odcinkach i listę chwil zmian (granice odcinków, 8.2). Do czasu części 4 G_wydarzenia = 1.

„Technologia” z zadania to poziom obiektu (`wydajnosc_poziomu`), udoskonalenia z drzewa (10.8, mnożą W) i technologie wprowadzane przez MG (10.8). Narzędzia to wymóg towaru `narzedzia_gornicze` w magazynie `we` jako materiał rozbudowy (10.7).

### 9.4. Wyczerpanie — rozwiązanie analityczne

Na odcinku ze stałym `k = W0 × jakosc × wydajnosc × M × P × G` [jedn./dobę], z `Zs = prog_spadku × Z0` i czasem `τ` w dobach:

**Złoże skończone:**
- Faza bogata (Z ≥ Zs): `Z(τ) = Z − k·τ`. Do progu: `τ1 = (Z − Zs) / k`.
- Faza słabnąca (Zk < Z < Zs, Zk = prog_konca × Z0): `dZ/dτ = −k·Z/Zs`, więc `Z(τ) = Z·e^(−k·τ/Zs)`. Do wyczerpania: `τ2 = (Zs/k)·ln(Z/Zk)`.
- Wydobyto na odcinku = Z(początek) − Z(koniec).

**Złoże odnawialne** (bez fazy wykładniczej, `g = 1` do zera): `dZ/dτ = R − k` (R = `regeneracja_doba`), ograniczone do [0, `zasob_maks`]. Gdy Z = 0 i k > R, wydobycie = R. Same odcinki liniowe.

**Pełny magazyn** dodaje punkt podziału: `τ_pełny = wolne_t / (k × masa_t)` (w fazie wykładniczej: rozwiązanie `Z − Z·e^(−kτ/Zs) = wolne`, czyli `τ = −(Zs/k)·ln(1 − wolne/Z)`). Po nim W = 0 aż do zdarzenia wydania.

### 9.5. Przykład liczbowy *[kalibracja]*

Kopalnia `ruda_zelaza`, poziom 2 (wydajność 1,25), Z0 = 20 000 000 t, W0 = 40 000 t/dobę, jakość 1,1, moc 100%, personel 168/168, planeta skalista (G = 1). Magazyn `wy` poziomu 2 = 20 000 × 1,6 = 32 000 t.

- k = 40 000 × 1,1 × 1,25 = **55 000 t/dobę**.
- Magazyn pełny od zera po 32 000 / 55 000 = **0,58 doby (14 h)**. Bez regularnego wywozu kopalnia stoi większość czasu, a sprawna logistyka (część 3) bezpośrednio podnosi urobek.
- Faza bogata przy stałym wywozie: (20 mln − 6 mln) / 55 000 ≈ **255 dób**.
- Faza słabnąca: od 6 mln do 0,4 mln t: τ2 = (6 mln / 55 000) × ln(15) ≈ 109 × 2,708 ≈ **295 dób**, ale wydajność spada liniowo z zasobem. Przy Z = 1,2 mln (20% Z0) W = 55 000 × 1,2/6 = 11 000 t/dobę.
- **Opłacalność**: koszt stały kopalni poziomu 2 = 4 000 × 1,5 = 6 000 kr/doba + energia i płace (część 4). Ruda kosztuje 40 kr/t bazowo. Przy 11 000 t/dobę przychód brutto to ok. 440 000 kr/dobę, więc nadal opłacalna. Granica opłacalności to chwila, gdy W × (cena skupu − koszt transportu/t) < koszty dobowe. Odczyt obiektu pokazuje tę prognozę wprost: „przy obecnych cenach wydobycie przestaje się opłacać za ok. N dób”. Cenę dostarcza część 3, koszty część 4.

Skala wynika z podziału (4.5.3), a nie z arbitralnej liczby. Tło `gosp_produkcja` ma producentów rudy po 0,5–3 mln t na dobę (migracja 048), czyli od kilkunastu do ok. 75 kopalń na planetę przy `typowa_doba` = 40 000 t. Jedna kopalnia gracza to ułamek procenta do kilku procent planety. Gracz, który chce poruszyć rynkiem planety, musi kupić wiele kopalń. To łączy się z ochroną przed monopolem (część 4, rozdz. 30). Pytanie O5 jest tym samym rozstrzygnięte.

### 9.6. Zamknięcie i rekultywacja

Wyczerpane złoże: `status = 'wyczerpane'`, obiekt dostaje status odczytu „złoże wyczerpane” (sam obiekt zostaje, pracuje magazyn), a silnik zapisuje chwilę odkrycia następnego złoża `udzial_do_s` (4.5.8). Nowe złoże nie należy do tego obiektu. Zarządca może:
- zamknąć obiekt (porzucenie, 4.4);
- przebudować go na `magazyn`, o ile profil na to pozwala (etap późniejszy);
- poprosić MG o nowe złoże albo kupić nową kopalnię, gdy ktoś ją już odkryje (4.5.8).

Złoże „zamknięte” przez MG albo ISB zatrzymuje wydobycie (granica odcinka) bez zmiany zasobu.

### 9.7. Skąd się biorą złoża

- **Główna droga:** złoża kopalń wyłonionych powstają z ziarna przy zakupie (4.5.4): `W0 = udział × Q`, `Z0 = W0 × 368 × lata_zasobu` (3–15 lat z ziarna) *[kalibracja]*. Nie trzeba ich zakładać migracją.
- **Następcy wyczerpanych kopalń:** odkrywane w tle po 20–90 dobach (4.5.8). Odtwarzają dawną zdolność planety, niczego ponad nią nie dodają i nie są wydarzeniem gospodarczym. Ich złoża powstają z ziarna przy zakupie, jak w głównej drodze.
- **Złoża dodatkowe:** MG tworzy je akcją (11.1) dla budowy od zera albo jako nagrodę fabularną.
- **Później:** prospekcja (misje, skanery, `wyprawy`), `odkryte = 0 → 1`. Złoża od wydarzeń („odkrycie złoża”, rozdz. 26) zakłada część 4 przez tę samą funkcję co MG. To złoża **ponad** produkcję planety, inaczej niż następcy z 4.5.8.

---

## 10. Produkcja i receptury (rozdz. 11)

### 10.1. Ocena

**NOWE.** Jedyny łańcuch przetwarzania w kodzie to metal stoczni (`TTD_METALE`, `ttd_stocznie_doba`). Pozostaje, a jego wpięcie opisuje 10.9.

### 10.2. Receptury

```sql
CREATE TABLE gosp_receptury (
  kod VARCHAR(40) NOT NULL PRIMARY KEY,
  nazwa VARCHAR(120) NOT NULL,
  profile SET('przetwornia','huta','fabryka','kompleks','stocznia') NOT NULL COMMENT 'gdzie wolno ją uruchomić',
  poziom_min TINYINT UNSIGNED NOT NULL DEFAULT 1,
  czas_cyklu_s INT UNSIGNED NOT NULL COMMENT 'przy wydajności 1,0',
  energia_mwh DECIMAL(12,3) NOT NULL DEFAULT 0 COMMENT 'na cykl — koszt w części 4',
  koszt_kr DECIMAL(14,2) NOT NULL DEFAULT 0 COMMENT 'koszt bezpośredni cyklu poza nakładami — część 4',
  strata_proc DECIMAL(5,2) NOT NULL DEFAULT 0 COMMENT 'ile % nominalnego wyrobu przepada (spada z poziomem)',
  jakosc DECIMAL(4,2) NOT NULL DEFAULT 1.00 COMMENT 'mnoży wydajność; receptury lepsze/gorsze tej samej rzeczy',
  technologia VARCHAR(40) NULL COMMENT 'gosp_technologie.kod u posiadacza kolejki (10.8); NULL = brak wymogu',
  licencja VARCHAR(40) NULL COMMENT 'część 4',
  aktywna TINYINT(1) NOT NULL DEFAULT 1,
  opis VARCHAR(300) NOT NULL DEFAULT ''
);

CREATE TABLE gosp_receptury_pozycje (
  receptura VARCHAR(40) NOT NULL,
  strona ENUM('we','wy') NOT NULL,
  towar VARCHAR(40) NOT NULL,
  ilosc DECIMAL(18,3) NOT NULL COMMENT 'na jeden cykl, w jednostce towaru',
  glowny TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'wy: wyrób główny (strata dotyczy go); pozostałe wy = produkty uboczne',
  PRIMARY KEY (receptura, strona, towar),
  KEY ix_gosp_rec_towar (towar, strona),
  CONSTRAINT ck_gosp_rec CHECK (ilosc > 0),
  FOREIGN KEY (receptura) REFERENCES gosp_receptury (kod),
  FOREIGN KEY (towar) REFERENCES gosp_towary (kod)
);
```

Wymagania z rozdz. 11:
- nakłady i produkty: pozycje `we`/`wy`;
- straty: `strata_proc` i produkty uboczne (np. `zlom_przemyslowy`);
- czas: `czas_cyklu_s`;
- energia: `energia_mwh`;
- koszty: `koszt_kr`;
- technologia: `technologia`, `poziom_min`;
- wydajność: poziom obiektu × `jakosc`;
- poziom jakości: `jakosc` (6.5).

**Przykład z zadania: 5 t rudy + 2 t węgla → 3 t stali.**

| receptura | profile | czas cyklu | we | wy | strata |
|---|---|---|---|---|---|
| `durastal_z_rudy` | huta | 3 600 s | `ruda_zelaza` 5 000 t, `wegiel` 2 000 t | `durastal` 3 000 t (główny), `zlom_przemyslowy` 150 t | 4% |
| `durastal_ze_zlomu` | huta | 2 400 s | `zlom_przemyslowy` 1 200 t, `wegiel` 300 t | `durastal` 1 000 t | 2% |
| `komponenty_stoczniowe` | fabryka, kompleks | 7 200 s | `durastal` 600 t, `elektronika` 40 t, `czesci_maszyn` 60 t | `komponenty_stoczniowe` 300 t | 3% |

**Zmiana (18|12|16, decyzja autora):** durastal z rudy ma skład ze świata gry. Na 1 t: ruda żelaza 1,6 t, węgiel 0,5 t, cersja (`zersium`) 20 kg, lommit 20 kg, karwanium 4 kg, meleenium 2 kg, neutronium 1 kg; ubocznie 50 kg złomu. Surowce kosztują 127 kr na tonę po cenach bazowych, z tego domieszki 48 kr. Durastal ze złomu bez zmian. Migracja 174 = SQL 094. Tabela wyżej i rachunek niżej pokazują dawny skład.

Kontrola wartości (ceny bazowe z migracji 050, durastal 350 kr/t): nakład 5 000 × 40 + 2 000 × 30 = 260 000 kr, wyrób 3 000 × 0,96 × 350 = 1 008 000 kr + złom. Wartość dodana jest wyraźnie dodatnia, czyli przetwarzanie się opłaca. Koszt cyklu, energię i płace bilansuje część 4. *[kalibracja]*

### 10.3. Wydajność i straty

```
czas_cyklu_efektywny = czas_cyklu_s / (wydajnosc_poziomu × ulepszenia × jakosc × P × E × G_wydarzenia)    (sekundy świata)
tempo przy mocy M < 1: czas_cyklu_efektywny / M
wyrob_glowny = ilosc × (1 − strata_efektywna)
strata_efektywna = strata_proc × (1 − 0,15 × (poziom − 1))   (min. 0)   [kalibracja]
```

E to zasilanie grupy obiektu (E_g, 6.4.2). Moc i personel rozciągają cykl, a nie zmniejszają wsadu. Dzięki temu ilości w magazynie zostają „okrągłe” i czytelne, a rezerwacja miejsca na wyrób jest dokładna.

### 10.4. Kolejka produkcyjna

```sql
CREATE TABLE gosp_kolejka (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  obiekt_id INT UNSIGNED NOT NULL,
  nr SMALLINT UNSIGNED NOT NULL COMMENT 'kolejność; czoło = najmniejszy nr wśród niezakończonych',
  receptura VARCHAR(40) NOT NULL,
  tryb ENUM('ilosc','ciagle') NOT NULL DEFAULT 'ilosc',
  cykli_zlecono INT UNSIGNED NULL COMMENT 'NULL dla trybu ciagle',
  cykli_wykonano INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'licznik narastający (8.5)',
  cykl_start_s BIGINT NULL COMMENT 'początek trwającego cyklu; NULL = żaden nie trwa',
  cykl_czas_s INT UNSIGNED NULL COMMENT 'długość trwającego cyklu ustalona przy starcie',
  status ENUM('czeka','pracuje','brak_wejscia','brak_miejsca','wstrzymana','zakonczona','anulowana') NOT NULL DEFAULT 'czeka',
  posiadacz_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL COMMENT 'czyje nakłady i czyje wyroby',
  posiadacz_id VARCHAR(40) NOT NULL,
  utworzono_s BIGINT NOT NULL,
  klucz VARCHAR(64) NOT NULL,
  UNIQUE KEY uq_gosp_kolejka_klucz (klucz),
  UNIQUE KEY uq_gosp_kolejka_nr (obiekt_id, nr),
  KEY ix_gosp_kolejka_obiekt (obiekt_id, status),
  FOREIGN KEY (obiekt_id) REFERENCES gosp_obiekty (id),
  FOREIGN KEY (receptura) REFERENCES gosp_receptury (kod),
  FOREIGN KEY (posiadacz_rodzaj, posiadacz_id) REFERENCES gosp_podmioty (rodzaj, id)
);
```

**Etap 1: jedna linia na obiekt.** Pracuje tylko czoło kolejki. Rozbudowa przyspiesza linię (wydajność), ale nie dokłada linii. Uzasadnienie: kilka linii, które konkurują o te same nakłady, wymaga reguły podziału i mnoży punkty podziału odcinków. To zysk dla rozgrywki dopiero w kompleksie (10.8).

**Cykl:**
1. **Start** (chwila t): czoło ma `status IN ('czeka','pracuje','brak_wejscia','brak_miejsca')`. Warunki:
   - w strefie `we` są nakłady posiadacza dostępne na cały cykl (z jego wolnej puli albo rezerwacji `cel = 'produkcja'`);
   - w strefie `wy` jest miejsce na cały wyrób, licząc wyroby trwającego cyklu.

   Jeśli warunki są spełnione: pobranie nakładów (ruch `produkcja_pobranie`), `cykl_start_s = t`, `cykl_czas_s = czas efektywny`, `status = 'pracuje'`. Jeśli nie: `brak_wejscia` albo `brak_miejsca` i obiekt stoi aż do zdarzenia, które to zmieni.
2. **Koniec** (t + `cykl_czas_s`): wyrób do `wy` (ruch `produkcja_wyrob`), `cykli_wykonano + 1`. Jeśli `cykli_wykonano = cykli_zlecono`, pozycja przechodzi w `zakonczona` i czołem zostaje następna. Natychmiast próba startu kolejnego cyklu w tej samej chwili.

**Rozliczenie hurtem (bez pętli po cyklach).** Na odcinku ze stałymi parametrami i tą samą recepturą liczba cykli, które się zmieszczą:

```
n = min( floor((T − t_start) / c),                           — czas
         min_po_nakładach floor(dostępne_we / ilosc_we),     — nakłady
         floor(wolne_wy / (Σ ilosc_wy × masa_t)),            — miejsce (już po odjęciu trwającego)
         cykli_zlecono − cykli_wykonano )                    — zlecenie
```

Silnik stosuje n cykli jednym zapisem: pobranie n × nakład, wyrób n × wyrób, licznik + n. Dalej ewentualnie jeden cykl „w toku”. Przy x3600 sto dób pracy huty (2 400 cykli) to jedno obliczenie i jeden wiersz ruchu na towar w oknie.

**Brak surowców albo miejsca = automatyczne zatrzymanie, automatyczne wznowienie.** Status `brak_*` nie wymaga polecenia. Najbliższe zdarzenie, które dostarczy towar albo zwolni miejsce, rozlicza obiekt do swojej chwili (8.3) i w tej samej chwili uruchamia cykl. Gracz dostaje jedno powiadomienie przy zmianie statusu (wzór jak komunikaty tras w `ttd_rozlicz`, które powiadamiają tylko przy zmianie).

**Polecenia gracza** (wszystkie z `klucz`):
- `dodaj` (receptura, tryb, liczba cykli);
- `przestaw` (zmiana `nr`);
- `wstrzymaj` / `wznow`;
- `anuluj`.

Anulowanie trwającego cyklu zwraca **nakłady** pomniejszone o połowę straty *[kalibracja]*. Bez kary można by „pauzować” cykl i omijać czas. Polecenia nie mogą zmienić trwającego cyklu poza jego anulowaniem.

**Wstrzymanie w środku cyklu** (zarządca albo moc = 0): cykl zostaje „zamrożony”. Pozostały czas zapisuje się w `cykl_czas_s` jako reszta, a `cykl_start_s` wraca do NULL. Wznowienie zaczyna od reszty.

### 10.5. Zapotrzebowanie obiektu (sygnał dla części 3)

Zapotrzebowanie na dobę jest **liczone**, nie zapisywane: Σ po aktywnych pozycjach kolejki (nakład × 86 400 / `czas_cyklu_efektywny`) + niedobór do `min_zapas` w `we`. To wejście dla automatów zaopatrzenia, kontraktów i NPC dostawcy ostatniej szansy (część 3).

### 10.6. Przykład przebiegu

Huta poziomu 1, receptura `durastal_z_rudy` (c = 3 600 s), tryb ciągły. W `we` jest 23 000 t rudy i 10 000 t węgla, `wy` pusty (15 000 t), moc 100%.
- Nakłady wystarczą na min(23 000 / 5 000, 10 000 / 2 000) = min(4, 5) = **4 cykle**.
- Miejsce: wyrób na cykl 2 880 t durastalu + 150 t złomu = 3 030 t, więc 15 000 / 3 030 = **4 cykle**.
- 4 cykle trwają 4 h. Po 4 h: `we` 3 000 t rudy i 2 000 t węgla, `wy` 11 520 t durastalu i 600 t złomu, status `brak_wejscia`.
- Po 9 h przylatuje 20 000 t rudy (część 3). Silnik rozlicza do 9 h (bez zmian, stoi), przyjmuje rudę i startuje cykl o 9:00. Węgla jest na 1 cykl. Cykl 5 kończy się o 10:00, potem znów `brak_wejscia` (węgiel).
- Gracz widzi na telefonie: „Huta stoi od 10:00: brak węgla (potrzeba 2 000 t na cykl). Zapas rudy na 4 cykle.”

### 10.7. Budowa i rozbudowa

```sql
CREATE TABLE gosp_budowy (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  obiekt_id INT UNSIGNED NOT NULL,
  poziom_docelowy TINYINT UNSIGNED NOT NULL,
  status ENUM('czeka_na_materialy','trwa','zakonczona','anulowana') NOT NULL,
  start_s BIGINT NULL,
  koniec_s BIGINT NULL,
  klucz VARCHAR(64) NOT NULL,
  UNIQUE KEY uq_gosp_budowy_klucz (klucz),
  KEY ix_gosp_budowy_obiekt (obiekt_id, status),
  FOREIGN KEY (obiekt_id) REFERENCES gosp_obiekty (id)
);
```

Przebieg:
1. Zlecenie (właściciel): rezerwacja kosztu budowy (część 4). Status `czeka_na_materialy`.
2. Materiały z `gosp_profile_materialy` muszą leżeć w strefie `we`, np. `prefabrykaty`, `durastal`, `narzedzia_gornicze`. Gdy są wszystkie (sprawdza silnik przy rozliczeniu albo przy dostawie), pobranie materiałów (ruch `budowa_pobranie`), `start_s`, `koniec_s = start + czas_budowy_s` i `trwa`.
3. W czasie trwania `moc_limit` jest ograniczony do `postoj_przy_rozbudowie × 100`. Robi to silnik jako granica odcinka, a nie jako zapis.
4. `koniec_s` to granica odcinka: `poziom = docelowy`, pojemności i wydajność rosną od tej chwili, ograniczenie mocy znika, wpis do historii (`rozbudowa`).

Nowy obiekt przechodzi tę samą ścieżkę z `poziom_docelowy = 1` przy `status = 'budowa'`. Budowa tworzy popyt na materiały, co przy rynku z części 3 daje naturalny łańcuch: kopalnia → huta → fabryka prefabrykatów → budowa nowej kopalni.

### 10.8. Drzewo udoskonaleń i technologie (NOWE, decyzja autora O4)

**Zasada.** Obiekt rośnie na dwa sposoby: przez **poziomy** (10.7) i przez **drzewo udoskonaleń** (konkretne ulepszenia z warunkami). Nowe **technologie** nie pochodzą z automatycznych badań. Wprowadza je MG ręcznie albo fabularnie w grze, np. jako nagrodę misji, łup, kontrakt z Imperium czy kradzież przez wywiad.

```sql
-- Technologia: odblokowanie wprowadzone przez MG. Globalnie albo tylko dla wskazanych podmiotów.
CREATE TABLE gosp_technologie (
  kod VARCHAR(40) NOT NULL PRIMARY KEY,
  nazwa VARCHAR(120) NOT NULL,
  opis VARCHAR(400) NOT NULL DEFAULT '',
  dostepna_wszystkim TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = każdy może używać (technologia upowszechniona)',
  wprowadzono_s BIGINT NULL COMMENT 'NULL = istnieje w danych, ale jeszcze nie weszła do gry'
);

CREATE TABLE gosp_technologie_podmiotow (
  technologia VARCHAR(40) NOT NULL,
  podmiot_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL,
  podmiot_id VARCHAR(40) NOT NULL,
  od_s BIGINT NOT NULL,
  zrodlo VARCHAR(200) NOT NULL COMMENT 'fabularnie: misja, kontrakt, decyzja MG…',
  PRIMARY KEY (technologia, podmiot_rodzaj, podmiot_id),
  FOREIGN KEY (technologia) REFERENCES gosp_technologie (kod),
  FOREIGN KEY (podmiot_rodzaj, podmiot_id) REFERENCES gosp_podmioty (rodzaj, id)
);

-- Węzeł drzewa udoskonaleń profilu. Efekty to mnożniki; brak efektu = 1.
CREATE TABLE gosp_ulepszenia (
  kod VARCHAR(40) NOT NULL PRIMARY KEY,
  profil VARCHAR(30) NOT NULL,
  nazwa VARCHAR(120) NOT NULL,
  wymaga_ulepszenia VARCHAR(40) NULL COMMENT 'rodzic w drzewie',
  wymaga_poziomu TINYINT UNSIGNED NOT NULL DEFAULT 1,
  wymaga_technologii VARCHAR(40) NULL,
  wydajnosc DECIMAL(5,3) NOT NULL DEFAULT 1,
  strata DECIMAL(5,3) NOT NULL DEFAULT 1,
  energia DECIMAL(5,3) NOT NULL DEFAULT 1,
  pojemnosc DECIMAL(5,3) NOT NULL DEFAULT 1,
  personel DECIMAL(5,3) NOT NULL DEFAULT 1,
  koszt_kr DECIMAL(16,2) NOT NULL COMMENT 'część 4',
  czas_s INT UNSIGNED NOT NULL,
  FOREIGN KEY (profil) REFERENCES gosp_profile (kod),
  FOREIGN KEY (wymaga_ulepszenia) REFERENCES gosp_ulepszenia (kod),
  FOREIGN KEY (wymaga_technologii) REFERENCES gosp_technologie (kod)
);

CREATE TABLE gosp_obiekty_ulepszenia (
  obiekt_id INT UNSIGNED NOT NULL,
  ulepszenie VARCHAR(40) NOT NULL,
  od_s BIGINT NOT NULL COMMENT 'od tej chwili działa (granica odcinka)',
  PRIMARY KEY (obiekt_id, ulepszenie),
  FOREIGN KEY (obiekt_id) REFERENCES gosp_obiekty (id),
  FOREIGN KEY (ulepszenie) REFERENCES gosp_ulepszenia (kod)
);
-- Materiały ulepszenia: ta sama postać co gosp_profile_materialy (osobna tabela gosp_ulepszenia_materialy).
```

**Przebieg.** Zamówienie ulepszenia przechodzi tę samą ścieżkę co rozbudowa (`gosp_budowy`, 10.7), z dodatkową kolumną `ulepszenie` zamiast `poziom_docelowy`: koszt, materiały w `we`, czas, a od `koniec_s` działają nowe mnożniki. Warunki sprawdza się przy zamówieniu:
- rodzic w drzewie;
- poziom obiektu;
- technologia: `dostepna_wszystkim` albo wiersz w `gosp_technologie_podmiotow` dla **zarządcy**.

Technologia odebrana później (decyzja fabularna) nie zdejmuje już zbudowanych ulepszeń *[założenie: nic nie znika graczowi z obiektu]*.

**Efekt** = iloczyn mnożników wszystkich ulepszeń obiektu. Wchodzi do wzorów 9.3 (wydajność), 10.3 (czas cyklu, straty) i 6.4 (pobór energii). Receptura z `gosp_receptury.technologia` wymaga technologii u posiadacza kolejki.

Przykład gałęzi huty *[kalibracja]*:
- `huta_piec_lukowy` (poziom ≥ 2): energia ×1,3, straty ×0,7;
- następnie `huta_odzysk_zlomu`: wydajność ×1,1;
- następnie `huta_durastal_wojskowy` (technologia `durastal_klasy_wojskowej`, wprowadzana przez MG): odblokowuje recepturę lepszego wyrobu.

**Dalsze etapy (ogólnie):**
- **Kompleks przemysłowy:** kilka linii (`gosp_kolejka.linia`), podział nakładów według kolejności linii w każdej chwili startu. Rozliczenie łączy zdarzenia wszystkich linii w jedną oś czasu (kolejka zdarzeń w pamięci).
- **Przezbrojenie:** czas zmiany receptury na linii.
- **Awarie:** losowe z ziarna (`obiekt`, okno) jak `ttd_los`, czyli deterministyczne.

### 10.9. Stocznie i porty w rękach graczy (decyzja autora O6)

Gracze mogą kupować stocznie i porty, gdy ich na to stać. Ograniczeniem jest cena, a nie zakaz.

**Stocznie.** Stocznie floty świata (`ttd_swiat.st[]` dla `TTD_STOCZNIE`, `TTD_METALE`, `ttd_stocznie_doba`) **zostają w etapie 1 bez zmian** (ISTNIEJE). Kolejny krok:
- każda stocznia z `TTD_STOCZNIE` dostaje wiersz obiektu `stocznia` (tryb `gra`), właściciel = obecni właściciele stoczni w `ttd_swiat` (`ttd_wlasciciele_stoczni`, spółki NPC);
- metal dowieziony na planetę stoczni trafia do magazynu `we` obiektu, a `ttd_stocznie_doba` pobiera „metal” z magazynu według `TTD_METALE` zamiast z liczby w dokumencie;
- gracz kupuje stocznię w całości od spółki (cena rzędu setek mln kr *[kalibracja]*) albo udziały (część 4). Wtedy dostaje przychód ze sprzedaży statków z jej pochylni.

Decyzja o rytmie budowy, cenach statków i migracji `ttd_swiat` należy do części 3 (rynek statków) i części 5.

**Porty.** Port planety ma jakość 1–5 (`ttd_port_jakosc`, ISTNIEJE). Na planecie wyłania się tyle terminali, ile wynosi jakość portu (klucz `P:port:i`, 4.5). **Kupić terminal można na każdej planecie**, także przy jakości 1–2 (wtedy jest jeden albo dwa terminale). `ttd_port_jakosc` zwraca zawsze co najmniej 1. Wymaganie „port ≥ 3” z profilu (`gosp_profile.wymaga_portu`, 5.2) dotyczy **tylko budowy nowego terminalu od zera**: na małej planecie nie ma infrastruktury, żeby dobudować kolejne nabrzeże. Zakup istniejącego terminalu wyłonionego nie sprawdza `wymaga_portu`. Ta sama reguła dotyczy każdego profilu: `wymaga_portu`, `urbanizacja_min` i `typy_planet` są warunkami budowy, a obiekt wyłoniony z danych planety już je spełnia z definicji, a nazwane porty i terminale tła (rodzaje `port`, `terminal`) mogą być ożywione przez MG. Właściciel terminalu dostaje opłaty portowe według swojego udziału w ruchu portu (4.5.3). Przydział przeładunków i parametry własnego nabrzeża (`gosp_terminale`) opisuje część 3 (8.7), a stawki i księgowanie część 4. Może też rozbudować terminal, co podnosi jakość portu planety (wpływ na `TTD_PORT_TEMPO` i `TTD_PORT_ODPRAWA`). To etap późniejszy, ogólnie.

---

## 11. Działania MG, przypadki brzegowe i testy

### 11.1. Akcje MG (NOWE)

Każda akcja MG zapisuje ślad:
- zmiany ról i statusu: `gosp_obiekty_historia` z `mg = 1` i obowiązkowym `powod`;
- zmiany towaru: `gosp_ruchy` z `rodzaj = 'korekta_mg'`, `kto` = gracz-MG.

Wspólny dziennik działań MG (rozdz. 28) ustala część 5. Te dwie tabele już dają pełną historię w obszarze tej części.

| Akcja | Metoda | Co robi |
|---|---|---|
| `mg_zaklad_zapisz` | POST | tworzy albo zmienia obiekt: profil, poziom, planeta, role, `tryb` (ożywienie obiektu tła), nadpisanie pojemności |
| `mg_zaklad_status` | POST | zawieszenie, zajęcie, zwolnienie, zniszczenie, nacjonalizacja (z powodem) |
| `mg_zaklad_magazyn` | POST | korekta stanu (+/−), blokada/zajęcie, zmiana posiadacza |
| `mg_zloze_zapisz` | POST | tworzy albo zmienia złoże: zasób, wydajność, jakość, status, przypisanie do obiektu; odnowienie wyczerpanego złoża kasuje jeszcze nieodkrytego następcę (4.5.8) |
| `mg_receptura_zapisz`, `mg_profil_zapisz`, `mg_towar_zapisz` | POST | dane słownikowe (z ochroną z 6.3 p. 5 i blokadą usunięcia używanych kodów) |
| `mg_zaklady` | GET | przegląd: obiekty, statusy, przestoje, zaległe rozliczenia (`rozliczono_s` najstarsze), ostatni cron (`swiat_kroki`) |
| `mg_zaklad_spojnosc` | GET | test spójności (11.3) dla obiektu albo wszystkich |
| `mg_technologia_zapisz`, `mg_technologia_nadaj` | POST | wprowadza technologię do gry (globalnie albo dla podmiotu, ze źródłem fabularnym); odebranie nie zdejmuje zbudowanych ulepszeń (10.8) |
| `mg_ulepszenie_zapisz` | POST | węzły drzewa udoskonaleń profilu |
| `mg_energia_zapisz` | POST | moc elektrowni, paliwo, zapas, mnożnik dowozu planety, podział potrzeby tła na grupy zasilania (6.4); najpierw rozlicza węzeł do teraz |
| `mg_wylanianie_zapisz` | POST | słownik wyłaniania (4.5.2); zmiana nie rusza zamrożonych par planeta–towar |

Każda zmiana parametru obiektu przez MG najpierw rozlicza obiekt do teraz (8.3). Zmiana działa od chwili zmiany i nigdy wstecz.

### 11.2. Przypadki brzegowe

| # | Przypadek | Oczekiwane zachowanie |
|---|---|---|
| B1 | Dwa równoległe żądania sprzedaży tego samego towaru (gracz w dwóch kartach) | Drugie czeka na `FOR UPDATE` stanu i widzi pomniejszone dostępne, więc `brak`. Nie ma ujemnego stanu ani podwójnej sprzedaży. |
| B2 | To samo polecenie wysłane dwa razy (powtórka sieci) | Ten sam `klucz` uderza w UNIQUE, więc odpowiedź to wynik pierwszego. Nie ma drugiego ruchu. |
| B3 | Rozliczenie wywołane równolegle z crona i z żądania | Jedno trafia w `rozliczono_s = ?` (8.4), drugie dostaje 0 wierszy i wycofuje transakcję. Stan identyczny. |
| B4 | Tydzień bez żadnych żądań, x1 | Pierwsze żądanie: kopalnia 1–3 odcinki, huta tyle odcinków, ile było braków i dostaw. Czas obliczenia stały. |
| B5 | Instancja x3600, godzina realna bez graczy, bez crona | 150 dób świata, wynik **identyczny** z rozliczeniem co minutę (liczniki narastające). Historia ma ~2–3 wiersze zbiorcze na towar. |
| B6 | Zmiana tempa x60 → x3600 w trakcie okna | Okno historii się zmienia, ale stany nie, bo wzór liczy z czasu świata, a nie z tempa. |
| B7 | Pauza instancji | `czas_teraz()` stoi, więc odcinki zerowej długości, niczego nie dopisuje. |
| B8 | Pełny magazyn kopalni, wywóz po 3 dobach | Urobek liczony od chwili wywozu. Złoże nie tracone w przestoju. |
| B9 | Cykl huty w toku, transport zabiera wyroby poprzedniego cyklu | Miejsce na wyrób trwającego cyklu już było policzone przy starcie, więc żaden konflikt. |
| B10 | Psujący się towar zarezerwowany pod transport | Partia psuje się w chwili `waznosc_s`; strata najpierw z dostępnego, potem rezerwacja `naruszona` + powiadomienie celu. |
| B11 | Sprzedaż obiektu w trakcie cyklu | Rozliczenie do chwili sprzedaży. Cykl w toku kończy się na rachunek posiadacza kolejki (sprzedającego), wyroby mają jego jako posiadacza i podlegają 7.8. |
| B12 | Koniec dzierżawy w czasie, gdy nikt nie gra | `do_s` to granica odcinka: zarządca wraca w dokładnej chwili `do_s`, niezależnie od chwili rozliczenia. |
| B13 | Zmiana jednostki towaru z istniejącymi stanami | MG dostaje odmowę (6.3 p. 5). |
| B14 | Usunięcie receptury używanej w kolejce | Odmowa (klucz obcy). Wolno `aktywna = 0`: nowe pozycje zablokowane, trwające kończą pracę. |
| B15 | Złoże wyczerpane w środku okna | Granica odcinka w τ wyczerpania. Wydobycie w oknie równe dokładnie Z − Zk. |
| B16 | Obiekt tła (`tryb = 'tlo'`) | Silnik go pomija. Odczyty, mapa i radar działają jak dziś. |
| B17 | Gracz bez wiersza w `gosp_podmioty` wydaje polecenie | `gosp_podmiot_gracza` zakłada wiersz w tej samej transakcji. |
| B18 | Moc 0 przez część 4 (brak środków i kredytu) | Odcinek z M = 0: nie ma wydobycia ani startu cykli, a trwający cykl zostaje zamrożony (10.4). Po przywróceniu wraca od reszty. |
| B19 | Dwie firmy kupują tę samą kopalnię wyłonioną w tej samej sekundzie | `UNIQUE (wylonienie)` + `FOR UPDATE`: druga widzi właściciela-gracza i dostaje odmowę (obiekt nie jest już na sprzedaż u NPC). |
| B20 | Gracz kupuje kopalnię, a potem odsprzedaje NPC | Od zakupu udział znika z tła, a od odsprzedaży wraca. Średnia produkcja tła + nominalna produkcja obiektów gry = Q w każdej chwili (poza przerwą z B25). |
| B21 | Odczyt listy kopalń planety przez 50 graczy naraz | Lista liczona z ziarna, bez zapisu i blokad. Ten sam wynik u każdego. |
| B22 | Brak paliwa na planecie w czasie, gdy nikt nie gra | Węzeł energetyczny ma granicę odcinka w chwili zapas = 0 i od tej chwili E < 1 (najpierw spada E_g cywilów), niezależnie od chwili rozliczenia. |
| B23 | Gracz zwiększa moc huty w czasie kryzysu energetycznego | Polecenie najpierw rozlicza węzeł do teraz, nowe D obowiązuje od tej chwili. E planety spada, a dodatkowy prąd dla huty oddają najpierw cywile. Dopiero gdy ich E_g = 0, spada E_g całego przemysłu. |
| B24 | MG odbiera technologię | Zbudowane ulepszenia zostają; nowe zamówienia i receptury z tą technologią są zablokowane. |
| B25 | Złoże kopalni gracza wyczerpuje się, gdy nikt nie gra; pierwsze żądanie 200 dób później | `t_w` i `udzial_do_s` wynikają ze wzoru. Rynek dostaje powrót udziału do tła w chwili `udzial_do_s`, a nie w chwili żądania. Na liście jest już kopalnia `P:X:i:2`. |
| B26 | Gracz próbuje sprzedać NPC kopalnię z wyczerpanym złożem | Odmowa. Może ją porzucić; udział wraca do tła tylko raz, w `udzial_do_s`. |
| B27 | Nacjonalizacja huty w czasie kryzysu energetycznego | Najpierw rozliczenie węzła i obiektu do teraz. Od tej chwili huta jest w grupie `imperium` (E_g = 1), a D przemysłu i Imperium zmienia się o jej pobór. |

### 11.3. Test spójności (`mg_zaklad_spojnosc`)

Dla każdego obiektu `gra`:
1. Σ `gosp_ruchy.zmiana` po (strefa, towar, posiadacz) = `gosp_stany.ilosc` (z tolerancją 0,001 × liczba okien).
2. Σ (`ilosc − pobrano`) aktywnych rezerwacji ≤ `gosp_stany.ilosc` dla każdego stanu.
3. Zajętość strefy ≤ pojemność (z tolerancją, gdy MG zmniejszył pojemność: wtedy przekroczenie jest dozwolone, ale przyjęcia są zablokowane).
4. `gosp_zloza.zasob_poczatkowy − wydobyto + regeneracja` = `zasob` (dla odnawialnych z uwzględnieniem okien).
5. Liczba cykli: Σ wyrobów z ruchów `produkcja_wyrob` dla pozycji kolejki = `cykli_wykonano × wyrób × (1 − strata)`.
6. Dla każdej pary (planeta, pula), czyli towaru albo `port` / `energia` (4.5.3): Σ `udzial` obiektów w trybie `gra` bez minionego `udzial_do_s` ≤ 1, każde miejsce listy ma najwyżej jeden taki obiekt, a klucze `wylonienie` mają numer ≤ zamrożonego n.
7. Odcinki `gosp_energia_odcinki` są ciągłe od najstarszego `rozliczono_s` obiektów planety.

Wynik to lista rozbieżności, a nie automatyczna naprawa. Naprawa to ruch `korekta_mg` z powodem.

### 11.4. Proste testy (do `narzedzia/` jak `narzedzia/mostek/test_silnik.py`)

Silnik odcinków to czyste funkcje (stan, parametry, t0, t1) → (stan, ruchy). Można je testować bez bazy:

| Test | Sprawdza |
|---|---|
| T1 Równoważność kroków | rozliczenie 0→100 dób jednym wywołaniem = 100 wywołań po dobie = 144 000 wywołań po minucie (różnica ≤ 0,001 na towar) |
| T2 Wyczerpanie | złoże skończone: Σ wydobycia do wyczerpania = Z0 − Zk; τ fazy bogatej i słabnącej zgodne ze wzorami 9.4 |
| T3 Pełny magazyn | kopalnia stoi dokładnie od τ_pełny; złoże bez ubytku w przestoju |
| T4 Receptura | 10.6 krok po kroku: stany po 4 h, po 9 h, po 10 h |
| T5 Brak miejsca | cykl nie startuje, gdy wyrób się nie zmieści; startuje w chwili wydania |
| T6 Idempotencja | dwa rozliczenia tego samego okna dają jeden zestaw ruchów |
| T7 Rezerwacje | dostępne nigdy < 0; wydanie z cudzej rezerwacji odrzucone |
| T8 Determinizm kolejności | rozliczenie obiektów A, B w kolejności A→B i B→A daje te same stany |
| T9 Granice odcinków zdarzeń | koniec dzierżawy, koniec rozbudowy i zmiana mocy działają w dokładnej chwili, niezależnie od chwili wywołania |
| T10 Wyłanianie | ta sama planeta daje tę samą listę przy każdym wywołaniu; Σ udziałów = 1; po materializacji i–tego obiektu reszta listy się nie zmienia |
| T11 Bilans planety | średnia produkcja tła + Σ nominalnej produkcji obiektów gry = Q po dowolnej serii zakupów i odsprzedaży |
| T12 Energia | przykład 6.4.5: zapas kończy się po 160 dobach, potem E = 0,84, E_g przemysłu 1, a cywilów 0,395; rozliczenie jednym wywołaniem = rozliczeniu co dobę |
| T13 Termin przydatności | partie 600 t (doba 0) i 400 t (doba 50), termin 120 dób, wydanie 500 t w dobie 100: zeszło z partii z doby 0 (FIFO), w dobie 120 przepada 100 t, zostaje 400 t; `gosp_stany.ilosc` = Σ partii po każdym kroku; wynik ten sam przy rozliczeniu jednym wywołaniem i co okno (część 5, S34) |
| T14 Kolejność zasilania | dane z 6.4.5 dla A = 9 500, 8 000, 4 000 i 1 000 MW: E_g (Imperium, szpitale, przemysł, cywile) = (1; 1; 1; 1), (1; 1; 1; 0,395), (1; 1; 0,488; 0), (1; 0,625; 0; 0); zawsze Σ E_g × D_g = A; E_g nie zmienia się, gdy huta staje z braku rudy |
| T15 Następne złoże i wahania | ten sam klucz daje zawsze to samo opóźnienie w [20, 90] dób; produkcja tła wraca dokładnie w `udzial_do_s`; średnia `s(t)` z 40 000 dób w [−0,05; 0,05], każda wartość w [−1, 1]; wynik ten sam przy rozliczeniu co dobę i jednym wywołaniem po 200 dobach |

Scenariusze z bazą (wydobycie → transport → produkcja → sprzedaż) należą do zbioru testów części 5 (rozdz. 37).

---

## 12. Punkty styku — do ustalenia w części 3 i 4

### 12.1. Do ustalenia w części 3 (rynek i transport)

1. **Kolejność zdarzeń transportu.** Przepięcie `ttd_rozlicz` z porządku po id trasy na porządek czasu, żeby dostawy i odbiory z obiektów przychodziły chronologicznie (8.3). Do tego czasu działa reguła „spóźnionej dostawy”.
2. **Załadunek z obiektu i rozładunek do obiektu.** Trasa (`ttd_trasy`) z punktem `obiekt` zamiast samego rynku planety: rezerwacja `cel = 'transport'` przy planowaniu, wydanie przy załadunku, przyjęcie częściowe przy rozładunku (7.7). Co z nadmiarem, którego obiekt nie przyjmie.
3. **Towar w drodze.** Przypisanie ładunku do transportu (rozdz. 16) i posiadacz ładunku w drodze. Ta część kończy się na wydaniu z magazynu.
4. **Sprzedaż urobku i wyrobów na rynek planety** (`gosp_rynek`/`ttd_zapasy`): po jakiej cenie i czy obiekt na planecie sprzedaje bez transportu (np. przez port, punkt skupu).
5. **Jednostki w transporcie.** Ładowność statków w tonach (`TTD_KLASY`): ładunek = ilość × `masa_t`. Czy `objetosc_m3` ogranicza ładownię.
6. **Zapotrzebowanie obiektów** (10.5) jako wejście dla automatów zaopatrzenia, NPC dostawcy ostatniej szansy i cen (popyt lokalny).
7. **Warunki składowania** a `warunki_transportu` (106): wspólny słownik albo mapowanie.
8. **Wygaszenie `handel.php`** i `firmy…dane.magazyn[]`: co z towarem w magazynach firm z dawnych szlaków (zerować w prealfie czy przenieść do obiektu `magazyn`).
9. **Zmiana `gosp_rynek.planeta` (nazwa) na `planeta_id`.** Nowe tabele tej części używają id.
10. **Stocznia jako obiekt** z magazynem metalu i jej sprzedaż graczom (10.9): rynek statków, przychód właściciela z pochylni.
11. **Produkcja tła po przejęciach** (4.5.5): `ttd_rynek_bazowy` czyta `gosp_produkcja_tla()` zamiast `produkcja_t_doba`. Zużycie tła pomniejsza `gosp_zuzycie_tla()` (część 3, 4.5). **Uzgodnione w części 3.** Otwarty zostaje wpływ na `gielda_podaz`.
12. **Energia w rynku** (6.4.3): E_g grup mnoży produkcję i zużycie tła **wyłącznie w rynku** (część 3, 4.6). Do popytu na paliwo dochodzi tylko niedobór węzła N, bo dowóz tła już jest w danych rynku (6.4.1). Dostawy paliwa do węzła idą przez rozładunek na rynek planety (część 3, 4.6). **Uzgodnione w części 3**; kto płaci za paliwo węzła: część 4.
13. **Opłaty portowe** właściciela terminalu: przydział z udziałów i własne nabrzeże `gosp_terminale` (część 3, 8.7). **Uzgodnione w części 3.** Otwarty zostaje wpływ rozbudowy terminali na jakość portu (10.9).

### 12.2. Do ustalenia w części 4 (finanse i polityka)

1. **Rachunek podmiotu** w nowej księdze z kluczem (`rodzaj`, `id`) z `gosp_podmioty`. Powiązanie z tabelą `podmioty` giełdy (koniec łączenia po nazwie).
2. **Pobieranie kosztów obiektu:** `utrzymanie_kr_doba`, energia (`energia_mw`, `energia_mwh`), płace (`personel` × stawka), `koszt_kr` receptury. Z rachunku `finansujacy` (albo zarządcy). Chwila pobrania (cykl, doba) i zbiorczość przy wysokim tempie: te same okna co 8.5?
3. **Sterowanie `moc_limit`** przez ścieżkę braku środków: ostrzeżenie → ograniczenie → zatrzymanie (rozdz. 23), z zachowaniem zasady „saldo ≥ 0, najpierw linia kredytowa”.
4. **Czynsze i udziały z umów** (`stawka_kr_doba`, `udzial_proc` w `gosp_obiekty_umowy`) oraz cena przy sprzedaży i przejęciu obiektu (4.4).
5. **Bankructwo** → `status = 'zajety'` → przejęcie/porzucenie: kto decyduje i po jakim czasie. Zobowiązania po porzuceniu.
6. **Licencje:** słownik, wydawanie, cofanie, kontrole ISB (`gosp_profile.licencja`, `gosp_towary.licencja`, `gosp_receptury.licencja`). Do tego czasu obiekty z licencją zakłada tylko MG (5.4).
7. **Wydarzenia gospodarcze:** funkcja mnożników dla obiektu (wydobycie, produkcja, magazyn) i lista chwil zmian (granice odcinków, 8.2). Wydarzenia dziś mają dokładność doby (`Y-m-d`).
8. **Zajęcia i przepadek towaru** (rezerwacje `zajecie`, przekazanie do `imperium`) jako narzędzie ISB i komornika.
9. **PKB:** wartość wydobycia i wartość dodana produkcji z `gosp_ruchy` (7.6). Wycena po cenach bazowych albo rynkowych.
10. **Wycena obiektów** (majątek firm dla CDEX, rozdz. 25): wartość odtworzeniowa z `koszt_budowy_kr` poziomów, zapasy po cenie referencyjnej.
11. **Cena zakupu obiektu wyłonionego od NPC i cena odkupu** (4.4, 4.5). Propozycja do oceny: wartość ≈ W0 × cena referencyjna × 120 dób *[kalibracja]*, odkup przez NPC ok. 60–70% (jak skup ostatniej szansy). Limit udziałów jednego podmiotu w produkcji planety (ochrona przed monopolem, rozdz. 30).
12. **Taryfa energii** (kr/MWh) dla obiektów i przychód elektrowni graczy (6.4.4). Płatność tylko za energię dostarczoną (× E_g).
13. **Pakiety startowe specjalizacji** (5.3): transport = 5 najtańszych małych kurierów z `TTD_KLASY` (dziś stałe `yt1300` i tylko w instancjach); co dostają pozostałe specjalizacje i czy pakiet działa w grze właściwej.
14. **Technologie fabularne** (10.8): czy przekazanie technologii między podmiotami (sprzedaż licencji, kradzież przez wywiad) ma iść przez kontrakty i księgę.

---

## 13. Zgodność wstecz i migracja (zarys dla części 5)

| Co | Dziś | Po wdrożeniu tej części |
|---|---|---|
| `gosp_towary` | ok. 90 towarów, wszystko w tonach | + kolumny z wartościami domyślnymi (t, 1) — kod rynku i transportu działa bez zmian; słownik kategorii zakładany z `SELECT DISTINCT kategoria` |
| `gosp_obiekty` (tło) | ok. 100 obiektów (103 id w migracjach) | `tryb = 'tlo'`, role `swiat`, profil z 5.3 — mapa, radar, dane publiczne bez zmian |
| `firmy…dane.zaklady[]` | etykiety MG | przestaje być czytane; MG zakłada obiekty `mg_zaklad_zapisz`; lista do usunięcia ze specu dokumentu |
| `firmy…dane.magazyn[]` | ilości dla szlaków `handel.php` | przechodzi do `gosp_stany` w porcie planety, posiadacz = firma, termin przydatności liczony od migracji (część 5, 35.1); `handel.php` wygasa (12.1 p. 8) |
| `katalog.towary`, `towary` (giełda) | drugi i trzeci katalog | bez nowych pól; `towary` wiązane z `gosp_towary.kod` (część 4, giełda) |
| Martwe tabele v2 `magazyny`, `magazyn_partie` | nieużywane | do usunięcia migracją porządkową (część 5) |
| Bazy | `hololink`, `hololink_i1` | każda migracja w obu (folder wdrożeń `SQL/hololink*`); dane tła identyczne, złoża i obiekty graczy per świat |

Kolejność migracji tej części (numery nada wdrożenie):
1. `gosp_podmioty` + wiersze `imperium`, `swiat`;
2. `gosp_kategorie` + kolumny `gosp_towary`;
3. `gosp_profile*`;
4. rozbudowa `gosp_obiekty` + przypisanie tła;
5. `gosp_stany`, `gosp_stany_partie`, `gosp_rezerwacje`, `gosp_ruchy`;
6. `gosp_zloza`;
7. `gosp_receptury*`, `gosp_kolejka`, `gosp_budowy`;
8. `swiat_kroki`;
9. `gosp_wylanianie` + dane słownika, `gosp_wylanianie_planet`;
10. `gosp_energia`, `gosp_energia_odcinki`;
11. `gosp_technologie*`, `gosp_ulepszenia*`, `gosp_obiekty_ulepszenia`.

Każda migracja jest bezpieczna do ponownego wykonania (`information_schema` / `IF NOT EXISTS`, jak w 106 i 138).

**Wycofanie:** tabele 1, 3 i 5–11 są nowe (`DROP` w odwrotnej kolejności). Kolumny `gosp_towary` i `gosp_obiekty` mają wartości domyślne i nikt ze starego kodu ich nie czyta, więc mogą zostać. Jedyna zmiana nie do cofnięcia bez skryptu to `AUTO_INCREMENT` na `gosp_obiekty.id`, która jest neutralna dla starego kodu.

**Etapy wdrożenia tej części** (wpięcie w plan rozdz. 36):
- etap 1 „fundament danych i katalog”: pkt 1–2;
- etap 2 „własność”: pkt 3–4 (bez kolejki);
- etap 3 „magazyny i rezerwacje”: pkt 5 + funkcje 7.5 + akcje MG magazynu;
- etap 4 „wydobycie i produkcja”: pkt 6–9 + silnik 8 + wyłanianie (4.5) + spięcie z `ttd_rozlicz` + krok crona;
- etap 4a „energia planet”: pkt 10 (może wejść razem z etapem 4: bez niego E = 1);
- etap 4b „udoskonalenia”: pkt 11.

Każdy etap kończy test spójności (11.3) i testy T1–T15 dla swojego zakresu.

---

## 14. Pytania do autora i odpowiedzi

### 14.1. Odpowiedzi autora (17–18|12|16) i ustalenia

| Pytanie | Odpowiedź autora | Ustalenie w dokumencie |
|---|---|---|
| **O1.** Czy profil firmy ogranicza obiekty? | Nie. Każda firma może kupić kopalnię czy hutę. Specjalizacja określa tylko pakiet startowy (dziś firma transportowa: 5 najtańszych małych kurierów). Kopalnie i huty mają się wyłaniać z szumu: planeta produkuje 5 mln t metalu, więc gracz kupuje jedną z setek kopalń na niej. | Obiekty wyłonione z produkcji planety, liczone z ziarna i materializowane przy zakupie; bilans z tłem (4.5). Profil firmy = pakiet startowy (5.3). |
| **O3.** Energia: koszt czy zasób planety? | Realistycznie: każda planeta ma elektrownie. Gdy zabraknie plazmy czy innego paliwa, planeta ma realne problemy energetyczne. | Węzeł energetyczny planety z paliwem i współczynnikiem zasilania E; elektrownie do kupienia (6.4). |
| **O4.** Technologie? | Poziomy obiektów są dobre, do tego drzewo udoskonaleń. Nowe technologie wprowadzane ręcznie albo fabularnie w grze. | Drzewo `gosp_ulepszenia`; technologie nadaje MG, bez automatycznych badań (10.8). |
| **O5.** Skala złóż graczy | (wynika z O1) | Udział obiektu wynika z podziału produkcji planety na setki obiektów (4.5.3, 9.5). |
| **O6.** Stocznie i porty dla graczy? | Mogą kupować stocznie i porty, jeśli się tak wzbogacą. | Zakup stoczni z `TTD_STOCZNIE` i terminali portów; ograniczeniem jest cena (5.2, 10.9). |
| **Psucie** (pytanie części 5, P2) | Towar ma datę przydatności, abstrakcyjnie długą (np. żywność); popsuty towar przepada (18\|12\|16). | Partie z terminem przydatności zamiast półokresu (7.3a); magazyny firm przechodzą do `gosp_stany` z terminem liczonym od migracji (13). |
| **O7.** Czy planeta trwale traci wyczerpaną kopalnię? | „zróbmy tak, że jak jedna się wyczerpuje ktoś znajduje drugą nową i produkcja jest w miare stabilna, ale fluktuuje” (18\|12\|16) | Nowa kopalnia w tle po 20–90 dobach i wahania produkcji do ±10% (4.5.8). Że należy ona do NPC, a obiekt gracza zostaje wyczerpany, to *[założenie]*. |
| **O8.** Kto ma pierwszeństwo przy braku energii? | „Imperium > sztpitale > przemys > cywile” (18\|12\|16) | Cztery grupy zasilane kolejno, w grupie po równo (6.4.2). Przypisanie obiektów do grup to *[założenie]*. |

### 14.2. Wciąż otwarte

- **O2.** Czy gracz może prowadzić obiekt osobiście (zarządca = `gracz`), czy zawsze przez firmę? Model obsługuje oba. Rekomendacja: przez firmę, bo wtedy rachunki i giełda są prostsze (część 4). **Rzutuje na część 4** (rachunki osobiste vs firmowe w kosztach).
