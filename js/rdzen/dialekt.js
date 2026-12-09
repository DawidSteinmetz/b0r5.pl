// Dialekty datapada: Hune (polski, język źródłowy gry) i Basic (angielski).
//
// Teksty w kodzie zostają po polsku. W dialekcie Basic tłumacz pilnuje całego dokumentu (MutationObserver)
// i podmienia teksty oraz atrybuty title / aria-label / placeholder, które są w słowniku (js/rdzen/dialekt_basic.js).
// Brak wpisu = tekst zostaje po polsku, więc słownik można uzupełniać stopniowo, bez ruszania aplikacji.
// W kodzie można też tłumaczyć wprost: t('Tekst po polsku') — np. dla tekstów rysowanych na płótnie.
//
// Wybór dialektu jest w pamięci urządzenia (jak krój pisma); zmiana przeładowuje datapad.

import { pamiec } from './narzedzia.js';
import { BASIC, BASIC_WZORY } from './dialekt_basic.js';

export const DIALEKTY = {
  hune: { nazwa: 'Hune', skrot: 'Hu', jezyk: 'pl', opis: 'dialekt Hune (polski)' },
  basic: { nazwa: 'Basic', skrot: 'Ba', jezyk: 'en', opis: 'Basic (angielski)' },
};

const zapisany = pamiec.czytaj('dialekt', 'hune');
export const dialekt = DIALEKTY[zapisany] ? zapisany : 'hune';

const SLOWNIKI = { basic: [BASIC, BASIC_WZORY] };
const [SLOWNIK, WZORY] = SLOWNIKI[dialekt] || [null, []];

// Tłumaczenie jednego tekstu: dokładny wpis, potem wzory (np. z liczbami). Białe znaki na brzegach zostają.
export function t(tekst) {
  if (!SLOWNIK || typeof tekst !== 'string') return tekst;
  const rdzen = tekst.trim();
  if (!rdzen) return tekst;
  let wynik = SLOWNIK.get(rdzen);
  if (wynik === undefined) {
    for (const [wzor, zamiana] of WZORY) {
      if (wzor.test(rdzen)) { wynik = rdzen.replace(wzor, zamiana); break; }
    }
  }
  if (wynik === undefined) return tekst;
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

export function uruchomTlumaczenie() {
  document.documentElement.lang = DIALEKTY[dialekt].jezyk;
  document.documentElement.dataset.dialekt = dialekt;
  if (!SLOWNIK) return;
  document.title = t(document.title);
  drzewo(document.body);
  new MutationObserver((zmiany) => {
    for (const z of zmiany) {
      if (z.type === 'childList') z.addedNodes.forEach(drzewo);
      else if (z.type === 'characterData') tekstWezla(z.target);
      else if (z.type === 'attributes') atrybuty(z.target);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATRYBUTY });
}
