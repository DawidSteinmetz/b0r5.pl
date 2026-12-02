// Pulpit maszynowni Kom'rka (stanowisko 3 kokpitu): napęd, paliwo i uszkodzenia. Ramka z grafiki
// assets/wnetrza/maszynownia-panel-ramka.webp (układ 1440×820, pulpit rysuje pod jej otworami); bez pliku — ramka rysowana.
//   lewe przyciski: strefy statku — reaktor, hipernapęd, osłony, kadłub, komputer nawigacyjny (też klik na przekroju);
//   pokrętło STREFA: następna strefa; pokrętło REZERWA: próg rezerwy paliwa (co 5%, 0–50%);
//   przyciski: Diagnostyka (przegląd przekroju i karta wszystkich stref), Naprawa polowa (test Mechaniki na wybranej
//              strefie, raz na 12 h, najwyżej do 80%), Do stoczni (oddanie do naprawy przy stoczni), Odbierz z doku,
//              Odczyt (świeże dane z czujników);
//   przełącznik Ostrzeganie: uszkodzenia poniżej 50% i paliwo poniżej rezerwy zapalają czerwoną diodę;
//   blok alarmu: brak / żółty / czerwony alarm okrętu (okrety_alarmy — ten sam, który ogłasza patrol);
//   diody: zielona — wszystkie strefy sprawne i paliwo ponad rezerwą; czerwona — ostrzeżenie albo czerwony alarm.
// Ekran: przekrój statku ze strefami w kolorze sprawności i lista podzespołów; z prawej Paliwo i Naprawy.
// Nastawy (strefa, rezerwa, ostrzegaj) idą przez opcje.zmiana, działania przez opcje.akcja(op, dane) → Promise
// z odpowiedzią serwera (api/?a=kokpit_maszynownia, api/kokpit.php). Podgląd bez serwera: gm/maszynownia-panel.html.

import { czasGry } from '../rdzen/narzedzia.js';
import { ramkaBezSzachownicy } from './nawigacja_panel.js';
import { KOMRK } from './sylwetka_komrk.js';

const NS = 'http://www.w3.org/2000/svg';
let licznikPaneli = 0;
const W = 1440, H = 820;
// Ramka z obrazka (szablon: narzedzia/kokpit_szablony/maszynownia-ramka-szablon.png). Gdy pliku nie ma, zostaje ramka rysowana.
export const RAMKI_MASZYNOWNIA = ['webp', 'png'].map((r) => new URL(`../../assets/wnetrza/maszynownia-panel-ramka.${r}`, import.meta.url).href);

export const NASTAWY_DOMYSLNE = () => ({ rezerwa: 20, ostrzegaj: true, strefa: 'reaktor' });
export function poprawNastawy(n) {
  const d = NASTAWY_DOMYSLNE();
  if (Number.isFinite(Number(n?.rezerwa))) d.rezerwa = Math.max(0, Math.min(50, Math.round(Number(n.rezerwa) / 5) * 5));
  if (n?.ostrzegaj != null) d.ostrzegaj = !!n.ostrzegaj;
  if (STREFY.some((s) => s.k === n?.strefa)) d.strefa = n.strefa;
  return d;
}

const STREFY = [
  { k: 'reaktor', nazwa: 'Reaktor', pod: 'zasilanie' },
  { k: 'hipernaped', nazwa: 'Hipernapęd', pod: 'skoki' },
  { k: 'oslony', nazwa: 'Osłony', pod: 'generatory' },
  { k: 'kadlub', nazwa: 'Kadłub', pod: 'struktura' },
  { k: 'komputer', nazwa: 'Komputer', pod: 'nawigacyjny' },
];
const OPIS_STREFY = {
  reaktor: 'Zasila cały statek. Nastawy rdzeni i chłodzenia: pulpit Reaktora (stanowisko 2).',
  hipernaped: 'Skoki w nadprzestrzeń. Przerwany skok uszkadza go najmocniej.',
  oslony: 'Generatory osłon. Nastawy częstotliwości i odległości: pulpit Osłon (stanowisko 1).',
  kadlub: 'Struktura statku. Naprawę ponad 80% robi tylko stocznia.',
  komputer: 'Prowadzi skoki automatem. Bez niego skok tylko ręcznie (współrzędne z mapy).',
};
// ramka: otwory zmierzone na grafice assets/wnetrza/maszynownia-panel-ramka.webp (w układzie 1440×820)
const LEWE = { x0: 43, x1: 238, y: [55, 146, 238, 329, 422], h: 67 };
const EKRAN = { x0: 271, y0: 55, x1: 1003, y1: 499 };
const PALIWO = { x0: 1039, y0: 55, x1: 1398, y1: 275 };
const NAPRAWY = { x0: 1039, y0: 302, x1: 1397, y1: 498 };
const POKRETLA = [
  { k: 'strefa', nazwa: 'STREFA', cx: 85.5, cy: 590, r: 41, opis: 'Pokrętło STREFA: następna strefa (kółko albo prawy przycisk — poprzednia)' },
  { k: 'rezerwa', nazwa: 'REZERWA', cx: 207, cy: 589, r: 41, opis: 'Pokrętło REZERWA: próg rezerwy paliwa +5% (kółko albo prawy przycisk — −5%)' },
];
const PRZYCISKI_Y = [532, 616];
const PRZYCISKI_X = [[282, 402], [429, 550], [578, 700], [727, 851], [878, 1001]];
const PRZYCISKI = ['diagnostyka', 'napraw', 'stocznia', 'odbierz', 'odczyt'].map((k, i) => {
  const [x0, x1] = PRZYCISKI_X[i];
  return { k, x0, x1, nazwa: { diagnostyka: 'Diagnostyka', napraw: 'Naprawa polowa', stocznia: 'Do stoczni', odbierz: 'Odbierz z doku', odczyt: 'Odczyt' }[k],
    opis: { diagnostyka: 'Diagnostyka: przegląd całego przekroju i karta wszystkich stref',
      napraw: 'Naprawa polowa wybranej strefy: test Mechaniki, raz na 12 h, najwyżej do 80%',
      stocznia: 'Do stoczni: oddaj statek do naprawy (statek na orbicie planety ze stocznią)',
      odbierz: 'Odbierz z doku: przerwij naprawy w stoczni (naprawione zostaje naprawione)',
      odczyt: 'Odczyt: świeże dane z czujników maszynowni' }[k] };
});
const PASEK = { x0: 276, y0: 647, x1: 1000, y1: 746 };
const ALARM = { x0: 1039, y0: 538, x1: 1398, y1: 744, okna: [[1049, 1152], [1170, 1271], [1288, 1389]], oy0: 585, oy1: 669 };
const POD_POKRETLAMI = { x0: 46, y0: 674, x1: 245, y1: 741 };
// szczelina u góry ramki (x 554–886, y 14–40): napis i diody
const SZCZELINA = { x0: 554, x1: 886, y: 27 };
const LED = { zielona: [846, 27], czerwona: [868, 27] };

const K = { tlo0: '#04121a', tlo1: '#01080d', siat: '#0d3346', linia: '#1d5b78', przyg: '#3f8fb0', jasny: '#9fe3ff', biel: '#e6faff',
  bursztyn: '#ffb347', zolty: '#ffd27a', zielony: '#6dffa0', czerwony: '#ff5b4f', twarz: '#0a1a24', twarz2: '#050d13' };
const NAPIS = 'Bahnschrift, "DIN Alternate", "Arial Narrow", "Roboto Condensed", sans-serif';
const MONO = 'Consolas, "Lucida Console", monospace';
const ogr = (v, a, b) => Math.max(a, Math.min(b, v));
const skr = (s, n) => { s = String(s ?? ''); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
const liczba = (v, m = 1) => (v == null || Number.isNaN(Number(v)) ? '—' : Number(v).toLocaleString('pl-PL', { maximumFractionDigits: m }));
const data = (t) => (t ? czasGry(t) : '—');
const kolorSprawnosci = (v) => (v == null ? K.przyg : v >= 80 ? K.zielony : v >= 50 ? K.bursztyn : K.czerwony);
function trwanie(s) {
  s = Math.max(0, Math.round(s));
  const g = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return g ? `${g} h ${String(m).padStart(2, '0')} min` : `${Math.max(1, m)} min`;
}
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

export function utworzPanelMaszynowni(svg, opcje = {}) {
  const p = `mp${++licznikPaneli}-`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const el = (tag, at = {}, rodzic = svg, tekst) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (tekst != null) e.textContent = tekst; rodzic.appendChild(e); return e; };
  const g = (rodzic, at = {}) => el('g', at, rodzic);
  const txt = (r, x, y, s, at = {}) => el('text', { x, y, fill: K.jasny, 'font-size': 16, 'font-family': MONO, ...at }, r, s);
  const napis = (r, x, y, s, rozm, at = {}) => el('text', { x, y, fill: '#ffe2c4', 'font-size': rozm, 'font-family': NAPIS, 'font-weight': 600,
    'font-stretch': 'condensed', 'text-anchor': 'middle', 'pointer-events': 'none', ...at }, r, s);
  const wyczysc = (e) => { while (e.firstChild) e.firstChild.remove(); };
  const trafienie = (r, x, y, w, h, opis, at = {}) => { const t = el('rect', { x, y, width: w, height: h, fill: 'transparent', style: 'cursor:pointer', ...at }, r); el('title', {}, t, opis); return t; };

  el('defs').innerHTML = `
    <linearGradient id="${p}metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a3034"/><stop offset=".08" stop-color="#1a1f22"/><stop offset=".9" stop-color="#121618"/><stop offset="1" stop-color="#07090a"/></linearGradient>
    <linearGradient id="${p}szklo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${K.tlo0}"/><stop offset="1" stop-color="${K.tlo1}"/></linearGradient>
    <linearGradient id="${p}twarz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16303d"/><stop offset=".5" stop-color="${K.twarz}"/><stop offset="1" stop-color="${K.twarz2}"/></linearGradient>
    <linearGradient id="${p}twarzC" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a1610"/><stop offset=".55" stop-color="#2a0c06"/><stop offset="1" stop-color="#140402"/></linearGradient>
    <linearGradient id="${p}twarzZ" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a3a10"/><stop offset=".55" stop-color="#2a2006"/><stop offset="1" stop-color="#141002"/></linearGradient>
    <linearGradient id="${p}zbiornik" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#1c6f8f"/><stop offset="1" stop-color="#7fe0ff"/></linearGradient>
    <radialGradient id="${p}galka" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#5c6970"/><stop offset=".45" stop-color="#262e33"/><stop offset="1" stop-color="#090c0e"/></radialGradient>
    <pattern id="${p}skan" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="1" fill="rgba(160,230,255,.025)"/></pattern>
    <radialGradient id="${p}ledZ"><stop offset="0" stop-color="#e8ffe8"/><stop offset=".35" stop-color="#5dff6a"/><stop offset="1" stop-color="#5dff6a" stop-opacity="0"/></radialGradient>
    <radialGradient id="${p}ledC"><stop offset="0" stop-color="#ffe8e0"/><stop offset=".35" stop-color="#ff4a3a"/><stop offset="1" stop-color="#ff4a3a" stop-opacity="0"/></radialGradient>
    <filter id="${p}poswiata" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.4"/></filter>
    <clipPath id="${p}ekran"><rect x="${EKRAN.x0}" y="${EKRAN.y0}" width="${EKRAN.x1 - EKRAN.x0}" height="${EKRAN.y1 - EKRAN.y0}"/></clipPath>`;

  // ================= ramka (rysowana) =================
  el('rect', { x: 6, y: 6, width: W - 12, height: H - 12, rx: 26, fill: `url(#${p}metal)`, stroke: '#3a4246', 'stroke-width': 3 });
  el('rect', { x: 14, y: 14, width: W - 28, height: H - 28, rx: 20, fill: 'none', stroke: '#0a0c0d', 'stroke-width': 2 });
  for (const [x, y] of [[22, 22], [W - 22, 22], [22, H - 22], [W - 22, H - 22], [W / 2, 20], [W / 2, H - 20]]) {
    el('circle', { cx: x, cy: y, r: 5, fill: '#4b5559', stroke: '#101315' });
    el('line', { x1: x - 3, y1: y, x2: x + 3, y2: y, stroke: '#1a1f22', 'stroke-width': 1.5 });
  }
  const wneka = (o, r = 10) => {
    el('rect', { x: o.x0 - 6, y: o.y0 - 6, width: o.x1 - o.x0 + 12, height: o.y1 - o.y0 + 12, rx: r + 4, fill: '#07090a', stroke: '#2c3337', 'stroke-width': 2 });
    el('rect', { x: o.x0 - 2, y: o.y0 - 2, width: o.x1 - o.x0 + 4, height: o.y1 - o.y0 + 4, rx: r + 1, fill: 'none', stroke: '#7a1a14', 'stroke-width': 2, opacity: 0.85 });
  };
  const tytul = napis(svg, W / 2, 25, 'MASZYNOWNIA · NAPĘD · PALIWO · USZKODZENIA', 13, { fill: '#8d7d6a', 'letter-spacing': 3, 'font-weight': 400 });
  const tytulSzczeliny = napis(svg, SZCZELINA.x0 + 14, SZCZELINA.y + 5, 'MASZYNOWNIA', 14, { fill: '#c9a27e', 'letter-spacing': 3, 'text-anchor': 'start', visibility: 'hidden' });

  // ================= ekran: przekrój i lista =================
  wneka(EKRAN);
  const ekran = g(svg, { 'clip-path': `url(#${p}ekran)` });
  el('rect', { x: EKRAN.x0, y: EKRAN.y0, width: EKRAN.x1 - EKRAN.x0, height: EKRAN.y1 - EKRAN.y0, fill: `url(#${p}szklo)` }, ekran);
  for (let x = EKRAN.x0 + 20; x < EKRAN.x1; x += 40) el('line', { x1: x, y1: EKRAN.y0, x2: x, y2: EKRAN.y1, stroke: K.siat, 'stroke-width': 0.5, opacity: 0.4 }, ekran);
  for (let y = EKRAN.y0 + 20; y < EKRAN.y1; y += 40) el('line', { x1: EKRAN.x0, y1: y, x2: EKRAN.x1, y2: y, stroke: K.siat, 'stroke-width': 0.5, opacity: 0.4 }, ekran);
  txt(ekran, EKRAN.x0 + 16, EKRAN.y0 + 28, 'PRZEKRÓJ STATKU', { 'font-size': 18, fill: K.biel, 'letter-spacing': 2 });
  el('line', { x1: 770, y1: EKRAN.y0 + 14, x2: 770, y2: 380, stroke: K.linia, 'stroke-dasharray': '2 4' }, ekran);
  // statek (widok z góry, dziób w prawo): sylwetka Gauntleta z sylwetka_komrk.js, L = pół długości w px
  const S = { cx: 512, cy: 236, L: 125 };
  const P = (f, s) => [S.cx + f * S.L, S.cy + s * S.L];
  const kadlubD = KOMRK.map(([f, s], i) => `${i ? 'L' : 'M'}${P(f, s).join(' ')}`).join(' ') + ' Z';
  const strefyG = g(ekran);
  const [hx0, hy0] = P(-0.86, -0.17), [hx1, hy1] = P(-0.68, 0.17), [kx0, ky0] = P(0.18, -0.1), [kx1, ky1] = P(0.46, 0.1);
  const ksztalty = {
    oslony: el('ellipse', { cx: P(-0.15, 0)[0], cy: S.cy, rx: 1.2 * S.L, ry: 1.2 * S.L, fill: 'none', 'stroke-width': 3, 'stroke-dasharray': '10 6' }, strefyG),
    kadlub: el('path', { d: kadlubD, fill: 'rgba(120,180,210,.05)', 'stroke-width': 3, 'stroke-linejoin': 'round' }, strefyG),
    hipernaped: el('rect', { x: hx0, y: hy0, width: hx1 - hx0, height: hy1 - hy0, rx: 3, 'stroke-width': 2.5 }, strefyG),
    reaktor: el('circle', { cx: P(-0.47, 0)[0], cy: S.cy, r: 0.15 * S.L, 'stroke-width': 2.5 }, strefyG),
    komputer: el('rect', { x: kx0, y: ky0, width: kx1 - kx0, height: ky1 - ky0, rx: 4, 'stroke-width': 2.5 }, strefyG),
  };
  // dysze: rufa piasty i tylne krawędzie skrzydeł
  for (const [f, s] of [[-0.9, 0], [-1.02, -0.6], [-1.02, 0.6]]) { const [x, y] = P(f, s); el('circle', { cx: x, cy: y, r: 9, fill: '#ffb347', opacity: 0.35, filter: `url(#${p}poswiata)` }, strefyG); }
  el('path', { d: `M${P(-0.32, 0).join(' ')} L${P(0.18, 0).join(' ')}`, stroke: K.linia, 'stroke-dasharray': '3 5' }, strefyG);
  const ikonyStref = g(ekran);
  const skanLinia = el('rect', { x: 330, y: EKRAN.y0 + 30, width: 6, height: 320, fill: K.jasny, opacity: 0, filter: `url(#${p}poswiata)` }, ekran);
  const wskaznik = g(ekran);
  const lista = g(ekran);
  const karta = g(ekran);
  el('rect', { x: EKRAN.x0, y: EKRAN.y0, width: EKRAN.x1 - EKRAN.x0, height: EKRAN.y1 - EKRAN.y0, fill: `url(#${p}skan)`, 'pointer-events': 'none' }, ekran);
  const trafStref = g(ekran);

  // ================= prawe panele =================
  wneka(PALIWO);
  el('rect', { x: PALIWO.x0, y: PALIWO.y0, width: PALIWO.x1 - PALIWO.x0, height: PALIWO.y1 - PALIWO.y0, rx: 8, fill: `url(#${p}szklo)` });
  const paliwoG = g(svg);
  wneka(NAPRAWY);
  el('rect', { x: NAPRAWY.x0, y: NAPRAWY.y0, width: NAPRAWY.x1 - NAPRAWY.x0, height: NAPRAWY.y1 - NAPRAWY.y0, rx: 8, fill: `url(#${p}szklo)` });
  const naprawyG = g(svg);

  // ================= lewe przyciski stref =================
  const strefy = STREFY.map((s, i) => {
    const y0 = LEWE.y[i];
    const o = { x0: LEWE.x0, x1: LEWE.x1, y0, y1: y0 + LEWE.h };
    wneka(o, 6);
    const r = g(svg);
    el('rect', { x: o.x0, y: y0, width: o.x1 - o.x0, height: LEWE.h, rx: 6, fill: `url(#${p}twarz)` }, r);
    const swiatlo = el('rect', { x: o.x0 + 3, y: y0 + 3, width: o.x1 - o.x0 - 6, height: LEWE.h - 6, rx: 5, fill: 'none', stroke: K.bursztyn, 'stroke-width': 3, opacity: 0, filter: `url(#${p}poswiata)` }, r);
    const lampka = el('circle', { cx: o.x0 + 24, cy: y0 + LEWE.h / 2, r: 8, fill: K.przyg }, r);
    const n = napis(r, o.x0 + 112, y0 + 32, s.nazwa, 23);
    const wart = napis(r, o.x0 + 112, y0 + 55, s.pod, 15, { 'font-weight': 400, fill: '#c9b49a' });
    const traf = trafienie(svg, o.x0, y0, o.x1 - o.x0, LEWE.h, `Strefa: ${s.nazwa}`);
    return { ...s, swiatlo, lampka, n, wart, traf };
  });

  // ================= pokrętła =================
  el('rect', { x: 34, y: 538, width: 226, height: 104, rx: 14, fill: '#0b0e10', stroke: '#2c3337', 'stroke-width': 2 });
  const pokretla = POKRETLA.map((q) => {
    const r = g(svg);
    el('circle', { cx: q.cx, cy: q.cy, r: q.r + 3, fill: '#05080a', stroke: '#7a1a14', 'stroke-width': 2 }, r);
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
  wneka(POD_POKRETLAMI, 6);
  el('rect', { x: POD_POKRETLAMI.x0, y: POD_POKRETLAMI.y0, width: POD_POKRETLAMI.x1 - POD_POKRETLAMI.x0, height: POD_POKRETLAMI.y1 - POD_POKRETLAMI.y0, rx: 6, fill: '#060c10' });
  const podPokretlami = g(svg);

  // ================= przyciski =================
  const przyciski = PRZYCISKI.map((a) => {
    const [y0, y1] = PRZYCISKI_Y;
    wneka({ x0: a.x0, x1: a.x1, y0, y1 }, 6);
    const r = g(svg);
    el('rect', { x: a.x0, y: y0, width: a.x1 - a.x0, height: y1 - y0, rx: 6, fill: `url(#${p}twarz)` }, r);
    const swiatlo = el('rect', { x: a.x0 + 4, y: y0 + 4, width: a.x1 - a.x0 - 8, height: y1 - y0 - 8, rx: 5, fill: 'none', stroke: K.bursztyn, 'stroke-width': 3, opacity: 0, filter: `url(#${p}poswiata)` }, r);
    const ikona = g(r, { transform: `translate(${(a.x0 + a.x1) / 2} ${y0 + 29})` });
    ikonaAkcji(ikona, a.k);
    const n = napis(r, (a.x0 + a.x1) / 2, y1 - 13, a.nazwa, 17);
    const blysk = el('rect', { x: a.x0, y: y0, width: a.x1 - a.x0, height: y1 - y0, rx: 6, fill: '#ffe2b0', opacity: 0, style: 'mix-blend-mode:screen', 'pointer-events': 'none' }, r);
    const traf = trafienie(svg, a.x0, y0, a.x1 - a.x0, y1 - y0, a.opis);
    return { ...a, swiatlo, n, ikona, blysk, traf };
  });
  function ikonaAkcji(r, k) {
    const s = { fill: 'none', stroke: '#ffd9a8', 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
    if (k === 'diagnostyka') { el('path', { d: 'M-20 0 L-10 0 L-5 -12 L2 12 L8 -6 L12 0 L20 0', ...s }, r); }
    else if (k === 'napraw') { el('path', { d: 'M-14 14 L4 -4 M6 -14 A8 8 0 1 0 14 -6 L9 -6 L6 -9 Z', ...s }, r); }
    else if (k === 'stocznia') { el('path', { d: 'M-18 10 L18 10 M-14 10 L-14 -12 L14 -12 L14 10 M-14 -4 L14 -4', ...s }, r); }
    else if (k === 'odbierz') { el('path', { d: 'M-16 0 L12 0 M4 -9 L13 0 L4 9 M-18 -13 L-18 13', ...s }, r); }
    else { el('path', { d: 'M12 -8 A14 14 0 1 0 14 4 M12 -16 L12 -8 L4 -8', ...s }, r); }
  }

  // ================= pasek: przełącznik i komunikaty =================
  wneka(PASEK, 6);
  el('rect', { x: PASEK.x0, y: PASEK.y0, width: PASEK.x1 - PASEK.x0, height: PASEK.y1 - PASEK.y0, rx: 6, fill: '#060c10' });
  const przel = { x: PASEK.x0 + 14, y: PASEK.y0 + 16, w: 170, h: 66 };
  el('rect', { x: przel.x, y: przel.y, width: przel.w, height: przel.h, rx: 7, fill: '#0c1820', stroke: '#24404f', 'stroke-width': 1.5 });
  el('rect', { x: przel.x + 12, y: przel.y + 21, width: 30, height: 26, rx: 5, fill: '#1a2a33', stroke: '#33505f' });
  const przelLampa = el('rect', { x: przel.x + 15, y: przel.y + 24, width: 24, height: 20, rx: 4, fill: K.bursztyn, opacity: 0 });
  const przelBlask = el('rect', { x: przel.x + 11, y: przel.y + 20, width: 32, height: 28, rx: 6, fill: K.bursztyn, opacity: 0, filter: `url(#${p}poswiata)` });
  txt(svg, przel.x + 52, przel.y + 41, 'Ostrzeganie', { 'font-family': NAPIS, 'font-size': 20, 'font-weight': 600, fill: '#d8e8ef', 'pointer-events': 'none' });
  const przelTraf = trafienie(svg, przel.x, przel.y, przel.w, przel.h, 'Ostrzeganie: uszkodzenia poniżej 50% i paliwo poniżej rezerwy zapalają czerwoną diodę');
  const komunikatG = g(svg);

  // ================= alarm =================
  wneka(ALARM, 8);
  el('rect', { x: ALARM.x0, y: ALARM.y0, width: ALARM.x1 - ALARM.x0, height: ALARM.y1 - ALARM.y0, rx: 8, fill: '#070b0e' });
  napis(svg, (ALARM.x0 + ALARM.x1) / 2, ALARM.y0 + 33, 'ALARM OKRĘTU', 21, { fill: '#e8d2b8' });
  const POZIOMY = [{ k: '', nazwa: 'Brak', twarz: 'twarz' }, { k: 'zolty', nazwa: 'Żółty', twarz: 'twarzZ' }, { k: 'czerwony', nazwa: 'Czerwony', twarz: 'twarzC' }];
  const alarmy = POZIOMY.map((a, i) => {
    const [x0, x1] = ALARM.okna[i], y0 = ALARM.oy0, w = x1 - x0, h = ALARM.oy1 - ALARM.oy0;
    const r = g(svg);
    el('rect', { x: x0, y: y0, width: w, height: h, rx: 8, fill: `url(#${p}${a.twarz})`, stroke: '#2c3337', 'stroke-width': 2 }, r);
    const swiatlo = el('rect', { x: x0 + 3, y: y0 + 3, width: w - 6, height: h - 6, rx: 6, fill: 'none', stroke: a.k === 'czerwony' ? K.czerwony : a.k ? K.zolty : K.jasny, 'stroke-width': 3.5, opacity: 0, filter: `url(#${p}poswiata)` }, r);
    const lampa = el('circle', { cx: x0 + w / 2, cy: y0 + 30, r: 14, fill: a.k === 'czerwony' ? '#5a1510' : a.k ? '#5a4410' : '#203440' }, r);
    napis(r, x0 + w / 2, y0 + 72, a.nazwa, 18);
    const traf = trafienie(svg, x0, y0, w, h, a.k ? `Ogłoś ${a.nazwa.toLowerCase()} alarm okrętu` : 'Odwołaj alarm okrętu');
    return { ...a, swiatlo, lampa, traf };
  });
  const alarmOpis = g(svg);

  // ramka z obrazka (jeśli jest): nad treścią, pod diodami; przezroczysta dla kliknięć
  const ramkaObraz = el('image', { x: 0, y: 0, width: W, height: H, 'pointer-events': 'none', visibility: 'hidden' });
  const oprawki = g(svg);
  svg.appendChild(tytulSzczeliny); // nad ramką z obrazka
  (async () => {
    for (const url of RAMKI_MASZYNOWNIA) {
      try {
        ramkaObraz.setAttribute('href', await ramkaBezSzachownicy(url, W, H));
        ramkaObraz.setAttribute('visibility', 'visible');
        tytul.setAttribute('visibility', 'hidden');
        tytulSzczeliny.setAttribute('visibility', 'visible');
        return;
      } catch { /* następny format albo ramka rysowana */ }
    }
  })();
  // diody na ramce
  for (const [x, y] of Object.values(LED)) el('circle', { cx: x, cy: y, r: 6, fill: '#1a1f22', stroke: '#3a4246', 'stroke-width': 1.5 }, oprawki);
  const ledZ = el('circle', { cx: LED.zielona[0], cy: LED.zielona[1], r: 12, fill: `url(#${p}ledZ)`, opacity: 0, 'pointer-events': 'none' });
  const ledC = el('circle', { cx: LED.czerwona[0], cy: LED.czerwona[1], r: 12, fill: `url(#${p}ledC)`, opacity: 0, 'pointer-events': 'none' });

  // ================= stan =================
  let nastawy = NASTAWY_DOMYSLNE();
  let m = null, teraz0 = 0, odebrano = 0;
  let komunikat = '', komunikatBlad = false, komunikatDo = 0;
  let zajety = false, diagnostykaDo = 0, katStrefy = 0, katRezerwy = 0;
  let zywy = true;
  const teraz = () => teraz0 + (Date.now() - odebrano) / 1000;
  const sterowanie = () => !!m?.sterowanie;
  const wartosc = (k) => (k === 'komputer' ? (m?.komputer ? (m.komputer.stan === 'sprawny' ? 100 : m.komputer.stan === 'zhakowany' ? 60 : 0) : null) : m?.podzespoly?.[k]?.wartosc ?? null);
  const procentPaliwa = () => (m?.paliwo?.maks ? (m.paliwo.stan / m.paliwo.maks) * 100 : null);
  const ostrzezenia = () => {
    if (!m) return [];
    const w = [];
    for (const s of STREFY) { const v = wartosc(s.k); if (v != null && v < 50) w.push(`${s.nazwa}: ${v}%`); }
    const pp = procentPaliwa();
    if (pp != null && pp < nastawy.rezerwa) w.push(`Paliwo poniżej rezerwy (${liczba(pp, 0)}% < ${nastawy.rezerwa}%)`);
    return w;
  };
  const pokaz = (s, czyBlad = false) => { komunikat = s || ''; komunikatBlad = czyBlad; komunikatDo = Date.now() + 10000; rysujPasek(); };

  async function dzialaj(op, dane = {}) {
    if (!opcje.akcja) { pokaz('Konsola nie ma połączenia z maszynownią.', true); return null; }
    if (zajety) return null;
    zajety = true; rysujPrzyciski();
    try {
      const r = await opcje.akcja(op, dane);
      if (zywy) pokaz(r?.komunikat || '');
      return r;
    } catch (e) {
      if (zywy) pokaz(e?.message || 'Maszynownia odrzuciła polecenie.', true);
      return null;
    } finally { zajety = false; if (zywy) rysuj(); }
  }
  function ustawNastawy(n) { nastawy = poprawNastawy({ ...nastawy, ...n }); opcje.zmiana?.(nastawy); rysuj(); }
  function wybierz(k) { ustawNastawy({ strefa: k }); }
  function obrocStrefe(kier) {
    const i = STREFY.findIndex((s) => s.k === nastawy.strefa);
    katStrefy += kier * 36;
    wybierz(STREFY[(i + kier + STREFY.length) % STREFY.length].k);
  }
  function obrocRezerwe(kier) {
    const r = ogr(nastawy.rezerwa + kier * 5, 0, 50);
    if (r === nastawy.rezerwa) return;
    katRezerwy += kier * 24;
    ustawNastawy({ rezerwa: r });
  }
  function naPrzycisk(a) {
    a.blysk.animate?.([{ opacity: 0.35 }, { opacity: 0 }], { duration: 320 });
    if (a.k === 'diagnostyka') {
      diagnostykaDo = Date.now() + 2600;
      skanLinia.animate?.([{ opacity: 0.8, transform: 'translateX(0px)' }, { opacity: 0.8, transform: 'translateX(330px)' }, { opacity: 0, transform: 'translateX(340px)' }], { duration: 2400 });
      pokaz('Diagnostyka: przegląd wszystkich stref.');
      rysuj();
    } else if (a.k === 'napraw') {
      if (nastawy.strefa === 'komputer') { pokaz('Komputera nawigacyjnego nie naprawisz polowo.', true); return; }
      dzialaj('napraw', { podzespol: nastawy.strefa });
    } else if (a.k === 'stocznia') {
      if (!sterowanie()) { pokaz('O stoczni decyduje właściciel statku albo jego kapitan.', true); return; }
      dzialaj('stocznia');
    } else if (a.k === 'odbierz') {
      if (!sterowanie()) { pokaz('Z doku odbiera właściciel statku albo jego kapitan.', true); return; }
      dzialaj('odbierz');
    } else { opcje.odswiez?.(); pokaz('Odczyt czujników maszynowni.'); }
  }
  function naAlarm(a) {
    if (!sterowanie()) { pokaz('Alarm ogłasza właściciel statku albo jego kapitan.', true); return; }
    if ((m?.alarm?.poziom || '') === a.k) { pokaz(a.k ? 'Ten alarm już trwa.' : 'Alarmu nie ma.'); return; }
    dzialaj('alarm', { poziom: a.k, powod: a.k ? (ostrzezenia()[0] ? `Maszynownia: ${ostrzezenia()[0]}.` : 'Ogłoszony z maszynowni.') : '' });
  }

  // ---------- rysowanie ----------
  function rysujPrzekroj() {
    wyczysc(ikonyStref); wyczysc(wskaznik); wyczysc(trafStref);
    for (const s of STREFY) {
      const v = wartosc(s.k), kol = kolorSprawnosci(v), e = ksztalty[s.k];
      const wybrana = s.k === nastawy.strefa;
      e.setAttribute('stroke', kol);
      if (s.k !== 'oslony' && s.k !== 'kadlub') e.setAttribute('fill', v == null ? 'rgba(63,143,176,.12)' : v >= 80 ? 'rgba(109,255,160,.14)' : v >= 50 ? 'rgba(255,179,71,.18)' : 'rgba(255,91,79,.22)');
      e.setAttribute('stroke-width', wybrana ? 4.5 : 2.5);
      e.style.filter = wybrana ? 'drop-shadow(0 0 6px rgba(255,210,122,.8))' : '';
    }
    // podpisy stref poza sylwetką, z odnośnikiem do strefy: [x, y, kotwica, punkt strefy]
    const pod = { oslony: [EKRAN.x0 + 16, 112, 'start', P(-0.95, -0.85)], reaktor: [EKRAN.x0 + 16, 372, 'start', P(-0.47, 0.15)],
      hipernaped: [EKRAN.x0 + 16, 236, 'start', P(-0.86, 0)], komputer: [762, 112, 'end', P(0.32, -0.1)], kadlub: [762, 372, 'end', P(0.6, 0.45)] };
    for (const s of STREFY) {
      const v = wartosc(s.k), kol = kolorSprawnosci(v);
      const [x, y, kot, [px, py]] = pod[s.k];
      const t = txt(ikonyStref, x, y, `${s.nazwa} ${v == null ? '—' : `${v}%`}`, { 'text-anchor': kot, 'font-size': 14, fill: kol, 'pointer-events': 'none' });
      const w = t.getComputedTextLength?.() || 100, xk = kot === 'start' ? x + w + 4 : x - w - 4;
      el('path', { d: `M${xk} ${y - 5} L${px} ${py}`, stroke: kol, 'stroke-width': 1, 'stroke-dasharray': '2 3', opacity: 0.7, fill: 'none', 'pointer-events': 'none' }, ikonyStref);
      el('circle', { cx: px, cy: py, r: 2.5, fill: kol, 'pointer-events': 'none' }, ikonyStref);
    }
    // trafienia (od największych, żeby mniejsze były na wierzchu)
    const tr = (e, k) => { const c = e.cloneNode(); c.setAttribute('fill', k === 'oslony' ? 'none' : 'transparent'); c.setAttribute('stroke', 'transparent'); c.setAttribute('stroke-width', k === 'oslony' ? 16 : 4); c.style.cursor = 'pointer'; c.style.pointerEvents = k === 'oslony' ? 'stroke' : 'all'; c.style.filter = ''; trafStref.appendChild(c); el('title', {}, c, `Strefa: ${STREFY.find((s) => s.k === k).nazwa}`); c.addEventListener('click', () => wybierz(k)); };
    for (const k of ['oslony', 'kadlub', 'hipernaped', 'reaktor', 'komputer']) tr(ksztalty[k], k);
  }

  function rysujListe() {
    wyczysc(lista);
    txt(lista, 786, EKRAN.y0 + 28, 'PODZESPOŁY', { 'font-size': 17, fill: K.biel, 'letter-spacing': 2 });
    STREFY.forEach((s, i) => {
      const y = EKRAN.y0 + 56 + i * 42, v = wartosc(s.k), kol = kolorSprawnosci(v);
      const wybrana = s.k === nastawy.strefa;
      if (wybrana) el('rect', { x: 778, y: y - 19, width: 222, height: 40, rx: 5, fill: '#12374a', stroke: K.przyg }, lista);
      txt(lista, 788, y, s.nazwa, { 'font-size': 16, fill: wybrana ? K.zolty : K.biel });
      txt(lista, 994, y, s.k === 'komputer' ? (m?.komputer ? `kl. ${m.komputer.klasa} · ${m.komputer.stan}` : '—') : v == null ? '—' : `${v}%`, { 'text-anchor': 'end', 'font-size': 15, fill: kol });
      el('rect', { x: 788, y: y + 8, width: 206, height: 7, rx: 3, fill: '#0b2230' }, lista);
      if (v != null) el('rect', { x: 788, y: y + 8, width: 206 * ogr(v / 100, 0, 1), height: 7, rx: 3, fill: kol }, lista);
      if (s.k !== 'komputer' && m?.polowa) el('line', { x1: 788 + 206 * (m.polowa.maks / 100), y1: y + 5, x2: 788 + 206 * (m.polowa.maks / 100), y2: y + 18, stroke: K.bursztyn, 'stroke-width': 1.5 }, lista);
    });
    const n = m?.naped;
    if (!n) return;
    const wiersze = [
      ['moc reaktora', `${liczba(n.moc_reaktora, 0)} · pulpit ${liczba(n.moc_pulpitu * 100, 0)}%`],
      ['hipernapęd', `kl. ${liczba(n.klasa_hipernapedu, 2)} · moc ${liczba(n.moc_hipernapedu, 0)}`],
      ['podświetlna', n.podswietlna_kms != null ? `${liczba(n.podswietlna_kms, 0)} km/s` : '—'],
      ['obrót', n.obrot != null ? `${liczba(n.obrot, 0)}°/min` : '—'],
      ['jakość podzesp.', n.jakosc != null ? `${'●'.repeat(n.jakosc)}${'○'.repeat(Math.max(0, 5 - n.jakosc))}` : '—'],
    ];
    wiersze.forEach(([a, b], i) => {
      const y = 312 + i * 17;
      txt(lista, 788, y, a, { 'font-size': 13, fill: K.przyg });
      txt(lista, 994, y, b, { 'text-anchor': 'end', 'font-size': 13, fill: K.jasny });
    });
  }

  function rysujKarte() {
    wyczysc(karta);
    const x = EKRAN.x0 + 16, y0 = 404;
    el('line', { x1: EKRAN.x0 + 12, y1: y0 - 12, x2: EKRAN.x1 - 12, y2: y0 - 12, stroke: K.linia }, karta);
    if (!m) { txt(karta, x, y0 + 20, 'Brak odczytu maszynowni.', { fill: K.przyg }); return; }
    if (Date.now() < diagnostykaDo + 15000) {
      // karta diagnostyki: wszystkie strefy w dwóch kolumnach
      txt(karta, x, y0 + 8, 'DIAGNOSTYKA', { 'font-size': 16, fill: K.zolty, 'letter-spacing': 2 });
      STREFY.forEach((s, i) => {
        const v = wartosc(s.k), cx = x + (i % 3) * 245, cy = y0 + 34 + Math.floor(i / 3) * 24;
        txt(karta, cx, cy, `${s.nazwa}: ${s.k === 'komputer' ? m.komputer?.stan ?? '—' : v == null ? '—' : `${v}%`}${v != null && v < 100 && s.k !== 'komputer' ? (v < m.polowa.maks ? ' · polowo' : ' · stocznia') : ''}`, { 'font-size': 15, fill: kolorSprawnosci(v) });
      });
      const w = ostrzezenia();
      txt(karta, x, y0 + 84, w.length ? `UWAGA: ${skr(w.join(' · '), 80)}` : 'Bez krytycznych usterek.', { 'font-size': 15, fill: w.length ? K.czerwony : K.zielony });
      return;
    }
    const s = STREFY.find((q) => q.k === nastawy.strefa), v = wartosc(s.k);
    txt(karta, x, y0 + 8, `${s.nazwa.toUpperCase()} · ${s.k === 'komputer' ? (m.komputer?.stan ?? '—') : v == null ? '—' : `${v}%`}`, { 'font-size': 19, fill: kolorSprawnosci(v), 'letter-spacing': 1 });
    zawin(OPIS_STREFY[s.k], 80).slice(0, 2).forEach((l, i) => txt(karta, x, y0 + 34 + i * 22, l, { 'font-size': 15, fill: K.jasny }));
    let rada;
    if (s.k === 'komputer') rada = m.komputer?.stan === 'sprawny' ? 'Komputer sprawny.' : 'Komputer wymaga technika albo MG — naprawa polowa go nie obejmuje.';
    else if (v == null) rada = 'Brak czujnika tej strefy.';
    else if (v >= 100) rada = 'Sprawna.';
    else if (v < m.polowa.maks) rada = `Naprawa polowa możliwa do ${m.polowa.maks}% (szansa ${m.polowa.szansa}%); powyżej — stocznia.`;
    else rada = `Powyżej ${m.polowa.maks}% naprawia tylko stocznia.`;
    txt(karta, x, y0 + 84, rada, { 'font-size': 15, fill: K.bursztyn });
  }

  function rysujPaliwo() {
    wyczysc(paliwoG);
    const x = PALIWO.x0 + 16;
    txt(paliwoG, x, PALIWO.y0 + 30, 'PALIWO', { 'font-family': NAPIS, 'font-size': 22, 'font-weight': 600, fill: K.biel, 'letter-spacing': 1 });
    if (!m?.paliwo) return;
    const pa = m.paliwo, pp = procentPaliwa();
    // zbiornik
    const zx = PALIWO.x0 + 22, zy = PALIWO.y0 + 46, zw = 52, zh = 160;
    el('rect', { x: zx, y: zy, width: zw, height: zh, rx: 8, fill: '#06141c', stroke: K.linia, 'stroke-width': 2 }, paliwoG);
    const f = ogr((pp ?? 0) / 100, 0, 1);
    el('rect', { x: zx + 4, y: zy + 4 + (zh - 8) * (1 - f), width: zw - 8, height: (zh - 8) * f, rx: 5, fill: pp < nastawy.rezerwa ? K.czerwony : `url(#${p}zbiornik)` }, paliwoG);
    const ry = zy + 4 + (zh - 8) * (1 - nastawy.rezerwa / 100);
    el('line', { x1: zx - 6, y1: ry, x2: zx + zw + 6, y2: ry, stroke: K.bursztyn, 'stroke-width': 2.5 }, paliwoG);
    txt(paliwoG, zx + zw + 8, ry + 5, `${nastawy.rezerwa}%`, { 'font-size': 13, fill: K.bursztyn });
    const tx = PALIWO.x0 + 120;
    txt(paliwoG, PALIWO.x1 - 16, PALIWO.y0 + 30, `${liczba(pp, 1)}%`, { 'text-anchor': 'end', 'font-size': 22, fill: pp < nastawy.rezerwa ? K.czerwony : K.zielony });
    const wiersze = [
      [`${liczba(pa.stan, 0)} / ${liczba(pa.maks, 0)}`, K.biel],
      [`zużycie ${liczba(pa.na_pc, 4)} na pc`, K.jasny],
      [`zasięg ${liczba(pa.zasieg_pc, 1)} pc`, K.jasny],
      [`do rezerwy ${liczba(pa.do_rezerwy_pc, 1)} pc`, pa.do_rezerwy_pc > 0 ? K.jasny : K.czerwony],
      [m.statek?.ladowisko ? 'Lądowisko: tankuje obsługa naziemna.' : 'Tankowanie: na lądowisku', K.przyg],
      [m.statek?.ladowisko ? '' : '(obsługa naziemna).', K.przyg],
    ];
    wiersze.forEach(([s, kol], i) => s && txt(paliwoG, tx, PALIWO.y0 + 68 + i * 27, skr(s, 27), { 'font-size': 15, fill: kol }));
  }

  function rysujNaprawy() {
    wyczysc(naprawyG);
    const x = NAPRAWY.x0 + 16;
    txt(naprawyG, x, NAPRAWY.y0 + 30, 'NAPRAWY', { 'font-family': NAPIS, 'font-size': 22, 'font-weight': 600, fill: K.biel, 'letter-spacing': 1 });
    if (!m?.polowa) return;
    const t = teraz(), pol = m.polowa;
    txt(naprawyG, NAPRAWY.x1 - 16, NAPRAWY.y0 + 30, `Mechanika ${pol.mechanika}`, { 'text-anchor': 'end', 'font-size': 15, fill: K.przyg });
    el('line', { x1: NAPRAWY.x0 + 12, y1: NAPRAWY.y0 + 42, x2: NAPRAWY.x1 - 12, y2: NAPRAWY.y0 + 42, stroke: K.linia }, naprawyG);
    const wiersze = [];
    wiersze.push([`Polowa: szansa ${pol.szansa}%, do ${pol.maks}%`, K.jasny]);
    wiersze.push([pol.nastepna && pol.nastepna > t ? `kolejna próba za ${trwanie(pol.nastepna - t)}` : 'gotowa — wybierz strefę', pol.nastepna && pol.nastepna > t ? K.bursztyn : K.zielony]);
    const st = m.stocznia;
    if (!st) wiersze.push(['Stocznia: niedostępna.', K.przyg]);
    else if (st.kolejka) {
      wiersze.push([`W doku: ${st.kolejka.stocznia}`, K.zolty]);
      for (const n of st.kolejka.naprawy.slice(0, 2)) wiersze.push([`${n.nazwa} ${n.od_wartosci}% · ${n.stan === 'w_toku' ? 'praca' : 'kolejka'} → ${data(n.koniec).slice(9)}`, K.jasny]);
      wiersze.push([`koniec ok. ${data(st.kolejka.koniec)}`, K.zolty]);
    } else if (st.powod) zawin(`Stocznia: ${st.powod}`, 34).slice(0, 3).forEach((l) => wiersze.push([l, K.przyg]));
    else wiersze.push([`Stocznia gotowa: ${Object.keys(st.uszkodzenia || {}).length} podzesp. do naprawy`, K.zielony]);
    wiersze.slice(0, 6).forEach(([s, kol], i) => txt(naprawyG, x, NAPRAWY.y0 + 66 + i * 23, skr(s, 37), { 'font-size': 15, fill: kol }));
  }

  function rysujPasek() {
    wyczysc(komunikatG);
    przelLampa.setAttribute('opacity', nastawy.ostrzegaj ? 1 : 0);
    przelBlask.setAttribute('opacity', nastawy.ostrzegaj ? 0.6 : 0);
    if (Date.now() > komunikatDo) komunikat = '';
    const x = przel.x + przel.w + 18, y0 = PASEK.y0, w = ostrzezenia();
    if (komunikat) zawin(komunikat, 54).slice(0, 3).forEach((l, i) => txt(komunikatG, x, y0 + 26 + i * 24, l, { 'font-size': 17, fill: komunikatBlad ? K.czerwony : K.bursztyn }));
    else if (!m) txt(komunikatG, x, y0 + 55, 'Czekam na odczyt maszynowni…', { 'font-size': 17, fill: K.przyg });
    else if (nastawy.ostrzegaj && w.length) w.slice(0, 3).forEach((l, i) => txt(komunikatG, x, y0 + 26 + i * 24, `▲ ${skr(l, 50)}`, { 'font-size': 17, fill: K.czerwony }));
    else txt(komunikatG, x, y0 + 55, sterowanie() ? 'Wszystkie układy w normie.' : 'Podgląd: decyzje podejmuje właściciel albo kapitan.', { 'font-size': 17, fill: sterowanie() ? K.zielony : K.bursztyn });
    // pod pokrętłami
    wyczysc(podPokretlami);
    const s = STREFY.find((q) => q.k === nastawy.strefa);
    txt(podPokretlami, POD_POKRETLAMI.x0 + 12, POD_POKRETLAMI.y0 + 27, `STREFA: ${s.nazwa}`, { 'font-size': 15, fill: K.zolty });
    txt(podPokretlami, POD_POKRETLAMI.x0 + 12, POD_POKRETLAMI.y0 + 52, `REZERWA: ${nastawy.rezerwa}%`, { 'font-size': 15, fill: K.bursztyn });
  }

  function rysujStrefy() {
    strefy.forEach((s) => {
      const v = wartosc(s.k), wybrana = s.k === nastawy.strefa;
      s.swiatlo.setAttribute('opacity', wybrana ? 0.95 : 0);
      s.n.setAttribute('fill', wybrana ? '#fff1dc' : '#bfa98e');
      s.lampka.setAttribute('fill', kolorSprawnosci(v));
      s.wart.textContent = s.k === 'komputer' ? (m?.komputer?.stan ?? s.pod) : v == null ? s.pod : `${v}% · ${s.pod}`;
    });
    pokretla[0].wskaz.setAttribute('transform', `rotate(${katStrefy} ${pokretla[0].cx} ${pokretla[0].cy})`);
    pokretla[1].wskaz.setAttribute('transform', `rotate(${-120 + nastawy.rezerwa * 4.8} ${pokretla[1].cx} ${pokretla[1].cy})`);
    void katRezerwy;
  }
  function rysujPrzyciski() {
    const ster = sterowanie();
    const v = wartosc(nastawy.strefa);
    const t = teraz();
    przyciski.forEach((a) => {
      let mozna = !zajety && !!m;
      if (a.k === 'napraw') mozna &&= nastawy.strefa !== 'komputer' && v != null && v < (m?.polowa?.maks ?? 80) && !(m?.polowa?.nastepna > t);
      if (a.k === 'stocznia') mozna &&= ster && !!m?.stocznia && !m.stocznia.kolejka && !m.stocznia.powod;
      if (a.k === 'odbierz') mozna &&= ster && !!m?.stocznia?.kolejka;
      a.swiatlo.setAttribute('opacity', mozna ? 0.8 : 0);
      a.n.setAttribute('fill', mozna ? '#fff1dc' : '#7d6f60');
      a.ikona.setAttribute('opacity', mozna ? 1 : 0.4);
    });
  }
  function rysujAlarm() {
    const poziom = m?.alarm?.poziom || '';
    const migaj = 0.55 + 0.45 * Math.sin(Date.now() / 220);
    alarmy.forEach((a) => {
      const akt = a.k === poziom;
      a.swiatlo.setAttribute('opacity', akt ? (a.k === 'czerwony' ? migaj : 0.95) : 0);
      a.lampa.setAttribute('fill', akt ? (a.k === 'czerwony' ? K.czerwony : a.k ? K.zolty : K.jasny) : a.k === 'czerwony' ? '#5a1510' : a.k ? '#5a4410' : '#203440');
      a.lampa.setAttribute('opacity', akt && a.k === 'czerwony' ? 0.6 + 0.4 * migaj : 1);
    });
    wyczysc(alarmOpis);
    const x = ALARM.x0 + 16;
    if (m?.alarm) {
      txt(alarmOpis, x, ALARM.oy1 + 30, skr(m.alarm.powod, 36), { 'font-size': 15, fill: m.alarm.poziom === 'czerwony' ? K.czerwony : K.zolty });
      txt(alarmOpis, x, ALARM.oy1 + 54, `od ${data(m.alarm.od)} · ${skr(m.alarm.kto, 14)}`, { 'font-size': 14, fill: K.przyg });
    } else txt(alarmOpis, x, ALARM.oy1 + 42, m ? 'Bez alarmu.' : '—', { 'font-size': 15, fill: K.przyg });
  }
  function rysujDiody() {
    const w = ostrzezenia();
    const zielona = !!m && STREFY.every((s) => (wartosc(s.k) ?? 100) >= 80) && (procentPaliwa() ?? 100) >= nastawy.rezerwa;
    const czerwona = (nastawy.ostrzegaj && w.length > 0) || m?.alarm?.poziom === 'czerwony';
    ledZ.setAttribute('opacity', zielona ? 0.95 : 0.1);
    ledC.setAttribute('opacity', czerwona ? 0.6 + 0.35 * Math.sin(Date.now() / 200) : 0.08);
  }
  function rysuj() { rysujPrzekroj(); rysujListe(); rysujKarte(); rysujPaliwo(); rysujNaprawy(); rysujPasek(); rysujStrefy(); rysujPrzyciski(); rysujAlarm(); rysujDiody(); }

  // ---------- zdarzenia ----------
  strefy.forEach((s) => s.traf.addEventListener('click', () => wybierz(s.k)));
  przyciski.forEach((a) => a.traf.addEventListener('click', () => naPrzycisk(a)));
  alarmy.forEach((a) => a.traf.addEventListener('click', () => naAlarm(a)));
  przelTraf.addEventListener('click', () => ustawNastawy({ ostrzegaj: !nastawy.ostrzegaj }));
  const [pS, pR] = pokretla;
  pS.traf.addEventListener('click', () => obrocStrefe(1));
  pS.traf.addEventListener('contextmenu', (e) => { e.preventDefault(); obrocStrefe(-1); });
  pS.traf.addEventListener('wheel', (e) => { e.preventDefault(); obrocStrefe(e.deltaY > 0 ? 1 : -1); }, { passive: false });
  pR.traf.addEventListener('click', () => obrocRezerwe(1));
  pR.traf.addEventListener('contextmenu', (e) => { e.preventDefault(); obrocRezerwe(-1); });
  pR.traf.addEventListener('wheel', (e) => { e.preventDefault(); obrocRezerwe(e.deltaY > 0 ? -1 : 1); }, { passive: false });

  const zegar = setInterval(() => { if (zywy) { rysujAlarm(); rysujDiody(); rysujPasek(); if (diagnostykaDo) rysujKarte(); } }, 300);

  function ustaw(d = {}) {
    m = d.dane && d.dane.statek && !d.dane.odmowa ? d.dane : null;
    if (d.dane?.odmowa) { komunikat = d.dane.odmowa; komunikatBlad = true; komunikatDo = Date.now() + 60000; }
    if (d.nastawy) nastawy = poprawNastawy(d.nastawy);
    else if (m?.nastawy) nastawy = poprawNastawy(m.nastawy);
    teraz0 = d.teraz ?? m?.teraz ?? Date.now() / 1000;
    odebrano = Date.now();
    rysuj();
  }
  rysuj();
  return { ustaw, zatrzymaj: () => { zywy = false; clearInterval(zegar); }, nastawy: () => nastawy };
}
