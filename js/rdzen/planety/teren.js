'use strict';
// Teren, tekstura i światło planety z ziarna (narzedzia/planety/MECHANIKA.md 29). Jedno źródło dla prototypu planety
// (kula, zdjęcie z orbity, powierzchnia) i dla okna mostka (js/rdzen/planety/tekstura_worker.js).
//
// To zwykły skrypt, nie moduł: prototyp ładuje go przez <script src>, także z dysku, a Worker przez importScripts.
// Bieżąca planeta jest jedna: S (ziarno), P (parametry), OBW_M (obwód). Ustawia ją ustawPlanete().
// Zmiana wzorów zmienia już odkryte planety: lądy, skany i lądowiska zapisane w bazie. Nie zmieniać bez decyzji MG.

// ---------- Jądro ziarna: hash na liczbach całkowitych (ten sam wzór da się przepisać 1:1 do PHP) ----------
function hash(s, x, y) {
  let h = Math.imul((s | 0) ^ 0x9E3779B9, 0x85EBCA6B);
  h = Math.imul(h ^ (x | 0), 0x27D4EB2D); h ^= h >>> 15;
  h = Math.imul(h ^ (y | 0), 0x85EBCA6B); h ^= h >>> 13;
  h = Math.imul(h, 0xC2B2AE35); h ^= h >>> 16;
  return h >>> 0;
}
const los = (s, x, y) => hash(s, x, y) / 4294967296;            // 0…1
function szum(s, x, y) {                                          // szum wartości, −1…1
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = los(s, xi, yi), b = los(s, xi + 1, yi), c = los(s, xi, yi + 1), d = los(s, xi + 1, yi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
function fbm(s, x, y, okt) {
  let w = 0, a = 1, n = 0;
  for (let i = 0; i < okt; i++) { w += szum(s + i * 101, x, y) * a; n += a; a *= 0.5; x *= 2.03; y *= 2.03; }
  return w / n;
}

// ---------- Planeta z ziarna ----------
// Umiarkowana planeta tylko przy gwiazdach F, G, K, M (udziały jak w api/astro.php, bez O, B, A, WD, RG).
const GWIAZDY = {
  F: { nazwa: 'żółtobiała', udzial: 8,  swiatlo: [248, 247, 255], rosliny: [52, 138, 112] },
  G: { nazwa: 'żółta',      udzial: 15, swiatlo: [255, 244, 225], rosliny: [74, 138, 58] },
  K: { nazwa: 'pomarańczowa', udzial: 25, swiatlo: [255, 214, 170], rosliny: [112, 128, 48] },
  M: { nazwa: 'czerwony karzeł', udzial: 40, swiatlo: [255, 178, 135], rosliny: [52, 36, 58] },
};
function planeta(z) {
  let r = hash(z, 1, 0) % 88, typ = 'M';
  for (const [t, g] of Object.entries(GWIAZDY)) { if (r < g.udzial) { typ = t; break; } r -= g.udzial; }
  const L = 'ABCDEFGHJKLMNPRSTVXZ';
  return {
    z, typ, g: GWIAZDY[typ],
    nazwa: L[hash(z, 2, 0) % 20] + L[hash(z, 3, 0) % 20] + '-' + String(hash(z, 4, 0) % 10000).padStart(4, '0') + ' ' + 'bcd'[hash(z, 5, 0) % 3],
    morze: 4 + los(z, 6, 0) * 10,          // przesunięcie poziomu morza (m) — udział lądów
    wilg: (los(z, 7, 0) - 0.5) * 0.5,       // ogólna wilgotność
    gory: 0.6 + los(z, 8, 0) * 0.8,         // „szorstkość” gór
    doba: 18 + hash(z, 9, 0) % 20,
    srednica: Math.round((6000 + hash(z, 17, 0) % 14000) / 100) * 100,   // km; świat gry: obwód 64 km na 12 742 km średnicy
    ksiezyce: hash(z, 18, 0) % 4,
    woda: 0,                                // 0 zwykła, 1 sam ląd, 2 sam ocean (MECHANIKA.md 24)
    miasto: false, zabudowa: 70, oceany: 1, rejony: 6,                // planeta-miasto (MECHANIKA.md 19)
    cieplo: los(z, 10, 0),                 // od chłodnej do tropikalnej
    kwiat: ['#e8452c', '#f2c230', '#f4f0e6', '#d94f9a', '#ff7a2a'][hash(z, 11, 0) % 5],
    // Presety generatora (MECHANIKA.md 15): po 12 stopni w czterech kategoriach, z ziarna albo z adresu (&k= &b= &l= &g=).
    preset: { kont: 1 + hash(z, 12, 0) % 12, brzeg: 1 + hash(z, 13, 0) % 12, las: 1 + hash(z, 14, 0) % 12, gory: 1 + hash(z, 15, 0) % 12 },
  };
}

// ---------- Presety: rozdrobnienie lądów, linia brzegowa, lasy, góry ----------
const PRESETY = {
  kont: { nazwa: 'Rozdrobnienie kontynentów', stopnie: ['jeden duży kontynent otoczony wodą', 'dwa duże kontynenty', 'trzy kontynenty', 'cztery kontynenty',
    'pięć kontynentów', 'sześć kontynentów', 'siedem kontynentów (typ ziemski)', 'wiele średnich lądów wśród oceanów', 'bardzo dużo lądów różnej wielkości',
    'mrowie dużych wysp na oceanie', 'setki wysepek na oceanie', 'mrowie malutkich wysepek, wiele wulkanicznych'] },
  brzeg: { nazwa: 'Linia brzegowa', stopnie: ['niemal gładka', 'bardzo łagodna', 'łagodna', 'lekko falista', 'falista', 'urozmaicona',
    'losowa: od gładkiej do poszarpanej (typ ziemski)', 'wyraźnie wcięta', 'zatokowa', 'poszarpana', 'mocno poszarpana', 'bardzo poszarpana, fiordy'] },
  las: { nazwa: 'Udział lasu', stopnie: ['pustynia, lasu niemal brak (jak Tatooine)', 'step i pustynia', 'sucha sawanna', 'rzadkie zagajniki', 'kępy lasu',
    'łąki i lasy', 'pół na pół', 'lasy przeważają', 'gęste lasy, polany', 'puszcza z polanami', 'prawie sama puszcza', 'cały glob w lesie (jak Endor)'] },
  gory: { nazwa: 'Udział gór', stopnie: ['niemal równa', 'prawie płaska', 'pagórki', 'nieliczne pasma', 'kilka pasm', 'umiarkowanie górzysta',
    'górzysta', 'dużo gór', 'przeważają góry', 'wyżyny i góry', 'prawie same góry', 'niemal same góry'] },
};
// ---------- Rodzaje planet (MECHANIKA.md 32): parametr y, 0 = umiarkowana, wzory sprzed rodzajów bez zmian ----------
// Rodzaj nie zmienia kształtu lądów z ziarna, tylko barwy, lód, rośliny i dodatki (kratery, lawa, pasy gazu). Oceaniczna,
// leśna i miasta to zwykłe ustawienia (sam ocean albo wysepki, las, zabudowa), więc tu ich nie ma.
// Barwy biomów: te same nazwy co w biom(). woda: [płytka, głęboka]. lod: 0 brak czap, 1 zwykłe, 2 duże.
const RODZAJE = [
  null,
  { nazwa: 'pustynna', rosliny: [158, 132, 84], laka: [212, 178, 122], las: [170, 138, 88], bagno: [226, 216, 196], plaza: [230, 208, 160],
    skaly: [150, 104, 72], snieg: [236, 228, 214], woda: [[64, 150, 150], [20, 70, 84]], lod: 0, wydmy: true },
  { nazwa: 'lodowa', rosliny: [170, 190, 200], laka: [226, 234, 240], las: [196, 210, 220], bagno: [180, 200, 214], plaza: [206, 216, 222],
    skaly: [122, 134, 150], snieg: [244, 248, 252], woda: [[176, 206, 226], [120, 160, 196]], lod: 2 },
  { nazwa: 'wulkaniczna', rosliny: [74, 64, 56], laka: [62, 56, 54], las: [44, 40, 40], bagno: [96, 88, 70], plaza: [36, 32, 32],
    skaly: [84, 76, 72], snieg: [150, 146, 140], woda: [[255, 120, 30], [70, 26, 16]], lod: 0, lawa: true },
  { nazwa: 'gazowy olbrzym', gaz: true, lod: 0 },
  { nazwa: 'bagienna', rosliny: [70, 92, 46], laka: [96, 104, 60], las: [44, 62, 34], bagno: [62, 70, 44], plaza: [104, 96, 70],
    skaly: [92, 92, 80], snieg: [214, 220, 214], woda: [[58, 74, 52], [24, 36, 28]], lod: 1, bagna: 0.35 },
  { nazwa: 'skalista', rosliny: [120, 112, 104], laka: [138, 128, 116], las: [112, 104, 96], bagno: [128, 120, 110], plaza: [150, 140, 128],
    skaly: [96, 90, 86], snieg: [196, 194, 190], woda: [[70, 80, 92], [30, 36, 46]], lod: 0, kratery: true },
];
// Pasy gazowego olbrzyma: zestaw barw z ziarna.
const GAZY = [[[214, 186, 150], [176, 120, 84], [236, 220, 196], [150, 96, 70]], [[120, 170, 220], [70, 110, 190], [170, 206, 232], [90, 140, 200]],
  [[230, 214, 160], [200, 176, 120], [244, 232, 196], [180, 150, 100]], [[170, 140, 190], [120, 90, 150], [210, 190, 220], [150, 110, 140]],
  [[200, 120, 90], [150, 70, 60], [230, 170, 130], [110, 60, 60]]];
const rodzaj = () => RODZAJE[P.rodzaj] || null;

const LAD_UDZIAL = [0.30, 0.33, 0.35, 0.35, 0.34, 0.32, 0.29, 0.35, 0.33, 0.25, 0.12, 0.06];   // udział lądu w dysku orbity
const LAS_UDZIAL = [0.005, 0.04, 0.1, 0.18, 0.26, 0.34, 0.45, 0.55, 0.66, 0.77, 0.88, 0.98];
const GORY_UDZIAL = [0, 0.02, 0.05, 0.09, 0.14, 0.2, 0.27, 0.35, 0.45, 0.58, 0.75, 0.92];

let OBW_M = 64000;                                  // obwód planety (m): mapa świata OBW_M × OBW_M/2; z średnicy (64 km ≙ 12 742 km)

// Kąt między dwoma punktami kuli (rad) — kontynenty to „czapy” wokół środków na kuli, więc nie ma szwu ani biegunów.
const katKuli = (lo1, la1, lo2, la2) => Math.acos(Math.max(-1, Math.min(1, Math.sin(la1) * Math.sin(la2) + Math.cos(la1) * Math.cos(la2) * Math.cos(lo1 - lo2))));
const naKule = (x, y) => [x / OBW_M * 2 * Math.PI, Math.max(-Math.PI / 2, Math.min(Math.PI / 2, -y / OBW_M * 2 * Math.PI))];
const kwantyl = (a, q) => { const b = Float64Array.from(a).sort(); return b[Math.max(0, Math.min(b.length - 1, Math.floor(q * b.length)))]; };
// Kalibracja po wyborze presetów: poziom morza, próg lasu i próg gór z próbek dysku, żeby udziały były takie jak w tabeli.
function kalibruj() {
  const pr = P.preset, k = pr.kont;
  P.centra = [];
  if (k <= 7) {                                          // kontynenty: środki rozstawione z ziarna, jak najdalej od siebie
    // Promień kątowy czapy o polu (udział lądu × 1,15 / k) powierzchni kuli.
    const th = Math.acos(1 - 2 * Math.min(0.45, 1.15 * LAD_UDZIAL[k - 1] / k));
    for (let n = 0, proba = 0; n < k && proba < 2000; proba++) {
      const lon = los(S + 40, proba, 0) * 2 * Math.PI - Math.PI, lat = Math.asin(2 * los(S + 40, proba, 1) - 1) * 0.8;
      const c = [lon, lat, th * (0.85 + los(S + 40, proba, 2) * 0.3)];
      const odstep = 2 * th * Math.max(0.6, 1.1 - proba / 1500);
      if (P.centra.some((d) => katKuli(d[0], d[1], c[0], c[1]) < odstep)) continue;
      P.centra.push(c); n++;
    }
  }
  P.c0 = 0; P.wilg = 0; P.m0 = 9;
  const c = [], m = [], g = [], zb = [];
  for (let i = 0; i < 3000; i++) {
    const lon = los(S + 41, i, 0) * 2 * Math.PI - Math.PI, lat = Math.asin(2 * los(S + 41, i, 1) - 1);       // równomiernie na kuli
    const x = lon / (2 * Math.PI) * OBW_M, y = -lat / (2 * Math.PI) * OBW_M;
    const [wx, wy] = zawin(x, y);
    c.push(kontynent(wx, wy, x, y)); m.push(fbm(S + 5, x / 260, y / 260, 3)); g.push(fbm(S + 33, wx / 2400, wy / 2400, 3));
    if (P.miasto) zb.push(zabudowaR(x, y));
  }
  P.c0 = kwantyl(c, P.woda ? 0.5 : 1 - LAD_UDZIAL[k - 1]);               // sam ląd albo ocean: środek zamiast brzegu
  if (P.miasto && P.oceany === 0) P.c0 = kwantyl(c, 0) - 0.09;          // planeta-miasto bez mórz: dawne dna to niziny
  if (P.miasto) {
    siatkaRejonow();
    P.zprog = P.zabudowa >= 100 ? -9 : kwantyl(zb, 1 - P.zabudowa / 100);
  }
  // Las i góry liczone jako udział lądu (próbki nad poziomem morza z pominięciem plaży).
  const ml = [], gl = [];
  for (let i = 0; i < c.length; i++) if (P.woda || (c[i] - P.c0) * 34 > 1.5) { ml.push(m[i]); gl.push(g[i]); }
  if (ml.length < 50) { ml.push(...m); gl.push(...g); }
  const bagna = rodzaj()?.bagna, bagno = bagna || (pr.las <= 2 ? 0 : 0.04);    // bagna z najwilgotniejszych miejsc
  P.wilg = 0.02 - kwantyl(ml, 1 - Math.min(0.995, LAS_UDZIAL[pr.las - 1] + bagno));
  P.bagno = pr.las <= 2 && !bagna ? 9 : kwantyl(ml, 1 - bagno) + P.wilg;
  P.m0 = GORY_UDZIAL[pr.gory - 1] > 0 ? kwantyl(gl, 1 - GORY_UDZIAL[pr.gory - 1]) : 9;
}

// Siatka rejonów planety-miasta na bieżący obwód (po przejściu na prawdziwy obwód liczona od nowa: rejony mają te same rozmiary w m).
function siatkaRejonow() {
  P.dzS = ROZMIAR_REJONU[P.rejony - 1]; P.dzN = Math.max(3, Math.round(OBW_M / P.dzS));
  P.nazwane = new Map(); P.umate = null;
  const wz = WZORY[P.wzor];
  if (!wz) return;
  for (const [di, dj, typ, nazwa] of wz.dzielnice) P.nazwane.set((((di % P.dzN) + P.dzN) % P.dzN) + ',' + dj, { typ, nazwa });
  const [ux, uy] = srodekRejonu(0, 0); P.umate = { x: Math.round(ux / 16) * 16 + 10, y: Math.round(uy / 16) * 16 + 10 };
}

let P, S;
// Poszarpanie brzegu w punkcie: 0 gładki … 1 poszarpany; stopień 7 — zmienne w terenie (od gładkiego do fiordów).
function poszarpanie(x, y) {
  const b = P.preset.brzeg;
  return b === 7 ? Math.max(0, Math.min(1, 0.45 + fbm(S + 34, x / 3000, y / 3000, 2) * 1.8)) : (b - 1) / 11;
}
function zawin(x, y) {                                  // zawinięcie współrzędnych: im bardziej poszarpany brzeg, tym mocniej
  const a = 15 + 110 * poszarpanie(x, y);
  return [x + a * fbm(S + 11, x / 380, y / 380, 3), y + a * fbm(S + 13, x / 380, y / 380, 3)];
}
// Wulkaniczne wysepki (stopień 11–12): stożek w części komórek siatki 500 m. Zwraca [0…1 profil stożka, odległość/promień].
function wulkan(x, y) {
  if (P.preset.kont < 11) return null;
  const ci = Math.floor(x / 500), cj = Math.floor(y / 500);
  let best = null;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const i = ci + di, j = cj + dj;
    if (los(S + 45, i, j) > (P.preset.kont === 12 ? 0.45 : 0.12)) continue;
    const vx = (i + 0.2 + los(S + 46, i, j) * 0.6) * 500, vy = (j + 0.2 + los(S + 47, i, j) * 0.6) * 500, r = 90 + los(S + 48, i, j) * 80;
    const d = Math.hypot(x - vx, y - vy) / r;
    if (d < 1 && (!best || d < best)) best = d;
  }
  return best;
}
// Kontynentalność: > P.c0 ląd. Stopnie 1–7: tyle kontynentów (plamy wokół środków z ziarna); 8–12: coraz drobniejszy szum.
function kontynent(wx, wy, x, y) {
  const pr = P.preset, k = pr.kont;
  let c;
  if (k <= 7) {
    const qx = wx + 1500 * fbm(S + 14, wx / 4000, wy / 4000, 2), qy = wy + 1500 * fbm(S + 15, wx / 4000, wy / 4000, 2);
    const [lo, la] = naKule(qx, qy);
    c = -1.5;
    for (const [clo, cla, th] of P.centra) c = Math.max(c, 1 - katKuli(lo, la, clo, cla) / th);
    c = Math.max(-1.2, c) * 0.55 + fbm(S + 1, wx / 2600, wy / 2600, 4) * 0.25;
  } else {
    const sk = [2600, 1800, 1100, 480, 210][k - 8];
    c = fbm(S + 1, wx / sk, wy / sk, 4);
    if (k === 9) c = c * 0.6 + fbm(S + 6, wx / 700, wy / 700, 3) * 0.45;        // lądy bardzo różnej wielkości
  }
  const r = poszarpanie(x, y), sk = k >= 11 ? 0.45 : k === 10 ? 0.7 : 1;
  if (r > 0) c += r * sk * (fbm(S + 31, wx / 350, wy / 350, 4) * 0.2 + fbm(S + 32, wx / 70, wy / 70, 3) * 0.07);
  const v = wulkan(x, y);
  if (v !== null) c = Math.max(c, (P.c0 ?? 0) + (1 - v) * 0.35);
  return c;
}
// ---------- Planeta-miasto: rejony zamiast kontynentów, zabudowa w % powierzchni ----------
// Rejony to komórki Voronoja (siatka z drganiem, zawinięta w długości), granice lekko pofalowane szumem. Zabudowa
// to szum skalibrowany tak, by zajmował zadany % kuli; na zabudowanym terenie grunt jest wyrównany (góry spłaszczone),
// a morze, jeśli zostało, przykrywają platformy na wysokości 2 m.
// Barwy to durabeton i stal budynków, prawie jednakowe: rejony różnią się w grze (opis, narracja), a na obrazie tylko
// trochę jasnością (wyższa zabudowa łapie więcej światła), wysokością budynków, oknami i nocnymi światłami (neon).
const DZIELNICE = [
  { k: 'mieszkalny',      w: 30, luki: 0.04,  wys: [9, 30],  kol: [150, 146, 140], dach: [112, 106, 100], okna: 0.55, swiatlo: 0.75 },
  { k: 'przemysłowy',     w: 18, luki: 0.02,  wys: [6, 15],  kol: [130, 127, 122], dach: [96, 94, 90],    okna: 0.25, swiatlo: 0.55 },
  { k: 'handlowy',        w: 14, luki: 0.06,  wys: [10, 28], kol: [148, 150, 152], dach: [108, 112, 116], okna: 0.75, swiatlo: 0.95 },
  { k: 'rozrywkowy',      w: 10, luki: 0.08,  wys: [10, 40], kol: [148, 144, 149], dach: [106, 101, 109], okna: 0.9,  swiatlo: 1, neon: true },
  { k: 'elitarny',        w: 8,  luki: 0.3,   wys: [26, 52], kol: [172, 172, 174], dach: [140, 142, 146], okna: 0.6,  swiatlo: 0.65 },
  { k: 'administracyjny', w: 8,  luki: 0.1,   wys: [18, 44], kol: [162, 158, 150], dach: [124, 120, 112], okna: 0.5,  swiatlo: 0.7 },
  { k: 'portowy',         w: 6,  luki: 0.25,  wys: [4, 12],  kol: [124, 125, 127], dach: [116, 106, 96],  okna: 0.3,  swiatlo: 0.85 },
];
const DZ_SUMA = DZIELNICE.reduce((a, d) => a + d.w, 0);
const ROZMIAR_REJONU = [14000, 11000, 9000, 7500, 6200, 5200, 4400, 3700, 3100, 2600, 2100, 1600, 1250, 950, 700, 500];   // m, stopnie 1–16
const zawinX = (x) => ((x + OBW_M / 2) % OBW_M + OBW_M) % OBW_M - OBW_M / 2;
function rejon(x, y) { return rejonKom(x, y)[0]; }
// Nazwa rejonu: nazwana dzielnica wzoru (np. Coruscant) albo sektor z ziarna komórki.
function rejonNazwa(x, y) {
  const [t, i, j] = rejonKom(x, y), n = P.nazwane?.get(i + ',' + j);
  if (n) return n.nazwa;
  const L = 'ABCDEFGHJKLMNPRSTVXZ', h = hash(S + 96, i, j);
  return `sektor ${L[h % 20]}-${10 + (h >>> 5) % 90} · rejon ${DZIELNICE[t].k}`;
}
function rejonKom(x, y) {
  x = zawinX(x);
  const s = P.dzS, n = P.dzN, cw = OBW_M / n;
  const qx = x + 0.22 * s * fbm(S + 81, x / (s * 0.5), y / (s * 0.5), 2), qy = y + 0.22 * s * fbm(S + 82, x / (s * 0.5), y / (s * 0.5), 2);
  const ci = Math.floor(qx / cw), cj = Math.floor(qy / s);
  let best = Infinity, typ = 0, bi = 0, bj = 0;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const i = ci + di, j = cj + dj, iw = ((i % n) + n) % n;
    const px = (i + 0.15 + 0.7 * los(S + 83, iw, j)) * cw, py = (j + 0.15 + 0.7 * los(S + 84, iw, j)) * s, d = (qx - px) ** 2 + (qy - py) ** 2;
    if (d < best) { best = d; bi = iw; bj = j; typ = typRejonu(iw, j); }
  }
  return [typ, bi, bj];
}
// Odległość (m, w przybliżeniu) od granicy rejonu: połowa różnicy odległości do dwóch najbliższych środków komórek.
// Na granicach biegną szerokie pasy ruchu bez zabudowy (wieżowce z bliska w prototypie).
function rejonGranica(x, y) {
  x = zawinX(x);
  const s = P.dzS, n = P.dzN, cw = OBW_M / n;
  const qx = x + 0.22 * s * fbm(S + 81, x / (s * 0.5), y / (s * 0.5), 2), qy = y + 0.22 * s * fbm(S + 82, x / (s * 0.5), y / (s * 0.5), 2);
  const ci = Math.floor(qx / cw), cj = Math.floor(qy / s);
  let d1 = Infinity, d2 = Infinity;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const i = ci + di, j = cj + dj, iw = ((i % n) + n) % n;
    const px = (i + 0.15 + 0.7 * los(S + 83, iw, j)) * cw, py = (j + 0.15 + 0.7 * los(S + 84, iw, j)) * s, d = Math.hypot(qx - px, qy - py);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return (d2 - d1) / 2;
}
function typRejonu(iw, j) {
  const n = P.nazwane?.get(iw + ',' + j);
  if (n) return n.typ;
  let r = hash(S + 85, iw, j) % DZ_SUMA, typ = 0; while (r >= DZIELNICE[typ].w) { r -= DZIELNICE[typ].w; typ++; }
  return typ;
}
const srodekRejonu = (iw, j) => [zawinX((iw + 0.15 + 0.7 * los(S + 83, iw, j)) * OBW_M / P.dzN), (j + 0.15 + 0.7 * los(S + 84, iw, j)) * P.dzS];

// ---------- Wzory planet z kanonu (dane: Wookieepedia, starwars.fandom.com/wiki/Coruscant) ----------
// Liczby i nazwy z encyklopedii; wygląd rysowany kodem jak wszystko inne. Typ gwiazdy Coruscant Prime nie jest
// podany w źródle: przyjęta żółta (G).
const WZORY = {
  1: {
    nazwa: 'Coruscant', gwiazda: 'Coruscant Prime', typ: 'G', srednica: 12240, doba: 24, rok: 368, grawitacja: '1 G (9,81 m/s²)',
    ludnosc: 'ok. 1 biliona', wspolrzedne: '0, 0, 0',
    ksiezyce: ['Centax-1', 'Centax-2', 'Centax-3', 'Hesperidium'],
    zabudowa: 100, oceany: 0, rejony: 7, preset: { kont: 1, brzeg: 1, las: 4, gory: 1 }, lody: true,
    // Dzielnice: [di, dj] względem komórki Dzielnicy Federalnej, typ rejonu, nazwa.
    dzielnice: [
      [0, 0, 5, 'Dzielnica Federalna (Senatu)'], [1, 0, 4, '500 Republica'], [-1, 0, 5, 'Dzielnica Verity'],
      [2, -1, 3, 'Dzielnica Rozrywki Uscru'], [-2, 1, 2, 'Coco Town'], [0, 2, 2, 'Sektor Starego Rynku'],
      [5, 1, 1, 'The Works'], [5, 0, 1, 'The Works'], [6, 1, 1, 'The Works'],
    ],
  },
};

const zabudowaR = (x, y) => fbm(S + 80, x / 1600, y / 1600, 3);
function zabudowa(x, y) {                                // 0 … 1; od 0,5 zabudowane
  if (!P.miasto) return 0;
  if (P.pelna) {
    let v = naMalej(zabudowaR, x, y);
    if (Math.abs(v - P.zprog) < 0.15) v += fbmO(S + 86, x, y, 300000, 11) * 0.04;      // postrzępiony brzeg zabudowy
    return Math.max(0, Math.min(1, (v - P.zprog) / 0.06 + 0.5));
  }
  x = zawinX(x);
  let v = zabudowaR(x, y);
  if (x > OBW_M / 2 - SZEW_M) { const t = (x - (OBW_M / 2 - SZEW_M)) / SZEW_M, u = t * t * (3 - 2 * t); v = v * (1 - u) + zabudowaR(x - OBW_M, y) * u; }
  return Math.max(0, Math.min(1, (v - P.zprog) / 0.06 + 0.5));
}
function miastoH(x, y, h) {
  const s = zabudowa(x, y);
  if (s <= 0) return h;
  if (h < 2) return s >= 0.5 ? 2 : h < 0 ? h : h + (2 - h) * s * 2;      // platformy nad wodą: uskok na brzegu zabudowy
  return h + (2 + (h - 2) * 0.4 - h) * s;                                // góry spłaszczone do 40%
}

// Mapa świata zawija się w długości (oś x co OBW_M): szum płaski zszywany jest na pasie SZEW_M przy brzegu mapy.
const SZEW_M = 2500;
function wysokosc(x, y, mp = 1) {                         // mp: metrów na piksel, tylko prawdziwa skala (drobniejsze formy pomija)
  if (P.pelna) return wysokoscPelna(x, y, mp);
  if (P.rodzaj) {                                         // rodzaje: gaz bez powierzchni, skalista z kraterami
    if (P.rodzaj === 4) return -60;
    const h = wysokoscN(x, y);
    if (!rodzaj().kratery) return h;
    const k = h + kratery(x, y);
    return P.woda === 1 ? Math.max(1.4, k) : k;
  }
  const h = wysokoscN(x, y); return P.miasto ? miastoH(x, y, h) : h;
}
// Kratery planety skalistej: trzy wielkości, w części komórek siatki zawiniętej w długości (bez szwu). Misa z wałem.
function kratery(x, y) {
  let w = 0;
  for (const [sk, ile, gl, s] of [[7000, 0.35, 30, 50], [1800, 0.3, 12, 54], [300, 0.3, 3.5, 58]]) {
    const n = Math.max(3, Math.round(OBW_M / sk)), cw = OBW_M / n, xx = zawinX(x), ci = Math.floor(xx / cw), cj = Math.floor(y / sk);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const i = ci + di, j = cj + dj, iw = ((i % n) + n) % n;
      if (los(S + s, iw, j) > ile) continue;
      const kx = (i + 0.2 + los(S + s + 1, iw, j) * 0.6) * cw, ky = (j + 0.2 + los(S + s + 2, iw, j) * 0.6) * sk;
      const r = sk * (0.12 + los(S + s + 3, iw, j) * 0.22), d = Math.hypot(xx - kx, y - ky) / r;
      if (d < 1.8) w += (d < 1 ? (d * d - 1) * gl * 0.9 : 0) + gl * 0.3 * Math.exp(-(((d - 1) / 0.2) ** 2));
    }
  }
  return w;
}
function wysokoscN(x, y) {                                // teren naturalny (bez zabudowy)
  if (P.pelna) return P.piaski ? wysokoscPelna(x, y) : wysokoscWielkaN(x, y, 250);
  x = ((x + OBW_M / 2) % OBW_M + OBW_M) % OBW_M - OBW_M / 2;
  if (x > OBW_M / 2 - SZEW_M) { const t = (x - (OBW_M / 2 - SZEW_M)) / SZEW_M, u = t * t * (3 - 2 * t); return wysokoscP(x, y) * (1 - u) + wysokoscP(x - OBW_M, y) * u; }
  return wysokoscP(x, y);
}
function wysokoscP(x, y) {
  const [wx, wy] = zawin(x, y);
  // m nad poziomem morza (przed górami); sam ląd i sam ocean mają łagodniejsze różnice, bez brzegów
  const kont = kontynent(wx, wy, x, y) - P.c0, cs = P.woda === 1 ? 9 + kont * 8 : P.woda === 2 ? -14 + kont * 8 : kont * 34;
  const pr = P.preset, rb = poszarpanie(x, y);
  const wzg = fbm(S + 2, wx / 140, wy / 140, 4) * (1.5 + pr.gory * 0.55);
  const wzgW = rb < 0.3 ? Math.min(1, Math.max(0, cs / 6) + rb * 2) : 1;          // gładki brzeg: pagórki dopiero w głębi lądu
  const maska = Math.max(0, Math.min(1, (fbm(S + 33, wx / 2400, wy / 2400, 3) - P.m0) / 0.05));
  const g = 1 - Math.abs(fbm(S + 3, wx / 420, wy / 420, 3));
  const lad = Math.max(0, Math.min(1, cs / 4));
  let h = cs + wzg * wzgW + (22 + g * g * 62 * P.gory) * maska * lad + fbm(S + 4, x / 14, y / 14, 2) * 0.9;   // pasmo: wyżyna z graniami
  const v = wulkan(x, y);
  if (v !== null && v < 1) h += (1 - v) ** 1.6 * 48 - (v < 0.16 ? (0.16 - v) / 0.16 * 20 : 0);   // stożek z kraterem
  // Sam ląd: nigdzie niżej niż 1,6 m (bez mórz, rzek i plaż). Sam ocean: nigdzie wyżej niż 1,6 m pod wodą.
  if (P.woda === 1) return h < 4 ? 1.6 + 2.4 * Math.exp((h - 4) / 2.4) : h;
  if (P.woda === 2) return h > -4 ? -1.6 - 2.4 * Math.exp(-(h + 4) / 2.4) : h;
  // Rzeki: koryta wzdłuż linii zerowych osobnego szumu (meandrują), płytkie (da się przejść brodem), z doliną
  // wokół. Na nizinach pełne, ku górom zanikają (tam są źródła). Uproszczenie: prawdziwa sieć spływu wg
  // MECHANIKA.md rozdz. 6 policzy się raz z mapy wysokości.
  if (h <= 0.3 || h > 40) return h;
  const r = rzeka(wx, wy), zanik = Math.min(1, (40 - h) / 16);
  if (r >= RZ_DOLINA) return h;
  const dol = 1 - r / RZ_DOLINA, kor = Math.max(0, 1 - r / RZ_SZER);
  const hd = h - (h - 1.2) * dol * dol * 0.55 * zanik;                  // łagodna dolina
  return hd + (-0.6 - hd) * Math.min(1, kor * 2.2) * zanik;             // koryto ok. 0,6 m pod lustrem
}
const RZ_SZER = 0.012, RZ_DOLINA = 0.05;
function rzeka(wx, wy) { return Math.abs(fbm(S + 21, wx / 700, wy / 700, 3)); }
function wilgotnosc(x, y, mp = 1) {
  if (P.pelna && !P.piaski) return naMalej((a, b) => fbm(S + 5, a / 260, b / 260, 3), x, y) + fbmO(S + 290, x, y, 40000, oktaw(40000, mp, 9)) * 0.16 + P.wilg;
  return fbm(S + 5, x / 260, y / 260, 3) + P.wilg;
}
const wulkaniczny = (x, y) => { const v = wulkan(x, y); return v !== null && v < 0.55; };
function biom(h, m, x, y) {
  if (P.piaski) return x !== undefined && polaPelne(x, y, 1000).g > 0.5 ? 'skaly' : 'laka';
  if (h < 0) return 'woda';
  if (P.miasto && x !== undefined && zabudowa(x, y) >= 0.5) return 'miasto';
  if (h < 1.3) return 'plaza';
  if (P.pelna) {                                          // góry mają kilometry: skały od 450 m, śnieg tym niżej, im bliżej bieguna
    if (rodzaj()?.kratery) { if (x !== undefined && gorySila(x, y, 1000) > 0.5) return 'skaly'; }
    else if (h > 2800 - 2500 * Math.min(1, Math.abs(yNaLat(y ?? 0)) / 1.2) ** 1.5) return 'snieg';
    else if (h > 450) return 'skaly';
  } else if (h > 62) return 'snieg';
  else if (h > 42) return 'skaly';
  if (m > P.bagno && h < 7) return 'bagno';
  if (m > 0.02) return 'las';
  return 'laka';
}
// Łagodne przejścia: biom() mówi, czym miejsce jest według zasad gry, a tu jest, ile którego biomu widać (0–1). Brzeg strzępi szum, więc
// las rzednie w łąkę, a trawa przechodzi w skałę i śnieg. Kolejno przykrywają łąkę: las, bagno, plaża, skały, śnieg.
const BIOMY_WARSTWY = ['las', 'bagno', 'plaza', 'skaly', 'snieg'];
const gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
function udzialyBiomow(h, m, x, y, mp = 1) {
  if (P.piaski) return [0, 0, 0, gladko((polaPelne(x, y, 1000).g - 0.3) / 0.4), 0];
  const n = mp < 30 ? fbm(S + 297, x / 64, y / 64, 4) * 1.5 : 0, sz = P.pelna ? 0.006 : 0.08;      // szerokość przejścia w wilgotności: ok. 100 m
  const bag = gladko((m - P.bagno) / sz + 0.5 + n) * gladko((7.8 - h) / 1.6 + n * 0.4);
  const pl = P.woda === 1 ? 0 : gladko((2.5 - h) / 1.6 + n * 0.4);
  let sk, sn = 0;
  if (P.pelna && rodzaj()?.kratery) sk = gladko((gorySila(x, y, 1000) - 0.5) / 0.4 + 0.5 + n * 0.4);
  else if (P.pelna) { sk = gladko((h - 450) / 260 + 0.5 + n * 0.6); sn = gladko((h - 2800 + 2500 * Math.min(1, Math.abs(yNaLat(y)) / 1.2) ** 1.5) / 340 + 0.5 + n * 0.8); }
  else { sk = gladko((h - 42) / 14 + 0.5 + n * 0.6); sn = gladko((h - 62) / 12 + 0.5 + n * 0.6); }
  return [gladko((m - 0.02) / sz + 0.5 + n), bag, pl, sk, sn];
}
function barwaZUdzialow(u, barwa) { let k = barwa('laka'); for (let i = 0; i < 5; i++) if (u[i] > 0.004) k = mieszaj(k, barwa(BIOMY_WARSTWY[i]), u[i]); return k; }
function biomZUdzialow(u, r) {                           // jeden biom z losu r (0–1): w przejściu rośliny obu stron mieszają się ze sobą
  for (let i = 4; i >= 0; i--) { if (r < u[i]) return BIOMY_WARSTWY[i]; r = (r - u[i]) / (1 - u[i]); }
  return 'laka';
}
// Żaden obszar nie ma jednej barwy: plamy jaśniejsze i ciemniejsze, suchsze (cieplejsze) i wilgotniejsze (chłodniejsze), od kontynentu do
// kilkunastu metrów. mp: metrów na piksel, drobniejsze plamy pomija. `sila` ścisza całość (śnieg, kula z daleka).
function odcienTerenu(k, x, y, mp = 1, sila = 1) {
  let j = 0, c = 0;
  for (const [i, L, n, w] of [[0, OBW_M / 9, 4, 0.5], [1, 90000, 3, 0.4], [2, 6000, 4, 0.5], [3, 420, 5, 0.75]]) {
    if (L > OBW_M / 8 || L < mp * 4) continue; const o = oktaw(L, mp, n);
    j += fbmO(S + 1500 + i * 2000, x, y, L, o, 0.6) * w; c += fbmO(S + 2500 + i * 2000, x, y, L, Math.min(o, 2), 0.5) * w;
  }
  j *= 0.34 * sila; c *= 0.5 * sila; j = Math.max(-0.42, Math.min(0.42, j)); c = Math.max(-1, Math.min(1, c));
  return [k[0] * (1 + j + c * 0.13), k[1] * (1 + j + c * 0.03), k[2] * (1 + j - c * 0.17)];
}
const NAZWY_BIOMOW = { woda: 'woda', plaza: 'plaża', snieg: 'śnieg', skaly: 'skały', bagno: 'bagno', las: 'las', laka: 'łąka / step', miasto: 'zabudowa' };

const mieszaj = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const xNaLon = (x) => x / OBW_M * 2 * Math.PI, yNaLat = (y) => -y / OBW_M * 2 * Math.PI;
const lonNaX = (lon) => ((lon / (2 * Math.PI) + 0.5) % 1 + 1) % 1 * OBW_M - OBW_M / 2, latNaY = (lat) => -lat / (2 * Math.PI) * OBW_M;
function lodNa(lat, x) {                                                                    // czapy lodowe przy biegunach
  if (P.pelna) x /= OBW_M / OBW_MALY;                     // ten sam brzeg czapy co na pomniejszonej kuli
  if (P.rodzaj) { const l = rodzaj().lod; return !P.woda && l > 0 && Math.abs(lat) > (l === 2 ? 0.8 : 1.22) + fbm(S + 70, x / 3000, lat * 3, 2) * (l === 2 ? 0.2 : 0.12); }
  return !P.woda &&Math.abs(lat) > 1.22 + fbm(S + 70, x / 3000, lat * 3, 2) * 0.12; }           // czapy lodowe przy biegunach

// ---------- Chmury i burze piaskowe (MECHANIKA.md 36): parametry h, f, s, n, j; bez nich z ziarna i rodzaju planety ----------
// Rysuje je tylko WebGL (kula_gl.js). ile: [od, do] zachmurzenia z ziarna (0–12), kol: barwa w pełnym słońcu.
const CHMURY = [
  { ile: [4, 8], kol: [250, 251, 253] },    // umiarkowana
  { ile: [1, 1], kol: [244, 234, 216], burze: [3, 5] },    // pustynna: prawie bez chmur, za to burze piaskowe
  { ile: [4, 7], kol: [244, 248, 252] },    // lodowa
  { ile: [3, 6], kol: [112, 100, 95] },     // wulkaniczna: popiół
  { ile: [0, 0], kol: [250, 240, 224] },    // gazowa: ma własne pasy
  { ile: [7, 10], kol: [216, 223, 204] },   // bagienna
  { ile: [0, 0], kol: [225, 225, 225] },    // skalista: bez atmosfery
];
const CHMURY_MIASTA = { ile: [2, 5], kol: [206, 202, 196] };   // smog
function chmuryPlanety(par, ogr) {
  const c = P.miasto ? CHMURY_MIASTA : CHMURY[P.rodzaj] || CHMURY[0];
  const wez = (kl, a, b, domyslna) => (par(kl) !== null ? ogr(par(kl), a, b) : domyslna);
  const b = c.burze || [0, 0];
  return { burze: wez('j', 0, 6, b[0] + hash(S, 20, 5) % (b[1] - b[0] + 1)), burzaKol: [226, 172, 108], ile: wez('h', 0, 12, c.ile[0] + hash(S, 20, 1) % (c.ile[1] - c.ile[0] + 1)), wiatr: wez('s', 0, 12, 3 + hash(S, 20, 2) % 4),
    skala: wez('f', 1, 12, 4 + hash(S, 20, 3) % 5), uklad: wez('n', 0, 9999, hash(S, 20, 4) % 10000), kol: c.kol };
}

const adresZ = (par) => Object.entries(par || {}).map(([k, v]) => `&${k}=${v}`).join('');          // parametry → jak w adresie

// Ustawia bieżącą planetę (S, P, OBW_M) i kalibruje jej teren. o: dane planety z serwera (klasa prawdziwej gwiazdy, średnica,
// stopnie terenu) albo nic w demo. adres: ustawienia w zapisie jak w adresie prototypu. Kolejność nakładania: ziarno, o, adres, wzór.
function ustawPlanete(z, o, adres) {
  S = z >>> 0; P = planeta(S);
  if (o) {
    for (const k of ['nazwa', 'srednica', 'doba', 'ksiezyce']) if (o[k] !== undefined) P[k] = o[k];
    P.preset = { ...o.preset };
    if (GWIAZDY[o.klasa]) Object.assign(P, { typ: o.klasa, g: GWIAZDY[o.klasa] });
  }
  const par = (kl) => { const m = new RegExp('[#&]' + kl + '=(\\d+)').exec(adres); return m ? Number(m[1]) : null; };
  const ogr = (v, a, b) => Math.max(a, Math.min(b, v));
  for (const [k, kl] of [['kont', 'k'], ['brzeg', 'b'], ['las', 'l'], ['gory', 'g']]) if (par(kl) !== null) P.preset[k] = ogr(par(kl), 1, 12);
  if (par('d') !== null) P.srednica = ogr(par('d'), 1000, 40000);
  if (par('t') !== null) P.doba = ogr(par('t'), 4, 200);
  if (par('m') !== null) P.ksiezyce = ogr(par('m'), 0, 6);
  if (par('c') !== null) P.miasto = par('c') === 1;
  if (par('u') !== null) P.zabudowa = ogr(par('u'), 5, 100);
  if (par('o') !== null) P.oceany = ogr(par('o'), 0, 1);
  if (par('r') !== null) P.rejony = ogr(par('r'), 1, ROZMIAR_REJONU.length);
  P.woda = par('v') !== null ? ogr(par('v'), 0, 2) : 0;
  P.wzor = par('p') && WZORY[par('p')] ? par('p') : 0;
  const wz = WZORY[P.wzor];
  if (wz) {
    Object.assign(P, { nazwa: wz.nazwa, typ: wz.typ, g: GWIAZDY[wz.typ], srednica: wz.srednica, doba: wz.doba, ksiezyce: wz.ksiezyce.length,
      miasto: true, zabudowa: wz.zabudowa, oceany: wz.oceany, rejony: wz.rejony, lody: wz.lody, preset: { ...wz.preset } });
  } else P.lody = false;
  if (P.miasto) P.woda = 0;                             // planeta-miasto ma własne ustawienie mórz
  P.rodzaj = P.miasto || par('y') === null ? 0 : ogr(par('y'), 0, RODZAJE.length - 1);
  if (P.rodzaj && !rodzaj().gaz) P.g = { ...P.g, rosliny: rodzaj().rosliny };     // światło gwiazdy zostaje, rośliny z rodzaju
  P.chmury = chmuryPlanety(par, ogr);
  if (o?.nazwa !== undefined) P.nazwa = o.nazwa;
  OBW_M = OBW_MALY = Math.round(64000 * P.srednica / 12742);
  kalibruj();
  P.pelna = par('e') !== 0;                               // prawdziwy obwód ma każda planeta, chyba że MG wybrał pomniejszony (e = 0)
  P.piaski = P.pelna && P.rodzaj === 1 && P.woda === 1;    // pustynna bez mórz ma własne wzory (polaPelne), reszta: wysokoscWielka
  if (P.pelna) {                                          // kształt lądów skalibrowany na małej kuli, dopiero potem pełny obwód
    OBW_M = Math.round(Math.PI * 1000 * P.srednica);
    if (P.miasto) siatkaRejonow();
  }
}

// Ląd planety umiarkowanej z daleka: step, lasy, góry i śnieg z łagodnych pól (nie z biom(), bo ten jest drobniejszy niż piksel).
function barwaLadu(k, x, y, h, mp) {
  const las = LAS_UDZIAL[P.preset.las - 1], w = fbmO(S + 205, x, y, OBW_M / 7, oktaw(OBW_M / 7, mp, 6), 0.6), g = P.m0 >= 9 ? 0 : gladko(((P.pelna ? naMalej(goryMale, x, y) : maskaGor(x, y)) + w * 0.06 + 0.07) / 0.24);
  k = mieszaj(k, mieszaj(P.g.rosliny, [12, 38, 20], 0.5), gladko((w - 0.35 + las * 0.7) / 0.35 + 0.5) * (0.25 + las * 0.6));
  k = mieszaj(k, [118, 114, 108], g * 0.75); k = mieszaj(k, [226, 232, 238], gladko((g - 0.55) / 0.5) * (P.pelna ? gladko((h - 2600 + 2500 * Math.min(1, Math.abs(yNaLat(y)) / 1.2) ** 1.5) / 900) : 0.6));
  return odcienTerenu(k, x, y, mp);
}

// Jeden wiersz v mapy planety szer × wys (rzut walcowy): barwy do d (RGBA), światła miast do sw.
function wierszTekstury(d, sw, szer, wys, v) {
  if (P.rodzaj) { wierszRodzaju(d, sw, szer, wys, v); return; }
  const ladK = mieszaj(P.g.rosliny, [196, 172, 120], 0.2 + (12 - P.preset.las) / 11 * 0.65);
  const y = (v + 0.5) / wys * (OBW_M / 2) - OBW_M / 4, lat = yNaLat(y);
  for (let u = 0; u < szer; u++) {
    const x = (u + 0.5) / szer * OBW_M - OBW_M / 2, h = wysokosc(x, y, OBW_M / szer);
    let kol = h < 0 ? mieszaj([40, 92, 140], [10, 26, 60], Math.min(1, -h / 25)) : barwaLadu(ladK, x, y, h, OBW_M / szer), s = 0;
    if (P.miasto && h >= 0 && zabudowa(x, y) >= 0.5) {                 // zabudowa w barwie rejonu, nocą światła
      const dz = DZIELNICE[rejon(x, y)], r = los(S + 92, u, v);
      kol = dz.kol.map((c) => c * (0.62 + r * 0.3)); s = dz.swiatlo * (0.06 + 0.8 * los(S + 93, u, v) ** 4);
    }
    if ((!s || P.lody) && lodNa(lat, x)) { kol = mieszaj([226, 236, 244], kol, 0.12); s = 0; }
    sw[v * szer + u] = s;
    const k = (v * szer + u) * 4; d[k] = kol[0]; d[k + 1] = kol[1]; d[k + 2] = kol[2]; d[k + 3] = 255;
  }
}

// Barwy rodzajów (y > 0): biom z wilgotności, lekko jaśniej wyżej; lawa świeci nocą jak światła miast.
const barwaBiomu = (b) => (P.rodzaj && !rodzaj().gaz ? rodzaj()[b] || null : null);
const barwaWody = (t) => (P.rodzaj && !rodzaj().gaz ? mieszaj(rodzaj().woda[0], rodzaj().woda[1], t) : null);
function barwaTerenu(x, y, lat, mp = OBW_M / 768) {       // [rgb, światło nocą 0…1]; mp: metrów na piksel (tylko prawdziwa skala)
  const R = rodzaj();
  if (P.piaski) return [barwaPelna(polaPelne(x, y, mp)), 0];
  const D = P.pelna ? (s, L, w) => fbmO(S + s, x, y, L, oktaw(L, mp, 12)) * w : () => 0;      // drobniejsze szczegóły prawdziwej skali
  if (R.gaz) return [barwaGazu(x, lat), 0];
  if (lodNa(lat, x)) return [mieszaj([226, 236, 244], R.snieg, 0.3), 0];
  const h = wysokosc(x, y, mp), ost = (v) => Math.max(0, Math.min(1, v));
  // Bez biom() piksel po pikselu: szum wilgotności i grani jest drobniejszy niż piksel tekstury i dałby „pieprz i sól”.
  // Las, bagna, skały i śnieg z łagodnych pól: szum po kole długości (bez szwu) i maska pasm górskich z wysokoscP.
  const lon = xNaLon(x), c = Math.cos(lon) * 2.5, s = Math.sin(lon) * 2.5;
  if (h < 0) {
    const t = Math.min(1, -h / 25);
    if (!R.lawa) return [barwaWody(t), 0];
    // Lawa: świeci przy brzegu i w pęknięciach skorupy, głębiej stygnie.
    const pek = ost((1 - Math.abs(fbm(S + 207, c * 3, s * 3 + lat * 7.5, 3) + D(213, 400000, 0.12)) - 0.9) / 0.06);
    return [mieszaj(barwaWody(Math.min(1, t * 4)), R.woda[0], pek), Math.max(0.55 - t * 3, pek * 0.5, 0)];
  }
  let k = R.laka;
  const las = LAS_UDZIAL[P.preset.las - 1], wil = fbm(S + 205, c, s + lat * 3, 3) + D(214, 400000, 0.12);
  k = mieszaj(k, R.las, ost((wil - (0.3 - las * 0.6)) / 0.12) * Math.min(1, las * 3 + 0.15));
  if (R.wydmy) {                                          // morza rdzawych wydm, jasne równiny solne i smugi grzbietów
    k = mieszaj(k, [186, 128, 74], ost((fbm(S + 208, c * 1.2, s * 1.2 + lat * 3.6, 4) + 0.02) / 0.22) * 0.75);
    k = mieszaj(k, [238, 218, 178], ost((fbm(S + 209, c * 1.6, s * 1.6 + lat * 5, 4) - 0.16) / 0.16) * 0.75);
    const gr = Math.sin(lat * 70 + fbm(S + 210, c * 2, s * 2 + lat * 6, 4) * 22) * 0.02 + fbm(S + 211, c * 8, s * 8 + lat * 24, 3) * 0.12; k = k.map((v) => v * (1 + gr));
  }
  const nisko = P.pelna ? 25 : 7;
  if (h < nisko && R.bagna) k = mieszaj(k, R.bagno, ost((fbm(S + 206, c * 2, s * 2 + lat * 6, 3) + D(215, 400000, 0.12) + 0.1) / 0.2) * ost((nisko - h) / 3));
  if (h < 2.2 && P.woda !== 1) k = mieszaj(k, R.plaza, ost((2.2 - h) / 0.9) * 0.7);
  const g = P.pelna ? gorySila(x, y, mp) * 0.1 : maskaGor(x, y);
  k = mieszaj(k, R.skaly, ost(g / 0.05) * 0.85);
  if (R.lod) k = mieszaj(k, R.snieg, ost((g - 0.07) / 0.05) * 0.8);            // śnieg na szczytach tylko tam, gdzie są czapy lodowe
  k = odcienTerenu(k, x, y, mp, 0.85);
  const f = R.kratery ? 0.72 + ost(P.pelna ? 0.3 + krateryWielkie(x, y, mp)[1] / 30 : (h - 1.4) / 30) * 0.5 : 0.9 + ost(g / 0.08) * 0.15;
  return [k.map((v) => Math.min(255, v * f)), 0];
}
// ---------- Prawdziwa skala (MECHANIKA.md 37): każda planeta bez e = 0; wzory pustynnej bez mórz, reszta niżej (wysokoscWielka) ----------
// Obwód z prawdziwej średnicy zamiast 64 km na 12 742 km. Największe formy to te same szumy co na pomniejszonej kuli (z orbity wygląda
// tak samo), niżej dochodzą kolejne oktawy aż do setek metrów, a przy gruncie zwykłe pagórki. mp: metrów na piksel, drobniejsze
// oktawy pomija. Siatki oktaw mieszczą się w obwodzie całkowitą liczbę razy, więc na południku 180° nie ma szwu.
let OBW_MALY = 64000;                                  // obwód tej samej planety w zwykłej, pomniejszonej skali gry
const PELNA_L0 = 600000;                               // najdłuższa fala szczegółów (m)
function szumO(s, x, y, n) {                           // szum okresowy w x co n komórek
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, a0 = ((xi % n) + n) % n, b0 = (a0 + 1) % n;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = los(s, a0, yi), b = los(s, b0, yi), c = los(s, a0, yi + 1), d = los(s, b0, yi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
// Pasma górskie 0…1: szum kierunkowy (bez „kratki”), każda drobniejsza oktawa tylko tam, gdzie jest już grzbiet, a całość wygięta,
// więc grzbiety rozgałęziają się jak żebra, zamiast zamykać się w kółka.
const KIER8 = [[1, 0], [0.707, 0.707], [0, 1], [-0.707, 0.707], [-1, 0], [-0.707, -0.707], [0, -1], [0.707, -0.707]];
function szumK(s, x, y, n) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, a0 = ((xi % n) + n) % n, b0 = (a0 + 1) % n;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const w = (i, j, dx, dy) => { const g = KIER8[Math.floor(los(s, i, j) * 8) & 7]; return g[0] * dx + g[1] * dy; };
  const a = w(a0, yi, fx, fy), b = w(b0, yi, fx - 1, fy), c = w(a0, yi + 1, fx, fy - 1), d = w(b0, yi + 1, fx - 1, fy - 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.5;
}
function grzbiety(s, x, y, L, okt) {
  let n = Math.max(3, Math.round(OBW_M / L)), a = 0.55, w = 0, waga = 1; const u = x / OBW_M + 0.5, v = y / OBW_M;
  const wx = (szumK(s + 7, u * n, v * n, n) + szumK(s + 8, u * n * 3, v * n * 3, n * 3) * 0.35) * 0.45 / n, wy = (szumK(s + 9, u * n, v * n, n) + szumK(s + 10, u * n * 3, v * n * 3, n * 3) * 0.35) * 0.45 / n;
  for (let i = 0; i < okt; i++) {
    const q = szumK(s + 20 + i * 101, (u + wx) * n, (v + wy) * n + i * 0.37, n), r = (1.05 - Math.sqrt(q * q + 0.0025)) ** 2;   // pierwiastek: grzbiet lekko zaokrąglony
    w += r * a * waga; waga = Math.max(0, Math.min(1, r * waga * 1.6)); a *= 0.5; n *= 2;
  }
  return w;
}
const oktaw = (L, mp, maks) => Math.max(0, Math.min(maks, Math.floor(Math.log2(L / (4 * mp))) + 1));
function fbmO(s, x, y, L, okt, spad = 0.5) {
  let w = 0, a = 1, n = Math.max(3, Math.round(OBW_M / L)); const u = x / OBW_M + 0.5, v = y / OBW_M;
  for (let i = 0; i < okt; i++) { w += szumO(s + i * 101, u * n, v * n + i * 0.37, n) * a; a *= spad; n *= 2; }
  return w;
}
function polaPelne(x, y, mp) {                         // rdzawe piaski r, sól s, góry g (0–1) i drobne cieniowanie d
  x = zawinX(x);
  const lon = xNaLon(x), lat = yNaLat(y), c = Math.cos(lon), si = Math.sin(lon), k = oktaw(PELNA_L0, mp, 11), ost = (v) => Math.max(0, Math.min(1, v));
  const d1 = fbmO(S + 220, x, y, PELNA_L0, k) * 0.5, d2 = fbmO(S + 240, x, y, PELNA_L0, k) * 0.5, o = OBW_M, sk = OBW_M / OBW_MALY;
  OBW_M = OBW_MALY; const mg = maskaGor(x / sk, y / sk); OBW_M = o;
  const g = ost((mg + (d1 + d2) * 0.13) / 0.16);                                      // szeroki, postrzępiony brzeg: góry wyrastają z pogórza
  return { g: g * g * (3 - 2 * g), r: ost((fbm(S + 208, c * 3, si * 3 + lat * 3.6, 4) + d2 * 0.3 + 0.02) / 0.22), s: ost((fbm(S + 209, c * 4, si * 4 + lat * 5, 4) - d1 * 0.3 - 0.16) / 0.16),
    d: d1 * 0.14 + d2 * 0.1 + fbm(S + 211, c * 17, si * 17 + lat * 24, 3) * 0.1 };
}
function barwaPelna(p) {
  const R = rodzaj(); let k = mieszaj(R.laka, [186, 128, 74], p.r * 0.75);
  k = mieszaj(k, [238, 218, 178], p.s * 0.75); k = mieszaj(k, R.skaly, p.g * 0.85);
  return k.map((v) => Math.min(255, v * (0.94 + p.g * 0.1) * (1 + p.d)));
}
// Wysokość okolicy bez pagórków przy gruncie: równiny falują o setki metrów, góry mają do ok. 4 km nad okolicą.
function tloPelne(x, y, mp = 250, p = polaPelne(x, y, mp)) {
  x = zawinX(x);
  const k = oktaw(120000, mp, 9), gr = p.g > 0 ? grzbiety(S + 280, x, y, 240000, oktaw(240000, mp, 9)) * 3800 * p.g : 0;
  return Math.max(20, 1200 + fbmO(S + 260, x, y, 4000000, 3) * 350 + fbmO(S + 270, x, y, 120000, k, 0.52) * 170 + gr);
}
function wysokoscPelna(x, y, mp = 1) {
  if (!P.piaski) return wysokoscWielka(x, y, mp);
  x = zawinX(x);
  const p = polaPelne(x, y, Math.max(mp, 250)), h = tloPelne(x, y, Math.max(mp, 250), p); if (mp > 60) return h;
  const blisko = (xx) => fbm(S + 2, xx / 140, y / 140, 4) * (1.5 + P.preset.gory * 0.55) + fbm(S + 4, xx / 14, y / 14, 2) * 0.5 + (p.g > 0 ? (1 - Math.abs(fbm(S + 3, xx / 420, y / 420, 3))) ** 2 * 45 * p.g : 0);
  let b = blisko(x); if (x > OBW_M / 2 - SZEW_M) { const t = (x - (OBW_M / 2 - SZEW_M)) / SZEW_M, u = t * t * (3 - 2 * t); b = b * (1 - u) + blisko(x - OBW_M) * u; }
  return h + b;
}
// Wysokość do progów i odcieni map (dobranych do małej planety): nad okolicą, a nie nad poziomem zerowym.
// Planety z morzami: niziny leżą przy poziomie morza, więc zostają bez zmian, a góry są ściśnięte (12 m i 1/12 reszty).
function wzgledna(h, x, y) {
  if (!P.pelna) return h;
  if (P.piaski) return h - tloPelne(x, y) + 6;
  if (rodzaj()?.kratery && h > 0) return h - wysokoscWielkaN(x, y, 250) + 6;
  return h < 12 ? h : 12 + (h - 12) / 12;
}

// ---------- Prawdziwa skala planet z morzami, rzekami, lasami, miastami, lawą i kraterami ----------
// Największe formy (lądy, pasma gór, lasy, zabudowa) liczą te same wzory co na pomniejszonej kuli, w jej metrach (naMalej), więc z
// orbity planeta wygląda tak samo i ma te same udziały. Niżej dochodzą okresowe oktawy (fbmO) aż do gruntu. Niziny leżą 0–100 m nad
// morzem, bo od zera liczy się woda (h < 0), brzegi i rzeki; góry mają do ok. 3 km.
function naMalej(f, x, y) {
  const o = OBW_M, sk = OBW_M / OBW_MALY; x = zawinX(x) / sk; y /= sk;
  OBW_M = OBW_MALY;
  let w = f(x, y);
  if (x > OBW_M / 2 - SZEW_M) { const t = (x - (OBW_M / 2 - SZEW_M)) / SZEW_M, u = t * t * (3 - 2 * t); w = w * (1 - u) + f(x - OBW_M, y) * u; }
  OBW_M = o;
  return w;
}
const kontMaly = (x, y) => { const [wx, wy] = zawin(x, y); return kontynent(wx, wy, x, y) - P.c0; };
const wulkanMaly = (x, y) => wulkan(x, y) ?? 1;
const goryMale = (x, y) => { const [wx, wy] = zawin(x, y); return fbm(S + 33, wx / 2400, wy / 2400, 3) - P.m0; };
function ladWielki(x, y, mp) {                          // > 0 ląd, < 0 morze; przy brzegu dochodzą zatoki od 12 km do ok. 50 m
  const c = naMalej(kontMaly, x, y);
  return Math.abs(c) > 0.06 || P.woda ? c : c + fbmO(S + 300, x, y, 12000, oktaw(12000, mp, 8)) * (0.003 + 0.009 * naMalej(poszarpanie, x, y));
}
function gorySila(x, y, mp) {                           // 0–1: jak mocno wyrasta tu pasmo górskie
  if (P.m0 >= 9) return 0;
  const m = naMalej(goryMale, x, y); if (m < -0.12) return 0;
  const g = Math.max(0, Math.min(1, (m + fbmO(S + 220, x, y, PELNA_L0, oktaw(PELNA_L0, Math.max(mp, 250), 10)) * 0.07) / 0.12));
  return g * g * (3 - 2 * g);
}
// Kratery od wielkości mórz księżycowych po 60-metrowe: [siatka m, część komórek, głębokość m, ziarno, waga w barwie].
const KRATERY_WIELKIE = [[60000, 0.3, 60, 62, 5], [12000, 0.3, 30, 66, 4], [2500, 0.3, 12, 70, 3], [300, 0.3, 3.5, 58, 2]];
function krateryWielkie(x, y, mp) {                     // [wysokość m, odcień w skali małej kuli]
  const sk = OBW_M / OBW_MALY; let w = 0, b = 0; x = zawinX(x);
  for (const [L, ile, gl, s, wb] of [[7000 * sk, 0.35, 700, 50, 30], [1800 * sk, 0.3, 300, 54, 12], [300 * sk, 0.3, 150, 58, 6], ...KRATERY_WIELKIE]) {
    if (L * 0.25 < mp * 2) continue;
    const n = Math.max(3, Math.round(OBW_M / L)), cw = OBW_M / n, ci = Math.floor(x / cw), cj = Math.floor(y / L);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const i = ci + di, j = cj + dj, iw = ((i % n) + n) % n;
      if (los(S + s, iw, j) > ile) continue;
      const kx = (i + 0.2 + los(S + s + 1, iw, j) * 0.6) * cw, ky = (j + 0.2 + los(S + s + 2, iw, j) * 0.6) * L;
      const r = L * (0.12 + los(S + s + 3, iw, j) * 0.22), d = Math.hypot(x - kx, y - ky) / r;
      if (d < 1.8) { const p = (d < 1 ? (d * d - 1) * 0.9 : 0) + 0.3 * Math.exp(-(((d - 1) / 0.2) ** 2)); w += p * gl; b += p * wb; }
    }
  }
  return [w, b];
}
// Nurt: 0 środek rzeki, 1 brzeg koryta. Duże rzeki (koryto ok. 80 m) co setki kilometrów, strumienie (ok. 12 m) co kilka.
const RZEKI = [[21, 250000, 11, 0.42, 6e-4, 12], [23, 9000, 6, 0.45, 2.4e-3, 10]];
const nurtWielki = (r, x, y, mp) => Math.abs(fbmO(S + r[0], x, y, r[1], oktaw(r[1], mp, r[2]), r[3])) / r[4];
function nurt(x, y) {                                   // do zarysu rzek na holomapie, w obu skalach
  if (P.pelna) return Math.min(...RZEKI.map((r) => nurtWielki(r, x, y, 4)));
  const [wx, wy] = zawin(x, y); return rzeka(wx, wy) / RZ_SZER;
}
function koryto(h, n, dolina) {                         // dolina i koryto jak w wysokoscP; ku wyżynom zanikają
  if (n >= dolina || h <= 0.3 || h > 40) return h;
  const zanik = Math.min(1, (40 - h) / 16), d = 1 - n / dolina, hd = h - (h - 1.2) * d * d * 0.55 * zanik;
  return hd + (-0.6 - hd) * Math.min(1, Math.max(0, 1 - n) * 2.2) * zanik;
}
function wysokoscWielkaN(x, y, mp = 1) {                // teren bez zabudowy
  if (P.rodzaj === 4) return -60;
  x = zawinX(x);
  const ost = (v) => Math.max(0, Math.min(1, v)), gory = P.preset.gory, c = ladWielki(x, y, mp), fale = () => fbmO(S + 270, x, y, 60000, oktaw(60000, mp, 9));
  if (P.woda === 2) { const h = -14 + c * 8 + fale() * 4; return h > -4 ? -1.6 - 2.4 * Math.exp(-(h + 4) / 2.4) : h; }
  if (c < 0 && !P.woda) return c * 34 - 3 * (1 - Math.exp(c / 0.0004));                // dno: od razu po kolana, dalej coraz głębiej
  const kr = rodzaj()?.kratery, lad = P.woda ? 1 : ost(c / 0.02), g = gorySila(x, y, mp) * (P.woda ? 1 : ost(c / 0.03));
  let h = P.woda ? 9 + Math.max(0, c) * 8 : c * 34 + 5 * (1 - Math.exp(-c / 0.0004));
  h += Math.max(0, fale() + 0.5) * (4 + gory * 3) * lad;                              // niziny i wyżyny
  if (g > 0) h += (grzbiety(S + 280, x, y, 240000, oktaw(240000, mp, 9)) * 3200 + 80) * g;
  if (P.preset.kont >= 11) { const v = naMalej(wulkanMaly, x, y); if (v < 1) h += (1 - v) ** 1.6 * 2400 - (v < 0.16 ? (0.16 - v) / 0.16 * 700 : 0); }
  if (kr) h += krateryWielkie(x, y, mp)[0] + (P.woda ? 1300 : 0);
  if (P.woda === 1 && h < 4) h = 1.6 + 2.4 * Math.exp((h - 4) / 2.4);
  if (mp <= 60) {                                       // pagórki przy gruncie; przy brzegu i w dolinach słabną, więc nie robią kałuż
    const blisko = (xx) => fbm(S + 2, xx / 140, y / 140, 4) * (1.5 + gory * 0.55) + fbm(S + 4, xx / 14, y / 14, 2) * 0.5 + (g > 0 ? (1 - Math.abs(fbm(S + 3, xx / 420, y / 420, 3))) ** 2 * 45 * g : 0);
    let b = blisko(x); if (x > OBW_M / 2 - SZEW_M) { const t = (x - (OBW_M / 2 - SZEW_M)) / SZEW_M, u = t * t * (3 - 2 * t); b = b * (1 - u) + blisko(x - OBW_M) * u; }
    if (h > 0) h = Math.max(Math.min(h, 1.5), h + b * ost((h - 1) / 6));
  }
  if (!P.woda && h > 0.3 && h <= 40 && mp <= 400) for (const r of RZEKI) if (mp * 12 < r[1] / 20) h = koryto(h, nurtWielki(r, x, y, mp), r[5]);
  return h;
}
function wysokoscWielka(x, y, mp = 1) { const h = wysokoscWielkaN(x, y, mp); return P.miasto ? miastoH(x, y, h) : h; }

// Maska pasm górskich jak w wysokoscP (> 0: góry), zszyta na szwie mapy.
function maskaGor(x, y) {
  x = zawinX(x);
  const m = (xx) => { const [wx, wy] = zawin(xx, y); return fbm(S + 33, wx / 2400, wy / 2400, 3) - P.m0; };
  if (x > OBW_M / 2 - SZEW_M) { const t = (x - (OBW_M / 2 - SZEW_M)) / SZEW_M, u = t * t * (3 - 2 * t); return m(x) * (1 - u) + m(x - OBW_M) * u; }
  return m(x);
}
// Gazowy olbrzym: pasy wzdłuż równoleżników, zawirowania z szumu po kole długości (bez szwu) i jedna wielka burza.
function barwaGazu(x, lat) {
  const pal = GAZY[hash(S, 19, 1) % GAZY.length], n = pal.length, lon = xNaLon(x), c = Math.cos(lon) * 2.2, s = Math.sin(lon) * 2.2;
  const wir = fbm(S + 201, c, s + lat * 7, 4) * 0.55 + fbm(S + 202, c * 4, s * 4 + lat * 40, 3) * 0.12;
  let w = Math.sin(lat) * (5 + hash(S, 19, 2) % 6) + wir;
  const blon = los(S, 19, 3) * 2 * Math.PI - Math.PI, blat = (los(S, 19, 4) - 0.5) * 0.9, br = 0.12 + los(S, 19, 5) * 0.1;
  let dl = lon - blon; dl -= Math.round(dl / (2 * Math.PI)) * 2 * Math.PI;
  const db = Math.hypot(dl * Math.cos(lat) / (br * 1.8), (lat - blat) / br);
  if (db < 1) w += (1 - db) * 3 * Math.sin(db * 9);                                   // spirala burzy
  const f = ((w % 1) + 1) % 1 * n, i = Math.floor(f), t = f - i, u = t * t * (3 - 2 * t);
  let k = mieszaj(pal[i % n], pal[(i + 1) % n], u);
  if (db < 1) k = mieszaj(k, [196, 92, 64], (1 - db) * 0.55);
  return k;
}
function wierszRodzaju(d, sw, szer, wys, v) {
  const y = (v + 0.5) / wys * (OBW_M / 2) - OBW_M / 4, lat = yNaLat(y);
  for (let u = 0; u < szer; u++) {
    const [kol, s] = barwaTerenu((u + 0.5) / szer * OBW_M - OBW_M / 2, y, lat);
    sw[v * szer + u] = s;
    const k = (v * szer + u) * 4; d[k] = kol[0]; d[k + 1] = kol[1]; d[k + 2] = kol[2]; d[k + 3] = 255;
  }
}

// Kula w rzucie ortograficznym: d (RGBA, w × h), środek cx, cy i promień R w pikselach. lon, lat: punkt pośrodku tarczy,
// lonS: długość, nad którą stoi słońce (nad równikiem), w radianach. tex: {d, sw, szer, wys} z wierszTekstury.
// Ten sam wzór światła ma shader w kula_gl.js (okno z dalszych orbit): zmiany rób w obu miejscach.
// okno = true (okno mostka): tekstura wygładzona, a piksele poza tarczą powtarzają jej brzeg (tarczę przycina scena).
function kulaPiksele(d, w, h, cx, cy, R, lon0, lat0, lonS, tex, okno = false) {
  const c = Math.cos(lat0), s = Math.sin(lat0), { d: t, sw: miasta, szer, wys } = tex;
  const j0 = okno ? 0 : Math.max(0, Math.floor(cy - R)), j1 = okno ? h : Math.min(h, Math.ceil(cy + R));
  const i0 = okno ? 0 : Math.max(0, Math.floor(cx - R)), i1 = okno ? w : Math.min(w, Math.ceil(cx + R));
  for (let j = j0; j < j1; j++) {
    for (let i = i0; i < i1; i++) {
      let X = (i + 0.5 - cx) / R, Y = -(j + 0.5 - cy) / R, rr = X * X + Y * Y;
      if (rr > 1) { if (!okno) continue; const q = 1 / Math.sqrt(rr); X *= q; Y *= q; rr = 1; }
      const Zc = Math.sqrt(1 - rr), Y1 = Math.max(-1, Math.min(1, Y * c + Zc * s)), Z1 = -Y * s + Zc * c;
      const lat = Math.asin(Y1), lon = lon0 + Math.atan2(X, Z1);
      const fu = ((lon / (2 * Math.PI) + 0.5) % 1 + 1) % 1 * szer, fv = (0.5 - lat / Math.PI) * wys;
      let r, g, b, m;
      if (okno) {
        const uu = Math.floor(fu - 0.5), du = fu - 0.5 - uu, vv = Math.max(0, Math.min(wys - 1, fv - 0.5)), v0 = Math.floor(vv), dv = vv - v0;
        const u0 = (uu + szer) % szer, u1 = (uu + 1) % szer, v1 = Math.min(wys - 1, v0 + 1);
        const p00 = v0 * szer + u0, p10 = v0 * szer + u1, p01 = v1 * szer + u0, p11 = v1 * szer + u1;
        const a = (1 - du) * (1 - dv), e = du * (1 - dv), f = (1 - du) * dv, q = du * dv;
        r = t[p00 * 4] * a + t[p10 * 4] * e + t[p01 * 4] * f + t[p11 * 4] * q;
        g = t[p00 * 4 + 1] * a + t[p10 * 4 + 1] * e + t[p01 * 4 + 1] * f + t[p11 * 4 + 1] * q;
        b = t[p00 * 4 + 2] * a + t[p10 * 4 + 2] * e + t[p01 * 4 + 2] * f + t[p11 * 4 + 2] * q;
        m = miasta[p00] * a + miasta[p10] * e + miasta[p01] * f + miasta[p11] * q;
      } else {
        const p = Math.min(wys - 1, Math.max(0, Math.floor(fv))) * szer + Math.min(szer - 1, Math.floor(fu));
        r = t[p * 4]; g = t[p * 4 + 1]; b = t[p * 4 + 2]; m = miasta[p];
      }
      const wysS = Math.cos(lat) * Math.cos(lon - lonS);                       // wysokość słońca w tym punkcie
      const dzien = Math.max(0, Math.min(1, (wysS + 0.06) / 0.2)), brzeg = 0.55 + 0.45 * Zc;   // przyciemnienie krawędzi kuli
      const f = (0.16 + 0.84 * dzien) * brzeg, zm = dzien > 0 && dzien < 1 ? (1 - Math.abs(2 * dzien - 1)) * 0.25 : 0;
      const o = (j * w + i) * 4, L = m * (1 - dzien) * brzeg;
      d[o] = r * f + 255 * zm * 0.6 + 255 * L; d[o + 1] = g * f + 110 * zm * 0.4 + 200 * L; d[o + 2] = b * f + (1 - dzien) * 14 + 110 * L; d[o + 3] = 255;
    }
  }
}
