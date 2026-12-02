// Konsola osłon Kom'rka: ekran w wycięciu ramki assets/wnetrza/komrk-panel-ramka.webp (układ 1376×768) i kontrolki
// samej ramki — każda coś robi (filozofia gry):
//   suwaki: Hz osłon — 1 lewy górny: lewa przednia (LP), 2 prawy górny: prawa przednia (PP),
//           3 lewy dolny: lewa tylna (LT), 4 prawy dolny: prawa tylna (PT);
//   pokrętła: odległość osłony od kadłuba, lewe — osłony lewe, prawe — prawe (dalej = większy pobór, lepiej na rakiety);
//   przełączniki (w każdej grupie od lewej): 1 fluktuacje Hz, 2 równanie Hz z reaktorem, 3 pełna moc, 4 wyłączenie;
//           lewa czwórka — osłony lewe, prawa czwórka — osłony prawe.
// Ekran: przestrzeń A (prostokąt 188–1188 × 86–616) — radar z osłonami wokół sylwetki i odczyty obu burt, bez ramek;
// przestrzeń B (dolny „język” 465–910 × 630–718) — rząd ikon informacyjno-kontrolnych.
// Panel rysuje i przyjmuje ruchy kontrolek; nastawy zapisuje wywołujący (opcje.zmiana) — aplikacja Kokpit na serwerze
// (api/?a=kokpit_oslony), podgląd gm/komrk-panel.html u siebie. Mechanika osłon: obliczOslony() niżej.

const NS = 'http://www.w3.org/2000/svg';
let licznikPaneli = 0;

export const RAMKA_KOMRK = new URL('../../assets/wnetrza/komrk-panel-ramka.webp', import.meta.url).href;
export const OKNO_KOMRK = new URL('../../assets/wnetrza/komrk-kokpit-okno.webp', import.meta.url).href;

// ---------- mechanika osłon Kom'rka (uproszczenie MECHANIKA.md 3: pobór liniowo z Hz, filtr Hz) ----------
// Hz zadane 0–HZ_MAKS na ćwiartkę. Pobór ćwiartki (część mocy reaktora) = POBOR_CWIARTKI · Hz/HZ_MAKS · zasięg,
// zasięg = 0,4 + 1,2 · odległość (pokrętło 0–1; 0,5 → 1). Fluktuacje: Hz faluje ±20%, pobór ×0,75, ale w dołku
// fali osłona słabnie. Równanie z reaktorem: Hz do najbliższej harmonicznej reaktora (co 150 Hz), pobór ×0,85.
// Pełna moc: Hz maksymalne, pobór ×1,2. Wyłączenie: zero Hz i zero poboru. Fluktuacje i równanie wykluczają się.
// Ochrona przed rakietami burty = średnie Hz najsłabszego punktu / HZ_MAKS · (0,3 + 0,7 · odległość).
export const OSLONY = { HZ_MAKS: 1200, HARMONICZNA: 150, POBOR_CWIARTKI: 0.06, ODL_MIN_M: 3, ODL_MAKS_M: 30 };
export const CWIARTKI = { LP: 'L', PP: 'P', LT: 'L', PT: 'P' };
export const TRYBY = ['fluktuacje', 'rownaj', 'pelna', 'wylacz'];
export const NASTAWY_DOMYSLNE = () => ({ hz: { LP: 900, PP: 900, LT: 900, PT: 900 }, odl: { L: 0.5, P: 0.5 },
  L: { fluktuacje: false, rownaj: false, pelna: false, wylacz: false }, P: { fluktuacje: false, rownaj: false, pelna: false, wylacz: false } });

export function poprawNastawy(n) {
  const d = NASTAWY_DOMYSLNE(), w = { hz: {}, odl: {}, L: {}, P: {} };
  for (const k in d.hz) w.hz[k] = Math.round(Math.max(0, Math.min(OSLONY.HZ_MAKS, Number(n?.hz?.[k] ?? d.hz[k]) || 0)) / 10) * 10;
  for (const s of ['L', 'P']) {
    w.odl[s] = Math.max(0, Math.min(1, Number(n?.odl?.[s] ?? d.odl[s]) || 0));
    for (const t of TRYBY) w[s][t] = !!(n?.[s]?.[t]);
    if (w[s].fluktuacje && w[s].rownaj) w[s].rownaj = false;
  }
  return w;
}

export function obliczOslony(nastawy, t = 0) {
  const n = poprawNastawy(nastawy), N = OSLONY.HZ_MAKS;
  const cwiartki = {}, strony = {};
  let pobor = 0;
  for (const [k, s] of Object.entries(CWIARTKI)) {
    const tr = n[s], zasieg = 0.4 + 1.2 * n.odl[s];
    let hz = n.hz[k], min = hz, mnoz = 1, tryb = 'nominalny';
    if (tr.wylacz) { hz = 0; min = 0; mnoz = 0; tryb = 'wylaczone'; }
    else if (tr.pelna) { hz = N; min = N; mnoz = 1.2; tryb = 'pelna'; }
    else if (tr.rownaj) { hz = Math.max(OSLONY.HARMONICZNA, Math.round(hz / OSLONY.HARMONICZNA) * OSLONY.HARMONICZNA); min = hz; mnoz = 0.85; tryb = 'rownanie'; }
    else if (tr.fluktuacje) { min = hz * 0.8; hz = Math.min(N, hz * (1 + 0.2 * Math.sin(t * 2.4 + (k === 'LP' || k === 'PT' ? 0 : 1.7)))); mnoz = 0.75; tryb = 'fluktuacje'; }
    const p = tr.wylacz ? 0 : OSLONY.POBOR_CWIARTKI * ((tr.pelna ? N : n.hz[k]) / N) * zasieg * mnoz;
    cwiartki[k] = { hz, hzZadane: n.hz[k], min, pobor: p, tryb };
    pobor += p;
  }
  for (const s of ['L', 'P']) {
    const [a, b] = s === 'L' ? ['LP', 'LT'] : ['PP', 'PT'];
    const sila = (cwiartki[a].min + cwiartki[b].min) / 2 / N;
    strony[s] = { pobor: cwiartki[a].pobor + cwiartki[b].pobor, ochrona: sila * (0.3 + 0.7 * n.odl[s]),
      odl_m: OSLONY.ODL_MIN_M + (OSLONY.ODL_MAKS_M - OSLONY.ODL_MIN_M) * n.odl[s], tryb: cwiartki[a].tryb, aktywne: !n[s].wylacz };
  }
  return { nastawy: n, cwiartki, strony, pobor };
}

// ---------- kontrolki ramki (piksele obrazu ramki) ----------
// Suwak: uchwyt [x0, x1] × [y0, y1] (z cieniem), środek uchwytu od yMax (pełne Hz) do yMin (0 Hz), szczelina [sx0, sx1].
// `latka`: skąd (przesunięcie w pionie) bierzemy pas toru — szczelinę z nacięciami spod uchwytu — na miejsce uchwytu z obrazu.
const SUWAKI = [
  { k: 'LP', x0: 61, x1: 127, y0: 100, y1: 120, yMax: 108, yMin: 322, sx: [90, 98], latka: -20, opis: 'Suwak 1: Hz lewej przedniej osłony' },
  { k: 'PP', x0: 1254, x1: 1316, y0: 100, y1: 120, yMax: 108, yMin: 322, sx: [1279, 1287], latka: -20, opis: 'Suwak 2: Hz prawej przedniej osłony' },
  { k: 'LT', x0: 61, x1: 127, y0: 449, y1: 469, yMax: 458, yMin: 651, sx: [90, 98], latka: -20, opis: 'Suwak 3: Hz lewej tylnej osłony' },
  { k: 'PT', x0: 1254, x1: 1316, y0: 449, y1: 469, yMax: 458, yMin: 651, sx: [1279, 1287], latka: -20, opis: 'Suwak 4: Hz prawej tylnej osłony' },
];
const POKRETLA = [
  { s: 'L', cx: 102, cy: 390, r: 18, opis: 'Pokrętło: odległość lewych osłon od kadłuba' },
  { s: 'P', cx: 1273, cy: 390, r: 18, opis: 'Pokrętło: odległość prawych osłon od kadłuba' },
];
const OPISY_TRYBOW = { fluktuacje: 'fluktuacje Hz (odciąża reaktor)', rownaj: 'równaj Hz z reaktorem (odciąża reaktor)', pelna: 'pełna moc', wylacz: 'wyłącz' };
const PRZELACZNIKI = [
  ...[178, 223, 269, 315].map((x, i) => ({ s: 'L', t: TRYBY[i], x })),
  ...[1061, 1107, 1153, 1198].map((x, i) => ({ s: 'P', t: TRYBY[i], x })),
].map((p) => ({ ...p, y: 677, w: 28, h: 50, opis: `Osłony ${p.s === 'L' ? 'lewe' : 'prawe'}: ${OPISY_TRYBOW[p.t]}` }));
// Diody przy pokrętłach: [x, y, kolor].
const DIODY = { L: { czer: [68, 381], ziel: [68, 404] }, P: { ziel: [1307, 380], czer: [1307, 405] } };

// Kolory z ramki: stal, jasne nacięcia skal, czerwień krawędzi i diod, zieleń diod.
const K = { tlo0: '#121517', tlo1: '#07090a', siat: '#262c2f', linia: '#4f585d', srebro: '#8d969b', jasny: '#c9d0d4', biel: '#e6ebee',
  czer: '#b8322b', czerJ: '#ff5b4f', ziel: '#3fae50', zielJ: '#8dff9a', stal: '#1a1e20' };
const KOMRK = [[1, 0.1], [0.25, 0.14], [0.55, 0.72], [0.05, 0.62], [-0.45, 0.55], [-0.7, 0.28], [-0.72, 0], [-0.7, -0.28], [-0.45, -0.55],
  [0.05, -0.62], [0.55, -0.72], [0.25, -0.14], [1, -0.1], [0.3, 0]];

export function utworzPanelKomrk(svg, opcje = {}) {
  const p = `kp${++licznikPaneli}-`;
  svg.setAttribute('viewBox', '0 0 1376 768');
  const el = (tag, at = {}, rodzic = svg, tekst) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (tekst != null) e.textContent = tekst; rodzic.appendChild(e); return e; };
  const g = (rodzic, at = {}) => el('g', at, rodzic);
  const txt = (r, x, y, s, at = {}) => el('text', { x, y, fill: K.srebro, 'font-size': 11, 'font-family': 'Consolas, "Lucida Console", monospace', 'letter-spacing': 1, ...at }, r, s);
  const arcP = (cx, cy, r, a0, a1) => `M${cx + Math.cos(a0) * r},${cy + Math.sin(a0) * r} A${r},${r} 0 ${a1 - a0 > Math.PI ? 1 : 0},1 ${cx + Math.cos(a1) * r},${cy + Math.sin(a1) * r}`;
  const fmt = (v, d = 0) => v.toFixed(d).replace('.', ',');
  const proc = (v) => (v == null ? '—' : `${Math.round(v * 100)}%`);
  const RAD = Math.PI / 180;

  const defs = el('defs');
  defs.innerHTML = `
    <clipPath id="${p}wyciecie"><path d="M201,128 L213,101 L612,101 L640,131 L738,131 L766,101 L1163,101 L1175,128 L1175,445 L1112,586 L899,586 L899,718 L477,718 L477,586 L264,586 L201,445 Z"/></clipPath>
    <linearGradient id="${p}szklo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${K.tlo0}"/><stop offset="1" stop-color="${K.tlo1}"/></linearGradient>
    <pattern id="${p}skan" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="1" fill="rgba(255,255,255,.018)"/></pattern>
    <radialGradient id="${p}odblask" cx="35%" cy="20%" r="70%"><stop offset="0" stop-color="rgba(255,255,255,.05)"/><stop offset="1" stop-color="rgba(255,255,255,0)"/></radialGradient>
    <linearGradient id="${p}wiazka" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${K.jasny}" stop-opacity="0"/><stop offset="1" stop-color="${K.jasny}" stop-opacity=".16"/></linearGradient>
    <radialGradient id="${p}diodaC"><stop offset="0" stop-color="#ffd0c8"/><stop offset=".35" stop-color="${K.czerJ}"/><stop offset="1" stop-color="${K.czerJ}" stop-opacity="0"/></radialGradient>
    <radialGradient id="${p}diodaZ"><stop offset="0" stop-color="#e8ffe8"/><stop offset=".35" stop-color="${K.zielJ}"/><stop offset="1" stop-color="${K.zielJ}" stop-opacity="0"/></radialGradient>`;
  const ekran = g(svg, { 'clip-path': `url(#${p}wyciecie)` });
  el('rect', { x: 190, y: 90, width: 1000, height: 640, fill: `url(#${p}szklo)` }, ekran);

  // ================= PRZESTRZEŃ A: radar osłon =================
  const RX = 688, RY = 352, RR = 205, RO = 92; // RO: granica strefy osłon (skala statku)
  const A = g(ekran);
  // skala zewnętrzna jak na suwakach: krótkie i długie nacięcia
  for (let d = 0; d < 360; d += 5) {
    const a = (d - 90) * RAD, dl = d % 30 === 0 ? 11 : d % 10 === 0 ? 7 : 4;
    el('line', { x1: RX + Math.cos(a) * RR, y1: RY + Math.sin(a) * RR, x2: RX + Math.cos(a) * (RR - dl), y2: RY + Math.sin(a) * (RR - dl), stroke: d % 30 ? K.linia : K.jasny, 'stroke-width': d % 30 ? 1 : 1.5 }, A);
    if (d % 30 === 0) txt(A, RX + Math.cos(a) * (RR - 22), RY + Math.sin(a) * (RR - 22) + 3, String(d).padStart(3, '0'), { 'font-size': 8, 'text-anchor': 'middle', fill: K.linia });
  }
  // pierścienie: zewnętrzny podwójny (stopień jak w ramce), środkowy, granica strefy osłon podwójna
  el('circle', { cx: RX, cy: RY, r: RR + 4, fill: 'none', stroke: K.siat, 'stroke-width': 1 }, A);
  el('circle', { cx: RX, cy: RY, r: RR, fill: 'none', stroke: K.linia, 'stroke-width': 1.2 }, A);
  el('circle', { cx: RX, cy: RY, r: (RR + RO) / 2 + 4, fill: 'none', stroke: K.siat, 'stroke-dasharray': '2 5' }, A);
  el('circle', { cx: RX, cy: RY, r: RO, fill: 'rgba(0,0,0,.25)', stroke: K.linia, 'stroke-width': 1 }, A);
  el('circle', { cx: RX, cy: RY, r: RO + 3, fill: 'none', stroke: K.siat, 'stroke-width': 1 }, A);
  for (const a of [0, 90, 180, 270]) { const r = a * RAD; el('line', { x1: RX + Math.cos(r) * (RO + 3), y1: RY + Math.sin(r) * (RO + 3), x2: RX + Math.cos(r) * (RR - 12), y2: RY + Math.sin(r) * (RR - 12), stroke: K.siat }, A); }
  const wiazka = el('path', { d: `M${RX},${RY} L${RX + RR},${RY} A${RR},${RR} 0 0,0 ${RX + Math.cos(-0.5) * RR},${RY + Math.sin(-0.5) * RR} Z`, fill: `url(#${p}wiazka)` }, A);
  const echa = g(A);
  const zasiegTxt = txt(A, RX, RY + RR - 30, '', { 'font-size': 9, 'text-anchor': 'middle', fill: K.linia });
  txt(A, RX, RY + RO - 8, 'STREFA OSŁON', { 'font-size': 7, 'text-anchor': 'middle', fill: K.linia, 'letter-spacing': 2 });
  // łuki osłon (ćwiartki) i podpisy Hz
  const KATY = { LP: [-180, -90], PP: [-90, 0], LT: [90, 180], PT: [0, 90] };
  const luki = {}, hzEt = {};
  for (const k in KATY) {
    luki[k] = { tlo: el('path', { fill: 'none', stroke: K.siat, 'stroke-width': 9, 'stroke-linecap': 'butt' }, A), luk: el('path', { fill: 'none', 'stroke-linecap': 'butt' }, A), znaczniki: g(A) };
    const sr = (KATY[k][0] + KATY[k][1]) / 2 * RAD;
    hzEt[k] = txt(A, RX + Math.cos(sr) * (RO + 14), RY + Math.sin(sr) * (RO + 14) + 3, '', { 'font-size': 9, 'text-anchor': Math.cos(sr) < 0 ? 'end' : 'start', fill: K.jasny });
  }
  // sylwetka Kom'rka (dziób w górę)
  el('path', { d: KOMRK.map(([x, y], i) => `${i ? 'L' : 'M'}${RX + y * 24},${RY - x * 24}`).join(' ') + ' Z', fill: K.stal, stroke: K.jasny, 'stroke-width': 1.2 }, A);
  el('circle', { cx: RX, cy: RY - 2, r: 2, fill: K.zielJ }, A);

  // odczyty burt (bez ramek): lewa x 222–462, prawa 914–1154 (lustrzanie)
  function burta(s) {
    const lewa = s === 'L', x = lewa ? 224 : 1152, kier = lewa ? 1 : -1, kot = lewa ? 'start' : 'end', r = g(A);
    const X = (dx) => x + kier * dx;
    const tyt = txt(r, X(16), 150, lewa ? 'OSŁONY LEWE' : 'OSŁONY PRAWE', { 'font-size': 12, 'text-anchor': kot, fill: K.jasny, 'letter-spacing': 2 });
    const led = el('circle', { cx: X(4), cy: 146, r: 4 }, r);
    el('line', { x1: X(0), y1: 158, x2: X(228), y2: 158, stroke: K.linia }, r);
    el('line', { x1: X(0), y1: 161, x2: X(150), y2: 161, stroke: K.siat }, r);
    // dwie skale Hz jak suwaki (nacięcia + wypełnienie)
    const skala = (y, etyk) => {
      txt(r, X(0), y, etyk, { 'font-size': 9, 'text-anchor': kot, fill: K.srebro });
      const wart = txt(r, X(228), y, '', { 'font-size': 12, 'text-anchor': lewa ? 'end' : 'start', fill: K.biel });
      const seg = [];
      for (let i = 0; i < 24; i++) {
        const xx = X(i * 9.5), dl = i % 4 === 0 ? 10 : 6;
        seg.push(el('rect', { x: lewa ? xx : xx - 6, y: y + 8 + (10 - dl), width: 6, height: dl, fill: K.siat }, r));
      }
      return { wart, seg };
    };
    const przod = skala(186, 'PRZÓD · Hz'), tyl = skala(226, 'TYŁ · Hz');
    const wiersz = (y, etyk) => { txt(r, X(0), y, etyk, { 'font-size': 9, 'text-anchor': kot }); return txt(r, X(228), y, '', { 'font-size': 11, 'text-anchor': lewa ? 'end' : 'start', fill: K.biel }); };
    const odl = wiersz(272, 'ODLEGŁOŚĆ OD KADŁUBA'), tryb = wiersz(294, 'TRYB'), pob = wiersz(316, 'POBÓR REAKTORA'), och = wiersz(338, 'OCHRONA PRZED RAKIETAMI');
    el('line', { x1: X(0), y1: 352, x2: X(228), y2: 352, stroke: K.siat }, r);
    // cztery lampki przełączników tej burty (stan pstryczków)
    const lampki = TRYBY.map((t, i) => {
      const xx = X(10 + i * 56);
      const l = el('rect', { x: xx - 22, y: 362, width: 44, height: 14, rx: 2, fill: 'none', stroke: K.siat }, r);
      const e = txt(r, xx, 372, { fluktuacje: 'FLUKT', rownaj: 'RÓWN', pelna: 'PEŁNA', wylacz: 'WYŁ' }[t], { 'font-size': 8, 'text-anchor': 'middle', fill: K.linia });
      return { l, e, t };
    });
    return { tyt, led, przod, tyl, odl, tryb, pob, och, lampki };
  }
  const burty = { L: burta('L'), P: burta('P') };

  // ================= PRZESTRZEŃ B: ikony =================
  const B = g(ekran);
  const IKONY = [
    { k: 'reaktor', opis: 'Obciążenie reaktora (baza + osłony)', d: 'M-8,-6 h16 v12 h-16 Z M-4,-6 v-3 M4,-6 v-3 M-4,6 v3 M4,6 v3 M-3,0 h6' },
    { k: 'pobor', opis: 'Pobór osłon (część mocy reaktora)', d: 'M0,-10 L-8,-6 V2 Q0,9 0,10 Q0,9 8,2 V-6 Z M-3,0 L1,-5 V-1 H3 L-1,4 V0 Z' },
    { k: 'rakiety', opis: 'Ochrona przed rakietami (słabsza burta)', d: 'M0,-10 L3,-5 V5 L6,9 H-6 L-3,5 V-5 Z M-3,1 H3' },
    { k: 'kadlub', opis: 'Stan kadłuba', d: 'M0,-10 L7,4 L4,9 H-4 L-7,4 Z M0,-4 V4' },
    { k: 'kontakty', opis: 'Wrogie kontakty w zasięgu radaru', d: 'M0,-9 L8,6 H-8 Z M0,-3 V2 M0,4 V5' },
    { k: 'wyrownaj', opis: 'Wyrównaj Hz wszystkich czterech osłon do średniej', d: 'M-9,-5 H9 M-9,0 H9 M-9,5 H9 M-5,-8 V-2 M3,-3 V3 M-1,2 V8', klik: true },
    { k: 'zasieg', opis: 'Zasięg radaru: pełny albo połowa', d: 'M0,0 m-9,0 a9,9 0 1,0 18,0 a9,9 0 1,0 -18,0 M0,0 m-4,0 a4,4 0 1,0 8,0 a4,4 0 1,0 -8,0 M0,0 L7,-6', klik: true },
  ];
  const ikony = {};
  IKONY.forEach((ik, i) => {
    const x = 516 + i * 57, y = 664, r = g(B, { transform: `translate(${x},${y})` });
    const tlo = el('rect', { x: -24, y: -16, width: 48, height: 48, rx: 4, fill: 'transparent', stroke: ik.klik ? K.siat : 'none' }, r);
    const ksz = el('path', { d: ik.d, fill: 'none', stroke: K.jasny, 'stroke-width': 1.4, 'stroke-linejoin': 'round' }, r);
    const w = txt(r, 0, 26, '', { 'font-size': 10, 'text-anchor': 'middle', fill: K.biel, 'letter-spacing': 0.5 });
    el('title', {}, r, ik.opis);
    if (ik.klik) { r.style.cursor = 'pointer'; r.addEventListener('click', () => klikIkony(ik.k)); }
    ikony[ik.k] = { r, tlo, ksz, w };
  });

  el('rect', { x: 190, y: 90, width: 1000, height: 640, fill: `url(#${p}skan)`, 'pointer-events': 'none' }, ekran);
  el('rect', { x: 190, y: 90, width: 1000, height: 640, fill: `url(#${p}odblask)`, 'pointer-events': 'none' }, ekran);

  // ================= RAMKA i jej kontrolki =================
  el('image', { href: RAMKA_KOMRK, x: 0, y: 0, width: 1376, height: 768 });
  const fragment = (rodzic, clip, at = {}) => el('image', { href: RAMKA_KOMRK, x: 0, y: 0, width: 1376, height: 768, 'clip-path': `url(#${clip})`, ...at }, rodzic);
  const kontrolki = g(svg);

  // suwaki: łatka gładkiej blachy na miejscu uchwytu z obrazu, szczelina, ruchomy uchwyt
  const suwaki = SUWAKI.map((s) => {
    const r = g(kontrolki);
    defs.insertAdjacentHTML('beforeend', `<clipPath id="${p}lat-${s.k}"><rect x="${s.x0}" y="${s.y0 - s.latka}" width="${s.x1 - s.x0}" height="${s.y1 - s.y0}"/></clipPath>
      <clipPath id="${p}uch-${s.k}"><rect x="${s.x0}" y="${s.y0}" width="${s.x1 - s.x0}" height="${s.y1 - s.y0}"/></clipPath>`);
    const latka = g(r);
    fragment(g(latka, { transform: `translate(0 ${s.latka})` }), `${p}lat-${s.k}`);
    const uchwyt = g(r);
    fragment(uchwyt, `${p}uch-${s.k}`);
    const traf = el('rect', { x: s.x0 - 4, y: s.yMax - 14, width: s.x1 - s.x0 + 8, height: s.yMin - s.yMax + 28, fill: 'transparent' }, r);
    el('title', {}, traf, s.opis);
    return { ...s, latka, uchwyt, traf };
  });
  // pokrętła: obracany krążek z obrazu
  const pokretla = POKRETLA.map((k) => {
    defs.insertAdjacentHTML('beforeend', `<clipPath id="${p}pok-${k.s}"><circle cx="${k.cx}" cy="${k.cy}" r="${k.r}"/></clipPath>`);
    el('circle', { cx: k.cx, cy: k.cy, r: k.r, fill: '#1b1d1f' }, kontrolki);
    const obrot = g(kontrolki);
    fragment(obrot, `${p}pok-${k.s}`);
    const traf = el('circle', { cx: k.cx, cy: k.cy, r: k.r + 8, fill: 'transparent' }, kontrolki);
    el('title', {}, traf, k.opis);
    return { ...k, obrot, traf };
  });
  // diody przy pokrętłach
  const diody = {};
  for (const s of ['L', 'P']) diody[s] = {
    czer: el('circle', { cx: DIODY[s].czer[0], cy: DIODY[s].czer[1], r: 9, fill: `url(#${p}diodaC)`, 'pointer-events': 'none' }, kontrolki),
    ziel: el('circle', { cx: DIODY[s].ziel[0], cy: DIODY[s].ziel[1], r: 9, fill: `url(#${p}diodaZ)`, 'pointer-events': 'none' }, kontrolki),
  };
  // przełączniki: klawisz z obrazu odbity w pionie, gdy włączony, i podświetlony
  const przelaczniki = PRZELACZNIKI.map((q, i) => {
    const id = `${p}prz-${i}`;
    defs.insertAdjacentHTML('beforeend', `<clipPath id="${id}"><rect x="${q.x - 11}" y="${q.y - 19}" width="22" height="38" rx="2"/></clipPath>`);
    const r = g(kontrolki);
    el('rect', { x: q.x - 11, y: q.y - 19, width: 22, height: 38, fill: '#0c0d0e' }, r);
    const klawisz = g(r);
    fragment(klawisz, id);
    const swiatlo = el('rect', { x: q.x - 10, y: q.y - 18, width: 20, height: 17, rx: 2, fill: q.t === 'wylacz' || q.t === 'pelna' ? K.czerJ : K.zielJ, opacity: 0, 'pointer-events': 'none', style: 'mix-blend-mode:screen' }, r);
    const traf = el('rect', { x: q.x - q.w / 2, y: q.y - q.h / 2, width: q.w, height: q.h, fill: 'transparent' }, r);
    el('title', {}, traf, q.opis);
    return { ...q, klawisz, swiatlo, traf };
  });

  // ---------- stan i sterowanie ----------
  let D = {}, nastawy = NASTAWY_DOMYSLNE(), sterowanie = false, zywy = true, t = 0, poprzedni = performance.now(), zasiegPol = false;
  let echaEl = [];
  const zmien = (fn) => { if (!sterowanie) return; const n = structuredClone(nastawy); fn(n); nastawy = poprawNastawy(n); opcje.zmiana?.(nastawy); };
  const punkt = (ev) => { const m = svg.getScreenCTM(); if (!m) return { x: 0, y: 0 }; const q = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m.inverse()); return { x: q.x, y: q.y }; };
  function przeciagaj(elem, start, ruch) {
    elem.addEventListener('pointerdown', (ev) => {
      if (!sterowanie) return;
      ev.preventDefault(); elem.setPointerCapture(ev.pointerId);
      const st = start?.(punkt(ev));
      ruch(punkt(ev), st);
      const m = (e) => ruch(punkt(e), st);
      const k = () => { elem.removeEventListener('pointermove', m); elem.removeEventListener('pointerup', k); elem.removeEventListener('pointercancel', k); };
      elem.addEventListener('pointermove', m); elem.addEventListener('pointerup', k); elem.addEventListener('pointercancel', k);
    });
  }
  for (const s of suwaki) przeciagaj(s.traf, null, (pt) => zmien((n) => {
    n.hz[s.k] = Math.max(0, Math.min(1, (s.yMin - pt.y) / (s.yMin - s.yMax))) * OSLONY.HZ_MAKS;
    n[CWIARTKI[s.k]].pelna = false; // ruch suwaka zdejmuje pełną moc tej burty
  }));
  for (const k of pokretla) {
    przeciagaj(k.traf, (pt) => ({ y: pt.y, v: nastawy.odl[k.s] }), (pt, st) => zmien((n) => { n.odl[k.s] = Math.max(0, Math.min(1, st.v + (st.y - pt.y) / 120)); }));
    k.traf.addEventListener('wheel', (ev) => { if (!sterowanie) return; ev.preventDefault(); zmien((n) => { n.odl[k.s] = Math.max(0, Math.min(1, n.odl[k.s] - Math.sign(ev.deltaY) * 0.05)); }); }, { passive: false });
  }
  for (const q of przelaczniki) q.traf.addEventListener('click', () => zmien((n) => {
    const v = !n[q.s][q.t];
    n[q.s][q.t] = v;
    if (v && q.t === 'fluktuacje') n[q.s].rownaj = false;
    if (v && q.t === 'rownaj') n[q.s].fluktuacje = false;
  }));
  function klikIkony(k) {
    if (k === 'zasieg') { zasiegPol = !zasiegPol; ustawEcha(); return; }
    if (k === 'wyrownaj') zmien((n) => { const sr = (n.hz.LP + n.hz.PP + n.hz.LT + n.hz.PT) / 4; for (const c in n.hz) n.hz[c] = sr; });
  }

  function ustawEcha() {
    for (const e of echaEl) e.e.remove();
    const z = zasiegPol ? 0.5 : 1;
    echaEl = (D.radar?.kontakty || []).filter((k) => k.r <= z + 1e-9).map((k) => {
      const kol = k.typ === 'wrog' ? K.czerJ : k.typ === 'swoj' ? K.zielJ : K.jasny;
      const e = k.typ === 'wrog' ? el('path', { d: 'M0,-5 L5,4 L-5,4 Z', fill: kol }, echa)
        : k.typ === 'swoj' ? el('circle', { r: 3.5, fill: kol }, echa) : el('rect', { x: -3.5, y: -3.5, width: 7, height: 7, fill: 'none', stroke: kol, 'stroke-width': 1.3 }, echa);
      const a = k.a - Math.PI / 2, r = RO + 10 + (RR - RO - 24) * Math.min(1, k.r / z);
      e.setAttribute('transform', `translate(${RX + Math.cos(a) * r},${RY + Math.sin(a) * r})`);
      return { k, e, a, jasnosc: 0.5 };
    });
  }

  function ustaw(dane) {
    D = dane || {};
    sterowanie = !!D.sterowanie;
    if (D.nastawy) nastawy = poprawNastawy(D.nastawy);
    svg.classList.toggle('kokpit-tylko-odczyt', !sterowanie);
    for (const x of [...suwaki, ...pokretla, ...przelaczniki]) x.traf.style.cursor = sterowanie ? (x.k || x.r ? 'ns-resize' : 'pointer') : 'default';
    ustawEcha();
  }

  function klatka(teraz) {
    if (!zywy) return;
    const dt = Math.min(0.1, (teraz - poprzedni) / 1000); poprzedni = teraz; t += dt;
    const O = obliczOslony(nastawy, t), n = O.nastawy, N = OSLONY.HZ_MAKS;

    // kontrolki ramki
    for (const s of suwaki) {
      const dy = (1 - n.hz[s.k] / N) * (s.yMin - s.yMax);
      s.uchwyt.setAttribute('transform', `translate(0 ${dy})`);
      s.latka.setAttribute('display', dy > 0.5 ? '' : 'none');
    }
    for (const k of pokretla) k.obrot.setAttribute('transform', `rotate(${(n.odl[k.s] - 0.5) * 270} ${k.cx} ${k.cy})`);
    for (const q of przelaczniki) {
      const on = n[q.s][q.t];
      q.klawisz.setAttribute('transform', on ? `translate(0 ${2 * q.y}) scale(1 -1)` : '');
      q.swiatlo.setAttribute('opacity', on ? 0.45 + 0.1 * Math.sin(t * 3) : 0);
    }
    for (const s of ['L', 'P']) {
      const st = O.strony[s];
      const alarm = !st.aktywne || n[s].pelna;
      diody[s].ziel.setAttribute('opacity', st.aktywne ? 0.9 : 0.05);
      diody[s].czer.setAttribute('opacity', alarm ? 0.55 + 0.4 * Math.max(0, Math.sin(t * 5)) : 0.05);
    }

    // radar: wiązka i echa
    const kat = (t * 1.2) % (Math.PI * 2);
    wiazka.setAttribute('transform', `rotate(${kat / RAD} ${RX} ${RY})`);
    for (const e of echaEl) {
      const roz = ((kat - e.a) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      if (roz < 0.08) e.jasnosc = 1;
      e.jasnosc = Math.max(0.25, e.jasnosc - dt * 0.3);
      e.e.setAttribute('opacity', e.jasnosc);
    }
    zasiegTxt.textContent = D.radar ? `ZASIĘG ${D.radar.zasieg || ''}${zasiegPol ? ' · ½' : ''}` : 'RADAR: BRAK ODCZYTU';

    // łuki osłon
    for (const k in KATY) {
      const c = O.cwiartki[k], s = CWIARTKI[k], [a0, a1] = KATY[k];
      let r = 34 + 52 * n.odl[s];
      if (c.tryb === 'fluktuacje') r += Math.sin(t * 7 + a0) * 1.5;
      const d = arcP(RX, RY, r, (a0 + 4) * RAD, (a1 - 4) * RAD);
      luki[k].tlo.setAttribute('d', d);
      const sila = c.hz / N, w = c.tryb === 'wylaczone' ? 1.5 : 2 + 6 * sila;
      luki[k].luk.setAttribute('d', d);
      luki[k].luk.setAttribute('stroke-width', w);
      luki[k].luk.setAttribute('stroke', c.tryb === 'wylaczone' ? K.czer : c.tryb === 'pelna' ? K.zielJ : K.jasny);
      luki[k].luk.setAttribute('opacity', c.tryb === 'wylaczone' ? 0.8 : 0.35 + 0.65 * sila);
      luki[k].luk.setAttribute('stroke-dasharray', c.tryb === 'wylaczone' ? '2 5' : c.tryb === 'fluktuacje' ? '10 3' : '');
      luki[k].luk.setAttribute('stroke-dashoffset', c.tryb === 'fluktuacje' ? -t * 20 : 0);
      // równanie z reaktorem: nacięcia harmonicznej na łuku
      const zn = luki[k].znaczniki;
      while (zn.firstChild) zn.firstChild.remove();
      if (c.tryb === 'rownanie') for (let a = a0 + 12; a < a1 - 6; a += 12) {
        const q = a * RAD;
        el('line', { x1: RX + Math.cos(q) * (r - 7), y1: RY + Math.sin(q) * (r - 7), x2: RX + Math.cos(q) * (r + 7), y2: RY + Math.sin(q) * (r + 7), stroke: K.zielJ, 'stroke-width': 1 }, zn);
      }
      hzEt[k].textContent = c.tryb === 'wylaczone' ? 'WYŁ.' : `${Math.round(c.hz)} Hz`;
      hzEt[k].setAttribute('fill', c.tryb === 'wylaczone' ? K.czerJ : K.jasny);
    }

    // odczyty burt
    const NAZWY_TRYBOW = { nominalny: 'NOMINALNY', fluktuacje: 'FLUKTUACJE', rownanie: 'RÓWNANIE Z REAKTOREM', pelna: 'PEŁNA MOC', wylaczone: 'WYŁĄCZONE' };
    for (const s of ['L', 'P']) {
      const b = burty[s], st = O.strony[s];
      b.led.setAttribute('fill', st.aktywne ? K.zielJ : K.czerJ);
      for (const [sk, k] of [[b.przod, s === 'L' ? 'LP' : 'PP'], [b.tyl, s === 'L' ? 'LT' : 'PT']]) {
        const c = O.cwiartki[k];
        sk.wart.textContent = c.tryb === 'wylaczone' ? '— Hz' : `${Math.round(c.hz)} Hz`;
        const ile = Math.round(c.hz / N * 24), zad = Math.round(c.hzZadane / N * 24);
        sk.seg.forEach((r, i) => r.setAttribute('fill', i < ile ? (c.tryb === 'pelna' ? K.zielJ : K.jasny) : i < zad && c.tryb !== 'wylaczone' ? K.linia : K.siat));
      }
      b.odl.textContent = `${fmt(st.odl_m, 1)} m`;
      b.tryb.textContent = NAZWY_TRYBOW[st.tryb];
      b.tryb.setAttribute('fill', st.tryb === 'wylaczone' ? K.czerJ : st.tryb === 'pelna' ? K.zielJ : K.biel);
      b.pob.textContent = `${fmt(st.pobor * 100, 1)}%`;
      b.och.textContent = proc(st.ochrona);
      b.och.setAttribute('fill', st.ochrona < 0.25 ? K.czerJ : K.biel);
      for (const l of b.lampki) {
        const on = n[s][l.t], kol = l.t === 'wylacz' || l.t === 'pelna' ? K.czerJ : K.zielJ;
        l.l.setAttribute('stroke', on ? kol : K.siat); l.l.setAttribute('fill', on ? 'rgba(255,255,255,.04)' : 'none');
        l.e.setAttribute('fill', on ? kol : K.linia);
      }
    }

    // ikony
    const baza = D.reaktor ?? null, obc = baza == null ? null : baza + O.pobor;
    const ust = (k, tekst, stan) => {
      ikony[k].w.textContent = tekst;
      const kol = stan === 'zle' ? K.czerJ : stan === 'ok' ? K.zielJ : K.jasny;
      ikony[k].ksz.setAttribute('stroke', kol);
      ikony[k].w.setAttribute('fill', stan === 'zle' ? K.czerJ : K.biel);
    };
    ust('reaktor', proc(obc), obc == null ? '' : obc > 1 ? (Math.sin(t * 8) > 0 ? 'zle' : '') : obc > 0.9 ? 'zle' : 'ok');
    ust('pobor', `${fmt(O.pobor * 100, 1)}%`, '');
    const rak = Math.min(O.strony.L.ochrona, O.strony.P.ochrona);
    ust('rakiety', proc(rak), rak < 0.25 ? 'zle' : rak > 0.6 ? 'ok' : '');
    ust('kadlub', proc(D.kadlub), D.kadlub == null ? '' : D.kadlub < 0.4 ? 'zle' : 'ok');
    const wrog = (D.radar?.kontakty || []).filter((k) => k.typ === 'wrog').length;
    ust('kontakty', D.radar ? String(wrog) : '—', wrog ? (Math.sin(t * 6) > 0 ? 'zle' : '') : 'ok');
    ust('wyrownaj', 'Hz =', sterowanie ? '' : '');
    ust('zasieg', zasiegPol ? '½' : '1/1', '');
    for (const k of ['wyrownaj', 'zasieg']) ikony[k].r.setAttribute('opacity', k === 'wyrownaj' && !sterowanie ? 0.35 : 1);

    requestAnimationFrame(klatka);
  }
  requestAnimationFrame(klatka);
  ustaw({});

  return { ustaw, zatrzymaj: () => { zywy = false; }, nastawy: () => nastawy, oblicz: () => obliczOslony(nastawy, t) };
}

// Tło za szybami kokpitu: gwiazdy dryfujące powoli w bok (płótno na cały rodzic).
export function gwiazdyZaSzyba(cv) {
  const cx = cv.getContext('2d');
  const gw = Array.from({ length: 400 }, () => ({ x: Math.random(), y: Math.random(), z: Math.random() }));
  let zywy = true;
  function klatka() {
    if (!zywy) return;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    cx.clearRect(0, 0, w, h);
    for (const s of gw) { s.x -= 0.00002 + s.z * 0.00004; if (s.x < 0) s.x = 1; cx.fillStyle = `rgba(220,235,255,${0.3 + s.z * 0.7})`; cx.fillRect(s.x * w, s.y * h, 1 + s.z * 1.2, 1 + s.z * 1.2); }
    requestAnimationFrame(klatka);
  }
  klatka();
  return () => { zywy = false; };
}
