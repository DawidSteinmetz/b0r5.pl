// Mouse droid na mostku ISD: o każdej pełnej godzinie (czas gry, terazMs) wjeżdża na mostek i robi mini przegląd —
// kilka losowych odgłosów z sound/MS1…MS12.mp3, przejeżdżając między konsolami, po czym wyjeżdża tymi samymi drzwiami.
// Słychać go tylko na mostku ISD (scena z serwera: okno 'isd' — pomieszczenie z oknami mostka); po zejściu z mostka
// obchód cichnie. Obchód jest planowany na zegarze audio kilka sekund przed pełną godziną, więc startuje co do
// próbki, nawet gdy przeglądarka rzadziej budzi zegary karty w tle; gdy timer i tak się spóźni (do minuty) — droid
// wjeżdża od razu. W szybkiej instancji (godzina świata w kilka sekund) obchód co najwyżej raz na 10 minut.
//
// system.js po każdej scenie: ustawMostekISD(scena?.okno === 'isd').

import { pobierzTorAudio } from './dzwiek.js';
import { terazMs, zegarSwiata } from './narzedzia.js';

const PLIKI = Array.from({ length: 12 }, (_, i) => new URL(`../../sound/MS${i + 1}.mp3`, import.meta.url).href);
const GODZINA_MS = 3600000;

export const USTAWIENIA_DROIDA = {
  glosnosc: 0.55,
  ileMin: 4, ileMax: 7,          // odgłosów w jednym obchodzie (z wjazdem i wyjazdem)
  przerwaMin: 0.5, przerwaMax: 2.2, // s ciszy między odgłosami (droid jedzie do następnej konsoli)
  wyprzedzenie: 3,               // s: tyle przed pełną godziną obchód trafia do kolejki zegara audio
  spoznienie: 60,                // s: tyle po pełnej godzinie droid jeszcze wjeżdża (uśpiona karta, wejście na mostek)
  minOdstep: 600,                // s czasu realnego między obchodami (szybkie instancje)
};

let naMostku = false, bufory = null, wczytywanie = null, zegar = null;
let ostatniaGodzina = null, ostatniStart = 0, runda = null;

function wczytaj(ctx) {
  if (!wczytywanie) {
    wczytywanie = Promise.all(PLIKI.map(async (url) => ctx.decodeAudioData(await (await fetch(url)).arrayBuffer())))
      .then((b) => { bufory = b; return b; })
      .catch((e) => { wczytywanie = null; throw e; });
  }
  return wczytywanie;
}

// Która pełna godzina wypada teraz (z wyprzedzeniem / spóźnieniem) i za ile sekund realnych: { godzina, za } albo null.
export function terminObchodu(t, tempo = 1, pominGodzine = null, u = USTAWIENIA_DROIDA) {
  const tp = Math.max(1e-6, tempo);
  for (const g of [Math.floor(t / GODZINA_MS), Math.ceil(t / GODZINA_MS)]) {
    if (g === pominGodzine) continue;
    const za = (g * GODZINA_MS - t) / tp / 1000; // < 0: godzina już minęła
    // Spóźnienie liczone i w czasie realnym, i w czasie gry — w szybkiej instancji minuta realna to godzina świata.
    const spoznienieGry = (t - g * GODZINA_MS) / 1000;
    if (za <= u.wyprzedzenie && za >= -u.spoznienie && spoznienieGry <= u.spoznienie) return { godzina: g, za };
  }
  return null;
}

function sprawdz() {
  if (!naMostku || runda) return;
  const tor = pobierzTorAudio();
  if (!tor || tor.ctx.state !== 'running') return; // przed pierwszym dotknięciem ekranu dźwięk i tak nie gra
  if (!bufory) { wczytaj(tor.ctx).catch(() => {}); return; }
  const termin = terminObchodu(terazMs(), zegarSwiata().tempo, ostatniaGodzina);
  if (!termin || Date.now() - ostatniStart < USTAWIENIA_DROIDA.minOdstep * 1000) return;
  ostatniaGodzina = termin.godzina;
  ostatniStart = Date.now();
  obchod(tor.ctx, tor.wyjscie, tor.ctx.currentTime + Math.max(0.05, termin.za));
}

export function ustawMostekISD(tak) {
  if (naMostku === !!tak) return;
  naMostku = !!tak;
  if (naMostku) {
    const tor = pobierzTorAudio();
    if (tor) wczytaj(tor.ctx).catch(() => {});
    zegar = setInterval(sprawdz, 500);
    sprawdz();
  } else {
    clearInterval(zegar);
    zegar = null;
    zatrzymaj();
  }
}

const los = (a, b) => a + Math.random() * (b - a);

// Jeden obchód od chwili t0 (czas kontekstu audio). Zwraca czas końca.
export function obchod(ctx, wyjscie, t0 = ctx.currentTime + 0.05, bufs = bufory, u = USTAWIENIA_DROIDA) {
  if (!bufs?.length) return t0;
  zatrzymaj();
  const wyj = new GainNode(ctx, { gain: u.glosnosc });
  wyj.connect(wyjscie);
  const r = { wyj, zrodla: [] };
  runda = r;
  const ile = Math.round(los(u.ileMin, u.ileMax));
  const drzwi = Math.random() < 0.5 ? -1 : 1;     // którą stroną mostka droid wjeżdża (i wyjeżdża)
  let t = t0, pan = drzwi * 0.9, poprzedni = -1;
  for (let i = 0; i < ile; i++) {
    let k;
    do k = Math.floor(Math.random() * bufs.length); while (k === poprzedni && bufs.length > 1);
    poprzedni = k;
    const wjazd = i === 0, wyjazd = i === ile - 1 && ile > 1;
    const tempo = los(0.96, 1.04), dl = bufs[k].duration / tempo;
    const zr = new AudioBufferSourceNode(ctx, { buffer: bufs[k], playbackRate: tempo });
    const filtr = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 12000, Q: 0.5 }); // za drzwiami — przytłumiony
    const pn = new StereoPannerNode(ctx, { pan });
    const g = new GainNode(ctx, { gain: 1 });
    zr.connect(filtr).connect(pn).connect(g).connect(wyj);
    // Ruch po mostku: wjazd od drzwi do środka, przegląd — od konsoli do konsoli, wyjazd z powrotem do drzwi.
    const doPan = wjazd ? drzwi * 0.45 : wyjazd ? drzwi * 0.95 : los(-0.45, 0.45);
    pn.pan.setValueAtTime(pan, t);
    pn.pan.linearRampToValueAtTime(doPan, t + dl);
    if (wjazd) {
      g.gain.setValueAtTime(0.35, t); g.gain.linearRampToValueAtTime(0.85, t + dl);
      filtr.frequency.setValueAtTime(1800, t); filtr.frequency.exponentialRampToValueAtTime(12000, t + dl);
    } else if (wyjazd) {
      g.gain.setValueAtTime(0.85, t); g.gain.linearRampToValueAtTime(0.3, t + dl);
      filtr.frequency.setValueAtTime(12000, t); filtr.frequency.exponentialRampToValueAtTime(1800, t + dl);
    } else {
      g.gain.setValueAtTime(los(0.8, 1), t);
    }
    pan = doPan;
    zr.start(t);
    r.zrodla.push(zr);
    t += dl + (i < ile - 1 ? los(u.przerwaMin, u.przerwaMax) : 0);
  }
  r.zrodla[r.zrodla.length - 1].onended = () => {
    if (runda === r) runda = null;
    try { wyj.disconnect(); } catch { /* już odłączone */ }
  };
  r.koniec = t;
  return t;
}

// Przerywa trwający obchód (zejście z mostka): krótkie wyciszenie zamiast ucięcia.
export function zatrzymaj() {
  const r = runda;
  if (!r) return;
  runda = null;
  const ctx = r.wyj.context, t = ctx.currentTime;
  r.wyj.gain.cancelScheduledValues(t);
  r.wyj.gain.setTargetAtTime(0, t, 0.12);
  for (const z of r.zrodla) { try { z.stop(t + 0.6); } catch { /* już zatrzymane */ } }
  setTimeout(() => { try { r.wyj.disconnect(); } catch { /* już odłączone */ } }, 800);
}

// Dla stron strojenia: wczytanie odgłosów w dowolnym kontekście.
export const wczytajOdglosy = (ctx) => Promise.all(PLIKI.map(async (url) => ctx.decodeAudioData(await (await fetch(url)).arrayBuffer())));
