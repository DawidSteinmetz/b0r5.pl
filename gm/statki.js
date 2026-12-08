// Zakładka „Statki” panelu MG: katalog statków transportu według kategorii (lekkie, średnie, ciężkie), nowe modele
// i gotowe sztuki na placu stoczni albo we flocie firmy gracza. Serwer: obsluz_ttd_mg (api/ttd_swiat.php).

import { h, wyczysc } from '../js/rdzen/narzedzia.js';
import { api } from '../js/rdzen/api.js';
import { panelOkretow } from './okrety.js';

const TYPY = { lekki: 'Lekkie', sredni: 'Średnie', ciezki: 'Ciężkie' };
const LADUNKI = { surowiec: 'surowce', paliwo: 'paliwa', przemysl: 'przemysł', zywnosc: 'żywność', bron: 'broń' };
// Wartości startowe nowego modelu: typowy statek kategorii.
const WZORCE = {
  lekki: { ladownosc_t: 100, cena_kr: 100000, utrzymanie_kr_doba: 300, ladowanie_t_h: 400, hipernaped: 2 },
  sredni: { ladownosc_t: 6000, cena_kr: 3000000, utrzymanie_kr_doba: 3500, ladowanie_t_h: 6000, hipernaped: 2 },
  ciezki: { ladownosc_t: 75000, cena_kr: 30000000, utrzymanie_kr_doba: 22500, ladowanie_t_h: 25000, hipernaped: 2 },
};
const LICZBY = [['ladownosc_t', 'Ładowność (t)', 1], ['cena_kr', 'Cena katalogowa (kr)', 1000], ['utrzymanie_kr_doba', 'Utrzymanie (kr na dobę)', 25], ['ladowanie_t_h', 'Przeładunek (t/h)', 10],
  ['hipernaped', 'Hipernapęd (klasa, mniej = szybciej)', 0.05], ['od_roku', 'W sprzedaży od roku', 1], ['uzbrojenie', 'Uzbrojenie (0–5)', 1], ['skrytki_t', 'Skrytki (t)', 1]];

const msg = (t, rodzaj = 'blad') => h('div.msg.' + rodzaj, t);
const pole = (etykieta, el) => h('label', etykieta, el);
const btn = (tekst, fn, klasa = '') => h('button.btn' + klasa, { type: 'button', onclick: fn }, tekst);
const liczba = (n) => Number(n).toLocaleString('pl-PL');
const ladunek = (k) => LADUNKI[k] || k;

// Przełącznik na górze zakładki: statki transportowe (stocznie) albo wojskowe (mapa, gm/okrety.js).
let dzial = 'transport';
export async function panelStatkow(kontener) {
  const DZIALY = { transport: ['Transportowe', panelTransportu], wojsko: ['Wojskowe', panelOkretow] };
  const otworz = async () => {
    wyczysc(kontener).append(h('div.rzad', { style: 'margin-bottom:16px' }, Object.entries(DZIALY).map(([k, [n]]) => h('button.btn' + (k === dzial ? '.glowny' : ''), { type: 'button', 'aria-pressed': String(k === dzial),
      onclick: () => { dzial = k; otworz(); } }, n))));
    // Własny pojemnik: szybkie przełączenie nie miesza dwóch paneli.
    const tresc = h('div');
    kontener.append(tresc);
    try { await DZIALY[dzial][1](tresc); } catch (e) { tresc.append(msg(e.message)); }
  };
  await otworz();
}

async function panelTransportu(kontener) {
  let d = await api('ttd_mg_statki');
  let typ = 'lekki';
  const info = h('div', { role: 'status' });
  const kategorie = h('div.rzad');
  const lista = h('div.karta.przewijana');
  const formularz = h('div.karta');
  const gotowy = h('div.karta');
  kontener.append(
    h('div.karta', h('h2', 'Statki transportowe'),
      h('p.slaby', 'Wybierz kategorię, żeby zobaczyć jej modele i utworzyć nowy. Nowy model od razu trafia do oferty wybranych stoczni w tym świecie: gracze mogą go zamówić, a spółki NPC kupują go tak jak inne.'),
      kategorie),
    info, lista, formularz, gotowy);

  const powiedz = (t, rodzaj) => { wyczysc(info).append(msg(t, rodzaj)); info.scrollIntoView({ block: 'nearest' }); };
  const wyslij = async (akcja, body, ok, nowyTyp = typ) => {
    try {
      d = await api(akcja, body);
      typ = nowyTyp;
      rysuj();
      powiedz(ok, 'ok');
    } catch (e) { powiedz(e.message); }
  };

  function rysuj(wzor = {}) {
    rysujListe();
    rysujFormularz(wzor);
    rysujGotowy();
  }

  function rysujListe() {
    wyczysc(kategorie).append(...Object.entries(TYPY).map(([k, n]) => h('button.btn' + (k === typ ? '.glowny' : ''), { type: 'button', 'aria-pressed': String(k === typ), onclick: () => { typ = k; rysuj(); } },
      `${n} (${d.klasy.filter((x) => x.typ === k).length})`)));
    const modele = d.klasy.filter((k) => k.typ === typ).sort((a, b) => b.mg - a.mg || a.cena_kr - b.cena_kr);
    const otworz = (k) => { rysujFormularz(k); formularz.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    wyczysc(lista).append(h('h2', `${TYPY[typ]}: modele`), h('table',
      h('tr', ['Model', 'Ładowność', 'Cena', 'Hipernapęd', 'Stocznie', 'W świecie', ''].map((t) => h('th', t))),
      modele.map((k) => h('tr',
        h('td', h('b', k.nazwa), h('div.slaby', [k.mg ? 'model MG' : null, k.wycofany ? 'wycofany' : null, k.od_roku > d.rok ? `od roku ${k.od_roku}` : null, k.kategorie ? k.kategorie.map(ladunek).join(', ') : 'każdy ładunek'].filter(Boolean).join(' · '))),
        h('td', `${liczba(k.ladownosc_t)} t`), h('td', `${liczba(k.cena_kr)} kr`), h('td', liczba(k.hipernaped)), h('td', Object.keys(k.stocznie).join(', ')), h('td', k.sztuk),
        h('td', h('div.rzad',
          btn('Nowy na wzór', () => otworz({ ...k, kod: '', nazwa: '' })),
          k.mg ? btn('Edytuj', () => otworz(k)) : null,
          k.mg ? btn(k.wycofany ? 'Przywróć' : 'Wycofaj', () => wyslij('ttd_mg_klasa_wycofaj', { kod: k.kod, wycofany: !k.wycofany }, k.wycofany ? `${k.nazwa}: znowu w sprzedaży.` : `${k.nazwa}: wycofany ze sprzedaży. Istniejące statki pływają dalej.`)) : null,
          k.mg && k.wycofany && !k.sztuk ? btn('Usuń', () => { if (confirm(`Usunąć model „${k.nazwa}”?`)) wyslij('ttd_mg_klasa_usun', { kod: k.kod }, `Usunięto model ${k.nazwa}.`); }, '.zly') : null))))));
  }

  function rysujFormularz(wzor = {}) {
    const e = { od_roku: 0, uzbrojenie: 0, skrytki_t: 0, ...WZORCE[typ], ...wzor };
    const nazwa = h('input', { value: e.nazwa || '', maxlength: 80 });
    const kategoria = h('select', Object.entries(TYPY).map(([k, n]) => h('option', { value: k, selected: k === (e.typ || typ) }, n)));
    const liczby = Object.fromEntries(LICZBY.map(([k, , krok]) => [k, h('input', { type: 'number', min: 0, step: krok < 1 ? 'any' : 1, value: e[k] ?? 0 })]));
    const opis = h('input', { value: e.opis || '', maxlength: 300 });
    const ladunki = d.ladunki.map((k) => h('input', { type: 'checkbox', value: k, checked: !!e.kategorie?.includes(k), style: 'width:auto' }));
    const stocznie = d.stocznie.map((s) => ({ s, wl: h('input', { type: 'checkbox', checked: e.stocznie?.[s] !== undefined, style: 'width:auto' }),
      m: h('input', { type: 'number', min: 0.5, max: 3, step: 'any', value: e.stocznie?.[s] ?? 1, 'aria-label': `Mnożnik ceny: ${s}`, style: 'width:80px' }) }));
    const zapisz = async () => {
      await wyslij('ttd_mg_klasa_zapisz', { kod: e.kod || '', nazwa: nazwa.value, typ: kategoria.value, opis: opis.value,
        ...Object.fromEntries(Object.entries(liczby).map(([k, el]) => [k, el.value])),
        kategorie: ladunki.filter((x) => x.checked).map((x) => x.value),
        stocznie: Object.fromEntries(stocznie.filter((x) => x.wl.checked).map((x) => [x.s, x.m.value])) }, `Zapisano: ${nazwa.value}.`, kategoria.value);
    };
    wyczysc(formularz).append(h('h2', e.kod ? `Edycja: ${e.nazwa}` : 'Nowy model statku'),
      h('div.siatka', pole('Nazwa', nazwa), pole('Kategoria', kategoria), LICZBY.map(([k, n]) => pole(n, liczby[k]))),
      pole('Opis w stoczni', opis),
      h('h3', 'Stocznie i mnożnik ceny'),
      h('div.siatka', stocznie.map((x) => h('div.rzad', h('label.gen-check', x.wl, x.s), x.m))),
      h('h3', 'Dozwolony ładunek'),
      h('p.slaby', 'Nic nie zaznaczone = każdy ładunek.'),
      h('div.siatka', ladunki.map((x) => h('label.gen-check', x, ladunek(x.value)))),
      h('div.rzad', btn(e.kod ? 'Zapisz zmiany' : 'Utwórz statek', zapisz, '.glowny'), btn(e.kod ? 'Anuluj' : 'Wyczyść', () => rysujFormularz())));
  }

  function rysujGotowy() {
    const modele = d.klasy.filter((k) => k.typ === typ);
    const model = h('select', modele.map((k) => h('option', { value: k.kod }, k.nazwa)));
    const gdzie = h('select');
    const stocznieModelu = () => wyczysc(gdzie).append(...Object.keys(modele.find((k) => k.kod === model.value)?.stocznie || {}).map((s) => h('option', { value: s }, s)));
    model.onchange = stocznieModelu;
    stocznieModelu();
    const dla = h('select', h('option', { value: '' }, 'na sprzedaż (plac stoczni)'), d.firmy.map((f) => h('option', { value: f.id }, `firma: ${f.nazwa}`)));
    const nazwa = h('input', { maxlength: 80, placeholder: 'domyślnie nazwa modelu' });
    const poleNazwy = pole('Nazwa statku', nazwa);
    poleNazwy.style.display = 'none'; // nazwę ma tylko statek firmy
    dla.onchange = () => { poleNazwy.style.display = dla.value ? '' : 'none'; };
    const ile = h('input', { type: 'number', min: 1, max: 10, value: 1 });
    wyczysc(gotowy).append(h('h2', `Dodaj gotowy statek: ${TYPY[typ].toLowerCase()}`),
      h('p.slaby', 'Statek pojawia się od razu, bez budowy i bez zapłaty: na placu stoczni do kupienia albo we flocie wybranej firmy przewozowej.'),
      d.rynek ? null : h('p.slaby', 'W tym świecie rynek statków jeszcze nie działa. Uruchomi go pierwsze otwarcie mapy transportu.'),
      h('div.siatka', pole('Model', model), pole('Stocznia', gdzie), pole('Dla kogo', dla), poleNazwy, pole('Ile sztuk', ile)),
      btn('Dodaj statek', () => wyslij('ttd_mg_statek_dodaj', { kod: model.value, stocznia: gdzie.value, firma_id: dla.value, nazwa: nazwa.value, ile: Number(ile.value) },
        `Dodano: ${model.selectedOptions[0]?.textContent} × ${ile.value}, ${gdzie.value}.`), '.glowny'));
  }

  rysuj();
}
