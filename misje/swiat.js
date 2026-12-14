// Wyprawa: świat z ziarna i zasady (bez rysowania). Projekt: narzedzia/misje/PROJEKT.md.
// Ziarno tutaj jest próbne. Prawdziwa planeta przyjdzie z serwera: ziarna i nazwy nie wolno wpisać do plików, repozytorium jest publiczne.
import { pula } from '../js/rdzen/eote.js';

export const KOLORY = {
  czerwony: { hex: '#ff5a3c', dziala: 'żar: obrażenia +1 / +2 / +3' }, niebieski: { hex: '#58a8ff', dziala: 'wyładowanie: ogłusza 25 / 35 / 45%' },
  zielony: { hex: '#5fe07a', dziala: 'życie: łatwiejszy kryt' }, zolty: { hex: '#ffd84a', dziala: 'tempo: strzał szybszy o 15 / 25 / 35%' },
  fioletowy: { hex: '#c07bff', dziala: 'przenikanie: omija 1 / 2 / 3 pancerza' }, bialy: { hex: '#f2f6ff', dziala: 'wzmocnienie: drugi kryształ o stopień lepszy' },
};
export const NAZWY = { zolty: 'żółty', bialy: 'biały' }, STOPNIE = ['okruch', 'kryształ', 'rdzeń'];
export const BRONIE = { pistolet: { nazwa: 'Pistolet blasterowy', um: 'bron_lekka', obr: 6, kryt: 3, zasieg: 40, tempo: 1.2, sloty: 2, magazynek: 20 } };
export const PLECAK = 12, MAGAZYNKI = 3;
export const ISTOTY = {                                        // obr i pancerz wg EotE, v w m/s, wzrok: z ilu metrów zauważa
  trawnik: { nazwa: 'roślinożerca', rany: 7, pancerz: 0, obr: 3, v: 6.5, wzrok: 20, wys: 1.3, barwa: '#8c7a55', stado: 4, lup: 'skóra' },
  wataha: { nazwa: 'drapieżnik z watahy', rany: 6, pancerz: 0, obr: 4, v: 6, wzrok: 32, wys: 0.9, barwa: '#5b4a44', stado: 3, zly: true, lup: 'skóra' },
  pancerny: { nazwa: 'pancerny strażnik', rany: 18, pancerz: 3, obr: 7, v: 3.6, wzrok: 24, wys: 1.9, barwa: '#5d665f', stado: 1, zly: true, lup: 'płyta pancerza' },
};

export function los(...n) { let h = 2166136261; for (const x of n) { h = Math.imul(h ^ (x | 0), 16777619); h ^= h >>> 13; h = Math.imul(h, 1540483477); h ^= h >>> 15; } return (h >>> 0) / 4294967296; }
export function swiat(Z) {
  const szum = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), g = (p, q) => los(Z, s, p, q); return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; };
  const wys = (x, y) => szum(x / 420, y / 420, 1) * 0.6 + szum(x / 130, y / 130, 2) * 0.28 + szum(x / 38, y / 38, 3) * 0.12;
  const las = (x, y) => szum(x / 170, y / 170, 4) * 0.7 + szum(x / 45, y / 45, 5) * 0.3, WODA = 0.33, SKALA = 0.72;
  const wolne = (x, y) => { const w = wys(x, y); return w > WODA && w < SKALA; };
  const zagrozenie = (x, y) => Math.min(5, 1 + Math.floor(Math.hypot(x, y) / 900));
  // Drzewa i krzewy: najwyżej jedno na pole 5 m.
  const rosliny = new Map();
  function roslina(i, j) {
    const k = i + ',' + j; if (rosliny.has(k)) return rosliny.get(k); if (rosliny.size > 40000) rosliny.clear();
    const x = (i + 0.15 + los(Z, 6, i, j) * 0.7) * 5, y = (j + 0.15 + los(Z, 7, i, j) * 0.7) * 5, g = las(x, y), r = los(Z, 8, i, j); let o = null;
    if (wolne(x, y) && r < (g > 0.56 ? 0.6 : g > 0.45 ? 0.12 : 0.03)) { const krzew = los(Z, 9, i, j) < 0.35; o = { x, y, krzew, rodzaj: Math.floor(los(Z, 10, i, j) * (krzew ? 4 : 6)), h: krzew ? 1 + los(Z, 11, i, j) : 7 + los(Z, 11, i, j) * 6 }; }
    rosliny.set(k, o); return o;
  }
  // Skupiska kryształów: najwyżej jedno na pole 260 m. Strażnik przy złożu o jakości 2 i lepszym, a także przy co trzecim słabym.
  const zloza = new Map(), P = 260;
  function zloze(i, j) {
    const k = i + ',' + j; if (zloza.has(k)) return zloza.get(k); let o = null;
    if (los(Z, 12, i, j) < 0.6) for (let p = 0; p < 6 && !o; p++) {
      const x = (i + 0.1 + los(Z, 13, i, j, p) * 0.8) * P, y = (j + 0.1 + los(Z, 14, i, j, p) * 0.8) * P; if (!wolne(x, y)) continue;
      const zag = zagrozenie(x, y), q = los(Z, 15, i, j), stopien = q < 0.07 * zag ? 2 : q < 0.2 + 0.1 * zag ? 1 : 0, kol = Object.keys(KOLORY);
      o = { id: k, x, y, kolor: kol[Math.floor(los(Z, 16, i, j) * kol.length)], stopien, ile: 2 + Math.floor(los(Z, 17, i, j) * 3), zag, straznik: stopien || los(Z, 18, i, j) < 0.34 ? (los(Z, 19, i, j) < 0.5 ? 'pancerny' : 'wataha') : null };
    }
    zloza.set(k, o); return o;
  }
  function zlozaWokol(x, y, r) { const w = []; for (let j = Math.floor((y - r) / P); j <= (y + r) / P; j++) for (let i = Math.floor((x - r) / P); i <= (x + r) / P; i++) { const z = zloze(i, j); if (z && Math.hypot(z.x - x, z.y - y) <= r) w.push(z); } return w; }
  return { Z, wys, las, WODA, SKALA, wolne, zagrozenie, roslina, zlozaWokol };
}

// ---------- Kości EotE: [sukces, przewaga]; porażka i zagrożenie na minusie ----------
const K = {
  z: [[0, 0], [1, 0], [1, 0], [2, 0], [0, 1], [0, 1], [1, 1], [0, 2]], ż: [[0, 0], [1, 0], [1, 0], [2, 0], [2, 0], [0, 1], [1, 1], [1, 1], [1, 1], [0, 2], [0, 2], [1, 0]],
  f: [[0, 0], [-1, 0], [-2, 0], [0, -1], [0, -1], [0, -1], [0, -2], [-1, -1]], c: [[0, 0], [0, 0], [-1, 0], [-1, 0], [0, -1], [0, -1]],
};
export function rzut({ zdolnosc = 0, bieglosc = 0 }, trudnosc, przeszkody = 0) {
  let s = 0, p = 0, triumf = false; const r = (k, n) => { while (n-- > 0) { const i = Math.floor(Math.random() * K[k].length), [a, b] = K[k][i]; s += a; p += b; if (k === 'ż' && i === 11) triumf = true; } };
  r('z', zdolnosc); r('ż', bieglosc); r('f', trudnosc); r('c', przeszkody); return { sukcesy: s, przewagi: p, triumf, udany: s > 0 };
}
export const trudnosc = (m) => (m <= 3 ? 2 : m <= 15 ? 1 : m <= 40 ? 2 : m <= 90 ? 3 : 4);
// Moc kryształów w broni: biały podnosi sąsiada o stopień.
export function moc(osadzone) {
  const m = { obr: 0, tempo: 1, pancerz: 0, ogluszenie: 0, kryt: 0 }, bialy = osadzone.some((k) => k?.kolor === 'bialy');
  for (const k of osadzone) { if (!k) continue; const s = Math.min(2, k.stopien + (bialy ? 1 : 0)); if (k.kolor === 'czerwony') m.obr += s + 1; if (k.kolor === 'zolty') m.tempo *= [0.85, 0.75, 0.65][s]; if (k.kolor === 'fioletowy') m.pancerz += s + 1; if (k.kolor === 'niebieski') m.ogluszenie = Math.max(m.ogluszenie, [0.25, 0.35, 0.45][s]); if (k.kolor === 'zielony') m.kryt += 1; }
  return m;
}
export function strzal(karta, bron, osadzone, odl, pancerz, przeszkody) {
  const r = rzut(pula(karta, bron.um), trudnosc(odl), przeszkody), m = moc(osadzone); if (!r.udany) return { trafiony: false };
  const kryt = r.triumf || r.przewagi >= Math.max(1, bron.kryt - m.kryt);
  return { trafiony: true, kryt, ogluszony: Math.random() < m.ogluszenie, obr: Math.max(1, bron.obr + m.obr + r.sukcesy - Math.max(0, pancerz - m.pancerz)) + (kryt ? 3 : 0) };
}
