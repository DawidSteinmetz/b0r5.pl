# Pulpity ISD do malowania (PLIK GENEROWANY: renderuj_do_grafiki.py)

Każdy pulpit: `_tlo.png` (obudowa, strefy elementów przezroczyste — to przemalowujesz),
`_wzor.png` (podgląd ze strefami i liniami kadrów), `_maska.png` (strefy białe — do zaznaczenia).
Gotową grafikę zapisz w tym samym rozmiarze, a strefy elementów zostaw przezroczyste
(gra rysuje w nich ekrany, suwaki, lampki i przyciski). Każdy pulpit ma 3840 × 2160 i elementy tylko w żółtej
ramce; poza nią obraz może zostać ucięty (4:3 — boki, 21:9 — góra i dół). Podwójne (ściana, folder podwojne/)
wypełniają żółtą ramkę;
pojedyncze (doki, folder pojedyncze/) mają pół szerokości i stoją na środku — boki to tło do domalowania.

## L1 — Reaktor główny (podwójny, 3840 × 2160)

- **E1** (ekran, x 1430 y 330 980×980): rdzeń główny: 60 × 60 okrągłych lampek-żył, świeci tyle, ile Hz, równomiernie
- **SL** (suwak, x 1270 y 380 110×880): Hz rdzenia (stopnie natywne)
- **SP** (suwak, x 2460 y 380 110×880): wkład paliwa rdzenia
- **F1** (fader, x 640 y 420 70×690): rozdział rdzenia: osłony
- **F2** (fader, x 820 y 420 70×690): rozdział rdzenia: silniki
- **F3** (fader, x 1000 y 420 70×690): rozdział rdzenia: broń
- **A1** (lampa, środek 735,1220 r 36): ciepło rdzenia: zielona / żółta / czerwona
- **A2** (lampa, środek 975,1220 r 36): dławienie rdzenia (70% mocy)
- **G1** (lampa, środek 2770,420 r 40): żyła 1 · lewy generator osłon
- **G2** (lampa, środek 2960,420 r 40): żyła 1 · radar
- **G3** (lampa, środek 3150,420 r 40): żyła 1 · prawy generator osłon
- **G4** (lampa, środek 2770,590 r 40): żyła 2 · lewy silnik
- **G5** (lampa, środek 2960,590 r 40): żyła 2 · środkowy silnik
- **G6** (lampa, środek 3150,590 r 40): żyła 2 · prawy silnik
- **G7** (lampa, środek 2770,760 r 40): żyła 3 · lewe silniki manewrowe
- **G8** (lampa, środek 2960,760 r 40): żyła 3 · desynchronizacja silników manewrowych
- **G9** (lampa, środek 3150,760 r 40): żyła 3 · prawe silniki manewrowe
- **G10** (lampa, środek 2770,930 r 40): żyła 4 · lewa bateria turbolaserów
- **G11** (lampa, środek 2960,930 r 40): żyła 4 · bateria dział jonowych
- **G12** (lampa, środek 3150,930 r 40): żyła 4 · prawa bateria turbolaserów
- **G13** (lampa, środek 2770,1100 r 40): żyła 5 · szybkie działka lewej burty
- **G14** (lampa, środek 2960,1100 r 40): żyła 5 · szybkie działka dziobowe
- **G15** (lampa, środek 3150,1100 r 40): żyła 5 · szybkie działka prawej burty
- **K1** (klawisz, x 600 y 1400 1060×120): AUTO-BALANS Hz (osłony i baterie na Hz rdzenia — szybsza regeneracja)
- **K2** (klawisz, x 600 y 1550 240×120): wzmocnij generator mocy
- **K3** (klawisz, x 873 y 1550 240×120): wzmocnij reaktor uzbrojenia
- **K4** (klawisz, x 1146 y 1550 240×120): wyrównaj dystrybucję mocy
- **K5** (klawisz, x 1419 y 1550 240×120): wyrównaj zasilanie baterii
- **K6** (klawisz, x 600 y 1700 240×120): silniki na reaktor zapasowy
- **K7** (klawisz, x 873 y 1700 240×120): systemy na reaktor przedni
- **K8** (klawisz, x 1146 y 1700 240×120): synchronizacja uzbrojenia z rdzeniem
- **K9** (klawisz, x 1419 y 1700 240×120): synchronizacja generatora z osłonami
- **E3** (ekran, x 1720 y 1400 660×420): podgląd przegrzania rdzenia: ciepło, progi dławienia, przebieg
- **R1** (oslona, x 2480 y 1410 160×210): osłonięty: WZMOCNIJ RDZEŃ
- **R2** (oslona, x 2680 y 1410 160×210): osłonięty: awaryjny zrzut ciepła
- **L** (lampa, środek 2970,1470 r 36): rdzeń gotowy
- **T** (przelacznik, x 3110 y 1430 70×160): strojenie: ręczne / AUTO
- **B1** (klawisz, x 2480 y 1680 160×120): wyrównaj reaktory
- **B2** (klawisz, x 2680 y 1680 160×120): Hz rdzenia: AUTO

## L2 — Desant (podwójny, 3840 × 2160)

- **SL** (suwak, x 580 y 380 110×880): promy w fali: ile Sentineli startuje rozkazem START FALI
- **E2** (ekran, x 730 y 370 640×640): hangar Sentineli: w hangarze / w locie / na powierzchni
- **E1** (ekran, x 1450 y 350 940×940): powierzchnia planety: miejsce desantu (dotyk), Sentinele w locie, oddziały, zakazy MG
- **E3** (ekran, x 2470 y 370 640×640): oddziały: stan, XP, rozkaz i kolejka rozkazów
- **SP** (suwak, x 3150 y 380 110×880): odstęp startów w fali (0–60 s)
- **A1** (lampa, środek 850,1120 r 36): hangar gotowy
- **A2** (lampa, środek 1050,1120 r 36): prom w locie
- **A3** (lampa, środek 1250,1120 r 36): zakaz desantu (MG)
- **A4** (lampa, środek 2590,1120 r 36): oddział w walce
- **A5** (lampa, środek 2790,1120 r 36): straty
- **A6** (lampa, środek 2990,1120 r 36): łączność z ziemią
- **K1** (klawisz, x 640 y 1410 380×115): czasy lotu do wskazanego miejsca
- **K2** (klawisz, x 1050 y 1410 380×115): start wybranego promu
- **K3** (klawisz, x 1460 y 1410 380×115): start tylu promów, ile na suwaku
- **K4** (klawisz, x 1870 y 1410 380×115): wybrany Sentinel wraca do hangaru
- **K5** (klawisz, x 2280 y 1410 380×115): wszystkie Sentinele wracają
- **K6** (klawisz, x 640 y 1545 380×115): NAPRZÓD
- **K7** (klawisz, x 1050 y 1545 380×115): ZAJMIJ POZYCJĘ
- **K8** (klawisz, x 1460 y 1545 380×115): PRZECZESZ
- **K9** (klawisz, x 1870 y 1545 380×115): WYCOFAJ
- **K10** (klawisz, x 2280 y 1545 380×115): następny rozkaz do kolejki (jak Shift)
- **K11** (klawisz, x 640 y 1680 380×115): NASTĘPNA DRUŻYNA
- **K12** (klawisz, x 1050 y 1680 380×115): prośba o ostrzał przy drużynie (P2)
- **K13** (klawisz, x 1460 y 1680 380×115): prośba o myśliwce dla promów (PP6)
- **K14** (klawisz, x 1870 y 1680 380×115): kapitan wyznacza zastępcę dowodzącego desantem
- **K15** (klawisz, x 2280 y 1680 380×115): RAPORT DESANTU
- **T1** (przelacznik, x 2930 y 1420 70×160): synchronizacja: cele oddziałów → cele P2 (wsparcie z orbity)
- **T2** (przelacznik, x 3100 y 1420 70×160): synchronizacja: każdy start promu zamawia eskortę (PP6)
- **R1** (oslona, x 2927 y 1640 76×170): osłonięty: DESANT CAŁĄ SIŁĄ
- **R2** (oslona, x 3097 y 1640 76×170): osłonięty: EWAKUACJA oddziałów

## L3 — Osłony (podwójny, 3840 × 2160)

- **SL** (suwak, x 580 y 380 110×880): Hz lewego generatora (stopnie natywne, przestrojenie 12 s)
- **E1** (ekran, x 730 y 370 900×900): lewy generator: 60 × 60 okrągłych lampek-żył (świecące / martwe / temperatura)
- **E3** (ekran, x 1700 y 370 440×520): kopuła z góry: 7 sektorów, pokrycie granic, wzmocnienia, obciążenie burt
- **A1** (lampa, środek 1810,960 r 36): obciążenie lewego generatora: zielona / żółta / czerwona (alarm > 90%)
- **A2** (lampa, środek 2030,960 r 36): obciążenie prawego generatora
- **B1** (klawisz, x 1700 y 1050 200×120): lewy generator: AUTO
- **B2** (klawisz, x 1940 y 1050 200×120): prawy generator: AUTO
- **L** (lampa, środek 1920,1235 r 30): Hz generatorów zgodne z rdzeniem
- **E2** (ekran, x 2210 y 370 900×900): prawy generator: 60 × 60 okrągłych lampek-żył
- **SP** (suwak, x 3150 y 380 110×880): Hz prawego generatora
- **F1** (fader, x 600 y 1420 70×380): pokrycie granic: osłona dolna lewej burty
- **F2** (fader, x 730 y 1420 70×380): pokrycie granic: osłona górna lewej burty
- **F3** (fader, x 860 y 1420 70×380): pokrycie granic: osłona dziobowa
- **F4** (fader, x 990 y 1420 70×380): pokrycie granic: osłona hangarów
- **F5** (fader, x 1120 y 1420 70×380): pokrycie granic: osłona rufowa
- **F6** (fader, x 1250 y 1420 70×380): pokrycie granic: osłona górna prawej burty
- **F7** (fader, x 1380 y 1420 70×380): pokrycie granic: osłona dolna prawej burty
- **K1** (klawisz, x 1560 y 1410 220×115): wzmocnij osłonę dolna lewej burty
- **K2** (klawisz, x 1810 y 1410 220×115): wzmocnij osłonę górna lewej burty
- **K3** (klawisz, x 2060 y 1410 220×115): wzmocnij osłonę dziobowa
- **K4** (klawisz, x 2310 y 1410 220×115): wzmocnij osłonę hangarów
- **K5** (klawisz, x 1560 y 1545 220×115): wzmocnij osłonę rufowa
- **K6** (klawisz, x 1810 y 1545 220×115): wzmocnij osłonę górna prawej burty
- **K7** (klawisz, x 2060 y 1545 220×115): wzmocnij osłonę dolna prawej burty
- **K8** (klawisz, x 2310 y 1545 220×115): wyrównaj osłony (oba generatory na AUTO)
- **K9** (klawisz, x 1560 y 1690 970×115): równaj Hz z reaktorem (oba generatory na Hz rdzenia)
- **T1** (przelacznik, x 2640 y 1420 70×160): synchronizacja osłon z lewą baterią TL
- **T2** (przelacznik, x 2810 y 1420 70×160): synchronizacja osłon z prawą baterią TL
- **T3** (przelacznik, x 2980 y 1420 70×160): synchronizacja osłon z lewym promieniem ściągającym
- **T4** (przelacznik, x 3150 y 1420 70×160): synchronizacja osłon z prawym promieniem ściągającym
- **T5** (przelacznik, x 2640 y 1640 70×160): synchronizacja osłon rufa z lewym silnikiem głównym
- **T6** (przelacznik, x 2810 y 1640 70×160): synchronizacja osłon rufa z prawym silnikiem głównym
- **T7** (przelacznik, x 2980 y 1640 70×160): synchronizacja osłon rufa z lewymi manewrowymi
- **T8** (przelacznik, x 3150 y 1640 70×160): synchronizacja osłon rufa z prawymi manewrowymi

## L4 — Flota (podwójny, 3840 × 2160)

- **SL** (suwak, x 580 y 380 110×880): rozstaw szyku (ciasny…szeroki)
- **E2** (ekran, x 730 y 370 640×640): jednostki: kadłub, osłony, rozkaz, odległość
- **E1** (ekran, x 1450 y 350 940×940): mapa floty: okręty zespołu, szyk, wektory, cele (dotyk)
- **E3** (ekran, x 2470 y 370 640×640): rozkazy floty: bieżący, kolejka, gotowość do skoku
- **SP** (suwak, x 3150 y 380 110×880): tempo zespołu (% najwolniejszej jednostki)
- **A1** (lampa, środek 850,1120 r 36): w szyku
- **A2** (lampa, środek 1050,1120 r 36): jednostka uszkodzona
- **A3** (lampa, środek 1250,1120 r 36): brak łączności
- **A4** (lampa, środek 2590,1120 r 36): flota gotowa do skoku
- **A5** (lampa, środek 2790,1120 r 36): wróg w zasięgu
- **A6** (lampa, środek 2990,1120 r 36): rozkaz potwierdzony
- **K1** (klawisz, x 640 y 1410 380×115): SZYK: KLIN
- **K2** (klawisz, x 1050 y 1410 380×115): SZYK: LINIA
- **K3** (klawisz, x 1460 y 1410 380×115): SZYK: OBRONNY
- **K4** (klawisz, x 1870 y 1410 380×115): SZYK: ROZPROSZ
- **K5** (klawisz, x 2280 y 1410 380×115): TRZYMAJ SZYK
- **K6** (klawisz, x 640 y 1545 380×115): ZA FLAGOWCEM
- **K7** (klawisz, x 1050 y 1545 380×115): ATAKUJ CEL
- **K8** (klawisz, x 1460 y 1545 380×115): OSŁANIAJ FLAGOWCA
- **K9** (klawisz, x 1870 y 1545 380×115): WOLNY OGIEŃ
- **K10** (klawisz, x 2280 y 1545 380×115): WSTRZYMAJ OGIEŃ
- **K11** (klawisz, x 640 y 1680 380×115): WYBIERZ JEDNOSTKĘ
- **K12** (klawisz, x 1050 y 1680 380×115): ROZKAZ JEDNOSTCE
- **K13** (klawisz, x 1460 y 1680 380×115): ODŁĄCZ
- **K14** (klawisz, x 1870 y 1680 380×115): DOŁĄCZ
- **K15** (klawisz, x 2280 y 1680 380×115): RAPORT FLOTY
- **T1** (przelacznik, x 2930 y 1420 70×160): synchronizacja z hipernapędem: skok ISD = skok floty
- **T2** (przelacznik, x 3100 y 1420 70×160): synchronizacja z kontrolą ognia: cel P3 = cel floty
- **R1** (oslona, x 2927 y 1640 76×170): osłonięty: ODWRÓT FLOTY
- **R2** (oslona, x 3097 y 1640 76×170): osłonięty: ATAK GENERALNY

## L5 — Silniki (podwójny, 3840 × 2160)

- **EL** (ekran, x 790 y 380 620×620): silnik lewy: ciąg bieżący / zadany, maksimum, zasilanie, wzmocnienie
- **LG1** (lampa, środek 950,1110 r 34): synchronizacja manewrowych lewych
- **LG2** (lampa, środek 1100,1110 r 34): zasilanie silników
- **LG3** (lampa, środek 1250,1110 r 34): wzmocnienie lewyego
- **LA1** (klawisz, x 750 y 1400 160×110): ciąg silnika lewyego 100%
- **LA2** (klawisz, x 930 y 1400 160×110): ciąg silnika lewyego 75%
- **LA3** (klawisz, x 1110 y 1400 160×110): ciąg silnika lewyego 50%
- **LA4** (klawisz, x 1290 y 1400 160×110): ciąg silnika lewyego 0%
- **LB1** (klawisz, x 750 y 1540 220×110): wzmocnij lewy górny manewrowy
- **LB2** (klawisz, x 990 y 1540 220×110): wzmocnij lewy dolny manewrowy
- **LB3** (klawisz, x 1230 y 1540 220×110): manewrowe lewe: prosto (ciąg i dysze 50%)
- **LR** (oslona, x 770 y 1668 76×170): osłonięty: wzmocnij lewy silnik główny
- **LT1** (przelacznik, x 950 y 1675 70×160): sync manewrowe ↔ lewy główny
- **LT2** (przelacznik, x 1130 y 1675 70×160): sync lewy główny ↔ środkowy
- **LT3** (przelacznik, x 1310 y 1675 70×160): sync lewy główny ↔ osłona rufowa
- **ES** (ekran, x 1610 y 380 620×620): silnik środkowy: ciąg bieżący / zadany, maksimum, zasilanie, wzmocnienie
- **SG1** (lampa, środek 1770,1110 r 34): skręt / łuk (różnica burt)
- **SG2** (lampa, środek 1920,1110 r 34): zasilanie silników
- **SG3** (lampa, środek 2070,1110 r 34): wzmocnienie środkowego
- **SA1** (klawisz, x 1570 y 1400 160×110): ciąg silnika środkowyego 100%
- **SA2** (klawisz, x 1750 y 1400 160×110): ciąg silnika środkowyego 75%
- **SA3** (klawisz, x 1930 y 1400 160×110): ciąg silnika środkowyego 50%
- **SA4** (klawisz, x 2110 y 1400 160×110): ciąg silnika środkowyego 0%
- **SB1** (klawisz, x 1570 y 1540 220×110): wyrównaj ciąg silników
- **SB2** (klawisz, x 1810 y 1540 220×110): równaj ciąg z mocą reaktora
- **SB3** (klawisz, x 2050 y 1540 220×110): wzmocnij wszystkie manewrowe
- **SR** (oslona, x 1590 y 1668 76×170): osłonięty: wzmocnij środkowy silnik
- **SC** (czerwony, x 1855 y 1690 130×130): STOP (ciąg trzech silników 0, koniec skrętu)
- **SB4** (klawisz, x 2050 y 1700 220×110): trzymaj kurs (koniec skrętu)
- **EP** (ekran, x 2430 y 380 620×620): silnik prawy: ciąg bieżący / zadany, maksimum, zasilanie, wzmocnienie
- **PG1** (lampa, środek 2590,1110 r 34): synchronizacja manewrowych prawych
- **PG2** (lampa, środek 2740,1110 r 34): zasilanie silników
- **PG3** (lampa, środek 2890,1110 r 34): wzmocnienie prawyego
- **PA1** (klawisz, x 2390 y 1400 160×110): ciąg silnika prawyego 100%
- **PA2** (klawisz, x 2570 y 1400 160×110): ciąg silnika prawyego 75%
- **PA3** (klawisz, x 2750 y 1400 160×110): ciąg silnika prawyego 50%
- **PA4** (klawisz, x 2930 y 1400 160×110): ciąg silnika prawyego 0%
- **PB1** (klawisz, x 2870 y 1540 220×110): wzmocnij prawy górny manewrowy
- **PB2** (klawisz, x 2630 y 1540 220×110): wzmocnij prawy dolny manewrowy
- **PB3** (klawisz, x 2390 y 1540 220×110): manewrowe prawe: prosto (ciąg i dysze 50%)
- **PR** (oslona, x 2994 y 1668 76×170): osłonięty: wzmocnij prawy silnik główny
- **PT1** (przelacznik, x 2820 y 1675 70×160): sync manewrowe ↔ prawy główny
- **PT2** (przelacznik, x 2640 y 1675 70×160): sync prawy główny ↔ środkowy
- **PT3** (przelacznik, x 2460 y 1675 70×160): sync prawy główny ↔ osłona rufowa

## L6 — Nawigacja (podwójny, 3840 × 2160)

- **SL** (suwak, x 580 y 380 110×880): skręt w lewo — silniki manewrowe (man_skret_l, domyślnie 0)
- **E2** (ekran, x 730 y 370 640×640): kompas: kurs, kurs zadany, prędkość i prędkość zadana, skręt
- **A1** (lampa, środek 850,1120 r 36): kurs osiągnięty
- **A2** (lampa, środek 1050,1120 r 36): ostrzeżenie o kolizji (ciało albo jednostka na kursie)
- **A3** (lampa, środek 1250,1120 r 36): w studni grawitacyjnej (skok niemożliwy)
- **E1** (ekran, x 1450 y 350 940×940): układ wokół okrętu: planety, trasa autopilota, wektor ruchu, cel, inne jednostki (dotyk — wskaż cel)
- **E3** (ekran, x 2470 y 370 640×640): cel i autopilot: lista celów (dotyk), odległość, czas dolotu, kurs ręczny z klawiatury
- **G1** (klawisz, x 2470 y 1070 200×120): ekran układu — skala: blisko
- **G2** (klawisz, x 2690 y 1070 200×120): ekran układu — skala: układ
- **G3** (klawisz, x 2910 y 1070 200×120): ekran układu — skala: cały układ
- **SP** (suwak, x 3150 y 380 110×880): skręt w prawo — silniki manewrowe (man_skret_p, domyślnie 0)
- **F1** (fader, x 600 y 1420 70×380): moc manewrowych lewych (nav_man_l)
- **F2** (fader, x 730 y 1420 70×380): moc manewrowych prawych (nav_man_p)
- **F3** (fader, x 860 y 1420 70×380): kąt dysz lewych (katdysz_l)
- **F4** (fader, x 990 y 1420 70×380): kąt dysz prawych (katdysz_p)
- **F5** (fader, x 1120 y 1420 70×380): przechył (przechyl)
- **F6** (fader, x 1250 y 1420 70×380): trym pochylenia (trym_poch)
- **F7** (fader, x 1380 y 1420 70×380): trym odchylenia (trym_odch)
- **K1** (klawisz, x 1560 y 1410 220×115): kurs na cel
- **K2** (klawisz, x 1810 y 1410 220×115): wejdź na orbitę celu
- **K3** (klawisz, x 2060 y 1410 220×115): zatrzymaj (hamuj do zera)
- **K4** (klawisz, x 2310 y 1410 220×115): trzymaj kurs
- **K5** (klawisz, x 1560 y 1545 220×115): zawróć (kurs przeciwny)
- **K6** (klawisz, x 1810 y 1545 220×115): oznacz punkt na ekranie
- **K7** (klawisz, x 2060 y 1545 220×115): wyczyść cel
- **K8** (klawisz, x 2310 y 1545 220×115): wyrównaj nawigację
- **K9** (klawisz, x 1560 y 1690 970×115): AUTOPILOT DO CELU (lot na fizyce silników, ciąg ustawia komputer)
- **T1** (przelacznik, x 2640 y 1420 70×160): synchronizacja: nawigacja ↔ manewrowe lewe
- **T2** (przelacznik, x 2810 y 1420 70×160): synchronizacja: nawigacja ↔ manewrowe prawe
- **T3** (przelacznik, x 2980 y 1420 70×160): synchronizacja: nawigacja ↔ sensory
- **T4** (przelacznik, x 3150 y 1420 70×160): synchronizacja: nawigacja ↔ grawitacja
- **R1** (oslona, x 2640 y 1640 76×170): osłonięty: UNIK AWARYJNY (pełny skręt i wzmocnienie manewrowych)
- **SC** (czerwony, x 2790 y 1660 130×130): STOP NAWIGACJI (autopilot wył., ciąg 0, koniec skrętu)
- **T5** (przelacznik, x 2990 y 1640 70×160): ster: ręczny / autopilot
- **L** (lampa, środek 3160,1720 r 36): autopilot prowadzi

## P1 — Dowodzenie (podwójny, 3840 × 2160)

- **SL** (suwak, x 580 y 380 110×880): gotowość bojowa: pokój → gotowość → alarm
- **E2** (ekran, x 730 y 370 640×640): obsada mostka: pulpity, gracze, uprawnienia
- **E1** (ekran, x 1450 y 350 940×940): sytuacja okrętu: zasilanie, osłony, uszkodzenia, cel, zagrożenia
- **E3** (ekran, x 2470 y 370 640×640): dziennik: rozkazy, odmowy, komunikaty MG
- **SP** (suwak, x 3150 y 380 110×880): próg alarmów automatycznych
- **A1** (lampa, środek 850,1120 r 36): alarm bojowy
- **A2** (lampa, środek 1050,1120 r 36): kadłub krytyczny
- **A3** (lampa, środek 1250,1120 r 36): wróg w zasięgu
- **A4** (lampa, środek 2590,1120 r 36): wiadomość dowództwa
- **A5** (lampa, środek 2790,1120 r 36): pulpit bez obsady
- **A6** (lampa, środek 2990,1120 r 36): autopilot
- **K1** (klawisz, x 640 y 1410 380×115): ALARM BOJOWY
- **K2** (klawisz, x 1050 y 1410 380×115): ALARM ŻÓŁTY
- **K3** (klawisz, x 1460 y 1410 380×115): ODWOŁAJ ALARM
- **K4** (klawisz, x 1870 y 1410 380×115): NADAJ UPRAWNIENIA
- **K5** (klawisz, x 2280 y 1410 380×115): ODBIERZ UPRAWNIENIA
- **K6** (klawisz, x 640 y 1545 380×115): PIERWSZY OFICER
- **K7** (klawisz, x 1050 y 1545 380×115): wolne pulpity obsługuje załoga NPC
- **K8** (klawisz, x 1460 y 1545 380×115): PODGLĄD PULPITU
- **K9** (klawisz, x 1870 y 1545 380×115): wspólny cel dla P3, L6 i L4
- **K10** (klawisz, x 2280 y 1545 380×115): KOMUNIKAT DO ZAŁOGI
- **K11** (klawisz, x 640 y 1680 380×115): RAPORT STANU
- **K12** (klawisz, x 1050 y 1680 380×115): POŁĄCZ Z DOWÓDZTWEM
- **K13** (klawisz, x 1460 y 1680 380×115): ODPRAWA
- **K14** (klawisz, x 1870 y 1680 380×115): DZIENNIK: WPIS
- **K15** (klawisz, x 2280 y 1680 380×115): PRZEJMIJ PULPIT
- **T1** (przelacznik, x 2930 y 1420 70×160): rozkazy kapitana wymagają potwierdzenia stanowiska
- **T2** (przelacznik, x 3100 y 1420 70×160): cisza emisyjna (radar i sensory bierne, łączność tylko odbiór)
- **R1** (oslona, x 2927 y 1640 76×170): osłonięty: PRZEJĘCIE STERU
- **R2** (oslona, x 3097 y 1640 76×170): osłonięty: OPUŚCIĆ OKRĘT

## P2 — Orbita i planeta (podwójny, 3840 × 2160)

- **SL** (suwak, x 580 y 380 110×880): wysokość orbity zadana
- **E2** (ekran, x 730 y 370 640×640): orbita: wysokość, okres, ślad, przelot nad celem
- **E1** (ekran, x 1450 y 350 940×940): planeta: teren, miasta, lądowiska, cele naziemne, strefy zakazu (dotyk)
- **E3** (ekran, x 2470 y 370 640×640): skan powierzchni: obrona, tarcze, ruch w atmosferze
- **SP** (suwak, x 3150 y 380 110×880): skupienie ostrzału: precyzyjny … strefowy
- **A1** (lampa, środek 850,1120 r 36): orbita stabilna
- **A2** (lampa, środek 1050,1120 r 36): nad celem
- **A3** (lampa, środek 1250,1120 r 36): tarcza planetarna
- **A4** (lampa, środek 2590,1120 r 36): obrona naziemna celuje
- **A5** (lampa, środek 2790,1120 r 36): cywile w strefie
- **A6** (lampa, środek 2990,1120 r 36): zgoda kapitana
- **K1** (klawisz, x 640 y 1410 380×115): WEJDŹ NA ORBITĘ
- **K2** (klawisz, x 1050 y 1410 380×115): ORBITA NISKA
- **K3** (klawisz, x 1460 y 1410 380×115): ORBITA WYSOKA
- **K4** (klawisz, x 1870 y 1410 380×115): NAD CELEM
- **K5** (klawisz, x 2280 y 1410 380×115): SKANUJ POWIERZCHNIĘ
- **K6** (klawisz, x 640 y 1545 380×115): OZNACZ CEL
- **K7** (klawisz, x 1050 y 1545 380×115): WSPARCIE DESANTU
- **K8** (klawisz, x 1460 y 1545 380×115): OSTRZAŁ PRECYZYJNY
- **K9** (klawisz, x 1870 y 1545 380×115): OSTRZAŁ STREFOWY
- **K10** (klawisz, x 2280 y 1545 380×115): WSTRZYMAJ OSTRZAŁ
- **K11** (klawisz, x 640 y 1680 380×115): BLOKADA PLANETY
- **K12** (klawisz, x 1050 y 1680 380×115): WEZWIJ DO PODDANIA
- **K13** (klawisz, x 1460 y 1680 380×115): KORYTARZ LĄDOWAŃ
- **K14** (klawisz, x 1870 y 1680 380×115): PROGNOZA PRZELOTU
- **K15** (klawisz, x 2280 y 1680 380×115): RAPORT PLANETY
- **T1** (przelacznik, x 2930 y 1420 70×160): synchronizacja z desantem: cele oddziałów na liście celów
- **T2** (przelacznik, x 3100 y 1420 70×160): synchronizacja z kontrolą ognia: baterie dolne na cele naziemne
- **R1** (oslona, x 2927 y 1640 76×170): osłonięty: BOMBARDOWANIE ORBITALNE
- **R2** (oslona, x 3097 y 1640 76×170): osłonięty: PRZEBIJ TARCZĘ

## P3 — Kontrola ognia (podwójny, 3840 × 2160)

- **SL** (suwak, x 580 y 380 110×880): tempo ognia lewej baterii (maks.)
- **E2** (ekran, x 730 y 370 640×640): stan baterii i dział jonowych
- **E1** (ekran, x 1450 y 350 940×940): siatka taktyczna: wskazanie celu
- **SP** (suwak, x 3150 y 380 110×880): tempo ognia prawej baterii (maks.)
- **K1** (klawisz, x 640 y 1410 380×115): przydziel cel lewej baterii
- **K2** (klawisz, x 1050 y 1410 380×115): BLOKADA LEWEJ
- **K3** (klawisz, x 1460 y 1410 380×115): SALWA LEWA
- **K4** (klawisz, x 1870 y 1410 380×115): ZAPOROWY LEWA
- **K5** (klawisz, x 2280 y 1410 380×115): WYRÓWNAJ NA CEL
- **K6** (klawisz, x 640 y 1545 380×115): przydziel cel prawej baterii
- **K7** (klawisz, x 1050 y 1545 380×115): BLOKADA PRAWEJ
- **K8** (klawisz, x 1460 y 1545 380×115): SALWA PRAWA
- **K9** (klawisz, x 1870 y 1545 380×115): ZAPOROWY PRAWA
- **K10** (klawisz, x 2280 y 1545 380×115): TEMPO = REAKTOR
- **T1** (przelacznik, x 2930 y 1420 70×160): synchronizacja z konsolą sensorów
- **T2** (przelacznik, x 3100 y 1420 70×160): synchronizacja IFF z myśliwcami
- **R1** (oslona, x 2927 y 1640 76×170): osłonięty: WZMOCNIJ SALWĘ

## P4 — Radar (podwójny, 3840 × 2160)

- **SL** (suwak, x 580 y 380 110×880): zasięg radaru (maks.)
- **E2** (ekran, x 730 y 370 640×640): zagrożenia lewej burty
- **E1** (ekran, x 1450 y 350 940×940): radar: sylwetka ISD w środku, kontakty, tory
- **E3** (ekran, x 2470 y 370 640×640): zagrożenia prawej burty
- **SP** (suwak, x 3150 y 380 110×880): czułość odbiornika (maks.)
- **K1** (klawisz, x 640 y 1410 380×115): SKALA 12 KM
- **K2** (klawisz, x 1050 y 1410 380×115): SKALA 30 KM
- **K3** (klawisz, x 1460 y 1410 380×115): SKALA 60 KM
- **K4** (klawisz, x 1870 y 1410 380×115): POKAŻ TORY
- **K5** (klawisz, x 2280 y 1410 380×115): PROGNOZY TORÓW
- **K6** (klawisz, x 640 y 1545 380×115): OZNACZ KONTAKT
- **K7** (klawisz, x 1050 y 1545 380×115): ŚLEDŹ KONTAKT
- **K8** (klawisz, x 1460 y 1545 380×115): ALARM ZBLIŻENIA
- **K9** (klawisz, x 1870 y 1545 380×115): TRYB AKTYWNY
- **K10** (klawisz, x 2280 y 1545 380×115): TRYB BIERNY
- **T1** (przelacznik, x 2930 y 1420 70×160): synchronizacja z kontrolą ognia (przydział celów)
- **T2** (przelacznik, x 3100 y 1420 70×160): synchronizacja IFF z konsolą myśliwców
- **R1** (oslona, x 2927 y 1640 76×170): osłonięty: WZMOCNIJ NADAJNIK (zasięg)

## P5 — Wywiad i nasłuch (podwójny, 3840 × 2160)

- **SL** (suwak, x 580 y 380 110×880): nośna: strojenie częstotliwości
- **E2** (ekran, x 730 y 370 640×640): widmo: nośna, demodulacja, dekodowanie, szyfr
- **E1** (ekran, x 1450 y 350 940×940): mapa sygnałów: źródła emisji, namiary, triangulacja (dotyk)
- **E3** (ekran, x 2470 y 370 640×640): kartoteka: jednostki, przechwycenia, odszyfrowania
- **SP** (suwak, x 3150 y 380 110×880): pasmo / czułość odbiornika
- **A1** (lampa, środek 850,1120 r 36): sygnał wykryty
- **A2** (lampa, środek 1050,1120 r 36): sygnał trzyma
- **A3** (lampa, środek 1250,1120 r 36): odszyfrowano
- **A4** (lampa, środek 2590,1120 r 36): namierzają nas
- **A5** (lampa, środek 2790,1120 r 36): transmisja szyfrowana
- **A6** (lampa, środek 2990,1120 r 36): sygnał awaryjny
- **K1** (klawisz, x 640 y 1410 380×115): STROJENIE AUTO
- **K2** (klawisz, x 1050 y 1410 380×115): ETAP: NOŚNA
- **K3** (klawisz, x 1460 y 1410 380×115): ETAP: DEMODULACJA
- **K4** (klawisz, x 1870 y 1410 380×115): ETAP: DEKODOWANIE
- **K5** (klawisz, x 2280 y 1410 380×115): ETAP: SZYFR
- **K6** (klawisz, x 640 y 1545 380×115): NAMIAR
- **K7** (klawisz, x 1050 y 1545 380×115): TRIANGU- LACJA
- **K8** (klawisz, x 1460 y 1545 380×115): IDENTYFIKUJ
- **K9** (klawisz, x 1870 y 1545 380×115): PRZECHWYĆ
- **K10** (klawisz, x 2280 y 1545 380×115): DO KARTOTEKI
- **K11** (klawisz, x 640 y 1680 380×115): ZAKŁÓCAJ WROGA
- **K12** (klawisz, x 1050 y 1680 380×115): PRZEKAŻ DOWÓDZTWU
- **K13** (klawisz, x 1460 y 1680 380×115): ARCHIWUM
- **K14** (klawisz, x 1870 y 1680 380×115): ŚLEDZTWO
- **K15** (klawisz, x 2280 y 1680 380×115): RAPORT WYWIADU
- **T1** (przelacznik, x 2930 y 1420 70×160): synchronizacja z sensorami (LP6)
- **T2** (przelacznik, x 3100 y 1420 70×160): synchronizacja z łącznością (LP4)
- **R1** (oslona, x 2927 y 1640 76×170): osłonięty: ZAGŁUSZANIE PEŁNE
- **R2** (oslona, x 3097 y 1640 76×170): osłonięty: FAŁSZYWY TRANSPONDER

## P6 — Bezpieczeństwo pokładu (podwójny, 3840 × 2160)

- **SL** (suwak, x 580 y 380 110×880): poziom dostępu między sekcjami
- **E2** (ekran, x 730 y 370 640×640): kamera wybranego pomieszczenia
- **E1** (ekran, x 1450 y 350 940×940): plan pokładów: sekcje, postacie, intruzi, grodzie, szturmowcy (dotyk)
- **E3** (ekran, x 2470 y 370 640×640): oddziały pokładowe i areszt
- **SP** (suwak, x 3150 y 380 110×880): atmosfera wybranej sekcji
- **A1** (lampa, środek 850,1120 r 36): intruz
- **A2** (lampa, środek 1050,1120 r 36): abordaż
- **A3** (lampa, środek 1250,1120 r 36): grodzie zamknięte
- **A4** (lampa, środek 2590,1120 r 36): alarm hangaru
- **A5** (lampa, środek 2790,1120 r 36): areszt
- **A6** (lampa, środek 2990,1120 r 36): sekcja bez powietrza
- **K1** (klawisz, x 640 y 1410 380×115): ZAMKNIJ SEKCJĘ
- **K2** (klawisz, x 1050 y 1410 380×115): OTWÓRZ SEKCJĘ
- **K3** (klawisz, x 1460 y 1410 380×115): KAMERA ←
- **K4** (klawisz, x 1870 y 1410 380×115): KAMERA →
- **K5** (klawisz, x 2280 y 1410 380×115): ŚLEDŹ POSTAĆ
- **K6** (klawisz, x 640 y 1545 380×115): ODDZIAŁ DO SEKCJI
- **K7** (klawisz, x 1050 y 1545 380×115): PRZESZUKAJ
- **K8** (klawisz, x 1460 y 1545 380×115): ZATRZYMAJ
- **K9** (klawisz, x 1870 y 1545 380×115): ODEPRZYJ ABORDAŻ
- **K10** (klawisz, x 2280 y 1545 380×115): BLOKADA WIND
- **K11** (klawisz, x 640 y 1680 380×115): KODY DOSTĘPU
- **K12** (klawisz, x 1050 y 1680 380×115): SPIS ZAŁOGI
- **K13** (klawisz, x 1460 y 1680 380×115): ALARM WEWNĘTRZNY
- **K14** (klawisz, x 1870 y 1680 380×115): INTERKOM
- **K15** (klawisz, x 2280 y 1680 380×115): RAPORT BEZPIECZ.
- **T1** (przelacznik, x 2930 y 1420 70×160): synchronizacja z kontrolą uszkodzeń (grodzie, LP1)
- **T2** (przelacznik, x 3100 y 1420 70×160): synchronizacja z kontrolą lotów (hangar, PP1)
- **R1** (oslona, x 2927 y 1640 76×170): osłonięty: ODETNIJ POWIETRZE
- **R2** (oslona, x 3097 y 1640 76×170): osłonięty: LOCKDOWN OKRĘTU

## LP1 — Kontrola uszkodzeń (pojedynczy, 3840 × 2160)

- **SL** (suwak, x 1300 y 380 110×880): priorytet napraw
- **E1** (ekran, x 1450 y 350 940×760): sekcje kadłuba: uszkodzenia, pożary, ekipy naprawcze
- **SP** (suwak, x 2430 y 380 110×880): moc ekip naprawczych
- **A1** (lampa, środek 1740,1210 r 36): uszkodzenia krytyczne
- **A2** (lampa, środek 1920,1210 r 36): pożar na pokładzie
- **A3** (lampa, środek 2100,1210 r 36): ekipy w drodze
- **K1** (klawisz, x 1300 y 1410 340×115): EKIPA DO SEKCJI
- **K2** (klawisz, x 1660 y 1410 340×115): GAŚ POŻAR
- **K3** (klawisz, x 2020 y 1410 340×115): ODCIĘCIE SEKCJI
- **K4** (klawisz, x 1300 y 1545 340×115): RAPORT STRAT
- **R1** (oslona, x 2427 y 1405 76×170): osłonięty: ZAMKNIJ GRODZIE
- **T1** (przelacznik, x 2430 y 1640 70×160): naprawy automatyczne

## LP2 — Grawitacja i blokada (pojedynczy, 3840 × 2160)

- **SL** (suwak, x 1300 y 380 110×880): siła pola pokładowego (maks.)
- **E1** (ekran, x 1450 y 350 940×940): blokada: referencja, pozycja, stabilność
- **SP** (suwak, x 2430 y 380 110×880): moc blokady Anchor/Lock (maks.)
- **K1** (klawisz, x 1300 y 1410 340×115): WYBIERZ ODNIESIENIE
- **K2** (klawisz, x 1660 y 1410 340×115): USTAW POZYCJĘ
- **K3** (klawisz, x 2020 y 1410 340×115): TRYB ANCHOR/LOCK
- **K4** (klawisz, x 1300 y 1545 340×115): WYRÓWNAJ POLE
- **R1** (oslona, x 2427 y 1405 76×170): osłonięty: ZAŁÓŻ / ZWOLNIJ BLOKADĘ
- **T1** (przelacznik, x 2430 y 1640 70×160): synchronizacja z reaktorem (zasilanie pokładowe)

## LP3 — Hipernapęd (pojedynczy, 3840 × 2160)

- **SL** (suwak, x 1300 y 380 110×880): przydział mocy do hipernapędu
- **E1** (ekran, x 1450 y 350 940×760): trasa skoku, wyliczenie komputera nawigacyjnego, ETA
- **SP** (suwak, x 2430 y 380 110×880): skan nadprzestrzeni (zasięg)
- **A1** (lampa, środek 1740,1210 r 36): wyliczanie
- **A2** (lampa, środek 1920,1210 r 36): gotowy do skoku
- **A3** (lampa, środek 2100,1210 r 36): napęd w nadprzestrzeni
- **K1** (klawisz, x 1300 y 1410 340×115): WYLICZ SKOK
- **K2** (klawisz, x 1660 y 1410 340×115): ANULUJ WYLICZENIE
- **K3** (klawisz, x 2020 y 1410 340×115): CEL SKOKU
- **K4** (klawisz, x 1300 y 1545 340×115): FLOTA W SKOKU
- **R1** (oslona, x 2427 y 1405 76×170): osłonięty: SKOK
- **T1** (przelacznik, x 2430 y 1640 70×160): awaryjne wyjście ze skoku

## LP4 — Łączność (pojedynczy, 3840 × 2160)

- **SL** (suwak, x 1300 y 380 110×880): moc nadajnika
- **E1** (ekran, x 1450 y 350 940×760): łączność: kanały, wiadomości floty, holonet
- **SP** (suwak, x 2430 y 380 110×880): czułość odbiornika
- **A1** (lampa, środek 1740,1210 r 36): wiadomość przychodząca
- **A2** (lampa, środek 1920,1210 r 36): kanał szyfrowany
- **A3** (lampa, środek 2100,1210 r 36): zakłócenia
- **K1** (klawisz, x 1300 y 1410 340×115): ODBIERZ
- **K2** (klawisz, x 1660 y 1410 340×115): NADAJ
- **K3** (klawisz, x 2020 y 1410 340×115): KANAŁ FLOTY
- **K4** (klawisz, x 1300 y 1545 340×115): KANAŁ OGÓLNY
- **K5** (klawisz, x 1660 y 1545 340×115): SZYFRUJ
- **K6** (klawisz, x 2020 y 1545 340×115): ALARM OGÓLNY

## LP5 — Turbolasery · bateria lewa (pojedynczy, 3840 × 2160)

- **SL** (suwak, x 1300 y 380 110×880): Hz lewej baterii turbolaserów (tylko stopnie natywne)
- **E1** (ekran, x 1450 y 350 940×760): bateria Lewa: siatka żył 60 × 60, aktywne żyły = Hz
- **A1** (lampa, środek 1560,1210 r 36): turbolaser lewy 1 (8 luf)
- **A2** (lampa, środek 1740,1210 r 36): turbolaser lewy 2 (8 luf)
- **A3** (lampa, środek 1920,1210 r 36): turbolaser lewy 3 (8 luf)
- **A4** (lampa, środek 2100,1210 r 36): turbolaser lewy 4 (8 luf)
- **A5** (lampa, środek 2280,1210 r 36): Lewa bateria jonowa
- **K1** (klawisz, x 1300 y 1410 340×115): WYRÓWNAJ BATERIE
- **K2** (klawisz, x 1660 y 1410 340×115): RÓWNAJ Hz Z REAKTOREM
- **K3** (klawisz, x 2020 y 1410 340×115): synchronizacja lewej baterii z generatorem osłon tej burty
- **K4** (klawisz, x 1300 y 1545 340×115): SYNC KONTR. OGNIA
- **K5** (klawisz, x 1660 y 1545 340×115): SYNC SENSORY
- **R1** (oslona, x 2427 y 1405 76×170): osłonięty: WZMOCNIJ LEWEJ BATERIĘ

## LP6 — Sensory (pojedynczy, 3840 × 2160)

- **SL** (suwak, x 1300 y 380 110×880): moc skanu (maks.)
- **E1** (ekran, x 1450 y 350 940×940): skan: przestrzeń normalna i nadprzestrzeń
- **SP** (suwak, x 2430 y 380 110×880): zasięg skanu nadprzestrzeni J (koszt k·J^1,618)
- **K1** (klawisz, x 1300 y 1410 340×115): SKANUJ
- **K2** (klawisz, x 1660 y 1410 340×115): SKAN Hz CELU
- **K3** (klawisz, x 2020 y 1410 340×115): Hz CELU → KONTR. OGNIA
- **K4** (klawisz, x 1300 y 1545 340×115): Hz CELU → OSŁONY
- **K5** (klawisz, x 1660 y 1545 340×115): ZAKŁÓCANIE
- **R1** (oslona, x 2427 y 1405 76×170): osłonięty: WZMOCNIJ SKAN NADPRZESTRZENI
- **T1** (przelacznik, x 2430 y 1640 70×160): tryb aktywny (emisja) / bierny

## PP1 — Kontrola lotów (pojedynczy, 3840 × 2160)

- **SL** (suwak, x 1300 y 380 110×880): tempo podejść
- **E1** (ekran, x 1450 y 350 940×760): ruch przy hangarze: podejścia, kolejka lądowań, starty
- **SP** (suwak, x 2430 y 380 110×880): odstęp lądowań
- **A1** (lampa, środek 1740,1210 r 36): hangar wolny
- **A2** (lampa, środek 1920,1210 r 36): podejście
- **A3** (lampa, środek 2100,1210 r 36): zakaz lądowań
- **K1** (klawisz, x 1300 y 1410 340×115): ZGODA NA LĄDOWANIE
- **K2** (klawisz, x 1660 y 1410 340×115): ZGODA NA START
- **K3** (klawisz, x 2020 y 1410 340×115): KOLEJKA
- **K4** (klawisz, x 1300 y 1545 340×115): WSTRZYMAJ RUCH
- **K5** (klawisz, x 1660 y 1545 340×115): PROMIEŃ NAPROWADZ.
- **K6** (klawisz, x 2020 y 1545 340×115): ALARM HANGARU

## PP2 — Promienie ściągające (pojedynczy, 3840 × 2160)

- **SL** (suwak, x 1300 y 380 110×880): moc lewego promienia
- **E1** (ekran, x 1450 y 350 940×760): promienie ściągające: cele w zasięgu, chwyt, holowanie
- **SP** (suwak, x 2430 y 380 110×880): moc prawego promienia
- **A1** (lampa, środek 1740,1210 r 36): cel uchwycony
- **A2** (lampa, środek 1920,1210 r 36): przeciążenie
- **A3** (lampa, środek 2100,1210 r 36): holowanie
- **K1** (klawisz, x 1300 y 1410 340×115): CHWYĆ CEL
- **K2** (klawisz, x 1660 y 1410 340×115): PUŚĆ CEL
- **K3** (klawisz, x 2020 y 1410 340×115): HOLUJ
- **K4** (klawisz, x 1300 y 1545 340×115): DO HANGARU
- **R1** (oslona, x 2427 y 1405 76×170): osłonięty: UNIERUCHOM CEL
- **T1** (przelacznik, x 2430 y 1640 70×160): awaryjne zwolnienie

## PP3 — Działa jonowe (pojedynczy, 3840 × 2160)

- **SL** (suwak, x 1300 y 380 110×880): natężenie wiązki jonowej
- **E1** (ekran, x 1450 y 350 940×940): stan baterii i dział jonowych
- **K1** (klawisz, x 1300 y 1410 340×115): CEL DZIAŁ JONOWYCH
- **K2** (klawisz, x 1660 y 1410 340×115): OBEZWŁADNIENIE
- **K3** (klawisz, x 2020 y 1410 340×115): WYRÓWNAJ NA CEL
- **K4** (klawisz, x 1300 y 1545 340×115): TEMPO = REAKTOR
- **R1** (oslona, x 2427 y 1405 76×170): osłonięty: WZMOCNIJ DZIAŁA JONOWE
- **T1** (przelacznik, x 2430 y 1640 70×160): synchronizacja z konsolą sensorów

## PP4 — Obrona punktowa (pojedynczy, 3840 × 2160)

- **SL** (suwak, x 1300 y 380 110×880): kąt pokrycia dziobowych działek
- **E1** (ekran, x 1450 y 350 940×940): sektory obrony punktowej, nadlatujące myśliwce
- **SP** (suwak, x 2430 y 380 110×880): kąt pokrycia rufowych działek
- **K1** (klawisz, x 1300 y 1410 340×115): WZM. DZIÓB
- **K2** (klawisz, x 1660 y 1410 340×115): WZM. RUFA
- **K3** (klawisz, x 2020 y 1410 340×115): WZM. LEWE
- **K4** (klawisz, x 1300 y 1545 340×115): WZM. PRAWE
- **K5** (klawisz, x 1660 y 1545 340×115): WZM. DÓŁ
- **K6** (klawisz, x 2020 y 1545 340×115): IFF MYŚLIWCE

## PP5 — Turbolasery · bateria prawa (pojedynczy, 3840 × 2160)

- **SL** (suwak, x 1300 y 380 110×880): Hz prawej baterii turbolaserów (tylko stopnie natywne)
- **E1** (ekran, x 1450 y 350 940×760): bateria Prawa: siatka żył 60 × 60, aktywne żyły = Hz
- **A1** (lampa, środek 1560,1210 r 36): turbolaser prawy 1 (8 luf)
- **A2** (lampa, środek 1740,1210 r 36): turbolaser prawy 2 (8 luf)
- **A3** (lampa, środek 1920,1210 r 36): turbolaser prawy 3 (8 luf)
- **A4** (lampa, środek 2100,1210 r 36): turbolaser prawy 4 (8 luf)
- **A5** (lampa, środek 2280,1210 r 36): Prawa bateria jonowa
- **K1** (klawisz, x 1300 y 1410 340×115): WYRÓWNAJ BATERIE
- **K2** (klawisz, x 1660 y 1410 340×115): RÓWNAJ Hz Z REAKTOREM
- **K3** (klawisz, x 2020 y 1410 340×115): synchronizacja prawej baterii z generatorem osłon tej burty
- **K4** (klawisz, x 1300 y 1545 340×115): SYNC KONTR. OGNIA
- **K5** (klawisz, x 1660 y 1545 340×115): SYNC SENSORY
- **R1** (oslona, x 2427 y 1405 76×170): osłonięty: WZMOCNIJ PRAWEJ BATERIĘ

## PP6 — Myśliwce (pojedynczy, 3840 × 2160)

- **SL** (suwak, x 1300 y 380 110×880): liczba kluczy do poderwania (maks.)
- **E1** (ekran, x 1450 y 350 940×940): piloci, załoga, taśmociąg
- **SP** (suwak, x 2430 y 380 110×880): tempo taśmociągu (maks.)
- **K1** (klawisz, x 1300 y 1410 340×115): START
- **K2** (klawisz, x 1660 y 1410 340×115): START LEWY
- **K3** (klawisz, x 2020 y 1410 340×115): START PRAWY
- **K4** (klawisz, x 1300 y 1545 340×115): PRZECHWYĆ
- **K5** (klawisz, x 1660 y 1545 340×115): POWRÓT LEWY
- **K6** (klawisz, x 2020 y 1545 340×115): POWRÓT PRAWY
