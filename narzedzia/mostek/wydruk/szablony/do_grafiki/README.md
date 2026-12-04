# Pulpity ISD do malowania (PLIK GENEROWANY: renderuj_do_grafiki.py)

Każdy pulpit: `_tlo.png` (obudowa, strefy elementów przezroczyste — to przemalowujesz),
`_wzor.png` (podgląd ze strefami i liniami kadrów), `_maska.png` (strefy białe — do zaznaczenia).
Gotową grafikę zapisz w tym samym rozmiarze, a strefy elementów zostaw przezroczyste
(gra rysuje w nich ekrany, suwaki, lampki i przyciski). Poziome 3840 × 2160: elementy tylko w żółtej ramce,
poza nią obraz może zostać ucięty. Pionowe (doki) 1920 × 2160: zawsze widoczne w całości.

## P3 — Kontrola ognia (3840 × 2160)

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

## P4 — Radar (3840 × 2160)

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

## LP5 — Turbolasery · bateria lewa (1920 × 2160)

- **SL** (suwak, x 160 y 200 110×880): Hz lewej baterii turbolaserów (tylko stopnie natywne)
- **E1** (ekran, x 330 y 170 1260×900): bateria Lewa: siatka żył 60 × 60, aktywne żyły = Hz
- **A1** (lampa, środek 560,1170 r 36): turbolaser lewy 1 (8 luf)
- **A2** (lampa, środek 760,1170 r 36): turbolaser lewy 2 (8 luf)
- **A3** (lampa, środek 960,1170 r 36): turbolaser lewy 3 (8 luf)
- **A4** (lampa, środek 1160,1170 r 36): turbolaser lewy 4 (8 luf)
- **A5** (lampa, środek 1360,1170 r 36): Lewa bateria jonowa
- **K1** (klawisz, x 180 y 1400 420×130): WYRÓWNAJ BATERIE
- **K2** (klawisz, x 640 y 1400 420×130): RÓWNAJ Hz Z REAKTOREM
- **K3** (klawisz, x 1100 y 1400 420×130): synchronizacja lewej baterii z generatorem osłon tej burty
- **K4** (klawisz, x 180 y 1565 420×130): SYNC KONTR. OGNIA
- **K5** (klawisz, x 640 y 1565 420×130): SYNC SENSORY
- **R1** (oslona, x 1640 y 1400 76×170): osłonięty: WZMOCNIJ LEWEJ BATERIĘ

## LP6 — Sensory (1920 × 2160)

- **SL** (suwak, x 160 y 200 110×880): moc skanu (maks.)
- **E1** (ekran, x 330 y 170 1260×1040): skan: przestrzeń normalna i nadprzestrzeń
- **SP** (suwak, x 1650 y 200 110×880): zasięg skanu nadprzestrzeni J (koszt k·J^1,618)
- **K1** (klawisz, x 180 y 1400 420×130): SKANUJ
- **K2** (klawisz, x 640 y 1400 420×130): SKAN Hz CELU
- **K3** (klawisz, x 1100 y 1400 420×130): Hz CELU → KONTR. OGNIA
- **K4** (klawisz, x 180 y 1565 420×130): Hz CELU → OSŁONY
- **K5** (klawisz, x 640 y 1565 420×130): ZAKŁÓCANIE
- **R1** (oslona, x 1640 y 1400 76×170): osłonięty: WZMOCNIJ SKAN NADPRZESTRZENI
- **T1** (przelacznik, x 1643 y 1660 70×160): tryb aktywny (emisja) / bierny

## LP1 — Kontrola uszkodzeń (1920 × 2160)

- **SL** (suwak, x 160 y 200 110×880): priorytet napraw
- **E1** (ekran, x 330 y 170 1260×900): sekcje kadłuba: uszkodzenia, pożary, ekipy naprawcze
- **SP** (suwak, x 1650 y 200 110×880): moc ekip naprawczych
- **A1** (lampa, środek 760,1170 r 36): uszkodzenia krytyczne
- **A2** (lampa, środek 960,1170 r 36): pożar na pokładzie
- **A3** (lampa, środek 1160,1170 r 36): ekipy w drodze
- **K1** (klawisz, x 180 y 1400 420×130): EKIPA DO SEKCJI
- **K2** (klawisz, x 640 y 1400 420×130): GAŚ POŻAR
- **K3** (klawisz, x 1100 y 1400 420×130): ODCIĘCIE SEKCJI
- **K4** (klawisz, x 180 y 1565 420×130): RAPORT STRAT
- **R1** (oslona, x 1640 y 1400 76×170): osłonięty: ZAMKNIJ GRODZIE
- **T1** (przelacznik, x 1643 y 1660 70×160): naprawy automatyczne

## LP2 — Grawitacja i blokada (1920 × 2160)

- **SL** (suwak, x 160 y 200 110×880): siła pola pokładowego (maks.)
- **E1** (ekran, x 330 y 170 1260×1040): blokada: referencja, pozycja, stabilność
- **SP** (suwak, x 1650 y 200 110×880): moc blokady Anchor/Lock (maks.)
- **K1** (klawisz, x 180 y 1400 420×130): WYBIERZ ODNIESIENIE
- **K2** (klawisz, x 640 y 1400 420×130): USTAW POZYCJĘ
- **K3** (klawisz, x 1100 y 1400 420×130): TRYB ANCHOR/LOCK
- **K4** (klawisz, x 180 y 1565 420×130): WYRÓWNAJ POLE
- **R1** (oslona, x 1640 y 1400 76×170): osłonięty: ZAŁÓŻ / ZWOLNIJ BLOKADĘ
- **T1** (przelacznik, x 1643 y 1660 70×160): synchronizacja z reaktorem (zasilanie pokładowe)

## LP3 — Hipernapęd (1920 × 2160)

- **SL** (suwak, x 160 y 200 110×880): przydział mocy do hipernapędu
- **E1** (ekran, x 330 y 170 1260×900): trasa skoku, wyliczenie komputera nawigacyjnego, ETA
- **SP** (suwak, x 1650 y 200 110×880): skan nadprzestrzeni (zasięg)
- **A1** (lampa, środek 760,1170 r 36): wyliczanie
- **A2** (lampa, środek 960,1170 r 36): gotowy do skoku
- **A3** (lampa, środek 1160,1170 r 36): napęd w nadprzestrzeni
- **K1** (klawisz, x 180 y 1400 420×130): WYLICZ SKOK
- **K2** (klawisz, x 640 y 1400 420×130): ANULUJ WYLICZENIE
- **K3** (klawisz, x 1100 y 1400 420×130): CEL SKOKU
- **K4** (klawisz, x 180 y 1565 420×130): FLOTA W SKOKU
- **R1** (oslona, x 1640 y 1400 76×170): osłonięty: SKOK
- **T1** (przelacznik, x 1643 y 1660 70×160): awaryjne wyjście ze skoku

## LP4 — Łączność (1920 × 2160)

- **SL** (suwak, x 160 y 200 110×880): moc nadajnika
- **E1** (ekran, x 330 y 170 1260×900): łączność: kanały, wiadomości floty, holonet
- **SP** (suwak, x 1650 y 200 110×880): czułość odbiornika
- **A1** (lampa, środek 760,1170 r 36): wiadomość przychodząca
- **A2** (lampa, środek 960,1170 r 36): kanał szyfrowany
- **A3** (lampa, środek 1160,1170 r 36): zakłócenia
- **K1** (klawisz, x 180 y 1400 420×130): ODBIERZ
- **K2** (klawisz, x 640 y 1400 420×130): NADAJ
- **K3** (klawisz, x 1100 y 1400 420×130): KANAŁ FLOTY
- **K4** (klawisz, x 180 y 1565 420×130): KANAŁ OGÓLNY
- **K5** (klawisz, x 640 y 1565 420×130): SZYFRUJ
- **K6** (klawisz, x 1100 y 1565 420×130): ALARM OGÓLNY

## PP1 — Kontrola lotów (1920 × 2160)

- **SL** (suwak, x 160 y 200 110×880): tempo podejść
- **E1** (ekran, x 330 y 170 1260×900): ruch przy hangarze: podejścia, kolejka lądowań, starty
- **SP** (suwak, x 1650 y 200 110×880): odstęp lądowań
- **A1** (lampa, środek 760,1170 r 36): hangar wolny
- **A2** (lampa, środek 960,1170 r 36): podejście
- **A3** (lampa, środek 1160,1170 r 36): zakaz lądowań
- **K1** (klawisz, x 180 y 1400 420×130): ZGODA NA LĄDOWANIE
- **K2** (klawisz, x 640 y 1400 420×130): ZGODA NA START
- **K3** (klawisz, x 1100 y 1400 420×130): KOLEJKA
- **K4** (klawisz, x 180 y 1565 420×130): WSTRZYMAJ RUCH
- **K5** (klawisz, x 640 y 1565 420×130): PROMIEŃ NAPROWADZ.
- **K6** (klawisz, x 1100 y 1565 420×130): ALARM HANGARU

## PP2 — Promienie ściągające (1920 × 2160)

- **SL** (suwak, x 160 y 200 110×880): moc lewego promienia
- **E1** (ekran, x 330 y 170 1260×900): promienie ściągające: cele w zasięgu, chwyt, holowanie
- **SP** (suwak, x 1650 y 200 110×880): moc prawego promienia
- **A1** (lampa, środek 760,1170 r 36): cel uchwycony
- **A2** (lampa, środek 960,1170 r 36): przeciążenie
- **A3** (lampa, środek 1160,1170 r 36): holowanie
- **K1** (klawisz, x 180 y 1400 420×130): CHWYĆ CEL
- **K2** (klawisz, x 640 y 1400 420×130): PUŚĆ CEL
- **K3** (klawisz, x 1100 y 1400 420×130): HOLUJ
- **K4** (klawisz, x 180 y 1565 420×130): DO HANGARU
- **R1** (oslona, x 1640 y 1400 76×170): osłonięty: UNIERUCHOM CEL
- **T1** (przelacznik, x 1643 y 1660 70×160): awaryjne zwolnienie

## PP3 — Działa jonowe (1920 × 2160)

- **SL** (suwak, x 160 y 200 110×880): natężenie wiązki jonowej
- **E1** (ekran, x 330 y 170 1260×1040): stan baterii i dział jonowych
- **K1** (klawisz, x 180 y 1400 420×130): CEL DZIAŁ JONOWYCH
- **K2** (klawisz, x 640 y 1400 420×130): OBEZWŁADNIENIE
- **K3** (klawisz, x 1100 y 1400 420×130): WYRÓWNAJ NA CEL
- **K4** (klawisz, x 180 y 1565 420×130): TEMPO = REAKTOR
- **R1** (oslona, x 1640 y 1400 76×170): osłonięty: WZMOCNIJ DZIAŁA JONOWE
- **T1** (przelacznik, x 1643 y 1660 70×160): synchronizacja z konsolą sensorów

## PP4 — Obrona punktowa (1920 × 2160)

- **SL** (suwak, x 160 y 200 110×880): kąt pokrycia dziobowych działek
- **E1** (ekran, x 330 y 170 1260×1040): sektory obrony punktowej, nadlatujące myśliwce
- **SP** (suwak, x 1650 y 200 110×880): kąt pokrycia rufowych działek
- **K1** (klawisz, x 180 y 1400 420×130): WZM. DZIÓB
- **K2** (klawisz, x 640 y 1400 420×130): WZM. RUFA
- **K3** (klawisz, x 1100 y 1400 420×130): WZM. LEWE
- **K4** (klawisz, x 180 y 1565 420×130): WZM. PRAWE
- **K5** (klawisz, x 640 y 1565 420×130): WZM. DÓŁ
- **K6** (klawisz, x 1100 y 1565 420×130): IFF MYŚLIWCE

## PP5 — Turbolasery · bateria prawa (1920 × 2160)

- **SL** (suwak, x 160 y 200 110×880): Hz prawej baterii turbolaserów (tylko stopnie natywne)
- **E1** (ekran, x 330 y 170 1260×900): bateria Prawa: siatka żył 60 × 60, aktywne żyły = Hz
- **A1** (lampa, środek 560,1170 r 36): turbolaser prawy 1 (8 luf)
- **A2** (lampa, środek 760,1170 r 36): turbolaser prawy 2 (8 luf)
- **A3** (lampa, środek 960,1170 r 36): turbolaser prawy 3 (8 luf)
- **A4** (lampa, środek 1160,1170 r 36): turbolaser prawy 4 (8 luf)
- **A5** (lampa, środek 1360,1170 r 36): Prawa bateria jonowa
- **K1** (klawisz, x 180 y 1400 420×130): WYRÓWNAJ BATERIE
- **K2** (klawisz, x 640 y 1400 420×130): RÓWNAJ Hz Z REAKTOREM
- **K3** (klawisz, x 1100 y 1400 420×130): synchronizacja prawej baterii z generatorem osłon tej burty
- **K4** (klawisz, x 180 y 1565 420×130): SYNC KONTR. OGNIA
- **K5** (klawisz, x 640 y 1565 420×130): SYNC SENSORY
- **R1** (oslona, x 1640 y 1400 76×170): osłonięty: WZMOCNIJ PRAWEJ BATERIĘ

## PP6 — Myśliwce (1920 × 2160)

- **SL** (suwak, x 160 y 200 110×880): liczba kluczy do poderwania (maks.)
- **E1** (ekran, x 330 y 170 1260×1040): piloci, załoga, taśmociąg
- **SP** (suwak, x 1650 y 200 110×880): tempo taśmociągu (maks.)
- **K1** (klawisz, x 180 y 1400 420×130): START
- **K2** (klawisz, x 640 y 1400 420×130): START LEWY
- **K3** (klawisz, x 1100 y 1400 420×130): START PRAWY
- **K4** (klawisz, x 180 y 1565 420×130): PRZECHWYĆ
- **K5** (klawisz, x 640 y 1565 420×130): POWRÓT LEWY
- **K6** (klawisz, x 1100 y 1565 420×130): POWRÓT PRAWY
