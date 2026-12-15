# Mini misje na nieznanej planecie: projekt

Stan na 13|12|16: ustalenia autora z rozmów i propozycje mechaniki. Etap 1 i osobny kreator postaci są gotowe. Silnik planet: `../planety/MECHANIKA.md`,
karta i reguły EotE: `js/rdzen/eote.js`. Oznaczenia: **[A]** ustalił autor, **[P]** propozycja do zatwierdzenia.

## 1. Kim są i dlaczego tu są

- **[A] Jedno konto, jedna postać.** Na wyprawy gracz zakłada nowe konto i tworzy postać w kreatorze (`../kreator/OPIS.md`).
- **[A] Początek.** Postać zdobyła datapad B0R5-HOLOLINK i znalazła w nim kontakt do łowcy talentów. To kurier, postać MG.
- **[A] Więź Mocy** odczuwa tylko gracz, który ma dwie postaci. To sprawa graczy i MG: w kodzie nie ma jej wcale, konta nie są łączone.
- **[A]** Niezależni poszukiwacze, postacie początkujące według EotE, z podstawowym ekwipunkiem.
- **[A]** Na planecie jest dużo energetycznych kryształów widocznych na skanerach. Planety nie ma na żadnej oficjalnej mapie, kurier mówi,
  że sam ją znalazł.
- **[P]** Każdy ma własny powód: zobowiązanie z karty EotE (dług, nagroda za głowę, rodzina…). Wyprawa jest sposobem, żeby je spłacić.
- EotE nie ma poziomów. Świeża karta: PD na start z gatunku, kariera, jedna specjalizacja.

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
- Gniazda odradzają się po 3 dobach gry. Reguły odrostu złóż zna tylko serwer.

## 4. Zasięg wzroku

**[A]** Realistyczny: góry widać niemal po horyzont, las zasłania, lornetka pokazuje więcej.

Widok z góry mieści ok. 60–80 m, a horyzont leży 4–5 km od oczu, szczyty zaś widać dużo dalej. Dlatego **[P]** są dwa obrazy:

- **Izometria** (walka i chodzenie). Koniec stałego koła 60 m: widać to, co widzi postać. W polu po krawędź ekranu, w gęstym
  lesie 15–30 m, za wzniesieniem i skałą nic. Drzewa między kamerą a postacią stają się przezroczyste. Wrogowie poza wzrokiem
  nie są rysowani, zostaje po nich ślad w miejscu, gdzie byli ostatnio.
- **Horyzont**: panorama z oczu postaci, pas u góry ekranu. **[A]** Obręcz wokół gracza: pas obraca się z postacią, 8 pozycji co 45°. Liczona z prawdziwego terenu, z krzywizną planety, zamgleniem,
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

**[A] PD tylko na talenty, a rangi wyłącznie z praktyki** (rozdz. 13). Na start PD kupuje też cechy. W grze PD są za odkrycie, nowy gatunek,
oczyszczone gniazdo i cel wyprawy, nie za każde zabicie.

**[A] Śmierć jest trwała i bez wyjątków.** Gracz przejmuje jednego z kompanów razem z jego rozwojem (rozdz. 12). Ciało ze wszystkim zostaje
w terenie, więc ktoś musi po nie pójść. Co dalej z ekwipunkiem (podział albo następca), to umowa między graczami.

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
**[A]** Kryształ należy do tego, kto go wydobył, chyba że gracze umówią się inaczej.

Materiał ma jakość 1–5 równą zagrożeniu rejonu (±1). Ładownia statku jest wspólna, plecak ma limity (rozdz. 14).

| Przedmiot | Obrażenia / pancerz | Zasięg | Sloty |
|---|---|---|---|
| pistolet blasterowy | 6, kryt 3 | średni | 2 |
| karabin blasterowy | 9, kryt 3 | daleki | 3 |
| wibronóż | 1 + Krzepa, kryt 2 | wręcz | 1 |
| ciężkie ubranie | 1 | — | 1 |
| lornetka, skaner ręczny | ×8; 300 m | — | 1 |

Lepsze modele ze sklepu mają więcej slotów i wyższą podstawę. Kryształ można wyjąć bez straty, więc nikt nie boi się go użyć.

**Kolor zawsze znaczy to samo, a sprzęt decyduje, jak to się objawia.** Trzy liczby to okruch, kryształ i rdzeń (do testów).

| Kolor | Znaczenie | Blaster | Wibronóż |
|---|---|---|---|
| czerwony | żar | obrażenia +1 / +2 / +3 | to samo |
| niebieski | wyładowanie | ogłusza 25 / 35 / 45%, mocniej droidy | ogłusza przy każdym krycie |
| zielony | życie | łatwiejszy kryt, krwawienie | dłuższe krwawienie |
| żółty | tempo | strzał szybszy o 15 / 25 / 35% | szybsze ciosy |
| fioletowy | przenikanie | omija 1 / 2 / 3 pancerza | to samo |
| biały | wzmocnienie | sąsiedni kryształ o stopień lepszy | kość premii (jedno gniazdo) |

| Kolor | Lornetka | Skaner | Narzędzie do wydobycia | Medpakiet |
|---|---|---|---|---|
| czerwony | widzi ciepło | wykrywa duże stworzenia | szybciej, głośniej | zasklepia krwawienie |
| niebieski | noktowizja | wykrywa metal i maszyny | ciszej | budzi nieprzytomnego |
| zielony | ranni i tropy | wykrywa gniazda | bez przeszkody przy skórowaniu | leczy więcej |
| żółty | odległość | szybszy skan | krótsza praca | krótszy opatrunek |
| fioletowy | kryształy przez las | większy zasięg | −1 trudność dla rdzeni | mniejszy rzut na ranę krytyczną |
| biały | większe powiększenie | jakość złoża | szansa na dodatkowy okruch | jedno użycie więcej |

- **Pary w broni** (dwa różne kolory, odkrywane przez próbowanie): czerwony + żółty: po trzech trafieniach z rzędu cel płonie; czerwony + fioletowy:
  strzał przechodzi do drugiego celu; niebieski + żółty: wyładowanie przeskakuje na sąsiada; niebieski + zielony: ogłuszony mocniej krwawi;
  zielony + fioletowy: kryt omija pancerz.
- **Natura** (ukryta, odkrywa ją analiza na statku): drapieżna: lepszy kryt; płochliwa: cichszy strzał; twarda: mniejsze zużycie energii;
  czujna: wcześniejsze ostrzeżenie.
- **Cena mocy [A]:** kryształy szybciej zużywają magazynek (rozdz. 14).
- **Jakość:** okruch, kryształ, rdzeń. Trzy takie same łączą się w warsztacie w jeden wyższy.
- **Wydobycie [A]:** warto mieć w zespole specjalistę z narzędziami, który wydobywa szybko i bez uszkodzeń. **[P]** Bez narzędzi trwa to dłużej,
  hałasuje, a nieudany rzut obniża jakość o stopień. Specjalista rzuca na Intelekt. Rdzeń w całości tylko narzędziami.
- **Wzmocnienia pancerza** powstają z łupu: płyta (+ pancerz), skóra (+ rany, cisza), błona (odporność na żywioł rejonu),
  łuska (+ obrona z dystansu).
- Nazwa „kryształy energetyczne” jest celowa: nie są to kryształy do mieczy świetlnych.

## 8. Statek, kurier i lot po sprzęt

**[A]** Statek kuriera na orbicie to bezpieczne miejsce i zapis stanu. **Zapasy jedzenia się kończą**: zużywa je każda osoba na każdą
dobę, a kurier (MG) będzie regularnie narzekał i poganiał po kryształy. Kryształy są więc i ulepszeniem, i walutą na jedzenie i paliwo.

**[A] Statek: G9 Rigger** (typ statku *Twilight*, https://starwars.fandom.com/wiki/Twilight): stary frachtowiec przemytniczy, 34,1 m,
hipernapęd klasy 3, ładownia 70 t (warsztaty i hamaki), izba medyczna. Wybrany z kategorii wskazanej przez autora: siada na dzikiej
planecie, stać na niego kuriera, a wolny hipernapęd daje czas na pracę przy stołach. Fabrycznie mieści 8 osób, więc przy 12 jest tłok
i racje znikają szybciej. Grafika: obraz autora (`GRAFIKI.md`).

Kurier to postać MG. Może latać albo zostawić statek na powierzchni i zbierać razem z graczami. Obłowieni gracze płacą
mu za lot na najbliższą cywilizowaną planetę. Czas lotu jak w całej grze. W locie pracują przy stołach warsztatowych.

- Odległość i czas liczy istniejący silnik lotów (`api/floty.php`: odległość, klasa i stan hipernapędu, manewry, orbity).
  Klasa 3 jest wolna, więc lot trwa dłużej niż pierwszy szacunek (0,5–1,5 h do 100 pc). Dokładnie poda go plan skoku.
- **[P]** Opłata: paliwo + stawka kuriera, dzielona po równo między lecących. Kurier widzi prośbę i przyjmuje ją albo nie.
- **[A]** Sam statek to baza, a lot na cywilizowaną planetę to **punkt kontrolny**: tam kurier uzupełnia załogę na miejsca zmarłych, sprzedaje się łup
  i kupuje sprzęt oraz zapasy. Do tego czasu miejsca zmarłych są puste. **[P]** Gdy zginie cała dwunastka, kurier wraca z nową załogą,
  a ciała i sprzęt poprzedniej zostają na planecie.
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
- **[A]** Na razie najwyżej 12 osób, razem z kompanami. Większa grupa to przyszła aktualizacja, na przykład drugi kurier.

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

1. **Pierwsze wyjście** (demo, jedna osoba, bez serwera): **gotowe 13|12|16**, adres: strona planety z `?misja=1`. Tymczasowe: rysunek
   stworzeń z kodu. Postać pochodzi z kreatora (z tej przeglądarki) albo jest losowa, nic się nie zapisuje.
2. **Postać i statek:**
   - kreator postaci: **gotowy 13|12|16** jako osobna strona, „Zapisz postać” wysyła ją też na konto w grze;
   - zapis w SQL (072) i wejście z gry (aplikacja „Wyprawa”, strona planety z `?wyprawa=<id>`): **napisane 13|12|16**, serwer jeszcze nieuruchomiony.
     Klient sprawdzony na atrapie (`narzedzia/misje/atrapa_proba.js`). Skóry na statku wkłada się do pancerza od razu, bez stołu i czasu pracy.
     Przyjęte liczby **[P]**: strzał, skan i wydobycie zużywają 1 + ⅓ sumy stopni kryształów; pistolet SoroSuub ma 16 strzałów zamiast 20;
     kryształ w lornetce zjada jeden strzał na pół minuty; bez narzędzia wydobycie trwa 6 s zamiast 2,6 s i jest głośne;
     porażka obniża jakość o stopień; kryształ oddany kurierowi to 2 racje za stopień; leczenie kosztuje rację; 12 medpakietów i 6 racji na start;
   - wnętrze statku: szablon, obraz autora, scena otwarcia (rozdz. 15);
   - praktyka, rangi, strzelnica; pierwsze 12 sztuczek, pary i natury kryształów.
3. **Ekosystem:** pozostałe role stworzeń, rejony, gniazda, władcy, rany i upadek.
4. **Statek:** stoły warsztatowe, ładownia, lot kuriera, sprzedaż i zakupy, werbunek.
5. **Razem:** wymiany ognia liczone na serwerze, skalowanie, kompani, ratowanie rannych, postać MG na ziemi.
6. **Cała planeta:** przeloty między rejonami, wraki, jaskinie z wnętrzem.

Kod: osobne moduły `js/rdzen/misje/`, dołączane do sceny planety tylko w trybie misji, żeby nie zmienić Desantu.

## 11. Rozstrzygnięcia autora (13|12|16)

1. Jedno konto, jedna postać do wypraw. Więź Mocy jest poza kodem (rozdz. 1). Zastępuje to wcześniejszą „podpostać”.
2. Bezpieczne miejsce to statek kuriera na orbicie, jedzenie się kończy (rozdz. 8).
3. Przy opóźnieniach półautomatyczna walka z obejrzeniem wyniku, bez połączeń bezpośrednich (rozdz. 9).
4. Śmierć jest trwała, gracz przejmuje kompana, a ekwipunek dzielą gracze (rozdz. 5 i 12).
5. Załoga 12 osób z kompanami, uzupełniana tylko na cywilizowanej planecie (rozdz. 8 i 12).
6. Rangi z praktyki, od 1 do 5 rok pracy. Sztuczki działają na kości, talenty i PD zostają (rozdz. 13).
7. Plecak jak prawdziwy, magazynki liczone i ładowane, osobne dla producentów i klas (rozdz. 14).
8. Scena otwarcia w fotelach, w rzucie izometrycznym (rozdz. 15).

Tajemnica planety jest ustalona, ale nie zapisujemy jej w repo, bo gracze mogą je czytać.

## 12. Załoga i kompani

- **[A]** Na pokładzie jest 12 osób. Miejsca bez gracza zajmują kompani. Gracz bierze kompana pod opiekę i decyduje o rozwoju jego umiejętności.
- **[A]** W terenie jeden kompan na gracza. Samotny gracz może zabrać dwóch. Reszta pilnuje statku i pracuje w warsztacie.
- **[A] Wyjście w trakcie wyprawy:** postać od razu staje się kompanem i może zginąć. Gdy znikną wszyscy gracze, grupa wraca na statek.
- **[A] Nieobecność na wyprawie:** gracz wybiera, czy ufa towarzyszom i wysyła postać w teren jako kompana, czy zostawia ją na statku, gdzie
  bezpiecznie ćwiczy obróbkę łupu. Bez jego zgody nikt jej nie zabierze. **[P]** Gdy nic nie wybrał: na statku.

## 13. Rozwój: praktyka, sztuczki, talenty

**Trzy źródła bez dublowania [A]:** rangi z praktyki mówią, jakie kości masz, sztuczki zmieniają sposób rzutu, talenty za PD mówią, kim jesteś.

**Praktyka.** **[A]** Z rangi 1 na 5 potrzeba 2000 godzin warsztatu albo strzelnicy, w prawdziwym roku. Godziny rozkładają się jak koszty EotE:

| Ranga | Na tę rangę | Razem | Dni po 8 h |
|---|---|---|---|
| 2 | 286 | 286 | 36 |
| 3 | 429 | 715 | 89 |
| 4 | 571 | 1286 | 161 |
| 5 | 714 | 2000 | 250 |

- Praca trwa do 8 h na dobę gry, także przy zamkniętej przeglądarce. Umiejętność spoza zawodu: ok. 2570 h.
- 1 punkt wprawy = 1 godzina. Teren i warsztat się sumują, każda czynność uczy swojej umiejętności.
- **[A] W terenie** uczy zabicie stworzenia, zależnie od trudności trafienia. Liczby do testów: ruch celu w chwili trafienia (stoi 1, biegnie 2,
  skacze lub atakuje z zasadzki 3) × odległość (krótka 1, średnia 1,5, daleka 2). Typowy drapieżnik: 3 punkty, ranga 5 po ok. 670 sztukach.
- **[A]** Pudła nic nie dają, przynajmniej w pierwszej wersji. **[P]** Punkty dzielą się według zadanych obrażeń. Od rangi 3 stojące zwierzę z bliska daje 0.
- **[A]** Chodzenie też uczy (atletyka, przetrwanie). **[P]** 4 km = 1 punkt, z ładunkiem albo w górach × 2, bez kręcenia się przy statku.
- Wydobycie, skórowanie i leczenie w terenie: punkty za udaną czynność razy jej trudność.

**Sztuczki [A].** Realne premie, których gracze uczą się podczas gry. Ma ich być mrowie, tylko niektóre można zdobyć pod nieobecność. Upraszczają EotE,
bo działają wprost na kości. Możliwe działania: rzuć dwa razy i weź lepszy wynik (sukcesy, przy remisie przewagi); usuń kość przeszkody; dodaj kość
premii; trudność −1; zamień kość zdolności na biegłość; zmień koszt (kryt, czas, wysiłek).

Stopnie: nieznana → odkryta (po spełnieniu ukrytego warunku, z wadą) → opanowana (100 udanych użyć) → odruch (400, działa sam).

| Sztuczka | Odkryta | Odruch | Warunek |
|---|---|---|---|
| przycelowany strzał | dwa rzuty; celuje 2× dłużej | celuje o połowę dłużej | 20 trafień z bezruchu |
| szybki strzał | 2× szybciej, +2 przeszkody | +1 przeszkoda | 15 trafień poniżej 5 m |
| mocny strzał | +3 obrażenia, +1 trudność | bez kary | 10 trafień krytycznych |
| strzał w ruchu | usuwa przeszkodę za marsz | także w biegu | 25 trafień w marszu |
| daleki strzał | −1 trudność daleko, z bezruchu | także w marszu | do ustalenia |
| w słaby punkt | kryt łatwiejszy o 1, +1 trudność | bez kary | 10 zabitych opancerzonych |
| nocne oko | usuwa przeszkodę za ciemność | usuwa dwie | do ustalenia |
| czytanie skoku | odskok tuż przed atakiem | do ustalenia | 10 uników w ostatniej chwili |
| cichy krok | zwierzęta słyszą później | do ustalenia | 5 podejść do stada na 15 m |
| czyste cięcie | dwa rzuty, skórowanie 2× dłuższe | bez wydłużenia | 20 udanych skórowań |
| rytm kryształu | −1 trudność wydobycia, 2× dłużej | bez wydłużenia | 15 nieuszkodzonych kryształów |
| szybkie przeładowanie | 1,5 s, magazynek zostaje w ręce | do ustalenia | do ustalenia |
| oszczędny strzał | co czwarty strzał za darmo, −2 obrażenia | do ustalenia | do ustalenia |
| liczę strzały | widać dokładny stan magazynka | do ustalenia | do ustalenia |

- **[P] Hamulec na jeden rzut:** najwyżej jedno „rzuć dwa razy”, trudność −1 i dwie usunięte przeszkody. Trudność nigdy poniżej jednej kości.
- **[P]** Jedna sztuczka domyślna pod atakiem, trzy pod klawiszami. Pod nieobecność najwyżej stopień „opanowana”. Kto ma odruch, uczy innych na statku.
- Sztuczka to wpis w spisie (warunek, działanie, koszt), bez osobnego kodu.

## 14. Plecak i magazynki

- **[A]** W plecaku mieści się tyle, ile w prawdziwym. **[P]** Ok. 60 l; do ok. 15 kg bez skutków, dalej wolniej i głośniej, granica ok. 35 kg
  (zależnie od Krzepy). Plecak można zrzucić przed walką.
- **[A]** Magazynki trzeba liczyć, odzyskiwać i pamiętać o ich ładowaniu. Każdy to osobny przedmiot z własnym stanem.
- **[A]** Pasują tylko w obrębie producenta i klasy broni. **[P]** Producenci na start: BlasTech (równy), SoroSuub (tani, 3–5 strzałów mniej),
  Merr-Sonn (pojemny, ciężki). Mechanik może przerobić obudowę w obrębie klasy.

| Klasa (liczby do testów) | Strzałów | Waga | Ładowanie na statku |
|---|---|---|---|
| pistolet | 20 (z czerwonym rdzeniem 10) | 0,2 kg | 1 h |
| karabin | 30 | 0,5 kg | 2 h |
| broń snajperska | 6 | 0,6 kg | 3 h |
| ciężka | 60 | 2 kg | 5 h |

- **[A]** Ładowarka pasuje do wszystkich, oprócz broni takiej jak dezintegrator: ta ma pojedyncze ładunki, których się nie ładuje.
- **[A]** Skaner, lornetka z kryształem i narzędzie do wydobycia też biorą magazynki. **[P]** Pistoletowe, dowolnego producenta. Wibronóż nie potrzebuje zasilania.
- **[P]** Wymiana szybka 1,5 s: magazynek spada na ziemię i tam zostaje. Spokojna 3 s: wraca do plecaka z resztką energii.
- **[P]** Na statku stojak na 6 sztuk, trzeba je włożyć samemu. W terenie ładowarka słoneczna (2 kg, jeden na ok. 4 h dnia, nie w lesie).
- **[P]** Broń pokazuje pasek w czterech stopniach, bez liczby. Gra nie ostrzega o pustych magazynkach przed wyjściem.

## 15. Scena otwarcia i wnętrze statku

- **[A]** Gracze zaczynają w ładowni, przypięci pałąkami bezpieczeństwa. Kurier zwalnia je dopiero po wejściu w atmosferę i ustabilizowaniu lotu.
- **[A]** Broń to zbieranina, ułożona na szafkach na wewnętrznych ścianach statku.
- **[A]** Rzut izometryczny, jak na mapie: te same postacie i skala.
- **[P] Przebieg** (3–4 min): ciemność i głos kuriera → drgania i blask w iluminatorach → stabilny lot, widok planety → pałąki w górę, wszyscy do szafek →
  lądowanie i rampa. Gdy MG nie ma, gra zwalnia pałąki sama. W wersji dla jednej osoby pozostałe fotele zajmują kompani.
- **[P] Na ścianach:** 6 pistoletów BlasTech i 6 SoroSuub (po 3 magazynki), 2 karabiny BlasTech (po 2), 12 wibronoży, 4 lornetki, 3 skanery,
  2 narzędzia do wydobycia, ładowarka słoneczna, 12 medpakietów. Szafki to prawdziwy schowek: co odłożysz, to tam wisi.
- **[P] Wnętrze:** bez dachu i dwóch bliższych ścian, dwa rzędy po sześć foteli, rampa na końcu, stoły i stojak do ładowania przy ścianach. Osobne
  rysunki: fotel z pałąkiem w dół i w górę, każda broń, rampa zamknięta i otwarta. Najpierw szablon, potem obraz autora.

## 16. Szkielet do grania (`misje/`)

`misje/index.html` (14|12|16): orbita, lądowanie i przeloty, marsz, skaner, wydobycie, strzelanie na kościach EotE, trzy zachowania zwierząt, upadek i śmierć,
kompan po śmierci, ciało w terenie, ładownia, gniazda broni, łączenie kryształów. `swiat.js`: świat z ziarna i zasady, `misja.js`: pętla i obraz.
Postać i awatar z `kreator_stan`, reszta zapisuje się w przeglądarce. Ziarno próbne: `?ziarno=`.

Zastępcze: płaski teren z szumu zamiast silnika planet, sylwetki zwierząt, kryształy rysowane kodem, orbita jako okno, gotowi kompani.
Jest też skradanie (C), lornetka jako przesunięty widok z góry (F), płyty i wyściółka z łupu oraz sterowanie dotykiem (bez lornetki).
Zapis na serwerze ma osobna, wcześniejsza wersja (etap 2): połączenie obu opisuje `PRZEKAZANIE.md`.
Brakuje: wspólnej gry, panoramy horyzontu, praktyki i sztuczek, dźwięku.

## 17. Początek na orbicie i łagodny teren

Wyprawa zaczyna się na orbicie (`wyprawy.orbita`, SQL 076; bez tego SQL od razu na ziemi). Ekran orbity: każdy gracz proponuje miejsce albo popiera cudze
(`wyprawa_orbita`, jedno na konto, odświeżanie co 5 s tylko na orbicie), a ląduje MG (`wyprawa_laduj`, raz). Bez MG sadza dowódca (pierwszy gracz na pokładzie) albo każdy, gdy miejsce popiera co najmniej połowa graczy (eskorta się nie liczy); serwer to sprawdza, więc wyprawa nie utknie na orbicie. Wnętrze statku działa już na orbicie.
Pełny skan sprawdza do 170 miejsc na lądzie i pokazuje do 10 skupisk kryształów i 8 skupisk stworzeń; wszystko z ziarna, więc naprawdę tam jest.

Barwy terenu: `udzialyBiomow`, `barwaZUdzialow`, `biomZUdzialow` i `odcienTerenu` w `js/rdzen/planety/teren.js`. `biom()` zostaje twardą zasadą gry, a wygląd bierze
miękkie udziały z postrzępionym brzegiem. Te same wzory mają teren, holomapa, zdjęcie z lotu i kula planety. Podgląd granic: `narzedzia/misje/probka_biomow.js`.

## 18. Statek 3D, wchodzenie i wychodzenie

`statek3d.js`: model kuriera z wypukłych brył, 33 m długości (12 osób i pilot), rysowany jako obraz pod bieżący kąt i światło. Kolizje liczy ten sam
model: nie da się wejść w kadłub, a pod skrzydłem można przejść. `poklad.js`: do środka wchodzi się tylko od tyłu, po trapie, i dopiero wtedy otwiera
się okno statku. Przy wychodzeniu najpierw schodzą szturmowcy, potem dowódca; przy wchodzeniu dowódca idzie przodem. Plecak na postaci ma trzy
rozmiary zależne od wagi ładunku bez broni w ręku (`SPRZET.plecak`).

## 19. Czas i wielkość planet

Na wyprawie czas płynie 1:1 (`dobaS()` w prototypie planety): doba 24 h trwa 24 prawdziwe godziny, więc ranek nie przechodzi w południe w kilkanaście minut.
Przyspieszony zegar (godzina w minutę) został tylko w demo Desantu i edytorze. Obwód planety wynika z jej średnicy (`P.pelna`), bez pomniejszania.

## 20. „Leć do mnie” i przejmowanie ładunku

„Leć do mnie” (klawisz L): kurier przylatuje i ląduje jak najbliżej gracza. Funkcję premium zaznacza MG przy koncie (tabela `wyprawy_premium`, SQL 077),
serwer sprawdza ją przy zdarzeniu `przylec`. Przejmowanie ładunku (`ladunek.js`): na wyprawie z eskortą szturmowców gracz jest ich przełożonym, więc
w ekwipunku ma „Przejmijcie mój ładunek” i zakładkę „Eskorta”. Szturmowiec musi stać obok i ma własny udźwig.

## 21. Ubiór, magazynki i szafka na łupy

Ciało ma jedenaście miejsc, na każde jest część ubioru z jednego z trzech zestawów (`js/rdzen/misje/ubior.js`): Zwiadowca (lekki, komplet: marsz o 8% szybszy),
Piechur (ciężki, komplet: trudniej trafić) i Łowca (skóry i kość, komplet: zwierzęta zauważają później). Części można mieszać, a pochłanianie obrażeń liczy się
z udziału miejsc. Część to zwykła rzecz o typie `zestaw_miejsce`, `plecak.stroj` mówi, co jest założone. Noszona waży połowę. Te same liczby ma serwer
(`WYPRAWY_UBIOR`, `WYPRAWY_CIALO`), zdarzenia `ubierz`, `zdejmij`, `wlasny`. Wygląd: siatki w `narzedzia/postacie/zbroja.js`, składane do `js/rdzen/plynne.js`.
„Pokazuj mój własny strój” zostawia na wierzchu np. strój premium, a liczby zestawu działają dalej.

Nowy zestaw: wpis w `ZESTAWY` (ubior.js), w `ZESTAWY` i `C` (zbroja.js), w `WYPRAWY_UBIOR` (PHP) i migracja dokładająca go trwającym wyprawom.

Magazynek wymienia jeden przycisk na karcie broni: na statku stary ląduje na stojaku, w terenie w ładowarce słonecznej. „Naładuj magazynki” robi to ze wszystkim naraz.
Skóry, płyty i kryształy odkłada się do szafki statku (`wyprawy.schowek`, zdarzenie `schowek`, SQL 078), wspólnej dla załogi. Stół z pancerzem bierze z niej materiał sam.

### 21a. Mundur ISB i rzeczy na kilka miejsc

- Własne ubranie postaci ma nazwy na miejscach ciała, gdy jest to biały mundur: mundur galowy (z rangą), pas taktyczny, bryczesy i oficerki (buty i golenie). Leży pod spodem, więc nie ma go w plecaku i nie da się go zgubić; części zestawów zakłada się na wierzch. Tabela: `wlasne` w `js/rdzen/misje/ubior.js`.
- `OSOBNE` to rzeczy spoza zestawów. **Napierśnik ISB** (5 kg, pochłania 2) zajmuje ubranie góra, barki, ramiona i przedramię tym samym numerem rzeczy. Zdjęcie jednego miejsca albo założenie tam innej części zdejmuje całość. Pasuje tylko na biały mundur, bo w modelu jest jego drugą górą (`mundur_bialy_pancerz_gora`, `strojDla`). **Czapka oficerska ISB** (0,2 kg) to głowa.
- Czapka nie zastępuje głowy jak hełm: głowa pod nią jest przycinana w shaderze (`uK` w `glowa3d.js`), a głowy malowane dostają rozmiar 1,13.
- Serwer (`wyprawa_przydzial`) wydaje obie rzeczy raz na wyprawę postaci w białym mundurze, przy wejściu, także na wyprawie, która już trwa. Znacznik: `plecak.przydzial` = numer wyprawy. Bez nowego SQL.
- Miejsca na ciele nie mają linii do postaci: wystarcza położenie i ikona (decyzja autora).

### 21b. Plecaki traperskie

- Worek na stelażu z klapą, kieszeniami i karimatą, od 48 do 66 cm wysokości. Rozmiar (`SPRZET.plecak`): mały, gdy prawie nic nie niesiesz; średni od 3 kg albo jednej skóry; duży od 10 kg albo trzech skór.
- Każda niesiona skóra leży na plecaku jako zwinięta rolka, najwyżej sześć: ciemne drapieżnika, płowe roślinożercy (`SPRZET.rolki`, w modelu `rolka` i `ROLKI`). To samo u szturmowców, którzy przejęli ładunek. Plecak jest sztywny i trzyma się klatki piersiowej.

### 21c. Obrazki ubrań w ekwipunku

- Zajęte miejsce na ciele pokazuje obrazek rzeczy, która tam jest; puste ma rysunek kreskowy. Te same obrazki są na kartach, w plecaku i w zakładce Ubiór.
- Obrazki powstają w przeglądarce z siatek modelu (`ikona` w `narzedzia/postacie/plynne.js` i w `kreator/plynny.js`), więc nowy zestaw dostaje je sam. Zanim wątek policzy siatkę, widać rysunek kreskowy.
- Rzecz na kilka miejsc pokazuje w każdym swoją część: napierśnik ma naramiennik, opaskę i karwasz.

### 21d. Statek jako meble, plecak i broń przy sobie
- Okno ekwipunku na statku ma jedną zakładkę na mebel: Plecak, Szafa (ubiór i zbroje; całe zestawy jako jedno duże pole), Broń i sprzęt, Stojak, Sejf (kryształy), Ładownia (skóry, płyty), a przy eskorcie także Eskorta. W terenie są tylko Plecak i Eskorta.
- **Ubiór a zbroja** (`UBIOR.zbroja`): części zestawów i napierśnik ISB to zbroja, którą zakłada się i zdejmuje tylko na statku (serwer pilnuje tego samego). W plecaku zbroja zajmuje 4 z 30 pól, bo nie da się jej zwinąć. Czapka to ubiór. Na początku wyprawy wszystko czeka w szafie; na sobie jest tylko napierśnik, jeśli postać ma go w wyglądzie.
- „Wszystko na statek” (`SPRZET.naStatek`) przenosi cały plecak naraz: rzeczy do szaf, kryształy do sejfu, skóry i płyty do ładowni.
- Plecak można zdjąć (`SPRZET.zdejmijPlecak`, zdarzenie `plecak`). Na statku leży w szafie, w terenie na ziemi. Wtedy nie waży, a do jego zawartości trzeba podejść (3 m) i założyć go z powrotem (E). Jego zawartość nie miesza się z szafami. Sakwa z kryształami i medpakiety przy pasie zostają przy postaci.
- **Ręka i pas** zamiast trzech miejsc na broń (`SPRZET.uchwyt`, zdarzenie `uchwyt`): w ręku dowolna broń, przy pasie tylko taka, którą da się tam powiesić (pistolet, nóż). Klawisz 2 zamienia je miejscami; karabin wędruje wtedy do plecaka i wraca klawiszem 1.
- Zamknięcie okna (X) zostawia postać na statku, żeby mogła odpocząć. Wychodzi się kliknięciem w ziemię przed statkiem albo ruchem; E otwiera statek ponownie.
- Gdy karta jest w tle (alt+tab), świat toczy się dalej co 250 ms bez rysowania. Postać sama odpowiada ogniem tym, którzy ją atakują, ale nie podchodzi do nich.
- Eskorta wchodzi po trapie po jednym: ustawia się w kolejce na osi statku za stopą trapu, czeka chwilę i rusza, gdy trap jest wolny.

### 21e. Wzmocnienia zbroi w warsztacie
- Każdą część zbroi wzmacnia się osobno na każdym miejscu, którego dotyka. Miejsca parzyste mają osobno lewe i prawe. Napierśnik ISB ma 7 miejsc: górę oraz oba barki, ramiona i przedramiona.
- Ekran warsztatu (Zbroje) pokazuje same miejsca wybranej części, bez postaci, rzędami od głowy do stóp. Na jedno miejsce idzie jedna sztuka materiału, na stałe. Liczy się udział miejsca w ciele (połowa dla miejsc parzystych) razy siła materiału: skóra drapieżnika 4 (pochłanianie), skóra roślinożercy 8 (zdrowie), płyta 3 (trudniej trafić). Działa tylko z części, które postać ma na sobie, i tylko w pełnych punktach (`UBIOR.wzm`, `wyprawa_wzm`).
- Zapis: `wyprawy_rzeczy.ulepszenia` (SQL 079), zdarzenie `ulepsz`.

### 21f. Kryształy z edytora
- `js/rdzen/misje/krysztaly3d.js` rysuje kryształy tak jak edytor: 9 gatunków, a czystość wyznacza kolumnę (okruch brudny i popękany, kryształ z jedną wadą, czysty rdzeń). Każdy kryształ tego samego koloru i jakości wygląda trochę inaczej. Obrazki powstają w tle, najwyżej 4 na klatkę; bez WebGL 2 zostaje kolorowy romb.
- Doszły trzy kolory: pomarańczowy (broń dalej strzela, +15% zasięgu na stopień), indygo (każde urządzenie zużywa mniej energii, −15% na stopień), czarny (trafienie krytyczne okulawia, od stopnia 3 łatwiej o krytyk). Stanowią około czwartej części nowych złóż.
- Sakwa w plecaku i sejf na statku układają kryształy w trzech kolumnach czystości, wierszami według kolorów.

## 22. Desant na wspólnych modułach wypraw
Desant (`?konsola=1`, oddział z mostka ISD) i wyprawy korzystają z tych samych plików zamiast kopii kodu. Stan po przeniesieniu:
- **Silnik statku 3D** (`js/rdzen/misje/statek3d.js`): `ZROB_STATEK3D(opis)` buduje statek z opisu (bryły, obrys do kolizji, trap, ładownia, golenie, skrzydła na zawiasie, dysze). Wspólne są cieniowanie, cień na ziemi, zasłanianie postaci przez kadłub (`zaslon`, maski głębokości co 0,3 m wspólne dla tłumu), kolizje (`wKadlubie`, `wypchnij`), droga dookoła kadłuba do trapu (`droga`) i wysokość stopy na trapie (`hT`). `STATEK3D` to kurier wypraw, `SENTINEL3D` (`sentinel3d.js`) to prom desantowy klasy Sentinel w skali 1,6 (ok. 52 m): dwie gondole silników, skrzydła składane w górę na postoju, ładownia ok. 26 × 8 m z ławami pod burtami na 76 miejsc (cały pluton: 66 szturmowców i 3 poruczników) i 6 śmigaczami rzędem na środku, trap ok. 6 m szerokości z poręczami.
- **Wysiadanie i wsiadanie** jak w `poklad.js`/`eskorta.js`: najpierw śmigacze jeden za drugim środkiem trapu, potem piechota dwoma rzędami, tylko z tyłu po trapie (nikt nie wchodzi na trap z boku). Szyk ustawia się u stopy trapu. Wsiadanie to kolejka na osi statku za stopą trapu: najpierw śmigacze, potem dwa rzędy; lewy rząd siada na lewej ławie, prawy na prawej, pierwsi najbliżej kabiny. Wysiadanie zaczyna się z tych samych miejsc na ławach. Szyk, kordon i obóz liczą się od stopy rampy (`zaRampa`), nie od środka promu. Kolejka liczy położenia z czasu, więc ODDZIAŁ (czas serwera: `lot.ladowanie`, `powrot.od`) odtwarza ją tak samo po odświeżeniu. Oddział w promie wysiada sam na następny rozkaz.
- **Postacie 3D** (`js/rdzen/misje/osoby3d.js`): modele `kreator/plynny.js` z wypraw. Desant rysuje szturmowców (`caly: szturmowiec`) i oficerów (`caly: oficer`, czyli poruczników w pancerzu taktycznym `pancerz_porucznika`, nie agentów ISB w białym mundurze) z obrazków odświeżanych w budżecie 6 ms na klatkę (`rysujTlum`), bo 75 modeli naraz kosztuje ok. 150 ms. Bez WebGL 2 zostają plansze `POSTACIE`.
- **Ubiór** (`js/rdzen/misje/ubior.js`) jest wczytywany także w Desancie, choć szturmowcy na razie noszą stałe stroje.
- **Gra w tle**: karta w tle liczy świat co 250 ms także w Desancie (`tloKrok`): desant, marsz i wsiadanie idą dalej, a w ODDZIALE prom leci. Czas w Desancie ODDZIAŁU jest 1:1 z serwerem; demo bez serwera zostaje przyspieszone (p. 19).
- **Czego jeszcze nie ma**: śmigacze są nadal płaskie (plansze), walka Desantu nie korzysta z `walka.js` (w Desancie nie ma stworzeń; autoogień w tle ma sens dopiero, gdy pojawią się przeciwnicy), wygląd panelu Desantu nie jest `css/misja.css`. Skład oddziału zostaje taki jak na serwerze: 75 osób, w tym 3 dowódców i 6 zwiadowców na śmigaczach.

## 23. Wspólny rdzeń: wyprawy, Śledztwa, Desant

Wyprawy, Śledztwa i Desant to analogiczne systemy z jednym rdzeniem. Ekwipunek (ręka, pas, plecak, ubiór, zbroja), warsztat, magazynki, strzelanie i walka, kryształy oraz modele 3D (`js/rdzen/misje/`) są wspólne. Każda gra ma tylko własny interfejs, przystosowany do swojego zakresu. Zmiana logiki ekwipunku, warsztatu albo strzelania idzie do wszystkich trzech naraz i jest sprawdzana we wszystkich trzech.

Rdzeń nie zna gry. O świat pyta tylko gospodarza (`js/rdzen/misje/gospodarz.js`): `magazyn()` (szafki, ziemia, schowek, załoga), `wBazie()` (statek kuriera, Sentinel, biuro i dok droida), `gdzie()` (pozycja prowadzonej postaci), `zdarzenie()` i `energia()` (zapis). Bez własnego gospodarza obowiązuje gospodarz wypraw.

Ustalenia z 15.12.2026:
- Śledztwa: ekwipunek mają i droid DT-4, i ludzki agent, każdy z tego samego rdzenia (droid: ładownia zamiast plecaka).
- Zapis na serwerze jak na wyprawach (nowe migracje, ekwipunek trwały między sesjami).
- Desant: pełny ekwipunek, warsztat i strzelanie ma każdy żołnierz, a gracz zarządza ekwipunkiem całego oddziału.

Kolejność: 1) gospodarz i rdzeń bez odwołań do wypraw (zrobione); 2) zapis na serwerze dla Śledztw i Desantu: tabele ekwipunek_bazy, ekwipunek_nosiciele, ekwipunek_rzeczy (SQL 080, migracja 160) i odczyt `api/?a=ekwipunek` w `api/ekwipunek.php` (zrobione), zapis zdarzeń `ekwipunek_zapis` (do zrobienia, ta sama obsługa zdarzeń co na wyprawach); 3) Śledztwa: agent 3D + droid, panel ekwipunku i warsztat w biurze; 4) Desant: rzeczy każdego żołnierza, panel oddziału, strzelanie z `walka.js`.

## 24. Interfejs jak w rzeczywistości (15|12|16)

Drzewo ekranów. Każdy poziom ma ten sam pasek u góry: po lewej **„← poziom wyżej”**, obok droga („Statek › Szafka 4”), po prawej X. Esc działa jak „←”.
X zamyka do świata: na statku postać stoi w module, w terenie wraca do gry.

```
ORBITA: tablet B0R5-HOLOLINK połączony z komputerem statku (gracz siedzi w fotelu)
  skan planety, sygnatury, propozycje i głosy; lądowanie postanawia MG (głosy to podpowiedź),
  bez MG dowódca albo połowa załogi, żeby wyprawa nie utknęła
STATEK (po lądowaniu, moduł z obiektami)
  ├─ Kurier: rozmowa, racje za kryształy, lot w inne miejsce, zapasy
  ├─ Stół warsztatowy: kładziesz rzecz z pasa albo z plecaka (gdy masz go na sobie)
  ├─ Załoga: kogo zabrano, zdrowie, dowództwo i eskorta
  ├─ Karta postaci: cechy, umiejętności, talenty (dawny Rozwój)
  ├─ Szafki 1–12: każda przypisana jednej osobie z załogi
  ├─ Ładowarka: magazynki na stojaku
  ├─ Sejf: kryształy, wspólny; każdy wkłada i wyjmuje
  └─ Trap: wyjście na zewnątrz
TEREN: I otwiera ekwipunek (po prawej to, co leży obok, i eskorta)
```

Układ ekranów z rzeczami (szafka, ładowarka, sejf, stół, ekwipunek w terenie): **z lewej zawsze ekwipunek gracza** (pas i plecak),
**w środku postać** (miejsca na ciele, karta wybranej rzeczy pod nią), **z prawej oglądany obiekt**.

### 24a. Szafki
- 12 szafek z numerami; szafka *n* należy do *n*-tej osoby załogi (gracze i kompani, w kolejności wejścia na pokład).
- Właściciel zamyka swoją na klucz (otwiera tylko on), na szyfr (4 cyfry; otwiera każdy, kto go zna) albo zostawia otwartą. MG otwiera każdą.
- W środku siatka 6 × 12 (szafy na dużym statku). Gracz kładzie rzecz na wybraną kratkę (kliknij rzecz, potem kratkę; przeciąganie też działa). „Obróć” na karcie stawia rzecz dwukratkową pionowo.
- Nic się nie stakuje: jeden pistolet, jedna kratka. Stakują się tylko kryształy (sejf, sakwa).
- Ubiór jednego zestawu leży w pakunku 2 × 2, ale jego karta pokazuje każdą część osobno, bo każdą część ulepsza się osobno.
- Zapas statku sprzed szafek rozdaje po równo przeglądarka gracza z najniższym numerem postaci; osoba w mundurze ISB nie dostaje zestawów ubioru.
- Skóry i płyty leżą w ładowni przy stole warsztatowym, medpakiety statku bierze się u kuriera (Zapasy).

| Rzecz | Kratki |
|---|---|
| pistolet, nóż, skaner, lornetka, medpakiet, magazynek, czapka, pojedyncza część ubioru, płyta (kość) | 1 |
| karabin, narzędzie do wydobycia, ładowarka słoneczna, skóra zwinięta w rulon | 2 (1 × 2) |
| zestaw ubrania, napierśnik ISB z kompletem | 4 (2 × 2) |
| plecak mały / średni / duży (pusty) | 1 / 2 / 2 |

- Napierśnik ISB jest przypisany postaci (nosi go tylko ona) i ma jej stopień na naramienniku.

### 24b. Pas i plecak
- Pas ma 5 miejsc, gracz sam wybiera, co na nim wisi: pistolet 1, nóż 1, skaner 1, lornetka 1, apteczka 1, karabin 2. Karabin można też nieść
  na plecach, ale tylko bez plecaka. W ręku jest jedna rzecz z pasa (klawisze 1–5).
- Plecaki: mały 4 kratki (2 × 2), średni 8 (4 × 2), duży 12 (4 × 3). Rzeczy kładzie się na kratki jak w szafce; skóra to 2 kratki, płyta 1.
  Kryształy są w sakwie, osobno od plecaka.
- Bez plecaka niesiesz tylko pas (i karabin na plecach).

### 24c. Etapy
1. Nawigacja: tablet na orbicie, moduł statku z obiektami, jednolity pasek powrotu, układ lewo/środek/prawo. Szafki pokazują na razie wspólny zapas statku.
2. Szafki 12 × (5 × 6) z właścicielem i zamkiem, kładzenie na kratkę; serwer (pozycje rzeczy, numer szafki, zamek) i SQL.
3. Pas 5 miejsc i trzy plecaki z siatką; serwer i SQL. Pas jest we wspólnym rdzeniu (Desant, Śledztwa), więc zmiana idzie i tam.

### 24d. Postacie poprawiane przez MG
- Karta gracza z konsoli MG jest ważniejsza od kopii na wyprawie: przy każdym wejściu na wyprawę serwer bierze to, co jest teraz w karcie konta
  (`wyprawa_karta_odswiez`), z limitami dla kart MG (cechy do 7, umiejętności do 5, do 80 talentów, do 10 specjalizacji). Postać z kreatora,
  gdy konto nie ma karty w konsoli, zostaje bez zmian. Zmiana MG działa od następnego wejścia (odświeżenia strony).

### 24e. Skanery, moduł przesyłu danych, skóry bez plecaka

- Na statku jest 12 skanerów (po jednym na osobę) i 6 modułów przesyłu danych (0,3 kg). Trwające wyprawy dostają je z SQL 084.
- Moduł przesyłu danych: gdy nosisz go przy sobie, Holomapa pokazuje „Prześlij mapę” z imionami innych graczy. Paczka zawiera pamięć mapy (odkryte, przeskanowane, spod chmur) i znane złoża. Czeka na serwerze (plik tymczasowy, najwyżej 3 na osobę). Dociera do odbiorcy przy jego najbliższym zapisie, jeśli on też ma moduł przy sobie. Przy odbiorze mapy się scalają: nic nie znika, wygrywa lepsza wiedza.
- Gdy skórujesz zwierzę bez plecaka na plecach, skóry i płyty od razu bierze eskorta stojąca obok (zdarzenie „przekaz” z l: 1, bez kryształów). Bez eskorty łup trafia do zdjętego plecaka i gra o tym mówi.
