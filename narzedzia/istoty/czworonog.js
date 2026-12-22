// Czworonóg z brył: wspólny szkielet i pozy planszy istot (uklad.js). Gatunek to same wymiary, barwy i ozdoby (gatunki.js).
// Układ [przód, prawo, góra] w metrach, ziemia na 0. Nogi: 0 lewa przednia, 1 prawa przednia, 2 lewa tylna, 3 prawa tylna.
import { k, kula, e, p, add, roz, dot, dlug, jed, krz, mix, prost } from '../postacie/bryly.js';

const RAD = Math.PI / 180, kier = (st) => [Math.cos(st * RAD), 0, Math.sin(st * RAD)];
// Kolano albo łokieć między a i b; zgiecie: kierunek, w który wystaje staw.
function staw(a, b, l1, l2, zgiecie) {
  let d = roz(b, a), l = dlug(d); const maks = (l1 + l2) * 0.995; if (l > maks) { b = add(a, jed(d), maks); d = roz(b, a); l = maks; }
  const u = jed(d), q = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - q * q));
  return [add(add(a, u, q), prost(zgiecie, u), h), b];
}

// Pozy. n: [wysunięcie stopy w przód, uniesienie, zgięcie stopy] od miejsca pod barkiem albo biodrem; tul: [uniesienie, przód w górę °, wygięcie grzbietu];
// szyja: [szyja °, łeb °, skręt łba °] względem spoczynku gatunku; pysk: rozwarcie °; ogon: [kąt nasady w górę °, podwinięcie na odcinku °, w bok];
// zer: pysk na tej wysokości nad ziemią (m). Długości nóg i tułowia mnoży q.krok. uszy: [lewe, prawe], 1 do przodu, -1 położone.
const chod = (f) => { f = ((f % 1) + 1) % 1; return f < 0.62 ? [0.24 - 0.48 * f / 0.62, 0, f > 0.5 ? (f - 0.5) * 2.2 : 0] : [-0.24 + 0.48 * (f - 0.62) / 0.38, Math.sin((f - 0.62) / 0.38 * Math.PI) * 0.15, 0.5 - (f - 0.62)]; };
const marsz = (i) => { const t = 0.04 + i / 6; return { n: [chod(t + 0.25), chod(t + 0.75), chod(t), chod(t + 0.5)], tul: [i % 3 === 1 ? 0.015 : -0.005, 0, 0.02], szyja: [-6 + (i % 3) * 3, 0, 0], pysk: 0, uszy: [0.2, 0.2], ogon: [-14, 7, i < 3 ? 0.12 : -0.12] }; };
const stoj = [[0.03, 0, 0], [-0.05, 0, 0], [-0.1, 0, 0], [0.05, 0, 0]];
export const POZY = {
  "bieg 1": { n: [[-0.12, 0.2, 0.6], [-0.22, 0.14, 0.6], [0.34, 0.14, -0.1], [0.24, 0.2, 0]], tul: [0.1, -1, 0.1], szyja: [0, 0, 0], pysk: 6, uszy: [-1, -1], ogon: [16, 6, 0] },
  "bieg 2": { n: [[0.16, 0.32, 0.5], [0.0, 0.3, 0.7], [0.3, 0, 0], [0.42, 0.04, -0.1]], tul: [0.04, 5, 0.09], szyja: [2, 0, 0], pysk: 6, uszy: [-1, -1], ogon: [10, 6, 0] },
  "bieg 3": { n: [[0.46, 0.3, 0], [0.36, 0.34, 0.2], [-0.14, 0, 0.2], [-0.02, 0, 0.1]], tul: [0.04, 9, 0.02], szyja: [4, 0, 0], pysk: 8, uszy: [-1, -1], ogon: [6, 5, 0] },
  "bieg 4": { n: [[0.5, 0.14, -0.1], [0.58, 0.24, -0.1], [-0.52, 0.1, 0.9], [-0.44, 0.04, 0.8]], tul: [0.08, 3, -0.05], szyja: [-6, 0, 0], pysk: 8, uszy: [-1, -1], ogon: [14, 3, 0] },
  "bieg 5": { n: [[0.16, 0, 0], [0.34, 0, 0], [-0.46, 0.3, 0.9], [-0.54, 0.26, 0.9]], tul: [0.02, -5, 0], szyja: [4, 0, 0], pysk: 8, uszy: [-1, -1], ogon: [24, 4, 0] },
  "bieg 6": { n: [[-0.28, 0, 0.5], [-0.1, 0, 0.2], [-0.06, 0.34, 0.6], [-0.18, 0.38, 0.7]], tul: [0.03, -8, 0.06], szyja: [8, 0, 0], pysk: 6, uszy: [-1, -1], ogon: [26, 5, 0] },
  "marsz 1": marsz(0), "marsz 2": marsz(1), "marsz 3": marsz(2), "marsz 4": marsz(3), "marsz 5": marsz(4), "marsz 6": marsz(5),
  "nasłuchuje 1": { n: stoj, tul: [0.02, 2, 0.01], szyja: [26, 0, 0], pysk: 0, uszy: [1, 1], ogon: [-20, 8, 0] },
  "nasłuchuje 2": { n: stoj, tul: [0.02, 2, 0.01], szyja: [24, 2, -52], pysk: 0, uszy: [1, 0.2], ogon: [-20, 8, 0.12] },
  "nasłuchuje 3": { n: stoj, tul: [0.02, 2, 0.01], szyja: [24, 2, 52], pysk: 0, uszy: [0.2, 1], ogon: [-20, 8, -0.12] },
  "pasie się 1": { n: [[0.2, 0, 0], [-0.1, 0, 0], [-0.08, 0, 0], [0.08, 0, 0]], tul: [-0.04, -7, 0.04], zer: 0, szyja: [0, 0, 0], pysk: 8, uszy: [0, 0], ogon: [-22, 7, 0.1] },
  "pasie się 2": { n: [[0.2, 0, 0], [-0.1, 0, 0], [-0.08, 0, 0], [0.08, 0, 0]], tul: [-0.04, -7, 0.04], zer: 0, szyja: [2, 2, -24], pysk: 0, uszy: [0.4, -0.2], ogon: [-22, 7, -0.16] },
  "pasie się 3": { n: [[0.2, 0, 0], [-0.1, 0, 0], [-0.08, 0, 0], [0.08, 0, 0]], tul: [-0.02, -4, 0.03], zer: 0.45, szyja: [0, 0, 8], pysk: 10, uszy: [0.3, 0.3], ogon: [-22, 7, 0.02] },
  "taranuje": { n: [[0.34, 0.2, 0.2], [0.16, 0, 0], [-0.4, 0, 0.6], [-0.2, 0.1, 0.5]], tul: [-0.04, -8, 0.06], szyja: [-30, -46, 0], pysk: 0, uszy: [-1, -1], ogon: [30, 4, 0] },
  "stoi": { n: stoj, tul: [0.01, 2, 0.02], szyja: [20, 0, 4], pysk: 0, uszy: [0.5, 0.5], ogon: [-34, 12, 0.14] },
  "węszy": { n: stoj, tul: [-0.04, -5, 0.04], zer: 0.2, szyja: [0, 14, 14], pysk: 0, uszy: [0.5, 0.5], ogon: [-12, 7, -0.12] },
  "warczy": { n: [[0.14, 0, 0], [0.02, 0, 0], [-0.14, 0, 0], [0.02, 0, 0]], tul: [-0.06, -4, 0.06], szyja: [-4, 6, 0], pysk: 30, uszy: [-1, -1], ogon: [-4, 5, 0.1] },
  "żeruje": { n: [[0.2, 0, 0], [-0.04, 0, 0], [-0.04, 0, 0], [0.06, 0, 0]], tul: [-0.07, -11, 0.05], zer: 0, szyja: [0, 0, 8], pysk: 24, uszy: [-0.5, -0.5], ogon: [-12, 7, -0.12] },
  "przyczaja się": { n: [[0.26, 0, 0], [0.12, 0, 0], [0.14, 0, 0.1], [0.04, 0, 0.1]], tul: [-0.3, -7, 0.07], szyja: [-16, 6, 0], pysk: 20, uszy: [-1, -1], ogon: [4, 3, 0.16] },
  "skacze": { n: [[0.6, 0.62, -0.2], [0.5, 0.5, -0.2], [-0.56, 0.12, 0.9], [-0.66, 0.06, 0.9]], tul: [0.26, 21, -0.05], szyja: [2, 4, 0], pysk: 42, uszy: [-1, -1], ogon: [-34, 6, 0] },
  "gryzie": { n: [[0.36, 0, 0], [0.2, 0, 0], [-0.26, 0, 0.3], [-0.12, 0, 0.2]], tul: [-0.1, -9, 0], szyja: [-8, 2, -10], pysk: 30, uszy: [-1, -1], ogon: [16, 5, -0.14] },
  "trafiona": { n: [[0.22, 0.22, 0.2], [0.12, 0, 0], [0.12, 0, 0], [-0.04, 0, 0]], tul: [-0.07, 11, 0.09], szyja: [20, 22, 34], pysk: 30, uszy: [-1, -0.4], ogon: [-44, 18, -0.2] },
  "pada": { n: [[0.3, 0.06, 0.2], [0.1, 0.1, 0.5], [0.18, 0.02, 0.2], [-0.06, 0.02, 0.3]], tul: [-0.36, -9, 0.05], szyja: [-22, -6, 16], pysk: 16, uszy: [-0.6, -0.6], ogon: [2, 2, 0.16], przechyl: 34 },
  "leży": { n: [[0.26, 0.1, 0.3], [0.04, 0.2, 0.6], [0.18, 0.12, 0.3], [-0.14, 0.18, 0.4]], tul: [-0.12, 0, 0.05], szyja: [-30, 6, 0], pysk: 12, uszy: [-0.6, -0.6], ogon: [-4, 3, 0.1], przechyl: 84, zamkniete: true },
};

// Bryły gatunku q w pozie. Zwraca metry; skalę i rzut dokłada szablony.html.
export function czworonog(q, nazwa) {
  const z = POZY[nazwa], b = [], K = q.kol, m = q.masa, kr = q.krok, T = [0, 0, q.wys + z.tul[0] * kr], poch = z.tul[1], wyg = z.tul[2] * kr;
  const os = kier(poch), gora = kier(poch + 90), L = q.tulow / 2, bok = [0, 1, 0];
  const pkt = (f, r, u) => add(add(add(T, os, f), bok, r), gora, u + wyg * (1 - (f / L) ** 2) + q.klab * (f / L));   // f, r, u względem środka tułowia
  // Tułów: klatka, brzuch, zad.
  b.push(e(pkt(L * 0.58, 0, -0.03 * m), [os, bok, gora], [L * 0.74, q.szer * m, q.gleb * m], K));
  b.push(k(pkt(L * 0.5, 0, 0.0), pkt(-L * 0.75, 0, 0.02), q.szer * 0.95 * m, q.szer * 0.86 * m, K));
  b.push(e(pkt(-L * 0.78, 0, 0.0), [os, bok, gora], [L * 0.5, q.szer * 0.9 * m, q.gleb * 0.82 * m], K));
  // Szyja i łeb: kąty w świecie, skręt z podziałem na szyję i łeb. zer: wysokość pyska nad ziemią przy pasieniu.
  const sz0 = pkt(L * 0.98, 0, 0.05 * m), G = q.glowa; let ks = q.szyjaKat + z.szyja[0], kl = q.lebKat + z.szyja[1];
  if (z.zer !== undefined) { kl = q.zerKat + z.szyja[1]; ks = Math.asin(Math.max(-0.99, Math.min(0.7, (z.zer + 0.05 - sz0[2] - G * 0.95 * Math.sin(kl * RAD)) / q.szyja))) / RAD; }
  const w3 = (kat, sk) => [Math.cos(kat * RAD) * Math.cos(sk * RAD), Math.cos(kat * RAD) * Math.sin(sk * RAD), Math.sin(kat * RAD)];
  const sd = w3(ks, z.szyja[2] * 0.35), sm = add(add(sz0, sd, q.szyja * 0.5), [0, 0, 1], z.zer !== undefined ? 0.04 : -0.03 * m), sz1 = add(sz0, sd, q.szyja);
  b.push(k(pkt(L * 0.6, 0, 0.02), sm, q.szyjaR * 1.45, q.szyjaR * 1.08, K), k(sm, sz1, q.szyjaR * 1.08, q.szyjaR * 0.78, K));
  q.kark?.(b, pkt(L * 0.75, 0, q.gleb * 0.8 * m), sm, sz1);
  const ld = w3(kl, z.szyja[2]), lb = [-Math.sin(z.szyja[2] * RAD), Math.cos(z.szyja[2] * RAD), 0], lg = jed(krz(ld, lb));
  const l = (f, r, u) => add(add(add(sz1, ld, f * G), lb, r * G), lg, u * G);
  q.leb({ b, l, ld, lb, lg, G, uszy: z.uszy, rozwarcie: z.pysk * RAD, zamkniete: z.zamkniete, K });
  // Ogon: łańcuch kapsuł, coraz cieńszy.
  { let a = pkt(-L * 1.08, 0, 0.06 * m), ka = 180 - z.ogon[0] + poch; const n = 7, dl = q.ogon / n, r = (i) => q.ogonR * (1 - i / n * 0.86);
    for (let i = 0; i < n; i++) { const s = [Math.cos(ka * RAD), z.ogon[2] * (i + 1) / n * 2, Math.sin(ka * RAD)], c = add(a, jed(s), dl); b.push(k(a, c, r(i), r(i + 1), K)); q.ogonOzdoba?.(b, a, c, i, n); a = c; ka += z.ogon[1] * -1; } }
  // Nogi.
  for (let i = 0; i < 4; i++) {
    const prz = i < 2, s = i % 2 ? 1 : -1, [df, un, sr] = z.n[i], f0 = prz ? L * 0.7 : -L * 0.84, bio = pkt(f0, s * q.szer * 0.72 * m, -0.02);
    const lapa = [f0 + df * kr + (prz ? 0.02 : -0.03), s * q.szer * 0.8 * m, un * kr + q.stopa], h = prz ? q.nadgarstek : q.skok, ks2 = (prz ? 94 - sr * 80 : 78 - sr * 45) * RAD;
    const pieta = add(lapa, [-Math.cos(ks2) * h, 0, Math.sin(ks2) * h]), [ko, kon] = staw(bio, pieta, prz ? q.ramie : q.udo, prz ? q.przedramie : q.golen, prz ? [q.kolanoPrz, 0, -0.1] : [1, 0, 0.1]);
    const st = add(lapa, roz(kon, pieta)), c = q.noga * m, g1 = jed(roz(ko, bio));
    b.push(k(bio, ko, c * 1.25, c, K), k(ko, kon, c, c * 0.66, K), k(kon, st, c * 0.66, c * 0.6, K));
    b.push(e(add(bio, roz(ko, bio), 0.28), [g1, bok, jed(krz(g1, bok))], [dlug(roz(ko, bio)) * 0.62, q.szer * 0.46 * m, (prz ? 0.6 : 0.78) * q.gleb * m], K));
    const pal = sr > 0.45 ? jed([0.6, 0, -0.8]) : sr < -0.05 ? jed([0.9, 0, 0.35]) : [1, 0, 0];      // w powietrzu zwisa, w skoku sięga
    q.lapa(b, st, pal, c);
  }
  q.grzbiet?.(b, pkt, L, m);
  if (z.przechyl) przewroc(b, z.przechyl * RAD);
  return b;
}
// Przechył na prawy bok (nogi w stronę widza w lewym profilu), a potem opuszczenie na ziemię.
function przewroc(b, a) {
  const c = Math.cos(a), s = Math.sin(a), ob = (v) => [v[0], v[1] * c + v[2] * s, -v[1] * s + v[2] * c]; let dol = 1e9;
  for (const q of b) for (const kl of ['a', 'b', 'c']) if (q[kl]) { q[kl] = ob(q[kl]); }
  for (const q of b) { if (q.o) q.o = q.o.map(ob); if (q.t === 'k') dol = Math.min(dol, q.a[2] - q.ra, q.b[2] - q.rb); else dol = Math.min(dol, q.c[2] - Math.hypot(...q.h.map((h, i) => h * q.o[i][2]))); }
  let sr = 0, n = 0; for (const q of b) { const v = q.a || q.c; sr += v[1]; n++; } sr /= n;
  for (const q of b) for (const kl of ['a', 'b', 'c']) if (q[kl]) { q[kl] = [q[kl][0], q[kl][1] - sr, Math.max(q[kl][2] - dol, 0)]; }
}
