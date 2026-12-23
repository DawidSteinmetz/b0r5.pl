'use strict';
// Wnętrza (piętra Śledztw) w pełnym 3D: ściany, drzwi, podłogi i meble jako siatka z kodu, rysowana tym samym rdzeniem co Sentinel Desantu
// i statek wypraw (BRYLY3D w statek3d.js): te same narzędzia brył, blacha, brud, słońce, mapa cienia i kamera. Sam silnik statku rysuje jeden
// obracany kadłub, więc piętro ma własny program: dochodzą lampy lokali, materiały podłóg i podział na kafle.
// Piętro stoi, więc obraz powstaje raz na kafel ekranu (przy danym zbliżeniu) i co klatkę jest tylko przenoszony. Ludzie są rysowani osobno;
// zaslon() dorysowuje na nich to, co stoi bliżej kamery (jak zaslon() statku), a wysokie rzeczy przepuszczają obraz, żeby nikt nie zniknął.
// Jednostki planu jak w sledztwa_scena.js (10 j. = 1 m), x w prawo w dół, y w lewo w dół, z w górę. Bez WebGL 2 gotowy() jest fałszem.
globalThis.WNETRZE3D = (() => {
  const { siatka, GLSL, SW, OKO, jedn, kros, program, bufor, mapaCienia } = globalThis.BRYLY3D;
  const GLEB = 110, KOR = 44, WINDA = 44, P = 100, NISKA = 7, WYSOKA = 34, GR = 1.5;      // GR: połowa grubości ściany
  const IA = 0.73, IB = 0.365, KZ = 0.9, KAFEL = 512;
  const HAZ = 7, PLYTKI = 8, DESKI = 9, DYWAN = 10, BETON = 11, PLYTA = 12, DROBNE = 13, TYNK = 14, TKANINA = 15, KASYNO = 17, EKRAN = 18, LISCIE = 19, OKNO = 20, BLACHA = 21;
  const kol = (h, f = 1) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255 * f, ((n >> 8) & 255) / 255 * f, (n & 255) / 255 * f]; };
  const razy = (k, f) => k.map((v) => v * f);

  // ---------- Shader ----------
  const WS = `#version 300 es
precision highp float; layout(location=0) in vec3 a_p; layout(location=1) in vec3 a_n; layout(location=2) in vec3 a_k; layout(location=3) in vec3 a_m;
uniform mat3 uV, uS; uniform vec3 uSp; uniform vec4 uK; uniform highp int uTryb;
out vec3 v_p, v_n, v_k, v_w, v_s; flat out vec2 v_m; out float v_l;
void main(){ v_w = a_p; v_p = a_p * 1.5; v_n = a_n; v_k = a_k; v_m = a_m.xy; v_l = a_m.z * .15; v_s = uS * a_p + uSp;
  if (uTryb == 1) { gl_Position = vec4(v_s, 1.); return; }
  vec3 e = uV * a_p; gl_Position = vec4(e.x * uK.x + uK.z, e.y * uK.y + uK.w, -e.z / 200., 1.); }`;
  const FS = `#version 300 es
precision highp float; in vec3 v_p, v_n, v_k, v_w, v_s; flat in vec2 v_m; in float v_l; out vec4 o;
uniform highp int uTryb; uniform vec3 uL, uOko; uniform float uProg, uAlfa; uniform vec4 uPok; uniform vec4 uLp[4]; uniform vec3 uLk[4]; uniform highp sampler2DShadow uMapa;
${GLSL.SZUM}
${GLSL.SWIATLO}
// Fuga siatki o oczku w: 1 na linii. Cieńsza niż piksel blednie zamiast migotać.
float fuga(vec2 p, vec2 w, float gr, float fw){ vec2 a = mod(p, w); a = min(a, w - a); float d = min(a.x, a.y), g = max(gr, fw * .6); return (1. - smoothstep(g * .5, g * 1.5, d)) * clamp(gr * 1.6 / fw, .3, 1.); }
void main(){
  if (uTryb == 1) { o = vec4(1.); return; }
  if ((v_w.x + v_w.y) * 10. < uProg) discard;
  vec3 n = normalize(v_n), q = abs(normalize(cross(dFdx(v_p), dFdy(v_p)))); int m = int(v_m.x + .5); vec3 k = v_k;
  vec2 uv = m == 1 ? vec2(v_p.x, v_l) : q.z > .62 ? v_p.xy : q.y > q.x ? v_p.xz : v_p.yz; float blask = .12, brud = 1.;
  float fw = max(length(fwidth(uv)), .001);
  if (m == 5) { o = vec4(k * 1.1, 1.) * uAlfa; return; }
  if (m == 18) { vec2 e = v_w.z < .01 ? v_w.xy : vec2(v_w.x + v_w.y, v_w.z); float w = step(.45, h1(floor(vec2(e.x * 5., e.y * 26.)))) * step(.35, fract(e.y * 13.)); o = vec4(k * (.34 + .75 * w), 1.) * uAlfa; return; }
  if (m == 20) {                                                              // okno: noc nad miastem, wieże z zapalonymi oknami
    float x = v_w.x + v_w.y, z = v_w.z; vec3 s = mix(vec3(.10, .07, .13), vec3(.03, .05, .10), smoothstep(1., 2.8, z)); float kol = floor(x * 2.3), w = 1. + 1.5 * h1(vec2(kol, 4.));
    if (z < w) { s = vec3(.035, .045, .07); vec2 c = vec2(x * 14., z * 11.); s += vec3(1., .72, .4) * .75 * step(.8, h1(floor(c))) * step(.3, fract(c.x)) * step(.35, fract(c.y)); }
    float sk = smoothstep(.06, .0, abs(fract((x + z) * .28) - .5) - .1); o = vec4(s + sk * .03, 1.) * uAlfa; return; }
  if (m == 0 || m == 1) {
${GLSL.PANEL('vec3(.40, .42, .43)')}
  }
  ${GLSL.KRATA}
  if (m == 7) { k = mix(vec3(.74, .55, .16), vec3(.12), smoothstep(-.06, .06, abs(fract((v_w.x + v_w.y + v_w.z) * 1.8) - .5) - .25)); k *= .75 + .4 * fbm(uv * 3.); }
  if (m == 8 || m == 13) { float w = m == 8 ? 1.5 : .45; vec2 id = floor(v_w.xy / (w / 1.5)); if (q.z < .62) id = floor(uv / w); k *= .88 + .2 * h1(id + 3.); k *= 1. - .5 * fuga(uv, vec2(w), m == 8 ? .035 : .025, fw); blask = m == 8 ? .32 : .26; k *= .94 + .12 * szum(uv * 9.); }
  if (m == 9) { vec2 u = q.z > .62 ? uv.yx : uv; u = v_m.y > .5 ? uv : u; float r = floor(u.y / .33); vec2 p = vec2(u.x + h1(vec2(r, 2.)) * 5., u.y); float id = h1(vec2(floor(p.x / 2.6), r)); k *= .74 + .42 * id; k *= .84 + .3 * fbm(vec2(p.x * .8, p.y * 16.) + id * 40.); k *= 1. - .6 * fuga(p, vec2(2.6, .33), .02, fw); blask = .2; }
  if (m == 10 || m == 15) { float s = szum(uv * 38.) * .6 + szum(uv * 90.) * .4; k *= .78 + .42 * s; if (m == 15) k *= .9 + .16 * fbm(uv * 2.); blask = 0.; brud = .45; }
  if (m == 11) { float s = fbm(uv * .7 + 9.), p = fbm(uv * 1.9 + 50.); k *= .82 + .34 * s; k *= 1. - .28 * smoothstep(.56, .72, p); k *= 1. - .42 * fuga(uv, vec2(3.75), .03, fw); float ry = abs(fbm(uv * .9 + 77.) - .5); k *= 1. - .3 * (1. - smoothstep(.0, .008 + fw * .15, ry)); blask = .06; }
  if (m == 12) {                                                              // płyta lądowiska: grube segmenty, ślady silników, wytarcia
    vec2 w = vec2(3.75); k *= .86 + .2 * h1(floor(uv / w)); k *= 1. - .62 * fuga(uv, w, .06, fw); vec2 c = abs(mod(uv, w) - w * .5); float sr = length(c - w * .5 + .42); k *= 1. - .45 * (1. - smoothstep(.09, .13, sr)); float s = fbm(uv * .35 + 21.); k *= 1. - .5 * smoothstep(.52, .74, s); k *= .85 + .3 * fbm(uv * vec2(5., .8)); blask = .2; }
  if (m == 14) { k *= .93 + .12 * fbm(uv * 1.3); k *= .97 + .06 * szum(uv * 24.); blask = .03; brud = .6; }
  if (m == 17) { vec2 g = uv / 1.8, i = floor(g), f = fract(g) - .5; float d = abs(f.x) + abs(f.y), r = length(f); k = mix(k, k * 1.75 + vec3(.04, .0, .01), smoothstep(.02, -.02, abs(d - .36) - .035)); k = mix(k, vec3(.62, .44, .16), smoothstep(.02, -.02, r - .09) * .8); k *= .8 + .4 * szum(uv * 40.); blask = 0.; brud = .4; }
  if (m == 19) { k *= .6 + .75 * szum(uv * 7.); blask = .1; brud = 0.; }
  if (m == 21) { float r = abs(fract(uv.x * 2.2) - .5); k *= .8 + .32 * smoothstep(.12, .3, r); blask = .22; }
  if (m != 3 && m != 4) { vec3 k0 = k; ${GLSL.BRUD('.32', '')} k = mix(k0, k, brud * .8); }
  vec3 sm = v_s * .5 + .5; float ndl = max(dot(n, uL), 0.), c = 0.; ${GLSL.CIEN('3000.')}
  float sp = pow(max(dot(n, normalize(uL + uOko)), 0.), m == 3 ? 60. : 22.);
  vec3 kol = slonce(k, n, ndl, c, sp, m == 3 ? .9 : blask, 5.) * .5;
  for (int i = 0; i < 4; i++) { vec3 d = uLp[i].xyz - v_w; float r = length(d), s = clamp(1. - r / uLp[i].w, 0., 1.); if (s <= 0.) continue; d /= r; float w = max(dot(n, d) * .85 + .15, 0.); kol += uLk[i] * (k * w * 1.5 + blask * 1.6 * pow(max(dot(n, normalize(d + uOko)), 0.), 30.)) * s * s; }
  if (v_m.y > .5 && v_m.y < 1.5) { vec2 e = min(v_w.xy - uPok.xy, uPok.zw - v_w.xy); kol *= mix(.45, 1., smoothstep(-.05, .8, min(e.x, e.y))); }      // cień przy ścianach na podłodze
  else if (q.z < .5) kol *= mix(.62, 1., smoothstep(0., .42, v_w.z));                                                                               // i przy podłodze na ścianach i meblach
  if (m == 3) kol += k * .55;
  o = vec4(pow(kol, vec3(.92)), 1.) * uAlfa; }`;

  // ---------- Kontekst ----------
  let gl = null, cv = null, prog, U, buf = null, sm = null, stan = 0, dane = null;      // stan: 0 nie próbowano, 1 działa, -1 brak
  function start() {
    if (stan) return stan > 0; stan = -1;
    try {
      if (!cv) {
        cv = document.createElement('canvas'); cv.width = cv.height = KAFEL;
        cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stan = -1; warstwy.length = 0; }); cv.addEventListener('webglcontextrestored', () => { stan = 0; gl = null; buf = null; if (dane) wgraj(); });
      }
      gl = cv.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true }); if (!gl) return false;
      ({ prog, U } = program(gl, WS, FS, ['uV', 'uS', 'uSp', 'uK', 'uTryb', 'uL', 'uOko', 'uProg', 'uAlfa', 'uPok', 'uLp', 'uLk', 'uMapa']));
      sm = mapaCienia(gl, 3000, 1500); gl.enable(gl.DEPTH_TEST); stan = 1;
    } catch (e) { console.warn('Wnętrza 3D niedostępne, zostaje rysunek 2D.', e); stan = -1; }
    return stan > 0;
  }

  // ---------- Siatka piętra ----------
  let S, B, ob = [], ruch = {};                            // ob: przedmioty {od, ile, box, k (głębia; null: liczona dla każdego punktu), h, lampy, pok}
  // Wstawia bryły narysowane w układzie własnym (u w prawo, v ku przodowi, z w górę): obrót o kat i przesunięcie do (x, y).
  function wstaw(x, y, kat, fn) {
    const D = S.D, od = D.length; fn(); const c = Math.cos(kat), s = Math.sin(kat);
    for (let i = od; i < D.length; i += 12) { const a = D[i], b = D[i + 1], e = D[i + 3], f = D[i + 4]; D[i] = x + a * c - b * s; D[i + 1] = y + a * s + b * c; D[i + 3] = e * c - f * s; D[i + 4] = e * s + f * c; }
  }
  function przedmiot(o, fn) {
    const od = S.ile; fn(); const D = S.D, b = [1e9, 1e9, -1e9, -1e9, 0]; if (S.ile === od) return null;
    for (let i = od * 12; i < D.length; i += 12) { b[0] = Math.min(b[0], D[i]); b[1] = Math.min(b[1], D[i + 1]); b[2] = Math.max(b[2], D[i]); b[3] = Math.max(b[3], D[i + 1]); b[4] = Math.max(b[4], D[i + 2]); }
    const q = { od, ile: S.ile - od, box: b, h: b[4], k: null, ...o }; ob.push(q); return q;
  }
  const bx = (u0, u1, v0, v1, z0, z1, k, mat = B.GLADKI, gora) => B.pud(u0, u1, v0, v1, z0, z1, k, mat, 0, gora ? { gora } : {});
  const wal = (u, v, z0, z1, r, k, r2 = r, n = 12) => B.rura([u, v, z0], [u, v, z1], r, k, 0, n, r2);
  const lez = (a, b, r, k, n = 10) => B.rura(a, b, r, k, 0, n);
  const plat = (x0, y0, x1, y1, z, k, mat, cz = 0) => B.sciana([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [(x0 + x1) / 2, (y0 + y1) / 2, z - 9], k, mat, cz);
  const krag = (x, y, r0, r1, z, k, mat = B.GLADKI, n = 48) => { for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, b = (i + 1) / n * 2 * Math.PI, p = (r, q) => [x + Math.cos(q) * r, y + Math.sin(q) * r, z]; B.sciana([p(r0, a), p(r1, a), p(r1, b), p(r0, b)], [x, y, z - 9], k, mat, 0); } };
  const STAL = [0.36, 0.39, 0.41], CIEM = [0.13, 0.14, 0.155], GRAF = [0.21, 0.225, 0.245], JAS = [0.52, 0.54, 0.55], GUMA = [0.07, 0.07, 0.075], DREW = [0.34, 0.215, 0.125], CZER = [0.9, 0.16, 0.1], CYJ = [0.3, 0.85, 0.95], ZLO = [0.95, 0.66, 0.2], ZIE = [0.35, 0.9, 0.45];

  // Meble i rekwizyty. w: szerokość, d: głębokość, h: wysokość; tył przy v = 0, przód (pulpit, ekran, drzwiczki) przy v = d. t: motyw lokalu, r: los.
  const pudla = (u0, u1, v0, v1, z, hm, r) => { for (let u = u0; u < u1 - 1.5;) { const s = Math.min(u1 - u, 2 + r() * 3.4), h = hm * (0.45 + r() * 0.5); if (r() > 0.14) { const k = [[0.42, 0.36, 0.25], [0.24, 0.31, 0.36], [0.38, 0.2, 0.15], [0.3, 0.33, 0.27], [0.45, 0.45, 0.43]][Math.floor(r() * 5)]; bx(u + 0.2, u + s - 0.2, v0 + r() * 0.7, v1 - r() * 0.7, z, z + h, k, B.GLADKI, razy(k, 1.15)); if (r() > 0.5) bx(u + s * 0.3, u + s * 0.7, v1 - 0.6, v1 + 0.05, z + h * 0.35, z + h * 0.7, [0.72, 0.7, 0.62]); } u += s; } };
  const ekran = (u0, u1, v, z0, z1, k, gr = 0.5) => { bx(u0, u1, v - gr, v, z0, z1, CIEM); B.sciana([[u0 + 0.35, v + 0.04, z0 + 0.35], [u1 - 0.35, v + 0.04, z0 + 0.35], [u1 - 0.35, v + 0.04, z1 - 0.35], [u0 + 0.35, v + 0.04, z1 - 0.35]], [(u0 + u1) / 2, v - 9, z0], k, EKRAN, 0); };
  const M = {
    skrzynia({ w, d, h, r }) {
      const p = [STAL, [0.44, 0.4, 0.3], [0.25, 0.33, 0.38], [0.46, 0.27, 0.15]], n = h > 11 ? 2 : 1;
      for (let i = 0; i < n; i++) { const k = p[Math.floor(r() * 4)], z = i * h / n, H = h / n - (i < n - 1 ? 0.3 : 0), s = i * r() * 1.4;
        bx(s + 0.3, w - 0.3, 0.3, d - s - 0.3, z + 0.5, z + H - 0.8, k, B.PANEL); bx(s, w, 0, d - s, z + H - 1.1, z + H, razy(k, 1.18)); bx(s, w, 0, d - s, z, z + 0.7, razy(k, 0.7));
        for (const u of [s, w - 0.9]) for (const v of [0, d - s - 0.9]) bx(u, u + 0.9, v, v + 0.9, z, z + H, razy(k, 0.8));
        bx(s + (w - s) * 0.36, s + (w - s) * 0.64, d - s - 0.1, d - s + 0.12, z + H - 2.2, z + H - 1.2, JAS); if (r() > 0.4) bx(s + 1.5, s + 3, d - s - 0.3, d - s - 0.22, z + 1.6, z + 2.8, [0.8, 0.76, 0.6]); }
    },
    paleta({ w, d, h, r }) {
      for (const v of [0.3, d / 2 - 0.5, d - 1.3]) bx(0, w, v, v + 1, 0, 0.9, razy(DREW, 0.8), DESKI); for (let u = 0; u < w - 1; u += 2.2) bx(u, u + 1.8, 0, d, 0.9, 1.3, DREW, DESKI);
      const k = [[0.45, 0.37, 0.24], [0.33, 0.36, 0.38], [0.4, 0.42, 0.33]][Math.floor(r() * 3)], n = Math.max(1, Math.round((h - 1.3) / 4.5)), H = (h - 1.3) / n;
      for (let i = 0; i < n; i++) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { if (i === n - 1 && r() < 0.25) continue; const q = razy(k, 0.86 + r() * 0.3); bx(0.6 + a * (w - 1) / 2, a * (w - 1) / 2 + (w - 1) / 2 + 0.3, 0.6 + b * (d - 1) / 2, b * (d - 1) / 2 + (d - 1) / 2 + 0.3, 1.3 + i * H, 1.3 + (i + 1) * H - 0.15, q, TYNK); }
      for (const u of [w * 0.28, w * 0.72]) bx(u, u + 0.5, 0.45, d - 0.35, 1.2, h + 0.08, GUMA);
    },
    beczki({ w, d, h, r }) { const n = w > 9 ? [[0.27, 0.3], [0.73, 0.33], [0.5, 0.74]] : [[0.5, 0.5]]; for (const [a, b] of n) { const R = Math.min(w > 9 ? w * 0.23 : w * 0.45, d * 0.46), k = [[0.5, 0.28, 0.13], [0.2, 0.32, 0.4], [0.35, 0.38, 0.3], [0.52, 0.45, 0.18]][Math.floor(r() * 4)], H = h * (0.9 + r() * 0.1); wal(a * w, b * d, 0, H, R, k, R, 16); for (const z of [0.1, H * 0.33, H * 0.66, H - 0.55]) wal(a * w, b * d, z, z + 0.5, R + 0.22, razy(k, 0.75), R + 0.22, 16); wal(a * w, b * d, H, H + 0.1, R * 0.82, razy(k, 0.6), R * 0.82, 16); wal(a * w + R * 0.4, b * d, H, H + 0.4, 0.5, JAS); } },
    regal({ w, d, h, r }) {
      const K = [0.5, 0.3, 0.12], n = Math.max(2, Math.round(h / 5.5)); for (let u = 0; u <= w + 0.01; u += w / Math.max(1, Math.round(w / 16))) for (const v of [0, d - 0.8]) bx(Math.min(u, w - 0.8), Math.min(u, w - 0.8) + 0.8, v, v + 0.8, 0, h, [0.17, 0.24, 0.32]);
      for (let i = 0; i < n; i++) { const z = 0.8 + i * (h - 1) / n; for (const v of [0.1, d - 0.7]) bx(0, w, v, v + 0.6, z - 0.6, z, K); bx(0.2, w - 0.2, 0.2, d - 0.2, z, z + 0.25, STAL, B.KRATA); pudla(1, w - 1, 0.8, d - 0.8, z + 0.25, (h - 1) / n - 1, r); }
    },
    regal_akta({ w, d, h, r }) {
      bx(0, w, 0, d, 0, 0.8, CIEM); for (const u of [0, w - 0.5]) bx(u, u + 0.5, 0, d, 0, h, GRAF); bx(0, w, 0, 0.4, 0, h, razy(GRAF, 0.8)); bx(0, w, 0, d, h - 0.5, h, STAL);
      const n = Math.round(h / 4); for (let i = 0; i < n; i++) { const z = 0.8 + i * (h - 1.3) / n; bx(0.4, w - 0.4, 0.3, d - 0.1, z, z + 0.25, STAL); for (let u = 0.8; u < w - 1.4;) { const s = 0.5 + r() * 0.7; if (r() > 0.12) bx(u, u + s, 0.6, d - 0.5, z + 0.25, z + 2.2 + r() * 0.6, [[0.2, 0.3, 0.42], [0.45, 0.16, 0.13], [0.5, 0.46, 0.34], [0.2, 0.33, 0.25], [0.3, 0.3, 0.32]][Math.floor(r() * 5)]); u += s + 0.08; } bx(0.6, 1.4, d - 0.1, d, z + 0.05, z + 0.2, CYJ, B.BLEKIT); }
    },
    kontener({ w, d, h, r }) {
      const k = [[0.42, 0.2, 0.13], [0.2, 0.31, 0.38], [0.36, 0.38, 0.28]][Math.floor(r() * 3)]; bx(0.4, w - 0.4, 0.4, d - 0.4, 0.8, h - 0.6, k, BLACHA, razy(k, 1.1));
      for (const u of [0, w - 1.1]) for (const v of [0, d - 1.1]) bx(u, u + 1.1, v, v + 1.1, 0, h, razy(k, 0.7)); for (const z of [0.2, h - 0.9]) { bx(0, w, 0, 0.9, z, z + 0.9, razy(k, 0.75)); bx(0, w, d - 0.9, d, z, z + 0.9, razy(k, 0.75)); bx(0, 0.9, 0, d, z, z + 0.9, razy(k, 0.75)); bx(w - 0.9, w, 0, d, z, z + 0.9, razy(k, 0.75)); }
      for (let u = 2; u < w - 1; u += 3) bx(u, u + 0.5, 0.6, d - 0.6, h - 0.6, h - 0.3, razy(k, 0.85)); for (const v of [d * 0.3, d * 0.62]) lez([w - 0.2, v, 1.2], [w - 0.2, v, h - 1.2], 0.25, JAS, 6); bx(w * 0.1, w * 0.32, d - 0.42, d - 0.3, h * 0.45, h * 0.7, [0.75, 0.72, 0.62]);
    },
    wozek({ w, d, h, r }) { bx(0.6, w - 0.6, 0.6, d - 0.6, 1.6, 2.6, [0.5, 0.36, 0.13], B.PANEL, STAL); bx(0.3, w - 0.3, 0.3, 1, 1.4, 2.9, GUMA); bx(0.3, w - 0.3, d - 1, d - 0.3, 1.4, 2.9, [0.6, 0.5, 0.2], HAZ); for (const u of [2, w - 4]) for (const v of [1.2, d - 3]) bx(u, u + 2, v, v + 1.8, 0.7, 1.6, CIEM); bx(1.6, w - 1.6, 1.6, d - 1.6, 0.8, 1.1, CYJ, B.BLEKIT); for (const v of [1.2, d - 1.2]) lez([0.8, v, 2.6], [-0.4, v, h], 0.25, JAS, 6); lez([-0.4, 1.2, h], [-0.4, d - 1.2, h], 0.32, GUMA, 6); pudla(2.5, w - 1.5, 1.6, d - 1.6, 2.6, 5, r); },
    slupek({ w, d, h, r }) { wal(w / 2, d / 2, 0, 0.6, w * 0.5, CIEM, w * 0.42); wal(w / 2, d / 2, 0.6, h, 0.55, [0.62, 0.46, 0.14], 0.5, 8); wal(w / 2, d / 2, h * 0.5, h * 0.62, 0.62, GUMA, 0.6, 8); wal(w / 2, d / 2, h, h + 0.9, 0.7, r() > 0.5 ? CZER : ZLO, 0.5, 8); },
    lampa_plyty({ w, d }) { wal(w / 2, d / 2, 0, 0.5, w / 2, CIEM, w * 0.4); const od = S.D.length; wal(w / 2, d / 2, 0.5, 0.75, w * 0.3, [0.45, 0.9, 1]); for (let i = od; i < S.D.length; i += 12) S.D[i + 9] = B.BLEKIT; },
    dystrybutor({ w, d, h }) { bx(0, w, 0, d, 0, 0.9, STAL, HAZ); bx(0.8, w * 0.5, 1, d - 1, 0.9, h, [0.5, 0.33, 0.14], B.PANEL, JAS); ekran(1.3, w * 0.5 - 0.5, d - 0.95, h * 0.62, h * 0.88, CYJ); bx(1.6, w * 0.5 - 0.8, d - 1.05, d - 0.8, h * 0.3, h * 0.5, CIEM, B.KRATA); wal(w * 0.76, d * 0.45, 0.9, h * 0.86, w * 0.19, STAL, w * 0.19, 18); wal(w * 0.76, d * 0.45, h * 0.86, h * 0.98, w * 0.19, JAS, w * 0.08, 18); for (const z of [0.25, 0.6]) wal(w * 0.76, d * 0.45, h * z, h * z + 0.4, w * 0.2, CIEM, w * 0.2, 18);
      let p = [w * 0.3, d - 0.9, h * 0.55]; for (let i = 1; i <= 9; i++) { const a = i / 9, q = [w * (0.3 + 0.55 * a), d + 0.4 + Math.sin(a * 9) * 1.6 + a * 2.5, Math.max(0.35, h * 0.55 * (1 - a * 2.4))]; lez(p, q, 0.35, GUMA, 6); p = q; } wal(p[0], p[1], 0.1, 0.8, 0.7, ZLO); },
    zbiornik({ w, d, h }) { const R = Math.min(d, h) * 0.42; for (const u of [w * 0.2, w * 0.74]) bx(u, u + 1.4, d / 2 - R, d / 2 + R, 0, h * 0.45, STAL); B.toczone(d / 2, h * 0.56, [[0, 0.05], [0.5, R * 0.62], [1.8, R * 0.95], [2.6, R], [w * 0.5, R], [w - 2.6, R], [w - 1.8, R * 0.95], [w - 0.5, R * 0.62], [w, 0.05]], [0.46, 0.47, 0.44], B.WALEC, 22); for (const u of [w * 0.32, w * 0.66]) lez([u, d / 2, h * 0.56], [u + 0.7, d / 2, h * 0.56], R + 0.15, [0.55, 0.3, 0.12], 22); wal(w / 2, d / 2, h * 0.56 + R - 0.2, h * 0.56 + R + 1.1, 1.3, JAS); lez([w * 0.85, d / 2 + R * 0.7, h * 0.35], [w * 0.85, d + 0.6, 0.4], 0.35, GUMA, 6); },
    smigacz({ w, d, h, r }) {      // śmigacz osobowy: kadłub w klin, kokpit z szybą, trzy silniki z tyłu
      const k = [[0.52, 0.27, 0.16], [0.3, 0.38, 0.42], [0.5, 0.46, 0.36]][Math.floor(r() * 3)], c = d / 2; B.klin([w * 0.14, w * 0.96, c - d * 0.3, c + d * 0.3, 2], [w * 0.1, w * 0.86, c - d * 0.36, c + d * 0.36, h * 0.52], k, B.PANEL); B.klin([w * 0.1, w * 0.86, c - d * 0.36, c + d * 0.36, h * 0.52], [w * 0.12, w * 0.6, c - d * 0.27, c + d * 0.27, h * 0.7], razy(k, 1.1), B.PANEL);
      bx(w * 0.24, w * 0.5, c - d * 0.2, c + d * 0.2, h * 0.62, h * 0.72, GUMA); for (const v of [-0.1, 0.1]) { bx(w * 0.26, w * 0.36, c + d * v - d * 0.07, c + d * v + d * 0.07, h * 0.7, h * 0.78, [0.36, 0.22, 0.14], TKANINA); bx(w * 0.235, w * 0.265, c + d * v - d * 0.07, c + d * v + d * 0.07, h * 0.7, h * 1.02, [0.36, 0.22, 0.14], TKANINA); }
      B.klin([w * 0.5, w * 0.52, c - d * 0.24, c + d * 0.24, h * 0.7], [w * 0.44, w * 0.455, c - d * 0.19, c + d * 0.19, h * 1.02], [0.12, 0.2, 0.24], B.SZYBA); for (const [v, z] of [[-0.42, 0.55], [0.42, 0.55], [0, 0.95]]) { B.toczone(c + d * v, h * z, [[0, 0.7], [0.2, 1.25], [4, 1.55], [w * 0.28, 1.35], [w * 0.31, 0.7], [w * 0.315, 0.02]], JAS, B.WALEC, 14); B.toczone(c + d * v, h * z, [[0.1, 0.02], [0.05, 0.75]], CIEM, B.GLADKI, 14); }
      for (const v of [-0.22, 0.22]) bx(w * 0.93, w * 0.965, c + d * v - 0.7, c + d * v + 0.7, 2.6, 3.4, [1, 0.9, 0.7], B.BLEKIT); bx(w * 0.2, w * 0.8, c - d * 0.2, c + d * 0.2, 1.2, 2, CIEM);
    },
    stol_warsztat({ w, d, h, r }) {
      for (const u of [0.3, w - 1.5]) for (const v of [0.3, d - 1.5]) bx(u, u + 1.2, v, v + 1.2, 0, h - 0.7, STAL); bx(0, w, 0, d, h - 0.8, h, razy(DREW, 0.9), DESKI); bx(0.8, w * 0.42, 0.6, d - 0.4, h * 0.3, h - 0.8, [0.45, 0.17, 0.12], B.GLADKI); for (let i = 1; i < 3; i++) bx(1.5, w * 0.42 - 0.8, d - 0.42, d - 0.3, h * (0.3 + 0.2 * i), h * (0.3 + 0.2 * i) + 0.35, JAS);
      bx(0.4, w - 0.4, 0, 0.35, h, h + 6, GRAF, B.PANEL); for (let u = 1.6; u < w - 2; u += 1.7) { const L = 1.2 + r() * 2.6; bx(u, u + 0.45, 0.35, 0.7, h + 5 - L, h + 5, r() > 0.4 ? JAS : [0.6, 0.2, 0.1]); } wal(w * 0.7, d * 0.45, h, h + 1.6, 1.5, STAL, 1.2); bx(w * 0.52, w * 0.6, d * 0.3, d * 0.75, h, h + 1.6, [0.2, 0.33, 0.42]); bx(w * 0.85, w * 0.93, d * 0.2, d * 0.7, h, h + 1.1, [0.5, 0.4, 0.15]); lez([w * 0.2, d * 0.6, h + 0.25], [w * 0.36, d * 0.4, h + 0.25], 0.25, JAS, 6);
    },
    silnik({ w, d, h }) { const R = Math.min(d, h) * 0.34; for (const u of [w * 0.16, w * 0.72]) { B.klin([u, u + 1.2, d * 0.1, d * 0.9, 0], [u, u + 1.2, d * 0.3, d * 0.7, h * 0.5], [0.5, 0.36, 0.13]); } bx(0, w, d * 0.42, d * 0.58, 0, 0.8, STAL); B.toczone(d / 2, h * 0.62, [[0, R * 0.9], [1, R * 1.12], [3, R * 1.12], [3.2, R * 0.85], [w * 0.42, R * 0.8], [w * 0.45, R], [w * 0.7, R], [w * 0.72, R * 0.7], [w * 0.95, R * 0.42], [w, 0.02]], JAS, B.WALEC, 22); B.toczone(d / 2, h * 0.62, [[0.6, 0.02], [0.05, R * 0.9]], CIEM, B.GLADKI, 22); for (let i = 0; i < 6; i++) { const a = i * 1.05; lez([w * 0.3, d / 2 + Math.cos(a) * R * 0.95, h * 0.62 + Math.sin(a) * R * 0.95], [w * 0.66, d / 2 + Math.cos(a) * R * 1.12, h * 0.62 + Math.sin(a) * R * 1.12], 0.22, i % 2 ? [0.5, 0.28, 0.12] : CIEM, 6); } },
    szafa_tech({ w, d, h, r }) { bx(0, w, 0, d, 0, h, [0.27, 0.31, 0.33], B.PANEL, STAL); bx(0.6, w - 0.6, d, d + 0.25, 1, h - 0.8, GRAF); bx(1.2, w - 1.2, d + 0.2, d + 0.3, 1.8, h * 0.34, CIEM, B.KRATA); ekran(w * 0.12, w * 0.6, d + 0.35, h * 0.62, h * 0.88, ZIE, 0.2); for (let i = 0; i < 8; i++) bx(1.4 + (i % 4) * (w - 3) / 4, 2 + (i % 4) * (w - 3) / 4, d + 0.25, d + 0.38, h * (i < 4 ? 0.52 : 0.44), h * (i < 4 ? 0.52 : 0.44) + 0.6, r() > 0.3 ? razy(ZIE, 0.8) : ZLO, B.BLEKIT); lez([w * 0.8, d * 0.5, h], [w * 0.8, d * 0.2, h + 4], 0.4, GUMA, 6); lez([w * 0.6, d * 0.5, h], [w * 0.6, 0.2, h + 6], 0.3, [0.5, 0.25, 0.1], 6); bx(w - 1.7, w - 1.3, d + 0.25, d + 0.6, h * 0.4, h * 0.56, JAS); },
    serwer({ w, d, h, r }) { bx(0, w, 0, d, 0, h, [0.12, 0.13, 0.15], B.PANEL, [0.2, 0.22, 0.24]); for (let z = 1; z < h - 1.4; z += 1.5) { bx(0.6, w - 0.6, d - 0.05, d + 0.12, z, z + 1.2, r() > 0.25 ? [0.17, 0.19, 0.22] : STAL); for (let u = 1; u < w - 1.4; u += 0.9) if (r() > 0.45) bx(u, u + 0.4, d + 0.1, d + 0.2, z + 0.4, z + 0.75, r() > 0.25 ? razy(CYJ, 0.8) : r() > 0.5 ? ZIE : ZLO, B.BLEKIT); } bx(0.2, 0.5, d - 0.1, d + 0.15, 0.6, h - 0.6, [0.2, 0.6, 0.9], B.BLEKIT); },
    trafo({ w, d, h }) { bx(0, w, 0, d, 0, 1, STAL); bx(1, w - 1, 1, d - 1, 1, h * 0.66, [0.32, 0.37, 0.33], B.PANEL); for (let u = 1.6; u < w - 1.4; u += 1.3) bx(u, u + 0.45, d - 1, d, 1.6, h * 0.6, GRAF); for (let i = 0; i < 3; i++) { const u = w * (0.24 + i * 0.26); for (let j = 0; j < 4; j++) wal(u, d * 0.45, h * 0.66 + j * h * 0.075, h * 0.66 + (j + 0.6) * h * 0.075, 1.3 - j * 0.12, [0.45, 0.24, 0.14], 1 - j * 0.12); wal(u, d * 0.45, h * 0.66, h * 1.02, 0.3, [0.6, 0.4, 0.2]); } bx(w * 0.3, w * 0.7, d - 0.05, d + 0.05, h * 0.42, h * 0.56, [0.6, 0.5, 0.2], HAZ); },
    rury({ w, d, h, r }) { for (let i = 0; i < 4; i++) { const z = 3 + i * (h - 4) / 4, R = [1.3, 0.8, 1.05, 0.6][i], k = [[0.42, 0.44, 0.44], [0.5, 0.26, 0.12], [0.26, 0.36, 0.32], [0.55, 0.48, 0.2]][i]; lez([0, d * 0.45, z], [w, d * 0.45, z], R, k, 12); for (let u = 4 + r() * 5; u < w; u += 11) lez([u, d * 0.45, z], [u + 0.9, d * 0.45, z], R + 0.3, razy(k, 0.7), 12); if (i % 2 === 0) { const u = w * (0.25 + r() * 0.5); lez([u, d * 0.45, z], [u, d * 0.95, z], 0.35, JAS, 6); lez([u, d * 0.95, z], [u, d * 1.05, z], 1.2, CZER.map((v) => v * 0.7), 12); } } for (let u = 1; u < w; u += w / 3 - 0.5) bx(u, u + 0.8, 0, d * 0.5, 0, h, GRAF); },
    konsola({ w, d, h, t }) { bx(0, w, 0.5, d, 0, h * 0.5, [0.24, 0.28, 0.31], B.PANEL); B.klin([0, w, 0, d, h * 0.5], [0, w, 0, d * 0.4, h * 0.74], [0.3, 0.33, 0.36], B.GLADKI); bx(0, w, 0, d * 0.32, h * 0.7, h, GRAF); for (let u = 0.8; u < w - 4; u += 6.6) ekran(u, Math.min(w - 0.6, u + 6), d * 0.36, h * 0.72, h * 1.12, kol(t.neon)); for (let u = 1; u < w - 1; u += 1.15) { const z = 0.5 + 0.24 * 0.45; bx(u, u + 0.6, d * 0.62, d * 0.72, h * z, h * z + 0.5, [ZLO, CYJ, ZIE, CZER, JAS][Math.floor(u * 7) % 5], B.BLEKIT); } bx(0.6, w - 0.6, d - 0.02, d + 0.08, h * 0.12, h * 0.17, razy(kol(t.neon), 0.7), B.BLEKIT); },
    biurko({ w, d, h, t, r }) {
      const k = t.drewno ? [0.36, 0.22, 0.13] : [0.3, 0.33, 0.35], mt = t.drewno ? DESKI : B.GLADKI; bx(0, w, 0, d, h - 0.7, h, razy(k, 1.15), mt); bx(0.3, 1, 0.4, d - 0.4, 0, h - 0.7, GRAF); bx(w - 5, w - 0.3, 0.4, d - 0.6, 0.3, h - 0.7, razy(k, 0.85), mt); for (let i = 1; i < 4; i++) bx(w - 4.6, w - 0.7, d - 0.62, d - 0.45, i * 1.6, i * 1.6 + 1.3, razy(k, 1.05), mt); for (let i = 1; i < 4; i++) bx(w - 3.2, w - 2.1, d - 0.45, d - 0.3, i * 1.6 + 0.7, i * 1.6 + 0.95, JAS); bx(1, w - 5, 0.4, 0.8, h * 0.35, h - 0.7, razy(k, 0.75), mt);
      bx(w * 0.42, w * 0.58, 1, 2.4, h, h + 0.3, CIEM); bx(w * 0.48, w * 0.52, 1.4, 1.8, h, h + 1.5, CIEM); ekran(w * 0.26, w * 0.74, 2, h + 1.1, h + 5.6, kol(t.neon), 0.45); bx(w * 0.34, w * 0.62, d - 3.4, d - 2, h, h + 0.25, GRAF); for (let i = 0; i < 3; i++) { const u = r() > 0.5 ? 1 + r() * 2 : w - 4 + r() * 1.5; bx(u, u + 1.7, 1.5 + r() * (d - 5), 3.8 + r() * 2, h, h + 0.12 + i * 0.12, [0.7, 0.69, 0.63]); } wal(w * 0.84, d * 0.62, h, h + 0.9, 0.42, [0.5, 0.2, 0.14], 0.5); lez([1.4, 1.2, h], [1.8, 1.4, h + 3.2], 0.16, JAS, 6); wal(2.6, 1.9, h + 2.8, h + 3.5, 1, [0.95, 0.8, 0.5], 0.5);
    },
    szafa({ w, d, h, t }) { const k = t.drewno ? [0.33, 0.2, 0.12] : [0.29, 0.32, 0.34], mt = t.drewno ? DESKI : B.GLADKI; bx(0, w, 0, d - 0.4, 0.6, h, k, mt, razy(k, 1.15)); bx(0.3, w - 0.3, 0.3, d - 0.7, 0, 0.6, CIEM); const n = Math.max(2, Math.round(w / 6)); for (let i = 0; i < n; i++) { const a = i * w / n; bx(a + 0.2, a + w / n - 0.2, d - 0.4, d, 1, h - 0.4, razy(k, 1.12), mt); const u = a + (i % 2 ? 0.7 : w / n - 1.1); bx(u, u + 0.35, d, d + 0.35, h * 0.42, h * 0.58, JAS); if (!t.drewno) for (let z = 0; z < 3; z++) bx(a + 1.4, a + w / n - 1.4, d, d + 0.1, h - 2.2 - z * 0.7, h - 1.9 - z * 0.7, CIEM); } },
    lozko({ w, d, h, t }) { const k = [0.3, 0.2, 0.13]; bx(0, w, 0, 1, 0, h + 5, k, DESKI); bx(0, w, 0.8, d, 0.7, h * 0.55, k, DESKI); bx(0.5, w - 0.5, 1, d - 0.4, h * 0.55, h, [0.62, 0.6, 0.58], TKANINA); bx(0.3, w - 0.3, d * 0.36, d - 0.2, h * 0.6, h + 0.6, razy(kol(t.neon), 0.45), TKANINA); bx(0.3, w - 0.3, d * 0.36, d * 0.45, h * 0.62, h + 0.95, [0.66, 0.63, 0.62], TKANINA); const n = w > 15 ? 2 : 1; for (let i = 0; i < n; i++) B.klin([1.4 + i * w / 2, w / n - 1.4 + i * w / 2, 1.4, d * 0.27, h], [2 + i * w / 2, w / n - 2 + i * w / 2, 2, d * 0.24, h + 1.6], [0.74, 0.72, 0.7], TKANINA); },
    szafka({ w, d, h, t }) { const k = [0.32, 0.21, 0.13]; bx(0, w, 0, d, 0.4, h, k, DESKI); bx(0.3, w - 0.3, d, d + 0.15, h * 0.52, h - 0.4, razy(k, 1.2), DESKI); bx(0.3, w - 0.3, d, d + 0.15, 0.8, h * 0.48, razy(k, 1.2), DESKI); wal(w / 2, d / 2, h, h + 0.4, 1, CIEM); wal(w / 2, d / 2, h + 0.4, h + 2, 0.25, JAS); const od = S.D.length; wal(w / 2, d / 2, h + 2, h + 4, 1.5, t.drewno ? [1, 0.78, 0.48] : [1, 0.85, 0.65], 0.9); for (let i = od; i < S.D.length; i += 12) S.D[i + 9] = B.BLEKIT; },
    sofa({ w, d, h, t }) { const k = razy(kol(t.neon), 0.36).map((v) => v + 0.07); bx(0.2, w - 0.2, 0.4, d - 0.2, 0.7, 2.6, razy(k, 0.7), TKANINA); for (const u of [0.6, w - 1.4]) for (const v of [0.8, d - 1.4]) bx(u, u + 0.8, v, v + 0.8, 0, 0.8, CIEM); B.klin([0, w, 0, 2.6, 1.4], [0, w, 0, 1.7, h], k, TKANINA); for (const u of [0, w - 1.7]) bx(u, u + 1.7, 0.2, d, 1, h * 0.68, razy(k, 0.9), TKANINA); const n = Math.max(2, Math.round((w - 3.4) / 7)); for (let i = 0; i < n; i++) { const a = 1.7 + i * (w - 3.4) / n; bx(a + 0.12, a + (w - 3.4) / n - 0.12, 2, d + 0.1, 2.6, 4.4, razy(k, 1.18), TKANINA); } },
    kuchnia({ w, d, h, r }) { const k = [0.42, 0.42, 0.4]; bx(0, w, 0, d - 0.5, 0.8, h - 0.5, k); bx(0, w, 0, d - 0.9, 0, 0.8, CIEM); bx(-0.1, w + 0.1, 0, d, h - 0.5, h, [0.2, 0.21, 0.22], B.GLADKI); const n = Math.max(2, Math.round(w / 6)); for (let i = 0; i < n; i++) { const a = i * w / n; bx(a + 0.15, a + w / n - 0.15, d - 0.5, d - 0.25, 1, h - 0.8, razy(k, 1.2)); bx(a + 1.2, a + w / n - 1.2, d - 0.25, d - 0.05, h - 1.7, h - 1.4, JAS); } bx(w * 0.1, w * 0.3, d * 0.2, d * 0.75, h - 0.05, h + 0.06, GRAF); lez([w * 0.2, d * 0.15, h], [w * 0.2, d * 0.15, h + 2], 0.22, JAS, 6); lez([w * 0.2, d * 0.15, h + 2], [w * 0.2, d * 0.45, h + 1.8], 0.2, JAS, 6); for (const [a, b] of [[0.6, 0.3], [0.74, 0.3], [0.6, 0.68], [0.74, 0.68]]) krag(w * a, d * b, 0.5, 0.95, h + 0.08, r() > 0.6 ? [1, 0.35, 0.12] : [0.3, 0.12, 0.1], B.BLEKIT, 14); wal(w * 0.6, d * 0.3, h + 0.1, h + 1.6, 1.1, JAS, 1.15); bx(w * 0.44, w * 0.52, 0.5, 2, h, h + 2.2, [0.5, 0.18, 0.13]); },
    lodowka({ w, d, h }) { bx(0, w, 0, d - 0.4, 0.3, h, [0.55, 0.57, 0.57], B.GLADKI); bx(0.1, w - 0.1, d - 0.4, d, 0.6, h * 0.64, [0.6, 0.62, 0.62]); bx(0.1, w - 0.1, d - 0.4, d, h * 0.66, h - 0.1, [0.6, 0.62, 0.62]); for (const [a, b] of [[0.3, 0.58], [0.7, 0.86]]) bx(w - 1.1, w - 0.7, d, d + 0.45, h * a, h * b, GRAF); },
    stolik({ w, d, h, t, r }) { const okr = w <= 11; if (okr) { wal(w / 2, d / 2, 0, 0.4, w * 0.28, CIEM, w * 0.22); wal(w / 2, d / 2, 0.4, h - 0.5, 0.5, STAL); wal(w / 2, d / 2, h - 0.6, h, w * 0.48, t.drewno === false ? STAL : DREW, w * 0.48, 22); const od = S.D.length; wal(w / 2, d / 2, h - 0.75, h - 0.6, w * 0.45, razy(kol(t.neon), 0.8), w * 0.45, 22); if (t.lokal) for (let i = od; i < S.D.length; i += 12) S.D[i + 9] = B.BLEKIT; } else { bx(0, w, 0, d, h - 0.6, h, DREW, DESKI); for (const u of [0.4, w - 1.2]) for (const v of [0.4, d - 1.2]) bx(u, u + 0.8, v, v + 0.8, 0, h - 0.6, razy(DREW, 0.8), DESKI); }
      for (let i = 0; i < 2 + r() * 2; i++) { const a = r() * 6.3, R = w * 0.27, u = w / 2 + Math.cos(a) * R, v = d / 2 + Math.sin(a) * R; if (r() > 0.4) wal(u, v, h, h + 1.1, 0.35, [[0.55, 0.7, 0.75], [0.7, 0.45, 0.15], [0.3, 0.55, 0.35]][Math.floor(r() * 3)], 0.42, 8); else { wal(u, v, h, h + 0.15, 1, [0.6, 0.6, 0.58], 1.15); } } },
    lada({ w, d, h, t, szklo, biurowa, r }) {
      if (szklo) { bx(0, w, 0.4, d - 0.4, 0, h * 0.55, [0.26, 0.29, 0.31], B.PANEL); bx(0, w, 0, d, h * 0.55, h * 0.6, [0.5, 0.42, 0.22]); for (let u = 0; u <= w + 0.01; u += w / Math.max(2, Math.round(w / 14))) bx(Math.min(u, w - 0.5), Math.min(u, w - 0.5) + 0.5, d * 0.4, d * 0.6, h * 0.6, h * 1.5, JAS); bx(0, w, d * 0.44, d * 0.56, h * 1.5, h * 1.56, JAS); for (let u = 3; u < w - 6; u += 14) { bx(u + 1, u + 5, 0.8, 1.2, h * 0.6, h, CIEM); bx(u, u + 7, d - 0.4, d, h * 0.62, h * 0.66, CYJ, B.BLEKIT); } return; }
      bx(0.3, w - 0.3, 0.6, d - 0.7, 0, h - 0.6, razy(DREW, 0.75), DESKI); bx(0, w, 0, d, h - 0.6, h, t.drewno === false ? [0.34, 0.37, 0.39] : [0.4, 0.25, 0.14], t.drewno === false ? B.GLADKI : DESKI); for (let u = 0.6; u < w - 3; u += 4) bx(u, u + 3.4, d - 0.75, d - 0.5, 1.2, h - 1.8, razy(DREW, 1.05), DESKI); bx(0.3, w - 0.3, d - 0.72, d - 0.45, h - 1.4, h - 1, kol(t.neon), B.BLEKIT); lez([0.4, d + 0.3, 1.4], [w - 0.4, d + 0.3, 1.4], 0.22, [0.6, 0.45, 0.2], 6);
      if (biurowa) { bx(w * 0.7, w * 0.88, 0.8, 3.2, h, h + 1.8, GRAF); ekran(w * 0.72, w * 0.86, 2, h + 1.6, h + 3.6, CYJ, 0.3); return; }
      for (let u = 1; u < w - 2; u += 2.4) { if (r() < 0.35) continue; const k = [[0.2, 0.5, 0.28], [0.55, 0.3, 0.12], [0.6, 0.56, 0.42], [0.22, 0.34, 0.6], [0.5, 0.18, 0.28]][Math.floor(r() * 5)]; if (r() > 0.45) { wal(u, 1.4, h, h + 1.9, 0.42, k); wal(u, 1.4, h + 1.9, h + 2.8, 0.2, k); } else wal(u, 1.6 + r() * 2, h, h + 1, 0.4, [0.5, 0.62, 0.66], 0.48, 8); } wal(w * 0.5, 1.5, h, h + 3.4, 0.35, [0.62, 0.48, 0.2]); lez([w * 0.5 - 1.6, 1.5, h + 3.4], [w * 0.5 + 1.6, 1.5, h + 3.4], 0.45, [0.62, 0.48, 0.2], 8);
    },
    barek({ w, d, h, r, t }) { bx(0, w, 0, d, 0, h * 0.4, razy(DREW, 0.85), DESKI); bx(0, w, 0, 0.4, h * 0.4, h, [0.16, 0.12, 0.1]); for (const u of [0, w - 0.6]) bx(u, u + 0.6, 0, d, h * 0.4, h, DREW, DESKI); bx(0, w, 0, d, h - 0.6, h, DREW, DESKI); for (const z of [0.42, 0.7]) { bx(0.4, w - 0.4, 0.4, d - 0.2, h * z - 0.3, h * z, DREW, DESKI); bx(0.6, w - 0.6, 0.45, 0.6, h * z, h * z + 0.35, kol(t.neon), B.BLEKIT); for (let u = 1.4; u < w - 1; u += 1.3) if (r() > 0.15) { const k = [[0.18, 0.5, 0.26], [0.6, 0.32, 0.1], [0.66, 0.6, 0.45], [0.2, 0.34, 0.62], [0.55, 0.15, 0.25], [0.2, 0.55, 0.55]][Math.floor(r() * 6)], H = 1.6 + r() * 1; wal(u, d * 0.55, h * z, h * z + H, 0.42, k, 0.42, 7); wal(u, d * 0.55, h * z + H, h * z + H + 0.9, 0.18, k, 0.18, 6); } } },
    sejf({ w, d, h }) { bx(0, w, 0, d - 0.6, 0, h, [0.33, 0.36, 0.38], B.PANEL); bx(0.8, w - 0.8, d - 0.6, d, 1, h - 0.8, [0.42, 0.45, 0.47]); lez([w * 0.5, d, h * 0.52], [w * 0.5, d + 0.5, h * 0.52], w * 0.2, JAS, 20); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.4; lez([w * 0.5, d + 0.6, h * 0.52], [w * 0.5 + Math.cos(a) * w * 0.27, d + 0.6, h * 0.52 + Math.sin(a) * w * 0.27], 0.2, [0.62, 0.5, 0.25], 6); } bx(w * 0.72, w * 0.86, d, d + 0.12, h * 0.75, h * 0.83, CZER, B.BLEKIT); },
    roslina({ w, d, h, r }) { wal(w / 2, d / 2, 0, 3.4, w * 0.3, [0.4, 0.24, 0.16], w * 0.4, 14); wal(w / 2, d / 2, 3.2, 3.5, w * 0.35, [0.12, 0.09, 0.07]); wal(w / 2, d / 2, 3.4, h * 0.7, 0.3, [0.25, 0.18, 0.1]); for (let i = 0; i < 26; i++) { const a = i * 2.4, q = i / 26, L = w * (0.75 - q * 0.35), z = 4 + q * (h - 4), c = Math.cos(a), s = Math.sin(a), g = 0.65 + r() * 0.3, p = (l, b, e) => [w / 2 + c * l - s * b, d / 2 + s * l + c * b, z + e]; const k = razy([0.2, 0.42, 0.2], 0.75 + r() * 0.6); B.sciana([p(0.2, 0, 0), p(L * 0.5, g, 1.6), p(L, 0, 0.5 - q), p(L * 0.5, -g, 1.6)], [w / 2, d / 2, z - 9], k, LISCIE, 0); } },
    automat({ w, d, h, t }) {
      bx(0, w, 0, d, 0, h, [0.2, 0.21, 0.27], B.PANEL, [0.3, 0.3, 0.36]); bx(0.4, w - 0.4, d, d + 0.25, 0.8, h - 0.6, [0.3, 0.28, 0.32]); B.klin([0.6, w - 0.6, d - 0.3, d + 1.2, h * 0.36], [0.6, w - 0.6, d - 0.3, d + 0.4, h * 0.44], JAS); bx(1, w - 1, d + 0.2, d + 0.35, h * 0.48, h * 0.76, [0.03, 0.03, 0.05]); bx(0.6, w - 0.6, d + 0.15, d + 0.45, h * 0.8, h * 0.96, kol(t.neon), B.BLEKIT); for (const u of [0.2, w - 0.6]) bx(u, u + 0.4, d, d + 0.4, 1, h * 0.96, razy(kol(t.neon), 0.7), B.BLEKIT); for (let i = 0; i < 3; i++) bx(w * (0.2 + i * 0.24), w * (0.2 + i * 0.24) + 1, d + 0.7, d + 1, h * 0.42, h * 0.46, [CZER, ZLO, CYJ][i], B.BLEKIT); bx(1.6, w - 1.6, d + 0.2, d + 0.9, 1.6, 2.8, CIEM); lez([w + 0.3, d * 0.6, h * 0.42], [w + 0.6, d * 0.7, h * 0.66], 0.2, JAS, 6); wal(w + 0.6, d * 0.7, h * 0.66, h * 0.72, 0.6, CZER, 0.45, 8);
      bx(1.4, w - 1.4, -0.12, 0, h * 0.3, h * 0.55, CIEM, B.KRATA); },
    napoje({ w, d, h, t }) { bx(0, w, 0, d, 0, h, [0.3, 0.16, 0.14], B.PANEL); bx(0.6, w * 0.68, d, d + 0.2, 3, h - 1, [0.1, 0.14, 0.18]); for (let z = 0; z < 4; z++) for (let i = 0; i < 4; i++) bx(1.1 + i * w * 0.15, 1.9 + i * w * 0.15, d + 0.2, d + 0.3, 4 + z * (h - 6) / 4, 5.8 + z * (h - 6) / 4, [[0.8, 0.3, 0.2], [0.3, 0.6, 0.8], [0.8, 0.7, 0.3], [0.4, 0.75, 0.4]][(i + z * 3) % 4], B.BLEKIT); ekran(w * 0.73, w - 0.4, d + 0.2, h * 0.6, h * 0.76, kol(t.neon), 0.2); bx(1, w - 1.4, d, d + 0.25, 1, 2.4, CIEM); },
    sabacc({ w, d, h }) { const el = (rx, ry, z0, z1, k, mat = B.GLADKI, n = 26) => { for (let i = 0; i < n; i++) { const p = (q, z) => [w / 2 + Math.cos(q) * rx, d / 2 + Math.sin(q) * ry, z], a = i / n * 6.28319, b = (i + 1) / n * 6.28319; B.sciana([p(a, z0), p(b, z0), p(b, z1), p(a, z1)], [w / 2, d / 2, z0], k, mat, 0); B.sciana([[w / 2, d / 2, z1], p(a, z1), p(b, z1), [w / 2, d / 2, z1]], [w / 2, d / 2, z1 - 9], k, mat, 0); } }; el(w * 0.2, d * 0.24, 0, 0.6, CIEM); el(w * 0.1, d * 0.14, 0.6, h - 1, [0.4, 0.28, 0.14]); el(w / 2, d / 2, h - 1, h, [0.34, 0.2, 0.12]); el(w * 0.43, d * 0.4, h, h + 0.08, [0.09, 0.34, 0.2], TKANINA); el(w * 0.17, d * 0.16, h + 0.08, h + 0.12, [0.55, 0.42, 0.16]); el(w * 0.155, d * 0.14, h + 0.12, h + 0.16, [0.08, 0.28, 0.17], TKANINA); for (const [a, b, s] of [[0.24, 0.3, 0], [0.3, 0.32, 0], [0.7, 0.3, 0], [0.76, 0.33, 0], [0.42, 0.75, 0], [0.48, 0.76, 0], [0.62, 0.73, 0]]) bx(w * a, w * a + 1, d * b, d * b + 1.4, h + 0.1 + s, h + 0.2, [0.86, 0.83, 0.74]); for (const [a, b, k] of [[0.5, 0.45, CZER], [0.53, 0.52, ZLO], [0.47, 0.54, CYJ]]) wal(w * a, d * b, h, h + 0.8, 0.5, razy(k, 0.8)); },
    ruletka({ w, d, h }) { const c = w / 2, z = 1.5; wal(c, d / 2, z, z + 1, 4.4, CIEM, 4); wal(c, d / 2, z + 1, z + h - 2, 3.4, [0.36, 0.21, 0.12], 4.6, 20); wal(c, d / 2, z + h - 2, z + h - 0.6, 6.6, [0.4, 0.24, 0.13], 7, 28); wal(c, d / 2, z + h - 0.6, z + h, 6.8, [0.09, 0.34, 0.2], 6.8, 28); krag(c, d / 2, 6.3, 6.8, z + h + 0.03, [0.62, 0.45, 0.18], B.GLADKI, 28); },
    podest({ w, d, h, t }) { const c = w / 2; wal(c, d / 2, 0, h, w / 2, [0.2, 0.12, 0.17], w / 2, 40); krag(c, d / 2, 0, w / 2 - 1.2, h + 0.03, [0.34, 0.1, 0.17], KASYNO, 40); krag(c, d / 2, w / 2 - 1.1, w / 2 - 0.5, h + 0.04, kol(t.neon), B.BLEKIT, 40); },
    kolumna({ w, d, h, t }) { const c = w / 2; wal(c, d / 2, 0, 1.6, c + 0.8, [0.42, 0.3, 0.16], c + 0.3, 18); wal(c, d / 2, 1.6, h * 0.24, c * 0.85, [0.3, 0.2, 0.28], c * 0.85, 18); wal(c, d / 2, h * 0.24, h * 0.24 + 0.4, c * 0.9, [0.5, 0.45, 0.4], c * 0.9, 18); const od = S.D.length; wal(c, d / 2, h * 0.18, h * 0.2, c * 0.92, kol(t.neon), c * 0.92, 18); for (let i = od; i < S.D.length; i += 12) S.D[i + 9] = B.BLEKIT; },
    kabina({ w, d, h }) { const k = [0.34, 0.42, 0.45]; for (const u of [0, w - 0.6]) bx(u, u + 0.6, 0, d, 0.8, h, k, B.GLADKI, razy(k, 1.3)); for (const u of [0, w - 0.6]) bx(u, u + 0.6, d - 0.8, d, 0, h, STAL); bx(1, w - 0.8, d - 0.5, d - 0.1, 1.2, h - 0.4, razy(k, 1.15)); bx(w - 2, w - 1.5, d - 0.1, d + 0.2, h * 0.5, h * 0.58, JAS); bx(w * 0.45, w * 0.55, d - 0.1, d + 0.05, h * 0.66, h * 0.72, ZIE, B.BLEKIT); bx(w * 0.34, w * 0.66, 0.2, 2, 3.4, 7, [0.62, 0.64, 0.64]); wal(w / 2, 3.6, 0, 3.4, 1.4, [0.62, 0.64, 0.64], 1.9, 14); wal(w / 2, 3.6, 3.4, 3.8, 2, [0.3, 0.32, 0.33], 2, 14); },
    umywalki({ w, d, h, lustro }) { bx(0, w, 0, d, h - 1.2, h, [0.6, 0.62, 0.62], B.GLADKI); bx(0.3, w - 0.3, 0, d - 1, h - 3, h - 1.2, STAL); for (let u = 3; u < w - 2; u += 6.5) { krag(u, d * 0.55, 0, 1.7, h + 0.03, [0.28, 0.32, 0.34], B.GLADKI, 18); krag(u, d * 0.55, 1.7, 1.95, h + 0.04, JAS, B.GLADKI, 18); lez([u, 0.6, h], [u, 0.6, h + 1.5], 0.2, JAS, 6); lez([u, 0.6, h + 1.5], [u, 2, h + 1.3], 0.18, JAS, 6); } if (!lustro) return; B.sciana([[0.5, 0.1, h + 3], [w - 0.5, 0.1, h + 3], [w - 0.5, 0.1, h + 10], [0.5, 0.1, h + 10]], [w / 2, -9, h], [0.3, 0.4, 0.44], B.SZYBA, 0); bx(0.2, w - 0.2, 0, 0.4, h + 10, h + 10.5, [0.8, 0.95, 1], B.BLEKIT); },
    pralka({ w, d, h }) { bx(0, w, 0, d, 0.3, h, [0.56, 0.58, 0.58], B.GLADKI); bx(0.2, w - 0.2, d, d + 0.12, h - 1.8, h - 0.4, GRAF); bx(w * 0.6, w * 0.88, d + 0.1, d + 0.2, h - 1.5, h - 0.8, CYJ, B.BLEKIT); lez([w / 2, d, h * 0.42], [w / 2, d + 0.4, h * 0.42], w * 0.36, JAS, 20); lez([w / 2, d + 0.4, h * 0.42], [w / 2, d + 0.5, h * 0.42], w * 0.28, [0.1, 0.16, 0.2], 20); },
    lawka({ w, d, h, t }) { for (const u of [1.4, w - 2.6]) bx(u, u + 1.2, 0.6, d - 0.6, 0, h - 0.8, CIEM); bx(0, w, 0.3, d, h - 0.8, h - 0.3, STAL); const n = Math.round(w / 5); for (let i = 0; i < n; i++) { const a = i * w / n; bx(a + 0.2, a + w / n - 0.2, 0.9, d + 0.1, h - 0.3, h + 0.4, razy(kol(t.neon), 0.35).map((v) => v + 0.05), TKANINA); B.klin([a + 0.2, a + w / n - 0.2, 0.2, 1, h + 0.2], [a + 0.2, a + w / n - 0.2, -0.3, 0.3, h + 5], razy(kol(t.neon), 0.32).map((v) => v + 0.05), TKANINA); } },
    polka({ w, d, h, r }) { bx(0, w, 0, 0.5, 0, h, [0.2, 0.22, 0.24]); for (const u of [0, w - 0.5]) bx(u, u + 0.5, 0, d, 0, h, STAL); const n = Math.max(3, Math.round(h / 4.2)); for (let i = 0; i < n; i++) { const z = 0.6 + i * (h - 1) / n; bx(0, w, 0, d, z - 0.3, z, [0.45, 0.46, 0.45]); bx(0.3, w - 0.3, d - 0.05, d + 0.1, z - 0.28, z - 0.02, i % 2 ? ZLO : [0.75, 0.75, 0.7], B.GLADKI); for (let u = 0.9; u < w - 1.4;) { const s = 0.9 + r() * 1.5, H = 1 + r() * ((h - 1) / n - 1.6), k = [[0.6, 0.18, 0.15], [0.18, 0.38, 0.6], [0.62, 0.52, 0.16], [0.25, 0.5, 0.28], [0.6, 0.6, 0.57], [0.45, 0.22, 0.5]][Math.floor(r() * 6)]; if (r() > 0.4) bx(u, u + s, 1 + r(), d - 0.5, z, z + H, k); else wal(u + s / 2, d * 0.6, z, z + H, s * 0.45, k, s * 0.4, 9); u += s + 0.2; } } },
    stragan({ w, d, h, r, t }) { bx(0.4, w - 0.4, 0.4, d - 0.4, 0, h - 0.6, razy(DREW, 0.8), DESKI); B.klin([0, w, 0, d, h - 0.8], [0, w, 0, d, h], DREW, DESKI); bx(-0.1, w + 0.1, d - 0.1, d + 0.12, h * 0.3, h - 0.3, razy(kol(t.neon), 0.55), TKANINA); for (const u of [0.2, w - 0.9]) bx(u, u + 0.7, 0.1, 0.8, 0, h + 9, razy(DREW, 0.9), DESKI); const n = 8; for (let i = 0; i < n; i++) { const a = i * w / n; B.osiem([[a, 0.2, h + 8.6], [a + w / n, 0.2, h + 8.6], [a + w / n, 4.2, h + 7], [a, 4.2, h + 7], [a, 0.2, h + 8.8], [a + w / n, 0.2, h + 8.8], [a + w / n, 4.2, h + 7.2], [a, 4.2, h + 7.2]], i % 2 ? [0.6, 0.56, 0.48] : razy(kol(t.neon), 0.6), TKANINA); }
      const sk = Math.max(3, Math.round(w / 5)); for (let i = 0; i < sk; i++) { const a = 0.6 + i * (w - 1) / sk, W = (w - 1) / sk - 0.5; bx(a, a + W, 1.2, d - 0.8, h, h + 0.9, razy(DREW, 1.2), DESKI); const k = [[0.7, 0.3, 0.12], [0.3, 0.55, 0.2], [0.65, 0.55, 0.15], [0.5, 0.15, 0.3], [0.25, 0.45, 0.6]][Math.floor(r() * 5)]; for (let j = 0; j < 7; j++) wal(a + 0.7 + r() * (W - 1.4), 1.9 + r() * (d - 3.6), h + 0.5, h + 1.3 + r() * 0.5, 0.65, razy(k, 0.8 + r() * 0.4), 0.3, 7); } },
    bramka({ w, d, h, t }) { for (const u of [0, w - 1.6]) { bx(u, u + 1.6, 0, d, 0, h, [0.33, 0.37, 0.4], B.PANEL, JAS); bx(u + 0.5, u + 1.1, d, d + 0.12, 1, h - 1, kol(t.neon), B.BLEKIT); } bx(1.6, w - 1.6, 0.2, d - 0.2, 0, 0.3, STAL, HAZ); },
    tasma({ w, d, h, r }) { bx(0, w, 0.4, d - 0.4, 0, h - 1.2, [0.3, 0.33, 0.35], B.PANEL); bx(0, w, 0, d, h - 1.2, h - 0.2, STAL); bx(0.4, w - 0.4, 1, d - 1, h - 0.3, h, GUMA); for (let u = 1; u < w - 0.6; u += 1.4) bx(u, u + 0.2, 1, d - 1, h, h + 0.05, GRAF); B.klin([w * 0.36, w * 0.66, 0, d, h], [w * 0.38, w * 0.64, 0.4, d - 0.4, h + 5.4], [0.36, 0.41, 0.44], B.PANEL); bx(w * 0.42, w * 0.6, d - 0.25, d - 0.1, h + 2.6, h + 3.6, CYJ, B.BLEKIT); bx(w * 0.1, w * 0.25, 1.4, d - 1.6, h, h + 2.6, [0.36, 0.2, 0.12], TKANINA); bx(w * 0.76, w * 0.92, 1.6, d - 1.4, h, h + 1.8 + r(), STAL); },
    dywan({ w, d, t }) { bx(0, w, 0, d, 0, 0.12, razy(kol(t.neon), 0.3), DYWAN); bx(1.2, w - 1.2, 1.2, d - 1.2, 0.12, 0.16, razy(kol(t.neon), 0.45), DYWAN); bx(2, w - 2, 2, d - 2, 0.16, 0.2, razy(kol(t.neon), 0.24), DYWAN); },
    ladowisko({ w, d }) { const x = w / 2, y = d / 2, R = Math.min(w, d) / 2 - 1, Z = [0.66, 0.5, 0.14], b = [0.6, 0.62, 0.62]; krag(x, y, R - 1.4, R, 0.04, Z, BETON, 64); krag(x, y, R * 0.56, R * 0.56 + 0.7, 0.04, b, BETON, 48); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), p = (l, q) => [x + c * l - s * q, y + s * l + c * q, 0.05]; B.sciana([p(R * 0.62, -1), p(R * 0.9, -1), p(R * 0.9, 1), p(R * 0.62, 1)], [x, y, -9], b, BETON, 0); } for (const u of [-R * 0.24, R * 0.24]) plat(x + u - 1.4, y - R * 0.34, x + u + 1.4, y + R * 0.34, 0.05, Z, BETON); plat(x - R * 0.24, y - 1.4, x + R * 0.24, y + 1.4, 0.05, Z, BETON); },
    linia({ w, d }) { plat(0, 0, w, d, 0.05, [0.62, 0.5, 0.16], BETON); },
    slup({ w, d, h }) { bx(0, w, 0, d, 0, h, STAL, B.PANEL, [0.16, 0.18, 0.2]); bx(-0.3, w + 0.3, -0.3, d + 0.3, 0, 1.6, [0.6, 0.5, 0.2], HAZ); },
    krzeslo_bar() { wal(0, 0, 0, 0.35, 1.7, CIEM, 1.5); wal(0, 0, 0.35, 4.2, 0.35, JAS); wal(0, 0, 4.1, 4.9, 2, [0.46, 0.14, 0.16], 1.9, 14); wal(0, 0, 1.6, 1.8, 1.1, JAS, 1.1); },
    krzeslo_biuro() { for (let i = 0; i < 5; i++) { const a = i * 1.2566; lez([0, 0, 0.7], [Math.cos(a) * 2, Math.sin(a) * 2, 0.35], 0.24, CIEM, 6); } wal(0, 0, 0.6, 4, 0.35, JAS); bx(-2, 2, -2, 2, 4, 4.8, [0.17, 0.2, 0.25], TKANINA); },
    krzeslo_zwykle() { for (const u of [-1.7, 1.3]) for (const v of [-1.7, 1.3]) bx(u, u + 0.4, v, v + 0.4, 0, 4.2, razy(DREW, 0.8), DESKI); bx(-1.9, 1.9, -1.9, 1.9, 4.2, 4.8, DREW, DESKI); },
    oparcie_bar() { B.klin([-2, -1.6, -1.5, 1.5, 4.8], [-2.4, -2, -1.4, 1.4, 6.8], [0.46, 0.14, 0.16], TKANINA); },
    oparcie_biuro() { B.klin([-2.2, -1.6, -1.7, 1.7, 5.2], [-2.8, -2.3, -1.5, 1.5, 11], [0.17, 0.2, 0.25], TKANINA); },
    oparcie_zwykle() { for (const v of [-1.8, 1.4]) bx(-2, -1.6, v, v + 0.4, 4.8, 10.6, DREW, DESKI); for (const z of [7, 9.2]) bx(-1.95, -1.65, -1.6, 1.6, z, z + 1.1, DREW, DESKI); },
  };
  const PLASKIE = new Set(['dywan', 'ladowisko', 'linia', 'podest']);

  // Podłogi i ściany motywów: [materiał, barwa]. Bez wpisu: płytki i blacha.
  const POD = { kasyno: [KASYNO, [0.26, 0.07, 0.13]], kasa: [PLYTKI, [0.27, 0.27, 0.26]], bar: [DESKI, [0.36, 0.23, 0.14]], biuro: [PLYTKI, [0.26, 0.3, 0.33]], gabinet: [DESKI, [0.3, 0.19, 0.12]], archiwum: [PLYTKI, [0.23, 0.25, 0.25]], pokoj: [DESKI, [0.38, 0.27, 0.18]], magazyn: [BETON, [0.34, 0.34, 0.32]], pralnia: [DROBNE, [0.38, 0.42, 0.43]], technika: [6, [0.3, 0.33, 0.34]], serwer: [PLYTKI, [0.2, 0.23, 0.27]], warsztat: [BETON, [0.3, 0.31, 0.31]], hangar: [PLYTA, [0.33, 0.35, 0.36]], ladowisko: [PLYTA, [0.31, 0.34, 0.36]], wieza: [PLYTKI, [0.2, 0.25, 0.29]], sklep: [PLYTKI, [0.38, 0.35, 0.29]], targ: [BETON, [0.37, 0.32, 0.25]], toalety: [DROBNE, [0.42, 0.48, 0.5]], hol: [PLYTKI, [0.32, 0.36, 0.38]], odprawa: [PLYTKI, [0.28, 0.33, 0.37]], inne: [PLYTKI, [0.3, 0.33, 0.35]] };
  const SCI = { kasyno: [TKANINA, [0.3, 0.12, 0.2]], bar: [DESKI, [0.32, 0.2, 0.13]], gabinet: [DESKI, [0.3, 0.2, 0.13]], pokoj: [TYNK, [0.44, 0.38, 0.4]], biuro: [TYNK, [0.36, 0.42, 0.46]], archiwum: [TYNK, [0.34, 0.37, 0.37]], sklep: [TYNK, [0.46, 0.4, 0.31]], targ: [TYNK, [0.44, 0.35, 0.25]], toalety: [DROBNE, [0.5, 0.57, 0.6]], pralnia: [DROBNE, [0.48, 0.52, 0.53]], hol: [TYNK, [0.38, 0.45, 0.48]], magazyn: [BLACHA, [0.33, 0.35, 0.33]], kasa: [0, [0.36, 0.36, 0.33]] };
  const LAMPY = { kasyno: [1, 0.5, 0.62], bar: [1, 0.66, 0.4], gabinet: [1, 0.76, 0.5], pokoj: [1, 0.78, 0.56], sklep: [1, 0.86, 0.64], targ: [1, 0.74, 0.44], magazyn: [1, 0.84, 0.6], warsztat: [1, 0.86, 0.62], technika: [0.62, 0.95, 0.8], serwer: [0.42, 0.72, 1], wieza: [0.5, 0.8, 1], toalety: [0.8, 0.98, 1], pralnia: [0.85, 0.97, 1], ladowisko: [0.78, 0.9, 1], hangar: [0.9, 0.93, 1] };
  const KOR_K = [0.33, 0.37, 0.4], LAMPA_KOR = [0.62, 0.86, 0.95];

  // plan: { L, pokoje: [{x, wl, gora, rodzaj (klucz motywu), neon, nr}], meble, krzesla, los(ziarno) }
  function zbudujPlan(pl) {
    const s = siatka({ PANEL: 0 }, 11); S = s; B = s.B; ob = []; ruch = {};
    const { L, pokoje } = pl, lampy = [];
    for (const p of pokoje) { const n = Math.round(p.wl / P), y = p.gora ? GLEB / 2 : GLEB + KOR + GLEB / 2, k = LAMPY[p.rodzaj] || [0.95, 0.92, 0.82]; for (let i = 0; i < n * 2; i++) lampy.push({ x: p.x + 25 + i * 50, y: y + (i % 2 ? 14 : -14), k, r: 78 }); }
    for (let x = -22; x < L; x += 44) lampy.push({ x, y: GLEB + KOR / 2, k: LAMPA_KOR, r: 62 });
    // Każdy przedmiot dostaje cztery lampy, które świecą na niego najmocniej.
    const swieci = (box, kor) => { const cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2; return lampy.filter((q) => kor === 'sciana' || (q.r === 62) === !!kor).map((q) => [q, Math.hypot(Math.max(Math.abs(q.x - cx) - (box[2] - box[0]) / 2, 0), q.y - cy) + Math.hypot(q.x - cx, q.y - cy) * 0.01]).sort((a, b) => a[1] - b[1]).slice(0, 4).map((q) => q[0]); };
    const dodaj = (o, kor, fn) => { const q = przedmiot(o, fn); if (q) q.lampy = swieci(q.box, kor); return q; };
    const podl = (x0, y0, x1, y1, [mat, k], pok, kor) => { for (let x = x0; x < x1 - 0.01; x += P) dodaj({ plaski: true, pok }, kor, () => plat(x, y0, Math.min(x1, x + P), y1, 0, k, mat, 1)); };

    // Podłogi: korytarz z kratką przy ścianach i świetlną linią środka, winda, lokale.
    podl(0, GLEB, L, GLEB + KOR, [B.PANEL, [0.3, 0.335, 0.36]], [0, GLEB, L, GLEB + KOR], true); podl(-WINDA, GLEB, 0, GLEB + KOR, [B.KRATA, KOR_K], [-WINDA, GLEB, 0, GLEB + KOR], true);
    for (let x = 0; x < L; x += 50) dodaj({ plaski: true, pok: [-99, 0, 1e4, 999] }, true, () => {
      const e = Math.min(L, x + 50); for (const y of [GLEB + 2.2, GLEB + KOR - 5.4]) { plat(x, y, e, y + 3.2, 0.06, KOR_K, B.KRATA); for (const q of [y - 0.25, y + 3.1]) plat(x, q, e, q + 0.35, 0.08, STAL, B.GLADKI); }
      if (x + 34 < L) plat(x + 21, GLEB + KOR / 2 - 0.45, x + 34, GLEB + KOR / 2 + 0.45, 0.06, [0.16, 0.5, 0.56], B.BLEKIT); });
    for (const p of pokoje) podl(p.x, p.gora ? 0 : GLEB + KOR, p.x + p.wl, p.gora ? GLEB : GLEB * 2 + KOR, POD[p.rodzaj] || POD.inne, [p.x + GR, p.gora ? 0 : GLEB + KOR + GR, p.x + p.wl - GR, p.gora ? GLEB - GR : GLEB * 2 + KOR - GR]);

    // Ściana niska w przekroju: rdzeń z jasną krawędzią cięcia, okładzina z obu stron w materiale lokalu, listwa przy podłodze, żebra.
    const okl = (r) => SCI[r] || [B.PANEL, KOR_K];
    const mur = (x0, y0, x1, y1, a, b, o = {}) => {      // a: okładzina od strony mniejszego y (albo x), b: od większego
      const wzdluzX = x1 - x0 >= y1 - y0, H = o.h || NISKA, dl = wzdluzX ? x1 - x0 : y1 - y0; if (dl < 0.5) return;
      dodaj({ pok: null, mur: true }, 'sciana', () => { const od = S.D.length, w = dl, g = GR * 2;      // rysowana wzdłuż u, potem obracana
        bx(0, w, 0.35, g - 0.35, 0, H, [0.15, 0.17, 0.19], B.GLADKI, [0.12, 0.14, 0.155]);
        for (const [v0, v1, q, st] of [[0, 0.4, a, -1], [g - 0.4, g, b, 1]]) { bx(0, w, v0, v1, 0, H, q[1], q[0], [0.52, 0.57, 0.6]); const z0 = st < 0 ? -0.25 : g, z1 = st < 0 ? 0 : g + 0.25; bx(0, w, z0, z1, 0, 0.9, razy(q[1], 0.5)); if (H > 20) bx(0, w, z0, z1, H - 1.4, H - 0.4, razy(q[1], 0.6)); if (o.zebra !== false) for (let u = 6; u < w - 3; u += 14) bx(u, u + 1, z0, z1, 0.9, H - 0.3, razy(q[1], 0.8)); }
        const D = S.D; if (wzdluzX) for (let i = od; i < D.length; i += 12) { D[i] += x0; D[i + 1] += y0; } else for (let i = od; i < D.length; i += 12) { const u = D[i], v = D[i + 1], e = D[i + 3], f = D[i + 4]; D[i] = x0 + v; D[i + 1] = y0 + u; D[i + 3] = f; D[i + 4] = e; } });
    };
    const korOkl = [B.PANEL, KOR_K];
    // Drzwi: rama z dwóch słupków z progiem w paski; skrzydła (ruch) rysuje scena, bo się rozsuwają.
    const drzwi = (x, y) => { for (const q of [x - 11, x + 9]) dodaj({ k: q + 1 + y + 2 }, 'sciana', () => { bx(q, q + 2, y - 2.4, y + 2.4, 0, NISKA + 2, [0.36, 0.4, 0.43], B.PANEL, [0.55, 0.6, 0.63]); bx(q - 0.2, q + 2.2, y - 2.7, y + 2.7, 0, 1, CIEM); }); dodaj({ plaski: true, pok: [-99, 0, 1e4, 999] }, true, () => { plat(x - 9, y - 2.4, x + 9, y + 2.4, 0.07, STAL, B.KRATA); for (const v of [-3.6, 2.5]) plat(x - 9, y + v, x + 9, y + v + 1.1, 0.07, ZLO, HAZ); }); };
    for (const gora of [true, false]) {
      const y = gora ? GLEB : GLEB + KOR, lok = pokoje.filter((p) => p.gora === gora).sort((a, b) => a.x - b.x); let kon = 0;
      for (const p of lok) { const o = okl(p.rodzaj), a = gora ? o : korOkl, b = gora ? korOkl : o, dx = p.x + p.wl / 2; mur(p.x, y - GR, dx - 11, y + GR, a, b); mur(dx + 11, y - GR, p.x + p.wl, y + GR, a, b); drzwi(dx, y); kon = p.x + p.wl; }
      if (kon < L) mur(kon, y - GR, L, y + GR, korOkl, korOkl);
      // Ścianki między lokalami i boczne na końcach.
      const y0 = gora ? 0 : GLEB + KOR + GR, y1 = gora ? GLEB - GR : GLEB * 2 + KOR - GR;
      lok.forEach((p, i) => { if (i) mur(p.x - GR, y0, p.x + GR, y1, okl(lok[i - 1].rodzaj), okl(p.rodzaj)); }); if (lok.length) { const e = lok[lok.length - 1]; mur(kon - GR, y0, kon + GR, y1, okl(e.rodzaj), korOkl); if (!gora) mur(-GR, y0, GR, y1, korOkl, okl(lok[0].rodzaj)); }
      if (!gora) for (const p of lok) mur(p.x, GLEB * 2 + KOR - GR, p.x + p.wl, GLEB * 2 + KOR + GR, okl(p.rodzaj), korOkl);
      if (gora && lok.length) { mur(-GR * 2, 0, 0, GLEB + GR, korOkl, okl(lok[0].rodzaj), { h: WYSOKA }); for (const p of lok) tylna(p, okl(p.rodzaj), mur, dodaj); }
    }
    mur(-WINDA - GR, GLEB + KOR - GR, 0, GLEB + KOR + GR, korOkl, korOkl); mur(L - GR, GLEB + GR, L + GR, GLEB + KOR - GR, korOkl, korOkl); mur(-WINDA - GR * 2, GLEB, -WINDA, GLEB + KOR + GR, korOkl, korOkl, { h: WYSOKA });
    // Winda: wysoka ściana z drzwiami kabiny, strzałki i pas światła.
    mur(-WINDA, GLEB - GR * 2, -GR * 2, GLEB, korOkl, korOkl, { h: WYSOKA, zebra: false });
    dodaj({ k: -999 }, true, () => { const x0 = -WINDA + 8, x1 = -8, m = (x0 + x1) / 2, y = GLEB; bx(x0 - 2.4, x0, y, y + 1.4, 0, 25, STAL, B.PANEL); bx(x1, x1 + 2.4, y, y + 1.4, 0, 25, STAL, B.PANEL); bx(x0 - 2.4, x1 + 2.4, y, y + 1.6, 23, 27, [0.42, 0.46, 0.48], B.PANEL); for (const [a, b] of [[x0, m - 0.15], [m + 0.15, x1]]) { bx(a, b, y, y + 0.6, 0.2, 23, [0.4, 0.44, 0.47], B.PANEL); bx(a + 2.5, b - 2.5, y + 0.6, y + 0.75, 13, 19, [0.12, 0.2, 0.24], B.SZYBA); } bx(m - 0.15, m + 0.15, y, y + 0.4, 0.2, 23, CYJ, B.BLEKIT); bx(x0, x1, y + 1.6, y + 1.75, 23.6, 24.2, CYJ, B.BLEKIT); bx(x1 + 3.2, x1 + 4.8, y, y + 0.5, 10, 14, CIEM); bx(x1 + 3.6, x1 + 4.4, y + 0.5, y + 0.6, 12.2, 13, ZLO, B.BLEKIT); bx(x1 + 3.6, x1 + 4.4, y + 0.5, y + 0.6, 10.8, 11.6, CYJ, B.BLEKIT); plat(x0, y + 1.8, x1, y + 3.2, 0.07, ZLO, HAZ); });

    // Meble, krzesła i terminale. kat: 0 przodem ku kamerze (+y), 2 tyłem, 1 przodem w prawo w dół (+x).
    for (const m of pl.meble) {
      const fn = M[m.typ]; if (!fn && m.typ !== 'skos') continue; const o = { r: pl.los(m.ziarno || 1), t: m.t || {}, szklo: m.szklo, biurowa: m.biurowa, lustro: m.lustro, w: m.kat === 1 ? m.d : m.w, d: m.kat === 1 ? m.w : m.d, h: m.h }, k = m.k ?? m.x + m.w / 2 + m.y + m.d / 2 + (m.w + m.d) / 4;
      if (m.typ === 'skos') { dodaj({ k: -999 }, false, () => { const [a, b, c] = [m.a, m.b, m.rog], sr = [c[0], c[1], 9]; B.sciana([[...a, 0], [...b, 0], [...b, m.h], [...a, m.h]], sr, [0.3, 0.12, 0.2], TKANINA, 0); for (const z of [1, m.h - 2]) { const u = (q, e) => [q[0] + (a[0] + b[0] - 2 * c[0]) * 0.012 * e, q[1] + (a[1] + b[1] - 2 * c[1]) * 0.012 * e]; B.sciana([[...u(a, 1), z], [...u(b, 1), z], [...u(b, 1), z + 0.8], [...u(a, 1), z + 0.8]], sr, z > 5 ? kol(m.t.neon) : [0.42, 0.3, 0.16], z > 5 ? B.BLEKIT : B.GLADKI, 0); } }); continue; }
      dodaj({ k, plaski: PLASKIE.has(m.typ), pok: [-99, -9, 1e4, 999] }, false, () => { if (m.kat === 2) wstaw(m.x + m.w, m.y + m.d, Math.PI, () => fn(o)); else if (m.kat === 1) wstaw(m.x, m.y + m.d, -Math.PI / 2, () => fn(o)); else wstaw(m.x, m.y, 0, () => fn(o)); });
    }
    for (const c of pl.krzesla) { dodaj({ k: c.x + c.y - 0.6 }, false, () => wstaw(c.x, c.y, c.kat, M['krzeslo_' + c.typ] || M.krzeslo_zwykle)); dodaj({ k: c.x + c.y + (Math.cos(c.kat) + Math.sin(c.kat) > 0 ? -0.7 : 0.6) }, false, () => wstaw(c.x, c.y, c.kat, M['oparcie_' + c.typ] || M.oparcie_zwykle)); }
    for (const t of pl.terminale) dodaj({ k: t.x + 3 + t.y + 2 }, t.y > GLEB && t.y < GLEB + KOR, () => { const x = t.x, y = t.y; bx(x - 2.6, x + 2.6, y - 2.6, y + 1.6, 0, 0.8, CIEM); bx(x - 1.8, x + 1.8, y - 2.2, y + 0.6, 0.8, 6, [0.33, 0.37, 0.4], B.PANEL); B.klin([x - 3, x + 3, y - 3, y + 2, 5.4], [x - 3, x + 3, y - 3, y - 1.4, 9.4], [0.3, 0.34, 0.37], B.GLADKI); bx(x - 0.4, x + 0.4, y - 2.4, y - 2, 9.4, 11.5, JAS); bx(x - 1.4, x + 1.4, y + 0.6, y + 0.72, 1.6, 2.2, ZLO, B.BLEKIT); });
    // Skrzydła drzwi: osobne modele (zwykłe i zamknięte), nie wchodzą do kafli ani cienia.
    const stale = S.ile; for (const [n, k, l] of [['wolne', [0.4, 0.45, 0.48], CYJ], ['zamkniete', [0.42, 0.2, 0.17], CZER]]) { const od = S.ile; bx(0, 9, -0.8, 0.8, 0.1, NISKA - 0.4, k, B.PANEL, [0.6, 0.65, 0.68]); bx(0.8, 8.2, 0.8, 0.95, 1.4, 2.3, razy(k, 0.6)); bx(0.8, 8.2, 0.8, 0.95, NISKA - 1.9, NISKA - 1.4, l, B.BLEKIT); bx(0.8, 8.2, -0.95, -0.8, NISKA - 1.9, NISKA - 1.4, l, B.BLEKIT); ruch[n] = { od, ile: S.ile - od, lampy: lampy.filter((q) => q.r === 62).slice(0, 1).map((q) => ({ ...q, x: 4, y: 22 })), box: [0, -1, 9, 1, NISKA] }; }
    const a = s.wez(); for (let i = 0; i < a.length; i += 12) { a[i] *= 0.1; a[i + 1] *= 0.1; a[i + 2] *= 0.1; }
    return { wierz: a, stale, ob, ruch, granice: [-WINDA - 5, -2, L + 5, GLEB * 2 + KOR + 3, WYSOKA] };
  }
  // Wysoka ściana w głębi górnego lokalu: tablica pod numer, pas świetlny, a w zależności od miejsca okna, rury, wentylacja, obrazy, regały.
  function tylna(p, o, mur, dodaj) {
    const r = p.rodzaj, x0 = p.x, x1 = p.x + p.wl, m = (x0 + x1) / 2, nk = kol(p.neon); mur(x0, -GR * 2, x1, 0, o, o, { h: WYSOKA, zebra: false });
    dodaj({ k: -999 }, false, () => {
      if (!SCI[r] || r === 'magazyn' || r === 'kasa') for (let x = x0 + 12; x < x1 - 8; x += 25) bx(x, x + 1.6, 0, 0.7, 0, WYSOKA, razy(o[1], 0.75)); else bx(x0, x1, 0, 0.35, 9, 9.8, razy(o[1], 0.6));
      bx(x0 + GR, x1 - GR, 0, 0.6, 0, 1.4, razy(o[1], 0.5)); bx(x0 + GR, x1 - GR, 0, 0.8, WYSOKA - 3, WYSOKA - 2.2, razy(nk, 0.9), B.BLEKIT); bx(x0 + GR, x1 - GR, 0, 1.2, WYSOKA - 2.2, WYSOKA, razy(o[1], 0.65)); if (x0 > 0) bx(x0 - 2, x0 + 2, 0, 1.4, 0, WYSOKA, razy(o[1], 0.7), B.PANEL);
      bx(m - 27, m + 27, 0, 0.9, 16.5, 26.5, [0.07, 0.085, 0.1]); for (const z of [16.2, 26.3]) bx(m - 27.4, m + 27.4, 0, 1.1, z, z + 0.5, STAL); for (const q of [m - 27.4, m + 26.9]) bx(q, q + 0.5, 0, 1.1, 16.2, 26.8, STAL);
      const pola = [[x0 + 5, m - 30], [m + 30, x1 - 5]]; const okno = (a, b, z0, z1) => { bx(a, b, 0, 0.6, z0, z1, STAL); B.sciana([[a + 0.8, 0.65, z0 + 0.8], [b - 0.8, 0.65, z0 + 0.8], [b - 0.8, 0.65, z1 - 0.8], [a + 0.8, 0.65, z1 - 0.8]], [a, -9, z0], [1, 1, 1], OKNO, 0); for (let q = a + (b - a) / 2; q < b - 3; q += 99) bx(q - 0.3, q + 0.3, 0.6, 0.9, z0, z1, STAL); bx(a - 0.6, b + 0.6, 0, 1.4, z0 - 0.7, z0, JAS); };
      for (const [a, b] of pola) { if (b - a < 8) continue;
        if (['biuro', 'gabinet', 'pokoj', 'wieza', 'hol', 'odprawa', 'bar'].includes(r)) okno(a + 1, b - 1, 12, 28);
        else if (['ladowisko', 'hangar', 'magazyn', 'warsztat'].includes(r)) { bx(a + 1, b - 1, 0, 0.5, 13, 27, CIEM, B.KRATA); for (let z = 14; z < 27; z += 2.2) bx(a + 1, b - 1, 0.4, 0.9, z, z + 0.5, STAL); }
        else if (['technika', 'serwer', 'toalety', 'pralnia', 'archiwum', 'kasa'].includes(r)) { lez([a, 1.4, 27], [b, 1.4, 27], 1, [0.45, 0.27, 0.14], 10); lez([a, 1.2, 24], [b, 1.2, 24], 0.6, STAL, 8); for (let q = a + 3; q < b; q += 8) bx(q, q + 0.7, 0, 2.6, 23, 28.4, GRAF); wal(b - 4, 1.4, 12, 27, 0.8, [0.45, 0.27, 0.14]); }
        else { bx((a + b) / 2 - 5, (a + b) / 2 + 5, 0, 0.5, 13, 25, [0.35, 0.24, 0.13], DESKI); bx((a + b) / 2 - 4.2, (a + b) / 2 + 4.2, 0.5, 0.6, 13.8, 24.2, razy(nk, 0.4), KASYNO); } }
    });
  }

  // ---------- Karta: wgranie, mapa cienia ----------
  let Smat = null, Sprz = null;
  function plan(pl) { dane = pl; warstwy.length = 0; siat = null; if (start()) wgraj(); return stan > 0; }
  let siat = null;
  function wgraj() {
    if (!start()) return; warstwy.length = 0; siat = zbudujPlan(dane); ob = siat.ob; ruch = siat.ruch; if (buf) { gl.deleteBuffer(buf.b); gl.deleteVertexArray(buf.vao); } buf = bufor(gl, siat.wierz); siat.wierz = null;
    const b = jedn(kros(SW, [0, 0, 1])), g = kros(b, SW), [x0, y0, x1, y1, h] = siat.granice.map((v) => v / 10), zak = (o) => { let a = 1e9, c = -1e9; for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [0, h]) { const v = x * o[0] + y * o[1] + z * o[2]; a = Math.min(a, v); c = Math.max(c, v); } return [2 / (c - a), -(c + a) / (c - a)]; };
    const [sb, pb] = zak(b), [sg, pg] = zak(g), [ss, ps] = zak(SW); Smat = new Float32Array([b[0] * sb, g[0] * sg, -SW[0] * ss, b[1] * sb, g[1] * sg, -SW[1] * ss, b[2] * sb, g[2] * sg, -SW[2] * ss]); Sprz = [pb, pg, -ps];
    gl.useProgram(prog); gl.bindVertexArray(buf.vao); gl.uniform1i(U.uMapa, 0); gl.uniformMatrix3fv(U.uS, false, Smat); gl.uniform3f(U.uSp, ...Sprz); gl.uniform3f(U.uL, ...SW); gl.uniform3f(U.uOko, ...OKO);
    gl.bindTexture(gl.TEXTURE_2D, sm.pusta); gl.bindFramebuffer(gl.FRAMEBUFFER, sm.fbo); gl.viewport(0, 0, 3000, 1500); gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniform1i(U.uTryb, 1); gl.drawArrays(gl.TRIANGLES, 0, siat.stale); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, sm.mapa);
  }
  // Rysuje przedmioty na wycinku ekranu (px, sy: lewy górny róg w pikselach rzutu przy skali s, czyli px na jednostkę planu). Wynik w lewym dolnym rogu płótna.
  function maluj(lista, s, px, py, w, h, prog1 = -1e4) {
    if (cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h); }
    gl.useProgram(prog); gl.bindVertexArray(buf.vao); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.uniform1i(U.uTryb, 0);
    const t = s * 10; gl.uniformMatrix3fv(U.uV, false, new Float32Array([IA * t, IB * t, 0.6124, -IA * t, IB * t, 0.6124, 0, -KZ * t, 0.5])); const ox = -px, oy = -py; gl.uniform4f(U.uK, 2 / w, -2 / h, -1 + 2 * ox / w, 1 - 2 * oy / h);
    let ost = null, pr = null, al = null; const lp = new Float32Array(16), lk = new Float32Array(12);
    for (const o of lista) {
      if (o.lampy !== ost) { ost = o.lampy; lp.fill(0); lk.fill(0); for (let i = 0; i < 4; i++) { const q = ost[i]; lp[i * 4 + 3] = 0.01; if (q) { lp[i * 4] = q.x / 10; lp[i * 4 + 1] = q.y / 10; lp[i * 4 + 2] = 2.9; lp[i * 4 + 3] = q.r / 10; lk.set(q.k, i * 3); } } gl.uniform4fv(U.uLp, lp); gl.uniform3fv(U.uLk, lk); }
      const p1 = o.mur ? prog1 : -1e4, a1 = prog1 > -9e3 && o.h > 11 ? 0.4 : 1; if (p1 !== pr) gl.uniform1f(U.uProg, pr = p1); if (a1 !== al) gl.uniform1f(U.uAlfa, al = a1); const k = o.pok || [-99, -99, 1e4, 1e4]; gl.uniform4f(U.uPok, k[0] / 10, k[1] / 10, k[2] / 10, k[3] / 10);
      gl.drawArrays(gl.TRIANGLES, o.od, o.ile);
    }
  }
  // To samo na płótno 2D c. Na zwykłym ekranie rysowane dwa razy gęściej i zmniejszane, żeby skośne krawędzie były gładkie; telefon ma gęste piksele sam z siebie.
  const gestosc = () => ((globalThis.devicePixelRatio || 1) < 1.5 ? 2 : 1);
  function obraz(c, lista, s, px, py, w, h, prog1) {
    const f = gestosc(); maluj(lista, s * f, px * f, py * f, w * f, h * f, prog1); const g = c.getContext('2d'); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } else g.clearRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(cv, 0, cv.height - h * f, w * f, h * f, 0, 0, w, h); return c;
  }
  const widac = (o, s, x0, y0, x1, y1) => { const b = o.box; return (b[2] - b[1]) * IA * s > x0 && (b[0] - b[3]) * IA * s < x1 && (b[2] + b[3]) * IB * s > y0 && ((b[0] + b[1]) * IB - b[4] * KZ) * s < y1; };

  // ---------- Kafle ----------
  // warstwy: bieżące zbliżenie i ostatnie pełne (pokazywane w skali, dopóki nowe się nie narysuje).
  const warstwy = [];
  function kafel(w, i, j) {
    const x = i * KAFEL, y = j * KAFEL, lista = ob.filter((o) => widac(o, w.s, x, y, x + KAFEL, y + KAFEL)); let c = null;
    if (lista.length) c = obraz(document.createElement('canvas'), lista, w.s, x, y, KAFEL, KAFEL);
    w.k.set(i + ',' + j, { c, u: ++licz });
  }
  let licz = 0;
  // Piętro bez ludzi: (ox, oy) to punkt (0, 0) planu w pikselach płótna, s: piksele płótna na jednostkę planu, W, H: rozmiar płótna w pikselach.
  function tlo(g, ox, oy, s, W, H) {
    if (stan < 1 || !siat) return false; let w = warstwy.find((q) => q.s === s); if (!w) { w = { s, k: new Map(), pelna: false }; warstwy.unshift(w); const st = warstwy.find((q) => q !== w && q.pelna); warstwy.splice(1, 9, ...(st ? [st] : [])); }
    const i0 = Math.floor(-ox / KAFEL), i1 = Math.floor((W - 1 - ox) / KAFEL), j0 = Math.floor(-oy / KAFEL), j1 = Math.floor((H - 1 - oy) / KAFEL), t0 = performance.now(); let brak = 0, n = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { if (w.k.has(i + ',' + j)) continue; if (n && (n > 3 || performance.now() - t0 > 9)) { brak++; continue; } kafel(w, i, j); n++; }
    if (!brak && !n) { const m = KAFEL / 2, a = Math.floor((-ox - m) / KAFEL), b = Math.floor((W + m - ox) / KAFEL), c = Math.floor((-oy - m) / KAFEL), d = Math.floor((H + m - oy) / KAFEL); szukaj: for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) if (!w.k.has(i + ',' + j)) { kafel(w, i, j); break szukaj; } }      // zapas dookoła kadru, po jednym na klatkę
    if (!brak) w.pelna = true;
    const rys = (q, f) => { for (const [kl, v] of q.k) { if (!v.c) continue; const [i, j] = kl.split(',').map(Number), x = ox + i * KAFEL * f, y = oy + j * KAFEL * f, r = KAFEL * f; if (x > W || y > H || x + r < 0 || y + r < 0) continue; v.u = ++licz; g.drawImage(v.c, x, y, r, r); } };
    if (brak) { const st = warstwy.find((q) => q !== w && q.pelna); if (st) rys(st, s / st.s); } rys(w, 1);
    if (!brak && warstwy.length > 1) warstwy.length = 1; const maks = Math.max(24, (i1 - i0 + 2) * (j1 - j0 + 2) * 1.6); if (w.k.size > maks) { const l = [...w.k].sort((a, b) => a[1].u - b[1].u); for (const [kl] of l.slice(0, w.k.size - maks | 0)) w.k.delete(kl); }
    return true;
  }
  // To, co stoi bliżej kamery niż osoba w (x, y), na prostokącie jej rysunku [x0, y0, x1, y1] (px rzutu, jak w kaflach). Obraz z pamięci osoby, dopóki stoi.
  function zaslon(g, ox, oy, s, x, y, R, pam) {
    if (stan < 1 || !siat) return; const kl = `${s.toFixed(3)}|${(x * 4) | 0}|${(y * 4) | 0}`;
    if (pam.kl !== kl) {
      pam.kl = kl; pam.jest = false; const k = x + y, l = ob.filter((o) => !o.plaski && (o.mur ? o.box[2] + o.box[3] > k + 0.4 : o.k > k) && widac(o, s, R[0], R[1], R[2], R[3])); if (!l.length) return;
      const px = Math.floor(R[0]), py = Math.floor(R[1]), w = Math.ceil(R[2]) - px, h = Math.ceil(R[3]) - py; obraz(pam.c ||= document.createElement('canvas'), l, s, px, py, w, h, k + 0.4); Object.assign(pam, { jest: true, px, py });
    }
    if (pam.jest) g.drawImage(pam.c, ox + pam.px, oy + pam.py);
  }
  // Skrzydło drzwi (szerokość 9, zawieszone na linii y): obrazek na zbliżenie. Zwraca {c, x, y}: płótno i jego róg względem punktu (x, y) planu.
  const skrzydla = new Map();
  function skrzydlo(rodzaj, s) {
    if (stan < 1 || !siat) return null; const kl = rodzaj; let v = skrzydla.get(kl); if (v && v.s === s && v.siat === siat) return v; const o = ruch[rodzaj], x0 = Math.floor((0 - 1) * IA * s) - 2, x1 = Math.ceil((9 + 1) * IA * s) + 2, y0 = Math.floor((-1 * IB - NISKA * KZ) * s) - 2, y1 = Math.ceil(10 * IB * s) + 2, w = x1 - x0, h = y1 - y0;
    v = { c: obraz(document.createElement('canvas'), [o], s, x0, y0, w, h), x: x0, y: y0, s, siat }; skrzydla.set(kl, v); return v;
  }
  return { gotowy: () => stan > 0 && !!siat, plan, tlo, zaslon, skrzydlo, PLASKIE, MA: (typ) => typ in M, get ile() { return { trojkaty: siat ? siat.stale / 3 : 0, przedmioty: ob.length, kafle: warstwy[0]?.k.size || 0 }; } };
})();
