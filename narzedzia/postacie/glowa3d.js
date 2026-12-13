// Głowa 3D z malowanej planszy „Głowa”. Bryłę dają obrysy pięciu malowanych widoków (przód, skos, bok, tył skosem, tył) i trzech odbitych:
// każdy widok to walec o kształcie obrysu, a głowa to ich wspólna część. Głębokość twarzy poprawia gliniany wzór (manekin.js), dosunięty do
// malowanego profilu tej osoby. Na bryłę rzutowane są te same malunki: z kierunku planszy głowa wygląda dokładnie jak namalowana,
// a między kierunkami dwa sąsiednie widoki przechodzą jeden w drugi. Nowa głowa w spis.js nie wymaga tu żadnej zmiany.
import { doWidoku } from './bryly.js';
import { OBCY } from './manekin.js';
export const POLE = 128, WIDOKI = 5;                     // obraz widoków: pięć pól 128 × 128 jedno pod drugim
const R = POLE, CX = 64, CY = 60, J = 4.45, { hypot, min, max, abs } = Math;                  // środek czaszki w polu i px na jednostkę wzoru
const OSIE = [[0.9992009587217893,0,-0.039968038348871575],[0,0.9999999999999997,0],[0.039968038348871575,0,0.9992009587217893]];      // ustawienie głowy na planszy w postawie „stoi”: osieGlowy(ukladGlowy('podstawowa', 8).s, KARK) z manekin.js
export const katWidoku = (k) => Math.PI / 2 + k * Math.PI / 4;
const rzut = (p, kat) => doWidoku([0, 1, 2].map((i) => OSIE[0][i] * p[0] + OSIE[1][i] * p[1] + OSIE[2][i] * p[2]), kat, J);
const JED = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], RZUTY = [...Array(8)].map((_, k) => JED.map((v) => rzut(v, katWidoku(k))));
export const MACIERZE = RZUTY.flat(2), KIERUNKI = RZUTY.map((m) => Math.atan2(m[1][2], m[0][2]));      // macierze ośmiu widoków i skąd patrzą, w osiach głowy
const st = (a, b, v) => { v = max(0, min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); };

function odleglosci(a) {                                 // odległość od obrysu w px, ujemna w środku; a: przezroczystość pola (0–255)
  const f = (srodek) => {
    const D = new Float32Array(R * R), t = new Float32Array(R); for (let i = 0; i < D.length; i++) D[i] = (a[i] > 127) === srodek ? 0 : 1e9;
    for (const os of [0, 1]) for (let l = 0; l < R; l++) {
      const ix = (j) => (os ? j * R + l : l * R + j);
      for (let i = 0; i < R; i++) { let m = 1e9; for (let j = 0; j < R; j++) m = min(m, D[ix(j)] + (i - j) * (i - j)); t[i] = m; }
      for (let i = 0; i < R; i++) D[ix(i)] = t[i];
    }
    return D.map(Math.sqrt);
  };
  const o = f(true), w = f(false); return o.map((v, i) => (v > 0 ? v - 0.5 : 0.5 - w[i]));
}
const probka = (D, x, y) => { x = max(0, min(R - 1.001, x - 0.5)); y = max(0, min(R - 1.001, y - 0.5)); const i = x | 0, j = y | 0, u = x - i, v = y - j, n = j * R + i; return (D[n] * (1 - u) + D[n + 1] * u) * (1 - v) + (D[n + R] * (1 - u) + D[n + R + 1] * u) * v; };
const wspolna = (a, b) => { const h = max(0.5 - abs(a - b), 0); return max(a, b) + h * h * 0.5; };
const obrysy = (W) => (x, y, z) => {
  let m = -1e9; for (let k = 0; k < 8; k++) { const c = RZUTY[k], o = k > 4, u = x * c[0][0] + y * c[1][0] + z * c[2][0]; m = wspolna(m, probka(W[o ? 8 - k : k], CX + (o ? -u : u), CY + x * c[0][1] + y * c[1][1] + z * c[2][1]) / J); } return m;
};

// Gliniany wzór: [elipsoida: środek, połowy] albo [kapsuła: a, b, promienie], osie [przód, prawo, góra].
const CZLOWIEK = [['e', [-0.3, 0, 1.2], [6.8, 5.9, 6.4]], ['e', [1.8, 0, -3], [4.8, 4.4, 4.9]], ['k', [6.1, 0, 0.8], [6.9, 0, -1.5], 0.5, 0.9]], KARKOWKA = ['k', [-1.8, 0, -4], [-3, 0, -12], 3.1, 3.4];
const wzorGatunku = (g) => (OBCY[g] ? OBCY[g].bryly((f, r, u) => [f, r, u], (...a) => a, 1, false).filter((b) => (b.t === 'k' || b.t === 'e') && (b.t === 'k' || min(...b.h) > 0.6)).map((b) => (b.t === 'k' ? ['k', b.a, b.b, b.ra, b.rb ?? b.ra] : ['e', b.c, b.h])) : CZLOWIEK);
function odBryly([t, a, b, ra, rb], x, y, z) {
  x -= a[0]; y -= a[1]; z -= a[2];
  if (t === 'e') { const k0 = hypot(x / b[0], y / b[1], z / b[2]), k1 = hypot(x / b[0] ** 2, y / b[1] ** 2, z / b[2] ** 2); return k1 < 1e-9 ? -min(...b) : k0 * (k0 - 1) / k1; }
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], q = max(0, min(1, (d[0] * x + d[1] * y + d[2] * z) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1))); return hypot(x - d[0] * q, y - d[1] * q, z - d[2] * q) - ra - (rb - ra) * q;
}
function wzor(gatunek, obrys) {
  const B = wzorGatunku(gatunek), obcy = !!OBCY[gatunek], glina = (x, y, z) => { let m = 1e9; for (const b of B) m = min(m, odBryly(b, x, y, z)); return m; };
  // Profil: o ile malowana twarz wystaje w osi dalej albo bliżej niż wzór, na każdej wysokości.
  const Z0 = -9, N = 80, brzeg = (f, z) => { for (let x = 13; x > 1; x -= 0.1) if (f(x, 0, z) < 0) return x; return null; };
  let D = [...Array(N)].map((_, i) => { const z = Z0 + i * 0.25, a = brzeg(obrys, z), b = brzeg(glina, z); return a === null || b === null ? null : max(-2.5, min(3.5, a - b)); });
  const p = D.findIndex((v) => v !== null), q = N - 1 - [...D].reverse().findIndex((v) => v !== null); D = D.map((v, i) => v ?? (i < p ? D[p] : i > q ? D[q] : 0));
  for (let s = 0; s < 3; s++) D = D.map((v, i) => ((D[i - 1] ?? v) + 2 * v + (D[i + 1] ?? v)) / 4);
  const profil = (z) => { const i = max(0, min(N - 1.01, (z - Z0) * 4)), j = i | 0; return D[j] + (D[j + 1] - D[j]) * (i - j); };
  return (x, y, z) => {                                  // zapas: twarz ciasno, włosy i tył głowy luźno (u ludzi są dowolne)
    const l = obcy ? 0.3 + st(2.5, -0.5, x) * (1 + max(0, -z - 2) * 0.25) : 0.3 + max(0, 2.2 - x) * 0.9 + max(0, z - 3.5) * 0.4;
    return min(glina(x - profil(z) * st(0, 4, x), y, z) - l, odBryly(KARKOWKA, x, y, z) - 1.2);
  };
}

// Siatka głowy. A: przezroczystość pięciu widoków (128 × 640 bajtów). Wierzchołek: pozycja i normalna w osiach głowy, w jednostkach wzoru.
export function siatkaGlowy(A, gatunek = '') {
  const W = [...Array(WIDOKI)].map((_, k) => odleglosci(A.subarray(k * R * R, (k + 1) * R * R))), obrys = obrysy(W), gl = wzor(gatunek, obrys), h = 0.3, [x0, y0, z0] = [-14, -13, -15], nx = 88, ny = 88, nz = 91, id = (i, j, k) => i + nx * (j + ny * k);
  let D = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * h, y = y0 + j * h, z = z0 + k * h, d = obrys(x, y, z) - 0.05; D[id(i, j, k)] = d > 2 ? d : wspolna(d, gl(x, y, z)); }
  for (let s = 0; s < 2; s++) for (const o of [1, nx, nx * ny]) { const E = new Float32Array(D); for (let i = o; i < D.length - o; i++) E[i] = (D[i - o] + 2 * D[i] + D[i + o]) / 4; D = E; }
  const V = [], I = [], nr = new Int32Array(D.length).fill(-1), w = (v, n) => max(1, min(n - 2, v));
  const spad = (i, j, k) => { const a = id(w(i, nx), w(j, ny), w(k, nz)); return [D[a + 1] - D[a - 1], D[a + nx] - D[a - nx], D[a + nx * ny] - D[a - nx * ny]]; };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const r = (c) => id(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2)); let m = 0; for (let c = 0; c < 8; c++) if (D[r(c)] < 0) m |= 1 << c; if (!m || m === 255) continue;
    const a = [0, 0, 0], N = [0, 0, 0]; let n = 0;
    for (let c = 0; c < 8; c++) {
      const q = spad(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2)); for (let l = 0; l < 3; l++) N[l] += q[l];
      for (const o of [1, 2, 4]) if (!(c & o) && (m >> c & 1) !== (m >> (c | o) & 1)) { const t = D[r(c)] / (D[r(c)] - D[r(c | o)]); a[0] += (c & 1) + (o === 1 ? t : 0); a[1] += (c >> 1 & 1) + (o === 2 ? t : 0); a[2] += (c >> 2) + (o === 4 ? t : 0); n++; }
    }
    const l = hypot(...N) || 1; nr[id(i, j, k)] = V.length / 6; V.push(x0 + (i + a[0] / n) * h, y0 + (j + a[1] / n) * h, z0 + (k + a[2] / n) * h, N[0] / l, N[1] / l, N[2] / l);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = D[id(i, j, k)] < 0;
    for (const [d, u, v] of [[JED[0], JED[1], JED[2]], [JED[1], JED[2], JED[0]], [JED[2], JED[0], JED[1]]]) {
      if (a === D[id(i + d[0], j + d[1], k + d[2])] < 0) continue;
      const q = (s, t) => nr[id(i - u[0] * s - v[0] * t, j - u[1] * s - v[1] * t, k - u[2] * s - v[2] * t)], c = [q(0, 0), q(1, 0), q(1, 1), q(0, 1)]; if (min(...c) >= 0) I.push(c[0], c[1], c[2], c[0], c[2], c[3]);
    }
  }
  return { V: new Float32Array(V), I: new Uint32Array(I) };
}

// ---------- WebGL ----------
const SKALA_GLOWY = 0.742;                               // jednostka wzoru w jednostkach ciała: czaszka 7,9 px przy wzroście 96
const VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; uniform vec3 uO; uniform mat3 uA, uV; uniform vec4 uE; uniform float uR; out vec3 vP, vN;
void main(){ vP=p; vN=n; vec3 q=uV*(uO+uA*p); gl_Position=vec4(q.x*uE.x+uE.z, q.y*uE.y+uE.w, -q.z*uR, 1); }`;
const FS = `#version 300 es
precision highp float; in vec3 vP, vN; uniform mat3 uW[8]; uniform float uB[8]; uniform sampler2D uT; out vec4 o;
void main(){ vec3 N=normalize(vN); vec4 s=vec4(0);
 for(int k=0;k<8;k++){ vec3 q=uW[k]*vP; int r=k>4?8-k:k; vec2 t=vec2(64.+(k>4?-q.x:q.x),60.+q.y), c=clamp(t,vec2(1.5),vec2(126.5)); vec4 b=texture(uT,vec2(c.x/128.,(c.y+float(r)*128.)/640.));
  if(c!=t) b*=.001; float w=(uB[k]+.0015)*smoothstep(-.05,.5,(uW[k]*N).z/4.45)*smoothstep(.5,.95,b.a)+1e-6*b.a; s+=vec4(b.rgb/max(b.a,.0005),1.)*w; }
 if(s.a<1e-9) discard; o=vec4(min(s.rgb/s.a,1.),1); }`;
// Rysownik głów w scenie plynne.js: ta sama głębokość co ciało, więc kołnierz, kaptur i dłonie zasłaniają głowę same.
export function rysownikGlow(g) {
  const pr = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, FS]]) { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); g.attachShader(pr, x); }
  g.linkProgram(pr); const u = new Proxy({}, { get: (o, n) => (o[n] ??= g.getUniformLocation(pr, n)) }), siatki = {}, obrazy = {}; g.useProgram(pr); g.uniformMatrix3fv(u.uW, false, MACIERZE);
  return {
    ma: (n) => !!siatki[n], maObraz: (n) => !!obrazy[n],
    wstaw(n, m) {
      const a = g.createVertexArray(); g.bindVertexArray(a); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, m.V, g.STATIC_DRAW); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ELEMENT_ARRAY_BUFFER, m.I, g.STATIC_DRAW);
      for (const l of [0, 1]) { g.enableVertexAttribArray(l); g.vertexAttribPointer(l, 3, g.FLOAT, false, 24, l * 12); } siatki[n] = { a, n: m.I.length };
    },
    obraz(n, cv) {
      const t = obrazy[n] = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, cv); g.generateMipmap(g.TEXTURE_2D);
      for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
    },
    // srodek i osie czaszki w świecie, V: kamera (jak w plynne.js), uE i uR: to samo położenie na płótnie co ciało
    rysuj(n, obr, [srodek, osie], V, uE, uR) {
      const kam = osie.map((o) => o[0] * V[0][2] + o[1] * V[1][2] + o[2] * V[2][2]), az = Math.atan2(kam[1], kam[0]);      // skąd patrzy kamera, w osiach głowy
      const B = KIERUNKI.map((k) => st(0.18, 0.82, 1 - abs(Math.atan2(Math.sin(az - k), Math.cos(az - k))) / (Math.PI / 4)));
      g.useProgram(pr); g.uniform3fv(u.uO, srodek); g.uniformMatrix3fv(u.uA, false, osie.flat().map((v) => v * SKALA_GLOWY)); g.uniformMatrix3fv(u.uV, false, V.flat()); g.uniform4fv(u.uE, uE); g.uniform1f(u.uR, uR); g.uniform1fv(u.uB, B);
      g.bindVertexArray(siatki[n].a); g.bindTexture(g.TEXTURE_2D, obrazy[obr]); g.drawElements(g.TRIANGLES, siatki[n].n, g.UNSIGNED_INT, 0);
    },
  };
}
