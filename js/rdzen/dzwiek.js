// Poza nadprzestrzenią gra tło mostka; dźwięki hiper są uruchamiane wyłącznie przez sceny skoku.
// Przeglądarka pozwala grać dopiero po dotknięciu ekranu — wtedy dźwięk rusza. Po uśpieniu tabletu albo przełączeniu
// karty przeglądarka wstrzymuje dźwięk; budzi go każde kolejne dotknięcie i powrót do karty.
// Pliki leżą w sound/ i nie są w pamięci tabletu (service worker ich nie obsługuje).

import { pamiec } from './narzedzia.js';

// Pętla nadprzestrzeni to 20-minutowe nagranie (20 MB): gra strumieniowo z elementu audio. Rozpakowane do pamięci
// zajmowało 461 MB — tablet tego nie wytrzymywał i po dźwięku wejścia w nadprzestrzeń zapadała cisza.
const PLIK_PETLI = 'sound/hiper.mp3';
const GLOSNOSC_PETLI = 1;
const SWIEZY_SKOK_MS = 12000;
const GLOSNOSC_TLA = 0.7;
// Wyjście wspólnego toru. Reaktory, osłony i pętla nadprzestrzeni to prawie sam bas (poniżej 250 Hz), którego głośnik
// tabletu nie odtwarza — były więc ciche mimo pełnego poziomu. `slyszalnosc` dokłada do basu jego wyższe składowe
// (250–1800 Hz), które mały głośnik zagra. Kompresor wyrównuje tło, ogranicznik pilnuje przesteru.
export const USTAWIENIA_WYJSCIA = {
  prog: -28, stosunek: 5, // kompresor tła
  bas: 0.9,               // udział oryginalnego brzmienia
  slyszalnosc: 1.6,       // udział składowych dla małych głośników (0 = wyłączone)
  nasycenie: 10,          // im więcej, tym gęstsze składowe
  efekty: 2.2,            // wystrzały i trafienia względem tła
};
// Stary nagrany szum mostka (sound/mostek_isd.mp3) wyłączony: reaktory grają na żywo (js/rdzen/dzwiek_pokladu.js).
// Żeby go przywrócić, wpisz tu 'sound/mostek_isd.mp3'.
const PLIK_TLA = null;

let ctx = null, glowny = null, wejscieTla = null, wejscieEfektow = null, nagraniaPodlaczone = false;
let tryb = null;           // 'skok' | 'wyjscie' | 'tlo' | 'cisza'
let pokolenie = 0;         // unieważnia spóźnione wywołania po zmianie trybu
let odblokowane = false, oczekujace = null;
// Ostatnio przyjęta scena (czas zmiany, ms): scena starsza od niej to spóźniona albo „cofnięta” odpowiedź
// serwera — ignorujemy ją, żeby skok nie przerywał się na chwilę.
let zmienionoSceny = 0;
let ostatniaScena = null;
let ostatniEfektPrzejscia = pamiec.czytaj('ostatni_efekt_przejscia', '');
let wyciszone = pamiec.czytaj('wyciszone', false);
const efekt = new Audio();
efekt.preload = 'none';
efekt.muted = wyciszone;
let pokolenieEfektu = 0;
const sluchacze = new Set();

const petla = new Audio();
petla.loop = true;
petla.preload = 'none';
petla.muted = wyciszone;

const tlo = new Audio();
tlo.loop = true;
tlo.preload = 'none';
tlo.volume = GLOSNOSC_TLA;
tlo.muted = wyciszone;
let zegarTla = null, startTla = null;

function kontekst() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    glowny = ctx.createGain();
    glowny.gain.value = wyciszone ? 0 : 1;
    glowny.connect(ctx.destination);
    ({ tlo: wejscieTla, efekty: wejscieEfektow } = torWyjsciowy(ctx, glowny));
    // System potrafi sam wstrzymać dźwięk (rozmowa, zmiana głośnika) — od razu próbujemy wznowić.
    ctx.onstatechange = () => { if (odblokowane && !document.hidden && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {}); };
  }
  return ctx;
}

// Łańcuch wyjściowy: `tlo` (przez kompresor) i `efekty` (krótkie, głośne — z pominięciem kompresora tła).
export function torWyjsciowy(c, cel, u = USTAWIENIA_WYJSCIA) {
  const filtr = (type, frequency) => new BiquadFilterNode(c, { type, frequency, Q: -3 });
  const tloWe = new GainNode(c, { gain: 1 }), efektyWe = new GainNode(c, { gain: u.efekty }), suma = new GainNode(c, { gain: 1 });
  const kompresor = new DynamicsCompressorNode(c, { threshold: u.prog, knee: 12, ratio: u.stosunek, attack: 0.006, release: 0.3 });
  const ogranicznik = new DynamicsCompressorNode(c, { threshold: -3, knee: 0, ratio: 20, attack: 0.001, release: 0.1 });
  // Niesymetryczne nasycenie: daje parzyste i nieparzyste składowe, więc ucho słyszy ten sam niski ton.
  const krzywa = new Float32Array(2049);
  for (let i = 0; i < krzywa.length; i++) {
    const x = ((i / (krzywa.length - 1)) * 2 - 1) * u.nasycenie;
    krzywa[i] = x >= 0 ? Math.tanh(x) : 0.45 * Math.tanh(x / 0.45);
  }
  const dol = filtr('lowpass', 220), podstawa = filtr('highpass', 35);
  tloWe.connect(kompresor);
  kompresor.connect(podstawa);
  kompresor.connect(dol);
  podstawa.connect(new GainNode(c, { gain: u.bas })).connect(suma);
  dol.connect(new WaveShaperNode(c, { curve: krzywa, oversample: '2x' })).connect(filtr('highpass', 230)).connect(filtr('highpass', 230))
    .connect(filtr('lowpass', 1800)).connect(new GainNode(c, { gain: u.slyszalnosc })).connect(suma);
  efektyWe.connect(suma);
  efektyWe.connect(dol); // huk wystrzału też ma być słyszalny na małym głośniku
  suma.connect(ogranicznik).connect(new GainNode(c, { gain: 0.85 })).connect(cel); // zapas na krótkie szczyty
  return { tlo: tloWe, efekty: efektyWe };
}

// Nagrania nadprzestrzeni też idą przez wspólny tor (pętla ma 95% energii w basie).
function podlaczNagrania() {
  if (nagraniaPodlaczone || !kontekst()) return;
  nagraniaPodlaczone = true;
  for (const el of [petla, efekt]) { try { ctx.createMediaElementSource(el).connect(wejscieTla); } catch { /* zagra wprost */ } }
}

// Wspólny tor audio dla modułów efektów: efekty dziedziczą wyciszenie główne aplikacji.
export function pobierzTorAudio() {
  const audio = kontekst();
  return audio && { ctx: audio, wyjscie: wejscieTla, efekty: wejscieEfektow };
}

// Płynna zmiana głośności elementu audio (na iOS głośność elementu jest stała — wtedy po prostu gra albo stoi).
const zegaryGlosnosci = new Map();
function plynnie(el, cel, czas, poKoncu) {
  clearInterval(zegaryGlosnosci.get(el));
  const od = el.volume, krok = 50, ile = Math.max(1, Math.round((czas * 1000) / krok));
  let i = 0;
  zegaryGlosnosci.set(el, setInterval(() => {
    i += 1;
    el.volume = Math.max(0, Math.min(1, od + ((cel - od) * i) / ile));
    if (i >= ile) { clearInterval(zegaryGlosnosci.get(el)); zegaryGlosnosci.delete(el); poKoncu?.(); }
  }, krok));
}

function petlaStart() {
  podlaczNagrania();
  if (!petla.src || !petla.src.endsWith(PLIK_PETLI)) petla.src = PLIK_PETLI;
  petla.volume = 0;
  petla.play().then(() => plynnie(petla, GLOSNOSC_PETLI, 1)).catch(() => { /* bez gestu — ruszy przy dotknięciu */ });
}

function zatrzymajSkok() {
  if (petla.paused) return;
  plynnie(petla, 0, 0.4, () => { if (tryb !== 'skok') petla.pause(); });
}

// Tło: płynne pogłośnienie / wyciszenie elementu audio.
function zmienGlosnosc(cel, czas, poKoncu) {
  clearInterval(zegarTla);
  const od = tlo.volume, krok = 50, ile = Math.max(1, Math.round((czas * 1000) / krok));
  let i = 0;
  zegarTla = setInterval(() => {
    i += 1;
    tlo.volume = Math.max(0, Math.min(1, od + ((cel - od) * i) / ile));
    if (i >= ile) { clearInterval(zegarTla); zegarTla = null; poKoncu?.(); }
  }, krok);
}

function tloStart(opoznienie = 0) {
  clearTimeout(startTla);
  if (!PLIK_TLA) return;
  const start = () => {
    if (!tlo.src) tlo.src = PLIK_TLA;
    tlo.volume = 0;
    tlo.play().then(() => zmienGlosnosc(GLOSNOSC_TLA, 1.5)).catch(() => {});
  };
  // Bez opóźnienia — od razu (w obsłudze dotknięcia, czego wymaga iOS).
  if (opoznienie > 0) startTla = setTimeout(start, opoznienie * 1000); else start();
}

// Odtwarzanie pliku przejścia jest jawnie związane ze sceną wejścia/wyjścia,
// nigdy z końcem ani ponownym startem pliku mostka.
function zagrajEfekt(plik, poKoncu) {
  podlaczNagrania();
  const id = ++pokolenieEfektu;
  efekt.pause();
  efekt.currentTime = 0;
  efekt.src = `sound/${plik}.mp3`;
  efekt.onended = () => { if (id === pokolenieEfektu) poKoncu?.(); };
  efekt.play().catch(() => { if (id === pokolenieEfektu) poKoncu?.(); });
}

function zatrzymajEfekt() {
  pokolenieEfektu++;
  efekt.onended = null;
  efekt.pause();
  try { efekt.currentTime = 0; } catch { /* strumień jeszcze nie ma metadanych */ }
}

function odtworzPrzejscieRaz(scena, zmieniono, plik, poKoncu) {
  const id = `${scena}:${Number(zmieniono) || 0}`;
  if (id === ostatniEfektPrzejscia) { poKoncu?.(); return; }
  ostatniEfektPrzejscia = id;
  pamiec.zapisz('ostatni_efekt_przejscia', id);
  zagrajEfekt(plik, poKoncu);
}

function tloStopNatychmiast() {
  clearTimeout(startTla);
  clearInterval(zegarTla);
  zegarTla = null;
  tlo.volume = 0;
  tlo.pause();
}

// Jeśli przeglądarka mimo loop zgłosi koniec źródła, wolno jej wznowić wyłącznie ten sam mostek.
tlo.addEventListener('ended', () => {
  if (tryb !== 'tlo') return;
  tlo.currentTime = 0;
  tlo.play().catch(() => {});
});

// Dwa stany dźwięku: hyper podczas skoku oraz tło mostka w każdym innym stanie.
export function ustawDzwiek(scena, odZmiany = Infinity, zmieniono = 0, hiper = false) {
  // Sama nazwa „wyjscie” opisuje też orbitalne podejście i wznoszenie. Dźwięki
  // hiper wolno uruchamiać wyłącznie, gdy API potwierdzi fazę skoku nadświetlnego.
  const fazaHiper = hiper && ['wejscie', 'nadswietlna', 'wyjscie'].includes(scena);
  const nowy = !scena ? 'cisza' : (fazaHiper && scena !== 'wyjscie') ? 'skok' : 'tlo';
  if (nowy !== 'cisza' && zmieniono && zmieniono < zmienionoSceny) return;
  if (nowy === 'cisza') zmienionoSceny = 0;
  else if (zmieniono) {
    if (zmieniono === zmienionoSceny && ostatniaScena && scena !== ostatniaScena) return;
    zmienionoSceny = Math.max(zmienionoSceny, zmieniono);
  }
  if (!odblokowane) { oczekujace = { scena, odZmiany, zmieniono, hiper }; return; }

  // Nie pozwól, by kolejne odpytywanie sceny ucięło jednorazowy dźwięk wyjścia.
  if (tryb === 'wyjscie' && nowy === 'tlo' && scena !== 'wejscie') { ostatniaScena = scena; return; }
  const poprzedniaScena = ostatniaScena;
  ostatniaScena = scena;
  if (nowy === 'cisza') {
    tryb = 'cisza'; ostatniaScena = null; ++pokolenie; zatrzymajSkok(); zatrzymajEfekt(); tloStopNatychmiast(); return;
  }
  if (scena === 'wyjscie' && fazaHiper && poprzedniaScena !== 'wyjscie') {
    tryb = 'wyjscie'; ++pokolenie; zatrzymajSkok(); tloStopNatychmiast();
    odtworzPrzejscieRaz(scena, zmieniono, 'hiper_wyjscie', () => {
      if (tryb !== 'wyjscie') return;
      tryb = 'tlo'; tloStart(0);
    });
    return;
  }
  if (nowy === 'skok') {
    if (tryb === 'skok') return;
    tryb = 'skok'; zatrzymajEfekt(); tloStopNatychmiast();
    const moje = ++pokolenie;
    const startPetli = () => {
      if (moje !== pokolenie || tryb !== 'skok') return;
      petlaStart();
    };
    // Serwer zgłasza „wejscie” tylko przez 3,6 s, a scenę czytamy co 6 s — świeży skok też zaczyna się dźwiękiem wejścia.
    const swiezy = odZmiany >= 0 && odZmiany < SWIEZY_SKOK_MS;
    if (scena === 'wejscie' || swiezy) odtworzPrzejscieRaz('wejscie', zmieniono, 'hiper_wejscie', startPetli);
    else startPetli(); // np. otwarcie aplikacji już w trwającej nadprzestrzeni
    return;
  }
  if (nowy === tryb) return;
  tryb = 'tlo'; ++pokolenie; zatrzymajSkok(); zatrzymajEfekt(); tloStart(0);
}

// Każde dotknięcie budzi dźwięk: pierwsze odblokowuje go w ogóle, kolejne wznawiają kontekst wstrzymany przez
// przeglądarkę (uśpiony tablet, przełączona karta — wtedy wcześniej dźwięki „czasem grały, czasem nie”).
function wznow() {
  if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  if (tryb === 'skok' && petla.paused && petla.src) petla.play().then(() => plynnie(petla, GLOSNOSC_PETLI, 0.5)).catch(() => {});
}
// iPad / iPhone: każde nagranie musi raz ruszyć w chwili dotknięcia, inaczej skok zaczęty później jest niemy.
function odblokujNagrania() {
  if (!/iP(hone|ad|od)/.test(navigator.userAgent) && !(/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) return;
  for (const [el, src] of [[efekt, 'sound/hiper_wyjscie.mp3'], [petla, PLIK_PETLI]]) {
    if (!el.paused) continue;
    el.src = src;
    el.muted = true;
    el.play().then(() => { if (el !== petla || tryb !== 'skok') el.pause(); }).catch(() => {}).finally(() => { el.muted = wyciszone; });
  }
}
function odblokuj() {
  if (!odblokowane) {
    odblokowane = true;
    kontekst();
    podlaczNagrania();
    odblokujNagrania();
    if (oczekujace) { const t = oczekujace; oczekujace = null; ustawDzwiek(t.scena, t.odZmiany, t.zmieniono, t.hiper); }
  }
  wznow();
}
for (const z of ['pointerdown', 'keydown', 'touchend']) document.addEventListener(z, odblokuj, true);
document.addEventListener('visibilitychange', () => { if (!document.hidden && odblokowane) wznow(); });

export function wyciszony() { return wyciszone; }

export function przelaczWyciszenie() {
  wyciszone = !wyciszone;
  pamiec.zapisz('wyciszone', wyciszone);
  if (glowny) glowny.gain.setTargetAtTime(wyciszone ? 0 : 1, ctx.currentTime, 0.05);
  tlo.muted = wyciszone;
  petla.muted = wyciszone;
  efekt.muted = wyciszone;
  sluchacze.forEach((f) => f(wyciszone));
  return wyciszone;
}

export function naZmianeWyciszenia(f) { sluchacze.add(f); }
