// Głowa 3D z malowanej planszy „Głowa”. Bryłę dają obrysy pięciu malowanych widoków (przód, skos, bok, tył skosem, tył) i trzech odbitych:
// każdy widok to walec o kształcie obrysu, a głowa to ich wspólna część. Głębokość twarzy poprawia gliniany wzór (manekin.js), dosunięty do
// malowanego profilu tej osoby. Na bryłę rzutowane są te same malunki: z kierunku planszy głowa wygląda dokładnie jak namalowana,
// a między kierunkami dwa sąsiednie widoki przechodzą jeden w drugi, nasunięte na siebie (dopasowanie: oczy na oczy, nos na nos). Nowa głowa w spis.js nie wymaga tu żadnej zmiany.
import { doWidoku } from './bryly.js';
import { OBCY } from './manekin.js';
export const POLE = 128, WIDOKI = 5;                     // obraz widoków: pięć pól 128 × 128 jedno pod drugim
const R = POLE, CX = 64, CY = 60, J = 4.45, { hypot, min, max, abs, floor } = Math;                  // środek czaszki w polu i px na jednostkę wzoru
const OSIE = [[0.9992009587217893,0,-0.039968038348871575],[0,0.9999999999999997,0],[0.039968038348871575,0,0.9992009587217893]];      // ustawienie głowy na planszy w postawie „stoi”: osieGlowy(ukladGlowy('podstawowa', 8).s, KARK) z manekin.js
export const katWidoku = (k) => Math.PI / 2 + k * Math.PI / 4;
const rzut = (p, kat) => doWidoku([0, 1, 2].map((i) => OSIE[0][i] * p[0] + OSIE[1][i] * p[1] + OSIE[2][i] * p[2]), kat, J);
const JED = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], RZUTY = [...Array(8)].map((_, k) => JED.map((v) => rzut(v, katWidoku(k))));
export const MACIERZE = RZUTY.flat(2), KIERUNKI = RZUTY.map((m) => Math.atan2(m[1][2], m[0][2]));      // macierze ośmiu widoków i skąd patrzą, w osiach głowy
const POLOWY = [...Array(8)].map((_, k) => JED.flatMap((v) => rzut(v, katWidoku(k + 0.5)))), ZWROT = Math.sign(Math.sin(KIERUNKI[1] - KIERUNKI[0]));      // widoki z połowy drogi między malowanymi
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
export function siatkaGlowy(A, gatunek = '', punkty = null) {
  if (punkty) return glowaZeZdjec(A, punkty);
  const W = [...Array(WIDOKI)].map((_, k) => odleglosci(A.subarray(k * R * R, (k + 1) * R * R))), obrys = obrysy(W), gl = wzor(gatunek, obrys), h = 0.3, [x0, y0, z0] = [-14, -13, -15], nx = 88, ny = 88, nz = 91, id = (i, j, k) => i + nx * (j + ny * k);
  let D = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * h, y = y0 + j * h, z = z0 + k * h, d = obrys(x, y, z) - 0.05; D[id(i, j, k)] = d > 2 ? d : wspolna(d, gl(x, y, z)); }
  for (let s = 0; s < 2; s++) D = wygladz(D, nx, ny); return powierzchnia(D, nx, ny, nz, h, [x0, y0, z0]);
}
const wygladz = (D, nx, ny) => { for (const o of [1, nx, nx * ny]) { const E = new Float32Array(D); for (let i = o; i < D.length - o; i++) E[i] = (D[i - o] + 2 * D[i] + D[i + o]) / 4; D = E; } return D; };
function powierzchnia(D, nx, ny, nz, h, [x0, y0, z0]) {    // siatka trójkątów powierzchni pola D
  const id = (i, j, k) => i + nx * (j + ny * k), V = [], I = [], nr = new Int32Array(D.length).fill(-1), w = (v, n) => max(1, min(n - 2, v));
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

// ---------- Głowa ze zdjęć prawdziwej osoby (premium, w spis.js „punkty”) ----------
// Zdjęcia z różnych stron nie pasują do siebie co do piksela: przecięcie ich obrysów ucinało nos, a widoki zmieniane z kamerą przeskakiwały. Tu bryła
// jest jedna, wymodelowana, a zdjęcia są jej skórą: każde miejsce głowy ma zawsze ten sam kawałek zdjęcia, skądkolwiek patrzy kamera. Punkty twarzy
// (oczy, nos, usta, broda, zawiasy okularów, uszy) zaznaczone na zdjęciach trafiają w te same miejsca modelu, obrys zdjęcia w obrys modelu.
const gl = (a, b, k) => { const q = max(k - abs(a - b), 0) / k; return min(a, b) - q * q * k * 0.25; };
const kl = (x, y, z, a, b, ra, rb = ra) => odBryly(['k', a, b, ra, rb], x, y, z), eli = (x, y, z, c, r) => odBryly(['e', c, r], x, y, z);
function czaszka(x, y, z) {
  const a = abs(y); let d = gl(eli(x, y, z, [-0.7, 0, 3.6], [7.3, 6, 7.3]), eli(x, y, z, [1.5, 0, -2.2], [5.1, 5.1, 6.6]), 2.4);
  d = gl(d, eli(x, y, z, [2.6, 0, -6], [4.3, 4.6, 3.8]), 1.6); d = gl(d, kl(x, y, z, [-2.4, 0, -4], [-2.9, 0, -14], 4.5, 4.8), 1.6);      // szczęka i kark
  d = gl(d, kl(x, a, z, [5.5, 0.6, 2.1], [4.6, 4.1, 1.9], 0.9), 1.1); d = gl(d, eli(x, a, z, [4, 3.4, -1.6], [2, 1.8, 1.8]), 1.4);      // łuk brwiowy i policzek
  const oko = eli(x, a, z, [7.1, 3.1, 0.6], [1.6, 1.9, 1]), q = max(0.8 - abs(d + oko), 0) / 0.8; d = max(d, -oko) + q * q * 0.2;
  d = gl(d, kl(x, y, z, [6, 0, 1.6], [7.7, 0, -1], 0.6, 0.85), 0.9); d = gl(d, eli(x, a, z, [6.8, 0.85, -1.6], [0.95, 0.7, 0.65]), 0.5);      // nos
  d = gl(d, eli(x, y, z, [6.5, 0, -4.1], [0.85, 2, 0.5]), 0.5); d = gl(d, eli(x, y, z, [6.5, 0, -5.1], [0.8, 1.6, 0.5]), 0.4); d = gl(d, eli(x, y, z, [5.5, 0, -7.6], [1.5, 2.3, 1.6]), 1);      // wargi i broda
  const u = -x - 1.8 + z * 0.1, e = a - 6.1 - u * 0.28, ucho = (hypot(u / 1.7, e / 0.55, (z + 0.3) / 2.8) - 1) * 0.55, misa = (hypot((u + 0.25) / 0.95, (e - 0.55) / 0.5, (z + 0.2) / 1.6) - 1) * 0.5; return gl(d, max(ucho, -misa), 0.35);
}
const MIEJSCA = { nos: [8.5, 0, -1.2], usta: [7.3, 0, -4.6], broda: [5, 0, -9.7], oko: [5.8, 3.1, 0.7], kat: [6.2, 2, -4.6], zawias: [4.8, 5.8, 2.2], ucho: [-1.8, 6.7, -0.2], uchoG: [-1.8, 6.6, 2.4], uchoD: [-1.6, 6.3, -3] };
export function glowaZeZdjec(A, punkty) {
  const h = 0.26, nx = 94, ny = 78, nz = 102, p0 = [-11, -10.1, -14.6]; let D = new Float32Array(nx * ny * nz);
  for (let k = 0, n = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) D[n++] = czaszka(p0[0] + i * h, p0[1] + j * h, p0[2] + k * h);
  const m = powierzchnia(wygladz(D, nx, ny), nx, ny, nz, h, p0), F = [], naPole = (k, [x, y, z]) => { const a = k * Math.PI / 4; return [CX - J * (x * Math.sin(a) - y * Math.cos(a)), CY - J * z]; };      // zdjęcia robiono na wysokości oczu; y w prawo na zdjęciu
  for (let k = 0; k < WIDOKI; k++) {
    const P = [], w0 = k ? 1 : -1;                         // na wprost „oko” to lewe na zdjęciu, „oko2” prawe
    for (const [n, q] of Object.entries(punkty[k] || {})) { const b = n.replace('2', ''), [x, y, z] = MIEJSCA[b], t = naPole(k, [x, y * (b === n ? w0 : -w0), z]); P.push([...t, q[0] - t[0], q[1] - t[1], 1]); }
    const M = [...Array(R)].map(() => [1e9, -1e9]); for (let i = 0; i < m.V.length; i += 6) { const [u, v] = naPole(k, [m.V[i], m.V[i + 1], m.V[i + 2]]), r = M[max(0, min(R - 1, Math.round(v)))]; r[0] = min(r[0], u); r[1] = max(r[1], u); }
    for (let v = 14; v < 106; v += 5) { let a = 0, b = R - 1; const t = (x) => A[(k * R + v) * R + x] > 200; while (a < R && !t(a)) a++; while (b > a && !t(b)) b--; if (b - a > 20 && M[v][1] > M[v][0]) P.push([M[v][0], v, a + 2 - M[v][0], 0, 0.35], [M[v][1], v, b - 1.5 - M[v][1], 0, 0.35]); }
    for (let j = 0; j < WEZLY; j++) for (let i = 0; i < WEZLY; i++) { let a = 0, b = 0, s = 1e-9; for (const [u, v, du, dv, w] of P) { const g = w / ((u - i * 8 - 4) ** 2 + (v - j * 8 - 4) ** 2 + 12) ** 1.6; a += du * g; b += dv * g; s += g; } F.push(...[a / s, b / s].map((q) => max(0, min(255, Math.round(128 + q * 8))))); }
  }
  return { ...m, F: new Uint8Array(F) };
}

// Generator maluje tę samą twarz w każdym widoku trochę inaczej obróconą. Dla pary sąsiednich widoków, oglądanych z połowy drogi (A i B: piksele
// 128 × 128), szuka na siatce 16 × 16, o ile px rysy z A są przesunięte w B. Wynik: bajty RG na węzeł, 128 to zero, 8 na px.
const WEZLY = 16;
function przesuniecia(A, B) {
  const n = R * R, cechy = (p) => {                      // barwa bez średniej z otoczenia: rysy zostają, różnice światła znikają
    const F = new Float32Array(n * 3), w = new Uint8Array(n); for (let i = 0; i < n; i++) w[i] = p[i * 4 + 3] > 200 ? 1 : 0;
    for (let c = 0; c < 3; c++) {
      const S = new Float64Array((R + 1) * (R + 1)), N = new Int32Array((R + 1) * (R + 1)); for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) { const i = y * R + x, q = (y + 1) * (R + 1) + x + 1; S[q] = S[q - 1] + S[q - R - 1] - S[q - R - 2] + (w[i] ? p[i * 4 + c] : 0); N[q] = N[q - 1] + N[q - R - 1] - N[q - R - 2] + w[i]; }
      for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) if (w[y * R + x]) { const a = max(0, x - 8), b = min(R, x + 9), e = max(0, y - 8) * (R + 1), f = min(R, y + 9) * (R + 1), s = (T) => T[f + b] - T[f + a] - T[e + b] + T[e + a]; F[(y * R + x) * 3 + c] = p[(y * R + x) * 4 + c] - s(S) / s(N); }
    }
    return { F, w };
  }, a = cechy(A), b = cechy(B);
  const blad = (cx, cy, r, dx, dy) => { let s = 0, l = 0; for (let y = max(0, cy - r); y < min(R, cy + r + 1); y += 2) for (let x = max(0, cx - r); x < min(R, cx + r + 1); x += 2) { const X = x + dx, Y = y + dy, i = y * R + x, j = Y * R + X; if (X < 0 || Y < 0 || X >= R || Y >= R || !a.w[i] || !b.w[j]) continue; l++; for (let c = 0; c < 3; c++) s += min(2500, (a.F[i * 3 + c] - b.F[j * 3 + c]) ** 2); } return l > 12 ? s / l : null; };
  const naj = (cx, cy, r, mx, my, zx, zy, kara) => { let w = [mx, my, 0], m = 1e9, zero = 0; for (let dy = -zy; dy <= zy; dy++) for (let dx = -zx; dx <= zx; dx++) { const e = blad(cx, cy, r, mx + dx, my + dy); if (e === null) continue; const q = e + kara * (dx * dx + dy * dy); if (!dx && !dy) zero = q; if (q < m) { m = q; w = [mx + dx, my + dy, 0]; } } w[2] = max(0.02, (zero - m) / (zero + 60)); return w; };
  const [gx, gy] = naj(64, 64, 44, 0, 0, 15, 5, 1), D = []; for (let j = 0; j < WEZLY; j++) for (let i = 0; i < WEZLY; i++) D.push(blad(i * 8 + 4, j * 8 + 4, 9, 0, 0) === null ? [gx, gy, 0.001] : naj(i * 8 + 4, j * 8 + 4, 9, gx, gy, 5, 3, 4));
  let P = D.map((v) => v.slice()); for (let s = 0; s < 4; s++) P = P.map((v, n0) => { const x = n0 % WEZLY, y = (n0 / WEZLY) | 0, o = [0, 0, 0]; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= WEZLY || Y >= WEZLY) continue; const q = P[Y * WEZLY + X], w = q[2] * (i || j ? 0.5 : 1); o[0] += q[0] * w; o[1] += q[1] * w; o[2] += w; } return [o[0] / o[2], o[1] / o[2], v[2] * 0.6 + o[2] * 0.08]; });
  return P.flatMap(([x, y]) => [x, y].map((v) => max(0, min(255, Math.round(128 + v * 8)))));
}

// ---------- WebGL ----------
const SKALA_GLOWY = 0.742;                               // jednostka wzoru w jednostkach ciała: czaszka 7,9 px przy wzroście 96
const VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; uniform vec3 uO; uniform mat3 uA, uV; uniform vec4 uE; uniform float uR; out vec3 vP, vN;
void main(){ vP=p; vN=n; vec3 q=uV*(uO+uA*p); gl_Position=vec4(q.x*uE.x+uE.z, q.y*uE.y+uE.w, -q.z*uR, 1); }`;
const FS = `#version 300 es
precision highp float; in vec3 vP, vN; uniform mat3 uW[8]; uniform float uB[8]; uniform sampler2D uT, uF; uniform mat3 uH; uniform float uS, uL, uMi; uniform int uA1, uB1; uniform float uM, uK, uKs; out vec4 o;
// Głowa ze zdjęć: o tym, które zdjęcie widać, decyduje miejsce na głowie, nie kamera.
vec3 zdjecie(){ float a=abs(atan(vP.y,vP.x+1.))*57.2958; vec3 s=vec3(0); float c[6]=float[6](-1e3,46.,74.,118.,160.,1e3);
 for(int k=0;k<5;k++){ float w=smoothstep(c[k]-6.,c[k]+6.,a)*(1.-smoothstep(c[k+1]-6.,c[k+1]+6.,a)); if(w<=0.) continue; float y=k>0&&k<4?abs(vP.y):vP.y*uM, e=float(k)*.785398; vec2 t=vec2(64.-4.45*(vP.x*sin(e)-y*cos(e)),60.-4.45*vP.z), g=clamp(t/128.,vec2(.03125),vec2(.96875)); t+=(texture(uF,vec2(g.x,(g.y+float(k))*.2)).rg*255.-128.)/8.;
  t=clamp(t,vec2(3.),vec2(125.,105.)); vec4 b=texture(uT,vec2(t.x/128.,(t.y+float(k)*128.)/640.)); s+=b.rgb/max(b.a,.01)*w; } return mix(vec3(dot(s,vec3(.3,.59,.11))),s,.84)*.9; }      // barwy stonowane do malowanych głów
// uK: wysokość podniesienia głowy, gdy jest na niej czapka; czubek głowy chowa się wtedy pod czapką (-99: bez czapki).
void main(){ if(uK>-9. && vP.z+uK>3.75*uKs+vP.x*.17) discard; if(uM!=0.){ o=vec4(zdjecie(),1.); return; } vec3 N=normalize(vN); vec4 s=vec4(0); vec2 f=vec2(0);
 if(uS>=0.){ vec3 h=uH*vP; vec2 q=clamp(vec2(64.+uMi*h.x,60.+h.y)/128.,vec2(.03125),vec2(.96875)); f=(texture(uF,vec2(q.x,(q.y+uL)*.25)).rg*255.-128.)/8.; }
 for(int k=0;k<8;k++){ vec3 q=uW[k]*vP; int r=k>4?8-k:k; vec2 t=vec2(64.+(k>4?-q.x:q.x),60.+q.y); if(uS>=0.){ vec2 e=f*vec2(k==0||k==4?uMi:1.,1.); if(k==uA1) t-=e*uS; if(k==uB1) t+=e*(1.-uS); } vec2 c=clamp(t,vec2(1.5),vec2(126.5)); vec4 b=texture(uT,vec2(c.x/128.,(c.y+float(r)*128.)/640.));
  if(c!=t) b*=.001; float w=(uB[k]+(uS<0.?0.:.0015))*smoothstep(-.05,.5,(uW[k]*N).z/4.45)*smoothstep(.5,.95,b.a)+1e-6*b.a; s+=vec4(b.rgb/max(b.a,.0005),1.)*w; }
 if(s.a<(uS<0.?.3:1e-9)) discard; o=vec4(min(s.rgb/s.a,1.),1); }`;
// Rysownik głów w scenie plynne.js: ta sama głębokość co ciało, więc kołnierz, kaptur i dłonie zasłaniają głowę same.
export function rysownikGlow(g) {
  const pr = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, FS]]) { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); g.attachShader(pr, x); }
  g.linkProgram(pr); const u = new Proxy({}, { get: (o, n) => (o[n] ??= g.getUniformLocation(pr, n)) }), siatki = {}, obrazy = {}, pary = {}; g.useProgram(pr); g.uniform1i(u.uT, 0); g.uniform1i(u.uF, 1); g.uniformMatrix3fv(u.uW, false, MACIERZE);
  const ustaw = (t, v) => { for (const [k, w] of [[g.TEXTURE_MIN_FILTER, v], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, w); return t; };
  // Dopasowanie czterech par widoków, raz na głowę: każdy widok pary sam na bryle, oglądany z połowy drogi.
  function dopasuj(n) {
    g.useProgram(pr); g.uniform1f(u.uK, -99); g.uniform1f(u.uM, 0); const bajty = [], sam = (k, m) => {
      const p = new Uint8Array(R * R * 4), o = new Uint8Array(R * R * 4); g.viewport(0, 0, R, R); g.scissor(0, 0, R, R); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
      g.uniform3fv(u.uO, [0, 0, 0]); g.uniformMatrix3fv(u.uA, false, JED.flat()); g.uniformMatrix3fv(u.uV, false, m.map((v, i) => (i % 3 === 1 ? -v : v))); g.uniform4fv(u.uE, [2 / R, 2 / R, 0, 1 - 2 * CY / R]); g.uniform1f(u.uR, 1 / 260); g.uniform1f(u.uS, -1); g.uniform1fv(u.uB, KIERUNKI.map((_, i) => +(i === k)));
      g.drawElements(g.TRIANGLES, siatki[n].n, g.UNSIGNED_INT, 0); g.readPixels(0, 0, R, R, g.RGBA, g.UNSIGNED_BYTE, p); for (let y = 0; y < R; y++) o.set(p.subarray((R - 1 - y) * R * 4, (R - y) * R * 4), y * R * 4); return o;
    };
    for (let k = 0; k < 4; k++) { const m = POLOWY[k]; bajty.push(...przesuniecia(sam(k, m), sam(k + 1, m))); }
    return siatkaPrzesuniec(new Uint8Array(bajty), 4);
  }
  function siatkaPrzesuniec(b, ile) { const t = g.createTexture(); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.texImage2D(g.TEXTURE_2D, 0, g.RG8, WEZLY, WEZLY * ile, 0, g.RG, g.UNSIGNED_BYTE, b); g.pixelStorei(g.UNPACK_ALIGNMENT, 4); ustaw(t, g.LINEAR); g.activeTexture(g.TEXTURE0); return t; }
  return {
    ma: (n) => !!siatki[n], zeZdjec: (n) => !!siatki[n]?.zdjecia, maObraz: (n) => !!obrazy[n],
    // Wołać przed rysowaniem klatki: dopasowanie maluje po płótnie. Zwraca, czy głowę można już rysować.
    gotowa(n, obr) { if (!siatki[n] || !obrazy[obr]) return false; if (!pary[n]) { g.bindVertexArray(siatki[n].a); g.bindTexture(g.TEXTURE_2D, obrazy[obr]); pary[n] = dopasuj(n); } return true; },      // głowa ze zdjęć ma pary od razu z siatki
    wstaw(n, m) {
      const a = g.createVertexArray(); g.bindVertexArray(a); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, m.V, g.STATIC_DRAW); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ELEMENT_ARRAY_BUFFER, m.I, g.STATIC_DRAW);
      for (const l of [0, 1]) { g.enableVertexAttribArray(l); g.vertexAttribPointer(l, 3, g.FLOAT, false, 24, l * 12); } siatki[n] = { a, n: m.I.length, zdjecia: !!m.F }; if (m.F) pary[n] = siatkaPrzesuniec(m.F, WIDOKI);
    },
    obraz(n, cv) {
      const t = obrazy[n] = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, cv); g.generateMipmap(g.TEXTURE_2D);
      ustaw(t, g.LINEAR_MIPMAP_LINEAR);
    },
    // pod: o ile wyżej siedzi głowa (w jednostkach ciała), srodek i osie czaszki w świecie, V: kamera (jak w plynne.js), uE i uR: to samo położenie na płótnie co ciało
    rysuj(n, obr, pod, [srodek, osie], V, uE, uR, czapka) {
      const kam = osie.map((o) => o[0] * V[0][2] + o[1] * V[1][2] + o[2] * V[2][2]), az = Math.atan2(kam[1], kam[0]);      // skąd patrzy kamera, w osiach głowy
      const l = ((az - KIERUNKI[0]) * ZWROT / (Math.PI / 4) + 16) % 8, a = floor(l) % 8, b = (a + 1) % 8, q = l - floor(l), odb = a > 3, B = KIERUNKI.map((_, k) => (k === a ? 1 - st(0.2, 0.8, q) : k === b ? st(0.2, 0.8, q) : 0));      // między widokiem a i b
      g.useProgram(pr); g.uniform1f(u.uK, czapka ? pod / SKALA_GLOWY : -99); g.uniform1f(u.uKs, czapka || 1); g.uniform1f(u.uM, siatki[n].zdjecia ? Math.sign(RZUTY[0][1][0]) : 0); g.uniform3fv(u.uO, srodek.map((v, i) => v + osie[2][i] * pod)); g.uniformMatrix3fv(u.uA, false, osie.flat().map((v) => v * SKALA_GLOWY)); g.uniformMatrix3fv(u.uV, false, V.flat()); g.uniform4fv(u.uE, uE); g.uniform1f(u.uR, uR); g.uniform1fv(u.uB, B);
      g.uniform1f(u.uS, odb ? 1 - q : q); g.uniform1f(u.uL, odb ? 7 - a : a); g.uniform1f(u.uMi, odb ? -1 : 1); g.uniform1i(u.uA1, odb ? b : a); g.uniform1i(u.uB1, odb ? a : b); g.uniformMatrix3fv(u.uH, false, POLOWY[a]);
      g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, pary[n]); g.activeTexture(g.TEXTURE0);
      g.bindVertexArray(siatki[n].a); g.bindTexture(g.TEXTURE_2D, obrazy[obr]); g.drawElements(g.TRIANGLES, siatki[n].n, g.UNSIGNED_INT, 0);
    },
  };
}
