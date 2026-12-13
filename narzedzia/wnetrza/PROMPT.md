# Wnętrza: polecenia dla generatora obrazów

Rzut i skala są wspólne dla Desantu, postaci i wnętrz:

- izometria 2:1: obrót o 45°, kamera 30° nad ziemią, bez perspektywy (postacie są rysowane z 25°, różnicy nie widać);
- człowiek 1,8 m ma 96 px, więc 1 × 1 m podłogi to romb 83 × 42 px, a metr wysokości 51 px;
- plansza 1536 × 1152 (4:3), pola 192 × 192, środek podstawy mebla w punkcie (96, 148) pola;
- przód mebla patrzy w dół i w lewo, „tył” w górę i w lewo; drugą stronę daje odbicie w kodzie.

Szablony rysuje `szablony.html` z brył w `meble.js`, leżą w `assets/wnetrza/szablony`. Do generatora wrzuca się plik bez dopisku
`-opis`. Cienie na podłodze, blask i migotanie dodaje gra. Na rysunku nie może być różu ani fioletu, bo róż to tło.

## Kasyno i bar (`kasyno.png`)

> Paint over the attached image, do not design a new sheet. It is an isometric sprite sheet of casino and bar furniture: 8 columns × 6 rows, 48 objects. Turn every simple 3D block-out into a finished, richly detailed object of the same shape.
>
> STYLE: Star Wars inspired used-future space opera, a smugglers' casino and cantina on a neon city moon. Worn metal, scratched paint, dark wood, cracked leather, brass trim, small greebles, rivets, vents and cables, glowing displays with abstract light patterns. Realistic pre-rendered 3D game sprite with crisp dark edges, muted film-like colours, readable at small size. Soft light from above.
>
> CAMERA, MOST IMPORTANT: keep exactly the isometric 2:1 view of the template, 45 degrees rotated, camera 30 degrees above the ground, no perspective, all vertical edges vertical. Never turn an object to face the viewer and never show it from a different side.
>
> KEEP EXACTLY AS IN THE TEMPLATE: the canvas proportions 4:3, the grid, the number of objects, and the position, size, proportions, outline and facing direction of every object. Do not move, scale, mirror, add, remove or reorder anything. Do not fill the empty space around small objects. Leave the gaps between objects.
>
> ROWS, left to right:
> 1. Tall slot machine: off, playing, jackpot with coins in the tray, seen from behind. Round-screen slot machine: off, playing, jackpot with coins, seen from behind.
> 2. Wide two-seat racing arcade: off, playing, winning. Round sabacc card table with green felt: empty, then with cards and chips. Roulette table twice, only the ball and wheel position differ. Round holographic chess table with small glowing creatures.
> 3. Bar counter: straight, straight with beer taps and drinks, corner piece, gap with a lifted flap, straight seen from the bartender's side with shelves, the same with taps. Back-bar bottle shelf: dark, then the same shelf lit in warm amber.
> 4. Drinks dispenser, stack of three kegs, cashier window with bars, cashier window from the inside, safe closed, safe open, chip exchange machine, jukebox.
> 5. Bar stool, bar stool with backrest seen from behind, chair from the front, chair from behind, armchair from the front, armchair from behind, sofa from the front, sofa from behind.
> 6. Round table empty, the same with drinks, high table empty, the same with drinks, round floor holoprojector, rope barrier with two brass posts, plant in a pot, waste bin.
>
> CONSISTENCY: versions of the same object (off, playing, jackpot; empty, with drinks; front, behind) must be the same object with the same size, materials and details, only the stated part changes. The straight bar counter pieces must have flat, clean ends so that they can be joined into one long counter.
>
> Screens and signs show only abstract shapes: no letters, no numbers, no logos. No people, no droids.
>
> BACKGROUND: one flat pure magenta #FF00FF, edge to edge, also between chair legs, bars and ropes. No pink or purple anywhere on the objects, no pink glow. No floor, no shadows on the ground, no grid lines, no frames, no text.
>
> Output one complete image with all 48 objects.

## Gdy coś wyjdzie źle (w tym samym czacie)

- Zły kąt: „The view angle changed. Use the isometric angle of the template again: 45 degrees rotated, camera 30 degrees above the ground, no perspective. Paint directly over the template.”
- Inny układ: „The layout changed. Keep every object in the same cell, at the same size and position as in the template.”
- Wersje się różnią: „The versions of the same object must be identical except for the stated change. Fix row [numer].”
- Tło albo cienie: „Make the background one flat pure magenta #FF00FF everywhere, remove all ground shadows and glow around objects.”
