# Obiekty terenu w desancie: 12 kategorii × 12 pozycji

Każda kategoria to jeden arkusz PNG z 12 obiektami (siatka 4 × 3, prawdziwa przezroczystość). Scena wycina obiekty,
zmniejsza je przy wczytaniu do rozmiaru z gry, przebarwia raz na planetę (barwa roślin planety) i losuje na powierzchni
według biomu. Warianty bez nowych grafik: lustro, wielkość ±25%, jasność.

Arkusze kładziemy w `assets/desant/teren/` pod nazwami z tabeli. Wysokość w metrach podana przy każdym obiekcie to
rozmiar w grze (ustawiam ją w kodzie; generator i tak nie trzyma wspólnej skali).

| Nr | Kategoria | Plik |
|---|---|---|
| 1 | Drzewa liściaste | `01_lisciaste.png` |
| 2 | Drzewa iglaste | `02_iglaste.png` |
| 3 | Drzewa owocowe | `03_owocowe.png` |
| 4 | Krzewy | `04_krzewy.png` |
| 5 | Krzewy owocowe | `05_krzewy_owocowe.png` |
| 6 | Bujne trawy | `06_trawy_bujne.png` |
| 7 | Zwykłe trawy | `07_trawy.png` |
| 8 | Drzewa tropikalne | `08_tropikalne.png` |
| 9 | Skały | `09_skaly.png` |
| 10 | Kamienie | `10_kamienie.png` |
| 11 | Rwący potok i wodospad | `11_potok_rwacy.png` |
| 12 | Zwykły potok | `12_potok.png` |

## Wspólny szablon (kategorie 1–10)

Wklej szablon i w miejsce `[KATEGORIA]` oraz `[LISTA]` wstaw nazwę i listę 12 obiektów z rozdziału kategorii.

```text
Game asset sprite sheet: 12 separate objects, category: [KATEGORIA], for the surface of an alien but
Earth-like planet (Star Wars galaxy feel, grounded and realistic, not cartoon).

Layout: a clean grid of 4 columns × 3 rows, one object per cell, numbered left to right, top to bottom.
Every object is fully separated from the others by generous empty space; nothing touches or overlaps,
no object leaves its cell. No loose leaves, petals, seeds or pebbles floating around the objects.

Objects:
[LISTA]

Camera: isometric strategy game view, camera elevation 30°, the same angle for every object, no
perspective distortion. Trees and tall plants may be shown close to side view, like in classic
isometric games; low objects (rocks, grass patches) are clearly seen from above at 30°.
Lighting: soft daylight from the upper left, gentle shading on the right side of every object.
Do NOT paint cast shadows on the ground; the game draws its own shadows.
Each object stands on one ground point: trunks, stems and rock bases end cleanly, with no ground tile,
no soil disc and no grass underneath, unless the object itself is a ground patch.

Style: detailed painted realism like high-quality isometric strategy games, natural colours, crisp
silhouettes, readable when scaled down to about 60 px tall. Same style for all 12 objects.
Background: fully transparent (real alpha channel, PNG), no checkerboard pattern, no white or coloured
background, no text, no numbers, no labels, no frames, no watermark.
```

## 1. Drzewa liściaste

```text
1. large oak-like tree, massive trunk, wide rounded crown (15 m)
2. tall beech-like tree, smooth grey bark, tall oval crown (17 m)
3. medium broadleaf tree, irregular open crown (10 m)
4. birch-like tree, slim white trunk, light airy crown (12 m)
5. weeping willow-like tree, hanging branches (10 m)
6. maple-like tree, dense crown with slightly reddish leaves (11 m)
7. young slender broadleaf tree (5 m)
8. multi-trunk broadleaf tree, three stems from one base (9 m)
9. old gnarled tree, twisted trunk, sparse crown (8 m)
10. tall narrow poplar-like tree, column-shaped crown (18 m)
11. dead tree, bare branches, no leaves (9 m)
12. broken tree stump with moss and a few shoots (1.5 m)
```

## 2. Drzewa iglaste

```text
1. tall spruce, dense dark needles, classic cone (18 m)
2. medium spruce (10 m)
3. small young spruce (4 m)
4. tall pine, bare reddish trunk, crown only at the top (16 m)
5. wind-bent pine, leaning crown (9 m)
6. fir, very regular dense cone, bluish needles (14 m)
7. larch, light yellow-green soft needles (13 m)
8. cypress-like narrow column conifer (12 m)
9. wide old cedar-like conifer, flat layered branches (14 m)
10. dwarf mountain pine, low and spreading (2 m)
11. dead spruce, grey trunk, few dry branches (11 m)
12. conifer stump with fallen cones around the base (1 m)
```

## 3. Drzewa owocowe

```text
1. apple-like tree with red fruit (6 m)
2. pear-like tree with yellow-green fruit, upright crown (7 m)
3. cherry-like tree with dark red fruit (6 m)
4. plum-like tree with purple fruit (5 m)
5. walnut-like tree, big crown, green nuts (12 m)
6. chestnut-like tree with spiky fruit (13 m)
7. fruit tree in full white blossom (6 m)
8. fruit tree in full pink blossom (6 m)
9. old gnarled fruit tree, half dry, a few fruits (5 m)
10. alien fruit tree with large glowing orange fruit (7 m)
11. alien fruit tree with clusters of blue berries hanging from branches (6 m)
12. young fruit tree, thin trunk, a few fruits (3 m)
```

## 4. Krzewy

```text
1. large dense green bush (2.5 m tall, 3 m wide)
2. small round shrub (1 m)
3. hazel-like bush, many thin upright stems (3 m)
4. thorny dark shrub with sharp twigs (1.5 m)
5. juniper-like low spreading evergreen (0.8 m tall, 2 m wide)
6. boxwood-like compact round shrub (1.2 m)
7. dry grey-brown bush, few leaves (1.5 m)
8. flowering shrub with small white flowers (1.5 m)
9. flowering shrub with purple flowers (1.3 m)
10. broad-leaved shrub with big leaves (1.8 m)
11. tall reed-like shrub, long narrow leaves (2.2 m)
12. tangled low shrub with moss on the base (0.7 m)
```

## 5. Krzewy owocowe

```text
1. raspberry-like cane bush with red berries (1.5 m)
2. blackberry-like tangled bush with black berries (1.3 m)
3. blueberry-like low bush with blue berries (0.5 m)
4. currant-like bush with hanging red berry clusters (1.4 m)
5. gooseberry-like bush with green translucent berries (1.2 m)
6. rosehip-like bush with orange-red hips (2 m)
7. elderberry-like bush with dark berry umbels and white flower clusters (3 m)
8. hazelnut-like bush with nuts (3 m)
9. alien bush with glowing yellow pods (1.5 m)
10. alien bush with large purple bulbous fruit (1.2 m)
11. low ground bush with white berries (0.4 m)
12. strawberry-like ground patch with small red fruit (0.3 m tall, 1.5 m wide)
```

## 6. Bujne trawy

```text
1. tall dense grass clump with seed heads (1.5 m)
2. pampas-like grass with large fluffy plumes (2.5 m)
3. reed clump, tall stems with brown tops (2.5 m)
4. cattail-like clump (2 m)
5. tall wild grass with mixed wildflowers (1 m)
6. fern clump, large fronds (1.2 m)
7. giant fern, almost tree-like (2.5 m)
8. tall broad-leaved grass, arching leaves (1.5 m)
9. bamboo-like grass clump, thin canes (4 m)
10. thick sedge tussock (0.8 m)
11. tall flowering plants, yellow flowers on long stems (1.3 m)
12. dense lush ground patch: grass, clover and small flowers (0.3 m tall, 3 m wide)
```

## 7. Zwykłe trawy

```text
1. small grass tuft (0.3 m)
2. medium grass tuft with a few seed heads (0.6 m)
3. wide flat grass patch (0.15 m tall, 2 m wide)
4. dry yellow grass tuft (0.5 m)
5. dry yellow flat patch (0.1 m tall, 2 m wide)
6. clover patch with small white flowers (0.1 m tall, 1.5 m wide)
7. grass patch with small yellow flowers (0.2 m tall, 1.5 m wide)
8. grass patch with small blue flowers (0.2 m tall, 1.5 m wide)
9. thin sparse grass blades, a few stems (0.4 m)
10. moss patch on bare soil (0.05 m tall, 1.5 m wide)
11. grass ring around a small bare spot (0.2 m tall, 2 m wide)
12. trampled grass patch, slightly bent (0.1 m tall, 2 m wide)
```

## 8. Drzewa tropikalne

```text
1. tall coconut-like palm, slightly curved trunk (15 m)
2. short palm, fan-shaped leaves (5 m)
3. leaning beach palm (10 m)
4. date-like palm with fruit clusters (12 m)
5. banana-like plant, huge leaves (5 m)
6. umbrella tree, flat wide crown (12 m)
7. rainforest giant with buttress roots (25 m)
8. strangler-fig-like tree wrapped in vines and roots (14 m)
9. mangrove-like tree on tall stilt roots (8 m)
10. tree fern, slim trunk with a fern crown (6 m)
11. flowering tropical tree with red blossoms (10 m)
12. baobab-like tree, massive bottle trunk, small crown (14 m)
```

## 9. Skały

```text
1. large rounded boulder (3 m)
2. tall standing rock pillar (6 m)
3. flat rock slab rising from the ground at an angle (2 m tall, 5 m wide)
4. cluster of three big boulders (4 m)
5. jagged sharp rock outcrop (5 m)
6. layered sedimentary rock, horizontal strata (3 m)
7. split boulder, cracked in two halves (2.5 m)
8. mossy rock with small plants on top (2.5 m)
9. rock arch, small natural bridge (5 m)
10. dark volcanic rock, porous (3 m)
11. pale granite rock with sparkling crystals (3 m)
12. rocky ledge: low wide rock shelf (1.5 m tall, 6 m wide)
```

## 10. Kamienie

```text
1. single round stone (0.4 m)
2. flat oval stone (0.3 m)
3. group of three small stones (0.3 m)
4. angular broken stone (0.5 m)
5. pile of pebbles (0.2 m tall, 1 m wide)
6. mossy stone (0.5 m)
7. stone half buried in the ground (0.3 m)
8. reddish stone (0.4 m)
9. dark grey stone with white veins (0.5 m)
10. scattered gravel patch (0.1 m tall, 1.5 m wide)
11. small stone cairn, stacked by someone (0.8 m)
12. large single stone, knee-high (0.8 m)
```

## 11 i 12. Potoki: osobny szablon (kafelki do łączenia)

Potok nie jest pojedynczym obiektem, tylko kafelkami układanymi wzdłuż koryta. Kafelek to romb gruntu 8 × 8 m
w rzucie 2:1. Woda wchodzi i wychodzi zawsze dokładnie w połowie krawędzi rombu i ma na krawędzi zawsze tę samą
szerokość, więc kafelki łączą się w dowolnej kolejności.

```text
Game asset sprite sheet: 12 separate isometric terrain TILES for a [KATEGORIA], for the surface of an
alien but Earth-like planet (Star Wars galaxy feel, grounded and realistic).

Every tile is one diamond-shaped piece of ground in a 2:1 isometric projection (diamond twice as wide as
tall), all tiles exactly the same size, laid out in a grid of 4 columns × 3 rows with generous empty space
between them; tiles do not touch. Each tile shows grass and soil banks with the water channel.
CRITICAL for tiling: wherever water crosses the edge of a diamond, it crosses at the EXACT MIDPOINT of that
edge, and the channel is EXACTLY 1/3 of the edge length wide at that point, on every tile. Banks at the
edges are flat and plain so tiles join seamlessly. The four diamond edges are called NE, SE, SW, NW.

Tiles:
[LISTA]

Lighting: soft daylight from the upper left. No cast shadows outside the tile.
Style: detailed painted realism like high-quality isometric strategy games, clear moving water with
foam where it is fast. Same style and colours on all 12 tiles.
Background: fully transparent outside the diamonds (real alpha channel, PNG), no checkerboard, no text,
no numbers, no labels, no frames, no watermark.
```

### 11. Rwący potok (w tym wodospad), `[KATEGORIA]` = fast mountain stream with waterfalls

```text
1. straight fast stream, from NE edge to SW edge, white foam, rocks in the water
2. straight fast stream, from NW edge to SE edge, white foam, rocks in the water
3. bend: NE edge to SE edge
4. bend: SE edge to SW edge
5. bend: SW edge to NW edge
6. bend: NW edge to NE edge
7. rapids: NE to SW, many boulders and strong foam
8. rapids: NW to SE, many boulders and strong foam
9. small waterfall: water enters at NE edge, drops 2 m over a rock step, leaves at SW edge (lower ground)
10. small waterfall: enters at NW edge, drops 2 m, leaves at SE edge (lower ground)
11. tall waterfall from a cliff: water enters at NE edge on top of a 6 m rock wall, falls into a foaming pool, leaves at SW edge
12. spring: water emerges from rocks in the middle of the tile and flows out at the SW edge
```

### 12. Zwykły potok, `[KATEGORIA]` = calm small lowland stream

```text
1. straight calm stream, from NE edge to SW edge
2. straight calm stream, from NW edge to SE edge
3. bend: NE edge to SE edge
4. bend: SE edge to SW edge
5. bend: SW edge to NW edge
6. bend: NW edge to NE edge
7. shallow ford with flat stones: NE to SW, clearly walkable
8. shallow ford with flat stones: NW to SE, clearly walkable
9. junction: two streams from NE and NW edges join and leave at SW edge
10. source: small muddy spring with reeds in the middle of the tile, flows out at SW edge
11. small pond widening in the middle, water enters at NE edge and leaves at SW edge
12. mouth: stream from NE edge widens and fades into a flat wet delta at the SW edge
```

## Biomy: co gdzie rośnie

Liczby to numery kategorii. Pogrubione dominują, zwykłe rosną rzadziej, w nawiasie wyjątki. Pustynia i śnieg nie
mają własnych kategorii: używają przebarwionych suchych i ośnieżonych wariantów z kategorii wymienionych.

| Biom | Kategorie |
|---|---|
| las umiarkowany | **1, 2, 4, 6, 7**, 3, 5, 10 |
| łąka / step | **7**, 4, 5, 6, 3, 1, 10 (pojedyncze drzewa) |
| ciepły las, tropik | **8, 6**, 4, 5, 3, 7 |
| bagno | **6** (trzciny, pałki, turzyce), 1 (wierzby, martwe drzewa), 4 |
| plaża | **10**, 8 (palmy plażowe), 7 (suche kępy) |
| skały, góry | **9, 10**, 2 (kosodrzewina, wygięte sosny), 7 |
| śnieg | **9, 10**, 2 (ośnieżone świerki) |
| pustynia (łąka przy suchym presecie) | **10**, 9, 4 (suche krzewy), 7 (sucha trawa) |
| potoki | 12 na rzekach w dolinach i na nizinach; 11 tam, gdzie spadek koryta jest duży (górny bieg, przy skałach), wodospady przy uskokach |
