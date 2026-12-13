// Rysowanie brył 3D na canvasie: promienie liczone na CPU, bez bibliotek i bez WebGL. Używa go manekin.js.
//
// Bryły w układzie postaci [przód, prawo, góra] w px planszy, stopy na 0:
//   k(a, b, ra, rb, kolor) kapsuła, kula(a, r, kolor), p(środek, osie, połowy, zaokrąglenie, kolor) pudełko, e(środek, osie, promienie, kolor).
// Kolor: [r, g, b, połysk]. Ostatni argument (sw) większy od 0: bryła świeci i nie ma cieni.
// Pole w bryły: 1 góra stroju, 2 dół (manekin.js). Wynik ma w klasy numer warstwy każdego piksela; do cięcia ubrań.
let SE = Math.sin(25 * Math.PI / 180);                  // kamera 25° nad horyzontem
export let CE = Math.cos(25 * Math.PI / 180);
export const SKALA = 1.155;         // SKALA: stojący ma po rzucie 96 px

export const add = (a, b, t = 1) => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];
export const roz = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const krz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dlug = (a) => Math.hypot(a[0], a[1], a[2]);
export const jed = (a) => { const l = dlug(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const prost = (a, n) => jed(add(a, n, -dot(a, n)));   // część a prostopadła do n

export const k = (a, b, ra, rb, kol, sw) => ({ t: 'k', a, b, ra, rb, kol, sw });
export const kula = (a, r, kol, sw) => k(a, a, r, r, kol, sw);
export const p = (c, o, h, r, kol, sw) => ({ t: 'p', c, o, h, r, kol, sw });
export const e = (c, o, h, kol, sw) => ({ t: 'e', c, o, h, kol, sw });

export const walec = (c, o, h, r, kol, sw) => ({ t: 'w', c, o, h, r, kol, sw });      // oś: o[2], promień h[0], połowa wysokości h[2]
// Meble (narzedzia/wnetrza) biorą 30°, dokładny rzut 2:1 z Desantu; postacie zostają przy 25°.
export function kamera(stopnie) { SE = Math.sin(stopnie * Math.PI / 180); CE = Math.cos(stopnie * Math.PI / 180); }

export function doWidoku(v, kat, skala) {                       // → [x w prawo, y w dół, z do kamery]
  const c = Math.cos(kat), s = Math.sin(kat), X = (v[0] * c - v[1] * s) * skala, Y = (v[0] * s + v[1] * c) * skala, Z = v[2] * skala;
  return [X, Y * SE - Z * CE, Y * CE + Z * SE];
}
function przygotuj(bryly, kat) {
  return bryly.map((b) => {
    const w = { t: b.t, kol: b.kol, w: b.w || 0, sw: b.sw || 0, r: (b.r || 0) * SKALA };
    if (b.t === 'k') {
      w.a = doWidoku(b.a, kat, SKALA); const z = doWidoku(b.b, kat, SKALA);
      w.ra = b.ra * SKALA; w.rb = (b.rb ?? b.ra) * SKALA; w.ba = roz(z, w.a); w.bb = dot(w.ba, w.ba) || 1e-6;
      w.s = mix(w.a, z, 0.5); w.R = Math.sqrt(w.bb) / 2 + Math.max(w.ra, w.rb);
    } else {
      w.s = doWidoku(b.c, kat, SKALA); w.o = b.o.map((v) => doWidoku(jed(v), kat, 1)); w.h = b.h.map((v) => v * SKALA);
      w.R = b.t === 'e' ? Math.max(...w.h) : Math.hypot(...w.h) + w.r;
    }
    return w;
  });
}
function odl(w, x, y, z) {                               // odległość punktu od powierzchni bryły
  if (w.t === 'k') {
    const a = w.a, ba = w.ba, px = x - a[0], py = y - a[1], pz = z - a[2];
    const q = Math.max(0, Math.min(1, (px * ba[0] + py * ba[1] + pz * ba[2]) / w.bb));
    return Math.hypot(px - ba[0] * q, py - ba[1] * q, pz - ba[2] * q) - (w.ra + (w.rb - w.ra) * q);
  }
  const dx = x - w.s[0], dy = y - w.s[1], dz = z - w.s[2], o = w.o, h = w.h;
  const a = Math.abs(dx * o[0][0] + dy * o[0][1] + dz * o[0][2]);
  const b = Math.abs(dx * o[1][0] + dy * o[1][1] + dz * o[1][2]);
  const c = Math.abs(dx * o[2][0] + dy * o[2][1] + dz * o[2][2]);
  if (w.t === 'e') {
    const k0 = Math.hypot(a / h[0], b / h[1], c / h[2]), k1 = Math.hypot(a / (h[0] * h[0]), b / (h[1] * h[1]), c / (h[2] * h[2]));
    return k1 < 1e-9 ? -Math.min(h[0], h[1], h[2]) : k0 * (k0 - 1) / k1;
  }
  if (w.t === 'w') { const q = Math.hypot(a, b) - h[0] + w.r, u = c - h[2] + w.r; return Math.hypot(Math.max(q, 0), Math.max(u, 0)) + Math.min(0, Math.max(q, u)) - w.r; }
  const qa = a - h[0] + w.r, qb = b - h[1] + w.r, qc = c - h[2] + w.r;
  return Math.hypot(Math.max(qa, 0), Math.max(qb, 0), Math.max(qc, 0)) + Math.min(0, Math.max(qa, qb, qc)) - w.r;
}

const SWIATLO = jed([-0.3, -0.75, 0.6]);                 // z góry i z przodu, lekko z lewej: odbicie postaci nie razi
const POLYSK = jed([SWIATLO[0], SWIATLO[1], SWIATLO[2] + 1]);
// Rysuje bryły w polu w×h; (cx, cy): punkt na ziemi pod postacią. N: próbek na bok piksela. Zwraca canvas z przezroczystym tłem.
export function rysujBryly(bryly, kat, w, h, cx, cy, N = 3) {
  const W = w * N, H = h * N, L = przygotuj(bryly, kat), kol = new Float32Array(W * H * 3), gl = new Float32Array(W * H).fill(-1e9), wa = new Uint8Array(W * H), klasy = new Uint8Array(w * h), T = 12;
  let bliski = null;
  const mapa = (l, x, y, z) => { let m = 1e9; for (let i = 0; i < l.length; i++) { const d = odl(l[i], x, y, z); if (d < m) { m = d; bliski = l[i]; } } return m; };
  for (let ty = 0; ty < H; ty += T) for (let tx = 0; tx < W; tx += T) {
    const sx = (tx + T / 2) / N - cx, sy = (ty + T / 2) / N - cy, pr = T / N * 0.71;
    const blisko = (zapas) => L.filter((b) => Math.hypot(b.s[0] - sx, b.s[1] - sy) < b.R + pr + zapas);
    const l = blisko(0.3); if (!l.length) continue;
    const la = blisko(6), zMax = Math.max(...l.map((b) => b.s[2] + b.R)), zMin = Math.min(...l.map((b) => b.s[2] - b.R));
    for (let j = ty; j < Math.min(H, ty + T); j++) for (let i = tx; i < Math.min(W, tx + T); i++) {
      const x = (i + 0.5) / N - cx, y = (j + 0.5) / N - cy; let z = zMax, traf = false;
      for (let q = 0; q < 90 && z > zMin; q++) { const d = mapa(l, x, y, z); if (d < 0.04) { traf = true; break; } z -= d * 0.9; }
      if (!traf) continue;
      const b = bliski, E = 0.12, P = j * W + i;
      const n = jed([mapa(l, x + E, y, z) - mapa(l, x - E, y, z), mapa(l, x, y + E, z) - mapa(l, x, y - E, z), mapa(l, x, y, z + E) - mapa(l, x, y, z - E)]);
      let cien = 1; for (const q of [1.5, 3.5, 6]) cien -= Math.max(0, q - mapa(la, x + n[0] * q, y + n[1] * q, z + n[2] * q)) / q * 0.2;
      const bl = b.sw ? 0 : Math.pow(Math.max(0, dot(n, POLYSK)), 28) * (b.kol[3] ?? 0.25) * 190;
      const jas = b.sw || (0.42 + 0.74 * Math.max(0, dot(n, SWIATLO)) + 0.1 * Math.max(0, -n[1])) * Math.max(0.35, cien);
      for (let c = 0; c < 3; c++) kol[P * 3 + c] = Math.min(255, b.kol[c] * jas + bl);
      gl[P] = z; wa[P] = b.w;
    }
  }
  // Obrys: brzeg sylwetki i uskoki głębi ciemniej, żeby ręka przed tułowiem była czytelna przy 36 px na ekranie.
  const out = new ImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, ile = 0; const gl12 = [0, 0, 0];
    for (let a = 0; a < N; a++) for (let c = 0; c < N; c++) {
      const X = x * N + c, Y = y * N + a, P = Y * W + X; if (gl[P] < -1e8) continue;
      let m = 1;
      for (let s = 0; s < 4; s++) {
        const X2 = X + (s === 0 ? 2 : s === 1 ? -2 : 0), Y2 = Y + (s === 2 ? 2 : s === 3 ? -2 : 0);
        const q = X2 < 0 || Y2 < 0 || X2 >= W || Y2 >= H ? -1e9 : gl[Y2 * W + X2];
        if (q < -1e8) m = Math.min(m, 0.38); else if (q - gl[P] > 2.5) m = Math.min(m, 0.5);
      }
      r += kol[P * 3] * m; g += kol[P * 3 + 1] * m; b += kol[P * 3 + 2] * m; ile++; gl12[wa[P]]++;
    }
    if (!ile) continue;
    klasy[y * w + x] = gl12[1] >= gl12[2] && gl12[1] >= gl12[0] ? 1 : gl12[2] >= gl12[0] ? 2 : 0;
    const P = (y * w + x) * 4; out.data[P] = r / ile; out.data[P + 1] = g / ile; out.data[P + 2] = b / ile; out.data[P + 3] = 255 * ile / (N * N);
  }
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').putImageData(out, 0, 0); cv.klasy = klasy; return cv;
}
