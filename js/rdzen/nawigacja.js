// Rdzeń nawigacji w układzie — to samo co api/nawigacja.php (model pozycji opisany tam). Testy wspólne z serwerem:
// narzedzia/nawigacja/testy.php zapisuje przypadki, narzedzia/nawigacja/testy.mjs sprawdza na nich ten plik.

export const NISKA_ORBITA_KM = 300;
const RAD = Math.PI / 180;

// Promień orbity wariantu (km od środka ciała o promieniu R).
export function promienOrbity(R, wariant) {
  if (wariant === 'srednia') return R * 4;
  if (wariant === 'daleka') return R * 15;
  return R + NISKA_ORBITA_KM;
}

// Miejsce na orbicie: środek ciała + promień wariantu w kierunku kąta (°).
export function punktOrbity(srodek, R, wariant, katDeg) {
  const ro = promienOrbity(R, wariant), a = katDeg * RAD;
  return [Number(srodek[0]) + Math.cos(a) * ro, Number(srodek[1]) + Math.sin(a) * ro];
}

export function kat(dx, dy) {
  const k = ((Math.atan2(dy, dx) / RAD) % 360 + 360) % 360;
  return k >= 360 ? 0 : k;
}

// Punkt trasy po ułamku czasu f: [kx, ky, kurs°]. Trasa [kx, ky, u] (u — ułamek czasu ruchu) — po czasie, inaczej po drodze.
export function punktTrasy(trasa, f) {
  const n = Array.isArray(trasa) ? trasa.length : 0;
  if (n < 2) return n ? [Number(trasa[0][0]), Number(trasa[0][1]), 0] : null;
  f = Math.max(0, Math.min(1, f));
  const P = (i, j) => Number(trasa[i][j]);
  const dl = [0];
  for (let i = 0; i < n - 1; i++) dl.push(dl[i] + Math.hypot(P(i + 1, 0) - P(i, 0), P(i + 1, 1) - P(i, 1)));
  const calosc = dl[n - 1];
  if (calosc <= 0) return [P(0, 0), P(0, 1), 0];
  let s = f * calosc;
  if (trasa[0][2] != null) {
    s = calosc;
    for (let i = 0; i < n - 1; i++) {
      const u0 = P(i, 2), u1 = P(i + 1, 2);
      if (f <= u1 || i === n - 2) {
        const p = u1 > u0 ? Math.max(0, Math.min(1, (f - u0) / (u1 - u0))) : 1;
        s = dl[i] + (dl[i + 1] - dl[i]) * p;
        break;
      }
    }
  }
  for (let i = 0; i < n - 1; i++) {
    const d = dl[i + 1] - dl[i];
    if (d <= 0) continue;
    if (s <= dl[i + 1] || i === n - 2) {
      const p = Math.max(0, Math.min(1, (s - dl[i]) / d));
      return [P(i, 0) + (P(i + 1, 0) - P(i, 0)) * p, P(i, 1) + (P(i + 1, 1) - P(i, 1)) * p, kat(P(i + 1, 0) - P(i, 0), P(i + 1, 1) - P(i, 1))];
    }
  }
  return [P(n - 1, 0), P(n - 1, 1), kat(P(n - 1, 0) - P(n - 2, 0), P(n - 1, 1) - P(n - 2, 1))];
}

// Pozycja w locie w chwili t: układ odniesienia (rama(t) — położenie ciała, przed startem w chwili startu, po przylocie
// w chwili przylotu; bez ramy — słońce) + punkt trasy.
export function pozycjaLotu(trasa, od, doT, t, rama) {
  const p = punktTrasy(trasa, doT > od ? (t - od) / (doT - od) : 1);
  if (!p) return null;
  const o = rama ? rama(Math.min(Math.max(t, od), doT)) : [0, 0];
  if (!o) return null;
  return [p[0] + o[0], p[1] + o[1], p[2]];
}
