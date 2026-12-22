// Układ planszy istot, jeden dla wszystkich gatunków (opis: UKLAD.md): 12 × 9 pól, 4:3, jak „Podstawowa” postaci.
// Rzędy 1–5 to pięć kierunków, w nich 6 klatek biegu i 6 póz roli; rzędy 6–9: marsz, trafienie, upadek, śmierć.
export const KOL = 12, RZ = 9, POLE = 160;                  // wzór 1920 × 1440
// Kąt istoty względem kamery: 90 przodem do widza, 180 lewy profil, 270 tyłem. Prawa strona: odbicie w kodzie.
export const KIERUNKI = [['przód', 90], ['skos w lewo', 135], ['lewy profil', 180], ['skos tyłem', 225], ['tył', 270]];
const seria = (n, ile) => Array.from({ length: ile }, (_, i) => `${n} ${i + 1}`);
// Sześć póz roli w kolumnach 7–12 i póza dodatkowa (trzy przednie kierunki, pola 95, 106, 107).
export const ROLE = {
  roslinozerca: { pozy: [...seria('nasłuchuje', 3), ...seria('pasie się', 3)], dodatek: 'taranuje' },
  wataha: { pozy: ['stoi', 'węszy', 'warczy', 'przyczaja się', 'skacze', 'gryzie'], dodatek: 'żeruje' },
};
// Pole 0–107 → [poza, numer kierunku].
export function pole(rola, n) {
  const r = Math.floor(n / KOL), k = n % KOL, R = ROLE[rola];
  if (r < 5) return [k < 6 ? `bieg ${k + 1}` : R.pozy[k - 6], r];
  const i = n - 60; if (i < 30) return [`marsz ${i % 6 + 1}`, Math.floor(i / 6)];
  if (i < 35) return ['trafiona', i - 30]; if (i === 35) return [R.dodatek, 0];
  if (i < 41) return ['pada', i - 36]; if (i < 46) return ['leży', i - 41]; return [R.dodatek, i - 45];
}
