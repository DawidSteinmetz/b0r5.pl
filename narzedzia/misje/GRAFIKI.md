# Grafiki do wypraw

Gotowy obraz trafia do `assets/misje/`, gra bierze go sama. Dopóki pliku nie ma, w jego miejscu stoi tymczasowa bryła z kodu.

## 1. Statek kuriera: `assets/misje/statek_kuriera.webp`

Typ: **G9 Rigger** (Corellian Engineering Corporation), ten sam co *Twilight* z Wojen Klonów:
https://starwars.fandom.com/wiki/Twilight. 34,1 m długości, hipernapęd klasy 3, ładownia 70 t, mała izba medyczna, 2 osoby załogi
i 6 pasażerów. Kurier ma własny egzemplarz, nie *Twilight*.

Do polecenia dołącz dwa obrazy: zdjęcie *Twilight* z przodu ze strony wyżej (kształt) i `assets/desant/sentinel.png` (styl i kąt kamery).

```
Create a single realistic game asset: an old, worn smuggler's light freighter parked on landing gear, matching the attached
reference ship in shape and the attached shuttle picture in rendering style, level of detail and camera angle.

SHAPE (asymmetrical, keep it exactly): a chunky angular hull, cream-white weathered armour on the lower half, dark blue-grey
plating on the upper half that tapers towards a flat roof. Wide dark cockpit window band on the front. On the ship's right side
(left side of the picture) one long thin boom sticks out sideways, with a small vertical gun pod on its end. On the ship's left side
(right side of the picture) one large round cylindrical engine. A small gun turret fin on the roof. The big lower fin is FOLDED away,
because the ship is landed: it stands on four short, sturdy landing legs with flat feet, all touching the same level ground.
A boarding ramp under the hull is lowered, with warm light inside.

CONDITION: decades of hard use. Chipped paint, scratches, rust-brown patched panels, oil streaks, soot around the engine, mismatched
replacement plates, small pipes, hatches, rivets and vents. Believable real-world materials, not a toy, not low-poly, not a clean 3D render.

CAMERA: three-quarter isometric view from above, about 30 degrees down, nose pointing to the lower left towards the viewer.
Almost no perspective distortion. The whole ship is visible, centred, filling about 85% of the width, nothing cropped.

LIGHT: soft daylight from the upper left, clear shading under the hull. No cast shadow on the ground.

BACKGROUND: fully transparent. If that is impossible, one flat pure magenta (#FF00FF) with no gradient and no ground.
No text, no logos, no people, no frame. Landscape format, 1536 x 1024 or larger.
```

Sprawdzić przed przysłaniem: nogi stoją na jednym poziomie, wysięgnik jest tylko jeden i cały w kadrze, tło jest czyste.
**Przyjęty 13|12|16** (obraz autora, źródło: `zrodla/statek_kuriera.webp`). Tło wycięte, 1000 × 560 px. Statek na obrazie nie ma
podpór, więc w grze wisi nisko na repulsorach. Skalę i punkt postoju ustawia `STATEK` w `js/rdzen/misje/misja.js`.

## 2. Następne w kolejce

- Stworzenia: dziś rysuje je kod. Plansza w stylu postaci (pięć kierunków: marsz, atak, śmierć).
- Kryształy w sześciu kolorach: jeden rysunek skupiska, kolor nadaje kod.
