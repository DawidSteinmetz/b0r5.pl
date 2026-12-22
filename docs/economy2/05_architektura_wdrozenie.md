# HOLOLINK ECONOMY 2.0 — część 5: architektura, wdrożenie, testy

Zakres: rozdziały XI–XV dokumentu zadania (`00_prompt.md`, rozdz. 27–37) oraz scalenie części 1–4 w jeden plan wdrożenia.
Część 5 niczego nie zmienia w kodzie ani w bazie. Opisuje, w jakiej kolejności i jakimi plikami wdrożyć to, co zaprojektowały części 2–4.

Oznaczenia: **ISTNIEJE** (jest w kodzie), **ROZBUDOWA** (istniejący element zmienia się), **NOWE**.
*[kalibracja]* oznacza wartość startową do strojenia w grze. *[założenie]* oznacza decyzję podjętą za autora, którą łatwo zmienić.
Daty w grze: DD|MM|RR (rok − 2010), jak `czasGry()` w `js/rdzen/narzedzia.js`.

Odwołania: „cz. 2, 7.4” to część 2, rozdział 7.4 (`02_obiekty_towary_produkcja.md`), „cz. 3” to `03_rynek_transport.md`, „cz. 4” to `04_finanse_polityka.md`, „audyt” to `01_audyt.md`.

---

## 0. Co sprawdzono w kodzie

Wszystko, na czym ta część się opiera, sprawdzono w repozytorium (`main`, stan z 18|12|16). Tam, gdzie opieram się tylko na audycie lub na częściach 2–4, piszę „pośrednio”.

| Miejsce | Stan | Wniosek dla wdrożenia |
|---|---|---|
| `api/index.php` (1 057 l.) | l. 86–87 `polaczenie.php`, `dane_sql.php`; l. 90–132 **43 moduły** wczytywane przez `require` przy każdym żądaniu (widocznosc, bank, firmy, handel, komorka, agencja, kanaly, sceny, karty, ruch, floty, patrol, klucze, poklad, wydarzenia, gielda, archiwum_cen, czas, radar, doki, atmosfera, gospodarka, astro, gwiazdy, bitwa, ai, sledztwa, publiczne, limity, instancje, ttd, wywiad, planety, nasluch, zaplecze, desant, lot_nad, ladowanie, kokpit, kreator, wyprawy, ekwipunek, ciala_wyglad); `ttd.php` dociąga `ttd_swiat.php` i `statki_mg.php`, `firmy.php` dociąga `firmy_npc.php` | Każdy nowy plik dopisany do tej listy kosztuje każde żądanie (rozdz. 32.1). |
| Dispatch (l. 449–487) | sekwencja `obsluz_<moduł>($akcja, $post)`; moduł, który nie zna akcji, nic nie robi; część modułów tylko w grze właściwej (`instancja_kod() === null`) | Nowe moduły mogą wejść leniwie: wybór pliku po prefiksie akcji przed sekwencją. |
| Bramki | POST wymaga `X-Datapad: 1`; `X-Swiat` niezgodny → 409; `lacze_pilnuj()` (limity, `limity.php`); `wymagaj_logowania()` → 401; `wymagaj_mg()` → 403 przy `rola !== 'mg'` | Wszystkie nowe akcje przechodzą przez te same bramki. Innych ról niż `mg`/`gracz` kod nie zna. |
| Odpowiedź | `odpowiedz($dane, $kod)` (JSON), `blad($komunikat, $kod)` → `{"blad": "…"}`; w cronie `blad()` rzuca `BladGry` | Format odpowiedzi i błędów bez zmian. |
| Rozmiar kodu | `api/*.php` razem 2,71 MB; największe: `sledztwa.php` 347 KB, `floty.php` 195 KB, `ttd.php` 180 KB, `wywiad.php` 155 KB; `handel.php` 13 KB, `bank.php` 19 KB, `gielda.php` 54 KB | Dokładanie do `ttd.php` zwiększa koszt każdego żądania mapy. |
| Hosting (pomiary z 7|12|16) | PHP jako moduł Apache, skrypty domeny nie trafiają do OPcache; kompilacja ok. 1,8 MB kodu = 110–150 ms z 130–200 ms żądania; sufit ok. 15–35 żądań/s; narzędzia `narzedzia/obciazenie/pomiar.sh`, `rampa.sh`, nagłówek `Server-Timing` z diagnostyką OPcache | ok. 70 ms na każdy 1 MB kodu wczytanego w żądaniu. To główny koszt, większy od SQL. |
| `api/czas.php` `swiat_pora($klucz)` | do x60 zawsze `true`; powyżej x60 najwyżej raz na `SWIAT_KROK_REALNY_S` = 5 s realnych (plik-znacznik w `api/dane/`) | Odczyty w grze właściwej i do x60 próbują rozliczać przy każdym żądaniu. Rozliczenie musi więc tanio stwierdzać „nic do zrobienia” (32.2). |
| `api/cron.php` | kroki `dane`, `floty`, `ttd` (`ttd_rozlicz()`), `wywiad`, `gielda`, `spolki` (`firmy_npc_uzgodnij`), `npc` (`npc_rozmycie.php`); jeden świat na wywołanie, `flock` na plik `cron_<świat>.lock`, błąd kroku nie zatrzymuje reszty | Nowy krok `gosp` (rozliczenie do teraz w budżecie) i `ksiega_archiwum` dopisuje się do `$kroki`. Cron tylko przyspiesza (ustalenie autora). |
| Odczyty rozliczające | `bank` i `firma` wołają `ttd_rozlicz_jesli_trzeba()`; `ttd_podglad` woła `ttd_rozlicz_odczyt()` | Wzorzec do powtórzenia: odczyt rozlicza przez jedną funkcję z bramką `swiat_pora`. |
| `api/bank.php` | dokument `bank` przez `zmien('bank', …)`; `bank_przelew` bez klucza idempotencji | Księga z cz. 4 zastępuje wnętrze; akcje zachowują nazwy, dostają opcjonalny `klucz`. |
| `api/handel.php` | akcje `rozladunek`, `sprzedaj`, `zaladunek`, `kup` wywoływane przez `firma_operacja` | Wygasa w etapie E4 (rozdz. 35.3). |
| `katalog.towary` | spec `dane_sql_specy.php` l. 138–139: dokument `katalog`, lista `towary` w tabeli `katalog_towary`; czyta ją `firmy.php` (l. 847, 951, 1105, 1117) i `gielda_towary_z_katalogu()` | Mapowanie na `gosp_towary.kod` (cz. 4, 11) i wygaszenie w E4. |
| Martwe tabele v2 | `rachunki`, `ksiegowania`, `ksiegowania_pozycje`, `przelewy`, `dochody_stale`, `kredyty`, `wyplaty`, `portfele`, `inspekcje`, `inspekcje_znaleziska`, `wydarzenia`, `wydarzenia_skutki_cen`, `firmy_bilans`, `magazyny`, `magazyn_partie`: **żaden plik `api/*.php` ich nie czyta ani nie pisze** (grep `FROM/INTO/UPDATE/JOIN`) | Usuwalne, ale mają klucze obce z innych tabel (35.4). |
| Klucze obce do martwych tabel | `transakcje_gieldowe.ksiegowanie_id` → `ksiegowania` (kolumna NULL, kod giełdy jej nie wypełnia, `gielda.php` l. 795); poza tym tabele nieużywane w `api/`: `odbiorcy_stali`, `obiegi_automatow`, `podroze`, `rachunki_waluty`, `wymiany_walut`, `misje_zmiany_magazynow`, `kanaly_wiadomosci`, `holonet_komunikaty` | Te 8 tabel autor kazał usunąć razem z listą (P4); z żywej `transakcje_gieldowe` trzeba tylko zdjąć klucz obcy (35.4). |
| Ludność | w `api/schema.sql` nie ma kolumny liczby mieszkańców; `gen_populacja` to wagi gatunków (`planeta_id`, `gatunek_kod`, `waga`); `planety_gry` ma `urbanizacja` | Rozstrzygnięcie w 38.3. |
| `CHECK` | nagłówek `api/schema.sql` i README: MySQL 8.0.16+ / MariaDB 10.6+; w schemacie ok. 140 klauzul `CHECK`; faktycznej wersji serwera w repo nie ma | Rozstrzygnięcie w 38.1. |
| ISB | w `api/*.php` nie ma uprawnienia ISB; konto (`uzytkownicy`, spec `dane_sql_specy.php` l. 10–13): `id, login, hash, rola, postac, frakcja, oddzial, ranga, poziom (1–9), premium`; `mg_uzytkownik_zapisz` (`index.php` l. 914–962) ustawia frakcję, oddział, rangę, poziom, rolę i `premium` | Rozstrzygnięcie w 38.2. |
| Migracje | `SQL/README.md`: wspólna numeracja folderów, plik bez `USE`, ponowne wykonanie bezpieczne, źródło w `api/migracje/`, `narzedzia/sql/zbuduj.pl` buduje `api/schema.sql`; ostatni plik `SQL/hololink/087_…`, ostatnia migracja `api/migracje/167_…`; w spisie przy 087 dopisek „po 093” | Numery Economy 2.0 nadaje wdrożenie (33.1). |
| Front | `js/aplikacje/mapa_ttd.js` (1 770 l.: pasek Gospodarka/Transport/Linie, panel Statki/Firma/Stocznia/Towary/Rankingi, okno statku, projektant trasy, podgląd firmy na telefonie), `bank.js` (215 l.), `firma.js` (88 l.) + `firma/*.js` (karty `zaklady`, `produkcja`, `wydobycie`, `finanse` jako warianty `firma/transport.js`), `gielda.js` (334 l.); telefon wykrywa `mapa.js` l. 292 (`pointer: coarse` i ekran < 600 px) | Ekrany w rozdz. 27 rozbudowują te pliki, bez nowej aplikacji. |
| Panel MG | `gm/mg.js` (1 818 l.), `gm/czas.js`, `gm/wydarzenia.js`, `gm/planety.js`, `gm/archiwum.js` | Panel gospodarki to nowa zakładka w `gm/mg.js` + rozbudowa `gm/wydarzenia.js` (rozdz. 28). |

Pośrednio (z audytu i cz. 4, bez ponownego czytania całości): `api/dane_sql.php` (`zmien`/`wczytaj`), `api/gielda.php` poza akcjami, `narzedzia/sql/STAN.md`.

---

## 1. Scalenie części 2–4

### 1.1. Mapa tabel

Wszystkie tabele Economy 2.0 w jednej liście, w kolejności tworzenia (rozdz. 33.2). Kolumna „Etap” wskazuje etap z rozdz. 36.

| # | Tabela | Status | Część, rozdz. | Etap |
|---|---|---|---|---|
| 1 | `gosp_podmioty` | NOWE | 2, 3.2 | E1 |
| 2 | `swiat_kroki` | NOWE | 2, 8.7 | E1 |
| 3 | `gosp_rozliczenie` (watermark + blokada 0) | NOWE | 3, 6.3 | E1 |
| 4 | `gosp_interwencje_mg` (wspólny dziennik MG, 1.5 K6) | NOWE | 4, 13 | E1 |
| 5 | `gosp_oplaty_slownik` | NOWE | 4, 5.2 | E1 |
| 6 | `ksiega_rachunki` (z `ck_ksiega_saldo`) | NOWE | 4, 3.2 | E2 |
| 7 | `ksiega_operacje`, `ksiega_pozycje` | NOWE | 4, 3.2 | E2 |
| 8 | `ksiega_blokady` | NOWE | 4, 3.10 | przy pierwszym użyciu (kontrakty), patrz 36.2 |
| 9 | `ksiega_liczniki` | NOWE | 4, 3.8 | E5; odsetki liczą się na `ksiega_rachunki` |
| 10 | `ksiega_bilans_dnia` | ODPADA | 4, 3.7 | bilans liczy się z pozycji (36.2) |
| 11 | `ksiega_dochody_stale` | NOWE | 4, 3.9 | E2 |
| 12 | `ksiega_kredyty` | kolumny `kredyt_*` w `ksiega_rachunki` (36.2) | 4, 4.1 | E2 |
| 12a | `ksiega_odbiorcy` | NOWE | stali odbiorcy przelewów | E2 |
| 13 | `ksiega_zaleglosci` | NOWE | 4, 6.1 | E2 (tabela), E5 (windykacja) |
| 14 | `ksiega_salda_okresu` (archiwum pozycji, 32.4) | NOWE (ta część) | 5, 32.4 | E2 |
| 15 | `gosp_wydarzenia`, `gosp_wydarzenia_skutki` | NOWE | 4, 12.2 | E3 |
| 16 | `gosp_planety` (z kolumnami cz. 4, 5.2, bez `ludnosc`, 1.5 K3) | NOWE | 3, 3.2; 4, 5.2 | E4 |
| 17 | `gosp_rynek.planeta_id` | ROZBUDOWA | 3, 3.4 | E4 |
| 18 | `ttd_zapasy` (planeta_id, cena_ref_kr_t, ref_s, skup_zajete_t, skup_s, obrot_kupno_t, obrot_sprzedaz_t) | ROZBUDOWA | 3, 5.4 | E4 |
| 19 | `ttd_chlonnosc.planeta_id` | ROZBUDOWA | 3 | E4 |
| 20 | `ttd_kursy` (okno_s, kursow, strata_t, ladunek_id, UNIQUE (trasa_id, powrot, okno_s)) | ROZBUDOWA | 3, 6.5 | E4 |
| 21 | `gosp_npc_budzety`, `gosp_npc_rezerwy` | NOWE | 3, 7.2 | E4 |
| 22 | `gosp_transakcje_rynku` | NOWE | 3, 7.7 | E4 |
| 23 | `gosp_rynek_korekty` | NOWE | 3, 13.1 | E4 |
| 24 | `gosp_towary` + `gosp_kategorie` | ROZBUDOWA / NOWE | 2, 6.2 | E4 |
| 25 | `towary.gosp_towar_kod`, `podmioty.gosp_rodzaj`, `podmioty.gosp_id` (giełda) | ROZBUDOWA | 4, 11 | E4 |
| 26 | `gosp_obiekty` (tryb, wylonienie, towar_glowny, udzial, udzial_do_s, grupa_zasilania, profil, poziom, status, role, moc_ustawiona, moc_limit, rozliczono_s, wersja) | ROZBUDOWA | 2, 4.2 | E5 |
| 27 | `gosp_obiekty_uprawnienia`, `gosp_obiekty_umowy`, `gosp_obiekty_historia` | NOWE | 2, 4.3 | E5 |
| 28 | `gosp_wylanianie`, `gosp_wylanianie_planet` | NOWE | 2, 4.5.2 | E5 |
| 29 | `gosp_profile` (z `grupa_zasilania`), `gosp_profile_poziomy`, `gosp_profile_materialy` | NOWE | 2, 5.1 | E5 |
| 30 | `gosp_energia` (z podziałem tła na grupy), `gosp_energia_odcinki` (E i E_g czterech grup) | NOWE | 2, 6.4 | E5 |
| 31 | `gosp_stany` + `gosp_stany_partie` (termin przydatności, K15) | NOWE | 2, 7.3 i 7.3a; 5, K15 | E5 |
| 32 | `gosp_rezerwacje` | NOWE | 2, 7.4 | E5 |
| 33 | `gosp_ruchy`, `gosp_ruchy_okresu` (archiwum, 32.4) | NOWE | 2, 7.6; 5, 32.4 | E5 |
| 34 | `gosp_zloza` | NOWE | 2, 9.2 | E5 |
| 35 | `gosp_ograniczenia_mocy` | NOWE | 4, 6.3 | E5 |
| 36 | `gosp_receptury`, `gosp_receptury_pozycje` | NOWE | 2, 10.2 | E6 |
| 37 | `gosp_kolejka` | NOWE | 2, 10.4 | E6 |
| 38 | `gosp_budowy` | NOWE | 2, 10.7 | E6 |
| 39 | `gosp_technologie`, `gosp_technologie_podmiotow`, `gosp_ulepszenia`, `gosp_ulepszenia_materialy`, `gosp_obiekty_ulepszenia` | NOWE | 2, 10.8 | E6 |
| 40 | `ttd_trasy` (a/b/p_a/p_b_obiekt_id, tryb, zlecenie_id, przewoznik_*, zaladunek, czekaj_maks_s, nadmiar, priorytet, ilosc_auto, cykl, a/b_terminal_id) | ROZBUDOWA | 3, 8.2 i 8.7 | E7 |
| 41 | `gosp_terminale` | NOWE | 3, 8.7 | E7 |
| 42 | `gosp_ladunki` | NOWE | 3, 9.3 | E7 |
| 43 | `gosp_zlecenia` | NOWE | 3, 10.3 | E7 |
| 44 | `gosp_licencje_slownik`, `gosp_licencje` | NOWE | 4, 9.1 | E8 |
| 45 | `gosp_cla` | NOWE | 4, 9.2 | E8 |
| 46 | `gosp_kontrole` | NOWE | 4, 9.3 | E8 |
| 47 | `gosp_sankcje` | NOWE | 4, 9.4 | E8 |
| 48 | `gosp_dotacje_programy`, `gosp_dotacje_salda`, `gosp_dotacje_wyplaty` | NOWE | 4, 8.2 | E8 |
| 49 | `uzytkownicy.isb` (tylko baza `hololink`, 38.2) | ROZBUDOWA (ta część) | 5, 38.2 | E8 |
| 50 | `gosp_pkb_dzien` | NOWE | 4, 10.2 | E9 |
| 51 | `gosp_wyceny` | NOWE | 4, 11 | E9 |
| 52 | `ttd_npc_statki` (flota NPC na osi czasu, krok C cz. 3) | NOWE (ta część, zakres z cz. 3) | 3, krok C | E10 |
| 53 | `gosp_kontrakty`, `gosp_kontrakty_strony`, `gosp_kontrakty_oferty`, `gosp_kontrakty_rozliczenia`, `gosp_kontrakty_historia` | NOWE | 4, 7.2 | E11 |
| 54 | `gosp_przetargi`, `gosp_przetargi_oferty` | NOWE | 4, 7.4 | E11 |

Poza zakresem (dalsze etapy cz. 3, bez numeru): `ttd_trasy_przystanki` / `linia_id`, paliwo statków.

**Dane zostające w dokumentach JSON** (rozdz. 34.5): konto (`uzytkownicy`), profil firmy i jej nazwa (`firmy`), definicje klas statków (`TTD_KLASY` w kodzie), stan floty i tras graczy (`ttd_trasy`, `ttd_statki` — to już tabele), dokument `ttd` (ustawienia świata transportu bez `kasa` i `kredyt`).

### 1.2. Moduły PHP

Zasada z zadania: nowy plik tylko z uzasadnioną odpowiedzialnością. `api/gospodarka.php` (23 KB) jest zajęte przez gospodarkę tła, więc nazwy `gospodarka.php` nie używamy na nowe akcje.

| Plik | Status | Odpowiedzialność | Akcje (prefiks) | Ładowanie |
|---|---|---|---|---|
| `api/gosp_rdzen.php` | NOWE | `gosp_podmioty` (`gosp_podmiot_gracza`, `gosp_podmiot_firmy`), `swiat_kroki`, okno `okno_s = max(3600, tempo × 60)`, blokada 0 i watermark (`gosp_rozliczenie`), **jeden orkiestrator `gosp_rozlicz_do($t, $budzet)`** wołający kroki w kolejności 1.4, dziennik MG `gosp_mg_zapisz()`, budżet zdarzeń, diagnostyka `mg_gosp_procesy` | `mg_gosp_*` | leniwie (32.1); wczytuje go każdy z niżej wymienionych |
| `api/ksiega.php` | NOWE (cz. 4) | księga, rachunki, blokady, liczniki, kredyt, zaległości, windykacja, dochody stałe, archiwum pozycji | `kredyt_*`, `ksiega_*`, `mg_ksiega_*`, `mg_kredyt_*`, `mg_zaleglosc_*`, `mg_windykacja_*`, `mg_skarb_*`, `mg_bilans` | leniwie; `bank.php` i `ttd.php` wołają `gosp_wymagaj('ksiega')` |
| `api/bank.php` | ROZBUDOWA | te same akcje `bank*` co dziś; wnętrze na `ksiega_*` | `bank`, `bank_przelew`, `bank_sprawdz`, `bank_odbiorca_*` | zostaje na liście `index.php` |
| `api/rynek.php` | NOWE | `rynek_kwotuj()` (jedyne źródło cen), `rynek_rozlicz_do()` (kopiec zdarzeń, cz. 3, 6.3), zapas jako suma wkładów, chłonność, NPC ostatniej szansy (budżety, rezerwy), transakcje rynku, sprzedaż i zakup loco, `gosp_planety` | `rynek_*`, `mg_rynek*`, `mg_planeta_zapisz`, `mg_npc_budzet`, `mg_przeplywy` | leniwie; `ttd.php` wczytuje go tylko w akcjach, które kwotują |
| `api/zaklady.php` | NOWE (cz. 2) | obiekty, wyłanianie, profile, energia, stany, rezerwacje, ruchy, złoża, receptury, kolejka, budowy, technologie, ulepszenia, zakup i odkup obiektu | `zaklad_*`, `mg_zaklad_*` | leniwie |
| `api/ttd.php` | ROZBUDOWA | trasy do obiektów, tryby `fracht`/`przewoz`/`zlecenie`, terminale, `gosp_ladunki`, `gosp_zlecenia`, okna kursów; **bez** kwotowania (to `rynek.php`) | `ttd_*` (istniejące), `ttd_zlecenie_*`, `mg_ladunek` | zostaje na liście |
| `api/ttd_swiat.php` | ROZBUDOWA | NPC: `kasa` → rachunki w księdze (E2), flota NPC na osi czasu (E10) | bez nowych | jak dziś |
| `api/gosp_wydarzenia.php` | NOWE (cz. 4) | wydarzenia z chwilami zmian (`gosp_wyd_chwile`), mnożniki `G_wydarzenia` i `W_wyd`; przejmuje dane `wydarzenia_mg*` | `mg_wydarzenie_*` | leniwie; `wydarzenia.php` (ISTNIEJE) zostaje do wysyłki HoloNetu i kanałów |
| `api/gosp_polityka.php` | NOWE | licencje, cła, kontrole, sankcje, ISB, dotacje, opłaty planet | `licencja_*`, `dotacja_*`, `isb_*`, `mg_licencja_*`, `mg_clo_*`, `mg_kontrola`, `mg_sankcja_*`, `mg_dotacja_*`, `mg_oplaty_ustaw` | leniwie |
| `api/gospodarka.php` | ROZBUDOWA | PKB doby planety z tła **i** graczy (`gosp_pkb_dzien`), bez nowych akcji | — | jak dziś |
| `api/gielda.php` | ROZBUDOWA | wycena CDEX z `gosp_wyceny`, `podmioty.gosp_rodzaj/gosp_id` | bez nowych | jak dziś |
| `api/publiczne.php` | ROZBUDOWA | `publ_rynek`, `publ_pkb` czytają `gosp_pkb_dzien` i `rynek_kwotuj()` | bez nowych | jak dziś |
| `api/kontrakty.php` | NOWE (ostatni etap) | kontrakty, oferty, rozliczenia, spory, przetargi, konsorcja | `kontrakt_*`, `przetarg_*`, `mg_kontrakt_*`, `mg_przetarg_*` | leniwie |
| `api/handel.php` | do usunięcia | — | `firma_operacja` przestaje go wołać | znika z listy w E4 |

**Dlaczego nie `api/transport.php` i `api/produkcja.php`** (propozycje z zadania): transport to `ttd.php` (trasy, statki, kursy już tam są; drugi plik rozdzieliłby jedno rozliczenie na dwa miejsca). Produkcja i wydobycie to jeden silnik odcinków obiektu (cz. 2, rozdz. 8), więc jeden plik `zaklady.php`, nazwany jak w cz. 2. **Dlaczego osobny `rynek.php`** zamiast funkcji w `ttd.php`, jak sugerowała cz. 3: ceny czytają też `zaklady.php` (sprzedaż loco, cena obiektu), `ksiega.php` (wycena majątku do limitu kredytu), `publiczne.php` i `gielda.php`. Gdyby kwotowanie siedziało w `ttd.php`, każde z nich musiałoby wczytać 180 KB transportu (≈ 13 ms na żądanie).

### 1.3. Akcje API

Wszystkie akcje: `api/index.php?akcja=…`, JSON. GET = odczyt (może rozliczać, nie zmienia stanu gracza), POST = polecenie (wymaga `X-Datapad: 1`). Uprawnienie: **G** gość, **L** zalogowany gracz, **W** właściciel lub uprawniony z `gosp_obiekty_uprawnienia` / firmy, **I** konto z flagą `isb` (38.2), **MG** `wymagaj_mg()`.

Każde POST zmieniające pieniądze lub towar przyjmuje pole `klucz` (16–64 znaki `[A-Za-z0-9_-]`, generuje przeglądarka raz na otwarcie formularza). Klucz operacji to `<prefiks>:<konto>:<klucz>`; powtórka zwraca wynik pierwszego wykonania z `"powtorka": true` (34.3). Bez `klucz` serwer generuje klucz sam (stary front działa, ale bez ochrony przed podwójnym kliknięciem).

| Akcja | Metoda | Upr. | Moduł | Status | Uwagi |
|---|---|---|---|---|---|
| `bank` | GET | L | bank | ROZBUDOWA | saldo, blokady, linia kredytowa, zaległości, wyciąg (stronicowany `od_id`) |
| `bank_przelew` | POST | L | bank | ROZBUDOWA | + `klucz`; tryb `przelew` (cz. 4, 3.5) |
| `bank_sprawdz`, `bank_odbiorca_zapisz`, `bank_odbiorca_usun` | GET/POST | L | bank | ISTNIEJE | bez zmian kontraktu |
| `kredyt_wez`, `kredyt_splac` | POST | W | ksiega | ROZBUDOWA (`ttd_kredyt`) | kroki 100 000 kr; spłata tylko z salda |
| `ksiega_wyciag` | GET | W | ksiega | NOWE | rachunek firmy lub obiektu, filtr rodzaju, stronicowanie |
| `rynek_planeta` | GET | G | rynek | NOWE | kwoty kupna/sprzedaży, zapas, skup NPC, terminale; cache `odpowiedz_publiczna` 60 s |
| `rynek_kwota` | GET | L | rynek | NOWE | wycena konkretnej ilości (podgląd zlecenia) |
| `rynek_sprzedaj`, `rynek_kup` | POST | W | rynek | NOWE | loco w obiekcie lub z ładowni w porcie; + `klucz`; zastępuje `handel.php` |
| `zaklad_lista` | GET | L | zaklady | NOWE | moje obiekty + uprawnienia |
| `zaklad` | GET | W | zaklady | NOWE | stan obiektu po rozliczeniu do teraz |
| `zaklad_wylonione` | GET | G | zaklady | NOWE | obiekty do kupienia na planecie (z ziarna, bez zapisu) |
| `zaklad_kup`, `zaklad_odsprzedaj` | POST | L / W | zaklady | NOWE | cena z cz. 4, 6.5; + `klucz` |
| `zaklad_moc`, `zaklad_kolejka_*`, `zaklad_receptura`, `zaklad_rezerwuj`, `zaklad_wydaj`, `zaklad_uprawnienie_*`, `zaklad_umowa_*`, `zaklad_budowa_*`, `zaklad_ulepsz` | POST | W | zaklady | NOWE | każde najpierw rozlicza obiekt do teraz |
| `ttd_*` (istniejące) | jak dziś | jak dziś | ttd | ROZBUDOWA | trasy przyjmują obiekty i terminale |
| `ttd_zlecenie_wystaw`, `ttd_zlecenie_przyjmij`, `ttd_zlecenie_anuluj` | POST | W | ttd | NOWE | fracht dla innych firm |
| `licencja_wnioskuj`, `dotacja_wnioskuj` | POST | W | polityka | NOWE | |
| `isb_kontrola`, `isb_sankcja_wnioskuj` | POST | I | polityka | NOWE | zakres zależny od `poziom` (38.2) |
| `kontrakt_*`, `przetarg_*` | GET/POST | L / W | kontrakty | NOWE (E11) | |
| `gosp_planeta` | GET | G | gospodarka | ROZBUDOWA | PKB doby, wskaźniki, ludność (38.3) |
| `mg_gosp_dziennik` | GET | MG | rdzen | NOWE | wspólny dziennik ingerencji (28.2) |
| `mg_gosp_procesy` | GET | MG | rdzen | NOWE | watermark, zaległość zdarzeń, wersja serwera, test `CHECK`, T1 na żądanie |
| `mg_bilans` | GET | MG | ksiega | NOWE | emisja i pochłanianie z `ksiega_bilans_dnia` |
| `mg_ksiega_korekta`, `mg_skarb_zasil`, `mg_kredyt_limit`, `mg_windykacja_wstrzymaj`, `mg_zaleglosc_umorz` | POST | MG | ksiega | NOWE | wymagają `powod` |
| `mg_rynek`, `mg_rynek_korekta`, `mg_rynek_zapas`, `mg_planeta_zapisz`, `mg_npc_budzet`, `mg_przeplywy` | GET/POST | MG | rynek | NOWE | |
| `mg_ladunek` | POST | MG | ttd | NOWE | |
| `mg_zaklad_*`, `mg_udzial_nadpisz` | POST | MG | zaklady | NOWE | przejęcia wyjątkowe, zmiana zarządcy |
| `mg_wydarzenie_*` | GET/POST | MG | gosp_wydarzenia | NOWE | |
| `mg_licencja_*`, `mg_clo_*`, `mg_kontrola`, `mg_sankcja_*`, `mg_dotacja_*`, `mg_oplaty_ustaw` | POST | MG | polityka | NOWE | |
| `mg_kontrakt_rozstrzygnij` | POST | MG | kontrakty | NOWE | |
| `mg_uzytkownik_zapisz` | POST | MG | index | ROZBUDOWA | + pole `isb` (38.2) |

Kody błędów (wspólne): 400 zła wartość, 401 brak logowania, 403 brak uprawnienia, 404 brak obiektu, 405 zła metoda, 409 konflikt (świat, wersja obiektu, stan nie pozwala: obiekt zajęty, rezerwacja zużyta), 422 brak środków lub towaru (`{"blad": "…", "powod": "srodki"|"towar"|"miejsce"|"limit"}`), 503 zaległość rozliczeń ponad budżet (`{"blad": "…", "ponow_za_s": 2}`).

### 1.4. Jedna kolejność blokad

Obowiązuje lista z cz. 4 (rozszerza 2 i 3). Każda transakcja bierze blokady **tylko w tej kolejności**, a w obrębie jednej tabeli rosnąco po kluczu. Funkcja, która potrzebuje wcześniejszego elementu niż już trzymany, kończy transakcję i zaczyna od początku (nie ma „dobierania” blokad wstecz).

```
0   gosp_rozliczenie (wiersz id = 1, FOR UPDATE)            — tylko rozliczenie świata i polecenia rynku
1   ttd_trasy (id↑)
2   gosp_energia (planeta_id↑, razem z elektrowniami graczy)
3   gosp_obiekty (id↑)
4   gosp_zloza → gosp_stany (z gosp_stany_partie, waznosc_s↑) → gosp_rezerwacje → gosp_kolejka → gosp_ladunki
5   ttd_zapasy / ttd_chlonnosc / gosp_npc_budzety / gosp_npc_rezerwy   — wyłącznie pod blokadą 0
6   gosp_kontrakty (id↑) → gosp_dotacje_programy (id↑)
7   portfele_gieldowe
8   KSIĘGA: ksiega_rachunki (id↑) → ksiega_kredyty → ksiega_blokady → ksiega_zaleglosci → INSERT ksiega_operacje / ksiega_pozycje
9   COMMIT, potem zmien() dokumentów JSON (firmy, ttd) — nigdy w środku transakcji SQL
```

Doprecyzowania tej części:
- `gosp_interwencje_mg`, `gosp_obiekty_historia`, `gosp_rynek_korekty`, `gosp_ruchy`, `gosp_transakcje_rynku`, `ttd_kursy` są tylko dopisywane (INSERT), bez blokad wierszy; wpis idzie w tej samej transakcji co zmiana.
- `uzytkownicy` (konta) nie są blokowane przez gospodarkę; uprawnienia czyta się przed `BEGIN`.
- Polecenie, które nie dotyka rynku (np. `bank_przelew`, `zaklad_moc` bez sprzedaży), **nie bierze** blokady 0. Rozlicza tylko swój obiekt do teraz (cz. 2, 8.4).

### 1.5. Konflikty między częściami → decyzja

| # | Konflikt | Decyzja |
|---|---|---|
| K1 | Moduł obiektów: cz. 2 `api/zaklady.php`; cz. 3 „moduł rynku” w `ttd.php`; cz. 4 `api/ksiega.php`, `api/gosp_wydarzenia.php` | Podział z 1.2: `zaklady.php`, `rynek.php` (osobny plik zamiast `ttd.php`), `ksiega.php`, `gosp_wydarzenia.php`, `gosp_polityka.php`, `kontrakty.php`, `gosp_rdzen.php`. |
| K2 | Kolejność blokad: cz. 2 (8.6) bez blokady 0, energia jako punkt 2; cz. 3 dodaje blokadę 0 i energię 1a | Obowiązuje 1.4 (lista cz. 4). Testy B3 i R4 sprawdzają obie ścieżki. |
| K3 | Ludność: cz. 3 `gosp_planety.populacja_mln` (szacunek z PKB), cz. 4 `gosp_planety.ludnosc` BIGINT | Zostaje **jedna** kolumna `populacja_mln`. `ludnosc` nie powstaje. Per capita tylko przy wartości wpisanej przez MG (38.3). |
| K4 | Martwe tabele v2: cz. 2 `magazyny`, `magazyn_partie`; cz. 4 lista finansowa | Jedna migracja porządkowa z obiema listami i zdjęciem kluczy obcych z tabel spoza list (35.4). |
| K5 | Rejestr `podmioty` giełdy: cz. 2 go nie przejmuje, cz. 4 dodaje `gosp_rodzaj/gosp_id` | Zgodne. `gosp_podmioty` jest kluczem gospodarki, `podmioty` zostaje rejestrem giełdy z odnośnikiem. |
| K6 | Dziennik MG: cz. 2 `gosp_obiekty_historia`, cz. 3 `gosp_rynek_korekty`, cz. 4 `gosp_interwencje_mg` | `gosp_interwencje_mg` to **jedyny** rejestr działań MG (kto, kiedy, akcja, cel, powód, przed/po). Tabele cz. 2 i 3 zostają jako stan dziedzinowy (historia obiektu, aktywne korekty rynku) i dostają kolumnę `interwencja_id` NULL (FK), gdy zmianę zrobił MG. Panel czyta jedną tabelę (28.2). |
| K7 | Klucz podmiotu: cz. 2 i 3 ENUM rodzaju + FK do `gosp_podmioty`; cz. 4 w wielu tabelach `VARCHAR(16)` bez FK (`gosp_kontrakty_strony`, dotacje, licencje, sankcje, kontrole) | **ENUM z `gosp_podmioty.rodzaj` + FK (`rodzaj`, `id`) wszędzie.** Wartości ENUM w jednym miejscu (`gosp_podmioty`), w pozostałych tabelach ta sama lista; dopisanie rodzaju to migracja wszystkich tabel z listy w 33.3. |
| K8 | Klucz operacji: `ksiega_operacje.op` VARCHAR(96), `gosp_ruchy.op`, `gosp_ladunki.op`, `gosp_transakcje_rynku.op` VARCHAR(64); cz. 4 używa `rt:<op>` | **VARCHAR(96) ascii_bin wszędzie.** Najdłuższy klucz (`trasa:<id>:<cykl>:<noga>:<okno_s>` z prefiksem) mieści się w 64, ale prefiksy księgi wydłużają go o 3–4 znaki; zapas 96 kosztuje tylko indeks. |
| K9 | `rodzaj` w tabelach kontraktów: cz. 4 VARCHAR | Jak K7: ENUM. |
| K10 | Pakiet startowy: cz. 2 „5 najtańszych kurierów”; cz. 4 5 × najtańsza klasa `lekki` (dziś `gx1`) | Cz. 4: 5 × `gx1` w obu światach *[założenie]*. |
| K11 | Zbiorczość kosztów stałych: dziś warunek `max(86400, tempo × 600)`; cz. 4 liczniki na odcinkach | Liczniki z cz. 4; stary warunek znika w E5. Okno zapisu w całym projekcie: `okno_s = max(3600, tempo × 60)`. |
| K12 | Miejsce kwotowania: cz. 3 `rynek_kwotuj()` w `ttd.php` | W `rynek.php` (K1). Nazwa funkcji bez zmian. |
| K13 | Kolejność F3 (wydarzenia) wobec etapu produkcji cz. 2 (`G_wydarzenia`) | Wydarzenia (E3) **przed** obiektami (E5): silnik odcinków od pierwszego dnia zna granice schodków. |
| K14 | Kolumny `gosp_planety`: cz. 3 tworzy tabelę, cz. 4 dopisuje stawki | Jedna migracja tworzy tabelę ze wszystkimi kolumnami obu części (bez `ludnosc`). |
| K15 | Psucie: cz. 2 (rozdz. 7, „Psucie”) liczy ubytek wykładniczo z `psucie_polokres_s` na zagregowanym stanie. Autor (18\|12\|16): towar ma **datę przydatności**, abstrakcyjnie długą, a popsuty towar przepada | **Termin przydatności per partia** zamiast półokresu. `gosp_towary.termin_przydatnosci_s` (NULL = nie psuje się) zastępuje `psucie_polokres_s`. Dla towaru z terminem stan ma partie w `gosp_stany_partie` (`stan_id`, `waznosc_s`, `ilosc`): przyjęcie tworzy partię (`waznosc_s` = chwila wytworzenia lub dostawy NPC + termin), wydanie zdejmuje **najstarsze** partie (FIFO). Chwila `waznosc_s` jest granicą odcinka: cała partia przepada ruchem `strata_psucie`, najpierw z dostępnego, potem z rezerwacji (`naruszona`, jak B10 cz. 2). Ładunek w drodze niesie swoje partie: jeden wiersz `gosp_ladunki` na partię (klucz `op` z sufiksem `:p<n>`), a partia wygasła w locie przepada w chwili `waznosc_s`. `gosp_stany.ilosc` zostaje sumą partii, więc odczyty i bilans T10 się nie zmieniają. Towar bez terminu nie ma partii (jak dziś). Terminy startowe w 30.3. |

---

## 27. Interfejs gracza (UX)

Zasada z zadania: oba widoki korzystają z tej samej logiki backendu. W praktyce: **te same akcje API**, różni się tylko układ. Telefon nie ma osobnych endpointów.

### 27.1. Laptop / tablet — transport i logistyka (`js/aplikacje/mapa_ttd.js`, ROZBUDOWA)

Dziś: pasek mapy (Gospodarka, Transport, Linie), panel z lewej (Statki, Firma, Stocznia, Towary, Rankingi), okno statku na środku, projektant trasy w obie strony. Zmiany:

| Element | Dane (akcja) | Zmiana |
|---|---|---|
| Karta planety (`sekcjaPlanety`) | `rynek_planeta`, `zaklad_wylonione`, `gosp_planeta` | ceny kupna/sprzedaży z `rynek_kwotuj`, skup NPC (budżet dziś, ile przyjmie), terminale portu, obiekty do kupienia (profil, udział, cena, `Dz`), sytuacja (blokada, wydarzenia), PKB doby |
| Projektant trasy | `ttd_trasa_*`, `rynek_kwota`, `zaklad_lista` | punkt trasy: rynek **albo** obiekt (mój, z umową, terminal); tryb `handel` / `fracht` / `przewoz` / `zlecenie`; `nadmiar` (czekaj / sprzedaj / wróć), `czekaj_maks_s`, priorytet; podgląd ekonomii kursu: koszt zakupu, cena sprzedaży po δ, opłaty portowe, cło, ryzyko, czas lotu |
| Okno statku | `ttd_statek` | ładownia z `gosp_ladunki` (towar, właściciel, cel, stan: w drodze / czeka na rozładunek / stracony), opóźnienia z powodem |
| Panel „Statki” | jak dziś | kolumna stanu ładunku, ikona opóźnienia |
| Nowa zakładka panelu „Logistyka” | `zaklad_lista`, `ttd_zlecenia`, `gosp_ladunki` | harmonogram: co i kiedy przyjedzie do moich obiektów, rezerwacje pod transport, zlecenia frachtu (wystawione / przyjęte) |
| Nowa zakładka „Kontrakty” (E11) | `kontrakt_*`, `przetarg_*` | lista, negocjacja (oferta / kontroferta), kaucje, terminy, spory |
| Pasek „Gospodarka” | `gosp_planeta` | wykresy kołowe PKB liczone z `gosp_pkb_dzien` (tło + gracze) |

### 27.2. Telefon — zarządzanie obiektami

Wykrywanie telefonu bez zmian (`mapa.js` l. 292). Dziś telefon pokazuje podgląd firmy i okno statku bez poleceń (`telefonGracza`). Economy 2.0 dodaje **polecenia obiektów** na telefonie (szybkie decyzje), ale nie projektant tras.

Ekran „Moje obiekty” (lista kart, jedna karta = jeden obiekt):

| Karta | Dane | Szybkie decyzje (POST) |
|---|---|---|
| Nagłówek | nazwa, planeta, profil, status, etap windykacji (jeśli > 0) | — |
| Produkcja / wydobycie | moc ustawiona i limit, efektywna (E_g grupy obiektu, `G_wydarzenia`), wynik doby, co blokuje (brak wsadu, pełny magazyn, brak energii, moc_limit) | `zaklad_moc` (suwak 0–100%), `zaklad_kolejka_*` (dodaj / wstrzymaj pozycję) |
| Magazyn | stany per strefa, dostępne vs zarezerwowane, zapełnienie %, czas do pełna | `zaklad_rezerwuj`, `zaklad_wydaj` |
| Ceny, skup, sprzedaż | kwota sprzedaży loco i skupu NPC na planecie, zmiana 24 h | `rynek_sprzedaj` (ilość, minimalna cena), `rynek_kup` |
| Koszty | płace, energia, utrzymanie, opłata wydobywcza, odsetki: dziś i 7 dób | — |
| Subwencje | aktywne programy, wypłacone, warunki | `dotacja_wnioskuj` |

Ekran „Pieniądze” (z `bank`): saldo, wolny kredyt, zaległości z terminami, ostatnie operacje; `kredyt_wez`, `kredyt_splac`, `bank_przelew`.

Zasady telefonu: każda karta to jedno żądanie GET `zaklad` (bez listy ze wszystkim naraz); ten sam JSON co na laptopie; polecenia wysyłają `klucz` i `wersja` obiektu (409 przy nieaktualnym widoku, odświeżenie karty).

### 27.3. Aplikacje Firma, Bank, Giełda

| Plik | Status | Zmiana |
|---|---|---|
| `js/aplikacje/firma.js` + `firma/*.js` | ROZBUDOWA | karta `zaklady` (`firma/zaklady.js`) czyta `zaklad_lista` zamiast `dane.zaklady[]`; zakładka „Magazyn” z `gosp_stany` zamiast `dane.magazyn[]`; „Finanse” z `ksiega_wyciag`; `firma_operacja` bez operacji `handel.php` |
| `js/aplikacje/bank.js` | ROZBUDOWA | wyciąg z księgi (rodzaj operacji, kontrahent, klucz), sekcja linii kredytowej i zaległości z etapem windykacji; przelew wysyła `klucz` |
| `js/aplikacje/gielda.js` | ROZBUDOWA | karta spółki: wycena z `gosp_wyceny` (składniki F), związek z firmą gry (`podmioty.gosp_*`) |
| `gm/mg.js`, `gm/wydarzenia.js` | ROZBUDOWA | rozdz. 28 |

Przeglądarka nie liczy niczego, co decyduje o pieniądzach. Może liczyć podgląd (stan statku z cyklu trasy, jak dziś), ale każde polecenie serwer liczy od nowa.

---

## 28. Panel MG i rejestr działań

### 28.1. Ekrany

Nowa zakładka „Gospodarka” w `gm/mg.js` z podzakładkami. Wszystko przez akcje `mg_*` z 1.3.

| Podzakładka | Co widzi MG | Co może zrobić (cel z zadania) |
|---|---|---|
| Procesy | watermark rozliczenia i zaległość zdarzeń na świat, ostatni przebieg crona, wersja serwera bazy, wynik testu `CHECK`, wynik T1 (spójność księgi) na żądanie | uruchomić T1, rozliczyć do teraz (w budżecie) |
| Planety | `gosp_planety`: opłaty, płace, taryfy, ludność, sytuacja | `mg_planeta_zapisz`, `mg_oplaty_ustaw`; **blokowanie planet** (`sytuacja = 'blokada'`, `rynek_otwarty = 0`) |
| Rynek | zapas, ceny, chłonność, budżety NPC per planeta i towar; aktywne korekty | **ingerowanie w rynek** i **zmiana zapotrzebowania**: `mg_rynek_korekta` (mnożnik popytu/podaży z czasem trwania), `mg_rynek_zapas` |
| NPC | budżety skupu, rezerwy dostaw, rachunki NPC, flota NPC | **kontrola NPC**: `mg_npc_budzet`, zasilenie rachunku NPC (`mg_skarb_zasil`) |
| Przepływy | `mg_przeplywy`: tony i kredyty między planetami, top 20 firm, ładunki w drodze | **przeglądanie przepływów**; `mg_ladunek` (zwolnij, uznaj za stracony) |
| Firmy i obiekty | obiekty graczy, zaległości, etap windykacji, kontrole ISB | **kontrola przedsiębiorstw**: `mg_kontrola`, `mg_windykacja_wstrzymaj`, `mg_zaleglosc_umorz`, `mg_kredyt_limit`; **zatwierdzanie wyjątkowych przejęć**: `mg_zaklad_przejmij`, `mg_zaklad_zarzadca`, `mg_udzial_nadpisz` |
| Subwencje | programy, salda, wypłaty | **ustawianie subwencji**: `mg_dotacja_*` |
| Wydarzenia | lista z chwilami zmian i skutkami | **tworzenie wydarzeń**: `mg_wydarzenie_*` (`gm/wydarzenia.js` ROZBUDOWA) |
| Księga | `mg_bilans` (emisja / pochłanianie dzień po dniu), rachunki techniczne | `mg_ksiega_korekta`, `mg_skarb_zasil` |
| Dziennik | `mg_gosp_dziennik` | filtr: MG, cel, akcja, okres |

### 28.2. Rejestr działań MG

Jedna tabela `gosp_interwencje_mg` (cz. 4, 13; decyzja K6). Każda akcja `mg_*` gospodarki:
1. wymaga pola `powod` (3–500 znaków), bez niego 400;
2. w tej samej transakcji co zmiana dopisuje wiersz: `mg_id` (ID konta), `czas_s` (czas świata) i `czas_utc`, `akcja`, `cel_rodzaj`, `cel_id`, `powod`, `przed` JSON, `po` JSON, `op` (klucz operacji księgi, jeśli były pieniądze);
3. wpisy są tylko dopisywane; kod nie ma `UPDATE` ani `DELETE` na tej tabeli, a migracja nie daje do niej uprawnień poza INSERT/SELECT tam, gdzie hosting na to pozwala (*[założenie]*: na współdzielonym hostingu jeden użytkownik bazy, więc ochrona jest tylko w kodzie).

Zmiany MG robione przez dotychczasowe narzędzia (`mg_uzytkownik_zapisz`, edycja dokumentów) zostają poza tym rejestrem, poza flagą `isb` (38.2), która też trafia do `gosp_interwencje_mg`.

---

## 29. Nadużycia i zabezpieczenia

Lista z zadania (rozdz. 29) z mechanizmem z części 2–4 i testem z rozdz. 37.

| Zagrożenie | Zabezpieczenie | Gdzie | Test |
|---|---|---|---|
| Sztuczne manipulowanie cenami | NPC liczy od ceny referencyjnej (EMA 1 doba), nie od chwilowej; δ ceny z zapasu jest ograniczone; chłonność skupu zwalnia się liniowo w dobę; obrót dobowy na planetę w `ttd_zapasy.obrot_*` | cz. 3, 5 i 7 | S13 |
| Handel między własnymi firmami dla PKB | PKB liczy wartość dodaną (produkcja i usługi), nie obrót; przelewy i kontrakty między podmiotami tego samego konta nie wchodzą do PKB ani do `zysk_30` CDEX; sprzedaż obiektu między graczami w paśmie 0,5–2,0 × cena | cz. 4, 10.3, 11, 6.5 | S14 |
| Wielokrotne subwencje | wypłata z kluczem `dot:<program>:<ladunek>`; ładunek ma jednego właściciela i jedną dostawę; wywóz i ponowny przywóz w N dobach nie daje dopłaty; budżet programu z blokadą wiersza | cz. 4, 8 | S15 (T8) |
| Powielanie towarów | towar istnieje tylko w `gosp_stany` lub `gosp_ladunki`; każdy ruch to para w `gosp_ruchy` z kluczem `op` UNIQUE; `dostepne` nigdy < 0 (sprawdzenie pod `FOR UPDATE`); bilans towaru T10 cz. 3 | cz. 2, 7; cz. 3, 9 | S16 |
| Podwójne rozliczenie transportu | `ttd_kursy` UNIQUE (trasa_id, powrot, okno_s); watermark pod blokadą 0; klucz `trasa:<id>:<cykl>:<noga>` | cz. 3, 6 | S17 (R4, T11) |
| Manipulowanie czasem | czas wyłącznie z `czas_teraz()` serwera; parametr czasu w żądaniu nie istnieje; zmiana tempa przez MG nie zmienia wyników (wzory z czasu świata); pauza = odcinki zerowej długości | cz. 2, 8; cz. 3, R13–R14 | S18 |
| Wykorzystywanie NPC | skup NPC ≤ 0,70 ref, dostawa ≥ 1,30 ref (pasmo 0,6 ref na arbitraż); budżet i limit dobowy NPC na planetę; rezerwa NPC wygasa | cz. 3, 7 | S19 |
| Omijanie kosztów utrzymania | koszt liczony z czasu na odcinkach (`ksiega_liczniki`), nie z akcji gracza; moc 0 nie zeruje płac (postojowe 0,3); sprzedaż obiektu rozlicza koszty do chwili sprzedaży; brak gotówki → kredyt → zaległość → `moc_limit` | cz. 4, 5–6 | S20 |
| Fikcyjne kontrakty | rozliczenie kontraktu tylko z ruchem towaru (`gosp_ruchy` z `cel = 'kontrakt'`); kaucje; kontrakt między podmiotami tego samego konta oznaczony, bez wpływu na PKB, CDEX i dotacje | cz. 4, 7 | S21 (T9) |
| Pranie pieniędzy przez rynek | sprzedaż loco tylko po kwocie `rynek_kwotuj` (nie po cenie gracza); przelewy w księdze z jawnym kontrahentem; `mg_przeplywy` pokazuje top przepływów; ISB może zablokować rachunek (`ksiega_blokady`) | cz. 4, 3 i 9 | S22 |
| Podwójne kliknięcie / powtórka sieci | `klucz` w każdym POST z pieniędzmi lub towarem (1.3) | 34.3 | S23 |
| Wyścig dwóch kart / dwóch graczy | blokady w kolejności 1.4; sprawdzenie środków pod `FOR UPDATE` | 34.2 | S24 (T3) |
| Zalew żądaniami, żeby wymusić długie rozliczenia | budżet 3 000 zdarzeń / 1,5 s, odczyt nie czeka na blokadę 0, polecenie dostaje 503; limit łącza `lacze_pilnuj` (ISTNIEJE) | 32.2 | S25 |
| Konta-słupy (wiele kont jednego gracza) | poza mechaniką; MG widzi przepływy między kontami w `mg_przeplywy`; pakiet startowy raz na firmę (`start:<firma>`) | cz. 4, 9.6 | — |

---

## 30. Balans

### 30.1. Mechanizmy

| Ryzyko | Mechanizm | Parametr (MG = konfigurowalny przez MG) |
|---|---|---|
| Inflacja | jawny bilans emisji i pochłaniania (`ksiega_bilans_dnia`, `mg_bilans`); pochłaniacze: opłata wydobywcza, płace i energia do `swiat:tlo`, opłaty portowe, odsetki, cła; emisja: skup NPC, dochody NPC, dotacje | `r_wyd`, `placa_kr_doba`, `taryfa_marza`, stawki portowe, `kredyt_stopa` (MG) |
| Monopolizacja | `udzial_max` = 0,25 produkcji towaru na planecie dla jednego konta; cena obiektu rośnie z jego dochodem (N × Dz) | `udzial_max` (MG), N (kalibracja) |
| Nieograniczona podaż | złoża skończone (`gosp_zloza`); następca wyczerpanej kopalni należy do tła i tylko odtwarza jej udział (cz. 2, 4.5.8); chłonność skupu; cena spada z zapasem | wielkość złóż (MG), chłonność (MG) |
| Sztuczny niedobór | NPC dostawca ostatniej szansy (≥ 1,30 ref, z czasem importu); produkcja tła trwa; wygaszanie zapasu do równowagi | budżet NPC (MG) |
| Nadmierna rentowność jednego towaru | `Dz` w cenie obiektu; opłata wydobywcza od ceny bazowej; wydarzenia | `r_wyd`, N (kalibracja) |
| Nieopłacalność transportu | dopłaty transportowe (dotacje), koszty floty liczone na odcinkach, nie stałe | programy dotacji (MG) |
| Dominacja NPC | obiekty graczy zmniejszają udział tła (nie dodają podaży ponad Q); NPC tylko na marginesie (pasmo cen); pułap kasy NPC | pułap kasy NPC (MG) |

### 30.2. Scenariusze balansu z liczbami startowymi

Liczby z części 2–4 (źródło w nawiasie). Każdy scenariusz ma **cel kalibracji**: wynik, który uznajemy za zdrowy. Cele są *[założenie]* do zatwierdzenia przez autora.

**BAL-1. Nowa firma transportowa.** Start: linia kredytowa 1 mln, wypłata 1 mln (cz. 4, 4.3), pakiet 5 × `gx1` po 44 000 kr = 220 000 kr, 60 t każdy (cz. 4, 9.6). Odsetki 4%/rok świata: 1 mln przez 10 dób = 1 086 kr (T4 cz. 4). Cel: aktywny gracz spłaca 1 mln w 30–60 dobach świata handlem między dwiema sąsiednimi planetami. Pomiar: wynik kursów z `ttd_kursy` za 30 dób.

**BAL-2. Pierwszy obiekt.** Kopalnia rudy na Talay (przykład cz. 4, 6.5): `Dz` = 360 000 kr/dobę, cena 43,2 mln, odkup 28,08 mln; limit kredytu = clamp(1 mln + 0,5 × majątek, 1 mln, 50 mln) (cz. 4, 4.2). Cel: pierwsza mała kopalnia (najmniejszy udział wyłonionego obiektu) w zasięgu po 60–120 dobach aktywnej gry; zwrot z ceny zakupu w N = 120 dobach przy u = 0,5. Pomiar: rozkład cen `zaklad_wylonione` na 20 planetach. **Ryzyko:** jeśli najtańsze obiekty kosztują > 10 mln, droga od transportu do obiektu jest za długa → zmniejszyć N albo dodać mniejsze udziały w wyłanianiu.

**BAL-3. Emisja netto doby.** Przykład cz. 4, 3.7: ΔM = +546 391 kr na dobę (T13). Cel: ΔM / M (masa pieniądza graczy) w przedziale 0–2% na dobę świata przy stałej liczbie graczy. Pomiar: `mg_bilans` przez 30 dób.

**BAL-4. Energia planety.** Przykład cz. 2, 6.4.5: zapas paliwa kończy się po 160 dobach, potem E = 0,84 (T12 cz. 2). Przy tej głębokości prąd traci tylko grupa cywilów (E_g = 0,40), a przemysł zwalnia dopiero poniżej E = 0,74 (cz. 2, 6.4.5); cz. 3, 4.6 (Kuat, `dostawa_mnoznik = 0,5`). Cel: kryzys energetyczny raz na 100–200 dób na planecie przemysłowej bez dostaw, zawsze z ostrzeżeniem ≥ 10 dób wcześniej. Płytki kryzys gracz odczuwa przez cenę paliwa i słabszy popyt cywilny, a nie przez postój własnych zakładów. Jeśli to okaże się za słabą zachętą do dowozu paliwa, zwiększyć udział przemysłu w potrzebie tła.

**BAL-8. Następne złoża.** Opóźnienie 20–90 dób i A do 10% (cz. 2, 4.5.8). Cel: produkcja planety z co najmniej 20 kopalniami, z których gracze wyczerpią jedną typową, nie spada poniżej 85% średniej; dłuższy dołek tylko wtedy, gdy gracze wyczerpią kilka dużych kopalń naraz.

**BAL-5. Ceny i skup.** Przykład cz. 3, 5.3: 348,21 / 352,17 kr/t, 23 760 kr; ruda 39,42 / 40,97 kr/t (T4 cz. 3); skup NPC 530 950 kr, budżet 469 050 kr (T6 cz. 3). Cel: marża trasy między sąsiednimi planetami 5–20% wartości ładunku przed kosztami floty.

**BAL-6. Windykacja.** Etapy 0 → 5 w chwilach z cz. 4, 6.2; zajęcie po zaległości > 30 dób i ≥ 24 h realnych w etapie 4. Cel: firma bez wpływów od pierwszej zaległości do zajęcia przechodzi ≥ 30 dób świata i ≥ 2 dni realne, z co najmniej trzema ostrzeżeniami.

**BAL-7. Symulacja 368 dób przy x3600** (zadanie z cz. 4, 16 p. 2): jedna planeta, kopalnia, huta, elektrownia, dwie trasy, 10 firm, bez graczy przez 2,5 h realnych (368 dób × 24 s). Powtórzona przy x7200 (1,23 h realnych): wynik ma być identyczny z x3600, bo liczy się z czasu świata. Narzędzie: skrypt w `narzedzia/gospodarka/` w perlu (jedyny interpreter na maszynie autora) liczący czyste funkcje odcinków; wynik porównany z instancją i1 po tym samym czasie. Cel: T1 (Σ sald = 0), T10 cz. 3 (bilans towaru), ΔM w paśmie BAL-3.

### 30.3. Wartości do kalibracji w grze

Wszystkie w `gosp_oplaty_slownik` (klucz–wartość, zmiana przez `mg_oplaty_ustaw` z wpisem w dzienniku), chyba że zaznaczono inaczej.

| Wartość | Start | Źródło | Kto zmienia |
|---|---|---|---|
| `r_wyd` (opłata wydobywcza) | 0,5 | cz. 4, 5.5 | MG |
| `udzial_max` | 0,25 | cz. 4, 5.2 | MG |
| N (doby zwrotu w cenie obiektu) | 120 | cz. 4, 6.5 | MG (słownik) |
| u (współczynnik zbytu) | 0,5 | cz. 4, 6.5 | MG (słownik) |
| `placa_kr_doba` | 150 | cz. 4, 5.2 | MG per planeta |
| f_postoju | 0,3 | cz. 4, 5.1 | MG |
| `taryfa_marza` | wg cz. 4, 5.3 | cz. 4 | MG per planeta |
| podział potrzeby energii tła na grupy | Imperium 0,05 (0,10 z wojskiem), szpitale 0,04, przemysł 0,35 (0,55 na planecie przemysłowej), cywile reszta | cz. 2, 6.4.1 | MG per planeta (`mg_energia_zapisz`) |
| w (wpływ braku prądu na zużycie cywilów) | 0,5 | cz. 3, 4.5 | stała w kodzie |
| opóźnienie odkrycia złoża | 20–90 dób | cz. 2, 4.5.8 | stała w kodzie (dolna granica jest potrzebna do zgodności bez crona) |
| A (amplituda wahań wydobycia) | 0,30 / √n, od 0,02 do 0,10 | cz. 2, 4.5.8 | stała w kodzie |
| stawka portowa %, min t | wg cz. 4, 5.8 | cz. 4 | MG per planeta |
| `kredyt_stopa` | 4%/rok świata | cz. 4, 4.4 | MG |
| limit kredytu (min, współczynnik, max) | 1 mln, 0,5, 50 mln | cz. 4, 4.2 | MG; per firma `mg_kredyt_limit` |
| spadek limitu na dobę | 10% | cz. 4, 4.2 | MG |
| progi i czasy windykacji | cz. 4, 6.2 | cz. 4 | MG |
| skup NPC (udział ref) | 0,70 (`TTD_SKUP_UDZIAL`) | cz. 3, 7 | stała w kodzie |
| dostawa NPC (narzut ref) | 1,30 | cz. 3, 7 | stała w kodzie |
| budżet NPC per planeta | cz. 3, 7.2 | cz. 3 | MG `mg_npc_budzet` |
| półokres zapasu | 2 doby (`TTD_ZAPAS_POLOKRES_S`) | cz. 3 | stała w kodzie |
| półokres rezerwy NPC | 7 dób | cz. 3 | stała w kodzie |
| pułap kasy NPC, próg skarbu | cz. 4 | cz. 4 | MG |
| p0 kontroli ISB | cz. 4, 9.3 | cz. 4 | MG |
| termin przydatności (K15) | „abstrakcyjnie długi”: żywność 120 dób, leki 240 dób, chemia i paliwa bez terminu *[kalibracja]*; przy x7200 120 dób to 24 min realne, więc termin w dobach świata, nie w czasie realnym | autor, 18\|12\|16 | MG (kolumna `gosp_towary`) |
| rozkład wydarzeń losowych | cz. 4, 12 | cz. 4 | MG |
| `RYNEK_ZDARZEN_NA_RAZ` | 3 000 / 1,5 s | cz. 3 | stała w kodzie (pomiar 32.2) |

Stałe w kodzie to wartości, których zmiana wymaga przeliczenia historii (półokresy) albo pomiaru wydajności. Reszta jest w słowniku, bo autor chce je stroić bez wdrożenia.

---

## 31. Integracja z istniejącym kodem

| Element | Dziś (ISTNIEJE) | Po wdrożeniu | Etap |
|---|---|---|---|
| `api/handel.php` | operacje `rozladunek`, `sprzedaj`, `zaladunek`, `kup` przez `firma_operacja`; ilości w `firmy…dane.magazyn[]` (`firmy_magazyn`) | usunięty; `firma_operacja` dla tych operacji odpowiada 410 z komunikatem „Handel przeniesiony na rynek planety”; sprzedaż i zakup przez `rynek_sprzedaj` / `rynek_kup` | E4 |
| `api/firmy.php` | firmy graczy (dokument `firmy`), kapitał założycielski, zakup budynku, przelew firmy, wyciąg (piszą do `bank`) | każde pisanie pieniędzy przez `ksiega_operacja()` z kluczem; karta `zaklady[]` (`firmy_zaklady`) przestaje być źródłem (zastępuje ją `zaklad_lista`); `katalog.towary` czytane przez mapowanie `gosp_towar_kod` | E2, E4, E5 |
| `api/firmy_npc.php` | spółki CDEX jako firmy, statystyki liczone z ziarna, bez zapisu | bez zmian w E1–E8; w E9 statystyki „przychody” i „zakłady” z `gosp_wyceny`, jeśli spółka ma firmę gry | E9 |
| `api/gielda.php` | notowania, transakcje (`transakcje_gieldowe`, `portfele_gieldowe`), `gielda_dociagnij` w cronie | rozliczenie transakcji przez księgę (blokady 7 → 8 z 1.4); wycena z `gosp_wyceny` | E2, E9 |
| `api/bank.php` | dokument `bank` (`bank_konta`, `bank_transakcje`, `bank_odbiorcy*`, `bank_dochody`) | te same akcje na `ksiega_*`; zapisani odbiorcy zostają w dokumencie (to nie pieniądze); `bank_dochody` → `ksiega_dochody_stale` | E2 |
| `api/wydarzenia.php` | dokument `wydarzenia` (`wydarzenia_mg*`), skutki cenowe dzienne | dane przeniesione do `gosp_wydarzenia*`; plik zostaje do wysyłki HoloNetu i kanałów; `wydarzenia_wplyw()` deleguje do `gosp_wyd_*` | E3 |
| `api/ttd.php`, `api/ttd_swiat.php` | trasy, kursy, kredyt `dane.ttd.kredyt`, NPC z `kasa` w `ttd_wlasciciele` | kredyt → `ksiega_kredyty`; `kasa` → rachunki NPC; kursy w oknach; trasy do obiektów | E2, E4, E7, E10 |
| `api/publiczne.php`, `api/gospodarka.php` | PKB z tła (`publ_rynek`, `publ_pkb`) | PKB z `gosp_pkb_dzien` (tło + gracze) | E9 |
| `api/wywiad.php` | kategoria `finanse` z dokumentu `bank`, `gospodarka` z kredytu i zakładów | czyta księgę i obiekty | E2, E5 |
| Inni piszący do banku | lista z cz. 4, 1.2 (`firmy.php`, `firmy_npc.php`, `agencja.php`, `radar.php`, `ruch.php`, `zaplecze.php`, `ttd_swiat.php`) | każde wywołanie przez `ksiega_operacja()` ze stroną przeciwną | E2 |
| `api/cron.php` | kroki `dane`, `floty`, `ttd`, `wywiad`, `gielda`, `spolki`, `npc` | + `gosp` (orkiestrator do teraz w budżecie, po `ttd`) i `ksiega_archiwum` (na końcu) | E1, E2 |
| Panele graczy | `mapa_ttd.js`, `firma.js`, `bank.js`, `gielda.js` | rozdz. 27 | E2–E11 |
| Panele MG | `gm/mg.js`, `gm/wydarzenia.js` | rozdz. 28 | E1–E11 |

---

## 32. Moduły i wydajność

### 32.1. Leniwe ładowanie modułów

Dziś `api/index.php` wczytuje 43 moduły przy każdym żądaniu, a kompilacja kosztuje ok. 70 ms na 1 MB kodu (rozdz. 0). Nowe moduły Economy 2.0 to szacunkowo 400–700 KB. Dopisane do listy kosztowałyby **każde** żądanie gry (także Śledztwa, Desant, mostek) 30–50 ms.

**Decyzja:** żaden nowy plik z 1.2 nie trafia na listę `require` w `index.php`. Wczytuje się go tylko wtedy, gdy jest potrzebny.

```php
// api/index.php (mała funkcja, żeby była dostępna wszędzie)
function gosp_wymagaj(string $modul): void {
    static $dozwolone = ['gosp_rdzen'=>1, 'ksiega'=>1, 'rynek'=>1, 'zaklady'=>1, 'gosp_wydarzenia'=>1, 'gosp_polityka'=>1, 'kontrakty'=>1];
    if (!isset($dozwolone[$modul])) throw new LogicException($modul);
    require_once __DIR__ . '/' . $modul . '.php';
}

// api/index.php — przed sekwencją obsluz_*: prefiks akcji → moduł (najdłuższy pasujący prefiks)
const GOSP_AKCJE = [
    'zaklad_' => 'zaklady', 'mg_zaklad_' => 'zaklady', 'mg_udzial_' => 'zaklady',
    'rynek_' => 'rynek', 'mg_rynek' => 'rynek', 'mg_planeta_' => 'rynek', 'mg_npc_' => 'rynek', 'mg_przeplywy' => 'rynek',
    'kredyt_' => 'ksiega', 'ksiega_' => 'ksiega', 'mg_ksiega_' => 'ksiega', 'mg_kredyt_' => 'ksiega',
    'mg_zaleglosc_' => 'ksiega', 'mg_windykacja_' => 'ksiega', 'mg_skarb_' => 'ksiega', 'mg_bilans' => 'ksiega',
    'mg_wydarzenie_' => 'gosp_wydarzenia',
    'licencja_' => 'gosp_polityka', 'dotacja_' => 'gosp_polityka', 'isb_' => 'gosp_polityka',
    'mg_licencja_' => 'gosp_polityka', 'mg_clo_' => 'gosp_polityka', 'mg_kontrola' => 'gosp_polityka',
    'mg_sankcja_' => 'gosp_polityka', 'mg_dotacja_' => 'gosp_polityka', 'mg_oplaty_' => 'gosp_polityka',
    'kontrakt_' => 'kontrakty', 'przetarg_' => 'kontrakty', 'mg_kontrakt_' => 'kontrakty', 'mg_przetarg_' => 'kontrakty',
    'mg_gosp_' => 'gosp_rdzen',
];
// znaleziony moduł: gosp_wymagaj($m); ('obsluz_' . $m)($akcja, $post); — obsługa kończy żądanie przez odpowiedz()
```

Zasady:
1. **Wywołanie między modułami tylko przez `gosp_wymagaj()`**, nigdy przez `function_exists()`. Dziś `bank.php` woła `if (function_exists('ttd_rozlicz_jesli_trzeba'))`. Przy leniwym ładowaniu taki warunek po cichu pominąłby rozliczenie. Nowy kod i każde miejsce, które Economy 2.0 zmienia, używa `gosp_wymagaj('rynek'); rynek_…()`.
2. `ttd.php` (zostaje na liście) wczytuje `rynek.php` i `ksiega.php` dopiero w akcjach, które ich potrzebują, a nie na początku pliku.
3. Cron wczytuje wszystkie nowe moduły (`gosp_wymagaj` w kroku `gosp`), bo i tak rozlicza całość.
4. Krok `gosp` stoi w `$kroki` crona po `ttd`, przed `wywiad`.

**Istniejące 43 moduły** (dalszy krok, poza Economy 2.0): ten sam mechanizm da się rozciągnąć na całe API (mapa prefiksów akcji → moduł). Zysk to ok. 100 ms na żądanie, ale ryzyko jest duże: wszystkie `function_exists()` między modułami trzeba zamienić, a lokalnie nie ma PHP do testów. Propozycja: osobne zadanie po E4, z pomiarem `pomiar.sh` przed i po.

### 32.2. Koszt rozliczeń w żądaniach odczytu

Odczyt (GET) nie może czekać na długie rozliczenie ani na blokadę. Ścieżka odczytu:

```
1. swiat_pora('gosp')        — powyżej x60 najwyżej raz na 5 s realnych (ISTNIEJE); do x60 zawsze dalej
2. SELECT rozliczono_s FROM gosp_rozliczenie WHERE id = 1     — bez blokady, ok. 1 ms
3. teraz − rozliczono_s < okno_s:  nic do zapisania; stan liczony w pamięci do teraz (czyste funkcje odcinków)
4. w przeciwnym razie: BEGIN; SELECT … FROM gosp_rozliczenie WHERE id = 1 FOR UPDATE NOWAIT
     zajęte → ROLLBACK, odczyt z pamięci, w odpowiedzi pole "stan_na_s"
     wolne  → gosp_rozlicz_do(granica okna ≤ teraz, budżet 3 000 zdarzeń / 1,5 s); COMMIT
```

Polecenie (POST) dotykające rynku czeka na blokadę 0 (z `SET SESSION innodb_lock_wait_timeout = 3`), rozlicza do teraz w budżecie, a gdy zaległość jest większa niż budżet, odpowiada 503 z `ponow_za_s`. Polecenie, które nie dotyka rynku, rozlicza tylko swój obiekt (cz. 2, 8.4).

`NOWAIT` działa w MySQL 8.0 i MariaDB 10.3+, więc w obu wersjach z nagłówka `schema.sql` (P1). Na starszym serwerze odczyt czeka najwyżej 1 s (`innodb_lock_wait_timeout`) i też odpuszcza; `GET_LOCK` nie jest używany.

Szacunek kosztu: krok 2 to jedno zapytanie po kluczu głównym. Krok 3 (stan obiektu w pamięci) to kilkanaście odcinków na obiekt, poniżej 1 ms PHP. Główny koszt odczytu zostaje taki jak dziś, czyli kompilacja wczytanego kodu.

### 32.3. Zachowanie przy x3600 (i x30, x7200)

Gra właściwa płynie z czasem realnym (x1, `instancje.php`: „zegar ma tylko instancja”). Instancje mają tempo z zegara świata. MG może ustawić dowolne tempo do 100 000; zarządca czasu przełącza tylko tempa z `ZEGAR_TEMPA_ZARZADCY` = [60, 3600] (`api/instancje.php` l. 36). Autor rozważa dodatkowe tempa **x30 i x7200** (odpowiedź z 18|12|16). Mechanika nie zależy od listy temp, bo wszystko liczy się z czasu świata. Dopisanie temp dla zarządcy to zmiana tej jednej stałej na [30, 60, 3600, 7200].

| Wielkość | x1 (gra właściwa) | x30 | x60 | x3600 | x7200 |
|---|---|---|---|---|---|
| `okno_s = max(3600, tempo × 60)` (czas świata) | 3 600 s = 1 h | 3 600 s = 1 h | 3 600 s = 1 h | 216 000 s = 60 h | 432 000 s = 120 h |
| okno w czasie realnym | 1 h | 2 min | 60 s | 60 s | 60 s |
| doba świata w czasie realnym | 24 h | 48 min | 24 min | 24 s | 12 s |
| rok świata (368 dób) realnie | 368 dni | 12,3 dnia | 6,1 dnia | 2,45 h | 1,23 h |
| przebiegów rozliczenia na dobę realną (max) | 24 | 720 | 1 440 | 1 440 | 1 440 |
| wiersze `ttd_kursy` na trasę (T12 cz. 3) | ≤ 1 / h świata | ≤ 1 / h świata | ≤ 1 / h świata | ≤ 1 / 60 h świata | ≤ 1 / 120 h świata |

Przy x3600 i x7200 liczba zapisów na dobę realną jest taka sama jak przy x60, bo okno rośnie razem z tempem. Przy x30 `swiat_pora()` przepuszcza każde żądanie (próg x60), ale zapis i tak następuje najwyżej raz na okno (32.2), czyli co 2 min realne.

**Górna granica.** Przy tempie ustawionym przez MG blisko 100 000 okno wynosi ok. 69 dób świata na minutę realną, a jeden przebieg zawiera kilkadziesiąt razy więcej zdarzeń niż przy x3600. Wynik zostaje poprawny (budżet dzieli przebieg), ale polecenia rynku mogą częściej dostawać 503. Dla gospodarki zalecamy x7200 jako najwyższe tempo testowane; wyższe tylko świadomie, z obserwacją `mg_gosp_procesy`. Rośnie tylko liczba zdarzeń w oknie (kursy, granice odcinków, wydarzenia), więc rośnie koszt jednego przebiegu. Budżet 3 000 zdarzeń / 1,5 s z watermarkiem (cz. 3) dzieli długi przebieg na kilka żądań lub kroków crona bez zmiany wyniku (T3 cz. 3).

Kontrola w E4: przy x3600 i 100 trasach jedno okno (60 h świata) przy cyklu 30 h to ok. 200 kursów, przy x7200 ok. 400, czyli kilkaset zdarzeń. Mieści się w budżecie z dużym zapasem. Pomiar: `mg_gosp_procesy` pokazuje liczbę zdarzeń i czas ostatniego przebiegu.

### 32.4. Archiwizacja `ksiega_pozycje` (i rejestrów ruchu)

Szacunek przyrostu: operacje okienne są zbiorcze, czyli jedna operacja na rachunek na okno, z pozycją na rodzaj kosztu lub przychodu (ok. 6 pozycji). Przy x60 i x3600 to do 1 440 okien na dobę realną:

| Firm | Pozycji okiennych na dobę realną | Rozmiar (ok. 200 B z indeksami) |
|---|---|---|
| 10 | 86 400 | 17 MB |
| 100 | 864 000 | 170 MB |

Do tego `gosp_ruchy`, `gosp_transakcje_rynku` i `ttd_kursy` w podobnej skali. Na hostingu współdzielonym tego nie można trzymać bez końca.

**Reguła archiwizacji** (krok crona `ksiega_archiwum`, budżet 1,5 s, porcje po 2 000 operacji):
1. Archiwizuje się **całe operacje** (nagłówek i wszystkie pozycje), nigdy pojedyncze pozycje, więc Σ pozycji operacji = 0 zostaje prawdą dla tego, co zostało.
2. Wiek: operacje okienne starsze niż `max(30 dób świata, 24 h realnych)`; pozostałe (przelewy, zakupy, MG, kredyt) starsze niż `max(1 rok świata, 30 dni realnych)`.
3. Nigdy operacje nowsze niż `gosp_rozliczenie.rozliczono_s − 2 × okno_s` (klucze idempotencji muszą żyć, dopóki okno może zostać przeliczone).
4. Agregat do `ksiega_salda_okresu` (NOWE): (`rachunek_id`, `okres_od_s`, `okres_do_s`, `rodzaj`, `suma_kr`, `liczba_pozycji`), okres = `max(1 doba świata, 1 h realna)`. Przy x3600 to ok. 150 dób świata na wiersz, przy x7200 ok. 300.
5. Archiwum zapisuje się i kasuje oryginał w **jednej transakcji** na porcję; powtórka po przerwaniu nie liczy podwójnie (klucz porcji w `swiat_kroki`).
6. T1 po archiwizacji: saldo rachunku = Σ `ksiega_salda_okresu` + Σ pozostałych pozycji (+ otwarcie). Test T1 liczy obie sumy.

To samo dla `gosp_ruchy` → `gosp_ruchy_okresu` (NOWE: obiekt, strefa, towar, rodzaj, okres, suma_t) i dla `gosp_transakcje_rynku` (agregat w tej samej tabeli okresów z `planeta_id` zamiast obiektu). Stany (`gosp_stany`) są źródłem prawdy o ilości, więc archiwum ruchów służy tylko historii i T10 cz. 3.

Wyciąg gracza (`ksiega_wyciag`) pokazuje pozycje szczegółowe, a starsze jako wiersze okresów („koszty utrzymania 01|03|16–30|04|16: −1 234 567 kr”).

---

## 33. SQL i migracje

### 33.1. Numeracja i pliki

Reguły z `SQL/README.md` (ISTNIEJE): jedna numeracja dla `SQL/hololink` i `SQL/hololink_i1`; plik bez `USE`; ponowne wykonanie bezpieczne (`CREATE TABLE IF NOT EXISTS`, kolumny przez sprawdzenie `information_schema`); źródło w `api/migracje/`, z którego `narzedzia/sql/zbuduj.pl` buduje `api/schema.sql`; kopia w `SQL/` z nagłówkiem „Gdzie: …”.

Dziś ostatni zajęty plik to `SQL/hololink/087_…` (migracja `api/migracje/167_…`). Dopisek „po 093” przy 087 w spisie jest nieaktualny: autor potwierdził (18|12|16), że 087 jest zajęte, a następne numery są wolne. **N = 088** w `SQL/hololink*`, a w `api/migracje/` od **168**. Gdyby inna sesja zajęła numer przed wdrożeniem, wszystkie pliki Economy 2.0 przesuwają się o tyle samo; kolejność względna poniżej zostaje.

Każda migracja Economy 2.0 idzie **do obu baz** (`hololink`, `hololink_i1`), bo mechanika jest wspólna. Wyjątek: kolumna konta `isb` (konta są tylko w bazie `hololink`).

### 33.2. Kolejność plików

| Plik | Etap | Zawartość | Obie bazy |
|---|---|---|---|
| N+0 `gosp_fundament` | E1 | `gosp_podmioty` + wiersze techniczne (`swiat:rynek`, `swiat:tlo`, `swiat:bank`, `swiat:mg`, `swiat:gotowka`, `imperium`), `swiat_kroki`, `gosp_rozliczenie` (wiersz id = 1), `gosp_interwencje_mg`, `gosp_oplaty_slownik` z wartościami z 30.3 | tak |
| N+1 `porzadek_tabele_v2` | E1 | zdjęcie kluczy obcych i `DROP` martwych tabel v2 (35.4) | tak |
| N+2 `ksiega` (170, SQL 090) | E2 | `ksiega_rachunki`, `ksiega_operacje`, `ksiega_pozycje`, `ksiega_zaleglosci`, `ksiega_salda_okresu`, `ksiega_dochody_stale`, `ksiega_odbiorcy` | tak |
| (akcja) `mg_ksiega_otwarcie` | E2 | otwarcie sald z dokumentu `bank`, kredytów z `dane.ttd.kredyt`, kasy NPC z `ttd_wlasciciele.kasa` (cz. 4, 3.12); akcja MG, jednorazowa, idempotentna (`otw:<rachunek>`). Akcja zamiast skryptu CLI, bo autor nie ma lokalnie PHP, a odczyt dokumentów przez `wczytaj()` jest prostszy niż w SQL | uruchamiana w każdym świecie |
| N+3 `gosp_wydarzenia` | E3 | `gosp_wydarzenia`, `gosp_wydarzenia_skutki` + `INSERT … SELECT` z `wydarzenia_mg*` (tylko wiersze, których jeszcze nie ma) | tak |
| N+4 `rynek_planety` | E4 | `gosp_planety` (z kolumnami cz. 4), `gosp_rynek.planeta_id`, ROZBUDOWA `ttd_zapasy`, `ttd_chlonnosc`, `ttd_kursy`; `gosp_npc_budzety`, `gosp_npc_rezerwy`, `gosp_transakcje_rynku`, `gosp_rynek_korekty`, `gosp_kategorie`, kolumny `gosp_towary`; `towary.gosp_towar_kod`, `podmioty.gosp_rodzaj/gosp_id` | tak |
| N+5 `rynek_dane` | E4 | wypełnienie `gosp_planety` z `planety_gry`, `towary.gosp_towar_kod` z `gielda_symbol`, mapowanie `katalog_towary` → `gosp_towary.kod` | tak |
| N+6 `zaklady_obiekty` | E5 | ROZBUDOWA `gosp_obiekty`; `gosp_obiekty_uprawnienia`, `_umowy`, `_historia`, `gosp_wylanianie`, `gosp_wylanianie_planet`, `gosp_profile*`, `gosp_energia*`, `gosp_stany`, `gosp_rezerwacje`, `gosp_ruchy`, `gosp_ruchy_okresu`, `gosp_zloza`, `gosp_ograniczenia_mocy` | tak |
| N+7 `zaklady_profile_dane` | E5 | profile, poziomy i materiały (dane startowe cz. 2, 5) | tak |
| N+8 `zaklady_produkcja` | E6 | `gosp_receptury*`, `gosp_kolejka`, `gosp_budowy`, `gosp_technologie*`, `gosp_ulepszenia*`, `gosp_obiekty_ulepszenia` + receptury startowe | tak |
| N+9 `ttd_obiekty` | E7 | ROZBUDOWA `ttd_trasy`; `gosp_terminale`, `gosp_ladunki`, `gosp_zlecenia` | tak |
| N+10 `gosp_polityka` | E8 | `gosp_licencje*`, `gosp_cla`, `gosp_kontrole`, `gosp_sankcje`, `gosp_dotacje_*` | tak |
| N+11 `konta_isb` | E8 | kolumna `isb` TINYINT(1) NOT NULL DEFAULT 0 w tabeli kont | **tylko `hololink`** |
| N+12 `gosp_pkb_wyceny` | E9 | `gosp_pkb_dzien`, `gosp_wyceny` | tak |
| N+13 `ttd_npc_statki` | E10 | flota NPC w tabeli (cz. 3, krok C) + przeniesienie z `ttd_wlasciciele_statki` | tak |
| N+14 `porzadek_dokumenty` | E10 (po stabilnych E2–E7) | `DROP` tabel `bank_konta`, `bank_transakcje`, `bank_dochody`, `firmy_magazyn`, `firmy_zaklady`, `firmy_szlaki`, `katalog_towary` (po kopii, 35.2–35.3) | tak |
| N+15 `gosp_kontrakty` | E11 | `gosp_kontrakty*`, `gosp_przetargi*` | tak |

`api/schema.sql` buduje `zbuduj.pl` po dopisaniu migracji do `api/migracje/` (ISTNIEJE). Zalecenie cz. 3 (13.1) dla `SQL/README.md` wchodzi razem z N+4: migracje danych rynku nie nadpisują wierszy z aktywną korektą MG.

### 33.3. Wspólne konwencje tabel

Zgodnie z decyzjami K7 i K8:
- `podmiot_rodzaj ENUM(…)` z tą samą listą co `gosp_podmioty.rodzaj`, `podmiot_id VARCHAR(40)` (ID kont i firm to napisy, jak w części 2), `FOREIGN KEY (podmiot_rodzaj, podmiot_id) REFERENCES gosp_podmioty (rodzaj, id)`. Tabele z kluczem podmiotu: `ksiega_rachunki`, `gosp_obiekty` (posiadacz, zarządca), `gosp_obiekty_uprawnienia`, `gosp_stany` (posiadacz), `gosp_rezerwacje`, `gosp_ladunki`, `gosp_zlecenia`, `gosp_kontrakty_strony`, `gosp_przetargi_oferty`, `gosp_dotacje_salda`, `gosp_licencje`, `gosp_kontrole`, `gosp_sankcje`, `gosp_wyceny`.
- `op VARCHAR(96) CHARACTER SET ascii COLLATE ascii_bin` + `UNIQUE` w: `ksiega_operacje`, `gosp_ruchy`, `gosp_ladunki`, `gosp_transakcje_rynku`, `gosp_dotacje_wyplaty`, `gosp_kontrakty_rozliczenia`.
- Czas świata zawsze `BIGINT` sekund (`*_s`), czas realny `TIMESTAMP` (`*_utc`).
- Kwoty `BIGINT` w całych kredytach; ułamki tylko w `ksiega_liczniki` (DECIMAL).
- Tabele tekstowe w `utf8mb4` z sortowaniem podanym jawnie w `CREATE TABLE` (uwaga z `polaczenie.php` l. 63 o błędzie #1267 przy domyślnym sortowaniu MySQL 8).

### 33.4. Wycofanie

| Etap | Wycofanie |
|---|---|
| E1 | `DROP` nowych tabel w odwrotnej kolejności; tabel v2 nie da się przywrócić, ale nie miały kodu |
| E2 | dokument `bank` zostaje tylko do odczytu do końca E4; powrót = przełączenie `bank_*` na dokument (klucz `ksiega_wl` = 0 w `gosp_oplaty_slownik`); operacje z okresu po wdrożeniu przepadają (prealfa) |
| E3 | `wydarzenia_mg*` nietknięte do E10; powrót = `wydarzenia_wplyw()` na starą ścieżkę |
| E4 | kolumny ROZBUDOWY mają wartości domyślne dające zachowanie jak dziś (cz. 3, R17); powrót do `handel.php` możliwy do E10 (pliku nie usuwa się z repo przed N+14) |
| E5–E7 | obiekty graczy i ładunki są nowe; wycofanie = sprzedaż obiektów graczy do NPC po cenie odkupu (akcja MG) i `DROP`; trasy z kolumnami obiektu wracają do trybu `handel` |
| E8, E9, E11 | nowe tabele bez wpływu na stare dane; `DROP` |
| N+14 | nieodwracalne; przed wykonaniem kopia tabel `bank_*`, `firmy_magazyn`, `firmy_zaklady`, `firmy_szlaki`, `katalog_towary` (eksport z panelu hostingu) |

---

## 34. API i integralność danych

### 34.1. Transakcje

Każde polecenie to jedna transakcja SQL: `BEGIN` → blokady w kolejności 1.4 → sprawdzenia pod blokadą → zapisy → wpis do rejestru (operacja księgi, ruch, `gosp_interwencje_mg`) → `COMMIT` → `zmien()` dokumentów JSON. Błąd w środku = `ROLLBACK`, a dokumenty nie są ruszane.

### 34.2. Współbieżność

- Sprawdzenie środków, towaru i miejsca zawsze pod `FOR UPDATE` wiersza, którego dotyczy (rachunek, stan, obiekt). Nigdy „odczyt → decyzja → zapis” bez blokady.
- Obiekt ma `wersja` (cz. 2): polecenie z formularza wysyła wersję, którą gracz widział; inna wersja pod blokadą → 409 i świeży stan obiektu w odpowiedzi.
- Rozliczenie obiektu przez optymistyczne `UPDATE … WHERE rozliczono_s = ?` (cz. 2, 8.4): drugi równoległy przebieg dostaje 0 wierszy i kończy bez zmian.
- Rozliczenie świata pod blokadą 0 i watermarkiem (cz. 3, 6.3).

### 34.3. Identyfikatory operacji i idempotencja

| Źródło | Klucz `op` | Uwagi |
|---|---|---|
| polecenie gracza z `klucz` | `<prefiks>:<konto>:<klucz>` (np. `prz:42:a7f3…`) | powtórka → odpowiedź z pierwszego wykonania (`"powtorka": true`), bez zmian |
| polecenie bez `klucz` (stary front) | `<prefiks>:<konto>:<losowe>` | bez ochrony przed podwójnym kliknięciem; front dostaje `klucz` w etapie, w którym zmienia się jego ekran |
| rozliczenie okna | `ok:<rachunek>:<okno_s>`, `trasa:<id>:<cykl>:<noga>` | deterministyczne: przeliczenie tego samego okna daje te same klucze |
| NPC | `npc:<symbol>:<doba>` | T14 cz. 4 |
| MG | `mg:<interwencja_id>` | |
| otwarcie | `otw:<rachunek>` | jednorazowe |

Odpowiedź z pierwszego wykonania: `ksiega_operacje` przechowuje krótki `wynik` JSON (id operacji, saldo po). Dla ruchów towaru wynik czyta się z `gosp_ruchy` po `op`.

### 34.4. Rejestr zdarzeń, historia, naprawa niespójności

- Historia finansowa: `ksiega_operacje` + `ksiega_pozycje` (+ archiwum 32.4). Historia towaru: `gosp_ruchy`. Historia obiektu: `gosp_obiekty_historia`. Działania MG: `gosp_interwencje_mg`.
- **Test spójności T1** (Σ sald = 0, Σ pozycji operacji = 0, saldo = Σ pozycji) uruchamiany w `mg_gosp_procesy` na żądanie i w cronie raz na dobę realną (w kroku `ksiega_archiwum`, przed archiwizacją). Wynik zapisany w `swiat_kroki` (`t1:<data>`).
- **Naprawa:** niespójność nie jest naprawiana automatycznie. MG widzi listę rachunków z różnicą i robi `mg_ksiega_korekta` (operacja z `swiat:mg` po drugiej stronie, z powodem w dzienniku). Saldo rachunku (`ksiega_rachunki.saldo`) da się przeliczyć z pozycji akcją `mg_ksiega_przelicz`, tylko gdy T1 wykazał różnicę; wynik idzie do dziennika.
- Bilans towaru (T10 cz. 3) raz na dobę realną w cronie; różnica → wpis w `mg_gosp_procesy`, bez korekty automatycznej.

### 34.5. Co zostaje w dokumentach JSON

Zasada z zadania: nie przenosić bez konkretnej korzyści.

| Dane | Gdzie | Dlaczego |
|---|---|---|
| konta, postacie | dokumenty | gospodarka ich nie zmienia (poza flagą `isb`) |
| firma: nazwa, profil, członkowie, flota opisowa, budynki, załoga | dokument `firmy` | zmienia je gracz rzadko, bez współbieżności pieniędzy |
| świat transportu (`ttd_swiat`: stocznie, właściciele NPC bez `kasa`) | dokument `ttd_swiat` | do E10, potem flota NPC w tabeli |
| zapisani odbiorcy przelewów | dokument `bank` (`bank_odbiorcy*`) | książka adresowa, nie pieniądze |
| pieniądze, towary, obiekty, ładunki, kontrakty | tabele | współbieżność, idempotencja, sumy kontrolne |

### 34.6. Przykładowe żądania i odpowiedzi

**Sprzedaż loco z kopalni** (`rynek_sprzedaj`, POST):

```json
{"obiekt_id": 9123, "towar": "ruda_zelaza", "ilosc_t": 1200, "cena_min_kr_t": 38.5, "wersja": 56, "klucz": "c1f0a9e2b7d84b13"}
```
```json
{"ok": true, "op": "rs:42:c1f0a9e2b7d84b13", "sprzedano_t": 1200, "cena_kr_t": 39.42, "wartosc_kr": 47304,
 "oplaty": {"portowa_kr": 946}, "saldo_kr": 1203458, "stan_t": 3480, "wersja": 57}
```
Błędy: 422 `{"blad": "Cena spadła poniżej minimum.", "powod": "limit", "cena_kr_t": 37.9}`; 409 przy innej `wersja`; 503 przy zaległości rynku.

**Zakup obiektu** (`zaklad_kup`, POST):

```json
{"wylonienie": "talay:ruda_zelaza:17", "firma_id": "f12", "cena_max_kr": 2600000, "klucz": "88d1e0a4c2f94b57"}
```
```json
{"ok": true, "obiekt_id": 9123, "cena_kr": 2540000, "z_kredytu_kr": 1340000, "op": "zk:42:88d1e0a4c2f94b57"}
```
Błędy: 409 `{"blad": "Obiekt kupił już ktoś inny."}` (B19 cz. 2); 422 `powod: "srodki"`; 403 przy przekroczeniu `udzial_max`.

**Korekta rynku przez MG** (`mg_rynek_korekta`, POST):

```json
{"planeta_id": 311, "towar": "zywnosc", "popyt_mnoznik": 1.6, "od_s": 1234560000, "do_s": 1235424000, "powod": "Głód po blokadzie"}
```
```json
{"ok": true, "korekta_id": 77, "interwencja_id": 1204}
```

---

## 35. Zgodność wstecz i migracja porządkowa

### 35.1. Istniejące dane

| Dane | Po wdrożeniu |
|---|---|
| Firmy (`firmy_graczy`) | zostają; każda dostaje wiersz `gosp_podmioty` (`firma`, id) leniwie przy pierwszym poleceniu (B17 cz. 2) i rachunek w księdze przy otwarciu sald |
| Obiekty tła (`gosp_obiekty`) | `tryb = 'tlo'`, silnik ich nie rozlicza (B16 cz. 2); kolumny ROZBUDOWY z wartościami domyślnymi |
| Konta bankowe (`bank_konta`) | otwarcie sald (cz. 4, 3.12), wariant A: salda dodatnie jako `otw:<rachunek>`; numery kont bez zmian |
| Magazyny firm (`firmy_magazyn`) | **przechodzą** do `gosp_stany` (odpowiedź autora na P2: towar nie znika z mocy migracji, tylko psuje się zgodnie z terminem przydatności, K15). Każdy wpis (`towar`, `ilosc`, `planeta`) staje się stanem w obiekcie portu tej planety (tło, strefa składowa) z posiadaczem = firma *[założenie]*; termin przydatności liczony od chwili migracji (`waznosc_s = teraz + termin towaru`). Towar bez odpowiednika w `gosp_towary` trafia do raportu MG. Przenosi go jednorazowa akcja MG `mg_gosp_magazyny_przenies` (E5, gdy istnieją `gosp_stany`; idempotentna, klucz `mag:<firma>:<wpis>`); do tego czasu `firma_operacja` zachowuje tylko operację „sprzedaj” |
| Statki (`ttd_statki`), trasy (`ttd_trasy`) | zostają; trasy rynek ↔ rynek działają jak dziś (R17 cz. 3) |
| Towary (`gosp_towary`, `katalog_towary`) | `gosp_towary` jedynym katalogiem; `katalog_towary` mapowany na `gosp_towary.kod` (N+5); wpisy bez odpowiednika trafiają do raportu w `mg_gosp_procesy`, MG decyduje |
| Wydarzenia (`wydarzenia_mg*`) | skopiowane do `gosp_wydarzenia*` (N+3); te same mnożniki CDEX (T12 cz. 4) |
| Giełda (`podmioty`, `instrumenty`, `portfele_gieldowe`, `transakcje_gieldowe`) | bez zmian danych; nowe kolumny odnośników |
| Kredyty (`dane.ttd.kredyt`) | klucz spoza specu dokumentu, więc leży w `dane_reszta` (ścieżka–typ–wartość, `api/dane_sql.php`); przeniesiony do `ksiega_kredyty.wykorzystano` przy otwarciu, potem usunięty przez `zmien('firmy')` |
| Kasa NPC (`ttd_wlasciciele.kasa`) | saldo otwarcia rachunku NPC z `swiat:mg` (jawne w bilansie emisji), potem pole ignorowane i usunięte w N+13 |

**Obiekty bez pełnych parametrów** (wymóg zadania, rozdz. 35): obiekt tła bez profilu zostaje `tryb = 'tlo'` i nie jest na sprzedaż. Wyłonienie (cz. 2, 4.5) tworzy obiekt tylko dla profili z kompletem danych (`gosp_profile` z poziomem 1 i materiałami). Planeta bez wiersza `gosp_planety` dostaje go z wartościami domyślnymi przy pierwszym odczycie (cz. 3, 3.2), a `mg_gosp_procesy` pokazuje listę planet na wartościach domyślnych.

### 35.2. Dokument `bank`

1. E2: `mg_ksiega_otwarcie` przenosi salda i kredyty. Od tej chwili `bank_*` pisze tylko do księgi. Dokument `bank` jest tylko do odczytu (stary wyciąg widoczny jako „historia sprzed 2.0”).
2. Do końca E4 możliwy powrót (33.4).
3. N+14: kopia, potem `DROP` tabel `bank_konta`, `bank_transakcje`, `bank_dochody`; spec `bank` w `dane_sql_specy.php` zostaje tylko z `odbiorcy`. Historii nie przenosimy (ustalenie autora).

### 35.3. `handel.php`, `katalog.towary`, `firmy…magazyn`, `zaklady[]`

| Element | Krok | Dane |
|---|---|---|
| `api/handel.php` | E4: usunięty z listy `index.php`; `firma_operacja` → 410 dla operacji handlu, poza „sprzedaj” do przeniesienia magazynów w E5 (35.1); plik usunięty z repo razem z N+14 | nic do przeniesienia |
| `katalog.towary` (`katalog_towary`) | E4: mapowanie (N+5), `firmy.php` i `gielda_towary_z_katalogu()` czytają `gosp_towary`; N+14: `DROP` i usunięcie `towary` ze specu `katalog` | `id` katalogu → `gosp_towary.kod`, zachowane w `towary.gosp_towar_kod` |
| `firmy…dane.magazyn[]` (`firmy_magazyn`) | E4: tylko „sprzedaj”; E5: przeniesienie do `gosp_stany` w porcie planety; N+14 `DROP` | towar zachowany, dalej psuje się według terminu przydatności (35.1, K15) |
| `firmy…dane.zaklady[]` (`firmy_zaklady`) | E5: karta Firma czyta `zaklad_lista`; N+14 `DROP` | wpisy opisowe (id, nazwa, typ) bez parametrów ekonomicznych; MG może je odtworzyć jako obiekty gry (`mg_zaklad_*`), jeśli coś znaczą w fabule |
| `firmy…dane.szlaki[]` (`firmy_szlaki`) | jak `magazyn` | szlaki `handel.php` |

### 35.4. Martwe tabele v2 (N+1)

Lista z cz. 2 i 4: `rachunki`, `ksiegowania`, `ksiegowania_pozycje`, `przelewy`, `dochody_stale`, `kredyty`, `wyplaty`, `portfele`, `inspekcje`, `inspekcje_znaleziska`, `wydarzenia`, `wydarzenia_skutki_cen`, `firmy_bilans`, `magazyny`, `magazyn_partie`.

Rozszerzona przez autora (odpowiedź na P4, 18|12|16) o 8 tabel, które mają klucze obce do tabel z listy i same są nieużywane: `odbiorcy_stali`, `rachunki_waluty`, `wymiany_walut`, `obiegi_automatow`, `podroze`, `misje_zmiany_magazynow`, `kanaly_wiadomosci`, `holonet_komunikaty`.

Sprawdzone w repo: żadnej z 23 tabel nie używa żaden plik `.php`, `.js`, `.pl` ani `.sh` (poza `OLD/` i `archiwum/`), a w `api/schema.sql` żadna inna tabela nie ma klucza obcego do 8 dopisanych. Opierają się na nich tylko dwa widoki kontrolne (`v_ksiegowania_niezbilansowane`, `v_rozjazd_sald`), które migracja usuwa najpierw. Nie ma w nich danych gry do zachowania.

Klucze obce z tabel, które zostają; trzeba je zdjąć przed `DROP`:

| Tabela | Klucz obcy do | Stan tabeli w kodzie | Działanie |
|---|---|---|---|
| `transakcje_gieldowe` | `ksiegowania` (`ksiegowanie_id`, NULL) | **żywa** (`gielda.php` l. 325, 795; kolumny nie wypełnia) | zdjąć FK, kolumnę zostawić (NULL) |
| `zuzycie_zasobow_pozycje` | `magazyn_partie` (`magazyn_partia_id`) | nieużywana, ale spoza listy do usunięcia | zdjąć FK, kolumnę zostawić |

Nazwę klucza obcego nadaje serwer (`<tabela>_ibfk_N`), więc migracja szuka jej w `information_schema.KEY_COLUMN_USAGE` (każdy klucz wskazujący na tabelę z listy) i zdejmuje przez `PREPARE`/`EXECUTE`. Potem `DROP TABLE IF EXISTS`, dzieci przed rodzicami:
1. `odbiorcy_stali`, `rachunki_waluty`, `wymiany_walut`, `obiegi_automatow`, `podroze`, `misje_zmiany_magazynow`, `kanaly_wiadomosci`, `holonet_komunikaty`;
2. `inspekcje_znaleziska`, `magazyn_partie`, `ksiegowania_pozycje`, `przelewy`, `dochody_stale`, `kredyty`, `wyplaty`, `wydarzenia_skutki_cen`;
3. `inspekcje`, `magazyny`, `ksiegowania`, `rachunki`, `portfele`, `wydarzenia`, `firmy_bilans`.

Ponowne wykonanie nic nie robi. Uwaga: dokument JSON `wydarzenia` (tabele `wydarzenia_mg*`) to coś innego niż martwa tabela v2 `wydarzenia` i nie jest ruszany.

---

## 36. Etapy wdrożenia

Każdy etap kończy się grywalnym stanem: gra działa, a nowa funkcja jest albo dostępna w całości, albo niewidoczna. Kolejność od fundamentów; kontrakty, przetargi i konsorcja na końcu.

Odwzorowanie na 13 etapów z zadania (rozdz. 36): 1 → E1 + E4 (katalog), 2 → E5, 3 → E5, 4 → E5 + E6, 5 → E2 + E5, 6 → E7, 7 → E4, 8 → E4 + E10, 9 → E11, 10 → E8, 11 → E9, 12 → E9, 13 → w każdym etapie jego część UX.

| Etap | Zależy od | Pliki | SQL | Endpointy | Gotowe, gdy | Testy | Ryzyko | Wycofanie |
|---|---|---|---|---|---|---|---|---|
| **E0 Pomiar i szkielet** | — | `api/index.php` (`gosp_wymagaj`, mapa `GOSP_AKCJE`), `api/gosp_rdzen.php` (pusty orkiestrator) | — | `mg_gosp_procesy` (wersja serwera, test `CHECK`) | `pomiar.sh` bez wzrostu czasu żądania (±5 ms); `mg_gosp_procesy` pokazuje wersję i wynik `CHECK` w obu światach | S1 | niskie | usunięcie mapy |
| **E1 Fundamenty** | E0 | `gosp_rdzen.php`, `cron.php` (krok `gosp`), `ttd.php` (rozliczenie bez crona), `gm/gospodarka.js` (Procesy, Dziennik) | N+0 = 088 (migracja 168), N+1 = 089 (migracja 169) | `mg_gosp_dziennik`, `mg_gosp_rozlicz` | podmioty zakładane leniwie; watermark rośnie z cronem i bez niego; dziennik MG działa | B3, B17 cz. 2; R4, R14 cz. 3; S33 | niskie; N+1 nieodwracalne (tabele bez kodu) | 33.4 |
| **E2 Księga (F1)** | E1 | `ksiega.php`, `bank.php`, `firmy.php`, `firmy_npc.php`, `agencja.php`, `radar.php`, `ruch.php`, `zaplecze.php`, `ttd.php` (kredyt), `ttd_swiat.php` (kasa), `gielda.php`, `wywiad.php`, `bank.js` | N+2 | `bank*` (ROZBUDOWA), `kredyt_*`, `ksiega_wyciag`, `mg_ksiega_*`, `mg_bilans`, `mg_ksiega_otwarcie` | wszyscy piszący do banku idą przez księgę; T1 zielony w obu światach przez 7 dni realnych | T1–T4, T13, T14 cz. 4; S23, S24 | **wysokie**: wiele miejsc pisze do banku | klucz `ksiega_wl` (33.4) |
| **E3 Wydarzenia (F3)** | E1 | `gosp_wydarzenia.php`, `wydarzenia.php`, `gm/wydarzenia.js` | N+3 | `mg_wydarzenie_*` | mnożniki CDEX w dniu notowania identyczne jak przed migracją | T12 cz. 4 | niskie | stara ścieżka |
| **E4 Rynek planetarny** | E2, E3 | `rynek.php`, `ttd.php`, `ttd_swiat.php`, `publiczne.php`, `firmy.php` (bez handlu), `index.php` (bez `handel.php`), `mapa_ttd.js` (karta planety), `gm/mg.js` (Rynek, NPC) | N+4, N+5 | `rynek_*`, `mg_rynek*`, `mg_planeta_zapisz`, `mg_npc_budzet`, `mg_przeplywy` | wszystkie ceny z `rynek_kwotuj`; trasy graczy działają jak dziś (R17); `handel.php` wyłączony; T1 i T10 zielone | T1–T9, T11, T12 cz. 3; R1–R5, R9–R11, R13, R14, R17; S12, S13, S17, S19, S25 | średnie: zmiana cen odczuwalna dla graczy | kolumny domyślne; `handel.php` w repo do N+14 |
| **E5 Obiekty, magazyny, wydobycie, koszty (F2)** | E4 | `zaklady.php`, `ksiega.php` (koszty, windykacja), `ttd.php` (koszty floty na odcinkach), `firma/*.js`, widok telefonu, `gm/mg.js` (Firmy i obiekty) | N+6, N+7 | `zaklad_*` (bez kolejki), `mg_zaklad_*`, `mg_udzial_nadpisz`, `mg_windykacja_*`, `mg_zaleglosc_*`, `mg_kredyt_limit` | gracz kupuje kopalnię lub elektrownię, sprzedaje loco, płaci koszty; przy braku paliwa prąd gaśnie w kolejności cywile → przemysł → szpitale → Imperium; wyczerpana kopalnia ma następcę w tle; brak środków → kredyt → zaległość → `moc_limit` | T1–T3, T6–T15 cz. 2; B1–B8, B10–B13, B15–B23, B25–B27; T5–T7 cz. 4; S2, S3, S16, S20, S26–S28, S31, S35, S36 | **wysokie**: nowa pętla ekonomiczna; obiekt bez kosztów byłby nadużyciem, dlatego koszty wchodzą razem z obiektami | sprzedaż obiektów do NPC (akcja MG), `DROP` |
| **E6 Przetwórstwo i budowy** | E5 | `zaklady.php` (receptury, kolejka, budowy, technologie) | N+8 | `zaklad_kolejka_*`, `zaklad_receptura`, `zaklad_budowa_*`, `zaklad_ulepsz` | huta przerabia rudę z magazynu na wyroby; budowa nowego obiektu od zera | T4, T5 cz. 2; B9, B14, B24; S4, S5 | średnie | wyłączenie akcji, `DROP` |
| **E7 Transport do obiektów** | E5 | `ttd.php`, `mapa_ttd.js` (projektant, Logistyka) | N+9 | `ttd_*` ROZBUDOWA, `ttd_zlecenie_*`, `mg_ladunek` | trasa kopalnia → huta → rynek z ładunkami w drodze, stratą i dostawą częściową; fracht dla innej firmy | T10, T13–T15 cz. 3; R6–R8, R12, R15, R16, R18, R19; S6–S9 | średnie | trasy wracają do trybu `handel` |
| **E8 Polityka: licencje, cła, ISB, dotacje (F4 bez kontraktów)** | E5 (E7 dla dotacji transportowych) | `gosp_polityka.php`, `index.php` (`isb` w `mg_uzytkownik_zapisz`), `dane_sql_specy.php`, `gm/mg.js` (Subwencje) | N+10, N+11 | `licencja_*`, `dotacja_*`, `isb_*`, `mg_licencja_*`, `mg_clo_*`, `mg_kontrola`, `mg_sankcja_*`, `mg_dotacja_*`, `mg_oplaty_ustaw` | program dotacji wypłaca raz na ładunek; konto ISB zakłada kontrolę; MG blokuje planetę | T8 cz. 4; S15 | średnie | `DROP` |
| **E9 PKB i CDEX (F5)** | E5, E7 | `gospodarka.php`, `publiczne.php`, `gielda.php`, `firmy_npc.php`, `mapa_ttd.js` (Gospodarka), `gielda.js` | N+12 | `gosp_planeta` ROZBUDOWA | PKB planety zawiera graczy; wycena spółki reaguje na wyniki firmy, najwyżej ±10% z PKB | T10, T11 cz. 4; S14, S29, S30 | niskie | stara funkcja PKB |
| **E10 Flota NPC w tabeli i porządek** | E4 (+ stabilne E2–E7) | `ttd_swiat.php`, `dane_sql_specy.php` | N+13, N+14 | — | NPC na osi czasu (krok C cz. 3); dokumenty wygaszone | T14 cz. 4, R2 cz. 3 | średnie; N+14 nieodwracalne | kopia przed N+14 |
| **E11 Kontrakty, przetargi, konsorcja** | E7, E8 | `kontrakty.php`, `mapa_ttd.js` (Kontrakty) | N+15 | `kontrakt_*`, `przetarg_*`, `mg_kontrakt_rozstrzygnij` | kontrakt dostawy rozliczany z ruchu towaru; kara z kaucji; przetarg z ofertami | T9 cz. 4; S10, S11, S21, S22 | średnie | `DROP` |

Kryterium wspólne dla każdego etapu: T1 (księga) i T10 cz. 3 (bilans towaru) zielone w `mg_gosp_procesy` przez 3 dni realne w i1, zanim etap wejdzie do gry właściwej. Najpierw i1, bo szybkie tempo pokazuje problemy w godzinach.

---

### 36.2. E2 w kodzie: co wyszło inaczej niż w projekcie (18|12|16)

Kod: `api/ksiega.php`, `api/bank.php` (fasada), migracja 170 = SQL 090. Nic z tego nie było uruchomione na PHP ani MySQL.

- **Jedna fasada.** Wszyscy piszący wołają `bank_zmien()` i dawne `bank_obciaz` / `bank_uznaj` / `bank_przelej`; o księdze decyduje `ksiega_wl` (`bank_ksiega()`). Osobnej funkcji `ksiega_operacja()` nie ma, jest `ksiega_ksieguj()`.
- **Powrót do dawnego banku:** `UPDATE gosp_oplaty_slownik SET wartosc = 0 WHERE klucz = 'ksiega_wl'`. Operacje zrobione w księdze nie wracają do dokumentu. Ponowne otwarcie księguje różnicę między dokumentem a rachunkami.
- **Kredyt to kolumny `ksiega_rachunki`**, nie osobna tabela: zmienia się zawsze razem z saldem i pod tą samą blokadą. Tu też leżą naliczone odsetki z ułamkiem. `dane.ttd.kredyt` zostaje w dokumencie firmy nietknięty i po otwarciu nikt go nie czyta.
- **Akcja `ttd_kredyt` zostaje**, `kredyt_*` nie powstały. `mg_bilans` to część `mg_ksiega_stan`.
- **Bez `ksiega_bilans_dnia`:** jeden wiersz na dobę i rodzaj byłby zmieniany przez każdą operację, czyli wszyscy czekaliby na tę samą blokadę. Bilans liczy `GROUP BY` po pozycjach pięciu rachunków świata.
- **Bez `ksiega_blokady` i `ksiega_liczniki`:** nic w E2 ich nie używa. Powstaną w etapie, który ich potrzebuje.
- **Okno operacji zbiorczych** to max(1 h świata, tempo × 600 s), tak gęsto jak dawne scalanie wpisów (10 minut realnych), a nie tempo × 60. Przelewy za fracht są osobne do tempa x600, powyżej idą zbiorczo.
- **NPC:** `kasa` w dokumencie floty świata pozostaje polem roboczym; raz na dobę świata (najczęściej co 10 minut realnych) jedna operacja `npc:<okno>` wyrównuje rachunki do kasy, ze stroną przeciwną `swiat:tlo`. Rozbicia na rynki jeszcze nie ma (E10). Działa pułap kasy 60 dobowych dochodów.
- **Zaległości** tylko powstają i spłacają się z wpływów. Odsetki karne, windykacja i skarb Imperium to E5.
- **Stali odbiorcy** przeszli do tabeli, żeby dokument `bank` po otwarciu był już tylko archiwum.
- **Archiwum:** operacje zbiorcze po 90 dobach świata (wykres finansów sięga 12 tygodni) i dobie realnej, reszta po 368 dobach i 30 dniach realnych.

### 36.3. E3 w kodzie: co wyszło inaczej niż w projekcie (18|12|16)

Kod: `api/gosp_wydarzenia.php`, `api/wydarzenia.php`, `gm/wydarzenia.js`. **Bez SQL.** Nic z tego nie było uruchomione na PHP ani MySQL.

- **Nie ma tabel `gosp_wydarzenia*` ani pliku N+3.** Wydarzenia MG już leżą w tabelach relacyjnych (`wydarzenia_mg`, `wydarzenia_mg_skutki`), a nowy skutek `gospodarka` mieści się w ich kolumnach: `rodzaj` = co się zmienia, `cel` = kod towaru, `zmiana`, `narastanie`. Drugi zapis tych samych wydarzeń trzeba by uzgadniać z CDEX. Mnożniki CDEX są identyczne jak przedtem, bo `wydarzenia_wplyw()` się nie zmieniło.
- **Dokładność to doba świata**, tak jak w cenach CDEX (rampa narastania po dniach). Silnik pyta o mnożniki na początku każdego odcinka, więc `gosp_wyd_chwile()` nie jest potrzebne.
- `G_wydarzenia` i `W_wyd` to jedna funkcja `gosp_wyd_mnozniki(planeta, t, towar, kategoria)`, która zwraca wszystkie mnożniki naraz.
- **Losowe wydarzenia** (strajk, awaria sieci, ożywienie, katastrofa, przerwane dostawy paliwa) są czystą funkcją planety i tygodnia, bez zapisu. MG odwołuje je wyłączonym wydarzeniem o tym samym identyfikatorze (`los-…`). Działają od E4 (SQL 091); wyłącznik `wyd_losowe`.
- Skutki `czas_podrozy`, `ryzyko`, `clo`, `oplaty_portowe` czekają na etapy, które mają je gdzie zastosować (E7, E8). `moc_limit` i zamknięcie rynku to ustawienia MG z E4 i E5.


### 36.4. E4 w kodzie: co wyszło inaczej niż w projekcie (18|12|16)

Kod: `api/rynek.php`, zmiany w `api/ttd.php`, `api/ttd_swiat.php`, `api/publiczne.php`, `gm/gospodarka_rynek.js`, `js/aplikacje/rynek_planety.js`, migracja 171 = SQL 091. Nic z tego nie było uruchomione na PHP ani MySQL.

- **Jedna cena dla wszystkich** to dalej `ttd_rynek()` + `ttd_cena()`. Wydarzenia i korekty MG wchodzą do środka tej funkcji, więc widzą je transport graczy, NPC, dane publiczne i zakłady. Bez wydarzeń i korekt ceny są identyczne jak przed etapem; przed importem SQL 091 też.
- **Stan rynku w osobnej tabeli `gosp_rynek_stan`**, a nie w kolumnach `ttd_zapasy`: tę tabelę pisze też transport i dawne pliki na serwerze nie potknęłyby się o nowe kolumny.
- **Chłonność** ma wyższe udziały niż w części 3: 0,03 / 0,06 / 0,15 obrotu na dobę (eksporter / równowaga / importer) zamiast 0,005 / 0,03 / 0,10, a najmniej tyle, ile jest warte 100 000 kr. Powód: do etapu E7 zakłady sprzedają tylko na miejscu, więc przy 0,005 kopalnia u eksportera nie miałaby komu sprzedać urobku. Po E7 można je obniżyć w `gosp_oplaty_slownik`.
- **Trasy graczy działają jak dziś**: prowizja (0,1 marży) i chłonność dotyczą tylko zakładów sprzedających na miejscu.
- **Krok A** (kurs starszy od wiersza zapasu nie cofa jego czasu) jest w `ttd_zapas_zmien()` i `ttd_npc_zapas()`. Krok B (kopiec zdarzeń) czeka na E7.
- **NPC ostatniej szansy**: budżet i liczniki leżą w `gosp_planety`, dobowe limity w `gosp_rynek_stan`. Sytuacja `blokada` zamyka rynek na miejscu.
- **`handel.php` zostaje wczytywany**, ale po SQL 091 nie przyjmuje nowych kursów. Trwające kursy i automaty dojeżdżają, a zakładki Szlaki i Magazyn znikają, gdy są puste. Wyłączenie od razu zabrałoby graczom towar w drodze.

### 36.5. E5 w kodzie: co wyszło inaczej niż w projekcie (18|12|16)

Kod: `api/zaklady_silnik.php` (rozliczanie), `api/zaklady.php` (akcje), `js/aplikacje/zaklady.js` (ekrany dla mapy i aplikacji Firma), `gm/gospodarka_zaklady.js`, migracja 172 = SQL 092. Nic z tego nie było uruchomione na PHP ani MySQL.

- **Huty, fabryki i rafinerie weszły już w E5**, z jedną stałą recepturą. Gracz kupuje kopalnię i hutę od razu; E6 dokłada kolejkę, zmianę receptury, budowę i ulepszenia.
- **Założenie do pytania O2**: zakład należy zawsze do firmy. Kupuje i steruje właściciel albo menedżer. Konto osobiste nie ma zakładów.
- **Krok czasu zamiast kopca zdarzeń**: odcinek dzieli się na kroki siatki (co 6 h świata, przy zaległościach rzadziej, najwyżej 60 na przebieg). Złoże liczy się w kroku dokładnie, magazyn i rynek na granicach kroków. Zapis do bazy jest jeden na przebieg.
- **Magazyn należy do zakładu** (`gosp_stany`: surowce i wyroby osobno). Bez rezerwacji, partii i terminów przydatności. Zakłady jednej firmy na tej samej planecie podają sobie surowce same, bez opłat; między planetami towar ruszy w E7.
- **Cena** = 120 dób dochodu liczonego od 85% produkcji (`zaklad_zbyt`), najmniej koszt budowy. Opłatę wydobywczą i surowce odejmuje się tak samo. Kopalnia odkupiona przez NPC z resztą złoża na mniej niż 120 dób jest tańsza o brakujące doby.
- **Wielkość obiektu** (1 = typowy) zmienia proporcjonalnie produkcję, cenę, załogę, konserwację i pobór prądu. Dzięki małym obiektom pierwszy zakup mieści się w kredycie nowej firmy.
- **Zakup podnosi limit kredytu** o połowę ceny odkupu jeszcze przed zapłatą, więc zakład częściowo zabezpiecza sam siebie.
- **Na zapas surowców** automat wydaje najwyżej połowę środków firmy; na bieżącą pracę tyle, ile trzeba.
- **O7**: pokolenia złóż i wahania wydobycia tła liczy `zak_mnoznik_tla()`, wołana z `rynek_mnozniki()`. **O8**: kolejność przydziału prądu jest w `zak_energia_krok()`.
- **Windykacja** po 3, 10 i 30 dobach świata jak w części 4, ale zajęcie dopiero, gdy zakłady stoją z powodu długu co najmniej 24 h czasu realnego.
- **Odłożone**: magazyny i terminale jako osobne obiekty (E7), zatrudnianie postaci, uprawnienia szczegółowe, sprzedaż zakładu innemu graczowi (E8).

### 36.6. E6 w kodzie: co wyszło inaczej niż w projekcie (18|12|16)

Kod: te same pliki co w 36.5, migracja 173 = SQL 093. Nic z tego nie było uruchomione na PHP ani MySQL. Przed importem 093 zakłady pracują jak w E5, a karta nie pokazuje budowy, ulepszeń ani kolejki.

- **Kolejka** ma do 10 pozycji: receptura i ilość albo „bez końca”. Zapisuje się ją w całości (`zaklad_kolejka`), więc nie ma osobnych akcji dodawania i przesuwania. Pusta albo skończona kolejka oznacza recepturę własną zakładu, bez końca. Pozycja bez surowca wstrzymuje następne.
- **Budowa, poziom i ulepszenie** to jeden mechanizm (`gosp_budowy`), najwyżej jeden na zakład. 60% kosztu płaci się od razu, reszta to materiały w tonach liczonych po cenach bazowych. Zakład kupuje je sam na rynku i od NPC, potem biegnie czas prac. Przebudowa nie zatrzymuje produkcji.
- **Budowa od zera** kosztuje 1,25 ceny takiego samego zakładu z rynku. Zakład nie odejmuje nic od tła, więc dokłada towar na rynek. Kopalnię można zbudować tylko tam, gdzie surowiec już się wydobywa; złoże starcza na 6 lat. Do limitu udziału właściciela taki zakład liczy się jak kupiony.
- **Anulowanie** jest możliwe, dopóki zakład zbiera materiały: wraca 80% gotówki. Materiały z przebudowy trafiają do magazynu, z niedokończonej budowy przepadają.
- **Ulepszenia**: pięć, w tabeli `gosp_ulepszenia`. Zostają w zakładzie po sprzedaży NPC i liczą się do jego ceny. **Technologie** nadaje i odbiera MG; badań w grze nie ma.

### 36.7. Kontrakty Imperialne (20|12|16)

Kod: `api/kontrakty.php`, `js/aplikacje/kontrakty.js`, `gm/gospodarka_kontrakty.js`, rozliczenie w `ttd_rozlicz()`, migracje 180 i 181 = SQL 102 i 103. Nic z tego nie było uruchomione na PHP ani MySQL. Bez importu 102 transport działa jak dotąd, a zakładka pisze, że kontrakty nie ruszyły.

- **Po co**: gdy gracze nasycą rynek planety ze stocznią, Imperium zleca budowę okrętu. Towar oddany na kontrakt nie trafia na rynek, więc nie zbija ceny i nie liczy się do metalu stoczni cywilnej.
- **Etapy** idą po kolei (w szablonie: Kadłub, Pancerz, Systemy, Rozruch). Następny rusza, gdy poprzedni ma komplet; jego termin liczy się od tej chwili. Następny okręt serii kopiuje etapy i pozycje poprzedniego.
- **Trasa w trybie `kontrakt`** nie wskazuje konkretnego kontraktu: oddaje towar do bieżącego etapu każdego otwartego kontraktu na planecie rozładunku, a nadwyżkę sprzedaje na rynku. Dzięki temu nie trzeba jej zmieniać przy nowym etapie ani okręcie.
- **Zapłata za tonę** = cena rynku bez zapasów + premia × marża towaru (domyślnie 0,5). 70% premii jest w zapłacie przy rozładunku, 30% po etapie ukończonym w terminie. Spóźnienie odbiera tylko tę drugą część. Płaci „Skarb Imperium”, osobnym przelewem za każdy rozładunek; przy szybkim tempie księga scala przelewy w okna.
- **Limit jednej firmy**: najwyżej połowa każdej pozycji, ale tylko w pierwszej połowie terminu. Potem limitu nie ma, żeby budowa nie stanęła.
- **Pula dla małych statków** (`lekkie`): pozycja tylko dla statków o ładowności do 250 t.
- **Kalkulator MG** proponuje ilości na 60% tego, co trasy graczy teraz wożą, dzieli je według głębokości rynków i nie przekracza tego, co producenci dają bez dużej zwyżki cen. Pokazuje koszt Imperium i zysk firm przed kosztami statków.
- **Automat** (`ktr_krok()`, po każdym rozliczeniu kursów; bez SQL 103 nie działa): gdy zapas durastali obniży cenę w stoczni o próg (domyślnie 0,5 marży; na Kuat ok. 83 tys. t), Imperium samo zleca tam jednego ISD i wykupuje nadwyżkę z rynku na kadłub, najwyżej połowę potrzeb. Planety, które robią więcej durastali, niż zużywają, się nie liczą. Jeden otwarty kontrakt na planetę, domyślnie dwa w całej galaktyce razem ze zleconymi przez MG. Ilości jak w kalkulatorze, podzielone przez liczbę kontraktów naraz. Bez floty graczy automat nic nie zleca.
- **MG** zmienia zasady automatu i każdy kontrakt, także automatyczny: ilości, termin, premię, nazwę i opis. Gdy zamknie kontrakt, automat przez 30 dni świata nie zleca na tej planecie. MG może dalej zlecać własne kontrakty i serie.
- **Złomowanie Venatorów** nie jest automatyczne. Każdy zlecony ISD (automatu i MG) dodaje jednego Venatora do czekających; MG wybiera planetę handlującą złomem, liczbę i czas. Złom (domyślnie 8 mln t z okrętu w 30 dni) dopływa równo do `ttd_zapasy`, więc cena złomu spada i taniej przetapia się go na durastal. Wynik nie zależy od tego, jak często liczy się rozbiórkę.
- **Ranking „Zbudowane ISD”** (`ktr_prestiz()`, w `ttd_ranking`): okręty od pierwszego z procentem budowy i udziałem graczy, a nad nimi łączny prestiż gracza (1 = wkład równy całemu okrętowi). Udział liczy się jak postęp: każdy etap waży tyle samo, w etapie każda pozycja tyle samo, więc udziały graczy i wykup Skarbu Imperium sumują się do procentu budowy. Firma liczy się właścicielowi, a ranking pokazuje jego postać wszystkim graczom. Innych typów okrętów lista nie obejmuje.
- **Odłożone**: reputacja, przetargi, kaucje, konsorcja, gotowy okręt jako jednostka na mapie.

## 37. Scenariusze testowe

Zbiór testów jednostkowych z części 2–4 (czyste funkcje, w `narzedzia/`, jak `narzedzia/mostek/test_silnik.py`): **cz. 2** T1–T15 i B1–B27, **cz. 3** T1–T15 i R1–R19, **cz. 4** T1–T14. Poniżej scenariusze integracyjne na prawdziwej bazie (i1), każdy z danymi wejściowymi i oczekiwanym wynikiem. Pokrywają listę z zadania (rozdz. 37) i próby nadużyć.

| # | Scenariusz (temat z zadania) | Wejście | Oczekiwane |
|---|---|---|---|
| S1 | Szkielet bez regresji | `pomiar.sh` na 20 akcjach przed i po E0 | różnica czasu ≤ 5 ms; akcje spoza `GOSP_AKCJE` nie wczytują nowych plików (`Server-Timing`) |
| S2 | **Wydobycie surowca** | kopalnia rudy, moc 100%, 10 dób, bez żądań | stan = wydobycie ze wzoru cz. 2, 9.4 ± 0,1 t; jeden zapis na okno; złoże mniejsze o tyle samo |
| S3 | **Pełny magazyn** | magazyn 5 000 t, wydobycie 1 000 t/dobę, 8 dób bez wywozu | od 5. doby wydobycie 0; złoże bez ubytku w przestoju; karta telefonu: „pełny magazyn od DD\|MM\|RR GG:MM” (B8, T3 cz. 2) |
| S4 | **Brak surowca** | huta bez rudy, kolejka 3 cykle | cykl nie startuje; start w chwili dostawy rudy; koszty postojowe 0,3 płac |
| S5 | **Produkcja** | przykład cz. 2, 10.6 | stany po 4 h, 9 h i 10 h jak w T4 cz. 2 |
| S6 | **Transport wieloetapowy** | kopalnia (Talay) → huta (Kuat) → rynek (Coruscant), dwie trasy | ruda zarezerwowana przy załadunku, ładunek w drodze, przyjęty w hucie, wyroby sprzedane; T10 cz. 3 zielony |
| S7 | **Opóźnienie** | planeta docelowa zablokowana przez MG w trakcie lotu | ładunek `oczekuje_rozladunku`, rozładunek w chwili końca blokady (R12) |
| S8 | **Utrata ładunku** | incydent z `ttd_los` na nodze | ładunek `stracony`, strata po stronie właściciela ładunku; T10 zgadza się ze stratą (R8) |
| S9 | **Dostawa częściowa** | 6 000 t paliwa do elektrowni z wolnymi 2 000 t | 2 000 t przyjęte, reszta zgodnie z `nadmiar` (R18) |
| S10 | **Kontrakt** | dostawa 10 000 t w 20 dób, płatność za każde przyjęcie | płatności tylko po ruchu przyjęcia; rozliczenie bez ruchu niemożliwe (T9) |
| S11 | **Kara** | kontrakt z S10, dostawca dowozi do terminu 6 000 t | kara z kaucji w chwili terminu, operacja z kluczem `kar:<kontrakt>`; ponowienie nie płaci drugi raz |
| S12 | **Zmiana ceny**, **skup NPC**, **dostawa NPC** | sprzedaż 30 000 t rudy na planecie o małej chłonności; potem zakup towaru, którego brak | cena spada z zapasem; skup NPC ≤ 0,70 ref i ≤ budżet (T6 cz. 3); dostawa NPC ≥ 1,30 ref z czasem importu (T7 cz. 3) |
| S13 | Nadużycie: **pompowanie ceny** | gracz kupuje przez 1 h, żeby podnieść ref i sprzedać do skupu NPC | ref (EMA 1 doba) przesuwa się o ułamek; wynik netto < 0 po kosztach (R11) |
| S14 | Nadużycie: **handel między własnymi firmami dla PKB** | dwie firmy jednego konta sprzedają sobie ten sam towar 100 razy | PKB planety i `zysk_30` CDEX bez zmian (T10, T11 cz. 4) |
| S15 | **Subwencja** i jej nadużycie | program dopłat do żywności; ten sam ładunek wywieziony i przywieziony 3 razy | jedna dopłata; budżet programu nigdy przekroczony (T8 cz. 4) |
| S16 | Nadużycie: **powielanie towaru** | dwa równoległe `zaklad_wydaj` po 600 t przy stanie 1 000 t | jedno przechodzi, drugie 422 `towar`; Σ ruchów = stan (T7 cz. 2) |
| S17 | Nadużycie: **podwójne rozliczenie transportu** | cron i 5 żądań graczy rozliczają to samo okno naraz | jeden wiersz `ttd_kursy` na (trasa, powrot, okno); przychód przewoźnika zaksięgowany raz (R4, T11 cz. 3) |
| S18 | Nadużycie: **manipulowanie czasem** | MG zmienia tempo x60 → x3600, potem x3600 → x7200 i x30 w środku okna; gracz wysyła żądanie z polem `czas` | wyniki jak bez zmiany tempa (B6, R13); pole `czas` ignorowane |
| S19 | Nadużycie: **arbitraż na NPC** | kupno od NPC i natychmiastowa sprzedaż do skupu NPC na tej samej planecie | strata ≥ 0,6 ref na tonie |
| S20 | Nadużycie: **omijanie kosztów utrzymania** | moc 0 przez 30 dób, potem sprzedaż obiektu | płace postojowe naliczone za 30 dób; sprzedaż rozlicza koszty do chwili sprzedaży |
| S21 | Nadużycie: **fikcyjny kontrakt** | kontrakt między firmami jednego konta, płatność bez dostawy | odrzucony (brak ruchu); oznaczenie „powiązane” w dzienniku |
| S22 | Nadużycie: **pranie pieniędzy przez rynek** | gracz A sprzedaje B obiekt za 10 × cenę | odmowa poza pasmem 0,5–2,0 × cena (cz. 4, 6.5); przelew bezpośredni widoczny w `mg_przeplywy` |
| S23 | Powtórka żądania | `bank_przelew` z tym samym `klucz` wysłany 3 razy | jeden przelew; odpowiedzi 2 i 3 z `"powtorka": true` (T2 cz. 4) |
| S24 | **Równoczesne operacje dwóch graczy** | dwóch graczy kupuje ten sam wyłoniony obiekt w tej samej sekundzie; dwie karty jednego gracza obciążają rachunek na kwotę > saldo/2 | jeden zakup, drugi 409 (B19); jedno obciążenie, saldo ≥ 0 (T3 cz. 4) |
| S25 | Zalew żądaniami | 150 dób zaległości przy x3600, 30 żądań na sekundę | odczyty bez czekania (`stan_na_s`), polecenia rynku 503 do nadrobienia; po nadrobieniu wynik jak z jednego przebiegu (T3 cz. 3) |
| S26 | **Bankructwo** | firma z kopalnią bez sprzedaży, koszty > wpływy | saldo 0 → kredyt do limitu → zaległość → etapy windykacji 0–5 w czasach z cz. 4, 6.2; `moc_limit` 0,5 / 0; zajęcie dopiero po ≥ 24 h realnych w etapie 4 (T5) |
| S27 | **Przejęcie** | zajęcie obiektu z S26 i sprzedaż w windykacji; wyjątkowe przejęcie przez MG (`mg_zaklad_przejmij`) | cena odkupu 0,65 × cena zakupu; zaległość spłacona, nadwyżka na rachunek firmy; wpis w `gosp_interwencje_mg` z powodem |
| S28 | **Zmiana zarządcy** | dzierżawa obiektu na 10 dób, koniec w czasie, gdy nikt nie gra | zarządca wraca dokładnie w `do_s` (B12, T9 cz. 2) |
| S29 | **Aktualizacja PKB** | doba świata z produkcją kopalni gracza | `gosp_pkb_dzien` zawiera wartość dodaną gracza; przejęcie obiektu nie zmienia PKB (T10 cz. 4) |
| S30 | **Zmiana notowań CDEX** | spółka z firmą gry, zysk 30 dób rośnie 2× | wycena F zgodna z cz. 4, 11.2; wpływ PKB ≤ 10% (T11) |
| S31 | Cron niepotrzebny do poprawności | ta sama historia 10 dób: (a) cron co minutę, (b) bez crona, jedno żądanie na końcu | identyczne salda (różnica ≤ 1 kr na licznik) i stany (T6 cz. 4, T1 cz. 2) |
| S32 | Archiwizacja | x3600, 100 firm, 2 dni realne | `ksiega_pozycje` ograniczone do okna retencji; T1 zielony przed i po archiwizacji; wyciąg pokazuje okresy |
| S33 | Migracja porządkowa | N+1 dwa razy na kopii bazy i1 | drugie wykonanie bez błędów i bez zmian; zakup akcji (`gielda_transakcja`) działa |
| S34 | **Termin przydatności** (K15) | 1 000 t żywności przyjęte w dwóch partiach (600 t w dobie 0, 400 t w dobie 50), termin 120 dób; w dobie 100 wydano 500 t pod transport; rozliczenie dopiero w dobie 130 | wydanie zdjęło 500 t z partii z doby 0 (FIFO); w dobie 120 przepada pozostałe 100 t tej partii (`strata_psucie`), zostaje 400 t; wynik ten sam przy rozliczeniu co okno i jednym przebiegu |
| S35 | **Kolejność zasilania** (O8) | planeta z cz. 2, 6.4.5 bez zapasu paliwa, dowóz zmniejszony najpierw do 8 000, potem do 4 000 MW; kopalnia gracza, centrum handlowe gracza i huta należąca do `imperium` | przy 8 000 MW centrum na ok. 40%, kopalnia i huta na 100%; przy 4 000 MW centrum stoi, kopalnia na ok. 49%, huta na 100%; każdy obiekt płaci tylko za dostarczony prąd |
| S36 | **Wyczerpana kopalnia** (O7) | kopalnia gracza z udziałem 2% i resztką złoża, wyczerpanie w dobie 10; (a) żądanie co dobę, (b) jedno żądanie w dobie 200 | ta sama chwila `udzial_do_s` (20–90 dób po wyczerpaniu), ten sam przebieg produkcji tła i te same ceny; kopalnia gracza stoi; następca jest na liście do kupienia jako `P:X:i:2`; skup starej przez NPC odrzucony |

---

## 38. Rozstrzygnięcia z rozdz. 16 części 4

### 38.1. `CHECK` na hostingu

Z repo wynika tylko wymaganie (MySQL 8.0.16+ / MariaDB 10.6+ w `api/schema.sql` i README), nie faktyczna wersja serwera. MySQL egzekwuje `CHECK` dopiero od 8.0.16; starsze wersje przyjmują składnię i ją ignorują.

**Decyzja:** poprawność **nie zależy** od `CHECK`.
- Każdy warunek (saldo ≥ 0, `dostepne` ≥ 0, udziały w [0, 1]) sprawdza kod pod `FOR UPDATE`, zanim powstanie zapis.
- `ck_ksiega_saldo` i pozostałe `CHECK` zostają jako druga linia: na serwerze, który je egzekwuje, błąd kodu kończy się wyjątkiem zamiast złym saldem.
- T1 wykrywa naruszenie niezależnie od serwera.
- Diagnostyka w `mg_gosp_procesy` (E0): `SELECT VERSION()` i próba naruszenia `CHECK` na tabeli testowej w transakcji z `ROLLBACK`. MG widzi wynik „egzekwowany / ignorowany”.

### 38.2. Uprawnienie ISB

Z kodu: nie ma roli ISB; kod zna tylko rolę `mg` i gracza; konto ma `frakcja` (`Rebelia`, `Imperium`, `Syndykat`), `poziom` (1–9, już używany jako poziom dostępu) i flagę `premium` nadawaną przez MG w `mg_uzytkownik_zapisz`.

**Decyzja:** flaga konta `isb` (BOOL), wzorowana na `premium`:
- nadaje i odbiera tylko MG w `mg_uzytkownik_zapisz` (z wpisem w `gosp_interwencje_mg`);
- działa tylko przy `frakcja === 'Imperium'` (zmiana frakcji wyłącza uprawnienie bez kasowania flagi);
- zakres zależy od `poziom`: kontrola i wgląd w księgę firmy od poziomu 3, wniosek o sankcję od 5, blokada rachunku (`ksiega_blokady`) od 7 *[założenie]*; **blokada planety tylko dla MG**;
- kolumna w tabeli kont tylko w bazie `hololink` (N+11) i pole w specu `dane_sql_specy.php` (l. 10–13).

Uprawnienie należy do konta, nie do postaci, bo kod nie ma uprawnień postaci (konto ma jedno pole `postac`).

### 38.3. Ludność planet

Z kodu: w bazie nie ma liczby mieszkańców planet; `gen_populacja` to wagi gatunków, a `planety_gry` ma tylko `urbanizacja`.

**Decyzja:** jedna kolumna `gosp_planety.populacja_mln` (cz. 3, 3.2), domyślnie NULL, ustawiana przez MG w `mg_planeta_zapisz`. Kolumna `ludnosc` z cz. 4 nie powstaje (K3).
- Przy NULL UI pokazuje szacunek z cz. 3, 3.3 (PKB dzielone przez 3, 8 lub 20 kr na mieszkańca na dobę wg urbanizacji) z dopiskiem „szacunek”.
- **PKB per capita** liczy się i pokazuje tylko przy wartości wpisanej przez MG. Szacunek powstaje z PKB, więc per capita z szacunku byłoby stałą zależną tylko od urbanizacji i nic by nie mówiło.

### 38.4. Pozostałe punkty rozdz. 16 części 4

| Punkt cz. 4, 16 | Gdzie w tej części |
|---|---|
| 2. kalibracja, symulacja 368 dób | 30.2 (BAL-7), 30.3 |
| 4. ekrany gracza | 27 |
| 5. archiwizacja `ksiega_pozycje` | 32.4 |
| 6. migracja porządkowa | 35.2–35.4 |
| 8. kolejność F3 wobec etapu 4 cz. 2 | K13: E3 przed E5 |
| 9. testy integracyjne T3, T14 | S24, S31, etap E2 |

---

## 39. Pytania do autora

Odpowiedzi autora z 18|12|16 wpisane w tekst; poniżej stan każdego pytania.

| # | Pytanie | Odpowiedź autora | Skutek w dokumencie | Otwarte |
|---|---|---|---|---|
| P1 | Wersja MySQL/MariaDB na hostingu | nie wiadomo; hosting daje phpMyAdmin (z dokumentacją) | bez zmian: poprawność nie zależy od `CHECK` (38.1); E0 odczytuje wersję sama (`mg_gosp_procesy`) | wersję widać też po zalogowaniu do phpMyAdmin: strona główna, panel „Serwer bazy danych”, wiersz „Wersja serwera” (albo zakładka SQL: `SELECT VERSION();`). Dokumentacja phpMyAdmin podaje wersję phpMyAdmin, nie serwera bazy. Przy wyniku starszym niż MySQL 8.0 / MariaDB 10.3 `NOWAIT` zastępuje `GET_LOCK('gosp_rozl', 0)` |
| P2 | Czy towar z `firmy…dane.magazyn[]` może przepaść po 30 dobach? | towar ma datę przydatności (abstrakcyjnie długą); popsuty przepada | magazyny firm **przechodzą** do `gosp_stany` (35.1, 35.3); nowy model psucia K15 (partie z terminem, FIFO) | zmiana dotyczy cz. 2 (rozdz. 7, psucie) — do naniesienia przy jej wdrożeniu |
| P3 | Numery 088–093 w `SQL/hololink` | 087 zajęte, dalej wolne | N = 088, `api/migracje/` od 168 (33.1) | — |
| P4 | Usunąć też 8 nieużywanych tabel v2 spoza list? | tak | N+1 usuwa 23 tabele (35.4) | — |
| P5 | Cele kalibracji BAL-1 i BAL-2 | kierunkowo tak, do dogrania; autor rozważa tempa x30 i x7200 | 32.3 z x30 i x7200; S18 i BAL-7 także dla x7200 | wartości po symulacji BAL-7 i pierwszych tygodniach w i1 |

Odpowiedzi na pytania części 2 (18|12|16): **O7** — w miejsce wyczerpanej kopalni ktoś odkrywa nowe złoże, a produkcja lekko się waha (cz. 2, 4.5.8; S36, BAL-8); **O8** — przy braku energii kolejność Imperium, szpitale, przemysł, cywile (cz. 2, 6.4.2; S35, BAL-4). Oba wchodzą w E5, w migracji N+6. Otwarte zostaje tylko O2 (cz. 2, 14.2).

---

## 40. Pierwszy krok implementacji

1. **E0:** `gosp_wymagaj()` i mapa `GOSP_AKCJE` w `api/index.php` (przed sekwencją `obsluz_*`), plik `api/gosp_rdzen.php` z jedną akcją `mg_gosp_procesy` (`SELECT VERSION()` i test `CHECK` w transakcji z `ROLLBACK`).
2. Pomiar `narzedzia/obciazenie/pomiar.sh` przed i po, w obu światach (S1).
3. Migracja N+0 (`gosp_fundament`) w `api/migracje/`, kopie w `SQL/hololink` i `SQL/hololink_i1`, przebudowa `api/schema.sql` przez `narzedzia/sql/zbuduj.pl`.
4. `gosp_podmiot_gracza()`, `gosp_podmiot_firmy()` i `gosp_mg_zapisz()` (dziennik), z testami B17 i zapisu dziennika.
5. Krok `gosp` w `api/cron.php`: na razie przesuwa watermark i zapisuje czas przebiegu w `swiat_kroki`.
6. Dopiero potem E2 (księga) według cz. 4, rozdz. 3.
