// Widok „ruiny w dżungli” dla silnika krajobrazu (js/rdzen/krajobraz_gl.js): z okna odremontowanego skrzydła dawnego pałacu
// widać dziedziniec z posągami, zarośnięte mury i bramę, dalej połamane wieże i obeliski ponad koronami drzew, a nad nimi burzę.
// Plan jest niezależny od planety i miejsca: każda lokacja z widokiem `ruiny-dzungla` (WIDOKI_MIEJSC w js/rdzen/scena.js).
//
// Układ planu (m): u w prawo, v w głąb widoku, z w górę; okno stoi w (0, 0).

import { KSZTALT, LAS, WALEC, daneSilnika, drzewo, liczba, nowyPlan, pedzle } from './plan_widoku.js';

const DZIEDZINIEC = { u: 0, v: 84, x: 43, y: 50 };
const TARAS = { v0: 168, v1: 196, h: 11 };                                       // wzniesienie za bramą, na nim główna ruina

// Wzory kształtów (część całkowita parametru w; ułamek: zwężenie ku górze): 0 wieża, 1 mur z arkadą, 2 obelisk, 3 posąg,
// 4 schody, 5 kolumna, 6 kieł (zakrzywiona przypora), 7 brama, 8 rumowisko, 9 odremontowane skrzydło.
const TEREN = `
${LAS}
const vec3 MGLA = vec3(.0012, 15., .8), MGLA_LAMP = vec3(.010, .007, .004);
float naDziedzincu(vec2 q) { return b2(q - vec2(${liczba(DZIEDZINIEC.u)}, ${liczba(DZIEDZINIEC.v)}), vec2(${liczba(DZIEDZINIEC.x)}, ${liczba(DZIEDZINIEC.y)})); }
float rzezba(vec2 q, float h, int o) {
  float r = length(q), d = naDziedzincu(q), w = smoothstep(10., 420., d); h = h * w * .75 + smoothstep(40., 260., d) * 14. * n(q / 95.);
  h += ${liczba(TARAS.h)} * smoothstep(${liczba(TARAS.v0)}, ${liczba(TARAS.v1)}, q.y + 5. * n(q / 19.)) * (1. - smoothstep(60., 170., abs(q.x + 10.))) * (1. - smoothstep(330., 460., q.y));
  h -= 26. * smoothstep(12., 70., abs(q.x) - 95. - .22 * q.y) * smoothstep(420., 120., r);
  if (o > 5) h += .10 * n(q / 1.7) + .30 * n(q / 6.) * step(0., d);
  return h;
}
float las(vec2 q, int o) {
  float d = naDziedzincu(q), gl = min(length((q - vec2(-38., 262.)) / vec2(1.25, 1.)) - 44., length(q - vec2(4., 170.)) - 24.), brzeg = smoothstep(6., 26., d) * smoothstep(30., 60., length(q)) * smoothstep(-6., 24., gl);
  float krz = smoothstep(-13., 9., d + 9. * n(q / 14.)) * step(38., length(q)), h = 0.;
  for (int i = 0; i < 2; i++) {          // zarośla, potem drzewa
    if (i == 1 && brzeg < .02) break; bool z = i == 0;
    float k = korony(z ? q + 300. : q, z ? 4.6 : 17., z ? .8 : 13., z ? 3.2 : 27., z ? .62 : .90, 0., o);
    h = max(h, z ? k * krz : k * brzeg + (1.5 + 10. * smoothstep(-.1, .6, n(q / 260.))) * brzeg * step(.3, brzeg));
  }
  return h;
}
float pnacze(vec3 q, float los) {        // 0 goły kamień, 1 gęste pnącza; spływają pasami od góry
  float u = q.x * .9 + q.y * 1.1; return smoothstep(.02, .30, fbm(vec2(u / 3.1 + los * 70., q.z / 15.), 3) + .22 * n(vec2(u / .9 + los * 31., q.z / 9.)) - .02);
}
float korona(vec2 q, vec2 b, float h, float los, float ile) {   // poszarpany wierzch muru z ciosów
  vec2 c = floor(q / vec2(1.9, 1.9)); float s = .5 + .62 * n(q / max(b.x, b.y) * 1.35 + los * 80.) + .13 * n(c * .63 + los * 40.);
  return floor(h * (1. - ile * clamp(s, 0., 1.)) / 1.05) * 1.05;
}
float ksztalt(vec3 k, vec4 b, vec4 c) {
  float w = floor(c.w + .001), zw = c.w - w, los = c.z, H = b.z, d;
  if (w == 0.) {                         // wieża: zwężona, z pilastrami i wąskimi oknami, w środku pusta
    vec2 a = (b.xy - .9) * mix(1., zw + .001, k.z / H); d = b2(k.xy, a);
    bool bok = abs(k.x) / a.x > abs(k.y) / a.y; float u = bok ? k.y : k.x, A = bok ? a.y : a.x, f = abs(fract(u / A * 1.5 + .5) - .5);
    d += .55 * smoothstep(.20, .30, f) - .45 * smoothstep(.40, .47, abs(fract(k.z / 13.) - .5));
    float ok = max(max(abs(fract(u / A * 1.5) - .5) * A / 1.5 - .55, abs(fract(k.z / 13. + .5) - .5) * 13. - 3.4), -(d + 2.2)); d = max(d, -ok);
    d = max(d, -max(b2(k.xy, a - 2.4), H * .28 - k.z)); d = max(d, (k.z - korona(k.xy, b.xy, H, los, .46)) * .5);
  } else if (w == 1.) {                  // mur: pilastry i ostrołuki
    float P = 11., x = mod(k.x + P * .5, P) - P * .5, y = b.y - .7, wy = 5.6; d = b2(k.xy, vec2(b.x, y));
    d = max(d, -(abs(x) - 2.7 * sqrt(clamp(1. - k.z / wy, 0., 1.)) * (1. - .15 * k.z / wy)) * .8);
    d = min(d, max(b2(vec2(abs(x) - P * .5, k.y), vec2(.85, b.y)), abs(k.x) - b.x)); d = min(d, max(b2(k.xy, vec2(b.x, b.y - .25)), abs(k.z - H * .80) - .45));
    d = max(d, (k.z - korona(k.xy, b.xy, H, los, zw)) * .5);
  } else if (w == 2.) {                  // obelisk na cokole; część utrącona ukośnie
    float z = k.z / H; vec2 a = b.xy * .72 * mix(1., .56, z); a *= clamp((1. - z) / .10, 0., 1.); d = b2(k.xy, a) * .9; d += .22 * smoothstep(.55, .35, max(abs(k.x) / a.x, 0.)) * step(.12, z) * step(z, .82);
    d = min(d, max(b2(k.xy, b.xy), k.z - H * .075)); if (zw > .3) d = max(d, (k.z - H * (.62 + .2 * los) - k.x * 1.1 - .5 * n(k.xy * 1.3)) * .65);
  } else if (w == 3.) {                  // posąg w szacie z kapturem, dłonie na rękojeści miecza
    float z = k.z / H, a = atan(k.y, k.x), r = b.x * mix(.80, .40, smoothstep(.08, .74, z)); r *= 1. + .055 * sin(a * 11. + 2. * n(vec2(a * 2., z * 3.))) * smoothstep(.75, .3, z);
    d = max(length(k.xy * vec2(1., 1.25)) - r, k.z - H * .76); vec3 q = (k - vec3(0., 0., H * .74)) / vec3(b.x * .60, b.x * .42, H * .075); d = min(d, (length(q) - 1.) * b.x * .38);
    q = (k - vec3(0., -b.x * .04, H * .875)) / vec3(b.x * .25, b.x * .29, H * .105); float gl = (length(q) - 1.) * b.x * .23; vec3 tw = (k - vec3(0., -b.x * .30, H * .862)) / vec3(b.x * .15, b.x * .16, H * .062); gl = max(gl, -(length(tw) - 1.) * b.x * .13);
    if (zw < .3) d = min(d, gl); else d = max(d, k.z - H * (.72 + .05 * n(k.xy * 1.1 + los * 9.)));
    vec3 s = vec3(abs(k.x), k.y, k.z); vec2 rm = vec2(length(s.xy - vec2(b.x * .50 - (H * .74 - k.z) * .10, -b.x * .26)), k.z - H * .60); d = min(d, max(rm.x - b.x * .15, abs(rm.y) - H * .13));
    d = min(d, max(b2(k.xy - vec2(0., -b.x * .56), vec2(b.x * .055, .10)), abs(k.z - H * .30) - H * .24)); d = min(d, max(b2(k.xy, b.xy * .97), k.z - H * .07)); d *= .8;
  } else if (w == 4.) {                  // schody w głąb (rosną z y)
    float st = .62, y = k.y + b.y, wys = min(ceil(y / (2. * b.y) * H / st) * st, H) - .5 * smoothstep(.1, .6, n(k.xy / 3.3 + los * 60.)); d = max(b2(k.xy, b.xy), (k.z - wys) * .7);
    d = min(d, max(abs(abs(k.x) - b.x + 1.1) - 1.1, k.z - (y / (2. * b.y) * H + 1.3)) * .7);
  } else if (w == 5.) {                  // kolumna
    float a = atan(k.y, k.x), r = b.x * .74 * (1. - .10 * k.z / H); d = length(k.xy) - r + .07 * b.x * abs(sin(a * 7.)); float g = min(k.z, zw > .3 ? 99. : H - k.z); d = min(d, max(b2(k.xy, b.xy * .98), g - b.x * .55));
    if (zw > .3) d = max(d, (k.z - H * .93 + k.x * .8 + .5 * n(k.xy * 2.)) * .7);
  } else if (w == 6.) {                  // kieł: wygięta, ostra przypora
    float z = k.z / H; vec2 a = vec2(b.x * .30, b.y) * (1. - .96 * z * z); d = b2(k.xy - vec2(b.x * (.62 - 1.28 * z * z), 0.), a) * .72; d += .10 * smoothstep(.40, .47, abs(fract(k.z / 5.) - .5)); if (zw > .3) d = max(d, (k.z - H * .66 - 1.2 * n(k.xy + los * 9.) - k.x * .5) * .7);
  } else if (w == 7.) {                  // brama: dwa pylony i nadproże z ostrym łukiem, prawa strona osypana
    vec2 a = vec2(b.x, b.y - .6) * mix(1., .80, k.z / H); d = b2(k.xy, a); float f = abs(abs(k.x) - b.x * .64); d += .7 * smoothstep(b.x * .20, b.x * .16, f) * step(3., k.z) * step(k.z, H * .74);
    d = max(d, -(abs(k.x) - b.x * .36 * sqrt(clamp(1. - k.z / (H * .72), 0., 1.))) * .85); d = min(d, max(b2(k.xy, a + .6), abs(k.z - H * .80) - .8));
    d = max(d, (k.z - korona(k.xy, vec2(b.x * .5), H * (1. - .50 * smoothstep(.10, .55, k.x / b.x)), los, .20)) * .5);
  } else if (w == 8.) {                  // rumowisko: ciosy na kopcu
    vec2 i = floor(k.xy / 1.7), f = k.xy / 1.7 - i - .5; vec4 r = T(i + los * 190.); float kop = H * max(0., 1. - dot(k.xy / b.xy, k.xy / b.xy)); d = (k.z - kop * (.45 + .55 * r.x) * step(max(abs(f.x + f.y * .3 * (r.y - .5)), abs(f.y)), .45) - kop * .35) * .42;
  } else {                               // skrzydło po remoncie: równe krawędzie, gzyms, wysokie okna
    vec2 a = b.xy - .5 - .06 * k.z; d = b2(k.xy, a); bool bok = abs(k.x) - a.x > abs(k.y) - a.y; float u = bok ? k.y : k.x, x = mod(u + 2., 4.) - 2.;
    d += .30 * step(abs(x), .85) * step(3., k.z) * step(k.z, H - 3.4); d = min(d, max(b2(k.xy, b.xy - .06 * H), abs(k.z - H + .7) - .7)); d = max(d, k.z - H);
  }
  if (w < 9.) { float g = d < .8 ? pnacze(k, los) : 0.; d -= g * (.10 + .20 * n3(k * 2.3) + .08 * n3(k * 6.1)); d += d < .5 ? .06 * smoothstep(.40, .47, abs(fract(k.z / 1.05) - .5)) + .05 * n3(k * 1.7) : 0.; }
  return d;
}
vec3 barwaGruntu(vec2 q, float z, inout vec3 N, vec3 a, float drob, float t, bool drzewo, inout vec3 em, float lam) {
  float d = naDziedzincu(q); lisc = 0.;
  if (drzewo) {                          // korony: jaśniejsze czuby, ciemne prześwity, pojedyncze kwitnące drzewa
    vec3 p3 = vec3(q, z) / max(.55, .0022 * t); float k = n3(p3) * .6 + n3(p3 / 3.1) * .5, pl = n(q / 37.) * .5 + .5; lisc = .35; vec4 r = T(floor(q / 15.)); N = normalize(N + .75 * vec3(k, n3(p3 + 19.), .3 + n3(p3 + 43.)));
    return mix(t1, t0, clamp(.35 + .5 * pl + .4 * k, 0., 1.)) * (.25 + .75 * smoothstep(-.6, .7, k) + .25 * N.z) * mix(vec3(1.), vec3(1.35, 1.08, .55), r.x * r.x * .5);
  }
  vec3 ziem = mix(t2 * .55, t1 * .9, smoothstep(-.25, .45, fbm(q / 7., 4))) * (.75 + .5 * drob);
  float plac = smoothstep(4., -5., d + 7. * n(q / 13.) + 2.5 * n(q / 3.1)), pl2 = smoothstep(-.05, .35, fbm(q / 9. + 7., 4) + .1);
  vec4 r = T(floor(q / .55)); vec3 zwir = vec3(.27, .28, .28) * (.70 + .5 * r.x * smoothstep(150., 40., t) + .2 * drob);              // biały żwir dziedzińca
  vec2 f = abs(fract(q / vec2(2.4, 1.6)) - .5); float os = smoothstep(7.2, 6.2, abs(q.x) + .8 * n(q / 2.));                            // brukowana oś od okna do bramy
  zwir = mix(zwir, vec3(.105, .105, .115) * (.8 + .5 * T(floor(q / vec2(2.4, 1.6))).x) * (1. - .55 * smoothstep(.44, .49, max(f.x, f.y))), os);
  a = mix(ziem, mix(zwir, ziem * 1.15, pl2 * (.8 - .25 * os)), plac);
  float por = smoothstep(.34, .52, fbm(q / 5.5 + 40., 4)) * plac * (1. - os); a = mix(a, vec3(.17, .09, .24), por * .7);              // fioletowe porosty, po zmroku lekko świecą
  em += vec3(.16, .045, .30) * por * (.05 + .95 * lam) * .24;
  return a;
}
`;

const MATERIALY = `
void materialPlanu(float m, vec3 q, inout vec3 Nn, vec3 e, vec3 p, vec4 A, vec4 B, vec4 C, float lam, float t, float drob, float zaciek, inout vec3 a, inout vec3 em, inout float polysk) {
  float los = C.z, w = floor(C.w + .001), u = abs(Nn.x) > .6 ? q.y : q.x, rz = floor(q.z / 1.05); vec2 c = vec2(u / 2.3 + .5 * mod(rz, 2.), q.z / 1.05), f = abs(fract(c) - .5); vec4 r = T(floor(c) + floor(los * 90.));
  if (m == 25.) {                        // kamień po remoncie: czyste płyty, światło w oknach
    a = vec3(.125, .12, .13) * (.88 + .22 * r.x + .14 * zaciek) * (1. - .28 * smoothstep(.46, .49, max(f.x, f.y))); float x = mod(u + 2., 4.) - 2.;
    if (abs(Nn.z) < .5 && abs(x) < .72 && q.z > 3.6 && q.z < B.z - 4. && fract(q.z / 4.4) > .10) { a = vec3(.03); em = vec3(1., .62, .30) * (.10 + .62 * lam) * (.12 + .68 * step(.42, T(vec2(floor((u + 2.) / 4.) + 9., los * 99.)).x)) * (.7 + .3 * fract(q.z / 4.4)); polysk = .6; }
    return;
  }
  a = mix(vec3(.082, .080, .088), vec3(.128, .116, .108), r.x) * (.80 + .45 * zaciek + .25 * drob); if (m == 24.) a = a * vec3(.82, .80, .88);        // ciemny kamień, posągi z bazaltu
  if (w != 3. && w != 8.) a *= 1. - .45 * smoothstep(.43, .49, max(f.x, f.y)) * smoothstep(420., 120., t);
  a *= 1. - .35 * smoothstep(.1, .6, n(vec2(u / 1.3 + los * 60., q.z / 11.)));                                                                        // zacieki od deszczu
  float g = pnacze(q, los), mech = smoothstep(.25, .75, Nn.z + .35 * drob), k = n3(p * 2.6) * .6 + n3(p * 6.5) * .4;
  a = mix(a, mix(t1, t0, .5 + .4 * drob) * .85, max(mech * .85, .30 * smoothstep(6., 0., q.z)));
  if (g > .25) { float s = smoothstep(.25, .6, g + .5 * k); a = mix(a, mix(t1, t0, clamp(.5 + .7 * k, 0., 1.)) * (.55 + .7 * smoothstep(-.4, .5, k)), s); lisc = .3 * s; Nn = normalize(Nn + s * .7 * vec3(k, n3(p * 2.6 + 9.), n3(p * 2.6 + 31.))); }
}
`;

function zbudujPlan() {
  const { dane, lampy, swiatla, los, grupa, lampa } = nowyPlan(4211), znicze = [];
  const kszt = (w, u, v, x, y, h, k = 0, z = -0.4, m = 20, p = 0) => ({ r: KSZTALT, m, u, v, z, x, y, h, k, w, p });
  // Skrzydło po remoncie: z lewej strony okna, światła w oknach, przed nim znicze na dziedzińcu.
  grupa([kszt(9, -45, 47, 9, 17, 17, 0, -0.4, 25), kszt(9, -49, 47, 6, 9, 24, 0, -0.4, 25)]);
  for (const [u, v] of [[-31, 40], [-31, 56]]) lampa(u, v, 6, 12, [1.3, 0.75, 0.35], 0);
  for (const [u, v] of [[-10, 52], [10, 52], [-10, 92], [10, 92]]) {
    grupa([{ r: WALEC, m: 24, u, v, x: 0.55, y: 0.55, h: 2 }, { r: WALEC, m: 24, u, v, z: 2, x: 1.1, y: 1.1, h: 0.5 }]);
    lampa(u, v, 3.4, 9, [1.7, 0.8, 0.28], 0); znicze.push([u, v, 2.6]);
  }
  for (const u of [-23, 23]) lampa(u * 0.93, 105, 4, 11, [1.1, 0.62, 0.32], 0);
  lampa(0, 146, 7, 14, [0.55, 0.5, 0.75], 0);
  // Posągi: dwa wielkie przy bramie, cztery mniejsze wzdłuż osi (jeden bez głowy, jeden zwalony).
  grupa([kszt(3, -23, 113, 5.4, 5.4, 21, 0, -0.4, 24)]); grupa([kszt(3.5, 23, 113, 5.4, 5.4, 21, 0, -0.4, 24)]);
  grupa([kszt(3, -22, 70, 2.4, 2.4, 8.5, 0, -0.3, 24)]); grupa([kszt(3, 22, 68, 2.4, 2.4, 8.5, 0, -0.3, 24)]);
  grupa([kszt(3.5, -22, 90, 2.4, 2.4, 8.5, 0, -0.3, 24)]); grupa([kszt(3, 27, 88, 2.4, 2.4, 8.5, 30, 1.2, 24, 82)]);
  // Mury dziedzińca, brama, schody na taras.
  grupa([kszt(1.62, -46, 96, 38, 2, 12.5, 90)]); grupa([kszt(1.80, 46, 74, 46, 2, 12, 90)]);
  grupa([kszt(1.70, -33, 137, 14, 2, 13, 4)]); grupa([kszt(1.85, 34, 138, 14, 2, 11, -5)]);
  grupa([kszt(7, 0, 139, 18, 4.6, 31)]); grupa([kszt(4, 0, 170, 15, 15, 11.5, 0, -0.2)]);
  grupa([kszt(8, 17, 128, 9, 7, 4.2)]); grupa([kszt(8, 39, 104, 6, 9, 3.4)]); grupa([kszt(8, -37, 122, 6, 6, 3)]); grupa([kszt(8, 33, 56, 5, 6, 2.4)]);
  // Kolumnada przy osi: stojące, utrącone i zwalone bębny.
  for (const [u, v, h, w] of [[-13, 62, 9, 5.5], [13, 62, 12, 5], [-13, 80, 12, 5], [13, 80, 5, 5.5], [-13, 104, 7, 5.5], [13, 104, 12, 5]]) grupa([kszt(w, u, v, 1.35, 1.35, h)]);
  grupa([kszt(5.5, 16, 76, 1.3, 1.3, 9, 62, 1.2, 20, 89)]); grupa([kszt(5.5, -17, 98, 1.3, 1.3, 7, 140, 1.2, 20, 88)]);
  // Główna ruina na tarasie: złamana wieża między kłami, niższe skrzydła.
  const T = 10.4;
  grupa([kszt(0.62, -34, 262, 25, 21, 92, 8, T), kszt(6, 2, 256, 13, 3, 66, 0, T), kszt(6, -70, 258, 13, 3, 74, 180, T), kszt(6.5, -20, 236, 11, 2.6, 58, 84, T)]);
  grupa([kszt(0.86, -86, 270, 22, 16, 34, 12, T), kszt(1.70, 26, 250, 26, 2.4, 19, -6, T)]); grupa([kszt(8, -24, 226, 17, 11, 7, 0, T)]);
  // Dalsze wieże i obeliski wystające z dżungli.
  grupa([kszt(0.55, 128, 330, 21, 21, 104, 24, -6)]); grupa([kszt(6, 162, 322, 16, 3.6, 78, 14, -8)]);
  grupa([kszt(2, 66, 214, 4.6, 4.6, 48, 12, -2)]); grupa([kszt(2.5, 96, 178, 5, 5, 50, -14, -5)]); grupa([kszt(2, -92, 176, 4.6, 4.6, 42, 20, -4, 20, 6)]);
  grupa([kszt(0.60, -232, 420, 24, 24, 96, -20, -10)]); grupa([kszt(6, -196, 424, 16, 4, 82, 190, -10)]);
  grupa([kszt(0.48, 40, 640, 34, 34, 168, 14, 0), kszt(6, 92, 632, 24, 6, 128, 10, 0), kszt(6, -10, 634, 24, 6, 140, 172, 0)]);
  grupa([kszt(0.52, 330, 720, 34, 34, 150, -30, -4)]); grupa([kszt(0.5, -420, 860, 40, 40, 190, 12, -4)]); grupa([kszt(2, 214, 520, 8, 8, 92, 40, -6)]);
  // Drzewa z liśćmi: ramują okno i wrastają w mury.
  for (const d of [
    { u: 50, v: 47, h: 31, r: 12, kepy: 12, lisc: 0.3 }, { u: 60, v: 66, h: 27, r: 11, kepy: 10, lisc: 0.34 }, { u: 58, v: 96, h: 33, r: 12, kepy: 12 }, { u: 54, v: 124, h: 27, r: 10 },
    { u: -58, v: 82, h: 34, r: 13, kepy: 14, lisc: 0.34 }, { u: -60, v: 112, h: 28, r: 12, kepy: 10 }, { u: -52, v: 138, h: 31, r: 11, kepy: 10 }, { u: 38, v: 124, h: 15, r: 6, kepy: 5 },
    { u: -36, v: 84, h: 12, r: 5, kepy: 5, lisc: 0.35 }, { u: 26, v: 152, h: 25, r: 9, kepy: 10 }, { u: -24, v: 156, h: 29, r: 11, kepy: 12 }, { u: 46, v: 166, h: 33, r: 13, kepy: 12 }, { u: -50, v: 174, h: 30, r: 13, kepy: 12 },
    { u: 12, v: 218, h: 24, r: 10, z: 9 }, { u: -62, v: 232, h: 27, r: 12, z: 9, kepy: 10 }, { u: -8, v: 284, h: 30, r: 13, z: 9, kepy: 10 }, { u: -39, v: 258, h: 14, r: 7, z: 62, kepy: 5, odKorony: 0.4 },
    { u: 84, v: 206, h: 40, r: 17, z: -6, kepy: 14, lisc: 0.8 }, { u: -116, v: 214, h: 42, r: 18, z: -8, kepy: 14, lisc: 0.8 }, { u: 146, v: 262, h: 44, r: 19, z: -12, kepy: 14, lisc: 0.9 },
  ]) grupa(drzewo(los, { plasko: 0.5, kepy: 9, lisc: 0.45, ...d }));
  return { dane, lampy, swiatla, znicze };
}

let plan = null;
export function planRuin() {
  if (!plan) {
    const p = zbudujPlan();
    plan = { klucz: 'ruiny-dzungla', teren: TEREN, materialy: MATERIALY, ...daneSilnika(p), swiatla: p.swiatla, znicze: p.znicze, rysuj: rysujRuiny,
      typ: { mgla: 0.00030, chmury: 0.97, slonce: 0.62, niebo: ['#28323e', '#8b9793'], teren: ['#42662a', '#1a3318', '#54452f'] } };
  }
  return plan;
}

// ---------- ruch ----------
const los1 = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// Błyskawica: łamana od chmur ku horyzontowi, z odgałęzieniami; [[x, y], …] w ułamkach wysokości nieba.
function piorun(ziarno) {
  const galaz = (x, y, dl, kier, nr) => { const w = [[x, y]]; for (let i = 1; i <= 26; i++) { x += (los1(ziarno + nr * 50 + i) - 0.5 + kier) * dl * 0.062; y += dl / 26; w.push([x, y]); } return w; };
  const pien = galaz(0, 0, 1, 0, 0), w = [{ p: pien, g: 1 }];
  for (let i = 1; i <= 3; i++) { const o = pien[3 + Math.floor(los1(ziarno + i * 7) * 16)]; w.push({ p: galaz(o[0], o[1], 0.22 + 0.25 * los1(ziarno + i), los1(ziarno + i * 3) < 0.5 ? -0.45 : 0.45, i), g: 0.45 }); }
  return w;
}

function rysujRuiny({ ctx, t, kam, kadr, obraz, slonce, barwa, ciemno, wejscie, spokojnie }) {
  const s = spokojnie ? 0 : t / 1000, { na, widac, blask, klab, dzien, jasnosc } = pedzle({ ctx, kam, kadr, obraz, slonce, barwa, ciemno });
  ctx.save();
  ctx.beginPath(); ctx.rect(kadr.x, kadr.y, kadr.w, kadr.h); ctx.clip(); ctx.globalAlpha = wejscie;

  // Pasma mgły płynące między ruinami.
  for (let i = 0; i < 12; i++) {
    const v = 120 + i * 47, L = v * 2.6, f = (los1(i + 3) + s * (0.0022 + 0.0016 * los1(i))) % 1, p = na((f - 0.5) * L, v, (v < 170 ? 3 : 12) + 7 * los1(i + 40));
    if (p && widac(p, 45)) for (const [dx, r] of [[-0.9, 0.7], [0, 1], [0.95, 0.75]]) klab([p[0] + dx * 26 * p[3], p[1]], 26 * r * p[3], 0.10 + 0.78 * dzien, 0.12 * Math.sin(f * Math.PI), [188, 202, 200]);
  }

  // Burza: co kilkanaście sekund błysk za chmurami, czasem z piorunem. Bez niej w trybie ograniczonego ruchu.
  if (!spokojnie) for (let k = 0; k < 2; k++) {
    const okres = k ? 23 : 14.5, nr = Math.floor(s / okres), f = (s / okres - nr) * okres - los1(nr * 3 + k) * (okres - 2), zi = nr * 17 + k * 401;
    if (f < 0 || f > 0.9) continue;
    const sila = (f < 0.09 ? f / 0.09 : f < 0.24 ? 1 - (f - 0.09) * 3 : 0.55 * (1 - (f - 0.24) / 0.66)) * (0.45 + 0.55 * ciemno), hy = kadr.y + kadr.h * (kam.pasNieba ?? 0.5), x0 = kadr.x + kadr.w * (0.08 + 0.84 * los1(zi)), nieb = hy - kadr.y;
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x0, kadr.y + nieb * 0.25, 0, x0, kadr.y + nieb * 0.25, kadr.w * 0.5);
    g.addColorStop(0, `rgba(150,165,225,${(0.42 * sila).toFixed(3)})`); g.addColorStop(0.35, `rgba(95,110,175,${(0.18 * sila).toFixed(3)})`); g.addColorStop(1, 'rgba(60,70,120,0)');
    ctx.fillStyle = g; ctx.fillRect(kadr.x, kadr.y, kadr.w, kadr.h);
    if (los1(zi + 5) < 0.75) for (const { p, g: gr } of piorun(zi)) for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1], p[i]].map(([x, y]) => [x0 + x * nieb, kadr.y + nieb * (0.06 + 0.96 * y)]);
      if (obraz.glebia(b[0] - kadr.x, b[1] - kadr.y) !== Infinity) break;       // za ruiną, drzewem albo wzgórzem
      for (const [grub, alfa] of [[6, 0.10], [2, 0.32], [0.9, 1]]) { ctx.strokeStyle = `rgba(205,215,255,${(alfa * gr * Math.min(1, sila * 1.5)).toFixed(3)})`; ctx.lineWidth = grub * (gr < 1 ? 0.7 : 1); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // Stado skrzydlatych stworzeń krąży nad główną wieżą.
  for (let i = 0; i < 9; i++) {
    const a = s * 0.16 + i * 0.31 + los1(i), r = 46 + 26 * los1(i + 9), p = na(-34 + r * Math.cos(a), 262 + r * Math.sin(a), 92 + 20 * los1(i + 20) + 5 * Math.sin(s * 0.5 + i));
    if (!widac(p, 0)) continue;
    const k = 2.1 * p[3], m = Math.sin(s * 5 + i * 2) * 0.5; ctx.strokeStyle = `rgba(18,20,24,${(0.35 + 0.4 * dzien).toFixed(2)})`; ctx.lineWidth = Math.max(0.8, 0.35 * p[3]);
    ctx.beginPath(); ctx.moveTo(p[0] - k, p[1] - k * m); ctx.lineTo(p[0], p[1]); ctx.lineTo(p[0] + k, p[1] - k * m); ctx.stroke();
  }

  // Znicze na dziedzińcu: płomień zawsze, poświata po zmroku.
  ctx.globalCompositeOperation = 'lighter';
  plan.znicze.forEach(([u, v, z], i) => {
    const p = na(u, v, z + 0.5); if (!widac(p, 4)) return;
    const m = 0.8 + 0.2 * Math.sin(s * 9 + i * 2) * Math.sin(s * 5.3 + i);
    blask([p[0], p[1] - 0.4 * p[3] * m], Math.max(2.5, 1.5 * p[3] * m), [1, 0.62, 0.22], 0.75); if (ciemno > 0.05) blask(p, 7 * p[3], [1, 0.5, 0.18], 0.32 * ciemno * m);
  });
  ctx.restore();
}
