// Kafelki lotu na pulpicie datapada: prędkość, współrzędne, kurs, kąt nachylenia, wysokość — każdy osobno, symbol i liczba.
// Dane podaje scena (js/rdzen/scena.js lot()), liczone z tego samego ruchu co widok za oknem, więc płyną między odczytami.
// Kafelek bez danych (nadprzestrzeń, lądowisko, pusta przestrzeń bez planety) jest schowany.

import { h, ikona } from './narzedzia.js';

const liczba = (v, m = 0) => v.toLocaleString('pl-PL', { minimumFractionDigits: m, maximumFractionDigits: m }).replace('-', '−');
const odleglosc = (km) => (km < 1e6 ? [liczba(km), 'km'] : [liczba(km / 1e6, km < 1e8 ? 2 : 1), 'mln km']);
// kąt z dokładnością do stopnia, bez „−0”
const stopnie = (k) => `${liczba(Math.round(k) || 0)}°`;

// Symbole 48 × 48; część z klasą .obrot obraca się razem z wartością (kąt z funkcji `kat`).
export const KAFLE_LOTU = [
  { id: 'lot-predkosc', nazwa: 'Prędkość',
    symbol: '<path d="M9 35a17 17 0 1 1 30 0"/><path d="M24 12v4M10.5 19.5l3.4 2M37.5 19.5l-3.4 2"/><path d="M24 28l8-8"/><circle cx="24" cy="28" r="2.4"/>',
    dane: (l) => (l.v == null ? null : [[liczba(l.v, l.v > 0 && l.v < 100 ? 1 : 0)], 'km/s']) },
  { id: 'lot-wspolrzedne', nazwa: 'Współrzędne: od słońca układu (w układzie) albo na mapie galaktyki (w pustce)',
    symbol: '<circle cx="24" cy="24" r="12"/><path d="M24 6v10M24 32v10M6 24h10M32 24h10"/><circle cx="24" cy="24" r="1.6"/>',
    dane: (l) => (l.k ? [[`X ${liczba(l.k[0] / 1e6, 1)}`, `Y ${liczba(l.k[1] / 1e6, 1)}`], 'mln km']
      : l.pc ? [[`X ${liczba(l.pc[0], 1)}`, `Y ${liczba(l.pc[1], 1)}`], 'pc'] : null) },
  { id: 'lot-kurs', nazwa: 'Kurs (0° — północ mapy, zgodnie z zegarem)',
    symbol: '<circle cx="24" cy="24" r="17"/><path d="M24 7v4M24 37v4M7 24h4M37 24h4"/><g class="obrot"><path d="M24 12l6 18-6-4-6 4z"/></g>',
    kat: (l) => l.kurs,
    dane: (l) => (l.kurs == null ? null : [[`${String(Math.round(l.kurs) % 360).padStart(3, '0')}°`], '']) },
  { id: 'lot-nachylenie', nazwa: 'Kąt nachylenia dziobu do horyzontu planety (+ od planety, − ku planecie)',
    symbol: '<path d="M6 34h36" stroke-dasharray="3 3"/><g class="obrot" style="transform-origin:12px 34px"><path d="M12 34h22M28 28l7 6-7 6"/></g>',
    kat: (l) => -l.nachylenie / 2,
    dane: (l) => (l.nachylenie == null ? null : [[(Math.round(l.nachylenie) > 0 ? '+' : '') + stopnie(l.nachylenie)], '']) },
  { id: 'lot-wysokosc', nazwa: 'Wysokość nad planetą',
    symbol: '<path d="M7 40a26 26 0 0 1 34 0"/><path d="M24 30V8M18 14l6-6 6 6M18 26l6 5 6-5"/>',
    dane: (l) => { if (l.wysokosc == null) return null; const [v, j] = odleglosc(l.wysokosc); return [[v], j]; } },
];

export function kafleLotu() {
  return KAFLE_LOTU.map((k) => h('div.ikona-aplikacji.kafel-lotu', { 'data-pulpit-kafel': k.id, title: k.nazwa, 'aria-label': k.nazwa, hidden: true },
    ikona(k.symbol), h('b.kafel-lotu-liczba'), h('small')));
}

// Wpisuje bieżące wartości (lot — wynik scena.lot() albo null); zwraca true, gdy któryś kafelek pojawił się albo zniknął.
export function odswiezKafleLotu(siatka, lot, ukryte = []) {
  let zmiana = false;
  for (const k of KAFLE_LOTU) {
    const el = siatka.querySelector(`[data-pulpit-kafel="${k.id}"]`);
    if (!el) continue;
    const d = lot && !ukryte.includes(k.id) ? k.dane(lot) : null;
    if (el.hidden !== !d) { el.hidden = !d; zmiana = true; }
    if (!d) continue;
    const tekst = d[0].join('\n'), b = el.querySelector('.kafel-lotu-liczba'), j = el.querySelector('small');
    if (el.dataset.tekst !== tekst) {
      el.dataset.tekst = tekst;
      // znaku stopnia nie ma w kroju aurebesh (pusty prostokąt), więc ma własny element ze zwykłym krojem
      b.replaceChildren(...(tekst.endsWith('°') ? [tekst.slice(0, -1), h('i.kafel-stopien', '°')] : [tekst]));
      b.classList.toggle('dwie', d[0].length > 1);
    }
    if (j.textContent !== d[1]) j.textContent = d[1];
    if (k.kat) {
      // krótszą drogą: z 359° na 1° o dwa stopnie, nie dookoła
      const cel = k.kat(lot), byl = Number(el.dataset.kat ?? cel), kat = byl + ((((cel - byl + 180) % 360) + 360) % 360) - 180;
      el.dataset.kat = kat;
      el.querySelector('.obrot').style.transform = `rotate(${kat.toFixed(1)}deg)`;
    }
  }
  return zmiana;
}
