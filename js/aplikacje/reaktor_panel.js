// Pulpit głównego reaktora Kom'rka: ekran w wycięciach ramki assets/wnetrza/reaktor-panel-ramka.webp (układ 1376×768)
// i kontrolki samej ramki — każda coś robi:
//   suwaki zewnętrzne: Hz rdzeni — lewy górny R1, prawy górny R2, lewy dolny R3, prawy dolny R4;
//   suwaki wewnętrzne: podział mocy — lewy: napęd, prawy: osłony i broń (reszta idzie na systemy pokładowe);
//   pokrętła: chłodzenie pary rdzeni — lewe R1+R3, prawe R2+R4 (chłodniej, ale chłodzenie zjada moc);
//   przełączniki (w każdej czwórce od lewej): 1 pierwszy rdzeń pary wł./wył., 2 drugi rdzeń pary, 3 tłumienie pary,
//           4 awaryjny zrzut ciepła pary;
//   przyciski: 1 równaj Hz rdzeni, 2 maksymalna moc, 3 reset reaktora, 4 automatyczny program regeneracyjny.
// Ekran: rury ramki to obieg — w kołach rdzenie R1–R4 i rdzeń główny, między rurami przebiegi Hz i odczyty.
// Boczne okna i kwadraty przy przyciskach: ikony; dolny język ramki: komunikaty (program regeneracyjny, alarmy).
// Panel rysuje i przyjmuje ruchy kontrolek; nastawy zapisuje wywołujący (opcje.zmiana) — aplikacja Reaktor na serwerze
// (api/?a=kokpit_reaktor), podgląd gm/reaktor-panel.html u siebie. Mechanika: obliczReaktor() niżej, jej część
// potrzebna serwerowi (moc reaktora) także w api/kokpit.php (kokpit_moc_reaktora) — zmiana tu = zmiana tam.

const NS = 'http://www.w3.org/2000/svg';
let licznikPaneli = 0;

export const RAMKA_REAKTOR = new URL('../../assets/wnetrza/reaktor-panel-ramka.webp', import.meta.url).href;

// ---------- mechanika reaktora ----------
// Rdzeń: moc = Hz/HZ_MAKS · (tłumienie 0,6) · (maks. moc 1,25) · (przegrzany 0,7); wyłączony: 0.
// Temperatura rdzenia (°C) = 30 + 75 · (Hz/HZ_MAKS)^1,5 · (maks. 1,3) · (tłumienie 0,7) − 30 · chłodzenie − (zrzut 25).
// Ponad TEMP_PRZEGRZANIE rdzeń dławi się (moc ×0,7). Chłodzenie kosztuje 0,03 · pokrętło na parę, zrzut ciepła 0,04.
// Moc reaktora = średnia rdzeni − koszt chłodzenia, × 0,85 w programie regeneracyjnym, × rozruch po resecie (0→1 w RESET_S).
// Stabilność = 1 − rozrzut Hz włączonych rdzeni / 600 − przegrzanie − 0,1 przy maks. mocy − 0,05 za każdy wyłączony rdzeń
// + 0,05 za każdą tłumioną parę; w programie regeneracyjnym 1. Podział: napęd i osłony+broń (gdy razem > 1 — skalowane),
// reszta na systemy. Program regeneracyjny trwa REGEN_S: rdzenie na HZ_NOM, potem nastawy wracają do nominalnych.
export const REAKTOR = { HZ_MAKS: 1200, HZ_NOM: 900, RESET_S: 20, REGEN_S: 60, TEMP_OSTRZEZENIE: 85, TEMP_PRZEGRZANIE: 100 };
export const RDZENIE = { R1: 'L', R2: 'P', R3: 'L', R4: 'P' };
export const PARY = { L: ['R1', 'R3'], P: ['R2', 'R4'] };
export const NASTAWY_DOMYSLNE = () => ({ hz: { R1: 900, R2: 900, R3: 900, R4: 900 }, wl: { R1: true, R2: true, R3: true, R4: true },
  podzial: { naped: 0.5, oslony: 0.3 }, chlodz: { L: 0.5, P: 0.5 }, tlum: { L: false, P: false }, zrzut: { L: false, P: false },
  maks: false, regen: false, regen_od: 0, reset_od: 0 });
const ETAPY_REGEN = [[0, 'Odłączanie obciążeń pomocniczych'], [10, 'Kalibracja rdzeni R1–R4 do 900 Hz'], [24, 'Płukanie obiegu pierwotnego'],
  [38, 'Synchronizacja faz rdzeni'], [50, 'Ponowne przyłączanie obciążeń']];

const ogr = (v, a, b) => Math.max(a, Math.min(b, v));
export function poprawNastawy(n) {
  const d = NASTAWY_DOMYSLNE(), w = { hz: {}, wl: {}, podzial: {}, chlodz: {}, tlum: {}, zrzut: {} };
  for (const k in d.hz) {
    w.hz[k] = Math.round(ogr(Number(n?.hz?.[k] ?? d.hz[k]) || 0, 0, REAKTOR.HZ_MAKS) / 10) * 10;
    w.wl[k] = n?.wl?.[k] == null ? d.wl[k] : !!n.wl[k];
  }
  for (const k of ['naped', 'oslony']) w.podzial[k] = Math.round(ogr(Number(n?.podzial?.[k] ?? d.podzial[k]) || 0, 0, 1) * 1000) / 1000;
  for (const s of ['L', 'P']) {
    w.chlodz[s] = Math.round(ogr(Number(n?.chlodz?.[s] ?? d.chlodz[s]) || 0, 0, 1) * 1000) / 1000;
    w.tlum[s] = !!n?.tlum?.[s];
    w.zrzut[s] = !!n?.zrzut?.[s];
  }
  w.regen = !!n?.regen;
  w.maks = !!n?.maks && !w.regen;
  w.regen_od = Number(n?.regen_od) || 0;
  w.reset_od = Number(n?.reset_od) || 0;
  return w;
}

// teraz: sekundy zegara serwera (reset i program regeneracyjny liczą się od zapisanych chwil).
export function obliczReaktor(nastawy, teraz) {
  const n = poprawNastawy(nastawy), N = REAKTOR.HZ_MAKS;
  const regenIle = n.regen ? teraz - n.regen_od : Infinity;
  const regen = n.regen && regenIle >= 0 && regenIle < REAKTOR.REGEN_S;
  const resetIle = n.reset_od ? teraz - n.reset_od : Infinity;
  const rozruch = resetIle >= 0 && resetIle < REAKTOR.RESET_S ? resetIle / REAKTOR.RESET_S : 1;
  const rdzenie = {};
  let suma = 0, wlaczone = 0;
  for (const [k, s] of Object.entries(RDZENIE)) {
    const wl = n.wl[k], hz = regen ? REAKTOR.HZ_NOM : n.hz[k], f = hz / N, tl = n.tlum[s];
    let temp = 30 + 75 * f ** 1.5 * (n.maks ? 1.3 : 1) * (tl ? 0.7 : 1) * rozruch - 30 * n.chlodz[s] - (n.zrzut[s] ? 25 : 0);
    if (!wl) temp = 22 - 12 * n.chlodz[s] - (n.zrzut[s] ? 6 : 0);
    temp = Math.max(8, temp);
    const przegrzany = wl && temp > REAKTOR.TEMP_PRZEGRZANIE;
    const moc = wl ? f * (tl ? 0.6 : 1) * (n.maks ? 1.25 : 1) * (przegrzany ? 0.7 : 1) * rozruch : 0;
    rdzenie[k] = { wl, hz: wl ? hz * (0.2 + 0.8 * rozruch) : 0, hzZadane: n.hz[k], temp, moc, przegrzany };
    suma += moc;
    if (wl) wlaczone++;
  }
  const pary = {};
  let koszt = 0;
  for (const s of ['L', 'P']) {
    const [a, b] = PARY[s], czynna = n.wl[a] || n.wl[b];
    const k = czynna ? 0.03 * n.chlodz[s] + (n.zrzut[s] ? 0.04 : 0) : 0;
    koszt += k;
    pary[s] = { czynna, koszt: k, temp: Math.max(rdzenie[a].temp, rdzenie[b].temp), przegrzana: rdzenie[a].przegrzany || rdzenie[b].przegrzany };
  }
  const moc = Math.max(0, (suma / 4) * (regen ? 0.85 : 1) - koszt * rozruch);
  const hzWl = Object.values(rdzenie).filter((r) => r.wl).map((r) => r.hz);
  const rozrzut = hzWl.length ? Math.max(...hzWl) - Math.min(...hzWl) : 0;
  const tempMaks = Math.max(...Object.values(rdzenie).map((r) => r.temp));
  let stab = 1 - rozrzut / 600 - Object.values(rdzenie).reduce((s, r) => s + Math.max(0, r.temp - 90) / 60, 0)
    - (n.maks ? 0.1 : 0) - 0.05 * (4 - wlaczone) + 0.05 * ((n.tlum.L ? 1 : 0) + (n.tlum.P ? 1 : 0));
  if (regen) stab = 1;
  stab = wlaczone ? ogr(stab, 0, 1) : 0;
  let a = n.podzial.naped, b = n.podzial.oslony;
  if (a + b > 1) { const s = a + b; a /= s; b /= s; }
  const stan = !wlaczone ? 'wylaczony' : rozruch < 1 ? 'rozruch' : regen ? 'regeneracja' : Object.values(pary).some((p) => p.przegrzana) ? 'przegrzanie' : n.maks ? 'maks' : 'nominalny';
  return { nastawy: n, rdzenie, pary, moc, koszt, rozrzut, stab, tempMaks, wlaczone, rozruch, regen, regenIle, stan,
    podzial: { naped: moc * a, oslony: moc * b, systemy: moc * (1 - a - b), a, b } };
}

// ---------- kontrolki ramki (piksele obrazu ramki) ----------
// Suwak: uchwyt [x0, x1] × [y0, y1] (z cieniem), środek uchwytu w obrazie yObr, wartość 1 w yMax, 0 w yMin.
// `latka`: przesunięcie w pionie pasa toru, którym zasłaniamy uchwyt z obrazu.
const SUWAKI = [
  { k: 'R1', x0: 61, x1: 127, y0: 100, y1: 120, yObr: 108, yMax: 108, yMin: 322, latka: -20, opis: 'Suwak: Hz rdzenia R1' },
  { k: 'R2', x0: 1254, x1: 1316, y0: 100, y1: 120, yObr: 108, yMax: 108, yMin: 322, latka: -20, opis: 'Suwak: Hz rdzenia R2' },
  { k: 'R3', x0: 61, x1: 127, y0: 449, y1: 469, yObr: 458, yMax: 458, yMin: 651, latka: -20, opis: 'Suwak: Hz rdzenia R3' },
  { k: 'R4', x0: 1254, x1: 1316, y0: 449, y1: 469, yObr: 458, yMax: 458, yMin: 651, latka: -20, opis: 'Suwak: Hz rdzenia R4' },
  { k: 'naped', x0: 231, x1: 298, y0: 178, y1: 198, yObr: 187, yMax: 150, yMin: 320, latka: -22, opis: 'Suwak: moc reaktora na napęd' },
  { k: 'oslony', x0: 1078, x1: 1145, y0: 178, y1: 198, yObr: 187, yMax: 150, yMin: 320, latka: -22, opis: 'Suwak: moc reaktora na osłony i broń' },
];
const POKRETLA = [
  { s: 'L', cx: 102, cy: 390, r: 18, opis: 'Pokrętło: chłodzenie rdzeni R1 i R3 (zjada moc)' },
  { s: 'P', cx: 1273, cy: 390, r: 18, opis: 'Pokrętło: chłodzenie rdzeni R2 i R4 (zjada moc)' },
];
const FUNKCJE = ['wl1', 'wl2', 'tlum', 'zrzut'];
const PRZELACZNIKI = [
  ...[178, 223, 269, 315].map((x, i) => ({ s: 'L', f: FUNKCJE[i], x })),
  ...[1061, 1107, 1153, 1198].map((x, i) => ({ s: 'P', f: FUNKCJE[i], x })),
].map((p) => {
  const [a, b] = PARY[p.s];
  const opis = { wl1: `rdzeń ${a} wł./wył.`, wl2: `rdzeń ${b} wł./wył.`, tlum: `tłumienie rdzeni ${a} i ${b}`, zrzut: `awaryjny zrzut ciepła ${a} i ${b}` }[p.f];
  return { ...p, rdzen: p.f === 'wl1' ? a : p.f === 'wl2' ? b : null, y: 677, w: 28, h: 50, opis: `Przełącznik: ${opis}` };
});
const DIODY = { L: { czer: [68, 381], ziel: [68, 404] }, P: { ziel: [1307, 380], czer: [1307, 405] } };
// Przyciski: lico [x0, x1] × [y0, y1], dioda (pasek) w lewym górnym rogu; `zaslon` — prostokąt napisu do poprawienia.
const PRZYCISKI = [
  { k: 'rownaj', x0: 465, x1: 541, y0: 520, y1: 598, opis: 'Przycisk 1: równaj Hz wszystkich rdzeni' },
  { k: 'maks', x0: 587, x1: 665, y0: 520, y1: 598, opis: 'Przycisk 2: maksymalna moc (grzeje rdzenie, obniża stabilność)',
    zaslon: [593, 541, 68, 40], napis: ['MAKSYMALNA', 'MOC'] },
  { k: 'reset', x0: 709, x1: 789, y0: 520, y1: 598, opis: 'Przycisk 3: reset głównego reaktora (nastawy nominalne, rozruch 20 s)' },
  { k: 'regen', x0: 831, x1: 910, y0: 520, y1: 598, opis: 'Przycisk 4: automatyczny program regeneracyjny (60 s)',
    zaslon: [837, 538, 69, 43], napis: ['AUTOMATYCZNY', 'PROGRAM', 'REGENERACYJNY'] },
];

const K = { tlo0: '#121517', tlo1: '#07090a', siat: '#262c2f', linia: '#4f585d', srebro: '#8d969b', jasny: '#c9d0d4', biel: '#e6ebee',
  czer: '#b8322b', czerJ: '#ff5b4f', ziel: '#3fae50', zielJ: '#8dff9a', stal: '#1a1e20', zolty: '#ffc35a', krem: '#e2d7ab' };
const NAPIS_RAMKI = 'Bahnschrift, "DIN Alternate", "Arial Narrow", "Roboto Condensed", sans-serif';

export function utworzPanelReaktora(svg, opcje = {}) {
  const p = `rp${++licznikPaneli}-`;
  svg.setAttribute('viewBox', '0 0 1376 768');
  const el = (tag, at = {}, rodzic = svg, tekst) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (tekst != null) e.textContent = tekst; rodzic.appendChild(e); return e; };
  const g = (rodzic, at = {}) => el('g', at, rodzic);
  const txt = (r, x, y, s, at = {}) => el('text', { x, y, fill: K.srebro, 'font-size': 11, 'font-family': 'Consolas, "Lucida Console", monospace', 'letter-spacing': 1, ...at }, r, s);
  const arcP = (cx, cy, r, a0, a1) => `M${cx + Math.cos(a0) * r},${cy + Math.sin(a0) * r} A${r},${r} 0 ${a1 - a0 > Math.PI ? 1 : 0},1 ${cx + Math.cos(a1) * r},${cy + Math.sin(a1) * r}`;
  const proc = (v) => (v == null ? '—' : `${Math.round(v * 100)}%`);
  const stopnie = (v) => `${Math.round(v)}°C`;
  const kolTemp = (v) => (v > REAKTOR.TEMP_PRZEGRZANIE ? K.czerJ : v > REAKTOR.TEMP_OSTRZEZENIE ? K.zolty : K.jasny);

  const defs = el('defs');
  defs.innerHTML = `
    <clipPath id="${p}ekran"><rect x="340" y="110" width="696" height="386"/><rect x="210" y="370" width="124" height="126"/>
      <rect x="1042" y="370" width="124" height="126"/><rect x="294" y="515" width="72" height="75"/><rect x="1009" y="515" width="73" height="75"/></clipPath>
    <linearGradient id="${p}szklo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${K.tlo0}"/><stop offset="1" stop-color="${K.tlo1}"/></linearGradient>
    <pattern id="${p}skan" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="1" fill="rgba(255,255,255,.018)"/></pattern>
    <radialGradient id="${p}odblask" cx="35%" cy="20%" r="70%"><stop offset="0" stop-color="rgba(255,255,255,.05)"/><stop offset="1" stop-color="rgba(255,255,255,0)"/></radialGradient>
    <radialGradient id="${p}plazma"><stop offset="0" stop-color="#d8f4ff" stop-opacity=".55"/><stop offset=".35" stop-color="#6fb7d6" stop-opacity=".22"/><stop offset="1" stop-color="#6fb7d6" stop-opacity="0"/></radialGradient>
    <radialGradient id="${p}zar"><stop offset="0" stop-color="#ffffff" stop-opacity=".35"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
    <linearGradient id="${p}lico" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14171a"/><stop offset="1" stop-color="#0e1114"/></linearGradient>
    <radialGradient id="${p}diodaC"><stop offset="0" stop-color="#ffd0c8"/><stop offset=".35" stop-color="${K.czerJ}"/><stop offset="1" stop-color="${K.czerJ}" stop-opacity="0"/></radialGradient>
    <radialGradient id="${p}diodaZ"><stop offset="0" stop-color="#e8ffe8"/><stop offset=".35" stop-color="${K.zielJ}"/><stop offset="1" stop-color="${K.zielJ}" stop-opacity="0"/></radialGradient>`;
  const ekran = g(svg, { 'clip-path': `url(#${p}ekran)` });
  el('rect', { x: 200, y: 100, width: 980, height: 500, fill: `url(#${p}szklo)` }, ekran);

  // ================= ekran: rdzeń główny =================
  const MX = 687.5, MY = 314;
  const E = g(ekran);
  const plazma = el('circle', { cx: MX, cy: MY, r: 64, fill: `url(#${p}plazma)` }, E);
  for (let d = 0; d < 360; d += 10) {
    const a = (d - 90) * Math.PI / 180, dl = d % 30 ? 3 : 6;
    el('line', { x1: MX + Math.cos(a) * 64, y1: MY + Math.sin(a) * 64, x2: MX + Math.cos(a) * (64 - dl), y2: MY + Math.sin(a) * (64 - dl), stroke: d % 30 ? K.siat : K.linia }, E);
  }
  const mocTlo = el('path', { d: arcP(MX, MY, 55, 135 * Math.PI / 180, 405 * Math.PI / 180), fill: 'none', stroke: K.siat, 'stroke-width': 5 }, E);
  const mocLuk = el('path', { fill: 'none', stroke: K.jasny, 'stroke-width': 5 }, E);
  const wiry = [0, 1, 2].map((i) => el('path', { d: arcP(MX, MY, 24 + i * 9, 0, 1.6 + i * 0.5), fill: 'none', stroke: '#9fd6ee', 'stroke-width': 1.2, 'stroke-linecap': 'round', opacity: 0.5 }, E));
  txt(E, MX, MY - 22, 'RDZEŃ GŁÓWNY', { 'font-size': 7, 'text-anchor': 'middle', fill: K.linia, 'letter-spacing': 1.5 });
  const mocTxt = txt(E, MX, MY + 8, '', { 'font-size': 24, 'text-anchor': 'middle', fill: K.biel, 'letter-spacing': 0 });
  const stanTxt = txt(E, MX, MY + 26, '', { 'font-size': 8, 'text-anchor': 'middle', fill: K.jasny, 'letter-spacing': 1.5 });
  void mocTlo;

  // ================= ekran: rdzenie R1–R4 w kołach =================
  const KOLA = { R1: [452.5, 206], R2: [922.5, 206], R3: [452.5, 413.5], R4: [922.5, 413.5] };
  const kola = {};
  for (const [k, [x, y]] of Object.entries(KOLA)) {
    const r = g(E);
    const zar = el('circle', { cx: x, cy: y, r: 28, fill: `url(#${p}zar)`, opacity: 0 }, r);
    el('circle', { cx: x, cy: y, r: 24, fill: 'none', stroke: K.siat, 'stroke-width': 4 }, r);
    const luk = el('path', { fill: 'none', stroke: K.jasny, 'stroke-width': 4 }, r);
    txt(r, x, y - 8, k, { 'font-size': 8, 'text-anchor': 'middle', fill: K.linia });
    const hz = txt(r, x, y + 5, '', { 'font-size': 11, 'text-anchor': 'middle', fill: K.biel, 'letter-spacing': 0 });
    const t = txt(r, x, y + 15, '', { 'font-size': 7, 'text-anchor': 'middle', fill: K.srebro, 'letter-spacing': 0.5 });
    kola[k] = { x, y, zar, luk, hz, t };
  }

  // ================= ekran: odczyty rdzeni w narożnikach i pary w bocznych pasach =================
  const NAROZNIKI = { R1: [349, 120], R2: [962, 120], R3: [349, 424], R4: [962, 424] }; // szerokość 64: obok kół rdzeni
  const narozniki = {};
  for (const [k, [x, y]] of Object.entries(NAROZNIKI)) {
    const r = g(E);
    const led = el('circle', { cx: x + 5, cy: y + 10, r: 3.5 }, r);
    txt(r, x + 12, y + 14, `RDZEŃ ${k}`, { 'font-size': 9, fill: K.jasny });
    el('line', { x1: x, y1: y + 21, x2: x + 64, y2: y + 21, stroke: K.linia }, r);
    txt(r, x, y + 37, 'TEMP', { 'font-size': 8 });
    const temp = txt(r, x + 64, y + 37, '', { 'font-size': 11, 'text-anchor': 'end', fill: K.biel, 'letter-spacing': 0 });
    const pasek = [];
    for (let i = 0; i < 16; i++) pasek.push(el('rect', { x: x + i * 4, y: y + 42, width: 3, height: 6, fill: K.siat }, r));
    txt(r, x, y + 62, 'MOC', { 'font-size': 8 });
    const moc = txt(r, x + 64, y + 62, '', { 'font-size': 11, 'text-anchor': 'end', fill: K.biel, 'letter-spacing': 0 });
    narozniki[k] = { led, temp, pasek, moc };
  }
  const BOKI = { L: 354, P: 938 }; // pas 84 px; nad y 241 i pod 378 wchodzą koła rdzeni
  const boki = {};
  for (const [s, x] of Object.entries(BOKI)) {
    const r = g(E), y = 216, [a, b] = PARY[s];
    const xt = s === 'L' ? x - 5 : x + 27; // obok koła rdzenia
    txt(r, xt, y + 10, `PARA ${a}·${b}`, { 'font-size': 9, fill: K.jasny });
    el('line', { x1: xt, y1: y + 16, x2: xt + 63, y2: y + 16, stroke: K.linia }, r);
    txt(r, x, y + 34, 'CHŁODZENIE', { 'font-size': 8 });
    const chl = txt(r, x + 84, y + 34, '', { 'font-size': 10, 'text-anchor': 'end', fill: K.biel, 'letter-spacing': 0 });
    const chlSeg = [];
    for (let i = 0; i < 16; i++) chlSeg.push(el('rect', { x: x + i * 5.25, y: y + 39, width: 4, height: 6, fill: K.siat }, r));
    txt(r, x, y + 60, 'KOSZT', { 'font-size': 8 });
    const koszt = txt(r, x + 84, y + 60, '', { 'font-size': 10, 'text-anchor': 'end', fill: K.biel, 'letter-spacing': 0 });
    txt(r, x, y + 76, 'TEMP. MAKS', { 'font-size': 8 });
    const tmaks = txt(r, x + 84, y + 76, '', { 'font-size': 10, 'text-anchor': 'end', fill: K.biel, 'letter-spacing': 0 });
    el('line', { x1: x, y1: y + 84, x2: x + 84, y2: y + 84, stroke: K.siat }, r);
    // lampki przełączników pary
    const lampki = FUNKCJE.map((f, i) => {
      const yy = y + 96 + i * 17;
      const l = el('rect', { x, y: yy - 9, width: 84, height: 13, rx: 2, fill: 'none', stroke: K.siat }, r);
      const e = txt(r, x + 42, yy + 1, { wl1: `${a} ZASILANIE`, wl2: `${b} ZASILANIE`, tlum: 'TŁUMIENIE', zrzut: 'ZRZUT CIEPŁA' }[f], { 'font-size': 8, 'text-anchor': 'middle', fill: K.linia });
      return { l, e, f };
    });
    boki[s] = { chl, chlSeg, koszt, tmaks, lampki };
  }

  // ================= ekran: wyjście reaktora (górny pas) =================
  txt(E, 470, 132, 'WYJŚCIE REAKTORA', { 'font-size': 9, fill: K.jasny });
  const stabTxt = txt(E, 906, 132, '', { 'font-size': 9, 'text-anchor': 'end', fill: K.jasny });
  for (let i = 0; i <= 8; i++) el('line', { x1: 497 + i * 48, y1: 150, x2: 497 + i * 48, y2: 214, stroke: K.siat, 'stroke-dasharray': '1 3' }, E);
  el('line', { x1: 497, y1: 182, x2: 881, y2: 182, stroke: K.siat }, E);
  const wyjscie = el('path', { fill: 'none', stroke: K.jasny, 'stroke-width': 1.3 }, E);

  // ================= ekran: podział mocy w klinach przy rdzeniu głównym =================
  function klin(x, tytul, kotwica) {
    const r = g(E), prawy = kotwica === 'end';
    txt(r, x, 290, tytul, { 'font-size': 8, 'text-anchor': kotwica, fill: K.jasny });
    const w = txt(r, x, 316, '', { 'font-size': 20, 'text-anchor': kotwica, fill: K.biel, 'letter-spacing': 0 });
    const seg = [];
    for (let i = 0; i < 14; i++) seg.push(el('rect', { x: prawy ? x - 4 - i * 6.5 : x + i * 6.5, y: 324, width: 4, height: 8, fill: K.siat }, r));
    const ud = txt(r, x, 344, '', { 'font-size': 7, 'text-anchor': kotwica, fill: K.srebro, 'letter-spacing': 0.5 });
    return { w, seg, ud };
  }
  const klinNaped = klin(470, 'NAPĘD', 'start'), klinOslony = klin(905, 'OSŁONY · BROŃ', 'end');

  // ================= ekran: przebiegi Hz rdzeni (dolny pas) =================
  const przebiegi = {};
  ['R1', 'R2', 'R3', 'R4'].forEach((k, i) => {
    const y = 412 + i * 21;
    txt(E, 498, y + 3, k, { 'font-size': 8, fill: K.linia });
    el('line', { x1: 516, y1: y, x2: 832, y2: y, stroke: K.siat, 'stroke-dasharray': '1 3' }, E);
    przebiegi[k] = { y, sciezka: el('path', { fill: 'none', stroke: K.jasny, 'stroke-width': 1.1 }, E), hz: txt(E, 880, y + 3, '', { 'font-size': 9, 'text-anchor': 'end', fill: K.biel, 'letter-spacing': 0 }) };
  });

  // ================= ikony: boczne okna i kwadraty przy przyciskach =================
  const IKONY = [
    { k: 'temp', x: 246, y: 400, opis: 'Najgorętszy rdzeń', d: 'M-2,-9 h4 v10 a5,5 0 1,1 -4,0 Z M0,-4 V3' },
    { k: 'chlodz', x: 298, y: 400, opis: 'Średnie chłodzenie rdzeni', d: 'M0,-9 V9 M-8,-5 L8,5 M-8,5 L8,-5 M-3,-8 L0,-5 L3,-8 M-3,8 L0,5 L3,8' },
    { k: 'stab', x: 252, y: 456, opis: 'Stabilność reaktora', d: 'M-9,4 Q-4,-8 0,0 T9,-4 M-9,8 H9' },
    { k: 'rdzenie', x: 298, y: 456, opis: 'Rdzenie włączone', d: 'M-8,-8 h7 v7 h-7 Z M1,-8 h7 v7 h-7 Z M-8,1 h7 v7 h-7 Z M1,1 h7 v7 h-7 Z' },
    { k: 'moc', x: 1078, y: 400, opis: 'Moc reaktora', d: 'M2,-10 L-6,1 H0 L-2,10 L6,-2 H0 Z' },
    { k: 'obc', x: 1130, y: 400, opis: 'Obciążenie reaktora (zapotrzebowanie statku / moc)', d: 'M-9,6 A9,9 0 1,1 9,6 M0,3 L5,-5' },
    { k: 'systemy', x: 1078, y: 456, opis: 'Moc na systemy pokładowe', d: 'M-8,-7 h16 v10 h-16 Z M-4,7 h8 M0,3 v4' },
    { k: 'kadlub', x: 1124, y: 456, opis: 'Stan kadłuba', d: 'M0,-10 L7,4 L4,9 H-4 L-7,4 Z M0,-4 V4' },
  ];
  const ikony = {};
  for (const ik of IKONY) {
    const r = g(ekran, { transform: `translate(${ik.x},${ik.y})` });
    const ksz = el('path', { d: ik.d, fill: 'none', stroke: K.jasny, 'stroke-width': 1.4, 'stroke-linejoin': 'round' }, r);
    const w = txt(r, 0, 24, '', { 'font-size': 10, 'text-anchor': 'middle', fill: K.biel, 'letter-spacing': 0.3 });
    el('title', {}, r, ik.opis);
    ikony[ik.k] = { r, ksz, w };
  }
  // kwadrat lewy: alarm termiczny; prawy: postęp programu regeneracyjnego / rozruchu
  const alarm = g(ekran, { transform: 'translate(330,552)' });
  el('title', {}, alarm, 'Alarm termiczny rdzeni');
  const alarmTlo = el('rect', { x: -26, y: -26, width: 52, height: 52, rx: 4, fill: K.czer, opacity: 0 }, alarm);
  const alarmKsz = el('path', { d: 'M0,-17 L17,13 H-17 Z M0,-6 V4 M0,7 V9', fill: 'none', stroke: K.linia, 'stroke-width': 2, 'stroke-linejoin': 'round' }, alarm);
  const postep = g(ekran, { transform: 'translate(1045.5,552)' });
  el('title', {}, postep, 'Program regeneracyjny / rozruch po resecie');
  el('circle', { r: 20, fill: 'none', stroke: K.siat, 'stroke-width': 4 }, postep);
  const postepLuk = el('path', { fill: 'none', stroke: K.zielJ, 'stroke-width': 4 }, postep);
  const postepTxt = txt(postep, 0, 4, '', { 'font-size': 10, 'text-anchor': 'middle', fill: K.biel, 'letter-spacing': 0 });

  el('rect', { x: 200, y: 100, width: 980, height: 500, fill: `url(#${p}skan)`, 'pointer-events': 'none' }, ekran);
  el('rect', { x: 200, y: 100, width: 980, height: 500, fill: `url(#${p}odblask)`, 'pointer-events': 'none' }, ekran);

  // ================= RAMKA i jej kontrolki =================
  el('image', { href: RAMKA_REAKTOR, x: 0, y: 0, width: 1376, height: 768 });
  const fragment = (rodzic, clip, at = {}) => el('image', { href: RAMKA_REAKTOR, x: 0, y: 0, width: 1376, height: 768, 'clip-path': `url(#${clip})`, ...at }, rodzic);
  const kontrolki = g(svg);
  const napisRamki = (x, y, s, rozm) => el('text', { x, y, fill: K.krem, 'font-size': rozm, 'font-family': NAPIS_RAMKI, 'font-weight': 600,
    'font-stretch': 'condensed', 'text-anchor': 'middle', 'letter-spacing': 0.2, 'pointer-events': 'none' }, kontrolki, s);

  // poprawki napisów ramki: wewnętrzne suwaki mają w obrazie „R3/R4” — zasłaniamy blachą obok i piszemy, co robią
  for (const [x, dx, y0, h] of [[248, -44, 339, 30], [1086, -40, 339, 30]]) {
    defs.insertAdjacentHTML('beforeend', `<clipPath id="${p}blacha${x}"><rect x="${x + dx}" y="${y0}" width="44" height="${h}"/></clipPath>`);
    fragment(g(kontrolki, { transform: `translate(${-dx} 0)` }), `${p}blacha${x}`);
  }
  napisRamki(270, 360, 'NAPĘD', 15);
  napisRamki(1107, 352, 'OSŁONY', 12);
  napisRamki(1107, 365, '+ BROŃ', 10);

  // suwaki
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
  // pokrętła
  const pokretla = POKRETLA.map((k) => {
    defs.insertAdjacentHTML('beforeend', `<clipPath id="${p}pok-${k.s}"><circle cx="${k.cx}" cy="${k.cy}" r="${k.r}"/></clipPath>`);
    el('circle', { cx: k.cx, cy: k.cy, r: k.r, fill: '#1b1d1f' }, kontrolki);
    const obrot = g(kontrolki);
    fragment(obrot, `${p}pok-${k.s}`);
    const traf = el('circle', { cx: k.cx, cy: k.cy, r: k.r + 8, fill: 'transparent' }, kontrolki);
    el('title', {}, traf, k.opis);
    return { ...k, obrot, traf };
  });
  const diody = {};
  for (const s of ['L', 'P']) diody[s] = {
    czer: el('circle', { cx: DIODY[s].czer[0], cy: DIODY[s].czer[1], r: 9, fill: `url(#${p}diodaC)`, 'pointer-events': 'none' }, kontrolki),
    ziel: el('circle', { cx: DIODY[s].ziel[0], cy: DIODY[s].ziel[1], r: 9, fill: `url(#${p}diodaZ)`, 'pointer-events': 'none' }, kontrolki),
  };
  // przełączniki
  const przelaczniki = PRZELACZNIKI.map((q, i) => {
    const id = `${p}prz-${i}`;
    defs.insertAdjacentHTML('beforeend', `<clipPath id="${id}"><rect x="${q.x - 11}" y="${q.y - 19}" width="22" height="38" rx="2"/></clipPath>`);
    const r = g(kontrolki);
    el('rect', { x: q.x - 11, y: q.y - 19, width: 22, height: 38, fill: '#0c0d0e' }, r);
    const klawisz = g(r);
    fragment(klawisz, id);
    const swiatlo = el('rect', { x: q.x - 10, y: q.y - 18, width: 20, height: 17, rx: 2, fill: q.f === 'zrzut' ? K.czerJ : K.zielJ, opacity: 0, 'pointer-events': 'none', style: 'mix-blend-mode:screen' }, r);
    const traf = el('rect', { x: q.x - q.w / 2, y: q.y - q.h / 2, width: q.w, height: q.h, fill: 'transparent' }, r);
    el('title', {}, traf, q.opis);
    return { ...q, klawisz, swiatlo, traf };
  });
  // przyciski: poprawione napisy, dioda, błysk wciśnięcia
  const przyciski = PRZYCISKI.map((b) => {
    const r = g(kontrolki);
    if (b.zaslon) {
      const [x, y, w, hh] = b.zaslon;
      el('rect', { x, y, width: w, height: hh, rx: 2, fill: `url(#${p}lico)` }, r);
      const sr = x + w / 2, rozm = b.napis.length > 2 ? 8.6 : 11, krok = b.napis.length > 2 ? 11 : 13;
      b.napis.forEach((s, i) => napisRamki(sr, y + 12 + i * krok + (b.napis.length > 2 ? 0 : 2), s, rozm));
    }
    const dioda = el('rect', { x: b.x0 + 9, y: 524, width: 18, height: 6, rx: 3, fill: K.czerJ, opacity: 0, 'pointer-events': 'none', style: 'mix-blend-mode:screen' }, r);
    const blysk = el('rect', { x: b.x0 + 3, y: b.y0 + 3, width: b.x1 - b.x0 - 6, height: b.y1 - b.y0 - 6, rx: 4, fill: '#000', opacity: 0, 'pointer-events': 'none' }, r);
    const traf = el('rect', { x: b.x0, y: b.y0, width: b.x1 - b.x0, height: b.y1 - b.y0, rx: 4, fill: 'transparent' }, r);
    el('title', {}, traf, b.opis);
    return { ...b, dioda, blysk, traf, wcisniety: 0 };
  });
  // dolny język ramki: komunikaty
  const kom = [0, 1, 2].map((i) => txt(kontrolki, 500, 662 + i * 18, '', { 'font-size': 11, fill: K.zielJ, 'letter-spacing': 0.5, 'pointer-events': 'none' }));

  // ---------- stan i sterowanie ----------
  let D = {}, nastawy = NASTAWY_DOMYSLNE(), sterowanie = false, zywy = true, t = 0, poprzedni = performance.now();
  let przesuniecieZegara = Date.now() / 1000 - performance.now() / 1000, konczeRegen = false;
  const teraz = () => performance.now() / 1000 + przesuniecieZegara;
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
    const v = ogr((s.yMin - pt.y) / (s.yMin - s.yMax), 0, 1);
    if (RDZENIE[s.k]) n.hz[s.k] = v * REAKTOR.HZ_MAKS; else n.podzial[s.k] = v;
  }));
  for (const k of pokretla) {
    przeciagaj(k.traf, (pt) => ({ y: pt.y, v: nastawy.chlodz[k.s] }), (pt, st) => zmien((n) => { n.chlodz[k.s] = ogr(st.v + (st.y - pt.y) / 120, 0, 1); }));
    k.traf.addEventListener('wheel', (ev) => { if (!sterowanie) return; ev.preventDefault(); zmien((n) => { n.chlodz[k.s] = ogr(n.chlodz[k.s] - Math.sign(ev.deltaY) * 0.05, 0, 1); }); }, { passive: false });
  }
  for (const q of przelaczniki) q.traf.addEventListener('click', () => zmien((n) => {
    if (q.rdzen) n.wl[q.rdzen] = !n.wl[q.rdzen];
    else n[q.f][q.s] = !n[q.f][q.s];
  }));
  for (const b of przyciski) b.traf.addEventListener('click', () => {
    if (!sterowanie) return;
    b.wcisniety = 1;
    const T = teraz();
    zmien((n) => {
      if (b.k === 'rownaj') {
        const wl = Object.keys(n.hz).filter((k) => n.wl[k]), zb = wl.length ? wl : Object.keys(n.hz);
        const sr = zb.reduce((s, k) => s + n.hz[k], 0) / zb.length;
        for (const k of zb) n.hz[k] = sr;
      } else if (b.k === 'maks') { if (!obliczReaktor(n, T).regen) n.maks = !n.maks; }
      else if (b.k === 'reset') Object.assign(n, NASTAWY_DOMYSLNE(), { reset_od: T });
      else if (b.k === 'regen') {
        const trwa = obliczReaktor(n, T).regen;
        n.regen = !trwa; n.regen_od = trwa ? 0 : T; if (!trwa) n.maks = false;
      }
    });
  });

  function ustaw(dane) {
    D = dane || {};
    sterowanie = !!D.sterowanie;
    if (D.nastawy) nastawy = poprawNastawy(D.nastawy);
    if (D.teraz != null) przesuniecieZegara = D.teraz - performance.now() / 1000;
    svg.classList.toggle('kokpit-tylko-odczyt', !sterowanie);
    for (const x of [...suwaki, ...pokretla]) x.traf.style.cursor = sterowanie ? 'ns-resize' : 'default';
    for (const x of [...przelaczniki, ...przyciski]) x.traf.style.cursor = sterowanie ? 'pointer' : 'default';
  }

  function komunikaty(R) {
    const n = R.nastawy, w = [];
    if (R.stan === 'rozruch') w.push([`RESET: ROZRUCH RDZENI ${Math.round(R.rozruch * 100)}%`, K.zolty]);
    if (R.regen) {
      const i = ETAPY_REGEN.findLastIndex(([od]) => R.regenIle >= od);
      w.push([`PROGRAM REGENERACYJNY ${i + 1}/${ETAPY_REGEN.length} · ${Math.ceil(REAKTOR.REGEN_S - R.regenIle)} s`, K.zielJ]);
      w.push([`> ${ETAPY_REGEN[i][1]}`, K.zielJ]);
    } else if (n.regen) w.push(['PROGRAM REGENERACYJNY ZAKOŃCZONY', K.zielJ]);
    for (const [k, r] of Object.entries(R.rdzenie)) if (r.przegrzany) w.push([`${k} PRZEGRZANY ${stopnie(r.temp)} — chłodzenie lub zrzut ciepła`, K.czerJ]);
    const wyl = Object.keys(R.rdzenie).filter((k) => !R.rdzenie[k].wl);
    if (wyl.length && wyl.length < 4) w.push([`${wyl.length > 1 ? 'RDZENIE' : 'RDZEŃ'} ${wyl.join(', ')} WYŁĄCZON${wyl.length > 1 ? 'E' : 'Y'}`, K.zolty]);
    if (!R.wlaczone) w.push(['WSZYSTKIE RDZENIE WYŁĄCZONE', K.czerJ]);
    if (R.rozrzut >= 150 && !R.regen) w.push([`ROZBIEŻNOŚĆ Hz ${Math.round(R.rozrzut)} Hz — równaj Hz rdzeni`, K.zolty]);
    if (n.maks) w.push(['MAKSYMALNA MOC: rdzenie grzeją się szybciej', K.zolty]);
    for (const s of ['L', 'P']) if (n.zrzut[s] && R.pary[s].czynna) w.push([`ZRZUT CIEPŁA ${PARY[s].join('·')} — zjada moc`, K.zolty]);
    const obc = obciazenie(R);
    if (obc != null && obc > 1) w.push([`PRZECIĄŻENIE: statek potrzebuje ${obc > 9.99 ? '>999%' : proc(obc)} mocy`, K.czerJ]);
    if (!w.length) w.push(['REAKTOR NOMINALNY · wszystkie parametry w normie', K.zielJ]);
    if (!sterowanie && w.length < 3) w.push(['Podgląd: reaktorem steruje właściciel lub kapitan', K.srebro]);
    return w.slice(0, 3);
  }
  const obciazenie = (R) => (D.zapotrzebowanie == null ? null : R.moc > 0.01 ? D.zapotrzebowanie / R.moc : Infinity);

  function fala(x0, x1, y, amp, okresy, faza, szum = 0) {
    let d = '';
    for (let x = x0; x <= x1; x += 3) {
      const u = (x - x0) / (x1 - x0);
      const v = Math.sin(u * okresy * Math.PI * 2 + faza) + (szum ? (Math.sin(u * 91 + t * 13) * Math.sin(u * 37 - t * 7)) * szum : 0);
      d += `${x === x0 ? 'M' : 'L'}${x},${(y - v * amp).toFixed(1)}`;
    }
    return d;
  }

  function klatka(chwila) {
    if (!zywy) return;
    const dt = Math.min(0.1, (chwila - poprzedni) / 1000); poprzedni = chwila; t += dt;
    const T = teraz(), R = obliczReaktor(nastawy, T), n = R.nastawy, N = REAKTOR.HZ_MAKS;

    // koniec programu regeneracyjnego: nastawy nominalne (robi to panel, który ma sterowanie)
    if (n.regen && !R.regen && R.regenIle >= REAKTOR.REGEN_S && sterowanie && !konczeRegen) {
      konczeRegen = true;
      zmien((m) => { m.regen = false; m.regen_od = 0; for (const k in m.hz) { m.hz[k] = REAKTOR.HZ_NOM; m.wl[k] = true; } m.tlum = { L: false, P: false }; m.zrzut = { L: false, P: false }; });
    }
    if (!n.regen) konczeRegen = false;

    // kontrolki ramki
    for (const s of suwaki) {
      const v = RDZENIE[s.k] ? n.hz[s.k] / N : n.podzial[s.k];
      const dy = s.yMin - v * (s.yMin - s.yMax) - s.yObr;
      s.uchwyt.setAttribute('transform', `translate(0 ${dy})`);
      s.latka.setAttribute('display', Math.abs(dy) > 0.5 ? '' : 'none');
    }
    for (const k of pokretla) k.obrot.setAttribute('transform', `rotate(${(n.chlodz[k.s] - 0.5) * 270} ${k.cx} ${k.cy})`);
    for (const q of przelaczniki) {
      const on = q.rdzen ? n.wl[q.rdzen] : n[q.f][q.s];
      q.klawisz.setAttribute('transform', on ? `translate(0 ${2 * q.y}) scale(1 -1)` : '');
      q.swiatlo.setAttribute('opacity', on ? 0.45 + 0.1 * Math.sin(t * 3) : 0);
    }
    for (const s of ['L', 'P']) {
      const pr = R.pary[s], zla = pr.przegrzana || n.zrzut[s];
      diody[s].ziel.setAttribute('opacity', pr.czynna && !pr.przegrzana ? 0.9 : 0.05);
      diody[s].czer.setAttribute('opacity', zla ? 0.55 + 0.4 * Math.max(0, Math.sin(t * 5)) : 0.05);
    }
    for (const b of przyciski) {
      const on = b.k === 'maks' ? n.maks : b.k === 'regen' ? R.regen : b.k === 'reset' ? R.stan === 'rozruch' : b.k === 'rownaj' ? R.rozrzut >= 150 : false;
      const migaj = b.k === 'rownaj' || b.k === 'reset';
      b.dioda.setAttribute('opacity', on ? (migaj ? 0.4 + 0.5 * Math.max(0, Math.sin(t * 4)) : 0.85) : 0);
      b.wcisniety = Math.max(0, b.wcisniety - dt * 5);
      b.blysk.setAttribute('opacity', b.wcisniety * 0.45);
      b.traf.setAttribute('opacity', sterowanie ? 1 : 0.5);
    }

    // rdzeń główny
    const skala = R.moc / 1.25;
    mocLuk.setAttribute('d', skala > 0.002 ? arcP(MX, MY, 55, 135 * Math.PI / 180, (135 + 270 * Math.min(1, skala)) * Math.PI / 180) : '');
    const kolStanu = { przegrzanie: K.czerJ, wylaczony: K.czerJ, maks: K.zolty, rozruch: K.zolty, regeneracja: K.zielJ, nominalny: K.jasny }[R.stan];
    mocLuk.setAttribute('stroke', kolStanu);
    mocTxt.textContent = proc(R.moc);
    stanTxt.textContent = { przegrzanie: 'PRZEGRZANIE', wylaczony: 'WYŁĄCZONY', maks: 'MAKS. MOC', rozruch: 'ROZRUCH', regeneracja: 'REGENERACJA', nominalny: 'NOMINALNY' }[R.stan];
    stanTxt.setAttribute('fill', kolStanu);
    plazma.setAttribute('opacity', Math.min(1, 0.15 + R.moc) * (0.85 + 0.15 * Math.sin(t * 6) * (1.2 - R.stab)));
    wiry.forEach((w, i) => {
      const a = t * (0.6 + R.moc * 2.2) * (i % 2 ? -1 : 1) + i * 2;
      w.setAttribute('transform', `rotate(${a * 57.3} ${MX} ${MY})`);
      w.setAttribute('opacity', R.wlaczone ? 0.25 + 0.5 * R.moc : 0.05);
      w.setAttribute('stroke', R.stan === 'przegrzanie' ? K.czerJ : R.stan === 'regeneracja' ? K.zielJ : '#9fd6ee');
    });

    // rdzenie
    for (const [k, c] of Object.entries(kola)) {
      const r = R.rdzenie[k], kt = kolTemp(r.temp);
      const sk = r.moc / 1.25;
      c.luk.setAttribute('d', sk > 0.002 ? arcP(c.x, c.y, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(0.999, sk)) : '');
      c.luk.setAttribute('stroke', r.przegrzany && Math.sin(t * 8) < 0 ? K.czer : kt);
      c.zar.setAttribute('opacity', r.wl ? (0.15 + 0.6 * sk) * (0.8 + 0.2 * Math.sin(t * 5 + c.x)) : 0);
      c.hz.textContent = r.wl ? `${Math.round(r.hz)}` : 'WYŁ.';
      c.hz.setAttribute('fill', r.wl ? K.biel : K.czerJ);
      c.t.textContent = r.wl ? 'Hz' : '';
      const nz = narozniki[k];
      nz.led.setAttribute('fill', !r.wl ? K.czer : r.przegrzany ? (Math.sin(t * 8) > 0 ? K.czerJ : K.czer) : K.zielJ);
      nz.temp.textContent = stopnie(r.temp);
      nz.temp.setAttribute('fill', kolTemp(r.temp));
      const ile = Math.round(ogr((r.temp - 10) / 110, 0, 1) * 16);
      nz.pasek.forEach((e, i) => e.setAttribute('fill', i < ile ? (i >= 14 ? K.czerJ : i >= 12 ? K.zolty : K.jasny) : K.siat));
      nz.moc.textContent = r.wl ? proc(r.moc) : 'WYŁ.';
      nz.moc.setAttribute('fill', r.wl ? K.biel : K.czerJ);
    }
    for (const s of ['L', 'P']) {
      const b = boki[s], pr = R.pary[s];
      b.chl.textContent = proc(n.chlodz[s]);
      const ile = Math.round(n.chlodz[s] * 16);
      b.chlSeg.forEach((e, i) => e.setAttribute('fill', i < ile ? '#7fc8e8' : K.siat));
      b.koszt.textContent = `−${Math.round(pr.koszt * 100)}%`;
      b.tmaks.textContent = stopnie(pr.temp);
      b.tmaks.setAttribute('fill', kolTemp(pr.temp));
      const [a, c] = PARY[s];
      for (const l of b.lampki) {
        const on = l.f === 'wl1' ? n.wl[a] : l.f === 'wl2' ? n.wl[c] : n[l.f][s];
        const kol = l.f === 'zrzut' ? K.czerJ : l.f.startsWith('wl') ? K.zielJ : K.zielJ;
        const brak = l.f.startsWith('wl') && !on;
        l.l.setAttribute('stroke', on ? kol : brak ? K.czer : K.siat);
        l.l.setAttribute('fill', on ? 'rgba(255,255,255,.04)' : 'none');
        l.e.setAttribute('fill', on ? kol : brak ? K.czerJ : K.linia);
      }
    }

    // wyjście reaktora: suma przebiegów rdzeni (rozbieżne Hz → dudnienia)
    let d = '';
    const szum = (1 - R.stab) * 0.6;
    for (let x = 497; x <= 881; x += 3) {
      const u = (x - 497) / 384;
      let v = 0;
      for (const r of Object.values(R.rdzenie)) if (r.wl) v += Math.sin(u * Math.PI * 2 * (4 + 10 * r.hz / N) - t * 4) * r.moc;
      v = v / 4 + szum * Math.sin(u * 77 + t * 11) * Math.sin(u * 23 - t * 5) * 0.4;
      d += `${x === 497 ? 'M' : 'L'}${x},${(182 - v * 28).toFixed(1)}`;
    }
    wyjscie.setAttribute('d', d);
    wyjscie.setAttribute('stroke', R.stab < 0.5 ? K.zolty : K.jasny);
    stabTxt.textContent = `STABILNOŚĆ ${proc(R.stab)}`;
    stabTxt.setAttribute('fill', R.stab < 0.5 ? K.czerJ : R.stab < 0.8 ? K.zolty : K.jasny);

    // podział mocy
    for (const [kl, v, udz] of [[klinNaped, R.podzial.naped, R.podzial.a], [klinOslony, R.podzial.oslony, R.podzial.b]]) {
      kl.w.textContent = proc(v);
      const ile = Math.round(Math.min(1, v / 1.25) * 14);
      kl.seg.forEach((e, i) => e.setAttribute('fill', i < ile ? K.jasny : K.siat));
      kl.ud.textContent = `UDZIAŁ ${proc(udz)} MOCY`;
    }

    // przebiegi Hz
    for (const [k, pb] of Object.entries(przebiegi)) {
      const r = R.rdzenie[k];
      pb.sciezka.setAttribute('d', r.wl ? fala(516, 832, pb.y, 3 + 5 * Math.min(1, r.moc), 3 + 12 * r.hz / N, -t * (2 + 6 * r.hz / N), r.przegrzany ? 0.5 : szum * 0.5) : `M516,${pb.y} L832,${pb.y}`);
      pb.sciezka.setAttribute('stroke', !r.wl ? K.czer : kolTemp(r.temp));
      pb.sciezka.setAttribute('opacity', r.wl ? 1 : 0.6);
      pb.hz.textContent = r.wl ? `${Math.round(r.hz)} Hz` : 'WYŁ.';
      pb.hz.setAttribute('fill', r.wl ? K.biel : K.czerJ);
    }

    // ikony
    const ust = (k, tekst, stan) => {
      ikony[k].w.textContent = tekst;
      ikony[k].ksz.setAttribute('stroke', stan === 'zle' ? K.czerJ : stan === 'uwaga' ? K.zolty : stan === 'ok' ? K.zielJ : K.jasny);
      ikony[k].w.setAttribute('fill', stan === 'zle' ? K.czerJ : K.biel);
    };
    ust('temp', stopnie(R.tempMaks), R.tempMaks > REAKTOR.TEMP_PRZEGRZANIE ? (Math.sin(t * 8) > 0 ? 'zle' : '') : R.tempMaks > REAKTOR.TEMP_OSTRZEZENIE ? 'uwaga' : 'ok');
    ust('chlodz', proc((n.chlodz.L + n.chlodz.P) / 2), '');
    ust('stab', proc(R.stab), R.stab < 0.5 ? 'zle' : R.stab < 0.8 ? 'uwaga' : 'ok');
    ust('rdzenie', `${R.wlaczone}/4`, R.wlaczone < 4 ? (R.wlaczone ? 'uwaga' : 'zle') : 'ok');
    ust('moc', proc(R.moc), R.moc < 0.3 ? 'uwaga' : '');
    const obc = obciazenie(R);
    ust('obc', obc == null ? '—' : obc > 9.99 ? '>999%' : proc(obc), obc == null ? '' : obc > 1 ? (Math.sin(t * 8) > 0 ? 'zle' : '') : obc > 0.9 ? 'uwaga' : 'ok');
    ust('systemy', proc(R.podzial.systemy), R.podzial.systemy < 0.1 ? 'uwaga' : '');
    ust('kadlub', proc(D.kadlub), D.kadlub == null ? '' : D.kadlub < 0.4 ? 'zle' : 'ok');
    const goraco = R.tempMaks > REAKTOR.TEMP_PRZEGRZANIE, cieplo = R.tempMaks > REAKTOR.TEMP_OSTRZEZENIE;
    alarmTlo.setAttribute('opacity', goraco ? 0.25 + 0.2 * Math.max(0, Math.sin(t * 6)) : 0);
    alarmKsz.setAttribute('stroke', goraco ? K.czerJ : cieplo ? K.zolty : K.linia);
    const prog = R.regen ? R.regenIle / REAKTOR.REGEN_S : R.stan === 'rozruch' ? R.rozruch : null;
    postepLuk.setAttribute('d', prog != null && prog > 0.002 ? arcP(0, 0, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(0.999, prog)) : '');
    postepLuk.setAttribute('stroke', R.regen ? K.zielJ : K.zolty);
    postepTxt.textContent = prog != null ? proc(prog) : R.regen === false && n.regen ? 'OK' : '—';

    // komunikaty
    const w = komunikaty(R);
    kom.forEach((e, i) => { e.textContent = w[i]?.[0] || ''; e.setAttribute('fill', w[i]?.[1] || K.zielJ); });

    requestAnimationFrame(klatka);
  }
  requestAnimationFrame(klatka);
  ustaw({});

  return { ustaw, zatrzymaj: () => { zywy = false; }, nastawy: () => nastawy, oblicz: () => obliczReaktor(nastawy, teraz()) };
}
