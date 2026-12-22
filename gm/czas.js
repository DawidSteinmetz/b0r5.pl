// Zakładka „Czas” panelu MG: procesy w toku i resynchronizacja (ingerencja mocy).
// Gra właściwa płynie 1:1 z czasem realnym, instancja ma własny zegar (start i tempo, api/instancje.php) — panel
// „Świat i zegar” na górze. MG może skrócić albo wydłużyć pojedynczy proces; gracze widzą tylko
// skutek (np. statek wychodzi z nadprzestrzeni wcześniej), bez wyjaśnienia. Logika: api/czas.php.

import { h, wyczysc, czasGry, terazS } from '../js/rdzen/narzedzia.js';
import { api } from '../js/rdzen/api.js';

const RODZAJE = { skok_floty: 'Skok floty', manewr: 'Manewr (kurs)', dolot: 'Dolot (orbita)', lot: 'Lot podświetlny', skok_statku: 'Skok statku', podroz: 'Podróż postaci', obsluga_statku: 'Obsługa naziemna' };

const msg = (t, rodzaj = 'blad') => h('div.msg.' + rodzaj, t);
const btn = (tekst, fn, klasa = '') => h('button.btn' + klasa, { type: 'button', onclick: fn }, tekst);

function ileZostalo(sekundy) {
  if (sekundy <= 0) return 'teraz';
  const g = Math.floor(sekundy / 3600), m = Math.floor((sekundy % 3600) / 60), s = sekundy % 60;
  return g ? `${g} h ${m} min` : m ? `${m} min ${s} s` : `${s} s`;
}

const godzina = (t) => czasGry(t);

// Świat i zegar: który świat ogląda MG, czas świata, tempo. W instancji MG zmienia tempo, pauzę i doganianie.
async function panelZegara(odswiez) {
  const el = h('div.karta');
  let d;
  try { d = await api('instancje'); } catch (e) { return el.append(msg(e.message)), el; }
  const b = d.biezaca, z = b.zegar;
  const czas = h('b', czasGry(terazS()));
  const tik = setInterval(() => (czas.isConnected ? (czas.textContent = czasGry(terazS())) : clearInterval(tik)), 1000);
  const wynik = h('div');
  const zapisz = async (zmiana) => {
    try { await api('mg_zegar', zmiana); await odswiez(); } catch (e) { wyczysc(wynik).append(msg(e.message)); }
  };
  const wybierz = async (kod) => {
    try { await api('instancja_wybierz', { kod: kod || '' }); location.reload(); } catch (e) { wyczysc(wynik).append(msg(e.message)); }
  };
  const tempoOpis = !z ? 'x1 (czas realny)' : z.wstrzymany ? 'pauza' : z.dogonil ? 'x1 (dogonił dzisiaj)' : `x${z.tempo}`;
  el.append(
    h('div', 'Świat: ', h('b', b.nazwa), ' · czas świata: ', czas, ' · tempo: ', h('b', tempoOpis)),
    h('div.rzad', { style: 'margin-top:8px' }, h('span.slaby', 'Przełącz świat: '),
      ...d.instancje.map((i) => btn(i.nazwa, () => wybierz(i.kod), (i.kod || null) === (b.kod || null) ? '.glowny' : ''))),
  );
  if (z) {
    const tempo = h('input', { type: 'number', min: 1, step: 1, value: z.tempo_ustawione, style: 'max-width:90px' });
    const dogania = h('input', { type: 'checkbox', checked: z.dogania });
    el.append(
      h('div.rzad', { style: 'margin-top:8px' },
        h('label', 'Tempo x ', tempo), btn('Ustaw tempo', () => zapisz({ tempo: Number(tempo.value) }), '.glowny'),
        btn(z.wstrzymany ? 'Wznów czas' : 'Pauza', () => zapisz({ wstrzymany: !z.wstrzymany })),
        h('label', dogania, ' po dogonieniu dzisiaj płynie x1'), btn('Zapisz', () => zapisz({ dogania: dogania.checked }))),
      // Zarządca czasu: gracz, który w tej instancji sam przełącza tempo x30 / x60 / x3600 / x86400 i pauzuje (Ustawienia → Świat).
      (() => {
        const wybor = h('select', h('option', { value: '' }, '— tylko MG —'));
        api('mg_uzytkownicy').then((r) => {
          const lista = (Array.isArray(r) ? r : r.uzytkownicy || []).filter((x) => x.rola !== 'mg');
          for (const x of lista) wybor.append(h('option', { value: x.login, selected: (z.zarzadca || '') === x.login }, `${x.postac || x.login} (${x.login})`));
        }).catch(() => {});
        return h('div.rzad', { style: 'margin-top:8px' }, h('label', 'Zarządca czasu (gracz) ', wybor),
          btn('Wyznacz', () => zapisz({ zarzadca: wybor.value })),
          h('span.slaby', z.zarzadca ? ` teraz: ${z.zarzadca} — przełącza x30 / x60 / x3600 / x86400 i pauzuje` : ' teraz: nikt (tempem steruje tylko MG)'));
      })(),
      h('p.slaby', 'Zmiana tempa albo pauza nie przesuwa czasu świata — zegar rusza dalej od bieżącej chwili. '
        + 'Procesy w toku (skoki, podróże, budowy) kończą się według czasu świata, więc przy wyższym tempie szybciej.'),
    );
  } else {
    el.append(h('p.slaby', 'Gra właściwa płynie 1:1 z czasem realnym. Własny zegar (start i tempo) ma tylko instancja.'));
  }
  el.append(wynik);
  return el;
}

export async function panelCzasu(kontener) {
  const dane = await api('mg_procesy');
  const info = h('div');
  const odswiez = async () => { wyczysc(kontener); await panelCzasu(kontener); };

  const wiersz = (p) => {
    const minuty = h('input', { type: 'number', min: 0, step: 1, value: 5, style: 'max-width:90px' });
    const notatka = h('input', { placeholder: 'Notatka dla MG (opcjonalnie)', maxlength: 500 });
    const licznik = h('span');
    // Odliczanie z czasu świata (instancja: jej zegar).
    const tik = () => { licznik.textContent = ileZostalo(Math.floor(p.koniec - terazS())); };
    tik();
    const zegar = setInterval(() => (licznik.isConnected ? tik() : clearInterval(zegar)), 1000);
    const zmien = async (ile) => {
      try {
        await api('mg_resynchronizuj', { rodzaj: p.rodzaj, obiekt: p.obiekt, minuty: ile, notatka: notatka.value });
        await odswiez();
        kontener.prepend(msg('Resynchronizacja zapisana.', 'ok'));
      } catch (e) { wyczysc(info).append(msg(e.message)); }
    };
    return h('div.karta',
      h('b', p.opis), h('div.slaby', `${RODZAJE[p.rodzaj] || p.rodzaj} · start ${godzina(p.start)} · koniec ${godzina(p.koniec)} · zostało: `, licznik),
      h('div.rzad', h('label', 'Zakończ za (min) ', minuty), notatka,
        btn('Resynchronizuj', () => zmien(Number(minuty.value)), '.glowny'),
        btn('Zakończ teraz', () => zmien(0))));
  };

  const dziennik = dane.dziennik.length
    ? h('table', h('tr', h('th', 'Kiedy (UTC)'), h('th', 'Proces'), h('th', 'Koniec był'), h('th', 'Koniec jest'), h('th', 'MG'), h('th', 'Notatka')),
      ...dane.dziennik.map((d) => h('tr', h('td', d.utworzono_utc), h('td', `${RODZAJE[d.rodzaj] || d.rodzaj}: ${d.opis}`),
        h('td', d.koniec_przed_utc), h('td', d.koniec_po_utc), h('td', d.mg_login), h('td', d.notatka))))
    : h('p.slaby', 'Brak ingerencji.');

  // Ostatnie błędy PHP (gracz widzi wtedy „Węzeł holonetu nie odpowiada”).
  const dziennikBledow = h('div.slaby', 'Ładowanie...');
  api('mg_bledy').then((b) => {
    wyczysc(dziennikBledow).append(b.wpisy.length ? h('pre', { style: 'white-space:pre-wrap;font-size:12px;max-height:320px;overflow:auto' }, b.wpisy.join('\n')) : 'Brak błędów.');
  }).catch((e) => wyczysc(dziennikBledow).append(e.message));
  kontener.append(
    h('h2', 'Świat i zegar'), await panelZegara(odswiez),
    h('h2', `Procesy w toku (${dane.procesy.length})`),
    h('p.slaby', 'Resynchronizacja (ingerencja mocy) przesuwa koniec jednego procesu: '
      + 'można go skrócić albo wydłużyć. Gracze widzą tylko skutek — gra niczego nie wyjaśnia.'),
    dane.dziennik_dostepny ? null : msg('Brak tabeli resynchronizacje: zaimportuj w phpMyAdmin api/migracje/013_czas_i_resynchronizacje.sql.'),
    ...(dane.ostrzezenia || []).map((t) => msg(t + ' Zaimportuj brakujące pliki z api/migracje/ w phpMyAdmin.')),
    info,
    btn('Odśwież', odswiez),
    ...(dane.procesy.length ? dane.procesy.map(wiersz) : [h('p.slaby', 'Nic nie trwa.')]),
    h('h2', 'Dziennik resynchronizacji'), dziennik,
    h('h2', 'Dziennik błędów serwera'), dziennikBledow,
  );
}
