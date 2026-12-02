// Pulpit nawigacji automatycznej Kom'rka (stanowisko 4 kokpitu): ekran i kontrolki w wycięciach ramki
// assets/wnetrza/nawigacja-panel-ramka.webp (układ 1531×1027). Szachownica „przezroczystości” jest w obrazie wpieczona,
// więc panel wycina ją raz na płótnie (ramkaNawigacji) i podkłada pod wycięcia własne ekrany i przyciski:
//   lewe przyciski: rodzaj etapu do dodania — lot podświetlny (w układzie), skok (do innego układu), orbita (wariant),
//                   lądowanie (lądowiska planety końca trasy); piąty czyści plan (drugie wciśnięcie potwierdza);
//   pokrętło CEL: kolejny cel danego rodzaju (kółko / prawy przycisk — wstecz); pokrętło SKALA: przybliżenie mapy;
//   dolne przyciski: Wyznacz kurs (nawikomputer liczy pierwszy etap), Dodaj etap, Usuń etap (zaznaczony w planie),
//                    Start (pierwszy etap; skok — dźwignią), Stop (przerywa lot albo skok);
//   pasek: przełączniki Auto-etap (pulpit sam startuje kolejne etapy, póki konsola jest otwarta), Ostrzeganie (wrogie
//          kontakty radaru zapalają czerwoną diodę), Bliska orbita (wariant wyjścia ze skoku), Mapa układu (km od słońca
//          zamiast parseków); oś trasy z etapami i komunikaty nawikomputera;
//   dźwignia: skok w nadprzestrzeń — odblokowana, gdy pierwszy etap to skok ze świeżo wyznaczonym kursem;
//   diody: zielona — kurs wyznaczony albo statek w ruchu; czerwona — ostrzeżenie (wrogowie, komputer, błąd).
// Ekran: mapa trasy; z prawej Plan lotu i Nawikomputer; we wcięciu u góry kurs, odległość i ETA.
// Nastawy (przełączniki) idą przez opcje.zmiana, działania przez opcje.akcja(op, dane) → Promise z odpowiedzią
// serwera (api/?a=kokpit_nawigacja, api/kokpit.php). Podgląd bez serwera: gm/nawigacja-panel.html.

import { czasGry } from '../rdzen/narzedzia.js';

const NS = 'http://www.w3.org/2000/svg';
let licznikPaneli = 0;

export const RAMKA_NAWIGACJA = new URL('../../assets/wnetrza/nawigacja-panel-ramka.webp', import.meta.url).href;
const W = 1531, H = 1027;

export const NASTAWY_DOMYSLNE = () => ({ auto: false, wrogowie: true, bliska: true, uklad: true });
export function poprawNastawy(n) {
  const d = NASTAWY_DOMYSLNE();
  for (const k in d) if (n?.[k] != null) d[k] = !!n[k];
  return d;
}

// ---------- ramka: wycięcie wpieczonej szachownicy ----------
// Jasne, szare piksele w spójnych plamach (od 30 px) stają się przezroczyste; brzeg (2 px) — półprzezroczysty,
// z kolorem odmieszanym od jasnego tła, żeby nie zostawała jasna obwódka.
function wytnijSzachownice(px, w, h) {
  const n = w * h, m = new Uint8Array(n), kol = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
    if (Math.max(r, g, b) - Math.min(r, g, b) <= 8 && Math.min(r, g, b) >= 188) m[i] = 1;
  }
  for (let s = 0; s < n; s++) {
    if (m[s] !== 1) continue;
    let a = 0, z = 0;
    kol[z++] = s; m[s] = 4;
    while (a < z) {
      const p = kol[a++], x = p % w;
      if (x > 0 && m[p - 1] === 1) { m[p - 1] = 4; kol[z++] = p - 1; }
      if (x < w - 1 && m[p + 1] === 1) { m[p + 1] = 4; kol[z++] = p + 1; }
      if (p >= w && m[p - w] === 1) { m[p - w] = 4; kol[z++] = p - w; }
      if (p < n - w && m[p + w] === 1) { m[p + w] = 4; kol[z++] = p + w; }
    }
    const wynik = z >= 30 ? 2 : 3;
    for (let i = 0; i < z; i++) m[kol[i]] = wynik;
  }
  for (let i = 0; i < n; i++) if (m[i] === 2) px[i * 4 + 3] = 0;
  const T = 225;
  for (const zrodlo of [2, 5]) {
    const brzeg = [];
    for (let p = 0; p < n; p++) {
      if (m[p] === 2 || m[p] === 5 || m[p] === 6) continue;
      const x = p % w;
      if ((x > 0 && m[p - 1] === zrodlo) || (x < w - 1 && m[p + 1] === zrodlo) || (p >= w && m[p - w] === zrodlo) || (p < n - w && m[p + w] === zrodlo)) brzeg.push(p);
    }
    for (const p of brzeg) {
      const r = px[p * 4], g = px[p * 4 + 1], b = px[p * 4 + 2];
      const jas = (r + g + b) / 3;
      m[p] = zrodlo === 2 ? 5 : 6;
      if (Math.max(r, g, b) - Math.min(r, g, b) > 26 || jas < 70) continue;
      const a = Math.max(0.15, Math.min(1, (T - jas) / (T - 25)));
      for (let k = 0; k < 3; k++) px[p * 4 + k] = Math.max(0, Math.min(255, (px[p * 4 + k] - (1 - a) * T) / a));
      px[p * 4 + 3] = Math.round(a * 255);
    }
  }
}

// Obraz ramki z wyciętą szachownicą (i z prawdziwą przezroczystością — bez zmian) jako adres blob:, raz na adres.
// Odrzuca, gdy obrazka nie ma — wtedy pulpit zostaje przy swojej ramce.
const ramki = new Map();
export function ramkaBezSzachownicy(url, w, h) {
  if (!ramki.has(url)) {
    ramki.set(url, (async () => {
      const img = new Image();
      img.src = url;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, w, h);
      const obraz = g.getImageData(0, 0, w, h);
      wytnijSzachownice(obraz.data, w, h);
      g.putImageData(obraz, 0, 0);
      const blob = (await new Promise((r) => c.toBlob(r, 'image/webp', 0.92))) || (await new Promise((r) => c.toBlob(r, 'image/png')));
      return URL.createObjectURL(blob);
    })().catch((e) => { ramki.delete(url); throw e; }));
  }
  return ramki.get(url);
}
export const ramkaNawigacji = () => ramkaBezSzachownicy(RAMKA_NAWIGACJA, W, H).catch(() => RAMKA_NAWIGACJA);

// ---------- kontrolki ramki (piksele obrazu) ----------
const EKRAN = { x0: 297, y0: 97, x1: 1061, y1: 609 };
const WCIECIE = { x0: 594, y0: 25, x1: 932, y1: 69 };
const PLAN = { x0: 1108, y0: 98, x1: 1456, y1: 396, wiersz: 31, ile: 7, y: 150 };
const KOMP = { x0: 1108, y0: 429, x1: 1456, y1: 605 };
const PASEK = { x0: 83, y0: 791, x1: 1250, y1: 944 };
const DZWIGNIA = { x0: 1310, y0: 653, x1: 1453, y1: 944, okno: [1352, 882, 61, 36] };
const LED = { zielona: [1497, 260], czerwona: [1497, 286] };
const TRYBY = [
  { k: 'lot', nazwa: 'Lot', pod: 'podświetlny', y0: 103, y1: 171, opis: 'Etap: lot podświetlny do planety albo księżyca tego układu' },
  { k: 'skok', nazwa: 'Skok', pod: 'nadprzestrzeń', y0: 200, y1: 268, opis: 'Etap: skok w nadprzestrzeń do innego układu' },
  { k: 'orbita', nazwa: 'Orbita', pod: 'zmiana wariantu', y0: 296, y1: 365, opis: 'Etap: zmiana orbity (bliska, średnia, daleka, krawędź układu)' },
  { k: 'ladowanie', nazwa: 'Lądowanie', pod: 'lądowisko', y0: 393, y1: 461, opis: 'Etap: lądowanie na znanym lądowisku planety końca trasy' },
  { k: 'wyczysc', nazwa: 'Wyczyść', pod: 'cały plan', y0: 490, y1: 559, opis: 'Wyczyść plan lotu (wciśnij drugi raz, żeby potwierdzić)' },
];
const TRYBY_X = [64, 260];
const POKRETLA = [
  { k: 'cel', nazwa: 'CEL', cx: 119.5, cy: 708.5, r: 46, opis: 'Pokrętło CEL: następny cel (kółko albo prawy przycisk — poprzedni)' },
  { k: 'skala', nazwa: 'SKALA', cx: 247.5, cy: 708.5, r: 46, opis: 'Pokrętło SKALA: przybliżenie mapy (kółko albo prawy przycisk — oddalenie)' },
];
const PRZYCISKI = [
  { k: 'wyznacz', nazwa: 'Wyznacz kurs', x0: 333, x1: 486, opis: 'Wyznacz kurs: nawikomputer liczy pierwszy etap planu (czas, trasa, ETA)' },
  { k: 'dodaj', nazwa: 'Dodaj etap', x0: 514, x1: 668, opis: 'Dodaj etap: wybrany cel na koniec planu lotu' },
  { k: 'usun', nazwa: 'Usuń etap', x0: 696, x1: 851, opis: 'Usuń etap zaznaczony w planie lotu' },
  { k: 'start', nazwa: 'Start', x0: 882, x1: 1036, opis: 'Start: rozkaz pierwszego etapu (skok — dźwignią)' },
  { k: 'stop', nazwa: 'Stop · przerwij', x0: 1067, x1: 1269, opis: 'Stop: przerwij lot podświetlny albo skok (wyjście awaryjne)' },
];
const PRZYCISKI_Y = [659, 754];
const PRZELACZNIKI = [
  { k: 'auto', nazwa: 'Auto-etap', x: 92, y: 803, opis: 'Auto-etap: po końcu etapu pulpit sam wyznacza i startuje następny (gdy konsola jest otwarta)' },
  { k: 'wrogowie', nazwa: 'Ostrzeganie', x: 252, y: 803, opis: 'Ostrzeganie: wrogie kontakty radaru zapalają czerwoną diodę' },
  { k: 'bliska', nazwa: 'Bliska orbita', x: 92, y: 875, opis: 'Bliska orbita: skok kończy się na bliskiej orbicie (wyłączone — dalekiej)' },
  { k: 'uklad', nazwa: 'Mapa układu', x: 252, y: 875, opis: 'Mapa układu: mapa w km od słońca (wyłączone — mapa sektora w parsekach)' },
];
const PRZEL_W = 152, PRZEL_H = 58;

const K = { tlo0: '#04121a', tlo1: '#01080d', siat: '#0d3346', linia: '#1d5b78', przyg: '#3f8fb0', jasny: '#9fe3ff', biel: '#e6faff',
  bursztyn: '#ffb347', zolty: '#ffd27a', fiolet: '#c08cff', zielony: '#6dffa0', czerwony: '#ff5b4f', twarz: '#0a1a24', twarz2: '#050d13' };
const KOLOR_ETAPU = { lot: K.bursztyn, skok: K.fiolet, orbita: K.jasny, ladowanie: K.zielony };
const ZNAK_ETAPU = { lot: '➝', skok: '⇶', orbita: '◎', ladowanie: '⤓' };
const WARIANTY = [
  { wariant: 'bliska', nazwa: 'Orbita bliska' }, { wariant: 'srednia', nazwa: 'Orbita średnia' },
  { wariant: 'daleka', nazwa: 'Orbita daleka' }, { wariant: 'krawedz', nazwa: 'Krawędź układu' },
];
const NAZWA_RUCHU = { skok: 'SKOK', lot: 'LOT', orbita: 'ORBITA', ladowanie: 'ATMOSFERA', manewr: 'MANEWR' };
const SKALE_GAL = [0.25, 1, 4, 16, 64, 256];
const SKALE_UKL = [1, 0.45, 0.2, 0.08, 0.03];
const KM_NA_AU = 149597870.7, KM_NA_PC = 3.0857e13;
const NAPIS = 'Bahnschrift, "DIN Alternate", "Arial Narrow", "Roboto Condensed", sans-serif';
const MONO = 'Consolas, "Lucida Console", monospace';

const ogr = (v, a, b) => Math.max(a, Math.min(b, v));
const skr = (s, n) => { s = String(s ?? ''); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
const liczba = (v, m = 1) => (v == null || Number.isNaN(Number(v)) ? '—' : Number(v).toLocaleString('pl-PL', { maximumFractionDigits: m }));
const data = (t) => (t ? czasGry(t) : '—');
function trwanie(s) {
  if (s == null || !Number.isFinite(s)) return '—';
  s = Math.max(0, Math.round(s));
  const d = Math.floor(s / 86400), g = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d) return `${d} d ${g} h`;
  if (g) return `${g} h ${String(m).padStart(2, '0')} min`;
  if (m) return s % 60 && m < 10 ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${m} min`;
  return `${s} s`;
}
const odleglosc = (pc) => (pc == null ? '—' : pc < 0.05 ? `${liczba(pc * KM_NA_PC / KM_NA_AU, 2)} j.a.` : `${liczba(pc, pc < 1 ? 3 : 2)} pc`);
const krotko = (s) => (s == null || !Number.isFinite(s) ? '—' : s >= 86400 ? `${Math.floor(s / 86400)} d ${Math.floor((s % 86400) / 3600)} h` : s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')} h` : `${Math.max(0, Math.ceil(s / 60))} min`);

export function utworzPanelNawigacji(svg, opcje = {}) {
  const p = `np${++licznikPaneli}-`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const el = (tag, at = {}, rodzic = svg, tekst) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (tekst != null) e.textContent = tekst; rodzic.appendChild(e); return e; };
  const g = (rodzic, at = {}) => el('g', at, rodzic);
  const txt = (r, x, y, s, at = {}) => el('text', { x, y, fill: K.jasny, 'font-size': 14, 'font-family': MONO, ...at }, r, s);
  const napis = (r, x, y, s, rozm, at = {}) => el('text', { x, y, fill: '#ffe2c4', 'font-size': rozm, 'font-family': NAPIS, 'font-weight': 600,
    'font-stretch': 'condensed', 'text-anchor': 'middle', 'pointer-events': 'none', ...at }, r, s);
  const wyczysc = (e) => { while (e.firstChild) e.firstChild.remove(); };
  const trafienie = (r, x, y, w, h, opis, at = {}) => { const t = el('rect', { x, y, width: w, height: h, fill: 'transparent', style: 'cursor:pointer', ...at }, r); el('title', {}, t, opis); return t; };

  const defs = el('defs');
  defs.innerHTML = `
    <clipPath id="${p}ekran"><rect x="${EKRAN.x0}" y="${EKRAN.y0}" width="${EKRAN.x1 - EKRAN.x0}" height="${EKRAN.y1 - EKRAN.y0}"/></clipPath>
    <clipPath id="${p}pasek"><rect x="${PASEK.x0}" y="${PASEK.y0}" width="${PASEK.x1 - PASEK.x0}" height="${PASEK.y1 - PASEK.y0}"/></clipPath>
    <linearGradient id="${p}szklo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${K.tlo0}"/><stop offset="1" stop-color="${K.tlo1}"/></linearGradient>
    <linearGradient id="${p}twarz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16303d"/><stop offset=".5" stop-color="${K.twarz}"/><stop offset="1" stop-color="${K.twarz2}"/></linearGradient>
    <linearGradient id="${p}twarzW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a2c10"/><stop offset=".55" stop-color="#2a1806"/><stop offset="1" stop-color="#140a02"/></linearGradient>
    <radialGradient id="${p}galka" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#5c6970"/><stop offset=".45" stop-color="#262e33"/><stop offset="1" stop-color="#090c0e"/></radialGradient>
    <pattern id="${p}skan" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="1" fill="rgba(160,230,255,.025)"/></pattern>
    <radialGradient id="${p}odblask" cx="35%" cy="20%" r="70%"><stop offset="0" stop-color="rgba(160,230,255,.06)"/><stop offset="1" stop-color="rgba(160,230,255,0)"/></radialGradient>
    <radialGradient id="${p}slonce"><stop offset="0" stop-color="#fff6cf"/><stop offset=".4" stop-color="#ffc35a"/><stop offset="1" stop-color="#ffc35a" stop-opacity="0"/></radialGradient>
    <radialGradient id="${p}ledZ"><stop offset="0" stop-color="#e8ffe8"/><stop offset=".35" stop-color="#5dff6a"/><stop offset="1" stop-color="#5dff6a" stop-opacity="0"/></radialGradient>
    <radialGradient id="${p}ledC"><stop offset="0" stop-color="#ffe8e0"/><stop offset=".35" stop-color="#ff4a3a"/><stop offset="1" stop-color="#ff4a3a" stop-opacity="0"/></radialGradient>
    <filter id="${p}poswiata" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.4"/></filter>`;

  // ================= pod ramką: ekrany i twarze przycisków =================
  const ekran = g(svg, { 'clip-path': `url(#${p}ekran)` });
  el('rect', { x: EKRAN.x0, y: EKRAN.y0, width: EKRAN.x1 - EKRAN.x0, height: EKRAN.y1 - EKRAN.y0, fill: `url(#${p}szklo)` }, ekran);
  for (let x = EKRAN.x0 + 20; x < EKRAN.x1; x += 40) el('line', { x1: x, y1: EKRAN.y0, x2: x, y2: EKRAN.y1, stroke: K.siat, 'stroke-width': 0.5, opacity: 0.45 }, ekran);
  for (let y = EKRAN.y0 + 20; y < EKRAN.y1; y += 40) el('line', { x1: EKRAN.x0, y1: y, x2: EKRAN.x1, y2: y, stroke: K.siat, 'stroke-width': 0.5, opacity: 0.45 }, ekran);
  const mapa = g(ekran);
  const mapaNaglowek = g(ekran);
  el('rect', { x: EKRAN.x0, y: EKRAN.y0, width: EKRAN.x1 - EKRAN.x0, height: EKRAN.y1 - EKRAN.y0, fill: `url(#${p}skan)`, 'pointer-events': 'none' }, ekran);
  el('rect', { x: EKRAN.x0, y: EKRAN.y0, width: EKRAN.x1 - EKRAN.x0, height: EKRAN.y1 - EKRAN.y0, fill: `url(#${p}odblask)`, 'pointer-events': 'none' }, ekran);

  const szyba = (o) => el('rect', { x: o.x0, y: o.y0, width: o.x1 - o.x0, height: o.y1 - o.y0, fill: `url(#${p}szklo)` });
  szyba(WCIECIE);
  const wciecie = g(svg);
  szyba(PLAN);
  const planG = g(svg);
  szyba(KOMP);
  const kompG = g(svg);
  el('rect', { x: PASEK.x0, y: PASEK.y0, width: PASEK.x1 - PASEK.x0, height: PASEK.y1 - PASEK.y0, fill: '#060c10' });
  const pasek = g(svg, { 'clip-path': `url(#${p}pasek)` });
  const os = g(pasek);
  const komunikatTxt = txt(pasek, 432, 926, '', { 'font-size': 17, fill: K.bursztyn });
  el('rect', { x: DZWIGNIA.x0, y: DZWIGNIA.y0, width: DZWIGNIA.x1 - DZWIGNIA.x0, height: DZWIGNIA.y1 - DZWIGNIA.y0, fill: '#070b0e' });
  const dzwigniaG = g(svg);

  // twarze lewych przycisków (tryby)
  const tryby = TRYBY.map((t) => {
    const r = g(svg);
    const wyczyscT = t.k === 'wyczysc';
    const twarz = el('rect', { x: TRYBY_X[0], y: t.y0, width: TRYBY_X[1] - TRYBY_X[0], height: t.y1 - t.y0, fill: `url(#${p}${wyczyscT ? 'twarzW' : 'twarz'})` }, r);
    const swiatlo = el('rect', { x: TRYBY_X[0] + 3, y: t.y0 + 3, width: TRYBY_X[1] - TRYBY_X[0] - 6, height: t.y1 - t.y0 - 6, rx: 4, fill: 'none',
      stroke: wyczyscT ? K.czerwony : K.bursztyn, 'stroke-width': 3, opacity: 0, filter: `url(#${p}poswiata)` }, r);
    const ikona = g(r, { transform: `translate(${TRYBY_X[0] + 36} ${(t.y0 + t.y1) / 2})` });
    ikonaTrybu(ikona, t.k);
    const n = napis(r, TRYBY_X[0] + 124, (t.y0 + t.y1) / 2 - 2, t.nazwa, 24);
    const pod = napis(r, TRYBY_X[0] + 124, (t.y0 + t.y1) / 2 + 20, t.pod, 14, { fill: '#c9b49a', 'font-weight': 400 });
    return { ...t, twarz, swiatlo, ikona, n, pod, r };
  });
  function ikonaTrybu(r, k) {
    const s = { fill: 'none', stroke: '#ffd9a8', 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
    if (k === 'lot') { el('path', { d: 'M-16 8 L14 -8 M6 -10 L14 -8 L11 0', ...s }, r); el('circle', { cx: -16, cy: 8, r: 3.5, ...s }, r); }
    else if (k === 'skok') { for (const dy of [-8, 0, 8]) el('path', { d: `M-18 ${dy} L10 ${dy}`, ...s, opacity: dy ? 0.6 : 1 }, r); el('path', { d: 'M6 -12 L16 0 L6 12', ...s }, r); }
    else if (k === 'orbita') { el('circle', { r: 7, ...s }, r); el('ellipse', { rx: 18, ry: 8, ...s, transform: 'rotate(-20)' }, r); }
    else if (k === 'ladowanie') { el('path', { d: 'M0 -16 L0 4 M-7 -3 L0 4 L7 -3 M-17 14 L17 14', ...s }, r); }
    else { el('path', { d: 'M-12 -12 L12 12 M12 -12 L-12 12', ...s, stroke: '#ff9d8a' }, r); }
  }

  // pokrętła
  const pokretla = POKRETLA.map((q) => {
    const r = g(svg);
    el('circle', { cx: q.cx, cy: q.cy, r: q.r + 2, fill: '#05080a' }, r);
    el('circle', { cx: q.cx, cy: q.cy, r: q.r - 4, fill: `url(#${p}galka)` }, r);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      el('line', { x1: q.cx + Math.cos(a) * (q.r - 10), y1: q.cy + Math.sin(a) * (q.r - 10), x2: q.cx + Math.cos(a) * (q.r - 5), y2: q.cy + Math.sin(a) * (q.r - 5), stroke: '#11171a', 'stroke-width': 2 }, r);
    }
    el('circle', { cx: q.cx, cy: q.cy, r: q.r - 20, fill: '#151b1f', stroke: '#2f383d', 'stroke-width': 1.5 }, r);
    const wskaz = g(r);
    el('line', { x1: q.cx, y1: q.cy - q.r + 12, x2: q.cx, y2: q.cy - q.r + 26, stroke: K.bursztyn, 'stroke-width': 4, 'stroke-linecap': 'round' }, wskaz);
    napis(r, q.cx, q.cy + 6, q.nazwa, 15, { fill: '#d6c2a8' });
    const traf = el('circle', { cx: q.cx, cy: q.cy, r: q.r, fill: 'transparent', style: 'cursor:pointer' }, r);
    el('title', {}, traf, q.opis);
    return { ...q, wskaz, traf, kat: 0 };
  });

  // dolne przyciski
  const przyciski = PRZYCISKI.map((a) => {
    const r = g(svg);
    const [y0, y1] = PRZYCISKI_Y;
    const twarz = el('rect', { x: a.x0, y: y0, width: a.x1 - a.x0, height: y1 - y0, fill: `url(#${p}${a.k === 'stop' ? 'twarzW' : 'twarz'})` }, r);
    const swiatlo = el('rect', { x: a.x0 + 4, y: y0 + 4, width: a.x1 - a.x0 - 8, height: y1 - y0 - 8, rx: 5, fill: 'none', stroke: a.k === 'stop' ? K.czerwony : K.bursztyn,
      'stroke-width': 3, opacity: 0, filter: `url(#${p}poswiata)` }, r);
    const ikona = g(r, { transform: `translate(${(a.x0 + a.x1) / 2} ${y0 + 33})` });
    ikonaAkcji(ikona, a.k);
    const n = napis(r, (a.x0 + a.x1) / 2, y1 - 18, a.nazwa, 21);
    const blysk = el('rect', { x: a.x0, y: y0, width: a.x1 - a.x0, height: y1 - y0, fill: '#ffe2b0', opacity: 0, style: 'mix-blend-mode:screen', 'pointer-events': 'none' }, r);
    return { ...a, twarz, swiatlo, n, blysk, ikona };
  });
  function ikonaAkcji(r, k) {
    const s = { fill: 'none', stroke: '#ffd9a8', 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
    if (k === 'wyznacz') { el('circle', { r: 13, ...s }, r); el('path', { d: 'M0 -19 L0 -8 M0 8 L0 19 M-19 0 L-8 0 M8 0 L19 0', ...s }, r); el('circle', { r: 2.5, fill: '#ffd9a8' }, r); }
    else if (k === 'dodaj') { el('rect', { x: -15, y: -15, width: 30, height: 30, rx: 5, ...s }, r); el('path', { d: 'M0 -8 L0 8 M-8 0 L8 0', ...s }, r); }
    else if (k === 'usun') { el('rect', { x: -15, y: -15, width: 30, height: 30, rx: 5, ...s }, r); el('path', { d: 'M-8 0 L8 0', ...s }, r); }
    else if (k === 'start') el('path', { d: 'M-9 -14 L13 0 L-9 14 Z', ...s, fill: 'rgba(255,217,168,.25)' }, r);
    else el('rect', { x: -12, y: -12, width: 24, height: 24, rx: 3, ...s, stroke: '#ffb0a0', fill: 'rgba(255,120,100,.2)' }, r);
  }

  // przełączniki w pasku
  const przelaczniki = PRZELACZNIKI.map((q) => {
    const r = g(pasek);
    el('rect', { x: q.x, y: q.y, width: PRZEL_W, height: PRZEL_H, rx: 7, fill: '#0c1820', stroke: '#24404f', 'stroke-width': 1.5 }, r);
    const lampaTlo = el('rect', { x: q.x + 10, y: q.y + 17, width: 30, height: 24, rx: 5, fill: '#1a2a33', stroke: '#33505f' }, r);
    const lampa = el('rect', { x: q.x + 13, y: q.y + 20, width: 24, height: 18, rx: 4, fill: K.bursztyn, opacity: 0 }, r);
    const blask = el('rect', { x: q.x + 9, y: q.y + 16, width: 32, height: 26, rx: 6, fill: K.bursztyn, opacity: 0, filter: `url(#${p}poswiata)` }, r);
    const n = txt(r, q.x + 48, q.y + 35, q.nazwa, { 'font-family': NAPIS, 'font-size': 17, 'font-weight': 600, fill: '#d8e8ef', 'pointer-events': 'none' });
    const traf = trafienie(r, q.x, q.y, PRZEL_W, PRZEL_H, q.opis);
    return { ...q, lampa, blask, n, lampaTlo, traf };
  });

  // ================= RAMKA =================
  const ramka = el('image', { x: 0, y: 0, width: W, height: H, 'pointer-events': 'none' });
  ramkaNawigacji().then((url) => ramka.setAttribute('href', url));

  // nad ramką: diody, światło dźwigni, trafienia
  const ledZ = el('circle', { cx: LED.zielona[0], cy: LED.zielona[1], r: 13, fill: `url(#${p}ledZ)`, opacity: 0, 'pointer-events': 'none' });
  const ledC = el('circle', { cx: LED.czerwona[0], cy: LED.czerwona[1], r: 13, fill: `url(#${p}ledC)`, opacity: 0, 'pointer-events': 'none' });
  const [ox, oy, ow, oh] = DZWIGNIA.okno;
  const oknoDzwigni = el('rect', { x: ox + 2, y: oy + 2, width: ow - 4, height: oh - 4, rx: 4, fill: '#3a0d08' });
  const oknoBlask = el('rect', { x: ox - 4, y: oy - 4, width: ow + 8, height: oh + 8, rx: 6, fill: K.czerwony, opacity: 0, filter: `url(#${p}poswiata)`, 'pointer-events': 'none' });
  const oknoTxt = napis(svg, ox + ow / 2, oy + oh / 2 + 6, '', 15, { fill: '#fff' });
  const dzwigniaTraf = trafienie(svg, DZWIGNIA.x0, DZWIGNIA.y0, DZWIGNIA.x1 - DZWIGNIA.x0, DZWIGNIA.y1 - DZWIGNIA.y0, 'Dźwignia skoku: skok w nadprzestrzeń (po wyznaczeniu kursu)');
  const trybyTraf = tryby.map((t) => trafienie(svg, TRYBY_X[0], t.y0, TRYBY_X[1] - TRYBY_X[0], t.y1 - t.y0, t.opis));
  const przyciskiTraf = przyciski.map((a) => trafienie(svg, a.x0, PRZYCISKI_Y[0], a.x1 - a.x0, PRZYCISKI_Y[1] - PRZYCISKI_Y[0], a.opis));
  const planTraf = g(svg);

  // ================= stan =================
  let nastawy = NASTAWY_DOMYSLNE();
  let nav = null, teraz0 = 0, odebrano = 0, radar = null;
  let tryb = 'skok';
  const wybor = { lot: 0, skok: 0, orbita: 0, ladowanie: 0 };
  const skala = { gal: 2, ukl: 0 };
  let zaznaczony = null;        // kod etapu zaznaczonego w planie
  let komunikat = '', komunikatBlad = false, komunikatDo = 0;
  let zajety = false, blad = false, wyczyscDo = 0;
  let autoPauza = 0;
  let autoUzbrojony = false;  // auto-etap rusza dopiero po końcu etapu, który pulpit widział w toku
  let zywy = true;

  const teraz = () => teraz0 + (Date.now() - odebrano) / 1000;
  const sterowanie = () => !!nav?.sterowanie;
  const pokaz = (s, czyBlad = false) => { komunikat = s || ''; komunikatBlad = czyBlad; komunikatDo = Date.now() + 9000; blad = czyBlad; rysujPasek(); rysujDiody(); };

  function kandydaci(t = tryb) {
    if (!nav) return [];
    const cele = nav.cele || [];
    if (t === 'lot') return cele.filter((c) => c.uklad && !c.tu);
    if (t === 'skok') return cele.filter((c) => !c.uklad);
    if (t === 'orbita') return WARIANTY;
    if (t === 'ladowanie') return nav.ladowiska || [];
    return [];
  }
  function wybrany(t = tryb) {
    const k = kandydaci(t);
    if (!k.length) return null;
    wybor[t] = ((wybor[t] % k.length) + k.length) % k.length;
    return k[wybor[t]];
  }
  const nazwaKandydata = (c) => c?.nazwa ?? '—';
  const etapy = () => nav?.etapy || [];
  const pierwszy = () => etapy()[0] || null;
  const wyliczenie = () => (nav?.wyliczenie && pierwszy() && nav.wyliczenie.etap === pierwszy().kod ? nav.wyliczenie : null);
  const wrogowie = () => (radar?.kontakty || []).filter((k) => k.strona === 'wrog');
  const skokGotowy = () => sterowanie() && pierwszy()?.rodzaj === 'skok' && !!wyliczenie() && !nav?.ruch && !nav?.w_toku;

  // ---------- działania ----------
  async function dzialaj(op, dane = {}) {
    if (!opcje.akcja) { pokaz('Konsola nie ma połączenia z nawikomputerem.', true); return null; }
    if (zajety) return null;
    zajety = true; rysujPrzyciski();
    try {
      const r = await opcje.akcja(op, dane);
      if (!zywy) return r;
      pokaz(r?.komunikat || '');
      return r;
    } catch (e) {
      if (zywy) pokaz(e?.message || 'Nawikomputer odrzucił polecenie.', true);
      return null;
    } finally { zajety = false; if (zywy) rysuj(); }
  }
  function blysnij(a) { a.blysk.animate?.([{ opacity: 0.35 }, { opacity: 0 }], { duration: 320 }); }

  function naTryb(t) {
    if (t.k === 'wyczysc') {
      if (!sterowanie()) { pokaz('Planem lotu steruje właściciel statku albo jego kapitan.', true); return; }
      if (!etapy().length) { pokaz('Plan lotu jest pusty.'); return; }
      if (Date.now() < wyczyscDo) { wyczyscDo = 0; dzialaj('wyczysc'); }
      else { wyczyscDo = Date.now() + 3000; pokaz('Wciśnij „Wyczyść” jeszcze raz, żeby usunąć wszystkie etapy.'); }
      rysujTryby();
      return;
    }
    tryb = t.k;
    const k = kandydaci();
    if (!k.length) pokaz(t.k === 'lot' ? 'Brak znanych celów w tym układzie.' : t.k === 'skok' ? 'Nawikomputer nie zna celów poza układem.'
      : t.k === 'ladowanie' ? 'Nie znasz lądowisk przy planecie końca trasy.' : '');
    rysuj();
  }
  function obrocCel(kier) {
    const k = kandydaci();
    if (!k.length) { pokaz('Brak celów dla tego rodzaju etapu.'); return; }
    wybor[tryb] = (wybor[tryb] + kier + k.length) % k.length;
    pokretla[0].kat += kier * 30;
    rysuj();
  }
  function obrocSkale(kier) {
    const uklad = trybMapy() === 'ukl';
    const kl = uklad ? 'ukl' : 'gal', n = (uklad ? SKALE_UKL : SKALE_GAL).length;
    const nowa = ogr(skala[kl] + (uklad ? kier : -kier), 0, n - 1);
    if (nowa === skala[kl]) return;
    skala[kl] = nowa;
    pokretla[1].kat += kier * 30;
    rysuj();
  }
  function naPrzycisk(a) {
    blysnij(a);
    if (a.k !== 'stop' && !sterowanie()) { pokaz('Nawigacją steruje właściciel statku albo jego kapitan.', true); return; }
    if (a.k === 'wyznacz') { if (!pierwszy()) { pokaz('Plan lotu jest pusty. Dodaj etap.'); return; } dzialaj('wyznacz'); }
    else if (a.k === 'dodaj') {
      const c = wybrany();
      if (!c) { pokaz('Wybierz cel pokrętłem CEL.'); return; }
      const dane = tryb === 'orbita' ? { wariant: c.wariant } : tryb === 'ladowanie' ? { lokacja_id: c.id }
        : { cel_id: c.id, ...(tryb === 'skok' ? { wariant: nastawy.bliska ? 'bliska' : 'daleka' } : {}) };
      dzialaj('dodaj', { rodzaj: tryb, ...dane }).then((r) => { if (r) zaznaczony = null; });
    } else if (a.k === 'usun') {
      const e = etapy().find((x) => x.kod === zaznaczony) || etapy()[etapy().length - 1];
      if (!e) { pokaz('Plan lotu jest pusty.'); return; }
      dzialaj('usun', { kod: e.kod }).then((r) => { if (r) zaznaczony = null; });
    } else if (a.k === 'start') {
      if (!pierwszy()) { pokaz('Plan lotu jest pusty. Dodaj etap.'); return; }
      if (pierwszy().rodzaj === 'skok') {
        oknoBlask.animate?.([{ opacity: 0.9 }, { opacity: 0 }], { duration: 700 });
        pokaz(wyliczenie() ? 'Skok uruchamia dźwignia po prawej.' : 'Skok: najpierw „Wyznacz kurs”, potem dźwignia.');
        return;
      }
      dzialaj('start');
    } else dzialaj('stop');
  }
  function naDzwignie() {
    if (!sterowanie()) { pokaz('Skok uruchamia właściciel statku albo jego kapitan.', true); return; }
    if (pierwszy()?.rodzaj !== 'skok') { pokaz('Pierwszy etap planu nie jest skokiem.'); return; }
    if (!wyliczenie()) { pokaz('Dźwignia zablokowana: najpierw „Wyznacz kurs”.'); return; }
    dzialaj('start');
  }
  function przelacz(q) {
    nastawy = { ...nastawy, [q.k]: !nastawy[q.k] };
    if (q.k === 'auto') autoPauza = 0;
    opcje.zmiana?.(nastawy);
    rysuj();
  }

  // Auto-etap: po końcu etapu (bez ruchu, nic w toku) — wyznacz i start następnego. Błąd wstrzymuje automat.
  async function autoEtap() {
    if (!nastawy.auto || !autoUzbrojony || !sterowanie() || zajety || Date.now() < autoPauza || !nav || nav.ruch || nav.w_toku || !pierwszy()) return;
    autoUzbrojony = false;
    autoPauza = Date.now() + 4000;
    const w = await dzialaj('wyznacz');
    if (!w) { autoPauza = Infinity; pokaz('Auto-etap wstrzymany: ' + (komunikat || 'błąd nawikomputera') + ' Przełącz Auto-etap, żeby wznowić.', true); return; }
    const s = await dzialaj('start');
    if (!s) { autoPauza = Infinity; return; }
    pokaz('Auto-etap: ' + (s.komunikat || 'start'));
  }

  // ---------- rysowanie ----------
  function trybMapy() { return nastawy.uklad && nav?.statek?.k ? 'ukl' : 'gal'; }

  function rysujMape() {
    wyczysc(mapa); wyczysc(mapaNaglowek);
    const cx = (EKRAN.x0 + EKRAN.x1) / 2, cy = (EKRAN.y0 + EKRAN.y1) / 2 + 10;
    const R = Math.min(EKRAN.x1 - EKRAN.x0, EKRAN.y1 - EKRAN.y0) / 2 - 34;
    txt(mapaNaglowek, EKRAN.x0 + 16, EKRAN.y0 + 26, 'MAPA TRASY', { 'font-size': 17, fill: K.biel, 'letter-spacing': 2 });
    if (!nav?.statek) { txt(mapaNaglowek, cx, cy, 'BRAK DANYCH NAWIGACYJNYCH', { 'text-anchor': 'middle', fill: K.przyg, 'font-size': 18 }); return; }
    const s = nav.statek;
    const uklad = trybMapy() === 'ukl';
    const cel = wybrany();
    // rzut: układ (km od słońca) albo sektor (pc od statku)
    let rzut, opisSkali;
    if (uklad) {
      const ciala = (nav.cele || []).filter((c) => c.k);
      const zakres = Math.max(1e6, ...ciala.map((c) => Math.hypot(c.k[0], c.k[1])), Math.hypot(s.k[0], s.k[1])) * 1.08;
      const r = zakres * SKALE_UKL[skala.ukl];
      const sr = skala.ukl === 0 ? [0, 0] : s.k;
      rzut = (k) => [cx + ((k[0] - sr[0]) / r) * R, cy + ((k[1] - sr[1]) / r) * R];
      opisSkali = `promień ${liczba(r / KM_NA_AU, r / KM_NA_AU < 1 ? 3 : 1)} j.a.`;
      // słońce i orbity
      const [sx, sy] = rzut([0, 0]);
      for (const c of ciala) el('circle', { cx: sx, cy: sy, r: (Math.hypot(c.k[0], c.k[1]) / r) * R, fill: 'none', stroke: K.linia, 'stroke-width': 0.8, opacity: 0.55, 'stroke-dasharray': '3 5' }, mapa);
      el('circle', { cx: sx, cy: sy, r: 18, fill: `url(#${p}slonce)` }, mapa);
    } else {
      const r = SKALE_GAL[skala.gal];
      rzut = (x, y) => [cx + ((x - s.x) / r) * R, cy + ((y - s.y) / r) * R];
      opisSkali = `promień ${liczba(r, 2)} pc`;
      for (const f of [0.25, 0.5, 0.75, 1]) el('circle', { cx, cy, r: R * f, fill: 'none', stroke: K.linia, 'stroke-width': 0.8, opacity: 0.5 }, mapa);
      for (const f of [0.5, 1]) txt(mapa, cx + 4, cy - R * f - 4, `${liczba(r * f, 2)} pc`, { 'font-size': 13, fill: K.przyg });
    }
    const poz = (c) => (uklad ? (c.k ? rzut(c.k) : null) : rzut(c.x, c.y));
    const naKrawedzi = (c) => {
      // cel poza mapą (albo poza układem na mapie układu): strzałka przy krawędzi w jego kierunku
      const a = Math.atan2(c.y - s.y, c.x - s.x);
      return [cx + Math.cos(a) * (R + 14), cy + Math.sin(a) * (R + 14), a];
    };
    const wMapie = (q) => q && Math.hypot(q[0] - cx, q[1] - cy) <= R + 20;
    // cele
    const opisane = new Set();
    for (const c of nav.cele || []) {
      // na mapie sektora ciała tego układu leżą w punkcie statku: zostaje tylko to, przy którym jest statek
      if (!uklad && c.uklad && !c.tu && !(cel && cel.id === c.id && tryb === 'lot')) continue;
      let q = poz(c);
      const jestCel = cel && cel.id === c.id && (tryb === 'lot' || tryb === 'skok');
      if (!wMapie(q)) {
        if (!jestCel) continue;
        const [ex, ey, a] = naKrawedzi(c);
        el('path', { d: `M${ex + Math.cos(a) * 10} ${ey + Math.sin(a) * 10} L${ex + Math.cos(a + 2.5) * 9} ${ey + Math.sin(a + 2.5) * 9} L${ex + Math.cos(a - 2.5) * 9} ${ey + Math.sin(a - 2.5) * 9} Z`, fill: K.fiolet }, mapa);
        txt(mapa, ex, ey + (Math.sin(a) > 0 ? -16 : 26), `${c.nazwa} · ${odleglosc(c.pc)}`, { 'text-anchor': 'middle', 'font-size': 16, fill: K.fiolet });
        continue;
      }
      const kolor = c.tu ? K.zielony : c.uklad ? K.jasny : '#b7a6d9';
      el('circle', { cx: q[0], cy: q[1], r: c.tu ? 7 : 5, fill: kolor, opacity: 0.9 }, mapa);
      if (jestCel) {
        el('circle', { cx: q[0], cy: q[1], r: 14, fill: 'none', stroke: K.bursztyn, 'stroke-width': 2 }, mapa);
        el('path', { d: `M${q[0] - 22} ${q[1]} h8 M${q[0] + 14} ${q[1]} h8 M${q[0]} ${q[1] - 22} v8 M${q[0]} ${q[1] + 14} v8`, stroke: K.bursztyn, 'stroke-width': 2 }, mapa);
      }
      const klucz = `${Math.round(q[0] / 30)}:${Math.round(q[1] / 18)}`;
      if (jestCel || c.tu || !opisane.has(klucz)) {
        opisane.add(klucz);
        txt(mapa, q[0] + 10, q[1] - 9, skr(c.nazwa, 22), { 'font-size': jestCel ? 18 : 15, fill: jestCel ? K.zolty : kolor });
      }
    }
    // trasa planu
    const start = uklad ? rzut(s.k) : rzut(s.x, s.y);
    let prev = start;
    const celeId = new Map((nav.cele || []).map((c) => [c.id, c]));
    etapy().forEach((e, i) => {
      const c = e.cel_id ? celeId.get(e.cel_id) : null;
      let q = prev;
      if (c) q = poz(c) && wMapie(poz(c)) ? poz(c) : naKrawedzi(c).slice(0, 2);
      const kol = KOLOR_ETAPU[e.rodzaj];
      if (q !== prev) el('line', { x1: prev[0], y1: prev[1], x2: q[0], y2: q[1], stroke: kol, 'stroke-width': i === 0 ? 2.6 : 1.8,
        'stroke-dasharray': e.rodzaj === 'skok' ? '10 7' : 'none', opacity: i === 0 ? 1 : 0.75 }, mapa);
      else el('circle', { cx: q[0], cy: q[1], r: 11 + i * 3, fill: 'none', stroke: kol, 'stroke-width': 1.6, 'stroke-dasharray': e.rodzaj === 'ladowanie' ? '2 3' : 'none' }, mapa);
      el('rect', { x: (prev[0] + q[0]) / 2 - 10 - (q === prev ? 26 + i * 4 : 0), y: (prev[1] + q[1]) / 2 - 10, width: 20, height: 20, rx: 4, fill: '#02090d', stroke: kol }, mapa);
      txt(mapa, (prev[0] + q[0]) / 2 - (q === prev ? 26 + i * 4 : 0), (prev[1] + q[1]) / 2 + 5, String(i + 1), { 'text-anchor': 'middle', 'font-size': 14, fill: kol });
      prev = q;
    });
    // trwający ruch
    const ruch = nav.ruch;
    if (ruch && ruch.x != null && !uklad) {
      const q = rzut(ruch.x, ruch.y);
      el('line', { x1: start[0], y1: start[1], x2: q[0], y2: q[1], stroke: K.zielony, 'stroke-width': 2, 'stroke-dasharray': '4 6', class: `${p}bieg` }, mapa);
    }
    // wrogie kontakty radaru
    if (nastawy.wrogowie) {
      for (const k of wrogowie()) {
        const a = ((s.kurs + (k.namiar || 0)) * Math.PI) / 180;
        const q = uklad ? rzut([s.k[0] + Math.cos(a) * k.pc * KM_NA_PC, s.k[1] + Math.sin(a) * k.pc * KM_NA_PC]) : rzut(s.x + Math.cos(a) * k.pc, s.y + Math.sin(a) * k.pc);
        if (!wMapie(q)) continue;
        el('path', { d: `M${q[0]} ${q[1] - 8} L${q[0] + 7} ${q[1] + 6} L${q[0] - 7} ${q[1] + 6} Z`, fill: 'none', stroke: K.czerwony, 'stroke-width': 2 }, mapa);
        txt(mapa, q[0] + 9, q[1] + 12, skr(k.nazwa || 'kontakt', 16), { 'font-size': 14, fill: K.czerwony });
      }
    }
    // statek
    const kurs = ((s.kurs || 0) * Math.PI) / 180;
    const [x0, y0] = start;
    const pkt = (d, a) => `${x0 + Math.cos(kurs + a) * d} ${y0 + Math.sin(kurs + a) * d}`;
    el('path', { d: `M${pkt(13, 0)} L${pkt(10, 2.5)} L${pkt(4, Math.PI)} L${pkt(10, -2.5)} Z`, fill: K.zielony, stroke: '#02160a', 'stroke-width': 1 }, mapa);
    el('circle', { cx: x0, cy: y0, r: 20, fill: 'none', stroke: K.zielony, 'stroke-width': 1, opacity: 0.5 }, mapa);
    // nagłówek
    const ukl = s.planeta ? `układ ${s.planeta}` : 'pusta przestrzeń';
    txt(mapaNaglowek, EKRAN.x1 - 16, EKRAN.y0 + 26, uklad ? `MAPA UKŁADU · ${ukl}` : `SEKTOR · ${ukl}`, { 'text-anchor': 'end', 'font-size': 16, fill: K.przyg });
    txt(mapaNaglowek, EKRAN.x0 + 16, EKRAN.y1 - 16, `${opisSkali} · ${uklad ? 'km od słońca' : 'parseki od statku'}`, { 'font-size': 15, fill: K.przyg });
    const t = TRYBY.find((x) => x.k === tryb);
    const k = kandydaci();
    txt(mapaNaglowek, EKRAN.x0 + 16, EKRAN.y0 + 50, `ETAP: ${t.nazwa.toUpperCase()}${t.k === 'lot' ? ' PODŚWIETLNY' : ''} · cel ${k.length ? `${wybor[tryb] + 1}/${k.length}` : '—'}: ${skr(nazwaKandydata(cel), 28)}`,
      { 'font-size': 17, fill: K.zolty });
    if (cel?.pc != null) txt(mapaNaglowek, EKRAN.x0 + 16, EKRAN.y0 + 70, `odległość ${odleglosc(cel.pc)}${tryb === 'skok' ? ` · wyjście: orbita ${nastawy.bliska ? 'bliska' : 'daleka'}` : ''}`, { 'font-size': 15, fill: K.przyg });
    if (!sterowanie()) txt(mapaNaglowek, EKRAN.x1 - 16, EKRAN.y1 - 16, 'PODGLĄD · bez prawa sterowania', { 'text-anchor': 'end', 'font-size': 15, fill: K.bursztyn });
  }

  function rysujWciecie() {
    wyczysc(wciecie);
    const cx = (WCIECIE.x0 + WCIECIE.x1) / 2, y = 53;
    if (!nav?.statek) { txt(wciecie, cx, y, '— — —', { 'text-anchor': 'middle', fill: K.przyg }); return; }
    const r = nav.ruch, t = teraz(), s = nav.statek;
    let tekst;
    if (r) tekst = `${NAZWA_RUCHU[r.rodzaj] || r.rodzaj}${r.cel ? ` → ${skr(r.cel, 12)}` : ''} · ${r.do ? trwanie(r.do - t) : '—'}`;
    else {
      const w = wyliczenie();
      const cel = pierwszy();
      tekst = `KURS ${String(Math.round(((s.kurs % 360) + 360) % 360)).padStart(3, '0')}°` + (cel ? ` · ${skr(cel.nazwa || cel.opis, 12)}` : '') + (w?.eta ? ` · ETA ${trwanie(w.eta - t)}` : '');
    }
    txt(wciecie, cx, y, tekst, { 'text-anchor': 'middle', 'font-size': 19, fill: r ? K.zielony : K.zolty, 'letter-spacing': 1 });
  }

  function rysujPlan() {
    wyczysc(planG); wyczysc(planTraf);
    txt(planG, PLAN.x0 + 16, PLAN.y0 + 30, 'PLAN LOTU', { 'font-family': NAPIS, 'font-size': 21, 'font-weight': 600, fill: K.biel, 'letter-spacing': 1 });
    const lista = etapy();
    txt(planG, PLAN.x1 - 16, PLAN.y0 + 30, `${lista.length} etap${lista.length === 1 ? '' : lista.length > 1 && lista.length < 5 ? 'y' : 'ów'}`, { 'text-anchor': 'end', 'font-size': 15, fill: K.przyg });
    el('line', { x1: PLAN.x0 + 12, y1: PLAN.y0 + 40, x2: PLAN.x1 - 12, y2: PLAN.y0 + 40, stroke: K.linia }, planG);
    if (!nav) return;
    if (!lista.length) {
      txt(planG, PLAN.x0 + 16, PLAN.y + 16, 'Pusto. Wybierz rodzaj etapu', { 'font-size': 16, fill: K.przyg });
      txt(planG, PLAN.x0 + 16, PLAN.y + 38, 'z lewej, cel pokrętłem CEL', { 'font-size': 16, fill: K.przyg });
      txt(planG, PLAN.x0 + 16, PLAN.y + 60, 'i wciśnij „Dodaj etap”.', { 'font-size': 16, fill: K.przyg });
    }
    const t = teraz(), wt = nav.w_toku, w = wyliczenie();
    lista.slice(0, PLAN.ile).forEach((e, i) => {
      const y = PLAN.y + i * PLAN.wiersz;
      const zazn = e.kod === zaznaczony;
      const toku = wt?.etap === e.kod;
      if (zazn) el('rect', { x: PLAN.x0 + 8, y: y - 4, width: PLAN.x1 - PLAN.x0 - 16, height: PLAN.wiersz - 3, rx: 4, fill: '#12374a', stroke: K.przyg }, planG);
      const kol = KOLOR_ETAPU[e.rodzaj];
      txt(planG, PLAN.x0 + 16, y + 17, `${i + 1}.`, { 'font-size': 16, fill: K.przyg });
      txt(planG, PLAN.x0 + 40, y + 17, ZNAK_ETAPU[e.rodzaj], { 'font-size': 17, fill: kol, 'font-family': 'Segoe UI Symbol, sans-serif' });
      const prawy = toku ? (wt.eta ? krotko(wt.eta - t) : 'w toku') : i === 0 && w?.eta ? krotko(w.eta - t) : i === 0 && w ? 'gotowy' : '';
      txt(planG, PLAN.x0 + 64, y + 17, skr(e.opis, prawy ? 24 - Math.ceil(prawy.length * 0.9) : 25), { 'font-size': 17, fill: toku ? K.zielony : K.biel });
      txt(planG, PLAN.x1 - 14, y + 17, prawy, { 'text-anchor': 'end', 'font-size': 15, fill: toku ? K.zielony : K.zolty });
      const tr = trafienie(planTraf, PLAN.x0 + 8, y - 4, PLAN.x1 - PLAN.x0 - 16, PLAN.wiersz - 3, `Zaznacz etap ${i + 1} (do usunięcia)`);
      tr.addEventListener('click', () => { zaznaczony = zaznaczony === e.kod ? null : e.kod; rysujPlan(); });
    });
    if (lista.length > PLAN.ile) txt(planG, PLAN.x0 + 64, PLAN.y + PLAN.ile * PLAN.wiersz + 10, `… i ${lista.length - PLAN.ile} dalej`, { 'font-size': 15, fill: K.przyg });
    const ost = (nav.wykonane || []).slice(-1)[0];
    if (ost && lista.length < PLAN.ile) txt(planG, PLAN.x0 + 16, PLAN.y1 - 14, `✓ ${skr(ost.opis, 26)} · ${data(ost.t).slice(9)}`, { 'font-size': 15, fill: '#4e7d68' });
  }

  function rysujKomputer() {
    wyczysc(kompG);
    const x = KOMP.x0 + 16;
    txt(kompG, x, KOMP.y0 + 28, 'NAWIKOMPUTER', { 'font-family': NAPIS, 'font-size': 20, 'font-weight': 600, fill: K.biel, 'letter-spacing': 1 });
    if (!nav?.komputer) return;
    const kmp = nav.komputer;
    txt(kompG, KOMP.x1 - 14, KOMP.y0 + 28, `klasa ${kmp.klasa} · ${kmp.stan}`, { 'text-anchor': 'end', 'font-size': 15, fill: kmp.automat ? K.zielony : K.czerwony });
    el('line', { x1: KOMP.x0 + 12, y1: KOMP.y0 + 38, x2: KOMP.x1 - 12, y2: KOMP.y0 + 38, stroke: K.linia }, kompG);
    const t = teraz();
    const wiersze = [];
    const r = nav.ruch, w = wyliczenie();
    if (r) {
      wiersze.push([`${NAZWA_RUCHU[r.rodzaj] || r.rodzaj}${r.cel ? ` → ${r.cel}` : ''}`, K.zielony]);
      if (r.rodzaj === 'skok' && r.wejscie && t < r.wejscie) wiersze.push([`wejście w nadprzestrzeń za ${trwanie(r.wejscie - t)}`, K.jasny]);
      wiersze.push([`koniec ${data(r.do)} · za ${trwanie(r.do - t)}`, K.jasny]);
    } else if (w) {
      wiersze.push([`KURS: ${skr(pierwszy().opis, 30)}`, K.zolty]);
      if (w.obliczenia_s != null) wiersze.push([`obliczenia ${trwanie(w.obliczenia_s)} · tryb ${w.tryb === 'automat' ? 'automat' : 'ręczny'}`, K.jasny]);
      if (w.km) wiersze.push([`${liczba(w.km / KM_NA_AU, 2)} j.a. · ${liczba(w.predkosc_kms, 0)} km/s · manewr ${trwanie(w.manewr_s)}`, K.jasny]);
      if (w.wejscie) wiersze.push([`wejście ${data(w.wejscie)}`, K.jasny]);
      wiersze.push([w.eta ? `ETA ${data(w.eta)} (za ${trwanie(w.eta - t)})` : 'ETA: po starcie', K.zolty]);
      if (w.paliwo != null) wiersze.push([`paliwo: ${liczba(w.paliwo, 1)}`, K.jasny]);
    } else if (pierwszy()) wiersze.push(['Kurs nie wyznaczony. Wciśnij „Wyznacz kurs”.', K.przyg]);
    else wiersze.push(['Czekam na plan lotu.', K.przyg]);
    if (!kmp.automat) wiersze.push(['Komputer nie odpowiada: skok tylko ręcznie (mapa).', K.czerwony]);
    const wr = wrogowie();
    if (nastawy.wrogowie && wr.length) wiersze.push([`UWAGA: ${wr.length} wrogi${wr.length > 1 ? 'e' : ''} kontakt${wr.length > 1 ? 'y' : ''} — najbliższy ${odleglosc(wr[0].pc)}`, K.czerwony]);
    if (nastawy.auto) wiersze.push([autoPauza === Infinity ? 'Auto-etap wstrzymany.' : 'Auto-etap włączony.', autoPauza === Infinity ? K.czerwony : K.zielony]);
    wiersze.slice(0, r?.od && r?.do ? 4 : 5).forEach(([s, kol], i) => txt(kompG, x, KOMP.y0 + 62 + i * 23, skr(s, 37), { 'font-size': 16, fill: kol }));
    // pasek postępu: trwający ruch
    if (r?.od && r?.do && r.do > r.od) {
      const f = ogr((t - r.od) / (r.do - r.od), 0, 1);
      const y = KOMP.y1 - 20, w0 = KOMP.x1 - KOMP.x0 - 32;
      el('rect', { x, y, width: w0, height: 8, rx: 4, fill: '#0b2230', stroke: K.linia }, kompG);
      el('rect', { x, y, width: w0 * f, height: 8, rx: 4, fill: K.zielony }, kompG);
    }
  }

  function rysujPasek() {
    wyczysc(os);
    const x0 = 432, x1 = PASEK.x1 - 24, y = 836;
    txt(os, x0, 816, 'OŚ TRASY', { 'font-size': 13, fill: K.przyg, 'letter-spacing': 2 });
    el('line', { x1: x0, y1: y, x2: x1, y2: y, stroke: K.linia, 'stroke-width': 2 }, os);
    const lista = etapy();
    const n = Math.max(1, lista.length);
    const krok = (x1 - x0 - 60) / n;
    el('circle', { cx: x0 + 10, cy: y, r: 7, fill: K.zielony }, os);
    txt(os, x0 + 10, y + 26, 'TERAZ', { 'text-anchor': 'middle', 'font-size': 14, fill: K.zielony });
    const t = teraz(), w = wyliczenie(), wt = nav?.w_toku;
    lista.forEach((e, i) => {
      const xa = x0 + 10 + i * krok, xb = xa + krok;
      const kol = KOLOR_ETAPU[e.rodzaj];
      el('line', { x1: xa + 8, y1: y, x2: xb - 8, y2: y, stroke: kol, 'stroke-width': i === 0 ? 4 : 2.5, 'stroke-dasharray': e.rodzaj === 'skok' ? '9 6' : 'none' }, os);
      if (i === 0 && (wt || nav?.ruch)) {
        const r = nav.ruch;
        if (r?.od && r?.do && r.do > r.od) el('circle', { cx: xa + 8 + (xb - xa - 16) * ogr((t - r.od) / (r.do - r.od), 0, 1), cy: y, r: 6, fill: K.zielony }, os);
      }
      el('rect', { x: xb - 7, y: y - 7, width: 14, height: 14, rx: 3, fill: '#02090d', stroke: kol, 'stroke-width': 2 }, os);
      txt(os, xb, y + 26, skr(e.nazwa || e.opis, Math.max(6, Math.floor(krok / 10))), { 'text-anchor': 'middle', 'font-size': 14, fill: kol });
      const eta = wt?.etap === e.kod ? wt.eta : i === 0 ? w?.eta : null;
      if (eta) txt(os, xb, y - 14, data(eta).slice(9), { 'text-anchor': 'middle', 'font-size': 14, fill: K.zolty });
    });
    if (!lista.length) txt(os, x0 + 40, y + 5, '  brak etapów', { 'font-size': 15, fill: K.przyg });
    if (Date.now() > komunikatDo) komunikat = '';
    komunikatTxt.textContent = skr(komunikat, 92);
    komunikatTxt.setAttribute('fill', komunikatBlad ? K.czerwony : K.bursztyn);
    przelaczniki.forEach((q) => { q.lampa.setAttribute('opacity', nastawy[q.k] ? 1 : 0); q.blask.setAttribute('opacity', nastawy[q.k] ? 0.6 : 0); });
  }

  function rysujTryby() {
    const uzbrojony = Date.now() < wyczyscDo;
    tryby.forEach((t) => {
      const akt = t.k === tryb || (t.k === 'wyczysc' && uzbrojony);
      t.swiatlo.setAttribute('opacity', akt ? 0.95 : 0);
      t.n.setAttribute('fill', akt ? '#fff1dc' : '#bfa98e');
      if (t.k === 'wyczysc') t.n.textContent = uzbrojony ? 'Potwierdź?' : t.nazwa;
    });
  }
  function rysujPrzyciski() {
    const ster = sterowanie();
    przyciski.forEach((a) => {
      let mozna = ster && !zajety;
      if (a.k === 'wyznacz') mozna &&= !!pierwszy() && !nav?.ruch && !nav?.w_toku;
      if (a.k === 'start') mozna &&= !!pierwszy() && pierwszy().rodzaj !== 'skok' && !nav?.ruch && !nav?.w_toku;
      if (a.k === 'stop') mozna = ster && !zajety && (nav?.ruch?.rodzaj === 'lot' || nav?.ruch?.rodzaj === 'skok');
      if (a.k === 'usun') mozna &&= etapy().length > 0;
      if (a.k === 'dodaj') mozna &&= !!wybrany();
      a.swiatlo.setAttribute('opacity', mozna ? 0.8 : 0);
      a.n.setAttribute('fill', mozna ? '#fff1dc' : '#7d6f60');
      a.ikona.setAttribute('opacity', mozna ? 1 : 0.4);
    });
    pokretla.forEach((q) => q.wskaz.setAttribute('transform', `rotate(${q.k === 'cel' ? q.kat : q.kat} ${q.cx} ${q.cy})`));
  }
  function rysujDzwignie() {
    wyczysc(dzwigniaG);
    const cx = (DZWIGNIA.x0 + DZWIGNIA.x1) / 2;
    const gotowy = skokGotowy();
    const wSkoku = nav?.ruch?.rodzaj === 'skok';
    napis(dzwigniaG, cx, 690, 'SKOK', 22, { fill: gotowy ? K.zolty : '#c9b49a' });
    napis(dzwigniaG, cx, 712, 'NADPRZESTRZEŃ', 12, { fill: '#8d7d6a', 'font-weight': 400 });
    const stan = wSkoku ? 'W SKOKU' : gotowy ? 'GOTOWY' : pierwszy()?.rodzaj === 'skok' ? 'WYZNACZ' : 'ZABLOK.';
    oknoTxt.textContent = stan === 'W SKOKU' ? 'SKOK' : stan === 'GOTOWY' ? 'CIĄGNIJ' : stan === 'WYZNACZ' ? 'KURS?' : 'BLOK';
    const kol = wSkoku ? K.fiolet : gotowy ? K.zielony : stan === 'WYZNACZ' ? K.bursztyn : K.czerwony;
    oknoDzwigni.setAttribute('fill', wSkoku ? '#2a1450' : gotowy ? '#0d3a1c' : stan === 'WYZNACZ' ? '#3a2606' : '#3a0d08');
    oknoBlask.setAttribute('fill', kol);
    oknoBlask.setAttribute('opacity', gotowy ? 0.55 + 0.35 * Math.sin(Date.now() / 260) : wSkoku ? 0.45 : 0.2);
    dzwigniaTraf.style.cursor = gotowy ? 'pointer' : 'not-allowed';
  }
  function rysujDiody() {
    const zielona = !!nav?.ruch || !!wyliczenie();
    const czerwona = blad || (nav?.komputer && !nav.komputer.automat) || (nastawy.wrogowie && wrogowie().length > 0) || autoPauza === Infinity;
    ledZ.setAttribute('opacity', zielona ? 0.95 : 0.12);
    ledC.setAttribute('opacity', czerwona ? 0.6 + 0.35 * Math.sin(Date.now() / 200) : 0.08);
  }
  function rysuj() {
    rysujMape(); rysujWciecie(); rysujPlan(); rysujKomputer(); rysujPasek(); rysujTryby(); rysujPrzyciski(); rysujDzwignie(); rysujDiody();
  }

  // ---------- zdarzenia ----------
  tryby.forEach((t, i) => trybyTraf[i].addEventListener('click', () => naTryb(t)));
  przyciski.forEach((a, i) => przyciskiTraf[i].addEventListener('click', () => naPrzycisk(a)));
  przelaczniki.forEach((q) => q.traf.addEventListener('click', () => przelacz(q)));
  dzwigniaTraf.addEventListener('click', naDzwignie);
  const [pCel, pSkala] = pokretla;
  pCel.traf.addEventListener('click', () => obrocCel(1));
  pCel.traf.addEventListener('contextmenu', (e) => { e.preventDefault(); obrocCel(-1); });
  pCel.traf.addEventListener('wheel', (e) => { e.preventDefault(); obrocCel(e.deltaY > 0 ? 1 : -1); }, { passive: false });
  pSkala.traf.addEventListener('click', () => obrocSkale(1));
  pSkala.traf.addEventListener('contextmenu', (e) => { e.preventDefault(); obrocSkale(-1); });
  pSkala.traf.addEventListener('wheel', (e) => { e.preventDefault(); obrocSkale(e.deltaY > 0 ? -1 : 1); }, { passive: false });
  // kółko nad mapą: skala
  const mapaTraf = el('rect', { x: EKRAN.x0, y: EKRAN.y0, width: EKRAN.x1 - EKRAN.x0, height: EKRAN.y1 - EKRAN.y0, fill: 'transparent' });
  svg.insertBefore(mapaTraf, ramka);
  mapaTraf.addEventListener('wheel', (e) => { e.preventDefault(); obrocSkale(e.deltaY > 0 ? -1 : 1); }, { passive: false });

  const zegar = setInterval(() => {
    if (!zywy) return;
    rysujWciecie(); rysujKomputer(); rysujPasek(); rysujDzwignie(); rysujDiody(); rysujTryby();
    autoEtap();
  }, 400);

  function ustaw(d = {}) {
    if (d.nastawy) nastawy = poprawNastawy(d.nastawy);
    else if (d.dane?.nastawy) nastawy = poprawNastawy(d.dane.nastawy);
    const bylWToku = !!(nav?.w_toku || nav?.ruch);
    nav = d.dane && d.dane.statek ? d.dane : null;
    if (bylWToku && nav && !nav.w_toku && !nav.ruch) autoUzbrojony = true;
    else if (nav?.w_toku || nav?.ruch) autoUzbrojony = false;
    radar = d.radar || null;
    teraz0 = d.teraz ?? nav?.teraz ?? Date.now() / 1000;
    odebrano = Date.now();
    if (zaznaczony && !etapy().some((e) => e.kod === zaznaczony)) zaznaczony = null;
    rysuj();
  }

  rysuj();
  return { ustaw, zatrzymaj: () => { zywy = false; clearInterval(zegar); }, nastawy: () => nastawy };
}
