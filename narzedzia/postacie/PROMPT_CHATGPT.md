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

## Głowy, osiem osób naraz (starszy układ)

Szablon `assets/postacie/szablony/glowy.png`, obraz poziomy 3:2. W narzędziu plansza „Głowy”, nazwa `glowy_ludzie`. Rzędy 5–7 noszą kobiety,
pozostałe mężczyźni.

```text
Redraw this exact sheet of heads as realistic human heads. 8 rows = 8 different people; inside a row it is always the same person with the same hair.

Row 1: man, 35, short dark brown hair. Row 2: man, 25, blond hair, stubble. Row 3: man, 40, dark skin, short black hair. Row 4: man, 60, grey hair and beard. Row 5: woman, 30, auburn hair tied back. Row 6: woman, 35, dark skin, black braids. Row 7: woman, 25, blonde bob. Row 8: man, 50, bald, scar on the cheek.

Columns 1–5: front, front three-quarter left, left profile, back three-quarter left (no face visible), straight back. Columns 6–10: exactly the same five views again, with the mouth open in columns 6–8. Column 11: front, eyes closed. Column 12: front, wounded.

KEEP EXACTLY: 3:2 canvas, 12 columns × 8 rows, 96 heads, and the position, size and angle of every head. Keep the short neck. No shoulders, collar, hat or helmet.
STYLE: realistic pre-rendered 3D game sprite, Star Wars inspired, natural skin, soft light from above, crisp edges.
BACKGROUND: flat pure magenta #FF00FF. No shadows, grid or text.
```

## Głowa: jedna osoba, 12 × 9, każda poza ma swoją

Wzór `assets/postacie/szablony/glowa-wzor.png`, 1920 × 1440 (4:3): 108 głów jednej osoby. Układ ten sam co na planszy „Podstawowa”: głowa
z rzędu 3, kolumny 5 należy do ciała z rzędu 3, kolumny 5 i ma jego kąt, przechył i szyję biegnącą do barków. Jedna taka plansza pasuje
do każdego stroju. W narzędziu plansza „Głowa, jedna osoba”, nazwa np. `glowa_pilot`, płeć. Zmieniaj tylko PERSON.

```text
Edit the attached image. Paint over it, do not design a new sheet. The result must line up with the attached image when one is laid on top of the other.

Every mannequin head is replaced, in place, by the head of this person:
PERSON: [man, about 35, short dark brown hair, light stubble, small scar on the left eyebrow]

For each head separately: look at the mannequin head in that exact spot and paint the person with the same outline, same direction of the nose, same tilt, same amount of visible hair and face. Black cap becomes hair. Light area becomes the face. Blue stub becomes the bare neck, same direction and length. Mouth and eyes open or closed as in the mannequin.

The attached image has 12 columns and 9 rows, 108 heads. Check before you finish:
- Row 1: all 12 heads seen from the front.
- Row 2: all 12 heads turned three-quarter to the left.
- Row 3: all 12 heads in left profile.
- Row 4: all 12 heads seen from behind, turned slightly left: mostly hair, only the edge of the cheek, no eyes, nose or mouth.
- Row 5: all 12 heads seen straight from behind.
- Rows 6, 7, 8, 9: mixed views, copy each one from the attached image.
- Seen from behind, no face at all: row 6 columns 5, 6, 11, 12; row 7 columns 5, 6, 11, 12; row 8 column 3; row 9 columns 9, 10.
- Seen from the front: row 8 columns 1, 4, 5, 6.
- Mouth clearly open: row 6 columns 2, 4; row 7 columns 2, 4; row 8 column 5.
The view changes from row to row, not from column to column. Neighbouring heads that look almost the same are intended: keep them almost the same. Do not invent other views, do not reorder, do not drop a row.

Same person, hair, skin and light everywhere. No shoulders, clothes, hat or helmet.
STYLE: realistic pre-rendered 3D game sprite, soft light from above, crisp edges.
CANVAS: same landscape 4:3 proportions as the attached image. Background flat pure magenta #FF00FF, no shadows, grid or text.
```

Opisy póz (leży, kuca, klatki marszu) celowo pominięte: ChatGPT układał z nich własną planszę zamiast przerysować wzór.
