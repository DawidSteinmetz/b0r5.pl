// Manekin 3D: rysuje całe plansze postaci (każda poza z POSTACIE.POZY w każdym kierunku). Z niego są szablony dla grafika
// i generatora obrazów (assets/postacie/szablony) oraz gotowe postacie domyślne (assets/postacie/szturmowiec, cywil).
// Pozy: pozy.js. Rysowanie brył: bryly.js. Stroje: PAL i bryly() poniżej.
import { add, roz, dot, krz, dlug, jed, mix, prost, k, kula, p, e, rysujBryly, doWidoku, CE, SKALA } from './bryly.js';
import { poza, JEZDZIEC, ZSIADA } from './pozy.js';
import { ZESTAWY } from './zestawy.js';

// ---------- Szkielet ----------
const UDO = 22.5, GOLEN = 22, RAMIE = 16, PRZEDR = 15.5, TULOW = 29, BARK = 9.8, BIODRO = 4.6;   // px planszy, jak wzrost 96
function staw(a, b, l1, l2, biegun) {                    // kinematyka odwrotna dwóch kości: [zgięcie, koniec]
  let v = roz(b, a), d = dlug(v); const mx = l1 + l2 - 0.05;
  if (d > mx) { b = add(a, v, mx / d); v = roz(b, a); d = mx; }
  const u = jed(v), x = (d * d + l1 * l1 - l2 * l2) / (2 * d || 1), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  return [add(add(a, u, x), prost(biegun, u), y), b];
}

// ---------- Stroje: szkielet → bryły ----------
const PAL = {
  manekin: { cialo: [176, 180, 186, 0.15], lewa: [120, 128, 140, 0.15], staw: [86, 92, 102, 0.1] },
  cywil: { kurtka: [108, 84, 62, 0.06], klapa: [84, 64, 46, 0.06], koszula: [172, 164, 146, 0.05], spodnie: [62, 66, 76, 0.05], buty: [40, 33, 29, 0.3], pas: [54, 42, 33, 0.2], skora: [198, 156, 120, 0.1] },
  oficer: { kurtka: [84, 92, 62, 0.06], klapa: [74, 81, 54, 0.06], koszula: [74, 81, 54, 0.06], spodnie: [76, 84, 58, 0.05], buty: [24, 24, 26, 0.5], pas: [26, 26, 28, 0.4], skora: [198, 156, 120, 0.1], czapka: [74, 81, 54, 0.06] },
  szturmowiec: { plyta: [232, 236, 240, 0.55], spod: [30, 32, 37, 0.2], ciemne: [16, 17, 20, 0.6], szary: [128, 136, 146, 0.2] },
  // Szare wzory „Podstawowej”: jasna góra, ciemny dół, wyraźny pas. Kobieta ma węższe barki i talię.
  ...Object.fromEntries(['m', 'k'].map((plec) => ['wzor_' + plec, { plec, kroj: 'koszula', kurtka: [196, 200, 206, 0.1], klapa: [170, 175, 182, 0.1], koszula: [196, 200, 206, 0.1], spodnie: [92, 102, 118, 0.08], buty: [40, 42, 48, 0.3], pas: [58, 62, 70, 0.3], skora: [150, 150, 152, 0.1] }])),
  ...Object.fromEntries(Object.entries(ZESTAWY).map(([n, z]) => [n, { ...z, buty: z.obuwie, niskie: z.buty === 'niskie' }])),
};
const CZARNY = [34, 36, 42, 0.5], METAL = [104, 110, 118, 0.5], ZIEL = [0, 255, 0, 0];
const OS = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

// Osie głowy [przód, prawo, góra]: góra z kręgosłupa, odchylona tak, żeby twarz patrzyła w stronę z.gl (leżący zadziera głowę).
export function osieGlowy(z, kark = 0.75) { const kr = jed(z.kreg), tw = jed(z.gl), g0 = jed(add(kr, tw, -dot(kr, tw) * kark)), [wp, wf] = z.prz || [0, 0], gU = wp || wf ? jed(add(add(g0, jed(krz(g0, tw)), wp), tw, wf)) : g0, gF = prost(tw, gU); return [gF, krz(gU, gF), gU]; }
// skora: manekin | cywil | oficer | szturmowiec | nazwa z zestawy.js. glowa: 'pelna' (postać z własną głową), 'kula' (zielona kula w miejscu głowy), 'brak'.
export function bryly(z, skora, glowa = 'pelna') {
  const B = [], P = PAL[skora], kr = jed(z.kreg);
  const bR = prost(z.bark, kr), pr = jed(krz(bR, kr)), hR = prost(z.bio, kr), hp = jed(krz(hR, kr));     // prawo × góra = przód
  const O = [pr, bR, kr], Oh = [hp, hR, kr], T = (f, r, u) => add(add(add(z.mied, pr, f), bR, r), kr, u);
  const noga = [0, 1].map((i) => { const b = add(z.mied, hR, i ? BIODRO : -BIODRO); return [b, ...staw(b, z.st[i], UDO, GOLEN, z.kol[i])]; });
  const reka = [0, 1].map((i) => { const b = T(0, i ? BARK : -BARK, TULOW - 3); return [b, ...staw(b, z.dlon[i], RAMIE, PRZEDR, z.lok[i])]; });
  const Og = osieGlowy(z), [gF, gR, gU] = Og;
  const szyja = T(0.5, 0, TULOW + 1.5), G = add(add(szyja, gU, 7.6), gF, 1), g3 = (f, r, u) => add(add(add(G, gF, f), gR, r), gU, u);
  const odc = (a, b, x, y) => [mix(a, b, x), mix(a, b, y)];
  if (skora === 'manekin') {
    B.push(e(T(0, 0, TULOW * 0.7), O, [5.6, 9.2, 10.5], P.cialo), e(T(0, 0, 9), O, [4.8, 6.4, 8], P.cialo), e(z.mied, Oh, [5.4, 7.6, 6], P.staw), k(T(0, 0, TULOW - 1), szyja, 3, 2.7, P.staw));
    for (const i of [0, 1]) {
      const kc = i ? P.cialo : P.lewa, [a, b, c] = noga[i], [d, f, h] = reka[i], pal = jed(z.palce[i]);
      B.push(k(...odc(a, b, 0.08, 0.92), 5, 3.9, kc), kula(b, 3.9, P.staw), k(...odc(b, c, 0.1, 0.95), 3.9, 2.8, kc), k(add(c, pal, -2), add(c, pal, 7), 2.6, 2.1, kc));
      B.push(kula(d, 3.7, P.staw), k(...odc(d, f, 0.12, 0.92), 3.2, 2.7, kc), kula(f, 2.9, P.staw), k(...odc(f, h, 0.1, 0.9), 2.8, 2.1, kc), kula(h, 2.6, kc));
    }
    if (glowa === 'pelna') B.push(e(G, Og, [7.2, 6, 8], P.cialo), e(g3(6.6, 0, -0.6), Og, [2, 1.1, 2], P.staw), p(g3(5.8, 0, 2), Og, [1, 4.2, 0.7], 0.4, P.staw));
  } else if (P.kroj) zestaw();
  else if (skora !== 'szturmowiec') {
    B.push(e(T(0, 0, TULOW * 0.68), O, [5.9, 9.4, 11], P.kurtka), p(T(0, 0, 8), O, [4.9, 7.4, 9], 3.5, P.kurtka), p(add(z.mied, kr, -1), Oh, [5, 7.2, 4], 3, P.spodnie));
    B.push(p(T(0, 0, 1.2), O, [5.5, 7.9, 1.3], 0.8, P.pas), p(T(5.2, 0, 1.2), O, [0.8, 1.7, 1.4], 0.4, METAL), p(T(4.6, 0, 18), O, [1.6, 1.7, 9], 1, P.koszula));
    for (const r of [-3.6, 3.6]) B.push(p(T(3.9, r, 20), O, [2, 1.5, 8.4], 1, P.klapa));
    if (P.czapka) B.push(p(T(5.8, -4.2, 22), O, [0.5, 2, 1], 0.3, [170, 60, 48, 0.2]), p(add(z.mied, kr, -2.5), Oh, [5.9, 8, 4.5], 2.6, P.kurtka));   // odznaka, poły munduru
    B.push(k(T(0, 0, TULOW - 2), add(szyja, gU, 1), 4.3, 3.6, P.kurtka), k(szyja, add(szyja, gU, 3), 2.9, 2.8, P.skora));
    for (const i of [0, 1]) {
      const [a, b, c] = noga[i], [d, f, h] = reka[i], pal = jed(z.palce[i]);
      B.push(k(a, b, 5.2, 4.1, P.spodnie), k(...odc(b, c, 0, 0.6), 4.1, 3.6, P.spodnie), k(...odc(b, c, 0.45, 1), 3.9, 3.2, P.buty), k(add(c, pal, -2.2), add(c, pal, 7.2), 3, 2.4, P.buty));
      B.push(k(d, f, 4.1, 3.3, P.kurtka), k(...odc(f, h, 0, 0.82), 3.3, 2.7, P.kurtka), k(...odc(f, h, 0.8, 0.88), 2.9, 2.9, P.koszula), kula(h, 2.6, P.skora), k(h, add(h, roz(h, f), 0.14), 2, 1.5, P.skora));
    }
    if (glowa === 'pelna') {
      const s = P.skora, ciem = [46, 36, 30, 0.1];
      B.push(e(G, Og, [6.4, 5.5, 7.4], s), e(g3(6, 0, -1), Og, [1.6, 0.9, 1.5], s), e(g3(-1.4, 0, 0.4), Og, [5.9, 5.8, 5.6], ciem));
      for (const r of [-2.2, 2.2]) B.push(kula(g3(5.6, r, 0.6), 0.8, ciem));
      if (P.czapka) B.push(p(g3(-0.2, 0, 4.6), Og, [6.8, 6.3, 2.6], 1.8, P.czapka), p(g3(6.6, 0, 2.6), Og, [2.4, 4.4, 0.6], 0.5, P.buty));
      else B.push(e(g3(-0.8, 0, 3), Og, [6.4, 5.9, 5], ciem));
    }
  } else {
    const W = P.plyta, S = P.spod, C = P.ciemne;
    B.push(p(T(0, 0, 13), O, [4.6, 7.2, 13], 3, S), p(T(1, 0, 21.5), O, [5.4, 9, 6.4], 3.4, W), p(T(-4.6, 0, 20), O, [2.6, 7.2, 7], 1.6, W), p(T(-6.6, 0, 14.5), O, [1.6, 4, 1.8], 1.2, P.szary));
    B.push(p(T(0.8, 0, 9.5), O, [4.9, 7, 4.6], 2.4, W), p(T(5.5, 2.6, 10), O, [0.5, 1.6, 1.4], 0.3, P.szary), p(T(0, 0, 2.6), O, [5.7, 8, 2], 1, W), p(T(5.4, 0, 2.6), O, [0.9, 2.2, 1.5], 0.4, P.szary));
    for (const r of [-5, 5]) B.push(p(T(5.2, r, 2.4), O, [1, 1.4, 1.9], 0.4, W));
    B.push(p(add(z.mied, kr, -2.2), Oh, [4.7, 6, 4], 2.4, W), k(T(0, 0, TULOW - 2), add(szyja, gU, 2), 4, 3.8, S), k(T(-6.2, -4, 0.6), T(-6.2, 4, 0.6), 1.8, 1.8, W));
    for (const i of [0, 1]) {
      const [a, b, c] = noga[i], [d, f, h] = reka[i], pal = jed(z.palce[i]), g = jed(roz(c, b)), prz = prost(z.kol[i], g);
      B.push(k(a, b, 4, 3.2, S), k(...odc(a, b, 0.2, 0.8), 5.3, 4.5, W), k(b, c, 3.2, 2.8, S), k(...odc(b, c, 0.2, 0.84), 4.4, 3.7, W), p(add(b, prz, 2.2), [prz, krz(prz, g), g], [2, 3, 3.2], 1.4, W));
      B.push(k(add(c, pal, -2.2), add(c, pal, 7.4), 3, 2.5, W), kula(add(c, [0, 0, 1]), 3.1, W));
      B.push(k(d, f, 3, 2.7, S), e(add(d, bR, i ? 1 : -1), O, [4.6, 4, 4.8], W), k(...odc(d, f, 0.35, 0.82), 3.8, 3.4, W), k(f, h, 2.7, 2.3, S), k(...odc(f, h, 0.18, 0.8), 3.6, 3, W), kula(h, 2.6, S), k(h, add(h, roz(h, f), 0.14), 2, 1.5, S));
    }
    if (glowa === 'pelna') {
      B.push(e(g3(0, 0, 1.4), Og, [7.8, 7.2, 7], W), p(g3(0.4, 0, -3.6), Og, [7.4, 7.2, 3.6], 2.6, W), p(g3(1.2, 0, 3), Og, [7, 7, 0.6], 0.5, C), p(g3(7.4, 0, -1.4), Og, [1.2, 1, 1.8], 0.6, W), p(g3(7.3, 0, -3.9), Og, [1, 2.7, 0.6], 0.4, C), p(g3(7.2, 0, -5.8), Og, [1.2, 1.5, 1], 0.5, P.szary));
      for (const s of [-1, 1]) B.push(p(g3(6.9, s * 3.2, 0.2), Og, [1.3, 2.1, 1.35], 0.6, C), kula(g3(6.8, s * 3.6, -5.6), 1.1, C), p(g3(-0.5, s * 7, -2), Og, [2.2, 0.8, 2.6], 0.5, P.szary));
    }
  }
  // Warstwa każdej bryły: pas i wszystko pod nim to dół, reszta góra. Według niej tnie się ubrania (maski.js).
  const DOL = new Set([P.spodnie, P.buty, P.pas, P.lampas, METAL]); for (const b of B) b.w = DOL.has(b.kol) ? 2 : 1;
  if (glowa === 'kula') B.push(kula(G, 8, ZIEL, 1));
  return B.concat(rekwizyty(z, reka[0][2], reka[1][2]));

  // Zestaw ubrań do mieszania (zestawy.js): te same miejsca styku góry i dołu w każdym kroju.
  function zestaw() {
    const kob = P.plec === 'k', sz = kob ? 0.87 : 1, bd = kob ? 1.06 : 1, rk = kob ? 0.88 : 1, rek = P.kroj === 'kamizelka' ? P.koszula : P.kurtka;
    B.push(e(T(0, 0, TULOW * 0.68), O, [5.9, 9.4 * sz, 11], P.kurtka), p(T(0, 0, 8), O, [4.9, 7.4 * (kob ? 0.88 : 1), 9], 3.5, P.kurtka), p(add(z.mied, kr, -1), Oh, [5, 7.2 * bd, 4], 3, P.spodnie));
    if (kob) B.push(e(T(3.4, 0, 19), O, [4, 6.6, 4], P.kurtka));
    B.push(p(T(0, 0, 1.2), O, [5.5, 7.9 * (kob ? 0.97 : 1), 1.3], 0.8, P.pas), p(T(5.2, 0, 1.2), O, [0.8, 1.7, 1.4], 0.4, METAL));
    const przod = kob ? 1.4 : 0;
    if (P.kroj === 'kurtka') { B.push(p(T(4.6, 0, 15), O, [1.6, 2.2, 12], 1, P.koszula)); for (const r of [-4, 4]) B.push(p(T(3.9, r, 17), O, [2, 1.6, 11.4], 1, P.klapa)); }
    if (P.kroj === 'koszula') B.push(p(T(4.9 + przod, 0, 14.5), O, [1.2, 0.8, 11.5], 0.5, P.klapa), p(T(5.6, kob ? -3.6 : -4.4, 20), O, [0.6 + przod, 1.7, 1.6], 0.4, P.klapa));
    if (P.kroj === 'kamizelka') { for (const u of [8.5, 14]) B.push(p(T(0, 0, u), O, [6.4, 8.6 * sz, 1], 0.6, P.klapa)); B.push(p(T(5.2, 0, 23), O, [1.2, 1.9, 4], 0.8, P.koszula)); }
    if (P.kroj === 'liberia') {
      for (const r of [-2.8, 2.8]) for (const u of [7, 11.5, 16, 20.5]) B.push(kula(T(5.7 + (u > 14 ? przod : 0), r, u), 0.85, P.klapa));
      for (const i of [0, 1]) B.push(p(T(0, (i ? 1 : -1) * 7.4 * sz, 25.4), O, [3.2, 2.6, 0.8], 0.5, P.klapa));
      B.push(p(T(0, 0, 3.4), O, [5.7, 8 * sz, 0.6], 0.4, P.klapa));
    }
    B.push(k(T(0, 0, TULOW - 2), add(szyja, gU, 1), 4.3 * rk, 3.6 * rk, P.kroj === 'liberia' ? P.klapa : P.kroj === 'kamizelka' ? P.koszula : P.kurtka), k(szyja, add(szyja, gU, 3), 2.9 * rk, 2.8 * rk, P.skora));
    for (const i of [0, 1]) {
      const [a, b, c] = noga[i], [d, f, h] = reka[i], pal = jed(z.palce[i]), bok = i ? 1 : -1;
      B.push(k(a, b, 5.2, 4.1, P.spodnie));
      if (P.niskie) B.push(k(...odc(b, c, 0, 0.94), 4.1, 3.5, P.spodnie)); else B.push(k(...odc(b, c, 0, 0.6), 4.1, 3.6, P.spodnie), k(...odc(b, c, 0.45, 1), 3.9, 3.2, P.buty));
      if (P.lampas) B.push(k(add(a, hR, bok * 4.5), add(b, hR, bok * 3.5), 0.9, 0.9, P.lampas), k(add(b, hR, bok * 3.5), add(mix(b, c, 0.9), hR, bok * 2.9), 0.9, 0.9, P.lampas));
      B.push(k(add(c, pal, -2.2), add(c, pal, 7.2), 3, 2.4, P.buty));
      B.push(k(d, f, 4.1 * rk, 3.3 * rk, rek), k(...odc(f, h, 0, 0.82), 3.3 * rk, 2.7 * rk, rek), k(...odc(f, h, 0.78, 0.88), 2.9 * rk, 2.9 * rk, P.kroj === 'kurtka' ? P.koszula : P.klapa), kula(h, 2.6 * rk, P.skora), k(h, add(h, roz(h, f), 0.14), 2, 1.5, P.skora));
    }
    if (glowa === 'pelna') { const s = P.skora; B.push(e(G, Og, [6.4, 5.5, 7.4], s), e(g3(6, 0, -1), Og, [1.6, 0.9, 1.5], s), e(g3(-0.8, 0, 2.4), Og, [6.4, 5.9, 5.4], [46, 36, 30, 0.1])); }
  }
}

// Rekwizyty należą do póz, więc wyglądają tak samo na każdej planszy.
export function rekwizyty(z, L, R) {
  const B = [];
  if (z.bron) {
    const { p: q, d } = z.bron, u = prost([0, 0, 1], d), r = krz(u, d), o = [d, r, u], w = (a, b, c) => add(add(add(q, d, a), r, b), u, c);
    if (z.bron.typ === 'pistolet') {
      B.push(p(w(3.2, 0, 2.7), o, [5.2, 1.05, 1.35], 0.4, CZARNY), k(w(7, 0, 3), w(11, 0, 3), 0.8, 0.8, METAL), k(q, w(-1.3, 0, -2.6), 1.35, 1.35, CZARNY), p(w(7.4, 0, 4.4), o, [0.4, 0.3, 0.6], 0.1, METAL), p(w(-1, 0, 4.3), o, [0.5, 0.7, 0.5], 0.1, METAL));
      if (z.blysk) B.push(e(w(14, 0, 3), o, [3.6, 2, 1.9], [255, 92, 48, 0], 1), e(w(13.6, 0, 3), o, [2.2, 2.2, 1.1], [255, 236, 190, 0], 1));
    } else if (z.bron.typ === 'noz') B.push(k(w(-2.4, 0, 0), w(2.2, 0, 0), 1.1, 1.1, CZARNY), p(w(2.6, 0, 0), o, [0.5, 1.5, 1], 0.2, METAL), p(w(7.4, 0, 0.1), o, [4.8, 0.35, 1], 0.2, [198, 208, 218, 0.8]));
    else {
    B.push(p(w(5, 0, 2.6), o, [8, 1.4, 1.9], 0.6, CZARNY), k(w(12, 0, 2.9), w(23, 0, 2.9), 1.15, 1.15, METAL), k(w(1, 0, 6), w(9, 0, 6), 1.2, 1.2, CZARNY));
    B.push(p(w(6.5, -2.6, 2.4), o, [1.6, 2.6, 1], 0.4, METAL), k(q, w(-1.2, 0, -2.6), 1.4, 1.4, CZARNY), k(w(-3, 0, 2.4), w(-9, 0, 1.6), 1, 1.3, CZARNY));
    if (z.blysk) B.push(e(w(26.5, 0, 2.9), o, [4.5, 2.6, 2.4], [255, 92, 48, 0], 1), e(w(26, 0, 2.9), o, [3, 2.8, 1.5], [255, 236, 190, 0], 1));
    }
  }
  if (z.stolek) {
    const [a, b] = z.mied;
    B.push(e([a, b, 21.8], OS, [10.5, 10.5, 2.8], [92, 66, 58, 0.15]), k([a, b, 3], [a, b, 20], 2, 2, METAL), e([a, b, 1.2], OS, [7.5, 7.5, 1.5], METAL)); for (const b of B.slice(-3)) b.w = 2;                                               // stołek: warstwa dołu
  }
  if (z.kubek !== undefined) B.push(k(add(R, [2.5, -1, 0]), add(R, [2.5 - z.kubek * 2.2, -1, 4.5 - z.kubek]), 2, 2.3, [120, 150, 168, 0.5]));
  if (z.skaner) { const o = [[1, 0, 0.5], [0, 1, 0], [-0.5, 0, 1]]; B.push(p(add(L, [2, 4, 2]), o, [1.6, 5, 3.4], 0.8, CZARNY), p(add(L, [0.7, 4, 2.7]), o, [0.8, 3.8, 2.4], 0.3, [96, 220, 190, 0], 1)); }
  if (z.skrzynia) B.push(p([20, 0, 55], OS, [8, 10.5, 7], 1, [98, 104, 92, 0.2]), p([20, 0, 55], OS, [8.4, 10.9, 1], 0.4, CZARNY));
  // Za barem: szkło stoi pionowo nad dłonią, butelka przechyla się o podany kąt (0: pionowo).
  const SZKLO = [150, 196, 214, 0.7], PIWO = [206, 150, 52, 0.4], BURSZTYN = [168, 84, 30, 0.5], SCIERKA = [228, 200, 104, 0.05], STAL = [196, 204, 214, 0.7], MOSIADZ = [222, 168, 62, 0.6], BIEL = [226, 226, 220, 0.05], wD = (s) => (s === 'L' ? L : R);
  if (z.szklanka) { const q = wD(z.szklanka); B.push(k(add(q, [2.2, 0, -1]), add(q, [2.2, 0, 5.5]), 2, 2.6, SZKLO)); }
  if (z.kufel) { const q = wD(z.kufel); B.push(k(add(q, [2.6, 0, -2]), add(q, [2.6, 0, 4.5]), 3, 3, PIWO), k(add(q, [2.6, 0, 4.8]), add(q, [2.6, 0, 6]), 3.1, 3, BIEL)); }
  if (z.szmatka) { const q = wD(z.szmatka); B.push(p(add(q, [1.5, 0, -1.6]), OS, [4.2, 4.4, 1.3], 1, SCIERKA), p(add(q, [2, 2.5, -2.4]), OS, [2, 2, 2], 1, SCIERKA)); }
  if (z.butelka !== undefined) { const a = z.butelka, d = [Math.sin(a) * 0.35, -Math.sin(a), Math.cos(a)], o = add(R, [1.8, 0, 0]); B.push(k(add(o, d, -4), add(o, d, 5), 2.5, 2.4, BURSZTYN), k(add(o, d, 6), add(o, d, 11), 1.2, 1.1, BURSZTYN)); }
  if (z.shaker) { const d = jed(roz(R, L)); B.push(k(add(L, d, -1.5), add(R, d, -1), 3.8, 3.4, MOSIADZ), k(add(R, d, -0.5), add(R, d, 4.5), 2.8, 1.5, MOSIADZ)); }
  if (z.taca) { const q = add(R, [1, 0, 3]); B.push(e(q, OS, [9.5, 9.5, 1.1], STAL)); for (const [a, b] of [[-3, -3], [3.5, 0], [-2.5, 4]]) B.push(k(add(q, [a, b, 1.5]), add(q, [a, b, 7]), 1.7, 2.1, SZKLO)); }
  // Warsztat, straż, stół do gry. Drążek: od dłoni w stronę d, długość w px.
  const CZERW = [186, 48, 36, 0.3], KARTA = [255, 252, 238, 0.35], NIEB = [58, 96, 168, 0.3], SWIATLO = [255, 240, 170, 0], drazek = (q, d, a, b, r, c) => k(add(q, d, a), add(q, d, b), r, r, c);
  if (z.klucz) { const d = jed(z.klucz); B.push(drazek(R, d, -3, 12, 1.5, STAL), p(add(R, d, 14), OS, [3.2, 3.2, 2.6], 0.6, STAL)); }
  if (z.mlotek) { const d = jed(z.mlotek), n = prost([1, 0, -0.3], d); B.push(drazek(R, d, -2, 10, 1, BURSZTYN), k(add(add(R, d, 10.5), n, -3), add(add(R, d, 10.5), n, 4), 2.1, 2.1, STAL)); }
  if (z.palnik !== undefined) { const d = jed([1, 0, -0.55]); B.push(drazek(R, d, -2, 9, 1.3, MOSIADZ)); if (z.palnik) B.push(e(add(R, d, 12), OS, [2.2, 2.2, 2.2].map((v) => v * z.palnik), [255, 252, 225, 0], 1), e(add(R, d, 12.5), OS, [3.6, 3.6, 2.6].map((v) => v * z.palnik), [255, 190, 70, 0], 1)); }
  if (z.latarka) { const d = jed(z.latarka); B.push(drazek(R, d, -2, 6, 1.6, CZARNY), e(add(R, d, 7.5), OS, [1.9, 1.9, 1.9], SWIATLO, 1)); }
  if (z.wiertarka) { const d = [1, 0, 0]; B.push(k(add(R, [-1, -1, 2]), add(R, [8, -1, 2]), 2.8, 2.4, MOSIADZ), k(add(R, [8, -1, 2]), add(R, [15, -1, 2]), 0.9, 0.7, STAL)); }
  if (z.skrzynka) { const q = z.skrzynka; B.push(p(add(q, [0, 0, -6]), OS, [8, 3.6, 4], 0.8, CZERW), k(add(q, [-4, 0, -1]), add(q, [4, 0, -1]), 0.9, 0.9, STAL)); }
  if (z.karta) { const q = wD(z.karta); B.push(p(add(q, [2, 0, 3]), [[1, 0, 0.3], [0, 1, 0], [-0.3, 0, 1]], [0.6, 3.2, 4.3], 0.3, KARTA)); }
  if (z.palka) { const d = jed(z.palka); B.push(drazek(R, d, -3, 3, 1.5, CZARNY), drazek(R, d, 4, 15, 1.8, MOSIADZ)); }
  if (z.talia) B.push(p(add(L, [1.5, 1.5, 2]), OS, [2.8, 3.8, 2.2], 0.3, KARTA));
  if (z.wachlarz) for (let i = -2; i <= 2; i++) { const a = i * 0.32 * z.wachlarz; B.push(p(add(add(L, [2.5 + i * 0.12, 0, 1]), [0, Math.sin(a), Math.cos(a)], 4.5), [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]], [0.4, 2.5, 5], 0.2, i % 2 ? [206, 70, 58, 0.1] : KARTA)); }
  for (const [q, n] of z.zetony || []) for (let i = 0; i < n; i++) B.push(e(add(q, [0, 0, i * 1.9]), OS, [3.4, 3.4, 1.2], [CZERW, KARTA, NIEB][i % 3]));
  if (z.granat) B.push(kula(add(R, [1.5, 0, 2.6]), 2.8, METAL));
  if (z.lopata) {
    const [a, b] = z.lopata, d = jed(roz(b, a)), kon = add(b, d, 13), n = prost([1, 0, 0.4], d);
    B.push(k(add(a, d, -5), kon, 1, 1, METAL), p(add(kon, d, 5), [n, krz(n, d), d], [0.7, 4.4, 5.6], 0.4, [128, 132, 136, 0.5]));
  }
  for (const b of B) b.w ||= 1;
  return B;
}

// ---------- Śmigacz 74-Z ----------
const BRAZ = [112, 92, 72, 0.2], CIEMNY = [58, 54, 52, 0.25], JASNY = [150, 138, 118, 0.25];
const OGIEN = [[255, 226, 140, 0], [255, 150, 44, 0], [206, 66, 22, 0], [70, 62, 58, 0]];
export function brylySmigacza() {
  const B = [
    p([-34, 0, 30], OS, [30, 7.5, 7.5], 3, BRAZ), p([-58, 0, 34], OS, [19, 9, 6.5], 3, CIEMNY), p([-38, 0, 39], OS, [20, 5.5, 3], 2.6, CIEMNY),            // kadłub, silnik, siodło
    p([2, 0, 31], OS, [16, 5.6, 6], 3, BRAZ), p([8, 0, 37], [[1, 0, -0.35], [0, 1, 0], [0.35, 0, 1]], [10, 4.6, 2.4], 1.6, JASNY),                       // przód, pulpit
    k([-70, 0, 34], [-80, 0, 34], 5.5, 4.5, METAL), e([-84, 0, 34], OS, [2.2, 3.4, 3.4], [255, 170, 92, 0], 1),                                          // dysza
    p([-64, 0, 43.5], [[1, 0, 0.25], [0, 1, 0], [-0.25, 0, 1]], [10, 0.9, 4], 0.6, BRAZ), k([-14, 0, 20], [22, 0, 20], 2.4, 1.7, CZARNY), k([22, 0, 20], [36, 0, 20], 1.1, 1.1, METAL),   // statecznik, działko
  ];
  for (const s of [-1, 1]) {
    B.push(k([8, s * 4.6, 31], [64, s * 7, 27], 1.9, 1.6, CIEMNY), k([64, s * 7, 27], [112, s * 9.5, 26], 1.6, 1.5, METAL), k([10, s * 3, 27], [58, s * 6, 24], 1.2, 1.2, CZARNY));   // wysięgniki
    B.push(p([118, s * 10, 27], [[1, 0, 0.12], [0, 1, 0], [-0.12, 0, 1]], [11, 0.8, 6.5], 0.6, BRAZ), p([113, s * 13.5, 24], OS, [6, 3.5, 0.7], 0.5, JASNY));                          // łopatki
    B.push(k([4, 0, 39], [0, s * 10.5, 45], 1.2, 1.1, METAL), k([0, s * 10.5, 45], [-4, s * 13, 45], 1.5, 1.5, CZARNY));                                                                // kierownica
    B.push(k([-40, s * 6, 24], [-42, s * 12.5, 22], 1.4, 1.2, METAL), p([-42, s * 12, 21], OS, [4.5, 2.6, 0.8], 0.5, CZARNY), p([-60, s * 9.6, 33], OS, [13, 1, 4], 0.7, JASNY));       // podnóżki, osłony
  }
  return B;
}
const losuj = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
function wybuch(f) {                                     // f 0–2: błysk, kula ognia, dym
  const S = brylySmigacza(), B = [];
  if (f === 0) B.push(...S);
  if (f === 1) for (const [i, b] of S.entries()) {
    if (losuj(i) < 0.5) continue;
    const d = [(losuj(i + 9) - 0.5) * 60, (losuj(i + 19) - 0.5) * 40, losuj(i + 29) * 38];
    B.push(b.t === 'k' ? { ...b, a: add(b.a, d), b: add(b.b, d) } : { ...b, c: add(b.c, d) });
  }
  const ile = [16, 60, 110][f], rr = [18, 46, 58][f], w = (i) => losuj(i + f * 50);
  for (let i = 0; i < ile; i++) {
    const a = w(i) * 7, q = Math.sqrt(w(i + 100)), r = rr * q, pr = [9, 12, 9][f] * (1.15 - q * 0.6), u = 30 + (w(i + 200) - 0.35) * rr * [0.9, 1, 1.5][f];
    const nr = f === 2 ? (losuj(i + 300) < 0.7 ? 3 : 2) : Math.min(3, Math.floor(q * 3 + losuj(i + 300) * 0.9));
    B.push(kula([(f < 2 ? -30 : -10) + Math.cos(a) * r, Math.sin(a) * r * 0.7, Math.max(pr * 0.6, u)], pr, OGIEN[nr], nr < 3 ? 1 : 0));
  }
  return B;
}
// Pole planszy „pojazd”: 0–8 jazda, 9–17 pusty (co 22,5° od „do kamery” w lewo), 18–20 zsiada, 21–23 wybuch. Zwraca [bryły, kąt].
export function polePojazdu(nr, skora, glowa) {
  if (nr < 9) return [[...brylySmigacza(), ...bryly(JEZDZIEC, skora, glowa)], Math.PI / 2 + nr * Math.PI / 8];
  if (nr < 18) return [brylySmigacza(), Math.PI / 2 + (nr - 9) * Math.PI / 8];
  return [nr < 21 ? [...brylySmigacza(), ...bryly(ZSIADA[nr - 18], skora, glowa)] : wybuch(nr - 21), Math.PI];
}

// ---------- Głowy ----------
// Rząd to odmiana (skóra, włosy, 0 krótkie 1 siwa broda 2 długie 3 broda); kolumny 0–4 pięć kierunków, 5–9 te same
// z otwartymi ustami, 10 mrugnięcie, 11 ranny.
const TWARZE = [['#c69c78', '#3a2a1e', 0], ['#e0b894', '#8a6a3a', 0], ['#8a5a3c', '#1c1512', 0], ['#d2a988', '#8e8e8e', 1], ['#d8ae8c', '#5a2f1c', 2], ['#a87450', '#16110e', 2], ['#e6c2a2', '#c0a060', 2], ['#b98a68', '#6c6c6c', 3]];
const hex = (t, s) => [1, 3, 5].map((i) => parseInt(t.slice(i, i + 2), 16)).concat(s);
const WYS_GLOWY = 62;                                    // wysokość środka głowy nad „ziemią” pola (px układu postaci)
export function brylyGlowy(w, kol, manekin) {
  const [sk, wl, kr] = Array.isArray(w) ? w : TWARZE[w % 8], s = manekin ? PAL.manekin.cialo : hex(sk, 0.1), h = manekin ? PAL.manekin.lewa : hex(wl, 0.12);
  const mowi = kol >= 5 && kol < 10, ciemne = s.map((v, i) => (i < 3 ? v * 0.72 : v)), Q = 4.45;         // Q: ile razy większa niż na postaci
  const g = (f, r, u) => [f * Q, r * Q, WYS_GLOWY + u * Q], H = (...a) => a.map((v) => v * Q);
  const B = [e(g(0, 0, 1), OS, H(7.6, 6.4, 7.2), s), e(g(1.5, 0, -3.4), OS, H(5.6, 4.9, mowi ? 5.4 : 4.8), s), k(g(-1, 0, -6), g(-1.4, 0, -11), 3.1 * Q, 3.4 * Q, s), e(g(7, 0, -0.9), OS, H(1.7, 1.1, 1.7), s)];
  for (const r of [-1, 1]) {
    B.push(e(g(-0.4, r * 6.3, -0.6), OS, H(1.3, 0.8, 1.9), ciemne), k(g(6.6, r * 1.2, 2.5), g(6.2, r * 3.8, 2.5), 0.42 * Q, 0.42 * Q, h));
    if (kol >= 10) B.push(k(g(6.4, r * 1.5, 0.7), g(6, r * 3.5, 0.7), 0.4 * Q, 0.4 * Q, ciemne));
    else B.push(e(g(6.1, r * 2.5, 0.8), OS, H(0.9, 1.35, 0.85), [236, 234, 228, 0.3]), e(g(6.75, r * 2.5, 0.8), OS, H(0.6, 0.7, 0.75), [26, 22, 22, 0.4]));
  }
  B.push(e(g(6.1, 0, mowi ? -4.4 : -3.9), OS, H(1, mowi ? 1.7 : 1.9, mowi ? 1.15 : 0.4), mowi ? [72, 24, 26, 0.1] : ciemne));
  if (manekin) return B;
  B.push(e(g(-1.2, 0, 2.6), OS, H(7.5, 6.9, 6.7), h), p(g(3.4, 0, 5.8), [[1, 0, -0.5], [0, 1, 0], [0.5, 0, 1]], H(3.2, 5, 1.5), 1.4 * Q, h));
  if (kr === 2) { B.push(e(g(-3.4, 0, -2.2), OS, H(5.2, 6.6, 7.6), h)); for (const r of [-1, 1]) B.push(k(g(-1, r * 6.2, 1), g(-1.6, r * 6, -7), 1.7 * Q, 1.4 * Q, h)); }
  if (kr === 1 || kr === 3) B.push(e(g(3.6, 0, -5.6), OS, H(4, 4.4, 3.2), h), p(g(6.6, 0, -2.8), OS, H(0.8, 2.3, 0.5), 0.4 * Q, h));
  if (kol === 11) B.push(e(g(6, 2.4, 3.6), OS, H(1, 0.9, 1.6), [150, 22, 20, 0.2]));
  return B;
}

// Wzór „Głowa”: jedna osoba, 12 × 9 głów, pole w pole jak na „Podstawowej”: głowa z pola n należy do ciała z pola n.
// [plansza, pole, mina]. Otwarte usta ma druga klatka rozmowy, siedzenia przy stole i machania, zamknięte oczy martwy.
const PP = 'podstawowa', MINY = { 61: 'mowi', 63: 'mowi', 73: 'mowi', 75: 'mowi', 88: 'mowi', 94: 'martwy', 95: 'martwy' };
const WZOR = Array.from({ length: 108 }, (_, n) => [PP, n, MINY[n]]);
const KARK = 0.85, SZYJA = [120, 150, 205, 0.05];        // KARK: ile głowa prostuje się względem kręgosłupa; szyja we wzorze niebieska
function ukladyGlow(rodzaj) {                            // wszystkie pola planszy: { pole, kat, s: szkielet }
  const PO = globalThis.POSTACIE, l = [];
  for (const [n, z] of PO.uklad(rodzaj)) for (let q = 0; q < z.kier; q++) for (let i = 0; i < z.n; i++) {
    const kier = z.kier === 5 ? q : z.kier === 3 ? q * 2 : z.raz ? 1 : 0;
    l.push({ n, pole: (z.rz + (z.rzedami ? q : 0)) * 12 + (z.kol || 0) + (z.rzedami ? 0 : q * (z.krok || z.n)) + i, kat: Math.PI / 2 + kier * Math.PI / 4, s: poza(n, ...(z.kl ? [z.kl[i], PO.POZY[n].n] : [i, z.n]), false) });
  }
  return l;
}
const ukladGlowy = (rodzaj, pole) => ukladyGlow(rodzaj).find((u) => u.pole === pole);
// Delikatny ruch głowy między klatkami tej samej pozy [obrót, skłon, przechył] w stopniach, dokładany do ustawienia z ciała: w marszu zamknięty
// cykl (obrót na krok, skinienie na każdą stopę), w pozach dwuklatkowych małe wahnięcie. Postój, celowanie i czołganie zostają bez zmian.
function ruchGlowy(pole) {
  const y = Math.floor(pole / 12), x = pole % 12, f = x * Math.PI / 4;
  if (y < 5) return x < 8 ? [6 * Math.sin(f), 3.5 * Math.cos(2 * f), 2.5 * Math.cos(f)] : [0, 0, 0];
  if (y === 5 || y === 6 || pole === 87 || pole === 88) { const z = (pole === 87 || pole === 88 ? x - 3 : x) % 2 ? 1 : -1; return [4 * z, 2.5 * z, -1.5 * z]; }
  return [0, 0, 0];
}
function obroc([F, R, U], [o, s, p]) {                   // osie głowy po obrocie wokół jej góry, boku i przodu
  const w = (a, b, st) => { const c = Math.cos(st * Math.PI / 180), q = Math.sin(st * Math.PI / 180); return [add(a.map((v) => v * c), b, q), add(b.map((v) => v * c), a, -q)]; };
  [F, R] = w(F, R, o); [U, F] = w(U, F, s); [R, U] = w(R, U, p); return [F, R, U];
}
// Obce gatunki we wzorze „Głowa”: manekin ma od razu pysk, oczy i czułki gatunku, bo z ludzkiego manekina generator gubi pochylenie głowy.
// Nowy gatunek: kolor szyi i funkcja zwracająca bryły w tych samych jednostkach co brylyGlowy (przód, prawo, góra).
export const OBCY = {
  rodianin: { szyja: [84, 122, 70, 0.1], bryly(g, H, Q, mowi) {
    const s = [84, 122, 70, 0.12], c = [48, 80, 48, 0.1], j = [142, 152, 96, 0.12], oko = [24, 38, 104, 1];
    const B = [e(g(0, 0, 1), OS, H(7.4, 6.3, 7.2), s), k(g(2.2, 0, -2.4), g(8.2, 0, -4.8), 4.7 * Q, 2.5 * Q, j)];
    B.push(mowi ? e(g(10.2, 0, -5.3), OS, H(1, 1.8, 1.5), [96, 26, 28, 0.1]) : e(g(10.3, 0, -5.4), OS, H(0.8, 2, 0.4), c));
    for (const r of [-1, 1]) B.push(kula(g(4.6, r * 3.5, 0.9), 2.8 * Q, oko), k(g(0.8, r * 2.6, 6.6), g(1.7, r * 3.8, 8.3), 0.8 * Q, 0.7 * Q, s), e(g(2.1, r * 4, 8.8), OS, H(1.1, 1.6, 1.5), c), k(g(-0.6, r * 5.8, -0.6), g(-2.6, r * 8.8, 2), 1.5 * Q, 0.35 * Q, c));
    for (let i = 0; i < 9; i++) { const a = (92 + i * 14) * Math.PI / 180, x = Math.cos(a), y = Math.sin(a); B.push(k(g(x * 7, 0, 1 + y * 6.8), g(x * 9, 0, 1 + y * 8.8), 0.6 * Q, 0.25 * Q, c)); }
    return B;
  } },
  trandoshanin: { szyja: [150, 146, 136, 0.04], bryly(g, H, Q, mowi) {   // szara glina i gładkie przejścia: zielone wałki i koraliki generator przerysowywał dosłownie
    const s = [150, 146, 136, 0.05], c = [128, 124, 114, 0.05], j = [184, 178, 164, 0.05], zr = [30, 26, 22, 0.2], zab = [232, 226, 206, 0.2], d = mowi ? 2 : 0, C = 0.95, S = 0.31;
    const B = [e(g(-1.8, 0, 0.9), OS, H(6.4, 6.5, 5.9), s), k(g(-0.8, 0, 0.9), g(6.4, 0, -0.7), 5.8 * Q, 3 * Q, s), e(g(5.4, 0, -1.3), OS, H(4.7, 4.4, 2.4), s), e(g(3.4, 0, -3.3 - d), OS, H(5.8, 4.3, 2), j), e(g(5, 0, -2.9 - d * 0.5), OS, H(4.9, 4.35, 0.3 + d * 0.8), mowi ? [96, 26, 28, 0.1] : zr)];
    for (const r of [-1, 1]) {
      B.push(e(g(0, r * 3.1, -1.9), OS, H(5.2, 3.2, 3.2), s), kula(g(3.9, r * 3.8, 2.1), 1.6 * Q, [206, 98, 24, 0.8]), e(g(5.35, r * 4.15, 2.1), OS, H(0.5, 0.4, 1), zr), e(g(3, r * 3.5, 3.3), [[1, 0, 0], [0, r * C, S], [0, -r * S, C]], H(2.7, 2.2, 1.05), s));
      B.push(e(g(9.5, r * 1.5, -0.1), OS, H(0.5, 0.45, 0.35), zr), e(g(-3, r * 6.1, 0.4), OS, H(0.8, 0.5, 1.1), zr));
      for (const [f, q] of [[9, 1.6], [7.4, 3.2], [5.2, 4]]) B.push(k(g(f, r * q, -2.5), g(f, r * q, -3.3), 0.32 * Q, 0.1 * Q, zab));
    }
    for (let i = 0; i < 9; i++) { const a = (62 + i * 16) * Math.PI / 180, x = Math.cos(a), y = Math.sin(a); B.push(k(g(x * 6 - 1.8, 0, 0.9 + y * 5.5), g(x * 6.9 - 2.3, 0, 0.9 + y * 6.4), 0.75 * Q, 0.25 * Q, c)); }
    return B;
  } },
  bothanin: { szyja: [150, 146, 136, 0.04], bryly(g, H, Q, mowi) {   // mężczyzna: pysk lwa, spiczaste uszy, grzywa i kozia bródka (ciemniejsza glina = włosy)
    const s = [156, 151, 140, 0.05], c = [104, 100, 92, 0.05], zr = [30, 26, 22, 0.2], d = mowi ? 2 : 0, C = 0.95, S = 0.31;
    const B = [e(g(-0.4, 0, 1), OS, H(7, 6, 6.6), s), k(g(3.4, 0, -1), g(7, 0, -2.2), 3.9 * Q, 2.5 * Q, s), k(g(5, 0, 2.2), g(8.3, 0, -0.9), 1.6 * Q, 1.2 * Q, s), e(g(9.2, 0, -1.4), OS, H(0.8, 1.2, 0.7), zr), e(g(4.6, 0, -4.4 - d), OS, H(4, 3, 1.9), s), e(g(6.2, 0, -3.8 - d * 0.5), OS, H(3.5, 2.7, 0.3 + d * 0.7), mowi ? [96, 26, 28, 0.1] : zr)];
    B.push(k(g(6.2, 0, -5.6 - d), g(5.8, 0, -8.6 - d), 1.3 * Q, 0.4 * Q, c), e(g(-2, 0, 2.2), OS, H(6.7, 6.5, 6.5), c), k(g(-2.4, 0, 1.6), g(-3.4, 0, -4.2), 6.2 * Q, 4.2 * Q, c));
    for (const r of [-1, 1]) {
      B.push(k(g(-1.4, r * 3.2, 0), g(1.6, r * 3, -4.8), 3.3 * Q, 1.5 * Q, c), e(g(5.7, r * 2.7, 1.3), OS, H(1, 1.2, 0.75), [196, 132, 40, 0.8]), e(g(6.55, r * 2.65, 1.3), OS, H(0.35, 0.42, 0.6), zr));
      B.push(e(g(5, r * 2.8, 2.7), [[1, 0, 0], [0, r * C, S], [0, -r * S, C]], H(1.9, 2.3, 0.8), s), k(g(-0.6, r * 5.2, 1.4), g(-2, r * 8.9, 6.6), 2 * Q, 0.3 * Q, s), k(g(0.5, r * 5.8, 2), g(-0.6, r * 8, 5), 1.1 * Q, 0.3 * Q, c));
    }
    return B;
  } },
  bith: { szyja: [156, 151, 140, 0.04], bryly(g, H, Q, mowi) {   // wielka łysa czaszka, ogromne czarne oczy, brak nosa, pulchne fałdy nad małymi ustami
    const s = [156, 151, 140, 0.05], c = [138, 133, 122, 0.05], zr = [30, 26, 22, 0.2], oko = [16, 16, 20, 1], d = mowi ? 1 : 0;
    const B = [e(g(-1.2, 0, 2.2), OS, H(7.3, 6.5, 6.6), s), k(g(0.8, 0, -0.6), g(2.6, 0, -3.8), 5.3 * Q, 3.8 * Q, s), e(g(4.4, 0, -5.6 - d * 0.5), OS, H(2.6, 2.4, 1.4), s), e(g(6.3, 0, -4.9 - d * 0.3), OS, H(1, 1.5, 0.3 + d * 0.8), mowi ? [96, 26, 28, 0.1] : zr)];
    for (const r of [-1, 1]) B.push(e(g(4.5, r * 3, 0.3), [[0.87, r * 0.5, 0], [-r * 0.5, 0.87, 0], [0, 0, 1]], H(2, 2.5, 2.2), oko), e(g(4.8, r * 1.9, -3.3), OS, H(2, 1.9, 1.3), s), e(g(-1.2, r * 6, -1), OS, H(1.2, 0.6, 1.5), c));
    return B;
  } },
  twilek: { szyja: [156, 151, 140, 0.04], bryly(g, H, Q, mowi) {   // kobieta; dwa głowoogony z tyłu czaszki z rzemykami opadają za ramionami (w masce to głowa, nie szyja)
    const s = [160, 155, 144, 0.05], c = [142, 137, 127, 0.05], zr = [44, 36, 30, 0.2], d = mowi ? 0.9 : 0;
    const B = [e(g(-0.3, 0, 1.2), OS, H(6.8, 5.9, 6.4), s), e(g(1.8, 0, -3), OS, H(4.8, 4.4, 4.7 + d * 0.5), s), k(g(6.3, 0, 0.6), g(7, 0, -1.6), 0.5 * Q, 0.85 * Q, s), e(g(6.05, 0, -4.2 - d * 0.4), OS, H(0.8, 1.5 - d * 0.3, 0.45 + d * 0.75), mowi ? [96, 26, 28, 0.1] : [128, 92, 84, 0.1])];
    for (const r of [-1, 1]) {
      B.push(e(g(6, r * 2.4, 0.3), OS, H(0.7, 1.25, 0.65), [226, 222, 212, 0.4]), e(g(6.5, r * 2.35, 0.3), OS, H(0.4, 0.6, 0.6), zr), k(g(6.4, r * 1.3, 1.6), g(5.4, r * 3.9, 2), 0.3 * Q, 0.25 * Q, c), k(g(-0.3, r * 5.2, -0.6), g(-0.9, r * 7.2, 0), 1.2 * Q, 0.6 * Q, s));
      const P = [[-0.6, 2.3, 3.9, 2.8], [-3.5, 3.7, 3.6, 2.6], [-5, 5, 1, 2.25], [-4.9, 5.9, -2.6, 1.85], [-4.1, 6.2, -6.2, 1.4], [-3.2, 5.9, -9.8, 0.6]]; for (let i = 0; i < 5; i++) { const [a, b] = [P[i], P[i + 1]]; B.push(k(g(a[0], r * a[1], a[2]), g(b[0], r * b[1], b[2]), a[3] * Q, b[3] * Q, c)); }
      for (const [i, w] of [[2, 2.35], [3, 1.95], [4, 1.5]]) { const a = P[i]; B.push(e(g(a[0], r * a[1], a[2]), OS, H(w, w, 0.45), zr)); }
    }
    return B;
  } },
};
// Głowa w ustawieniu z pozy: środek czaszki w zerze, szyja od podstawy czaszki do nasady karku między barkami. Zwraca [bryły, kąt].
function glowaZPozy([rodzaj, pole, mina], SK = 1, gatunek = '') {
  const { s, kat } = ukladGlowy(rodzaj, pole), Q = 4.45 * SK, [F, R, U] = obroc(osieGlowy(s, KARK), ruchGlowy(pole)), [f, , u] = osieGlowy(s), kr = jed(s.kreg);
  const ob = (v) => add(add(F.map((q) => q * v[0]), R, v[1]), U, v[2]), pt = (v) => ob([v[0], v[1], v[2] - WYS_GLOWY]).map((q) => q * SK), m = (v) => v.map((q) => q * Q);
  const nas = add(u.map((q) => q * -7.6), f, -1), obcy = OBCY[gatunek], kolSzyi = obcy?.szyja || SZYJA, B = (obcy ? obcy.bryly((f1, r1, u1) => [f1 * 4.45, r1 * 4.45, WYS_GLOWY + u1 * 4.45], (...a) => a.map((v) => v * 4.45), 4.45, mina === 'mowi')
    : brylyGlowy(['#e9dccd', '#2b2d33', 0], mina === 'mowi' ? 5 : mina ? 10 : 0, false).filter((b, i) => i !== 2 && b.t !== 'p'))
    .map((b) => (b.t === 'k' ? { ...b, a: pt(b.a), b: pt(b.b), ra: b.ra * SK, rb: b.rb * SK } : { ...b, c: pt(b.c), o: b.o.map(ob), h: b.h.map((q) => q * SK), r: (b.r || 0) * SK }));
  for (const b of B) b.w = 1;
  const szyja = [k(m(ob([-1.6, 0, -4])), m(nas), 3.1 * Q, 3 * Q, kolSzyi), k(m(nas), m(add(nas, kr, -1.4)), 3 * Q, 3.2 * Q, kolSzyi)]; for (const b of szyja) b.w = 2;
  return [B.concat(szyja), kat];
}
// Która głowa pasuje do którego pola pozostałych plansz: GLOWA_POLA i MOWI do js/rdzen/postacie.js. Na „Podstawowej” numer głowy to numer pola.
const wid = ({ s, kat }) => ({ O: osieGlowy(s, KARK).map((v) => doWidoku(v, kat, 1)), k: doWidoku(jed(s.kreg), kat, 1) }), ac = (x) => Math.acos(Math.max(-1, Math.min(1, x)));
const odl = (a, b) => Math.max(ac((a.O.reduce((q, v, i) => q + dot(v, b.O[i]), 0) - 1) / 2), ac(dot(a.k, b.k)) * 0.6);      // różnica ustawień w radianach
export function tabelaGlow() {
  const lustro = ({ O: [F, R, U], k: w }) => ({ O: [[-F[0], F[1], F[2]], [R[0], -R[1], -R[2]], [-U[0], U[1], U[2]]], k: [-w[0], w[1], w[2]] }), W = WZOR.map(([r, p]) => wid(ukladGlowy(r, p)));
  const pola = ['ruch', 'czynnosci', 'walka', ...Object.keys(globalThis.POSTACIE.PLANSZE).filter((p) => p === 'bezczynnosc' || p.startsWith('praca_'))].map((r) => {
    const t = new Array(globalThis.POSTACIE.PLANSZE[r].rz * 12).fill(0);
    for (const u of ukladyGlow(r)) {
      const c = wid(u), ginie = u.n.startsWith('ginie'); let m = 9;
      W.forEach((w, i) => { if (MINY[i] && !(ginie && MINY[i] === 'martwy')) return; for (const z of [1, -1]) { const o = odl(c, z > 0 ? w : lustro(w)); if (o < m - 1e-6) { m = o; t[u.pole] = z * (i + 1); } } });
    }
    return `    ${r}: [${t.join(',')}],`;
  });
  const mowi = {}; W.forEach((w, i) => { if (MINY[i]) return; let m = 0.14; W.forEach((v, j) => { const o = MINY[j] === 'mowi' ? odl(w, v) : 9; if (o < m - 1e-6) { m = o; mowi[i] = j; } }); });      // ta sama głowa do 8° obok
  return pola.join('\n') + '\nMOWI ' + JSON.stringify(mowi);
}
// Maska do import.js (MASKI.glowa): czerwona głowa, niebieska szyja. gatunek: gdy coś wystaje poza ludzką głowę (głowoogony).
export function maskaGlowy(gatunek = '') {
  const c = document.createElement('canvas'); c.width = 1536; c.height = 1152; const g = c.getContext('2d');
  WZOR.forEach((v, n) => {
    const b = rysujBryly(...glowaZPozy(v, 1, gatunek), 128, 128, 64, 60, 2), d = g.createImageData(128, 128);
    b.klasy.forEach((q, i) => { if (q) { d.data[i * 4 + (q === 1 ? 0 : 2)] = 255; d.data[i * 4 + 3] = 255; } }); g.putImageData(d, (n % 12) * 128, Math.floor(n / 12) * 128);
  });
  return c.toDataURL();
}
// Ułożenie głowy w każdym polu planszy do POSTACIE.GLOWY_POZ: [pole, azymut, wysokość kamery, przechył] w stopniach, tylko tam,
// gdzie zwykły widok głowy nie pasuje. Kark 0,92: leżący patrzy przed siebie, nie w ziemię. Wynik wkleja się do js/rdzen/postacie.js (funkcja ulozenia w szablony.html).
export function ulozenia(rodzaj) {
  const PO = globalThis.POSTACIE, D = 180 / Math.PI, l = [];
  for (const [n, z] of PO.uklad(rodzaj)) for (let q = 0; q < z.kier; q++) for (let i = 0; i < z.n; i++) {
    const kier = z.kier === 5 ? q : z.kier === 3 ? q * 2 : z.raz ? 1 : 0, f = z.kl ? [z.kl[i], PO.POZY[n].n] : [i, z.n];
    const [F, R, U] = osieGlowy(poza(n, ...f, false), 0.92).map((v) => doWidoku(v, Math.PI / 2 + kier * Math.PI / 4, 1));
    const w = [Math.atan2(-R[2], F[2]) * D, Math.asin(U[2]) * D, Math.atan2(U[0], -U[1]) * D].map(Math.round);
    const pole = (z.rz + (z.rzedami ? q : 0)) * 12 + (z.kol || 0) + (z.rzedami ? 0 : q * (z.krok || z.n)) + i;
    const k5 = z.kier === 1 ? 0 : kier, az = Math.abs((w[0] - k5 * 45 + 540) % 360 - 180);
    if (az > 22 || Math.abs(w[1] - 25) > 12 || Math.abs(w[2]) > 8) l.push(pole, ...w);
  }
  return l;
}

// ---------- Plansze ----------
// Śmigacz na środku pola: dziób i rufa równo od brzegów.
const PRZESUN = -21, przesun = (B) => B.map((b) => (b.t === 'k' ? { ...b, a: add(b.a, [PRZESUN, 0, 0]), b: add(b.b, [PRZESUN, 0, 0]) } : { ...b, c: add(b.c, [PRZESUN, 0, 0]) }));
const czekaj = () => new Promise((r) => { const m = new MessageChannel(); m.port1.onmessage = () => { m.port1.close(); r(); }; m.port2.postMessage(0); });   // setTimeout w schowanej karcie czeka po sekundzie
// Zwraca canvas planszy (1536×1024, „Podstawowa” 1536×1152) z przezroczystym tłem. uzbr: broń także w marszu i na postoju; jakosc: próbek na bok piksela.
export async function plansza(rodzaj, skora, { glowa = 'pelna', uzbr = skora === 'szturmowiec' || skora === 'oficer', jakosc = 3, postep = () => {} } = {}) {
  const PO = globalThis.POSTACIE, pl = PO.PLANSZE[rodzaj], cv = document.createElement('canvas'), zad = [], K = Math.PI / 4;
  cv.width = 1536; cv.height = pl.rz * pl.pole; cv.klasy = new Uint8Array(1536 * cv.height); const g = cv.getContext('2d');
  if (rodzaj === 'pojazd') for (let nr = 0; nr < 24; nr++) zad.push([nr % 6, Math.floor(nr / 6), () => { const [b, kat] = polePojazdu(nr, skora, glowa); return rysujBryly(przesun(b), kat, 256, 256, PO.POJAZD.srodek, PO.POJAZD.stopy, jakosc); }]);
  else if (rodzaj === 'glowy') for (let w = 0; w < 8; w++) for (let i = 0; i < 12; i++) zad.push([i, w, () => rysujBryly(brylyGlowy(w, i, skora === 'manekin'), Math.PI / 2 + (i < 10 ? i % 5 : 0) * K, 128, 128, 64, 60 + WYS_GLOWY * CE * SKALA, jakosc)]);
  else if (rodzaj === 'glowa') WZOR.forEach((v, n) => zad.push([n % 12, Math.floor(n / 12), () => rysujBryly(...glowaZPozy(v), 128, 128, 64, 60, jakosc)]));
  else for (const [n, z] of PO.uklad(rodzaj)) {
    for (let q = 0; q < z.kier; q++) for (let i = 0; i < z.n; i++) {
      const kier = z.kier === 5 ? q : z.kier === 3 ? q * 2 : z.raz ? 1 : 0;                                              // jeden widok: śmierć skosem, reszta przodem
      const f = z.kl ? [z.kl[i], PO.POZY[n].n] : [i, z.n];
      zad.push([(z.kol || 0) + (z.rzedami ? 0 : q * (z.krok || z.n)) + i, z.rz + (z.rzedami ? q : 0), () => rysujBryly(bryly(poza(n, ...f, uzbr), skora, glowa), Math.PI / 2 + kier * K, 128, 128, PO.SRODEK, PO.STOPY, jakosc)]);
    }
  }
  let t = performance.now();
  for (const [i, [x, y, f]] of zad.entries()) {
    const c = f(); g.drawImage(c, x * pl.pole, y * pl.pole); for (let w = 0; w < c.height; w++) cv.klasy.set(c.klasy.subarray(w * c.width, (w + 1) * c.width), (y * pl.pole + w) * 1536 + x * pl.pole);
    if (performance.now() - t > 60) { postep((i + 1) / zad.length); await czekaj(); t = performance.now(); } }
  return cv;
}
// Tło dla generatora obrazów: jednolita magenta bez półprzezroczystych brzegów, żeby nie barwiła postaci.
export function naTle(cv, tlo = [255, 0, 255]) {
  const w = document.createElement('canvas'); w.width = cv.width; w.height = cv.height; const g = w.getContext('2d'); g.drawImage(cv, 0, 0);
  const d = g.getImageData(0, 0, w.width, w.height);
  for (let i = 0; i < d.data.length; i += 4) { if (d.data[i + 3] < 128) [d.data[i], d.data[i + 1], d.data[i + 2]] = tlo; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); return w;
}

// Szablon Full HD: te same pola na obrazie 1920 × 1080, szersze odstępy, tło magenta. Przyjmuje go zHD w import.js.
export function fullHD(cv, rodzaj) {
  const pl = globalThis.POSTACIE.PLANSZE[rodzaj], R = pl.pole, w = document.createElement('canvas'), pw = 1920 / pl.kol, ph = 1080 / pl.rz; w.width = 1920; w.height = 1080;
  const g = w.getContext('2d'); g.imageSmoothingQuality = 'high';
  for (let y = 0; y < pl.rz; y++) for (let x = 0; x < pl.kol; x++) g.drawImage(cv, x * R, y * R, R, R, x * pw + (pw - ph) / 2, y * ph, ph, ph);
  return naTle(w);
}

// Wzór planszy „Głowa” do rysowania: jedna osoba, 108 głów (WZOR) na obrazie 1920 × 1440 (4 : 3), 12 × 9 pól po 160 px. gatunek: klucz z OBCY albo nic (człowiek).
export function wzorGlowy(jakosc = 3, gatunek = '') {
  const w = document.createElement('canvas'), SK = 160 / 128; w.width = 1920; w.height = 1440; const g = w.getContext('2d');
  WZOR.forEach((v, n) => g.drawImage(rysujBryly(...glowaZPozy(v, SK, gatunek), 160, 160, 80, 60 * SK, jakosc), (n % 12) * 160, Math.floor(n / 12) * 160));
  return naTle(w);
}

// Wersja opisana dla człowieka: siatka, linia stóp, nazwy póz i kierunków.
const K5 = ['przodem', 'skos przodem', 'profil', 'skos tyłem', 'tyłem'], K3 = ['przodem', 'profil', 'tyłem'], PISMO = 'system-ui, sans-serif';
export function opisana(cv, rodzaj) {
  const PO = globalThis.POSTACIE, pl = PO.PLANSZE[rodzaj], R = pl.pole, GL = rodzaj.startsWith('glow'), LEW = 270, GORA = 64, w = document.createElement('canvas');
  w.width = 1536 + LEW; w.height = cv.height + GORA; const g = w.getContext('2d');
  g.fillStyle = '#1b2027'; g.fillRect(0, 0, w.width, w.height); g.fillStyle = '#fff'; g.font = `700 24px ${PISMO}`; const tyt = `Plansza „${pl.nazwa}”`, OPX = Math.max(LEW, 32 + g.measureText(tyt).width); g.fillText(tyt, 16, 40);
  g.font = `15px ${PISMO}`; g.fillStyle = '#b8c4d0';
  g.fillText(`1536 × ${cv.height} px · ${pl.kol} × ${pl.rz} pól po ${R} px · ${GL ? 'głowy' : 'postacie'} patrzą w lewo, w prawo robi odbicie` + (GL ? '' : ' · żółta linia: stopy na ziemi'), OPX, 40);
  g.save(); g.translate(LEW, GORA);
  for (let y = 0; y < pl.rz; y++) for (let x = 0; x < pl.kol; x++) { g.fillStyle = (x + y) % 2 ? '#39424d' : '#313944'; g.fillRect(x * R, y * R, R, R); }
  if (!GL) { g.fillStyle = 'rgba(255,210,80,.45)'; for (let y = 0; y < pl.rz; y++) g.fillRect(0, y * R + (rodzaj === 'pojazd' ? PO.POJAZD.stopy : PO.STOPY), 1536, 1); }
  g.drawImage(cv, 0, 0);
  const et = (x, y, t) => { g.font = `12px ${PISMO}`; const s = g.measureText(t).width + 8; g.fillStyle = 'rgba(10,14,18,.8)'; g.fillRect(x * R + 2, (y + 1) * R - 19, s, 17); g.fillStyle = '#ffd250'; g.fillText(t, x * R + 6, (y + 1) * R - 6); };
  const rzad = (y, t, op) => { const s = y * R + R / 2 - 8; g.fillStyle = '#fff'; g.font = `700 16px ${PISMO}`; g.fillText(t, 16 - LEW, s); g.fillStyle = '#9fb0c0'; g.font = `13px ${PISMO}`; op.forEach((q, i) => g.fillText(q, 16 - LEW, s + 20 + i * 17)); };
  if (rodzaj === 'pojazd') {
    for (let i = 0; i < 24; i++) et(i % 6, Math.floor(i / 6), i < 18 ? `${i < 9 ? 'jazda' : 'pusty'} ${String((i % 9) * 22.5).replace('.', ',')}°` : i < 21 ? `zsiada ${i - 17}` : `wybuch ${i - 20}`);
    const kat = ['0° = do kamery', '90° = profil w lewo', '180° = od kamery'];
    rzad(0, 'Jazda 0–112,5°', kat); rzad(1, 'Jazda 135–180°, pusty 0–45°', kat); rzad(2, 'Pusty 67,5–180°', kat); rzad(3, 'Zsiada i wybuch', ['profil, po 3 klatki']);
  } else if (rodzaj === 'glowy') {
    for (let y = 0; y < pl.rz; y++) { rzad(y, `Odmiana ${y + 1}`, ['inna twarz i włosy', 'albo barwa gatunku']); for (let x = 0; x < 12; x++) et(x, y, x < 10 ? K5[x % 5] + (x > 4 ? ', mówi' : '') : x === 10 ? 'mruga' : 'ranny'); }
  } else {
    if (rodzaj === 'glowa') rodzaj = PP;                 // głowy leżą w tych samych polach co ciała
    const op = Array.from({ length: pl.rz }, () => new Set());
    for (const [n, z] of PO.uklad(rodzaj)) {
      const krotko = z.opis.split(/, | \(/)[0].replace('osuwa się i ', '');
      for (let q = 0; q < z.kier; q++) { const x = (z.kol || 0) + (z.rzedami ? 0 : q * (z.krok || z.n)), y = z.rz + (z.rzedami ? q : 0);
        if (rodzaj === 'podstawowa') { et(x, y, z.rzedami || z.kier === 1 ? krotko : krotko + (z.n === 1 ? ', ' : ' · ') + (z.kier === 5 ? K5 : K3)[q]); op[y].add(z.rzedami ? K5[q] : krotko); continue; }
        et(x, y, rodzaj === 'walka' && n === 'czolga' ? krotko + ' · ' + K3[q] : z.kier === 1 ? (z.kol ? z.opis : 'skos przodem') : (z.kier === 5 ? K5 : K3)[q]); op[y].add(z.opis); }
    }
    op.forEach((s, y) => { const l = [...s], [t, ...r] = l[0].split(/, | \(/); rzad(y, t, [...r.map((q) => q.replace(')', '')), ...l.slice(1).map((q) => 'oraz ' + q)]); });
  }
  g.restore(); return w;
}
