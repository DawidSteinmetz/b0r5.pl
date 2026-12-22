// Zakłady graczy (Economy 2.0, api/zaklady.php): moje zakłady, karta zakładu, oferty NPC na planecie i w galaktyce.
// Jeden moduł dla karty planety na mapie (otwiera oferty planety) i aplikacji Firma (otwiera listę zakładów firmy).

import { h, wyczysc, czasGry, dwaKroki, jednorazowy } from '../rdzen/narzedzia.js';
import { api } from '../rdzen/api.js';
import { cenaJednostki, jednostkaTowaru, iloscTowaru } from '../rdzen/jednostki_towarow.js';
import { listaWydarzen } from './rynek_planety.js';

const liczba = (n, miejsca = 0) => Number(n || 0).toLocaleString('pl-PL', { maximumFractionDigits: miejsca });
const tony = (n) => `${liczba(n, Math.abs(n) < 100 ? 1 : 0)} t`;
const masa = (n) => (n < 0.1 ? `${liczba(n * 1000)} kg` : `${liczba(n, 2)} t`); // domieszki stopu w kilogramach
const procent = (u, miejsca = 0) => `${liczba(u * 100, miejsca)}%`;
function kr(n) {
  const a = Math.abs(n);
  if (a >= 1e9) return `${liczba(n / 1e9, 2)} mld kr`;
  if (a >= 1e6) return `${liczba(n / 1e6, 2)} mln kr`;
  return `${liczba(Math.round(n))} kr`;
}
const pelnaKwota = (n) => `${liczba(Math.round(n))} kr`;
const cena = (n, kod) => `${liczba(n, Math.abs(n) < 1000 ? 2 : 0)} ${cenaJednostki(kod)}`;
function lata(dni) {
  if (dni < 368) return `${liczba(dni)} dni`;
  const n = Math.round(dni / 36.8) / 10;
  return `${liczba(n, 1)} ${n % 1 ? 'roku' : n === 1 ? 'rok' : n % 10 > 1 && n % 10 < 5 && !(n > 11 && n < 15) ? 'lata' : 'lat'}`;
}
const ilosc = (z, n) => (z.towar === 'energia' ? `${liczba(n)} MW` : `${iloscTowaru(n, z.towar)} na dobę`);

const STATUSY = { budowa: 'w budowie', czynny: 'czynny', wyczerpany: 'złoże wyczerpane', npc: 'sprzedany', porzucony: 'porzucony' };
const GRUPY = { kopalnia: 'Kopalnie', wydobycie_gazu: 'Wydobycie gazu', huta: 'Huty', przetwornia: 'Rafinerie', fabryka: 'Fabryki', elektrownia: 'Elektrownie' };
const ZDARZENIA = { zakup: 'zakup', sprzedaz: 'sprzedaż', porzucenie: 'porzucenie', zajecie: 'zajęcie za dług', wyczerpany: 'złoże wyczerpane', mg: 'decyzja urzędowa', budowa: 'budowa', ulepszenie: 'ulepszenie', receptura: 'receptura' };

const wiersze = (...w) => h('table.tabela', w.filter(Boolean).map(([a, b]) => h('tr', h('th', a), h('td', b))));
const przycisk = (napis, onclick, klasa = '') => h(`button.przycisk.maly${klasa}`, { type: 'button', onclick }, napis);

// { firma } — zakłady jednej firmy; { planeta } — zacznij od ofert na tej planecie; pokazPlanete(nazwa) — przycisk „Pokaż na mapie”.
export function utworzZaklady({ firma = null, planeta = null } = {}) {
  const el = h('div.zaklady');
  let dane = null;          // odpowiedź „zaklady”
  let widok = planeta ? { co: 'oferty', planeta } : { co: 'moje' };
  let powrot = null;        // widok, z którego otwarto kartę zakładu albo oferty planety
  let kupujacy = firma;
  let numer = 0;            // spóźnione odpowiedzi odpadają
  const otwarte = new Set(); // rozwinięte grupy ofert zostają rozwinięte po odświeżeniu

  const komunikat = h('div', { 'aria-live': 'polite' });
  const tresc = h('div');
  const blad = (e) => { wyczysc(komunikat).append(h('div.komunikat.blad', e.message)); komunikat.scrollIntoView({ block: 'nearest' }); };
  const ok = (t) => { wyczysc(komunikat).append(h('div.komunikat.ok', t)); };

  function idz(w, zPowrotem = false) {
    powrot = zPowrotem ? widok : null;
    widok = w;
    wyczysc(komunikat);
    rysuj();
  }
  function pasek() {
    const zakl = (co, napis) => h('button' + (widok.co === co ? '.aktywna' : ''), { type: 'button', onclick: () => idz({ co }) }, napis);
    return h('div.zakladki', planeta ? h('button' + (widok.co === 'oferty' && widok.planeta === planeta ? '.aktywna' : ''), { type: 'button', onclick: () => idz({ co: 'oferty', planeta }) }, `Na sprzedaż: ${planeta}`) : null,
      zakl('moje', firma ? 'Zakłady firmy' : 'Moje zakłady'), zakl('szukaj', 'Kup zakład'));
  }

  async function rysuj() {
    const moj = ++numer;
    wyczysc(el).append(pasek(), komunikat, tresc);
    wyczysc(tresc).append(h('p.slaby', 'Pobieranie danych...'));
    try {
      const nowe = widok.co === 'moje' || !dane || dane.blokada ? await api('zaklady') : dane;
      if (moj !== numer) return;
      dane = nowe;
      if (!dane.gotowe) { wyczysc(tresc).append(h('div.pusto', dane.powod)); return; }
      const x = await { moje, oferty, szukaj, karta, budowa }[widok.co]();
      if (moj === numer) wyczysc(tresc).append(...(dane.blokada ? [blokada()] : []), x);
    } catch (e) {
      if (moj === numer) { wyczysc(tresc); blad(e); }
    }
  }

  // Księga nieotwarta: oferty widać, kupować nie można. MG otwiera ją stąd, bez szukania w panelu.
  function blokada() {
    return h('div.panel', h('p', dane.blokada),
      dane.mg ? [h('p.slaby.maly-tekst', 'Jesteś MG. Otwarcie przenosi salda, kredyty i stałe dochody tego świata do księgi i nie da się go cofnąć przyciskiem. Historia operacji zacznie się od nowa. Najpierw wyeksportuj bazę w phpMyAdmin.'),
        otworzKsiege()] : null);
  }
  const otworzKsiege = () => h('button.przycisk', { type: 'button', onclick: dwaKroki('Baza wyeksportowana? Otworzyć księgę?', async (e) => {
    const b = e.currentTarget || e.target;
    b.disabled = true;
    try { await api('mg_ksiega_otwarcie', { powod: 'Otwarcie księgi z okna Zakłady' }); dane = null; await rysuj(); ok('Księga otwarta. Można kupować zakłady.'); } catch (x) { b.disabled = false; blad(x); }
  }) }, 'Otwórz księgę tego świata');
  // W miejscu przycisku zakupu, gdy księga jest zamknięta: powód i, dla MG, rozwiązanie.
  const zamiastKupna = () => h('div', h('p.zle.maly-tekst', 'Nie można kupić: Bank Galaktyczny nie otworzył jeszcze ksiąg.'), dane.mg ? otworzKsiege() : h('p.slaby.maly-tekst', 'Spróbuj później.'));

  // ---------- moje zakłady ----------

  function moje() {
    const lista = dane.zaklady.filter((z) => !firma || z.firma === firma);
    const firmy = dane.firmy.filter((f) => !firma || f.id === firma);
    const suma = lista.reduce((s, z) => s + (z.srednio?.zysk || 0), 0);
    return h('div',
      firmy.map((f) => h('p.maly-tekst', h('b', f.nazwa), ` · saldo ${pelnaKwota(f.saldo)} · do wydania ${pelnaKwota(f.srodki)} (z kredytem)`,
        f.zalegle > 0 ? h('div.komunikat.blad', `Zaległości: ${pelnaKwota(f.zalegle)}. Po 3 dobach zakłady zwolnią do połowy mocy, po 10 staną, po 30 przejmie je syndyk. Wpłata na rachunek najpierw spłaca dług.`) : null)),
      firmy.length ? null : h('div.pusto', 'Zakłady kupuje firma, a ty żadnej nie prowadzisz. Załóż firmę transportową na mapie (Transport, Twoja firma).'),
      lista.length
        ? [h('p.slaby', `Zakłady: ${lista.length}. Średni zysk na dobę: ${kr(suma)}.`), h('div.karty', lista.map(kafelek))]
        : firmy.length ? h('div.panel', h('div.pusto', 'Firma nie ma jeszcze zakładów.'), h('div.rzad', { style: 'justify-content:center' }, h('button.przycisk', { type: 'button', onclick: () => idz({ co: 'szukaj' }) }, 'Kup kopalnię albo hutę'))) : null);
  }

  function kafelek(z) {
    return h('button.panel.ikona-aplikacji', { type: 'button', style: 'align-items:stretch;text-align:left', onclick: () => idz({ co: 'karta', id: z.id }, true) },
      h('b', z.nazwa),
      h('span.slaby.maly-tekst', `${z.planeta} · ${z.towar_nazwa}${!firma && dane.firmy.length > 1 ? ` · ${z.firma_nazwa}` : ''}`),
      h('span.maly-tekst', STATUSY[z.status], z.stan_opis ? h('span.zle', ` · ${z.stan_opis}`) : null),
      z.zloze > 0 ? h('span.slaby.maly-tekst', `Złoże: ${procent(z.zloze)}`) : null,
      z.status === 'budowa' ? null : z.srednio ? h('span.maly-tekst', h('div', ilosc(z, z.towar === 'energia' ? z.srednio.produkcja / 24 : z.srednio.produkcja)), h('div', `zysk ${kr(z.srednio.zysk)} na dobę`)) : h('span.slaby.maly-tekst', 'Pierwsze wyniki po najbliższym rozliczeniu.'));
  }

  // ---------- oferty ----------

  function wyborFirmy(firmy) {
    if (!firmy.length) return h('div.komunikat.blad', 'Zakłady kupuje firma, a ty żadnej nie prowadzisz. Załóż firmę transportową na mapie (Transport, Twoja firma).');
    if (!firmy.some((f) => f.id === kupujacy)) kupujacy = [...firmy].sort((a, b) => b.srodki - a.srodki)[0].id;
    const ile = h('span.slaby.maly-tekst');
    const opisz = () => { const f = firmy.find((x) => x.id === kupujacy); ile.textContent = ` Do wydania: ${pelnaKwota(f.srodki)} (saldo ${pelnaKwota(f.saldo)} i wolny kredyt)`; };
    opisz();
    if (firma || firmy.length === 1) return h('p', `Kupuje: ${firmy.find((f) => f.id === kupujacy).nazwa}.`, ile);
    return h('div.pole', h('label', 'Kupuje'), h('select', { onchange: (e) => { kupujacy = e.target.value; rysuj(); } }, firmy.map((f) => h('option', { value: f.id, selected: f.id === kupujacy }, f.nazwa))), ile);
  }

  const naSprzedaz = (firmy) => (firma ? firmy.filter((f) => f.id === firma) : firmy);

  async function oferty() {
    const d = await api('zaklad_oferty', undefined, { planeta: widok.planeta });
    const firmy = naSprzedaz(d.firmy);
    const grupy = new Map();
    for (const o of d.oferty) { const k = `${GRUPY[o.profil] || o.profil}: ${o.towar_nazwa}`; if (!grupy.has(k)) grupy.set(k, []); grupy.get(k).push(o); }
    const wybor = wyborFirmy(firmy);
    const srodki = firmy.find((f) => f.id === kupujacy)?.srodki ?? 0;
    const kolejnosc = Object.values(GRUPY);
    const nazwy = [...grupy.keys()].sort((a, b) => kolejnosc.indexOf(a.split(':')[0]) - kolejnosc.indexOf(b.split(':')[0]) || a.localeCompare(b, 'pl'));
    return h('div',
      h('div.rzad', h('h2.rozpycha', { style: 'margin:0' }, `Zakłady na sprzedaż: ${d.planeta}`), powrot ? przycisk('Wróć', () => idz(powrot), '.drugi') : null),
      wybor,
      d.rynek_otwarty ? null : h('div.komunikat.blad', 'Rynek na miejscu jest zamknięty. Zakład niczego tu teraz nie sprzeda.'),
      listaWydarzen(d.wydarzenia),
      nazwy.length ? h('div.rzad', przycisk('Zbuduj tu nowy zakład', () => idz({ co: 'budowa', planeta: d.planeta }, true), '.drugi'), h('span.slaby.maly-tekst', 'drożej, ale od zera i w wybranej wielkości')) : null,
      nazwy.length ? nazwy.map((n) => grupa(n, grupy.get(n), srodki, firmy.length > 0)) : h('div.pusto', 'Nic tu nie stoi na sprzedaż: planeta nie ma wydobycia ani przemysłu.'));
  }

  function grupa(nazwa, lista, srodki, moze) {
    const of = lista.filter((o) => o.stan === 'oferta').sort((a, b) => a.cena - b.cena);
    const zajete = lista.filter((o) => o.stan === 'zajete');
    const szukane = lista.filter((o) => o.stan === 'poszukiwania').length;
    return h('details', { style: 'margin:8px 0', open: otwarte.has(nazwa), ontoggle: (e) => { if (e.currentTarget.open) otwarte.add(nazwa); else otwarte.delete(nazwa); } },
      h('summary', h('b', nazwa), h('span.slaby.maly-tekst', of.length ? ` · ${of.length} na sprzedaż, od ${kr(of[0].cena)}` : ' · nic na sprzedaż')),
      of.map((o) => oferta(o, srodki, moze)),
      zajete.length ? h('p.slaby.maly-tekst', `Zajęte: ${zajete.map((o) => `${o.nazwa} (${o.firma}, ${procent(o.udzial, 1)})`).join(', ')}.`) : null,
      szukane ? h('p.slaby.maly-tekst', `Wyczerpane miejsca, trwają poszukiwania: ${szukane}.`) : null);
  }

  function oferta(o, srodki, moze, zPlaneta = false) {
    const stac = o.cena <= srodki;
    const ciasno = o.chlonnosc !== null && o.dobowa > o.chlonnosc;
    const nonce = jednorazowy();
    return h('div.panel', { style: 'margin:8px 0' },
      h('div.rzad', h('div.rozpycha', h('b', o.nazwa), h('div.slaby.maly-tekst', `${zPlaneta ? `${o.planeta} · ` : ''}${o.towar_nazwa} · poziom ${o.poziom} · ${procent(o.udzial, 1)} produkcji planety`)), h('b', pelnaKwota(o.cena))),
      wiersze(['Produkcja', ilosc(o, o.dobowa)],
        o.surowce_lista.length ? ['Zużywa na dobę', o.surowce_lista.map((s) => `${s.nazwa} ${tony(s.t_doba)}`).join(', ')] : null,
        o.dni_zloza !== null ? ['Złoże wystarczy na', lata(o.dni_zloza)] : null,
        ['Sprzedaż', `${kr(o.sprzedaz)} na dobę`], [o.zloze !== null ? 'Opłata wydobywcza' : 'Surowce', `−${kr(o.surowce)} na dobę`], ['Konserwacja, płace, prąd', `−${kr(o.stale)} na dobę`],
        ['Zysk', h('b', `${kr(o.dochod)} na dobę`)],
        o.dochod > 0 ? ['Zwrot', `${liczba(o.cena / o.dochod)} dni`] : null),
      h('p.slaby.maly-tekst', 'Wyliczenie przy pełnej mocy i dzisiejszych średnich cenach. Cena w chwili zakupu może być do 3% wyższa.',
        o.surowce_lista.length ? ` Po zakupie zostaw na rachunku co najmniej ${kr(o.surowce)}: tyle kosztują surowce na pierwszą dobę.` : ''),
      ciasno ? h('p.maly-tekst.zle', `Rynek na miejscu skupuje około ${tony(o.chlonnosc)} tego towaru na dobę, mniej niż zakład wytwarza. Część zostanie w magazynie albo pójdzie taniej.`) : null,
      h('div.rzad',
        dane.blokada ? zamiastKupna() : moze ? h('button.przycisk', { type: 'button', disabled: !stac, onclick: dwaKroki(`Na pewno za ${pelnaKwota(o.cena)}?`, () => kup(o, nonce)) }, 'Kup') : null,
        moze && !stac ? h('span.slaby.maly-tekst', `Brakuje ${pelnaKwota(o.cena - srodki)}.`) : null,
        zPlaneta ? przycisk(`Wszystko na ${o.planeta}`, () => idz({ co: 'oferty', planeta: o.planeta }, true), '.drugi') : null));
  }

  async function kup(o, nonce) {
    try {
      const r = await api('zaklad_kup', { klucz: o.klucz, firma: kupujacy, cena_max: Math.ceil(o.cena * 1.03), nonce }); // cena płynie z rynkiem, w szybkim świecie co chwilę
      dane = null;
      idz({ co: 'karta', id: r.id });
      ok(`Kupiono: ${o.nazwa}, za ${pelnaKwota(r.cena ?? o.cena)}. Zakład pracuje i sam sprzedaje na miejscu.`);
    } catch (e) {
      if (e.kod === 409) { dane = null; await rysuj(); } // oferta się zmieniła: pokaż aktualną
      blad(e);
    }
  }

  // ---------- budowa od zera ----------

  async function budowa() {
    const d = await api('zaklad_budowa', undefined, { planeta: widok.planeta });
    const firmy = naSprzedaz(d.firmy);
    const wybor = wyborFirmy(firmy);
    const srodki = firmy.find((f) => f.id === kupujacy)?.srodki ?? 0;
    const nonce = jednorazowy();
    const opis = h('div');
    const co = h('select', { onchange: () => pokaz() }, d.projekty.map((p) => h('option', { value: p.towar, selected: p.towar === widok.towar }, `${GRUPY[p.profil] || p.profil}: ${p.towar_nazwa}`)));
    const ile = h('input', { type: 'number', min: 0.1, max: 3, step: 0.1, value: 1, oninput: () => pokaz() });
    const pokaz = () => {
      const p = d.projekty.find((x) => x.towar === co.value), w = Number(ile.value);
      if (!p || !(w >= 0.1 && w <= 3)) { wyczysc(opis).append(h('p.slaby', 'Wielkość od 0,1 do 3.')); return; }
      const gotowka = Math.round(p.gotowka * w), koszt = Math.ceil(p.koszt * w), duzo = p.udzial * w > d.limit;
      wyczysc(opis).append(h('div', wiersze(['Produkcja', ilosc(p, p.dobowa * w)], ['Koszt', `${pelnaKwota(koszt)}, z tego od razu ${pelnaKwota(gotowka)}`],
        ['Materiały', p.materialy.map((m) => `${m.nazwa} ${tony(m.t * w)}`).join(', ')], ['Czas budowy', `${liczba(p.doby)} dni od zebrania materiałów`], ['Zysk po budowie', `${kr(p.dochod * w)} na dobę`]),
      h('p.slaby.maly-tekst', 'Materiały zakład kupi sam na rynku planety, a gdy ich brakuje, u hurtowników. Ceny mogą się do tego czasu zmienić.'),
      p.chlonnosc !== null && p.dobowa * w > p.chlonnosc ? h('p.maly-tekst.zle', `Rynek na miejscu skupuje około ${tony(p.chlonnosc)} tego towaru na dobę, mniej niż zakład wytworzy.`) : null,
      duzo ? h('p.maly-tekst.zle', `To więcej niż ${procent(d.limit)} produkcji planety, a tyle najwyżej może mieć jeden właściciel. Zmniejsz zakład.`) : null,
      dane.blokada ? zamiastKupna() : firmy.length ? h('button.przycisk', { type: 'button', disabled: duzo || gotowka > srodki, onclick: dwaKroki(`Na pewno zapłacić ${pelnaKwota(gotowka)}?`, async () => {
        try {
          const r = await api('zaklad_buduj', { planeta: d.planeta, towar: p.towar, wielkosc: w, firma: kupujacy, cena_max: Math.ceil(koszt * 1.02), nonce });
          dane = null; idz({ co: 'karta', id: r.id }); ok('Budowa zlecona. Najpierw zakład zbierze materiały.');
        } catch (e) { blad(e); }
      }) }, 'Zbuduj') : null,
      gotowka > srodki ? h('span.slaby.maly-tekst', ` Brakuje ${pelnaKwota(gotowka - srodki)}.`) : null));
    };
    pokaz();
    return h('div', h('div.rzad', h('h2.rozpycha', { style: 'margin:0' }, `Budowa: ${d.planeta}`), przycisk('Wróć', () => idz({ co: 'oferty', planeta: d.planeta }), '.drugi')), wybor,
      d.projekty.length ? [h('div.pole', h('label', 'Zakład'), co), h('div.pole', h('label', 'Wielkość (1 = typowy zakład)'), ile), opis] : h('div.pusto', 'Na tej planecie nie ma rynku, więc nie ma czego budować.'));
  }

  async function szukaj() {
    const rodzaje = new Map();
    for (const r of dane.rodzaje) { if (!rodzaje.has(r.profil_nazwa)) rodzaje.set(r.profil_nazwa, []); rodzaje.get(r.profil_nazwa).push(r); }
    const wybierz = h('select', { onchange: (e) => idz({ co: 'szukaj', towar: e.target.value }) }, h('option', { value: '' }, 'Co ma wytwarzać zakład?'),
      [...rodzaje].map(([n, l]) => h('optgroup', { label: n }, l.map((r) => h('option', { value: r.towar, selected: r.towar === widok.towar }, r.nazwa)))));
    const skroty = [['ruda_zelaza', 'Kopalnie rudy żelaza'], ['durastal', 'Huty durastali'], ['wegiel', 'Kopalnie węgla']].filter(([t]) => dane.rodzaje.some((r) => r.towar === t));
    const glowa = h('div', h('h2', 'Kup zakład'), h('div.pole', h('label', 'Towar'), wybierz),
      h('div.rzad', skroty.map(([t, n]) => przycisk(n, () => idz({ co: 'szukaj', towar: t }), widok.towar === t ? '' : '.drugi'))),
      h('p.slaby.maly-tekst', 'Wszystkie oferty jednej planety, także elektrownie, są na jej karcie na mapie: „Kopalnie i huty: kup”.'));
    if (!widok.towar) return glowa;
    const d = await api('zaklad_oferty', undefined, { towar: widok.towar });
    const firmy = naSprzedaz(d.firmy);
    const wybor = wyborFirmy(firmy);
    const srodki = firmy.find((f) => f.id === kupujacy)?.srodki ?? 0;
    return h('div', glowa, wybor, d.oferty.length ? [h('p.slaby', 'Najtańsze oferty na planetach o największej produkcji.'), d.oferty.map((o) => oferta(o, srodki, firmy.length > 0, true))] : h('div.pusto', 'Nikt nie sprzedaje teraz takiego zakładu.'));
  }

  // ---------- karta zakładu ----------

  async function karta() {
    const { zaklad: z } = await api('zaklad', undefined, { id: widok.id });
    const czynny = z.status === 'czynny';
    const zmien = async (pola, napis) => { try { await api('zaklad_ustaw', { id: z.id, ...pola }); dane = null; await rysuj(); ok(napis); } catch (e) { blad(e); } };
    const zmienZaklad = async (akcja, pola, napis) => { try { const r = await api(akcja, { id: z.id, ...pola }); dane = null; if (r.nowy) idz({ co: 'moje' }); else await rysuj(); ok(napis); } catch (e) { blad(e); } };
    const ptaszek = (k, napis) => h('label.zaklady-ptaszek', h('input', { type: 'checkbox', checked: !!z[k], onchange: (e) => zmien({ [k]: e.target.checked }, 'Zapisano.') }), napis);
    const moc = h('input', { type: 'number', min: 0, max: 100, step: 5, value: z.moc, style: 'width:90px' });
    const cenaMin = h('input', { type: 'number', min: 0, step: 'any', value: z.cena_min ?? '', placeholder: 'bez minimum', style: 'width:130px' });
    const nazwa = h('input', { value: z.nazwa, maxlength: 60 });
    const s = z.srednio;

    return h('div',
      h('div.rzad', h('div.rozpycha', h('h2', { style: 'margin:0' }, z.nazwa), h('div.slaby.maly-tekst', `${z.planeta} · ${z.towar_nazwa} · poziom ${z.poziom} · ${z.firma_nazwa}`)),
        przycisk('Wróć', () => idz(powrot || { co: 'moje' }), '.drugi')),
      h('p', STATUSY[z.status], z.stan_opis ? h('b.zle', `: ${z.stan_opis}`) : czynny ? ', pracuje' : ''),
      z.rynek_otwarty ? null : h('div.komunikat.blad', 'Rynek na miejscu jest zamknięty. Towar zostaje w magazynie.'),
      listaWydarzen(z.wydarzenia),
      z.status === 'wyczerpany' ? h('div.komunikat.blad', 'Złoże się skończyło. Za dozór płacisz dalej, a kupca na pustą kopalnię nie ma. Porzuć ją, gdy sprzedasz resztę magazynu.') : null,
      h('div.karty',
        h('div.panel', h('h3', 'Praca'), wiersze(
          ['Przy pełnej mocy', ilosc(z, z.dobowa)],
          z.receptura ? ['Receptura', z.receptura] : null,
          z.zamontowane?.length ? ['Ulepszenia', z.zamontowane.join(', ')] : null,
          z.zloze > 0 ? ['Złoże', `${procent(z.zloze, 1)}, na ${lata(z.dni_zloza)}`] : null,
          ['Załoga', `${liczba(z.personel)} osób`],
          z.towar === 'energia' ? null : ['Pobór prądu', `${liczba(z.energia_mw, 1)} MW`],
          ['Prąd dla przemysłu', z.zasilanie >= 0.99 ? 'wystarcza' : h('span.zle', `${procent(z.zasilanie)} potrzeb`)],
          ['Paliwo elektrowni planety', `na ${liczba(z.paliwo_dob)} dni`])),
        h('div.panel', h('h3', 'Wyniki na dobę'), s ? wiersze(['Sprzedaż', kr(s.przychod)], s.surowce ? ['Surowce', `−${kr(s.surowce)}`] : null, s.oplata ? ['Opłata wydobywcza', `−${kr(s.oplata)}`] : null, ['Konserwacja, płace, prąd', `−${kr(s.utrzymanie)}`],
          ['Zysk', h('b', kr(s.zysk))]) : h('p.slaby', 'Pierwsze wyniki po najbliższym rozliczeniu.'),
        z.prognoza ? h('p.slaby.maly-tekst', `Przy pełnej mocy i średnich cenach: ${kr(z.prognoza.dochod)} na dobę.`) : null,
        z.dni.length > 1 ? h('details.maly-tekst', h('summary', 'Wcześniejsze okresy'), h('table.tabela', h('tr', h('th', 'Od'), h('th', 'Produkcja'), h('th', 'Zysk')),
          [...z.dni].reverse().map((d) => h('tr', h('td', czasGry(d.od_s)), h('td', z.towar === 'energia' ? `${liczba(d.produkcja)} MWh` : tony(d.produkcja)), h('td', kr(d.zysk)))))) : null)),
      h('div.panel', h('h3', 'Magazyn'), h('div', { style: 'overflow-x:auto' }, h('table.tabela', h('tr', h('th', 'Towar'), h('th', 'Jest'), h('th', 'Cena na miejscu'), h('th', 'Ręcznie')), z.magazyn.map((m) => wierszMagazynu(z, m))))),
      dodatki(z, zmienZaklad),
      h('div.panel', h('h3', 'Sterowanie'),
        h('div.rzad', h('label', 'Moc (%) ', moc), przycisk('Ustaw', () => zmien({ moc: moc.value }, 'Zmieniono moc.')), z.moc > 0 ? przycisk('Zatrzymaj', () => zmien({ moc: 0 }, 'Zakład zatrzymany.'), '.drugi') : przycisk('Uruchom', () => zmien({ moc: 100 }, 'Zakład uruchomiony.'))),
        z.moc_limit < 100 ? h('p.zle.maly-tekst', `Nadzór przemysłowy ograniczył moc do ${z.moc_limit}%.`) : null,
        h('p.slaby.maly-tekst', 'Zatrzymany zakład też kosztuje: konserwację i postojowe dla załogi.'),
        z.towar === 'energia' ? null : [ptaszek('auto_sprzedaz', 'Sprzedawaj wyroby na rynku planety'), ptaszek('auto_npc', 'Nadwyżkę sprzedawaj taniej hurtownikom')],
        z.magazyn.some((m) => m.na_dobe) ? [ptaszek('auto_zakup', 'Kupuj surowce na rynku planety'), ptaszek('zakup_npc', 'Gdy zabraknie, kupuj drożej u hurtowników')] : null,
        z.towar === 'energia' ? null : h('div.rzad', h('label', `Nie sprzedawaj poniżej (${cenaJednostki(z.towar)}) `, cenaMin), przycisk('Zapisz', () => zmien({ cena_min: cenaMin.value === '' ? null : cenaMin.value }, 'Zapisano cenę minimalną.'))),
        h('div.rzad', h('label', 'Nazwa ', nazwa), przycisk('Zmień nazwę', () => zmien({ nazwa: nazwa.value }, 'Zmieniono nazwę.'), '.drugi'))),
      z.status === 'budowa' ? null : h('div.panel', h('h3', z.odkup > 0 ? 'Sprzedaż zakładu' : 'Porzucenie'),
        h('p', z.odkup > 0 ? `Miejscowi kupcy dają ${pelnaKwota(z.odkup)}. Towar z magazynu przepada, więc najpierw go sprzedaj.` : 'Nikt nie kupi tego zakładu. Porzucenie kończy opłaty za dozór.'),
        h('button.przycisk.zly', { type: 'button', onclick: dwaKroki(z.odkup > 0 ? `Na pewno sprzedać za ${pelnaKwota(z.odkup)}?` : 'Na pewno porzucić?', async () => {
          try { const r = await api('zaklad_sprzedaj', { id: z.id, nonce: jednorazowy() }); dane = null; idz({ co: 'moje' }); ok(r.kwota ? `Sprzedano za ${pelnaKwota(r.kwota)}.` : 'Kopalnia porzucona.'); } catch (e) { blad(e); }
        }) }, z.odkup > 0 ? 'Sprzedaj zakład' : 'Porzuć')),
      h('details.maly-tekst', h('summary', 'Historia zakładu'), h('ul.lista', z.historia.map((x) => h('li', `${czasGry(Number(x.czas_s))} · ${ZDARZENIA[x.zdarzenie] || x.zdarzenie}`, Number(x.kwota) ? ` · ${pelnaKwota(x.kwota)}` : '', x.opis ? ` · ${x.opis}` : '')))));
  }

  function wierszMagazynu(z, m) {
    const pole = h('input', { type: 'number', min: 0, step: m.towar === 'smigacze' ? 1 : 'any', value: m.strefa === 'wy' && m.t ? Math.floor(m.t * (m.towar === 'smigacze' ? 1 : 10)) / (m.towar === 'smigacze' ? 1 : 10) : '', placeholder: jednostkaTowaru(m.towar), style: 'width:100px', 'aria-label': `Ilość: ${m.nazwa}` });
    const handel = async (znak, npc = false) => {
      const ile = Number(pole.value);
      if (!(ile > 0)) return blad(new Error('Podaj ilość towaru.'));
      try {
        const r = await api('zaklad_handel', { id: z.id, towar: m.towar, ilosc: znak * ile, npc, nonce: jednorazowy() });
        dane = null;
        await rysuj();
        ok(`${znak > 0 ? 'Sprzedano' : 'Kupiono'} ${iloscTowaru(Math.abs(r.ilosc_t), m.towar)} za ${pelnaKwota(Math.abs(r.kwota))}.`);
      } catch (e) { blad(e); }
    };
    return h('tr',
      h('td', m.nazwa, h('div.slaby.maly-tekst', m.na_dobe ? `zużycie ${iloscTowaru(m.na_dobe, m.towar)} na dobę` : m.pojemnosc ? `mieści ${iloscTowaru(m.pojemnosc, m.towar)}` : 'reszta')),
      h('td', iloscTowaru(m.t, m.towar)),
      h('td.maly-tekst', m.na_dobe ? `kupno ${cena(m.cena_zakupu, m.towar)}` : `sprzedaż ${cena(m.cena_sprzedazy, m.towar)}`),
      h('td', h('div.rzad', pole, m.na_dobe ? przycisk('Kup', () => handel(-1)) : null, m.t > 0 ? przycisk('Sprzedaj', () => handel(1), m.na_dobe ? '.drugi' : '') : null,
        !m.na_dobe && m.t > 0 ? przycisk('Hurtownikom', () => handel(1, true), '.drugi') : null)));
  }

  // Budowa, ulepszenia i kolejka (SQL 093). Przed importem serwer ich nie podaje i karta wygląda jak w E5.
  function dodatki(z, wykonaj) {
    if (!z.rozwoj) return null;
    const b = z.budowa;
    return [
      b ? h('div.panel', h('h3', b.nazwa), b.koniec_s ? h('p', `Prace potrwają do ${czasGry(b.koniec_s)}.`) : [h('p', `Zakład zbiera materiały. Potem prace potrwają ${liczba(b.doby, 1)} dni.`),
        h('ul.lista', b.materialy.map((m) => h('li', `${m.nazwa}: ${tony(m.jest)} z ${tony(m.potrzeba)}`))),
        h('button.przycisk.maly.zly', { type: 'button', onclick: dwaKroki(`Zwrot ${pelnaKwota(b.zwrot)}. Anulować?`, () => wykonaj('zaklad_budowa_anuluj', {}, 'Budowa anulowana.')) }, 'Anuluj budowę')]) : null,
      z.receptury.length ? kolejka(z, wykonaj) : null,
      !b && z.ulepszenia.length ? h('div.panel', h('h3', 'Ulepszenia'), h('p.slaby.maly-tekst', 'Naraz trwa jedna przebudowa. Zakład pracuje w tym czasie normalnie.'),
        z.ulepszenia.map((u) => h('div.rzad', { style: 'margin:8px 0' }, h('div.rozpycha', h('b', u.nazwa), h('div.slaby.maly-tekst', `${u.opis}. Koszt ${pelnaKwota(u.koszt)}, z tego od razu ${pelnaKwota(u.gotowka)}, reszta to materiały. Czas: ${liczba(u.doby, 1)} dni.`), u.brak ? h('div.zle.maly-tekst', `${u.brak}.`) : null),
          u.brak ? null : h('button.przycisk.maly', { type: 'button', onclick: dwaKroki('Zlecić?', () => wykonaj('zaklad_ulepsz', { co: u.co, cena_max: u.koszt, nonce: jednorazowy() }, `Zlecono: ${u.nazwa}.`)) }, 'Zleć')))) : null];
  }

  function kolejka(z, wykonaj) {
    const lista = z.kolejka.map((k) => ({ receptura: k.receptura, nazwa: k.nazwa, ilosc: k.zostalo }));
    const zapisz = (l) => wykonaj('zaklad_kolejka', { lista: l.map((k) => ({ receptura: k.receptura, ilosc: k.ilosc })) }, 'Kolejka zmieniona.');
    const co = h('select', { 'aria-label': 'Receptura' }, z.receptury.map((r) => h('option', { value: r.kod }, r.nazwa)));
    const ile = h('input', { type: 'number', min: 0.1, step: 'any', placeholder: 'bez końca', style: 'width:120px', 'aria-label': 'Ilość w tonach' });
    const wlasna = z.receptury.find((r) => r.wlasna);
    return h('div.panel', h('h3', 'Produkcja'),
      h('ul.lista.maly-tekst', z.receptury.map((r) => h('li', h('b', r.nazwa), `: ${tony(r.t_doba)} na dobę; na 1 t: ${r.surowce.map((s) => `${s.nazwa} ${masa(s.na_tone)}`).join(', ')}`))),
      lista.length ? h('ol', lista.map((k, i) => h('li', `${k.nazwa}: ${k.ilosc === null ? 'bez końca' : `jeszcze ${tony(k.ilosc)}`} `, przycisk('Usuń', () => zapisz(lista.filter((_, j) => j !== i)), '.drugi')))) : null,
      h('p.slaby.maly-tekst', lista.some((k) => k.ilosc === null) ? 'Pozycja bez końca zatrzymuje dalsze.' : `${lista.length ? 'Po kolejce' : 'Kolejka jest pusta, więc'} zakład robi: ${wlasna?.nazwa || z.receptura}, bez końca.`),
      h('div.rzad', co, h('label', 'ile ton ', ile), przycisk('Dodaj do kolejki', () => zapisz([...lista, { receptura: co.value, ilosc: ile.value === '' ? null : Number(ile.value) }]))));
  }

  rysuj();
  return el;
}

// Przycisk na karcie planety: ta sama treść w oknie mapy.
export function przyciskZakladow(planeta, otworz) {
  return h('button.przycisk.maly', { type: 'button', style: 'display:block;width:100%;margin-top:8px', onclick: (e) => { e.stopPropagation(); otworz(utworzZaklady({ planeta }), planeta); } }, 'Kopalnie i huty: kup');
}
