// Gospodarka → Polityka (api/gosp_polityka.php): cła, dotacje, licencje i blokady planet.
// Przepis działa od razu po ogłoszeniu; firmy, których trasy obejmuje, dostają wiadomość.

import { h, wyczysc, czasGry } from '../js/rdzen/narzedzia.js';
import { api } from '../js/rdzen/api.js';
import { NAZWY_KATEGORII, REGIONY, RODZAJE, obszarPrzepisu, liniePrzepisu } from '../js/aplikacje/polityka.js';

const msg = (t, rodzaj = 'blad') => h('div.msg.' + rodzaj, t);
const btn = (tekst, fn, klasa = '') => h('button.btn' + klasa, { type: 'button', onclick: fn }, tekst);
const pole = (etykieta, el) => h('label', { style: 'align-content:end' }, etykieta, el);
const wybor = (lista, zmiana) => h('select', { onchange: zmiana }, lista.map(([k, n]) => h('option', { value: k }, n)));
const kr = (n) => `${Math.round(Number(n)).toLocaleString('pl-PL')} kr`;
const STANY = { wniosek: 'czeka na decyzję', aktywna: 'przyznana', odrzucona: 'odrzucona', cofnieta: 'cofnięta' };
const OPISY = {
  clo: 'Procent wartości ładunku. Nie dotyczy frachtu ani dostaw do kontraktów Imperialnych.',
  dotacja: 'Dopłata za towar przywieziony spoza obszaru. Towar wywieziony i przywieziony z powrotem nie zarabia drugi raz.',
  licencja: 'Bez licencji nie da się uruchomić trasy z tym towarem. Trasa, która już działa, płaci karę za każdy kurs: 10% opłaty, co najmniej 500 kr.',
  blokada: 'Statki nie ładują i nie rozładowują. Te w drodze czekają w porcie z ładunkiem. Blokada kończy się sama.',
};

export async function politykaMg(el, odswiez) {
  const d = await api('mg_polityka');
  if (!d.gotowe) { wyczysc(el).append(msg('Polityka jeszcze nie ruszyła: zaimportuj plik 113_gosp_polityka.sql.')); return; }
  const info = h('div', { 'aria-live': 'polite' });
  const wyslij = async (akcja, dane, przycisk) => {
    przycisk.disabled = true;
    try { await api(akcja, dane); await odswiez(); } catch (e) { przycisk.disabled = false; wyczysc(info).append(msg(e.message)); info.scrollIntoView({ block: 'nearest' }); }
  };
  const powod = () => h('input', { placeholder: 'Powód (3–500 znaków)', maxlength: 500 });

  // ---------- nowy przepis ----------
  const w = {
    rodzaj: wybor(Object.entries(RODZAJE), () => uloz()), nazwa: h('input', { maxlength: 120, placeholder: 'np. Cło na broń' }),
    obszar: wybor([['planeta', 'Planeta'], ['region', 'Region'], ['galaktyka', 'Cała galaktyka']], () => uloz()),
    planeta: h('input', { maxlength: 160 }), region: wybor(REGIONY.map((n, i) => [i, n])),
    towar: wybor([['', 'według kategorii'], ...d.towary.map((t) => [t.kod, t.nazwa])], () => uloz()), kategoria: wybor([['', 'każdy towar'], ...d.kategorie.map((k) => [k, NAZWY_KATEGORII[k] || k])]),
    kierunek: wybor([['przywoz', 'Przywóz'], ['wywoz', 'Wywóz']]), stawka: h('input', { type: 'number', min: 0, step: 0.1 }),
    budzet_kr: h('input', { type: 'number', min: 1 }), limit_kr: h('input', { type: 'number', min: 1, placeholder: 'puste = bez limitu' }),
    zgoda: h('input', { type: 'checkbox' }), waznosc_dni: h('input', { type: 'number', min: 1, placeholder: 'puste = bezterminowo' }),
    dni: h('input', { type: 'number', min: 0.1, step: 0.5 }), opis: h('input', { maxlength: 500, placeholder: 'wiadomość do firm' }), powod: powod(),
  };
  const pola = h('div.siatka'), uwaga = h('p.slaby');
  const oglos = btn('Ogłoś przepis', () => {
    const dane = Object.fromEntries(Object.entries(w).map(([k, x]) => [k, x.type === 'checkbox' ? x.checked : x.value]));
    wyslij('mg_przepis_nowy', dane, oglos);
  }, '.glowny');
  function uloz() {
    const r = w.rodzaj.value;
    w.dni.placeholder = r === 'blokada' ? 'wymagane' : 'puste = do odwołania';
    uwaga.textContent = OPISY[r];
    wyczysc(pola).append(pole('Rodzaj', w.rodzaj), pole('Nazwa', w.nazwa), pole('Obszar', w.obszar),
      ...(w.obszar.value === 'planeta' ? [pole('Planeta', w.planeta)] : w.obszar.value === 'region' ? [pole('Region', w.region)] : []),
      ...(r === 'blokada' ? [] : [pole('Towar', w.towar), ...(w.towar.value ? [] : [pole('Kategoria', w.kategoria)])]),
      ...(r === 'clo' ? [pole('Kierunek', w.kierunek), pole('Stawka (% wartości)', w.stawka)] : []),
      ...(r === 'dotacja' ? [pole('Dopłata (kr za tonę)', w.stawka), pole('Budżet (kr)', w.budzet_kr), pole('Limit na gracza (kr)', w.limit_kr)] : []),
      ...(r === 'licencja' ? [pole('Opłata (kr)', w.stawka), pole('Ważność (dni)', w.waznosc_dni), pole('Wnioski rozpatruje MG', w.zgoda)] : []),
      pole('Czas trwania (dni świata)', w.dni), pole('Opis', w.opis), pole('Powód (do dziennika)', w.powod));
  }
  uloz();

  // ---------- obowiązujące i dawne ----------
  const karta = (p) => {
    const powodKonca = powod();
    const koniec = btn(p.rodzaj === 'blokada' ? 'Znieś blokadę' : 'Uchyl', () => wyslij('mg_przepis_zakoncz', { id: p.id, powod: powodKonca.value }, koniec));
    return h('div.karta', h('b', `${RODZAJE[p.rodzaj]}: ${p.nazwa}`), h('div', `Obszar: ${obszarPrzepisu(p)}`), liniePrzepisu(p).map((x) => h('div', x)),
      h('div.slaby', `Od: ${czasGry(p.od_s)}`), p.opis ? h('div.slaby', p.opis) : null,
      p.trwa ? h('div.rzad', h('div', { style: 'flex:1;min-width:220px' }, powodKonca), koniec) : null);
  };
  const trwa = d.przepisy.filter((p) => p.trwa), dawne = d.przepisy.filter((p) => !p.trwa);

  // ---------- licencje firm ----------
  const licencja = (l) => {
    const p = powod();
    const decyzja = (tekst, stan, klasa) => { const b = btn(tekst, () => wyslij('mg_licencja_decyzja', { id: l.id, decyzja: stan, powod: p.value }, b), klasa); return b; };
    const przyciski = l.status === 'wniosek' ? [decyzja('Przyznaj', 'aktywna', '.glowny'), decyzja('Odrzuć i zwróć opłatę', 'odrzucona')] : l.status === 'aktywna' ? [decyzja('Cofnij', 'cofnieta')] : [];
    return h('div.karta', h('b', `${l.firma}: ${l.nazwa}`), h('div', `Stan: ${STANY[l.status] || l.status}`), h('div', `Opłata: ${kr(l.oplata_kr)}`),
      l.do_s ? h('div', `Do: ${czasGry(l.do_s)}`) : null, l.powod ? h('div.slaby', `Powód: ${l.powod}`) : null,
      przyciski.length ? h('div.rzad', h('div', { style: 'flex:1;min-width:220px' }, p), ...przyciski) : null);
  };
  const wnioski = d.licencje.filter((l) => l.status === 'wniosek'), inne = d.licencje.filter((l) => l.status !== 'wniosek');

  wyczysc(el).append(info,
    ...(wnioski.length ? [h('h3', 'Wnioski o licencje'), ...wnioski.map(licencja)] : []),
    h('div.karta', h('h3', 'Nowy przepis'), uwaga, pola, h('div.rzad', oglos)),
    h('h3', 'Obowiązują'), ...(trwa.length ? trwa.map(karta) : [h('p.slaby', 'Handel jest wolny: nie ma żadnych przepisów.')]),
    ...(inne.length ? [h('details', h('summary', `Licencje firm (${inne.length})`), inne.map(licencja))] : []),
    ...(dawne.length ? [h('details', h('summary', `Zakończone (${dawne.length})`), dawne.map(karta))] : []));
}
