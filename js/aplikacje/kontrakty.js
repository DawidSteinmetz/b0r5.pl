// Kontrakty Imperialne: budowa okrętów w stoczniach z materiałów, które dowożą firmy graczy (api/kontrakty.php).
// Lista do zakładki „Kontrakty” w panelu transportu i karta jednego kontraktu do okna na środku mapy (mapa_ttd.js).

import { h, czasGry, terazS } from '../rdzen/narzedzia.js';
import { cenaJednostki, iloscTowaru } from '../rdzen/jednostki_towarow.js';

const liczba = (n, miejsca = 0) => Number(n || 0).toLocaleString('pl-PL', { maximumFractionDigits: miejsca });
const cena = (n) => liczba(n, Math.abs(n) < 1000 ? 2 : 0);
const tony = (n) => `${liczba(n, n < 100 ? 1 : 0)} t`;
const kr = (n) => `${liczba(Math.round(n))} kr`;
const zostalo = (p) => Math.max(0, p.ilosc_t - p.dost_t);
export const biezacyEtap = (k) => k.etapy.find((e) => e.nr === k.etap) || k.etapy[0];

function ileCzasu(s) {
  const d = Math.floor(s / 86400), g = Math.floor((s % 86400) / 3600);
  return d >= 1 ? `${d} d${d < 10 && g ? ` ${g} h` : ''}` : g ? `${g} h` : `${Math.max(1, Math.round(s / 60))} min`;
}
function termin(e) {
  if (!e?.do_s) return '';
  const s = e.do_s - terazS();
  return s > 0 ? `zostało ${ileCzasu(s)}` : `po terminie o ${ileCzasu(-s)}`;
}
const pasek = (ile, klasa = '') => h('span.mapa-ttd-postep.kontrakt-pasek' + klasa, h('i', { style: `width:${Math.max(0, Math.min(100, ile * 100))}%` }));

// Pozycje, które trasa na planetę może teraz zapełnić: [{ kontrakt, etap, pozycja }]. ladownosc — statku, dla puli małych statków.
export function potrzebyPlanety(d, tenSam, ladownosc) {
  return (d?.kontrakty || []).filter((k) => k.status === 'otwarty' && tenSam(k.planeta)).flatMap((k) => {
    const etap = biezacyEtap(k);
    return etap.pozycje.filter((p) => zostalo(p) >= 0.1 && (!p.lekkie || (ladownosc > 0 && ladownosc <= d.lekki_t))).map((pozycja) => ({ kontrakt: k, etap, pozycja }));
  });
}

// Wiersz listy: okręt, planeta, postęp i termin etapu.
export function wierszKontraktu(k, otworz) {
  const e = biezacyEtap(k), gotowy = k.status === 'ukonczony';
  return h('button.mapa-ttd-wiersz' + (gotowy ? '' : '.stan-lot'), { type: 'button', onclick: (z) => { z.stopPropagation(); otworz(k); } },
    h('span.gora', h('b', k.okret), h('span.mapa-ttd-pigulka', gotowy ? 'gotowy' : `${k.postep}%`)),
    h('span.srodek', h('span', k.planeta), h('span.slaby', gotowy ? czasGry(k.koniec_s) : `${e.nazwa}, ${termin(e)}`)),
    gotowy ? null : pasek(k.postep / 100));
}

// Rozbiórka Venatorów: na planecie przybywa złomu, więc jest tańszy. Wiersz otwiera okno złomu na tej planecie.
const wierszZlomu = (r, otworz) => h('button.mapa-ttd-wiersz.stan-lot', { type: 'button', onclick: (z) => { z.stopPropagation(); otworz(r.planeta); } },
  h('span.gora', h('b', r.sztuk > 1 ? `Złomowanie ${r.sztuk} Venatorów` : 'Złomowanie Venatora'), h('span.mapa-ttd-pigulka', `${r.postep}%`)),
  h('span.srodek', h('span', r.planeta), h('span.slaby', `zostało ${ileCzasu(Math.max(0, r.do_s - terazS()))}`)),
  h('span.srodek', h('span.slaby', `złom ${cena(r.cena)} kr/t${r.cena < r.cena_pelna ? `, zwykle ${cena(r.cena_pelna)}` : ''}`)),
  pasek(r.postep / 100));

export function listaKontraktow(d, otworz, otworzZlom) {
  if (!d.gotowe) return h('p.slaby', d.powod);
  return h('div',
    d.kontrakty.length ? h('div.mapa-ttd-flota', [...d.kontrakty].sort((a, b) => (a.status === 'ukonczony') - (b.status === 'ukonczony')).map((k) => wierszKontraktu(k, otworz)))
      : h('p.slaby', 'Biuro Kontraktów Imperialnych nie ma teraz zamówień.'),
    d.zlomowanie?.length ? h('div', h('h3', { style: 'margin:16px 0 8px' }, 'Tańszy złom'), h('div.mapa-ttd-flota', d.zlomowanie.map((r) => wierszZlomu(r, otworzZlom)))) : null);
}

// Karta kontraktu. m: { dostarcz(k, p) albo null, skad(k, p), statki: [ładowność] }
export function kartaKontraktu(k, d, m) {
  const otwarty = k.status === 'otwarty', e = biezacyEtap(k);
  const osoby = (l) => h('ol.kontrakt-wykonawcy', l.slice(0, 10).map((x) => h('li' + (x.moja ? '.moja' : ''), h('span', x.firma), h('b', tony(x.t)))));
  const pozycja = (p, etap) => {
    const teraz = otwarty && etap.nr === k.etap, moje = p.moje.reduce((s, x) => ({ t: s.t + x.t, kr: s.kr + x.kr, czeka: s.czeka + x.czeka }), { t: 0, kr: 0, czeka: 0 });
    return h('div.kontrakt-pozycja',
      h('div.kontrakt-glowa', h('b', p.nazwa), p.lekkie ? h('span.mapa-ttd-pigulka', `statki do ${liczba(d.lekki_t)} t`) : null,
        h('span.kontrakt-ile', etap.koniec_s || etap.nr === k.etap ? `${liczba(p.dost_t, 1)} z ${iloscTowaru(p.ilosc_t, p.towar)}` : iloscTowaru(p.ilosc_t, p.towar))),
      etap.nr <= k.etap ? pasek(p.dost_t / p.ilosc_t) : null,
      p.stawka ? h('div.slaby', `Zapłata ${cena(p.stawka)} ${cenaJednostki(p.towar)}`, p.potem ? ` i ${cena(p.potem)} ${cenaJednostki(p.towar)} po etapie w terminie` : '') : null,
      moje.t > 0 ? h('div', `Twoje dostawy: ${iloscTowaru(moje.t, p.towar)}, zapłacono ${kr(moje.kr)}${moje.czeka ? `, czeka premia ${kr(moje.czeka)}` : ''}`) : null,
      teraz && zostalo(p) >= 0.1 ? h('div.rzad', m.dostarcz ? h('button.przycisk.maly', { type: 'button', onclick: () => m.dostarcz(k, p) }, 'Zaplanuj dostawę') : null,
        h('button.przycisk.maly.drugi', { type: 'button', onclick: () => m.skad(k, p) }, 'Skąd wziąć')) : null);
  };
  const stan = (x) => (x.koniec_s ? `gotowy ${czasGry(x.koniec_s)}${x.w_terminie ? ', w terminie' : ', po terminie'}` : otwarty && x.nr === k.etap ? termin(x) : `${liczba(x.dni, 1)} dni na dostawy`);
  return h('div.kontrakt',
    k.opis ? h('p', k.opis) : null,
    h('div.mapa-ttd-kafle.duze',
      h('div', h('small', 'Budowa'), h('b', `${k.postep}%`), h('span.slaby', k.seria > 1 ? `okręt ${k.sztuka} z ${k.seria}` : k.planeta)),
      otwarty ? h('div', h('small', 'Etap'), h('b', e.nazwa), h('span.slaby', `${k.etap} z ${k.etapy.length}`)) : h('div', h('small', 'Kontrakt'), h('b', k.status === 'ukonczony' ? 'ukończony' : 'zamknięty'), h('span.slaby', czasGry(k.koniec_s))),
      otwarty ? h('div', h('small', 'Termin etapu'), h('b' + (e.do_s < terazS() ? '.status-nieobecny' : ''), termin(e)), h('span.slaby', czasGry(e.do_s))) : null),
    otwarty ? h('div.mapa-ttd-uwaga.maly-tekst',
      h('div', 'Biuro Kontraktów Imperialnych płaci po każdym rozładunku.'),
      k.limit_do_s && k.limit_do_s > terazS() ? h('div', `Do ${czasGry(k.limit_do_s)} jedna firma może objąć najwyżej ${liczba(k.udzial_max * 100)}% każdej pozycji.`) : null,
      k.na_koniec > 0 ? h('div', 'Premia końcowa należy się za etapy oddane w terminie. Nadwyżkę przyjmuje rynek.') : h('div', 'Nadwyżkę przyjmuje rynek.')) : null,
    k.etapy.map((x) => h('details.kontrakt-etap', { open: otwarty && x.nr === k.etap },
      h('summary', h('b', `${x.nr}. ${x.nazwa}`), h('span.slaby', stan(x))), x.pozycje.map((p) => pozycja(p, x)))),
    k.wykonawcy.length ? h('div', h('h3', 'Wykonawcy'), osoby(k.wykonawcy)) : null,
    k.gotowe.filter((g) => g.nazwa !== k.okret).length ? h('div', h('h3', 'Ukończone okręty'), k.gotowe.filter((g) => g.nazwa !== k.okret).map((g) => h('details.kontrakt-etap', h('summary', h('b', g.nazwa), h('span.slaby', czasGry(g.koniec_s))), osoby(g.wykonawcy)))) : null);
}

// Ranking „Zbudowane ISD”: prestiż graczy u Imperium, a pod nim okręty od pierwszego (dane: ktr_prestiz w api/kontrakty.php).
export function rankingIsd(d) {
  if (!d) return h('p.slaby', 'Nie udało się wczytać listy okrętów. Spróbuj ponownie za chwilę.');
  if (!d.gotowe) return h('p.slaby', 'Biuro Kontraktów Imperialnych jest jeszcze zamknięte (kod 102).');
  if (!d.okrety.length) return h('p.slaby', 'Imperium nie zleciło jeszcze żadnego ISD.');
  const proc = (n) => `${liczba(n, 1)}%`;
  const kto = (x) => h('td', x.gracz || x.firmy.join(', '), x.gracz ? h('div.slaby.maly-tekst', x.firmy.join(', ')) : null);
  const tabela = (l, wynik) => h('table.tabela.mapa-ttd-ranking', l.map((x) => h('tr' + (x.moja ? '.moja' : ''), h('td.miejsce', `${x.miejsce}.`), kto(x), h('td.wartosc', wynik(x)))));
  const gotowe = d.okrety.filter((o) => o.stan === 'gotowy').length;
  return h('div.kontrakt',
    h('p.slaby.maly-tekst', 'Zasłużeni przy budowie Niszczycieli. Wkład 1 ISD odpowiada całemu okrętowi.'),
    d.gracze.length ? tabela(d.gracze, (x) => [`${liczba(x.udzial, 2)} ISD`, h('div.slaby.maly-tekst', x.okretow === 1 ? '1 okręt' : `okręty: ${x.okretow}`)]) : h('p.slaby', 'Nikt jeszcze nie dowiózł materiałów.'),
    h('div', h('h3', `Okręty (gotowe: ${gotowe} z ${d.okrety.length})`),
      h('div.kontrakt-lista', d.okrety.map((o) => h('details.kontrakt-etap', { open: o.stan === 'budowa' },
        h('summary', h('b', `${o.nr}. ${o.nazwa}`), h('span.kontrakt-ile', `${o.procent}%`), pasek(o.procent / 100),
          h('span.slaby.maly-tekst', o.planeta), h('span.slaby.maly-tekst', o.stan === 'gotowy' ? `gotowy ${czasGry(o.koniec_s)}` : o.stan === 'przerwany' ? 'budowa przerwana' : 'w budowie')),
        o.gracze.length ? tabela(o.gracze, (x) => proc(x.udzial)) : h('p.slaby.maly-tekst', 'Nikt jeszcze nie dowiózł materiałów.'),
        o.imperium >= 0.1 ? h('p.slaby.maly-tekst', `Skarb Imperium wykupił z rynku ${proc(o.imperium)}.`) : null)))));
}
