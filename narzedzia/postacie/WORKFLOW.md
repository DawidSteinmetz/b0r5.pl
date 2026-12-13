# Postacie: jak dodać nową

Jeden układ plansz dla całej gry. Nowa postać to nowe pliki i wpis w spisie, bez zmian w kodzie.

## Trzy kroki

1. **Szablon.** Weź planszę z `assets/postacie/szablony/` i daj ją generatorowi obrazów jako wzór razem z poleceniem (niżej).
2. **Narzędzie.** Otwórz `narzedzia/postacie/index.html` w Chrome albo Edge, wpisz nazwę, wybierz planszę i upuść wygenerowany plik.
   Narzędzie samo wycina tło, wyrównuje wysokość i stopy, znajduje miejsca głów i pokazuje każdą pozę w ruchu. Pomarańczowe
   ramki to pola do sprawdzenia.
3. **Zapis.** „Zapisz do gry” i wskaż folder `assets/postacie`. Na serwer idą `assets/postacie/<nazwa>/` i `assets/postacie/spis.js`.

Plansze można dorabiać po jednej. Brakującą pozę gra zastępuje najbliższą (klęczenie celowaniem, picie siedzeniem).

## Najszybciej: jedna plansza „Podstawowa”

108 najważniejszych póz (12 × 9 pól, 1536 × 1152 px, format 4 : 3) na jednej grafice: rzędy 1–5 to pięć kierunków (8 klatek marszu, stoi, celuje stojąc, klęcząc, leżąc), niżej
mówi, kuca, siedzi przy stole, pracuje przy blacie, siedzi, macha, nasłuchuje, pada, w ostatnim rzędzie czołga się (pięć kierunków) i podskakuje. Szablony: `podstawowa-mezczyzna.png`,
`podstawowa-kobieta.png` (zielona kula, do strojów), `podstawowa-z-glowa.png` (hełm, własna głowa), opis pól `podstawowa-opis.png`.
Gotowe polecenie i lista strojów: `PROMPT_GEMINI.md`. ChatGPT (obraz kwadratowy, szablony `kwadrat-*.png`) i głowy: `PROMPT_CHATGPT.md`. Narzędzie przyjmuje kilka plików naraz, nazwa pliku to nazwa stroju.
Pozy spoza niej (kopanie, skaner, skrzynia, granat, picie) gra zastępuje najbliższą albo bierze z osobnych plansz, gdy
postać je ma: te mają pierwszeństwo. Starsza wersja 12 × 8 (3 : 2) też się wgra, tylko bez czołgania i podskoku.
Kwadratowa plansza z Gemini (12 × 10, profil dwa razy) też przejdzie: narzędzie samo przekłada ją na 12 × 9 (`zKwadratu` w `import.js`).

## Co narysować

| Postać | Plansze |
|---|---|
| Gość, obsługa, urzędnik | Ruch, Czynności |
| Strażnik, bandyta | Ruch, Czynności, Walka |
| Żołnierz w terenie | Ruch, Walka, Śmigacz (gdy jeździ) |
| Nowy gatunek | tylko „Głowa, jedna osoba” z rolą (`dla`) = kod gatunku, np. `rodianin`; stroje bierze od ludzi |

**Głowy osobno.** Strój cywilny powstaje bez głowy: w jej miejscu jest zielona kula, a gra wstawia głowę z planszy „Głowy”.
Dzięki temu 10 strojów i 8 gatunków to 10 + 8 plansz zamiast 80. Z własną głową rysujemy tylko postacie, które jej nie
zmieniają: hełmy, droidy, Gand, postacie jedyne.

| Plansza | Szablon bez głowy | Szablon z głową | Opis pól |
|---|---|---|---|
| Podstawowa | `podstawowa-mezczyzna.png`, `podstawowa-kobieta.png` | `podstawowa-z-glowa.png` | `podstawowa-opis.png` |
| Ruch | `ruch-bez-glowy.png` | `ruch-z-glowa.png` | `ruch-opis.png` |
| Czynności | `czynnosci-bez-glowy.png` | `czynnosci-z-glowa.png` | `czynnosci-opis.png` |
| Walka | `walka-bez-glowy.png` | `walka-z-glowa.png` | `walka-opis.png` |
| Śmigacz | | `pojazd.png` | `pojazd-opis.png` |
| Głowy | | `glowy.png` | `glowy-opis.png` |
| Głowa, jedna osoba | | `glowa-wzor.png` (12 × 9, pole w pole jak „Podstawowa”) | |
| Głowa, obcy gatunek | | `glowa-wzor-rodianin.png`, `glowa-wzor-trandoshanin.png`, `glowa-wzor-bothanin.png`, `glowa-wzor-bith.png`, `glowa-wzor-twilek.png`: manekin w kształcie gatunku, nowe z szarej gliny (`OBCY` i `wzorGlowy(3, gatunek)` w `manekin.js`) | |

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

## Ubrania do mieszania

Strój bez głowy można wgrać jako dwa ubrania: górę i dół. Rysujesz jak zwykle cały strój na jednej planszy, w narzędziu wybierasz
Strój: „osobno góra i dół”, a ono tnie go w pasie według manekina i zapisuje `<nazwa>_gora` i `<nazwa>_dol`. Każda góra pasuje do
każdego dołu o tej samej płci, bo pozy są te same. „Drugie ubranie” w podglądzie pokazuje strój z ubraniem już gotowym.

Pasek należy do dołu. Przy krawędzi decyduje barwa, więc **góra i dół mają się wyraźnie różnić kolorem**. Płaszcze, suknie
i zbroje zostają całe.

Szablony w `assets/postacie/szablony/zestawy/` mają już właściwe kolory. Do każdego jest plansza `-ruch` i `-czynnosci`:

| Nazwa w narzędziu | Ubranie | Kto nosi | Opis do polecenia |
|---|---|---|---|
| `ciemna` | Ciemna kurtka, jasne spodnie | gość, mężczyzna | an adult man, short dark navy jacket worn open over a grey shirt, light sand-beige trousers, brown leather belt, tall brown boots |
| `jasna` | Jasna koszula, ciemne spodnie | gość, mężczyzna | an adult man, cream long-sleeved shirt with a small stand-up collar, tan leather belt, dark charcoal trousers, black low shoes |
| `liberia` | Liberia obsługi, szare spodnie | obsługa, mężczyzna | a male hotel bellhop, buttoned burgundy red livery jacket with gold trim and two rows of gold buttons, light grey trousers with a thin gold side stripe, polished black shoes |
| `robocza` | Pomarańczowa kamizelka, niebieskie spodnie | sprzątacz, mężczyzna | a male cleaner, orange work vest with pale reflective stripes over a grey long-sleeved shirt, blue work trousers, dark belt, heavy dark grey boots |
| `blekitna` | Błękitna bluzka, jasne spodnie | gość, kobieta | an adult woman, light blue long-sleeved blouse with a small collar, brown leather belt, off-white trousers, tall dark brown boots |
| `recepcja` | Granatowy mundur obsługi, kobieta | obsługa, kobieta | a female hotel receptionist, buttoned navy blue uniform jacket with silver trim and two rows of silver buttons, narrow silver belt, dark grey trousers, polished black shoes |

Polecenie do tych szablonów (w nawias wstaw opis z tabeli):

> Redraw this exact sprite sheet with every figure replaced by the same realistic character: [an adult man, short dark navy
> jacket worn open over a grey shirt, light sand-beige trousers, brown leather belt, tall brown boots]. Keep the clothing colours
> of the reference: the top and the trousers must stay clearly different in colour, and the belt line must stay at the same
> height. Keep the canvas 1536×1024, the number of figures, and the position, size, pose and facing of every figure exactly as in
> the reference. Keep the solid green ball in place of every head: no head, no hair, no face. Keep props and stools. Soft light
> from above, pre-rendered 3D game sprite look. Flat pure magenta #FF00FF background, no shadows, no grid, no text.

Wgraj pod nazwą z tabeli: rysunek zastąpi szkic z manekina i zachowa płeć oraz rolę. Dopóki wgrana jest jedna z dwóch plansz,
druga zostaje szkicem, a zestaw liczy się jako nienarysowany. W Śledztwach zestawy noszą dziś obsługa, sprzątacze i kobiety przy pracy. Zwykli goście zaczną je
nosić, gdy w spisie będzie pierwsza narysowana góra i dół bez roli (`ciemna`, `jasna`, `blekitna`).

Nowy zestaw: wpis w `zestawy.js`, a potem szablon ze strony `szablony.html`. Maski cięcia (`maski.js`) liczy funkcja `maska` na tej samej stronie.

## Dla kodu

- `js/rdzen/postacie.js`: siatka plansz, słownik póz `POZY`, pozy zastępcze, rysowanie (`POSTACIE.rysuj`, `rysujPojazd`).
  Używają go Desant (`narzedzia/planety/prototyp/index.html`) i Śledztwa (`js/aplikacje/sledztwa_scena.js`).
- `assets/postacie/spis.js`: spis postaci, zapisuje go narzędzie.
- Przechodnie w Śledztwach: postać z własną głową zapisana z rolą „przechodzień” (`dla: "przechodzien"`) trafia do losowania sama.
  Przy dwóch takich postaciach nosi je co trzeci przechodzień tej płci, z każdą następną częściej (`przechodzien` w `sledztwa_scena.js`).
- Stroje zawodowe w Śledztwach: góra i dół z rolą w polu „Kto nosi” (`dla`: ochrona, mechanik, technik, doker, lekarz, barman,
  krupier, handlarz, kurier, slicer, informator, lowca, bogacz) same trafiają do ludzi tego zawodu. Płeć „dowolna” = jeden strój dla
  obu płci. Rozpoznaje je `ZAWODY` w `sledztwa_scena.js` po opisie postaci; zawód bez stroju wygląda po staremu.
- Plansze zawodu: obok „Podstawowej” strój może mieć „Bezczynność” (wspólny wzór dla wszystkich zawodów) i własną „Praca: …”.
  Każda to 9 czynności w rzędach, 4 klatki × 3 kierunki; kolejność klatek i tempo podaje `ZAWODOWE` w `postacie.js`. Grę klatek wybiera
  `POSTACIE.zajecie`: przy ladzie albo stole głównie praca (mechanik i ochrona wszędzie, `WSZEDZIE`), poza nimi bezczynność, pomiędzy zwykła poza. Strój bez tych plansz stoi jak dotąd.
- Nowy zawód: wiersz w `PLANSZE` i `ZAWODOWE` (`praca_<zawód>`), 9 póz w `pozy.js`, rekwizyty w `manekin.js` (`rekwizyty`), nazwa planszy w
  `tabelaGlow`, a potem ze strony `szablony.html` nowe wzory, miary, maska i tabele głów (`GLOWA_POLA`, `GLOWY_POZ`).
- Śledztwa wybierają strój w `arkuszKontaktu`. Postać ze spisu o tej samej nazwie (np. `barman`) zastępuje stary arkusz z
  `assets/sledztwa` we wszystkich pozach, które ma na planszach.
- Desant: na śmigaczach jeździ `zwiadowca`. Gdy dostanie planszę „Ruch”, będzie też chodził we własnej zbroi (`planszaRoli`).
- Plansza „Śmigacz”: 9 kierunków co 22,5° z jeźdźcem i 9 bez, druga strona to odbicie, razem 16 kierunków.

- Pola „Podstawowej” opisuje `PODSTAWOWA` w `postacie.js`. `POSTACIE.uklad(plansza)` daje pozy leżące na planszy.

**Nowa poza w całej grze:** wiersz w `POZY`, ustawienie szkieletu w `narzedzia/postacie/pozy.js`, potem szablony od nowa
(`szablony.html`), miary w `miary.js` (funkcja `miary` na tej samej stronie) i tabela `GLOWY_POZ` w `postacie.js` (funkcja `ulozenia`). Dla planszy „Głowa, jedna osoba” także `GLOWA_POLA` w `postacie.js` (funkcja `tabelaGlow`) i `glowa` w `maski.js` (funkcja `maskaGlowy`).
Marsz i czołganie (`marsz: true`) biorą klatkę z przebytej drogi, reszta z czasu. Czołganie leży na „Walce” w rzędach 1–3,
kolumny 11–12, więc wolnych pól już tam nie ma. W Desancie czołga się ten, kto będzie leżał za osłoną (`czolgaSie`).

`szablony.html` i `manekin.js` rysują szablony oraz postacie domyślne `szturmowiec`, `oficer` i `cywil`. To moduły, więc strona
działa z serwera, nie z dysku. Marsz, postój i upadek szturmowca i oficera pochodzą ze starszych grafik (`assets/desant/*_arkusz.png`),
pozostałe pozy z manekina.
