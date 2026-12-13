# Mini misje na nieznanej planecie: projekt

Stan na 13|12|16: założenia autora i propozycja mechaniki. Kodu jeszcze nie ma. Silnik planet: `../planety/MECHANIKA.md`,
karta i reguły EotE: `js/rdzen/eote.js`. Oznaczenia: **[A]** ustalił autor, **[P]** propozycja do zatwierdzenia.

## 1. Kim są i dlaczego tu są

- **[A] Podpostać.** Każdy gracz ma osobną postać do wypraw. Nie jest to główna postać konta, ale łączy je więź Mocy: główna
  postać widzi urywki wyprawy w snach i przeczuciach, a podpostać miewa myśli, które nie są jej. Karty, kredyty i sprzęt są osobne.
- **[A]** Niezależni poszukiwacze, postacie początkujące według EotE, z podstawowym ekwipunkiem.
- **[A]** Na planecie jest dużo energetycznych kryształów widocznych na skanerach. Ich kurier to postać MG.
- **[P] Zawiązanie.** Upadające biuro pomiarów sektora wyprzedało archiwum sond. W jednym z zapisów jest planeta bez nazwy
  i bez wpisu w katalogu, z setkami sygnatur energetycznych. Kto ją zgłosi, odda ją gildii górniczej albo Imperium, więc
  poszukiwacze zrzucili się na kuriera i lecą po cichu. Każdy ma własny powód: zobowiązanie z karty EotE (dług, nagroda za
  głowę, rodzina…). Wyprawa jest sposobem, żeby je spłacić.
- **[P]** EotE nie ma poziomów. „Poziom 1” to świeża karta: PD na start z gatunku, kariera, jedna specjalizacja, 500 kr.

## 2. Pętla

1. **Skan z orbity.** Sygnatury w dużych skupiskach, kolor niepewny. Wybór lądowiska.
2. **Lądowanie.** Statek jest bazą: warsztaty, ładownia, koje, medyk pokładowy. Pierwsza sygnatura 400–900 m dalej.
3. **Rozpoznanie.** Horyzont, lornetka, skaner. Po drodze co najmniej jedno zagrożenie.
4. **Walka i zbieranie:** kryształy, skóry, fragmenty pancerza, części z wraków i posterunków.
5. **Powrót na statek.** Osadzanie kryształów, naprawy, wzmocnienia, odpoczynek.
6. **Dalej:** przelot w inny rejon planety albo lot na cywilizowaną planetę po sprzęt. Potem od nowa, w trudniejszym rejonie.

Krótka wyprawa trwa 20–40 minut i zawsze coś daje. Świat i postęp zostają między sesjami.

## 3. Planeta

- Zwykła planeta z ziarna, w prawdziwej skali, zapisana jak planeta questa (MECHANIKA 25). **Ziarno i nazwa tylko w bazie**:
  repo jest publiczne, więc gracze mogliby obejrzeć planetę przed lądowaniem.
- **[P] Rejony.** Komórki ok. 40 km mają z ziarna główny kolor kryształów i zagrożenie 1–5. Wokół pierwszego lądowiska jest 1.
  Dalej od niego zagrożenie rośnie skokami, a wraz z nim jakość łupu. Dlatego warto przelatywać, a nie tylko iść dalej pieszo.
- Złoża, gniazda i wraki są z ziarna. W bazie są tylko zmiany: zebrane, wybite, splądrowane, z datą.
- Gniazda odradzają się po 3 dobach gry. Złoża i wraki nie odrastają: planeta jest ogromna, a ubytek skłania do ruszenia dalej.

## 4. Zasięg wzroku

**[A]** Realistyczny: góry widać niemal po horyzont, las zasłania, lornetka pokazuje więcej.

Widok z góry mieści ok. 60–80 m, a horyzont leży 4–5 km od oczu, szczyty zaś widać dużo dalej. Dlatego **[P]** są dwa obrazy:

- **Izometria** (walka i chodzenie). Koniec stałego koła 60 m: widać to, co widzi postać. W polu po krawędź ekranu, w gęstym
  lesie 15–30 m, za wzniesieniem i skałą nic. Drzewa między kamerą a postacią stają się przezroczyste. Wrogowie poza wzrokiem
  nie są rysowani, zostaje po nich ślad w miejscu, gdzie byli ostatnio.
- **Horyzont**: panorama z oczu postaci, pas u góry ekranu. Liczona z prawdziwego terenu, z krzywizną planety, zamgleniem,
  porą dnia i kierunkami świata. Kliknięcie szczytu stawia znacznik na holomapie. Pośrodku lasu panoramę zasłaniają drzewa,
  więc trzeba wyjść na polanę albo wejść na wzgórze.
- **Lornetka** (przytrzymany klawisz): panorama na cały ekran z powiększeniem ×8. Widać stada, dym, błysk wraku, poświatę
  odsłoniętych kryształów i lądowiska innych. Postać wtedy stoi i nie widzi, co się dzieje obok.

**Pomiar 13|12|16** (dwie planety z ziarna, 720 kierunków, 109 tys. próbek terenu): pełne 360° w 155–173 ms. Można to
rozłożyć na klatki i liczyć od nowa co kilkadziesiąt metrów marszu. Góry były widoczne z 70 i 111 km, szczyty miały
1,4–2,5° wysokości. Gołym okiem to wąska grań, dopiero w lornetce widać kształt, więc lornetka ma sens.

## 5. Walka: EotE w czasie rzeczywistym

Klik na wroga atakuje, klik na ziemię prowadzi, WSAD też działa. Kości rzucają się same przy każdym ataku.

| EotE | W grze |
|---|---|
| pula: cecha i umiejętność | z karty, te same wzory co `pula()` w `js/rdzen/eote.js` |
| trudność z zasięgu | wręcz 2; krótki do 15 m: 1; średni do 40 m: 2; daleki do 90 m: 3; ekstremalny do 200 m: 4 |
| sukces | trafienie: obrażenia broni + sukcesy − pancerz celu. Bez sukcesu bolt widocznie mija cel |
| przewagi ≥ kryt broni | trafienie krytyczne: krwawienie, ogłuszenie, okulawienie |
| osłona, sylwetka, ciemność | dodatkowe kości przeszkody; lornetka i celownik je zdejmują |
| rany | pasek życia; 0 = nieprzytomny |
| wysiłek | zapas na bieg, unik, mierzony strzał i zdolności; wraca w spokoju |
| talenty | stałe premie albo zdolność pod klawiszem 1–4 |

Tempo: pistolet ok. 1 strzał na 1,2 s, karabin 1,6 s, ciężki karabin 2,2 s, wręcz 1 s. Postać ma ok. 12 ran, pistolet
zadaje 6 + sukcesy, więc małe zwierzę pada od 1–2 trafień, duże od 5–8. Walka z grupą trwa 10–30 s.

**PD** (te same co na karcie, wydawane jak dotąd): za odkrycie, nowy gatunek, oczyszczone gniazdo, cel wyprawy. Nie za każde
zabicie, żeby nikt nie musiał wybijać stad. Orientacyjnie 10–15 PD na sesję.

**[A] Śmierć jest trwała.** Gracz wraca jako nowa postać. Umowa dżentelmeńska: nowa postać dziedziczy ekwipunek po zmarłej. Ciało
ze wszystkim zostaje w terenie, więc ktoś musi po nie pójść: towarzysze albo następca.

**[P] Upadek.** Przy zerze ran pada rzut k100 na ranę krytyczną. Wynik do 80: postać jest nieprzytomna kilka sekund i wstaje z raną
krytyczną. Powyżej 80: ginie. Każda nieleczona rana krytyczna dodaje 25 do rzutu, medpakiet odejmuje 20. Rany krytyczne leczy dopiero
pobyt na statku, więc ranny powinien się wycofać, a nie ryzykować.

## 6. Stworzenia

**[A]** Dużo stworzeń, drapieżników dużo, ale nie za dużo. **[P]** Liczby startowe:

- Roślinożercy: stado co ok. 300–500 m, uciekają. Drapieżnik albo wataha: średnio co 1–1,5 km marszu, ok. 4–6 minut.
- Każda sygnatura o jakości od 2 wzwyż ma strażnika: gniazdo, terytorium albo starą automatykę.
- Nic nie pojawia się z powietrza. Zwierzęta widać z daleka, słychać i mają ślady, więc grupę można obejść albo zaskoczyć.

| Rola | Zachowanie | Łup |
|---|---|---|
| roślinożerca | stado, ucieka, zapędzony taranuje | skóra, mięso |
| wataha | 3–6 małych, okrąża, atakuje odłączonych | skóra, kły |
| pancerny | wolny, szarża po prostej, odsłonięty tył | płyty pancerza |
| zasadzka | leży w trawie lub piasku, skacze z 8 m | gruczoł, skóra maskująca |
| kryształożerca | przy złożach, uderza ładunkiem | kryształ, który zjadł |
| władca rejonu | jeden na rejon, każdy ma jedną sztuczkę | rdzeń, trofeum, materiał najwyższej jakości |

Gatunki tej planety powstają z ziarna (wielkość, barwa, imię od odkrywcy) na kilku rysunkach bazowych. Wszystko własne.

## 7. Łup, sloty, kryształy

**[A]** Skóry, fragmenty pancerza i łup z zabitych służą do ulepszeń. Broń ma sloty na kryształy, pancerz na wzmocnienia.

Materiał ma jakość 1–5 równą zagrożeniu rejonu (±1). Plecak ma limit z Krzepy, ładownia statku jest wspólna.

| Przedmiot na start | Obrażenia / pancerz | Zasięg | Sloty |
|---|---|---|---|
| pistolet blasterowy | 6, kryt 3 | średni | 2 |
| karabin blasterowy | 9, kryt 3 | daleki | 3 |
| wibronóż | 1 + Krzepa, kryt 2 | wręcz | 1 |
| ciężkie ubranie | 1 | — | 1 |
| lornetka, skaner ręczny | ×8; 300 m | — | 1 |

Lepsze modele ze sklepu mają więcej slotów i wyższą podstawę. Kryształ można wyjąć bez straty, więc nikt nie boi się go użyć.

| Kolor | Broń | Lornetka | Urządzenie elektryczne |
|---|---|---|---|
| czerwony | + obrażenia | widzi ciepło stworzeń | szybsza praca, większy pobór mocy |
| niebieski | ogłuszenie, obrażenia droidom | noktowizja | tarcza osobista: pochłania trafienia |
| zielony | + kryt (trucizna, krwawienie) | wykrywa materiały biologiczne | medpakiet leczy mocniej |
| żółty | + tempo strzału | odległość i prowadzenie celu | dłuższa bateria |
| fioletowy | przebija pancerz | widzi metal i kryształy przez las | + zasięg skanera |
| biały | wzmacnia sąsiedni kryształ | większe powiększenie | wzmacnia sąsiedni kryształ |

- **Jakość:** okruch, kryształ, rdzeń. Trzy takie same łączą się w warsztacie w jeden wyższy.
- **Wzmocnienia pancerza** powstają z łupu: płyta (+ pancerz), skóra (+ rany, cisza), błona (odporność na żywioł rejonu),
  łuska (+ obrona z dystansu).
- Nazwa „kryształy energetyczne” jest celowa: nie są to kryształy do mieczy świetlnych.

## 8. Statek, kurier i lot po sprzęt

**[A]** Statek kuriera na orbicie to bezpieczne miejsce i zapis stanu. **Zapasy jedzenia się kończą**: zużywa je każda osoba na każdą
dobę, a kurier (MG) będzie regularnie narzekał i poganiał po kryształy. Kryształy są więc i ulepszeniem, i walutą na jedzenie i paliwo.

**[P] Statek: G9 Rigger** (typ statku *Twilight*, https://starwars.fandom.com/wiki/Twilight): stary frachtowiec przemytniczy, 34,1 m,
hipernapęd klasy 3, ładownia 70 t (warsztaty i hamaki), izba medyczna. Wybrany z kategorii wskazanej przez autora: siada na dzikiej
planecie, stać na niego kuriera, a wolny hipernapęd daje czas na pracę przy stołach. Fabrycznie mieści 8 osób, więc przy 12 jest tłok
i racje znikają szybciej. Grafika: malowany obraz, polecenie w `GRAFIKI.md`.

Kurier to postać MG. Może latać albo zostawić statek na powierzchni i zbierać razem z graczami. Obłowieni gracze płacą
mu za lot na najbliższą cywilizowaną planetę. Czas lotu jak w całej grze. W locie pracują przy stołach warsztatowych.

- Odległość i czas liczy istniejący silnik lotów (`api/floty.php`: odległość, klasa i stan hipernapędu, manewry, orbity).
  Klasa 3 jest wolna, więc lot trwa dłużej niż pierwszy szacunek (0,5–1,5 h do 100 pc). Dokładnie poda go plan skoku.
- **[P]** Opłata: paliwo + stawka kuriera, dzielona po równo między lecących. Kurier widzi prośbę i przyjmuje ją albo nie.
- Na miejscu: istniejące sklepy i targi. Skóry, płyty i kryształy to zwykłe towary, więc ich cena wynika z rynku gry.
- **Praca w locie** trwa w czasie gry i idzie dalej po zamknięciu przeglądarki:

| Stół | Praca | Czas | Umiejętność |
|---|---|---|---|
| analiza | poznanie ukrytej cechy kryształu lub znaleziska | 10–30 min | wiedza, komputery |
| rusznikarski | osadzanie, dodatkowy slot (raz na broń) | 15–60 min | mechanika |
| pancerny | wzmocnienia, naprawa, przeszycie | 15–60 min | mechanika, przetrwanie |
| laboratorium | medpakiety, odtrutki, przynęty | 10–20 min | medycyna |

Wynik to rzut z karty. Porażka wydłuża pracę, nie niszczy przedmiotu. Na postoju stoły też działają, ale statek stoi na
planecie i gracze mają wtedy ciekawsze zajęcia.

## 9. Dwunastu graczy, mniej i więcej

- **[P] Skalowanie z liczby osób w okolicy** (200 m), nie na całej planecie. Grupa wrogów ma „budżet”: jedna osoba 1, każda
  następna +0,7. Rośnie liczba i rodzaje stworzeń, nie ich życie. Skład ustala się przy przebudzeniu grupy.
- Łup: skóry i złoża zbiera jedna osoba; z władców i wraków każdy uczestnik ma własny przydział, więc nie ma wyścigu.
- Powyżej 12 osób zasady się nie zmieniają, ale trzeba pilnować łącza. Wyprawa ma dziś 12 miejsc (`PLANETY_SLOTY`).

**Łącze.** Serwer gry przyjmuje 15–35 zapytań PHP na sekundę dla całej gry, a zwykły gracz ma 90 na minutę (`api/limity.php`). Obecna
wyprawa pyta 4 razy na sekundę, więc do walki się nie nadaje. **[A]** Gdy serwer nie nadąża, postacie walczą półautomatycznie: są
opóźnienia, a po obliczeniach gracz ogląda, jak potoczyła się walka. Dlatego:

- Gracz wydaje **zamiar** (cel, ruch, unik, odwrót), a postać sama go wykonuje: podchodzi, celuje, strzela. Tak działa już etap 1.
- W grupie serwer zbiera zamiary i liczy walkę **wymianami** po ok. 3 s (do 10 s pod obciążeniem), raz dla wszystkich. Przeglądarki
  odtwarzają gotowy wynik. 12 osób to ok. 4 zapytania na sekundę.
- Kto się spóźni z zamiarem, walczy dalej według ostatniego. Samotny gracz liczy walkę u siebie, bez opóźnień.
- Reguły (`js/rdzen/misje/walka.js`) nie znają ekranu ani myszy, żeby dało się je przepisać na PHP.

**Uczciwość.** Łup losuje serwer z ziarna, nie przeglądarka. Złoże i gniazdo można rozliczyć raz. Serwer sprawdza drogę, czas
i kolejność oraz dzienny limit. Da się oszukać samą walkę, ale nie wartość łupu.

## 10. Etapy

1. **Pierwsze wyjście** (demo, jedna osoba, bez serwera): własna postać, wzrok w lesie, horyzont i lornetka, jedna sygnatura,
   jedno stworzenie, strzelanie kliknięciem, skóra i kryształ, osadzenie kryształu w pistolecie. **Gotowe 13|12|16**, adres: strona planety
   z `?misja=1`. Jest też śmierć z następcą, leczenie za racje i wzmocnienia pancerza. Tymczasowe: rysunek statku i stworzeń z kodu.
2. **Karta i zapis:** postać, plecak, sloty i zebrane złoża w SQL; wejście z gry.
3. **Ekosystem:** pozostałe role stworzeń, rejony, gniazda, władcy, rany i upadek.
4. **Statek:** stoły warsztatowe, ładownia, lot kuriera, sprzedaż i zakupy.
5. **Razem:** wymiany ognia liczone na serwerze, skalowanie, ratowanie rannych, postać MG na ziemi.
6. **Cała planeta:** przeloty między rejonami, wraki, jaskinie z wnętrzem.

Kod: osobne moduły `js/rdzen/misje/`, dołączane do sceny planety tylko w trybie misji, żeby nie zmienić Desantu.

## 11. Rozstrzygnięcia autora (13|12|16)

1. Osobna podpostać do wypraw, połączona z główną Mocą (rozdz. 1).
2. Bezpieczne miejsce to statek kuriera na orbicie, jedzenie się kończy (rozdz. 8).
3. Przy opóźnieniach półautomatyczna walka z obejrzeniem wyniku, bez połączeń bezpośrednich (rozdz. 9).
4. Śmierć jest trwała, następca dziedziczy ekwipunek (rozdz. 5).
