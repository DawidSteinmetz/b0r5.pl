// Ostre powiększenie bohatera. Plansze ubrań mają 96 px wzrostu, a głowy pięć razy więcej szczegółów, więc samo ciało wyostrzamy:
// obraz z głową i bez niej różnią się tylko tam, gdzie głowa zasłania strój, i te piksele zostają nietknięte.
const P = globalThis.POSTACIE, pamiec = new Map();
const plotno = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
// Najmniejsza, największa i średnia wartość w oknie ±r, w jednym kierunku.
function okno(z, w, h, r, pion, co) {
  const wy = new Float32Array(z.length), n = pion ? h : w, m = pion ? w : h, k = pion ? w : 1, l = pion ? 1 : w;
  for (let j = 0; j < m; j++) {
    if (co === 'sr') { let v = 0, ile = 0; for (let q = 0; q < Math.min(n, r); q++) { v += z[j * l + q * k]; ile++; } for (let i = 0; i < n; i++) { if (i + r < n) { v += z[j * l + (i + r) * k]; ile++; } if (i - r > 0) { v -= z[j * l + (i - r - 1) * k]; ile--; } wy[j * l + i * k] = v / ile; } continue; }
    for (let i = 0; i < n; i++) { let v = z[j * l + i * k]; const b = Math.min(n - 1, i + r); for (let q = Math.max(0, i - r); q <= b; q++) { const x = z[j * l + q * k]; if (co === 'min' ? x < v : x > v) v = x; } wy[j * l + i * k] = v; }
  }
  return wy;
}
const obie = (z, w, h, r, co) => okno(okno(z, w, h, r, false, co), w, h, r, true, co);
function wyostrz(ob, skala) {                            // krawędź staje się stroma, ale nie wychodzi poza barwy sąsiadów, więc nie ma poświat
  const { width: w, height: h, data: d } = ob, n = w * h, r = Math.max(1, Math.round(skala * 0.5)), R = Math.max(1, Math.round(skala * 0.62)), wy = new Float32Array(n * 4);
  for (let c = 0; c < 4; c++) {
    const z = new Float32Array(n); for (let i = 0; i < n; i++) z[i] = c === 3 ? d[i * 4 + 3] : d[i * 4 + c] * d[i * 4 + 3] / 255;
    const sr = obie(obie(z, w, h, r, 'sr'), w, h, r, 'sr'), mn = obie(z, w, h, R, 'min'), mx = obie(z, w, h, R, 'max');
    for (let i = 0; i < n; i++) wy[i * 4 + c] = Math.max(mn[i], Math.min(mx[i], z[i] + (z[i] - sr[i]) * 2.2));
    if (c === 3) for (let i = 0; i < n; i++) { const t = Math.max(0, Math.min(1, (wy[i * 4 + 3] / 255 - 0.42) / 0.4)), a = t * t * (3 - 2 * t), s = wy[i * 4 + 3]; for (let k = 0; k < 3; k++) wy[i * 4 + k] = s > 1 ? wy[i * 4 + k] / s * a * 255 : 0; wy[i * 4 + 3] = a * 255; }      // plansze mają miękką obwódkę: odcinamy ją
  }
  for (let c = 0; c < 4; c++) { const z = new Float32Array(n); for (let i = 0; i < n; i++) z[i] = wy[i * 4 + c]; const m = obie(z, w, h, 1, 'sr'); for (let i = 0; i < n; i++) wy[i * 4 + c] = m[i]; }      // bez schodków
  return wy;
}
// Prostokąt, w którym cokolwiek narysowano (szukany na pomniejszeniu).
function sylwetka(c, w, h) {
  const K = 8, [, g] = plotno(Math.ceil(w / K), Math.ceil(h / K)), W = g.canvas.width, Hm = g.canvas.height; g.drawImage(c.canvas, 0, 0, W, Hm); const d = g.getImageData(0, 0, W, Hm).data; let a = W, b = Hm, e = 0, f = 0;
  for (let y = 0; y < Hm; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 2) { a = Math.min(a, x); e = Math.max(e, x); b = Math.min(b, y); f = Math.max(f, y); }
  if (e < a) return [0, 0, 1, 1]; const l = Math.max(0, (a - 1) * K), t = Math.max(0, (b - 1) * K); return [l, t, Math.min(w, (e + 2) * K) - l, Math.min(h, (f + 2) * K) - t];
}
// Zwraca { cv, x, y }: gotowy obrazek i położenie stóp w nim. Każda klatka liczona jest raz. Null: plansza się jeszcze wczytuje.
export function ostra(nazwa, o, wys, klucz) {
  const H = Math.round(wys), kl = `${nazwa}|${klucz}|${H}`, byla = pamiec.get(kl); if (byla) return byla;
  const w = Math.ceil(H * 1.5), h = Math.ceil(H * 1.42), x = w / 2, y = Math.round(H * 1.12), [cv, g] = plotno(w, h), [, g2] = plotno(w, h); g.imageSmoothingQuality = g2.imageSmoothingQuality = 'high';
  if (!P.rysuj(g, x, y, H, nazwa, { ...o, bezCienia: true })) return null; const wynik = { cv, x, y };
  if (!P.spis[nazwa.split('+')[0]].glowa) {
    P.rysuj(g2, x, y, H, nazwa, { ...o, glowa: 'brak', skora: undefined, bezCienia: true });
    const [bx, by, bw, bh] = sylwetka(g2, w, h), pe = g.getImageData(bx, by, bw, bh), ci = g2.getImageData(bx, by, bw, bh), os = wyostrz(ci, H / P.WYS), a = pe.data, b = ci.data;
    for (let i = 0; i < a.length; i += 4) {
      const roz = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) + Math.abs(a[i + 3] - b[i + 3]); if (roz > 10) continue;
      const al = os[i + 3]; if (al < 1) { a[i + 3] = 0; continue; }
      for (let c = 0; c < 3; c++) a[i + c] = os[i + c] * 255 / al; a[i + 3] = al;
    }
    g.putImageData(pe, bx, by);
  }
  if (pamiec.size > 40) pamiec.delete(pamiec.keys().next().value); pamiec.set(kl, wynik); return wynik;
}
