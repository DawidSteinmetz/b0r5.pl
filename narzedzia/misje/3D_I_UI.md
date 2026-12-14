# Wyprawy: 3D i nowe UI (plan, stan na 14|12|16)

## Zasada

Kamera, sterowanie, walka i zapis zostają bez zmian. 3D dotyczy tylko rysowania: teren, światło, cienie, woda i głębia. Statek, rośliny, stworzenia i postacie pozostają malowanymi obrazami, które stoją w tej przestrzeni i biorą z niej światło. Nie ma brył z kodu ani zewnętrznych bibliotek.

## Co już działa: `js/rdzen/misje/scena3d.js`

Włącza się przez `&3d=1` w adresie wyprawy, na przykład `narzedzia/planety/prototyp/index.html?misja=1&3d=1`. Bez tego wszystko rysuje się jak dotąd. Desant i konsola tego pliku nie ładują.

- Teren jako siatka z tych samych wysokości, po których chodzi postać, z fakturą liczoną na karcie.
- Słońce zależne od pory dnia (kierunek, barwa, zmierzch), nocą księżyc i światła: postać, statek, odkryte kryształy.
- Cienie od drzew, statku, postaci i samego terenu.
- Kępy trawy w barwie gruntu, poruszane wiatrem, koło 5 na komórkę 2 × 2 m.
- Przejrzysta woda z dnem, falami, pianą przy brzegu i odblaskiem.
- Korona drzewa przejaśnia się wokół postaci, nie znika cała.

Koszt klatki na Radeonie 780M przy 1600 × 900: samo 3D 7,8 ms, cała klatka 12–13 ms (z wymuszonym dokończeniem pracy karty). Wersja 2D: 16,6 ms. Płynności w prawdziwej grze nie zmierzono, bo panel przeglądarki był schowany i pracował z prędkością 1 klatki na sekundę.

### Znane braki próby

- Cień postaci zaczyna się kawałek od stóp. Zastępczo jest tam miękka plama.
- Pas horyzontu jest nadal rysowany w 2D i w nocy zostaje jasny.
- Stworzenia rysowane kodem są za jasne i widać ich pasy. Czekają na malowane plansze.
- Obóz przy wraku, szczyt, wrak, budynki i latarnie nie są jeszcze rysowane w 3D. Planety-miasta zostają w 2D.
- Woda sprawdzona tylko na wąskim strumieniu. Nie sprawdzono śniegu, pustyni, lawy ani telefonu.

## Etapy 3D

1. **Domknięcie sceny**: braki z listy wyżej, wszystkie rodzaje planet, powrót do 2D przy utracie karty, próba na telefonie. Potem 3D staje się domyślne w wyprawach.
2. **Horyzont**: niebo, chmury i dalekie góry w tym samym świetle co scena, bez jasnej linii odcięcia.
3. **Pogoda i nastrój**: mgła w dolinach, deszcz, pył, świetliki, błysk strzału oświetlający trawę, iskry i dym.
4. **Postacie z bliska**: płynna postać z `js/rdzen/plynne.js` i głowy 3D w tym samym świetle co teren.
5. **Głębia malowanych obrazów**: druga, szara plansza (mapa wypukłości) dla statku i stworzeń, żeby światło szło po kadłubie. Technika jak w `narzedzia/postacie/glowa3d.js`.
6. **Wnętrze statku** po obrazach ładowni (PROJEKT.md, rozdz. 15).

Połączenie z `misje/` (PRZEKAZANIE.md) warto zrobić po etapie 1, żeby nie przenosić rysowania dwa razy.

## UI: zrobione na obrazach autora (14|12|16)

Wzór: obrazy autora w `zrodla/ui_*.webp`, części w `assets/misje/ui`, układ w `css/misja.css` i `panel.js`. Szkic `ui/szkic.html` zostaje jako pierwsza wersja układu.
Nowy układ do oceny autora: `ui/schemat.html` i `ui/schemat_ekrany.js`, jedenaście ekranów na komputer (3840 × 2160, strefa pulpitów ISD) i telefon (2160 × 4680), podgląd w `ui/schematy/arkusz.png` i `arkusz_telefon.png`. Gra jeszcze go nie używa.

- Pulpit: twarz, zdrowie, oddech, trzy bronie, skaner, lornetka, medpakiet, mapa, ekwipunek, broń w ręku i magazynek (kliknięcie go wymienia).
- Przy otwartym oknie przyciski pulpitu pokazują kartę rzeczy. Wybrany kryształ albo magazynek podświetla miejsca, do których pasuje.
- Dziesięć miejsc na ubiór. Działa tylko „Ubranie góra” (ciężkie ubranie z dwoma wzmocnieniami). Reszta czeka na zasady części pancerza.
- Czeka na obrazy: sylwetka kobiety, ikony rzeczy, części ubioru (GRAFIKI.md 4).
- Pas horyzontu zostaje na razie w dawnym wyglądzie.

## Decyzje autora

1. Co dają części pancerza i skąd się biorą.
2. Kamera stała, pod obecnym kątem (zalecane). Obrót wymagałby namalowania statku, drzew i stworzeń z wielu stron.
3. Bliższy widok na start, o około 35% (zalecane). Postać ma dziś 36 px i ginie w scenie.

## Jedenaście ekranów w grze (14|12|16)

Schematy autora (`ui/schematy/`) są w grze, na komputer i telefon (pion i poziom). Kod: `js/rdzen/misje/ekrany.js` (kurier, warsztat, załoga, rozwój,
orbita, śmierć oraz panele terenu, holomapy, lornetki i lotu), `panel.js` (ekwipunek), `css/misja.css` (układ). `MISJA.stan.ekran` mówi, co pokazuje okno.

- Komputer: okno 1440 × 683 i pulpit 1440 × 130, czyli połowa strefy wspólnej schematu, skalowane razem zmienną `--s`. Telefon: `body.waski`, jedna kolumna;
  w poziomie osobny układ na końcu pliku CSS.
- Skupiska widoczne z orbity liczą się z ziarna (`skupiska()`), więc po lądowaniu złoża naprawdę tam są. „Ląduj tutaj” używa tego samego zdarzenia `lot`.
- Dorobek na ekranie śmierci (dni, zabite, kryształy, droga) trzyma przeglądarka, nie serwer.
- Próba z eskortą: `?misja=1&eskorta=1`.
- Nie ma jeszcze zasad, więc i przycisków: nauka z praktyki, sztuczki, prace warsztatowe na czas, części pancerza, uzupełnianie załogi u kuriera. Kursu na
  cywilizowaną planetę też nie ma: tekst mówi tylko, że ustala go prowadzący.
