// Stroje cywilne dostępne w kreatorze i używane przy tworzeniu mieszkańców.
export const CYWILE = [
  { id: 'cywil_dolne', nazwa: 'Mieszkaniec dolnych poziomów', rola: /doln.*poziom|bezdom|uliczn/i },
  { id: 'cywil_port', nazwa: 'Pracownik portu', rola: /port(?:u|ow)|doker|dokowy|tragarz|ładowacz/i },
  { id: 'cywil_mieszczanin', nazwa: 'Mieszczanin', rola: /mieszczan|obywatel|urzędnik/i },
  { id: 'cywil_handlarz', nazwa: 'Handlarz targowy', rola: /handlarz|sprzedawc|kupiec|targow/i },
  { id: 'cywil_technik', nazwa: 'Technik cywilny', rola: /technik|mechanik|monter|serwisant/i },
  { id: 'cywil_podroznik', nazwa: 'Podróżnik', rola: /podróż|podroz|wędrow|wedrow|włóczęg/i },
];
export const BARWY_CYWILNE = ['piaskowy', 'stalowy', 'rdzawy'];
export const wariantyCywila = (c) => BARWY_CYWILNE.map((b, i) => ({ id: `${c.id}_${i + 1}`, nazwa: `${c.nazwa} · ${b}` }));
// Ten sam identyfikator mieszkańca zawsze daje ten sam strój i kolor.
export function strojCywila(ziarno, opis = '') {
  const tekst = String(ziarno ?? ''), pasuje = CYWILE.find((c) => c.rola.test(opis));
  if (opis && !pasuje && !/cywil|mieszkan|przechodz/i.test(opis)) return null;
  let h = 2166136261;
  for (const znak of tekst) h = Math.imul(h ^ znak.codePointAt(0), 16777619) >>> 0;
  const c = pasuje || CYWILE[h % CYWILE.length];
  return wariantyCywila(c)[Math.floor(h / 6) % 3].id;
}
