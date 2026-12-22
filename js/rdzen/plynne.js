// PLIK SKŁADANY: nie poprawiać tutaj, tylko w narzedzia/postacie/ i uruchomić narzedzia/postacie/zbuduj_plynne.sh.
// Płynna postać: ciało z części (nogi, tułów, ręce) poruszane szkieletem, w WebGL 2. Ten sam plik działa jako wątek liczący siatki.
const M_bryly = (() => {
// Rysowanie brył 3D na canvasie: promienie liczone na CPU, bez bibliotek i bez WebGL. Używa go manekin.js.
//
// Bryły w układzie postaci [przód, prawo, góra] w px planszy, stopy na 0:
//   k(a, b, ra, rb, kolor) kapsuła, kula(a, r, kolor), p(środek, osie, połowy, zaokrąglenie, kolor) pudełko, e(środek, osie, promienie, kolor).
// Kolor: [r, g, b, połysk]. Ostatni argument (sw) większy od 0: bryła świeci i nie ma cieni.
// Pole w bryły: 1 góra stroju, 2 dół (manekin.js). Wynik ma w klasy numer warstwy każdego piksela; do cięcia ubrań.
let SE = Math.sin(25 * Math.PI / 180);                  // kamera 25° nad horyzontem
let CE = Math.cos(25 * Math.PI / 180);
const SKALA = 1.155;         // SKALA: stojący ma po rzucie 96 px

const add = (a, b, t = 1) => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];
const roz = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const krz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dlug = (a) => Math.hypot(a[0], a[1], a[2]);
const jed = (a) => { const l = dlug(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const prost = (a, n) => jed(add(a, n, -dot(a, n)));   // część a prostopadła do n

const k = (a, b, ra, rb, kol, sw) => ({ t: 'k', a, b, ra, rb, kol, sw });
const kula = (a, r, kol, sw) => k(a, a, r, r, kol, sw);
const p = (c, o, h, r, kol, sw) => ({ t: 'p', c, o, h, r, kol, sw });
const e = (c, o, h, kol, sw) => ({ t: 'e', c, o, h, kol, sw });

const walec = (c, o, h, r, kol, sw) => ({ t: 'w', c, o, h, r, kol, sw });      // oś: o[2], promień h[0], połowa wysokości h[2]
// Meble (narzedzia/wnetrza) biorą 30°, dokładny rzut 2:1 z Desantu; postacie zostają przy 25°.
function kamera(stopnie) { SE = Math.sin(stopnie * Math.PI / 180); CE = Math.cos(stopnie * Math.PI / 180); }

function doWidoku(v, kat, skala) {                       // → [x w prawo, y w dół, z do kamery]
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
function rysujBryly(bryly, kat, w, h, cx, cy, N = 3) {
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

return { CE, SKALA, add, dlug, doWidoku, dot, e, jed, k, kamera, krz, kula, mix, p, prost, roz, rysujBryly, walec };
})();
const M_szkielet = (() => {
// Punkty sterujące szkieletem w układzie [przód, prawo, góra].
// Kształt kończyn i łokcie/kolana wylicza kinematyka odwrotna w plynne.js.
const NEUTRALNE = [
  { id: 'neutral_luz', nazwa: 'Swobodnie' },
  { id: 'neutral_lewa', nazwa: 'Ciężar na lewej' },
  { id: 'neutral_prawa', nazwa: 'Ciężar na prawej' },
  { id: 'neutral_biodra', nazwa: 'Dłonie na biodrach' },
  { id: 'neutral_skrzyzowane', nazwa: 'Ręce skrzyżowane' },
  { id: 'neutral_tyl', nazwa: 'Ręce za plecami' },
  { id: 'neutral_przod', nazwa: 'Dłonie przed sobą' },
  { id: 'neutral_obserwuje', nazwa: 'Rozgląda się' },
];

const gladko = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

// Każda poza ma stałe punkty podparcia. Faza porusza jedynie tułowiem i głową.
function neutralna(n, f) {
  if (!NEUTRALNE.some((p) => p.id === n)) return null;
  const o = Math.sin(f), w = Math.sin(f * 0.43);
  const z = {
    mied: [0, 0, 46.7 + 0.22 * o], kreg: [0.035, 0, 1], bark: [0, 1, 0], bio: [0, 1, 0], gl: [1, 0, -0.04],
    st: [[2, -7, 4], [-1, 7, 4]], palce: [[1, -0.25, -0.08], [1, 0.25, -0.08]],
    kol: [[1, -0.15, 0.1], [1, 0.15, 0.1]],
    dlon: [[3, -14.5, 45.5 + 0.3 * o], [2, 14.5, 45.5 + 0.3 * o]],
    lok: [[-1, -0.5, -0.2], [-1, 0.5, -0.2]],
  };
  switch (n) {
    case 'neutral_lewa':
    case 'neutral_prawa': {
      const s = n === 'neutral_lewa' ? -1 : 1;
      z.mied[1] = 2 * s; z.kreg[1] = -0.045 * s; z.bio = [0.04 * s, 1, 0.035 * s];
      z.bark = [-0.06 * s, 1, -0.04 * s]; z.gl = [1, -0.12 * s, -0.04]; break;
    }
    case 'neutral_biodra':
      z.dlon = [[3, -9, 54 + 0.2 * o], [3, 9, 54 + 0.2 * o]];
      z.lok = [[-0.65, -1, 0], [-0.65, 1, 0]]; break;
    case 'neutral_skrzyzowane':
      z.dlon = [[8, 6, 66 + 0.2 * o], [10, -5, 62 + 0.2 * o]];
      z.lok = [[0.1, -1, -0.7], [0.1, 1, -0.7]]; z.kreg = [0.025, 0, 1]; break;
    case 'neutral_tyl':
      z.dlon = [[-7, 2, 49 + 0.2 * o], [-8, -1, 51 + 0.2 * o]];
      z.lok = [[-0.5, -1, 0], [-0.5, 1, 0]]; z.bark = [-0.035, 1, 0]; break;
    case 'neutral_przod':
      z.dlon = [[8, -1, 53 + 0.2 * o], [9, 1, 54 + 0.2 * o]];
      z.lok = [[-0.5, -1, -0.5], [-0.5, 1, -0.5]]; break;
    case 'neutral_obserwuje':
      z.gl = [1, 0.7 * w, -0.04 + 0.04 * o]; z.bark = [-0.09 * w, 1, 0]; break;
  }
  return z;
}

// Chód w miejscu. W fazie podporu stopa przesuwa się ze stałą prędkością.
// Podczas przenoszenia krzywa Hermite'a zachowuje prędkość na obu końcach.
function chodSzkielet(f) {
  const st = [], palce = [], L = 13, podpora = 0.62, tau = 2 * Math.PI;
  for (let i = 0; i < 2; i++) {
    const x = ((f / tau + i * 0.5) % 1 + 1) % 1, s = i ? 1 : -1;
    let przod, wysokosc, kat;
    if (x < podpora) {
      const q = x / podpora, pieta = 1 - gladko(q / 0.18), palce = gladko((q - 0.65) / 0.35);
      przod = L * (1 - 2 * q); kat = 0.27 * pieta - 0.78 * palce;
      wysokosc = 4 + 0.7 * pieta + 4.5 * palce;
    } else {
      const q = (x - podpora) / (1 - podpora), h = gladko(q), v = -2 * L * (1 - podpora) / podpora;
      przod = -L + 2 * L * h + v * (q * q * q - 2 * q * q + q + q * q * q - q * q);
      kat = -0.78 + 1.05 * h;
      wysokosc = 8.5 + (4.7 - 8.5) * h + 8.5 * Math.sin(Math.PI * q) ** 2;
    }
    st.push([przod, s * 6.5, wysokosc]);
    palce.push([Math.cos(kat), s * 0.16, Math.sin(kat)]);
  }
  const w = Math.cos(f), u = 46.1 - 0.8 * Math.cos(2 * f);
  return {
    mied: [0, -0.9 * Math.sin(f), u], kreg: [0.07, 0, 1], bark: [0.14 * w, 1, 0], bio: [-0.08 * w, 1, 0],
    st, palce, kol: [[1, -0.1, 0.1], [1, 0.1, 0.1]], gl: [1, 0, -0.06],
    dlon: [[2 - 11 * w, -13.5, 45 + 2 * Math.abs(w)], [2 + 11 * w, 13.5, 45 + 2 * Math.abs(w)]],
  };
}

return { NEUTRALNE, chodSzkielet, neutralna };
})();
const M_pozy = (() => {
// Pozy manekina: co robi szkielet w każdej pozie z POSTACIE.POZY (js/rdzen/postacie.js).
//
// Poza podaje miednicę, kierunek kręgosłupa, stopy (kostki) i dłonie w układzie [przód, prawo, góra] w px planszy; kolana
// i łokcie wylicza kinematyka odwrotna (manekin.js). Nowa poza to kilka punktów tutaj i wiersz w POSTACIE.POZY.
const { add, jed, mix } = M_bryly;
const { neutralna, chodSzkielet } = M_szkielet;

// Pary [lewa, prawa]. palce: kierunek stóp, kol i lok: w którą stronę zginają się kolana i łokcie, gl: kierunek twarzy.
const PODST = {
  mied: [0, 0, 47], kreg: [0.04, 0, 1], bark: [0, 1, 0], bio: [0, 1, 0], gl: [1, 0, -0.04],
  st: [[0, -6, 4], [1, 6, 4]], palce: [[1, -0.2, -0.08], [1, 0.2, -0.08]], kol: [[1, -0.15, 0.1], [1, 0.15, 0.1]],
  dlon: [[3, -14.5, 45], [3, 14.5, 45]], lok: [[-1, -0.5, -0.2], [-1, 0.5, -0.2]],
  prz: [0, 0],                                             // głowa przechylona [w prawo, w przód], np. policzkiem do kolby
};
const ust = (z) => ({ ...PODST, ...z });
// Broń w obu dłoniach: chwyt q, kierunek lufy d. Prawa dłoń na chwycie, lewa pod lufą.
const zBronia = (z, q, d) => {
  const w = jed(d);
  return ust({ ...z, bron: { p: q, d: w }, dlon: [add(add(q, w, 10), [0, -1, -1.2]), q], lok: z.lok || [[-0.2, -0.7, -1], [-0.6, 0.7, -0.8]] });
};
const GOTOWA = [[8, 6, 57], [0.78, -0.62, 0.16]];        // broń przed piersią, lufą w górę i w lewo

// Strzelec praworęczny: lewy bark i lewa noga z przodu. od (0–1): odrzut. Miejsca liczone od środka barków, więc ta sama
// postawa działa stojąc, klęcząc i leżąc.
//   karabin:  kolba w prawym barku, lewa ręka wygodnie wyciągnięta pod lufą, policzek przy kolbie, oko za celownikiem
//   pistolet: obie ręce wyciągnięte, muszka na wysokości oka, głowa lekko pochylona
//   z biodra: broń przy pasie, głowa prosto: szybko, ale mniej celnie
const barki = (z) => add(z.mied, jed(z.kreg), 26);
const zBlyskiem = (z, od) => (od > 0.8 ? { ...z, blysk: 1 } : z);
function celuje(z, od, pistolet, lezy) {
  const c = barki(z), d = jed([1, 0, 0.07 * od]);
  if (pistolet) {
    const q = add(c, [26 - od * 2.2, 1.2, (lezy ? 3.5 : 9.6) + od * 1.6]);
    return zBlyskiem(ust({ bark: [0, 1, 0], prz: [0.05, lezy ? -0.1 : 0.2], gl: [1, 0, lezy ? -0.04 : -0.1], lok: [[-0.1, -0.7, -1], [-0.1, 0.8, -1]], ...z, bron: { p: q, d, typ: 'pistolet' }, dlon: [add(q, [-0.6, -2.4, -1.6]), q] }), od);
  }
  const q = add(c, [(lezy ? 12 : 10.5) - od * 1.7, 5.2, (lezy ? 3 : 3.4) + od * 0.7]);
  return zBlyskiem(ust({ bark: [-0.42, 1, 0], prz: [0.5, lezy ? 0 : 0.3], gl: [1, -0.04, lezy ? -0.02 : -0.12], lok: [[-0.1, -0.35, -1], [-0.4, 0.9, -0.75]], ...z, bron: { p: q, d }, dlon: [add(add(q, d, 14.5), [0, -0.6, -0.4]), q] }), od);
}
function zBiodra(z, od, pistolet) {
  const c = barki(z);
  if (pistolet) { const q = add(c, [13 - od * 1.8, 11.5, -17 + od * 1.4]); return zBlyskiem(ust({ bark: [0.12, 1, 0], gl: [1, 0, -0.05], lok: [[-0.5, -1, -0.2], [-1, 0.35, -0.1]], ...z, bron: { p: q, d: jed([1, -0.1, 0.05 + 0.1 * od]), typ: 'pistolet' }, dlon: [add(c, [5, -17, -21]), q] }), od); }
  const q = add(c, [3.5 - od * 2, 10, -17 + od * 0.8]), d = jed([1, -0.16, 0.05 + 0.06 * od]);
  return zBlyskiem(ust({ bark: [-0.3, 1, 0], gl: [1, 0, -0.06], lok: [[-0.1, -0.8, -0.8], [-1, 0.3, 0.1]], ...z, bron: { p: q, d }, dlon: [add(add(q, d, 13), [0, -0.6, 0.8]), q] }), od);
}
const STRZELA = { mied: [-1, 0, 44.8], kreg: [0.2, 0, 1], bio: [-0.3, 1, 0], st: [[11, -7, 4], [-11, 8, 4]], palce: [[1, -0.05, -0.08], [0.8, 0.6, -0.08]], kol: [[1, -0.1, 0.1], [1, 0.35, 0.1]] };
const STRZELA_P = { mied: [0, 0, 45], kreg: [0.16, 0, 1], st: [[6, -8.5, 4], [-5, 8.5, 4]] };
const BIODRO_ = { mied: [-1, 0, 43.4], kreg: [0.12, 0, 1], bio: [-0.2, 1, 0], st: [[10, -8.5, 4], [-10, 9, 4]], palce: [[1, -0.05, -0.08], [0.8, 0.6, -0.08]], kol: [[1, -0.2, 0.1], [1, 0.4, 0.1]] };
// Cięcie nożem: t 0–1, zamach znad prawego barku w lewo na skos, z wykrokiem.
function tnie(t) {
  const K = [[0, [4, 16, 72], [-0.2, 0.4, 1], -0.35, 0], [0.3, [-2, 19, 82], [-0.6, 0.3, 0.7], -0.55, -1], [0.52, [25, 4, 68], [0.9, -0.5, -0.1], 0.35, 5], [0.7, [17, -9, 52], [0.4, -0.9, -0.3], 0.55, 5], [1, [8, 13, 56], [0.8, 0.2, 0.5], 0, 1]];
  let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], u = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))), s = u * u * (3 - 2 * u), m = (x, y) => x + (y - x) * s, q = mix(a[1], b[1], s);
  return ust({ mied: [m(a[4], b[4]), 0, 44], kreg: [0.18, 0, 1], bark: [m(a[3], b[3]), 1, 0], gl: [1, 0, -0.1], st: [[12, -7, 4], [-10, 8, 4]], palce: [[1, -0.05, -0.08], [0.85, 0.5, -0.08]], dlon: [[12, -12, 62], q], lok: [[-0.4, -1, -0.5], [-0.5, 1, -0.4]], bron: { p: q, d: jed(mix(a[2], b[2], s)), typ: 'noz' } });
}

// Krok: f to faza 0–2π. Stopa od pięty do palców, potem przeniesienie; ręce na przemian z nogami.
function krok(f, uzbr) {
  const { dlon: rece, ...z } = chodSzkielet(f), w = Math.cos(f), u = z.mied[2];
  if (uzbr === 'pistolet' || uzbr === 'noz') {            // lekka broń w opuszczonej prawej dłoni, idzie razem z ręką
    const q = add(mix(rece[1], [7, 14, 47], 0.55), [0, 0.5, 1]); return ust({ ...z, dlon: [rece[0], q], bron: { p: q, d: uzbr === 'noz' ? [0.85, 0, 0.5] : jed([0.75, -0.08, -0.62]), typ: uzbr } });
  }
  if (uzbr) return zBronia({ ...z, bark: [-0.12 + 0.06 * w, 1, 0] }, [GOTOWA[0][0] + w * 0.8, GOTOWA[0][1], u + 10.5 + 0.5 * Math.cos(2 * f)], GOTOWA[1]);
  return ust({ ...z, dlon: rece });
}
// Bieg: stopa ląduje pod ciałem, pięta wraca wysoko z tyłu, łokcie zgięte, tułów pochylony. f: faza 0–2π.
const BIEG = [[0, 14, 5, 0.1], [0.16, 2, 4, -0.08], [0.33, -17, 9, -0.95], [0.5, -25, 23, -1.5], [0.68, -5, 21, -0.9], [0.85, 15, 13, -0.1]];
function bieg(f, uzbr) {
  const st = [], palce = [], wez = (x) => { const n = BIEG.length; let i = n - 1; while (i > 0 && x < BIEG[i][0]) i--; const p = (k) => { const q = (i + k + n) % n, o = Math.floor((i + k) / n); return [BIEG[q][0] + o, ...BIEG[q].slice(1)]; }, [a, b, c, d] = [p(-1), p(0), p(1), p(2)], t = (x - b[0]) / (c[0] - b[0]), u = t * t, v = u * t; return [1, 2, 3].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * v)); };
  for (let i = 0; i < 2; i++) { const [x, y, p] = wez(((f / (2 * Math.PI) + i * 0.5) % 1 + 1) % 1); st.push([x, i ? 3 : -3, Math.max(4, y)]); palce.push([Math.cos(p), i ? 0.06 : -0.06, Math.sin(p)]); }
  const w = Math.cos(f - 0.3), u = 46 - 2 * Math.cos(2 * f - 2);
  const z = { mied: [0, 0, u], kreg: [0.27, 0, 1], bark: [0.24 * w, 1, 0], bio: [-0.16 * w, 1, 0], st, palce, kol: [[1, -0.08, 0.2], [1, 0.08, 0.2]], gl: [1, 0, 0.02], lok: [[-1, -0.45, -0.35], [-1, 0.45, -0.35]] };
  const rece = [-w, w].map((q, i) => [7 + 11 * q, (i ? 1 : -1) * (13 - 4 * Math.max(0, q)), u + 11 + 8 * q + 2 * q * q]);
  if (uzbr === 'pistolet' || uzbr === 'noz') return ust({ ...z, dlon: rece, bron: { p: rece[1], d: jed(uzbr === 'noz' ? [0.7, 0, 0.7] : [0.8, -0.15, 0.4 + 0.3 * w]), typ: uzbr } });
  if (uzbr) return zBronia({ ...z, bark: [-0.1 + 0.12 * w, 1, 0] }, [13 + w * 1.2, 5 + w, u + 11.5 + Math.cos(2 * f)], [0.7, -0.66, 0.3]);
  return ust({ ...z, dlon: rece });
}
const SIAD = {
  mied: [-1, 0, 29], kreg: [0.06, 0, 1], st: [[20, -8, 4], [21, 8, 4]], kol: [[1, -0.2, 1], [1, 0.2, 1]],
  dlon: [[17, -7, 34.5], [17, 8, 34.5]], lok: [[-0.7, -0.8, -0.5], [-0.7, 0.8, -0.5]], stolek: true,
};
const KLEK = { mied: [-3, 0, 25], kreg: [0.14, 0, 1], st: [[15, -7, 4], [-20, 7, 5]], palce: [[1, -0.1, -0.05], [0.35, 0.1, -1]], kol: [[1, -0.2, 0.8], [1, 0.1, -0.7]] };
const LEZY = {
  mied: [-8, 0, 7], kreg: [0.95, 0, 0.3], st: [[-41, -16, 3.5], [-40, 17, 3.5]], palce: [[-0.5, -0.8, -0.3], [-0.5, 0.8, -0.3]],
  kol: [[0, -1, -0.3], [0, 1, -0.3]], gl: [1, 0, 0.05], lok: [[0.2, -0.5, -1], [0, 0.6, -1]],
};

// Śmierć: kilka ustawień, klatki pośrednie z mieszania.
function mieszaj(a, b, t) {
  const w = {};
  for (const n of Object.keys(PODST)) w[n] = Array.isArray(a[n][0]) ? a[n].map((v, i) => mix(v, b[n][i], t)) : mix(a[n], b[n], t);
  return w;
}
const klatki = (kl, i, n) => { const x = i / (n - 1) * (kl.length - 1), q = Math.min(kl.length - 2, Math.floor(x)); return mieszaj(kl[q], kl[q + 1], x - q); };
const ROZ = [[-0.3, -1, -0.5], [-0.3, 1, -0.5]];         // łokcie na boki
const GINIE = [
  ust({ dlon: [[6, -9, 60], [7, 8, 58]] }),
  ust({ mied: [-3, 0, 40], kreg: [0.35, 0.1, 1], gl: [1, 0, -0.5], dlon: [[9, -4, 58], [9, 5, 54]], st: [[6, -8, 4], [-8, 8, 4]] }),
  ust({ mied: [-5, 0, 25], kreg: [0.4, 0.1, 1], gl: [1, 0, -0.8], dlon: [[10, -8, 34], [8, 9, 30]], st: [[-20, -7, 5], [-24, 7, 5]], palce: [[0.2, 0, -1], [0.2, 0, -1]], kol: [[1, -0.1, -0.6], [1, 0.1, -0.6]] }),
  ust({ mied: [-6, 0, 18], kreg: [1, 0.15, 0.55], gl: [0.8, 0.2, -0.8], dlon: [[25, -16, 8], [22, 18, 8]], st: [[-36, -9, 4], [-38, 9, 4]], palce: [[-0.6, 0, -0.8], [-0.6, 0, -0.8]], kol: [[0.4, -0.3, -1], [0.4, 0.3, -1]], lok: [[-0.3, -1, 0.5], [-0.3, 1, 0.5]] }),
  ust({ mied: [-8, 0, 7], kreg: [1, 0.06, 0.02], gl: [0.6, 0.9, -0.3], dlon: [[36, -18, 3], [2, 22, 3]], st: [[-50, -11, 4], [-46, 14, 4]], palce: [[-0.8, -0.6, -0.2], [-0.8, 0.6, -0.2]], kol: [[0, -1, -0.2], [0, 1, -0.2]], lok: [[0, -1, 0.2], [0.3, 1, 0.2]] }),
];
const ODRZUT = [
  ust({ dlon: [[10, -8, 60], [9, 8, 60]] }),
  ust({ mied: [-4, 0, 46], kreg: [-0.45, 0, 1], gl: [1, 0, 0.5], dlon: [[4, -24, 78], [0, 26, 82]], lok: ROZ, st: [[10, -7, 5], [6, 8, 6]] }),
  ust({ mied: [-10, 0, 38], kreg: [-1, 0, 0.8], gl: [0.9, 0, 0.9], dlon: [[-2, -28, 72], [-6, 28, 74]], lok: ROZ, st: [[22, -8, 22], [18, 9, 12]], palce: [[0.7, -0.2, 0.8], [0.8, 0.2, 0.6]], kol: [[0.5, 0, 1], [0.5, 0, 1]] }),
  ust({ mied: [-8, 0, 14], kreg: [-1, 0, 0.35], gl: [0.5, 0, 1], dlon: [[-20, -30, 26], [-22, 30, 28]], lok: [[0, -1, 0], [0, 1, 0]], st: [[30, -10, 20], [32, 10, 10]], palce: [[0.4, -0.3, 1], [0.5, 0.3, 1]], kol: [[0, 0, 1], [0, 0, 1]] }),
  ust({ mied: [2, 0, 6], kreg: [-1, 0.05, 0.02], gl: [0.2, 0.5, 1], dlon: [[-20, -33, 3], [-46, 25, 3]], lok: [[0, -1, 0], [0.4, 1, 0]], st: [[43, -12, 4], [38, 13, 4]], palce: [[0.3, -0.8, 0.7], [0.3, 0.8, 0.7]], kol: [[0, -0.3, 1], [0, 0.5, 1]] }),
];
const BOKI = [[-1, -0.5, -0.2], [-0.2, 0.7, -1]];
const ROZKROK = [[2, -9, 4], [0, 9, 4]];

// Poza z POSTACIE.POZY, klatka i z n. uzbr: postać nosi broń także w marszu i na postoju.
function poza(nazwa, i, n, uzbr) {
  if (nazwa.startsWith('neutral_')) { const z = neutralna(nazwa, 2 * Math.PI * i / n); if (z) return ust(z); }
  const s = Math.sin(2 * Math.PI * i / n), od = i % 2, q = i % 4;
  switch (nazwa) {
    case 'chod': return krok(2 * Math.PI * i / n, uzbr);
    case 'bieg': return bieg(2 * Math.PI * i / n, uzbr);
    case 'stoi':
      if (uzbr === 'pistolet' || uzbr === 'noz') { const q = [6, 14.5, 46.5 - od * 0.6]; return ust({ mied: [0, 0, 46.8 - od * 0.5], st: [[3, -7.5, 4], [-2, 7.5, 4]], dlon: [[2, -14.5, 45 - od], q], bron: { p: q, d: uzbr === 'noz' ? [0.85, 0, 0.5] : jed([0.7, -0.1, -0.7]), typ: uzbr } }); }
      return uzbr ? zBronia({ bark: [-0.15, 1, 0], mied: [0, 0, 46.6 - od * 0.6], st: [[4, -8, 4], [-3, 8, 4]], palce: [[1, -0.2, -0.08], [1, 0.4, -0.08]] }, [8.5, 6, 54 - od * 0.6], [0.72, -0.62, -0.32])
        : ust({ mied: [0, 1.3, 46.8 - od * 0.4], bio: [0.05, 1, 0.07], kreg: [0.03, -0.035, 1], bark: [0.04, 1, -0.03], st: [[4.5, -7.8, 4], [-0.5, 5.2, 4]], palce: [[1, -0.42, -0.08], [1, 0.16, -0.08]], dlon: [[5, -14.2, 46 - od * 0.8], [2.5, 14.8, 45 - od * 0.8]], lok: [[-1, -0.7, -0.2], [-1, 0.6, -0.2]] });      // ciężar na prawej nodze
    case 'skok':
      return od ? ust({ mied: [0, 0, 51], st: [[-9, -6, 15], [3, 6, 11]], palce: [[1, 0, -1], [1, 0, -0.9]], dlon: [[8, -19, 86], [8, 19, 86]], lok: [[0, -1, -0.4], [0, 1, -0.4]] })
        : ust({ mied: [-7, 0, 33], kreg: [0.5, 0, 1], st: [[0, -7, 4], [0, 7, 4]], dlon: [[-17, -13, 40], [-17, 13, 40]], lok: [[-1, -0.5, 0.6], [-1, 0.5, 0.6]] });
    case 'rozmawia': return ust({ mied: [0, 0, 46.8], gl: [1, od ? 0.1 : -0.06, od ? -0.1 : 0], dlon: od ? [[17, -12, 62], [16, 13, 66]] : [[4, -14, 45], [18, 9, 60]], lok: [[-0.6, -0.5, -1], [-0.6, 0.6, -1]] });
    case 'wola': return ust({ dlon: [[4, -14, 45], od ? [5, 22, 88] : [7, 11, 92]], lok: [[-1, -0.5, -0.2], [0, 1, -0.3]] });
    case 'ginie': return klatki(GINIE, i, n);
    case 'ginie_odrzut': return klatki(ODRZUT, i, n);
    case 'kuca': return ust({ ...KLEK, kreg: [0.5, 0, 1], gl: [1, od ? 0.2 : 0, -0.6], dlon: [[22 + s * 3, -6, 17 + Math.max(0, s) * 4], [22 - s * 3, 7, 16 + Math.max(0, -s) * 5]], lok: [[-0.6, -1, 0.2], [-0.6, 1, 0.2]] });
    case 'siedzi': return ust({ ...SIAD, kreg: [0.05 + s * 0.02, 0, 1], gl: [1, [0, 0.3, 0, -0.3][q], -0.05] });
    case 'siedzi_stol': return ust({ ...SIAD, kreg: [0.2, 0, 1], gl: [1, 0, -0.35], dlon: [[22, q === 1 ? -9 : -7, q === 1 ? 47 : 44], [q === 3 ? 25 : 22, 7, q === 3 ? 47 : 44]] });
    case 'siedzi_pije': {
      const t = [0, 0.5, 1, 0.5][q];
      return ust({ ...SIAD, kreg: [0.1 - t * 0.12, 0, 1], gl: [1, 0, -0.1 + t * 0.4], dlon: [[17, -8, 35], mix([21, 8, 42], [13, 2.5, 64], t)], lok: [[-0.7, -0.8, -0.5], [-0.2, 1, -0.6]], kubek: t });
    }
    case 'blat': return ust({ kreg: [0.2, 0, 1], gl: [1, 0, -0.4], mied: [-3, 0, 46.8], dlon: [[19 + s * 2, -8 - s * 3, 53], [19 - s * 2, 8 - s * 3, q === 1 ? 57 : 53]], lok: [[-0.6, -0.8, -0.6], [-0.6, 0.8, -0.6]] });
    case 'siega': { const t = [0.3, 0.8, 1, 0.8][q]; return ust({ kreg: [0.08 + 0.1 * t, 0, 1], gl: [1, 0, -0.1], dlon: [[4, -14, 46], mix([13, 10, 60], [27, 6, 73], t)], lok: BOKI, st: [[5, -6, 4], [-5, 7, 4]], mied: [0, 0, 46] }); }
    case 'skrzyzowane': return ust({ mied: [0, 0, 47 - od * 0.5], dlon: [[9, 7, 64 - od * 0.6], [11, -6, 62 - od * 0.6]], lok: [[0.2, -1, -0.6], [0.2, 1, -0.6]], st: ROZKROK });
    case 'biodra': return ust({ mied: [0, 0, 47 - od * 0.5], dlon: [[2, -8.5, 50], [2, 8.5, 50]], lok: [[-0.5, -1, 0.1], [-0.5, 1, 0.1]], st: ROZKROK });
    case 'nasluch': return ust({ gl: [1, [-0.3, -0.45, -0.3, -0.15][q], -0.12], kreg: [0.12, 0, 1], dlon: [[4, -14, 46], [4, 10.5, 87]], lok: [[-1, -0.5, -0.2], [0.5, 1, -0.2]] });
    // i: odrzut 0–1 (klatka 1 to strzał)
    case 'celuje': return celuje(STRZELA, Math.min(1, i), uzbr === 'pistolet');
    case 'celuje_pistolet': return celuje(STRZELA_P, Math.min(1, i), true);
    case 'z_biodra': return zBiodra(BIODRO_, Math.min(1, i), uzbr === 'pistolet');
    case 'z_biodra_pistolet': return zBiodra(BIODRO_, Math.min(1, i), true);
    case 'tnie': return tnie(i);
    case 'celuje_kleczac': return celuje({ ...KLEK, kreg: [0.2, 0, 1] }, Math.min(1, i), uzbr === 'pistolet');
    case 'lezy': return celuje({ ...LEZY, kreg: [0.93, 0, 0.36], lok: [[0.1, -0.6, -1], [-0.1, 0.9, -0.8]] }, Math.min(1, i), uzbr === 'pistolet', true);
    case 'czolga': {                                     // na przemian: jedna ręka wyciągnięta i przeciwne kolano podciągnięte pod bok
      const t = od ? 1 : 0, P = { dl: 42, sk: 15, kr: -17, pr: -43 };
      return ust({ ...LEZY, mied: [-8, t ? -1 : 1, 8], kreg: [0.97, t ? -0.07 : 0.07, 0.2], bark: [t ? 0.3 : -0.3, 1, 0], gl: [1, 0, 0.1],
        dlon: t ? [[P.dl, -13, 4], [P.sk, 15, 4]] : [[P.sk, -15, 4], [P.dl, 13, 4]], lok: [[-0.1, -1, 0.15], [-0.1, 1, 0.15]],
        st: t ? [[P.pr, -11, 3.5], [P.kr - 8, 22, 4]] : [[P.kr - 8, -22, 4], [P.pr, 11, 3.5]], kol: [[0.6, -1, 0], [0.6, 1, 0]], ...(uzbr ? { bron: { p: [(t ? P.sk : P.dl) + 1, t ? 15 : 13, 5], d: jed([1, -0.25, 0.05]) } } : {}) });
    }
    case 'kopie': {
      const t = [0, 0.4, 1, 0.6][q], a = mix([9, 8, 60], [13, 8, 46], t), b = mix([19, -7, 42], [25, -5, 24], t);
      return ust({ mied: [-6, 0, 43 - t * 4], kreg: mix([0.3, 0, 1], [0.8, 0, 1], t), bark: [0.2, 1, 0], gl: [1, 0, -0.6], st: [[11, -8, 4], [-10, 8, 4]], dlon: [b, a], lok: [[-0.5, -1, 0], [-0.8, 0.8, 0.5]], lopata: [a, b] });
    }
    case 'skanuje': return ust({ gl: [1, 0, -0.35], kreg: [0.08, 0, 1], dlon: [[18, -3, 62 + s], q === 2 ? [19, 3, 65] : [16, 10, 56]], lok: [[-0.4, -0.8, -1], [-0.4, 0.8, -1]], skaner: true });
    case 'niesie': {
      const z = krok(2 * Math.PI * i / n, false);
      return { ...z, mied: add(z.mied, [-2, 0, 0]), bark: [0, 1, 0], kreg: [-0.08, 0, 1], dlon: [[16, -11, 52], [16, 11, 52]], lok: [[-0.6, -0.6, -1], [-0.6, 0.6, -1]], skrzynia: true };
    }
    case 'rzuca': return [
      () => ust({ mied: [-2, 0, 45], bark: [0.4, 1, 0], st: [[9, -7, 4], [-10, 7, 4]], dlon: [[16, -10, 62], [6, 10, 60]], granat: true }),
      () => ust({ mied: [-5, 0, 44], kreg: [-0.2, 0, 1], bark: [1, 0.9, 0], st: [[10, -7, 4], [-12, 7, 4]], dlon: [[20, -10, 74], [-20, 12, 84]], lok: [[0, -1, -0.4], [-0.6, 0.5, -0.8]], granat: true }),
      () => ust({ mied: [0, 0, 44], kreg: [0.2, 0, 1], bark: [0.1, 1, 0], st: [[12, -7, 4], [-12, 7, 5]], dlon: [[10, -16, 56], [15, 11, 89]], lok: [[-0.6, -1, 0], [-0.4, 1, 0.2]], granat: true }),
      () => ust({ mied: [4, 0, 43], kreg: [0.45, 0, 1], bark: [-0.6, 1, 0], st: [[13, -7, 4], [-14, 7, 7]], palce: [[1, -0.2, -0.08], [1, 0, -0.9]], dlon: [[-2, -16, 50], [31, 2, 62]], lok: [[-0.8, -1, 0], [0, 1, 0]] }),
    ][q]();
    // ---------- Plansza „Bezczynność” ----------
    case 'ciezar': { const b = [-3, 0, 3, 0][q], u = [46, 47, 46, 47][q]; return ust({ mied: [0, b, u], kreg: [0.03, -b * 0.03, 1], bio: [0, 1, b * 0.05], gl: [1, b * 0.05, -0.04], st: [[b > 0 ? 4 : 0, -7, 4], [b < 0 ? 4 : 0, 7, 4]], dlon: [[3, -14.5 + b * 0.6, 45 + b * 0.3], [3, 14.5 + b * 0.6, 45 - b * 0.3]] }); }
    case 'oglada': { const b = [-0.35, -0.95, 0.35, 0.95][q]; return ust({ gl: [1, b, 0.02], bark: [-b * 0.22, 1, 0], mied: [0, b * 1.2, 46.8], dlon: [[4 + b * 2, -14.5, 45], [4 - b * 2, 14.5, 45]] }); }
    case 'przeciaga': return ust([
      { dlon: [[9, -10, 52], [9, 10, 52]], lok: ROZ },
      { dlon: [[6, -20, 74], [6, 20, 74]], lok: [[-0.4, -1, -0.8], [-0.4, 1, -0.8]], gl: [1, 0, 0.1] },
      { mied: [1, 0, 48], kreg: [-0.06, 0, 1], dlon: [[4, -24, 84], [4, 24, 84]], lok: [[-0.3, -1, -0.3], [-0.3, 1, -0.3]], gl: [1, 0, 0.25] },
      { mied: [3, 0, 48], kreg: [-0.2, 0, 1], dlon: [[-4, -29, 83], [-4, 29, 83]], lok: [[-0.3, -1, -0.3], [-0.3, 1, -0.3]], gl: [1, 0, 0.45] }][q]);
    case 'ziewa': { const t = [0, 0.55, 1, 1][q]; return ust({ kreg: [0.04 - t * 0.1, 0, 1], gl: [1, 0, q === 3 ? 0.38 : t * 0.18], dlon: [[3, -14.5, 45], mix([6, 14, 48], [8.5, 2, q === 3 ? 79 : 77], t)], lok: [[-1, -0.5, -0.2], [-0.1, 1, -0.6]] }); }
    case 'kark': { const t = [0, 0.6, 1, 1][q]; return ust({ kreg: [0.04 + t * 0.04, 0, 1], gl: [1, q === 3 ? -0.3 : 0, -t * 0.4], dlon: [[3, -14.5, 45], t < 1 ? [4, 20, 45 + t * 45] : [-4.5, 5, q === 3 ? 80 : 83]], lok: [[-1, -0.5, -0.2], [0.5, 1, 0.3]] }); }
    case 'nadgarstek': { const t = [0, 0.6, 1, 1][q]; return ust({ gl: [1, -0.12 * t, -0.5 * t], dlon: [mix([4, -14, 46], [15, 2, 62], t), q === 3 ? [15, 3, 65.5] : mix([4, 14, 46], [12, 11, 60], t)], lok: [[0, -1, -0.5], [-0.3, 1, -0.6]] }); }
    case 'zalozone': return ust({ mied: [0, [0, 0, 1.5, 1.5][q], 47 - od * 0.5], gl: [1, [0, 0.12, 0.6, 0.4][q], q === 3 ? -0.2 : 0], dlon: [[9, 7, 64 - od * 0.6], [11, -6, 62 - od * 0.6]], lok: [[0.2, -1, -0.6], [0.2, 1, -0.6]], st: q === 3 ? [[7, -9, 4], [0, 9, 4]] : ROZKROK, palce: q === 3 ? [[1, -0.2, 0.35], PODST.palce[1]] : PODST.palce });
    case 'podparty': { const t = [0, 0.3, 0.7, 1][q]; return ust({ mied: [t * 4, 0, 47 - t * 0.5], kreg: [0.04 - t * 0.3, 0, 1], gl: [1, 0, t * 0.35], dlon: [[2 + t * 2, -8.5, 50], [2 + t * 2, 8.5, 50]], lok: [[-0.5, -1, 0.1], [-0.5, 1, 0.1]], st: ROZKROK }); }
    case 'otrzepuje': return ust({ gl: [1, -0.35, -0.42], dlon: [[[6, -13, 48], [14, -8, 55], [16, -7, 56], [16, -7, 56]][q], [[4, 14, 46], [11, 2, 62], [5, -10, 66], [14, -5, 59]][q]], lok: [[-0.6, -1, -0.5], [0.3, 1, -0.2]] });
    // ---------- Plansza „Praca: barman”: lada przed postacią, blat na wysokości dłoni (52) ----------
    case 'wyciera': { const a = q * Math.PI / 2; return ust({ mied: [-3, 0, 46.5], kreg: [0.28, 0, 1], bark: [-0.1 * Math.sin(a), 1, 0], gl: [1, 0.15 * Math.sin(a), -0.5], dlon: [[17, -11, 52], [21 + 4 * Math.cos(a), 4 + 8 * Math.sin(a), 52]], lok: [[-0.6, -0.8, -0.2], [-0.6, 0.9, -0.2]], szmatka: 'R' }); }
    case 'poleruje': { const gora = q > 1; return ust({ gl: [1, gora ? -0.1 : 0, gora ? 0.12 : -0.4], dlon: gora ? [[16, -4, 74], od ? [15, 3, 79] : [16, 1, 73]] : [[14, -4, 60], od ? [14, 3, 65] : [15, 2, 60]], lok: [[-0.4, -1, -0.8], [-0.4, 1, -0.7]], szklanka: 'L', szmatka: 'R' }); }
    case 'nalewa': { const t = [0, 0.5, 1, 1][q]; return ust({ kreg: [0.12, 0, 1], gl: [1, 0, -0.42], dlon: [[19, -6, 54 + (q === 3 ? 1.5 : 0)], [[15, 12, 56], [16, 10, 65], [17, 6, 71], [17, 6, 73]][q]], lok: [[-0.5, -1, -0.6], [-0.1, 1, 0]], szklanka: 'L', butelka: t * 1.95 }); }
    case 'miesza': { const g = [0, 5, 9, 4][q], x = [0, 3, 1, -2][q]; return ust({ bark: [0.25, 1, 0], gl: [1, 0.25, -0.05], mied: [0, 0, 46.6 - od * 0.5], dlon: [[19 + x, 5, 57 + g], [18 + x, 10, 67 + g]], lok: [[-0.2, -1, -1], [-0.4, 1, -0.6]], shaker: true }); }
    case 'podaje': { const t = [0, 0.45, 0.85, 1][q]; return ust({ mied: [-2 + t * 2, 0, 46.6], kreg: [0.1 + t * 0.25, 0, 1], bark: [-0.35 * t, 1, 0], gl: [1, 0, -0.25 + t * 0.15], dlon: [[14, -11, 52], mix([13, 8, 58], [32, 4, 56], t)], lok: [[-0.6, -0.9, -0.3], [-0.5, 1, -0.6]], szklanka: 'R' }); }
    case 'kran': { const t = [0, 0.4, 0.9, 1][q]; return ust({ mied: [-2, 0, 46.6], kreg: [0.12, 0, 1], gl: [1, 0, -0.38], dlon: [[20, -3, 54 + (q === 3 ? 1 : 0)], mix([19, 9, 80], [23, 8, 68], t)], lok: [[-0.5, -1, -0.5], [-0.3, 1, -0.3]], kufel: 'L' }); }
    case 'oparty': return ust({ mied: [-7, [0, 0, 1.5, 1.5][q], 45.5 - od * 0.4], kreg: [0.36, 0, 1], gl: [1, [0, 0.1, 0.55, 0.45][q], 0], dlon: [[15, -15, 52], [15, 15, 52]], lok: [[-0.7, -0.9, 0.1], [-0.7, 0.9, 0.1]], st: [[-4, -8, 4], [2, 8, 4]] });
    case 'schyla': return ust([
      { kreg: [0.15, 0, 1], gl: [1, 0, -0.45], dlon: [[15, -11, 52], [8, 13, 50]] },
      { mied: [-6, 0, 39], kreg: [0.6, 0, 1], gl: [1, 0, -0.6], dlon: [[16, -11, 50], [17, 9, 34]] },
      { mied: [-9, 0, 31], kreg: [0.85, 0, 1], gl: [1, 0, -0.6], dlon: [[18, -11, 46], [23, 7, 20]], butelka: 0 },
      { mied: [-5, 0, 41], kreg: [0.45, 0, 1], gl: [1, 0, -0.4], dlon: [[16, -11, 51], [19, 8, 46]], butelka: 0 }][q]);
    case 'taca': return ust({ mied: [0, [0, 0.8, 0, -0.8][q], 47 - od * 0.4], gl: [1, [0, 0.3, 0, -0.3][q], -0.06], dlon: [[3, -14.5, 45], [15, 12, 66 + [0, 0.6, 1, 0.6][q]]], lok: [[-1, -0.5, -0.2], [-0.5, 0.8, -1]], taca: true });
    // ---------- Plansza „Praca: mechanik” ----------
    case 'm_klucz': { const a = [-0.5, 0, 0.5, 0.9][q], d = [0.35, -Math.cos(a), Math.sin(-a)]; return ust({ kreg: [0.18, 0, 1], gl: [1, -0.1, -0.2], mied: [-2, 0, 46.4], st: [[6, -7, 4], [-5, 7, 4]], dlon: [[19, -11, 64], [17, 7, 60 + a * 10]], lok: [[-0.4, -1, -0.7], [-0.4, 1, -0.4]], klucz: d }); }
    case 'm_spawa': return ust({ ...KLEK, kreg: [0.42, 0, 1], gl: [1, 0, -0.5], dlon: [[21, -7, 24], [18 + od * 0.8, 6, 29 - od * 0.6]], lok: [[-0.4, -1, 0], [-0.5, 1, -0.2]], palnik: [0.5, 1, 1.45, 0.8][q] });
    case 'm_mlotek': return ust({ ...KLEK, kreg: [0.36, 0, 1], gl: [1, 0, -0.5], dlon: [[21, -7, 20], [[13, 10, 44], [10, 11, 58], [15, 9, 46], [18, 8, 30]][q]], lok: [[-0.4, -1, 0], [-0.8, 0.8, 0.1]], mlotek: [[0.6, -0.3, 0.8], [-0.1, -0.2, 1], [0.8, -0.3, 0.6], [1, -0.4, 0.1]][q] });
    case 'm_latarka': { const t = [0, 0.5, 1, 1][q]; return ust({ ...KLEK, kreg: [0.5 + t * 0.4, 0, 1], gl: [1, q === 3 ? -0.3 : 0, -0.35], dlon: [[17, -11, 22], [15 + t * 5, 9, 40 - t * 10]], lok: [[-0.4, -1, 0], [-0.6, 1, 0]], latarka: [1, q === 3 ? -0.5 : 0, -0.35] }); }
    case 'm_wierci': { const x = [0, 0.8, 0.3, 1.2][q]; return ust({ mied: [-3, 0, 45.5], kreg: [0.24, 0, 1], bark: [0.2, 1, 0], gl: [1, 0, -0.2], st: [[10, -8, 4], [-9, 7, 4]], dlon: [[19 + x, -1, 63], [12 + x, 5, 61 + od * 0.5]], lok: [[-0.3, -1, -0.8], [-0.6, 1, -0.5]], wiertarka: true }); }
    case 'm_schemat': return ust({ gl: [1, q === 3 ? 0.35 : 0, [-0.42, -0.42, 0.05, 0.1][q]], kreg: [0.08, 0, 1], dlon: [[17, -4, 61], od ? [19, 2, 64] : [15, 11, 54]], lok: [[-0.4, -0.8, -1], [-0.4, 0.8, -1]], skaner: true });
    case 'm_szmata': { const a = q * Math.PI / 2; return ust({ gl: [1, 0, -0.4], kreg: [0.1, 0, 1], dlon: [[14 - 1.5 * Math.cos(a), -4 - 2 * Math.sin(a), 55], [15 + 1.5 * Math.cos(a), 3 + 2.5 * Math.sin(a), 57]], lok: [[-0.4, -1, -0.5], [-0.4, 1, -0.5]], szmatka: 'R' }); }
    case 'm_pot': { const t = [0, 0.6, 1, 1][q]; return ust({ kreg: [0.04 - t * 0.06, 0, 1], gl: [1, 0, t * 0.1], dlon: [[2, -8.5, 50], t < 1 ? [10, 16, 45 + t * 38] : [9, q === 3 ? -3 : 6, 88]], lok: [[-0.5, -1, 0.1], [0.2, 1, 0.1]] }); }
    case 'm_skrzynka': return ust([
      { dlon: [[3, -14.5, 45], [4, 15, 44]] },
      { mied: [-6, 0, 36], kreg: [0.55, 0, 1], gl: [1, 0.2, -0.6], dlon: [[12, -10, 36], [12, 14, 26]], skrzynka: [14, 15, 12] },
      { mied: [-8, 0, 27], kreg: [0.75, 0, 1], gl: [1, 0.2, -0.6], dlon: [[14, -10, 28], [14, 15, 12]], skrzynka: [14, 15, 12] },
      { kreg: [0.02, -0.1, 1], mied: [0, -1.5, 47], dlon: [[4, -17, 47], [4, 16, 43]], lok: [[-0.6, -1, -0.2], [-1, 0.4, 0]], skrzynka: [4, 16, 43] }][q]);
    // ---------- Plansza „Praca: ochrona” ----------
    case 'o_lustruje': { const b = [-0.3, -0.9, 0.3, 0.9][q]; return ust({ gl: [1, b, 0.02], bark: [-b * 0.15, 1, 0], st: ROZKROK, dlon: [[3, -15, 46], [2, 11, 49]], lok: [[-1, -0.5, -0.2], [-0.8, 1, 0]] }); }
    case 'o_sluchawka': { const t = [0, 0.6, 1, 1][q]; return ust({ gl: [1, q === 3 ? -0.55 : -0.2 * t, -0.15 * t], st: ROZKROK, dlon: [[3, -14.5, 45], mix([4, 15, 46], [4, 10.5, 86], t)], lok: [[-1, -0.5, -0.2], [0.5, 1, -0.2]] }); }
    case 'o_melduje': { const t = [0, 0.55, 1, 1][q]; return ust({ gl: [1, q === 3 ? -0.35 : -0.1, -0.15 * t], st: ROZKROK, dlon: [mix([3, -14.5, 45], [14, -3, 73], t), [2, 11, 49]], lok: [[0, -1, -0.8], [-0.8, 1, 0]] }); }
    case 'o_stop': { const t = [0, 0.5, 1, 0.92][q]; return ust({ bark: [-0.3 * t, 1, 0], gl: [1, 0, 0], st: [[5 * t, -8, 4], [0, 8, 4]], dlon: [[3, -14.5, 46], mix([4, 15, 47], [31, 8, 73], t)], lok: [[-1, -0.5, -0.2], [-0.3, 1, -0.7]] }); }
    case 'o_legitymuje': return ust({ gl: [1, q === 3 ? -0.15 : 0, [-0.45, -0.4, 0.05, 0.08][q]], st: ROZKROK, dlon: [q > 1 ? [19, -5, 70] : [16, -4, 60 + od], [[14, 9, 55], [16, 2, 62], [5, 14, 48], [5, 14, 48]][q]], lok: [[-0.4, -1, -0.8], [-0.4, 1, -0.6]], karta: 'L' });
    case 'o_skaner': { const u = [76, 62, 48, 34][q]; return ust({ mied: [-3, 0, 46 - q * 1.6], kreg: [0.1 + q * 0.1, 0, 1], gl: [1, 0, -0.1 - q * 0.15], st: [[7, -8, 4], [-4, 8, 4]], dlon: [[8, -14, 50], [23 - q, 7, u]], lok: [[-0.7, -1, -0.2], [-0.4, 1, -0.4]], palka: [0.5, -1, 0.1] }); }
    case 'o_salutuje': { const t = [0, 0.6, 1, 1][q]; return ust({ mied: [0, 0, 47 + t * 0.5], kreg: [0, 0, 1], gl: [1, 0, 0.04], st: [[0, -4, 4], [0, 4, 4]], dlon: [[0, -13.5, 44], t < 1 ? (q ? [10, 18, 70] : [0, 13.5, 44]) : [9, 7.5, q === 3 ? 89 : 88]], lok: [[-1, -0.3, -0.2], [-0.1, 1, -0.2]] }); }
    case 'o_tyl': return ust({ mied: [[0, 1.2, 0, -1.2][q], 0, 47 + [0, 0.8, 0, 0][q]], kreg: [0, 0, 1], gl: [1, [0, 0.25, 0, -0.25][q], 0.02], st: ROZKROK, dlon: [[-9, -2, 49], [-9.5, 3, 51]], lok: [[-0.4, -1, 0], [-0.4, 1, 0]] });
    case 'o_wskazuje': { const t = [0, 0.5, 1, 0.95][q]; return ust({ bark: [0.25 * t, 1, 0], gl: [1, 0.6 * t, 0], st: ROZKROK, dlon: [[2, -8.5, 50], mix([4, 15, 46], [13, 37, q === 3 ? 74 : 71], t)], lok: [[-0.5, -1, 0.1], [0.2, 0.6, -1]] }); }
    // ---------- Plansza „Praca: krupier”: stół przed postacią, blat na wysokości dłoni (50) ----------
    case 'k_tasuje': { const g = [0, 5, 2, 7][q]; return ust({ gl: [1, 0, -0.35], kreg: [0.1, 0, 1], dlon: [[16, -4, 56], [16, 3, 59 + g]], lok: [[-0.4, -1, -0.5], [-0.4, 1, -0.4]], talia: true, karta: 'R' }); }
    case 'k_rozdaje': return ust({ mied: [-2, 0, 46.5], kreg: [0.2, 0, 1], bark: [[0, 0.25, -0.1, -0.35][q], 1, 0], gl: [1, [0, -0.4, 0, 0.4][q], -0.35], dlon: [[14, -7, 56], [[14, 1, 58], [24, -12, 53], [29, 4, 53], [23, 20, 53]][q]], lok: [[-0.5, -1, -0.4], [-0.4, 1, -0.4]], talia: true, ...(q ? { karta: 'R' } : {}) });
    case 'k_wachlarz': { const t = [0.15, 0.5, 1, 1][q]; return ust({ gl: [1, 0, q === 3 ? 0.05 : -0.3 + t * 0.15], kreg: [0.08, 0, 1], dlon: [[16, -5, 57 + t * 8], mix([15, 4, 58], q === 3 ? [8, 14, 52] : [14, 10, 62], t)], lok: [[-0.4, -1, -0.8], [-0.4, 1, -0.6]], wachlarz: t }); }
    case 'k_odkrywa': return ust({ mied: [-3, 0, 46.4], kreg: [0.28, 0, 1], gl: [1, 0, q === 3 ? -0.05 : -0.45], dlon: [[15, -13, 50], [[22, 4, 51], [22, 4, 57], [21, 7, 60], [22, 9, 52]][q]], lok: [[-0.6, -0.9, -0.1], [-0.5, 1, -0.2]], ...(q < 3 ? { karta: 'R' } : {}) });
    case 'k_zgarnia': { const t = [0, 0.4, 0.8, 1][q], b = 19 - t * 13, x = 24 - t * 7; return ust({ mied: [-3, 0, 46], kreg: [0.36 - t * 0.14, 0, 1], gl: [1, 0, -0.45], dlon: [[x, -b, 51], [x, b, 51]], lok: [[-0.4, -1, 0], [-0.4, 1, 0]], zetony: [[[x + 2, -b + 5, 50], 2], [[x + 2, b - 5, 50], 2], ...(t > 0.7 ? [[[x + 4, 0, 50], 4]] : [])] }); }
    case 'k_stos': return ust({ mied: [-2, 0, 46.5], kreg: [0.2, 0, 1], gl: [1, 0.1, -0.45], dlon: [[18, -8, 51], [[19, 14, 52], [20, 6, 64], [21, 3, 61], [19, 9, 57]][q]], lok: [[-0.5, -1, -0.2], [-0.5, 1, -0.2]], zetony: [[[22, 1, 50], [3, 3, 4, 4][q]], ...(q < 2 ? [[[q ? 22 : 21, q ? 5 : 13, q ? 62 : 50], 1]] : [])] });
    case 'k_wygrana': { const t = [0, 0.4, 0.8, 1][q], x = 16 + t * 14; return ust({ mied: [-3 + t * 3, 0, 46.4], kreg: [0.14 + t * 0.34, 0, 1], gl: [1, 0, -0.4 + t * 0.25], dlon: [[x, -6, 52], [x, 6, 52]], lok: [[-0.5, -1, -0.2], [-0.5, 1, -0.2]], zetony: [[[x + 4, -2.5, 50], 4], [[x + 4, 3, 50], 3]] }); }
    case 'k_zaprasza': { const t = [0, 0.4, 0.85, 1][q]; return ust({ kreg: [0.06 + t * 0.06, 0, 1], gl: [1, 0, 0.06], dlon: [mix([8, -11, 54], [17, -25, 60], t), mix([8, 11, 54], [17, 25, 60], t)], lok: [[-0.7, -0.6, -1], [-0.7, 0.6, -1]] }); }
    case 'k_zeton': { const u = [2, 12, 20, 11][q]; return ust({ gl: [1, 0.2, [-0.25, 0, 0.2, 0][q]], dlon: [[2, -8.5, 50], [17, 9, [56, 60, 58, 57][q]]], lok: [[-0.5, -1, 0.1], [-0.5, 0.8, -1]], zetony: [[[18, 9, 57 + u], 1]] }); }
    default: throw new Error(`Manekin nie zna pozy „${nazwa}”: dopisz ją w narzedzia/postacie/pozy.js.`);
  }
}

// Śmigacz: środek maszyny na [0, 0], ziemia na 0. Jeździec w siodle i trzy klatki zsiadania na prawą stronę.
const JEZDZIEC = {
  ...PODST, mied: [-34, 0, 46], kreg: [0.62, 0, 1], gl: [1, 0, -0.02], st: [[-42, -11.5, 25], [-42, 11.5, 25]], palce: [[1, -0.1, 0], [1, 0.1, 0]],
  kol: [[1, -0.55, 0.7], [1, 0.55, 0.7]], dlon: [[-3, -12, 47], [-3, 12, 47]], lok: [[-0.4, -1, -0.5], [-0.4, 1, -0.5]],
};
const ZSIADA = [
  { ...JEZDZIEC, mied: [-30, 0, 54], kreg: [0.35, 0, 1], st: [[-40, -11.5, 25], [-34, 12, 24]] },
  { ...JEZDZIEC, mied: [-26, 8, 60], kreg: [0.3, 0.15, 1], bark: [0.2, 1, 0], st: [[-58, 2, 46], [-30, 13, 24]], dlon: [[-2, -10, 48], [-14, 22, 66]], kol: [[0.2, -0.5, 1], [1, 0.4, 0.3]], palce: [[0.6, 0, -0.6], [1, 0.1, 0]] },
  { ...PODST, mied: [-24, 26, 45], kreg: [0.1, 0, 1], st: [[-32, 21, 4], [-16, 32, 4]], dlon: [[-8, 14, 48], [-22, 41, 47]], gl: [1, 0.2, 0] },
];

return { JEZDZIEC, PODST, ZSIADA, poza, ust };
})();
const M_zestawy = (() => {
// Zestawy ubrań do mieszania: każdy daje górę (<nazwa>_gora) i dół (<nazwa>_dol), a gra łączy dowolną górę z dowolnym dołem.
// Z tych opisów manekin rysuje szablony dla generatora (assets/postacie/szablony/zestawy) i tymczasowe ubrania w grze.
// kroj: kurtka (rozpięta, koszula pod spodem) | koszula | kamizelka (rękawy koszuli) | liberia (zapięta, guziki, poły).
// buty: wysokie | niskie. plec k: węższe barki i talia, szersze biodra. dla: kto to nosi (puste: zwykły gość).
// Kolor: [r, g, b, połysk]. Bez różu i fioletu (tło) i bez jaskrawej zieleni (kula głowy). en: opis do polecenia.
const SKORA = [198, 156, 120, 0.1];
const ZESTAWY = {
  ciemna: { nazwa: 'Ciemna kurtka, jasne spodnie', plec: 'm', kroj: 'kurtka', buty: 'wysokie', kurtka: [44, 50, 64, 0.12], klapa: [34, 39, 51, 0.12], koszula: [132, 138, 146, 0.05], spodnie: [206, 190, 156, 0.05], obuwie: [92, 62, 40, 0.3], pas: [72, 48, 32, 0.25], skora: SKORA,
    en: 'an adult man, short dark navy jacket worn open over a grey shirt, light sand-beige trousers, brown leather belt, tall brown boots' },
  jasna: { nazwa: 'Jasna koszula, ciemne spodnie', plec: 'm', kroj: 'koszula', buty: 'niskie', kurtka: [224, 216, 198, 0.05], klapa: [204, 194, 172, 0.05], koszula: [224, 216, 198, 0.05], spodnie: [50, 54, 62, 0.05], obuwie: [28, 28, 32, 0.45], pas: [112, 74, 44, 0.25], skora: SKORA,
    en: 'an adult man, cream long-sleeved shirt with a small stand-up collar, tan leather belt, dark charcoal trousers, black low shoes' },
  liberia: { nazwa: 'Liberia obsługi, szare spodnie', plec: 'm', dla: 'obsluga', kroj: 'liberia', buty: 'niskie', kurtka: [132, 32, 38, 0.1], klapa: [210, 168, 82, 0.35], koszula: [226, 222, 212, 0.05], spodnie: [128, 132, 140, 0.05], lampas: [210, 168, 82, 0.2], obuwie: [24, 22, 24, 0.6], pas: [40, 34, 34, 0.35], skora: SKORA,
    en: 'a male hotel bellhop, buttoned burgundy red livery jacket with gold trim and two rows of gold buttons, light grey trousers with a thin gold side stripe, polished black shoes' },
  robocza: { nazwa: 'Pomarańczowa kamizelka, niebieskie spodnie', plec: 'm', dla: 'sprzatacz', kroj: 'kamizelka', buty: 'wysokie', kurtka: [222, 116, 34, 0.08], klapa: [232, 224, 180, 0.3], koszula: [150, 154, 158, 0.05], spodnie: [58, 88, 128, 0.05], obuwie: [62, 58, 56, 0.2], pas: [46, 44, 46, 0.2], skora: SKORA,
    en: 'a male cleaner, orange work vest with pale reflective stripes over a grey long-sleeved shirt, blue work trousers, dark belt, heavy dark grey boots' },
  blekitna: { nazwa: 'Błękitna bluzka, jasne spodnie', plec: 'k', kroj: 'koszula', buty: 'wysokie', kurtka: [112, 160, 190, 0.06], klapa: [88, 134, 164, 0.06], koszula: [112, 160, 190, 0.06], spodnie: [212, 206, 194, 0.05], obuwie: [66, 48, 40, 0.35], pas: [96, 66, 44, 0.25], skora: SKORA,
    en: 'an adult woman, light blue long-sleeved blouse with a small collar, brown leather belt, off-white trousers, tall dark brown boots' },
  recepcja: { nazwa: 'Granatowy mundur obsługi, kobieta', plec: 'k', dla: 'obsluga', kroj: 'liberia', buty: 'niskie', kurtka: [38, 58, 98, 0.1], klapa: [206, 210, 216, 0.45], koszula: [236, 234, 228, 0.05], spodnie: [54, 58, 70, 0.05], obuwie: [22, 22, 26, 0.6], pas: [176, 180, 188, 0.4], skora: SKORA,
    en: 'a female hotel receptionist, buttoned navy blue uniform jacket with silver trim and two rows of silver buttons, narrow silver belt, dark grey trousers, polished black shoes' },
};

return { ZESTAWY };
})();
const M_manekin = (() => {
// Manekin 3D: rysuje całe plansze postaci (każda poza z POSTACIE.POZY w każdym kierunku). Z niego są szablony dla grafika
// i generatora obrazów (assets/postacie/szablony) oraz gotowe postacie domyślne (assets/postacie/szturmowiec, cywil).
// Pozy: pozy.js. Rysowanie brył: bryly.js. Stroje: PAL i bryly() poniżej.
const { add, roz, dot, krz, dlug, jed, mix, prost, k, kula, p, e, rysujBryly, doWidoku, CE, SKALA } = M_bryly;
const { poza, JEZDZIEC, ZSIADA } = M_pozy;
const { ZESTAWY } = M_zestawy;

// ---------- Szkielet ----------
const UDO = 22.5, GOLEN = 22, RAMIE = 16, PRZEDR = 15.5, TULOW = 29, BARK = 9.8, BIODRO = 4.6;   // px planszy, jak wzrost 96
function staw(a, b, l1, l2, biegun) {                    // kinematyka odwrotna dwóch kości: [zgięcie, koniec]
  let v = roz(b, a), d = dlug(v); const mx = l1 + l2 - 0.05;
  if (d > mx) { b = add(a, v, mx / d); v = roz(b, a); d = mx; }
  const u = jed(v), x = (d * d + l1 * l1 - l2 * l2) / (2 * d || 1), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  return [add(add(a, u, x), prost(biegun, u), y), b];
}

// ---------- Stroje: szkielet → bryły ----------
const PAL = {
  manekin: { cialo: [176, 180, 186, 0.15], lewa: [120, 128, 140, 0.15], staw: [86, 92, 102, 0.1] },
  cywil: { kurtka: [108, 84, 62, 0.06], klapa: [84, 64, 46, 0.06], koszula: [172, 164, 146, 0.05], spodnie: [62, 66, 76, 0.05], buty: [40, 33, 29, 0.3], pas: [54, 42, 33, 0.2], skora: [198, 156, 120, 0.1] },
  oficer: { kurtka: [84, 92, 62, 0.06], klapa: [74, 81, 54, 0.06], koszula: [74, 81, 54, 0.06], spodnie: [76, 84, 58, 0.05], buty: [24, 24, 26, 0.5], pas: [26, 26, 28, 0.4], skora: [198, 156, 120, 0.1], czapka: [74, 81, 54, 0.06] },
  szturmowiec: { plyta: [232, 236, 240, 0.55], spod: [30, 32, 37, 0.2], ciemne: [16, 17, 20, 0.6], szary: [128, 136, 146, 0.2] },
  // Szare wzory „Podstawowej”: jasna góra, ciemny dół, wyraźny pas. Kobieta ma węższe barki i talię.
  ...Object.fromEntries(['m', 'k'].map((plec) => ['wzor_' + plec, { plec, kroj: 'koszula', kurtka: [196, 200, 206, 0.1], klapa: [170, 175, 182, 0.1], koszula: [196, 200, 206, 0.1], spodnie: [92, 102, 118, 0.08], buty: [40, 42, 48, 0.3], pas: [58, 62, 70, 0.3], skora: [150, 150, 152, 0.1] }])),
  ...Object.fromEntries(Object.entries(ZESTAWY).map(([n, z]) => [n, { ...z, buty: z.obuwie, niskie: z.buty === 'niskie' }])),
};
const CZARNY = [34, 36, 42, 0.5], METAL = [104, 110, 118, 0.5], ZIEL = [0, 255, 0, 0];
const OS = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

// Osie głowy [przód, prawo, góra]: góra z kręgosłupa, odchylona tak, żeby twarz patrzyła w stronę z.gl (leżący zadziera głowę).
function osieGlowy(z, kark = 0.75) { const kr = jed(z.kreg), tw = jed(z.gl), g0 = jed(add(kr, tw, -dot(kr, tw) * kark)), [wp, wf] = z.prz || [0, 0], gU = wp || wf ? jed(add(add(g0, jed(krz(g0, tw)), wp), tw, wf)) : g0, gF = prost(tw, gU); return [gF, krz(gU, gF), gU]; }
// skora: manekin | cywil | oficer | szturmowiec | nazwa z zestawy.js. glowa: 'pelna' (postać z własną głową), 'kula' (zielona kula w miejscu głowy), 'brak'.
function bryly(z, skora, glowa = 'pelna') {
  const B = [], P = PAL[skora], kr = jed(z.kreg);
  const bR = prost(z.bark, kr), pr = jed(krz(bR, kr)), hR = prost(z.bio, kr), hp = jed(krz(hR, kr));     // prawo × góra = przód
  const O = [pr, bR, kr], Oh = [hp, hR, kr], T = (f, r, u) => add(add(add(z.mied, pr, f), bR, r), kr, u);
  const noga = [0, 1].map((i) => { const b = add(z.mied, hR, i ? BIODRO : -BIODRO); return [b, ...staw(b, z.st[i], UDO, GOLEN, z.kol[i])]; });
  const reka = [0, 1].map((i) => { const b = T(0, i ? BARK : -BARK, TULOW - 3); return [b, ...staw(b, z.dlon[i], RAMIE, PRZEDR, z.lok[i])]; });
  const Og = osieGlowy(z), [gF, gR, gU] = Og;
  const szyja = T(0.5, 0, TULOW + 1.5), G = add(add(szyja, gU, 7.6), gF, 1), g3 = (f, r, u) => add(add(add(G, gF, f), gR, r), gU, u);
  const odc = (a, b, x, y) => [mix(a, b, x), mix(a, b, y)];
  if (skora === 'manekin') {
    B.push(e(T(0, 0, TULOW * 0.7), O, [5.6, 9.2, 10.5], P.cialo), e(T(0, 0, 9), O, [4.8, 6.4, 8], P.cialo), e(z.mied, Oh, [5.4, 7.6, 6], P.staw), k(T(0, 0, TULOW - 1), szyja, 3, 2.7, P.staw));
    for (const i of [0, 1]) {
      const kc = i ? P.cialo : P.lewa, [a, b, c] = noga[i], [d, f, h] = reka[i], pal = jed(z.palce[i]);
      B.push(k(...odc(a, b, 0.08, 0.92), 5, 3.9, kc), kula(b, 3.9, P.staw), k(...odc(b, c, 0.1, 0.95), 3.9, 2.8, kc), k(add(c, pal, -2), add(c, pal, 7), 2.6, 2.1, kc));
      B.push(kula(d, 3.7, P.staw), k(...odc(d, f, 0.12, 0.92), 3.2, 2.7, kc), kula(f, 2.9, P.staw), k(...odc(f, h, 0.1, 0.9), 2.8, 2.1, kc), kula(h, 2.6, kc));
    }
    if (glowa === 'pelna') B.push(e(G, Og, [7.2, 6, 8], P.cialo), e(g3(6.6, 0, -0.6), Og, [2, 1.1, 2], P.staw), p(g3(5.8, 0, 2), Og, [1, 4.2, 0.7], 0.4, P.staw));
  } else if (P.kroj) zestaw();
  else if (skora !== 'szturmowiec') {
    B.push(e(T(0, 0, TULOW * 0.68), O, [5.9, 9.4, 11], P.kurtka), p(T(0, 0, 8), O, [4.9, 7.4, 9], 3.5, P.kurtka), p(add(z.mied, kr, -1), Oh, [5, 7.2, 4], 3, P.spodnie));
    B.push(p(T(0, 0, 1.2), O, [5.5, 7.9, 1.3], 0.8, P.pas), p(T(5.2, 0, 1.2), O, [0.8, 1.7, 1.4], 0.4, METAL), p(T(4.6, 0, 18), O, [1.6, 1.7, 9], 1, P.koszula));
    for (const r of [-3.6, 3.6]) B.push(p(T(3.9, r, 20), O, [2, 1.5, 8.4], 1, P.klapa));
    if (P.czapka) B.push(p(T(5.8, -4.2, 22), O, [0.5, 2, 1], 0.3, [170, 60, 48, 0.2]), p(add(z.mied, kr, -2.5), Oh, [5.9, 8, 4.5], 2.6, P.kurtka));   // odznaka, poły munduru
    B.push(k(T(0, 0, TULOW - 2), add(szyja, gU, 1), 4.3, 3.6, P.kurtka), k(szyja, add(szyja, gU, 3), 2.9, 2.8, P.skora));
    for (const i of [0, 1]) {
      const [a, b, c] = noga[i], [d, f, h] = reka[i], pal = jed(z.palce[i]);
      B.push(k(a, b, 5.2, 4.1, P.spodnie), k(...odc(b, c, 0, 0.6), 4.1, 3.6, P.spodnie), k(...odc(b, c, 0.45, 1), 3.9, 3.2, P.buty), k(add(c, pal, -2.2), add(c, pal, 7.2), 3, 2.4, P.buty));
      B.push(k(d, f, 4.1, 3.3, P.kurtka), k(...odc(f, h, 0, 0.82), 3.3, 2.7, P.kurtka), k(...odc(f, h, 0.8, 0.88), 2.9, 2.9, P.koszula), kula(h, 2.6, P.skora), k(h, add(h, roz(h, f), 0.14), 2, 1.5, P.skora));
    }
    if (glowa === 'pelna') {
      const s = P.skora, ciem = [46, 36, 30, 0.1];
      B.push(e(G, Og, [6.4, 5.5, 7.4], s), e(g3(6, 0, -1), Og, [1.6, 0.9, 1.5], s), e(g3(-1.4, 0, 0.4), Og, [5.9, 5.8, 5.6], ciem));
      for (const r of [-2.2, 2.2]) B.push(kula(g3(5.6, r, 0.6), 0.8, ciem));
      if (P.czapka) B.push(p(g3(-0.2, 0, 4.6), Og, [6.8, 6.3, 2.6], 1.8, P.czapka), p(g3(6.6, 0, 2.6), Og, [2.4, 4.4, 0.6], 0.5, P.buty));
      else B.push(e(g3(-0.8, 0, 3), Og, [6.4, 5.9, 5], ciem));
    }
  } else {
    const W = P.plyta, S = P.spod, C = P.ciemne;
    B.push(p(T(0, 0, 13), O, [4.6, 7.2, 13], 3, S), p(T(1, 0, 21.5), O, [5.4, 9, 6.4], 3.4, W), p(T(-4.6, 0, 20), O, [2.6, 7.2, 7], 1.6, W), p(T(-6.6, 0, 14.5), O, [1.6, 4, 1.8], 1.2, P.szary));
    B.push(p(T(0.8, 0, 9.5), O, [4.9, 7, 4.6], 2.4, W), p(T(5.5, 2.6, 10), O, [0.5, 1.6, 1.4], 0.3, P.szary), p(T(0, 0, 2.6), O, [5.7, 8, 2], 1, W), p(T(5.4, 0, 2.6), O, [0.9, 2.2, 1.5], 0.4, P.szary));
    for (const r of [-5, 5]) B.push(p(T(5.2, r, 2.4), O, [1, 1.4, 1.9], 0.4, W));
    B.push(p(add(z.mied, kr, -2.2), Oh, [4.7, 6, 4], 2.4, W), k(T(0, 0, TULOW - 2), add(szyja, gU, 2), 4, 3.8, S), k(T(-6.2, -4, 0.6), T(-6.2, 4, 0.6), 1.8, 1.8, W));
    for (const i of [0, 1]) {
      const [a, b, c] = noga[i], [d, f, h] = reka[i], pal = jed(z.palce[i]), g = jed(roz(c, b)), prz = prost(z.kol[i], g);
      B.push(k(a, b, 4, 3.2, S), k(...odc(a, b, 0.2, 0.8), 5.3, 4.5, W), k(b, c, 3.2, 2.8, S), k(...odc(b, c, 0.2, 0.84), 4.4, 3.7, W), p(add(b, prz, 2.2), [prz, krz(prz, g), g], [2, 3, 3.2], 1.4, W));
      B.push(k(add(c, pal, -2.2), add(c, pal, 7.4), 3, 2.5, W), kula(add(c, [0, 0, 1]), 3.1, W));
      B.push(k(d, f, 3, 2.7, S), e(add(d, bR, i ? 1 : -1), O, [4.6, 4, 4.8], W), k(...odc(d, f, 0.35, 0.82), 3.8, 3.4, W), k(f, h, 2.7, 2.3, S), k(...odc(f, h, 0.18, 0.8), 3.6, 3, W), kula(h, 2.6, S), k(h, add(h, roz(h, f), 0.14), 2, 1.5, S));
    }
    if (glowa === 'pelna') {
      B.push(e(g3(0, 0, 1.4), Og, [7.8, 7.2, 7], W), p(g3(0.4, 0, -3.6), Og, [7.4, 7.2, 3.6], 2.6, W), p(g3(1.2, 0, 3), Og, [7, 7, 0.6], 0.5, C), p(g3(7.4, 0, -1.4), Og, [1.2, 1, 1.8], 0.6, W), p(g3(7.3, 0, -3.9), Og, [1, 2.7, 0.6], 0.4, C), p(g3(7.2, 0, -5.8), Og, [1.2, 1.5, 1], 0.5, P.szary));
      for (const s of [-1, 1]) B.push(p(g3(6.9, s * 3.2, 0.2), Og, [1.3, 2.1, 1.35], 0.6, C), kula(g3(6.8, s * 3.6, -5.6), 1.1, C), p(g3(-0.5, s * 7, -2), Og, [2.2, 0.8, 2.6], 0.5, P.szary));
    }
  }
  // Warstwa każdej bryły: pas i wszystko pod nim to dół, reszta góra. Według niej tnie się ubrania (maski.js).
  const DOL = new Set([P.spodnie, P.buty, P.pas, P.lampas, METAL]); for (const b of B) b.w = DOL.has(b.kol) ? 2 : 1;
  if (glowa === 'kula') B.push(kula(G, 8, ZIEL, 1));
  return B.concat(rekwizyty(z, reka[0][2], reka[1][2]));

  // Zestaw ubrań do mieszania (zestawy.js): te same miejsca styku góry i dołu w każdym kroju.
  function zestaw() {
    const kob = P.plec === 'k', sz = kob ? 0.87 : 1, bd = kob ? 1.06 : 1, rk = kob ? 0.88 : 1, rek = P.kroj === 'kamizelka' ? P.koszula : P.kurtka;
    B.push(e(T(0, 0, TULOW * 0.68), O, [5.9, 9.4 * sz, 11], P.kurtka), p(T(0, 0, 8), O, [4.9, 7.4 * (kob ? 0.88 : 1), 9], 3.5, P.kurtka), p(add(z.mied, kr, -1), Oh, [5, 7.2 * bd, 4], 3, P.spodnie));
    if (kob) B.push(e(T(3.4, 0, 19), O, [4, 6.6, 4], P.kurtka));
    B.push(p(T(0, 0, 1.2), O, [5.5, 7.9 * (kob ? 0.97 : 1), 1.3], 0.8, P.pas), p(T(5.2, 0, 1.2), O, [0.8, 1.7, 1.4], 0.4, METAL));
    const przod = kob ? 1.4 : 0;
    if (P.kroj === 'kurtka') { B.push(p(T(4.6, 0, 15), O, [1.6, 2.2, 12], 1, P.koszula)); for (const r of [-4, 4]) B.push(p(T(3.9, r, 17), O, [2, 1.6, 11.4], 1, P.klapa)); }
    if (P.kroj === 'koszula') B.push(p(T(4.9 + przod, 0, 14.5), O, [1.2, 0.8, 11.5], 0.5, P.klapa), p(T(5.6, kob ? -3.6 : -4.4, 20), O, [0.6 + przod, 1.7, 1.6], 0.4, P.klapa));
    if (P.kroj === 'kamizelka') { for (const u of [8.5, 14]) B.push(p(T(0, 0, u), O, [6.4, 8.6 * sz, 1], 0.6, P.klapa)); B.push(p(T(5.2, 0, 23), O, [1.2, 1.9, 4], 0.8, P.koszula)); }
    if (P.kroj === 'liberia') {
      for (const r of [-2.8, 2.8]) for (const u of [7, 11.5, 16, 20.5]) B.push(kula(T(5.7 + (u > 14 ? przod : 0), r, u), 0.85, P.klapa));
      for (const i of [0, 1]) B.push(p(T(0, (i ? 1 : -1) * 7.4 * sz, 25.4), O, [3.2, 2.6, 0.8], 0.5, P.klapa));
      B.push(p(T(0, 0, 3.4), O, [5.7, 8 * sz, 0.6], 0.4, P.klapa));
    }
    B.push(k(T(0, 0, TULOW - 2), add(szyja, gU, 1), 4.3 * rk, 3.6 * rk, P.kroj === 'liberia' ? P.klapa : P.kroj === 'kamizelka' ? P.koszula : P.kurtka), k(szyja, add(szyja, gU, 3), 2.9 * rk, 2.8 * rk, P.skora));
    for (const i of [0, 1]) {
      const [a, b, c] = noga[i], [d, f, h] = reka[i], pal = jed(z.palce[i]), bok = i ? 1 : -1;
      B.push(k(a, b, 5.2, 4.1, P.spodnie));
      if (P.niskie) B.push(k(...odc(b, c, 0, 0.94), 4.1, 3.5, P.spodnie)); else B.push(k(...odc(b, c, 0, 0.6), 4.1, 3.6, P.spodnie), k(...odc(b, c, 0.45, 1), 3.9, 3.2, P.buty));
      if (P.lampas) B.push(k(add(a, hR, bok * 4.5), add(b, hR, bok * 3.5), 0.9, 0.9, P.lampas), k(add(b, hR, bok * 3.5), add(mix(b, c, 0.9), hR, bok * 2.9), 0.9, 0.9, P.lampas));
      B.push(k(add(c, pal, -2.2), add(c, pal, 7.2), 3, 2.4, P.buty));
      B.push(k(d, f, 4.1 * rk, 3.3 * rk, rek), k(...odc(f, h, 0, 0.82), 3.3 * rk, 2.7 * rk, rek), k(...odc(f, h, 0.78, 0.88), 2.9 * rk, 2.9 * rk, P.kroj === 'kurtka' ? P.koszula : P.klapa), kula(h, 2.6 * rk, P.skora), k(h, add(h, roz(h, f), 0.14), 2, 1.5, P.skora));
    }
    if (glowa === 'pelna') { const s = P.skora; B.push(e(G, Og, [6.4, 5.5, 7.4], s), e(g3(6, 0, -1), Og, [1.6, 0.9, 1.5], s), e(g3(-0.8, 0, 2.4), Og, [6.4, 5.9, 5.4], [46, 36, 30, 0.1])); }
  }
}

// Rekwizyty należą do póz, więc wyglądają tak samo na każdej planszy.
function rekwizyty(z, L, R) {
  const B = [];
  if (z.bron) {
    const { p: q, d } = z.bron, u = prost([0, 0, 1], d), r = krz(u, d), o = [d, r, u], w = (a, b, c) => add(add(add(q, d, a), r, b), u, c);
    if (z.bron.typ === 'pistolet') {
      B.push(p(w(3.2, 0, 2.7), o, [5.2, 1.05, 1.35], 0.4, CZARNY), k(w(7, 0, 3), w(11, 0, 3), 0.8, 0.8, METAL), k(q, w(-1.3, 0, -2.6), 1.35, 1.35, CZARNY), p(w(7.4, 0, 4.4), o, [0.4, 0.3, 0.6], 0.1, METAL), p(w(-1, 0, 4.3), o, [0.5, 0.7, 0.5], 0.1, METAL));
      if (z.blysk) B.push(e(w(14, 0, 3), o, [3.6, 2, 1.9], [255, 92, 48, 0], 1), e(w(13.6, 0, 3), o, [2.2, 2.2, 1.1], [255, 236, 190, 0], 1));
    } else if (z.bron.typ === 'noz') B.push(k(w(-2.4, 0, 0), w(2.2, 0, 0), 1.1, 1.1, CZARNY), p(w(2.6, 0, 0), o, [0.5, 1.5, 1], 0.2, METAL), p(w(7.4, 0, 0.1), o, [4.8, 0.35, 1], 0.2, [198, 208, 218, 0.8]));
    else {
    B.push(p(w(5, 0, 2.6), o, [8, 1.4, 1.9], 0.6, CZARNY), k(w(12, 0, 2.9), w(23, 0, 2.9), 1.15, 1.15, METAL), k(w(1, 0, 6), w(9, 0, 6), 1.2, 1.2, CZARNY));
    B.push(p(w(6.5, -2.6, 2.4), o, [1.6, 2.6, 1], 0.4, METAL), k(q, w(-1.2, 0, -2.6), 1.4, 1.4, CZARNY), k(w(-3, 0, 2.4), w(-9, 0, 1.6), 1, 1.3, CZARNY));
    if (z.blysk) B.push(e(w(26.5, 0, 2.9), o, [4.5, 2.6, 2.4], [255, 92, 48, 0], 1), e(w(26, 0, 2.9), o, [3, 2.8, 1.5], [255, 236, 190, 0], 1));
    }
  }
  if (z.stolek) {
    const [a, b] = z.mied;
    B.push(e([a, b, 21.8], OS, [10.5, 10.5, 2.8], [92, 66, 58, 0.15]), k([a, b, 3], [a, b, 20], 2, 2, METAL), e([a, b, 1.2], OS, [7.5, 7.5, 1.5], METAL)); for (const b of B.slice(-3)) b.w = 2;                                               // stołek: warstwa dołu
  }
  if (z.kubek !== undefined) B.push(k(add(R, [2.5, -1, 0]), add(R, [2.5 - z.kubek * 2.2, -1, 4.5 - z.kubek]), 2, 2.3, [120, 150, 168, 0.5]));
  if (z.skaner) { const o = [[1, 0, 0.5], [0, 1, 0], [-0.5, 0, 1]]; B.push(p(add(L, [2, 4, 2]), o, [1.6, 5, 3.4], 0.8, CZARNY), p(add(L, [0.7, 4, 2.7]), o, [0.8, 3.8, 2.4], 0.3, [96, 220, 190, 0], 1)); }
  if (z.skrzynia) B.push(p([20, 0, 55], OS, [8, 10.5, 7], 1, [98, 104, 92, 0.2]), p([20, 0, 55], OS, [8.4, 10.9, 1], 0.4, CZARNY));
  // Za barem: szkło stoi pionowo nad dłonią, butelka przechyla się o podany kąt (0: pionowo).
  const SZKLO = [150, 196, 214, 0.7], PIWO = [206, 150, 52, 0.4], BURSZTYN = [168, 84, 30, 0.5], SCIERKA = [228, 200, 104, 0.05], STAL = [196, 204, 214, 0.7], MOSIADZ = [222, 168, 62, 0.6], BIEL = [226, 226, 220, 0.05], wD = (s) => (s === 'L' ? L : R);
  if (z.szklanka) { const q = wD(z.szklanka); B.push(k(add(q, [2.2, 0, -1]), add(q, [2.2, 0, 5.5]), 2, 2.6, SZKLO)); }
  if (z.kufel) { const q = wD(z.kufel); B.push(k(add(q, [2.6, 0, -2]), add(q, [2.6, 0, 4.5]), 3, 3, PIWO), k(add(q, [2.6, 0, 4.8]), add(q, [2.6, 0, 6]), 3.1, 3, BIEL)); }
  if (z.szmatka) { const q = wD(z.szmatka); B.push(p(add(q, [1.5, 0, -1.6]), OS, [4.2, 4.4, 1.3], 1, SCIERKA), p(add(q, [2, 2.5, -2.4]), OS, [2, 2, 2], 1, SCIERKA)); }
  if (z.butelka !== undefined) { const a = z.butelka, d = [Math.sin(a) * 0.35, -Math.sin(a), Math.cos(a)], o = add(R, [1.8, 0, 0]); B.push(k(add(o, d, -4), add(o, d, 5), 2.5, 2.4, BURSZTYN), k(add(o, d, 6), add(o, d, 11), 1.2, 1.1, BURSZTYN)); }
  if (z.shaker) { const d = jed(roz(R, L)); B.push(k(add(L, d, -1.5), add(R, d, -1), 3.8, 3.4, MOSIADZ), k(add(R, d, -0.5), add(R, d, 4.5), 2.8, 1.5, MOSIADZ)); }
  if (z.taca) { const q = add(R, [1, 0, 3]); B.push(e(q, OS, [9.5, 9.5, 1.1], STAL)); for (const [a, b] of [[-3, -3], [3.5, 0], [-2.5, 4]]) B.push(k(add(q, [a, b, 1.5]), add(q, [a, b, 7]), 1.7, 2.1, SZKLO)); }
  // Warsztat, straż, stół do gry. Drążek: od dłoni w stronę d, długość w px.
  const CZERW = [186, 48, 36, 0.3], KARTA = [255, 252, 238, 0.35], NIEB = [58, 96, 168, 0.3], SWIATLO = [255, 240, 170, 0], drazek = (q, d, a, b, r, c) => k(add(q, d, a), add(q, d, b), r, r, c);
  if (z.klucz) { const d = jed(z.klucz); B.push(drazek(R, d, -3, 12, 1.5, STAL), p(add(R, d, 14), OS, [3.2, 3.2, 2.6], 0.6, STAL)); }
  if (z.mlotek) { const d = jed(z.mlotek), n = prost([1, 0, -0.3], d); B.push(drazek(R, d, -2, 10, 1, BURSZTYN), k(add(add(R, d, 10.5), n, -3), add(add(R, d, 10.5), n, 4), 2.1, 2.1, STAL)); }
  if (z.palnik !== undefined) { const d = jed([1, 0, -0.55]); B.push(drazek(R, d, -2, 9, 1.3, MOSIADZ)); if (z.palnik) B.push(e(add(R, d, 12), OS, [2.2, 2.2, 2.2].map((v) => v * z.palnik), [255, 252, 225, 0], 1), e(add(R, d, 12.5), OS, [3.6, 3.6, 2.6].map((v) => v * z.palnik), [255, 190, 70, 0], 1)); }
  if (z.latarka) { const d = jed(z.latarka); B.push(drazek(R, d, -2, 6, 1.6, CZARNY), e(add(R, d, 7.5), OS, [1.9, 1.9, 1.9], SWIATLO, 1)); }
  if (z.wiertarka) { const d = [1, 0, 0]; B.push(k(add(R, [-1, -1, 2]), add(R, [8, -1, 2]), 2.8, 2.4, MOSIADZ), k(add(R, [8, -1, 2]), add(R, [15, -1, 2]), 0.9, 0.7, STAL)); }
  if (z.skrzynka) { const q = z.skrzynka; B.push(p(add(q, [0, 0, -6]), OS, [8, 3.6, 4], 0.8, CZERW), k(add(q, [-4, 0, -1]), add(q, [4, 0, -1]), 0.9, 0.9, STAL)); }
  if (z.karta) { const q = wD(z.karta); B.push(p(add(q, [2, 0, 3]), [[1, 0, 0.3], [0, 1, 0], [-0.3, 0, 1]], [0.6, 3.2, 4.3], 0.3, KARTA)); }
  if (z.palka) { const d = jed(z.palka); B.push(drazek(R, d, -3, 3, 1.5, CZARNY), drazek(R, d, 4, 15, 1.8, MOSIADZ)); }
  if (z.talia) B.push(p(add(L, [1.5, 1.5, 2]), OS, [2.8, 3.8, 2.2], 0.3, KARTA));
  if (z.wachlarz) for (let i = -2; i <= 2; i++) { const a = i * 0.32 * z.wachlarz; B.push(p(add(add(L, [2.5 + i * 0.12, 0, 1]), [0, Math.sin(a), Math.cos(a)], 4.5), [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]], [0.4, 2.5, 5], 0.2, i % 2 ? [206, 70, 58, 0.1] : KARTA)); }
  for (const [q, n] of z.zetony || []) for (let i = 0; i < n; i++) B.push(e(add(q, [0, 0, i * 1.9]), OS, [3.4, 3.4, 1.2], [CZERW, KARTA, NIEB][i % 3]));
  if (z.granat) B.push(kula(add(R, [1.5, 0, 2.6]), 2.8, METAL));
  if (z.lopata) {
    const [a, b] = z.lopata, d = jed(roz(b, a)), kon = add(b, d, 13), n = prost([1, 0, 0.4], d);
    B.push(k(add(a, d, -5), kon, 1, 1, METAL), p(add(kon, d, 5), [n, krz(n, d), d], [0.7, 4.4, 5.6], 0.4, [128, 132, 136, 0.5]));
  }
  for (const b of B) b.w ||= 1;
  return B;
}

// ---------- Śmigacz 74-Z ----------
const BRAZ = [112, 92, 72, 0.2], CIEMNY = [58, 54, 52, 0.25], JASNY = [150, 138, 118, 0.25];
const OGIEN = [[255, 226, 140, 0], [255, 150, 44, 0], [206, 66, 22, 0], [70, 62, 58, 0]];
function brylySmigacza() {
  const B = [
    p([-34, 0, 30], OS, [30, 7.5, 7.5], 3, BRAZ), p([-58, 0, 34], OS, [19, 9, 6.5], 3, CIEMNY), p([-38, 0, 39], OS, [20, 5.5, 3], 2.6, CIEMNY),            // kadłub, silnik, siodło
    p([2, 0, 31], OS, [16, 5.6, 6], 3, BRAZ), p([8, 0, 37], [[1, 0, -0.35], [0, 1, 0], [0.35, 0, 1]], [10, 4.6, 2.4], 1.6, JASNY),                       // przód, pulpit
    k([-70, 0, 34], [-80, 0, 34], 5.5, 4.5, METAL), e([-84, 0, 34], OS, [2.2, 3.4, 3.4], [255, 170, 92, 0], 1),                                          // dysza
    p([-64, 0, 43.5], [[1, 0, 0.25], [0, 1, 0], [-0.25, 0, 1]], [10, 0.9, 4], 0.6, BRAZ), k([-14, 0, 20], [22, 0, 20], 2.4, 1.7, CZARNY), k([22, 0, 20], [36, 0, 20], 1.1, 1.1, METAL),   // statecznik, działko
  ];
  for (const s of [-1, 1]) {
    B.push(k([8, s * 4.6, 31], [64, s * 7, 27], 1.9, 1.6, CIEMNY), k([64, s * 7, 27], [112, s * 9.5, 26], 1.6, 1.5, METAL), k([10, s * 3, 27], [58, s * 6, 24], 1.2, 1.2, CZARNY));   // wysięgniki
    B.push(p([118, s * 10, 27], [[1, 0, 0.12], [0, 1, 0], [-0.12, 0, 1]], [11, 0.8, 6.5], 0.6, BRAZ), p([113, s * 13.5, 24], OS, [6, 3.5, 0.7], 0.5, JASNY));                          // łopatki
    B.push(k([4, 0, 39], [0, s * 10.5, 45], 1.2, 1.1, METAL), k([0, s * 10.5, 45], [-4, s * 13, 45], 1.5, 1.5, CZARNY));                                                                // kierownica
    B.push(k([-40, s * 6, 24], [-42, s * 12.5, 22], 1.4, 1.2, METAL), p([-42, s * 12, 21], OS, [4.5, 2.6, 0.8], 0.5, CZARNY), p([-60, s * 9.6, 33], OS, [13, 1, 4], 0.7, JASNY));       // podnóżki, osłony
  }
  return B;
}
const losuj = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
function wybuch(f) {                                     // f 0–2: błysk, kula ognia, dym
  const S = brylySmigacza(), B = [];
  if (f === 0) B.push(...S);
  if (f === 1) for (const [i, b] of S.entries()) {
    if (losuj(i) < 0.5) continue;
    const d = [(losuj(i + 9) - 0.5) * 60, (losuj(i + 19) - 0.5) * 40, losuj(i + 29) * 38];
    B.push(b.t === 'k' ? { ...b, a: add(b.a, d), b: add(b.b, d) } : { ...b, c: add(b.c, d) });
  }
  const ile = [16, 60, 110][f], rr = [18, 46, 58][f], w = (i) => losuj(i + f * 50);
  for (let i = 0; i < ile; i++) {
    const a = w(i) * 7, q = Math.sqrt(w(i + 100)), r = rr * q, pr = [9, 12, 9][f] * (1.15 - q * 0.6), u = 30 + (w(i + 200) - 0.35) * rr * [0.9, 1, 1.5][f];
    const nr = f === 2 ? (losuj(i + 300) < 0.7 ? 3 : 2) : Math.min(3, Math.floor(q * 3 + losuj(i + 300) * 0.9));
    B.push(kula([(f < 2 ? -30 : -10) + Math.cos(a) * r, Math.sin(a) * r * 0.7, Math.max(pr * 0.6, u)], pr, OGIEN[nr], nr < 3 ? 1 : 0));
  }
  return B;
}
// Pole planszy „pojazd”: 0–8 jazda, 9–17 pusty (co 22,5° od „do kamery” w lewo), 18–20 zsiada, 21–23 wybuch. Zwraca [bryły, kąt].
function polePojazdu(nr, skora, glowa) {
  if (nr < 9) return [[...brylySmigacza(), ...bryly(JEZDZIEC, skora, glowa)], Math.PI / 2 + nr * Math.PI / 8];
  if (nr < 18) return [brylySmigacza(), Math.PI / 2 + (nr - 9) * Math.PI / 8];
  return [nr < 21 ? [...brylySmigacza(), ...bryly(ZSIADA[nr - 18], skora, glowa)] : wybuch(nr - 21), Math.PI];
}

// ---------- Głowy ----------
// Rząd to odmiana (skóra, włosy, 0 krótkie 1 siwa broda 2 długie 3 broda); kolumny 0–4 pięć kierunków, 5–9 te same
// z otwartymi ustami, 10 mrugnięcie, 11 ranny.
const TWARZE = [['#c69c78', '#3a2a1e', 0], ['#e0b894', '#8a6a3a', 0], ['#8a5a3c', '#1c1512', 0], ['#d2a988', '#8e8e8e', 1], ['#d8ae8c', '#5a2f1c', 2], ['#a87450', '#16110e', 2], ['#e6c2a2', '#c0a060', 2], ['#b98a68', '#6c6c6c', 3]];
const hex = (t, s) => [1, 3, 5].map((i) => parseInt(t.slice(i, i + 2), 16)).concat(s);
const WYS_GLOWY = 62;                                    // wysokość środka głowy nad „ziemią” pola (px układu postaci)
function brylyGlowy(w, kol, manekin) {
  const [sk, wl, kr] = Array.isArray(w) ? w : TWARZE[w % 8], s = manekin ? PAL.manekin.cialo : hex(sk, 0.1), h = manekin ? PAL.manekin.lewa : hex(wl, 0.12);
  const mowi = kol >= 5 && kol < 10, ciemne = s.map((v, i) => (i < 3 ? v * 0.72 : v)), Q = 4.45;         // Q: ile razy większa niż na postaci
  const g = (f, r, u) => [f * Q, r * Q, WYS_GLOWY + u * Q], H = (...a) => a.map((v) => v * Q);
  const B = [e(g(0, 0, 1), OS, H(7.6, 6.4, 7.2), s), e(g(1.5, 0, -3.4), OS, H(5.6, 4.9, mowi ? 5.4 : 4.8), s), k(g(-1, 0, -6), g(-1.4, 0, -11), 3.1 * Q, 3.4 * Q, s), e(g(7, 0, -0.9), OS, H(1.7, 1.1, 1.7), s)];
  for (const r of [-1, 1]) {
    B.push(e(g(-0.4, r * 6.3, -0.6), OS, H(1.3, 0.8, 1.9), ciemne), k(g(6.6, r * 1.2, 2.5), g(6.2, r * 3.8, 2.5), 0.42 * Q, 0.42 * Q, h));
    if (kol >= 10) B.push(k(g(6.4, r * 1.5, 0.7), g(6, r * 3.5, 0.7), 0.4 * Q, 0.4 * Q, ciemne));
    else B.push(e(g(6.1, r * 2.5, 0.8), OS, H(0.9, 1.35, 0.85), [236, 234, 228, 0.3]), e(g(6.75, r * 2.5, 0.8), OS, H(0.6, 0.7, 0.75), [26, 22, 22, 0.4]));
  }
  B.push(e(g(6.1, 0, mowi ? -4.4 : -3.9), OS, H(1, mowi ? 1.7 : 1.9, mowi ? 1.15 : 0.4), mowi ? [72, 24, 26, 0.1] : ciemne));
  if (manekin) return B;
  B.push(e(g(-1.2, 0, 2.6), OS, H(7.5, 6.9, 6.7), h), p(g(3.4, 0, 5.8), [[1, 0, -0.5], [0, 1, 0], [0.5, 0, 1]], H(3.2, 5, 1.5), 1.4 * Q, h));
  if (kr === 2) { B.push(e(g(-3.4, 0, -2.2), OS, H(5.2, 6.6, 7.6), h)); for (const r of [-1, 1]) B.push(k(g(-1, r * 6.2, 1), g(-1.6, r * 6, -7), 1.7 * Q, 1.4 * Q, h)); }
  if (kr === 1 || kr === 3) B.push(e(g(3.6, 0, -5.6), OS, H(4, 4.4, 3.2), h), p(g(6.6, 0, -2.8), OS, H(0.8, 2.3, 0.5), 0.4 * Q, h));
  if (kol === 11) B.push(e(g(6, 2.4, 3.6), OS, H(1, 0.9, 1.6), [150, 22, 20, 0.2]));
  return B;
}

// Wzór „Głowa”: jedna osoba, 12 × 9 głów, pole w pole jak na „Podstawowej”: głowa z pola n należy do ciała z pola n.
// [plansza, pole, mina]. Otwarte usta ma druga klatka rozmowy, siedzenia przy stole i machania, zamknięte oczy martwy.
const PP = 'podstawowa', MINY = { 61: 'mowi', 63: 'mowi', 73: 'mowi', 75: 'mowi', 88: 'mowi', 94: 'martwy', 95: 'martwy' };
const WZOR = Array.from({ length: 108 }, (_, n) => [PP, n, MINY[n]]);
const KARK = 0.85, SZYJA = [120, 150, 205, 0.05];        // KARK: ile głowa prostuje się względem kręgosłupa; szyja we wzorze niebieska
function ukladyGlow(rodzaj) {                            // wszystkie pola planszy: { pole, kat, s: szkielet }
  const PO = globalThis.POSTACIE, l = [];
  for (const [n, z] of PO.uklad(rodzaj)) for (let q = 0; q < z.kier; q++) for (let i = 0; i < z.n; i++) {
    const kier = z.kier === 5 ? q : z.kier === 3 ? q * 2 : z.raz ? 1 : 0;
    l.push({ n, pole: (z.rz + (z.rzedami ? q : 0)) * 12 + (z.kol || 0) + (z.rzedami ? 0 : q * (z.krok || z.n)) + i, kat: Math.PI / 2 + kier * Math.PI / 4, s: poza(n, ...(z.kl ? [z.kl[i], PO.POZY[n].n] : [i, z.n]), false) });
  }
  return l;
}
const ukladGlowy = (rodzaj, pole) => ukladyGlow(rodzaj).find((u) => u.pole === pole);
// Delikatny ruch głowy między klatkami tej samej pozy [obrót, skłon, przechył] w stopniach, dokładany do ustawienia z ciała: w marszu zamknięty
// cykl (obrót na krok, skinienie na każdą stopę), w pozach dwuklatkowych małe wahnięcie. Postój, celowanie i czołganie zostają bez zmian.
function ruchGlowy(pole) {
  const y = Math.floor(pole / 12), x = pole % 12, f = x * Math.PI / 4;
  if (y < 5) return x < 8 ? [6 * Math.sin(f), 3.5 * Math.cos(2 * f), 2.5 * Math.cos(f)] : [0, 0, 0];
  if (y === 5 || y === 6 || pole === 87 || pole === 88) { const z = (pole === 87 || pole === 88 ? x - 3 : x) % 2 ? 1 : -1; return [4 * z, 2.5 * z, -1.5 * z]; }
  return [0, 0, 0];
}
function obroc([F, R, U], [o, s, p]) {                   // osie głowy po obrocie wokół jej góry, boku i przodu
  const w = (a, b, st) => { const c = Math.cos(st * Math.PI / 180), q = Math.sin(st * Math.PI / 180); return [add(a.map((v) => v * c), b, q), add(b.map((v) => v * c), a, -q)]; };
  [F, R] = w(F, R, o); [U, F] = w(U, F, s); [R, U] = w(R, U, p); return [F, R, U];
}
// Obce gatunki we wzorze „Głowa”: manekin ma od razu pysk, oczy i czułki gatunku, bo z ludzkiego manekina generator gubi pochylenie głowy.
// Nowy gatunek: kolor szyi i funkcja zwracająca bryły w tych samych jednostkach co brylyGlowy (przód, prawo, góra).
const OBCY = {
  rodianin: { szyja: [84, 122, 70, 0.1], bryly(g, H, Q, mowi) {
    const s = [84, 122, 70, 0.12], c = [48, 80, 48, 0.1], j = [142, 152, 96, 0.12], oko = [24, 38, 104, 1];
    const B = [e(g(0, 0, 1), OS, H(7.4, 6.3, 7.2), s), k(g(2.2, 0, -2.4), g(8.2, 0, -4.8), 4.7 * Q, 2.5 * Q, j)];
    B.push(mowi ? e(g(10.2, 0, -5.3), OS, H(1, 1.8, 1.5), [96, 26, 28, 0.1]) : e(g(10.3, 0, -5.4), OS, H(0.8, 2, 0.4), c));
    for (const r of [-1, 1]) B.push(kula(g(4.6, r * 3.5, 0.9), 2.8 * Q, oko), k(g(0.8, r * 2.6, 6.6), g(1.7, r * 3.8, 8.3), 0.8 * Q, 0.7 * Q, s), e(g(2.1, r * 4, 8.8), OS, H(1.1, 1.6, 1.5), c), k(g(-0.6, r * 5.8, -0.6), g(-2.6, r * 8.8, 2), 1.5 * Q, 0.35 * Q, c));
    for (let i = 0; i < 9; i++) { const a = (92 + i * 14) * Math.PI / 180, x = Math.cos(a), y = Math.sin(a); B.push(k(g(x * 7, 0, 1 + y * 6.8), g(x * 9, 0, 1 + y * 8.8), 0.6 * Q, 0.25 * Q, c)); }
    return B;
  } },
  trandoshanin: { szyja: [150, 146, 136, 0.04], bryly(g, H, Q, mowi) {   // szara glina i gładkie przejścia: zielone wałki i koraliki generator przerysowywał dosłownie
    const s = [150, 146, 136, 0.05], c = [128, 124, 114, 0.05], j = [184, 178, 164, 0.05], zr = [30, 26, 22, 0.2], zab = [232, 226, 206, 0.2], d = mowi ? 2 : 0, C = 0.95, S = 0.31;
    const B = [e(g(-1.8, 0, 0.9), OS, H(6.4, 6.5, 5.9), s), k(g(-0.8, 0, 0.9), g(6.4, 0, -0.7), 5.8 * Q, 3 * Q, s), e(g(5.4, 0, -1.3), OS, H(4.7, 4.4, 2.4), s), e(g(3.4, 0, -3.3 - d), OS, H(5.8, 4.3, 2), j), e(g(5, 0, -2.9 - d * 0.5), OS, H(4.9, 4.35, 0.3 + d * 0.8), mowi ? [96, 26, 28, 0.1] : zr)];
    for (const r of [-1, 1]) {
      B.push(e(g(0, r * 3.1, -1.9), OS, H(5.2, 3.2, 3.2), s), kula(g(3.9, r * 3.8, 2.1), 1.6 * Q, [206, 98, 24, 0.8]), e(g(5.35, r * 4.15, 2.1), OS, H(0.5, 0.4, 1), zr), e(g(3, r * 3.5, 3.3), [[1, 0, 0], [0, r * C, S], [0, -r * S, C]], H(2.7, 2.2, 1.05), s));
      B.push(e(g(9.5, r * 1.5, -0.1), OS, H(0.5, 0.45, 0.35), zr), e(g(-3, r * 6.1, 0.4), OS, H(0.8, 0.5, 1.1), zr));
      for (const [f, q] of [[9, 1.6], [7.4, 3.2], [5.2, 4]]) B.push(k(g(f, r * q, -2.5), g(f, r * q, -3.3), 0.32 * Q, 0.1 * Q, zab));
    }
    for (let i = 0; i < 9; i++) { const a = (62 + i * 16) * Math.PI / 180, x = Math.cos(a), y = Math.sin(a); B.push(k(g(x * 6 - 1.8, 0, 0.9 + y * 5.5), g(x * 6.9 - 2.3, 0, 0.9 + y * 6.4), 0.75 * Q, 0.25 * Q, c)); }
    return B;
  } },
  bothanin: { szyja: [150, 146, 136, 0.04], bryly(g, H, Q, mowi) {   // mężczyzna: pysk lwa, spiczaste uszy, grzywa i kozia bródka (ciemniejsza glina = włosy)
    const s = [156, 151, 140, 0.05], c = [104, 100, 92, 0.05], zr = [30, 26, 22, 0.2], d = mowi ? 2 : 0, C = 0.95, S = 0.31;
    const B = [e(g(-0.4, 0, 1), OS, H(7, 6, 6.6), s), k(g(3.4, 0, -1), g(7, 0, -2.2), 3.9 * Q, 2.5 * Q, s), k(g(5, 0, 2.2), g(8.3, 0, -0.9), 1.6 * Q, 1.2 * Q, s), e(g(9.2, 0, -1.4), OS, H(0.8, 1.2, 0.7), zr), e(g(4.6, 0, -4.4 - d), OS, H(4, 3, 1.9), s), e(g(6.2, 0, -3.8 - d * 0.5), OS, H(3.5, 2.7, 0.3 + d * 0.7), mowi ? [96, 26, 28, 0.1] : zr)];
    B.push(k(g(6.2, 0, -5.6 - d), g(5.8, 0, -8.6 - d), 1.3 * Q, 0.4 * Q, c), e(g(-2, 0, 2.2), OS, H(6.7, 6.5, 6.5), c), k(g(-2.4, 0, 1.6), g(-3.4, 0, -4.2), 6.2 * Q, 4.2 * Q, c));
    for (const r of [-1, 1]) {
      B.push(k(g(-1.4, r * 3.2, 0), g(1.6, r * 3, -4.8), 3.3 * Q, 1.5 * Q, c), e(g(5.7, r * 2.7, 1.3), OS, H(1, 1.2, 0.75), [196, 132, 40, 0.8]), e(g(6.55, r * 2.65, 1.3), OS, H(0.35, 0.42, 0.6), zr));
      B.push(e(g(5, r * 2.8, 2.7), [[1, 0, 0], [0, r * C, S], [0, -r * S, C]], H(1.9, 2.3, 0.8), s), k(g(-0.6, r * 5.2, 1.4), g(-2, r * 8.9, 6.6), 2 * Q, 0.3 * Q, s), k(g(0.5, r * 5.8, 2), g(-0.6, r * 8, 5), 1.1 * Q, 0.3 * Q, c));
    }
    return B;
  } },
  bith: { szyja: [156, 151, 140, 0.04], bryly(g, H, Q, mowi) {   // wielka łysa czaszka, ogromne czarne oczy, brak nosa, pulchne fałdy nad małymi ustami
    const s = [156, 151, 140, 0.05], c = [138, 133, 122, 0.05], zr = [30, 26, 22, 0.2], oko = [16, 16, 20, 1], d = mowi ? 1 : 0;
    const B = [e(g(-1.2, 0, 2.2), OS, H(7.3, 6.5, 6.6), s), k(g(0.8, 0, -0.6), g(2.6, 0, -3.8), 5.3 * Q, 3.8 * Q, s), e(g(4.4, 0, -5.6 - d * 0.5), OS, H(2.6, 2.4, 1.4), s), e(g(6.3, 0, -4.9 - d * 0.3), OS, H(1, 1.5, 0.3 + d * 0.8), mowi ? [96, 26, 28, 0.1] : zr)];
    for (const r of [-1, 1]) B.push(e(g(4.5, r * 3, 0.3), [[0.87, r * 0.5, 0], [-r * 0.5, 0.87, 0], [0, 0, 1]], H(2, 2.5, 2.2), oko), e(g(4.8, r * 1.9, -3.3), OS, H(2, 1.9, 1.3), s), e(g(-1.2, r * 6, -1), OS, H(1.2, 0.6, 1.5), c));
    return B;
  } },
  twilek: { szyja: [156, 151, 140, 0.04], bryly(g, H, Q, mowi) {   // kobieta; dwa głowoogony z tyłu czaszki z rzemykami opadają za ramionami (w masce to głowa, nie szyja)
    const s = [160, 155, 144, 0.05], c = [142, 137, 127, 0.05], zr = [44, 36, 30, 0.2], d = mowi ? 0.9 : 0;
    const B = [e(g(-0.3, 0, 1.2), OS, H(6.8, 5.9, 6.4), s), e(g(1.8, 0, -3), OS, H(4.8, 4.4, 4.7 + d * 0.5), s), k(g(6.3, 0, 0.6), g(7, 0, -1.6), 0.5 * Q, 0.85 * Q, s), e(g(6.05, 0, -4.2 - d * 0.4), OS, H(0.8, 1.5 - d * 0.3, 0.45 + d * 0.75), mowi ? [96, 26, 28, 0.1] : [128, 92, 84, 0.1])];
    for (const r of [-1, 1]) {
      B.push(e(g(6, r * 2.4, 0.3), OS, H(0.7, 1.25, 0.65), [226, 222, 212, 0.4]), e(g(6.5, r * 2.35, 0.3), OS, H(0.4, 0.6, 0.6), zr), k(g(6.4, r * 1.3, 1.6), g(5.4, r * 3.9, 2), 0.3 * Q, 0.25 * Q, c), k(g(-0.3, r * 5.2, -0.6), g(-0.9, r * 7.2, 0), 1.2 * Q, 0.6 * Q, s));
      const P = [[-0.6, 2.3, 3.9, 2.8], [-3.5, 3.7, 3.6, 2.6], [-5, 5, 1, 2.25], [-4.9, 5.9, -2.6, 1.85], [-4.1, 6.2, -6.2, 1.4], [-3.2, 5.9, -9.8, 0.6]]; for (let i = 0; i < 5; i++) { const [a, b] = [P[i], P[i + 1]]; B.push(k(g(a[0], r * a[1], a[2]), g(b[0], r * b[1], b[2]), a[3] * Q, b[3] * Q, c)); }
      for (const [i, w] of [[2, 2.35], [3, 1.95], [4, 1.5]]) { const a = P[i]; B.push(e(g(a[0], r * a[1], a[2]), OS, H(w, w, 0.45), zr)); }
    }
    return B;
  } },
};
// Głowa w ustawieniu z pozy: środek czaszki w zerze, szyja od podstawy czaszki do nasady karku między barkami. Zwraca [bryły, kąt].
function glowaZPozy([rodzaj, pole, mina], SK = 1, gatunek = '') {
  const { s, kat } = ukladGlowy(rodzaj, pole), Q = 4.45 * SK, [F, R, U] = obroc(osieGlowy(s, KARK), ruchGlowy(pole)), [f, , u] = osieGlowy(s), kr = jed(s.kreg);
  const ob = (v) => add(add(F.map((q) => q * v[0]), R, v[1]), U, v[2]), pt = (v) => ob([v[0], v[1], v[2] - WYS_GLOWY]).map((q) => q * SK), m = (v) => v.map((q) => q * Q);
  const nas = add(u.map((q) => q * -7.6), f, -1), obcy = OBCY[gatunek], kolSzyi = obcy?.szyja || SZYJA, B = (obcy ? obcy.bryly((f1, r1, u1) => [f1 * 4.45, r1 * 4.45, WYS_GLOWY + u1 * 4.45], (...a) => a.map((v) => v * 4.45), 4.45, mina === 'mowi')
    : brylyGlowy(['#e9dccd', '#2b2d33', 0], mina === 'mowi' ? 5 : mina ? 10 : 0, false).filter((b, i) => i !== 2 && b.t !== 'p'))
    .map((b) => (b.t === 'k' ? { ...b, a: pt(b.a), b: pt(b.b), ra: b.ra * SK, rb: b.rb * SK } : { ...b, c: pt(b.c), o: b.o.map(ob), h: b.h.map((q) => q * SK), r: (b.r || 0) * SK }));
  for (const b of B) b.w = 1;
  const szyja = [k(m(ob([-1.6, 0, -4])), m(nas), 3.1 * Q, 3 * Q, kolSzyi), k(m(nas), m(add(nas, kr, -1.4)), 3 * Q, 3.2 * Q, kolSzyi)]; for (const b of szyja) b.w = 2;
  return [B.concat(szyja), kat];
}
// Która głowa pasuje do którego pola pozostałych plansz: GLOWA_POLA i MOWI do js/rdzen/postacie.js. Na „Podstawowej” numer głowy to numer pola.
const wid = ({ s, kat }) => ({ O: osieGlowy(s, KARK).map((v) => doWidoku(v, kat, 1)), k: doWidoku(jed(s.kreg), kat, 1) }), ac = (x) => Math.acos(Math.max(-1, Math.min(1, x)));
const odl = (a, b) => Math.max(ac((a.O.reduce((q, v, i) => q + dot(v, b.O[i]), 0) - 1) / 2), ac(dot(a.k, b.k)) * 0.6);      // różnica ustawień w radianach
function tabelaGlow() {
  const lustro = ({ O: [F, R, U], k: w }) => ({ O: [[-F[0], F[1], F[2]], [R[0], -R[1], -R[2]], [-U[0], U[1], U[2]]], k: [-w[0], w[1], w[2]] }), W = WZOR.map(([r, p]) => wid(ukladGlowy(r, p)));
  const pola = ['ruch', 'czynnosci', 'walka', ...Object.keys(globalThis.POSTACIE.PLANSZE).filter((p) => p === 'bezczynnosc' || p.startsWith('praca_'))].map((r) => {
    const t = new Array(globalThis.POSTACIE.PLANSZE[r].rz * 12).fill(0);
    for (const u of ukladyGlow(r)) {
      const c = wid(u), ginie = u.n.startsWith('ginie'); let m = 9;
      W.forEach((w, i) => { if (MINY[i] && !(ginie && MINY[i] === 'martwy')) return; for (const z of [1, -1]) { const o = odl(c, z > 0 ? w : lustro(w)); if (o < m - 1e-6) { m = o; t[u.pole] = z * (i + 1); } } });
    }
    return `    ${r}: [${t.join(',')}],`;
  });
  const mowi = {}; W.forEach((w, i) => { if (MINY[i]) return; let m = 0.14; W.forEach((v, j) => { const o = MINY[j] === 'mowi' ? odl(w, v) : 9; if (o < m - 1e-6) { m = o; mowi[i] = j; } }); });      // ta sama głowa do 8° obok
  return pola.join('\n') + '\nMOWI ' + JSON.stringify(mowi);
}
// Maska do import.js (MASKI.glowa): czerwona głowa, niebieska szyja. gatunek: gdy coś wystaje poza ludzką głowę (głowoogony).
function maskaGlowy(gatunek = '') {
  const c = document.createElement('canvas'); c.width = 1536; c.height = 1152; const g = c.getContext('2d');
  WZOR.forEach((v, n) => {
    const b = rysujBryly(...glowaZPozy(v, 1, gatunek), 128, 128, 64, 60, 2), d = g.createImageData(128, 128);
    b.klasy.forEach((q, i) => { if (q) { d.data[i * 4 + (q === 1 ? 0 : 2)] = 255; d.data[i * 4 + 3] = 255; } }); g.putImageData(d, (n % 12) * 128, Math.floor(n / 12) * 128);
  });
  return c.toDataURL();
}
// Ułożenie głowy w każdym polu planszy do POSTACIE.GLOWY_POZ: [pole, azymut, wysokość kamery, przechył] w stopniach, tylko tam,
// gdzie zwykły widok głowy nie pasuje. Kark 0,92: leżący patrzy przed siebie, nie w ziemię. Wynik wkleja się do js/rdzen/postacie.js (funkcja ulozenia w szablony.html).
function ulozenia(rodzaj) {
  const PO = globalThis.POSTACIE, D = 180 / Math.PI, l = [];
  for (const [n, z] of PO.uklad(rodzaj)) for (let q = 0; q < z.kier; q++) for (let i = 0; i < z.n; i++) {
    const kier = z.kier === 5 ? q : z.kier === 3 ? q * 2 : z.raz ? 1 : 0, f = z.kl ? [z.kl[i], PO.POZY[n].n] : [i, z.n];
    const [F, R, U] = osieGlowy(poza(n, ...f, false), 0.92).map((v) => doWidoku(v, Math.PI / 2 + kier * Math.PI / 4, 1));
    const w = [Math.atan2(-R[2], F[2]) * D, Math.asin(U[2]) * D, Math.atan2(U[0], -U[1]) * D].map(Math.round);
    const pole = (z.rz + (z.rzedami ? q : 0)) * 12 + (z.kol || 0) + (z.rzedami ? 0 : q * (z.krok || z.n)) + i;
    const k5 = z.kier === 1 ? 0 : kier, az = Math.abs((w[0] - k5 * 45 + 540) % 360 - 180);
    if (az > 22 || Math.abs(w[1] - 25) > 12 || Math.abs(w[2]) > 8) l.push(pole, ...w);
  }
  return l;
}

// ---------- Plansze ----------
// Śmigacz na środku pola: dziób i rufa równo od brzegów.
const PRZESUN = -21, przesun = (B) => B.map((b) => (b.t === 'k' ? { ...b, a: add(b.a, [PRZESUN, 0, 0]), b: add(b.b, [PRZESUN, 0, 0]) } : { ...b, c: add(b.c, [PRZESUN, 0, 0]) }));
const czekaj = () => new Promise((r) => { const m = new MessageChannel(); m.port1.onmessage = () => { m.port1.close(); r(); }; m.port2.postMessage(0); });   // setTimeout w schowanej karcie czeka po sekundzie
// Zwraca canvas planszy (1536×1024, „Podstawowa” 1536×1152) z przezroczystym tłem. uzbr: broń także w marszu i na postoju; jakosc: próbek na bok piksela.
async function plansza(rodzaj, skora, { glowa = 'pelna', uzbr = skora === 'szturmowiec' || skora === 'oficer', jakosc = 3, postep = () => {} } = {}) {
  const PO = globalThis.POSTACIE, pl = PO.PLANSZE[rodzaj], cv = document.createElement('canvas'), zad = [], K = Math.PI / 4;
  cv.width = 1536; cv.height = pl.rz * pl.pole; cv.klasy = new Uint8Array(1536 * cv.height); const g = cv.getContext('2d');
  if (rodzaj === 'pojazd') for (let nr = 0; nr < 24; nr++) zad.push([nr % 6, Math.floor(nr / 6), () => { const [b, kat] = polePojazdu(nr, skora, glowa); return rysujBryly(przesun(b), kat, 256, 256, PO.POJAZD.srodek, PO.POJAZD.stopy, jakosc); }]);
  else if (rodzaj === 'glowy') for (let w = 0; w < 8; w++) for (let i = 0; i < 12; i++) zad.push([i, w, () => rysujBryly(brylyGlowy(w, i, skora === 'manekin'), Math.PI / 2 + (i < 10 ? i % 5 : 0) * K, 128, 128, 64, 60 + WYS_GLOWY * CE * SKALA, jakosc)]);
  else if (rodzaj === 'glowa') WZOR.forEach((v, n) => zad.push([n % 12, Math.floor(n / 12), () => rysujBryly(...glowaZPozy(v), 128, 128, 64, 60, jakosc)]));
  else for (const [n, z] of PO.uklad(rodzaj)) {
    for (let q = 0; q < z.kier; q++) for (let i = 0; i < z.n; i++) {
      const kier = z.kier === 5 ? q : z.kier === 3 ? q * 2 : z.raz ? 1 : 0;                                              // jeden widok: śmierć skosem, reszta przodem
      const f = z.kl ? [z.kl[i], PO.POZY[n].n] : [i, z.n];
      zad.push([(z.kol || 0) + (z.rzedami ? 0 : q * (z.krok || z.n)) + i, z.rz + (z.rzedami ? q : 0), () => rysujBryly(bryly(poza(n, ...f, uzbr), skora, glowa), Math.PI / 2 + kier * K, 128, 128, PO.SRODEK, PO.STOPY, jakosc)]);
    }
  }
  let t = performance.now();
  for (const [i, [x, y, f]] of zad.entries()) {
    const c = f(); g.drawImage(c, x * pl.pole, y * pl.pole); for (let w = 0; w < c.height; w++) cv.klasy.set(c.klasy.subarray(w * c.width, (w + 1) * c.width), (y * pl.pole + w) * 1536 + x * pl.pole);
    if (performance.now() - t > 60) { postep((i + 1) / zad.length); await czekaj(); t = performance.now(); } }
  return cv;
}
// Tło dla generatora obrazów: jednolita magenta bez półprzezroczystych brzegów, żeby nie barwiła postaci.
function naTle(cv, tlo = [255, 0, 255]) {
  const w = document.createElement('canvas'); w.width = cv.width; w.height = cv.height; const g = w.getContext('2d'); g.drawImage(cv, 0, 0);
  const d = g.getImageData(0, 0, w.width, w.height);
  for (let i = 0; i < d.data.length; i += 4) { if (d.data[i + 3] < 128) [d.data[i], d.data[i + 1], d.data[i + 2]] = tlo; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); return w;
}

// Szablon Full HD: te same pola na obrazie 1920 × 1080, szersze odstępy, tło magenta. Przyjmuje go zHD w import.js.
function fullHD(cv, rodzaj) {
  const pl = globalThis.POSTACIE.PLANSZE[rodzaj], R = pl.pole, w = document.createElement('canvas'), pw = 1920 / pl.kol, ph = 1080 / pl.rz; w.width = 1920; w.height = 1080;
  const g = w.getContext('2d'); g.imageSmoothingQuality = 'high';
  for (let y = 0; y < pl.rz; y++) for (let x = 0; x < pl.kol; x++) g.drawImage(cv, x * R, y * R, R, R, x * pw + (pw - ph) / 2, y * ph, ph, ph);
  return naTle(w);
}

// Wzór planszy „Głowa” do rysowania: jedna osoba, 108 głów (WZOR) na obrazie 1920 × 1440 (4 : 3), 12 × 9 pól po 160 px. gatunek: klucz z OBCY albo nic (człowiek).
function wzorGlowy(jakosc = 3, gatunek = '') {
  const w = document.createElement('canvas'), SK = 160 / 128; w.width = 1920; w.height = 1440; const g = w.getContext('2d');
  WZOR.forEach((v, n) => g.drawImage(rysujBryly(...glowaZPozy(v, SK, gatunek), 160, 160, 80, 60 * SK, jakosc), (n % 12) * 160, Math.floor(n / 12) * 160));
  return naTle(w);
}

// Wersja opisana dla człowieka: siatka, linia stóp, nazwy póz i kierunków.
const K5 = ['przodem', 'skos przodem', 'profil', 'skos tyłem', 'tyłem'], K3 = ['przodem', 'profil', 'tyłem'], PISMO = 'system-ui, sans-serif';
function opisana(cv, rodzaj) {
  const PO = globalThis.POSTACIE, pl = PO.PLANSZE[rodzaj], R = pl.pole, GL = rodzaj.startsWith('glow'), LEW = 270, GORA = 64, w = document.createElement('canvas');
  w.width = 1536 + LEW; w.height = cv.height + GORA; const g = w.getContext('2d');
  g.fillStyle = '#1b2027'; g.fillRect(0, 0, w.width, w.height); g.fillStyle = '#fff'; g.font = `700 24px ${PISMO}`; const tyt = `Plansza „${pl.nazwa}”`, OPX = Math.max(LEW, 32 + g.measureText(tyt).width); g.fillText(tyt, 16, 40);
  g.font = `15px ${PISMO}`; g.fillStyle = '#b8c4d0';
  g.fillText(`1536 × ${cv.height} px · ${pl.kol} × ${pl.rz} pól po ${R} px · ${GL ? 'głowy' : 'postacie'} patrzą w lewo, w prawo robi odbicie` + (GL ? '' : ' · żółta linia: stopy na ziemi'), OPX, 40);
  g.save(); g.translate(LEW, GORA);
  for (let y = 0; y < pl.rz; y++) for (let x = 0; x < pl.kol; x++) { g.fillStyle = (x + y) % 2 ? '#39424d' : '#313944'; g.fillRect(x * R, y * R, R, R); }
  if (!GL) { g.fillStyle = 'rgba(255,210,80,.45)'; for (let y = 0; y < pl.rz; y++) g.fillRect(0, y * R + (rodzaj === 'pojazd' ? PO.POJAZD.stopy : PO.STOPY), 1536, 1); }
  g.drawImage(cv, 0, 0);
  const et = (x, y, t) => { g.font = `12px ${PISMO}`; const s = g.measureText(t).width + 8; g.fillStyle = 'rgba(10,14,18,.8)'; g.fillRect(x * R + 2, (y + 1) * R - 19, s, 17); g.fillStyle = '#ffd250'; g.fillText(t, x * R + 6, (y + 1) * R - 6); };
  const rzad = (y, t, op) => { const s = y * R + R / 2 - 8; g.fillStyle = '#fff'; g.font = `700 16px ${PISMO}`; g.fillText(t, 16 - LEW, s); g.fillStyle = '#9fb0c0'; g.font = `13px ${PISMO}`; op.forEach((q, i) => g.fillText(q, 16 - LEW, s + 20 + i * 17)); };
  if (rodzaj === 'pojazd') {
    for (let i = 0; i < 24; i++) et(i % 6, Math.floor(i / 6), i < 18 ? `${i < 9 ? 'jazda' : 'pusty'} ${String((i % 9) * 22.5).replace('.', ',')}°` : i < 21 ? `zsiada ${i - 17}` : `wybuch ${i - 20}`);
    const kat = ['0° = do kamery', '90° = profil w lewo', '180° = od kamery'];
    rzad(0, 'Jazda 0–112,5°', kat); rzad(1, 'Jazda 135–180°, pusty 0–45°', kat); rzad(2, 'Pusty 67,5–180°', kat); rzad(3, 'Zsiada i wybuch', ['profil, po 3 klatki']);
  } else if (rodzaj === 'glowy') {
    for (let y = 0; y < pl.rz; y++) { rzad(y, `Odmiana ${y + 1}`, ['inna twarz i włosy', 'albo barwa gatunku']); for (let x = 0; x < 12; x++) et(x, y, x < 10 ? K5[x % 5] + (x > 4 ? ', mówi' : '') : x === 10 ? 'mruga' : 'ranny'); }
  } else {
    if (rodzaj === 'glowa') rodzaj = PP;                 // głowy leżą w tych samych polach co ciała
    const op = Array.from({ length: pl.rz }, () => new Set());
    for (const [n, z] of PO.uklad(rodzaj)) {
      const krotko = z.opis.split(/, | \(/)[0].replace('osuwa się i ', '');
      for (let q = 0; q < z.kier; q++) { const x = (z.kol || 0) + (z.rzedami ? 0 : q * (z.krok || z.n)), y = z.rz + (z.rzedami ? q : 0);
        if (rodzaj === 'podstawowa') { et(x, y, z.rzedami || z.kier === 1 ? krotko : krotko + (z.n === 1 ? ', ' : ' · ') + (z.kier === 5 ? K5 : K3)[q]); op[y].add(z.rzedami ? K5[q] : krotko); continue; }
        et(x, y, rodzaj === 'walka' && n === 'czolga' ? krotko + ' · ' + K3[q] : z.kier === 1 ? (z.kol ? z.opis : 'skos przodem') : (z.kier === 5 ? K5 : K3)[q]); op[y].add(z.opis); }
    }
    op.forEach((s, y) => { const l = [...s], [t, ...r] = l[0].split(/, | \(/); rzad(y, t, [...r.map((q) => q.replace(')', '')), ...l.slice(1).map((q) => 'oraz ' + q)]); });
  }
  g.restore(); return w;
}

return { OBCY, bryly, brylyGlowy, brylySmigacza, fullHD, maskaGlowy, naTle, opisana, osieGlowy, plansza, polePojazdu, rekwizyty, tabelaGlow, ulozenia, wzorGlowy };
})();
const M_glowa3d = (() => {
// Głowa 3D z malowanej planszy „Głowa”. Bryłę dają obrysy pięciu malowanych widoków (przód, skos, bok, tył skosem, tył) i trzech odbitych:
// każdy widok to walec o kształcie obrysu, a głowa to ich wspólna część. Głębokość twarzy poprawia gliniany wzór (manekin.js), dosunięty do
// malowanego profilu tej osoby. Na bryłę rzutowane są te same malunki: z kierunku planszy głowa wygląda dokładnie jak namalowana,
// a między kierunkami dwa sąsiednie widoki przechodzą jeden w drugi, nasunięte na siebie (dopasowanie: oczy na oczy, nos na nos). Nowa głowa w spis.js nie wymaga tu żadnej zmiany.
const { doWidoku } = M_bryly;
const { OBCY } = M_manekin;
const POLE = 128, WIDOKI = 5;                     // obraz widoków: pięć pól 128 × 128 jedno pod drugim
const R = POLE, CX = 64, CY = 60, J = 4.45, { hypot, min, max, abs, floor } = Math;                  // środek czaszki w polu i px na jednostkę wzoru
const OSIE = [[0.9992009587217893,0,-0.039968038348871575],[0,0.9999999999999997,0],[0.039968038348871575,0,0.9992009587217893]];      // ustawienie głowy na planszy w postawie „stoi”: osieGlowy(ukladGlowy('podstawowa', 8).s, KARK) z manekin.js
const katWidoku = (k) => Math.PI / 2 + k * Math.PI / 4;
const rzut = (p, kat) => doWidoku([0, 1, 2].map((i) => OSIE[0][i] * p[0] + OSIE[1][i] * p[1] + OSIE[2][i] * p[2]), kat, J);
const JED = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], RZUTY = [...Array(8)].map((_, k) => JED.map((v) => rzut(v, katWidoku(k))));
const MACIERZE = RZUTY.flat(2), KIERUNKI = RZUTY.map((m) => Math.atan2(m[1][2], m[0][2]));      // macierze ośmiu widoków i skąd patrzą, w osiach głowy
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
function siatkaGlowy(A, gatunek = '', punkty = null) {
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
function glowaZeZdjec(A, punkty) {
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
function rysownikGlow(g) {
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

return { KIERUNKI, MACIERZE, POLE, WIDOKI, glowaZeZdjec, katWidoku, rysownikGlow, siatkaGlowy };
})();
const M_zbroja = (() => {
// Części ubioru z wypraw (narzedzia/misje/PROJEKT.md 21): jedenaście miejsc na ciele, trzy zestawy. Każda część to osobna siatka zakładana na zwykły
// strój, w układzie tej samej kości co ręka, noga albo tułów. Pancerz góry wymienia tułów i rękawy, hełm zastępuje głowę, a spodnie i buty zmieniają
// też barwę nogawek. Wzory pola i materiały daje plynne.js (h), żeby liczyły się w tym samym wątku.
const MIEJSCA = ['glowa', 'gora', 'pas', 'spodnie', 'buty', 'kolana', 'barki', 'ramiona', 'przedramie', 'uda', 'golenie'];
const K = (r, g, b, s = 0.08) => [r / 255, g / 255, b / 255, s];
const ZESTAWY = {
  zwiad: { tul: 'zwiad', tkanina: K(94, 97, 72), plyta: K(112, 74, 46, 0.3), dodatek: K(156, 138, 100), pas: K(56, 40, 29, 0.35), metal: K(152, 150, 142, 0.7), swiatlo: K(62, 150, 152, 0.9), dol: K(78, 72, 57), but: K(64, 46, 33, 0.35), dlon: K(66, 48, 35, 0.25) },
  kompozyt: { tul: 'pancerz', tkanina: K(50, 54, 60, 0.2), plyta: K(126, 135, 142, 0.5), dodatek: K(82, 89, 96, 0.45), pas: K(30, 32, 36, 0.4), metal: K(176, 182, 188, 0.85), swiatlo: K(238, 152, 42, 0.95), dol: K(52, 56, 62), but: K(38, 40, 45, 0.5), dlon: K(34, 36, 40, 0.3) },
  lowca: { tul: 'lowca', tkanina: K(104, 71, 49, 0.14), plyta: K(224, 212, 184, 0.35), dodatek: K(128, 104, 80), pas: K(58, 41, 30, 0.3), metal: K(146, 132, 108, 0.5), swiatlo: K(172, 54, 38, 0.3), dol: K(88, 64, 46), but: K(66, 49, 37, 0.25), dlon: K(72, 51, 38, 0.2) },
};

function zbroja({ el, kap, pud, rura, sm, sx, st, dzwon, wez, korpus, faldy, kolnierz, rabek, mat }) {
  const { KURTKA, KLAPA, KOSZULA, PAS, METAL, CIEMNE, AKCENT } = mat, { hypot, abs, max, min, sin } = Math;
  // Futro: kępki ułożone włosem w dół, z szumu o losowych węzłach, żeby nie było regularnych prążków.
  const los = (i, j, k) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 - 0.5; };
  const szum = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), g = (t) => t * t * (3 - 2 * t), u = g(x - i), v = g(y - j), w = g(z - k), l = (a, b, t) => a + (b - a) * t; return l(l(l(los(i, j, k), los(i + 1, j, k), u), l(los(i, j + 1, k), los(i + 1, j + 1, k), u), v), l(l(los(i, j, k + 1), los(i + 1, j, k + 1), u), l(los(i, j + 1, k + 1), los(i + 1, j + 1, k + 1), u), v), w); };
  const futro = (x, y, z) => 0.95 * szum(x * 0.95, y * 0.95, z * 0.5) + 0.4 * szum(x * 2.1 + 9, y * 2.1, z * 0.9);
  const reka = (x, y, z) => min(kap(x, y, z, [0, -0.3, 0], [-0.2, 0, -16], 4, 3.3), kap(x, y, z, [-0.2, 0, -16], [0, 0, -28.4], 3.3, 2.75));
  let bryczesy = false;                                  // spodnie mundurowe są szerokie na udzie: część na udo musi objąć także je
  const noga = (x, y, z) => { const d = nogaProsta(x, y, z); return bryczesy ? sm(d, el(x, y - 2.4, z + 15.4, 5.1, 5.7, 6.4), 3) : d; };
  const nogaProsta = (x, y, z) => sm(sm(kap(x, y, z, [0, 0, 0], [0.4, 0, -22.5], 4.85, 4), kap(x, y, z, [0.2, 0, -22.5], [0, 0, -42.5], 4.1, 3.7), 2), el(x + 1, y, z + 28, 3.9, 3.7, 8), 2);
  const lydka = (x, y, z) => sm(noga(x, y, z), kap(x, y, z, [-0.5, 0, -31.5], [0, 0, -44], 4.6, 3.5), 1);
  const stopa = (x, y, z) => sm(sm(kap(x, y, z, [-2.2, 0, -45.6], [6.6, 0.5, -46.4], 3, 2.3), kap(x, y, z, [0, 0, -40], [0.3, 0, -45], 3.4, 3.2), 2), el(x - 5.6, y - 0.4, z + 46.2, 3.8, 3, 2.4), 1.2);
  const tasma = (d, z, u, s = 0.65, g = 0.75) => wez(sx(d - g, abs(z - u) - s, 0.2), PAS);      // taśma dookoła na wysokości u
  const kaptur = (x, y, z) => sx(sm(el(x + 1.5, y, z - 1.5, 8.5, 7.7, 8), el(x + 2, y, z + 6.5, 6.6, 7.2, 5.6), 3), x - 4 + 0.05 * z * z * 0.4, 1.1);
  const C = {
    zwiad: {
      glowa(x, y, z) {                                   // kaptur, skórzana maska z goglami i filtrem, chusta
        const a = abs(y), m = el(x - 1, y, z + 0.6, 6.5, 5.7, 7.2);
        wez(kaptur(x, y, z) + 0.2 * sin(z * 0.9 + a * 1.1 - x * 0.5) * st(3, 8, hypot(y, z)), KURTKA); wez(max(m, 1 - x), KLAPA);
        wez(sx(m - 0.3, max(abs(z - 1.2) - 0.8, a < 1 ? 9 : 0.5 - x), 0.2), PAS);
        wez(rura(a - 2.6, z - 1.2, x - 6.3, 2.25, 2.1, 1.5, 0.4), METAL); wez(el(x - 7.5, a - 2.6, z - 1.2, 0.95, 1.7, 1.6), AKCENT); wez(kap(x, y, z, [7.2, -0.8, 1.2], [7.2, 0.8, 1.2], 0.45, 0.45), METAL);
        wez(kap(x, y, z, [5.4, 0, -3.8], [7.7, 0, -4.4], 2.3, 1.7), KOSZULA); wez(rura(y, z + 4.5, x - 9, 1.35, 1.35, 0.5, 0.2), CIEMNE); wez(kap(x, a, z, [5.2, 2.7, -4.4], [6.7, 4, -5], 1.35, 1.35), METAL); wez(kap(x, a, z, [6.7, 4, -5], [7.2, 4.4, -5.2], 1.05, 1.05), CIEMNE);
        wez(rura(x + 0.3, y, z + 9.4, 6.3, 6.5, 2.4, 1.9) + 0.3 * sin(z * 2 + Math.atan2(y, x) * 3), KOSZULA);
      },
      barki(x, y, z) { const d = el(x, y + 0.3, z + 0.5, 5.3, 5.2, 5.9); wez(sx(d + 0.16 * dzwon(abs(x) - 3, 0.28) + 0.16 * dzwon(z + 2.6, 0.28), max(-1.5 - y - z * 0.25, -4.9 - z, abs(x) - 4.3), 1), KLAPA); tasma(reka(x, y, z), z, -6.6, 0.6); wez(pud(x - 3.9, y - 1.8, z + 6.6, 0.8, 0.9, 0.8, 0.2), METAL); },
      ramiona(x, y, z) { const d = reka(x, y, z); wez(sx(d - 1 + 0.2 * dzwon((z + 10.6) % 1.7 + 0.85, 0.3), max(abs(z + 10.4) - 2.5, -0.6 - y), 0.6), KLAPA); tasma(d, z, -8.4, 0.45, 0.7); tasma(d, z, -12.2, 0.45, 0.7); },
      przedramie(x, y, z) { const d = reka(x, y, z), q = abs(y); wez(sx(d - 0.85 - 0.25 * st(-24, -19, z), max(-27.6 - z, z + 18.2), 0.5), KLAPA); for (const u of [-19.8, -22.2, -24.6, -26.6]) { wez(sx(d - 1.25, max(abs(z - u + (x < 0 ? y * 0.35 : 0)) - 0.28, x < 0 ? q - 1.5 : 1), 0.1), PAS); } wez(sx(d - 1.2, abs(z + 18.8) - 0.5, 0.2), PAS); wez(sx(d - 1.1, abs(z + 27) - 0.5, 0.2), PAS); },
      pas(x, y, z) { wez(rura(x, y, z - 3, 7.7, 9.9, 1.5, 0.5), PAS); wez(pud(x - 7.6, y, z - 3, 0.7, 1.6, 1.5, 0.3), METAL); for (const [f, u, g, w, c] of [[6.2, 5, 1.6, 1.7, 2.1], [2, 9.6, 2.2, 1.4, 2.7]]) { const q = abs(y) - u; wez(pud(x - f, q, z - 1.6, g, w, c, 0.6), KLAPA); wez(pud(x - f - 0.15, q - 0.1, z - 1.6 - c * 0.6, g + 0.2, w + 0.2, 0.9, 0.4), KOSZULA); } wez(kap(x, y, z, [-7.8, -3.4, 2.6], [-7.8, 3.4, 2.6], 1.7, 1.7), KOSZULA); },      // ładownice i zwinięty koc
      spodnie(x, y, z) { const a = abs(y); wez(sx(el(x + 0.6, y, z + 1.6, 6.5, 8.3, 6.4), max(x + 1.4, a - 6.4, -7 - z, z - 1), 0.6) + 0.12 * dzwon(a, 0.4), KLAPA); },
      uda(x, y, z) { const d = noga(x, y, z); wez(pud(x + 0.2, y - 5, z + 12.4, 2.6, 1.4, 3.8, 0.7), KLAPA); wez(pud(x + 0.2, y - 5.3, z + 9.4, 2.8, 1.5, 1.2, 0.5), KOSZULA); wez(pud(x + 0.2, y - 6.9, z + 10.2, 0.6, 0.3, 0.6, 0.15), METAL); for (const u of [-9.4, -15]) tasma(d, z, u, 0.6, 0.55); },
      kolana(x, y, z) { const d = noga(x, y, z), p = sx(el(x - 1.4, y, z + 22.6, 4.3, 4.2, 4.5), 1 - x, 0.8); wez(p + 0.16 * dzwon(z + 21, 0.3) + 0.16 * dzwon(z + 24.2, 0.3), KLAPA); tasma(d, z, -19.6, 0.5, 0.5); tasma(d, z, -25.6, 0.5, 0.5); },
      golenie(x, y, z) { const d = lydka(x, y, z), q = abs(y); wez(sx(d - 0.8, max(-40.5 - z, z + 27.2), 0.5), KLAPA); for (let u = -29.5; u > -40; u -= 2.4) wez(sx(d - 1.2, max(abs(z - u) - 0.4, y < 0 ? 2 : -x - 2.6), 0.15), PAS); for (let u = -29.5; u > -40; u -= 2.4) wez(pud(x - 1, y - hypot(4.3, 0) - 0.6, z - u, 0.7, 0.5, 0.6, 0.15), METAL); wez(sx(d - 1.05, abs(z + 27.6) - 0.5, 0.2), PAS); void q; },
      buty(x, y, z) { const d = stopa(x, y, z); wez(sx(d - 0.45, max(abs(x - 3) - 0.8, z + 41.6), 0.25), PAS); wez(sx(d - 0.5, max(abs(z + 41.4) - 0.8, -50 - z), 0.25), PAS); wez(sx(d - 0.35, max(6.4 - x, -48 - z), 0.3), KLAPA); wez(pud(x - 1, y - 3.9, z + 41.4, 0.8, 0.5, 0.8, 0.2), METAL); },
    },
    kompozyt: {
      glowa(x, y, z) {                                   // zamknięty hełm: szeroka szyba, osłona szczęki, grzebień, krążki łączności
        const a = abs(y); let s = sm(sm(el(x + 0.7, y, z - 1.8, 8.3, 7.6, 7.7), el(x + 0.4, y, z + 3.2, 7.5, 7.2, 6.4), 2), el(x - 3.4, y, z + 4.8, 5, 4.6, 4.2), 1.2); s = sx(s, -7.7 + (x < 0 ? 0.1 * x : 0) - z, 0.8);
        const szyba = max(abs(z - 0.9 + a * 0.08) - 2.1 + a * 0.07, 1.4 - x);
        wez(s + 0.35 * dzwon(szyba, 0.4) + 0.2 * dzwon(z - 5.2 + a * 0.12, 0.28), KLAPA); wez(sx(s - 0.22, szyba + 0.35, 0.3), AKCENT);
        wez(sx(s - 0.75, max(a - 1.1, 3.6 - z, -7.2 - x), 0.4), KOSZULA); wez(sx(rura(x + 0.8, z - 0.2, a - 7.5, 2.6, 2.6, 1.1, 0.4), -9, 0.2), KOSZULA); wez(rura(x + 0.8, z - 0.2, a - 8.5, 1.3, 1.3, 0.4, 0.2), METAL);
        for (const u of [-3.9, -5, -6.1]) wez(sx(s - 0.2, max(abs(z - u) - 0.28, a - 2.4, 4 - x), 0.1), CIEMNE); wez(sx(s - 0.45, max(abs(a - 5 + z * 0.1) - 0.55, abs(z + 4.6) - 1.9, 1 - x), 0.25), KOSZULA);
        wez(rura(x + 0.4, y, z + 8.9, 4.9, 4.8, 2.7, 0.8) + 0.16 * sin(z * 4), KURTKA);
      },
      barki(x, y, z) {
        const a = abs(x), d = el(x, y + 0.2, z + 0.2, 6.2, 6.1, 6.5), e = el(x, y + 0.2, z + 1.7, 5.7, 5.7, 7); wez(sx(d, max(-1.4 - y - z * 0.25, -2.9 - z, a - 5.1), 0.6), KLAPA); wez(sx(d - 0.3, max(abs(z + 2.2) - 0.55, -0.6 - y, a - 5), 0.2), KOSZULA);
        wez(sx(e, max(-1 - y, z + 3.1, -7.4 - z, a - 4.6), 0.5), KLAPA); wez(pud(x, y - 6.4, z - 1.4, 1.5, 0.45, 0.9, 0.2), AKCENT);
      },
      ramiona(x, y, z) { const d = reka(x, y, z), a = abs(x); wez(sx(d - 1.5, max(0.1 - y, abs(z + 10.8) - 3, a - 3.4), 0.5) + 0.3 * dzwon(a, 0.3), KLAPA); tasma(d, z, -9.2); tasma(d, z, -12.6); wez(sx(el(x + 2.4, y, z + 16, 2.2, 2.6, 2.9), x + 1.2, 0.4), KOSZULA); },      // z łokietnikiem
      przedramie(x, y, z) { const d = reka(x, y, z), a = abs(x); wez(sx(d - 1.15 - 0.35 * st(-23, -19, z), max(-27.6 - z, z + 18.4), 0.5) + 0.3 * dzwon(a - 2.3, 0.25) * (y > 0 ? 1 : 0), KLAPA); wez(pud(x, y - 4.2, z + 22.6, 1.5, 0.75, 2.8, 0.3), KOSZULA); wez(pud(x, y - 4.75, z + 21.7, 1, 0.4, 1.3, 0.15), AKCENT); wez(pud(x, y - 4.75, z + 24.4, 0.9, 0.4, 0.5, 0.1), METAL); },
      pas(x, y, z) { wez(rura(x, y, z - 3.2, 7.8, 10, 1.6, 0.4), PAS); wez(pud(x - 7.7, y, z - 3.2, 0.8, 2.1, 1.7, 0.3), KLAPA); wez(pud(x - 8.3, y, z - 3.2, 0.5, 0.9, 0.5, 0.15), AKCENT); for (const u of [4.2, 7.2]) wez(pud(x - 7 + (u - 4.2) * 0.75, abs(y) - u, z - 2.8, 1, 1.25, 2, 0.35), KOSZULA); wez(pud(x - 0.4, abs(y) - 10, z - 2.4, 2.2, 1.1, 2.5, 0.5), KOSZULA); wez(pud(x + 7.8, y, z - 2.8, 1.5, 3.6, 2.1, 0.5), KOSZULA); },
      spodnie(x, y, z) { const a = abs(y), s = el(x + 0.4, y, z + 1, 6.9, 8.6, 6.5); wez(sx(s, x > 0 ? max(a - 1.8 - max(0, z + 7) * 0.5, -7 - z, z - 0.5) : max(a - 3 - max(0, z + 7) * 0.5, -6.6 - z, z - 0.5), 0.5), KLAPA); wez(sx(s - 0.2, max(6.4 - a, -5.6 - z, z - 1, abs(x) - 3.6), 0.5), KLAPA); },
      uda(x, y, z) { const d = noga(x, y, z), k = z + 5.2 - max(-2, min(3, y)) * 0.5; wez(sx(d - 1.2 - 0.3 * st(-9, -4, z), max(-17.8 - z, k, -1.8 - x - max(0, y)), 0.6) + 0.3 * dzwon(y - 1.6, 0.35) * (x > 0 ? 1 : 0), KLAPA); tasma(d, z, -8.4, 0.6, 0.6); tasma(d, z, -15.6, 0.6, 0.6); },
      kolana(x, y, z) { const d = noga(x, y, z), p = el(x - 1.7, y, z + 22.6, 4.5, 4.4, 4.3); wez(sx(p, 1.2 - x, 0.5), KLAPA); wez(pud(x - 6, y, z + 22.6, 0.6, 2.3, 1.9, 0.4), KOSZULA); tasma(d, z, -22.6, 1.2, 0.7); },
      golenie(x, y, z) { const d = lydka(x, y, z), q = abs(y); wez(sx(d - 1.1 - 0.5 * st(1.3, 0, q) * st(1, 3, x), max(-40.6 - z, z + 27 - max(0, x) * 0.28, -2.6 - x), 0.5), KLAPA); wez(sx(d - 1.5, max(abs(z + 38.8) - 0.8, -2.2 - x), 0.25), KOSZULA); for (const u of [-30, -36]) tasma(d, z, u, 0.7, 0.6); wez(pud(x - 4.9, y, z + 30.4, 0.6, 0.45, 1.4, 0.15), AKCENT); },
      buty(x, y, z) { const d = stopa(x, y, z); wez(sx(d - 0.65, max(4.8 - x, -48.4 - z), 0.35), KLAPA); wez(sx(d - 0.6, max(x + 1, -48.4 - z, z + 42.6), 0.35), KLAPA); wez(sx(d - 0.5, max(abs(x - 3.2) - 0.7, z + 42), 0.2), PAS); wez(sx(d - 0.75, abs(z + 41) - 0.8, 0.25), KOSZULA); },
    },
    lowca: {
      glowa(x, y, z) {                                   // futrzany kaptur i maska z czaszki drapieżnika
        const a = abs(y), m = sm(el(x - 0.8, y, z - 0.6, 7, 6.1, 7), el(x - 4, y, z + 5, 4, 3.6, 3.2), 1.6), oko = hypot((a - 2.6) / 1.9, (z - 0.9 - (a - 2.6) * 0.3) / 1.25) - 1;
        wez(kaptur(x, y, z) + futro(x, y, z), KOSZULA); wez(rura(x + 0.3, y, z + 9, 7, 7.2, 2.6, 2) + futro(x, y, z) * 1.3, KOSZULA);
        wez(sx(m, 1.6 - x, 0.5) + 0.22 * dzwon(y - 0.5 - 0.6 * sin(z * 1.4), 0.2) * st(3, 4, z) - 0.45 * dzwon(z - 2.9 - (a - 2.6) * 0.3, 0.6) * st(5.2, 4, a), KLAPA); if (x > 3) { wez(sx(m - 0.12, oko, 0.2), CIEMNE); wez(sx(m - 0.12, max(a * 1.4 + abs(z + 2.2) - 1.5, -3.6 - z), 0.1), CIEMNE); for (const u of [0, 1.1, 2.2]) wez(sx(m - 0.15, max(abs(a - u) - 0.16, abs(z + 6.2) - 1), 0.1), CIEMNE); }
        wez(kap(x, a, z, [6.4, 2.6, -5.6], [9.2, 3.3, -3], 0.85, 0.2), KLAPA); wez(min(kap(x, a, z, [2.4, 4.6, 6], [1.2, 7, 8], 1.35, 0.95), kap(x, a, z, [1.2, 7, 8], [2.2, 7.8, 10.6], 0.95, 0.2)), KLAPA); wez(sx(m - 0.16, max(abs(a - 5) - 0.35, abs(z + 1.5) - 2.2, 2 - x), 0.1), AKCENT);
      },
      barki(x, y, z) { const d = el(x, y + 0.2, z + 0.2, 5.7, 5.6, 6.2); wez(sx(d + futro(x, y, z) * 1.2, max(-1.8 - y - z * 0.3, -5 - z, abs(x) - 4.8), 0.9), KOSZULA); wez(sx(el(x, y - 0.3, z - 0.7, 5.2, 5.6, 5.4), max(-y - z * 0.25, 0.2 - z * 0.4 - y * 0.2, abs(x) - 3.2), 0.5), KLAPA); for (const u of [-2, 0, 2]) wez(kap(x, y, z, [u, 4.2, 3], [u * 1.5, 6.9 - abs(u) * 0.4, 6.2 - abs(u) * 0.4], 1, 0.18), KLAPA); },
      ramiona(x, y, z) { const d = reka(x, y, z); for (const u of [-8.2, -10.2, -12.2]) wez(sx(d - 0.75, abs(z - u + x * 0.18) - 0.75, 0.3), PAS); wez(sx(sx(d - 1.5, 0.6 - y, 0.4), max(abs(z + 10.2) - 2.9 + x * x * 0.18, abs(x) - 2.2), 0.5), KLAPA); },
      przedramie(x, y, z) { const d = reka(x, y, z), t = Math.atan2(y, x) * 2.4; wez(sx(d - 0.7, max(-27.8 - z, z + 18), 0.4), PAS); wez(sx(d - 1.25 + 0.5 * dzwon(abs(((t % 1.9) + 1.9) % 1.9 - 0.95) - 0.95, 0.22), max(abs(z + 22.8) - 3.6, -1.4 - y), 0.4), KLAPA); for (const u of [-18.4, -27.4]) wez(sx(d - 1.2 + futro(x, y, z) * 0.6, abs(z - u) - 0.9, 0.4), KOSZULA); },
      pas(x, y, z) { wez(rura(x, y, z - 3, 7.6, 9.8, 1.7, 0.7) + 0.12 * sin(z * 3 + y), PAS); wez(sx(el(x - 8, y, z - 3, 1.3, 2.6, 2.3), -9, 0.2), KLAPA); wez(hypot(abs(y) - 0.9, z - 3.5, x - 9) - 0.6, CIEMNE); for (const [f, u] of [[6.6, 4.6], [5.4, 6.8], [3.6, 8.6]]) wez(kap(x, abs(y), z, [f, u, 1.4], [f + 0.8, u + 0.4, -2.2 + (u - 4.6) * 0.3], 0.75, 0.2), KLAPA); wez(pud(x - 0.4, abs(y) - 10, z - 1.4, 2, 1.4, 2.7, 0.9), KOSZULA); },
      spodnie(x, y, z) { const a = abs(y); wez(sx(el(x + 0.4, y, z + 3.4, 7.2, 8.6, 9), max(a - 3.4 + 0.5 * sin(z * 1.6), -11.4 - z - 0.5 * sin(y * 2.4), z - 0.5, 2.6 - abs(x)), 0.5) + 0.12 * sin(y * 1.2 + z * 0.4), KURTKA); wez(sx(el(x + 0.4, y, z + 3.4, 7.4, 8.7, 9.2) + futro(x, y, z) * 0.7, max(a - 3.6, abs(z + 10.8) - 1, 2.6 - abs(x)), 0.4), KOSZULA); },
      uda(x, y, z) { const d = noga(x, y, z); wez(sx(d - 0.95 + 0.1 * sin(z * 1.3 + y), max(-17.6 - z - 0.6 * sin(y * 1.7), z + 5.4, -1.2 - x - max(0, y)), 0.5), KURTKA); wez(sx(d - 1.1 + futro(x, y, z) * 0.8, max(abs(z + 17.2) - 1.1, -1.6 - x - max(0, y)), 0.4), KOSZULA); for (const u of [-9, -13.4]) { wez(sx(d - 1.35, abs(z - u) - 0.5, 0.2), PAS); wez(sx(d - 1.75, max(abs(z - u) - 1.5 + abs(y - 2) * 0.28, 2 - x, abs(y - 2) - 2.6), 0.5), KLAPA); } },
      kolana(x, y, z) { const d = noga(x, y, z), p = el(x - 1.8, y, z + 22.4, 4.3, 4, 4.6); wez(sx(p, max(1.4 - x, abs(y) - 3.6), 0.6) - 0.3 * dzwon(z + 22.4, 1), KLAPA); wez(kap(x, y, z, [5.6, 0, -21.6], [8.4, 0, -19.6], 1.1, 0.2), KLAPA); tasma(d, z, -20, 0.6, 0.6); tasma(d, z, -25, 0.6, 0.6); },
      golenie(x, y, z) { const d = lydka(x, y, z), q = abs(y); wez(sx(d - 0.7 + futro(x, y, z) * 0.5, max(-40 - z, z + 28), 0.5), KOSZULA); for (const u of [0, 2.5]) wez(sx(d - 1.5 - (u ? 0 : 0.4), max(abs(q - u) - 0.95, -39.4 - z + u * 0.8, z + 28 + u * 0.5, 1 - x), 0.4), KLAPA); for (const u of [-30.4, -34.4, -38.2]) wez(sx(d - 1.25, abs(z - u + y * 0.15) - 0.5, 0.2), PAS); },
      buty(x, y, z) { const d = stopa(x, y, z); wez(sx(d - 0.8 + futro(x, y, z) * 0.8, max(abs(z + 41.6) - 1.5, -60 - z), 0.5), KOSZULA); for (const u of [1.6, 4]) wez(sx(d - 0.4, max(abs(x - u + (z + 45) * 0.3) - 0.5, z + 42.4), 0.2), PAS); wez(sx(d - 0.4, max(6.8 - x, -48 - z), 0.3), KLAPA); },
    },
  };
  const TULOWIE = {
    zwiad(x, y, z) {                                     // kurtka polowa, skórzana kamizelka z kieszeniami, pas przez pierś, chusta
      const a = abs(y), k0 = korpus(x, y, z, 0.2), f = faldy(x, y, z); wez(max(sm(korpus(x, y, z, 0.5) + f, rabek(x, y, z, -3.4, 6.6, 8.8), 2.2), -3.6 - z), KURTKA);
      wez(sx(k0 - 1.2, max(5.4 - z, z - 26 + max(0, 3.6 - a) * (x > 0 ? 1 : 0.2), a - 7.4 + max(0, z - 19) * 0.28, x > 0 ? 0.3 - a : -9), 0.6) + f * 0.4, KLAPA);
      if (x > 0) { wez(kap(x, y, z, [6.6, 0, 7], [6.7, 0, 21], 0.4, 0.4), METAL); for (const u of [11, 18]) { wez(pud(x - 6.6 + max(0, 12 - u) * 0.2, a - 4, z - u, 1.1, 1.9, 1.9, 0.5), KLAPA); wez(pud(x - 6.9 + max(0, 12 - u) * 0.2, a - 4, z - u - 1.3, 1.2, 2.1, 0.8, 0.35), KOSZULA); } }
      wez(sx(k0 - 1.9, abs(y * 0.78 - (z - 16) * 0.56) - 0.95, 0.25), PAS); wez(rura(x - 0.2, y, z - 30, 5.6, 5.8, 2.1, 1.5) + 0.28 * sin(z * 2.1 + Math.atan2(y, x) * 3), KOSZULA);
    },
    lowca(x, y, z) {                                     // skórzany kaftan, futrzany kołnierz, żebra z kości na piersi i plecach
      const a = abs(y), k0 = korpus(x, y, z, 0.2), f = faldy(x, y, z), u = ((z - 9) % 3.1 + 3.1) % 3.1 - 1.55; wez(max(sm(korpus(x, y, z, 0.55) + f * 0.8, rabek(x, y, z, -5.5, 6.8, 9), 2.4), -5.4 - z + 0.7 * sin(y * 1.7)) + (x > 0 ? 0.2 * dzwon(y - (z - 12) * 0.1, 0.35) : 0), KURTKA);
      wez(max(sm(korpus(x, y, z, 0.7), rabek(x, y, z, -5.6, 7, 9.2), 2.4) + futro(x, y, z), abs(z + 4.6) - 1.3), KOSZULA);
      wez(sx(k0 - 1.7 + 0.25 * u * u, max(abs(u + a * a * 0.02) - 1.05, 9 - z, z - 24.4, a - 6.3 + abs(z - 18) * 0.16, 1.2 - abs(x)), 0.4), KLAPA); wez(sx(k0 - 1.95, max(abs(a - 2.4) - 0.35, 8.6 - z, z - 24.4), 0.15), PAS);
      wez(rura(x + 0.2, y, z - 28.6, 6.9, 8.4, 2.5, 1.9) + futro(x, y, z) * 1.5, KOSZULA); if (x > 0) wez(kap(x, a, z, [6, 1, 26], [7.4, 0.5, 23.4], 0.8, 0.2), KLAPA);
    },
  };
  // Pole, prostopadłościan i dokładność siatki; kość podaje plynne.js
  const R = (a, b) => [-8.5, 8, -7, 9.5, a, b], N = (a, b) => [-8, 11, -8, 8.5, a, b];
  const P = { glowa: [[-12, 11.5, -11.5, 11.5, -13.5, 12], 0.22], pas: [[-12, 11.5, -14, 14, -4, 8], 0.32], spodnie: [[-10, 9.5, -12, 12, -14, 5], 0.36], barki: [R(-9, 8), 0.3], ramiona: [R(-20, -6), 0.3], przedramie: [R(-30, -16), 0.28], uda: [N(-20, 0), 0.32], kolana: [N(-29, -16), 0.3], golenie: [N(-42.5, -24), 0.3], buty: [N(-50, -38), 0.3] };
  return { futro, TULOWIE, czesc: (zestaw, miejsce, of) => { bryczesy = !!of && miejsce === 'uda'; return [C[zestaw][miejsce], ...(bryczesy ? [[-8, 11, -8, 11.5, -24, 0], 0.32] : P[miejsce])]; } };
}

return { MIEJSCA, ZESTAWY, zbroja };
})();
const M_twarze = (() => {
// Portrety proceduralne. Wymiary są w jednostkach głowy modelu postaci.
// szczeka, broda, policzki, nos, asymetria, usmiech, wiek, przedzialek, dlugosc
const profile = [
  ['Kasztanowy', 1.00, 1.00, 1.00, 1.00, 0.35, 0.75, 0.75, 0.9, 1.00, [207,158,126], [75,43,29], [110,86,48]],
  ['Szeroka szczęka', 1.20, 1.18, 0.88, 1.16, 0.40, 0.55, 0.90, 0.7, 1.00, [194,141,108], [42,32,28], [82,66,42]],
  ['Srebrny weteran', 1.04, 1.12, 1.13, 1.24, 0.70, 0.35, 1.00, 1.1, 1.08, [205,151,120], [146,139,130], [71,98,105]],
  ['Rudy brodacz', 1.13, 1.07, 1.10, 1.18, 0.50, 0.60, 0.95, 0.8, 1.00, [229,177,145], [143,67,34], [82,99,60]],
  ['Łysy nawigator', 1.08, 1.15, 0.96, 1.28, 0.45, 0.42, 0.95, 1.0, 1.00, [172,113,80], [51,34,26], [73,54,34]],
  ['Kręcony kurier', 0.91, 0.92, 1.16, 0.83, 0.30, 0.95, 0.55, 1.2, 1.12, [119,76,53], [32,26,24], [65,48,30]],
  ['Surowy kapitan', 1.12, 1.22, 1.00, 1.11, 0.75, 0.20, 0.95, 0.6, 0.92, [188,132,99], [54,40,31], [104,112,92]],
  ['Smukły pilot', 0.85, 0.86, 1.12, 0.87, 0.35, 0.85, 0.55, 1.2, 1.12, [231,183,153], [48,37,32], [77,104,116]],
  ['Długowłosy handlarz', 0.98, 1.04, 1.06, 1.07, 0.50, 0.72, 0.80, 0.8, 1.24, [177,121,90], [37,29,25], [78,65,41]],
  ['Siwy urzędnik', 1.03, 0.92, 0.92, 1.02, 0.25, 0.25, 1.00, 0.7, 0.90, [215,166,135], [116,106,94], [91,112,101]],
  ['Ogółony mechanik', 1.16, 1.08, 1.04, 1.14, 0.62, 0.56, 0.85, 1.0, 1.00, [146,93,64], [34,27,24], [72,53,32]],
  ['Zaczesany bankier', 0.96, 1.16, 0.95, 0.96, 0.24, 0.40, 0.75, 0.7, 0.92, [208,156,121], [66,43,33], [82,91,63]],
];
// Szerokość i wysokość twarzy, fryzura, zarost, szerokość oczu, kąt brwi, szerokość ust.
const cechy = [
  null,
  [1.13, 0.94, 'krotkie', 1, 0.08, 0.12, 1.10],
  [0.98, 1.10, 'zaczes', 2, -0.04, 0.18, 0.95],
  [1.05, 1.00, 'dlugie', 3, 0.02, -0.12, 1.12],
  [1.10, 1.03, 'lyse', 0, 0.05, 0.15, 1.05],
  [0.94, 0.98, 'loki', 0, 0.10, -0.10, 1.03],
  [1.06, 0.96, 'krotkie', 1, -0.07, 0.25, 0.92],
  [0.90, 1.12, 'zaczes', 0, -0.02, -0.08, 0.90],
  [1.00, 1.06, 'dlugie', 1, 0.05, 0.07, 1.08],
  [1.02, 1.04, 'zaczes', 0, -0.05, -0.18, 0.98],
  [1.15, 0.92, 'lyse', 2, 0.08, 0.20, 1.15],
  [0.98, 1.07, 'krotkie', 0, 0.00, -0.14, 0.92],
];
const MESKIE = Object.fromEntries(profile.map(([nazwa, szczeka, broda, policzki, nos, asymetria, usmiech, wiek, przedzialek, dlugosc, skora, wlosy, oczy], i) => [
  `smugler${String(i + 1).padStart(2, '0')}`,
  { nazwa: `Wędrowiec · ${nazwa}`, szczeka, broda, policzki, nos, asymetria, usmiech, wiek, przedzialek, dlugosc, skora, wlosy, oczy,
    cechy: cechy[i] && (([szerokosc, wysokosc, fryzura, zarost, oczy, brwi, usta]) => ({ szerokosc, wysokosc, fryzura, zarost, oczy, brwi, usta }))(cechy[i]) },
]));
// Kobiece portrety mają własne proporcje, fryzury i kolory.
const kobiety = [
  ['Kasztanowe fale', 0.94, 0.94, 1.08, 0.95, 0.35, 0.8, 'falowane', 1.00, 0.97, 1.02, 0.05, 0.08, 1.02, [214,164,132], [88,48,30], [107,83,44]],
  ['Czarny bob', 0.88, 0.89, 1.02, 0.86, 0.45, 0.6, 'bob', 0.95, 0.94, 0.98, 0.00, 0.18, 0.94, [225,181,151], [31,25,24], [65,78,79]],
  ['Miedziane loki', 1.02, 0.98, 1.16, 1.11, 0.48, 0.95, 'loki', 1.06, 1.00, 0.97, 0.09, -0.10, 1.12, [231,179,148], [151,70,37], [90,104,57]],
  ['Wysoki kok', 0.95, 1.08, 0.96, 1.12, 0.22, 0.35, 'kok', 0.99, 1.08, 1.04, -0.05, 0.20, 0.91, [175,116,82], [41,29,25], [76,61,38]],
  ['Krótka platyna', 0.99, 0.93, 1.10, 0.92, 0.34, 0.58, 'krotkie', 1.00, 0.96, 0.97, 0.06, -0.12, 0.94, [219,175,148], [175,161,139], [84,113,123]],
  ['Długi warkocz', 1.03, 1.02, 1.10, 1.03, 0.50, 0.68, 'warkocz', 1.04, 1.02, 1.01, 0.02, 0.12, 1.08, [135,85,58], [39,28,23], [81,61,35]],
  ['Prosta grzywka', 0.85, 0.85, 0.97, 0.80, 0.28, 0.40, 'grzywka', 0.96, 1.04, 0.94, 0.08, -0.16, 0.90, [225,182,151], [46,31,26], [72,65,41]],
  ['Srebrne fale', 0.97, 1.02, 1.10, 1.10, 0.60, 0.50, 'falowane', 1.12, 0.99, 1.05, -0.02, 0.05, 1.06, [197,146,112], [150,143,134], [77,106,111]],
  ['Zaczesana asymetria', 1.05, 1.04, 0.98, 1.17, 0.65, 0.32, 'zaczes', 1.01, 1.06, 1.03, -0.06, 0.22, 1.02, [163,104,73], [55,35,27], [91,96,59]],
  ['Bujne afro', 1.06, 0.98, 1.18, 1.20, 0.40, 0.86, 'afro', 1.02, 0.98, 1.04, 0.08, -0.04, 1.13, [105,65,45], [29,23,22], [65,47,29]],
  ['Długi blond', 0.91, 1.04, 1.03, 0.91, 0.33, 0.91, 'dlugie', 1.16, 1.05, 0.98, 0.02, -0.07, 1.04, [233,185,151], [158,112,62], [87,111,75]],
  ['Prosty ciemny bob', 1.00, 0.96, 1.07, 1.02, 0.42, 0.75, 'bob', 0.97, 0.96, 1.05, -0.03, 0.10, 1.08, [189,133,98], [46,30,26], [90,72,41]],
];
const ZENSKIE = Object.fromEntries(kobiety.map(([nazwa, szczeka, broda, policzki, nos, asymetria, usmiech, fryzura, dlugosc, szerokosc, wysokosc, oczySzer, brwi, usta, skora, wlosy, oczy], i) => [
  `portretka${String(i + 1).padStart(2, '0')}`,
  { nazwa: `Wędrowczyni · ${nazwa}`, plec: 'k', szczeka, broda, policzki, nos, asymetria, usmiech, wiek: 0.75, przedzialek: 0.9, dlugosc, skora, wlosy, oczy,
    cechy: { szerokosc, wysokosc, fryzura, zarost: 0, oczy: oczySzer, brwi, usta } },
]));
const TWARZE = { ...MESKIE, ...ZENSKIE };

return { TWARZE };
})();
const M_plynne = (() => {
// Płynna postać: model 3D z osobnych części (nogi z miednicą, tułów, ręce, głowa), poruszany szkieletem z pozy.js. Używa jej kreator postaci (js/rdzen/plynne.js, składa zbuduj_plynne.sh);
// w kreatorze głowa jest malowana, z plansz. Klatek jest tyle, ile się chce: klucze póz są łączone krzywą, marsz jest liczony z fazy kroku.
// Część: siatka z pola odległości (SDF) w pozycji spoczynkowej, gięta w stawach. Strój to krój i paleta, bez osobnych obrazów.
const { add, roz, dot, krz, dlug, jed, mix, prost, doWidoku, SKALA } = M_bryly;
const { poza, PODST } = M_pozy;
const { NEUTRALNE } = M_szkielet;
const { osieGlowy, rekwizyty } = M_manekin;
const { rysownikGlow } = M_glowa3d;
const { zbroja, ZESTAWY, MIEJSCA } = M_zbroja;
const { TWARZE } = M_twarze;

const UDO = 22.5, GOLEN = 22, RAMIE = 16, PRZEDR = 15.5, TULOW = 29, BARK = 9.8, BIODRO = 4.6;      // jak w manekin.js
// Numery materiałów w palecie
const KURTKA = 0, KLAPA = 1, KOSZULA = 2, SPODNIE = 3, BUTY = 4, PAS = 5, METAL = 6, DLONIE = 7, SKORA = 8, WLOSY = 9, OKO = 10, CIEMNE = 11, USTA = 12, AKCENT = 13, PODESZWA = 14, REKAW = 15;

// ---------- Pole odległości ----------
const { hypot, abs, max, min, sin, cos, exp, sqrt, atan2 } = Math;
const el = (x, y, z, a, b, c) => { const k0 = hypot(x / a, y / b, z / c), k1 = hypot(x / (a * a), y / (b * b), z / (c * c)); return k1 < 1e-9 ? -min(a, b, c) : k0 * (k0 - 1) / k1; };
const kap = (x, y, z, A, B, ra, rb) => { const bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], px = x - A[0], py = y - A[1], pz = z - A[2], q = max(0, min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz))); return hypot(px - bx * q, py - by * q, pz - bz * q) - ra - (rb - ra) * q; };
const pud = (x, y, z, a, b, c, r) => { const qx = abs(x) - a + r, qy = abs(y) - b + r, qz = abs(z) - c + r; return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(0, max(qx, qy, qz)) - r; };
const rura = (x, y, z, a, b, c, r) => { const q = (hypot(x / a, y / b) - 1) * min(a, b) + r, w = abs(z) - c + r; return hypot(max(q, 0), max(w, 0)) + min(0, max(q, w)) - r; };   // walec o przekroju elipsy
const sm = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k / 4; };
const sx = (a, b, k) => -sm(-a, -b, k);
const st = (a, b, x) => { const q = max(0, min(1, (x - a) / (b - a))); return q * q * (3 - 2 * q); };
const dzwon = (x, s) => exp(-x * x / (s * s));

let Z = null;                                            // części ubioru z wypraw (zbroja.js), składane przy pierwszym użyciu
// Każda część: (x przód, y prawo, z góra) → wpisuje do W odległość i materiał.
const W = { d: 0, m: 0 };
const wez = (d, m) => { if (d < W.d) { W.d = d; W.m = m; } };

// lampas: czerwony pasek na zewnętrznym szwie spodni, kabura: kabura z blasterem na zewnątrz uda i pasek wokół uda (tylko prawa noga).
function noga(buty, lampas, kabura) {
  return (x, y, z) => {
    W.d = 1e9;
    const fa = 0.3 * sin(z * 1.7 + x * 0.7 + y * 0.5) * (dzwon(z + 23, 5) + 0.55 * dzwon(z + (buty ? 31 : 41), 4)) + 0.22 * sin(z * 0.9 - x * 0.9 + y * 0.8) * dzwon(z + 4, 7);
    let s = sm(kap(x, y, z, [0, 0, 0], [0.4, 0, -UDO], 4.85, 4), kap(x, y, z, [0.2, 0, -UDO], [0, 0, buty ? -38 : -42.5], 4.1, buty ? 3.3 : 3.7), 2);
    s = sm(s, el(x + 1, y, z + 28, buty ? 3.6 : 3.9, 3.7, buty ? 6 : 8), 2); if (buty) s = max(s, -33 - z);
    wez(s + fa - 0.1, lampas && y > 0 && abs(x - 0.25) < 0.4 && z > -31 ? AKCENT : SPODNIE);
    if (kabura) {
      wez(pud(x - 0.6, y - 5.7, z + 9, 1.7, 0.85, 5.5, 0.6), PAS);      // kabura
      wez(kap(x, y, z, [-0.6, 5.8, -3.2], [-2.5, 5.9, -0.6], 0.8, 0.7), CIEMNE); wez(kap(x, y, z, [0.9, 5.8, -3.4], [1.2, 5.8, -1.8], 0.35, 0.3), CIEMNE);      // rękojeść i celownik blastera
      wez(pud(x - 0.6, y - 5.2, z - 0.5, 0.9, 0.35, 3.2, 0.25), PAS); wez(pud(hypot(x - 0.3, y) - 4.5, 0, z + 15.5, 0.32, 1, 0.55, 0.2), PAS);      // rzemień do pasa i wokół uda
    }
    const stopa = sm(sm(kap(x, y, z, [-2.2, 0, -45.6], [6.6, 0.5, -46.4], 3, 2.3), kap(x, y, z, [0, 0, -40], [0.3, 0, -45], 3.2, 3.1), 2), el(x - 5.6, y - 0.4, z + 46.2, 3.8, 3, 2.3), 1.2);
    const but = sx(stopa, -(z + 48.2), 0.3);
    if (buty) {
      wez(max(sm(but, kap(x, y, z, [-0.5, 0, -31.5], [0, 0, -44], 4.6, 3.4), 1.6), z + 30.6) + 0.12 * sin(z * 2.1 + x) * dzwon(z + 41, 4), BUTY);
      wez(pud(hypot(x + 0.5, y) - 4.6, 0, z + 31.2, 0.45, 1, 0.8, 0.35), lampas ? BUTY : PAS);
      wez(pud(hypot(x + 0.15, y) - 3.85, 0, z + 40.4, 0.4, 1, 0.55, 0.2), lampas ? BUTY : PAS);
    } else wez(but, BUTY);
    wez(min(rura(x - 4.4, y - 0.4, z + 47.8, 4.9, 2.9, 0.75, 0.3), rura(x + 1.6, y, z + 47.6, 3.4, 2.7, 0.95, 0.3)), PODESZWA);
  };
}
// Nogawka bojowa: kieszeń na udzie, nakolannik, niski but ze sznurowaniem i paskiem w kostce. y rośnie na zewnątrz.
function nogaPancerna(x, y, z) {
  W.d = 1e9;
  const udo = sm(kap(x, y, z, [0, 0, 0], [0.4, 0, -UDO], 5.1, 4.3), kap(x, y, z, [0.2, 0, -UDO], [0, 0, -35], 4.3, 3.9), 2), fa = 0.26 * sin(z * 1.6 + x * 0.7 + y * 0.5) * (dzwon(z + 31, 4) + 0.5 * dzwon(z + 17, 4)) + 0.2 * sin(z * 0.9 - x * 0.9 + y * 0.8) * dzwon(z + 4, 7);
  wez(max(sm(udo, el(x, y, z + 33.5, 4.7, 4.5, 3.4), 2), -36.4 - z) + fa, SPODNIE);
  wez(pud(x + 0.2, y - 4.3, z + 13, 2.5, 1.15, 3.4, 0.6), SPODNIE); wez(pud(x + 0.2, y - 4.5, z + 10.2, 2.7, 1.2, 1, 0.4), KLAPA);
  wez(sx(sx(udo - 1.25, abs(z + 22.6) - 3.9, 0.7), abs(y) * 0.95 + 1.1 - x, 0.7), KLAPA); wez(sx(sx(udo - 1.7, abs(z + 22.6) - 2.3, 0.6), abs(y) * 1.4 + 2 - x, 0.6), KLAPA);
  const stopa = sm(sm(kap(x, y, z, [-2.2, 0, -45.4], [6.6, 0.5, -46], 3.2, 2.6), kap(x, y, z, [0, 0, -37], [0.2, 0, -45], 3.75, 3.5), 2.2), el(x - 5.6, y - 0.4, z + 45.9, 4.1, 3.2, 2.6), 1.2);
  wez(max(sx(stopa, -(z + 47.6), 0.3), z + 35.2), BUTY);
  wez(pud(hypot(x, y) - 3.95, 0, z + 36.6, 0.5, 1, 0.75, 0.25), CIEMNE); wez(pud(x - 4.2, y - 0.6, z + 36.6, 0.45, 1, 0.95, 0.2), METAL);
  for (let i = 0; i < 4; i++) { const f = [3.9, 4, 4.5, 5.9][i], u = -39 - i * 1.45; wez(kap(x, y, z, [f, -1.3, u], [f, 1.3, u + 0.5], 0.28, 0.28), CIEMNE); }
  wez(min(rura(x - 4.4, y - 0.4, z + 47.6, 5.2, 3.3, 1, 0.3), rura(x + 1.6, y, z + 47.4, 3.7, 3.1, 1.2, 0.3)), PODESZWA);
}
// Płyta pancerza ze złoconą krawędzią: pow to powierzchnia, kraw ujemna w środku płyty.
const plyta = (pow, kraw, k) => wez(sx(pow - 0.22 * st(-0.95, -0.55, kraw), kraw, k), kraw > -0.75 ? METAL : KLAPA);
// Nogawka damska: węższa, złoty nakolannik na taśmach, wysoki sznurowany but ze złotym noskiem i piętą.
function nogaDamska(x, y, z) {
  W.d = 1e9;
  const udo = sm(kap(x, y, z, [0, 0, 0], [0.4, 0, -UDO], 5.1, 3.9), kap(x, y, z, [0.2, 0, -UDO], [0, 0, -33], 3.85, 3.5), 2), fa = 0.24 * sin(z * 1.7 + x * 0.7 + y * 0.5) * (dzwon(z + 30, 3) + 0.5 * dzwon(z + 16, 4)) + 0.18 * sin(z * 0.9 - x * 0.9 + y * 0.8) * dzwon(z + 4, 7);
  wez(max(sm(udo, el(x, y, z + 31, 4.2, 4, 2.8), 2), -33.6 - z) + fa, SPODNIE);
  wez(pud(x + 0.2, y - 4.1, z + 12.5, 2.3, 1, 3.2, 0.6), SPODNIE); wez(pud(x + 0.2, y - 4.25, z + 9.9, 2.5, 1.1, 0.9, 0.4), KLAPA);
  for (const u of [-19.6, -25.6]) wez(sx(udo - 0.5, abs(z - u) - 0.6, 0.2), CIEMNE); wez(el(x - 2.5, y, z + 22.5, 2.9, 3.3, 3.7), METAL); wez(el(x - 3.1, y, z + 22.5, 2.7, 2.3, 2.6), METAL);
  const stopa = sm(sm(kap(x, y, z, [-2, 0, -45.5], [6.4, 0.5, -46.1], 3, 2.4), kap(x, y, z, [-0.2, 0, -33], [0.2, 0, -45], 3.75, 3.2), 2.2), el(x - 5.4, y - 0.4, z + 46, 3.9, 3, 2.5), 1.2);
  wez(max(sx(stopa, -(z + 47.6), 0.3), z + 33), x > 6.3 || (x < -1.9 && z < -43) ? METAL : BUTY); wez(pud(hypot(x + 0.15, y) - 3.95, 0, z + 34, 0.5, 1, 0.8, 0.25), METAL);
  for (let i = 0; i < 6; i++) { const f = [3.75, 3.7, 3.7, 3.8, 4.1, 5][i], u = -35.8 - i * 1.4, r = i % 2 ? 0.45 : -0.45; wez(kap(x, y, z, [f, -1.2, u - r], [f, 1.2, u + r], 0.27, 0.27), CIEMNE); }
  wez(min(rura(x - 4.2, y - 0.4, z + 47.6, 5, 3.1, 1, 0.3), rura(x + 1.5, y, z + 47.4, 3.5, 2.9, 1.2, 0.3)), PODESZWA);
}
function miednicaDamska(x, y, z) {
  W.d = 1e9; wez(sm(el(x + 0.5, y, z + 1, 5.9, 8.3, 5.8), rura(x, y, z - 1.4, 5, 6.9, 2.4, 1.5), 2.4), abs(y) < 0.25 && x > 0 && z < 0 ? CIEMNE : SPODNIE);
}
// Bryczesy: szerokie na udzie, wąskie pod kolanem, wysokie oficerki. y rośnie na zewnątrz.
function nogaOficera(x, y, z) {
  W.d = 1e9;
  const fa = 0.26 * sin(z * 1.5 + x * 0.6 + y * 0.5) * dzwon(z + 21, 3.6) + 0.2 * sin(z * 0.8 - x * 0.9 + y * 0.8) * dzwon(z + 5, 6);
  const udo = sm(kap(x, y, z, [0, 0, 0], [0.4, 0, -UDO], 4.6, 4.2), kap(x, y, z, [0.2, 0, -UDO], [0, 0, -30], 4, 3.7), 2);
  wez(max(sm(udo, el(x, y - 2.4, z + 15.4, 5, 5.6, 6.4), 3), -27 - z) + fa, SPODNIE);
  const but = sm(sm(kap(x, y, z, [0.1, 0, -25.5], [-0.5, 0, -32], 4.45, 4.35), kap(x, y, z, [-0.5, 0, -32], [0, 0, -44], 4.35, 3.2), 1.5), sm(sm(kap(x, y, z, [-2.2, 0, -45.5], [6.5, 0.5, -46.1], 3.1, 2.5), kap(x, y, z, [0, 0, -40], [0.2, 0, -45], 3.3, 3.3), 2), el(x - 5.6, y - 0.4, z + 46, 3.9, 3, 2.5), 1.2), 1.4);
  wez(max(sx(but, -(z + 47.7), 0.3), z + 24.4) + 0.14 * sin(z * 1.9 + x * 0.8) * dzwon(z + 41, 3), BUTY);
  wez(pud(hypot(x - 0.05, y) - 4.5, 0, z + 24.8, 0.32, 1, 0.5, 0.25), BUTY); wez(pud(x - 1.5, y - 0.2, z + 42.2, 3.1, 3.5, 0.65, 0.4), BUTY);
  wez(min(rura(x - 4.4, y - 0.4, z + 47.6, 5, 3, 0.9, 0.3), rura(x + 1.6, y, z + 47.4, 3.5, 2.9, 1.1, 0.3)), PODESZWA);
}
// Biodra przemytnika: na zwykłym pasku drugi, szerszy pas z blasterem, opadający ku prawemu biodru, z klamrą i nabojami z przodu po lewej.
function miednicaPrzemytnika(x, y, z) {
  miednica(x, y, z); const zc = -1.2 - 0.18 * y;
  wez(rura(x, y, z - zc, 5.95, 7.95, 1.1, 0.45), PAS); wez(pud(x - 6.1, y, z + 1.2, 0.5, 1.5, 1.25, 0.4), METAL);
  for (let k = 0; k < 4; k++) { const yy = -2.6 - k * 1.15, xx = 5.95 * sqrt(max(0, 1 - (yy / 7.95) ** 2)) + 0.35, zz = -1.2 - 0.18 * yy; wez(kap(x, y, z, [xx, yy, zz - 0.6], [xx, yy, zz + 1.5], 0.36, 0.33), k % 2 ? METAL : CIEMNE); }
}
function miednica(x, y, z) {
  W.d = 1e9;
  wez(sm(el(x + 0.4, y, z + 0.6, 5.7, 7.5, 5.6), rura(x, y, z - 1, 5.2, 7.2, 2.6, 1.5), 2) + 0.16 * sin(y * 1.3 + z * 1.1) * dzwon(z + 4, 3), abs(y) < 0.25 && x > 0 && z < 0 ? CIEMNE : SPODNIE);
  wez(rura(x, y, z - 2.2, 5.75, 7.85, 1.35, 0.5), PAS);
  wez(pud(x - 5.8, y, z - 2.2, 0.6, 1.9, 1.55, 0.35), METAL);
  wez(pud(x - 6.1, y, z - 2.2, 0.55, 1, 0.7, 0.2), PAS);
  for (const b of [-5, 5]) wez(pud(x - 4.3, y - b, z - 2.2, 0.9, 0.5, 1.7, 0.3), SPODNIE);
}
// Tułów bez ubrania w danym luzie: wspólny dla wszystkich krojów, więc każda góra pasuje do każdych nóg i rąk.
const korpus = (x, y, z, l) => sm(sm(sm(el(x - 0.2, y, z - 20.5, 5.7 + l, 8.9 + l, 9 + l), el(x, y, z - 9, 4.8 + l, 7.2 + l, 10 + l), 4), kap(x, y, z, [-0.4, -7.2, 26], [-0.4, 7.2, 26], 3.7 + l, 3.7 + l), 3), kap(x, y, z, [-0.6, 0, 25], [0.1, 0, 30.5], 4.6 + l, 3 + l), 3);
const faldy = (x, y, z) => 0.2 * sin(z * 1.25 + abs(y) * 0.8 - x * 0.4) * dzwon(z - 6, 5) + 0.17 * sin(z * 0.7 - abs(y) * 1.5) * dzwon(abs(y) - 7, 2.6) * dzwon(z - 20, 6);
const kolnierz = (x, y, z, r, d, g, m) => { const q = hypot((x - 0.3) / 1.05, y) - r - (z - d) * 0.06; wez(sx(pud(q, 0, z - (d + g) / 2 - x * 0.1, 0.55, 1, (g - d) / 2, 0.4), 1.3 - abs(y) - max(0, -x) * 9, 0.4), m); };
const guzik = (x, y, z, f, r, u, q, m) => wez(hypot((x - f) * 1.5, y - r, z - u) - q, m);
const rabek = (x, y, z, dol, a, b) => rura(x, y, z - (dol + 3) / 2, a + 0.75 - z * 0.06, b + 1.3 - z * 0.08, (3 - dol) / 2 + 1, 0.8);

const korpusD = (x, y, z, l) => sm(sm(sm(el(x - 0.2, y, z - 20.5, 5.1 + l, 7.9 + l, 7.6 + l), el(x, y, z - 9, 4.3 + l, 6 + l, 10 + l), 4), kap(x, y, z, [-0.4, -6.3, 26], [-0.4, 6.3, 26], 3.3 + l, 3.3 + l), 3), kap(x, y, z, [-0.6, 0, 25], [0.1, 0, 30.5], 4.2 + l, 2.8 + l), 3);
// Dystynkcja na lewej piersi: STOPIEN czerwonych pól nad tyloma niebieskimi (porucznik 2, kapitan 3). Moff: pięć niebieskich nad trzema
// czerwonymi i dwoma żółtymi (żółte w barwie PODESZWA tułowia, cecha zolte stroju). Stopień daje strój (cecha stopien w STROJE),
// a część tułowia nazywa się wtedy tul_<krój>_<stopień>.
let STOPIEN = 3;
function dystynkcja(x, y, z) {
  const moff = STOPIEN === 'moff', n = moff ? 5 : STOPIEN, d = moff ? 1 : 1.22, sz = moff ? 0.4 : 0.5, c = LEWA * (moff ? 3.6 : 3.9);
  wez(pud(x - 6, y - c, z - 22.4, 0.95, (n - 1) * d / 2 + sz + 0.23, 1.75, 0.2), METAL);
  for (let k = 0; k < n; k++) {
    const yy = y - c - (k - (n - 1) / 2) * d;
    wez(pud(x - 6.45, yy, z - 23.25, 0.85, sz, 0.75, 0.15), moff ? KOSZULA : AKCENT); wez(pud(x - 6.45, yy, z - 21.5, 0.85, sz, 0.75, 0.15), moff ? (k < 3 ? AKCENT : PODESZWA) : KOSZULA);
  }
}
const LEWA = -1;                                         // strona lewej piersi (y prawo)
function plaszczOficera(x, y, z) {                       // długi biały płaszcz mundurowy: zapięcie z boku, szeroki pas z klamrą, stójka
  const a = abs(y), szew = 0.3 * dzwon(a - 4.6 + max(0, z - 12) * 0.05, 0.36) * (x > 0 ? 1 : 0.5) + (x > 0 && z < 7 ? 0.3 * dzwon(y - LEWA * 2.6, 0.36) : 0);
  wez(max(sm(korpus(x, y, z, 0.55) + faldy(x, y, z) * 0.45, rura(x, y, z + 1, 7.5 - z * 0.17, 9.9 - z * 0.22, 7.6, 1), 3), -7 - z) + szew * 0.8, KURTKA);
  wez(pud(hypot((x - 0.3) / 1.05, y) - 4.1 - (z - 28.6) * 0.04, 0, z - 30.8 - x * 0.1, 0.6, 1, 2.3, 0.45) + (x > 0 ? 0.3 * dzwon(y, 0.35) : 0), KURTKA);
  wez(rura(x, y, z - 8.2, 6.35, 8.6, 1.5, 0.4), PAS); wez(pud(x - 6.2, y, z - 8.2, 0.75, 3, 1.45, 0.3), METAL); wez(hypot((x - 6.9) * 1.4, y, z - 8.2) - 0.85, KLAPA);
  for (const r of [-1, 1]) { wez(pud(x - 2.9, y - r * 7.7, z - 8.2, 1.9, 1.6, 1.8, 0.4), METAL); for (const u of [5.9, 7]) wez(kap(x, y, z, [4.2 - (u - 5.9) * 0.6, r * u, 23.2], [3.4 - (u - 5.9) * 0.6, r * u, 25.6], 0.42, 0.42), CIEMNE); }
  dystynkcja(x, y, z);
}
// Krój cywilny. Każdy wariant ma własny obrys i detale szyte z tkaniny.
function tulowCywila(x, y, z, nr) {
  const a = abs(y), k = korpus(x, y, z, 0), przod = x > 0;
  if (nr === 1) {                                      // Wytarta, rozpięta kurtka z łatą i kieszeniami.
    TULOWIE.rozpieta(x, y, z);
    if (przod) {
      wez(pud(x - 5.7, y + 4.1, z - 11.6, 0.8, 1.8, 1.8, 0.4), KLAPA);
      wez(pud(x - 5.9, y + 4.1, z - 12.9, 0.65, 1.95, 0.5, 0.25), PAS);
    }
    wez(sx(k - 1.2, max(abs(z - 17.5) - 2.2, abs(y - 4.4) - 1.5, x + 3), 0.5), KLAPA);
  } else if (nr === 2) {                               // Kamizelka portowa na koszuli, taśmy i kieszenie.
    TULOWIE.koszula(x, y, z);
    wez(sx(k - 1.15, max(-1.5 - z, z - 25.8, a - 7.5 + max(0, z - 20) * 0.2), 0.6), KLAPA);
    wez(sx(k - 1.55, max(abs(a - 5.1) - 1.1, 21.5 - z, abs(x) - 5.4), 0.4), AKCENT);
    for (const r of [-1, 1]) {
      wez(pud(x - 5.8, y - r * 3.8, z - 10.1, 1.05, 2.1, 2.4, 0.5), KURTKA);
      wez(pud(x - 6, y - r * 3.8, z - 11.7, 1.1, 2.2, 0.65, 0.3), PAS);
    }
  } else if (nr === 3) {                               // Dopasowana tunika z ukośnym zapięciem.
    TULOWIE.tunika(x, y, z);
    if (przod) {
      wez(sx(k - 1.45, max(abs(y - (z - 15) * 0.22) - 0.42, 7 - z, z - 27), 0.3), AKCENT);
      wez(pud(x - 6.4, y - 3.8, z - 22.2, 0.65, 0.95, 1.05, 0.3), METAL);
    }
  } else if (nr === 4) {                               // Długa kamizelka handlarza z obszyciem.
    TULOWIE.tunika(x, y, z);
    const wyciecie = przod ? 1.7 + max(0, z - 13) * 0.11 - a : -10;
    wez(sx(max(sm(k - 1.2, rabek(x, y, z, -7.5, 7.2, 9.2), 2), -8 - z), wyciecie, 0.45), KLAPA);
    if (przod) wez(sx(k - 1.65, max(abs(a - 2.2 - max(0, z - 13) * 0.11) - 0.38, -5 - z, z - 25), 0.25), AKCENT);
    for (const r of [-1, 1]) wez(pud(x - 5.9, y - r * 5.3, z + 1.2, 0.9, 1.15, 2.1, 0.4), PAS);
  } else if (nr === 5) {                               // Kombinezon technika z karczkiem i kieszenią.
    TULOWIE.technik(x, y, z);
    if (przod) {
      wez(sx(k - 1.4, max(a - 3.1, 5 - z, z - 24), 0.5), KLAPA);
      for (const r of [-1, 1]) wez(sx(k - 1.7, max(abs(y - r * 4.7) - 0.7, 21 - z, z - 29), 0.3), PAS);
      wez(pud(x - 6.3, y, z - 18.5, 0.9, 2.5, 1.8, 0.4), KURTKA);
      wez(pud(x - 6.6, y, z - 20, 0.85, 2.6, 0.5, 0.25), AKCENT);
    }
  } else {                                             // Płaszcz podróżnika z wyższym kołnierzem i pasem.
    TULOWIE.kurtka(x, y, z);
    wez(max(sm(k - 1, rabek(x, y, z, -7.8, 7.4, 9.4), 2), -8.3 - z), KURTKA);
    wez(rura(x + 1.4, y, z - 28.5, 5.3, 5.7, 3.1, 1.1), KLAPA);
    if (przod) wez(sx(k - 1.6, max(abs(y - (z - 15) * 0.38) - 1.1, 1 - z, z - 27), 0.4), PAS);
    wez(rura(x, y, z - 3.2, 6.7, 9.1, 1.15, 0.4), PAS);
  }
}
function nogaCywila(nr) {
  const baza = noga(nr === 1 ? 0 : 1, 0);
  return (x, y, z) => {
    baza(x, y, z);
    if (nr === 1) {
      const t = sm(kap(x, y, z, [0, 0, -4], [0.2, 0, -23], 5.1, 4.5), kap(x, y, z, [0.2, 0, -23], [0, 0, -42], 4.5, 4.2), 2);
      wez(max(t + 0.2 * sin(z * 1.1 + y * 0.8), -42.2 - z), SPODNIE);
    } else {
      wez(pud(x + 0.4, y - 4.2, z + 13.2, 2.5, 0.9, 3.4, 0.5), KLAPA);
      wez(sx(el(x - 2.1, y, z + 22.5, 3.4, 3.8, 3.3), 1.3 - x, 0.5), KLAPA);
    }
  };
}
// Dopasowany stanik i zdobienia szat galowych.
function tulowGalowy(x, y, z, nr) {
  const b = max(korpus(x, y, z, 0.3) + faldy(x, y, z) * 0.45, -5 - z);
  wez(b, KURTKA);
  wez(sx(b - 0.35, abs(z - 2.5) - 1.1, 0.3), nr > 1 ? METAL : PAS);
  if (nr > 1) {
    kolnierz(x, y, z, 3.75, 28.5, nr === 3 ? 34 : 31.7, KLAPA);
    const linia = nr === 3 ? abs(abs(y) - (3.4 + (z - 4) * 0.13)) : abs(y) - (2 + (z - 5) * 0.11);
    wez(sx(b - 0.45, max(abs(linia) - 0.35, 5 - z, z - 27, -x), 0.25), METAL);
    for (let i = 0; i < nr + 1; i++) wez(el(x - 5.7, y, z - 8 - i * 4.5, 0.55, 0.8, 0.8), AKCENT);
  }
}
// Fałdy spływają z bioder. Powłoka jest związana z miednicą.
function miednicaGalowa(nr) {
  return (x, y, z) => {
    W.d = 1e9;
    const dl = [0, 17, 39, 43, 42][nr], t = max(0, min(1, -z / dl));
    const a = 6.1 + (nr === 1 ? 12 : 21) * t, b = 8.3 + (nr === 1 ? 10 : 18) * t;
    const kat = atan2(y / b, x / a), fald = (0.25 + 1.15 * t) * sin(kat * (nr === 1 ? 12 : 18));
    const bok = (hypot(x / a, y / b) - 1) * min(a, b) - fald;
    wez(max(abs(bok) - 0.48, -dl - z, z - 3), SPODNIE);
    if (nr > 1) wez(max(abs(bok - 0.23) - 0.5, abs(z + dl - 1.2) - 0.55, z - 3), METAL);
    wez(rura(x, y, z - 2.1, 6.2, 8.4, 1, 0.4), nr > 1 ? METAL : PAS);
  };
}
// Suknie mieszczańskie mają osobne długości, rozchylenie i obszycia.
function miednicaMieszczanska(nr) {
  return (x, y, z) => {
    W.d = 1e9;
    const dl = [0, 25, 33, 39][nr], t = max(0, min(1, -z / dl));
    const a = 6.1 + [0, 10, 15, 20][nr] * t ** 1.35, b = 8.3 + [0, 9, 14, 17][nr] * t ** 1.3;
    const kat = atan2(y / b, x / a), fald = (0.18 + t * (nr === 1 ? 0.6 : 1.2)) * sin(kat * (10 + nr * 2));
    const bok = (hypot(x / a, y / b) - 1) * min(a, b) - fald;
    wez(max(abs(bok) - 0.5, -dl - z, z - 3), SPODNIE);
    wez(max(abs(bok - 0.15) - 0.48, abs(z + dl - 1.3) - 0.45, z - 3), nr > 1 ? METAL : KLAPA);
    if (nr === 3) wez(max(abs(bok - 0.2) - 0.5, abs(z + dl * 0.72) - 0.6), KLAPA);
    wez(rura(x, y, z - 2.1, 6.2, 8.4, 1, 0.4), nr > 1 ? METAL : PAS);
  };
}
function tulowMieszczanski(x, y, z, nr) {
  const b = max(korpus(x, y, z, 0.35) + faldy(x, y, z) * 0.5, -5 - z);
  wez(b, KURTKA);
  wez(sx(b - 0.4, abs(z - 2.6) - 1, 0.3), nr > 1 ? METAL : PAS);
  // Kontrastowy karczek i pionowe szwy stanika.
  if (x > 0) {
    const linia = nr === 1 ? abs(y) - 4.1 : abs(y) - 2.4 - max(0, z - 8) * 0.14;
    wez(sx(b - 0.38, max(abs(linia) - 0.32, 5 - z, z - 25), 0.2), nr === 1 ? KLAPA : METAL);
    if (nr > 1) for (let i = 0; i < nr + 1; i++) guzik(x, y, z, 5.7, 0, 8 + i * 4.5, 0.48, AKCENT);
  }
  kolnierz(x, y, z, 3.75, 28.5, nr === 3 ? 33 : 31.7, KLAPA);
}
function garniturMieszczanski(x, y, z, nr) {
  const b = max(sm(korpus(x, y, z, 0.65) + faldy(x, y, z) * 0.55, rabek(x, y, z, nr === 3 ? -8 : -4, 6.8, 9), 2), (nr === 3 ? -8 : -4) - z);
  wez(b, KURTKA);
  const v = (z - 11) * (nr === 2 ? 0.35 : 0.43) - abs(y);
  if (x > 0) {
    wez(sx(b - 0.35, max(-v, 11 - z, z - 30), 0.35), KOSZULA);
    for (const s of [-1, 1]) {
      const q = abs(y * s - (z - 12) * 0.43 - 0.6);
      wez(sx(b - 0.65, max(q - (nr === 2 ? 1.35 : 0.9), 12 - z, z - 30), 0.4), KLAPA);
      wez(pud(x - 5.7, y - s * 4.4, z - 7.5, 0.7, 2, 0.65, 0.3), KLAPA);
    }
    for (let i = 0; i < 3; i++) guzik(x, y, z, 5.7, nr === 3 ? 1.5 : 0, 1.5 + i * 4.1, 0.5, METAL);
    if (nr > 1) wez(pud(x - 5.6, y + 4.7, z - 20, 0.7, 1.7, 0.65, 0.3), AKCENT);
  }
  kolnierz(x, y, z, 3.8, 28.4, 31.8, KLAPA);
}
const TULOWIE = {
  mieszS1(x, y, z) { tulowMieszczanski(x, y, z, 1); },
  mieszS2(x, y, z) { tulowMieszczanski(x, y, z, 2); },
  mieszS3(x, y, z) { tulowMieszczanski(x, y, z, 3); },
  mieszG1(x, y, z) { garniturMieszczanski(x, y, z, 1); },
  mieszG2(x, y, z) { garniturMieszczanski(x, y, z, 2); },
  mieszG3(x, y, z) { garniturMieszczanski(x, y, z, 3); },
  galowy1(x, y, z) { tulowGalowy(x, y, z, 1); },
  galowy2(x, y, z) { tulowGalowy(x, y, z, 2); },
  galowy3(x, y, z) { tulowGalowy(x, y, z, 3); },
  galowy4(x, y, z) { tulowGalowy(x, y, z, 4); },
  cywD(x, y, z) { tulowCywila(x, y, z, 1); },
  cywP(x, y, z) { tulowCywila(x, y, z, 2); },
  cywM(x, y, z) { tulowCywila(x, y, z, 3); },
  cywH(x, y, z) { tulowCywila(x, y, z, 4); },
  cywT(x, y, z) { tulowCywila(x, y, z, 5); },
  cywW(x, y, z) { tulowCywila(x, y, z, 6); },
  pancerzE1(x, y, z) { tulowSzturmowca(x, y, z, 1); },
  pancerzE2(x, y, z) { tulowSzturmowca(x, y, z, 2); },
  pancerzE3(x, y, z) { tulowSzturmowca(x, y, z, 3); },
  pancerzE4(x, y, z) { tulowSzturmowca(x, y, z, 4); },
  pancerzS(x, y, z) { tulowSzturmowca(x, y, z); },
  pancerzD(x, y, z) {                                    // napierśnik i pas pod nim ze złoconą krawędzią, bluza na zamek, pas z ładownicami
    const a = abs(y), k0 = korpusD(x, y, z, 0), b = korpusD(x, y, z, 0.35) + faldy(x, y, z) * 0.7, zam = x > 0 && a < 0.35 && z < 13.5, boki = sm(k0 - 1.3, el(x - 2.9, a - 3.1, z - 20.2, 4.1, 3.9, 3.9), 1.8);
    wez(max(sm(b, rura(x, y, z - 1.6, 5.2, 7.5, 1.8, 1.2), 3), 0 - z), zam ? METAL : KURTKA); kolnierz(x, y, z, 3.8, 28.2, 33, KURTKA);
    for (const u of [10.5, 17]) wez(sx(k0 - 0.75, max(abs(z - u) - 0.7, 3.5 - a), 0.25), CIEMNE);
    wez(sx(k0 - 1.75 - 0.5 * dzwon(a - 5.6, 1), max(abs(a - 5.4) - 0.7, 19 - z), 0.25), CIEMNE);
    plyta(x > 0 ? boki : k0 - 1.35, max(16.4 + (x > 0 ? a * 0.16 : 0) - z, z - 25.6 + max(0, 3.6 - a) * (x > 0 ? 0.75 : 0.2), a - 6.5 + max(0, z - 21) * 0.2), 0.5);
    plyta(k0 - 1.15, max(12.6 + (x > 0 ? a * 0.2 : 0) - z, z - 16 - a * 0.14, a - 6.6), 0.4);
    for (const r of [-1, 1]) { wez(el(x - 4.6, y - r * 4.9, z - 26.4, 0.9, 1.25, 1.25), METAL); if (x > 0) wez(kap(x, y, z, [5.9, 0, 22.4], [5.2, r * 3.3, 24.6], 0.3, 0.3), METAL); }
    wez(rura(x, y, z - 2.8, 5.95, 8.3, 1.2, 0.4), PAS); wez(pud(x - 5.95, y, z - 2.8, 0.7, 1.7, 1.4, 0.3), METAL);
    for (const r of [-1, 1]) for (const [f, u, g, w] of [[4.9, 4.9, 1.4, 1.6], [0.8, 8.3, 2, 1.3]]) { wez(pud(x - f, y - r * u, z - 1.3, g, w, 2.3, 0.6), KURTKA); wez(pud(x - f - 0.15, y - r * (u + 0.1), z - 3, g + 0.2, w + 0.2, 0.9, 0.4), KLAPA); wez(el(x - f - g - 0.1, y - r * u, z - 2.2, 0.4, 0.45, 0.45), METAL); }
  },
  koszula(x, y, z) {
    const b = korpus(x, y, z, 0.15) + faldy(x, y, z) * 1.3, li = x > 0 ? 0.22 * (1 - st(0.9, 1.2, abs(y))) : 0;
    wez(max(sm(b, rura(x, y, z - 2.6, 5.6, 7.8, 1.6, 1.2), 2), 0.6 - z) - li, li > 0.02 ? KLAPA : KURTKA); kolnierz(x, y, z, 3.75, 28.6, 31.8, KLAPA);
    for (const u of [7, 11.5, 16, 20.5, 25]) guzik(x, y, z, u < 10 ? 5.6 : u > 24 ? 5 : 6.35, 0, u, 0.5, AKCENT);
    wez(pud(x - 5.5, y + 4.2, z - 19, 0.75, 1.9, 2, 0.4), KLAPA);
  },
  kurtka(x, y, z) {
    const b = sm(korpus(x, y, z, 0.55) + faldy(x, y, z), rabek(x, y, z, -2.6, 6.5, 8.7), 2.2), zam = x > 0 ? dzwon(abs(y) - 0.75, 0.35) * 0.2 : 0;
    wez(max(b, -2.8 - z) - zam, x > 0 && abs(y) < 0.42 ? METAL : z > 23.4 && z < 24.1 ? KLAPA : KURTKA);
    wez(rura(x, y, z + 1.7, 7.5, 10.2, 1.35, 0.6) + 0.12 * sin(Math.atan2(y, x) * 40), KLAPA); kolnierz(x, y, z, 4, 28.8, 32.6, KLAPA);
    for (const r of [-4.4, 4.4]) { wez(pud(x - 5.3, y - r, z - 18.8, 1.1, 2, 2.3, 0.5), KURTKA); wez(pud(x - 5.5, y - r, z - 20.6, 1.2, 2.25, 0.75, 0.35), KLAPA); }
  },
  rozpieta(x, y, z) {
    const szer = 2.3 + max(0, 22 - z) * 0.035, wyc = x > 0 ? szer - abs(y) : -9;
    wez(korpus(x, y, z, 0.1) + faldy(x, y, z) * 0.7, KOSZULA); wez(max(pud(x - 5.4, y, z - 14, 0.75, 0.6, 12, 0.3), z - 27), KOSZULA);
    for (const u of [8, 13, 18, 23]) guzik(x, y, z, u > 22 ? 5.6 : u < 10 ? 5.5 : 6.1, 0, u, 0.42, METAL);
    wez(sx(max(sm(korpus(x, y, z, 0.9) + faldy(x, y, z), rabek(x, y, z, -3, 6.6, 8.8), 2.2), -3.4 - z), wyc, 0.6), KURTKA);
    if (x > 0) for (const r of [-1, 1]) { const q = y * r - szer - 0.9 - max(0, z - 14) * 0.05; wez(sx(max(korpus(x, y, z, 1.35), abs(q) - 1 - max(0, z - 19) * 0.12), max(z - 28.5, 9 - z), 0.5), KLAPA); }
    wez(sx(rura(x, y, z + 2.3, 7.6, 10.3, 1, 0.5), wyc, 0.4), KLAPA); kolnierz(x, y, z, 4.1, 28.4, 31.6, KLAPA);
  },
  mundur(x, y, z) {
    wez(max(sm(korpus(x, y, z, 0.5) + faldy(x, y, z) * 0.8, rabek(x, y, z, -5, 6.7, 8.9), 2.4), -5 - z) - (x > 0 ? 0.18 * st(0.2, 0.5, 0.9 - abs(y - 1.2)) : 0), KURTKA);
    wez(rura(x, y, z - 3.4, 7.1, 9.4, 1.45, 0.5), PAS); wez(pud(x - 7, y, z - 3.4, 0.7, 1.7, 1.5, 0.3), METAL); kolnierz(x, y, z, 4, 28.6, 32.8, KLAPA);
    wez(pud(x - 6, y - 4.2, z - 20.5, 0.8, 1.25, 1.6, 0.5), AKCENT); guzik(x, y, z, 6.8, 4.2, 20.6, 0.75, METAL);
    wez(pud(x - 5.6, y + 4.4, z - 20.8, 0.9, 2.1, 0.55, 0.3), KLAPA);
    for (const r of [-1, 1]) wez(pud(x + 0.4, y - r * 7, z - 30 + abs(y) * 0.06, 2.1, 2.7, 0.6, 0.4), KLAPA);
    for (const u of [8.5, 13, 17.5, 22]) guzik(x, y, z, u < 10 ? 6 : 6.7, 1.2, u, 0.5, METAL);
  },
  technik(x, y, z) {
    const b = max(sm(korpus(x, y, z, 0.45) + faldy(x, y, z) * 0.8, rabek(x, y, z, -4, 6.5, 8.7), 2.4), -4 - z), g = 22.2 + (x > 0 ? abs(y) * 0.12 : 0.6);
    wez(b - (z > g ? 0.3 : 0), z > g ? KLAPA : z > g - 0.7 || (x > 5 && abs(y) < 0.3) ? CIEMNE : KURTKA);
    wez(rura(x, y, z - 2.8, 7, 9.4, 1.2, 0.4), PAS); wez(pud(x - 6.9, y, z - 2.8, 0.6, 1.5, 1.3, 0.3), METAL); kolnierz(x, y, z, 3.9, 28.8, 32, KLAPA);
    wez(pud(x - 5.9, y - 4.2, z - 17.6, 0.8, 1.7, 1.4, 0.3), CIEMNE); wez(pud(x - 6.5, y - 4.2, z - 18, 0.4, 1.1, 0.4, 0.15), AKCENT);
    for (const r of [-6.4, 6.4]) wez(pud(x - 4, y - r * 1.06, z - 2.2, 2.1, 1.3, 2, 0.6), PAS);
  },
  tunika(x, y, z) {
    const sk = y + (z - 8) * 0.22, b = max(sm(korpus(x, y, z, 0.55) + faldy(x, y, z) * 1.5, rabek(x, y, z, -6, 6.9, 9.1) + 0.3 * sin(Math.atan2(y, x) * 11) * st(2, -5, z), 2.6), -6 - z);
    const v = x > 0 ? (z - 22.5) * 0.42 - abs(y - 0.3) : -9; wez(korpus(x, y, z, 0.1), KOSZULA); wez(sx(b, v, 0.5), KURTKA);
    if (x > 0) { wez(sx(max(korpus(x, y, z, 1.05), abs(sk + 0.4) - 0.8), max(z - 24, 5 - z), 0.4), KLAPA); for (const r of [-1, 1]) wez(sx(max(korpus(x, y, z, 1.05), abs(abs(y - 0.3) - (z - 22.5) * 0.42 - 0.6) - 0.75), max(23 - z, y * r < 0 ? 9 : z - 30.5), 0.4), KLAPA); }
    wez(rura(x, y, z - 4, 7.2, 9.4, 2.1, 0.8) + 0.14 * sin(z * 3.2), PAS); wez(pud(x - 7, y + 0.2, z - 4, 0.8, 1.6, 1.5, 0.4), METAL); wez(kap(x, y, z, [7.1, 3, 3], [7.4, 3.6, -6], 1, 0.7), PAS);
  },
  oficer(x, y, z) { plaszczOficera(x, y, z); },
  pancerzO(x, y, z) {                                    // na płaszczu kamizelka: płyta piersiowa z rowkami, z tyłu skrzynka
    plaszczOficera(x, y, z); const a = abs(y), k0 = korpus(x, y, z, 0.5), pacha = a - 6.1 - max(0, 21.5 - z) * 1.1;
    const rys = (d) => 0.5 * dzwon(d, 0.34);
    if (x > 0) {
      const piers = 18.4 + (a < 2.6 ? (2.6 - a) * 0.75 : (2.6 - a) * 0.3), r = z > piers ? rys(a) * 0.6 : rys(a - 3 - max(0, z - 15) * 0.5);
      wez(sx(k0 - 1.7 - 0.35 * st(0, 0.8, z - piers) + rys(z - piers) + r, max(12.8 - z, pacha, z - 26.2 - max(0, a - 2.4) * 0.8), 0.7), KLAPA);
    } else {
      wez(sx(k0 - 1.5, max(12.8 - z, pacha, z - 27.2), 0.7), KLAPA);
      const t = -x - 7.3 + abs(z - 20) * 0.04; wez(pud(t, y, z - 20.4, 1.1, 4.7, 4.1, 0.4), KLAPA); wez(max(pud(t - 1.1, y, z - 20.4, 0.45, 4.3, 3.7, 0.3), -pud(t - 1.3, y, z - 20.4, 0.9, 3.6, 3, 0.3)), CIEMNE);
      wez(abs(hypot(y + 1.6, z - 20.4) - 1.1) - 0.3 + max(0, abs(t - 1.1) - 0.4), CIEMNE); for (const u of [0.9, 2.4]) wez(pud(t - 1.1, y - u, z - 20.4, 0.45, 0.45, 1.7, 0.2), CIEMNE);
    }
    wez(sx(k0 - 1.75 + 0.2 * sin(z * 4 + x * 4), max(abs(a - 5.2) - 1.2, 25.2 - z), 0.3), CIEMNE);                         // szelki na barkach
    for (const u of [14.4, 17]) wez(sx(k0 - 2, max(abs(z - u) - 0.65, abs(x) - 2.6, 5 - a), 0.25), CIEMNE); dystynkcja(x - 0.9 - (STOPIEN === 'moff' ? 0.45 : 0), y, z);      // szersza tabliczka Moffa wychodzi nad wypukłość płyty
  },
  pancerz(x, y, z) {                                     // bluza bojowa, płyta na piersi i brzuchu, taśmy z klamrami, pas z ładownicami
    const k0 = korpus(x, y, z, 0), b = korpus(x, y, z, 0.4) + faldy(x, y, z), a = abs(y), rowki = (u) => abs(z - u) < 0.62 && a < 4.3 && abs(a % 1.75 - 0.87) < 0.72 ? 0.24 : 0;
    wez(max(sm(b, rura(x, y, z - 2.6, 5.8, 8, 1.8, 1.2), 2), 0.2 - z), KURTKA); kolnierz(x, y, z, 4.1, 28.4, 33, KURTKA); wez(pud(x - 4.2, y, z - 30.8, 0.6, 0.9, 0.7, 0.2), CIEMNE);
    for (const u of [8.5, 16.5]) wez(sx(k0 - 1.15, abs(z - u) - 0.75, 0.25), CIEMNE);
    wez(sx(sx(k0 - 1.35, abs(a - 4.7 - max(0, z - 24) * 0.12) - 0.85, 0.25), max(19 - z, -1.5 - x), 0.3), CIEMNE); for (const r of [-1, 1]) wez(pud(x - 5.4 + max(0, z - 25) * 0.5, y - r * 4.8, z - 25.6, 1.2, 1.15, 1, 0.3), METAL);
    if (x > 0) {
      const gor = max(abs(z - 21) - 4.4, a - 6.9 + abs(z - 19.5) * 0.28), dol = max(abs(z - 10.4) - 4.8, a - 5.6 + abs(z - 11.5) * 0.16);
      wez(sx(k0 - 1.9 - rowki(21) - rowki(19), gor, 0.8), KLAPA); wez(sx(k0 - 2.1 - rowki(12.4) - rowki(9.8) - rowki(7.4), dol, 0.8), KLAPA);
      for (const r of [-1, 1]) wez(pud(x - 5.1, y - r * 6.2, z - 14.8, 1.3, 1.05, 1.1, 0.3), METAL);
    } else wez(sx(k0 - 1.8, max(abs(z - 14) - 8, a - 6.4 + abs(z - 17) * 0.12), 0.9), KLAPA);
    wez(rura(x, y, z - 3.2, 6.6, 8.8, 1.35, 0.4), PAS); wez(pud(x - 6.6, y, z - 3.2, 0.7, 1.9, 1.5, 0.3), METAL);
    for (const r of [-1, 1]) for (const [f, u, g, w] of [[5.4, 5.2, 1.7, 1.75], [1.2, 9, 2.3, 1.5]]) { wez(pud(x - f, y - r * u, z - 1.5, g, w, 2.7, 0.6), KURTKA); wez(pud(x - f - 0.15, y - r * (u + 0.1), z - 3.6, g + 0.2, w + 0.2, 1, 0.4), KLAPA); wez(pud(x - f - g, y - r * u, z - 2.3, 0.35, 0.4, 1, 0.15), METAL); }
  },
  liberia(x, y, z) {                                     // dwurzędowa, z lamówką: dół, kołnierz i krawędź zapięcia
    const b = max(sm(korpus(x, y, z, 0.5) + faldy(x, y, z) * 0.6, rabek(x, y, z, -2.8, 6.4, 8.6), 2.2), -3 - z), lam = x > 0 && z > 4.5 && abs(y - 4.6 - max(0, z - 12) * 0.06) < 0.34;
    wez(b - (lam ? 0.2 : 0), lam ? KLAPA : KURTKA); wez(rura(x, y, z + 2.2, 7.5, 10.2, 0.75, 0.4), KLAPA); kolnierz(x, y, z, 4, 28.6, 32.4, KURTKA); wez(pud(hypot((x - 0.3) / 1.05, y) - 4.35, 0, z - 32.3 - x * 0.1, 0.6, 1, 0.4, 0.3), KLAPA);
    wez(rura(x, y, z - 3, 7.1, 9.4, 1.05, 0.4), PAS); wez(pud(x - 7, y, z - 3, 0.6, 1.4, 1.2, 0.3), METAL);
    for (const r of [-2.6, 2.6]) for (const u of [8, 12.5, 17, 21.5]) { const f = u < 10 ? 5.75 : u > 20 ? 6.1 : 6.35; wez(hypot((x - f) * 1.3, y - r, z - u) - 0.72, KLAPA); }
    for (const r of [-1, 1]) wez(pud(x + 0.4, y - r * 7.2, z - 30 + abs(y) * 0.06, 2, 2.5, 0.6, 0.4), KLAPA);
  },
  robocza(x, y, z) {                                     // kamizelka ostrzegawcza na koszuli: dwa pasy w koło i szelki
    const k = korpus(x, y, z, 0.9) + faldy(x, y, z) * 0.6, pas = (u) => abs(z - u) < 1.15, szel = abs(abs(y) - 4.4) < 0.95 && z > 13, wyc = x > 0 ? (z - 23) * 0.5 - abs(y) : (z - 28) * 1.2 - abs(y), od = pas(6) || pas(12) || szel;
    wez(korpus(x, y, z, 0.1) + faldy(x, y, z) * 0.6, KOSZULA); kolnierz(x, y, z, 3.75, 28.6, 31.6, KOSZULA);
    wez(sx(sx(max(sm(k, rabek(x, y, z, -2.4, 6.5, 8.7), 2.2), -2.6 - z) - (od ? 0.14 : 0), wyc, 0.4), abs(y) - 8.2 + max(0, z - 18) * 0.06, 0.5), x > 0 && abs(y) < 0.3 ? CIEMNE : od ? KLAPA : KURTKA);
    wez(pud(x - 5.9, y + 4.2, z - 17.4, 0.9, 0.9, 1.6, 0.3), CIEMNE);
  },
  kamizelka(x, y, z) {
    const v = x > 0 ? (z - 15.5) * 0.3 - abs(y) : -9; wez(korpus(x, y, z, 0.1) + faldy(x, y, z) * 0.6, KOSZULA);
    wez(sx(sx(max(sm(korpus(x, y, z, 0.75) + faldy(x, y, z) * 0.5, rabek(x, y, z, -2, 6.4, 8.6), 2), -2.2 - z + (x > 0 ? abs(abs(y) - 2.6) * 0.5 - 1 : 0)), v, 0.4), abs(y) - 8 + max(0, z - 18) * 0.06, 0.5), KURTKA);
    if (x > 0) for (const r of [-1, 1]) wez(sx(max(korpus(x, y, z, 1.15), abs(y * r - (z - 15.5) * 0.3 - 0.7) - 0.8), max(16 - z, z - 29), 0.4), KLAPA);
    for (const u of [2.5, 6, 9.5, 13]) guzik(x, y, z, u < 4 ? 7.1 : u < 8 ? 6.5 : 6.3 + (u - 8) * 0.07, 0, u, 0.5, METAL); kolnierz(x, y, z, 3.7, 28.6, 31.6, KOSZULA);
    wez(el(x - 4.6, y, z - 28.1, 0.9, 0.9, 0.8), AKCENT); for (const r of [-1, 1]) wez(el(x - 4.5, y - r * 1.8, z - 28.1, 0.6, 1.5, 1.1), AKCENT);
    for (const r of [-1, 1]) wez(pud(x - 5.6, y - r * 4, z - 8.5, 0.75, 1.7, 0.35, 0.2), KLAPA);
  },
  przemytnik(x, y, z) {                                 // krótka kamizelka z kieszeniami na rozpiętej koszuli; z tyłu rząd pięciu wąskich kieszonek
    const k = korpus(x, y, z, 0.15) + faldy(x, y, z) * 1.1, kv = korpus(x, y, z, 0.8) + faldy(x, y, z) * 0.5, ot = x > 0 ? 1.1 + (z - 12) * 0.2 - abs(y) : -9;
    wez(max(k, 0.6 - z), x > 2.5 && z > 23.4 && abs(y) < (z - 23.4) * 0.42 ? SKORA : KOSZULA); kolnierz(x, y, z, 3.75, 28.6, 31.2, KOSZULA);
    wez(sx(sx(max(kv, 3.2 - z), ot, 0.4), abs(y) - 8 + max(0, z - 18) * 0.06, 0.5), KURTKA);
    const kiesz = (u, h, w, hh, przod) => { const b = pud(0, y - u, z - h, 1, w, hh, 0.3), s = przod ? -x : x; wez(max(kv - 0.45, b, s), KURTKA); wez(max(kv - 0.7, pud(0, y - u, z - h - hh + 0.55, 1, w + 0.12, 0.6, 0.25), s), KLAPA); };
    for (const r of [-1, 1]) for (const [u, h, w, hh] of [[5.2, 21.3, 1.5, 1.9], [4.9, 15.4, 1.45, 1.5], [4.7, 9, 1.9, 2.4]]) kiesz(r * u, h, w, hh, 1);
    for (let i = -2; i <= 2; i++) kiesz(i * 2.25, 22.3, 0.9, 1.7, 0);
  },
};
// SZTURMOWIEC>>
// Szturmowiec: czarny kombinezon, białe płyty i hełm zamiast głowy. y rośnie na zewnątrz w ręce i nodze, w tułowiu i hełmie w prawo.
function helmSzturmowca(x, y, z) {
  W.d = 1e9; const a = abs(y);
  // Czasza przechodzi w szeroki dół, przód maski zwęża się ku szczęce.
  const czasza = el(x + 0.7, y, z - 1.8, 7.9, 7.2, 7.3), dol = el(x + 0.6, y, z + 3.4, 7.7, 7.5, 6.6), maska = el(x - 3.2, y, z + 4.2, 5.3, 5.2, 5.1);
  let s = sm(sm(czasza, dol, 2.4), maska, 1.8);
  const spod = -7.6 + (x > 2 ? -(x - 2) * 0.16 : (2 - x) * 0.12);
  s = sx(s, spod - z, 0.9);
  // Policzki: wgłębienie pod oczami, w którym siedzi kratka
  s = sx(s, 1.5 - hypot((x - 8.6) * 0.7, a * 0.42, (z + 3.3) * 1.15), 0.7);
  const szew = 0.16 * dzwon(z - 3.9 - max(0, -x) * 0.06, 0.3) * (x < 4.5 ? 1 : 0);
  wez(s + szew, KLAPA);
  // Czarny pas nad oczami, od skroni do skroni
  if (x > -1.5) wez(sx(s - 0.42, abs(z - 3.5 + a * 0.1 + max(0, a - 5.4) * 0.35) - 0.5, 0.35), CIEMNE);
  // Soczewki: opadają na zewnątrz
  const oz = z - 0.9, oko = max(abs(a - 3.15) - 2.4, oz - 1.75 + (a - 1) * 0.27, -1.35 - oz - (a - 1) * 0.1, 1.5 - x) * 0.9;
  wez(sx(s - 0.32, oko, 0.5), CIEMNE);
  // Nos i kratka ust: ciemny łuk z białymi żebrami
  if (x > 3) {
    wez(sx(s - 0.3, max(abs(y) - 0.75 - max(0, 0.6 - z) * 0.22, z - 1.6, -2.1 - z), 0.3), KLAPA);
    const luk = z + 3.2 + a * a * 0.115, us = max(abs(luk) - 1.1, a - 3.9); wez(sx(s - 0.3, us, 0.4), CIEMNE);
    if (a < 3.6) wez(sx(s - 0.6, max(us + 0.25, abs((a + 0.45) % 0.9 - 0.45) - 0.17), 0.12), METAL);
    wez(sx(s - 0.35, max(abs(luk + 1.85) - 0.5, a - 1.5), 0.2), KOSZULA);
  }
  // Filtry po bokach szczęki i środek między nimi
  wez(kap(x, a, z, [4.8, 3.5, -5.9], [7.3, 2.75, -6.5], 1.15, 1.02), KLAPA); wez(kap(x, a, z, [7.4, 2.72, -6.52], [8.2, 2.5, -6.7], 0.82, 0.78), CIEMNE);
  // Niebieskie paski na policzkach
  if (x > 0.2) for (let i = 0; i < 4; i++) wez(sx(s - 0.28, max(abs(a * 0.5 - x * 0.5 - 0.15 + i * 0.62) - 0.2, abs(z + 4.1 - i * 0.12) - 1.35, a < 4.3 ? 1 : -1), 0.25), AKCENT);
  // Uszy: obudowa z trzema szczelinami
  wez(sx(rura(x + 1, z + 0.4, a - 6.8, 2.1, 3.3, 1.35, 0.5), -9, 0.2), KLAPA); for (const u of [-1.5, 0, 1.5]) wez(pud(x + 1, a - 8.05, z + 0.4 - u, 1.15, 0.25, 0.28, 0.12), CIEMNE);
  // Szare trapezy na czole i z tyłu
  wez(sx(s - 0.34, max(abs(a - 4.1) - 0.95, abs(z - 5.1) - 0.65, 1 - x), 0.35), KOSZULA); wez(sx(s - 0.34, max(abs(a - 3.6) - 1.3, abs(z + 1.6) - 0.7, x + 3), 0.35), KOSZULA);
  wez(rura(x + 0.4, y, z + 8.6, 4.4, 4.2, 2.6, 0.8), KURTKA);
}
// Głowa droida śledczego DT-4 (Śledztwa): zaokrąglona skrzynka, jasny pas czoła, kratka szczęki, jedno duże oko z soczewką
// (AKCENT), mały czujnik z drugiej strony, ucho-przekaźnik i antena z czerwonym światłem. Te same osie co hełm szturmowca.
function helmElitarny(wariant) {
  return (x, y, z) => {
    helmSzturmowca(x, y, z);
    if (wariant === 1) {                                  // dowódca: krótki grzbiet na czaszy
      wez(kap(x, y, z, [-2.4, 0, 6.4], [-2.9, 0, 10.4], 0.72, 0.42), METAL);
      wez(kap(x, y, z, [-2.8, -0.15, 9.8], [-3.2, -0.15, 10.8], 0.35, 0.24), AKCENT);
    } else if (wariant === 2) {                           // liniowy: mocniejsza osłona czoła
      wez(pud(x + 1.4, y, z - 5.2, 0.4, 4.5, 0.36, 0.2), METAL);
    } else if (wariant === 3) {                           // zwiadowca: antena i boczny czujnik
      wez(kap(x, y, z, [-3.8, 4.8, 4.6], [-4.3, 4.8, 12.6], 0.24, 0.15), METAL);
      wez(el(x + 4.2, y + 5.3, z - 2.4, 0.62, 0.58, 0.7), AKCENT);
    } else if (wariant === 4) {                           // ciężki: dodatkowe filtry policzkowe
      for (const r of [-1, 1]) {
        wez(pud(x - 6.8, y - r * 4.4, z + 4.4, 1.25, 1.25, 1.7, 0.32), KLAPA);
        wez(rura(x - 7.9, y - r * 4.5, z + 4.4, 0.42, 0.42, 1.05, 0.16), METAL);
      }
    }
    // Zielony wizjer przejmuje barwę wyróżniającą dany wariant. Reszta czarnych szczelin zostaje ciemna.
    if (W.m === CIEMNE && x > 1.3 && abs(y) < 5.6 && z > -0.15 && z < 2.8) W.m = AKCENT;
  };
}
// Głowa droida śledczego DT-4 (Śledztwa): zaokrąglona skrzynka, jasny pas czoła, kratka szczęki, jedno duże oko z soczewką
// (AKCENT), mały czujnik z drugiej strony, ucho-przekaźnik i antena z czerwonym światłem. Te same osie co hełm szturmowca.
function helmDroida(x, y, z) {
  W.d = 1e9; const a = abs(y);
  const s = sm(pud(x + 0.2, y, z + 0.4, 6.4, 6.6, 6.2, 2.4), pud(x + 0.8, y, z + 6.6, 4.6, 4.8, 1.6, 1), 1.2);
  wez(s, KLAPA);
  wez(sx(s - 0.3, abs(z - 3.6) - 0.9, 0.3), KOSZULA);                                    // pas czoła
  wez(sx(s - 0.35, max(z + 2.6, -6.4 - z), 0.3), KURTKA);                                // szczęka
  if (x > 3) for (let i = -2; i <= 2; i++) wez(sx(s - 0.5, max(abs(y - i * 1.5) - 0.35, abs(z + 4.4) - 1.1), 0.15), CIEMNE);
  wez(rura(y + 2.2, z - 0.4, x - 6.2, 2.9, 2.9, 1.3, 0.4), CIEMNE);                       // oprawa oka
  wez(el(x - 7.2, y + 2.2, z - 0.4, 1, 2.1, 2.1), AKCENT);                               // soczewka
  wez(el(x - 6.6, y - 3.6, z - 1.4, 0.9, 0.9, 0.9), PAS);                                // mały czujnik
  wez(rura(x + 0.4, z, a - 6.9, 2.4, 2.4, 0.9, 0.3), CIEMNE);                            // przekaźniki po bokach
  wez(kap(x, y, z, [-0.6, -2.4, 7.6], [-1.2, -3, 15], 0.45, 0.3), METAL);                // antena
  wez(el(x + 1.2, y + 3, z - 15.4, 0.9, 0.9, 0.9), PAS);
  wez(rura(x + 0.4, y, z + 8.6, 3.6, 3.6, 2.6, 0.8), KURTKA);                            // szyja
}
// Głowa Ganda: wydłużona czaszka owada z grzbietem, dwoje wielkich oczu złożonych, żuwaczki i rurki oddechowe. Skóra = KLAPA.
function helmGanda(x, y, z) {
  W.d = 1e9; const a = abs(y);
  let s = sm(el(x - 0.5, y, z - 1, 6.2, 5.4, 7.4), el(x - 3.2, y, z + 3.6, 3.6, 3.4, 4.2), 2.4);
  s = sm(s, el(x + 2.6, y, z - 6, 4.2, 4.6, 2.4), 1.6);                                    // grzbiet czaszki
  wez(s + 0.15 * sin(z * 2.2 + x), KLAPA);
  for (const r of [-1, 1]) wez(el(x - 4.4, y - r * 3.6, z - 1.2, 2.4, 2.2, 2.6), CIEMNE);   // oczy złożone
  for (const r of [-1, 1]) wez(kap(x, y, z, [4.6, r * 1.6, -4.4], [6.6, r * 1.1, -6.6], 0.7, 0.4), KURTKA);   // żuwaczki
  for (const r of [-1, 1]) wez(kap(x, y, z, [3.6, r * 2.6, -3], [2.4, r * 5.2, -7.6], 0.6, 0.5), METAL);      // rurki
  wez(rura(x + 0.4, y, z + 8.6, 3.4, 3.4, 2.6, 0.8), KLAPA);
}
// Głowa Wookieego: futrzana, szeroka u dołu, wydłużony pysk, oczy w cieniu brwi, nos. Futro = KLAPA, ciemniejsze = KURTKA.
function helmWookiego(x, y, z) {
  W.d = 1e9; const a = abs(y);
  const f = 0.35 * sin(z * 3.1 + y * 2.3) * sin(x * 2.7 - z * 1.3);
  let s = sm(el(x + 0.6, y, z - 1.4, 7, 7, 7.6), el(x - 3.6, y, z + 2.4, 4.6, 4.4, 4.2), 2.6);
  s = sm(s, el(x + 0.4, y, z + 6, 6.4, 7.8, 4.4), 2.4);                                     // futro przechodzi w kark
  wez(s + f, KLAPA);
  wez(sx(s - 0.3 + f, abs(z + 3) - 2 + max(0, 2 - x) * 0.5, 0.5), KURTKA);                  // ciemniejszy pysk
  for (const r of [-1, 1]) wez(el(x - 6.2, y - r * 2.3, z - 1.4, 0.8, 1, 0.8), CIEMNE);     // oczy
  wez(el(x - 7.6, y, z + 2.2, 1.4, 1.6, 1), CIEMNE);                                       // nos
  wez(rura(x + 0.4, y, z + 8.6, 5, 5, 2.6, 1), KLAPA);
}
const helmN = (g) => (STROJE[g].helm === 1 ? 'helm' : STROJE[g].helm);      // siatka hełmu stroju (1: szturmowiec)
function tulowSzturmowca(x, y, z, wariant = 0) {
  const a = abs(y), k0 = korpus(x, y, z, 0), b = korpus(x, y, z, 0.1) + 0.12 * sin(z * 3.4) * dzwon(z - 12, 8);
  wez(max(sm(b, rura(x, y, z - 1.8, 5.5, 7.6, 2, 1.2), 2), 0 - z), KURTKA); wez(rura(x - 0.2, y, z - 30.6, 4.2, 4.1, 2.6, 0.6) + 0.14 * sin(z * 4), KURTKA);
  if (x > -1.2) {
    const piers = sm(k0 - 1.5, el(x - 2.6, a - 3.7, z - 20.8, 4.9, 4.3, 5), 2.2) + 0.22 * dzwon(a, 0.5) * st(26, 22, z);
    wez(sx(piers, max(14.9 + a * 0.06 - z, z - 27 + max(0, 4 - a) * 0.75, a - 7.5 + max(0, z - 21) * 0.28), 0.8), KLAPA);
    // Płyta brzucha z listwą przycisków
    wez(sx(k0 - 1.35, max(4.6 - z, z - 14.2 - a * 0.05, a - 6.6), 0.7), KLAPA);
    wez(pud(x - 6.15, y, z - 9.4, 0.75, 1.15, 3.7, 0.3), KOSZULA); for (let i = 0; i < 4; i++) wez(pud(x - 6.75, y, z - 7 - i * 1.6, 0.4, 0.62, 0.45, 0.15), i % 3 ? CIEMNE : AKCENT);
    wez(pud(x - 5.9, y + 3.4, z - 7.2, 0.8, 1.1, 1.1, 0.25), KOSZULA);
  } else {
    wez(sx(k0 - 1.6, max(13.6 - z, z - 27.4, a - 7.6 + max(0, z - 21) * 0.24), 0.8), KLAPA); wez(sx(k0 - 1.3, max(4.6 - z, z - 12.9, a - 6.6), 0.7), KLAPA);
    wez(max(abs(hypot(y, z - 18.6) - 1.5) - 0.3, k0 - 1.8, -k0 + 0.6), CIEMNE); for (const r of [-1, 1]) wez(sx(k0 - 1.78, max(abs(a - 3.6) - 0.35, abs(z - 18.6) - 2), 0.1), CIEMNE);
    wez(sx(k0 - 1.78, max(abs(z - 23.4) - 0.28, a - 4.6), 0.1), CIEMNE);
  }
  if (wariant === 1 && x > 0) {                         // dowódca: asymetryczna, szeroka płyta na lewym barku
    const naram = sx(el(x - 5.2, y - 5.1, z - 25.3, 3.8, 3.1, 2.2), max(abs(y - 5.1) - 3.2, z - 27.2), 0.35);
    wez(naram, KLAPA); wez(pud(x - 6.15, y - 5.2, z - 25.5, 0.22, 1.7, 0.42, 0.18), AKCENT);
  } else if (wariant === 2 && x > 0) {                  // żołnierz liniowy: dodatkowe nakładki na klatce
    wez(pud(x - 6.55, y, z - 20.6, 0.42, 5.1, 3.1, 0.35), KLAPA);
    for (const u of [18.2, 20.4, 22.6]) wez(pud(x - 7.02, y, z - u, 0.12, 4.4, 0.11, 0.08), CIEMNE);
  } else if (wariant === 3 && x > 0) {                  // zwiadowca: mały moduł łączności przy prawym barku
    wez(pud(x - 5.9, y + 5.7, z - 25.1, 1.35, 1.1, 1.35, 0.24), KURTKA);
    wez(pud(x - 7.18, y + 5.7, z - 25.1, 0.15, 0.62, 0.62, 0.12), METAL);
    wez(el(x - 7.28, y + 5.7, z - 25.1, 0.2, 0.3, 0.3), AKCENT);
  } else if (wariant === 4 && x > 0) {                  // ciężki: podwójny napierśnik i osłony barków
    wez(pud(x - 6.45, y, z - 21.3, 0.55, 5.4, 3.9, 0.45), KLAPA);
    for (const r of [-1, 1]) {
      wez(sx(el(x - 4.8, y - r * 5.9, z - 25.1, 3.9, 2.8, 2.8), max(abs(y - r * 5.9) - 2.8, z - 27.6), 0.35), KLAPA);
      wez(pud(x - 6.5, y - r * 5.7, z - 25.3, 0.18, 1.2, 0.4, 0.16), METAL);
    }
  }
  // Szelki na barkach, żebrowane
  wez(sx(k0 - 2.05 + 0.16 * sin(x * 3.6 + z * 1.2), max(abs(a - 5.1) - 1.15, 24.4 - z, abs(x) - 4.8), 0.3), KLAPA);
  // Pas: ładownice z przodu i po bokach, z tyłu detonator
  wez(rura(x, y, z - 2.7, 6.15, 8.35, 1.5, 0.4), PAS); for (const u of [-6, -3.6, -1.2, 1.2, 3.6, 6]) if (x > 0) wez(pud(x - 6.35 + abs(u) * abs(u) * 0.045, y - u, z - 2.7, 0.85, 1.02, 1.35, 0.25), PAS);
  wez(pud(x - 0.6, a - 8.3, z - 1.6, 1.7, 1, 2.3, 0.4), PAS);
  wez(kap(x, y, z, [-7.6, -3, 2.9], [-7.6, 3, 2.9], 1.25, 1.25), KOSZULA); for (const r of [-1, 1]) wez(kap(x, y, z, [-7.6, r * 2.6, 2.9], [-7.6, r * 3.5, 2.9], 1.42, 1.42), CIEMNE);
}
function miednicaSzturmowca(x, y, z) {
  W.d = 1e9; const a = abs(y), s = sm(el(x + 0.4, y, z + 0.6, 5.5, 7.4, 5.5), rura(x, y, z - 1, 5, 7, 2.6, 1.5), 2); wez(s, SPODNIE);
  wez(sx(s - 0.95, x > 0 ? max(a - 1.6 - max(0, z + 6) * 0.62, -6.6 - z) : max(a - 2.6 - max(0, z + 6) * 0.55, -6.2 - z), 0.6), KLAPA);
}
function rekaSzturmowca() {
  const zwykla = reka(0.9, 0, 0.35);
  return (x, y, z) => {
    zwykla(x, y, z); if (W.m === KLAPA || W.m === REKAW) W.m = KURTKA;
    const os = min(kap(x, y, z, [0, -0.3, 0], [-0.2, 0, -RAMIE], 3.7, 3.1), kap(x, y, z, [-0.2, 0, -RAMIE], [0, 0, -28.4], 3.1, 2.6));
    wez(sx(el(x, y - 0.1, z + 0.5, 4.8, 4.7, 5.5), max(-1.5 - y - z * 0.25, -4.9 - z, abs(x) - 4.9), 0.7), KLAPA);      // bark
    wez(sx(os - 1.05, max(-11.9 - z - max(0, y) * 0.15, z + 5.6), 0.5), KLAPA);                                             // ramię
    wez(sx(os - 1.1 - 0.35 * st(-23, -19.5, z), max(-27.6 - z, z + 19.4 - max(0, -x) * 0.35), 0.5), KLAPA); wez(sx(os - 1.3, abs(z + 27) - 0.55, 0.2), KLAPA);      // przedramię
    wez(el(x + 2.7, y, z + 15.9, 1.6, 2.1, 2.1), KLAPA);                                                                // łokieć
    wez(sx(el(x - 0.2, y - 0.5, z + 31.7, 2.2, 1.75, 2.4), 0.7 - y, 0.3), KLAPA);                                       // grzbiet dłoni
  };
}
function nogaSzturmowca(x, y, z) {
  W.d = 1e9; const udo = sm(kap(x, y, z, [0, 0, 0], [0.4, 0, -UDO], 4.7, 3.8), kap(x, y, z, [0.2, 0, -UDO], [0, 0, -42], 3.7, 3.2), 2);
  wez(max(sm(udo, el(x + 1, y, z + 28, 3.5, 3.6, 8), 2), -41 - z), SPODNIE);
  wez(sx(udo - 1.15 - 0.3 * st(-9, -4, z), max(-18.4 - z, z + 4.6 - max(-2, min(3, y)) * 0.55), 0.6), KLAPA); wez(sx(udo - 1.4, abs(z + 17.9) - 0.6, 0.2), KLAPA);      // udo
  wez(sx(el(x - 1.9, y, z + 22.6, 3.7, 3.9, 3.4), 1.6 - x, 0.5), KLAPA); wez(pud(x - 5.2, y, z + 22.6, 0.6, 2.1, 1.7, 0.4), KLAPA);                                    // kolano
  const lyd = sm(udo, el(x + 1, y, z + 29.5, 3.8, 3.8, 7), 2);
  wez(sx(lyd - 1.05 - 0.35 * st(1.2, 0, abs(y)) * st(1, 3, x), max(-40.2 - z, z + 26.2 - max(0, -x) * 0.25), 0.6), KLAPA); wez(sx(lyd - 1.3, abs(z + 39.5) - 0.6, 0.2), KLAPA);      // goleń
  const stopa = sm(sm(kap(x, y, z, [-2.2, 0, -45.4], [6.5, 0.5, -46], 3.1, 2.5), kap(x, y, z, [0, 0, -39], [0.2, 0, -45], 3.5, 3.4), 2.2), el(x - 5.5, y - 0.4, z + 45.9, 4, 3.1, 2.6), 1.2);
  wez(max(sx(stopa, -(z + 47.6), 0.3), z + 40) + 0.16 * dzwon(x - 3.2, 0.35), BUTY);
  wez(min(rura(x - 4.4, y - 0.4, z + 47.7, 5, 3.2, 0.85, 0.3), rura(x + 1.6, y, z + 47.5, 3.5, 3, 1.05, 0.3)), PODESZWA);
}
// <<SZTURMOWIEC
function reka(mankiet, naramiennik, ch = 0) {
  return (x, y, z) => {
    W.d = 1e9;
    const fa = 0.28 * sin(z * 1.8 + x * 0.8 + y * 0.6) * (dzwon(z + 16, 4) + 0.7 * dzwon(z + 26, 3)) + 0.16 * sin(z * 1.1 - y * 1.2) * dzwon(z + 5, 5);
    const s = sm(sm(kap(x, y, z, [0, -0.3, 0], [-0.2, 0, -RAMIE], 4, 3.3), kap(x, y, z, [-0.2, 0, -RAMIE], [0, 0, -28.4], 3.3, 2.75), 1.6), el(x, y + 1, z + 0.3, 4.3, 3.9, 4.4), 2);
    wez(max(s, -29.2 - z) + fa + ch, REKAW);
    wez(pud(hypot(x, y) - 2.75, 0, z + 28.2, 0.55, 1, mankiet, 0.35), KLAPA);
    if (naramiennik) wez(pud(y - 4, x, z + 5.5, 0.6, 1.7, 1.7, 0.4), AKCENT);
    // dłoń luźno zgięta, środek chwytu na -31,5
    let d = sm(el(x - 0.3, y, z + 31.8, 2.35, 1.5, 2.6), kap(x, y, z, [0, 0, -28], [0, 0, -31], 1.9, 1.7), 1);
    for (let i = 0; i < 4; i++) { const f = -1.5 + i * 1.05, r = 0.72 - abs(i - 1.4) * 0.05; d = sm(d, min(kap(x, y, z, [f, 0.2, -33.4], [f + 0.25, 0.1, -35.8], r, r), kap(x, y, z, [f + 0.25, 0.1, -35.8], [f + 0.3, -1.3, -37], r, r * 0.85)), 0.45); }
    d = sm(d, kap(x, y, z, [1.6, -0.4, -31.6], [2.9, -1, -34.6], 0.95, 0.75), 0.6); wez(d, DLONIE);
  };
}
// Rękaw pancerny: dwie łuski na barku, łokietnik i karwasz na taśmach. y rośnie na zewnątrz.
function rekaPancerna() {
  const zwykla = reka(1.1, 0);
  return (x, y, z) => {
    zwykla(x, y, z); if (W.m === KLAPA) W.m = REKAW; const os = min(kap(x, y, z, [0, -0.3, 0], [-0.2, 0, -RAMIE], 4, 3.3), kap(x, y, z, [-0.2, 0, -RAMIE], [0, 0, -28.4], 3.3, 2.75));
    const bark = el(x, y + 0.4, z + 0.4, 5.2, 5.1, 5.6); wez(sx(sx(bark, -1.2 - y - z * 0.25, 0.6), max(-3.6 - z, abs(x) - 4.4), 0.7), KLAPA); wez(sx(sx(os - 1.6, 0.6 - y, 0.5), max(abs(z + 5.6) - 2.9, abs(x) - 3.7), 0.6), KLAPA);
    wez(pud(x, y - 4.9, z + 5.4, 1.1, 0.8, 0.9, 0.3), CIEMNE); for (const u of [-10.4, -19.4, -25.2]) wez(sx(os - 0.65, abs(z - u) - 0.7, 0.2), CIEMNE);
    wez(sx(sx(os - 1.05, x + 0.7, 0.5), max(abs(z + 15.6) - 2.7, abs(y) - 2.6), 0.6), KLAPA); wez(sx(sx(os - 1.25, 0.2 - y, 0.5), max(abs(z + 22.6) - 4.6, abs(x) - 2.9 + abs(z + 22.6) * 0.1), 0.6), KLAPA);
  };
}
function rekaOficera() {                                  // naramiennik z dwóch łusek, taśma i karwasz dookoła przedramienia
  const zwykla = reka(1.1, 0);
  return (x, y, z) => {
    zwykla(x, y, z); if (W.m === KLAPA) W.m = DLONIE; const os = min(kap(x, y, z, [0, -0.3, 0], [-0.2, 0, -RAMIE], 4, 3.3), kap(x, y, z, [-0.2, 0, -RAMIE], [0, 0, -28.4], 3.3, 2.75));
    wez(sx(sx(el(x, y + 0.2, z + 0.6, 5.7, 5.6, 6.2), -1.6 - y - z * 0.3, 0.5), max(-4.6 - z - max(0, 2.5 - abs(x)) * 0.35, abs(x) - 5), 0.6) + 0.3 * dzwon(x, 0.4), KLAPA);
    wez(sx(os - 1.7 - 0.25 * st(1.5, 3, y), max(-0.6 - y, -10.6 - z + abs(x) * 0.55, z + 3.4, abs(x) - 4.6), 0.5), KLAPA); wez(sx(os - 0.6, abs(z + 11.4) - 0.8, 0.2), CIEMNE);
    wez(sx(os - 0.85 - 0.4 * st(0.8, 1.5, y) * st(2.1, 1.5, abs(x)), max(-27.6 - z, z + 17.2 + max(0, -y) * 0.3), 0.5) + (y < 0 ? 0.35 * dzwon(x, 0.4) : 0), KLAPA);
  };
}
function rekaDamska() {                                   // dwie łuski i karwasz ze złoconą krawędzią, złoty łokietnik
  const zwykla = reka(1.1, 0, 0.5);
  return (x, y, z) => {
    zwykla(x, y, z); if (W.m === KLAPA) W.m = REKAW; const os = min(kap(x, y, z, [0, -0.3, 0], [-0.2, 0, -RAMIE], 3.6, 2.9), kap(x, y, z, [-0.2, 0, -RAMIE], [0, 0, -28.4], 2.9, 2.4));
    plyta(el(x, y + 0.7, z + 0.2, 4.9, 4.9, 5.3), max(-1 - y - z * 0.3, -3.4 - z + abs(x) * 0.25, abs(x) - 4.5), 0.4); plyta(os - 1.75, max(0.4 - y, -8.2 - z + abs(x) * 0.5, z + 3.2, abs(x) - 3.8), 0.4);
    for (const u of [-10.6, -19.2, -25.4]) wez(sx(os - 0.65, abs(z - u) - 0.65, 0.2), CIEMNE); wez(el(x + 1.9, y, z + 15.8, 2.3, 2.6, 3), METAL);
    plyta(os - 1.2, max(0.1 - y, abs(z + 23) - 5 + abs(x) * 0.35, abs(x) - 3.1), 0.4);
  };
}
// Portret w tych samych współrzędnych co pozostałe głowy. Oś X biegnie do przodu.
function glowaPortretowa(p) {
  return (x, y, z) => {
    W.d = 1e9;
    const ce = p.cechy;
    if (ce) { y /= ce.szerokosc; z /= 1 + (ce.wysokosc - 1) * st(-11, -6, z); }
    const kobieta = p.plec === 'k', a = abs(y), b = p.szczeka, c = p.broda, n = p.nos, przes = p.asymetria;
    const yy = y - przes * 0.22, u = abs(yy), eye = u - (ce?.oczy || 0), ew = 1 + (ce?.oczy || 0) * 0.9;
    let s = sm(el(x + 0.9, y, z - 2, 6.7, 5.5, 6), el(x - 1.3, y, z + 2, 4.8, 4.5 * b, 6.1), 2);
    s = sm(s, el(x - 2.1, y, z + 3.8, 4.1, 4.05 * b, 3.8), 1.25);
    s = sm(s, el(x - 3.5, yy, z + 6.1, 2.2 * c, 2.25 * c, kobieta ? 1.55 : 1.7), 1.55);
    // Pionowy dołek i płytka bruzda na brodzie.
    if (!kobieta) s = sx(s, 0.28 - hypot((x - 6.22) * 1.4, yy * 1.8, (z + 6.35) * 0.65), 0.18);
    s = sm(s, kap(x, a, z, [2.4, 3.8 * b, -4.8], [3.7, 1.8, -6.2], kobieta ? 0.72 : 1.05, kobieta ? 0.88 : 1.15), 0.75);
    s = sm(s, kap(x, a, z, [3.6, 2.9 * b, kobieta ? -0.75 : -1.1], [1.6, 4 * b, -0.4], (kobieta ? 1.3 : 1.2) * p.policzki, 1), 1.1);
    s = sm(s, kap(x, a, z, [5.3, 0.6, 2.1], [4.5, 3.3, 1.9], kobieta ? 0.59 : 0.78, kobieta ? 0.48 : 0.58), 0.9);
    s = sx(s, 1.38 - hypot((x - 6.45) * 0.9, (eye - 2.2) * 0.8 / ew, z - 0.45), 0.85);
    s = sm(s, kap(x, yy, z, [5.65, 0, 1.25], [7.05 + (n - 1), 0, -1.55], 0.43, 0.72 * n), 0.68);
    s = sm(s, hypot(x - 6.25, u - 0.78 * n, z + 1.85) - 0.51, 0.48);
    s = sm(s, sx(el(x + 0.5, a - 5.45 * b, z + 0.3, 1.4, 0.75, 2), 0.55 - hypot(x - 0.1, a - 6.15 * b, z + 0.2), 0.4), 0.5);
    s = sm(s, kap(x, y, z, [-1.6, 0, -5], [-2, 0, -12], 3.1, 3.3), 2);
    s += st(3.5, 5, x) * 0.065 * (dzwon(z - 3.8 + y * y * 0.025, 0.16) + dzwon(z - 4.65 + y * y * 0.025, 0.15)) * dzwon(y, 3.3);
    s += st(4.5, 5.5, x) * 0.09 * dzwon(u - (1.1 + max(0, -z - 2) * 0.42), 0.23) * dzwon(z + 3.35, 1.2);
    const brew = x > 3.6 && u > 0.85 && u < 3.75 && abs(z - 2.4 + (u - 2.3) ** 2 * 0.14 + przes * yy * 0.06 - (ce?.brwi || 0) * (u - 2.3)) < (kobieta ? 0.29 : 0.39);
    wez(s, brew ? WLOSY : SKORA);
    const oko = hypot(x - 4.15, (eye - 2.15) / ew, z - 0.5) - 1.5;
    wez(oko, hypot(eye - 2.15, z - 0.47) < 0.32 ? CIEMNE : hypot(eye - 2.15, z - 0.47) < 0.62 ? AKCENT : OKO);
    wez(sx(hypot(x - 4.15, (eye - 2.15) / ew, z - 0.5) - 1.66, 1.12 - (eye - 2.2) ** 2 * 0.18 - z, 0.12), SKORA);
    wez(sx(hypot(x - 4.15, (eye - 2.15) / ew, z - 0.5) - 1.66, z + 0.22 + (eye - 2.2) ** 2 * 0.15, 0.12), SKORA);
    if (p.plec === 'k') {
      const powieka = 1.13 - (eye - 2.2) ** 2 * 0.18;
      wez(max(s - 0.09, abs(z - powieka) - 0.13, abs(eye - 2.25) - 1.25, 4.8 - x), CIEMNE);
    }
    const mz = z + 4.1 - przes * p.usmiech * yy * 0.34, mw = ce?.usta || 1;
    wez(sm(el(x - 6.27, yy, mz, 0.42, 1.65 * mw, kobieta ? 0.42 : 0.34), el(x - 6.25, yy, mz + 0.54, 0.38, 1.3 * mw, kobieta ? 0.39 : 0.32), 0.15), USTA);
    wez(max(s - 0.08, abs(mz - 0.26) - 0.12, abs(yy) - 1.48 * mw, 5.9 - x), CIEMNE);
    // Niewielka blizna po lewej stronie brody.
    if (p.plec !== 'k') wez(kap(x, y, z, [5.15, -1.45, -5.75], [5.1, -1.12, -6.7], 0.13, 0.09), USTA);
    // Faliste, zaczesane włosy z dłuższymi pasmami przy karku.
    const fala = 0.045 * sin(y * 4.2 + sin(x * 1.1) * 1.6 + z * 0.8) + 0.12 * sin(y * 1.5 + x * 0.7 + z * 0.5);
    const linia = 5.2 + (x - 6) * 0.83 - max(0, a - 3.9) * 0.85 + sin(y * p.przedzialek * 0.75) * 0.65 + y * 0.12;
    const fryz = ce?.fryzura || 'dlugie';
    if (['dlugie', 'falowane', 'bob', 'grzywka', 'kok', 'warkocz', 'afro'].includes(fryz)) {
      const fal = fryz === 'falowane' || fryz === 'warkocz';
      const ruch = fala + (fal ? 0.22 * sin(z * 1.7 + y * 2.5 + x) : 0);
      if (fryz === 'afro') {
        const lok = 0.45 * sin(x * 3.2 + sin(y * 3.5)) * cos(z * 3.6 - y * 2.2);
        wez(sx(el(x + 1.8, y, z - 2.0, 8.3, 7.5, 8.8) + lok, (linia - z - 1) * 0.7, 0.6), WLOSY);
        wez(sx(el(x + 4.8, y, z + 2.6, 4.6, 6.8, 8.5) + lok, x - 1.8, 0.6), WLOSY);
      } else {
      wez(sx(el(x + 1.3, y, z - 2.6, 7.3, 6.05, 6.5) + fala, (linia - z) * 0.74, 0.5), WLOSY);
      if (fryz === 'kok' || fryz === 'warkocz') {
        wez(sx(el(x + 3.8, y, z + 0.2, 4.0, 5.8, 6.8) + ruch, x - 1.2, 0.8), WLOSY);
        if (fryz === 'kok') wez(el(x + 7.4, y - 0.6, z - 7.0, 3.8, 3.7, 3.9) + ruch, WLOSY);
        else {
          wez(kap(x, y, z, [-4.8, -4.5, -3.2], [0.9, -5.7, -13.1], 0.83, 0.42) + ruch * 0.4, WLOSY);
          for (let i = 0; i < 7; i++) {
            const zz = -3.2 - i * 1.55, xx = -4.8 + i * 0.95, yy = -4.5 - i * 0.20;
            wez(el(x - xx, y - yy - (i % 2 ? 0.45 : -0.45), z - zz, 1.1 - i * 0.07, 1.15 - i * 0.07, 1.35) + ruch * 0.5, WLOSY);
          }
        }
      } else {
        const bob = fryz === 'bob' || fryz === 'grzywka', koniec = bob ? 0.72 : p.dlugosc;
        wez(sx(sm(el(x + 3.5, y, z + 1.5, 4.6, 6.45, 8.4 * koniec), el(x + 4.3, y, z + 6.6 * koniec, 3.2, 5.5, 5.1 * koniec), 2) + ruch, x - 1.2, 0.8), WLOSY);
        wez(kap(x, a, z, [3.1, 4.4, 5], [1.5, 5.55, -5.1 * koniec], 1.35, 0.86) + ruch, WLOSY);
        if (fryz === 'grzywka') wez(sx(el(x - 5.25, y, z - 3.65, 1.3, 4.3, 2.35) + ruch, 1.65 + y * 0.05 - z, 0.35), WLOSY);
      }
      }
    } else if (fryz === 'lyse') {
      wez(sx(el(x + 1.3, y, z - 2.6, 6.8, 5.65, 6.1), max(x + 1.6, z - 3.1), 0.7), WLOSY);
    } else {
      const loki = fryz === 'loki', zaczes = fryz === 'zaczes';
      const faktura = loki ? 0.32 * sin(y * 3.8 + sin(z * 2.8)) * cos(x * 3.5 - z * 2.4) + 0.18 * cos(z * 4.1 + y * 2.1) : fala * (zaczes ? 1.5 : 0.4);
      wez(sx(el(x + 1.1, y - (zaczes ? 0.45 : 0), z - (loki ? 3.0 : 2.35), loki ? 7.5 : 7.05, loki ? 6.6 : 5.75, loki ? 7.2 : zaczes ? 6.8 : 6.05) + faktura, (linia + (zaczes ? y * 0.38 : 0) - z) * 0.74, 0.45), WLOSY);
      wez(sx(el(x + 3.2, y, z + 0.5, 4.2, 5.9, 6.5) + faktura, x - 1.6, 0.5), WLOSY);
    }
    if (ce?.zarost) {
      const level = ce.zarost, granica = -3.5 + max(0, a - 1.6) * 0.50;
      const granicaFali = granica + 0.10 * sin(y * 12 + x * 4) + 0.08 * sin(y * 5 - z * 3);
      wez(max(s - (level === 1 ? 0.03 : 0.20), z - granicaFali, -8.1 - (level - 1) * 0.8 - z, 1.3 - x), level < 3 ? METAL : WLOSY);
      if (level >= 2) wez(kap(x, a, z, [6.45, 0.15, -3.25], [6.2, 1.8, -3.75], 0.28, 0.22), WLOSY);
      if (level === 3) wez(sm(el(x - 4.8, y, z + 7.1, 1.75, 3.45, 2.5), kap(x, a, z, [3.6, 3.8, -4.7], [4.3, 1.9, -8.1], 0.85, 1.2), 0.7) + fala * 1.5, WLOSY);
    }
  };
}
// Głowa: środek czaszki w zerze, szyja schodzi w kołnierz.
function glowa({ wlosy = 'krotkie', broda = 0, kobieta: kb = 0 }) {
  return (x, y, z) => {
    W.d = 1e9; const a = abs(y);
    let s = sm(el(x + 0.9, y, z - 2, 6.7, 5.5, 6), el(x - 1.3, y, z + 2, 4.8, 4.5 - kb * 0.35, 6.1), 2);
    s = sm(s, el(x - 3.5, y, z + 6.1, 2.2 - kb * 0.3, 2.2 - kb * 0.5, 1.7), 1.8); s = sm(s, kap(x, a, z, [3.6, 2.9, -1.1], [1.6, 4, -0.4], 1.2, 1), 1.4);
    s = sm(s, kap(x, a, z, [5.3, 0.6, 2], [4.5, 3.1, 1.9], 0.75 - kb * 0.2, 0.6), 1); s = sx(s, 1.35 - hypot((x - 6.5) * 0.9, (a - 2.2) * 0.8, z - 0.45), 0.9);
    s = sm(s, kap(x, a, z, [5.7, 0, 1.2], [7.1 - kb * 0.3, 0, -1.5], 0.45, 0.72), 0.7); s = sm(s, hypot(x - 6.2, a - 0.75, z + 1.85) - 0.5, 0.5);
    s = sm(s, sx(el(x + 0.5, a - 5.5, z + 0.3, 1.4, 0.75, 2), 0.55 - hypot(x - 0.1, a - 6.2, z + 0.2), 0.4), 0.5);
    s = sm(s, kap(x, y, z, [-1.6, 0, -5], [-2, 0, -12], 3.1 - kb * 0.4, 3.3 - kb * 0.3), 2);
    const brew = x > 3.6 && a > 0.9 && a < 3.7 && abs(z - 2.35 + (a - 2.4) * (a - 2.4) * 0.13) < 0.42 - kb * 0.14; wez(brew ? s - 0.1 : s, brew ? WLOSY : SKORA);
    wez(hypot(x - 4.15, a - 2.15, z - 0.5) - 1.5, hypot(a - 2.15, z - 0.45) < 0.62 ? CIEMNE : OKO);
    wez(sx(hypot(x - 4.15, a - 2.15, z - 0.5) - 1.66, 0.95 - (a - 2.2) * (a - 2.2) * 0.16 - z, 0.12), kb ? CIEMNE : SKORA);
    wez(sm(el(x - 5.55, y, z + 3.95, 0.75, 1.65, 0.36), el(x - 5.5, y, z + 4.6, 0.75, 1.3, 0.45), 0.18), USTA);
    const zm = 0.16 * sin(y * 4.2 + sin(x * 1.1) * 1.6 + z * 0.8) + 0.12 * sin(x * 2.3 + z * 1.7);
    if (wlosy !== 'lysy') {
      const gr = wlosy === 'krotkie' ? 0 : 0.35, linia = 5.3 + (x - 6) * 0.9 - (a > 4 ? (a - 4) * 0.8 : 0) + (wlosy === 'krotkie' ? 0.35 * sin(y * 1.1 + 0.6) : 0);
      wez(sx(el(x + 1.3, y, z - 2.6, 7.2 + gr, 6 + gr, 6.5 + gr) + zm, (linia - z) * 0.74, 0.5), WLOSY);
      if (wlosy === 'krotkie') wez(el(x - 3.1, y + 0.8, z - 6.6, 3, 3.8, 1.8) + zm, WLOSY);
      if (wlosy === 'dlugie') { wez(sx(sm(el(x + 3.2, y, z + 1.5, 4.6, 6.6, 8.4), el(x + 4, y, z + 8, 3.1, 5.6, 5.4), 2) + zm, x - 1.2, 0.8), WLOSY); wez(kap(x, a, z, [3.2, 4.4, 5], [1.6, 5.9, -5.5], 1.5, 0.9) + zm, WLOSY); }
      if (wlosy === 'kok') wez(hypot(x + 8, y, z - 3.4) - 2.9 + zm, WLOSY);
    } else wez(sx(sx(el(x + 1, y, z - 1.4, 6.95, 5.85, 5.4) + zm * 0.5, z - 2.4, 0.4), x - (z < -1 ? -0.8 : 1.2), 0.4), WLOSY);
    if (broda) wez(sx(sx(sm(el(x - 2.6, y, z + 5.6, 4.1, 4.5, 3.8 + broda * 0.5), kap(x, a, z, [5.9, 0.3, -2.95], [4.6, 2.6, -4.2], 0.6, 0.55), 0.7) + zm, 0.95 - hypot(x - 6, y * 0.5, z + 4.3), 0.3), z + 2.4 - (a > 3.4 ? 2.4 : 0), 0.4), WLOSY);
  };
}


// SHISTAVANEN>>
// Shistavanen: całe ciało z modelu (strój „shistavanen”): futro na rękach i karku, wilcze nogi z łapami, ogon, skórzana tunika bez rękawów z pasem z szarfy,
// karwasze, szerokie spodnie do pół łydki. Głowa wilka (glowaWilka) jest częścią stroju i obraca się z kośćmi głowy. Barwy futra z GLOWY.shistavanen.
const futro = (x, y, z) => 0.085 * sin(x * 4.1 + y * 3.3 + sin(z * 0.7) * 2) + 0.065 * sin(y * 5.3 - x * 2.9 + sin(z * 1.1 + x) * 2) + 0.045 * sin(z * 2.3 + x * 1.1 - y * 0.7);      // pasma futra biegną z góry na dół
TULOWIE.wilk = (x, y, z) => {
  const a = abs(y), f = futro(x, y, z), k = korpus(x, y, z, 0.1), t = korpus(x, y, z, 0.6) + faldy(x, y, z) * 1.2, v = x > 0 ? (16 + abs(y - 0.7) * 1.45 - z) * 0.7 : 9;
  wez(k + f * 0.9, SKORA);                                                                   // futro widać w dekolcie i przy pachach
  wez(max(t, -1 - z, -v, a - 9.3 + max(0, 24 - z) * 0.1), KURTKA);                           // tunika założona na zakładkę, bez rękawów
  wez(max(t - 0.22, abs(v) - 0.5, -x, z - 31), KLAPA); wez(max(t - 0.2, abs(a - 9.3 + max(0, 24 - z) * 0.1) - 0.45, 17 - z), KLAPA);      // lamówki dekoltu i pach
  wez(max(korpus(x, y, z, 1.25) + faldy(x, y, z) * 0.5 + 0.1 * sin(z * 5 + y * 1.3), abs(z - 4.2) - 1.9), PAS);                          // szarfa
  wez(el(x - 6.4, y + 2.6, z - 3.9, 1, 1.35, 1.15), PAS);                                     // węzeł i zwisające końce
  for (const [u, d] of [[2.2, 0], [3.4, 0.8]]) wez(pud(x - 6.3 + d * 0.3, y + u + (z - 2) * 0.06, z + 1.6 + d, 0.28, 0.65, 3.6 - d, 0.22), PAS);
};
function miednicaWilka(x, y, z) {
  W.d = 1e9; const a = abs(y), f = futro(x, y, z);
  wez(sm(el(x + 0.4, y, z + 0.6, 5.8, 7.6, 5.6), rura(x, y, z - 1, 5.3, 7.3, 2.6, 1.5), 2), SPODNIE);
  const r = 1 + max(0, 2 - z) * 0.045, q = (hypot((x + 0.3) / (6.4 * r), y / (8.4 * r)) - 1) * 6.5, dol = -10.5 - (x > 0 ? max(0, 2.6 - abs(y + 1.4)) * 1.3 : 0) + 0.45 * sin(y * 2.3 + x) + 0.3 * sin(y * 5.1 - x * 2.2);
  wez(sx(abs(q + 0.35) - 0.38 + 0.12 * sin(y * 1.7 + z * 0.9), max(z - 3, dol - z), 0.25), KURTKA);      // poły tuniki z postrzępionym brzegiem
  const A = [-5, 0, -1.5], B = [-8.6, 0.5, -10.5], C = [-9.2, 1.1, -21];                     // ogon: krzaczasty, ciemny na końcu
  wez(sm(kap(x, y, z, A, B, 1.5, 2.7), kap(x, y, z, B, C, 2.7, 0.5), 2) + f * 2 + 0.22 * sin(z * 3.1 + a * 4 + x * 2), z < -16 ? WLOSY : SKORA);
}
function nogaWilka(x, y, z) {
  W.d = 1e9; const f = futro(x, y, z), fa = 0.35 * sin(z * 1.5 + x * 0.8 + y * 0.6) * dzwon(z + 27, 5) + 0.25 * sin(z * 0.9 - x + y) * dzwon(z + 8, 7);
  const udo = sm(kap(x, y, z, [0, 0, 0], [0.4, 0, -UDO], 5.3, 4.7), kap(x, y, z, [0.4, 0, -UDO], [0.2, 0, -30], 4.7, 4.5), 2);
  wez(max(udo + fa, -31 - z), SPODNIE); wez(max(udo - 0.05 + 0.1 * sin(y * 3 + x * 2), abs(z + 30.2) - 0.9), KLAPA);      // podwinięta nogawka
  const H = [-2.4, 0, -39.6], S = [1.6, 0, -45.6];                                             // staw skokowy cofnięty, śródstopie, łapa
  let n = sm(kap(x, y, z, [0.2, 0, -25], H, 3.4, 2.2), kap(x, y, z, H, S, 2.1, 1.8), 1.2); n = sm(n, el(x - 3.8, y, z + 46.8, 3.1, 2.6, 1.5), 1.2);
  wez(max(n + f * 0.9, z + 28), z > -43 ? SKORA : WLOSY);
  for (const p of [-1.75, -0.6, 0.6, 1.75]) { wez(kap(x, y, z, [4.4, p, -47], [7, p * 1.15, -47.4], 0.85, 0.7) + f * 0.3, WLOSY); wez(kap(x, y, z, [7.1, p * 1.15, -47.3], [8.3, p * 1.2, -48.1], 0.38, 0.07), CIEMNE); }
}
function rekaWilka() {
  const zwykla = reka(1.2, 0);
  return (x, y, z) => {
    zwykla(x, y, z); W.d += futro(x, y, z) * (z > -28.5 ? 1 : 0.35); W.m = W.m === DLONIE ? WLOSY : SKORA;
    const os = kap(x, y, z, [-0.2, 0, -RAMIE], [0, 0, -28.4], 3.3, 2.75);
    wez(sx(os - 0.6, abs(z + 23.5) - 4.3, 0.3), PAS); for (const u of [-20, -27]) wez(sx(os - 0.8, abs(z - u) - 0.35, 0.15), KLAPA);      // karwasz na rzemieniach
    for (let i = 0; i < 4; i++) { const f = -1.5 + i * 1.05 + 0.3; wez(kap(x, y, z, [f, -1.2, -37], [f + 0.05, -2.2, -37.7], 0.33, 0.06), CIEMNE); }      // pazury
    wez(kap(x, y, z, [2.9, -1, -34.6], [3.4, -1.7, -35.6], 0.33, 0.06), CIEMNE);
  };
}
// <<SHISTAVANEN
// Głowa Shistavanena: szeroka czaszka, krótszy mocny pysk z nosem, wyszczerzone zęby i kły, uszy wilka, gęsta grzywa wokół twarzy i na karku. Materiały: SKORA futro, WLOSY ciemne futro,
// USTA jasne futro (spód pyska, wnętrze ucha), CIEMNE nos, wargi i źrenice, OKO bursztynowa tęczówka, AKCENT zęby. Środek czaszki w zerze, x przód, y prawo, z góra.
function glowaWilka() {
  const ucho = (x, a, z) => {                            // trójkątne ucho: stożek spłaszczony do płyty, wnętrze z przodu
    const B = [-0.8, 3.9, 4.6], T = [-2.2, 6.1, 10], o = jed(roz(T, B)), q = [x - B[0], a - B[1], z - B[2]], L = dlug(roz(T, B)), t = max(0, min(1, dot(q, o) / L)), r = 2.7 * (1 - t) ** 0.85 + 0.12;
    const n0 = [0.86, 0.5, 0], n = jed(add(n0, o, -dot(n0, o))), g = dot(q, n), w = add(q, n, -g), bok = dlug(add(w, o, -dot(w, o)));
    return [max(bok - r, abs(g) - 0.8 * (1 - t * 0.65), -dot(q, o) - 0.3, dot(q, o) - L), g, bok / r, t];
  };
  return (x, y, z) => {
    W.d = 1e9; const a = abs(y), f = futro(x, y, z);
    let s = sm(el(x + 0.8, y, z - 1.2, 6.6, 6, 5.8), el(x - 1.2, y, z + 2.2, 5.2, 5.5, 4.6), 2.2);
    s = sm(s, kap(x, a, z, [5.4, 2.4, 2.3], [3.8, 4.6, 1.8], 1.15, 0.9), 1.2);                // ciężkie łuki brwiowe
    const nosG = kap(x, y * 1.12, z, [3.4, 0, -0.3], [10.1, 0, -1.3], 3.3, 1.75), zuchwa = kap(x, y * 1.1, z, [2.6, 0, -3.6], [8.9, 0, -4.4], 2.4, 1.25);
    s = sm(s, sx(nosG, a * 0.5 + z - 1.9 + (x - 3) * 0.1, 0.8), 1.6); s = sm(s, zuchwa, 0.9);
    s = sm(s, kap(x, y, z, [-1.7, 0, -4.5], [-2.3, 0, -12], 3.6, 3.8), 2.2);               // szyja
    s = sx(s, 0.85 - hypot(x - 5.35, (a - 2.45) * 0.9, z - 0.9), 0.45);                    // oczodół
    const lw = -2.95 - (x - 5) * 0.09 + 0.25 * sin(x * 2.2), warga = x > 4.4 && abs(z - lw) < 0.34 && a < 2.7 - (x - 4.4) * 0.12;
    const spod = (z < -3.4 - (x - 4) * 0.06 && x > 2) || (x > 6.3 && a < 1.1 && z < -0.6), maska = x > 3.2 && a < 1.6 - (x - 3) * 0.05 && z > -1.4;
    const fu = s + f * (x > 6.5 ? 0.25 : 0.8);
    wez(warga ? fu - 0.08 : fu, warga ? CIEMNE : spod ? USTA : maska || z > 3.6 - x * 0.1 ? WLOSY : SKORA);
    wez(el(x - 10.55, y, z + 1.05, 1.15, 1.45, 0.95) - 0.03 * sin(a * 9), CIEMNE);             // nos
    for (let u = 5.4; u < 9.6; u += 0.75) { const yy = 2.45 - (u - 4.4) * 0.12 - 0.25, zz = -2.95 - (u - 5) * 0.09; for (const sg of [-1, 1]) wez(kap(x, y, z, [u, sg * yy, zz + 0.25], [u + 0.05, sg * yy * 1.02, zz - 0.35], 0.22, 0.05), AKCENT); }      // zęby
    for (const [k, d] of [[8.9, 1.35], [6.4, 1.95]]) for (const sg of [-1, 1]) wez(kap(x, y, z, [k, sg * d, -2.6], [k + 0.08, sg * d * 0.94, -4.1], 0.34, 0.05), AKCENT);      // kły
    const oc = [5.05, 2.5, 0.85], dv = jed([0.85, 0.5, 0.05]), v = [x - oc[0], a - oc[1], z - oc[2]], ds = dot(v, dv), bk = dlug(add(v, dv, -ds));
    wez(hypot(...v) - 0.78, ds > 0.45 && bk < 0.46 ? (bk < 0.2 ? CIEMNE : OKO) : CIEMNE);
    wez(sx(hypot(...v) - 0.92, z - oc[2] - 0.22 + (a - oc[1]) * 0.15, 0.15), WLOSY);          // powieka
    const [du, g, bok, t] = ucho(x, a, z), wn = g > 0.1 && bok < 0.7 && t < 0.85; wez(wn ? sx(du, 0.5 - g - (0.7 - bok) * 0.6, 0.2) : du + f * 0.4, wn ? USTA : WLOSY);
    const gr = sx(el(x + 1.6, y, z + 2.8, 6, 7.6 + 0.6 * st(-5, 3, -z), 7.2) + f * 1.7, max(x - 3.4 + (z + 2) * 0.32, z - 3.8 + max(0, x + 3) * 0.12), 0.8);
    wez(gr, z < -5 && x > -1 ? USTA : z > 0 || x < -3 ? WLOSY : SKORA);                       // grzywa wokół twarzy i na karku
  };
}

// ---------- Siatka z pola (surface nets) ----------
// wagi(z) → [kość a, kość b, waga b]. Wierzchołek: pozycja, normalna, zacienienie, materiał, kości.
function siatka(pole, [x0, x1, y0, y1, z0, z1], h, wagi, malowanie = null) {
  const nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1, nz = Math.ceil((z1 - z0) / h) + 1, D = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
  const F = (x, y, z) => { W.d = 1e9; pole(x, y, z); return W.d; };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const d = F(x0 + i * h, y0 + j * h, z0 + k * h); D[id(i, j, k)] = d;
    for (let sk = Math.floor(abs(d) / h * 0.45) - 1; sk > 0 && i + 1 < nx; sk--) { i++; D[id(i, j, k)] = d > 0 ? 1 : -1; }      // daleko od powierzchni wystarczy znak
  }
  const V = [], I = [], nr = new Int32Array(nx * ny * nz).fill(-1);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let c = 0; c < 8; c++) if (D[id(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))] < 0) m |= 1 << c;
    if (!m || m === 255) continue;
    let ax = 0, ay = 0, az = 0, n = 0;
    for (let c = 0; c < 8; c++) for (const o of [1, 2, 4]) if (!(c & o) && (m >> c & 1) !== (m >> (c | o) & 1)) {
      const a = D[id(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))], q = c | o, b = D[id(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))], t = a / (a - b);
      ax += (c & 1) + (o === 1 ? t : 0); ay += (c >> 1 & 1) + (o === 2 ? t : 0); az += (c >> 2) + (o === 4 ? t : 0); n++;
    }
    let p = [x0 + (i + ax / n) * h, y0 + (j + ay / n) * h, z0 + (k + az / n) * h]; const E = h * 0.35;
    const N = jed([F(p[0] + E, p[1], p[2]) - F(p[0] - E, p[1], p[2]), F(p[0], p[1] + E, p[2]) - F(p[0], p[1] - E, p[2]), F(p[0], p[1], p[2] + E) - F(p[0], p[1], p[2] - E)]);
    p = add(p, N, -max(-h * 0.5, min(h * 0.5, F(...p)))); F(...p); const mat = malowanie ? malowanie(p, W.m) : W.m;
    let ao = 1; for (const q of [0.8, 2, 4]) ao -= max(0, q - F(...add(p, N, q))) / q * 0.24;
    nr[id(i, j, k)] = V.length / 11; V.push(...p, ...N, ao, mat, ...wagi(p[2]));
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = D[id(i, j, k)] < 0;
    for (const [di, dj, dk, u, v] of [[1, 0, 0, [0, 1, 0], [0, 0, 1]], [0, 1, 0, [0, 0, 1], [1, 0, 0]], [0, 0, 1, [1, 0, 0], [0, 1, 0]]]) {
      if (a === D[id(i + di, j + dj, k + dk)] < 0) continue;
      const q = (s, t) => nr[id(i - u[0] * s - v[0] * t, j - u[1] * s - v[1] * t, k - u[2] * s - v[2] * t)], c = [q(0, 0), q(1, 0), q(1, 1), q(0, 1)]; if (min(...c) < 0) continue;
      I.push(c[0], c[1], c[2], c[0], c[2], c[3]);
    }
  }
  return { V: new Float32Array(V), I: new Uint32Array(I) };
}

const kamuflaz = (wariant) => (p, material) => {
  if (material !== KLAPA) return material;
  const [x, y, z] = p, q = wariant * 1.73;
  const n = sin(x * 0.46 + sin(y * 0.31 + z * 0.18 + q) * 1.65 + q) + 0.72 * sin(y * 0.63 - z * 0.28 + x * 0.17 - q * 1.4);
  return n > 1.13 ? AKCENT : n < -1.13 ? PODESZWA : material;
};
// ---------- Stroje z 13|12|16 ----------
const K = (r, g, b, s = 0.08) => [r / 255, g / 255, b / 255, s];
const REKAWICE = K(52, 46, 42, 0.25);
const STROJE = {
  mundur_ochrony: { nazwa: 'Mundur ochrony', kroj: 'mundur', buty: 1, gora: K(92, 96, 105), klapa: K(64, 67, 76), dol: K(38, 39, 45), but: K(26, 26, 30, 0.5), pas: K(24, 24, 28, 0.45), dlon: K(34, 34, 39, 0.3), akcent: K(214, 220, 228, 0.7) },
  kombinezon_mechanika: { nazwa: 'Mechanik', kroj: 'kurtka', buty: 1, gora: K(112, 120, 70), klapa: K(84, 90, 50), dol: K(76, 82, 98), but: K(42, 38, 38, 0.35), pas: K(110, 72, 42, 0.3), dlon: K(118, 80, 48, 0.2) },
  barman: { nazwa: 'Barman', kroj: 'kamizelka', buty: 0, gora: K(46, 47, 54, 0.12), klapa: K(30, 31, 36, 0.3), koszula: K(232, 232, 228), rekaw: 'koszula', dol: K(36, 37, 43), but: K(22, 22, 26, 0.6), pas: K(22, 22, 26, 0.4), dlon: K(205, 160, 128), gole: 1, akcent: K(30, 30, 34, 0.3) },
  krupier: { nazwa: 'Krupier', kroj: 'kamizelka', buty: 0, gora: K(206, 156, 52, 0.4), klapa: K(168, 120, 34, 0.45), koszula: K(46, 47, 53), rekaw: 'koszula', dol: K(36, 37, 43), but: K(22, 22, 26, 0.6), pas: K(22, 22, 26, 0.4), dlon: K(234, 232, 226), akcent: K(206, 156, 52, 0.4) },
  kurtka_technika: { nazwa: 'Technik', kroj: 'technik', buty: 1, gora: K(176, 180, 186), klapa: K(228, 172, 44), dol: K(48, 62, 112), but: K(30, 30, 35, 0.4), pas: K(38, 40, 48, 0.35), dlon: REKAWICE, akcent: K(90, 220, 190, 0.6), naramiennik: 1 },
  koszula_kremowa: { nazwa: 'Kremowa koszula', kroj: 'koszula', buty: 1, gora: K(226, 216, 186), klapa: K(206, 194, 162), dol: K(78, 56, 42), but: K(72, 46, 32, 0.4), pas: K(92, 58, 36, 0.35), dlon: REKAWICE, akcent: K(120, 96, 66, 0.3) },
  tunika_biala: { nazwa: 'Biała tunika', kroj: 'tunika', buty: 1, gora: K(226, 218, 196), klapa: K(204, 192, 164), koszula: K(170, 156, 130), dol: K(92, 70, 52), but: K(78, 54, 38, 0.35), pas: K(96, 64, 42, 0.3), dlon: K(76, 54, 40, 0.25) },
  kurtka_granatowa: { nazwa: 'Granatowa kurtka', kroj: 'rozpieta', buty: 1, gora: K(52, 88, 148), klapa: K(38, 64, 112), koszula: K(188, 182, 166), dol: K(172, 144, 102), but: K(88, 56, 36, 0.4), pas: K(82, 52, 34, 0.35), dlon: REKAWICE },
  kurtka_bordowa: { nazwa: 'Bordowa kurtka', kroj: 'kurtka', buty: 1, gora: K(138, 38, 42, 0.18), klapa: K(98, 26, 32, 0.18), dol: K(142, 146, 154), but: K(28, 28, 32, 0.5), pas: K(34, 32, 34, 0.4), dlon: REKAWICE },
  kurtka_oliwkowa: { nazwa: 'Oliwkowa kurtka', kroj: 'kurtka', buty: 1, gora: K(94, 102, 62), klapa: K(70, 76, 44), dol: K(86, 90, 106), but: K(84, 52, 36, 0.4), pas: K(70, 46, 32, 0.35), dlon: REKAWICE },
  kurtka_pomaranczowa: { nazwa: 'Pomarańczowa kurtka', kroj: 'kurtka', buty: 1, gora: K(222, 104, 34), klapa: K(168, 72, 24), dol: K(70, 80, 112), but: K(32, 32, 37, 0.45), pas: K(50, 44, 42, 0.35), dlon: REKAWICE },
  kurtka_rozpieta: { nazwa: 'Rozpięta kurtka', kroj: 'rozpieta', buty: 1, gora: K(150, 78, 46, 0.2), klapa: K(112, 54, 32, 0.2), koszula: K(202, 196, 180), dol: K(96, 78, 60), but: K(52, 38, 30, 0.45), pas: K(64, 44, 32, 0.35), dlon: REKAWICE },
  kurtka_rdzawa: { nazwa: 'Rdzawa kurtka', kroj: 'rozpieta', buty: 1, gora: K(146, 66, 40, 0.16), klapa: K(102, 44, 28, 0.16), koszula: K(62, 54, 50), dol: K(178, 152, 112), but: K(30, 29, 32, 0.45), pas: K(48, 38, 34, 0.35), dlon: REKAWICE },
  pancerz_peleryna: { nazwa: 'Pancerz z peleryną', kroj: 'pancerz', buty: 2, gora: K(190, 138, 152), klapa: K(214, 166, 179, 0.28), dol: K(186, 136, 149), but: K(184, 136, 148, 0.2), podeszwa: K(62, 60, 60, 0.2), pas: K(70, 70, 72, 0.3), dlon: K(48, 48, 51, 0.3), metal: K(92, 92, 95, 0.45), ciemne: K(72, 72, 74, 0.2), peleryna: K(226, 168, 186, 0.05) },
  pancerz_zlocony: { nazwa: 'Pancerz złocony', kroj: 'pancerzD', damski: 1, buty: 3, gora: K(206, 134, 152), klapa: K(226, 158, 176, 0.45), dol: K(206, 136, 152), but: K(204, 134, 150, 0.3), podeszwa: K(62, 58, 56, 0.2), pas: K(66, 64, 60, 0.3), dlon: K(48, 48, 51, 0.3), metal: K(204, 160, 78, 0.75), ciemne: K(72, 68, 66, 0.2), peleryna: K(232, 164, 184, 0.12), lamowka: K(206, 164, 88, 0.5), ksztalt: [64.5, 3.5] },
  mundur_bialy: { nazwa: 'Biały mundur', kroj: 'oficer', buty: 4, gora: K(226, 226, 222), klapa: K(30, 30, 33, 0.4), ciemne: K(62, 63, 66, 0.3), dol: K(34, 34, 38, 0.12), but: K(26, 26, 29, 0.6), podeszwa: K(18, 18, 20, 0.2), pas: K(30, 30, 33, 0.4), dlon: K(28, 28, 31, 0.4), akcent: K(196, 44, 40, 0.5), koszula: K(58, 112, 186, 0.5), metal: K(132, 134, 138, 0.5) },
  mundur_bialy_pancerz: { nazwa: 'Biały mundur z pancerzem', kroj: 'pancerzO', buty: 4, gora: K(226, 226, 222), klapa: K(82, 85, 89, 0.45), ciemne: K(48, 49, 52, 0.3), dol: K(34, 34, 38, 0.12), but: K(26, 26, 29, 0.6), podeszwa: K(18, 18, 20, 0.2), pas: K(30, 30, 33, 0.4), dlon: K(28, 28, 31, 0.4), akcent: K(196, 44, 40, 0.5), koszula: K(58, 112, 186, 0.5), metal: K(132, 134, 138, 0.5) },
  mundur_moffa: { nazwa: 'Mundur galowy Moffa', kroj: 'oficer', stopien: 'moff', zolte: K(222, 178, 42, 0.5), buty: 4, gora: K(86, 94, 72, 0.1), klapa: K(38, 39, 40, 0.4), ciemne: K(150, 152, 156, 0.55), dol: K(74, 81, 62, 0.1), but: K(22, 22, 24, 0.65), podeszwa: K(16, 16, 18, 0.2), pas: K(26, 26, 28, 0.45), dlon: K(26, 26, 28, 0.4), akcent: K(200, 46, 40, 0.5), koszula: K(52, 104, 188, 0.5), metal: K(112, 114, 118, 0.55) },
  pancerz_moffa: { nazwa: 'Pancerz taktyczny Moffa', kroj: 'pancerzO', stopien: 'moff', zolte: K(222, 178, 42, 0.5), buty: 4, gora: K(86, 94, 72, 0.1), klapa: K(56, 58, 61, 0.5), ciemne: K(34, 35, 37, 0.35), dol: K(74, 81, 62, 0.1), but: K(22, 22, 24, 0.65), podeszwa: K(16, 16, 18, 0.2), pas: K(26, 26, 28, 0.45), dlon: K(26, 26, 28, 0.4), akcent: K(200, 46, 40, 0.5), koszula: K(52, 104, 188, 0.5), metal: K(112, 114, 118, 0.55) },
  mundur_kapitana: { nazwa: 'Mundur galowy kapitana floty', kroj: 'oficer', buty: 4, gora: K(86, 94, 72, 0.1), klapa: K(38, 39, 40, 0.4), ciemne: K(150, 152, 156, 0.55), dol: K(74, 81, 62, 0.1), but: K(22, 22, 24, 0.65), podeszwa: K(16, 16, 18, 0.2), pas: K(26, 26, 28, 0.45), dlon: K(26, 26, 28, 0.4), akcent: K(200, 46, 40, 0.5), koszula: K(52, 104, 188, 0.5), metal: K(112, 114, 118, 0.55) },
  pancerz_kapitana: { nazwa: 'Pancerz taktyczny kapitana floty', kroj: 'pancerzO', buty: 4, gora: K(86, 94, 72, 0.1), klapa: K(56, 58, 61, 0.5), ciemne: K(34, 35, 37, 0.35), dol: K(74, 81, 62, 0.1), but: K(22, 22, 24, 0.65), podeszwa: K(16, 16, 18, 0.2), pas: K(26, 26, 28, 0.45), dlon: K(26, 26, 28, 0.4), akcent: K(200, 46, 40, 0.5), koszula: K(52, 104, 188, 0.5), metal: K(112, 114, 118, 0.55) },
  mundur_porucznika: { nazwa: 'Mundur galowy porucznika', kroj: 'oficer', stopien: 2, buty: 4, gora: K(86, 94, 72, 0.1), klapa: K(38, 39, 40, 0.4), ciemne: K(150, 152, 156, 0.55), dol: K(74, 81, 62, 0.1), but: K(22, 22, 24, 0.65), podeszwa: K(16, 16, 18, 0.2), pas: K(26, 26, 28, 0.45), dlon: K(26, 26, 28, 0.4), akcent: K(200, 46, 40, 0.5), koszula: K(52, 104, 188, 0.5), metal: K(112, 114, 118, 0.55) },
  pancerz_porucznika: { nazwa: 'Pancerz taktyczny porucznika', kroj: 'pancerzO', stopien: 2, buty: 4, gora: K(86, 94, 72, 0.1), klapa: K(56, 58, 61, 0.5), ciemne: K(34, 35, 37, 0.35), dol: K(74, 81, 62, 0.1), but: K(22, 22, 24, 0.65), podeszwa: K(16, 16, 18, 0.2), pas: K(26, 26, 28, 0.45), dlon: K(26, 26, 28, 0.4), akcent: K(200, 46, 40, 0.5), koszula: K(52, 104, 188, 0.5), metal: K(112, 114, 118, 0.55) },
  przemytnik: { nazwa: 'Kamizelka przemytnika', kroj: 'przemytnik', buty: 1, noga: 'nogaP', mied: 'miedP', gora: K(36, 36, 34, 0.12), klapa: K(46, 45, 42, 0.14), koszula: K(224, 216, 194, 0.1), rekaw: 'koszula', dol: K(30, 32, 44, 0.14), but: K(24, 24, 26, 0.55), podeszwa: K(16, 16, 18, 0.2), pas: K(108, 64, 40, 0.35), dlon: K(64, 42, 34, 0.3), akcent: K(124, 30, 36, 0.3), metal: K(150, 152, 156, 0.6), ciemne: K(30, 30, 32, 0.5) },
  shistavanen: { nazwa: 'Shistavanen', kroj: 'wilk', buty: 1, noga: 'nogaW', mied: 'miedW', reka: 'rekaW', glowaM: 'shistavanen', gora: K(146, 94, 56, 0.3), klapa: K(108, 66, 40, 0.3), koszula: K(156, 98, 56, 0.28), dol: K(132, 104, 72, 0.12), but: K(60, 50, 42, 0.1), pas: K(120, 82, 54, 0.3), dlon: K(60, 50, 42, 0.1), ciemne: K(28, 24, 22, 0.6), metal: K(150, 152, 156, 0.5) },
  szturmowiec: { nazwa: 'Szturmowiec', kroj: 'pancerzS', helm: 1, mied: 'miedS', buty: 5, gora: K(30, 31, 34, 0.25), klapa: K(236, 237, 238, 0.6), koszula: K(120, 124, 130, 0.4), dol: K(30, 31, 34, 0.25), but: K(232, 233, 234, 0.5), podeszwa: K(58, 59, 62, 0.2), pas: K(228, 229, 230, 0.5), dlon: K(28, 28, 31, 0.35), metal: K(92, 96, 102, 0.5), ciemne: K(16, 17, 20, 0.85), akcent: K(52, 84, 128, 0.4) },
  elita_dowodca: { nazwa: 'Elita: dowódca', kroj: 'pancerzE1', helm: 'helmE1', mied: 'miedE1', noga: 'nogaE1', reka: 'reka_pancerzE1', buty: 5, gora: K(35, 45, 32, 0.24), klapa: K(103, 120, 67, 0.42), koszula: K(48, 62, 39, 0.3), dol: K(35, 45, 32, 0.24), but: K(50, 55, 43, 0.34), podeszwa: K(112, 91, 56, 0.22), pas: K(44, 44, 35, 0.32), dlon: K(25, 32, 26, 0.3), metal: K(142, 148, 135, 0.55), ciemne: K(14, 20, 17, 0.82), akcent: K(151, 174, 61, 0.48) },
  elita_liniowy: { nazwa: 'Elita: szturmowiec', kroj: 'pancerzE2', helm: 'helmE2', mied: 'miedE2', noga: 'nogaE2', reka: 'reka_pancerzE2', buty: 5, gora: K(36, 47, 33, 0.22), klapa: K(112, 128, 68, 0.43), koszula: K(50, 65, 40, 0.3), dol: K(36, 47, 33, 0.22), but: K(51, 56, 44, 0.34), podeszwa: K(117, 92, 57, 0.22), pas: K(46, 46, 36, 0.32), dlon: K(25, 32, 26, 0.3), metal: K(146, 151, 139, 0.55), ciemne: K(14, 20, 17, 0.82), akcent: K(173, 183, 70, 0.5) },
  elita_zwiadowca: { nazwa: 'Elita: zwiadowca', kroj: 'pancerzE3', helm: 'helmE3', mied: 'miedE3', noga: 'nogaE3', reka: 'reka_pancerzE3', buty: 5, gora: K(30, 43, 35, 0.22), klapa: K(91, 116, 68, 0.4), koszula: K(41, 58, 43, 0.3), dol: K(30, 43, 35, 0.22), but: K(44, 52, 43, 0.34), podeszwa: K(105, 84, 53, 0.22), pas: K(39, 43, 37, 0.32), dlon: K(23, 31, 27, 0.3), metal: K(135, 146, 137, 0.55), ciemne: K(12, 19, 17, 0.82), akcent: K(92, 179, 126, 0.5) },
  elita_ciezki: { nazwa: 'Elita: ciężki', kroj: 'pancerzE4', helm: 'helmE4', mied: 'miedE4', noga: 'nogaE4', reka: 'reka_pancerzE4', buty: 5, gora: K(32, 42, 30, 0.22), klapa: K(82, 101, 57, 0.44), koszula: K(43, 56, 35, 0.3), dol: K(32, 42, 30, 0.22), but: K(46, 51, 40, 0.34), podeszwa: K(111, 84, 49, 0.22), pas: K(40, 41, 33, 0.34), dlon: K(24, 30, 23, 0.3), metal: K(141, 146, 132, 0.55), ciemne: K(13, 19, 15, 0.82), akcent: K(168, 160, 62, 0.5) },
  droid_dt4: { nazwa: 'Droid DT-4', kroj: 'pancerzS', helm: 'helmD', mied: 'miedS', buty: 5, gora: K(38, 43, 49, 0.35), klapa: K(108, 119, 130, 0.65), koszula: K(150, 162, 172, 0.6), dol: K(38, 43, 49, 0.35), but: K(70, 80, 90, 0.55), podeszwa: K(26, 30, 34, 0.2), pas: K(200, 112, 40, 0.6), dlon: K(42, 49, 55, 0.5), metal: K(141, 153, 164, 0.7), ciemne: K(11, 16, 18, 0.85), akcent: K(111, 224, 122, 0.9) },
  droid_zloty: { nazwa: 'Droid recepcji', kroj: 'pancerzS', helm: 'helmD', mied: 'miedS', buty: 5, gora: K(70, 62, 44, 0.35), klapa: K(154, 138, 106, 0.7), koszula: K(200, 184, 138, 0.6), dol: K(70, 62, 44, 0.35), but: K(110, 98, 72, 0.55), podeszwa: K(40, 34, 26, 0.2), pas: K(242, 184, 75, 0.6), dlon: K(70, 62, 44, 0.5), metal: K(200, 184, 138, 0.7), ciemne: K(18, 14, 10, 0.85), akcent: K(242, 184, 75, 0.9) },
  gand: { nazwa: 'Gand', kroj: 'kurtka', helm: 'helmG', buty: 1, gora: K(84, 78, 66, 0.1), klapa: K(128, 130, 108, 0.25), koszula: K(150, 140, 110, 0.1), dol: K(70, 64, 54, 0.1), but: K(44, 38, 30, 0.3), podeszwa: K(30, 26, 22, 0.2), pas: K(60, 44, 30, 0.3), dlon: K(118, 120, 100, 0.2), metal: K(120, 124, 128, 0.6), ciemne: K(20, 26, 22, 0.8), akcent: K(140, 150, 120, 0.3) },
  wookiee: { nazwa: 'Wookiee', kroj: 'tunika', helm: 'helmW', buty: 0, gora: K(92, 64, 40, 0.05), klapa: K(110, 76, 46, 0.05), koszula: K(96, 68, 42, 0.05), dol: K(98, 68, 42, 0.05), but: K(80, 56, 36, 0.05), podeszwa: K(60, 42, 28, 0.1), pas: K(70, 50, 34, 0.3), dlon: K(92, 64, 40, 0.05), metal: K(150, 150, 140, 0.6), ciemne: K(20, 14, 10, 0.6), akcent: K(70, 50, 34, 0.3) },
  blekitna: { nazwa: 'Błękitny strój', kroj: 'koszula', buty: 1, gora: K(112, 160, 190), klapa: K(84, 130, 162), dol: K(206, 200, 188), but: K(66, 48, 40, 0.4), pas: K(96, 66, 44, 0.3), dlon: K(205, 160, 128), gole: 1, akcent: K(222, 232, 238, 0.4) },
  ciemna: { nazwa: 'Ciemny strój', kroj: 'rozpieta', buty: 1, gora: K(46, 52, 68, 0.2), klapa: K(33, 38, 50, 0.25), koszula: K(138, 144, 152), dol: K(198, 182, 148), but: K(92, 62, 40, 0.4), pas: K(72, 48, 32, 0.35), dlon: K(205, 160, 128), gole: 1 },
  jasna: { nazwa: 'Jasny strój', kroj: 'koszula', buty: 0, gora: K(222, 214, 196), klapa: K(200, 190, 168), dol: K(50, 54, 62), but: K(28, 28, 32, 0.55), pas: K(112, 74, 44, 0.35), dlon: K(205, 160, 128), gole: 1, akcent: K(132, 112, 84, 0.3) },
  liberia: { nazwa: 'Liberia', kroj: 'liberia', buty: 0, gora: K(132, 32, 38, 0.16), klapa: K(210, 168, 82, 0.6), dol: K(122, 126, 134), but: K(24, 22, 24, 0.65), pas: K(40, 34, 34, 0.4), dlon: K(205, 160, 128), gole: 1 },
  recepcja: { nazwa: 'Strój recepcji', kroj: 'liberia', buty: 0, gora: K(38, 58, 98, 0.16), klapa: K(206, 210, 216, 0.65), dol: K(54, 58, 70), but: K(22, 22, 26, 0.65), pas: K(168, 172, 180, 0.5), dlon: K(205, 160, 128), gole: 1 },
  robocza: { nazwa: 'Strój roboczy', kroj: 'robocza', buty: 1, gora: K(222, 110, 32), klapa: K(228, 222, 184, 0.4), koszula: K(146, 150, 155), rekaw: 'koszula', dol: K(58, 88, 128), but: K(56, 52, 50, 0.3), pas: K(46, 44, 46, 0.3), dlon: K(205, 160, 128), gole: 1 },
};
Object.assign(STROJE, {
  suknia_herbaciana: { nazwa: 'Suknia herbaciana', kroj: 'mieszS1', mied: 'miedMiesz1', damski: 1, buty: 0, gora: K(155, 91, 63, 0.22), dol: K(155, 91, 63, 0.22), klapa: K(202, 151, 110), pas: K(100, 65, 47), but: K(91, 55, 37), dlon: K(205, 160, 128), gole: 1 },
  suknia_aksamitna: { nazwa: 'Suknia aksamitna', kroj: 'mieszS2', mied: 'miedMiesz2', damski: 1, buty: 0, gora: K(91, 34, 75, 0.25), dol: K(91, 34, 75, 0.25), klapa: K(148, 72, 111), pas: K(94, 60, 53), but: K(60, 30, 52), dlon: K(205, 160, 128), metal: K(192, 154, 91, 0.7), gole: 1 },
  suknia_plisowana: { nazwa: 'Suknia z plisowaną spódnicą', kroj: 'mieszS3', mied: 'miedMiesz3', damski: 1, buty: 0, gora: K(29, 100, 95, 0.42), dol: K(29, 100, 95, 0.42), klapa: K(62, 145, 128), pas: K(72, 90, 77), but: K(34, 63, 57), dlon: K(205, 160, 128), metal: K(211, 176, 101, 0.8), gole: 1 },
  garnitur_kupca: { nazwa: 'Garnitur kupca', kroj: 'mieszG1', buty: 0, gora: K(83, 60, 43), dol: K(75, 53, 38), klapa: K(108, 78, 54), koszula: K(222, 209, 181), pas: K(71, 48, 34), but: K(64, 41, 28, 0.5), dlon: K(205, 160, 128), metal: K(168, 129, 72, 0.6), gole: 1 },
  garnitur_aksamitny: { nazwa: 'Garnitur aksamitny', kroj: 'mieszG2', buty: 0, gora: K(50, 37, 76, 0.28), dol: K(40, 35, 57), klapa: K(86, 62, 112, 0.32), koszula: K(224, 216, 202), pas: K(48, 37, 51), but: K(33, 27, 38, 0.6), dlon: K(205, 160, 128), metal: K(188, 157, 97, 0.7), akcent: K(143, 79, 120), gole: 1 },
  garnitur_szyty: { nazwa: 'Garnitur szyty na miarę', kroj: 'mieszG3', buty: 0, gora: K(36, 65, 83, 0.25), dol: K(31, 54, 72), klapa: K(57, 91, 110, 0.35), koszula: K(226, 217, 193), pas: K(39, 43, 48), but: K(29, 32, 38, 0.6), dlon: K(205, 160, 128), metal: K(195, 164, 104, 0.75), akcent: K(156, 80, 57), gole: 1 },
  suknia_mieszczanki: { nazwa: 'Suknia bogatej mieszczanki', kroj: 'galowy1', mied: 'miedSuk1', damski: 1, buty: 0, gora: K(104, 49, 88, 0.3), dol: K(104, 49, 88, 0.3), klapa: K(148, 79, 114, 0.3), pas: K(110, 75, 58), but: K(70, 38, 58), dlon: K(205, 160, 128), metal: K(190, 151, 92, 0.6), gole: 1 },
  suknia_balowa: { nazwa: 'Ekskluzywna suknia balowa', kroj: 'galowy2', mied: 'miedSuk2', damski: 1, buty: 0, gora: K(35, 83, 135, 0.5), dol: K(35, 83, 135, 0.5), klapa: K(83, 132, 180, 0.4), pas: K(74, 95, 140), but: K(33, 54, 92), dlon: K(205, 160, 128), metal: K(210, 192, 139, 0.75), gole: 1 },
  szata_senatorska: { nazwa: 'Uroczysty strój senatora', kroj: 'galowy3', mied: 'miedSuk3', buty: 0, gora: K(112, 34, 46, 0.3), dol: K(112, 34, 46, 0.3), klapa: K(160, 68, 61), pas: K(90, 60, 42), but: K(48, 34, 30), dlon: K(170, 126, 96), metal: K(210, 170, 92, 0.8), gole: 1 },
  kreacja_historyczna: { nazwa: 'Kreacja historyczna', kroj: 'galowy4', mied: 'miedSuk4', damski: 1, buty: 0, gora: K(39, 68, 69, 0.5), dol: K(39, 68, 69, 0.5), klapa: K(78, 123, 112, 0.5), pas: K(80, 65, 40), but: K(38, 50, 45), dlon: K(205, 160, 128), metal: K(220, 184, 104, 0.85), akcent: K(75, 192, 168, 0.8), gole: 1 },
});
// Trzy zestawy barw dla każdego kroju. Wszystkie korzystają z tych samych siatek.
const CYWILNE_PALETY = [
  ['cywil_dolne', 'Mieszkaniec dolnych poziomów', 'cywD', 'nogaCyw1', 0, false, [[133, 100, 68], [76, 91, 103], [142, 70, 45]]],
  ['cywil_port', 'Pracownik portu', 'cywP', 'nogaCyw2', 1, true, [[160, 126, 67], [66, 104, 126], [167, 82, 42]]],
  ['cywil_mieszczanin', 'Mieszczanin', 'cywM', '', 0, false, [[172, 142, 92], [69, 92, 119], [141, 65, 50]]],
  ['cywil_handlarz', 'Handlarz targowy', 'cywH', '', 0, true, [[177, 130, 65], [61, 110, 117], [163, 72, 48]]],
  ['cywil_technik', 'Technik cywilny', 'cywT', 'nogaCyw2', 1, false, [[153, 113, 56], [65, 97, 120], [153, 70, 43]]],
  ['cywil_podroznik', 'Podróżnik', 'cywW', '', 1, false, [[154, 122, 76], [73, 91, 105], [138, 72, 47]]],
];
const BARWY_CYWILNE = ['piaskowy', 'stalowy', 'rdzawy'];
for (const [id, nazwa, kroj, noga, buty, kamizelka, barwy] of CYWILNE_PALETY) for (const [i, rgb] of barwy.entries()) {
  const przyciemnij = (q) => rgb.map(v => Math.round(v * q));
  STROJE[`${id}_${i + 1}`] = {
    nazwa: `${nazwa} · ${BARWY_CYWILNE[i]}`, kroj, ...(noga ? { noga } : {}), buty,
    ...(kamizelka ? { rekaw: 'koszula' } : {}), gole: 1,
    gora: K(...rgb), klapa: K(...przyciemnij(0.75)), koszula: K(...rgb.map(v => Math.min(235, Math.round(v * 0.45 + 119)))),
    dol: K(...przyciemnij(0.67)), but: K(68, 46, 34, 0.35), podeszwa: K(37, 32, 29, 0.2),
    pas: K(83, 55, 36, 0.28), dlon: K(205, 160, 128), metal: K(146, 142, 128, 0.5),
    akcent: [K(190, 151, 83), K(94, 151, 163), K(200, 125, 70)][i],
  };
}
const GLOWY = {
  brunet: { nazwa: 'Brunet', skora: K(206, 158, 126, 0.14), wlosy: K(50, 38, 30, 0.25), w: {} },
  brodacz: { nazwa: 'Brodacz', skora: K(190, 138, 104, 0.14), wlosy: K(96, 58, 34, 0.2), w: { broda: 1 } },
  siwy: { nazwa: 'Łysy, siwy', skora: K(212, 168, 140, 0.2), wlosy: K(164, 164, 164, 0.15), w: { wlosy: 'lysy', broda: 2 } },
  blondynka: { nazwa: 'Blondynka', skora: K(226, 182, 152, 0.14), wlosy: K(206, 166, 96, 0.3), w: { wlosy: 'dlugie', kobieta: 1 }, usta: K(182, 92, 84, 0.3) },
  ruda: { nazwa: 'Ruda, kok', skora: K(230, 188, 162, 0.14), wlosy: K(150, 66, 34, 0.3), w: { wlosy: 'kok', kobieta: 1 }, usta: K(176, 82, 76, 0.3) },
  ciemna: { nazwa: 'Ciemna skóra', skora: K(118, 76, 54, 0.22), wlosy: K(28, 23, 22, 0.2), w: {} },
  shistavanen: { nazwa: 'Shistavanen', skora: K(96, 80, 66, 0.1), wlosy: K(52, 44, 38, 0.12), usta: K(158, 140, 118, 0.08), oko: K(224, 168, 48, 0.85), ciemne: K(22, 18, 17, 0.7), zeby: K(236, 228, 206, 0.6), w: {}, model: 'wilk' },
};
for (const [id, p] of Object.entries(TWARZE)) GLOWY[id] = {
  nazwa: p.nazwa, skora: K(...p.skora, p.plec === 'k' ? 0.19 : 0.14), wlosy: K(...p.wlosy, 0.25), w: { profil: p },
};
function paleta(gora, dol, gl, skora) {
  const g = STROJE[gora], d = STROJE[dol], h = GLOWY[g.glowaM] || GLOWY[gl] || GLOWY.brunet, z = K(150, 154, 160, 0.8), sk = h.skora;
  return (cz) => {
    const s = cz === 'nogi' ? d : g, P = [];
    P[KURTKA] = s.gora; P[KLAPA] = s.klapa; P[KOSZULA] = s.koszula || s.klapa; P[SPODNIE] = d.dol; P[BUTY] = d.but; P[PAS] = s.pas; P[METAL] = s.metal || z; P[DLONIE] = s.gole && skora ? skora : s.dlon; P[SKORA] = sk; P[WLOSY] = h.wlosy;
    P[OKO] = K(206, 202, 194, 0.6); P[CIEMNE] = s.ciemne || K(34, 30, 30, 0.5); P[USTA] = h.usta || sk.map((v, i) => (i < 3 ? v * [0.82, 0.62, 0.6][i] : 0.2)); P[AKCENT] = s.akcent || z; P[PODESZWA] = d.podeszwa || d.but.map((v, i) => (i < 3 ? v * 0.6 : 0.1)); P[REKAW] = s.rekaw ? s[s.rekaw] : s.gora;
    if (cz === 'rece' && ['robocza', 'przemytnik'].includes(s.kroj)) P[KLAPA] = s.koszula;
    if (cz !== 'nogi' && s.zolte) P[PODESZWA] = s.zolte;          // żółte pola dystynkcji Moffa
    if (cz === 'glowa' && h.model) { P[OKO] = h.oko; P[CIEMNE] = h.ciemne; P[AKCENT] = h.zeby; }      // obcy: własne oczy, nos i zęby
  if (cz === 'glowa' && TWARZE[gl]) {
    const t = TWARZE[gl], f = t.cechy?.zarost === 1 ? 0.25 : 0.60;
    P[AKCENT] = K(...t.oczy, 0.6); P[OKO] = K(177, 166, 151, 0.6);
    P[USTA] = K(...t.skora.map((v, i) => v * [0.88, 0.72, 0.70][i]), 0.24);
    P[METAL] = K(...t.skora.map((v, i) => v * (1 - f) + t.wlosy[i] * f), 0.15);
    if (Array.isArray(skora)) P[SKORA] = skora;
  }
    return P;
  };
}

// ---------- Ruch: klucze póz → dowolna chwila ----------
const liczby = (a) => typeof a === 'number' || (Array.isArray(a) && a.every(liczby)), ksztalt = (a, b) => (typeof a === 'number' ? typeof b === 'number' : Array.isArray(b) && a.length === b.length && a.every((v, i) => ksztalt(v, b[i])));
const zloz4 = (l, w) => (typeof l[0] === 'number' ? l[0] * w[0] + l[1] * w[1] + l[2] * w[2] + l[3] * w[3] : l[0].map((_, i) => zloz4(l.map((v) => v[i]), w)));
function krzywa(P, t) {                                  // Catmull-Rom po wszystkich liczbach pozy; reszta (rekwizyty tak/nie) z bliższego klucza
  const u = t * t, v = u * t, w = [-0.5 * v + u - 0.5 * t, 1.5 * v - 2.5 * u + 1, -1.5 * v + 2 * u + 0.5 * t, 0.5 * v - 0.5 * u], bl = P[t < 0.5 ? 1 : 2], o = {};
  for (const n of new Set([...Object.keys(PODST), ...Object.keys(bl)])) { const l = P.map((p) => p[n]); o[n] = l.every((x) => x !== undefined && liczby(x) && ksztalt(l[0], x)) ? zloz4(l, w) : bl[n]; }
  if (P[1].bron && P[2].bron) { const od = roz(bl.bron.p, bl.dlon[1]); o.bron = { ...bl.bron, p: add(o.dlon[1], od), d: P.every((p) => p.bron) ? jed(zloz4(P.map((p) => p.bron.d), w)) : bl.bron.d }; } else if (bl.bron) o.bron = { ...bl.bron, p: add(o.dlon[1], roz(bl.bron.p, bl.dlon[1])) };      // broń nie wypada z dłoni w pół ruchu
  return o;
}
const przejscie = (a, b, t) => krzywa([a, a, b, b], t);
const CZYNNOSCI = {};
const dod = (gr, n, opis, tempo, kolej) => { CZYNNOSCI[n] = { gr, opis, tempo, kolej }; };
for (const { id, nazwa } of NEUTRALNE) dod('Pozy stojące', id, nazwa, 0.2, [0, 1]);
dod('Podstawowe', 'chod', 'Marsz'); dod('Podstawowe', 'stoi', 'Stoi, oddycha', 0.55, [0, 1]); dod('Podstawowe', 'rozmawia', 'Rozmawia', 0.9, [0, 1, 1, 0, 1, 0]); dod('Podstawowe', 'wola', 'Macha ręką', 3.2, [0, 1]);
dod('Podstawowe', 'celuje', 'Celuje', 0.5, [0, 0]); dod('Podstawowe', 'kuca', 'Kuca', 0.5, [0, 1]); dod('Podstawowe', 'niesie', 'Niesie skrzynię'); dod('Podstawowe', 'siedzi_pije', 'Siedzi i pije', 1.5, [0, 0, 1, 2, 2, 3, 0]); dod('Podstawowe', 'kopie', 'Kopie łopatą', 2, [0, 1, 2, 3]); dod('Podstawowe', 'ginie', 'Pada');
dod('Podstawowe', 'straz_chod', 'Marsz z bronią'); dod('Podstawowe', 'straz_stoi', 'Stoi z bronią', 0.55, [0, 1]);      // szturmowcy
for (const [n, o] of [['pistolet', 'pistoletem'], ['noz', 'nożem']]) { dod('Z bronią', `stoi_${n}`, `Stoi z ${o}`, 0.55, [0, 1]); dod('Z bronią', `chod_${n}`, `Idzie z ${o}`); }
dod('Podstawowe', 'bieg', 'Biegnie'); dod('Podstawowe', 'skrada', 'Skrada się'); dod('Z bronią', 'bieg_karabin', 'Biegnie z karabinem'); dod('Z bronią', 'bieg_pistolet', 'Biegnie z pistoletem'); dod('Z bronią', 'celuje_strzal', 'Strzela, karabin'); dod('Z bronią', 'celuje_pistolet', 'Strzela, pistolet'); dod('Z bronią', 'z_biodra', 'Z biodra, karabin'); dod('Z bronią', 'z_biodra_pistolet', 'Z biodra, pistolet'); dod('Z bronią', 'celuje_kleczac', 'Strzela klęcząc'); dod('Z bronią', 'lezy', 'Strzela leżąc'); dod('Z bronią', 'tnie', 'Tnie nożem');
function wczytajCzynnosci(zaw) {                  // ZAWODOWE z js/rdzen/postacie.js: te same czynności, kolejność i tempo co w grze
  const gr = { bezczynnosc: 'Bezczynność', praca_barman: 'Barman', praca_mechanik: 'Mechanik', praca_ochrona: 'Ochrona', praca_krupier: 'Krupier' };
  for (const p in zaw) for (const [n, o, t, k] of zaw[p]) dod(gr[p] || p, n, o[0].toUpperCase() + o.slice(1), t, k);
}
// Strzelanie: [poza, broń]. Nogi mogą iść osobno: ruch('chod', 'z_biodra', ...).
const BRON = { celuje_strzal: ['celuje'], celuje_kleczac: ['celuje_kleczac'], lezy: ['lezy'], celuje_pistolet: ['celuje_pistolet', 'pistolet'], z_biodra: ['z_biodra'], z_biodra_pistolet: ['z_biodra_pistolet', 'pistolet'] };
const KL = {}, klucz = (n, i) => (KL[n + i] ||= n === 'straz_stoi' ? poza('stoi', i, 2, true) : n === 'stoi_pistolet' || n === 'stoi_noz' ? poza('stoi', i, 2, n.slice(5)) : poza(n, i, n === 'stoi' || n === 'rozmawia' || n === 'wola' ? 2 : 4));
const KROK_S = 0.92;                              // pełnych kroków (lewa i prawa) na sekundę
function pozaW(n, t) {
  if (n.startsWith('neutral_')) return poza(n, t / 5, 1);
  if (n === 'straz_chod') return poza('chod', t * KROK_S * 12, 12, true);
  if (n === 'chod' || n === 'niesie') return poza(n, t * KROK_S * (n === 'niesie' ? 0.8 : 1) * 12, 12);
  if (BRON[n]) { const [p, b] = BRON[n], od = t < 0.07 ? 1 : Math.exp(-(t - 0.07) * 8); return poza(p, od < 0.01 ? 0 : od, 2, b); }      // t: sekundy od strzału
  if (n === 'tnie') return poza('tnie', min(1, max(0, t) / 0.75), 2);
  if (n.startsWith('skrada')) { const z = pozaW('chod' + n.slice(6), t), r = [4.5, 0, -8]; return { ...z, mied: add(z.mied, [-1.5, 0, -7]), kreg: add(z.kreg, [0.3, 0, 0]), gl: [1, 0, 0.02], dlon: z.dlon.map((v) => add(v, r)), ...(z.bron ? { bron: { ...z.bron, p: add(z.bron.p, r) } } : {}) }; }
  if (n === 'chod_karabin') return pozaW('straz_chod', t);
  if (n === 'chod_pistolet' || n === 'chod_noz') return poza('chod', t * KROK_S * 12, 12, n.slice(5));
  if (n === 'bieg' || n.startsWith('bieg_')) return poza('bieg', t * KROK_S * 12, 12, n === 'bieg_karabin' ? true : n.slice(5));
  if (n === 'ginie') return poza(n, 5 * st(0, 1, min(1, max(0, t % 3.4 - 0.5) / 1.05)), 6);
  const c = CZYNNOSCI[n], L = c.kolej.length, x = t * c.tempo * 0.9, i = Math.floor(x), k = (j) => klucz(n, c.kolej[((i + j) % L + L) % L]);
  return krzywa([k(-1), k(0), k(1), k(2)], x - i);
}
// Poza na chwilę t: nogi z jednej czynności, góra z drugiej, do tego oddech i drobne ruchy głowy.
// td: osobny czas nóg, to: osobny czas oddechu (np. t liczy sekundy od strzału).
function ruch(dol, gora, t, td = t, to = t) {
  let z = pozaW(gora, t);
  if (dol !== gora) { const d = pozaW(dol, td), r = roz(d.mied, z.mied); z = { ...z, mied: d.mied, st: d.st, palce: d.palce, kol: d.kol, bio: d.bio, stolek: d.stolek, kreg: add(z.kreg, d.kreg, 0.4), dlon: z.dlon.map((v) => add(v, r)), ...(z.bron ? { kreg: z.kreg, bron: { ...z.bron, p: add(z.bron.p, r) } } : {}) }; }
  if (gora === 'ginie') return z;
  const o = sin(to * 1.75), sp = z.prz?.[0] > 0.2 || BRON[gora] ? 0.15 : 1, gl = [0, sp * (0.05 * sin(to * 0.83) + 0.03 * sin(to * 1.9)), sp * 0.03 * sin(to * 1.1 + 1)];
  return { ...z, czas: to, oddech: o, gl: add(z.gl, gl), kreg: add(z.kreg, [0.012 * o, 0.012 * sin(to * 0.7), 0]), dlon: z.dlon.map((v) => add(v, [0, 0, 0.35 * o])), ...(z.bron ? { bron: { ...z.bron, p: add(z.bron.p, [0, 0, 0.35 * o]) } } : {}) };
}

function staw(a, b, l1, l2, biegun) {
  let v = roz(b, a), d = dlug(v); const mx = (l1 + l2) * 0.9985; if (d > mx) { b = add(a, v, mx / d); v = roz(b, a); d = mx; }
  const u = jed(v), x = (d * d + l1 * l1 - l2 * l2) / (2 * d || 1), y = sqrt(max(0, l1 * l1 - x * x)); return [add(add(a, u, x), prost(biegun, u), y), b];
}
// Szkielet: kości części jako [początek, osie [przód, prawo, góra]].
function kosci(z, barki = BARK, biodra = BIODRO) {
  const kr = jed(z.kreg), bR = prost(z.bark, kr), pr = jed(krz(bR, kr)), kM = jed(mix([0, 0, 1], kr, 0.55)), hR = prost(z.bio, kM), hp = jed(krz(hR, kM)), od = (z.oddech || 0) * 0.28;
  const T = (f, r, u) => add(add(add(z.mied, pr, f), bR, r), kr, u), L = { nogi: [], rece: [], kap: [], dl: [] };
  const kosc = (os) => (p, q) => { const U = jed(roz(p, q)); return [jed(krz(os, U)), os, U]; };
  for (const i of [0, 1]) {
    const s = i ? 1 : -1, a = add(z.mied, hR, s * biodra), [k, c] = staw(a, z.st[i], UDO, GOLEN, z.kol[i]), kn = kosc(jed(krz(jed(roz(a, c)), z.kol[i]))), g = kn(k, c), F = jed(z.palce[i]), R = jed(krz(prost(g[2], F), F));
    L.nogi.push([[a, kn(a, k)], [k, g], [c, [F, R, jed(krz(F, R))]]]); L.kap.push([a, k, 5, 2], [k, c, 3.8, 2]);
    const d = T(0, s * barki, TULOW - 3 + od), [f, h] = staw(d, z.dlon[i], RAMIE, PRZEDR, z.lok[i]), kr2 = kosc(jed(krz(jed(roz(h, d)), z.lok[i])));
    L.rece.push([[d, kr2(d, f)], [f, kr2(f, h)]]); L.kap.push([d, f, 3.7, 4 + i], [f, h, 3, 4 + i]); L.dl.push(h);
  }
  const G = osieGlowy(z), sz = T(0.5, 0, TULOW + 1.5 + od); L.glowa = [add(add(sz, G[2], 8.2), G[0], 1), G]; L.tulow = [[z.mied, [hp, hR, kM]], [z.mied, [pr, bR, kr]]];
  L.kap.push([T(0, -2, 7), T(0, -2, 21), 6, 3], [T(0, 2, 7), T(0, 2, 21), 6, 3], [L.glowa[0], add(L.glowa[0], G[2], 2), 6, 1]); return L;
}

// Peleryna: materiał zwisa z barków, opiera się na plecach, biodrach, nogach i rękach (kapsuły szkieletu), faluje i zostaje za idącym.
// Liczona od zera na każdą chwilę, więc nie trzeba pamiętać poprzedniej klatki. Wynik: siatka w układzie świata.
function peleryna(L, t, s) {
  // Przy lamówce skrajne kolumny i ostatnie wiersze są wąskie: to one dostają jej barwę.
  const U = 28, N = 32, [dlug0, spad] = s.ksztalt || [60.5, 9.5], bu = [0, 0.045, 0.047], uk = (i) => (i < 3 ? bu[i] : i > U - 3 ? 1 - bu[U - i] : 0.047 + 0.906 * (i - 2) / (U - 4)) * 2 - 1, vk = (j) => (j > N - 3 ? 1 - [0, 0.028, 0.0295][N - j] : 0.9705 * j / (N - 2)), lam = (i, j) => (s.lamowka && (i < 2 || i > U - 2 || j > N - 2) ? METAL : KURTKA), [O, [pr, bR, kr]] = L.tulow[1], R = jed([bR[0], bR[1], 0]), F0 = [R[1], -R[0], 0], F = dot(F0, pr) + dot(F0, kr) * 0.3 >= 0 ? F0 : F0.map((v) => -v), lezy = kr[2] < 0.35, D = (a) => [dot(a, F), dot(a, R), a[2]];
  const kule = [[...D(O), 8.6], [...D(add(add(O, kr, 26), bR, 5)), 6.4], [...D(add(add(O, kr, 26), bR, -5)), 6.4]]; for (const [a, b, r, c] of L.kap) if (c !== 1) for (let i = 0; i <= 5; i++) kule.push([...D(mix(a, b, i / 5)), r + (c === 3 ? 2.9 : 2)]);
  const st0 = D(L.nogi[0][2][0]), st1 = D(L.nogi[1][2][0]), krok = min(1, abs(st0[0] - st1[0]) / 24), P = [], f = [], H = [], B = [], fald = [];
  for (let i = 0; i <= U; i++) {
    const u = uk(i), q = u * u, A = D(add(add(add(O, pr, -5.9 + 3.6 * q), bR, 9 * u), kr, 32.6 - 0.9 * q)), dl = dlug0 - spad * (spad > 5 ? abs(u) : u * u), l = []; H[i] = []; B[i] = []; fald[i] = [];
    for (let j = 0; j <= N; j++) {
      const v = vk(j), r = A[1] + u * 7.2 * v ** 0.85 + 0.5 * sin(t * 1.3 + v * 2) * v, h = A[2] - v * dl; let m = j ? l[j - 1] : A[0];
      for (const [cf, cr, ch, cR] of kule) { const d = (r - cr) ** 2 + (h - ch) ** 2; if (d < cR * cR) m = min(m, cf - sqrt(cR * cR - d)); }
      l.push(m); H[i].push(h); B[i].push(r);
    }
    for (let j = N; j > 0; j--) l[j - 1] = min(l[j - 1], l[j] + 0.55 * dl * (vk(j) - vk(j - 1)));
    for (let j = 0; j <= N; j++) { const v = vk(j); l[j] = A[0] + (l[j] - A[0]) * st(0, 0.06, v) - v ** 1.6 * (1.2 + krok * 4 + 0.7 * sin(t * 1.7 - v * 2.2)); }
    f.push(l);
  }
  for (let c = 0; c < 9; c++) for (let j = 1; j <= N; j++) { const s = f.map((l) => l[j]); for (let i = 0; i <= U; i++) f[i][j] = (s[max(0, i - 1)] + 2 * s[i] + s[min(U, i + 1)]) / 4; }
  for (let i = 0; i <= U; i++) for (let j = 0; j <= N; j++) {
    const u = uk(i), v = vk(j), g = st(0.02, 0.5, v), w = u * (12.5 - 1.5 * v) + 0.5 * sin(t * 0.9 + v * 2.4), c = 0.62 * cos(w) + 0.38 * cos(w * 1.73 + 1.2); let a = f[i][j] - g * (1 + c) * (0.85 + 0.35 * v), h = H[i][j], r = B[i][j];
    if (h < 0.7) { a -= 0.7 - h; h = 0.7; }
    fald[i][j] = 0.86 + 0.14 * -c * g;
    P.push(lezy ? (() => { const x = add(add(add(O, pr, -7.4 - g * (1 + c) * 0.5), bR, u * (8.8 + 6 * v)), kr, 31 - v * (60 - 9 * abs(u))); x[2] = max(0.7, x[2]); return x; })() : [F[0] * a + R[0] * r, F[1] * a + R[1] * r, h]);
  }
  const V = [], I = [], id = (i, j) => i * (N + 1) + j;
  for (let i = 0; i <= U; i++) for (let j = 0; j <= N; j++) {
    const n = jed(krz(roz(P[id(min(U, i + 1), j)], P[id(max(0, i - 1), j)]), roz(P[id(i, max(0, j - 1))], P[id(i, min(N, j + 1))]))); V.push(...P[id(i, j)], ...n, fald[i][j], lam(i, j), 0, 0, 0);
    if (i < U && j < N) I.push(id(i, j), id(i + 1, j), id(i, j + 1), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1));
  }
  return { V: new Float32Array(V), I: new Uint32Array(I) };
}

// ---------- WebGL ----------
// ---------- WebGL ----------
const VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec2 am; layout(location=3) in vec3 kb;
uniform vec3 uO[3]; uniform float uQ[3]; uniform mat3 uA[3]; uniform mat3 uV; uniform vec4 uE; uniform float uM, uG; uniform vec4 uP[16]; uniform float uR;
out vec3 vP, vN, vS; out vec4 vK; out float vAo, vMat;
void main(){ vec3 q=vec3(p.x,p.y*uM,p.z), m=vec3(n.x,n.y*uM,n.z); int a=int(kb.x), b=int(kb.y);
 q.xy*=1.+uG; vec3 w=mix(uO[a]+uA[a]*(q-vec3(0,0,uQ[a])), uO[b]+uA[b]*(q-vec3(0,0,uQ[b])), kb.z);
 vN=uV*normalize(mix(uA[a]*m,uA[b]*m,kb.z)); vP=uV*w; vS=p; vAo=am.x; vMat=am.y; vK=uP[int(am.y+.5)];
 gl_Position=vec4(vP.x*uE.x+uE.z, vP.y*uE.y+uE.w, -vP.z*uR, 1); }`;
const FS = `#version 300 es
precision highp float; in vec3 vP, vN, vS; in vec4 vK; in float vAo, vMat; uniform vec4 uC[11], uD[11], uP[16]; uniform float uCz, uZ, uW; uniform vec2 uWy; out vec4 o;
float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float sz(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){ if(vP.z<uZ||vS.z<uWy.x||vS.z>uWy.y) discard; vec3 N=normalize(vN), L=normalize(vec3(-.42,.74,.55)); float ao=vAo, ci=1.; if(uW>.5&&N.z<0.){ N=-N; ao*=.55; ci=.6; }
 for(int i=0;i<11;i++){ float c=uD[i].w; if(c<0.||c==uCz) continue; vec3 A=uC[i].xyz, B=uD[i].xyz; float r=uC[i].w; vec3 ab=B-A, ap=vP-A; float bb=dot(ab,ab);
  float t=clamp(dot(ap,ab)/bb,0.,1.); vec3 v=A+ab*t-vP; float d=length(v); ao-=.42*max(0.,dot(N,v/d)+.15)*clamp(r*r/(d*d),0.,1.);
  float bl=dot(ab,L), pb=dot(ap,ab), pl=dot(ap,L), dn=max(bb-bl*bl,1e-3); float s=max(0.,(bl*pb-bb*pl)/dn); t=clamp((pb+s*bl)/bb,0.,1.); s=max(0.,dot(A+ab*t-vP,L)); float e=length(vP+L*s-A-ab*t);
  if(s>1.) ci=min(ci,smoothstep(r*.72,r*1.25+s*.1,e)); }
 ao=clamp(ao,.28,1.); ci=mix(.3,1.,ci); float nl=dot(N,L), df=max(0.,nl*.88+.12);
 float tk=(sz(vS*vec3(5.5,5.5,9.))-.5)*.11+(sz(vS*1.1)-.5)*.1; vec3 k0=pow(vK.rgb,vec3(2.2)); vec3 k=mix(vec3(dot(k0,vec3(.3,.59,.11))),k0,.8)*.8*(1.+tk*(1.-vK.a*.6));
 if(uCz==1. && abs(vMat-8.)<.25 && vS.x>3.) {
   float pore=sz(vS*19.)-.5;
   float zarost=smoothstep(-8.,-6.7,vS.z)*(1.-smoothstep(-3.3,-2.5,vS.z));
   zarost*=max(smoothstep(1.7,2.7,abs(vS.y)),1.-smoothstep(-4.3,-3.6,vS.z));
   k*=1.+pore*.10-zarost*.23*(1.-smoothstep(.15,.18,vK.a))*smoothstep(.57,.82,sz(vS*13.));
 }
 if(uCz==1. && abs(vMat-9.)<.25) {
   float pasmo=sin(vS.y*27.+sin(vS.x*1.6+vS.z*.8)*3.);
   k*=1.+pasmo*.07;
 }
 if(uCz==1. && abs(vMat-6.)<.25) {
   float granica=-3.5+max(0.,abs(vS.y)-1.6)*.50;
   float mask=1.-smoothstep(granica-.65,granica,vS.z);
   k=mix(pow(uP[8].rgb,vec3(2.2))*.8,k,mask)*(.88+.20*sz(vS*18.));
 }
 vec3 sw=df*ci*vec3(1.75,1.68,1.55)+ao*(mix(vec3(.2,.19,.18),vec3(.42,.46,.54),N.y*.5+.5))+pow(max(0.,dot(N,normalize(vec3(.85,.25,-.25)))),2.)*ao*vec3(.3,.34,.42);
 vec3 H=normalize(L+vec3(0,0,1)); float bp=pow(max(0.,dot(N,H)),mix(10.,60.,vK.a)); vec3 c=k*sw+bp*ci*vK.a*vK.a*vec3(1.1)+bp*ci*.02; float f=1.-max(0.,N.z); c*=1.-.45*f*f*f*f;
 c=c/(c*.16+.94); o=vec4(pow(c,vec3(.4545)),1); }`;
// Części modelu: każda to osobna siatka. Liczenie jednej trwa do sekundy, więc gra robi to w osobnym wątku (koniec pliku js/rdzen/plynne.js).
// Plecak na plecach, w układzie tułowia: traperski worek na stelażu, z klapą, kieszeniami i karimatą pod spodem, szelki przez barki.
// Rozmiar 1–3 zależy od ładunku: [pół głębokości, pół szerokości, pół wysokości, środek w pionie], największy ma 34 × 36 × 66 cm. Skóry to osobne rolki (ROLKI).
const PLECAKI = { 1: [5.6, 8, 12, 14.2], 2: [7, 8.8, 14.6, 15], 3: [8.6, 9.4, 17.2, 15.8] };
const srodekPlecaka = (r, damski, pancerz) => -(damski ? 5.3 : 5.9) - (pancerz ? 2.3 : 0.7) - PLECAKI[r][0] - 0.5;
const plecak = (r, damski, pancerz) => {
  const [a, b, c, u] = PLECAKI[r], k = damski ? korpusD : korpus, od = pancerz ? 2.3 : 0.7, sr = srodekPlecaka(r, damski, pancerz), dol = u - c;
  return (x, y, z) => {
    const q = abs(y), k0 = k(x, y, z, 0), g = u + c, X = x - sr, t = X + a, zw = 0.22 * sin(z * 0.75 + q * 0.6 + 1) * st(1, 5, abs(X)) + 0.14 * sin(z * 1.7 - q * 0.5) * dzwon(z - g + 8, 5);
    wez(pud(X, y, z - u, a - 0.35 * st(g - 9, g, z), b - 0.5 * st(g - 9, g, z), c, 3) + zw, KURTKA);      // worek
    wez(sx(pud(X + 0.3, y, z - g + 3.4, a + 0.7, b + 0.55, 4.6, 2.6), -(z - g + 5.6 + 0.025 * q * q + 0.1 * X), 0.5) + zw * 0.5, KLAPA);      // klapa
    wez(pud(t + 1, y, z - dol - c * 0.56, 2, b * 0.6, c * 0.4, 1.3) + 0.1 * sin(z * 1.3 + y), KLAPA); wez(sx(pud(t + 1.2, y, z - dol - c * 0.86, 2.2, b * 0.64, c * 0.17, 1.1), -(z - dol - c * 0.76), 0.3), KURTKA);      // kieszeń z tyłu z własną klapką
    wez(pud(t + 3.3, y, z - dol - c * 0.76, 0.35, 0.8, 0.8, 0.2), METAL);
    { const s = b * 0.76; wez(pud(t + 0.35, q - s, z - u, 0.4, 0.62, c - 1.6, 0.2), PAS); wez(pud(t + 0.75, q - s, z - u - c * 0.2, 0.45, 1.05, 0.85, 0.2), METAL); wez(pud(X, q - s, z - g - 1.35, a - 0.6, 0.62, 0.35, 0.2), PAS); }      // pasy przez klapę z klamrami
    wez(pud(X + 0.4, q - b - 0.7, z - dol - c * 0.6, a * 0.6, 1.5, c * 0.46, 1.1) + 0.1 * sin(z * 1.2 + x), KLAPA); wez(pud(X + 0.4, q - b - 0.8, z - dol - c * 1.02, a * 0.64, 1.6, 1.3, 0.6), KURTKA);      // kieszenie boczne
    wez(hypot(X - a - 0.1, q - b + 1.4) - 0.5 + 40 * max(0, abs(z - u + 0.6) - c - 1.2), METAL);      // stelaż i półka na karimatę
    wez(kap(X, q, z, [a, b - 1.4, dol - 1.4], [-a * 0.9, b - 1.4, dol - 1.4], 0.45, 0.45), METAL);
    { const mx = X - a * 0.44, mz = z - dol + 4.6, m = hypot(mx, mz); wez(m - 2.7 + 0.16 * sin(atan2(mz, mx) + m * 3.6) + 40 * max(0, q - b - 1), AKCENT); wez(max(abs(q - b * 0.55) - 0.55, abs(m - 2.9) - 0.3), PAS); }      // karimata
    wez(sx(k0 - od - 1.1, max(-(k0 - od + 0.5), abs(q - 5 + 0.05 * (26 - z)) - 1.05, 11.5 - z, -9 - x), 0.25), PAS);      // szelki
    wez(sx(k0 - od - 1.35, max(-(k0 - od), abs(q - 4.6) - 1.35, abs(z - 17) - 0.8, -x), 0.2), METAL);
  };
};
// Zrolowana skóra futrem na zewnątrz, związana dwoma rzemieniami. Jedna siatka w osi y, miejsca na plecaku w kolejności zakładania:
// [w głąb, w pionie] od środka plecaka; dwie na klapie, jedna pod spodem, dwie na tylnej kieszeni, ostatnia na wierzchu tamtych dwóch.
const ROLKA = 3.3, rolka = (x, y, z) => {
  const q = abs(y), m = hypot(x, z), f = atan2(z, x), koniec = 10.2 + 0.6 * sin(f * 2 + (y > 0 ? 1 : 0)), wiaz = dzwon(q - 5.6, 1.1) * 0.55, kl = m > 1.6 ? 0.85 * zb().futro(y * 1.5, x * 1.1, z * 1.1) - 0.6 : 0;
  const ob = m - ROLKA + wiaz + 0.35 * (f / 3.1416) * st(0, 1, m); wez(max(ob + kl, q - koniec), KURTKA);
  wez(max(m - ROLKA + 0.75, q - koniec - 0.22 + 0.5 * st(-0.4, 0.5, sin(f + m * 4.2))), KLAPA);      // na końcach widać zwoje od strony skóry
  wez(max(abs(q - 5.6) - 0.42, abs(ob + 0.05) - 0.34), PAS); wez(el(x - 1.2, q - 5.6, z - ROLKA + 0.1, 0.9, 0.7, 0.6), PAS);
};
const ROLKI = (r) => { const [a, , c, u] = PLECAKI[r], g = u + c + ROLKA + 1.3, t = -a - 2.9 - ROLKA; return [[a * 0.36, g], [a * 0.36 - 2 * ROLKA, g], [-a * 0.5, u - c - ROLKA - 1.5], [t, u - c * 0.62], [t, u - c * 0.62 + 2 * ROLKA], [a * 0.36 - ROLKA, g + ROLKA * 1.72]]; };
const PALETY_SKOR = Object.fromEntries([['D', K(70, 62, 60, 0.12), K(158, 128, 108, 0.1)], ['R', K(150, 112, 72, 0.12), K(204, 176, 138, 0.1)]].map(([n, futro, spod]) => { const P = Array(16).fill(futro); P[KLAPA] = spod; P[PAS] = K(58, 42, 30, 0.25); return [n, P]; }));      // drapieżnik i roślinożerca
const PALETA_PLECAKA = (() => { const P = Array(16).fill(K(96, 88, 66, 0.1)); P[KLAPA] = K(78, 72, 54, 0.12); P[PAS] = K(52, 46, 36, 0.2); P[METAL] = K(122, 124, 122, 0.7); P[AKCENT] = K(92, 98, 108, 0.06); return P; })();
const PALETA_WOJSKA = PALETA_PLECAKA.map((v, i) => (i === KLAPA ? K(52, 54, 60, 0.3) : i === PAS ? K(28, 29, 33, 0.25) : i === AKCENT ? K(120, 122, 126, 0.1) : i === METAL ? v : K(66, 68, 75, 0.25)));      // szturmowcy
// Części ubioru na wyprawie: u to { miejsce: zestaw }. Zwraca nazwy siatek, które zastępują tułów, rękawy i nogi stroju, oraz dodatki do dorysowania.
const zb = () => (Z ||= (Z = zbroja({ el, kap, pud, rura, sm, sx, st, dzwon, wez, korpus, faldy, kolnierz, rabek, mat: { KURTKA, KLAPA, KOSZULA, PAS, METAL, CIEMNE, AKCENT } }), Object.assign(TULOWIE, Z.TULOWIE), Z));
const PALETY_U = { isb: (() => { const P = Array(16).fill(K(27, 27, 30, 0.12)); P[KLAPA] = K(21, 21, 24, 0.12); P[METAL] = K(214, 218, 224, 0.95); return P; })() };
function paletaU(n) {
  if (PALETY_U[n]) return PALETY_U[n]; const s = ZESTAWY[n], P = Array(16).fill(s.tkanina); P[KLAPA] = s.plyta; P[KOSZULA] = s.dodatek; P[SPODNIE] = s.dol; P[BUTY] = s.but; P[PAS] = s.pas; P[METAL] = s.metal; P[DLONIE] = s.dlon; P[CIEMNE] = K(26, 25, 25, 0.5); P[AKCENT] = s.swiatlo; P[PODESZWA] = s.but.map((v, i) => (i < 3 ? v * 0.6 : 0.1)); return (PALETY_U[n] = P);
}
const opancerzony = (n) => STROJE[n].kroj.startsWith('pancerz') || STROJE[n].kroj === 'oficer';
function ubior(gora, dol, u) {
  if (!u || !(u.czapka || MIEJSCA.some((m) => u[m]))) return null; const s = STROJE[gora], noga = ['spodnie', 'buty', 'kolana', 'uda', 'golenie'].some((m) => u[m]), reka = ['barki', 'ramiona', 'przedramie'].some((m) => u[m]);
  const [t, r] = goraCzesci(gora), bark = STROJE[gora].damski && !u.gora ? 8.6 : BARK;
  const of = STROJE[dol].buty === 4 && !u.spodnie;       // oficerki i bryczesy zostają, ochraniacze idą na wierzch
  return { tul: u.gora ? `tul_${ZESTAWY[u.gora].tul}` : t, reka: u.gora || (reka && opancerzony(gora)) ? 'reka_1.1_0' : r, mied: noga && !of && STROJE[dol].mied ? 'mied' : null, noga: noga && !of && STROJE[dol].buty > 1 ? 'noga1' : null, bark, dodatki: [...MIEJSCA.filter((m) => u[m] && m !== 'gora').map((m) => [m, `zb_${u[m]}_${m}${of && m === 'uda' ? '_o' : ''}`, u[m]]), ...(u.czapka && !u.glowa ? [['czapka', 'czapka', u.czapka]] : [])], u, damski: s.damski && !u.gora };
}
const nazwaPlecaka = (r, gora, u) => u?.gora ? `plecak_${r}_01` : `plecak_${r}_${STROJE[gora].damski ? 1 : 0}${STROJE[gora].kroj.startsWith('pancerz') ? 1 : 0}`;

// Obrazek jednej części ubioru do ekwipunku. co: typ rzeczy (zwiad_barki, isb_czapka), z dopiskiem :miejsce, gdy rzecz zajmuje kilka, albo wl:miejsce (własne ubranie postaci).
// Zwraca { kat, rz: [[siatka, paleta, [od, do] w pionie siatki, strona, odsunięcie w bok, w górę]] }.
function ikona(co, gora, dol) {
  const [t, m1] = co.split(':'), [zest, m2] = t.split('_'), CALE = [-1e3, 1e3], bok = { glowa: 0.95, barki: 1, ramiona: 1, przedramie: 1, uda: 1, kolana: 1.1, golenie: 1, buty: 0.75 };
  const rece = (n, P, z, b) => [0, 1].map((i) => [n, P, z, i ? 1 : -1, (i ? 1 : -1) * b, TULOW - 3]), nogi = (n, P, z, b) => [0, 1].map((i) => [n, P, z, i ? 1 : -1, (i ? 1 : -1) * b, 0]);
  if (t === 'isb_czapka') return { kat: 0.95, rz: [['czapka', PALETY_U.isb, CALE]] };
  if (t === 'isb_napiersnik') {
    const pal = paleta('mundur_bialy_pancerz', 'mundur_bialy', 'brunet'), r = 'reka_pancerzO', Z = { barki: [-6.5, 1e3], ramiona: [-15.5, -5], przedramie: [-30.5, -17] };
    return Z[m1] ? { kat: 1, rz: [[r, pal('rece'), Z[m1]]] } : { kat: 1.2, rz: [['tul_pancerzO', pal('tulow'), [9, 1e3]], ...(m1 ? [] : rece(r, pal('rece'), [-15.5, 1e3], BARK))] };
  }
  if (t === 'wl') {
    const pal = paleta(gora, dol, 'brunet'), [tul, reka] = goraCzesci(gora), s = STROJE[dol], bi = s.damski ? 4.9 : BIODRO, n = nogaN(dol, 0), mied = s.mied || (s.damski ? 'miedD' : 'mied'), but = s.buty === 4 ? -24.6 : s.buty ? -33 : -40;
    if (m1 === 'gora') return { kat: 1.2, rz: [[tul, pal('tulow'), CALE], ...rece(reka, pal('rece'), [-29, 1e3], STROJE[gora].damski ? 8.6 : BARK)] };
    if (m1 === 'pas') { const z = ['oficer', 'pancerzO'].includes(STROJE[gora].kroj) ? [6.4, 10] : [0.8, 5]; return { kat: 1.1, rz: [[mied, pal('nogi'), z], [tul, pal('tulow'), z]] }; }      // płaszcz ma pas wyżej
    if (m1 === 'spodnie') return { kat: 1.2, rz: [[mied, pal('nogi'), [-1e3, 4]], ...nogi(n, pal('nogi'), [but, 1e3], bi)] };
    return m1 === 'golenie' ? { kat: 1, rz: [[n, pal('nogi'), [-41, but + 0.6]]] } : { kat: 0.75, rz: nogi(n, pal('nogi'), [-1e3, but + 0.6], bi) };
  }
  const P = paletaU(zest);
  if (m2 === 'gora') return { kat: 1.2, rz: [[`tul_${ZESTAWY[zest].tul}`, P, CALE], ...rece('reka_1.1_0', P, [-29, 1e3], BARK)] };
  if (m2 === 'spodnie') return { kat: 1.2, rz: [['mied', P, CALE], ...nogi('noga1', P, [-33, 1e3], BIODRO), [`zb_${t}`, P, CALE]] };
  if (m2 === 'buty') return { kat: 0.75, rz: [...nogi('noga1', P, [-1e3, -32], BIODRO), ...nogi(`zb_${t}`, P, CALE, BIODRO)] };
  return { kat: bok[m2] ?? 1.1, rz: [[`zb_${t}`, P, CALE]] };
}

// Barwy stroju pod częściami zestawu: góra barwi tułów i rękawy, spodnie i buty nogi, karwasze rękawice.
function barwyU(P, cz, u) {
  if (cz === 'nogi') { if (u.spodnie) P[SPODNIE] = ZESTAWY[u.spodnie].dol; if (u.buty) { P[BUTY] = ZESTAWY[u.buty].but; P[PODESZWA] = paletaU(u.buty)[PODESZWA]; } return P; }
  if (u.gora && cz !== 'glowa') P = [...paletaU(u.gora)]; if (cz === 'rece' && u.przedramie) P[DLONIE] = ZESTAWY[u.przedramie].dlon; return P;
}
// Siatka nogi stroju; i = 1 to prawa noga, na której może być kabura (nazwa z k na końcu).
const nogaN = (dol, i) => { const s = STROJE[dol]; return s.noga ? s.noga + (i && s.noga === 'nogaP' ? 'k' : '') : `noga${s.buty}`; };
const goraCzesci = (n) => { const s = STROJE[n]; const t = `tul_${s.kroj}${s.stopien ? '_' + s.stopien : ''}`; if (s.reka) return [t, s.reka]; if (s.kroj.startsWith('pancerz')) return [t, `reka_${s.kroj}`]; return [t, `reka_${['koszula', 'kamizelka', 'przemytnik'].includes(s.kroj) ? 1.5 : 1.1}_${s.naramiennik || 0}`]; };
// Oprawka okularów do głowy ze zdjęć (glowa3d.js, w spis.js „okulary”): szkieł nie ma, oczy są na zdjęciu. Wymiary w jednostkach głowy, skala jak SKALA_GLOWY.
const okulary = () => (x, y, z) => {
  x /= 0.742; y /= 0.742; z /= 0.742; const a = abs(y), k = x - 7.25 + a * a * 0.028, bx = abs(a - 3.2) - 1.05, bz = abs(z - 0.9 - (a - 3) * 0.1) - 0.4, s = hypot(max(bx, 0), max(bz, 0)) + min(0, max(bx, bz)) - 1.2, gr = 0.06 + 0.1 * st(1, 2.2, z);
  wez(0.742 * (hypot(max(abs(s) - gr * 0.5, 0), max(abs(k) - 0.08, 0)) - 0.13), CIEMNE); wez(0.742 * kap(k, a, z, [0, 0, 1.7], [0, 1.2, 1.5], 0.17, 0.2), CIEMNE); wez(0.742 * kap(x, a, z, [6.65, 5.25, 1.9], [6, 6.05, 2.1], 0.26, 0.24), CIEMNE);
  wez(0.742 * kap(x, a, z, [6, 6.1, 2.1], [-1.6, 6.45, 2.1], 0.23, 0.18), AKCENT); wez(0.742 * kap(x, a, z, [-1.6, 6.45, 2.1], [-3.6, 6.2, 0.4], 0.2, 0.22), CIEMNE);
};
// Czarna czapka oficerska: prosty otok, klapy zachodzące skosem po bokach, krótki daszek i metalowy krążek z przodu. Wymiary w jednostkach głowy.
const czapka = (x, y, z) => {
  x /= 0.742; y /= 0.742; z /= 0.742; const poch = max(0, z - 5) * 0.24 * st(-1, 5, x), dol = 3.15 + x * 0.17, q = (hypot((x + poch + 0.7) / 7.8, y / 6.55) - 1) * 6.6 + 0.07 * (z - 4), gora = 10.7 - max(0, 2 - x) ** 2 * 0.031 - y * y * 0.012, d = sx(q, max(z - gora, dol - z), 0.6), w = (v, m) => wez(v * 0.742, m);
  const f = 10.2 - max(0, 4.8 - x) * 0.56, k = 3.9 + max(0, 0.5 - x) * 0.34; w(d, KURTKA);
  w(sx(d - 0.3, z - f, 0.15), KURTKA); w(sx(d - 0.46, abs(z - f) - 0.2, 0.18), KLAPA); w(sx(d - 0.52, max(z - k, x - 2), 0.15), KURTKA); w(sx(d - 0.68, max(abs(z - k) - 0.2, x - 2), 0.18), KLAPA);
  const v = 4.35 - (x - 6) * 0.45 - y * y * 0.036; w(sx(max(abs(z - v) - 0.14, (hypot((x - 4) / 7.3, y / 6.1) - 1) * 5.6), 4 - x, 0.15) - 0.06, KLAPA);
  const n = x + (z - 7.4) * 0.24; w(rura(y, z - 7.4, n - 6.8, 1.25, 1.25, 0.45, 0.12), METAL); w(rura(y, z - 7.4, n - 7.2, 0.68, 0.68, 0.3, 0.12), METAL); w(hypot(n - 7.47, y, z - 7.4) - 0.2, KLAPA);
};
function czescModelu(nazwa) {
  if (nazwa === 'czapka') return siatka(czapka, [-7.2, 9, -5.8, 5.8, 0.6, 9.4], 0.12, () => [0, 0, 0]);
  if (nazwa === 'okulary') return siatka(okulary(), [-4, 7, -6, 6, -2, 3], 0.1, () => [0, 0, 0]);
  const [co, a, b, of] = nazwa.split('_');
  if (co === 'zb') { const w = ['barki', 'ramiona', 'przedramie'].includes(b) ? (z) => [0, 1, 1 - st(-19, -13, z)] : ['uda', 'kolana', 'golenie', 'buty'].includes(b) ? (z) => (z > -36 ? [0, 1, 1 - st(-26, -19, z)] : [1, 2, 1 - st(-46.5, -42, z)]) : b === 'pas' ? (z) => [0, 1, st(1, 12, z)] : () => [0, 0, 0]; return siatka(...zb().czesc(a, b, of), w); }
  if (co === 'tul') zb();
  if (co === 'noga0' || co === 'noga1') return siatka(noga(Number(co[4])), [-7, 11, -7, 7, -50, 8], 0.4, (z) => (z > -36 ? [0, 1, 1 - st(-26, -19, z)] : [1, 2, 1 - st(-46.5, -42, z)]));
  if (co === 'nogaP' || co === 'nogaPk') return siatka(noga(1, 1, co === 'nogaPk'), [-7, 11, -7, 8, -50, 8], 0.36, (z) => (z > -36 ? [0, 1, 1 - st(-26, -19, z)] : [1, 2, 1 - st(-46.5, -42, z)]));
  if (co === 'noga2') return siatka(nogaPancerna, [-7, 11, -7, 7.5, -50, 8], 0.36, (z) => (z > -36 ? [0, 1, 1 - st(-26, -19, z)] : [1, 2, 1 - st(-46.5, -42, z)]));
  if (co === 'noga3') return siatka(nogaDamska, [-7, 11, -7, 7, -50, 8], 0.34, (z) => (z > -36 ? [0, 1, 1 - st(-26, -19, z)] : [1, 2, 1 - st(-46.5, -42, z)]));
  if (co === 'noga4') return siatka(nogaOficera, [-7, 11, -7, 9, -50, 8], 0.34, (z) => (z > -36 ? [0, 1, 1 - st(-26, -19, z)] : [1, 2, 1 - st(-46.5, -42, z)]));
  if (co === 'nogaCyw1' || co === 'nogaCyw2') return siatka(nogaCywila(co === 'nogaCyw1' ? 1 : 2), [-7, 11, -8.5, 8.5, -50, 8], 0.36, (z) => (z > -36 ? [0, 1, 1 - st(-26, -19, z)] : [1, 2, 1 - st(-46.5, -42, z)]));
  if (co === 'noga5') return siatka(nogaSzturmowca, [-7, 11, -7, 7.5, -50, 8], 0.32, (z) => (z > -36 ? [0, 1, 1 - st(-26, -19, z)] : [1, 2, 1 - st(-46.5, -42, z)]));
  if (/^nogaE[1-4]$/.test(co)) { const v = Number(co.at(-1)); return siatka(nogaSzturmowca, [-7, 11, -7, 7.5, -50, 8], 0.32, (z) => (z > -36 ? [0, 1, 1 - st(-26, -19, z)] : [1, 2, 1 - st(-46.5, -42, z)]), kamuflaz(v)); }
  if (/^miedMiesz[1-3]$/.test(co)) return siatka(miednicaMieszczanska(Number(co.at(-1))), [-28, 28, -29, 29, -40, 5], 0.7, () => [0, 0, 0]);
  if (/^miedSuk[1-4]$/.test(co)) return siatka(miednicaGalowa(Number(co.at(-1))), [-30, 30, -30, 30, -44, 5], 0.75, () => [0, 0, 0]);
  if (co === 'miedS') return siatka(miednicaSzturmowca, [-9, 9, -11, 11, -9, 6], 0.32, () => [0, 0, 0]);
  if (/^miedE[1-4]$/.test(co)) { const v = Number(co.at(-1)); return siatka(miednicaSzturmowca, [-9, 9, -11, 11, -9, 6], 0.32, () => [0, 0, 0], kamuflaz(v)); }
  if (co === 'helm') return siatka(helmSzturmowca, [-10.5, 10.5, -10, 10, -11, 11], 0.16, () => [0, 0, 0]);
  if (/^helmE[1-4]$/.test(co)) { const v = Number(co.at(-1)); return siatka(helmElitarny(v), [-10.5, 10.5, -10, 10, -11, 14], 0.16, () => [0, 0, 0], kamuflaz(v)); }
  if (co === 'helmD') return siatka(helmDroida, [-10.5, 10.5, -10, 10, -11, 17.5], 0.16, () => [0, 0, 0]);
  if (co === 'helmG') return siatka(helmGanda, [-10.5, 10.5, -10, 10, -11, 11], 0.16, () => [0, 0, 0]);
  if (co === 'helmW') return siatka(helmWookiego, [-10.5, 10.5, -11, 11, -12, 12], 0.16, () => [0, 0, 0]);
  if (co === 'miedD') return siatka(miednicaDamska, [-9, 9, -11, 11, -9, 6], 0.36, () => [0, 0, 0]);
  if (co === 'miedW') return siatka(miednicaWilka, [-12.5, 9, -11.5, 11.5, -23.5, 6], 0.34, () => [0, 0, 0]);
  if (co === 'nogaW') return siatka(nogaWilka, [-7, 10, -7.5, 7.5, -50, 8], 0.32, (z) => (z > -36 ? [0, 1, 1 - st(-26, -19, z)] : [1, 2, 1 - st(-46.5, -42, z)]));
  if (co === 'rekaW') return siatka(rekaWilka(), [-6.5, 6.5, -7, 7, -40, 7], 0.3, (z) => [0, 1, 1 - st(-19, -13, z)]);
  if (co === 'miedP') return siatka(miednicaPrzemytnika, [-9, 9, -11, 11, -9, 6], 0.34, () => [0, 0, 0]);
  if (co === 'mied') return siatka(miednica, [-9, 9, -11, 11, -9, 6], 0.36, () => [0, 0, 0]);
  if (co === 'tul') { STOPIEN = b === 'moff' ? b : Number(b) || 3; const v = /^pancerzE([1-4])$/.exec(a)?.[1], m = siatka(TULOWIE[a], [-9.5, 10.5, -14, 14, -9, 35], 0.36, (z) => [0, 1, st(1, 12, z)], v ? kamuflaz(Number(v)) : null); STOPIEN = 3; return m; }
  if (co === 'plecak') return siatka(plecak(Number(a), b[0] === '1', b[1] === '1'), [-31, 11, -13, 13, -10, 36], 0.46, () => [1, 1, 0]);      // sztywny, trzyma się klatki piersiowej
  if (co === 'rolka') return siatka(rolka, [-4.4, 4.4, -11.6, 11.6, -4.4, 4.4], 0.3, () => [0, 0, 0]);
  if (co === 'reka' && a.startsWith('pancerz')) { const v = /^pancerzE([1-4])$/.exec(a)?.[1], pole = v ? rekaSzturmowca() : a === 'pancerz' ? rekaPancerna() : a === 'pancerzO' ? rekaOficera() : a === 'pancerzS' ? rekaSzturmowca() : rekaDamska(); return siatka(pole, [-6, 6, -6.5, 6.5, -39.5, 7], 0.31, (z) => [0, 1, 1 - st(-19, -13, z)], v ? kamuflaz(Number(v)) : null); }
  if (co === 'reka') return siatka(reka(Number(a), Number(b)), [-6, 6, -6.5, 6.5, -39.5, 6], 0.33, (z) => [0, 1, 1 - st(-19, -13, z)]);
  if (GLOWY[a].model === 'wilk') return siatka(glowaWilka(), [-10.5, 13, -10, 10, -14.5, 14.5], 0.26, () => [0, 0, 0]);
  return siatka(GLOWY[a].w.profil ? glowaPortretowa(GLOWY[a].w.profil) : glowa(GLOWY[a].w), TWARZE[a]?.plec === 'k' ? [-15, 10, -10, 10, -16, 13] : [-12, 9.5, -9, 9, -14.5, 11], 0.29, () => [0, 0, 0]);
}
// Miejsce głowy na ekranie względem stóp, dla malowanej głowy na ciele z modelu: środek czaszki [x, y w dół] w px, głębokość, kierunek twarzy (jak kat) i przechył.
function miejsceGlowy(z, kat, skala) {
  const [p, [F, , U]] = kosci(z).glowa, s = skala * SKALA, q = doWidoku(p, kat, 1), f = doWidoku([F[0], F[1], 0], kat, 1), u = doWidoku(U, kat, 1);
  return { x: q[0] * s, y: q[1] * s, z: q[2], kat: Math.atan2(f[2] / 0.906, f[0]), przechyl: Math.atan2(u[0], -u[1]) };
}

const JED = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
function bryla(b) {                                      // rekwizyt jako siatka: kapsuła, elipsoida albo zaokrąglone pudełko
  const V = [], I = [], S = 14, D = 20, os = b.t === 'k' ? (() => { const w = roz(b.b, b.a), U = dlug(w) > 1e-3 ? jed(w) : [0, 0, 1], F = prost(abs(U[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0], U); return [F, krz(U, F), U]; })() : b.o.map(jed), m = (c) => [0, 1, 2].map((i) => os[0][i] * c[0] + os[1][i] * c[1] + os[2][i] * c[2]);
  for (let i = 0; i <= S; i++) for (let j = 0; j <= D; j++) {
    const a = i / S * Math.PI, q = j / D * 2 * Math.PI; let n = [sin(a) * cos(q), sin(a) * sin(q), cos(a)], p, nn = n;
    if (b.t === 'k') p = add(n[2] >= 0 ? b.b : b.a, m(n), n[2] >= 0 ? b.rb ?? b.ra : b.ra);
    else if (b.t === 'e') { p = add(b.c, m(n.map((v, l) => v * b.h[l]))); nn = jed(n.map((v, l) => v / b.h[l])); }
    else { const w = (v) => Math.sign(v) * abs(v) ** 0.16; n = [w(sin(a)) * w(cos(q)), w(sin(a)) * w(sin(q)), w(cos(a))]; p = add(b.c, m(n.map((v, l) => v * b.h[l]))); nn = jed(n.map((v) => Math.sign(v) * abs(v) ** 9)); }
    V.push(...p, ...jed(m(nn)), 1, 0, 0, 0, 0); if (i < S && j < D) { const x = i * (D + 1) + j, y = x + D + 1; I.push(x, y, x + 1, x + 1, y, y + 1); }
  }
  return { V: new Float32Array(V), I: new Uint32Array(I) };
}
function scena(cv) {
  const g = cv.getContext('webgl2', { antialias: true, alpha: true, preserveDrawingBuffer: true }); if (!g) throw new Error('Ta przeglądarka nie włączyła WebGL 2.');
  const pr = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, FS]]) { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); g.attachShader(pr, x); }
  g.linkProgram(pr); if (!g.getProgramParameter(pr, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(pr)); g.useProgram(pr); g.enable(g.DEPTH_TEST); g.enable(g.SCISSOR_TEST);
  const u = new Proxy({}, { get: (o, n) => (o[n] ??= g.getUniformLocation(pr, n)) }), siatki = {}; let reku = {}, plotnoP = {};
  const wgraj = (m, B) => {
    B.a ||= g.createVertexArray(); g.bindVertexArray(B.a); B.v ||= g.createBuffer(); B.i ||= g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, B.v); g.bufferData(g.ARRAY_BUFFER, m.V, g.STATIC_DRAW); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, B.i); g.bufferData(g.ELEMENT_ARRAY_BUFFER, m.I, g.STATIC_DRAW);
    for (const [l, n, o] of [[0, 3, 0], [1, 3, 12], [2, 2, 24], [3, 3, 32]]) { g.enableVertexAttribArray(l); g.vertexAttribPointer(l, n, g.FLOAT, false, 44, o); } B.n = m.I.length; return B;
  };
  const miedN = (dol) => STROJE[dol].mied || (STROJE[dol].damski ? 'miedD' : 'mied'), daj = (n) => (siatki[n] ||= wgraj(czescModelu(n), {}));
  g.uniform2f(u.uWy, -1e3, 1e3); const glowy3d = rysownikGlow(g); g.useProgram(pr);      // głowy z malowanych plansz
  // Rysuje postać w prostokącie [x, y, w, h] płótna (px od góry). o: { z poza, kat, skala, stopy [x, y], gora, dol, glowa, glowa3d: [siatka, obraz, podniesienie], plecak 1–3, rolki: skóry na plecaku, np. 'DDR', czesci, rozsuniecie }
  function postac([x, y, w, h], o, czysc = true) {
    const s = o.skala * SKALA, V = JED.map((v) => { const q = doWidoku(v, o.kat, 1); return [q[0], -q[1], q[2]]; }), U = ubior(o.gora, o.dol, o.ubior), L = kosci(o.z, U ? U.bark : STROJE[o.gora].damski ? 8.6 : BARK, STROJE[o.dol].damski ? 4.9 : BIODRO), pal0 = paleta(o.gora, o.dol, o.glowa, o.skora), pal = U ? (cz) => barwyU(pal0(cz), cz, U.u) : pal0, Y = cv.height - y - h;
    g.useProgram(pr); g.viewport(x, Y, w, h); g.scissor(x, Y, w, h); if (czysc) { g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); }
    g.uniformMatrix3fv(u.uV, false, V.flat()); g.uniform1f(u.uR, 1 / 260); const C = [], D = [], wi = (p) => [0, 1, 2].map((i) => p[0] * V[0][i] + p[1] * V[1][i] + p[2] * V[2][i]), rs = o.rozsuniecie || 0;
    for (const [a, b, r, c] of L.kap) { C.push(...wi(a), r); D.push(...wi(b), rs || o.czesci ? -1 : c); } g.uniform4fv(u.uC, C); g.uniform4fv(u.uD, D);
    const gdzie = (dx, dy) => g.uniform4f(u.uE, 2 * s / w, 2 * s / h, 2 * (o.stopy[0] + dx * rs * s) / w - 1, 1 - 2 * (o.stopy[1] + dy * rs * s) / h);
    const rysuj = (B, ko, q, cz, P, m = 1, gr = 0) => { g.bindVertexArray(B.a); while (ko.length < 3) ko = [...ko, ko[0]]; g.uniform3fv(u.uO, ko.flatMap((k) => k[0])); g.uniform1fv(u.uQ, [...q, 0, 0, 0].slice(0, 3)); g.uniformMatrix3fv(u.uA, false, ko.flatMap((k) => k[1].flat())); g.uniform1f(u.uM, m); g.uniform1f(u.uG, gr); g.uniform1f(u.uCz, cz); g.uniform4fv(u.uP, P.flat()); g.drawElements(g.TRIANGLES, B.n, g.UNSIGNED_INT, 0); };
    const przed = o.przed !== undefined, ma = (n) => (przed ? n.startsWith('reka') : n !== 'glowa' || !o.bezGlowy) && (!o.czesci || o.czesci.includes(n)), strona = Math.sin(o.kat) > -0.2 ? -1 : 1, [tulN, rekaN] = U ? [U.tul, U.reka] : goraCzesci(o.gora), helmU = U?.u.glowa;
    g.uniform1f(u.uZ, przed ? o.przed : -1e9);      // przed: tylko ręce i rekwizyty bliżej kamery niż ta głębokość, na malowaną głowę
    if (ma('nogi')) { gdzie(0, 14); const P = pal('nogi'); rysuj(daj(U?.mied || miedN(o.dol)), [L.tulow[0]], [0], 3, P); for (const i of [0, 1]) rysuj(daj(U?.noga || nogaN(o.dol, i)), L.nogi[i], [0, -UDO, -UDO - GOLEN], 2, P, i ? 1 : -1); }
    if (ma('tulow')) { gdzie(0, 0); rysuj(daj(tulN), L.tulow, [0, 0], 3, pal('tulow'), 1, (o.z.oddech || 0) * 0.008); }
    if (o.plecak && siatki[nazwaPlecaka(o.plecak, o.gora, o.ubior)] && !przed && !rs && !o.czesci) { gdzie(0, 0); rysuj(daj(nazwaPlecaka(o.plecak, o.gora, o.ubior)), L.tulow, [0, 0], 3, STROJE[o.gora].helm ? PALETA_WOJSKA : PALETA_PLECAKA);
      const [O, A] = L.tulow[1], sr = srodekPlecaka(o.plecak, U ? U.damski : STROJE[o.gora].damski, nazwaPlecaka(o.plecak, o.gora, o.ubior).endsWith('1')), M6 = ROLKI(o.plecak); if (o.rolki && siatki.rolka) [...o.rolki].slice(0, 6).forEach((n, i) => rysuj(daj('rolka'), [[add(add(O, A[0], sr + M6[i][0]), A[2], M6[i][1]), A]], [0], 9, PALETY_SKOR[n])); }
    for (const i of [0, 1]) if (ma(i ? 'rekaP' : 'rekaL')) { gdzie((i ? 1 : -1) * strona * 13, 0); rysuj(daj(rekaN), L.rece[i], [0, -RAMIE], 4 + i, pal('rece'), i ? 1 : -1); }
    const rozmiar = o.glowa3d && glowy3d.zeZdjec(o.glowa3d[0]) ? 1 : 1.13;      // czapki: głowy z plansz są większe niż ta ze zdjęć
    if (U && !rs && !o.czesci) for (const [m, n, zest] of U.dodatki) {
      const P = paletaU(zest), rk = ['barki', 'ramiona', 'przedramie'].includes(m), ng = ['uda', 'kolana', 'golenie', 'buty'].includes(m); if (przed && !rk) continue; gdzie(0, 0);
      if (rk) for (const i of [0, 1]) rysuj(daj(n), L.rece[i], [0, -RAMIE], 4 + i, P, i ? 1 : -1); else if (ng) for (const i of [0, 1]) rysuj(daj(n), L.nogi[i], [0, -UDO, -UDO - GOLEN], 2, P, i ? 1 : -1);
      else if (m === 'pas') rysuj(daj(n), L.tulow, [0, 0], 3, P); else if (m === 'spodnie') rysuj(daj(n), [L.tulow[0]], [0], 3, P); else rysuj(daj(n), [m === 'czapka' ? [L.glowa[0], L.glowa[1].map((v) => v.map((q) => q * rozmiar))] : L.glowa], [0], 1, P);
    }
    if (o.okulary && !helmU && !przed && o.glowa3d) { const P = Array(16).fill([...o.okulary[0], 0.5]); P[AKCENT] = [...o.okulary[1], 0.5]; gdzie(0, 0); rysuj(daj('okulary'), [L.glowa], [0], 1, P); }
    if (helmU) { /* hełm zestawu zastępuje głowę */ } else if (o.glowa3d) { glowy3d.rysuj(...o.glowa3d, L.glowa, V, [2 * s / w, 2 * s / h, 2 * o.stopy[0] / w - 1, 1 - 2 * o.stopy[1] / h], 1 / 260, U?.u.czapka ? rozmiar : 0); g.useProgram(pr); }
    if (helmU) { /* narysowany wyżej */ } else if (STROJE[o.gora].helm) { if (!przed && (!o.czesci || o.czesci.includes('glowa'))) { gdzie(0, -13); rysuj(daj(helmN(o.gora)), [L.glowa], [0], 1, pal('tulow')); } } else if (STROJE[o.gora].glowaM) { if (!przed && (!o.czesci || o.czesci.includes('glowa'))) { gdzie(0, -13); rysuj(daj(`gl_${STROJE[o.gora].glowaM}`), [L.glowa], [0], 1, pal('glowa')); } } else if (ma('glowa') && !o.glowa3d) { gdzie(0, -13); rysuj(daj(`gl_${o.glowa}`), [L.glowa], [0], 1, pal('glowa')); }
    if (STROJE[o.gora].peleryna && !U?.u.gora && !rs && !przed && (!o.czesci || o.czesci.includes('tulow'))) {      // materiał ma dwie strony i nie bierze cieni od kapsuł, bo na nich leży
      gdzie(0, 0); g.uniform1f(u.uW, 1); g.uniform4fv(u.uD, D.map((v, i) => (i % 4 === 3 ? -1 : v))); plotnoP = wgraj(peleryna(L, o.z.czas || 0, STROJE[o.gora]), plotnoP); rysuj(plotnoP, [[[0, 0, 0], JED]], [0], 9, Array.from({ length: 16 }, (_, i) => (i === METAL && STROJE[o.gora].lamowka) || STROJE[o.gora].peleryna)); g.uniform1f(u.uW, 0); g.uniform4fv(u.uD, D);
    }
    if (!rs && !o.czesci) { gdzie(0, 0); for (const b of rekwizyty(o.z, L.dl[0], L.dl[1])) { reku = wgraj(bryla(b), reku); rysuj(reku, [[[0, 0, 0], JED]], [0], 9, Array(16).fill([b.kol[0] / 290, b.kol[1] / 290, b.kol[2] / 290, b.sw ? 0 : b.kol[3] || 0.2])); } }
  }
  const przygotuj = () => ['mied', 'noga1', 'noga0', 'noga2', 'noga3', 'noga4', 'miedD', 'reka_pancerz', 'reka_pancerzD', 'reka_pancerzO', 'reka_1.5_0', 'reka_1.1_0', 'reka_1.1_1', ...Object.keys(TULOWIE).map((k) => `tul_${k}`), ...Object.values(STROJE).filter((s) => s.stopien).map((s) => `tul_${s.kroj}_${s.stopien}`), ...Object.keys(GLOWY).map((k) => `gl_${k}`)].map((n) => () => daj(n));
  // Same siatki bez szkieletu, na kwadrat w × w w rogu płótna; środek rysunku w (px, py).
  function rzeczy(w, { rz, kat }, skala, px, py) {
    const s = skala * SKALA, V = JED.map((v) => { const q = doWidoku(v, kat, 1); return [q[0], -q[1], q[2]]; }), Y = cv.height - w; g.useProgram(pr); g.viewport(0, Y, w, w); g.scissor(0, Y, w, w); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    g.uniformMatrix3fv(u.uV, false, V.flat()); g.uniform1f(u.uR, 1 / 260); g.uniform4fv(u.uC, Array(44).fill(0)); g.uniform4fv(u.uD, Array.from({ length: 44 }, (_, i) => (i % 4 === 3 ? -1 : 0))); g.uniform1f(u.uZ, -1e9); g.uniform1f(u.uW, 0); g.uniform1f(u.uG, 0); g.uniform1f(u.uCz, 9);
    g.uniform4f(u.uE, 2 * s / w, 2 * s / w, 2 * px / w - 1, 1 - 2 * py / w); g.uniform1fv(u.uQ, [0, 0, 0]); g.uniformMatrix3fv(u.uA, false, [JED, JED, JED].flat(2));
    for (const [n, P, z, m = 1, y = 0, wy = 0] of rz) { const B = siatki[n]; g.bindVertexArray(B.a); g.uniform3fv(u.uO, [0, y, wy, 0, y, wy, 0, y, wy]); g.uniform1f(u.uM, m); g.uniform2fv(u.uWy, z); g.uniform4fv(u.uP, P.flat()); g.drawElements(g.TRIANGLES, B.n, g.UNSIGNED_INT, 0); }
    g.uniform2f(u.uWy, -1e3, 1e3);
  }
  const czesci = (gora, dol, u) => { const U = ubior(gora, dol, u); return U ? [U.mied || miedN(dol), U.noga || nogaN(dol, 0), ...(U.noga ? [] : [nogaN(dol, 1)]), U.tul, U.reka, ...U.dodatki.map((d) => d[1]), ...(STROJE[gora].helm && !u.glowa ? [helmN(gora)] : [])] : czesciStroju(gora, dol); }, czesciStroju = (gora, dol) => [miedN(dol), ...new Set([nogaN(dol, 0), nogaN(dol, 1)]), ...goraCzesci(gora), ...(STROJE[gora].helm ? [helmN(gora)] : []), ...(STROJE[gora].glowaM ? [`gl_${STROJE[gora].glowaM}`] : [])];      // siatki potrzebne do stroju (bez głowy)
  return { postac, rzeczy, przygotuj, czesci, glowy3d, gotowa: (n) => !!siatki[n], wstaw: (n, m) => { siatki[n] ||= wgraj(m, {}); }, trojkaty: () => Object.values(siatki).reduce((s, b) => s + b.n / 3, 0) };
}

return { CZYNNOSCI, GLOWY, KROK_S, STROJE, czescModelu, ikona, miejsceGlowy, nazwaPlecaka, pozaW, przejscie, ruch, scena, ubior, wczytajCzynnosci };
})();
export const { GLOWY } = M_plynne;
export const { TWARZE } = M_twarze;
export const { NEUTRALNE } = M_szkielet;
export const { STROJE, CZYNNOSCI, wczytajCzynnosci, KROK_S, pozaW, ruch, przejscie, miejsceGlowy, czescModelu, nazwaPlecaka, ubior, ikona, scena } = M_plynne;
export const { siatkaGlowy, katWidoku, POLE, WIDOKI } = M_glowa3d;
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = (e) => { for (const n of e.data) { const gl = typeof n === 'object', m = gl ? siatkaGlowy(n.widoki, n.gatunek, n.punkty) : czescModelu(n); self.postMessage({ n: gl ? n.glowa : n, gl, m }, [m.V.buffer, m.I.buffer]); } };
