# Stroje w Gemini: plansza „Podstawowa”

Jedna grafika to jeden strój i 108 póz. Gra tnie go na górę i dół i łączy dowolną górę z dowolnym dołem tej samej płci:
10 strojów męskich daje 100 wyglądów, a z głowami jeszcze więcej.

1. Wgraj do Gemini szablon z `assets/postacie/szablony/`: `podstawowa-mezczyzna.png` albo `podstawowa-kobieta.png`.
   Postać z hełmem albo własną głową: `podstawowa-z-glowa.png` i drugie polecenie.
2. Ustaw format 4:3 i najwyższą rozdzielczość, jeśli Gemini daje wybór. Wklej polecenie z wybranym strojem.
3. Zapisz wynik pod nazwą stroju, np. `pilot.png`. Następny strój rób w nowym czacie, zawsze z czystego szablonu.
4. Otwórz `narzedzia/postacie/index.html`, ustaw płeć i upuść wszystkie pliki naraz. „Zapisz do gry”.

## Polecenie: strój (głowa osobno)

> Edit the attached image. It is a sprite sheet used as a strict pose template: 12 columns × 9 rows, 108 figures. Redraw every grey mannequin as the same character wearing the same outfit:
>
> **OUTFIT: [a male smuggler pilot: worn brown leather jacket over a cream shirt, dark navy trousers with a thin side stripe, wide leather belt with a metal buckle, tall scuffed black boots]**
>
> STYLE: Star Wars inspired used-future space opera. Worn, lived-in fabrics and leather, practical seams, pockets and buckles, small greebled metal details, muted film-like colours. Realistic pre-rendered 3D game sprite, crisp edges, soft light from above, readable at small size. Adult human proportions exactly like the mannequin.
>
> KEEP EXACTLY AS IN THE TEMPLATE: the canvas proportions 4:3, the grid, the number of figures, and the position, size, pose, limb placement and facing direction of every single figure. Every walking frame is different on purpose: copy each leg and arm position, never repeat a frame. Do not mirror, move, add, remove or reorder figures. Keep the stools. Row 9 shows the character crawling flat on the ground in five directions, then crouching and jumping: keep those poses, do not make them stand. Where the mannequin aims a weapon, keep it as a compact black blaster rifle of the same size.
>
> HEADS: every head must stay a flat solid pure green ball #00FF00, same size and place. No face, no hair, no helmet, no hat, no hood.
>
> OUTFIT RULES: identical outfit in all 108 figures. The upper garment and the trousers must have clearly different colours. The belt stays at the same height as in the template. The jacket ends at the belt: no long coat, cape, robe or skirt. No backpack. No pink, purple or bright green anywhere.
>
> BACKGROUND: one flat pure magenta #FF00FF, edge to edge, also between legs and under arms. No shadows, no floor, no grid lines, no frames, no text, no numbers, no logo.
>
> Output one complete image with all 108 figures.

## Polecenie: postać z hełmem albo własną głową

Szablon `podstawowa-z-glowa.png`. To samo polecenie, tylko akapit HEADS zamień na:

> HEADS: every figure has the same head: [a dark grey security helmet with a black visor]. Same size and facing as the mannequin head.

W narzędziu wybierz wtedy Głowa: „własna” i Strój: „cały”.

## Poprawki, gdy coś nie wyjdzie

- Powtarza ten sam krok: `Rows 1–5, columns 1–8 are an 8-frame walk cycle. Redraw them again and copy the exact leg and arm position of every mannequin in the template.`
- Zmienił układ albo liczbę postaci: nowy czat i jeszcze raz czysty szablon. Nie poprawiaj takiej planszy.
- Czołgający się wstali albo leżą nieruchomo: `Redraw row 9, columns 1–10 again: the character crawls flat on the belly, one arm reaching forward and the opposite knee pulled up, alternating between the two frames, exactly as in the template.`
- Dodał twarze: `Replace every head with a flat solid #00FF00 ball, exactly as in the template. Change nothing else.`
- Kwadratowy obraz albo dodatkowy rząd: `The sheet must be 4:3 with exactly 12 columns and 9 rows. Row 3 is the left profile and appears only once. Do not add or repeat rows.`
- Plecak, czapka albo hełm tylko w części klatek: `The outfit must be identical in all 108 figures: no backpack, no hat and no helmet in any frame.`
- Tło z cieniem: `Make the background one flat #FF00FF with no shadows. Change nothing else.`

## Stroje do wklejenia w nawias

Zmieniaj w nich kolory: ten sam krój w trzech kolorach to trzy nowe góry.

**Mężczyźni (`podstawowa-mezczyzna.png`)**

| Plik | Opis |
|---|---|
| `przemytnik` | a male smuggler pilot: worn brown leather jacket over a cream shirt, dark navy trousers with a thin side stripe, wide leather belt with a metal buckle, tall scuffed black boots |
| `mechanik_statku` | a male starship mechanic: oil-stained rust orange work jacket with rolled sleeves and tool loops, charcoal cargo trousers, webbing belt with pouches, heavy grey boots |
| `farmer_pustynny` | a desert moisture farmer: off-white wrapped linen tunic tucked in at the belt, dark brown trousers, leather belt with small pouches, cloth-wrapped brown boots |
| `najemnik` | a male mercenary: dented olive armour vest over a black long-sleeved shirt, sand-beige trousers with knee pads, ammunition belt, black combat boots |
| `doker_portowy` | a spaceport docker: mustard yellow vest with reflective stripes over a grey shirt, dark blue work trousers, wide black belt, steel-toed boots |
| `urzednik_korporacji` | a male corporate clerk: fitted slate grey high-collar jacket with a slanted closure, black trousers, slim belt with a silver buckle, polished black shoes |
| `hazardzista` | a male casino gambler: burgundy satin waistcoat over a white shirt with loose sleeves, black trousers, gold belt buckle, shiny black shoes |
| `lowca_nagrod` | a male bounty hunter: battered teal chest plate over a dark brown padded jacket, light grey trousers with thigh straps, leather belt with gadgets, brown boots |
| `oficer_floty` | a male starship officer: olive grey double-breasted tunic with a rank badge, black breeches, black belt with a silver disc buckle, tall polished black boots |
| `zlomiarz` | a male scavenger: patched faded blue jacket with mismatched sleeves and a scarf tucked in, tan trousers with patches, rope and leather belt, worn brown boots |

**Kobiety (`podstawowa-kobieta.png`)**

| Plik | Opis |
|---|---|
| `pilotka` | a female pilot: short burnt orange flight jacket with a grey collar, dark grey trousers, webbing belt, tall black boots |
| `przemytniczka` | a female smuggler: fitted dark red leather jacket over a white top, sand-beige trousers, low-slung leather belt, tall brown boots |
| `techniczka` | a female starship technician: light grey work jacket with yellow shoulder panels, navy blue trousers with pockets, tool belt, black boots |
| `barmanka_kantyny` | a female cantina bartender: dark teal sleeveless vest over a cream blouse, brown trousers, wide leather belt, low black boots |
| `arystokratka` | a female aristocrat: cream high-collar jacket with gold embroidery, black slim trousers, gold belt, polished dark boots |
| `medyczka` | a female medic: white short jacket with a red shoulder stripe, steel blue trousers, utility belt with small pouches, white and grey boots |
| `handlarka` | a female market trader: ochre wrapped tunic ending at the belt, dark brown trousers, patterned sash belt, sandals with leather wraps |
| `najemniczka` | a female mercenary: black armoured vest over an olive long-sleeved shirt, light grey trousers with knee pads, ammunition belt, black combat boots |
