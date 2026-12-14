# Grafiki do wypraw

Gotowy obraz trafia do `assets/misje/`, gra bierze go sama. Dopóki pliku nie ma, w jego miejscu stoi tymczasowa bryła z kodu.

## 1. Statek kuriera: `assets/misje/statek_kuriera.webp`

Na planecie statek jest teraz modelem 3D (`js/rdzen/misje/statek3d.js`); ten obraz zostaje w oknie kuriera.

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

## 2. Ładownia statku: `assets/misje/ladownia.webp`

Scena otwarcia i baza między wyprawami (PROJEKT.md, rozdz. 15). Rzut jak na mapie: izometria 2:1, człowiek ma tu 192 px.
Szablon: `assets/misje/szablony/ladownia.png` (1920 × 1080). Tak ma wyglądać całość z ludźmi: `ladownia-podglad.png` (lot)
i `ladownia-podglad-po.png` (po lądowaniu); podglądów **nie** wrzucać do generatora. Kto co robi:

- obraz ładowni: ściany, podłoga, puste szafki, stoły warsztatowy (bliżej rogu) i badawczy z ambulatorium, koja, gródź kokpitu, stojak na magazynki;
- osobno, z planszy części: fotele, pałąki, rampa, broń i sprzęt na szafkach, bo w grze się ruszają, znikają i zmieniają właściciela;
- gra dodaje: czerwone światło lotu, planetę za oknami, drżenie, cienie ludzi.

```
Paint over the attached image, do not design a new room. It is an isometric cutaway of the cargo hold of an old smuggler's light
freighter, used as the base of a twelve-person expedition. Turn the simple 3D block-out into a finished, richly detailed,
realistically painted game background.

CAMERA, MOST IMPORTANT: keep exactly the isometric 2:1 view of the template, 45 degrees rotated, camera 30 degrees above the ground,
no perspective. All vertical edges stay vertical, all floor lines stay parallel.

KEEP EXACTLY AS IN THE TEMPLATE: the canvas 16:9, the outline of the room, and the position, size and shape of every object: two back
walls, floor edge, three weapon cabinets, three round portholes, the small charging rack under the middle porthole, the closed double
door, two workbenches, the medical bunk, two long dark floor plates, the striped ramp threshold with two posts. Do not move, add or
remove anything. The two near walls stay cut away.

KEEP EMPTY: the weapon cabinets hold only bare rails and pegs, no weapons. The two long floor plates are empty seat mounts with bolts
and rails, no seats. No people, no droids, no crates on the floor.

OBJECTS: the workbench near the corner is for repairs: vise, lamp, red toolbox, rubber mat, tools on the board. The other workbench is for
research and first aid: screen with abstract lines, round scanner, small vials, white medical box with an amber cross. The charging rack
has six empty slots with small amber lights.

STYLE: Star Wars inspired used-future space opera. Cream-white and blue-grey worn metal, chipped paint, rust, oil stains, rivets, cables,
pipes, vents, mismatched repair plates, worn tread plate on the floor. Believable real materials, muted film-like colours, crisp edges,
not a toy, not low-poly, not a clean 3D render.

LIGHT: soft neutral light from above, a little warm light from the lamps over the benches and cabinets. No coloured light, no strong
shadows, no glow outside the objects: the game adds lighting later.

BACKGROUND: one flat pure magenta #FF00FF around the room AND inside the three round portholes. No pink or purple anywhere else.
No text, no letters, no logos, no frame. Output 1920 x 1080 or larger, 16:9.
```

## 3. Części ładowni: `assets/misje/ladownia-czesci.webp`

Szablon: `assets/misje/szablony/ladownia-czesci.png` (1536 × 1024). Pola 256 × 256, spis w `wnetrze/uklad.js`. Ta sama broń i sprzęt
posłużą potem za ikony plecaka.

```
Paint over the attached image, do not design a new sheet. It is an isometric sprite sheet of seats, weapons and expedition gear.
Turn every simple 3D block-out into a finished, realistic, richly detailed object of the same shape.

CAMERA, MOST IMPORTANT: keep exactly the isometric 2:1 view of the template, 45 degrees rotated, camera 30 degrees above, no perspective.
Never turn an object.

KEEP EXACTLY AS IN THE TEMPLATE: the canvas 3:2 and the number, position, size, outline and direction of every object. Do not move, scale,
mirror, add or remove anything. Leave the empty space between objects empty.

OBJECTS, left to right:
Row 1: spaceship jump seat with cracked brown leather, front view, without a safety bar; only the yellow padded over-shoulder safety bar,
lowered; only the same safety bar, raised; the same seat from behind with the bar lowered; the same seat from behind with the bar raised;
supply crate.
Row 2: heavy dark blaster pistol with scope; compact light-grey pistol with olive grip; blaster carbine with scope and folding stock;
vibroknife; electrobinoculars; hand scanner with antenna.
Row 3: handheld crystal extractor, yellow body with three prongs; foldable solar charger, two panels open; white medical kit with an amber
cross; canvas backpack with a bedroll.
Row 4: pistol power pack; rifle power pack; datapad.
Lower right, large: lowered boarding ramp with tread plate, cross ribs and yellow-black edges.

CONSISTENCY: all seats are the same seat, all safety bars are the same bar. The two bars standing alone must fit the first seat exactly,
so do not change their position or size.

STYLE: Star Wars inspired used-future, every item from a different maker and owner: scratches, worn paint, tape, repaired parts. Believable
metal, leather, canvas and rubber, muted film-like colours, crisp edges, soft light from above. Not a toy, not low-poly.

BACKGROUND: one flat pure magenta #FF00FF, also between bars, straps and prongs. No pink or purple on objects. No shadows on the ground,
no glow, no text, no letters, no logos, no grid lines, no people.
```

Gdy generator zmieni układ, w tym samym czacie: „The layout changed. Paint directly over the template: every object in the same place, at the
same size and angle.” Szablony i podglądy rysuje `wnetrze/zapisz.sh`; gotowe obrazy sprawdza się przez `wnetrze/podglad.html?tlo=…&czesci=…`.

## 4. Okno ekwipunku i pulpit

Przyjęte obrazy autora: `zrodla/ui_*.webp`. Na części dla gry dzieli je `ui/ramki.html` (wycina szachownicę i wpisane teksty). Ramek nie trzeba
poprawiać: przezroczystość otworów ustawia `--tlo` w `css/misja.css`. Obraz 1 to projekt okna z kamizelką, 2 ramka z szachownicą, 3 sam pulpit, 4 telefon.

### 4a. Sylwetka kobiety: `assets/misje/ui/postac_k.webp`, do obrazu 1

```
Use the attached inventory screen only as a style reference. Paint ONLY the central hologram panel with the standing figure, and replace the man
with an adult woman.

FIGURE: full body, front view, standing straight, arms slightly away from the body, open hands, feet apart exactly like the man in the reference.
Natural athletic build, short or tied-back hair inside the head outline, plain smooth mannequin surface without clothes details, no face features,
no anatomical details. Neutral and technical, like a medical scan.

KEEP FROM THE REFERENCE: thin bright cyan outline with soft glow, very dark teal see-through body, faint horizontal scan lines, the round hologram
platform with rings under the feet, the same dark teal background behind the figure. The head almost touches the top, the platform is at the bottom.

CANVAS: portrait, proportions 290 x 640 (or 9:20), figure centred, at least 900 px high. The background fills the whole image to the edges.
No frame, no item boxes, no icons, no text, no checkerboard, no transparency.
```

### 4b. Ikony rzeczy: `assets/misje/rzeczy.webp`, styl kamizelki z obrazu 1

```
Use the attached inventory screen only as a style reference: paint items as realistically as the armour vest in the upper left corner.
Make a new item sheet: 4 columns x 4 rows, 16 equal square cells, one item per cell, centred, filling about 80% of its cell, nothing crossing
into another cell.

ROW 1: heavy dark blaster pistol with a small scope; compact light-grey blaster pistol with an olive grip; long blaster carbine with a scope and
folding stock; vibroknife with a worn metal blade.
ROW 2: electrobinoculars; hand scanner with a small screen and antenna; handheld crystal extractor, yellow body with three prongs; foldable solar
charger with two open panels.
ROW 3: power pack for the heavy pistol; smaller power pack for the compact pistol; long power pack for the carbine; white medical kit with an
amber cross.
ROW 4: rolled dark striped predator hide; folded light-brown grazing animal hide; pale curved bone plate; heavy canvas and leather jacket with
padded chest.

VIEW: side view for weapons, all muzzles pointing right; three-quarter front view for everything else.
STYLE: Star Wars inspired used future, scratched metal, worn paint, leather, canvas, believable materials, crisp edges, must stay readable at
56 pixels. Soft light from the upper left with a faint cool rim light. Own designs, no copies of film props.
BACKGROUND: one flat pure magenta #FF00FF in every cell, also inside holes and between prongs. No pink or purple on the items. No shadows on the
background, no glow, no checkerboard, no grid lines, no text, no numbers, no logos. Square canvas, 2048 x 2048.
```

### 4c. Części ubioru: `assets/misje/ubior.webp`, styl kamizelki z obrazu 1

Miejsca w oknie już są. Części zaczną działać, gdy ustalimy, co dają.

```
Use the attached inventory screen only as a style reference: paint every piece as realistically as the armour vest in the upper left corner.
Make a new sheet of wearable armour parts from one matching set: 5 columns x 2 rows, 10 equal square cells, one piece or one pair per cell,
centred, filling about 80% of its cell, nothing crossing into another cell. Empty clothing, no person, no mannequin.

ROW 1: helmet with a visor band; armour vest over a dark short-sleeve shirt; reinforced field trousers; pair of high boots; pair of knee pads.
ROW 2: pair of shoulder pads; one upper-arm guard; one forearm guard; pair of thigh plates on a belt; pair of shin guards.

VIEW: straight front view, left and right pieces of a pair side by side.
STYLE: Star Wars inspired used future, sand-beige plates over dark blue-grey fabric, brown leather straps, scratches and dust, believable
materials, crisp edges, must stay readable at 48 pixels. Soft light from the upper left. Own designs, no stormtrooper or Mandalorian shapes.
BACKGROUND: one flat pure magenta #FF00FF in every cell, also inside openings. No pink or purple on the items. No shadows on the background,
no glow, no checkerboard, no grid lines, no text, no logos. Canvas 5:2, at least 2560 x 1024.
```

## 5. Następne w kolejce

- Stworzenia: dziś rysuje je kod. Plansza w stylu postaci (pięć kierunków: marsz, atak, śmierć).
- Kryształy w sześciu kolorach: jeden rysunek skupiska, kolor nadaje kod.
