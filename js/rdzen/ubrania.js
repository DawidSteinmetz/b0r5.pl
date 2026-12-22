// Cennik jest wspólny z api/kreator_ubrania.php. Zakup zatwierdza serwer.
export const CENNIK = await fetch(new URL('./cennik_ubran.json', import.meta.url)).then((r) => {
  if (!r.ok) throw new Error('Nie udało się wczytać cennika ubrań.');
  return r.json();
});
const ceny = new Map(CENNIK.grupy.flatMap(({ cena, ids }) => ids.map((id) => [id, cena])));
export function czesciUbrania(w) {
  const rdzen = (s) => String(s || '').replace(/_(gora|dol)$/, '');
  if (w?.caly) return [['caly', rdzen(w.caly), 100]];
  return [['gora', rdzen(w?.gora), 60], ['dol', rdzen(w?.dol), 40]];
}
export function kosztUbrania(w, posiadane = []) {
  let koszt = 0; const brak = [];
  for (const [czesc, id, udzial] of czesciUbrania(w)) {
    if (!ceny.has(id)) return { koszt: null, brak };
    const klucz = czesc + ':' + id;
    if (!posiadane.includes(klucz)) { koszt += Math.round(ceny.get(id) * udzial / 100); brak.push(klucz); }
  }
  return { koszt, brak };
}
export const cenaKompletu = (id) => ceny.get(id);
