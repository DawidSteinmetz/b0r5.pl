// Promień orbity okrętu przy planecie (km od środka planety): wariant orbity i dolot między wariantami.
// To samo co api/floty.php (floty_promien_orbity_km, floty_podejscie_teraz): mapa rysuje okręt w tym miejscu,
// a okno mostka liczy z niego wielkość planety — dzięki temu oba widoki zgadzają się w każdej chwili dolotu.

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
// Różnica ciągu burt skręca tylko lekko (jak api/bitwa_silnik.php BITWA_SKRET_ROZNICY); manewrowe są w r.trym.
const SKRET_ROZNICY = 0.1;
export function recznyStan(r, t) {
  const T = Math.max(0, Math.min(180, t - r.t0));
  let kurs = r.kurs, v = r.v, kc = r.kurs_cel, kx = r.k ? r.k[0] : 0, ky = r.k ? r.k[1] : 0;
  for (let s = 0; s < T; s += 1) {
    const dt = Math.min(1, T - s);
    if (kc != null && !r.blokada) {           // blokada: serwer nie obraca do kursu zadanego, więc tu też nie
      const d = norm180r(kc - kurs), zw = (r.obrot / 60) * (d < 0 ? r.ml : r.mp) * dt;
      kurs = norm180r(kurs + Math.max(-zw, Math.min(zw, d)));
      if (Math.abs(norm180r(kc - kurs)) < 1e-6) { kurs = kc; kc = null; }
    }
    v += Math.max(-r.a * dt, Math.min(r.a * dt, r.cel - v));
    kurs = norm180r(kurs + ((v > 0 ? SKRET_ROZNICY * r.roznica * (r.obrot / 60) * Math.min(1, (2 * v) / r.v_maks) : 0) + r.trym) * dt);
    if (!r.orbita) {
      const kr = (kurs * Math.PI) / 180;
      kx += (v * Math.sin(kr) + r.vb * Math.cos(kr)) * dt;
      ky += (v * Math.cos(kr) - r.vb * Math.sin(kr)) * dt;
    }
  }
  return { kurs: (((90 - kurs) % 360) + 360) % 360, k: r.orbita ? null : [kx, ky], v, kursNav: kurs };
}
