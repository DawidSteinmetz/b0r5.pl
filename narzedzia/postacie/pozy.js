// Pozy manekina: co robi szkielet w każdej pozie z POSTACIE.POZY (js/rdzen/postacie.js).
//
// Poza podaje miednicę, kierunek kręgosłupa, stopy (kostki) i dłonie w układzie [przód, prawo, góra] w px planszy; kolana
// i łokcie wylicza kinematyka odwrotna (manekin.js). Nowa poza to kilka punktów tutaj i wiersz w POSTACIE.POZY.
import { add, jed, mix } from './bryly.js';

// Pary [lewa, prawa]. palce: kierunek stóp, kol i lok: w którą stronę zginają się kolana i łokcie, gl: kierunek twarzy.
export const PODST = {
  mied: [0, 0, 47], kreg: [0.04, 0, 1], bark: [0, 1, 0], bio: [0, 1, 0], gl: [1, 0, -0.04],
  st: [[0, -6, 4], [1, 6, 4]], palce: [[1, -0.2, -0.08], [1, 0.2, -0.08]], kol: [[1, -0.15, 0.1], [1, 0.15, 0.1]],
  dlon: [[3, -14.5, 45], [3, 14.5, 45]], lok: [[-1, -0.5, -0.2], [-1, 0.5, -0.2]],
  prz: [0, 0],                                             // głowa przechylona [w prawo, w przód], np. policzkiem do kolby
};
export const ust = (z) => ({ ...PODST, ...z });
// Broń w obu dłoniach: chwyt q, kierunek lufy d. Prawa dłoń na chwycie, lewa pod lufą.
const zBronia = (z, q, d) => {
  const w = jed(d);
  return ust({ ...z, bron: { p: q, d: w }, dlon: [add(add(q, w, 10), [0, -1, -1.2]), q], lok: z.lok || [[-0.2, -0.7, -1], [-0.6, 0.7, -0.8]] });
};
const GOTOWA = [[8, 6, 57], [0.78, -0.62, 0.16]];        // broń przed piersią, lufą w górę i w lewo

// Strzelec praworęczny: lewy bark i lewa noga z przodu. od (0–1): odrzut. Miejsca liczone od środka barków, więc ta sama
// postawa działa stojąc, klęcząc i leżąc.
//   karabin:  kolba w prawym barku, lewa ręka wygodnie wyciągnięta pod lufą, policzek przy kolbie, oko za celownikiem
//   pistolet: obie ręce wyciągnięte, muszka na wysokości oka, głowa lekko pochylona
//   z biodra: broń przy pasie, głowa prosto: szybko, ale mniej celnie
const barki = (z) => add(z.mied, jed(z.kreg), 26);
const zBlyskiem = (z, od) => (od > 0.8 ? { ...z, blysk: 1 } : z);
function celuje(z, od, pistolet, lezy) {
  const c = barki(z), d = jed([1, 0, 0.07 * od]);
  if (pistolet) {
    const q = add(c, [26 - od * 2.2, 1.2, (lezy ? 3.5 : 9.6) + od * 1.6]);
    return zBlyskiem(ust({ bark: [0, 1, 0], prz: [0.05, lezy ? -0.1 : 0.2], gl: [1, 0, lezy ? -0.04 : -0.1], lok: [[-0.1, -0.7, -1], [-0.1, 0.8, -1]], ...z, bron: { p: q, d, typ: 'pistolet' }, dlon: [add(q, [-0.6, -2.4, -1.6]), q] }), od);
  }
  const q = add(c, [(lezy ? 12 : 10.5) - od * 1.7, 5.2, (lezy ? 3 : 3.4) + od * 0.7]);
  return zBlyskiem(ust({ bark: [-0.42, 1, 0], prz: [0.5, lezy ? 0 : 0.3], gl: [1, -0.04, lezy ? -0.02 : -0.12], lok: [[-0.1, -0.35, -1], [-0.4, 0.9, -0.75]], ...z, bron: { p: q, d }, dlon: [add(add(q, d, 14.5), [0, -0.6, -0.4]), q] }), od);
}
function zBiodra(z, od, pistolet) {
  const c = barki(z);
  if (pistolet) { const q = add(c, [13 - od * 1.8, 11.5, -17 + od * 1.4]); return zBlyskiem(ust({ bark: [0.12, 1, 0], gl: [1, 0, -0.05], lok: [[-0.5, -1, -0.2], [-1, 0.35, -0.1]], ...z, bron: { p: q, d: jed([1, -0.1, 0.05 + 0.1 * od]), typ: 'pistolet' }, dlon: [add(c, [5, -17, -21]), q] }), od); }
  const q = add(c, [3.5 - od * 2, 10, -17 + od * 0.8]), d = jed([1, -0.16, 0.05 + 0.06 * od]);
  return zBlyskiem(ust({ bark: [-0.3, 1, 0], gl: [1, 0, -0.06], lok: [[-0.1, -0.8, -0.8], [-1, 0.3, 0.1]], ...z, bron: { p: q, d }, dlon: [add(add(q, d, 13), [0, -0.6, 0.8]), q] }), od);
}
const STRZELA = { mied: [-1, 0, 44.8], kreg: [0.2, 0, 1], bio: [-0.3, 1, 0], st: [[11, -7, 4], [-11, 8, 4]], palce: [[1, -0.05, -0.08], [0.8, 0.6, -0.08]], kol: [[1, -0.1, 0.1], [1, 0.35, 0.1]] };
const STRZELA_P = { mied: [0, 0, 45], kreg: [0.16, 0, 1], st: [[6, -8.5, 4], [-5, 8.5, 4]] };
const BIODRO_ = { mied: [-1, 0, 43.4], kreg: [0.12, 0, 1], bio: [-0.2, 1, 0], st: [[10, -8.5, 4], [-10, 9, 4]], palce: [[1, -0.05, -0.08], [0.8, 0.6, -0.08]], kol: [[1, -0.2, 0.1], [1, 0.4, 0.1]] };
// Cięcie nożem: t 0–1, zamach znad prawego barku w lewo na skos, z wykrokiem.
function tnie(t) {
  const K = [[0, [4, 16, 72], [-0.2, 0.4, 1], -0.35, 0], [0.3, [-2, 19, 82], [-0.6, 0.3, 0.7], -0.55, -1], [0.52, [25, 4, 68], [0.9, -0.5, -0.1], 0.35, 5], [0.7, [17, -9, 52], [0.4, -0.9, -0.3], 0.55, 5], [1, [8, 13, 56], [0.8, 0.2, 0.5], 0, 1]];
  let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], u = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))), s = u * u * (3 - 2 * u), m = (x, y) => x + (y - x) * s, q = mix(a[1], b[1], s);
  return ust({ mied: [m(a[4], b[4]), 0, 44], kreg: [0.18, 0, 1], bark: [m(a[3], b[3]), 1, 0], gl: [1, 0, -0.1], st: [[12, -7, 4], [-10, 8, 4]], palce: [[1, -0.05, -0.08], [0.85, 0.5, -0.08]], dlon: [[12, -12, 62], q], lok: [[-0.4, -1, -0.5], [-0.5, 1, -0.4]], bron: { p: q, d: jed(mix(a[2], b[2], s)), typ: 'noz' } });
}

// Krok: f to faza 0–2π. Stopa od pięty do palców, potem przeniesienie; ręce na przemian z nogami.
function krok(f, uzbr) {
  const S = 16, st = [], palce = [], kol = [[1, -0.1, 0], [1, 0.1, 0]];
  for (let i = 0; i < 2; i++) {
    const x = ((f / (2 * Math.PI) + i * 0.5) % 1 + 1) % 1, r = i ? 4 : -4, b = i ? 0.1 : -0.1;
    if (x < 0.56) {
      const q = x / 0.56, pd = Math.max(0, q - 0.68) / 0.32;
      st.push([S * (1 - 2 * q) + pd * 3, r, 4 + pd * 5.5]); palce.push([1, b, q < 0.12 ? 0.35 * (1 - q / 0.12) : -0.08 - pd * 0.75]);
    } else {
      const q = (x - 0.56) / 0.44, t = q * q * (3 - 2 * q);
      st.push([-S + 3 + (2 * S - 3) * t, r, 4 + 9.5 * (1 - q) * (0.58 + q) + 2.2 * Math.sin(q * Math.PI)]); palce.push([1, b, -0.83 * (1 - t) + 0.35 * t]);
    }
  }
  const w = Math.cos(f), u = 46.3 - 1.2 * Math.cos(2 * f);
  const z = { mied: [0, 0, u], kreg: [0.07, 0, 1], bark: [0.16 * w, 1, 0], bio: [-0.12 * w, 1, 0], st, palce, kol, gl: [1, 0, -0.06] };
  const rece = [[2 - 12.5 * w, -13, 45 + Math.abs(w) * 2.5 + Math.max(0, -w) * 2.5], [2 + 12.5 * w, 13, 45 + Math.abs(w) * 2.5 + Math.max(0, w) * 2.5]];
  if (uzbr === 'pistolet' || uzbr === 'noz') {            // lekka broń w opuszczonej prawej dłoni, idzie razem z ręką
    const q = add(mix(rece[1], [7, 14, 47], 0.55), [0, 0.5, 1]); return ust({ ...z, dlon: [rece[0], q], bron: { p: q, d: uzbr === 'noz' ? [0.85, 0, 0.5] : jed([0.75, -0.08, -0.62]), typ: uzbr } });
  }
  if (uzbr) return zBronia({ ...z, bark: [-0.12 + 0.06 * w, 1, 0] }, [GOTOWA[0][0] + w * 0.8, GOTOWA[0][1], u + 10.5 + 0.5 * Math.cos(2 * f)], GOTOWA[1]);
  return ust({ ...z, dlon: rece });
}
// Bieg: stopa ląduje pod ciałem, pięta wraca wysoko z tyłu, łokcie zgięte, tułów pochylony. f: faza 0–2π.
const BIEG = [[0, 14, 5, 0.1], [0.16, 2, 4, -0.08], [0.33, -17, 9, -0.95], [0.5, -25, 23, -1.5], [0.68, -5, 21, -0.9], [0.85, 15, 13, -0.1]];
function bieg(f, uzbr) {
  const st = [], palce = [], wez = (x) => { const n = BIEG.length; let i = n - 1; while (i > 0 && x < BIEG[i][0]) i--; const p = (k) => { const q = (i + k + n) % n, o = Math.floor((i + k) / n); return [BIEG[q][0] + o, ...BIEG[q].slice(1)]; }, [a, b, c, d] = [p(-1), p(0), p(1), p(2)], t = (x - b[0]) / (c[0] - b[0]), u = t * t, v = u * t; return [1, 2, 3].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * v)); };
  for (let i = 0; i < 2; i++) { const [x, y, p] = wez(((f / (2 * Math.PI) + i * 0.5) % 1 + 1) % 1); st.push([x, i ? 3 : -3, Math.max(4, y)]); palce.push([Math.cos(p), i ? 0.06 : -0.06, Math.sin(p)]); }
  const w = Math.cos(f - 0.3), u = 46 - 2 * Math.cos(2 * f - 2);
  const z = { mied: [0, 0, u], kreg: [0.27, 0, 1], bark: [0.24 * w, 1, 0], bio: [-0.16 * w, 1, 0], st, palce, kol: [[1, -0.08, 0.2], [1, 0.08, 0.2]], gl: [1, 0, 0.02], lok: [[-1, -0.45, -0.35], [-1, 0.45, -0.35]] };
  const rece = [-w, w].map((q, i) => [7 + 11 * q, (i ? 1 : -1) * (13 - 4 * Math.max(0, q)), u + 11 + 8 * q + 2 * q * q]);
  if (uzbr === 'pistolet' || uzbr === 'noz') return ust({ ...z, dlon: rece, bron: { p: rece[1], d: jed(uzbr === 'noz' ? [0.7, 0, 0.7] : [0.8, -0.15, 0.4 + 0.3 * w]), typ: uzbr } });
  if (uzbr) return zBronia({ ...z, bark: [-0.1 + 0.12 * w, 1, 0] }, [13 + w * 1.2, 5 + w, u + 11.5 + Math.cos(2 * f)], [0.7, -0.66, 0.3]);
  return ust({ ...z, dlon: rece });
}
const SIAD = {
  mied: [-1, 0, 29], kreg: [0.06, 0, 1], st: [[20, -8, 4], [21, 8, 4]], kol: [[1, -0.2, 1], [1, 0.2, 1]],
  dlon: [[17, -7, 34.5], [17, 8, 34.5]], lok: [[-0.7, -0.8, -0.5], [-0.7, 0.8, -0.5]], stolek: true,
};
const KLEK = { mied: [-3, 0, 25], kreg: [0.14, 0, 1], st: [[15, -7, 4], [-20, 7, 5]], palce: [[1, -0.1, -0.05], [0.35, 0.1, -1]], kol: [[1, -0.2, 0.8], [1, 0.1, -0.7]] };
const LEZY = {
  mied: [-8, 0, 7], kreg: [0.95, 0, 0.3], st: [[-41, -16, 3.5], [-40, 17, 3.5]], palce: [[-0.5, -0.8, -0.3], [-0.5, 0.8, -0.3]],
  kol: [[0, -1, -0.3], [0, 1, -0.3]], gl: [1, 0, 0.05], lok: [[0.2, -0.5, -1], [0, 0.6, -1]],
};

// Śmierć: kilka ustawień, klatki pośrednie z mieszania.
function mieszaj(a, b, t) {
  const w = {};
  for (const n of Object.keys(PODST)) w[n] = Array.isArray(a[n][0]) ? a[n].map((v, i) => mix(v, b[n][i], t)) : mix(a[n], b[n], t);
  return w;
}
const klatki = (kl, i, n) => { const x = i / (n - 1) * (kl.length - 1), q = Math.min(kl.length - 2, Math.floor(x)); return mieszaj(kl[q], kl[q + 1], x - q); };
const ROZ = [[-0.3, -1, -0.5], [-0.3, 1, -0.5]];         // łokcie na boki
const GINIE = [
  ust({ dlon: [[6, -9, 60], [7, 8, 58]] }),
  ust({ mied: [-3, 0, 40], kreg: [0.35, 0.1, 1], gl: [1, 0, -0.5], dlon: [[9, -4, 58], [9, 5, 54]], st: [[6, -8, 4], [-8, 8, 4]] }),
  ust({ mied: [-5, 0, 25], kreg: [0.4, 0.1, 1], gl: [1, 0, -0.8], dlon: [[10, -8, 34], [8, 9, 30]], st: [[-20, -7, 5], [-24, 7, 5]], palce: [[0.2, 0, -1], [0.2, 0, -1]], kol: [[1, -0.1, -0.6], [1, 0.1, -0.6]] }),
  ust({ mied: [-6, 0, 18], kreg: [1, 0.15, 0.55], gl: [0.8, 0.2, -0.8], dlon: [[25, -16, 8], [22, 18, 8]], st: [[-36, -9, 4], [-38, 9, 4]], palce: [[-0.6, 0, -0.8], [-0.6, 0, -0.8]], kol: [[0.4, -0.3, -1], [0.4, 0.3, -1]], lok: [[-0.3, -1, 0.5], [-0.3, 1, 0.5]] }),
  ust({ mied: [-8, 0, 7], kreg: [1, 0.06, 0.02], gl: [0.6, 0.9, -0.3], dlon: [[36, -18, 3], [2, 22, 3]], st: [[-50, -11, 4], [-46, 14, 4]], palce: [[-0.8, -0.6, -0.2], [-0.8, 0.6, -0.2]], kol: [[0, -1, -0.2], [0, 1, -0.2]], lok: [[0, -1, 0.2], [0.3, 1, 0.2]] }),
];
const ODRZUT = [
  ust({ dlon: [[10, -8, 60], [9, 8, 60]] }),
  ust({ mied: [-4, 0, 46], kreg: [-0.45, 0, 1], gl: [1, 0, 0.5], dlon: [[4, -24, 78], [0, 26, 82]], lok: ROZ, st: [[10, -7, 5], [6, 8, 6]] }),
  ust({ mied: [-10, 0, 38], kreg: [-1, 0, 0.8], gl: [0.9, 0, 0.9], dlon: [[-2, -28, 72], [-6, 28, 74]], lok: ROZ, st: [[22, -8, 22], [18, 9, 12]], palce: [[0.7, -0.2, 0.8], [0.8, 0.2, 0.6]], kol: [[0.5, 0, 1], [0.5, 0, 1]] }),
  ust({ mied: [-8, 0, 14], kreg: [-1, 0, 0.35], gl: [0.5, 0, 1], dlon: [[-20, -30, 26], [-22, 30, 28]], lok: [[0, -1, 0], [0, 1, 0]], st: [[30, -10, 20], [32, 10, 10]], palce: [[0.4, -0.3, 1], [0.5, 0.3, 1]], kol: [[0, 0, 1], [0, 0, 1]] }),
  ust({ mied: [2, 0, 6], kreg: [-1, 0.05, 0.02], gl: [0.2, 0.5, 1], dlon: [[-20, -33, 3], [-46, 25, 3]], lok: [[0, -1, 0], [0.4, 1, 0]], st: [[43, -12, 4], [38, 13, 4]], palce: [[0.3, -0.8, 0.7], [0.3, 0.8, 0.7]], kol: [[0, -0.3, 1], [0, 0.5, 1]] }),
];
const BOKI = [[-1, -0.5, -0.2], [-0.2, 0.7, -1]];
const ROZKROK = [[2, -9, 4], [0, 9, 4]];

// Poza z POSTACIE.POZY, klatka i z n. uzbr: postać nosi broń także w marszu i na postoju.
export function poza(nazwa, i, n, uzbr) {
  const s = Math.sin(2 * Math.PI * i / n), od = i % 2, q = i % 4;
  switch (nazwa) {
    case 'chod': return krok(2 * Math.PI * i / n, uzbr);
    case 'bieg': return bieg(2 * Math.PI * i / n, uzbr);
    case 'stoi':
      if (uzbr === 'pistolet' || uzbr === 'noz') { const q = [6, 14.5, 46.5 - od * 0.6]; return ust({ mied: [0, 0, 46.8 - od * 0.5], st: [[3, -7.5, 4], [-2, 7.5, 4]], dlon: [[2, -14.5, 45 - od], q], bron: { p: q, d: uzbr === 'noz' ? [0.85, 0, 0.5] : jed([0.7, -0.1, -0.7]), typ: uzbr } }); }
      return uzbr ? zBronia({ bark: [-0.15, 1, 0], mied: [0, 0, 46.6 - od * 0.6], st: [[4, -8, 4], [-3, 8, 4]], palce: [[1, -0.2, -0.08], [1, 0.4, -0.08]] }, [8.5, 6, 54 - od * 0.6], [0.72, -0.62, -0.32])
        : ust({ mied: [0, 1.3, 46.8 - od * 0.4], bio: [0.05, 1, 0.07], kreg: [0.03, -0.035, 1], bark: [0.04, 1, -0.03], st: [[4.5, -7.8, 4], [-0.5, 5.2, 4]], palce: [[1, -0.42, -0.08], [1, 0.16, -0.08]], dlon: [[5, -14.2, 46 - od * 0.8], [2.5, 14.8, 45 - od * 0.8]], lok: [[-1, -0.7, -0.2], [-1, 0.6, -0.2]] });      // ciężar na prawej nodze
    case 'skok':
      return od ? ust({ mied: [0, 0, 51], st: [[-9, -6, 15], [3, 6, 11]], palce: [[1, 0, -1], [1, 0, -0.9]], dlon: [[8, -19, 86], [8, 19, 86]], lok: [[0, -1, -0.4], [0, 1, -0.4]] })
        : ust({ mied: [-7, 0, 33], kreg: [0.5, 0, 1], st: [[0, -7, 4], [0, 7, 4]], dlon: [[-17, -13, 40], [-17, 13, 40]], lok: [[-1, -0.5, 0.6], [-1, 0.5, 0.6]] });
    case 'rozmawia': return ust({ mied: [0, 0, 46.8], gl: [1, od ? 0.1 : -0.06, od ? -0.1 : 0], dlon: od ? [[17, -12, 62], [16, 13, 66]] : [[4, -14, 45], [18, 9, 60]], lok: [[-0.6, -0.5, -1], [-0.6, 0.6, -1]] });
    case 'wola': return ust({ dlon: [[4, -14, 45], od ? [5, 22, 88] : [7, 11, 92]], lok: [[-1, -0.5, -0.2], [0, 1, -0.3]] });
    case 'ginie': return klatki(GINIE, i, n);
    case 'ginie_odrzut': return klatki(ODRZUT, i, n);
    case 'kuca': return ust({ ...KLEK, kreg: [0.5, 0, 1], gl: [1, od ? 0.2 : 0, -0.6], dlon: [[22 + s * 3, -6, 17 + Math.max(0, s) * 4], [22 - s * 3, 7, 16 + Math.max(0, -s) * 5]], lok: [[-0.6, -1, 0.2], [-0.6, 1, 0.2]] });
    case 'siedzi': return ust({ ...SIAD, kreg: [0.05 + s * 0.02, 0, 1], gl: [1, [0, 0.3, 0, -0.3][q], -0.05] });
    case 'siedzi_stol': return ust({ ...SIAD, kreg: [0.2, 0, 1], gl: [1, 0, -0.35], dlon: [[22, q === 1 ? -9 : -7, q === 1 ? 47 : 44], [q === 3 ? 25 : 22, 7, q === 3 ? 47 : 44]] });
    case 'siedzi_pije': {
      const t = [0, 0.5, 1, 0.5][q];
      return ust({ ...SIAD, kreg: [0.1 - t * 0.12, 0, 1], gl: [1, 0, -0.1 + t * 0.4], dlon: [[17, -8, 35], mix([21, 8, 42], [13, 2.5, 64], t)], lok: [[-0.7, -0.8, -0.5], [-0.2, 1, -0.6]], kubek: t });
    }
    case 'blat': return ust({ kreg: [0.2, 0, 1], gl: [1, 0, -0.4], mied: [-3, 0, 46.8], dlon: [[19 + s * 2, -8 - s * 3, 53], [19 - s * 2, 8 - s * 3, q === 1 ? 57 : 53]], lok: [[-0.6, -0.8, -0.6], [-0.6, 0.8, -0.6]] });
    case 'siega': { const t = [0.3, 0.8, 1, 0.8][q]; return ust({ kreg: [0.08 + 0.1 * t, 0, 1], gl: [1, 0, -0.1], dlon: [[4, -14, 46], mix([13, 10, 60], [27, 6, 73], t)], lok: BOKI, st: [[5, -6, 4], [-5, 7, 4]], mied: [0, 0, 46] }); }
    case 'skrzyzowane': return ust({ mied: [0, 0, 47 - od * 0.5], dlon: [[9, 7, 64 - od * 0.6], [11, -6, 62 - od * 0.6]], lok: [[0.2, -1, -0.6], [0.2, 1, -0.6]], st: ROZKROK });
    case 'biodra': return ust({ mied: [0, 0, 47 - od * 0.5], dlon: [[2, -8.5, 50], [2, 8.5, 50]], lok: [[-0.5, -1, 0.1], [-0.5, 1, 0.1]], st: ROZKROK });
    case 'nasluch': return ust({ gl: [1, [-0.3, -0.45, -0.3, -0.15][q], -0.12], kreg: [0.12, 0, 1], dlon: [[4, -14, 46], [4, 10.5, 87]], lok: [[-1, -0.5, -0.2], [0.5, 1, -0.2]] });
    // i: odrzut 0–1 (klatka 1 to strzał)
    case 'celuje': return celuje(STRZELA, Math.min(1, i), uzbr === 'pistolet');
    case 'celuje_pistolet': return celuje(STRZELA_P, Math.min(1, i), true);
    case 'z_biodra': return zBiodra(BIODRO_, Math.min(1, i), uzbr === 'pistolet');
    case 'z_biodra_pistolet': return zBiodra(BIODRO_, Math.min(1, i), true);
    case 'tnie': return tnie(i);
    case 'celuje_kleczac': return celuje({ ...KLEK, kreg: [0.2, 0, 1] }, Math.min(1, i), uzbr === 'pistolet');
    case 'lezy': return celuje({ ...LEZY, kreg: [0.93, 0, 0.36], lok: [[0.1, -0.6, -1], [-0.1, 0.9, -0.8]] }, Math.min(1, i), uzbr === 'pistolet', true);
    case 'czolga': {                                     // na przemian: jedna ręka wyciągnięta i przeciwne kolano podciągnięte pod bok
      const t = od ? 1 : 0, P = { dl: 42, sk: 15, kr: -17, pr: -43 };
      return ust({ ...LEZY, mied: [-8, t ? -1 : 1, 8], kreg: [0.97, t ? -0.07 : 0.07, 0.2], bark: [t ? 0.3 : -0.3, 1, 0], gl: [1, 0, 0.1],
        dlon: t ? [[P.dl, -13, 4], [P.sk, 15, 4]] : [[P.sk, -15, 4], [P.dl, 13, 4]], lok: [[-0.1, -1, 0.15], [-0.1, 1, 0.15]],
        st: t ? [[P.pr, -11, 3.5], [P.kr - 8, 22, 4]] : [[P.kr - 8, -22, 4], [P.pr, 11, 3.5]], kol: [[0.6, -1, 0], [0.6, 1, 0]], ...(uzbr ? { bron: { p: [(t ? P.sk : P.dl) + 1, t ? 15 : 13, 5], d: jed([1, -0.25, 0.05]) } } : {}) });
    }
    case 'kopie': {
      const t = [0, 0.4, 1, 0.6][q], a = mix([9, 8, 60], [13, 8, 46], t), b = mix([19, -7, 42], [25, -5, 24], t);
      return ust({ mied: [-6, 0, 43 - t * 4], kreg: mix([0.3, 0, 1], [0.8, 0, 1], t), bark: [0.2, 1, 0], gl: [1, 0, -0.6], st: [[11, -8, 4], [-10, 8, 4]], dlon: [b, a], lok: [[-0.5, -1, 0], [-0.8, 0.8, 0.5]], lopata: [a, b] });
    }
    case 'skanuje': return ust({ gl: [1, 0, -0.35], kreg: [0.08, 0, 1], dlon: [[18, -3, 62 + s], q === 2 ? [19, 3, 65] : [16, 10, 56]], lok: [[-0.4, -0.8, -1], [-0.4, 0.8, -1]], skaner: true });
    case 'niesie': {
      const z = krok(2 * Math.PI * i / n, false);
      return { ...z, mied: add(z.mied, [-2, 0, 0]), bark: [0, 1, 0], kreg: [-0.08, 0, 1], dlon: [[16, -11, 52], [16, 11, 52]], lok: [[-0.6, -0.6, -1], [-0.6, 0.6, -1]], skrzynia: true };
    }
    case 'rzuca': return [
      () => ust({ mied: [-2, 0, 45], bark: [0.4, 1, 0], st: [[9, -7, 4], [-10, 7, 4]], dlon: [[16, -10, 62], [6, 10, 60]], granat: true }),
      () => ust({ mied: [-5, 0, 44], kreg: [-0.2, 0, 1], bark: [1, 0.9, 0], st: [[10, -7, 4], [-12, 7, 4]], dlon: [[20, -10, 74], [-20, 12, 84]], lok: [[0, -1, -0.4], [-0.6, 0.5, -0.8]], granat: true }),
      () => ust({ mied: [0, 0, 44], kreg: [0.2, 0, 1], bark: [0.1, 1, 0], st: [[12, -7, 4], [-12, 7, 5]], dlon: [[10, -16, 56], [15, 11, 89]], lok: [[-0.6, -1, 0], [-0.4, 1, 0.2]], granat: true }),
      () => ust({ mied: [4, 0, 43], kreg: [0.45, 0, 1], bark: [-0.6, 1, 0], st: [[13, -7, 4], [-14, 7, 7]], palce: [[1, -0.2, -0.08], [1, 0, -0.9]], dlon: [[-2, -16, 50], [31, 2, 62]], lok: [[-0.8, -1, 0], [0, 1, 0]] }),
    ][q]();
    // ---------- Plansza „Bezczynność” ----------
    case 'ciezar': { const b = [-3, 0, 3, 0][q], u = [46, 47, 46, 47][q]; return ust({ mied: [0, b, u], kreg: [0.03, -b * 0.03, 1], bio: [0, 1, b * 0.05], gl: [1, b * 0.05, -0.04], st: [[b > 0 ? 4 : 0, -7, 4], [b < 0 ? 4 : 0, 7, 4]], dlon: [[3, -14.5 + b * 0.6, 45 + b * 0.3], [3, 14.5 + b * 0.6, 45 - b * 0.3]] }); }
    case 'oglada': { const b = [-0.35, -0.95, 0.35, 0.95][q]; return ust({ gl: [1, b, 0.02], bark: [-b * 0.22, 1, 0], mied: [0, b * 1.2, 46.8], dlon: [[4 + b * 2, -14.5, 45], [4 - b * 2, 14.5, 45]] }); }
    case 'przeciaga': return ust([
      { dlon: [[9, -10, 52], [9, 10, 52]], lok: ROZ },
      { dlon: [[6, -20, 74], [6, 20, 74]], lok: [[-0.4, -1, -0.8], [-0.4, 1, -0.8]], gl: [1, 0, 0.1] },
      { mied: [1, 0, 48], kreg: [-0.06, 0, 1], dlon: [[4, -24, 84], [4, 24, 84]], lok: [[-0.3, -1, -0.3], [-0.3, 1, -0.3]], gl: [1, 0, 0.25] },
      { mied: [3, 0, 48], kreg: [-0.2, 0, 1], dlon: [[-4, -29, 83], [-4, 29, 83]], lok: [[-0.3, -1, -0.3], [-0.3, 1, -0.3]], gl: [1, 0, 0.45] }][q]);
    case 'ziewa': { const t = [0, 0.55, 1, 1][q]; return ust({ kreg: [0.04 - t * 0.1, 0, 1], gl: [1, 0, q === 3 ? 0.38 : t * 0.18], dlon: [[3, -14.5, 45], mix([6, 14, 48], [8.5, 2, q === 3 ? 79 : 77], t)], lok: [[-1, -0.5, -0.2], [-0.1, 1, -0.6]] }); }
    case 'kark': { const t = [0, 0.6, 1, 1][q]; return ust({ kreg: [0.04 + t * 0.04, 0, 1], gl: [1, q === 3 ? -0.3 : 0, -t * 0.4], dlon: [[3, -14.5, 45], t < 1 ? [4, 20, 45 + t * 45] : [-4.5, 5, q === 3 ? 80 : 83]], lok: [[-1, -0.5, -0.2], [0.5, 1, 0.3]] }); }
    case 'nadgarstek': { const t = [0, 0.6, 1, 1][q]; return ust({ gl: [1, -0.12 * t, -0.5 * t], dlon: [mix([4, -14, 46], [15, 2, 62], t), q === 3 ? [15, 3, 65.5] : mix([4, 14, 46], [12, 11, 60], t)], lok: [[0, -1, -0.5], [-0.3, 1, -0.6]] }); }
    case 'zalozone': return ust({ mied: [0, [0, 0, 1.5, 1.5][q], 47 - od * 0.5], gl: [1, [0, 0.12, 0.6, 0.4][q], q === 3 ? -0.2 : 0], dlon: [[9, 7, 64 - od * 0.6], [11, -6, 62 - od * 0.6]], lok: [[0.2, -1, -0.6], [0.2, 1, -0.6]], st: q === 3 ? [[7, -9, 4], [0, 9, 4]] : ROZKROK, palce: q === 3 ? [[1, -0.2, 0.35], PODST.palce[1]] : PODST.palce });
    case 'podparty': { const t = [0, 0.3, 0.7, 1][q]; return ust({ mied: [t * 4, 0, 47 - t * 0.5], kreg: [0.04 - t * 0.3, 0, 1], gl: [1, 0, t * 0.35], dlon: [[2 + t * 2, -8.5, 50], [2 + t * 2, 8.5, 50]], lok: [[-0.5, -1, 0.1], [-0.5, 1, 0.1]], st: ROZKROK }); }
    case 'otrzepuje': return ust({ gl: [1, -0.35, -0.42], dlon: [[[6, -13, 48], [14, -8, 55], [16, -7, 56], [16, -7, 56]][q], [[4, 14, 46], [11, 2, 62], [5, -10, 66], [14, -5, 59]][q]], lok: [[-0.6, -1, -0.5], [0.3, 1, -0.2]] });
    // ---------- Plansza „Praca: barman”: lada przed postacią, blat na wysokości dłoni (52) ----------
    case 'wyciera': { const a = q * Math.PI / 2; return ust({ mied: [-3, 0, 46.5], kreg: [0.28, 0, 1], bark: [-0.1 * Math.sin(a), 1, 0], gl: [1, 0.15 * Math.sin(a), -0.5], dlon: [[17, -11, 52], [21 + 4 * Math.cos(a), 4 + 8 * Math.sin(a), 52]], lok: [[-0.6, -0.8, -0.2], [-0.6, 0.9, -0.2]], szmatka: 'R' }); }
    case 'poleruje': { const gora = q > 1; return ust({ gl: [1, gora ? -0.1 : 0, gora ? 0.12 : -0.4], dlon: gora ? [[16, -4, 74], od ? [15, 3, 79] : [16, 1, 73]] : [[14, -4, 60], od ? [14, 3, 65] : [15, 2, 60]], lok: [[-0.4, -1, -0.8], [-0.4, 1, -0.7]], szklanka: 'L', szmatka: 'R' }); }
    case 'nalewa': { const t = [0, 0.5, 1, 1][q]; return ust({ kreg: [0.12, 0, 1], gl: [1, 0, -0.42], dlon: [[19, -6, 54 + (q === 3 ? 1.5 : 0)], [[15, 12, 56], [16, 10, 65], [17, 6, 71], [17, 6, 73]][q]], lok: [[-0.5, -1, -0.6], [-0.1, 1, 0]], szklanka: 'L', butelka: t * 1.95 }); }
    case 'miesza': { const g = [0, 5, 9, 4][q], x = [0, 3, 1, -2][q]; return ust({ bark: [0.25, 1, 0], gl: [1, 0.25, -0.05], mied: [0, 0, 46.6 - od * 0.5], dlon: [[19 + x, 5, 57 + g], [18 + x, 10, 67 + g]], lok: [[-0.2, -1, -1], [-0.4, 1, -0.6]], shaker: true }); }
    case 'podaje': { const t = [0, 0.45, 0.85, 1][q]; return ust({ mied: [-2 + t * 2, 0, 46.6], kreg: [0.1 + t * 0.25, 0, 1], bark: [-0.35 * t, 1, 0], gl: [1, 0, -0.25 + t * 0.15], dlon: [[14, -11, 52], mix([13, 8, 58], [32, 4, 56], t)], lok: [[-0.6, -0.9, -0.3], [-0.5, 1, -0.6]], szklanka: 'R' }); }
    case 'kran': { const t = [0, 0.4, 0.9, 1][q]; return ust({ mied: [-2, 0, 46.6], kreg: [0.12, 0, 1], gl: [1, 0, -0.38], dlon: [[20, -3, 54 + (q === 3 ? 1 : 0)], mix([19, 9, 80], [23, 8, 68], t)], lok: [[-0.5, -1, -0.5], [-0.3, 1, -0.3]], kufel: 'L' }); }
    case 'oparty': return ust({ mied: [-7, [0, 0, 1.5, 1.5][q], 45.5 - od * 0.4], kreg: [0.36, 0, 1], gl: [1, [0, 0.1, 0.55, 0.45][q], 0], dlon: [[15, -15, 52], [15, 15, 52]], lok: [[-0.7, -0.9, 0.1], [-0.7, 0.9, 0.1]], st: [[-4, -8, 4], [2, 8, 4]] });
    case 'schyla': return ust([
      { kreg: [0.15, 0, 1], gl: [1, 0, -0.45], dlon: [[15, -11, 52], [8, 13, 50]] },
      { mied: [-6, 0, 39], kreg: [0.6, 0, 1], gl: [1, 0, -0.6], dlon: [[16, -11, 50], [17, 9, 34]] },
      { mied: [-9, 0, 31], kreg: [0.85, 0, 1], gl: [1, 0, -0.6], dlon: [[18, -11, 46], [23, 7, 20]], butelka: 0 },
      { mied: [-5, 0, 41], kreg: [0.45, 0, 1], gl: [1, 0, -0.4], dlon: [[16, -11, 51], [19, 8, 46]], butelka: 0 }][q]);
    case 'taca': return ust({ mied: [0, [0, 0.8, 0, -0.8][q], 47 - od * 0.4], gl: [1, [0, 0.3, 0, -0.3][q], -0.06], dlon: [[3, -14.5, 45], [15, 12, 66 + [0, 0.6, 1, 0.6][q]]], lok: [[-1, -0.5, -0.2], [-0.5, 0.8, -1]], taca: true });
    // ---------- Plansza „Praca: mechanik” ----------
    case 'm_klucz': { const a = [-0.5, 0, 0.5, 0.9][q], d = [0.35, -Math.cos(a), Math.sin(-a)]; return ust({ kreg: [0.18, 0, 1], gl: [1, -0.1, -0.2], mied: [-2, 0, 46.4], st: [[6, -7, 4], [-5, 7, 4]], dlon: [[19, -11, 64], [17, 7, 60 + a * 10]], lok: [[-0.4, -1, -0.7], [-0.4, 1, -0.4]], klucz: d }); }
    case 'm_spawa': return ust({ ...KLEK, kreg: [0.42, 0, 1], gl: [1, 0, -0.5], dlon: [[21, -7, 24], [18 + od * 0.8, 6, 29 - od * 0.6]], lok: [[-0.4, -1, 0], [-0.5, 1, -0.2]], palnik: [0.5, 1, 1.45, 0.8][q] });
    case 'm_mlotek': return ust({ ...KLEK, kreg: [0.36, 0, 1], gl: [1, 0, -0.5], dlon: [[21, -7, 20], [[13, 10, 44], [10, 11, 58], [15, 9, 46], [18, 8, 30]][q]], lok: [[-0.4, -1, 0], [-0.8, 0.8, 0.1]], mlotek: [[0.6, -0.3, 0.8], [-0.1, -0.2, 1], [0.8, -0.3, 0.6], [1, -0.4, 0.1]][q] });
    case 'm_latarka': { const t = [0, 0.5, 1, 1][q]; return ust({ ...KLEK, kreg: [0.5 + t * 0.4, 0, 1], gl: [1, q === 3 ? -0.3 : 0, -0.35], dlon: [[17, -11, 22], [15 + t * 5, 9, 40 - t * 10]], lok: [[-0.4, -1, 0], [-0.6, 1, 0]], latarka: [1, q === 3 ? -0.5 : 0, -0.35] }); }
    case 'm_wierci': { const x = [0, 0.8, 0.3, 1.2][q]; return ust({ mied: [-3, 0, 45.5], kreg: [0.24, 0, 1], bark: [0.2, 1, 0], gl: [1, 0, -0.2], st: [[10, -8, 4], [-9, 7, 4]], dlon: [[19 + x, -1, 63], [12 + x, 5, 61 + od * 0.5]], lok: [[-0.3, -1, -0.8], [-0.6, 1, -0.5]], wiertarka: true }); }
    case 'm_schemat': return ust({ gl: [1, q === 3 ? 0.35 : 0, [-0.42, -0.42, 0.05, 0.1][q]], kreg: [0.08, 0, 1], dlon: [[17, -4, 61], od ? [19, 2, 64] : [15, 11, 54]], lok: [[-0.4, -0.8, -1], [-0.4, 0.8, -1]], skaner: true });
    case 'm_szmata': { const a = q * Math.PI / 2; return ust({ gl: [1, 0, -0.4], kreg: [0.1, 0, 1], dlon: [[14 - 1.5 * Math.cos(a), -4 - 2 * Math.sin(a), 55], [15 + 1.5 * Math.cos(a), 3 + 2.5 * Math.sin(a), 57]], lok: [[-0.4, -1, -0.5], [-0.4, 1, -0.5]], szmatka: 'R' }); }
    case 'm_pot': { const t = [0, 0.6, 1, 1][q]; return ust({ kreg: [0.04 - t * 0.06, 0, 1], gl: [1, 0, t * 0.1], dlon: [[2, -8.5, 50], t < 1 ? [10, 16, 45 + t * 38] : [9, q === 3 ? -3 : 6, 88]], lok: [[-0.5, -1, 0.1], [0.2, 1, 0.1]] }); }
    case 'm_skrzynka': return ust([
      { dlon: [[3, -14.5, 45], [4, 15, 44]] },
      { mied: [-6, 0, 36], kreg: [0.55, 0, 1], gl: [1, 0.2, -0.6], dlon: [[12, -10, 36], [12, 14, 26]], skrzynka: [14, 15, 12] },
      { mied: [-8, 0, 27], kreg: [0.75, 0, 1], gl: [1, 0.2, -0.6], dlon: [[14, -10, 28], [14, 15, 12]], skrzynka: [14, 15, 12] },
      { kreg: [0.02, -0.1, 1], mied: [0, -1.5, 47], dlon: [[4, -17, 47], [4, 16, 43]], lok: [[-0.6, -1, -0.2], [-1, 0.4, 0]], skrzynka: [4, 16, 43] }][q]);
    // ---------- Plansza „Praca: ochrona” ----------
    case 'o_lustruje': { const b = [-0.3, -0.9, 0.3, 0.9][q]; return ust({ gl: [1, b, 0.02], bark: [-b * 0.15, 1, 0], st: ROZKROK, dlon: [[3, -15, 46], [2, 11, 49]], lok: [[-1, -0.5, -0.2], [-0.8, 1, 0]] }); }
    case 'o_sluchawka': { const t = [0, 0.6, 1, 1][q]; return ust({ gl: [1, q === 3 ? -0.55 : -0.2 * t, -0.15 * t], st: ROZKROK, dlon: [[3, -14.5, 45], mix([4, 15, 46], [4, 10.5, 86], t)], lok: [[-1, -0.5, -0.2], [0.5, 1, -0.2]] }); }
    case 'o_melduje': { const t = [0, 0.55, 1, 1][q]; return ust({ gl: [1, q === 3 ? -0.35 : -0.1, -0.15 * t], st: ROZKROK, dlon: [mix([3, -14.5, 45], [14, -3, 73], t), [2, 11, 49]], lok: [[0, -1, -0.8], [-0.8, 1, 0]] }); }
    case 'o_stop': { const t = [0, 0.5, 1, 0.92][q]; return ust({ bark: [-0.3 * t, 1, 0], gl: [1, 0, 0], st: [[5 * t, -8, 4], [0, 8, 4]], dlon: [[3, -14.5, 46], mix([4, 15, 47], [31, 8, 73], t)], lok: [[-1, -0.5, -0.2], [-0.3, 1, -0.7]] }); }
    case 'o_legitymuje': return ust({ gl: [1, q === 3 ? -0.15 : 0, [-0.45, -0.4, 0.05, 0.08][q]], st: ROZKROK, dlon: [q > 1 ? [19, -5, 70] : [16, -4, 60 + od], [[14, 9, 55], [16, 2, 62], [5, 14, 48], [5, 14, 48]][q]], lok: [[-0.4, -1, -0.8], [-0.4, 1, -0.6]], karta: 'L' });
    case 'o_skaner': { const u = [76, 62, 48, 34][q]; return ust({ mied: [-3, 0, 46 - q * 1.6], kreg: [0.1 + q * 0.1, 0, 1], gl: [1, 0, -0.1 - q * 0.15], st: [[7, -8, 4], [-4, 8, 4]], dlon: [[8, -14, 50], [23 - q, 7, u]], lok: [[-0.7, -1, -0.2], [-0.4, 1, -0.4]], palka: [0.5, -1, 0.1] }); }
    case 'o_salutuje': { const t = [0, 0.6, 1, 1][q]; return ust({ mied: [0, 0, 47 + t * 0.5], kreg: [0, 0, 1], gl: [1, 0, 0.04], st: [[0, -4, 4], [0, 4, 4]], dlon: [[0, -13.5, 44], t < 1 ? (q ? [10, 18, 70] : [0, 13.5, 44]) : [9, 7.5, q === 3 ? 89 : 88]], lok: [[-1, -0.3, -0.2], [-0.1, 1, -0.2]] }); }
    case 'o_tyl': return ust({ mied: [[0, 1.2, 0, -1.2][q], 0, 47 + [0, 0.8, 0, 0][q]], kreg: [0, 0, 1], gl: [1, [0, 0.25, 0, -0.25][q], 0.02], st: ROZKROK, dlon: [[-9, -2, 49], [-9.5, 3, 51]], lok: [[-0.4, -1, 0], [-0.4, 1, 0]] });
    case 'o_wskazuje': { const t = [0, 0.5, 1, 0.95][q]; return ust({ bark: [0.25 * t, 1, 0], gl: [1, 0.6 * t, 0], st: ROZKROK, dlon: [[2, -8.5, 50], mix([4, 15, 46], [13, 37, q === 3 ? 74 : 71], t)], lok: [[-0.5, -1, 0.1], [0.2, 0.6, -1]] }); }
    // ---------- Plansza „Praca: krupier”: stół przed postacią, blat na wysokości dłoni (50) ----------
    case 'k_tasuje': { const g = [0, 5, 2, 7][q]; return ust({ gl: [1, 0, -0.35], kreg: [0.1, 0, 1], dlon: [[16, -4, 56], [16, 3, 59 + g]], lok: [[-0.4, -1, -0.5], [-0.4, 1, -0.4]], talia: true, karta: 'R' }); }
    case 'k_rozdaje': return ust({ mied: [-2, 0, 46.5], kreg: [0.2, 0, 1], bark: [[0, 0.25, -0.1, -0.35][q], 1, 0], gl: [1, [0, -0.4, 0, 0.4][q], -0.35], dlon: [[14, -7, 56], [[14, 1, 58], [24, -12, 53], [29, 4, 53], [23, 20, 53]][q]], lok: [[-0.5, -1, -0.4], [-0.4, 1, -0.4]], talia: true, ...(q ? { karta: 'R' } : {}) });
    case 'k_wachlarz': { const t = [0.15, 0.5, 1, 1][q]; return ust({ gl: [1, 0, q === 3 ? 0.05 : -0.3 + t * 0.15], kreg: [0.08, 0, 1], dlon: [[16, -5, 57 + t * 8], mix([15, 4, 58], q === 3 ? [8, 14, 52] : [14, 10, 62], t)], lok: [[-0.4, -1, -0.8], [-0.4, 1, -0.6]], wachlarz: t }); }
    case 'k_odkrywa': return ust({ mied: [-3, 0, 46.4], kreg: [0.28, 0, 1], gl: [1, 0, q === 3 ? -0.05 : -0.45], dlon: [[15, -13, 50], [[22, 4, 51], [22, 4, 57], [21, 7, 60], [22, 9, 52]][q]], lok: [[-0.6, -0.9, -0.1], [-0.5, 1, -0.2]], ...(q < 3 ? { karta: 'R' } : {}) });
    case 'k_zgarnia': { const t = [0, 0.4, 0.8, 1][q], b = 19 - t * 13, x = 24 - t * 7; return ust({ mied: [-3, 0, 46], kreg: [0.36 - t * 0.14, 0, 1], gl: [1, 0, -0.45], dlon: [[x, -b, 51], [x, b, 51]], lok: [[-0.4, -1, 0], [-0.4, 1, 0]], zetony: [[[x + 2, -b + 5, 50], 2], [[x + 2, b - 5, 50], 2], ...(t > 0.7 ? [[[x + 4, 0, 50], 4]] : [])] }); }
    case 'k_stos': return ust({ mied: [-2, 0, 46.5], kreg: [0.2, 0, 1], gl: [1, 0.1, -0.45], dlon: [[18, -8, 51], [[19, 14, 52], [20, 6, 64], [21, 3, 61], [19, 9, 57]][q]], lok: [[-0.5, -1, -0.2], [-0.5, 1, -0.2]], zetony: [[[22, 1, 50], [3, 3, 4, 4][q]], ...(q < 2 ? [[[q ? 22 : 21, q ? 5 : 13, q ? 62 : 50], 1]] : [])] });
    case 'k_wygrana': { const t = [0, 0.4, 0.8, 1][q], x = 16 + t * 14; return ust({ mied: [-3 + t * 3, 0, 46.4], kreg: [0.14 + t * 0.34, 0, 1], gl: [1, 0, -0.4 + t * 0.25], dlon: [[x, -6, 52], [x, 6, 52]], lok: [[-0.5, -1, -0.2], [-0.5, 1, -0.2]], zetony: [[[x + 4, -2.5, 50], 4], [[x + 4, 3, 50], 3]] }); }
    case 'k_zaprasza': { const t = [0, 0.4, 0.85, 1][q]; return ust({ kreg: [0.06 + t * 0.06, 0, 1], gl: [1, 0, 0.06], dlon: [mix([8, -11, 54], [17, -25, 60], t), mix([8, 11, 54], [17, 25, 60], t)], lok: [[-0.7, -0.6, -1], [-0.7, 0.6, -1]] }); }
    case 'k_zeton': { const u = [2, 12, 20, 11][q]; return ust({ gl: [1, 0.2, [-0.25, 0, 0.2, 0][q]], dlon: [[2, -8.5, 50], [17, 9, [56, 60, 58, 57][q]]], lok: [[-0.5, -1, 0.1], [-0.5, 0.8, -1]], zetony: [[[18, 9, 57 + u], 1]] }); }
    default: throw new Error(`Manekin nie zna pozy „${nazwa}”: dopisz ją w narzedzia/postacie/pozy.js.`);
  }
}

// Śmigacz: środek maszyny na [0, 0], ziemia na 0. Jeździec w siodle i trzy klatki zsiadania na prawą stronę.
export const JEZDZIEC = {
  ...PODST, mied: [-34, 0, 46], kreg: [0.62, 0, 1], gl: [1, 0, -0.02], st: [[-42, -11.5, 25], [-42, 11.5, 25]], palce: [[1, -0.1, 0], [1, 0.1, 0]],
  kol: [[1, -0.55, 0.7], [1, 0.55, 0.7]], dlon: [[-3, -12, 47], [-3, 12, 47]], lok: [[-0.4, -1, -0.5], [-0.4, 1, -0.5]],
};
export const ZSIADA = [
  { ...JEZDZIEC, mied: [-30, 0, 54], kreg: [0.35, 0, 1], st: [[-40, -11.5, 25], [-34, 12, 24]] },
  { ...JEZDZIEC, mied: [-26, 8, 60], kreg: [0.3, 0.15, 1], bark: [0.2, 1, 0], st: [[-58, 2, 46], [-30, 13, 24]], dlon: [[-2, -10, 48], [-14, 22, 66]], kol: [[0.2, -0.5, 1], [1, 0.4, 0.3]], palce: [[0.6, 0, -0.6], [1, 0.1, 0]] },
  { ...PODST, mied: [-24, 26, 45], kreg: [0.1, 0, 1], st: [[-32, 21, 4], [-16, 32, 4]], dlon: [[-8, 14, 48], [-22, 41, 47]], gl: [1, 0.2, 0] },
];
