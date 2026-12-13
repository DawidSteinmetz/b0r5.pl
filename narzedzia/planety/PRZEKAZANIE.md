# Przekazanie wątku: planety i desant

Stan na 13.12.2026, po commicie 9f97177 (`sw.js` hololink-350). Opis działania: `MECHANIKA.md`, próba prawdziwej skali: rozdział 37.

## Zrobione

- Desant: rośliny z grafik HD, rozsuwane drzwi iglo, żołnierze czekają zamiast na siebie wchodzić, baza i obóz na wyrównanym gruncie.
- Tatooine w całości pustynna, burze piaskowe widoczne z orbity (parametr `j`, SQL 068).
- Prawdziwy obwód wszystkich planet w grze, w demo i w edytorze MG (MECHANIKA 37, SQL 069 i 071). Pomniejszona tylko z `e` = 0.
  Adres: `narzedzia/planety/prototyp/index.html#z4242&k=7&b=7&l=8&g=7`

## Czeka

- Ocena skali przez gracza, potem loty i dojazdy na dużej planecie (rozkaz sięga 12 km).
- Do potwierdzenia, czy na serwerze są pliki commitów e0005ee i 9f97177 oraz SQL 068 (`SQL/hololink/`, `SQL/hololink_i1/`).
- Niesprawdzone: próba na telefonie i na serwerze, burze piaskowe w samym oknie mostka.
- Grafiki do zrobienia: głazy HD, bezszwowe tekstury gruntu, niskie kępy trawy, później palmy i trzciny.

## Zasady pracy

- Przed pracą tylko wątpliwości, resztę decyduje Claude. Po pracy commit i push samych swoich zmian.
- W odpowiedzi lista plików do wgrania z folderami (bez zip). Serwer i bazę aktualizuje właściciel.
- Przed commitem PHP: `php -l` na każdym `api/*.php` i szukanie powtórzonych nazw funkcji i stałych; jeden błąd wyłącza całe API.
- Zmiana plików z pamięci podręcznej wymaga podbicia `WERSJA` w `sw.js`.
- Repo jest publiczne: bez haseł, plików `*.prywatne.sql`, `api/konfiguracja-*.php` i `.claude/`.
- Teren z `e=0` musi dawać identyczne wysokości jak przed zmianą (porównanie z `git show HEAD:js/rdzen/planety/teren.js`).

## Uwaga: folder roboczy ma więcej niż repo

W `E:\b0r5.pl` są niezacommitowane zmiany innych wątków (m.in. mostek, nawigacja, śledztwa, dźwięki, kilka plików SQL i `api/`),
a także pliki celowo pomijane przez git. `git clone` ich nie odtworzy, trzeba skopiować cały folder. Nie cofać ich i nie
dołączać do swoich commitów. `sw.js` na dysku wymienia niezacommitowany `js/rdzen/nawigacja.js`.
