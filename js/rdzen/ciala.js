// Słońca i księżyce z ziarna (edytor MG: narzedzia/planety/ciala.html, zapis: api/ciala_wyglad.php).
//
// Serwer trzyma najwyżej kilka liczb na ciało (tabela ciala_wyglad), a bez wpisu MG nic: wygląd wynika z nazwy ciała.
// Wszystko liczy przeglądarka, i to tylko wtedy, gdy tarcza jest na tyle duża, że szczegół widać:
//   - mała tarcza (słońce do 12 px, księżyc do 14 px): zwykłe koło z gradientem, bez tekstury (tarczaSlonca/Ksiezyca
//     zwracają null, a scena rysuje po staremu, w barwie z parametrów: barwaKsiezyca);
//   - większa: kula pseudo 3D. Raz na ciało powstaje mapa powierzchni (równoodległościowa, 256 albo 512 px szerokości),
//     a obraz tarczy to jej rzut na kulę z gotowej tabeli pikseli dla danego rozmiaru: obrót to tylko przesunięcie
//     kolumny, więc nowa klatka kosztuje kilka milisekund i powstaje tylko, gdy coś się zmieni o pół piksela;
//   - słońce z fluktuacjami odświeża obraz najwyżej 10 razy na sekundę i nie większy niż 256 px (scena go powiększa).

const TAU = Math.PI * 2;

// ---------- parametry ----------
// [najmniej, najwięcej]. Te same zakresy sprawdza serwer (api/ciala_wyglad.php CIALA_PARAMETRY).
export const PARAMETRY = {
  slonce: {
    z: [0, 4294967295],      // ziarno
    g: [1, 12],              // granulacja: drobne komórki konwekcji (rozmiar i kontrast)
    p: [0, 12],              // plamy: liczba grup plam
    j: [0, 12],              // jasne pola: miejsca mocnej intensywności (pochodnie)
    c: [0, 12],              // ciemniejsze obszary: rozległe miejsca słabszej intensywności
    f: [0, 12],              // fluktuacje: delikatne migotanie w czasie
    o: [0, 12],              // ściemnienie brzegu tarczy
    k: [0, 12],              // korona: wielkość łuny
  },
  ksiezyc: {
    z: [0, 4294967295],
    b: [1, 12],              // jasność skały
    o: [0, 5],               // odcień (ODCIENIE)
    k: [0, 12],              // kratery
    m: [0, 12],              // ciemne równiny (morza lawy)
    r: [0, 12],              // rzeźba: nierówności poza kraterami
    j: [0, 12],              // jasne promienie wokół młodych kraterów
    l: [0, 12],              // lód na biegunach (0: sucha skała)
  },
};
export const NAZWY = {
  slonce: { g: 'Granulacja', p: 'Plamy', j: 'Jasne pola', c: 'Ciemniejsze obszary', f: 'Fluktuacje', o: 'Ściemnienie brzegu', k: 'Korona' },
  ksiezyc: { b: 'Jasność skały', o: 'Odcień', k: 'Kratery', m: 'Ciemne równiny', r: 'Rzeźba', j: 'Jasne promienie', l: 'Lód na biegunach' },
};
export const ODCIENIE = ['szary', 'beżowy', 'rdzawy', 'siarkowy', 'chłodny', 'ciemny bazalt'];
const BARWY_ODCIENI = [[1, 1, 1], [1.06, 0.99, 0.9], [1.14, 0.9, 0.76], [1.1, 1.04, 0.74], [0.93, 0.98, 1.06], [0.86, 0.87, 0.9]];

// Ziarno z nazwy (FNV-1a), żeby każde ciało bez wpisu MG wyglądało zawsze tak samo.
export function hashTekstu(t) {
  let h = 0x811c9dc5;
  for (const z of String(t).toLowerCase()) { h ^= z.codePointAt(0); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
function losowa(ziarno) {                                  // mulberry32: liczby 0–1
  let a = ziarno >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const ogranicz = (v, [a, b]) => Math.max(a, Math.min(b, Math.round(v)));

// Pełne parametry: domyślne z klucza ciała (nazwy), nadpisane ustawieniami MG (nadpis: obiekt albo null).
// Większość księżyców: jednolita szara albo beżowa skała z kraterami, bez lodu. Słońca: umiarkowanie aktywne.
export function parametry(rodzaj, klucz, nadpis) {
  const los = losowa(hashTekstu(`${rodzaj}|${klucz}`)), d = { z: hashTekstu(`z|${klucz}`) };
  if (rodzaj === 'slonce') Object.assign(d, { g: 4 + Math.floor(los() * 6), p: Math.floor(los() * los() * 9), j: 2 + Math.floor(los() * 6),
    c: 1 + Math.floor(los() * 5), f: 3 + Math.floor(los() * 5), o: 5 + Math.floor(los() * 4), k: 4 + Math.floor(los() * 5) });
  else {
    const u = los();
    Object.assign(d, { b: 3 + Math.floor(los() * 6), o: u < 0.55 ? 0 : u < 0.8 ? 1 : u < 0.88 ? 5 : u < 0.94 ? 2 : u < 0.97 ? 4 : 3,
      k: 5 + Math.floor(los() * 7), m: los() < 0.4 ? Math.floor(los() * 8) : 0, r: 3 + Math.floor(los() * 6),
      j: los() < 0.3 ? 2 + Math.floor(los() * 6) : 0, l: los() < 0.1 ? 2 + Math.floor(los() * 6) : 0 });
  }
  if (nadpis && typeof nadpis === 'object') for (const [k, zakres] of Object.entries(PARAMETRY[rodzaj])) if (nadpis[k] != null && Number.isFinite(+nadpis[k])) d[k] = ogranicz(+nadpis[k], zakres);
  return d;
}

// Średnia barwa księżyca (CSS) dla małej tarczy: oświetlona część rysowana zwykłym kołem.
export function barwaKsiezyca(p) {
  const a = albedo(p) * 1.25, [r, g, b] = BARWY_ODCIENI[p.o] || BARWY_ODCIENI[0];
  const c = (v) => Math.max(0, Math.min(255, Math.round(255 * a * v * (1 + 0.15 * (p.l || 0) / 12))));
  return `rgb(${c(r)}, ${c(g)}, ${c(b)})`;
}
const albedo = (p) => (p.o === 5 ? 0.16 : 0.22) + p.b * 0.042;

// ---------- szum 3D na kuli (bez szwu na południku i ściśnięcia na biegunach) ----------
function hash3(x, y, z, s) {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(z, 0x9e3779b1) ^ s;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function szum(x, y, z, s) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const fx = x - xi, fy = y - yi, fz = z - zi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(hash3(xi, yi, zi, s), hash3(xi + 1, yi, zi, s), u), l(hash3(xi, yi + 1, zi, s), hash3(xi + 1, yi + 1, zi, s), u), v),
    l(l(hash3(xi, yi, zi + 1, s), hash3(xi + 1, yi, zi + 1, s), u), l(hash3(xi, yi + 1, zi + 1, s), hash3(xi + 1, yi + 1, zi + 1, s), u), v), w);
}
function fbm(x, y, z, s, okt) {
  let a = 0, amp = 0.5, f = 1, suma = 0;
  for (let i = 0; i < okt; i++) { a += amp * szum(x * f, y * f, z * f, s + i * 1013); suma += amp; amp *= 0.5; f *= 2.03; }
  return a / suma;
}
const gladko = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Punkty mapy W×H na kuli (y w górę, z do obserwatora przy długości 0).
function siatka(W) {
  const H = W / 2, P = new Float32Array(W * H * 3);
  for (let j = 0; j < H; j++) {
    const lat = Math.PI / 2 - (j + 0.5) / H * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
    for (let i = 0; i < W; i++) {
      const lon = (i + 0.5) / W * TAU - Math.PI, o = (j * W + i) * 3;
      P[o] = cl * Math.sin(lon); P[o + 1] = sl; P[o + 2] = cl * Math.cos(lon);
    }
  }
  return P;
}
function punkt(los) {                                       // losowy punkt na kuli: [x, y, z, szerokość]
  const y = los() * 2 - 1, a = los() * TAU, r = Math.sqrt(1 - y * y);
  return [r * Math.sin(a), y, r * Math.cos(a)];
}
// Wywołuje f(indeks, cięciwa) dla pikseli mapy w kole o promieniu kątowym `zasieg` wokół punktu c.
function wKole(W, P, c, zasieg, f) {
  const H = W / 2, lat = Math.asin(c[1]), lon = Math.atan2(c[0], c[2]);
  const j0 = Math.max(0, Math.floor((Math.PI / 2 - lat - zasieg) / Math.PI * H)), j1 = Math.min(H - 1, Math.ceil((Math.PI / 2 - lat + zasieg) / Math.PI * H));
  const z2 = (2 * Math.sin(Math.min(Math.PI, zasieg) / 2)) ** 2;
  for (let j = j0; j <= j1; j++) {
    const cl = Math.cos(Math.PI / 2 - (j + 0.5) / H * Math.PI);
    const szer = cl < 0.02 ? Math.PI : Math.min(Math.PI, zasieg / cl * 1.05);
    const i0 = Math.floor(((lon - szer + Math.PI) / TAU) * W), i1 = Math.ceil(((lon + szer + Math.PI) / TAU) * W);
    for (let ii = i0; ii <= i1 && ii - i0 < W; ii++) {
      const i = ((ii % W) + W) % W, o = (j * W + i) * 3;
      const dx = P[o] - c[0], dy = P[o + 1] - c[1], dz = P[o + 2] - c[2], d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < z2) f(j * W + i, Math.sqrt(d2), o);
    }
  }
}

// ---------- mapy powierzchni ----------
function mapaKsiezyca(p, W) {
  const H = W / 2, N = W * H, P = siatka(W), s = p.z | 0, los = losowa(p.z ^ 0x5bd1e995);
  const alb = new Float32Array(N), wys = new Float32Array(N), lod = new Float32Array(N);
  const a0 = albedo(p), prog = 0.66 - p.m * 0.022, rz = 0.012 + p.r * 0.0045;
  for (let n = 0; n < N; n++) {
    const x = P[n * 3], y = P[n * 3 + 1], z = P[n * 3 + 2];
    const duze = fbm(x * 1.6 + 7, y * 1.6, z * 1.6, s, 4), drobne = fbm(x * 9, y * 9, z * 9, s + 77, 3);
    const morze = p.m ? gladko(prog, prog + 0.07, fbm(x * 1.25 - 3, y * 1.25, z * 1.25, s + 31, 4)) : 0;
    alb[n] = a0 * (0.82 + 0.36 * (duze - 0.5) * 2 * 0.5 + 0.12 * (drobne - 0.5)) * (1 - 0.42 * morze);
    wys[n] = rz * (duze - 0.5) * 2 + rz * 0.5 * (drobne - 0.5) - 0.012 * morze;
    if (p.l) {                                              // czapy lodu: od bieguna, z poszarpanym brzegiem
      const granica = 1 - p.l * 0.028 + 0.05 * (fbm(x * 4, y * 4, z * 4, s + 9, 3) - 0.5);
      lod[n] = gladko(granica - 0.03, granica + 0.02, Math.abs(y));
    }
  }
  // Kratery: od wielkich basenów po drobne, w morzach rzadsze. Najmniejsze mają około piksela mapy.
  const minR = 1.4 * TAU / W, ile = Math.round(p.k * p.k * 5 * (W / 256));
  for (let c = 0; c < ile; c++) {
    const srodek = punkt(los), u = los(), R = Math.max(minR, 0.33 * Math.pow(0.03, Math.pow(u, 0.35)) * (0.6 + 0.4 * los()));
    if (R < minR * 1.01 && los() < 0.5) continue;
    const mlody = los() < 0.12, glebokosc = 0.32 * Math.pow(R, 0.85), promienie = mlody && p.j && R > 0.025;
    const t1 = [srodek[2], 0, -srodek[0]], d1 = Math.hypot(t1[0], t1[2]) || 1; t1[0] /= d1; t1[2] /= d1;
    const t2 = [srodek[1] * t1[2], srodek[2] * t1[0] - srodek[0] * t1[2], -srodek[1] * t1[0]];
    const fazy = [los() * TAU, los() * TAU, los() * TAU], czest = [5 + Math.floor(los() * 6), 11 + Math.floor(los() * 9), 23 + Math.floor(los() * 15)];
    wKole(W, P, srodek, R * (promienie ? 1.6 + p.j * 0.35 : 1.5), (n, cie, o) => {
      const d = cie / R;
      if (d < 1.5) {
        const rant = Math.exp(-(((d - 1) / 0.17) ** 2));
        if (d < 1) wys[n] += glebokosc * (d * d - 1) * 0.9;
        wys[n] += glebokosc * 0.32 * rant;
        alb[n] *= (d < 1 ? 0.94 + 0.06 * d : 1) * (1 + (mlody ? 0.28 : 0.06) * rant);
      }
      if (promienie && d > 0.9) {
        const k = Math.atan2(P[o] * t2[0] + P[o + 1] * t2[1] + P[o + 2] * t2[2], P[o] * t1[0] + P[o + 2] * t1[2]);
        const smuga = Math.max(0, Math.cos(czest[0] * k + fazy[0]) * 0.5 + Math.cos(czest[1] * k + fazy[1]) * 0.35 + Math.cos(czest[2] * k + fazy[2]) * 0.25 - 0.35);
        alb[n] *= 1 + p.j * 0.06 * smuga * Math.max(0, 1 - (d - 0.9) / (0.7 + p.j * 0.35));
      }
    });
  }
  return { W, H, alb, wys, lod };
}

function mapaSlonca(p, W) {
  const H = W / 2, N = W * H, P = siatka(W), s = p.z | 0, los = losowa(p.z ^ 0x27d4eb2f);
  const baza = new Float32Array(N), g1 = new Float32Array(N), g2 = new Float32Array(N), faza = new Float32Array(N);
  const gf = 46 - p.g * 2.2;                                 // większa granulacja: większe komórki, mocniejszy kontrast
  for (let n = 0; n < N; n++) {
    const x = P[n * 3], y = P[n * 3 + 1], z = P[n * 3 + 2];
    g1[n] = 0.7 * (1 - Math.abs(szum(x * gf, y * gf, z * gf, s) * 2 - 1)) + 0.3 * szum(x * gf * 0.4, y * gf * 0.4, z * gf * 0.4, s + 3);
    g2[n] = 0.7 * (1 - Math.abs(szum(x * gf + 19.7, y * gf, z * gf, s + 5) * 2 - 1)) + 0.3 * szum(x * gf * 0.4 + 7, y * gf * 0.4, z * gf * 0.4, s + 8);
    faza[n] = szum(x * 6, y * 6, z * 6, s + 11) * TAU * 3;
    const ciemne = gladko(0.5, 0.72, fbm(x * 1.4, y * 1.4, z * 1.4, s + 21, 3));
    const jasne = gladko(0.56, 0.78, fbm(x * 4.5, y * 4.5, z * 4.5, s + 41, 4)) * gladko(0.95, 0.2, Math.abs(y));
    baza[n] = 1 - p.c * 0.03 * ciemne + p.j * 0.025 * jasne;
  }
  // Grupy plam w pasach ±5–35° szerokości: cień (umbra) i półcień z włóknami, wokół jasne pola.
  for (let gi = 0; gi < p.p; gi++) {
    const lat = (5 + los() * 30) * Math.PI / 180 * (los() < 0.5 ? -1 : 1), lon = los() * TAU;
    const ile = 1 + Math.floor(los() * 5), rozrzut = 0.04 + los() * 0.08;
    for (let k = 0; k < ile; k++) {
      const la = lat + (los() - 0.5) * rozrzut, lo = lon + (los() - 0.5) * rozrzut * 2.5;
      const c = [Math.cos(la) * Math.sin(lo - Math.PI), Math.sin(la), Math.cos(la) * Math.cos(lo - Math.PI)];
      const u = 0.006 + los() * los() * 0.028;
      wKole(W, P, c, u * 6, (n, d, o) => {
        const q = d / u;
        if (q < 1) baza[n] *= 0.16 + 0.1 * q;
        else if (q < 2.3) baza[n] *= 0.55 + 0.12 * Math.sin(Math.atan2(P[o + 1] - c[1], P[o] - c[0]) * 14) + 0.2 * (q - 1) / 1.3;
        else baza[n] *= 1 + p.j * 0.012 * (1 - (q - 2.3) / 3.7);
      });
    }
  }
  return { W, H, baza, g1, g2, faza };
}

// ---------- rzut na kulę ----------
// Dla tarczy n×n: piksele w kole z ułamkiem długości (do przesuwania obrotem), wierszem mapy, normalną i krycie brzegu.
const tabele = new Map();
function tabela(n) {
  let t = tabele.get(n);
  if (t) return t;
  const idx = [], lon = [], lat = [], nx = [], ny = [], nz = [], al = [], hz = [], wp = [];
  for (let py = 0; py < n; py++) for (let px = 0; px < n; px++) {
    const x = (px + 0.5) / n * 2 - 1, y = 1 - (py + 0.5) / n * 2, rr = x * x + y * y;
    const kryje = Math.max(0, Math.min(1, (1 - Math.sqrt(rr)) * n / 2 + 0.5));
    if (kryje <= 0) continue;
    const z = Math.sqrt(Math.max(0, 1 - Math.min(1, rr)));
    idx.push(py * n + px); lon.push(Math.atan2(x, z) / TAU); lat.push((0.5 - Math.asin(Math.max(-1, Math.min(1, y))) / Math.PI));
    nx.push(x); ny.push(y); nz.push(z); al.push(Math.round(kryje * 255));
    // hz: cos szerokości (odległość od osi). wp: siła rzeźby, słabnie przy brzegu tarczy i biegunach, gdzie pochodne
    // z mapy są niedokładne (dawały jasne łuki po nocnej stronie).
    const c = Math.sqrt(x * x + z * z); hz.push(Math.max(1e-4, c)); wp.push(Math.min(1, z * 4) * Math.min(1, c * 3));
  }
  t = { n, ile: idx.length, idx: Int32Array.from(idx), lon: Float32Array.from(lon), lat: Float32Array.from(lat),
    nx: Float32Array.from(nx), ny: Float32Array.from(ny), nz: Float32Array.from(nz), al: Uint8Array.from(al),
    hz: Float32Array.from(hz), wp: Float32Array.from(wp) };
  if (tabele.size > 8) tabele.delete(tabele.keys().next().value);
  tabele.set(n, t);
  return t;
}

const ciala = new Map();                                    // klucz → {pk, mapa, obrazy: bok → {plotno, img, stan}}
function cialo(rodzaj, klucz, p, W) {
  const k = `${rodzaj}|${klucz}`, pk = JSON.stringify(p);
  let c = ciala.get(k);
  if (c && (c.pk !== pk || c.mapa.W < W)) { ciala.delete(k); c = null; }
  if (!c) {
    if (ciala.size >= 12) ciala.delete(ciala.keys().next().value);
    c = { pk, mapa: rodzaj === 'slonce' ? mapaSlonca(p, W) : mapaKsiezyca(p, W), obrazy: new Map() };
  } else ciala.delete(k);
  ciala.set(k, c);                                         // na koniec kolejki: ostatnio użyte
  return c;
}
const bok = (rPx, maks) => Math.max(16, Math.min(maks, 2 ** Math.ceil(Math.log2(Math.max(1, rPx * 2)))));
function obraz(c, n) {                                      // płótno tarczy danego boku (kilka naraz w edytorze)
  let o = c.obrazy.get(n);
  if (!o) {
    if (c.obrazy.size >= 4) c.obrazy.delete(c.obrazy.keys().next().value);
    const plotno = document.createElement('canvas'); plotno.width = plotno.height = n;
    o = { plotno, img: plotno.getContext('2d').createImageData(n, n), stan: '' };
    c.obrazy.set(n, o);
  }
  return o;
}

// Tarcza słońca o promieniu rPx (piksele urządzenia) albo null, gdy wystarczy zwykłe koło. rgb: barwa klasy gwiazdy,
// t: czas w sekundach (fluktuacje i obrót, 27 dni na obrót). Zwraca płótno n×n z przezroczystym tłem.
export function tarczaSlonca(klucz, p, rPx, rgb, t, wymus = false) {
  if (rPx < 12 && !wymus) return null;
  const n = bok(rPx, p.f ? 256 : 512);
  const c = cialo('slonce', klucz, p, rPx > 150 ? 512 : 256);
  const krokCzasu = p.f && rPx >= 20 ? Math.floor(t * 10) : 0;
  const obrot = ((t / (27 * 86400)) % 1 + 1) % 1, kol = Math.round(obrot * c.mapa.W);
  const stan = `${n}|${kol}|${krokCzasu}|${rgb}`;
  const ob = obraz(c, n);
  if (ob.stan === stan) return ob.plotno;
  const px = ob.img.data, T = tabela(n), { W, H, baza, g1, g2, faza } = c.mapa;
  const u = 0.35 + p.o * 0.045, ampG = 0.03 + p.g * 0.007, ampF = p.f * 0.01, tt = krokCzasu / 10;
  const ogolem = 1 + p.f * 0.0025 * (Math.sin(tt * 0.9) + 0.6 * Math.sin(tt * 2.3 + 1));
  // Barwa klasy wyraźniej nasycona (z daleka gwiazda jest prawie biała, z bliska widać jej odcień): brzeg i plamy
  // w barwie głębokiej, środek jaśniejszy, ale nie biały.
  const [r0, g0, b0] = (() => { const c = rgb || [255, 244, 225], m = Math.max(...c); return c.map((v) => Math.max(0, m - (m - v) * 2.4)); })();
  const hr = r0 + (255 - r0) * 0.45, hg = g0 + (255 - g0) * 0.45, hb = b0 + (255 - b0) * 0.45;
  px.fill(0);
  for (let i = 0; i < T.ile; i++) {
    const kx = ((Math.floor((T.lon[i] + 0.5) * W) + kol) % W + W) % W, ky = Math.min(H - 1, Math.floor(T.lat[i] * H)), m = ky * W + kx;
    const a = 0.5 + 0.5 * Math.sin(tt * 1.7 + faza[m]);
    const gran = (g1[m] * a + g2[m] * (1 - a)) - 0.5;
    const mu = T.nz[i], brzeg = 1 - u * (1 - mu) - 0.2 * (1 - mu) * (1 - mu);
    const I = Math.max(0, (baza[m] + gran * (ampG + ampF)) * brzeg * ogolem);
    const s = Math.max(0, Math.min(1, (I - 0.45) / 0.6)), k = Math.min(1.3, 0.25 + 0.85 * I);
    const o = T.idx[i] * 4;
    px[o] = Math.min(255, (r0 * (1 - s) + hr * s) * k); px[o + 1] = Math.min(255, (g0 * (1 - s) + hg * s) * k);
    px[o + 2] = Math.min(255, (b0 * (1 - s) + hb * s) * k); px[o + 3] = T.al[i];
  }
  ob.plotno.getContext('2d').putImageData(ob.img, 0, 0);
  ob.stan = stan;
  return ob.plotno;
}

// Kierunek światła w układzie tarczy (x w prawo, y w górę, z do obserwatora) z fazy jak w scenie (sciezkaSwiatla):
// faza = cos(kąt słońce–ciało–obserwator), strona 1: słońce z prawej.
export function swiatlo(faza, strona) {
  const f = Math.max(-1, Math.min(1, faza)), s = Math.sqrt(1 - f * f);
  return [strona * s, 0, f];
}

// Tarcza księżyca albo null (mała: scena rysuje fazę kołem w barwaKsiezyca). lonWidoku: długość (stopnie) punktu pod
// obserwatorem; 0 = strona zwrócona do planety (księżyce mają obrót związany). L: wektor światła (swiatlo()).
export function tarczaKsiezyca(klucz, p, rPx, lonWidoku, L, wymus = false) {
  if (rPx < 14 && !wymus) return null;
  const n = bok(rPx, 512);
  const c = cialo('ksiezyc', klucz, p, rPx > 120 ? 512 : 256);
  const { W, H, alb, wys, lod } = c.mapa;
  const kol = Math.round(((lonWidoku / 360) % 1 + 1) % 1 * W);
  const krokL = n / 2;                                       // pół piksela na brzegu tarczy
  const stan = `${n}|${kol}|${Math.round(L[0] * krokL)}|${Math.round(L[2] * krokL)}`;
  const ob = obraz(c, n);
  if (ob.stan === stan) return ob.plotno;
  // Duża tarcza w ruchu (okręt krąży po orbicie): nowy obraz najwyżej co 120 ms; różnica to ułamek stopnia.
  const teraz = performance.now();
  if (ob.stan && n >= 256 && teraz - (ob.kiedy || 0) < 120 && ob.stan.split('|')[0] === String(n)) return ob.plotno;
  ob.kiedy = teraz;
  const px = ob.img.data, T = tabela(n);
  const [tr, tg, tb] = BARWY_ODCIENI[p.o] || BARWY_ODCIENI[0];
  const wypukl = 1.7, dLon = TAU / W, dLat = Math.PI / H;
  px.fill(0);
  for (let i = 0; i < T.ile; i++) {
    const kx = ((Math.floor((T.lon[i] + 0.5) * W) + kol) % W + W) % W, ky = Math.min(H - 1, Math.floor(T.lat[i] * H)), m = ky * W + kx;
    const x = T.nx[i], y = T.ny[i], z = T.nz[i], hz = T.hz[i], wp = wypukl * T.wp[i];
    // Normalna z nachyleniem terenu: pochodne wysokości na wschód i północ.
    const dE = (wys[ky * W + (kx + 1) % W] - wys[ky * W + (kx + W - 1) % W]) / (2 * dLon * Math.max(0.2, hz));
    const dN = (wys[Math.max(0, ky - 1) * W + kx] - wys[Math.min(H - 1, ky + 1) * W + kx]) / (2 * dLat);
    let mx = x - wp * (dE * z / hz + dN * (-y * x / hz)), my = y - wp * (dN * hz), mz = z - wp * (dE * -x / hz + dN * (-y * z / hz));
    const dl = 1 / Math.sqrt(mx * mx + my * my + mz * mz); mx *= dl; my *= dl; mz *= dl;
    const ndl = mx * L[0] + my * L[1] + mz * L[2], ndlG = x * L[0] + z * L[2];
    // Rozproszenie jak na Księżycu (Lommel–Seeliger, tarcza bez ciemnienia przy pełni) z odrobiną Lamberta.
    const swiatlo = ndl > 0 && ndlG > -0.05 ? 0.62 * 2 * ndl / (ndl + Math.max(0.08, z)) + 0.38 * ndl : 0;
    const zm = gladko(-0.05, 0.06, ndlG);                   // miękki terminator
    const a = alb[m], l = lod[m], I = (swiatlo * zm + 0.012) * 255 * 1.45;
    const o = T.idx[i] * 4;
    const ar = a * (tr * (1 - l) + 0.95 * l) + l * 0.55, ag = a * (tg * (1 - l) + 0.98 * l) + l * 0.6, ab = a * (tb * (1 - l) + 1.04 * l) + l * 0.66;
    px[o] = Math.min(255, ar * I); px[o + 1] = Math.min(255, ag * I); px[o + 2] = Math.min(255, ab * I); px[o + 3] = T.al[i];
  }
  ob.plotno.getContext('2d').putImageData(ob.img, 0, 0);
  ob.stan = stan;
  return ob.plotno;
}
