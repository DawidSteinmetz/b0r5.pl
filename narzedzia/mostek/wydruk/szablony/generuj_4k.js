// Generator szablonów pulpitów ISD na pełny ekran 3840×2160 (uruchom: node narzedzia/mostek/wydruk/szablony/generuj_4k.js).
// Obraz zawsze wyśrodkowany i przycięty do ekranu (jak object-fit: cover), więc na innych proporcjach odpada brzeg:
//   4:3  → zostaje x 480…3360 (cała wysokość),   16:10 → x 192…3648,   21:9 → y 257…1903 (cała szerokość).
// Wszystkie elementy leżą w części wspólnej (STREFA): x 480…3360, y 257…1903. Poza nią tylko tło (obudowa, ściana).
// Warstwy SVG: „tło” (do przemalowania, strefy elementów wycięte), „strefy przezroczyste” (szachownica + magenta)
// i „linie kadrów” (gdzie ekran utnie obraz). Przed eksportem tła warstwy pomocnicze ukryj.
const fs = require('fs');
const path = require('path');

const W = 3840, H = 2160;
const STREFA = { x: 480, y: 257, w: 2880, h: 1646 };
const KADRY = [
  ['16:10', 192, 0, 3456, 2160], ['4:3', 480, 0, 2880, 2160], ['21:9', 0, 257, 3840, 1646],
];

// Układ L1 (Reaktor główny). Środek siatki reaktora = środek ekranu (1920).
// r: ekran, suwak, fader, lampa, klawisz, oslona, przelacznik; geometria strefy przezroczystej w pikselach 4K.
const rect = (x, y, w, h, rx) => ({ t: 'rect', x, y, w, h, rx });
const kolo = (cx, cy, r) => ({ t: 'circle', cx, cy, r });
const L1 = [
  // siatka reaktora: 60×60 okrągłych lampek (każda = żyła rdzenia), kwadrat 980 px
  ['E1', 'ekran', rect(1430, 330, 980, 980, 40), 'rdzeń główny: 60 × 60 okrągłych lampek-żył, świeci tyle, ile Hz, równomiernie'],
  ['SL', 'suwak', rect(1270, 380, 110, 880, 14), 'Hz rdzenia (stopnie natywne)'],
  ['SP', 'suwak', rect(2460, 380, 110, 880, 14), 'wkład paliwa rdzenia'],
  // rozdział mocy: osłony / silniki / broń (każdy maks. 30%, sam jeden 90%; 10% zawsze dla systemów)
  ['F1', 'fader', rect(640, 420, 70, 690, 10), 'rozdział rdzenia: osłony'],
  ['F2', 'fader', rect(820, 420, 70, 690, 10), 'rozdział rdzenia: silniki'],
  ['F3', 'fader', rect(1000, 420, 70, 690, 10), 'rozdział rdzenia: broń'],
  ['A1', 'lampa', kolo(735, 1220, 36), 'ciepło rdzenia: zielona / żółta / czerwona'],
  ['A2', 'lampa', kolo(975, 1220, 36), 'dławienie rdzenia (70% mocy)'],
  // 5 głównych żył po statku × 3 checkpointy
  ...[
    ['lewy generator osłon', 'radar', 'prawy generator osłon'],
    ['lewy silnik', 'środkowy silnik', 'prawy silnik'],
    ['lewe silniki manewrowe', 'desynchronizacja silników manewrowych', 'prawe silniki manewrowe'],
    ['lewa bateria turbolaserów', 'bateria dział jonowych', 'prawa bateria turbolaserów'],
    ['szybkie działka lewej burty', 'szybkie działka dziobowe', 'szybkie działka prawej burty'],
  ].flatMap((wiersz, w) => wiersz.map((opis, k) => [`G${w * 3 + k + 1}`, 'lampa', kolo(2770 + 190 * k, 420 + 170 * w, 40), `żyła ${w + 1} · ${opis}`])),
  // klawiatura funkcji (zamiast ekranu): szeroki AUTO-BALANS Hz i 2 × 4 klawisze
  ['K1', 'klawisz', rect(600, 1400, 1060, 120, 14), 'AUTO-BALANS Hz (osłony i baterie na Hz rdzenia — szybsza regeneracja)'],
  ...['wzmocnij generator mocy', 'wzmocnij reaktor uzbrojenia', 'wyrównaj dystrybucję mocy', 'wyrównaj zasilanie baterii',
    'silniki na reaktor zapasowy', 'systemy na reaktor przedni', 'synchronizacja uzbrojenia z rdzeniem', 'synchronizacja generatora z osłonami']
    .map((opis, i) => [`K${i + 2}`, 'klawisz', rect(600 + 273 * (i % 4), i < 4 ? 1550 : 1700, 240, 120, 12), opis]),
  ['E3', 'ekran', rect(1720, 1400, 660, 420, 30), 'podgląd przegrzania rdzenia: ciepło, progi dławienia, przebieg'],
  ['R1', 'oslona', rect(2480, 1410, 160, 210, 12), 'osłonięty: WZMOCNIJ RDZEŃ'],
  ['R2', 'oslona', rect(2680, 1410, 160, 210, 12), 'osłonięty: awaryjny zrzut ciepła'],
  ['L', 'lampa', kolo(2970, 1470, 36), 'rdzeń gotowy'],
  ['T', 'przelacznik', rect(3110, 1430, 70, 160, 8), 'strojenie: ręczne / AUTO'],
  ['B1', 'klawisz', rect(2480, 1680, 160, 120, 12), 'wyrównaj reaktory'],
  ['B2', 'klawisz', rect(2680, 1680, 160, 120, 12), 'Hz rdzenia: AUTO'],
];

// Układ L3 (Osłony, oba generatory). Ekrany generatorów symetrycznie względem środka (1920 ± 1190), suwaki Hz na zewnątrz.
// Sektory: kolejność od lewej burty do prawej (dół L, góra L, dziób, hangar, rufa, góra P, dół P).
const SEKTORY = [['dol_l', 'dolna lewej burty'], ['gora_l', 'górna lewej burty'], ['dziob', 'dziobowa'], ['hangar', 'hangarów'],
  ['rufa', 'rufowa'], ['gora_p', 'górna prawej burty'], ['dol_p', 'dolna prawej burty']];
const L3 = [
  ['SL', 'suwak', rect(580, 380, 110, 880, 14), 'Hz lewego generatora (stopnie natywne, przestrojenie 12 s)'],
  ['E1', 'ekran', rect(730, 370, 900, 900, 40), 'lewy generator: 60 × 60 okrągłych lampek-żył (świecące / martwe / temperatura)'],
  ['E3', 'ekran', rect(1700, 370, 440, 520, 30), 'kopuła z góry: 7 sektorów, pokrycie granic, wzmocnienia, obciążenie burt'],
  ['A1', 'lampa', kolo(1810, 960, 36), 'obciążenie lewego generatora: zielona / żółta / czerwona (alarm > 90%)'],
  ['A2', 'lampa', kolo(2030, 960, 36), 'obciążenie prawego generatora'],
  ['B1', 'klawisz', rect(1700, 1050, 200, 120, 12), 'lewy generator: AUTO'],
  ['B2', 'klawisz', rect(1940, 1050, 200, 120, 12), 'prawy generator: AUTO'],
  ['L', 'lampa', kolo(1920, 1235, 30), 'Hz generatorów zgodne z rdzeniem'],
  ['E2', 'ekran', rect(2210, 370, 900, 900, 40), 'prawy generator: 60 × 60 okrągłych lampek-żył'],
  ['SP', 'suwak', rect(3150, 380, 110, 880, 14), 'Hz prawego generatora'],
  // płyta dolna: pokrycie granic sektorów, klawiatura wzmocnień, synchronizacje
  ...SEKTORY.map(([, opis], i) => [`F${i + 1}`, 'fader', rect(600 + 130 * i, 1420, 70, 380, 10), `pokrycie granic: osłona ${opis}`]),
  ...[...SEKTORY.map(([, opis]) => `wzmocnij osłonę ${opis}`), 'wyrównaj osłony (oba generatory na AUTO)']
    .map((opis, i) => [`K${i + 1}`, 'klawisz', rect(1560 + 250 * (i % 4), i < 4 ? 1410 : 1545, 220, 115, 12), opis]),
  ['K9', 'klawisz', rect(1560, 1690, 970, 115, 14), 'równaj Hz z reaktorem (oba generatory na Hz rdzenia)'],
  ...['z lewą baterią TL', 'z prawą baterią TL', 'z lewym promieniem ściągającym', 'z prawym promieniem ściągającym',
    'rufa z lewym silnikiem głównym', 'rufa z prawym silnikiem głównym', 'rufa z lewymi manewrowymi', 'rufa z prawymi manewrowymi']
    .map((opis, i) => [`T${i + 1}`, 'przelacznik', rect(2640 + 170 * (i % 4), i < 4 ? 1420 : 1640, 70, 160, 8), `synchronizacja osłon ${opis}`]),
];

// Układ L5 (Silniki): u góry 3 kwadratowe ekrany silników głównych (lewy, środkowy, prawy) z lampkami pod spodem,
// na dole 3 piony przycisków — każdy pod swoim silnikiem (środki pionów: 1100 / 1920 / 2740). Bez suwaków.
const PIONY = [['L', 1100, 'lewy'], ['S', 1920, 'środkowy'], ['P', 2740, 'prawy']];
const L5 = PIONY.flatMap(([z, c, nazwa]) => {
  const lustro = z === 'P';                       // prawy pion odbity: klapka przy prawej krawędzi
  const x = (x0, w) => (lustro ? 2 * c - x0 - w : x0);
  const el = [
    [`E${z}`, 'ekran', rect(c - 310, 380, 620, 620, 34), `silnik ${nazwa}: ciąg bieżący / zadany, maksimum, zasilanie, wzmocnienie`],
    ...(z === 'S' ? ['skręt / łuk (różnica burt)', 'zasilanie silników', 'wzmocnienie środkowego']
      : [`synchronizacja manewrowych ${nazwa === 'lewy' ? 'lewych' : 'prawych'}`, 'zasilanie silników', `wzmocnienie ${nazwa}ego`])
      .map((opis, i) => [`${z}G${i + 1}`, 'lampa', kolo(c - 150 + 150 * i, 1110, 34), opis]),
    // rząd A: ciąg silnika 100 / 75 / 50 / 0 % (prędkość zadana = średni ciąg trzech silników, różnica burt skręca)
    ...[100, 75, 50, 0].map((pr, i) => [`${z}A${i + 1}`, 'klawisz', rect(c - 350 + 180 * i, 1400, 160, 110, 12), `ciąg silnika ${nazwa}ego ${pr}%`]),
  ];
  if (z === 'S') el.push(
    ['SB1', 'klawisz', rect(c - 350, 1540, 220, 110, 12), 'wyrównaj ciąg silników'],
    ['SB2', 'klawisz', rect(c - 110, 1540, 220, 110, 12), 'równaj ciąg z mocą reaktora'],
    ['SB3', 'klawisz', rect(c + 130, 1540, 220, 110, 12), 'wzmocnij wszystkie manewrowe'],
    ['SR', 'oslona', rect(c - 330, 1668, 76, 170, 10), 'osłonięty: wzmocnij środkowy silnik'],
    ['SC', 'czerwony', rect(c - 65, 1690, 130, 130, 14), 'STOP (ciąg trzech silników 0, koniec skrętu)'],
    ['SB4', 'klawisz', rect(c + 130, 1700, 220, 110, 12), 'trzymaj kurs (koniec skrętu)'],
  );
  else el.push(
    [`${z}B1`, 'klawisz', rect(x(c - 350, 220), 1540, 220, 110, 12), `wzmocnij ${nazwa} górny manewrowy`],
    [`${z}B2`, 'klawisz', rect(x(c - 110, 220), 1540, 220, 110, 12), `wzmocnij ${nazwa} dolny manewrowy`],
    [`${z}B3`, 'klawisz', rect(x(c + 130, 220), 1540, 220, 110, 12), `manewrowe ${nazwa === 'lewy' ? 'lewe' : 'prawe'}: prosto (ciąg i dysze 50%)`],
    [`${z}R`, 'oslona', rect(x(c - 330, 76), 1668, 76, 170, 10), `osłonięty: wzmocnij ${nazwa} silnik główny`],
    ...[`sync manewrowe ↔ ${nazwa} główny`, `sync ${nazwa} główny ↔ środkowy`, `sync ${nazwa} główny ↔ osłona rufowa`]
      .map((opis, i) => [`${z}T${i + 1}`, 'przelacznik', rect(x(c - 150 + 180 * i, 70), 1675, 70, 160, 8), opis]),
  );
  return el;
});

// Układ L6 (Nawigacja): w środku duży ekran układu wokół okrętu, po bokach kompas i ekran celu / autopilota,
// suwaki maksymalnego skrętu na zewnątrz (jak Hz generatorów w L3). Na dole fadery manewrowania, klawiatura
// rozkazów autopilota, synchronizacje i ster awaryjny.
const L6 = [
  ['SL', 'suwak', rect(580, 380, 110, 880, 14), 'skręt w lewo — silniki manewrowe (man_skret_l, domyślnie 0)'],
  ['E2', 'ekran', rect(730, 370, 640, 640, 40), 'kompas: kurs, kurs zadany, prędkość i prędkość zadana, skręt'],
  ['A1', 'lampa', kolo(850, 1120, 36), 'kurs osiągnięty'],
  ['A2', 'lampa', kolo(1050, 1120, 36), 'ostrzeżenie o kolizji (ciało albo jednostka na kursie)'],
  ['A3', 'lampa', kolo(1250, 1120, 36), 'w studni grawitacyjnej (skok niemożliwy)'],
  ['E1', 'ekran', rect(1450, 350, 940, 940, 40), 'układ wokół okrętu: planety, trasa autopilota, wektor ruchu, cel, inne jednostki (dotyk — wskaż cel)'],
  ['E3', 'ekran', rect(2470, 370, 640, 640, 40), 'cel i autopilot: lista celów (dotyk), odległość, czas dolotu, kurs ręczny z klawiatury'],
  ...['skala: blisko', 'skala: układ', 'skala: cały układ']
    .map((opis, i) => [`G${i + 1}`, 'klawisz', rect(2470 + 220 * i, 1070, 200, 120, 12), `ekran układu — ${opis}`]),
  ['SP', 'suwak', rect(3150, 380, 110, 880, 14), 'skręt w prawo — silniki manewrowe (man_skret_p, domyślnie 0)'],
  // płyta dolna: manewrowanie (fadery), rozkazy autopilota (klawiatura), synchronizacje i ster awaryjny
  ...[['nav_man_l', 'moc manewrowych lewych'], ['nav_man_p', 'moc manewrowych prawych'], ['katdysz_l', 'kąt dysz lewych'],
    ['katdysz_p', 'kąt dysz prawych'], ['przechyl', 'przechył'], ['trym_poch', 'trym pochylenia'], ['trym_odch', 'trym odchylenia']]
    .map(([k, opis], i) => [`F${i + 1}`, 'fader', rect(600 + 130 * i, 1420, 70, 380, 10), `${opis} (${k})`]),
  ...['kurs na cel', 'wejdź na orbitę celu', 'zatrzymaj (hamuj do zera)', 'trzymaj kurs',
    'zawróć (kurs przeciwny)', 'oznacz punkt na ekranie', 'wyczyść cel', 'wyrównaj nawigację']
    .map((opis, i) => [`K${i + 1}`, 'klawisz', rect(1560 + 250 * (i % 4), i < 4 ? 1410 : 1545, 220, 115, 12), opis]),
  ['K9', 'klawisz', rect(1560, 1690, 970, 115, 14), 'AUTOPILOT DO CELU (lot na fizyce silników, ciąg ustawia komputer)'],
  ...['nawigacja ↔ manewrowe lewe', 'nawigacja ↔ manewrowe prawe', 'nawigacja ↔ sensory', 'nawigacja ↔ grawitacja']
    .map((opis, i) => [`T${i + 1}`, 'przelacznik', rect(2640 + 170 * i, 1420, 70, 160, 8), `synchronizacja: ${opis}`]),
  ['R1', 'oslona', rect(2640, 1640, 76, 170, 10), 'osłonięty: UNIK AWARYJNY (pełny skręt i wzmocnienie manewrowych)'],
  ['SC', 'czerwony', rect(2790, 1660, 130, 130, 14), 'STOP NAWIGACJI (autopilot wył., ciąg 0, koniec skrętu)'],
  ['T5', 'przelacznik', rect(2990, 1640, 70, 160, 8), 'ster: ręczny / autopilot'],
  ['L', 'lampa', kolo(3160, 1720, 36), 'autopilot prowadzi'],
];

// klucz = numer pulpitu od 05|12|16 (konsole L1–L5 obok siebie); nazwy stałych L3/L5/L6 to dawne numery
const UKLADY = { L1: { nazwa: 'Reaktor główny', elementy: L1 }, L2: { nazwa: 'Osłony', elementy: L3 }, L3: { nazwa: 'Silniki', elementy: L5 },
  L4: { nazwa: 'Nawigacja', elementy: L6 } };

const ksztalt = (o, at) => o.t === 'rect'
  ? `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" rx="${o.rx}" ${at}/>`
  : `<circle cx="${o.cx}" cy="${o.cy}" r="${o.r}" ${at}/>`;

// sprawdzenie: każdy element w strefie wspólnej kadrów
for (const [id, u] of Object.entries(UKLADY)) for (const [kod, , o] of u.elementy) {
  const [x0, y0, x1, y1] = o.t === 'rect' ? [o.x, o.y, o.x + o.w, o.y + o.h] : [o.cx - o.r, o.cy - o.r, o.cx + o.r, o.cy + o.r];
  if (x0 < STREFA.x || y0 < STREFA.y || x1 > STREFA.x + STREFA.w || y1 > STREFA.y + STREFA.h) throw new Error(`${id}-${kod} poza strefą wspólną`);
}

for (const [id, u] of Object.entries(UKLADY)) {
  const dziury = u.elementy.map(([, , o]) => '      ' + ksztalt(o, 'fill="#000"')).join('\n');
  const znaczniki = u.elementy.map(([kod, , o]) => '    ' + ksztalt(o, `id="${id}-${kod}" fill="url(#szachownica)" stroke="#ff00ff" stroke-width="5" stroke-dasharray="16 10"`)).join('\n');
  const kadry = KADRY.map(([n, x, y, w, h]) => `    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#00e5ff" stroke-width="4" stroke-dasharray="30 14"/>
    <text x="${x + 20}" y="${y + 60}" fill="#00e5ff" font-family="sans-serif" font-size="44">${n}</text>`).join('\n');
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Szablon pulpitu ${id} (${u.nazwa}), ${W} × ${H}, pełny ekran. Obraz jest zawsze wyśrodkowany i przycinany do ekranu:
     na 4:3 odpada lewy i prawy brzeg (zostaje x 480…3360), na 21:9 górny i dolny (zostaje y 257…1903).
     Elementy leżą tylko w części wspólnej (żółta ramka); poza nią maluj tło, które może zniknąć.
     Warstwa „tło”: obudowa do przemalowania, strefy elementów są w niej wycięte (przezroczyste).
     Warstwy „strefy przezroczyste” i „linie kadrów” są pomocnicze — przed eksportem ukryj/usuń. -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <pattern id="szachownica" width="24" height="24" patternUnits="userSpaceOnUse">
      <rect width="24" height="24" fill="#ffffff"/><rect width="12" height="12" fill="#cccccc"/><rect x="12" y="12" width="12" height="12" fill="#cccccc"/>
    </pattern>
    <linearGradient id="sciana" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1217"/><stop offset="1" stop-color="#161d23"/></linearGradient>
    <mask id="wyciecia" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" fill="#fff"/>
${dziury}
    </mask>
  </defs>
  <g id="tlo" inkscape:groupmode="layer" inkscape:label="tło" mask="url(#wyciecia)">
    <rect width="${W}" height="${H}" fill="url(#sciana)"/>
    <rect x="500" y="270" width="2840" height="1620" rx="40" fill="#1d2328" stroke="#56626b" stroke-width="8"/>
    <rect x="540" y="310" width="2760" height="1020" rx="16" fill="#262d33" stroke="#11181b" stroke-width="6"/>
    <rect x="540" y="1370" width="2760" height="480" rx="16" fill="#262d33" stroke="#11181b" stroke-width="6"/>
  </g>
  <g id="strefy" inkscape:groupmode="layer" inkscape:label="strefy przezroczyste (ukryj przed eksportem)">
${znaczniki}
  </g>
  <g id="kadry" inkscape:groupmode="layer" inkscape:label="linie kadrów (ukryj przed eksportem)">
    <rect x="${STREFA.x}" y="${STREFA.y}" width="${STREFA.w}" height="${STREFA.h}" fill="none" stroke="#ffd23a" stroke-width="6"/>
${kadry}
    <line x1="1920" y1="0" x2="1920" y2="${H}" stroke="#00e5ff" stroke-width="2" opacity=".5"/>
    <line x1="0" y1="1080" x2="${W}" y2="1080" stroke="#00e5ff" stroke-width="2" opacity=".5"/>
  </g>
</svg>
`;
  fs.writeFileSync(path.join(__dirname, `${id}_4k.svg`), svg);
  console.log(`${id}_4k.svg ${u.elementy.length} stref`);
}

// Układ dla gry (strefy w pikselach 4K, opisy) — do podpięcia sceny pełnoekranowej.
fs.writeFileSync(path.join(__dirname, 'uklady_4k.json'), JSON.stringify(Object.fromEntries(Object.entries(UKLADY).map(([id, u]) => [id,
  { nazwa: u.nazwa, W, H, strefa: STREFA, elementy: u.elementy.map(([kod, r, s, opis]) => ({ kod, r, strefa: s, opis })) }])), null, 1));
console.log('uklady_4k.json');
