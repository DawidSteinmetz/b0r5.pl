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

## Głowa: jedna osoba, wszystkie pozy

Wzór `assets/postacie/szablony/glowa-wzor.png`, Full HD 1920 × 1080 (16:9): 36 ustawień jednej głowy, 6 × 6. Wystarcza do każdej pozy ciała,
przechył na bok robi gra. W narzędziu plansza „Głowa, jedna osoba”, nazwa np. `glowa_pilot`. Zmieniaj tylko PERSON.

```text
Redraw the attached template. It shows ONE head 36 times, 6 columns × 6 rows, each time from a different camera angle. Replace every grey mannequin head with the same single person.

PERSON: [man, 35, short dark brown hair, light stubble]

The template decides the angle, size and position of every head. Columns 1–5 in rows 1, 3, 4, 5 and 6: front, front three-quarter left, left profile, back three-quarter left, back.
Row 1: head straight. Last one: front, eyes closed.
Row 2: 1 front, mouth open. 2 front three-quarter left, mouth open. 3 left profile, mouth open. 4 front, head slightly bowed, mouth open. 5 front, head slightly bowed, eyes closed. 6 left profile, eyes closed.
Row 3: head bowed, seen from above: hair on top clearly visible, the face still visible below it. Last one: left profile, eyes closed.
Row 4: head bowed much more: mostly the top of the hair, only brows and nose at the bottom edge. Last one: straight down on the crown.
Row 5: head slightly raised, seen from slightly below. Last one: straight from under the chin.
Row 6: head raised much more: underside of the jaw and nostrils visible. Last one: left profile from below, eyes closed.

Same person, same hair, same colours in all 36. Do not turn heads back to a normal eye-level view, do not tilt them sideways, do not add or remove heads.
KEEP EXACTLY: 16:9 landscape canvas, 1920×1080, position, size and angle of every head. Keep the short neck. No shoulders, collar, hat or helmet.
STYLE: realistic pre-rendered 3D game sprite, Star Wars inspired used-future, natural skin, soft light from above, crisp edges.
BACKGROUND: flat pure magenta #FF00FF. No shadows, grid, text or logo.
```
