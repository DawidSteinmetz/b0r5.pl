// Kordon grawitacyjny — to samo co api/kordon.php (zmiana tempa ślimaka: KORDON_KMS tu i tam jednocześnie).
// Każde ciało z polem grawitacyjnym (gwiazda, planeta, księżyc) otacza studnia; w niej każda jednostka pełznie: najwyżej
// KORDON_KMS km/s. Wyjątek (liczy serwer): jednostka atmosferyczna, która ląduje na tym ciele.
// Studnie przychodzą z serwera: { v: km/s ślimaka, studnie: [[kx, ky, r], ...] } (km od słońca).

export const KORDON_KMS = 200;  // jak api/kordon.php (uzasadnienie tam)

export function wStudni(kx, ky, kordon) {
  if (!kordon?.studnie) return false;
  for (const s of kordon.studnie) if (Math.hypot(kx - s[0], ky - s[1]) < s[2]) return true;
  return false;
}

// Odległość (km) do najbliższej granicy studni.
export function doGranicy(kx, ky, kordon) {
  let min = Infinity;
  for (const s of kordon?.studnie || []) min = Math.min(min, Math.abs(Math.hypot(kx - s[0], ky - s[1]) - s[2]));
  return min;
}

export const vKordonu = (kordon) => Number(kordon?.v) || KORDON_KMS;

// Ułamek drogi po ułamku czasu f na trasie z czasem przejścia ([kx, ky, u] — u: ułamek czasu lotu); bez u — f.
// Jak kordon_droga_z_czasu w api/kordon.php.
export function drogaZCzasu(trasa, f) {
  const n = Array.isArray(trasa) ? trasa.length : 0;
  if (n < 2 || trasa[0][2] == null) return f;
  f = Math.max(0, Math.min(1, f));
  const dl = [0];
  for (let i = 0; i < n - 1; i++) dl.push(dl[i] + Math.hypot(Number(trasa[i + 1][0]) - Number(trasa[i][0]), Number(trasa[i + 1][1]) - Number(trasa[i][1])));
  const calosc = dl[n - 1];
  if (calosc <= 0) return f;
  for (let i = 0; i < n - 1; i++) {
    const u0 = Number(trasa[i][2]), u1 = Number(trasa[i + 1][2]);
    if (f <= u1 || i === n - 2) {
      const p = u1 > u0 ? Math.max(0, Math.min(1, (f - u0) / (u1 - u0))) : 1;
      return (dl[i] + (dl[i + 1] - dl[i]) * p) / calosc;
    }
  }
  return 1;
}

// Lot między układami: [u1, u2] — do u1 jednostka wypełza ze studni startu, od u2 pełznie w studni celu
// (na mapie galaktyki stoi wtedy w miejscu). Jak kordon_postep w api/kordon.php.
export function postepKordonu(f, k) {
  f = Math.max(0, Math.min(1, f));
  if (!Array.isArray(k)) return f;
  const u1 = Number(k[0]), u2 = Number(k[1]);
  return u2 > u1 ? Math.max(0, Math.min(1, (f - u1) / (u2 - u1))) : f < u1 ? 0 : 1;
}
