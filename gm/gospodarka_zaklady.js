// Gospodarka → Zakłady (Economy 2.0 E5, api/zaklady.php): zakłady graczy, długi firm, energia planet.

import { h, wyczysc, czasGry } from '../js/rdzen/narzedzia.js';
import { api } from '../js/rdzen/api.js';

const msg = (t, rodzaj = 'blad') => h('div.msg.' + rodzaj, t);
const btn = (tekst, fn, klasa = '') => h('button.btn' + klasa, { type: 'button', onclick: fn }, tekst);
const pole = (etykieta, el) => h('label', etykieta, el);
const kr = (n) => `${Math.round(Number(n || 0)).toLocaleString('pl-PL')} kr`;
const ile = (n, m = 1) => Number(n || 0).toLocaleString('pl-PL', { maximumFractionDigits: m });
const STATUSY = { budowa: 'w budowie', czynny: 'czynny', wyczerpany: 'wyczerpany', porzucony: 'porzucony' };

export async function zakladyMg(el, odswiez) {
  const d = await api('mg_zaklady');
  const info = h('div', { 'aria-live': 'polite' });
  const wyslij = async (akcja, dane) => {
    try { await api(akcja, dane); await odswiez(); } catch (e) { wyczysc(info).append(msg(e.message)); info.scrollIntoView({ block: 'nearest' }); }
  };
  const powod = () => h('input', { placeholder: 'Powód (3–500 znaków)', maxlength: 500 });
  const wiersz = (...k) => h('tr', k.map((x) => h('td', x)));
  const tabela = (naglowki, wiersze) => h('div.przewijana', h('table', h('tr', naglowki.map((t) => h('th', t))), wiersze));

  const edycja = h('div');
  const zmien = (z) => {
    const p = { nazwa: h('input', { value: z.nazwa, maxlength: 120 }), moc_limit: h('input', { type: 'number', min: 0, max: 100, value: z.moc_limit }),
      poziom: h('input', { type: 'number', min: 1, max: 5, value: z.poziom }), jakosc: h('input', { type: 'number', min: 0.1, max: 5, step: 0.01, value: z.jakosc }),
      zasob_t: z.zasob0_t === null ? null : h('input', { type: 'number', min: 0, value: Math.round(z.zasob_t) }),
      firma: h('select', d.wszystkie_firmy.map((f) => h('option', { value: f.id, selected: f.id === z.firma }, f.nazwa))), powod: powod() };
    wyczysc(edycja).append(h('div.karta', h('h3', `${z.nazwa} (${z.planeta})`),
      h('div.siatka', pole('Nazwa', p.nazwa), pole('Limit mocy (%)', p.moc_limit), pole('Poziom (1–5)', p.poziom), pole('Jakość', p.jakosc),
        p.zasob_t ? pole(`Złoże (t, było ${ile(z.zasob0_t, 0)})`, p.zasob_t) : null, pole('Właściciel', p.firma), pole('Powód', p.powod)),
      h('div.rzad', btn('Zapisz', () => wyslij('mg_zaklad_zapisz', { id: z.id, ...Object.fromEntries(Object.entries(p).filter(([, e]) => e).map(([k, e]) => [k, e.value])) }), '.glowny'), btn('Anuluj', () => wyczysc(edycja)))));
    edycja.scrollIntoView({ block: 'nearest' });
  };

  const technologie = () => {
    const t = { firma: h('select', d.wszystkie_firmy.map((f) => h('option', { value: f.id }, f.nazwa))), kod: h('select', d.technologie.map((x) => h('option', { value: x.kod }, x.nazwa))), powod: powod() };
    const zmien = (nadaj) => wyslij('mg_technologia', { firma: t.firma.value, kod: t.kod.value, nadaj, powod: t.powod.value });
    const firma = Object.fromEntries(d.wszystkie_firmy.map((f) => [f.id, f.nazwa])), nazwa = Object.fromEntries(d.technologie.map((x) => [x.kod, x.nazwa]));
    return h('div.karta', h('ul', d.technologie.map((x) => h('li', h('b', x.nazwa), `: ${x.opis}`))),
      d.nadane.length ? h('p', `Nadane: ${d.nadane.map((x) => `${firma[x.firma_id] || x.firma_id} (${nazwa[x.technologia] || x.technologia})`).join(', ')}.`) : h('p.slaby', 'Żadna firma nie ma jeszcze technologii.'),
      h('div.siatka', pole('Firma', t.firma), pole('Technologia', t.kod), pole('Powód', t.powod)), h('div.rzad', btn('Nadaj', () => zmien(true), '.glowny'), btn('Odbierz', () => zmien(false))));
  };
  const en = { planeta: h('input', { placeholder: 'Nazwa planety' }), zapas_dob: h('input', { type: 'number', min: 0, max: 60, value: 30 }), moc_mnoznik: h('input', { type: 'number', min: 0, max: 5, step: 0.05, value: 1 }), powod: powod() };

  wyczysc(el).append(h('h2', 'Zakłady graczy'), info, edycja,
    d.zaklady.length ? tabela(['Zakład', 'Planeta', 'Firma', 'Stan', 'Poziom', 'Złoże', 'Produkcja na dobę', 'Zysk na dobę', 'Odkup', ''],
      d.zaklady.map((z) => wiersz(h('span', z.nazwa, h('div.slaby', z.towar_nazwa)), z.planeta, z.firma_nazwa, `${STATUSY[z.status] || z.status}${z.stan_opis ? `: ${z.stan_opis}` : ''}`, String(z.poziom),
        z.zloze === null ? '—' : `${ile(z.zloze * 100)}%`, z.srednio ? `${ile(z.srednio.produkcja)} ${z.towar === 'energia' ? 'MWh' : 't'}` : '—', z.srednio ? kr(z.srednio.zysk) : '—', kr(z.odkup), btn('Zmień', () => zmien(z))))) : h('p.slaby', 'Nikt nie kupił jeszcze zakładu.'),
    h('h2', 'Finanse właścicieli'), d.firmy.length ? tabela(['Firma', 'Saldo', 'Kredyt', 'Zaległości', 'Zajęcie odroczone do', ''],
      d.firmy.map((f) => {
        const dni = h('input', { type: 'number', min: 1, value: 30, style: 'width:80px', 'aria-label': 'Dni odroczenia' });
        const limit = h('input', { type: 'number', min: 0, value: f.limit ?? 0, style: 'width:130px', 'aria-label': 'Limit kredytu' });
        const p = powod();
        return wiersz(f.nazwa, kr(f.saldo), `${kr(f.kredyt)} z ${kr(f.limit)}`, f.zalegle ? kr(f.zalegle) : '—', f.odroczono_do_s > 0 ? czasGry(f.odroczono_do_s) : '—',
          h('details', h('summary', 'Zmień'), p, h('div.rzad', dni, btn('Odrocz zajęcie o tyle dni', () => wyslij('mg_windykacja_odrocz', { firma: f.id, dni: dni.value, powod: p.value }))),
            h('div.rzad', limit, btn('Ustaw limit kredytu', () => wyslij('mg_kredyt_limit', { firma: f.id, limit: limit.value, powod: p.value }))),
            f.zalegle ? btn('Umorz zaległości', () => { if (confirm(`Umorzyć ${kr(f.zalegle)} zaległości firmy ${f.nazwa}?`)) wyslij('mg_zaleglosc_umorz', { firma: f.id, powod: p.value }); }) : null));
      })) : h('p.slaby', 'Brak firm z zakładami.'),
    h('p.slaby', 'Limit kredytu bank i tak przelicza z majątku i przychodów firmy; ręczna zmiana działa do następnego przeliczenia.'),
    d.technologie.length ? h('div', h('h2', 'Technologie firm'), technologie()) : '',
    h('h2', 'Energia planet'), h('p.slaby', 'Przy niedoborze prąd dostają kolejno: Imperium, szpitale, przemysł, cywile. Zapas to dni pracy elektrowni planety.'),
    d.energia.length ? tabela(['Planeta', 'Zapas paliwa', 'Moc elektrowni', 'Przemysł dostaje'], d.energia.map((e) => wiersz(e.planeta, `${ile(e.zapas_dob)} dni`, `× ${ile(e.moc_mnoznik, 2)}`, `${ile(e.zasilanie * 100, 0)}%`))) : '',
    h('div.karta', h('div.siatka', pole('Planeta', en.planeta), pole('Zapas paliwa (dni, 0–60)', en.zapas_dob), pole('Moc elektrowni (× zwykła)', en.moc_mnoznik), pole('Powód', en.powod)),
      btn('Ustaw energię', () => wyslij('mg_zaklad_energia', Object.fromEntries(Object.entries(en).map(([k, e]) => [k, e.value]))), '.glowny')));
}
