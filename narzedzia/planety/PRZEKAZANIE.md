# Przekazanie wątku: planety i desant

Stan na 13.12.2026, po commicie 9f97177 (`sw.js` hololink-350). Opis działania: `MECHANIKA.md`, próba prawdziwej skali: rozdział 37.

## Zrobione

- Desant: rośliny z grafik HD, rozsuwane drzwi iglo, żołnierze czekają zamiast na siebie wchodzić, baza i obóz na wyrównanym gruncie.
- Tatooine w całości pustynna, burze piaskowe widoczne z orbity (parametr `j`, SQL 068).
- Prawdziwa skala planet pustynnych (`e` = 1) w grze i w edytorze MG: serwer, desant, lądowania (MECHANIKA 37, SQL 069).
  Adres: `narzedzia/planety/prototyp/index.html#z1749320877&y=1&v=1&l=1&d=10465&t=23&m=3&e=1`

## Czeka

- Ocena próby przez gracza. Jeśli skala pasuje: najpierw loty i skany na dużej planecie, potem planety z morzami i rzekami, na końcu
  serwer (`api/desant.php` i `api/planety_odkrycia.php` liczą obwód pomniejszony, a `api/planety_mg.php` nie zna `e`).
- Do potwierdzenia, czy na serwerze są pliki commitów e0005ee i 9f97177 oraz SQL 068 (`SQL/hololink/`, `SQL/hololink_i1/`).
- Niesprawdzone: próba na telefonie i na serwerze, burze piaskowe w samym oknie mostka.
- Grafiki do zrobienia: głazy HD, bezszwowe tekstury gruntu, niskie kępy trawy, później palmy i trzciny.

## Zasady pracy

- Przed pracą tylko wątpliwości, resztę decyduje Claude. Po pracy commit i push samych swoich zmian.
- W odpowiedzi lista plików do wgrania z folderami (bez zip). Serwer i bazę aktualizuje właściciel.
- Przed commitem PHP: `php -l` na każdym `api/*.php` i szukanie powtórzonych nazw funkcji i stałych; jeden błąd wyłącza całe API.
- Zmiana plików z pamięci podręcznej wymaga podbicia `WERSJA` w `sw.js`.
- Repo jest publiczne: bez haseł, plików `*.prywatne.sql`, `api/konfiguracja-*.php` i `.claude/`.
- Teren bez `e=1` musi dawać identyczne wysokości jak przed zmianą (porównanie z `git show HEAD:js/rdzen/planety/teren.js`).

## Uwaga: folder roboczy ma więcej niż repo

W `E:\b0r5.pl` są niezacommitowane zmiany innych wątków (m.in. mostek, nawigacja, śledztwa, dźwięki, kilka plików SQL i `api/`),
a także pliki celowo pomijane przez git. `git clone` ich nie odtworzy, trzeba skopiować cały folder. Nie cofać ich i nie
dołączać do swoich commitów. `sw.js` na dysku wymienia niezacommitowany `js/rdzen/nawigacja.js`.
