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
