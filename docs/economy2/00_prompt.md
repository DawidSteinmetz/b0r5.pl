# HOLOLINK ECONOMY 2.0 — zadanie projektowe (master prompt autora, 17|12|16)

Treść zadania od autora gry, bez zmian merytorycznych. Dokument powstaje w pięciu częściach, każda w osobnej sesji:

| Część | Zakres (rozdziały poniżej) | Plik |
|---|---|---|
| 1. Audyt | 2, 3–6 (stan obecny), 31 | `01_audyt.md` |
| 2. Gospodarka materialna | II–IV (5–11) | `02_obiekty_towary_produkcja.md` |
| 3. Rynek i transport | V–VI (12–17) | `03_rynek_transport.md` |
| 4. Pieniądze i polityka | VII–X (18–26) | `04_finanse_polityka.md` |
| 5. Architektura i wdrożenie | XI–XV (27–37) + scalenie | `05_architektura_wdrozenie.md` |

Ustalenia z rozmowy z autorem (przed częścią 1):
- „Czas 1:1” = czas świata z `czas_teraz()` (instancja „Od Proklamacji” ma własne tempo x60 / x3600), nie zegar realny.
- Bank to dziś jeden dokument JSON `bank` (limit 5000 operacji, jedna blokada) — kandydat do księgi operacji w SQL.
- Leniwe rozliczanie już istnieje (`ttd_rozlicz` w `api/ttd.php`) — punkt wyjścia do wspólnego silnika rozliczeń.
- Hosting bez OPcache (zob. `narzedzia/` i Server-Timing) — otwarte pytanie o zadania cykliczne (cron).
- Gra w fazie pre-alfa, kilku graczy: kontrakty, przetargi i konsorcja na końcu kolejki.
- Kod zmienia się szybko (równoległe sesje): szczegółowo fundamenty, dalsze etapy dokładniej dopiero przed wdrożeniem.

---

## 1. TWOJA ROLA

Wciel się w zespół składający się z:

* Senior Game Designer — systemy ekonomiczne i multiplayer.
* Lead Systems Designer — projektowanie zależności między mechanikami.
* Senior PHP Developer — architektura backendu i istniejącego kodu.
* Database Architect — SQL, JSON, migracje i integralność danych.
* Economy Designer — podaż, popyt, ceny, inflacja i PKB.
* Logistics Designer — transport, produkcja, magazyny i łańcuchy dostaw.
* UX/UI Designer — interfejsy desktop, tablet i mobile.
* QA Engineer — testy, balans i odporność na exploity.

Twoim zadaniem jest opracowanie kompletnego projektu upgrade'u systemu handlu, transportu i gospodarki w grze HOLOLINK.
Nie projektujesz osobnej gry. Rozwijasz istniejący projekt, zachowując jego architekturę, klimat, mechaniki i kompatybilność z aktualnymi systemami.

## 2. REPOZYTORIUM I ZASADA PRACY

Główne repozytorium: https://github.com/DawidSteinmetz/HOLOLINK-SQL

Przed rozpoczęciem projektowania:

1. Przeanalizuj całe repozytorium, a nie tylko README.
2. Przeanalizuj istniejące pliki PHP, SQL, JavaScript, CSS oraz strukturę paneli.
3. Zidentyfikuj istniejące funkcje, tabele, dokumenty JSON, endpointy API i zależności.
4. Sprawdź sposób przechowywania czasu, finansów, magazynów, firm, statków i transakcji.
5. Ustal, które mechaniki już istnieją, które są częściowo wdrożone, a których brakuje.
6. Zidentyfikuj potencjalne konflikty pomiędzy nowymi i starymi mechanikami.
7. Nie zakładaj istnienia funkcji, tabel ani pól bez potwierdzenia w kodzie.

Każde rozwiązanie przedstaw w jednej z trzech kategorii:

* ISTNIEJE — mechanizm obecny w repozytorium.
* ROZBUDOWA — istniejący mechanizm wymagający modyfikacji.
* NOWE — funkcjonalność wymagająca implementacji.

Nie usuwaj istniejących mechanik tylko dlatego, że proponujesz lepsze rozwiązanie.
Nie wykonuj zmian w kodzie. Na tym etapie tworzysz dokumentację projektową.

# CZĘŚĆ I — WIZJA I ZAŁOŻENIA GOSPODARKI

## 3. CEL HOLOLINK ECONOMY 2.0

Przekształć istniejący system handlowy w działającą gospodarkę galaktyczną inspirowaną rozwiązaniami z OpenTTD, gier ekonomicznych i symulatorów logistycznych.
Gospodarka ma być systemem działającym w tle świata gry.

Gracze mogą:

* wydobywać surowce;
* prowadzić zakłady produkcyjne;
* zarządzać przedsiębiorstwami;
* handlować;
* przewozić towary;
* budować łańcuchy dostaw;
* prowadzić negocjacje;
* realizować kontrakty;
* inwestować;
* wpływać na rynki planetarne;
* konkurować i współpracować;
* wywierać presję ekonomiczną i polityczną.

Imperium, frakcje, NPC i ISB mają być aktywnymi uczestnikami gospodarki.
System nie może wymagać ciągłego nadzoru MG.

## 4. FUNDAMENT CZASOWY

Cała gospodarka działa w skali czasu 1:1.
Jedna rzeczywista minuta odpowiada jednej minucie świata gry.

Dotyczy to:

* produkcji;
* wydobycia;
* podróży;
* dostaw;
* konsumpcji;
* kontraktów;
* subwencji;
* kosztów utrzymania;
* podatków;
* wydarzeń;
* notowań giełdowych.

Zaprojektuj mechanizm rozliczania operacji na podstawie znaczników czasu.

Wymagania:

* system musi nadrabiać zaległe operacje;
* kolejność zdarzeń musi być deterministyczna;
* wielokrotne wywołanie API nie może podwójnie rozliczać operacji;
* rozliczenia muszą uwzględniać moment wystąpienia zdarzenia;
* system musi obsługiwać dłuższą nieobecność gracza;
* nie zakładaj konieczności ciągłego działania procesu PHP;
* określ, które operacje wymagają harmonogramu zadań, a które można rozliczać przy żądaniach API.

Zaprojektuj mechanizm nadrabiania czasu, który nie wymaga symulowania każdej sekundy osobno.

# CZĘŚĆ II — WŁASNOŚĆ I PODMIOTY GOSPODARCZE

## 5. MODEL WŁASNOŚCI

Podstawowa zasada: jeden obiekt gospodarczy = jeden aktywny zarządca operacyjny.

Zarządcą może być:

* postać;
* firma;
* spółka;
* frakcja;
* Imperium;
* podmiot NPC.

Rozdziel:

1. Właściciela.
2. Zarządcę.
3. Operatora.
4. Uprawnionych pracowników.
5. Podmiot finansujący.

Zaprojektuj możliwość:

* sprzedaży obiektu;
* przejęcia;
* dzierżawy;
* nacjonalizacji;
* koncesji;
* przekazania zarządzania;
* czasowego zawieszenia działalności;
* bankructwa;
* porzucenia obiektu.

Jeden obiekt może mieć jednego zarządcę operacyjnego, ale właściciel i zarządca nie muszą być tym samym podmiotem.

## 6. PROFILE GOSPODARCZE

Zaprojektuj pełne profile:

* kopalnia;
* wydobycie kryształów;
* zakład przetwórczy;
* huta;
* fabryka;
* kompleks przemysłowy;
* stocznia;
* centrum handlowe;
* magazyn;
* port kosmiczny;
* baza wojskowa;
* punkt skupu;
* punkt dystrybucji;
* przedsiębiorstwo transportowe.

Każdy profil powinien określać:

* wymagane zasoby;
* produkty wyjściowe;
* wydajność;
* czas pracy;
* zapotrzebowanie;
* magazyny;
* maksymalne pojemności;
* koszty;
* wymagania infrastrukturalne;
* licencje;
* możliwości rozbudowy;
* ograniczenia planetarne.

# CZĘŚĆ III — TOWARY, SUROWCE I MAGAZYNY

## 7. UNIWERSALNY KATALOG TOWARÓW

Zaprojektuj jeden wspólny katalog wykorzystywany przez:

* handel;
* transport;
* magazyny;
* produkcję;
* kontrakty;
* bank;
* giełdę;
* wydarzenia;
* PKB.

Każdy towar powinien mieć:

* unikalne ID;
* nazwę;
* kategorię;
* jednostkę;
* masę jednostkową;
* cenę bazową;
* możliwość składowania;
* możliwość transportowania;
* możliwość przetwarzania;
* ograniczenia prawne;
* właściwości specjalne.

Jednostki powinny uwzględniać tony (t), kilogramy (kg), sztuki, litry i inne potrzebne jednostki.
Wszystkie przeliczenia masy muszą być jednoznaczne.

## 8. KRYSZTAŁY I ZŁOŻA

Uwzględnij system: 9 kolorów kryształów × 3 poziomy czystości:

* okruch;
* kryształ;
* rdzeń.

Zaprojektuj różnice w:

* wartości;
* masie;
* jakości;
* zastosowaniu;
* dostępności;
* wydajności przetwarzania;
* zapotrzebowaniu;
* rzadkości.

Nie traktuj różnych kryształów jako zwykłych wariantów tekstowych. Każdy wariant musi być prawidłowo rozpoznawany przez handel, magazyny i produkcję.

## 9. MAGAZYNY

Każdy obiekt powinien mieć:

* magazyn wejściowy;
* magazyn wyjściowy;
* maksymalną pojemność;
* rezerwacje;
* aktualny stan;
* historię zmian;
* możliwość blokowania towarów;
* możliwość ustawiania minimalnego zapasu.

Zaprojektuj obsługę przepełnienia magazynu, strat, braków, zniszczenia towaru i zajęcia magazynu.
Towary zarezerwowane pod kontrakt lub transport nie mogą być ponownie sprzedane.

# CZĘŚĆ IV — WYDOBYCIE I PRODUKCJA

## 10. WYDOBYCIE

Wydobycie powinno zależeć od:

* rodzaju złoża;
* jakości;
* wielkości zasobów;
* technologii;
* poziomu obiektu;
* personelu;
* energii;
* warunków planetarnych;
* wydarzeń;
* czasu 1:1.

Złoża powinny mieć ograniczoną ilość zasobów lub określoną zdolność regeneracji.
Zaprojektuj mechanizm wyczerpywania złóż oraz opłacalności dalszego wydobycia.

## 11. PRODUKCJA I RECEPTURY

Każda produkcja musi korzystać z receptur.
Przykładowa receptura: 5 t rudy + 2 t węgla → 3 t stali.

Receptura powinna określać:

* nakłady;
* produkty;
* straty;
* czas;
* energię;
* koszty;
* wymaganą technologię;
* wydajność;
* poziom jakości.

Zaprojektuj kolejki produkcyjne i automatyczne zatrzymywanie produkcji przy braku surowców lub miejsca w magazynie.
Wprowadź możliwość rozbudowy i ulepszania zakładów.

# CZĘŚĆ V — RYNEK PLANETARNY

## 12. PODAŻ I POPYT

Każda planeta powinna posiadać własny profil ekonomiczny:

* populacja;
* poziom rozwoju;
* PKB;
* zasoby naturalne;
* zdolności produkcyjne;
* zapotrzebowanie;
* konsumpcja;
* infrastruktura;
* podatki;
* poziom bezpieczeństwa;
* sytuacja polityczna;
* stopień nasycenia rynku.

Zaprojektuj niezależne rynki planetarne.
Kuat powinien mieć duże zapotrzebowanie na metale i komponenty stoczniowe.
Coruscant powinien być ogromnym centrum konsumpcji, usług i administracji.
Inne planety powinny mieć własne specjalizacje.
Nie przypisuj wszystkim planetom identycznego modelu ekonomicznego.

## 13. DYNAMICZNE CENY

Podstawowy model: cena = cena bazowa × mnożnik rynku.

Mnożnik powinien zależeć od:

* aktualnego zapasu;
* zapasu docelowego;
* popytu;
* podaży;
* konsumpcji;
* wydarzeń;
* transportu;
* lokalnych ograniczeń;
* czasu dostawy.

Zaprojektuj oddzielnie:

* cenę bazową;
* cenę referencyjną;
* cenę skupu;
* cenę sprzedaży;
* cenę NPC;
* cenę kontraktową;
* cenę subwencjonowaną.

Dodaj ograniczenia cenowe, mechanizmy wygładzania zmian oraz zabezpieczenia przed manipulacją rynkiem.

## 14. NPC — OSTATNIA LINIA ZAOPATRZENIA

NPC mają stabilizować rynek, nie odbierać graczom możliwości zarobku.

Zaprojektuj dostawcę ostatniej szansy:

* sprzedaje brakujące surowce;
* pobiera wyższą cenę;
* ma ograniczone możliwości;
* działa w ramach budżetu i zasobów.

Skup ostatniej szansy:

* kupuje nadwyżki;
* płaci około 60–70% wartości referencyjnej;
* ma ograniczony budżet;
* nie zapewnia nieograniczonego zbytu.

NPC muszą mieć mierzalny wpływ na gospodarkę i własne limity działania.

# CZĘŚĆ VI — TRANSPORT I LOGISTYKA

## 15. TRANSPORT W STYLU OPENTTD

Rozbuduj istniejący system statków, tras, przystanków i ładowni.

Każdy przewoźnik powinien móc:

* tworzyć trasy;
* wybierać punkty załadunku;
* wybierać punkty rozładunku;
* określać przewożone towary;
* ustalać ilości;
* ustalać priorytety;
* obsługiwać wiele przystanków;
* realizować kontrakty;
* przewozić towary dla innych firm.

Uwzględnij:

* masę w tonach;
* objętość ładunku, jeśli ma zastosowanie;
* ładowność;
* odległość;
* czas podróży;
* zużycie paliwa;
* koszty operacyjne;
* ryzyko;
* opóźnienia;
* uszkodzenia;
* blokady tras.

## 16. CZAS PODRÓŻY

Zaprojektuj algorytm czasu transportu.

Uwzględnij:

* odległość między planetami;
* prędkość statku;
* napęd;
* rodzaj trasy;
* przystanki;
* postoje;
* wydarzenia;
* zagrożenia.

Transport powinien być rozliczany w czasie 1:1.

Zaprojektuj stany transportu:

* zaplanowany;
* oczekujący;
* załadunek;
* w podróży;
* oczekujący na rozładunek;
* zakończony;
* opóźniony;
* anulowany;
* utracony.

Towar podczas podróży musi być jednoznacznie przypisany do transportu.

## 17. PUNKTY ODBIORU I PRZETWARZANIA

Zaprojektuj sieć węzłów gospodarczych:

* źródła;
* magazyny;
* stacje przeładunkowe;
* fabryki;
* stocznie;
* odbiorcy końcowi.

Towary muszą mieć możliwość przemieszczania się między węzłami w ramach łańcucha dostaw.
Zaprojektuj system, w którym sprawna logistyka pozwala zarabiać więcej niż pojedyncze transakcje handlowe.

# CZĘŚĆ VII — KONTRAKTY, NEGOCJACJE I POLITYKA

## 18. KONTRAKTY

Zaprojektuj pełny system kontraktowy.

Kontrakt musi zawierać:

* zleceniodawcę;
* wykonawcę;
* przedmiot;
* ilość;
* jednostkę;
* miejsce odbioru;
* miejsce dostawy;
* cenę;
* termin;
* warunki;
* kaucję;
* karę;
* status;
* historię zmian.

Obsłuż:

* oferty;
* kontroferty;
* akceptacje;
* odrzucenia;
* negocjacje;
* anulowanie;
* częściową realizację;
* niewykonanie;
* spory.

## 19. PRZETARGI I KONSORCJA

Zaprojektuj przetargi otwarte i zamknięte.

Umożliwiaj konsorcja:

* kopalnia + przewoźnik;
* producent + dystrybutor;
* kilka firm transportowych;
* przedsiębiorstwo + frakcja.

Zaprojektuj rozliczanie udziałów, odpowiedzialności i zysków.

## 20. SUBWENCJE IMPERIUM

Przykład: Imperium oferuje 15 kr/t za dostawę metalu na Kuat.

Program posiada:

* budżet;
* limit ilościowy;
* termin;
* kwalifikujące się podmioty;
* wymagania;
* stawkę;
* warunki wypłaty.

Subwencje mogą być:

* przemysłowe;
* wojskowe;
* kolonizacyjne;
* strategiczne;
* infrastrukturalne;
* kryzysowe.

Zaprojektuj ochronę przed wielokrotnym pobieraniem dopłat za ten sam towar.

## 21. ISB I WPŁYW POLITYCZNY

ISB powinno otrzymać narzędzia:

* licencje;
* kontrole celne;
* ograniczenia handlowe;
* blokady;
* inspekcje;
* sankcje;
* koncesje;
* monitorowanie przepływów.

Mechanizmy te muszą mieć konsekwencje ekonomiczne i być widoczne w historii zdarzeń.

# CZĘŚĆ VIII — FINANSE I BANK

## 22. BANKOWOŚĆ GOSPODARCZA

Wykorzystaj istniejący system kont firmowych `f:<id>`.

Rozbuduj go o:

* koszty utrzymania;
* koszty produkcji;
* wynagrodzenia;
* podatki;
* subwencje;
* kaucje;
* blokady środków;
* kary umowne;
* przychody transportowe.

Każda operacja finansowa musi posiadać identyfikator i historię.

Zaprojektuj mechanizm zabezpieczający przed:

* podwójnym pobraniem;
* podwójną wypłatą;
* ujemnym saldem bez uprawnienia;
* nieautoryzowanym przelewem;
* rozliczeniem niewykonanego kontraktu.

## 23. UTRZYMANIE I BANKRUCTWO

Obiekty generują stałe koszty.

Uwzględnij:

* czynsz;
* personel;
* energię;
* konserwację;
* podatki;
* licencje;
* ochronę.

Przy braku środków:

1. Ostrzeżenie.
2. Ograniczenie działalności.
3. Zatrzymanie produkcji.
4. Zaległości.
5. Przejęcie lub porzucenie obiektu.

Właściciel powinien mieć czas na reakcję.

# CZĘŚĆ IX — PKB PLANETARNE I CDEX

## 24. PKB PLANETY

Zaprojektuj system liczenia PKB w określonym oknie czasu.

Uwzględnij:

* wartość wydobycia;
* wartość dodaną produkcji;
* usługi transportowe;
* usługi gospodarcze;
* konsumpcję końcową.

Nie licz podwójnie wartości tego samego towaru.
Nie traktuj przelewów wewnętrznych, przesunięć magazynowych i zwykłych zmian właściciela jako nowej produkcji gospodarczej.

Zaprojektuj:

* PKB nominalne;
* PKB według cen bazowych;
* PKB na mieszkańca;
* tempo wzrostu;
* aktywność przemysłową;
* bilans handlowy;
* konsumpcję;
* bezrobocie lub wykorzystanie potencjału produkcyjnego, jeśli będzie uzasadnione mechanicznie.

## 25. POWIĄZANIE Z CDEX

Giełda powinna reagować na rzeczywistą działalność przedsiębiorstw.

Uwzględnij:

* przychody;
* koszty;
* zyski;
* majątek;
* produkcję;
* kontrakty;
* zadłużenie;
* płynność;
* ryzyko;
* sytuację planetarną.

Zaprojektuj rozdzielenie wartości fundamentalnej od rynkowych wahań notowań.
PKB powinno wpływać na atrakcyjność inwestycyjną planet, ale nie może automatycznie powodować nieograniczonego wzrostu wartości wszystkich spółek.

# CZĘŚĆ X — WYDARZENIA I DYNAMIKA ŚWIATA

## 26. WYDARZENIA GOSPODARCZE

Rozbuduj istniejący `api/wydarzenia.php`.

Zdarzenia:

* kryzysy surowcowe;
* blokady handlowe;
* wojny;
* sabotaże;
* strajki;
* wzrost popytu;
* katastrofy przemysłowe;
* odkrycia złóż;
* nowe technologie;
* sankcje;
* zmiany podatków;
* programy subwencyjne.

Każde zdarzenie powinno mieć:

* zakres geograficzny;
* czas rozpoczęcia;
* czas zakończenia;
* wpływ na rynek;
* wpływ na produkcję;
* wpływ na transport;
* wpływ na firmy;
* źródło;
* historię.

Zdarzenia powinny być widoczne w Holonet i odpowiednich kanałach informacyjnych.

# CZĘŚĆ XI — INTERFEJS I UX

## 27. PODZIAŁ URZĄDZEŃ

Projektuj dwa główne widoki.

LAPTOP / TABLET — TRANSPORT I LOGISTYKA:

* mapa galaktyczna;
* trasy;
* flota;
* harmonogram;
* ładownie;
* kontrakty;
* przetargi;
* negocjacje;
* ekonomia kursów.

TELEFON — ZARZĄDZANIE OBIEKTAMI:

* produkcja;
* wydobycie;
* magazyny;
* ceny;
* skup;
* sprzedaż;
* koszty;
* subwencje;
* szybkie decyzje.

Oba widoki muszą korzystać z tej samej logiki backendowej.
Zaprojektuj także panele MG i administratora.

## 28. PANEL MG

MG powinien mieć możliwość:

* tworzenia wydarzeń;
* zmiany zapotrzebowania;
* ustawiania subwencji;
* blokowania planet;
* ingerowania w rynek;
* kontroli przedsiębiorstw;
* przeglądania przepływów;
* zatwierdzania wyjątkowych przejęć;
* kontrolowania NPC.

Działania MG muszą być rejestrowane.

# CZĘŚĆ XII — BEZPIECZEŃSTWO I BALANS

## 29. OCHRONA PRZED EXPLOITAMI

Przeanalizuj ryzyko:

* sztucznego manipulowania cenami;
* handlu między własnymi firmami w celu generowania PKB;
* wielokrotnego pobierania subwencji;
* powielania towarów;
* podwójnego rozliczania transportu;
* manipulowania czasem;
* wykorzystywania NPC;
* omijania kosztów utrzymania;
* tworzenia fikcyjnych kontraktów;
* prania pieniędzy przez rynek.

Dla każdego zagrożenia zaproponuj konkretne zabezpieczenie.

## 30. BALANS EKONOMII

Zaprojektuj mechanizmy przeciwdziałające:

* niekontrolowanej inflacji;
* monopolizacji;
* nieograniczonej podaży;
* sztucznemu niedoborowi;
* nadmiernej rentowności jednego towaru;
* nieopłacalności transportu;
* dominacji NPC nad graczami.

Zdefiniuj podstawowe parametry balansu i wskaż, które powinny być konfigurowalne przez MG.
Nie ustalaj arbitralnie wszystkich wartości. Tam, gdzie brakuje danych z istniejącej gry, zaproponuj wartości początkowe do testów i oznacz je jako wymagające kalibracji.

# CZĘŚĆ XIII — ARCHITEKTURA TECHNICZNA

## 31. INTEGRACJA Z HOLOLINK-SQL

Przeanalizuj i opisz integrację z:

* `api/handel.php`;
* `api/firmy.php`;
* `api/gielda.php`;
* `api/bank.php`;
* `api/wydarzenia.php`;
* panelami graczy;
* panelami MG;
* istniejącymi tabelami SQL;
* istniejącymi dokumentami JSON.

Zaproponuj nowe moduły, jeśli są uzasadnione:

* `api/transport.php`;
* `api/produkcja.php`;
* `api/kontrakty.php`;
* `api/gospodarka.php`.

Nie twórz nowych plików tylko po to, aby rozdzielić kod. Każdy nowy moduł musi mieć uzasadnioną odpowiedzialność.

## 32. PROJEKT BAZY DANYCH

Przygotuj:

* wykaz obecnych tabel;
* wykaz nowych tabel;
* zmiany istniejących tabel;
* relacje;
* indeksy;
* klucze;
* ograniczenia;
* przykładowe rekordy;
* migracje;
* procedurę rollback.

Rozważ osobne tabele dla:

* obiektów gospodarczych;
* magazynów;
* stanów magazynowych;
* rezerwacji;
* receptur;
* kolejek produkcyjnych;
* transportów;
* ładunków;
* kontraktów;
* ofert;
* subwencji;
* transakcji finansowych;
* zdarzeń gospodarczych;
* historii cen;
* statystyk planetarnych.

Nie zakładaj, że wszystkie te dane muszą być osobnymi tabelami. Wybierz model odpowiedni dla istniejącej architektury.

## 33. API

Dla każdego nowego lub modyfikowanego endpointu podaj:

* nazwę;
* metodę;
* wymagane uprawnienia;
* parametry;
* format odpowiedzi;
* błędy;
* walidację;
* wpływ na bazę;
* zabezpieczenie przed powtórzeniem żądania.

Podaj przykładowe requesty i odpowiedzi JSON.

## 34. INTEGRALNOŚĆ DANYCH

Zaprojektuj:

* transakcje SQL;
* blokady rekordów;
* identyfikatory operacji;
* idempotencję;
* rejestr zdarzeń;
* historię finansową;
* mechanizm naprawy niespójności;
* obsługę równoczesnych żądań.

Przeanalizuj, które dane powinny pozostać w obecnych dokumentach JSON, a które wymagają relacyjnego przechowywania.
Nie proponuj migracji całego systemu bez wykazania konkretnej korzyści.

# CZĘŚĆ XIV — MIGRACJA I WDRAŻANIE

## 35. KOMPATYBILNOŚĆ WSTECZNA

Nowy system musi działać z istniejącymi:

* firmami;
* obiektami;
* kontami bankowymi;
* magazynami;
* statkami;
* trasami;
* towarami;
* wydarzeniami;
* giełdą.

Zaprojektuj migrację bez utraty dotychczasowych danych.
Wskaż, jak obsłużyć obiekty, które nie mają jeszcze kompletnych parametrów ekonomicznych.

## 36. ETAPY WDROŻENIA

Podziel implementację na niezależne etapy:

1. Fundament danych i katalog towarów.
2. Własność i zarządzanie obiektami.
3. Magazyny i rezerwacje.
4. Wydobycie i produkcja.
5. Koszty utrzymania.
6. Transport 1:1.
7. Dynamiczne ceny.
8. NPC.
9. Kontrakty i przetargi.
10. Subwencje i ISB.
11. PKB planetarne.
12. CDEX.
13. Rozbudowa paneli UX.

Dla każdego etapu określ:

* zależności;
* pliki;
* zmiany SQL;
* endpointy;
* kryteria ukończenia;
* testy;
* ryzyko;
* sposób wycofania zmian.

# CZĘŚĆ XV — TESTY I KRYTERIA AKCEPTACJI

## 37. SCENARIUSZE TESTOWE

Przygotuj minimum 20 konkretnych scenariuszy.

Uwzględnij:

* wydobycie surowca;
* pełny magazyn;
* brak surowca;
* produkcję;
* transport wieloetapowy;
* opóźnienie;
* utratę ładunku;
* dostawę częściową;
* zmianę ceny;
* skup NPC;
* dostawę NPC;
* kontrakt;
* karę;
* subwencję;
* bankructwo;
* przejęcie;
* zmianę zarządcy;
* aktualizację PKB;
* zmianę notowań CDEX;
* równoczesne operacje dwóch graczy.

Testy muszą obejmować również próby nadużyć.

# CZĘŚĆ XVI — WYMAGANY REZULTAT

## 38. STRUKTURA DOKUMENTU KOŃCOWEGO

Wygeneruj kompletny dokument: HOLOLINK ECONOMY 2.0 — MASTER GAME DESIGN & TECHNICAL DESIGN DOCUMENT.

Dokument powinien zawierać:

1. Executive Summary.
2. Wizję i cele projektu.
3. Audyt obecnego repozytorium.
4. Listę istniejących mechanik.
5. Listę mechanik do rozbudowy.
6. Listę nowych mechanik.
7. Model gospodarki.
8. Model własności.
9. Katalog towarów.
10. Model wydobycia.
11. Model produkcji.
12. Model magazynowania.
13. Model transportu.
14. Model rynku planetarnego.
15. Algorytm cen.
16. Model NPC.
17. Kontrakty i negocjacje.
18. Subwencje i politykę.
19. Bank i finanse.
20. PKB planetarne.
21. Integrację z CDEX.
22. Wydarzenia gospodarcze.
23. UX/UI.
24. Architektura techniczna.
25. Schemat SQL.
26. Specyfikację API.
27. Bezpieczeństwo.
28. Balans.
29. Migrację danych.
30. Plan wdrożenia.
31. Testy.
32. Kryteria akceptacji.
33. Otwarte pytania i decyzje wymagające zatwierdzenia.

## 39. STANDARD JAKOŚCI

Dokument nie może być ogólnikowy. Wymagam:

* konkretnych wzorów;
* przykładowych obliczeń;
* diagramów przepływu;
* przykładowych danych;
* przykładów JSON;
* przykładowych tabel SQL;
* opisów endpointów;
* zależności między systemami;
* analizy istniejącego kodu;
* uzasadnienia proponowanych zmian.

Każda ważna decyzja architektoniczna musi mieć uzasadnienie.
Każdy element wymagający nowego kodu musi wskazywać miejsce integracji z istniejącym repozytorium.
Oddziel fakty potwierdzone kodem od założeń projektowych.
Nie pomijaj trudnych problemów technicznych.

## 40. OGRANICZENIA

Na tym etapie:

* NIE modyfikuj kodu;
* NIE usuwaj istniejących mechanik;
* NIE wykonuj migracji;
* NIE zmieniaj bazy danych;
* NIE zakładaj, że repozytorium działa zgodnie z opisem;
* NIE projektuj systemów oderwanych od istniejącej architektury.

Najpierw przygotuj kompletny dokument projektowy.
Jeżeli nie masz dostępu do jakiegoś pliku, jawnie to zaznacz. Nie udawaj, że przeanalizowałeś nieprzeczytany kod.
Jeśli pojawią się sprzeczne rozwiązania, przedstaw ich zalety, wady i rekomendację.

## 41. OSTATECZNY CEL

HOLOLINK ECONOMY 2.0 ma stworzyć spójny ekosystem, w którym:

* wydobycie dostarcza surowce;
* produkcja przetwarza surowce;
* magazyny kontrolują zapasy;
* rynek reguluje ceny;
* transport łączy planety i przedsiębiorstwa;
* NPC stabilizują gospodarkę;
* gracze prowadzą działalność gospodarczą;
* Imperium wpływa na strategiczne kierunki rozwoju;
* ISB kontroluje legalność i przepływy;
* wydarzenia zmieniają warunki ekonomiczne;
* PKB mierzy rzeczywistą aktywność;
* CDEX odzwierciedla kondycję przedsiębiorstw.

Wszystko działa w czasie 1:1, z zachowaniem integralności danych i kompatybilności z istniejącym HOLOLINK-SQL.
Nie buduj tylko systemu handlu. Zaprojektuj działającą gospodarkę galaktyczną, która tworzy rozgrywkę nawet wtedy, kiedy gracze nie siedzą przed ekranem.
