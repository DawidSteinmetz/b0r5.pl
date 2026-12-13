# Kreator postaci

Osobna strona `kreator/index.html` (bez serwera i bez kodu wypraw): wygląd ze sprajtów, karta EotE, bohater na podeście.
Docelowo dołączy do wypraw (`../misje/PROJEKT.md`, etap 2). Podgląd: `pliki-misje`, adres `/kreator/index.html`.

- `kreator.js`: spis części bierze się sam z `assets/postacie/spis.js`. Nowa głowa albo strój nie wymaga zmian w kodzie,
  polską nazwę stroju dopisuje się w `OGONKI`.
- `plynny.js`: płynny bohater. Ciało to model z części (`js/rdzen/plynne.js`, składany przez `narzedzia/postacie/zbuduj_plynne.sh`,
  nie poprawiać go ręcznie), głowa jest malowana, z plansz. Siatki liczy osobny wątek; zanim będą, rysują plansze. Nowy strój: wpis
  w `STROJE` w `narzedzia/postacie/plynne.js` (krój i barwy, nazwa jak w spisie). Strój bez wpisu, cały strój albo brak WebGL 2: zostają plansze.
- `ostrosc.js`: wyostrza ciało (96 px na planszy) przy dużym powiększeniu. Głowy mają własną rozdzielczość i zostają bez zmian.
- Rangi na start są tylko darmowe (kariera, specjalizacja, gatunek). PD kupuje cechy i talenty pierwszego rzędu.
- Zapis: `localStorage`, klucz `b0r5-kreator`, `{ wersja, karta, wyglad }`. Karta ma format `nowaKarta()` z `js/rdzen/eote.js`.
  Zalogowanemu graczowi zapisuje ją też serwer (`wyprawa_postac` w `api/wyprawy.php`), dopóki postać nie ruszy na wyprawę.
- Bith: cechy z migracji 148, 110 PD to propozycja do zatwierdzenia.
- Brakuje głów: Bothanka, Twi'lek mężczyzna; droid, Gand i Wookiee nie mają żadnej, więc nie ma ich do wyboru.

## Podest: `assets/kreator/podest-wzor.png`

Wzór 1920 × 1080 rysuje `podest.html`, zapisuje `zapisz_podest.sh`. Poprawiony obraz: `assets/kreator/podest.webp`
i zmiana nazwy pliku w `TLO` na początku `kreator.js`.

Muszą zostać na miejscu: środek podestu (960, 772), krawędź górnej płyty (od x = 685 do 1235), kąt kamery 25° w dół.
Środek nad podestem (x 780–1140, y 340–780) ma być spokojny, bo tam stoi bohater. Po bokach (x do 490 i od 1430) leżą panele.

```
Paint over the attached image, do not design a new one. Keep the exact composition, camera angle and perspective: the round
three-step platform must stay in exactly the same place and size, its top disc centred at the same point, all edges on the same lines.

Turn it into a realistic, richly detailed painted game background: the cargo bay of an old, worn smuggler's freighter.
Real materials: scratched and dented steel, chipped paint, oil stains, rust at the seams, worn rubber cables, dusty crates with
straps, pipes with brackets and valves along the top of the wall. The platform is a heavy salvaged holo-scanner base with
bolted metal segments, worn down by boots in the middle, and a warm amber light ring under its top disc.

LIGHT: one soft warm spotlight from above on the platform, cool blue-white light strips on the wall, dark corners left and right.
The wall directly behind the platform stays calm and fairly dark, because a character will stand there.
No people, no text, no logos, no frame. 16:9, 1920 x 1080.
```

Strój bez plansz (sam model): wpis w `STROJE` w `plynne.js` i w `TYLKO_MODEL` na początku `kreator.js`. Peleryna to pole `peleryna` (barwa)
w `STROJE`, opcjonalnie `lamowka` i `ksztalt` [długość, o ile krótsza na rogach]; `damski: 1` daje węższe barki i szersze biodra.
