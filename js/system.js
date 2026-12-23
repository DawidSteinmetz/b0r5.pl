// HOLOLINK — powłoka datapada: start, rozruch, blokada, pulpit, aplikacje, alfabet.

import { h, wyczysc, ikona, godzina, dataGST, czekaj, pamiec, ladowaniePelne, terazMs, terazS, terazData, czasGry, zegarSwiata } from './rdzen/narzedzia.js';
import { api, nasluchujApi } from './rdzen/api.js';
import { URZADZENIE } from './rdzen/urzadzenie.js';
import { utworzScene, TYPY_PLANET } from './rdzen/scena.js';
import { nastepneZacmienie } from './rdzen/niebo_ziemi.js';
import { KAFLE_LOTU, kafleLotu, odswiezKafleLotu } from './rdzen/kafle_lotu.js';
import { ustawDzwiek, przelaczWyciszenie, wyciszony } from './rdzen/dzwiek.js';
import { ustawMostekISD } from './rdzen/dzwiek_droida.js';
import { ustawPoklad } from './rdzen/dzwiek_pokladu.js';
import { DIALEKTY, dialekt, nastepnyDialekt, ustawDialekt, uruchomTlumaczenie } from './rdzen/dialekt.js';

import holonet from './aplikacje/holonet.js';
import kalendarz from './aplikacje/kalendarz.js';
import dekoder from './aplikacje/dekoder.js';
import frakcja from './aplikacje/frakcja.js';
import ustawienia from './aplikacje/ustawienia.js';
import bank from './aplikacje/bank.js';
import firma from './aplikacje/firma.js';
import karta from './aplikacje/karta.js';
import nawigacja, { odliczanie } from './aplikacje/nawigacja.js';
import mapa from './aplikacje/mapa.js';
import gielda from './aplikacje/gielda.js';
import symulacje from './aplikacje/symulacje.js';
import mostek from './aplikacje/mostek.js';
import starcia from './aplikacje/starcia.js';
import sledztwa from './aplikacje/sledztwa.js';
import wywiad from './aplikacje/wywiad.js';
import nasluch from './aplikacje/nasluch.js';
import zaplecze from './aplikacje/zaplecze.js';
import desant from './aplikacje/desant.js';
import ladowanie from './aplikacje/ladowanie.js';
import kokpit from './aplikacje/kokpit.js';
import kreator, { garderoba } from './aplikacje/kreator.js';
import wyprawa from './aplikacje/wyprawa.js';
import misjeSolo from './aplikacje/misje_solo.js';
import reaktor from './aplikacje/reaktor.js';

const APLIKACJE = [kreator, karta, garderoba, nawigacja, mapa, holonet, bank, gielda, firma, dekoder, kalendarz, frakcja, mostek, starcia, sledztwa, wywiad, symulacje, nasluch, zaplecze, desant, ladowanie, kokpit, wyprawa, misjeSolo, reaktor, ustawienia];

const html = document.documentElement;
const pulpit = document.getElementById('pulpit');
const pasek = document.getElementById('pasek');
const dok = document.getElementById('dok');
const tytulPaska = document.getElementById('pasek-tytul');

const stan = {
  uzytkownik: null,
  gosc: false,
  aplikacja: null,      // { def, sprzataj, wstecz }
  mostki: [],
  starcia: [],
  stanowisko: null,
  pominAutoStanowisko: false,
};

// ================================================================
// Alfabet: Aurebesh (fabrycznie) albo łaciński (moduł ZPH od hakerów z Zephyrii)
// ================================================================

const alfabet = {
  get lacinski() {
    return !html.classList.contains('aurebesh');
  },
  get tryb() {
    return html.classList.contains('aurebesh-klasyczny') ? 'klasyczny' : this.lacinski ? 'latinski' : 'datapad';
  },
  ustaw(lacinski, efekt = true) {
    const tryb = typeof lacinski === 'string' ? lacinski : lacinski ? 'latinski' : 'datapad';
    const zmien = () => {
      html.classList.toggle('aurebesh', tryb !== 'latinski');
      html.classList.toggle('aurebesh-klasyczny', tryb === 'klasyczny');
    };
    pamiec.zapisz('tryb_czcionki', tryb);
    pamiec.zapisz('lacinski', tryb === 'latinski');
    if (!efekt) return zmien();
    zaklocenia();
    setTimeout(zmien, 180);
    window.dispatchEvent(new CustomEvent('datapad:alfabet', { detail: { lacinski: tryb === 'latinski', tryb } }));
  },
  przelacz() {
    const tryby = ['datapad', 'klasyczny', 'latinski'];
    this.ustaw(tryby[(tryby.indexOf(this.tryb) + 1) % tryby.length]);
  },
};

function zaklocenia() {
  const z = document.getElementById('zaklocenia');
  z.classList.remove('aktywne');
  html.classList.remove('glitch');
  void z.offsetWidth;
  z.classList.add('aktywne');
  html.classList.add('glitch');
  setTimeout(() => html.classList.remove('glitch'), 600);
}

document.getElementById('przelacznik-alfabetu').addEventListener('click', () => alfabet.przelacz());

// ================================================================
// Dialekt: Hune (polski) albo Basic (angielski) — js/rdzen/dialekt.js. Zmiana przeładowuje datapad.
// ================================================================

uruchomTlumaczenie();
function zmienDialekt() {
  zaklocenia();
  setTimeout(() => ustawDialekt(nastepnyDialekt()), 180);
}
const tytulDialektu = () => `Dialekt: ${DIALEKTY[dialekt].nazwa} → ${DIALEKTY[nastepnyDialekt()].nazwa}`;
function przelacznikDialektu(el = h('button.przelacznik.przelacznik-dialektu.zawsze-lat', { type: 'button' },
  ...Object.entries(DIALEKTY).map(([k, d]) => h('span', { 'data-dialekt': k }, d.skrot)))) {
  el.title = tytulDialektu();
  el.setAttribute('aria-label', tytulDialektu());
  el.addEventListener('click', zmienDialekt);
  return el;
}
przelacznikDialektu(document.getElementById('przelacznik-dialektu'));

// ================================================================
// Pełny ekran i wybudzenie
// ================================================================

async function pelnyEkran() {
  const el = document.documentElement;
  try {
    if (!document.fullscreenElement && el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
  } catch { /* np. iPad w Safari: pełny ekran tylko po dodaniu do ekranu głównego */ }
  try {
    await screen.orientation?.lock?.('landscape');
  } catch { /* nie każde urządzenie pozwala */ }
  utrzymajEkran();
}

// Telefon (dotyk, krótszy bok ekranu < 600 px): wybudzenie nie włącza pełnego ekranu ani poziomu — logowanie jest
// w pionie, żeby klawiatura nie zasłaniała pól. Pełny ekran i poziom gracz włącza sam przyciskiem w pasku.
const TELEFON = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
async function wyjdzZPelnegoEkranu() {
  try { if (document.fullscreenElement) await document.exitFullscreen(); } catch { /* już poza pełnym ekranem */ }
  try { screen.orientation?.unlock?.(); } catch { /* nie każde urządzenie pozwala */ }
}
// Ekran logowania na telefonie: poza pełnym ekranem, w pionie (blokada pionu działa w zainstalowanej aplikacji).
async function logowanieWPionie() {
  if (!TELEFON) return;
  await wyjdzZPelnegoEkranu();
  try { await screen.orientation?.lock?.('portrait'); } catch { /* w przeglądarce bez pełnego ekranu nie wolno */ }
}
// Po zalogowaniu telefon obraca się swobodnie (dopiero gracz wybiera poziom lub pełny ekran).
function zwolnijObrot() {
  if (!TELEFON) return;
  try { screen.orientation?.unlock?.(); } catch { /* nie każde urządzenie pozwala */ }
}
const przyciskPelnego = document.getElementById('pasek-pelny');
const IKONA_PELNY_EKRAN = '<path d="M8 18V8h10M30 8h10v10M40 30v10H30M18 40H8V30"/>';
const IKONA_ZWYKLY_EKRAN = '<path d="M18 8v10H8M40 18H30V8M30 40V30h10M8 30h10v10"/>';
function rysujPrzyciskPelnego() {
  const pelny = !!document.fullscreenElement;
  przyciskPelnego.hidden = !document.fullscreenEnabled;
  przyciskPelnego.querySelector('svg').innerHTML = pelny ? IKONA_ZWYKLY_EKRAN : IKONA_PELNY_EKRAN;
  przyciskPelnego.title = pelny ? 'Zamknij pełny ekran' : 'Pełny ekran (na telefonie — w poziomie)';
  przyciskPelnego.setAttribute('aria-label', przyciskPelnego.title);
}
// W kalendarzu, giełdzie i na mapie (komputer) przycisk w pasku to pełny ekran aplikacji (bez pasków, bez paska adresu).
przyciskPelnego.addEventListener('click', () => {
  if (APLIKACJE_PELNOEKRANOWE.includes(stan.aplikacja?.def?.id)) return ustawPelnyApp(true);
  return document.fullscreenElement ? wyjdzZPelnegoEkranu() : pelnyEkran();
});
document.addEventListener('fullscreenchange', rysujPrzyciskPelnego);
rysujPrzyciskPelnego();

let blokadaUspienia = null;
async function utrzymajEkran() {
  try {
    if ('wakeLock' in navigator && !blokadaUspienia) {
      blokadaUspienia = await navigator.wakeLock.request('screen');
      blokadaUspienia.addEventListener('release', () => { blokadaUspienia = null; });
    }
  } catch { /* brak zgody — ekran może gasnąć */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') utrzymajEkran();
});

// Bez menu kontekstowego i przeciągania obrazków — to urządzenie, nie strona.
document.addEventListener('contextmenu', (e) => {
  if (!e.target.closest('input, textarea')) e.preventDefault();
});
document.addEventListener('dragstart', (e) => e.preventDefault());

// ================================================================
// Pasek stanu
// ================================================================

// Znacznik instancji (równoległy świat z własnym zegarem): nazwa i tempo; w grze właściwej pusty.
let nazwaSwiata = '';
function opisSwiata() {
  const z = zegarSwiata();
  if (!z.instancja) return '';
  return `${nazwaSwiata || z.instancja} · ${z.tempo ? 'x' + z.tempo : 'pauza'}`;
}

// Świat (gra właściwa albo instancja historyczna): ikonka przy zegarze na pasku, lista światów pod nią.
const IKONA_SWIATA = '<path d="M9 24a15 15 0 1 0 4.4-10.6"/><path d="M8 8v7h7"/><path d="M24 16v9l6 4"/>';
const przyciskSwiata = document.getElementById('pasek-swiat');
przyciskSwiata.querySelector('svg').innerHTML = IKONA_SWIATA;
let swiaty = null;
let menuSwiatow = null;
function zamknijMenuSwiatow() {
  menuSwiatow?.remove();
  menuSwiatow = null;
  przyciskSwiata.setAttribute('aria-expanded', 'false');
}
let ponowSwiaty = 0;
async function odswiezSwiaty(proba = 0) {
  clearTimeout(ponowSwiaty);
  zamknijMenuSwiatow();
  if (!stan.uzytkownik) { przyciskSwiata.hidden = true; return; }
  try { swiaty = await api('instancje'); } catch (e) {
    // Chwilowy błąd albo limit łącza (429) nie może zabrać przełącznika do końca sesji: ponawiamy coraz rzadziej, do minuty.
    if (e.kod !== 401) ponowSwiaty = setTimeout(() => odswiezSwiaty(proba + 1), Math.max((e.ponowZa || 0) * 1000, Math.min(60000, 3000 * 2 ** proba)));
    return;
  }
  rysujDokTempo(swiaty.biezaca?.zegar);
  przyciskSwiata.hidden = !stan.uzytkownik || (swiaty.instancje || []).length < 2;
  const b = swiaty.biezaca || {};
  przyciskSwiata.classList.toggle('w-instancji', !!b.kod);
  przyciskSwiata.title = `Świat: ${b.nazwa || 'główny'}`;
  przyciskSwiata.setAttribute('aria-label', przyciskSwiata.title);
}
przyciskSwiata.addEventListener('click', (e) => {
  e.stopPropagation();
  if (menuSwiatow) return zamknijMenuSwiatow();
  if (!swiaty) return;
  const biezacy = swiaty.biezaca?.kod || null;
  menuSwiatow = h('div.pasek-swiaty', { role: 'menu', onclick: (ev) => ev.stopPropagation() },
    h('div.pasek-swiaty-etykieta', 'Wybierz świat'),
    ...swiaty.instancje.map((i) => h('button' + ((i.kod || null) === biezacy ? '.aktywna' : ''), { type: 'button', role: 'menuitem',
      disabled: (i.kod || null) === biezacy,
      onclick: async () => {
        try { await api('instancja_wybierz', { kod: i.kod || '' }); location.reload(); } catch (err) { zamknijMenuSwiatow(); komunikatPulpitu(err.message, 6000, '.alarm'); }
      } }, i.nazwa)));
  document.body.append(menuSwiatow);
  przyciskSwiata.setAttribute('aria-expanded', 'true');
});
document.addEventListener('click', () => { if (menuSwiatow) zamknijMenuSwiatow(); });

function odswiezZegar() {
  document.getElementById('pasek-zegar').textContent = godzina();
  document.querySelectorAll('[data-zegar]').forEach((el) => { el.textContent = godzina(); });
  document.querySelectorAll('[data-data]').forEach((el) => { el.textContent = dataGST(); });
  document.querySelectorAll('[data-swiat]').forEach((el) => { el.textContent = opisSwiata(); });
}
setInterval(odswiezZegar, 1000 * 10);

async function bateria() {
  try {
    const b = await navigator.getBattery?.();
    if (!b) return;
    const el = document.getElementById('pasek-bateria');
    const pokaz = () => {
      el.hidden = false;
      el.textContent = `${b.charging ? '⚡' : '▮'}${Math.round(b.level * 100)}%`;
    };
    pokaz();
    b.addEventListener('levelchange', pokaz);
    b.addEventListener('chargingchange', pokaz);
  } catch { /* brak czujnika */ }
}

// ================================================================
// Scena w tle: „stan faktyczny” postaci (ustawia MG). Widoczna na ekranie startowym,
// blokadzie i pulpicie; w aplikacjach zatrzymana, żeby oszczędzać baterię.
// ================================================================

const plotno = h('canvas#scena', { 'aria-hidden': 'true' });
document.getElementById('ekran').prepend(plotno);
const scena = utworzScene(plotno);
let stanSceny = pamiec.czytaj('scena', null);
// Okno w tle jest wyśrodkowane w widocznej części ekranu (między paskiem stanu a dokiem, które bywają ukryte).
const mierzWidocznePole = () => {
  // Na wąskim ekranie pulpit bywa szerszy od ekranu (pasek się nie mieści): wtedy margines to 0, nie mniej.
  const p = document.getElementById('pulpit'), e = document.getElementById('ekran');
  scena.ustawMarginesy({ lewo: p.offsetLeft, gora: p.offsetTop,
    prawo: Math.max(0, e.clientWidth - p.offsetLeft - p.offsetWidth),
    dol: Math.max(0, e.clientHeight - p.offsetTop - p.offsetHeight) });
};
const obserwatorPola = new ResizeObserver(mierzWidocznePole);
for (const id of ['ekran', 'pasek', 'pulpit', 'dok']) obserwatorPola.observe(document.getElementById(id));
mierzWidocznePole();
if (stanSceny) scena.ustaw({ ...stanSceny, zmieniono: 0 }); // z pamięci: bez animacji przejścia

const NAZWY_SCEN = { kosmos: 'Przestrzeń', wejscie: 'Skok w nadprzestrzeń', nadswietlna: 'Nadprzestrzeń', wyjscie: 'Wyjście z nadprzestrzeni', orbita: 'Orbita', powierzchnia: '', start: 'Wznoszenie' };
let przesuniecieZegara = 0; // zegar serwera − zegar tabletu (ms)

function tlo(widoczne) {
  html.classList.toggle('z-tlem', widoczne);
  if (widoczne && document.visibilityState === 'visible') scena.start();
  else scena.stop();
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') scena.stop();
  else if (html.classList.contains('z-tlem')) scena.start();
});

// ================================================================
// Gwiazdy za oknem: najechanie albo dotknięcie zaznacza gwiazdę. Układ znany graczowi — nazwa;
// nieznany (albo zwykła gwiazda tła) — klasa, odległość i skan liczby planet. Prawdziwe układy
// wyglądają tak samo jak tysiące gwiazd tła, więc gracz nie wie, na którą warto patrzeć.
// ================================================================

const KLASY_GWIAZD = { O: 'błękitny olbrzym', B: 'błękitna', A: 'biała', F: 'żółtobiała', G: 'żółta', K: 'pomarańczowa', M: 'czerwony karzeł', WD: 'biały karzeł', RG: 'czerwony olbrzym', BH: 'czarna dziura' };
const WAGI_KLAS = [['O', 1], ['B', 3], ['A', 5], ['F', 8], ['G', 15], ['K', 25], ['M', 40], ['WD', 2], ['RG', 1]];
const skrot = (t) => { let x = 2166136261; for (const c of t) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return x >>> 0; };
const losZ = (ziarno) => { let s = ziarno || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

function opisGwiazdy(s) {
  if (s.cialo) return { klucz: s.klucz, cialo: s.cialo };
  if (s.g) return { klucz: s.klucz, nazwa: s.g.n || null, klasa: s.g.typ || 'G5', d: s.g.d, znacznik: s.g.t || null };
  // Gwiazda szumu (ta sama co na mapie): oznaczenie katalogowe zamiast nazwy. Planet z okna nie widać —
  // poznaje się je dopiero na miejscu (katalogowanie po skoku), więc bez skanu.
  if (s.szum) {
    const { oznaczenie, klasa, typ, d } = s.szum;
    return { klucz: s.klucz, nazwa: null, oznaczenie, klasa: klasa + (String(typ).match(/\d/)?.[0] ?? ''), opisTypu: typ, d, bezSkanu: true };
  }
  // Gwiazda tła: klasa, odległość i liczba planet stałe dla tej gwiazdy (z jej miejsca na niebie).
  const los = losZ(skrot(s.klucz));
  let r = los() * 100, typ = 'M';
  for (const [t, w] of WAGI_KLAS) { if (r < w) { typ = t; break; } r -= w; }
  const d = Math.round(150 + 2600 * los() ** 1.6 * (1.2 - (s.jasnosc || 0.5)));
  const p = los();
  return { klucz: s.klucz, nazwa: null, klasa: typ + Math.floor(los() * 10), d, tlo: p < 0.35 ? 0 : Math.floor(1 + los() * 8) };
}

const gwiazdaInfo = h('div.gwiazda-info', { hidden: true });
let gwiazdaPrzypieta = null;
const skany = () => pamiec.czytaj('skany', {});
const odmianaPlanet = (n) => (n === 1 ? 'planeta' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'planety' : 'planet');

// Ciało tego układu za oknem (słońce, planeta, księżyc): nazwa, rodzaj i odległość.
const AU_KM = 149597870.7;
const odlCiala = (km) => (km >= AU_KM * 0.05 ? `${(km / AU_KM).toLocaleString('pl-PL', { maximumFractionDigits: 2 })} j.a.`
  : `${Math.round(km).toLocaleString('pl-PL')} km`);
// Z powierzchni: kiedy w tym miejscu będzie najbliższe zaćmienie słońca. Liczone raz na lokację, do końca tego zaćmienia.
let zapowiedz = null; // { klucz, z, od }
function zapowiedzZacmienia() {
  const sw = stanSceny?.swiatlo, t = terazS() + przesuniecieZegara / 1000;
  if (!sw?.cykl) return null;
  const klucz = `${sw.cykl.nazwa}|${sw.szer}|${sw.dl}`;
  if (zapowiedz?.klucz !== klucz || t > (zapowiedz.z?.do ?? zapowiedz.od + 86400)) zapowiedz = { klucz, od: t, z: nastepneZacmienie(sw.cykl, sw.szer, sw.dl, t) };
  const z = zapowiedz.z;
  return z ? `Następne zaćmienie: ${czasGry(z.maks)} (${z.czym}, ${z.ile > 0.995 ? 'całkowite' : `${Math.max(1, Math.round(z.ile * 100))}%`})` : null;
}
function pokazCialo(s, c) {
  const naglowek = c.rodzaj === 'gwiazda' ? `Gwiazda układu ${c.nazwa}` : c.rodzaj === 'ksiezyc' ? `Księżyc ${c.nazwa}` : `Planeta ${c.nazwa}`;
  const klasa = c.rodzaj === 'gwiazda' ? `klasa ${c.typ} · ${KLASY_GWIAZD[String(c.typ).replace(/\d$/, '')] || c.opis || 'gwiazda'}` : c.opis;
  const zapowiedzTu = c.slonce && !c.stan ? zapowiedzZacmienia() : null;
  wyczysc(gwiazdaInfo).append(...[h('b', naglowek), klasa ? h('div', klasa) : null,
    c.km ? h('div.slaby', `odległość ${odlCiala(c.km)}`) : null, c.stan ? h('div', c.stan) : null, zapowiedzTu ? h('div.slaby', zapowiedzTu) : null,
    h('div.slaby', 'W bazie nawigacyjnej')].filter(Boolean));
  if (!gwiazdaInfo.isConnected) pulpit.append(gwiazdaInfo);
  gwiazdaInfo.hidden = false;
  const pr = pulpit.getBoundingClientRect(), cr = plotno.getBoundingClientRect();
  const x = s.x + cr.left - pr.left, y = s.y + cr.top - pr.top;
  gwiazdaInfo.style.left = `${Math.max(8, Math.min(x + 18 + (c.r || 0), pr.width - 230))}px`;
  gwiazdaInfo.style.top = `${Math.max(8, Math.min(y - 12, pr.height - 140))}px`;
}

// Skok do znanego układu wskazanego przez okno: duże okno rozkazu jak na mapie — wybór floty, jednostek i orbity
// wyjścia, prognoza komputera (obliczenia, obrót, punkt skoku, lot, ETA), potem „Wykonaj skok” (mapa_flota_rozkaz).
// Domyślnie zaznaczone są gotowe jednostki stojące przy planecie postaci, a gdy takich nie ma — wszystkie gotowe.
const WARIANTY_SKOKU = [['daleka', 'Daleka orbita'], ['srednia', 'Średnia orbita'], ['bliska', 'Bliska orbita'], ['krawedz', 'Krawędź układu']];
const czasSkoku = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : `${Math.max(1, Math.round((s || 0) / 60))} min`);
const godzSkoku = (t) => (t ? new Date(t * 1000).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }) : '—');
function stanDoSkoku(j) {
  if (j.rozkaz_id) return 'w nadprzestrzeni';
  if (j.w_hangarze) return `w hangarze${j.okret_macierzysty ? ` (${j.okret_macierzysty})` : ''}`;
  if (j.ladowisko_id) return `na lądowisku${j.ladowisko ? ` ${j.ladowisko}` : ''}`;
  if (j.dok) return 'w doku';
  if (j.rozbity) return 'rozbity';
  return null;
}
function panelSkoku(cel, el) {
  el.append(h('div.gwiazda-skok', h('button.przycisk.maly', { onclick: (e) => { e.stopPropagation(); oknoSkoku(cel); } }, 'Skok do układu…')));
}
async function oknoSkoku(cel) {
  document.querySelector('.okno-skoku-tlo')?.remove();
  const zamknij = () => { tlo.remove(); document.removeEventListener('keydown', klawisz); };
  const klawisz = (e) => { if (e.key === 'Escape') zamknij(); };
  const tresc = h('div.okno-skoku-tresc', h('div.slaby', 'Łączenie z komputerem nawigacyjnym…'));
  const okno = h('div.okno-skoku', { role: 'dialog', 'aria-label': `Skok do układu ${cel}`, onclick: (e) => e.stopPropagation() },
    h('button.okno-skoku-zamknij', { 'aria-label': 'Zamknij', onclick: zamknij }, '×'),
    h('h2', `Skok do układu ${cel}`), tresc);
  const tlo = h('div.okno-skoku-tlo', { onclick: zamknij }, okno);
  document.addEventListener('keydown', klawisz);
  document.body.append(tlo);
  let floty;
  try { ({ floty = [] } = await api('mapa_floty_gracza')); }
  catch (err) { wyczysc(tresc).append(h('div.komunikat.blad', err.message)); return; }
  floty = floty.filter((f) => (f.jednostki || []).length);
  if (!floty.length) { wyczysc(tresc).append(h('p.slaby', 'Nie dowodzisz żadną flotą. Skok zleca dowódca floty albo kapitan okrętu.')); return; }
  const tu = (stanSceny?.miejsce || '').toLowerCase();
  const gotowa = (j) => !stanDoSkoku(j);
  const przyMnie = (j) => gotowa(j) && tu && (j.planeta || '').toLowerCase() === tu;
  let flota = floty.find((f) => f.jednostki.some(przyMnie)) || floty.find((f) => f.jednostki.some(gotowa)) || floty[0];
  let wariant = 'daleka';
  let plan = null;

  const wynik = h('div.okno-skoku-wynik');
  const lista = h('div.okno-skoku-jednostki');
  const zaznaczone = () => [...lista.querySelectorAll('input:checked')].map((x) => Number(x.value));
  const uniewaznij = () => { plan = null; wykonaj.disabled = true; wyczysc(wynik); };
  const rysujJednostki = () => {
    const domyslne = flota.jednostki.some(przyMnie) ? przyMnie : gotowa;
    wyczysc(lista).append(...flota.jednostki.map((j) => {
      const powod = stanDoSkoku(j);
      return h('label.okno-skoku-jednostka' + (powod ? '.zajeta' : ''),
        h('input', { type: 'checkbox', value: j.obiekt_id, disabled: !!powod, checked: !powod && domyslne(j), onchange: uniewaznij }),
        h('span', h('b', j.obiekt_nazwa), ` ${j.klasa || j.typ || ''}`),
        h('span.slaby', powod || (j.planeta ? `przy ${j.planeta}` : 'w przestrzeni')));
    }));
  };
  const wyborFloty = h('select', { onchange: (e) => { flota = floty.find((f) => f.id === Number(e.target.value)); rysujJednostki(); uniewaznij(); } },
    floty.map((f) => h('option', { value: f.id, selected: f === flota }, `${f.nazwa} (${f.jednostki.length})`)));
  const orbity = h('div.okno-skoku-orbity', WARIANTY_SKOKU.map(([v, n]) => h('button.przycisk.maly' + (v === wariant ? '.wybrany' : ''), { type: 'button', onclick: (e) => {
    wariant = v; orbity.querySelectorAll('button').forEach((b) => b.classList.toggle('wybrany', b === e.currentTarget)); uniewaznij();
  } }, n)));
  const dane = () => ({ flota_id: flota.id, jednostki: zaznaczone(), cel_planeta: cel, wariant });
  const policz = async (dolec) => {
    const d = { ...dane(), ...(dolec ? { dolec: 1 } : {}) };
    if (!d.jednostki.length) { wyczysc(wynik).append(h('div.komunikat.blad', 'Zaznacz jednostki, które mają skoczyć.')); return; }
    oblicz.disabled = true;
    wyczysc(wynik).append(h('div.slaby', 'Komputer nawigacyjny liczy trasę…'));
    try {
      const w = await api('mapa_flota_rozkaz', { ...d, plan: true, studnia: true });
      const kolizje = [...new Set((w.jednostki || []).map((j) => j.kolizja).filter(Boolean))];
      // Studnia nie pozwala skoczyć stąd: propozycja lotu podświetlnego do miejsca, z którego można (dolec).
      const zablokowane = (w.jednostki || []).filter((j) => j.kolizja || j.studnia?.odmowa);
      const mozeDoleciec = zablokowane.length > 0 && zablokowane.every((j) => j.dolot_s != null);
      const doleci = (w.jednostki || []).some((j) => j.doleci);
      const wiersze = [
        [w.tryb === 'reczny' ? 'Obliczenia mostka' : 'Obliczenia komputera', czasSkoku(w.obliczenia_s)],
        ['Obrót na kurs skoku', czasSkoku(w.manewr_s)],
        w.punkt_s > 0 ? [doleci ? 'Lot podświetlny, potem skok' : 'Lot do punktu skoku', czasSkoku(w.punkt_s)] : null,
        ['Lot w nadprzestrzeni', czasSkoku(w.lot_s)],
        ['Wejście w nadprzestrzeń', godzSkoku(w.wejscie)],
        ['ETA', godzSkoku(w.eta)],
      ].filter(Boolean);
      wyczysc(wynik).append(zablokowane.length ? null : h('table.okno-skoku-plan', wiersze.map(([a, b]) => h('tr', h('td.slaby', a), h('td', b)))),
        ...zablokowane.filter((j) => j.studnia?.odmowa).map((j) => h('div.komunikat.blad', j.studnia.odmowa)),
        kolizje.length ? h('div.komunikat.blad', `Trajektoria przecina: ${kolizje.join(', ')}.${mozeDoleciec ? '' : ' Wybierz krawędź układu albo inny cel.'}`) : null,
        mozeDoleciec ? h('button.przycisk.glowny', { type: 'button', onclick: () => policz(true) }, `Doleć podświetlnie i skocz (${czasSkoku(Math.max(...zablokowane.map((j) => j.dolot_s)))} lotu)`) : null);
      plan = zablokowane.length ? null : d;
      wykonaj.disabled = !plan;
    } catch (err) { wyczysc(wynik).append(h('div.komunikat.blad', err.message)); }
    oblicz.disabled = false;
  };
  const oblicz = h('button.przycisk', { type: 'button', onclick: () => policz(false) }, 'Oblicz trasę');
  const wykonaj = h('button.przycisk.glowny', { type: 'button', disabled: true, onclick: async () => {
    if (!plan) return;
    wykonaj.disabled = true;
    try {
      const r = await api('mapa_flota_rozkaz', plan);
      wyczysc(wynik).append(h('div.komunikat', `Rozkaz przyjęty: ${flota.nazwa} skacze do układu ${cel}. Wejście w nadprzestrzeń ${godzSkoku(r.wejscie)}, ETA ${godzSkoku(r.eta)}.`));
      plan = null;
    } catch (err) { wyczysc(wynik).append(h('div.komunikat.blad', err.message)); wykonaj.disabled = false; }
  } }, 'Wykonaj skok');
  rysujJednostki();
  wyczysc(tresc).append(
    h('label.okno-skoku-pole', h('span.slaby', 'Flota'), wyborFloty),
    h('div.okno-skoku-pole', h('span.slaby', 'Jednostki'), lista),
    h('div.okno-skoku-pole', h('span.slaby', 'Wyjście z nadprzestrzeni'), orbity),
    h('div.okno-skoku-akcje', oblicz, wykonaj),
    wynik);
}

function pokazGwiazde(s, przypnij) {
  if (!s) {
    gwiazdaInfo.hidden = true; gwiazdaPrzypieta = null; scena.zaznacz(null); return;
  }
  const o = opisGwiazdy(s);
  scena.zaznacz(o.klucz);
  if (!przypnij && gwiazdaPrzypieta) return;
  gwiazdaPrzypieta = przypnij ? o.klucz : null;
  if (o.cialo) return pokazCialo(s, o.cialo);
  const klasa = o.klasa.replace(/\d$/, '');
  const wynik = h('div.gwiazda-skan');
  const pokazWynik = (n) => wyczysc(wynik).append(h('div', n ? `Skan: ${n} ${odmianaPlanet(n)} w układzie` : 'Skan: brak planet'));
  const znany = skany()[o.klucz];
  if (o.nazwa) { wynik.append(h('div.slaby', 'Układ w bazie nawigacyjnej')); if (przypnij && stanSceny?.scena !== 'powierzchnia') panelSkoku(o.nazwa, wynik); }   // z powierzchni nie ma jak skoczyć
  else if (znany != null) pokazWynik(znany);
  else if (o.bezSkanu) wynik.append(h('div.slaby', 'Planety układu poznasz dopiero na miejscu'));
  else if (przypnij) {
    wynik.append(h('button.przycisk.maly', { onclick: async (e) => {
      e.stopPropagation();
      wyczysc(wynik).append(h('div.gwiazda-skanuje', 'Skanowanie…'));
      let n = o.tlo ?? 0;
      try {
        const [odp] = await Promise.all([o.znacznik ? api('gwiazda_skan', { t: o.znacznik }) : null, czekaj(2200 + Math.random() * 1200)]);
        if (odp) n = odp.planety;
      } catch (blad) { wyczysc(wynik).append(h('div.slaby', blad.message)); return; }
      const zapis = skany(); zapis[o.klucz] = n;
      const klucze = Object.keys(zapis); if (klucze.length > 400) delete zapis[klucze[0]];
      pamiec.zapisz('skany', zapis);
      if (gwiazdaPrzypieta === o.klucz) pokazWynik(n);
    } }, 'Przeskanuj'));
  }
  wyczysc(gwiazdaInfo).append(
    h('b', o.nazwa || o.oznaczenie || 'Nieznana gwiazda'),
    h('div', `${o.opisTypu || `klasa ${o.klasa}`} · ${KLASY_GWIAZD[klasa] || 'gwiazda'}`),
    h('div.slaby', `ok. ${o.d.toLocaleString('pl-PL', { maximumFractionDigits: o.d < 10 ? 1 : 0 })} pc`),
    wynik);
  if (!gwiazdaInfo.isConnected) pulpit.append(gwiazdaInfo);
  gwiazdaInfo.hidden = false;
  const pr = pulpit.getBoundingClientRect(), cr = plotno.getBoundingClientRect();
  const x = s.x + cr.left - pr.left, y = s.y + cr.top - pr.top;
  gwiazdaInfo.style.left = `${Math.max(8, Math.min(x + 18, pr.width - 230))}px`;
  gwiazdaInfo.style.top = `${Math.max(8, Math.min(y - 12, pr.height - 140))}px`;
}

function gwiazdaZdarzenia(e) {
  return stan.uzytkownik && !stan.aplikacja && html.classList.contains('z-tlem')
    && !e.target.closest('button, a, input, select, textarea, label, .ikona-aplikacji, .gwiazda-info, .pulpit-glowa > *, .szybkie-akcje > *');
}
function gwiazdaWPunkcie(e) {
  const r = plotno.getBoundingClientRect();
  return scena.gwiazdaPod(e.clientX - r.left, e.clientY - r.top);
}
let ostatniaMysz = null; // punkt kursora nad tłem (clientX, clientY) — do odświeżania podpowiedzi bez ruchu myszy
pulpit.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  ostatniaMysz = gwiazdaZdarzenia(e) ? { clientX: e.clientX, clientY: e.clientY } : null;
  if (gwiazdaPrzypieta) return;
  const s = ostatniaMysz ? gwiazdaWPunkcie(ostatniaMysz) : null;
  pulpit.style.cursor = s ? 'pointer' : '';
  pokazGwiazde(s, false);
});
pulpit.addEventListener('pointerleave', () => { ostatniaMysz = null; });
// Ciała układu za oknem ruszają się (lot, zmiana orbity, obrót okrętu): podpowiedź nad ciałem — odległość
// i położenie — odświeża się sama, także gdy kursor stoi. Przypięta podpowiedź gwiazdy (skan) zostaje bez zmian.
setInterval(() => {
  if (gwiazdaInfo.hidden || !html.classList.contains('z-tlem')) return;
  if (gwiazdaPrzypieta) {
    const s = scena.punkt(gwiazdaPrzypieta);
    if (s?.cialo) pokazCialo(s, s.cialo);
    return;
  }
  if (!ostatniaMysz) return;
  const s = gwiazdaWPunkcie(ostatniaMysz);
  if (!s || s.cialo) { pulpit.style.cursor = s ? 'pointer' : ''; pokazGwiazde(s, false); }
}, 500);
pulpit.addEventListener('click', (e) => {
  if (e.target.closest('.gwiazda-info')) return;
  if (!gwiazdaZdarzenia(e)) return;
  const s = gwiazdaWPunkcie(e);
  if (!s && !gwiazdaPrzypieta) return;
  gwiazdaPrzypieta = null;
  pokazGwiazde(s, true);
});

function opisMiejsca() {
  if (!stanSceny) return '';
  const typ = TYPY_PLANET[stanSceny.planeta]?.nazwa;
  // Po kilku sekundach skok staje się lotem w nadprzestrzeni, a wyjście — orbitą (tak jak tło).
  const odZmiany = terazMs() + przesuniecieZegara - (stanSceny.zmieniono || 0);
  const dawno = odZmiany > 5000;
  let sc = dawno ? ({ wejscie: 'nadswietlna', wyjscie: 'orbita' }[stanSceny.scena] || stanSceny.scena) : stanSceny.scena;
  if (sc === 'start' && odZmiany > 300000) sc = 'orbita'; // po wznoszeniu statek jest na orbicie
  if (sc === 'powierzchnia') return [stanSceny.miejsce, stanSceny.opis].filter(Boolean).join(' · ');
  const miejsce = stanSceny.miejsce || (sc === 'orbita' && typ ? `planeta ${typ}` : '');
  // Na krawędzi studni grawitacyjnej planeta jest daleko (miliony km) — stąd mała w oknie.
  const krawedz = (sc === 'orbita' || sc === 'wyjscie') && stanSceny.odleglosc === 'krawedz' ? 'krawędź układu' : '';
  return [NAZWY_SCEN[sc], miejsce, krawedz, stanSceny.opis].filter(Boolean).join(' · ');
}

// Liczniki pokładowe (tylko na pokładzie): odliczanie bieżącego procesu i stany: paliwo,
// reaktor, osłony, kadłub. Dyskretny pasek w prawym dolnym rogu pulpitu; odświeżany ze sceną.
let liczniki = null;
const NAZWY_LICZNIKOW = [['paliwo', 'Paliwo'], ['reaktor', 'Reaktor'], ['oslony', 'Osłony'], ['kadlub', 'Kadłub']];
// Progi ostrzeżeń: [pomarańczowy, czerwony]; reaktor ostrzega przy wysokim obciążeniu.
const PROGI = { paliwo: [15, 5], oslony: [25, 10], kadlub: [40, 20] };

function poziomLicznika(klucz, v) {
  if (klucz === 'reaktor') return v >= 95 ? 'kryt' : v >= 85 ? 'ostrz' : '';
  const [o, k] = PROGI[klucz] || [0, 0];
  return v <= k ? 'kryt' : v <= o ? 'ostrz' : '';
}

function pozostalo(koniec) {
  const s = Math.max(0, Math.round(koniec - (terazMs() + przesuniecieZegara) / 1000));
  const p = (n) => String(n).padStart(2, '0');
  return s <= 0 ? 'teraz' : `${Math.floor(s / 3600)}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}

function rysujLiczniki() {
  // Kafelek odliczania (tylko gdy coś trwa): etap, czas i pasek postępu.
  document.querySelectorAll('[data-odliczanie]').forEach((el) => {
    wyczysc(el);
    const o = liczniki?.odliczanie;
    el.hidden = !o || ukryteKafelki.includes('odliczanie');
    if (!o) return;
    el.append(h('span.kafel-etykieta', o.etykieta), h('b.kafel-czas', { 'data-koniec': String(o.koniec) }, pozostalo(o.koniec)),
      o.od ? h('i.kafel-postep', h('i', { 'data-od': String(o.od), 'data-do': String(o.koniec) })) : null);
  });
  // Naprawy w stoczni: kafelek na każdą pracę w toku (nazwa podzespołu, prognoza do końca) i kafelek całości.
  document.querySelectorAll('[data-naprawy]').forEach((el) => {
    document.querySelectorAll('[data-pulpit-kafel^="naprawa-"]').forEach((kafel) => kafel.remove());
    wyczysc(el);
    const n = liczniki?.naprawa;
    if (!n?.naprawy?.length) return;
    const KLUCZ = '<path d="M30 8a9 9 0 0 0-8 12L9 33a3 3 0 0 0 4 4l13-13a9 9 0 0 0 12-8l-5 5-5-1-1-5z"/>';
    for (const x of n.naprawy.filter((r) => r.stan === 'w_toku')) {
    el.append(h('div.ikona-aplikacji.kafel-odliczanie.kafel-naprawa', { title: `Naprawa: ${x.nazwa} (od ${x.od_wartosci}%)`, 'data-pulpit-kafel': `naprawa-${x.id}` },
        ikona(KLUCZ), h('span.kafel-etykieta', `Naprawa: ${x.nazwa}`),
        h('b.kafel-czas', { 'data-koniec': String(x.koniec), 'data-opoznienie': '1' }, x.opoznienie ? 'opóźnienie' : pozostalo(x.koniec)),
        h('i.kafel-postep', h('i', { 'data-od': String(x.od), 'data-do': String(x.koniec) }))));
    }
    const czeka = n.naprawy.filter((r) => r.stan === 'kolejka').length;
    el.append(h('div.ikona-aplikacji.kafel-odliczanie.kafel-naprawa', { title: n.stocznia, 'data-pulpit-kafel': 'naprawa-okret' },
      h('span.kafel-etykieta', `Okręt w doku${czeka ? ` · w kolejce: ${czeka}` : ''}`),
      h('b.kafel-czas', { 'data-koniec': String(n.koniec), 'data-opoznienie': '1' }, pozostalo(n.koniec)),
      h('span.kafel-etykieta', 'prognoza całości')));
  });
  // Kafelek stanu: zawsze cztery paski (statek firmy: paliwo).
  document.querySelectorAll('[data-liczniki]').forEach((el) => {
    wyczysc(el);
    el.hidden = !liczniki || ukryteKafelki.includes('status');
    if (!liczniki) return;
    for (const [k, nazwa] of NAZWY_LICZNIKOW) {
      if (liczniki[k] == null) continue;
      const v = Math.max(0, Math.min(100, Number(liczniki[k])));
      el.append(h('div.licznik' + (poziomLicznika(k, v) ? '.' + poziomLicznika(k, v) : ''),
        h('span', nazwa), h('i', h('i', { style: `width:${v}%` })), h('b', `${v}%`)));
    }
  });
  rozmiescKafelkiPulpitu();
}
setInterval(() => {
  const teraz = (terazMs() + przesuniecieZegara) / 1000;
  document.querySelectorAll('.kafel-czas[data-koniec]').forEach((el) => {
    const koniec = Number(el.dataset.koniec);
    // Naprawa dłuższa niż prognoza stoczni: „opóźnienie” zamiast zera (gracz nie zna faktycznego czasu).
    el.textContent = el.dataset.opoznienie && koniec <= teraz ? 'opóźnienie' : pozostalo(koniec);
    el.classList.toggle('ostrz', koniec - teraz < 60);
  });
  document.querySelectorAll('[data-od]').forEach((el) => {
    const od = Number(el.dataset.od), d = Number(el.dataset.do);
    el.style.width = `${Math.max(0, Math.min(100, ((teraz - od) / Math.max(1, d - od)) * 100))}%`;
  });
}, 1000);

// Kafelki lotu (prędkość, współrzędne, kurs, nachylenie, wysokość): widzi je ten, kto widzi liczniki pokładowe.
function rysujKafleLotu() {
  const siatka = document.querySelector('.siatka-aplikacji');
  if (siatka && !document.hidden && odswiezKafleLotu(siatka, liczniki ? scena.lot() : null, ukryteKafelki)) rozmiescKafelkiPulpitu(siatka);
}
setInterval(rysujKafleLotu, 500);

// Aparat: przycisk „Zdjęcie” na pulpicie, gdy słońce układu jest w kadrze (wyczyn Fotograf gwiazd).
const IKONA_APARATU = '<rect x="8" y="16" width="32" height="22" rx="3"/><circle cx="24" cy="27" r="6"/><path d="M18 16l3-5h6l3 5"/>';
function komunikatPulpitu(tekst, ms = 6000, klasa = '') {
  const el = h(`div.pulpit-komunikat${klasa}`, { title: 'Zamknij', onclick: () => el.remove() }, tekst);
  document.getElementById('pulpit')?.append(el);
  setTimeout(() => el.remove(), ms);
}
// Instalacja kartridża nasłuchu: wsunięcie modułu, zakłócenia i wstrzyknięcie jak przy module ZPH, potem ikona.
const IKONA_KARTRIDZA = '<rect x="13" y="8" width="22" height="32" rx="2"/><path d="M18 8v-3h12v3"/><path d="M18 16h12M18 21h12M18 26h7"/><path d="M19 40v3M24 40v3M29 40v3"/>';
async function instalujKartridz(siatka) {
  const r = h('div.rozruch.instalacja-kartridza');
  pulpit.append(r);
  const linia = async (tekst, klasa = '', pauza = 260) => { r.append(h('div.linia' + (klasa ? '.' + klasa : ''), tekst)); await czekaj(pauza); };
  try {
    await linia('Gniazdo rozszerzeń: wykryto nowy kartridż', '', 420);
    await linia('Producent: nieznany · oznaczenie ISB NS-12', '', 320);
    await linia('Weryfikacja podpisu oprogramowania...', '', 500);
    await linia('!! Podpis Służby Bezpieczeństwa Imperium: wymuszona instalacja', 'zph', 380);
    zaklocenia();
    await linia('>> ZPH // przepuszczam. Ładny sprzęt, przyjacielu.', 'zph', 420);
    const wynik = api('nasluch_instaluj', {});
    await linia('Kalibracja odbiornika szerokopasmowego', 'ok', 380);
    await linia('Filtr szumu galaktycznego', 'ok', 380);
    await linia('Dekoder wieloetapowy (12 parametrów)', 'ok', 380);
    await wynik;
    stan.nasluch = { ...(stan.nasluch || {}), przyznano: true, zainstalowano: true };
    await linia('Aplikacja „Nasłuch” dodana do pulpitu.', '', 900);
    zaklocenia();
  } catch (e) {
    await linia('!! Instalacja przerwana: ' + e.message, 'zph', 1600);
  }
  r.remove();
  const kafel = siatka.querySelector('[data-kartridz]');
  if (kafel) kafel.hidden = !!stan.nasluch?.zainstalowano;
  if (siatka.isConnected) rysujIkony(siatka);
}

async function zrobZdjecie(e) {
  const przycisk = e.currentTarget;
  przycisk.disabled = true;
  const obraz = scena.zdjecie();
  const blysk = h('div.pulpit-blysk');
  document.getElementById('pulpit')?.append(blysk);
  setTimeout(() => blysk.remove(), 450);
  try {
    const w = await api('zdjecie_slonca', { obraz });
    const p = w.postep;
    komunikatPulpitu(w.nowe
      ? `Sfotografowano słońce układu ${w.uklad} (${w.gwiazda}). Album: ${p.liczba} z ${p.wszystkie} układów (${p.procent}%)${p.prog ? ` · ${p.prog.nazwa}` : ''}.`
      : `Słońce układu ${w.uklad} jest już w albumie.`);
  } catch (err) { komunikatPulpitu(err.message); }
  przycisk.disabled = false;
}
setInterval(() => {
  const widac = !!stan.uzytkownik && scena.slonceWidoczne();
  document.querySelectorAll('[data-aparat]').forEach((el) => { el.hidden = !widac || ukryteKafelki.includes('aparat'); });
}, 1000);

// Powiadomienia konta (np. kapitan: żółty alarm patrolu floty) — raz, potem oznaczone jako przeczytane.
const pokazanePowiadomienia = new Set();
function pokazPowiadomienia(lista) {
  const nowe = lista.filter((p) => !pokazanePowiadomienia.has(p.id));
  if (!nowe.length) return;
  for (const p of nowe.reverse()) {
    pokazanePowiadomienia.add(p.id);
    const alarm = p.rodzaj === 'alarm';
    komunikatPulpitu(`${p.tytul}: ${p.tresc}`, alarm ? 30000 : 10000, alarm ? '.alarm' : '');
  }
  api('powiadomienia_przeczytane', { id: nowe.map((p) => p.id) }).catch(() => {});
}
// Jedno zapytanie naraz: przy wolnym serwerze kolejne odczyty nie ustawiają się w kolejce. Rozkaz albo wejście na pulpit
// w trakcie odczytu powtarza go zaraz po odpowiedzi. Po 30 s bez odpowiedzi pytamy od nowa, a spóźnioną pomijamy.
let scenaOd = 0;
let scenaPonow = false;
let scenaOstatnio = 0;
async function sprawdzScene() {
  if (!stan.uzytkownik) return;
  if (scenaOd && Date.now() - scenaOd < 30000) { scenaPonow = true; return; }
  const moje = scenaOd = scenaOstatnio = Date.now();
  scenaPonow = false;
  try {
    const { scena: s, teraz, liczniki: l, powiadomienia = [], poklad = null } = await api('scena');
    if (scenaOd !== moje || !stan.uzytkownik) return;
    pokazPowiadomienia(powiadomienia);
    liczniki = l || null;
    rysujLiczniki();
    przesuniecieZegara = teraz - terazMs();
    stanSceny = s;
    pamiec.zapisz('scena', s);
    scena.ustaw({ ...s, przesuniecie: przesuniecieZegara });
    // Dźwięk: skok w nadprzestrzeń albo tło mostka (także bez sceny — poza skokiem gra zawsze tło).
    ustawDzwiek(s?.scena || 'kosmos', terazMs() + przesuniecieZegara - (s?.zmieniono || 0), Number(s?.zmieniono) || 0, s?.hiper === true);
    // Mostek ISD (okna mostka): o pełnych godzinach wjeżdża mouse droid na przegląd.
    ustawMostekISD(s?.okno === 'isd');
    // Reaktory okrętu, na którego pokładzie jest postać (ISD, Kom'rk), z odległością od nich.
    ustawPoklad(poklad);
    document.querySelectorAll('[data-miejsce]').forEach((el) => { el.textContent = opisMiejsca(); });
  } catch { /* brak zasięgu — zostaje ostatni znany stan */ } finally {
    if (scenaOd === moje) { scenaOd = 0; if (scenaPonow) sprawdzScene(); }
  }
}
// Co 6 s; schowana karta co 30 s (powiadomienia i dźwięk dalej działają), a po powrocie do niej od razu.
setInterval(() => {
  if (scenaOd && Date.now() - scenaOd < 30000) return;
  if (document.visibilityState === 'visible' || Date.now() - scenaOstatnio >= 29000) sprawdzScene();
}, 6000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - scenaOstatnio > 6000) sprawdzScene(); });
// Rozkaz z mostka (skręt, ciąg): okno dostaje nowy ruch od razu, nie dopiero przy następnym odczycie.
let zegarRuchu = null;
window.addEventListener('hololink-ruch', () => { clearTimeout(zegarRuchu); zegarRuchu = setTimeout(sprawdzScene, 250); });
// Podpis na pulpicie dogania tło (skok → nadprzestrzeń) bez czekania na serwer.
setInterval(() => document.querySelectorAll('[data-miejsce]').forEach((el) => { el.textContent = opisMiejsca(); }), 2000);

// Duży zegar i data (portal, pulpit, blokada): przycisk w doku (i na blokadzie) chowa je i pokazuje; wybór zapamiętany na urządzeniu.
const IKONA_ZEGARA = '<circle cx="24" cy="24" r="15"/><path d="M24 15v9l6 4"/>';
const IKONA_ZEGARA_UKRYTEGO = '<circle cx="24" cy="24" r="15"/><path d="M24 15v9l6 4M9 9l30 30"/>';
html.classList.toggle('bez-zegara', !!pamiec.czytaj('ukryj_zegar', false));
function przyciskZegara() {
  const b = h('button.przycisk-zegara', { type: 'button' });
  const rysuj = () => {
    const ukryty = html.classList.contains('bez-zegara');
    b.replaceChildren(ikona(ukryty ? IKONA_ZEGARA_UKRYTEGO : IKONA_ZEGARA));
    b.title = ukryty ? 'Pokaż godzinę i datę' : 'Ukryj godzinę i datę';
    b.setAttribute('aria-label', b.title);
  };
  b.addEventListener('click', () => {
    pamiec.zapisz('ukryj_zegar', !html.classList.contains('bez-zegara'));
    html.classList.toggle('bez-zegara');
    document.querySelectorAll('.przycisk-zegara').forEach((x) => x.dispatchEvent(new Event('odswiez')));
  });
  b.addEventListener('odswiez', rysuj);
  rysuj();
  return b;
}

// Wyciszenie: mała ikonka w prawym dolnym rogu (na doku).
const GLOSNIK = '<path d="M8 19h7l9-8v26l-9-8H8z"/>';
const przyciskDzwieku = h('button#dok-dzwiek', { type: 'button' });
function rysujPrzyciskDzwieku() {
  const w = wyciszony();
  wyczysc(przyciskDzwieku).append(ikona(GLOSNIK + (w ? '<path d="M31 18l10 12M41 18L31 30"/>' : '<path d="M31 19c3 3 3 7 0 10M35 15c5 5 5 13 0 18"/>')));
  przyciskDzwieku.setAttribute('aria-label', w ? 'Włącz dźwięk' : 'Wycisz');
  przyciskDzwieku.title = w ? 'Włącz dźwięk' : 'Wycisz';
  przyciskDzwieku.classList.toggle('wyciszony', w);
}
przyciskDzwieku.addEventListener('click', () => { przelaczWyciszenie(); rysujPrzyciskDzwieku(); });
rysujPrzyciskDzwieku();
dok.append(przyciskDzwieku);

// Jednym kliknięciem można oczyścić pulpit z ikon aplikacji; ustawienie pozostaje na tym urządzeniu.
const IKONA_UKRYJ_IKONY = '<rect x="7" y="9" width="34" height="26" rx="3"/><path d="M12 16h24M12 22h14M12 28h9"/><path d="M31 29l9 9M40 29l-9 9"/>';
const IKONA_POKAZ_IKONY = '<rect x="7" y="9" width="34" height="26" rx="3"/><path d="M12 16h24M12 22h14M12 28h9"/><path d="M30 33l4 4 8-9"/>';
let ikonyPulpituUkryte = !!pamiec.czytaj('ikony-pulpitu-ukryte', false);
const przyciskIkonPulpitu = h('button#dok-ikony.dok-ikonka', { type: 'button', onclick: () => {
  ikonyPulpituUkryte = !ikonyPulpituUkryte;
  pamiec.zapisz('ikony-pulpitu-ukryte', ikonyPulpituUkryte);
  rysujPrzyciskIkonPulpitu();
} });
function rysujPrzyciskIkonPulpitu() {
  const t = ikonyPulpituUkryte ? 'Pokaż ikony pulpitu' : 'Ukryj ikony pulpitu';
  wyczysc(przyciskIkonPulpitu).append(ikona(ikonyPulpituUkryte ? IKONA_POKAZ_IKONY : IKONA_UKRYJ_IKONY));
  przyciskIkonPulpitu.title = t;
  przyciskIkonPulpitu.setAttribute('aria-label', t);
  przyciskIkonPulpitu.classList.toggle('aktywny', ikonyPulpituUkryte);
  html.classList.toggle('ukryte-ikony-pulpitu', ikonyPulpituUkryte);
}
rysujPrzyciskIkonPulpitu();
dok.append(przyciskIkonPulpitu);

// Małe ikonki w narożnikach doku (ta sama wielkość co głośnik): po prawej „Dostosuj pulpit” tuż obok
// głośnika, po lewej Ustawienia i Przewodnik. Ustawienia nie są kafelkiem na pulpicie.
const IKONA_DOSTOSUJ = '<rect x="8" y="8" width="13" height="13" rx="2"/><rect x="27" y="8" width="13" height="13" rx="2"/><rect x="8" y="27" width="13" height="13" rx="2"/><path d="M33.5 27v13M27 33.5h13"/>';
const IKONA_GOTOWE = '<path d="M10 25l9 9 19-20"/>';
const IKONA_USTAWIEN = '<circle cx="24" cy="24" r="6"/><path d="M24 6v6M24 36v6M6 24h6M36 24h6M11 11l4 4M33 33l4 4M11 37l4-4M33 15l4-4"/>';
const IKONA_PRZEWODNIKA = '<circle cx="24" cy="24" r="17"/><path d="M19 19c0-3 2.5-5 5-5s5 2 5 5c0 4-5 4-5 8"/><path d="M24 33v1"/>';
const IKONA_LOGOWANIA = '<path d="M22 9h15v30H22"/><path d="M8 24h21M23 18l6 6-6 6"/>';
const ikonkaDoku = (id, rysunek, tytul, fn) => {
  const b = h(`button#${id}.dok-ikonka`, { type: 'button', title: tytul, 'aria-label': tytul, onclick: fn });
  b.append(ikona(rysunek));
  return b;
};
const przyciskDostosuj = ikonkaDoku('dok-dostosuj', IKONA_DOSTOSUJ, 'Dostosuj pulpit', () => {
  if (!stan.uzytkownik) return;
  if (!document.querySelector('.siatka-aplikacji')) { ekranPulpitu(); edycjaPulpitu = true; }
  else edycjaPulpitu = !edycjaPulpitu;
  rysujPrzyciskDostosuj();
  const siatka = document.querySelector('.siatka-aplikacji');
  if (siatka) rysujIkony(siatka);
});
function rysujPrzyciskDostosuj() {
  wyczysc(przyciskDostosuj).append(ikona(edycjaPulpitu ? IKONA_GOTOWE : IKONA_DOSTOSUJ));
  const t = edycjaPulpitu ? 'Gotowe (koniec dostosowania)' : 'Dostosuj pulpit';
  przyciskDostosuj.title = t; przyciskDostosuj.setAttribute('aria-label', t);
  przyciskDostosuj.classList.toggle('aktywny', edycjaPulpitu);
}
const przyciskUstawien = ikonkaDoku('dok-ustawienia', IKONA_USTAWIEN, 'Ustawienia', () => stan.uzytkownik && otworz('ustawienia'));
const przyciskPrzewodnika = ikonkaDoku('dok-przewodnik', IKONA_PRZEWODNIKA, 'Przewodnik', async () => {
  if (!stan.uzytkownik) return;
  if (!document.querySelector('.siatka-aplikacji')) ekranPulpitu();
  if (!przewodnik) await wczytajPrzewodnik();
  if (przewodnik.ukonczony || przewodnik.pominiety) przewodnik = { krok: 0 };
  pokazPrzewodnik(true);
});
dok.append(przyciskDostosuj, przyciskUstawien, przyciskPrzewodnika);

function pokazPrzyciskiPulpitu(widoczne) {
  przyciskIkonPulpitu.hidden = !widoczne;
  przyciskDostosuj.hidden = !widoczne;
  przyciskZegaraDoku.hidden = !widoczne;
  przyciskDanych.hidden = !widoczne || !stan.uzytkownik;
}

// Ukrycie danych zalogowanego na pulpicie (postać, frakcja, oddział, ranga, pozycja) — np. przy pokazywaniu ekranu
// innym; wybór zapamiętany na urządzeniu.
const IKONA_DANE = '<circle cx="24" cy="17" r="7"/><path d="M10 40c1-8 7-12 14-12s13 4 14 12"/>';
const IKONA_DANE_UKRYTE = '<circle cx="24" cy="17" r="7"/><path d="M10 40c1-8 7-12 14-12s13 4 14 12M8 8l32 32"/>';
html.classList.toggle('bez-danych', !!pamiec.czytaj('ukryj_dane', false));
const przyciskDanych = h('button#dok-dane.dok-ikonka', { type: 'button', onclick: () => {
  pamiec.zapisz('ukryj_dane', !html.classList.contains('bez-danych'));
  html.classList.toggle('bez-danych');
  rysujPrzyciskDanych();
} });
function rysujPrzyciskDanych() {
  const ukryte = html.classList.contains('bez-danych');
  const t = ukryte ? 'Pokaż informacje o postaci' : 'Ukryj informacje o postaci';
  wyczysc(przyciskDanych).append(ikona(ukryte ? IKONA_DANE_UKRYTE : IKONA_DANE));
  przyciskDanych.title = t;
  przyciskDanych.setAttribute('aria-label', t);
  przyciskDanych.classList.toggle('aktywny', ukryte);
}
rysujPrzyciskDanych();

// Ikonki otwartej aplikacji w doku (np. zbliżenie mapy): obok ikonek w prawym rogu; znikają z aplikacją.
const dokAplikacji = h('div#dok-aplikacja', { hidden: true });
const dokAplikacjiLewo = h('div#dok-aplikacja-lewo', { hidden: true });
// Dok w trzech częściach, wszystko w jednej linii i w jednej skali: po lewej Ustawienia i Pomoc, na środku ◁ ◯ ▢
// (kółko zawsze dokładnie na środku — boczne części mają równą szerokość), po prawej ikonki aplikacji, Dostosuj pulpit,
// zegar, ikony pulpitu, dźwięk i dane postaci. Telefon: Dostosuj po lewej, żeby obie strony się zmieściły.
// Pełny ekran aplikacji (kalendarz, mapa, giełda): ikonka w doku chowa górny pasek i dok (i prosi przeglądarkę o pełny
// ekran); powrót do zwykłego widoku — znaczek w prawym górnym rogu, Escape albo zamknięcie aplikacji.
const APLIKACJE_PELNOEKRANOWE = ['kalendarz', 'mapa', 'gielda'];
// Mapa na telefonie ma już swój pełny ekran (bez pasków) — tam przycisk przełącza tylko pełny ekran przeglądarki
// (znika pasek adresu), a ikona pokazuje, czy jest włączony.
const przyciskPelnegoApp = ikonkaDoku('dok-pelny', IKONA_PELNY_EKRAN, 'Pełny ekran', () => {
  if (!html.classList.contains('mapa-telefon')) return ustawPelnyApp(true);
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else if (document.fullscreenEnabled) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
});
function rysujPrzyciskPelnegoApp() {
  const pelny = html.classList.contains('mapa-telefon') && !!document.fullscreenElement;
  wyczysc(przyciskPelnegoApp).append(ikona(pelny ? IKONA_ZWYKLY_EKRAN : IKONA_PELNY_EKRAN));
  przyciskPelnegoApp.title = pelny ? 'Zamknij pełny ekran' : 'Pełny ekran';
  przyciskPelnegoApp.setAttribute('aria-label', przyciskPelnegoApp.title);
}
document.addEventListener('fullscreenchange', rysujPrzyciskPelnegoApp);
przyciskPelnegoApp.hidden = true;
let pelnyAppPrzegladarka = false;
function ustawPelnyApp(v) {
  html.classList.toggle('app-pelny-ekran', v);
  if (v) html.classList.remove('stanowisko-paski');
  if (v && !document.fullscreenElement && document.fullscreenEnabled) {
    document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => { pelnyAppPrzegladarka = true; }).catch(() => {});
  }
  if (!v && pelnyAppPrzegladarka) {
    pelnyAppPrzegladarka = false;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
}
document.getElementById('app-zwykly').addEventListener('click', () => ustawPelnyApp(false));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && html.classList.contains('app-pelny-ekran')) ustawPelnyApp(false); });
// Esc w przeglądarce kończy jej pełny ekran — wtedy wraca też zwykły widok aplikacji.
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && pelnyAppPrzegladarka) { pelnyAppPrzegladarka = false; html.classList.remove('app-pelny-ekran'); }
});

const przyciskZegaraDoku = przyciskZegara();
przyciskZegaraDoku.id = 'dok-zegar';
przyciskZegaraDoku.classList.add('dok-ikonka');
// Tempo świata instancji w doku (zarządca czasu wyznaczony przez MG albo MG): x30 / x60 / x3600 / x86400 / pauza. To nie przycisk, tylko
// grupa — reguły mapy chowają przyciski doku, a tempo ma zostać widoczne także na mapie (api/instancje.php: zegar_ustaw).
const dokTempo = h('div#dok-tempo', { hidden: true });
function rysujDokTempo(z) {
  if (!z?.moge_sterowac) { dokTempo.hidden = true; wyczysc(dokTempo); return; }
  const ustaw = async (zmiana) => {
    try { await api('zegar_ustaw', zmiana); rysujDokTempo((await api('instancje')).biezaca?.zegar); } catch (e) { komunikatPulpitu(e.message, 6000, '.alarm'); }
  };
  dokTempo.hidden = false;
  wyczysc(dokTempo).append(
    ...(z.tempa_gracza || [30, 60, 3600, 86400]).map((t) => h('button.dok-tempo' + (z.tempo_ustawione === t && !z.wstrzymany ? '.wl' : ''),
      { type: 'button', title: `Tempo świata x${t}`, 'aria-label': `Tempo świata x${t}`, onclick: () => ustaw({ tempo: t, wstrzymany: false }) }, `x${t}`)),
    h('button.dok-tempo' + (z.wstrzymany ? '.wl' : ''), { type: 'button', title: z.wstrzymany ? 'Wznów czas świata' : 'Zatrzymaj czas świata',
      'aria-label': z.wstrzymany ? 'Wznów czas świata' : 'Zatrzymaj czas świata', onclick: () => ustaw({ wstrzymany: !z.wstrzymany }) }, z.wstrzymany ? '▶' : '❚❚'));
}
dok.replaceChildren(
  // #dok-info: współrzędne i data mapy galaktyki (js/aplikacje/mapa.js), gdy mapa jest otwarta — przy lewej krawędzi paska.
  h('div#dok-lewo', h('div#dok-info'), przyciskUstawien, przyciskPrzewodnika, ...(TELEFON ? [przyciskDostosuj] : []), dokAplikacjiLewo),
  h('div#dok-srodek', document.getElementById('dok-wstecz'), document.getElementById('dok-dom'), document.getElementById('dok-blokada')),
  h('div#dok-prawo', dokAplikacji, przyciskPelnegoApp, ...(TELEFON ? [] : [przyciskDostosuj]), przyciskZegaraDoku, przyciskIkonPulpitu, przyciskDzwieku, przyciskDanych, dokTempo),
);
// Ikonki aplikacji: domyślnie po prawej stronie doku; { strona: 'lewo' } — po lewej (np. „gdzie lecę” na mapie).
function ustawDokAplikacji(przyciski) {
  wyczysc(dokAplikacji);
  wyczysc(dokAplikacjiLewo);
  const zrob = ({ ikona: rysunek, tytul, akcja }) => {
    const b = h('button.dok-ikonka', { type: 'button', title: tytul, 'aria-label': tytul, onclick: akcja });
    b.append(ikona(rysunek));
    return b;
  };
  const lista = przyciski || [];
  dokAplikacjiLewo.append(...lista.filter((p) => p.strona === 'lewo').map(zrob));
  dokAplikacji.append(...lista.filter((p) => p.strona !== 'lewo').map(zrob));
  dokAplikacji.hidden = !dokAplikacji.childElementCount;
  dokAplikacjiLewo.hidden = !dokAplikacjiLewo.childElementCount;
  dok.classList.toggle('z-aplikacja', !!lista.length);
}

function pokazPowloke(widoczna) {
  pasek.hidden = !widoczna;
  dok.hidden = !widoczna;
}

// ================================================================
// Ekrany
// ================================================================

function widok(...zawartosc) {
  wyczysc(pulpit);
  const w = h('section.widok', ...zawartosc);
  pulpit.append(w);
  return w;
}

// 1. Ekran uśpienia: pierwsze dotknięcie włącza pełny ekran (przeglądarki wymagają gestu).
function ekranStartowy() {
  pokazPowloke(false);
  tlo(true);
  html.classList.add('aurebesh', 'aurebesh-klasyczny');
  wyczysc(pulpit);
  const s = h('div.start', { role: 'button', tabindex: 0 },
    h('div', h('div.start-logo', URZADZENIE.system), h('div.start-pod', 'Dotknij, aby wybudzić')));
  const dalej = async () => {
    s.removeEventListener('click', dalej);
    if (TELEFON) utrzymajEkran();
    else await pelnyEkran();
    rozruch();
  };
  s.addEventListener('click', dalej);
  s.addEventListener('keydown', (e) => { if (e.key === 'Enter') dalej(); });
  pulpit.append(s);
}

// 2. Rozruch: fabryczny system mówi w Aurebeshu, potem wchodzi moduł hakerów.
async function rozruch() {
  tlo(false);
  const r = h('div.rozruch');
  wyczysc(pulpit).append(r);
  const linia = async (tekst, klasa = '', pauza = 220) => {
    const l = h('div.linia' + (klasa ? '.' + klasa : ''), tekst);
    r.append(l);
    await czekaj(pauza);
    return l;
  };

  html.classList.add('aurebesh', 'aurebesh-klasyczny');
  await linia(`${URZADZENIE.producent} · ${URZADZENIE.model}`, '', 300);
  await linia(`${URZADZENIE.system} ${URZADZENIE.wersja}`, '', 300);
  await linia('Test pamięci', 'ok', 180);
  await linia('Nadajnik holonetu', 'ok', 260);
  await linia('Moduł kryptograficzny', 'ok', 260);
  await linia('Weryfikacja podpisu oprogramowania...', '', 500);

  const sesja = api('stan').catch(() => null);

  await linia('!! Nieautoryzowana modyfikacja jądra', 'zph', 300);
  zaklocenia();
  await linia('>> ZPH // wstrzykiwanie modułu transliteracji', 'zph', 400);
  zaklocenia();
  await czekaj(200);
  await linia('>> ZPH // podpis sfałszowany. Witaj w sieci, przyjacielu.', 'zph', 700);
  await linia('Uruchamianie powłoki...', '', 400);
  // Powitanie i pełny rozruch są w oryginalnym Aurebeshu; później wraca zapisany krój.
  alfabet.ustaw(pamiec.czytaj('tryb_czcionki', pamiec.czytaj('lacinski', true)), false);

  const s = await sesja;
  stan.uzytkownik = s?.uzytkownik || null;
  nazwaSwiata = s?.instancja?.kod ? s.instancja.nazwa : '';
  rysujDokTempo(s?.instancja?.zegar);
  stan.gosc = !stan.uzytkownik;
  odswiezSwiaty();
  if (stan.uzytkownik) ekranPulpitu();
  else ekranPubliczny();
}

// Gość bez konta dostaje pulpit z czterema aplikacjami publicznymi (kalendarz tylko do oglądania).
function ekranPubliczny() {
  zamknijAplikacje();
  html.classList.add('portal');
  pokazPowloke(true);
  pokazPrzyciskiPulpitu(true);
  dok.hidden = false;
  przyciskDostosuj.hidden = true;
  przyciskUstawien.hidden = true;
  przyciskPrzewodnika.hidden = true;
  tlo(true);
  stan.gosc = true;
  przyciskSwiata.hidden = true;
  zamknijMenuSwiatow();
  ukryte = [];
  dolne = [];
  ukryteKafelki = [];
  html.classList.remove('ukryte-ikony-pulpitu');
  tytulPaska.textContent = '';
  document.getElementById('pasek-siec').textContent = 'HOLONET';
  edycjaPulpitu = false;
  let siatka;
  widok(
    h('div.pulpit-glowa',
      h('div', h('div.pulpit-zegar', { 'data-zegar': '' }, godzina()),
        h('div.pulpit-data', { 'data-data': '' }, dataGST()),
        h('div.pulpit-data.swiat-znacznik', { 'data-swiat': '' }, opisSwiata()),
        h('div.pulpit-miejsce', 'Dostęp publiczny · HOLOLINK')),
      h('div.pulpit-ktos')),
    siatka = h('div.siatka-aplikacji.pulpit-gosc', h('div.siatka-kafle'), h('div.ikony-dolne')),
  );
  rysujIkony(siatka);
  odswiezZegar();
}

// 3. Blokada: jedno konto do wszystkiego (identyfikator + klucz).
function ekranBlokady(komunikat = '') {
  logowanieWPionie();
  tlo(true);
  zamknijAplikacje();
  pokazPowloke(false);
  stan.uzytkownik = null;
  rysujDokTempo(null);
  przyciskSwiata.hidden = true;
  zamknijMenuSwiatow();
  stan.gosc = false;
  ukryte = null;
  przewodnik = null;
  // Pamięć sesji (np. zoom mapy) kończy się z logowaniem.
  try { Object.keys(sessionStorage).filter((k) => k.startsWith('hololink.mapa.')).forEach((k) => sessionStorage.removeItem(k)); } catch { /* bez pamięci */ }
  ustawDzwiek(null);
  ustawMostekISD(false);
  ustawPoklad(null);
  const bladEl = h('div');
  const login = h('input', { autocomplete: 'username', autocapitalize: 'off', spellcheck: false, required: true });
  const klucz = h('input', { type: 'password', autocomplete: 'current-password', required: true });
  const przycisk = h('button.przycisk', { type: 'submit', style: 'width:100%' }, 'Odblokuj');
  const pokazBlad = (t) => wyczysc(bladEl).append(h('div.komunikat.blad', t));
  if (komunikat) pokazBlad(komunikat);

  const formularz = h('form.blokada-karta',
    {
      onsubmit: async (e) => {
        e.preventDefault();
        przycisk.disabled = true;
        try {
          const odp = await api('zaloguj', { login: login.value, klucz: klucz.value });
          stan.uzytkownik = odp.uzytkownik;
          odswiezSwiaty();
          stan.gosc = false;
          zwolnijObrot();
          rysujPrzyciskIkonPulpitu();
          ukryte = null;
          zaklocenia();
          ekranPulpitu();
        } catch (err) {
          pokazBlad(err.message);
          klucz.value = '';
          przycisk.disabled = false;
        }
      },
    },
    h('div.blokada-zegar', { 'data-zegar': '' }, godzina()),
    h('div.blokada-data', { 'data-data': '' }, dataGST()),
    h('div.blokada-data.swiat-znacznik', { 'data-swiat': '' }, opisSwiata()),
    przyciskZegara(),
    h('div.panel',
      h('div.pole', h('label', 'Identyfikator'), login),
      h('div.pole', h('label', 'Klucz dostępu'), klucz),
      bladEl,
      przycisk,
    ),
  );
  wyczysc(pulpit).append(h('div.blokada', formularz));
  // Przełączniki alfabetu i dialektu są dostępne także na blokadzie.
  formularz.append(h('div', { style: 'display:flex;justify-content:center;gap:10px;margin-top:18px' },
    h('button.przelacznik', { type: 'button', onclick: () => alfabet.przelacz() },
      h('span.lat', 'Aa'), h('span.aur', 'Aa')),
    przelacznikDialektu()));
  // Nowy gracz: zakłada konto sam i trafia do kreatora (w każdym świecie) albo ma kod zaproszenia od MG.
  const zakladanie = formularzZaproszenia(() => { zakladanie.hidden = true; formularz.hidden = false; }, true);
  zakladanie.hidden = true;
  formularz.querySelector('.panel').append(h('button.przycisk.drugi', { type: 'button', style: 'width:100%;margin-top:10px',
    onclick: () => { formularz.hidden = true; zakladanie.hidden = false; } }, 'Nowa postać'));
  const aktywacja = formularzZaproszenia(() => { aktywacja.hidden = true; formularz.hidden = false; });
  aktywacja.hidden = true;
  formularz.querySelector('.panel').append(h('button.przycisk.drugi', { type: 'button', style: 'width:100%;margin-top:10px',
    onclick: () => { formularz.hidden = true; aktywacja.hidden = false; } }, 'Mam kod zaproszenia'));
  pulpit.querySelector('.blokada').append(zakladanie, aktywacja, h('button.przycisk.drugi.blokada-wroc', { type:'button', style:'position:absolute;bottom:18px;left:50%;transform:translateX(-50%)', onclick: ekranPubliczny }, 'Wróć do portalu publicznego'));
  // Klawiatura telefonu zmniejsza widok — pole, w które się pisze, przewija się na środek.
  pulpit.querySelector('.blokada').addEventListener('focusin', (e) => {
    if (e.target.matches('input')) setTimeout(() => e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300);
  });
}

// nowe = false: kod zaproszenia od MG; nowe = true: konto zakładane samemu, potem od razu kreator postaci.
function formularzZaproszenia(wroc, nowe = false) {
  const bladEl = h('div');
  const login = h('input', { autocomplete: 'username', autocapitalize: 'off', spellcheck: false, required: true });
  const kod = h('input', { autocomplete: 'one-time-code', autocapitalize: 'characters', spellcheck: false, required: !nowe, placeholder: 'XXXX-XXXX' });
  const klucz = h('input', { type: 'password', autocomplete: 'new-password', required: true, minlength: 6 });
  const klucz2 = h('input', { type: 'password', autocomplete: 'new-password', required: true, minlength: 6 });
  const przycisk = h('button.przycisk', { type: 'submit', style: 'width:100%' }, nowe ? 'Załóż konto i stwórz postać' : 'Aktywuj i wejdź');
  return h('form.blokada-karta', {
    onsubmit: async (e) => {
      e.preventDefault();
      przycisk.disabled = true;
      try {
        const odp = await api(nowe ? 'konto_zaloz' : 'zaproszenie_aktywuj', { login: login.value, klucz: klucz.value, klucz2: klucz2.value, ...(nowe ? {} : { kod: kod.value }) });
        stan.uzytkownik = odp.uzytkownik;
        stan.nowyGracz = !!odp.nowe_konto;      // pulpit od razu otworzy kreator, gdy konto nie ma jeszcze karty
        stan.gosc = false;
        rysujPrzyciskIkonPulpitu();
        ukryte = null;
        zaklocenia();
        ekranPulpitu();
      } catch (err) {
        wyczysc(bladEl).append(h('div.komunikat.blad', err.message));
        przycisk.disabled = false;
      }
    },
  },
  h('div.panel',
    h('h2', { style: 'margin-top:0' }, nowe ? 'Nowa postać' : 'Pierwsze wejście'),
    h('p.slaby.maly-tekst', nowe ? 'Wymyśl identyfikator do logowania i klucz dostępu (co najmniej 6 znaków). Imię, wygląd i umiejętności postaci wybierzesz zaraz potem w kreatorze.'
      : 'Wpisz identyfikator i kod zaproszenia, potem wybierz własny klucz dostępu (co najmniej 6 znaków).'),
    h('div.pole', h('label', 'Identyfikator'), login),
    nowe ? null : h('div.pole', h('label', 'Kod zaproszenia'), kod),
    h('div.pole', h('label', 'Nowy klucz dostępu'), klucz),
    h('div.pole', h('label', 'Powtórz klucz'), klucz2),
    bladEl, przycisk,
    h('button.przycisk.drugi', { type: 'button', style: 'width:100%;margin-top:10px', onclick: wroc }, 'Wróć do logowania')));
}

// Przewodnik pierwszego wejścia: cztery kroki, które można pominąć i wznowić („Przewodnik” na pulpicie).
// Stan w ustawieniach konta (MG widzi, czy gracz go przejrzał).
const KROKI_PRZEWODNIKA = [
  ['Twoja postać', 'Karta postaci pokazuje, kim jesteś: frakcję, rangę, umiejętności i ekwipunek. Wpisy prowadzą kadry.', 'karta'],
  ['Gdzie jesteś', 'Nawigacja mówi, gdzie stoisz i dokąd możesz pójść albo pojechać. Na okręcie — po pokładach.', 'nawigacja'],
  ['Holonet i rozkazy', 'W Holonecie są wiadomości i rozkazy. Zajrzyj tam: może czekać na ciebie pierwsze zadanie.', 'holonet'],
  ['Mapa i następny krok', 'Mapa galaktyki pokazuje twoją pozycję, układy i floty. Gdy nie wiesz, co dalej — zacznij od wiadomości w Holonecie.', 'mapa'],
];
let przewodnik = null; // { krok, ukonczony, pominiety }
async function wczytajPrzewodnik() {
  try { const r = await api('ustawienie', undefined, { klucz: 'przewodnik' }); przewodnik = r.wartosc || { krok: 0 }; }
  catch { przewodnik = { krok: 0 }; }
}
function zapiszPrzewodnik() { api('ustawienie_zapisz', { klucz: 'przewodnik', wartosc: przewodnik }).catch(() => {}); }
function pokazPrzewodnik(wymus = false) {
  document.querySelector('.przewodnik')?.remove();
  if (!przewodnik || !stan.uzytkownik || stan.uzytkownik.rola === 'mg') return;
  if (!wymus && (przewodnik.ukonczony || przewodnik.pominiety)) return;
  const i = Math.max(0, Math.min(KROKI_PRZEWODNIKA.length - 1, przewodnik.krok || 0));
  const [tytul, opis, app] = i === 0 && stan.kreator ? ['Stwórz swoją postać', 'W kreatorze wybierasz gatunek, wygląd i karierę, a potem rozdajesz punkty doświadczenia.', 'kreator'] : KROKI_PRZEWODNIKA[i];
  const zamknij = (zmiany) => { Object.assign(przewodnik, zmiany); zapiszPrzewodnik(); el.remove(); };
  const el = h('div.przewodnik', { role: 'dialog', 'aria-label': 'Przewodnik' },
    h('div.slaby.maly-tekst', `Przewodnik · ${i + 1} z ${KROKI_PRZEWODNIKA.length}`),
    h('h2', tytul), h('p', opis),
    h('div.rzad', { style: 'flex-wrap:wrap;gap:8px' },
      h('button.przycisk', { onclick: () => {
        // Otwarcie aplikacji przesuwa przewodnik dalej; po powrocie na pulpit pokaże następny krok.
        zamknij(i + 1 >= KROKI_PRZEWODNIKA.length ? { krok: i, ukonczony: true } : { krok: i + 1 });
        otworz(app);
      } }, `Otwórz: ${APLIKACJE.find((a) => a.id === app)?.nazwa || app}`),
      i + 1 < KROKI_PRZEWODNIKA.length
        ? h('button.przycisk.drugi', { onclick: () => { przewodnik.krok = i + 1; zapiszPrzewodnik(); pokazPrzewodnik(true); } }, 'Dalej')
        : h('button.przycisk.drugi', { onclick: () => zamknij({ ukonczony: true }) }, 'Zakończ'),
      i > 0 ? h('button.przycisk.drugi', { onclick: () => { przewodnik.krok = i - 1; zapiszPrzewodnik(); pokazPrzewodnik(true); } }, 'Wstecz') : null,
      h('button.przycisk.drugi', { onclick: () => zamknij({ pominiety: true }) }, 'Pomiń')));
  document.getElementById('pulpit')?.append(el);
}

// Szybkie akcje na pulpicie: podróż w toku, przygotowanie statku, najbliższy bankomat, taksówka.
const szybkieAkcje = h('div.szybkie-akcje');
let licznikAkcji = null;
async function rysujSzybkieAkcje() {
  clearInterval(licznikAkcji);
  let d;
  try { d = await api('nawigacja'); } catch { return wyczysc(szybkieAkcje); }
  const roznica = d.teraz - terazS();
  const teraz = () => terazS() + roznica;
  const przyciski = [];
  const akcja = (tekst, fn, dodatek = null) => przyciski.push(h('button.szybka', { onclick: fn }, tekst, dodatek));
  const zostalo = (koniec) => { const el = h('b', { 'data-szybki': koniec }, ' ' + odliczanie(koniec - teraz())); return el; };
  if (d.podroz) {
    akcja(`W drodze → ${d.podroz.cel_nazwa}`, () => otworz('nawigacja'), zostalo(d.podroz.koniec));
  } else if (d.poklad?.w_locie) {
    const p = d.poklad;
    if (p.scena === 'start' && p.od_zmiany_ms < p.wznoszenie_ms) akcja('Wznoszenie · orbita za', () => otworz('nawigacja'), zostalo(teraz() + (p.wznoszenie_ms - p.od_zmiany_ms) / 1000));
    else if (['wejscie', 'nadswietlna'].includes(p.scena) || p.cel) akcja(`${p.nazwa}: lot w nadprzestrzeni`, () => otworz('nawigacja'));
    else akcja(`${p.nazwa} na orbicie · skok lub lądowanie`, () => otworz('nawigacja'));
  } else if (d.gdzie) {
    for (const s of d.statki.slice(0, 2)) {
      const pr = s.przygotowanie;
      if (pr && pr.gotowy > teraz()) akcja(`${s.nazwa}: obsługa naziemna`, () => otworz('nawigacja'), zostalo(pr.gotowy));
      else if (pr && s.na_miejscu) akcja(`Wejdź na pokład: ${s.nazwa}`, () => otworz('nawigacja'));
      else if (pr) akcja(`${s.nazwa} gotowy · jedź do hangaru`, () => otworz('nawigacja', { trasa: s.hangar.klucz, nazwa: s.hangar.nazwa }));
      else akcja(`Przygotuj ${s.nazwa} do lotu`, () => otworz('nawigacja'));
    }
    const bankomat = d.miejsca.find((m) => m.typ === 'bankomat');
    if (d.bankomat) akcja('Bankomat obok', () => otworz('nawigacja'));
    else if (bankomat && bankomat.km <= 5) akcja(`Bankomat · ${bankomat.km} km`, () => otworz('nawigacja', { trasa: bankomat.klucz, nazwa: bankomat.nazwa }));
    if (d.planeta?.urbanizacja && d.planeta.urbanizacja !== 'brak') akcja('Taksówka', () => otworz('nawigacja'));
  }
  wyczysc(szybkieAkcje).append(...przyciski);
  licznikAkcji = setInterval(() => {
    let koniec = false;
    szybkieAkcje.querySelectorAll('[data-szybki]').forEach((el) => {
      const z = Number(el.dataset.szybki) - teraz();
      el.textContent = ' ' + odliczanie(z);
      if (z <= 0) koniec = true;
    });
    if (koniec) rysujSzybkieAkcje();
  }, 1000);
}

// Ikony pulpitu: gracz zdejmuje i dodaje aplikacje (zapis w ustawieniach konta, kopia na urządzeniu).
const POZA_PULPITEM = ['ustawienia']; // ikonka w narożniku doku, nie kafelek na pulpicie
let ukryte = null;           // id zdjętych aplikacji
let dolne = [];              // aplikacje przypięte przy dolnej krawędzi pulpitu
let ukryteKafelki = [];       // liczniki pulpitu zdjęte przez użytkownika
let edycjaPulpitu = false;
function kluczPulpitu() { return 'pulpit.' + (stan.uzytkownik?.login || stan.uzytkownik?.postac || ''); }
const NAZWY_KAFELKOW_PULPITU = {
  odliczanie: 'Odliczanie do wyjścia',
  status: 'Paliwo · reaktor · osłony · kadłub',
  aparat: 'Zdjęcie słońca',
  'naprawa-okret': 'Prognoza naprawy okrętu',
  ...Object.fromEntries(KAFLE_LOTU.map((k) => [k.id, k.nazwa.split(/[:(]/)[0].trim()])),
};
async function wczytajPulpit() {
  ukryte = pamiec.czytaj(kluczPulpitu(), []);
  dolne = pamiec.czytaj(kluczPulpitu() + '.dolne', []);
  ukryteKafelki = pamiec.czytaj(kluczPulpitu() + '.ukryte-kafelki', []);
  try {
    const d = await api('ustawienie', undefined, { klucz: 'pulpit' });
    if (Array.isArray(d.wartosc?.ukryte)) { ukryte = d.wartosc.ukryte; pamiec.zapisz(kluczPulpitu(), ukryte); }
    if (Array.isArray(d.wartosc?.dolne)) dolne = d.wartosc.dolne;
    if (Array.isArray(d.wartosc?.ukryte_kafelki)) ukryteKafelki = d.wartosc.ukryte_kafelki;
  } catch { /* zostaje kopia z urządzenia */ }
}
function zapiszPulpit() {
  pamiec.zapisz(kluczPulpitu(), ukryte);
  pamiec.zapisz(kluczPulpitu() + '.dolne', dolne);
  pamiec.zapisz(kluczPulpitu() + '.ukryte-kafelki', ukryteKafelki);
  api('ustawienie_zapisz', { klucz: 'pulpit', wartosc: { ukryte, dolne, ukryte_kafelki: ukryteKafelki } }).catch(() => {});
}
// Aplikacja z warunkiem dostępu (np. Symulacje — tylko upoważnieni) pokazuje się dopiero, gdy dostep(stan) zwróci true.
function dostepna(a) { return !a.dostep || a.dostep(stan); }
function rysujIkony(siatka) {
  const dozwoloneGosci = ['mapa', 'holonet', 'gielda', 'kalendarz'];
  const aplikacjePulpitu = stan.gosc ? APLIKACJE.filter((a) => dozwoloneGosci.includes(a.id)) : APLIKACJE;
  const widoczne = aplikacjePulpitu.filter((a) => (stan.gosc || !ukryte?.includes(a.id)) && !POZA_PULPITEM.includes(a.id) && dostepna(a));
  const zdjete = APLIKACJE.filter((a) => ukryte?.includes(a.id) && !POZA_PULPITEM.includes(a.id) && dostepna(a));
  const dolneWidoczne = widoczne.filter((a) => dolne.includes(a.id));
  const zwykleWidoczne = widoczne.filter((a) => !dolne.includes(a.id));
  siatka.classList.toggle('edycja', edycjaPulpitu);
  siatka.querySelectorAll('.ikona-app, .kafel-dodaj').forEach((e) => e.remove());
  if (!siatka.querySelector('.ikony-dolne')) siatka.append(h('div.ikony-dolne'));
  const dockDolny = siatka.querySelector('.ikony-dolne'), kafle = siatka.querySelector('.siatka-kafle');
  const utworzIkone = (a) => h(`button.ikona-aplikacji.ikona-app${dolne.includes(a.id) ? '.na-dole' : ''}`, { onclick: () => (edycjaPulpitu ? null : otworz(a.id)) },
    ikona(a.ikona), h('span', a.nazwa),
    edycjaPulpitu ? h('span.ikona-usun', { title: 'Zdejmij z pulpitu', onclick: (e) => {
      e.stopPropagation(); ukryte = [...(ukryte || []), a.id]; zapiszPulpit(); rysujIkony(siatka);
    } }, '×') : null,
    edycjaPulpitu ? h('span.przypnij-dol', { title: dolne.includes(a.id) ? 'Przenieś wyżej' : 'Przenieś na dół', onclick: (e) => {
      e.stopPropagation();
      dolne = dolne.includes(a.id) ? dolne.filter((id) => id !== a.id) : [...dolne, a.id];
      zapiszPulpit(); rysujIkony(siatka);
    } }, dolne.includes(a.id) ? '↑' : '↓') : null);
  kafle.prepend(...zwykleWidoczne.map(utworzIkone));
  // Portal publiczny: „Zaloguj się” jako pierwsza ikona od lewej.
  if (stan.gosc) kafle.prepend(h('button.ikona-aplikacji.ikona-app.ikona-logowania', { onclick: () => ekranBlokady() }, ikona(IKONA_LOGOWANIA), h('span', 'Zaloguj się')));
  if (dolneWidoczne.length) dockDolny.append(...dolneWidoczne.map(utworzIkone));
  const zdjeteKafelki = ukryteKafelki.map((id) => [id, NAZWY_KAFELKOW_PULPITU[id] || (id.startsWith('naprawa-') ? `Naprawa · ${id.slice(8)}` : id)]);
  if (edycjaPulpitu && (zdjete.length || zdjeteKafelki.length)) {
    const lista = h('div.dodaj-lista', { hidden: true },
      zdjete.map((a) => h('button.przycisk.maly.drugi', { onclick: () => {
        ukryte = ukryte.filter((x) => x !== a.id); zapiszPulpit(); rysujIkony(siatka);
      } }, ikona(a.ikona), a.nazwa)),
      zdjeteKafelki.map(([id, nazwa]) => h('button.przycisk.maly.drugi', { onclick: () => {
        ukryteKafelki = ukryteKafelki.filter((x) => x !== id); zapiszPulpit(); rysujIkony(siatka); rysujLiczniki();
      } }, '＋', nazwa)));
    kafle.append(h('div.ikona-aplikacji.kafel-dodaj',
      h('button.dodaj-plus', { onclick: () => { lista.hidden = !lista.hidden; } }, h('b', '+'), h('span', 'Dodaj')), lista));
  }
  rozmiescKafelkiPulpitu(siatka);
}

function rozmiescKafelkiPulpitu(siatka = document.querySelector('.siatka-aplikacji')) {
  if (!siatka) return;
  const dockDolny = siatka.querySelector('.ikony-dolne');
  if (!dockDolny) return;
  for (const kafel of siatka.querySelectorAll('[data-pulpit-kafel]')) {
    const id = kafel.dataset.pulpitKafel;
    (dolne.includes(id) ? dockDolny : siatka.querySelector('.siatka-kafle')).append(kafel);
    kafel.querySelector(':scope > .przypnij-dol')?.remove();
    kafel.querySelector(':scope > .ukryj-kafel')?.remove();
    if (ukryteKafelki.includes(id)) { kafel.hidden = true; continue; }
    if (!edycjaPulpitu || kafel.hidden) continue;
    kafel.append(h('span.ukryj-kafel', {
      title: 'Usuń kafelek z pulpitu',
      onclick: (e) => {
        e.stopPropagation();
        ukryteKafelki = [...ukryteKafelki, id];
        zapiszPulpit();
        rozmiescKafelkiPulpitu(siatka);
      },
    }, '×'), h('span.przypnij-dol', {
      title: dolne.includes(id) ? 'Przenieś wyżej' : 'Przenieś na dół',
      onclick: (e) => {
        e.stopPropagation();
        dolne = dolne.includes(id) ? dolne.filter((x) => x !== id) : [...dolne, id];
        zapiszPulpit();
        rozmiescKafelkiPulpitu(siatka);
      },
    }, dolne.includes(id) ? '↑' : '↓'));
  }
  dockDolny.hidden = ![...dockDolny.children].some((e) => !e.hidden);
}

// 4. Pulpit z ikonami aplikacji.
function ekranPulpitu() {
  zamknijAplikacje();
  pokazPowloke(true);
  pokazPrzyciskiPulpitu(true);
  przyciskDostosuj.hidden = false;
  przyciskUstawien.hidden = false;
  przyciskPrzewodnika.hidden = false;
  tlo(true);
  sprawdzScene();
  tytulPaska.textContent = '';
  const u = stan.uzytkownik;
  stan.gosc = false;
  edycjaPulpitu = false;
  rysujPrzyciskDostosuj();
  przyciskPrzewodnika.hidden = u.rola === 'mg';
  let siatka;
  widok(
    h('div.pulpit-glowa.pulpit-gracza',
      h('div',
        h('div.pulpit-zegar', { 'data-zegar': '' }, godzina()),
        h('div.pulpit-data', { 'data-data': '' }, dataGST()),
        h('div.pulpit-data.swiat-znacznik', { 'data-swiat': '' }, opisSwiata()),
        h('div.pulpit-miejsce', { 'data-miejsce': '' }, opisMiejsca())),
      h('div.pulpit-ktos',
        h('div', h('b', u.postac)),
        h('div', [u.frakcja, u.oddzial].filter(Boolean).join(' · ')),
        u.ranga ? h('div', u.ranga) : null)),
    szybkieAkcje,
    // Liczniki pokładowe i aparat to kafelki w tej samej siatce co aplikacje (nie nachodzą na ikony).
    siatka = h('div.siatka-aplikacji', h('div.siatka-kafle',
      h('div.ikona-aplikacji.kafel-odliczanie', { 'data-odliczanie': '', 'data-pulpit-kafel': 'odliczanie', hidden: !liczniki?.odliczanie }),
      h('div.kafle-napraw', { 'data-naprawy': '' }),
      h('div.ikona-aplikacji.kafel-liczniki', { 'data-liczniki': '', 'data-pulpit-kafel': 'status', hidden: !liczniki }),
      ...kafleLotu(),
      h('button.ikona-aplikacji.kafel-aparat', { 'data-aparat': '', 'data-pulpit-kafel': 'aparat', hidden: true, onclick: zrobZdjecie, title: 'Zdjęcie słońca' }, ikona(IKONA_APARATU), h('span', 'Zdjęcie')),
      h('button.ikona-aplikacji.kafel-kartridz', { 'data-kartridz': '', 'data-pulpit-kafel': 'kartridz', hidden: true, onclick: () => instalujKartridz(siatka), title: 'Nowy kartridż: moduł nasłuchu' }, ikona(IKONA_KARTRIDZA), h('span', 'Kartridż')))),
  );
  if (przewodnik) pokazPrzewodnik();
  else wczytajPrzewodnik().then(() => { if (document.querySelector('.siatka-aplikacji')) pokazPrzewodnik(); });
  const pierwszy = ukryte === null;
  rysujIkony(siatka);
  rysujKafleLotu();
  if (pierwszy) wczytajPulpit().then(() => siatka.isConnected && rysujIkony(siatka));
  // Detektyw (sledztwo_detektywi): ikona „Droid śledczy”. Brak modułu albo błąd = brak ikony.
  api('sledztwo_moje').then((d) => {
    const jest = !!d?.detektyw;
    if (jest !== !!stan.detektyw) { stan.detektyw = jest; if (siatka.isConnected) rysujIkony(siatka); }
  }).catch(() => {});
  // Kartridż nasłuchu (artefakt, api/nasluch.php): przyznany, ale nie zainstalowany — kafelek do instalacji;
  // po instalacji na pulpicie jest aplikacja Nasłuch. Tylko gra właściwa (w instancji serwer nie zna tej akcji).
  if (!zegarSwiata().instancja) api('nasluch_dostep').then((d) => {
    stan.nasluch = d;
    const kafel = siatka.querySelector('[data-kartridz]');
    if (kafel) kafel.hidden = !(d?.przyznano && !d.zainstalowano);
    if (d?.zainstalowano && siatka.isConnected) rysujIkony(siatka);
  }).catch(() => {});
  // Zaplecze (api/zaplecze.php): tylko właściciel i MG.
  if (!zegarSwiata().instancja) api('zaplecze_stan').then((d) => {
    const jest = !!d?.zaplecze;
    if (jest !== !!stan.zaplecze) { stan.zaplecze = jest; if (siatka.isConnected) rysujIkony(siatka); }
  }).catch(() => {});
  // Konsola „Desant”: tylko na okręcie z hangarem Sentineli (api/desant.php). Brak okrętu albo migracji = brak ikony.
  if (!zegarSwiata().instancja) api('desant_stan').then((d) => {
    const zmiana = !!d?.okrety?.length !== !!stan.desant?.okrety?.length;
    stan.desant = { okrety: d?.okrety || [] };
    if (zmiana && siatka.isConnected) rysujIkony(siatka);
  }).catch(() => {});
  // Konsola „Lądowanie”: na pokładzie prywatnego statku, który może lądować (api/ladowanie.php). Okręty z Sentinelami mają Desant.
  if (!zegarSwiata().instancja) api('ladowanie_stan').then((d) => {
    const jest = !!d?.statek, nazwa = d?.miejsce || 'Lądowanie';     // „Księżyc · Nar Shaddaa”: od ciała, przy którym jest statek
    if (jest !== !!stan.ladowanie || nazwa !== ladowanie.nazwa) { stan.ladowanie = jest; ladowanie.nazwa = nazwa; if (siatka.isConnected) rysujIkony(siatka); }
  }).catch(() => {});
  // Konsola „Kokpit”: na pokładzie Kom'rka (api/kokpit.php); sam panel działa w kokpicie statku.
  if (!zegarSwiata().instancja) api('kokpit_stan').then((d) => {
    const jest = !!d?.statek;
    if (jest !== !!stan.kokpit) { stan.kokpit = jest; if (siatka.isConnected) rysujIkony(siatka); }
  }).catch(() => {});
  // Aplikacja „Wyprawa”: gdy jakaś wyprawa trwa, a u MG zawsze (api/wyprawy.php).
  if (!zegarSwiata().instancja) api('wyprawy').then((d) => {
    const jest = !!(d?.mg || d?.brak_bazy || d?.wyprawy?.length);
    if (jest !== !!stan.wyprawy) { stan.wyprawy = jest; if (siatka.isConnected) rysujIkony(siatka); }
  }).catch(() => {});
  // Kreator postaci: konto bez karty EotE (nowy gracz) albo karta, którą MG oddał do kreatora (api/kreator.php).
  const nowyGracz = stan.nowyGracz; stan.nowyGracz = false;
  if (u.rola === 'mg') stan.kreator = stan.garderoba = false;
  else api('kreator_stan').then((d) => {
    const jest = !!d?.moze;
    if (jest !== !!stan.kreator) { stan.kreator = jest; if (siatka.isConnected) { rysujIkony(siatka); if (document.querySelector('.przewodnik')) pokazPrzewodnik(true); } }
    // Garderoba: gracz ze strojem premium i zatwierdzoną kartą sam zmienia wygląd.
    if (!!d?.garderoba !== !!stan.garderoba) { stan.garderoba = !!d?.garderoba; if (siatka.isConnected) rysujIkony(siatka); }
    if (jest && nowyGracz && siatka.isConnected) otworz('kreator');
  }).catch(() => {});
  api('bitwa_dostep').then((d) => {
    const jest = !!d?.upowazniony;
    const poprzednioSymulacje = stan.symulacje;
    const mostki = d?.mostki || [];
    const zmienilySieMostki = JSON.stringify(mostki) !== JSON.stringify(stan.mostki);
    stan.symulacje = jest;
    stan.mostki = mostki;
    // Starcia: nowe (czas stoi, trzeba ustalić termin) otwierają aplikację Starcia raz — to powiadomienie dla obu stron.
    const starciaNowe = (d?.starcia || []).filter((s) => s.status === 'negocjacja');
    const zmienilySieStarcia = JSON.stringify((d?.starcia || []).map((s) => [s.id, s.status])) !== JSON.stringify((stan.starcia || []).map((s) => [s.id, s.status]));
    stan.starcia = d?.starcia || [];
    if (zmienilySieStarcia && siatka.isConnected) rysujIkony(siatka);
    const widziane = pamiec.czytaj('starcia_widziane', []);
    const nieznane = starciaNowe.filter((s) => !widziane.includes(s.id));
    if (nieznane.length && siatka.isConnected && !d?.stanowisko) {
      pamiec.zapisz('starcia_widziane', [...widziane, ...nieznane.map((s) => s.id)].slice(-50));
      otworz('starcia');
      return;
    }
    stan.stanowisko = d?.stanowisko || mostki.find((x) => !x.pelny) || null;
    if (siatka.isConnected && (zmienilySieMostki || jest !== poprzednioSymulacje)) rysujIkony(siatka);
    // Przydzielone stanowisko wyświetla się pełnoekranowo, bez zegara, doku ani ikon aplikacji.
    document.documentElement.classList.toggle('tryb-stanowiska', !!stan.stanowisko);
    const pominAuto = stan.pominAutoStanowisko;
    stan.pominAutoStanowisko = false;
    if (!pominAuto && d?.stanowisko && siatka.isConnected) otworz('symulacje', { bitwa: d.stanowisko.bitwa_id, stanowisko: true });
    else if (!pominAuto && stan.stanowisko && siatka.isConnected) otworz('mostek', { okret: stan.stanowisko.obiekt_id, stanowisko: stan.stanowisko.pulpity[0] });
  }).catch(() => {});
  odswiezZegar();
  rysujSzybkieAkcje();
  rysujLiczniki();
}

// ================================================================
// Menedżer aplikacji
// ================================================================

function zamknijAplikacje() {
  html.classList.remove('portal');
  clearInterval(licznikAkcji);
  pokazGwiazde(null);
  if (stan.aplikacja) {
    try { stan.aplikacja.sprzataj?.(); } catch { /* aplikacja i tak znika */ }
    stan.aplikacja = null;
  }
  ustawDokAplikacji(null);
  przyciskPelnegoApp.hidden = true;
  ustawPelnyApp(false);
}

function otworz(id, parametr = null) {
  const def = APLIKACJE.find((a) => a.id === id);
  const kioskSimulacji = id === 'symulacje' && !!parametr?.stanowisko;
  const dozwoloneGosci = ['mapa', 'holonet', 'gielda', 'kalendarz'];
  if (!def || (!stan.uzytkownik && !(stan.gosc && dozwoloneGosci.includes(id))) || (!dostepna(def) && !kioskSimulacji)) return;
  zamknijAplikacje();
  pokazPrzyciskiPulpitu(false);
  tlo(false);
  tytulPaska.textContent = def.nazwa;
  const w = widok();
  const kontekst = {
    uzytkownik: stan.uzytkownik,
    gosc: stan.gosc,
    parametr,
    alfabet,
    get mostki() { return stan.mostki; },
    get ladowanie() { return !!stan.ladowanie; },
    otworzApp: (app, param) => otworz(app, param),
    get kreator() { return !!stan.kreator; },
    get garderoba() { return !!stan.garderoba; },
    // Postać zatwierdzona w kreatorze: konto mogło dostać nowe imię, a kreator znika z pulpitu.
    postacGotowa: async () => {
      stan.kreator = false;
      try { stan.uzytkownik = (await api('stan')).uzytkownik || stan.uzytkownik; } catch { /* nowe imię przyjdzie po odświeżeniu */ }
      otworz('karta');
    },
    zablokuj: () => wyloguj(),
    zaloguj: () => ekranBlokady(),
    pulpit: () => stan.gosc ? ekranPubliczny() : ekranPulpitu(),
    jasnosc: (v) => (v === undefined ? pamiec.czytaj('jasnosc', 100) : ustawJasnosc(v)),
    ustawWstecz: (fn) => { if (stan.aplikacja) stan.aplikacja.wstecz = fn; },
    // Małe ikonki aplikacji w doku: [{ ikona (ścieżki SVG 48×48), tytul, akcja }]; null — usuwa.
    dok: (przyciski) => ustawDokAplikacji(przyciski),
  };
  stan.aplikacja = { def, sprzataj: null, wstecz: null };
  // Ekran ładowania: hologram znaku stronnictwa, dopóki aplikacja pobiera dane (zapytania z pierwszej chwili).
  const zaslona = ladowaniePelne(stan.uzytkownik?.frakcja || null);
  pulpit.append(zaslona);
  let ruszylo = false, koniec = false;
  const zdejmij = () => {
    if (koniec) return;
    koniec = true; odpnij(); clearTimeout(bezZapytan); clearTimeout(najdluzej);
    zaslona.classList.add('znika');
    setTimeout(() => zaslona.remove(), 350);
  };
  const odpnij = nasluchujApi((n) => { if (n > 0) ruszylo = true; else if (ruszylo) setTimeout(() => { if (!koniec) zdejmij(); }, 120); });
  const bezZapytan = setTimeout(() => { if (!ruszylo) zdejmij(); }, 400);
  const najdluzej = setTimeout(zdejmij, 15000);
  const wynik = def.uruchom(w, kontekst);
  przyciskPelnegoApp.hidden = !APLIKACJE_PELNOEKRANOWE.includes(id);
  const sprzataj = typeof wynik === 'function' ? wynik : null;
  stan.aplikacja.sprzataj = () => { zdejmij(); sprzataj?.(); };
}

async function wyloguj() {
  try { await api('wyloguj', {}); } catch { /* i tak wracamy do portalu */ }
  stan.uzytkownik = null;
  rysujDokTempo(null);
  stan.gosc = true;
  zaklocenia();
  ekranPubliczny();
}

document.getElementById('dok-dom').addEventListener('click', () => stan.uzytkownik ? ekranPulpitu() : stan.gosc && ekranPubliczny());
document.getElementById('dok-blokada').addEventListener('click', () => wyloguj());
document.getElementById('dok-wstecz').addEventListener('click', () => {
  if (!stan.uzytkownik) { if (stan.gosc) ekranPubliczny(); return; }
  if (['mostek', 'symulacje'].includes(stan.aplikacja?.def?.id)) stan.pominAutoStanowisko = true;
  if (stan.aplikacja?.wstecz && stan.aplikacja.wstecz()) return;
  ekranPulpitu();
});

// Tryb stanowiska i mapa na telefonie chowają pasek i dok; znaczek w rogu pokazuje je (Wstecz, Pulpit, Blokada) i chowa
// ponownie. Ikona i opis znaczka idą za klasą html.stanowisko-paski (zdejmuje ją też zamknięcie mapy).
const IKONA_POKAZ_PASKI = '<path d="M18 8v10H8M40 18H30V8M30 40V30h10M8 30h10v10"/>';
const IKONA_UKRYJ_PASKI = '<path d="M8 18V8h10M30 8h10v10M40 30v10H30M18 40H8V30"/>';
const znaczekPaskow = document.getElementById('stanowisko-paski');
function rysujZnaczekPaskow() {
  const pokazane = html.classList.contains('stanowisko-paski');
  znaczekPaskow.querySelector('svg').innerHTML = pokazane ? IKONA_UKRYJ_PASKI : IKONA_POKAZ_PASKI;
  znaczekPaskow.title = pokazane ? 'Schowaj pasek i dok' : 'Pokaż pasek i dok';
  znaczekPaskow.setAttribute('aria-label', znaczekPaskow.title);
}
znaczekPaskow.addEventListener('click', () => { html.classList.toggle('stanowisko-paski'); rysujZnaczekPaskow(); });
new MutationObserver(rysujZnaczekPaskow).observe(html, { attributes: true, attributeFilter: ['class'] });

window.addEventListener('datapad:sesja-wygasla', () => {
  if (stan.uzytkownik) ekranBlokady('Sesja wygasła. Odblokuj urządzenie ponownie.');
});

// Jasność ekranu (zapamiętana na urządzeniu).
function ustawJasnosc(v) {
  pamiec.zapisz('jasnosc', v);
  document.getElementById('jasnosc').style.opacity = String((100 - v) / 100 * 0.8);
}
ustawJasnosc(pamiec.czytaj('jasnosc', 100));

// Tryb offline dla tabletów (pliki systemu w pamięci urządzenia).
// Nowa wersja (podbite WERSJA w sw.js) przejmuje stronę po cichu, bez przeładowania: sw.js i tak bierze pliki najpierw
// z sieci, więc strona ma już nowe. Przeładowanie w tym miejscu puszczało ekran rozruchu drugi raz po każdej aktualizacji.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update?.()).catch(() => {});
}

bateria();
odswiezZegar();
rozruch();
