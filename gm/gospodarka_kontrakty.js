// Gospodarka → Kontrakty (api/kontrakty.php): Imperium zleca budowę okrętów, gracze dowożą materiały.
// Budowę ISD zleca automat, gdy w stoczni jest nadwyżka durastali; MG ustawia jego zasady, zmienia kontrakty i zleca własne.
// Venatory (jeden za każdego zleconego ISD) złomuje tylko MG: wybiera planetę, a złom trafia stopniowo na jej rynek.
// Kalkulator podaje ilości z tego, ile flota graczy teraz wozi, i od razu liczy koszt dla Imperium i zysk firm.

import { h, wyczysc, czasGry } from '../js/rdzen/narzedzia.js';
import { api } from '../js/rdzen/api.js';

const msg = (t, rodzaj = 'blad') => h('div.msg.' + rodzaj, t);
const btn = (tekst, fn, klasa = '') => h('button.btn' + klasa, { type: 'button', onclick: fn }, tekst);
const pole = (etykieta, el) => h('label', { style: 'align-content:end' }, etykieta, el);
const ile = (n, m = 0) => Number(n || 0).toLocaleString('pl-PL', { maximumFractionDigits: m });
const kr = (n) => `${ile(Math.round(n))} kr`;
const STATUSY = { otwarty: 'trwa', ukonczony: 'ukończony', zamkniety: 'zamknięty' };
const TYPY = ['Gwiezdny Niszczyciel typu Imperial I', 'Gwiezdny Niszczyciel typu Victory I', 'Krążownik typu Arquitens', 'Krążownik typu Gladiator', 'Lotniskowiec typu Quasar Fire'];

export async function kontraktyMg(el, odswiez) {
  const d = await api('mg_kontrakty');
  if (!d.gotowe) { wyczysc(el).append(msg(d.powod)); return; }
  const info = h('div', { 'aria-live': 'polite' });
  const blad = (e) => { wyczysc(info).append(msg(e.message)); info.scrollIntoView({ block: 'nearest' }); };
  const wyslij = async (akcja, dane, przycisk) => {
    if (przycisk) przycisk.disabled = true;
    try { await api(akcja, dane); await odswiez(); } catch (e) { if (przycisk) przycisk.disabled = false; blad(e); }
  };
  const powod = () => h('input', { placeholder: 'Powód (3–500 znaków)', maxlength: 500 });
  const wiersz = (...k) => h('tr', k.map((x) => h('td', x)));
  const tabela = (naglowki, ...wiersze) => h('div.przewijana', h('table', h('tr', naglowki.map((t) => h('th', t))), ...wiersze));

  // ---------- trwające i zakończone ----------
  const karta = (k) => {
    const otwarty = k.status === 'otwarty', etap = k.etapy.find((e) => e.nr === k.etap);
    const z = { premia: h('input', { type: 'number', min: 0, max: 3, step: 0.05, value: k.premia }), na_koniec: h('input', { type: 'number', min: 0, max: 100, value: Math.round(k.na_koniec * 100) }),
      udzial_max: h('input', { type: 'number', min: 5, max: 100, value: Math.round(k.udzial_max * 100) }), dni_dodaj: h('input', { type: 'number', step: 0.5, value: 0 }),
      typ: h('input', { value: k.typ, list: 'ktr-typy', maxlength: 120 }), nazwy: h('textarea', { rows: 2, style: 'min-height:60px' }, k.nazwy), opis: h('textarea', { rows: 2, style: 'min-height:60px', maxlength: 1000 }, k.opis), powod: powod() };
    const ilosci = {};
    const dane = () => ({ id: k.id, typ: z.typ.value, nazwy: z.nazwy.value, opis: z.opis.value, premia: z.premia.value, na_koniec: z.na_koniec.value / 100, udzial_max: z.udzial_max.value / 100, dni_dodaj: z.dni_dodaj.value,
      ilosci: Object.fromEntries(Object.entries(ilosci).map(([id, e]) => [id, e.value])), powod: z.powod.value });
    const stan = (e) => (e.koniec_s ? `gotowy ${czasGry(e.koniec_s)}, ${e.w_terminie ? 'w terminie' : 'po terminie'}` : otwarty && e.nr === k.etap ? `do ${czasGry(e.do_s)}` : `${ile(e.dni, 1)} dni`);
    return h('details.karta', { open: otwarty }, h('summary', h('b', k.okret), ` · ${k.planeta} · ${k.auto ? 'zlecił automat' : 'zlecił MG'} · ${STATUSY[k.status]} · ${k.postep}%${k.seria > 1 ? ` · okręt ${k.sztuka} z ${k.seria}` : ''}${otwarty ? ` · etap ${etap.nazwa} do ${czasGry(etap.do_s)}` : ''}`),
      tabela(['Etap', 'Towar', 'Dostarczono', 'Potrzeba (t)'], k.etapy.flatMap((e) => e.pozycje.map((p, i) => {
        if (otwarty && e.nr >= k.etap) ilosci[p.id] = h('input', { type: 'number', min: 1, value: p.ilosc_t, style: 'width:140px', 'aria-label': `${p.nazwa}: ilość` });
        return wiersz(i ? '' : h('span', e.nazwa, h('div.slaby', stan(e))), `${p.nazwa}${p.lekkie ? ` (statki do ${ile(d.lekki_t)} t)` : ''}`, `${ile(p.dost_t)} t (${ile(100 * p.dost_t / p.ilosc_t)}%)`, ilosci[p.id] || ile(p.ilosc_t));
      }))),
      k.wykonawcy.length ? h('p', `Wykonawcy: ${k.wykonawcy.slice(0, 8).map((x) => `${x.firma} ${ile(x.t)} t`).join(', ')}.`) : h('p.slaby', 'Nikt jeszcze nic nie dowiózł.'),
      otwarty ? h('div', h('div.siatka', pole('Premia (marże)', z.premia), pole('Część premii po etapie (%)', z.na_koniec), pole('Limit jednej firmy (%)', z.udzial_max), pole('Przesuń termin etapu (dni)', z.dni_dodaj), pole('Powód', z.powod)),
        h('div.siatka', pole('Typ okrętu', z.typ), pole('Nazwy okrętów (po jednej w wierszu)', z.nazwy), pole('Opis dla graczy', z.opis)),
        h('div.rzad', btn('Zapisz zmiany', (e) => wyslij('mg_kontrakt_zmien', dane(), e.currentTarget), '.glowny'),
          btn('Zamknij kontrakt', (e) => { const b = e.currentTarget; if (confirm(`Zamknąć kontrakt: ${k.okret}? Budowa się zatrzyma, a statki zaczną sprzedawać towar na rynku.${d.auto ? ` Automat nie zleci na tej planecie nowego okrętu przez ${d.auto.przerwa_dni} dni świata.` : ''}`)) wyslij('mg_kontrakt_zmien', { id: k.id, zamknij: true, powod: z.powod.value }, b); }))) : null);
  };

  // ---------- automat ----------
  const automat = () => {
    if (!d.auto) return msg('Automat i złomowanie ruszą po imporcie pliku 103_kontrakty_automat.sql.');
    const a = d.auto;
    const z = { wlaczone: h('input', { type: 'checkbox', checked: a.wlaczone, style: 'width:auto' }), prog: h('input', { type: 'number', min: 0.05, max: 5, step: 0.05, value: a.prog }), rownolegle: h('input', { type: 'number', min: 1, max: 12, value: a.rownolegle }),
      dni: h('input', { type: 'number', min: 2, max: 3680, value: a.dni }), premia: h('input', { type: 'number', min: 0, max: 3, step: 0.05, value: a.premia }), na_koniec: h('input', { type: 'number', min: 0, max: 100, value: Math.round(a.na_koniec * 100) }),
      udzial_max: h('input', { type: 'number', min: 5, max: 100, value: Math.round(a.udzial_max * 100) }), powod: powod() };
    const planety = d.stocznie.map((s) => [s, h('input', { type: 'checkbox', checked: a.planety.includes(s), style: 'width:auto' })]);
    return h('div.karta',
      h('p', 'Gdy zapas durastali obniży cenę w stoczni, Imperium samo zleca tam budowę ISD i wykupuje nadwyżkę na kadłub. Na jednej planecie buduje jeden okręt naraz.'),
      a.nadwyzki.length ? tabela(['Stocznia', 'Zapas durastali', 'Spadek ceny', ''], a.nadwyzki.map((x) => wiersz(x.planeta, `${ile(x.zapas_t)} t`, `${ile(x.spadek, 2)} marży`, x.spadek >= a.prog ? 'nadwyżka' : 'poniżej progu'))) : h('p.slaby', 'Na rynkach wybranych stoczni nie ma teraz zapasu durastali.'),
      h('label.gen-check', { style: 'margin:12px 0' }, z.wlaczone, 'Imperium samo zleca budowę ISD'),
      h('div.siatka', pole('Nadwyżka: spadek ceny (marże)', z.prog), pole('Najwięcej kontraktów naraz (z twoimi)', z.rownolegle), pole('Czas budowy (dni świata)', z.dni), pole('Premia (marże towaru)', z.premia), pole('Część premii po etapie (%)', z.na_koniec), pole('Limit jednej firmy (%)', z.udzial_max)),
      h('div.gen-checki', { style: 'margin-bottom:12px' }, planety.map(([s, el]) => h('label.gen-check', el, s))),
      h('div.siatka', pole('Powód', z.powod)),
      btn('Zapisz zasady automatu', (e) => wyslij('mg_kontrakt_auto', { wlaczone: z.wlaczone.checked, prog: z.prog.value, rownolegle: z.rownolegle.value, dni: z.dni.value, premia: z.premia.value, na_koniec: z.na_koniec.value / 100, udzial_max: z.udzial_max.value / 100,
        planety: planety.filter(([, el]) => el.checked).map(([s]) => s), powod: z.powod.value }, e.currentTarget), '.glowny'));
  };

  // ---------- złomowanie Venatorów ----------
  const zlomowanie = () => {
    if (!d.auto) return null;
    const x = d.zlom;
    const z = { planeta: h('select', x.planety.map((p) => h('option', { value: p, selected: p === 'Ord Mantell' }, p))), sztuk: h('input', { type: 'number', min: 1, max: Math.max(1, x.czeka), value: 1 }),
      zlom_t: h('input', { type: 'number', min: 1000, value: x.zlom_t }), dni: h('input', { type: 'number', min: 1, max: 3680, value: 30 }), powod: powod() };
    const suma = h('p.slaby');
    const licz = () => { suma.textContent = `Na rynek trafi ${ile(z.sztuk.value * z.zlom_t.value)} t złomu, ok. ${ile(z.sztuk.value * z.zlom_t.value / Math.max(1, z.dni.value))} t na dobę.`; };
    for (const el of [z.sztuk, z.zlom_t, z.dni]) el.oninput = licz;
    licz();
    const stop = (r) => (e) => { const b = e.currentTarget, p = prompt('Przerwać rozbiórkę? Reszta złomu przepadnie, a Venator nie wróci na listę. Podaj powód (co najmniej 3 znaki):'); if (p) wyslij('mg_kontrakt_zlom_stop', { id: r.id, powod: p }, b); };
    const stan = { trwa: 'trwa', koniec: 'zakończone', przerwane: 'przerwane' };
    return h('div',
      h('h2', 'Złomowanie Venatorów'),
      h('p', 'Za każdego zleconego ISD Imperium wycofuje jednego Venatora. Na złomowanie czeka: ', h('b', String(x.czeka)), '.'),
      x.lista.length ? tabela(['Planeta', 'Venatory', 'Złom', 'Postęp', 'Cena złomu', ''], x.lista.map((r) => wiersz(r.planeta, String(r.sztuk), `${ile(r.zlom_t)} t`, `${stan[r.status]}, ${r.postep}%${r.status === 'trwa' ? `, do ${czasGry(r.do_s)}` : ''}`,
        r.status === 'trwa' ? `${ile(r.cena, 2)} kr/t (bez rozbiórki ${ile(r.cena_pelna, 2)})` : '', r.status === 'trwa' ? btn('Przerwij', stop(r)) : ''))) : null,
      x.czeka ? h('div.karta', h('div.siatka', pole('Planeta', z.planeta), pole(`Ile Venatorów (najwyżej ${x.czeka})`, z.sztuk), pole('Złom z jednego (t)', z.zlom_t), pole('Czas rozbiórki (dni świata)', z.dni), pole('Powód', z.powod)), suma,
        btn('Zleć złomowanie', (e) => wyslij('mg_kontrakt_zlomuj', { planeta: z.planeta.value, sztuk: z.sztuk.value, zlom_t: z.zlom_t.value, dni: z.dni.value, powod: z.powod.value }, e.currentTarget), '.glowny')) : null);
  };

  // ---------- nowy kontrakt ----------
  const n = { planeta: h('input', { value: d.stocznie.includes('Kuat') ? 'Kuat' : '', list: 'ktr-stocznie' }), typ: h('input', { value: TYPY[0], list: 'ktr-typy', maxlength: 120 }), seria: h('input', { type: 'number', min: 1, max: 100, value: 1 }),
    nazwy: h('textarea', { rows: 2, style: 'min-height:80px', placeholder: 'Po jednej w wierszu, np. Devastator' }), opis: h('textarea', { rows: 2, style: 'min-height:80px', maxlength: 1000, placeholder: 'Krótka wiadomość od Imperium dla przewoźników' }),
    dni: h('input', { type: 'number', min: 2, max: 3680, value: 60 }), premia: h('input', { type: 'number', min: 0, max: 3, step: 0.05, value: 0.5 }),
    na_koniec: h('input', { type: 'number', min: 0, max: 100, value: 30 }), udzial_max: h('input', { type: 'number', min: 5, max: 100, value: 50 }), dok: h('select'), powod: powod() };
  const doki = () => wyczysc(n.dok).append(h('option', { value: '' }, 'bez doku na mapie'), ...d.doki.filter((x) => x.planeta.toLowerCase() === n.planeta.value.trim().toLowerCase()).map((x) => h('option', { value: x.id }, x.opis)));
  let etapy = [];      // [{ nazwa, dni, pozycje: [{ towar, nazwa, lekkie, ilosc_t, cena, marza, zrodlo_cena, zrodla, dobowo_t }] }]
  let przewozy = null;
  const budowa = h('div'), bilans = h('div');

  const policz = () => {
    const premia = Number(n.premia.value) || 0, seria = Math.max(1, Number(n.seria.value) || 1);
    const s = { koszt: 0, premia: 0, zysk: 0, rynek: 0, t: 0, dni: 0 };
    for (const e of etapy) {
      s.dni += Number(e.dni) || 0;
      for (const p of e.pozycje) {
        const t = Number(p.ilosc_t) || 0, stawka = p.cena + premia * p.marza;
        s.koszt += t * stawka; s.premia += t * premia * p.marza; s.t += t;
        if (p.zrodlo_cena !== null) { s.zysk += t * (stawka - p.zrodlo_cena); s.rynek += t * (p.cena - p.zrodlo_cena); }
      }
    }
    const moce = przewozy?.doba_t ? s.t / przewozy.doba_t : 0;
    wyczysc(bilans).append(etapy.length ? h('div.karta',
      h('div', 'Jeden okręt: ', h('b', `${ile(s.t)} t w ${ile(s.dni, 1)} dni`), przewozy?.doba_t ? `, czyli ${ile(moce, 1)} dni pracy całej floty graczy (${ile(100 * moce / Math.max(1, s.dni))}% jej mocy).` : '.'),
      h('div', 'Imperium zapłaci: ', h('b', kr(s.koszt)), `, w tym premia ${kr(s.premia)}.`),
      h('div', 'Zysk firm przed kosztami statków: ', h('b', kr(s.zysk)), `, bez premii byłoby ${kr(s.rynek)}.`),
      seria > 1 ? h('div', `Cała seria (${seria}): ${kr(s.koszt * seria)}, zysk firm ${kr(s.zysk * seria)}, ${ile(s.dni * seria)} dni.`) : null,
      moce > s.dni ? msg('Flota graczy nie zdąży tego przewieźć w terminie.') : null) : '');
  };
  n.premia.oninput = policz; n.seria.oninput = policz;

  const rysujEtapy = () => {
    wyczysc(budowa).append(...etapy.map((e, nr) => {
      const nazwa = h('input', { value: e.nazwa, maxlength: 80, 'aria-label': 'Nazwa etapu', oninput: () => { e.nazwa = nazwa.value; } });
      const dni = h('input', { type: 'number', min: 0.5, step: 0.5, value: e.dni, oninput: () => { e.dni = dni.value; policz(); } });
      const nowy = h('select', { 'aria-label': 'Dodaj towar' }, d.towary.map((t) => h('option', { value: t.kod }, t.nazwa)));
      return h('div.karta', h('div.siatka', pole(`Etap ${nr + 1}`, nazwa), pole('Termin (dni świata)', dni)),
        e.pozycje.length ? tabela(['Towar', 'Ilość (t)', 'Cena rynku', 'Stawka', 'U źródła', 'Skąd', 'Małe statki', ''], e.pozycje.map((p) => {
          const stawka = h('span');
          const licz = () => { stawka.textContent = `${ile(p.cena + (Number(n.premia.value) || 0) * p.marza, 2)} kr/t`; policz(); };
          const ilosc = h('input', { type: 'number', min: 1, value: p.ilosc_t, style: 'width:150px', 'aria-label': `${p.nazwa}: ilość`, oninput: () => { p.ilosc_t = ilosc.value; licz(); } });
          licz();
          n.premia.addEventListener('input', licz);
          return wiersz(p.nazwa, ilosc, h('span', `${ile(p.cena, 2)} kr/t`, p.cena_teraz < p.cena ? h('div.slaby', `dziś ${ile(p.cena_teraz, 2)}`) : null), stawka, p.zrodlo_cena === null ? '—' : `${ile(p.zrodlo_cena, 2)} kr/t`,
            h('span', p.zrodla.join(', ') || 'brak producenta', p.dobowo_t ? h('div.slaby', `dają ok. ${ile(p.dobowo_t)} t na dobę bez zwyżki cen`) : null),
            h('input', { type: 'checkbox', checked: p.lekkie, 'aria-label': `${p.nazwa}: tylko małe statki`, onchange: (z) => { p.lekkie = z.target.checked; } }),
            btn('Usuń', () => { e.pozycje.splice(e.pozycje.indexOf(p), 1); rysujEtapy(); }));
        })) : h('p.slaby', 'Dodaj towar.'),
        h('div.rzad', nowy, btn('Dodaj towar', async () => {
          try { const x = await api('mg_kontrakt_towar', undefined, { planeta: n.planeta.value, towar: nowy.value }); e.pozycje.push({ ...x, lekkie: false, ilosc_t: Math.max(1, Math.round(0.2 * x.dobowo_t * (Number(e.dni) || 1))) }); rysujEtapy(); } catch (z) { blad(z); }
        }), btn('Usuń etap', () => { etapy.splice(nr, 1); rysujEtapy(); })));
    }), etapy.length ? btn('Dodaj etap', () => { etapy.push({ nazwa: 'Nowy etap', dni: 15, pozycje: [] }); rysujEtapy(); }) : '');
    policz();
  };
  const wylicz = async (z) => {
    const b = z.currentTarget;
    b.disabled = true;
    wyczysc(info);
    try {
      const w = await api('mg_kontrakt_wylicz', undefined, { planeta: n.planeta.value, dni: n.dni.value });
      n.planeta.value = w.planeta; doki();
      etapy = w.etapy; przewozy = w.przewozy;
      rysujEtapy();
      if (!etapy.length) blad(new Error('Ta planeta sama produkuje wszystkie materiały z szablonu. Dodaj etapy i towary ręcznie.'));
      if (!etapy.length) { etapy = [{ nazwa: 'Kadłub', dni: 15, pozycje: [] }]; rysujEtapy(); }
    } catch (e) { blad(e); }
    b.disabled = false;
  };
  n.planeta.onchange = () => { doki(); etapy = []; rysujEtapy(); }; // ceny dotyczą jednej planety, więc po zmianie trzeba policzyć od nowa
  doki();

  wyczysc(el).append(h('datalist', { id: 'ktr-stocznie' }, d.stocznie.map((s) => h('option', { value: s }))), h('datalist', { id: 'ktr-typy' }, TYPY.map((t) => h('option', { value: t }))),
    h('h2', 'Kontrakty Imperialne'), info,
    ...(d.kontrakty.length ? d.kontrakty.map(karta) : [h('p.slaby', 'Nie ma jeszcze żadnego kontraktu.')]),
    h('h2', 'Automat'), automat(), zlomowanie() || '',
    h('h2', 'Nasycone rynki'), h('p.slaby', 'Tu gracze dowieźli tyle, że cena spadła. Kontrakt na taki towar znowu daje im zarobek, bo towar z kontraktu nie trafia na rynek.'),
    d.nasycone.length ? tabela(['Planeta', 'Towar', 'Zapas', 'Spadek ceny', 'Cena dziś', 'Cena bez zapasu'], d.nasycone.map((x) => wiersz(`${x.planeta}${x.stocznia ? ' (stocznia)' : ''}`, x.towar, `${ile(x.zapas_t)} t`, `${ile(x.spadek, 2)} marży`, `${ile(x.cena, 2)} kr/t`, `${ile(x.cena_pelna, 2)} kr/t`))) : h('p.slaby', 'Żaden rynek nie jest teraz nasycony.'),
    h('h2', 'Własny kontrakt MG'),
    h('div.karta', h('div.siatka', pole('Planeta ze stocznią', n.planeta), pole('Typ okrętu', n.typ), pole('Ile okrętów po kolei', n.seria), pole('Czas budowy jednego (dni świata)', n.dni)),
      h('p.slaby', 'Dni świata: w instancji przy tempie x60 doba realna to 60 dni, więc tam lepiej zlecić serię.'),
      btn('Policz etapy', wylicz, '.glowny')),
    budowa, bilans,
    h('div.karta', h('div.siatka', pole('Premia (marże towaru)', n.premia), pole('Część premii po etapie w terminie (%)', n.na_koniec), pole('Limit jednej firmy w pierwszej połowie terminu (%)', n.udzial_max), pole('Dok na pierścieniu', n.dok), pole('Powód', n.powod)),
      h('div.siatka', pole('Nazwy okrętów', n.nazwy), pole('Opis dla graczy', n.opis)),
      btn('Ogłoś kontrakt', (z) => {
        if (!etapy.length) { blad(new Error('Najpierw policz etapy.')); return; }
        wyslij('mg_kontrakt_nowy', { planeta: n.planeta.value, typ: n.typ.value, nazwy: n.nazwy.value, opis: n.opis.value, seria: n.seria.value, stanowisko_id: n.dok.value, premia: n.premia.value, na_koniec: n.na_koniec.value / 100,
          udzial_max: n.udzial_max.value / 100, etapy: etapy.map((e) => ({ nazwa: e.nazwa, dni: e.dni, pozycje: e.pozycje.map((p) => ({ towar: p.towar, ilosc_t: p.ilosc_t, lekkie: p.lekkie })) })), powod: n.powod.value }, z.currentTarget);
      }, '.glowny')));
}
