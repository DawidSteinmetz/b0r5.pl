// Szablon proporcji wrót hangaru na pełny ekran 3840×2160 (uruchom: node narzedzia/widoki/hangar/generuj_hangar_4k.js).
// Te same zasady co szablony pulpitów ISD (narzedzia/mostek/wydruk/szablony/generuj_4k.js): obraz zawsze wyśrodkowany
// i przycięty do ekranu (jak object-fit: cover), więc na innych proporcjach odpada brzeg:
//   4:3  → zostaje x 480…3360 (cała wysokość),   16:10 → x 192…3648,   21:9 → y 257…1903 (cała szerokość).
// Wrota zajmują całą strefę wspólną (żółta ramka), margines to wnętrze hangaru widziane frontalnie, bez perspektywy:
// ściana wokół wrót, strop z lampami, posadzka. Za otworem gra rysuje widok (np. pionowe miasto Nar Shaddaa).
// Skrzydła wrót są osobnym obrazem: zamknięte stykają się na środku, otwierając się, chowają się za ścianę.
const fs = require('fs');
const path = require('path');

const W = 3840, H = 2160;
const STREFA = { x: 480, y: 257, w: 2880, h: 1646 };
const KADRY = [['16:10', 192, 0, 3456, 2160], ['4:3', 480, 0, 2880, 2160], ['21:9', 0, 257, 3840, 1646]];

// Otwór wrót = cała strefa wspólna (żółta ramka); margines dookoła (widoczny zależnie od proporcji ekranu) to hangar.
const OTWOR = { ...STREFA };
const POSADZKA = OTWOR.y + OTWOR.h;                     // wrota stoją na posadzce hangaru
// Skrzydła (zamknięte): każde pół otworu plus zakładka 40 px za ościeżnicą; ruch w poziomie, za ścianę.
const ZAKLADKA = 40;
const SKRZYDLA = [
  { id: 'lewe', x: OTWOR.x - ZAKLADKA, w: OTWOR.w / 2 + ZAKLADKA },
  { id: 'prawe', x: OTWOR.x + OTWOR.w / 2, w: OTWOR.w / 2 + ZAKLADKA },
];

const r = (x, y, w, h, at) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${at}/>`;
const ox1 = OTWOR.x + OTWOR.w, oy1 = OTWOR.y + OTWOR.h;
if (OTWOR.x < STREFA.x || OTWOR.y < STREFA.y || ox1 > STREFA.x + STREFA.w || oy1 > STREFA.y + STREFA.h) throw new Error('otwór poza strefą wspólną');

// Tło (do przemalowania): ściana czołowa z panelami, belka stropu z lampami, ościeżnica, posadzka z pasami.
const panele = [];
for (let x = 0; x < W; x += 320) panele.push(r(x, 146, 4, POSADZKA - 146, 'fill="#0b0f13"'));
for (let y = 300; y < POSADZKA; y += 300) panele.push(r(0, y, W, 4, 'fill="#0b0f13"'));
const lampy = [];
for (let x = 360; x < W; x += 480) lampy.push(r(x, 132, 160, 20, 'rx="6" fill="#e9e1c8" opacity=".85"'));
const pasy = [];
for (let x = OTWOR.x - 120; x < ox1 + 120; x += 80) pasy.push(r(x, POSADZKA + 8, 40, 16, 'fill="#c9a227"'));
const kadry = KADRY.map(([n, x, y, w, h]) => `    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#00e5ff" stroke-width="4" stroke-dasharray="30 14"/>
    <text x="${x + 20}" y="${y + 60}" fill="#00e5ff" font-family="sans-serif" font-size="44">${n}</text>`).join('\n');

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Szablon wrót hangaru, ${W} × ${H}, pełny ekran. Obraz jest zawsze wyśrodkowany i przycinany do ekranu:
     na 4:3 odpada lewy i prawy brzeg (zostaje x 480…3360), na 21:9 górny i dolny (zostaje y 257…1903).
     Otwór wrót (x ${OTWOR.x}…${ox1}, y ${OTWOR.y}…${oy1}) leży w części wspólnej (żółta ramka); wszystko poza nim to wnętrze
     hangaru widziane frontalnie, bez perspektywy. Za otworem gra rysuje widok na zewnątrz.
     Warstwa „tło”: ściana, strop, posadzka do przemalowania, otwór wycięty (przezroczysty).
     Warstwa „skrzydła wrót”: położenie zamkniętych skrzydeł — maluj je jako osobny obraz (każde ${SKRZYDLA[0].w} × ${OTWOR.h + ZAKLADKA} px,
     zakładka ${ZAKLADKA} px chowa się za ościeżnicą); w grze rozsuwają się w bok, za ścianę.
     Warstwy „strefy przezroczyste”, „skrzydła wrót” i „linie kadrów” są pomocnicze — przed eksportem tła ukryj/usuń. -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <pattern id="szachownica" width="24" height="24" patternUnits="userSpaceOnUse">
      <rect width="24" height="24" fill="#ffffff"/><rect width="12" height="12" fill="#cccccc"/><rect x="12" y="12" width="12" height="12" fill="#cccccc"/>
    </pattern>
    <linearGradient id="sciana" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#11171c"/><stop offset="1" stop-color="#1c242a"/></linearGradient>
    <linearGradient id="podloga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#20272d"/><stop offset="1" stop-color="#0c1013"/></linearGradient>
    <mask id="wyciecie" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" fill="#fff"/>
      ${r(OTWOR.x, OTWOR.y, OTWOR.w, OTWOR.h, 'fill="#000"')}
    </mask>
  </defs>
  <g id="tlo" inkscape:groupmode="layer" inkscape:label="tło" mask="url(#wyciecie)">
    <rect width="${W}" height="${POSADZKA}" fill="url(#sciana)"/>
    ${panele.join('\n    ')}
    <!-- strop: belka z lampami -->
    ${r(0, 0, W, 120, 'fill="#0a0e11"')}
    ${r(0, 110, W, 36, 'fill="#232b31"')}
    ${lampy.join('\n    ')}
    <!-- ościeżnica wrót -->
    ${r(OTWOR.x - 70, OTWOR.y - 70, OTWOR.w + 140, OTWOR.h + 70, 'fill="#2a3238" stroke="#0b0f13" stroke-width="8"')}
    ${r(OTWOR.x - 70, OTWOR.y - 70, OTWOR.w + 140, 30, 'fill="#c9a227" opacity=".55"')}
    <!-- posadzka -->
    ${r(0, POSADZKA, W, H - POSADZKA, 'fill="url(#podloga)"')}
    ${r(0, POSADZKA, W, 8, 'fill="#3a444b"')}
    ${pasy.join('\n    ')}
  </g>
  <g id="strefy" inkscape:groupmode="layer" inkscape:label="strefy przezroczyste (ukryj przed eksportem)">
    ${r(OTWOR.x, OTWOR.y, OTWOR.w, OTWOR.h, 'id="otwor" fill="url(#szachownica)" stroke="#ff00ff" stroke-width="5" stroke-dasharray="16 10"')}
  </g>
  <g id="skrzydla" inkscape:groupmode="layer" inkscape:label="skrzydła wrót — osobny obraz (ukryj przed eksportem)" style="display:none">
${SKRZYDLA.map((s) => `    ${r(s.x, OTWOR.y - ZAKLADKA, s.w, OTWOR.h + ZAKLADKA, `id="skrzydlo-${s.id}" fill="#2b3238" fill-opacity=".6" stroke="#ff8a00" stroke-width="5" stroke-dasharray="24 12"`)}`).join('\n')}
  </g>
  <g id="kadry" inkscape:groupmode="layer" inkscape:label="linie kadrów (ukryj przed eksportem)">
    <rect x="${STREFA.x}" y="${STREFA.y}" width="${STREFA.w}" height="${STREFA.h}" fill="none" stroke="#ffd23a" stroke-width="6"/>
${kadry}
    <line x1="1920" y1="0" x2="1920" y2="${H}" stroke="#00e5ff" stroke-width="2" opacity=".5"/>
    <line x1="0" y1="1080" x2="${W}" y2="1080" stroke="#00e5ff" stroke-width="2" opacity=".5"/>
  </g>
</svg>
`;
fs.writeFileSync(path.join(__dirname, 'hangar_4k.svg'), svg);

// Geometria dla gry (piksele 4K).
fs.writeFileSync(path.join(__dirname, 'hangar_4k.json'), JSON.stringify({ W, H, strefa: STREFA, otwor: OTWOR, posadzka: POSADZKA,
  zakladka: ZAKLADKA, skrzydla: SKRZYDLA.map((s) => ({ id: s.id, x: s.x, y: OTWOR.y - ZAKLADKA, w: s.w, h: OTWOR.h + ZAKLADKA })) }, null, 1));
console.log('hangar_4k.svg, hangar_4k.json — otwór', OTWOR);
