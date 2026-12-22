# Śledztwa droida detektywistycznego — projekt

Odnoga HOLOLINK. Logowanie bez zmian. Konto wpisane do tabeli `sledztwo_detektywi` (po loginie) po zalogowaniu
widzi pulpit sterowania droidem (makieta: skan przestrzenny DT-4) zamiast zwykłego pulpitu. Ta sama baza SQL.
Schemat: `api/migracje/082_sledztwa_schemat.sql`.

## 1. Typ śledztwa, jawność, wyczyn

- Typ = **prawdziwe zdarzenie × relacja** (12 × 12 = 144), np. „Szantaż × Szpiedzy”.
- **Jawność sprawy**: jawna — gracza wezwano do tego, co naprawdę zaszło; ukryta — wezwano go do innego zdarzenia
  (`zdarzenie_zgloszone_id`), a ktoś (`ukrywa_kod`) zasłania prawdę. Przykład: zgłoszenie gwałtu, a naprawdę
  kradzież, bo ofiara chce coś ukryć.
- **Jawność faz**: każda faza jest jawna albo ukryta. Ten sam wariant działa inaczej: pościg jawny = list gończy,
  ukryty = ciche śledzenie po tropach. Teksty zachowań NPC dla obu przypadków: `sledztwo_fazy_szablon.npc_jawna`
  i `npc_ukryta` — trafiają do promptów NPC i decydują, kto co mówi, kto kłamie, kto milczy.
- Gracz dostaje dany typ najwyżej raz (`UNIQUE (konto_login, zdarzenie_id, relacja_id)`); losowanie tylko z typów,
  których jeszcze nie ma. Wyczyn: siatka 12 × 12 rozwiązanych.
- **Porzucenie**: `porzucone` → kolejka MG, typ dalej zajęty. Gracz pisze uzasadnienie → `wznowienie_prosba` →
  MG (ewentualnie po zmianach) przywraca `trwa`.

## 2. Szkielet 12 faz

| # | Faza | Przestawna | Część |
|---|------|-----------|-------|
| 1 | Zawiązanie | – | ukryta prawda |
| 2 | Powód śledztwa | – | ukryta prawda |
| 3 | Przedsięwzięcie i jego wynik | – | ukryta prawda |
| 4 | Presja z zewnątrz | ✓ | ukryta prawda |
| 5 | Zasoby | ✓ | ukryta prawda |
| 6 | Pościg | ✓ | ukryta prawda |
| 7 | Kryjówka i motyw | ✓ | ukryta prawda |
| 8 | Fałszywy trop | ✓ | przebieg |
| 9 | Świadek | ✓ | przebieg |
| 10 | Przeszkoda | ✓ | przebieg |
| 11 | Wyścig | – | przebieg |
| 12 | Finał (wybór gracza) | – | przebieg |

Każda faza ma 12 wariantów (`sledztwo_warianty`) z tagami `wymaga` / `daje` i dopuszczalną jawnością.

## 3. Tworzenie śledztwa

### Krok 1 — baza danych (PHP, bez AI)
Wszystko, co czyni śledztwo wyjątkowym, losuje serwer z `seed` i pul w bazie:

1. Typ (zdarzenie × relacja) spośród niezdobytych; jawność sprawy; przy ukrytej — zdarzenie zgłoszone i kto ukrywa.
2. Warianty faz (k12 zgodne z tagami), jawność każdej fazy, kolejność faz 4–10 (każda faza wymagająca tagu
   po fazie, która go daje).
3. Skupisko na Nar Shaddaa (`lokalizacje`) i miejsca fabularne: rodzaj (`gen_rodzaje_miejsc`, zgodnie z poziomem),
   poziom, numer pokoju, nazwa lokalu.
4. Postacie kluczowe (A, B, a jeśli warianty wymagają — Z zleceniodawca, S śledzący, W świadek) i poboczne:
   gatunek wg `gen_populacja`, płeć, wiek, imię / nazwisko / przydomek (`gen_imiona`), archetyp (`gen_archetypy`),
   2–3 cechy charakteru (`gen_charakter`), **karta EotE** (cechy gatunku + premie archetypu + umiejętności
   + bronie; format jak `osoby_karta_eote.dane`), ekwipunek i kredyty, przedmioty-dowody (`gen_przedmioty`).

Wynik: stan `pisanie`. Szkielet jest kompletny — AI niczego nie losuje i nie wymyśla imion ani miejsc.

### Krok 2 — model „Autor” (API)
Dostawca zgodny z API OpenAI (OpenRouter `:free`, Groq, Gemini, Ollama); konfiguracja w
`api/konfiguracja-ai.php` poza repo. Mały model dostaje wąskie zadania z wymuszonym JSON-em, walidowanym przez PHP
(zły JSON → ponowienie, max 3, potem stan `blad` do MG):

1. Treść faz 1 → 12 (3–6 zdań każda), z wylosowanymi postaciami, miejscami i jawnością; tylko streszczenie
   poprzednich faz w kontekście.
2. Opisy i plany miejsc fabularnych.
3. Historie kluczowych NPC (bardzo szczegółowe) + wiedza: co wiedzą, co powiedzą przy jawnej / ukrytej fazie,
   kiedy kłamią.
4. Ślady faz 1–10: fakt, nośnik (log, notatka, wypowiedź), słowa kluczowe; fałszywe ślady fazy 8.
5. Zaczyn dla gracza: zlecenie (przy ukrytej sprawie — wersja zgłoszona), tło, kim są ludzie, od czego zacząć.

Prompty bazowe: `sledztwo_fazy_szablon.prompt_bazowy` + `sledztwo_zdarzenia.wskazowki_autora`.

### Krok 3 — w grze
- **Droid** (model AI) nie zna prawdy ani słów kluczowych. Procedura bazowa: wypisz z tekstu konkretne fakty
  (kto, gdzie, kiedy, ile, nazwy, liczby), nie zgaduj. **Serwer** porównuje je ze `slowa_kluczowe`
  (małe litery, bez polskich znaków, rdzenie). Trafienie → ślad odkryty → wpis `koncentrat`. Słaby model nie
  „wymyśli” postępu.
- **Rozmowa AI–AI** z kluczowym NPC: model gra NPC (historia, wiedza, charakter, jawność faz), droid pyta wg
  procedury; gracz dopisuje polecenia („spytaj go o dług u Huttów”).
- **Poboczni NPC**: bez AI — `gen_kwestie_szumu` („Dzień dobry.”, „Nie wiem, jak panu pomóc.”).

## 4. Przestrzeń i ruch

- Skupisko: kompleks widoczny na mapie Nar Shaddaa — lądowisko, hangar, sklepy, kantyny, kasyna; niżej nory
  slicerów, magazyny.
- Miejsca fabularne: konkretny poziom + pokój (np. poziom 12, pokój 1256).
- Szum: każde inne (lokalizacja, poziom, pokój) generuje PHP deterministycznie z `hash(seed, …)` — rodzaj z
  `gen_rodzaje_miejsc`, opis szumu, poboczni NPC, zero śladów. Po wizycie kopia w `sledztwo_szum`.
- Droid idzie tempem chodu (proponowane 1,4 m/s; winda 20 s / poziom + oczekiwanie). Gracz wskazuje cel, serwer
  liczy `dotrze_utc`; po dotarciu droid sam skanuje i melduje. W tym czasie gracz czyta zaczyn i koncentrat.

### Ruch i skan — jak działa (etap 1 sterowania na żywo, `api/sledztwa.php`)

- Cel: dowolny budynek / lądowisko **skupiska**, poziom 1–120, pokój albo korytarz. Inne kompleksy — później
  (dystanse między sektorami to setki km; potrzebna taksówka powietrzna).
- Czas podróży (1:1), chód 5 km/h. Na piętrze droid idzie do dowolnego klikniętego punktu planu (10 j. = 1 m),
  zawsze przez drzwi i korytarz, nie przez ściany (`sl_trasa`); czas = długość trasy / 5 km/h. Inny poziom albo
  budynek: marsz do windy + (inny budynek: 20 s wyjścia + odległość `x_km`, `y_km`) + 10 s czekania na windę
  i 1,5 s / poziom (szybkie windy turbo) + marsz od windy do celu. Klik w windę — droid do niej wchodzi, w środku panel z piętrami. Rysunek animuje marsz po trasie.
- Pozycja (x, y) droida: `sledztwo_pozycje` (migracja 088); bez wiersza — środek lokalu.
- Do terminala droid musi podejść (ok. 1,5 m); klik w terminal z daleka = podejście i podłączenie po dotarciu.
  Do rozmowy podchodzi na 2–3 m (klik w kontakt).
- Drzwi: co trzeci zaludniony lokal ma przechodnia w drzwiach. Droid na trasie uprzejmie prosi o przejście
  (80 % się odsuwa; przy odmowie droid staje przed progiem, a druga prośba zawsze skutkuje; stan na godzinę
  w `sledztwo_przejscia`). Gdy droid stoi w drzwiach dłużej niż 45 s, ktoś prosi go o przejście, a droid
  przeprasza i ustępuje 1,5 m. Droid domyślnie jest uprzejmy. Rozmowy w drzwiach trafiają do dziennika
  z czasem dojścia do progu (wpisy z przyszłości widać dopiero wtedy).
- Lokal docelowy zamknięty / z nakazem / strzeżony: droid od razu idzie pod jego drzwi i tam czeka.
- Nowy rozkaz w drodze: droid rusza z miejsca, w którym akurat jest (`sl_pozycja_w_drodze`: punkt na trasie wg czasu;
  w windzie — przy windzie piętra startu albo celu, zależnie od tego, która połowa jazdy minęła).
- Dotarcie rozlicza serwer przy najbliższym odczycie (nie trzeba crona): pozycja, meldunek w dzienniku, wpis
  `sledztwo_szum` dla miejsc spoza fabuły.
- Plan piętra deterministyczny z `crc32(seed|budynek|poziom)`: 10–18 pokoi po obu stronach korytarza, drzwi,
  terminale (publiczne T1, T2…), rodzaj każdego pokoju (z `gen_rodzaje_miejsc` wg poziomu; częściej rodzaj budynku).
  Pokoje fabuły zawsze są na planie. Kontakty K-1…: postacie z `sledztwo_postacie` (miejsce fabularne) albo
  przypadkowi przechodnie (szum, bez zapisu). Droid widzi kontakty w zasięgu 230 j. (pokój = 60 j. szerokości).
  Kontakt to sylwetka (gatunek, wygląd zawodu) — imienia droid nie zna.

### Presety budynków i wstęp (migracja 086)

- Budynek dostaje preset (`gen_presety_budynkow`) po słowach w nazwie albo po `lokalizacje.rodzaj`: hotel,
  kantyna, sklep, targ, hangar, lądowisko, kasyno, biurowiec, magazyn, blok mieszkalny; reszta — „budynek”.
  Preset ustala poziom parteru i liczbę pięter (deterministycznie z ziarna sprawy; poziomy fabuły poszerzają budynek).
- Plan piętra = lokale presetu dla strefy (`gen_presety_lokali`): parter, piętro, najwyższe piętro; poziomy spoza
  budynku to strefa techniczna (rozdzielnie, szyby). Kolejność od windy (np. recepcja hotelu zawsze przy windzie,
  pokoje gości wzdłuż korytarza). Lokale mają szerokość (hala hangaru = 3 pokoje), szansę zamka i terminala,
  liczbę bywających ludzi i typ bywalców.
- Wstęp: `wolny` (czasem zamknięte drzwi), `nakaz` (np. hala hangaru, wieża kontroli, kasa kasyna, archiwum) —
  tylko z nakazem; `straz` (warsztat, płyta lądowiska, biuro ochrony, loża) — z nakazem albo po przekonaniu
  strażnika. Strażnik stoi na korytarzu przy drzwiach (kontakt; można z nim rozmawiać), ma kartę EotE z archetypu
  presetu, Intelekt często niski (opis: „wygląda na mało rozgarniętego”).
- Przekonanie strażnika = test przeciwstawny EotE (pełne kości: zdolność, biegłość, trudność, wyzwanie):
  blef — Spryt + Oszustwo droida przeciw Intelektowi + Czujności strażnika; Urok przeciw Prezencji + Opanowaniu;
  Zastraszanie przeciw Sile Woli + Dyscyplinie. Sukces = przepustka na 24 h i droid wchodzi. Porażka: tym samym
  sposobem dopiero za godzinę, po 2 porażkach w godzinie — koniec rozmów; rozpacz = zakaz wstępu na dobę.
  Karta droida: `sledztwo_detektywi.droid_karta_eote` albo domyślna (Intelekt 3, Spryt 2, Wola 2, Prezencja 1).
- Nakaz: detektyw składa wniosek z uzasadnieniem (budynek albo cały kompleks), MG wydaje albo odrzuca w zakładce
  Konta; decyzja trafia do dziennika detektywa jako meldunek biura.
- Meldunek po wejściu wygląda tak samo w lokalu fabularnym i w szumie (rodzaj + opis); o fabule świadczą ludzie i ślady.
- Generator kładzie miejsca fabuły w budynkach o zgodnym presecie (kantyna w kantynie, hangar w hangarze), na ich
  piętrach, z wagami fabularnymi (lokale publiczne; mieszkania rzadko — głównie jako kryjówki).

### Zawiązanie akcji: start z zaczepieniem (decyzja autora, 27.11)

- Każda sprawa ma miejsce startowe = miejsce fazy 2 (zgłoszenie); gdy wariant nie ma `{M}`, generator i tak je tworzy.
  Lokal startowy jest zawsze otwarty (bez zamka, nakazu i strażnika). Droid zaczyna **w** tym lokalu.
- W miejscu startowym czeka **VIP — zgłaszający**: postać wskazana w szkicu fazy 2 ({B}, {Z}, {W}, {S}, {A}),
  a gdy jej nie ma — nowa kluczowa postać o kodzie `V`. VIP mówi przez AI z dodatkową wiedzą: zgłosił sprawę,
  na pytanie „co się stało” sam ją streszcza (kogo dotyczy, co według niego zaszło, gdzie ostatnio widział A);
  przy sprawie ukrytej, jeśli to on ukrywa prawdę, trzyma się wersji zgłoszenia. Bez AI — odprawa zastępcza.
- **Teczka sprawy** od biura w ekwipunku od startu (także dla starszych spraw): zgłoszenie (wersja zgłoszona,
  nie prawda), akta osobowe A, profil psychologiczny (z karty EotE i charakteru), znane powiązania, zalecenia.
- Porzucenie sprawy (`sledztwo_porzuc`): stan `porzucone`, typ zajęty, można przyjąć nową.

### Przedmioty, komputery i terminale (migracja 087)

- Na start sprawy w jej miejscach leżą przedmioty (`sledztwo_przedmioty`, tworzone raz, także dla starszych spraw):
  zabezpieczony datapad zaginionego (A) — schowany w kryjówce (faza 7) albo w miejscu fazy 3, wiadomości, kalendarz,
  kontakty, notatka; jego stanowisko pracy (terminal, nie do zabrania) — przerwana sesja, poczta, ostatnie pliki;
  kostka danych (tag `dane`, schowana, zabezpieczenie 4); kwit lombardowy (`dlug` / `lup`); holozdjęcie A z B.
  Treść powstaje ze szkieletu sprawy (nazwy miejsc, imiona, kwoty) — fragmenty do łączenia kropek; docelowo pisze Autor.
- Schowane przedmioty widać dopiero po przeszukaniu lokalu (Spryt + Percepcja droida przeciw 2 trudności; ponownie
  po 10 min). Zabieranie do ekwipunku droida. Zabezpieczenie 0–5 = kości trudności.
- Odblokowanie: samemu (Intelekt + Komputery; porażka = blokada 10 min, rozpacz = doba) albo na terminalu publicznym
  (od razu, ale wpis w `sledztwo_alarmy`: właściciel danych może wiedzieć, gdzie i kiedy — skutki w kolejnych etapach).
  Slicer — później.
- Terminale z planu: publiczne (korytarz, recepcje, hole, terminale odpraw…) — spis lokali budynku piętro po piętrze,
  holonet, ogłoszenia, dekodowanie nośników; prywatne (w lokalach) — zabezpieczone, z grafikiem zmian i rejestrem
  wejść (powstają jako przedmiot przy pierwszym podłączeniu).
- NPC bez AI: domyślnie neutralni (ok. 78% „obojętny”), zbywają różnie; ta sama kwestia nie pada dwa razy w jednej
  rozmowie ani w sprawie w ciągu 6 h (`sl_kwestia_szumu`).
- Interfejs: plan piętra na całą przestrzeń (rysunek techniczny z siatką), pasek z zakładkami i sterowaniem ruchem,
  panel boczny (Lokal, Ekwipunek, Rozmowa, Akta, Dziennik), ekran komputera na cały widok (Esc / „Rozłącz”).

### Wspólna mapa: lokacje precyzują się w kontekście (decyzja autora, 27.11)

- Śledztwa korzystają ze **wspólnej mapy** (`lokalizacje`). Jeśli sprawa potrzebuje budynku, którego kompleks nie
  ma (np. hangaru), generator dopisuje go przy zapisie sprawy jako prawdziwy wpis w `lokalizacje` (publiczny,
  widoczny na mapie, dziecko kompleksu, współrzędne obok kompleksu). Kolejne sprawy w tym kompleksie używają go.
  Wszystko, co nie wystąpiło w żadnym kontekście, zostaje szumem (bez zapisu).
- Budynek wygląda tak samo dla wszystkich: profil (parter, piętra), plan pięter, strażnicy i przechodnie są
  liczeni ze **stałego ziarna świata** (`SLEDZTWO_SWIAT`) i nazwy / id budynku, nie z ziarna sprawy. Ziarno sprawy
  losuje tylko to, co należy do sprawy (typ, fazy, miejsca fabuły, postacie). Miejsce fabuły zastępuje na planie
  lokal tego samego typu — dla innych spraw w tym miejscu jest zwykły lokal.

### Docelowo: duże śledztwa multiplayer — do 12 droidów naraz

Do zmiany, gdy przyjdzie pora (dziś model to jedna sprawa = jeden detektyw = jeden droid):
- `sledztwa.konto_login` → tabela uczestników sprawy (konto, rola, droid); wyczyn liczony każdemu uczestnikowi.
- `sledztwo_droid` (klucz: sprawa) → klucz (sprawa, droid); każdy droid ma własną pozycję, cel i rozmowę;
  rozkazy i blokady per droid (`sl_rozlicz_droida`, `sl_rozkaz_ruchu`).
- Rozmowy: jeden NPC może rozmawiać z jednym droidem naraz (blokada na postaci), reszta czeka albo słucha.
- Dziennik i koncentrat wspólne dla zespołu; meldunki z oznaczeniem droida. Przepustki strażników i nakazy —
  na sprawę (cały zespół) albo na droida — do decyzji.
- Generator dużych spraw: więcej miejsc i postaci (kilka kompleksów naraz), równoległe wątki faz.
- Czas 1:1 i wspólna mapa już teraz działają dla wielu graczy (ten sam świat, ten sam plan budynków).

## 4a. Zasady z ustaleń autora (wątek ChatGPT, 27.11) — obowiązują w śledztwach droida

- **Czas 1:1.** Sekunda realna = sekunda w grze; pora dnia z zegara świata (noc na księżycu = noc w grze).
  Rozmowa trwa tyle, ile trwa. Świat działa, gdy gracz nie patrzy: NPC zmieniają miejsca, plotki krążą.
- **Nieaktywność:** do 7 dni bez skutków; po miesiącu skutki (w przygodzie gracza: rynsztok bez ekwipunku;
  dla droida — do ustalenia, np. sprawa przechodzi do MG jako porzucona).
- **Punkty relacji** każdego NPC wobec detektywa / droida, niezależne osie: W1–W3 wkurw, S1–S3 strach,
  Z1–Z3 zachwyt (np. W2 + S2 naraz). Relacje rozchodzą się drogami informacji (bezpośrednio, plotka, ta sama
  organizacja, polecenie przełożonego) — wkurzony barman → nieufny ochroniarz; nie każdy wie wszystko.
- **Testy EotE** rozstrzygają interakcje: Zastraszanie przeciw Dyscyplinie, Urok przeciw Opanowaniu, Oszustwo
  przeciw Czujności, Negocjacje przeciw Negocjacjom; Odporność i wysoka Siła Woli utrudniają zastraszenie.
  Wynik testu → punkty relacji (udane zastraszenie może dać S2 i W1). Każdy NPC ma kartę EotE (generator już je
  tworzy; kluczowi pełne, statyści uproszczone). NPC też wykonują testy (Skradanie, Oszustwo, Percepcja…).
- **AI tylko gra NPC**: interpretuje wypowiedź (intencja: groźba, pochlebstwo, kłamstwo, negocjacja), mówi;
  fakty, testy, punkty i postęp liczy PHP i zapisuje SQL. AI nie przyznaje punktów samo.
- **Terminale i dane:** publiczny terminal — tanio, ale właściciel danych dowiaduje się, gdzie i kiedy;
  slicer — drogo, dyskretnie (może oszukać albo współpracować z właścicielem); samodzielnie — test Komputerów,
  warstwy szyfru, częściowy odczyt.
- **Zleceniodawcę można udobruchać** (obietnica, pierwsze informacje), fałszywe informacje budzą podejrzliwość.

## 5. Pulpit detektywa (kolejne etapy)

1. Skan przestrzenny piętra (makieta DT-4). 2. Dziennik. 3. Koncentrat i tablica powiązań.
4. Akta (zaczyn, postacie, miejsca). 5. Raport końcowy (ocena = pokrycie faz 1–7).

### Przygodówka z widokiem z góry (decyzja autora, 8.12)

Za dużo tekstu i za wysoki próg wejścia. Konsola ma działać jak stara przygodówka z widokiem z góry.
- **Odprawa** (`sledztwo_odprawa`, `sl_odprawa`): na start sprawy rozmowa z przełożonym (komisarz Varo Kesh, Biuro Śledcze
  Nar Shaddaa). Kilka krótkich kwestii z danych sprawy, czyli z wersji zgłoszonej, nie z prawdy: co zgłoszono, kogo dotyczy,
  pierwsze zdanie zgłoszenia, rejon, „całą operację przeprowadzisz droidem” (gangi), gdzie czeka zgłaszający i jak sterować.
  Pokazuje się raz na sprawę (`localStorage dt4-odprawa-<id>`). Można ją powtórzyć z Teczki.
- **Scena** (`js/aplikacje/sledztwa_scena.js`): piętro z góry pod kątem, w stylu widoku oddziału z Desantu (te same sylwetki
  z `rysujPostac`, chód, cienie, światło). Lokale mają podłogę, neon i meble według rodzaju (kasyno, kasa, bar, biuro,
  pokój, magazyn, technika, sklep, toalety, hol). Meble są kosmetyczne i deterministyczne z numeru lokalu. Ludzie mają
  wygląd z gatunku i zawodu i przechadzają się wokół miejsca z serwera.
- **Sterowanie jedną jednostką:** klik w podłogę daje trasę serwera (drzwiami i korytarzem). WASD i strzałki to ruch na
  żywo ze ścianami i drzwiami (zamknięte, z nakazem i strzeżone nie przepuszczają). Punkt postoju idzie do serwera
  (`sledztwo_idz` z x, y) co 2,5 s i przy zatrzymaniu. Klik w człowieka zaczyna rozmowę, w terminal podłącza, w windę
  wybiera piętro. Kółko myszy albo +/− zmienia przybliżenie.
- **Mniej tekstu:** u góry jedna linia (budynek i poziom) i przyciski Notatnik, Teczka (odprawa, ekwipunek, wstęp i nakazy,
  akta), Mapa (dokąd i spis budynków), Dziennik. Na dole słowa droida i akcje w miejscu: Przeszukaj, Podsłuchaj,
  Przedmioty, Strażnik. Opisy pokazują się w dymku po wskazaniu myszą.

### Tropy, notatnik i rozwiązanie (migracja 094, zrobione 28.11)

- **Trop** zapisuje się sam (`sl_trop_zapisz`, tabela `sledztwo_tropy`, bez powtórzeń po kluczu):
  zeznanie / obserwacja — gdy rozmówca powie fakt z bazy (`sl_tropy_z_wypowiedzi`: bez AI dosłowny tekst faktu,
  z AI znaczniki faktu: daty, nazwy własne, słowa kluczowe — `sl_znaczniki`); namiar — z `sl_namiary`;
  dokument — przy odczycie odblokowanego nośnika. Trop ma źródło, czas ustalenia (standard + lokalnie),
  czas zdarzenia (oś czasu), wiarygodność (wg chęci rozmówcy) i ukryte dla gracza `prawdziwy` (dla MG).
- **Notatnik** (zakładka w aplikacji): tropy z oznaczeniami ★ ważny / ? podejrzany / ✕ odrzucony i notatkami,
  oś czasu (tropy z datą zdarzenia), powiązania dwóch tropów z opisem (`sledztwo_powiazania`).
- **Rozwiązanie** (raz, `sl_rozwiaz`): co się stało (12 zdarzeń) 30 pkt — wersja ze zgłoszenia w sprawie ukrytej 5;
  gdzie jest osoba ze sprawy (miejsca z namiarów i tropów) 30 / ten sam budynek 12; kto ukrywa prawdę
  (osoby znane graczowi, „nikt” przy sprawie jawnej) 20; tropy rzeczowe i prawdziwe po 3, maks. 15;
  uzasadnienie ≥ 120 znaków 5. Stan → rozwiazane, ocena i JSON w `sledztwa`; gracz widzi prawdę; MG — kartę
  „Rozwiązane sprawy” w zakładce Konta (tropy z ✓ / ✗).

### Czas lokalny i położenie (28.11)

- Sprawa ma współrzędne na mapie galaktyki (`mapa_planety.x, y` planety sprawy) i położenie kompleksu na powierzchni
  (`lokalizacje.x_km, y_km` → szerokość / długość geograficzna, `astro_wsp_lokacji`).
- Lokalna godzina z obrotu planety (`api/astro.php`: doba z mapy / `planety_cykle`, kąt godzinny w długości kompleksu);
  „godzina lokalna” = 1/24 doby planety (Nar Shaddaa: doba 87 h standardowych). Pora: przedpołudnie, południe,
  popołudnie, zmierzch, noc, świt (z wysokości słońca).
- Gdzie działa: nagłówek aplikacji i notatnika; wiedza NPC o otoczeniu (pora i długość doby); obserwacje z osi czasu
  („24|11|16 około 21:00 (lokalnie 03:10, noc)”); tropy (lokalny czas ustalenia i zdarzenia); ruch ludzi w lokalach
  (noc — połowa, świt / zmierzch — trzy czwarte, `sl_ruch_pory`).

### Życie, praca i służba NPC (28.11)

- **Rozkład dnia** postaci fabuły w godzinach lokalnych (`sl_harmonogram`, stały dla postaci): pracujący (barman, krupier,
  ochroniarz, mechanik, handlarz, strażnik) — zmiana 9 h w swoim miejscu, 2 h przerwy w kantynie / kasynie rejonu,
  reszta w domu (poza mapą); bywalcy — 6 h w swoim miejscu, 4 h przerwy, 3 h na targu, reszta w domu. Osoba ze sprawy
  siedzi w kryjówce, raz na dobę (lokalna noc) robi 2-godzinny wypad do miejsca z fazy 1 albo kantyny — można ją
  tam złapać. Zgłaszający czeka w miejscu zgłoszenia, dopóki nie skończy pierwszej rozmowy z droidem.
- Postacie pojawiają się na planie tam, gdzie są teraz (`sl_gdzie_postac`, `sl_postacie_na_pietrze`), także w lokalach
  szumu (kantyna, targ). Gdy czas rozmówcy tutaj minie, wychodzi w trakcie rozmowy („zmiana mi się skończyła”).
- **Służba**: trzy zmiany warty po 8 godzin lokalnych (`sl_zmiana`). Na każdej zmianie przy drzwiach stoi inny strażnik;
  przepustka i odmowy liczą się tylko w bieżącej zmianie; nocna zmiana — strażnik senny (Intelekt −1).
- **Pamięć**: rozmówca pamięta wcześniejsze rozmowy z droidem (`sl_pamiec_droida`: ile, kiedy, nastrój, podejścia) —
  „Znowu ty?”, mniej cierpliwości, po groźbie wrogość; droid nie przedstawia się drugi raz („Wracam z kilkoma pytaniami”).
- **Plotki**: w budynku rozchodzi się, że droid wypytuje ludzi, grozi, blefuje (`sl_plotki_o_droidzie`, ostatnia doba).
- **Grafiki**: pracownicy i bywalcy znają grafiki postaci z budynku (`sl_grafiki_budynku`) — mówią, kiedy ktoś tu jest
  i dokąd chodzi na przerwę („teraz pewnie jest tu: …”); takie zeznania trafiają do notatnika jako tropy.

## 6. Do ustalenia

- Pełne listy 12 zdarzeń i 12 relacji (w migracji robocze).
- 12 wariantów każdej fazy z tagami — pierwsza wersja w migracji 084 (do poprawek autora; kontrola: `narzedzia/sledztwa/sprawdz_warianty.pl`).
- Rozbudowa pul: imiona i nazwiska (dziesiątki na gatunek), archetypy, przedmioty, kwestie.
- Dostawca i model AI.

## Postacie 3D (15.12.2026)

Ludzie na scenie (ludzie, nie obcy i nie droidy) rysowani są tym samym modelem 3D co na wyprawach i w Desancie (`js/rdzen/misje/osoby3d.js`, płynny model z kreatora): strój z planszy zawodu, głowa 3D z puli osób tej płci. Dopóki wątek nie policzy siatek, a także bez WebGL 2, przy stroju bez modelu i przy pozie, której model nie zna, zostają plansze 2D. Droid zostaje z plansz.

## Izometria i pełne 3D (plan z 16.12.2026)

Cel: Śledztwa wyglądają i działają jak Desant i Misje Planetarne. Wszystkie postacie z płynnego modelu 3D (kreator/plynny.js),
całe piętro w rzucie izometrycznym Desantu (2:1, obrót 45°, kamera 30°, człowiek 96 px, 1 m podłogi = romb 83 × 42 px),
meble w tym samym rzucie i skali (narzedzia/wnetrza).

**Stan dziś:**
- Scena (`js/aplikacje/sledztwa_scena.js`) rysuje piętro z góry pod kątem (KY 0,78, KZ 0,62), korytarz z pokojami po dwóch
  stronach. Ludzie są już z modelu 3D, gdy siatka gotowa (`rysuj3d`), droid i obcy z plansz 2D.
- Stroje 3D (`js/rdzen/plynne.js`, STROJE): cywilne ciemna, jasna, blekitna, robocza, recepcja, liberia, cywil, barman, krupier,
  mundur_ochrony, kombinezon_mechanika, kurtka_technika, koszula_kremowa, tunika_biala, kurtki granatowa, bordowa, oliwkowa,
  pomaranczowa, rdzawa, rozpieta — około 20 kompletów, każdy rozdziela się na górę i dół, więc 12 + 12 standardowych jest.
- Głowy ludzi (plansze z bryłą 3D): mężczyźni 7 (azjata, brodacz, brunet, lysy_siwy, mlody, okularnik, wasacz),
  kobiety 5 (azjatka, blondynka, ruda, siwa, warkoczyki). **Brakuje 5 męskich i 7 kobiecych** — plansze z generatora
  (tryb pracy jak dotąd przy głowach). Stare `glowy_ludzie` (8, dwoją się) wypadają z puli.
- Obcy: Rodianin, Trandoshanin, Bith (bez płci), Bothanin (m), Twi'lekanka (k, przebarwiana skóra). **Brakuje:**
  Twi'lek (m), Bothanka, Rodianka, Trandoshanka, Bith kobieta; Twi'lekowie w kilku barwach są (skora).

**Zrobione 16.12.2026:** krok 1 (rzut izometryczny sceny Śledztw). Ei/S w `sledztwa_scena.js`, meble z dwoma bokami, szczegóły mebli kładzione na ścianę albo blat przekształceniem płótna (`frontem`, `blatem`), ściany odcinkami do kolejności głębi, klawisze po ekranie. Sprawdzone na stronie testowej (PC, telefon).
**Zrobione 16.12.2026 (2):** wszyscy w 3D (stroje według zawodu, 12 gór × 12 dołów, Gand, Wookiee i droidy z hełmami-głowami w plynne), lokale 10 × 11 m i nowe kasyno (skosy, podest z ruletką, łuk automatów, kolumny), analiza monitoringu droida (1/3/5 min, raport od 10 s, `api/sledztwa_monitoring.php`, SQL 086) i szantaż występkiem z monitoringu w rozmowie.

**Kolejność:**
1. Rzut izometryczny sceny: jedna funkcja świat → ekran jak `iso()` z wypraw, siatka pokoi i korytarza jako romby,
   ściany tylko z tyłu (przednie przezroczyste przy postaciach), klik w podłogę przez odwrotny rzut, kolejność rysowania
   po głębokości (x + y). Logika ruchu, tras i serwera bez zmian (jednostki planu 10 j. = 1 m).
2. Wszyscy w 3D: ludzie, obcy (STROJE rodianin, trandoshanin, bothanin, bith, twilek) i droid DT-4 jako model; plansze
   2D tylko bez WebGL 2. Pula: 12 góry × 12 doły × 12 twarzy k / 12 m, obcy 1–3 na płeć, Twi'lekowie w kilku barwach.
3. Głowy: plansze brakujących twarzy i ras (użytkownik generuje, ja oceniam i importuję).
4. Meble 3D: bryły z `narzedzia/wnetrza/meble.js` jako siatki w tym samym rzucie co postacie (wspólny moduł dla Śledztw,
   Desantu i wypraw), z barwami i materiałami, cień od światła sceny; plansze z generatora tylko tam, gdzie bryła nie wystarcza.

### Schemat rozmowy (16|12|26)
- Każda tura NPC dostaje etap (`sl_etap_rozmowy`): POCZĄTEK (droid przerywa; kto pyta i po co, bez wykładania faktów),
  POWRÓT (druga wizyta), WYBADANIE (pytania 1–2: najwyżej jedna rzecz, warunki, pytania zwrotne), ROZMOWA (jedna nowa
  informacja na wypowiedź, z kontekstem: skąd wie, co o tym myśli), ZMĘCZENIE i KONIEC CIERPLIWOŚCI (próg z chęci do
  rozmowy, nastroju i liczby wizyt), PRZEŁOM (po teście podejścia). Zgłaszający od razu opowiada.
- Cel rozmówcy (`npc.cel`): chętny — martwi się, sam dopytuje; niechętny — chce spokoju, stawia warunki; „nie” — chce,
  żeby droid poszedł; przestraszony — urywa, rozgląda się.
- Szablon NPC (SQL 087): dane to wspomnienia, nie tekst do odczytania; zakaz wyliczeń po dwukropku; imiona innych
  pojedynczo i z kontekstem. Droid: powitanie bez stałej formułki, techniki przesłuchania (pytanie otwarte, dopytanie,
  podsumowanie, nazwanie wykrętu, stwierdzenie zamiast pytania). Bez AI: powitania z puli, odesłania zdaniem.

### Figuranci i kolory (17|12|26)
- `sl_figuranci` (api/sledztwa_krag.php): każda osoba sprawy ma kategorię wobec poszukiwanego: sprawa (czerwony —
  poszukiwany albo denat), przychylny (zielony), niezależny (żółty), wrogi (czarny na jasnym tle); rola z relacji kręgu.
- Imię jest „znane”, gdy padło w notatniku albo w rozmowie (poszukiwany i zgłaszający od początku). Klient dostaje
  imiona tylko znanych; tablet koloruje je w każdej zakładce i w oknie rozmowy (także odmienione: Bella, Oczkinsa).
  Teczka ma panel FIGURANCI z legendą.
- Monitoring: kamera nie zna imion — nieznana osoba w raporcie jest opisana z wyglądu (płeć, wiek na oko, gatunek,
  na kogo wygląda). Nowe zdarzenia: kilka drinków w niecałą godzinę, zejście ze stanowiska na kwadrans i in.
