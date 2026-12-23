// Widok „huta w lesie” dla silnika krajobrazu (js/rdzen/krajobraz_gl.js): z niskiego budynku koordynacyjnego na dachu hangaru
// widać płytę dachu, a za nią polanę ukrytą między drzewami: małą hutę z piecem, taśmociąg, hałdę żużlu i kopalnię w zboczu.
// Plan jest niezależny od planety i miejsca: każda lokacja z widokiem `lesna-huta` (WIDOKI_MIEJSC w js/rdzen/scena.js).
//
// Układ planu (m): u w prawo, v w głąb widoku, z w górę; okno stoi w (0, 0).

import { CIEPLE, KSZTALT, LAS, ODC, SKLEPIENIE, WALEC, daneSilnika, drzewo, liczba, nowyPlan, odcinki, pedzle, podpora, przenies, sciany, swierk, tasma, trasa } from './plan_widoku.js';

const DACH = { v: 11.5, x: 22, y: 11, h: 13.4 };                                   // dach hangaru pod oknem
const HALDA = { u: -66, v: 146, r: 21, h: 8.5 };
const WZGORZE = { u: 104, v: 214, r: 92, h: 27 };                                // zbocze z odkrywką i sztolnią
const DROGI = [[[-60, 104], [-20, 108], [22, 112], [40, 128], [54, 146], [66, 158]], [[22, 112], [18, 60], [30, 34]], [[-20, 108], [-24, 122]]];
const PRZODEK = [66, 157], KRUSZARKA = [21, 126], PIEC = [-22, 134];

// Wzory kształtów (materiały niżej w materialPlanu): 0 świerk, 1 siatka maskująca, 2 piec, 3 głaz, 4 sterta bali.
const TEREN = `
${LAS}
${ODC}
const vec3 MGLA = vec3(.0011, 9., .8), MGLA_LAMP = vec3(.012, .007, .003);
float drogi(vec2 q) { float d = 1e5;
  ${odcinki(DROGI)}
  return d; }
float polana(vec2 q) { q.x -= 6. * n(q / 37.); return min(length((q - vec2(-12., 116.)) / vec2(1.25, .86)) - 56., min(b2(q - vec2(0., 34.), vec2(31., 40.)), length(q - vec2(62., 150.)) - 27.)); }
float hald(vec2 q) { return ${liczba(HALDA.h)} * (1. - length(q - vec2(${liczba(HALDA.u)}, ${liczba(HALDA.v)})) / ${liczba(HALDA.r)} * (1. + .12 * n(q / 7.))); }
float wzgorze(vec2 q) { return smoothstep(1., .12, length(q - vec2(${liczba(WZGORZE.u)}, ${liczba(WZGORZE.v)})) / ${liczba(WZGORZE.r)} + .07 * n(q / 33.)); }
float odkrywka(vec2 q) { return smoothstep(43., 33., length((q - vec2(74., 172.)) / vec2(1.1, 1.)) + 4. * n(q / 12.)); }   // gdzie las ustąpił skale
float rzezba(vec2 q, float h, int o) {
  float w = smoothstep(0., 380., polana(q)); h = h * w * .8 + smoothstep(8., 170., polana(q)) * 10. * (n(q / 80.) + .25);
  float g = wzgorze(q) * ${liczba(WZGORZE.h)}, ok = odkrywka(q), kr = 4.6, f = g / kr; h += mix(g, kr * (floor(f) + smoothstep(.62, .92, fract(f))), ok);
  h = max(h, hald(q));
  if (o > 5) h += .05 * n(q / 1.1) + .12 * n(q / 4.) + ok * step(.3, g) * (.7 * n(q / 3.2) + .3 * n(q / 1.2)) - .12 * smoothstep(2.6, 1.2, abs(drogi(q) - .4));
  return h;
}
float las(vec2 q, int o) {
  float d = polana(q), brzeg = smoothstep(4., 17., d) * (1. - odkrywka(q)) * smoothstep(-2., 3., -hald(q)), h = 0.;
  for (int i = 0; i < 2; i++) {          // zarośla, potem drzewa
    bool z = i == 0; if (!z && brzeg < .02) break;
    float k = korony(z ? q + 210. : q, z ? 3.6 : 12.5, z ? .5 : 13., z ? 2.2 : 25., z ? .5 : .92, z ? 0. : .42, o);
    h = max(h, k * (z ? smoothstep(-9., 7., d + 8. * n(q / 11.)) * step(3.5, drogi(q)) * step(36., length(q)) * (1. - odkrywka(q)) : brzeg));
  }
  return h;
}
float ksztalt(vec3 k, vec4 b, vec4 c) {
  float w = floor(c.w + .001), los = c.z, H = b.z;
  if (w == 0.) return swierk(k, b, los);
  if (w == 1.) {                         // siatka: ugięta płachta z dziurami, na brzegach strzępy
    vec2 s = k.xy / b.xy; float z = H * (.80 + .16 * s.x * s.x * s.y * s.y - .16 * (1. - s.x * s.x) * (1. - s.y * s.y)) - max(0., max(abs(s.x), abs(s.y)) - .82) * H * 1.1;
    float d = max(abs(k.z - z - .12 * n(k.xy * 1.1)) - .10, b2(k.xy, b.xy * .97)); return max(d, (n(k.xy * 2.1 + los * 60.) * .6 + n(k.xy * 4.6) * .5 - .22) * .4) * .7;
  }
  if (w == 2.) {                         // piec szybowy: gardziel, brzuch, obręcze; z przodu otwór spustowy
    float z = k.z / H, r = b.x * (.62 + .24 * smoothstep(.0, .30, z) - .42 * smoothstep(.34, .80, z) + .10 * smoothstep(.86, .90, z)), d = length(k.xy) - r; d -= .16 * smoothstep(.40, .46, abs(fract(k.z / 2.3) - .5));
    d = max(d, -max(max(abs(k.x) - 1.25, abs(k.z - 2.2) - 1.7), k.y + b.y * .20)); d = max(d, k.z - H); d = min(d, max(max(abs(k.x) - 2.6, abs(k.y + b.y * .82) - .9), k.z - .9 - .1 * k.y));
    return min(d, max(abs(length(k.xy) - r - .75) - .5, abs(k.z - H * .60) - .10)) * .8;
  }
  if (w == 3.) { vec3 q = k / vec3(b.xy, H); return (length(q - vec3(0., 0., .1)) - .78 - .16 * n3(k / (b.x * .55) + los * 40.) - .05 * n3(k / (b.x * .16))) * min(b.x, H) * .6; }
  float rz = floor(k.z / .62), y = k.y + .31 * mod(rz, 2.), i = floor(y / .62); vec4 r = T(vec2(i + 40., rz + los * 90.));      // bale wzdłuż x
  return max(max(length(vec2(y - (i + .5) * .62, k.z - (rz + .5) * .62)) - .29, abs(k.x) - b.x * (.88 + .12 * r.x)), abs(k.y) + k.z * .55 - b.y) * .8;
}
vec3 barwaGruntu(vec2 q, float z, inout vec3 N, vec3 a, float drob, float t, bool drzewo, inout vec3 em, float lam) {
  lisc = 0.;
  if (drzewo) {
    vec3 p3 = vec3(q, z) / max(.42, .0022 * t); float k = n3(p3) * .6 + n3(p3 / 3.1) * .5, pl = n(q / 31.) * .5 + .5; vec4 r = T(floor(q / 12.)); lisc = .30; N = normalize(N + .7 * vec3(k, n3(p3 + 19.), .3 + n3(p3 + 43.)));
    return mix(t1, t0, clamp(.30 + .55 * pl + .4 * k, 0., 1.)) * (.28 + .75 * smoothstep(-.6, .7, k) + .25 * N.z) * mix(vec3(1.), vec3(1.45, 1.12, .50), smoothstep(.55, 1., r.x) * .8);
  }
  float d = polana(q), pd = drogi(q), ha = hald(q), ok = odkrywka(q), g = wzgorze(q) * ${liczba(WZGORZE.h)}, tr = fbm(q / 6., 4);
  vec3 trawa = mix(t0 * 1.05, vec3(.17, .16, .055), .30 + .35 * tr) * (.80 + .35 * drob + .22 * n(q / .7)), sciol = mix(t2 * .55, t1, .5 + .5 * tr) * (.7 + .4 * drob), ziem = t2 * (.85 + .3 * drob);
  a = mix(trawa, sciol, smoothstep(-4., 10., d));
  float ruch = smoothstep(.0, .35, n(q / 16. + 4.) + .3 * tr) * smoothstep(0., -24., d); a = mix(a, ziem, ruch * .75);
  a = mix(a, ziem * .82, smoothstep(4.2, 2.4, pd + .8 * n(q / 2.))); a *= 1. - .30 * smoothstep(.75, .25, abs(pd - 1.15));                       // koleiny
  float kop = smoothstep(24., 8., length(q - vec2(${liczba(KRUSZARKA[0])}, ${liczba(KRUSZARKA[1] - 2)}))); a = mix(a, vec3(.075, .062, .055) * (1. + .5 * drob), kop * .8);                    // miał rudy przy kruszarce
  if (g > .3 && ok > 0.) { float ws = .5 + .5 * sin(z * 1.9 + 1.8 * n(q / 14.)), sk = smoothstep(.93, .72, N.z); vec3 s = mix(vec3(.215, .175, .135), vec3(.30, .255, .20), ws); s = mix(s, vec3(.10, .055, .04), smoothstep(.25, .5, n(vec2(q.x / 9. + z * .3, z / 2.2))) * .7);
    a = mix(a, mix(ziem * 1.1, s, sk) * (.85 + .3 * drob), smoothstep(.15, .6, ok)); }
  if (ha > 0.) { a = vec3(.060, .055, .058) * (.8 + .5 * drob + .3 * n(q / 1.3)); vec2 s = q - vec2(${liczba(HALDA.u + 5)}, ${liczba(HALDA.v - 5)});                                              // żużel: świeży wylew jeszcze żarzy się na stoku
    float zyla = smoothstep(.30, .02, abs(n(vec2((s.x + s.y * .5) / 5.5, 2.)) + .20 * n(q / 1.6))) * smoothstep(14., 3., length(s)) * smoothstep(.2, .9, n(q / 1.1) * .5 + .75); em += vec3(2.1, .42, .06) * zyla * (.22 + .9 * lam); }
  return a;
}
`;

const MATERIALY = `
void materialPlanu(float m, vec3 q, inout vec3 Nn, vec3 e, vec3 p, vec4 A, vec4 B, vec4 C, float lam, float t, float drob, float zaciek, inout vec3 a, inout vec3 em, inout float polysk) {
  float los = C.z, px = t / M, u = abs(Nn.x) > .6 ? q.y : q.x; bool gora = Nn.z > .5;
  if (m == 30.) {                        // dach i ściany hangaru: blacha w plamach farby, mech, igliwie, zacieki
    float pl = fbm(q.xy / 5.5 + 3., 3), fala = gora ? smoothstep(.36, .44, abs(fract(q.x / .9) - .5)) : 0.; a = mix(vec3(.085, .105, .060), vec3(.145, .125, .080), smoothstep(-.05, .02, pl)); a = mix(a, vec3(.050, .060, .042), smoothstep(.16, .22, fbm(q.xy / 4.2 + 31., 3)));
    a *= (1. + .15 * fala) * (.84 + .3 * zaciek + .16 * drob + .14 * n(q.xy * 5.3) + .10 * n(q.xy * 17.)) * (1. - .45 * step(abs(fract(q.y / 6.) - .5), .008 + px * .1)); if (gora) { vec2 k = abs(q.xy) - B.xy; float r = max(k.x, k.y), mech = smoothstep(.12, .42, fbm(q.xy / 2.7 + 9., 4) + .30 * smoothstep(-3., 0., r)); a = mix(a, t0 * (.7 + .5 * n(q.xy * 3.)), mech * .85);
      vec2 ig = q.xy * 11. + n(q.xy * 3.); vec4 r2 = T(floor(ig)); a = mix(a, mix(vec3(.15, .085, .035), vec3(.17, .14, .05), r2.y), step(.80, r2.x) * step(length((fract(ig) - .5) * vec2(1., 1.6)), .42) * smoothstep(-.1, .4, n(q.xy / 2.3)) * .7); }
    polysk = .10; return;
  }
  if (m == 31.) {                        // blacha falista: każdy budynek innej barwy, rdza, małe okna
    vec3 f = los < .3 ? vec3(.105, .130, .080) : los < .55 ? vec3(.215, .175, .110) : los < .78 ? vec3(.120, .135, .145) : vec3(.200, .095, .050); float fl = px < .12 ? .5 + .5 * sin((A.w == 2. ? q.x : u) * 9.) : .5, rdz = smoothstep(.05, .45, zaciek + .3 * n(vec2(u / 1.4 + los * 50., q.z / 5.)));
    a = mix(f, vec3(.155, .070, .032), rdz * .7) * (.80 + .3 * fl + .2 * drob); if (gora || A.w == 2.) a = mix(a, t0 * .75, smoothstep(.15, .5, fbm(p.xy / 2.6 + 5., 3)) * .7 * max(Nn.z, 0.));
    if (!gora && A.w == 0.) { vec2 w = vec2(fract(u / 3.4), q.z); float okno = step(.30, w.x) * step(w.x, .70) * step(1.4, w.y) * step(w.y, 2.4) * step(abs(u), (abs(Nn.x) > .6 ? B.y : B.x) - .8) * step(.35, T(vec2(floor(u / 3.4) + 30., los * 251.)).x); a *= 1. - .65 * okno; em = vec3(1., .66, .32) * okno * lam * .75; polysk = okno * .4; }
    return;
  }
  if (m == 32.) {                        // piec: osmolona stal i szamot, w otworze żar
    float z = q.z / B.z; a = mix(vec3(.105, .085, .075), vec3(.175, .085, .050), smoothstep(-.1, .4, zaciek)) * (.85 + .3 * drob) * (.65 + .5 * smoothstep(0., .5, z)); float r = length(q.xy);
    float otw = step(abs(q.x), 1.35) * step(q.z, 4.1) * step(-B.y * .60, q.y) * step(q.y, 0.); em = vec3(3.2, .95, .16) * otw * (.55 + .35 * n(q.xz * 1.7)) + vec3(1.6, .34, .05) * step(q.y, -B.y * .55) * step(abs(q.x), .5) * step(q.z, 1.5) * .8;
    em += vec3(.9, .16, .03) * smoothstep(.93, 1., z) * step(.5, Nn.z) * 1.6 + vec3(.22, .04, .008) * smoothstep(.55, .25, z) * (.15 + .85 * lam); return;
  }
  if (m == 33.) { a = mix(t0 * .75, vec3(.17, .14, .075), step(.12, n(q.xy * .9 + los * 20.))) * (.6 + .5 * n(q.xy * 3.7) + .3); lisc = .4; return; }
  if (m == 34.) { float r = abs(Nn.x) > .6 ? .5 + .5 * sin(length(fract(q.yz / .62) - .5) * 34.) : n(vec2(q.x * .5, (q.y + q.z) * 6.)); a = (abs(Nn.x) > .6 ? vec3(.33, .235, .135) : vec3(.150, .110, .075)) * (.8 + .3 * r); return; }
  if (m == 37.) { a = mix(vec3(.135, .125, .115), vec3(.165, .080, .040), smoothstep(-.05, .45, zaciek + .25 * n(vec2(u, q.z / 3.)))) * (.85 + .3 * drob) * mix(1., .45, smoothstep(.80, 1., q.z / B.z) * step(9., B.z)) * (1. - .3 * step(fract(q.z / 3.1), .04 + px * .1)); return; }   // stal: rdza, sadza u wylotu
  a = mix(vec3(.19, .18, .165), t0 * .8, smoothstep(.35, .8, Nn.z + .5 * drob)) * (.75 + .4 * zaciek + .2 * drob);                                 // głazy
}
`;

function zbudujPlan() {
  const { dane, lampy, swiatla, los, grupa, lampa } = nowyPlan(9127);
  const kszt = (w, m, u, v, x, y, h, k = 0, z = 0) => ({ r: KSZTALT, m, u, v, z, x, y, h, k, w });
  const H = DACH.h, [pu, pv] = PIEC, [ku, kv] = KRUSZARKA;
  // Dach hangaru z krawędzią, wywietrznikami, skrzyniami i rozpiętą siatką.
  grupa([{ m: 30, u: 0, v: DACH.v, x: DACH.x, y: DACH.y, h: H }, { m: 30, u: 0, v: DACH.v + DACH.y - 0.25, z: H, x: DACH.x, y: 0.25, h: 0.55 }, { m: 30, u: DACH.x - 0.25, v: DACH.v, z: H, x: 0.25, y: DACH.y, h: 0.55 }, { m: 30, u: 0.25 - DACH.x, v: DACH.v, z: H, x: 0.25, y: DACH.y, h: 0.55 }]);
  grupa([{ m: 37, u: 8.6, v: 17.6, z: H, x: 1.1, y: 0.9, h: 1 }, { r: WALEC, m: 37, u: 8.6, v: 17.6, z: H + 1, x: 0.55, y: 0.55, h: 0.35 }, { r: WALEC, m: 30, u: 12.6, v: 19.8, z: H, x: 0.42, y: 0.42, h: 1.5 }, { r: WALEC, m: 30, u: 13.8, v: 19.8, z: H, x: 0.42, y: 0.42, h: 1.5 },
    { m: 31, u: -7.4, v: 19.4, z: H, x: 1.3, y: 0.7, h: 0.9, k: 12 }, { m: 31, u: -10.2, v: 18.8, z: H, x: 1, y: 0.7, h: 0.8, k: -8 }, { m: 31, u: -7.5, v: 19.3, z: H + 0.9, x: 0.8, y: 0.6, h: 0.6, k: 20 },
    { r: WALEC, m: 37, u: 6.2, v: 20.4, z: H + 0.2, x: 0.13, y: 0.13, h: 11.5, k: 0, p: 90 }]);
  grupa([kszt(1, 33, -14, 13.5, 4.6, 4.6, 2.7, 4, H), ...[[-17.8, 9.6], [-10.2, 9.6], [-17.8, 17.4], [-10.2, 17.4]].map(([u, v]) => ({ r: WALEC, m: 7, u, v, z: H, x: 0.07, y: 0.07, h: 2.3 }))]);
  grupa([{ r: WALEC, m: 7, u: 17.6, v: 20.5, z: H, x: 0.09, y: 0.09, h: 4.6 }, { m: 7, u: 17.6, v: 20.5, z: H + 3.2, x: 1.1, y: 0.05, h: 0.1, k: 20 }, { m: 7, u: 17.6, v: 20.5, z: H + 4, x: 0.8, y: 0.05, h: 0.1, k: 20 }]);

  // Huta: hala, piec, dwa kominy niewiele wyższe od drzew, taśmociąg od kruszarki.
  grupa([{ m: 31, u: pu - 21, v: pv + 2, x: 13, y: 8, h: 7, k: 6 }, { r: SKLEPIENIE, m: 31, u: pu - 21, v: pv + 2, z: 7, x: 13.4, y: 8.4, h: 3.2, k: 6 }, { m: 31, u: pu - 10, v: pv + 5, x: 5, y: 5, h: 10 }, { m: 31, u: pu - 25, v: pv - 9.5, x: 5, y: 3, h: 3.6, k: 6 }]);
  grupa([kszt(2, 32, pu, pv, 5.4, 5.4, 16)]);
  grupa([{ r: WALEC, m: 37, u: pu - 7, v: pv + 12, x: 1.25, y: 1.25, h: 27 }, { r: WALEC, m: 37, u: pu - 14, v: pv + 13, x: 0.95, y: 0.95, h: 22 }, { r: WALEC, m: 37, u: pu - 3.4, v: pv + 6, z: 8, x: 0.8, y: 0.8, h: 8 }]);
  grupa([tasma([ku - 2, kv + 1, 3.6], [pu + 1.5, pv, 16.6], 1), podpora(4, pv - 5, 9), podpora(-9, pv - 2.4, 12.4), podpora(14, kv + 2.4, 5)]);
  grupa([{ m: 6, u: ku, v: kv, x: 3.6, y: 3, h: 5 }, { m: 6, u: ku + 1, v: kv, z: 5, x: 2.4, y: 2.2, h: 1.7 }, { m: 31, u: ku + 6.4, v: kv + 2, x: 2.4, y: 2, h: 3 }]);
  // Kopalnia: portal sztolni w zboczu, szopa, bale do obudowy.
  grupa([{ m: 9, u: PRZODEK[0] + 1.5, v: PRZODEK[1] - 1, z: -0.3, x: 7.5, y: 4.4, h: 6.6, k: -112 }]); grupa([{ m: 31, u: 46, v: 155, x: 5.5, y: 3.6, h: 4.2, k: -16 }, { m: 31, u: 46, v: 155, z: 4.2, x: 6, y: 4.1, h: 0.35, k: -16 }]);
  grupa([kszt(4, 34, 40, 141, 3.6, 2.4, 2.4, 24)]); grupa([kszt(4, 34, -52, 111, 3.4, 2, 1.9, -12)]);
  // Baraki i kontenery różnego pochodzenia, zbiorniki, siatki maskujące na masztach.
  grupa([{ m: 31, u: -80, v: 116, x: 8, y: 4, h: 3.8, k: 22 }, { r: SKLEPIENIE, m: 31, u: -80, v: 116, z: 3.8, x: 8.3, y: 4.3, h: 1.7, k: 22 }]);
  grupa([{ m: 31, u: 3, v: 151, x: 7, y: 4, h: 4, k: -8 }, { r: SKLEPIENIE, m: 31, u: 3, v: 151, z: 4, x: 7.3, y: 4.3, h: 1.6, k: -8 }]);
  grupa([[-2, 98, 6], [5.5, 99, 10], [2, 98.6, 8, 2.6], [-34, 101, -20], [-29, 97, 60]].map(([u, v, k, z = 0]) => ({ m: 31, u, v, z, x: 3, y: 1.25, h: 2.6, k })));
  grupa([{ r: WALEC, m: 37, u: -50, v: 149, x: 3.2, y: 3.2, h: 9 }, { r: WALEC, m: 37, u: -57, v: 152, x: 2.6, y: 2.6, h: 7 }]);
  const siatka = (u, v, x, y, h, k = 0) => { const c = Math.cos(k * Math.PI / 180), s = Math.sin(k * Math.PI / 180); grupa([kszt(1, 33, u, v, x, y, h, k), ...[[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].map(([a, b]) => ({ r: WALEC, m: 7, u: u + (a * x * c - b * y * s) * 0.86, v: v + (a * x * s + b * y * c) * 0.86, x: 0.1, y: 0.1, h: h * (a ? 0.9 : 0.68) }))]); };
  siatka(1.6, 98.6, 9.5, 5, 6.8, 6); siatka(ku + 1, kv, 9, 6.5, 9.6, 4); siatka(-41, 122, 8, 4.5, 5.6, 6); siatka(52, 138, 7.5, 5.5, 5.4, 30);
  for (const [u, v, r] of [[33, 92, 1.8], [-38, 86, 1.4], [58, 128, 2.6], [30, 146, 1.6], [-16, 84, 1]]) grupa([kszt(3, 36, u, v, r * 1.3, r, r * 1.5, los() * 180, -0.3)]);

  // Światła nisko i pod osłoną: przy piecu, kruszarce, sztolni i barakach.
  lampa(pu, pv - 8, 3, 13, [2.4, 0.85, 0.2], 0); lampa(pu + 1, pv - 1, 18.5, 9, [1.3, 0.4, 0.1], 0); lampa(HALDA.u + 6, HALDA.v - 9, 7, 9, [1.1, 0.28, 0.06], 0);
  for (const [u, v, z, r] of [[ku - 4, kv - 4, 4.6, 8], [58, 151, 5, 9], [44, 149, 3.6, 6], [2, 95, 3.4, 7], [-71, 110, 3.4, 7], [-40, 119, 4, 8], [4, 145, 3.6, 6]]) lampa(u, v, z, r, CIEPLE, 0.7);
  lampa(-8, 17, H + 1.6, 4, [0.5, 0.32, 0.16], 0);

  // Drzewa z liśćmi i świerki: brzeg polany i samotne okazy zostawione między budynkami, żeby kryły je z góry.
  for (const d of [{ u: 44, v: 46, h: 23, r: 7.5 }, { u: 57, v: 74, h: 25, r: 8.5 }, { u: -44, v: 48, h: 24, r: 8 }, { u: -56, v: 74, h: 26, r: 9 }, { u: 11, v: 176, h: 25, r: 8 }, { u: -44, v: 172, h: 24, r: 7 }, { u: 24, v: 98, h: 11, r: 3.6 }, { u: -62, v: 98, h: 25, r: 8.5 },
    { u: 10, v: 166, h: 24, r: 8 }, { u: 32, v: 166, h: 22, r: 7 }, { u: -82, v: 126, h: 25, r: 9 }, { u: 84, v: 138, h: 24, r: 8.5 }]) grupa(drzewo(los, { kepy: 13, lisc: 0.24 + d.v * 0.0009, plasko: 0.72, odKorony: 0.42, ...d }));
  for (const [u, v, h, r] of [[36, 54, 24, 4.2], [-36, 62, 27, 4.6], [-47, 62, 21, 3.8], [66, 92, 28, 4.8], [-60, 86, 29, 5], [-42, 78, 15, 3], [9, 92, 9, 2], [74, 104, 26, 4.6], [-76, 108, 28, 4.8], [33, 134, 15, 2.9], [-9, 152, 27, 4.6], [-32, 158, 30, 5], [20, 156, 28, 4.6], [-96, 132, 27, 4.6], [66, 122, 27, 4.8], [76, 112, 29, 5], [-2, 164, 31, 5], [36, 178, 30, 5], [-86, 142, 29, 5], [96, 150, 28, 5]]) grupa([swierk(los, { u, v, h, r })]);
  return { dane, lampy, swiatla };
}

let plan = null;
export function planHuty() {
  if (!plan) {
    const p = zbudujPlan();
    plan = { klucz: 'lesna-huta', teren: TEREN, materialy: MATERIALY, ...daneSilnika(p), swiatla: p.swiatla, rysuj: rysujHute,
      typ: { mgla: 0.00016, chmury: 0.46, niebo: ['#4682bd', '#c9dbe0'], teren: ['#4a6b2c', '#233f1c', '#6e5539'] } };
  }
  return plan;
}

// ---------- ruch ----------
const los1 = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const LADOWARKA = [...sciany([-2.6, 0.6, -1.2, 1.2, 1, 2.6], [122, 104, 62]), ...sciany([-0.2, 1.3, -1, 1, 1, 3.3], [74, 84, 70]), ...sciany([1.7, 3.5, -1.5, 1.5, 0.5, 1.7], [96, 78, 52]), ...sciany([-2.4, -1, -1.4, 1.4, 0, 1.25], [30, 29, 28]), ...sciany([0.3, 1.7, -1.4, 1.4, 0, 1.25], [30, 29, 28])];
const T_RUDA = trasa([[63, 148, 0], [55, 140, 0], [41, 127, 0], [30, 121, 0], [26, 121, 0]]);
const PIESI = [[[-60, 108], [-32, 106], [-26, 121]], [[-6, 95], [12, 96], [22, 118]], [[44, 148], [57, 150], [61, 158]], [[-20, 104], [6, 104], [6, 142]]].map(trasa);

function rysujHute({ ctx, t, kam, kadr, obraz, slonce, barwa, ciemno, wejscie, spokojnie }) {
  const s = spokojnie ? 0 : t / 1000, { na, widac, model, blask, klab, sl, dzien, jasnosc } = pedzle({ ctx, kam, kadr, obraz, slonce, barwa, ciemno });
  const [pu, pv] = PIEC;
  ctx.save();
  ctx.beginPath(); ctx.rect(kadr.x, kadr.y, kadr.w, kadr.h); ctx.clip(); ctx.globalAlpha = wejscie;

  // Ładowarki wożą urobek ze sztolni do kruszarki.
  for (let i = 0; i < 2; i++) {
    const L = T_RUDA.suma, f = ((i / 2 + s * 2.6 / (2 * L)) % 1) * 2 * L, tam = f < L, [u, v, z, kat] = T_RUDA.w(tam ? f : 2 * L - f), k = tam ? kat : kat + Math.PI, u1 = u + Math.sin(k) * 1.5, v1 = v - Math.cos(k) * 1.5, p = na(u1, v1, z + 1.8);
    if (!widac(p, 5)) continue;
    for (let j = 1; j < 4; j++) { const q = na(u1 - Math.cos(k) * j * 2.6, v1 - Math.sin(k) * j * 2.6, 0.7 + j * 0.3); if (q) klab(q, (1.4 + j) * q[3], jasnosc, 0.20 / j, [188, 164, 132]); }
    const cn = [[-2.7, -1.6], [3.4, -1.6], [3.4, 1.6], [-2.7, 1.6]].map(([x, y]) => na(...przenies([x, y, 0.05], [u1, v1, z], k)));
    if (cn.every(Boolean)) { ctx.fillStyle = `rgba(16,14,11,${(0.30 + 0.25 * sl).toFixed(2)})`; ctx.beginPath(); cn.forEach((q, j) => (j ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.fill(); }
    model(LADOWARKA, [u1, v1, z], k);
    if (ciemno > 0.3) { const q = na(...przenies([1.4, 0, 2.6], [u1, v1, z], k)); if (q) blask(q, Math.max(3, 2.6 * q[3]), [1, 0.85, 0.6], ciemno * 0.7); }
  }
  // Załoga: drobne sylwetki między budynkami.
  PIESI.forEach((tr, i) => {
    const f = ((los1(i) + s * 1.1 / (2 * tr.suma)) % 1) * 2 * tr.suma, [u, v] = tr.w(f < tr.suma ? f : 2 * tr.suma - f), a = na(u, v, 0), b = na(u, v, 1.45), g = na(u, v, 1.68); if (!a || !b || !g || !widac(b, 3)) return;
    const j = 0.16 + 0.75 * dzien * (0.45 + 0.55 * sl); ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1, 0.46 * a[3]); ctx.strokeStyle = `rgb(${[[120, 104, 78], [84, 98, 78], [132, 84, 58], [92, 96, 104]][i].map((x) => Math.round(x * j))})`;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.fillStyle = `rgb(${[196, 160, 130].map((x) => Math.round(x * j))})`; ctx.beginPath(); ctx.arc(g[0], g[1], Math.max(0.6, 0.17 * a[3]), 0, 7); ctx.fill();
  });

  // Dym z kominów: rzadki, rozchodzi się nisko nad koronami.
  for (const [u, v, z, r] of [[pu - 7, pv + 12, 27.4, 1], [pu - 14, pv + 13, 22.4, 0.65]]) for (let i = 15; i >= 0; i--) {
    const f = (i + (s * 0.36) % 1) / 16, p = na(u - 46 * f ** 1.4 + 1.6 * Math.sin(i * 2.3 + s * 0.1), v + 14 * f, z + 13 * f ** 0.65 * r);
    if (p && widac(p, 25)) klab(p, (1.8 + 9.5 * f) * r * p[3], 0.10 + 0.92 * jasnosc, 0.38 * (1 - f) * Math.min(1, f * 7), [196, 194, 192]);
  }
  // Żar nad gardzielą, iskry i opar przy spuście.
  for (let i = 5; i >= 0; i--) { const f = (i + (s * 0.7) % 1) / 6, p = na(pu - 5 * f, pv, 16.6 + 7 * f); if (p && widac(p, 12)) klab(p, (1.4 + 3 * f) * p[3], 0.3 + 0.6 * jasnosc, 0.26 * (1 - f) * Math.min(1, f * 5), [214, 178, 150]); }
  // Poranna i nocna mgła w głębi lasu.
  for (let i = 0; i < 8; i++) {
    const v = 95 + i * 22, f = (los1(i + 5) + s * (0.0016 + 0.0014 * los1(i))) % 1, p = na((f - 0.5) * v * 2.4, v, 2.5 + 4 * los1(i + 30));
    if (p && widac(p, 30)) for (const [dx, r] of [[-0.9, 0.7], [0, 1], [0.95, 0.75]]) klab([p[0] + dx * 15 * p[3], p[1]], 15 * r * p[3], 0.08 + 0.85 * dzien, (0.05 + 0.10 * (1 - sl)) * Math.sin(f * Math.PI), [206, 216, 216]);
  }
  // Ptaki nad polaną, za dnia.
  if (dzien > 0.3) for (let i = 0; i < 6; i++) {
    const a = -s * 0.21 + i * 0.5 + los1(i + 60), r = 26 + 18 * los1(i + 9), p = na(18 + r * Math.cos(a), 150 + r * Math.sin(a), 38 + 9 * los1(i + 20) + 2 * Math.sin(s * 0.7 + i)); if (!widac(p, 0)) continue;
    const k = 0.75 * p[3], m = Math.sin(s * 8 + i * 2) * 0.55; ctx.strokeStyle = `rgba(28,30,32,${(0.7 * dzien).toFixed(2)})`; ctx.lineWidth = Math.max(0.8, 0.16 * p[3]); ctx.beginPath(); ctx.moveTo(p[0] - k, p[1] - k * m); ctx.lineTo(p[0], p[1]); ctx.lineTo(p[0] + k, p[1] - k * m); ctx.stroke();
  }

  ctx.globalCompositeOperation = 'lighter';
  const drga = 0.82 + 0.18 * Math.sin(s * 7) * Math.sin(s * 3.1 + 1), otw = na(pu, pv - 4.5, 2.2), gar = na(pu, pv, 16.4);
  if (widac(otw, 5)) {
    blask(otw, 3.4 * otw[3] * drga, [1, 0.55, 0.16], 0.45 + 0.35 * ciemno); if (ciemno > 0.05) blask(otw, 15 * otw[3], [1, 0.42, 0.10], 0.34 * ciemno * drga);
    for (let i = 0; i < 14; i++) { const f = (los1(i) + s * (0.5 + 0.4 * los1(i + 9))) % 1, p = na(pu + (los1(i + 3) - 0.5) * 5 * f, pv - 4.6 - 2.5 * f * los1(i + 7), 2 + 3.4 * f - 3.6 * f * f); if (p) { ctx.fillStyle = `rgba(255,${Math.round(190 - 90 * f)},70,${(0.9 * (1 - f)).toFixed(2)})`; ctx.fillRect(p[0], p[1], 1.4, 1.4); } }
  }
  if (widac(gar, 7) && ciemno > 0.05) blask(gar, 7 * gar[3], [1, 0.4, 0.1], 0.32 * ciemno * drga);
  if (ciemno > 0.03) for (const q of plan.swiatla) { const p = na(q.u, q.v, q.z); if (widac(p, 3)) blask(p, Math.max(2.2, Math.min(16, 2 * q.r * p[3] + 2)), q.rgb, ciemno * 0.75); }
  ctx.restore();
}
