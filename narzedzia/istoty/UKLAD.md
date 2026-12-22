# Istoty: plansze zwierząt i potworów

Jeden układ dla wszystkich gatunków, taki jak „Podstawowa” postaci: **12 × 9 pól, 4:3, 108 póz**. Wzór ma 1920 × 1440 px, pole 160 px.

| Rząd | Kolumny 1–6 | Kolumny 7–12 |
|---|---|---|
| 1 przód, 2 skos w lewo, 3 lewy profil, 4 skos tyłem, 5 tył | bieg (6 klatek) | sześć póz roli |
| 6 | marsz, przód | marsz, skos w lewo |
| 7 | marsz, lewy profil | marsz, skos tyłem |
| 8 | marsz, tył | trafiona w 5 kierunkach, póza dodatkowa (przód) |
| 9 | upadek w 5 kierunkach, 6: leży (przód) | leży w 4 kierunkach, póza dodatkowa (skos, profil) |

Pozy roli: roślinożerca 3 × nasłuchuje, 3 × pasie się, dodatkowa: taranuje. Wataha: stoi, węszy, warczy, przyczaja się, skacze, gryzie;
dodatkowa: żeruje. Prawa strona to odbicie w kodzie. Numery pól i pozy: `uklad.js`.

- **Rzut:** izometria 2:1, kamera 30°, bez perspektywy, jak meble i Desant.
- **Skala:** duże zwierzę nie mieści się w polu w skali postaci, więc każdy gatunek ma własną: `metr` w `gatunki.js` (px wzoru na metr).
  Gra wyrównuje ją do wzrostu człowieka. Punkt ziemi pod ciałem: x = 80, y = `kotwica` (osobno dla każdego kierunku).
- **Barwa:** skóra ma jedną barwę, gra zmienia ją na barwę gatunku z ziarna. Rogi, kolce, pazury i oczy zostają. Bez różu i fioletu.
- **Pliki:** wzór `assets/misje/istoty/szablony/<rola>.png`, gotowa plansza `assets/misje/istoty/<rola>.webp`.

Wzory rysuje `szablony.html` (serwer „istoty”, port 8797). Nowy czworonóg: wpis w `gatunki.js` (wymiary, łeb, ozdoby); pozy są wspólne w
`czworonog.js`. Istoty o innej budowie dostaną własny szkielet.

## Sześć ról

| Rola | Plik | Wygląd |
|---|---|---|
| roślinożerca | `roslinozerca` | garbaty przeżuwacz z rogami zagiętymi do przodu, uszami jak wiosła i workiem na gardle, którym ostrzega stado |
| wataha | `wataha` | niski, żylasty łowca z klinowatym łbem, rzędem kościanych kolców na grzbiecie i długim ogonem |
| pancerny | `pancerny` | beczkowaty taran na słupowatych nogach: płyty zachodzą na siebie jak dachówki, a zad jest miękki i odsłonięty |
| zasadzka | `zasadzka` | płaski, szeroki drapieżca z fałdami skóry, które zlewają się z ziemią, i dwiema składanymi łapami do chwytania |
| kryształożerca | `krysztalozerca` | sześcionogi grubas z paszczą jak kruszarka; kryształy w grzbiecie świecą, gdy zbiera ładunek |
| władca rejonu | `wladca` | dwa razy wyższy od człowieka, stary, w bliznach, z koroną połamanych rogów i grzbietem porośniętym kamieniem i mchem |

## Polecenie

Załącz wzór, nowy czat, format 4:3. Między gatunkami zmieniają się tylko ANIMAL i wiersze 8–9 listy.

### Roślinożerca (`roslinozerca.png`)

```text
Edit the attached image. Paint over it, do not design a new sheet. The result must line up with the attached image when one is laid on top of the other.

Every clay animal is replaced, in place, by the same realistic living animal:
ANIMAL: an original alien grazing animal, about the size of a large elk. Heavy shoulders with a low fatty hump, strong neck with a loose throat pouch, long muzzle with a dark wide nose, small dark eyes. Two thick dark horns that curve outwards and then hook forwards. Large paddle-shaped ears. A row of small dark horn plates along the spine. Short thick tapering tail. Sturdy legs with dark two-toed hooves. Short coarse hide with wrinkles, dust and a few old scars.
COLOUR: the whole hide is one single warm sand-brown colour, the same on back, belly, legs, neck and head, shaded only by light. No stripes, spots or pale belly. Only horns, spine plates, nose and hooves are dark brown.

For each animal separately: look at the clay animal in that exact spot and paint the real one over it with the same outline, same four legs, same direction, same head position and same size. Replace the smooth clay balls with real muscles, skin folds and bone.

The attached image has 12 columns and 9 rows, 108 animals. Check before you finish:
- Row 1: all 12 seen from the front.
- Row 2: all 12 turned three-quarter to the left, towards the viewer.
- Row 3: all 12 in left profile.
- Row 4: all 12 seen from behind, turned three-quarter to the left.
- Row 5: all 12 seen straight from behind.
- Row 6: columns 1 to 6 from the front, columns 7 to 12 three-quarter left.
- Row 7: columns 1 to 6 in left profile, columns 7 to 12 from behind, three-quarter left.
- Row 8: columns 1 to 6 straight from behind, columns 7 to 12 mixed views, copy each one.
- Row 9: mixed views, copy each one. In columns 6 to 10 the animal lies on its side on the ground.
- Head down at the ground only in rows 1 to 5, columns 10, 11, 12.
In rows 1 to 5 every leg position in columns 1 to 6 is different: copy each one, never repeat an animal. Neighbours that look almost the same are intended. Do not reorder, do not drop a row, do not mirror.

CAMERA: the fixed view of the attached image, 30 degrees above the ground, no perspective. Never turn an animal to a nicer angle.
Every animal has exactly four legs, two horns, two ears and one tail. Same animal, same colour, same light everywhere.
STYLE: realistic pre-rendered 3D game sprite, detailed natural hide, muted colours, soft light from above, crisp edges, readable at small size. Not a cartoon, not clay, not a toy.
CANVAS: same landscape 4:3 proportions as the attached image. Background flat pure magenta #FF00FF, also between the legs and horns. No pink or purple on the animal. No ground, grass, shadows, blood, grid, frames or text.
```
