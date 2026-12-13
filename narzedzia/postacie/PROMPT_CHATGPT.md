# Stroje i głowy w ChatGPT

Strój jest uniwersalny: bez twarzy, włosów i odkrytej skóry. O tym, kim jest NPC, decyduje dopiero głowa z osobnej planszy.
W narzędziu: Głowa „zielona kula”, Strój „osobno góra i dół”. Każda plansza w nowym czacie, z czystego szablonu.

## Strój

Szablon `assets/postacie/szablony/kwadrat-mezczyzna.png` albo `kwadrat-kobieta.png`, obraz kwadratowy 1:1 (12 × 10, profil dwa razy;
narzędzie samo przekłada na 12 × 9). Zmieniaj tylko OUTFIT.

```text
Edit the attached pose template. Dress every grey mannequin in the same outfit. This is a clothing layer for a game: heads are added later, so it must not show any identity.

OUTFIT: [worn rust-brown leather jacket closed at the neck with a low collar, sand-beige trousers, dark leather belt, thin dark brown gloves, tall black boots]

HEADS: keep every head as the same flat pure green #00FF00 ball, same size and position. No face, hair, neck skin, hat, helmet or hood. Nothing overlaps the ball.
NO VISIBLE SKIN: gloves in every figure, long sleeves, closed collar.

KEEP EXACTLY: square 1:1 canvas, 12 columns × 10 rows, 120 figures, and the position, size, pose and facing of every figure, even where rows look the same. Do not add, remove, move or mirror anything. Rifles only in the last three columns of rows 1–6; all other hands are empty. Keep the stools.

Identical outfit in all 120 figures. Top and trousers in clearly different colours, belt always at the same height, jacket ends at the belt. No coat, cape, skirt or backpack.

STYLE: Star Wars inspired used-future, worn fabrics, muted film-like colours, realistic pre-rendered 3D game sprite, crisp edges, soft light from above.
BACKGROUND: flat pure magenta #FF00FF, also between legs and under arms. No shadows, grid, text or logo. No pink, purple or green in the clothes.
```

Do nawiasu:

- `oil-stained orange work jacket closed at the neck, charcoal cargo trousers, tool belt, grey work gloves, heavy grey boots`
- `off-white wrapped linen tunic ending at the belt, dark brown trousers, cloth belt, brown wrapped gloves and boots`
- `olive armour vest over a black high-neck shirt, light grey trousers with knee pads, black gloves and combat boots`
- `slate grey high-collar uniform jacket, black trousers, silver belt buckle, black gloves, polished black boots`
- `teal padded jacket with a high collar, tan trousers, wide leather belt, dark gloves, brown boots`

## Głowy

Szablon `assets/postacie/szablony/hd-glowy.png`, obraz poziomy 16:9 (Full HD). W narzędziu plansza „Głowy”, nazwa `glowy_ludzie`. Rzędy 5–7 noszą kobiety,
pozostałe mężczyźni.

```text
Redraw this exact sheet of heads as realistic human heads. 8 rows = 8 different people; inside a row it is always the same person with the same hair.

Row 1: man, 35, short dark brown hair. Row 2: man, 25, blond hair, stubble. Row 3: man, 40, dark skin, short black hair. Row 4: man, 60, grey hair and beard. Row 5: woman, 30, auburn hair tied back. Row 6: woman, 35, dark skin, black braids. Row 7: woman, 25, blonde bob. Row 8: man, 50, bald, scar on the cheek.

Columns 1–5: front, front three-quarter left, left profile, back three-quarter left (no face visible), straight back. Columns 6–10: exactly the same five views again, with the mouth open in columns 6–8. Column 11: front, eyes closed. Column 12: front, wounded.

KEEP EXACTLY: 16:9 landscape canvas, 1920×1080, 12 columns × 8 rows, 96 heads, and the position, size and angle of every head. Keep the short neck. No shoulders, collar, hat or helmet.
STYLE: realistic pre-rendered 3D game sprite, Star Wars inspired, natural skin, soft light from above, crisp edges.
BACKGROUND: flat pure magenta #FF00FF. No shadows, grid or text.
```

## Głowy do póz (pochylone, uniesione, leżące)

Plansza to 4 osoby po 24 ustawienia głowy, dwa rzędy na osobę. Osiem osób to dwie plansze, każda w nowym czacie, obraz poziomy 16:9 (Full HD).
Dołącz **dwa obrazy w tej kolejności**: `assets/postacie/szablony/hd-glowy-pozy.png` (ustawienie głów) i `glowy-osoby-1.png` (osoby 1–4) albo
`glowy-osoby-2.png` (osoby 5–8). W narzędziu plansza „Głowy do póz, osoby 1–4” albo „5–8”, nazwa `glowy_ludzie`.
Przechyłu na bok się nie rysuje: gra sama obraca głowę do ciała. Bez tych plansz gra obraca zwykłe głowy.

```text
Two images are attached. IMAGE 1 is a pose template: grey mannequin heads, 12 columns × 8 rows, seen from 24 different camera angles. IMAGE 2 shows 4 people, one per row.
Redraw IMAGE 1 with the 4 people from IMAGE 2. Each person fills TWO rows of IMAGE 1: rows 1–2 = person in row 1 of IMAGE 2, rows 3–4 = person in row 2, rows 5–6 = person in row 3, rows 7–8 = person in row 4. Same faces, hair, beards and skin as in IMAGE 2.

IMAGE 1 decides only angle, size and position.
ODD rows, head bowed, looking down, seen from above. Columns 1–5: bowed, hair on top clearly visible, face foreshortened below it: front, front three-quarter left, left profile, back three-quarter left, back. Columns 6–10: the same five directions, bowed much more, mostly the top of the hair, only brows and nose visible at the bottom. Column 11: straight down on the crown, only hair. Column 12: left profile from above, eyes closed.
EVEN rows, head raised, looking up, seen from below. Columns 1–5: slightly raised, underside of the chin visible: the same five directions. Columns 6–10: raised much more, underside of the jaw and nostrils visible. Column 11: front, straight from under the chin. Column 12: left profile from below, eyes closed.

Do not turn the heads back to a normal eye-level view. Do not tilt them sideways. Mouths closed, eyes open except column 12.

KEEP EXACTLY: 16:9 landscape canvas, 1920×1080, 12 columns × 8 rows, 96 heads, and the position, size and camera angle of every head from IMAGE 1. Keep the short neck. No shoulders, collar, hat or helmet.
STYLE: exactly like IMAGE 2, realistic pre-rendered 3D game sprite, soft light from above, crisp edges.
BACKGROUND: flat pure magenta #FF00FF. No shadows, grid or text.
```

Narzędzie przyjmuje też starsze szablony 3:2 (`glowy.png`, `glowy-pozy.png`, 1536 × 1024); format rozpoznaje samo.
