// Generator szablonów SVG pulpitów ISD (bez napisów, strefy przezroczyste jako dziury + warstwa oznaczeń).
const fs = require('fs');
const ROOT = require('path').join(__dirname, '..') + '/';  // uruchom: node narzedzia/mostek/wydruk/szablony/generuj.js
const html = fs.readFileSync(ROOT + 'mostek_isd_schematy.html', 'utf8');
const kod = html.slice(html.indexOf('<script>') + 8, html.indexOf('// ---------------------------------------------------------------- rysunek'));
const { POZIOMY, PIONOWY, PULPITY, OBCHOD, N } = new Function(kod + '\nreturn { POZIOMY, PIONOWY, PULPITY, OBCHOD, N };')();

// Obszar elementu (to, co ma być przezroczyste i w co wkleję działający element).
function obszar(d) {
  switch (d.r) {
    case 'ekran': return { t: 'rect', x: d.x, y: d.y, w: d.w, h: d.h, rx: 26 };
    case 'suwak': return { t: 'rect', x: d.x, y: d.y, w: d.w, h: d.h, rx: 6 };
    case 'fader': return { t: 'rect', x: d.x - 15, y: d.y, w: 30, h: d.h, rx: 4 };
    case 'galka': return { t: 'circle', cx: d.x, cy: d.y, r: 22 };
    case 'lampa': return { t: 'circle', cx: d.x, cy: d.y, r: 16 };
    case 'klawisz': return { t: 'rect', x: d.x, y: d.y, w: d.w, h: d.h, rx: 3 };
    case 'oslona': return { t: 'rect', x: d.x - 36, y: d.y - 14, w: 72, h: 96, rx: 6 };
    case 'przelacznik': return { t: 'rect', x: d.x, y: d.y, w: 32, h: 72, rx: 3 };
    case 'przelacznikZ': return { t: 'rect', x: d.x, y: d.y - 2, w: 66, h: 158, rx: 6 };
    case 'czerwony': return { t: 'rect', x: d.x - 26, y: d.y - 26, w: 52, h: 52, rx: 6 };
  }
}
const ksztalt = (o, at) => o.t === 'rect'
  ? `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" rx="${o.rx}" ${at}/>`
  : `<circle cx="${o.cx}" cy="${o.cy}" r="${o.r}" ${at}/>`;

fs.mkdirSync(ROOT + 'szablony', { recursive: true });
const lista = [];
for (const p of PULPITY) {
  const H = p.typ === 'H', W = H ? 1200 : 600, sloty = H ? POZIOMY : PIONOWY;
  const uzyte = new Set(Object.keys(p.e));
  if (p.G) for (let i = 1; i <= 15; i++) uzyte.add('G' + i);
  const strefy = [];
  for (const [k, d] of Object.entries(sloty)) {
    if (!uzyte.has(k)) continue;
    if (k === 'T' && uzyte.has('TZ')) continue;
    strefy.push([k, obszar(d)]);
  }
  const dziury = strefy.map(([, o]) => '      ' + ksztalt(o, 'fill="#000"')).join('\n');
  const znaczniki = strefy.map(([k, o]) => '    ' + ksztalt(o, `id="${p.id}-${k}" fill="url(#szachownica)" stroke="#ff00ff" stroke-width="3" stroke-dasharray="10 6"`)).join('\n');
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Szablon pulpitu ${p.id} (${p.nazwa}), ${W} × 896. Warstwa „obudowa”: tło do przemalowania, strefy elementów są w niej wycięte (przezroczyste).
     Warstwa „strefy przezroczyste”: szachownica + magentowa ramka = tu ma zostać przezroczystość; przed eksportem warstwę ukryj/usuń.
     Poza zaokrąglonym obrysem konsoli też ma być przezroczysto. -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${W}" height="896" viewBox="0 0 ${W} 896">
  <defs>
    <pattern id="szachownica" width="16" height="16" patternUnits="userSpaceOnUse">
      <rect width="16" height="16" fill="#ffffff"/><rect width="8" height="8" fill="#cccccc"/><rect x="8" y="8" width="8" height="8" fill="#cccccc"/>
    </pattern>
    <mask id="wyciecia" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="896">
      <rect width="${W}" height="896" fill="#fff"/>
${dziury}
    </mask>
  </defs>
  <g id="obudowa" inkscape:groupmode="layer" inkscape:label="obudowa" mask="url(#wyciecia)">
    <rect x="4" y="4" width="${W - 8}" height="888" rx="22" fill="#1d2328" stroke="#56626b" stroke-width="6"/>
    <rect x="40" y="34" width="${W - 80}" height="482" rx="10" fill="#262d33" stroke="#11181b" stroke-width="4"/>
    <rect x="44" y="552" width="${W - 88}" height="292" rx="10" fill="#262d33" stroke="#11181b" stroke-width="4"/>
  </g>
  <g id="strefy" inkscape:groupmode="layer" inkscape:label="strefy przezroczyste (ukryj przed eksportem)">
${znaczniki}
  </g>
</svg>
`;
  const plik = `${p.id}_${H ? 'poziomy' : 'pionowy'}.svg`;
  fs.writeFileSync(ROOT + 'szablony/' + plik, svg);
  lista.push(plik + ' ' + strefy.length);
}
console.log(lista.join('\n'));

// ---------------------------------------------------------------- dane dla gry (js/aplikacje/mostek_isd_dane.js)
// Każdy pulpit: lista elementów (kod, rodzaj, geometria w jednostkach płyty, strefa przezroczysta, opis funkcji).
const dane = PULPITY.map((p) => {
  const H = p.typ === 'H', sloty = H ? POZIOMY : PIONOWY;
  const uzyte = new Set(Object.keys(p.e));
  if (p.G) for (let i = 1; i <= 15; i++) uzyte.add('G' + i);
  const elementy = [];
  for (const [k, d] of Object.entries(sloty)) {
    if (!uzyte.has(k) || (k === 'T' && uzyte.has('TZ'))) continue;
    const g = /^G(\d+)$/.exec(k);
    const opis = g ? [p.G[g[1] - 1]] : p.e[k];
    elementy.push({ kod: k, r: d.r, ...Object.fromEntries(['x', 'y', 'w', 'h'].filter((a) => d[a] != null).map((a) => [a, d[a]])),
      ...(d.dotyk ? { dotyk: 1 } : {}), ...(d.dod ? { dod: 1 } : {}), strefa: obszar(d), opis: opis[0], ...(opis[1] === N ? { nowe: 1 } : {}) });
  }
  return { id: p.id, nazwa: p.nazwa, miejsce: p.miejsce, typ: p.typ, W: H ? 1200 : 600, H: 896, elementy };
});
const js = `// PLIK GENEROWANY: node narzedzia/mostek/wydruk/szablony/generuj.js — nie edytuj; źródło: narzedzia/mostek/wydruk/mostek_isd_schematy.html.
// Pulpity mostka ISD (12 poziomych 1200×896, 8 pionowych 600×896): elementy w jednostkach płyty, strefa = obszar przezroczysty szablonu.
export const OBCHOD_ISD = ${JSON.stringify(OBCHOD)};
export const PULPITY_ISD = [
${dane.map((p) => { const { elementy, ...reszta } = p; return ' { ...' + JSON.stringify(reszta) + ', elementy: [\n' + elementy.map((e) => '  ' + JSON.stringify(e)).join(',\n') + '] }'; }).join(',\n')},
];
`;
fs.writeFileSync(require('path').join(ROOT, '../../../js/aplikacje/mostek_isd_dane.js'), js);
console.log('dane: js/aplikacje/mostek_isd_dane.js');
