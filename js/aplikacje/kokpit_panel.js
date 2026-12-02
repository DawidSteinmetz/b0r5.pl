// Panel kokpitu Kom'rka: 7 ekranów w wycięciu ramki assets/wnetrza/komrk-panel-ramka.webp (układ 1376×768).
//   L1 radar, L2 zużycie mocy | C1 namierzanie celu, C2 lot i hipernapęd, C3 uzbrojenie (dolny „język”) |
//   R1 osłony i kadłub, R2 skrzydła i ładownia.
// Panel tylko rysuje: dane podaje wywołujący przez ustaw(dane) — aplikacja Kokpit z api/?a=kokpit_stan, podgląd
// gm/komrk-panel.html z symulacji. Ruch (wiązka radaru, klamry celownika, wygładzanie wskazań) panel animuje sam.
// Ekran bez danych (null) jest przygaszony, z napisem „BRAK ODCZYTU”.
//
// dane = {
//   moc:      { reaktor 0–1, paliwo 0–1, mw, przydzial: {SILNIKI, OSŁONY, BROŃ, SYSTEMY} 0–1 } | null
//   radar:    { zasieg: 'tekst', kontakty: [{ klucz, a (rad, 0 = dziób), r 0–1, typ: wrog|swoj|nieznany }] } | null
//   cel:      { nazwa, klasa, odleglosc: 'tekst', iff: 'tekst', wrog, os 0–1|null, kad 0–1|null, ksztalt: tie|statek, czas: 'tekst' } | null
//   lot:      { kurs°, przechyl°, pochyl°, predkosc, jednostka, ciag 0–1, stan: 'tekst',
//               hiper: { postep 0–1, stan: 'tekst', gotowy, cel: 'tekst', klasa: 'tekst' } }
//   bron:     { aktywna, laserL 0–1, laserP 0–1, ogien, rakiety, rakietyMaks, tryb: 'tekst' }
//   oslony:   { P, T, L, Pr } 0–1 | null      kadlub: { dziob, kokpit, ladownia, lewe, prawe, silniki } 0–1 | null
//   skrzydla: 0 lot | 1 atak | 2 lądowanie
//   ladownia: { osoby, miejsca, ladunek: 'tekst', rampa, atmosfera: 'tekst', stan: 'tekst', alarm }
//   alarm:    true — krótki czerwony błysk (trafienie)
// }

const NS = 'http://www.w3.org/2000/svg';
const K = { amb: '#ffb347', ambC: '#7a4f1a', cyj: '#5ff0e0', cyjC: '#1d5c55', czer: '#ff4a3a', ziel: '#7dff8a', siat: '#123a30', bial: '#e8f4ee' };
let licznikPaneli = 0;

export const RAMKA_KOMRK = new URL('../../assets/wnetrza/komrk-panel-ramka.webp', import.meta.url).href;
export const OKNO_KOMRK = new URL('../../assets/wnetrza/komrk-kokpit-okno.webp', import.meta.url).href;

export function utworzPanelKomrk(svg) {
  const p = `kp${++licznikPaneli}-`;
  svg.setAttribute('viewBox', '0 0 1376 768');
  const el = (tag, at = {}, rodzic = svg, tekst) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (tekst != null) e.textContent = tekst; rodzic.appendChild(e); return e; };
  const g = (rodzic, at = {}) => el('g', at, rodzic);
  const txt = (r, x, y, s, at = {}) => el('text', { x, y, fill: K.amb, 'font-size': 11, 'font-family': 'Consolas, "Lucida Console", monospace', ...at }, r, s);
  const arcP = (cx, cy, r, a0, a1) => `M${cx + Math.cos(a0) * r},${cy + Math.sin(a0) * r} A${r},${r} 0 ${a1 - a0 > Math.PI ? 1 : 0},1 ${cx + Math.cos(a1) * r},${cy + Math.sin(a1) * r}`;
  const kolorStanu = (v) => v > .66 ? K.cyj : v > .33 ? K.amb : K.czer;
  const fmt = (v, d = 0) => v.toFixed(d).replace('.', ',');
  const ogr = (v) => Math.max(0, Math.min(1, Number(v) || 0));
  const skroc = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

  const defs = el('defs');
  defs.innerHTML = `
    <clipPath id="${p}wyciecie"><path d="M201,128 L213,101 L612,101 L640,131 L738,131 L766,101 L1163,101 L1175,128 L1175,445 L1112,586 L899,586 L899,718 L477,718 L477,586 L264,586 L201,445 Z"/></clipPath>
    <pattern id="${p}skan" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="2" fill="rgba(255,255,255,.025)"/></pattern>
    <radialGradient id="${p}poswiata" cx="50%" cy="50%" r="60%"><stop offset="0" stop-color="#0c2a22"/><stop offset="1" stop-color="#030806"/></radialGradient>
    <linearGradient id="${p}wiazka" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${K.cyj}" stop-opacity="0"/><stop offset="1" stop-color="${K.cyj}" stop-opacity=".45"/></linearGradient>
    <filter id="${p}blask"><feGaussianBlur stdDeviation="1.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <clipPath id="${p}hor"><circle cx="520" cy="500" r="52"/></clipPath>
    <clipPath id="${p}tasma"><rect x="590" y="438" width="200" height="22"/></clipPath>`;
  const ekran = g(svg, { 'clip-path': `url(#${p}wyciecie)` });
  el('rect', { x: 190, y: 90, width: 1000, height: 640, fill: `url(#${p}poswiata)` }, ekran);
  const warstwa = g(ekran, { filter: `url(#${p}blask)` });

  // Ramka strefy z fazowanymi rogami i nagłówkiem; zwraca grupę treści (przygaszaną, gdy brak danych).
  const brakow = {};
  function strefa(x, y, w, h, tytul, kod) {
    const r = g(warstwa), f = 8;
    el('path', { d: `M${x + f},${y} H${x + w - f} L${x + w},${y + f} V${y + h - f} L${x + w - f},${y + h} H${x + f} L${x},${y + h - f} V${y + f} Z`, fill: 'rgba(0,0,0,.25)', stroke: K.ambC }, r);
    el('path', { d: `M${x + 10},${y + 16} H${x + w - 10}`, stroke: K.ambC, 'stroke-width': .6 }, r);
    txt(r, x + 10, y + 12, tytul, { 'font-size': 10, 'letter-spacing': 1.5 });
    txt(r, x + w - 10, y + 12, kod, { 'font-size': 9, 'text-anchor': 'end', fill: K.cyj, opacity: .7 });
    const tresc = g(r);
    brakow[kod] = txt(r, x + w / 2, y + h / 2 + 4, 'BRAK ODCZYTU', { 'font-size': 11, 'text-anchor': 'middle', fill: K.ambC, 'letter-spacing': 2, display: 'none' });
    return tresc;
  }
  const przygas = (kod, grupa, brak) => { grupa.setAttribute('opacity', brak ? .12 : 1); brakow[kod].setAttribute('display', brak ? '' : 'none'); };

  // ---------- L1 RADAR ----------
  const rad = strefa(214, 112, 230, 226, 'RADAR', 'L1');
  const RX = 329, RY = 232, RR = 88;
  for (const k of [1, .66, .33]) el('circle', { cx: RX, cy: RY, r: RR * k, fill: 'none', stroke: K.siat }, rad);
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; el('line', { x1: RX + Math.cos(a) * RR * .95, y1: RY + Math.sin(a) * RR * .95, x2: RX + Math.cos(a) * RR, y2: RY + Math.sin(a) * RR, stroke: K.cyjC }, rad); }
  el('line', { x1: RX - RR, y1: RY, x2: RX + RR, y2: RY, stroke: K.siat, 'stroke-dasharray': '2 4' }, rad);
  el('line', { x1: RX, y1: RY - RR, x2: RX, y2: RY + RR, stroke: K.siat, 'stroke-dasharray': '2 4' }, rad);
  const wiazka = el('path', { d: `M${RX},${RY} L${RX + RR},${RY} A${RR},${RR} 0 0,0 ${RX + Math.cos(-.6) * RR},${RY + Math.sin(-.6) * RR} Z`, fill: `url(#${p}wiazka)` }, rad);
  el('path', { d: `M${RX},${RY - 7} L${RX + 5},${RY + 5} L${RX},${RY + 2} L${RX - 5},${RY + 5} Z`, fill: K.amb }, rad);
  const radEcha = g(rad);
  const radZasieg = txt(rad, 222, 332, '', { 'font-size': 9, fill: K.cyj });
  const radLicz = txt(rad, 436, 332, '', { 'font-size': 9, 'text-anchor': 'end' });
  let echa = [];

  // ---------- L2 ZUŻYCIE MOCY ----------
  const moc = strefa(214, 346, 230, 232, 'ZUŻYCIE MOCY', 'L2');
  el('path', { d: arcP(270, 410, 30, Math.PI * .75, Math.PI * 2.25), stroke: K.siat, 'stroke-width': 6, fill: 'none' }, moc);
  const lukReaktor = el('path', { stroke: K.amb, 'stroke-width': 6, fill: 'none' }, moc);
  const reaktorProc = txt(moc, 270, 414, '', { 'text-anchor': 'middle', 'font-size': 13, fill: K.bial });
  txt(moc, 270, 440, 'REAKTOR', { 'text-anchor': 'middle', 'font-size': 8 });
  const mocMW = txt(moc, 434, 392, '', { 'text-anchor': 'end', 'font-size': 16, fill: K.bial });
  txt(moc, 434, 404, 'MW POBÓR', { 'text-anchor': 'end', 'font-size': 8 });
  txt(moc, 322, 424, 'PALIWO', { 'font-size': 8 });
  el('rect', { x: 322, y: 428, width: 112, height: 7, fill: 'none', stroke: K.ambC }, moc);
  const paliwoPas = el('rect', { x: 323, y: 429, height: 5, fill: K.cyj }, moc);
  const NAZWY_MOCY = ['SILNIKI', 'OSŁONY', 'BROŃ', 'SYSTEMY'];
  const pasyMocy = NAZWY_MOCY.map((n, i) => {
    const y = 458 + i * 19, x0 = 300;
    txt(moc, x0 - 6, y + 7, n, { 'font-size': 9, 'text-anchor': 'end' });
    const seg = []; for (let s = 0; s < 14; s++) seg.push(el('rect', { x: x0 + s * 9.5, y, width: 7.5, height: 8, fill: K.siat }, moc));
    return { n, seg };
  });
  el('rect', { x: 266, y: 536, width: 168, height: 34, fill: 'none', stroke: K.siat }, moc);
  const wykres = el('polyline', { fill: 'none', stroke: K.cyj, 'stroke-width': 1.2 }, moc);
  txt(moc, 266, 533, 'OBCIĄŻENIE REAKTORA', { 'font-size': 7, fill: K.cyj, opacity: .7 });
  const historia = Array(60).fill(null);

  // ---------- C1 CEL ----------
  const cel = strefa(456, 140, 464, 270, 'NAMIERZANIE CELU', 'C1');
  const CX = 600, CY = 278;
  el('circle', { cx: CX, cy: CY, r: 92, fill: 'none', stroke: K.siat, 'stroke-dasharray': '3 6' }, cel);
  el('path', { d: `M${CX - 60},${CY - 30} H${CX + 60} M${CX},${CY - 30} V${CY + 44}`, stroke: K.ambC, 'stroke-width': 2, fill: 'none' }, cel); // wizjer T
  const celGrupa = g(cel);
  const sylw = g(celGrupa);
  const sylwTie = g(sylw);
  el('circle', { r: 11, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5 }, sylwTie);
  el('path', { d: 'M-11,0 H-26 M11,0 H26 M-26,-28 V28 L-32,0 Z M26,-28 V28 L32,0 Z', stroke: 'currentColor', 'stroke-width': 1.5, fill: 'none' }, sylwTie);
  const sylwStatek = el('path', { d: 'M0,-30 L14,8 L30,18 L30,26 L8,22 L0,30 L-8,22 L-30,26 L-30,18 L-14,8 Z', stroke: 'currentColor', 'stroke-width': 1.5, fill: 'none' }, sylw);
  const klamry = el('path', { stroke: K.amb, 'stroke-width': 2, fill: 'none' }, celGrupa);
  const namiarTekst = txt(cel, CX, 395, '', { 'text-anchor': 'middle', 'font-size': 10, 'letter-spacing': 2 });
  el('rect', { x: CX - 70, y: 380, width: 140, height: 4, fill: K.siat }, cel);
  const namiarPas = el('rect', { x: CX - 70, y: 380, height: 4, fill: K.amb }, cel);
  const wiersz = (y, et) => { txt(cel, 720, y, et, { 'font-size': 9, fill: K.cyj }); return txt(cel, 908, y, '', { 'font-size': 11, 'text-anchor': 'end', fill: K.bial }); };
  const cNazwa = wiersz(172, 'KONTAKT'), cKlasa = wiersz(192, 'KLASA'), cOdl = wiersz(212, 'ODLEGŁOŚĆ'), cIff = wiersz(232, 'IFF');
  txt(cel, 720, 282, 'OSŁONY', { 'font-size': 9, fill: K.cyj });
  el('rect', { x: 720, y: 287, width: 188, height: 6, fill: K.siat }, cel);
  const cOsPas = el('rect', { x: 720, y: 287, height: 6, fill: K.cyj }, cel);
  txt(cel, 720, 310, 'KADŁUB', { 'font-size': 9, fill: K.cyj });
  el('rect', { x: 720, y: 315, width: 188, height: 6, fill: K.siat }, cel);
  const cKadPas = el('rect', { x: 720, y: 315, height: 6, fill: K.amb }, cel);
  txt(cel, 720, 344, 'POPRAWKA STRZAŁU', { 'font-size': 9, fill: K.cyj });
  const cPopr = txt(cel, 908, 344, '', { 'font-size': 11, 'text-anchor': 'end', fill: K.bial });
  txt(cel, 720, 364, 'CZAS DO ZASIĘGU', { 'font-size': 9, fill: K.cyj });
  const cCzas = txt(cel, 908, 364, '', { 'font-size': 11, 'text-anchor': 'end', fill: K.bial });
  const celPusty = txt(cel, CX, 282, '', { 'text-anchor': 'middle', 'font-size': 10, fill: K.cyjC, 'letter-spacing': 2 });

  // ---------- C2 LOT I HIPERNAPĘD ----------
  const lot = strefa(456, 418, 464, 160, 'LOT · NAWIGACJA', 'C2');
  const HX = 520, HY = 500, HR = 52;
  const horObr = g(g(lot, { 'clip-path': `url(#${p}hor)` }));
  el('rect', { x: HX - 120, y: HY - 120, width: 240, height: 120, fill: '#0b2530' }, horObr);
  el('rect', { x: HX - 120, y: HY, width: 240, height: 120, fill: '#2a1a08' }, horObr);
  el('line', { x1: HX - 120, y1: HY, x2: HX + 120, y2: HY, stroke: K.amb, 'stroke-width': 1.5 }, horObr);
  for (const d of [-20, -10, 10, 20]) el('line', { x1: HX - (Math.abs(d) === 10 ? 12 : 20), y1: HY - d * 2, x2: HX + (Math.abs(d) === 10 ? 12 : 20), y2: HY - d * 2, stroke: K.bial, opacity: .5 }, horObr);
  el('circle', { cx: HX, cy: HY, r: HR, fill: 'none', stroke: K.ambC, 'stroke-width': 2 }, lot);
  el('path', { d: `M${HX - 30},${HY} H${HX - 10} L${HX},${HY + 8} L${HX + 10},${HY} H${HX + 30}`, stroke: K.amb, 'stroke-width': 2.5, fill: 'none' }, lot);
  el('rect', { x: 590, y: 438, width: 200, height: 22, fill: 'rgba(0,0,0,.4)', stroke: K.siat }, lot);
  const kursT = g(g(lot, { 'clip-path': `url(#${p}tasma)` }));
  for (let d = -360; d <= 720; d += 10) { const x = 690 + d * 2; el('line', { x1: x, y1: 438, x2: x, y2: d % 30 ? 443 : 447, stroke: K.cyj }, kursT); if (!(d % 30)) txt(kursT, x, 457, String(((d % 360) + 360) % 360).padStart(3, '0'), { 'font-size': 8, 'text-anchor': 'middle', fill: K.cyj }); }
  el('path', { d: 'M690,436 l-5,-6 h10 Z', fill: K.amb }, lot);
  txt(lot, 590, 482, 'PRĘDKOŚĆ', { 'font-size': 9, fill: K.cyj });
  const predk = txt(lot, 590, 504, '', { 'font-size': 20, fill: K.bial });
  const predkJedn = txt(lot, 590, 518, '', { 'font-size': 8 });
  txt(lot, 680, 482, 'CIĄG', { 'font-size': 9, fill: K.cyj });
  const ciagSeg = []; for (let i = 0; i < 10; i++) ciagSeg.push(el('rect', { x: 680 + i * 11, y: 490, width: 9, height: 14, fill: K.siat }, lot));
  txt(lot, 590, 538, 'WEKTOR', { 'font-size': 9, fill: K.cyj });
  const wektor = txt(lot, 640, 538, '', { 'font-size': 10, fill: K.bial });
  const stanLotu = txt(lot, 590, 560, '', { 'font-size': 10, fill: K.amb, 'letter-spacing': 1 });
  el('rect', { x: 806, y: 438, width: 104, height: 130, fill: 'rgba(0,0,0,.3)', stroke: K.siat }, lot);
  txt(lot, 858, 452, 'HIPERNAPĘD', { 'font-size': 9, 'text-anchor': 'middle', fill: K.cyj });
  const hipKlasa = txt(lot, 858, 464, '', { 'font-size': 8, 'text-anchor': 'middle' });
  el('circle', { cx: 858, cy: 504, r: 26, fill: 'none', stroke: K.ambC, 'stroke-width': 4 }, lot);
  const hipLuk = el('path', { fill: 'none', stroke: K.cyj, 'stroke-width': 4 }, lot);
  const hipProc = txt(lot, 858, 508, '', { 'font-size': 11, 'text-anchor': 'middle', fill: K.bial });
  const hipStan = txt(lot, 858, 548, '', { 'font-size': 8, 'text-anchor': 'middle' });
  const hipCel = txt(lot, 858, 561, '', { 'font-size': 7, 'text-anchor': 'middle', fill: K.cyj, opacity: .8 });

  // ---------- C3 UZBROJENIE (dolny język: wąska góra 546–830, szeroki dół 477–899) ----------
  const bronR = g(warstwa);
  el('path', { d: 'M560,594 H816 L824,602 V644 H882 L890,652 V704 L882,712 H494 L486,704 V652 L494,644 H552 V602 Z', fill: 'rgba(0,0,0,.25)', stroke: K.ambC }, bronR);
  txt(bronR, 562, 606, 'UZBROJENIE', { 'font-size': 10, 'letter-spacing': 1.5 });
  txt(bronR, 814, 606, 'C3', { 'font-size': 9, 'text-anchor': 'end', fill: K.cyj, opacity: .7 });
  el('path', { d: 'M562,610 H814', stroke: K.ambC, 'stroke-width': .6 }, bronR);
  const bron = g(bronR);
  brakow.C3 = txt(bronR, 688, 668, 'BRAK ODCZYTU', { 'font-size': 11, 'text-anchor': 'middle', fill: K.ambC, 'letter-spacing': 2, display: 'none' });
  txt(bron, 562, 628, 'RAKIETY', { 'font-size': 8, fill: K.cyj }); txt(bron, 562, 638, 'WSTRZĄSOWE', { 'font-size': 8, fill: K.cyj });
  const rakiety = []; for (let i = 0; i < 8; i++) rakiety.push(el('path', { d: `M${620 + i * 16},640 v-16 l5,-6 l5,6 v16 Z`, stroke: K.amb, 'stroke-width': 1.2 }, bron));
  const rakTekst = txt(bron, 814, 636, '', { 'font-size': 9, 'text-anchor': 'end', fill: K.bial });
  const laser = (x, nazwa) => {
    txt(bron, x, 664, nazwa, { 'font-size': 9, fill: K.cyj });
    el('rect', { x, y: 670, width: 140, height: 8, fill: 'none', stroke: K.ambC }, bron);
    const pas = el('rect', { x: x + 1, y: 671, height: 6, fill: K.amb }, bron);
    const s = txt(bron, x + 140, 694, '', { 'font-size': 8, 'text-anchor': 'end' });
    return { pas, s };
  };
  const lasL = laser(496, 'LASER L · CIEPŁO'), lasP = laser(740, 'LASER P · CIEPŁO');
  txt(bron, 688, 664, 'TRYB', { 'font-size': 8, 'text-anchor': 'middle', fill: K.cyj });
  const trybBroni = txt(bron, 688, 682, '', { 'font-size': 10, 'text-anchor': 'middle', fill: K.bial });

  // ---------- R1 OSŁONY I KADŁUB ----------
  const osl = strefa(932, 112, 230, 226, 'OSŁONY · KADŁUB', 'R1');
  const OX = 1047, OY = 228;
  const syl = g(osl);
  const sekcje = {
    dziob: el('path', { d: `M${OX},${OY - 62} L${OX + 10},${OY - 36} L${OX - 10},${OY - 36} Z` }, syl),
    kokpit: el('path', { d: `M${OX - 10},${OY - 34} H${OX + 10} V${OY - 14} H${OX - 10} Z` }, syl),
    ladownia: el('path', { d: `M${OX - 13},${OY - 12} H${OX + 13} V${OY + 30} H${OX - 13} Z` }, syl),
    lewe: el('path', { d: `M${OX - 15},${OY - 4} L${OX - 62},${OY + 30} L${OX - 62},${OY + 42} L${OX - 15},${OY + 26} Z` }, syl),
    prawe: el('path', { d: `M${OX + 15},${OY - 4} L${OX + 62},${OY + 30} L${OX + 62},${OY + 42} L${OX + 15},${OY + 26} Z` }, syl),
    silniki: el('path', { d: `M${OX - 15},${OY + 32} H${OX + 15} L${OX + 11},${OY + 48} H${OX - 11} Z` }, syl),
  };
  const lukiOs = {
    P: el('path', { d: arcP(OX, OY, 82, -Math.PI * .78, -Math.PI * .22), fill: 'none', 'stroke-width': 5 }, osl),
    T: el('path', { d: arcP(OX, OY, 82, Math.PI * .22, Math.PI * .78), fill: 'none', 'stroke-width': 5 }, osl),
    L: el('path', { d: arcP(OX, OY, 82, Math.PI * .78, Math.PI * 1.22), fill: 'none', 'stroke-width': 5 }, osl),
    Pr: el('path', { d: arcP(OX, OY, 82, -Math.PI * .22, Math.PI * .22), fill: 'none', 'stroke-width': 5 }, osl),
  };
  const etOs = { P: txt(osl, OX, 140, '', { 'text-anchor': 'middle', 'font-size': 9 }), T: txt(osl, OX, 324, '', { 'text-anchor': 'middle', 'font-size': 9 }), L: txt(osl, 942, OY + 4, '', { 'font-size': 9 }), Pr: txt(osl, 1152, OY + 4, '', { 'font-size': 9, 'text-anchor': 'end' }) };
  const kadlubOg = txt(osl, 1152, 140, '', { 'font-size': 9, 'text-anchor': 'end', fill: K.cyj });

  // ---------- R2 SKRZYDŁA I ŁADOWNIA ----------
  const skr = strefa(932, 346, 230, 232, 'SKRZYDŁA · ŁADOWNIA', 'R2');
  const WX = 1000, WY = 410;
  el('rect', { x: WX - 10, y: WY - 16, width: 20, height: 32, rx: 4, fill: 'none', stroke: K.amb, 'stroke-width': 1.5 }, skr);
  const skrL = el('line', { stroke: K.amb, 'stroke-width': 3, 'stroke-linecap': 'round' }, skr);
  const skrP = el('line', { stroke: K.amb, 'stroke-width': 3, 'stroke-linecap': 'round' }, skr);
  const trybyEt = ['LOT', 'ATAK', 'LĄDOW.'].map((n, i) => txt(skr, 1086, 386 + i * 16, n, { 'font-size': 10, 'text-anchor': 'middle' }));
  const trybRamka = el('rect', { x: 1052, width: 68, height: 14, fill: 'none', stroke: K.cyj }, skr);
  const skrStan = txt(skr, 1152, 438, '', { 'font-size': 8, 'text-anchor': 'end', fill: K.cyj });
  const desantEt = txt(skr, 944, 470, '', { 'font-size': 9, fill: K.cyj });
  const miejsca = []; for (let i = 0; i < 24; i++) { const kol = i % 8, rz = Math.floor(i / 8); miejsca.push(el('rect', { x: 944 + kol * 14, y: 478 + rz * 14, width: 10, height: 10, rx: 2 }, skr)); }
  el('line', { x1: 1066, y1: 470, x2: 1066, y2: 516, stroke: K.siat }, skr);
  txt(skr, 1074, 470, 'ŁADUNEK', { 'font-size': 8, fill: K.cyj }); const ladunek = txt(skr, 1152, 482, '', { 'font-size': 9, 'text-anchor': 'end', fill: K.bial });
  txt(skr, 1074, 496, 'RAMPA', { 'font-size': 8, fill: K.cyj }); const rampa = txt(skr, 1152, 508, '', { 'font-size': 9, 'text-anchor': 'end', fill: K.bial });
  const atmosfera = txt(skr, 1152, 524, '', { 'font-size': 8, 'text-anchor': 'end', fill: K.cyj });
  el('rect', { x: 944, y: 536, width: 208, height: 32, fill: 'rgba(0,0,0,.3)', stroke: K.siat }, skr);
  const desantStan = txt(skr, 1048, 557, '', { 'font-size': 11, 'text-anchor': 'middle', 'letter-spacing': 2 });

  el('rect', { x: 190, y: 90, width: 1000, height: 640, fill: `url(#${p}skan)`, 'pointer-events': 'none' }, ekran);
  const blysk = el('rect', { x: 190, y: 90, width: 1000, height: 640, fill: K.czer, opacity: 0, 'pointer-events': 'none' }, ekran);
  el('image', { href: RAMKA_KOMRK, x: 0, y: 0, width: 1376, height: 768 });

  // ---------- stan i animacja ----------
  let D = {}, t = 0, alarm = 0, namiar = 0, kluczCelu = '', skrzydla = 0, kurs = null, zywy = true, poprzedni = performance.now(), krokHistorii = 0;
  const pokaz = { reaktor: 0, paliwo: 0, przydzial: {} };

  function ustaw(dane) {
    D = dane || {};
    if (D.alarm) alarm = 1.2;
    const k = D.cel ? `${D.cel.nazwa}|${D.cel.klasa}` : '';
    if (k !== kluczCelu) { kluczCelu = k; namiar = 0; }
    // Echa radaru: element na kontakt (po kluczu), położenie z danych, jasność z przejścia wiązki.
    const stare = new Map(echa.map((e) => [e.k.klucz, e]));
    echa = (D.radar?.kontakty || []).map((k) => {
      const e = stare.get(k.klucz);
      if (e && e.k.typ === k.typ) { stare.delete(k.klucz); e.k = k; return e; }
      const kol = k.typ === 'wrog' ? K.czer : k.typ === 'swoj' ? K.cyj : K.amb;
      const ksz = k.typ === 'wrog' ? el('path', { d: 'M0,-4 L4,3 L-4,3 Z', fill: kol }, radEcha)
        : k.typ === 'swoj' ? el('circle', { r: 3, fill: kol }, radEcha) : el('rect', { x: -3, y: -3, width: 6, height: 6, fill: 'none', stroke: kol }, radEcha);
      return { k, e: ksz, jasnosc: .6 };
    });
    for (const e of stare.values()) e.e.remove();
  }

  function klatka(teraz) {
    if (!zywy) return;
    const dt = Math.min(.1, (teraz - poprzedni) / 1000); poprzedni = teraz; t += dt;
    const lagodnie = (a, b) => a + (b - a) * Math.min(1, dt * 3);
    alarm = Math.max(0, alarm - dt);
    blysk.setAttribute('opacity', alarm > 0 ? Math.max(0, Math.sin(alarm * 25)) * .12 : 0);

    // L1 radar
    przygas('L1', rad, !D.radar);
    const kat = (t * 1.6) % (Math.PI * 2);
    wiazka.setAttribute('transform', `rotate(${kat * 180 / Math.PI} ${RX} ${RY})`);
    for (const e of echa) {
      const a = e.k.a - Math.PI / 2; // 0 = dziób (góra ekranu)
      const roz = ((kat - a) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      if (roz < .08) e.jasnosc = 1; e.jasnosc = Math.max(.2, e.jasnosc - dt * .35);
      e.e.setAttribute('transform', `translate(${RX + Math.cos(a) * e.k.r * RR},${RY + Math.sin(a) * e.k.r * RR})`);
      e.e.setAttribute('opacity', e.jasnosc);
    }
    radZasieg.textContent = D.radar?.zasieg || '';
    radLicz.textContent = D.radar ? `WROGIE ${echa.filter((e) => e.k.typ === 'wrog').length} · SWOI ${echa.filter((e) => e.k.typ === 'swoj').length}` : '';

    // L2 moc
    const m = D.moc;
    przygas('L2', moc, !m);
    if (m) {
      pokaz.reaktor = lagodnie(pokaz.reaktor, ogr(m.reaktor) + Math.sin(t * 5) * .006);
      pokaz.paliwo = lagodnie(pokaz.paliwo, ogr(m.paliwo));
      lukReaktor.setAttribute('d', arcP(270, 410, 30, Math.PI * .75, Math.PI * (.75 + 1.5 * Math.min(.999, Math.max(.001, pokaz.reaktor)))));
      lukReaktor.setAttribute('stroke', pokaz.reaktor >= .95 ? K.czer : pokaz.reaktor >= .85 ? K.amb : K.cyj);
      reaktorProc.textContent = Math.round(pokaz.reaktor * 100) + '%';
      mocMW.textContent = m.mw != null ? fmt(m.mw * (pokaz.reaktor / Math.max(.01, ogr(m.reaktor) || .01)), 1) : '—';
      paliwoPas.setAttribute('width', 110 * pokaz.paliwo); paliwoPas.setAttribute('fill', pokaz.paliwo < .15 ? K.czer : K.cyj);
      for (const pas of pasyMocy) {
        const docelowo = ogr(m.przydzial?.[pas.n]) + (pas.n === 'BROŃ' && D.bron?.ogien ? Math.max(0, Math.sin(t * 6)) * .1 : 0);
        pokaz.przydzial[pas.n] = lagodnie(pokaz.przydzial[pas.n] ?? 0, docelowo);
        const n = Math.round(pokaz.przydzial[pas.n] * 28);
        pas.seg.forEach((s, i) => s.setAttribute('fill', i < n ? (i > 10 ? K.czer : i > 6 ? K.amb : K.cyj) : K.siat));
      }
      if (t - krokHistorii > .5) { krokHistorii = t; historia.push(pokaz.reaktor); historia.shift(); }
      const pkt = historia.map((v, i) => v == null ? null : `${266 + i * 168 / 59},${570 - v * 32}`).filter(Boolean);
      wykres.setAttribute('points', pkt.join(' '));
    }

    // C1 cel
    const c = D.cel;
    celGrupa.setAttribute('display', c ? '' : 'none');
    celPusty.textContent = c ? '' : 'BRAK KONTAKTU';
    if (c) {
      namiar = Math.min(1, namiar + dt * .35);
      const zam = namiar >= 1, rozm = 44 + (1 - namiar) * 50, l = 12;
      const x = Math.sin(t * .9) * 26 + Math.sin(t * 2.3) * 6, y = Math.cos(t * .7) * 18;
      celGrupa.setAttribute('transform', `translate(${CX + x},${CY + y})`);
      sylw.setAttribute('color', c.wrog ? K.czer : K.amb);
      sylwTie.setAttribute('display', c.ksztalt === 'tie' ? '' : 'none'); sylwStatek.setAttribute('display', c.ksztalt === 'tie' ? 'none' : '');
      klamry.setAttribute('d', `M${-rozm},${-rozm + l} V${-rozm} H${-rozm + l} M${rozm - l},${-rozm} H${rozm} V${-rozm + l} M${rozm},${rozm - l} V${rozm} H${rozm - l} M${-rozm + l},${rozm} H${-rozm} V${rozm - l}`);
      klamry.setAttribute('stroke', zam ? (c.wrog ? K.czer : K.cyj) : K.amb);
      klamry.setAttribute('transform', zam ? '' : `rotate(${(1 - namiar) * 90})`);
      namiarPas.setAttribute('width', 140 * namiar); namiarPas.setAttribute('fill', zam ? (c.wrog ? K.czer : K.cyj) : K.amb);
      namiarTekst.textContent = zam ? (Math.sin(t * 8) > 0 || !c.wrog ? '◆ CEL ZAMKNIĘTY ◆' : '') : 'NAMIERZANIE ' + Math.round(namiar * 100) + '%';
      namiarTekst.setAttribute('fill', zam ? (c.wrog ? K.czer : K.cyj) : K.amb);
      cNazwa.textContent = skroc(c.nazwa, 22); cKlasa.textContent = skroc(c.klasa || '—', 22); cOdl.textContent = c.odleglosc || '—';
      cIff.textContent = c.iff || '—'; cIff.setAttribute('fill', c.wrog ? K.czer : c.iff === 'SWÓJ' ? K.cyj : K.bial);
      cOsPas.setAttribute('width', 188 * ogr(c.os)); cKadPas.setAttribute('width', 188 * ogr(c.kad));
      cPopr.textContent = zam ? `${fmt(x / 30, 1)}° / ${fmt(-y / 30, 1)}°` : '—';
      cCzas.textContent = c.czas || '—';
    } else { namiarTekst.textContent = ''; namiarPas.setAttribute('width', 0); for (const e of [cNazwa, cKlasa, cOdl, cIff, cPopr, cCzas]) e.textContent = ''; cOsPas.setAttribute('width', 0); cKadPas.setAttribute('width', 0); }

    // C2 lot
    const L = D.lot;
    przygas('C2', lot, !L);
    if (L) {
      const docel = ((Number(L.kurs) || 0) % 360 + 360) % 360;
      if (kurs == null) kurs = docel;
      let roznica = ((docel - kurs + 540) % 360) - 180; kurs = (kurs + roznica * Math.min(1, dt * 2) + 360) % 360;
      const przechyl = (Number(L.przechyl) || 0) + Math.sin(t * .5) * 1.5, pochyl = (Number(L.pochyl) || 0) + Math.sin(t * .37);
      horObr.setAttribute('transform', `rotate(${-przechyl} ${HX} ${HY}) translate(0 ${pochyl * 2})`);
      kursT.setAttribute('transform', `translate(${-kurs * 2} 0)`);
      predk.textContent = L.predkosc == null ? '—' : L.predkosc >= 100 ? Math.round(L.predkosc) : fmt(L.predkosc, 1);
      predkJedn.textContent = L.jednostka || '';
      ciagSeg.forEach((s, i) => s.setAttribute('fill', i < ogr(L.ciag) * 10 ? (i > 8 ? K.czer : K.amb) : K.siat));
      wektor.textContent = `${String(Math.round(kurs)).padStart(3, '0')}° · ${fmt(pochyl, 0)}° · ${fmt(przechyl, 0)}°`;
      stanLotu.textContent = skroc(L.stan || '', 30);
      const H = L.hiper || {};
      const hp = ogr(H.postep);
      hipKlasa.textContent = H.klasa || '';
      hipLuk.setAttribute('d', hp > .001 ? arcP(858, 504, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(.999, hp)) : '');
      hipProc.textContent = H.postep == null ? '—' : Math.round(hp * 100) + '%';
      hipStan.textContent = skroc(H.stan || '', 18); hipStan.setAttribute('fill', H.gotowy ? K.ziel : K.amb);
      hipCel.textContent = skroc(H.cel || '', 24);
    }

    // C3 broń
    const B = D.bron;
    przygas('C3', bron, !B);
    if (B) {
      for (const [las, v] of [[lasL, ogr(B.laserL)], [lasP, ogr(B.laserP)]]) {
        las.pas.setAttribute('width', 138 * v); las.pas.setAttribute('fill', v > .8 ? K.czer : v > .5 ? K.amb : K.cyj);
        las.s.textContent = !B.aktywna ? 'ZABEZPIECZONY' : v > .8 ? 'PRZEGRZANIE' : B.ogien ? 'OGIEŃ' : 'GOTOWY';
        las.s.setAttribute('fill', !B.aktywna ? K.ambC : v > .8 ? K.czer : B.ogien ? K.amb : K.ziel);
      }
      trybBroni.textContent = B.tryb || '';
      const maks = B.rakietyMaks ?? 8;
      rakiety.forEach((rk, i) => { rk.setAttribute('display', i < maks ? '' : 'none'); rk.setAttribute('fill', i < B.rakiety ? K.ambC : 'none'); rk.setAttribute('opacity', i < B.rakiety ? 1 : .3); });
      const gotowe = B.aktywna && D.cel && namiar >= 1;
      rakTekst.textContent = `${B.rakiety ?? '—'}/${maks} ` + (gotowe ? 'GOTOWE' : B.aktywna ? 'BRAK NAM.' : 'ZABEZP.');
      rakTekst.setAttribute('fill', gotowe ? K.ziel : K.bial);
    }

    // R1 osłony i kadłub
    przygas('R1', osl, !D.oslony && !D.kadlub);
    for (const k in lukiOs) {
      const v = D.oslony ? ogr(D.oslony[k]) : 0;
      lukiOs[k].setAttribute('stroke', kolorStanu(v)); lukiOs[k].setAttribute('opacity', D.oslony ? .35 + v * .65 : .15);
      etOs[k].textContent = D.oslony ? Math.round(v * 100) + '%' : ''; etOs[k].setAttribute('fill', kolorStanu(v));
    }
    let suma = 0, n = 0;
    for (const k in sekcje) {
      const v = D.kadlub ? ogr(D.kadlub[k]) : 1; suma += v; n++;
      sekcje[k].setAttribute('fill', v > .9 ? 'rgba(95,240,224,.18)' : v > .6 ? 'rgba(255,179,71,.35)' : 'rgba(255,74,58,.5)');
      sekcje[k].setAttribute('stroke', kolorStanu(v)); sekcje[k].setAttribute('stroke-width', 1.2);
    }
    kadlubOg.textContent = D.kadlub ? 'KADŁUB ' + Math.round(suma / n * 100) + '%' : '';

    // R2 skrzydła i ładownia
    const L2 = D.ladownia;
    przygas('R2', skr, !L2);
    const celSkrzydel = Math.max(0, Math.min(2, D.skrzydla ?? 0));
    skrzydla += (celSkrzydel - skrzydla) * Math.min(1, dt * 2);
    const ks = -.15 + skrzydla * .7; // kąt skrzydeł od poziomu (rad)
    skrL.setAttribute('x1', WX - 10); skrL.setAttribute('y1', WY); skrL.setAttribute('x2', WX - 10 - Math.cos(ks) * 46); skrL.setAttribute('y2', WY + Math.sin(ks) * 46);
    skrP.setAttribute('x1', WX + 10); skrP.setAttribute('y1', WY); skrP.setAttribute('x2', WX + 10 + Math.cos(ks) * 46); skrP.setAttribute('y2', WY + Math.sin(ks) * 46);
    trybRamka.setAttribute('y', 375 + celSkrzydel * 16);
    trybyEt.forEach((e, i) => e.setAttribute('fill', i === celSkrzydel ? K.bial : K.ambC));
    skrStan.textContent = Math.abs(skrzydla - celSkrzydel) > .02 ? 'OBRÓT…' : '';
    if (L2) {
      const miejscMaks = Math.min(24, L2.miejsca ?? 24), osob = Math.min(miejscMaks, L2.osoby ?? 0);
      desantEt.textContent = `NA POKŁADZIE ${L2.osoby ?? 0}/${L2.miejsca ?? 24}`;
      miejsca.forEach((mj, i) => {
        mj.setAttribute('display', i < miejscMaks ? '' : 'none');
        mj.setAttribute('fill', i < osob ? 'rgba(95,240,224,.5)' : 'none'); mj.setAttribute('stroke', i < osob ? 'none' : K.siat);
      });
      ladunek.textContent = skroc(L2.ladunek ?? '—', 12);
      rampa.textContent = L2.rampa ? 'OPUSZCZONA' : 'ZAMKNIĘTA'; rampa.setAttribute('fill', L2.rampa ? K.amb : K.bial);
      atmosfera.textContent = skroc(L2.atmosfera || '', 14);
      desantStan.textContent = L2.alarm && Math.sin(t * 6) <= 0 ? '' : skroc(L2.stan || '', 18);
      desantStan.setAttribute('fill', L2.alarm ? K.amb : K.ziel);
    }
    requestAnimationFrame(klatka);
  }
  requestAnimationFrame(klatka);

  return { ustaw, zatrzymaj: () => { zywy = false; } };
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
    for (const s of gw) { s.x -= .00002 + s.z * .00004; if (s.x < 0) s.x = 1; cx.fillStyle = `rgba(220,235,255,${.3 + s.z * .7})`; cx.fillRect(s.x * w, s.y * h, 1 + s.z * 1.2, 1 + s.z * 1.2); }
    requestAnimationFrame(klatka);
  }
  klatka();
  return () => { zywy = false; };
}
