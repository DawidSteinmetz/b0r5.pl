// Płynna postać: model 3D z osobnych części (nogi z miednicą, tułów, ręce, głowa), poruszany szkieletem z pozy.js. Używa jej kreator postaci (js/rdzen/plynne.js, składa zbuduj_plynne.sh);
// w kreatorze głowa jest malowana, z plansz. Klatek jest tyle, ile się chce: klucze póz są łączone krzywą, marsz jest liczony z fazy kroku.
// Część: siatka z pola odległości (SDF) w pozycji spoczynkowej, gięta w stawach. Strój to krój i paleta, bez osobnych obrazów.
import { add, roz, dot, krz, dlug, jed, mix, prost, doWidoku, SKALA } from './bryly.js';
import { poza, PODST } from './pozy.js';
import { NEUTRALNE } from './szkielet.js';
import { osieGlowy, rekwizyty } from './manekin.js';
import { rysownikGlow } from './glowa3d.js';
import { zbroja, ZESTAWY, MIEJSCA } from './zbroja.js';
import { TWARZE } from './twarze.js';

const UDO = 22.5, GOLEN = 22, RAMIE = 16, PRZEDR = 15.5, TULOW = 29, BARK = 9.8, BIODRO = 4.6;      // jak w manekin.js
// Numery materiałów w palecie
const KURTKA = 0, KLAPA = 1, KOSZULA = 2, SPODNIE = 3, BUTY = 4, PAS = 5, METAL = 6, DLONIE = 7, SKORA = 8, WLOSY = 9, OKO = 10, CIEMNE = 11, USTA = 12, AKCENT = 13, PODESZWA = 14, REKAW = 15;

// ---------- Pole odległości ----------
const { hypot, abs, max, min, sin, cos, exp, sqrt, atan2 } = Math;
const el = (x, y, z, a, b, c) => { const k0 = hypot(x / a, y / b, z / c), k1 = hypot(x / (a * a), y / (b * b), z / (c * c)); return k1 < 1e-9 ? -min(a, b, c) : k0 * (k0 - 1) / k1; };
const kap = (x, y, z, A, B, ra, rb) => { const bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], px = x - A[0], py = y - A[1], pz = z - A[2], q = max(0, min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz))); return hypot(px - bx * q, py - by * q, pz - bz * q) - ra - (rb - ra) * q; };
const pud = (x, y, z, a, b, c, r) => { const qx = abs(x) - a + r, qy = abs(y) - b + r, qz = abs(z) - c + r; return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(0, max(qx, qy, qz)) - r; };
const rura = (x, y, z, a, b, c, r) => { const q = (hypot(x / a, y / b) - 1) * min(a, b) + r, w = abs(z) - c + r; return hypot(max(q, 0), max(w, 0)) + min(0, max(q, w)) - r; };   // walec o przekroju elipsy
const sm = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k / 4; };
const sx = (a, b, k) => -sm(-a, -b, k);
const st = (a, b, x) => { const q = max(0, min(1, (x - a) / (b - a))); return q * q * (3 - 2 * q); };
const dzwon = (x, s) => exp(-x * x / (s * s));

let Z = null;                                            // części ubioru z wypraw (zbroja.js), składane przy pierwszym użyciu
// Każda część: (x przód, y prawo, z góra) → wpisuje do W odległość i materiał.
const W = { d: 0, m: 0 };
const wez = (d, m) => { if (d < W.d) { W.d = d; W.m = m; } };

// lampas: czerwony pasek na zewnętrznym szwie spodni, kabura: kabura z blasterem na zewnątrz uda i pasek wokół uda (tylko prawa noga).
function noga(buty, lampas, kabura) {
  return (x, y, z) => {
    W.d = 1e9;
    const fa = 0.3 * sin(z * 1.7 + x * 0.7 + y * 0.5) * (dzwon(z + 23, 5) + 0.55 * dzwon(z + (buty ? 31 : 41), 4)) + 0.22 * sin(z * 0.9 - x * 0.9 + y * 0.8) * dzwon(z + 4, 7);
    let s = sm(kap(x, y, z, [0, 0, 0], [0.4, 0, -UDO], 4.85, 4), kap(x, y, z, [0.2, 0, -UDO], [0, 0, buty ? -38 : -42.5], 4.1, buty ? 3.3 : 3.7), 2);
    s = sm(s, el(x + 1, y, z + 28, buty ? 3.6 : 3.9, 3.7, buty ? 6 : 8), 2); if (buty) s = max(s, -33 - z);
    wez(s + fa - 0.1, lampas && y > 0 && abs(x - 0.25) < 0.4 && z > -31 ? AKCENT : SPODNIE);
    if (kabura) {
      wez(pud(x - 0.6, y - 5.7, z + 9, 1.7, 0.85, 5.5, 0.6), PAS);      // kabura
      wez(kap(x, y, z, [-0.6, 5.8, -3.2], [-2.5, 5.9, -0.6], 0.8, 0.7), CIEMNE); wez(kap(x, y, z, [0.9, 5.8, -3.4], [1.2, 5.8, -1.8], 0.35, 0.3), CIEMNE);      // rękojeść i celownik blastera
      wez(pud(x - 0.6, y - 5.2, z - 0.5, 0.9, 0.35, 3.2, 0.25), PAS); wez(pud(hypot(x - 0.3, y) - 4.5, 0, z + 15.5, 0.32, 1, 0.55, 0.2), PAS);      // rzemień do pasa i wokół uda
    }
    const stopa = sm(sm(kap(x, y, z, [-2.2, 0, -45.6], [6.6, 0.5, -46.4], 3, 2.3), kap(x, y, z, [0, 0, -40], [0.3, 0, -45], 3.2, 3.1), 2), el(x - 5.6, y - 0.4, z + 46.2, 3.8, 3, 2.3), 1.2);
    const but = sx(stopa, -(z + 48.2), 0.3);
    if (buty) {
      wez(max(sm(but, kap(x, y, z, [-0.5, 0, -31.5], [0, 0, -44], 4.6, 3.4), 1.6), z + 30.6) + 0.12 * sin(z * 2.1 + x) * dzwon(z + 41, 4), BUTY);
      wez(pud(hypot(x + 0.5, y) - 4.6, 0, z + 31.2, 0.45, 1, 0.8, 0.35), lampas ? BUTY : PAS);
      wez(pud(hypot(x + 0.15, y) - 3.85, 0, z + 40.4, 0.4, 1, 0.55, 0.2), lampas ? BUTY : PAS);
    } else wez(but, BUTY);
    wez(min(rura(x - 4.4, y - 0.4, z + 47.8, 4.9, 2.9, 0.75, 0.3), rura(x + 1.6, y, z + 47.6, 3.4, 2.7, 0.95, 0.3)), PODESZWA);
  };
}
// Nogawka bojowa: kieszeń na udzie, nakolannik, niski but ze sznurowaniem i paskiem w kostce. y rośnie na zewnątrz.
function nogaPancerna(x, y, z) {
  W.d = 1e9;
  const udo = sm(kap(x, y, z, [0, 0, 0], [0.4, 0, -UDO], 5.1, 4.3), kap(x, y, z, [0.2, 0, -UDO], [0, 0, -35], 4.3, 3.9), 2), fa = 0.26 * sin(z * 1.6 + x * 0.7 + y * 0.5) * (dzwon(z + 31, 4) + 0.5 * dzwon(z + 17, 4)) + 0.2 * sin(z * 0.9 - x * 0.9 + y * 0.8) * dzwon(z + 4, 7);
  wez(max(sm(udo, el(x, y, z + 33.5, 4.7, 4.5, 3.4), 2), -36.4 - z) + fa, SPODNIE);
  wez(pud(x + 0.2, y - 4.3, z + 13, 2.5, 1.15, 3.4, 0.6), SPODNIE); wez(pud(x + 0.2, y - 4.5, z + 10.2, 2.7, 1.2, 1, 0.4), KLAPA);
  wez(sx(sx(udo - 1.25, abs(z + 22.6) - 3.9, 0.7), abs(y) * 0.95 + 1.1 - x, 0.7), KLAPA); wez(sx(sx(udo - 1.7, abs(z + 22.6) - 2.3, 0.6), abs(y) * 1.4 + 2 - x, 0.6), KLAPA);
  const stopa = sm(sm(kap(x, y, z, [-2.2, 0, -45.4], [6.6, 0.5, -46], 3.2, 2.6), kap(x, y, z, [0, 0, -37], [0.2, 0, -45], 3.75, 3.5), 2.2), el(x - 5.6, y - 0.4, z + 45.9, 4.1, 3.2, 2.6), 1.2);
  wez(max(sx(stopa, -(z + 47.6), 0.3), z + 35.2), BUTY);
  wez(pud(hypot(x, y) - 3.95, 0, z + 36.6, 0.5, 1, 0.75, 0.25), CIEMNE); wez(pud(x - 4.2, y - 0.6, z + 36.6, 0.45, 1, 0.95, 0.2), METAL);
  for (let i = 0; i < 4; i++) { const f = [3.9, 4, 4.5, 5.9][i], u = -39 - i * 1.45; wez(kap(x, y, z, [f, -1.3, u], [f, 1.3, u + 0.5], 0.28, 0.28), CIEMNE); }
  wez(min(rura(x - 4.4, y - 0.4, z + 47.6, 5.2, 3.3, 1, 0.3), rura(x + 1.6, y, z + 47.4, 3.7, 3.1, 1.2, 0.3)), PODESZWA);
}
// Płyta pancerza ze złoconą krawędzią: pow to powierzchnia, kraw ujemna w środku płyty.
const plyta = (pow, kraw, k) => wez(sx(pow - 0.22 * st(-0.95, -0.55, kraw), kraw, k), kraw > -0.75 ? METAL : KLAPA);
// Nogawka damska: węższa, złoty nakolannik na taśmach, wysoki sznurowany but ze złotym noskiem i piętą.
function nogaDamska(x, y, z) {
  W.d = 1e9;
  const udo = sm(kap(x, y, z, [0, 0, 0], [0.4, 0, -UDO], 5.1, 3.9), kap(x, y, z, [0.2, 0, -UDO], [0, 0, -33], 3.85, 3.5), 2), fa = 0.24 * sin(z * 1.7 + x * 0.7 + y * 0.5) * (dzwon(z + 30, 3) + 0.5 * dzwon(z + 16, 4)) + 0.18 * sin(z * 0.9 - x * 0.9 + y * 0.8) * dzwon(z + 4, 7);
  wez(max(sm(udo, el(x, y, z + 31, 4.2, 4, 2.8), 2), -33.6 - z) + fa, SPODNIE);
  wez(pud(x + 0.2, y - 4.1, z + 12.5, 2.3, 1, 3.2, 0.6), SPODNIE); wez(pud(x + 0.2, y - 4.25, z + 9.9, 2.5, 1.1, 0.9, 0.4), KLAPA);
  for (const u of [-19.6, -25.6]) wez(sx(udo - 0.5, abs(z - u) - 0.6, 0.2), CIEMNE); wez(el(x - 2.5, y, z + 22.5, 2.9, 3.3, 3.7), METAL); wez(el(x - 3.1, y, z + 22.5, 2.7, 2.3, 2.6), METAL);
  const stopa = sm(sm(kap(x, y, z, [-2, 0, -45.5], [6.4, 0.5, -46.1], 3, 2.4), kap(x, y, z, [-0.2, 0, -33], [0.2, 0, -45], 3.75, 3.2), 2.2), el(x - 5.4, y - 0.4, z + 46, 3.9, 3, 2.5), 1.2);
  wez(max(sx(stopa, -(z + 47.6), 0.3), z + 33), x > 6.3 || (x < -1.9 && z < -43) ? METAL : BUTY); wez(pud(hypot(x + 0.15, y) - 3.95, 0, z + 34, 0.5, 1, 0.8, 0.25), METAL);
  for (let i = 0; i < 6; i++) { const f = [3.75, 3.7, 3.7, 3.8, 4.1, 5][i], u = -35.8 - i * 1.4, r = i % 2 ? 0.45 : -0.45; wez(kap(x, y, z, [f, -1.2, u - r], [f, 1.2, u + r], 0.27, 0.27), CIEMNE); }
  wez(min(rura(x - 4.2, y - 0.4, z + 47.6, 5, 3.1, 1, 0.3), rura(x + 1.5, y, z + 47.4, 3.5, 2.9, 1.2, 0.3)), PODESZWA);
}
function miednicaDamska(x, y, z) {
  W.d = 1e9; wez(sm(el(x + 0.5, y, z + 1, 5.9, 8.3, 5.8), rura(x, y, z - 1.4, 5, 6.9, 2.4, 1.5), 2.4), abs(y) < 0.25 && x > 0 && z < 0 ? CIEMNE : SPODNIE);
}
// Bryczesy: szerokie na udzie, wąskie pod kolanem, wysokie oficerki. y rośnie na zewnątrz.
function nogaOficera(x, y, z) {
  W.d = 1e9;
  const fa = 0.26 * sin(z * 1.5 + x * 0.6 + y * 0.5) * dzwon(z + 21, 3.6) + 0.2 * sin(z * 0.8 - x * 0.9 + y * 0.8) * dzwon(z + 5, 6);
  const udo = sm(kap(x, y, z, [0, 0, 0], [0.4, 0, -UDO], 4.6, 4.2), kap(x, y, z, [0.2, 0, -UDO], [0, 0, -30], 4, 3.7), 2);
  wez(max(sm(udo, el(x, y - 2.4, z + 15.4, 5, 5.6, 6.4), 3), -27 - z) + fa, SPODNIE);
  const but = sm(sm(kap(x, y, z, [0.1, 0, -25.5], [-0.5, 0, -32], 4.45, 4.35), kap(x, y, z, [-0.5, 0, -32], [0, 0, -44], 4.35, 3.2), 1.5), sm(sm(kap(x, y, z, [-2.2, 0, -45.5], [6.5, 0.5, -46.1], 3.1, 2.5), kap(x, y, z, [0, 0, -40], [0.2, 0, -45], 3.3, 3.3), 2), el(x - 5.6, y - 0.4, z + 46, 3.9, 3, 2.5), 1.2), 1.4);
  wez(max(sx(but, -(z + 47.7), 0.3), z + 24.4) + 0.14 * sin(z * 1.9 + x * 0.8) * dzwon(z + 41, 3), BUTY);
  wez(pud(hypot(x - 0.05, y) - 4.5, 0, z + 24.8, 0.32, 1, 0.5, 0.25), BUTY); wez(pud(x - 1.5, y - 0.2, z + 42.2, 3.1, 3.5, 0.65, 0.4), BUTY);
  wez(min(rura(x - 4.4, y - 0.4, z + 47.6, 5, 3, 0.9, 0.3), rura(x + 1.6, y, z + 47.4, 3.5, 2.9, 1.1, 0.3)), PODESZWA);
}
// Biodra przemytnika: na zwykłym pasku drugi, szerszy pas z blasterem, opadający ku prawemu biodru, z klamrą i nabojami z przodu po lewej.
function miednicaPrzemytnika(x, y, z) {
  miednica(x, y, z); const zc = -1.2 - 0.18 * y;
  wez(rura(x, y, z - zc, 5.95, 7.95, 1.1, 0.45), PAS); wez(pud(x - 6.1, y, z + 1.2, 0.5, 1.5, 1.25, 0.4), METAL);
  for (let k = 0; k < 4; k++) { const yy = -2.6 - k * 1.15, xx = 5.95 * sqrt(max(0, 1 - (yy / 7.95) ** 2)) + 0.35, zz = -1.2 - 0.18 * yy; wez(kap(x, y, z, [xx, yy, zz - 0.6], [xx, yy, zz + 1.5], 0.36, 0.33), k % 2 ? METAL : CIEMNE); }
}
function miednica(x, y, z) {
  W.d = 1e9;
  wez(sm(el(x + 0.4, y, z + 0.6, 5.7, 7.5, 5.6), rura(x, y, z - 1, 5.2, 7.2, 2.6, 1.5), 2) + 0.16 * sin(y * 1.3 + z * 1.1) * dzwon(z + 4, 3), abs(y) < 0.25 && x > 0 && z < 0 ? CIEMNE : SPODNIE);
  wez(rura(x, y, z - 2.2, 5.75, 7.85, 1.35, 0.5), PAS);
  wez(pud(x - 5.8, y, z - 2.2, 0.6, 1.9, 1.55, 0.35), METAL);
  wez(pud(x - 6.1, y, z - 2.2, 0.55, 1, 0.7, 0.2), PAS);
  for (const b of [-5, 5]) wez(pud(x - 4.3, y - b, z - 2.2, 0.9, 0.5, 1.7, 0.3), SPODNIE);
}
// Tułów bez ubrania w danym luzie: wspólny dla wszystkich krojów, więc każda góra pasuje do każdych nóg i rąk.
const korpus = (x, y, z, l) => sm(sm(sm(el(x - 0.2, y, z - 20.5, 5.7 + l, 8.9 + l, 9 + l), el(x, y, z - 9, 4.8 + l, 7.2 + l, 10 + l), 4), kap(x, y, z, [-0.4, -7.2, 26], [-0.4, 7.2, 26], 3.7 + l, 3.7 + l), 3), kap(x, y, z, [-0.6, 0, 25], [0.1, 0, 30.5], 4.6 + l, 3 + l), 3);
const faldy = (x, y, z) => 0.2 * sin(z * 1.25 + abs(y) * 0.8 - x * 0.4) * dzwon(z - 6, 5) + 0.17 * sin(z * 0.7 - abs(y) * 1.5) * dzwon(abs(y) - 7, 2.6) * dzwon(z - 20, 6);
const kolnierz = (x, y, z, r, d, g, m) => { const q = hypot((x - 0.3) / 1.05, y) - r - (z - d) * 0.06; wez(sx(pud(q, 0, z - (d + g) / 2 - x * 0.1, 0.55, 1, (g - d) / 2, 0.4), 1.3 - abs(y) - max(0, -x) * 9, 0.4), m); };
const guzik = (x, y, z, f, r, u, q, m) => wez(hypot((x - f) * 1.5, y - r, z - u) - q, m);
const rabek = (x, y, z, dol, a, b) => rura(x, y, z - (dol + 3) / 2, a + 0.75 - z * 0.06, b + 1.3 - z * 0.08, (3 - dol) / 2 + 1, 0.8);

const korpusD = (x, y, z, l) => sm(sm(sm(el(x - 0.2, y, z - 20.5, 5.1 + l, 7.9 + l, 7.6 + l), el(x, y, z - 9, 4.3 + l, 6 + l, 10 + l), 4), kap(x, y, z, [-0.4, -6.3, 26], [-0.4, 6.3, 26], 3.3 + l, 3.3 + l), 3), kap(x, y, z, [-0.6, 0, 25], [0.1, 0, 30.5], 4.2 + l, 2.8 + l), 3);
// Dystynkcja na lewej piersi: STOPIEN czerwonych pól nad tyloma niebieskimi (porucznik 2, kapitan 3). Moff: pięć niebieskich nad trzema
// czerwonymi i dwoma żółtymi (żółte w barwie PODESZWA tułowia, cecha zolte stroju). Stopień daje strój (cecha stopien w STROJE),
// a część tułowia nazywa się wtedy tul_<krój>_<stopień>.
let STOPIEN = 3;
function dystynkcja(x, y, z) {
  const moff = STOPIEN === 'moff', n = moff ? 5 : STOPIEN, d = moff ? 1 : 1.22, sz = moff ? 0.4 : 0.5, c = LEWA * (moff ? 3.6 : 3.9);
  wez(pud(x - 6, y - c, z - 22.4, 0.95, (n - 1) * d / 2 + sz + 0.23, 1.75, 0.2), METAL);
  for (let k = 0; k < n; k++) {
    const yy = y - c - (k - (n - 1) / 2) * d;
    wez(pud(x - 6.45, yy, z - 23.25, 0.85, sz, 0.75, 0.15), moff ? KOSZULA : AKCENT); wez(pud(x - 6.45, yy, z - 21.5, 0.85, sz, 0.75, 0.15), moff ? (k < 3 ? AKCENT : PODESZWA) : KOSZULA);
  }
}
const LEWA = -1;                                         // strona lewej piersi (y prawo)
function plaszczOficera(x, y, z) {                       // długi biały płaszcz mundurowy: zapięcie z boku, szeroki pas z klamrą, stójka
  const a = abs(y), szew = 0.3 * dzwon(a - 4.6 + max(0, z - 12) * 0.05, 0.36) * (x > 0 ? 1 : 0.5) + (x > 0 && z < 7 ? 0.3 * dzwon(y - LEWA * 2.6, 0.36) : 0);
  wez(max(sm(korpus(x, y, z, 0.55) + faldy(x, y, z) * 0.45, rura(x, y, z + 1, 7.5 - z * 0.17, 9.9 - z * 0.22, 7.6, 1), 3), -7 - z) + szew * 0.8, KURTKA);
  wez(pud(hypot((x - 0.3) / 1.05, y) - 4.1 - (z - 28.6) * 0.04, 0, z - 30.8 - x * 0.1, 0.6, 1, 2.3, 0.45) + (x > 0 ? 0.3 * dzwon(y, 0.35) : 0), KURTKA);
  wez(rura(x, y, z - 8.2, 6.35, 8.6, 1.5, 0.4), PAS); wez(pud(x - 6.2, y, z - 8.2, 0.75, 3, 1.45, 0.3), METAL); wez(hypot((x - 6.9) * 1.4, y, z - 8.2) - 0.85, KLAPA);
  for (const r of [-1, 1]) { wez(pud(x - 2.9, y - r * 7.7, z - 8.2, 1.9, 1.6, 1.8, 0.4), METAL); for (const u of [5.9, 7]) wez(kap(x, y, z, [4.2 - (u - 5.9) * 0.6, r * u, 23.2], [3.4 - (u - 5.9) * 0.6, r * u, 25.6], 0.42, 0.42), CIEMNE); }
  dystynkcja(x, y, z);
}
// Krój cywilny. Każdy wariant ma własny obrys i detale szyte z tkaniny.
function tulowCywila(x, y, z, nr) {
  const a = abs(y), k = korpus(x, y, z, 0), przod = x > 0;
  if (nr === 1) {                                      // Wytarta, rozpięta kurtka z łatą i kieszeniami.
    TULOWIE.rozpieta(x, y, z);
    if (przod) {
      wez(pud(x - 5.7, y + 4.1, z - 11.6, 0.8, 1.8, 1.8, 0.4), KLAPA);
      wez(pud(x - 5.9, y + 4.1, z - 12.9, 0.65, 1.95, 0.5, 0.25), PAS);
    }
    wez(sx(k - 1.2, max(abs(z - 17.5) - 2.2, abs(y - 4.4) - 1.5, x + 3), 0.5), KLAPA);
  } else if (nr === 2) {                               // Kamizelka portowa na koszuli, taśmy i kieszenie.
    TULOWIE.koszula(x, y, z);
    wez(sx(k - 1.15, max(-1.5 - z, z - 25.8, a - 7.5 + max(0, z - 20) * 0.2), 0.6), KLAPA);
    wez(sx(k - 1.55, max(abs(a - 5.1) - 1.1, 21.5 - z, abs(x) - 5.4), 0.4), AKCENT);
    for (const r of [-1, 1]) {
      wez(pud(x - 5.8, y - r * 3.8, z - 10.1, 1.05, 2.1, 2.4, 0.5), KURTKA);
      wez(pud(x - 6, y - r * 3.8, z - 11.7, 1.1, 2.2, 0.65, 0.3), PAS);
    }
  } else if (nr === 3) {                               // Dopasowana tunika z ukośnym zapięciem.
    TULOWIE.tunika(x, y, z);
    if (przod) {
      wez(sx(k - 1.45, max(abs(y - (z - 15) * 0.22) - 0.42, 7 - z, z - 27), 0.3), AKCENT);
      wez(pud(x - 6.4, y - 3.8, z - 22.2, 0.65, 0.95, 1.05, 0.3), METAL);
    }
  } else if (nr === 4) {                               // Długa kamizelka handlarza z obszyciem.
    TULOWIE.tunika(x, y, z);
    const wyciecie = przod ? 1.7 + max(0, z - 13) * 0.11 - a : -10;
    wez(sx(max(sm(k - 1.2, rabek(x, y, z, -7.5, 7.2, 9.2), 2), -8 - z), wyciecie, 0.45), KLAPA);
    if (przod) wez(sx(k - 1.65, max(abs(a - 2.2 - max(0, z - 13) * 0.11) - 0.38, -5 - z, z - 25), 0.25), AKCENT);
    for (const r of [-1, 1]) wez(pud(x - 5.9, y - r * 5.3, z + 1.2, 0.9, 1.15, 2.1, 0.4), PAS);
  } else if (nr === 5) {                               // Kombinezon technika z karczkiem i kieszenią.
    TULOWIE.technik(x, y, z);
    if (przod) {
      wez(sx(k - 1.4, max(a - 3.1, 5 - z, z - 24), 0.5), KLAPA);
      for (const r of [-1, 1]) wez(sx(k - 1.7, max(abs(y - r * 4.7) - 0.7, 21 - z, z - 29), 0.3), PAS);
      wez(pud(x - 6.3, y, z - 18.5, 0.9, 2.5, 1.8, 0.4), KURTKA);
      wez(pud(x - 6.6, y, z - 20, 0.85, 2.6, 0.5, 0.25), AKCENT);
    }
  } else {                                             // Płaszcz podróżnika z wyższym kołnierzem i pasem.
    TULOWIE.kurtka(x, y, z);
    wez(max(sm(k - 1, rabek(x, y, z, -7.8, 7.4, 9.4), 2), -8.3 - z), KURTKA);
    wez(rura(x + 1.4, y, z - 28.5, 5.3, 5.7, 3.1, 1.1), KLAPA);
    if (przod) wez(sx(k - 1.6, max(abs(y - (z - 15) * 0.38) - 1.1, 1 - z, z - 27), 0.4), PAS);
    wez(rura(x, y, z - 3.2, 6.7, 9.1, 1.15, 0.4), PAS);
  }
}
function nogaCywila(nr) {
  const baza = noga(nr === 1 ? 0 : 1, 0);
  return (x, y, z) => {
    baza(x, y, z);
    if (nr === 1) {
      const t = sm(kap(x, y, z, [0, 0, -4], [0.2, 0, -23], 5.1, 4.5), kap(x, y, z, [0.2, 0, -23], [0, 0, -42], 4.5, 4.2), 2);
      wez(max(t + 0.2 * sin(z * 1.1 + y * 0.8), -42.2 - z), SPODNIE);
    } else {
      wez(pud(x + 0.4, y - 4.2, z + 13.2, 2.5, 0.9, 3.4, 0.5), KLAPA);
      wez(sx(el(x - 2.1, y, z + 22.5, 3.4, 3.8, 3.3), 1.3 - x, 0.5), KLAPA);
    }
  };
}
// Dopasowany stanik i zdobienia szat galowych.
function tulowGalowy(x, y, z, nr) {
  const b = max(korpus(x, y, z, 0.3) + faldy(x, y, z) * 0.45, -5 - z);
  wez(b, KURTKA);
  wez(sx(b - 0.35, abs(z - 2.5) - 1.1, 0.3), nr > 1 ? METAL : PAS);
  if (nr > 1) {
    kolnierz(x, y, z, 3.75, 28.5, nr === 3 ? 34 : 31.7, KLAPA);
    const linia = nr === 3 ? abs(abs(y) - (3.4 + (z - 4) * 0.13)) : abs(y) - (2 + (z - 5) * 0.11);
    wez(sx(b - 0.45, max(abs(linia) - 0.35, 5 - z, z - 27, -x), 0.25), METAL);
    for (let i = 0; i < nr + 1; i++) wez(el(x - 5.7, y, z - 8 - i * 4.5, 0.55, 0.8, 0.8), AKCENT);
  }
}
// Fałdy spływają z bioder. Powłoka jest związana z miednicą.
function miednicaGalowa(nr) {
  return (x, y, z) => {
    W.d = 1e9;
    const dl = [0, 17, 39, 43, 42][nr], t = max(0, min(1, -z / dl));
    const a = 6.1 + (nr === 1 ? 12 : 21) * t, b = 8.3 + (nr === 1 ? 10 : 18) * t;
    const kat = atan2(y / b, x / a), fald = (0.25 + 1.15 * t) * sin(kat * (nr === 1 ? 12 : 18));
    const bok = (hypot(x / a, y / b) - 1) * min(a, b) - fald;
    wez(max(abs(bok) - 0.48, -dl - z, z - 3), SPODNIE);
    if (nr > 1) wez(max(abs(bok - 0.23) - 0.5, abs(z + dl - 1.2) - 0.55, z - 3), METAL);
    wez(rura(x, y, z - 2.1, 6.2, 8.4, 1, 0.4), nr > 1 ? METAL : PAS);
  };
}
// Suknie mieszczańskie mają osobne długości, rozchylenie i obszycia.
function miednicaMieszczanska(nr) {
  return (x, y, z) => {
    W.d = 1e9;
    const dl = [0, 25, 33, 39][nr], t = max(0, min(1, -z / dl));
    const a = 6.1 + [0, 10, 15, 20][nr] * t ** 1.35, b = 8.3 + [0, 9, 14, 17][nr] * t ** 1.3;
    const kat = atan2(y / b, x / a), fald = (0.18 + t * (nr === 1 ? 0.6 : 1.2)) * sin(kat * (10 + nr * 2));
    const bok = (hypot(x / a, y / b) - 1) * min(a, b) - fald;
    wez(max(abs(bok) - 0.5, -dl - z, z - 3), SPODNIE);
    wez(max(abs(bok - 0.15) - 0.48, abs(z + dl - 1.3) - 0.45, z - 3), nr > 1 ? METAL : KLAPA);
    if (nr === 3) wez(max(abs(bok - 0.2) - 0.5, abs(z + dl * 0.72) - 0.6), KLAPA);
    wez(rura(x, y, z - 2.1, 6.2, 8.4, 1, 0.4), nr > 1 ? METAL : PAS);
  };
}
function tulowMieszczanski(x, y, z, nr) {
  const b = max(korpus(x, y, z, 0.35) + faldy(x, y, z) * 0.5, -5 - z);
  wez(b, KURTKA);
  wez(sx(b - 0.4, abs(z - 2.6) - 1, 0.3), nr > 1 ? METAL : PAS);
  // Kontrastowy karczek i pionowe szwy stanika.
  if (x > 0) {
    const linia = nr === 1 ? abs(y) - 4.1 : abs(y) - 2.4 - max(0, z - 8) * 0.14;
    wez(sx(b - 0.38, max(abs(linia) - 0.32, 5 - z, z - 25), 0.2), nr === 1 ? KLAPA : METAL);
    if (nr > 1) for (let i = 0; i < nr + 1; i++) guzik(x, y, z, 5.7, 0, 8 + i * 4.5, 0.48, AKCENT);
  }
  kolnierz(x, y, z, 3.75, 28.5, nr === 3 ? 33 : 31.7, KLAPA);
}
function garniturMieszczanski(x, y, z, nr) {
  const b = max(sm(korpus(x, y, z, 0.65) + faldy(x, y, z) * 0.55, rabek(x, y, z, nr === 3 ? -8 : -4, 6.8, 9), 2), (nr === 3 ? -8 : -4) - z);
  wez(b, KURTKA);
  const v = (z - 11) * (nr === 2 ? 0.35 : 0.43) - abs(y);
  if (x > 0) {
    wez(sx(b - 0.35, max(-v, 11 - z, z - 30), 0.35), KOSZULA);
    for (const s of [-1, 1]) {
      const q = abs(y * s - (z - 12) * 0.43 - 0.6);
      wez(sx(b - 0.65, max(q - (nr === 2 ? 1.35 : 0.9), 12 - z, z - 30), 0.4), KLAPA);
      wez(pud(x - 5.7, y - s * 4.4, z - 7.5, 0.7, 2, 0.65, 0.3), KLAPA);
    }
    for (let i = 0; i < 3; i++) guzik(x, y, z, 5.7, nr === 3 ? 1.5 : 0, 1.5 + i * 4.1, 0.5, METAL);
    if (nr > 1) wez(pud(x - 5.6, y + 4.7, z - 20, 0.7, 1.7, 0.65, 0.3), AKCENT);
  }
  kolnierz(x, y, z, 3.8, 28.4, 31.8, KLAPA);
}
const TULOWIE = {
  mieszS1(x, y, z) { tulowMieszczanski(x, y, z, 1); },
  mieszS2(x, y, z) { tulowMieszczanski(x, y, z, 2); },
  mieszS3(x, y, z) { tulowMieszczanski(x, y, z, 3); },
  mieszG1(x, y, z) { garniturMieszczanski(x, y, z, 1); },
  mieszG2(x, y, z) { garniturMieszczanski(x, y, z, 2); },
  mieszG3(x, y, z) { garniturMieszczanski(x, y, z, 3); },
  galowy1(x, y, z) { tulowGalowy(x, y, z, 1); },
  galowy2(x, y, z) { tulowGalowy(x, y, z, 2); },
  galowy3(x, y, z) { tulowGalowy(x, y, z, 3); },
  galowy4(x, y, z) { tulowGalowy(x, y, z, 4); },
  cywD(x, y, z) { tulowCywila(x, y, z, 1); },
  cywP(x, y, z) { tulowCywila(x, y, z, 2); },
  cywM(x, y, z) { tulowCywila(x, y, z, 3); },
  cywH(x, y, z) { tulowCywila(x, y, z, 4); },
  cywT(x, y, z) { tulowCywila(x, y, z, 5); },
  cywW(x, y, z) { tulowCywila(x, y, z, 6); },
  pancerzE1(x, y, z) { tulowSzturmowca(x, y, z, 1); },
  pancerzE2(x, y, z) { tulowSzturmowca(x, y, z, 2); },
  pancerzE3(x, y, z) { tulowSzturmowca(x, y, z, 3); },
  pancerzE4(x, y, z) { tulowSzturmowca(x, y, z, 4); },
  pancerzS(x, y, z) { tulowSzturmowca(x, y, z); },
  pancerzD(x, y, z) {                                    // napierśnik i pas pod nim ze złoconą krawędzią, bluza na zamek, pas z ładownicami
    const a = abs(y), k0 = korpusD(x, y, z, 0), b = korpusD(x, y, z, 0.35) + faldy(x, y, z) * 0.7, zam = x > 0 && a < 0.35 && z < 13.5, boki = sm(k0 - 1.3, el(x - 2.9, a - 3.1, z - 20.2, 4.1, 3.9, 3.9), 1.8);
    wez(max(sm(b, rura(x, y, z - 1.6, 5.2, 7.5, 1.8, 1.2), 3), 0 - z), zam ? METAL : KURTKA); kolnierz(x, y, z, 3.8, 28.2, 33, KURTKA);
    for (const u of [10.5, 17]) wez(sx(k0 - 0.75, max(abs(z - u) - 0.7, 3.5 - a), 0.25), CIEMNE);
    wez(sx(k0 - 1.75 - 0.5 * dzwon(a - 5.6, 1), max(abs(a - 5.4) - 0.7, 19 - z), 0.25), CIEMNE);
    plyta(x > 0 ? boki : k0 - 1.35, max(16.4 + (x > 0 ? a * 0.16 : 0) - z, z - 25.6 + max(0, 3.6 - a) * (x > 0 ? 0.75 : 0.2), a - 6.5 + max(0, z - 21) * 0.2), 0.5);
    plyta(k0 - 1.15, max(12.6 + (x > 0 ? a * 0.2 : 0) - z, z - 16 - a * 0.14, a - 6.6), 0.4);
    for (const r of [-1, 1]) { wez(el(x - 4.6, y - r * 4.9, z - 26.4, 0.9, 1.25, 1.25), METAL); if (x > 0) wez(kap(x, y, z, [5.9, 0, 22.4], [5.2, r * 3.3, 24.6], 0.3, 0.3), METAL); }
    wez(rura(x, y, z - 2.8, 5.95, 8.3, 1.2, 0.4), PAS); wez(pud(x - 5.95, y, z - 2.8, 0.7, 1.7, 1.4, 0.3), METAL);
    for (const r of [-1, 1]) for (const [f, u, g, w] of [[4.9, 4.9, 1.4, 1.6], [0.8, 8.3, 2, 1.3]]) { wez(pud(x - f, y - r * u, z - 1.3, g, w, 2.3, 0.6), KURTKA); wez(pud(x - f - 0.15, y - r * (u + 0.1), z - 3, g + 0.2, w + 0.2, 0.9, 0.4), KLAPA); wez(el(x - f - g - 0.1, y - r * u, z - 2.2, 0.4, 0.45, 0.45), METAL); }
  },
  koszula(x, y, z) {
    const b = korpus(x, y, z, 0.15) + faldy(x, y, z) * 1.3, li = x > 0 ? 0.22 * (1 - st(0.9, 1.2, abs(y))) : 0;
    wez(max(sm(b, rura(x, y, z - 2.6, 5.6, 7.8, 1.6, 1.2), 2), 0.6 - z) - li, li > 0.02 ? KLAPA : KURTKA); kolnierz(x, y, z, 3.75, 28.6, 31.8, KLAPA);
    for (const u of [7, 11.5, 16, 20.5, 25]) guzik(x, y, z, u < 10 ? 5.6 : u > 24 ? 5 : 6.35, 0, u, 0.5, AKCENT);
    wez(pud(x - 5.5, y + 4.2, z - 19, 0.75, 1.9, 2, 0.4), KLAPA);
  },
  kurtka(x, y, z) {
    const b = sm(korpus(x, y, z, 0.55) + faldy(x, y, z), rabek(x, y, z, -2.6, 6.5, 8.7), 2.2), zam = x > 0 ? dzwon(abs(y) - 0.75, 0.35) * 0.2 : 0;
    wez(max(b, -2.8 - z) - zam, x > 0 && abs(y) < 0.42 ? METAL : z > 23.4 && z < 24.1 ? KLAPA : KURTKA);
    wez(rura(x, y, z + 1.7, 7.5, 10.2, 1.35, 0.6) + 0.12 * sin(Math.atan2(y, x) * 40), KLAPA); kolnierz(x, y, z, 4, 28.8, 32.6, KLAPA);
    for (const r of [-4.4, 4.4]) { wez(pud(x - 5.3, y - r, z - 18.8, 1.1, 2, 2.3, 0.5), KURTKA); wez(pud(x - 5.5, y - r, z - 20.6, 1.2, 2.25, 0.75, 0.35), KLAPA); }
  },
  rozpieta(x, y, z) {
    const szer = 2.3 + max(0, 22 - z) * 0.035, wyc = x > 0 ? szer - abs(y) : -9;
    wez(korpus(x, y, z, 0.1) + faldy(x, y, z) * 0.7, KOSZULA); wez(max(pud(x - 5.4, y, z - 14, 0.75, 0.6, 12, 0.3), z - 27), KOSZULA);
    for (const u of [8, 13, 18, 23]) guzik(x, y, z, u > 22 ? 5.6 : u < 10 ? 5.5 : 6.1, 0, u, 0.42, METAL);
    wez(sx(max(sm(korpus(x, y, z, 0.9) + faldy(x, y, z), rabek(x, y, z, -3, 6.6, 8.8), 2.2), -3.4 - z), wyc, 0.6), KURTKA);
    if (x > 0) for (const r of [-1, 1]) { const q = y * r - szer - 0.9 - max(0, z - 14) * 0.05; wez(sx(max(korpus(x, y, z, 1.35), abs(q) - 1 - max(0, z - 19) * 0.12), max(z - 28.5, 9 - z), 0.5), KLAPA); }
    wez(sx(rura(x, y, z + 2.3, 7.6, 10.3, 1, 0.5), wyc, 0.4), KLAPA); kolnierz(x, y, z, 4.1, 28.4, 31.6, KLAPA);
  },
  mundur(x, y, z) {
    wez(max(sm(korpus(x, y, z, 0.5) + faldy(x, y, z) * 0.8, rabek(x, y, z, -5, 6.7, 8.9), 2.4), -5 - z) - (x > 0 ? 0.18 * st(0.2, 0.5, 0.9 - abs(y - 1.2)) : 0), KURTKA);
    wez(rura(x, y, z - 3.4, 7.1, 9.4, 1.45, 0.5), PAS); wez(pud(x - 7, y, z - 3.4, 0.7, 1.7, 1.5, 0.3), METAL); kolnierz(x, y, z, 4, 28.6, 32.8, KLAPA);
    wez(pud(x - 6, y - 4.2, z - 20.5, 0.8, 1.25, 1.6, 0.5), AKCENT); guzik(x, y, z, 6.8, 4.2, 20.6, 0.75, METAL);
    wez(pud(x - 5.6, y + 4.4, z - 20.8, 0.9, 2.1, 0.55, 0.3), KLAPA);
    for (const r of [-1, 1]) wez(pud(x + 0.4, y - r * 7, z - 30 + abs(y) * 0.06, 2.1, 2.7, 0.6, 0.4), KLAPA);
    for (const u of [8.5, 13, 17.5, 22]) guzik(x, y, z, u < 10 ? 6 : 6.7, 1.2, u, 0.5, METAL);
  },
  technik(x, y, z) {
    const b = max(sm(korpus(x, y, z, 0.45) + faldy(x, y, z) * 0.8, rabek(x, y, z, -4, 6.5, 8.7), 2.4), -4 - z), g = 22.2 + (x > 0 ? abs(y) * 0.12 : 0.6);
    wez(b - (z > g ? 0.3 : 0), z > g ? KLAPA : z > g - 0.7 || (x > 5 && abs(y) < 0.3) ? CIEMNE : KURTKA);
    wez(rura(x, y, z - 2.8, 7, 9.4, 1.2, 0.4), PAS); wez(pud(x - 6.9, y, z - 2.8, 0.6, 1.5, 1.3, 0.3), METAL); kolnierz(x, y, z, 3.9, 28.8, 32, KLAPA);
    wez(pud(x - 5.9, y - 4.2, z - 17.6, 0.8, 1.7, 1.4, 0.3), CIEMNE); wez(pud(x - 6.5, y - 4.2, z - 18, 0.4, 1.1, 0.4, 0.15), AKCENT);
    for (const r of [-6.4, 6.4]) wez(pud(x - 4, y - r * 1.06, z - 2.2, 2.1, 1.3, 2, 0.6), PAS);
  },
  tunika(x, y, z) {
    const sk = y + (z - 8) * 0.22, b = max(sm(korpus(x, y, z, 0.55) + faldy(x, y, z) * 1.5, rabek(x, y, z, -6, 6.9, 9.1) + 0.3 * sin(Math.atan2(y, x) * 11) * st(2, -5, z), 2.6), -6 - z);
    const v = x > 0 ? (z - 22.5) * 0.42 - abs(y - 0.3) : -9; wez(korpus(x, y, z, 0.1), KOSZULA); wez(sx(b, v, 0.5), KURTKA);
    if (x > 0) { wez(sx(max(korpus(x, y, z, 1.05), abs(sk + 0.4) - 0.8), max(z - 24, 5 - z), 0.4), KLAPA); for (const r of [-1, 1]) wez(sx(max(korpus(x, y, z, 1.05), abs(abs(y - 0.3) - (z - 22.5) * 0.42 - 0.6) - 0.75), max(23 - z, y * r < 0 ? 9 : z - 30.5), 0.4), KLAPA); }
    wez(rura(x, y, z - 4, 7.2, 9.4, 2.1, 0.8) + 0.14 * sin(z * 3.2), PAS); wez(pud(x - 7, y + 0.2, z - 4, 0.8, 1.6, 1.5, 0.4), METAL); wez(kap(x, y, z, [7.1, 3, 3], [7.4, 3.6, -6], 1, 0.7), PAS);
  },
  oficer(x, y, z) { plaszczOficera(x, y, z); },
  pancerzO(x, y, z) {                                    // na płaszczu kamizelka: płyta piersiowa z rowkami, z tyłu skrzynka
    plaszczOficera(x, y, z); const a = abs(y), k0 = korpus(x, y, z, 0.5), pacha = a - 6.1 - max(0, 21.5 - z) * 1.1;
    const rys = (d) => 0.5 * dzwon(d, 0.34);
    if (x > 0) {
      const piers = 18.4 + (a < 2.6 ? (2.6 - a) * 0.75 : (2.6 - a) * 0.3), r = z > piers ? rys(a) * 0.6 : rys(a - 3 - max(0, z - 15) * 0.5);
      wez(sx(k0 - 1.7 - 0.35 * st(0, 0.8, z - piers) + rys(z - piers) + r, max(12.8 - z, pacha, z - 26.2 - max(0, a - 2.4) * 0.8), 0.7), KLAPA);
    } else {
      wez(sx(k0 - 1.5, max(12.8 - z, pacha, z - 27.2), 0.7), KLAPA);
      const t = -x - 7.3 + abs(z - 20) * 0.04; wez(pud(t, y, z - 20.4, 1.1, 4.7, 4.1, 0.4), KLAPA); wez(max(pud(t - 1.1, y, z - 20.4, 0.45, 4.3, 3.7, 0.3), -pud(t - 1.3, y, z - 20.4, 0.9, 3.6, 3, 0.3)), CIEMNE);
      wez(abs(hypot(y + 1.6, z - 20.4) - 1.1) - 0.3 + max(0, abs(t - 1.1) - 0.4), CIEMNE); for (const u of [0.9, 2.4]) wez(pud(t - 1.1, y - u, z - 20.4, 0.45, 0.45, 1.7, 0.2), CIEMNE);
    }
    wez(sx(k0 - 1.75 + 0.2 * sin(z * 4 + x * 4), max(abs(a - 5.2) - 1.2, 25.2 - z), 0.3), CIEMNE);                         // szelki na barkach
    for (const u of [14.4, 17]) wez(sx(k0 - 2, max(abs(z - u) - 0.65, abs(x) - 2.6, 5 - a), 0.25), CIEMNE); dystynkcja(x - 0.9 - (STOPIEN === 'moff' ? 0.45 : 0), y, z);      // szersza tabliczka Moffa wychodzi nad wypukłość płyty
  },
  pancerz(x, y, z) {                                     // bluza bojowa, płyta na piersi i brzuchu, taśmy z klamrami, pas z ładownicami
    const k0 = korpus(x, y, z, 0), b = korpus(x, y, z, 0.4) + faldy(x, y, z), a = abs(y), rowki = (u) => abs(z - u) < 0.62 && a < 4.3 && abs(a % 1.75 - 0.87) < 0.72 ? 0.24 : 0;
    wez(max(sm(b, rura(x, y, z - 2.6, 5.8, 8, 1.8, 1.2), 2), 0.2 - z), KURTKA); kolnierz(x, y, z, 4.1, 28.4, 33, KURTKA); wez(pud(x - 4.2, y, z - 30.8, 0.6, 0.9, 0.7, 0.2), CIEMNE);
    for (const u of [8.5, 16.5]) wez(sx(k0 - 1.15, abs(z - u) - 0.75, 0.25), CIEMNE);
    wez(sx(sx(k0 - 1.35, abs(a - 4.7 - max(0, z - 24) * 0.12) - 0.85, 0.25), max(19 - z, -1.5 - x), 0.3), CIEMNE); for (const r of [-1, 1]) wez(pud(x - 5.4 + max(0, z - 25) * 0.5, y - r * 4.8, z - 25.6, 1.2, 1.15, 1, 0.3), METAL);
    if (x > 0) {
      const gor = max(abs(z - 21) - 4.4, a - 6.9 + abs(z - 19.5) * 0.28), dol = max(abs(z - 10.4) - 4.8, a - 5.6 + abs(z - 11.5) * 0.16);
      wez(sx(k0 - 1.9 - rowki(21) - rowki(19), gor, 0.8), KLAPA); wez(sx(k0 - 2.1 - rowki(12.4) - rowki(9.8) - rowki(7.4), dol, 0.8), KLAPA);
      for (const r of [-1, 1]) wez(pud(x - 5.1, y - r * 6.2, z - 14.8, 1.3, 1.05, 1.1, 0.3), METAL);
    } else wez(sx(k0 - 1.8, max(abs(z - 14) - 8, a - 6.4 + abs(z - 17) * 0.12), 0.9), KLAPA);
    wez(rura(x, y, z - 3.2, 6.6, 8.8, 1.35, 0.4), PAS); wez(pud(x - 6.6, y, z - 3.2, 0.7, 1.9, 1.5, 0.3), METAL);
    for (const r of [-1, 1]) for (const [f, u, g, w] of [[5.4, 5.2, 1.7, 1.75], [1.2, 9, 2.3, 1.5]]) { wez(pud(x - f, y - r * u, z - 1.5, g, w, 2.7, 0.6), KURTKA); wez(pud(x - f - 0.15, y - r * (u + 0.1), z - 3.6, g + 0.2, w + 0.2, 1, 0.4), KLAPA); wez(pud(x - f - g, y - r * u, z - 2.3, 0.35, 0.4, 1, 0.15), METAL); }
  },
  liberia(x, y, z) {                                     // dwurzędowa, z lamówką: dół, kołnierz i krawędź zapięcia
    const b = max(sm(korpus(x, y, z, 0.5) + faldy(x, y, z) * 0.6, rabek(x, y, z, -2.8, 6.4, 8.6), 2.2), -3 - z), lam = x > 0 && z > 4.5 && abs(y - 4.6 - max(0, z - 12) * 0.06) < 0.34;
    wez(b - (lam ? 0.2 : 0), lam ? KLAPA : KURTKA); wez(rura(x, y, z + 2.2, 7.5, 10.2, 0.75, 0.4), KLAPA); kolnierz(x, y, z, 4, 28.6, 32.4, KURTKA); wez(pud(hypot((x - 0.3) / 1.05, y) - 4.35, 0, z - 32.3 - x * 0.1, 0.6, 1, 0.4, 0.3), KLAPA);
    wez(rura(x, y, z - 3, 7.1, 9.4, 1.05, 0.4), PAS); wez(pud(x - 7, y, z - 3, 0.6, 1.4, 1.2, 0.3), METAL);
    for (const r of [-2.6, 2.6]) for (const u of [8, 12.5, 17, 21.5]) { const f = u < 10 ? 5.75 : u > 20 ? 6.1 : 6.35; wez(hypot((x - f) * 1.3, y - r, z - u) - 0.72, KLAPA); }
    for (const r of [-1, 1]) wez(pud(x + 0.4, y - r * 7.2, z - 30 + abs(y) * 0.06, 2, 2.5, 0.6, 0.4), KLAPA);
  },
  robocza(x, y, z) {                                     // kamizelka ostrzegawcza na koszuli: dwa pasy w koło i szelki
    const k = korpus(x, y, z, 0.9) + faldy(x, y, z) * 0.6, pas = (u) => abs(z - u) < 1.15, szel = abs(abs(y) - 4.4) < 0.95 && z > 13, wyc = x > 0 ? (z - 23) * 0.5 - abs(y) : (z - 28) * 1.2 - abs(y), od = pas(6) || pas(12) || szel;
    wez(korpus(x, y, z, 0.1) + faldy(x, y, z) * 0.6, KOSZULA); kolnierz(x, y, z, 3.75, 28.6, 31.6, KOSZULA);
    wez(sx(sx(max(sm(k, rabek(x, y, z, -2.4, 6.5, 8.7), 2.2), -2.6 - z) - (od ? 0.14 : 0), wyc, 0.4), abs(y) - 8.2 + max(0, z - 18) * 0.06, 0.5), x > 0 && abs(y) < 0.3 ? CIEMNE : od ? KLAPA : KURTKA);
    wez(pud(x - 5.9, y + 4.2, z - 17.4, 0.9, 0.9, 1.6, 0.3), CIEMNE);
  },
  kamizelka(x, y, z) {
    const v = x > 0 ? (z - 15.5) * 0.3 - abs(y) : -9; wez(korpus(x, y, z, 0.1) + faldy(x, y, z) * 0.6, KOSZULA);
    wez(sx(sx(max(sm(korpus(x, y, z, 0.75) + faldy(x, y, z) * 0.5, rabek(x, y, z, -2, 6.4, 8.6), 2), -2.2 - z + (x > 0 ? abs(abs(y) - 2.6) * 0.5 - 1 : 0)), v, 0.4), abs(y) - 8 + max(0, z - 18) * 0.06, 0.5), KURTKA);
    if (x > 0) for (const r of [-1, 1]) wez(sx(max(korpus(x, y, z, 1.15), abs(y * r - (z - 15.5) * 0.3 - 0.7) - 0.8), max(16 - z, z - 29), 0.4), KLAPA);
    for (const u of [2.5, 6, 9.5, 13]) guzik(x, y, z, u < 4 ? 7.1 : u < 8 ? 6.5 : 6.3 + (u - 8) * 0.07, 0, u, 0.5, METAL); kolnierz(x, y, z, 3.7, 28.6, 31.6, KOSZULA);
    wez(el(x - 4.6, y, z - 28.1, 0.9, 0.9, 0.8), AKCENT); for (const r of [-1, 1]) wez(el(x - 4.5, y - r * 1.8, z - 28.1, 0.6, 1.5, 1.1), AKCENT);
    for (const r of [-1, 1]) wez(pud(x - 5.6, y - r * 4, z - 8.5, 0.75, 1.7, 0.35, 0.2), KLAPA);
  },
  przemytnik(x, y, z) {                                 // krótka kamizelka z kieszeniami na rozpiętej koszuli; z tyłu rząd pięciu wąskich kieszonek
    const k = korpus(x, y, z, 0.15) + faldy(x, y, z) * 1.1, kv = korpus(x, y, z, 0.8) + faldy(x, y, z) * 0.5, ot = x > 0 ? 1.1 + (z - 12) * 0.2 - abs(y) : -9;
    wez(max(k, 0.6 - z), x > 2.5 && z > 23.4 && abs(y) < (z - 23.4) * 0.42 ? SKORA : KOSZULA); kolnierz(x, y, z, 3.75, 28.6, 31.2, KOSZULA);
    wez(sx(sx(max(kv, 3.2 - z), ot, 0.4), abs(y) - 8 + max(0, z - 18) * 0.06, 0.5), KURTKA);
    const kiesz = (u, h, w, hh, przod) => { const b = pud(0, y - u, z - h, 1, w, hh, 0.3), s = przod ? -x : x; wez(max(kv - 0.45, b, s), KURTKA); wez(max(kv - 0.7, pud(0, y - u, z - h - hh + 0.55, 1, w + 0.12, 0.6, 0.25), s), KLAPA); };
    for (const r of [-1, 1]) for (const [u, h, w, hh] of [[5.2, 21.3, 1.5, 1.9], [4.9, 15.4, 1.45, 1.5], [4.7, 9, 1.9, 2.4]]) kiesz(r * u, h, w, hh, 1);
    for (let i = -2; i <= 2; i++) kiesz(i * 2.25, 22.3, 0.9, 1.7, 0);
  },
};
// SZTURMOWIEC>>
// Szturmowiec: czarny kombinezon, białe płyty i hełm zamiast głowy. y rośnie na zewnątrz w ręce i nodze, w tułowiu i hełmie w prawo.
function helmSzturmowca(x, y, z) {
  W.d = 1e9; const a = abs(y);
  // Czasza przechodzi w szeroki dół, przód maski zwęża się ku szczęce.
  const czasza = el(x + 0.7, y, z - 1.8, 7.9, 7.2, 7.3), dol = el(x + 0.6, y, z + 3.4, 7.7, 7.5, 6.6), maska = el(x - 3.2, y, z + 4.2, 5.3, 5.2, 5.1);
  let s = sm(sm(czasza, dol, 2.4), maska, 1.8);
  const spod = -7.6 + (x > 2 ? -(x - 2) * 0.16 : (2 - x) * 0.12);
  s = sx(s, spod - z, 0.9);
  // Policzki: wgłębienie pod oczami, w którym siedzi kratka
  s = sx(s, 1.5 - hypot((x - 8.6) * 0.7, a * 0.42, (z + 3.3) * 1.15), 0.7);
  const szew = 0.16 * dzwon(z - 3.9 - max(0, -x) * 0.06, 0.3) * (x < 4.5 ? 1 : 0);
  wez(s + szew, KLAPA);
  // Czarny pas nad oczami, od skroni do skroni
  if (x > -1.5) wez(sx(s - 0.42, abs(z - 3.5 + a * 0.1 + max(0, a - 5.4) * 0.35) - 0.5, 0.35), CIEMNE);
  // Soczewki: opadają na zewnątrz
  const oz = z - 0.9, oko = max(abs(a - 3.15) - 2.4, oz - 1.75 + (a - 1) * 0.27, -1.35 - oz - (a - 1) * 0.1, 1.5 - x) * 0.9;
  wez(sx(s - 0.32, oko, 0.5), CIEMNE);
  // Nos i kratka ust: ciemny łuk z białymi żebrami
  if (x > 3) {
    wez(sx(s - 0.3, max(abs(y) - 0.75 - max(0, 0.6 - z) * 0.22, z - 1.6, -2.1 - z), 0.3), KLAPA);
    const luk = z + 3.2 + a * a * 0.115, us = max(abs(luk) - 1.1, a - 3.9); wez(sx(s - 0.3, us, 0.4), CIEMNE);
    if (a < 3.6) wez(sx(s - 0.6, max(us + 0.25, abs((a + 0.45) % 0.9 - 0.45) - 0.17), 0.12), METAL);
    wez(sx(s - 0.35, max(abs(luk + 1.85) - 0.5, a - 1.5), 0.2), KOSZULA);
  }
  // Filtry po bokach szczęki i środek między nimi
  wez(kap(x, a, z, [4.8, 3.5, -5.9], [7.3, 2.75, -6.5], 1.15, 1.02), KLAPA); wez(kap(x, a, z, [7.4, 2.72, -6.52], [8.2, 2.5, -6.7], 0.82, 0.78), CIEMNE);
  // Niebieskie paski na policzkach
  if (x > 0.2) for (let i = 0; i < 4; i++) wez(sx(s - 0.28, max(abs(a * 0.5 - x * 0.5 - 0.15 + i * 0.62) - 0.2, abs(z + 4.1 - i * 0.12) - 1.35, a < 4.3 ? 1 : -1), 0.25), AKCENT);
  // Uszy: obudowa z trzema szczelinami
  wez(sx(rura(x + 1, z + 0.4, a - 6.8, 2.1, 3.3, 1.35, 0.5), -9, 0.2), KLAPA); for (const u of [-1.5, 0, 1.5]) wez(pud(x + 1, a - 8.05, z + 0.4 - u, 1.15, 0.25, 0.28, 0.12), CIEMNE);
  // Szare trapezy na czole i z tyłu
  wez(sx(s - 0.34, max(abs(a - 4.1) - 0.95, abs(z - 5.1) - 0.65, 1 - x), 0.35), KOSZULA); wez(sx(s - 0.34, max(abs(a - 3.6) - 1.3, abs(z + 1.6) - 0.7, x + 3), 0.35), KOSZULA);
  wez(rura(x + 0.4, y, z + 8.6, 4.4, 4.2, 2.6, 0.8), KURTKA);
}
// Głowa droida śledczego DT-4 (Śledztwa): zaokrąglona skrzynka, jasny pas czoła, kratka szczęki, jedno duże oko z soczewką
// (AKCENT), mały czujnik z drugiej strony, ucho-przekaźnik i antena z czerwonym światłem. Te same osie co hełm szturmowca.
function helmElitarny(wariant) {
  return (x, y, z) => {
    helmSzturmowca(x, y, z);
    if (wariant === 1) {                                  // dowódca: krótki grzbiet na czaszy
      wez(kap(x, y, z, [-2.4, 0, 6.4], [-2.9, 0, 10.4], 0.72, 0.42), METAL);
      wez(kap(x, y, z, [-2.8, -0.15, 9.8], [-3.2, -0.15, 10.8], 0.35, 0.24), AKCENT);
    } else if (wariant === 2) {                           // liniowy: mocniejsza osłona czoła
      wez(pud(x + 1.4, y, z - 5.2, 0.4, 4.5, 0.36, 0.2), METAL);
    } else if (wariant === 3) {                           // zwiadowca: antena i boczny czujnik
      wez(kap(x, y, z, [-3.8, 4.8, 4.6], [-4.3, 4.8, 12.6], 0.24, 0.15), METAL);
      wez(el(x + 4.2, y + 5.3, z - 2.4, 0.62, 0.58, 0.7), AKCENT);
    } else if (wariant === 4) {                           // ciężki: dodatkowe filtry policzkowe
      for (const r of [-1, 1]) {
        wez(pud(x - 6.8, y - r * 4.4, z + 4.4, 1.25, 1.25, 1.7, 0.32), KLAPA);
        wez(rura(x - 7.9, y - r * 4.5, z + 4.4, 0.42, 0.42, 1.05, 0.16), METAL);
      }
    }
    // Zielony wizjer przejmuje barwę wyróżniającą dany wariant. Reszta czarnych szczelin zostaje ciemna.
    if (W.m === CIEMNE && x > 1.3 && abs(y) < 5.6 && z > -0.15 && z < 2.8) W.m = AKCENT;
  };
}
// Głowa droida śledczego DT-4 (Śledztwa): zaokrąglona skrzynka, jasny pas czoła, kratka szczęki, jedno duże oko z soczewką
// (AKCENT), mały czujnik z drugiej strony, ucho-przekaźnik i antena z czerwonym światłem. Te same osie co hełm szturmowca.
function helmDroida(x, y, z) {
  W.d = 1e9; const a = abs(y);
  const s = sm(pud(x + 0.2, y, z + 0.4, 6.4, 6.6, 6.2, 2.4), pud(x + 0.8, y, z + 6.6, 4.6, 4.8, 1.6, 1), 1.2);
  wez(s, KLAPA);
  wez(sx(s - 0.3, abs(z - 3.6) - 0.9, 0.3), KOSZULA);                                    // pas czoła
  wez(sx(s - 0.35, max(z + 2.6, -6.4 - z), 0.3), KURTKA);                                // szczęka
  if (x > 3) for (let i = -2; i <= 2; i++) wez(sx(s - 0.5, max(abs(y - i * 1.5) - 0.35, abs(z + 4.4) - 1.1), 0.15), CIEMNE);
  wez(rura(y + 2.2, z - 0.4, x - 6.2, 2.9, 2.9, 1.3, 0.4), CIEMNE);                       // oprawa oka
  wez(el(x - 7.2, y + 2.2, z - 0.4, 1, 2.1, 2.1), AKCENT);                               // soczewka
  wez(el(x - 6.6, y - 3.6, z - 1.4, 0.9, 0.9, 0.9), PAS);                                // mały czujnik
  wez(rura(x + 0.4, z, a - 6.9, 2.4, 2.4, 0.9, 0.3), CIEMNE);                            // przekaźniki po bokach
  wez(kap(x, y, z, [-0.6, -2.4, 7.6], [-1.2, -3, 15], 0.45, 0.3), METAL);                // antena
  wez(el(x + 1.2, y + 3, z - 15.4, 0.9, 0.9, 0.9), PAS);
  wez(rura(x + 0.4, y, z + 8.6, 3.6, 3.6, 2.6, 0.8), KURTKA);                            // szyja
}
// Głowa Ganda: wydłużona czaszka owada z grzbietem, dwoje wielkich oczu złożonych, żuwaczki i rurki oddechowe. Skóra = KLAPA.
function helmGanda(x, y, z) {
  W.d = 1e9; const a = abs(y);
  let s = sm(el(x - 0.5, y, z - 1, 6.2, 5.4, 7.4), el(x - 3.2, y, z + 3.6, 3.6, 3.4, 4.2), 2.4);
  s = sm(s, el(x + 2.6, y, z - 6, 4.2, 4.6, 2.4), 1.6);                                    // grzbiet czaszki
  wez(s + 0.15 * sin(z * 2.2 + x), KLAPA);
  for (const r of [-1, 1]) wez(el(x - 4.4, y - r * 3.6, z - 1.2, 2.4, 2.2, 2.6), CIEMNE);   // oczy złożone
  for (const r of [-1, 1]) wez(kap(x, y, z, [4.6, r * 1.6, -4.4], [6.6, r * 1.1, -6.6], 0.7, 0.4), KURTKA);   // żuwaczki
  for (const r of [-1, 1]) wez(kap(x, y, z, [3.6, r * 2.6, -3], [2.4, r * 5.2, -7.6], 0.6, 0.5), METAL);      // rurki
  wez(rura(x + 0.4, y, z + 8.6, 3.4, 3.4, 2.6, 0.8), KLAPA);
}
// Głowa Wookieego: futrzana, szeroka u dołu, wydłużony pysk, oczy w cieniu brwi, nos. Futro = KLAPA, ciemniejsze = KURTKA.
function helmWookiego(x, y, z) {
  W.d = 1e9; const a = abs(y);
  const f = 0.35 * sin(z * 3.1 + y * 2.3) * sin(x * 2.7 - z * 1.3);
  let s = sm(el(x + 0.6, y, z - 1.4, 7, 7, 7.6), el(x - 3.6, y, z + 2.4, 4.6, 4.4, 4.2), 2.6);
  s = sm(s, el(x + 0.4, y, z + 6, 6.4, 7.8, 4.4), 2.4);                                     // futro przechodzi w kark
  wez(s + f, KLAPA);
  wez(sx(s - 0.3 + f, abs(z + 3) - 2 + max(0, 2 - x) * 0.5, 0.5), KURTKA);                  // ciemniejszy pysk
  for (const r of [-1, 1]) wez(el(x - 6.2, y - r * 2.3, z - 1.4, 0.8, 1, 0.8), CIEMNE);     // oczy
  wez(el(x - 7.6, y, z + 2.2, 1.4, 1.6, 1), CIEMNE);                                       // nos
  wez(rura(x + 0.4, y, z + 8.6, 5, 5, 2.6, 1), KLAPA);
}
const helmN = (g) => (STROJE[g].helm === 1 ? 'helm' : STROJE[g].helm);      // siatka hełmu stroju (1: szturmowiec)
function tulowSzturmowca(x, y, z, wariant = 0) {
  const a = abs(y), k0 = korpus(x, y, z, 0), b = korpus(x, y, z, 0.1) + 0.12 * sin(z * 3.4) * dzwon(z - 12, 8);
  wez(max(sm(b, rura(x, y, z - 1.8, 5.5, 7.6, 2, 1.2), 2), 0 - z), KURTKA); wez(rura(x - 0.2, y, z - 30.6, 4.2, 4.1, 2.6, 0.6) + 0.14 * sin(z * 4), KURTKA);
  if (x > -1.2) {
    const piers = sm(k0 - 1.5, el(x - 2.6, a - 3.7, z - 20.8, 4.9, 4.3, 5), 2.2) + 0.22 * dzwon(a, 0.5) * st(26, 22, z);
    wez(sx(piers, max(14.9 + a * 0.06 - z, z - 27 + max(0, 4 - a) * 0.75, a - 7.5 + max(0, z - 21) * 0.28), 0.8), KLAPA);
    // Płyta brzucha z listwą przycisków
    wez(sx(k0 - 1.35, max(4.6 - z, z - 14.2 - a * 0.05, a - 6.6), 0.7), KLAPA);
    wez(pud(x - 6.15, y, z - 9.4, 0.75, 1.15, 3.7, 0.3), KOSZULA); for (let i = 0; i < 4; i++) wez(pud(x - 6.75, y, z - 7 - i * 1.6, 0.4, 0.62, 0.45, 0.15), i % 3 ? CIEMNE : AKCENT);
    wez(pud(x - 5.9, y + 3.4, z - 7.2, 0.8, 1.1, 1.1, 0.25), KOSZULA);
  } else {
    wez(sx(k0 - 1.6, max(13.6 - z, z - 27.4, a - 7.6 + max(0, z - 21) * 0.24), 0.8), KLAPA); wez(sx(k0 - 1.3, max(4.6 - z, z - 12.9, a - 6.6), 0.7), KLAPA);
    wez(max(abs(hypot(y, z - 18.6) - 1.5) - 0.3, k0 - 1.8, -k0 + 0.6), CIEMNE); for (const r of [-1, 1]) wez(sx(k0 - 1.78, max(abs(a - 3.6) - 0.35, abs(z - 18.6) - 2), 0.1), CIEMNE);
    wez(sx(k0 - 1.78, max(abs(z - 23.4) - 0.28, a - 4.6), 0.1), CIEMNE);
  }
  if (wariant === 1 && x > 0) {                         // dowódca: asymetryczna, szeroka płyta na lewym barku
    const naram = sx(el(x - 5.2, y - 5.1, z - 25.3, 3.8, 3.1, 2.2), max(abs(y - 5.1) - 3.2, z - 27.2), 0.35);
    wez(naram, KLAPA); wez(pud(x - 6.15, y - 5.2, z - 25.5, 0.22, 1.7, 0.42, 0.18), AKCENT);
  } else if (wariant === 2 && x > 0) {                  // żołnierz liniowy: dodatkowe nakładki na klatce
    wez(pud(x - 6.55, y, z - 20.6, 0.42, 5.1, 3.1, 0.35), KLAPA);
    for (const u of [18.2, 20.4, 22.6]) wez(pud(x - 7.02, y, z - u, 0.12, 4.4, 0.11, 0.08), CIEMNE);
  } else if (wariant === 3 && x > 0) {                  // zwiadowca: mały moduł łączności przy prawym barku
    wez(pud(x - 5.9, y + 5.7, z - 25.1, 1.35, 1.1, 1.35, 0.24), KURTKA);
    wez(pud(x - 7.18, y + 5.7, z - 25.1, 0.15, 0.62, 0.62, 0.12), METAL);
    wez(el(x - 7.28, y + 5.7, z - 25.1, 0.2, 0.3, 0.3), AKCENT);
  } else if (wariant === 4 && x > 0) {                  // ciężki: podwójny napierśnik i osłony barków
    wez(pud(x - 6.45, y, z - 21.3, 0.55, 5.4, 3.9, 0.45), KLAPA);
    for (const r of [-1, 1]) {
      wez(sx(el(x - 4.8, y - r * 5.9, z - 25.1, 3.9, 2.8, 2.8), max(abs(y - r * 5.9) - 2.8, z - 27.6), 0.35), KLAPA);
      wez(pud(x - 6.5, y - r * 5.7, z - 25.3, 0.18, 1.2, 0.4, 0.16), METAL);
    }
  }
  // Szelki na barkach, żebrowane
  wez(sx(k0 - 2.05 + 0.16 * sin(x * 3.6 + z * 1.2), max(abs(a - 5.1) - 1.15, 24.4 - z, abs(x) - 4.8), 0.3), KLAPA);
  // Pas: ładownice z przodu i po bokach, z tyłu detonator
  wez(rura(x, y, z - 2.7, 6.15, 8.35, 1.5, 0.4), PAS); for (const u of [-6, -3.6, -1.2, 1.2, 3.6, 6]) if (x > 0) wez(pud(x - 6.35 + abs(u) * abs(u) * 0.045, y - u, z - 2.7, 0.85, 1.02, 1.35, 0.25), PAS);
  wez(pud(x - 0.6, a - 8.3, z - 1.6, 1.7, 1, 2.3, 0.4), PAS);
  wez(kap(x, y, z, [-7.6, -3, 2.9], [-7.6, 3, 2.9], 1.25, 1.25), KOSZULA); for (const r of [-1, 1]) wez(kap(x, y, z, [-7.6, r * 2.6, 2.9], [-7.6, r * 3.5, 2.9], 1.42, 1.42), CIEMNE);
}
function miednicaSzturmowca(x, y, z) {
  W.d = 1e9; const a = abs(y), s = sm(el(x + 0.4, y, z + 0.6, 5.5, 7.4, 5.5), rura(x, y, z - 1, 5, 7, 2.6, 1.5), 2); wez(s, SPODNIE);
  wez(sx(s - 0.95, x > 0 ? max(a - 1.6 - max(0, z + 6) * 0.62, -6.6 - z) : max(a - 2.6 - max(0, z + 6) * 0.55, -6.2 - z), 0.6), KLAPA);
}
function rekaSzturmowca() {
  const zwykla = reka(0.9, 0, 0.35);
  return (x, y, z) => {
    zwykla(x, y, z); if (W.m === KLAPA || W.m === REKAW) W.m = KURTKA;
    const os = min(kap(x, y, z, [0, -0.3, 0], [-0.2, 0, -RAMIE], 3.7, 3.1), kap(x, y, z, [-0.2, 0, -RAMIE], [0, 0, -28.4], 3.1, 2.6));
    wez(sx(el(x, y - 0.1, z + 0.5, 4.8, 4.7, 5.5), max(-1.5 - y - z * 0.25, -4.9 - z, abs(x) - 4.9), 0.7), KLAPA);      // bark
    wez(sx(os - 1.05, max(-11.9 - z - max(0, y) * 0.15, z + 5.6), 0.5), KLAPA);                                             // ramię
    wez(sx(os - 1.1 - 0.35 * st(-23, -19.5, z), max(-27.6 - z, z + 19.4 - max(0, -x) * 0.35), 0.5), KLAPA); wez(sx(os - 1.3, abs(z + 27) - 0.55, 0.2), KLAPA);      // przedramię
    wez(el(x + 2.7, y, z + 15.9, 1.6, 2.1, 2.1), KLAPA);                                                                // łokieć
    wez(sx(el(x - 0.2, y - 0.5, z + 31.7, 2.2, 1.75, 2.4), 0.7 - y, 0.3), KLAPA);                                       // grzbiet dłoni
  };
}
function nogaSzturmowca(x, y, z) {
  W.d = 1e9; const udo = sm(kap(x, y, z, [0, 0, 0], [0.4, 0, -UDO], 4.7, 3.8), kap(x, y, z, [0.2, 0, -UDO], [0, 0, -42], 3.7, 3.2), 2);
  wez(max(sm(udo, el(x + 1, y, z + 28, 3.5, 3.6, 8), 2), -41 - z), SPODNIE);
  wez(sx(udo - 1.15 - 0.3 * st(-9, -4, z), max(-18.4 - z, z + 4.6 - max(-2, min(3, y)) * 0.55), 0.6), KLAPA); wez(sx(udo - 1.4, abs(z + 17.9) - 0.6, 0.2), KLAPA);      // udo
  wez(sx(el(x - 1.9, y, z + 22.6, 3.7, 3.9, 3.4), 1.6 - x, 0.5), KLAPA); wez(pud(x - 5.2, y, z + 22.6, 0.6, 2.1, 1.7, 0.4), KLAPA);                                    // kolano
  const lyd = sm(udo, el(x + 1, y, z + 29.5, 3.8, 3.8, 7), 2);
  wez(sx(lyd - 1.05 - 0.35 * st(1.2, 0, abs(y)) * st(1, 3, x), max(-40.2 - z, z + 26.2 - max(0, -x) * 0.25), 0.6), KLAPA); wez(sx(lyd - 1.3, abs(z + 39.5) - 0.6, 0.2), KLAPA);      // goleń
  const stopa = sm(sm(kap(x, y, z, [-2.2, 0, -45.4], [6.5, 0.5, -46], 3.1, 2.5), kap(x, y, z, [0, 0, -39], [0.2, 0, -45], 3.5, 3.4), 2.2), el(x - 5.5, y - 0.4, z + 45.9, 4, 3.1, 2.6), 1.2);
  wez(max(sx(stopa, -(z + 47.6), 0.3), z + 40) + 0.16 * dzwon(x - 3.2, 0.35), BUTY);
  wez(min(rura(x - 4.4, y - 0.4, z + 47.7, 5, 3.2, 0.85, 0.3), rura(x + 1.6, y, z + 47.5, 3.5, 3, 1.05, 0.3)), PODESZWA);
}
// <<SZTURMOWIEC
function reka(mankiet, naramiennik, ch = 0) {
  return (x, y, z) => {
    W.d = 1e9;
    const fa = 0.28 * sin(z * 1.8 + x * 0.8 + y * 0.6) * (dzwon(z + 16, 4) + 0.7 * dzwon(z + 26, 3)) + 0.16 * sin(z * 1.1 - y * 1.2) * dzwon(z + 5, 5);
    const s = sm(sm(kap(x, y, z, [0, -0.3, 0], [-0.2, 0, -RAMIE], 4, 3.3), kap(x, y, z, [-0.2, 0, -RAMIE], [0, 0, -28.4], 3.3, 2.75), 1.6), el(x, y + 1, z + 0.3, 4.3, 3.9, 4.4), 2);
    wez(max(s, -29.2 - z) + fa + ch, REKAW);
    wez(pud(hypot(x, y) - 2.75, 0, z + 28.2, 0.55, 1, mankiet, 0.35), KLAPA);
    if (naramiennik) wez(pud(y - 4, x, z + 5.5, 0.6, 1.7, 1.7, 0.4), AKCENT);
    // dłoń luźno zgięta, środek chwytu na -31,5
    let d = sm(el(x - 0.3, y, z + 31.8, 2.35, 1.5, 2.6), kap(x, y, z, [0, 0, -28], [0, 0, -31], 1.9, 1.7), 1);
    for (let i = 0; i < 4; i++) { const f = -1.5 + i * 1.05, r = 0.72 - abs(i - 1.4) * 0.05; d = sm(d, min(kap(x, y, z, [f, 0.2, -33.4], [f + 0.25, 0.1, -35.8], r, r), kap(x, y, z, [f + 0.25, 0.1, -35.8], [f + 0.3, -1.3, -37], r, r * 0.85)), 0.45); }
    d = sm(d, kap(x, y, z, [1.6, -0.4, -31.6], [2.9, -1, -34.6], 0.95, 0.75), 0.6); wez(d, DLONIE);
  };
}
// Rękaw pancerny: dwie łuski na barku, łokietnik i karwasz na taśmach. y rośnie na zewnątrz.
function rekaPancerna() {
  const zwykla = reka(1.1, 0);
  return (x, y, z) => {
    zwykla(x, y, z); if (W.m === KLAPA) W.m = REKAW; const os = min(kap(x, y, z, [0, -0.3, 0], [-0.2, 0, -RAMIE], 4, 3.3), kap(x, y, z, [-0.2, 0, -RAMIE], [0, 0, -28.4], 3.3, 2.75));
    const bark = el(x, y + 0.4, z + 0.4, 5.2, 5.1, 5.6); wez(sx(sx(bark, -1.2 - y - z * 0.25, 0.6), max(-3.6 - z, abs(x) - 4.4), 0.7), KLAPA); wez(sx(sx(os - 1.6, 0.6 - y, 0.5), max(abs(z + 5.6) - 2.9, abs(x) - 3.7), 0.6), KLAPA);
    wez(pud(x, y - 4.9, z + 5.4, 1.1, 0.8, 0.9, 0.3), CIEMNE); for (const u of [-10.4, -19.4, -25.2]) wez(sx(os - 0.65, abs(z - u) - 0.7, 0.2), CIEMNE);
    wez(sx(sx(os - 1.05, x + 0.7, 0.5), max(abs(z + 15.6) - 2.7, abs(y) - 2.6), 0.6), KLAPA); wez(sx(sx(os - 1.25, 0.2 - y, 0.5), max(abs(z + 22.6) - 4.6, abs(x) - 2.9 + abs(z + 22.6) * 0.1), 0.6), KLAPA);
  };
}
function rekaOficera() {                                  // naramiennik z dwóch łusek, taśma i karwasz dookoła przedramienia
  const zwykla = reka(1.1, 0);
  return (x, y, z) => {
    zwykla(x, y, z); if (W.m === KLAPA) W.m = DLONIE; const os = min(kap(x, y, z, [0, -0.3, 0], [-0.2, 0, -RAMIE], 4, 3.3), kap(x, y, z, [-0.2, 0, -RAMIE], [0, 0, -28.4], 3.3, 2.75));
    wez(sx(sx(el(x, y + 0.2, z + 0.6, 5.7, 5.6, 6.2), -1.6 - y - z * 0.3, 0.5), max(-4.6 - z - max(0, 2.5 - abs(x)) * 0.35, abs(x) - 5), 0.6) + 0.3 * dzwon(x, 0.4), KLAPA);
    wez(sx(os - 1.7 - 0.25 * st(1.5, 3, y), max(-0.6 - y, -10.6 - z + abs(x) * 0.55, z + 3.4, abs(x) - 4.6), 0.5), KLAPA); wez(sx(os - 0.6, abs(z + 11.4) - 0.8, 0.2), CIEMNE);
    wez(sx(os - 0.85 - 0.4 * st(0.8, 1.5, y) * st(2.1, 1.5, abs(x)), max(-27.6 - z, z + 17.2 + max(0, -y) * 0.3), 0.5) + (y < 0 ? 0.35 * dzwon(x, 0.4) : 0), KLAPA);
  };
}
function rekaDamska() {                                   // dwie łuski i karwasz ze złoconą krawędzią, złoty łokietnik
  const zwykla = reka(1.1, 0, 0.5);
  return (x, y, z) => {
    zwykla(x, y, z); if (W.m === KLAPA) W.m = REKAW; const os = min(kap(x, y, z, [0, -0.3, 0], [-0.2, 0, -RAMIE], 3.6, 2.9), kap(x, y, z, [-0.2, 0, -RAMIE], [0, 0, -28.4], 2.9, 2.4));
    plyta(el(x, y + 0.7, z + 0.2, 4.9, 4.9, 5.3), max(-1 - y - z * 0.3, -3.4 - z + abs(x) * 0.25, abs(x) - 4.5), 0.4); plyta(os - 1.75, max(0.4 - y, -8.2 - z + abs(x) * 0.5, z + 3.2, abs(x) - 3.8), 0.4);
    for (const u of [-10.6, -19.2, -25.4]) wez(sx(os - 0.65, abs(z - u) - 0.65, 0.2), CIEMNE); wez(el(x + 1.9, y, z + 15.8, 2.3, 2.6, 3), METAL);
    plyta(os - 1.2, max(0.1 - y, abs(z + 23) - 5 + abs(x) * 0.35, abs(x) - 3.1), 0.4);
  };
}
// Portret w tych samych współrzędnych co pozostałe głowy. Oś X biegnie do przodu.
function glowaPortretowa(p) {
  return (x, y, z) => {
    W.d = 1e9;
    const ce = p.cechy;
    if (ce) { y /= ce.szerokosc; z /= 1 + (ce.wysokosc - 1) * st(-11, -6, z); }
    const kobieta = p.plec === 'k', a = abs(y), b = p.szczeka, c = p.broda, n = p.nos, przes = p.asymetria;
    const yy = y - przes * 0.22, u = abs(yy), eye = u - (ce?.oczy || 0), ew = 1 + (ce?.oczy || 0) * 0.9;
    let s = sm(el(x + 0.9, y, z - 2, 6.7, 5.5, 6), el(x - 1.3, y, z + 2, 4.8, 4.5 * b, 6.1), 2);
    s = sm(s, el(x - 2.1, y, z + 3.8, 4.1, 4.05 * b, 3.8), 1.25);
    s = sm(s, el(x - 3.5, yy, z + 6.1, 2.2 * c, 2.25 * c, kobieta ? 1.55 : 1.7), 1.55);
    // Pionowy dołek i płytka bruzda na brodzie.
    if (!kobieta) s = sx(s, 0.28 - hypot((x - 6.22) * 1.4, yy * 1.8, (z + 6.35) * 0.65), 0.18);
    s = sm(s, kap(x, a, z, [2.4, 3.8 * b, -4.8], [3.7, 1.8, -6.2], kobieta ? 0.72 : 1.05, kobieta ? 0.88 : 1.15), 0.75);
    s = sm(s, kap(x, a, z, [3.6, 2.9 * b, kobieta ? -0.75 : -1.1], [1.6, 4 * b, -0.4], (kobieta ? 1.3 : 1.2) * p.policzki, 1), 1.1);
    s = sm(s, kap(x, a, z, [5.3, 0.6, 2.1], [4.5, 3.3, 1.9], kobieta ? 0.59 : 0.78, kobieta ? 0.48 : 0.58), 0.9);
    s = sx(s, 1.38 - hypot((x - 6.45) * 0.9, (eye - 2.2) * 0.8 / ew, z - 0.45), 0.85);
    s = sm(s, kap(x, yy, z, [5.65, 0, 1.25], [7.05 + (n - 1), 0, -1.55], 0.43, 0.72 * n), 0.68);
    s = sm(s, hypot(x - 6.25, u - 0.78 * n, z + 1.85) - 0.51, 0.48);
    s = sm(s, sx(el(x + 0.5, a - 5.45 * b, z + 0.3, 1.4, 0.75, 2), 0.55 - hypot(x - 0.1, a - 6.15 * b, z + 0.2), 0.4), 0.5);
    s = sm(s, kap(x, y, z, [-1.6, 0, -5], [-2, 0, -12], 3.1, 3.3), 2);
    s += st(3.5, 5, x) * 0.065 * (dzwon(z - 3.8 + y * y * 0.025, 0.16) + dzwon(z - 4.65 + y * y * 0.025, 0.15)) * dzwon(y, 3.3);
    s += st(4.5, 5.5, x) * 0.09 * dzwon(u - (1.1 + max(0, -z - 2) * 0.42), 0.23) * dzwon(z + 3.35, 1.2);
    const brew = x > 3.6 && u > 0.85 && u < 3.75 && abs(z - 2.4 + (u - 2.3) ** 2 * 0.14 + przes * yy * 0.06 - (ce?.brwi || 0) * (u - 2.3)) < (kobieta ? 0.29 : 0.39);
    wez(s, brew ? WLOSY : SKORA);
    const oko = hypot(x - 4.15, (eye - 2.15) / ew, z - 0.5) - 1.5;
    wez(oko, hypot(eye - 2.15, z - 0.47) < 0.32 ? CIEMNE : hypot(eye - 2.15, z - 0.47) < 0.62 ? AKCENT : OKO);
    wez(sx(hypot(x - 4.15, (eye - 2.15) / ew, z - 0.5) - 1.66, 1.12 - (eye - 2.2) ** 2 * 0.18 - z, 0.12), SKORA);
    wez(sx(hypot(x - 4.15, (eye - 2.15) / ew, z - 0.5) - 1.66, z + 0.22 + (eye - 2.2) ** 2 * 0.15, 0.12), SKORA);
    if (p.plec === 'k') {
      const powieka = 1.13 - (eye - 2.2) ** 2 * 0.18;
      wez(max(s - 0.09, abs(z - powieka) - 0.13, abs(eye - 2.25) - 1.25, 4.8 - x), CIEMNE);
    }
    const mz = z + 4.1 - przes * p.usmiech * yy * 0.34, mw = ce?.usta || 1;
    wez(sm(el(x - 6.27, yy, mz, 0.42, 1.65 * mw, kobieta ? 0.42 : 0.34), el(x - 6.25, yy, mz + 0.54, 0.38, 1.3 * mw, kobieta ? 0.39 : 0.32), 0.15), USTA);
    wez(max(s - 0.08, abs(mz - 0.26) - 0.12, abs(yy) - 1.48 * mw, 5.9 - x), CIEMNE);
    // Niewielka blizna po lewej stronie brody.
    if (p.plec !== 'k') wez(kap(x, y, z, [5.15, -1.45, -5.75], [5.1, -1.12, -6.7], 0.13, 0.09), USTA);
    // Faliste, zaczesane włosy z dłuższymi pasmami przy karku.
    const fala = 0.045 * sin(y * 4.2 + sin(x * 1.1) * 1.6 + z * 0.8) + 0.12 * sin(y * 1.5 + x * 0.7 + z * 0.5);
    const linia = 5.2 + (x - 6) * 0.83 - max(0, a - 3.9) * 0.85 + sin(y * p.przedzialek * 0.75) * 0.65 + y * 0.12;
    const fryz = ce?.fryzura || 'dlugie';
    if (['dlugie', 'falowane', 'bob', 'grzywka', 'kok', 'warkocz', 'afro'].includes(fryz)) {
      const fal = fryz === 'falowane' || fryz === 'warkocz';
      const ruch = fala + (fal ? 0.22 * sin(z * 1.7 + y * 2.5 + x) : 0);
      if (fryz === 'afro') {
        const lok = 0.45 * sin(x * 3.2 + sin(y * 3.5)) * cos(z * 3.6 - y * 2.2);
        wez(sx(el(x + 1.8, y, z - 2.0, 8.3, 7.5, 8.8) + lok, (linia - z - 1) * 0.7, 0.6), WLOSY);
        wez(sx(el(x + 4.8, y, z + 2.6, 4.6, 6.8, 8.5) + lok, x - 1.8, 0.6), WLOSY);
      } else {
      wez(sx(el(x + 1.3, y, z - 2.6, 7.3, 6.05, 6.5) + fala, (linia - z) * 0.74, 0.5), WLOSY);
      if (fryz === 'kok' || fryz === 'warkocz') {
        wez(sx(el(x + 3.8, y, z + 0.2, 4.0, 5.8, 6.8) + ruch, x - 1.2, 0.8), WLOSY);
        if (fryz === 'kok') wez(el(x + 7.4, y - 0.6, z - 7.0, 3.8, 3.7, 3.9) + ruch, WLOSY);
        else {
          wez(kap(x, y, z, [-4.8, -4.5, -3.2], [0.9, -5.7, -13.1], 0.83, 0.42) + ruch * 0.4, WLOSY);
          for (let i = 0; i < 7; i++) {
            const zz = -3.2 - i * 1.55, xx = -4.8 + i * 0.95, yy = -4.5 - i * 0.20;
            wez(el(x - xx, y - yy - (i % 2 ? 0.45 : -0.45), z - zz, 1.1 - i * 0.07, 1.15 - i * 0.07, 1.35) + ruch * 0.5, WLOSY);
          }
        }
      } else {
        const bob = fryz === 'bob' || fryz === 'grzywka', koniec = bob ? 0.72 : p.dlugosc;
        wez(sx(sm(el(x + 3.5, y, z + 1.5, 4.6, 6.45, 8.4 * koniec), el(x + 4.3, y, z + 6.6 * koniec, 3.2, 5.5, 5.1 * koniec), 2) + ruch, x - 1.2, 0.8), WLOSY);
        wez(kap(x, a, z, [3.1, 4.4, 5], [1.5, 5.55, -5.1 * koniec], 1.35, 0.86) + ruch, WLOSY);
        if (fryz === 'grzywka') wez(sx(el(x - 5.25, y, z - 3.65, 1.3, 4.3, 2.35) + ruch, 1.65 + y * 0.05 - z, 0.35), WLOSY);
      }
      }
    } else if (fryz === 'lyse') {
      wez(sx(el(x + 1.3, y, z - 2.6, 6.8, 5.65, 6.1), max(x + 1.6, z - 3.1), 0.7), WLOSY);
    } else {
      const loki = fryz === 'loki', zaczes = fryz === 'zaczes';
      const faktura = loki ? 0.32 * sin(y * 3.8 + sin(z * 2.8)) * cos(x * 3.5 - z * 2.4) + 0.18 * cos(z * 4.1 + y * 2.1) : fala * (zaczes ? 1.5 : 0.4);
      wez(sx(el(x + 1.1, y - (zaczes ? 0.45 : 0), z - (loki ? 3.0 : 2.35), loki ? 7.5 : 7.05, loki ? 6.6 : 5.75, loki ? 7.2 : zaczes ? 6.8 : 6.05) + faktura, (linia + (zaczes ? y * 0.38 : 0) - z) * 0.74, 0.45), WLOSY);
      wez(sx(el(x + 3.2, y, z + 0.5, 4.2, 5.9, 6.5) + faktura, x - 1.6, 0.5), WLOSY);
    }
    if (ce?.zarost) {
      const level = ce.zarost, granica = -3.5 + max(0, a - 1.6) * 0.50;
      const granicaFali = granica + 0.10 * sin(y * 12 + x * 4) + 0.08 * sin(y * 5 - z * 3);
      wez(max(s - (level === 1 ? 0.03 : 0.20), z - granicaFali, -8.1 - (level - 1) * 0.8 - z, 1.3 - x), level < 3 ? METAL : WLOSY);
      if (level >= 2) wez(kap(x, a, z, [6.45, 0.15, -3.25], [6.2, 1.8, -3.75], 0.28, 0.22), WLOSY);
      if (level === 3) wez(sm(el(x - 4.8, y, z + 7.1, 1.75, 3.45, 2.5), kap(x, a, z, [3.6, 3.8, -4.7], [4.3, 1.9, -8.1], 0.85, 1.2), 0.7) + fala * 1.5, WLOSY);
    }
  };
}
// Głowa: środek czaszki w zerze, szyja schodzi w kołnierz.
function glowa({ wlosy = 'krotkie', broda = 0, kobieta: kb = 0 }) {
  return (x, y, z) => {
    W.d = 1e9; const a = abs(y);
    let s = sm(el(x + 0.9, y, z - 2, 6.7, 5.5, 6), el(x - 1.3, y, z + 2, 4.8, 4.5 - kb * 0.35, 6.1), 2);
    s = sm(s, el(x - 3.5, y, z + 6.1, 2.2 - kb * 0.3, 2.2 - kb * 0.5, 1.7), 1.8); s = sm(s, kap(x, a, z, [3.6, 2.9, -1.1], [1.6, 4, -0.4], 1.2, 1), 1.4);
    s = sm(s, kap(x, a, z, [5.3, 0.6, 2], [4.5, 3.1, 1.9], 0.75 - kb * 0.2, 0.6), 1); s = sx(s, 1.35 - hypot((x - 6.5) * 0.9, (a - 2.2) * 0.8, z - 0.45), 0.9);
    s = sm(s, kap(x, a, z, [5.7, 0, 1.2], [7.1 - kb * 0.3, 0, -1.5], 0.45, 0.72), 0.7); s = sm(s, hypot(x - 6.2, a - 0.75, z + 1.85) - 0.5, 0.5);
    s = sm(s, sx(el(x + 0.5, a - 5.5, z + 0.3, 1.4, 0.75, 2), 0.55 - hypot(x - 0.1, a - 6.2, z + 0.2), 0.4), 0.5);
    s = sm(s, kap(x, y, z, [-1.6, 0, -5], [-2, 0, -12], 3.1 - kb * 0.4, 3.3 - kb * 0.3), 2);
    const brew = x > 3.6 && a > 0.9 && a < 3.7 && abs(z - 2.35 + (a - 2.4) * (a - 2.4) * 0.13) < 0.42 - kb * 0.14; wez(brew ? s - 0.1 : s, brew ? WLOSY : SKORA);
    wez(hypot(x - 4.15, a - 2.15, z - 0.5) - 1.5, hypot(a - 2.15, z - 0.45) < 0.62 ? CIEMNE : OKO);
    wez(sx(hypot(x - 4.15, a - 2.15, z - 0.5) - 1.66, 0.95 - (a - 2.2) * (a - 2.2) * 0.16 - z, 0.12), kb ? CIEMNE : SKORA);
    wez(sm(el(x - 5.55, y, z + 3.95, 0.75, 1.65, 0.36), el(x - 5.5, y, z + 4.6, 0.75, 1.3, 0.45), 0.18), USTA);
    const zm = 0.16 * sin(y * 4.2 + sin(x * 1.1) * 1.6 + z * 0.8) + 0.12 * sin(x * 2.3 + z * 1.7);
    if (wlosy !== 'lysy') {
      const gr = wlosy === 'krotkie' ? 0 : 0.35, linia = 5.3 + (x - 6) * 0.9 - (a > 4 ? (a - 4) * 0.8 : 0) + (wlosy === 'krotkie' ? 0.35 * sin(y * 1.1 + 0.6) : 0);
      wez(sx(el(x + 1.3, y, z - 2.6, 7.2 + gr, 6 + gr, 6.5 + gr) + zm, (linia - z) * 0.74, 0.5), WLOSY);
      if (wlosy === 'krotkie') wez(el(x - 3.1, y + 0.8, z - 6.6, 3, 3.8, 1.8) + zm, WLOSY);
      if (wlosy === 'dlugie') { wez(sx(sm(el(x + 3.2, y, z + 1.5, 4.6, 6.6, 8.4), el(x + 4, y, z + 8, 3.1, 5.6, 5.4), 2) + zm, x - 1.2, 0.8), WLOSY); wez(kap(x, a, z, [3.2, 4.4, 5], [1.6, 5.9, -5.5], 1.5, 0.9) + zm, WLOSY); }
      if (wlosy === 'kok') wez(hypot(x + 8, y, z - 3.4) - 2.9 + zm, WLOSY);
    } else wez(sx(sx(el(x + 1, y, z - 1.4, 6.95, 5.85, 5.4) + zm * 0.5, z - 2.4, 0.4), x - (z < -1 ? -0.8 : 1.2), 0.4), WLOSY);
    if (broda) wez(sx(sx(sm(el(x - 2.6, y, z + 5.6, 4.1, 4.5, 3.8 + broda * 0.5), kap(x, a, z, [5.9, 0.3, -2.95], [4.6, 2.6, -4.2], 0.6, 0.55), 0.7) + zm, 0.95 - hypot(x - 6, y * 0.5, z + 4.3), 0.3), z + 2.4 - (a > 3.4 ? 2.4 : 0), 0.4), WLOSY);
  };
}


// SHISTAVANEN>>
// Shistavanen: całe ciało z modelu (strój „shistavanen”): futro na rękach i karku, wilcze nogi z łapami, ogon, skórzana tunika bez rękawów z pasem z szarfy,
// karwasze, szerokie spodnie do pół łydki. Głowa wilka (glowaWilka) jest częścią stroju i obraca się z kośćmi głowy. Barwy futra z GLOWY.shistavanen.
const futro = (x, y, z) => 0.085 * sin(x * 4.1 + y * 3.3 + sin(z * 0.7) * 2) + 0.065 * sin(y * 5.3 - x * 2.9 + sin(z * 1.1 + x) * 2) + 0.045 * sin(z * 2.3 + x * 1.1 - y * 0.7);      // pasma futra biegną z góry na dół
TULOWIE.wilk = (x, y, z) => {
  const a = abs(y), f = futro(x, y, z), k = korpus(x, y, z, 0.1), t = korpus(x, y, z, 0.6) + faldy(x, y, z) * 1.2, v = x > 0 ? (16 + abs(y - 0.7) * 1.45 - z) * 0.7 : 9;
  wez(k + f * 0.9, SKORA);                                                                   // futro widać w dekolcie i przy pachach
  wez(max(t, -1 - z, -v, a - 9.3 + max(0, 24 - z) * 0.1), KURTKA);                           // tunika założona na zakładkę, bez rękawów
  wez(max(t - 0.22, abs(v) - 0.5, -x, z - 31), KLAPA); wez(max(t - 0.2, abs(a - 9.3 + max(0, 24 - z) * 0.1) - 0.45, 17 - z), KLAPA);      // lamówki dekoltu i pach
  wez(max(korpus(x, y, z, 1.25) + faldy(x, y, z) * 0.5 + 0.1 * sin(z * 5 + y * 1.3), abs(z - 4.2) - 1.9), PAS);                          // szarfa
  wez(el(x - 6.4, y + 2.6, z - 3.9, 1, 1.35, 1.15), PAS);                                     // węzeł i zwisające końce
  for (const [u, d] of [[2.2, 0], [3.4, 0.8]]) wez(pud(x - 6.3 + d * 0.3, y + u + (z - 2) * 0.06, z + 1.6 + d, 0.28, 0.65, 3.6 - d, 0.22), PAS);
};
function miednicaWilka(x, y, z) {
  W.d = 1e9; const a = abs(y), f = futro(x, y, z);
  wez(sm(el(x + 0.4, y, z + 0.6, 5.8, 7.6, 5.6), rura(x, y, z - 1, 5.3, 7.3, 2.6, 1.5), 2), SPODNIE);
  const r = 1 + max(0, 2 - z) * 0.045, q = (hypot((x + 0.3) / (6.4 * r), y / (8.4 * r)) - 1) * 6.5, dol = -10.5 - (x > 0 ? max(0, 2.6 - abs(y + 1.4)) * 1.3 : 0) + 0.45 * sin(y * 2.3 + x) + 0.3 * sin(y * 5.1 - x * 2.2);
  wez(sx(abs(q + 0.35) - 0.38 + 0.12 * sin(y * 1.7 + z * 0.9), max(z - 3, dol - z), 0.25), KURTKA);      // poły tuniki z postrzępionym brzegiem
  const A = [-5, 0, -1.5], B = [-8.6, 0.5, -10.5], C = [-9.2, 1.1, -21];                     // ogon: krzaczasty, ciemny na końcu
  wez(sm(kap(x, y, z, A, B, 1.5, 2.7), kap(x, y, z, B, C, 2.7, 0.5), 2) + f * 2 + 0.22 * sin(z * 3.1 + a * 4 + x * 2), z < -16 ? WLOSY : SKORA);
}
function nogaWilka(x, y, z) {
  W.d = 1e9; const f = futro(x, y, z), fa = 0.35 * sin(z * 1.5 + x * 0.8 + y * 0.6) * dzwon(z + 27, 5) + 0.25 * sin(z * 0.9 - x + y) * dzwon(z + 8, 7);
  const udo = sm(kap(x, y, z, [0, 0, 0], [0.4, 0, -UDO], 5.3, 4.7), kap(x, y, z, [0.4, 0, -UDO], [0.2, 0, -30], 4.7, 4.5), 2);
  wez(max(udo + fa, -31 - z), SPODNIE); wez(max(udo - 0.05 + 0.1 * sin(y * 3 + x * 2), abs(z + 30.2) - 0.9), KLAPA);      // podwinięta nogawka
  const H = [-2.4, 0, -39.6], S = [1.6, 0, -45.6];                                             // staw skokowy cofnięty, śródstopie, łapa
  let n = sm(kap(x, y, z, [0.2, 0, -25], H, 3.4, 2.2), kap(x, y, z, H, S, 2.1, 1.8), 1.2); n = sm(n, el(x - 3.8, y, z + 46.8, 3.1, 2.6, 1.5), 1.2);
  wez(max(n + f * 0.9, z + 28), z > -43 ? SKORA : WLOSY);
  for (const p of [-1.75, -0.6, 0.6, 1.75]) { wez(kap(x, y, z, [4.4, p, -47], [7, p * 1.15, -47.4], 0.85, 0.7) + f * 0.3, WLOSY); wez(kap(x, y, z, [7.1, p * 1.15, -47.3], [8.3, p * 1.2, -48.1], 0.38, 0.07), CIEMNE); }
}
function rekaWilka() {
  const zwykla = reka(1.2, 0);
  return (x, y, z) => {
    zwykla(x, y, z); W.d += futro(x, y, z) * (z > -28.5 ? 1 : 0.35); W.m = W.m === DLONIE ? WLOSY : SKORA;
    const os = kap(x, y, z, [-0.2, 0, -RAMIE], [0, 0, -28.4], 3.3, 2.75);
    wez(sx(os - 0.6, abs(z + 23.5) - 4.3, 0.3), PAS); for (const u of [-20, -27]) wez(sx(os - 0.8, abs(z - u) - 0.35, 0.15), KLAPA);      // karwasz na rzemieniach
    for (let i = 0; i < 4; i++) { const f = -1.5 + i * 1.05 + 0.3; wez(kap(x, y, z, [f, -1.2, -37], [f + 0.05, -2.2, -37.7], 0.33, 0.06), CIEMNE); }      // pazury
    wez(kap(x, y, z, [2.9, -1, -34.6], [3.4, -1.7, -35.6], 0.33, 0.06), CIEMNE);
  };
}
// <<SHISTAVANEN
// Głowa Shistavanena: szeroka czaszka, krótszy mocny pysk z nosem, wyszczerzone zęby i kły, uszy wilka, gęsta grzywa wokół twarzy i na karku. Materiały: SKORA futro, WLOSY ciemne futro,
// USTA jasne futro (spód pyska, wnętrze ucha), CIEMNE nos, wargi i źrenice, OKO bursztynowa tęczówka, AKCENT zęby. Środek czaszki w zerze, x przód, y prawo, z góra.
function glowaWilka() {
  const ucho = (x, a, z) => {                            // trójkątne ucho: stożek spłaszczony do płyty, wnętrze z przodu
    const B = [-0.8, 3.9, 4.6], T = [-2.2, 6.1, 10], o = jed(roz(T, B)), q = [x - B[0], a - B[1], z - B[2]], L = dlug(roz(T, B)), t = max(0, min(1, dot(q, o) / L)), r = 2.7 * (1 - t) ** 0.85 + 0.12;
    const n0 = [0.86, 0.5, 0], n = jed(add(n0, o, -dot(n0, o))), g = dot(q, n), w = add(q, n, -g), bok = dlug(add(w, o, -dot(w, o)));
    return [max(bok - r, abs(g) - 0.8 * (1 - t * 0.65), -dot(q, o) - 0.3, dot(q, o) - L), g, bok / r, t];
  };
  return (x, y, z) => {
    W.d = 1e9; const a = abs(y), f = futro(x, y, z);
    let s = sm(el(x + 0.8, y, z - 1.2, 6.6, 6, 5.8), el(x - 1.2, y, z + 2.2, 5.2, 5.5, 4.6), 2.2);
    s = sm(s, kap(x, a, z, [5.4, 2.4, 2.3], [3.8, 4.6, 1.8], 1.15, 0.9), 1.2);                // ciężkie łuki brwiowe
    const nosG = kap(x, y * 1.12, z, [3.4, 0, -0.3], [10.1, 0, -1.3], 3.3, 1.75), zuchwa = kap(x, y * 1.1, z, [2.6, 0, -3.6], [8.9, 0, -4.4], 2.4, 1.25);
    s = sm(s, sx(nosG, a * 0.5 + z - 1.9 + (x - 3) * 0.1, 0.8), 1.6); s = sm(s, zuchwa, 0.9);
    s = sm(s, kap(x, y, z, [-1.7, 0, -4.5], [-2.3, 0, -12], 3.6, 3.8), 2.2);               // szyja
    s = sx(s, 0.85 - hypot(x - 5.35, (a - 2.45) * 0.9, z - 0.9), 0.45);                    // oczodół
    const lw = -2.95 - (x - 5) * 0.09 + 0.25 * sin(x * 2.2), warga = x > 4.4 && abs(z - lw) < 0.34 && a < 2.7 - (x - 4.4) * 0.12;
    const spod = (z < -3.4 - (x - 4) * 0.06 && x > 2) || (x > 6.3 && a < 1.1 && z < -0.6), maska = x > 3.2 && a < 1.6 - (x - 3) * 0.05 && z > -1.4;
    const fu = s + f * (x > 6.5 ? 0.25 : 0.8);
    wez(warga ? fu - 0.08 : fu, warga ? CIEMNE : spod ? USTA : maska || z > 3.6 - x * 0.1 ? WLOSY : SKORA);
    wez(el(x - 10.55, y, z + 1.05, 1.15, 1.45, 0.95) - 0.03 * sin(a * 9), CIEMNE);             // nos
    for (let u = 5.4; u < 9.6; u += 0.75) { const yy = 2.45 - (u - 4.4) * 0.12 - 0.25, zz = -2.95 - (u - 5) * 0.09; for (const sg of [-1, 1]) wez(kap(x, y, z, [u, sg * yy, zz + 0.25], [u + 0.05, sg * yy * 1.02, zz - 0.35], 0.22, 0.05), AKCENT); }      // zęby
    for (const [k, d] of [[8.9, 1.35], [6.4, 1.95]]) for (const sg of [-1, 1]) wez(kap(x, y, z, [k, sg * d, -2.6], [k + 0.08, sg * d * 0.94, -4.1], 0.34, 0.05), AKCENT);      // kły
    const oc = [5.05, 2.5, 0.85], dv = jed([0.85, 0.5, 0.05]), v = [x - oc[0], a - oc[1], z - oc[2]], ds = dot(v, dv), bk = dlug(add(v, dv, -ds));
    wez(hypot(...v) - 0.78, ds > 0.45 && bk < 0.46 ? (bk < 0.2 ? CIEMNE : OKO) : CIEMNE);
    wez(sx(hypot(...v) - 0.92, z - oc[2] - 0.22 + (a - oc[1]) * 0.15, 0.15), WLOSY);          // powieka
    const [du, g, bok, t] = ucho(x, a, z), wn = g > 0.1 && bok < 0.7 && t < 0.85; wez(wn ? sx(du, 0.5 - g - (0.7 - bok) * 0.6, 0.2) : du + f * 0.4, wn ? USTA : WLOSY);
    const gr = sx(el(x + 1.6, y, z + 2.8, 6, 7.6 + 0.6 * st(-5, 3, -z), 7.2) + f * 1.7, max(x - 3.4 + (z + 2) * 0.32, z - 3.8 + max(0, x + 3) * 0.12), 0.8);
    wez(gr, z < -5 && x > -1 ? USTA : z > 0 || x < -3 ? WLOSY : SKORA);                       // grzywa wokół twarzy i na karku
  };
}

// ---------- Siatka z pola (surface nets) ----------
// wagi(z) → [kość a, kość b, waga b]. Wierzchołek: pozycja, normalna, zacienienie, materiał, kości.
function siatka(pole, [x0, x1, y0, y1, z0, z1], h, wagi, malowanie = null) {
  const nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1, nz = Math.ceil((z1 - z0) / h) + 1, D = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
  const F = (x, y, z) => { W.d = 1e9; pole(x, y, z); return W.d; };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const d = F(x0 + i * h, y0 + j * h, z0 + k * h); D[id(i, j, k)] = d;
    for (let sk = Math.floor(abs(d) / h * 0.45) - 1; sk > 0 && i + 1 < nx; sk--) { i++; D[id(i, j, k)] = d > 0 ? 1 : -1; }      // daleko od powierzchni wystarczy znak
  }
  const V = [], I = [], nr = new Int32Array(nx * ny * nz).fill(-1);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let c = 0; c < 8; c++) if (D[id(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))] < 0) m |= 1 << c;
    if (!m || m === 255) continue;
    let ax = 0, ay = 0, az = 0, n = 0;
    for (let c = 0; c < 8; c++) for (const o of [1, 2, 4]) if (!(c & o) && (m >> c & 1) !== (m >> (c | o) & 1)) {
      const a = D[id(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))], q = c | o, b = D[id(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))], t = a / (a - b);
      ax += (c & 1) + (o === 1 ? t : 0); ay += (c >> 1 & 1) + (o === 2 ? t : 0); az += (c >> 2) + (o === 4 ? t : 0); n++;
    }
    let p = [x0 + (i + ax / n) * h, y0 + (j + ay / n) * h, z0 + (k + az / n) * h]; const E = h * 0.35;
    const N = jed([F(p[0] + E, p[1], p[2]) - F(p[0] - E, p[1], p[2]), F(p[0], p[1] + E, p[2]) - F(p[0], p[1] - E, p[2]), F(p[0], p[1], p[2] + E) - F(p[0], p[1], p[2] - E)]);
    p = add(p, N, -max(-h * 0.5, min(h * 0.5, F(...p)))); F(...p); const mat = malowanie ? malowanie(p, W.m) : W.m;
    let ao = 1; for (const q of [0.8, 2, 4]) ao -= max(0, q - F(...add(p, N, q))) / q * 0.24;
    nr[id(i, j, k)] = V.length / 11; V.push(...p, ...N, ao, mat, ...wagi(p[2]));
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = D[id(i, j, k)] < 0;
    for (const [di, dj, dk, u, v] of [[1, 0, 0, [0, 1, 0], [0, 0, 1]], [0, 1, 0, [0, 0, 1], [1, 0, 0]], [0, 0, 1, [1, 0, 0], [0, 1, 0]]]) {
      if (a === D[id(i + di, j + dj, k + dk)] < 0) continue;
      const q = (s, t) => nr[id(i - u[0] * s - v[0] * t, j - u[1] * s - v[1] * t, k - u[2] * s - v[2] * t)], c = [q(0, 0), q(1, 0), q(1, 1), q(0, 1)]; if (min(...c) < 0) continue;
      I.push(c[0], c[1], c[2], c[0], c[2], c[3]);
    }
  }
  return { V: new Float32Array(V), I: new Uint32Array(I) };
}

const kamuflaz = (wariant) => (p, material) => {
  if (material !== KLAPA) return material;
  const [x, y, z] = p, q = wariant * 1.73;
  const n = sin(x * 0.46 + sin(y * 0.31 + z * 0.18 + q) * 1.65 + q) + 0.72 * sin(y * 0.63 - z * 0.28 + x * 0.17 - q * 1.4);
  return n > 1.13 ? AKCENT : n < -1.13 ? PODESZWA : material;
};
// ---------- Stroje z 13|12|16 ----------
const K = (r, g, b, s = 0.08) => [r / 255, g / 255, b / 255, s];
const REKAWICE = K(52, 46, 42, 0.25);
export const STROJE = {
  mundur_ochrony: { nazwa: 'Mundur ochrony', kroj: 'mundur', buty: 1, gora: K(92, 96, 105), klapa: K(64, 67, 76), dol: K(38, 39, 45), but: K(26, 26, 30, 0.5), pas: K(24, 24, 28, 0.45), dlon: K(34, 34, 39, 0.3), akcent: K(214, 220, 228, 0.7) },
  kombinezon_mechanika: { nazwa: 'Mechanik', kroj: 'kurtka', buty: 1, gora: K(112, 120, 70), klapa: K(84, 90, 50), dol: K(76, 82, 98), but: K(42, 38, 38, 0.35), pas: K(110, 72, 42, 0.3), dlon: K(118, 80, 48, 0.2) },
  barman: { nazwa: 'Barman', kroj: 'kamizelka', buty: 0, gora: K(46, 47, 54, 0.12), klapa: K(30, 31, 36, 0.3), koszula: K(232, 232, 228), rekaw: 'koszula', dol: K(36, 37, 43), but: K(22, 22, 26, 0.6), pas: K(22, 22, 26, 0.4), dlon: K(205, 160, 128), gole: 1, akcent: K(30, 30, 34, 0.3) },
  krupier: { nazwa: 'Krupier', kroj: 'kamizelka', buty: 0, gora: K(206, 156, 52, 0.4), klapa: K(168, 120, 34, 0.45), koszula: K(46, 47, 53), rekaw: 'koszula', dol: K(36, 37, 43), but: K(22, 22, 26, 0.6), pas: K(22, 22, 26, 0.4), dlon: K(234, 232, 226), akcent: K(206, 156, 52, 0.4) },
  kurtka_technika: { nazwa: 'Technik', kroj: 'technik', buty: 1, gora: K(176, 180, 186), klapa: K(228, 172, 44), dol: K(48, 62, 112), but: K(30, 30, 35, 0.4), pas: K(38, 40, 48, 0.35), dlon: REKAWICE, akcent: K(90, 220, 190, 0.6), naramiennik: 1 },
  koszula_kremowa: { nazwa: 'Kremowa koszula', kroj: 'koszula', buty: 1, gora: K(226, 216, 186), klapa: K(206, 194, 162), dol: K(78, 56, 42), but: K(72, 46, 32, 0.4), pas: K(92, 58, 36, 0.35), dlon: REKAWICE, akcent: K(120, 96, 66, 0.3) },
  tunika_biala: { nazwa: 'Biała tunika', kroj: 'tunika', buty: 1, gora: K(226, 218, 196), klapa: K(204, 192, 164), koszula: K(170, 156, 130), dol: K(92, 70, 52), but: K(78, 54, 38, 0.35), pas: K(96, 64, 42, 0.3), dlon: K(76, 54, 40, 0.25) },
  kurtka_granatowa: { nazwa: 'Granatowa kurtka', kroj: 'rozpieta', buty: 1, gora: K(52, 88, 148), klapa: K(38, 64, 112), koszula: K(188, 182, 166), dol: K(172, 144, 102), but: K(88, 56, 36, 0.4), pas: K(82, 52, 34, 0.35), dlon: REKAWICE },
  kurtka_bordowa: { nazwa: 'Bordowa kurtka', kroj: 'kurtka', buty: 1, gora: K(138, 38, 42, 0.18), klapa: K(98, 26, 32, 0.18), dol: K(142, 146, 154), but: K(28, 28, 32, 0.5), pas: K(34, 32, 34, 0.4), dlon: REKAWICE },
  kurtka_oliwkowa: { nazwa: 'Oliwkowa kurtka', kroj: 'kurtka', buty: 1, gora: K(94, 102, 62), klapa: K(70, 76, 44), dol: K(86, 90, 106), but: K(84, 52, 36, 0.4), pas: K(70, 46, 32, 0.35), dlon: REKAWICE },
  kurtka_pomaranczowa: { nazwa: 'Pomarańczowa kurtka', kroj: 'kurtka', buty: 1, gora: K(222, 104, 34), klapa: K(168, 72, 24), dol: K(70, 80, 112), but: K(32, 32, 37, 0.45), pas: K(50, 44, 42, 0.35), dlon: REKAWICE },
  kurtka_rozpieta: { nazwa: 'Rozpięta kurtka', kroj: 'rozpieta', buty: 1, gora: K(150, 78, 46, 0.2), klapa: K(112, 54, 32, 0.2), koszula: K(202, 196, 180), dol: K(96, 78, 60), but: K(52, 38, 30, 0.45), pas: K(64, 44, 32, 0.35), dlon: REKAWICE },
  kurtka_rdzawa: { nazwa: 'Rdzawa kurtka', kroj: 'rozpieta', buty: 1, gora: K(146, 66, 40, 0.16), klapa: K(102, 44, 28, 0.16), koszula: K(62, 54, 50), dol: K(178, 152, 112), but: K(30, 29, 32, 0.45), pas: K(48, 38, 34, 0.35), dlon: REKAWICE },
  pancerz_peleryna: { nazwa: 'Pancerz z peleryną', kroj: 'pancerz', buty: 2, gora: K(190, 138, 152), klapa: K(214, 166, 179, 0.28), dol: K(186, 136, 149), but: K(184, 136, 148, 0.2), podeszwa: K(62, 60, 60, 0.2), pas: K(70, 70, 72, 0.3), dlon: K(48, 48, 51, 0.3), metal: K(92, 92, 95, 0.45), ciemne: K(72, 72, 74, 0.2), peleryna: K(226, 168, 186, 0.05) },
  pancerz_zlocony: { nazwa: 'Pancerz złocony', kroj: 'pancerzD', damski: 1, buty: 3, gora: K(206, 134, 152), klapa: K(226, 158, 176, 0.45), dol: K(206, 136, 152), but: K(204, 134, 150, 0.3), podeszwa: K(62, 58, 56, 0.2), pas: K(66, 64, 60, 0.3), dlon: K(48, 48, 51, 0.3), metal: K(204, 160, 78, 0.75), ciemne: K(72, 68, 66, 0.2), peleryna: K(232, 164, 184, 0.12), lamowka: K(206, 164, 88, 0.5), ksztalt: [64.5, 3.5] },
  mundur_bialy: { nazwa: 'Biały mundur', kroj: 'oficer', buty: 4, gora: K(226, 226, 222), klapa: K(30, 30, 33, 0.4), ciemne: K(62, 63, 66, 0.3), dol: K(34, 34, 38, 0.12), but: K(26, 26, 29, 0.6), podeszwa: K(18, 18, 20, 0.2), pas: K(30, 30, 33, 0.4), dlon: K(28, 28, 31, 0.4), akcent: K(196, 44, 40, 0.5), koszula: K(58, 112, 186, 0.5), metal: K(132, 134, 138, 0.5) },
  mundur_bialy_pancerz: { nazwa: 'Biały mundur z pancerzem', kroj: 'pancerzO', buty: 4, gora: K(226, 226, 222), klapa: K(82, 85, 89, 0.45), ciemne: K(48, 49, 52, 0.3), dol: K(34, 34, 38, 0.12), but: K(26, 26, 29, 0.6), podeszwa: K(18, 18, 20, 0.2), pas: K(30, 30, 33, 0.4), dlon: K(28, 28, 31, 0.4), akcent: K(196, 44, 40, 0.5), koszula: K(58, 112, 186, 0.5), metal: K(132, 134, 138, 0.5) },
  mundur_moffa: { nazwa: 'Mundur galowy Moffa', kroj: 'oficer', stopien: 'moff', zolte: K(222, 178, 42, 0.5), buty: 4, gora: K(86, 94, 72, 0.1), klapa: K(38, 39, 40, 0.4), ciemne: K(150, 152, 156, 0.55), dol: K(74, 81, 62, 0.1), but: K(22, 22, 24, 0.65), podeszwa: K(16, 16, 18, 0.2), pas: K(26, 26, 28, 0.45), dlon: K(26, 26, 28, 0.4), akcent: K(200, 46, 40, 0.5), koszula: K(52, 104, 188, 0.5), metal: K(112, 114, 118, 0.55) },
  pancerz_moffa: { nazwa: 'Pancerz taktyczny Moffa', kroj: 'pancerzO', stopien: 'moff', zolte: K(222, 178, 42, 0.5), buty: 4, gora: K(86, 94, 72, 0.1), klapa: K(56, 58, 61, 0.5), ciemne: K(34, 35, 37, 0.35), dol: K(74, 81, 62, 0.1), but: K(22, 22, 24, 0.65), podeszwa: K(16, 16, 18, 0.2), pas: K(26, 26, 28, 0.45), dlon: K(26, 26, 28, 0.4), akcent: K(200, 46, 40, 0.5), koszula: K(52, 104, 188, 0.5), metal: K(112, 114, 118, 0.55) },
  mundur_kapitana: { nazwa: 'Mundur galowy kapitana floty', kroj: 'oficer', buty: 4, gora: K(86, 94, 72, 0.1), klapa: K(38, 39, 40, 0.4), ciemne: K(150, 152, 156, 0.55), dol: K(74, 81, 62, 0.1), but: K(22, 22, 24, 0.65), podeszwa: K(16, 16, 18, 0.2), pas: K(26, 26, 28, 0.45), dlon: K(26, 26, 28, 0.4), akcent: K(200, 46, 40, 0.5), koszula: K(52, 104, 188, 0.5), metal: K(112, 114, 118, 0.55) },
  pancerz_kapitana: { nazwa: 'Pancerz taktyczny kapitana floty', kroj: 'pancerzO', buty: 4, gora: K(86, 94, 72, 0.1), klapa: K(56, 58, 61, 0.5), ciemne: K(34, 35, 37, 0.35), dol: K(74, 81, 62, 0.1), but: K(22, 22, 24, 0.65), podeszwa: K(16, 16, 18, 0.2), pas: K(26, 26, 28, 0.45), dlon: K(26, 26, 28, 0.4), akcent: K(200, 46, 40, 0.5), koszula: K(52, 104, 188, 0.5), metal: K(112, 114, 118, 0.55) },
  mundur_porucznika: { nazwa: 'Mundur galowy porucznika', kroj: 'oficer', stopien: 2, buty: 4, gora: K(86, 94, 72, 0.1), klapa: K(38, 39, 40, 0.4), ciemne: K(150, 152, 156, 0.55), dol: K(74, 81, 62, 0.1), but: K(22, 22, 24, 0.65), podeszwa: K(16, 16, 18, 0.2), pas: K(26, 26, 28, 0.45), dlon: K(26, 26, 28, 0.4), akcent: K(200, 46, 40, 0.5), koszula: K(52, 104, 188, 0.5), metal: K(112, 114, 118, 0.55) },
  pancerz_porucznika: { nazwa: 'Pancerz taktyczny porucznika', kroj: 'pancerzO', stopien: 2, buty: 4, gora: K(86, 94, 72, 0.1), klapa: K(56, 58, 61, 0.5), ciemne: K(34, 35, 37, 0.35), dol: K(74, 81, 62, 0.1), but: K(22, 22, 24, 0.65), podeszwa: K(16, 16, 18, 0.2), pas: K(26, 26, 28, 0.45), dlon: K(26, 26, 28, 0.4), akcent: K(200, 46, 40, 0.5), koszula: K(52, 104, 188, 0.5), metal: K(112, 114, 118, 0.55) },
  przemytnik: { nazwa: 'Kamizelka przemytnika', kroj: 'przemytnik', buty: 1, noga: 'nogaP', mied: 'miedP', gora: K(36, 36, 34, 0.12), klapa: K(46, 45, 42, 0.14), koszula: K(224, 216, 194, 0.1), rekaw: 'koszula', dol: K(30, 32, 44, 0.14), but: K(24, 24, 26, 0.55), podeszwa: K(16, 16, 18, 0.2), pas: K(108, 64, 40, 0.35), dlon: K(64, 42, 34, 0.3), akcent: K(124, 30, 36, 0.3), metal: K(150, 152, 156, 0.6), ciemne: K(30, 30, 32, 0.5) },
  shistavanen: { nazwa: 'Shistavanen', kroj: 'wilk', buty: 1, noga: 'nogaW', mied: 'miedW', reka: 'rekaW', glowaM: 'shistavanen', gora: K(146, 94, 56, 0.3), klapa: K(108, 66, 40, 0.3), koszula: K(156, 98, 56, 0.28), dol: K(132, 104, 72, 0.12), but: K(60, 50, 42, 0.1), pas: K(120, 82, 54, 0.3), dlon: K(60, 50, 42, 0.1), ciemne: K(28, 24, 22, 0.6), metal: K(150, 152, 156, 0.5) },
  szturmowiec: { nazwa: 'Szturmowiec', kroj: 'pancerzS', helm: 1, mied: 'miedS', buty: 5, gora: K(30, 31, 34, 0.25), klapa: K(236, 237, 238, 0.6), koszula: K(120, 124, 130, 0.4), dol: K(30, 31, 34, 0.25), but: K(232, 233, 234, 0.5), podeszwa: K(58, 59, 62, 0.2), pas: K(228, 229, 230, 0.5), dlon: K(28, 28, 31, 0.35), metal: K(92, 96, 102, 0.5), ciemne: K(16, 17, 20, 0.85), akcent: K(52, 84, 128, 0.4) },
  elita_dowodca: { nazwa: 'Elita: dowódca', kroj: 'pancerzE1', helm: 'helmE1', mied: 'miedE1', noga: 'nogaE1', reka: 'reka_pancerzE1', buty: 5, gora: K(35, 45, 32, 0.24), klapa: K(103, 120, 67, 0.42), koszula: K(48, 62, 39, 0.3), dol: K(35, 45, 32, 0.24), but: K(50, 55, 43, 0.34), podeszwa: K(112, 91, 56, 0.22), pas: K(44, 44, 35, 0.32), dlon: K(25, 32, 26, 0.3), metal: K(142, 148, 135, 0.55), ciemne: K(14, 20, 17, 0.82), akcent: K(151, 174, 61, 0.48) },
  elita_liniowy: { nazwa: 'Elita: szturmowiec', kroj: 'pancerzE2', helm: 'helmE2', mied: 'miedE2', noga: 'nogaE2', reka: 'reka_pancerzE2', buty: 5, gora: K(36, 47, 33, 0.22), klapa: K(112, 128, 68, 0.43), koszula: K(50, 65, 40, 0.3), dol: K(36, 47, 33, 0.22), but: K(51, 56, 44, 0.34), podeszwa: K(117, 92, 57, 0.22), pas: K(46, 46, 36, 0.32), dlon: K(25, 32, 26, 0.3), metal: K(146, 151, 139, 0.55), ciemne: K(14, 20, 17, 0.82), akcent: K(173, 183, 70, 0.5) },
  elita_zwiadowca: { nazwa: 'Elita: zwiadowca', kroj: 'pancerzE3', helm: 'helmE3', mied: 'miedE3', noga: 'nogaE3', reka: 'reka_pancerzE3', buty: 5, gora: K(30, 43, 35, 0.22), klapa: K(91, 116, 68, 0.4), koszula: K(41, 58, 43, 0.3), dol: K(30, 43, 35, 0.22), but: K(44, 52, 43, 0.34), podeszwa: K(105, 84, 53, 0.22), pas: K(39, 43, 37, 0.32), dlon: K(23, 31, 27, 0.3), metal: K(135, 146, 137, 0.55), ciemne: K(12, 19, 17, 0.82), akcent: K(92, 179, 126, 0.5) },
  elita_ciezki: { nazwa: 'Elita: ciężki', kroj: 'pancerzE4', helm: 'helmE4', mied: 'miedE4', noga: 'nogaE4', reka: 'reka_pancerzE4', buty: 5, gora: K(32, 42, 30, 0.22), klapa: K(82, 101, 57, 0.44), koszula: K(43, 56, 35, 0.3), dol: K(32, 42, 30, 0.22), but: K(46, 51, 40, 0.34), podeszwa: K(111, 84, 49, 0.22), pas: K(40, 41, 33, 0.34), dlon: K(24, 30, 23, 0.3), metal: K(141, 146, 132, 0.55), ciemne: K(13, 19, 15, 0.82), akcent: K(168, 160, 62, 0.5) },
  droid_dt4: { nazwa: 'Droid DT-4', kroj: 'pancerzS', helm: 'helmD', mied: 'miedS', buty: 5, gora: K(38, 43, 49, 0.35), klapa: K(108, 119, 130, 0.65), koszula: K(150, 162, 172, 0.6), dol: K(38, 43, 49, 0.35), but: K(70, 80, 90, 0.55), podeszwa: K(26, 30, 34, 0.2), pas: K(200, 112, 40, 0.6), dlon: K(42, 49, 55, 0.5), metal: K(141, 153, 164, 0.7), ciemne: K(11, 16, 18, 0.85), akcent: K(111, 224, 122, 0.9) },
  droid_zloty: { nazwa: 'Droid recepcji', kroj: 'pancerzS', helm: 'helmD', mied: 'miedS', buty: 5, gora: K(70, 62, 44, 0.35), klapa: K(154, 138, 106, 0.7), koszula: K(200, 184, 138, 0.6), dol: K(70, 62, 44, 0.35), but: K(110, 98, 72, 0.55), podeszwa: K(40, 34, 26, 0.2), pas: K(242, 184, 75, 0.6), dlon: K(70, 62, 44, 0.5), metal: K(200, 184, 138, 0.7), ciemne: K(18, 14, 10, 0.85), akcent: K(242, 184, 75, 0.9) },
  gand: { nazwa: 'Gand', kroj: 'kurtka', helm: 'helmG', buty: 1, gora: K(84, 78, 66, 0.1), klapa: K(128, 130, 108, 0.25), koszula: K(150, 140, 110, 0.1), dol: K(70, 64, 54, 0.1), but: K(44, 38, 30, 0.3), podeszwa: K(30, 26, 22, 0.2), pas: K(60, 44, 30, 0.3), dlon: K(118, 120, 100, 0.2), metal: K(120, 124, 128, 0.6), ciemne: K(20, 26, 22, 0.8), akcent: K(140, 150, 120, 0.3) },
  wookiee: { nazwa: 'Wookiee', kroj: 'tunika', helm: 'helmW', buty: 0, gora: K(92, 64, 40, 0.05), klapa: K(110, 76, 46, 0.05), koszula: K(96, 68, 42, 0.05), dol: K(98, 68, 42, 0.05), but: K(80, 56, 36, 0.05), podeszwa: K(60, 42, 28, 0.1), pas: K(70, 50, 34, 0.3), dlon: K(92, 64, 40, 0.05), metal: K(150, 150, 140, 0.6), ciemne: K(20, 14, 10, 0.6), akcent: K(70, 50, 34, 0.3) },
  blekitna: { nazwa: 'Błękitny strój', kroj: 'koszula', buty: 1, gora: K(112, 160, 190), klapa: K(84, 130, 162), dol: K(206, 200, 188), but: K(66, 48, 40, 0.4), pas: K(96, 66, 44, 0.3), dlon: K(205, 160, 128), gole: 1, akcent: K(222, 232, 238, 0.4) },
  ciemna: { nazwa: 'Ciemny strój', kroj: 'rozpieta', buty: 1, gora: K(46, 52, 68, 0.2), klapa: K(33, 38, 50, 0.25), koszula: K(138, 144, 152), dol: K(198, 182, 148), but: K(92, 62, 40, 0.4), pas: K(72, 48, 32, 0.35), dlon: K(205, 160, 128), gole: 1 },
  jasna: { nazwa: 'Jasny strój', kroj: 'koszula', buty: 0, gora: K(222, 214, 196), klapa: K(200, 190, 168), dol: K(50, 54, 62), but: K(28, 28, 32, 0.55), pas: K(112, 74, 44, 0.35), dlon: K(205, 160, 128), gole: 1, akcent: K(132, 112, 84, 0.3) },
  liberia: { nazwa: 'Liberia', kroj: 'liberia', buty: 0, gora: K(132, 32, 38, 0.16), klapa: K(210, 168, 82, 0.6), dol: K(122, 126, 134), but: K(24, 22, 24, 0.65), pas: K(40, 34, 34, 0.4), dlon: K(205, 160, 128), gole: 1 },
  recepcja: { nazwa: 'Strój recepcji', kroj: 'liberia', buty: 0, gora: K(38, 58, 98, 0.16), klapa: K(206, 210, 216, 0.65), dol: K(54, 58, 70), but: K(22, 22, 26, 0.65), pas: K(168, 172, 180, 0.5), dlon: K(205, 160, 128), gole: 1 },
  robocza: { nazwa: 'Strój roboczy', kroj: 'robocza', buty: 1, gora: K(222, 110, 32), klapa: K(228, 222, 184, 0.4), koszula: K(146, 150, 155), rekaw: 'koszula', dol: K(58, 88, 128), but: K(56, 52, 50, 0.3), pas: K(46, 44, 46, 0.3), dlon: K(205, 160, 128), gole: 1 },
};
Object.assign(STROJE, {
  suknia_herbaciana: { nazwa: 'Suknia herbaciana', kroj: 'mieszS1', mied: 'miedMiesz1', damski: 1, buty: 0, gora: K(155, 91, 63, 0.22), dol: K(155, 91, 63, 0.22), klapa: K(202, 151, 110), pas: K(100, 65, 47), but: K(91, 55, 37), dlon: K(205, 160, 128), gole: 1 },
  suknia_aksamitna: { nazwa: 'Suknia aksamitna', kroj: 'mieszS2', mied: 'miedMiesz2', damski: 1, buty: 0, gora: K(91, 34, 75, 0.25), dol: K(91, 34, 75, 0.25), klapa: K(148, 72, 111), pas: K(94, 60, 53), but: K(60, 30, 52), dlon: K(205, 160, 128), metal: K(192, 154, 91, 0.7), gole: 1 },
  suknia_plisowana: { nazwa: 'Suknia z plisowaną spódnicą', kroj: 'mieszS3', mied: 'miedMiesz3', damski: 1, buty: 0, gora: K(29, 100, 95, 0.42), dol: K(29, 100, 95, 0.42), klapa: K(62, 145, 128), pas: K(72, 90, 77), but: K(34, 63, 57), dlon: K(205, 160, 128), metal: K(211, 176, 101, 0.8), gole: 1 },
  garnitur_kupca: { nazwa: 'Garnitur kupca', kroj: 'mieszG1', buty: 0, gora: K(83, 60, 43), dol: K(75, 53, 38), klapa: K(108, 78, 54), koszula: K(222, 209, 181), pas: K(71, 48, 34), but: K(64, 41, 28, 0.5), dlon: K(205, 160, 128), metal: K(168, 129, 72, 0.6), gole: 1 },
  garnitur_aksamitny: { nazwa: 'Garnitur aksamitny', kroj: 'mieszG2', buty: 0, gora: K(50, 37, 76, 0.28), dol: K(40, 35, 57), klapa: K(86, 62, 112, 0.32), koszula: K(224, 216, 202), pas: K(48, 37, 51), but: K(33, 27, 38, 0.6), dlon: K(205, 160, 128), metal: K(188, 157, 97, 0.7), akcent: K(143, 79, 120), gole: 1 },
  garnitur_szyty: { nazwa: 'Garnitur szyty na miarę', kroj: 'mieszG3', buty: 0, gora: K(36, 65, 83, 0.25), dol: K(31, 54, 72), klapa: K(57, 91, 110, 0.35), koszula: K(226, 217, 193), pas: K(39, 43, 48), but: K(29, 32, 38, 0.6), dlon: K(205, 160, 128), metal: K(195, 164, 104, 0.75), akcent: K(156, 80, 57), gole: 1 },
  suknia_mieszczanki: { nazwa: 'Suknia bogatej mieszczanki', kroj: 'galowy1', mied: 'miedSuk1', damski: 1, buty: 0, gora: K(104, 49, 88, 0.3), dol: K(104, 49, 88, 0.3), klapa: K(148, 79, 114, 0.3), pas: K(110, 75, 58), but: K(70, 38, 58), dlon: K(205, 160, 128), metal: K(190, 151, 92, 0.6), gole: 1 },
  suknia_balowa: { nazwa: 'Ekskluzywna suknia balowa', kroj: 'galowy2', mied: 'miedSuk2', damski: 1, buty: 0, gora: K(35, 83, 135, 0.5), dol: K(35, 83, 135, 0.5), klapa: K(83, 132, 180, 0.4), pas: K(74, 95, 140), but: K(33, 54, 92), dlon: K(205, 160, 128), metal: K(210, 192, 139, 0.75), gole: 1 },
  szata_senatorska: { nazwa: 'Uroczysty strój senatora', kroj: 'galowy3', mied: 'miedSuk3', buty: 0, gora: K(112, 34, 46, 0.3), dol: K(112, 34, 46, 0.3), klapa: K(160, 68, 61), pas: K(90, 60, 42), but: K(48, 34, 30), dlon: K(170, 126, 96), metal: K(210, 170, 92, 0.8), gole: 1 },
  kreacja_historyczna: { nazwa: 'Kreacja historyczna', kroj: 'galowy4', mied: 'miedSuk4', damski: 1, buty: 0, gora: K(39, 68, 69, 0.5), dol: K(39, 68, 69, 0.5), klapa: K(78, 123, 112, 0.5), pas: K(80, 65, 40), but: K(38, 50, 45), dlon: K(205, 160, 128), metal: K(220, 184, 104, 0.85), akcent: K(75, 192, 168, 0.8), gole: 1 },
});
// Trzy zestawy barw dla każdego kroju. Wszystkie korzystają z tych samych siatek.
const CYWILNE_PALETY = [
  ['cywil_dolne', 'Mieszkaniec dolnych poziomów', 'cywD', 'nogaCyw1', 0, false, [[133, 100, 68], [76, 91, 103], [142, 70, 45]]],
  ['cywil_port', 'Pracownik portu', 'cywP', 'nogaCyw2', 1, true, [[160, 126, 67], [66, 104, 126], [167, 82, 42]]],
  ['cywil_mieszczanin', 'Mieszczanin', 'cywM', '', 0, false, [[172, 142, 92], [69, 92, 119], [141, 65, 50]]],
  ['cywil_handlarz', 'Handlarz targowy', 'cywH', '', 0, true, [[177, 130, 65], [61, 110, 117], [163, 72, 48]]],
  ['cywil_technik', 'Technik cywilny', 'cywT', 'nogaCyw2', 1, false, [[153, 113, 56], [65, 97, 120], [153, 70, 43]]],
  ['cywil_podroznik', 'Podróżnik', 'cywW', '', 1, false, [[154, 122, 76], [73, 91, 105], [138, 72, 47]]],
];
const BARWY_CYWILNE = ['piaskowy', 'stalowy', 'rdzawy'];
for (const [id, nazwa, kroj, noga, buty, kamizelka, barwy] of CYWILNE_PALETY) for (const [i, rgb] of barwy.entries()) {
  const przyciemnij = (q) => rgb.map(v => Math.round(v * q));
  STROJE[`${id}_${i + 1}`] = {
    nazwa: `${nazwa} · ${BARWY_CYWILNE[i]}`, kroj, ...(noga ? { noga } : {}), buty,
    ...(kamizelka ? { rekaw: 'koszula' } : {}), gole: 1,
    gora: K(...rgb), klapa: K(...przyciemnij(0.75)), koszula: K(...rgb.map(v => Math.min(235, Math.round(v * 0.45 + 119)))),
    dol: K(...przyciemnij(0.67)), but: K(68, 46, 34, 0.35), podeszwa: K(37, 32, 29, 0.2),
    pas: K(83, 55, 36, 0.28), dlon: K(205, 160, 128), metal: K(146, 142, 128, 0.5),
    akcent: [K(190, 151, 83), K(94, 151, 163), K(200, 125, 70)][i],
  };
}
export const GLOWY = {
  brunet: { nazwa: 'Brunet', skora: K(206, 158, 126, 0.14), wlosy: K(50, 38, 30, 0.25), w: {} },
  brodacz: { nazwa: 'Brodacz', skora: K(190, 138, 104, 0.14), wlosy: K(96, 58, 34, 0.2), w: { broda: 1 } },
  siwy: { nazwa: 'Łysy, siwy', skora: K(212, 168, 140, 0.2), wlosy: K(164, 164, 164, 0.15), w: { wlosy: 'lysy', broda: 2 } },
  blondynka: { nazwa: 'Blondynka', skora: K(226, 182, 152, 0.14), wlosy: K(206, 166, 96, 0.3), w: { wlosy: 'dlugie', kobieta: 1 }, usta: K(182, 92, 84, 0.3) },
  ruda: { nazwa: 'Ruda, kok', skora: K(230, 188, 162, 0.14), wlosy: K(150, 66, 34, 0.3), w: { wlosy: 'kok', kobieta: 1 }, usta: K(176, 82, 76, 0.3) },
  ciemna: { nazwa: 'Ciemna skóra', skora: K(118, 76, 54, 0.22), wlosy: K(28, 23, 22, 0.2), w: {} },
  shistavanen: { nazwa: 'Shistavanen', skora: K(96, 80, 66, 0.1), wlosy: K(52, 44, 38, 0.12), usta: K(158, 140, 118, 0.08), oko: K(224, 168, 48, 0.85), ciemne: K(22, 18, 17, 0.7), zeby: K(236, 228, 206, 0.6), w: {}, model: 'wilk' },
};
for (const [id, p] of Object.entries(TWARZE)) GLOWY[id] = {
  nazwa: p.nazwa, skora: K(...p.skora, p.plec === 'k' ? 0.19 : 0.14), wlosy: K(...p.wlosy, 0.25), w: { profil: p },
};
function paleta(gora, dol, gl, skora) {
  const g = STROJE[gora], d = STROJE[dol], h = GLOWY[g.glowaM] || GLOWY[gl] || GLOWY.brunet, z = K(150, 154, 160, 0.8), sk = h.skora;
  return (cz) => {
    const s = cz === 'nogi' ? d : g, P = [];
    P[KURTKA] = s.gora; P[KLAPA] = s.klapa; P[KOSZULA] = s.koszula || s.klapa; P[SPODNIE] = d.dol; P[BUTY] = d.but; P[PAS] = s.pas; P[METAL] = s.metal || z; P[DLONIE] = s.gole && skora ? skora : s.dlon; P[SKORA] = sk; P[WLOSY] = h.wlosy;
    P[OKO] = K(206, 202, 194, 0.6); P[CIEMNE] = s.ciemne || K(34, 30, 30, 0.5); P[USTA] = h.usta || sk.map((v, i) => (i < 3 ? v * [0.82, 0.62, 0.6][i] : 0.2)); P[AKCENT] = s.akcent || z; P[PODESZWA] = d.podeszwa || d.but.map((v, i) => (i < 3 ? v * 0.6 : 0.1)); P[REKAW] = s.rekaw ? s[s.rekaw] : s.gora;
    if (cz === 'rece' && ['robocza', 'przemytnik'].includes(s.kroj)) P[KLAPA] = s.koszula;
    if (cz !== 'nogi' && s.zolte) P[PODESZWA] = s.zolte;          // żółte pola dystynkcji Moffa
    if (cz === 'glowa' && h.model) { P[OKO] = h.oko; P[CIEMNE] = h.ciemne; P[AKCENT] = h.zeby; }      // obcy: własne oczy, nos i zęby
  if (cz === 'glowa' && TWARZE[gl]) {
    const t = TWARZE[gl], f = t.cechy?.zarost === 1 ? 0.25 : 0.60;
    P[AKCENT] = K(...t.oczy, 0.6); P[OKO] = K(177, 166, 151, 0.6);
    P[USTA] = K(...t.skora.map((v, i) => v * [0.88, 0.72, 0.70][i]), 0.24);
    P[METAL] = K(...t.skora.map((v, i) => v * (1 - f) + t.wlosy[i] * f), 0.15);
    if (Array.isArray(skora)) P[SKORA] = skora;
  }
    return P;
  };
}

// ---------- Ruch: klucze póz → dowolna chwila ----------
const liczby = (a) => typeof a === 'number' || (Array.isArray(a) && a.every(liczby)), ksztalt = (a, b) => (typeof a === 'number' ? typeof b === 'number' : Array.isArray(b) && a.length === b.length && a.every((v, i) => ksztalt(v, b[i])));
const zloz4 = (l, w) => (typeof l[0] === 'number' ? l[0] * w[0] + l[1] * w[1] + l[2] * w[2] + l[3] * w[3] : l[0].map((_, i) => zloz4(l.map((v) => v[i]), w)));
function krzywa(P, t) {                                  // Catmull-Rom po wszystkich liczbach pozy; reszta (rekwizyty tak/nie) z bliższego klucza
  const u = t * t, v = u * t, w = [-0.5 * v + u - 0.5 * t, 1.5 * v - 2.5 * u + 1, -1.5 * v + 2 * u + 0.5 * t, 0.5 * v - 0.5 * u], bl = P[t < 0.5 ? 1 : 2], o = {};
  for (const n of new Set([...Object.keys(PODST), ...Object.keys(bl)])) { const l = P.map((p) => p[n]); o[n] = l.every((x) => x !== undefined && liczby(x) && ksztalt(l[0], x)) ? zloz4(l, w) : bl[n]; }
  if (P[1].bron && P[2].bron) { const od = roz(bl.bron.p, bl.dlon[1]); o.bron = { ...bl.bron, p: add(o.dlon[1], od), d: P.every((p) => p.bron) ? jed(zloz4(P.map((p) => p.bron.d), w)) : bl.bron.d }; } else if (bl.bron) o.bron = { ...bl.bron, p: add(o.dlon[1], roz(bl.bron.p, bl.dlon[1])) };      // broń nie wypada z dłoni w pół ruchu
  return o;
}
export const przejscie = (a, b, t) => krzywa([a, a, b, b], t);
export const CZYNNOSCI = {};
const dod = (gr, n, opis, tempo, kolej) => { CZYNNOSCI[n] = { gr, opis, tempo, kolej }; };
for (const { id, nazwa } of NEUTRALNE) dod('Pozy stojące', id, nazwa, 0.2, [0, 1]);
dod('Podstawowe', 'chod', 'Marsz'); dod('Podstawowe', 'stoi', 'Stoi, oddycha', 0.55, [0, 1]); dod('Podstawowe', 'rozmawia', 'Rozmawia', 0.9, [0, 1, 1, 0, 1, 0]); dod('Podstawowe', 'wola', 'Macha ręką', 3.2, [0, 1]);
dod('Podstawowe', 'celuje', 'Celuje', 0.5, [0, 0]); dod('Podstawowe', 'kuca', 'Kuca', 0.5, [0, 1]); dod('Podstawowe', 'niesie', 'Niesie skrzynię'); dod('Podstawowe', 'siedzi_pije', 'Siedzi i pije', 1.5, [0, 0, 1, 2, 2, 3, 0]); dod('Podstawowe', 'kopie', 'Kopie łopatą', 2, [0, 1, 2, 3]); dod('Podstawowe', 'ginie', 'Pada');
dod('Podstawowe', 'straz_chod', 'Marsz z bronią'); dod('Podstawowe', 'straz_stoi', 'Stoi z bronią', 0.55, [0, 1]);      // szturmowcy
for (const [n, o] of [['pistolet', 'pistoletem'], ['noz', 'nożem']]) { dod('Z bronią', `stoi_${n}`, `Stoi z ${o}`, 0.55, [0, 1]); dod('Z bronią', `chod_${n}`, `Idzie z ${o}`); }
dod('Podstawowe', 'bieg', 'Biegnie'); dod('Podstawowe', 'skrada', 'Skrada się'); dod('Z bronią', 'bieg_karabin', 'Biegnie z karabinem'); dod('Z bronią', 'bieg_pistolet', 'Biegnie z pistoletem'); dod('Z bronią', 'celuje_strzal', 'Strzela, karabin'); dod('Z bronią', 'celuje_pistolet', 'Strzela, pistolet'); dod('Z bronią', 'z_biodra', 'Z biodra, karabin'); dod('Z bronią', 'z_biodra_pistolet', 'Z biodra, pistolet'); dod('Z bronią', 'celuje_kleczac', 'Strzela klęcząc'); dod('Z bronią', 'lezy', 'Strzela leżąc'); dod('Z bronią', 'tnie', 'Tnie nożem');
export function wczytajCzynnosci(zaw) {                  // ZAWODOWE z js/rdzen/postacie.js: te same czynności, kolejność i tempo co w grze
  const gr = { bezczynnosc: 'Bezczynność', praca_barman: 'Barman', praca_mechanik: 'Mechanik', praca_ochrona: 'Ochrona', praca_krupier: 'Krupier' };
  for (const p in zaw) for (const [n, o, t, k] of zaw[p]) dod(gr[p] || p, n, o[0].toUpperCase() + o.slice(1), t, k);
}
// Strzelanie: [poza, broń]. Nogi mogą iść osobno: ruch('chod', 'z_biodra', ...).
const BRON = { celuje_strzal: ['celuje'], celuje_kleczac: ['celuje_kleczac'], lezy: ['lezy'], celuje_pistolet: ['celuje_pistolet', 'pistolet'], z_biodra: ['z_biodra'], z_biodra_pistolet: ['z_biodra_pistolet', 'pistolet'] };
const KL = {}, klucz = (n, i) => (KL[n + i] ||= n === 'straz_stoi' ? poza('stoi', i, 2, true) : n === 'stoi_pistolet' || n === 'stoi_noz' ? poza('stoi', i, 2, n.slice(5)) : poza(n, i, n === 'stoi' || n === 'rozmawia' || n === 'wola' ? 2 : 4));
export const KROK_S = 0.92;                              // pełnych kroków (lewa i prawa) na sekundę
export function pozaW(n, t) {
  if (n.startsWith('neutral_')) return poza(n, t / 5, 1);
  if (n === 'straz_chod') return poza('chod', t * KROK_S * 12, 12, true);
  if (n === 'chod' || n === 'niesie') return poza(n, t * KROK_S * (n === 'niesie' ? 0.8 : 1) * 12, 12);
  if (BRON[n]) { const [p, b] = BRON[n], od = t < 0.07 ? 1 : Math.exp(-(t - 0.07) * 8); return poza(p, od < 0.01 ? 0 : od, 2, b); }      // t: sekundy od strzału
  if (n === 'tnie') return poza('tnie', min(1, max(0, t) / 0.75), 2);
  if (n.startsWith('skrada')) { const z = pozaW('chod' + n.slice(6), t), r = [4.5, 0, -8]; return { ...z, mied: add(z.mied, [-1.5, 0, -7]), kreg: add(z.kreg, [0.3, 0, 0]), gl: [1, 0, 0.02], dlon: z.dlon.map((v) => add(v, r)), ...(z.bron ? { bron: { ...z.bron, p: add(z.bron.p, r) } } : {}) }; }
  if (n === 'chod_karabin') return pozaW('straz_chod', t);
  if (n === 'chod_pistolet' || n === 'chod_noz') return poza('chod', t * KROK_S * 12, 12, n.slice(5));
  if (n === 'bieg' || n.startsWith('bieg_')) return poza('bieg', t * KROK_S * 12, 12, n === 'bieg_karabin' ? true : n.slice(5));
  if (n === 'ginie') return poza(n, 5 * st(0, 1, min(1, max(0, t % 3.4 - 0.5) / 1.05)), 6);
  const c = CZYNNOSCI[n], L = c.kolej.length, x = t * c.tempo * 0.9, i = Math.floor(x), k = (j) => klucz(n, c.kolej[((i + j) % L + L) % L]);
  return krzywa([k(-1), k(0), k(1), k(2)], x - i);
}
// Poza na chwilę t: nogi z jednej czynności, góra z drugiej, do tego oddech i drobne ruchy głowy.
// td: osobny czas nóg, to: osobny czas oddechu (np. t liczy sekundy od strzału).
export function ruch(dol, gora, t, td = t, to = t) {
  let z = pozaW(gora, t);
  if (dol !== gora) { const d = pozaW(dol, td), r = roz(d.mied, z.mied); z = { ...z, mied: d.mied, st: d.st, palce: d.palce, kol: d.kol, bio: d.bio, stolek: d.stolek, kreg: add(z.kreg, d.kreg, 0.4), dlon: z.dlon.map((v) => add(v, r)), ...(z.bron ? { kreg: z.kreg, bron: { ...z.bron, p: add(z.bron.p, r) } } : {}) }; }
  if (gora === 'ginie') return z;
  const o = sin(to * 1.75), sp = z.prz?.[0] > 0.2 || BRON[gora] ? 0.15 : 1, gl = [0, sp * (0.05 * sin(to * 0.83) + 0.03 * sin(to * 1.9)), sp * 0.03 * sin(to * 1.1 + 1)];
  return { ...z, czas: to, oddech: o, gl: add(z.gl, gl), kreg: add(z.kreg, [0.012 * o, 0.012 * sin(to * 0.7), 0]), dlon: z.dlon.map((v) => add(v, [0, 0, 0.35 * o])), ...(z.bron ? { bron: { ...z.bron, p: add(z.bron.p, [0, 0, 0.35 * o]) } } : {}) };
}

function staw(a, b, l1, l2, biegun) {
  let v = roz(b, a), d = dlug(v); const mx = (l1 + l2) * 0.9985; if (d > mx) { b = add(a, v, mx / d); v = roz(b, a); d = mx; }
  const u = jed(v), x = (d * d + l1 * l1 - l2 * l2) / (2 * d || 1), y = sqrt(max(0, l1 * l1 - x * x)); return [add(add(a, u, x), prost(biegun, u), y), b];
}
// Szkielet: kości części jako [początek, osie [przód, prawo, góra]].
function kosci(z, barki = BARK, biodra = BIODRO) {
  const kr = jed(z.kreg), bR = prost(z.bark, kr), pr = jed(krz(bR, kr)), kM = jed(mix([0, 0, 1], kr, 0.55)), hR = prost(z.bio, kM), hp = jed(krz(hR, kM)), od = (z.oddech || 0) * 0.28;
  const T = (f, r, u) => add(add(add(z.mied, pr, f), bR, r), kr, u), L = { nogi: [], rece: [], kap: [], dl: [] };
  const kosc = (os) => (p, q) => { const U = jed(roz(p, q)); return [jed(krz(os, U)), os, U]; };
  for (const i of [0, 1]) {
    const s = i ? 1 : -1, a = add(z.mied, hR, s * biodra), [k, c] = staw(a, z.st[i], UDO, GOLEN, z.kol[i]), kn = kosc(jed(krz(jed(roz(a, c)), z.kol[i]))), g = kn(k, c), F = jed(z.palce[i]), R = jed(krz(prost(g[2], F), F));
    L.nogi.push([[a, kn(a, k)], [k, g], [c, [F, R, jed(krz(F, R))]]]); L.kap.push([a, k, 5, 2], [k, c, 3.8, 2]);
    const d = T(0, s * barki, TULOW - 3 + od), [f, h] = staw(d, z.dlon[i], RAMIE, PRZEDR, z.lok[i]), kr2 = kosc(jed(krz(jed(roz(h, d)), z.lok[i])));
    L.rece.push([[d, kr2(d, f)], [f, kr2(f, h)]]); L.kap.push([d, f, 3.7, 4 + i], [f, h, 3, 4 + i]); L.dl.push(h);
  }
  const G = osieGlowy(z), sz = T(0.5, 0, TULOW + 1.5 + od); L.glowa = [add(add(sz, G[2], 8.2), G[0], 1), G]; L.tulow = [[z.mied, [hp, hR, kM]], [z.mied, [pr, bR, kr]]];
  L.kap.push([T(0, -2, 7), T(0, -2, 21), 6, 3], [T(0, 2, 7), T(0, 2, 21), 6, 3], [L.glowa[0], add(L.glowa[0], G[2], 2), 6, 1]); return L;
}

// Peleryna: materiał zwisa z barków, opiera się na plecach, biodrach, nogach i rękach (kapsuły szkieletu), faluje i zostaje za idącym.
// Liczona od zera na każdą chwilę, więc nie trzeba pamiętać poprzedniej klatki. Wynik: siatka w układzie świata.
function peleryna(L, t, s) {
  // Przy lamówce skrajne kolumny i ostatnie wiersze są wąskie: to one dostają jej barwę.
  const U = 28, N = 32, [dlug0, spad] = s.ksztalt || [60.5, 9.5], bu = [0, 0.045, 0.047], uk = (i) => (i < 3 ? bu[i] : i > U - 3 ? 1 - bu[U - i] : 0.047 + 0.906 * (i - 2) / (U - 4)) * 2 - 1, vk = (j) => (j > N - 3 ? 1 - [0, 0.028, 0.0295][N - j] : 0.9705 * j / (N - 2)), lam = (i, j) => (s.lamowka && (i < 2 || i > U - 2 || j > N - 2) ? METAL : KURTKA), [O, [pr, bR, kr]] = L.tulow[1], R = jed([bR[0], bR[1], 0]), F0 = [R[1], -R[0], 0], F = dot(F0, pr) + dot(F0, kr) * 0.3 >= 0 ? F0 : F0.map((v) => -v), lezy = kr[2] < 0.35, D = (a) => [dot(a, F), dot(a, R), a[2]];
  const kule = [[...D(O), 8.6], [...D(add(add(O, kr, 26), bR, 5)), 6.4], [...D(add(add(O, kr, 26), bR, -5)), 6.4]]; for (const [a, b, r, c] of L.kap) if (c !== 1) for (let i = 0; i <= 5; i++) kule.push([...D(mix(a, b, i / 5)), r + (c === 3 ? 2.9 : 2)]);
  const st0 = D(L.nogi[0][2][0]), st1 = D(L.nogi[1][2][0]), krok = min(1, abs(st0[0] - st1[0]) / 24), P = [], f = [], H = [], B = [], fald = [];
  for (let i = 0; i <= U; i++) {
    const u = uk(i), q = u * u, A = D(add(add(add(O, pr, -5.9 + 3.6 * q), bR, 9 * u), kr, 32.6 - 0.9 * q)), dl = dlug0 - spad * (spad > 5 ? abs(u) : u * u), l = []; H[i] = []; B[i] = []; fald[i] = [];
    for (let j = 0; j <= N; j++) {
      const v = vk(j), r = A[1] + u * 7.2 * v ** 0.85 + 0.5 * sin(t * 1.3 + v * 2) * v, h = A[2] - v * dl; let m = j ? l[j - 1] : A[0];
      for (const [cf, cr, ch, cR] of kule) { const d = (r - cr) ** 2 + (h - ch) ** 2; if (d < cR * cR) m = min(m, cf - sqrt(cR * cR - d)); }
      l.push(m); H[i].push(h); B[i].push(r);
    }
    for (let j = N; j > 0; j--) l[j - 1] = min(l[j - 1], l[j] + 0.55 * dl * (vk(j) - vk(j - 1)));
    for (let j = 0; j <= N; j++) { const v = vk(j); l[j] = A[0] + (l[j] - A[0]) * st(0, 0.06, v) - v ** 1.6 * (1.2 + krok * 4 + 0.7 * sin(t * 1.7 - v * 2.2)); }
    f.push(l);
  }
  for (let c = 0; c < 9; c++) for (let j = 1; j <= N; j++) { const s = f.map((l) => l[j]); for (let i = 0; i <= U; i++) f[i][j] = (s[max(0, i - 1)] + 2 * s[i] + s[min(U, i + 1)]) / 4; }
  for (let i = 0; i <= U; i++) for (let j = 0; j <= N; j++) {
    const u = uk(i), v = vk(j), g = st(0.02, 0.5, v), w = u * (12.5 - 1.5 * v) + 0.5 * sin(t * 0.9 + v * 2.4), c = 0.62 * cos(w) + 0.38 * cos(w * 1.73 + 1.2); let a = f[i][j] - g * (1 + c) * (0.85 + 0.35 * v), h = H[i][j], r = B[i][j];
    if (h < 0.7) { a -= 0.7 - h; h = 0.7; }
    fald[i][j] = 0.86 + 0.14 * -c * g;
    P.push(lezy ? (() => { const x = add(add(add(O, pr, -7.4 - g * (1 + c) * 0.5), bR, u * (8.8 + 6 * v)), kr, 31 - v * (60 - 9 * abs(u))); x[2] = max(0.7, x[2]); return x; })() : [F[0] * a + R[0] * r, F[1] * a + R[1] * r, h]);
  }
  const V = [], I = [], id = (i, j) => i * (N + 1) + j;
  for (let i = 0; i <= U; i++) for (let j = 0; j <= N; j++) {
    const n = jed(krz(roz(P[id(min(U, i + 1), j)], P[id(max(0, i - 1), j)]), roz(P[id(i, max(0, j - 1))], P[id(i, min(N, j + 1))]))); V.push(...P[id(i, j)], ...n, fald[i][j], lam(i, j), 0, 0, 0);
    if (i < U && j < N) I.push(id(i, j), id(i + 1, j), id(i, j + 1), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1));
  }
  return { V: new Float32Array(V), I: new Uint32Array(I) };
}

// ---------- WebGL ----------
// ---------- WebGL ----------
const VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec2 am; layout(location=3) in vec3 kb;
uniform vec3 uO[3]; uniform float uQ[3]; uniform mat3 uA[3]; uniform mat3 uV; uniform vec4 uE; uniform float uM, uG; uniform vec4 uP[16]; uniform float uR;
out vec3 vP, vN, vS; out vec4 vK; out float vAo, vMat;
void main(){ vec3 q=vec3(p.x,p.y*uM,p.z), m=vec3(n.x,n.y*uM,n.z); int a=int(kb.x), b=int(kb.y);
 q.xy*=1.+uG; vec3 w=mix(uO[a]+uA[a]*(q-vec3(0,0,uQ[a])), uO[b]+uA[b]*(q-vec3(0,0,uQ[b])), kb.z);
 vN=uV*normalize(mix(uA[a]*m,uA[b]*m,kb.z)); vP=uV*w; vS=p; vAo=am.x; vMat=am.y; vK=uP[int(am.y+.5)];
 gl_Position=vec4(vP.x*uE.x+uE.z, vP.y*uE.y+uE.w, -vP.z*uR, 1); }`;
const FS = `#version 300 es
precision highp float; in vec3 vP, vN, vS; in vec4 vK; in float vAo, vMat; uniform vec4 uC[11], uD[11], uP[16]; uniform float uCz, uZ, uW; uniform vec2 uWy; out vec4 o;
float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float sz(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){ if(vP.z<uZ||vS.z<uWy.x||vS.z>uWy.y) discard; vec3 N=normalize(vN), L=normalize(vec3(-.42,.74,.55)); float ao=vAo, ci=1.; if(uW>.5&&N.z<0.){ N=-N; ao*=.55; ci=.6; }
 for(int i=0;i<11;i++){ float c=uD[i].w; if(c<0.||c==uCz) continue; vec3 A=uC[i].xyz, B=uD[i].xyz; float r=uC[i].w; vec3 ab=B-A, ap=vP-A; float bb=dot(ab,ab);
  float t=clamp(dot(ap,ab)/bb,0.,1.); vec3 v=A+ab*t-vP; float d=length(v); ao-=.42*max(0.,dot(N,v/d)+.15)*clamp(r*r/(d*d),0.,1.);
  float bl=dot(ab,L), pb=dot(ap,ab), pl=dot(ap,L), dn=max(bb-bl*bl,1e-3); float s=max(0.,(bl*pb-bb*pl)/dn); t=clamp((pb+s*bl)/bb,0.,1.); s=max(0.,dot(A+ab*t-vP,L)); float e=length(vP+L*s-A-ab*t);
  if(s>1.) ci=min(ci,smoothstep(r*.72,r*1.25+s*.1,e)); }
 ao=clamp(ao,.28,1.); ci=mix(.3,1.,ci); float nl=dot(N,L), df=max(0.,nl*.88+.12);
 float tk=(sz(vS*vec3(5.5,5.5,9.))-.5)*.11+(sz(vS*1.1)-.5)*.1; vec3 k0=pow(vK.rgb,vec3(2.2)); vec3 k=mix(vec3(dot(k0,vec3(.3,.59,.11))),k0,.8)*.8*(1.+tk*(1.-vK.a*.6));
 if(uCz==1. && abs(vMat-8.)<.25 && vS.x>3.) {
   float pore=sz(vS*19.)-.5;
   float zarost=smoothstep(-8.,-6.7,vS.z)*(1.-smoothstep(-3.3,-2.5,vS.z));
   zarost*=max(smoothstep(1.7,2.7,abs(vS.y)),1.-smoothstep(-4.3,-3.6,vS.z));
   k*=1.+pore*.10-zarost*.23*(1.-smoothstep(.15,.18,vK.a))*smoothstep(.57,.82,sz(vS*13.));
 }
 if(uCz==1. && abs(vMat-9.)<.25) {
   float pasmo=sin(vS.y*27.+sin(vS.x*1.6+vS.z*.8)*3.);
   k*=1.+pasmo*.07;
 }
 if(uCz==1. && abs(vMat-6.)<.25) {
   float granica=-3.5+max(0.,abs(vS.y)-1.6)*.50;
   float mask=1.-smoothstep(granica-.65,granica,vS.z);
   k=mix(pow(uP[8].rgb,vec3(2.2))*.8,k,mask)*(.88+.20*sz(vS*18.));
 }
 vec3 sw=df*ci*vec3(1.75,1.68,1.55)+ao*(mix(vec3(.2,.19,.18),vec3(.42,.46,.54),N.y*.5+.5))+pow(max(0.,dot(N,normalize(vec3(.85,.25,-.25)))),2.)*ao*vec3(.3,.34,.42);
 vec3 H=normalize(L+vec3(0,0,1)); float bp=pow(max(0.,dot(N,H)),mix(10.,60.,vK.a)); vec3 c=k*sw+bp*ci*vK.a*vK.a*vec3(1.1)+bp*ci*.02; float f=1.-max(0.,N.z); c*=1.-.45*f*f*f*f;
 c=c/(c*.16+.94); o=vec4(pow(c,vec3(.4545)),1); }`;
// Części modelu: każda to osobna siatka. Liczenie jednej trwa do sekundy, więc gra robi to w osobnym wątku (koniec pliku js/rdzen/plynne.js).
// Plecak na plecach, w układzie tułowia: traperski worek na stelażu, z klapą, kieszeniami i karimatą pod spodem, szelki przez barki.
// Rozmiar 1–3 zależy od ładunku: [pół głębokości, pół szerokości, pół wysokości, środek w pionie], największy ma 34 × 36 × 66 cm. Skóry to osobne rolki (ROLKI).
const PLECAKI = { 1: [5.6, 8, 12, 14.2], 2: [7, 8.8, 14.6, 15], 3: [8.6, 9.4, 17.2, 15.8] };
const srodekPlecaka = (r, damski, pancerz) => -(damski ? 5.3 : 5.9) - (pancerz ? 2.3 : 0.7) - PLECAKI[r][0] - 0.5;
const plecak = (r, damski, pancerz) => {
  const [a, b, c, u] = PLECAKI[r], k = damski ? korpusD : korpus, od = pancerz ? 2.3 : 0.7, sr = srodekPlecaka(r, damski, pancerz), dol = u - c;
  return (x, y, z) => {
    const q = abs(y), k0 = k(x, y, z, 0), g = u + c, X = x - sr, t = X + a, zw = 0.22 * sin(z * 0.75 + q * 0.6 + 1) * st(1, 5, abs(X)) + 0.14 * sin(z * 1.7 - q * 0.5) * dzwon(z - g + 8, 5);
    wez(pud(X, y, z - u, a - 0.35 * st(g - 9, g, z), b - 0.5 * st(g - 9, g, z), c, 3) + zw, KURTKA);      // worek
    wez(sx(pud(X + 0.3, y, z - g + 3.4, a + 0.7, b + 0.55, 4.6, 2.6), -(z - g + 5.6 + 0.025 * q * q + 0.1 * X), 0.5) + zw * 0.5, KLAPA);      // klapa
    wez(pud(t + 1, y, z - dol - c * 0.56, 2, b * 0.6, c * 0.4, 1.3) + 0.1 * sin(z * 1.3 + y), KLAPA); wez(sx(pud(t + 1.2, y, z - dol - c * 0.86, 2.2, b * 0.64, c * 0.17, 1.1), -(z - dol - c * 0.76), 0.3), KURTKA);      // kieszeń z tyłu z własną klapką
    wez(pud(t + 3.3, y, z - dol - c * 0.76, 0.35, 0.8, 0.8, 0.2), METAL);
    { const s = b * 0.76; wez(pud(t + 0.35, q - s, z - u, 0.4, 0.62, c - 1.6, 0.2), PAS); wez(pud(t + 0.75, q - s, z - u - c * 0.2, 0.45, 1.05, 0.85, 0.2), METAL); wez(pud(X, q - s, z - g - 1.35, a - 0.6, 0.62, 0.35, 0.2), PAS); }      // pasy przez klapę z klamrami
    wez(pud(X + 0.4, q - b - 0.7, z - dol - c * 0.6, a * 0.6, 1.5, c * 0.46, 1.1) + 0.1 * sin(z * 1.2 + x), KLAPA); wez(pud(X + 0.4, q - b - 0.8, z - dol - c * 1.02, a * 0.64, 1.6, 1.3, 0.6), KURTKA);      // kieszenie boczne
    wez(hypot(X - a - 0.1, q - b + 1.4) - 0.5 + 40 * max(0, abs(z - u + 0.6) - c - 1.2), METAL);      // stelaż i półka na karimatę
    wez(kap(X, q, z, [a, b - 1.4, dol - 1.4], [-a * 0.9, b - 1.4, dol - 1.4], 0.45, 0.45), METAL);
    { const mx = X - a * 0.44, mz = z - dol + 4.6, m = hypot(mx, mz); wez(m - 2.7 + 0.16 * sin(atan2(mz, mx) + m * 3.6) + 40 * max(0, q - b - 1), AKCENT); wez(max(abs(q - b * 0.55) - 0.55, abs(m - 2.9) - 0.3), PAS); }      // karimata
    wez(sx(k0 - od - 1.1, max(-(k0 - od + 0.5), abs(q - 5 + 0.05 * (26 - z)) - 1.05, 11.5 - z, -9 - x), 0.25), PAS);      // szelki
    wez(sx(k0 - od - 1.35, max(-(k0 - od), abs(q - 4.6) - 1.35, abs(z - 17) - 0.8, -x), 0.2), METAL);
  };
};
// Zrolowana skóra futrem na zewnątrz, związana dwoma rzemieniami. Jedna siatka w osi y, miejsca na plecaku w kolejności zakładania:
// [w głąb, w pionie] od środka plecaka; dwie na klapie, jedna pod spodem, dwie na tylnej kieszeni, ostatnia na wierzchu tamtych dwóch.
const ROLKA = 3.3, rolka = (x, y, z) => {
  const q = abs(y), m = hypot(x, z), f = atan2(z, x), koniec = 10.2 + 0.6 * sin(f * 2 + (y > 0 ? 1 : 0)), wiaz = dzwon(q - 5.6, 1.1) * 0.55, kl = m > 1.6 ? 0.85 * zb().futro(y * 1.5, x * 1.1, z * 1.1) - 0.6 : 0;
  const ob = m - ROLKA + wiaz + 0.35 * (f / 3.1416) * st(0, 1, m); wez(max(ob + kl, q - koniec), KURTKA);
  wez(max(m - ROLKA + 0.75, q - koniec - 0.22 + 0.5 * st(-0.4, 0.5, sin(f + m * 4.2))), KLAPA);      // na końcach widać zwoje od strony skóry
  wez(max(abs(q - 5.6) - 0.42, abs(ob + 0.05) - 0.34), PAS); wez(el(x - 1.2, q - 5.6, z - ROLKA + 0.1, 0.9, 0.7, 0.6), PAS);
};
const ROLKI = (r) => { const [a, , c, u] = PLECAKI[r], g = u + c + ROLKA + 1.3, t = -a - 2.9 - ROLKA; return [[a * 0.36, g], [a * 0.36 - 2 * ROLKA, g], [-a * 0.5, u - c - ROLKA - 1.5], [t, u - c * 0.62], [t, u - c * 0.62 + 2 * ROLKA], [a * 0.36 - ROLKA, g + ROLKA * 1.72]]; };
const PALETY_SKOR = Object.fromEntries([['D', K(70, 62, 60, 0.12), K(158, 128, 108, 0.1)], ['R', K(150, 112, 72, 0.12), K(204, 176, 138, 0.1)]].map(([n, futro, spod]) => { const P = Array(16).fill(futro); P[KLAPA] = spod; P[PAS] = K(58, 42, 30, 0.25); return [n, P]; }));      // drapieżnik i roślinożerca
const PALETA_PLECAKA = (() => { const P = Array(16).fill(K(96, 88, 66, 0.1)); P[KLAPA] = K(78, 72, 54, 0.12); P[PAS] = K(52, 46, 36, 0.2); P[METAL] = K(122, 124, 122, 0.7); P[AKCENT] = K(92, 98, 108, 0.06); return P; })();
const PALETA_WOJSKA = PALETA_PLECAKA.map((v, i) => (i === KLAPA ? K(52, 54, 60, 0.3) : i === PAS ? K(28, 29, 33, 0.25) : i === AKCENT ? K(120, 122, 126, 0.1) : i === METAL ? v : K(66, 68, 75, 0.25)));      // szturmowcy
// Części ubioru na wyprawie: u to { miejsce: zestaw }. Zwraca nazwy siatek, które zastępują tułów, rękawy i nogi stroju, oraz dodatki do dorysowania.
const zb = () => (Z ||= (Z = zbroja({ el, kap, pud, rura, sm, sx, st, dzwon, wez, korpus, faldy, kolnierz, rabek, mat: { KURTKA, KLAPA, KOSZULA, PAS, METAL, CIEMNE, AKCENT } }), Object.assign(TULOWIE, Z.TULOWIE), Z));
const PALETY_U = { isb: (() => { const P = Array(16).fill(K(27, 27, 30, 0.12)); P[KLAPA] = K(21, 21, 24, 0.12); P[METAL] = K(214, 218, 224, 0.95); return P; })() };
function paletaU(n) {
  if (PALETY_U[n]) return PALETY_U[n]; const s = ZESTAWY[n], P = Array(16).fill(s.tkanina); P[KLAPA] = s.plyta; P[KOSZULA] = s.dodatek; P[SPODNIE] = s.dol; P[BUTY] = s.but; P[PAS] = s.pas; P[METAL] = s.metal; P[DLONIE] = s.dlon; P[CIEMNE] = K(26, 25, 25, 0.5); P[AKCENT] = s.swiatlo; P[PODESZWA] = s.but.map((v, i) => (i < 3 ? v * 0.6 : 0.1)); return (PALETY_U[n] = P);
}
const opancerzony = (n) => STROJE[n].kroj.startsWith('pancerz') || STROJE[n].kroj === 'oficer';
export function ubior(gora, dol, u) {
  if (!u || !(u.czapka || MIEJSCA.some((m) => u[m]))) return null; const s = STROJE[gora], noga = ['spodnie', 'buty', 'kolana', 'uda', 'golenie'].some((m) => u[m]), reka = ['barki', 'ramiona', 'przedramie'].some((m) => u[m]);
  const [t, r] = goraCzesci(gora), bark = STROJE[gora].damski && !u.gora ? 8.6 : BARK;
  const of = STROJE[dol].buty === 4 && !u.spodnie;       // oficerki i bryczesy zostają, ochraniacze idą na wierzch
  return { tul: u.gora ? `tul_${ZESTAWY[u.gora].tul}` : t, reka: u.gora || (reka && opancerzony(gora)) ? 'reka_1.1_0' : r, mied: noga && !of && STROJE[dol].mied ? 'mied' : null, noga: noga && !of && STROJE[dol].buty > 1 ? 'noga1' : null, bark, dodatki: [...MIEJSCA.filter((m) => u[m] && m !== 'gora').map((m) => [m, `zb_${u[m]}_${m}${of && m === 'uda' ? '_o' : ''}`, u[m]]), ...(u.czapka && !u.glowa ? [['czapka', 'czapka', u.czapka]] : [])], u, damski: s.damski && !u.gora };
}
export const nazwaPlecaka = (r, gora, u) => u?.gora ? `plecak_${r}_01` : `plecak_${r}_${STROJE[gora].damski ? 1 : 0}${STROJE[gora].kroj.startsWith('pancerz') ? 1 : 0}`;

// Obrazek jednej części ubioru do ekwipunku. co: typ rzeczy (zwiad_barki, isb_czapka), z dopiskiem :miejsce, gdy rzecz zajmuje kilka, albo wl:miejsce (własne ubranie postaci).
// Zwraca { kat, rz: [[siatka, paleta, [od, do] w pionie siatki, strona, odsunięcie w bok, w górę]] }.
export function ikona(co, gora, dol) {
  const [t, m1] = co.split(':'), [zest, m2] = t.split('_'), CALE = [-1e3, 1e3], bok = { glowa: 0.95, barki: 1, ramiona: 1, przedramie: 1, uda: 1, kolana: 1.1, golenie: 1, buty: 0.75 };
  const rece = (n, P, z, b) => [0, 1].map((i) => [n, P, z, i ? 1 : -1, (i ? 1 : -1) * b, TULOW - 3]), nogi = (n, P, z, b) => [0, 1].map((i) => [n, P, z, i ? 1 : -1, (i ? 1 : -1) * b, 0]);
  if (t === 'isb_czapka') return { kat: 0.95, rz: [['czapka', PALETY_U.isb, CALE]] };
  if (t === 'isb_napiersnik') {
    const pal = paleta('mundur_bialy_pancerz', 'mundur_bialy', 'brunet'), r = 'reka_pancerzO', Z = { barki: [-6.5, 1e3], ramiona: [-15.5, -5], przedramie: [-30.5, -17] };
    return Z[m1] ? { kat: 1, rz: [[r, pal('rece'), Z[m1]]] } : { kat: 1.2, rz: [['tul_pancerzO', pal('tulow'), [9, 1e3]], ...(m1 ? [] : rece(r, pal('rece'), [-15.5, 1e3], BARK))] };
  }
  if (t === 'wl') {
    const pal = paleta(gora, dol, 'brunet'), [tul, reka] = goraCzesci(gora), s = STROJE[dol], bi = s.damski ? 4.9 : BIODRO, n = nogaN(dol, 0), mied = s.mied || (s.damski ? 'miedD' : 'mied'), but = s.buty === 4 ? -24.6 : s.buty ? -33 : -40;
    if (m1 === 'gora') return { kat: 1.2, rz: [[tul, pal('tulow'), CALE], ...rece(reka, pal('rece'), [-29, 1e3], STROJE[gora].damski ? 8.6 : BARK)] };
    if (m1 === 'pas') { const z = ['oficer', 'pancerzO'].includes(STROJE[gora].kroj) ? [6.4, 10] : [0.8, 5]; return { kat: 1.1, rz: [[mied, pal('nogi'), z], [tul, pal('tulow'), z]] }; }      // płaszcz ma pas wyżej
    if (m1 === 'spodnie') return { kat: 1.2, rz: [[mied, pal('nogi'), [-1e3, 4]], ...nogi(n, pal('nogi'), [but, 1e3], bi)] };
    return m1 === 'golenie' ? { kat: 1, rz: [[n, pal('nogi'), [-41, but + 0.6]]] } : { kat: 0.75, rz: nogi(n, pal('nogi'), [-1e3, but + 0.6], bi) };
  }
  const P = paletaU(zest);
  if (m2 === 'gora') return { kat: 1.2, rz: [[`tul_${ZESTAWY[zest].tul}`, P, CALE], ...rece('reka_1.1_0', P, [-29, 1e3], BARK)] };
  if (m2 === 'spodnie') return { kat: 1.2, rz: [['mied', P, CALE], ...nogi('noga1', P, [-33, 1e3], BIODRO), [`zb_${t}`, P, CALE]] };
  if (m2 === 'buty') return { kat: 0.75, rz: [...nogi('noga1', P, [-1e3, -32], BIODRO), ...nogi(`zb_${t}`, P, CALE, BIODRO)] };
  return { kat: bok[m2] ?? 1.1, rz: [[`zb_${t}`, P, CALE]] };
}

// Barwy stroju pod częściami zestawu: góra barwi tułów i rękawy, spodnie i buty nogi, karwasze rękawice.
function barwyU(P, cz, u) {
  if (cz === 'nogi') { if (u.spodnie) P[SPODNIE] = ZESTAWY[u.spodnie].dol; if (u.buty) { P[BUTY] = ZESTAWY[u.buty].but; P[PODESZWA] = paletaU(u.buty)[PODESZWA]; } return P; }
  if (u.gora && cz !== 'glowa') P = [...paletaU(u.gora)]; if (cz === 'rece' && u.przedramie) P[DLONIE] = ZESTAWY[u.przedramie].dlon; return P;
}
// Siatka nogi stroju; i = 1 to prawa noga, na której może być kabura (nazwa z k na końcu).
const nogaN = (dol, i) => { const s = STROJE[dol]; return s.noga ? s.noga + (i && s.noga === 'nogaP' ? 'k' : '') : `noga${s.buty}`; };
const goraCzesci = (n) => { const s = STROJE[n]; const t = `tul_${s.kroj}${s.stopien ? '_' + s.stopien : ''}`; if (s.reka) return [t, s.reka]; if (s.kroj.startsWith('pancerz')) return [t, `reka_${s.kroj}`]; return [t, `reka_${['koszula', 'kamizelka', 'przemytnik'].includes(s.kroj) ? 1.5 : 1.1}_${s.naramiennik || 0}`]; };
// Oprawka okularów do głowy ze zdjęć (glowa3d.js, w spis.js „okulary”): szkieł nie ma, oczy są na zdjęciu. Wymiary w jednostkach głowy, skala jak SKALA_GLOWY.
const okulary = () => (x, y, z) => {
  x /= 0.742; y /= 0.742; z /= 0.742; const a = abs(y), k = x - 7.25 + a * a * 0.028, bx = abs(a - 3.2) - 1.05, bz = abs(z - 0.9 - (a - 3) * 0.1) - 0.4, s = hypot(max(bx, 0), max(bz, 0)) + min(0, max(bx, bz)) - 1.2, gr = 0.06 + 0.1 * st(1, 2.2, z);
  wez(0.742 * (hypot(max(abs(s) - gr * 0.5, 0), max(abs(k) - 0.08, 0)) - 0.13), CIEMNE); wez(0.742 * kap(k, a, z, [0, 0, 1.7], [0, 1.2, 1.5], 0.17, 0.2), CIEMNE); wez(0.742 * kap(x, a, z, [6.65, 5.25, 1.9], [6, 6.05, 2.1], 0.26, 0.24), CIEMNE);
  wez(0.742 * kap(x, a, z, [6, 6.1, 2.1], [-1.6, 6.45, 2.1], 0.23, 0.18), AKCENT); wez(0.742 * kap(x, a, z, [-1.6, 6.45, 2.1], [-3.6, 6.2, 0.4], 0.2, 0.22), CIEMNE);
};
// Czarna czapka oficerska: prosty otok, klapy zachodzące skosem po bokach, krótki daszek i metalowy krążek z przodu. Wymiary w jednostkach głowy.
const czapka = (x, y, z) => {
  x /= 0.742; y /= 0.742; z /= 0.742; const poch = max(0, z - 5) * 0.24 * st(-1, 5, x), dol = 3.15 + x * 0.17, q = (hypot((x + poch + 0.7) / 7.8, y / 6.55) - 1) * 6.6 + 0.07 * (z - 4), gora = 10.7 - max(0, 2 - x) ** 2 * 0.031 - y * y * 0.012, d = sx(q, max(z - gora, dol - z), 0.6), w = (v, m) => wez(v * 0.742, m);
  const f = 10.2 - max(0, 4.8 - x) * 0.56, k = 3.9 + max(0, 0.5 - x) * 0.34; w(d, KURTKA);
  w(sx(d - 0.3, z - f, 0.15), KURTKA); w(sx(d - 0.46, abs(z - f) - 0.2, 0.18), KLAPA); w(sx(d - 0.52, max(z - k, x - 2), 0.15), KURTKA); w(sx(d - 0.68, max(abs(z - k) - 0.2, x - 2), 0.18), KLAPA);
  const v = 4.35 - (x - 6) * 0.45 - y * y * 0.036; w(sx(max(abs(z - v) - 0.14, (hypot((x - 4) / 7.3, y / 6.1) - 1) * 5.6), 4 - x, 0.15) - 0.06, KLAPA);
  const n = x + (z - 7.4) * 0.24; w(rura(y, z - 7.4, n - 6.8, 1.25, 1.25, 0.45, 0.12), METAL); w(rura(y, z - 7.4, n - 7.2, 0.68, 0.68, 0.3, 0.12), METAL); w(hypot(n - 7.47, y, z - 7.4) - 0.2, KLAPA);
};
export function czescModelu(nazwa) {
  if (nazwa === 'czapka') return siatka(czapka, [-7.2, 9, -5.8, 5.8, 0.6, 9.4], 0.12, () => [0, 0, 0]);
  if (nazwa === 'okulary') return siatka(okulary(), [-4, 7, -6, 6, -2, 3], 0.1, () => [0, 0, 0]);
  const [co, a, b, of] = nazwa.split('_');
  if (co === 'zb') { const w = ['barki', 'ramiona', 'przedramie'].includes(b) ? (z) => [0, 1, 1 - st(-19, -13, z)] : ['uda', 'kolana', 'golenie', 'buty'].includes(b) ? (z) => (z > -36 ? [0, 1, 1 - st(-26, -19, z)] : [1, 2, 1 - st(-46.5, -42, z)]) : b === 'pas' ? (z) => [0, 1, st(1, 12, z)] : () => [0, 0, 0]; return siatka(...zb().czesc(a, b, of), w); }
  if (co === 'tul') zb();
  if (co === 'noga0' || co === 'noga1') return siatka(noga(Number(co[4])), [-7, 11, -7, 7, -50, 8], 0.4, (z) => (z > -36 ? [0, 1, 1 - st(-26, -19, z)] : [1, 2, 1 - st(-46.5, -42, z)]));
  if (co === 'nogaP' || co === 'nogaPk') return siatka(noga(1, 1, co === 'nogaPk'), [-7, 11, -7, 8, -50, 8], 0.36, (z) => (z > -36 ? [0, 1, 1 - st(-26, -19, z)] : [1, 2, 1 - st(-46.5, -42, z)]));
  if (co === 'noga2') return siatka(nogaPancerna, [-7, 11, -7, 7.5, -50, 8], 0.36, (z) => (z > -36 ? [0, 1, 1 - st(-26, -19, z)] : [1, 2, 1 - st(-46.5, -42, z)]));
  if (co === 'noga3') return siatka(nogaDamska, [-7, 11, -7, 7, -50, 8], 0.34, (z) => (z > -36 ? [0, 1, 1 - st(-26, -19, z)] : [1, 2, 1 - st(-46.5, -42, z)]));
  if (co === 'noga4') return siatka(nogaOficera, [-7, 11, -7, 9, -50, 8], 0.34, (z) => (z > -36 ? [0, 1, 1 - st(-26, -19, z)] : [1, 2, 1 - st(-46.5, -42, z)]));
  if (co === 'nogaCyw1' || co === 'nogaCyw2') return siatka(nogaCywila(co === 'nogaCyw1' ? 1 : 2), [-7, 11, -8.5, 8.5, -50, 8], 0.36, (z) => (z > -36 ? [0, 1, 1 - st(-26, -19, z)] : [1, 2, 1 - st(-46.5, -42, z)]));
  if (co === 'noga5') return siatka(nogaSzturmowca, [-7, 11, -7, 7.5, -50, 8], 0.32, (z) => (z > -36 ? [0, 1, 1 - st(-26, -19, z)] : [1, 2, 1 - st(-46.5, -42, z)]));
  if (/^nogaE[1-4]$/.test(co)) { const v = Number(co.at(-1)); return siatka(nogaSzturmowca, [-7, 11, -7, 7.5, -50, 8], 0.32, (z) => (z > -36 ? [0, 1, 1 - st(-26, -19, z)] : [1, 2, 1 - st(-46.5, -42, z)]), kamuflaz(v)); }
  if (/^miedMiesz[1-3]$/.test(co)) return siatka(miednicaMieszczanska(Number(co.at(-1))), [-28, 28, -29, 29, -40, 5], 0.7, () => [0, 0, 0]);
  if (/^miedSuk[1-4]$/.test(co)) return siatka(miednicaGalowa(Number(co.at(-1))), [-30, 30, -30, 30, -44, 5], 0.75, () => [0, 0, 0]);
  if (co === 'miedS') return siatka(miednicaSzturmowca, [-9, 9, -11, 11, -9, 6], 0.32, () => [0, 0, 0]);
  if (/^miedE[1-4]$/.test(co)) { const v = Number(co.at(-1)); return siatka(miednicaSzturmowca, [-9, 9, -11, 11, -9, 6], 0.32, () => [0, 0, 0], kamuflaz(v)); }
  if (co === 'helm') return siatka(helmSzturmowca, [-10.5, 10.5, -10, 10, -11, 11], 0.16, () => [0, 0, 0]);
  if (/^helmE[1-4]$/.test(co)) { const v = Number(co.at(-1)); return siatka(helmElitarny(v), [-10.5, 10.5, -10, 10, -11, 14], 0.16, () => [0, 0, 0], kamuflaz(v)); }
  if (co === 'helmD') return siatka(helmDroida, [-10.5, 10.5, -10, 10, -11, 17.5], 0.16, () => [0, 0, 0]);
  if (co === 'helmG') return siatka(helmGanda, [-10.5, 10.5, -10, 10, -11, 11], 0.16, () => [0, 0, 0]);
  if (co === 'helmW') return siatka(helmWookiego, [-10.5, 10.5, -11, 11, -12, 12], 0.16, () => [0, 0, 0]);
  if (co === 'miedD') return siatka(miednicaDamska, [-9, 9, -11, 11, -9, 6], 0.36, () => [0, 0, 0]);
  if (co === 'miedW') return siatka(miednicaWilka, [-12.5, 9, -11.5, 11.5, -23.5, 6], 0.34, () => [0, 0, 0]);
  if (co === 'nogaW') return siatka(nogaWilka, [-7, 10, -7.5, 7.5, -50, 8], 0.32, (z) => (z > -36 ? [0, 1, 1 - st(-26, -19, z)] : [1, 2, 1 - st(-46.5, -42, z)]));
  if (co === 'rekaW') return siatka(rekaWilka(), [-6.5, 6.5, -7, 7, -40, 7], 0.3, (z) => [0, 1, 1 - st(-19, -13, z)]);
  if (co === 'miedP') return siatka(miednicaPrzemytnika, [-9, 9, -11, 11, -9, 6], 0.34, () => [0, 0, 0]);
  if (co === 'mied') return siatka(miednica, [-9, 9, -11, 11, -9, 6], 0.36, () => [0, 0, 0]);
  if (co === 'tul') { STOPIEN = b === 'moff' ? b : Number(b) || 3; const v = /^pancerzE([1-4])$/.exec(a)?.[1], m = siatka(TULOWIE[a], [-9.5, 10.5, -14, 14, -9, 35], 0.36, (z) => [0, 1, st(1, 12, z)], v ? kamuflaz(Number(v)) : null); STOPIEN = 3; return m; }
  if (co === 'plecak') return siatka(plecak(Number(a), b[0] === '1', b[1] === '1'), [-31, 11, -13, 13, -10, 36], 0.46, () => [1, 1, 0]);      // sztywny, trzyma się klatki piersiowej
  if (co === 'rolka') return siatka(rolka, [-4.4, 4.4, -11.6, 11.6, -4.4, 4.4], 0.3, () => [0, 0, 0]);
  if (co === 'reka' && a.startsWith('pancerz')) { const v = /^pancerzE([1-4])$/.exec(a)?.[1], pole = v ? rekaSzturmowca() : a === 'pancerz' ? rekaPancerna() : a === 'pancerzO' ? rekaOficera() : a === 'pancerzS' ? rekaSzturmowca() : rekaDamska(); return siatka(pole, [-6, 6, -6.5, 6.5, -39.5, 7], 0.31, (z) => [0, 1, 1 - st(-19, -13, z)], v ? kamuflaz(Number(v)) : null); }
  if (co === 'reka') return siatka(reka(Number(a), Number(b)), [-6, 6, -6.5, 6.5, -39.5, 6], 0.33, (z) => [0, 1, 1 - st(-19, -13, z)]);
  if (GLOWY[a].model === 'wilk') return siatka(glowaWilka(), [-10.5, 13, -10, 10, -14.5, 14.5], 0.26, () => [0, 0, 0]);
  return siatka(GLOWY[a].w.profil ? glowaPortretowa(GLOWY[a].w.profil) : glowa(GLOWY[a].w), TWARZE[a]?.plec === 'k' ? [-15, 10, -10, 10, -16, 13] : [-12, 9.5, -9, 9, -14.5, 11], 0.29, () => [0, 0, 0]);
}
// Miejsce głowy na ekranie względem stóp, dla malowanej głowy na ciele z modelu: środek czaszki [x, y w dół] w px, głębokość, kierunek twarzy (jak kat) i przechył.
export function miejsceGlowy(z, kat, skala) {
  const [p, [F, , U]] = kosci(z).glowa, s = skala * SKALA, q = doWidoku(p, kat, 1), f = doWidoku([F[0], F[1], 0], kat, 1), u = doWidoku(U, kat, 1);
  return { x: q[0] * s, y: q[1] * s, z: q[2], kat: Math.atan2(f[2] / 0.906, f[0]), przechyl: Math.atan2(u[0], -u[1]) };
}

const JED = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
function bryla(b) {                                      // rekwizyt jako siatka: kapsuła, elipsoida albo zaokrąglone pudełko
  const V = [], I = [], S = 14, D = 20, os = b.t === 'k' ? (() => { const w = roz(b.b, b.a), U = dlug(w) > 1e-3 ? jed(w) : [0, 0, 1], F = prost(abs(U[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0], U); return [F, krz(U, F), U]; })() : b.o.map(jed), m = (c) => [0, 1, 2].map((i) => os[0][i] * c[0] + os[1][i] * c[1] + os[2][i] * c[2]);
  for (let i = 0; i <= S; i++) for (let j = 0; j <= D; j++) {
    const a = i / S * Math.PI, q = j / D * 2 * Math.PI; let n = [sin(a) * cos(q), sin(a) * sin(q), cos(a)], p, nn = n;
    if (b.t === 'k') p = add(n[2] >= 0 ? b.b : b.a, m(n), n[2] >= 0 ? b.rb ?? b.ra : b.ra);
    else if (b.t === 'e') { p = add(b.c, m(n.map((v, l) => v * b.h[l]))); nn = jed(n.map((v, l) => v / b.h[l])); }
    else { const w = (v) => Math.sign(v) * abs(v) ** 0.16; n = [w(sin(a)) * w(cos(q)), w(sin(a)) * w(sin(q)), w(cos(a))]; p = add(b.c, m(n.map((v, l) => v * b.h[l]))); nn = jed(n.map((v) => Math.sign(v) * abs(v) ** 9)); }
    V.push(...p, ...jed(m(nn)), 1, 0, 0, 0, 0); if (i < S && j < D) { const x = i * (D + 1) + j, y = x + D + 1; I.push(x, y, x + 1, x + 1, y, y + 1); }
  }
  return { V: new Float32Array(V), I: new Uint32Array(I) };
}
export function scena(cv) {
  const g = cv.getContext('webgl2', { antialias: true, alpha: true, preserveDrawingBuffer: true }); if (!g) throw new Error('Ta przeglądarka nie włączyła WebGL 2.');
  const pr = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, FS]]) { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); g.attachShader(pr, x); }
  g.linkProgram(pr); if (!g.getProgramParameter(pr, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(pr)); g.useProgram(pr); g.enable(g.DEPTH_TEST); g.enable(g.SCISSOR_TEST);
  const u = new Proxy({}, { get: (o, n) => (o[n] ??= g.getUniformLocation(pr, n)) }), siatki = {}; let reku = {}, plotnoP = {};
  const wgraj = (m, B) => {
    B.a ||= g.createVertexArray(); g.bindVertexArray(B.a); B.v ||= g.createBuffer(); B.i ||= g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, B.v); g.bufferData(g.ARRAY_BUFFER, m.V, g.STATIC_DRAW); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, B.i); g.bufferData(g.ELEMENT_ARRAY_BUFFER, m.I, g.STATIC_DRAW);
    for (const [l, n, o] of [[0, 3, 0], [1, 3, 12], [2, 2, 24], [3, 3, 32]]) { g.enableVertexAttribArray(l); g.vertexAttribPointer(l, n, g.FLOAT, false, 44, o); } B.n = m.I.length; return B;
  };
  const miedN = (dol) => STROJE[dol].mied || (STROJE[dol].damski ? 'miedD' : 'mied'), daj = (n) => (siatki[n] ||= wgraj(czescModelu(n), {}));
  g.uniform2f(u.uWy, -1e3, 1e3); const glowy3d = rysownikGlow(g); g.useProgram(pr);      // głowy z malowanych plansz
  // Rysuje postać w prostokącie [x, y, w, h] płótna (px od góry). o: { z poza, kat, skala, stopy [x, y], gora, dol, glowa, glowa3d: [siatka, obraz, podniesienie], plecak 1–3, rolki: skóry na plecaku, np. 'DDR', czesci, rozsuniecie }
  function postac([x, y, w, h], o, czysc = true) {
    const s = o.skala * SKALA, V = JED.map((v) => { const q = doWidoku(v, o.kat, 1); return [q[0], -q[1], q[2]]; }), U = ubior(o.gora, o.dol, o.ubior), L = kosci(o.z, U ? U.bark : STROJE[o.gora].damski ? 8.6 : BARK, STROJE[o.dol].damski ? 4.9 : BIODRO), pal0 = paleta(o.gora, o.dol, o.glowa, o.skora), pal = U ? (cz) => barwyU(pal0(cz), cz, U.u) : pal0, Y = cv.height - y - h;
    g.useProgram(pr); g.viewport(x, Y, w, h); g.scissor(x, Y, w, h); if (czysc) { g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); }
    g.uniformMatrix3fv(u.uV, false, V.flat()); g.uniform1f(u.uR, 1 / 260); const C = [], D = [], wi = (p) => [0, 1, 2].map((i) => p[0] * V[0][i] + p[1] * V[1][i] + p[2] * V[2][i]), rs = o.rozsuniecie || 0;
    for (const [a, b, r, c] of L.kap) { C.push(...wi(a), r); D.push(...wi(b), rs || o.czesci ? -1 : c); } g.uniform4fv(u.uC, C); g.uniform4fv(u.uD, D);
    const gdzie = (dx, dy) => g.uniform4f(u.uE, 2 * s / w, 2 * s / h, 2 * (o.stopy[0] + dx * rs * s) / w - 1, 1 - 2 * (o.stopy[1] + dy * rs * s) / h);
    const rysuj = (B, ko, q, cz, P, m = 1, gr = 0) => { g.bindVertexArray(B.a); while (ko.length < 3) ko = [...ko, ko[0]]; g.uniform3fv(u.uO, ko.flatMap((k) => k[0])); g.uniform1fv(u.uQ, [...q, 0, 0, 0].slice(0, 3)); g.uniformMatrix3fv(u.uA, false, ko.flatMap((k) => k[1].flat())); g.uniform1f(u.uM, m); g.uniform1f(u.uG, gr); g.uniform1f(u.uCz, cz); g.uniform4fv(u.uP, P.flat()); g.drawElements(g.TRIANGLES, B.n, g.UNSIGNED_INT, 0); };
    const przed = o.przed !== undefined, ma = (n) => (przed ? n.startsWith('reka') : n !== 'glowa' || !o.bezGlowy) && (!o.czesci || o.czesci.includes(n)), strona = Math.sin(o.kat) > -0.2 ? -1 : 1, [tulN, rekaN] = U ? [U.tul, U.reka] : goraCzesci(o.gora), helmU = U?.u.glowa;
    g.uniform1f(u.uZ, przed ? o.przed : -1e9);      // przed: tylko ręce i rekwizyty bliżej kamery niż ta głębokość, na malowaną głowę
    if (ma('nogi')) { gdzie(0, 14); const P = pal('nogi'); rysuj(daj(U?.mied || miedN(o.dol)), [L.tulow[0]], [0], 3, P); for (const i of [0, 1]) rysuj(daj(U?.noga || nogaN(o.dol, i)), L.nogi[i], [0, -UDO, -UDO - GOLEN], 2, P, i ? 1 : -1); }
    if (ma('tulow')) { gdzie(0, 0); rysuj(daj(tulN), L.tulow, [0, 0], 3, pal('tulow'), 1, (o.z.oddech || 0) * 0.008); }
    if (o.plecak && siatki[nazwaPlecaka(o.plecak, o.gora, o.ubior)] && !przed && !rs && !o.czesci) { gdzie(0, 0); rysuj(daj(nazwaPlecaka(o.plecak, o.gora, o.ubior)), L.tulow, [0, 0], 3, STROJE[o.gora].helm ? PALETA_WOJSKA : PALETA_PLECAKA);
      const [O, A] = L.tulow[1], sr = srodekPlecaka(o.plecak, U ? U.damski : STROJE[o.gora].damski, nazwaPlecaka(o.plecak, o.gora, o.ubior).endsWith('1')), M6 = ROLKI(o.plecak); if (o.rolki && siatki.rolka) [...o.rolki].slice(0, 6).forEach((n, i) => rysuj(daj('rolka'), [[add(add(O, A[0], sr + M6[i][0]), A[2], M6[i][1]), A]], [0], 9, PALETY_SKOR[n])); }
    for (const i of [0, 1]) if (ma(i ? 'rekaP' : 'rekaL')) { gdzie((i ? 1 : -1) * strona * 13, 0); rysuj(daj(rekaN), L.rece[i], [0, -RAMIE], 4 + i, pal('rece'), i ? 1 : -1); }
    const rozmiar = o.glowa3d && glowy3d.zeZdjec(o.glowa3d[0]) ? 1 : 1.13;      // czapki: głowy z plansz są większe niż ta ze zdjęć
    if (U && !rs && !o.czesci) for (const [m, n, zest] of U.dodatki) {
      const P = paletaU(zest), rk = ['barki', 'ramiona', 'przedramie'].includes(m), ng = ['uda', 'kolana', 'golenie', 'buty'].includes(m); if (przed && !rk) continue; gdzie(0, 0);
      if (rk) for (const i of [0, 1]) rysuj(daj(n), L.rece[i], [0, -RAMIE], 4 + i, P, i ? 1 : -1); else if (ng) for (const i of [0, 1]) rysuj(daj(n), L.nogi[i], [0, -UDO, -UDO - GOLEN], 2, P, i ? 1 : -1);
      else if (m === 'pas') rysuj(daj(n), L.tulow, [0, 0], 3, P); else if (m === 'spodnie') rysuj(daj(n), [L.tulow[0]], [0], 3, P); else rysuj(daj(n), [m === 'czapka' ? [L.glowa[0], L.glowa[1].map((v) => v.map((q) => q * rozmiar))] : L.glowa], [0], 1, P);
    }
    if (o.okulary && !helmU && !przed && o.glowa3d) { const P = Array(16).fill([...o.okulary[0], 0.5]); P[AKCENT] = [...o.okulary[1], 0.5]; gdzie(0, 0); rysuj(daj('okulary'), [L.glowa], [0], 1, P); }
    if (helmU) { /* hełm zestawu zastępuje głowę */ } else if (o.glowa3d) { glowy3d.rysuj(...o.glowa3d, L.glowa, V, [2 * s / w, 2 * s / h, 2 * o.stopy[0] / w - 1, 1 - 2 * o.stopy[1] / h], 1 / 260, U?.u.czapka ? rozmiar : 0); g.useProgram(pr); }
    if (helmU) { /* narysowany wyżej */ } else if (STROJE[o.gora].helm) { if (!przed && (!o.czesci || o.czesci.includes('glowa'))) { gdzie(0, -13); rysuj(daj(helmN(o.gora)), [L.glowa], [0], 1, pal('tulow')); } } else if (STROJE[o.gora].glowaM) { if (!przed && (!o.czesci || o.czesci.includes('glowa'))) { gdzie(0, -13); rysuj(daj(`gl_${STROJE[o.gora].glowaM}`), [L.glowa], [0], 1, pal('glowa')); } } else if (ma('glowa') && !o.glowa3d) { gdzie(0, -13); rysuj(daj(`gl_${o.glowa}`), [L.glowa], [0], 1, pal('glowa')); }
    if (STROJE[o.gora].peleryna && !U?.u.gora && !rs && !przed && (!o.czesci || o.czesci.includes('tulow'))) {      // materiał ma dwie strony i nie bierze cieni od kapsuł, bo na nich leży
      gdzie(0, 0); g.uniform1f(u.uW, 1); g.uniform4fv(u.uD, D.map((v, i) => (i % 4 === 3 ? -1 : v))); plotnoP = wgraj(peleryna(L, o.z.czas || 0, STROJE[o.gora]), plotnoP); rysuj(plotnoP, [[[0, 0, 0], JED]], [0], 9, Array.from({ length: 16 }, (_, i) => (i === METAL && STROJE[o.gora].lamowka) || STROJE[o.gora].peleryna)); g.uniform1f(u.uW, 0); g.uniform4fv(u.uD, D);
    }
    if (!rs && !o.czesci) { gdzie(0, 0); for (const b of rekwizyty(o.z, L.dl[0], L.dl[1])) { reku = wgraj(bryla(b), reku); rysuj(reku, [[[0, 0, 0], JED]], [0], 9, Array(16).fill([b.kol[0] / 290, b.kol[1] / 290, b.kol[2] / 290, b.sw ? 0 : b.kol[3] || 0.2])); } }
  }
  const przygotuj = () => ['mied', 'noga1', 'noga0', 'noga2', 'noga3', 'noga4', 'miedD', 'reka_pancerz', 'reka_pancerzD', 'reka_pancerzO', 'reka_1.5_0', 'reka_1.1_0', 'reka_1.1_1', ...Object.keys(TULOWIE).map((k) => `tul_${k}`), ...Object.values(STROJE).filter((s) => s.stopien).map((s) => `tul_${s.kroj}_${s.stopien}`), ...Object.keys(GLOWY).map((k) => `gl_${k}`)].map((n) => () => daj(n));
  // Same siatki bez szkieletu, na kwadrat w × w w rogu płótna; środek rysunku w (px, py).
  function rzeczy(w, { rz, kat }, skala, px, py) {
    const s = skala * SKALA, V = JED.map((v) => { const q = doWidoku(v, kat, 1); return [q[0], -q[1], q[2]]; }), Y = cv.height - w; g.useProgram(pr); g.viewport(0, Y, w, w); g.scissor(0, Y, w, w); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    g.uniformMatrix3fv(u.uV, false, V.flat()); g.uniform1f(u.uR, 1 / 260); g.uniform4fv(u.uC, Array(44).fill(0)); g.uniform4fv(u.uD, Array.from({ length: 44 }, (_, i) => (i % 4 === 3 ? -1 : 0))); g.uniform1f(u.uZ, -1e9); g.uniform1f(u.uW, 0); g.uniform1f(u.uG, 0); g.uniform1f(u.uCz, 9);
    g.uniform4f(u.uE, 2 * s / w, 2 * s / w, 2 * px / w - 1, 1 - 2 * py / w); g.uniform1fv(u.uQ, [0, 0, 0]); g.uniformMatrix3fv(u.uA, false, [JED, JED, JED].flat(2));
    for (const [n, P, z, m = 1, y = 0, wy = 0] of rz) { const B = siatki[n]; g.bindVertexArray(B.a); g.uniform3fv(u.uO, [0, y, wy, 0, y, wy, 0, y, wy]); g.uniform1f(u.uM, m); g.uniform2fv(u.uWy, z); g.uniform4fv(u.uP, P.flat()); g.drawElements(g.TRIANGLES, B.n, g.UNSIGNED_INT, 0); }
    g.uniform2f(u.uWy, -1e3, 1e3);
  }
  const czesci = (gora, dol, u) => { const U = ubior(gora, dol, u); return U ? [U.mied || miedN(dol), U.noga || nogaN(dol, 0), ...(U.noga ? [] : [nogaN(dol, 1)]), U.tul, U.reka, ...U.dodatki.map((d) => d[1]), ...(STROJE[gora].helm && !u.glowa ? [helmN(gora)] : [])] : czesciStroju(gora, dol); }, czesciStroju = (gora, dol) => [miedN(dol), ...new Set([nogaN(dol, 0), nogaN(dol, 1)]), ...goraCzesci(gora), ...(STROJE[gora].helm ? [helmN(gora)] : []), ...(STROJE[gora].glowaM ? [`gl_${STROJE[gora].glowaM}`] : [])];      // siatki potrzebne do stroju (bez głowy)
  return { postac, rzeczy, przygotuj, czesci, glowy3d, gotowa: (n) => !!siatki[n], wstaw: (n, m) => { siatki[n] ||= wgraj(m, {}); }, trojkaty: () => Object.values(siatki).reduce((s, b) => s + b.n / 3, 0) };
}
