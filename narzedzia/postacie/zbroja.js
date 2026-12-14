// Części ubioru z wypraw (narzedzia/misje/PROJEKT.md 21): jedenaście miejsc na ciele, trzy zestawy. Każda część to osobna siatka zakładana na zwykły
// strój, w układzie tej samej kości co ręka, noga albo tułów. Pancerz góry wymienia tułów i rękawy, hełm zastępuje głowę, a spodnie i buty zmieniają
// też barwę nogawek. Wzory pola i materiały daje plynne.js (h), żeby liczyły się w tym samym wątku.
export const MIEJSCA = ['glowa', 'gora', 'pas', 'spodnie', 'buty', 'kolana', 'barki', 'ramiona', 'przedramie', 'uda', 'golenie'];
const K = (r, g, b, s = 0.08) => [r / 255, g / 255, b / 255, s];
export const ZESTAWY = {
  zwiad: { tul: 'zwiad', tkanina: K(94, 97, 72), plyta: K(112, 74, 46, 0.3), dodatek: K(156, 138, 100), pas: K(56, 40, 29, 0.35), metal: K(152, 150, 142, 0.7), swiatlo: K(62, 150, 152, 0.9), dol: K(78, 72, 57), but: K(64, 46, 33, 0.35), dlon: K(66, 48, 35, 0.25) },
  kompozyt: { tul: 'pancerz', tkanina: K(50, 54, 60, 0.2), plyta: K(126, 135, 142, 0.5), dodatek: K(82, 89, 96, 0.45), pas: K(30, 32, 36, 0.4), metal: K(176, 182, 188, 0.85), swiatlo: K(238, 152, 42, 0.95), dol: K(52, 56, 62), but: K(38, 40, 45, 0.5), dlon: K(34, 36, 40, 0.3) },
  lowca: { tul: 'lowca', tkanina: K(104, 71, 49, 0.14), plyta: K(224, 212, 184, 0.35), dodatek: K(128, 104, 80), pas: K(58, 41, 30, 0.3), metal: K(146, 132, 108, 0.5), swiatlo: K(172, 54, 38, 0.3), dol: K(88, 64, 46), but: K(66, 49, 37, 0.25), dlon: K(72, 51, 38, 0.2) },
};

export function zbroja({ el, kap, pud, rura, sm, sx, st, dzwon, wez, korpus, faldy, kolnierz, rabek, mat }) {
  const { KURTKA, KLAPA, KOSZULA, PAS, METAL, CIEMNE, AKCENT } = mat, { hypot, abs, max, min, sin } = Math;
  // Futro: kępki ułożone włosem w dół, z szumu o losowych węzłach, żeby nie było regularnych prążków.
  const los = (i, j, k) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 - 0.5; };
  const szum = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), g = (t) => t * t * (3 - 2 * t), u = g(x - i), v = g(y - j), w = g(z - k), l = (a, b, t) => a + (b - a) * t; return l(l(l(los(i, j, k), los(i + 1, j, k), u), l(los(i, j + 1, k), los(i + 1, j + 1, k), u), v), l(l(los(i, j, k + 1), los(i + 1, j, k + 1), u), l(los(i, j + 1, k + 1), los(i + 1, j + 1, k + 1), u), v), w); };
  const futro = (x, y, z) => 0.95 * szum(x * 0.95, y * 0.95, z * 0.5) + 0.4 * szum(x * 2.1 + 9, y * 2.1, z * 0.9);
  const reka = (x, y, z) => min(kap(x, y, z, [0, -0.3, 0], [-0.2, 0, -16], 4, 3.3), kap(x, y, z, [-0.2, 0, -16], [0, 0, -28.4], 3.3, 2.75));
  let bryczesy = false;                                  // spodnie mundurowe są szerokie na udzie: część na udo musi objąć także je
  const noga = (x, y, z) => { const d = nogaProsta(x, y, z); return bryczesy ? sm(d, el(x, y - 2.4, z + 15.4, 5.1, 5.7, 6.4), 3) : d; };
  const nogaProsta = (x, y, z) => sm(sm(kap(x, y, z, [0, 0, 0], [0.4, 0, -22.5], 4.85, 4), kap(x, y, z, [0.2, 0, -22.5], [0, 0, -42.5], 4.1, 3.7), 2), el(x + 1, y, z + 28, 3.9, 3.7, 8), 2);
  const lydka = (x, y, z) => sm(noga(x, y, z), kap(x, y, z, [-0.5, 0, -31.5], [0, 0, -44], 4.6, 3.5), 1);
  const stopa = (x, y, z) => sm(sm(kap(x, y, z, [-2.2, 0, -45.6], [6.6, 0.5, -46.4], 3, 2.3), kap(x, y, z, [0, 0, -40], [0.3, 0, -45], 3.4, 3.2), 2), el(x - 5.6, y - 0.4, z + 46.2, 3.8, 3, 2.4), 1.2);
  const tasma = (d, z, u, s = 0.65, g = 0.75) => wez(sx(d - g, abs(z - u) - s, 0.2), PAS);      // taśma dookoła na wysokości u
  const kaptur = (x, y, z) => sx(sm(el(x + 1.5, y, z - 1.5, 8.5, 7.7, 8), el(x + 2, y, z + 6.5, 6.6, 7.2, 5.6), 3), x - 4 + 0.05 * z * z * 0.4, 1.1);
  const C = {
    zwiad: {
      glowa(x, y, z) {                                   // kaptur, skórzana maska z goglami i filtrem, chusta
        const a = abs(y), m = el(x - 1, y, z + 0.6, 6.5, 5.7, 7.2);
        wez(kaptur(x, y, z) + 0.2 * sin(z * 0.9 + a * 1.1 - x * 0.5) * st(3, 8, hypot(y, z)), KURTKA); wez(max(m, 1 - x), KLAPA);
        wez(sx(m - 0.3, max(abs(z - 1.2) - 0.8, a < 1 ? 9 : 0.5 - x), 0.2), PAS);
        wez(rura(a - 2.6, z - 1.2, x - 6.3, 2.25, 2.1, 1.5, 0.4), METAL); wez(el(x - 7.5, a - 2.6, z - 1.2, 0.95, 1.7, 1.6), AKCENT); wez(kap(x, y, z, [7.2, -0.8, 1.2], [7.2, 0.8, 1.2], 0.45, 0.45), METAL);
        wez(kap(x, y, z, [5.4, 0, -3.8], [7.7, 0, -4.4], 2.3, 1.7), KOSZULA); wez(rura(y, z + 4.5, x - 9, 1.35, 1.35, 0.5, 0.2), CIEMNE); wez(kap(x, a, z, [5.2, 2.7, -4.4], [6.7, 4, -5], 1.35, 1.35), METAL); wez(kap(x, a, z, [6.7, 4, -5], [7.2, 4.4, -5.2], 1.05, 1.05), CIEMNE);
        wez(rura(x + 0.3, y, z + 9.4, 6.3, 6.5, 2.4, 1.9) + 0.3 * sin(z * 2 + Math.atan2(y, x) * 3), KOSZULA);
      },
      barki(x, y, z) { const d = el(x, y + 0.3, z + 0.5, 5.3, 5.2, 5.9); wez(sx(d + 0.16 * dzwon(abs(x) - 3, 0.28) + 0.16 * dzwon(z + 2.6, 0.28), max(-1.5 - y - z * 0.25, -4.9 - z, abs(x) - 4.3), 1), KLAPA); tasma(reka(x, y, z), z, -6.6, 0.6); wez(pud(x - 3.9, y - 1.8, z + 6.6, 0.8, 0.9, 0.8, 0.2), METAL); },
      ramiona(x, y, z) { const d = reka(x, y, z); wez(sx(d - 1 + 0.2 * dzwon((z + 10.6) % 1.7 + 0.85, 0.3), max(abs(z + 10.4) - 2.5, -0.6 - y), 0.6), KLAPA); tasma(d, z, -8.4, 0.45, 0.7); tasma(d, z, -12.2, 0.45, 0.7); },
      przedramie(x, y, z) { const d = reka(x, y, z), q = abs(y); wez(sx(d - 0.85 - 0.25 * st(-24, -19, z), max(-27.6 - z, z + 18.2), 0.5), KLAPA); for (const u of [-19.8, -22.2, -24.6, -26.6]) { wez(sx(d - 1.25, max(abs(z - u + (x < 0 ? y * 0.35 : 0)) - 0.28, x < 0 ? q - 1.5 : 1), 0.1), PAS); } wez(sx(d - 1.2, abs(z + 18.8) - 0.5, 0.2), PAS); wez(sx(d - 1.1, abs(z + 27) - 0.5, 0.2), PAS); },
      pas(x, y, z) { wez(rura(x, y, z - 3, 7.7, 9.9, 1.5, 0.5), PAS); wez(pud(x - 7.6, y, z - 3, 0.7, 1.6, 1.5, 0.3), METAL); for (const [f, u, g, w, c] of [[6.2, 5, 1.6, 1.7, 2.1], [2, 9.6, 2.2, 1.4, 2.7]]) { const q = abs(y) - u; wez(pud(x - f, q, z - 1.6, g, w, c, 0.6), KLAPA); wez(pud(x - f - 0.15, q - 0.1, z - 1.6 - c * 0.6, g + 0.2, w + 0.2, 0.9, 0.4), KOSZULA); } wez(kap(x, y, z, [-7.8, -3.4, 2.6], [-7.8, 3.4, 2.6], 1.7, 1.7), KOSZULA); },      // ładownice i zwinięty koc
      spodnie(x, y, z) { const a = abs(y); wez(sx(el(x + 0.6, y, z + 1.6, 6.5, 8.3, 6.4), max(x + 1.4, a - 6.4, -7 - z, z - 1), 0.6) + 0.12 * dzwon(a, 0.4), KLAPA); },
      uda(x, y, z) { const d = noga(x, y, z); wez(pud(x + 0.2, y - 5, z + 12.4, 2.6, 1.4, 3.8, 0.7), KLAPA); wez(pud(x + 0.2, y - 5.3, z + 9.4, 2.8, 1.5, 1.2, 0.5), KOSZULA); wez(pud(x + 0.2, y - 6.9, z + 10.2, 0.6, 0.3, 0.6, 0.15), METAL); for (const u of [-9.4, -15]) tasma(d, z, u, 0.6, 0.55); },
      kolana(x, y, z) { const d = noga(x, y, z), p = sx(el(x - 1.4, y, z + 22.6, 4.3, 4.2, 4.5), 1 - x, 0.8); wez(p + 0.16 * dzwon(z + 21, 0.3) + 0.16 * dzwon(z + 24.2, 0.3), KLAPA); tasma(d, z, -19.6, 0.5, 0.5); tasma(d, z, -25.6, 0.5, 0.5); },
      golenie(x, y, z) { const d = lydka(x, y, z), q = abs(y); wez(sx(d - 0.8, max(-40.5 - z, z + 27.2), 0.5), KLAPA); for (let u = -29.5; u > -40; u -= 2.4) wez(sx(d - 1.2, max(abs(z - u) - 0.4, y < 0 ? 2 : -x - 2.6), 0.15), PAS); for (let u = -29.5; u > -40; u -= 2.4) wez(pud(x - 1, y - hypot(4.3, 0) - 0.6, z - u, 0.7, 0.5, 0.6, 0.15), METAL); wez(sx(d - 1.05, abs(z + 27.6) - 0.5, 0.2), PAS); void q; },
      buty(x, y, z) { const d = stopa(x, y, z); wez(sx(d - 0.45, max(abs(x - 3) - 0.8, z + 41.6), 0.25), PAS); wez(sx(d - 0.5, max(abs(z + 41.4) - 0.8, -50 - z), 0.25), PAS); wez(sx(d - 0.35, max(6.4 - x, -48 - z), 0.3), KLAPA); wez(pud(x - 1, y - 3.9, z + 41.4, 0.8, 0.5, 0.8, 0.2), METAL); },
    },
    kompozyt: {
      glowa(x, y, z) {                                   // zamknięty hełm: szeroka szyba, osłona szczęki, grzebień, krążki łączności
        const a = abs(y); let s = sm(sm(el(x + 0.7, y, z - 1.8, 8.3, 7.6, 7.7), el(x + 0.4, y, z + 3.2, 7.5, 7.2, 6.4), 2), el(x - 3.4, y, z + 4.8, 5, 4.6, 4.2), 1.2); s = sx(s, -7.7 + (x < 0 ? 0.1 * x : 0) - z, 0.8);
        const szyba = max(abs(z - 0.9 + a * 0.08) - 2.1 + a * 0.07, 1.4 - x);
        wez(s + 0.35 * dzwon(szyba, 0.4) + 0.2 * dzwon(z - 5.2 + a * 0.12, 0.28), KLAPA); wez(sx(s - 0.22, szyba + 0.35, 0.3), AKCENT);
        wez(sx(s - 0.75, max(a - 1.1, 3.6 - z, -7.2 - x), 0.4), KOSZULA); wez(sx(rura(x + 0.8, z - 0.2, a - 7.5, 2.6, 2.6, 1.1, 0.4), -9, 0.2), KOSZULA); wez(rura(x + 0.8, z - 0.2, a - 8.5, 1.3, 1.3, 0.4, 0.2), METAL);
        for (const u of [-3.9, -5, -6.1]) wez(sx(s - 0.2, max(abs(z - u) - 0.28, a - 2.4, 4 - x), 0.1), CIEMNE); wez(sx(s - 0.45, max(abs(a - 5 + z * 0.1) - 0.55, abs(z + 4.6) - 1.9, 1 - x), 0.25), KOSZULA);
        wez(rura(x + 0.4, y, z + 8.9, 4.9, 4.8, 2.7, 0.8) + 0.16 * sin(z * 4), KURTKA);
      },
      barki(x, y, z) {
        const a = abs(x), d = el(x, y + 0.2, z + 0.2, 6.2, 6.1, 6.5), e = el(x, y + 0.2, z + 1.7, 5.7, 5.7, 7); wez(sx(d, max(-1.4 - y - z * 0.25, -2.9 - z, a - 5.1), 0.6), KLAPA); wez(sx(d - 0.3, max(abs(z + 2.2) - 0.55, -0.6 - y, a - 5), 0.2), KOSZULA);
        wez(sx(e, max(-1 - y, z + 3.1, -7.4 - z, a - 4.6), 0.5), KLAPA); wez(pud(x, y - 6.4, z - 1.4, 1.5, 0.45, 0.9, 0.2), AKCENT);
      },
      ramiona(x, y, z) { const d = reka(x, y, z), a = abs(x); wez(sx(d - 1.5, max(0.1 - y, abs(z + 10.8) - 3, a - 3.4), 0.5) + 0.3 * dzwon(a, 0.3), KLAPA); tasma(d, z, -9.2); tasma(d, z, -12.6); wez(sx(el(x + 2.4, y, z + 16, 2.2, 2.6, 2.9), x + 1.2, 0.4), KOSZULA); },      // z łokietnikiem
      przedramie(x, y, z) { const d = reka(x, y, z), a = abs(x); wez(sx(d - 1.15 - 0.35 * st(-23, -19, z), max(-27.6 - z, z + 18.4), 0.5) + 0.3 * dzwon(a - 2.3, 0.25) * (y > 0 ? 1 : 0), KLAPA); wez(pud(x, y - 4.2, z + 22.6, 1.5, 0.75, 2.8, 0.3), KOSZULA); wez(pud(x, y - 4.75, z + 21.7, 1, 0.4, 1.3, 0.15), AKCENT); wez(pud(x, y - 4.75, z + 24.4, 0.9, 0.4, 0.5, 0.1), METAL); },
      pas(x, y, z) { wez(rura(x, y, z - 3.2, 7.8, 10, 1.6, 0.4), PAS); wez(pud(x - 7.7, y, z - 3.2, 0.8, 2.1, 1.7, 0.3), KLAPA); wez(pud(x - 8.3, y, z - 3.2, 0.5, 0.9, 0.5, 0.15), AKCENT); for (const u of [4.2, 7.2]) wez(pud(x - 7 + (u - 4.2) * 0.75, abs(y) - u, z - 2.8, 1, 1.25, 2, 0.35), KOSZULA); wez(pud(x - 0.4, abs(y) - 10, z - 2.4, 2.2, 1.1, 2.5, 0.5), KOSZULA); wez(pud(x + 7.8, y, z - 2.8, 1.5, 3.6, 2.1, 0.5), KOSZULA); },
      spodnie(x, y, z) { const a = abs(y), s = el(x + 0.4, y, z + 1, 6.9, 8.6, 6.5); wez(sx(s, x > 0 ? max(a - 1.8 - max(0, z + 7) * 0.5, -7 - z, z - 0.5) : max(a - 3 - max(0, z + 7) * 0.5, -6.6 - z, z - 0.5), 0.5), KLAPA); wez(sx(s - 0.2, max(6.4 - a, -5.6 - z, z - 1, abs(x) - 3.6), 0.5), KLAPA); },
      uda(x, y, z) { const d = noga(x, y, z), k = z + 5.2 - max(-2, min(3, y)) * 0.5; wez(sx(d - 1.2 - 0.3 * st(-9, -4, z), max(-17.8 - z, k, -1.8 - x - max(0, y)), 0.6) + 0.3 * dzwon(y - 1.6, 0.35) * (x > 0 ? 1 : 0), KLAPA); tasma(d, z, -8.4, 0.6, 0.6); tasma(d, z, -15.6, 0.6, 0.6); },
      kolana(x, y, z) { const d = noga(x, y, z), p = el(x - 1.7, y, z + 22.6, 4.5, 4.4, 4.3); wez(sx(p, 1.2 - x, 0.5), KLAPA); wez(pud(x - 6, y, z + 22.6, 0.6, 2.3, 1.9, 0.4), KOSZULA); tasma(d, z, -22.6, 1.2, 0.7); },
      golenie(x, y, z) { const d = lydka(x, y, z), q = abs(y); wez(sx(d - 1.1 - 0.5 * st(1.3, 0, q) * st(1, 3, x), max(-40.6 - z, z + 27 - max(0, x) * 0.28, -2.6 - x), 0.5), KLAPA); wez(sx(d - 1.5, max(abs(z + 38.8) - 0.8, -2.2 - x), 0.25), KOSZULA); for (const u of [-30, -36]) tasma(d, z, u, 0.7, 0.6); wez(pud(x - 4.9, y, z + 30.4, 0.6, 0.45, 1.4, 0.15), AKCENT); },
      buty(x, y, z) { const d = stopa(x, y, z); wez(sx(d - 0.65, max(4.8 - x, -48.4 - z), 0.35), KLAPA); wez(sx(d - 0.6, max(x + 1, -48.4 - z, z + 42.6), 0.35), KLAPA); wez(sx(d - 0.5, max(abs(x - 3.2) - 0.7, z + 42), 0.2), PAS); wez(sx(d - 0.75, abs(z + 41) - 0.8, 0.25), KOSZULA); },
    },
    lowca: {
      glowa(x, y, z) {                                   // futrzany kaptur i maska z czaszki drapieżnika
        const a = abs(y), m = sm(el(x - 0.8, y, z - 0.6, 7, 6.1, 7), el(x - 4, y, z + 5, 4, 3.6, 3.2), 1.6), oko = hypot((a - 2.6) / 1.9, (z - 0.9 - (a - 2.6) * 0.3) / 1.25) - 1;
        wez(kaptur(x, y, z) + futro(x, y, z), KOSZULA); wez(rura(x + 0.3, y, z + 9, 7, 7.2, 2.6, 2) + futro(x, y, z) * 1.3, KOSZULA);
        wez(sx(m, 1.6 - x, 0.5) + 0.22 * dzwon(y - 0.5 - 0.6 * sin(z * 1.4), 0.2) * st(3, 4, z) - 0.45 * dzwon(z - 2.9 - (a - 2.6) * 0.3, 0.6) * st(5.2, 4, a), KLAPA); if (x > 3) { wez(sx(m - 0.12, oko, 0.2), CIEMNE); wez(sx(m - 0.12, max(a * 1.4 + abs(z + 2.2) - 1.5, -3.6 - z), 0.1), CIEMNE); for (const u of [0, 1.1, 2.2]) wez(sx(m - 0.15, max(abs(a - u) - 0.16, abs(z + 6.2) - 1), 0.1), CIEMNE); }
        wez(kap(x, a, z, [6.4, 2.6, -5.6], [9.2, 3.3, -3], 0.85, 0.2), KLAPA); wez(min(kap(x, a, z, [2.4, 4.6, 6], [1.2, 7, 8], 1.35, 0.95), kap(x, a, z, [1.2, 7, 8], [2.2, 7.8, 10.6], 0.95, 0.2)), KLAPA); wez(sx(m - 0.16, max(abs(a - 5) - 0.35, abs(z + 1.5) - 2.2, 2 - x), 0.1), AKCENT);
      },
      barki(x, y, z) { const d = el(x, y + 0.2, z + 0.2, 5.7, 5.6, 6.2); wez(sx(d + futro(x, y, z) * 1.2, max(-1.8 - y - z * 0.3, -5 - z, abs(x) - 4.8), 0.9), KOSZULA); wez(sx(el(x, y - 0.3, z - 0.7, 5.2, 5.6, 5.4), max(-y - z * 0.25, 0.2 - z * 0.4 - y * 0.2, abs(x) - 3.2), 0.5), KLAPA); for (const u of [-2, 0, 2]) wez(kap(x, y, z, [u, 4.2, 3], [u * 1.5, 6.9 - abs(u) * 0.4, 6.2 - abs(u) * 0.4], 1, 0.18), KLAPA); },
      ramiona(x, y, z) { const d = reka(x, y, z); for (const u of [-8.2, -10.2, -12.2]) wez(sx(d - 0.75, abs(z - u + x * 0.18) - 0.75, 0.3), PAS); wez(sx(sx(d - 1.5, 0.6 - y, 0.4), max(abs(z + 10.2) - 2.9 + x * x * 0.18, abs(x) - 2.2), 0.5), KLAPA); },
      przedramie(x, y, z) { const d = reka(x, y, z), t = Math.atan2(y, x) * 2.4; wez(sx(d - 0.7, max(-27.8 - z, z + 18), 0.4), PAS); wez(sx(d - 1.25 + 0.5 * dzwon(abs(((t % 1.9) + 1.9) % 1.9 - 0.95) - 0.95, 0.22), max(abs(z + 22.8) - 3.6, -1.4 - y), 0.4), KLAPA); for (const u of [-18.4, -27.4]) wez(sx(d - 1.2 + futro(x, y, z) * 0.6, abs(z - u) - 0.9, 0.4), KOSZULA); },
      pas(x, y, z) { wez(rura(x, y, z - 3, 7.6, 9.8, 1.7, 0.7) + 0.12 * sin(z * 3 + y), PAS); wez(sx(el(x - 8, y, z - 3, 1.3, 2.6, 2.3), -9, 0.2), KLAPA); wez(hypot(abs(y) - 0.9, z - 3.5, x - 9) - 0.6, CIEMNE); for (const [f, u] of [[6.6, 4.6], [5.4, 6.8], [3.6, 8.6]]) wez(kap(x, abs(y), z, [f, u, 1.4], [f + 0.8, u + 0.4, -2.2 + (u - 4.6) * 0.3], 0.75, 0.2), KLAPA); wez(pud(x - 0.4, abs(y) - 10, z - 1.4, 2, 1.4, 2.7, 0.9), KOSZULA); },
      spodnie(x, y, z) { const a = abs(y); wez(sx(el(x + 0.4, y, z + 3.4, 7.2, 8.6, 9), max(a - 3.4 + 0.5 * sin(z * 1.6), -11.4 - z - 0.5 * sin(y * 2.4), z - 0.5, 2.6 - abs(x)), 0.5) + 0.12 * sin(y * 1.2 + z * 0.4), KURTKA); wez(sx(el(x + 0.4, y, z + 3.4, 7.4, 8.7, 9.2) + futro(x, y, z) * 0.7, max(a - 3.6, abs(z + 10.8) - 1, 2.6 - abs(x)), 0.4), KOSZULA); },
      uda(x, y, z) { const d = noga(x, y, z); wez(sx(d - 0.95 + 0.1 * sin(z * 1.3 + y), max(-17.6 - z - 0.6 * sin(y * 1.7), z + 5.4, -1.2 - x - max(0, y)), 0.5), KURTKA); wez(sx(d - 1.1 + futro(x, y, z) * 0.8, max(abs(z + 17.2) - 1.1, -1.6 - x - max(0, y)), 0.4), KOSZULA); for (const u of [-9, -13.4]) { wez(sx(d - 1.35, abs(z - u) - 0.5, 0.2), PAS); wez(sx(d - 1.75, max(abs(z - u) - 1.5 + abs(y - 2) * 0.28, 2 - x, abs(y - 2) - 2.6), 0.5), KLAPA); } },
      kolana(x, y, z) { const d = noga(x, y, z), p = el(x - 1.8, y, z + 22.4, 4.3, 4, 4.6); wez(sx(p, max(1.4 - x, abs(y) - 3.6), 0.6) - 0.3 * dzwon(z + 22.4, 1), KLAPA); wez(kap(x, y, z, [5.6, 0, -21.6], [8.4, 0, -19.6], 1.1, 0.2), KLAPA); tasma(d, z, -20, 0.6, 0.6); tasma(d, z, -25, 0.6, 0.6); },
      golenie(x, y, z) { const d = lydka(x, y, z), q = abs(y); wez(sx(d - 0.7 + futro(x, y, z) * 0.5, max(-40 - z, z + 28), 0.5), KOSZULA); for (const u of [0, 2.5]) wez(sx(d - 1.5 - (u ? 0 : 0.4), max(abs(q - u) - 0.95, -39.4 - z + u * 0.8, z + 28 + u * 0.5, 1 - x), 0.4), KLAPA); for (const u of [-30.4, -34.4, -38.2]) wez(sx(d - 1.25, abs(z - u + y * 0.15) - 0.5, 0.2), PAS); },
      buty(x, y, z) { const d = stopa(x, y, z); wez(sx(d - 0.8 + futro(x, y, z) * 0.8, max(abs(z + 41.6) - 1.5, -60 - z), 0.5), KOSZULA); for (const u of [1.6, 4]) wez(sx(d - 0.4, max(abs(x - u + (z + 45) * 0.3) - 0.5, z + 42.4), 0.2), PAS); wez(sx(d - 0.4, max(6.8 - x, -48 - z), 0.3), KLAPA); },
    },
  };
  const TULOWIE = {
    zwiad(x, y, z) {                                     // kurtka polowa, skórzana kamizelka z kieszeniami, pas przez pierś, chusta
      const a = abs(y), k0 = korpus(x, y, z, 0.2), f = faldy(x, y, z); wez(max(sm(korpus(x, y, z, 0.5) + f, rabek(x, y, z, -3.4, 6.6, 8.8), 2.2), -3.6 - z), KURTKA);
      wez(sx(k0 - 1.2, max(5.4 - z, z - 26 + max(0, 3.6 - a) * (x > 0 ? 1 : 0.2), a - 7.4 + max(0, z - 19) * 0.28, x > 0 ? 0.3 - a : -9), 0.6) + f * 0.4, KLAPA);
      if (x > 0) { wez(kap(x, y, z, [6.6, 0, 7], [6.7, 0, 21], 0.4, 0.4), METAL); for (const u of [11, 18]) { wez(pud(x - 6.6 + max(0, 12 - u) * 0.2, a - 4, z - u, 1.1, 1.9, 1.9, 0.5), KLAPA); wez(pud(x - 6.9 + max(0, 12 - u) * 0.2, a - 4, z - u - 1.3, 1.2, 2.1, 0.8, 0.35), KOSZULA); } }
      wez(sx(k0 - 1.9, abs(y * 0.78 - (z - 16) * 0.56) - 0.95, 0.25), PAS); wez(rura(x - 0.2, y, z - 30, 5.6, 5.8, 2.1, 1.5) + 0.28 * sin(z * 2.1 + Math.atan2(y, x) * 3), KOSZULA);
    },
    lowca(x, y, z) {                                     // skórzany kaftan, futrzany kołnierz, żebra z kości na piersi i plecach
      const a = abs(y), k0 = korpus(x, y, z, 0.2), f = faldy(x, y, z), u = ((z - 9) % 3.1 + 3.1) % 3.1 - 1.55; wez(max(sm(korpus(x, y, z, 0.55) + f * 0.8, rabek(x, y, z, -5.5, 6.8, 9), 2.4), -5.4 - z + 0.7 * sin(y * 1.7)) + (x > 0 ? 0.2 * dzwon(y - (z - 12) * 0.1, 0.35) : 0), KURTKA);
      wez(max(sm(korpus(x, y, z, 0.7), rabek(x, y, z, -5.6, 7, 9.2), 2.4) + futro(x, y, z), abs(z + 4.6) - 1.3), KOSZULA);
      wez(sx(k0 - 1.7 + 0.25 * u * u, max(abs(u + a * a * 0.02) - 1.05, 9 - z, z - 24.4, a - 6.3 + abs(z - 18) * 0.16, 1.2 - abs(x)), 0.4), KLAPA); wez(sx(k0 - 1.95, max(abs(a - 2.4) - 0.35, 8.6 - z, z - 24.4), 0.15), PAS);
      wez(rura(x + 0.2, y, z - 28.6, 6.9, 8.4, 2.5, 1.9) + futro(x, y, z) * 1.5, KOSZULA); if (x > 0) wez(kap(x, a, z, [6, 1, 26], [7.4, 0.5, 23.4], 0.8, 0.2), KLAPA);
    },
  };
  // Pole, prostopadłościan i dokładność siatki; kość podaje plynne.js
  const R = (a, b) => [-8.5, 8, -7, 9.5, a, b], N = (a, b) => [-8, 11, -8, 8.5, a, b];
  const P = { glowa: [[-12, 11.5, -11.5, 11.5, -13.5, 12], 0.22], pas: [[-12, 11.5, -14, 14, -4, 8], 0.32], spodnie: [[-10, 9.5, -12, 12, -14, 5], 0.36], barki: [R(-9, 8), 0.3], ramiona: [R(-20, -6), 0.3], przedramie: [R(-30, -16), 0.28], uda: [N(-20, 0), 0.32], kolana: [N(-29, -16), 0.3], golenie: [N(-42.5, -24), 0.3], buty: [N(-50, -38), 0.3] };
  return { futro, TULOWIE, czesc: (zestaw, miejsce, of) => { bryczesy = !!of && miejsce === 'uda'; return [C[zestaw][miejsce], ...(bryczesy ? [[-8, 11, -8, 11.5, -24, 0], 0.32] : P[miejsce])]; } };
}
