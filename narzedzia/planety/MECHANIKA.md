# Planety z ziarna — koncentrat ustaleń

Ogólna mechanika powstawania nowych, dzikich planet w HOLOLINK. Dokument projektowy (bez kodu), do przejęcia
przez sesję, która będzie to budować. Ustalenia z rozmowy z autorem (29–30.11.2026).

## 1. Idea

- Pod dowolną gwiazdą z rejestru gry może istnieć **dzika, nieskatalogowana planeta** wyłaniająca się z szumu.
  Zapisane jest tylko **ziarno**; teren, rzeki, roślinność i zwierzęta są **wyliczane**, nie przechowywane.
- Pierwszy wzorzec: planeta **niezamieszkana, umiarkowana**. Samotny gracz spotyka głównie **roślinożerców,
  którzy przed nim uciekają**; drapieżniki są **rzadkie**.
- **Twist fabularny:** ktoś już tu kiedyś był. Dokładny skan ujawnia **wrak** (rozdz. 7).
- Lore: rok 3 BBY; większość galaktyki to nieskatalogowane światy, więc taka planeta jest naturalna.
  Wszystko generowane oznaczamy jak w bazie: `[LORE: AUTORSKI]`.
- Silnik obrazu: rzut **izometryczny** po lądowaniu, ale **nie kwadratowy** — organiczne, „sprytnie rysowane”
  kształty (wielokąty, gładkie krawędzie, grafika proceduralna z kodu). Styl własny, bez kopiowania cudzych gier.

## 2. Zasady nadrzędne

1. **Wszystko z ziarna, deterministycznie.** Ta sama gwiazda → ta sama planeta dla każdego gracza
   (galaktyka wspólna). Ten sam punkt terenu → zawsze ten sam wynik.
2. **Liczy się tylko to, co ktoś widzi**, i tylko z dokładnością, na jaką pozwala jego skan.
3. **Jeden wzór dla wszystkich poziomów** — góra widziana z orbity jest tą samą górą po lądowaniu;
   wyższe poziomy dokładają tylko warstwy szczegółu.
4. **W bazie tylko to, czego nie da się wyliczyć:** parametry planety, raz policzona sieć rzek, skany graczy,
   zmiany zrobione przez graczy, odkrycia i nazwy.
5. **Serwer jest źródłem prawdy** dla wszystkiego, co ma wartość (złoża, wrak, łup, odkrycia): liczy te same
   rzeczy co przeglądarka i sprawdza, czy gracz mógł je zobaczyć. Przeglądarka tylko rysuje.

## 3. Ziarno i hierarchia

```
ziarno planety = hash(id gwiazdy / układu, numer orbity)
 ├─ parametry planety (rozmiar, klimat, poziom morza, barwa roślin…)
 ├─ ziarno terenu  → kontynenty, góry, wilgotność, temperatura, biomy
 ├─ ziarno rzek    → globalna sieć rzek (liczona raz, zapisana)
 ├─ ziarno fauny   → gatunki planety
 ├─ ziarno wraku   → czy jest, gdzie, jaki wariant
 └─ ziarno kafla   = hash(ziarno planety, współrzędne kafla, poziom) → szczegóły lokalne, stada, skały, drzewa
```

- **Nie każda gwiazda ma planetę:** ziarno decyduje (propozycja: 20–30% układów), żeby znalezienie świata było
  nagrodą.
- Hash na **liczbach całkowitych** — identyczny wynik w PHP i JS (warunek sprawdzania na serwerze).

## 4. Parametry planety (z gwiazdy i ziarna)

- **Typ gwiazdy** (jest już w grze — „Fotograf gwiazd”) → odległość strefy zdatnej do życia, barwa światła,
  **barwa roślinności** (pod czerwonym karłem ciemna, prawie czarna; pod żółtą zielona).
- Rozmiar (realistyczny: rzędu planet ziemskich), nachylenie osi (pory roku), poziom morza (udział lądów),
  średnia temperatura i wilgotność (dla wzorca umiarkowanego — w wąskich widełkach), liczba i wielkość
  kontynentów, „szorstkość” gór.

## 5. Poziomy widoku i skanu

| Poziom | Gracz widzi | Dokładność | Jak liczone |
|---|---|---|---|
| **Orbita** | kontynenty, oceany, czapy lodowe, pasy chmur | km – dziesiątki km | kilka oktaw szumu na kuli |
| **Skan spod chmur** | zarysy rzek, lasy, pola/łąki, góry, bagna, pustki | dziesiątki – setki m | dodatkowe oktawy + mapy temperatury i wilgotności → biomy; rzeki z zapisanej sieci |
| **Po lądowaniu** | ścieżki, skały, drzewa, krzewy, potoki, zwierzęta, ślady | metry (izometria) | kafle doliczane wokół gracza w zasięgu skanu |

- Po lądowaniu nie istnieje „cała planeta” — tylko kafle wokół gracza; nowe się dolicza, stare zapomina.
- **Mgła = zasięg skanu** (jak w makiecie DT-4): czego nie zeskanowano, tego się nie liczy i nie rysuje.
- To, co gracz zeskanował, zapisuje się (drzewo czwórkowe: duże kafle z orbity, coraz mniejsze przy ziemi),
  więc mapa odkryta przez gracza zostaje.

## 6. Teren — kolejność wyliczania

1. **Szum na kuli** (3D, bez szwów na biegunach i krawędziach), wiele oktaw, zniekształcanie dziedziny →
   naturalne linie brzegowe i kontynenty.
2. **Wysokość:** kontynenty + pasma gór (grzbiety) + wzgórza; poziom morza z parametrów.
3. **Klimat:** temperatura (szerokość geograficzna, wysokość, oś), wilgotność (odległość od morza,
   cień opadowy gór).
4. **Biomy** z temperatury × wilgotności × wysokości: las, łąka/step, bagno, tundra, góry, plaża, jezioro.
5. **Rzeki** — jedyna rzecz globalna: zgrubna sieć spływu po całym globie liczona **raz** (przy pierwszej wizycie
   na planecie) i zapisana; niższe poziomy tylko ją dorysowują, wyginają i dokładają dopływy.
6. **Szczegóły lokalne** w kaflach: skały, drzewa, krzewy, ścieżki zwierząt, kamienie w korycie.

Technika: współrzędne lokalne względem miejsca lądowania (precyzja liczb przy planecie wielkości Ziemi);
liczenie kafli w osobnych wątkach przeglądarki (Web Workers), żeby obraz nie przycinał.

## 7. Fauna

- **Gatunki z ziarna** (6–15 na planetę): budowa (nogi, szyja, ogon, pancerz, skrzydła), rozmiar, ubarwienie
  dopasowane do biomu i światła gwiazdy, dźwięk, zachowanie. Rysowane kodem (bez plików grafiki).
- **Ekologia z biomu:** stada roślinożerców na otwartych terenach, pojedyncze sztuki w lesie, pustka w wysokich
  górach. Drapieżników ok. 10–20× mniej niż roślinożerców.
- **Zachowanie:**
  - roślinożercy: pasą się, czujnie podnoszą głowy, przy zbliżeniu gracza **uciekają stadem**
    (proste reguły stada: trzymaj się grupy, uciekaj od zagrożenia, nie wpadaj na innych);
  - drapieżnik: podchodzi z wiatrem, obserwuje, atakuje słabszych/samotnych; gracza rzadko.
- **Istnieją tylko wokół gracza** (jak kafle). Kafel zawsze daje ten sam gatunek i podobną liczebność stada —
  świat wydaje się stały, choć w bazie nie ma żadnego zwierzęcia.
- Zapisywane są tylko **odkrycia gatunków** (kto pierwszy, nadana nazwa).

## 8. Wrak — „ktoś tu już był”

### Częstość i własność
- Nie na każdej planecie (propozycja: co piąta dzika planeta).
- Wrak jest **jeden, wspólny**: pierwszy odkrywca trafia do rejestru; dziennik i śledztwo dostępne dla każdego;
  części do odzysku znikają po pierwszym.

### Wykrywanie — ślady rosną z poziomem skanu
| Poziom | Ślad |
|---|---|
| Orbita | słaba anomalia magnetyczna (tylko dobrym skanerem) |
| Spod chmur | zbyt prosta linia w lesie (stary pas zniszczeń porośnięty młodszymi drzewami), polana w złym miejscu, metaliczny błysk w korycie |
| Lądowanie | odłamki niesione rzeką (gracz idzie w górę rzeki), wypalona ziemia, zwierzęta omijające miejsce |
| Dokładny skan | sam wrak — pod koroną drzew, w mule delty, pod osuwiskiem albo w jaskini |

Położenie z ziarna, zawsze nieoczywiste — nagroda za uważne skanowanie, nie za szczęście.

### Warianty (z ziarna)
- **Zwiadowca Starej Republiki** sprzed stuleci — zarośnięty, dane szczątkowe, stare mapy nawigacyjne.
- **Uciekinierzy po rozkazie 66** (3 BBY!) — grób, miejsce medytacji w jaskini, ukryty holocron; bardzo rzadki,
  ewentualnie do przejęcia przez MG.
- **Posterunek separatystów z Wojen Klonów** — uśpione droidy bojowe, które mogą się obudzić (walka).
- **Przemytnicy** — skrytka z towarem i dług, o który ktoś wciąż się upomina.
- **Statek kolonizacyjny, który nie doleciał** — ślady obozu, ścieżki, próby upraw, potem cisza.

### Główny twist: drapieżniki nie są stąd
Wrak to frachtowiec z egzotycznymi zwierzętami (np. dla menażerii Hutta). Klatki pękły, drapieżniki się rozeszły —
dlatego są rzadkie. Gracz może to odkryć: drapieżniki trzymają się okolic wraku; manifest ładunku w dzienniku
pokładowym; skan biologiczny pokazuje, że nie pasują do ekosystemu (inna biochemia, tutejsze zwierzęta się ich
nie boją).

### Wrak = małe śledztwo w przeszłości
Czarna skrzynka, dziennik, datapady załogi, ślady obozu. Treści pisze **moduł AI** (szablony szczegółowe,
w pola wchodzą tylko dane z ziarna — jak w śledztwach droida), raz, przy pierwszym odkryciu. Droid wyłapuje
słowa kluczowe, gracz odtwarza: kto przeżył, dokąd poszli, co się z nimi stało → trop prowadzi dalej w teren
(obóz, grób, jaskinia).

### Nagrody
Części do odzysku (wartość w ekonomii gry), komputer nawigacyjny ze współrzędnymi kolejnego świata
(łańcuch odkryć), wyczyny („Odkrywca”, „Archeolog”), przy wariancie Jedi — przedmioty fabularne dla MG.

## 9. Co trafia do SQL (szacunki)

| Dane | Rozmiar |
|---|---|
| parametry planety (ziarno, klimat, morze, biomy, barwa) | ok. 0,5 KB |
| sieć rzek (liczona raz, przy pierwszej wizycie) | ok. 50–300 KB |
| skany gracza na planecie (drzewo czwórkowe) | ok. 5–50 KB na gracza |
| zmiany graczy (wydobyte złoża, bazy, wybite gniazda) | bajty na zmianę |
| odkrycia: planety, gatunki, wrak, nadane nazwy | bajty na wpis |
| stan wraku (odkryty przez, splądrowany, treści AI) | kilka–kilkadziesiąt KB |

**Planeta wielkości Ziemi ≈ 0,1–0,5 MB w bazie.** Dla porównania zapis całości: przy 1 km ≈ 0,5 GB,
przy 100 m ≈ 51 GB, przy 1 m ≈ 510 TB — dlatego tylko ziarno. Tysiące gwiazd z potencjalnymi planetami
nic nie ważą, dopóki nikt tam nie poleci.

## 10. Kolejność prac (prototyp)

1. **Wspólne jądro z ziarnem:** hash całkowitoliczbowy, szum na kuli, losowanie — identyczne w JS i PHP.
2. **Podgląd spod chmur jako płaska mapa (narzędzie MG):** wpisujesz ziarno / wybierasz gwiazdę → widać lądy,
   góry, biomy, rzeki. Do strojenia parametrów. *(1–2 tyg. razem z p. 1 — pierwszy widoczny efekt.)*
3. **Lądowanie w izometrii:** kafle wokół gracza, teren, roślinność, mgła skanu. *(3–5 tyg.)*
4. **Fauna:** gatunki z ziarna, stada uciekające przed graczem, rzadkie drapieżniki.
5. **Wrak:** ślady na poziomach skanu, odkrycie, dziennik przez moduł AI, nagrody.
6. **Zapis w SQL i sprawdzanie na serwerze** (skany, odkrycia, łup).
7. **Glob z orbity** — na końcu (najładniejszy, najmniej grywalny).

Całość do działającego prototypu: ok. 2–3 miesiące, ok. 8–12 tys. linii kodu, SQL +20–50 KB.

## 11. Otwarte pytania

1. Jaki odsetek gwiazd ma dziką planetę? (propozycja 20–30%)
2. Odkrycia i nazywanie (planety, gatunki, rzeki) — część gry? Kto ma prawo nazwać?
3. Gracz pieszo czy też pojazdem (wpływa na zasięg rysowania)?
4. Kto ląduje: postać gracza, droid, drużyna? Tryb wieloosobowy na żywo — tak/nie?
5. Walka (drapieżniki, droidy z wraku): turowa czy w czasie rzeczywistym? (rekomendacja: turowa, serwer
   sprawdza każdy ruch — bezpieczna dla ekonomii)
6. Jak często wrak (propozycja co piąta planeta) i czy MG ma wgląd / przejmuje rzadkie warianty (Jedi)?

## 12. Wyprawa wieloosobowa i podpięcie do gry

**Stan (30.11.2026):** prototyp `narzedzia/planety/prototyp/index.html` (wzory terenu w osobnym pliku, rozdz. 29) obsługuje
wyprawę kilku graczy. Jednym statkiem desantowym ląduje oddział 12 szturmowców: miejsca 0–7 piesi, 8–11 na
śmigaczach. Każdy gracz prowadzi inne miejsce (wybór w panelu „Szturmowiec”), wolne miejsca to NPC stojący
w szyku. Po zmianie miejsca porzucony szturmowiec zostaje tam, gdzie stał (śmigacz też).

**Co jest wspólne, a co liczy każdy sam.** Teren, roślinność, skały i przebieg desantu każdy liczy z ziarna,
więc przez sieć idą tylko pozycje: gracz (x, y, prędkość, kierunek), śmigacz (x, y, kąt), czy jedzie, rola,
czy trwa jeszcze desant. Cudzych szturmowców rysujemy z przewidywaniem po prędkości i wygładzaniem.
Holomapa pokazuje innych graczy na zielono. Skan, próbki i odkryta mapa są na razie osobne dla każdego.

**Dwa łącza (ten sam kształt wiadomości):**

| Łącze | Kiedy | Jak |
|---|---|---|
| serwer gry | prototyp otwarty z serwera gry (`…/narzedzia/planety/…`) i gracz zalogowany w datapadzie | `api/planety.php`, ok. 4 stany na sekundę |
| karty przeglądarki | bez serwera (artefakt, plik z dysku), albo brak logowania / migracji | `BroadcastChannel`, ok. 10 stanów na sekundę |

Adres API można też podać przed skryptem: `window.PLANETY_API = '/api/'`.

**API (`api/planety.php`, migracja `117_planety_wyprawy.sql`):**

- `POST api/?a=wyprawa_dolacz {ziarno, slot, rola}` dołącza do wyprawy na tę planetę (aktywna w ostatnich
  30 min) albo zakłada nową. Zwraca `{wyprawa, slot, start_s, gracze}`. Zajęte miejsce: pierwsze wolne,
  najpierw śmigacze. Kto dołącza po 15 s od startu, pomija animację desantu.
- `POST api/?a=wyprawa_stan {wyprawa, rola, stan}` zapisuje własny stan i zwraca pozostałych (z wiekiem stanu
  w ms). Serwer przycina skok pozycji do 160 m/s od ostatniego zapisu, jazdę pozwala tylko na miejscach 8–11.
- `POST api/?a=wyprawa_opusc {wyprawa}`. Miejsce bez stanu przez 15 s i tak się zwalnia.

**Następne kroki podpięcia:**

1. Ziarno z gry zamiast z adresu: `#z<ziarno>` ustawia scena skanu gwiazdy (rozdz. 3, `astro_hash`), wejście
   z datapadu otwiera `narzedzia/planety/prototyp/#z<ziarno>`.
2. Podział pliku na moduły `js/rdzen/planety/*.js` (szum i teren, rysowanie, desant, sieć), gdy jądro hash
   dostanie wspólną wersję w PHP (rozdz. 10 p. 1).
3. Zapis w SQL tego, co ma przetrwać wyprawę: skany i próbki (rozdz. 9), przypisane do wyprawy i konta.
4. Wspólna holomapa oddziału (scalanie odkrytych komórek) i podział ról w oddziale.

## 13. Wrak Jedi koło Zephyrii — cztery poziomy poznania

Zadanie fabularne: kapitan Dave Stingert (ISB-2137) ma odnaleźć planetę, na której dawno temu rozbił się statek
Jedi. Planeta krąży wokół jednej z gwiazd szumu (gwiazd tła z ziarna) w promieniu 40 pc od Zephyrii.

| Krok | Co robi gracz | Co poznaje | Stan |
|---|---|---|---|
| 1 | skok floty do gwiazdy szumu (koniec skoku do 1 pc od niej) | gwiazda trafia do `gwiazdy_katalog`: ISK, klasa, liczba dzikich planet | gotowe (migracja 118) |
| 2 | „Orbita planety N” w karcie punktu mapy przy skatalogowanej gwieździe | skan z orbity: kontynenty i morza (dysk 20 km), anomalia metalu | gotowe (prototyp) |
| 3 | wskazanie lądu i „Ląduj tutaj” | skan spod chmur w czasie zejścia: rzeki, morza, lasy, góry (koło 4 km), blizna po upadku | gotowe (holomapa) |
| 4 | szturmowcy na powierzchni | widok z oczu, skaner naziemny (sygnał metalu), wrak z bliska | gotowe (prototyp) |

**Wejście z gry:** karta pustego punktu mapy pyta `api/?a=gwiazda_szumu&x=&y=`. Jeśli w promieniu 1 pc jest
skatalogowana gwiazda, pokazuje jej dzikie planety; przycisk otwiera `narzedzia/planety/prototyp/#z<ziarno>`. Żeton w nie jest już w adresie: daje go serwer (rozdz. 22).
Żeton w: na planecie z wrakiem `proto_hash(z, w, 77) % 7 = 0`, na innych losowy, który tego nie spełnia, więc adres
nie zdradza wraku wprost. Dojście do wraku zgłasza `wrak_zglos` (pierwszy znalazca w `planety_wraki`). W
grze wieloosobowej pierwszy lądujący zabiera oddział: pozostali lądują w tym samym miejscu, spóźnieni dołączają
na powierzchni.

**Gwiazdy szumu na serwerze:** `api/gwiazdy_tla.php` to wierna kopia `js/rdzen/gwiazdy_tla.js` (wersja 1).
Zgodność sprawdza `sh narzedzia/planety/test_gwiazdy_tla.sh [x y R]`. Dzikie planety ma ok. 35% gwiazd F, G, K, M
(1–2 planety). Ziarno planety nr n to `gt_hash32(tx, ty, i, 100 + n)`, to samo ziarno dostaje prototyp (`#z…`).
W promieniu 40 pc od Zephyrii jest 19 gwiazd szumu, 10 z nich ma dziką planetę.

**Wrak Jedi:** przy pierwszym użyciu serwer losuje jedną gwiazdę z dziką planetą (dalej niż 3 pc od Zephyrii),
numer planety i ziarno wraku, i zapisuje je w `planety_wraki`. Nikt nie zna miejsca z góry, MG widzi je w
`api/?a=gwiazdy_katalog` (gracz dostaje tylko listę skatalogowanych gwiazd).

**Śledztwo (prototyp, 30.11.2026):** wariant „uciekinierzy po rozkazie 66”. F przy wraku: czarna skrzynka (dziennik
pilota) i datapad padawana → trop obozu ocalałych (przybliżone koło na holomapie, 400–900 m od wraku, przy wodzie).
Obóz: zapadnięte namioty, ognisko, grób pilota, drugi datapad → trop jaskini (najwyższe miejsce do 2,5 km od
obozu). Jaskinia: miejsce medytacji i holokron (przedmiot fabularny dla MG, zapis `wrak_zglos {co: 'holokron'}`,
migracja 119). Imiona, nazwa statku, kierunki i odległości z ziarna; treści z szablonów (docelowo moduł AI).

## 14. Sygnał awaryjny, kartridż nasłuchu i skok w nieznane

Wejście w zadanie wraku Jedi z gry (30.11.2026). Kod: `api/nasluch.php`, `js/aplikacje/nasluch.js`, migracja 120
(wymaga 117–119).

**Artefakt:** kapitan Dave Stingert (ISB-2137) dostaje kartridż ISB NS-12 (wiersz w `nasluch_moduly`, wstawiany
migracją). Na pulpicie HOLOLINK pojawia się pulsujący kafelek „Kartridż”; dotknięcie uruchamia instalację
(wymuszona instalacja z podpisem ISB, wtrącenie ZPH, kalibracja) i na pulpicie zostaje aplikacja **Nasłuch**. MG
widzi aplikację zawsze i może przyznać kartridż innemu kontu (panel „Mistrz Gry” w aplikacji).

**Sygnał:** wrak nadaje cichutki sygnał awaryjny, który ginie w szumie galaktyki. 12 parametrów, liczby całkowite,
w czterech etapach:

| Etap | Parametry (zakres) |
|---|---|
| Nośna | częstotliwość 1000–9999 MHz, szerokość pasma 1–250 kHz, polaryzacja 0–359° |
| Demodulacja | indeks modulacji 1–99, szybkość symboli 10–9999 Bd, przesunięcie fazy 0–359° |
| Dekodowanie | kod rozpraszający 1–4095, głębokość przeplotu 1–256, korekcja błędów 1–64 |
| Odszyfrowanie | klucze A, B, C 0–999 |

Właściwe wartości wynikają z ziarna wraku (`proto_hash(ziarno, i, 1301)`) i nie wychodzą do gracza. Jakość
parametru: szeroki stok (słychać, że gdzieś tu jest) razy ostry szczyt (pomyłka o 1 obniża jakość do 87,5%).
Etap pokazuje jakość, dopiero gdy poprzednie razem trzymają co najmniej 35%; wcześniej widać „szum”. Treść
wiadomości wyłania się z zakłóceń wraz z jakością, cyfry i nazwa gwiazdy dopiero po dokładnym ustawieniu
wszystkich 12. Wtedy serwer podaje nazwę gwiazdy, numer planety i pozycję z błędem 0,3–0,6 pc (zaokrągloną do
0,1 pc), a aplikacja otwiera mapę w tym punkcie.

**Skok w nieznane:** punkt mapy poza znanym układem ma opcję „Skok w nieznane” (zwykły skok floty na
współrzędne). Po wyjściu ze skoku czujniki (`czujniki_po_skoku`, ok. 1 pc):
- gwiazda szumu w zasięgu trafia do katalogu, karta punktu pokazuje jej dzikie planety („Orbita planety N”);
- planeta z bazy, której konto nie zna (zastrzeżona, bez wpisu w `planety_widocznosc_konta`), staje się
  widoczna dla wszystkich kont jednostki — ta sama procedura co dla gwiazdy szumu;
- nic w zasięgu: wpis „Pusta przestrzeń”.
Wszystko trafia do dziennika czujników (`czujniki_odkrycia`, w aplikacji Nasłuch). Skok w punkt w studni ukrytego
układu nie jest już odrzucany z błędem 403 (to zdradzało, że coś tam jest): komputer prowadzi go jak w pustą
przestrzeń, a po wyjściu automat chwyta orbitę i czujniki dodają układ do map. Ponieważ odkodowana pozycja ma
błąd do 0,6 pc, a skok ma własny rozrzut, nie każdy skok kończy się odkryciem; wtedy trzeba skoczyć jeszcze raz.

## 15. Presety planety i holomapa bez granicy

**Holomapa (30.11.2026):** pamięć mapy to kafelki 2 × 2 km (256 × 256 komórek po 8 m) zakładane tam, dokąd gracz
dotrze. Skan spod chmur lądownika obejmuje tylko koło 4 km wokół lądowiska (dalej statek nie ma zasięgu), ale
wszystko, co gracz zobaczy albo przeskanuje dalej, zostaje na holomapie. Przesuwanie widoku sięga do granic
poznanego obszaru z zapasem 1 km.

**Presety:** cztery kategorie po 12 stopni. Bez wyboru stopnie wynikają z ziarna planety; na orbicie panel
„Presety planety” pozwala je zmienić, a wybór trafia do adresu (`&k= &b= &l= &g=`). Udziały są kalibrowane z 3000
próbek dysku planety (poziom morza, próg wilgotności lasu, próg maski gór), więc stopień daje zawsze podobny
wynik niezależnie od ziarna.

| Stopień | Kontynenty (k) | Linia brzegowa (b) | Las (l) | Góry (g) |
|---|---|---|---|---|
| 1 | jeden duży kontynent otoczony wodą | niemal gładka | pustynia, lasu niemal brak (jak Tatooine) | niemal równa |
| 2–6 | 2…6 kontynentów | coraz mniej gładka | od stepu do łąk i lasów | od pagórków do umiarkowanie górzystej |
| 7 | siedem kontynentów (typ ziemski) | losowa: od gładkiej do poszarpanej, zmienna w terenie | pół na pół | górzysta |
| 8 | wiele średnich lądów wśród oceanów | wyraźnie wcięta | lasy przeważają | dużo gór |
| 9 | bardzo dużo lądów różnej wielkości | zatokowa | gęste lasy, polany | przeważają góry |
| 10 | mrowie dużych wysp | poszarpana | puszcza z polanami | wyżyny i góry |
| 11 | setki wysepek | mocno poszarpana | prawie sama puszcza | prawie same góry |
| 12 | mrowie malutkich wysepek, wiele wulkanicznych | bardzo poszarpana, fiordy | cały glob w lesie (jak Endor) | niemal same góry |

Udział lądu w dysku: 30–35% dla stopni 1–9, 25% (10), 12% (11), 6% (12). Las: od 0,5% do 98% lądu (stopnie 1–2
bez bagien, z piaszczystym stepem). Góry: od 0 do 92% lądu (pasmo = wyżyna z graniami). Kontynenty 1–7 to plamy
wokół środków rozstawionych z ziarna, zniekształcone szumem; 8–12 coraz drobniejszy szum, przy 11–12 stożki
wulkaniczne z kraterem. W grze wieloosobowej presety z adresu nie są jeszcze przekazywane innym graczom (ten sam
adres = ta sama planeta).

## 16. Dowodzenie z ISD: rozkazy dla całego oddziału

Po desancie gracz jest na mostku ISD („ISD Walako”, na orbicie prosty klin z podpisem i linią łącza) i dowodzi
całym oddziałem. Pojedynczym szturmowcom nie wydaje się rozkazów. Klawisz **V** (albo przycisk) przejmuje sterowanie
szturmowcem wybranym w panelu „Szturmowiec”; ponowne V albo oddalenie widoku wraca na mostek, a szturmowiec do grupy.

**Rozkazy ogólne** to ikony w panelu „Łączność” (klawisze 1–9 i 0):

| Nr | Rozkaz | Co robi grupa |
|---|---|---|
| 1 | Marsz do punktu (także prawy przycisk myszy) | zbiórka w bloku, potem kolumna czwórkami po śladzie czoła; po 2 skutery na szpicy, w środku i z tyłu |
| 2 | Przeczesać teren | dochodzi na skraj koła o promieniu 85 m i przechodzi je raz jedną tyralierą (ok. 165 m, dwa rzuty); każda drużyna ma swój pas |
| 3 | Kordon wokół statku | wraca pod prom i staje kręgiem 30 m, skutery 5 m dalej; sektor i 2 E-Weby na drużynę |
| 4 | Obrona okrężna tutaj | krąg 24 m w obecnym miejscu (przy bazie 34 m wokół całej bazy, tuż przy promie kordon 30 m), sektor i 2 E-Weby na drużynę, dowodzenie w środku |
| 5 | Rozproszyć się i kryć za osłonami | każdy za najbliższym drzewem albo skałą do 40 m od środka grupy, najwyżej dwóch na osłonę, po stronie środka, przodem na zewnątrz i na kolanie; bez osłony: pojedynczo w odstępach 12–25 m; skutery 28 m od środka, dowodzenie w środku |
| 6 | Skan terenu z miejsca | stoi bez ruchu do końca skanu (600 m) |
| 7 | Baza z nadajnikiem dalekiego zasięgu | stawia w miejscu postoju generator, skrzynie i maszt 9 m z anteną talerzową (rozdz. 27); w demie 30 s |
| 8 | Powrót pod prom | zbiórka przy rampie |
| 9 | Za prowadzonym szturmowcem | idzie za szturmowcem, którego prowadzi gracz |
| 0 | Stój | zatrzymuje się od razu, bez narady |

Rozkazy 1 i 2 wymagają wskazania miejsca: na terenie, na zdjęciu z orbity, na kuli albo na holomapie.

**Namysł.** Rozkaz dociera łączem po ok. 1,2 s. Oddział staje i naradza się, zwykle 8–15 s. W tym czasie liczy trasę
(A* po siatce terenu, porcjami na klatkę): omija głęboką wodę i urwiska, a las, bagno, bród i stromizna kosztują
więcej. Kwestie w dymkach i dzienniku łączności to szablony z danymi tej trasy (długość, obejście, podejścia, udział
lasu, brody) i pory dnia. Gdy celu nie da się osiągnąć, grupa mówi o tym i podchodzi najbliżej, jak się da. Cel na
głębokiej wodzie przenosi się na brzeg do 150 m albo rozkaz jest odrzucany.

**Zawsze w grupie.** Wszyscy trzymają miejsca w szyku wokół wspólnej kotwicy. Przed marszem i po nim grupa zbiera się w bloku. Kotwica zwalnia, gdy ludzie zostają z
tyłu, i staje, gdy ktoś jest dalej niż 20 m od swojego miejsca. Po 20 s czekania grupa raz zmienia trasę, a potem
melduje, że nie utrzyma szyku (w czasie przeczesywania po 45 s pomija fragment). Kto przez 2 s się nie przesunie, przez 2,5 s
przeciska się między drzewami, ale nigdy przez ludzi ani bryły (`bryla`: prom, iglo, płyta z anteną, skrzynie, panel, lampa).
Bryły wszyscy obchodzą łukiem (`omijaBryly`), a kto znalazł się w środku, bo baza tam stanęła, wychodzi (`wyjdzZBryly`). Gdy to nie pomoże, a miejsce jest dalej niż 15 m, wraca na 12 s do środka grupy;
w postoju zostaje tam, gdzie stoi. Marsz 3,4 m/s, przeczesywanie 1,8 m/s. Grupa odkrywa holomapę swoimi oczami.

**Pełny Sentinel: załoga skanująco-poszukiwawcza.** Na powierzchnię schodzi 75 ludzi: 6 drużyn po 12 i 3 osoby
dowodzenia. Sześć osób jedzie na skuterach 74-Z (miejsca 8–13). Pierwszy pieszy drużyny nią dowodzi; w naradzie
mówią dowódca i dowódcy drużyn. Załoga promu (5 osób) zostaje na pokładzie. Miejsca 0–11
(drużyna 1) mogą prowadzić gracze, zgodnie z API; pozostałe 63 osoby to NPC. Wyjście z rampy trwa ok. 23 s: piesi
spoza pierwszej ósemki schodzą trzema strumieniami.

**E-Weby:** 12, po 2 na drużynę. Rozstawiają się przez 4 s w kordonie i obronie okrężnej, a przed wymarszem są
składane. To na razie element obrazu i meldunku, bez walki. Rysunek jest własny i uproszczony (trójnóg i działo).
Strzelec rozstawionego E-Webu klęczy przy działku (poza `kuca` w `rysujPostac`).

**Zachowanie w postoju** (`rozgladanie`): kto stoi, co 1,4–5,4 s rozgląda się: patrzy przed siebie, obraca głowę ku
patrzącemu albo przez ramię, a co piąty raz na chwilę odwraca się w drugą stronę. Na naradzie patrzy głównie na mówiących.
Strzelcy E-Webów i kryjący się za osłoną obracają tylko głowę, nie odwracają się od swojego sektora.

**Naramienniki:** dowódca drużyny ma pomarańczowy naramiennik, dowódca oddziału czerwony, dwie pozostałe osoby
dowodzenia czarny (`paletaZ`). Widać je też na skuterach.

**Wydajność:** piesi NPC są rysowani z gotowych klatek tej samej postaci (12 faz kroku), a miejsce w szyku liczy się
raz na krok. W oknie 1024 × 768 klatka przy 75 postaciach to ok. 6–7,4 ms (przy 12 ok. 4,4 ms).

W grze wieloosobowej rozkazy i ruch NPC są na razie lokalne, a graczy z sieci rozkazy nie ruszają.

## 17. Doba planety: dzień i noc

W grze dzień i noc wynikają z cyklu planety na serwerze, a czas płynie normalnie (rozdz. 29). Skrócona doba i
przyspieszenie 40× opisane niżej działają tylko w demo, w edytorze i w podglądzie MG.

Słońce wędruje wzdłuż osi x świata: 60 km na osi x to pełna doba różnicy czasu słonecznego, więc na dysku orbity
(20 km) widać około trzeciej części doby i przesuwający się terminator. Jedna doba planety (P.doba godzin, 18–37)
trwa P.doba minut gry; zegar jest wspólny (czas rzeczywisty + przesunięcie). Na orbicie czas płynie 40× szybciej,
więc gracz widzi obrót planety i może poczekać, aż miejsce lądowania wejdzie w noc albo w dzień. Przy znaczniku
lądowiska widać godzinę lokalną i porę dnia. Lądujący pierwszy przekazuje zegar pozostałym (BroadcastChannel;
przez API jeszcze nie).

Noc na powierzchni: ciemnoniebieska zasłona, światło tylko z latarek (hełm gracza i NPC, reflektor śmigacza przed
nim, światła lądownika); o świcie i zmierzchu pomarańczowa poświata. Zasięg wzroku i odkrywania holomapy w nocy
spada o połowę. W panelu: czas lokalny i pora dnia.

## 18. Planeta jako kula (orbita)

Teren pokrywa całą planetę: mapa świata ma 64 km długości (oś x, zawija się) i 32 km szerokości (oś y, od bieguna
do bieguna), rzut walcowy. Kontynenty stopni 1–7 to czapy wokół środków na kuli (bez szwu i zniekształceń przy
biegunach), szum płaski zszywany jest na pasie 2,5 km przy brzegu mapy. Przy biegunach czapy lodowe (bez lądowania).
Kalibracja presetów liczy próbki równomiernie na kuli.

Widok z orbity: skan do tekstury 768 × 384 (≈ 83 m na piksel), z której liczona jest kula w rzucie ortograficznym.
Przeciąganie myszą obraca kulę, kółko zmienia przybliżenie (rozdz. 21), siatka południków i równoleżników co 30°, oświetlenie
słońcem nad równikiem (dzień, zmierzch, noc). W rogu płaska mapa obu półkul z ramką widoku; kliknięcie w nią
obraca kulę w to miejsce. Kliknięcie (bez przeciągania) na lądzie wybiera lądowisko.

## 19. Średnica, doba, księżyce i planeta-miasto

Generator (przycisk „Presety planety” na orbicie) ma sekcję Planeta. Wartości trafiają do adresu, a bez wyboru
wynikają z ziarna:

- **Średnica** 1 000–40 000 km (`&d=`, z ziarna 6 000–20 000). Skala gry: 12 742 km ≙ 64 km obwodu świata, więc
  planeta o średnicy 9 000 km ma 45 km obwodu, a 20 000 km ma 100 km.
- **Doba** 4–200 h (`&t=`, z ziarna 18–37).
- **Księżyce** 0–6 (`&m=`, z ziarna 0–3). Krążą wokół kuli po orbitach nachylonych do równika. Te za planetą
  są nią zasłonięte, a jasna strona każdego jest zwrócona ku gwieździe.

**Planeta-miasto** (`&c=1`) zastępuje kontynenty rejonami:

- **Rejony.** Siedem rodzajów: mieszkalny, przemysłowy, handlowy, rozrywkowy, elitarny, administracyjny i portowy.
  To komórki Voronoja z ziarna, zawinięte w długości, z pofalowanymi granicami. Wielkość rejonów ustawia się
  stopniami 1–12 (`&r=`), od około 14 km do 1,6 km.
- **Zabudowa** 5–100% powierzchni planety (`&u=`). To szum skalibrowany próbkami na kuli. Na zabudowanym terenie
  grunt jest wyrównany, a góry spłaszczone do 40%.
- **Morza i oceany** (`&o=`) w jednym z dwóch wariantów:
  - `0`: planeta bez mórz. Poziom morza spada pod najniższe dno, a dawne dna stają się nizinami.
  - `1`: zabudowana część mórz leży na platformach 2 m nad wodą, z uskokiem na brzegu zabudowy. Reszta zostaje wodą.
- **Teren pod miastem.** Presety terenu nadal działają: teren wychodzi w parkach i na obszarach niezabudowanych.

**Z orbity** zabudowa ma barwę rejonu. Po nocnej stronie świeci rozproszonymi światłami, a ich gęstość zależy od
rejonu: rozrywkowy i handlowy świecą najjaśniej.

**Na powierzchni:**

- **Ulice.** Siatka ulic co 16 m (jezdnia 4 m), chodniki w barwie rejonu, platformy w odcieniu stali.
- **Budynki.** W każdym kwartale stoi najwyżej jeden budynek, chyba że kwartał jest placem. Budynek to
  prostopadłościan o boku 7–11 m. Wysokość zależy od rejonu: przemysłowy i portowy do 15 m, elitarny do 52 m.
- **Okna.** Okna są co piętro (3,4 m). Nocą świeci ich część, a w rejonie rozrywkowym pod dachem świeci neon.
- **Latarnie.** Stoją na skrzyżowaniach.
- **Noc.** Zasłona nocy jest wycinana w oknach. Budynki zasłaniają okna dalszych budynków i światło latarni.
- **Kolizje.** Budynki blokują pieszych, NPC i śmigacz także w turbo.
- **Kolejność rysowania.** Postać przed ścianą lub za nią jest rysowana względem prostopadłościanu, a nie jego
  środka. Budynek zasłaniający gracza robi się półprzezroczysty.
- **Rośliny.** Na zabudowie nie rosną drzewa.
- **Mapy.** Holomapa i skan spod chmur pokazują zabudowę w barwach rejonów.

Ograniczenia: rejony nie mają jeszcze własnej zawartości (sklepy, NPC cywile) i nie wpływają na fabułę. Ustawienia
generatora nie są wspólne w grze wieloosobowej.

### 19.1 Wzór: Coruscant

Wzór `&p=1` (w generatorze: „Wzór planety”) ustawia planetę według danych z Wookieepedii (starwars.fandom.com,
hasło Coruscant). Wygląd jest rysowany kodem, a z encyklopedii pochodzą tylko liczby i nazwy:

- **Dane planety:** średnica 12 240 km, doba 24 h, rok 368 dni, grawitacja standardowa 1 G, ok. 1 biliona
  mieszkańców, współrzędne galaktyczne 0, 0, 0.
- **Księżyce:** Centax-1, Centax-2, Centax-3 i Hesperidium.
- **Gwiazda:** Coruscant Prime. Źródło nie podaje jej typu, więc przyjęto żółtą (G).
- **Powierzchnia:** ekumenopolis, 100% zabudowy, bez mórz, czapy lodowe przy biegunach (według infoboksu woda
  powierzchniowa jest w lodzie).
- **Nazwane dzielnice:**
  - Dzielnica Federalna (Senatu), administracyjna;
  - 500 Republica, elitarna;
  - Dzielnica Verity, administracyjna;
  - Dzielnica Rozrywki Uscru;
  - Coco Town, handlowa;
  - Sektor Starego Rynku;
  - The Works, przemysłowa, trzy komórki.

  Pozostałe rejony to sektory z ziarna (litera i numer).
- **Plac Monument:** w Dzielnicy Federalnej, ze szczytem Umate, ostatnią górą wystającą ponad miasto.
- **Bez wraku Jedi.**
- **Orbita:** startuje nad Dzielnicą Federalną, a nazwy dzielnic są wypisane na kuli.

Poziomy miasta (budynki do ok. 6 km) są w prototypie umowne: wysokość budynków ma skalę gry.

## 20. Instalacja w grze (tylko gra właściwa)

Wszystko z tego dokumentu działa tylko w grze właściwej (baza `hololink`). Instancje, takie jak „Od Proklamacji”
z OPEN TTD (`hololink_i1`), tego nie dostają:

- **SQL:** do wykonania w phpMyAdmin w bazie `hololink`: `SQL/hololink/025`–`028` (kopie migracji 117–120)
  i `030` (migracja 122, odkrycia planet).
  W `SQL/hololink_i1/` tych numerów nie ma.
- **Serwer:** `api/index.php` obsługuje akcje planet i nasłuchu tylko, gdy `instancja_kod() === null`. W `api/floty.php`:
  - czujniki po skoku działają tylko w grze właściwej;
  - skok w nieznany układ w instancji kończy się jak dawniej odmową 403.
- **Przeglądarka:**
  - aplikacja Nasłuch i kafelek kartridża pojawiają się tylko bez instancji (`zegarSwiata().instancja`);
  - na mapie „Skok w nieznane” i karta gwiazdy szumu też pojawiają się tylko bez instancji.
- **`api/schema.sql`** zawiera tabele 117–120, więc nowa instancja założona ze schematu je ma, ale bez kodu,
  który by ich używał.
- **Generator gwiazd tła** w PHP odpowiada wersji 2 z `js/rdzen/gwiazdy_tla.js` (środek galaktyki 0, −2131,4).
  Test zgodności: `narzedzia/planety/test_gwiazdy_tla.sh`.

## 21. Ciągły zoom: od całej planety do oddziału

Kółko (albo `+` / `−`) płynnie prowadzi od szturmowców do całej planety i z powrotem, także po lądowaniu. Domyślnie
**kółko w górę = wyżej**, aż do całej planety; przycisk „Kółko w górę” w panelu odwraca kierunek (zapis w przeglądarce).

| Poziom | Obraz |
|---|---|
| cała planeta | kula z rozdz. 18, ISD, łącze i znak oddziału |
| zdjęcie z orbity | kafelki 64 × 64 px liczone z tego samego wzoru terenu (2–128 m na piksel), znaki, trasa i cel rozkazu |
| powierzchnia | izometria, dymki narady, trasa na ziemi |

- Widok ma jedną skalę (piksele na metr) i jeden środek. Sąsiednie poziomy przenikają się. Zdjęcie leży płasko
  przy kuli, a przy powierzchni obraca się i pochyla jak izometria.
- Z mostka widok przesuwa przeciąganie albo WASD, a **C** wraca do oddziału. Symulacja działa na każdym poziomie;
  teren koło grupy liczy się także poza kadrem, żeby szturmowcy omijali drzewa.
- Zdjęcie nie pokazuje wraku, obozu ani jaskini. Poza wzrokiem grupy powierzchnia jest przygaszona, a nie czarna.
- Przed lądowaniem też można przybliżyć zdjęcie i wskazać na nim lądowisko. Czas ×40 płynie tylko przed lądowaniem i tylko poza grą (rozdz. 17).

## 22. Odkrycia planet etapami i tryb gry

Dzika planeta w grze jest określana stopniowo. Każdy etap zapisuje pierwszy gracz, a inni widzą ten sam wynik
(`planety_odkrycia`, migracja 122, `api/planety_odkrycia.php`, tylko gra właściwa).

| Etap | Kiedy | Co zostaje zapisane |
|---|---|---|
| 1 | skok kataloguje gwiazdę | gwiazda, nazwa i typ planety, średnica, doba, liczba księżyców, stopnie terenu (gracz poznaje je ze skanu), jednostka i data |
| 2 | pierwszy ukończony skan z orbity | układ lądów oraz udziały lądu, mórz, lodu, lasów i gór; konto i data |
| 3 | pierwsze lądowanie (wymaga etapu 2) | losowe ziarno powierzchni i lądowisko; konto i data |

- Parametry etapu 1 serwer liczy z ziarna planety tymi samymi wzorami co `planeta()` w prototypie. Klasa gwiazdy
  pochodzi z katalogu. Gwiazdy sprzed migracji dostają wpisy przy otwarciu ich karty, z dawną datą i jednostką.
- Rzeźba, rzeki i zasięg lasów wynikają z ziarna planety, bo widać je ze skanu. Od ziarna powierzchni zależą
  rośliny, kamienie, kępy i ścieżki.
- Skan liczy przeglądarka. Serwer odrzuca wynik, gdy udział lądu różni się o ponad 15 punktów od stopnia planety.
- Bez zapisu na serwerze nie ma lądowania. Nieudany zapis skanu jest ponawiany przed lądowaniem.
- Karta punktu na mapie pokazuje etapy 1–3 i odkrywców. Wraku nie pokazuje.

**Tryb gry** (strona z serwera z adresem `#z<ziarno>`): planeta musi być w katalogu. Parametry i żeton z adresu są
pomijane, nie ma „Nowej planety”, presetów ani statystyk rysowania. MG widzi ziarno i statystyki, a przycisk
„Podgląd MG” włącza narzędzia bez zapisu i bez łączności z wyprawą.
**Demo** (plik z dysku albo strona bez ziarna): wszystkie narzędzia, bez API gry. Kanał między kartami działa tylko
w demo, więc demo nie zmieni planety w grze. Nowa planeta nie dziedziczy żetonu wraku. Odświeżenie demo
otwartego z serwera włącza tryb gry (adres ma już ziarno); wtedy trzeba otworzyć stronę bez ziarna.

Błąd w klatce nie zatrzymuje pętli: jego treść pojawia się na ekranie i w konsoli przeglądarki.

## 23. Odkryte układy: w bazie, w oknie i na własnej mapie

**W bazie (migracja 123, `api/planety_uklady.php`).** Skatalogowana gwiazda z dzikimi planetami staje się układem w
`mapa_planety`: kategoria `odkryta`, tryb `wiedza` (`api/widocznosc.php`).

- Planety dostają parametry z ziarna, księżyce, orbitę i rok, a `planety_cykle.gwiazda_typ` klasę z katalogu. Druga
  planeta krąży dalej. `id` jest stałe (od 1 000 000 000), wyliczone z miejsca gwiazdy. Od tej chwili to zwykły układ:
  ma słońce, orbity i studnie grawitacyjne.
- Wiersze powstają przy katalogowaniu. Dla wcześniej skatalogowanych gwiazd tworzy je otwarcie karty albo dodanie do
  mapy. Gwiazda bez planet zostaje w `gwiazdy_katalog`: widać ją w oknie, ale nie da się jej dodać do mapy.
- W układzie podwójnym planety mają dwa słońca, ale klasa drugiego na razie wynika z nazwy planety, nie z katalogu.

**Na mapie** układ widzi tylko MG i konto z wpisem w `planety_wiedza`. Skok nie dodaje go sam. Gdy jednostka, do której
konto ma dostęp, skatalogowała gwiazdę albo była przy niej, karta punktu pokazuje „Dodaj do mojej mapy” (`uklad_dodaj`,
źródło `odkrycie`). Inne konta muszą tam dotrzeć same. Dodany układ ma zwykłą kartę planety z wejściem na orbitę i
można do niego skoczyć po nazwie. Same nazwy nie są tajne: API ich nie wycina, bo karta gwiazdy i widok z orbity
działają przed dodaniem do mapy. Ukryte jest tylko miejsce na mapie.

**W oknie** (`scena_bliskie_gwiazdy`, `rysujBliskieGwiazdy`) widać wszystkie skatalogowane gwiazdy szumu w zasięgu
czujników, czyli do `KATALOG_ZASIEG_PC` = 1 pc. To ten sam zasięg, w którym czujniki katalogują gwiazdę po skoku.

- Kierunki i klasy są prawdziwe. Im bliżej, tym większa i jaśniejsza gwiazda (tarcza z bliska ok. 3,5 razy większa niż
  na granicy zasięgu). Wielkość jest celowo przesadzona, a w układzie podwójnym obok świeci towarzysz.
- Widać je w pustej przestrzeni, przy planecie i w układzie. Własną gwiazdę układu rysuje tam słońce.
- Gwiazd szumu poza zasięgiem okno nie pokazuje. Układy z map galaktyki nadal widać jak dotąd, do 1000 pc.

Gwiazdy z planetami i bez wyglądają tak samo, więc okno nie zdradza planet ani wraku. Dotknięcie pokazuje oznaczenie,
klasę i odległość. Po skoku w pustą przestrzeń w tym zasięgu automat ustawia dziób na najbliższą gwiazdę. Okręt,
który już tam stoi, zachowuje kurs. Tylko gra właściwa. Okno działa też bez migracji 123, ale układy wtedy nie powstają.
Błąd odczytu katalogu trafia do dziennika, a okno pokazuje pozostałe gwiazdy.

## 24. Konsola MG: wygląd powierzchni planet

Zakładka **Planety** w panelu MG (`gm/planety.js`) pokazuje wszystkie planety, które widzi MG: z map galaktyki (np.
Tatooine) i odkryte przy gwiazdach szumu, z wyszukiwaniem i filtrem. Planet zapieczętowanych tam nie ma. „Ustal
powierzchnię” otwiera prototyp jako edytor (`#mg<id>`): „Pokaż zmiany” rysuje planetę, „Zapisz planetę” zapisuje
dokładnie to, co widać. „Usuń ustawienia” w konsoli kasuje zapis MG.

- **Zapis** trafia do `planety_powierzchnia` (migracja 124, `api/planety_mg.php`), po jednym wierszu na planetę z
  `mapa_planety`. Serwer wymaga roli MG przy każdym odczycie i zapisie oraz sprawdza zakresy parametrów.
- **Ziarno** planety z map wynika z jej `id` albo nadaje je MG. Ziarno odkrytej planety wynika z gwiazdy i się nie
  zmienia. Dwie planety nie mogą mieć tego samego ziarna.
- **Odkryta planeta:** ustawienia MG nakładają się przy odczycie (karta, orbita, skan, lądowanie). `planety_odkrycia`
  się nie zmienia, więc skan i lądowanie odkrywcy zostają. Po zmianie terenu mogą do niego nie pasować, o czym
  edytor ostrzega.
- **Planeta z map:** gracz, który widzi ją na mapie, po zapisie MG ma w jej karcie „Orbita planety”. Nie ma etapów
  odkrycia, a ziarno powierzchni równa się ziarnu planety. Gra nie sprawdza, czy okręt gracza jest przy planecie.
- **Okno okrętu** pokazuje teren ustalony przez MG (rozdz. 29).
- **Bez wpływu:** dane planety na mapie galaktyki, czas lotu i gospodarka. Doba ustawiona w edytorze (`t`) też nie zmienia
  obrotu ani dnia i nocy w grze: liczy się doba z cyklu planety. Parametr działa w edytorze i podglądzie MG, a karta
  odkrytej planety nadal go pokazuje.
- **Wrak:** edytor nie dostaje żetonu i nie pokazuje wraku. Położenie wraku zależy od terenu, więc zmiana terenu
  planety z wrakiem go przesuwa, a na samym oceanie wraku nie da się znaleźć.
- Tylko gra właściwa. Zapis MG nie zmienia widoku, który gracz ma już otwarty; zobaczy go po odświeżeniu strony.

**Woda i ląd** (parametr `v`, w demo także w adresie jako `&v=`, tylko planety bez miasta):

| `v` | Planeta | Teren |
|---|---|---|
| 0 | zwykła | lądy i morza według stopnia |
| 1 | 100% lądu | nigdzie niżej niż 1,6 m: bez mórz, rzek, plaż i czap lodowych; las i góry według stopni |
| 2 | 100% oceanu | nigdzie wyżej niż 1,6 m pod wodą: bez wysp i czap lodowych |

Na planecie oceanicznej nie ma gdzie wylądować: prototyp i serwer odmawiają z komunikatem, a skan z orbity działa.
Przy skanie serwer oczekuje wtedy 100% albo 0% lądu. Przy mieście i wzorze nie porównuje udziału lądu.

## 25. Planety questów: w bazie od początku questa

Quest z nową, nieodkrytą planetą zapisuje jej układ w bazie od razu, gdy powstaje (migracja 125,
`api/planety_questy.php`, `quest_planeta_utworz`). Tylko gra właściwa.

- **W bazie** są zwykłe wiersze układu: `mapa_planety`, `planety_cykle` i `planety_gry`, jak w rozdz. 23. `questy_planety`
  łączy quest z planetą i trzyma jej ziarno. Teren liczy z ziarna dopiero przeglądarka gracza.
- **Do odkrycia** układ ma kategorię `nieodkryta` (tryb `mg`). Gracze nie widzą go nawet z wiedzą o planecie albo
  kategorii. MG widzi go na mapie i w konsoli, a wygląd powierzchni ustala po odkryciu.
- **Nazwa** jest do tego czasu losowa. Prawdziwą można wyliczyć z ziarna gwiazdy, więc odpowiedź na pytanie o nazwę
  zdradzałaby, która planeta jest już w bazie.
- **Ruch flot i okno** pomijają nieodkryty układ (`planety_sql_odkryte`), więc jego gwiazda działa jak każda inna
  nieskatalogowana: bez studni grawitacyjnej, orbity i kolizji. Nowe zapytanie o planetę po miejscu na mapie, którego
  wynik może trafić do gracza, też musi używać tego warunku.
- **Odkrycie** jest takie samo jak w rozdz. 23: skok floty do 1 pc od gwiazdy ją kataloguje. Układ dostaje wtedy
  prawdziwą nazwę i kategorię `odkryta`, a na mapę gracz dodaje go sam. Kategorii `nieodkryta` MG nie nadaje ani nie
  zmienia ręcznie.

**Wrak Jedi:** wrak i jego planeta powstają w jednej transakcji, gdy MG przyzna komuś moduł nasłuchu. Gdy ktoś ma już
moduł, powstają przy wczytaniu jego pulpitu. Nowy wrak wybiera gwiazdę spoza katalogu, jeśli taka jest. Wrak
wylosowany wcześniej zostaje w swoim miejscu i dostaje planetę w bazie. Jeśli jego gwiazda jest już skatalogowana,
układ jest od razu odkryty. Miejsca nie ma w plikach repo, zapisuje je serwer. Bez migracji 125 wrak działa jak dotąd.

## 26. Desant: Sentinele i lot liczony przez serwer

Sentinele są wyposażeniem hangaru (`mapa_floty_jednostki.sentinel_liczba`, migracja 126, `api/desant.php`). Każdy ISD
dostaje na początek 4. Każdy Sentinel to osobny desant z własnym lądowiskiem, więc kapitan może wysłać kilka naraz.
Lądowiska muszą leżeć co najmniej 60 m od siebie. Oddziały i ich rozkazy opisuje rozdz. 27. Tylko gra właściwa.

**Warunki.** Okręt jest na orbicie: nie w skoku, locie ani manewrze. Desant jest możliwy na każdej znanej planecie
z powierzchnią. Planeta z map bez ustawień MG dostaje teren z ziarna domyślnego i typu planety, tak jak w oknie okrętu
(`powierzchnia_mapy_ziarno`). Planeta gwiazdy szumu bez wpisu odkrycia dostaje go odtworzonego z gwiazdy
(`planety_okresl`), a desant rusza po skanie z orbity w tej samej konsoli. Ramka kuli dostaje numer planety (`planeta=`),
żeby serwer rozpoznał planetę bez wpisu MG po ziarnie domyślnym. MG może zakazać desantu w konsoli, w zakładce „Planety”. Wtedy odpowiedź brzmi
„Rozkazy mówią wyraźnie: nie desantować się na tej planecie”. Na planecie 100% oceanu nie ma lądowania. Serwer nie liczy
terenu, więc miejsce na lądzie wybiera przeglądarka.

**Lot z orbity**

| Etap | Czas |
|---|---|
| wyjście z hangaru | 2 min |
| dolot na bliską orbitę | zależnie od orbity okrętu (`floty_dolot_minuty`), z bliskiej 0 |
| przelot nad cel | 1–5 min: od miejsca pod okrętem po drugą stronę planety |
| atmosfera i lądowanie | 3 min |

Z bliskiej orbity wychodzi 6–10 min. Dla Sentinela nie używamy lotu w atmosferze z 046: na drugą stronę planety
wielkości Ziemi trwałby prawie dobę. Serwer zapisuje czasy przy starcie, a etap zawsze wynika z nich, więc jest ten
sam dla wszystkich i nie zależy od otwartej gry. Pierwsze lądowanie trafia do katalogu odkryć z czasem dotknięcia
ziemi. Ziarno powierzchni powstaje już przy starcie, żeby można było pokazać podejście.

**Powrót** trwa tyle samo, liczony od bieżącej orbity okrętu. Wymaga okrętu przy planecie i oddziału pod promem
(rozdz. 27). Jeśli okręt odleci, zanim
prom dotrze, prom wraca na lądowisko. Liczy się miejsce okrętu w chwili powrotu, a nie w chwili odczytu.

**Dowodzenie.** Rozkazy wydaje kapitan (dowódca floty okrętu). Gdy jego postaci nie ma na pokładzie, rozkazy wydaje
pierwszy oficer, jeśli sam jest na pokładzie. Wyznacza go kapitan spośród załogi na okręcie (`okrety_zastepcy`). Nie
wybiera go stopień, bo gość, nawet wyższy stopniem, nie dostaje uprawnień bez zgody kapitana. Pozostali na pokładzie i
konta z dostępem do okrętu tylko patrzą. MG może wszystko.

**Konsola „Desant”** (`js/aplikacje/desant.js`) to jedna ikona na pulpicie. Ma ją MG, kapitan, załoga na pokładzie i konto
z dostępem do okrętu z hangarem Sentineli. Wygląda jak konsola okrętu, bez nazw i objaśnień spoza świata gry. Z panelu
wysyła się i zawraca Sentinele, śledzi ich loty i wyznacza pierwszego oficera. Zamknięcie konsoli wraca na mostek i nie
przerywa lotu.

- **Kula** to prototyp w ramce z `?konsola=1` (`KONSOLA`): bez paneli, wyprawy i własnego lądowania, z czasem 1:1. Ładuje
  się od nowa tylko przy zmianie planety albo jej wyglądu. Skan z orbity zapisuje się jak w rozdz. 22.
- **Świeża wersja:** serwer nie wysyła `Cache-Control`, więc przeglądarka długo trzymała starą kulę. Strona prototypu jest
  dlatego na liście w `sw.js`, który zawsze pyta o nią serwer. Porównuje adres bez części po `?` i po `#` (`#z<ziarno>`).
- **Lądowisko:** kula przekazuje konsoli miejsce, w którym prom naprawdę usiądzie (`ladowiskoPrzy`, ta sama reguła co
  w `wyladuj`). Serwer podaje czasy, a prom startuje dopiero po „Wyślij Sentinela”.
- **Łączność** ramki z konsolą (`postMessage`): tylko ta sama domena i dokładnie to okno. Kula wysyła `gotowa`, `skan` i
  `cel`, a konsola `znaczniki` i `bez_celu`. Uprawnienia i warunki sprawdza zawsze serwer.
- **Bez powierzchni w bazie** zamiast kuli widać powód odmowy. Przy zakazie MG kula zostaje, ale nie da się wybrać lądowiska.

Przycisk „Orbita planety” na mapie zostaje, dopóki podgląd oddziału nie trafi do konsoli.

## 27. Oddziały: rozkazy, porucznicy, obóz i odlot okrętu

Każdy Sentinel to osobny oddział (75 ludzi) z własnymi rozkazami (migracja 127, `api/desant_oddzial.php`). Serwer zapisuje
rozkaz, trasę i czasy w `desanty_rozkazy`. Miejsce, etap i obóz zawsze wynikają z czasu, więc oddział działa bez otwartej
konsoli i wszyscy widzą to samo. Dokładnych kroków pojedynczych szturmowców nie zapisujemy.

| Etap rozkazu | Czas |
|---|---|
| narada | 20 s |
| marsz | długość trasy przy 2,8 m/s |
| zadanie | marsz i powrót 10 s, skan 20 s, krycie 40 s, kordon i obrona 60 s, przeczesywanie 5 s i pas przy 1,8 m/s, baza 20 min |

- **Trasa:** teren zna tylko przeglądarka, więc to ona liczy drogę (`planTrasy`). Serwer sprawdza odstępy punktów (do
  100 m, także od miejsca oddziału) i długość (do 12 km) i sam liczy czas. Nie sprawdza, czy trasa omija wodę i urwiska.
- **Nowy rozkaz i „Stój”** przerywają poprzedni rozkaz tam, gdzie oddział akurat jest.
- **Kordon, obrona i krycie** są potem trzymane do nowego rozkazu albo do utraty łączności. Po pozostałych rozkazach, bez
  rozkazu i bez łączności oddział rozbija obóz. Reszta pilnuje kręgu, a jedna drużyna krąży wokół obozu (zmiana co 10 minut).
- **Powrót promem** jest możliwy, gdy oddział nie wykonuje rozkazu i jest do 60 m od promu. Nikt nie zostaje na planecie.

**Dowodzenie.** Kapitan, a pod jego nieobecność pierwszy oficer, może wydać każdy rozkaz każdemu oddziałowi. Oddział może
oddać graczowi z załogi na pokładzie jako porucznikowi, jeden oddział na gracza. Porucznik dowodzi tylko swoim oddziałem
i nie może zmienić trwającego rozkazu kapitana, także trzymanego kordonu. Prom odwołuje kapitan albo pierwszy oficer. Postać
porucznika zostaje w grze na okręcie. Role wynikają z dowodzenia okrętem i przydziału. Konta nie mają oznaczenia
„premium” i od niego nic nie zależy.

**Odlot okrętu.** Gdy oddziały są na planecie albo w drodze, serwer odpowiada na rozkaz odlotu pytaniem
(`desant_ostrzez`, kod 409 z `potwierdz`). `js/rdzen/api.js` pokazuje je jako ostrzeżenie mostka i po zgodzie ponawia
rozkaz z `potwierdz_desant`. Dotyczy to skoku, lotu podświetlnego, zmiany orbity na krawędź układu i ręcznego steru.
Patrol floty i ucieczka ze starcia nie pytają. Po odlocie nie ma łączności: oddział kończy rozkaz, rozbija obóz,
patroluje i czeka. Nowe rozkazy może dostać, gdy okręt wróci albo gdy oddział ma bazę z nadajnikiem.

**Baza z nadajnikiem dalekiego zasięgu.** Rozkaz „baza” (bez celu, w miejscu postoju) stawia przez 20 minut obóz z
generatorem i masztem z anteną. Gotowa baza to przekaźnik holonetu: łączność z oddziałem jest wtedy z każdego miejsca
galaktyki, poza czasem, gdy okręt jest w nadprzestrzeni (`desant_lacznosc`, `desant_okret_w_skoku`). Z łącznością przez
bazę oddział przyjmuje rozkazy i trzyma pozycje jak przy okręcie, a konsola Desant pokazuje go w „Obserwuj oddział” na
kuli jego planety (serwer dołącza wtedy `widok` tej planety). Powrót promem nadal wymaga okrętu na orbicie.
- Bazę wylicza się z `desanty_rozkazy` (`oddzial_baza`): gotowa jest wtedy, gdy rozkaz „baza” trwał do końca, zanim przerwał
  go inny rozkaz. Przerwana budowa nie przepada: rozkazy „baza” w promieniu 100 m (`ODDZIAL_BAZA_PROMIEN_M`) to jedna
  budowa (`oddzial_budowy`), a nowy rozkaz „baza” w tym miejscu trwa tylko tyle, ile brakuje do 20 minut. Postęp wynika z
  zapisanych rozkazów, więc nowa tabela ani kolumna nie są potrzebne (`rodzaj` to VARCHAR).
- Oddział ma najwyżej jedną bazę. Baza zostaje na miejscu, gdy oddział odejdzie, i znika, gdy desant wróci na okręt.
- Na kuli i zdjęciu z orbity baza ma pomarańczowy znacznik (kwadrat z masztem, w budowie sam obrys), na holomapie
  romb „BAZA”. W widoku oddziału maszt rośnie z postępem budowy; nocą bazę i obóz oświetlają reflektory.
- Wygląd z grafik: atlas `assets/desant/baza.webp`, wycięty z `assets/desant/baza_namioty.png` (`BAZA_ATLAS`: wycinek,
  środek i promień podstawy; jedna skala, tarcza płyty ma 6 m promienia). Baza to płyta nadajnika z masztami, cztery
  iglo, skrzynie i panel słoneczny (`BAZA_UKLAD`), obóz to cztery iglo i lampa (`OBOZ_UKLAD`). Iglo to trzy
  wycinki z `assets/desant/iglo.webp` (z `iglo_arkusz.png`, tablica `IGLA`) o jednakowych drzwiach; skala tak dobrana, żeby
  otwór miał 48 px (`DRZWI_PX`) przy szturmowcu 36 px, promień ok. 6 m, bez odbić. Między obiektami jest co najmniej 5 m
  przejścia. Każdy element to osobny obiekt sceny (`obozy`): stoi na swojej wysokości terenu i jest przeszkodą w
  `zajete`. `miejsceUkladu` szuka najbliższego równego i suchego miejsca, w którym cały układ stoi poza kordonem promu;
  drzewa i kamienie w obrębie bazy i obozu znikają (`wykarczowane`). Grupa obozująca przy bazie nie stawia własnych
  iglo. Iglo stają po kolei (najpierw stelaż rysowany kodem). Póki atlas się wczytuje, rysuje kod.
- Grupa, która stoi do 60 m od bazy albo przy promie obok bazy (`bazaPrzy`), otacza całą bazę kręgiem 34 m, nie prom. Prom
  otacza tylko na rozkaz „kordon”. Okopy przy bazie też biegną wokół całej bazy.
- Odpoczynek (`drzwiOdpoczynku`, `wIglo`): w obozie, bazie, obronie i okopach co piąty żołnierz idzie do iglo na 5 min i znika w
  środku, potem wraca i idzie następny. Liczone z czasu serwera i numeru żołnierza. Zostają E-Weby, skutery, dowodzenie i patrol.
  Drzwi rozsuwają się na boki (`DRZWI`, `rysujDrzwi`), przez próg przechodzi jedna osoba naraz, reszta czeka.
  Przy nowym rozkazie wszyscy wychodzą. To tylko obraz: stan na serwerze się nie zmienia.
- Odstępy: patrol co 5 m, kolumna 2,5 m w bok i 3,4 m w głąb, blok 2,8 m; w ruchu każdy odchyla się od kogoś bliższego niż
  2,2 m (`odstep`). Kto ma przed sobą idącego, staje i czeka do 3 s (`ktosZPrzodu`), stojącego obchodzi bokiem. Dwóch w jednym
  miejscu rozchodzi się (`rozstep`).
- Baza i obóz szukają w promieniu 120 m najrówniejszego miejsca (`miejsceUkladu`), a gdy zostaje ponad 2 m różnicy, grunt pod nimi i pod
  kręgiem ludzi jest wyrównywany (`wyrownaj`, podmienione `wysokosc`). Na zboczu krąg wypadał na ekranie na kopułach iglo.
- Rośliny z grafik: atlas `assets/desant/rosliny.webp` (`ATLAS_ROSLIN`), składany przez `narzedzia/desant/rosliny_atlas.py` z arkuszy
  `assets/desant/umiarkowany/`. Gatunek zależy od miejsca (`gatunek`: zagajniki, wierzby przy wodzie, gdzieniegdzie martwe drzewa), liście
  są przebarwiane na roślinność planety (`roslina`). Palmy, kamienie i trawę na gruncie dalej rysuje kod.
- Bazę rozstawia się tylko na płaskim, suchym terenie (`plaskieMiejsce`): w kole 18 m różnica wysokości najwyżej 2,5 m,
  bez uskoku ponad 0,5 m na 3 m. Na stoku dowódca odmawia i podaje odległość do najbliższego płaskiego miejsca
  (`najblizszePlaskie`, do 400 m). Sprawdza przeglądarka, bo teren zna tylko scena.
- Ludzie w terenie to klatki z plansz `assets/postacie` (`js/rdzen/postacie.js`, zasady w `narzedzia/postacie/WORKFLOW.md`): `szturmowiec`
  albo `oficer` (dowódca oddziału i naukowiec, gracz w tej roli też). 8 kierunków, `pionZ` daje ±1, ±0,5 albo 0. Pozę wybiera
  `pozaPiechura`: marsz, postój, klęczenie przy E-Webie, klęczenie i leżenie w ukryciu, kopanie przy okopach i bazie, skaner przy
  skanie. Śmigacz z jeźdźcem ma 16 kierunków (`rysujPojazd`). Bez naramienników. Póki plansze się wczytują, rysuje kod (`rysujPostac`).

**Okop.** Rozkaz „okop” (bez celu, w miejscu postoju) to obrona okrężna z 10 minutami kopania (`ODDZIAL_ZADANIE_S`), potem
grupa trzyma pozycje jak przy obronie (`ODDZIAL_TRZYMA`). Okopy liczy `oddzial_budowy($d, $t, 'okop')` jak bazę: rozkazy
„okop” do 25 m od siebie to jedno miejsce, przerwane kopanie zachowuje postęp, a okopy zostają w terenie, gdy grupa
odejdzie. Grupa, która wraca do okopów (do 25 m), obsadza je od razu, a do niedokończonych dokopuje tylko brakujący czas.
Na ziemi okopy to pierścień worków z piaskiem wokół miejsca (`workiOkopow`), który rośnie z postępem.

**Ochrona bazy i promu.** Rozkaz „oslona” (bez celu) każe grupie pilnować obu miejsc naraz i trzymać pozycje do nowego rozkazu.
Grupa z daleka najpierw idzie do bazy. Baza musi być gotowa (albo właśnie stawiana przez inną grupę) i stać do 400 m od promu
(`ODDZIAL_OSLONA_M`, `OSLONA_MAX`). Do 100 m (`OSLONA_RAZEM`) oddział staje jednym kręgiem wokół obu (`obrysDwoch`), więc droga
między nimi też jest osłonięta. Dalej są dwa kręgi: połowa drużyn przy bazie, połowa przy promie, a jedna drużyna dzieli się na pół.
Dowodzenie jest w bazie. Dla serwera miejscem grupy jest baza, więc przed powrotem na okręt potrzebny jest rozkaz „Powrót pod prom”,
jeśli baza stoi dalej niż 60 m od promu.

**Grupy (migracja 135).** Oddział Sentinela dzieli się na grupy z całych drużyn: najmniejsza grupa to drużyna
(12 szturmowców), dowodzenie (3 osoby) zostaje w grupie 0. `desanty_grupy` trzyma maskę drużyn każdej grupy, a
`desanty_rozkazy.grupa` mówi, której grupy dotyczy rozkaz; bez wierszy oddział jest jedną grupą 0. Każda grupa ma własny
rozkaz, miejsce i obóz z patrolem (`oddzial_stan(..., $grupa)`).
- Podział (`desant_podziel`): wskazane drużyny odchodzą jako nowa grupa i stają tam, gdzie grupa jest (wiersz rozkazu
  „podzial” bez czasu). Grupa macierzysta wykonuje dalej swój rozkaz.
- Łączenie (`desant_polacz`): grupy stojące najwyżej 60 m od siebie. Znika grupa inna niż 0; gdy grupa 0 dołącza do
  innej, przejmuje jej rozkaz. Ostatnie łączenie usuwa wiersze grup.
- Powrót na okręt wymaga, żeby każda grupa stała przy promie (`oddzial_gotowy_do_powrotu`).
- Baza i okopy są wspólne dla oddziału: liczą się rozkazy wszystkich grup.
- W widoku oddziału każda grupa ma własny stan symulacji (`grupySceny`, `od` podmieniany w `npcKrok`); wybrana grupa
  (konsola.wybrana) idzie ostatnia, więc panel, kamera i dziennik pokazują ją. Panel ma wybór grupy, „Dołącz do grupy”
  dla grup w zasięgu i 12. ikonę „Podzielić grupę” (wybór drużyn). Rozkazy idą do wybranej grupy.

**Panel rozkazów** ma 12 ikon w siatce 2×6, na wąskim ekranie (do 560 px) 3×4. Klawisze 1–9 i 0 to pierwsze dziesięć ikon.
Przycisk w nagłówku zwija panel do jednej linii stanu (zapamiętane w `localStorage.oddzialZwiniety`).

**Kolejka rozkazów (Shift).** Rozkaz wydany z wciśniętym Shiftem, gdy grupa wykonuje rozkaz, idzie do kolejki (`kolejka`
w `desant_rozkaz`). Serwer zapisuje go z `wydano_utc` równym końcowi ostatniego rozkazu grupy i ze startem tam, gdzie ten
się kończy; trasę scena liczy od tego miejsca (`kolejkaOgon`). Stan liczy się z ostatniego rozkazu wydanego do danej chwili
(`oddzial_ostatni_rozkaz(..., $t)`), więc kolejka biegnie sama, także bez otwartej konsoli. Z Shiftem cel rozkazu zostaje
uzbrojony: kolejne kliknięcia dokładają rozkazy (np. przeczesanie kilku miejsc po kolei). Najwyżej 8 rozkazów czeka
(`ODDZIAL_KOLEJKA`); rozkaz bez Shifta, „Stój”, łączenie grup i powrót na okręt kasują kolejkę.

**Przeczesywanie a woda.** Pas tyraliery idzie tylko po suchym lądzie (`pasPrzeczesania`). Gdzie linia przez koło wchodzi
do wody, grupa obchodzi ją brzegiem (`planTrasy(..., sucho)`, bez brodów) do miejsca, gdzie linia znów wychodzi na ląd.
Gdy brzegiem się nie da (wyspa, obejście ponad 4 promienie), pas kończy się na ostatnim suchym kawałku.

**Skoordynowana analiza obszaru (migracja 144, tylko konsola).** Ikona „Skan” w konsoli otwiera wybór: „tylko tu” (zwykły
skan z miejsca) albo koło 1, 2, 3 lub 5 km (`ODDZIAL_ANALIZA_R`). Przy wyborze panel pokazuje orientacyjny czas dla środka
pod kursorem (`szacujAnalize`: proste odcinki +20% na obejścia, marsz najdalszej grupy na środek, narada, tempo
najwolniejszej grupy). Wybór otwiera holomapę wyśrodkowaną na oddziale, w skali, w której koło mieści się na ekranie
(`holomapaAnalizy`); podgląd koła i szacunek idą za kursorem na holomapie (`kursorSwiat`).
- W analizie biorą udział wszystkie grupy oddziału (`oddzialAnaliza`, `grupyAnalizy`). Każda grupa idzie na środek swoją
  trasą, punkty skanu dzielą się na sektory między wszystkie drużyny oddziału, a każda grupa dostaje osobny rozkaz z trasami
  swoich drużyn. Konsola przyjmuje jeden rozkaz naraz, więc idą po kolei. Konsola Desant przekazuje serwerowi `drogi` i `r`.
- Grupa idzie na środek koła, potem każda drużyna rusza w swój sektor (równy podział punktów po kącie). Punkty skanu leżą
  na siatce sześciokątnej co 1,5 zasięgu skanu, tylko na lądzie; punkt w wodzie przesuwa się na najbliższy ląd albo odpada.
  Trasy między punktami idą lądem (`odcinekLadem`, wodę obchodzą brzegiem), punkt bez drogi lądem odpada. Na końcu każda
  drużyna wraca do gotowej bazy (pilnować nadajnika), bez bazy pod prom. Trasy liczy przeglądarka (`planujAnalize`).
- Serwer (`oddzial_drogi`) sprawdza trasy: jedna na drużynę, odcinki do 100 m, punkty skanu w kole, koniec przy bazie lub
  promie, do 220 skanów i 4000 punktów. Czas zadania = najdłuższa trasa przy 2,8 m/s + 60 s postoju na każdy skan.
- Każdy skan trafia do `oddzialy_skany` z chwilą, w której się skończy (`oddzial_zapisz_skany`); zwykły skan też. Widok
  oddziału odkrywa holomapę ze skanów, których chwila minęła (`skanyOddzialuKrok`), także po ponownym otwarciu konsoli.
  Przerwanie rozkazu i powrót na okręt kasują skany z przyszłości.
- Holomapa i widok z ziemi pokazują koło obszaru, przerywane trasy drużyn i punkty skanu (pełne: zrobione).
- XP za ukończoną analizę: 40.

**Doświadczenie drużyn (migracja 136, `api/desant_xp.php`).** XP zdobywa drużyna Sentinela (okręt, numer, drużyna 0–5) i
zachowuje je między desantami (`oddzialy_xp`, suma wpisów).
- Ukończony rozkaz w terenie daje drużynom grupy stałą kwotę (`ODDZIAL_XP_ROZKAZ`: marsz 5, przeczesanie 15, skan 10,
  baza 30, okop 15, kordon/obrona/krycie/ochrona bazy i promu 5, powrót 3). Przerwany nie daje nic. Rozlicza `xp_rozlicz` w `desant_domknij`
  (`desanty_rozkazy.xp_utc`).
- Quest: grupa, której szturmowiec podejdzie na 40 m do wraku Jedi, melduje go z widoku oddziału (`desant_quest`); serwer
  sprawdza żeton wraku i planetę, daje 100 XP raz na drużynę i zapisuje znalazcę wraku. Inne questy: premia MG w konsoli
  Desant (`desant_xp_premia`, od −500 do 1000 XP z powodem).
- Poziomy od progów 0/100/250/500/1000 XP (1–5). Poziom grupy to średni poziom jej drużyn (w dół); grupa jest szybsza o 8%
  za poziom ponad pierwszy (narada, marsz, przeczesywanie, budowa, kopanie; `desanty_rozkazy.tempo`), a jej skan i koło
  przeczesania sięgają o 10% dalej za poziom.

**Widok oddziału** („Obserwuj oddział”) to ta sama ramka z `&widok=oddzial` (`ODDZIAL`). `oddzialKrok` ustawia szyk według
czasu serwera, a szturmowcy dochodzą na miejsca jak w rozdz. 16. Po otwarciu widoku albo dłuższej przerwie oddział
pojawia się od razu tam, gdzie powinien być. Ikony rozkazów, narada i prowadzenie szturmowca (V, dla dowodzących)
zostają. Prowadzonego szturmowca widzi tylko ten gracz, a po zamknięciu widoku wraca on do oddziału. Rozkazu
„Za prowadzonym szturmowcem” i próbek w konsoli nie ma.

**„Podążaj za”** w czasie lotu otwiera ten sam widok. Na kuli widać prom w drodze od okrętu nad lądowisko, a w atmosferze
widok schodzi coraz niżej. Na 4,6 s przed dotknięciem ziemi (`ZEJSCIE_S`) rusza animacja lądowania i wyjścia oddziału,
zgrana z czasem serwera. Kto dołączy w jej trakcie, zobaczy ją od właściwej chwili, a kto później, od razu oddział. Na kuli
miejsce okrętu i tor lotu są poglądowe, dokładne są etapy i czasy. Można też czekać na pulpicie: konto, które wysłało
prom, dostaje powiadomienie o lądowaniu, o powrocie do hangaru i o tym, że prom nie zastał okrętu. „Widok planety” i
zamknięcie konsoli działają w każdej chwili.

## 28. Kula w konsoli: niszczyciel i księżyce

Konsola wysyła do kuli `niebo` (`desant_niebo` w `api/desant.php`, `ustawNiebo` w prototypie), liczone z tych samych danych
co okno mostka (`astro_cykl`, `przelot_miejsce`). Demo, w którym nie ma serwera, liczy je samo według wzoru z `api/astro.php`.

- **Niszczyciel** (`rysujNiszczyciel`) to własna, uproszczona bryła 3D: klinowy kadłub, dwa tarasy nadbudówki, wieża z
  mostkiem, dwa maszty i trzy silniki na rufie. Jest zwrócony dziobem do środka planety, górą do północy, i obraca się z
  kulą. W locie nad współrzędne dziób pokazuje kurs (rozdz. 31). Cieniuje go światło gwiazdy na kuli, słabsze odbija się od planety. Planeta zasłania to, co jest za nią.
- **Miejsce i wielkość okrętu:** strona orbity jest prawdziwa. Okręt jest celowo powiększony (ok. 42% promienia planety,
  40–150 px), bo w skali 1:1 byłby niewidoczny. Dystans na kuli jest skrócony, a podpis podaje prawdziwą wysokość.
  Poza lotem nad współrzędne dziób na kuli jest zawsze skierowany do planety, także gdy kurs okrętu w grze jest inny.
- **Księżyce** mają rozmiar i odległość w skali 1:1 względem średnicy planety. Z daleka zostaje najwyżej punkt o
  promieniu 1 px. Bez średnicy w danych przyjmujemy 3000 km, jak w oknie. Księżyc poza kadrem wskazuje strzałka na krawędzi z nazwą
  i odległością od środka planety. Kulę można oddalić aż do najdalszego księżyca.
- **Światło** na kuli wynika z cyklu planety, tak jak w oknie (rozdz. 29).

## 29. Planeta w oknie mostka: wspólny teren i światło

Okno okrętu i kula w konsoli pokazują tę samą planetę: te same lądy, obrót i granicę dnia i nocy (etap A, 1.12.2026).
Tylko gra właściwa. Bez nowych migracji.

**Wspólne wzory** są w `js/rdzen/planety/teren.js`: teren, `ustawPlanete`, `wierszTekstury` i `kulaPiksele`. Prototyp
ładuje go przez `<script src>`, a Worker przez `importScripts`. To zwykły skrypt, nie moduł, więc demo działa także z dysku
(potrzebny jest cały folder, nie sam `index.html`). **Zmiana tych wzorów zmienia już odkryte planety**, ich skany i
lądowiska. Przy przenoszeniu porównano 8 planet (zwykłe, wyspy, sam ląd, sam ocean, miasto, Coruscant): tekstura, teren,
skan i lądowisko zgadzają się co do bitu.

**Kiedy okno zna teren** (`planeta_wyglad_okna` w `api/planety_mg.php`, w scenie `widok.wyglad`):

| Planeta | Okno rysuje teren z ziarna |
|---|---|
| gwiazdy szumu | po zapisanym skanie z orbity; wcześniej ogólna wodna planeta, a scena nie wysyła ziarna ani stopni terenu |
| z map galaktyki | gdy MG ustalił powierzchnię, a konto widzi planetę na mapie |
| pozostałe | nigdy, zostaje rysunek z typu planety |

**Obrót i światło** wynikają z `astro_cykl`: `dlugoscPod` w `js/rdzen/astro.js` liczy to samo co `atm_dl_pod` w PHP. Środek
tarczy to miejsce pod okrętem. Prototyp dostaje cykl i czas serwera z `planeta_dane`. Z nich liczy światło na kuli, porę
dnia na powierzchni i miejsca księżyców. Gdy planety nie ma jeszcze na mapie, używa własnego zegara.

- Planeta obraca się w prawdziwym tempie (przy dobie 24 h o 15° na godzinę), więc z okna nie widać jej ruchu. Planety
  rysowane z typu obracają się po staremu.
- Słońce stoi nad równikiem, tak jak w oknie dotychczas. Pory roku (`nachylenie`) są tylko w lokacjach.

**Rysowanie** (`kula_okna.js`, `tekstura_worker.js`) na bliskiej orbicie i wszędzie tam, gdzie nie ma WebGL (z dalszych orbit
rysuje on, rozdz. 30): wszystko liczy Worker, więc okno się nie zacina. Tekstura ma kolejno
192, 768 i 1536 px szerokości (na komputerze gotowe po ok. 0,05, 0,7 i 3,5 s). Do pierwszego obrazu tarcza jest ciemna.
Obraz tarczy ma do 768 px i powstaje na nowo tylko po obrocie albo zmianie światła o pół piksela, zmianie rozmiaru albo
gdy jest dokładniejsza tekstura. Gdy Worker zawiedzie, okno rysuje planetę z typu, a błąd trafia do konsoli przeglądarki.

## 30. Planeta w oknie mostka i na kuli: WebGL

Tarczę planety z ziarna w oknie rysuje WebGL 2 (`js/rdzen/planety/kula_gl.js`, etap B, 1.12.2026), od 2.12.2026 także z
bliskiej orbity (wcześniej Worker, przez co w locie tarcza doganiała okręt skokami). Bez zmian w SQL i na serwerze. Teksturę
nadal liczy Worker. Kiedy okno zna teren, opisuje rozdz. 29.

**Kula w prototypie** (konsola „Desant”, widok z orbity, edytor MG) też używa `kula_gl.js`, gdy jest WebGL i skończył się
skan: tekstura 768 px trafia do karty raz, a klatka trwa ok. 1,3 ms (na komputerze z rozdz. 30 poniżej). Wcześniej procesor liczył
kulę piksel po pikselu co 250 ms (31 ms, po przybliżeniu 90 ms; na tablecie kilka razy dłużej), więc obraz regularnie się
zacinał. Bez WebGL, w czasie skanu i przy otwarciu pliku z dysku kulę nadal liczy procesor, ale tylko po obrocie, przybliżeniu,
postępie skanu albo gdy terminator przesunie się o pół piksela. W grze słońce przesuwa się bardzo wolno, więc prawie nigdy.

- **Płótno** WebGL jest poza stroną, a scena wkleja z niego tarczę pod ramę okna, tak samo jak obraz z Workera. Tarcza ma
  dokładnie tyle pikseli, ile zajmuje na ekranie (do 2048). Rysuje się na nowo po zmianie rozmiaru lub tekstury albo gdy
  obrót lub światło zmienią się o ćwierć piksela.
- **Światło:** shader powtarza wzór z `kulaPiksele` w `teren.js`. **Zmiany trzeba robić w obu miejscach.** Na 3 planetach
  średnia różnica między shaderem a `kulaPiksele` to 0,15–0,6 na 255, a jasność różni się najwyżej o 1%. Pojedyncze piksele
  różnią się bardziej, bo karta wygładza zmniejszaną teksturę (mipmapy i filtr anizotropowy). Z daleka łagodzi to też
  światła miast.
- **Duża tekstura** 3072 px powstaje tylko dla tarczy większej niż 640 px (na komputerze po ok. 7 s) i tylko na urządzeniu,
  które podaje co najmniej 4 GB pamięci (Safari i Firefox jej nie podają, więc traktujemy je jak komputer). Worker trzyma
  teksturę jednej, bieżącej planety (1536 px: ok. 9 MB). Wcześniej i na mniejszej
  tarczy używana jest tekstura do 1536 px. Worker oddaje dużą od razu i jej nie trzyma, więc po powrocie do planety albo
  po utracie karty liczy ją od nowa. Karta dostaje tekstury po kawałku, do 1 MB na klatkę.
- **Zapas:** bez sprzętowego WebGL 2, po błędzie shadera albo gdy karta nie przyjmie tekstury, rysuje Worker (rozdz. 29),
  do ponownego wczytania strony. Gdy system zabierze kartę (np. po przełączeniu aplikacji na tablecie), Worker rysuje
  tylko do jej powrotu. Błędy trafiają do konsoli przeglądarki.
- **Koszt na komputerze** (Radeon 780M, okno 1800 × 1800): wklejenie tarczy 560 px razem z tłem trwa 1,1 ms, tyle samo co
  obrazu z Workera, a z rysowaniem w każdej klatce ok. 1,4 ms. Na tabletach jeszcze niemierzone.

**Dalej:** etap C (bliska orbita) po teście B na tabletach. Z bliskiej orbity teren jest już prawdziwy, ale rozmyty, a rzut
pokazuje całą półkulę zamiast jej fragmentu pod okrętem. Będą potrzebne perspektywa i kafelki terenu.

## 31. Współrzędne i lot nad współrzędne

Kapitan podaje współrzędne w konsoli „Desant” (sekcja „Nawigacja”), a okręt leci nad ten punkt i się nad nim utrzymuje
(migracja 128, `api/lot_nad.php`). Działa przy każdej planecie ze znanym obrotem, także bez powierzchni w bazie. Tylko gra
właściwa.

**Współrzędne** są takie jak `x_km` i `y_km` w tabeli `lokalizacje`: kilometry na wschód i na północ od punktu 0/0 na
równiku. Na szerokość i długość geograficzną zamienia je `astro_wsp_lokacji`, przez obwód z prawdziwej średnicy planety
(`astro_cykl`). X jest od −obwód/2 do obwód/2, Y od −obwód/4 do obwód/4. Na kuli są opisy siatki w kilometrach, współrzędne
pod kursorem, przy lądowisku i przy celu oraz znane graczowi miejsca (`nad_lokacje`: reguły `ruch_znane`, MG widzi
wszystkie). Pomijane są miejsca bez własnych współrzędnych w SQL. Cel można wpisać, wybrać z listy miejsc albo wskazać na
planecie, także na morzu.

| Etap | Czas | Co robi okręt |
|---|---|---|
| obrót | kąt / tempo obrotu okrętu (ISD 30° na minutę) | stoi w miejscu i skręca dziób krótszą drogą na kurs do celu |
| lot | długość łuku / prędkość manewru, jak w `przelot_ustaw`, najmniej 20 s | leci po łuku wielkiego koła bez zmiany wysokości orbity, dziób wskazuje kierunek lotu |
| zwrot | jak obrót | zwraca dziób ku planecie, więc cel widać z mostka |
| nad punktem | do innego rozkazu ruchu | obraca się razem z planetą i zostaje nad punktem |

- **Tor** jest liczony względem powierzchni, więc obrót planety nie odsuwa celu. Okręt rusza i hamuje płynnie. Punkt po
  drugiej stronie planety osiąga łukiem, który zaczyna się na wschód. Zwrot dziobu o 180° prowadzi przez kierunek ku planecie.
- **Z czasu:** w bazie są tylko początek, cel i czasy (`okrety_lot_nad`). Miejsce i dziób liczy `nad_stan` w PHP i
  `LotNad.stan` w `js/rdzen/planety/lot_nad.js`. **Wzory trzeba zmieniać w obu miejscach.** Kula, okno i mapa korzystają
  ze wspólnego pliku JS.
- **Reszta gry** nie zna szerokości geograficznej okrętu. `nad_aktualizuj` (wołane z ruchu flot) wpisuje bieżący kąt i kurs do
  `orbita_deg` i `kurs_deg`. Szerokość uwzględniają czas lotu Sentinela, kula, okno i mapa. Zasięgi i odległości liczone z
  `orbita_deg` traktują okręt, jakby był nad równikiem.
- **Koniec:** gdy `orbita_deg` jest inny niż ostatnio wpisany albo okręt zmienił planetę, jest w locie, przelocie, doku lub na
  lądowisku, przestawiło go coś innego. Wiersz wtedy znika i okręt wraca nad równik. Gdy zmienił się tylko kurs (obrót, MG,
  przygotowanie skoku), okręt dalej trzyma się nad punktem, ale jego kursem rządzi nowy rozkaz (`kurs_wolny`).
- **W czasie obrotu i lotu** nie można wydać rozkazu skoku, kursu, zmiany orbity ani lotu podświetlnego
  (`floty_blokada_ladowiska`), wysłać Sentinela ani go odwołać. Można podać nowe współrzędne albo „Zatrzymaj okręt”: okręt
  zostaje wtedy nad miejscem, nad którym jest. Nie można zacząć lotu w skoku, w doku, w czasie zmiany orbity ani z krawędzi
  układu. Ten lot nie jest odlotem od planety, więc nie ma ostrzeżenia o oddziałach.
- **Rozkaz** wydaje kapitan, pod jego nieobecność pierwszy oficer, albo MG. Leci tylko ten okręt, bez reszty floty. Zmiana
  wpisanych współrzędnych usuwa policzony kurs razem z przyciskiem „Leć nad współrzędne”.
- **Okno mostka:** w czasie lotu planeta jest z boku. Z bliskiej orbity może być widać jej brzeg, a z dalszych chowa się poza
  okno. Nad celem tarcza pokazuje miejsce pod okrętem, także z dala od równika (`lat` w shaderze i w Workerze). Niebo w oknie
  nadal jest płaskie: słońce i księżyce nie zmieniają wysokości z szerokością geograficzną. Przy locie blisko bieguna gwiazdy
  szybko przesuwają się w bok.
- **Mapa** to widok z góry, więc okręt bliżej bieguna jest bliżej środka planety.

## 32. Rodzaje planet i ponowne generowanie przez MG

Od 2.12.2026 generator zna rodzaj planety: parametr `y` (`RODZAJE` w `js/rdzen/planety/teren.js`, `POWIERZCHNIA_PARAMETRY` w
`api/planety_mg.php`). W bazie nadal jest tylko ziarno i kilka liczb, a obraz liczy przeglądarka.

| y | rodzaj | co się zmienia |
|---|--------|----------------|
| 0 | umiarkowana | nic: te same wzory co przed rodzajami (sprawdzone skrótami tekstur 10 planet) |
| 1 | pustynna | piasek i suche zarośla, czerwone skały, bez czap lodowych |
| 2 | lodowa | lód i śnieg, zamarznięte morza, duże czapy (do ok. 40% kuli) |
| 3 | wulkaniczna | bazalt i popiół, morza lawy świecą nocą przy brzegu i w pęknięciach skorupy |
| 4 | gazowy olbrzym | pasy chmur i jedna wielka burza; bez powierzchni, więc bez lądowania i desantu |
| 5 | bagienna | mętna woda, mokradła na nizinach, ciemna zieleń |
| 6 | skalista | goła skała z kraterami w trzech wielkościach, bez czap |

Rodzaj nie zmienia kształtu lądów z ziarna, tylko barwy, lód i dodatki. Oceaniczna, leśna, miasto i pionowe miasto to zwykłe
ustawienia (wysepki, las, zabudowa). Na teksturze barwy rodzaju pochodzą z łagodnych pól (szum wilgotności po kole długości,
maska pasm górskich), bo biom liczony piksel po pikselu dawał „pieprz i sól”. Z bliska (powierzchnia, zdjęcie z orbity) biomy
są jak dotąd, tylko w barwach rodzaju.

**Planety z map.** Każda ma w oknie okrętu wygląd z ziarna domyślnego (`powierzchnia_ziarno_domyslne`) i z `planety_gry.typ_planety`
(`POWIERZCHNIA_Z_TYPU`). To tylko obraz: wejście na orbitę z karty planety i desant nadal wymagają wpisu MG. Planety, które MG już
ustalił, wyglądają jak dotąd, bo ich wpis nie ma `y`.

**Planety dzikie.** Rodzaj losuje się z ziarna (`planeta_rodzaj`, udziały w `ODKRYCIA_RODZAJE`) tylko przy nowym wpisie katalogu
i trafia do `planety_odkrycia.typ`. Dawne odkrycia mają typ „umiarkowana” i taki zostaje. Okno pokazuje rodzaj dopiero po skanie.

**Konsola MG, zakładka Planety.** „Ustal powierzchnię” otwiera edytor z wyborem rodzaju (podpowiada wodę, las i góry jak
`POWIERZCHNIA_Z_TYPU`). „Wygeneruj ponownie” daje planecie z map nowe losowe ziarno, a rodzaj i ustawienia zostają. Przed zmianą
konsola ostrzega o lokacjach z kilometrami i o desantach na planecie. Każda zmiana (zapis, usunięcie ustawień, nowe ziarno)
zapisuje poprzedni stan w `planety_powierzchnia_historia` (SQL 037), a „Cofnij” go przywraca. Planeta dzika ma ziarno z gwiazdy,
więc da się zmienić tylko jej ustawienia.

## 33. Lądowanie prywatnym statkiem

Od 2.12.2026 przycisk konsoli ma dwie nazwy. **Desant**: okręt z hangarem Sentineli (Imperium), koordynacja promów i oddziałów
(rozdz. 26–27). **Lądowanie**: każdy inny statek z SQL (`mapa_obiekty`), który może lądować (`mapa_naped_jednostki.moze_ladowac`),
gdy postać jest na jego pokładzie (`js/aplikacje/ladowanie.js`, `api/ladowanie.php`).

- **Kula** to ten sam prototyp w trybie konsoli co w Desancie. Pokazuje wszystkie miejsca z SQL, które postać zna albo które są
  publiczne (żółte), i znane lądowiska (niebieskie, wybrane zielone). Klik na planecie wybiera najbliższe lądowisko.
- **Lądowanie** to lot w atmosferze z bliskiej orbity (`floty_ladowanie`, rozdz. o atmosferze). Z dalszej orbity konsola
  najpierw sprowadza statek na bliską (`floty_dolot`).
- **Zgoda MG** nie jest potrzebna: to lądowiska z SQL, a nie desant w dowolnym terenie. Planeta z map bez wpisu MG ma na kuli
  wygląd z typu planety (rozdz. 32): prototyp dostaje `?planeta=<id>`, a serwer rozpoznaje ją po ziarnie domyślnym.
- **Rozkaz** wydaje właściciel statku, jego kapitan, dowódca floty, konto z dostępem do statku albo MG. Reszta załogi widzi podgląd.
- **Nawigacja** na pokładzie statku w locie ma przycisk „Lądowanie”. Stary panel lądowania w Nawigacji (autopilot i ręczne
  współrzędne „x / y”) został tylko dla dawnych statków firm z JSON.

## 34. Nawigacja na planecie: pieszo, taksówką, statkiem

Od 2.12.2026 Nawigacja na planecie dzieli znane miejsca na zakładki (`js/aplikacje/nawigacja.js`, `api/ruch.php`):

- **Pieszo:** miejsca do godziny marszu (`PIESZO_MAKS_KM` = 5 km przy 5 km/h).
- **Taksówka:** miejsca w zasięgu taksówki (`TAKSOWKI[…]['zasieg_km']`: 400 km przy wysokiej urbanizacji, 150 km przy niskiej).
  Dalej taksówka już nie jedzie, także w opcjach trasy.
- **Statkiem:** gdy postać stoi przy własnym statku na lądowisku albo jest na jego pokładzie. Lista znanych lądowisk tej
  planety z odległością i czasem przelotu. „Leć” wchodzi na pokład (jeśli trzeba) i wysyła statek; „Na planecie” otwiera konsolę
  Lądowanie (rozdz. 33) z tym lądowiskiem wybranym na kuli.
- **Dalej:** reszta znanych miejsc (własny pojazd albo bardzo długi marsz).

**Przelot po niskiej orbicie** (`ladowanie_przelot` w `api/ladowanie.php`, migracja 131, SQL 038): `atm_rodzaj = 'przelot'`.
Wznoszenie nad lądowiskiem (`START_WZNOSZENIE_S`, 5 min), łuk wielkiego koła z prędkością orbitalną (`PRZELOT_KMH` = 25 000 km/h,
albo większą prędkością w atmosferze statku) i zejście nad celem (`ATM_WEJSCIE_S`, 3 min). Na drugą stronę planety
wielkości Ziemi to ok. 55 minut; zwykły lot w atmosferze z prędkością ok. 1000 km/h trwałby prawie dobę. Przyziemienie robi ten sam
kod co przy promach (`ladowanie_cel_id` w `floty_aktualizuj_hangary`). Mapa rysuje wznoszenie, łuk na wysokości bliskiej orbity
(promień × cos szerokości, bo to widok z góry) i zejście.

## 35. Wnętrza statków: mały, średni, duży

Od 2.12.2026 każdy statek z SQL ma pomieszczenia, po których postać chodzi w Nawigacji („Idź po statku” albo „Idź po okręcie”).
Okręt z planem w SQL (`mapa_obiekty.plan_wnetrza_id`, np. ISD) zostaje przy swoim planie. Reszta dostaje **plan wirtualny**
liczony w PHP (`wnetrze_szablon` w `api/poklad.php`), bez wierszy w SQL. Id planu i pomieszczeń są ujemne (−id statku × 1000
i w dół), więc nie mieszają się z `lokalizacje`.

Kategoria (`wnetrze_kategoria`) wynika z rodzaju i klasy statku, a bez nich z długości kadłuba (< 100 m mały, < 350 m średni):

| kategoria | jakie statki | pomieszczenia | przejście |
|-----------|--------------|---------------|-----------|
| mały | frachtowiec, myśliwiec, prom, kurier, jacht | kokpit, wieżyczka górna i dolna, kajuta i mesa, ładownia, maszynownia (myśliwiec: sam kokpit; prom: przedział pasażerski) | kilkanaście sekund |
| średni | od barki w górę: barka, transportowiec, korweta, fregata, pancernik | mostek główny, centrum łączności, korytarz, baterie burt, kwatery, mesa, kwatera kapitana, ładownia, maszynownia, reaktor | ok. minuty |
| duży | od krążownika w górę: krążownik, niszczyciel | jak średni oraz centrum kierowania ogniem, baterie dziobowe, izba medyczna, koszary, hangar promów i myśliwców | jak na ISD |

**Sterownia.** Lotem (konsola Lądowanie, zejście na bliską orbitę, przelot między lądowiskami) steruje się tylko z kokpitu
albo mostka (`wnetrze_w_sterowni`). Kapitan i właściciel statku po wejściu na pokład stoją w sterowni, reszta w korytarzu
(na małym statku: w kokpicie). Stanowiska działek to na razie tylko miejsca na pokładzie; w starciach jeszcze nic nie dają.
Statek bez hangaru: do promu wsiada się z całego pokładu, jak dotąd.

## 36. Chmury na kuli planety

Od 8.12.2026 planety z ziarna mają ruchome chmury: w oknie mostka, na kuli w konsolach Desant i Lądowanie i w edytorze MG.
Rysuje je tylko WebGL (`kula_gl.js`); kula liczona procesorem jest bez chmur.

| parametr | co ustawia | zakres |
|----------|------------|--------|
| `h` | zachmurzenie | 0 (brak) – 12 |
| `f` | wielkość formacji | 1–12 |
| `s` | wiatr: obieg planety w 120 min / `s` | 0 (stoją) – 12 |
| `n` | układ (ziarno chmur) | 0–9999 |
| `j` | burze piaskowe: ile naraz | 0–6 |

- Bez ustawień MG wartości wynikają z ziarna i rodzaju planety (`CHMURY` w `teren.js`). Skalista i gazowa domyślnie ich nie mają,
  pustynna ma mało chmur i 3–5 burz piaskowych, wulkaniczna popiół, miasto smog. Wzór Coruscant przyjmuje z ustawień MG tylko chmury.
- Ruch wynika z czasu świata, więc wszyscy widzą to samo. Tempo jest umowne, dużo szybsze od prawdziwego.
- Szum na kuli jest wypalany do tekstury 1024 px (2048 px dla tarczy od 640 px). Całość płynie przez przesunięcie tekstury,
  a warstwy szumu obracają się w różnym tempie, więc kształty się zmieniają. Nowe wypalenie co ok. 1,5 s przy wietrze 4.
- Chmury rzucają cień i zasłaniają nocne światła miast. W prototypie gasną przy zbliżaniu, przed zdjęciem z orbity.
- Burze piaskowe (`burzeTeraz` i `burze()` w `kula_gl.js`): wiry pyłu pod chmurami, w kanale G tekstury chmur. Każda żyje 4 h czasu
  świata, rośnie i rozwiewa się, potem wstaje gdzie indziej. Suną na wschód (obieg 12 h). Miejsce wynika z układu `n` i czasu świata.
- Planeta pustynna (`y` 1) na powierzchni: zmarszczki piasku zamiast trawy, głazy i rzadkie suche krzaki, bez drzew i kwiatów.

## 37. Prawdziwa skala (wszystkie planety)

Pomniejszona planeta miała obwód 64 km przy średnicy 12 742 km. Od 13|12|16 każda planeta ma prawdziwy obwód (`π · średnica`;
Tatooine 32 877 km): z map, z gwiazd szumu i wzór, bez wpisu w bazie. Pomniejszony zostaje tylko tam, gdzie MG wybrał go w polu
„Obwód planety” (zapisane `e` = 0). Warunek jest ten sam w `powierzchnia_prawdziwa_skala` (`api/planety_mg.php`) i `P.pelna`
(`js/rdzen/planety/teren.js`), obwód na serwerze liczy jedna funkcja `powierzchnia_obwod`. SQL 071 przenosi istniejące lądowiska i
oddziały na to samo miejsce większej kuli (× π · 12742 / 64). Rozkazy dalej sięgają 12 km (`ODDZIAL_TRASA_M`), dalej tylko powrót i
nowe lądowanie. Adres demo: `narzedzia/planety/prototyp/index.html#z1749320877&y=1&v=1&l=1&d=10465&t=23&m=3`.

- Kształt lądów kalibruje się na małej kuli, dopiero potem `OBW_M` rośnie do pełnego. Planeta z orbity wygląda więc tak samo.
- Pustynna bez mórz (`P.piaski`) ma własne wzory: `polaPelne`, `tloPelne`, `barwaPelna`. Plamy piasku, sól i góry, kolejne oktawy
  szumu od 600 km do kilkuset metrów, przy gruncie zwykłe pagórki. Góry (`grzbiety`) do ok. 4 km, na ok. 2–4% lądu.
- Pozostałe planety liczy `wysokoscWielka`: lądy, pasma gór, lasy, zabudowa i czapy to wzory małej kuli w jej metrach (`naMalej`).
  Niżej dochodzą oktawy: zatoki od 12 km do 50 m, wyżyny, góry do ok. 3 km, postrzępione brzegi lasów i zabudowy. Niziny leżą
  0–100 m nad morzem, bo woda, plaże i rzeki liczą się od zera. Skały zaczynają się od 450 m, śnieg od 2800 m, niżej ku biegunom.
- Rzeki (`RZEKI`): duże z korytem ok. 80 m i strumienie ok. 12 m. Kratery (`krateryWielkie`): od setek km do 60 m.
- Siatka każdej oktawy mieści się w obwodzie całkowitą liczbę razy, więc na południku 180° nie ma szwu.
- Zdjęcie z orbity ma 15 poziomów zamiast 7. Daleki poziom (`mp`, metry na piksel) liczy tylko formy, które na nim widać. Kółko
  przybliża szybciej.
- Progi wysokości (lądowisko, holomapa, skan spod chmur) biorą `wzgledna`: wysokość nad okolicą, a na planetach z morzami góry ściśnięte.
- Wrak leży na najbliższym lądzie od miejsca z ziarna, które w prawdziwej skali może wypaść na oceanie.
- Poza próbą: loty i dojazdy, anomalie wraku (koło 1,2 km; na kuli rysowane większe, żeby było je widać).
