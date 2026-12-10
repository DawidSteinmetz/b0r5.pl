// Dialekty datapada: Hune (polski, język źródłowy gry) i Basic (angielski).
//
// Teksty w kodzie zostają po polsku. W dialekcie Basic tłumacz pilnuje całego dokumentu (MutationObserver)
// i podmienia teksty oraz atrybuty title / aria-label / placeholder, które są w słowniku. Tłumaczy też napisy
// rysowane na płótnie (fillText / strokeText / measureText) oraz okna alert / confirm / prompt.
// Słownik: js/rdzen/dialekt_basic_kod.js (wygenerowany z napisów kodu: dokładne teksty i szablony z {0}, {1}…)
// js/rdzen/dialekt_basic_dane.js (wygenerowany z napisów z bazy: towary, lokacje, gospodarka, giełda, śledztwa)
// js/rdzen/dialekt_basic_reszta.js (komunikaty serwera z api/*.php, panel MG, podglądy pulpitów, lądowanie na planecie)
// oraz js/rdzen/dialekt_basic.js (ręczne wpisy i wzory regex — mają pierwszeństwo).
// Brak wpisu = tekst zostaje po polsku, więc słownik można uzupełniać stopniowo, bez ruszania aplikacji.
// W kodzie można też tłumaczyć wprost: t('Tekst po polsku').
//
// Wybór dialektu jest w pamięci urządzenia (jak krój pisma); zmiana przeładowuje datapad.
// Słownik Basic ładuje się tylko w dialekcie Basic.

import { pamiec } from './narzedzia.js';

export const DIALEKTY = {
  hune: { nazwa: 'Hune', skrot: 'Hu', jezyk: 'pl', opis: 'dialekt Hune (polski)' },
  basic: { nazwa: 'Basic', skrot: 'Ba', jezyk: 'en', opis: 'Basic (angielski)' },
};

const zapisany = pamiec.czytaj('dialekt', 'hune');
export const dialekt = DIALEKTY[zapisany] ? zapisany : 'hune';

// ---------- słownik ----------

let SLOWNIK = null;      // Map: dokładny tekst → tłumaczenie
let WZORY = [];          // [RegExp, zamiana] — ręczne wzory
const KUBELKI = new Map(); // początek szablonu (3 znaki) albo '$' + koniec → szablony
let OGOLNE = [];         // szablony bez stałego początku i końca

const ucieczka = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const norm = (s) => s.replace(/\s+/g, ' ');

function dodajSzablon(pl, en) {
  const czesci = pl.split(/\{(\d+)\}/); // [tekst, nr, tekst, nr, …, tekst]
  const numery = [];
  let wzor = '^';
  czesci.forEach((c, i) => {
    if (i % 2) { numery.push(+c); wzor += '(.*?)'; } else wzor += ucieczka(c);
  });
  const sz = { re: new RegExp(wzor + '$'), en, numery, waga: pl.replace(/\{\d+\}/g, '').length };
  const pocz = czesci[0];
  const kon = czesci[czesci.length - 1];
  const klucz = pocz.length >= 3 ? pocz.slice(0, 3) : kon.length >= 3 ? '$' + kon.slice(-3) : null;
  if (!klucz) { OGOLNE.push(sz); return; }
  if (!KUBELKI.has(klucz)) KUBELKI.set(klucz, []);
  KUBELKI.get(klucz).push(sz);
}

if (dialekt === 'basic') {
  const [{ KOD_PARY, KOD_SZABLONY }, { DANE_PARY, DANE_WZORY, DANE_SZABLONY }, { RESZTA_PARY, RESZTA_SZABLONY }, { BASIC, BASIC_WZORY }] = await Promise.all([
    import('./dialekt_basic_kod.js'), import('./dialekt_basic_dane.js'), import('./dialekt_basic_reszta.js'), import('./dialekt_basic.js'),
  ]);
  SLOWNIK = new Map(DANE_PARY); // dane z bazy, reszta napisów (PHP, panel MG), napisy kodu, na końcu wpisy ręczne (nadpisują)
  for (const [k, v] of RESZTA_PARY) SLOWNIK.set(k, v);
  for (const [k, v] of KOD_PARY) SLOWNIK.set(k, v);
  for (const [k, v] of BASIC) SLOWNIK.set(norm(k), v);
  WZORY = [...BASIC_WZORY, ...DANE_WZORY];
  for (const [pl, en] of [...KOD_SZABLONY, ...DANE_SZABLONY, ...RESZTA_SZABLONY]) dodajSzablon(pl, en);
  const poWadze = (a, b) => b.waga - a.waga;
  for (const lista of KUBELKI.values()) lista.sort(poWadze);
  OGOLNE.sort(poWadze);
}

// ---------- tłumaczenie ----------

const PAMIEC = new Map();
const LITERA = /[A-Za-zÀ-ž]/;
const POLSKIE = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]|\b(i|w|z|na|do|dla|od|pusty|pełny)\b/i; // kawałek, który pewnie jest jeszcze po polsku

function zSzablonu(lista, tekst, glebokosc) {
  if (!lista) return undefined;
  for (const sz of lista) {
    const m = sz.re.exec(tekst);
    if (!m) continue;
    const wstawki = {};
    sz.numery.forEach((nr, i) => { wstawki[nr] = glebokosc < 2 ? przetlumacz(m[i + 1], glebokosc + 1) : m[i + 1]; });
    return sz.en.replace(/\{(\d+)\}/g, (_, nr) => wstawki[nr] ?? '');
  }
  return undefined;
}

function przetlumacz(tekst, glebokosc = 0) {
  if (!tekst || !LITERA.test(tekst)) return tekst;
  const n = norm(tekst);
  let w = SLOWNIK.get(n);
  if (w !== undefined) return w;
  for (const [wzor, zamiana] of WZORY) if (wzor.test(n)) return n.replace(wzor, zamiana);
  // Napis sklejony z kawałków „statek · ładunek”, „100 pc · 326 lś”: każdy kawałek osobno, zanim szablon
  // z krótkim stałym tekstem złapie całość („{0} myśliwców TIE”).
  let kawalki;
  if (glebokosc < 3 && n.includes(' · ')) {
    const czesci = n.split(' · ');
    const po = czesci.map((c) => przetlumacz(c, glebokosc + 1));
    if (po.some((c, i) => c !== czesci[i])) {
      kawalki = po.join(' · ');
      if (po.every((c, i) => c !== czesci[i] || !POLSKIE.test(c))) return kawalki;
    }
  }
  w = zSzablonu(KUBELKI.get(n.slice(0, 3)), n, glebokosc)
    ?? zSzablonu(KUBELKI.get('$' + n.slice(-3)), n, glebokosc)
    ?? zSzablonu(OGOLNE, n, glebokosc);
  if (kawalki && (w === undefined || POLSKIE.test(w))) return kawalki; // szablon zostawił polski — kawałki lepsze
  if (w === undefined && /[:.…]$/.test(n)) { // etykieta „Paliwo:” albo zdanie bez wpisu z kropką
    const bez = SLOWNIK.get(n.slice(0, -1));
    if (bez !== undefined) w = bez + n.at(-1);
  }
  if (w === undefined) { // „Żywność” w kodzie, „żywność” w bazie (i odwrotnie)
    const p = n[0], q = p === p.toLowerCase() ? p.toUpperCase() : p.toLowerCase();
    const inna = q !== p ? SLOWNIK.get(q + n.slice(1)) : undefined;
    if (inna) w = (q === p.toUpperCase() ? inna[0].toLowerCase() : inna[0].toUpperCase()) + inna.slice(1);
  }
  if (w === undefined && glebokosc < 3) { // „YT-1300 (lekki frachtowiec)”: nazwa i opis w nawiasie osobno
    const m = /^(.+?) \(([^()]+)\)$/.exec(n);
    if (m) {
      const opis = przetlumacz(m[2], glebokosc + 1);
      if (opis !== m[2]) w = `${przetlumacz(m[1], glebokosc + 1)} (${opis})`;
    }
  }
  return w ?? kawalki ?? tekst;
}

// Tłumaczenie jednego tekstu. Białe znaki na brzegach zostają.
export function t(tekst) {
  if (!SLOWNIK || typeof tekst !== 'string') return tekst;
  const rdzen = tekst.trim();
  if (!rdzen) return tekst;
  let wynik = PAMIEC.get(rdzen);
  if (wynik === undefined) {
    wynik = przetlumacz(rdzen);
    if (PAMIEC.size > 20000) PAMIEC.clear();
    PAMIEC.set(rdzen, wynik);
  }
  if (wynik === rdzen) return tekst;
  return tekst.slice(0, tekst.indexOf(rdzen[0])) + wynik + tekst.slice(tekst.lastIndexOf(rdzen.at(-1)) + 1);
}

export function ustawDialekt(k) {
  if (!DIALEKTY[k] || k === dialekt) return;
  pamiec.zapisz('dialekt', k);
  location.reload();
}

export function nastepnyDialekt() {
  const klucze = Object.keys(DIALEKTY);
  return klucze[(klucze.indexOf(dialekt) + 1) % klucze.length];
}

// ---------- tłumacz dokumentu ----------

const ATRYBUTY = ['title', 'aria-label', 'placeholder'];
const POMIN = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE']);
const pominiety = (el) => !el || POMIN.has(el.tagName) || el.isContentEditable || el.closest?.('[data-bez-tlumaczenia]');

function tekstWezla(n) {
  if (pominiety(n.parentElement)) return;
  const nowy = t(n.data);
  if (nowy !== n.data) n.data = nowy;
}

function atrybuty(el) {
  for (const a of ATRYBUTY) {
    const v = el.getAttribute(a);
    if (v) { const nowy = t(v); if (nowy !== v) el.setAttribute(a, nowy); }
  }
}

function drzewo(korzen) {
  if (korzen.nodeType === Node.TEXT_NODE) return tekstWezla(korzen);
  if (korzen.nodeType !== Node.ELEMENT_NODE || pominiety(korzen)) return;
  atrybuty(korzen);
  const it = document.createTreeWalker(korzen, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.nodeType === Node.ELEMENT_NODE && pominiety(n) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = it.nextNode(); n; n = it.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) tekstWezla(n);
    else atrybuty(n);
  }
}

// Napisy na płótnie i okna przeglądarki: podmiana tekstu przed narysowaniem / pokazaniem.
function tlumaczPlotnoIOkna() {
  for (const K of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D]) {
    if (!K) continue;
    for (const m of ['fillText', 'strokeText', 'measureText']) {
      const org = K.prototype[m];
      if (!org) continue;
      K.prototype[m] = function (tekst, ...reszta) { return org.call(this, typeof tekst === 'string' ? t(tekst) : tekst, ...reszta); };
    }
  }
  for (const m of ['alert', 'confirm', 'prompt']) {
    const org = window[m];
    window[m] = (tekst, ...reszta) => org.call(window, typeof tekst === 'string' ? t(tekst) : tekst, ...reszta);
  }
}

export function uruchomTlumaczenie() {
  document.documentElement.lang = DIALEKTY[dialekt].jezyk;
  document.documentElement.dataset.dialekt = dialekt;
  if (!SLOWNIK) return;
  document.title = t(document.title);
  tlumaczPlotnoIOkna();
  drzewo(document.body);
  new MutationObserver((zmiany) => {
    for (const z of zmiany) {
      if (z.type === 'childList') z.addedNodes.forEach(drzewo);
      else if (z.type === 'characterData') tekstWezla(z.target);
      else if (z.type === 'attributes') atrybuty(z.target);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATRYBUTY });
}
