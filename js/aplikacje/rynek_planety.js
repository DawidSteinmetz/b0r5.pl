// Rynek planety dla zakładów (Economy 2.0, api/rynek.php): ceny na miejscu, ile rynek kupi na dobę, wydarzenia.
// Rozwijany fragment karty planety na mapie. Przed importem SQL 091 serwer odpowiada komunikatem, który tu pokazujemy.

import { h, wyczysc, czasGry } from '../rdzen/narzedzia.js';
import { api } from '../rdzen/api.js';
import { cenaJednostki, iloscTowaru } from '../rdzen/jednostki_towarow.js';

const liczba = (n, miejsca = 0) => Number(n || 0).toLocaleString('pl-PL', { maximumFractionDigits: miejsca });
const cena = (n, kod) => `${liczba(n, Math.abs(n) < 1000 ? 2 : 0)} ${cenaJednostki(kod)}`;

export const SKUTKI = {
  cena: 'ceny', popyt: 'zużycie', podaz: 'produkcja planety', chlonnosc: 'skup na miejscu', wydobycie: 'wydobycie', produkcja: 'produkcja zakładów',
  energia_moc: 'moc elektrowni', energia_paliwo: 'dowóz paliwa', koszty: 'koszty zakładów',
};
const SYTUACJE = { napieta: 'napięta', kryzys: 'kryzys', wojna: 'wojna', blokada: 'blokada' };

// Lista wydarzeń planety: „Strajk w zakładach (do 18|12|16 10:00): wydobycie −50%”. Bez wydarzeń: null.
export function listaWydarzen(wydarzenia, towary = {}) {
  if (!wydarzenia?.length) return null;
  return h('ul.lista', wydarzenia.map((w) => h('li.maly-tekst', h('b', w.nazwa), w.do_s ? ` (do ${czasGry(w.do_s)})` : '', ': ',
    w.skutki.map((s) => {
      const p = Math.round((s.mnoznik - 1) * 100);
      const czego = s.towar ? ` (${towary[s.towar] || s.towar})` : s.kategoria ? ` (${s.kategoria})` : '';
      return `${SKUTKI[s.co] || s.co}${czego} ${p > 0 ? '+' : '−'}${Math.abs(p)}%`;
    }).join(', '))));
}

export function rynekNaMiejscu(planeta) {
  const tresc = h('div');
  let wczytane = false;
  return h('details.maly-tekst', { style: 'margin-top:8px', ontoggle: async (e) => {
    if (!e.target.open || wczytane) return;
    wczytane = true;
    wyczysc(tresc).append(h('p.slaby', 'Pobieranie cen...'));
    try {
      const d = await api('rynek_planeta', undefined, { planeta });
      const nazwy = Object.fromEntries(d.towary.map((t) => [t.towar, t.nazwa]));
      wyczysc(tresc).append(
        h('p.slaby', `Bezpieczeństwo: ${d.bezpieczenstwo_opis}`, SYTUACJE[d.sytuacja] ? ` · sytuacja: ${SYTUACJE[d.sytuacja]}` : ''),
        d.rynek_otwarty ? null : h('div.komunikat.blad', 'Rynek na miejscu jest zamknięty. Zakłady nic tu nie sprzedadzą ani nie kupią.'),
        listaWydarzen(d.wydarzenia, nazwy),
        d.towary.length ? h('div', { style: 'overflow-x:auto;max-height:300px;overflow-y:auto' }, h('table.tabela',
          h('tr', h('th', 'Towar'), h('th', 'Zakład sprzeda'), h('th', 'Zakład kupi'), h('th', 'Skup na dobę')),
          d.towary.map((t) => h('tr', h('td', t.nazwa), h('td', cena(t.cena_sprzedazy, t.towar)), h('td', cena(t.cena_zakupu, t.towar)), h('td', iloscTowaru(t.chlonnosc_t_doba, t.towar)))))) : h('p.slaby', 'Brak notowań.'));
    } catch (err) { wczytane = false; wyczysc(tresc).append(h('p.slaby', err.message)); }
  } }, h('summary', 'Rynek na miejscu i wydarzenia'), tresc);
}
