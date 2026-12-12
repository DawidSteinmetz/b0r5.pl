// Promień orbity okrętu przy planecie (km od środka planety): wariant orbity i dolot między wariantami.
// To samo co api/floty.php (floty_promien_orbity_km, floty_podejscie_teraz): mapa rysuje okręt w tym miejscu,
// a okno mostka liczy z niego wielkość planety — dzięki temu oba widoki zgadzają się w każdej chwili dolotu.

import { wStudni, doGranicy, vKordonu } from './kordon.js';

const KOLEJ = ['krawedz', 'daleka', 'srednia', 'bliska'];
const ETAPY_MIN = [60, 15, 8]; // krawędź↔daleka, daleka↔średnia, średnia↔bliska (DOLOT_ETAPY_MIN)
export const NISKA_ORBITA_KM = 300;

export function promienWariantu(Rpl, wariant) {
  return { bliska: Rpl + NISKA_ORBITA_KM, srednia: Rpl * 4, daleka: Rpl * 15 }[wariant] ?? null;
}

// Dolot (`widok.dolot` / obiekt mapy: {z, na, od, do}, czas w sekundach świata): przed startem promień wariantu `z`,
// po końcu — `na`, w trakcie płynnie przez kolejne warianty (rozpęd na początku, hamowanie na końcu).
// null, gdy nie ma dolotu albo jego koniec leży poza studnią (krawędź układu).
export function promienDolotu(Rpl, dolot, t) {
  if (!dolot) return null;
  const i = KOLEJ.indexOf(dolot.z), j = KOLEJ.indexOf(dolot.na);
  if (i < 0 || j < 0 || i === j) return null;
  const r = (k) => promienWariantu(Rpl, KOLEJ[k]);
  if (r(i) == null || r(j) == null) return null;
  if (t <= dolot.od) return r(i);
  if (t >= dolot.do) return r(j);
  const x = (t - dolot.od) / Math.max(1, dolot.do - dolot.od);
  const f = x * x * (3 - 2 * x);
  const krok = j > i ? 1 : -1;
  const etapy = [];
  for (let k = i; k !== j; k += krok) etapy.push([k, ETAPY_MIN[Math.min(k, k + krok)]]);
  const calosc = etapy.reduce((s, [, m]) => s + m, 0);
  let zostalo = f * calosc;
  for (const [k, m] of etapy) {
    if (zostalo <= m) return r(k) + (r(k + krok) - r(k)) * (zostalo / m);
    zostalo -= m;
  }
  return r(j);
}

// Promień orbity obiektu teraz: z trwającego dolotu albo z wariantu (`domyslny`, gdy wariantu brak).
export function promienOrbity(Rpl, o, t, domyslny = 'daleka') {
  return promienDolotu(Rpl, o?.dolot, t) ?? promienWariantu(Rpl, o?.podejscie || domyslny) ?? Rpl * 15;
}

// Lot ręczny z mostka (api/lot_reczny.php, lot_reczny_mapa; MECHANIKA 11.5): stan `r` z chwili odczytu i parametry ruchu —
// te same wzory co serwer (krok 1 s: skręt do kursu zadanego, rozpęd, łuk z różnicy ciągu burt i trymu, przesuw dyszami).
// Mapa i okno mostka liczą z tego kurs i miejsce co klatkę, więc obrót i lot płyną między odczytami serwera (co kilka sekund)
// zamiast przeskakiwać. Kurs nawigacyjny (od północy, zgodnie z zegarem) → mapy (0° = wschód, 90° = północ): 90 − kurs.
// Zwraca { kurs (° mapy), k: [kx, ky] km od słońca albo null na orbicie, v (km/s), kursNav (° od północy) }.
const norm180r = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

// Skręt ustawiony na tym tablecie (suwaki skrętu — silniki manewrowe — na konsoli nawigacji), zanim serwer go potwierdzi.
// Okno mostka, mapa i pulpity kręcą (albo przestają) od chwili ruchu suwaka; bez tego liczyły dalej ze starego odczytu —
// okręt obracał się jeszcze do następnego odczytu (okno: co 6 s), gwałtownie stawał i wracał skokiem (5.12.2026).
// Wpis: id okrętu → { real (ms tabletu), l, p (nastawy man_skret 0…1) }; po 20 s albo gdy odczyt serwera jest nowszy — nieważny.
const STER_LOKALNY = new Map();
export function sterLokalny(id, l, p) {
  if (id != null) STER_LOKALNY.set(Number(id), { real: Date.now(), l: Number(l) || 0, p: Number(p) || 0 });
}
// Zmiana skrętu względem odczytu sprzed `wiekOdczytuS` sekund realnych: { odS — po ilu sekundach świata od odczytu,
// trym — nowy trym (°/s, jak serwer: trym odchylenia + manewrowe) } albo null. r: parametry ruchu z serwera
// (obrot, ml, mp, blokada, trym, man; autopilot — trym już bez manewrowych).
// wiekPytaniaS — ile sekund temu wysłano pytanie o ten odczyt (zmiana po nim jeszcze się w odczycie nie znalazła).
export function skretLokalny(id, r, wiekOdczytuS, tempo = 1, wiekPytaniaS = wiekOdczytuS) {
  const z = id != null ? STER_LOKALNY.get(Number(id)) : null;
  if (!z || !r) return null;
  const wiekZmiany = (Date.now() - z.real) / 1000;
  if (wiekZmiany > 20) { STER_LOKALNY.delete(Number(id)); return null; }
  if (wiekZmiany >= wiekPytaniaS) return null;          // odczyt serwera jest nowszy — już ją zawiera
  const man = r.blokada ? 0 : ((r.obrot || 0) / 60) * (z.p * (r.mp ?? 1) - z.l * (r.ml ?? 1));
  const baza = r.autopilot ? (r.trym || 0) : (r.trym || 0) - (r.man || 0);
  return { odS: Math.max(0, wiekOdczytuS - wiekZmiany) * tempo, trym: baza + man };
}

// Łagodne przejście na nowy odczyt serwera. Serwer liczy w pełnych sekundach, a odpowiedź idzie przez sieć raz krócej, raz
// dłużej, więc świeży odczyt trochę się różni od miejsca, do którego doszedł obraz — bez tego kurs i położenie przeskakiwały
// co odczyt. Różnica znika płynnie w `ms`; większa niż `maks` (prawdziwa zmiana, nie poprawka) — od razu.
// zrodlo — obiekt odczytu (nowy odczyt = nowy obiekt), kat — wartość w stopniach.
const LAGODZENIE = new Map();
let lagodzenieDo = 0;
export function lagodz(klucz, zrodlo, wart, { kat = false, maks = Infinity, ms = 1200 } = {}) {
  const t = performance.now(), w = LAGODZENIE.get(klucz);
  if (!Number.isFinite(wart)) return wart;
  if (!w || t - w.t > 2000) {
    if (LAGODZENIE.size > 300) LAGODZENIE.clear();
    LAGODZENIE.set(klucz, { zrodlo, odchyl: 0, od: t, byl: wart, t });
    return wart;
  }
  if (w.zrodlo !== zrodlo) {
    const d = kat ? norm180r(w.byl - wart) : w.byl - wart;
    w.odchyl = Math.abs(d) <= maks ? d : 0;
    w.od = t; w.zrodlo = zrodlo;
    if (Math.abs(w.odchyl) > 1e-9) lagodzenieDo = Math.max(lagodzenieDo, t + ms);
  }
  const x = Math.min(1, (t - w.od) / ms), wynik = wart + w.odchyl * (1 - x * x * (3 - 2 * x));
  w.byl = wynik; w.t = t;
  return kat ? ((wynik % 360) + 360) % 360 : wynik;
}
// Czy któreś przejście jeszcze trwa (pętla klatek nie może wtedy stanąć w połowie).
export const trwaLagodzenie = () => performance.now() < lagodzenieDo + 100;

// Różnica ciągu burt skręca tylko lekko (jak api/bitwa_silnik.php BITWA_SKRET_ROZNICY); manewrowe są w r.trym.
const SKRET_ROZNICY = 0.1;
export function recznyStan(r, t) {
  const T = Math.max(0, Math.min(180, t - r.t0));
  let kurs = r.kurs, v = r.v, kc = r.kurs_cel, kx = r.k ? r.k[0] : 0, ky = r.k ? r.k[1] : 0;
  // skręt zmieniony na tym tablecie po odczycie: od tej chwili nowy trym, a kurs zadany przestaje obowiązywać (jak serwer)
  const lok = skretLokalny(r.id, r, (t - r.t0) / (r.tempo || 1), r.tempo || 1);
  // Kordon grawitacyjny (js/rdzen/kordon.js, api/kordon.php): w studni ciała prędkość najwyżej ślimacza; krok kończy się
  // na granicy studni, żeby rozpędzony okręt zwolnił na niej, a nie za nią.
  const kordon = !r.orbita && r.kordon ? r.kordon : null, vK = vKordonu(kordon);
  for (let s = 0; s < T;) {
    let dt = Math.min(1, T - s);
    const wS = kordon && wStudni(kx, ky, kordon);
    if (wS) v = Math.min(v, vK);
    if (kordon && !wS && v > 0) dt = Math.min(dt, Math.max(0.05, doGranicy(kx, ky, kordon) / v));
    const celK = wS ? Math.min(r.cel, vK) : r.cel, vb = wS ? Math.max(-vK, Math.min(vK, r.vb || 0)) : r.vb;
    // bliska orbita to najniżej: okręt schodzący niżej staje (serwer zostawia go na tej orbicie, api/lot_reczny.php lot_reczny_granice)
    if (kordon?.granice && (v > 0 || celK > 0 || vb)) {
      const kr = (kurs * Math.PI) / 180, vv = Math.max(v, 1e-3), mx = vv * Math.sin(kr) + vb * Math.cos(kr), my = vv * Math.cos(kr) - vb * Math.sin(kr);
      let stop = false;
      for (const [gx, gy, gr] of kordon.granice) {
        const dx = kx - gx, dy = ky - gy, d = Math.hypot(dx, dy);
        if (d <= gr * 1.000001 && dx * mx + dy * my < -0.01 * d * Math.hypot(mx, my)) { stop = true; break; }
        dt = Math.min(dt, Math.max(0.5, Math.abs(d - gr) / Math.max(1, v)));
      }
      if (stop) { v = 0; break; }
    }
    const poZmianie = lok && s >= lok.odS;
    if (poZmianie) kc = null;
    if (kc != null && !r.blokada) {           // blokada: serwer nie obraca do kursu zadanego, więc tu też nie
      const d = norm180r(kc - kurs), zw = (r.obrot / 60) * (d < 0 ? r.ml : r.mp) * dt;
      kurs = norm180r(kurs + Math.max(-zw, Math.min(zw, d)));
      if (Math.abs(norm180r(kc - kurs)) < 1e-6) { kurs = kc; kc = null; }
    }
    v += Math.max(-r.a * dt, Math.min(r.a * dt, celK - v));
    kurs = norm180r(kurs + ((v > 0 ? SKRET_ROZNICY * r.roznica * (r.obrot / 60) * Math.min(1, (2 * v) / r.v_maks) : 0) + (poZmianie ? lok.trym : r.trym)) * dt);
    if (!r.orbita) {
      const kr = (kurs * Math.PI) / 180;
      kx += (v * Math.sin(kr) + vb * Math.cos(kr)) * dt;
      ky += (v * Math.cos(kr) - vb * Math.sin(kr)) * dt;
    }
    s += dt;
  }
  if (kordon && wStudni(kx, ky, kordon)) v = Math.min(v, vK);
  return { kurs: (((90 - kurs) % 360) + 360) % 360, k: r.orbita ? null : [kx, ky], v, kursNav: kurs };
}
