// Zakładka „Zakłady” każdej firmy: kopalnie, huty i elektrownie firmy oraz kupno (js/aplikacje/zaklady.js).
// Pod spodem dawna lista opisowa z Katalogu, jeśli firma ją ma.
import { utworzZaklady } from '../zaklady.js';

export function kartaZakladow(p, tytul = 'Zakłady z rejestru', opis = '') {
  const { h, dane, nazwaPlanety, towary } = p;
  const lista = dane.zaklady || [];
  const nazwaTowaru = (id) => towary[id]?.nazwa || '—';
  const status = { czynny: 'czynny', wstrzymany: 'wstrzymany', zamkniety: 'zamknięty' };
  return h('div', p.f.moze ? utworzZaklady({ firma: p.f.firma.id }) : null,
    p.f.moze && !lista.length ? null : h('div.panel', h('h2', tytul), h('p.slaby', opis),
      lista.length
        ? h('div.karty', lista.map((z) => h('div.panel',
          h('div.rzad', h('div.rozpycha', h('b', z.nazwa),
            h('div.slaby.maly-tekst', [z.typ, z.planeta ? nazwaPlanety(z.planeta) : '', z.towar ? nazwaTowaru(z.towar) : ''].filter(Boolean).join(' · '))),
            h('span.maly-tekst', status[z.stan] || 'czynny')),
          z.wydajnosc ? h('div.slaby.maly-tekst', `Wydajność: ${Number(z.wydajnosc).toLocaleString('pl-PL')} jednostek na cykl`) : null,
          z.opis ? h('p.slaby', z.opis) : null)))
        : h('div.pusto', 'Firma nie ma jeszcze zakładów.')));
}
