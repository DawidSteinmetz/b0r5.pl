# Mostek ISD — nowy przydział konsol (specyfikacja użytkownika, 05|12|16)

Pełna obsada ISD w warunkach bojowych: **kapitan, pierwszy oficer i do 24 poruczników**, każdy przypisany do jednej
konsoli. Konsole: 6 dużych poziomych lewych (L1–L6), 6 dużych poziomych prawych (P1–P6), 6 małych pionowych lewych
(LP1–LP6) i 6 małych pionowych prawych (PP1–PP6).

Grafiki pulpitów (assets/wnetrza/isd-pulpit-*.webp) mają otwory pod konkretny układ elementów — konsola dostaje
grafikę, której otwory pasują do jej przycisków (zob. narzedzia/mostek/pulpity_isd_uklad.xlsx).

## Spisane konsole

| Nowa | Konsola | Co ma robić | Dziś |
|---|---|---|---|
| L1 | Reaktor główny | Hz nastawy głównego generatora; energia wysyłana do osłon, silników, turbolaserów; wymuszenie tej samej Hz co reaktor na wszystkich podsystemach; **reset reaktora** (przycisk domyślnie zabezpieczony PIN-em). Reszta jak było. | L1 (bez resetu i PIN-u) |
| L2 | Osłony | bez zmian | L3 |
| L3 | Silniki główne | zamiast wykresu ciągu **lampki 30 × 30** na silnik; domyślna częstotliwość jednego silnika **900 Hz**. Silniki manewrowe wypadają — idą do nawigacji (manewrowe). | L5 (wykresy ciągu, manewrowe w środku) |
| L4 | Nawigacja | rząd 1: **bliska orbita, średnia orbita, daleka orbita, krawędź układu**; rząd 2: **obrót 180°, oznacz cel / wyczyść cel, burta w burtę, reset** | L6 |
| L5 | Kontrola ognia | lewy ekran: Hz lewej baterii; środkowy: radar; prawy: Hz prawej baterii turbolaserów. Wieżyczka (8 luf) domyślnie **900 Hz**: transformator daje **100 Hz na każdą lufę i 100 Hz na chłodzenie**. Bateria = **4 wieżyczki**, domyślne obciążenie **3600 Hz**. | P3 (prowizorka) |
| L6, P1–P6, LP1–LP6, PP1–PP6 | — | do opisania („na razie to”) | |

## Do ustalenia

- Gdzie trafiają dzisiejsze **L2 Desant** i **L4 Flota** (ich miejsca zajmują Osłony i Nawigacja).
- L4: czy oprócz 8 klawiszy zostają ekrany (kompas, układ, cel/autopilot), suwaki skrętu i fadery manewrowych.
- L1: kto ustala PIN resetu (kapitan? MG?) i co dokładnie robi reset (rozruch od zera, utrata mocy na czas rozruchu?).
- L5: dziś w danych każde stanowisko turbolasera ma 3600 Hz (uzbrojenie.py) — nowy model: wieżyczka 900 Hz
  (8 × 100 + 100 chłodzenie), bateria 4 wieżyczki = 3600 Hz; czyli 8 wieżyczek = 2 baterie (lewa i prawa).
