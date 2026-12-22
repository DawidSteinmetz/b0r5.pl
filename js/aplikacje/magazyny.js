// OPEN TTD: magazyny firm na planetach (api/ttd_magazyny.php). Jeden moduł dla karty planety (budowa, magazyn tutaj)
// i zakładki Magazyny w panelu firmy (wszystkie magazyny firmy).

import { h, wyczysc, czasGry, dwaKroki } from '../rdzen/narzedzia.js';
import { api } from '../rdzen/api.js';
import { cenaJednostki, iloscTowaru } from '../rdzen/jednostki_towarow.js';

const liczba = (n, miejsca = 0) => Number(n || 0).toLocaleString('pl-PL', { maximumFractionDigits: miejsca });
const kr = (n) => `${liczba(Math.round(n))} kr`;
const cena = (n, kod) => `${liczba(n, Math.abs(n) < 1000 ? 2 : 0)} ${cenaJednostki(kod)}`;
const wiersze = (...w) => h('dl.mapa-ttd-dane', w.filter(Boolean).map(([a, b]) => [h('dt', a), h('dd', b)]));

// firmy — firmy gracza (ttd_firmy_stan), planeta — magazyn i budowa na niej, firma — magazyny jednej firmy,
// poZmianie(firmy) — nowe salda i magazyny dla reszty mapy.
export function utworzMagazyny({ firmy, planeta = null, firma = null, poZmianie = () => {} }) {
  const el = h('div.magazyny');
  const info = h('div', { 'aria-live': 'polite' });
  const tresc = h('div', h('p.slaby.maly-tekst', 'Pobieranie danych...'));
  el.append(info, tresc);
  let dane = null;
  let kupuje = firma || [...firmy].sort((a, b) => b.srodki - a.srodki)[0]?.id;

  const pokazBlad = (e) => { wyczysc(info).append(h('div.komunikat.blad', e.message)); info.scrollIntoView({ block: 'nearest' }); };
  async function wykonaj(akcja, cialo, tekst) {
    wyczysc(info);
    try {
      dane = await api(akcja, planeta ? { planeta, ...cialo } : cialo);
      if (dane.firmy) { firmy = dane.firmy; poZmianie(dane.firmy); }
      rysuj();
      if (tekst) info.append(h('div.komunikat.ok', tekst));
    } catch (e) { pokazBlad(e); rysuj(); }
  }

  function towar(m, x) {
    const strata = x.za_calosc - x.koszt_kr;
    return h('div.mapa-ttd-blok',
      h('div.rzad', h('b.rozpycha', x.nazwa), h('b', iloscTowaru(x.ilosc_t, x.towar))),
      wiersze(
        ['Kupione średnio po', cena(x.koszt_t, x.towar)],
        ['Cena teraz', h('b' + (x.cena >= x.prog ? '.status-dostepny' : '.status-nieobecny'), cena(x.cena, x.towar))],
        m.auto ? ['Sprzeda od', cena(x.prog, x.towar)] : null,
        ['Całość teraz', kr(x.za_calosc)],
        [strata < 0 ? 'Strata' : 'Zysk', h('b' + (strata < 0 ? '.status-nieobecny' : '.status-dostepny'), kr(Math.abs(strata)))]),
      h('button.przycisk.maly.drugi', { type: 'button', onclick: dwaKroki(`Sprzedać za ok. ${kr(x.za_calosc)}?`, () => wykonaj('ttd_magazyn_sprzedaj', { id: m.id, towar: x.towar }, 'Towar sprzedany.')) }, 'Sprzedaj wszystko teraz'));
  }

  function budowa(m) {
    const f = firmy.find((x) => x.id === (m ? m.firma_id : kupuje));
    const { rozmiary, materialy } = m || dane; // ceny zależą od materiałów na planecie
    const ma = m ? rozmiary.find((r) => r.pojemnosc_t === m.pojemnosc_t)?.cena || 0 : 0;
    const oferta = rozmiary.filter((r) => !m || r.pojemnosc_t > m.pojemnosc_t);
    if (!oferta.length || !f) return null;
    return h('div.mapa-ttd-blok',
      h('b', m ? 'Rozbudowa' : 'Budowa magazynu'),
      !m && firmy.length > 1 ? h('label.mapa-ttd-pole', h('span.slaby', 'Buduje'), h('select', { onchange: (e) => { kupuje = e.target.value; rysuj(); } },
        firmy.map((x) => h('option', { value: x.id, selected: x.id === kupuje }, x.nazwa)))) : null,
      h('div.slaby.maly-tekst', `Do wydania: ${kr(f.srodki)}`),
      h('details.mapa-ttd-kursy', h('summary', 'Ceny materiałów tutaj'), wiersze(...materialy.map((x) => [x.nazwa,
        h('b' + (x.proc > 0 ? '.status-nieobecny' : x.proc < 0 ? '.status-dostepny' : ''), x.proc ? `${x.proc > 0 ? '+' : '−'}${Math.abs(x.proc)}%` : 'przeciętnie')])),
        h('div.slaby.maly-tekst', 'Z dowozem na budowę, względem przeciętnej w galaktyce.')),
      h('div.magazyny-rozmiary', oferta.map((r) => h('div',
        h('b', `${liczba(r.pojemnosc_t)} t`),
        h('span', kr(r.cena - ma)),
        h('span.slaby', `${kr(r.doba)} na dobę`),
        h('button.przycisk.maly', { type: 'button', disabled: r.cena - ma > f.srodki, onclick: dwaKroki(`Na pewno za ${kr(r.cena - ma)}?`, () => wykonaj('ttd_magazyn_buduj', { firma_id: f.id, planeta: m ? m.planeta : planeta, rozmiar: r.pojemnosc_t, cena_max: Math.ceil((r.cena - ma) * 1.03) }, m ? 'Magazyn powiększony.' : 'Magazyn gotowy.')) }, m ? 'Rozbuduj' : 'Zbuduj')))));
  }

  function karta(m) {
    const ustaw = (z) => wykonaj('ttd_magazyn_ustaw', { id: m.id, auto: m.auto ? 1 : 0, zysk: m.zysk, ...z });
    return h('div.mapa-ttd-blok',
      h('div.rzad', h('b.rozpycha', planeta ? m.firma : m.planeta), h('span', `${liczba(m.zajete_t)} / ${liczba(m.pojemnosc_t)} t`)),
      h('span.mapa-ttd-postep', h('i', { style: `width:${Math.min(100, m.zajete_t / m.pojemnosc_t * 100)}%` })),
      h('div.slaby.maly-tekst', `Utrzymanie: ${kr(m.doba)} na dobę`),
      h('label.mapa-ttd-ochrona', h('input', { type: 'checkbox', checked: m.auto, onchange: (e) => ustaw({ auto: e.target.checked ? 1 : 0 }) }), h('span', 'Wyprzedawaj, gdy cena wzrośnie')),
      m.auto ? h('label.mapa-ttd-pole', h('span.slaby', 'Sprzedawaj, gdy cena pokryje'), h('select', { onchange: (e) => ustaw({ zysk: Number(e.target.value) }) },
        dane.zyski.map((z) => h('option', { value: z, selected: z === m.zysk }, z ? `koszt zakupu i ${z}% zysku` : 'koszt zakupu')))) : null,
      m.towary.length ? m.towary.map((x) => towar(m, x)) : h('p.slaby.maly-tekst', 'Magazyn jest pusty.'),
      m.sprzedaz.length ? h('details.mapa-ttd-kursy', h('summary', 'Ostatnia sprzedaż'), h('table.tabela.mapa-ttd-historia', m.sprzedaz.map((s) => h('tr',
        h('td.slaby', czasGry(s.czas_s).slice(0, 8)), h('td', s.nazwa, h('div.slaby', iloscTowaru(s.ilosc_t, s.towar))),
        h('td.wartosc', kr(s.kwota), h('div' + (s.zysk < 0 ? '.status-nieobecny' : '.status-dostepny'), `${s.zysk < 0 ? '−' : '+'}${kr(Math.abs(s.zysk))}`)))))) : null,
      budowa(m),
      m.towary.length ? null : h('button.przycisk.maly.zly', { type: 'button', onclick: dwaKroki(`Rozebrać? Zwrot ${kr(m.zwrot)}.`, () => wykonaj('ttd_magazyn_rozbierz', { id: m.id }, 'Magazyn rozebrany.')) }, 'Rozbierz magazyn'));
  }

  function rysuj() {
    if (!dane) return;
    wyczysc(tresc);
    if (!dane.gotowe) { tresc.append(h('p.slaby.maly-tekst', 'Magazyny czekają na aktualizację bazy (SQL 110).')); return; }
    const lista = dane.magazyny.filter((m) => (!planeta || m.planeta === planeta) && (!firma || m.firma_id === firma));
    tresc.append(...lista.map(karta));
    if (planeta) {
      const bez = firmy.filter((f) => !lista.some((m) => m.firma_id === f.id));
      if (!firmy.length) tresc.append(h('p.maly-tekst', 'Magazyn buduje firma. Najpierw załóż firmę przewozową.'));
      else if (bez.length) {
        if (!bez.some((f) => f.id === kupuje)) kupuje = bez[0].id;
        const wszystkie = firmy;
        firmy = bez;
        const b = budowa(null);
        firmy = wszystkie;
        if (b) tresc.append(b);
      }
      tresc.append(h('p.slaby.maly-tekst', 'Statek składa tu towar zamiast sprzedawać go ze stratą, gdy włączysz to w oknie statku.'));
    } else if (!lista.length) tresc.append(h('p.slaby.maly-tekst', 'Firma nie ma magazynów. Wybierz planetę na mapie i kliknij „Zbuduj magazyn”.'));
  }

  api('ttd_magazyny', undefined, planeta ? { planeta } : {}).then((d) => { dane = d; rysuj(); }).catch((e) => { wyczysc(tresc); pokazBlad(e); });
  return el;
}
