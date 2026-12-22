// Przepisy Imperium: cła, dotacje, licencje i blokady planet (api/gosp_polityka.php). Opis przepisu, sekcja karty planety,
// zakładka „Licencje” w panelu firmy. Przepisy ustala MG (gm/gospodarka_polityka.js).

import { h, wyczysc, czasGry, dwaKroki } from '../rdzen/narzedzia.js';
import { api } from '../rdzen/api.js';

export const REGIONY = ['Głębokie Jądro', 'Światy Jądra', 'Kolonie', 'Wewnętrzne Rubieże', 'Obszar Ekspansji',
  'Środkowe Rubieże', 'Zewnętrzne Rubieże', 'Przestrzeń Huttów', 'Nieznane Regiony', 'Dzika Przestrzeń'];
// Kategorie towarów (gosp_towary.kategoria).
export const NAZWY_KATEGORII = { surowiec: 'surowce', paliwo: 'paliwa', przemysl: 'przemysł', zywnosc: 'żywność', rolnictwo: 'rolnictwo',
  medycyna: 'medycyna', technika: 'technika', bron: 'broń', luksus: 'luksus', przyprawy: 'przyprawy',
  chemia: 'chemia', budownictwo: 'budownictwo', pojazdy: 'pojazdy', tekstylia: 'tekstylia', kultura: 'kultura' };
export const RODZAJE = { clo: 'Cło', dotacja: 'Dotacja', licencja: 'Licencja', blokada: 'Blokada' };
const liczba = (n, m = 0) => Number(n || 0).toLocaleString('pl-PL', { maximumFractionDigits: m });
const kr = (n) => `${liczba(Math.round(n))} kr`;

export const obszarPrzepisu = (p) => p.planeta || (p.region != null ? REGIONY[p.region] : 'cała galaktyka');
// Każda informacja w osobnej linii.
export function liniePrzepisu(p) {
  const co = p.towar_nazwa || (p.kategoria ? NAZWY_KATEGORII[p.kategoria] || p.kategoria : 'każdy towar');
  return [
    p.rodzaj === 'blokada' ? 'Statki nie mogą tu ładować ani rozładowywać' : `Towar: ${co}`,
    p.rodzaj === 'clo' ? `${p.kierunek === 'przywoz' ? 'Przywóz' : 'Wywóz'}: ${liczba(p.stawka, 2)}% wartości` : null,
    p.rodzaj === 'dotacja' ? `Dopłata: ${liczba(p.stawka, 2)} kr za tonę` : null,
    p.rodzaj === 'dotacja' ? `Zostało: ${kr(p.zostalo_kr)}` : null,
    p.rodzaj === 'dotacja' && p.limit_kr ? `Limit na gracza: ${kr(p.limit_kr)}` : null,
    p.rodzaj === 'licencja' ? `Opłata: ${p.stawka ? kr(p.stawka) : 'bez opłaty'}` : null,
    p.rodzaj === 'licencja' ? `Ważność: ${p.waznosc_dni ? `${liczba(p.waznosc_dni)} dni` : 'bezterminowo'}` : null,
    p.rodzaj === 'licencja' && p.zgoda ? 'Wniosek rozpatruje Imperium' : null,
    p.do_s ? `Do: ${czasGry(p.do_s)}` : null,
  ].filter(Boolean);
}

let pamiec = null;
export function wczytajPolityke(odNowa = false) {
  if (odNowa || !pamiec || Date.now() - pamiec.czas > 60000) {
    const dane = api('polityka');
    pamiec = { czas: Date.now(), dane };
    dane.catch(() => { pamiec = null; });
  }
  return pamiec.dane;
}

// Przepisy, które dotyczą planety; pusty element, gdy nie ma żadnego. region — nazwa regionu planety.
export function przepisyPlanety(nazwa, region) {
  const el = h('div');
  wczytajPolityke().then((d) => {
    const tu = d.przepisy.filter((p) => (p.planeta ? p.planeta === nazwa : p.region == null || REGIONY[p.region] === region))
      .sort((a, b) => (b.rodzaj === 'blokada') - (a.rodzaj === 'blokada'));
    if (!tu.length) return;
    el.append(h('div.slaby.maly-tekst', { style: 'margin-top:8px' }, 'Przepisy Imperium'), ...tu.map((p) => h(p.rodzaj === 'blokada' ? 'div.mapa-ttd-alert' : 'div.mapa-ttd-uwaga.maly-tekst',
      h('b', `${RODZAJE[p.rodzaj]}: ${p.nazwa}`), liniePrzepisu(p).map((l) => h('div', l)), p.opis ? h('div.slaby', p.opis) : null)));
  }).catch(() => {});
  return el;
}

const STANY = { wniosek: 'czeka na decyzję', aktywna: 'przyznana', odrzucona: 'odrzucona', cofnieta: 'cofnięta', wygasla: 'wygasła' };
// Zakładka „Licencje” panelu firmy. poZmianie(firmy) — po zakupie (nowe salda).
export function utworzLicencje({ firma, poZmianie = () => {} }) {
  const el = h('div', h('p.slaby', 'Pobieranie danych...'));
  const info = h('div', { 'aria-live': 'polite' });
  const rysuj = (d) => {
    const spis = d.przepisy.filter((p) => p.rodzaj === 'licencja');
    wyczysc(el).append(info, ...(spis.length ? spis.map((p) => {
      const moje = d.licencje.filter((l) => l.przepis_id === p.id && l.firma_id === firma);
      const l = moje.find((x) => x.status === 'aktywna' || x.status === 'wniosek') || moje.at(-1);
      const ma = l && (l.status === 'aktywna' || l.status === 'wniosek');
      const tekst = p.zgoda ? 'Złóż wniosek' : p.stawka ? 'Kup licencję' : 'Odbierz licencję';
      return h('div.mapa-ttd-uwaga.maly-tekst', h('b', p.nazwa), h('div', `Obszar: ${obszarPrzepisu(p)}`), liniePrzepisu(p).map((x) => h('div', x)),
        p.opis ? h('div.slaby', p.opis) : null,
        l ? h('div', 'Stan: ', h('b', STANY[l.status]), l.status === 'aktywna' && l.do_s ? ` do ${czasGry(l.do_s)}` : '') : null,
        l?.powod && !ma ? h('div', `Powód: ${l.powod}`) : null,
        ma ? null : h('button.przycisk.maly', { type: 'button', onclick: dwaKroki(p.stawka ? `Na pewno za ${kr(p.stawka)}?` : 'Na pewno?', async () => {
          wyczysc(info);
          try {
            const r = await api('licencja_wniosek', { firma_id: firma, przepis_id: p.id });
            pamiec = null;
            rysuj(r);
            poZmianie(r.firmy);
          } catch (e) { info.append(h('div.komunikat.blad', e.message)); }
        }) }, tekst));
    }) : [h('p.slaby', 'Teraz żaden towar nie wymaga licencji.')]));
  };
  wczytajPolityke(true).then(rysuj).catch((e) => wyczysc(el).append(h('p.slaby', e.message)));
  return el;
}
