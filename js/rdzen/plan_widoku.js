// Wspólne części widoków z planem (js/rdzen/oboz_pracy.js, ruiny_dzungla.js, lesna_huta.js) dla silnika js/rdzen/krajobraz_gl.js:
// zapis brył i lamp, trasy ruchu oraz rysowanie na płótnie z zasłanianiem przez głębię silnika.
// Układ planu (m): u w prawo, v w głąb widoku, z w górę; okno stoi w (0, 0).

export const RAD = Math.PI / 180;
export const liczba = (x) => (Number.isInteger(x) ? `${x}.` : String(x));   // liczba do GLSL
export const gladko = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Łamana jako GLSL: odległość punktu q od odcinków (funkcja odc w planie), wynik w zmiennej d.
export const odcinki = (lista) => lista.flatMap((l) => l.slice(1).map((b, i) => `d = min(d, odc(q, vec2(${l[i].map(liczba)}), vec2(${b.map(liczba)})));`)).join('\n  ');
export const ODC = 'float odc(vec2 p, vec2 a, vec2 b) { p -= a; b -= a; return length(p - b * clamp(dot(p, b) / dot(b, b), 0., 1.)); }';

// ---------- bryły ----------
// Rodzaje: 0 pudło, 1 walec, 2 sklepienie (oś wzdłuż x), 3 siatka ogrodzenia, 4 kratownica (sam szkielet pudła). Tylko na
// terenie leśnym: 5 korona drzewa (elipsoida z liści: u, v, z to środek, x, y, h promienie, w wielkość liścia), 6 kształt planu
// (funkcja ksztalt() z GLSL planu wewnątrz pudła, w wybiera wzór).
export const PUDLO = 0, WALEC = 1, SKLEPIENIE = 2, SIATKA = 3, KRATA = 4, KORONA = 5, KSZTALT = 6;
export const CIEPLE = [1.5, 0.92, 0.46], BIALE = [1.15, 1.25, 1.4];

export function nowyPlan(ziarno = 7919) {
  const dane = [], lampy = [], swiatla = [];                                     // swiatla: punkty z poświatą rysowane przez scenę
  let s = ziarno;
  const los = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  // b: { r: rodzaj, m: materiał, u, v, z, x, y (pół szerokości i głębokości), h, k (obrót, °), p (pochylenie, °), w: parametr }
  const bryla = (b) => [b.u, b.v, b.z || 0, b.r || 0, b.x, b.y, b.h, (b.k || 0) * RAD, b.m, (b.p || 0) * RAD, los(), b.w || 0];
  // Grupa ma kulę otaczającą: promień, który w nią nie trafia, pomija wszystkie jej bryły.
  function grupa(lista) {
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const b of lista) {
      const r = Math.hypot(b.x, b.y) + (b.p ? b.h : 0), dz = b.p ? Math.hypot(b.x, b.h) : 0;
      u0 = Math.min(u0, b.u - r); u1 = Math.max(u1, b.u + r); v0 = Math.min(v0, b.v - r); v1 = Math.max(v1, b.v + r);
      z0 = Math.min(z0, (b.z || 0) - dz - (b.r === KORONA ? b.h : 0)); z1 = Math.max(z1, (b.z || 0) + b.h + dz);
    }
    dane.push([(u0 + u1) / 2, (v0 + v1) / 2, (z0 + z1) / 2, -1, Math.hypot(u1 - u0, v1 - v0, z1 - z0) / 2 + 0.5, lista.length, 0, 0, 0, 0, 0, 0], ...lista.map(bryla));
  }
  const lampa = (u, v, z, zasieg, rgb, blask = 1) => { lampy.push([u, v, z, zasieg, ...rgb, 0, 0, 0, 0, 0]); if (blask) swiatla.push({ u, v, z, rgb, r: blask, mig: 0 }); };
  const maszt = (u, v, h = 13, rgb = CIEPLE, zasieg = 20) => {
    lampa(u, v, h - 0.6, zasieg, rgb);
    return [{ r: WALEC, m: 7, u, v, x: 0.28, y: 0.28, h }, { m: 11, u, v, z: h, x: 1.3, y: 0.5, h: 0.45 }];
  };
  return { dane, lampy, swiatla, los, grupa, lampa, maszt };
}
export const tasma = (a, b, x = 2.2, m = 13) => {                                     // pochyły pomost od punktu a do b [u, v, z]
  const du = b[0] - a[0], dv = b[1] - a[1], dz = b[2] - a[2], pl = Math.hypot(du, dv), dl = Math.hypot(pl, dz);
  return { m, u: (a[0] + b[0]) / 2, v: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, x: dl / 2, y: x, h: x * 1.3, k: Math.atan2(dv, du) / RAD, p: Math.atan2(dz, pl) / RAD };
};
export const podpora = (u, v, h) => ({ r: KRATA, m: 7, u, v, x: 1.8, y: 1.8, h, w: 5 });
// Dane dla silnika: 12 liczb na wiersz, najpierw bryły, po nich lampy.
export const daneSilnika = (p) => ({ dane: Float32Array.from([...p.dane, ...p.lampy].flat()), ile: p.dane.length, lamp: p.lampy.length });

// ---------- ruch ----------
const dlugosci = (l) => l.slice(1).map((b, i) => Math.hypot(b[0] - l[i][0], b[1] - l[i][1], (b[2] || 0) - (l[i][2] || 0)));
export function trasa(punkty) {                                                          // droga (m) → [u, v, z, kąt]
  const dl = dlugosci(punkty), suma = dl.reduce((a, b) => a + b, 0);
  return { suma, w(s) {
    let i = 0; s = Math.min(suma - 0.01, Math.max(0, s));
    while (s > dl[i]) s -= dl[i++];
    const a = punkty[i], b = punkty[i + 1], f = s / dl[i];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * f, Math.atan2(b[1] - a[1], b[0] - a[0])];
  } };
}
export const przenies = (v, [u0, v0, z0], kat, skala = 1) => { const c = Math.cos(kat), s = Math.sin(kat); return [u0 + (v[0] * c - v[1] * s) * skala, v0 + (v[0] * s + v[1] * c) * skala, z0 + v[2] * skala]; };
// Pudło [x0, x1, y0, y1, z0, z1] jako ściany wielokątne.
export function sciany([a, b, c, d, e, f], kolor) {
  const P = [[a, c, e], [b, c, e], [b, d, e], [a, d, e], [a, c, f], [b, c, f], [b, d, f], [a, d, f]];
  return [[4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]].map((q) => ({ p: q.map((i) => P[i]), kolor }));
}

// Pędzle rysujące w układzie planu. kam: rzut okna, obraz: wynik silnika (glebia, oko), slonce: wektor, ciemno: 0–1.
export function pedzle({ ctx, kam, kadr, obraz, slonce, barwa, ciemno }) {
  const az = kam.azymut * RAD, M = kam.px / RAD, P0 = [Math.cos(az), -Math.sin(az)], F0 = [Math.sin(az), Math.cos(az)];
  const na = (u, v, z) => {                                                       // punkt planu → [x, y, odległość, px na metr]
    const q = [u * P0[0] + v * F0[0], u * P0[1] + v * F0[1], z - obraz.oko], d = Math.hypot(...q), p = kam.rzut([q[0] / d, q[1] / d, q[2] / d]);
    return p && [p[0], p[1], d, M * p[2] / d];
  };
  const widac = (p, luz = 6) => p && p[0] > kadr.x && p[0] < kadr.x + kadr.w && p[1] > kadr.y && p[1] < kadr.y + kadr.h && obraz.glebia(p[0] - kadr.x, p[1] - kadr.y) > p[2] - luz;
  const slP = [slonce[0] * P0[0] + slonce[1] * P0[1], slonce[0] * F0[0] + slonce[1] * F0[1], slonce[2]], dzien = 1 - ciemno, sl = gladko(-0.02, 0.15, slonce[2]) * dzien;
  // Bryła ze ścian: tylko ściany zwrócone do nas, od najdalszej; światło jak w silniku (słońce, niebo, nocą lampy).
  function model(lista, gdzie, kat, skala = 1, nocne = 0.16) {
    const w = lista.map((f) => {
      const p = f.p.map((v) => przenies(v, gdzie, kat, skala)), a = p[1].map((v, i) => v - p[0][i]), b = p[2].map((v, i) => v - p[0][i]);
      let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const dl = Math.hypot(...n) || 1; n = n.map((v) => v / dl);
      const ku = -(p[0][0] * n[0] + p[0][1] * n[1] + (p[0][2] - obraz.oko) * n[2]);
      if (ku < 0) { if (!f.dwie) return null; n = n.map((v) => -v); }
      const e = p.map((v) => na(...v)); if (e.some((q) => !q)) return null;
      const j = Math.max(nocne, ((0.30 + 0.12 * n[2]) * dzien + 0.95 * sl * Math.max(0, n[0] * slP[0] + n[1] * slP[1] + n[2] * slP[2])) ** 0.5);
      return { e, d: e.reduce((x, q) => x + q[2], 0) / e.length, kolor: f.kolor.map((v, i) => Math.round(Math.min(255, v * j * (1 + (barwa[i] - 1) * sl)))) };
    }).filter(Boolean).sort((x, y) => y.d - x.d);
    for (const { e, kolor } of w) {
      ctx.beginPath(); e.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath();
      ctx.fillStyle = ctx.strokeStyle = `rgb(${kolor})`; ctx.lineWidth = 0.4; ctx.fill(); ctx.stroke();
    }
  }
  const blask = (p, r, rgb, sila) => {
    if (sila < 0.01) return;
    const g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r), c = rgb.map((v) => Math.round(Math.min(1, v) * 255));
    g.addColorStop(0, `rgba(${c.map((v) => Math.min(255, v + 70))},${Math.min(1, sila).toFixed(3)})`); g.addColorStop(0.25, `rgba(${c},${(sila * 0.36).toFixed(3)})`); g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g; ctx.fillRect(p[0] - r, p[1] - r, r * 2, r * 2);
  };
  const klab = (p, r, jasnosc, sila, ton = [205, 188, 168]) => {                  // kłąb pyłu, dymu albo mgły
    const c = ton.map((v) => Math.round(jasnosc * v)).join(','), g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r);
    g.addColorStop(0, `rgba(${c},${sila.toFixed(3)})`); g.addColorStop(1, `rgba(${c},0)`); ctx.fillStyle = g; ctx.fillRect(p[0] - r, p[1] - r, r * 2, r * 2);
  };
  const jasnosc = 0.10 + 0.9 * dzien * (0.35 + 0.65 * sl);
  return { na, widac, model, blask, klab, sl, dzien, jasnosc };
}

// ---------- las (GLSL wspólny dla planów na terenie leśnym) ----------
// n3: szum przestrzenny. korony(): las daleki jako powierzchnia (oczko siatki, wysokości, gęstość, udział drzew iglastych).
// liscie(): czy w punkcie korony jest liść. Materiały: 21 liście, 22 kora, 23 igły; lisc: ile światła przechodzi na wylot.
export const LAS = `
float n3(vec3 p) { float z = floor(p.z), f = p.z - z; f = f * f * (3. - 2. * f); return mix(n(p.xy + z * vec2(37., 17.)), n(p.xy + (z + 1.) * vec2(37., 17.)), f); }
float b2(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }
float korony(vec2 p, float oczko, float h0, float h1, float gesto, float igly, int o) {
  float m = 0.;
  for (int k = 0; k < 3; k++) {
    vec2 q = (k == 0 ? p : k == 1 ? OBR * p + 57. : OBR * OBR * p + 131.) / oczko, i = floor(q); vec4 r = T(i + float(k) * 91.); if (r.x > gesto) continue;
    float d = length(q - i - .5 - (r.yz - .5) * .24) / (.27 + .11 * r.w), H = mix(h0, h1, r.y * r.y * .7 + .3 * r.z);
    d *= 1. + .16 * n(p / (oczko * .17) + r.x * 40.) + .07 * n(p / (oczko * .05)); if (d >= 1.) continue;
    float w = r.w > 1. - igly ? 1. - d : .55 + .45 * sqrt(1. - d * d) + .05 * n(p / (oczko * .11)) + (o > 5 ? .035 * n(p / (oczko * .035)) : 0.);
    m = max(m, H * w);
  }
  return m;
}
bool liscie(vec3 k, float L, float los, float prog) { k += los * 70.; return n3(k / (L * 4.5)) * .55 + n3(k / L) * .75 > prog; }
float lisc = 0.;
bool materialLasu(float m, vec3 q, inout vec3 Nn, vec3 p, vec4 B, vec4 C, float t, float drob, out vec3 a) {
  if (m == 21.) {
    float L = max(C.w, .0016 * t), g = clamp(length(q / B.xyz), 0., 1.), k = n3(p / L), w = n3(p / (L * 3.7) + 5.); lisc = .55;
    a = mix(t1, t0, clamp(.5 + .5 * w + .3 * k, 0., 1.)) * (.45 + .75 * g * g) * (.80 + .45 * k) * mix(vec3(1.), vec3(1.30, 1.06, .62), C.z * C.z * .7);
    Nn = normalize(Nn + .85 * vec3(k, n3(p / L + 19.), n3(p / L + 43.))); return true;
  }
  if (m == 22.) { a = mix(vec3(.115, .095, .072), vec3(.075, .095, .045), smoothstep(-.2, .5, n(vec2(p.x + p.y, p.z * .4)))) * (.8 + .5 * n(vec2((q.x + q.y) * 5., q.z * .8))); return true; }
  if (m == 23.) { float L = max(.35, .0016 * t), k = n3(p / vec3(L, L, L * .6)), g = length(q.xy) / (B.x * max(.05, 1. - q.z / B.z)); lisc = .25;
    a = mix(t1 * vec3(.62, .80, .80), t0 * vec3(.70, .92, .78), .5 + .5 * k) * (.35 + .6 * clamp(g, 0., 1.)) * (.8 + .4 * C.z); Nn = normalize(Nn + .6 * vec3(k, n3(p / L + 19.), n3(p / L + 43.) + .2)); return true; }
  return false;
}
// Świerk wewnątrz pudła (wzór dla ksztalt()): piętra gałęzi, poszarpany brzeg.
float swierk(vec3 k, vec4 b, float los) {
  float z = clamp(k.z / b.z, 0., 1.), a = atan(k.y, k.x), pietro = fract(k.z / (b.z * .085) + los * 9. + .12 * sin(a * 3. + los * 40.));
  return max((length(k.xy) - b.x * (1. - z) * (.58 + .38 * (1. - pietro)) - .22 * n3(k * 1.6 + los * 50.) - .12 * n3(k * 4.3)) * .5, k.z - b.z);
}
`;

// Drzewa rosnące blisko okna, z brył: pień i kilka kęp liści. r: promień korony, h: wysokość, lisc: wielkość liścia (m).
export function drzewo(los, { u, v, h, r, z = 0, lisc = 0.55, kepy = 6, plasko = 0.5, odKorony = 0.55 }) {
  const w = [{ r: WALEC, m: 22, u, v, z: z - 1, x: Math.max(0.28, h * 0.018), y: Math.max(0.28, h * 0.018), h: h * 0.86 }];
  for (let i = 0; i < kepy; i++) {
    const a = i * 2.4 + los() * 1.2, o = i ? r * (0.38 + 0.30 * los()) : 0, q = r * (i ? 0.40 + 0.18 * los() : 0.62), hz = q * plasko * (1 + 0.5 * los());
    w.push({ r: KORONA, m: 21, u: u + o * Math.cos(a), v: v + o * Math.sin(a), z: z + (i ? h * (odKorony + (0.94 - odKorony) * los()) : h) - hz, x: q, y: q * (0.85 + 0.3 * los()), h: hz, w: lisc });
  }
  return w;
}
export const swierk = (los, { u, v, h, r, z = 0, w = 0 }) => ({ r: KSZTALT, m: 23, u, v, z: z - 0.5, x: r, y: r, h, k: los() * 90, w });
