// Krajobraz planety za oknem liczony na karcie graficznej (WebGL 2), bez obrazów: teren, morze, las, lawa, miasto, niebo
// i chmury. Kamera stoi na linii widoku okna (ten sam rzut co kamera() w js/rdzen/niebo_ziemi.js), a światło i cienie idą
// z prawdziwego położenia słońca, więc świt, południe, zmierzch, noc i zaćmienie wychodzą same.
//
// Praca jest rozłożona: kształt terenu (odległość i nachylenie każdego piksela) liczy się raz na miejsce i rozmiar okna,
// światło dopiero, gdy słońce się przesunie — jedno i drugie paskami, po jednym na klatkę. Bez WebGL 2 utworzKrajobraz()
// zwraca null i scena rysuje uproszczony krajobraz.

// Typ planety: numer w shaderze, wysokość okna nad terenem (m), zamglenie (1/m), zachmurzenie (0–1), barwy: zenit, horyzont,
// trzy barwy terenu.
const TYPY = {
  pustynna: { nr: 0, oko: 62, mgla: 0.00006, chmury: 0.22, niebo: ['#4f86bd', '#e6cfa6'], teren: ['#d9a566', '#b9763f', '#8d5130'] },
  lodowa: { nr: 1, oko: 70, mgla: 0.00004, chmury: 0.45, niebo: ['#4f86c6', '#cfe2f2'], teren: ['#eef4fa', '#b9cfe2', '#5b626c'] },
  oceaniczna: { nr: 2, oko: 38, mgla: 0.00005, chmury: 0.45, niebo: ['#2f74c0', '#bfdcf2'], teren: ['#4f7a3c', '#1b5f86', '#8a7f6c'] },
  lesna: { nr: 3, oko: 78, mgla: 0.00009, chmury: 0.42, niebo: ['#4a8cc8', '#cfe3e6'], teren: ['#3f6b2c', '#28491f', '#6b5a3d'] },
  wulkaniczna: { nr: 4, oko: 75, mgla: 0.00010, chmury: 0.62, niebo: ['#3d302e', '#8a5a48'], teren: ['#4a4341', '#262122', '#5e4a41'] },
  gazowa: { nr: 5, oko: 520, mgla: 0.00004, chmury: 0.30, niebo: ['#b9794a', '#f3d3a4'], teren: ['#fbe3bd', '#e0a86f', '#b97a4c'] },
  miasto: { nr: 6, oko: 240, szczyt: 760, mgla: 0.00011, chmury: 0.38, niebo: ['#5277a3', '#d3c3aa'], teren: ['#7d828a', '#565c66', '#a09a90'] },
  // Księżyc-miasto (Nar Shaddaa): wieże i kaniony ulic bez dna, smog, neony. szczyt: najwyższe dachy (m).
  pionowe_miasto: { nr: 9, oko: 560, szczyt: 1300, mgla: 0.000062, chmury: 0.34, niebo: ['#5d6b8e', '#d2ac84'], teren: ['#74767c', '#3b3f49', '#927a62'] },
  bagienna: { nr: 7, oko: 30, mgla: 0.00045, chmury: 0.72, niebo: ['#74866c', '#c3caa6'], teren: ['#4d5a30', '#2f3a20', '#5a4a34'] },
  skalista: { nr: 8, oko: 80, mgla: 0.00005, chmury: 0.25, niebo: ['#5d8fbb', '#dfdccf'], teren: ['#b5906d', '#8d674c', '#604a3f'] },
};
export const maKrajobraz = (typ) => Object.hasOwn(TYPY, typ);

const PIKSELE_MAKS = 2.0e6;            // największy obraz terenu
const PASEK_TERENU = 60000, PASEK_SWIATLA = 260000;   // piksele liczone w jednej klatce
const KROK_SLONCA = 0.0045;            // zmiana kierunku słońca (rad), po której światło liczy się od nowa

const WIERZCHOLKI = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }`;

// Wspólne: szum z tablicy 256 × 256 (texel trzyma cztery rogi oczka), kierunek piksela i kolor nieba.
const WSPOLNE = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D szumT;
uniform vec2 rozmiar, cel, przesun;   // piksele obrazu; punkt linii widoku; miejsce na planecie
uniform float M, az, oko, szczyt, mgla, czas, zac, chmur, ziarno;
uniform vec3 zenit, horyz, t0, t1, t2;
uniform vec3 S, Sk, S2, S2k, K, Kk;   // słońce, drugie słońce, księżyc: kierunek i barwa
vec4 T(vec2 i) { return texelFetch(szumT, ivec2(i) & 255, 0); }
float n(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6. - 15.) + 10.); vec4 t = T(i); return mix(mix(t.x, t.y, f.x), mix(t.z, t.w, f.x), f.y) * 2. - 1.; }
float n2(vec2 p) { return n(p) * .5 + n(p * 2.7) * .5; }
const mat2 OBR = mat2(.8, .6, -.6, .8);
float fbm(vec2 p, int o) { float a = .5, s = 0.; for (int i = 0; i < o; i++) { s += a * n(p); p = OBR * p * 2.03 + 17.3; a *= .5; } return s; }
vec3 kierunek(vec2 px) {
  vec2 q = vec2(px.x - cel.x, px.y - cel.y) / M; float r = dot(q, q), f = (4. - r) / (4. + r); q *= 4. / (4. + r);
  vec2 przod = vec2(sin(az), cos(az)), prawo = vec2(cos(az), -sin(az));
  return vec3(przod * f + prawo * q.x, q.y);
}
float dzien() { return smoothstep(-.14, .16, S.z); }
vec3 barwaNieba(vec3 d) {
  float z = max(d.z, 0.), dz = dzien(), sil = 1. - zac;
  vec3 k = mix(horyz, zenit, pow(z, .36)) * dz * dz;
  float g = dot(normalize(d.xy + 1e-5), normalize(S.xy + 1e-5)) * .5 + .5;
  float nisko = (1. - smoothstep(.02, .38, S.z)) * smoothstep(-.2, -.02, S.z);
  vec3 luna = mix(vec3(1., .30, .10), vec3(1., .62, .30), smoothstep(-.05, .2, S.z)) * mix(vec3(1.), Sk / max(max(Sk.r, Sk.g), max(Sk.b, .001)), .5);
  k = mix(k, luna * .62 * (.25 + .75 * smoothstep(-.16, .1, S.z)), nisko * exp(-z * 5.5) * (.18 + .82 * g * g * g));
  k = mix(k, vec3(.30, .16, .26) * (.2 + .5 * dz), nisko * exp(-abs(z - .3) * 7.) * .35 * g);
  float c = max(dot(d, S), 0.);
  k += Sk * (.05 * pow(c, 6.) + .10 * pow(c, 60.)) * smoothstep(-.1, .03, S.z);
  k += S2k * (.04 * pow(max(dot(d, S2), 0.), 8.)) * smoothstep(-.1, .03, S2.z);
  k *= sil;
#if MIEJSKI
  k += (TYP == 9 ? vec3(.052, .029, .024) : vec3(.10, .055, .025)) * exp(-z * 6.) * (1. - dz * sil);
#endif
#if TYP == 4
  k += vec3(.11, .022, .006) * exp(-z * 4.) * (1. - .6 * dz);
#endif
  return k + vec3(.0013, .0020, .0046) + Kk * vec3(.012, .017, .030);
}
vec3 naEkran(vec3 c) { return pow(1. - exp(-c * 1.55), vec3(1. / 2.2)); }
float ziarnko(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))) - .5; }
`;

// Kształt terenu: wysokość (m) nad poziomem 0 w punkcie p (m od okna, układ wschód–północ).
const TEREN = `
float R(vec2 p) { return length(p); }
float gory(vec2 p, int o) {              // grzbiety z erozją: strome zbocza dostają mniej drobnych fałd
  float a = 0., b = .5; vec2 d = vec2(0.);
  for (int i = 0; i < o; i++) {
    vec2 k = floor(p), f = p - k, u = f * f * f * (f * (f * 6. - 15.) + 10.), du = 30. * f * f * (f * (f - 2.) + 1.);
    vec4 t = T(k); float q = t.x - t.y - t.z + t.w;
    d += du * vec2(t.y - t.x + q * u.y, t.z - t.x + q * u.x);
    a += b * mix(mix(t.x, t.y, u.x), mix(t.z, t.w, u.x), u.y) / (1. + dot(d, d)); b *= .5; p = OBR * p * 2.;
  }
  return a;
}
float wydma(vec2 p, float L, float s) {  // łagodny stok od wiatru, stromy osypisko po drugiej stronie
  float f = fract(p.x / L + 1.5 * n(p / (L * 3.4) + s) + .3 * n(p / (L * 1.1) + s)), v = f < .74 ? f / .74 : (1. - f) / .26;
  return v * v * (3. - 2. * v) * (.35 + .65 * smoothstep(-.6, .5, n(p / (L * 2.3) + s + 9.)));
}
float drzewa(vec2 p, float ciasno) {     // korony: dwie przesunięte siatki, w każdym oczku jedno drzewo
  float m = 0.;
  for (int k = 0; k < 2; k++) {
    vec2 q = (k == 0 ? p : OBR * p + 57.) / 13., i = floor(q); vec4 r = T(i + float(k) * 91.);
    if (r.x > ciasno) continue;
    float d = length(q - i - .5 - (r.yz - .5) * .34) * 13. / (4.2 + 3.2 * r.w), H = 5. + 17. * r.y * r.w + 5. * r.z; d *= 1. + .13 * n(p / 2.1 + r.x * 40.) + .05 * n(p / .7);
    m = max(m, d < 1. ? H * mix(sqrt(1. - d * d) * .8 + .2 * (1. - d), 1. - d, step(.45, fract(ziarno * 7.3 + r.w * .25)) * .85) : 0.);
  }
  return m;
}
float koryto(vec2 p0) {                  // odległość od nurtu lawy (0 środek); tuż pod oknem go nie ma
  vec2 p = p0 + przesun; return abs(n(p / 620. + .45 * n(p / 190.))) + .02 * n(p / 23.) + .3 * (1. - smoothstep(60., 200., R(p0)));
}
#if PLAN
uniform float planAz;
vec2 doPlanu(vec2 p) { float s = sin(planAz), c = cos(planAz); return vec2(p.x * c - p.y * s, p.x * s + p.y * c); }
vec2 zPlanu(vec2 q) { float s = sin(planAz), c = cos(planAz); return q.x * vec2(c, -s) + q.y * vec2(s, c); }
/*PLAN*/
#endif
float teren(vec2 p0, int o) {
  float r = R(p0); vec2 p = p0 + przesun; float h = 0.;
#if TYP == 0
  h = 36. * wydma(p, 430., 0.) + 7. * wydma(OBR * p, 105., 5.) + 70. * fbm(p / 2600., 3) + (o > 5 ? .25 * wydma(p, 7., 3.) : 0.);
  float st = fbm(p / 5200. + 31., o + 1);
  h += smoothstep(3200., 6500., r) * (smoothstep(.10, .15, st) * 170. + smoothstep(.17, .21, st) * 150.);
  h *= smoothstep(-150., 700., r);
#elif TYP == 1
  h = 9. * wydma(p, 240., 2.) + 30. * fbm(p / 1500., 3) + (o > 5 ? .5 * fbm(p / 9., 2) : 0.);
  h += smoothstep(2200., 11000., r) * 3300. * pow(gory(p / 5200. + 3., o + 3), 1.5);
#elif TYP == 2
  float w = fbm(p / 4200. + 7., o + 1) + .10 * smoothstep(3000., 15000., r);
  h = -30. + smoothstep(1300., 3500., r) * 900. * max(0., w - .13) * (.55 + .9 * gory(p / 900., o));
#elif TYP == 3
  h = 420. * smoothstep(150., 3200., r) * (fbm(p / 3000., 4) + .28) + 24. * fbm(p / 420., 3);
  h += smoothstep(7000., 16000., r) * 1500. * pow(gory(p / 5200. + 8., o + 1), 1.4);
#elif TYP == 4
  float lag = 60. * fbm(p / 2300., 2) * smoothstep(300., 2000., r);       // łagodna podstawa: po niej płynie lawa
  h = 150. * smoothstep(200., 4000., r) * (gory(p / 900., o + 1) - .3) + 34. * (gory(p / 130., o) - .42) + (o > 5 ? 2.2 * gory(p / 11., 3) : 0.) + 7.;
  for (int i = 0; i < 2; i++) {            // stożki z kraterem, w polu widzenia okna
    float a = az + (fract(ziarno * (3.7 + 5.1 * float(i))) - .5) * 1.1, D = 8200. + 5200. * float(i); vec2 s = vec2(sin(a), cos(a)) * D;
    float d = length(p0 - s) * (1. + .10 * n(p / 700.)), W = 1500. - 350. * float(i);
    lag += max(W * exp(-d / 1900.) - max(0., 240. - d) * 2.2, 0.) * (1. + .10 * fbm(p / 260., o));
  }
  h = lag + mix(-12., h, smoothstep(.07, .20, koryto(p0)));
#elif TYP == 5
  float b = 0., a = .5; vec2 q = p / 2600.; for (int i = 0; i < min(o, 6); i++) { float v = n(q); b += a * sqrt(v * v + .006); q = OBR * q * 2.1 + 5.; a *= .47; }
  h = 1900. * (b - .34) * smoothstep(-2500., 3500., r) + 2600. * smoothstep(5000., 20000., r) * max(0., fbm(p / 6500., 3) + .05) * (.35 + 1.5 * b);
#elif TYP == 7
  h = 3.4 * fbm(p / 70., o) - .35 + 9. * smoothstep(.1, .6, fbm(p / 900., 3));
#elif TYP == 8
  float g = 620. * smoothstep(200., 3600., r) * (fbm(p / 3300. + 2., o + 1) + .30) + 24. * (gory(p / 210., o) - .4), kr = 74., f = fract(g / kr);
  h = mix(g, kr * (floor(g / kr) + smoothstep(.58, .92, f)), smoothstep(300., 1100., r) * .9) + (o > 5 ? 2.4 * gory(p / 12., 4) + .5 * gory(p / 2.3, 2) : 0.);
#endif
#if PLAN
  h = rzezba(doPlanu(p0), h, o);
#endif
  return h;
}
// Teren z drzewami (las, bagno).
float calosc(vec2 p, int o) {
  float h = teren(p, o);
#if TYP == 3 && PLAN
  h += las(doPlanu(p), o);
#elif TYP == 3
  h += drzewa(p + przesun, .93) * smoothstep(30., 90., R(p));
#elif TYP == 5
  h += 170.;                             // zapas na postrzępiony brzeg chmur (objętość w przebiegu światła)
#elif TYP == 7
  h += h > .15 ? drzewa(p + przesun, .30 + .5 * smoothstep(300., 1500., R(p))) * smoothstep(60., 160., R(p)) : 0.;
#endif
  return h;
}
`;

// Miasto: siatka kwartałów, w każdym wieża z węższą nadbudową. Promień idzie po oczkach siatki, więc trafienie jest dokładne.
const MIASTO = `
#if TYP == 9
const float KW = 92.;
#else
const float KW = 64.;
#endif
vec4 wieza(vec2 i, out vec2 pol, out vec2 pol2) {   // wysokość dołu, wysokość góry, los, los
  vec2 j = i + floor(przesun / KW); vec4 r = T(j), q = T(j * 3. + 11.); float d = length((i + .5) * KW), dz = smoothstep(-.35, .6, n(j / 13.));
#if TYP == 9
  float H = 150. + 230. * r.x + 260. * dz * r.z + 900. * pow(r.y, 4.) * (.35 + .65 * dz);
  float wolno = smoothstep(500., 4200., d);   // blisko okna dachy zostają pod linią wzroku
  H = min(H, mix(oko * (.40 + .35 * r.w), szczyt, wolno));
  pol = KW * min((.27 + .17 * vec2(q.x, q.y)) * (1. + .5 * smoothstep(900., 2600., d)), vec2(.5)); pol2 = pol * (.40 + .45 * q.z);
  return vec4(H, min(H * (1. + .40 * step(.30, q.w) * r.w), mix(oko * .86, szczyt, wolno) * (.93 + .07 * r.x)), r.z * .97, q.x);
#else
  float H = (22. + 70. * r.x + 420. * pow(r.y, 5.) * dz + 120. * dz * r.z);
  H = min(H, mix(50. + 130. * r.w, 900., smoothstep(200., 1900., d)));
  pol = KW * (.27 + .15 * vec2(q.x, q.y)); pol2 = pol * (.45 + .4 * q.z);
  return vec4(H, H * (1. + .45 * step(.45, q.w) * r.w), r.z, q.x);
#endif
}
bool pudlo(vec3 o, vec3 di, vec3 a, vec3 b, out float t, out vec3 N) {
  vec3 x = (a - o) * di, y = (b - o) * di, mi = min(x, y), ma = max(x, y); t = max(max(mi.x, mi.y), mi.z); float k = min(min(ma.x, ma.y), ma.z);
  if (t > k || k < 0. || t < 0.) return false;
  N = mi.x >= t ? vec3(1, 0, 0) : mi.y >= t ? vec3(0, 1, 0) : vec3(0, 0, 1); N *= -sign(di); return true;
}
float miasto(vec3 o, vec3 d, int kroki, out vec3 N, out float los) {
  vec3 di = 1. / (d + vec3(1e-7)); vec2 i = floor(o.xy / KW), kr = sign(d.xy), dt = abs(KW * di.xy), t = ((i + .5 + kr * .5) * KW - o.xy) * di.xy;
  float tz = d.z < 0. ? -o.z * di.z : 1e9, od = 0.;
  for (int k = 0; k < kroki; k++) {
    if (od > tz || (d.z > 0. && o.z + d.z * od > szczyt * 1.12)) break;
    vec2 a, b; vec4 w = wieza(i, a, b); vec2 c = (i + .5) * KW; float t1, t2; vec3 n1, n2;
    bool x = pudlo(o, di, vec3(c - a, -5.), vec3(c + a, w.x), t1, n1), y = w.y > w.x + 1. && pudlo(o, di, vec3(c - b, w.x), vec3(c + b, w.y), t2, n2);
#if TYP == 9
    // Iglica na wyższych wieżach i pomost przy co trzeciej.
    float t3; vec3 n3; float ig = max(w.x, w.y);
    if (w.w > .55 && ig > 330. && length(c) > 420. && pudlo(o, di, vec3(c - 2.2, ig - 1.), vec3(c + 2.2, min(ig * 1.13, szczyt * 1.1)), t3, n3) && (!y || t3 < t2)) { y = true; t2 = t3; n2 = n3; w.z = 1.; }
    if (w.w < .34 && pudlo(o, di, vec3(c - a * 1.13, w.x * .62), vec3(c + a * 1.13, w.x * .62 + 9.), t3, n3) && (!y || t3 < t2)) { y = true; t2 = t3; n2 = n3; }
#endif
    if (x || y) { los = w.z; if (x && (!y || t1 < t2)) { N = n1; return t1; } N = n2; return t2; }
    if (t.x < t.y) { od = t.x; t.x += dt.x; i.x += kr.x; } else { od = t.y; t.y += dt.y; i.y += kr.y; }
  }
  N = vec3(0, 0, 1); los = -1.; return tz < 60000. ? tz : -1.;
}
`;

// Widok z planem (o.plan, np. js/rdzen/oboz_pracy.js): bryły ustawione na terenie i lampy. Dane w teksturze: wiersz na bryłę
// (środek podstawy i rodzaj; pół szerokości, pół głębokości, wysokość, obrót; materiał, pochylenie, los, parametr), wiersz
// grupy (rodzaj −1: kula otaczająca i liczba jej brył), po bryłach lampy (położenie i zasięg; barwa). Układ planu: u w prawo,
// v w głąb, z w górę, zwrócony wzdłuż planAz. Bez planu te funkcje nie wchodzą do shadera. Plan na terenie leśnym podaje też
// las(), ksztalt(), materialPlanu() i stałe mgły (js/rdzen/plan_widoku.js: LAS).
const OBIEKTY = `
#if PLAN
uniform sampler2D planT;
uniform int planIle, planLamp;
#define F(k, i) texelFetch(planT, ivec2(k, i), 0)
vec2 obrot(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(v.x * c + v.y * s, v.y * c - v.x * s); }
vec3 doBryly(vec3 v, float k, float p) { v.xy = obrot(v.xy, k); if (p != 0.) v.xz = obrot(v.xz, p); return v; }
vec3 zBryly(vec3 v, float k, float p) { if (p != 0.) v.xz = obrot(v.xz, -p); v.xy = obrot(v.xy, -k); return v; }
bool kratka(vec3 q, vec3 n, vec4 b, float w, float g) {      // szkielet kratownicy na ścianie pudła: słupy, rygle, krzyżulce
  if (n.z > .5) return false; vec2 f = abs(n.x) > .5 ? vec2(q.y, b.y) : vec2(q.x, b.x); float z = mod(q.z, w) / w, x = f.x / f.y;
  return f.y - abs(f.x) < g || min(z, 1. - z) * w < g * .8 || abs(abs(x) - abs(z * 2. - 1.)) * f.y < g * .9;
}
// Najbliższa bryła na promieniu (układ planu) przed odległością tm; px: szerokość piksela na metr, poniżej której cienkie
// pręty są pogrubiane, żeby nie migotały. id −1: nic.
float obiekty(vec3 o, vec3 d, float tm, float px, out vec3 N, out int id) {
  id = -1; N = vec3(0., 0., 1.);
  for (int i = 0; i < planIle; i++) {
    vec4 a = F(0, i), b = F(1, i); vec3 m = a.xyz - o;
    if (a.w < 0.) { float l = dot(m, d), r = dot(m, m) - l * l; if (r > b.x * b.x || l + b.x < 0. || l - b.x > tm) i += int(b.y); continue; }
    vec4 c = F(2, i); vec3 q = doBryly(-m, b.w, c.y), e = doBryly(d, b.w, c.y), n = vec3(0.); float t = -1.;
    if (a.w == 1.) {                       // walec
      float A = dot(e.xy, e.xy), B = dot(q.xy, e.xy), D = B * B - A * (dot(q.xy, q.xy) - b.x * b.x); if (D < 0.) continue;
      t = (-B - sqrt(D)) / A; float z = q.z + e.z * t; if (z < 0. || t < 0.) continue;
      n = vec3((q.xy + e.xy * t) / b.x, 0.);
      if (z > b.z) { t = (b.z - q.z) / e.z; vec2 k = q.xy + e.xy * t; if (e.z >= 0. || dot(k, k) > b.x * b.x) continue; n = vec3(0., 0., 1.); }
    } else if (a.w == 2.) {                // sklepienie: połowa walca o osi x, spłaszczona do wysokości
      vec2 w = vec2(1. / b.y, 1. / b.z), Q = q.yz * w, E = e.yz * w; float A = dot(E, E), B = dot(Q, E), D = B * B - A * (dot(Q, Q) - 1.);
      float tx = (-sign(e.x) * b.x - q.x) / e.x; vec3 k = q + e * tx; vec2 K = k.yz * w;
      if (tx > 0. && k.z > 0. && dot(K, K) < 1.) { t = tx; n = vec3(-sign(e.x), 0., 0.); }
      else { if (D < 0.) continue; t = (-B - sqrt(D)) / A; k = q + e * t; if (t < 0. || k.z < 0. || abs(k.x) > b.x) continue; n = normalize(vec3(0., k.yz * w * w)); }
    }
#if TYP == 3
    else if (a.w == 5.) {                  // korona: osiem powłok elipsoidy, każda z dziurami między liśćmi
      float L; vec3 w = 1. / b.xyz, Q = q * w, E = e * w; float A = dot(E, E), B = dot(Q, E), C = dot(Q, Q), s = 1.; bool jest = false; L = max(c.w, px * max(0., -B / A) * 1.5);
      for (int j = 0; j < 8 && !jest; j++) { float D = B * B - A * (C - s * s); if (D < 0.) break; t = (-B - sqrt(D)) / A; vec3 k = q + e * t; if (t > 0. && liscie(k, L, c.z, .20 - .062 * float(j))) { jest = true; n = normalize(k * w * w); } s -= .062; }
      if (!jest) continue;
    } else if (a.w == 6.) {                // kształt z planu: krok po odległości wewnątrz pudła
      vec3 g = 1. / (e + vec3(1e-7)), x = (vec3(-b.xy, 0.) - q) * g, y = (vec3(b.xy, b.z) - q) * g, mi = min(x, y), ma = max(x, y);
      float t1 = max(max(max(mi.x, mi.y), mi.z), 0.), t2 = min(min(min(ma.x, ma.y), ma.z), tm), s = 1.; if (t1 > t2) continue;
      // Jedna pętla na krok i na nachylenie (cztery próbki wokół trafienia): kompilator wstawia ksztalt() tylko raz.
      t = t1; int nk = -1; float eps = max(.05, px * t1 * .8);
      for (int j = 0; j < 74; j++) {
        vec3 h = nk < 0 ? vec3(0.) : (nk == 0 ? vec3(1., -1., -1.) : nk == 1 ? vec3(-1., -1., 1.) : nk == 2 ? vec3(-1., 1., -1.) : vec3(1.)); s = ksztalt(q + e * t + h * eps, b, c);
        if (nk >= 0) { n += h * s; if (++nk > 3) break; continue; }
        if (s < .012 + px * t * .3) { nk = 0; n = vec3(0.); if (px == 0.) break; continue; }
        t += max(s * .85, .03 + px * t * .3); if (t > t2 || j > 69) break;
      }
      if (nk < 0) continue;
      n = normalize(n + 1e-6);
    }
#endif
    else {
      vec3 g = 1. / (e + vec3(1e-7)), x = (vec3(-b.xy, 0.) - q) * g, y = (vec3(b.xy, b.z) - q) * g, mi = min(x, y), ma = max(x, y);
      float t1 = max(max(mi.x, mi.y), mi.z), t2 = min(min(ma.x, ma.y), ma.z); if (t1 > t2 || t1 < 0.) continue;
      t = t1; n = mi.x >= t ? vec3(1., 0., 0.) : mi.y >= t ? vec3(0., 1., 0.) : vec3(0., 0., 1.);
      if (t > tm) continue;
      float gr = max(.16, px * t * .55); vec3 k = q + e * t;
      if (a.w == 3.) { float s = abs(fract(k.x / 7. + .5) - .5) * 7., w = px == 0. ? .17 : max(.09, px * t * .62); if (s > max(px == 0. ? .25 : .14, px * t * .6) && min(abs(k.z - b.z + w), min(abs(k.z - b.z * .62), abs(k.z - b.z * .28))) > w) continue; }
      if (a.w == 4. && !kratka(k, n, b, c.w, max(.22, px * t * .55))) {
        t = t2; k = q + e * t; n = ma.x <= t ? vec3(1., 0., 0.) : ma.y <= t ? vec3(0., 1., 0.) : vec3(0., 0., 1.); if (!kratka(k, n, b, c.w, max(.22, px * t * .55))) continue;
      }
      n *= -sign(e);
    }
    if (t < tm) { tm = t; id = i; N = zBryly(n, b.w, c.y); }
  }
  return tm;
}
vec3 lampyPlanu(vec3 p, vec3 N, float sila) {                // światło lamp w punkcie
  vec3 s = vec3(0.); if (sila < .01) return s;
  for (int i = planIle; i < planIle + planLamp; i++) {
    vec4 a = F(0, i); vec3 v = a.xyz - p; float r = dot(v, v) / (a.w * a.w); if (r > 16.) continue;
    s += F(1, i).rgb * (.18 + .82 * max(dot(N, normalize(v)), 0.)) / (.35 + r * 1.6) * smoothstep(16., 6., r);
  }
  return s * sila * .62;
}
#endif
`;
// Barwa brył planu: materiał z danych bryły; em: światło własne (okna, wnętrza, lampy).
const BARWA_OBIEKTU = `
#if PLAN
// Wnętrze za otworem: promień idzie dalej w głąb pudła i trafia w podłogę, ścianę albo tył.
vec3 wnetrze(vec3 q, vec3 e, float sz, float wy, float gl, float jasno) {
  vec3 g = abs(1. / (e + vec3(1e-5))); float ty = (e.y > 0. ? sz - q.y : sz + q.y) * g.y, tz = (e.z > 0. ? wy - q.z : q.z) * g.z, tx = gl * g.x, t = min(tx, min(ty, tz)); vec3 k = q + e * t;
  float x = abs(k.x - q.x) / gl; vec3 b = t == tz ? (e.z > 0. ? vec3(.10) : vec3(.34, .33, .31)) : vec3(.22, .23, .25) * (.7 + .3 * step(.5, fract(k.x / 9.)));
  if (t == tz && e.z > 0.) b += vec3(2.2, 1.9, 1.4) * step(.40, fract(k.x / 14.)) * step(fract(k.x / 14.), .55) * step(abs(k.y), sz * .7);
  return b * (1. - .55 * x) * vec3(1., .86, .66) * jasno;
}
#if TYP == 3
/*MATERIALY*/
#endif
void barwaObiektu(int id, vec3 p, vec3 d, inout vec3 N, float lam, float t, float drob, out vec3 a, out vec3 em, out float polysk) {
  vec4 A = F(0, id), B = F(1, id), C = F(2, id); vec3 q = doBryly(p - A.xyz, B.w, C.y), n = doBryly(N, B.w, C.y), e = doBryly(d, B.w, C.y); float los = C.z, m = C.x, px = t / M;
  bool dach = n.z > .5; float u = abs(n.x) > .5 ? q.y : q.x, sz = abs(n.x) > .5 ? B.y : B.x; em = vec3(0.); polysk = 0.;
  float zaciek = fbm(vec2(u / 2.6 + los * 90., p.z / 14.), 3), styk = smoothstep(0., 3., p.z);      // przy ziemi ciemniej i w pyle
  if (m == 1.) {                           // barak: blacha falista, rząd okien, drzwi od czoła
    float fala = px < .25 ? .5 + .5 * sin((A.w == 2. ? q.x : u) * 7.) : .5; a = mix(vec3(.36, .335, .30), vec3(.29, .30, .30), step(.6, los)) * (.88 + .16 * fala + .22 * zaciek);
    if (A.w == 2.) { a = mix(a * .82, t0 * .75, .30 + .3 * n.z * (.6 + .6 * drob)); a *= 1. - .25 * step(abs(fract(q.x / 6.5) - .5), .02 + px * .05); if (abs(n.x) > .5) a *= .7; }
    else { vec2 w = vec2(u / 4.3, q.z), f = vec2(fract(w.x), w.y); float ok = step(.28, f.x) * step(f.x, .72) * step(1.7, f.y) * step(f.y, 2.7) * step(abs(u), sz - 1.); vec4 r = T(vec2(floor(w.x) + 40., los * 251.));
      a *= 1. - .6 * ok; em = vec3(1., .66, .32) * ok * step(r.x, .55) * (.5 + r.y) * lam;
      if (abs(n.x) > .5 && abs(u) < 1.3 && q.z < 2.7) { a = vec3(.10, .10, .11); em = vec3(0.); } }
  } else if (m == 3.) {                    // płyty stalowe: podziały, pasy okien
    vec2 w = vec2(u / 5., p.z / 4.2), f = fract(w); a = vec3(.25, .26, .275) * (.86 + .22 * T(floor(w) + floor(los * 90.)).x + .24 * zaciek); a *= 1. - .35 * step(min(f.x, f.y), .035 + px * .06);
    if (!dach) { vec4 r = T(vec2(floor(vec2(u / 2.5, p.z / 4.2)) + 31. + los * 77.)); float ok = step(.42, f.y) * step(f.y, .72) * step(.12, fract(u / 2.5)) * step(abs(u), sz - .8) * step(.35, T(vec2(w.y + los * 60., 9)).x); a *= 1. - .6 * ok; em = mix(vec3(1., .72, .40), vec3(.75, .9, 1.), step(.75, r.z)) * ok * step(r.x, .5) * (.4 + .8 * r.y) * lam; polysk = ok * .5; }
    else { a = mix(a, t0 * .7, .35); vec2 k = abs(q.xy) - B.xy; a *= 1. - .4 * step(-.7, max(k.x, k.y)); }
  } else if (m == 4.) {                    // hangar: żebrowany dach, w czole wrota
    a = vec3(.30, .31, .325) * (.84 + .22 * T(vec2(floor(q.x / 6.) + 50., floor(atan(q.z, q.y) * 9.) + 9.)).x + .2 * drob); a = mix(a, t0 * .7, .30 * max(n.z, 0.)); a *= 1. - .3 * step(fract(q.x / 6.), .03 + px * .05);
    if (n.x > .5) {
      float sw = B.y * .70, wy = B.z * .60, ramka = max(abs(q.y) - sw, q.z - wy); a = vec3(.24, .25, .265) * (.9 + .3 * zaciek);
      if (ramka < 0.) { em = wnetrze(q, e, sw, wy, 80., .10 + .75 * lam); a = vec3(.02); }
      else if (ramka < 1.6) a = mix(vec3(.62, .46, .08), vec3(.05), step(.5, fract((q.y + q.z) / 3.4)));
      else if (q.z > wy + 3. && q.z < wy + 5.5 && abs(q.y) < 14.) em = vec3(.8, .9, 1.) * step(.25, fract(q.y / 3.)) * (.1 + .9 * lam);
    } else if (n.x < -.5) a *= .75;
  } else if (m == 5.) {                    // lądowisko: pierścienie, znak, przypalony środek
    float r = length(q.xy), R = B.x, ka = atan(q.y, q.x); a = vec3(.27, .275, .28) * (.88 + .2 * T(vec2(floor(q.xy / 5.) + 70.)).x + .12 * drob); vec2 f = fract(q.xy / 5.); a *= 1. - .25 * step(min(f.x, f.y), .03 + px * .05);
    a *= 1. - .5 * smoothstep(.42, .05, r / R + .12 * n2(q.xy / 4.)); float g = .35 + px * .5;
    a = mix(a, vec3(.70, .69, .62), .85 * max(step(abs(r - R * .80), g), step(abs(r - R * .46), g) * step(.25, fract(ka * 1.909)))); a = mix(a, vec3(.66, .47, .07), .9 * step(abs(r - R * .94), .8) * step(.5, fract(ka * 5.73)));
    if (!dach) a = mix(vec3(.62, .46, .08), vec3(.06), step(.5, fract(ka * B.x / 5. + q.z / 4.)));
  } else if (m == 6.) { a = mix(vec3(.46, .27, .07), vec3(.22, .13, .08), smoothstep(-.2, .5, zaciek + .4 * drob)) * (.9 + .2 * step(.5, fract(q.z / 2.))); polysk = .15; }
  else if (m == 7.) { a = vec3(.115, .115, .125) * (1. + .4 * zaciek); polysk = .2; }
  else if (m == 8.) { float ok = step(1.1, q.z) * step(q.z, B.z - .35); a = mix(vec3(.24, .25, .26), vec3(.05, .06, .07), ok); em = vec3(1., .80, .48) * ok * (dach ? 0. : 1.) * lam * (.55 + .3 * step(.5, fract(u / 1.6))); polysk = ok; }
  else if (m == 9.) {                      // portal sztolni
    a = vec3(.30, .29, .275) * (.85 + .35 * zaciek);
    if (n.x > .5) { float r = max(abs(q.y) - B.y * .62, q.z - B.z * .74); if (r < 0.) { em = wnetrze(q, e, B.y * .62, B.z * .74, 70., .07 + .55 * lam); a = vec3(.02); } else if (r < .7) a = mix(vec3(.62, .46, .08), vec3(.05), step(.5, fract((q.y + q.z) / 1.8))); }
  } else if (m == 10.) { a = mix(vec3(.40, .39, .37), vec3(.26, .20, .16), smoothstep(-.1, .5, zaciek)) * (1. - .22 * step(fract(p.z / 5.), .05 + px * .1)); polysk = .3; }
  else if (m == 11.) { a = vec3(.3); em = vec3(1.5, 1.25, .85) * lam; }
  else if (m == 12.) { a = vec3(.21, .21, .22); }
  else if (m == 13.) { a = dach ? vec3(.12, .105, .10) * (1. + .5 * drob) : vec3(.33, .31, .28) * (.9 + .4 * zaciek); if (!dach) { a *= 1. - .4 * step(fract(q.x / 4.), .07); em = vec3(1., .75, .42) * step(.46, fract(q.x / 16.)) * step(fract(q.x / 16.), .54) * step(.35, q.z / B.z) * lam; } }
#if TYP == 3
  else if (m >= 20.) { if (!materialLasu(m, q, n, p, B, C, t, drob, a)) materialPlanu(m, q, n, e, p, A, B, C, lam, t, drob, zaciek, a, em, polysk); N = zBryly(n, B.w, C.y); return; }
#endif
  else a = vec3(.33, .32, .305) * (.84 + .3 * zaciek + .14 * drob);
  if (!dach) a = mix(a, t0 * .62, .42 * (1. - styk));
}
#endif
`;

// Przebieg 1: odległość, nachylenie, rodzaj powierzchni (0 teren, 1 woda, 3 drzewo, 4 budynek, 5 ulica).
const KSZTALT = `
out vec4 wynik;
void main() {
  vec3 d = kierunek(gl_FragCoord.xy), o = vec3(0., 0., oko); wynik = vec4(-1., 0., 0., 0.);
#if MIEJSKI
  vec3 N; float los, t = miasto(o, d, 260, N, los);
  if (t > 0.) wynik = vec4(t, N.xy, los < 0. ? 5. : 4. + min(los, .99) * .9);
#else
  const float DAL = 48000.;
  float t = 4., pop = 4., gr = 0.; bool traf = false;
  for (int i = 0; i < (PLAN == 1 ? 560 : 300); i++) {
    vec3 p = o + d * t; float h = p.z - calosc(p.xy, 4);
    if (h < .0005 * t) { traf = true; break; }
    if (t > DAL || (d.z > 0. && p.z > 3400.)) break;
    pop = t; t += max(h * (d.z > -.02 ? .55 : .6), .0011 * t);
  }
  if (traf) for (int i = 0; i < 7; i++) { float s = .5 * (pop + t); vec3 p = o + d * s; if (p.z < calosc(p.xy, 4)) t = s; else pop = s; }
  float rodzaj = 0.;
#if TYP == 2 || TYP == 7
  float tw = d.z < 0. ? -o.z / d.z : 1e9;
  if (tw < 90000. && (!traf || tw < t)) { wynik = vec4(tw, 0., 0., 1.); return; }
#endif
#if PLAN
  vec3 No; int id; float to = obiekty(vec3(doPlanu(o.xy), o.z), vec3(doPlanu(d.xy), d.z), traf ? t : 60000., 1. / M, No, id);
  if (id >= 0) { wynik = vec4(to, zPlanu(No.xy), 10. + float(id)); return; }
#endif
  if (!traf) return;
  vec2 p = (o + d * t).xy; float e = max(.12, .0011 * t);
#if TYP == 3 || TYP == 7
  float lad = teren(p, 4); if (calosc(p, 4) > lad + (TYP == 3 && PLAN == 1 ? .3 : .8)) rodzaj = 3.;
  e = max(TYP == 3 && PLAN == 1 ? .25 : .5, .0014 * t);
#endif
#if TYP == 3 && PLAN
  vec4 hs; for (int i = 0; i < 4; i++) hs[i] = calosc(p + (i < 2 ? vec2(i == 0 ? -e : e, 0.) : vec2(0., i == 2 ? -e : e)), 7);
  vec3 N = normalize(vec3(hs.x - hs.y, hs.z - hs.w, 2. * e));
#else
  vec3 N = normalize(vec3(calosc(p - vec2(e, 0.), 7) - calosc(p + vec2(e, 0.), 7), calosc(p - vec2(0., e), 7) - calosc(p + vec2(0., e), 7), 2. * e));
#endif
  wynik = vec4(t, N.xy, rodzaj);
#endif
}`;

// Przebieg 2: barwa, światło, cienie, woda, okna i zamglenie.
const SWIATLO = `
uniform sampler2D ksztaltT;
#if TYP == 3 && PLAN
#define SWIATLO_NA_WYLOT (lisc > 0.)
#else
#define SWIATLO_NA_WYLOT false
#endif
out vec4 wynik;
float cien(vec3 p, vec3 L, float t, vec3 N0) {
  if (L.z < -.02) return 0.;
#if MIEJSKI
  vec3 N; float los, x = miasto(p + N0 * .05, L, 22, N, los); return x > 0. && los >= 0. ? 0. : 1.;
#else
#if PLAN
  vec3 No; int id; obiekty(vec3(doPlanu(p.xy), p.z) + vec3(doPlanu(N0.xy), N0.z) * (.06 + .0004 * t), vec3(doPlanu(L.xy), L.z), 60000., 0., No, id); if (id >= 0) return 0.;
#endif
  float s = 1., k = 2. + .006 * t; p.z += .3 + .002 * t;
  for (int i = 0; i < 34; i++) {
    vec3 q = p + L * k; float h = q.z - calosc(q.xy, 3);
    s = min(s, .5 + 11. * h / k); if (s < 0. || q.z > 3000. || k > 14000.) break;
    k += clamp(h * .7, k * .09, k * .5);
  }
  s = clamp(s, 0., 1.); return s * s * (3. - 2. * s);
#endif
}
vec3 fale(vec2 p, float t) {                 // nachylenie fal; w oddali wygładzone
  float e = .5 + t * .002; vec2 a = vec2(0.); float s = 1. / (1. + t * .0011);
  for (int i = 0; i < 4; i++) { float L = i == 0 ? 46. : i == 1 ? 17. : i == 2 ? 6. : 2.2, w = i == 0 ? .10 : i == 1 ? .12 : i == 2 ? .12 : .10; if (L < e) break;
    vec2 q = (i % 2 == 0 ? p : OBR * p) / vec2(L, L * 1.9); float c = n(q); a += w * vec2(n(q + vec2(.2, 0.)) - c, (n(q + vec2(0., .2)) - c) * .55) / .2; }
#if TYP == 7
  a *= .12;
#endif
  return normalize(vec3(-a * mix(.35, 1., s), 1.));
}
#if TYP == 5
// Morze chmur jako objętość: gęstość rośnie w głąb pod powierzchnią kłębów, brzegi rozwiewa drobny szum.
float gestosc(vec3 p, int o) {
  float h = teren(p.xy, 4) - p.z; if (h < -240.) return 0.;
  vec2 q = p.xy + przesun, w = vec2(p.z, -p.z * .6);
  h += 150. * n((q + w) / 310.) + 85. * n((q * OBR - w) / 128.); if (o > 2) h += 46. * n((q + w * 1.3) / 52.) + 22. * n((q - w) / 21.);
  return clamp(h / 230., 0., 1.);
}
vec4 klebowisko(vec3 o, vec3 d, float t0k, float rozrzut) {
  float t = max(20., t0k - 60. - t0k * .03), prz = 1.; vec3 suma = vec3(0.), L = S.z < -.03 ? K : S, Lk = S.z < -.03 ? Kk : Sk * (1. - zac) * smoothstep(-.05, .06, S.z);
  vec3 gora = barwaNieba(vec3(0., .1, .99)), dal = barwaNieba(normalize(vec3(d.xy, max(d.z, .015)))); float faza = .55 + .9 * pow(max(dot(d, L), 0.), 5.), krok = 26. + t0k * .013;
  t += krok * rozrzut;
  for (int i = 0; i < 64 && prz > .02; i++) {
    vec3 p = o + d * t; float g = gestosc(p, 4);
    if (g > .002) {
      float c = gestosc(p + L * 130., 2) * 1.2 + gestosc(p + L * 380., 2) * 2.2, a = 1. - exp(-g * krok * .011), wys = clamp((p.z + 500.) / 900., 0., 1.);
      vec3 k = mix(t2, t0, .25 + .75 * wys) * (gora * (.25 + .75 * wys) * .95 + Lk * (exp(-c * 1.15) * faza * 1.25 + .10 * wys));
      suma += prz * a * mix(k, dal, 1. - exp(-t * mgla)); prz *= 1. - a;
    }
    t += krok * (g > .002 ? 1. : 1.5); krok *= 1.018;
  }
  return vec4(suma / max(1. - prz, .001), 1. - prz);
}
#endif
void main() {
  vec4 g = texelFetch(ksztaltT, ivec2(gl_FragCoord.xy), 0); if (g.x < 0.) { wynik = vec4(0.); return; }
  vec3 d = kierunek(gl_FragCoord.xy), p = vec3(0., 0., oko) + d * g.x, N = vec3(g.yz, sqrt(max(0., 1. - dot(g.yz, g.yz)))), a = t0, em = vec3(0.);
  float t = g.x, dz = dzien() * (1. - zac), noc = 1. - dz; vec2 q = p.xy + przesun;
#if TYP == 5
  vec4 kl = klebowisko(vec3(0., 0., oko), d, t, ziarnko(gl_FragCoord.xy) + .5);
  float krycie = max(kl.a, smoothstep(24000., 40000., t)); if (d.z < -.03) krycie = 1.;
  wynik = vec4((naEkran(mix(barwaNieba(normalize(vec3(d.xy, max(d.z, .015)))), kl.rgb, kl.a)) + ziarnko(gl_FragCoord.xy) / 255.) * krycie, krycie); return;
#endif
  float drob = n(q / 3.1) * .5 + n(q / 17.) * .5, plat = fbm(q / 240., 4);
  bool woda = g.w == 1., szklo = false;
#if TYP == 0
  float skala = smoothstep(.82, .62, N.z); a = mix(t0, t1, smoothstep(-.2, .35, plat) * .45) * (1. + .06 * drob);
  a = mix(a, mix(t1, t2, .5 + .5 * sin(p.z * .11 + 3. * n(vec2(p.z * .05, 1.)) + plat)), skala);
#elif TYP == 1
  float skala = smoothstep(.78, .60, N.z + .10 * plat); a = mix(t0, t1, clamp(.25 + plat, 0., 1.) * .5); a = mix(a, t2 * (.8 + .3 * drob), skala * smoothstep(60., 300., p.z));
#elif TYP == 2
  a = mix(t0, t2, smoothstep(.80, .58, N.z)) * (.85 + .3 * drob); a = mix(vec3(.62, .54, .38), a, smoothstep(1., 9., p.z + 3. * plat));
#elif TYP == 3 || TYP == 7
  if (g.w == 3.) { vec4 r = T(floor(q / 13.)); a = mix(t1, t0, r.z * r.z) * mix(vec3(1.), vec3(1.45, 1.1, .6), r.w * r.w * r.w * .8) * (.62 + .35 * drob + .5 * smoothstep(0., 16., p.z - teren(p.xy, 3))); }
  else { a = mix(t1, t2, clamp(.5 + plat, 0., 1.)) * .8; float da = smoothstep(4000., 9000., t); a = mix(a, t0, da * .6); }
#if TYP == 3
  a = mix(a, vec3(.42, .42, .42), smoothstep(.70, .52, N.z) * step(200., p.z) * step(g.w, .5)); a = mix(a, vec3(.85, .88, .92), smoothstep(820., 1000., p.z + 160. * plat) * smoothstep(.55, .75, N.z));
#if PLAN
  vec3 pq = vec3(doPlanu(p.xy), p.z), Nq = vec3(doPlanu(N.xy), N.z); float lam = smoothstep(.09, -.03, S.z * (1. - zac)), polysk = 0.;
  if (g.w >= 10.) { barwaObiektu(int(g.w - 9.5), pq, vec3(doPlanu(d.xy), d.z), Nq, lam, t, drob, a, em, polysk); N = vec3(zPlanu(Nq.xy), Nq.z); }
  else a = barwaGruntu(pq.xy, p.z, N, a, drob, t, g.w == 3., em, lam);
  em += a * lampyPlanu(pq, Nq, lam);
#endif
#endif
#elif TYP == 4
  a = mix(t0, t1, clamp(.5 + 1.4 * plat, 0., 1.)) * (.75 + .5 * drob); a = mix(a, t2, smoothstep(.85, .6, N.z) * .5);
  float nurt = smoothstep(.105, .06, koryto(p.xy) + .05 * n(q / 9.)), sk = fbm(q / 19. + vec2(0., czas * .003), 5), pek = smoothstep(.10, .0, abs(sk));
  em += nurt * (vec3(3.0, .52, .06) * (.10 + pek + .30 * smoothstep(.0, .5, n(q / 80.))) + vec3(1.3, .75, .2) * pek * pek) * (.45 + .55 * noc);
  em += vec3(.30, .05, .01) * smoothstep(.26, .08, koryto(p.xy)) * (.25 + .75 * noc) * a * 4.;      // poświata na brzegach
#elif TYP == 8
  float skala = smoothstep(.90, .70, N.z), ws = .5 + .5 * sin(p.z * .16 + 2.5 * n(vec2(p.z * .07, 4.)) + plat * 2.);
  a = mix(t0, t1, clamp(.4 + plat, 0., 1.)) * (.92 + .14 * drob); a = mix(a, mix(t1, t2, ws), skala);
#if PLAN
  vec3 pq = vec3(doPlanu(p.xy), p.z), Nq = vec3(doPlanu(N.xy), N.z); float lam = smoothstep(.09, -.03, S.z * (1. - zac)), polysk = 0.;
  if (g.w >= 10.) barwaObiektu(int(g.w - 9.5), pq, vec3(doPlanu(d.xy), d.z), Nq, lam, t, drob, a, em, polysk); else a = barwaGruntu(pq.xy, p.z, N, a, drob, t);
  em += a * lampyPlanu(pq, Nq, lam);
#endif
#elif MIEJSKI
  if (g.w >= 5.) a = vec3(.045) + .02 * drob;
  else {
    float los = (g.w - 4.) / .9; a = mix(mix(t0, t1, fract(los * 7.3)), t2, step(.7, fract(los * 13.7))) * (.55 + .5 * fract(los * 31.));
    if (abs(N.z) < .5) {
      float u = abs(N.x) > .5 ? q.y : q.x, sz = 3.4 + 2.6 * fract(los * 17.); vec2 w = vec2(u / sz, p.z / 3.7), i = floor(w), f = fract(w);
      vec4 r = T(i + floor(los * 97.) * 7. + (abs(N.x) > .5 ? 43. : 0.)); vec4 r2 = T(floor(w / vec2(5., 2.)) + floor(los * 53.));
      float szyba = step(.14, f.x) * step(f.x, .86) * step(.22, f.y) * step(f.y, .80), dal = smoothstep(900., 3200., t), ile = (.04 + .24 * noc) * (.35 + 1.3 * r2.x), pali = step(r.x, ile);
      vec3 bl = mix(vec3(1., .66, .30), vec3(.72, .86, 1.), step(.80, r.y)) * (.45 + .8 * r.z);
      em += bl * mix(szyba * pali, .42 * ile * (.4 + 1.2 * step(.55, r2.y)), dal) * (.10 + 1.15 * noc);
#if TYP == 9
      // Szyldy i holoreklamy: co któreś duże pole ściany; pionowe pasy neonu na krawędziach niektórych wież.
      vec2 sw = vec2(u / 19., p.z / 27.), sf = fract(sw); vec4 sr = T(floor(sw) + floor(los * 71.) * 5. + 29.);
      float pole = step(.12, sf.x) * step(sf.x, .88) * step(.10, sf.y) * step(sf.y, .90), jest = step(.968, sr.x) * smoothstep(szczyt, szczyt * .15, p.z);
      vec3 nb = sr.y < .3 ? vec3(1., .12, .30) : sr.y < .55 ? vec3(.10, .85, .80) : sr.y < .78 ? vec3(1., .50, .10) : vec3(.55, .25, 1.);
      em += nb * jest * pole * (.55 + .45 * step(.4, fract(sf.y * 5. + sr.z))) * (.22 + 1.25 * noc);
      em += nb * step(.90, fract(los * 41.)) * smoothstep(.10, .0, abs(fract(u / 37.) - .5)) * (.05 + .55 * noc) * (1. - .6 * dal);
      a *= .80 + .30 * fbm(vec2(u / 9., p.z / 60.), 3);
#endif
#if TYP == 9
      // Nocą każda wieża świeci inaczej, a dalekie pola okien gasną do równej poświaty, więc sylwetki się nie zlewają.
      em *= mix(1., (.12 + 1.5 * pow(fract(los * 23.), 2.2)) * exp(-t / 6500.), smoothstep(500., 2600., t));
      if (los > .985) em = vec3(1., .08, .05) * step(.9, fract(p.z / 34.)) * (.2 + noc);   // iglica: tylko czerwone światła ostrzegawcze
#endif
      // Szyby mniejsze niż kilka pikseli wchodzą w średnią barwę ściany (inaczej mora).
      float drobne = max(dal, 1. - smoothstep(2.2, 5.5, 3.4 * M / t));
      szklo = szyba > .5 && drobne < .5; a *= mix(mix(1., .38, szyba), .74, drobne) * (.72 + .28 * step(.35, fract(u / (sz * 4.) + los))) * (.8 + .2 * step(.12, fract(p.z / 41. + los)));
    } else {
      a *= .7;
#if TYP == 9
      vec4 lr = T(floor(q / 11.) + 61.); vec2 lf = fract(q / 11.) - .5;   // światła na dachach i lądowiskach
      em += (lr.y < .6 ? vec3(1., .75, .45) : vec3(1., .15, .10)) * step(.90, lr.x) * smoothstep(.16, .06, length(lf)) * (.15 + 1.6 * noc);
#endif
    }
  }
#if TYP == 9
  em += (vec3(1., .46, .18) + .5 * vec3(.2, -.1, .5) * n(q / 700.)) * (.02 + .13 * noc) * exp(-max(p.z, 0.) / 170.) * (.75 + .5 * drob);   // łuna z głębi kanionów
#else
  if (g.w >= 5. || p.z < 30.) em += vec3(1., .55, .22) * .085 * noc * exp(-max(p.z, 0.) / 14.) * (.6 + .6 * drob);   // blask ulic
#endif
#endif
  if (woda) N = fale(q, t);
  // Główne światło: słońce, a po jego zachodzie księżyc albo planeta na niebie.
  bool wieczor = S.z < -.03; vec3 L = wieczor ? K : S, Lk = wieczor ? Kk : Sk * (1. - zac) * smoothstep(-.03, .03, S.z);
  float il = max(dot(N, L), 0.), ci = max(Lk.r, max(Lk.g, Lk.b)) > .0005 && (il > 0. || woda || SWIATLO_NA_WYLOT) ? cien(p, L, t, N) : 0.;
  vec3 gora = barwaNieba(normalize(vec3(-S.xy * .3 + 1e-4, .8))), bok = barwaNieba(normalize(vec3(N.xy + d.xy * .01, .12))), kol;
  if (woda) {
    float F = .02 + .98 * pow(1. - max(dot(N, -d), 0.), 5.); vec3 od = reflect(d, N); od.z = abs(od.z) + .01; od = normalize(od);
    vec3 gl = (TYP == 7 ? t1 * .35 : t1 * .55) * (gora * .9 + Lk * .12 * max(L.z, 0.));
    kol = mix(gl, barwaNieba(od), min(F, .92)) + Lk * ci * (pow(max(dot(od, L), 0.), 260.) * 5. + pow(max(dot(od, L), 0.), 40.) * .22);
  } else {
    kol = a * (Lk * il * ci + gora * (.5 + .5 * N.z) * .62 + bok * .22 * (1. - .6 * N.z) + Lk * .06 * max(L.z, 0.));
    kol += a * S2k * (1. - zac) * max(dot(N, S2), 0.) * smoothstep(-.03, .03, S2.z);
#if TYP == 3 || TYP == 7
    if (g.w == 3.) kol += a * Lk * ci * .30 * pow(max(dot(d, L), 0.), 4.);
#if PLAN
    if (lisc > 0.) kol += a * Lk * ci * lisc * (.35 * max(dot(-N, L), 0.) + pow(max(dot(d, L), 0.), 4.));
#endif
#endif
    if (szklo) { vec3 od = reflect(d, N); kol += barwaNieba(normalize(vec3(od.xy, abs(od.z)))) * .22 + Lk * pow(max(dot(od, L), 0.), 90.) * 1.5; }
  }
#if TYP == 4
  kol += a * vec3(.10, .022, .006) * (1. - .7 * dz);                 // odblask lawy i łuny
#endif
#if PLAN
  if (polysk > 0.) { vec3 od = reflect(d, N); kol += polysk * (barwaNieba(normalize(vec3(od.xy, abs(od.z)))) * .16 + Lk * ci * pow(max(dot(od, L), 0.), 40.) * .5); }
#endif
  kol += em + (woda ? vec3(0.) : a * vec3(.0035, .0050, .0085));      // światło gwiazd
  float m = 1. - exp(-t * mgla * (1. + 1.6 * exp(-max(p.z, 0.) / 90.) * (TYP == 7 || TYP == 3 || MIEJSKI == 1 ? 1. : .3)));
  kol = mix(kol, barwaNieba(normalize(vec3(d.xy, max(d.z, .015)))), m);
#if PLAN && TYP == 3
  // Mgła przy ziemi: gęstość maleje z wysokością (MGLA: gęstość 1/m, wysokość m, siła plam), światło lamp ją rozjaśnia.
  float zg = max(p.z, 0.) / MGLA.y, zo = oko / MGLA.y, dr = abs(zo - zg) < .01 ? exp(-zo) : (exp(-zg) - exp(-zo)) / (zo - zg);
  float gm = 1. - exp(-t * MGLA.x * dr * max(.1, 1. + MGLA.z * (n(q / 90.) + .5 * n(q / 31.))));
  kol = mix(kol, mix(gora, barwaNieba(normalize(vec3(d.xy, .06))), .6) * .92 + Lk * .10 * (.4 + pow(max(dot(d, L), 0.), 6.)) + MGLA_LAMP * lam, gm);
#elif PLAN
  // Pył wisi w wyrobisku i nad placami: w dzień świeci odbitym słońcem, nocą łapie światło lamp.
  float pyl = (1. - exp(-max(-p.z, 0.) / 260.)) * .55 + .05 * smoothstep(300., 1100., t) * smoothstep(60., 0., p.z);
  kol = mix(kol, t0 * (gora * .55 + Lk * .30 * max(L.z + .1, 0.)) + vec3(.030, .019, .010) * lam, pyl);
#endif
  wynik = vec4(naEkran(kol) + ziarnko(gl_FragCoord.xy) / 255., 1.);
}`;

const NIEBO = `
out vec4 wynik;
void main() { vec3 d = kierunek(gl_FragCoord.xy); d.z = max(d.z, .015); wynik = vec4(naEkran(barwaNieba(normalize(d))) + ziarnko(gl_FragCoord.xy) / 255., 1.); }`;

// Chmury: warstwa na stałej wysokości, przesuwana wiatrem, oświetlona od strony słońca. Alfa zakrywa gwiazdy i tarcze ciał.
const CHMURY = `
out vec4 wynik;
float gest(vec2 q) { return fbm(q + .35 * vec2(n(q * .7 + 3.), n(q * .7 + 8.)), 6) + .5 * fbm(q * .23 + 40., 2); }
void main() {
  vec3 d = kierunek(gl_FragCoord.xy); wynik = vec4(0.); if (d.z < .004) return;
  vec2 q = d.xy / (d.z + .09) * 1.15 + przesun * .001 + vec2(czas * .0011, czas * .0004);
  float prog = mix(.46, -.34, chmur), g = gest(q), a = smoothstep(prog, prog + .34, g) * smoothstep(.004, .10, d.z); if (a < .004) return;
  float ku = gest(q + normalize(S.xy + 1e-4) * .10), sw = clamp(.55 + (g - ku) * 1.5 - .35 * smoothstep(prog + .1, prog + .7, g), 0., 1.2);
  float nisko = 1. - smoothstep(.0, .35, S.z); vec3 b = barwaNieba(normalize(vec3(d.xy, .35))), sl = Sk * (1. - zac) * smoothstep(-.12, .06, S.z);
  vec3 k = b * .75 + sl * (.10 + .34 * sw) * mix(1., .8, nisko) + sl * .5 * pow(max(dot(d, S), 0.), 24.) * (1. - a * .7) + Kk * .35 * sw;
#if TYP == 4
  k = k * vec3(.45, .40, .40) + vec3(.16, .03, .008) * (1. - d.z) * (1. - .5 * dzien());
#endif
#if MIEJSKI
  k += vec3(.05, .028, .014) * (1. - dzien() * (1. - zac));
#endif
  a *= TYP == 4 || TYP == 7 ? .9 : .84; wynik = vec4(naEkran(k) * a, a);
}`;

// ---------- barwy ----------
const naLiniowa = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
const losy = (z) => { let s = z >>> 0 || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); };
// Barwa słońca po przejściu przez atmosferę: nisko nad horyzontem słabsza i czerwieńsza.
function barwaSlonca(rgb, moc, z) {
  const droga = 1 / (Math.max(0, z) + 0.09), t = [0.035, 0.085, 0.19];
  return rgb.map((v, i) => (v / 255) ** 2.2 * 2.0 * moc * Math.exp(-t[i] * droga));
}

export function utworzKrajobraz() {
  const plotno = document.createElement('canvas');
  const gl = plotno.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null;
  const rownolegle = gl.getExtension('KHR_parallel_shader_compile');
  let popsute = false;
  plotno.addEventListener('webglcontextlost', () => { popsute = true; });

  // Tablica szumu: w każdym texelu wartość własna i trzech sąsiadów.
  const szumT = gl.createTexture();
  {
    const N = 256, los = losy(20101), w = Float32Array.from({ length: N * N }, los), d = new Float32Array(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const x1 = (x + 1) % N, y1 = (y + 1) % N;
      d.set([w[y * N + x], w[y * N + x1], w[y1 * N + x], w[y1 * N + x1]], (y * N + x) * 4);
    }
    gl.bindTexture(gl.TEXTURE_2D, szumT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, N, N, 0, gl.RGBA, gl.FLOAT, d);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
  }
  gl.bindVertexArray(gl.createVertexArray());

  // Programy kompilują się w tle, osobno dla każdego typu planety.
  const programy = new Map();
  function program(nazwa, nr, zrodlo, plan = null) {
    const klucz = `${nazwa}${nr}${plan ? `|${plan.klucz}` : ''}`;
    let p = programy.get(klucz);
    if (!p) {
      const pr = gl.createProgram(), kod = [WIERZCHOLKI, zrodlo.replace('\n', `\n#define TYP ${nr}\n#define MIEJSKI ${nr === 6 || nr === 9 ? 1 : 0}\n#define PLAN ${plan ? 1 : 0}\n`).replace('/*PLAN*/', () => plan?.teren || '').replace('/*MATERIALY*/', () => plan?.materialy || '')];
      const shadery = kod.map((k, i) => { const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(s, k); gl.compileShader(s); gl.attachShader(pr, s); return s; });
      gl.linkProgram(pr);
      programy.set(klucz, p = { pr, shadery, gotowy: false, u: new Map() });
    }
    if (!p.gotowy) {
      if (rownolegle && !gl.getProgramParameter(p.pr, rownolegle.COMPLETION_STATUS_KHR)) return null;
      if (!gl.getProgramParameter(p.pr, gl.LINK_STATUS)) {
        console.error(`Krajobraz ${klucz}:`, gl.getProgramInfoLog(p.pr), ...p.shadery.map((s) => gl.getShaderInfoLog(s)));
        popsute = true;
        return null;
      }
      p.gotowy = true;
    }
    return p;
  }
  const u = (p, n) => { if (!p.u.has(n)) p.u.set(n, gl.getUniformLocation(p.pr, n)); return p.u.get(n); };

  const tekstura = (W, H, format, typ) => {
    const t = gl.createTexture(), f = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, W, H);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f, typ };
  };
  const zwolnij = (b) => { if (b) { gl.deleteTexture(b.t); gl.deleteFramebuffer(b.f); } };
  const kanwa = (W, H) => Object.assign(document.createElement('canvas'), { width: W, height: H });

  let m = null;                        // bieżące miejsce: rozmiar, bufory, postęp, gotowe obrazy

  function ustawWspolne(p, o, W, H, skala) {
    gl.useProgram(p.pr);
    const f = (n, ...v) => gl[`uniform${v.length}f`](u(p, n), ...v), s = o.swiatlo;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, szumT); gl.uniform1i(u(p, 'szumT'), 0);
    f('rozmiar', W, H); f('cel', o.sx * skala, H - o.sy * skala); f('M', o.px * skala * 180 / Math.PI); f('az', o.azymut * Math.PI / 180);
    f('przesun', ...m.przesun); f('oko', m.oko); f('szczyt', m.szczyt); f('mgla', m.typ.mgla * m.zamglenie); f('ziarno', m.los); f('czas', s.czas); f('zac', s.zacmienie); f('chmur', s.chmury);
    f('zenit', ...s.zenit); f('horyz', ...s.horyz); m.teren.forEach((v, i) => f(`t${i}`, ...v));
    if (m.plan) {
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, m.planT); gl.uniform1i(u(p, 'planT'), 2); gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(u(p, 'planIle'), m.plan.ile); gl.uniform1i(u(p, 'planLamp'), m.plan.lamp); f('planAz', (o.planAzymut ?? o.azymut) * Math.PI / 180);
    }
    f('S', ...s.S); f('Sk', ...s.Sk); f('S2', ...s.S2); f('S2k', ...s.S2k); f('K', ...s.K); f('Kk', ...s.Kk);
  }
  const rysuj = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  // Mały obraz (niebo, chmury) prosto na płótno WebGL i kopia do płótna 2D.
  function maly(p, o, cel, skala) {
    const W = cel.width, H = cel.height, g = cel.getContext('2d');
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, W, H);
    ustawWspolne(p, o, W, H, skala); rysuj();
    g.clearRect(0, 0, W, H); g.drawImage(plotno, 0, plotno.height - H, W, H, 0, 0, W, H);
  }

  // Odległości z kształtu terenu w małej rozdzielczości: scena chowa za budynkami to, co rysuje sama (ruch śmigaczy).
  // Zwraca funkcję (x, y w pikselach okna) → odległość (m); niebo: nieskończoność.
  function czytajGlebie() {
    const W = Math.min(640, m.W), H = Math.max(1, Math.round(m.H * W / m.W)), b = tekstura(W, H, gl.RGBA32F), d = new Float32Array(W * H * 4), s = m.skala * W / m.W;
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, m.ksztalt.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, b.f);
    gl.blitFramebuffer(0, 0, m.W, m.H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, d);
    zwolnij(b);
    const t = Float32Array.from({ length: W * H }, (_, i) => (d[i * 4] < 0 ? Infinity : d[i * 4]));
    return (x, y) => { const i = Math.floor(x * s), j = H - 1 - Math.floor(y * s); return i >= 0 && j >= 0 && i < W && j < H ? t[j * W + i] : 0; };
  }

  function noweMiejsce(o, klucz) {
    zwolnij(m?.ksztalt); zwolnij(m?.obraz); if (m?.planT) gl.deleteTexture(m.planT);
    // Plan ma drobne bryły (pręty, okna), więc liczy się gęściej, a przeglądarka wygładza go przy zmniejszaniu.
    const plan = o.plan || null, typ = plan?.typ ? { ...TYPY[o.typ], ...plan.typ } : TYPY[o.typ], los = losy(o.ziarno), skala = Math.min(o.dpr * (plan ? 2 : 1.3), Math.sqrt(PIKSELE_MAKS * (plan ? 2 : 1) / (o.w * o.h)), 4096 / Math.max(o.w, o.h));
    let planT = null;
    if (plan) {
      planT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, planT);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 3, plan.dane.length / 12, 0, gl.RGBA, gl.FLOAT, plan.dane);
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    }
    const W = Math.max(2, Math.round(o.w * skala)), H = Math.max(2, Math.round(o.h * skala)), mala = Math.min(1, 900 / Math.max(o.w, o.h)), chm = Math.min(1, 640 / Math.max(o.w, o.h));
    if (plotno.width < W || plotno.height < H) { plotno.width = Math.max(plotno.width, W); plotno.height = Math.max(plotno.height, H); }
    for (let i = 0; i < 4; i++) los();
    // Każda planeta ma własny odcień ziemi i nieba oraz własną przejrzystość powietrza.
    const jasnosc = 0.88 + 0.24 * los(), cieplo = (los() - 0.5) * 0.30, zielen = (los() - 0.5) * 0.12;
    const odcien = (h, k) => { const c = naLiniowa(h), q = [1 + cieplo * k, 1 + zielen * k, 1 - cieplo * k]; return c.map((v, i) => v * q[i]); };
    const l2 = losy(o.ziarnoMiejsca);
    for (let i = 0; i < 4; i++) l2();
    m = { klucz, typ, plan, planT, oko: o.oko || typ.oko, szczyt: o.szczyt || typ.szczyt || 0, glebia: null, W, H, skala, wiersz: 0, wierszS: -1, los: los(), zamglenie: 0.7 + 0.7 * los(),
      teren: typ.teren.map((h) => odcien(h, 1).map((v) => v * jasnosc)), niebo: typ.niebo.map((h) => odcien(h, 0.5)),
      przesun: [Math.round(l2() * 9000), Math.round(l2() * 9000)],
      ksztalt: tekstura(W, H, gl.RGBA32F), obraz: tekstura(W, H, gl.RGBA8), tlo: kanwa(Math.ceil(o.w * mala), Math.ceil(o.h * mala)), skalaTla: mala,
      chmury: kanwa(Math.ceil(o.w * chm), Math.ceil(o.h * chm)), skalaChmur: chm, czasChmur: -1e9, gotowy: null, wersja: 0, sTla: null, sTerenu: null };
  }

  // Światło chwili z położenia ciał: o.slonca [{ v, rgb, moc }], o.ksiezyc { v, sila } albo null, o.zacmienie 0–1.
  function swiatloChwili(o) {
    const s = [...o.slonca].sort((a, b) => b.moc * Math.max(0.02, b.v[2] + 0.2) - a.moc * Math.max(0.02, a.v[2] + 0.2)), [a, b] = s;
    const gw = a.rgb.map((v) => 0.62 + 0.38 * (v / 255) ** 2.2), suma = s.reduce((x, y) => x + y.moc, 0) || 1;
    return { S: a.v, Sk: barwaSlonca(a.rgb, a.moc / suma * (m.typ.slonce ?? 1), a.v[2]), S2: b?.v || [0, 0, -1], S2k: b ? barwaSlonca(b.rgb, b.moc / suma, b.v[2]) : [0, 0, 0],
      K: o.ksiezyc?.v || [0, 0, 1], Kk: [0.55, 0.68, 1].map((v) => v * (o.ksiezyc ? 0.06 * o.ksiezyc.sila : 0)),
      zenit: m.niebo[0].map((v, i) => v * gw[i]), horyz: m.niebo[1].map((v, i) => v * gw[i]),
      zacmienie: o.zacmienie, czas: o.czasWiatru, chmury: Math.max(0, Math.min(1, m.typ.chmury + (o.pogoda - 0.5) * 0.5)) };
  }
  const roznica = (a, b) => !b ? 9 : Math.max(Math.hypot(a.S[0] - b.S[0], a.S[1] - b.S[1], a.S[2] - b.S[2]), Math.abs(a.zacmienie - b.zacmienie) * 0.25,
    Math.hypot(...a.Kk.map((v, i) => v - b.Kk[i])) * 0.5, a.S[2] < 0 && a.Kk[2] > 0.001 ? Math.hypot(...a.K.map((v, i) => v - b.K[i])) * 0.4 : 0);

  // Jeden krok na klatkę. o: { typ, ziarno (planeta), ziarnoMiejsca, w, h (px okna), dpr, azymut, sx, sy, px (kamera względem okna),
  // slonca, ksiezyc, zacmienie, pogoda (0–1), czasWiatru (s), oko i szczyt (m; bez nich z typu),
  // plan (bryły i teren widoku indywidualnego, tylko typ skalista i lesna; plan.typ zmienia niebo, barwy i chmury; planAzymut: kierunek planu, zwykle ten sam co okna) }. Zwraca { niebo, chmury, teren (null, zanim się policzy), wersja }
  // albo null, gdy karta sobie nie radzi.
  function klatka(o) {
    if (popsute) return null;
    const klucz = [o.typ, o.ziarno, o.ziarnoMiejsca, Math.round(o.w), Math.round(o.h), o.dpr, o.azymut, o.oko || 0, o.szczyt || 0, o.plan?.klucz || '', o.planAzymut ?? '', Math.round(o.sx), Math.round(o.sy), o.px.toFixed(2)].join('|');
    if (m?.klucz !== klucz) noweMiejsce(o, klucz);
    const nr = m.typ.nr, s = swiatloChwili(o), oo = { ...o, swiatlo: s };
    const pN = program('niebo', nr, WSPOLNE + NIEBO), pC = program('chmury', nr, WSPOLNE + CHMURY);
    const pl = m.plan, kod = nr === 6 || nr === 9 ? MIASTO : pl ? TEREN + OBIEKTY : TEREN;
    const pK = program('ksztalt', nr, WSPOLNE + kod + KSZTALT, pl), pS = program('swiatlo', nr, WSPOLNE + kod + (pl ? BARWA_OBIEKTU : '') + SWIATLO, pl);
    if (popsute) return null;
    if (pN && roznica(s, m.sTla) > 0.0015) { maly(pN, oo, m.tlo, m.skalaTla); m.sTla = s; }
    if (pC && (Math.abs(o.czasWiatru - m.czasChmur) > 0.12 || m.sChmur !== m.sTla)) { maly(pC, oo, m.chmury, m.skalaChmur); m.czasChmur = o.czasWiatru; m.sChmur = m.sTla; }
    if (pK && m.wiersz < m.H) {
      const ile = Math.max(4, Math.round(PASEK_TERENU / m.W));
      gl.bindFramebuffer(gl.FRAMEBUFFER, m.ksztalt.f); gl.viewport(0, 0, m.W, m.H); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, m.wiersz, m.W, ile);
      ustawWspolne(pK, oo, m.W, m.H, m.skala); rysuj();
      m.wiersz += ile;
      if (m.wiersz >= m.H && (m.szczyt || pl)) m.glebia = czytajGlebie();
    } else if (pS && m.wiersz >= m.H) {
      if (m.wierszS < 0 && roznica(s, m.sTerenu) > KROK_SLONCA) { m.wierszS = 0; m.sLiczone = s; }
      if (m.wierszS >= 0) {
        const ile = Math.max(4, Math.round(PASEK_SWIATLA / m.W));
        gl.bindFramebuffer(gl.FRAMEBUFFER, m.obraz.f); gl.viewport(0, 0, m.W, m.H); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, m.wierszS, m.W, ile);
        ustawWspolne(pS, { ...o, swiatlo: m.sLiczone }, m.W, m.H, m.skala);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, m.ksztalt.t); gl.uniform1i(u(pS, 'ksztaltT'), 1);
        rysuj();
        m.wierszS += ile;
        if (m.wierszS >= m.H) {
          gl.disable(gl.SCISSOR_TEST);
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, m.obraz.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
          gl.blitFramebuffer(0, 0, m.W, m.H, 0, 0, m.W, m.H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
          m.gotowy ??= kanwa(m.W, m.H);
          const g = m.gotowy.getContext('2d');
          g.clearRect(0, 0, m.W, m.H); g.drawImage(plotno, 0, plotno.height - m.H, m.W, m.H, 0, 0, m.W, m.H);
          m.sTerenu = m.sLiczone; m.wierszS = -1; m.wersja++;
        }
      }
    }
    return { niebo: m.sTla ? m.tlo : null, chmury: m.sChmur ? m.chmury : null, teren: m.gotowy, wersja: m.wersja, klucz: m.klucz, glebia: m.glebia, oko: m.oko, szczyt: m.szczyt, ulica: nr === 9 ? 92 : 64 };
  }
  return { klatka };
}
