import { profilPlanetyZNazwy } from './profile_planet.js';
const normalizuj = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
export function profilPlanety(nazwa) { return profilPlanetyZNazwy(nazwa); }
function hash(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
function losowa(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
// Szum zawija się na południku 180°, więc obrót kuli nie odsłania szwu.
function pole(n, los) {
  const tab = Float32Array.from({ length: n * n }, los);
  return (u, v) => {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y);
    let a = x - i, b = y - j;
    a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
    const ix = ((i % n) + n) % n, iy = ((j % n) + n) % n;
    const nx = (ix + 1) % n, ny = (iy + 1) % n;
    return (tab[iy*n+ix]*(1-a)+tab[iy*n+nx]*a)*(1-b)+(tab[ny*n+ix]*(1-a)+tab[ny*n+nx]*a)*b;
  };
}
const clamp = (x) => Math.max(0, Math.min(1, x));
const lerp = (a, b, t) => a + (b - a) * t;
const cache = new Map(), kule = new Map();
function pobierz(m, k) { const v = m.get(k); if (v) { m.delete(k); m.set(k, v); } return v; }
function zapisz(m, k, v, limit) { while (m.size >= limit) m.delete(m.keys().next().value); m.set(k, v); }

function mapa(nazwa, profil) {
  const klucz = normalizuj(nazwa) + '|' + profil, gotowa = pobierz(cache, klucz);
  if (gotowa) return gotowa;
  const W = 1024, H = W / 2, N = W * H, los = losowa(hash(klucz));
  const n1 = pole(8, los), n2 = pole(16, los), n3 = pole(32, los), n4 = pole(128, los);
  const kolor = new Uint8ClampedArray(N * 3), swiatla = new Uint8Array(N), fazy = new Uint8Array(N);
  const przes = los() * 8, cieplo = .8 + los() * .4;
  const kratery = profil === 'ksiezyc' ? Array.from({ length: 48 }, () =>
    [los(), .05 + los() * .9, .004 + los() ** 3 * .075]) : [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / H, i = y * W + x;
    const a = n1(u + przes, v * .75), b = n2(u, v), c = n3(u, v), d = n4(u, v);
    const teren = a * .53 + b * .27 + c * .14 + d * .06;
    const biegun = Math.abs(v * 2 - 1);
    let r, g, bl, sw = 0, faza = 0;
    if (profil === 'miasto' || (profil === 'przemysl' && teren > .49)) {
      // Dzielnice o różnych kierunkach siatki, arterie i drobna zabudowa.
      const U = u * 210 + (b - .5) * 2.8, V = v * 120 + (c - .5) * 1.8;
      const droga = Math.min(Math.abs(Math.sin(U * Math.PI)), Math.abs(Math.sin(V * Math.PI)));
      const arteria = Math.min(Math.abs(Math.sin(U * Math.PI / 9)), Math.abs(Math.sin(V * Math.PI / 8)));
      const ulica = droga < .16, glowna = arteria < .095;
      const bud = .35 + .35 * d + .3 * c;
      const s = glowna ? .35 : ulica ? .52 : bud;
      r = 76 + 103 * s; g = 82 + 103 * s; bl = 89 + 105 * s;
      sw = glowna ? 255 : ulica && d > .36 ? 90 + d * 125 : d > .82 ? 120 : 0;
      faza = Math.floor(((U * .11 + V * .07) % 1 + 1) % 1 * 255);
    } else if (profil === 'przemysl') {
      r = 76 + 55*d; g = 69 + 48*d; bl = 62 + 43*d;
    } else if (profil === 'bagno') {
      const woda = clamp((.53 - teren) * 9);
      r = lerp(47 + 35*d, 43, woda); g = lerp(77 + 55*d, 65, woda); bl = lerp(29 + 23*d, 53, woda);
    } else if (profil === 'krysztaly') {
      const faseta = Math.abs(Math.sin((u * 170 + v * 91 + b * 3) * Math.PI));
      r = 76 + 92*faseta; g = 101 + 100*c; bl = 133 + 105*faseta;
    } else if (profil === 'pustynia') {
      const wydma = .5 + .5 * Math.sin((u * 170 + v * 40 + b * 4 + c) * Math.PI);
      const t = clamp(teren * .7 + wydma * .18 + d * .12);
      r = lerp(138, 241, t); g = lerp(83, 198, t); bl = lerp(42, 127, t);
    } else if (profil === 'ocean') {
      const chm = clamp((teren + d * .10 - .64) * 7), t = teren;
      r = lerp(12 + 25*t, 198, chm); g = lerp(77 + 65*t, 223, chm); bl = lerp(120 + 75*t, 232, chm);
    } else if (profil === 'magma') {
      const lawa = clamp((.055 - Math.abs(teren - .49)) * 30);
      r = lerp(33 + 30*d, 255, lawa); g = lerp(27 + 22*d, 105 + 115*d, lawa); bl = lerp(28, 28, lawa);
      sw = lawa * 230; faza = d * 255;
    } else if (profil === 'lod') {
      const szczelina = clamp((.032 - Math.abs(teren - .48)) * 24);
      r = lerp(165 + 65*d, 65, szczelina); g = lerp(198 + 49*d, 116, szczelina); bl = lerp(221 + 32*d, 145, szczelina);
    } else if (profil === 'gaz') {
      const pas = .5 + .5 * Math.sin((v * 34 + b * 2 + c * .5) * Math.PI);
      r = lerp(138, 230, pas); g = lerp(96, 182, pas); bl = lerp(70, 127, pas);
    } else if (profil === 'ksiezyc') {
      let relief = .65 + .45 * teren + .13 * (d - .5);
      for (const [cx, cy, prom] of kratery) {
        const du = Math.min(Math.abs(u - cx), 1 - Math.abs(u - cx)), dv = v - cy;
        const q = Math.sqrt(du * du + dv * dv * .25) / prom;
        if (q < 1.4) relief += q < .82 ? -.17 * (1 - q * .5)
          : .22 * Math.exp(-((q - 1) ** 2) * 55);
      }
      r = 171 * relief; g = 165 * relief; bl = 156 * relief;
    } else if (profil === 'skaly') {
      r = 72 + 95*teren + 22*d; g = 58 + 76*teren + 17*d; bl = 49 + 65*teren + 15*d;
    } else {
      const woda = profil === 'ziemia' && teren < .48 && biegun < .92;
      if (woda) { r = 17 + 21*d; g = 55 + 38*d; bl = 97 + 55*d; }
      else { r = 31 + 47*d + 19*c; g = 70 + 70*teren + 20*d; bl = 29 + 32*d; }
      if (biegun > .91 + .045*c) { r = 207; g = 224; bl = 230; }
    }
    kolor[i*3] = r * cieplo; kolor[i*3+1] = g; kolor[i*3+2] = bl / cieplo;
    swiatla[i] = sw; fazy[i] = faza;
  }
  const wynik = { W, H, kolor, swiatla, fazy };
  zapisz(cache, klucz, wynik, 16);
  return wynik;
}

function geometria(n) {
  let g = pobierz(kule, n);
  if (g) return g;
  const pix = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const X = (x + .5) * 2 / n - 1, Y = 1 - (y + .5) * 2 / n, d = X*X + Y*Y;
    if (d >= 1) continue;
    const Z = Math.sqrt(1 - d);
    pix.push(y*n+x, X, Y, Z, Math.atan2(X, Z) / (Math.PI*2) + .5, Math.asin(Y) / Math.PI * -1 + .5);
  }
  g = Float32Array.from(pix); zapisz(kule, n, g, 4); return g;
}
const obrazy = new Map();
// Kierunek światła jest zgodny z kierunkiem słońca na mapie.
export function tarczaPlanety(nazwa, profil, promien, kierunek, czas) {
  const n = Math.min(1024, Math.max(32, 2 ** Math.ceil(Math.log2(promien * 2))));
  const klucz = normalizuj(nazwa) + '|' + profil + '|' + n;
  let o = pobierz(obrazy, klucz);
  if (!o) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = n;
    const ctx = canvas.getContext('2d');
    o = { canvas, ctx, img: ctx.createImageData(n, n), stan: '' };
    zapisz(obrazy, klucz, o, 8);
  }
  const krok = Math.floor(czas / 160), kat = Math.round(kierunek * 32 / (Math.PI*2));
  const stan = krok + '|' + kat;
  if (o.stan === stan) return o.canvas;
  const m = mapa(nazwa, profil), G = geometria(n), p = o.img.data;
  const a = kat * Math.PI*2 / 32, lx = Math.cos(a) * .94, ly = -Math.sin(a) * .94;
  const obrot = czas / 2400000, faza = krok * .12;
  p.fill(0);
  for (let j = 0; j < G.length; j += 6) {
    const idx = G[j]*4, x = G[j+1], y = G[j+2], z = G[j+3];
    const u = ((Math.floor((G[j+4]+obrot)*m.W) % m.W) + m.W) % m.W;
    const v = Math.min(m.H-1, Math.max(0, Math.floor(G[j+5]*m.H))), k = v*m.W+u;
    const ndl = x*lx + y*ly + z*.34;
    const dzien = clamp(ndl * 9 + .4), jasnosc = .10 + .90 * Math.max(0, ndl);
    const ruch = profil === 'miasto' || profil === 'przemysl'
      ? .65 + .35 * Math.pow(Math.max(0, Math.sin(m.fazy[k] / 255 * Math.PI*2 - faza)), 8) : 1;
    const emisja = m.swiatla[k] / 255 * (profil === 'magma' ? .8 : (1-dzien) * ruch);
    p[idx] = m.kolor[k*3] * jasnosc + emisja*255;
    p[idx+1] = m.kolor[k*3+1] * jasnosc + emisja*(profil === 'magma' ? 100 : 177);
    p[idx+2] = m.kolor[k*3+2] * jasnosc + emisja*76;
    p[idx+3] = Math.min(255, Math.max(0, (1-x*x-y*y)*n*100));
  }
  o.ctx.putImageData(o.img, 0, 0); o.stan = stan;
  return o.canvas;
}
