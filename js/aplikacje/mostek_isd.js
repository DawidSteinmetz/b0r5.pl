// Mostek ISD: 20 pulpitów (12 poziomych 1200×896 w dołkach, 8 pionowych 600×896) w jednej skali, na tle ściany mostka.
// Domyślnie połowa wysokości pulpitu = wysokość ekranu (widać górną płytę z ekranami stanu); wciśniętą myszą / palcem
// przesuwa się widok w dół do przycisków (i na boki, gdy pulpit jest szerszy niż ekran). Strzałki po bokach — obchód
// mostka (OBCHOD_ISD). Elementy podpinają się pod tę samą mechanikę co stare konsole (wiazaniaKonsoli), więc rozkazy
// i stan są wspólne; element bez mechaniki działa lokalnie (jak na starych pulpitach) i mówi o tym w podpowiedzi.
// Układ (strefy elementów) — js/aplikacje/mostek_isd_dane.js, generowany ze schematów (narzedzia/mostek/wydruk/).

import { h } from '../rdzen/narzedzia.js';
import { wiazaniaKonsoli, wlasna } from './konsole.js';
import { PULPITY_ISD, OBCHOD_ISD } from './mostek_isd_dane.js';

export { PULPITY_ISD, OBCHOD_ISD };
const PO_ID = Object.fromEntries(PULPITY_ISD.map((p) => [p.id, p]));
export const pulpitISD = (id) => PO_ID[id] || null;

const SCIANA = new URL('../../assets/wnetrza/isd-mostek-sciana.webp', import.meta.url).href;
const SCIANA_WYS = 1.4;          // wysokość tła ściany względem wysokości pulpitu (dół do dołu)
const OBUDOWA = { ramka: '#1d2328', krawedz: '#56626b', plyta: '#262d33', szczelina: '#11181b' };   // kolor szablonu (do zmiany)
const ZIELONY = '#3df07a', CIEMNY = '#0f2a1a', EKRAN_TLO = '#06121a';
const NS = 'http://www.w3.org/2000/svg';

// ------------------------------------------------------------------------------------------- wiązania pulpitów
// Kod elementu → tekst elementu starej konsoli (ta sama mechanika i rozkazy) albo funkcja (j, s) → specyfikacja
// { ekran, poz/ustawPoz, zakres/ustawZakres, wl, kolor, klik, etykieta }.
const REAKTOR_E1 = 'REAKTOR GŁÓWNY (jonizacji słonecznej I-a2b) · SIATKA 60×60 (3600 lampek) · ekran dynamiczny · porcje mocy, ciepło, dławienie';
const WIAZANIA = {
  L1: { konsola: 'Reaktory', e: {
    E1: REAKTOR_E1,
    SL: 'suwak: częstotliwość bazowa reaktora (wzorzec dla konsol)',
    SP: 'suwak: maksymalna moc reaktora pomocniczego uzbrojenia',
    F1: 'suwak: rezerwa mocy na salwę',
    F2: 'suwak: rezerwa mocy awaryjnej',
    F3: 'suwak: częstotliwość bazowa reaktora (wzorzec dla konsol)',
    B1: 'wyrównaj obciążenie reaktorów',
    R1: 'wzmocnij reaktor główny',
    E2: 'Reaktor pomocniczy uzbrojenia',
    G1: 'synchronizacja reaktora uzbrojenia z reaktorem głównym',
    G2: 'synchronizacja reaktora głównego z reaktorami pomocniczymi',
    G3: 'synchronizacja reaktora głównego z generatorem mocy',
    G4: 'synchronizacja generatora z reaktorem głównym',
    G5: 'synchronizacja reaktora uzbrojenia z lewą baterią turbolaserów',
    G6: 'synchronizacja reaktora uzbrojenia z prawą baterią turbolaserów',
    A1: (j) => { const c = Math.round(j.cieplo || 0); return { wl: true, kolor: c >= 80 ? '#ff4433' : c >= 50 ? '#ffd23a' : ZIELONY, etykieta: `ciepło rdzenia ${c}%` }; },
    A2: (j) => ({ wl: !!j.dlawienie, kolor: j.dlawienie ? '#ff8a30' : null, etykieta: j.dlawienie ? 'DŁAWIENIE — 70% mocy' : 'bez dławienia' }),
    L: (j) => ({ wl: !j.dlawienie, etykieta: j.dlawienie ? 'rdzeń dławiony' : 'rdzeń gotowy' }),
    E3: (j) => ({ ekran: () => bilansMocy(j) }),
  } },
};

// Bilans mocy: pobór odbiorców na tle mocy rdzenia (j.zasil z silnika).
function bilansMocy(j) {
  const z = j.zasil;
  const el = h('div.isd-tekst-ekranu');
  if (!z) { el.textContent = `osłony ${j.pobor_oslon_proc || 0}%`; return el; }
  const max = Math.max(1, z.zrodla, z.zapotrzebowanie);
  const wiersz = (opis, v, kolor) => h('div.isd-bilans-wiersz', h('span', opis),
    h('div.isd-bilans-pasek', h('div', { style: `width:${Math.min(100, (100 * v) / max).toFixed(1)}%;background:${kolor}` })), h('b', v.toFixed(0)));
  el.append(h('div', { style: 'margin-bottom:10px' }, `MOC ${z.zrodla.toFixed(0)} · POBÓR ${z.uzyte.toFixed(0)}`),
    wiersz('osłony', z.pobor_os, '#4de2c9'), wiersz('baterie', z.pobor_bron, '#ff5a50'), wiersz('silniki', z.pobor_sil, '#e6ecf0'),
    wiersz('systemy', z.pobor_podst, '#c99bff'),
    z.zapotrzebowanie > z.uzyte + 0.01 ? h('div', { style: 'color:#ff8a30;margin-top:8px' }, 'NIEDOBÓR MOCY') : null);
  return el;
}

function specyfikacje(p, s, st, akcje) {
  const def = WIAZANIA[p.id], out = {};
  if (!def || !s?.jednostki?.length) return out;
  const j = wlasna(s);
  let w = {};
  try { w = def.konsola ? wiazaniaKonsoli(def.konsola, s, st, akcje) : {}; } catch (e) { console.error(e); }
  for (const [kod, x] of Object.entries(def.e)) {
    try { out[kod] = typeof x === 'function' ? x(j, s) : w[x] || null; } catch (e) { console.error(e); }
  }
  return out;
}

// ------------------------------------------------------------------------------------------- szablon (obudowa)
function svg(tag, at = {}, ...dzieci) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(at)) e.setAttribute(k, v);
  e.append(...dzieci);
  return e;
}
function ksztalt(o, at) {
  return o.t === 'rect' ? svg('rect', { x: o.x, y: o.y, width: o.w, height: o.h, rx: o.rx, ...at }) : svg('circle', { cx: o.cx, cy: o.cy, r: o.r, ...at });
}
// Obudowa z wyciętymi strefami elementów (jak szablony SVG); leży NAD elementami, nie łapie kliknięć.
function obudowa(p) {
  const maska = `isd-wyc-${p.id}`;
  return svg('svg', { class: 'isd-obudowa', viewBox: `0 0 ${p.W} ${p.H}`, width: p.W, height: p.H, 'aria-hidden': 'true' },
    svg('defs', {}, svg('mask', { id: maska, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: p.W, height: p.H },
      svg('rect', { width: p.W, height: p.H, fill: '#fff' }), ...p.elementy.map((e) => ksztalt(e.strefa, { fill: '#000' })))),
    svg('g', { mask: `url(#${maska})` },
      svg('rect', { x: 4, y: 4, width: p.W - 8, height: 888, rx: 22, fill: OBUDOWA.ramka, stroke: OBUDOWA.krawedz, 'stroke-width': 6 }),
      svg('rect', { x: 40, y: 34, width: p.W - 80, height: 482, rx: 10, fill: OBUDOWA.plyta, stroke: OBUDOWA.szczelina, 'stroke-width': 4 }),
      svg('rect', { x: 44, y: 552, width: p.W - 88, height: 292, rx: 10, fill: OBUDOWA.plyta, stroke: OBUDOWA.szczelina, 'stroke-width': 4 })));
}
const pudelko = (o) => (o.t === 'rect' ? { x: o.x, y: o.y, w: o.w, h: o.h, rx: o.rx } : { x: o.cx - o.r, y: o.cy - o.r, w: 2 * o.r, h: 2 * o.r, rx: o.r });

// ------------------------------------------------------------------------------------------- elementy
// Przeciąganie wartości (suwak, fader, gałka): uchwyt idzie za palcem, puszczenie wysyła wartość.
function przeciagnij(el, isd, odczyt, podglad, koniec) {
  el.addEventListener('pointerdown', (ev0) => {
    ev0.stopPropagation();
    ev0.preventDefault();
    const b = el.getBoundingClientRect();
    let v = odczyt(ev0, ev0, b);
    isd.chwyt = true;
    podglad(v);
    const ruch = (ev) => { v = odczyt(ev, ev0, b); podglad(v); };
    const pusc = () => {
      window.removeEventListener('pointermove', ruch);
      window.removeEventListener('pointerup', pusc);
      window.removeEventListener('pointercancel', pusc);
      isd.chwyt = false;
      koniec(v);
    };
    window.addEventListener('pointermove', ruch);
    window.addEventListener('pointerup', pusc);
    window.addEventListener('pointercancel', pusc);
  });
}
const klamra = (v) => Math.min(1, Math.max(0, v));

function element(p, e, spec, isd, info, odswiez) {
  const b = pudelko(e.strefa);
  const kluczL = `${p.id}|${e.kod}`;
  const lok = isd.lok.get(kluczL) || { wl: false, poz: 0.5, otwarta: 0 };
  isd.lok.set(kluczL, lok);
  const bezMechaniki = !spec;
  const el = h('div.isd-el.isd-' + e.r, { style: `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;border-radius:${b.rx}px`,
    'data-kod': e.kod, title: `${e.kod} · ${e.opis}${bezMechaniki ? ' (bez mechaniki)' : ''}` });
  const opisz = () => info(`${e.kod} · ${e.opis}${spec?.etykieta ? ` — ${spec.etykieta}` : ''}${bezMechaniki ? ' · bez mechaniki (stan lokalny)' : ''}`);
  el.addEventListener('pointerenter', opisz);
  el.addEventListener('pointerdown', opisz);
  const klik = spec ? spec.klik : () => { lok.wl = !lok.wl; odswiez(); };
  const wl = spec ? !!spec.wl : lok.wl;
  const kolor = spec?.kolor || ZIELONY;

  switch (e.r) {
    case 'ekran': {
      const tresc = h('div.isd-ekran-tresc');
      if (spec?.ekran) tresc.append(spec.ekran());
      else tresc.append(h('div.isd-tekst-ekranu.przygaszony', e.opis, h('div', { style: 'margin-top:10px;opacity:.7' }, e.nowe ? 'nowe · bez mechaniki' : 'bez mechaniki')));
      el.append(tresc);
      break;
    }
    case 'suwak': case 'fader': {
      const v0 = spec ? (spec.zakres ? spec.zakres.max : spec.poz ?? 0) : lok.poz;
      const m = e.r === 'suwak' ? 22 : 14;
      const tor = h('div.isd-tor'), wyp = h('div.isd-tor-wyp'), uchwyt = h('div.isd-uchwyt');
      el.append(tor, wyp, uchwyt);
      const pokaz = (v) => {
        const yy = m + (1 - v) * (b.h - 2 * m);
        uchwyt.style.top = `${yy}px`;
        wyp.style.top = `${yy}px`;
        wyp.style.bottom = `${m}px`;
      };
      pokaz(v0);
      const ustaw = spec ? (spec.ustawZakres ? (v) => spec.ustawZakres(v, 'max') : spec.ustawPoz) : (v) => { lok.poz = v; odswiez(); };
      if (ustaw) przeciagnij(el, isd, (ev, _e0, r) => klamra(1 - ((ev.clientY - r.top) / r.height * b.h - m) / (b.h - 2 * m)), pokaz, (v) => ustaw(v));
      break;
    }
    case 'galka': {
      const v0 = spec ? spec.poz ?? 0 : lok.poz;
      const wsk = h('div.isd-galka-wsk');
      el.append(wsk);
      const pokaz = (v) => { wsk.style.transform = `rotate(${-135 + 270 * v}deg)`; };
      pokaz(v0);
      const ustaw = spec ? spec.ustawPoz : (v) => { lok.poz = v; odswiez(); };
      if (ustaw) przeciagnij(el, isd, (ev, e0) => klamra(v0 + (e0.clientY - ev.clientY) / 160), pokaz, (v) => ustaw(v));
      break;
    }
    case 'lampa': case 'klawisz': {
      el.classList.toggle('wl', wl);
      if (wl) el.style.setProperty('--kolor', kolor);
      if (klik) { el.classList.add('klikalny'); el.addEventListener('click', (ev) => { ev.stopPropagation(); klik(ev); }); }
      break;
    }
    case 'przelacznik': {
      el.classList.toggle('wl', wl);
      el.append(h('div.isd-dzwignia'));
      if (klik) { el.classList.add('klikalny'); el.addEventListener('click', (ev) => { ev.stopPropagation(); klik(ev); }); }
      break;
    }
    // Osłonięte: pierwsze dotknięcie podnosi osłonę (na 5 s), dopiero drugie działa.
    case 'oslona': case 'przelacznikZ': case 'czerwony': {
      const oslonieta = e.r !== 'czerwony';
      const otwarta = !oslonieta || Date.now() - lok.otwarta < 5000;
      el.classList.toggle('otwarta', otwarta);
      el.classList.toggle('wl', wl);
      if (e.r === 'przelacznikZ') el.append(h('div.isd-dzwignia'));
      else el.append(h('div.isd-czerwony-przycisk'));
      if (oslonieta) el.append(h('div.isd-pokrywa'));
      el.classList.add('klikalny');
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (oslonieta && !(Date.now() - lok.otwarta < 5000)) {
          lok.otwarta = Date.now();
          el.classList.add('otwarta');
          setTimeout(() => { if (Date.now() - lok.otwarta >= 5000) el.classList.remove('otwarta'); }, 5100);
          return;
        }
        lok.otwarta = 0;
        if (klik) klik(ev);
      });
      break;
    }
  }
  return el;
}

// ------------------------------------------------------------------------------------------- scena
function style() {
  if (document.getElementById('isd-style')) return;
  document.head.append(h('style', { id: 'isd-style' }, `
.isd-scena { position: relative; width: 100%; height: var(--pulpit-h, 70vh); overflow: hidden; user-select: none; -webkit-user-select: none;
  touch-action: none; cursor: grab; border-radius: 8px;
  background: radial-gradient(ellipse at 50% 20%, #0c1a2c 0, #04070d 60%, #020305 100%); }
.isd-scena.ciagnie { cursor: grabbing; }
.isd-swiat { position: absolute; left: 0; top: 0; will-change: transform; }
.isd-sciana { position: absolute; left: 0; bottom: 0; background-repeat: repeat-x; background-position: center bottom; pointer-events: none; }
.isd-miejsce { position: absolute; top: 0; filter: drop-shadow(0 10px 30px rgba(0,0,0,.7)); }
.isd-pulpit { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
.isd-obudowa { position: absolute; left: 0; top: 0; pointer-events: none; }
.isd-el { position: absolute; box-sizing: border-box; overflow: hidden; background: ${CIEMNY}; }
.isd-el.klikalny { cursor: pointer; }
.isd-ekran { background: ${EKRAN_TLO}; }
.isd-ekran-tresc { position: absolute; inset: 14px; overflow: hidden; container-type: inline-size; border-radius: 12px; }
.isd-ekran-tresc > canvas { width: 100%; height: 100%; object-fit: contain; }
.isd-tekst-ekranu { font-family: var(--czcionka); color: #9fe8c8; font-size: 17px; line-height: 1.3; padding: 10px; }
.isd-tekst-ekranu.przygaszony { color: ${ZIELONY}88; text-align: center; display: grid; place-content: center; height: 100%; box-sizing: border-box; }
.isd-bilans-wiersz { display: grid; grid-template-columns: 90px 1fr 46px; gap: 8px; align-items: center; margin: 7px 0; }
.isd-bilans-pasek { height: 16px; background: #0c1d16; border: 1px solid #1f4a33; }
.isd-bilans-pasek > div { height: 100%; }
.isd-bilans-wiersz b { text-align: right; }
.isd-suwak, .isd-fader { background: #151b1f; cursor: ns-resize; }
.isd-tor { position: absolute; left: 50%; top: 22px; bottom: 22px; width: 14px; transform: translateX(-50%); background: #0a2414; }
.isd-fader .isd-tor { top: 14px; bottom: 14px; width: 6px; background: #05080a; }
.isd-tor-wyp { position: absolute; left: 50%; width: 14px; transform: translateX(-50%); background: ${ZIELONY}; box-shadow: 0 0 10px ${ZIELONY}88; }
.isd-fader .isd-tor-wyp { width: 4px; background: #ffb347; box-shadow: none; }
.isd-uchwyt { position: absolute; left: 2px; right: 2px; height: 24px; transform: translateY(-50%); border-radius: 3px;
  background: linear-gradient(180deg, #8a959d, #4c565d); border: 1px solid #0b1013; box-shadow: 0 2px 5px rgba(0,0,0,.7); }
.isd-galka { background: radial-gradient(circle at 40% 35%, #3a454c, #1c2328 70%); cursor: ns-resize; border-radius: 50% !important; }
.isd-galka-wsk { position: absolute; left: 50%; top: 4px; bottom: 50%; width: 3px; margin-left: -1.5px; background: #cfd8dc; transform-origin: 50% 100%; }
.isd-lampa { border-radius: 50% !important; background: radial-gradient(circle at 40% 35%, #1d4a2c, #0a1f12); transition: background .15s, box-shadow .15s; }
.isd-lampa.wl { background: radial-gradient(circle at 40% 35%, #fff 0, var(--kolor, ${ZIELONY}) 45%, var(--kolor, ${ZIELONY}) 100%);
  box-shadow: 0 0 10px var(--kolor, ${ZIELONY}), inset 0 0 6px rgba(0,0,0,.4); }
.isd-klawisz { background: linear-gradient(180deg, #1d4a2c, #0d2416); transition: transform .06s, background .15s; }
.isd-klawisz.wl { background: linear-gradient(180deg, #b9ffd0, var(--kolor, ${ZIELONY})); box-shadow: 0 0 12px var(--kolor, ${ZIELONY}); }
.isd-el.klikalny:active { transform: translateY(2px) scale(.95); filter: brightness(1.4); }
.isd-przelacznik, .isd-przelacznikZ { background: #0d1316; }
.isd-dzwignia { position: absolute; left: 6px; right: 6px; height: 32px; bottom: 6px; background: #1d4a2c; border-radius: 2px; transition: bottom .12s, background .12s; }
.isd-el.wl .isd-dzwignia { bottom: calc(100% - 38px); background: ${ZIELONY}; box-shadow: 0 0 8px ${ZIELONY}; }
.isd-przelacznikZ { background: repeating-linear-gradient(45deg, #c9a227 0 10px, #1a1a1a 10px 20px); }
.isd-przelacznikZ .isd-dzwignia { left: 18px; right: 18px; height: 50px; bottom: 30px; }
.isd-przelacznikZ.wl .isd-dzwignia { bottom: calc(100% - 92px); }
.isd-oslona { background: #1c2328; }
.isd-oslona::before { content: ''; position: absolute; left: 50%; top: 4px; width: 20px; height: 20px; margin-left: -10px; border-radius: 50%;
  background: #5a1512; }
.isd-oslona.wl::before { background: #ff3b30; box-shadow: 0 0 10px #ff3b30; }
.isd-czerwony-przycisk { position: absolute; left: 50%; top: 50%; width: 38px; height: 38px; margin: -19px 0 0 -19px; border-radius: 50%;
  background: radial-gradient(circle at 40% 35%, #ff8a80, #e53935 45%, #8e1c1a); box-shadow: 0 3px 6px rgba(0,0,0,.6); }
.isd-oslona .isd-czerwony-przycisk { top: 62%; }
.isd-czerwony { background: #1c2328; }
.isd-czerwony.wl .isd-czerwony-przycisk { box-shadow: 0 0 14px #ff3b30; }
.isd-pokrywa { position: absolute; left: 0; right: 0; bottom: 0; top: 30px; transform-origin: 50% 0; transition: transform .25s ease-out;
  background: linear-gradient(180deg, rgba(220,60,50,.55), rgba(140,30,25,.75)); border: 2px solid #d32f2f; box-sizing: border-box; border-radius: 4px; }
.isd-przelacznikZ .isd-pokrywa { top: 0; background: linear-gradient(180deg, rgba(211,47,47,.7), rgba(120,20,20,.8)); }
.isd-el.otwarta .isd-pokrywa { transform: perspective(200px) rotateX(75deg); }
.isd-tytul { position: absolute; left: 12px; top: 10px; z-index: 3; pointer-events: none; font-family: var(--czcionka); font-size: 12px;
  letter-spacing: .16em; color: #4de2c9; text-shadow: 0 1px 3px #000; text-transform: uppercase; }
.isd-info { position: absolute; left: 50%; bottom: 10px; transform: translateX(-50%); z-index: 3; max-width: min(760px, 86%); pointer-events: none;
  padding: 6px 12px; border: 1px solid rgba(77,226,201,.4); border-radius: 6px; background: rgba(5,8,10,.85); color: #cfe;
  font-family: var(--czcionka); font-size: 12px; line-height: 1.35; text-align: center; }
.isd-info:empty { display: none; }
.isd-strzalka { position: absolute; top: 50%; z-index: 4; transform: translateY(-50%); display: flex; flex-direction: column; align-items: center; gap: 4px;
  width: 40px; padding: 14px 0; border: 1px solid rgba(77,226,201,.45); background: rgba(5,8,10,.72); color: #4de2c9; cursor: pointer;
  opacity: .8; transition: opacity .15s, background .15s; font-family: var(--czcionka); }
.isd-strzalka:hover { opacity: 1; background: rgba(77,226,201,.18); }
.isd-strzalka b { font-size: 30px; line-height: 1; }
.isd-strzalka span { font-size: 10px; letter-spacing: .08em; }
.isd-strzalka.lewa { left: 0; border-left: 0; border-radius: 0 10px 10px 0; }
.isd-strzalka.prawa { right: 0; border-right: 0; border-radius: 10px 0 0 10px; }
`));
}

// Scena jednego pulpitu. Element sceny jest trwały (st.isd), więc przesunięcie widoku i przeciągany suwak przeżywają
// odświeżenie stanu; przy każdym wywołaniu przerysowuje się tylko pulpit.
// opcje: { id, s, st, akcje, zmien(kierunek) | null }
export function scenaISD({ id, s, st, akcje, zmien = null }) {
  style();
  const p = pulpitISD(id);
  const isd = (st.isd ||= { lok: new Map(), pan: {}, chwyt: false, scena: null });
  if (!isd.scena) isd.scena = budujScene(isd);
  const sc = isd.scena;
  sc.ustaw(p, s, st, akcje, zmien);
  return sc.el;
}

function budujScene(isd) {
  const el = h('div.isd-scena');
  const swiat = h('div.isd-swiat');
  const sciana = h('div.isd-sciana', { style: `background-image:url("${SCIANA}")` });
  const miejsce = h('div.isd-miejsce');
  const tytul = h('div.isd-tytul');
  const info = h('div.isd-info');
  const lewa = h('button.isd-strzalka.lewa', { type: 'button', title: 'Poprzedni pulpit' });
  const prawa = h('button.isd-strzalka.prawa', { type: 'button', title: 'Następny pulpit' });
  swiat.append(sciana, miejsce);
  el.append(swiat, tytul, info, lewa, prawa);
  let p = null, k = 1, zmien = null, dane = null, zegarInfo = null;
  const pan = () => (isd.pan[p.id] ||= { x: null, y: 0 });   // w jednostkach płyty

  function uloz() {
    if (!p) return;
    const vw = el.clientWidth, vh = el.clientHeight;
    if (!vw || !vh) return;
    k = (2 * vh) / p.H;
    const pw = p.W * k, ph = p.H * k, sw = Math.max(vw, pw);
    swiat.style.width = `${sw}px`;
    swiat.style.height = `${ph}px`;
    sciana.style.width = `${sw}px`;
    sciana.style.height = `${ph * SCIANA_WYS}px`;
    sciana.style.backgroundSize = `auto ${ph * SCIANA_WYS}px`;
    miejsce.style.left = `${(sw - pw) / 2}px`;
    miejsce.style.width = `${pw}px`;
    miejsce.style.height = `${ph}px`;
    const pl = miejsce.firstChild;
    if (pl) pl.style.transform = `scale(${k})`;
    przesun(0, 0);
  }
  function przesun(dx, dy) {
    const v = pan();
    const vw = el.clientWidth, vh = el.clientHeight, sw = Math.max(vw, p.W * k), ph = p.H * k;
    let x = v.x == null ? (sw - vw) / 2 : v.x * k + dx, y = v.y * k + dy;
    x = Math.min(Math.max(0, sw - vw), Math.max(0, x));
    y = Math.min(Math.max(0, ph - vh), Math.max(0, y));
    v.x = x / k;
    v.y = y / k;
    swiat.style.transform = `translate(${-x}px, ${-y}px)`;
  }
  const pokazInfo = (t) => {
    info.textContent = t;
    clearTimeout(zegarInfo);
    zegarInfo = setTimeout(() => { info.textContent = ''; }, 6000);
  };

  // Przesuwanie widoku: wciśnięta mysz / palec poza elementami, kółko myszy (z Shift — na boki).
  el.addEventListener('pointerdown', (ev0) => {
    // ekran bez przycisków też przesuwa widok; elementy do klikania i przeciągania — nie
    if (ev0.button > 0 || ev0.target.closest('.klikalny, .isd-suwak, .isd-fader, .isd-galka, .isd-strzalka, button, [role=button]')) return;
    let px = ev0.clientX, py = ev0.clientY;
    el.classList.add('ciagnie');
    const ruch = (ev) => { przesun(px - ev.clientX, py - ev.clientY); px = ev.clientX; py = ev.clientY; };
    const pusc = () => {
      el.classList.remove('ciagnie');
      window.removeEventListener('pointermove', ruch);
      window.removeEventListener('pointerup', pusc);
      window.removeEventListener('pointercancel', pusc);
    };
    window.addEventListener('pointermove', ruch);
    window.addEventListener('pointerup', pusc);
    window.addEventListener('pointercancel', pusc);
  });
  el.addEventListener('wheel', (ev) => {
    if (ev.defaultPrevented) return;   // ekran z własnym powiększaniem kółkiem
    ev.preventDefault();
    przesun(ev.shiftKey ? ev.deltaY : ev.deltaX, ev.shiftKey ? 0 : ev.deltaY);
  }, { passive: false });
  lewa.addEventListener('click', () => zmien?.(-1));
  prawa.addEventListener('click', () => zmien?.(1));
  const ro = new ResizeObserver(() => { if (el.isConnected) uloz(); });
  ro.observe(el);

  function rysuj() {
    if (isd.chwyt) return;   // przeciągany suwak — przerysowanie po puszczeniu (następny odczyt stanu)
    const { s, st, akcje } = dane;
    const spec = specyfikacje(p, s, st, akcje);
    const pl = h('div.isd-pulpit', { style: `width:${p.W}px;height:${p.H}px;transform:scale(${k})` });
    for (const e of p.elementy) pl.append(element(p, e, spec[e.kod] || null, isd, pokazInfo, rysuj));
    pl.append(obudowa(p));
    miejsce.replaceChildren(pl);
  }

  return {
    el,
    ustaw(nowy, s, st, akcje, zm) {
      const inny = nowy !== p;
      p = nowy;
      zmien = zm;
      dane = { s, st, akcje };
      tytul.textContent = `${p.id} · ${p.nazwa}`;
      const kol = OBCHOD_ISD, i = kol.indexOf(p.id);
      const sasiad = (d) => kol[(i + d + kol.length) % kol.length];
      lewa.hidden = prawa.hidden = !zm;
      lewa.replaceChildren(h('b', '‹'), h('span', sasiad(-1)));
      prawa.replaceChildren(h('b', '›'), h('span', sasiad(1)));
      if (inny) info.textContent = '';
      rysuj();
      if (inny) requestAnimationFrame(uloz); else uloz();
    },
  };
}
