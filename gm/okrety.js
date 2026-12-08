// Panel MG, zakładka „Statki” → Wojskowe: tworzenie okrętów na mapie z katalogu klas i własne klasy MG.
// Serwer: api/statki_mg.php.

import { h, wyczysc } from '../js/rdzen/narzedzia.js';
import { api } from '../js/rdzen/api.js';

const msg = (t, rodzaj = 'blad') => h('div.msg.' + rodzaj, t);
const pole = (etykieta, el) => h('label', etykieta, el);
const btn = (tekst, fn, klasa = '') => h('button.btn' + klasa, { type: 'button', onclick: fn }, tekst);
const liczba = (n) => Number(n).toLocaleString('pl-PL');
const poNazwie = (a, b) => a.nazwa.localeCompare(b.nazwa, 'pl', { numeric: true, sensitivity: 'base' });
const opcje = (lista, wybrana) => lista.map(([v, n]) => h('option', { value: v, selected: String(v) === String(wybrana ?? '') }, n));

const LICZBY = [['dlugosc_m', 'Długość (m)'], ['klasa_hipernapedu', 'Hipernapęd (klasa, mniej = szybciej)'], ['predkosc_podswietlna_kms', 'Prędkość podświetlna (km/s)'],
  ['przyspieszenie_g', 'Przyspieszenie (g)'], ['obrot_deg_na_min', 'Obrót (° na minutę)'], ['komputer_klasa', 'Komputer (1–5)'], ['podswietlna_pc_doba', 'Lot bez skoku (pc na dobę)'],
  ['mysliwce', 'Myśliwce w hangarze'], ['lambdy', 'Promy Lambda'], ['sentinele', 'Sentinele (desant)']];

export async function panelOkretow(kontener) {
  let d = await api('ttd_mg_okrety');
  let kat = 'eskorta';
  const info = h('div', { role: 'status' });
  const kategorie = h('div.rzad');
  const nowy = h('div.karta');
  const lista = h('div.karta.przewijana');
  const formularz = h('div.karta');
  const istniejace = h('div.karta.przewijana');
  kontener.append(
    h('datalist#mg-okrety-planety', d.planety.map((n) => h('option', { value: n }))),
    h('div.karta', h('h2', 'Okręty wojskowe'),
      h('p.slaby', 'Wybierz kategorię i klasę. Okręt od razu pojawia się na mapie w tym świecie, gotowy do lotu i skoku. Skład flot, dowódców i dostęp graczy zmienisz w zakładkach Floty i Mapa.'),
      kategorie),
    info, nowy, lista, formularz, istniejace);

  const powiedz = (t, rodzaj) => { wyczysc(info).append(msg(t, rodzaj)); info.scrollIntoView({ block: 'nearest' }); };
  const wyslij = async (akcja, body, ok, nowaKat = kat) => {
    try {
      d = await api(akcja, body);
      kat = nowaKat;
      rysuj();
      powiedz(ok, 'ok');
    } catch (e) { powiedz(e.message); }
  };
  const klasyKategorii = () => d.klasy.filter((k) => k.kat === kat).sort(poNazwie);

  function rysuj() {
    wyczysc(kategorie).append(...Object.entries(d.kategorie).map(([k, n]) => h('button.btn' + (k === kat ? '.glowny' : ''), { type: 'button', 'aria-pressed': String(k === kat), onclick: () => { kat = k; rysuj(); } },
      `${n} (${d.klasy.filter((x) => x.kat === k).length})`)));
    rysujNowy();
    rysujListe();
    rysujFormularz();
    rysujIstniejace();
  }

  function rysujNowy(wybrana = '') {
    const klasy = klasyKategorii();
    const klasa = h('select', opcje(klasy.map((k) => [k.kod, k.nazwa]), wybrana));
    const nazwa = h('input', { maxlength: 150, placeholder: 'np. Nieugięty' });
    const frakcja = h('select', opcje(d.frakcje.map((f) => [f, f])));
    const ile = h('input', { type: 'number', min: 1, max: 12, value: 1 });
    const flota = h('select', opcje([['', '— bez floty —'], ['nowa', '+ nowa flota'], ...[...d.floty].sort(poNazwie).map((f) => [f.id, `${f.nazwa} (${f.okretow})`])]));
    const nowaFlota = h('input', { maxlength: 160, placeholder: 'np. Eskadra Kuat' });
    const planeta = h('input', { list: 'mg-okrety-planety', placeholder: 'wpisz nazwę planety' });
    const x = h('input', { type: 'number', step: 'any' });
    const y = h('input', { type: 'number', step: 'any' });
    const poleNowej = pole('Nazwa nowej floty', nowaFlota);
    const miejsce = [pole('Przy planecie', planeta), pole('albo X galaktyczne', x), pole('Y galaktyczne', y)];
    const uwaga = h('p.slaby');
    const odswiez = () => {
      const k = klasy.find((a) => a.kod === klasa.value);
      const f = d.floty.find((a) => String(a.id) === flota.value);
      const zFlota = f && Number(f.okretow) > 0;
      poleNowej.style.display = flota.value === 'nowa' ? '' : 'none';
      for (const el of miejsce) el.style.display = zFlota ? 'none' : '';
      const maszyny = k && [k.mysliwce && `myśliwce: ${k.mysliwce}`, k.lambdy && `Lambdy: ${k.lambdy}`, k.sentinele && `Sentinele: ${k.sentinele}`].filter(Boolean).join(', ');
      uwaga.textContent = [zFlota ? 'Okręt stanie obok prowadzącego tej floty.' : '', maszyny ? (flota.value ? `W hangarze ${maszyny}.` : `Hangar (${maszyny}) działa tylko we flocie: wybierz albo utwórz flotę.`) : '',
        k?.profil ? 'Ma pulpity mostka i uzbrojenie do bitew.' : 'Bez pulpitów mostka.'].filter(Boolean).join(' ');
    };
    const ustawKlase = () => { frakcja.value = klasy.find((k) => k.kod === klasa.value)?.frakcja || 'neutralna'; odswiez(); };
    klasa.onchange = ustawKlase;
    flota.onchange = odswiez;
    ustawKlase();
    wyczysc(nowy).append(h('h2', `Nowy okręt: ${d.kategorie[kat].toLowerCase()}`),
      h('div.siatka', pole('Klasa', klasa), pole('Nazwa', nazwa), pole('Frakcja', frakcja), pole('Ile sztuk', ile), pole('Flota', flota), poleNowej, miejsce),
      uwaga,
      btn('Utwórz okręt', () => {
        if (flota.value === 'nowa' && !nowaFlota.value.trim()) return powiedz('Podaj nazwę nowej floty.');
        return wyslij('ttd_mg_okret_dodaj', { kod: klasa.value, nazwa: nazwa.value, frakcja: frakcja.value, ile: Number(ile.value), flota_id: Number(flota.value) || 0,
          nowa_flota: flota.value === 'nowa' ? nowaFlota.value : '', planeta: planeta.value, x: x.value, y: y.value }, `Utworzono: ${nazwa.value}${Number(ile.value) > 1 ? ` × ${ile.value}` : ''}.`);
      }, '.glowny'));
  }

  function rysujListe() {
    const pokaz = (el) => el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    wyczysc(lista).append(h('h2', `${d.kategorie[kat]}: klasy`), h('table',
      h('tr', ['Klasa', 'Długość', 'Hipernapęd', 'Prędkość', 'Myśliwce', 'W świecie', ''].map((t) => h('th', t))),
      klasyKategorii().map((k) => h('tr',
        h('td', h('b', k.nazwa), h('div.slaby', [k.mg ? 'klasa MG' : null, k.rodzaj, k.frakcja, k.profil ? 'mostek' : null, k.moze_ladowac ? 'ląduje' : null].filter(Boolean).join(' · '))),
        h('td', `${liczba(k.dlugosc_m)} m`), h('td', liczba(k.klasa_hipernapedu)), h('td', `${liczba(k.predkosc_podswietlna_kms)} km/s`), h('td', k.mysliwce || '—'), h('td', k.sztuk),
        h('td', h('div.rzad',
          btn('Utwórz okręt', () => { rysujNowy(k.kod); pokaz(nowy); }),
          btn('Nowa na wzór', () => { rysujFormularz({ ...k, kod: '', nazwa: '' }); pokaz(formularz); }),
          k.mg ? btn('Edytuj', () => { rysujFormularz(k); pokaz(formularz); }) : null,
          k.mg ? btn('Usuń', () => { if (confirm(`Usunąć klasę „${k.nazwa}”? Istniejące okręty zostaną.`)) wyslij('ttd_mg_okret_klasa_usun', { kod: k.kod }, `Usunięto klasę ${k.nazwa}.`); }, '.zly') : null))))));
  }

  function rysujFormularz(wzor = null) {
    const e = wzor || { ...klasyKategorii().find((k) => !k.mg), kod: '', nazwa: '', rodzaj: '' };
    const nazwa = h('input', { value: e.nazwa || '', maxlength: 80 });
    const kategoria = h('select', opcje(Object.entries(d.kategorie), e.kat || kat));
    const rodzaj = h('input', { value: e.rodzaj || '', maxlength: 60, placeholder: 'np. korweta, fregata, krążownik' });
    const frakcja = h('select', opcje(d.frakcje.map((f) => [f, f]), e.frakcja));
    const profil = h('select', opcje(Object.entries(d.profile), e.profil));
    const laduje = h('input', { type: 'checkbox', checked: !!e.moze_ladowac, style: 'width:auto' });
    const liczby = Object.fromEntries(LICZBY.map(([k]) => [k, h('input', { type: 'number', min: 0, step: 'any', value: e[k] ?? 0 })]));
    wyczysc(formularz).append(h('h2', e.kod ? `Edycja klasy: ${e.nazwa}` : 'Nowa klasa okrętu'),
      h('p.slaby', 'Zmiana klasy dotyczy tylko okrętów utworzonych później.'),
      h('div.siatka', pole('Nazwa klasy', nazwa), pole('Kategoria', kategoria), pole('Rodzaj', rodzaj), pole('Domyślna frakcja', frakcja), pole('Mostek i uzbrojenie', profil), LICZBY.map(([k, n]) => pole(n, liczby[k]))),
      h('label.gen-check', { style: 'margin-bottom:12px' }, laduje, 'Może lądować na planetach'),
      h('div.rzad', btn(e.kod ? 'Zapisz zmiany' : 'Utwórz klasę', () => wyslij('ttd_mg_okret_klasa', { kod: e.kod || '', nazwa: nazwa.value, kat: kategoria.value, rodzaj: rodzaj.value, frakcja: frakcja.value,
        profil: profil.value, moze_ladowac: laduje.checked, ...Object.fromEntries(Object.entries(liczby).map(([k, el]) => [k, el.value])) }, `Zapisano klasę ${nazwa.value}.`, kategoria.value), '.glowny'),
      btn(e.kod ? 'Anuluj' : 'Wyczyść', () => rysujFormularz())));
  }

  function rysujIstniejace() {
    wyczysc(istniejace).append(h('h2', `Okręty utworzone w panelu (${d.okrety.length})`), d.okrety.length ? h('table',
      h('tr', ['Okręt', 'Miejsce', 'Flota', ''].map((t) => h('th', t))),
      [...d.okrety].sort(poNazwie).map((o) => h('tr', h('td', h('b', o.nazwa), h('div.slaby', `${o.klasa} · ${o.frakcja || ''}`)), h('td', o.planeta || `${o.x} : ${o.y}`), h('td', o.flota || '—'),
        h('td', btn('Usuń z gry', () => { if (confirm(`Usunąć okręt „${o.nazwa}” z mapy i z floty?`)) wyslij('ttd_mg_okret_usun', { id: o.id }, `Usunięto okręt ${o.nazwa}.`); }, '.zly'))))) : h('p.slaby', 'Jeszcze żadnego.'));
  }

  rysuj();
}
