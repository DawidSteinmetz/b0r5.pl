// Szablony SVG pulpitów ISD bez tła (prowizorki) w stylu *_4k.svg (generuj_4k.js): uruchom
//   node narzedzia/mostek/wydruk/szablony/generuj_4k_prowizorka.mjs
// Źródło układu: js/aplikacje/mostek_isd_prowizorka.js — te same strefy, które gra wycina w obudowie, więc tło
// namalowane na szablonie pasuje do działających elementów co do piksela.
//   Każdy pulpit 3840 × 2160 (pełny ekran, cover): elementy w części wspólnej kadrów 16:10, 4:3 i 21:9 (żółta ramka).
//   Podwójny (ściana) wypełnia część wspólną; pojedynczy (dok) ma pół szerokości, stoi na środku, po bokach tło.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROWIZORKA_ISD, STREFA_POZ, OBUD_POZ, OBUD_PION } from '../../../../js/aplikacje/mostek_isd_prowizorka.js';

const KAT = path.dirname(fileURLToPath(import.meta.url));
const KADRY = [['16:10', 192, 0, 3456, 2160], ['4:3', 480, 0, 2880, 2160], ['21:9', 0, 257, 3840, 1646]];
const KOLOR = { ramka: ['#1d2328', '#56626b', 8], plyta: ['#262d33', '#11181b', 6] };
const ksztalt = (o, at) => o.t === 'rect'
  ? `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" rx="${o.rx}" ${at}/>`
  : `<circle cx="${o.cx}" cy="${o.cy}" r="${o.r}" ${at}/>`;

for (const [id, p] of Object.entries(PROWIZORKA_ISD)) {
  const { W, H } = p, poz = p.typ === 'H', kadrowy = W > H;
  const dziury = p.elementy.map((e) => '      ' + ksztalt(e.strefa, 'fill="#000"')).join('\n');
  const znaczniki = p.elementy.map((e) => '    ' + ksztalt(e.strefa, `id="${id}-${e.kod}" fill="url(#szachownica)" stroke="#ff00ff" stroke-width="5" stroke-dasharray="16 10"`)).join('\n');
  const obudowa = (poz ? OBUD_POZ : OBUD_PION).map(([r, o]) => '    ' + ksztalt(o, `fill="${KOLOR[r][0]}" stroke="${KOLOR[r][1]}" stroke-width="${KOLOR[r][2]}"`)).join('\n');
  const kadry = kadrowy ? [`    <rect x="${STREFA_POZ.x}" y="${STREFA_POZ.y}" width="${STREFA_POZ.w}" height="${STREFA_POZ.h}" fill="none" stroke="#ffd23a" stroke-width="6"/>`,
    ...KADRY.map(([n, x, y, w, h]) => `    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#00e5ff" stroke-width="4" stroke-dasharray="30 14"/>
    <text x="${x + 20}" y="${y + 60}" fill="#00e5ff" font-family="sans-serif" font-size="44">${n}</text>`)].join('\n')
    : `    <rect x="2" y="2" width="${W - 4}" height="${H - 4}" fill="none" stroke="#ffd23a" stroke-width="6"/>
    <text x="24" y="64" fill="#00e5ff" font-family="sans-serif" font-size="44">cała wysokość ekranu</text>`;
  const opis = kadrowy
    ? `${poz ? 'podwójny' : 'pojedynczy (pół szerokości, na środku, po bokach tło)'}, pełny ekran. Obraz jest zawsze wyśrodkowany i przycinany do ekranu:
     na 4:3 odpada lewy i prawy brzeg (zostaje x 480…3360), na 21:9 górny i dolny (zostaje y 257…1903).
     Elementy leżą tylko w części wspólnej (żółta ramka); poza nią maluj tło, które może zniknąć.`
    : `pulpit pionowy w doku. Wyznacznikiem jest wysokość: cały pulpit zawsze widoczny (żółta ramka),
     po bokach tło sceny.`;
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Szablon pulpitu ${id} (${p.nazwa}), ${W} × ${H}, ${opis}
     Warstwa „tło”: obudowa do przemalowania, strefy elementów są w niej wycięte (przezroczyste).
     Warstwy „strefy przezroczyste” i „linie kadrów” są pomocnicze — przed eksportem ukryj/usuń.
     PLIK GENEROWANY: node narzedzia/mostek/wydruk/szablony/generuj_4k_prowizorka.mjs (układ: js/aplikacje/mostek_isd_prowizorka.js). -->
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
${obudowa}
  </g>
  <g id="strefy" inkscape:groupmode="layer" inkscape:label="strefy przezroczyste (ukryj przed eksportem)">
${znaczniki}
  </g>
  <g id="kadry" inkscape:groupmode="layer" inkscape:label="linie kadrów (ukryj przed eksportem)">
${kadry}
    <line x1="${W / 2}" y1="0" x2="${W / 2}" y2="${H}" stroke="#00e5ff" stroke-width="2" opacity=".5"/>
    <line x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}" stroke="#00e5ff" stroke-width="2" opacity=".5"/>
  </g>
</svg>
`;
  const plik = `${id}_4k.svg`;
  fs.writeFileSync(path.join(KAT, plik), svg);
  console.log(`${plik} ${p.elementy.length} stref`);
}

// Strefy dla malowania tła (jak uklady_4k.json): kod, rodzaj, strefa w pikselach szablonu, opis.
fs.writeFileSync(path.join(KAT, 'uklady_4k_prowizorka.json'), JSON.stringify(Object.fromEntries(Object.entries(PROWIZORKA_ISD).map(([id, p]) => [id,
  { nazwa: p.nazwa, typ: p.typ, W: p.W, H: p.H, obudowa: p.typ === 'H' ? OBUD_POZ : OBUD_PION, strefa: p.W > p.H ? STREFA_POZ : { x: 0, y: 0, w: p.W, h: p.H },
    elementy: p.elementy.map(({ kod, r, strefa, opis }) => ({ kod, r, strefa, opis })) }])), null, 1));
console.log('uklady_4k_prowizorka.json');
