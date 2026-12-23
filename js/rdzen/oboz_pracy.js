// Widok „obóz pracy” dla silnika krajobrazu (js/rdzen/krajobraz_gl.js): z wieży na skalistym terenie widać lądowiska,
// hangar, ogrodzony obóz z barakami i wieżami strażniczymi, zakład przeróbczy, hałdy, sztolnie i odkrywkę z tarasami.
// Plan jest niezależny od planety i miejsca: każda lokacja z widokiem `oboz-pracy` (WIDOKI_MIEJSC w js/rdzen/scena.js).
//
// Układ planu (m): u w prawo, v w głąb widoku, z w górę; okno stoi w (0, 0). Trzy części:
//   TEREN   GLSL: wyrównany plac, wyrobisko, hałdy, ściana ze sztolniami oraz barwa gruntu,
//   obiekty bryły liczone promieniem (rodzaje niżej) i lampy,
//   rysujOboz() ruch: wywrotki, wagoniki, prom, reflektory, dym — zasłaniane przez głębię z silnika.

import { BIALE, CIEPLE, KRATA, ODC, RAD, SIATKA, SKLEPIENIE, WALEC, daneSilnika, gladko, liczba, nowyPlan, odcinki, pedzle, podpora, przenies, sciany, tasma, trasa } from './plan_widoku.js';

// ---------- wspólne wymiary ----------
const DOL = { u: 60, v: 1130, R: 430, W: 350, gleb: 176, taras: 22 };           // odkrywka: środek, promień, szerokość zboczy, głębokość, wysokość tarasu
const HALDY = [[-300, 800, 100, 50], [-410, 700, 84, 36], [-200, 905, 80, 32]]; // środek, promień, wysokość
const OBOZ = { u0: 20, u1: 262, v0: 328, v1: 592 };
const LADOWISKA = [[-92, 322, 32], [-196, 372, 32], [-112, 432, 24]];
const DROGI = [                                                                  // łamane: kołowe
  [[-20, 230], [-24, 400], [-20, 560], [10, 640], [40, 700]],
  [[-24, 455], [20, 455]], [[-24, 380], [-60, 350]], [[-24, 455], [-90, 480], [-215, 425]], [[10, 640], [-60, 690], [-190, 745]],
];
const TORY = [[352, 566], [318, 590], [285, 628], [120, 652], [-28, 662]];       // wagoniki: sztolnia → zakład

// Zbocze wyrobiska: taras schodzi po spirali, więc jest zarazem drogą dla wywrotek. To samo liczy shader (dol()).
const falaDolu = (a) => 15 * Math.sin(3 * a + 1) + 8 * Math.sin(7 * a);
function wyrobisko(k, a) {                                                       // punkt drogi: który taras i kąt (rad, 0–2π)
  const f = k + 0.27, D = DOL.taras * (f - a / (2 * Math.PI)), r = DOL.R - DOL.W * D / DOL.gleb - falaDolu(a);
  return [DOL.u + r * Math.cos(a), DOL.v + r * Math.sin(a), -DOL.taras * (k - a / (2 * Math.PI))];
}

// ---------- teren ----------
const TEREN = `
${ODC}
float drogi(vec2 q) { float d = 1e5;
  ${odcinki(DROGI)}
  return d; }
float tory(vec2 q) { float d = 1e5;
  ${odcinki([TORY])}
  return d; }
float promienDolu(vec2 q) { vec2 r = q - vec2(${liczba(DOL.u)}, ${liczba(DOL.v)}); float a = atan(r.y, r.x); return length(r) + 15. * sin(3. * a + 1.) + 8. * sin(7. * a); }
float dol(vec2 q) {                      // głębokość wyrobiska (m, ujemna)
  float rr = promienDolu(q); if (rr > ${liczba(DOL.R)}) return 0.;
  vec2 r = q - vec2(${liczba(DOL.u)}, ${liczba(DOL.v)}); float a = atan(r.y, r.x) / 6.2831853; a += step(a, 0.);
  float s = clamp((${liczba(DOL.R)} - rr) / ${liczba(DOL.W)}, 0., 1.), f = s * ${liczba(DOL.gleb)} / ${liczba(DOL.taras)} + a, k = fract(f);
  return -${liczba(DOL.taras)} * mix(f - a, floor(f) + smoothstep(.52, .92, k) - a, smoothstep(0., .05, s) * step(s, .999));
}
float scianaSztolni(vec2 q) {            // 0 plac, 1 na wierzchu skalnej ściany po prawej
  float e = 372. + 14. * sin(q.y / 58.) + 7. * sin(q.y / 21.);
  return smoothstep(e - 8., e + 58., q.x + 13. * n(q / 41.) + 7. * n(q / 15.) + 2.5 * n(q / 5.)) * smoothstep(400., 500., q.y) * (1. - smoothstep(770., 900., q.y));
}
float halda(vec2 q) {
  float h = 0.;
  ${HALDY.map(([u, v, r, w]) => `h = max(h, ${liczba(w)} * (1. - length(q - vec2(${liczba(u)}, ${liczba(v)})) / ${liczba(r)} * (1. + .10 * n(q / 24.))));`).join('\n  ')}
  return h;
}
// Naturalny teren h zamieniony w plac obozu; dalej skały zostają, jak były.
float rzezba(vec2 q, float h, int o) {
  vec2 b = abs(q - vec2(-45., 330.)) - vec2(455., 460.); float plac = length(max(b, 0.)) + min(max(b.x, b.y), 0.);
  float w = smoothstep(0., 420., min(plac, promienDolu(q) - 500.)); h *= w;
  float s = scianaSztolni(q), kr = s * 4. + .35 * n(q / 60.) * step(.001, s) * (1. - s); h += max(0., mix(kr, floor(kr) + smoothstep(.40, .85, fract(kr)), .75)) * 24. + s * 11. * n(q / 34.);
  h += halda(q) + dol(q);
  if (o > 5) h += .04 * n(q / 1.9) + .16 * n(q / 7.) + (s > .02 ? 1.6 * n(q / 5.) : 0.) + smoothstep(${liczba(DOL.R)}, ${DOL.R - 30}., promienDolu(q)) * (.8 * n(q / 6.) + .5 * n(q / 2.6));
  return h;
}
vec3 barwaGruntu(vec2 q, float z, vec3 N, vec3 a, float drob, float t) {
  float rr = promienDolu(q), pd = drogi(q), ha = halda(q), plac = 1. - smoothstep(0., 260., length(max(abs(q - vec2(-45., 330.)) - vec2(455., 460.), 0.)));
  a = mix(a, t0 * vec3(.92, .88, .84) * (.86 + .16 * n(q / 60.) + .10 * drob), plac * smoothstep(.75, .92, N.z));   // udeptany pył
  vec2 k = abs(q - vec2(${(OBOZ.u0 + OBOZ.u1) / 2}., ${(OBOZ.v0 + OBOZ.v1) / 2}.)) - vec2(${(OBOZ.u1 - OBOZ.u0) / 2}., ${(OBOZ.v1 - OBOZ.v0) / 2}.);
  if (max(k.x, k.y) < 0.) a *= .84 + .06 * drob;
  if (abs(q.y - 452.) < 25. && q.x > 34. && q.x < 250.) { vec2 f = abs(fract(q / 6.) - .5); a = mix(a, vec3(.33, .32, .30) * (.9 + .15 * n(q / 11.)), .75) * (1. - .22 * smoothstep(.46, .49, max(f.x, f.y))); }   // plac apelowy: płyty
  a = mix(a, vec3(.20, .17, .15) * (.85 + .25 * drob), smoothstep(6.5, 3.5, pd) * .62);
  a *= 1. - .28 * smoothstep(.7, .2, abs(pd - 2.2)) * smoothstep(900., 300., t);
  float pt = tory(q); a = mix(a, vec3(.13, .12, .115), smoothstep(3.4, 2.2, pt) * .7); a = mix(a, vec3(.34, .33, .33), smoothstep(.35, .12, abs(pt - .9)));
  if (ha > 0.) a = mix(t2 * .62, vec3(.17, .155, .15), .55) * (.85 + .35 * n(vec2(q.x / 5., z / 3.)) + .2 * drob);
  if (rr < ${liczba(DOL.R)}) {           // odkrywka: warstwy skały na ścianach, jasny pył na tarasach
    float w = .5 + .5 * sin(z * .21 + 1.7 * n(vec2(z * .11, 3.)) + .6 * n(q / 40.)), sc = smoothstep(.93, .70, N.z);
    a = mix(t0 * vec3(.86, .80, .74), mix(t1 * .80, t2 * .72, w), sc) * (.86 + .22 * drob);
    a = mix(a, vec3(.12, .115, .13), sc * smoothstep(.52, .68, n(vec2(q.x / 60. + z * .02, z / 16.)) * .5 + .5) * .65);              // żyły rudy
  }
  return a;
}
`;

// ---------- bryły ----------
// Materiały: 1 barak, 2 beton, 3 płyty stalowe z oknami, 4 hangar, 5 lądowisko, 6 maszyna, 7 kratownica, 8 kabina wieży,
// 9 portal sztolni, 10 zbiornik, 11 lampa, 12 siatka, 13 taśmociąg.

function zbudujPlan() {
  const { dane, lampy, swiatla, los, grupa, lampa, maszt } = nowyPlan(), wieze = [];

  // Lądowiska: niska płyta z pierścieniem świateł.
  grupa(LADOWISKA.flatMap(([u, v, r]) => [{ r: WALEC, m: 2, u, v, x: r + 3, y: r + 3, h: 2.2 }, { r: WALEC, m: 5, u, v, z: 2.2, x: r, y: r, h: 1.6 }]));
  LADOWISKA.forEach(([u, v, r], i) => {
    for (let k = 0; k < 16; k++) { const a = k / 16 * 2 * Math.PI; swiatla.push({ u: u + (r - 1.2) * Math.cos(a), v: v + (r - 1.2) * Math.sin(a), z: 4.3, rgb: k % 4 ? [0.35, 0.75, 1.4] : [1.5, 0.25, 0.15], r: 0.55, mig: k % 4 ? 0 : 1 + i }); }
    lampy.push([u, v, 13, 24, 0.35, 0.5, 0.8, 0, 0, 0, 0, 0]);
  });
  grupa([...maszt(-140, 330, 17, BIALE, 26), ...maszt(-52, 372, 17, BIALE, 26), ...maszt(-160, 420, 17, BIALE, 26)]);

  // Hangar: sklepienie z wrotami zwróconymi ku lądowiskom, przybudówki, wieża kontroli.
  const hk = -36, H = [-312, 470], osi = [Math.cos(hk * RAD), Math.sin(hk * RAD)], bok = [-osi[1], osi[0]], hp = (a, b) => ({ u: H[0] + osi[0] * a + bok[0] * b, v: H[1] + osi[1] * a + bok[1] * b, k: hk });
  grupa([{ r: SKLEPIENIE, m: 4, ...hp(0, 0), x: 48, y: 42, h: 35 },
    ...[-36, -12, 12, 36].map((a) => ({ r: SKLEPIENIE, m: 7, ...hp(a, 0), x: 1.1, y: 43.2, h: 36 })),
    { m: 3, ...hp(-6, 54), x: 36, y: 11, h: 13 }, { m: 3, ...hp(-14, -53), x: 24, y: 10, h: 10 },
    { m: 2, ...hp(38, 56), x: 5, y: 5, h: 30 }, { m: 8, ...hp(38, 56), z: 30, x: 7, y: 7, h: 4.2 }, { m: 2, ...hp(38, 56), z: 34.2, x: 7.6, y: 7.6, h: 0.8 },
    { r: WALEC, m: 7, ...hp(38, 56), z: 35, x: 0.3, y: 0.3, h: 12 }]);
  { const p = hp(62, 0); lampa(p.u, p.v, 15, 32, [1.3, 1.1, 0.8], 0); const q = hp(38, 56); swiatla.push({ u: q.u, v: q.v, z: 47.4, rgb: [1.6, 0.15, 0.1], r: 1, mig: 1 }); }
  // Skrzynie i kontenery przy lądowiskach.
  grupa(Array.from({ length: 15 }, (_, i) => ({ m: i % 3 ? 10 : 6, u: -262 + (i % 5) * 9 + los() * 2, v: 366 - Math.floor(i / 5) * 8, x: 3.4, y: 1.5, h: 2.6 + (i % 4 === 0 ? 2.6 : 0), k: los() * 8 })));

  // Obóz: baraki w trzech kolumnach, plac apelowy pośrodku, ogrodzenie podwójne i wieże.
  for (const u of [62, 130, 214]) grupa([352, 376, 400, 502, 526, 550, 574].flatMap((v) => [{ m: 1, u, v, x: 26, y: 6, h: 3.6 }, { r: SKLEPIENIE, m: 1, u, v, z: 3.6, x: 26.5, y: 6.5, h: 2.6 },
    { r: WALEC, m: 7, u: u + 17, v: v + 2, z: 5, x: 0.35, y: 0.35, h: 3.2 }]));
  const siatka = (o) => {
    const [a, b, c, d] = [OBOZ.u0 - o, OBOZ.u1 + o, OBOZ.v0 - o, OBOZ.v1 + o], brama = 9, sv = 455;
    return [[(a + b) / 2, c, (b - a) / 2, 0], [(a + b) / 2, d, (b - a) / 2, 0], [b, (c + d) / 2, (d - c) / 2, 90],
      [a, (c + sv - brama) / 2, (sv - brama - c) / 2, 90], [a, (d + sv + brama) / 2, (d - sv - brama) / 2, 90]].map(([u, v, x, k]) => ({ r: SIATKA, m: 12, u, v, x, y: 0.2, h: o ? 4.2 : 5.4, k }));
  };
  grupa([...siatka(0), ...siatka(9)]);
  for (const [u, v] of [[OBOZ.u0 + 4, OBOZ.v0 + 4], [OBOZ.u1 - 4, OBOZ.v0 + 4], [OBOZ.u0 + 4, OBOZ.v1 - 4], [OBOZ.u1 - 4, OBOZ.v1 - 4], [172, OBOZ.v0 + 4], [OBOZ.u1 - 4, 452]]) {
    grupa([{ r: KRATA, m: 7, u, v, x: 2.6, y: 2.6, h: 12, w: 4 }, { m: 2, u, v, z: 12, x: 3.7, y: 3.7, h: 0.5 }, { m: 8, u, v, z: 12.5, x: 3.1, y: 3.1, h: 3 }, { m: 2, u, v, z: 15.5, x: 4, y: 4, h: 0.5 }]);
    wieze.push({ u, v, z: 16.4 }); lampa(u, v, 11.5, 13, CIEPLE, 0); swiatla.push({ u, v, z: 16.4, rgb: [1.3, 1.3, 1.25], r: 1.3, mig: 0 });
  }
  grupa([...maszt(40, 452, 15), ...maszt(96, 452, 15), ...maszt(172, 440, 15), ...maszt(172, 385, 15), ...maszt(172, 530, 15), ...maszt(96, 540, 13), ...maszt(96, 388, 13),
    { m: 3, u: 214, v: 452, x: 24, y: 10, h: 7 }, { r: WALEC, m: 7, u: 140, v: 470, x: 0.3, y: 0.3, h: 22 }]);
  // Wartownia przy bramie i budynek dowodzenia pod oknem.
  grupa([{ m: 3, u: 0, v: 474, x: 6, y: 5, h: 5 }, { m: 2, u: 0, v: 474, z: 5, x: 6.6, y: 5.6, h: 0.5 }, ...maszt(-6, 440, 12)]);
  grupa([{ m: 3, u: 62, v: 214, x: 40, y: 20, h: 15 }, { m: 3, u: 82, v: 218, z: 15, x: 15, y: 11, h: 7 }, { m: 2, u: 38, v: 210, z: 15, x: 6, y: 6, h: 3 },
    { r: WALEC, m: 10, u: 52, v: 224, z: 15, x: 3, y: 3, h: 4 }, { m: 3, u: -20, v: 120, x: 40, y: 24, h: 30 }, { r: WALEC, m: 7, u: 91, v: 223, z: 22, x: 0.25, y: 0.25, h: 15 }, ...maszt(8, 246, 12), ...maszt(-34, 290, 12)]);

  // Zakład przeróbczy: kruszarnia, silosy, komin, taśmociągi z odkrywki i na hałdę.
  grupa([{ m: 3, u: -92, v: 668, x: 26, y: 18, h: 26 }, { m: 3, u: -80, v: 674, z: 26, x: 13, y: 12, h: 18 }, { m: 6, u: -104, v: 662, z: 26, x: 8, y: 7, h: 7 },
    { m: 3, u: -140, v: 676, x: 16, y: 13, h: 16 }, ...[0, 1, 2].map((i) => ({ r: WALEC, m: 10, u: -46 + i * 21, v: 690, x: 9, y: 9, h: 27 })),
    { r: WALEC, m: 2, u: -128, v: 700, x: 3.4, y: 3.4, h: 66 }, { r: WALEC, m: 2, u: -114, v: 704, x: 2.6, y: 2.6, h: 52 },
    { r: KRATA, m: 7, u: -56, v: 662, x: 4, y: 4, h: 34, w: 7 }]);
  swiatla.push({ u: -128, v: 700, z: 67, rgb: [1.6, 0.15, 0.1], r: 1.2, mig: 2 }, { u: -80, v: 674, z: 45, rgb: [1.5, 0.95, 0.5], r: 1, mig: 0 });
  grupa([tasma([34, 742, -10], [-70, 678, 41]), podpora(6, 725, 3), podpora(-18, 710, 15), podpora(-42, 695, 26)]);
  grupa([tasma([-104, 676, 26], [-268, 778, 52]), podpora(-150, 705, 32), podpora(-200, 736, 40), { m: 6, u: -268, v: 778, z: 50, x: 4, y: 3.4, h: 5, k: 148 }]);
  grupa([tasma([-46, 690, 29], [-4, 690, 29], 1.6), tasma([-28, 660, 6], [-66, 668, 24], 1.6)]);
  grupa([...maszt(-60, 640, 16, CIEPLE, 26), ...maszt(-150, 652, 16, CIEPLE, 26), ...maszt(30, 672, 16, CIEPLE, 26), ...maszt(-196, 730, 14, CIEPLE, 24)]);

  // Sztolnie w skalnej ścianie i wieża szybowa.
  grupa([{ m: 9, u: 366, v: 566, x: 12, y: 8, h: 11, k: 180 }, { m: 2, u: 366, v: 566, z: 11, x: 13, y: 9, h: 1.4 }]);
  grupa([{ m: 9, u: 372, v: 640, x: 12, y: 8, h: 11, k: 180 }, { m: 2, u: 372, v: 640, z: 11, x: 13, y: 9, h: 1.4 }]);
  lampa(346, 566, 10, 17, CIEPLE); lampa(352, 640, 10, 17, CIEPLE);
  grupa([{ r: KRATA, m: 7, u: 318, v: 690, x: 5, y: 5, h: 42, w: 8 }, { m: 6, u: 318, v: 690, z: 42, x: 6, y: 3, h: 4 }, { m: 3, u: 318, v: 690, x: 9, y: 8, h: 11 }, { m: 3, u: 286, v: 706, x: 13, y: 9, h: 9 },
    tasma([290, 704, 9], [317, 692, 41], 0.5, 7), ...maszt(300, 660, 14, CIEPLE, 24)]);
  swiatla.push({ u: 318, v: 690, z: 47, rgb: [1.6, 0.15, 0.1], r: 1, mig: 3 });

  // Koparki na tarasach odkrywki i oświetlenie zboczy.
  for (const [k, a, obrot] of [[2, 1.35, 200], [4, 2.0, 160], [1, 0.35, 230], [5, 0.9, 190]]) {
    const [u, v, z] = wyrobisko(k, a), c = Math.cos(obrot * RAD), q = Math.sin(obrot * RAD);
    grupa([{ m: 6, u, v, z: z - 1, x: 9, y: 5, h: 4, k: obrot }, { m: 6, u: u - c * 2, v: v - q * 2, z: z + 3, x: 7, y: 5.4, h: 8, k: obrot },
      { m: 7, ...(({ u: a1, v: b1, z: c1, x, y, h, k: kk, p }) => ({ u: a1, v: b1, z: c1, x, y, h, k: kk, p }))(tasma([u + c * 5, v + q * 5, z + 9], [u + c * 28, v + q * 28, z + 21], 1)) },
      { r: WALEC, m: 6, u: u + c * 29, v: v + q * 29, z: z + 14, x: 4, y: 4, h: 6 }]);
    lampa(u + c * 14, v + q * 14, z + 24, 42, CIEPLE);
  }
  for (const [k, a] of [[0, 1.0], [1, 1.75], [3, 0.8], [3, 2.4], [5, 1.5], [6, 1.9], [2, 0.5], [1, 2.75], [7, 1.2]]) { const [u, v, z] = wyrobisko(k, a); lampa(u, v, z + 15, 34, k % 2 ? CIEPLE : BIALE); }
  return { dane, lampy, swiatla, wieze };
}

let plan = null;
// Plan dla silnika: { klucz, teren (GLSL), dane (Float32Array, 12 liczb na wiersz), ile, lamp } oraz światła i wieże dla rysujOboz.
export function planObozu() {
  if (!plan) {
    const p = zbudujPlan();
    plan = { klucz: 'oboz-pracy', teren: TEREN, ...daneSilnika(p), swiatla: p.swiatla, wieze: p.wieze, rysuj: rysujOboz };
  }
  return plan;
}

// ---------- ruch ----------
// Wywrotki: z zakładu drogą do krawędzi i w dół po spirali (kąt maleje przy zjeździe). Wagoniki: sztolnia ↔ zakład.
const SPIRALA = [];
for (let k = 0; k < 7; k++) for (let i = 0; i < 48; i++) { const a = (1 - i / 48) * 2 * Math.PI; SPIRALA.push(wyrobisko(k + 1, a)); }
const START = SPIRALA.findIndex((p) => p[1] < 745 && Math.abs(p[0] - 60) < 60);
const T_WYWROTKI = trasa([[-60, 690, 0], [10, 640, 0], [34, 690, 0], ...SPIRALA.slice(Math.max(0, START), 300)]), T_WAGONIKI = trasa(TORY);

const WYWROTKA = [...sciany([-5, 3, -2.6, 2.6, 1.6, 5], [150, 104, 44]), ...sciany([3, 5.4, -2.3, 2.3, 1.2, 4], [92, 88, 80]), ...sciany([-4.6, 4.6, -2.8, 2.8, 0, 1.6], [34, 32, 31])];
const WAGONIK = sciany([-1.9, 1.9, -1.3, 1.3, 0.5, 2.6], [168, 138, 108]);
// Prom z trzema skrzydłami: kadłub, dziób, statecznik i boczne skrzydła (kąt: 0 rozłożone do lotu, 1 złożone na płycie).
function prom(zlozenie) {
  const j = [196, 200, 206], c = [150, 155, 164], w = (-38 + 112 * zlozenie) * RAD;
  const sk = (z) => { const y = Math.cos(w), h = Math.sin(w), q = (x, r) => [x, z * (1.9 + r * y), 1.9 + r * h]; return { p: [q(3.2, 0), q(-5.6, 0), q(-7.4, 11), q(-3.6, 11.6)], kolor: j, dwie: true }; };
  return [...sciany([-5.6, 4, -2, 2, 1.2, 4.2], j), { p: [[4, -2, 4.2], [4, 2, 4.2], [10.4, 0.9, 2.6], [10.4, -0.9, 2.6]], kolor: j }, { p: [[4, -2, 1.2], [4, -2, 4.2], [10.4, -0.9, 2.6], [10.4, -0.9, 1.7]], kolor: c }, { p: [[4, 2, 4.2], [4, 2, 1.2], [10.4, 0.9, 1.7], [10.4, 0.9, 2.6]], kolor: c },
    { p: [[3.4, 0, 4.2], [-5.4, 0, 4.2], [-8.4, 0, 16.5], [-4.6, 0, 16.5]], kolor: c, dwie: true }, sk(1), sk(-1)];
}

// k: { ctx, t (ms), kam, kadr, obraz (silnik: glebia, oko), slonce (wektor), ciemno (0–1), wejscie (0–1), spokojnie }
function rysujOboz({ ctx, t, kam, kadr, obraz, slonce, barwa, ciemno, wejscie, spokojnie }) {
  const s = spokojnie ? 0 : t / 1000, { na, widac, model, blask, klab, sl, jasnosc } = pedzle({ ctx, kam, kadr, obraz, slonce, barwa, ciemno });

  ctx.save();
  ctx.beginPath(); ctx.rect(kadr.x, kadr.y, kadr.w, kadr.h); ctx.clip(); ctx.globalAlpha = wejscie;

  // Wywrotki: w dół puste, w górę pełne, każda ciągnie za sobą pył.
  const L = T_WYWROTKI.suma, ile = 16;
  for (let i = 0; i < ile; i++) {
    const f = ((i / ile + s * 8.5 / (2 * L)) % 1 + 1) % 1 * 2 * L, wDol = f < L, [u0, v0, z, kat] = T_WYWROTKI.w(wDol ? f : 2 * L - f), k = wDol ? kat : kat + Math.PI;
    const u = u0 + Math.sin(k) * 3.2, v = v0 - Math.cos(k) * 3.2, p = na(u, v, z + 3);
    if (!widac(p, 9)) continue;
    for (let j = 1; j < 5; j++) { const q = na(u - Math.cos(k) * j * 7, v - Math.sin(k) * j * 7, z + 1.5 + j * 0.8); if (q) klab(q, (4 + j * 3.4) * q[3], jasnosc, 0.32 / j ** 0.6); }
    model(WYWROTKA, [u, v, z], k, 1.15);
    if (ciemno > 0.3) { const q = na(u + Math.cos(k) * 6.4, v + Math.sin(k) * 6.4, z + 2.6), ku = Math.cos(k) * u + Math.sin(k) * v < 0; if (q) blask(q, Math.max(3, 9 * q[3]), ku ? [1, 0.95, 0.8] : [1, 0.2, 0.12], ciemno * (ku ? 0.95 : 0.6)); }
  }
  // Składy wagoników.
  for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) {
    const f = ((i / 3 + s * 5 / (2 * T_WAGONIKI.suma)) % 1) * 2 * T_WAGONIKI.suma, g = f < T_WAGONIKI.suma ? f : 2 * T_WAGONIKI.suma - f, o = g - j * 5.6 + 11;
    if (o < 0 || o > T_WAGONIKI.suma) continue;
    const [u, v, z, k] = T_WAGONIKI.w(o); if (widac(na(u, v, z + 2), 8)) model(WAGONIK, [u, v, z], k);
  }

  // Prom: podejście, lądowanie, postój, start. Drugi stoi na sąsiedniej płycie.
  {
    const [lu, lv] = LADOWISKA[1]; model(prom(1), [lu, lv, 3.9], 0.4, 1.15);
    const [u, v] = LADOWISKA[0], c = s % 170, wej = c < 26, wyj = c > 118;
    const x = wej ? 1 - c / 26 : wyj ? (c - 128) / 26 : 0, z = 3.9 + (wej ? 26 : wyj ? 26 * gladko(118, 128, c) : 26 * (1 - gladko(26, 38, c)));
    if (x < 1) {
      const y = Math.max(0, x) ** 1.8, kat = (wej ? -0.55 : 2.2) + (wyj ? 0.6 * (1 - gladko(119, 129, c)) : 3.35 * gladko(24, 37, c)), zl = wej ? 0 : wyj ? 1 - gladko(119, 129, c) : gladko(30, 40, c);
      const pos = wej ? [u - 1500 * y, v + 920 * y, z + 330 * y] : [u - 900 * y, v + 1240 * y, z + 380 * y], p = na(...pos);
      if (p) {
        const wys = pos[2] - 3.9;
        if (wys < 60 && sl > 0.05) { const c2 = na(pos[0], pos[1], 3.9); if (c2) { ctx.fillStyle = `rgba(20,16,14,${(0.32 * sl * (1 - wys / 60)).toFixed(3)})`; ctx.beginPath(); ctx.ellipse(c2[0], c2[1], 8 * c2[3], 3.2 * c2[3], 0, 0, 7); ctx.fill(); } }
        if (widac(p, 30)) {
          model(prom(zl), pos, kat, 1.15, 0.24);
          if (wys > 0.4) { const e = na(...przenies([-6.4, 0, 2.7], pos, kat, 1.15)); blask(e, Math.max(3, 8 * e[3]), [0.55, 0.8, 1], 0.55 + 0.4 * ciemno); }
          if (wys > 0.4 && wys < 28) for (let j = 0; j < 7; j++) { const a = j * 0.9 + s, q = na(u + Math.cos(a) * 26, v + Math.sin(a) * 26, 5); if (q) klab(q, 15 * q[3], jasnosc, 0.16 * (1 - wys / 28)); }
          const m = Math.floor(s * 1.4) % 2; if (p) blask([p[0], p[1] - 9 * p[3]], 4 + 5 * ciemno, m ? [1, 0.15, 0.1] : [0.2, 1, 0.4], 0.25 + 0.55 * ciemno);
        }
      }
    }
  }

  // Dym z kominów i pył nad wyrobiskiem.
  for (const [u, v, z, r] of [[-128, 700, 67, 1], [-114, 704, 53, 0.7]]) for (let i = 13; i >= 0; i--) {
    const f = (i + s * 0.42 % 1) / 14, p = na(u + 95 * f ** 1.3 + 4 * Math.sin(i * 2.1), v + 26 * f, z + 58 * f ** 0.7 * r);
    if (p && widac(p, 40)) klab(p, (5 + 28 * f) * r * p[3], jasnosc * 1.05, 0.46 * (1 - f) * Math.min(1, f * 6));
  }
  for (let i = 0; i < 9; i++) {
    const f = (i / 9 + s * 0.006) % 1, a = 0.5 + i * 0.27, p = na(DOL.u + 260 * Math.cos(a) + 130 * (f - 0.5), DOL.v + 230 * Math.sin(a), -95 + 80 * f + 6 * (i % 3));
    if (p && widac(p, 120)) klab(p, (70 + 50 * f) * p[3], jasnosc, 0.10 * Math.sin(f * Math.PI));
  }

  // Światła stałe i migające; blask rośnie po zmroku.
  ctx.globalCompositeOperation = 'lighter';
  if (ciemno > 0.03) for (const q of plan.swiatla) {
    const p = na(q.u, q.v, q.z); if (!widac(p, 5)) continue;
    const mig = q.mig ? 0.25 + 0.75 * Math.max(0, Math.sin(s * 2.6 + q.mig * 2)) ** 3 : 1;
    blask(p, Math.max(2.2, Math.min(18, 4.6 * q.r * p[3] + 2.4)), q.rgb, ciemno * mig * 0.8);
  }
  // Reflektory wież: snop i plama światła krążąca po obozie i pasie przy ogrodzeniu.
  if (ciemno > 0.25) plan.wieze.forEach((w, i) => {
    const a = s * (0.13 + 0.03 * (i % 3)) + i * 1.9, cu = (OBOZ.u0 + OBOZ.u1) / 2, cv = (OBOZ.v0 + OBOZ.v1) / 2;
    const u = w.u + (cu - w.u) * 0.45 + 62 * Math.sin(a), v = w.v + (cv - w.v) * 0.45 + 48 * Math.cos(a * 0.8), od = na(w.u, w.v, w.z), r = 11, sila = gladko(0.25, 0.8, ciemno);
    if (!od) return;
    const kolo = Array.from({ length: 20 }, (_, j) => na(u + r * Math.cos(j / 20 * 2 * Math.PI), v + r * Math.sin(j / 20 * 2 * Math.PI), 0.2)); if (kolo.some((q) => !q)) return;
    const sr = na(u, v, 0.2), xs = kolo.map((q) => q[0]), L0 = kolo[xs.indexOf(Math.min(...xs))], P1 = kolo[xs.indexOf(Math.max(...xs))];
    const g = ctx.createLinearGradient(od[0], od[1], sr[0], sr[1]); g.addColorStop(0, `rgba(225,232,255,${0.34 * sila})`); g.addColorStop(1, `rgba(210,222,255,${0.05 * sila})`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(od[0], od[1]); ctx.lineTo(L0[0], L0[1]); ctx.lineTo(P1[0], P1[1]); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(sr[0], sr[1]); const rx = (P1[0] - L0[0]) / 2 * 1.35, ys = kolo.map((q) => q[1]), ry = (Math.max(...ys) - Math.min(...ys)) / 2 * 1.35;
    ctx.scale(1, ry / rx); const e = ctx.createRadialGradient(0, 0, 0, 0, 0, rx); e.addColorStop(0, `rgba(238,236,215,${0.46 * sila})`); e.addColorStop(0.6, `rgba(230,228,210,${0.26 * sila})`); e.addColorStop(1, 'rgba(230,228,210,0)');
    ctx.fillStyle = e; ctx.beginPath(); ctx.arc(0, 0, rx, 0, 7); ctx.fill(); ctx.restore();
    blask(od, 9, [1, 1, 0.95], sila);
  });
  ctx.restore();
}
