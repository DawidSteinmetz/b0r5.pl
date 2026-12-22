// Konsole mostka w symulacji: pulpit rysowany z tych samych układów co arkusz i wydruk (pulpity_uklady.js, siatka 13×9),
// przyciski i ekrany podpięte pod stan bitwy (api/?a=bitwa_stan). Element bez mechaniki jest przygaszony.
// Warstwy (PULPITY.md 6): 1 — kontrolki i ekrany (bez napisów), 2 — teksty w kroju datapada (var(--czcionka)), więc
// przełącznik alfabetu (łaciński / Aurebesh) zmienia wszystkie napisy pulpitu naraz.
// Wygląd jak wzór assets/wnetrza/isd-konsola-*.svg: metalowa płyta z nitami, ciemne przyciski z ramką i lampką w kolorze
// typu (PULPITY.md: czerwony wzmocnij, żółty suwak, zielony synchronizacja, niebieski urządzenie, biały polecenie),
// ekrany w ramkach. Siatki żył (60×60) — lampki z minimalnymi przerwami (prototyp konsoli osłon).

import { h } from '../rdzen/narzedzia.js';
import { UKLADY, KOLORY, FORMATY, UZBROJENIE } from './pulpity_uklady.js';
import { SCHEMAT_ISD, PUNKTY_ISD, DZIALKA_DOL } from './schemat_isd.js';

// Pulpity z mechaniką (pozostałe rysują się z samym układem). Kolejność = kolejność zakładek.
export const KONSOLE = ['Radar', 'Sensory', 'Osłony', 'Reaktory', 'Turbolasery', 'Silniki', 'Nawigacja', 'Kontrola ognia', 'Grawitacja',
  'Myśliwce', 'Klucz', 'Eskadra'];
export const pulpityKlasy = (klasa) => Object.keys(UKLADY[klasa] || {});
const NS = 'http://www.w3.org/2000/svg';
const ZASIEG_SENSOROW_KM = 200; // jak automatyczne osłony w silniku (STALE zasieg_sensorow_km)
// Radar: do 12 km obraz na bieżąco, 12–60 km echo odświeżane przejściem wiązki. Sensory: od 60 km wzwyż, też wiązką.
const RADAR_BLISKI_KM = 12, RADAR_KM = 60, TEMPO_SKANU_S = 6;
// TIE bez sensorów dalekiego zasięgu (dane/maszyny.py BEZ_SENSOROW): własny radar 5 km, dalej dane z radaru okrętu matki.
const BEZ_SENSOROW = ['TIE_LN', 'TIE_IN', 'TIE_SA'], RADAR_WLASNY_KM = 5;
const kosztSensorow = (km) => Math.round(0.245 * (km / 1000) ** 1.618 * 100) / 100; // jak bitwa_koszt_sensorow()
const ZASIEG_OGNIA_KM = 3;
const WLASNY = '#9fb4c8', OBCY = '#ff6b55';
const CZCIONKA = 'font-family:var(--czcionka)';

const svg = (tag, at = {}, tekst) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(at)) e.setAttribute(k, v);
  if (tekst != null) e.textContent = tekst;
  return e;
};
const rad = (d) => (d * Math.PI) / 180;
const odl = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const mmss = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
// Skala bitwy (jak api/bitwa_silnik.php BITWA_SKALA_KM): pozycje i prędkości w widoku są w jednostkach bitwy
// (1 = 10 000 km, prędkość — jednostki na sekundę); opisy na pulpitach pokazują prawdziwe kilometry.
export const SKALA_KM = 10000;
const tys = (x) => String(Math.round(x)).replace(/\B(?=(\d{3})+$)/g, ' ');
const kmRealne = (x) => (x >= 1e9 ? `${(x / 1.496e8).toFixed(1).replace('.', ',')} AU` : x >= 1e6 ? `${(x / 1e6).toFixed(x >= 1e7 ? 0 : 1).replace('.', ',')} mln`
  : x >= 10 ? tys(x) : x.toFixed(1).replace('.', ','));
// Odległość w jednostkach bitwy → tekst w km (bez jednostki „km” — dopisuje wywołujący).
const km = (d) => (d < 0 ? '−' : '') + kmRealne(Math.abs(d) * SKALA_KM);
// Prędkość (jednostki bitwy / s) → „1 234 km/s”.
const kms = (v) => `${tys(Math.max(0, v) * SKALA_KM)} km/s`;
// Promienie okręgów zostają dokładne (rysunek w skali); zaokrągla się tylko opis.
const zaokr = (r) => r;
const opisOdl = (r) => `${km(r)} km`;

// Sylwetki z góry: małe rozmiary — wektorowy obrys (piksele obrazów wzorcowych, sprowadzone do długości 1, dziób
// w górę); od 40 px — pełny rysunek z assets/sylwetki (niżej).
const SYLWETKI = {
  ISD_I: {
    transform: 'rotate(-90) scale(0.000971) translate(-535 -298)',
    obrys: 'M1050 298 L75 585 L62 560 L60 470 L22 470 L22 355 L60 355 L60 315 L20 315 L20 281 L60 281 L60 245 L22 245 L22 130 L60 130 L60 38 L75 12 Z',
  },
  MC80: {
    transform: 'rotate(90) scale(0.00297) translate(-172 -63)',
    obrys: 'M5 68 C20 55 50 42 90 34 C140 24 190 20 230 18 L262 10 C285 3 305 0 322 2 L330 8 C318 16 300 26 292 36 L338 44 C342 60 342 72 338 84 '
      + 'L292 92 C300 100 318 110 330 118 L322 124 C305 125 285 122 262 115 L230 107 C190 106 140 102 90 92 C50 84 20 78 5 72 Z',
  },
};
const LINIA = { fill: 'none', stroke: '#0b1013', 'vector-effect': 'non-scaling-stroke' };

// Pełne rysunki z góry (assets/sylwetki, z obrazów od użytkownika: dziób w górę, przezroczyste tło, odcienie szarości):
// okręt zawsze rysuje się obrazem zabarwionym kolorem strony (białe pola → kolor, czarne linie zostają): do 200 px
// długości — wersja 200 px (_maly), większy — pełna rozdzielczość. proporcja = szerokość / długość obrazu.
const RYSUNKI = {
  ISD_I: { href: SCHEMAT_ISD.gora, maly: SCHEMAT_ISD.gora_maly, dol: SCHEMAT_ISD.dol, dol_maly: SCHEMAT_ISD.dol_maly, proporcja: SCHEMAT_ISD.proporcja },
  MC80: { href: new URL('../../assets/sylwetki/mc80.png', import.meta.url).href, maly: new URL('../../assets/sylwetki/mc80_maly.png', import.meta.url).href, proporcja: 383 / 1008 },
};
function zabarwienie(kolor) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(kolor.slice(i, i + 2), 16) / 255);
  const id = 'barwa-' + kolor.replace(/\W/g, '');   // stały: rysunek bez zmian nie różni się od poprzedniego
  const f = svg('filter', { id, 'color-interpolation-filters': 'sRGB' });
  const w = (c) => `${(c * 0.3).toFixed(3)} ${(c * 0.59).toFixed(3)} ${(c * 0.11).toFixed(3)} 0 0`;
  f.append(svg('feColorMatrix', { type: 'matrix', values: `${w(r)} ${w(g)} ${w(b)} 0 0 0 1 0` }));
  return [id, f];
}

// rozmiar 1 — sam rysunek w pełnej rozdzielczości, skalę nadaje wywołujący; widok 'dol' — okręt od spodu (gdy jest rysunek).
export function sylwetka(profil, kolor, rozmiar, widok = 'gora') {
  const s = SYLWETKI[profil], rys = RYSUNKI[profil];
  const g = svg('g', { transform: `scale(${rozmiar})` });
  if (!s) { g.append(svg('path', { d: 'M0 -0.5 L0.3 0.5 L-0.3 0.5Z', fill: kolor })); return g; }
  if (rys) {
    const [id, filtr] = zabarwienie(kolor);
    const defs = svg('defs');
    defs.append(filtr);
    g.append(defs, svg('image', { href: rozmiar > 200 || rozmiar === 1 ? (widok === 'dol' && rys.dol) || rys.href : (widok === 'dol' && rys.dol_maly) || rys.maly, x: -rys.proporcja / 2, y: -0.5, width: rys.proporcja, height: 1,
      preserveAspectRatio: 'none', filter: `url(#${id})`, style: 'image-rendering:auto' }));
  } else {
    const r = svg('g', { transform: s.transform });
    r.append(svg('path', { d: s.obrys, ...LINIA, fill: kolor, 'fill-opacity': 0.92, 'stroke-width': 0.8 }));
    g.append(r);
  }
  if (rozmiar >= 60) g.append(rozstawienie(profil, rozmiar));
  return g;
}

// Rozstawienie uzbrojenia i urządzeń na kadłubie (dane/uzbrojenie.py, rysunek ISD): turbolasery i obrona punktowa —
// czerwone, jony — niebieskie, generatory osłon — żółte, radar i sensory — brązowe, silniki — białe.
const KOLOR_PUNKTU = { turbolaser: '#ff2020', pd: '#ff2020', jon: '#2848ff', oslona: '#ffe000', sensory: '#8b4513', silnik: '#ffffff' };
const PROMIEN_PUNKTU = { turbolaser: 0.018, pd: 0.005, jon: 0.007, oslona: 0.02, sensory: 0.015, silnik: 0.015 };
function rozstawienie(profil, rozmiar) {
  const g = svg('g');
  // ISD: broń i urządzenia w miejscach ze schematu (schemat_isd.js), działka — z danych silnika walki, bez tych od spodu
  const punkty = profil === 'ISD_I' ? [...(UZBROJENIE[profil] || []).filter((u) => u[1] === 'pd' && !DZIALKA_DOL.has(u[0])),
    ...PUNKTY_ISD.filter((p) => p.widok !== 'dol' && KOLOR_PUNKTU[p.rodzaj]).map((p) => [0, p.rodzaj, p.x, p.y])] : UZBROJENIE[profil] || [];
  // obrona punktowa: linia wzdłuż burt (kropki działek dopiero przy dużym przybliżeniu); ISD ma działka na całym kadłubie — same kropki
  for (const strona of profil === 'ISD_I' ? [] : [-1, 1]) {
    const pd = punkty.filter((u) => u[1] === 'pd' && Math.sign(u[2]) === strona);
    if (pd.length > 1) g.append(svg('polyline', { points: pd.map((u) => `${u[2]},${u[3]}`).join(' '), fill: 'none', stroke: KOLOR_PUNKTU.pd, 'stroke-width': 0.006 }));
  }
  for (const [, rodzaj, x, y] of punkty) {
    if (rodzaj === 'pd' && rozmiar < 250) continue;
    g.append(svg('circle', { cx: x, cy: y, r: PROMIEN_PUNKTU[rodzaj], fill: KOLOR_PUNKTU[rodzaj], stroke: '#000', 'stroke-width': 0.003 }));
  }
  return g;
}

// Stan konsoli trzymany między odświeżeniami (filtry, skala, ślady, zaznaczenie).
export function nowyStanKonsol() {
  return {
    skala: 30, filtry: { wlasne: true, obce: true, klucze: true, okrety: true, pociski: true, nieznane: true },
    sektor: null, tory: true, prognozy: false, oznaczony: null, sledzony: null, zamrozony: false, slady: new Map(),
    progZblizenia: 30, progKolizji: 10, tempo: 6, syncSensory: false, syncNawigacja: false,
    grupa: null, skan: true, kontaktyNormalne: true,
    echo: {}, hzPamiec: new Map(), zmarszczki: new Map(), sladyNad: true,
    zoom: {}, hzCel: {}, klucz: null, wybranyKlucz: null, rozkazMysliwcow: 'atak', eskadra: 1, skalaNaw: 500, skalaKlucza: 10, celNaw: null,
  };
}

// Ekran z powiększaniem: + i − w rogu (×2) oraz kółko myszy (×1,4 na ząbek), od ×1/16 do ×10 000 — przy skali 50 km
// to ok. 5 m na promień ekranu, więc widać manewry krążownika i kluczy tuż przy burcie. rysuj(zoom) zwraca SVG.
function powiekszany(st, akcje, id, rysuj) {
  const z = st.zoom[id] || 1;
  const ustaw = (nowy) => { st.zoom[id] = Math.min(10000, Math.max(0.0625, nowy)); akcje.odswiez(); };
  const przycisk = (znak, mnoznik) => h('button', { type: 'button', style: 'width:26px;height:26px;padding:0;border:1px solid rgba(77,226,201,.6);border-radius:4px;'
    + 'background:rgba(11,16,18,.85);color:#4de2c9;font-size:16px;line-height:1;cursor:pointer', 'aria-label': znak === '+' ? 'Przybliż' : 'Oddal',
    onclick: (ev) => { ev.stopPropagation(); ustaw(z * mnoznik); } }, znak);
  const el = h('div', { style: 'position:relative;width:100%;height:100%' }, rysuj(z),
    h('div', { style: 'position:absolute;right:4px;top:4px;display:flex;flex-direction:column;gap:3px' }, przycisk('+', 2), przycisk('−', 0.5)),
    z !== 1 ? h('div', { style: `position:absolute;left:5px;top:4px;color:#4de2c9;font-size:11px;${CZCIONKA}` }, `×${z >= 100 ? Math.round(z) : z >= 1 ? z.toFixed(1) : z.toFixed(2)}`) : null);
  el.addEventListener('wheel', (ev) => { ev.preventDefault(); ustaw(z * (ev.deltaY < 0 ? 1.4 : 1 / 1.4)); }, { passive: false });
  return el;
}

// Lampa klucza (PULPITY.md 1b): kolor tła, kolor napisu, opis stanu.
const LAMPA = { hangar: ['#2a2a80', '#fff', 'hangar'], gotowy: ['#6666ff', '#fff', 'gotowy'], w_locie: ['#66ccff', '#000', 'w locie'],
  powrot: ['#66ccff', '#000', 'powrót'], stracony: ['#999999', '#000', 'stracony'] };
const opisLampy = (k) => (k.stan === 'hangar' && k.start_za_s != null ? `start ${mmss(k.start_za_s)}` : (LAMPA[k.stan] || LAMPA.hangar)[2]);

// Ślady pozycji (do torów na radarze): ostatnie 40 odczytów każdego obiektu.
export function zapiszSlady(st, s) {
  if (st.zamrozony) return;
  for (const o of [...s.jednostki.map((j) => ['j' + j.id, j]), ...s.klucze.filter((k) => k.stan === 'w_locie').map((k) => ['k' + k.id, k])]) {
    const lista = st.slady.get(o[0]) || [];
    const ost = lista[lista.length - 1];
    if (!ost || ost[0] !== o[1].x || ost[1] !== o[1].y) lista.push([o[1].x, o[1].y]);
    if (lista.length > 40) lista.shift();
    st.slady.set(o[0], lista);
  }
}

// Zegar ekranów: stoi w pauzie i po końcu symulacji (wiązki i ruch zamierają) i rusza od miejsca zatrzymania.
// ruchStoi — także w przygotowaniu (silnik jeszcze nie liczy), więc kontakty nie odpływają z przewidywania.
function ustawZegar(st, s) {
  const teraz = Date.now();
  const stoi = !!s.pauza || ['zakonczona', 'anulowana'].includes(s.status);
  if (stoi && st.stoiOd == null) st.stoiOd = teraz;
  if (!stoi && st.stoiOd != null) { st.przesuniecie = (st.przesuniecie || 0) + teraz - st.stoiOd; st.stoiOd = null; }
  st.wiazkaStoi = stoi;
  st.ruchStoi = stoi || s.status === 'przygotowanie';
}
const zegar = (st) => ((st.stoiOd ?? Date.now()) - (st.przesuniecie || 0)) / 1000;

// Echo przy przejściu wiązki: kontakt w strefie (wStrefie) jest widoczny w pozycji z chwili, gdy wiązka (obrót co tempo
// sekund) ostatnio przeszła nad jego namiarem; poza strefą znika przy kolejnym przejściu. Pamięć osobna dla każdej wiązki.
const idObiektu = (o) => ('nr' in o ? 'k' : 'j') + o.id;
const namiarOd = (srodek, o) => ((Math.atan2(o.x - srodek.x, o.y - srodek.y) * 180) / Math.PI + 360) % 360;
function echo(st, kanal, srodek, obiekty, tempo, wStrefie) {
  const teraz = zegar(st);
  const kat = ((teraz % tempo) / tempo) * 360;
  const pam = (st.echo[kanal] ||= { kat: null, t: 0, obiekty: new Map() });
  const calyObrot = pam.kat === null || teraz - pam.t >= tempo;
  const omiecione = (b) => calyObrot || (b - pam.kat + 360) % 360 <= (kat - pam.kat + 360) % 360;
  const obecne = new Map(obiekty.map((o) => [idObiektu(o), o]));
  for (const [id, o] of obecne) {
    if (!omiecione(namiarOd(srodek, o))) continue;
    if (wStrefie(o)) pam.obiekty.set(id, { ...o, statyczny: true });
    else pam.obiekty.delete(id);
  }
  for (const [id, o] of pam.obiekty) if (!obecne.has(id) && omiecione(namiarOd(srodek, o))) pam.obiekty.delete(id);
  pam.kat = kat;
  pam.t = teraz;
  return [...pam.obiekty.values()];
}

// Własna jednostka konsoli: okręt strony graczy (strona kluczy bez AI), inaczej pierwszy.
export function wlasna(s) {
  return s.jednostki.find((j) => s.klucze.some((k) => !k.ai && k.strona === j.strona)) || s.jednostki[0];
}

// Pozycja względem okrętu: namiar od dziobu (°, + w prawo) i burta.
function wzgledem(j, o) {
  const dx = o.x - j.x, dy = o.y - j.y, k = rad(j.kurs || 0);
  const wBok = dx * Math.cos(k) - dy * Math.sin(k), wzdl = dx * Math.sin(k) + dy * Math.cos(k);
  return { namiar: Math.round((Math.atan2(wBok, wzdl) * 180) / Math.PI), burta: wBok >= 0 ? 'prawa' : 'lewa', d: Math.hypot(dx, dy) };
}

const stopienWGore = (stopnie, hz) => stopnie.find((x) => x >= hz) ?? stopnie[stopnie.length - 1];

// ------------------------------------------------------------------------------------------- rysownik pulpitu
// Dwie siatki o tej samej geometrii: warstwa kontrolek (kolory, ekrany, kliknięcia) i nad nią warstwa tekstów.
const BLACHA = '#262d33', SZCZELINA = '#14181b', KRAWEDZ = '#56626b', EKRAN_RAMA = '#11181b', EKRAN_TLO = '#06121a', TURKUS = '#4de2c9';
// Kolor napisu na ciemnym przycisku (jaśniejszy odcień koloru typu, żeby był czytelny).
const TEKST_TYPU = { S: '#c9d1d6', R: '#ff8a80', Y: '#ffff99', G: '#99ff99', B: '#aab0ff', W: '#e8eef0' };
// Każdy element pulpitu coś robi. Bez mechaniki w symulacji — stan lokalny konsoli (przełącznik świeci w kolorze typu,
// przycisk sprężynowy wraca, suwak ma pozycję), zapamiętany na czas sesji przeglądarki; dymek mówi, że to bez wpływu na bitwę.
const LOKALNE = new Map();
let biezaceOdswiez = null;
const WCISNIETE = new Map();
const PRZELACZNIK_W = /^(tryb|filtr|pokaż|zamroź|blokada|zakłócenia|zakłócanie|alarm|skanuj|załóż|przełącz|wybierz|sektor|skala|śledź|oznacz|kasuj)/i;
// Wysokość pulpitu liczona tylko z okna i pasków systemu (górny pasek, dolny dok), nigdy z treści nad pulpitem —
// komunikat, suwak czy zakładki nie zmieniają rozmiaru. --pulpit-h: zwykły widok (bez marginesów widoku),
// --pulpit-h-pelny: pełny ekran od dolnej krawędzi górnego paska do górnej krawędzi doku.
function zmierzMiejscePulpitu() {
  const pasek = document.getElementById('pasek'), dok = document.getElementById('dok');
  const widoczny = (el) => el && !el.hidden && getComputedStyle(el).display !== 'none';
  const gora = widoczny(pasek) ? Math.round(pasek.getBoundingClientRect().bottom) : 0;
  const dol = widoczny(dok) ? Math.round(dok.getBoundingClientRect().top) : window.innerHeight;
  const s = document.documentElement.style;
  s.setProperty('--pulpit-gora', `${gora}px`);
  s.setProperty('--pulpit-dol', `${Math.max(0, window.innerHeight - dol)}px`);
  s.setProperty('--pulpit-h', `${Math.max(200, dol - gora - 56)}px`);
  s.setProperty('--pulpit-h-pelny', `${Math.max(200, dol - gora - 12)}px`);
}
let mierzenieGotowe = false;
function mierzPulpit() {
  zmierzMiejscePulpitu();
  if (mierzenieGotowe) return;
  mierzenieGotowe = true;
  window.addEventListener('resize', zmierzMiejscePulpitu);
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(zmierzMiejscePulpitu);
    for (const id of ['pasek', 'dok']) { const el = document.getElementById(id); if (el) ro.observe(el); }
  }
  if (window.MutationObserver) {
    const mo = new MutationObserver(zmierzMiejscePulpitu);
    for (const id of ['pasek', 'dok']) { const el = document.getElementById(id); if (el) mo.observe(el, { attributes: true, attributeFilter: ['hidden', 'class'] }); }
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }
}

// Oprawa pulpitu (mostek i symulacja — ten sam układ): stała wielkość, komunikaty jako nakładka nad pulpitem
// (nie przesuwają go, znikają po kilku sekundach), przycisk pełnego ekranu w doku. Pełny ekran zakrywa zakładki
// i panele: pulpit wypełnia miejsce między górnym paskiem a dokiem.
const IKONA_PELNY = '<path d="M8 18V8h10M30 8h10v10M40 30v10H30M18 40H8V30"/>';
const IKONA_ZWYKLY = '<path d="M18 8v10H8M40 18H30V8M30 40V30h10M8 30h10v10"/>';
let pelnyEkranPulpitu = false;
// Telefon: przy wejściu na pełny ekran pulpitu prosimy też przeglądarkę o pełny ekran (znika pasek adresu).
// Wyjście z pulpitu go nie zamyka — system i tak trzyma datapad na pełnym ekranie.
function pelnyEkranUrzadzenia() {
  const el = document.documentElement;
  try { if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); } catch { /* np. Safari na iPhonie */ }
}
export function oprawaPulpitu(ctx) {
  styleAnimacji();
  mierzPulpit();
  const el = h('div.pulpit-oprawa');
  const nakladka = h('div.pulpit-oprawa-komunikat');
  // Strzałki (tylko na pełnym ekranie): poprzedni / następny pulpit bez wychodzenia z pełnego ekranu.
  let przelacz = null;
  const strzalka = (kierunek, znak, tytul) => h('button.pulpit-strzalka.' + (kierunek < 0 ? 'lewa' : 'prawa'),
    { type: 'button', title: tytul, 'aria-label': tytul, onclick: () => przelacz?.(kierunek) }, znak);
  const strzalki = [strzalka(-1, '‹', 'Poprzedni pulpit'), strzalka(1, '›', 'Następny pulpit')];
  // Na pełnym ekranie górny pasek i dok znikają — wyjście daje mały znaczek w rogu (i Escape).
  const wyjscie = h('button.pulpit-wyjdz', { type: 'button', title: 'Zamknij pełny ekran pulpitu', 'aria-label': 'Zamknij pełny ekran pulpitu',
    html: `<svg viewBox="0 0 48 48">${IKONA_ZWYKLY}</svg>`, onclick: () => ustawPelny(false) });
  let komunikatEl = null, zegarKomunikatu = null, obserwator = null, widoczna = false;
  let dodatkowe = [];   // ikonki aplikacji w doku widoczne tylko poza pełnym ekranem (np. „Nadaj uprawnienia” na mostku)
  const dok = () => ctx?.dok?.(widoczna ? [{ ikona: pelnyEkranPulpitu ? IKONA_ZWYKLY : IKONA_PELNY,
    tytul: pelnyEkranPulpitu ? 'Zamknij pełny ekran pulpitu' : 'Pulpit na pełny ekran', akcja: () => { if (!pelnyEkranPulpitu) pelnyEkranUrzadzenia(); ustawPelny(!pelnyEkranPulpitu); } },
  ...(pelnyEkranPulpitu ? [] : dodatkowe)] : null);
  const klawisz = (e) => { if (e.key === 'Escape' && pelnyEkranPulpitu) ustawPelny(false); };
  function ustawPelny(v) {
    pelnyEkranPulpitu = v;
    document.documentElement.classList.toggle('pulpit-pelny-ekran', v && widoczna);
    zmierzMiejscePulpitu();
    dok();
  }
  document.addEventListener('keydown', klawisz);
  return {
    el,
    // pełny ekran pulpitu z kodu (np. wejście na mostek); prawdziwy pełny ekran przeglądarki tylko, gdy pozwoli
    pelny(v) { if (v && !pelnyEkranPulpitu) pelnyEkranUrzadzenia(); ustawPelny(!!v); },
    // ikonki dla doku poza pełnym ekranem: [{ ikona (SVG 48×48), tytul, akcja }]
    ikony(lista) {
      const nowe = lista || [];
      if (nowe.length === dodatkowe.length && nowe.every((x, i) => x.tytul === dodatkowe[i].tytul)) { dodatkowe = nowe; return; }
      dodatkowe = nowe;
      dok();
    },
    // ekran: pulpit (konsola); komunikat: element komunikatów aplikacji — pokazywany jako nakładka; zmien(kierunek):
    // przejście do poprzedniego (−1) / następnego (+1) pulpitu — bez niego (jeden pulpit) strzałek nie ma.
    pokaz(ekran, komunikat, zmien = null) {
      przelacz = zmien;
      if (komunikat && komunikat !== komunikatEl) {
        komunikatEl = komunikat;
        obserwator?.disconnect();
        obserwator = new MutationObserver(() => {
          clearTimeout(zegarKomunikatu);
          if (komunikatEl.childNodes.length) zegarKomunikatu = setTimeout(() => komunikatEl.replaceChildren(), 6000);
        });
        obserwator.observe(komunikatEl, { childList: true });
      }
      // ten sam pulpit (scena ISD odświeża się w miejscu) — bez wyjmowania z DOM (mruganie, utrata przewinięcia)
      const dzieci = [ekran, nakladka, wyjscie, ...(zmien ? strzalki : [])];
      if (dzieci.length !== el.children.length || dzieci.some((d, i) => el.children[i] !== d)) el.replaceChildren(...dzieci);
      // tylko gdy jeszcze go tam nie ma (pokaz woła się co klatkę — wyjmowanie i wkładanie komunikatów co 50 ms)
      if (komunikatEl && nakladka.firstChild !== komunikatEl) nakladka.replaceChildren(komunikatEl);
      if (!widoczna) { widoczna = true; ustawPelny(pelnyEkranPulpitu); }
    },
    ukryj() {
      if (!widoczna) return;
      widoczna = false;
      document.documentElement.classList.remove('pulpit-pelny-ekran');
      dok();
    },
    zniszcz() {
      widoczna = false;
      obserwator?.disconnect();
      clearTimeout(zegarKomunikatu);
      document.removeEventListener('keydown', klawisz);
      document.documentElement.classList.remove('pulpit-pelny-ekran');
      ctx?.dok?.(null);
    },
  };
}

function styleAnimacji() {
  if (document.getElementById('pulpit-animacje')) return;
  document.head.append(h('style', { id: 'pulpit-animacje' }, `
.pp { transition: transform .09s ease-out, filter .15s; }
.pp.wl { transform: translateY(1px) scale(.985); }
.pp.wcisk { transform: translateY(2px) scale(.94); filter: brightness(1.45); transition: transform .04s, filter .04s; }
@keyframes pp-sprezyna { 0% { transform: translateY(2px) scale(.94); filter: brightness(1.6); } 100% { transform: none; filter: none; } }
@keyframes pp-zatrzask { 0% { transform: translateY(2px) scale(.94); filter: brightness(1.8); } 100% { transform: translateY(1px) scale(.985); filter: none; } }
.pp.sprezyna { animation: pp-sprezyna .32s ease-out both; }
.pp.zatrzask { animation: pp-zatrzask .32s ease-out both; }
.pulpit-oprawa { position: relative; display: grid; place-items: center; width: 100%; margin: 10px 0; }
.pulpit-oprawa-komunikat { position: absolute; top: 8px; left: 50%; transform: translateX(-50%); z-index: 8; width: max-content;
  max-width: min(640px, 92%); pointer-events: none; }
.pulpit-oprawa-komunikat:empty, .pulpit-oprawa-komunikat > :empty { display: none; }
.pulpit-oprawa-komunikat .komunikat { margin: 0; box-shadow: 0 4px 18px rgba(0,0,0,.6); background: rgba(10,17,20,.94); }
html.pulpit-pelny-ekran .pulpit-oprawa { position: fixed; left: 0; right: 0; top: var(--pulpit-gora, 0px); bottom: var(--pulpit-dol, 0px);
  z-index: 30; margin: 0; padding: 6px 40px; box-sizing: border-box; background: var(--tlo, #05080a); --pulpit-h: var(--pulpit-h-pelny); }
.pulpit-strzalka { display: none; position: absolute; top: 50%; transform: translateY(-50%); z-index: 9; width: 34px; height: 76px; padding: 0;
  border: 1px solid rgba(77,226,201,.45); background: rgba(5,8,10,.72); color: #4de2c9; font-size: 34px; line-height: 1; cursor: pointer;
  opacity: .75; transition: opacity .15s, background .15s; }
.pulpit-strzalka:hover, .pulpit-strzalka:active { opacity: 1; background: rgba(77,226,201,.18); }
.pulpit-strzalka.lewa { left: 0; border-left: 0; border-radius: 0 10px 10px 0; }
.pulpit-strzalka.prawa { right: 0; border-right: 0; border-radius: 10px 0 0 10px; }
html.pulpit-pelny-ekran .pulpit-strzalka { display: block; }
html.pulpit-pelny-ekran #pasek, html.pulpit-pelny-ekran #dok { display: none !important; }
html.pulpit-pelny-ekran .pulpit-oprawa { padding-top: max(6px, env(safe-area-inset-top)); padding-bottom: max(6px, env(safe-area-inset-bottom)); }
.pulpit-wyjdz { display: none; position: absolute; top: max(4px, env(safe-area-inset-top)); right: max(4px, env(safe-area-inset-right)); z-index: 10;
  width: 30px; height: 30px; padding: 5px; border: 1px solid rgba(77,226,201,.45); border-radius: 50%; background: rgba(5,8,10,.72);
  color: #4de2c9; cursor: pointer; opacity: .7; transition: opacity .15s, background .15s; }
.pulpit-wyjdz:hover, .pulpit-wyjdz:active { opacity: 1; background: rgba(77,226,201,.18); }
.pulpit-wyjdz svg { width: 100%; height: 100%; fill: none; stroke: currentColor; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
html.pulpit-pelny-ekran .pulpit-wyjdz { display: block; }`));
}

// Ruch uchwytów suwaków: wyświetlana pozycja jedzie do wartości docelowej ze stałą szybkością (pełna skala w 4 s,
// np. 3600 → 1800 Hz ok. 2 s), zamiast skakać. Stan trzymany poza DOM, bo pulpit przerysowuje się co odczyt —
// przerysowanie zaczyna od miejsca, w którym uchwyt akurat jest. Złapany uchwyt (chwyt) idzie za palcem.
const ANIM_SUWAKOW = new Map();
const SZYBKOSC_SUWAKA = 0.25;   // pełnej skali na sekundę
let PRZECIAGNIETO = 0, petlaSuwakow = null, czasSuwakow = 0;
function animSuwaka(klucz, cel) {
  let a = ANIM_SUWAKOW.get(klucz);
  if (!a) ANIM_SUWAKOW.set(klucz, a = { klucz, v: cel, cel, chwyt: false, rysuj: null });
  if (!a.chwyt) a.cel = cel;
  if (Math.abs(a.v - a.cel) > 1e-4 && !petlaSuwakow) { czasSuwakow = performance.now(); petlaSuwakow = requestAnimationFrame(krokSuwakow); }
  return a;
}
function krokSuwakow(t) {
  const dt = Math.min(0.1, Math.max(0, (t - czasSuwakow) / 1000));
  czasSuwakow = t;
  let ruch = false;
  for (const a of ANIM_SUWAKOW.values()) {
    if (a.chwyt || a.v === a.cel) continue;
    const d = a.cel - a.v, krok = SZYBKOSC_SUWAKA * dt;
    a.v = Math.abs(d) <= krok ? a.cel : a.v + Math.sign(d) * krok;
    a.rysuj?.();
    ruch = true;
  }
  petlaSuwakow = ruch ? requestAnimationFrame(krokSuwakow) : null;
}

function pulpit(klasa, nazwa, wiazania) {
  if (PRZECHWYC) return wiazania;   // wiazaniaKonsoli: same powiązania elementów, bez rysowania siatki
  const uklad = UKLADY[klasa]?.[nazwa];
  if (!uklad) return h('div.komunikat.blad', `Brak układu pulpitu ${nazwa} dla klasy ${klasa}.`);
  styleAnimacji();
  const [K, W] = FORMATY[klasa][nazwa];
  const geometria = `display:grid;grid-template-columns:repeat(${K},1fr);grid-template-rows:repeat(${W},1fr);gap:4px;padding:12px;box-sizing:border-box;`;
  const telefon = K < 13;
  const kiosk = document.documentElement.classList.contains('tryb-stanowiska');
  // Pulpit ma stałe proporcje siatki (K × W kwadratowych komórek) i stałą wielkość: cała szerokość albo wysokość
  // miejsca między paskami systemu (--pulpit-h, oprawaPulpitu) — co pierwsze się skończy; treść wokół jej nie zmienia.
  const proporcja = K / W;
  mierzPulpit();
  const ramka = h('div', { style: `position:relative;width:${kiosk ? `min(100%, calc((100dvh - 32px) * ${proporcja.toFixed(4)}))`
    : `min(100%, calc(var(--pulpit-h, calc(100dvh - 150px)) * ${proporcja.toFixed(4)}))`};`
    + `aspect-ratio:${K}/${W};min-width:${kiosk ? '0' : telefon ? 280 : 320}px;`
    + `background:linear-gradient(180deg,rgba(207,239,255,.13) 0,rgba(207,239,255,0) 30%),${BLACHA};border:3px solid ${KRAWEDZ};border-radius:10px;`
    + 'box-shadow:inset 0 0 50px rgba(0,0,0,.55),0 6px 20px rgba(0,0,0,.5);box-sizing:border-box;container-type:inline-size' });
  // nity w narożnikach płyty
  for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    ramka.append(h('div', { style: `position:absolute;${x ? 'right' : 'left'}:3px;${y ? 'bottom' : 'top'}:3px;width:6px;height:6px;border-radius:50%;`
      + `background:${KRAWEDZ};box-shadow:inset -1px -1px 1px rgba(0,0,0,.6)` }));
  }
  const kontrolki = h('div', { style: geometria + 'position:absolute;inset:0' });
  const teksty = h('div', { style: geometria + `position:absolute;inset:0;pointer-events:none;${CZCIONKA}`, 'aria-hidden': 'true' });
  const rozmiar = telefon ? 'max(9px,2.6cqw)' : 'max(7px,0.8cqw)';
  for (const [typ, c, r, tekst, sz, wys, tekstMin] of uklad) {
    const klucz = `${klasa}|${nazwa}|${tekst}`;
    const wiaz = wiazania[tekst];
    const interakcja = !!(wiaz?.klik || wiaz?.klikS || wiaz?.klikX || wiaz?.ustawZakres || wiaz?.ustawPoz);
    // Stan lokalny dla elementów bez mechaniki (i bez własnego kliknięcia): przełącznik, sprężyna, suwak, zakres.
    let lokalny = false;
    let w = wiaz;
    // urządzenie (B) z odczytem z symulacji to wskaźnik — nie dostaje stanu lokalnego
    if (!interakcja && !wiaz?.ekran && !(typ === 'B' && wiaz)) {
      lokalny = true;
      const l = LOKALNE.get(klucz) ?? (typ === 'S' ? { max: 1, min: null } : typ === 'Y' ? { poz: 0.5 } : { wl: typ === 'B' });
      LOKALNE.set(klucz, l);
      const przelacznik = (typ === 'R' || typ === 'G' || typ === 'B' || (typ === 'W' && PRZELACZNIK_W.test(tekst))) && wiaz?.wl === undefined;
      w = { ...(wiaz || {}) };
      if (typ === 'S') {
        w.zakres = l;
        w.ustawZakres = (v, ktory) => { l[ktory] = ktory === 'max' ? Math.max(v, l.min) : Math.min(v, l.max); };
        w.etykieta ??= `${tekst.replace('suwak: ', '')} · ${Math.round(l.max * 100)}%`;
        w.etykietaMin ??= '';
      } else if (typ === 'Y') {
        w.poz = wiaz?.poz ?? l.poz;
        w.ustawPoz = (v) => { l.poz = v; };
      } else if (przelacznik) {
        w.wl = l.wl;
        w.klik = () => { l.wl = !l.wl; };
        w.przelacznik = true;
      } else w.klik = () => {};
    }
    const kol = KOLORY[typ];
    const pole = `grid-column:${c}/span ${sz};grid-row:${r}/span ${typ === 'S' ? W : wys};`;
    const lampaKlucza = w?.kolor;
    const swiatlo = w?.wl ? `,0 0 12px ${kol},0 0 22px ${kol}66,inset 0 0 18px ${kol}88` : '';
    const klikalny = !!(w?.klik || w?.klikS || w?.klikX || w?.ustawZakres || w?.ustawPoz);
    const el = h('div', {
      class: 'pp' + (w?.wl && !w?.ekran ? ' wl' : ''),
      style: pole + `background:${w?.ekran ? EKRAN_RAMA : lampaKlucza || (w?.wl ? kol + '33' : SZCZELINA)};border:1px solid ${KRAWEDZ};border-radius:5px;overflow:hidden;position:relative;`
        + `box-shadow:inset 0 0 0 3px ${w?.ekran ? EKRAN_RAMA : lampaKlucza || SZCZELINA},inset 0 0 0 4.5px ${w?.ekran ? KRAWEDZ : kol + (w?.wl ? 'ff' : '88')}${swiatlo};`
        + (klikalny ? 'cursor:pointer;touch-action:manipulation;' : ''),
      title: lokalny ? `${tekst} — stan konsoli (bez wpływu na symulację)` : tekst, role: klikalny ? 'button' : null, 'aria-label': tekst,
      'aria-pressed': w?.przelacznik ? String(!!w.wl) : null,
    });
    // lampka typu w lewym górnym rogu (świeci mocniej, gdy element jest włączony)
    if (!w?.ekran && typ !== 'S') {
      el.append(h('div', { style: `position:absolute;left:7px;top:7px;width:14%;max-width:16px;height:3px;background:${kol};`
        + `opacity:${w?.wl ? 1 : 0.7};${w?.wl ? `box-shadow:0 0 8px ${kol}` : ''}` }));
    }
    // Suwak zakresu: prowadnica z podziałką i dwoma uchwytami (górny — maksimum, dolny — minimum), skala od dołu do góry.
    // Uchwyty nie skaczą: jadą do nowej wartości (ANIM_SUWAKOW), a złapany uchwyt idzie za palcem.
    const pion = typ === 'S' || (wys || 1) > (sz || 1);
    let suwakAnim = null;
    if (typ === 'S') {
      el.append(h('div', { style: `position:absolute;left:50%;top:9%;bottom:9%;width:8px;transform:translateX(-50%);background:#0c181b;border:1px solid ${KRAWEDZ};border-radius:4px` }),
        h('div', { style: 'position:absolute;left:22%;right:22%;top:9%;bottom:9%;background:repeating-linear-gradient(180deg,'
          + `${KRAWEDZ} 0 2px,transparent 2px 4%);-webkit-mask:linear-gradient(90deg,#000 0 30%,transparent 30% 70%,#000 70%);mask:linear-gradient(90deg,#000 0 30%,transparent 30% 70%,#000 70%)` }));
      if (w?.zakres) {
        const z = w.zakres;
        const jeden = z.min == null;   // suwak jednej wartości (Hz urządzenia): bez dolnego uchwytu
        const pasek = h('div', { style: `position:absolute;left:50%;width:4px;transform:translateX(-50%);background:${TURKUS}88;` });
        const uchwyt = (k2) => h('div', { style: `position:absolute;left:18%;right:18%;height:10px;transform:translateY(-50%);`
          + `background:linear-gradient(180deg,${k2},#3a444b);border:1px solid #0b1013;border-radius:3px;box-shadow:0 2px 4px rgba(0,0,0,.6)` });
        const uMax = uchwyt('#e8eef0'), uMin = jeden ? null : uchwyt('#9aa4ab');
        el.append(pasek, uMax, ...(uMin ? [uMin] : []));
        const aMax = animSuwaka(klucz + '|max', z.max), aMin = jeden ? null : animSuwaka(klucz + '|min', z.min);
        const rysuj = () => {
          pasek.style.top = `${(9 + 82 * (1 - aMax.v)).toFixed(1)}%`;
          pasek.style.bottom = `${(9 + 82 * (aMin ? aMin.v : 0)).toFixed(1)}%`;
          uMax.style.top = `${(9 + 82 * (1 - aMax.v)).toFixed(1)}%`;
          if (uMin) uMin.style.top = `${(9 + 82 * (1 - aMin.v)).toFixed(1)}%`;
        };
        aMax.rysuj = rysuj;
        if (aMin) aMin.rysuj = rysuj;
        rysuj();
        // przeciągany jest bliższy uchwyt (jak przy dotknięciu)
        suwakAnim = (v) => (!aMin || Math.abs(v - aMax.v) <= Math.abs(v - aMin.v) ? aMax : aMin);
      }
    }
    // Suwak żółty: rowek z podziałką i uchwytem (pozycja w.poz 0…1; pionowy, gdy element jest wyższy niż szerszy).
    if (typ === 'Y' && w?.poz != null) {
      const u = h('div', { style: `position:absolute;${pion ? 'left:-4px;right:-4px;height:5px' : 'top:-4px;bottom:-4px;width:5px'};`
        + `transform:translate(${pion ? '0,50%' : '-50%,0'});background:${kol};border-radius:2px;box-shadow:0 0 5px ${kol}` });
      el.append(h('div', { style: `position:absolute;${pion ? 'left:50%;top:22%;bottom:12%;width:6px;transform:translateX(-50%)' : 'top:62%;left:12%;right:12%;height:6px'};`
        + `background:#0c181b;border:1px solid ${kol}99;border-radius:3px` }, u));
      const a = animSuwaka(klucz, w.poz);
      a.rysuj = () => { u.style[pion ? 'bottom' : 'left'] = `${(a.v * 100).toFixed(1)}%`; };
      a.rysuj();
      suwakAnim = () => a;
    }
    const odswiezPo = () => { if (lokalny) biezaceOdswiez?.(); };
    const zapiszWcisniecie = () => WCISNIETE.set(klucz, Date.now());
    const poPrzeciagnieciu = () => Date.now() - PRZECIAGNIETO < 400;
    // Złap i przeciągnij: uchwyt idzie za palcem, puszczenie ustawia wartość (to samo, co dotknięcie w tym miejscu).
    if (suwakAnim && (w?.ustawZakres || w?.ustawPoz || w?.klikX)) {
      el.style.touchAction = 'none';
      const wartosc = (ev, b) => Math.min(1, Math.max(0, typ === 'S' ? 1 - ((ev.clientY - b.top) / b.height - 0.09) / 0.82
        : pion ? 1 - ((ev.clientY - b.top) / b.height - 0.22) / 0.66 : ((ev.clientX - b.left) / b.width - 0.12) / 0.76));
      el.addEventListener('pointerdown', (ev0) => {
        const b = el.getBoundingClientRect();
        let a = null;
        const ruch = (ev) => {
          if (!a && Math.hypot(ev.clientX - ev0.clientX, ev.clientY - ev0.clientY) < 6) return;
          const v = wartosc(ev, b);
          if (!a) { a = suwakAnim(wartosc(ev0, b)); a.chwyt = true; }
          a.v = a.cel = v;
          a.rysuj?.();
        };
        const koniec = () => {
          window.removeEventListener('pointermove', ruch);
          window.removeEventListener('pointerup', koniec);
          window.removeEventListener('pointercancel', koniec);
          if (!a) return;
          a.chwyt = false;
          PRZECIAGNIETO = Date.now();
          zapiszWcisniecie();
          const v = a.v;
          if (w.ustawZakres) w.ustawZakres(v, a.klucz.endsWith('|min') ? 'min' : 'max');
          else if (w.ustawPoz && !w.klik && !w.klikX) w.ustawPoz(v);
          else if (w.klikX) w.klikX(pion ? 0.5 : v, 1 - v);
          odswiezPo();
        };
        window.addEventListener('pointermove', ruch);
        window.addEventListener('pointerup', koniec);
        window.addEventListener('pointercancel', koniec);
      });
    }
    if (w?.klik) el.addEventListener('click', (ev) => { if (poPrzeciagnieciu()) return; zapiszWcisniecie(); w.klik(ev); odswiezPo(); });
    if (w?.klikS) el.addEventListener('click', (ev) => { zapiszWcisniecie(); const b = el.getBoundingClientRect(); w.klikS(ev.clientY - b.top < b.height / 2); });
    if (w?.klikX) el.addEventListener('click', (ev) => { if (poPrzeciagnieciu()) return; zapiszWcisniecie(); const b = el.getBoundingClientRect(); w.klikX(Math.min(1, Math.max(0, (ev.clientX - b.left) / b.width)), (ev.clientY - b.top) / b.height); });
    if (w?.ustawZakres) el.addEventListener('click', (ev) => {
      if (poPrzeciagnieciu()) return;
      zapiszWcisniecie();
      const b = el.getBoundingClientRect(), v = Math.min(1, Math.max(0, 1 - ((ev.clientY - b.top) / b.height - 0.09) / 0.82));
      const z = w.zakres || { max: 1, min: 0 };
      w.ustawZakres(v, z.min == null || Math.abs(v - z.max) <= Math.abs(v - z.min) ? 'max' : 'min');
      odswiezPo();
    });
    if (w?.ustawPoz && !w?.klik && !w?.klikX) el.addEventListener('click', (ev) => {
      if (poPrzeciagnieciu()) return;
      zapiszWcisniecie();
      const b = el.getBoundingClientRect();
      const v = pion ? 1 - ((ev.clientY - b.top) / b.height - 0.22) / 0.66 : ((ev.clientX - b.left) / b.width - 0.12) / 0.76;
      w.ustawPoz(Math.min(1, Math.max(0, v)));
      odswiezPo();
    });
    if (w?.ekran) el.append(h('div', { style: `position:absolute;inset:5px;background:${EKRAN_TLO};border:1.5px solid ${TURKUS}cc;border-radius:3px;overflow:hidden` }, w.ekran()));
    kontrolki.append(el);
    if (w?.ekran) continue;
    const napis = h('div', { class: 'pp' + (w?.wl ? ' wl' : ''), style: pole + `display:flex;flex-direction:column;align-items:center;justify-content:${typ === 'S' ? 'space-between' : 'center'};`
      + `text-align:center;overflow:hidden;padding:${typ === 'S' ? '6px 3px' : '10px 4px 4px'};box-sizing:border-box;font-size:${rozmiar};line-height:1.15;letter-spacing:.03em;`
      + `color:${w?.kolorTekstu || (lampaKlucza ? '#000' : TEKST_TYPU[typ])};${w?.wl ? 'font-weight:bold;' : ''}` });
    if (typ === 'S') napis.append(h('span', w?.etykieta ?? tekst.replace('suwak: ', '')), h('span', w?.etykietaMin ?? (tekstMin || '').replace('suwak: ', '')));
    else napis.append(h('span', w?.etykieta ?? tekst.replace('suwak: ', '')));
    teksty.append(napis);
    // Animacja wciśnięcia: przycisk i napis zapadają się pod palcem; po puszczeniu sprężynowy wraca, przełącznik zostaje
    // lekko wciśnięty i świeci. Po przerysowaniu (odpowiedź serwera) animacja dokańcza się od miejsca, w którym była.
    if (klikalny && typ !== 'S') {
      const wcisk = (on) => { el.classList.toggle('wcisk', on); napis.classList.toggle('wcisk', on); };
      el.addEventListener('pointerdown', () => wcisk(true));
      for (const zd of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(zd, () => wcisk(false));
      const od = Date.now() - (WCISNIETE.get(klucz) || 0);
      if (od < 320) for (const x of [el, napis]) { x.classList.add(w?.wl ? 'zatrzask' : 'sprezyna'); x.style.animationDelay = `-${od}ms`; }
    }
  }
  ramka.append(kontrolki, teksty);
  return ramka;
}

// Siatka lampek (żyły generatora, baterii, porcje reaktora): K kolumn, kolor lampki z funkcji kolor(i) → [r, g, b];
// każda lampka to mały kwadrat z minimalną przerwą (płótno w wyższej rozdzielczości, ostre piksele);
// okragle: okrągłe lampki z oprawką i odblaskiem (reaktor główny).
// Siatka lampek-żył (canvas). Świecące lampki żyją: każda ma własne, wolne wahanie jasności (naturalne fluktuacje),
// do tego słaba fala płynąca po siatce i rzadkie przygaśnięcia — nawet gdy stan się nie zmienia. Canvas animuje się sam
// (~12 klatek/s, póki jest w dokumencie); nowe dane podaje się istniejącemu canvasowi: stary.ustawZyly(nowy.zyly)
// (tak robi scena ISD, która zostawia canvas na ekranie). Zmiana nie jest wtedy nagła: lampki tracące moc wygasają jedna po
// drugiej, w losowej kolejności, powoli stygnąc, a zasilone zapalają się kolejno (GASNIE / ZAPALA, sekundy).
// `kropki` — spokojne lampki bez wahań.
const ZYLY_FPS = 12, ZYLY_FPS_ZMIANY = 30;
const GASNIE = { rozrzut: 1.9, czas: 1.1 }, ZAPALA = { rozrzut: 1.1, czas: 0.45 }, BARWA_CZAS = 0.6;
export function siatkaLampek(n, K, kolor, { okragle = false, kropki = false } = {}) {
  const W = Math.ceil(n / K), L = okragle ? 16 : kropki ? 10 : 6, R = kropki ? 3.6 : 6.2, kolo = okragle || kropki;
  const c = h('canvas', { width: K * L, height: W * L,
    style: okragle ? 'width:100%;height:100%;display:block;object-fit:contain' : kropki ? '' : 'width:100%;height:100%;display:block;image-rendering:pixelated' });
  const ctx = c.getContext('2d');
  // dane: kolory bazowe (rgb) i lista świecących lampek; tło (oprawki i lampki zgaszone) rysowane raz na zmianę danych
  const dane = (kol) => {
    const rgb = new Uint8Array(n * 3), swieca = [];
    for (let i = 0; i < n; i++) {
      const [r, g, b] = kol(i);
      rgb[3 * i] = r; rgb[3 * i + 1] = g; rgb[3 * i + 2] = b;
      if (r + g + b > 200) swieca.push(i);
    }
    return { rgb, swieca: Uint16Array.from(swieca), tlo: null };
  };
  const faza = (i) => { const x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); };
  const suma = (rgb, i) => rgb[3 * i] + rgb[3 * i + 1] + rgb[3 * i + 2];
  function tlo(d) {
    const t = document.createElement('canvas');
    t.width = c.width; t.height = c.height;
    const g = t.getContext('2d');
    g.fillStyle = kropki ? '#06121a' : '#05080c';
    g.fillRect(0, 0, t.width, t.height);
    for (let i = 0; i < n; i++) {
      const x = (i % K) * L, y = Math.floor(i / K) * L, lit = suma(d.rgb, i) > 200;
      if (okragle) { g.beginPath(); g.arc(x + L / 2, y + L / 2, R + 1.2, 0, 2 * Math.PI); g.fillStyle = '#0d1418'; g.fill(); }
      if (lit) continue;
      g.fillStyle = `rgb(${d.rgb[3 * i]},${d.rgb[3 * i + 1]},${d.rgb[3 * i + 2]})`;
      if (kolo) { g.beginPath(); g.arc(x + L / 2, y + L / 2, R, 0, 2 * Math.PI); g.fill(); } else g.fillRect(x, y, L - 1, L - 1);
    }
    return t;
  }
  // przejścia w toku: nr lampki → { z: [r, g, b] na początku, od, czas } (s)
  const przejscia = new Map();
  const teraz = (d, i, t) => {
    const p = przejscia.get(i), b = [d.rgb[3 * i], d.rgb[3 * i + 1], d.rgb[3 * i + 2]];
    if (!p) return b;
    const x = (t - p.od) / p.czas;
    if (x <= 0) return p.z;
    if (x >= 1) { przejscia.delete(i); return b; }
    const f = p.gasnie ? 1 - (1 - x) ** 2 : x * x * (3 - 2 * x);   // gasnąca szybko traci blask, potem dogasa
    return p.z.map((v, k) => v + (b[k] - v) * f);
  };
  function rysuj(t) {
    const d = c.zyly;
    if (!d.tlo) d.tlo = tlo(d);
    ctx.drawImage(d.tlo, 0, 0);
    const lampka = (i) => {
      const zmienia = przejscia.has(i), kol = teraz(d, i, t), moc = Math.min(1, (kol[0] + kol[1] + kol[2]) / 200);
      const f1 = faza(i), f2 = faza(i + 7919), col = i % K, row = Math.floor(i / K);
      let k = 1;
      if (!kropki && moc > 0.5) {
        // wolne wahanie lampki + fala po siatce + rzadkie przygaśnięcie (krótki spadek, gdy szybka faza trafi w szczyt)
        k = 0.86 + 0.1 * Math.sin(t * (0.6 + 1.4 * f1) + 6.283 * f2) + 0.06 * Math.sin(t * 1.1 - col * 0.21 - row * 0.13);
        const iskra = Math.sin(t * (2.3 + 3 * f2) + 40 * f1);
        if (iskra > 0.985 && !zmienia) k -= 0.35 * (iskra - 0.985) / 0.015;
        k = Math.max(0.35, Math.min(1.12, k));
      }
      ctx.fillStyle = `rgb(${Math.min(255, kol[0] * k) | 0},${Math.min(255, kol[1] * k) | 0},${Math.min(255, kol[2] * k) | 0})`;
      const x = col * L, y = row * L;
      if (!kolo) { ctx.fillRect(x, y, L - 1, L - 1); return; }
      ctx.beginPath(); ctx.arc(x + L / 2, y + L / 2, R, 0, 2 * Math.PI); ctx.fill();
      if (!okragle || moc < 0.3) return;
      ctx.beginPath(); ctx.arc(x + L / 2 - 1.8, y + L / 2 - 1.8, 2.2, 0, 2 * Math.PI);
      ctx.fillStyle = `rgba(255,255,255,${((0.4 + 0.2 * (k - 0.8)) * moc).toFixed(2)})`; ctx.fill();
    };
    for (const i of d.swieca) lampka(i);
    for (const i of [...przejscia.keys()]) if (suma(d.rgb, i) <= 200) lampka(i);
  }
  c.zyly = dane(kolor);
  // Nowe dane na tym samym canvasie; plynnie = false — od razu (ekran dawno nieoglądany).
  c.ustawZyly = (nowe, plynnie = true) => {
    const d = c.zyly, t = performance.now() / 1000, zmiany = [];
    for (let i = 0; i < n; i++) if (d.rgb[3 * i] !== nowe.rgb[3 * i] || d.rgb[3 * i + 1] !== nowe.rgb[3 * i + 1] || d.rgb[3 * i + 2] !== nowe.rgb[3 * i + 2]) zmiany.push(i);
    if (!zmiany.length) return;
    if (!plynnie || spokojnie) przejscia.clear();
    else {
      const ile = zmiany.length, wLewo = zmiany.map((i) => [i, teraz(d, i, t)]);
      wLewo.forEach(([i, z]) => {
        const bylo = z[0] + z[1] + z[2] > 200, bedzie = suma(nowe.rgb, i) > 200, gasnie = bylo && !bedzie;
        const p = gasnie ? GASNIE : ZAPALA, rozrzut = bylo === bedzie ? 0 : p.rozrzut * Math.min(1, ile / 40);
        przejscia.set(i, { z, gasnie, od: t + rozrzut * faza(i + 313), czas: bylo === bedzie ? BARWA_CZAS : p.czas });
      });
    }
    c.zyly = nowe;
    c.wznow();
  };
  // pętla animacji: działa, póki canvas jest w dokumencie (pierwsze 3 s czeka na wstawienie; porzucony — wcale)
  let start = performance.now(), ostatnia = 0, dziala = false, narysowane = null;
  const klatka = (ms) => {
    if (c.porzucony) { dziala = false; return; }
    if (!c.isConnected) { if (ms - start > 3000) { dziala = false; return; } } else {
      start = ms;
      const zmiana = przejscia.size > 0;
      // kropki stoją nieruchomo, więc bez zmiany nie ma czego rysować
      if (narysowane !== c.zyly || zmiana || !kropki) {
        if (narysowane !== c.zyly || ms - ostatnia >= 1000 / (zmiana ? ZYLY_FPS_ZMIANY : ZYLY_FPS) - 4) { ostatnia = ms; narysowane = c.zyly; rysuj(ms / 1000); }
      }
    }
    requestAnimationFrame(klatka);
  };
  c.wznow = () => { start = performance.now(); if (!dziala) { dziala = true; requestAnimationFrame(klatka); } };
  c.wznow();
  return c;
}
const spokojnie = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
// Stopnie natywne urządzenia o n żyłach (dzielniki n) i suwak, który przeskakuje tylko na nie: połowa — n/2,
// 1/3 — n/3, 1/4 — n/4 …; 75% przy 3600 żyłach nie istnieje (2700 nie dzieli 3600), więc uchwyt wraca na 1/2 albo 1.
const dzielnikiN = new Map();
function stopnieN(n) {
  if (!dzielnikiN.has(n)) dzielnikiN.set(n, [...Array(n).keys()].map((i) => i + 1).filter((d) => n % d === 0));
  return dzielnikiN.get(n);
}
const najblizszyStopien = (n, v) => stopnieN(n).reduce((a, b) => (Math.abs(b - v * n) < Math.abs(a - v * n) ? b : a), n);
// Kolejność zapalania lampek siatki (n, K w rzędzie): ranga 0…n−1 rozsiana równomiernie po całej siatce (macierz Bayera 8 × 8,
// remisy między kaflami — ta sama macierz). Świecą lampki o randze < ile: przy każdym poziomie ubywa ich tyle samo
// wszędzie, nigdy rząd po rzędzie ani od lewej do prawej; schodząc z poziomem każda lampka gaśnie tylko raz.
export const BAYER = (() => { let m = [[0]]; for (let k = 0; k < 3; k++) m = [...m.map((r) => [...r.map((v) => 4 * v), ...r.map((v) => 4 * v + 2)]),
  ...m.map((r) => [...r.map((v) => 4 * v + 3), ...r.map((v) => 4 * v + 1)])]; return m; })();
const RANGI = new Map();
export function rangiLampek(n, K) {
  const klucz = `${n}|${K}`;
  if (!RANGI.has(klucz)) {
    const prog = (i) => { const x = i % K, y = Math.floor(i / K); return BAYER[y % 8][x % 8] * 64 + BAYER[(y >> 3) % 8][(x >> 3) % 8]; };
    const w = new Uint16Array(n);
    [...Array(n).keys()].sort((a, b) => prog(a) - prog(b)).forEach((i, r) => { w[i] = r; });
    RANGI.set(klucz, w);
  }
  return RANGI.get(klucz);
}
// Siatka żył urządzenia przy f Hz: świeci co (n/f)-ta żyła (MECHANIKA 3.1), na ekranie w szachownicy; kolor(nrŚwiecącej, ileŚwiecących) albo stały.
// Które lampki siatki (n, K w rzędzie) świecą przy f Hz: szachownica, nigdy proste linie. Co s-ta lampka (s = n/f) to krata
// a × b = s: świeci co b-ty rząd, w nim co a-ta lampka, a kolejne świecące rzędy są przesunięte o pół oczka (2 — szachownica).
const SZACHOWNICE = new Map();
function szachownica(n, K, f) {
  const klucz = `${n}|${K}|${f}`;
  if (SZACHOWNICE.has(klucz)) return SZACHOWNICE.get(klucz);
  const w = new Uint8Array(n), s = f && n % f === 0 ? n / f : 0, R = n / K;
  let krata = null;
  if (s && Number.isInteger(R)) for (let b = 1; b <= R; b++) {
    const a = s / b, ocena = Math.abs(Math.log(a / (2 * b)));   // a = 2b: odstępy w pionie i w poziomie równe
    if (R % b === 0 && Number.isInteger(a) && K % a === 0 && (!krata || ocena < krata.ocena)) krata = { a, b, ocena };
  }
  if (s) for (let i = 0; i < n; i++) {
    if (!krata) { w[i] = (i + 1) % s === 0 ? 1 : 0; continue; }
    const r = Math.floor(i / K), { a, b } = krata;
    w[i] = r % b === 0 && (i % K + Math.floor(a / 2) * (r / b)) % a === 0 ? 1 : 0;
  }
  if (SZACHOWNICE.size > 100) SZACHOWNICE.clear();
  SZACHOWNICE.set(klucz, w);
  return w;
}
function siatkaHz(n, K, f, kolor, ciemna = [16, 26, 34]) {
  const swieci = szachownica(n, K, f);
  let nr = 0;
  return siatkaLampek(n, K, (i) => (swieci[i] ? (typeof kolor === 'function' ? kolor(nr++, f) : kolor) : ciemna));
}

const hsl = (hh, s, l) => {
  s /= 100; l /= 100;
  const k = (n) => (n + hh / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [Math.round(255 * f(0)), Math.round(255 * f(8)), Math.round(255 * f(4))];
};

// ------------------------------------------------------------------------------------------- ekran radarowy
// Ikony typów maszyn z góry (dziób w górę, ok. ±7 jednostek): TIE (kula i dwa skrzydła), X-wing (skrzydła w X),
// Y-wing (kadłub i dwie gondole), A-wing (klin), B-wing (krzyż), bombowiec TIE (dwa kadłuby), prom Lambda.
const IKONY_MASZYN = {
  TIE_LN: [['path', { d: 'M-6 -6 L-6 6 M6 -6 L6 6 M-6 0 L6 0', 'stroke-width': 2.2 }], ['circle', { cx: 0, cy: 0, r: 2.6 }]],
  TIE_IN: [['path', { d: 'M-4 -7 L-7 0 L-4 7 M4 -7 L7 0 L4 7 M-6 0 L6 0', 'stroke-width': 2 }], ['circle', { cx: 0, cy: 0, r: 2.4 }]],
  TIE_SA: [['path', { d: 'M-7 -6 L-7 6 M7 -6 L7 6 M-7 0 L7 0', 'stroke-width': 2 }], ['ellipse', { cx: -1.8, cy: 0, rx: 2, ry: 3.6 }], ['ellipse', { cx: 2, cy: 0.5, rx: 1.6, ry: 4.2 }]],
  X_WING: [['path', { d: 'M0 -8 L0 5 M-7 -1 L7 6 M7 -1 L-7 6', 'stroke-width': 2 }]],
  Y_WING: [['path', { d: 'M0 -8 L0 2 M-5 1 L5 1 M-5 -3 L-5 7 M5 -3 L5 7', 'stroke-width': 2 }]],
  A_WING: [['path', { d: 'M0 -7 L6 6 L0 3 L-6 6 Z', 'stroke-width': 1.2 }]],
  B_WING: [['path', { d: 'M0 -8 L0 7 M-7 2 L7 2', 'stroke-width': 2.2 }], ['circle', { cx: 0, cy: -6, r: 2 }]],
  LAMBDA: [['path', { d: 'M0 -7 L0 5 M-6 3 L0 -2 L6 3', 'stroke-width': 2 }]],
};
function ikonaMaszyny(typ, kolor, skala = 1) {
  const g = svg('g', { transform: `scale(${skala})`, fill: kolor, stroke: kolor, 'stroke-linecap': 'round' });
  for (const [tag, at] of IKONY_MASZYN[typ] || [['path', { d: 'M0 -6 L5 5 L-5 5Z' }]]) {
    g.append(svg(tag, { ...at, fill: tag === 'path' && !at.d.endsWith('Z') ? 'none' : kolor }));
  }
  return g;
}

// Prędkość kątowa obiektów (°/s) z dwóch kolejnych odczytów — do przewidywania ruchu po łuku między odczytami.
export function zapiszZwroty(st, s) {
  const pam = (st.zwroty ||= new Map());
  for (const o of [...s.jednostki, ...s.klucze]) {
    const id = idObiektu(o), p = pam.get(id);
    if (p && s.czas_s > p.t + 0.2) {
      const w = (((o.kurs - p.kurs + 540) % 360) - 180) / (s.czas_s - p.t);
      pam.set(id, { t: s.czas_s, kurs: o.kurs, w: Math.max(-45, Math.min(45, w)) });
    } else if (!p) pam.set(id, { t: s.czas_s, kurs: o.kurs, w: 0 });
  }
}
// Pozycje przewidziane co krok s przez czas T: ruch z prędkością v po łuku (stała prędkość kątowa w, obrót ≤ 180°).
function przewidz(o, w, T, krok = 0.5) {
  const pkt = [[o.x, o.y]];
  let x = o.x, y = o.y, k = o.kurs || 0, obrot = 0;
  for (let t = krok; t <= T + 1e-9; t += krok) {
    if (Math.abs(obrot) < 180) { k += w * krok; obrot += w * krok; }
    x += o.v * krok * Math.sin(rad(k));
    y += o.v * krok * Math.cos(rad(k));
    pkt.push([x, y]);
  }
  return { pkt, kurs: k };
}

function ekranPlot(s, st, { zasieg, srodek, pierscienie, hz = false, wybierz = null, obiekty = null, sektor = null, tory = false, prognozy = false,
  tempo = st.tempo, maska = 0, strefy = [], zmarszczki = [], wiazkaWl = true, linie = [], bolty = true, luki = []  }) {
  const P = 200;
  const sk = (P - 6) / zasieg;
  // Okręt w ruchu poza bitwą (js/aplikacje/mostek_ruch.js): ekran rysuje się na nowo do 20×/s ze stanem przewidzianym na teraz.
  // Wtedy bez animacji SVG (każde przerysowanie zaczynało je od nowa — wiązka i kontakty mrugały, a ruch liczył się dwa razy)
  // i bez rozmycia (najdroższe w malowaniu).
  const klatki = !!s._klatki;
  if (klatki) st = { ...st, ruchStoi: true, wiazkaStoi: true };
  // Środek w ruchu (klucz na telefonie, eskadra, okręt): ekran startuje z pozycji przewidzianej na teraz, a cały „świat”
  // przesuwa się przeciwnie do toru środka (animateMotion) — środek stoi, otoczenie płynie, bez skoku co odczyt.
  const dtS = !st.ruchStoi && srodek.v && s._odebrano ? Math.min(10, (Date.now() - s._odebrano) / 1000) : 0;
  const wS = srodek.v && 'id' in srodek ? (st.zwroty?.get(idObiektu(srodek))?.w || 0) : 0;
  let ruchSwiata = null;
  if (!st.ruchStoi && srodek.v) {
    const t0 = dtS > 0 ? przewidz(srodek, wS, dtS, Math.max(0.05, dtS / 20)) : { pkt: [[srodek.x, srodek.y]], kurs: srodek.kurs || 0 };
    const [cx, cy] = t0.pkt[t0.pkt.length - 1];
    const przodS = przewidz({ ...srodek, x: cx, y: cy, kurs: t0.kurs }, wS, 10);
    ruchSwiata = 'M0 0 ' + przodS.pkt.slice(1).map(([a, b]) => `L${(-(a - cx) * sk).toFixed(2)} ${((b - cy) * sk).toFixed(2)}`).join(' ');
    srodek = { ...srodek, x: cx, y: cy, kurs: t0.kurs, _baza: srodek };
  }
  const px = (x) => P + (x - srodek.x) * sk, py = (y) => P - (y - srodek.y) * sk;
  const e = svg('svg', { viewBox: `0 0 ${2 * P} ${2 * P}`, style: `width:100%;height:100%;display:block;${CZCIONKA}` });
  for (const r of pierscienie) {
    e.append(svg('circle', { cx: P, cy: P, r: r * sk, fill: 'none', stroke: 'rgba(77,226,201,.35)', 'stroke-width': 1 }));
    e.append(svg('text', { x: P + 4, y: P - r * sk + 12, fill: 'rgba(77,226,201,.7)', 'font-size': 11 }, opisOdl(r)));
  }
  // Strefa innego urządzenia (np. wnętrze 60 km na ekranie sensorów — tam pracuje radar) i granice stref (przerywane).
  if (maska) {
    e.append(svg('circle', { cx: P, cy: P, r: maska * sk, fill: 'rgba(20,30,34,.92)', stroke: 'rgba(77,226,201,.4)', 'stroke-dasharray': '4 4' }));
    if (maska * sk > 30) e.append(svg('text', { x: P, y: P + 4, fill: 'rgba(77,226,201,.55)', 'font-size': 10, 'text-anchor': 'middle' }, `strefa radaru · ${opisOdl(maska)}`));
  }
  for (const { r, opis } of strefy) {
    if (r * sk > 2 * P) continue;
    e.append(svg('circle', { cx: P, cy: P, r: r * sk, fill: 'none', stroke: 'rgba(255,215,160,.55)', 'stroke-dasharray': '6 4', 'stroke-width': 1.2 }));
    e.append(svg('text', { x: P - 4, y: P + r * sk - 4, fill: 'rgba(255,215,160,.75)', 'font-size': 10, 'text-anchor': 'end' }, opis));
  }
  // Zmarszczki nadprzestrzeni: przewidywane miejsce wyjścia ze skoku z elipsą niepewności (maleje z czasem obserwacji).
  // Zmarszczka poza skalą ekranu (np. 100 km przy skali radaru 60 km) — na krawędzi ekranu w swoim namiarze, z odległością.
  for (const z of zmarszczki) {
    const dx = z.x - srodek.x, dy = z.y - srodek.y, d = Math.hypot(dx, dy), poza = d > zasieg * 0.94;
    const f = poza ? (zasieg * 0.94) / d : 1;
    const x = px(srodek.x + dx * f), y = py(srodek.y + dy * f), r = poza ? 7 : Math.max(4, z.r * sk);
    const g = svg('g', { opacity: z.slaba ? 0.45 : 0.9 });
    for (const m of [1, 0.66, 0.33]) g.append(svg('circle', { cx: x, cy: y, r: r * m, fill: 'none', stroke: '#c99bff', 'stroke-width': 1.2, 'stroke-dasharray': '3 3' }));
    if (!klatki) g.append(svg('animate', { attributeName: 'opacity', values: z.slaba ? '0.45;0.15;0.45' : '0.9;0.4;0.9', dur: '2s', repeatCount: 'indefinite' }));
    if (!poza) g.append(svg('text', { x: x + r + 3, y: y + 4, fill: '#d9c2ff', 'font-size': 10 }, z.opis));
    else {
      // podpis do środka ekranu (od krawędzi), wyśrodkowany: opis i odległość w dwóch wierszach
      const ux = dx / d, uy = dy / d, tx = x - ux * 42, ty = y + uy * 42;   // między pierścieniem 1/2 a pełnym — bez nakładania na ich opisy
      g.append(svg('text', { x: tx, y: ty - 2, fill: '#d9c2ff', 'font-size': 10, 'text-anchor': 'middle' }, z.opis));
      g.append(svg('text', { x: tx, y: ty + 10, fill: '#d9c2ff', 'font-size': 10, 'text-anchor': 'middle' }, `zmarszczka · ${opisOdl(d)}`));
    }
    e.append(g);
  }
  // Linie do źródeł emisji (Radar → zakłócenia: wskaż źródło)
  for (const o of linie) {
    e.append(svg('line', { x1: P, y1: P, x2: px(o.x), y2: py(o.y), stroke: '#c99bff', 'stroke-width': 1, 'stroke-dasharray': '2 4', opacity: 0.8 }));
  }
  if (sektor) {
    const a0 = rad((srodek.kurs || 0) + sektor[0]), a1 = rad((srodek.kurs || 0) + sektor[1]), R = zasieg * sk;
    e.append(svg('path', { d: `M${P} ${P} L${P + R * Math.sin(a0)} ${P - R * Math.cos(a0)} A${R} ${R} 0 0 1 ${P + R * Math.sin(a1)} ${P - R * Math.cos(a1)}Z`, fill: 'rgba(255,255,153,.12)' }));
  }
  // Łuki ostrzału baterii (siatka taktyczna): klin od działa na zasięg baterii; bateria z celem — jaśniejsza, z obwódką.
  for (const l of luki) {
    const ox = px(l.dz.x), oy = py(l.dz.y), Rl = Math.min(l.zasieg * sk, 3 * P), a0 = rad((srodek.kurs || 0) + l.od), a1 = rad((srodek.kurs || 0) + l.do);
    e.append(svg('path', { d: `M${ox} ${oy} L${ox + Rl * Math.sin(a0)} ${oy - Rl * Math.cos(a0)} A${Rl} ${Rl} 0 ${l.do - l.od > 180 ? 1 : 0} 1 ${ox + Rl * Math.sin(a1)} ${oy - Rl * Math.cos(a1)}Z`,
      fill: l.kolor, 'fill-opacity': l.aktywny ? 0.1 : 0.04, stroke: l.kolor, 'stroke-opacity': l.aktywny ? 0.55 : 0.2, 'stroke-dasharray': '6 5', 'stroke-width': 1 }));
  }
  // Wiązka omiatania: obraca się płynnie (animacja SVG; faza z zegara, więc przerysowanie co sekundę jej nie przerywa),
  // za nią rozmyta smuga zanikającej poświaty. Kontakty rozbłyskują, gdy wiązka nad nimi przechodzi, i przygasają.
  const katDeg = ((zegar(st) % tempo) / tempo) * 360;
  const R = zasieg * sk;
  const idRozmycia = 'rozmycie-radaru', rozmycie = klatki ? {} : { filter: `url(#${idRozmycia})` };
  const filtr = svg('filter', { id: idRozmycia, x: '-20%', y: '-20%', width: '140%', height: '140%' });
  filtr.append(svg('feGaussianBlur', { stdDeviation: 2.2 }));
  const defs = svg('defs');
  defs.append(filtr);
  e.append(defs);
  const wiazka = svg('g', wiazkaWl ? {} : { display: 'none' });
  const smuga = svg('g', rozmycie);
  const PLASTRY = 20, KROK = 3; // 20 plastrów po 3° = 60° poświaty za wiązką
  for (let i = PLASTRY - 1; i >= 0; i--) {
    const a0 = rad(-(i + 1) * KROK), a1 = rad(-i * KROK);
    smuga.append(svg('path', { d: `M${P} ${P} L${P + R * Math.sin(a0)} ${P - R * Math.cos(a0)} A${R} ${R} 0 0 1 ${P + R * Math.sin(a1)} ${P - R * Math.cos(a1)}Z`,
      fill: '#4de2c9', 'fill-opacity': (0.26 * (1 - i / PLASTRY) ** 2).toFixed(3) }));
  }
  wiazka.append(smuga, svg('line', { x1: P, y1: P, x2: P, y2: P - R, stroke: 'rgba(160,255,240,.9)', 'stroke-width': 2, ...rozmycie }),
    svg('line', { x1: P, y1: P, x2: P, y2: P - R, stroke: 'rgba(160,255,240,.9)', 'stroke-width': 1 }));
  if (st.wiazkaStoi) wiazka.setAttribute('transform', `rotate(${katDeg} ${P} ${P})`);
  else wiazka.append(svg('animateTransform', { attributeName: 'transform', type: 'rotate', from: `${katDeg} ${P} ${P}`, to: `${katDeg + 360} ${P} ${P}`,
    dur: `${tempo}s`, repeatCount: 'indefinite' }));
  e.append(wiazka);
  const strona = srodek.strona;
  const swiat = svg('g');
  if (ruchSwiata) swiat.append(svg('animateMotion', { path: ruchSwiata, dur: '10s', fill: 'freeze' }));
  e.append(swiat);
  for (const o of obiekty || []) {
    const swoj = o.strona === strona;
    const kolor = swoj ? WLASNY : OBCY;
    // Ruch między odczytami: kontakt leci dalej po łuku (prędkość kątowa z dwóch ostatnich odczytów) przez 10 s, aż kolejny
    // odczyt przerysuje go w prawdziwej pozycji. Przerysowanie bez nowego odczytu startuje z pozycji przewidzianej na teraz.
    const klucz = 'nr' in o;
    const id = (klucz ? 'k' : 'j') + o.id;
    const jestSrodkiem = o === srodek._baza || o === srodek;
    const ruchomy = o.v && !o.statyczny && !st.ruchStoi && (!jestSrodkiem || ruchSwiata);
    const w = ruchomy ? (st.zwroty?.get(id)?.w || 0) : 0;
    const dt = ruchomy && s._odebrano ? Math.min(10, (Date.now() - s._odebrano) / 1000) : 0;
    const teraz = ruchomy && dt > 0 ? przewidz(o, w, dt, Math.max(0.05, dt / 20)) : { pkt: [[o.x, o.y]], kurs: o.kurs || 0 };
    const [ox, oy] = teraz.pkt[teraz.pkt.length - 1];
    const x = px(ox), y = py(oy);
    if (x < -10 || y < -10 || x > 2 * P + 10 || y > 2 * P + 10) continue;
    if (tory && !o.statyczny) {
      // Zanikający, rozmyty ogon za kontaktem (tylko obraz na bieżąco — echo nie zdradza ruchu między przejściami wiązki).
      const sl = (st.slady.get(id) || []).slice(-16);
      const ogon = svg('g', rozmycie);
      for (let i = 1; i < sl.length; i++) {
        const f = i / (sl.length - 1);
        ogon.append(svg('line', { x1: px(sl[i - 1][0]), y1: py(sl[i - 1][1]), x2: px(sl[i][0]), y2: py(sl[i][1]), stroke: kolor,
          'stroke-opacity': (0.55 * f).toFixed(3), 'stroke-width': (1 + 2.5 * f).toFixed(2), 'stroke-linecap': 'round' }));
      }
      if (sl.length > 1) swiat.append(ogon);
    }
    const przod = ruchomy ? przewidz({ ...o, x: ox, y: oy, kurs: teraz.kurs }, w, 10) : null;
    if (prognozy && o.v) {
      const pr = przewidz({ ...o, x: ox, y: oy, kurs: teraz.kurs }, w, 30, 1).pkt;
      swiat.append(svg('polyline', { points: pr.map(([a, b]) => `${px(a).toFixed(1)},${py(b).toFixed(1)}`).join(' '), fill: 'none', stroke: kolor, 'stroke-dasharray': '3 3', 'stroke-width': 1 }));
    }
    const sciezka = przod ? 'M0 0 ' + przod.pkt.slice(1).map(([a, b]) => `L${((a - ox) * sk).toFixed(2)} ${(-(b - oy) * sk).toFixed(2)}`).join(' ') : null;
    // Ikona: animacja po łuku (animateMotion z obrotem wzdłuż toru), opisy obok — ta sama ścieżka bez obrotu.
    const miejsce = svg('g', { transform: `translate(${x.toFixed(2)} ${y.toFixed(2)})` });
    const ikona = svg('g', { style: wybierz ? 'cursor:pointer' : '' });
    const opisy = svg('g');
    if (sciezka) {
      ikona.append(svg('animateMotion', { path: sciezka, dur: '10s', fill: 'freeze', rotate: 'auto' }));
      opisy.append(svg('animateMotion', { path: sciezka, dur: '10s', fill: 'freeze' }));
    }
    // Poświata echa: pełna jasność, gdy wiązka przechodzi nad kontaktem, potem zanik do następnego obrotu.
    if (!jestSrodkiem && o.statyczny && (klatki || !st.wiazkaStoi)) {
      const namiar = ((Math.atan2(x - P, P - y) * 180) / Math.PI + 360) % 360;
      const odPrzejscia = (((katDeg - namiar) % 360) + 360) % 360 / 360 * tempo;
      if (klatki) miejsce.setAttribute('opacity', (1 - 0.7 * odPrzejscia / tempo).toFixed(2));
      else miejsce.append(svg('animate', { attributeName: 'opacity', values: '1;0.3', keyTimes: '0;1', dur: `${tempo}s`, begin: `-${odPrzejscia.toFixed(2)}s`, repeatCount: 'indefinite' }));
    }
    // obrót: przy animacji po torze ikona ustawia się wzdłuż toru (oś +x), więc dziób (−y) obracamy o 90°
    const obrot = svg('g', { transform: `rotate(${sciezka ? 90 : teraz.kurs})` });
    if (klucz) {
      // Klucz: przy dużym powiększeniu ikona typu maszyny, przy bardzo dużym — 4 maszyny w szyku „palce”.
      if (sk >= 250) {
        for (const [dx, dy] of [[0, 0], [-0.05, 0.04], [0.05, 0.04], [0.1, 0.08]]) {
          const m = svg('g', { transform: `translate(${(dx * sk).toFixed(1)} ${(dy * sk).toFixed(1)})` });
          m.append(ikonaMaszyny(o.typ, kolor, 1.1));
          obrot.append(m);
        }
      } else if (sk >= 15) obrot.append(ikonaMaszyny(o.typ, kolor, sk >= 60 ? 1.5 : 1.1));
      else obrot.append(svg('path', { d: 'M0 -6 L5 5 L-5 5Z', fill: kolor }));
    } else {
      // Przy dużym powiększeniu okręt w skali bywa większy od ekranu — wtedy półprzezroczysty, żeby nie zasłaniał kontaktów.
      const rozmiar = Math.max(jestSrodkiem ? 34 : 22, (o.dlugosc_km || 1) * sk);
      const syl = sylwetka(o.profil, kolor, rozmiar);
      if (rozmiar > P * 0.8) syl.setAttribute('opacity', rozmiar > 3 * P ? 0.18 : 0.35);
      obrot.append(syl);
    }
    ikona.append(obrot);
    if (wybierz) ikona.addEventListener('click', (ev) => { ev.stopPropagation(); wybierz(o); });
    if (st.oznaczony === id || st.sledzony === id) opisy.append(svg('circle', { cx: 0, cy: 0, r: 12, fill: 'none', stroke: st.sledzony === id ? '#ffff99' : '#fff', 'stroke-width': 1.5 }));
    if (hz && klucz && !swoj) opisy.append(svg('text', { x: 8, y: -6, fill: '#ffd7a0', 'font-size': 11 }, st.hzPamiec.has(o.id) ? `${st.hzPamiec.get(o.id)} Hz` : '? Hz'));
    if (klucz && sk >= 15) opisy.append(svg('text', { x: 10, y: 12, fill: kolor, 'font-size': 9, opacity: 0.85 }, `${o.nr}`));
    miejsce.append(ikona, opisy);
    swiat.append(miejsce);
  }
  // Cel ognia okrętu w środku (Kontrola ognia → wskaż cel): przerywana linia namiaru i celownik na celu.
  const celO = srodek.cel_ognia != null ? (s.jednostki || []).find((x) => x.nr_jednostki === srodek.cel_ognia && x.strona !== srodek.strona) : null;
  if (celO) {
    const x = px(celO.x), y = py(celO.y);
    swiat.append(svg('line', { x1: P, y1: P, x2: x, y2: y, stroke: '#ffd23a', 'stroke-width': 1, 'stroke-dasharray': '2 5', opacity: 0.7, 'pointer-events': 'none' }),
      svg('path', { d: `M${x - 14} ${y} h8 M${x + 6} ${y} h8 M${x} ${y - 14} v8 M${x} ${y + 6} v8`, stroke: '#ffd23a', 'stroke-width': 1.5, fill: 'none', 'pointer-events': 'none' }));
  }
  if (bolty) { const b = boltyBitwy(s, st, px, py, sk); if (b) swiat.append(b); }
  return e;
}

// ------------------------------------------------------------------------------------------- Radar
function radar(s, st, akcje) {
  const j = wlasna(s);
  // MECHANIKA 11.4 (Radar): nastawy wspólne dla mostka (SQL). Zasięg = 60 km × maks. zasięgu × (0,5 + moc nadajnika)
  // × wzmocnienie nadajnika (×1,5) × tłumienie zakłóceń (×0,9); klucze widać do zasięg × czułość odbiornika; bliskie echa
  // poniżej min. × 12 km wytłumione; niski próg szumu bez tłumienia — fałszywe echa; tryb bierny — tylko 12 km na bieżąco.
  const n = nastawyKonsoli(j, st, akcje, 'Radar');
  const N = n.N;
  const wz = j.wzmocnienia || {};
  const dziala = (c) => wz[c]?.stan === 'dziala';
  st.tempo = Math.round(3 + 9 * N('radar_tempo'));
  const aktywny = N('radar_aktywny') >= 0.5;
  const tlumienie = N('radar_tlumienie') >= 0.5;
  const R = Math.max(RADAR_BLISKI_KM, RADAR_KM * N('radar_zasieg_max') * (0.5 + N('radar_moc')) * (dziala('radar_tx') ? 1.5 : 1) * (tlumienie ? 0.9 : 1));
  const minD = RADAR_BLISKI_KM * N('radar_zasieg_min');
  const czulosc = Math.min(1, Math.min(N('radar_czul_max'), 0.5 + N('radar_rx')) * (dziala('radar_rx') ? 1.3 : 1));
  const wszystkie = [...s.klucze.filter((k) => k.stan === 'w_locie'), ...s.jednostki.filter((x) => x.id !== j.id && x.stan !== 'oczekuje')];
  const blisko = wszystkie.filter((o) => { const d = odl(o, j); return d <= RADAR_BLISKI_KM && d >= minD; });
  const dalej = aktywny ? echo(st, 'radar', j, wszystkie, st.tempo, (o) => { const d = odl(o, j); return d > RADAR_BLISKI_KM && d <= ('nr' in o ? R * czulosc : R); }) : [];
  // fałszywe echa szumu: nowe przy każdym obrocie wiązki
  const szum = [];
  if (aktywny && !tlumienie && N('radar_czul_min') < 0.3) {
    const obrotNr = Math.floor(zegar(st) / st.tempo);
    for (let i = 0; i < Math.round((0.3 - N('radar_czul_min')) * 20); i++) {
      const a = ((obrotNr * 7919 + i * 104729) % 360) * Math.PI / 180, d = RADAR_BLISKI_KM + ((obrotNr * 31 + i * 97) % 100) / 100 * (R - RADAR_BLISKI_KM);
      szum.push({ id: `szum${i}`, x: j.x + d * Math.sin(a), y: j.y + d * Math.cos(a), kurs: 0, v: 0, strona: 'nieznany', statyczny: true, dlugosc_km: 0.05 });
    }
  }
  const znane = [...blisko, ...dalej.filter((o) => !blisko.some((b) => idObiektu(b) === idObiektu(o)))];
  const wrogie = znane.filter((o) => 'nr' in o && o.strona !== j.strona);
  const obce = znane.filter((o) => o.strona !== j.strona);
  const wlasne = znane.filter((o) => o.strona === j.strona);
  const f = st.filtry;
  const widoczne = [...wlasne, ...obce].filter((o) => {
    const klucz = 'nr' in o;
    if (o.strona === j.strona && !f.wlasne) return false;
    if (o.strona !== j.strona && !f.obce) return false;
    if (klucz && !f.klucze) return false;
    if (!klucz && !f.okrety) return false;
    return true;
  }).concat(f.nieznane ? szum : []);
  const zagrozenia = (burta) => obce.map((o) => ({ o, w: wzgledem(j, o) })).filter((x) => x.w.burta === burta).sort((a, b) => a.w.d - b.w.d).slice(0, 6);
  // Lista zagrożeń: najwyżej 12 linijek na wysokość ekranu (nagłówek + 11 kontaktów), czcionka z wysokości ekranu
  // (kontener rozmiaru), każdy kontakt w jednej skróconej linii: kto · namiar · odległość · ogień za.
  const lista = (burta) => () => {
    const z = zagrozenia(burta), linia = 'height:calc(100cqh / 12);line-height:calc(100cqh / 12);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
    return h('div', { style: 'width:100%;height:100%;container-type:size;overflow:hidden' },
      h('div', { style: `width:100%;height:100%;padding:0 3%;box-sizing:border-box;font-size:calc(100cqh / 12 * 0.72);text-align:left;color:#cfe;${CZCIONKA}` },
        h('div', { style: linia + 'color:#ffd7a0' }, `ZAGROŻENIA ${burta.toUpperCase()} · ${z.length}`),
        ...z.slice(0, 11).map(({ o, w }) => h('div', { style: linia + 'border-top:1px solid rgba(255,255,255,.1);box-sizing:border-box' },
          `${'nr' in o ? `${o.typ} ${o.nr}` : o.nazwa} · ${w.namiar > 0 ? '+' : ''}${w.namiar}° · ${km(w.d)} km`
          + ('nr' in o && o.v ? ` · ${mmss(Math.max(0, (w.d - ZASIEG_OGNIA_KM) / o.v))}` : ''))),
        z.length ? null : h('div', { style: linia + 'opacity:.6' }, 'brak')));
  };
  st.progZblizenia = Math.round(100 * N('prog_zblizenia'));
  const progKolizji = 30 * N('prog_kolizji');
  // kurs kolizyjny: najmniejsza odległość w ciągu 120 s ruchu po prostej (względem okrętu) poniżej progu
  const cpa = (o) => {
    const vx = (o.v || 0) * Math.sin(rad(o.kurs || 0)) - j.v * Math.sin(rad(j.kurs)), vy = (o.v || 0) * Math.cos(rad(o.kurs || 0)) - j.v * Math.cos(rad(j.kurs));
    const dx = o.x - j.x, dy = o.y - j.y, vv = vx * vx + vy * vy;
    const tt = vv > 0 ? Math.max(0, Math.min(120, -(dx * vx + dy * vy) / vv)) : 0;
    return Math.hypot(dx + vx * tt, dy + vy * tt);
  };
  const kolizja = obce.some((o) => cpa(o) <= progKolizji);
  const alarm = obce.some((o) => odl(o, j) <= st.progZblizenia) || kolizja;
  const sektor = { 'sektor dziobowy lewej burty': [-90, 0], 'sektor dziobowy prawej burty': [0, 90], 'sektor rufowy lewej burty': [180, 270], 'sektor rufowy prawej burty': [90, 180] };
  const przelacz = (klucz) => ({ wl: st[klucz], klik: () => { st[klucz] = !st[klucz]; akcje.odswiez(); } });
  const filtr = (k) => ({ wl: f[k], klik: () => { f[k] = !f[k]; akcje.odswiez(); } });
  const cyklicznie = (pole, wartosci, opis) => ({ etykieta: `${opis}: ${st[pole]}`, klik: () => { st[pole] = wartosci[(wartosci.indexOf(st[pole]) + 1) % wartosci.length]; akcje.odswiez(); } });
  const skala = (km) => ({ wl: st.skala === km && (st.zoom.radar || 1) === 1, klik: () => { st.skala = km; st.zoom.radar = 1; akcje.odswiez(); } });
  const wyslijDoOslon = () => {
    let ile = 0;
    for (const [gi, burta] of [[0, 'lewa'], [1, 'prawa']]) {
      const g = j.generatory[gi];
      const hz = obce.filter((o) => 'nr' in o && wzgledem(j, o).burta === burta && st.hzPamiec.has(o.id)).map((o) => st.hzPamiec.get(o.id));
      if (g && hz.length) { ile++; akcje.rozkaz({ generator_id: g.id, kod: 'przestrojenie_preset', hz: stopienWGore(j.stopnie, Math.max(...hz)), pulpit: 'Radar' }); }
    }
    if (!ile) akcje.komunikat('Brak zagrożeń ze zmierzonym Hz — Hz mierzą sensory (od 60 km).');
  };
  const wybierz = (o) => { st.oznaczony = ('nr' in o ? 'k' : 'j') + o.id; akcje.odswiez(); };
  const w = {
    'EKRAN RADARU · sylwetka ISD zawsze w środku · bliski zasięg 12 km na bieżąco · średni do 60 km odświeżany wiązką · kontakty IFF (własne, obce, nieznane) · klucze jako jeden symbol · tory i prognozy torów · pociski': {
      ekran: () => powiekszany(st, akcje, 'radar', (z) => ekranPlot(s, st, { zasieg: st.skala / z, srodek: j, pierscienie: [st.skala / 4 / z, st.skala / 2 / z, st.skala / z].map(zaokr),
        hz: st.syncSensory, wybierz, obiekty: [...widoczne, j], sektor: st.sektor ? sektor[st.sektor] : null, tory: st.tory, prognozy: st.prognozy,
        // zmarszczki nadprzestrzeni z sensorów dalekiego zasięgu — na mostku ISD bez konsoli Sensory widzi je radar (L6)
        zmarszczki: zmarszczkiSensorow(s, st, j),
        wiazkaWl: aktywny, linie: N('radar_zrodlo') >= 0.5 ? obce.filter((o) => !('nr' in o) && ((o.nastawy?.radar_aktywny ?? 1) >= 0.5 || (o.nastawy?.zaklocanie ?? 0) >= 0.5)) : [],
        strefy: [{ r: RADAR_BLISKI_KM, opis: aktywny ? 'na bieżąco' : 'tryb bierny' }, ...(aktywny ? [{ r: R, opis: `granica radaru ${opisOdl(R)}` }] : []),
          ...(minD > 0.5 ? [{ r: minD, opis: 'tłumienie' }] : [])] })) },
    'skala: 12 km': skala(12), 'skala: 30 km': skala(30), 'skala: 60 km': skala(60),
    'odczyt: kontakty obce': { etykieta: `kontakty obce: ${obce.length}` },
    'odczyt: kontakty własne': { etykieta: `kontakty własne: ${wlasne.length}` },
    'LISTA ZAGROŻEŃ LEWEJ BURTY · namiar, odległość, czas do zasięgu ognia': { ekran: lista('lewa') },
    'LISTA ZAGROŻEŃ PRAWEJ BURTY · namiar, odległość, czas do zasięgu ognia': { ekran: lista('prawa') },
    'filtr: własne': filtr('wlasne'), 'filtr: obce': filtr('obce'), 'filtr: klucze myśliwców': filtr('klucze'), 'filtr: okręty': filtr('okrety'),
    'filtr: pociski i bolty': filtr('pociski'), 'filtr: nieznane': filtr('nieznane'),
    'oznacz kontakt': { etykieta: st.oznaczony ? 'oznaczony (dotknij kontaktu)' : 'oznacz kontakt (dotknij na ekranie)', klik: () => { st.oznaczony = null; akcje.odswiez(); } },
    'śledź kontakt (tor)': { wl: !!st.sledzony, klik: () => { st.sledzony = st.sledzony ? null : st.oznaczony; st.tory = true; akcje.odswiez(); } },
    'pokaż tory': przelacz('tory'), 'pokaż prognozy torów': przelacz('prognozy'),
    // alarm: dotknięcie potwierdza (wycisza) do chwili, aż zmieni się zestaw zagrożeń
    'ALARM ZBLIŻENIA': (() => {
      const podpis = obce.filter((o) => odl(o, j) <= st.progZblizenia || cpa(o) <= progKolizji).map(idObiektu).sort().join(',');
      const wyciszony = alarm && st.alarmPotwierdzony === podpis;
      return { kolor: alarm && !wyciszony ? '#ff3333' : undefined, wl: alarm && !wyciszony,
        etykieta: !alarm ? 'ALARM ZBLIŻENIA' : wyciszony ? 'alarm potwierdzony' : kolizja ? `KURS KOLIZYJNY · < ${opisOdl(progKolizji)}` : `ALARM ZBLIŻENIA · < ${opisOdl(st.progZblizenia)}`,
        klik: () => { st.alarmPotwierdzony = alarm ? podpis : null; akcje.odswiez(); } };
    })(),
    'suwak: próg alarmu zbliżenia': n.suwak('prog_zblizenia', 'próg alarmu', (v) => opisOdl(Math.round(100 * v))),
    'suwak: próg alarmu kursu kolizyjnego': n.suwak('prog_kolizji', 'próg kolizji', (v) => opisOdl(Math.round(30 * v))),
    'suwak: tempo omiatania': n.suwak('radar_tempo', 'omiatanie', (v) => `${Math.round(3 + 9 * v)} s/obrót`),
    'suwak: maksymalny zasięg radaru': { ...n.zakres('radar_zasieg_max', 'radar_zasieg_min', '', ''),
      etykieta: `zasięg ${opisOdl(R)}`, etykietaMin: '' },
    'suwak: maksymalna czułość odbiornika': { ...n.zakres('radar_czul_max', 'radar_czul_min', '', ''),
      etykieta: `czułość ${Math.round(czulosc * 100)}%${szum.length ? ' · SZUM' : ''}`, etykietaMin: '' },
    'suwak: moc nadajnika': n.suwak('radar_moc', 'moc nadajnika', (v) => `×${(0.5 + v).toFixed(2)}`),
    'suwak: wzmocnienie odbiornika': n.suwak('radar_rx', 'wzmocnienie odbiornika', (v) => `×${(0.5 + v).toFixed(2)}`),
    'wzmocnij nadajnik (zasięg)': n.wzmocnij('radar_tx', 'wzmocnij nadajnik (zasięg ×1,5)'),
    'wzmocnij odbiornik (czułość)': n.wzmocnij('radar_rx', 'wzmocnij odbiornik (czułość ×1,3)'),
    'zakłócenia: tłumienie': n.przelacznik('radar_tlumienie', 'zakłócenia: tłumienie (bez szumu, zasięg ×0,9)'),
    'zakłócenia: wskaż źródło': n.przelacznik('radar_zrodlo', 'zakłócenia: wskaż źródło emisji'),
    'synchronizacja IFF z konsolą myśliwców': n.przelacznik('sync_radar_iff'),
    'synchronizacja z kontrolą ognia (przydział celów)': n.przelacznik('sync_radar_ko'),
    'tryb bierny (nasłuch)': { wl: !aktywny, przelacznik: true, klik: () => n.ustaw('radar_aktywny', 0), etykieta: aktywny ? 'tryb bierny (nasłuch)' : `TRYB BIERNY · tylko ${opisOdl(RADAR_BLISKI_KM)}` },
    'tryb aktywny (emisja)': { wl: aktywny, przelacznik: true, klik: () => n.ustaw('radar_aktywny', 1) },
    'wyślij namiar zagrożenia do turbolaserów': { klik: () => {
      const cel = obce.filter((o) => !('nr' in o)).sort((a, b) => odl(a, j) - odl(b, j))[0];
      if (!cel) return akcje.komunikat('Brak okrętu wroga na radarze.');
      if (!j.ster) return akcje.komunikat('Wskazanie celu jest nieczynne (kod 076).');
      akcje.rozkaz({ jednostka_id: j.id, kod: 'cel_ognia', cel_nr: cel.nr_jednostki, pulpit: 'Radar' });
    } },
    'synchronizacja z sensorami (dane skanu, Hz celów)': przelacz('syncSensory'),
    'synchronizacja z nawigacją (kurs i prędkość własna)': { ...przelacz('syncNawigacja'), etykieta: st.syncNawigacja ? `kurs ${Math.round(j.kurs)}° · ${kms(j.v)}` : undefined },
    'wyślij namiar zagrożenia do osłon': { klik: wyslijDoOslon },
    'kasuj ślady': { klik: () => { st.slady.clear(); akcje.odswiez(); } },
    'zamroź obraz': przelacz('zamrozony'),
  };
  for (const nazwa of Object.keys(sektor)) w[nazwa] = { wl: st.sektor === nazwa, klik: () => { st.sektor = st.sektor === nazwa ? null : nazwa; akcje.odswiez(); } };
  return pulpit(j.profil, 'Radar', w);
}

// ------------------------------------------------------------------------------------------- Sensory
// Zmarszczki nadprzestrzeni z nastaw sensorów: zasięg = zasięg skanu × (0,5 + zasięg J), klucze z zewnątrz do połowy
// (pełny przy wzmocnionym skanie nadprzestrzeni); elipsa maleje z czasem integracji i pasmem; pojawia się po 4 × czas
// integracji s obserwacji. Te same zmarszczki widzi Nawigacja po synchronizacji z sensorami.
function zmarszczkiSensorow(s, st, j) {
  const N = (k) => (st.nastawyCzeka?.[k]?.v ?? j.nastawy?.[k] ?? 0);
  if (!st.sladyNad) return [];
  const zasieg = (j.zasieg_sensorow_km || 1000) * (0.5 + N('sens_nad'));
  const wzmNad = j.wzmocnienia?.skan_nad?.stan === 'dziala';
  const teraz = zegar(st);
  const integr = N('sens_integr'), pasmo = N('sens_pasmo');
  return [
    ...s.jednostki.filter((x) => x.stan === 'oczekuje' && odl(x, j) <= zasieg).map((x) => ({ o: x, slaba: false, r0: 20, opis: `${x.nazwa} · wyjście za ${mmss(x.wejscie_za_s)}` })),
    ...s.klucze.filter((k) => k.z_zewnatrz && k.stan === 'hangar' && k.start_za_s != null && k.strona !== j.strona && odl(k, j) <= zasieg / (wzmNad ? 1 : 2))
      .map((k) => ({ o: k, slaba: !wzmNad, r0: 40, opis: `klucze? · ${mmss(k.start_za_s)}` })),
  ].map(({ o, slaba, r0, opis }) => {
    const id = idObiektu(o);
    if (!st.zmarszczki.has(id)) st.zmarszczki.set(id, teraz);
    const t = teraz - st.zmarszczki.get(id);
    if (t < 4 * integr) return null;
    return { x: o.x, y: o.y, slaba, opis, r: (r0 * (1.5 - pasmo) * (wzmNad ? 0.5 : 1)) / (1 + t / (10 * (1.5 - integr))) };
  }).filter(Boolean);
}

function sensory(s, st, akcje) {
  const j = wlasna(s);
  const zasieg = j.zasieg_sensorow_km || 1000;
  // MECHANIKA 11.4 (Sensory): skan od 60 km do zasięgu (moc sensorów), wiązka 6 s. Tryb bierny — widać tylko emitujących
  // (radar aktywny albo zakłócanie), bez pomiaru Hz. Pasmo: niskie — małe cele daleko, wysokie — mniejsza elipsa. Hz
  // mierzone tylko w paśmie Hz (dolna…górna granica), z błędem zależnym od liczby próbek (0 przy wzmocnionej rozdzielczości).
  const n = nastawyKonsoli(j, st, akcje, 'Sensory');
  const N = n.N;
  const aktywny = N('sens_aktywny') >= 0.5;
  const rozdz = j.wzmocnienia?.skan_rozdz?.stan === 'dziala';
  const zasiegKluczy = zasieg * Math.min(1, 1.5 - N('sens_pasmo')) * (rozdz ? 1.2 : 1);
  const wszystkie = [...s.klucze.filter((k) => k.stan === 'w_locie' && N('skan_min') < 0.5), ...s.jednostki.filter((x) => x.id !== j.id && x.stan !== 'oczekuje')]
    .filter((o) => aktywny || (!('nr' in o) && o.strona !== j.strona && ((o.nastawy?.radar_aktywny ?? 1) >= 0.5 || (o.nastawy?.zaklocanie ?? 0) >= 0.5)));
  const wSkanie = echo(st, 'skan', j, wszystkie, TEMPO_SKANU_S, (o) => { const d = odl(o, j); return d >= RADAR_KM && d <= ('nr' in o ? zasiegKluczy : zasieg); });
  const hash = (x) => { let hh = 2166136261; for (const c of String(x)) hh = Math.imul(hh ^ c.charCodeAt(0), 16777619); return ((hh >>> 0) % 1000) / 1000; };
  if (aktywny && st.skan) for (const o of wSkanie) {
    if (!('nr' in o) || o.strona === j.strona) continue;
    if (o.hz < N('sens_hz_min') * 3600 || o.hz > N('sens_hz_max') * 3600) continue;
    const blad = rozdz ? 0 : (hash(o.id) - 0.5) * 0.2 * (1 - N('sens_probki'));
    st.hzPamiec.set(o.id, Math.round(o.hz * (1 + blad)));
  }
  const wrogie = s.klucze.filter((k) => k.stan === 'w_locie' && k.strona !== j.strona);
  const zmierzone = wrogie.filter((k) => st.hzPamiec.has(k.id)).map((k) => ({ ...k, hz: st.hzPamiec.get(k.id) }));
  const zmarszczki = zmarszczkiSensorow(s, st, j);
  const poziomy = j.zasiegi_sensorow || [1000, 3000, 10000, 30000];
  const moc = { etykieta: `zasięg ${opisOdl(zasieg)} · ${kosztSensorow(zasieg)} porcji`,
    klik: () => akcje.rozkaz({ jednostka_id: j.id, kod: 'sensory_zasieg', zasieg_km: poziomy[(poziomy.indexOf(zasieg) + 1) % poziomy.length], pulpit: 'Sensory' }) };
  // grupy celów: typ maszyny → maksimum Hz zmierzonych kluczy (klucz mierzony jako jeden cel)
  const grupy = {};
  for (const k of zmierzone) { const g = grupy[k.typ] ||= { typ: k.typ, maszyna: k.maszyna, hz: 0, n: 0 }; g.hz = Math.max(g.hz, k.hz); g.n++; }
  const lista = Object.values(grupy).sort((a, b) => b.hz - a.hz);
  if (st.grupa && !grupy[st.grupa]) st.grupa = null;
  const cel = st.grupa ? grupy[st.grupa] : lista[0];
  const widmo = () => {
    const maks = 3600, Wd = 300, Hd = 160;
    const e = svg('svg', { viewBox: `0 0 ${Wd} ${Hd}`, style: `width:100%;height:100%;display:block;${CZCIONKA}` });
    const x = (hz) => 8 + (hz / maks) * (Wd - 16);
    for (const hz of [900, 1800, 2700, 3600]) {
      e.append(svg('line', { x1: x(hz), y1: 4, x2: x(hz), y2: Hd - 14, stroke: 'rgba(77,226,201,.2)' }));
      e.append(svg('text', { x: x(hz) - 12, y: Hd - 3, fill: 'rgba(77,226,201,.7)', 'font-size': 9 }, hz));
    }
    j.generatory.forEach((g, i) => {
      e.append(svg('line', { x1: x(g.hz_skuteczne), y1: 4, x2: x(g.hz_skuteczne), y2: Hd - 14, stroke: '#99ff99', 'stroke-width': 2, 'stroke-dasharray': i ? '4 3' : '' }));
      e.append(svg('text', { x: x(g.hz_skuteczne) + 3, y: 12 + i * 11, fill: '#99ff99', 'font-size': 9 }, `osłona ${i ? 'P' : 'L'} ${g.hz_skuteczne}`));
    });
    lista.forEach((g, i) => {
      const y = 30 + i * 18;
      e.append(svg('rect', { x: 8, y, width: Math.max(2, x(g.hz) - 8), height: 12, fill: g === cel ? '#ff6b55' : 'rgba(255,107,85,.5)' }));
      e.append(svg('text', { x: 12, y: y + 10, fill: '#fff', 'font-size': 9 }, `${g.maszyna} ×${g.n} · ${g.hz} Hz`));
    });
    if (!lista.length) e.append(svg('text', { x: 10, y: 40, fill: 'rgba(255,255,255,.6)', 'font-size': 11 }, 'brak zmierzonych celów (skan od 60 km)'));
    return e;
  };
  const wyslij = () => {
    if (!cel) return akcje.komunikat('Brak zmierzonego celu do wysłania.');
    const hz = stopienWGore(j.stopnie, cel.hz);
    for (const g of j.generatory) akcje.rozkaz({ generator_id: g.id, kod: 'przestrojenie_preset', hz, pulpit: 'Sensory' });
  };
  const w = {
    'EKRAN SKANU · przestrzeń normalna (kontakty, elipsa błędu, sygnatura) i nadprzestrzeń (zmarszczki wejścia, odcinki skoków, prognoza wyjścia)': {
      ekran: () => powiekszany(st, akcje, 'skan', (z) => ekranPlot(s, st, { zasieg: zasieg / z, srodek: j, pierscienie: [RADAR_KM, zasieg / 2, zasieg].map((r) => zaokr(r / z)),
        tempo: TEMPO_SKANU_S, maska: RADAR_KM, hz: st.skan, zmarszczki, obiekty: st.kontaktyNormalne ? [...wSkanie, j] : [j] })) },
    'suwak: przydział mocy sensorów': { ...moc, poz: Math.max(0, poziomy.indexOf(zasieg)) / (poziomy.length - 1),
      ustawPoz: (v) => akcje.rozkaz({ jednostka_id: j.id, kod: 'sensory_zasieg', zasieg_km: poziomy[Math.round(v * (poziomy.length - 1))], pulpit: 'Sensory' }) },
    'suwak: maksymalna moc skanu': { zakres: { max: Math.max(0, poziomy.indexOf(zasieg)) / (poziomy.length - 1), min: null },
      ustawZakres: (v) => akcje.rozkaz({ jednostka_id: j.id, kod: 'sensory_zasieg', zasieg_km: poziomy[Math.round(v * (poziomy.length - 1))], pulpit: 'Sensory' }),
      etykieta: `moc skanu: ${opisOdl(zasieg)}`, etykietaMin: '' },
    'suwak: zasięg J skanu nadprzestrzeni (koszt k·J^1,618)': n.suwak('sens_nad', 'zasięg skanu nadprzestrzeni', (v) => opisOdl(zasieg * (0.5 + v))),
    'suwak: pasmo skanu (niskie: małe cele · wysokie: dokładna pozycja)': n.suwak('sens_pasmo', 'pasmo skanu', (v) => (v < 0.4 ? 'niskie' : v > 0.6 ? 'wysokie' : 'średnie')),
    'suwak: górna granica pasma skanu (Hz)': n.zakres('sens_hz_max', 'sens_hz_min', 'pasmo Hz do', 'od', (v) => `${Math.round(v * 3600)} Hz`),
    'suwak: czas integracji skanu nadprzestrzeni': n.suwak('sens_integr', 'czas integracji', (v) => `${(4 * v).toFixed(1)} s`),
    'suwak: liczba próbek pomiaru Hz': n.suwak('sens_probki', 'próbki Hz', (v) => `±${Math.round(10 * (1 - v))}%`),
    'wzmocnij skan nadprzestrzeni': n.wzmocnij('skan_nad', 'wzmocnij skan nadprzestrzeni'),
    'wzmocnij rozdzielczość skanu przestrzeni normalnej': n.wzmocnij('skan_rozdz', 'wzmocnij rozdzielczość skanu'),
    'tryb bierny (nasłuch)': { wl: !aktywny, przelacznik: true, klik: () => n.ustaw('sens_aktywny', 0), etykieta: aktywny ? 'tryb bierny (nasłuch)' : 'TRYB BIERNY · tylko emitujący' },
    'tryb aktywny (emisja)': { wl: aktywny, przelacznik: true, klik: () => n.ustaw('sens_aktywny', 1) },
    'zakłócanie (walka elektroniczna)': n.przelacznik('zaklocanie', N('zaklocanie') >= 0.5 ? 'ZAKŁÓCANIE · baterie wroga −celność' : 'zakłócanie (walka elektroniczna)'),
    'wyrównaj czułość sensorów': n.wyrownaj('sensory', 'wyrównaj czułość sensorów'),
    'synchronizacja z konsolą nawigacji (prognoza wyjścia)': n.przelacznik('sync_sens_nav'),
    'synchronizacja z kontrolą ognia (cele)': n.przelacznik('sync_ko_sens'),
    'wyślij Hz celu do kontroli ognia': { etykieta: 'wyślij Hz celów do baterii (auto Hz)', wl: N('sync_tl_sens') >= 0.5,
      klik: () => n.ustaw('sync_tl_sens', N('sync_tl_sens') >= 0.5 ? 0 : 1) },
    'odczyt: koszt skanu (porcje)': { etykieta: `koszt: ${kosztSensorow(zasieg)} porcji` },
    'filtr: ślady nadprzestrzenne': { wl: st.sladyNad, klik: () => { st.sladyNad = !st.sladyNad; akcje.odswiez(); } },
    'EKRAN: WIDMO Hz GRUP CELÓW · baza i bieżący odczyt · wykryte skany wroga': { ekran: widmo },
    'skan Hz celu (wybór grupy)': { etykieta: cel ? `cel: ${cel.maszyna} · ${cel.hz} Hz` : 'skan Hz celu (brak celów)',
      klik: () => { if (!lista.length) return; const i = lista.indexOf(cel); st.grupa = lista[(i + 1) % lista.length].typ; akcje.odswiez(); } },
    'wyślij Hz celu do konsoli osłon': { klik: wyslij, etykieta: cel ? `wyślij ${stopienWGore(j.stopnie, cel.hz)} Hz do osłon` : undefined },
    'SKANUJ': { wl: st.skan, klik: () => { st.skan = !st.skan; akcje.odswiez(); }, etykieta: st.skan ? 'SKAN AKTYWNY' : 'SKANUJ' },
    'filtr: kontakty w przestrzeni normalnej': { wl: st.kontaktyNormalne, klik: () => { st.kontaktyNormalne = !st.kontaktyNormalne; akcje.odswiez(); } },
    'odczyt: elipsa błędu': { etykieta: `w skanie: ${wSkanie.length} · zmarszczki: ${zmarszczki.length} · Hz znane: ${zmierzone.length}` },
  };
  return pulpit(j.profil, 'Sensory', w);
}

// ------------------------------------------------------------------------------------------- wspólne dla kluczy
const RANGA = { as: 'as', standard: 'standardowy', kadet: 'kadet' };
const wlasneKlucze = (s, j) => s.klucze.filter((k) => k.strona === j.strona && !k.ai).sort((a, b) => a.nr - b.nr);
const doKlucza = (akcje, k, kod, pulpit) => akcje.rozkaz({ klucz_id: k.id, kod, pulpit });
const lampa = (k, etykieta) => ({ kolor: (LAMPA[k.stan] || LAMPA.hangar)[0], kolorTekstu: (LAMPA[k.stan] || LAMPA.hangar)[1], etykieta });

// ------------------------------------------------------------------------------------------- nastawy (Osłony, Reaktory)
// MECHANIKA 11.4: suwaki 0…1 i przełączniki okrętu (rozkaz nastawa / synchronizuj / przelacz, 2–12 s przygotowania),
// wzmocnienia (rozkaz wzmocnij: 3 s, działa 12 s, odnowienie 24 s) i wyrównania grup. Do czasu odpowiedzi serwera
// konsola pokazuje wartość wysłaną (czekającą), żeby suwak nie wracał na chwilę na stare miejsce.
const r4 = (v) => Math.round(v * 10000) / 10000;
// Alarm okrętu (0 — brak, 0,5 — żółty, 1 — czerwony) ustawia naraz reaktory pomocnicze P1–P3 i gotowość myśliwców
// (serwer: BITWA_ALARM_NASTAWY) — konsola pokazuje je od razu, bez czekania na odpowiedź.
const ALARM_NASTAWY = ['alarm', 'alarm_mysl', 'moc_przedni', 'moc_przedni_1', 'moc_przedni_2', 'moc_zapas', 'uzbr_max'];
// Osłony bez mocy: L1 daje im 0% rdzenia, a reaktor osłon P2 stoi (zasil.os_hz — ile z Hz utrzymuje dostarczona moc).
export const zasilanieOslon = (j) => Math.min(1, Math.max(0, j?.zasil?.os_hz ?? 1));
const zywyGenerator = (j, g) => (zasilanieOslon(j) > 0 ? g : { ...g, hz_osiagane: 0 });
export function nastawyKonsoli(j, st, akcje, pulpitNazwa) {
  const serwer = j.nastawy || {};
  const czeka = (st.nastawyCzeka ||= {});
  for (const [k, c] of Object.entries(czeka)) if (Math.abs((serwer[k] ?? -1) - c.v) < 1e-6 || Date.now() - c.t > 20000) delete czeka[k];
  const N = (k) => czeka[k]?.v ?? serwer[k] ?? 0;
  const brak = () => akcje.komunikat('Nastawy osłon i reaktorów są nieczynne (kod 078).');
  const ustaw = (k, v) => {
    if (!j.nastawy_mozliwe) return brak();
    const klucze = k === 'alarm' ? ALARM_NASTAWY : [k], wpis = { v: r4(v), t: Date.now() };
    for (const x of klucze) czeka[x] = wpis;
    // odmowa serwera — konsola wraca od razu do stanu okrętu
    Promise.resolve(akcje.rozkaz({ jednostka_id: j.id, kod: 'nastawa', nastawa: k, wartosc: r4(v), pulpit: pulpitNazwa })).then((r) => {
      if (r?.ok !== false) return;
      for (const x of klucze) if (czeka[x] === wpis) delete czeka[x];
      akcje.odswiez();
    }).catch(() => {});
    akcje.odswiez();
  };
  const proc = (v) => `${Math.round(v * 100)}%`;
  return {
    N, ustaw,
    przelacznik: (k, opis) => ({ wl: N(k) >= 0.5, przelacznik: true, klik: () => ustaw(k, N(k) >= 0.5 ? 0 : 1),
      etykieta: opis ? `${opis}${czeka[k] ? ' …' : ''}` : undefined }),
    suwak: (k, opis, fmt = proc) => ({ poz: N(k), ustawPoz: (v) => ustaw(k, v), etykieta: `${opis}: ${fmt(N(k))}${czeka[k] ? ' …' : ''}` }),
    // szary suwak: jeden (górny) uchwyt — wartość maks.; dolna granica zostaje na wartości domyślnej
    zakres: (kMax, kMin, opisMax, opisMin, fmt = proc) => ({ zakres: { max: N(kMax), min: null },
      ustawZakres: (v) => ustaw(kMax, v), etykieta: `${opisMax} ${fmt(N(kMax))}`, etykietaMin: '' }),
    wzmocnij: (cel, opis) => {
      const s = j.wzmocnienia?.[cel];
      const stan = !s ? '' : s.stan === 'dziala' ? ` · aktywne ${Math.ceil(s.za_s)} s` : s.stan === 'przygotowanie' ? ` · za ${Math.ceil(s.za_s)} s` : ` · odnowienie ${Math.ceil(s.za_s)} s`;
      return { wl: s?.stan === 'dziala', etykieta: `${opis}${stan}`, klik: () => (j.nastawy_mozliwe
        ? akcje.rozkaz({ jednostka_id: j.id, kod: 'wzmocnij', cel, pulpit: pulpitNazwa }) : brak()) };
    },
    wyrownaj: (grupa, opis) => ({ etykieta: opis, klik: () => (j.nastawy_mozliwe
      ? akcje.rozkaz({ jednostka_id: j.id, kod: 'wyrownaj', grupa, pulpit: pulpitNazwa }) : brak()) }),
  };
}

// ------------------------------------------------------------------------------------------- Osłony
// Ekran żył generatora: lampka = żyła; świeci, gdy n mod (N/f) = 0 (MECHANIKA 3.1); martwa — ciemnoczerwona.
export function ekranZyl(g, opcje = {}) {
  const K = g.siatka_k || 60, n = g.n || 3600, f = g.hz_osiagane || 0, krok = f && n % f === 0 ? n / f : 0;
  const martwe = Uint8Array.from(atob(g.martwe_b64 || ''), (c) => c.charCodeAt(0));
  const temp = Uint8Array.from(atob(g.temperatury_b64 || ''), (c) => c.charCodeAt(0));
  // Jak w prototypie konsoli osłon: świecąca żyła — barwa od turkusu (zimna) do czerwieni (40° do przepalenia),
  // jasność spada przy przeciążeniu generatora; nieaktywna — ciemna; martwa — ciemnoczerwona. Cały ekran to żyły.
  const jasnosc = 10 + 52 * Math.min(1.1, 100 / Math.max(100, g.obciazenie_proc || 0));
  // Na ekranie żyły pracujące stoją w szachownicy: kolejne świecące miejsca to kolejne pracujące żyły, ciemne — pozostałe.
  const swieci = szachownica(n, K, krok ? f : 0), zyla = new Uint16Array(n);
  for (let m = 0, v1 = krok - 1, v0 = 0; m < n; m++) {
    if (swieci[m]) { zyla[m] = v1; v1 += krok; continue; }
    if (krok) while ((v0 + 1) % krok === 0) v0++;
    zyla[m] = v0++;
  }
  return siatkaLampek(n, K, (m) => {
    const i = zyla[m];
    if ((martwe[i >> 3] >> (i & 7)) & 1) return [92, 22, 22];
    if (krok && (i + 1) % krok === 0) return hsl(190 - Math.min(1, (temp[i] || 0) / 40) * 190, 85, jasnosc);
    return [16, 26, 34];
  }, opcje);
}

function oslony(s, st, akcje) {
  const j = wlasna(s);
  const [L, P] = j.generatory;
  const stopnie = j.stopnie;
  // Szary suwak: zakres trybu automatycznego — dwa uchwyty na skali 0…N Hz (N = liczba żył: 3600 u góry, 1800 w połowie).
  // Dotknięcie przesuwa bliższy uchwyt na najbliższy stopień natywny.
  // Szary suwak = Hz generatora (jeden uchwyt, tylko stopnie natywne: 3600 u góry, 1800 w połowie, 1200 na 1/3 …);
  // przestawienie to przestrojenie ręczne (12 s) i wyłącza tryb automatyczny.
  const zakres = (g) => g && ({
    zakres: { max: (st.hzCel[g.id] ?? g.hz_zadane) / (g.n || 3600), min: null },
    etykieta: `${g.hz_osiagane}${g.hz_zadane !== g.hz_osiagane ? ` → ${g.hz_zadane}` : ''} Hz${g.auto ? ' · auto' : ''}`, etykietaMin: '',
    ustawZakres: (wartosc) => {
      const hz = najblizszyStopien(g.n || 3600, wartosc);
      st.hzCel[g.id] = hz;
      akcje.rozkaz({ generator_id: g.id, kod: 'przestrojenie_reczne', hz, pulpit: 'Osłony' });
    },
  });
  for (const g of [L, P]) if (g && st.hzCel[g.id] === g.hz_zadane) delete st.hzCel[g.id];
  const w = {
    'GENERATOR LEWY · SIATKA 60×60 (3600 lampek) · ekran dynamiczny · żyły: świecące / martwe / temperatura': L && { ekran: () => ekranZyl(zywyGenerator(j, L)) },
    'GENERATOR PRAWY · SIATKA 60×60 (3600 lampek) · ekran dynamiczny · żyły: świecące / martwe / temperatura': P && { ekran: () => ekranZyl(zywyGenerator(j, P)) },
    'suwak: maksymalna częstotliwość lewego generatora osłon': zakres(L),
    'suwak: maksymalna częstotliwość prawego generatora osłon': zakres(P),
    'wyrównaj osłony': { etykieta: 'wyrównaj osłony (oba na auto)', klik: () => j.generatory.forEach((g) => akcje.rozkaz({ generator_id: g.id, kod: 'auto', pulpit: 'Osłony' })) },
  };
  // Sektory osłon (MECHANIKA 11.4): pokrycie granic (przeciek na styku sektorów, koszt mocy), wzmocnienia (12 s: mniej
  // energii przebija do kadłuba w tym sektorze, ciepło rdzenia), synchronizacje (pojemność generatora burty, rufa).
  const n = nastawyKonsoli(j, st, akcje, 'Osłony');
  const SEKT = { dziob: 'osłony dziobowej', dol_l: 'dolnej osłony lewej burty', gora_l: 'górnej osłony lewej burty',
    rufa_l: 'lewej osłony rufowej', rufa_p: 'prawej osłony rufowej',
    hangar: 'osłony hangarów', gora_p: 'górnej osłony prawej burty', dol_p: 'dolnej osłony prawej burty' };
  for (const [s, opis] of Object.entries(SEKT)) w[`suwak: stopień pokrycia granic ${opis}`] = n.suwak('pokr_' + s, `pokrycie granic ${opis}`);
  const WZM = { dziob: 'wzmocnij osłony dziobowe', gora_l: 'wzmocnij górne osłony lewej burty', gora_p: 'wzmocnij górne osłony prawej burty',
    dol_l: 'wzmocnij dolne osłony lewej burty', dol_p: 'wzmocnij dolne osłony prawej burty', rufa_l: 'wzmocnij lewą osłonę rufową', rufa_p: 'wzmocnij prawą osłonę rufową',
    hangar: 'wzmocnij osłonę hangaru' };
  for (const [cel, tekst] of Object.entries(WZM)) w[tekst] = n.wzmocnij(cel, tekst);
  // starsze konsole mają jeden suwak i jeden przycisk rufy — sterują obiema połówkami naraz
  const rufaL = n.suwak('pokr_rufa_l', 'pokrycie granic osłony rufowej'), wzmL = n.wzmocnij('rufa_l', 'wzmocnij osłony rufowe'), wzmP = n.wzmocnij('rufa_p', '');
  w['suwak: stopień pokrycia granic osłony rufowej'] = { ...rufaL, ustawPoz: (v) => { n.ustaw('pokr_rufa_l', v); n.ustaw('pokr_rufa_p', v); } };
  w['wzmocnij osłony rufowe'] = { ...wzmL, klik: () => { wzmL.klik(); wzmP.klik(); } };
  const SYNC = {
    'synchronizacja z lewą baterią turbolaserów': 'sync_os_tl_l', 'synchronizacja z prawą baterią turbolaserów': 'sync_os_tl_p',
    'synchronizacja z lewym promieniem ściągającym': 'sync_os_pr_l', 'synchronizacja z prawym promieniem ściągającym': 'sync_os_pr_p',
    'synchronizacja osłony rufowej z lewym silnikiem głównym': 'sync_rufa_sg_l', 'synchronizacja osłony rufowej z prawym silnikiem głównym': 'sync_rufa_sg_p',
    'synchronizacja osłony rufowej z lewymi silnikami manewrowymi': 'sync_rufa_sm_l', 'synchronizacja osłony rufowej z prawymi silnikami manewrowymi': 'sync_rufa_sm_p',
  };
  for (const [tekst, k] of Object.entries(SYNC)) w[tekst] = n.przelacznik(k);
  // Równaj z reaktorem: oba generatory na stopień natywny najbliższy częstotliwości bazowej z konsoli Reaktory (12 s).
  const bazowa = stopnie.reduce((a, b) => (Math.abs(b - n.N('czest_bazowa') * 3600) < Math.abs(a - n.N('czest_bazowa') * 3600) ? b : a), stopnie[0]);
  w['równaj częstotliwość z reaktorem'] = { etykieta: `równaj z reaktorem (${bazowa} Hz)`,
    klik: () => j.generatory.forEach((g) => akcje.rozkaz({ generator_id: g.id, kod: 'przestrojenie_reczne', hz: bazowa, pulpit: 'Osłony' })) };
  return pulpit(j.profil, 'Osłony', w);
}

// ------------------------------------------------------------------------------------------- Reaktory
// Kolejność zapalania lampek reaktora: równomiernie po całej siatce (ciąg złotego podziału), nie od lewego górnego rogu —
// k pierwszych lampek tej kolejności to k porcji rozsianych po kwadracie.
const KOLEJNOSC_REAKTORA = (() => {
  const n = 3600, ranga = new Int16Array(n);
  [...Array(n).keys()].sort((a, b) => ((a * 0.6180339887) % 1) - ((b * 0.6180339887) % 1)).forEach((i, r) => { ranga[i] = r; });
  return ranga;
})();
function reaktory(s, st, akcje) {
  const j = wlasna(s);
  const n = nastawyKonsoli(j, st, akcje, 'Reaktory');
  const z = j.zasil;
  const N = n.N;
  // Siatka 60×60 = moc rdzenia i reaktorów (porcje rozsiane po kwadracie): turkus — osłony, czerwień — baterie,
  // biel — silniki, fiolet — sensory i systemy podstawowe, ciemna zieleń — wolne, ciemne — poza mocą dostępną.
  // Przy dławieniu wolne porcje gasną na pomarańczowo; ciepło rdzenia w nagłówku.
  const ekran = () => {
    const nn = 3600;
    if (!z) {
      const pobor = j.pobor_oslon_proc || 0, os = Math.round(nn * pobor / 100);
      return h('div', { style: `display:flex;flex-direction:column;width:100%;height:100%;padding:3px;box-sizing:border-box;gap:3px;color:#cfe;font-size:max(7px,0.7cqw);${CZCIONKA}` },
        h('div', `osłony ${pobor}%`), siatkaLampek(nn, 60, (i) => (KOLEJNOSC_REAKTORA[i] < os ? [77, 226, 201] : [16, 26, 34])));
    }
    const skala = nn / Math.max(100, z.zrodla, z.zapotrzebowanie);
    const progi = [[z.pobor_os, [77, 226, 201]], [z.pobor_bron, [255, 90, 80]], [z.pobor_sil, [230, 236, 240]], [z.pobor_podst, [201, 155, 255]]];
    let suma = 0;
    const granice = progi.map(([v, k]) => { suma += v * skala; return [suma, k]; });
    const dostepne = z.zrodla * skala;
    const wolne = j.dlawienie ? [150, 70, 20] : [24, 70, 40];
    const niedobor = z.zapotrzebowanie > z.uzyte + 0.01;
    return h('div', { style: `display:flex;flex-direction:column;width:100%;height:100%;padding:3px;box-sizing:border-box;gap:3px;color:#cfe;font-size:max(7px,0.7cqw);${CZCIONKA}` },
      h('div', `moc ${z.zrodla.toFixed(0)} · pobór ${z.uzyte.toFixed(0)} · osłony ${z.pobor_os.toFixed(0)} · baterie ${z.pobor_bron.toFixed(0)} · silniki ${z.pobor_sil.toFixed(0)}`
        + ` · systemy ${z.pobor_podst.toFixed(0)}`),
      h('div', { style: `color:${j.dlawienie ? '#ff9a50' : j.cieplo > 70 ? '#ffd27a' : '#9fe8c8'}` },
        `ciepło rdzenia ${Math.round(j.cieplo || 0)}%${j.dlawienie ? ' · DŁAWIENIE (70% mocy)' : ''}${niedobor ? ' · NIEDOBÓR MOCY' : ''}`),
      siatkaLampek(nn, 60, (i) => {
        const r = KOLEJNOSC_REAKTORA[i];
        for (const [g, k] of granice) if (r < g) return k;
        return r < dostepne ? wolne : [16, 26, 34];
      }));
  };
  const procent = (k, mnoznik) => (v) => `${Math.round(v * mnoznik)}`;
  const w = {
    'REAKTOR GŁÓWNY (jonizacji słonecznej I-a2b) · SIATKA 60×60 (3600 lampek) · ekran dynamiczny · porcje mocy, ciepło, dławienie': { ekran },
    // zakresy: reaktor uzbrojenia (min — produkcja wymuszona, maks. — górna granica), generator mocy (udział rdzenia w puli)
    'suwak: maksymalna moc reaktora pomocniczego uzbrojenia': n.zakres('uzbr_max', 'uzbr_min', 'uzbrojenie maks.', 'min.'),
    'suwak: maksymalne obciążenie głównego generatora mocy': n.zakres('gen_max', 'gen_min', 'generator maks.', 'min.'),
    'suwak: przydział mocy dla turbolaserów': n.suwak('przydz_tl', 'dopalanie turbolaserów (do 50% norma)'),
    'suwak: przydział mocy dla dział jonowych': n.suwak('przydz_jon', 'działa jonowe', procent('przydz_jon', 10)),
    'suwak: przydział mocy dla silników jonowych': n.suwak('przydz_sil', 'dopalanie silników (do 50% norma)'),
    'suwak: przydział mocy dla osłon': n.suwak('przydz_os', 'moc reaktora P2 oddawana osłonom'),
    'suwak: przydział mocy dla hipernapędu': n.suwak('przydz_hiper', 'hipernapęd', procent('przydz_hiper', 10)),
    'suwak: moc przedniego reaktora pomocniczego': n.suwak('moc_przedni', 'moc przedniego', procent('moc_przedni', 20)),
    'suwak: moc zapasowego reaktora silników': n.suwak('moc_zapas', 'moc zapasowego', procent('moc_zapas', 20)),
    'suwak: częstotliwość wyjściowa generatora': n.suwak('czest_gen', 'częstotliwość generatora (optimum 50%)'),
    'suwak: napięcie wyjściowe generatora': n.suwak('napiecie_gen', 'napięcie generatora (optimum 50%)'),
    'suwak: gęstość hipermaterii w komorze': n.suwak('gestosc', 'gęstość hipermaterii'),
    'suwak: siła pola zamykającego komory': n.suwak('pole_komory', 'pole komory (chłodzi)'),
    // rozdział rdzenia (L1): 10% zawsze dla systemów, 90% dzielą osłony / silniki / broń; każdy na maksa — 30%, sam jeden — 90%
    ...Object.fromEntries([['os', 'osłony'], ['sil', 'silniki'], ['bron', 'broń']].map(([k, opis]) => [`suwak: rozdział mocy rdzenia — ${opis}`,
      n.suwak('rozdz_' + k, opis, (v) => `${Math.round((90 * v) / Math.max(1, N('rozdz_os') + N('rozdz_sil') + N('rozdz_bron')))}% rdzenia`
        + (z?.['budzet_' + k] != null && z.nom_W ? ` · ${((z['budzet_' + k] / 100) * z.nom_W).toExponential(2)} J/s` : ''))])),
    // wkład paliwa: jaka część mocy rdzenia (z SQL) jest włączona i idzie do rozdziału między podzespoły
    'suwak: wkład paliwa reaktora głównego': n.suwak('wklad_paliwa', 'wkład paliwa', (v) => `${Math.round(v * 100)}% mocy rdzenia`),
    'suwak: częstotliwość bazowa reaktora (wzorzec dla konsol)': n.suwak('czest_bazowa', 'częstotliwość bazowa', (v) => `${Math.round(v * 3600)} Hz`),
    'suwak: rezerwa mocy na salwę': n.suwak('rez_salwa', 'rezerwa na salwę', procent('rez_salwa', 10)),
    'suwak: rezerwa mocy awaryjnej': n.suwak('rez_awaryjna', 'rezerwa awaryjna', procent('rez_awaryjna', 20)),
    'wzmocnij reaktor główny': n.wzmocnij('glowny', 'wzmocnij reaktor główny'),
    'wzmocnij główny generator mocy': n.wzmocnij('generator', 'wzmocnij generator mocy'),
    'wzmocnij reaktor pomocniczy uzbrojenia': n.wzmocnij('uzbr', 'wzmocnij reaktor uzbrojenia'),
    'wzmocnij przedni reaktor pomocniczy': n.wzmocnij('przedni', 'wzmocnij przedni reaktor'),
    'wzmocnij zapasowy reaktor silników': n.wzmocnij('zapas', 'wzmocnij zapasowy reaktor'),
    'wzmocnij zasilanie lewej burty': n.wzmocnij('burta_l', 'wzmocnij zasilanie lewej burty'),
    'wzmocnij zasilanie prawej burty': n.wzmocnij('burta_p', 'wzmocnij zasilanie prawej burty'),
    'przełącz silniki na zasilanie zapasowe': n.przelacznik('przel_sil_zapas', N('przel_sil_zapas') >= 0.5 ? 'silniki na zasilaniu zapasowym' : 'przełącz silniki na zasilanie zapasowe'),
    'przełącz systemy podstawowe na przedni reaktor': n.przelacznik('przel_podst_przedni', N('przel_podst_przedni') >= 0.5 ? 'systemy podstawowe na przednim reaktorze' : 'przełącz systemy podstawowe na przedni reaktor'),
    'wyrównaj zasilanie baterii': n.wyrownaj('baterie', 'wyrównaj zasilanie baterii'),
    'wyrównaj obciążenie reaktorów': n.wyrownaj('reaktory', 'wyrównaj obciążenie reaktorów'),
    'wyrównaj dystrybucję mocy': n.wyrownaj('dystrybucja', 'wyrównaj dystrybucję mocy'),
    // urządzenia: odczyt mocy (jednostki: % mocy nominalnej rdzenia)
    'Przedni reaktor pomocniczy': { wl: N('moc_przedni') > 0, etykieta: `przedni reaktor · ${Math.round(20 * N('moc_przedni'))}${N('przel_podst_przedni') >= 0.5 ? ' · systemy podstawowe' : ' · osłony'}` },
    'Reaktor pomocniczy uzbrojenia': { wl: true, etykieta: `reaktor uzbrojenia · 15 · baterie ${z ? Math.round(z.bron * 100) : 100}%` },
    'Główny generator mocy': { wl: true, etykieta: `generator mocy · pula ${z ? Math.round(z.zrodla) : '—'}` },
    'Zapasowy reaktor silników': { wl: N('moc_zapas') > 0, etykieta: `zapasowy · ${Math.round(20 * N('moc_zapas'))}${N('przel_sil_zapas') >= 0.5 ? ' · zasila silniki' : N('sync_zapas_sil') >= 0.5 ? ' · cała moc dla silników' : ' · połowa mocy dla silników'}` },
  };
  const SYNC = {
    'synchronizacja przedniego reaktora z promieniami ściągającymi': 'sync_przedni_pr',
    'synchronizacja zapasowego reaktora z silnikiem głównym środkowym': 'sync_zapas_sil',
    'synchronizacja reaktora uzbrojenia z lewą baterią turbolaserów': 'sync_uzbr_tl_l',
    'synchronizacja reaktora uzbrojenia z prawą baterią turbolaserów': 'sync_uzbr_tl_p',
    'synchronizacja generatora z konsolą silników': 'sync_gen_sil',
    'synchronizacja generatora z konsolą osłon': 'sync_gen_os',
    'synchronizacja reaktora uzbrojenia z reaktorem głównym': 'sync_uzbr_glowny',
    'synchronizacja reaktora głównego z reaktorami pomocniczymi': 'sync_glowny_pom',
    'synchronizacja reaktora głównego z generatorem mocy': 'sync_glowny_gen',
    'synchronizacja generatora z reaktorem głównym': 'sync_gen_glowny',
  };
  for (const [tekst, k] of Object.entries(SYNC)) w[tekst] = n.przelacznik(k);
  // Każdy reaktor i generator to siatka żył: kwadrat 60×60 (3600 żył) albo prostokąt przedniego reaktora 60×20
  // (1200 żył, maks. 1200 Hz). Hz = nastawa mocy urządzenia, ustawiana suwakiem tylko na stopnie natywne (połowa —
  // N/2, 1/3 — N/3 …): reaktor główny — częstotliwość bazowa, uzbrojenia — lewy szary suwak, generator mocy — prawy
  // szary suwak, zapasowy i przedni — ich suwaki mocy. Reaktor główny barwi świecące żyły udziałem odbiorców.
  const URZ = {
    glowny: { k: 'czest_bazowa', n: 3600, K: 60 }, uzbr: { k: 'uzbr_max', n: 3600, K: 60 }, generator: { k: 'gen_max', n: 3600, K: 60 },
    zapas: { k: 'moc_zapas', n: 3600, K: 60 }, przedni: { k: 'moc_przedni', n: 1200, K: 60 },
  };
  // reaktory pomocnicze można wyłączyć (0 Hz); rdzeń i generator mocy — najniższy stopień 1 Hz
  const stopienU = (u, v) => (v < 0.02 && (u === 'uzbr' || u === 'zapas' || u === 'przedni') ? 0 : najblizszyStopien(URZ[u].n, v));
  const hzU = (u) => stopienU(u, N(URZ[u].k));
  const kolejnoscGl = z ? (() => {
    const suma = Math.max(z.zrodla, z.zapotrzebowanie, 1);
    let c = 0;
    return [[z.pobor_os, [77, 226, 201]], [z.pobor_bron, [255, 90, 80]], [z.pobor_sil, [230, 236, 240]], [z.pobor_podst, [201, 155, 255]]]
      .map(([v, k]) => { c += v / suma; return [c, k]; });
  })() : [];
  const wolne = j.dlawienie ? [150, 70, 20] : [24, 110, 60];
  const ekranU = (u, kolor) => () => siatkaHz(URZ[u].n, URZ[u].K, hzU(u), kolor);
  // Reaktor główny: świeci f żył w szachownicy (3600 — wszystkie, 1800 — co druga, dalej coraz rzadsza), barwa świecącej żyły — udział odbiorców,
  // rozsiany równomiernie po całej siatce (rangiLampek).
  w['REAKTOR GŁÓWNY (jonizacji słonecznej I-a2b) · SIATKA 60×60 (3600 lampek) · ekran dynamiczny · porcje mocy, ciepło, dławienie'] = {
    ekran: () => {
      const f = hzU('glowny'), swieci = szachownica(3600, 60, f), rangi = rangiLampek(3600, 60);
      const miejsce = new Uint16Array(3600);   // które z kolei miejsce ma świecąca żyła
      let nr = 0;
      const wgRangi = new Uint16Array(3600);
      rangi.forEach((r, i) => { wgRangi[r] = i; });
      for (const i of wgRangi) if (swieci[i]) miejsce[i] = nr++;
      return siatkaLampek(3600, 60, (i) => {
        if (!swieci[i]) return [16, 26, 34];
        const u = (miejsce[i] + 0.5) / f;
        for (const [g, k] of kolejnoscGl) if (u < g) return k;
        return wolne;
      }, { okragle: true });
    } };
  w['Reaktor pomocniczy uzbrojenia'] = { ekran: ekranU('uzbr', [255, 120, 90]) };
  w['Główny generator mocy'] = { ekran: ekranU('generator', [255, 215, 120]) };
  w['Zapasowy reaktor silników'] = { ekran: ekranU('zapas', [230, 236, 240]) };
  w['Przedni reaktor pomocniczy'] = { ekran: ekranU('przedni', [201, 155, 255]) };
  const suwakHz = (u, opis) => ({ poz: hzU(u) / URZ[u].n, etykieta: `${opis}: ${hzU(u)} Hz`,
    ustawPoz: (v) => n.ustaw(URZ[u].k, stopienU(u, v) / URZ[u].n) });
  const szaryHz = (u, opis) => ({ zakres: { max: hzU(u) / URZ[u].n, min: null }, etykieta: `${opis} ${hzU(u)} Hz`, etykietaMin: '',
    ustawZakres: (v) => n.ustaw(URZ[u].k, stopienU(u, v) / URZ[u].n) });
  w['suwak: maksymalna moc reaktora pomocniczego uzbrojenia'] = szaryHz('uzbr', 'uzbrojenie');
  w['suwak: maksymalne obciążenie głównego generatora mocy'] = szaryHz('generator', 'generator');
  w['suwak: częstotliwość bazowa reaktora (wzorzec dla konsol)'] = suwakHz('glowny', 'reaktor główny');
  w['suwak: moc zapasowego reaktora silników'] = suwakHz('zapas', 'zapasowy');
  w['suwak: moc przedniego reaktora pomocniczego'] = suwakHz('przedni', 'przedni');
  return pulpit(j.profil, 'Reaktory', w);
}

// ------------------------------------------------------------------------------------------- Klucz (zbliżenie)
const FIGURY = {
  'łagodnie w lewo': 'lagodnie_l', 'łagodnie w prawo': 'lagodnie_p', 'ostro w lewo': 'ostro_l', 'ostro w prawo': 'ostro_p',
  'rozejście klucza w lewo': 'rozejscie_l', 'rozejście klucza w prawo': 'rozejscie_p', 'beczka w lewo (rozrzut ×1,6)': 'beczka_l', 'zygzak (×1,3)': 'zygzak',
  'PROSTO': 'prosto', 'burst (×1,5)': 'burst', 'beczka w prawo (×1,6)': 'beczka_p', 'pętla (zawrót górą)': 'petla', 'spirala asa (×2, tylko as)': 'spirala',
  'zwarcie szyku': 'zwarcie', 'skok cieniowy (×2,5, tylko as)': 'skok_cieniowy', 'split-S (zawrót dołem)': 'split_s', 'atak z nurkowania': 'nurkowanie',
  'nożyce (pojedynek)': 'nozyce', 'ogon (trzymaj się celu)': 'ogon', 'przelot przez cel': 'przelot', 'eskorta wskazanej jednostki': 'eskorta',
  'patrol': 'patrol', 'ochrona okrętu': 'ochrona', 'skan z bliska': 'skan', 'powrót do hangaru': 'powrot',
};

function kluczPulpit(s, st, akcje, k, naglowekKlik) {
  const j = wlasna(s);
  const srodek = k.stan === 'w_locie' || k.stan === 'powrot' ? k : { ...j, nr: k.nr, strona: k.strona };
  const skale = [2, 10, 30];
  const w = {
    'KLUCZ N · 4/4 maszyn · pilot prowadzący i ranga · stan: w hangarze — start za mm:ss / gotowy / w locie (kolor nagłówka = kolor lampy klucza)': {
      ...lampa(k, `KLUCZ ${k.nr} · ${k.maszyna} · ${k.maszyny}/4 · ${RANGA[k.ranga] || k.ranga} · ${opisLampy(k)} · ${k.rozkaz_nazwa || k.rozkaz}`
        + (k.przygotowanie ? ` · ${k.przygotowanie.nazwa} za ${k.przygotowanie.dziala_za_s} s` : '') + (k.figura ? ` · ${k.figura}` : '')),
      klik: naglowekKlik,
    },
    'EKRAN KLUCZA · klucz zawsze w środku · okręgi 2 / 10 / 30 km (dotknięcie zmienia skalę) · kurs i wektor · cele (dotknij, by wybrać) · okręt macierzysty · inne klucze': {
      klik: () => { st.skalaKlucza = skale[(skale.indexOf(st.skalaKlucza) + 1) % skale.length]; st.zoom.klucz = 1; akcje.odswiez(); },
      ekran: () => powiekszany(st, akcje, 'klucz', (z) => ekranPlot(s, st, { zasieg: st.skalaKlucza / z, srodek,
        pierscienie: [st.skalaKlucza / 5, st.skalaKlucza / 2, st.skalaKlucza].map((r) => zaokr(r / z)), prognozy: true, wiazkaWl: false,
        obiekty: [...[...s.klucze.filter((x) => x.stan === 'w_locie' && x.id !== k.id), ...s.jednostki.filter((x) => x.stan !== 'oczekuje')]
          .filter((o) => !BEZ_SENSOROW.includes(k.typ) || o.strona === k.strona || odl(o, srodek) <= RADAR_WLASNY_KM
            || (j.stan === 'w_bitwie' && odl(o, j) <= RADAR_KM)), srodek] })) },
    'odczyt: Hz klucza (baza / bieżący) · zmiany w cyklu': { etykieta: `Hz ${k.hz} · ${k.v ? kms(k.v) : '—'}` },
    'START (gdy gotowy) · ATAK (w locie)': { etykieta: k.stan === 'hangar' ? 'START' : 'ATAK', klik: () => doKlucza(akcje, k, k.stan === 'hangar' ? 'start' : 'atak', 'Klucz') },
  };
  for (const [tekst, kod] of Object.entries(FIGURY)) w[tekst] = { klik: () => doKlucza(akcje, k, kod, 'Klucz') };
  return pulpit(j.profil, 'Klucz', w);
}

// Zbliżenie klucza nad innym pulpitem (Myśliwce, Eskadra): przycisk powrotu + ekran Klucz.
function zblizenie(s, st, akcje, k, skad) {
  return h('div',
    h('button.przycisk.drugi.maly', { style: 'margin-bottom:6px', onclick: () => { st.zoomKlucz = null; akcje.odswiez(); } }, `← ${skad}`),
    kluczPulpit(s, st, akcje, k, null));
}

// ------------------------------------------------------------------------------------------- Myśliwce
function mysliwce(s, st, akcje) {
  const j = wlasna(s);
  const klucze = wlasneKlucze(s, j);
  const zoom = klucze.find((k) => k.id === st.zoomKlucz);
  if (zoom) return zblizenie(s, st, akcje, zoom, 'Myśliwce');
  const wybrany = klucze.find((k) => k.id === st.wybranyKlucz);
  const ROZK = ['atak', 'ochrona', 'patrol', 'skan'];
  const nazwyR = { atak: 'atak', ochrona: 'ochrona', patrol: 'patrol', skan: 'skan' };
  const wymagaj = (fn) => () => (wybrany ? fn(wybrany) : akcje.komunikat('Najpierw wybierz klucz (lampka „Klucz N”; drugie dotknięcie — zbliżenie).'));
  const strona = (od, doN) => klucze.filter((k) => k.nr >= od && k.nr <= doN);
  // kolejka taśmociągu: jak lista zagrożeń — najwyżej 12 linijek na wysokość ekranu (nagłówek + 11 kluczy)
  const kolejka = (od, doN, opis) => () => {
    const kl = strona(od, doN).filter((k) => k.stan === 'hangar' && k.start_za_s != null).sort((a, b) => a.start_za_s - b.start_za_s);
    const linia = 'height:calc(100cqh / 12);line-height:calc(100cqh / 12);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
    return h('div', { style: 'width:100%;height:100%;container-type:size;overflow:hidden' },
      h('div', { style: `width:100%;height:100%;padding:0 3%;box-sizing:border-box;font-size:calc(100cqh / 12 * 0.72);color:#cfe;text-align:left;${CZCIONKA}` },
        h('div', { style: linia + 'color:#ffd7a0' }, `${opis.toUpperCase()} · ${kl.length}`),
        ...kl.slice(0, 11).map((k) => h('div', { style: linia + 'border-top:1px solid rgba(255,255,255,.1);box-sizing:border-box' }, `klucz ${k.nr} · start za ${mmss(k.start_za_s)}`)),
        kl.length ? null : h('div', { style: linia + 'opacity:.6' }, 'pusta')));
  };
  const startStrony = (od, doN) => () => {
    const k = wHangarze(strona(od, doN))[0];
    if (k) doKlucza(akcje, k, 'start', 'Myśliwce'); else akcje.komunikat('Na tym pokładzie nie ma klucza czekającego na start.');
  };
  const powrotStrony = (od, doN) => () => strona(od, doN).filter((k) => k.stan === 'w_locie').forEach((k) => doKlucza(akcje, k, 'powrot', 'Myśliwce'));
  // MECHANIKA 11.4 (Myśliwce): skład — kolejność startu (kadeci … asy), liczba kluczy do poderwania (w zakresie), alarm
  // (normalny 1 / żółty 4 / czerwony wszystkie gotowe klucze startują; żółty i czerwony przyspieszają taśmociąg).
  const n = nastawyKonsoli(j, st, akcje, 'Myśliwce');
  const N = n.N;
  const RANGI_KOL = { kadet: 0, standard: 1, as: 2 };
  const wHangarze = (lista) => lista.filter((k) => k.stan === 'hangar' && k.start_za_s == null)
    .sort((a, b) => (N('sklad') < 0.4 ? RANGI_KOL[a.ranga] - RANGI_KOL[b.ranga] : N('sklad') > 0.6 ? RANGI_KOL[b.ranga] - RANGI_KOL[a.ranga] : 0) || a.nr - b.nr);
  const ileKluczy = Math.round(Math.min(N('ile_kluczy'), N('ile_max')) * klucze.length);
  const poderwij = (ile) => {
    const do_startu = wHangarze(klucze).slice(0, ile);
    if (!do_startu.length) return akcje.komunikat('Brak kluczy gotowych do startu w hangarze.');
    do_startu.forEach((k) => doKlucza(akcje, k, 'start', 'Myśliwce'));
  };
  const alarm = N('alarm_mysl'), kAlarm = j.nastawy && 'alarm' in j.nastawy ? 'alarm' : 'alarm_mysl';   // alarm całego okrętu: także reaktory P1–P3
  const alarmBtn = (v, ile, opis) => ({ wl: Math.abs(N(kAlarm) - v) < 0.25, przelacznik: true, etykieta: opis, klik: () => { n.ustaw(kAlarm, v); poderwij(ile); } });
  const interwal = Math.round(60 / ((0.5 + Math.min(Math.max(N('tasma_tempo'), N('tasma_min')), N('tasma_max'))) * (N('zaloga') >= 0.5 ? 1.25 : 1)
    * (alarm >= 0.75 ? 1.5 : alarm >= 0.25 ? 1.25 : 1)));
  const w = {
    'EKRAN: PILOCI · ZAŁOGA · TAŚMOCIĄG': { ekran: () => powiekszany(st, akcje, 'mysliwce', (z) => ekranPlot(s, st, { zasieg: 30 / z, srodek: j,
      pierscienie: [5, 15, 30].map((r) => zaokr(r / z)), prognozy: true, wybierz: (o) => { if ('nr' in o && !o.ai) { st.wybranyKlucz = o.id; akcje.odswiez(); } },
      obiekty: [...s.klucze.filter((x) => x.stan === 'w_locie'), ...s.jednostki.filter((x) => x.id !== j.id), j] })) },
    'taśmociąg lewego pokładu · kolejka i ETA': { ekran: kolejka(1, 15, 'lewy pokład') },
    'taśmociąg prawego pokładu · kolejka i ETA': { ekran: kolejka(16, 30, 'prawy pokład') },
    'start klucza (lewy pokład)': { klik: startStrony(1, 15) }, 'start klucza (prawy pokład)': { klik: startStrony(16, 30) },
    'powrót do hangaru (lewy pokład)': { klik: powrotStrony(1, 15) }, 'powrót do hangaru (prawy pokład)': { klik: powrotStrony(16, 30) },
    'rozkaz klucza: patrol · ochrona · atak · skan': { etykieta: `rozkaz: ${nazwyR[st.rozkazMysliwcow]}${wybrany ? ` → klucz ${wybrany.nr}` : ''} (dotknij, by zmienić)`,
      klik: () => { st.rozkazMysliwcow = ROZK[(ROZK.indexOf(st.rozkazMysliwcow) + 1) % ROZK.length]; akcje.odswiez(); } },
    'kurs przechwycenia': { klik: wymagaj((k) => doKlucza(akcje, k, 'atak', 'Myśliwce')) },
    'wstrzymaj / zawróć': { etykieta: 'wstrzymaj / zawróć (ochrona okrętu)', klik: wymagaj((k) => doKlucza(akcje, k, 'ochrona', 'Myśliwce')) },
    'START': { etykieta: wybrany ? (wybrany.stan === 'hangar' ? `START klucza ${wybrany.nr}` : `WYKONAJ: ${st.rozkazMysliwcow} → klucz ${wybrany.nr}`) : `START ${ileKluczy} kluczy`,
      klik: () => (wybrany ? doKlucza(akcje, wybrany, wybrany.stan === 'hangar' ? 'start' : st.rozkazMysliwcow, 'Myśliwce')
        : ileKluczy ? poderwij(ileKluczy) : akcje.komunikat('Ustaw liczbę kluczy do poderwania (suwak) albo wybierz klucz.')) },
    'suwak: maksymalna liczba kluczy do poderwania': n.zakres('ile_max', 'ile_min', 'kluczy maks.', 'min.', (v) => `${Math.round(v * klucze.length)}`),
    'suwak: liczba kluczy do poderwania': n.suwak('ile_kluczy', 'do poderwania', () => `${ileKluczy}`),
    'suwak: skład załogi (asy · standardowi · kadeci)': n.suwak('sklad', 'kolejność startu', (v) => (v < 0.4 ? 'kadeci najpierw' : v > 0.6 ? 'asy najpierw' : 'po kolei')),
    'suwak: maksymalne tempo taśmociągu': { ...n.zakres('tasma_tempo', 'tasma_min', 'taśmociąg', 'min.'), etykieta: `taśmociąg: co ${interwal} s` },
    'wzmocnij taśmociąg lewego pokładu startowego': n.wzmocnij('tasma_l', 'wzmocnij taśmociąg lewego pokładu'),
    'wzmocnij taśmociąg prawego pokładu startowego': n.wzmocnij('tasma_p', 'wzmocnij taśmociąg prawego pokładu'),
    'ALARM: normalny (1 klucz gotowy)': alarmBtn(0, 1, 'ALARM: normalny (1 klucz)'),
    'ALARM: żółty (4 klucze gotowe)': alarmBtn(0.5, 4, 'ALARM: żółty (4 klucze)'),
    'ALARM: czerwony (wszystkie klucze)': alarmBtn(1, klucze.length, 'ALARM: czerwony (wszystkie)'),
    'wezwij załogę i pilotów': n.przelacznik('zaloga', N('zaloga') >= 0.5 ? 'załoga na stanowiskach (taśmociąg szybciej)' : 'wezwij załogę i pilotów'),
    'synchronizacja IFF z kontrolą ognia': n.przelacznik('sync_ko_iff'),
    'synchronizacja z sensorami (Hz celów)': n.przelacznik('sync_mysl_sens'),
  };
  for (let n = 1; n <= 30; n++) {  // układ Walako: 30 gniazd (1–15 lewy pokład, 16–30 prawy)
    const k = klucze.find((x) => x.nr === n);
    if (!k) { w[`Klucz ${n}`] = { etykieta: `gniazdo ${n} · puste` }; continue; }
    w[`Klucz ${n}`] = { ...lampa(k, `Klucz ${n} · ${opisLampy(k)}`), wl: st.wybranyKlucz === k.id,
      klik: () => { if (st.wybranyKlucz === k.id) st.zoomKlucz = k.id; else st.wybranyKlucz = k.id; akcje.odswiez(); } };
  }
  return pulpit(j.profil, 'Myśliwce', w);
}

// ------------------------------------------------------------------------------------------- Klucz (zakładka)
function klucz(s, st, akcje) {
  const j = wlasna(s);
  const klucze = wlasneKlucze(s, j);
  if (!klucze.length) return h('div.komunikat', 'Ta strona nie ma kluczy myśliwców.');
  const k = klucze.find((x) => x.id === st.klucz) || klucze[0];
  return kluczPulpit(s, st, akcje, k, () => { st.klucz = klucze[(klucze.indexOf(k) + 1) % klucze.length].id; akcje.odswiez(); });
}

// ------------------------------------------------------------------------------------------- Eskadra (3 klucze)
function eskadra(s, st, akcje, stala = null) {
  const j = wlasna(s);
  const klucze = wlasneKlucze(s, j);
  const zoom = klucze.find((k) => k.id === st.zoomKlucz);
  if (zoom) return zblizenie(s, st, akcje, zoom, 'Eskadra');
  const ile = Math.max(1, Math.ceil(klucze.length / 3));
  if (stala) st.eskadra = stala;
  if (st.eskadra > ile) st.eskadra = 1;
  const moje = klucze.filter((k) => Math.ceil(k.nr / 3) === st.eskadra);
  const lot = moje.filter((k) => k.stan === 'w_locie');
  const sr = (f) => lot.reduce((a, k) => a + f(k), 0) / lot.length;
  const srodek = lot.length ? { x: sr((k) => k.x), y: sr((k) => k.y), v: Math.hypot(sr((k) => k.v * Math.sin(rad(k.kurs))), sr((k) => k.v * Math.cos(rad(k.kurs)))),
    kurs: (Math.atan2(sr((k) => k.v * Math.sin(rad(k.kurs))), sr((k) => k.v * Math.cos(rad(k.kurs)))) * 180) / Math.PI, strona: j.strona } : j;
  const wszystkim = (kod) => () => {
    const cel = moje.filter((k) => k.stan === 'w_locie' || (kod !== 'powrot' && k.stan === 'powrot'));
    if (!cel.length) return akcje.komunikat('Żaden klucz eskadry nie jest w locie.');
    cel.forEach((k) => doKlucza(akcje, k, kod, 'Eskadra'));
  };
  const w = {
    'ESKADRA N · klucze 3/3 · dowódca eskadry · alarm: normalny / żółty / czerwony': {
      etykieta: stala ? `ESKADRA ${st.eskadra} · w locie ${lot.length}/${moje.length}` : `ESKADRA ${st.eskadra} z ${ile} · w locie ${lot.length}/${moje.length} (dotknij — następna eskadra)`,
      klik: stala ? null : () => { st.eskadra = (st.eskadra % ile) + 1; akcje.odswiez(); } },
    'EKRAN ESKADRY · środek eskadry zawsze w środku · okręgi 5 / 15 / 40 km · 3 klucze z kursami · okręt macierzysty · cele i zagrożenia': {
      ekran: () => powiekszany(st, akcje, 'eskadra', (z) => ekranPlot(s, st, { zasieg: 40 / z, srodek, pierscienie: [5, 15, 40].map((r) => zaokr(r / z)), prognozy: true, wiazkaWl: false,
        obiekty: [...s.klucze.filter((x) => x.stan === 'w_locie'), ...s.jednostki] })) },
    'patrol': { klik: wszystkim('patrol') }, 'przechwycenie': { klik: wszystkim('atak') }, 'ATAK ESKADRY': { klik: wszystkim('atak') },
    'eskorta': { etykieta: 'eskorta (ochrona okrętu)', klik: wszystkim('ochrona') }, 'powrót eskadry': { klik: wszystkim('powrot') },
    'skan eskadry': { klik: wszystkim('skan') },
  };
  // Skręty i figury z ekranu Klucz — dla całej eskadry (każdy klucz w locie dostaje tę samą figurę).
  for (const [tekst, kod] of Object.entries(FIGURY)) if (!(tekst in w)) w[tekst] = { klik: wszystkim(kod) };
  ['Klucz 1 · start za mm:ss', 'Klucz 2 · start za mm:ss', 'Klucz 3 · start za mm:ss'].forEach((tekst, i) => {
    const k = moje[i];
    if (k) w[tekst] = { ...lampa(k, `Klucz ${k.nr} · ${opisLampy(k)}`), klik: () => { st.zoomKlucz = k.id; akcje.odswiez(); } };
  });
  return pulpit(j.profil, 'Eskadra', w);
}

// ------------------------------------------------------------------------------------------- ster (wspólne)
// Rozkaz ster: kurs zadany i prędkość zadana (3 s przygotowania). Bez migracji 076 — komunikat.
const norm180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180;
const namiarNa = (a, b) => (Math.atan2(b.x - a.x, b.y - a.y) * 180) / Math.PI;
function ster(akcje, j, pulpitNazwa, { kurs = null, v = null }) {
  if (!j.ster) return akcje.komunikat('Ster okrętu jest nieczynny (kod 076).');
  akcje.rozkaz({ jednostka_id: j.id, kod: 'ster', kurs: kurs ?? j.kurs_cel ?? j.kurs, v: v ?? j.v_cel ?? j.v, pulpit: pulpitNazwa });
}
const opisSteru = (j) => `kurs ${Math.round(j.kurs)}°${j.kurs_cel != null && Math.abs(norm180(j.kurs_cel - j.kurs)) > 0.5 ? ` → ${Math.round(j.kurs_cel)}°` : ''}`
  + ` · ${kms(j.v)}${j.v_cel != null && Math.abs(j.v_cel - j.v) > 1e-4 ? ` → ${kms(j.v_cel)}` : ''}`;

// ------------------------------------------------------------------------------------------- Nawigacja
function nawigacja(s, st, akcje) {
  const j = wlasna(s);
  const obiekty = [...s.klucze.filter((x) => x.stan === 'w_locie'), ...s.jednostki.filter((x) => x.stan !== 'oczekuje')];
  const cel = obiekty.find((o) => idObiektu(o) === st.celNaw);
  const d = cel ? odl(cel, j) : null;
  const skala = (km) => ({ wl: st.skalaNaw === km && (st.zoom.nav || 1) === 1, klik: () => { st.skalaNaw = km; st.zoom.nav = 1; akcje.odswiez(); } });
  const kursCel = j.kurs_cel ?? j.kurs;
  const skretu = j.kurs_cel != null && Math.abs(norm180(j.kurs_cel - j.kurs)) > 0.5 ? (j.obrot_deg_min || 30) / 60 : 0;
  const N = 'Nawigacja';
  const wymagajCelu = (fn) => () => (cel ? fn(cel) : akcje.komunikat('Najpierw wybierz cel na ekranie nawigacji.'));
  const przechwycenie = (c) => {
    const vMoja = Math.max(0.05, j.v_maks || 5.666), t = odl(c, j) / vMoja;
    return namiarNa(j, { x: c.x + (c.v || 0) * t * Math.sin(rad(c.kurs || 0)), y: c.y + (c.v || 0) * t * Math.cos(rad(c.kurs || 0)) });
  };
  const ciag = (j.v_cel ?? j.v) / (j.v_maks || 5.666);
  const n = nastawyKonsoli(j, st, akcje, N);
  const obrot = j.obrot_deg_min || 30;
  // przeciążenie: przyspieszenie liniowe (do prędkości zadanej) i dośrodkowe w skręcie, w g (kompensatory je tłumią)
  const aLin = j.v_cel != null && Math.abs(j.v_cel - j.v) > 1e-4 ? 0.002 : 0;
  const przeciazenie = Math.hypot(aLin, j.v * rad(skretu)) * 1000 / 9.81;
  const przechyl = n.N('przechyl');
  const w = {
    ...{
    'EKRAN NAWIGACJI · sylwetka ISD zawsze w środku, w skali · okręgi odległości 250 / 500 / 1000 km · wektor ruchu osobno od zwrotu dziobu · inne jednostki (własne, obce, nieznane) · kurs zadany i punkt docelowy': {
      ekran: () => powiekszany(st, akcje, 'nav', (z) => ekranPlot(s, st, { zasieg: st.skalaNaw / z, srodek: j, pierscienie: [st.skalaNaw / 4, st.skalaNaw / 2, st.skalaNaw].map((r) => zaokr(r / z)),
        prognozy: true, tory: st.tory, hz: st.syncSensory, obiekty, wybierz: (o) => { st.celNaw = idObiektu(o); akcje.odswiez(); },
        zmarszczki: (j.nastawy?.sync_sens_nav ?? 0) >= 0.5 ? zmarszczkiSensorow(s, st, j) : [] })) },
    'skala ekranu: 250 km': skala(250), 'skala ekranu: 500 km': skala(500), 'skala ekranu: 1000 km': skala(1000),
    'synchronizacja z sensorami (kontakty)': { wl: st.syncSensory, klik: () => { st.syncSensory = !st.syncSensory; akcje.odswiez(); } },
    'synchronizacja z radarem (tory jednostek)': { wl: st.tory, klik: () => { st.tory = !st.tory; akcje.odswiez(); } },
    'odczyt: wektor ruchu (kurs, prędkość)': { etykieta: opisSteru(j) },
    'odczyt: zwrot dziobu': { etykieta: `zwrot dziobu: ${Math.round(j.kurs)}°` },
    'odczyt: prędkość kątowa': { etykieta: `prędkość kątowa: ${skretu.toFixed(2)}°/s` },
    'odczyt: przeciążenie': { etykieta: 'przeciążenie: 0,0 g (kompensatory)' },
    'wybierz cel / punkt nawigacyjny': { etykieta: cel ? `cel: ${'nr' in cel ? `${cel.strona} ${cel.nr}` : cel.nazwa} (dotknij — wyczyść)` : 'wybierz cel (dotknij na ekranie)',
      klik: () => { st.celNaw = null; akcje.odswiez(); } },
    'odczyt: odległość do celu': { etykieta: d != null ? `do celu: ${km(d)} km` : 'do celu: —' },
    'odczyt: czas do celu (ETA)': { etykieta: d != null && j.v > 0 ? `ETA ${mmss(d / j.v)}` : 'ETA: —' },
    'kurs na wybrany cel': { klik: wymagajCelu((c) => ster(akcje, j, N, { kurs: namiarNa(j, c) })) },
    'kurs przechwycenia': { klik: wymagajCelu((c) => ster(akcje, j, N, { kurs: przechwycenie(c), v: j.v_maks })) },
    'kurs odejścia': { klik: wymagajCelu((c) => ster(akcje, j, N, { kurs: norm180(namiarNa(j, c) + 180), v: j.v_maks })) },
    'zwrot o 90° w lewo': { klik: () => ster(akcje, j, N, { kurs: norm180(kursCel - 90) }) },
    'zwrot o 90° w prawo': { klik: () => ster(akcje, j, N, { kurs: norm180(kursCel + 90) }) },
    'suwak: skręt w lewo (różnica ciągu lewy − prawy)': { etykieta: 'skręt w lewo −30°', klik: () => ster(akcje, j, N, { kurs: norm180(kursCel - 30) }) },
    'suwak: skręt w prawo (różnica ciągu prawy − lewy)': { etykieta: 'skręt w prawo +30°', klik: () => ster(akcje, j, N, { kurs: norm180(kursCel + 30) }) },
    'wyrównaj kurs (stabilizacja zwrotu)': { klik: () => ster(akcje, j, N, { kurs: j.kurs }) },
    'PEŁNE HAMOWANIE': { wl: j.v_cel === 0, klik: () => ster(akcje, j, N, { v: 0 }) },
    'CAŁA NAPRZÓD': { wl: j.v_cel != null && j.v_cel >= (j.v_maks || 5.666) - 1e-6, klik: () => ster(akcje, j, N, { v: j.v_maks }) },
    'suwak: ciąg główny (prędkość zadana)': { poz: ciag, etykieta: `ciąg główny: ${Math.round(ciag * 100)}% · ${kms(j.v_cel ?? j.v)} (dotknij miejsca)`,
      klikX: (f) => ster(akcje, j, N, { v: Math.round(f * 20) / 20 * (j.v_maks || 5.666) }) },
    },
    // MECHANIKA 11.4: zakres prędkości kątowej skrętu, moc i kąt dysz manewrowych burt, przechył, wzmocnienia, synchronizacje
    'suwak: maksymalna prędkość kątowa skrętu w lewo': n.zakres('skret_max_l', 'skret_min_l', 'skręt w lewo maks.', 'min.', (v) => `${Math.round(v * obrot)}°/min`),
    'suwak: maksymalna prędkość kątowa skrętu w prawo': n.zakres('skret_max_p', 'skret_min_p', 'skręt w prawo maks.', 'min.', (v) => `${Math.round(v * obrot)}°/min`),
    'wzmocnij skręt w lewo': n.wzmocnij('skret_l', 'wzmocnij skręt w lewo'),
    'wzmocnij skręt w prawo': n.wzmocnij('skret_p', 'wzmocnij skręt w prawo'),
    'suwak: moc silników manewrowych lewej burty': n.suwak('nav_man_l', 'manewrowe lewej burty', (v) => `×${(0.5 + v).toFixed(2)}`),
    'suwak: moc silników manewrowych prawej burty': n.suwak('nav_man_p', 'manewrowe prawej burty', (v) => `×${(0.5 + v).toFixed(2)}`),
    'suwak: kąt dysz manewrowych lewej burty (przesuw pod skosem)': n.suwak('katdysz_l', 'dysze lewej burty (przesuw w lewo)'),
    'suwak: kąt dysz manewrowych prawej burty (przesuw pod skosem)': n.suwak('katdysz_p', 'dysze prawej burty (przesuw w prawo)'),
    'synchronizacja z konsolą silników (ciąg lewej burty)': n.przelacznik('sync_nav_l'),
    'synchronizacja z konsolą silników (ciąg prawej burty)': n.przelacznik('sync_nav_p'),
    'trym przechylenia w lewo': { wl: przechyl < 0.25, przelacznik: true, klik: () => n.ustaw('przechyl', przechyl < 0.25 ? 0.5 : 0),
      etykieta: przechyl < 0.25 ? 'przechył w lewo (skręt w lewo +15%)' : 'trym przechylenia w lewo' },
    'trym przechylenia w prawo': { wl: przechyl > 0.75, przelacznik: true, klik: () => n.ustaw('przechyl', przechyl > 0.75 ? 0.5 : 1),
      etykieta: przechyl > 0.75 ? 'przechył w prawo (skręt w prawo +15%)' : 'trym przechylenia w prawo' },
    'odczyt: przeciążenie': { etykieta: `przeciążenie: ${przeciazenie.toFixed(2)} g (kompensatory)` },
  };
  // Skręt różnicą ciągu: dotknięcie suwaka — zwrot od 0° (dół) do 90° (góra) w tę stronę; uchwyt — skręt, który został.
  const pozostaly = j.kurs_cel != null ? norm180(j.kurs_cel - j.kurs) : 0;
  w['suwak: skręt w lewo (różnica ciągu lewy − prawy)'] = { poz: Math.min(1, Math.max(0, -pozostaly / 90)), etykieta: `skręt w lewo${pozostaly < -0.5 ? ` · ${Math.round(-pozostaly)}°` : ''}`,
    ustawPoz: (v) => ster(akcje, j, N, { kurs: norm180(j.kurs - Math.round(v * 90)) }) };
  w['suwak: skręt w prawo (różnica ciągu prawy − lewy)'] = { poz: Math.min(1, Math.max(0, pozostaly / 90)), etykieta: `skręt w prawo${pozostaly > 0.5 ? ` · ${Math.round(pozostaly)}°` : ''}`,
    ustawPoz: (v) => ster(akcje, j, N, { kurs: norm180(j.kurs + Math.round(v * 90)) }) };
  return pulpit(j.profil, N, w);
}

// ------------------------------------------------------------------------------------------- Silniki
// Ciąg silników głównych = prędkość zadana (rozkaz ster, jak w Nawigacji); silniki manewrowe — skręt.
function silniki(s, st, akcje) {
  const j = wlasna(s);
  const N = 'Silniki';
  const vMax = j.v_maks || 5.666;
  const ciag = (j.v_cel ?? j.v) / vMax, biezacy = j.v / vMax;
  const kursCel = j.kurs_cel ?? j.kurs;
  const skret = j.kurs_cel != null ? norm180(j.kurs_cel - j.kurs) : 0;
  const ekranSilnika = (nazwa, udzial) => () => h('div', { style: `display:flex;flex-direction:column;width:100%;height:100%;padding:4px;box-sizing:border-box;gap:3px;color:#cfe;font-size:max(7px,0.75cqw);${CZCIONKA}` },
    h('div', { style: 'color:#ffd7a0' }, nazwa),
    h('div', `ciąg ${Math.round(biezacy * udzial * 100)}% · zadany ${Math.round(ciag * udzial * 100)}%`),
    h('div', { style: 'flex:1;display:flex;align-items:flex-end;gap:2px' }, ...Array.from({ length: 20 }, (_, i) =>
      h('div', { style: `flex:1;height:${8 + i * 4}%;background:${i < Math.round(biezacy * 20) ? TURKUS : i < Math.round(ciag * 20) ? '#2a6f66' : '#16222a'}` }))),
    h('div', opisSteru(j)));
  const manewrowy = (strona) => () => h('div', { style: `display:flex;flex-direction:column;justify-content:center;width:100%;height:100%;padding:4px;box-sizing:border-box;color:#cfe;font-size:max(7px,0.72cqw);${CZCIONKA}` },
    h('div', { style: 'color:#ffd7a0' }, `manewrowe ${strona}`),
    h('div', Math.abs(skret) > 0.5 && (skret < 0) === (strona.includes('lew')) ? `pracują · skręt ${Math.round(skret)}°` : 'spoczynek'));
  const przyciskCiagu = (f) => ({ klik: () => ster(akcje, j, N, { v: f * vMax }) });
  const n = nastawyKonsoli(j, st, akcje, N);
  const w = {
    'Silnik główny lewy': { ekran: ekranSilnika('silnik główny lewy', 1) },
    'Silnik główny prawy': { ekran: ekranSilnika('silnik główny prawy', 1) },
    'Silnik główny środkowy': { ekran: ekranSilnika('silnik główny środkowy', 1) },
    'Silnik manewrowy lewy górny': { ekran: manewrowy('lewe górne') }, 'Silnik manewrowy prawy górny': { ekran: manewrowy('prawe górne') },
    'Silnik manewrowy lewy dolny': { ekran: manewrowy('lewe dolne') }, 'Silnik manewrowy prawy dolny': { ekran: manewrowy('prawe dolne') },
    'suwak: maksymalny ciąg lewego silnika głównego': { etykieta: `maks. ${kms(vMax)}`, etykietaMin: 'min. 0', klikS: (gora) => ster(akcje, j, N, { v: gora ? vMax : 0 }) },
    'suwak: maksymalny ciąg prawego silnika głównego': { etykieta: `maks. ${kms(vMax)}`, etykietaMin: 'min. 0', klikS: (gora) => ster(akcje, j, N, { v: gora ? vMax : 0 }) },
    'suwak: ciąg środkowego silnika głównego': { poz: ciag, etykieta: `ciąg ${Math.round(ciag * 100)}% (dotknij)`,
      klikX: (f, fy) => ster(akcje, j, N, { v: Math.round((1 - fy) * 20) / 20 * vMax }) },
    'wyrównaj ciąg silników': { etykieta: 'wyrównaj ciąg (utrzymaj prędkość)', klik: () => ster(akcje, j, N, { v: j.v }) },
    'równaj ciąg z mocą reaktora': { etykieta: 'ciąg 75% (praca ciągła reaktora)', ...przyciskCiagu(0.75) },
    'wzmocnij lewy silnik główny': { etykieta: 'wzmocnij — cała naprzód', ...przyciskCiagu(1) },
    'wzmocnij prawy silnik główny': { etykieta: 'wzmocnij — cała naprzód', ...przyciskCiagu(1) },
    'wzmocnij środkowy silnik główny': { etykieta: 'wzmocnij — cała naprzód', ...przyciskCiagu(1) },
    'wzmocnij wszystkie silniki manewrowe': { etykieta: 'stop skrętu (trzymaj kurs)', klik: () => ster(akcje, j, N, { kurs: j.kurs }) },
  };
  // MECHANIKA 11.4: zakres ciągu silników głównych burt (różnica burt skręca okręt), silniki manewrowe i dysze, trymy,
  // wzmocnienia, synchronizacje. Suwak środkowego silnika — prędkość zadana (rozkaz ster).
  const proc = (v) => `${Math.round(v * 100)}%`;
  Object.assign(w, {
    'Silnik główny lewy': { ekran: ekranSilnika(`silnik główny lewy · ${proc(n.N('sil_max_l'))}`, n.N('sil_max_l')) },
    'Silnik główny prawy': { ekran: ekranSilnika(`silnik główny prawy · ${proc(n.N('sil_max_p'))}`, n.N('sil_max_p')) },
    'suwak: maksymalny ciąg lewego silnika głównego': n.zakres('sil_max_l', 'sil_min_l', 'ciąg lewego maks.', 'min.'),
    'suwak: maksymalny ciąg prawego silnika głównego': n.zakres('sil_max_p', 'sil_min_p', 'ciąg prawego maks.', 'min.'),
    'suwak: trym pochylenia (silniki manewrowe)': n.suwak('trym_poch', 'trym pochylenia (optimum 50%)'),
    'suwak: trym odchylenia (silniki manewrowe)': n.suwak('trym_odch', 'trym odchylenia (dryf zwrotu)'),
    'wyrównaj ciąg silników': n.wyrownaj('silniki', 'wyrównaj ciąg silników'),
    // STOP: pełne hamowanie i koniec skrętu (kurs zadany = obecny zwrot dziobu) rozkazem ster, a silniki manewrowe
    // wracają do ustawień domyślnych — ciąg, dysze i trymy na środek (50%); wysyła tylko te, które ktoś przesunął.
    'STOP': { wl: j.v_cel === 0 && Math.abs(skret) <= 0.5, etykieta: j.v_cel === 0 && j.v > 1e-5 ? `STOP · hamuje ${kms(j.v)}` : 'STOP',
      klik: () => {
        ster(akcje, j, N, { kurs: j.kurs, v: 0 });
        for (const k of ['man_lg', 'man_pg', 'man_ld', 'man_pd', 'dysza_lg', 'dysza_pg', 'dysza_ld', 'dysza_pd', 'trym_odch', 'trym_poch']) {
          if (Math.abs(n.N(k) - 0.5) > 1e-4) n.ustaw(k, 0.5);
        }
      } },
    'równaj ciąg z mocą reaktora': { etykieta: `równaj ciąg z mocą reaktora${j.zasil ? ` (silniki ${Math.round(j.zasil.v * 100)}%)` : ''}`,
      klik: () => ster(akcje, j, N, { v: Math.min(j.v_cel ?? j.v, vMax * Math.min(1, j.zasil?.v ?? 1)) }) },
    'synchronizacja lewych silników manewrowych z lewym silnikiem głównym': n.przelacznik('sync_man_l'),
    'synchronizacja prawych silników manewrowych z prawym silnikiem głównym': n.przelacznik('sync_man_p'),
    'synchronizacja lewego silnika głównego ze środkowym': n.przelacznik('sync_gl_l_s'),
    'synchronizacja prawego silnika głównego ze środkowym': n.przelacznik('sync_gl_p_s'),
    'synchronizacja lewego silnika głównego z osłoną rufową': n.przelacznik('sync_rufa_sg_l'),
    'synchronizacja prawego silnika głównego z osłoną rufową': n.przelacznik('sync_rufa_sg_p'),
    'wzmocnij lewy silnik główny': n.wzmocnij('gl_l', 'wzmocnij lewy silnik główny'),
    'wzmocnij prawy silnik główny': n.wzmocnij('gl_p', 'wzmocnij prawy silnik główny'),
    'wzmocnij środkowy silnik główny': n.wzmocnij('gl_s', 'wzmocnij środkowy silnik główny'),
    'wzmocnij wszystkie silniki manewrowe': n.wzmocnij('man_all', 'wzmocnij wszystkie manewrowe'),
  });
  for (const [kod, opis] of [['lg', 'lewego górnego'], ['pg', 'prawego górnego'], ['ld', 'lewego dolnego'], ['pd', 'prawego dolnego']]) {
    w[`suwak: ciąg ${opis} silnika manewrowego`] = n.suwak('man_' + kod, `ciąg ${opis}`, (v) => `×${(0.5 + v).toFixed(2)}`);
    w[`suwak: wychylenie dyszy ${opis} silnika manewrowego`] = n.suwak('dysza_' + kod, `dysza ${opis} (50% — prosto)`);
  }
  for (const [kod, opis] of [['lg', 'lewy górny'], ['pg', 'prawy górny'], ['ld', 'lewy dolny'], ['pd', 'prawy dolny']]) {
    w[`wzmocnij ${opis} silnik manewrowy`] = n.wzmocnij('man_' + kod, `wzmocnij ${opis} manewrowy`);
  }
  sterNaSilnikach(w, skret);
  return pulpit(j.profil, N, w);
}

// Skręt zadany sterem (np. „zwrot o 90°” z Nawigacji): konsola Silniki sama przekłada się, żeby go wykonać —
// manewrowe burty po stronie skrętu na ciąg, ich dysze wychylone, silnik główny po wewnętrznej przytłumiony,
// trym odchylenia w stronę skrętu. Wychylenie maleje, gdy dziób dochodzi do kursu, a po skręcie uchwyty
// wracają do nastaw załogi. To obraz pracy steru (skręt liczy serwer z rozkazu ster) — nastawy się nie zmieniają.
function sterNaSilnikach(w, skret) {
  if (Math.abs(skret) <= 0.5) return;
  const k = Math.min(1, Math.abs(skret) / 30), lewo = skret < 0;
  const dopisz = (tekst, zmiana) => { if (w[tekst]) w[tekst] = { ...w[tekst], ...zmiana(w[tekst]), etykieta: `${w[tekst].etykieta ?? ''} · ster` }; };
  for (const [kod, opis] of [['lg', 'lewego górnego'], ['pg', 'prawego górnego'], ['ld', 'lewego dolnego'], ['pd', 'prawego dolnego']]) {
    const poStronie = kod[0] === (lewo ? 'l' : 'p');
    dopisz(`suwak: ciąg ${opis} silnika manewrowego`, () => ({ poz: poStronie ? 0.5 + 0.5 * k : 0.5 - 0.3 * k }));
    dopisz(`suwak: wychylenie dyszy ${opis} silnika manewrowego`, () => ({ poz: poStronie ? (lewo ? 0.5 - 0.4 * k : 0.5 + 0.4 * k) : 0.5 }));
  }
  const wewn = lewo ? 'lewego' : 'prawego';
  dopisz(`suwak: maksymalny ciąg ${wewn} silnika głównego`, (s) => ({ zakres: { ...s.zakres, max: (s.zakres?.max ?? 1) * (1 - 0.35 * k) } }));
  dopisz('suwak: trym odchylenia (silniki manewrowe)', () => ({ poz: lewo ? 0.5 - 0.3 * k : 0.5 + 0.3 * k }));
}

// ------------------------------------------------------------------------------------------- Turbolasery
// Baterie z rozstawienia na kadłubie (dane/uzbrojenie.py): cel w łuku i zasięgu, cel wskazany z Kontroli ognia.
function punktKadluba(j, x, y) {
  const dl = j.dlugosc_km || 1, s1 = Math.sin(rad(j.kurs || 0)), c1 = Math.cos(rad(j.kurs || 0));
  return { x: j.x + s1 * -y * dl + c1 * x * dl, y: j.y + c1 * -y * dl - s1 * x * dl };
}
function celeBaterii(s, j, rodzaj) {
  const wrogie = s.jednostki.filter((x) => x.strona !== j.strona && x.stan === 'w_bitwie');
  return (UZBROJENIE[j.profil] || []).filter((u) => u[1] === rodzaj).map(([nr, , x, y, lukS, lukP, zasieg, , hz]) => {
    const dz = punktKadluba(j, x, y);
    const wLuku = wrogie.filter((w) => odl(dz, w) <= zasieg && Math.abs(norm180(norm180(namiarNa(dz, w) - j.kurs) - lukS)) <= lukP)
      .sort((a, b) => odl(dz, a) - odl(dz, b));
    const cel = wLuku.find((w) => w.nr_jednostki === j.cel_ognia) || wLuku[0] || null;
    return { nr, hz, zasieg, cel, d: cel ? odl(dz, cel) : null, lewa: x < 0, dz, lukS, lukP };
  });
}

// Bolty na radarach mostka. Strzałów silnik nie zapisuje — obraz liczy się ze stanu bitwy tymi samymi regułami: wieże
// turbolaserów biją najbliższy (albo wskazany) okręt wroga w łuku i zasięgu, w tempie z nastaw baterii; wieże jonowe —
// gdy włączony ich ogień (P5); obrona punktowa — w klucze wroga do 5 km od burty; klucze myśliwców — w najbliższego
// wroga w zasięgu ognia. Każdy strzał to krótki pocisk lecący od działa do celu z błyskiem na końcu (powtarzany co
// okres ognia — animacja SVG z fazą z zegara, więc przerysowanie ekranu jej nie przerywa). Barwy: Imperium — zielone,
// Rebelia — czerwone, jony — niebieskie; błysk na okręcie — błękitny (osłona).
const BARWA_BOLTU = { imperium: '#62ff7e', rebelia: '#ff4b3a' }, barwaBoltu = (strona) => BARWA_BOLTU[String(strona).toLowerCase()] || '#ffd23a', BARWA_JONU = '#7cc4ff', MAKS_BOLTOW = 160;
export function boltyBitwy(s, st, px, py, sk) {
  if (!s?.jednostki?.length || s.pauza || (s.status && !['aktywna', 'trwa'].includes(s.status))) return null;
  const g = svg('g', { 'pointer-events': 'none' });
  const t = zegar(st);
  let ile = 0;
  const strzal = (a, b, kolor, okres, faza, { grub = 1.6, blysk = false, oslona = false } = {}) => {
    if (ile++ > MAKS_BOLTOW) return;
    const x1 = px(a.x), y1 = py(a.y), x2 = px(b.x), y2 = py(b.y), dl = Math.hypot(x2 - x1, y2 - y1);
    if (dl < 2) return;
    const lot = Math.min(okres * 0.6, Math.max(0.4, Math.min(1.6, dl / 160))), f = lot / okres, kres = Math.min(16, Math.max(4, dl * 0.22));
    const wiele = { dur: `${okres.toFixed(2)}s`, begin: `-${((t + faza) % okres).toFixed(2)}s`, repeatCount: 'indefinite' };
    const p = svg('line', { x1, y1, x2, y2, stroke: kolor, 'stroke-width': grub, 'stroke-linecap': 'round', 'stroke-dasharray': `${kres} ${dl + kres}`,
      'stroke-dashoffset': kres, opacity: 0 });
    p.append(svg('animate', { attributeName: 'stroke-dashoffset', values: `${kres};${-dl};${-dl}`, keyTimes: `0;${f.toFixed(3)};1`, ...wiele }),
      svg('animate', { attributeName: 'opacity', values: '1;1;0;0', keyTimes: `0;${f.toFixed(3)};${Math.min(1, f + 0.001).toFixed(3)};1`, ...wiele }));
    g.append(p);
    if (blysk) {
      const c = svg('circle', { cx: x2, cy: y2, r: 0, fill: 'none', stroke: oslona ? '#9fe6ff' : kolor, 'stroke-width': 1.4, opacity: 0 });
      const k = (x) => Math.min(1, x).toFixed(3);
      c.append(svg('animate', { attributeName: 'r', values: `0;0;${oslona ? 9 : 5};${oslona ? 9 : 5}`, keyTimes: `0;${k(f)};${k(f + 0.12)};1`, ...wiele }),
        svg('animate', { attributeName: 'opacity', values: '0;0.95;0;0', keyTimes: `0;${k(f)};${k(f + 0.12)};1`, ...wiele }));
      g.append(c);
    }
  };
  const okrety = s.jednostki.filter((x) => x.stan === 'w_bitwie');
  const klucze = (s.klucze || []).filter((k) => k.stan === 'w_locie' && k.maszyny > 0);
  for (const o of okrety) {
    const kolor = barwaBoltu(o.strona), n = o.nastawy || {};
    for (const b of celeBaterii(s, o, 'turbolaser')) {
      if (!b.cel) continue;
      const okres = 6 / (0.5 + (n[`tempo_${b.lewa ? 'l' : 'p'}`] ?? 0.5));
      for (const i of [0, 1, 2]) strzal(b.dz, { x: b.cel.x + (i - 1) * 0.04, y: b.cel.y }, kolor, okres, b.nr * 0.7 + i * 0.22 + (b.lewa ? 0 : (n.opoznienie ?? 0) * okres),
        { grub: 2, blysk: i === 2, oslona: true });
    }
    for (const b of celeBaterii(s, o, 'jon')) {
      if (!b.cel || (n[`jon_ogien_${b.lewa ? 'l' : 'p'}`] ?? 0) < 0.5) continue;
      strzal(b.dz, b.cel, BARWA_JONU, 8 / ((n.jon_ciagly ?? 0) >= 0.5 ? 1.5 : 1), (n.jon_sync ?? 0) >= 0.5 ? 0 : b.nr * 0.9, { grub: 2.6, blysk: true, oslona: true });
    }
    // doki: średnie działa (PP5), salwa rakiet (PP3), promień ściągający (PP4) — stan i zasięgi jak w silniku walki
    const wrodzy = okrety.filter((x) => x.strona !== o.strona).sort((a, b) => odl(a, o) - odl(b, o));
    const celO = wrodzy.find((x) => x.nr_jednostki === o.cel_ognia) || wrodzy[0];
    if ((n.sr_tryb ?? 0) >= 0.25) {
      const naOkret = n.sr_tryb >= 0.75, cel = naOkret ? celO : klucze.filter((k) => k.strona !== o.strona).sort((a, b) => odl(a, o) - odl(b, o))[0];
      if (cel && odl(cel, o) <= (naOkret ? 20 : 8)) for (const [i, y] of [-0.17, 0.1, 0.39].entries()) strzal(punktKadluba(o, 0, y), cel, kolor, 4 / (0.5 + (n.sr_moc ?? 0.5)), i * 1.1, { grub: 1.5, blysk: true, oslona: naOkret });
    }
    const celRak = (n.rak_lot_ile ?? 0) > 0 ? okrety.find((x) => x.nr_jednostki === Math.round(n.rak_lot_na)) : null;
    if (celRak) {
      const f = Math.min(1, Math.max(0, 1 - ((n.rak_lot_do ?? 0) - (s.tik ?? 0)) / Math.max(3, odl(celRak, o) / 1.5)));
      for (let i = 0; i < n.rak_lot_ile; i++) g.append(svg('circle', { cx: px(o.x + (celRak.x - o.x) * f) + ((i % 3) - 1) * 4, cy: py(o.y + (celRak.y - o.y) * f) + Math.floor(i / 3) * 4, r: 1.8, fill: '#ffa000' }));
      ile++;
    }
    if ((n.prom_uchwyt ?? 0) > 0) {
      const nr = Math.round(n.prom_na ?? 0), trzymany = nr > 1000 ? klucze.find((k) => k.strona !== o.strona && k.nr === nr - 1000) : okrety.find((x) => x.nr_jednostki === nr);
      if (trzymany) { g.append(svg('line', { x1: px(o.x), y1: py(o.y), x2: px(trzymany.x), y2: py(trzymany.y), stroke: '#ff20d7', 'stroke-width': 3, opacity: (0.25 + 0.5 * n.prom_uchwyt).toFixed(2) })); ile++; }
    }
    // obrona punktowa: działko najbliżej klucza wroga do 5 km, najwyżej 6 kluczy
    const pd = (UZBROJENIE[o.profil] || []).filter((u) => u[1] === 'pd');
    const zagrozenia = klucze.filter((k) => k.strona !== o.strona && odl(k, o) <= 5 + (o.dlugosc_km || 1)).sort((a, b) => odl(a, o) - odl(b, o)).slice(0, 6);
    zagrozenia.forEach((k, i) => {
      let naj = null, dn = Infinity;
      for (const u of pd) { const dz = punktKadluba(o, u[2], u[3]), d = odl(dz, k); if (d < dn) { dn = d; naj = dz; } }
      if (naj && dn <= 5) strzal(naj, k, kolor, 1.1, i * 0.37, { grub: 1, blysk: false });
    });
  }
  for (const k of klucze) {
    const wrogie = [...klucze.filter((x) => x.strona !== k.strona), ...okrety.filter((x) => x.strona !== k.strona)];
    let cel = null, dn = Infinity;
    for (const w of wrogie) { const d = odl(k, w) - ('nr' in w ? 0 : (w.dlugosc_km || 1) / 2); if (d < dn) { dn = d; cel = w; } }
    if (!cel || dn > ZASIEG_OGNIA_KM) continue;
    for (const i of [0, 1]) strzal({ x: k.x + (i - 0.5) * 0.03, y: k.y }, cel, barwaBoltu(k.strona), 1.4, k.id * 0.31 + i * 0.12,
      { grub: 1.1, blysk: i === 0, oslona: !('nr' in cel) });
  }
  return ile ? g : null;
}
function turbolasery(s, st, akcje) {
  const j = wlasna(s);
  const tl = celeBaterii(s, j, 'turbolaser'), jon = celeBaterii(s, j, 'jon');
  const opis = (b) => b ? (b.cel ? `${b.cel.nazwa} · ${km(b.d)} km` : `brak celu w łuku (${opisOdl(b.zasieg)})`) : '—';
  const wskazany = s.jednostki.find((x) => x.nr_jednostki === j.cel_ognia && x.strona !== j.strona);
  const n = nastawyKonsoli(j, st, akcje, 'Turbolasery');
  const N0 = tl[0]?.hz || 3600;
  const dzielniki = [...Array(N0).keys()].map((i) => i + 1).filter((d) => N0 % d === 0);
  const stopien = (frac) => dzielniki.find((d) => d >= Math.max(1, frac * N0)) || N0;
  const bateria = (lewa) => () => {
    const b = tl.filter((x) => x.lewa === lewa);
    const hz = (j.zasil?.[lewa ? 'tl_l' : 'tl_p'] ?? 1) > 0 ? stopien(n.N(lewa ? 'tl_hz_max_l' : 'tl_hz_max_p')) : 0, strzela = b.some((x) => x.cel);
    return siatkaHz(N0, Math.round(Math.sqrt(N0)) || 60, hz, strzela ? [255, 120, 90] : [77, 226, 201]);
  };
  const w = {
    'WYBRANA BATERIA LEWA · SIATKA 60×60 (3600 lampek) · ekran dynamiczny · aktywne żyły = Hz': { ekran: bateria(true) },
    'WYBRANA BATERIA PRAWA · SIATKA 60×60 (3600 lampek) · ekran dynamiczny · aktywne żyły = Hz': { ekran: bateria(false) },
    'suwak: maksymalna częstotliwość lewej baterii turbolaserów': { etykieta: `maks. ${tl[0]?.hz || 3600} Hz`, etykietaMin: 'min. 1 Hz' },
    'suwak: maksymalna częstotliwość prawej baterii turbolaserów': { etykieta: `maks. ${tl[0]?.hz || 3600} Hz`, etykietaMin: 'min. 1 Hz' },
  };
  for (let i = 1; i <= 4; i++) {
    const bl = tl.find((b) => b.nr === i), bp = tl.find((b) => b.nr === i + 4);
    w[`Turbolaser lewy ${i} (8 luf)`] = { wl: !!bl?.cel, etykieta: `TL-L${i} · ${opis(bl)}` };
    w[`Turbolaser prawy ${i} (8 luf)`] = { wl: !!bp?.cel, etykieta: `TL-P${i} · ${opis(bp)}` };
  }
  for (const lewa of [true, false]) {
    const b = jon.filter((x) => x.lewa === lewa), cel = b.find((x) => x.cel) || b[0];
    w[`${lewa ? 'Lewa' : 'Prawa'} bateria jonowa`] = { wl: b.some((x) => x.cel), etykieta: `JON-${lewa ? 'L' : 'P'} · ${opis(cel)}` };
  }
  // MECHANIKA 11.4: zakres Hz baterii (bez synchronizacji z sensorami — maks.; z nią najniższy stopień ≥ 1,5 × Hz osłony
  // celu w zakresie; niższe Hz — celniej, słabiej), grupy PDLC (kąt pokrycia, wzmocnienia), synchronizacje.
  const hzFmt = (v) => `${stopien(v)} Hz`;
  // Szary suwak = Hz baterii (jeden uchwyt, tylko stopnie natywne baterii)
  for (const [b, tekst] of [['l', 'suwak: maksymalna częstotliwość lewej baterii turbolaserów'], ['p', 'suwak: maksymalna częstotliwość prawej baterii turbolaserów']]) {
    w[tekst] = { zakres: { max: stopien(n.N('tl_hz_max_' + b)) / N0, min: null }, etykieta: hzFmt(n.N('tl_hz_max_' + b)), etykietaMin: '',
      ustawZakres: (v) => n.ustaw('tl_hz_max_' + b, najblizszyStopien(N0, v) / N0) };
  }
  const SYNC = {
    'synchronizacja lewych PDLC z konsolą myśliwców (IFF)': 'sync_tl_iff_l', 'synchronizacja prawych PDLC z konsolą myśliwców (IFF)': 'sync_tl_iff_p',
    'synchronizacja lewej baterii z lewym generatorem osłon': 'sync_tl_os_l', 'synchronizacja prawej baterii z prawym generatorem osłon': 'sync_tl_os_p',
    'synchronizacja lewej baterii z kontrolą ognia': 'sync_tl_ko_l', 'synchronizacja prawej baterii z kontrolą ognia': 'sync_tl_ko_p',
    'synchronizacja z konsolą sensorów (Hz celów)': 'sync_tl_sens',
  };
  for (const [tekst, k] of Object.entries(SYNC)) w[tekst] = n.przelacznik(k);
  const WZM = { 'wzmocnij lewą baterię turbolaserów': 'tl_l', 'wzmocnij prawą baterię turbolaserów': 'tl_p',
    'wzmocnij lewe przednie działka PDLC': 'pd_przod_l', 'wzmocnij dziobowe działka PDLC': 'pd_dziob', 'wzmocnij prawe przednie działka PDLC': 'pd_przod_p',
    'wzmocnij lewe boczne działka PDLC': 'pd_bok_l', 'wzmocnij dolne działka PDLC': 'pd_dol', 'wzmocnij prawe boczne działka PDLC': 'pd_bok_p',
    'wzmocnij rufowe działka PDLC': 'pd_rufa' };
  for (const [tekst, cel] of Object.entries(WZM)) w[tekst] = n.wzmocnij(cel, tekst);
  const KAT = { 'lewych przednich': 'przod_l', 'dziobowych': 'dziob', 'prawych przednich': 'przod_p', 'lewych bocznych': 'bok_l', 'dolnych': 'dol',
    'prawych bocznych': 'bok_p', 'rufowych': 'rufa' };
  for (const [opis, g] of Object.entries(KAT)) {
    w[`suwak: kąt pokrycia ${opis} działek PDLC`] = n.suwak('pd_kat_' + g, `łuk ${opis} PDLC`, (v) => `${Math.round(180 * (0.5 + v))}°`);
  }
  w['wyrównaj baterie'] = n.wyrownaj('turbolasery', 'wyrównaj baterie (Hz i łuki PDLC)');
  w['równaj częstotliwość z reaktorem'] = { etykieta: `równaj z reaktorem (${stopien(n.N('czest_bazowa'))} Hz)`,
    klik: () => { n.ustaw('tl_hz_max_l', n.N('czest_bazowa')); n.ustaw('tl_hz_max_p', n.N('czest_bazowa')); } };
  for (const [lewa, tekst] of [[true, 'Lewa bateria jonowa'], [false, 'Prawa bateria jonowa']]) {
    if (w[tekst]) w[tekst].etykieta += n.N('jon_obezwl') >= 0.5 ? ' · obezwładnienie' : '';
  }
  return pulpit(j.profil, 'Turbolasery', w);
}

// ------------------------------------------------------------------------------------------- Kontrola ognia
function kontrolaOgnia(s, st, akcje) {
  const j = wlasna(s);
  const K = 'Kontrola ognia';
  const obce = [...s.klucze.filter((x) => x.stan === 'w_locie' && x.strona !== j.strona), ...s.jednostki.filter((x) => x.strona !== j.strona && x.stan === 'w_bitwie')];
  const oznaczony = s.jednostki.find((x) => idObiektu(x) === st.oznaczony && x.strona !== j.strona);
  const wskazany = s.jednostki.find((x) => x.nr_jednostki === j.cel_ognia && x.strona !== j.strona);
  const wskaz = (cel) => {
    if (!j.ster) return akcje.komunikat('Wskazanie celu jest nieczynne (kod 076).');
    akcje.rozkaz({ jednostka_id: j.id, kod: 'cel_ognia', cel_nr: cel ? cel.nr_jednostki : null, pulpit: K });
  };
  const przydziel = () => (oznaczony ? wskaz(oznaczony) : akcje.komunikat('Dotknij okrętu wroga na siatce taktycznej.'));
  const tl = celeBaterii(s, j, 'turbolaser'), jon = celeBaterii(s, j, 'jon');
  const stan = () => h('div', { style: `width:100%;height:100%;overflow:auto;padding:4px;box-sizing:border-box;font-size:max(7px,0.72cqw);text-align:left;color:#cfe;${CZCIONKA}` },
    h('div', { style: 'color:#ffd7a0;margin-bottom:3px' }, `CEL WSKAZANY: ${wskazany ? wskazany.nazwa : 'brak (najbliższy w łuku)'}`),
    ...[...tl.map((b) => [`TL ${b.lewa ? 'L' : 'P'}${b.lewa ? b.nr : b.nr - 4}`, b]), ...jon.map((b) => [`JON ${b.nr}`, b])].map(([n, b]) =>
      h('div', { style: `border-bottom:1px solid rgba(255,255,255,.08);color:${b.cel ? '#ff8a80' : '#9fb4c8'}` }, `${n} · ${b.cel ? `${b.cel.nazwa} ${km(b.d)} km` : 'brak celu'}`)));
  const blokada = { wl: !!wskazany, etykieta: wskazany ? `blokada: ${wskazany.nazwa} (dotknij — zwolnij)` : 'blokada celu (brak)', klik: () => wskaz(null) };
  // MECHANIKA 11.4: tempo (z zakresem), rozrzut, tryby ognia, opóźnienie burt, elewacja, działa jonowe, synchronizacje.
  const n = nastawyKonsoli(j, st, akcje, K);
  const N = n.N;
  const wrogieOkrety = s.jednostki.filter((x) => x.strona !== j.strona && x.stan === 'w_bitwie');
  const w = {};
  for (const [b, burta] of [['l', 'lewej'], ['p', 'prawej']]) {
    w[`suwak: maksymalne tempo ognia ${burta} baterii`] = n.zakres(`tempo_max_${b}`, `tempo_min_${b}`, 'tempo maks.', 'min.', (v) => `×${(0.5 + v).toFixed(2)}`);
    w[`suwak: tempo ognia ${burta} baterii`] = n.suwak(`tempo_${b}`, `tempo ${burta}`, (v) => `×${(0.5 + v).toFixed(2)}`);
    w[`suwak: rozrzut salwy ${burta} baterii`] = n.suwak(`rozrzut_${b}`, `rozrzut ${burta} (wąski — cel stojący)`);
    w[`wzmocnij ogień ${burta} baterii`] = n.wzmocnij(`ogien_${b}`, `wzmocnij ogień ${burta} baterii`);
    const bat = b === 'l' ? 'lewa bateria' : 'prawa bateria';
    const tr = N(`tryb_${b}`);
    w[`tryb: salwa (${bat})`] = { wl: tr < 0.25, przelacznik: true, klik: () => n.ustaw(`tryb_${b}`, 0) };
    w[`tryb: pojedynczy strzał (${bat})`] = { wl: tr >= 0.25 && tr < 0.75, przelacznik: true, klik: () => n.ustaw(`tryb_${b}`, tr >= 0.25 && tr < 0.75 ? 0 : 0.5) };
    w[`tryb: ogień zaporowy (${bat})`] = { wl: tr >= 0.75, przelacznik: true, klik: () => n.ustaw(`tryb_${b}`, tr >= 0.75 ? 0 : 1),
      etykieta: `ogień zaporowy (${bat})${tr >= 0.75 ? ' · TRWA' : ''}` };
  }
  w['suwak: czas trwania ognia zaporowego'] = n.suwak('czas_zapor', 'czas ognia zaporowego', (v) => `${10 + Math.round(50 * v)} s`);
  w['suwak: opóźnienie między salwami lewej i prawej baterii'] = n.suwak('opoznienie', 'opóźnienie prawej baterii');
  w['suwak: elewacja celu'] = n.suwak('elewacja', 'elewacja (optimum 50%)');
  w['suwak: natężenie wiązki jonowej'] = n.suwak('jon_moc', 'natężenie wiązki jonowej', (v) => `×${(0.5 + v).toFixed(2)}`);
  w['tryb: obezwładnienie (działa jonowe)'] = n.przelacznik('jon_obezwl', N('jon_obezwl') >= 0.5 ? 'obezwładnienie: jony w zasilanie celu' : 'tryb: obezwładnienie (działa jonowe)');
  w['wzmocnij salwę'] = n.wzmocnij('salwa', 'wzmocnij salwę');
  w['wzmocnij działa jonowe'] = n.wzmocnij('jony', 'wzmocnij działa jonowe');
  w['synchronizacja z konsolą dowodzenia myśliwcami (IFF)'] = n.przelacznik('sync_ko_iff');
  w['synchronizacja z konsolą sensorów'] = n.przelacznik('sync_ko_sens');
  w['synchronizacja z lewą baterią turbolaserów'] = n.przelacznik('sync_tl_ko_l');
  w['synchronizacja z prawą baterią turbolaserów'] = n.przelacznik('sync_tl_ko_p');
  // Równaj tempo z mocą reaktora: tempo obu burt tak, by baterie mieściły się w zasilaniu (bilans z konsoli Reaktory).
  w['równaj tempo ognia z mocą reaktora'] = { etykieta: `równaj tempo z mocą reaktora${j.zasil ? ` (baterie ${Math.round(j.zasil.bron * 100)}%)` : ''}`,
    klik: () => {
      const f = j.zasil?.bron ?? 1;
      if (f >= 0.999) return akcje.komunikat('Moc reaktora wystarcza bateriom — tempo bez zmian.');
      for (const b of ['l', 'p']) n.ustaw(`tempo_${b}`, Math.max(0, Math.min(1, (0.5 + N(`tempo_${b}`)) * f - 0.5)));
    } };
  return pulpit(j.profil, K, {
    ...w,
    'wskazanie celu: siatka taktyczna': { ekran: () => powiekszany(st, akcje, 'ogien', (z) => ekranPlot(s, st, { zasieg: 50 / z, srodek: j,
      pierscienie: [10, 25, 50].map((r) => zaokr(r / z)), prognozy: true, wybierz: (o) => { st.oznaczony = idObiektu(o); akcje.odswiez(); },
      // własne klucze i okręty też (żeby nie strzelać przez swoich), łuki obu baterii turbolaserów
      obiekty: [...obce, ...s.klucze.filter((x) => x.stan === 'w_locie' && x.strona === j.strona), ...s.jednostki.filter((x) => x.strona === j.strona && x.id !== j.id && x.stan === 'w_bitwie'), j],
      luki: [true, false].map((lewa) => { const b = tl.find((x) => x.lewa === lewa);
        return b && { dz: punktKadluba(j, 0, 0.25), zasieg: b.zasieg, od: b.lukS - b.lukP, do: b.lukS + b.lukP, kolor: lewa ? '#62ff7e' : '#7cc4ff', aktywny: tl.some((x) => x.lewa === lewa && x.cel) }; }).filter(Boolean) })) },
    'stan baterii i dział jonowych': { ekran: stan },
    'przydziel cel lewej baterii': { klik: przydziel, etykieta: oznaczony ? `przydziel: ${oznaczony.nazwa}` : 'przydziel cel (dotknij okrętu)' },
    'przydziel cel prawej baterii': { klik: przydziel, etykieta: oznaczony ? `przydziel: ${oznaczony.nazwa}` : 'przydziel cel (dotknij okrętu)' },
    'wyrównaj baterie na cel': { klik: przydziel },
    'przydziel cel działom jonowym': { klik: przydziel },
    'blokada celu lewej baterii': blokada, 'blokada celu prawej baterii': blokada,
    // Namiar i dystans: odczyt oznaczonego celu; dotknięcie suwaka oznacza okręt wroga najbliższy wskazanej wartości.
    'suwak: dystans do celu': { etykieta: oznaczony ? `dystans: ${km(odl(oznaczony, j))} km` : 'dystans: — (dotknij, by wybrać)',
      poz: oznaczony ? Math.min(1, odl(oznaczony, j) / 50) : 0,
      ustawPoz: (v) => { const c = wrogieOkrety.sort((a, b) => Math.abs(odl(a, j) - 50 * v) - Math.abs(odl(b, j) - 50 * v))[0]; if (c) { st.oznaczony = idObiektu(c); akcje.odswiez(); } } },
    'suwak: namiar celu (azymut)': { etykieta: oznaczony ? `namiar: ${wzgledem(j, oznaczony).namiar}°` : 'namiar: — (dotknij, by wybrać)',
      poz: oznaczony ? (wzgledem(j, oznaczony).namiar + 180) / 360 : 0.5,
      ustawPoz: (v) => { const c = wrogieOkrety.sort((a, b) => Math.abs(wzgledem(j, a).namiar - (360 * v - 180)) - Math.abs(wzgledem(j, b).namiar - (360 * v - 180)))[0];
        if (c) { st.oznaczony = idObiektu(c); akcje.odswiez(); } } },
  });
}

// ------------------------------------------------------------------------------------------- Grawitacja
// MECHANIKA 11.4: blokada Anchor/Lock (okręt hamuje i stoi; stabilna platforma ognia; skręt tylko z synchronizacją
// z nawigacją), pole pokładowe i jego zasilanie (celność baterii, pobór), wzmocnienia, odniesienie dla pozycji.
function grawitacja(s, st, akcje) {
  const j = wlasna(s);
  const K = 'Grawitacja';
  const n = nastawyKonsoli(j, st, akcje, K);
  const N = n.N;
  const sekcje = Object.keys(j.sekcje || {});
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const pole = clamp(N('pole'), N('pole_min'), N('pole_max'));
  const mocBl = clamp(N('blokada_moc'), N('blokada_min'), N('blokada_max'));
  const wz = j.wzmocnienia || {};
  const blokada = N('blokada') >= 0.5;
  const stab = 10 / (0.5 + mocBl);
  const odZal = (s.tik ?? 0) - (j.nastawy?.blokada_od ?? 0);
  const stanBl = !blokada ? 'zwolniona' : wz.blokada?.stan === 'dziala' || odZal >= stab ? 'utrzymana' : 'stabilizowanie';
  const slabe = N('grav_zasil') < 0.3 && N('sync_grav_reak') < 0.5;
  const g = 2 * pole * (slabe ? 0.7 : 1);
  const pobor = 10 * mocBl * (blokada ? 1 : 0) + 4 * (pole - 0.5) + 4 * (N('grav_zasil') - 0.5) * (N('sync_grav_reak') >= 0.5 ? 0.5 : 1) + 10 * N('blokada_rez');
  const inne = s.jednostki.filter((x) => x.id !== j.id && x.stan === 'w_bitwie');
  const ref = inne.find((x) => idObiektu(x) === st.grawRef);
  const ekranPokladow = () => h('div', { style: `display:grid;grid-template-columns:repeat(${Math.min(6, sekcje.length || 1)},1fr);gap:3px;width:100%;height:100%;padding:4px;box-sizing:border-box;font-size:max(7px,0.7cqw);color:#cfe;${CZCIONKA}` },
    ...sekcje.map((k) => {
      const v = j.sekcje[k], gs = g * (v > 25 ? 1 : 0.6);
      return h('div', { style: `background:${Math.abs(gs - 1) < 0.15 && v > 75 ? '#163a33' : Math.abs(gs - 1) < 0.4 && v > 40 ? '#4a3d12' : '#4a1616'};border-radius:3px;padding:2px` },
        `${k}`, h('br'), `${gs.toFixed(2).replace('.', ',')} g`);
    }));
  const ekranRef = () => h('div', { style: `padding:6px;color:#cfe;font-size:max(7px,0.75cqw);line-height:1.5;${CZCIONKA}` },
    h('div', { style: `color:${stanBl === 'utrzymana' ? '#99ff99' : stanBl === 'stabilizowanie' ? '#ffd27a' : '#9fb4c8'}` },
      `blokada Anchor/Lock: ${stanBl}${stanBl === 'stabilizowanie' ? ` (${Math.max(0, Math.ceil(stab - odZal))} s)` : ''}`),
    `odniesienie: ${ref ? `${ref.nazwa} · ${km(odl(ref, j))} km · namiar ${wzgledem(j, ref).namiar}°` : 'brak (pozycja własna)'}`, h('br'),
    `pozycja: ${km(j.x)} / ${km(j.y)} km · kurs ${Math.round(j.kurs)}° · ${kms(j.v)}`, h('br'),
    `pole pokładowe ${g.toFixed(2).replace('.', ',')} g${slabe ? ' · słabe zasilanie' : ''}`);
  const opisStanu = { etykieta: `stan blokady: ${stanBl}` };
  return pulpit(j.profil, K, {
    'EKRAN: GRAWITACJA POKŁADÓW · sekcje, przeciążenia, spadki zasilania': { ekran: ekranPokladow },
    'EKRAN: REFERENCJA · POZYCJA · STABILNOŚĆ blokady': { ekran: ekranRef },
    'odczyt: pobór mocy': { etykieta: `pobór: ${pobor.toFixed(1)} porcji` },
    'odczyt: sygnatura': { etykieta: blokada ? 'sygnatura: studnia grawitacyjna (wysoka)' : `sygnatura: pole ${g.toFixed(2).replace('.', ',')} g` },
    'stan blokady: gotowa · stabilizowanie · utrzymana · zakłócona · zwalniana': opisStanu,
    'suwak: maksymalna siła pola pokładowego': n.zakres('pole_max', 'pole_min', 'pole maks.', 'min.', (v) => `${(2 * v).toFixed(1)} g`),
    'suwak: siła pola pokładowego': n.suwak('pole', 'pole pokładowe (1 g = 50%)', (v) => `${(2 * clamp(v, N('pole_min'), N('pole_max'))).toFixed(2)} g`),
    'suwak: maksymalna moc blokady Anchor/Lock': n.zakres('blokada_max', 'blokada_min', 'blokada maks.', 'min.'),
    'suwak: siła pola blokady': n.suwak('blokada_moc', 'siła blokady', () => `stabilizacja ${Math.round(stab)} s`),
    'suwak: zasilanie grawitacji pokładowej': n.suwak('grav_zasil', 'zasilanie grawitacji'),
    'suwak: rezerwa mocy blokady': n.suwak('blokada_rez', 'rezerwa blokady', (v) => `${Math.round(10 * v)} porcji`),
    'wzmocnij grawitację pokładową': n.wzmocnij('grawitacja', 'wzmocnij grawitację pokładową'),
    'wzmocnij pole blokady': n.wzmocnij('blokada', 'wzmocnij pole blokady (od razu utrzymana)'),
    'ZAŁÓŻ / ZWOLNIJ BLOKADĘ': { wl: blokada, przelacznik: true, etykieta: blokada ? 'ZWOLNIJ BLOKADĘ' : 'ZAŁÓŻ BLOKADĘ', klik: () => n.ustaw('blokada', blokada ? 0 : 1) },
    'tryb codzienny': { wl: !blokada, przelacznik: true, klik: () => n.ustaw('blokada', 0) },
    'tryb Anchor / Lock': { wl: blokada, przelacznik: true, klik: () => n.ustaw('blokada', 1) },
    'równaj pole z częstotliwością reaktora': { etykieta: 'równaj pole z reaktorem', klik: () => n.ustaw('pole', N('czest_bazowa')) },
    'wyrównaj pole w sekcjach': n.wyrownaj('grawitacja', 'wyrównaj pole w sekcjach'),
    'synchronizacja z reaktorem (zasilanie pokładowe)': n.przelacznik('sync_grav_reak'),
    'synchronizacja z konsolą nawigacji (pozycja)': n.przelacznik('sync_grav_nav'),
    'wybierz ciało / punkt odniesienia': { etykieta: ref ? `odniesienie: ${ref.nazwa} (dotknij — następne)` : 'wybierz punkt odniesienia',
      klik: () => { const i = inne.findIndex((x) => idObiektu(x) === st.grawRef); st.grawRef = i + 1 < inne.length ? idObiektu(inne[i + 1]) : null; akcje.odswiez(); } },
    'ustaw pozycję względem odniesienia': { etykieta: ref ? `kurs na ${ref.nazwa}` : 'ustaw pozycję (wybierz odniesienie)',
      klik: () => (ref ? ster(akcje, j, K, { kurs: namiarNa(j, ref) }) : akcje.komunikat('Najpierw wybierz punkt odniesienia.')) },
  });
}

// Powiązania elementów konsoli (tekst elementu → { ekran, poz/ustawPoz, zakres/ustawZakres, wl, klik, etykieta … }) bez
// rysowania siatki 13×7 — dla pulpitów mostka ISD (mostek_isd.js), które mają własny układ i podpinają się pod tę samą mechanikę.
let PRZECHWYC = false;
export function wiazaniaKonsoli(nazwa, s, st, akcje) {
  PRZECHWYC = true;
  try {
    const w = konsola(nazwa, s, st, akcje);
    return w && !(w instanceof Node) ? w : {};
  } finally { PRZECHWYC = false; }
}

// Konsola o nazwie pulpitu (KONSOLE) albo stanowisko pilota: „Klucz N” (jeden klucz), „Eskadra N” (klucze 3N−2…3N).
export function konsola(nazwa, s, st, akcje) {
  if (!s.jednostki.length) return h('div.komunikat', 'Brak okrętu w tej symulacji.');
  ustawZegar(st, s);
  biezaceOdswiez = akcje.odswiez;
  const nrKlucza = /^Klucz (\d+)$/.exec(nazwa), nrEskadry = /^Eskadra (\d+)$/.exec(nazwa);
  if (nrKlucza) {
    const k = wlasneKlucze(s, wlasna(s)).find((x) => x.nr === Number(nrKlucza[1]));
    return k ? kluczPulpit(s, st, akcje, k, null) : h('div.komunikat', `Klucza ${nrKlucza[1]} nie ma w tej symulacji.`);
  }
  if (nrEskadry) return eskadra(s, st, akcje, Number(nrEskadry[1]));
  const f = { Radar: radar, Sensory: sensory, 'Osłony': oslony, Reaktory: reaktory, Turbolasery: turbolasery, Silniki: silniki, Grawitacja: grawitacja,
    'Myśliwce': mysliwce, Nawigacja: nawigacja, 'Kontrola ognia': kontrolaOgnia, Klucz: klucz, Eskadra: eskadra }[nazwa];
  if (f) return f(s, st, akcje);
  return h('div', h('div.slaby.maly-tekst', { style: 'margin-bottom:6px' }, 'Ten pulpit nie jest jeszcze podłączony. Widać tylko jego układ.'),
    pulpit(wlasna(s).profil, nazwa, {}));
}
