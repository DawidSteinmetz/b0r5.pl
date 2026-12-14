// Światła w oknach pionowego miasta Nar Shaddaa. Każde okno ma swój szablon dnia (np. zapala się z reguły o 20:00,
// gaśnie o 23:00), a na szablon nałożony jest szum: inny co dobę, ale zawsze ten sam dla danej doby i okna, więc
// każdy tablet widzi to samo. Godziny to zegar lokalnej doby księżyca (24 „godziny” na dobę, jakkolwiek długą).
// Okno zapala się i gaśnie płynnie (PRZEJSCIE), a sąsiednie okna robią to w różnych chwilach.
import { FASADY_MIASTA } from './okna_miasta_dane.js';

export const OBRAZ_MIASTA = { plik: 'assets/widoki/nar-shaddaa-pionowe-miasto.webp', szer: 1200, wys: 896 };

const PRZEJSCIE = 0.08; // h lokalnej doby na pełne zapalenie albo zgaszenie

// Liczba 0…1 z kluczy (deterministyczna).
function szum(...klucze) {
  let h = 2166136261;
  for (const k of klucze) { h = Math.imul(h ^ (k | 0), 16777619); h ^= h >>> 13; }
  h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const zakres = (los, a, b) => a + (b - a) * los;

// Barwa świateł (r, g, b): jedna, ciepła, dla wszystkich okien (decyzja autora, 8.12 — bez kolorowych lampek);
// okna różnią się tylko jasnością (`moc`). Stare nazwy zostają, żeby szablony okien działały bez zmian.
const SWIATLO = '255,204,140';
const CIEPLE = [SWIATLO];
const EKRAN = SWIATLO, ZIELONE = SWIATLO, BIURO = SWIATLO;

// Szablon okna: przedziały [od, do] w godzinach doby (do > 24 = po północy), jasność, `pomija` — szansa, że tej doby
// okno się nie zapali, `rozrzut` — o ile godzin przesuwa się co dobę, `wDzien` — szansa, że tej doby ktoś jest
// w domu za dnia (krótkie, losowe światło między 8:00 a 16:00). Każde okno losuje typ osobno, więc nie ma
// zapalonych całych pięter ani sekcji.
export function szablonOkna(f, kol, wiersz) {
  const l = (n) => szum(f, kol, wiersz, n);
  const typ = l(1);
  const kolor = l(8) < 0.14 ? EKRAN : l(8) < 0.18 ? ZIELONE : CIEPLE[Math.floor(l(9) * CIEPLE.length)];
  if (typ < 0.12) return null; // puste, zamurowane albo zasłonięte na stałe
  if (typ < 0.8) {
    // Mieszkanie: jedno do trzech okien jednego piętra ma wspólną porę powrotu do domu, pokoje różnią się o kwadrans,
    // a każdy pokój osobno bywa tej doby ciemny.
    const m = (n) => szum(f, Math.floor((kol + Math.floor(szum(f, wiersz, 5) * 3)) / (1 + Math.floor(szum(f, wiersz, 6) * 3))), wiersz, n);
    const wieczor = zakres(m(2), 16.3, 21), noc = zakres(m(3), 21.5, 25.5), pokoj = zakres(l(4), -0.4, 0.4);
    const przedzialy = [[wieczor + pokoj, noc + pokoj]];
    if (m(5) < 0.35) przedzialy.push([zakres(m(6), 5, 6.5) + pokoj, zakres(m(7), 6.8, 7.9)]); // ranek przed pracą
    return { przedzialy, kolor, moc: zakres(l(10), 0.55, 1), pomija: zakres(l(11), 0.15, 0.4), rozrzut: 0.7, wDzien: zakres(l(12), 0.04, 0.16) };
  }
  if (typ < 0.88) {
    // Pracujący w domu albo nocna zmiana na dzień: świeci za dnia, wieczorem krócej.
    return { przedzialy: [[zakres(l(2), 8, 10), zakres(l(3), 13, 17)], [zakres(l(4), 19, 21), zakres(l(5), 22, 24)]],
      kolor, moc: zakres(l(6), 0.5, 0.9), pomija: 0.35, rozrzut: 1, wDzien: 0 };
  }
  if (typ < 0.97) {
    // Kantyny, nocne zmiany, interesy Huttów: od wieczora do świtu.
    return { przedzialy: [[zakres(l(2), 19, 23), zakres(l(3), 26, 30)]], kolor: l(4) < 0.25 ? EKRAN : kolor,
      moc: zakres(l(6), 0.6, 1), pomija: 0.2, rozrzut: 0.9, wDzien: 0 };
  }
  // Klatki schodowe i korytarze: świecą całą dobę, słabo.
  return { przedzialy: [[0, 24]], kolor: BIURO, moc: zakres(l(3), 0.25, 0.45), pomija: 0, rozrzut: 0, wDzien: 0 };
}

// Wszystkie okna z ich szablonami (liczone raz).
export const OKNA_MIASTA = FASADY_MIASTA.flatMap((fasada, f) => {
  const kolumny = fasada.x.length - 1, okna = [];
  for (let i = 0; i < fasada.maska.length; i++) {
    if (fasada.maska[i] !== '1') continue;
    const kol = i % kolumny, wiersz = Math.floor(i / kolumny);
    const szablon = szablonOkna(f, kol, wiersz);
    if (!szablon) continue;
    const x = fasada.x[kol] + 1, y = fasada.y[wiersz] + 1;
    okna.push({ x, y, w: fasada.x[kol + 1] - x, h: fasada.y[wiersz + 1] - y, ziarno: (f * 4096 + wiersz) * 64 + kol, ...szablon });
  }
  return okna;
});

const narastanie = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

// Jasność okna (0…1) w chwili `godz` — godziny lokalne liczone w sposób ciągły (doba × 24 + godzina).
export function jasnoscOkna(o, godz) {
  const doba = Math.floor(godz / 24);
  let j = 0;
  const swiec = (a, b) => { j = Math.max(j, Math.min(narastanie((godz - a) / PRZEJSCIE), narastanie((b - godz) / PRZEJSCIE))); };
  for (let d = doba - 1; d <= doba; d++) { // przedział z wczoraj może trwać po północy
    if (o.wDzien && szum(o.ziarno, d, 9) < o.wDzien) { // ktoś został w domu: krótko, o losowej porze
      const a = d * 24 + zakres(szum(o.ziarno, d, 10), 8, 15);
      swiec(a, a + zakres(szum(o.ziarno, d, 11), 0.4, 3));
    }
    if (szum(o.ziarno, d, 1) < o.pomija) continue; // tej doby nikt nie zapalił
    for (let k = 0; k < o.przedzialy.length; k++) {
      const [od, doo] = o.przedzialy[k];
      swiec(d * 24 + od + (szum(o.ziarno, d, k, 2) - 0.5) * 2 * o.rozrzut, d * 24 + doo + (szum(o.ziarno, d, k, 3) - 0.5) * 2 * o.rozrzut);
    }
  }
  return j * o.moc;
}

// Zapalone okna na kontekście w pikselach obrazu (wywołujący ustawia skalę i przesunięcie).
// `noc` 0…1: w dzień zapalone okna są słabsze, bo przegrywają ze światłem dnia.
export function rysujOknaMiasta(g, godz, noc = 1) {
  const sila = 0.45 + 0.55 * noc;
  for (const o of OKNA_MIASTA) {
    const j = jasnoscOkna(o, godz) * sila;
    if (j < 0.02) continue;
    g.fillStyle = `rgba(${o.kolor},${(j * 0.18).toFixed(3)})`; // poświata wokół szyby
    g.fillRect(o.x - 1, o.y - 1, o.w + 2, o.h + 2);
    g.fillStyle = `rgba(${o.kolor},${j.toFixed(3)})`;
    g.fillRect(o.x, o.y, o.w, o.h);
  }
}
