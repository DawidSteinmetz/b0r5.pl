// Gospodarka → Rynek (Economy 2.0 E4, api/rynek.php): ustawienia planet, korekty cen i popytu, budżet NPC, przepływy towarów zakładów.

import { h, wyczysc, czasGry } from '../js/rdzen/narzedzia.js';
import { api } from '../js/rdzen/api.js';
import { listaWydarzen } from '../js/aplikacje/rynek_planety.js';

const msg = (t, rodzaj = 'blad') => h('div.msg.' + rodzaj, t);
const btn = (tekst, fn, klasa = '') => h('button.btn' + klasa, { type: 'button', onclick: fn }, tekst);
const pole = (etykieta, el) => h('label', etykieta, el);
const kr = (n) => `${Math.round(Number(n)).toLocaleString('pl-PL')} kr`;
const ile = (n) => Number(n).toLocaleString('pl-PL', { maximumFractionDigits: 1 });

const CO = { cena: 'cena', popyt: 'zużycie (popyt)', podaz: 'produkcja planety (podaż)', chlonnosc: 'skup na miejscu' };
const SYTUACJE = { stabilna: 'stabilna', napieta: 'napięta', kryzys: 'kryzys', wojna: 'wojna', blokada: 'blokada (rynek zamknięty)' };
const BEZP = { 1: '1 bezprawie', 2: '2 słabe', 3: '3 zwykłe', 4: '4 dobre', 5: '5 pełna kontrola' };
const wybor = (lista, wartosc) => h('select', Object.entries(lista).map(([k, n]) => h('option', { value: k, selected: String(wartosc ?? '') === k }, n)));

export async function rynekMg(el, odswiez) {
  const d = await api('mg_rynek');
  const nazwa = Object.fromEntries(d.towary.map((t) => [t.kod, t.nazwa]));
  const info = h('div');
  const wyslij = async (akcja, dane) => {
    try { await api(akcja, dane); await odswiez(); } catch (e) { wyczysc(info).append(msg(e.message)); }
  };

  // Jedna planeta: ustawienia i ceny.
  const szukana = h('input', { placeholder: 'Nazwa planety' });
  const planeta = h('div');
  const pokaz = async (p) => {
    szukana.value = p;
    wyczysc(planeta).append(h('p.slaby', 'Ładowanie...'));
    let x;
    try { x = await api('mg_rynek', undefined, { planeta: p }); } catch (e) { wyczysc(planeta).append(msg(e.message)); return; }
    const u = x.ustawienia;
    const bezp = wybor({ '': 'według regionu', ...BEZP }, u.bezpieczenstwo);
    const syt = wybor(SYTUACJE, u.sytuacja);
    const otwarty = h('input', { type: 'checkbox', checked: !!u.rynek_otwarty });
    const udzial = h('input', { type: 'number', min: 0.01, max: 1, step: 0.01, value: u.udzial_max ?? '', placeholder: '0,25' });
    const placa = h('input', { type: 'number', min: 10, value: u.placa_kr_doba ?? '', placeholder: '150' });
    const npc = h('input', { type: 'number', min: 0, max: 20, step: 0.1, value: u.npc_mnoznik });
    const odnow = h('input', { type: 'checkbox' });
    const powod = h('input', { placeholder: 'Powód (3–500 znaków)', maxlength: 500 });
    wyczysc(planeta).append(h('div.karta', h('h3', x.planeta),
      h('div', `Bezpieczeństwo: ${x.bezpieczenstwo_opis} · budżet skupu NPC ${kr(x.npc_budzet)} z ${kr(x.npc_budzet_max)}`),
      listaWydarzen(x.wydarzenia, nazwa),
      h('div.siatka', pole('Bezpieczeństwo', bezp), pole('Sytuacja', syt), pole('Limit udziału gracza (0–1)', udzial), pole('Płaca (kr/doba)', placa),
        pole('Budżet NPC (× zwykły, 0 = nie działają)', npc)),
      h('div.rzad', h('label', otwarty, ' rynek na miejscu otwarty'), h('label', odnow, ' napełnij budżet NPC')),
      h('div.rzad', h('div', { style: 'flex:1;min-width:220px' }, powod),
        btn('Zapisz planetę', () => wyslij('mg_planeta_zapisz', { planeta: x.planeta, bezpieczenstwo: bezp.value, sytuacja: syt.value, rynek_otwarty: otwarty.checked,
          udzial_max: udzial.value, placa_kr_doba: placa.value, powod: powod.value }), '.glowny'),
        btn('Zapisz budżet NPC', () => wyslij('mg_npc_budzet', { planeta: x.planeta, mnoznik: npc.value, odnow: odnow.checked, powod: powod.value }))),
      x.towary.length ? h('details', h('summary', `Ceny na miejscu (${x.towary.length})`), h('div.przewijana', h('table',
        h('tr', ...['Towar', 'Cena', 'Średnia', 'Zakład sprzeda', 'Zakład kupi', 'Skup na dobę', 'Wolne teraz', 'Produkcja', 'Zużycie'].map((t) => h('th', t))),
        ...x.towary.map((t) => h('tr', h('td', t.nazwa), ...[t.cena, t.ref, t.cena_sprzedazy, t.cena_zakupu, t.chlonnosc_t_doba, t.wolne_t, t.prod_t_doba, t.zuz_t_doba].map((v) => h('td', ile(v)))))))) : null));
  };

  // Nowa korekta.
  const k = { planeta: h('input', { placeholder: 'puste = wszystkie' }), towar: h('select', h('option', { value: '' }, 'wszystkie'), ...d.towary.map((t) => h('option', { value: t.kod }, t.nazwa))),
    co: wybor(CO, 'cena'), mnoznik: h('input', { type: 'number', min: 0.05, max: 5, step: 0.05, value: 1.2 }), dni: h('input', { type: 'number', min: 1, value: 7, placeholder: 'puste = do odwołania' }),
    powod: h('input', { placeholder: 'Powód (3–500 znaków)', maxlength: 500 }) };

  wyczysc(el).append(h('h2', 'Rynek planet'), info,
    h('div.rzad', szukana, btn('Pokaż planetę', () => pokaz(szukana.value.trim()), '.glowny')), planeta,
    h('h2', 'Korekty'), h('div.karta',
      h('p.slaby', 'Korekta mnoży cenę, popyt, podaż albo skup. Widzą ją wszyscy: zakłady, transport graczy i NPC.'),
      h('div.siatka', pole('Planeta', k.planeta), pole('Towar', k.towar), pole('Co', k.co), pole('Mnożnik', k.mnoznik), pole('Dni świata', k.dni), pole('Powód', k.powod)),
      btn('Dodaj korektę', () => wyslij('mg_rynek_korekta', Object.fromEntries(Object.entries(k).map(([n, e]) => [n, e.value]))), '.glowny'),
      d.korekty.length ? h('div.przewijana', h('table', h('tr', ...['Gdzie', 'Towar', 'Co', 'Do', 'Powód', ''].map((t) => h('th', t))),
        ...d.korekty.map((x) => h('tr', h('td', x.planeta || 'wszystkie'), h('td', x.towar ? nazwa[x.towar] || x.towar : 'wszystkie'), h('td', `${CO[x.co]} × ${Number(x.mnoznik)}`),
          h('td', x.do_s ? czasGry(Number(x.do_s)) : 'do odwołania'), h('td', x.powod),
          h('td', btn('Zakończ', () => { const p = prompt('Powód zakończenia korekty:'); if (p) wyslij('mg_rynek_korekta', { usun: x.id, powod: p }); })))))) : h('p.slaby', 'Brak korekt.')),
    h('h2', 'Planety zmienione lub obsłużone przez NPC'), d.planety.length
      ? h('div.przewijana', h('table', h('tr', ...['Planeta', 'Bezp.', 'Sytuacja', 'Rynek', 'Budżet NPC', 'NPC kupili', 'NPC dostarczyli', ''].map((t) => h('th', t))),
        ...d.planety.map((p) => h('tr', h('td', p.planeta), h('td', String(p.bezp)), h('td', SYTUACJE[p.sytuacja]), h('td', p.rynek_otwarty ? 'otwarty' : 'zamknięty'),
          h('td', `${kr(p.budzet)} z ${kr(p.budzet_max)}`), h('td', kr(p.npc_skup_kr)), h('td', kr(p.npc_dostawy_kr)), h('td', btn('Pokaż', () => pokaz(p.planeta)))))))
      : h('p.slaby', 'Wszystkie planety mają ustawienia domyślne.'));

  const przeplywy = h('div');
  el.append(h('h2', 'Handel zakładów graczy, 30 dni'), przeplywy);
  const f = await api('mg_przeplywy', undefined, { dni: 30 });
  przeplywy.append(f.wiersze.length ? h('div.przewijana', h('table', h('tr', ...['Planeta', 'Towar', 'Zakłady', 'Z kim', 'Ilość', 'Wartość'].map((t) => h('th', t))),
    ...f.wiersze.map((w) => h('tr', h('td', w.planeta), h('td', w.towar), h('td', w.strona === 'kupno' ? 'kupiły' : 'sprzedały'), h('td', w.kontrahent === 'npc' ? 'NPC' : 'rynek'),
      h('td', `${ile(w.t)} t`), h('td', kr(w.kr)))))) : h('p.slaby', 'Zakłady nic jeszcze nie kupiły ani nie sprzedały.'));
}
