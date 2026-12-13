// Szablony mebli i wyposażenia wnętrz dla generatora obrazów. Bryły rysuje narzedzia/postacie/bryly.js, ten sam co postacie.
//
// Rzut jak w Desancie: izometria 2:1 (obrót o 45°, kamera 30° nad ziemią). Skala jak plansze postaci: człowiek 1,8 m ma 96 px,
// więc kwadrat podłogi 1 × 1 m to romb METR_X × METR_Y px, a metr wysokości METR_Z px.
// Przód mebla patrzy w dół i w lewo (jak postać w 2. kierunku), „tył” w górę i w lewo (4. kierunek). Druga strona to odbicie w kodzie.
// Układ mebla: [przód, prawo, góra] w metrach, środek na ziemi w punkcie (SX, SY) pola.
import { p, e, k, walec, kamera, rysujBryly, SKALA } from '../postacie/bryly.js';
import { naTle } from '../postacie/manekin.js';

export const M = 51, POLE = 192, SX = 96, SY = 148;
export const METR_X = M * SKALA * Math.SQRT2, METR_Y = METR_X / 2, METR_Z = M * SKALA * Math.cos(Math.PI / 6);
const PRZOD = Math.PI * 0.75, TYL = Math.PI * 1.25;
const OSIE = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], m = (v) => v.map((q) => q * M);
// pudło: środek podstawy (f, r, u), wymiary (df, dr, du); pochyl: obrót wokół osi prawo-lewo (ekran odchylony do tyłu)
const P = (f, r, u, df, dr, du, kol, sw, zaokr = 0.02, pochyl = 0) => {
  const c = Math.cos(pochyl), s = Math.sin(pochyl), o = pochyl ? [[c, 0, s], [0, 1, 0], [-s, 0, c]] : OSIE;
  return p(m([f, r, u + du / 2]), o, m([df / 2, dr / 2, du / 2]), Math.min(zaokr, df / 2.2, dr / 2.2, du / 2.2) * M, kol, sw);
};
const W = (f, r, u, R, h, kol, sw, zaokr = 0.015) => walec(m([f, r, u + h / 2]), OSIE, m([R, R, h / 2]), Math.min(zaokr, h / 2.2) * M, kol, sw);
const K = (a, b, ra, rb, kol, sw) => k(m(a), m(b), ra * M, rb * M, kol, sw);
const E = (f, r, u, a, b, c, kol, sw) => e(m([f, r, u]), OSIE, m([a, b, c]), kol, sw);
const wiele = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat();

const STAL = [92, 98, 106, 0.4], CIEMNA = [48, 52, 60, 0.35], CZERN = [26, 28, 34, 0.4], JASNA = [150, 156, 164, 0.5], MOSIADZ = [176, 132, 62, 0.6], BORDO = [112, 30, 40, 0.15], SKORA = [104, 58, 36, 0.3],
  DREWNO = [92, 60, 38, 0.2], BLAT = [58, 40, 32, 0.6], SUKNO = [30, 92, 70, 0.03], KREM = [206, 196, 172, 0.15], GASNIE = [30, 40, 46, 0.6];
const TURKUS = [64, 222, 200], BURSZTYN = [246, 170, 60], CZERWIEN = [226, 60, 56], BLEKIT = [90, 160, 250], ZLOTO = [255, 214, 90], BIEL = [250, 246, 224];
const BUTELKI = [[60, 130, 76, 0.7], [168, 92, 36, 0.7], [70, 110, 170, 0.7], [180, 48, 44, 0.7], [206, 190, 130, 0.7], [120, 170, 176, 0.7]];

// ---------- Automaty: stan 0 zgaszony, 1 gra, 2 wygrana ----------
const sw = (stan, b) => (stan ? [b, 1] : [GASNIE, 0]);
function automatA(st) {                                  // wysoki, trzy bębny i dźwignia
  const [ek, s1] = sw(st, st === 2 ? ZLOTO : TURKUS), [ne, s2] = sw(st, st === 2 ? CZERWIEN : BURSZTYN);
  return [P(0, 0, 0, 0.66, 0.72, 0.8, CIEMNA), P(0, 0, 0, 0.72, 0.78, 0.1, CZERN), P(0.04, 0, 0.8, 0.74, 0.76, 0.08, MOSIADZ), P(-0.1, 0, 0.88, 0.46, 0.72, 0.82, BORDO), P(0.135, 0, 0.98, 0.03, 0.6, 0.36, CZERN),
    ...[-0.19, 0, 0.19].map((r) => P(0.15, r, 1.02, 0.03, 0.16, 0.28, ek, s1)), P(0.13, 0, 1.4, 0.05, 0.62, 0.2, ne, s2), P(-0.1, 0, 1.7, 0.5, 0.78, 0.2, MOSIADZ), P(0.15, 0, 1.74, 0.03, 0.66, 0.12, ne, s2),
    ...[-0.2, 0, 0.2].map((r, i) => W(0.28, r, 0.88, 0.05, 0.04, [CZERWIEN, BURSZTYN, TURKUS][i], st ? 1 : 0)), P(0.33, 0, 0.3, 0.04, 0.5, 0.16, CZERN), K([0, 0.42, 1.0], [0.06, 0.42, st === 1 ? 1.2 : 1.45], 0.02, 0.02, JASNA), E(0.06, 0.42, st === 1 ? 1.22 : 1.48, 0.05, 0.05, 0.05, CZERWIEN, 0),
    ...(st === 2 ? [W(-0.1, 0, 1.9, 0.1, 0.16, CZERWIEN, 1), ...wiele(9, (i) => W(0.36 + (i % 3) * 0.07, -0.16 + i * 0.04, 0.16 + (i % 2) * 0.03, 0.04, 0.02, ZLOTO, 1))] : [W(-0.1, 0, 1.9, 0.09, 0.12, GASNIE)])];
}
function automatB(st) {                                  // okrągły ekran, niski pulpit
  const [ek, s1] = sw(st, st === 2 ? ZLOTO : BLEKIT), [ne, s2] = sw(st, st === 2 ? ZLOTO : BURSZTYN);
  const osE = [[0, 1, 0], [0, 0, 1], [1, 0, 0]], kolo = (f, R, g, kol, s) => walec(m([f, 0, 1.34]), osE, m([R, R, g]), 0.01 * M, kol, s);
  return [P(0, 0, 0, 0.6, 0.66, 0.74, STAL), P(0, 0, 0, 0.66, 0.72, 0.1, CZERN), P(0.12, 0, 0.74, 0.6, 0.74, 0.07, CIEMNA), P(-0.14, 0, 0.8, 0.3, 0.5, 0.3, STAL), kolo(-0.1, 0.45, 0.13, CIEMNA), kolo(0.02, 0.43, 0.03, ne, s2), kolo(0.05, 0.36, 0.03, CZERN), kolo(0.07, 0.31, 0.03, ek, s1),
    ...(st ? [kolo(0.1, 0.12, 0.02, st === 2 ? CZERWIEN : TURKUS, 1)] : []), ...[-0.24, -0.08, 0.08, 0.24].map((r, i) => P(0.26, r, 0.81, 0.1, 0.1, 0.03, [TURKUS, CZERWIEN, BURSZTYN, BLEKIT][i], st ? 1 : 0)), P(0.31, 0, 0.36, 0.03, 0.4, 0.2, CZERN),
    ...(st === 2 ? wiele(8, (i) => W(0.34 + (i % 3) * 0.07, -0.14 + i * 0.04, 0.18 + (i % 2) * 0.03, 0.04, 0.02, ZLOTO, 1)) : [])];
}
function automatC(st) {                                  // szeroki, z ławką: hologram wyścigu nad pulpitem
  const [ek, s1] = sw(st, st === 2 ? ZLOTO : TURKUS);
  return [P(-0.1, 0, 0, 0.7, 1.3, 0.72, CIEMNA), P(-0.1, 0, 0, 0.76, 1.36, 0.1, CZERN), P(-0.05, 0, 0.72, 0.84, 1.4, 0.08, STAL), P(-0.38, 0, 0.8, 0.12, 1.3, 0.75, CIEMNA), P(-0.31, 0, 0.88, 0.03, 1.14, 0.58, ek, s1), P(-0.38, 0, 1.55, 0.16, 1.4, 0.1, MOSIADZ),
    ...[-0.36, 0.36].flatMap((r) => [P(0.16, r, 0.8, 0.26, 0.4, 0.04, CZERN), W(0.16, r - 0.08, 0.84, 0.03, 0.12, JASNA), E(0.16, r - 0.08, 0.98, 0.045, 0.045, 0.045, CZERWIEN), P(0.16, r + 0.1, 0.84, 0.1, 0.1, 0.03, BURSZTYN, st ? 1 : 0)]),
    ...(st ? [E(-0.12, -0.3, 1.12, 0.09, 0.14, 0.05, st === 2 ? CZERWIEN : BURSZTYN, 1), E(-0.12, 0.18, 1.2, 0.09, 0.14, 0.05, BIEL, 1)] : [])];
}
const tylAutomatu = (wys, szer, kol) => [P(0, 0, 0, 0.66, szer, wys, kol), P(0, 0, 0, 0.72, szer + 0.06, 0.1, CZERN), P(-0.335, 0, 0.3, 0.03, szer - 0.16, wys - 0.5, CZERN), ...wiele(4, (i) => P(-0.35, 0, 0.5 + i * 0.1, 0.03, szer - 0.3, 0.04, STAL)), K([-0.36, 0.2, 0.3], [-0.42, 0.26, 0.04], 0.025, 0.025, CZERN)];

// ---------- Stoły do gry ----------
const zetony = (f, r, u) => wiele(4, (i) => wiele(1 + (i * 2) % 3 + 1, (j) => W(f + (i % 2) * 0.1, r + i * 0.09, u + j * 0.03, 0.04, 0.026, [CZERWIEN, BLEKIT, ZLOTO, KREM][i].slice(0, 3).concat(0.2))));
const noga = (R, u) => [W(0, 0, 0, R * 0.55, 0.06, CZERN), W(0, 0, 0.06, R * 0.22, u - 0.06, STAL)];
const sabacc = (gra) => [...noga(0.9, 0.72), W(0, 0, 0.66, 0.92, 0.12, SKORA, 0, 0.05), W(0, 0, 0.75, 0.76, 0.05, SUKNO), W(0, 0, 0.78, 0.17, 0.05, CIEMNA), W(0, 0, 0.81, 0.11, 0.03, gra ? TURKUS : GASNIE, gra ? 1 : 0),
  ...(gra ? [...[[0.5, 0], [-0.5, 0.06], [0, 0.52], [0.06, -0.52]].flatMap(([f, r], i) => [0, 0.11].map((d) => P(f + (i > 1 ? d : 0), r + (i < 2 ? d : 0), 0.8, 0.13, 0.09, 0.012, KREM))), ...zetony(0.28, 0.2, 0.8), ...zetony(-0.3, -0.42, 0.8)] : [])];
const ruletka = (f) => [P(0, 0, 0, 0.7, 1.5, 0.7, DREWNO), P(0, 0, 0, 0.6, 1.4, 0.08, CZERN), P(0, 0, 0.7, 0.96, 1.9, 0.1, SKORA, 0, 0.05), P(0, 0.34, 0.79, 0.78, 1.06, 0.03, SUKNO), W(0, -0.55, 0.78, 0.36, 0.06, MOSIADZ), W(0, -0.55, 0.83, 0.32, 0.03, DREWNO),
  ...wiele(16, (i) => { const a = (i + (f ? 0.5 : 0)) / 16 * 2 * Math.PI; return P(Math.cos(a) * 0.25, -0.55 + Math.sin(a) * 0.25, 0.855, 0.07, 0.07, 0.02, i % 2 ? CZERWIEN.concat(0.2) : CZERN); }), W(0, -0.55, 0.85, 0.09, 0.07, MOSIADZ), E(f ? 0.2 : -0.1, f ? -0.35 : -0.36, 0.9, 0.03, 0.03, 0.03, BIEL),
  ...wiele(12, (i) => P(-0.24 + (i % 3) * 0.22, 0 + Math.floor(i / 3) * 0.22, 0.815, 0.18, 0.18, 0.012, (i + Math.floor(i / 3)) % 2 ? BORDO : CZERN)), ...zetony(0.1, 0.3, 0.82)];
const holostol = [P(0, 0, 0, 1.1, 1.1, 0.12, CZERN), W(0, 0, 0.12, 0.34, 0.5, CIEMNA), W(0, 0, 0.6, 0.62, 0.14, STAL, 0, 0.04), W(0, 0, 0.73, 0.5, 0.03, CZERN), ...wiele(12, (i) => P(-0.3 + (i % 4) * 0.2, -0.2 + Math.floor(i / 4) * 0.2, 0.755, 0.16, 0.16, 0.012, i % 2 ? TURKUS : GASNIE, i % 2 ? 0.8 : 0)),
  ...[[0.1, 0.2], [-0.3, -0.2], [0.3, 0], [-0.1, 0.2]].map(([f, r], i) => E(f, r, 0.9, 0.06, 0.06, 0.12, i % 2 ? BURSZTYN : BLEKIT, 1))];

// ---------- Bar ----------  moduł lady: 2 m długości, 0,7 m głębokości
const butelka = (f, r, u, i, h = 0.2) => [W(f, r, u, 0.035, h, BUTELKI[i % 6]), W(f, r, u + h, 0.014, 0.08, BUTELKI[i % 6])];
const szklanka = (f, r, u, kol = [190, 214, 222, 0.8]) => W(f, r, u, 0.035, 0.1, kol);
const ladaCialo = (d = 2) => [P(0, 0, 0, 0.5, d, 1.0, DREWNO, 0, 0.01), P(0.02, 0, 0, 0.5, d, 0.1, CZERN, 0, 0.01), P(0.02, 0, 1.0, 0.7, d, 0.07, BLAT, 0, 0.02), P(0.265, 0, 0.9, 0.02, d, 0.04, BURSZTYN, 1, 0.005), K([0.36, -d / 2 + 0.03, 0.2], [0.36, d / 2 - 0.03, 0.2], 0.022, 0.022, MOSIADZ)];
const ladaPrzod = (d = 2, n = 4) => [...ladaCialo(d), ...wiele(n, (i) => P(0.26, -d / 2 + (i + 0.5) * d / n, 0.22, 0.03, d / n - 0.12, 0.56, SKORA))];
const ladaTyl = [P(0, 0, 0, 0.5, 2, 1.0, CIEMNA, 0, 0.01), P(0.02, 0, 1.0, 0.7, 2, 0.07, BLAT), ...[0.12, 0.54].map((u) => P(-0.245, 0, u, 0.04, 1.84, 0.36, CZERN)), ...wiele(10, (i) => butelka(-0.29, -0.8 + i * 0.17, 0.14, i, 0.16)), ...wiele(12, (i) => szklanka(-0.29, -0.82 + i * 0.15, 0.56)), P(-0.29, 0, 0.5, 0.1, 1.9, 0.03, STAL)];
const krany = [P(0.02, 0, 1.07, 0.16, 0.6, 0.04, JASNA), W(0.02, -0.2, 1.1, 0.04, 0.3, MOSIADZ), W(0.02, 0.2, 1.1, 0.04, 0.3, MOSIADZ), K([0.02, -0.24, 1.42], [0.02, 0.24, 1.42], 0.045, 0.045, MOSIADZ), ...[-0.16, 0, 0.16].flatMap((r, i) => [K([0.0, r, 1.4], [-0.12, r, 1.34], 0.02, 0.015, JASNA), K([0.02, r, 1.46], [0.06, r, 1.62], 0.016, 0.03, [CZERWIEN, TURKUS, BURSZTYN][i].concat(0.3))])];
const naLadzie = [szklanka(0.1, -0.6, 1.07), szklanka(0.16, -0.48, 1.07, [206, 150, 52, 0.7]), ...butelka(0.0, 0.62, 1.07, 1), szklanka(0.14, 0.5, 1.07, [168, 60, 50, 0.7])];
const ladaNaroznik = [P(0, 0, 0, 0.5, 0.5, 1.0, DREWNO, 0, 0.01), P(-0.12, 0, 0, 0.74, 0.5, 1.0, DREWNO, 0, 0.01), P(0.02, 0.02, 0, 0.5, 0.5, 0.1, CZERN), P(-0.06, 0, 1.0, 0.86, 0.7, 0.07, BLAT), P(0.26, 0, 0.22, 0.03, 0.36, 0.56, SKORA), P(0.265, 0, 0.9, 0.02, 0.5, 0.04, BURSZTYN, 1, 0.005), P(-0.12, -0.26, 0.22, 0.5, 0.03, 0.56, SKORA), P(-0.12, -0.265, 0.9, 0.7, 0.02, 0.04, BURSZTYN, 1, 0.005)];
const ladaKlapa = [P(0, 0.42, 0, 0.5, 0.16, 1.0, DREWNO), P(0.02, 0.42, 1.0, 0.7, 0.16, 0.07, BLAT), P(0, -0.42, 0, 0.5, 0.16, 1.0, DREWNO), P(0.02, -0.42, 1.0, 0.7, 0.16, 0.07, BLAT), P(0.02, 0.3, 1.06, 0.66, 0.06, 0.66, BLAT), P(0.0, 0.31, 0.12, 0.44, 0.04, 0.8, SKORA)];
const regal = (sw1) => [P(-0.14, 0, 0, 0.06, 1.9, 2.1, CZERN), P(0.02, 0, 0, 0.4, 2, 0.85, DREWNO), P(0.04, 0, 0.85, 0.44, 2, 0.05, BLAT), ...[-0.5, 0, 0.5].map((r) => P(0.23, r, 0.12, 0.02, 0.44, 0.64, SKORA)), ...[1.22, 1.6].map((u) => P(-0.02, 0, u, 0.24, 1.9, 0.03, MOSIADZ)), ...[-0.96, 0.96].map((r) => P(-0.02, r, 0.9, 0.26, 0.06, 1.2, DREWNO)), P(-0.02, 0, 2.06, 0.3, 2, 0.08, DREWNO),
  ...(sw1 ? [0.94, 1.27, 1.65].map((u) => P(-0.1, 0, u, 0.02, 1.8, 0.24, BURSZTYN, 0.8)) : []), ...[0.9, 1.25, 1.63].flatMap((u, j) => wiele(11, (i) => ((i * 7 + j * 3) % 9 ? butelka(0.02, -0.82 + i * 0.163, u, i * 5 + j * 2, 0.15 + (i * 3 + j) % 3 * 0.03) : [])))];
const dystrybutor = [P(0, 0, 0, 0.6, 0.8, 0.85, CIEMNA), P(-0.08, 0, 0.85, 0.44, 0.76, 0.85, STAL), P(0.15, 0, 1.36, 0.03, 0.6, 0.22, TURKUS, 1), P(0.16, 0, 0.87, 0.24, 0.6, 0.03, CZERN), ...[-0.2, 0, 0.2].flatMap((r, i) => [K([0.14, r, 1.26], [0.2, r, 1.16], 0.025, 0.015, JASNA), szklanka(0.2, r, 0.9, BUTELKI[i + 1])]), ...[-0.2, 0.2].map((r) => W(-0.08, r, 1.7, 0.14, 0.3, [120, 180, 190, 0.8]))];
const beczki = [...[[0, -0.34], [0, 0.34]].flatMap(([f, r]) => [W(f, r, 0, 0.3, 0.7, JASNA, 0, 0.05), W(f, r, 0.14, 0.315, 0.05, STAL), W(f, r, 0.5, 0.315, 0.05, STAL), W(f, r, 0.7, 0.07, 0.05, CZERN)]), W(-0.02, 0, 0.72, 0.3, 0.7, JASNA, 0, 0.05), W(-0.02, 0, 0.86, 0.315, 0.05, STAL), W(-0.02, 0, 1.22, 0.315, 0.05, STAL), W(-0.02, 0, 1.42, 0.07, 0.05, CZERN)];

// ---------- Kasa ----------
const okienko = [P(0, 0, 0, 0.5, 1.8, 1.0, CIEMNA), P(0.04, 0, 1.0, 0.66, 1.8, 0.06, MOSIADZ), ...[-0.87, 0.87].map((r) => P(0, r, 1.0, 0.16, 0.08, 1.15, STAL)), P(0, 0, 2.1, 0.2, 1.84, 0.16, STAL), P(0.11, 0, 2.13, 0.02, 1.2, 0.1, BURSZTYN, 1), ...wiele(9, (i) => W(0, -0.72 + i * 0.18, 1.2, 0.016, 0.9, MOSIADZ)), P(0.2, 0, 1.06, 0.24, 0.4, 0.02, CZERN), ...zetony(0.16, -0.1, 1.08), ...[-0.5, 0, 0.5].map((r) => P(0.26, r, 0.16, 0.02, 0.44, 0.68, STAL))];
const sejf = (otw) => [P(-0.03, 0, 0, 0.8, 0.9, 1.4, CIEMNA), P(-0.03, 0, 0, 0.86, 0.96, 0.08, CZERN), ...(otw ? [P(0.365, 0, 0.14, 0.03, 0.74, 1.14, CZERN), ...[0.48, 0.84].map((u) => P(0.385, 0, u, 0.02, 0.74, 0.03, JASNA)), ...wiele(6, (i) => P(0.4, -0.26 + (i % 3) * 0.24, i < 3 ? 0.16 : 0.52, 0.05, 0.2, 0.12 + (i % 2) * 0.08, [ZLOTO, KREM, MOSIADZ][i % 3])), P(0.76, 0.47, 0.12, 0.74, 0.1, 1.18, STAL), W(0.76, 0.41, 0.66, 0.02, 0.02, JASNA)]
  : [P(0.38, 0, 0.12, 0.06, 0.76, 1.18, STAL), ...wiele(3, (i) => { const a = i * Math.PI / 3, c = Math.cos(a) * 0.15, s = Math.sin(a) * 0.15; return K([0.46, -0.1 - c, 0.72 - s], [0.46, -0.1 + c, 0.72 + s], 0.018, 0.018, JASNA); }), P(0.42, 0.22, 0.62, 0.02, 0.14, 0.22, CZERN), P(0.435, 0.22, 0.74, 0.01, 0.1, 0.06, CZERWIEN, 1)])];
const wymieniarka = [P(0, 0, 0, 0.5, 0.7, 1.6, STAL), P(0, 0, 0, 0.56, 0.76, 0.1, CZERN), P(0.255, 0, 1.1, 0.02, 0.54, 0.32, BLEKIT, 1), P(0.26, -0.14, 0.9, 0.03, 0.22, 0.08, CZERN), ...wiele(6, (i) => P(0.26, 0.1 + (i % 3) * 0.08, 0.88 + Math.floor(i / 3) * 0.08, 0.03, 0.055, 0.055, BURSZTYN, 0.9)), P(0.28, 0, 0.5, 0.1, 0.44, 0.16, CZERN), ...zetony(0.3, -0.14, 0.52), P(0, 0, 1.6, 0.54, 0.74, 0.08, MOSIADZ)];

// ---------- Siedziska: siedzisko tam, gdzie siada postać (0,48 m; hoker 0,78 m) ----------
const hoker = [W(0, 0, 0, 0.24, 0.04, CZERN), W(0, 0, 0.04, 0.035, 0.66, JASNA), W(0, 0, 0.26, 0.17, 0.025, JASNA), W(0, 0, 0.7, 0.21, 0.1, BORDO, 0, 0.04)];
const hokerOparcie = [...hoker, P(-0.19, 0, 0.82, 0.06, 0.38, 0.24, BORDO, 0, 0.03), ...[-0.1, 0.1].map((r) => K([-0.15, r, 0.76], [-0.19, r, 0.9], 0.015, 0.015, JASNA))];
const krzeslo = [...[[0.19, -0.19], [0.19, 0.19], [-0.19, -0.19], [-0.19, 0.19]].map(([f, r]) => K([f, r, 0.02], [f * 0.9, r * 0.9, 0.42], 0.018, 0.02, STAL)), P(0, 0, 0.41, 0.46, 0.46, 0.07, SKORA, 0, 0.03), P(-0.22, 0, 0.56, 0.05, 0.44, 0.36, SKORA, 0, 0.02), ...[-0.18, 0.18].map((r) => K([-0.2, r, 0.42], [-0.22, r, 0.88], 0.018, 0.018, STAL))];
const fotel = [P(0, 0, 0.04, 0.7, 0.8, 0.26, CIEMNA), P(0.06, 0, 0.28, 0.62, 0.52, 0.2, BORDO, 0, 0.07), P(-0.28, 0, 0.28, 0.2, 0.78, 0.66, BORDO, 0, 0.08), ...[-0.33, 0.33].map((r) => P(0.03, r, 0.26, 0.66, 0.16, 0.38, BORDO, 0, 0.06))];
const kanapa = [P(0, 0, 0.04, 0.76, 1.9, 0.24, CIEMNA), ...[-0.5, 0, 0.5].map((r) => P(0.06, r, 0.26, 0.64, 0.5, 0.22, BORDO, 0, 0.07)), ...[-0.5, 0, 0.5].map((r) => P(-0.28, r, 0.3, 0.2, 0.52, 0.64, BORDO, 0, 0.07)), ...[-0.86, 0.86].map((r) => P(0.02, r, 0.24, 0.74, 0.2, 0.4, BORDO, 0, 0.07))];

// ---------- Stoliki i dodatki ----------
const stolik = (R, u, rzeczy = []) => [...noga(R * 1.1, u - 0.04), W(0, 0, u - 0.05, R, 0.05, BLAT), W(0, 0, u - 0.045, R + 0.015, 0.03, MOSIADZ), ...rzeczy];
const drinki = (u) => [szklanka(0.14, -0.16, u, [206, 150, 52, 0.7]), szklanka(-0.12, 0.16, u, [80, 170, 190, 0.7]), ...butelka(-0.08, -0.08, u, 0), P(0.12, 0.14, u, 0.12, 0.16, 0.015, CZERN), P(0.12, 0.14, u + 0.015, 0.1, 0.13, 0.004, TURKUS, 0.8)];
const holoprojektor = [W(0, 0, 0, 0.6, 0.14, CZERN), W(0, 0, 0.14, 0.52, 0.1, STAL), W(0, 0, 0.23, 0.4, 0.03, TURKUS, 1), ...wiele(6, (i) => { const a = i / 6 * 2 * Math.PI; return P(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.12, 0.1, 0.1, 0.16, JASNA); }), W(0, 0, 0.26, 0.1, 0.12, CIEMNA), E(0, 0, 0.42, 0.08, 0.08, 0.05, BIEL, 1)];
const grajaca = [P(0, 0, 0, 0.56, 0.9, 1.3, DREWNO, 0, 0.06), E(-0.02, 0, 1.3, 0.27, 0.45, 0.3, DREWNO), P(0.28, 0, 0.14, 0.02, 0.6, 0.5, CZERN), ...[-0.37, 0.37].map((r) => P(0.28, r, 0.1, 0.03, 0.06, 1.16, BURSZTYN, 1)), P(0.28, 0, 0.94, 0.03, 0.56, 0.3, TURKUS, 1), P(0.32, 0, 0.76, 0.1, 0.6, 0.08, JASNA), ...wiele(5, (i) => W(0.32, -0.2 + i * 0.1, 0.84, 0.025, 0.02, [CZERWIEN, BURSZTYN, TURKUS][i % 3], 1))];
const barierka = [...[-0.8, 0.8].flatMap((r) => [W(0, r, 0, 0.17, 0.05, MOSIADZ), W(0, r, 0.05, 0.03, 0.85, MOSIADZ), E(0, r, 0.95, 0.06, 0.06, 0.06, MOSIADZ)]), ...wiele(8, (i) => { const u = (q) => 0.84 - 0.2 * (1 - (q / 4 - 1) ** 2); return K([0, -0.8 + i * 0.2, u(i)], [0, -0.6 + i * 0.2, u(i + 1)], 0.028, 0.028, BORDO); })];
const donica = [P(0, 0, 0, 0.5, 0.5, 0.46, CIEMNA, 0, 0.04), P(0, 0, 0.42, 0.54, 0.54, 0.06, MOSIADZ), P(0, 0, 0.46, 0.44, 0.44, 0.03, [52, 38, 28, 0]), ...wiele(11, (i) => { const a = i * 2.4, r = 0.16 + (i % 4) * 0.09, u = 1.3 - (i % 4) * 0.16; return [K([Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0.48], [Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6, u], 0.015, 0.012, [58, 92, 48, 0.1]), K([Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6, u], [Math.cos(a) * r * 1.5, Math.sin(a) * r * 1.5, u - 0.14], 0.05, 0.015, [66, 124, 62, 0.15])]; })];
const kosz = [W(0, 0, 0, 0.22, 0.66, STAL, 0, 0.03), W(0, 0, 0.04, 0.23, 0.05, CZERN), W(0, 0, 0.66, 0.235, 0.06, CIEMNA), W(0, 0, 0.7, 0.14, 0.03, CZERN)];

// Pola planszy rzędami: [opis, bryły, od tyłu]. Kolejność to układ planszy, gra i polecenie (PROMPT.md) liczą na nią.
export const PLANSZE = {
  kasyno: { nazwa: 'Kasyno i bar', kol: 8, rz: 6, pola: [
    ['automat A: zgaszony', automatA(0)], ['automat A: gra', automatA(1)], ['automat A: wygrana', automatA(2)], ['automat A: tył', tylAutomatu(1.9, 0.76, CIEMNA), 1], ['automat B: zgaszony', automatB(0)], ['automat B: gra', automatB(1)], ['automat B: wygrana', automatB(2)], ['automat B: tył', tylAutomatu(1.5, 0.7, STAL), 1],
    ['wyścigi: zgaszone', automatC(0)], ['wyścigi: gra', automatC(1)], ['wyścigi: wygrana', automatC(2)], ['sabacc: pusty', sabacc(false)], ['sabacc: w grze', sabacc(true)], ['ruletka 1', ruletka(0)], ['ruletka 2', ruletka(1)], ['holoszachy', holostol],
    ['lada: prosta', ladaPrzod()], ['lada: krany', [...ladaPrzod(), ...krany, ...naLadzie]], ['lada: narożnik', ladaNaroznik], ['lada: przejście', ladaKlapa], ['lada: od barmana', ladaTyl, 1], ['lada z kranami: od barmana', [...ladaTyl, ...krany], 1], ['regał: ciemny', regal(false)], ['regał: podświetlony', regal(true)],
    ['dystrybutor', dystrybutor], ['beczki', beczki], ['okienko kasy', okienko], ['okienko kasy: od środka', okienko.slice(0, -3), 1], ['sejf: zamknięty', sejf(false)], ['sejf: otwarty', sejf(true)], ['wymieniarka żetonów', wymieniarka], ['szafa grająca', grajaca],
    ['hoker', hoker], ['hoker z oparciem: tył', hokerOparcie, 1], ['krzesło: przód', krzeslo], ['krzesło: tył', krzeslo, 1], ['fotel: przód', fotel], ['fotel: tył', fotel, 1], ['kanapa: przód', kanapa], ['kanapa: tył', kanapa, 1],
    ['stolik: pusty', stolik(0.42, 0.74)], ['stolik: z drinkami', stolik(0.42, 0.74, drinki(0.74))], ['stolik wysoki', stolik(0.32, 1.06)], ['stolik wysoki: z drinkami', stolik(0.32, 1.06, drinki(1.06))], ['holoprojektor', holoprojektor], ['barierka', barierka], ['roślina', donica], ['kosz', kosz],
  ] },
};

const czekaj = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
// Canvas planszy z przezroczystym tłem (1536 × 1152). Opisy i romb podłogi dokłada opisana().
export async function plansza(nazwa, jakosc = 3) {
  const pl = PLANSZE[nazwa], cv = document.createElement('canvas'); cv.width = pl.kol * POLE; cv.height = pl.rz * POLE; const g = cv.getContext('2d');
  kamera(30);
  try { for (const [i, [, b, tyl]] of pl.pola.entries()) { g.drawImage(rysujBryly(b, tyl ? TYL : PRZOD, POLE, POLE, SX, SY, jakosc), (i % pl.kol) * POLE, Math.floor(i / pl.kol) * POLE); await czekaj(); } } finally { kamera(25); }
  return cv;
}
export const szablon = (cv) => naTle(cv);
export function opisana(cv, nazwa) {
  const pl = PLANSZE[nazwa], w = document.createElement('canvas'); w.width = cv.width; w.height = cv.height; const g = w.getContext('2d'); g.fillStyle = '#2b3038'; g.fillRect(0, 0, w.width, w.height);
  g.font = '12px system-ui, sans-serif'; g.textAlign = 'center';
  pl.pola.forEach(([n], i) => { const x = (i % pl.kol) * POLE, y = Math.floor(i / pl.kol) * POLE; g.strokeStyle = '#47505c'; g.strokeRect(x + 0.5, y + 0.5, POLE, POLE); g.strokeStyle = '#5d8a94'; g.beginPath(); g.moveTo(x + SX, y + SY - METR_Y / 2); g.lineTo(x + SX + METR_X / 2, y + SY); g.lineTo(x + SX, y + SY + METR_Y / 2); g.lineTo(x + SX - METR_X / 2, y + SY); g.closePath(); g.stroke(); });
  g.drawImage(cv, 0, 0); g.fillStyle = '#dfe6ee'; pl.pola.forEach(([n], i) => g.fillText(n, (i % pl.kol) * POLE + SX, Math.floor(i / pl.kol) * POLE + POLE - 6));
  return w;
}
