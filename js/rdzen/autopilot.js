// Przewidywana trasa autopilota w układzie (mapa galaktyki, pulpit L6 Nawigacja). Ten sam sterownik i ta sama fizyka
// co serwer (api/lot_reczny.php: lot_reczny_autopilot_steruj, lot_reczny_autopilot_lec): co sekundę sternik ustawia
// silniki główne i manewrowe, okręt obraca się i rozpędza (hamuje) według nich. Startuje z bieżącego ruchu okrętu —
// pełny ciąg i skręt w lewo dają najpierw łuk w lewo, potem zawracanie ku celowi — i liczy się na nowo, gdy okręt się
// przesunie albo zmieni nastawy. Zmiana wzorów: tu i w lot_reczny.php jednocześnie.
//
// Jednostki: km i km/s, położenie w km od słońca (osie mapy, y na północ) albo względem okrętu (L6) — wzory tego nie
// rozróżniają. Kurs nawigacyjny: od północy, zgodnie z zegarem.

import { wStudni, doGranicy, vKordonu } from './kordon.js';

const RAD = Math.PI / 180;
const norm180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180;
// Różnica ciągu burt skręca tylko lekko (api/bitwa_silnik.php BITWA_SKRET_ROZNICY).
const SKRET_ROZNICY = 0.1;
const MAKS_KROKOW = 20000;   // jak LOT_RECZNY_AUTO_MAKS_KROKOW

// Prędkość kątowa (°/s) z różnicy ciągu burt — jak lot_reczny_omega.
const omega = (roznica, obrot, v, vMaks) => (v > 0 ? SKRET_ROZNICY * roznica * (obrot / 60) * Math.min(1, (2 * v) / Math.max(1e-9, vMaks)) : 0);

// Sterownik: decyzja na najbliższą sekundę (jak lot_reczny_autopilot_steruj). s: e, d, droga, v; p: a, vG, obrot, ml, mp, tol.
export function steruj(s, p) {
  const e = s.e, ae = Math.abs(e);
  const a = Math.max(1e-12, p.a), vG = Math.max(1e-12, p.vG);
  const w = (p.obrot / 60) * (e < 0 ? p.ml : p.mp);
  const man = ae < 0.05 || w <= 0 ? 0 : Math.min(1, ae / w);
  let vC = a * (Math.sqrt((2 * Math.max(0, s.droga - p.tol / 2)) / a + 0.25) - 0.5);
  if (ae > 2 && w > 0) vC = Math.min(vC, w * RAD * s.d * (ae >= 90 ? 0.125 : 1 / (2 * Math.sin(ae * RAD))));
  const c = Math.max(0, Math.min(1, vC / vG));
  let sil;
  if (ae <= 10) sil = [c, c, c];
  else {
    const zew = Math.min(1, 3 * c);
    sil = e < 0 ? [0, zew, 0] : [zew, 0, 0];
  }
  return { sil_max_l: sil[0], sil_max_p: sil[1], sil_srodek: sil[2], man_skret_l: e < 0 ? man : 0, man_skret_p: e > 0 ? man : 0 };
}

// Lot do celu od stanu { k: [kx, ky], kurs (nawigacyjny), v (km/s) }. trasa — omijająca ciała łamana z serwera
// ([[kx, ky], ...], punkt 0 = start, krok — bieżący punkt); celW(t, x, y) → [x, y] — cel końcowy w chwili t sekund
// od startu (planeta krąży: orbita od strony okrętu). p — parametry z serwera (lot_reczny_autopilot_p).
// Zwraca { punkty: [[kx, ky], ...] (start … przylot), czas (s), przylot, obrot (s do wejścia na kurs), kurs (do celu teraz) }.
export function symulujAutopilota({ k, kurs, v, trasa, krok = 1, celW, p, maksS = 12 * 3600 }) {
  if (!k || !p || !Array.isArray(trasa) || !trasa.length) return null;
  let kx = Number(k[0]), ky = Number(k[1]);
  kurs = Number.isFinite(kurs) ? kurs : 0;
  v = Number.isFinite(v) && v > 0 ? v : 0;
  if (!Number.isFinite(kx) || !Number.isFinite(ky)) return null;
  const n = trasa.length, tol = p.tol ?? 2000, a = Math.max(1e-12, p.a), vG = p.v_pelny, vMaks = p.v_maks, obrot = p.obrot;
  krok = Math.max(1, Math.min(n - 1, krok));
  const sterP = { a, vG, obrot, ml: p.ml, mp: p.mp, tol };
  const trymOdch = p.trym_odch || 0;
  const wPor = (obrot / 60) * Math.min(p.ml, p.mp) * RAD;
  const zero = { sil_max_l: 0, sil_max_p: 0, sil_srodek: 0, man_skret_l: 0, man_skret_p: 0 };
  // Kordon grawitacyjny (p.kordon z serwera, js/rdzen/kordon.js): w studni ciała okręt pełznie; krok kończy się na granicy.
  const kordon = p.kordon || null, vK = vKordonu(kordon);
  const wylicz = (t) => {
    const cel = celW(t, kx, ky);
    const pkt = (i) => (i >= n - 1 ? cel : [Number(trasa[i][0]), Number(trasa[i][1])]);
    while (krok < n - 1) {
      const [px, py] = pkt(krok);
      if (Math.hypot(px - kx, py - ky) > Math.max(tol, (0.5 * v) / Math.max(1e-9, wPor))) break;
      krok++;
    }
    const [px, py] = pkt(krok), dx = px - kx, dy = py - ky, d = Math.hypot(dx, dy);
    let droga = d;
    for (let i = krok; i < n - 1; i++) { const [x1, y1] = pkt(i), [x2, y2] = pkt(i + 1); droga += Math.hypot(x2 - x1, y2 - y1); }
    const namiar = d > 1e-6 ? Math.atan2(dx, dy) / RAD : kurs;
    return { d, droga, namiar, e: norm180(namiar - kurs), koniec: krok >= n - 1, cel };
  };
  const punkty = [[kx, ky]];
  let t = 0, kroki = 0, przylot = false, obrotS = null, kursNaCel = null, kursOstatni = kurs;
  while (t < maksS && kroki < MAKS_KROKOW) {
    const s = wylicz(t);
    if (kursNaCel == null) kursNaCel = s.namiar;
    if (obrotS == null && Math.abs(s.e) < 2) obrotS = t;
    if (s.koniec && s.d < tol && v <= Math.max(2 * a, Math.sqrt(2 * a * tol))) { przylot = true; punkty.push(s.cel); break; }
    const ster = p.blokada ? zero : steruj({ ...s, v }, sterP);
    const vT = (vG * (ster.sil_max_l + ster.sil_max_p + ster.sil_srodek)) / 3;
    const roznica = ster.sil_max_l - ster.sil_max_p;
    const omegaMan = p.blokada ? 0 : (obrot / 60) * (ster.man_skret_p * p.mp - ster.man_skret_l * p.ml);
    const wS = kordon && wStudni(kx, ky, kordon);
    if (wS) v = Math.min(v, vK);
    const vRef = wS ? Math.min(vT, vK) : vT;
    let dt = 1;
    if (Math.abs(s.e) < 0.2 && omegaMan === 0 && Math.abs(roznica) < 1e-9 && Math.abs(trymOdch) < 1e-9 && Math.abs(v - vRef) < 1e-6 && v > 0) {
      const zapas = Math.min(s.d - v / Math.max(1e-9, wPor) - 2 * v, s.droga - (v * v) / (2 * a) - 2 * v);
      dt = Math.max(1, Math.floor(zapas / v / 2));
    }
    if (kordon && v > 0) {
      const dg = doGranicy(kx, ky, kordon) / v;
      dt = wS ? Math.min(dt, Math.max(1, Math.floor(dg))) : Math.min(dt, Math.max(0.05, dg));
    }
    dt = Math.min(dt, maksS - t);
    v = Math.max(0, v + Math.max(-a * dt, Math.min(a * dt, vRef - v)));
    const om = omegaMan + (p.blokada ? 0 : omega(roznica, obrot, v, vMaks) + trymOdch);
    kurs = norm180(kurs + om * dt);
    const kr = kurs * RAD;
    kx += v * Math.sin(kr) * dt;
    ky += v * Math.cos(kr) * dt;
    t += dt;
    kroki++;
    // Punkty łamanej: na łuku co ok. 1°, w przelocie każdy długi krok.
    if (Math.abs(norm180(kurs - kursOstatni)) >= 1 || dt > 1) { punkty.push([kx, ky]); kursOstatni = kurs; }
    if (!Number.isFinite(kx) || !Number.isFinite(ky)) return null;
  }
  if (!przylot) punkty.push([kx, ky]);
  return { punkty, czas: t, przylot, obrot: obrotS ?? t, kurs: kursNaCel };
}

// Cel końcowy autopilota: punkt albo orbita planety (promień ro) od strony okrętu — jak celW w lot_reczny_autopilot_lec.
// pozycjaPlanety(t) → [x, y] planety w chwili t sekund od startu albo null (cel = punkt).
export function celAutopilota(punkt, pozycjaPlanety, ro) {
  if (!pozycjaPlanety) return () => punkt;
  return (t, x, y) => {
    const pl = pozycjaPlanety(t);
    if (!pl) return punkt || [x, y];
    const d = Math.hypot(x - pl[0], y - pl[1]);
    return d > ro && d > 0 ? [pl[0] + ((x - pl[0]) / d) * ro, pl[1] + ((y - pl[1]) / d) * ro] : [x, y];
  };
}
