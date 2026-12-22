// Wolne stanowisko kokpitu: pusta wnęka po panelu z kablami i wtyczkami, gotowa do podłączenia panelu gracza.
// Grafika: assets/wnetrza/wneka-panel.webp (1377×768, ramka w 36–1343 × 32–737; czarne tło przycięte viewBoxem),
// na niej mrugające diody i napis na górnej tabliczce. Bez pliku — wnęka rysowana w SVG (układ 1440×820, kable
// kołyszą się lekko). Bez danych z serwera.

const NS = 'http://www.w3.org/2000/svg';
let licznik = 0;
const W = 1440, H = 820;
const WNEKA = { x0: 120, y0: 96, x1: 1320, y1: 690 };
const MONO = 'Consolas, "Lucida Console", monospace';
const NAPIS = 'Bahnschrift, "DIN Alternate", "Arial Narrow", "Roboto Condensed", sans-serif';
// Kable: x gniazda na listwie, długość zwisu, wychylenie końca, kolor izolacji, rodzaj wtyczki, opis.
const KABLE = [
  { x: 250, dl: 300, dx: -40, kolor: '#b3261e', wtyk: 'zas', opis: 'Zasilanie główne panelu (odłączone)' },
  { x: 380, dl: 420, dx: 30, kolor: '#d9a12c', wtyk: 'zas', opis: 'Zasilanie pomocnicze' },
  { x: 520, dl: 220, dx: 60, kolor: '#2f6fb3', wtyk: 'dane', opis: 'Magistrala danych komputera pokładowego' },
  { x: 640, dl: 360, dx: -20, kolor: '#5b6268', wtyk: 'dane', opis: 'Magistrala danych (zapasowa)' },
  { x: 780, dl: 470, dx: 45, kolor: '#2f8f5a', wtyk: 'czuj', opis: 'Czujniki statku' },
  { x: 900, dl: 260, dx: -55, kolor: '#7a3fb3', wtyk: 'czuj', opis: 'Łącze z pozostałymi stanowiskami' },
  { x: 1040, dl: 390, dx: 25, kolor: '#b3261e', wtyk: 'zas', opis: 'Zasilanie główne (druga gałąź)' },
  { x: 1170, dl: 300, dx: -30, kolor: '#c9c2b0', wtyk: 'uziem', opis: 'Uziemienie ramy' },
];

export const OBRAZ_WNEKI = new URL('../../assets/wnetrza/wneka-panel.webp', import.meta.url).href;
const KADR = { x: 34, y: 30, w: 1312, h: 710 };

export function utworzWneke(svg, nr = 7) {
  const el = (tag, at = {}, rodzic = svg, tekst) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (tekst != null) e.textContent = tekst; rodzic.appendChild(e); return e; };
  svg.setAttribute('viewBox', `${KADR.x} ${KADR.y} ${KADR.w} ${KADR.h}`);
  const obraz = el('image', { href: OBRAZ_WNEKI, x: 0, y: 0, width: 1377, height: 768 });
  el('title', {}, obraz, `Stanowisko ${nr}: wolne gniazdo — kable i wtyczki czekają na panel operatora`);
  // diody zasilania gniazda (zielone na bocznych listwach) i napis na górnej tabliczce
  for (const [x, y, d] of [[69, 404, '2.4s'], [1311, 380, '3.1s']]) {
    const l = el('circle', { cx: x, cy: y, r: 9, fill: '#5dff6a', opacity: 0.5, 'pointer-events': 'none', style: 'mix-blend-mode:screen;filter:blur(2px)' });
    el('animate', { attributeName: 'opacity', values: '0.7;0.1;0.7', dur: d, repeatCount: 'indefinite' }, l);
  }
  el('text', { x: 689, y: 82, 'text-anchor': 'middle', 'font-family': MONO, 'font-size': 13, 'letter-spacing': 2, fill: '#8d969b', 'pointer-events': 'none' }, svg, `GNIAZDO ${nr}`);
  obraz.addEventListener('error', () => { while (svg.firstChild) svg.firstChild.remove(); rysujWneke(svg, nr); });
  return { ustaw() {}, zatrzymaj() {} };
}

function rysujWneke(svg, nr) {
  const p = `wn${++licznik}-`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const el = (tag, at = {}, rodzic = svg, tekst) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (tekst != null) e.textContent = tekst; rodzic.appendChild(e); return e; };
  const g = (rodzic, at = {}) => el('g', at, rodzic);
  el('defs').innerHTML = `
    <linearGradient id="${p}metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a4146"/><stop offset=".1" stop-color="#2a3034"/><stop offset=".85" stop-color="#1c2124"/><stop offset="1" stop-color="#0c0e10"/></linearGradient>
    <radialGradient id="${p}wneka" cx="50%" cy="35%" r="75%"><stop offset="0" stop-color="#14181b"/><stop offset=".7" stop-color="#080a0c"/><stop offset="1" stop-color="#020303"/></radialGradient>
    <linearGradient id="${p}szyna" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4a5257"/><stop offset=".5" stop-color="#6b747a"/><stop offset="1" stop-color="#30363a"/></linearGradient>
    <linearGradient id="${p}wtyk" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2a2f33"/><stop offset=".45" stop-color="#5d666c"/><stop offset="1" stop-color="#1b1f22"/></linearGradient>
    <pattern id="${p}pasy" width="20" height="20" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="20" height="20" fill="#1d1a12"/><rect width="10" height="20" fill="#d9a12c"/></pattern>
    <pattern id="${p}otwory" width="40" height="40" patternUnits="userSpaceOnUse"><circle cx="20" cy="20" r="3" fill="#030404" stroke="#1b2023" stroke-width="1"/></pattern>
    <filter id="${p}cien" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6"/></filter>`;

  // płyta i nity
  el('rect', { x: 6, y: 6, width: W - 12, height: H - 12, rx: 26, fill: `url(#${p}metal)`, stroke: '#4a5257', 'stroke-width': 3 });
  el('rect', { x: 16, y: 16, width: W - 32, height: H - 32, rx: 20, fill: 'none', stroke: '#0a0c0d', 'stroke-width': 2 });
  for (const [x, y] of [[30, 30], [W - 30, 30], [30, H - 30], [W - 30, H - 30], [W / 2, 28], [W / 2, H - 28], [30, H / 2], [W - 30, H / 2]]) {
    el('circle', { cx: x, cy: y, r: 7, fill: '#5a6369', stroke: '#15191b', 'stroke-width': 1.5 });
    el('line', { x1: x - 4, y1: y - 1, x2: x + 4, y2: y + 1, stroke: '#1a1f22', 'stroke-width': 2 });
  }
  // wnęka: ciemna komora z otworami montażowymi w tylnej ścianie
  el('rect', { x: WNEKA.x0 - 10, y: WNEKA.y0 - 10, width: WNEKA.x1 - WNEKA.x0 + 20, height: WNEKA.y1 - WNEKA.y0 + 20, rx: 24, fill: '#050607', stroke: '#596167', 'stroke-width': 3 });
  el('rect', { x: WNEKA.x0, y: WNEKA.y0, width: WNEKA.x1 - WNEKA.x0, height: WNEKA.y1 - WNEKA.y0, rx: 16, fill: `url(#${p}wneka)` });
  el('rect', { x: WNEKA.x0 + 70, y: WNEKA.y0 + 70, width: WNEKA.x1 - WNEKA.x0 - 140, height: WNEKA.y1 - WNEKA.y0 - 100, fill: `url(#${p}otwory)`, opacity: 0.8 });
  el('rect', { x: WNEKA.x0, y: WNEKA.y0, width: WNEKA.x1 - WNEKA.x0, height: 40, rx: 16, fill: '#000', opacity: 0.45, filter: `url(#${p}cien)` });
  // napis szablonowy na tylnej ścianie
  el('text', { x: W / 2, y: 430, 'text-anchor': 'middle', 'font-family': NAPIS, 'font-weight': 600, 'font-size': 46, 'letter-spacing': 12, fill: '#1d2326' }, svg, 'MIEJSCE NA PANEL');
  el('text', { x: W / 2, y: 476, 'text-anchor': 'middle', 'font-family': MONO, 'font-size': 20, 'letter-spacing': 6, fill: '#192023' }, svg, `STANOWISKO ${nr} · DO MONTAŻU`);
  // szyny montażowe z prawej i lewej
  for (const x of [WNEKA.x0 + 26, WNEKA.x1 - 56]) {
    el('rect', { x, y: WNEKA.y0 + 60, width: 30, height: WNEKA.y1 - WNEKA.y0 - 90, rx: 4, fill: `url(#${p}szyna)`, stroke: '#15191b' });
    for (let y = WNEKA.y0 + 80; y < WNEKA.y1 - 40; y += 36) el('rect', { x: x + 9, y, width: 12, height: 20, rx: 5, fill: '#07090a' });
  }
  // listwa gniazd u góry
  el('rect', { x: WNEKA.x0 + 90, y: WNEKA.y0 + 16, width: WNEKA.x1 - WNEKA.x0 - 180, height: 46, rx: 8, fill: '#22282c', stroke: '#596167', 'stroke-width': 2 });
  const zasilanie = el('circle', { cx: WNEKA.x1 - 96, cy: WNEKA.y1 - 48, r: 6, fill: '#5dff6a' });
  el('animate', { attributeName: 'opacity', values: '1;0.25;1', dur: '2.4s', repeatCount: 'indefinite' }, zasilanie);
  el('text', { x: WNEKA.x1 - 110, y: WNEKA.y1 - 43, 'text-anchor': 'end', 'font-family': MONO, 'font-size': 13, fill: '#7f8a90' }, svg, 'ZASILANIE GNIAZDA');

  // kable z wtyczkami (zwis z listwy, lekkie kołysanie)
  KABLE.forEach((k, i) => {
    const x0 = k.x, y0 = WNEKA.y0 + 50, x1 = k.x + k.dx, y1 = y0 + k.dl;
    // gniazdo na listwie
    el('rect', { x: x0 - 20, y: WNEKA.y0 + 22, width: 40, height: 34, rx: 5, fill: '#0e1113', stroke: '#454d52', 'stroke-width': 1.5 });
    el('text', { x: x0, y: WNEKA.y0 + 76, 'text-anchor': 'middle', 'font-family': MONO, 'font-size': 11, fill: '#5d676d' }, svg, { zas: 'ZAS', dane: 'DANE', czuj: 'CZUJ', uziem: 'MASA' }[k.wtyk] + ` ${i + 1}`);
    const kabel = g(svg);
    const anim = el('animateTransform', { attributeName: 'transform', type: 'rotate', values: `${-1.6} ${x0} ${y0};${1.6} ${x0} ${y0};${-1.6} ${x0} ${y0}`,
      dur: `${5 + (i % 4) * 1.3}s`, begin: `${-i * 0.9}s`, repeatCount: 'indefinite' }, kabel);
    void anim;
    const d = `M${x0} ${y0} C${x0} ${y0 + k.dl * 0.45} ${x1 - k.dx * 0.3} ${y1 - k.dl * 0.35} ${x1} ${y1}`;
    el('path', { d, fill: 'none', stroke: '#000', 'stroke-width': 13, opacity: 0.5, transform: 'translate(6 8)', filter: `url(#${p}cien)` }, kabel);
    el('path', { d, fill: 'none', stroke: k.kolor, 'stroke-width': 9, 'stroke-linecap': 'round' }, kabel);
    el('path', { d, fill: 'none', stroke: '#fff', 'stroke-width': 2, opacity: 0.18, transform: 'translate(-2 0)' }, kabel);
    // opaska na kablu
    const t = 0.35, bx = (1 - t) ** 3 * x0 + 3 * (1 - t) ** 2 * t * x0 + 3 * (1 - t) * t * t * (x1 - k.dx * 0.3) + t ** 3 * x1;
    const by = (1 - t) ** 3 * y0 + 3 * (1 - t) ** 2 * t * (y0 + k.dl * 0.45) + 3 * (1 - t) * t * t * (y1 - k.dl * 0.35) + t ** 3 * y1;
    el('rect', { x: bx - 8, y: by - 3, width: 16, height: 6, rx: 2, fill: '#15191b' }, kabel);
    // wtyczka
    const w = g(kabel, { transform: `translate(${x1} ${y1})` });
    el('rect', { x: -9, y: -4, width: 18, height: 16, rx: 3, fill: '#15191b' }, w);
    el('rect', { x: -15, y: 10, width: 30, height: 42, rx: 6, fill: `url(#${p}wtyk)`, stroke: '#0a0c0d', 'stroke-width': 1.5 }, w);
    el('rect', { x: -15, y: 18, width: 30, height: 5, fill: k.kolor, opacity: 0.85 }, w);
    const piny = k.wtyk === 'dane' ? [-9, -4.5, 0, 4.5, 9] : k.wtyk === 'czuj' ? [-7, 0, 7] : k.wtyk === 'uziem' ? [0] : [-6, 6];
    for (const px of piny) el('rect', { x: px - 1.5, y: 52, width: 3, height: k.wtyk === 'zas' ? 14 : 10, rx: 1, fill: '#c8a85a' }, w);
    el('title', {}, kabel, `${k.opis} — wtyczka czeka na panel`);
  });

  // naklejka ostrzegawcza i tabliczka
  el('rect', { x: WNEKA.x0, y: H - 104, width: 350, height: 44, rx: 4, fill: `url(#${p}pasy)`, stroke: '#2a2310', 'stroke-width': 2 });
  el('rect', { x: WNEKA.x0 + 12, y: H - 96, width: 326, height: 28, rx: 3, fill: '#120d06', opacity: 0.88 });
  el('text', { x: WNEKA.x0 + 175, y: H - 77, 'text-anchor': 'middle', 'font-family': NAPIS, 'font-weight': 600, 'font-size': 14, 'letter-spacing': 1, fill: '#ffd27a' }, svg, 'PRZED MONTAŻEM ODŁĄCZ ZASILANIE');
  el('rect', { x: W / 2 - 230, y: H - 104, width: 460, height: 54, rx: 6, fill: '#1a1f22', stroke: '#596167', 'stroke-width': 2 });
  for (const x of [W / 2 - 218, W / 2 + 218]) el('circle', { cx: x, cy: H - 77, r: 4, fill: '#5a6369' });
  el('text', { x: W / 2, y: H - 82, 'text-anchor': 'middle', 'font-family': NAPIS, 'font-weight': 600, 'font-size': 20, 'letter-spacing': 3, fill: '#c9b49a' }, svg, `STANOWISKO ${nr} · WOLNE GNIAZDO`);
  el('text', { x: W / 2, y: H - 61, 'text-anchor': 'middle', 'font-family': MONO, 'font-size': 13, fill: '#7f8a90' }, svg, 'przygotowane do zainstalowania panelu operatora');
  return { ustaw() {}, zatrzymaj() {} };
}
