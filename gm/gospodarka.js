// Zakładka „Gospodarka” panelu MG (Economy 2.0, docs/economy2/05_architektura_wdrozenie.md, rozdz. 28).
// Procesy: do jakiej chwili świata gospodarka jest rozliczona, kiedy ostatnio działał cron, wersja serwera bazy.
// Księga: otwarcie rachunków, ilość pieniądza w grze, emisja i pochłanianie, test spójności. Serwer: api/ksiega.php.
// Rynek: ustawienia planet, korekty cen, budżet NPC (gm/gospodarka_rynek.js). Serwer: api/rynek.php.
// Kontrakty: Imperialne zlecenia budowy okrętów (gm/gospodarka_kontrakty.js). Serwer: api/kontrakty.php.
// Polityka: cła, dotacje, licencje i blokady planet (gm/gospodarka_polityka.js). Serwer: api/gosp_polityka.php.
// Dziennik: rejestr działań MG w gospodarce (kto, kiedy, co, dlaczego, przed i po). Serwer: api/gosp_rdzen.php.
// Kolejne etapy dopisują tu swoje podzakładki.

import { h, wyczysc, czasGry } from '../js/rdzen/narzedzia.js';
import { api } from '../js/rdzen/api.js';
import { rynekMg } from './gospodarka_rynek.js';
import { zakladyMg } from './gospodarka_zaklady.js';
import { kontraktyMg } from './gospodarka_kontrakty.js';
import { politykaMg } from './gospodarka_polityka.js';

const msg = (t, rodzaj = 'blad') => h('div.msg.' + rodzaj, t);
const btn = (tekst, fn, klasa = '') => h('button.btn' + klasa, { type: 'button', onclick: fn }, tekst);
const pole = (etykieta, el) => h('label', etykieta, el);

const KROKI = {
  'cron:dane': 'Cron: przeniesienie danych', 'cron:floty': 'Cron: ruch flot', 'cron:ttd': 'Cron: transport',
  'cron:gosp': 'Cron: gospodarka', 'cron:wywiad': 'Cron: wywiad', 'cron:gielda': 'Cron: giełda',
  'cron:spolki': 'Cron: spółki NPC', 'cron:npc': 'Cron: pamięć NPC', 'cron:ksiega': 'Cron: księga', 'ksiega:t1': 'Test spójności księgi',
  'pora:gosp': 'Gospodarka przy wejściu gracza', 'mg:gosp': 'Gospodarka na polecenie MG',
};
const AKCJE = { mg_gosp_rozlicz: 'Rozliczenie gospodarki', mg_ksiega_otwarcie: 'Otwarcie księgi', mg_bank_korekta: 'Operacja na rachunku',
  mg_rynek_korekta: 'Korekta rynku', mg_planeta_zapisz: 'Ustawienia planety', mg_npc_budzet: 'Budżet NPC na planecie',
  mg_zaklad_zapisz: 'Zmiana zakładu', mg_zaklad_energia: 'Energia planety', mg_windykacja_odrocz: 'Odroczenie zajęcia', mg_zaleglosc_umorz: 'Umorzenie zaległości', mg_kredyt_limit: 'Limit kredytu', mg_technologia: 'Technologia firmy',
  mg_kontrakt_nowy: 'Nowy kontrakt Imperialny', mg_kontrakt_zmien: 'Zmiana kontraktu Imperialnego',
  mg_kontrakt_auto: 'Zasady automatu ISD', mg_kontrakt_zlomuj: 'Złomowanie Venatorów', mg_kontrakt_zlom_stop: 'Przerwanie złomowania',
  mg_przepis_nowy: 'Nowy przepis', mg_przepis_zakoncz: 'Koniec przepisu', mg_licencja_decyzja: 'Decyzja o licencji' };
const RODZAJE = { gracz: 'gracze', firma: 'firmy', npc: 'NPC', frakcja: 'frakcje', imperium: 'Imperium', swiat: 'rachunki świata' };

function trwa(s) {
  const n = Math.max(0, Math.round(s));
  const d = Math.floor(n / 86400), g = Math.floor((n % 86400) / 3600), m = Math.floor((n % 3600) / 60);
  return d ? `${d} dni ${g} h` : g ? `${g} h ${m} min` : m ? `${m} min` : `${n} s`;
}

// Ostatnio używana podzakładka zostaje przy powrocie do zakładki.
let podzakladka = 'procesy';

export async function panelGospodarki(kontener) {
  const PODZAKLADKI = { procesy: ['Procesy', procesy], rynek: ['Rynek', rynekMg], zaklady: ['Zakłady', zakladyMg], kontrakty: ['Kontrakty', kontraktyMg], polityka: ['Polityka', politykaMg], ksiega: ['Księga', ksiega], dziennik: ['Dziennik', dziennik] };
  const menu = h('div.rzad', { style: 'margin-bottom:16px' });
  const tresc = h('div');
  const otworz = async (k) => {
    podzakladka = k;
    wyczysc(menu).append(...Object.entries(PODZAKLADKI).map(([kod, [nazwa]]) => btn(nazwa, () => otworz(kod), kod === k ? '.glowny' : '')));
    const el = h('div', h('p.slaby', 'Ładowanie...')); // własny element: spóźniona odpowiedź nie trafi do innej podzakładki
    wyczysc(tresc).append(el);
    try { await PODZAKLADKI[k][1](el, () => otworz(k)); } catch (e) { wyczysc(el).append(msg(e.message)); }
  };
  kontener.append(menu, tresc);
  await otworz(podzakladka);
}

// ---------- Procesy ----------

async function procesy(el, odswiez) {
  const g = await api('mg_gosp_procesy');
  const r = g.rozliczenie;
  wyczysc(el).append(h('h2', 'Rozliczenie gospodarki'));
  if (!r) el.append(msg('Brak tabel gospodarki: zaimportuj w phpMyAdmin plik 088_gosp_fundament.sql.'));
  else {
    const opoznienie = r.rozliczono_do_s ? g.czas_swiata - r.rozliczono_do_s : null;
    const powod = h('input', { placeholder: 'Powód (3–500 znaków)', maxlength: 500 });
    const wynik = h('div');
    const guzik = btn('Rozlicz do teraz', async () => {
      guzik.disabled = true;
      try { await api('mg_gosp_rozlicz', { powod: powod.value }); await odswiez(); }
      catch (e) { wyczysc(wynik).append(msg(e.message)); guzik.disabled = false; }
    }, '.glowny');
    if (r.zegar_cofniety) {
      el.append(msg('Gospodarka jest rozliczona dalej niż czas świata, więc zegar został cofnięty. Rozliczenia ruszą, gdy zegar tam dojdzie.'));
    }
    el.append(h('div.karta',
      h('div', 'Świat: ', h('b', g.swiat_nazwa), ` · czas świata ${czasGry(g.czas_swiata)} · tempo x${g.tempo}`),
      h('div', 'Rozliczono do: ', h('b', r.rozliczono_do_s ? czasGry(r.rozliczono_do_s) : 'jeszcze nigdy'),
        opoznienie !== null && opoznienie >= 0 ? ` · opóźnienie ${trwa(opoznienie)} czasu świata` : ''),
      h('div', `Najczęściej co ${trwa(r.okno_s)} czasu świata · zaległych zdarzeń: ${r.zalegle_zdarzen}`),
      h('div', 'Podmioty: ', Object.entries(RODZAJE).filter(([k]) => r.podmioty[k]).map(([k, n]) => `${n} ${r.podmioty[k]}`).join(', ') || 'brak'),
      h('p.slaby', 'Rozliczenie idzie samo: z crona i przy wejściu graczy do transportu. Opóźnienie większe niż dwa okna '
        + 'znaczy, że cron nie działa i nikt nie grał; nic przy tym nie ginie.'),
      h('div.rzad', h('div', { style: 'flex:1;min-width:220px' }, powod), guzik, btn('Odśwież', odswiez)), wynik));

    const wiersze = r.kroki.map((k) => h('tr',
      h('td', KROKI[k.klucz] || k.klucz),
      h('td', `${trwa(g.czas_realny - k.ostatni_real_s)} temu`),
      h('td', czasGry(k.ostatni_swiat_s)),
      h('td', `${k.trwal_ms} ms`),
      h('td', k.wynik.startsWith('BŁĄD') ? { style: 'color:var(--zly)' } : {}, k.wynik)));
    el.append(h('h2', 'Kroki świata'), wiersze.length
      ? h('div.przewijana', h('table', h('tr', ...['Krok', 'Ostatnio (czas realny)', 'Czas świata', 'Trwał', 'Wynik'].map((t) => h('th', t))), ...wiersze))
      : h('p.slaby', 'Jeszcze żaden krok się nie zapisał. Kroki crona pojawią się po jego najbliższym przebiegu.'));
  }

  // Poprawność gospodarki nie zależy od CHECK (kod sprawdza warunki pod blokadą); NOWAIT decyduje o sposobie blokady rozliczeń.
  const check = { egzekwowany: 'egzekwowany', ignorowany: 'ignorowany (tylko kod pilnuje warunków)', nieznany: 'nie wiadomo' }[g.check.wynik] || g.check.wynik;
  el.append(h('h2', { style: 'margin-top:20px' }, 'Serwer bazy'), h('div.karta',
    h('div', 'Wersja: ', h('b', g.baza.wersja), ` (${g.baza.silnik} ${g.baza.numer}) · etap ${g.etap}`),
    h('div', 'CHECK: ', h('b', check), ' · ', h('span', g.check.opis)),
    h('div', 'NOWAIT: ', h('b', g.baza.nowait ? 'tak' : 'nie (odczyt czeka na zajęte rozliczenie najwyżej 1 s)'))));
}

// ---------- Księga ----------

const kr = (n) => `${Number(n).toLocaleString('pl-PL')} kr`;
const RACHUNKI = { rynek: 'Rynki planet', tlo: 'Gospodarka tła', bank: 'Bank Galaktyczny', mg: 'Korekty MG', gotowka: 'Gotówka' };
const RODZAJE_OPERACJI = {
  fracht: 'fracht', ladunek: 'zakup ładunku', sprzedaz: 'sprzedaż ładunku', utrzymanie: 'utrzymanie floty', pensje: 'pensje kapitanów',
  kredyt: 'wypłata kredytu', splata: 'spłata kredytu', odsetki: 'odsetki', zaleglosc: 'spłata zaległości', inwestycja: 'statki, budynki, zaliczki',
  sprzedaz_statku: 'sprzedaż statków', zwrot: 'zwroty', kapital: 'kapitał założycielski', dochod: 'stałe dochody', korekta: 'operacje MG',
  otwarcie: 'otwarcie księgi', npc: 'kasy NPC', gielda: 'giełda', gotowka: 'bankomaty', uslugi: 'usługi i zakupy', wplyw: 'inne wpływy',
  zaklady: 'sprzedaż z zakładów', zaklady_surowce: 'surowce zakładów', zaklady_oplata: 'opłata wydobywcza', zaklady_utrzymanie: 'utrzymanie zakładów',
  zakup_zakladu: 'zakup zakładów', sprzedaz_zakladu: 'sprzedaż zakładów', budowa_zakladu: 'budowa i ulepszenia zakładów', kontrakt: 'kontrakty Imperialne',
};

async function ksiega(el, odswiez) {
  const d = await api('mg_ksiega_stan');
  wyczysc(el).append(h('h2', 'Księga bankowa'));
  if (!d.tabele) { el.append(msg('Brak tabel księgi: zaimportuj w phpMyAdmin plik 090_ksiega.sql.')); return; }
  const info = h('div');
  if (!d.otwarta) {
    const powod = h('input', { placeholder: 'Powód (3–500 znaków)', maxlength: 500 });
    const guzik = btn('Otwórz księgę', async () => {
      if (!confirm('Przenieść bank tego świata do księgi?')) return;
      guzik.disabled = true;
      try { await api('mg_ksiega_otwarcie', { powod: powod.value }); await odswiez(); }
      catch (e) { wyczysc(info).append(msg(e.message)); guzik.disabled = false; }
    }, '.glowny');
    el.append(h('div.karta',
      h('p', 'Bank tego świata działa jeszcze po staremu. Otwarcie księgi przenosi salda, numery rachunków, kredyty firm, stałe dochody i stałych odbiorców. Historia operacji zaczyna się od zera.'),
      h('p', `Rachunków: ${d.rachunkow} · razem na rachunkach: ${kr(d.salda)}`, d.ujemne ? ` · salda poniżej zera: ${kr(d.ujemne)} (zaczną od zera)` : ''),
      h('p.slaby', 'Otwarcie dotyczy tylko tego świata. Najpierw wyeksportuj bazę w phpMyAdmin.'),
      h('div.rzad', h('div', { style: 'flex:1;min-width:220px' }, powod), guzik), info));
    return;
  }

  const test = btn('Sprawdź spójność', async () => {
    test.disabled = true;
    wyczysc(info).append(h('p.slaby', 'Sprawdzam...'));
    try {
      const t = await api('mg_ksiega_test');
      wyczysc(info).append(msg(t.ok ? 'Księga się zgadza: każda operacja ma sumę zero, a salda zgadzają się z operacjami.' : t.opis, t.ok ? 'ok' : 'blad'),
        ...t.rachunki.map((r) => h('div', `${r.nazwa}: saldo ${kr(r.saldo)}, z operacji ${kr(r.z_pozycji)}`)),
        ...t.operacje.map((o) => h('div', `operacja ${o.op}: różnica ${kr(o.roznica)}`)));
    } catch (e) { wyczysc(info).append(msg(e.message)); }
    test.disabled = false;
  }, '.glowny');
  el.append(h('div.karta',
    h('div', 'Pieniądze na rachunkach: ', h('b', kr(d.podaz)), ` · w tym NPC ${kr(d.npc)} · rachunków ${d.rachunkow}`),
    h('div', 'Kredyty firm: ', h('b', kr(d.kredyty)), ' · zaległości: ', h('b', kr(d.zalegle))),
    h('div', 'Ostatni test spójności: ', d.t1 ? `${trwa(d.czas_realny - d.t1.kiedy_s)} temu, ${d.t1.wynik}` : 'jeszcze nie było (robi go cron raz na dobę)'),
    h('div.rzad', { style: 'margin-top:10px' }, test, btn('Odśwież', odswiez)), info));

  if (d.dluznicy.length) {
    el.append(h('h2', 'Zaległości'), h('div.przewijana', h('table', h('tr', ...['Firma', 'Kwota', 'Najstarsza od'].map((t) => h('th', t))),
      ...d.dluznicy.map((x) => h('tr', h('td', x.nazwa), h('td', kr(x.zalegle)), h('td', czasGry(x.od_s)))))));
  }

  const { okres_s: okres, wiersze } = d.bilans;
  el.append(h('h2', 'Skąd biorą się i gdzie znikają pieniądze'),
    h('p.slaby', `Okres: ${trwa(okres)} czasu świata. Emisja to pieniądze, które weszły na rachunki graczy, firm i NPC; pochłanianie to te, które z nich zeszły.`));
  if (!wiersze.length) { el.append(h('p.slaby', 'Brak operacji w ostatnich 14 okresach.')); return; }
  const okresy = [...new Set(wiersze.map((x) => x.od_s))];
  const suma = (lista, k) => lista.reduce((s, x) => s + x[k], 0);
  el.append(h('div.przewijana', h('table', h('tr', ...['Okres od', 'Emisja', 'Pochłanianie', 'Zmiana', ''].map((t) => h('th', t))),
    ...okresy.map((o) => {
      const w = wiersze.filter((x) => x.od_s === o);
      const e = suma(w, 'emisja'), p = suma(w, 'pochlanianie');
      return h('tr', h('td', czasGry(o)), h('td', kr(e)), h('td', kr(p)), h('td', (e > p ? '+' : '') + kr(e - p)),
        h('td', h('details', h('summary', 'rozbicie'), h('table', ...w.map((x) => h('tr',
          h('td', RACHUNKI[x.rachunek] || x.rachunek), h('td', RODZAJE_OPERACJI[x.rodzaj] || x.rodzaj),
          h('td', x.emisja ? `+${kr(x.emisja)}` : ''), h('td', x.pochlanianie ? `−${kr(x.pochlanianie)}` : '')))))));
    }))));
}

// ---------- Dziennik ----------

// Data z pola formularza → sekundy czasu świata (północ w strefie przeglądarki, jak czasGry).
const naSekundy = (data, dni = 0) => {
  if (!data) return '';
  const [r, m, d] = data.split('-').map(Number);
  return Math.floor(new Date(r, m - 1, d + dni).getTime() / 1000);
};

async function dziennik(el) {
  const filtry = { mg: '', akcja: '', cel: '', od_s: '', do_s: '' };
  const pobierz = (przedId = '') => api('mg_gosp_dziennik', undefined,
    Object.fromEntries(Object.entries({ ...filtry, przed_id: przedId }).filter(([, v]) => v !== '')));
  const pierwsze = await pobierz();

  const lista = h('div');
  const mg = h('select', h('option', { value: '' }, 'wszyscy'), ...pierwsze.mg.map((x) => h('option', { value: x.id }, x.login)));
  const akcja = h('select', h('option', { value: '' }, 'wszystkie'), ...pierwsze.akcje.map((a) => h('option', { value: a }, AKCJE[a] || a)));
  const cel = h('input', { placeholder: 'rodzaj albo identyfikator' });
  const od = h('input', { type: 'date' });
  const doDnia = h('input', { type: 'date' });

  const wpis = (w) => h('tr',
    h('td', czasGry(w.czas_s), h('div.slaby', `${w.czas_utc} UTC`)),
    h('td', w.mg),
    h('td', AKCJE[w.akcja] || w.akcja, h('div.slaby', `${w.cel_rodzaj}: ${w.cel_id}`)),
    h('td', w.powod),
    h('td', w.przed || w.po ? h('details', h('summary', 'przed i po'),
      h('pre', { style: 'white-space:pre-wrap;font-size:12px;margin:4px 0 0' },
        `przed: ${JSON.stringify(w.przed, null, 1)}\npo: ${JSON.stringify(w.po, null, 1)}`)) : '—',
      w.op ? h('div.slaby', `operacja ${w.op}`) : null));

  const pokaz = (d) => {
    wyczysc(lista);
    if (!d.wpisy.length) { lista.append(h('p.slaby', 'Brak wpisów.')); return; }
    const tabela = h('table', h('tr', ...['Czas świata', 'MG', 'Działanie', 'Powód', 'Zmiana'].map((t) => h('th', t))), ...d.wpisy.map(wpis));
    const stopka = h('div', { style: 'margin-top:8px' });
    const rysujStopke = (x) => {
      wyczysc(stopka);
      if (!x.dalej) return;
      const b = btn('Pokaż starsze', async () => {
        b.disabled = true;
        try {
          const n = await pobierz(x.wpisy[x.wpisy.length - 1].id);
          tabela.append(...n.wpisy.map(wpis));
          rysujStopke(n);
        } catch (e) { b.disabled = false; stopka.prepend(msg(e.message)); }
      });
      stopka.append(b);
    };
    rysujStopke(d);
    lista.append(h('div.przewijana', tabela), stopka);
  };

  const szukaj = async () => {
    Object.assign(filtry, { mg: mg.value, akcja: akcja.value, cel: cel.value.trim(), od_s: naSekundy(od.value), do_s: naSekundy(doDnia.value, 1) });
    try { pokaz(await pobierz()); } catch (e) { wyczysc(lista).append(msg(e.message)); }
  };

  wyczysc(el).append(h('h2', 'Dziennik działań MG'),
    h('p.slaby', 'Każde działanie MG w gospodarce zapisuje się tu z powodem. Wpisów nie można zmienić ani skasować.'),
    h('div.karta', h('div.siatka', pole('MG', mg), pole('Działanie', akcja), pole('Cel', cel),
      pole('Od (czas świata; 2026 = rok 16)', od), pole('Do', doDnia)), btn('Filtruj', szukaj, '.glowny')),
    lista);
  pokaz(pierwsze);
}
