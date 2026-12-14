# Kreator postaci

Nowy gracz tworzy tu wygląd i kartę EotE. Strona `kreator/index.html` działa w grze jako aplikacja „Kreator postaci” (`js/aplikacje/kreator.js`, ramka).

Kto może tworzyć postać (`api/kreator.php`, `kreator_stan` → `zrodlo`):

| źródło | kto to | kreator |
|---|---|---|
| `brak` | konto bez karty EotE, czyli nowy gracz; po kodzie zaproszenia kreator otwiera się sam | otwarty |
| `kreator` | postać zatwierdzona przez gracza, ma awatar | zamknięty, zmiany wprowadza MG |
| `mg` | karta wpisana przez MG w generatorze, bez awatara (zostaje litera albo zarys) | zamknięty |
| `otwarta` | karta, którą MG oddał do kreatora (panel MG, Konta, „Reset postaci”) albo której postać zginęła na wyprawie | otwarty, imię i sprzęt zostają |

- Postać to zwykła karta EotE konta (`eote_cv_*`) z polami `awatar` i `kreator`, więc nie ma nowych tabel. Zasady liczy od nowa serwer.
  Tabele w `api/kreator.php` muszą zgadzać się z `js/rdzen/eote.js`.
- Konto: „Nowa postać” na ekranie logowania (`konto_zaloz` w `api/index.php`) albo kod zaproszenia od MG. Konto założone samemu nie ma frakcji,
  przydziela ją MG. Wyłącznik i dobowy limit: `REJESTRACJA_OTWARTA`, `REJESTRACJA_NA_DOBE`.
- Awatar rysuje `js/rdzen/awatar.js` (karta postaci, generator MG).
- Próba bez PHP: `.claude/launch.json` → `kreator`, czyli `serwer.ps1` z udawanym kontem (opis na początku pliku). Zasad po stronie serwera nie sprawdza.

- `kreator.js`: spis części bierze się sam z `assets/postacie/spis.js`. Nowa głowa albo strój nie wymaga zmian w kodzie,
  polską nazwę stroju dopisuje się w `OGONKI`.
- `plynny.js`: płynny bohater. Ciało to model z części (`js/rdzen/plynne.js`, składany przez `narzedzia/postacie/zbuduj_plynne.sh`,
  nie poprawiać go ręcznie). Głowa 3D powstaje sama z malowanej planszy (`narzedzia/postacie/glowa3d.js`), też dla nowych osób i ras. Głowa z cechą `premium` w spisie ma w kreatorze osobną półkę i nie wchodzi do losowań ani do NPC, a wpis `punkty` (rysy twarzy zaznaczone na pięciu zdjęciach) kładzie zdjęcia na jeden stały model głowy (`glowaZeZdjec` w glowa3d.js), bez przeskoków przy obrocie; `okulary` usuwa oprawkę ze zdjęć i daje ją jako bryłę. Siatki liczy osobny wątek; zanim będą, rysują plansze. Nowy strój: wpis
  w `STROJE` w `narzedzia/postacie/plynne.js` (krój i barwy, nazwa jak w spisie). Strój bez wpisu, cały strój albo brak WebGL 2: zostają plansze.
- `ostrosc.js`: wyostrza ciało (96 px na planszy) przy dużym powiększeniu. Głowy mają własną rozdzielczość i zostają bez zmian.
- Rangi na start są tylko darmowe (kariera, specjalizacja, gatunek), najwyżej 2. PD kupuje cechy i talenty pierwszego rzędu.
- Szkic: `localStorage`, klucz `b0r5-kreator` albo `b0r5-kreator:<konto>`, `{ wersja, karta, wyglad }`, zapisuje się sam i znika po zatwierdzeniu.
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

## Konsola MG

Ten sam kreator działa w panelu MG: Generator postaci, „Edytuj postać i awatar” (albo „Postać i awatar” w Kontach; wybrana karta gracza albo NPC) i „Nowy NPC w kreatorze”. Otwiera się
`kreator/index.html?mg=1` w ramce; `gm/generator.js` przekazuje kartę przez `postMessage` i zapisuje wynik zwykłym `mg_eote_zapisz`. Broń, sprzęt,
historia i notatki zostają w formularzu. Gracz ma tam PD zdobyte i stopień we Flocie, a zasady tylko podpowiadają. NPC (sługus, rywal, nemezis)
nie ma rachunku PD, ma za to szablony i losowanie. Droid, Gand i Wookiee nie mają głów, więc zostają w formularzu.

**Reset postaci** (Konta): MG podaje PD zdobyte i stopień, gracz dostaje kreator i sam rozdaje punkty oraz wybiera awatar. Do zatwierdzenia działa dawna karta.

## Postać doświadczona

Karta z PD zdobytymi w grze (`pd.zdobyte` > 0) ma w kreatorze całą pulę: startowe z gatunku + zobowiązanie + zdobyte. Kupuje rangi do 5
(5 × ranga, spoza zawodu +5), talenty wszystkich poziomów (5 × poziom za rangę) i do pięciu specjalizacji. Cechy podnosi tylko PD startowe,
„Poświęcenie” wpisuje MG. Karierę Floty ma tylko karta, w której już jest, ze stopniem od MG. Serwer bierze PD i stopień ze swojej karty, nie z przeglądarki.
Takiej postaci nie wystawiamy na wyprawy, bo kurier zabiera tylko świeże. Tabele: `api/kreator.php`, muszą zgadzać się z `js/rdzen/eote.js`.

## Stroje premium

Nosi je tylko gracz z przydziałem: ma je na osobnej półce, inni ich nie widzą i nie wchodzą one do losowania. Spis i przydziały na start: `STROJE_PREMIUM`
w `api/kreator.php`; w `kreator.js` strój ma trzecią wartość `true` w `TYLKO_MODEL`. MG zmienia przydział w panelu (Konta, „Stroje premium”), zapis idzie
do pola `stroje` konta, bez migracji. Serwer odmawia zapisu cudzego stroju w kreatorze i w wyprawach. Odebranie nie przebiera postaci już zatwierdzonej.
Strona otwarta z plików na localhost, bez serwera gry, pokazuje wszystkie.

Garderoba (aplikacja na pulpicie i przycisk w Karcie postaci, `kreator/index.html?garderoba=1`): gracz ze strojem premium i zatwierdzoną kartą,
także od MG, sam zmienia płeć, głowę i ubranie awatara. `kreator_przebierz` zapisuje tylko pole `awatar` karty (i wygląd tej samej osoby
w wyprawach). Kto może: `kreator_garderoba()` w `api/kreator.php`; gatunek musi mieć głowy w kreatorze.

## Światy

Konto jest wspólne dla wszystkich światów, karta EotE osobna w każdym. „Nowa postać” i kreator działają w grze właściwej i w instancji („Od proklamacji”). Postać trafia do świata wybranego przy otwarciu kreatora; w drugim świecie kreator podsuwa kartę z gry właściwej do zatwierdzenia, a imię zostaje to samo (`postac_stala` w koncie). Kogo MG prowadzi w grze właściwej, ten nie tworzy postaci sam także w instancji. Wyprawy dostają postać tylko z gry właściwej.
