# Postacie: jak dodać nową

Jeden układ plansz dla całej gry. Nowa postać to nowe pliki i wpis w spisie, bez zmian w kodzie.

## Trzy kroki

1. **Szablon.** Weź planszę z `assets/postacie/szablony/` i daj ją generatorowi obrazów jako wzór razem z poleceniem (niżej).
2. **Narzędzie.** Otwórz `narzedzia/postacie/index.html` w Chrome albo Edge, wpisz nazwę, wybierz planszę i upuść wygenerowany plik.
   Narzędzie samo wycina tło, wyrównuje wysokość i stopy, znajduje miejsca głów i pokazuje każdą pozę w ruchu. Pomarańczowe
   ramki to pola do sprawdzenia.
3. **Zapis.** „Zapisz do gry” i wskaż folder `assets/postacie`. Na serwer idą `assets/postacie/<nazwa>/` i `assets/postacie/spis.js`.

Plansze można dorabiać po jednej. Brakującą pozę gra zastępuje najbliższą (klęczenie celowaniem, picie siedzeniem).

## Co narysować

| Postać | Plansze |
|---|---|
| Gość, obsługa, urzędnik | Ruch, Czynności |
| Strażnik, bandyta | Ruch, Czynności, Walka |
| Żołnierz w terenie | Ruch, Walka, Śmigacz (gdy jeździ) |
| Nowy gatunek | tylko Głowy |

**Głowy osobno.** Strój cywilny powstaje bez głowy: w jej miejscu jest zielona kula, a gra wstawia głowę z planszy „Głowy”.
Dzięki temu 10 strojów i 8 gatunków to 10 + 8 plansz zamiast 80. Z własną głową rysujemy tylko postacie, które jej nie
zmieniają: hełmy, droidy, Gand, postacie jedyne.

| Plansza | Szablon bez głowy | Szablon z głową | Opis pól |
|---|---|---|---|
| Ruch | `ruch-bez-glowy.png` | `ruch-z-glowa.png` | `ruch-opis.png` |
| Czynności | `czynnosci-bez-glowy.png` | `czynnosci-z-glowa.png` | `czynnosci-opis.png` |
| Walka | `walka-bez-glowy.png` | `walka-z-glowa.png` | `walka-opis.png` |
| Śmigacz | | `pojazd.png` | `pojazd-opis.png` |
| Głowy | | `glowy.png` | `glowy-opis.png` |

Generatorowi najlepiej dać czystą planszę: wynik jest większy i ma ostrzejszy brzeg. Plansza przerysowana z wersji `*-opis.png` też
przejdzie, narzędzie samo odetnie tytuł, podpisy, linię stóp i szare tło (wyjątek: „Głowy”, tam podpis zasłania szyję).

## Polecenia do generatora

Pisz po angielsku, zmieniaj tylko fragment w nawiasie kwadratowym.

**Strój bez głowy**

> Redraw this exact sprite sheet with every mannequin replaced by the same character: [a middle-aged barmaid, white shirt, dark
> red vest, black trousers, low boots]. Keep the canvas 1536×1024, the number of figures, and the position, size, pose and
> facing of every figure exactly as in the reference. Keep the solid green ball in place of every head: no head, no hair, no
> face. Keep props and stools. Same outfit and colours in every frame, soft light from above, pre-rendered 3D game sprite
> look. Flat pure magenta #FF00FF background, no shadows, no grid, no text.

**Postać z głową**

> Redraw this exact sprite sheet with every mannequin replaced by the same character: [a scout trooper, white armour over a
> black suit, full helmet with a black visor]. Keep the canvas 1536×1024, the number of figures, and the position, size, pose
> and facing of every figure exactly as in the reference. Keep the weapons. Same armour in every frame, soft light from
> above, pre-rendered 3D game sprite look. Flat pure magenta #FF00FF background, no shadows, no grid, no text.

**Głowy gatunku**

> Redraw this exact sheet of heads as [Rodian] heads. Each row is a different individual of the species; inside a row it is
> the same individual. Columns 1–5: front, front three-quarter left, left profile, back three-quarter left, back. Columns
> 6–10: the same with the mouth open. Column 11: eyes closed, column 12: wounded. Keep the canvas 1536×1024 and the position
> and size of every head. Flat pure magenta #FF00FF background, no shadows, no grid, no text.

**Śmigacz**

> Redraw this exact sprite sheet. The rider is [a stormtrooper], the vehicle is [a 74-Z speeder bike]. Keep the canvas
> 1536×1024 and the position, size and angle of every vehicle exactly as in the reference. The empty vehicles must match the
> ridden ones. Flat pure magenta #FF00FF background, no shadows, no grid, no text.

Gdy generator gubi postacie albo zmienia pozy, daj mu połowę planszy i sklej obie przed wgraniem. Nie zamawiaj różowych i fioletowych strojów na magencie. Zielone ubranie: narzędzie
wycina zieleń tylko w okolicy kuli, ale omijaj jaskrawą zieleń przy szyi.

## Dla kodu

- `js/rdzen/postacie.js`: siatka plansz, słownik póz `POZY`, pozy zastępcze, rysowanie (`POSTACIE.rysuj`, `rysujPojazd`).
  Używają go Desant (`narzedzia/planety/prototyp/index.html`) i Śledztwa (`js/aplikacje/sledztwa_scena.js`).
- `assets/postacie/spis.js`: spis postaci, zapisuje go narzędzie.
- Śledztwa wybierają strój w `arkuszKontaktu`. Postać ze spisu o tej samej nazwie (np. `barman`) zastępuje stary arkusz z
  `assets/sledztwa` we wszystkich pozach, które ma na planszach.
- Desant: na śmigaczach jeździ `zwiadowca`. Gdy dostanie planszę „Ruch”, będzie też chodził we własnej zbroi (`planszaRoli`).
- Plansza „Śmigacz”: 9 kierunków co 22,5° z jeźdźcem i 9 bez, druga strona to odbicie, razem 16 kierunków.

**Nowa poza w całej grze:** wiersz w `POZY`, ustawienie szkieletu w `narzedzia/postacie/pozy.js`, potem szablony od nowa
(`szablony.html`) i miary w `miary.js`. Są wolne pola: Walka, rzędy 1–3, kolumny 11–12.

`szablony.html` i `manekin.js` rysują szablony oraz postacie domyślne `szturmowiec`, `oficer` i `cywil`. To moduły, więc strona
działa z serwera, nie z dysku. Marsz, postój i upadek szturmowca i oficera pochodzą ze starszych grafik (`assets/desant/*_arkusz.png`),
pozostałe pozy z manekina.
