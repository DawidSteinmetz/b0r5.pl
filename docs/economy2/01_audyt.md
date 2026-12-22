# HOLOLINK ECONOMY 2.0 — część 1: audyt repozytorium (17|12|16)

Zakres: rozdziały 2, 3–6 zadania (`00_prompt.md`) w części „co jest dziś” oraz rozdział 31 (integracja). Ten plik niczego nie projektuje. Nowe systemy opisują części 2–5. Stan kodu: commit `cf513cf` na `main` (pliki gospodarki są takie same w kopii roboczej jak w commicie. Wyjątek to `api/cron.php`, gdzie w kopii roboczej doszedł krok `npc` niezwiązany z gospodarką).

---

## 1. Jak czytać

### 1.1. Oznaczenia

| Znak | Znaczenie |
|---|---|
| **ISTNIEJE** | Mechanizm działa w kodzie i w tej postaci da się go użyć w Economy 2.0. |
| **ROZBUDOWA** | Mechanizm jest, ale brakuje mu części wymagań z zadania albo ma potwierdzoną wadę. |
| **NOWE** | W kodzie nie ma niczego, co tę mechanikę realizuje (najwyżej zaczątek danych albo nazwa). |
| *[przypuszczenie]* | Wniosek z kodu, którego nie sprawdzono uruchomieniem. Wszystko bez tego znaku to fakt odczytany z pliku. |

Lokalnie nie ma PHP ani MySQL, więc **niczego nie uruchamiano**. „Potwierdzone kodem” znaczy: wynika wprost z przeczytanych linii, a nie z testu.

Odwołania mają postać `plik:funkcja` albo `tabela.kolumna`. Akcje API to `api/?a=<akcja>`, GET do odczytu i POST z JSON-em do zmian (`api/index.php`, nagłówek pliku). Każdy POST musi mieć nagłówek `X-Datapad: 1`.

### 1.2. Co przeczytano

| Plik | Zakres |
|---|---|
| `api/bank.php` | cały |
| `api/publiczne.php` | cały |
| `api/cron.php` | cały |
| `api/wydarzenia.php` | linie 1–175 w całości, obsługa akcji (175–235) przez wyszukanie `case`/`wymagaj`/`zmien` |
| `api/ttd.php` | 1–1660 (akcje, katalog statków, rynek, ceny, rozliczanie), 1789–1935 (statki w locie, rozwój planet); dalsza część (ranking, kapitanowie 1935–2624) tylko spis funkcji i sprawdzenie uprawnień akcji |
| `api/ttd_swiat.php` | 1–80, 421–500 (krok świata), 637–700 (wyniki spółek dla giełdy), 718–760 i 880–895 (akcje); reszta: spis funkcji |
| `api/czas.php` | 1–60 (`czas_teraz`, `swiat_pora`); resynchronizacja procesów — tylko spis funkcji |
| `api/polaczenie.php` | 16–150 (konfiguracja, instancje, zegar) |
| `api/instancje.php` | 36–97 (zegar, zarządca czasu) |
| `api/index.php` | 1–15, 60–500 (obsługa błędów, `odpowiedz`, pamięć publiczna, `ja`, uprawnienia, kolejność modułów) |
| `api/dane_sql.php` | 1–60, 395–595 (`wczytaj`, `zmien`, blokady, przeniesienie z `datapad_dane`) |
| `api/dane_sql_specy.php` | dokumenty `bank`, `wydarzenia`, `katalog`, `firmy`, `ttd_swiat`, `ttd_klasy_mg` |
| `api/firmy.php` | 12–40, 225–300, 500–800 (operacje gracza i akcje), 984–1000, 1150–1206 (decyzje MG o kursach) |
| `api/handel.php` | 1–60 (ceny), 190–274 (wykonanie kursu, automaty); `handel_symuluj` (60–190) nie czytany |
| `api/gielda.php` | 1–18, 186–200, 297–460, 545–645, 700–872 |
| `api/firmy_npc.php` | nagłówek i spis funkcji |
| `api/archiwum_cen.php` | nagłówek, `archiwum_notuj` (początek), akcja MG |
| `api/gospodarka.php` | nagłówek i spis funkcji; wywołania z `api/poklad.php`, `api/radar.php`, `api/ruch.php` |
| `api/wyprawy.php` | stałe kryształów i `wyprawa_zloze` (820–860) |
| `api/schema.sql` | wersja z commitu `cf513cf`: tabele gospodarki, transportu, giełdy, zegara, archiwum cen i nieużywany schemat „v2” |
| `api/migracje/` | nagłówki 138, 145, 146 i definicje tabel z 145 |
| `js/aplikacje/mapa_ttd.js` | nagłówek (1–40) i lista wołanych akcji API; reszta (1770 linii) **nie czytana** |
| `gm/*.js` | tylko listy wołanych akcji API (`mg.js`, `wydarzenia.js`, `statki.js`, `archiwum.js`, `czas.js`) |

### 1.3. Czego nie przeczytano (jawnie)

- Treści interfejsów: `js/aplikacje/mapa_ttd.js` poza nagłówkiem, `js/aplikacje/bank.js`, `firma.js`, `gielda.js`, `gm/mg.js` i pozostałych paneli MG. Opis UX w tym audycie opiera się na wołanych akcjach, nie na kodzie widoków.
- `api/handel.php:handel_symuluj`, `api/gospodarka.php` (poza nagłówkiem), `api/komorka.php`, `api/agencja.php`, `api/wywiad.php` (poza nagłówkiem i listą kategorii).
- Generatorów danych w `narzedzia/gospodarka/` i `narzedzia/gielda/` oraz plików wdrożeniowych w `SQL/hololink*/`.
- `api/schema.sql` w kopii roboczej. Ma ok. 13 tys. linii niezatwierdzonych zmian innej pracy, więc audyt opiera się na wersji z commitu. **Uwaga:** schemat w commicie nie zawiera jeszcze tabel z migracji 145 (`bank_konta`, `firmy_graczy` itd.). Ich definicje wzięto z `api/migracje/145_dane_bez_json.sql`.
- Stanu baz produkcyjnych (liczba wierszy, faktycznie wykonane migracje, czy cron jest ustawiony). Tego nie da się odczytać z repozytorium.

---

## 2. Mapa modułów gospodarki

### 2.1. Wejście i infrastruktura

**`api/index.php` — jedno API.** Wczytuje wszystkie moduły (`require` w stałej kolejności, z pomiarem Server-Timing) i woła `obsluz_<moduł>($akcja, $post)` po kolei. Pierwszy moduł, który zna akcję, kończy żądanie przez `odpowiedz()` (`never`). Kolejność istotna dla gospodarki: instancje → wydarzenia → bank → firmy → … → giełda → archiwum cen → czas → … → publiczne → ttd. Uprawnienia sprawdzają trzy funkcje:
- `ja()` zwraca konto z sesji albo `null` (gość);
- `wymagaj_logowania()` zwraca 401 bez sesji;
- `wymagaj_mg()` zwraca 403, gdy `rola ≠ 'mg'`.

Zabezpieczenia na wejściu:
- `lacze_pilnuj()` (`api/limity.php`): limit zapytań na minutę dla gościa i gracza;
- nagłówek `X-Swiat`: POST z karty otwartej w innym świecie dostaje 409.

`odpowiedz_publiczna()` trzyma ciężkie odpowiedzi publiczne w `api/dane/pamiec/` przez `$ttl` sekund realnych.

**`api/dane_sql.php` — `wczytaj()` / `zmien()`.** To dawne dokumenty JSON. Od migracji 145 leżą w tabelach opisanych w `api/dane_sql_specy.php`, a migracja 146 usuwa `datapad_dane` (zob. 3.2).
- `zmien($nazwa, fn)`: transakcja, `INSERT IGNORE` + `SELECT … FOR UPDATE` na wierszu `dane_blokady.nazwa`, wczytanie **całego** dokumentu, zmiana w PHP, zapis różnicy (wiersze nowe, zmienione i usunięte).
- Zapis zagnieżdżony na tym samym połączeniu dołącza do zewnętrznej transakcji.
- `baza_dokumentu()`: dokument `uzytkownicy` zawsze z bazy głównej (`DOKUMENTY_WSPOLNE`), reszta z bazy bieżącego świata.

**`api/polaczenie.php` — bazy i zegar.**

| Funkcja | Co robi |
|---|---|
| `instancja_kod()` | kod świata z ciasteczka `dp_instancja` (null = gra właściwa) |
| `polaczenie_kont()` | baza główna |
| `polaczenie_bazy()` | baza bieżącego świata; w instancji dodatkowo `SET timestamp = <czas świata>`, więc `NOW()` w SQL zwraca czas świata |
| `polaczenie_swiata($kod)` | osobne połączenie, np. dla podglądu banku innego świata |
| `zegar_wczytaj()`, `zegar_licz()`, `zegar_teraz()`, `zegar_tempo()` | zegar instancji z tabeli `instancja_zegar` |

**`api/czas.php`.**
- `czas_teraz()` (= `zegar_teraz()`) to jedyne źródło „teraz” dla mechanik.
- `swiat_pora($klucz)` to krok świata przy tempie > x60: najwyżej raz na `SWIAT_KROK_REALNY_S = 5` s realnych, znacznik w pliku `api/dane/krok_<świat>_<klucz>.txt`.
- Akcje MG: `mg_procesy` (GET), `mg_bledy` (GET), `mg_resynchronizuj` (POST). Resynchronizacja przesuwa końce procesów (skoki, podróże) i zapisuje je w tabeli `resynchronizacje`.

**`api/instancje.php`.**

| Akcja | Metoda | Uprawnienie | Co robi |
|---|---|---|---|
| `instancje` | GET | każdy | lista światów |
| `instancja_wybierz` | POST | każdy | ustawia ciasteczko świata |
| `mg_zegar` / `zegar_ustaw` | POST | MG; zarządca czasu (`instancja_zegar.zarzadca_login`) tylko tempa x60/x3600 i pauza | tempo, pauza, doganianie, wyznaczenie zarządcy |

**`api/cron.php`** to postęp świata bez graczy. CLI: `php api/cron.php [świat]`. WWW: `?klucz=` z `konfiguracja-bazy.php`. Jeden przebieg naraz na świat (`flock`). Kroki:
1. `dane` (przeniesienie z `datapad_dane`);
2. `floty`;
3. `ttd` (`ttd_rozlicz`);
4. `wywiad`;
5. `gielda` (`gielda_dociagnij`);
6. `spolki` (`firmy_npc_uzgodnij`);
7. w kopii roboczej dodatkowo `npc`.

Nagłówek proponuje harmonogram „co 1–5 minut dla każdego świata”. **Czy cron jest ustawiony na hostingu — nie wiadomo** (pytanie P1).

### 2.2. Moduły gospodarcze — odpowiedzialność, funkcje, akcje

#### `api/ttd.php` + `api/ttd_swiat.php` — transport galaktyczny „OPEN TTD” (rdzeń dzisiejszej gospodarki)

Odpowiedzialność:
- firmy przewozowe z kredytem;
- katalog statków `TTD_KLASY` (ok. 50 modeli; ładowność t, cena, utrzymanie/dobę, tempo przeładunku t/h, hipernapęd, kategorie ładunku, stocznie);
- trasy A⇄B z ładunkiem w obie strony;
- leniwe rozliczanie kursów w czasie świata;
- rynek z zapasami;
- utrzymanie floty, pensje, odsetki;
- rozwój planet od dostaw;
- rankingi;
- kapitanowie NPC z bonusami EotE;
- flota świata (stocznie, rynek statków, budżety NPC, kapitanowie-armatorzy, najem);
- wyniki spółek dla giełdy w instancjach.

Główne funkcje:

| Obszar | Funkcje |
|---|---|
| Rozliczanie | `ttd_rozlicz`, `ttd_rozlicz_odczyt`, `ttd_rozlicz_jesli_trzeba`, `ttd_uruchom`, `ttd_zatrzymaj` |
| Czasy kursu | `ttd_czasy`, `ttd_czasy_kursu`, `ttd_czasy_cyklu`, `ttd_czas_portu` |
| Rynek i ceny | `ttd_port_jakosc`, `ttd_magazyn`, `ttd_rynek`, `ttd_rynek_bazowy`, `ttd_rynek_ceny`, `ttd_zapas`, `ttd_zapas_zmien`, `ttd_cena`, `ttd_ceny_nogi` |
| Bank firm | `ttd_ksieguj`, `ttd_koszty_doby` |
| Rozwój planet | `ttd_wklad_kursu`, `ttd_rozwoj`, `ttd_wchlon` |
| Rankingi | `ttd_ranking` |
| Flota świata (`ttd_swiat.php`) | `ttd_swiat_krok`, `ttd_stocznie_doba`, `ttd_npc_doba`, `ttd_npc_kurs`, `ttd_npc_rozladunek`, `ttd_zaspokojenie`, `ttd_niedobor_marza`, `ttd_cena_rynkowa`, `ttd_gielda_wyniki` |

Akcje:

| Akcja | Metoda | Uprawnienie | Uwagi |
|---|---|---|---|
| `ttd_mapa` | GET | gość też | PKB planet (bańki), statki w locie (gracze + NPC), salda firm zalogowanego; `?bez_planet=1` |
| `ttd_spolki` | GET | gość też | woła `firmy_npc_uzgodnij()` |
| `ttd_ranking` | GET | zalogowany | |
| `ttd_statki`, `ttd_trasy`, `ttd_podglad` | GET | zalogowany (tylko jego firmy; MG — wszystkie) | `ttd_podglad` = widok telefonu |
| `ttd_finanse` | GET | zarząd firmy | okresy doba (14) / tydzień (12); koszty floty i odsetek odczytuje z **tytułów** wpisów banku |
| `ttd_czas_kursu` | GET | zalogowany | projektant tras: czasy i ceny „dokładnie jak przy rozliczeniu” |
| `ttd_trasa_zapisz`, `ttd_trasa_status`, `ttd_trasa_zatrzymaj`, `ttd_trasa_usun` | POST | zarząd firmy (`TTD_ROLE_ZARZADU` = właściciel, menedżer; MG — wszystkie) | |
| `ttd_firmy` | GET | zalogowany | pełne `ttd_rozlicz()` |
| `ttd_firma_zaloz` | POST | zalogowany | jedna firma przewozowa na gracza i świat; kredyt startowy `TTD_KREDYT_START` = 1 mln kr |
| `ttd_kredyt` | POST | zarząd | kroki 100 tys., limit 5 mln, 4%/rok |
| `ttd_statek_kup` | POST | zarząd | z placu stoczni albo zamówienie budowy |
| `ttd_statek_sprzedaj`, `ttd_najem`, `ttd_najem_koniec` | POST | zarząd | `ttd_swiat.php` |
| `ttd_kapitanowie` (GET), `ttd_kapitan_zatrudnij`, `ttd_kapitan_przydziel`, `ttd_kapitan_zwolnij` (POST) | | zarząd | |
| `ttd_mg_statki` (GET), `ttd_mg_klasa_zapisz`, `ttd_mg_klasa_wycofaj`, `ttd_mg_klasa_usun`, `ttd_mg_statek_dodaj` (POST) | | MG | modele i sztuki statków |

Okręty wojskowe na mapie (`ttd_mg_okret*`, `api/statki_mg.php`) to akcje MG poza gospodarką.

Zależności:
- czyta `firmy` (flota w dokumencie), `bank`, `gosp_towary`, `gosp_rynek`, `mapa_planety`, `planety_gry`, `lokalizacje`, `budynki_hangar`;
- woła `gielda_mnoznik_towaru`, `publ_rynek`, `publ_jawna`, `archiwum_notuj`, `patrol_powiadom` (powiadomienia), `firmy_npc_instrumenty`.

#### `api/gospodarka.php` — gospodarka tła (migracja 048)

Odpowiedzialność: obiekty tła (huty, fabryki, porty, składy — `gosp_obiekty`) i linie dostaw NPC (`gosp_linie`). Statków linii nie ma w bazie: ich fazy liczy się z czasu na radar (`gosp_statki`).

Sam plik **nie ma akcji**. Jego funkcje wołają:
- `api/poklad.php`: `gosp_obiekt` (GET, zalogowany), `gosp_planeta_dostawy` (GET, MG), `mg_minibaza` (GET, MG, plik SQL);
- `api/radar.php`: `gosp_statki`;
- `api/ruch.php`: `gosp_obiekty_mapy`.

Wg zadania (rozdział 31) to kandydat na „`api/gospodarka.php`”. **Nazwa jest już zajęta** przez gospodarkę tła.

#### `api/publiczne.php` — dane publiczne rynku (migracja 096)

Funkcje: `publ_rynek` (rynek planety z rozwojem i kursem CDEX), `publ_pkb`, `publ_dostawy` (dostawy NPC i graczy z 24 h), `publ_linie` (turystyka), `publ_jawna` (filtr widoczności).

Akcje, wszystkie **GET i dostępne dla gościa** (POST → 405): `publiczne_planeta`, `publiczne_towary`, `publiczne_towar`, `publiczne_ranking`, `publiczne_linie`.

#### `api/handel.php` — dawny handel firm

Odpowiedzialność: ceny towarów **katalogu** (`katalog.towary`) na planetach katalogu z „specyfiką” (mnożniki towaru albo kategorii). Do tego dzienne wahanie ±8% (`HANDEL_WAHANIA`), spread ±5% (`HANDEL_SPREAD`) i wpływ wydarzeń. Symuluje i wykonuje „szlaki” firm (`handel_symuluj`, `handel_wykonaj`) oraz automaty, które powtarzają szlak co N dni (`handel_automaty`, najwyżej 12 obiegów na wywołanie).

Plik **nie ma własnych akcji**. Woła go `api/firmy.php`: `handel_automaty()` przy `firmy`, `firma`, `mg_firmy`; `handel_ceny_dnia()` przy `firma`; `handel_wykonaj()` przy `mg_szlak_status`.

**To osobny, starszy system cen niż `gosp_rynek`/`ttd_rynek`** (zob. ryzyko R7).

#### `api/firmy.php` (+ `api/firmy_npc.php`) — firmy, katalog, kandydaci

Odpowiedzialność:
- dokument `firmy`: firma = id, nazwa, profil, skala, członkowie z rolą, `dane` z listami flota/budynki/załoga/szlaki/magazyn/pojazdy/zakłady/misje/cele;
- dokument `katalog`: towary, planety ze specyfiką, oferty nieruchomości, lokacje, spółki, NPC;
- pula kandydatów;
- szlaki handlowe zatwierdzane przez MG.

Profile (`PROFILE_FIRM`): `transport`, `komorka`, `agencja`, `wydobycie`, `produkcja`, `finanse`. Role (`ROLE_FIRMY`): `wlasciciel`, `menedzer`, `pracownik`. Zmieniać mogą tylko właściciel i menedżer.

`firmy_npc.php`: każda notowana spółka CDEX dostaje firmę NPC z menedżerem i rachunkiem (`firmy_npc_uzgodnij`). Jej statystyki (`firma_npc_uzupelnij`) są **liczone, nie zapisywane** i czyta je tylko wywiad.

Akcje:

| Akcja | Metoda | Uprawnienie | Uwagi |
|---|---|---|---|
| `firmy` | GET | zalogowany | lista jego firm |
| `firma` | GET | członek albo MG | wyciąg z rachunku przez `zmien('bank', …)` (blokada zapisu przy odczycie), ceny dnia `handel_ceny_dnia` |
| `firma_operacja` | POST | członek; zmiany: właściciel/menedżer | operacje: `statek_nazwa`, `przydziel`, `budynek_pracownicy`, `budynek_kup`, `test`, `kandydat_test`, `kandydat_zatrudnij`, `przelew`, `szlak_zapisz`, `szlak_zglos`, `szlak_zatrzymaj`, `szlak_wznow`, `szlak_usun` (profile komórka i agencja mają własne operacje w `komorka.php`/`agencja.php` — nie czytane) |
| `firma_sprawdz_szlak` | POST | członek albo MG | wycena bez zapisu |
| `mg_katalog`, `mg_katalog_zapisz`, `mg_kandydaci`, `mg_kandydaci_zapisz`, `mg_firmy`, `mg_firma_zapisz`, `mg_firma_usun`, `mg_szlak_status` | GET/POST | MG | |

#### `api/gielda.php` — giełda CDEX

Odpowiedzialność: giełdy planetarne, instrumenty (spółki i towary), dzienne kursy, portfele i transakcje. Wszystko w tabelach relacyjnych: `gielde`, `instrumenty`, `kursy_dzienne`, `portfele_gieldowe`, `transakcje_gieldowe`, `towary`, `podmioty`, `firmy`. Definicje instrumentów wracają do dokumentu `katalog` (`mg_gielda_zapisz` → `zmien('katalog')`).

Model kursu (`gielda_krok`):

`ln P(d) = ln P(d−1) + powrót·(ln F − ln P(d−1)) + σ·niepewność·ε(symbol, d)`

gdzie `F = cena bazowa × mnożnik wydarzeń × gielda_podaz() × (instancje: ttd_gielda_wyniki)`.

Funkcje: `gielda_dociagnij` (dopisuje brakujące dni, najwyżej `GIELDA_MAX_DNI` = 730), `gielda_mnoznik_towaru` (kurs towaru 0,5–2 → ceny towaru na planetach), `gielda_podaz` (zapasy transportu → kurs 0,8–1,25), `gielda_podmiot_uzytkownika` (konto → `podmioty.id` **po nazwie postaci**).

Akcje:

| Akcja | Metoda | Uprawnienie |
|---|---|---|
| `gielda_publiczna` | GET | gość |
| `gielda`, `gielda_notowania` | GET | zalogowany |
| `gielda_transakcja` | POST | zalogowany; tylko rachunek osobisty `uid`, nie firmowy |
| `mg_gielda` | GET | MG |
| `mg_gielda_zapisz`, `mg_gielda_podglad`, `mg_gielda_przelicz` | POST | MG |

#### `api/archiwum_cen.php` — historia cen (migracja 112)

Zapis „zygzak”: tylko punkty przegięcia (próg 4% giełda, 3% rynek) plus punkt co 30 dni świata. Dwa źródła:
- `gielda` (klucz: symbol) — z `gielda_dociagnij`;
- `rynek` (klucz: `Planeta|kod`) — z `ttd_zapas_zmien`.

Kursy NPC nie trafiają do archiwum (`ttd_npc_zapas`). Akcja: `mg_archiwum_cen` (GET, MG).

#### `api/bank.php` — bank

Rachunki postaci (klucz = id konta) i firm (klucz = `f:<id firmy>`), przelewy, stali odbiorcy, stałe dochody miesięczne ustawiane przez MG i wypłacane leniwie (najwyżej 24 zaległe naraz).

Funkcje: `bank_konto`, `bank_przelej` (`ok|brak|wlasne|srodki`), `bank_obciaz`, `bank_uznaj`, `bank_wyciag`, `bank_zapisz_transakcje`, `bank_rozlicz_dochody`, `bank_inne_swiaty` (podgląd MG). Kwoty to liczby całkowite kr, `BANK_MAX_KWOTA` = 1 mld.

Akcje:

| Akcja | Metoda | Uprawnienie | Uwagi |
|---|---|---|---|
| `bank` | GET | zalogowany | przed odczytem `ttd_rozlicz_jesli_trzeba()`; sam odczyt przez `zmien('bank')` |
| `bank_sprawdz` | GET | zalogowany | |
| `bank_przelew`, `bank_odbiorca_zapisz`, `bank_odbiorca_usun` | POST | zalogowany | |
| `mg_bank` | GET | MG | konta, dochody, 200 ostatnich operacji, rachunki innych światów |
| `mg_bank_korekta`, `mg_bank_dochod_zapisz`, `mg_bank_dochod_usun` | POST | MG | |

Inne moduły piszą do banku bezpośrednio przez `zmien('bank', …)`: `ttd.php` (`ttd_ksieguj`, kredyt, zakup statku), `ttd_swiat.php` (sprzedaż statku, najem), `firmy.php` (przelew firmy, zakup budynku), `handel.php` (rozliczenie szlaku), `gielda.php` (transakcja).

#### `api/wydarzenia.php` — wydarzenia MG

Wydarzenie: id, nazwa, opis, `od`/`do` jako **daty Y-m-d**, `wlaczone`, skutki. Rodzaje skutków (`WYDARZENIA_RODZAJE`):
- `ceny` — mnożnik ceny z narastaniem w dniach i mnożnikiem niepewności; zakres: planeta, rodzaj towar/spółka, kategoria, cel;
- `holonet` — wpis w Holonecie;
- `kanal` — wiadomość w kanale szyfrowanym.

Komunikaty wysyła `wydarzenia_emituj()` przy pierwszym żądaniu zalogowanego po terminie (`obsluz_wydarzenia`: `if ($akcja !== '' && ja())`).

Akcje: `mg_wydarzenia` (GET, MG), `mg_wydarzenie_zapisz` i `mg_wydarzenie_usun` (POST, MG; po zapisie `gielda_przelicz_dzis()`).

Kto czyta `wydarzenia_wplyw()`:
- `gielda_krok`: obiekt = instrument z planetami `pochodzenie` i planetą giełdy;
- `handel_cena`: obiekt = towar katalogu na planecie katalogu.

**Na ceny `gosp_rynek`/`ttd_rynek` wydarzenie działa tylko pośrednio:** przez kurs CDEX towaru, który ma `gielda_symbol`, i wtedy na **wszystkich** planetach naraz (`ttd_rynek` → `gielda_mnoznik_towaru`).

#### `api/wyprawy.php` — kryształy (poza gospodarką rynkową)

`WYPRAWY_KOLORY`: 9 kolorów. Czystość `j` = 1–3 (`wyprawa_krysztal`). Rdzeń (`j = 3`) wydobywa się w całości tylko narzędziem. Złoża z ziarna planety (`wyprawa_zloze`: kolor, `j`, `ile` = 2–4). Kryształy leżą w plecaku, szafce i sejfie wyprawy. Waga kryształu w `WYPRAWY_WAGI` wynosi 0,3 kg.

Nie mają ceny ani wpisu w `gosp_towary`; brak też zapisu w banku przy kryształach (grep `bank|cena|sprzeda` w `wyprawy.php` i `ekwipunek.php` bez trafień).

#### Front-end

`js/aplikacje/mapa_ttd.js` (1770 linii, przeczytany tylko nagłówek i wywołania):
- pasek mapy: Gospodarka (wykresy kołowe PKB), Transport, Linie;
- panel z zakładkami: Statki, Firma, Stocznia, Towary, Rankingi;
- okno statku i projektant tras;
- gość ma Towary i Ranking, telefon ma podgląd firmy i okno statku bez poleceń;
- woła akcje `ttd_*` i `publiczne_*`.

Pozostałe widoki:
- `js/aplikacje/bank.js`: akcje `bank*`;
- `js/aplikacje/firma.js`: `firmy`, `firma`, `firma_operacja`, `firma_sprawdz_szlak`;
- `js/aplikacje/gielda.js`: `gielda_notowania`, `gielda_transakcja`.

Panel MG:
- `gm/mg.js`: `mg_bank*`, `mg_firm*`, `mg_katalog*`, `mg_gielda*`, `mg_kandydaci*`, `mg_szlak_status`;
- `gm/wydarzenia.js`: `mg_wydarzen*`;
- `gm/statki.js`: `ttd_mg_statki`;
- `gm/archiwum.js`: `mg_archiwum_cen`;
- `gm/czas.js`: `mg_zegar`, `mg_procesy`, `mg_resynchronizuj`.

#### Inne miejsca dotykające gospodarki (grep `gosp_`, `ttd_`, `bank`, `saldo`, `cena`)

- `api/sceny.php:796` woła `ttd_rozlicz_jesli_trzeba()`.
- `api/poklad.php`, `api/radar.php`, `api/ruch.php` wołają funkcje `gosp_*`.
- `api/wywiad.php` ma kategorię misji `gospodarka` i `finanse` (szpiegowanie firm).
- `api/karty.php` ma ekwipunek z polem `cena`.
- Dokument `ladownie` (ładownie okrętów: rzeczy z `ilosc` i `cena`).
- `katalog.lokacje` mają `paliwo` i `cena_paliwa`.

Żadne z tych miejsc nie prowadzi własnego rynku.

### 2.3. Zależności (skrót)

```
                  wydarzenia (dokument, daty)
                   │ wydarzenia_wplyw
        ┌──────────┴──────────┐
        ▼                     ▼
   gielda_krok           handel_cena ──► handel.php (szlaki, katalog.towary)
   (kursy_dzienne)                         │ zmien('bank'), zmien('firmy')
        │ gielda_mnoznik_towaru            ▼
        ▼                               bank (dokument)
   ttd_rynek ◄── gosp_rynek, gosp_towary    ▲
        │  ▲ gielda_podaz (zapasy)          │ ttd_ksieguj, kredyt, statki
        ▼  │                                │
   ttd_rozlicz ──► ttd_kursy, ttd_zapasy, ttd_wklad ──► ttd_rozwoj ──► publ_rynek ──► PKB (mapa)
        │                                                     ▲
        └──► ttd_swiat_krok (stocznie, NPC) ──► ttd_gielda_wyniki ──► gielda_krok (tylko instancje)
```

**Sprzężenie zwrotne potwierdzone kodem:**
1. Zapasy po kursach (`ttd_zapasy`) poruszają kursem CDEX towaru (`gielda_podaz`).
2. Kurs towaru porusza ceną tego towaru na wszystkich planetach (`ttd_rynek` × `gielda_mnoznik_towaru`).
3. Ceny decydują o kursach graczy i NPC.

---

## 3. Dane

### 3.1. Tabele SQL gospodarki (używane przez kod)

| Tabela | Kolumny kluczowe | Źródło | Kto pisze / czyta |
|---|---|---|---|
| `gosp_towary` | `kod` PK, `nazwa`, `kategoria`, `ladownosc_t` (typowy ładunek), `klasa_transportu`, `cena_bazowa_kr_t`, `unikat`, `ladunek_max_t`, `kapitan_min_ranga`, `warunki_transportu`, `gielda_symbol`, `prog_rynku_t`, `kontrabanda` | 048, 050, 106, 138 | migracje (dane); czyta ttd, publiczne, giełda |
| `gosp_rynek` | PK (`planeta`, `towar`, `obieg`); `produkcja_t_doba`, `zuzycie_t_doba`, `cena_indeks`, `cena_kr_t`, `szczegolowosc` (`obiekty`/`szacunek`), `zmieniono` | 050, 138 (rynki ponad 1000 planet) | **dane statyczne z migracji**; kod tylko czyta |
| `gosp_produkcja` | (`planeta`, `towar`), `wydajnosc_t_doba` | 048 | dane tła |
| `gosp_obiekty` | `id`, `planeta`, `nazwa`, `rodzaj`, `miejsce` (powierzchnia/pierścień), `lokalizacja_id` | 048 | gospodarka tła |
| `gosp_zuzycie` | (`obiekt_id`, `towar`), `t_doba` | 048 | dane tła |
| `gosp_linie` | `id`, `obiekt_id`, `towar`, `producent`, `t_doba`, `ladownosc_t`, `klasa`, `odstep_s`, `obieg` | 048, 050 | linie dostaw NPC (radar, publiczne) |
| `publiczny_rynek`, `publiczne_kontrakty` | **widoki** na `gosp_rynek` i `gosp_linie` (obieg `oficjalny_hurt`) | 096 | publiczne |
| `turystyka_linie`, `turystyka_przystanki` | rozkład linii pasażerskich | 096 | publiczne |
| `ttd_trasy` | `id`, `firma_id`, `statek_id` (tekstowe id z dokumentu `firmy`), `planeta_a`/`planeta_b` → `mapa_planety`, `towar`, `tryb` (handel/fracht), `ilosc_t`, `oplata_kr_t`, `status` (szkic/aktywna/wstrzymana), `start_s`, `lot_s`, `obieg_s`, `ladunek_s`, `rozladunek_s`, `kursow`, `przychod`, `koszt`, `ostatni_kurs_s`, `komunikat`, `dolot_z`, `dolot_od_s`, `przelicz_od_s`, `zatrzymaj_po`, `zatrzymaj_od_s`, `p_towar`, `p_ilosc_t`, `p_tryb`, `p_oplata_kr_t`, `p_ladunek_s`, `p_rozladunek_s`, `noga`, `cykle_od_startu` | 101, 104, 105, 107, 108, 109, 121 | ttd |
| `ttd_kursy` | `id`, `trasa_id` → `ttd_trasy` **ON DELETE CASCADE**, `koniec_s`, `ilosc_t`, `cena_a`, `cena_b`, `przychod`, `koszt`, `uwagi`, `powrot`, `towar`; indeks (`trasa_id`, `koniec_s`) **bez UNIQUE** | 104, 121 | dziennik kursów |
| `ttd_zapasy` | PK (`planeta`, `towar`), `zapas_t`, `czas_s` | 104 | zapas rynku po kursach (półokres 2 doby) |
| `ttd_chlonnosc` | PK (`planeta`, `towar`), `zajete_t`, `czas_s` | 116 | chłonność rynku (rozwój) |
| `ttd_wklad` | PK (`firma_id`, `planeta`), `przyrost`, `dostarczono_t`, `nadano_t`, `tonoparseki`, `zysk_kr` | 116 | rozwój planet i rankingi; **zostaje po usunięciu trasy** |
| `ttd_kapitanowie` | `klucz` PK, `osoba_id` → `osoby`, `firma_id`, `statek_id`, `pensja_kr_doba`, `planeta`, `zatrudniono_s`, `zwolniony`, `przydzielono_s`, `na_pokladzie_od_s` | 105, 108 | kapitanowie |
| `gielde`, `instrumenty`, `kursy_dzienne`, `portfele_gieldowe`, `transakcje_gieldowe` | `instrumenty`: `symbol` UNIQUE, `rodzaj`, `towar_id`/`firma_id`, `cena_bazowa`, `zmiennosc`, `notowany`; `kursy_dzienne`: PK (`instrument_id`, `data`); `portfele_gieldowe`: PK (`podmiot_id`, `instrument_id`), `ilosc`, `koszt_laczny` | schemat bazowy + `gielda_migracja.sql` | giełda |
| `towary`, `podmioty`, `firmy`, `postacie` | relacyjne rejestry towarów, podmiotów i firm | schemat bazowy | **tylko giełda** zakłada w nich wiersze (instrument → `towary`/`firmy`, gracz → `podmioty`/`postacie`) |
| `archiwum_cen`, `archiwum_cen_stan` | PK (`rodzaj`, `klucz`, `czas_s`), `cena` | 112 | archiwum |
| `instancja_zegar` | `id = 1`, `realny_utc`, `wirtualny_utc`, `tempo`, `wstrzymany`, `dogania`, `zarzadca_login` | 100, 109 | zegar instancji |
| `planety_gry` | `urbanizacja`, `typ_planety`, `taksowka_kr_za_km`, `zastrzezona` | schemat bazowy | jakość portu (`ttd_port_jakosc`) |
| `dane_blokady`, `dane_reszta` | blokada dokumentu; pola bez kolumny (ścieżka–typ–wartość) | 145 | `dane_sql.php` |

**Nieużywany schemat „v2”.** W `api/schema.sql` są relacyjne tabele finansów i magazynów, których **żaden plik PHP nie czyta ani nie zapisuje** (grep `FROM|JOIN|INTO|UPDATE <tabela>` w `api/*.php` bez trafień):
- finanse: `rachunki`, `ksiegowania`, `ksiegowania_pozycje`, `przelewy`, `kredyty`, `wyplaty`, `dochody_stale`, `odbiorcy_stali`, `portfele`, `portfele_salda`, `waluty`, `kursy_walut`, `wymiany_walut`;
- magazyny i handel: `magazyny`, `magazyn_partie`, `inspekcje`, `sklepy_oferty`, `planety_specyfika`, `planety_kategorie_ceny`, `kategorie_towarow`, `towary_kategorie`;
- firmy i wydarzenia: `firmy_bilans`, `wydarzenia`, `wydarzenia_skutki_cen`, `zatrudnienie`.

To gotowy, ale martwy szkic (zob. R8).

### 3.2. Dokumenty `wczytaj()`/`zmien()` (dawne JSON z `datapad_dane`)

Od migracji 145 dokumenty leżą w tabelach z kolumnami:
- `_rodzic` — ścieżka rekordu nadrzędnego;
- `_klucz`, `_nr` — klucz i kolejność;
- pola ze specu.

Pola spoza specu trafiają do `dane_reszta`. Migracja 146 usuwa `datapad_dane`, gdy wszystko przeniesiono (bezpiecznik STOP). Kod dalej pracuje na całej tablicy PHP dokumentu.

| Dokument | Tabele | Struktura (pola) |
|---|---|---|
| `bank` | `bank_konta` (mapa po kluczu rachunku), `bank_transakcje`, `bank_odbiorcy_konta` → `bank_odbiorcy`, `bank_dochody` | `konta[klucz] = {numer, saldo:int, zalozono}`; klucz = id konta gracza albo `f:<id firmy>`. `transakcje[] = {id, czas (napis ISO, czas świata), typ (przelew/wyplata/wplata/dochod/korekta), od, od_nazwa, od_numer, do, do_nazwa, do_numer, kwota, tytul, ttd (skrót rodzaju wpisu zbiorczego), ttd_real (czas realny), ttd_n}`. `odbiorcy[klucz][] = {numer, nazwa}`. `dochody[] = {id, uid, kwota, dzien (1–28), zrodlo, tytul, ostatnio (Y-m)}`. **Historia przycinana do 5000 operacji w całym banku** (`bank_rozlicz_dochody`). `bank_transakcje.czas` to `VARCHAR`, a kolumny `od`/`do` nie mają indeksu. |
| `firmy` | `firmy_graczy`, `firmy_graczy_czlonkowie`, `firmy_flota`, `firmy_budynki`, `firmy_zaloga`, `firmy_szlaki`, `firmy_magazyn`, `firmy_pojazdy`, `firmy_zaklady`, `firmy_misje`, `firmy_cele` | `firmy[] = {id, nazwa, profil, skala, menedzer_id, spolka_symbol, czlonkowie[] {uid, rola}, dane {flota[] {id, nazwa, klasa, kapitan, lokalizacja, hangar, stan, paliwo, ladownosc, w_locie, cel, …}, budynki[], zaloga[], szlaki[] (szczegóły szlaku w `dane_reszta`), magazyn[] {towar, nazwa, ilosc:int, planeta}, zaklady[] {id, nazwa, typ}, …}}`. **Blok `dane.ttd`** (`zalozyciel`, `zalozono`, `siedziba`, `kredyt`, `skala`, `rozliczono_s`, `statki_start`) nie ma kolumn w specu, więc leży w `dane_reszta`. To samo dotyczy pól statku TTD spoza specu (`planeta`, `hipernaped`, `kategorie`, `utrzymanie_kr_doba`…). |
| `katalog` | `katalog`, `katalog_towary`, `katalog_planety` (+ `_specyfika`), `katalog_oferty`, `katalog_lokacje` (+ `_oferta`), `katalog_spolki`, `katalog_npc` | `towary[] {id, nazwa, kategoria, jednostka, cena:int, masa:int, gielda_symbol}` — **drugi katalog towarów**, używany przez `handel.php`. `planety[] {…, specyfika{t:<id>|k:<kategoria> → mnożnik}}`. `oferty[]` (nieruchomości), `spolki[]` (CDEX), `npc[]`. |
| `ttd_swiat` | `ttd_swiat`, `ttd_stocznie` (+ `_budowa`, `_kolejka`), `ttd_wlasciciele` (+ `_statki`), `ttd_rynek_statkow`, `ttd_historia` (+ `_wartosci`) | `{nr, nrk, gracze, doba_s, nast_s, start_s, st{stocznia → {metal, zbudowano, budowa[], kolejka[]}}, wl{symbol albo k:<nr> → {imie, kasa:int, rangi, statki[] {klasa, planeta, czeka_s, kurs{…}}}}, rynek[] {klasa, st, od}, hist[]}`. Pole `ob` (obroty spółek dla giełdy) nie ma tabeli, więc leży w `dane_reszta`. |
| `ttd_klasy_mg` | `klasy_statkow_ttd_mg` (+ `_stocznie`) | modele statków dodane przez MG |
| `wydarzenia` | `wydarzenia_mg`, `wydarzenia_mg_skutki`, `wydarzenia_mg_wyslane` | zob. 2.2 |
| `kandydaci` | `kandydaci_pula`, `kandydaci_statystyki` | pula kandydatów do firm |

### 3.3. Gdzie co leży

| Dane | Miejsce |
|---|---|
| **Czas** | `czas_teraz()`. Gra właściwa: `time()`. Instancja: `instancja_zegar`. Kolumny `*_s` (BIGINT, sekundy świata) w `ttd_*`. Bank i firmy: napisy `date('c', czas_teraz())` (strefa `Europe/Warsaw`). Wydarzenia i giełda: daty `Y-m-d`. `ttd_ksieguj` scala wpisy po **czasie realnym** (`ttd_real = time()`, okno 600 s). |
| **Finanse** | dokument `bank` (rachunki postaci i firm). Kredyt firmy w `firmy…dane.ttd.kredyt` (w `dane_reszta`). Kasa NPC w `ttd_swiat.wl[].kasa` (poza bankiem). Portfele giełdowe w `portfele_gieldowe`. |
| **Magazyny / zapasy** | rynek planety: `gosp_rynek` (stała produkcja i zużycie) + `ttd_zapasy` (odchylenie po kursach, wygasa); „magazyn od ręki” liczony w `ttd_magazyn` (≈ 2 doby produkcji + zapas); magazyn firmy: `firmy…dane.magazyn` (tylko szlaki `handel.php`); stocznie: `ttd_swiat.st[].metal`; łupy wypraw: tabele wypraw (plecak, szafka, sejf). |
| **Firmy** | dokument `firmy` (gracze i firmy NPC spółek). Równolegle relacyjne `podmioty` + `firmy` dla instrumentów giełdy. Dwa rejestry bez wspólnego klucza: łączy je `katalog.spolki[].firma_id` / `firmy_graczy.spolka_symbol` i nazwa. |
| **Statki** | flota firm graczy: `firmy…dane.flota`. Flota NPC i kapitanów-armatorów: `ttd_swiat.wl[].statki`. Plac i pochylnie stoczni: `ttd_swiat.rynek` / `st`. Katalog: stała `TTD_KLASY` + `ttd_klasy_mg`. |
| **Trasy** | `ttd_trasy` (gracze). Kurs NPC: `ttd_swiat.wl[].statki[].kurs`. Szlaki `handel.php`: `firmy…dane.szlaki`. Linie tła: `gosp_linie`. |
| **Transakcje** | `bank.transakcje` (≤ 5000, część zbiorcza), `ttd_kursy` (każdy rozliczony kurs), `transakcje_gieldowe`, `archiwum_cen`. |

---

## 4. Czas i rozliczanie

### 4.1. Zegar

- **Gra właściwa:** `czas_teraz()` = `time()`, czyli 1:1 z czasem realnym (`api/czas.php`, nagłówek).
- **Instancja:** `teraz = wirtualny + floor((realny_teraz − realny_odniesienia) × tempo)` (`zegar_licz`).
  - Pauza (`wstrzymany`) zatrzymuje czas.
  - `dogania = 1`: czas świata nie przekracza realnego, po dogonieniu płynie x1.
  - Zmiana tempa ustawia nowy punkt odniesienia, więc zegar nie skacze.
  - Tempo ustawia MG (0 < tempo ≤ 100 000) albo zarządca czasu (tylko x60/x3600 i pauza).
  - Połączenie instancji ma `SET timestamp`, więc `NOW()`/`CURRENT_TIMESTAMP` w SQL to czas świata.
- **Przeglądarka** dostaje zegar w nagłówku `X-Zegar: instancja;teraz;tempo` (`odpowiedz`).
- **Kalendarz gry:** `ttd_rok()` = rok z `date('Y', czas_teraz()) − 2010` (instancja „Od Proklamacji” startuje od 1|1|0).
  - `TTD_DNI_ROKU = PUBL_DNI_ROKU = 368` liczy się tylko do odsetek i PKB rocznego.
  - Doba i tydzień mają 86 400 i 7 × 86 400 s.
  - Dochody banku idą według **miesięcy kalendarza PHP** (`DateTimeImmutable`).

### 4.2. Leniwe rozliczanie — co istnieje

| Mechanizm | Wyzwalacz | Ochrona przed podwójnym rozliczeniem | Limit na wywołanie |
|---|---|---|---|
| `ttd_rozlicz()` — kursy tras graczy, utrzymanie, pensje, odsetki | polecenia gracza (zapis trasy, kredyt, zakup, `ttd_firmy`) wprost. Odczyty (`ttd_mapa`, `ttd_trasy`, `ttd_podglad`, `ttd_finanse`, `ttd_ranking`) przez `ttd_rozlicz_odczyt()` (krok świata). Bank, firma, sceny przez `ttd_rozlicz_jesli_trzeba()` (tanie `SELECT 1`: czy jakiś kurs już się skończył). Cron. | `static $zrobione` (raz na żądanie). Jedna transakcja z `SELECT … FOR UPDATE` na aktywnych trasach. `start_s`, `noga` i bank zapisywane w tej samej transakcji (zapisy `zmien('bank')`/`zmien('firmy')` dołączają do zewnętrznej). Koszty stałe: znacznik `dane.ttd.rozliczono_s`. | `TTD_KURSOW_NA_RAZ = 300` kursów na trasę |
| `ttd_swiat_krok()` — doby stoczni, dochody i zakupy NPC, kursy NPC | po `ttd_rozlicz` (we własnej transakcji) | `nast_s` / `doba_s` w dokumencie `ttd_swiat` pod blokadą `zmien` | 60 dób, `TTD_NPC_KURSOW_NA_RAZ = 12` kursów NPC. Kursy NPC starsze niż 3 doby (`TTD_NPC_ZALEGLOSC_S`) rozliczają się bez ruszania rynków. |
| `bank_rozlicz_dochody()` — stałe dochody miesięczne | każde `zmien('bank')` z akcji banku (`bank`, `bank_przelew`, `mg_bank`) | `ostatnio` (Y-m) w wierszu dochodu | 24 miesiące |
| `handel_automaty()` — automaty szlaków | `firmy`, `firma`, `mg_firmy` | `nastepny` w szlaku pod blokadą `zmien('firmy')` | 12 obiegów na szlak |
| `gielda_dociagnij()` — dzienne kursy | wejście na giełdę, transakcja, cron | `INSERT IGNORE` na PK (`instrument_id`, `data`) | okno 730 dni |
| `wydarzenia_emituj()` — komunikaty | każde żądanie zalogowanego z akcją | `wyslane[id skutku]` pod blokadą `zmien('wydarzenia')` | — |
| Flota tła (`gosp_linie`) | liczona z czasu przy odczycie, bez stanu | nie dotyczy (nic nie zapisuje) | — |

### 4.3. Kolejność i determinizm

**Potwierdzone kodem:**

1. **Kursy różnych tras rozliczają się po kolei według `ttd_trasy.id`, nie chronologicznie.** Pętla `foreach ($trasy …)` po `ORDER BY t.id`. Komentarz w `ttd_wchlon`: „Kursy różnych tras rozliczają się po kolei, nie po czasie: zegar chłonności nigdy się nie cofa”.
2. **Zapas nie cofa się w czasie.** `ttd_zapas` liczy wygaszanie od `max(0, t − czas_s)`, a `ttd_zapas_zmien` nadpisuje `czas_s` chwilą kursu. Kurs trasy o wyższym id, ale wcześniejszej chwili, widzi zapas „z przyszłości”.
3. **Część wejść rozliczenia to stan bieżący, nie stan z chwili zdarzenia:**
   - `gielda_podaz()` przy nadrabianiu wielu dni bierze dzisiejsze zapasy (komentarz w kodzie);
   - koszty stałe firmy (`ttd_koszty_doby`) liczone są z bieżącej floty, kapitanów i kredytu za cały zaległy okres;
   - `ttd_rozwoj` czyta sumę wkładów z pamięci żądania.

   Ceny kursu (`ttd_ceny_nogi($n, $bon, $tk)`) i kapitan na pokładzie liczone są dla chwili kursu `$tk`.
4. **Wynik zależy od momentu wywołania.** Przy tempie > x60 rozliczenia odczytowe ruszają co 5 s realnych (`swiat_pora`). Koszty stałe idą najwyżej raz na `max(86400, tempo × 600)` s świata; przy x3600 to co 10 min realnych, czyli 25 dób świata naraz. *[przypuszczenie]* Wynik końcowy zależy więc od tego, jak często ktoś odpytuje serwer (głównie przez zapasy i kolejność tras).

### 4.4. Długa nieobecność graczy

- **Gra właściwa (1:1):** 300 kursów na trasę na żądanie wystarcza na długie przerwy, bo cykl kursu trwa godziny. *[przypuszczenie]* Po tygodniu przerwy pierwsze żądanie rozlicza wszystko w jednej transakcji.
- **Instancja x3600:** 1 h realna to 150 dób świata. Bez crona pierwsze żądanie po przerwie nadrabia setki kursów, 60 dób stoczni, kursy NPC (12 na żądanie, starsze niż 3 doby bez wpływu na rynek) i dni giełdy. Nagłówek `api/cron.php` opisuje dokładnie ten problem.
- **Bank:** dochody najwyżej 24 miesiące wstecz. Ujemne saldo firmy **nie ma skutków poza alarmem** (`ttd_powiadom_firme(..., 'alarm')`). Koszty dalej schodzą, trasa staje tylko wtedy, gdy na zakup ładunku brakuje środków.

### 4.5. Blokady i transakcje

Każdy dokument to jedna blokada (`dane_blokady.nazwa`). `zmien('bank')` serializuje **wszystkie** operacje finansowe świata. Do tego czyta i zapisuje cały dokument: wszystkie rachunki, do 5000+ operacji, odbiorców i dochody.

Operacje obejmujące kilka dokumentów są w części akcji **rozdzielone na osobne transakcje** (zob. R2). Tabele relacyjne (`ttd_*`, giełda) używają `FOR UPDATE` lub `INSERT … ON DUPLICATE KEY`.

### 4.6. Co jest cykliczne

Jedyne zadanie cykliczne to `api/cron.php` (kroki z 2.1), jeśli hosting go wywołuje. Wszystko inne jest leniwe. W kodzie nie ma kolejki zadań ani tabeli harmonogramu.

---

## 5. Mechaniki z rozdziałów 4–30: stan dziś

| # | Mechanika (rozdz.) | Ocena | Dowód | Uwaga |
|---|---|---|---|---|
| 1 | Rozliczanie od znaczników czasu, nadrabianie (4) | ROZBUDOWA | `ttd.php:ttd_rozlicz`, `ttd_swiat.php:ttd_swiat_krok`, `bank.php:bank_rozlicz_dochody`, `handel.php:handel_automaty`, `api/cron.php` | Cztery niezależne rozliczenia, każde z własnym znacznikiem i limitem. Brak wspólnego silnika i kolejki. Kolejność nie jest chronologiczna (4.3). |
| 2 | Model własności (5) | ROZBUDOWA | `firmy.php:firma_rola`, `ROLE_FIRMY`; `ttd.php:TTD_ROLE_ZARZADU` | Role tylko w firmie (właściciel/menedżer/pracownik). Brak podziału właściciel/zarządca/operator/finansujący na poziomie obiektu. Brak sprzedaży firmy, dzierżawy, nacjonalizacji i porzucenia. Jest najem statku od kapitana-armatora (`ttd_najem`) i sprzedaż statku do stoczni (`ttd_statek_sprzedaj`, 70% ceny). |
| 3 | Profile obiektów (6) | ROZBUDOWA | `firmy.php:PROFILE_FIRM`, `firma_dane_puste`; `gosp_obiekty.rodzaj`, `gosp_zuzycie` | Profile firm to etykiety z listami. `zaklady` mają tylko {id, nazwa, typ}. Obiekty tła mają rodzaj i zużycie towarów, bez wyjść, pojemności i kosztów. |
| 4 | Uniwersalny katalog towarów (7) | ROZBUDOWA | `gosp_towary`; `katalog.towary`; tabela `towary` | Trzy katalogi. `gosp_towary` jest najpełniejszy (kod, kategoria, cena bazowa kr/t, unikat, limit ładunku, warunki przewozu, symbol giełdy, kontrabanda). Nie ma masy jednostkowej ani jednostki: wszystko w tonach. `katalog.towary` ma `jednostka` i `masa`. |
| 5 | Kryształy 9 × 3 (8) | ROZBUDOWA | `wyprawy.php:WYPRAWY_KOLORY`, `wyprawa_krysztal`, `wyprawa_zloze` | Kolory i czystość (`j` 1–3) istnieją w wyprawach, ze złożami z ziarna planety. Brak ceny, wpisu w katalogu towarów i obrotu rynkowego. Dwa towary „kryształowe” w `gosp_towary` (`krysztal_nova`, `krysztaly_christophsis`) to zwykłe pozycje bez wariantów. |
| 6 | Magazyny obiektów, rezerwacje (9) | NOWE | `firmy…dane.magazyn`; `ttd_magazyn` (liczony); `magazyny`, `magazyn_partie` (nieużywane) | Jest lista ilości w firmie (szlaki `handel.php`) i „dostępne od ręki” rynku planety. Brak magazynu wejściowego/wyjściowego, pojemności, rezerwacji i historii. |
| 7 | Wydobycie ze złóż (10) | NOWE | `gosp_rynek.produkcja_t_doba` (stała); obieg `wlasne` w `ttd_rynek_bazowy`; złoża wypraw | Produkcja planet jest stała z migracji (rośnie tylko z rozwojem). Złoża się nie wyczerpują. Wydobycie gracza istnieje tylko ręcznie w wyprawach (kryształy). |
| 8 | Produkcja i receptury (11) | NOWE | — (`gosp_zuzycie` + `PUBL_PRZETWORSTWO = 0.3` jako przybliżenie wartości dodanej) | Brak receptur, kolejek i zakładów, które przetwarzają. |
| 9 | Rynek planetarny: podaż i popyt (12) | ROZBUDOWA | `gosp_rynek` (ponad 1000 planet po migracji 138), `publ_rynek`, `ttd_rozwoj` | Planety mają własną produkcję, zużycie i ceny. Kuat (048) i Coruscant (102) mają osobne migracje. Brak populacji, podatków, bezpieczeństwa i nasycenia jako pól. |
| 10 | Dynamiczne ceny (13) | ROZBUDOWA | `ttd.php:ttd_rynek_ceny`, `ttd_cena`, `ttd_zapas`; `gielda_mnoznik_towaru`; `ttd_niedobor_marza`; `ttd_premia_stoczni` | Cena = baza × kurs CDEX + marża × poziom (zapas, eksporter/importer, odległość od producentów). Ograniczenie −2,5…+3 marże, dolna granica 0,4 bazy, wygaszanie zapasu z półokresem 2 dni. Brak osobnych cen skupu, sprzedaży, kontraktowej i subwencjonowanej. Kupno i sprzedaż po tej samej cenie lokalnej. |
| 11 | Flota i budżety NPC | ISTNIEJE | `ttd_swiat.php:ttd_npc_doba`, `ttd_npc_kurs`, `ttd_npc_rozladunek`, `ttd_npc_dochod` | Spółki i kapitanowie mają kasę, kupują ładunek i statki za zarobione pieniądze, a ich kursy ruszają zapasy. |
| 12 | NPC: dostawca i skup ostatniej szansy (14) | NOWE | — | Rynek planety kupuje i sprzedaje dowolną ilość po cenie z zapasem, bez budżetu i limitu. Ograniczają tylko głębokość (cena) i czekanie na towar przy załadunku (najwyżej 30 dni). |
| 13 | Transport w stylu OpenTTD (15) | ROZBUDOWA | `ttd.php` (trasy, kursy, fracht, ładunek powrotny, kapitanowie, kategorie ładunku, limity unikatów) | Działa, ale: dwa porty na trasę, jeden towar na kierunek, jeden statek na trasę. Brak wielu przystanków, priorytetów i przewozu na zlecenie konkretnej firmy (fracht płacą anonimowi „nadawcy”). `ttd_dostarczone` to miejsce na straty (dziś zawsze 100%). |
| 14 | Czas podróży i stany (16) | ROZBUDOWA | `ttd_czasy` (wznoszenie i dolot 2 × 1,5 h, skok `min(40, 3 + pc/150)` h × hipernapęd/2), `ttd_czas_portu`, kolumny `status`, `zatrzymaj_po`, `noga`, `dolot_*` | Stany: szkic/aktywna/wstrzymana i „stoi czeka na zapłatę”. Brak stanów „opóźniony”, „utracony”, „anulowany” i rejestru ładunku w drodze (towar w locie wynika z cyklu, nie z rekordu). |
| 15 | Węzły i łańcuchy dostaw (17) | NOWE | `gosp_linie` (tło NPC, statyczne) | Towar nie przechodzi między węzłami. Każdy kurs kupuje na rynku A i sprzedaje na rynku B. |
| 16 | Kontrakty (18) | NOWE | `publiczne_kontrakty` = widok linii NPC; tryb `fracht` | Nie ma umów między podmiotami. „Kontrakty” na mapie to linie dostaw tła. |
| 17 | Przetargi i konsorcja (19) | NOWE | — | — |
| 18 | Subwencje Imperium (20) | NOWE | — | — |
| 19 | ISB i wpływ polityczny (21) | NOWE | `wywiad.php` (szpiedzy, kontrwywiad); `gosp_towary.kontrabanda`, `warunki_transportu` | Brak licencji, ceł, inspekcji i sankcji. `kontrabanda` jest dziś przygotowana, ale nieużywana (migracja 138: „dziś żaden towar go nie ma”). |
| 20 | Bank i operacje finansowe (22) | ROZBUDOWA | `bank.php`, `ttd_ksieguj`; rachunki `f:<id>` | Rachunki firm istnieją. Operacje mają `id`, ale: wpisy TTD są **scalane** (jedna pozycja na wiele rozliczeń), historia przycinana do 5000, brak klucza idempotencji, brak blokad środków. Saldo firmy może spaść pod zero (`ttd_ksieguj`). `mg_bank_korekta` też może zejść poniżej zera, bo nie sprawdza salda. |
| 21 | Kredyty i odsetki | ISTNIEJE | `ttd.php:ttd_kredyt`, `ttd_koszty_doby` (4%/rok, 368 dni) | Tylko firmy przewozowe. Kredyt zapisany w `dane.ttd`, nie w banku. |
| 22 | Utrzymanie i bankructwo (23) | ROZBUDOWA | `ttd_koszty_doby` (utrzymanie floty z bonusem Mechaniki, pensje kapitanów, odsetki), alarm „pod zerem” | Koszty stałe są tylko dla floty TTD. Budynki i załoga firm mają `pensja` w danych, ale grep po `pensja` w `api/*.php` nie znalazł naliczania (poza kapitanami TTD). Brak ostrzeżeń stopniowanych, ograniczeń, przejęcia i bankructwa. |
| 23 | PKB planet (24) | ROZBUDOWA | `publ_rynek`, `publ_pkb`: `(produkcja + 0,3 × zużycie) × cena` na dobę × (1 + rozwój) | PKB to wartość statyczna z danych rynku. Działalność graczy wpływa na nie tylko przez rozwój (`ttd_wklad`). Brak okna czasu, tempa wzrostu i bilansu handlowego. |
| 24 | Rozwój planet od dostaw | ISTNIEJE | `ttd_wklad_kursu`, `ttd_rozwoj`, `ttd_wchlon` | Trwały przyrost PKB od dostaw potrzebnych towarów, z chłonnością 3 doby zużycia i malejącym zwrotem. |
| 25 | CDEX powiązany z gospodarką (25) | ROZBUDOWA | `gielda_krok`, `gielda_podaz`, `ttd_gielda_wyniki` | Towary: kurs od zapasów transportu. Spółki: w **instancjach** od sprzedaży statków, metalu w stoczniach i zysku floty. W grze właściwej tylko wydarzenia MG. Brak przychodów, długu i płynności firm graczy w wycenie. |
| 26 | Rynek statków i stocznie | ISTNIEJE | `ttd_swiat.php` (`ttd_cena_rynkowa`, `ttd_stocznie_doba`, `TTD_POCHYLNIE`, `TTD_METALE`) | Ograniczona flota galaktyki (`TTD_FLOTA_POTRZEBA = 400`). Metal dowieziony do stoczni przyspiesza budowę. To jedyny dziś łańcuch „surowiec → produkt”. |
| 27 | Wydarzenia gospodarcze (26) | ROZBUDOWA | `wydarzenia.php` | Trzy rodzaje skutków (ceny, holonet, kanał), terminy w dniach. Brak wpływu na produkcję, transport i firmy oraz historii skutków. Na ceny transportu działa tylko przez kurs towaru (galaktycznie). |
| 28 | Archiwum cen | ISTNIEJE | `archiwum_cen.php` | Punkty przegięcia giełdy i rynków (bez kursów NPC). |
| 29 | Dawny handel szlakami | ISTNIEJE | `handel.php`, `firmy.php` (`szlak_*`, `mg_szlak_status`) | Osobne ceny (katalog, specyfika, wahania dnia), zatwierdzanie przez MG. Konkurencyjny wobec TTD (R7). |
| 30 | UX: laptop/tablet i telefon (27) | ROZBUDOWA | `mapa_ttd.js` (nagłówek), `ttd_podglad` | Jest podział: mapa z projektantem tras i podgląd firmy na telefon. Widoków produkcji i magazynów nie ma, bo nie ma tych mechanik. |
| 31 | Panel MG (28) | ROZBUDOWA | `mg_bank*`, `mg_firm*`, `mg_katalog*`, `mg_gielda*`, `mg_wydarzen*`, `ttd_mg_*`, `mg_archiwum_cen`, `gosp_planeta_dostawy`, `mg_minibaza` | Działania MG **nie są rejestrowane** (jedyny dziennik ingerencji to `resynchronizacje` dla czasu). Brak przeglądu przepływów i sterowania NPC i zapotrzebowaniem (dane rynku tylko migracjami). |
| 32 | Ochrona przed nadużyciami (29) | ROZBUDOWA | `FOR UPDATE` w `ttd_rozlicz`; `dane_blokady`; `INSERT IGNORE` w giełdzie; filtr widoczności `publ_jawna` | Jest ochrona przed podwójnym rozliczeniem kursu. Są potwierdzone luki: R2 (giełda), R10. Brak ochrony przed handlem między własnymi firmami (dziś bez znaczenia: jedna firma TTD na gracza i świat). |
| 33 | Parametry balansu (30) | ROZBUDOWA | stałe `TTD_*`, `HANDEL_*`, `PUBL_*`; `gielda_definicje()['ustawienia']` (powrót, zmienność, prowizja) | Prawie wszystko to stałe w kodzie. Konfigurowalne przez MG: ustawienia giełdy, katalog, modele statków, wydarzenia, dochody stałe. |

**Podsumowanie ocen (33 mechaniki):** ISTNIEJE — 6 (nr 11, 21, 24, 26, 28, 29); ROZBUDOWA — 18; NOWE — 9 (nr 6, 7, 8, 12, 15, 16, 17, 18, 19).

---

## 6. Konflikty i ryzyka potwierdzone kodem

**R1. Bank to jeden dokument pod jedną blokadą.**
- Każde `zmien('bank')` wczytuje i porównuje cały dokument: wszystkie rachunki, operacje, odbiorców i dochody. Robi to także przy odczytach (`bank`, `firma`, `mg_bank`).
- Historia jest przycinana do 5000 operacji dla wszystkich rachunków razem, ale tylko w `bank_rozlicz_dochody`, więc ścieżki TTD i giełdy jej nie przycinają.
- `ttd_finanse` odtwarza koszty floty i odsetek z **tytułów** wpisów (`do_nazwa === 'Doki i załogi'`, `str_starts_with($tytul, 'Odsetki')`). Po przycięciu albo scaleniu (`ttd_ksieguj` dopisuje do wpisu z ostatnich 10 min realnych) historia finansowa jest niepełna.
- Nie ma klucza idempotencji operacji.

Skutek dla Economy 2.0: księga operacji (kontrakty, subwencje, kaucje, podatki) nie może zostać w tym dokumencie bez zmiany modelu (ustalenie z autorem, `00_prompt.md`).

**R2. Operacje na kilku dokumentach bez wspólnej transakcji.**

| Akcja | Kolejność zapisów | Co może pójść źle |
|---|---|---|
| `ttd_firma_zaloz` | firma, potem bank | firma bez kredytu startowego |
| `ttd_kredyt` | bank, potem firma (komentarz w kodzie) | pieniądze bez zapisanego długu |
| `ttd_statek_kup` | bank, potem rynek stoczni, potem flota | zwrot przy błędzie (kompensacja, nie transakcja) |
| `gielda_transakcja` | `zmien('bank')` jest **zatwierdzane przed** transakcją portfela z `FOR UPDATE`; ilość w portfelu sprawdzana wcześniej bez blokady | zob. niżej |

*[przypuszczenie, wynika wprost z kolejności]* Dwie równoległe sprzedaże tych samych akcji przejdą sprawdzenie. Obie uznają rachunek. Druga dostanie wyjątek dopiero w transakcji portfela, a uznanie nie jest cofane. Wynik: pieniądze z niczego.

**R3. „Czas 1:1” a instancje.**
- Gra właściwa płynie 1:1 z czasem realnym. Instancja ma tempo x60/x3600, pauzę i doganianie.
- Wszystkie mechaniki gospodarki liczą od `czas_teraz()`, więc przyspieszają same.
- Część stałych jest w **czasie realnym**:
  - `SWIAT_KROK_REALNY_S = 5`;
  - okno scalania wpisów banku 600 s realnych;
  - minimalny odstęp kosztów stałych `tempo × 600` s;
  - `odpowiedz_publiczna` z TTL realnym.
- Daty w banku są napisami w strefie `Europe/Warsaw`. Wydarzenia i giełda mają dokładność doby. Projekt rozliczeń „co do minuty” musi to uwzględnić.

**R4. Determinizm i kolejność** (szczegóły w 4.3): rozliczanie po id trasy, zapas bez cofania w czasie, bieżący stan zamiast stanu z chwili zdarzenia w `gielda_podaz` i kosztach stałych.

**R5. Wydajność rozliczeń w żądaniach.**
- Rozliczenia uruchamiają się przy odczytach, które pulpit odpytuje co kilka sekund (`ttd_rozlicz_jesli_trzeba` w `bank`, `firma`, `sceny`).
- `ttd_rozlicz` wczytuje całe dokumenty `firmy` i `bank`. Na każdą trasę i kurs robi zapytania o rynek, zapas, kapitana, chłonność i wkład. `ttd_statki_w_locie` i `ttd_nazwa_statku` czytają cały dokument `firmy`.
- Hosting nie ma OPcache (pamięć projektu; nagłówek Server-Timing w `api/index.php`). Kompilacja PHP to większość czasu żądania, a `api/index.php` wczytuje 43 moduły (`require`) przy każdym żądaniu.
- Nowe rozliczenia (produkcja, utrzymanie obiektów, kontrakty) dołożone do tych samych ścieżek zwiększą koszt każdego odczytu.

**R6. Dwie bazy.**
- Gra właściwa (`hololink`) i instancja (`hololink_i1`) mają osobne banki, firmy, trasy, rynki i giełdy. Konta graczy są wspólne (`uzytkownicy` zawsze z bazy głównej).
- `bank_inne_swiaty` istnieje, bo wpłata zaksięgowana w złym świecie „wygląda jak zaginiona”.
- Każda migracja gospodarki musi trafić do obu baz (folder wdrożeń `SQL/hololink`, `SQL/hololink_i1`).
- Część zachowań zależy od świata:
  - `ttd_statki_startowe` (5 statków tylko w instancjach);
  - `ttd_gielda_wyniki` (tylko instancje);
  - moduły z `if (instancja_kod() === null)` w `api/index.php` (wyprawy tylko w grze właściwej — także kryształy).

**R7. Trzy katalogi towarów i dwa systemy cen.**

| Katalog | Klucz | Kto używa |
|---|---|---|
| `gosp_towary` | `kod` | transport, rynek, PKB |
| `katalog.towary` | `id` | `handel.php`, ceny ze specyfiką i wahaniem dnia |
| `towary` | `id` | instrumenty giełdy |

Ceny towaru na tej samej planecie w Firmie (`handel_ceny_dnia`) i na mapie (`publ_rynek`) liczone są różnymi wzorami.

Rejestry firm są dwa: dokument `firmy` z tekstowym id oraz relacyjne `podmioty`/`firmy` z liczbowym id (tylko giełda). Identyfikatory podmiotu są trzy: id konta (bank), `f:<id firmy>` (bank firm), `podmioty.id` (giełda, łączona z kontem **po nazwie postaci** w `gielda_podmiot_uzytkownika`).

**R8. Martwy schemat v2.** Relacyjne tabele finansów i magazynów (lista w 3.1) są w schemacie, ale nikt ich nie używa. Grozi pomyłka „to już istnieje”, a nowe tabele mogą dublować nazwy.

**R9. Ujemne saldo bez skutków.** Rachunek firmy może być ujemny bez limitu (`ttd_ksieguj`). Jedyna reakcja to alarm. Projekt bankructwa (rozdz. 23) zaczyna od zera.

**R10. Stały odczyt salda w rozliczeniu.** `ttd_rozlicz` czyta bank przez `wczytaj()` (bez blokady) na początku i na tej podstawie decyduje „stać na ładunek”. Zapis do banku następuje później, pod blokadą. *[przypuszczenie]* Przelew wykonany w międzyczasie nie jest widoczny w tej decyzji, więc saldo może zejść pod zero (co i tak jest dozwolone, R9).

**R11. Kasa NPC poza bankiem.** Budżety spółek i kapitanów (`ttd_swiat.wl[].kasa`) nie są rachunkami banku. Przepływy NPC ↔ gracze (najem, sprzedaż statku do stoczni, zakup ładunku na rynku) nie mają drugiej strony księgowania. Pieniądz powstaje i znika na rynku.

**R12. Nazwa `api/gospodarka.php` jest zajęta** (gospodarka tła). Propozycja modułów z rozdziału 31 musi tego uniknąć albo świadomie przejąć ten plik.

---

## 7. Integracja (rozdział 31): punkty styku dziś

| Obszar | Dziś | Co znaczy dla Economy 2.0 |
|---|---|---|
| `api/handel.php` | dawny system szlaków i cen katalogu, wołany z `firmy.php` | trzeba zdecydować: wygasić, przepiąć na `gosp_rynek`, czy zostawić jako „handel z MG” (P2) |
| `api/firmy.php` | rejestr firm (dokument `firmy`), role, operacje, decyzje MG | naturalne miejsce na własność i zarządców; dane firm w dokumencie pod jedną blokadą (jak bank) |
| `api/gielda.php` | relacyjne instrumenty i kursy; czyta zapasy transportu; pisze do banku | wycena spółek graczy wymagałaby ich instrumentów (dziś tylko spółki z katalogu); błąd R2 do usunięcia przed rozbudową |
| `api/bank.php` | dokument `bank`, rachunki `f:<id>` | punkt wyjścia do księgi operacji (R1) |
| `api/wydarzenia.php` | skutki ceny, holonet, kanał; doba | nowe rodzaje skutków dopina się bez ruszania reszty (`WYDARZENIA_RODZAJE`, komentarz w nagłówku) |
| `api/ttd.php` / `ttd_swiat.php` | transport, rynek, rozwój, NPC, stocznie | rdzeń do rozbudowy; `ttd_dostarczone` to przygotowany punkt na straty, `TTD_OBIEG` na czarny rynek |
| Panele graczy | `mapa_ttd.js` (mapa, telefon), `firma.js`, `bank.js`, `gielda.js` | wspólny backend już jest (te same akcje dla mapy i telefonu) |
| Panele MG | `gm/mg.js` i moduły `gm/*.js` | brak dziennika działań MG |
| Tabele SQL | `gosp_*`, `ttd_*`, giełda, archiwum, zegar; martwe v2 | 3.1 |
| Dokumenty | `bank`, `firmy`, `katalog`, `ttd_swiat`, `wydarzenia`, `ttd_klasy_mg` | 3.2; dokumenty są już w tabelach, ale semantyka „cały dokument pod jedną blokadą” została |

---

## 8. Otwarte pytania do autora (odpowiedzi w rozdziale 9)

- **P1. Cron.** Czy `api/cron.php` jest wywoływany na hostingu, dla których światów i jak często? Od tego zależy podział z rozdziału 4: co przy żądaniu, a co w harmonogramie.
- **P2. Jeden katalog i jeden rynek.** Czy `gosp_towary` + `gosp_rynek` mają zostać jedynym źródłem towarów i cen, a `katalog.towary` i szlaki `handel.php` mają wygasnąć (albo zostać tylko jako narzędzie MG)?
- **P3. Księga operacji.** Nowa tabela, czy przejęcie nieużywanych tabel v2 (`rachunki`, `ksiegowania`, `ksiegowania_pozycje`)? Czy pozostałe martwe tabele v2 (`magazyny`, `magazyn_partie`, `kredyty`…) wolno usunąć albo wykorzystać?
- **P4. Tożsamość podmiotu.** Na czym oprzeć właściciela i zarządcę obiektu: id konta i `f:<id>` (jak bank), czy `podmioty.id` (jak giełda)? Firmy NPC i frakcje też muszą być podmiotami.
- **P5. Kryształy.** Czy kryształy z wypraw (9 × 3) mają wejść do rynku i produkcji? Wyprawy działają tylko w grze właściwej, a masa kryształu to 0,3 kg, czyli inna jednostka niż tony rynku.
- **P6. Ujemne saldo.** Zostaje zasada z OpenTTD (wolno zejść pod zero), a bankructwo zaczyna się od progu? Czy ujemne saldo ma być zablokowane bez kredytu?
- **P7. Instancja x3600.** Czy przy tym tempie produkcja, utrzymanie i kontrakty mają działać tak samo jak w grze właściwej, czy instancja to piaskownica z uproszczeniami (np. bez kosztów stałych obiektów)?

---

## 9. Odpowiedzi autora (17|12|16) i wynikające z nich ustalenia

Te ustalenia wiążą części 2–5.

| Pytanie | Odpowiedź autora | Ustalenie dla projektu |
|---|---|---|
| P1. Cron | „Podobno działa, ale nie sprawdzałem.” | Cron traktujemy jako **przyspieszenie, nie warunek poprawności**. Każde rozliczenie musi dać ten sam wynik, gdy wyzwoli je żądanie gracza. Część 2 ma przewidzieć prosty znak życia crona (np. czas ostatniego przebiegu widoczny w panelu MG), żeby dało się to sprawdzić. |
| P2. Jeden katalog i rynek | „Jak uważasz, jak wygodnie i jak realistycznie.” | Jedyne źródło towarów i cen: **`gosp_towary` + `gosp_rynek`** (z zapasami i ceną liczoną w `ttd_rynek`). `katalog.towary` i szlaki `handel.php` wygaszamy: ceny w aplikacji Firma mają pochodzić z tego samego rynku co mapa. Tabela `towary` giełdy zostaje tylko jako rejestr instrumentów, z jawnym powiązaniem z `gosp_towary.kod`. |
| P3. Księga operacji | Bankowanie można zbudować od zera; historii nie trzeba przenosić (prealpha, okres balansowania). | **Nowa, relacyjna księga** z kluczem idempotencji, bez przenoszenia dokumentu `bank`. Martwe tabele v2 wolno usunąć albo przejąć według potrzeby części 2; nie są zobowiązaniem. Wolno wyzerować salda i firmy przy wdrożeniu. |
| P4. Tożsamość | Porządek: ID gracza ma być w kodzie wszędzie tam, gdzie gracz coś robi i kod potrzebuje konkretnego odniesienia. | **ID konta gracza** jest jedynym kluczem gracza we wszystkich nowych tabelach (właściciel, zarządca, strona operacji, autor zlecenia). Koniec łączenia po nazwie postaci (`gielda_podmiot_uzytkownika`). Firmy i NPC dostają własne stałe ID; podmiot operacji to para (rodzaj, id), a nie napis `f:<id>`. |
| P5. Kryształy | To artefakty; na razie nie ma ich w „Galaktycznym OpenTTD”. | **Poza zakresem Economy 2.0.** Mechanika 5 z tabeli w rozdziale 5 przechodzi z ROZBUDOWA do „poza zakresem”; katalog ma tylko nie blokować ich późniejszego dodania. |
| P6. Ujemne saldo | Technicznie nie. Kredytu nie spłaca się bez dodatniego salda; z kredytem można działać długo. | **Saldo rachunku nigdy nie jest ujemne.** Koszt, na który brakuje gotówki, pobiera się automatycznie z linii kredytowej (do limitu). Spłata kredytu tylko z dodatniego salda. Dopiero brak gotówki **i** wolnego kredytu uruchamia zaległości i ścieżkę do bankructwa (część 4). |
| P7. Instancja x3600 | Przy przyspieszaniu tniemy „gęstość” zapisów, żeby jak najmniej obciążać serwer. | Mechaniki działają tak samo, ale **krok rozliczenia rośnie z tempem**: przy wysokim tempie rozlicza się zbiorczo (dłuższe okresy, scalone wpisy), a nie każdy kurs i każdą dobę osobno. Wynik zbiorczy ma być zgodny co do sum z rozliczeniem szczegółowym. |

Po tych odpowiedziach ocena mechanik (rozdział 5) wynosi: ISTNIEJE — 6, ROZBUDOWA — 17, NOWE — 9, poza zakresem — 1 (kryształy).
