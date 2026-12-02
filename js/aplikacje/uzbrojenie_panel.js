// Pulpit uzbrojenia Kom'rka (stanowisko 5 kokpitu). Ramka z grafiki assets/wnetrza/uzbrojenie-panel-ramka.webp
// (układ 1440×820, pulpit rysuje pod jej otworami; szablon: narzedzia/kokpit_szablony/uzbrojenie-ramka-szablon.png).
//   lewe przyciski: grupy broni — działa dziobowe, wieżyczka górna i dolna, wyrzutnia rakiet, działo jonowe
//                   (klik wybiera grupę, klik na wybranej włącza albo wyłącza grupę);
//   pokrętło HZ: Hz wybranej grupy (klik +50, prawy −50, kółko ±10); pokrętło STOŻEK: kąt ostrzału grupy;
//   przyciski: tryb ognia Salwa / Pojedynczy / Zaporowy / Wstrzymaj ogień; Namierz — następny cel z radaru;
//   pasek: przełącznik UZBROJENIE pod klapką (klik na klapkę ją podnosi) i komunikaty;
//   synchronizacje: Osłony (Hz baterii = Hz przednich osłon), Radar (automatyczny cel, celność ×1,1),
//                   IFF (Namierz pomija swoich, ogień do swoich zablokowany);
//   diody: zielona — broń uzbrojona i zasilona; czerwona — wrogi cel w stożku albo przegrzane lufy.
// Ekran: celownik — przedni wycinek radaru z celami, stożki ostrzału grup, wybrany cel. Z prawej Magazyn
// (rakiety, nagrzanie luf) i Pobór (moc baterii wobec przydziału z reaktora). Poza bitwą broń nie strzela:
// pulpit szykuje statek do walki, a uzbrojone baterie biorą moc reaktora.
// Nastawy idą przez opcje.zmiana, działania przez opcje.akcja(op, dane) → Promise z odpowiedzią serwera
// (api/?a=kokpit_uzbrojenie, api/kokpit.php). Podgląd bez serwera: gm/uzbrojenie-panel.html.

import { ramkaBezSzachownicy } from './nawigacja_panel.js';

const NS = 'http://www.w3.org/2000/svg';
let licznikPaneli = 0;
const W = 1440, H = 820;
export const RAMKI_UZBROJENIE = ['webp', 'png'].map((r) => new URL(`../../assets/wnetrza/uzbrojenie-panel-ramka.${r}`, import.meta.url).href);

// Mechanika jak w api/kokpit.php (KOKPIT_UZBR_*): zmiana tu = zmiana tam.
export const HZ_MAKS = 1200;
export const GRUPY = [
  { k: 'dziob', nazwa: 'Działa dziobowe', krotko: 'DZIOBOWE', hz: true, stozki: [15, 30], pobor: 0.10, celnosc: 0.55, kolor: '#ffb347' },
  { k: 'wiez_g', nazwa: 'Wieżyczka górna', krotko: 'WIEŻA G', hz: true, stozki: [30, 60, 360], pobor: 0.05, celnosc: 0.45, kolor: '#9fe3ff' },
  { k: 'wiez_d', nazwa: 'Wieżyczka dolna', krotko: 'WIEŻA D', hz: true, stozki: [30, 60, 360], pobor: 0.05, celnosc: 0.45, kolor: '#7fb8ff' },
  { k: 'rakiety', nazwa: 'Wyrzutnia rakiet', krotko: 'RAKIETY', hz: false, stozki: [30, 60], pobor: 0.01, celnosc: 0.7, kolor: '#ff8c5a' },
  { k: 'jon', nazwa: 'Działo jonowe', krotko: 'JONOWE', hz: true, stozki: [15, 30], pobor: 0.08, celnosc: 0.5, kolor: '#b48cff' },
];
export const TRYBY = { salwa: 1.0, pojedynczy: 0.6, zaporowy: 1.3, wstrzymaj: 0.15 };
const CELNOSC_TRYBU = { salwa: 1, pojedynczy: 1.15, zaporowy: 0.8, wstrzymaj: 1 };
export const RAKIETY = [8, 16];

export const NASTAWY_DOMYSLNE = () => ({
  grupy: Object.fromEntries(GRUPY.map((g) => [g.k, { wl: g.k !== 'jon', hz: 600, stozek: 0 }])),
  grupa: 'dziob', tryb: 'wstrzymaj', uzbrojone: false, sync: { oslony: false, radar: false, iff: true }, cel: null,
});
export function poprawNastawy(n) {
  const d = NASTAWY_DOMYSLNE();
  for (const g of GRUPY) {
    const x = n?.grupy?.[g.k];
    if (!x) continue;
    if (x.wl != null) d.grupy[g.k].wl = !!x.wl;
    if (Number.isFinite(Number(x.hz))) d.grupy[g.k].hz = Math.round(Math.max(0, Math.min(HZ_MAKS, Number(x.hz))) / 10) * 10;
    if (Number.isFinite(Number(x.stozek))) d.grupy[g.k].stozek = Math.max(0, Math.min(g.stozki.length - 1, Math.trunc(Number(x.stozek))));
  }
  if (GRUPY.some((g) => g.k === n?.grupa)) d.grupa = n.grupa;
  if (n?.tryb in TRYBY) d.tryb = n.tryb;
  d.uzbrojone = !!n?.uzbrojone;
  if (n?.sync) d.sync = { oslony: !!n.sync.oslony, radar: !!n.sync.radar, iff: n.sync.iff == null ? true : !!n.sync.iff };
  d.cel = n?.cel ? String(n.cel).slice(0, 64) : null;
  return d;
}
// Hz, którym grupa faktycznie strzela (synchronizacja z osłonami podmienia Hz laserów).
export const hzGrupy = (n, g, hzOslon) => (!g.hz ? null : n.sync.oslony && hzOslon != null ? hzOslon : n.grupy[g.k].hz);
export function poborUzbrojenia(n, hzOslon) {
  if (!n.uzbrojone) return 0;
  return GRUPY.reduce((s, g) => (n.grupy[g.k].wl ? s + g.pobor * (g.hz ? hzGrupy(n, g, hzOslon) / HZ_MAKS : 1) * TRYBY[n.tryb] : s), 0);
}

// ramka: otwory zmierzone na grafice (układ 1440×820)
const LEWE = { x0: 50, x1: 243, y: [72, 157, 242, 326, 411], h: 63 };
const EKRAN = { x0: 280, y0: 65, x1: 1006, y1: 490 };
const MAGAZYN = { x0: 1043, y0: 65, x1: 1392, y1: 264 };
const POBOR = { x0: 1043, y0: 297, x1: 1392, y1: 489 };
const POKRETLA = [
  { k: 'hz', nazwa: 'HZ', cx: 88.5, cy: 571.5, r: 41, opis: 'Pokrętło HZ: Hz wybranej grupy +50 (prawy przycisk −50, kółko ±10)' },
  { k: 'stozek', nazwa: 'STOŻEK', cx: 206, cy: 571.5, r: 41, opis: 'Pokrętło STOŻEK: następny kąt ostrzału wybranej grupy (prawy przycisk — poprzedni)' },
];
const PRZYCISKI_Y = [525, 611];
const PRZYCISKI = [
  { k: 'salwa', x0: 280, x1: 397, nazwa: 'Salwa', opis: 'Tryb ognia: salwa — wszystkie lufy grupy naraz' },
  { k: 'pojedynczy', x0: 420, x1: 546, nazwa: 'Pojedynczy', opis: 'Tryb ognia: pojedynczy strzał — celniej, mniejszy pobór' },
  { k: 'zaporowy', x0: 569, x1: 699, nazwa: 'Zaporowy', opis: 'Tryb ognia: ogień zaporowy — przeciw myśliwcom i rakietom, większy pobór, mniej celnie' },
  { k: 'wstrzymaj', x0: 722, x1: 850, nazwa: 'Wstrzymaj', opis: 'Wstrzymaj ogień: baterie w gotowości, tylko pobór utrzymania' },
  { k: 'namierz', x0: 873, x1: 1001, nazwa: 'Namierz', opis: 'Namierz: następny cel przed dziobem (IFF pomija swoich)' },
];
const KLAPKA = { x0: 291, y0: 651, x1: 490, y1: 745 };
const PASEK = { x0: 495, y0: 648, x1: 1002, y1: 747 };
const ODCZYT = { x0: 46, y0: 655, x1: 249, y1: 747 };
const SYNC = { x0: 1044, y0: 520, x1: 1390, y1: 562, oy0: 614, oy1: 697, okna: [[1056, 1151], [1174, 1268], [1291, 1386]], plyta: { x0: 1050, y0: 714, x1: 1385, y1: 749 } };
const SYNCI = [
  { k: 'oslony', nazwa: 'Osłony', pod: 'Hz', opis: 'Synchronizacja z osłonami: Hz laserów = Hz przednich osłon (salwa przechodzi przez własne osłony)' },
  { k: 'radar', nazwa: 'Radar', pod: 'cel', opis: 'Synchronizacja z radarem: cel wybiera się sam (najbliższy wróg), celność ×1,1' },
  { k: 'iff', nazwa: 'IFF', pod: 'swoi', opis: 'IFF: Namierz pomija swoich i sojuszników; ogień do swoich zablokowany' },
];
const SZCZELINA = { x0: 548, x1: 880, y: 30 };
const LED = { zielona: [840, 30], czerwona: [862, 30] };
// celownik: wycinek przed dziobem (±90°), wierzchołek u dołu ekranu
const CEL = { cx: 643, cy: 476, R: 360 };

const K = { tlo0: '#04121a', tlo1: '#01080d', siat: '#0d3346', linia: '#1d5b78', przyg: '#3f8fb0', jasny: '#9fe3ff', biel: '#e6faff',
  bursztyn: '#ffb347', zolty: '#ffd27a', zielony: '#6dffa0', czerwony: '#ff5b4f', twarz: '#0a1a24', twarz2: '#050d13' };
const KOLOR_STRONY = { wrog: '#ff5b4f', wlasny: '#6dffa0', sojusznik: '#6dffa0', neutralny: '#ffb347', nieznany: '#9fe3ff' };
const NAZWA_STRONY = { wrog: 'wróg', wlasny: 'własny', sojusznik: 'sojusznik', neutralny: 'neutralny', nieznany: 'nieznany' };
const NAPIS = 'Bahnschrift, "DIN Alternate", "Arial Narrow", "Roboto Condensed", sans-serif';
const MONO = 'Consolas, "Lucida Console", monospace';
const ogr = (v, a, b) => Math.max(a, Math.min(b, v));
const skr = (s, n) => { s = String(s ?? ''); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
const liczba = (v, m = 1) => (v == null || Number.isNaN(Number(v)) ? '—' : Number(v).toLocaleString('pl-PL', { maximumFractionDigits: m }));
const proc = (v) => `${liczba(v * 100, 0)}%`;
const swoj = (k) => k?.strona === 'wlasny' || k?.strona === 'sojusznik';
function hash(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
function zawin(s, n) {
  const w = [];
  let l = '';
  for (const slowo of String(s ?? '').split(/\s+/)) {
    if (!slowo) continue;
    if ((l + ' ' + slowo).trim().length > n) { if (l) w.push(l); l = slowo; } else l = (l + ' ' + slowo).trim();
  }
  if (l) w.push(l);
  return w;
}

export function utworzPanelUzbrojenia(svg, opcje = {}) {
  const p = `up${++licznikPaneli}-`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const el = (tag, at = {}, rodzic = svg, tekst) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (tekst != null) e.textContent = tekst; rodzic.appendChild(e); return e; };
  const g = (rodzic, at = {}) => el('g', at, rodzic);
  const txt = (r, x, y, s, at = {}) => el('text', { x, y, fill: K.jasny, 'font-size': 16, 'font-family': MONO, ...at }, r, s);
  const napis = (r, x, y, s, rozm, at = {}) => el('text', { x, y, fill: '#ffe2c4', 'font-size': rozm, 'font-family': NAPIS, 'font-weight': 600,
    'font-stretch': 'condensed', 'text-anchor': 'middle', 'pointer-events': 'none', ...at }, r, s);
  const wyczysc = (e) => { while (e.firstChild) e.firstChild.remove(); };
  const trafienie = (r, x, y, w, h, opis, at = {}) => { const t = el('rect', { x, y, width: w, height: h, fill: 'transparent', style: 'cursor:pointer', ...at }, r); el('title', {}, t, opis); return t; };
  const szklo = (o, rx = 8, fill = `url(#${p}szklo)`) => el('rect', { x: o.x0, y: o.y0, width: o.x1 - o.x0, height: o.y1 - o.y0, rx, fill });

  el('defs').innerHTML = `
    <linearGradient id="${p}metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a3034"/><stop offset=".08" stop-color="#1a1f22"/><stop offset=".9" stop-color="#121618"/><stop offset="1" stop-color="#07090a"/></linearGradient>
    <linearGradient id="${p}szklo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${K.tlo0}"/><stop offset="1" stop-color="${K.tlo1}"/></linearGradient>
    <linearGradient id="${p}twarz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16303d"/><stop offset=".5" stop-color="${K.twarz}"/><stop offset="1" stop-color="${K.twarz2}"/></linearGradient>
    <radialGradient id="${p}galka" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#5c6970"/><stop offset=".45" stop-color="#262e33"/><stop offset="1" stop-color="#090c0e"/></radialGradient>
    <pattern id="${p}skan" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="1" fill="rgba(160,230,255,.025)"/></pattern>
    <pattern id="${p}pasy" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="22" height="22" fill="#1d1a12"/><rect width="11" height="22" fill="#d9a12c"/></pattern>
    <radialGradient id="${p}ledZ"><stop offset="0" stop-color="#e8ffe8"/><stop offset=".35" stop-color="#5dff6a"/><stop offset="1" stop-color="#5dff6a" stop-opacity="0"/></radialGradient>
    <radialGradient id="${p}ledC"><stop offset="0" stop-color="#ffe8e0"/><stop offset=".35" stop-color="#ff4a3a"/><stop offset="1" stop-color="#ff4a3a" stop-opacity="0"/></radialGradient>
    <filter id="${p}poswiata" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.4"/></filter>
    <clipPath id="${p}ekran"><rect x="${EKRAN.x0}" y="${EKRAN.y0}" width="${EKRAN.x1 - EKRAN.x0}" height="${EKRAN.y1 - EKRAN.y0}"/></clipPath>`;

  // ================= płyta (gdy brak grafiki ramki) =================
  el('rect', { x: 6, y: 6, width: W - 12, height: H - 12, rx: 26, fill: `url(#${p}metal)`, stroke: '#3a4246', 'stroke-width': 3 });

  // ================= ekran: celownik =================
  const ekran = g(svg, { 'clip-path': `url(#${p}ekran)` });
  el('rect', { x: EKRAN.x0, y: EKRAN.y0, width: EKRAN.x1 - EKRAN.x0, height: EKRAN.y1 - EKRAN.y0, fill: `url(#${p}szklo)` }, ekran);
  const stozkiG = g(ekran);
  // siatka wycinka: łuki co 1/3 zasięgu i promienie co 30°
  const luk = (r) => `M${CEL.cx - r} ${CEL.cy} A${r} ${r} 0 0 1 ${CEL.cx + r} ${CEL.cy}`;
  for (const f of [1 / 3, 2 / 3, 1]) el('path', { d: luk(CEL.R * f), fill: 'none', stroke: K.linia, 'stroke-width': f === 1 ? 1.5 : 1, 'stroke-dasharray': f === 1 ? '' : '3 5' }, ekran);
  for (let a = -90; a <= 90; a += 30) {
    const r = a * Math.PI / 180;
    el('line', { x1: CEL.cx, y1: CEL.cy, x2: CEL.cx + Math.sin(r) * CEL.R, y2: CEL.cy - Math.cos(r) * CEL.R, stroke: K.siat, 'stroke-width': 1 }, ekran);
  }
  const pierscienie = [1 / 3, 2 / 3, 1].map((f) => txt(ekran, CEL.cx + 6, CEL.cy - CEL.R * f + 14, '', { 'font-size': 12, fill: K.przyg }));
  el('path', { d: `M${CEL.cx} ${CEL.cy - 14} L${CEL.cx + 9} ${CEL.cy + 6} L${CEL.cx} ${CEL.cy + 1} L${CEL.cx - 9} ${CEL.cy + 6} Z`, fill: K.zielony }, ekran);
  const kontaktyG = g(ekran);
  const celG = g(ekran);
  const infoL = g(ekran);
  const infoP = g(ekran);
  el('rect', { x: EKRAN.x0, y: EKRAN.y0, width: EKRAN.x1 - EKRAN.x0, height: EKRAN.y1 - EKRAN.y0, fill: `url(#${p}skan)`, 'pointer-events': 'none' }, ekran);
  const trafKontakty = g(ekran);

  // ================= prawe panele =================
  szklo(MAGAZYN);
  const magazynG = g(svg);
  szklo(POBOR);
  const poborG = g(svg);

  // ================= lewe przyciski: grupy broni =================
  const grupy = GRUPY.map((q, i) => {
    const y0 = LEWE.y[i], o = { x0: LEWE.x0, x1: LEWE.x1, y0, y1: y0 + LEWE.h };
    const r = g(svg);
    el('rect', { x: o.x0, y: y0, width: o.x1 - o.x0, height: LEWE.h, rx: 6, fill: `url(#${p}twarz)` }, r);
    const swiatlo = el('rect', { x: o.x0 + 3, y: y0 + 3, width: o.x1 - o.x0 - 6, height: LEWE.h - 6, rx: 5, fill: 'none', stroke: K.bursztyn, 'stroke-width': 3, opacity: 0, filter: `url(#${p}poswiata)` }, r);
    const lampka = el('circle', { cx: o.x0 + 22, cy: y0 + LEWE.h / 2, r: 8, fill: K.przyg }, r);
    const n = napis(r, o.x0 + 110, y0 + 30, q.nazwa, 21);
    const wart = napis(r, o.x0 + 110, y0 + 52, '', 15, { 'font-weight': 400, fill: '#c9b49a' });
    const traf = trafienie(svg, o.x0, y0, o.x1 - o.x0, LEWE.h, `${q.nazwa}: klik wybiera, klik na wybranej włącza albo wyłącza`);
    return { ...q, swiatlo, lampka, n, wart, traf };
  });

  // ================= pokrętła =================
  const pokretla = POKRETLA.map((q) => {
    const r = g(svg);
    el('circle', { cx: q.cx, cy: q.cy, r: q.r + 3, fill: '#05080a' }, r);
    el('circle', { cx: q.cx, cy: q.cy, r: q.r - 4, fill: `url(#${p}galka)` }, r);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      el('line', { x1: q.cx + Math.cos(a) * (q.r - 11), y1: q.cy + Math.sin(a) * (q.r - 11), x2: q.cx + Math.cos(a) * (q.r - 5), y2: q.cy + Math.sin(a) * (q.r - 5), stroke: '#11171a', 'stroke-width': 2 }, r);
    }
    el('circle', { cx: q.cx, cy: q.cy, r: q.r - 18, fill: '#151b1f', stroke: '#2f383d', 'stroke-width': 1.5 }, r);
    const wskaz = g(r);
    el('line', { x1: q.cx, y1: q.cy - q.r + 9, x2: q.cx, y2: q.cy - q.r + 19, stroke: K.bursztyn, 'stroke-width': 4, 'stroke-linecap': 'round' }, wskaz);
    napis(r, q.cx, q.cy + 4, q.nazwa, 11, { fill: '#d6c2a8' });
    const traf = el('circle', { cx: q.cx, cy: q.cy, r: q.r, fill: 'transparent', style: 'cursor:pointer' }, r);
    el('title', {}, traf, q.opis);
    return { ...q, wskaz, traf };
  });
  szklo(ODCZYT, 6, '#060c10');
  const odczytG = g(svg);

  // ================= przyciski: tryby ognia i Namierz =================
  const przyciski = PRZYCISKI.map((a) => {
    const [y0, y1] = PRZYCISKI_Y;
    const r = g(svg);
    el('rect', { x: a.x0, y: y0, width: a.x1 - a.x0, height: y1 - y0, rx: 6, fill: `url(#${p}twarz)` }, r);
    const swiatlo = el('rect', { x: a.x0 + 4, y: y0 + 4, width: a.x1 - a.x0 - 8, height: y1 - y0 - 8, rx: 5, fill: 'none', stroke: a.k === 'namierz' ? K.czerwony : K.bursztyn, 'stroke-width': 3, opacity: 0, filter: `url(#${p}poswiata)` }, r);
    const ikona = g(r, { transform: `translate(${(a.x0 + a.x1) / 2} ${y0 + 30})` });
    ikonaAkcji(ikona, a.k);
    const n = napis(r, (a.x0 + a.x1) / 2, y1 - 13, a.nazwa, 18);
    const blysk = el('rect', { x: a.x0, y: y0, width: a.x1 - a.x0, height: y1 - y0, rx: 6, fill: '#ffe2b0', opacity: 0, style: 'mix-blend-mode:screen', 'pointer-events': 'none' }, r);
    const traf = trafienie(svg, a.x0, y0, a.x1 - a.x0, y1 - y0, a.opis);
    return { ...a, swiatlo, n, ikona, blysk, traf };
  });
  function ikonaAkcji(r, k) {
    const s = { fill: 'none', stroke: '#ffd9a8', 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
    if (k === 'salwa') { for (const y of [-9, 0, 9]) el('path', { d: `M-18 ${y} L10 ${y} M6 ${y - 4} L12 ${y} L6 ${y + 4}`, ...s }, r); }
    else if (k === 'pojedynczy') { el('path', { d: 'M-18 0 L12 0 M5 -6 L13 0 L5 6', ...s }, r); el('circle', { cx: -18, cy: 0, r: 3, ...s }, r); }
    else if (k === 'zaporowy') { for (let i = -2; i <= 2; i++) el('path', { d: `M-16 ${i * 5} L${8 + Math.abs(i) * -3} ${i * 7}`, ...s }, r); }
    else if (k === 'wstrzymaj') { el('rect', { x: -12, y: -12, width: 8, height: 24, rx: 2, ...s }, r); el('rect', { x: 4, y: -12, width: 8, height: 24, rx: 2, ...s }, r); }
    else { el('circle', { cx: 0, cy: 0, r: 13, ...s }, r); el('path', { d: 'M0 -19 V-7 M0 7 V19 M-19 0 H-7 M7 0 H19', ...s }, r); }
  }

  // ================= pasek: klapka z przełącznikiem i komunikaty =================
  szklo(KLAPKA, 6, '#0a0d0f');
  const kl = { cx: (KLAPKA.x0 + KLAPKA.x1) / 2, cy: (KLAPKA.y0 + KLAPKA.y1) / 2 };
  const przelG = g(svg);
  el('rect', { x: kl.cx - 70, y: kl.cy - 30, width: 140, height: 60, rx: 8, fill: '#101b22', stroke: '#33505f', 'stroke-width': 1.5 }, przelG);
  const dzwignia = el('rect', { x: kl.cx - 58, y: kl.cy - 9, width: 34, height: 18, rx: 9, fill: '#8a949a', stroke: '#2a3034' }, przelG);
  const przelLampa = el('circle', { cx: kl.cx + 44, cy: kl.cy - 12, r: 7, fill: '#3a1410' }, przelG);
  const przelNapis = txt(przelG, kl.cx + 42, kl.cy + 18, 'ZABEZP.', { 'font-family': NAPIS, 'font-size': 13, 'font-weight': 600, 'text-anchor': 'middle', fill: '#c9b49a' });
  const klapkaG = g(svg);
  el('rect', { x: KLAPKA.x0 + 2, y: KLAPKA.y0 + 2, width: KLAPKA.x1 - KLAPKA.x0 - 4, height: KLAPKA.y1 - KLAPKA.y0 - 4, rx: 6, fill: `url(#${p}pasy)`, stroke: '#7a1a14', 'stroke-width': 3 }, klapkaG);
  el('rect', { x: kl.cx - 64, y: kl.cy - 16, width: 128, height: 32, rx: 4, fill: '#120d06', opacity: 0.85 }, klapkaG);
  napis(klapkaG, kl.cx, kl.cy + 7, 'UZBROJENIE', 19, { fill: '#ffd27a' });
  const klapkaOtw = g(svg, { visibility: 'hidden' });
  el('rect', { x: KLAPKA.x0 + 2, y: KLAPKA.y0 + 2, width: KLAPKA.x1 - KLAPKA.x0 - 4, height: 12, rx: 4, fill: `url(#${p}pasy)`, stroke: '#7a1a14', 'stroke-width': 2 }, klapkaOtw);
  const trafKlapka = trafienie(svg, KLAPKA.x0, KLAPKA.y0, KLAPKA.x1 - KLAPKA.x0, KLAPKA.y1 - KLAPKA.y0, 'Klapka przełącznika UZBROJENIE: podnieś, potem przełącz');
  szklo(PASEK, 6, '#060c10');
  const komunikatG = g(svg);

  // ================= synchronizacje =================
  szklo(SYNC, 6, '#070b0e');
  napis(svg, (SYNC.x0 + SYNC.x1) / 2, SYNC.y0 + 29, 'SYNCHRONIZACJE', 21, { fill: '#e8d2b8' });
  const synchro = SYNCI.map((a, i) => {
    const [x0, x1] = SYNC.okna[i], y0 = SYNC.oy0, w = x1 - x0, h = SYNC.oy1 - SYNC.oy0;
    const r = g(svg);
    el('rect', { x: x0, y: y0, width: w, height: h, rx: 8, fill: `url(#${p}twarz)` }, r);
    const swiatlo = el('rect', { x: x0 + 3, y: y0 + 3, width: w - 6, height: h - 6, rx: 6, fill: 'none', stroke: K.zielony, 'stroke-width': 3.5, opacity: 0, filter: `url(#${p}poswiata)` }, r);
    const lampa = el('circle', { cx: x0 + w / 2, cy: y0 + 24, r: 11, fill: '#203440' }, r);
    napis(r, x0 + w / 2, y0 + 56, a.nazwa, 18);
    napis(r, x0 + w / 2, y0 + 74, a.pod, 13, { 'font-weight': 400, fill: '#c9b49a' });
    const traf = trafienie(svg, x0, y0, w, h, a.opis);
    return { ...a, swiatlo, lampa, traf };
  });

  // ramka z obrazka (jeśli jest): nad treścią, pod diodami; przezroczysta dla kliknięć
  const ramkaObraz = el('image', { x: 0, y: 0, width: W, height: H, 'pointer-events': 'none', visibility: 'hidden' });
  const tytul = napis(svg, SZCZELINA.x0 + 14, SZCZELINA.y + 5, 'UZBROJENIE', 14, { fill: '#c9a27e', 'letter-spacing': 3, 'text-anchor': 'start' });
  const plytaG = g(svg); // napis na metalowej płytce pod okienkami synchronizacji (na ramce)
  (async () => {
    for (const url of RAMKI_UZBROJENIE) {
      try {
        ramkaObraz.setAttribute('href', await ramkaBezSzachownicy(url, W, H));
        ramkaObraz.setAttribute('visibility', 'visible');
        return;
      } catch { /* następny format albo sama płyta */ }
    }
  })();
  for (const [x, y] of Object.values(LED)) el('circle', { cx: x, cy: y, r: 6, fill: '#1a1f22', stroke: '#3a4246', 'stroke-width': 1.5 });
  const ledZ = el('circle', { cx: LED.zielona[0], cy: LED.zielona[1], r: 12, fill: `url(#${p}ledZ)`, opacity: 0, 'pointer-events': 'none' });
  const ledC = el('circle', { cx: LED.czerwona[0], cy: LED.czerwona[1], r: 12, fill: `url(#${p}ledC)`, opacity: 0, 'pointer-events': 'none' });
  void tytul;

  // ================= stan =================
  let nastawy = NASTAWY_DOMYSLNE();
  let m = null;
  let komunikat = '', komunikatBlad = false, komunikatDo = 0;
  let zajety = false, klapkaOtwarta = false, klapkaDo = 0, katHz = 0, katStozka = 0;
  let zywy = true;
  const sterowanie = () => !!m?.sterowanie;
  const grupa = () => GRUPY.find((q) => q.k === nastawy.grupa);
  const hz = (q) => hzGrupy(nastawy, q, m?.oslony_hz);
  const stozek = (q) => q.stozki[nastawy.grupy[q.k].stozek];
  const kontakty = () => (m?.radar?.kontakty || []).map((k) => ({ ...k, kat: k.blisko ? (hash(k.klucz) % 120) - 60 : k.namiar,
    r: k.blisko ? 0.05 + (hash(k.klucz) % 8) / 100 : ogr(k.pc / Math.max(1e-6, m.radar.zasieg_pc), 0, 1) }));
  const przed = () => kontakty().filter((k) => Math.abs(k.kat) <= 90);
  const cel = () => kontakty().find((k) => k.klucz === nastawy.cel) || null;
  const wStozku = (q, k) => !!k && (stozek(q) >= 360 || Math.abs(k.kat) <= stozek(q) / 2);
  const pobor = () => poborUzbrojenia(nastawy, m?.oslony_hz);
  const przydzial = () => (m ? m.moc * Math.max(0, 1 - (m.podzial?.naped ?? 0.5) - (m.podzial?.oslony ?? 0.3)) : null);
  const zasilenie = () => { const pb = pobor(), pr = przydzial(); return !pb || pr == null ? 1 : ogr(pr / pb, 0, 1); };
  const nagrzanie = (q) => (!nastawy.uzbrojone || !nastawy.grupy[q.k].wl || !q.hz ? 20 : Math.round(25 + 70 * (hz(q) / HZ_MAKS) ** 1.5 * TRYBY[nastawy.tryb]));
  const celnosc = (q) => Math.min(0.95, q.celnosc * CELNOSC_TRYBU[nastawy.tryb] * (nastawy.sync.radar ? 1.1 : 1));
  const pokaz = (s, czyBlad = false) => { komunikat = s || ''; komunikatBlad = czyBlad; komunikatDo = Date.now() + 10000; rysujPasek(); };

  async function dzialaj(op, dane = {}) {
    if (!opcje.akcja) { pokaz('Konsola nie ma połączenia z uzbrojeniem.', true); return null; }
    if (zajety) return null;
    zajety = true;
    try {
      const r = await opcje.akcja(op, dane);
      if (zywy) pokaz(r?.komunikat || '');
      return r;
    } catch (e) {
      if (zywy) pokaz(e?.message || 'Uzbrojenie odrzuciło polecenie.', true);
      return null;
    } finally { zajety = false; if (zywy) rysuj(); }
  }
  function zmien(f) {
    if (!sterowanie()) { pokaz('Uzbrojeniem steruje właściciel statku albo jego kapitan.', true); return false; }
    const n = poprawNastawy(nastawy);
    f(n);
    nastawy = poprawNastawy(n);
    opcje.zmiana?.(nastawy);
    rysuj();
    return true;
  }
  function naGrupe(q) {
    if (nastawy.grupa !== q.k) { nastawy = poprawNastawy({ ...nastawy, grupa: q.k }); if (sterowanie()) opcje.zmiana?.(nastawy); rysuj(); return; }
    zmien((n) => { n.grupy[q.k].wl = !n.grupy[q.k].wl; }) && pokaz(`${q.nazwa}: ${nastawy.grupy[q.k].wl ? 'włączone' : 'wyłączone'}.`);
  }
  function krecHz(d) {
    const q = grupa();
    if (!q.hz) { pokaz('Rakiety nie mają nastawy Hz.', true); return; }
    if (nastawy.sync.oslony) { pokaz('Hz laserów idzie za osłonami — wyłącz synchronizację z osłonami.', true); return; }
    const v = ogr(nastawy.grupy[q.k].hz + d, 0, HZ_MAKS);
    if (v === nastawy.grupy[q.k].hz) return;
    if (zmien((n) => { n.grupy[q.k].hz = v; })) katHz += d * 0.6;
  }
  function krecStozek(kier) {
    const q = grupa();
    if (q.stozki.length < 2) return;
    if (zmien((n) => { n.grupy[q.k].stozek = (n.grupy[q.k].stozek + kier + q.stozki.length) % q.stozki.length; })) katStozka += kier * 40;
  }
  function namierz() {
    const lista = przed().filter((k) => !(nastawy.sync.iff && swoj(k))).sort((a, b) => a.r - b.r || a.kat - b.kat);
    if (!lista.length) { pokaz('Brak celów przed dziobem.', true); return; }
    const i = lista.findIndex((k) => k.klucz === nastawy.cel);
    const nast = lista[(i + 1) % lista.length];
    if (zmien((n) => { n.cel = nast.klucz; })) pokaz(`Cel: ${nast.nazwa || nast.klucz} (${NAZWA_STRONY[nast.strona] || nast.strona}).`);
  }
  function naPrzycisk(a) {
    a.blysk.animate?.([{ opacity: 0.35 }, { opacity: 0 }], { duration: 320 });
    if (a.k === 'namierz') { namierz(); return; }
    if (zmien((n) => { n.tryb = a.k; })) pokaz(a.k === 'wstrzymaj' ? 'Ogień wstrzymany: baterie w gotowości.' : `Tryb ognia: ${a.nazwa.toLowerCase()}.${nastawy.uzbrojone ? '' : ' Broń zabezpieczona.'}`);
  }
  function naKlapke() {
    if (!klapkaOtwarta) { klapkaOtwarta = true; klapkaDo = Date.now() + 8000; rysujPasek(); return; }
    if (!nastawy.uzbrojone && m?.statek?.ladowisko) { pokaz('Na lądowisku broń jest zablokowana.', true); return; }
    if (zmien((n) => { n.uzbrojone = !n.uzbrojone; })) {
      klapkaDo = Date.now() + 8000;
      pokaz(nastawy.uzbrojone ? 'BROŃ UZBROJONA. Baterie biorą moc reaktora; ogień tylko w bitwie.' : 'Broń zabezpieczona.');
    }
  }
  function naSync(a) {
    if (zmien((n) => { n.sync[a.k] = !n.sync[a.k]; })) pokaz(`Synchronizacja ${a.nazwa.toLowerCase()}: ${nastawy.sync[a.k] ? 'włączona' : 'wyłączona'}.`);
  }

  // ---------- rysowanie ----------
  function rysujCelownik() {
    wyczysc(stozkiG); wyczysc(kontaktyG); wyczysc(celG); wyczysc(trafKontakty); wyczysc(infoL); wyczysc(infoP);
    const zas = m?.radar?.zasieg_pc;
    pierscienie.forEach((t, i) => { t.textContent = zas ? `${liczba(zas * (i + 1) / 3, 2)} pc` : ''; });
    // stożki włączonych grup (wybrana wyraźniej)
    for (const q of GRUPY) {
      if (!nastawy.grupy[q.k].wl) continue;
      const wyb = q.k === nastawy.grupa, a = Math.min(180, stozek(q)) / 2 * Math.PI / 180, R = CEL.R * (wyb ? 1 : 0.92);
      const d = stozek(q) >= 180 ? `${luk(R)} Z` : `M${CEL.cx} ${CEL.cy} L${CEL.cx - Math.sin(a) * R} ${CEL.cy - Math.cos(a) * R} A${R} ${R} 0 0 1 ${CEL.cx + Math.sin(a) * R} ${CEL.cy - Math.cos(a) * R} Z`;
      el('path', { d, fill: q.kolor, 'fill-opacity': wyb ? (nastawy.uzbrojone ? 0.14 : 0.07) : 0.035, stroke: q.kolor, 'stroke-opacity': wyb ? 0.9 : 0.3, 'stroke-width': wyb ? 2 : 1, 'stroke-dasharray': nastawy.uzbrojone ? '' : '6 5' }, stozkiG);
    }
    // kontakty przed dziobem
    const c = cel();
    for (const k of przed()) {
      const a = k.kat * Math.PI / 180, x = CEL.cx - Math.sin(a) * CEL.R * k.r, y = CEL.cy - Math.cos(a) * CEL.R * k.r, kol = KOLOR_STRONY[k.strona] || K.jasny;
      if (k.strona === 'wrog') el('path', { d: `M${x} ${y - 8} L${x + 8} ${y} L${x} ${y + 8} L${x - 8} ${y} Z`, fill: kol, 'fill-opacity': 0.3, stroke: kol, 'stroke-width': 2 }, kontaktyG);
      else el('circle', { cx: x, cy: y, r: 6, fill: kol, 'fill-opacity': 0.3, stroke: kol, 'stroke-width': 2 }, kontaktyG);
      txt(kontaktyG, x + 11, y + 4, skr(k.nazwa || k.klasa || '?', 16), { 'font-size': 12, fill: kol });
      const t = el('circle', { cx: x, cy: y, r: 14, fill: 'transparent', style: 'cursor:pointer' }, trafKontakty);
      el('title', {}, t, `${k.nazwa || k.klucz} · ${NAZWA_STRONY[k.strona] || k.strona} · ${liczba(k.pc, 3)} pc`);
      t.addEventListener('click', () => {
        if (nastawy.sync.iff && swoj(k)) { pokaz('IFF: to swój — nie namierzam.', true); return; }
        if (zmien((n) => { n.cel = k.klucz; })) pokaz(`Cel: ${k.nazwa || k.klucz}.`);
      });
      if (c && k.klucz === c.klucz) {
        const kol2 = swoj(k) ? K.zielony : K.czerwony;
        for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) el('path', { d: `M${x + dx * 16} ${y + dy * 8} L${x + dx * 16} ${y + dy * 16} L${x + dx * 8} ${y + dy * 16}`, fill: 'none', stroke: kol2, 'stroke-width': 2.5 }, celG);
      }
    }
    const za = kontakty().length - przed().length;
    if (za > 0) txt(infoL, EKRAN.x0 + 16, EKRAN.y1 - 14, `za rufą i burtami: ${za}`, { 'font-size': 13, fill: K.przyg });
    // lewy górny róg: grupa i tryb
    const q = grupa();
    txt(infoL, EKRAN.x0 + 16, EKRAN.y0 + 28, 'CELOWNIK', { 'font-size': 18, fill: K.biel, 'letter-spacing': 2 });
    txt(infoL, EKRAN.x0 + 16, EKRAN.y0 + 54, `${q.nazwa}${nastawy.grupy[q.k].wl ? '' : ' (wył.)'}`, { 'font-size': 15, fill: q.kolor });
    txt(infoL, EKRAN.x0 + 16, EKRAN.y0 + 76, `${q.hz ? `${liczba(hz(q), 0)} Hz · ` : ''}stożek ${stozek(q)}°`, { 'font-size': 14, fill: K.jasny });
    txt(infoL, EKRAN.x0 + 16, EKRAN.y0 + 98, `celność ${proc(celnosc(q))} (10 km)`, { 'font-size': 14, fill: K.jasny });
    txt(infoL, EKRAN.x0 + 16, EKRAN.y0 + 120, nastawy.uzbrojone ? `UZBROJONE · ${{ salwa: 'salwa', pojedynczy: 'pojedynczy', zaporowy: 'zaporowy', wstrzymaj: 'wstrzymane' }[nastawy.tryb]}` : 'ZABEZPIECZONE',
      { 'font-size': 14, fill: nastawy.uzbrojone ? K.czerwony : K.zielony, 'letter-spacing': 1 });
    // prawy górny róg: cel
    const x = EKRAN.x1 - 16, an = { 'text-anchor': 'end' };
    txt(infoP, x, EKRAN.y0 + 28, 'CEL', { ...an, 'font-size': 18, fill: K.biel, 'letter-spacing': 2 });
    if (!m?.radar) { txt(infoP, x, EKRAN.y0 + 54, 'radar nieczynny', { ...an, 'font-size': 14, fill: K.przyg }); return; }
    if (!c) { txt(infoP, x, EKRAN.y0 + 54, nastawy.cel ? 'cel poza zasięgiem radaru' : 'brak — Namierz', { ...an, 'font-size': 14, fill: K.przyg }); return; }
    const kol = KOLOR_STRONY[c.strona] || K.jasny;
    txt(infoP, x, EKRAN.y0 + 54, skr(c.nazwa || c.klucz, 26), { ...an, 'font-size': 15, fill: kol });
    txt(infoP, x, EKRAN.y0 + 76, `${skr(c.klasa || '—', 16)} · ${NAZWA_STRONY[c.strona] || c.strona}`, { ...an, 'font-size': 14, fill: K.jasny });
    txt(infoP, x, EKRAN.y0 + 98, `${c.blisko ? 'na tej samej orbicie' : `${liczba(c.pc, 3)} pc`} · namiar ${liczba(-c.kat, 0)}°`, { ...an, 'font-size': 14, fill: K.jasny });
    const ws = GRUPY.filter((q2) => nastawy.grupy[q2.k].wl && wStozku(q2, c)).map((q2) => q2.krotko.toLowerCase());
    txt(infoP, x, EKRAN.y0 + 120, ws.length ? `w stożku: ${skr(ws.join(', '), 30)}` : 'poza stożkami', { ...an, 'font-size': 14, fill: ws.length ? K.bursztyn : K.przyg });
    if (nastawy.sync.iff && swoj(c)) txt(infoP, x, EKRAN.y0 + 142, 'IFF: ogień zablokowany', { ...an, 'font-size': 14, fill: K.zielony });
  }

  function rysujMagazyn() {
    wyczysc(magazynG);
    const x = MAGAZYN.x0 + 16;
    txt(magazynG, x, MAGAZYN.y0 + 30, 'MAGAZYN', { 'font-family': NAPIS, 'font-size': 22, 'font-weight': 600, fill: K.biel, 'letter-spacing': 1 });
    if (!m) return;
    const rk = m.rakiety || { wyrzutnia: 0, zapas: 0, maks: RAKIETY };
    txt(magazynG, MAGAZYN.x1 - 16, MAGAZYN.y0 + 30, `rakiety ${rk.wyrzutnia + rk.zapas}`, { 'text-anchor': 'end', 'font-size': 15, fill: rk.wyrzutnia ? K.jasny : K.czerwony });
    // rakiety: tuby wyrzutni i zapas
    txt(magazynG, x, MAGAZYN.y0 + 58, 'wyrzutnia', { 'font-size': 13, fill: K.przyg });
    for (let i = 0; i < rk.maks[0]; i++) el('rect', { x: x + 84 + i * 30, y: MAGAZYN.y0 + 44, width: 22, height: 18, rx: 4, fill: i < rk.wyrzutnia ? '#ff8c5a' : '#10202a', stroke: K.linia }, magazynG);
    txt(magazynG, x, MAGAZYN.y0 + 84, 'zapas', { 'font-size': 13, fill: K.przyg });
    el('rect', { x: x + 84, y: MAGAZYN.y0 + 75, width: 190, height: 9, rx: 4, fill: '#0b2230' }, magazynG);
    el('rect', { x: x + 84, y: MAGAZYN.y0 + 75, width: 190 * (rk.zapas / rk.maks[1]), height: 9, rx: 4, fill: '#ff8c5a' }, magazynG);
    txt(magazynG, MAGAZYN.x1 - 16, MAGAZYN.y0 + 84, `${rk.zapas}/${rk.maks[1]}`, { 'text-anchor': 'end', 'font-size': 12, fill: K.jasny });
    // nagrzanie luf
    txt(magazynG, x, MAGAZYN.y0 + 108, 'nagrzanie luf', { 'font-size': 13, fill: K.przyg });
    GRUPY.filter((q) => q.hz).forEach((q, i) => {
      const y = MAGAZYN.y0 + 124 + i * 16, t = nagrzanie(q), kol = t >= 90 ? K.czerwony : t >= 70 ? K.bursztyn : K.zielony;
      txt(magazynG, x, y + 4, q.krotko, { 'font-size': 12, fill: nastawy.grupy[q.k].wl ? K.jasny : K.przyg });
      el('rect', { x: x + 84, y: y - 5, width: 200, height: 8, rx: 3, fill: '#0b2230' }, magazynG);
      el('rect', { x: x + 84, y: y - 5, width: 200 * ogr(t / 100, 0, 1), height: 8, rx: 3, fill: kol }, magazynG);
      txt(magazynG, MAGAZYN.x1 - 16, y + 4, `${t}°`, { 'text-anchor': 'end', 'font-size': 12, fill: kol });
    });
    // uzupełnienie na lądowisku
    const yU = MAGAZYN.y1 - 8;
    if (m.statek?.ladowisko && (rk.wyrzutnia < rk.maks[0] || rk.zapas < rk.maks[1])) {
      const t = txt(magazynG, x, yU, '[ UZUPEŁNIJ RAKIETY ]', { 'font-size': 14, fill: K.zielony, style: 'cursor:pointer' });
      el('title', {}, t, 'Obsługa naziemna uzupełni wyrzutnię i zapas');
      t.addEventListener('click', () => dzialaj('uzupelnij'));
    } else txt(magazynG, x, yU, m.statek?.ladowisko ? 'Rakiety pełne.' : 'Uzupełnianie: na lądowisku.', { 'font-size': 13, fill: K.przyg });
  }

  function rysujPobor() {
    wyczysc(poborG);
    const x = POBOR.x0 + 16;
    txt(poborG, x, POBOR.y0 + 30, 'POBÓR', { 'font-family': NAPIS, 'font-size': 22, 'font-weight': 600, fill: K.biel, 'letter-spacing': 1 });
    if (!m) return;
    const pb = pobor(), pr = przydzial(), z = zasilenie();
    txt(poborG, POBOR.x1 - 16, POBOR.y0 + 30, `moc reaktora ${proc(m.moc)}`, { 'text-anchor': 'end', 'font-size': 14, fill: K.przyg });
    const skala = Math.max(0.4, pb, pr ?? 0, m.oslony_pobor ?? 0);
    const pasek = (i, etyk, v, kol, opis) => {
      const y = POBOR.y0 + 64 + i * 34;
      txt(poborG, x, y, etyk, { 'font-size': 13, fill: K.przyg });
      txt(poborG, POBOR.x1 - 16, y, opis, { 'text-anchor': 'end', 'font-size': 13, fill: kol });
      el('rect', { x, y: y + 7, width: POBOR.x1 - POBOR.x0 - 32, height: 9, rx: 3, fill: '#0b2230' }, poborG);
      el('rect', { x, y: y + 7, width: (POBOR.x1 - POBOR.x0 - 32) * ogr(v / skala, 0, 1), height: 9, rx: 3, fill: kol }, poborG);
    };
    pasek(0, 'uzbrojenie', pb, pb > (pr ?? Infinity) ? K.czerwony : K.bursztyn, nastawy.uzbrojone ? proc(pb) : 'zabezpieczone');
    pasek(1, 'przydział z reaktora', pr ?? 0, K.zielony, pr == null ? '—' : proc(pr));
    pasek(2, 'osłony', m.oslony_pobor ?? 0, K.jasny, proc(m.oslony_pobor ?? 0));
    const yS = POBOR.y0 + 172;
    if (!nastawy.uzbrojone) txt(poborG, x, yS, 'Broń zabezpieczona: bez poboru.', { 'font-size': 14, fill: K.przyg });
    else if (z < 1) txt(poborG, x, yS, `Niedożywione: Hz efektywne ×${liczba(z, 2)}.`, { 'font-size': 14, fill: K.czerwony });
    else txt(poborG, x, yS, 'Baterie zasilone w pełni.', { 'font-size': 14, fill: K.zielony });
  }

  function rysujPasek() {
    wyczysc(komunikatG);
    if (klapkaOtwarta && Date.now() > klapkaDo && !nastawy.uzbrojone) klapkaOtwarta = false;
    klapkaG.setAttribute('visibility', klapkaOtwarta ? 'hidden' : 'visible');
    klapkaOtw.setAttribute('visibility', klapkaOtwarta ? 'visible' : 'hidden');
    dzwignia.setAttribute('x', nastawy.uzbrojone ? kl.cx - 22 : kl.cx - 58);
    dzwignia.setAttribute('fill', nastawy.uzbrojone ? '#ff8c5a' : '#8a949a');
    przelLampa.setAttribute('fill', nastawy.uzbrojone ? K.czerwony : '#3a1410');
    przelNapis.textContent = nastawy.uzbrojone ? 'UZBROJ.' : 'ZABEZP.';
    przelNapis.setAttribute('fill', nastawy.uzbrojone ? K.czerwony : '#c9b49a');
    if (Date.now() > komunikatDo) komunikat = '';
    const x = PASEK.x0 + 16, y0 = PASEK.y0;
    if (komunikat) zawin(komunikat, 50).slice(0, 3).forEach((l, i) => txt(komunikatG, x, y0 + 30 + i * 24, l, { 'font-size': 17, fill: komunikatBlad ? K.czerwony : K.bursztyn }));
    else if (!m) txt(komunikatG, x, y0 + 56, 'Czekam na odczyt uzbrojenia…', { 'font-size': 17, fill: K.przyg });
    else if (!sterowanie()) txt(komunikatG, x, y0 + 56, 'Podgląd: decyzje podejmuje właściciel albo kapitan.', { 'font-size': 17, fill: K.bursztyn });
    else {
      const w = [];
      if (m.statek?.ladowisko) w.push(['Na lądowisku: broń zablokowana.', K.przyg]);
      else if (!nastawy.uzbrojone) w.push(['Broń zabezpieczona. Podnieś klapkę, by uzbroić.', K.zielony]);
      else {
        w.push(['Broń uzbrojona. Ogień tylko w bitwie.', K.czerwony]);
        if (m.alarm?.poziom) w.push([`Alarm okrętu: ${m.alarm.poziom === 'czerwony' ? 'czerwony' : 'żółty'}.`, m.alarm.poziom === 'czerwony' ? K.czerwony : K.zolty]);
      }
      const c = cel();
      if (c && nastawy.sync.iff && swoj(c)) w.push(['IFF: wybrany cel to swój.', K.zielony]);
      w.slice(0, 3).forEach(([s, kol], i) => txt(komunikatG, x, y0 + 30 + i * 24, s, { 'font-size': 17, fill: kol }));
    }
    // odczyt pod pokrętłami
    wyczysc(odczytG);
    const q = grupa();
    txt(odczytG, ODCZYT.x0 + 12, ODCZYT.y0 + 26, skr(q.nazwa.toUpperCase(), 18), { 'font-size': 14, fill: q.kolor });
    txt(odczytG, ODCZYT.x0 + 12, ODCZYT.y0 + 50, q.hz ? `HZ: ${liczba(hz(q), 0)}${nastawy.sync.oslony ? ' (osł.)' : ''}` : 'HZ: —', { 'font-size': 14, fill: K.bursztyn });
    txt(odczytG, ODCZYT.x0 + 12, ODCZYT.y0 + 74, `STOŻEK: ${stozek(q)}°`, { 'font-size': 14, fill: K.zolty });
  }

  function rysujGrupy() {
    grupy.forEach((q) => {
      const wyb = q.k === nastawy.grupa, n = nastawy.grupy[q.k];
      q.swiatlo.setAttribute('opacity', wyb ? 0.95 : 0);
      q.n.setAttribute('fill', wyb ? '#fff1dc' : '#bfa98e');
      q.lampka.setAttribute('fill', !n.wl ? '#203440' : nastawy.uzbrojone ? K.czerwony : K.zielony);
      q.wart.textContent = !n.wl ? 'wyłączone' : `${q.hz ? `${liczba(hz(q), 0)} Hz · ` : `${m?.rakiety?.wyrzutnia ?? '—'} w wyrzutni · `}${stozek(q)}°`;
    });
    const q = grupa();
    pokretla[0].wskaz.setAttribute('transform', `rotate(${q.hz ? -135 + (hz(q) / HZ_MAKS) * 270 : -135} ${pokretla[0].cx} ${pokretla[0].cy})`);
    pokretla[1].wskaz.setAttribute('transform', `rotate(${katStozka + nastawy.grupy[q.k].stozek * 60 - 60} ${pokretla[1].cx} ${pokretla[1].cy})`);
    void katHz;
  }
  function rysujPrzyciski() {
    przyciski.forEach((a) => {
      const akt = a.k === nastawy.tryb;
      a.swiatlo.setAttribute('opacity', akt ? 0.9 : a.k === 'namierz' && nastawy.cel ? 0.5 : 0);
      a.n.setAttribute('fill', akt ? '#fff1dc' : sterowanie() ? '#c9b49a' : '#7d6f60');
      a.ikona.setAttribute('opacity', akt || sterowanie() ? 1 : 0.4);
    });
  }
  function rysujSync() {
    synchro.forEach((a) => {
      const wl = !!nastawy.sync[a.k];
      a.swiatlo.setAttribute('opacity', wl ? 0.9 : 0);
      a.lampa.setAttribute('fill', wl ? K.zielony : '#203440');
    });
    wyczysc(plytaG);
    const s = [nastawy.sync.oslony && m?.oslony_hz != null ? `Hz = osłony ${m.oslony_hz}` : '', nastawy.sync.radar ? 'cel z radaru' : '', nastawy.sync.iff ? 'IFF' : ''].filter(Boolean).join(' · ');
    txt(plytaG, (SYNC.plyta.x0 + SYNC.plyta.x1) / 2, (SYNC.plyta.y0 + SYNC.plyta.y1) / 2 + 5, s || 'bez synchronizacji', { 'text-anchor': 'middle', 'font-size': 13, fill: s ? '#bff5d0' : '#8d7d6a', 'pointer-events': 'none' });
  }
  function rysujDiody() {
    const c = cel(), wrogWStozku = !!c && c.strona === 'wrog' && GRUPY.some((q) => nastawy.grupy[q.k].wl && wStozku(q, c));
    const goraco = GRUPY.some((q) => q.hz && nagrzanie(q) >= 90);
    ledZ.setAttribute('opacity', nastawy.uzbrojone && zasilenie() >= 1 ? 0.95 : 0.1);
    ledC.setAttribute('opacity', (nastawy.uzbrojone && wrogWStozku) || goraco ? 0.6 + 0.35 * Math.sin(Date.now() / 200) : 0.08);
  }
  function autoCel() {
    // synchronizacja z radarem: bez celu (albo z celem poza zasięgiem) bierze najbliższego wroga przed dziobem
    if (!nastawy.sync.radar || !sterowanie() || cel()) return;
    const w = przed().filter((k) => k.strona === 'wrog').sort((a, b) => a.r - b.r)[0];
    if (w && w.klucz !== nastawy.cel) { nastawy = poprawNastawy({ ...nastawy, cel: w.klucz }); opcje.zmiana?.(nastawy); }
  }
  function rysuj() { autoCel(); rysujCelownik(); rysujMagazyn(); rysujPobor(); rysujPasek(); rysujGrupy(); rysujPrzyciski(); rysujSync(); rysujDiody(); }

  // ---------- zdarzenia ----------
  grupy.forEach((q) => q.traf.addEventListener('click', () => naGrupe(q)));
  przyciski.forEach((a) => a.traf.addEventListener('click', () => naPrzycisk(a)));
  synchro.forEach((a) => a.traf.addEventListener('click', () => naSync(a)));
  trafKlapka.addEventListener('click', naKlapke);
  const [pH, pS] = pokretla;
  pH.traf.addEventListener('click', () => krecHz(50));
  pH.traf.addEventListener('contextmenu', (e) => { e.preventDefault(); krecHz(-50); });
  pH.traf.addEventListener('wheel', (e) => { e.preventDefault(); krecHz(e.deltaY > 0 ? -10 : 10); }, { passive: false });
  pS.traf.addEventListener('click', () => krecStozek(1));
  pS.traf.addEventListener('contextmenu', (e) => { e.preventDefault(); krecStozek(-1); });
  pS.traf.addEventListener('wheel', (e) => { e.preventDefault(); krecStozek(e.deltaY > 0 ? -1 : 1); }, { passive: false });

  const zegar = setInterval(() => { if (zywy) { rysujDiody(); rysujPasek(); } }, 300);

  function ustaw(d = {}) {
    m = d.dane && d.dane.statek && !d.dane.odmowa ? d.dane : null;
    if (d.dane?.odmowa) { komunikat = d.dane.odmowa; komunikatBlad = true; komunikatDo = Date.now() + 60000; }
    if (d.nastawy) nastawy = poprawNastawy(d.nastawy);
    else if (m?.nastawy) nastawy = poprawNastawy(m.nastawy);
    rysuj();
  }
  rysuj();
  return { ustaw, zatrzymaj: () => { zywy = false; clearInterval(zegar); }, nastawy: () => nastawy };
}
