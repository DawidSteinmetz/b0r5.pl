// OPEN TTD: działka przeciw piratom w oknie statku (api/ttd_dzialka.php). Gracz ustawia docelową liczbę działek obu rodzajów;
// przycisk pokazuje dopłatę albo zwrot i prosi o potwierdzenie drugim kliknięciem.

import { h, wyczysc, dwaKroki } from '../rdzen/narzedzia.js';

const liczba = (n) => Number(n || 0).toLocaleString('pl-PL', { maximumFractionDigits: 0 });
const kr = (n) => `${liczba(Math.round(n))} kr`;

const wybrane = new Map(); // statek → niezatwierdzony wybór, żeby odświeżenie okna go nie skasowało

// d: pole „dzialka” statku z ttd_firmy; zmiany: czy wolno wydawać polecenia; zapisz({ zalogowe, automat }).
export function utworzDzialka({ klucz, d, zmiany, zapisz }) {
  const mniej = (m) => `${liczba((1 - m) * 100)}%`;
  const stan = () => [h('div', d.zalogowe + d.automat ? [d.zalogowe ? `z obsługą: ${d.zalogowe}` : null, d.automat ? `automatyczne: ${d.automat}` : null].filter(Boolean).join(' · ') : 'brak dokupionych'),
    d.zalogowe + d.automat ? h('div.slaby', `Napad mniej prawdopodobny o ${mniej(d.mnoznik)} · obsługa ${kr(d.kr_doba)} na dobę`) : null];
  if (!zmiany) return h('div.dzialka', stan());
  if (!d.miejsca && !(d.zalogowe + d.automat)) return h('div.dzialka', h('div.slaby', d.fabryczne ? 'Statek ma już pełne uzbrojenie fabryczne.' : 'Nie ma miejsca na działka.'));

  const cel = wybrane.get(klucz) || { zalogowe: d.zalogowe, automat: d.automat };
  const wiersze = h('div'), podsumowanie = h('div');
  const rysuj = () => {
    const razem = cel.zalogowe + cel.automat;
    wyczysc(wiersze).append(...d.oferta.map((o) => h('div.dzialka-wiersz',
      h('div', o.nazwa, h('div.slaby', `${kr(o.cena_kr)} · ${kr(o.kr_doba)} na dobę`)),
      h('button.przycisk.maly.drugi', { type: 'button', 'aria-label': `Mniej: ${o.nazwa}`, disabled: !cel[o.kod], onclick: () => { cel[o.kod]--; wybrane.set(klucz, cel); rysuj(); } }, '−'),
      h('b', String(cel[o.kod])),
      h('button.przycisk.maly.drugi', { type: 'button', 'aria-label': `Więcej: ${o.nazwa}`, disabled: razem >= d.miejsca, onclick: () => { cel[o.kod]++; wybrane.set(klucz, cel); rysuj(); } }, '+'))));
    let kwota = 0, mnoznik = 1, doba = 0;
    for (const o of d.oferta) {
      const r = cel[o.kod] - d[o.kod];
      kwota += r * o.cena_kr * (r < 0 ? d.zwrot : 1);
      mnoznik *= o.ryzyko ** cel[o.kod];
      doba += cel[o.kod] * o.kr_doba;
    }
    wyczysc(podsumowanie);
    if (cel.zalogowe === d.zalogowe && cel.automat === d.automat) return;
    podsumowanie.append(h('div.slaby', razem ? `Napad mniej prawdopodobny o ${mniej(Math.max(d.min, mnoznik))} · obsługa ${kr(doba)} na dobę` : 'Statek bez dokupionych działek'),
      h('button.przycisk.maly', { type: 'button', onclick: dwaKroki('Na pewno?', () => { wybrane.delete(klucz); zapisz({ ...cel }); }) },
        kwota > 0 ? `Zamontuj · ${kr(kwota)}` : kwota < 0 ? `Zdejmij · zwrot ${kr(-kwota)}` : 'Wymień'));
  };
  rysuj();
  return h('div.dzialka', stan(), h('div.slaby', `Zajęte miejsca: ${d.zalogowe + d.automat} z ${d.miejsca}`), wiersze, podsumowanie,
    h('div.slaby', 'Działka z obsługą pomagają też przebić się przez blokadę. Zmiana działa od następnego kursu.'));
}
