// Pulpit biblioteki i archiwum Kom'rka (stanowisko 6 kokpitu): ekran w wycięciu ramki
// assets/wnetrza/biblioteka-panel-ramka.webp (układ 1585×992) i kontrolki samej ramki — każda coś robi:
//   lewe przyciski: kategorie — kontakty radaru, statki, planety i stacje, frakcje, archiwum statku, dziennik pokładowy;
//   kula (trackball): obrót hologramu wybranego obiektu (przeciąganie, kółko); ▲▼: poprzedni / następny wpis listy;
//   szczelina kartridża: lista kartridży konta (dioda świeci, gdy jest niewgrany);
//   przyciski: Skanuj (skan aktywny), Śledź (prowadzenie kontaktu), Porównaj (zapamiętaj wpis i porównuj),
//              Zapisz (do archiwum; w kartridżach: wgraj), Przekaż (do archiwów pozostałych jednostek), Ukryj (schowaj / przywróć);
//   przełączniki: Skan pasywny (szczegóły kontaktów bez skanu aktywnego), Auto-zapis (kontakty i migawki radaru do archiwum);
//   filtry stron: wróg, sojusznik (z własnymi), neutralny, nieznany — strona zawsze względem frakcji gracza;
//   taśma czasu: cofa listy do migawki radaru / stanu archiwum z danej chwili (prawy koniec: na żywo).
// Ekran: lista z lewej, z prawej radar (kontakty) albo hologram wybranego obiektu; Karta danych i Archiwum statku po prawej.
// Panel rysuje i przyjmuje ruchy kontrolek; nastawy (skan, autozapis, filtry, sledz) oddaje przez opcje.zmiana, działania
// (skanuj, zapisz, ukryj, przekaz, kartridz) przez opcje.akcja(op, dane) → Promise z odpowiedzią serwera
// (api/?a=kokpit_biblioteka, api/kokpit.php). Podgląd bez serwera: gm/biblioteka-panel.html.

import { czasGry } from '../rdzen/narzedzia.js';

const NS = 'http://www.w3.org/2000/svg';
let licznikPaneli = 0;

export const RAMKA_BIBLIOTEKA = new URL('../../assets/wnetrza/biblioteka-panel-ramka.webp', import.meta.url).href;
const W = 1585, H = 992;

export const NASTAWY_DOMYSLNE = () => ({ skan: true, autozapis: true, filtry: { wrog: true, sojusznik: true, neutralny: true, nieznany: true }, sledz: '' });
export function poprawNastawy(n) {
  const d = NASTAWY_DOMYSLNE();
  const f = {};
  for (const s in d.filtry) f[s] = n?.filtry?.[s] == null ? true : !!n.filtry[s];
  return { skan: n?.skan == null ? d.skan : !!n.skan, autozapis: n?.autozapis == null ? d.autozapis : !!n.autozapis, filtry: f, sledz: String(n?.sledz || '').slice(0, 60) };
}

// ---------- kontrolki ramki (piksele obrazu ramki) ----------
const KATEGORIE = [
  { k: 'kontakty', nazwa: 'Kontakty radaru', y0: 74, y1: 153 },
  { k: 'statki', nazwa: 'Statki', y0: 161, y1: 229 },
  { k: 'planety', nazwa: 'Planety i stacje', y0: 237, y1: 312 },
  { k: 'frakcje', nazwa: 'Frakcje', y0: 320, y1: 391 },
  { k: 'archiwum', nazwa: 'Archiwum statku', y0: 400, y1: 469 },
  { k: 'dziennik', nazwa: 'Dziennik pokładowy', y0: 479, y1: 553 },
];
const AKCJE = [
  { k: 'skanuj', x0: 318, x1: 460, opis: 'Skanuj: skan aktywny wybranego obiektu w zasięgu czujników' },
  { k: 'sledz', x0: 477, x1: 620, opis: 'Śledź: prowadzenie wybranego kontaktu (drugi raz kończy)' },
  { k: 'porownaj', x0: 638, x1: 784, opis: 'Porównaj: zapamiętaj wpis i porównuj z następnym wybranym (sam ze sobą — z własnym statkiem)' },
  { k: 'zapisz', x0: 802, x1: 947, opis: 'Zapisz: wpis do archiwum statku (w kartridżach: wgraj kartridż)' },
  { k: 'przekaz', x0: 964, x1: 1108, opis: 'Przekaż: kopia wpisu do archiwów pozostałych jednostek' },
  { k: 'ukryj', x0: 1125, x1: 1265, opis: 'Ukryj: schowaj wpis z list (zostaje w archiwum); drugi raz przywraca' },
];
const AKCJE_Y = [745, 832];
const FILTRY = [
  { s: 'wrog', x0: 1305, x1: 1358, nazwa: 'Wróg' },
  { s: 'sojusznik', x0: 1367, x1: 1420, nazwa: 'Sojusznik' },
  { s: 'neutralny', x0: 1428, x1: 1481, nazwa: 'Neutralny' },
  { s: 'nieznany', x0: 1490, x1: 1543, nazwa: 'Nieznany' },
];
const FILTRY_Y = [746, 819];
const PRZELACZNIKI = [
  { k: 'skan', y0: 645, y1: 690, lampa: [1338, 653, 45, 26], opis: 'Skan pasywny: klasa, kurs i frakcja kontaktów bez skanu aktywnego' },
  { k: 'autozapis', y0: 690, y1: 732, lampa: [1338, 695, 45, 27], opis: 'Auto-zapis: kontakty i migawki radaru same trafiają do archiwum' },
];
const KULA = { cx: 130, cy: 641, r: 47 };
const STRZALKI = [{ k: -1, x0: 218, x1: 262, y0: 597, y1: 647 }, { k: 1, x0: 218, x1: 262, y0: 656, y1: 706 }];
const SLOT = { x0: 52, x1: 272, y0: 735, y1: 820, led: [246, 779], swiatlo: [104, 755, 94, 15] };
const TASMA = { x0: 297, x1: 1262, y: 896, uchwyt: [775, 876, 28, 44], uchwytX: 789, latka: [690, 874, 38, 48], przesun: 80 };
const POLE_CZASU = { x: 1407, y: 906 };
const KARTA = { x0: 1330, x1: 1538, y0: 106, y1: 381 };
const ARCH = { x0: 1330, x1: 1538, y0: 448, y1: 627 };
const LISTA = { x0: 300, x1: 762, y0: 108, wiersz: 30, ile: 17 };
const RADAR = { cx: 1030, cy: 372, r: 232 };
const HOLO = { cx: 1030, cy: 345, s: 150 };
const MINI = { cx: 840, cy: 150, s: 40 };

const K = { tlo0: '#03121b', tlo1: '#010810', siat: '#0d3346', linia: '#1d5b78', przyg: '#3f8fb0', jasny: '#9fe3ff', biel: '#e6faff',
  zolty: '#ffc35a', bursztyn: '#ffb347', panel: '#002b45', twarz: '#001d2c' };
const KOLOR_STRONY = { wrog: '#ff5b4f', sojusznik: '#6dffa0', wlasny: '#57d9ff', neutralny: '#e2d7ab', nieznany: '#c08cff' };
const NAZWA_STRONY = { wrog: 'wróg', sojusznik: 'sojusznik', wlasny: 'własny', neutralny: 'neutralny', nieznany: 'nieznany' };
const KOLOR_DZIENNIKA = { kontakt: '#9fe3ff', skan: '#6dffa0', sledz: '#ffc35a', archiwum: '#e2d7ab', przekaz: '#57d9ff', lot: '#c08cff', kartridz: '#6dffa0', system: '#3f8fb0' };
const NAPIS_RAMKI = 'Bahnschrift, "DIN Alternate", "Arial Narrow", "Roboto Condensed", sans-serif';
const MONO = 'Consolas, "Lucida Console", monospace';

const ogr = (v, a, b) => Math.max(a, Math.min(b, v));
const grupa = (s) => (s === 'wlasny' ? 'sojusznik' : s in KOLOR_STRONY ? s : 'nieznany');
const skr = (s, n) => { s = String(s ?? ''); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
const liczba = (v, m = 1) => (v == null || Number.isNaN(Number(v)) ? '—' : Number(v).toLocaleString('pl-PL', { maximumFractionDigits: m }));
const pc = (v) => (v == null ? '—' : v < 0.001 ? 'przy statku' : `${liczba(v, v < 1 ? 3 : 2)} pc`);
const data = (t) => (t ? czasGry(t) : '—');
function zawin(s, n) {
  const w = [];
  let l = '';
  for (const slowo of String(s ?? '').split(/\s+/)) {
    if (!slowo) continue;
    if ((l + ' ' + slowo).trim().length > n) { if (l) w.push(l); l = slowo.length > n ? skr(slowo, n) : slowo; } else l = (l + ' ' + slowo).trim();
  }
  if (l) w.push(l);
  return w;
}

// ---------- hologramy: siatki w jednostkach modelu ----------
function siatka(rodzaj) {
  const v = [], e = [];
  const krawedz = (a, b) => e.push([a, b]);
  const okrag = (r, z, n = 24, os = 'z') => {
    const p0 = v.length;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r;
      v.push(os === 'z' ? [c, s, z] : os === 'x' ? [z, c, s] : [c, z, s]);
      krawedz(p0 + i, p0 + ((i + 1) % n));
    }
    return p0;
  };
  if (rodzaj === 'planeta') {
    for (const lat of [-60, -30, 0, 30, 60]) okrag(Math.cos(lat * Math.PI / 180), Math.sin(lat * Math.PI / 180), 32);
    for (let m = 0; m < 6; m++) {
      const p0 = v.length, a = (m / 6) * Math.PI;
      for (let i = 0; i <= 24; i++) { const t = (i / 24) * Math.PI; v.push([Math.cos(a) * Math.sin(t), Math.sin(a) * Math.sin(t), Math.cos(t)]); if (i) krawedz(p0 + i - 1, p0 + i); }
    }
  } else if (rodzaj === 'instalacja') {
    const a = okrag(1, 0.12, 28), b = okrag(1, -0.12, 28);
    for (let i = 0; i < 28; i += 4) krawedz(a + i, b + i);
    const hub = okrag(0.22, 0, 12);
    for (let i = 0; i < 6; i++) { const p = v.length, k = (i / 6) * Math.PI * 2; v.push([Math.cos(k) * 0.22, Math.sin(k) * 0.22, 0], [Math.cos(k), Math.sin(k), 0]); krawedz(p, p + 1); }
    v.push([0, 0, 0.5], [0, 0, -0.5]); krawedz(v.length - 2, v.length - 1); void hub;
  } else if (rodzaj === 'frakcja') {
    for (const z of [0.25, -0.25]) { const p0 = v.length; for (let i = 0; i < 6; i++) { const k = (i / 6) * Math.PI * 2 + Math.PI / 6; v.push([Math.cos(k), Math.sin(k), z]); krawedz(p0 + i, p0 + ((i + 1) % 6)); } }
    for (let i = 0; i < 6; i++) krawedz(i, i + 6);
    const p = v.length; v.push([0, 0, 0.25], [0, 0, -0.25]);
    for (let i = 0; i < 6; i += 2) { krawedz(p, i); krawedz(p + 1, i + 6); }
  } else if (rodzaj === 'kartridz') {
    const b = [[-0.9, -0.5], [0.9, -0.5], [0.9, 0.5], [-0.9, 0.5]];
    for (const z of [0.12, -0.12]) { const p0 = v.length; for (let i = 0; i < 4; i++) { v.push([b[i][0], b[i][1], z]); krawedz(p0 + i, p0 + ((i + 1) % 4)); } }
    for (let i = 0; i < 4; i++) krawedz(i, i + 4);
    for (let i = 0; i < 5; i++) { const p = v.length, x = 0.4 + i * 0.1; v.push([x, -0.35, 0.12], [x, 0.35, 0.12]); krawedz(p, p + 1); }
  } else {
    // statek: klin z nadbudówką
    const P = [[1.3, 0, 0], [-0.8, -0.75, 0.05], [-0.8, 0.75, 0.05], [-0.8, 0, 0.32], [-0.8, 0, -0.18], [1.3, 0, -0.04],
      [-0.55, -0.18, 0.28], [-0.55, 0.18, 0.28], [-0.75, -0.2, 0.5], [-0.75, 0.2, 0.5], [-0.95, -0.2, 0.5], [-0.95, 0.2, 0.5], [-0.95, -0.18, 0.3], [-0.95, 0.18, 0.3]];
    v.push(...P);
    for (const [a, b] of [[0, 1], [0, 2], [1, 2], [0, 3], [1, 3], [2, 3], [5, 1], [5, 2], [1, 4], [2, 4], [5, 4], [0, 5],
      [6, 8], [7, 9], [8, 9], [8, 10], [9, 11], [10, 11], [10, 12], [11, 13], [6, 7], [12, 13], [6, 12], [7, 13]]) krawedz(a, b);
  }
  return { v, e };
}
const SIATKI = {};
const siatkaDla = (r) => (SIATKI[r] ??= siatka(r));

export function utworzPanelBiblioteki(svg, opcje = {}) {
  const p = `bp${++licznikPaneli}-`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const el = (tag, at = {}, rodzic = svg, tekst) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (tekst != null) e.textContent = tekst; rodzic.appendChild(e); return e; };
  const g = (rodzic, at = {}) => el('g', at, rodzic);
  const txt = (r, x, y, s, at = {}) => el('text', { x, y, fill: K.jasny, 'font-size': 12, 'font-family': MONO, ...at }, r, s);
  const wyczysc = (e) => { while (e.firstChild) e.firstChild.remove(); };

  const defs = el('defs');
  defs.innerHTML = `
    <clipPath id="${p}ekran"><rect x="285" y="56" width="1009" height="647"/></clipPath>
    <clipPath id="${p}lista"><rect x="${LISTA.x0}" y="${LISTA.y0 - 2}" width="${LISTA.x1 - LISTA.x0}" height="${LISTA.wiersz * LISTA.ile + 4}"/></clipPath>
    <linearGradient id="${p}szklo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${K.tlo0}"/><stop offset="1" stop-color="${K.tlo1}"/></linearGradient>
    <pattern id="${p}skan" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="1" fill="rgba(160,230,255,.025)"/></pattern>
    <radialGradient id="${p}odblask" cx="35%" cy="20%" r="70%"><stop offset="0" stop-color="rgba(160,230,255,.06)"/><stop offset="1" stop-color="rgba(160,230,255,0)"/></radialGradient>
    <radialGradient id="${p}holo"><stop offset="0" stop-color="#57d9ff" stop-opacity=".16"/><stop offset="1" stop-color="#57d9ff" stop-opacity="0"/></radialGradient>
    <radialGradient id="${p}blask"><stop offset="0" stop-color="#ffffff" stop-opacity=".55"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
    <radialGradient id="${p}ledZ"><stop offset="0" stop-color="#e8ffe8"/><stop offset=".35" stop-color="#5dff6a"/><stop offset="1" stop-color="#5dff6a" stop-opacity="0"/></radialGradient>
    <filter id="${p}poswiata" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2"/></filter>`;

  // ================= ekran =================
  const ekran = g(svg, { 'clip-path': `url(#${p}ekran)` });
  el('rect', { x: 285, y: 56, width: 1009, height: 647, fill: `url(#${p}szklo)` }, ekran);
  // siatka tła
  for (let x = 300; x < 1290; x += 40) el('line', { x1: x, y1: 60, x2: x, y2: 700, stroke: K.siat, 'stroke-width': 0.5, opacity: 0.5 }, ekran);
  for (let y = 70; y < 700; y += 40) el('line', { x1: 290, y1: y, x2: 1290, y2: y, stroke: K.siat, 'stroke-width': 0.5, opacity: 0.5 }, ekran);
  const naglowek = g(ekran);
  el('line', { x1: 300, y1: 97, x2: 680, y2: 97, stroke: K.linia }, ekran);
  el('line', { x1: 900, y1: 97, x2: 1278, y2: 97, stroke: K.linia }, ekran);
  el('line', { x1: 773, y1: 104, x2: 773, y2: 642, stroke: K.linia, 'stroke-dasharray': '2 4' }, ekran);
  const lista = g(ekran, { 'clip-path': `url(#${p}lista)` });
  const pasekPrzewijania = g(ekran);
  const prawy = g(ekran);      // radar / hologram / oś czasu (przebudowywane)
  const holoTlo = el('ellipse', { cx: HOLO.cx, cy: HOLO.cy + 150, rx: 170, ry: 26, fill: `url(#${p}holo)` }, ekran);
  const holoPoswiata = el('path', { fill: 'none', stroke: '#57d9ff', 'stroke-width': 3, opacity: 0.35, filter: `url(#${p}poswiata)` }, ekran);
  const holoSciezka = el('path', { fill: 'none', stroke: '#9fe3ff', 'stroke-width': 1.1, 'stroke-linejoin': 'round' }, ekran);
  const holoSkan = el('line', { stroke: K.biel, 'stroke-width': 1.5, opacity: 0 }, ekran);
  const holoPodpis = txt(ekran, HOLO.cx, 636, '', { 'font-size': 18, 'text-anchor': 'middle', fill: K.biel });
  const radarMiotla = el('path', { fill: '#57d9ff', opacity: 0 }, ekran);
  const stopka = g(ekran);
  const komunikatTxt = txt(ekran, 1050, 686, '', { 'font-size': 15, fill: K.bursztyn });
  el('rect', { x: 285, y: 56, width: 1009, height: 647, fill: `url(#${p}skan)`, 'pointer-events': 'none' }, ekran);
  el('rect', { x: 285, y: 56, width: 1009, height: 647, fill: `url(#${p}odblask)`, 'pointer-events': 'none' }, ekran);

  // ================= RAMKA i jej kontrolki =================
  el('image', { href: RAMKA_BIBLIOTEKA, x: 0, y: 0, width: W, height: H });
  const fragment = (rodzic, clip, at = {}) => el('image', { href: RAMKA_BIBLIOTEKA, x: 0, y: 0, width: W, height: H, 'clip-path': `url(#${clip})`, ...at }, rodzic);
  const kontrolki = g(svg);
  const napisRamki = (r, x, y, s, rozm, at = {}) => el('text', { x, y, fill: '#d8f3ff', 'font-size': rozm, 'font-family': NAPIS_RAMKI, 'font-weight': 600,
    'font-stretch': 'condensed', 'text-anchor': 'middle', 'pointer-events': 'none', ...at }, r, s);
  const trafienie = (r, x, y, w, h, opis, at = {}) => { const t = el('rect', { x, y, width: w, height: h, fill: 'transparent', style: 'cursor:pointer', ...at }, r); el('title', {}, t, opis); return t; };

  // kategorie: pasek świetlny przy wybranej, reszta przygaszona
  const kategorie = KATEGORIE.map((k) => {
    const r = g(kontrolki);
    const gas = el('rect', { x: 45, y: k.y0 - 1, width: 20, height: k.y1 - k.y0 + 2, rx: 3, fill: K.twarz, opacity: 0, 'pointer-events': 'none' }, r);
    const blask = el('rect', { x: 47, y: k.y0, width: 15, height: k.y1 - k.y0, rx: 3, fill: '#9ff0ff', opacity: 0, filter: `url(#${p}poswiata)`, 'pointer-events': 'none' }, r);
    const traf = trafienie(r, 40, k.y0 - 3, 222, k.y1 - k.y0 + 6, `Kategoria: ${k.nazwa}`);
    return { ...k, gas, blask, traf };
  });
  // kula i strzałki
  const kulaBlask = el('circle', { r: 16, fill: `url(#${p}blask)`, opacity: 0.6, 'pointer-events': 'none' }, kontrolki);
  const kulaTraf = el('circle', { cx: KULA.cx, cy: KULA.cy, r: KULA.r + 10, fill: 'transparent', style: 'cursor:grab;touch-action:none' }, kontrolki);
  el('title', {}, kulaTraf, 'Kula: obrót hologramu (przeciągnij; kółko — przybliżenie)');
  const strzalki = STRZALKI.map((s) => {
    const r = g(kontrolki);
    const blysk = el('rect', { x: s.x0 + 2, y: s.y0 + 2, width: s.x1 - s.x0 - 4, height: s.y1 - s.y0 - 4, rx: 5, fill: '#9ff0ff', opacity: 0, style: 'mix-blend-mode:screen', 'pointer-events': 'none' }, r);
    const traf = trafienie(r, s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0, s.k < 0 ? 'Poprzedni wpis' : 'Następny wpis');
    return { ...s, blysk, traf };
  });
  // szczelina kartridża
  const slotGas = el('circle', { cx: SLOT.led[0], cy: SLOT.led[1], r: 10, fill: '#0b1a12', opacity: 0, 'pointer-events': 'none' }, kontrolki);
  const slotLed = el('circle', { cx: SLOT.led[0], cy: SLOT.led[1], r: 13, fill: `url(#${p}ledZ)`, opacity: 0, 'pointer-events': 'none' }, kontrolki);
  const [sx, sy, sw, sh] = SLOT.swiatlo;
  const slotSwiatlo = el('rect', { x: sx, y: sy, width: sw, height: sh, rx: 7, fill: '#9ff0ff', opacity: 0, filter: `url(#${p}poswiata)`, 'pointer-events': 'none' }, kontrolki);
  const slotTraf = trafienie(kontrolki, SLOT.x0, SLOT.y0, SLOT.x1 - SLOT.x0, SLOT.y1 - SLOT.y0, 'Szczelina kartridża: kartridże konta');
  // przyciski akcji
  const akcje = AKCJE.map((a) => {
    const r = g(kontrolki);
    const [y0, y1] = AKCJE_Y;
    const swiatlo = el('rect', { x: a.x0 + 4, y: y0 + 4, width: a.x1 - a.x0 - 8, height: y1 - y0 - 8, rx: 6, fill: '#57d9ff', opacity: 0, style: 'mix-blend-mode:screen', 'pointer-events': 'none' }, r);
    const gas = el('rect', { x: a.x0 + 2, y: y0 + 2, width: a.x1 - a.x0 - 4, height: y1 - y0 - 4, rx: 6, fill: '#000a10', opacity: 0, 'pointer-events': 'none' }, r);
    const blysk = el('rect', { x: a.x0 + 2, y: y0 + 2, width: a.x1 - a.x0 - 4, height: y1 - y0 - 4, rx: 6, fill: '#fff', opacity: 0, style: 'mix-blend-mode:screen', 'pointer-events': 'none' }, r);
    const traf = trafienie(r, a.x0, y0, a.x1 - a.x0, y1 - y0, a.opis);
    return { ...a, swiatlo, gas, blysk, traf, wcisniety: 0 };
  });
  // przełączniki: lampki
  const przelaczniki = PRZELACZNIKI.map((q) => {
    const r = g(kontrolki);
    const [x, y, w, h] = q.lampa;
    const gas = el('rect', { x: x + 2, y: y + 2, width: w - 4, height: h - 4, rx: 4, fill: '#020c12', opacity: 0, 'pointer-events': 'none' }, r);
    const swiatlo = el('rect', { x: x + 4, y: y + 4, width: w - 8, height: h - 8, rx: 3, fill: '#6fe6ff', opacity: 0, filter: `url(#${p}poswiata)`, 'pointer-events': 'none' }, r);
    const rdzen = el('rect', { x: x + 8, y: y + 9, width: w - 16, height: h - 18, rx: 2, fill: '#e6faff', opacity: 0, 'pointer-events': 'none' }, r);
    const traf = trafienie(r, 1325, q.y0, 220, q.y1 - q.y0, q.opis);
    return { ...q, gas, swiatlo, rdzen, traf };
  });
  // filtry: poprawione znaki (strona względem gracza, nie godła frakcji) i napis „Neutralny”
  const [fy0, fy1] = FILTRY_Y;
  for (const [cx, cy] of [[1332, 768], [1393, 768]]) el('circle', { cx, cy, r: 17, fill: K.panel, 'pointer-events': 'none' }, kontrolki);
  el('path', { d: 'M1332,754 L1346,768 L1332,782 L1318,768 Z', fill: 'rgba(255,91,79,.18)', stroke: KOLOR_STRONY.wrog, 'stroke-width': 2.2, 'pointer-events': 'none' }, kontrolki);
  el('path', { d: 'M1332,761 V770 M1332,774 V776', stroke: KOLOR_STRONY.wrog, 'stroke-width': 2.4, 'stroke-linecap': 'round', 'pointer-events': 'none' }, kontrolki);
  el('path', { d: 'M1393,753 L1406,758 V767 C1406,775 1400,780 1393,783 C1386,780 1380,775 1380,767 V758 Z', fill: 'rgba(109,255,160,.15)', stroke: KOLOR_STRONY.sojusznik, 'stroke-width': 2, 'pointer-events': 'none' }, kontrolki);
  el('path', { d: 'M1387,767 L1392,772 L1400,762', fill: 'none', stroke: KOLOR_STRONY.sojusznik, 'stroke-width': 2.2, 'stroke-linecap': 'round', 'pointer-events': 'none' }, kontrolki);
  el('rect', { x: 1431, y: 791, width: 48, height: 20, fill: '#001a29', 'pointer-events': 'none' }, kontrolki);
  napisRamki(kontrolki, 1455, 806, 'Neutralny', 12.5, { 'letter-spacing': -0.3, fill: '#e0f4ff' });
  const filtry = FILTRY.map((f) => {
    const r = g(kontrolki);
    const gas = el('rect', { x: f.x0 + 1, y: fy0 + 1, width: f.x1 - f.x0 - 2, height: fy1 - fy0 - 2, rx: 5, fill: '#000a10', opacity: 0, 'pointer-events': 'none' }, r);
    const kreska = el('line', { x1: f.x0 + 10, y1: fy1 - 6, x2: f.x1 - 10, y2: fy1 - 6, stroke: KOLOR_STRONY[f.s], 'stroke-width': 2.5, 'stroke-linecap': 'round', opacity: 0, 'pointer-events': 'none' }, r);
    const traf = trafienie(r, f.x0, fy0, f.x1 - f.x0, fy1 - fy0, `Filtr: ${f.nazwa} (pokaż / ukryj)`);
    return { ...f, gas, kreska, traf };
  });
  // taśma czasu: uchwyt z obrazu przenoszony po torze, w jego dawnym miejscu kawałek toru
  const [lx, ly, lw, lh] = TASMA.latka;
  defs.insertAdjacentHTML('beforeend', `<clipPath id="${p}tlat"><rect x="${lx}" y="${ly}" width="${lw}" height="${lh}"/></clipPath>
    <clipPath id="${p}tuch"><rect x="${TASMA.uchwyt[0]}" y="${TASMA.uchwyt[1]}" width="${TASMA.uchwyt[2]}" height="${TASMA.uchwyt[3]}"/></clipPath>`);
  fragment(g(kontrolki, { transform: `translate(${TASMA.przesun} 0)` }), `${p}tlat`);
  const znaczniki = g(kontrolki, { 'pointer-events': 'none' });
  const uchwyt = g(kontrolki);
  fragment(uchwyt, `${p}tuch`);
  const tasmaTraf = el('rect', { x: TASMA.x0 - 6, y: 874, width: TASMA.x1 - TASMA.x0 + 12, height: 48, fill: 'transparent', style: 'cursor:ew-resize;touch-action:none' }, kontrolki);
  el('title', {}, tasmaTraf, 'Taśma czasu: cofnij do migawki radaru i stanu archiwum (prawy koniec: na żywo)');
  const czasTxt = txt(kontrolki, POLE_CZASU.x, POLE_CZASU.y + 4, '', { 'font-size': 19, 'text-anchor': 'middle', fill: K.jasny, 'letter-spacing': 0.5, 'pointer-events': 'none' });
  const czasPodpis = txt(kontrolki, POLE_CZASU.x, POLE_CZASU.y - 16, '', { 'font-size': 9, 'text-anchor': 'middle', fill: K.przyg, 'letter-spacing': 2, 'pointer-events': 'none' });
  // Karta danych i Archiwum statku (nieprzezroczyste okna ramki)
  const karta = g(kontrolki, { 'pointer-events': 'none' });
  const archPanel = g(kontrolki, { 'pointer-events': 'none' });

  // ---------- stan ----------
  let D = null, nastawy = NASTAWY_DOMYSLNE(), zywy = true, przesuniecieZegara = 0;
  let kat = 'kontakty', tasma = null, porownanie = null, komunikat = null, zajety = false;
  const wybrany = {}, przewin = {};
  const obrot = { yaw: 0.6, pitch: 0.5, ostatni: 0, zoom: 1 };
  let biezace = [];
  const teraz = () => Date.now() / 1000 + przesuniecieZegara;
  const zmien = (fn) => { const n = structuredClone(nastawy); fn(n); nastawy = poprawNastawy(n); opcje.zmiana?.(nastawy); rysuj(); };
  const pokaz = (tekst, kolor = K.bursztyn) => { komunikat = tekst ? { tekst, kolor, do: Date.now() + 7000 } : null; rysujKomunikat(); };

  // ---------- dane do list ----------
  const rekordy = () => Object.fromEntries((D?.archiwum || []).map((r) => [r.klucz, r]));
  function migawka(T) {
    let m = null;
    for (const x of D?.migawki || []) if (x.t <= T) m = x;
    return m;
  }
  function pozycje() {
    if (!D) return [];
    const R = rekordy(), T = tasma, f = nastawy.filtry;
    const widac = (s) => f[grupa(s)] !== false;
    const zRek = (r) => ({ klucz: r.klucz, rodzaj: r.rodzaj || 'statek', nazwa: r.nazwa, klasa: r.klasa, strona: r.strona, frakcja: r.frakcja, pc: r.pc, rek: r, zrodlo: 'archiwum', skan: r.skan });
    if (kat === 'kartridze') return (D.kartridze || []).map((k) => ({ klucz: `k${k.id}`, rodzaj: 'kartridz', nazwa: k.nazwa, kart: k, zrodlo: 'kartridz' }));
    if (kat === 'dziennik') return (D.dziennik || []).map((d, i) => ({ ...d, rodzaj_wpisu: d.rodzaj || 'system', klucz: `d${i}-${d.t}`, rodzaj: 'wpis', nazwa: d.tekst, zrodlo: 'dziennik' }))
      .filter((d) => T == null || d.t <= T).reverse();
    if (kat === 'frakcje') return (D.frakcje || []).map((fk) => ({ ...fk, rek: R[fk.klucz], zrodlo: 'frakcja' }));
    if (kat === 'kontakty') {
      if (T != null) {
        const m = migawka(T);
        return (m?.k || []).map(([klucz, nazwa, strona, odl, namiar]) => ({ klucz, rodzaj: R[klucz]?.rodzaj || 'statek', nazwa, strona, pc: odl, namiar, klasa: R[klucz]?.klasa, rek: R[klucz], zrodlo: 'migawka' }))
          .filter((k) => widac(k.strona) && !k.rek?.ukryty);
      }
      return (D.kontakty || []).map((k) => ({ ...k, rek: R[k.klucz], zrodlo: 'radar' })).filter((k) => widac(k.strona) && !k.rek?.ukryty);
    }
    const arch = (D.archiwum || []).filter((r) => T == null || r.pierwszy <= T);
    if (kat === 'archiwum') return arch.map(zRek).filter((r) => !r.klucz.startsWith('s') || widac(r.strona)).sort((a, b) => (b.rek.ostatni || 0) - (a.rek.ostatni || 0));
    const prefiksy = kat === 'statki' ? ['s'] : ['p', 'i'];
    const zywe = T != null ? [] : (kat === 'statki' ? D.kontakty || [] : D.planety || []).map((k) => ({ ...k, rek: R[k.klucz], zrodlo: kat === 'statki' ? 'radar' : 'czujniki' }));
    const jest = new Set(zywe.map((k) => k.klucz));
    const z = arch.filter((r) => prefiksy.includes(r.klucz[0]) && !jest.has(r.klucz)).map(zRek).sort((a, b) => (b.rek.ostatni || 0) - (a.rek.ostatni || 0));
    return [...zywe, ...z].filter((k) => !k.rek?.ukryty && (kat !== 'statki' || widac(k.strona)));
  }
  const wybranaPozycja = () => biezace.find((x) => x.klucz === wybrany[kat]) || null;
  function poprawWybor() {
    if (!biezace.length) { wybrany[kat] = null; return; }
    if (!biezace.some((x) => x.klucz === wybrany[kat])) wybrany[kat] = biezace[0].klucz;
    const i = biezace.findIndex((x) => x.klucz === wybrany[kat]);
    let o = przewin[kat] || 0;
    if (i < o) o = i;
    if (i >= o + LISTA.ile) o = i - LISTA.ile + 1;
    przewin[kat] = ogr(o, 0, Math.max(0, biezace.length - LISTA.ile));
  }

  // ---------- rysowanie ----------
  function znak(r, x, y, strona, rozm = 5) {
    const k = KOLOR_STRONY[strona] || KOLOR_STRONY.nieznany, s = grupa(strona);
    if (s === 'wrog') return el('path', { d: `M${x},${y - rozm} L${x + rozm},${y} L${x},${y + rozm} L${x - rozm},${y} Z`, fill: k }, r);
    if (s === 'sojusznik') return el('circle', { cx: x, cy: y, r: rozm * 0.85, fill: strona === 'wlasny' ? 'none' : k, stroke: k, 'stroke-width': 1.6 }, r);
    if (s === 'neutralny') return el('rect', { x: x - rozm * 0.75, y: y - rozm * 0.75, width: rozm * 1.5, height: rozm * 1.5, fill: k }, r);
    return txt(r, x, y + 4, '?', { 'font-size': rozm * 2.4, 'text-anchor': 'middle', fill: k, 'font-weight': 700 });
  }
  function podtytul(x) {
    if (x.rodzaj === 'kartridz') return x.kart.wgrano ? 'wgrany' : 'NOWY';
    if (x.rodzaj === 'frakcja') return x.twoja ? 'twoja frakcja' : NAZWA_STRONY[x.strona] || '';
    if (x.rodzaj === 'planeta') return x.orbita ? 'orbita' : 'planeta';
    if (x.rodzaj === 'instalacja') return x.dane?.klasa || x.klasa || 'stacja';
    if (x.ukryte && !x.skan?.dane) return '· · ·';
    return x.klasa || x.skan?.dane?.klasa || '';
  }
  function prawaKolumna(x) {
    if (x.rodzaj === 'wpis') return data(x.t).slice(9);
    if (x.rodzaj === 'frakcja') return `${x.kontakty} / ${x.archiwum}`;
    if (x.rodzaj === 'kartridz') return x.kart.planety?.length ? `${x.kart.planety.length} pl.` : '';
    if (x.zrodlo === 'archiwum') return data(x.rek?.ostatni).slice(0, 5);
    return x.pc == null ? '' : x.pc < 0.001 ? 'tu' : liczba(x.pc, x.pc < 1 ? 3 : 2);
  }
  function rysujListe() {
    wyczysc(lista); wyczysc(pasekPrzewijania);
    const o = przewin[kat] || 0, R = rekordy();
    biezace.slice(o, o + LISTA.ile).forEach((x, i) => {
      const y = LISTA.y0 + i * LISTA.wiersz, r = g(lista), wyb = x.klucz === wybrany[kat];
      if (wyb) {
        el('rect', { x: LISTA.x0 + 2, y: y + 1, width: LISTA.x1 - LISTA.x0 - 4, height: LISTA.wiersz - 2, rx: 3, fill: 'rgba(87,217,255,.16)', stroke: '#57d9ff', 'stroke-width': 1 }, r);
      }
      const ukryty = x.rek?.ukryty, kolor = ukryty ? K.przyg : wyb ? K.biel : K.jasny;
      if (x.rodzaj === 'wpis') {
        el('circle', { cx: LISTA.x0 + 12, cy: y + 15, r: 4.5, fill: KOLOR_DZIENNIKA[x.rodzaj_wpisu || x.rodzaj] || K.przyg }, r);
        txt(r, LISTA.x0 + 26, y + 20, skr(x.tekst, 36), { 'font-size': 15, fill: kolor });
        txt(r, LISTA.x1 - 8, y + 20, `${data(x.t).slice(0, 5)} ${data(x.t).slice(9)}`, { 'font-size': 13, 'text-anchor': 'end', fill: K.przyg });
      } else {
        if (x.strona) znak(r, LISTA.x0 + 13, y + 15, x.strona, 6);
        else if (x.rodzaj === 'kartridz') el('rect', { x: LISTA.x0 + 5, y: y + 9, width: 16, height: 12, rx: 1, fill: 'none', stroke: x.kart.wgrano ? K.przyg : '#5dff6a', 'stroke-width': 1.5 }, r);
        else el('circle', { cx: LISTA.x0 + 13, cy: y + 15, r: 6, fill: 'none', stroke: K.jasny, 'stroke-width': 1.4 }, r);
        txt(r, LISTA.x0 + 28, y + 20, skr(x.nazwa, 22), { 'font-size': 17, fill: kolor });
        txt(r, LISTA.x0 + 238, y + 20, skr(podtytul(x), 12), { 'font-size': 14, fill: ukryty ? K.linia : K.przyg });
        txt(r, LISTA.x1 - 8, y + 20, prawaKolumna(x), { 'font-size': 15, 'text-anchor': 'end', fill: kolor });
        const zn = [];
        if (nastawy.sledz && x.klucz === nastawy.sledz) zn.push(['◎', K.zolty]);
        if ((x.rek || R[x.klucz])?.zapisany) zn.push(['▣', K.jasny]);
        if (x.skan?.trwa) zn.push(['⟳', '#6dffa0']);
        if (porownanie?.klucz === x.klucz) zn.push(['⇄', K.bursztyn]);
        zn.forEach(([z, k], j) => txt(r, LISTA.x0 + 342 + j * 15, y + 20, z, { 'font-size': 15, fill: k }));
      }
      const traf = el('rect', { x: LISTA.x0, y, width: LISTA.x1 - LISTA.x0, height: LISTA.wiersz, fill: 'transparent', style: 'cursor:pointer' }, r);
      traf.addEventListener('click', () => { wybrany[kat] = x.klucz; rysuj(); });
    });
    if (!biezace.length) {
      const pusto = !D ? 'BRAK DANYCH Z KOMPUTERA POKŁADOWEGO' : kat === 'kartridze' ? 'BRAK KARTRIDŻY NA KONCIE' : tasma != null && kat === 'kontakty' ? 'BRAK MIGAWKI RADARU Z TEJ CHWILI' : 'BRAK WPISÓW';
      txt(lista, (LISTA.x0 + LISTA.x1) / 2, 360, pusto, { 'font-size': 15, 'text-anchor': 'middle', fill: K.przyg, 'letter-spacing': 2 });
    }
    if (biezace.length > LISTA.ile) {
      const h = LISTA.wiersz * LISTA.ile, wys = Math.max(20, h * LISTA.ile / biezace.length), y = LISTA.y0 + (h - wys) * (przewin[kat] || 0) / (biezace.length - LISTA.ile);
      el('rect', { x: LISTA.x1 + 3, y: LISTA.y0, width: 3, height: h, fill: K.siat }, pasekPrzewijania);
      el('rect', { x: LISTA.x1 + 3, y, width: 3, height: wys, fill: K.przyg }, pasekPrzewijania);
    }
  }

  function rysujNaglowek() {
    wyczysc(naglowek);
    const nazwa = kat === 'kartridze' ? 'Kartridże' : KATEGORIE.find((k) => k.k === kat).nazwa;
    txt(naglowek, 304, 89, nazwa.toUpperCase(), { 'font-size': 19, fill: K.biel, 'letter-spacing': 2 });
    txt(naglowek, 676, 89, `${biezace.length}`, { 'font-size': 17, 'text-anchor': 'end', fill: K.jasny });
    const st = D?.statek;
    const lewy = tasma != null ? ['ODCZYT ARCHIWALNY', K.bursztyn] : D ? ['NA ŻYWO', '#6dffa0'] : ['BRAK ŁĄCZA', K.przyg];
    txt(naglowek, 1276, 89, lewy[0], { 'font-size': 16, 'text-anchor': 'end', fill: lewy[1], 'letter-spacing': 2 });
    if (st) txt(naglowek, 904, 89, skr(`${st.nazwa}${st.planeta ? ' · ' + st.planeta : ''}`, 26), { 'font-size': 15, fill: K.przyg });
  }

  function rysujStopke() {
    wyczysc(stopka);
    const n = nastawy, f = (on) => (on ? '#6dffa0' : K.linia);
    txt(stopka, 350, 668, 'SKAN PAS.', { 'font-size': 13, fill: f(n.skan), 'letter-spacing': 1 });
    txt(stopka, 445, 668, 'AUTO-ZAPIS', { 'font-size': 13, fill: f(n.autozapis), 'letter-spacing': 1 });
    const zap = (D?.archiwum || []).filter((r) => r.zapisany).length;
    txt(stopka, 350, 688, `ARCH ${(D?.archiwum || []).length} · ZAP ${zap} · MIG ${(D?.migawki || []).length}`, { 'font-size': 13, fill: K.przyg });
    const i = biezace.findIndex((x) => x.klucz === wybrany[kat]);
    txt(stopka, 792, 686, biezace.length ? `▲▼  ${i + 1} / ${biezace.length}` : '—', { 'font-size': 16, 'text-anchor': 'middle', fill: K.jasny });
  }
  function rysujKomunikat() {
    if (komunikat && Date.now() > komunikat.do) komunikat = null;
    komunikatTxt.textContent = komunikat ? skr(komunikat.tekst, 22) : '';
    komunikatTxt.setAttribute('fill', komunikat?.kolor || K.bursztyn);
  }

  // karta danych: wiersze [etykieta, wartość, kolor?]
  function wierszeKarty(x) {
    if (!x) return [];
    const s = x.skan?.dane, R = x.rek;
    const w = [];
    const ukryte = x.ukryte && !s;
    if (x.rodzaj === 'wpis') return [['CZAS', data(x.t)], ['RODZAJ', x.rodzaj_wpisu || '—']];
    if (x.rodzaj === 'kartridz') return [['STAN', x.kart.wgrano ? 'wgrany' : 'nowy (Zapisz)', x.kart.wgrano ? null : '#6dffa0'], ['PLANETY', x.kart.planety?.length ? String(x.kart.planety.length) : '—']];
    if (x.rodzaj === 'frakcja') return [['RELACJA', NAZWA_STRONY[x.strona] || '—', KOLOR_STRONY[x.strona]], ['TWOJA', x.twoja ? 'tak' : 'nie'],
      ['KONTAKTY', String(x.kontakty ?? 0)], ['W ARCHIWUM', String(x.archiwum ?? 0)]];
    if (x.rodzaj === 'planeta') {
      const d = x.dane || s || {};
      w.push(['ODLEGŁOŚĆ', pc(x.pc)], ['ORBITA', x.orbita ? 'tu jesteśmy' : 'nie']);
      if (ukryte && !x.dane) w.push(['DANE', 'skan pasywny wył.', K.przyg]);
      else w.push(['GRAWITACJA', d.grawitacja != null ? `${liczba(d.grawitacja, 2)} g` : '—'], ['ŚREDNICA', d.srednica ? `${liczba(d.srednica, 0)} km` : '—'],
        ['DOBA', d.doba ? `${liczba(d.doba)} h` : '—'], ['ROK', d.rok ? `${liczba(d.rok, 0)} dni` : '—'], ['SŁOŃCA', String(d.slonca ?? '—')], ['KSIĘŻYCE', String(d.ksiezyce ?? '—')]);
      return w;
    }
    if (x.rodzaj === 'instalacja') {
      const d = x.dane || s || {};
      return [['ODLEGŁOŚĆ', pc(x.pc)], ['KLASA', d.klasa || '—'], ['TYP', d.typ || '—'], ['PLANETA', d.planeta || x.planeta || '—']];
    }
    const strona = x.strona || R?.strona;
    w.push(['STRONA', NAZWA_STRONY[strona] || '—', KOLOR_STRONY[strona]]);
    w.push(['KLASA', ukryte ? '· · ·' : x.klasa || s?.klasa || R?.klasa || '—']);
    w.push(['FRAKCJA', ukryte ? '· · ·' : x.frakcja || s?.frakcja || R?.frakcja || 'brak']);
    w.push(['ODLEGŁOŚĆ', x.zrodlo === 'archiwum' ? `${pc(R?.pc)} (ost.)` : pc(x.pc)]);
    if (x.namiar != null) w.push(['NAMIAR', `${x.namiar > 0 ? 'L' : x.namiar < 0 ? 'P' : ''} ${liczba(Math.abs(x.namiar), 0)}°`]);
    if (!ukryte && (x.kurs ?? s?.kurs) != null) w.push(['KURS', `${liczba(x.kurs ?? s.kurs, 0)}°`]);
    if (s?.dlugosc_m) w.push(['DŁUGOŚĆ', `${liczba(s.dlugosc_m, 0)} m`]);
    if (s?.poszukiwany != null) w.push(['POSZUKIWANY', s.poszukiwany ? `nagroda ${liczba(s.poszukiwany, 0)}` : 'tak', '#ff5b4f']);
    if (x.zidentyfikowany) w.push(['IDENT.', 'potwierdzona', '#6dffa0']);
    if (ukryte) w.push(['CZUJNIKI', 'skan pasywny wył.', K.przyg]);
    return w;
  }
  function wlasnyJakoPozycja() {
    const st = D?.statek;
    return st ? { klucz: 'własny', rodzaj: 'statek', nazwa: st.nazwa, strona: 'wlasny', klasa: st.klasa, pc: 0, skan: { dane: { klasa: st.klasa, dlugosc_m: st.dlugosc_m } }, wlasny: true } : null;
  }
  function rysujKarte() {
    wyczysc(karta);
    const x = wybranaPozycja();
    const X0 = KARTA.x0, X1 = KARTA.x1;
    if (!x) { txt(karta, (X0 + X1) / 2, 240, D ? 'WYBIERZ WPIS' : 'BRAK DANYCH', { 'font-size': 14, 'text-anchor': 'middle', fill: K.przyg, 'letter-spacing': 2 }); return; }
    let y = KARTA.y0 + 20;
    const por = porownanie && porownanie.klucz !== x.klucz ? porownanie : porownanie && porownanie.klucz === x.klucz ? wlasnyJakoPozycja() : null;
    if (por) {
      txt(karta, X0, y, 'PORÓWNANIE', { 'font-size': 13, fill: K.bursztyn, 'letter-spacing': 2 }); y += 19;
      txt(karta, X0 + 66, y, skr(x.nazwa, 8), { 'font-size': 13, fill: K.biel });
      txt(karta, X0 + 138, y, skr(por.nazwa, 8), { 'font-size': 13, fill: K.bursztyn }); y += 7;
      el('line', { x1: X0, y1: y, x2: X1, y2: y, stroke: K.linia }, karta); y += 17;
      const a = new Map(wierszeKarty(x).map((r) => [r[0], r])), b = new Map(wierszeKarty(por).map((r) => [r[0], r]));
      for (const k of new Set([...a.keys(), ...b.keys()])) {
        if (y > KARTA.y1 - 8) break;
        txt(karta, X0, y, skr(k, 8), { 'font-size': 11, fill: K.przyg });
        txt(karta, X0 + 66, y, skr(a.get(k)?.[1] ?? '—', 9), { 'font-size': 12.5, fill: a.get(k)?.[2] || K.biel });
        txt(karta, X0 + 138, y, skr(b.get(k)?.[1] ?? '—', 9), { 'font-size': 12.5, fill: b.get(k)?.[2] || K.bursztyn });
        y += 19;
      }
      return;
    }
    const tytul = x.rodzaj === 'wpis' ? zawin(x.tekst, 24) : zawin(x.nazwa, 19).slice(0, 2);
    for (const l of x.rodzaj === 'wpis' ? [] : tytul) { txt(karta, X0, y, l, { 'font-size': 18, fill: K.biel, 'font-weight': 600 }); y += 21; }
    el('line', { x1: X0, y1: y - 11, x2: X1, y2: y - 11, stroke: K.linia }, karta);
    y += 6;
    for (const [k, v, kol] of wierszeKarty(x)) {
      if (y > KARTA.y1 - 6) break;
      txt(karta, X0, y, k, { 'font-size': 12, fill: K.przyg, 'letter-spacing': 0.5 });
      txt(karta, X1, y, skr(v, 14), { 'font-size': 15, 'text-anchor': 'end', fill: kol || K.biel });
      y += 21;
    }
    const opis = x.rodzaj === 'wpis' ? tytul : x.rodzaj === 'kartridz' ? zawin(x.kart.opis, 24) : [];
    for (const l of opis) { if (y > KARTA.y1 - 6) break; txt(karta, X0, y, l, { 'font-size': 14, fill: K.jasny }); y += 17; }
    if (x.skan?.trwa) {
      const T = teraz(), u = ogr((T - x.skan.od) / Math.max(1, x.skan.trwa - x.skan.od), 0, 1);
      const yy = KARTA.y1 - 14;
      txt(karta, X0, yy - 4, `SKAN AKTYWNY ${Math.max(0, Math.ceil(x.skan.trwa - T))} s`, { 'font-size': 13, fill: '#6dffa0', 'letter-spacing': 1 });
      el('rect', { x: X0, y: yy + 2, width: X1 - X0, height: 5, fill: K.siat }, karta);
      el('rect', { x: X0, y: yy + 2, width: (X1 - X0) * u, height: 5, fill: '#6dffa0' }, karta);
    }
  }
  function rysujArchiwum() {
    wyczysc(archPanel);
    const x = wybranaPozycja(), X0 = ARCH.x0, X1 = ARCH.x1;
    let y = ARCH.y0 + 18;
    const wiersz = (k, v, kol) => { if (y > ARCH.y1 - 4) return; txt(archPanel, X0, y, k, { 'font-size': 11.5, fill: K.przyg }); txt(archPanel, X1, y, skr(v, 15), { 'font-size': 14, 'text-anchor': 'end', fill: kol || K.biel }); y += 19; };
    const r = x?.rek || (x && rekordy()[x.klucz]);
    if (r) {
      wiersz('W ARCHIWUM', r.zapisany ? 'zapisany' : 'auto-zapis', r.zapisany ? '#6dffa0' : K.jasny);
      wiersz('PIERWSZY', data(r.pierwszy));
      wiersz('OSTATNI', data(r.ostatni));
      wiersz('ODCZYTY', String(r.ile ?? 0));
      if (r.skan?.dane) wiersz('SKAN', data(r.skan.t));
      if (r.zrodlo) wiersz('OD', r.zrodlo, K.jasny);
      if (r.przekazano) wiersz('PRZEKAZANO', data(r.przekazano));
      if (r.ukryty) wiersz('UKRYTY', 'tak', K.bursztyn);
    } else if (x && x.rodzaj !== 'wpis' && x.rodzaj !== 'kartridz') {
      txt(archPanel, X0, y, 'Brak wpisu w archiwum.', { 'font-size': 14, fill: K.przyg }); y += 19;
    }
    // ostatnie wpisy dziennika o tym obiekcie (albo ostatnie w ogóle)
    const nazwa = x && x.rodzaj !== 'wpis' ? x.nazwa : null;
    const wpisy = (D?.dziennik || []).filter((d) => (tasma == null || d.t <= tasma) && (!nazwa || d.tekst.includes(nazwa))).slice(-3).reverse();
    if (wpisy.length && y < ARCH.y1 - 24) {
      el('line', { x1: X0, y1: y - 9, x2: X1, y2: y - 9, stroke: K.siat }, archPanel);
      y += 3;
      for (const d of wpisy) {
        if (y > ARCH.y1 - 4) break;
        txt(archPanel, X0, y, data(d.t).slice(0, 14), { 'font-size': 11, fill: KOLOR_DZIENNIKA[d.rodzaj] || K.przyg });
        y += 15;
        for (const l of zawin(d.tekst, 28).slice(0, 2)) { if (y > ARCH.y1 - 4) break; txt(archPanel, X0, y, l, { 'font-size': 12.5, fill: K.jasny }); y += 15; }
        y += 3;
      }
    }
  }

  // prawa część ekranu: radar kontaktów albo oś czasu dziennika (hologram rysuje klatka())
  const radarPunkty = [];
  function rysujPrawy() {
    wyczysc(prawy); radarPunkty.length = 0;
    if (kat === 'kontakty') {
      const { cx, cy, r } = RADAR;
      for (let i = 1; i <= 4; i++) el('circle', { cx, cy, r: (r * i) / 4, fill: 'none', stroke: i === 4 ? K.linia : K.siat, 'stroke-width': i === 4 ? 1.5 : 1 }, prawy);
      for (let a = 0; a < 360; a += 30) { const k = (a - 90) * Math.PI / 180; el('line', { x1: cx, y1: cy, x2: cx + Math.cos(k) * r, y2: cy + Math.sin(k) * r, stroke: K.siat, 'stroke-dasharray': '2 5' }, prawy); }
      txt(prawy, cx, cy - r - 7, 'DZIÓB', { 'font-size': 12, 'text-anchor': 'middle', fill: K.przyg, 'letter-spacing': 2 });
      const zas = D?.statek?.zasieg_pc;
      if (zas) for (let i = 1; i <= 4; i++) txt(prawy, cx + 4, cy - (r * i) / 4 + 11, `${liczba((zas * i) / 4, 2)} pc`, { 'font-size': 11, fill: K.przyg });
      el('path', { d: `M${cx},${cy - 7} L${cx + 5},${cy + 5} L${cx},${cy + 2} L${cx - 5},${cy + 5} Z`, fill: '#57d9ff' }, prawy);
      for (const x of biezace) {
        if (x.namiar == null) continue;
        const odl = zas ? ogr((x.pc || 0) / zas, 0, 1) : 0.5, a = -x.namiar * Math.PI / 180 - Math.PI / 2;
        const rr = x.pc < 0.001 ? 0.05 + (Math.abs(Math.sin(x.namiar)) * 0.06) : odl;
        const px = cx + Math.cos(a) * rr * r, py = cy + Math.sin(a) * rr * r;
        const grp = g(prawy, { style: 'cursor:pointer' });
        znak(grp, px, py, x.strona, 6);
        if (x.klucz === wybrany[kat]) el('circle', { cx: px, cy: py, r: 13, fill: 'none', stroke: K.biel, 'stroke-width': 1.5, 'stroke-dasharray': '4 3' }, grp);
        if (x.klucz === nastawy.sledz) { el('line', { x1: cx, y1: cy, x2: px, y2: py, stroke: K.zolty, 'stroke-dasharray': '3 3' }, grp); el('circle', { cx: px, cy: py, r: 17, fill: 'none', stroke: K.zolty }, grp); }
        el('circle', { cx: px, cy: py, r: 14, fill: 'transparent' }, grp);
        grp.addEventListener('click', () => { wybrany[kat] = x.klucz; rysuj(); });
        radarPunkty.push({ x: px, y: py });
      }
      // mini-hologram w rogu
      el('circle', { cx: MINI.cx, cy: MINI.cy, r: 52, fill: 'rgba(0,20,30,.6)', stroke: K.linia }, prawy);
      txt(prawy, MINI.cx, MINI.cy + 68, 'HOLO', { 'font-size': 11, 'text-anchor': 'middle', fill: K.przyg, 'letter-spacing': 3 });
    } else if (kat === 'dziennik') {
      const dz = (D?.dziennik || []).filter((d) => tasma == null || d.t <= tasma);
      const X0 = 800, X1 = 1265, Y0 = 140, Y1 = 560;
      const rodzaje = Object.keys(KOLOR_DZIENNIKA);
      txt(prawy, X0, 128, 'OŚ CZASU DZIENNIKA', { 'font-size': 13, fill: K.przyg, 'letter-spacing': 2 });
      if (dz.length) {
        const t0 = dz[0].t, t1 = Math.max(t0 + 60, tasma ?? teraz());
        rodzaje.forEach((r, i) => {
          const y = Y0 + 20 + i * ((Y1 - Y0 - 20) / rodzaje.length);
          txt(prawy, X0, y + 4, r.toUpperCase(), { 'font-size': 11, fill: KOLOR_DZIENNIKA[r], 'letter-spacing': 1 });
          el('line', { x1: X0 + 84, y1: y, x2: X1, y2: y, stroke: K.siat }, prawy);
          for (const d of dz.filter((d) => (d.rodzaj || 'system') === r)) {
            const x = X0 + 84 + ((d.t - t0) / (t1 - t0)) * (X1 - X0 - 84);
            const wyb = wybranaPozycja()?.t === d.t && wybranaPozycja()?.tekst === d.tekst;
            el('rect', { x: x - (wyb ? 2 : 1), y: y - (wyb ? 9 : 6), width: wyb ? 4 : 2, height: wyb ? 18 : 12, fill: wyb ? K.biel : KOLOR_DZIENNIKA[r] }, prawy);
          }
        });
        txt(prawy, X0 + 84, Y1 + 20, data(t0), { 'font-size': 12, fill: K.przyg });
        txt(prawy, X1, Y1 + 20, data(t1), { 'font-size': 12, 'text-anchor': 'end', fill: K.przyg });
      }
    }
  }

  function rysujKontrolki() {
    for (const k of kategorie) {
      const on = k.k === kat;
      k.gas.setAttribute('opacity', on ? 0 : 0.8);
      k.blask.setAttribute('opacity', on ? 0.55 : 0);
    }
    for (const q of przelaczniki) {
      const on = !!nastawy[q.k];
      q.gas.setAttribute('opacity', on ? 0 : 0.75);
      q.swiatlo.setAttribute('opacity', on ? 0.7 : 0);
      q.rdzen.setAttribute('opacity', on ? 0.5 : 0);
    }
    for (const f of filtry) {
      const on = nastawy.filtry[f.s] !== false;
      f.gas.setAttribute('opacity', on ? 0 : 0.62);
      f.kreska.setAttribute('opacity', on ? 0.9 : 0);
    }
    const x = wybranaPozycja(), zywo = tasma == null, R = x && (x.rek || rekordy()[x.klucz]);
    const dostepne = {
      skanuj: zywo && x && ['radar', 'czujniki'].includes(x.zrodlo) && !x.skan?.trwa,
      sledz: zywo && x && x.zrodlo === 'radar' && x.klucz.startsWith('s'),
      porownaj: !!x && x.rodzaj !== 'wpis',
      zapisz: !!x && (x.rodzaj === 'kartridz' ? !x.kart.wgrano : x.rodzaj !== 'wpis' && (zywo || R)),
      przekaz: !!x && !['wpis', 'kartridz'].includes(x.rodzaj) && (zywo || R),
      ukryj: !!x && !['wpis', 'kartridz', 'frakcja'].includes(x.rodzaj) && (zywo || R),
    };
    const zapalone = { sledz: !!x && nastawy.sledz === x.klucz, porownaj: !!porownanie, zapisz: !!R?.zapisany, ukryj: !!R?.ukryty, skanuj: !!x?.skan?.trwa };
    for (const a of akcje) {
      a.ok = !!dostepne[a.k] && !zajety;
      a.gas.setAttribute('opacity', a.ok || zapalone[a.k] ? 0 : 0.55);
      a.swiatlo.setAttribute('opacity', zapalone[a.k] ? 0.32 : 0);
      a.traf.style.cursor = a.ok ? 'pointer' : 'default';
    }
    const nowe = (D?.kartridze || []).some((k) => !k.wgrano);
    slotGas.setAttribute('opacity', nowe ? 0 : 0.85);
    slotSwiatlo.setAttribute('opacity', kat === 'kartridze' ? 0.6 : 0);
  }

  function rysujTasme() {
    wyczysc(znaczniki);
    const { t0, t1 } = zakresTasmy();
    const X = (t) => TASMA.x0 + 14 + ((t - t0) / (t1 - t0)) * (TASMA.x1 - TASMA.x0 - 28);
    for (const m of D?.migawki || []) el('line', { x1: X(m.t), y1: 880, x2: X(m.t), y2: 887, stroke: '#57d9ff', 'stroke-width': 1.2, opacity: 0.8 }, znaczniki);
    for (const d of D?.dziennik || []) el('line', { x1: X(d.t), y1: 905, x2: X(d.t), y2: 911, stroke: KOLOR_DZIENNIKA[d.rodzaj] || K.przyg, 'stroke-width': 1, opacity: 0.8 }, znaczniki);
    const u = tasma == null ? 1 : (tasma - t0) / (t1 - t0);
    uchwyt.setAttribute('transform', `translate(${TASMA.x0 + 14 + u * (TASMA.x1 - TASMA.x0 - 28) - TASMA.uchwytX} 0)`);
    czasPodpis.textContent = tasma == null ? 'NA ŻYWO' : 'ODCZYT ARCHIWALNY';
    czasPodpis.setAttribute('fill', tasma == null ? '#6dffa0' : K.bursztyn);
    czasTxt.textContent = czasGry(tasma ?? teraz());
    czasTxt.setAttribute('fill', tasma == null ? K.jasny : K.bursztyn);
  }
  function zakresTasmy() {
    const t1 = teraz();
    let t0 = t1 - 3600;
    for (const m of D?.migawki || []) t0 = Math.min(t0, m.t);
    for (const d of D?.dziennik || []) t0 = Math.min(t0, d.t);
    return { t0, t1: Math.max(t1, t0 + 60) };
  }

  function rysuj() {
    if (!zywy) return;
    biezace = pozycje();
    poprawWybor();
    rysujNaglowek(); rysujListe(); rysujPrawy(); rysujKarte(); rysujArchiwum(); rysujStopke(); rysujKomunikat(); rysujKontrolki(); rysujTasme();
  }

  // ---------- sterowanie ----------
  const punkt = (ev) => { const m = svg.getScreenCTM(); if (!m) return { x: 0, y: 0 }; const q = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m.inverse()); return { x: q.x, y: q.y }; };
  function przeciagaj(elem, start, ruch, koniec) {
    elem.addEventListener('pointerdown', (ev) => {
      ev.preventDefault(); elem.setPointerCapture(ev.pointerId);
      const st = start?.(punkt(ev));
      ruch(punkt(ev), st);
      const m = (e) => ruch(punkt(e), st);
      const k = () => { elem.removeEventListener('pointermove', m); elem.removeEventListener('pointerup', k); elem.removeEventListener('pointercancel', k); koniec?.(); };
      elem.addEventListener('pointermove', m); elem.addEventListener('pointerup', k); elem.addEventListener('pointercancel', k);
    });
  }
  for (const k of kategorie) k.traf.addEventListener('click', () => { kat = k.k; rysuj(); });
  slotTraf.addEventListener('click', () => { kat = kat === 'kartridze' ? 'kontakty' : 'kartridze'; rysuj(); });
  const krok = (o) => {
    if (!biezace.length) return;
    const i = biezace.findIndex((x) => x.klucz === wybrany[kat]);
    wybrany[kat] = biezace[ogr(i + o, 0, biezace.length - 1)].klucz;
    rysuj();
  };
  for (const s of strzalki) s.traf.addEventListener('click', () => { s.wcisniety = 1; krok(s.k); });
  lista.addEventListener('wheel', (ev) => { ev.preventDefault(); krok(Math.sign(ev.deltaY)); }, { passive: false });
  przeciagaj(kulaTraf, (pt) => ({ ...pt, yaw: obrot.yaw, pitch: obrot.pitch }), (pt, st) => {
    obrot.yaw = st.yaw + (pt.x - st.x) * 0.03; obrot.pitch = ogr(st.pitch + (pt.y - st.y) * 0.03, -1.3, 1.3); obrot.ostatni = performance.now();
    kulaTraf.style.cursor = 'grabbing';
  }, () => { kulaTraf.style.cursor = 'grab'; });
  kulaTraf.addEventListener('wheel', (ev) => { ev.preventDefault(); obrot.zoom = ogr(obrot.zoom * (ev.deltaY > 0 ? 0.92 : 1.08), 0.5, 1.6); obrot.ostatni = performance.now(); }, { passive: false });
  for (const q of przelaczniki) q.traf.addEventListener('click', () => zmien((n) => { n[q.k] = !n[q.k]; }));
  for (const f of filtry) f.traf.addEventListener('click', () => zmien((n) => { n.filtry[f.s] = !n.filtry[f.s]; }));
  przeciagaj(tasmaTraf, null, (pt) => {
    const { t0, t1 } = zakresTasmy();
    const u = ogr((pt.x - TASMA.x0 - 14) / (TASMA.x1 - TASMA.x0 - 28), 0, 1);
    if (u > 0.985) tasma = null;
    else {
      let T = t0 + u * (t1 - t0);
      // przyciąganie do najbliższej migawki
      let naj = null;
      for (const m of D?.migawki || []) if (naj == null || Math.abs(m.t - T) < Math.abs(naj - T)) naj = m.t;
      if (naj != null && Math.abs(naj - T) < (t1 - t0) * 0.02) T = naj;
      tasma = T;
    }
    rysuj();
  });

  async function wykonaj(op, dane, opisBledu) {
    if (!opcje.akcja) { pokaz('Konsola bez łącza z komputerem pokładowym.'); return; }
    zajety = true; rysujKontrolki();
    try {
      const r = await opcje.akcja(op, dane);
      if (r?.komunikat) pokaz(r.komunikat, '#6dffa0');
    } catch (e) { pokaz(e?.message || opisBledu, '#ff5b4f'); }
    finally { zajety = false; if (zywy) rysuj(); }
  }
  for (const a of akcje) a.traf.addEventListener('click', () => {
    if (!a.ok) return;
    a.wcisniety = 1;
    const x = wybranaPozycja();
    if (!x) return;
    if (a.k === 'sledz') { zmien((n) => { n.sledz = n.sledz === x.klucz ? '' : x.klucz; }); pokaz(nastawy.sledz ? `Śledzenie: ${x.nazwa}` : 'Śledzenie zakończone'); return; }
    if (a.k === 'porownaj') {
      porownanie = porownanie ? null : { ...x };
      pokaz(porownanie ? 'Wybierz drugi wpis' : 'Porównanie wyłączone');
      rysuj(); return;
    }
    if (a.k === 'zapisz' && x.rodzaj === 'kartridz') { wykonaj('kartridz', { id: x.kart.id }, 'Nie udało się wgrać kartridża.'); return; }
    wykonaj(a.k, { klucz: x.klucz }, 'Komputer pokładowy odrzucił polecenie.');
  });

  // ---------- klatka: hologram, miotła radaru, błyski ----------
  let poprzedni = performance.now(), faza = 0, skanOstatni = 0;
  function rzut(m, cx, cy, s) {
    const { yaw, pitch } = obrot, cy_ = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    return m.v.map(([x, y, z]) => {
      const x1 = x * cy_ - y * sy, y1 = x * sy + y * cy_;
      const y2 = y1 * cp - z * sp, z2 = y1 * sp + z * cp;
      const f = 1 / (1 + y2 * 0.12);
      return [cx + x1 * s * f, cy - z2 * s * f];
    });
  }
  function klatka(chwila) {
    if (!zywy) return;
    const dt = Math.min(0.1, (chwila - poprzedni) / 1000); poprzedni = chwila; faza += dt;
    if (chwila - obrot.ostatni > 4000) obrot.yaw += dt * 0.35;
    const x = wybranaPozycja();
    const rodzaj = x && x.rodzaj !== 'wpis' ? (x.rodzaj === 'jednostka' ? 'statek' : x.rodzaj) : null;
    const mini = kat === 'kontakty', bezHolo = kat === 'dziennik' || !rodzaj;
    if (bezHolo) { holoSciezka.setAttribute('d', ''); holoPoswiata.setAttribute('d', ''); holoTlo.setAttribute('opacity', 0); holoPodpis.textContent = ''; holoSkan.setAttribute('opacity', 0); }
    else {
      const m = siatkaDla(rodzaj), c = mini ? MINI : HOLO, s = c.s * (mini ? 1 : obrot.zoom) * (rodzaj === 'planeta' ? 0.85 : 1);
      const P = rzut(m, c.cx, c.cy, s);
      const d = m.e.map(([a, b]) => `M${P[a][0].toFixed(1)},${P[a][1].toFixed(1)}L${P[b][0].toFixed(1)},${P[b][1].toFixed(1)}`).join('');
      const kol = KOLOR_STRONY[x.strona] && x.rodzaj !== 'planeta' && x.rodzaj !== 'instalacja' ? KOLOR_STRONY[x.strona] : '#9fe3ff';
      holoSciezka.setAttribute('d', d); holoPoswiata.setAttribute('d', d);
      holoSciezka.setAttribute('stroke', kol); holoPoswiata.setAttribute('stroke', kol);
      holoSciezka.setAttribute('opacity', 0.75 + Math.sin(faza * 7) * 0.08 + (Math.random() < 0.02 ? -0.4 : 0));
      holoTlo.setAttribute('opacity', mini ? 0 : 1);
      holoPodpis.textContent = mini ? '' : skr(x.nazwa, 40);
      if (x.skan?.trwa) {
        const yy = c.cy - s * 1.1 + ((faza * 0.9) % 1) * s * 2.2;
        holoSkan.setAttribute('x1', c.cx - s * 1.3); holoSkan.setAttribute('x2', c.cx + s * 1.3); holoSkan.setAttribute('y1', yy); holoSkan.setAttribute('y2', yy);
        holoSkan.setAttribute('opacity', 0.7);
        if (chwila - skanOstatni > 1000) { skanOstatni = chwila; rysujKarte(); if (teraz() >= x.skan.trwa + 0.5) { x.skan = null; opcje.odswiez?.(); } }
      } else holoSkan.setAttribute('opacity', 0);
    }
    // miotła radaru
    if (kat === 'kontakty' && tasma == null && D) {
      const a = (faza * 1.4) % (Math.PI * 2) - Math.PI / 2, a0 = a - 0.5, { cx, cy, r } = RADAR;
      radarMiotla.setAttribute('d', `M${cx},${cy} L${cx + Math.cos(a0) * r},${cy + Math.sin(a0) * r} A${r},${r} 0 0,1 ${cx + Math.cos(a) * r},${cy + Math.sin(a) * r} Z`);
      radarMiotla.setAttribute('opacity', nastawy.skan ? 0.12 : 0.05);
    } else radarMiotla.setAttribute('opacity', 0);
    // kula: odblask wędruje z obrotem
    kulaBlask.setAttribute('cx', KULA.cx - 14 + Math.sin(obrot.yaw) * 10); kulaBlask.setAttribute('cy', KULA.cy - 16 + Math.sin(obrot.pitch) * 8);
    // dioda kartridża mruga, gdy jest niewgrany
    const nowe = (D?.kartridze || []).some((k) => !k.wgrano);
    slotLed.setAttribute('opacity', nowe ? 0.55 + 0.45 * Math.sin(faza * 4) : 0);
    for (const b of [...akcje, ...strzalki]) { if (b.wcisniety > 0) { b.wcisniety = Math.max(0, b.wcisniety - dt * 5); b.blysk.setAttribute('opacity', b.wcisniety * 0.35); } }
    if (komunikat && Date.now() > komunikat.do) rysujKomunikat();
    if (tasma == null && Math.floor(faza) !== Math.floor(faza - dt)) czasTxt.textContent = czasGry(teraz());
    requestAnimationFrame(klatka);
  }
  requestAnimationFrame(klatka);

  function ustaw(dane) {
    D = dane?.dane || null;
    if (dane?.nastawy) nastawy = poprawNastawy(dane.nastawy);
    if (dane?.teraz != null) przesuniecieZegara = dane.teraz - Date.now() / 1000;
    if (porownanie && D) {
      // odśwież dane zapamiętanego wpisu, jeśli wciąż jest na listach
      const tam = [...(D.kontakty || []), ...(D.planety || []), ...(D.frakcje || [])].find((k) => k.klucz === porownanie.klucz);
      if (tam) porownanie = { ...porownanie, ...tam };
    }
    rysuj();
  }

  rysuj();
  return { ustaw, zatrzymaj: () => { zywy = false; }, nastawy: () => nastawy };
}
