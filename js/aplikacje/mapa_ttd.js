// Transport galaktyczny na mapie (wątek „OPEN TTD”). Mechanika wspólna dla gry właściwej i instancji (czas świata z api).
// Na pasku mapy: Gospodarka (wykresy kołowe PKB planet), Transport i Linie. Dalej są dwa miejsca:
//   panel z lewej — stałe zakładki: Statki (jeden wiersz na statek), Firma, Kontrakty, Stocznia, Towary, Rankingi;
//   okno na środku — wybrany statek (co robi, zysk, kierunki, polecenia) albo projektant trasy w obie strony.
// Gość ma na pasku Towary i Ranking, telefon gracza — podgląd firmy i okno statku bez poleceń.
// Dane: api/ttd.php (PKB, statki, trasy) i api/publiczne.php (rynek planety).
//
// mapa.js przekazuje pomocników (m) i wpina: pasek do .mapa-gora, panel i okno obok paneli floty, rysuj(g) do warstwy
// statycznej, sekcjaPlanety(p) do karty planety, klikPlanety(p) przed zwykłym wyborem planety.

import { h, wyczysc, czasGry, terazS, zegarSwiata } from '../rdzen/narzedzia.js';
import { api } from '../rdzen/api.js';
import { cenaJednostki, jednostkaTowaru, iloscTowaru } from '../rdzen/jednostki_towarow.js';
import { rynekNaMiejscu } from './rynek_planety.js';
import { przyciskZakladow } from './zaklady.js';
import { utworzMagazyny } from './magazyny.js';
import { utworzPrzemyt } from './przemyt.js';
import { utworzDzialka } from './dzialka.js';
import { NAZWY_KATEGORII, utworzLicencje, przepisyPlanety } from './polityka.js';
import { utworzTowar } from './towar_planety.js';
import { listaKontraktow, wierszKontraktu, kartaKontraktu, potrzebyPlanety, rankingIsd } from './kontrakty.js';

// Kolory kategorii towarów (hologram: jasne barwy na ciemnym tle, rysowane addytywnie).
const KOLORY_KATEGORII = { surowiec: '#e0a83e', paliwo: '#ff6a4d', przemysl: '#4de2c9', zywnosc: '#86e05f', rolnictwo: '#c4ea6a',
  medycyna: '#ff7ad9', technika: '#6fa8ff', bron: '#ff4d6d', luksus: '#c08bff', przyprawy: '#ffd166',
  chemia: '#b6f23c', budownictwo: '#c9a27a', pojazdy: '#59c3ff', tekstylia: '#ff9fb5', kultura: '#f4f0a0' };
const ZAPAS_KOLOROW = ['#6fa8ff', '#c08bff', '#ffd166', '#9ef0ff', '#ff9f6e', '#a0ffa8'];
const nazwaKategorii = (k) => NAZWY_KATEGORII[k] || k;

const IKONY = {
  transport: '<path d="M4 30h26V14H4z"/><path d="M30 20h8l6 6v4H30"/><circle cx="13" cy="34" r="4"/><circle cx="36" cy="34" r="4"/>',
  gospodarka: '<circle cx="24" cy="24" r="15"/><path d="M24 24V9M24 24l13 8"/>',
  towary: '<rect x="8" y="18" width="14" height="14"/><rect x="26" y="18" width="14" height="14"/><rect x="17" y="6" width="14" height="12"/><path d="M6 40h36"/>',
  ranking: '<path d="M8 40V26h8v14M20 40V12h8v28M32 40V20h8v20"/>',
  firma: '<rect x="8" y="16" width="32" height="24" rx="2"/><path d="M18 16v-5h12v5M8 26h32"/>',
  linie: '<path d="M6 30c8-14 28-14 36 0"/><circle cx="6" cy="30" r="3"/><circle cx="24" cy="19" r="3"/><circle cx="42" cy="30" r="3"/>',
};
const ikona = (k) => { const s = h('span.mapa-ttd-ikona'); s.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${IKONY[k]}</svg>`; return s; };

const liczba = (n, miejsca = 0) => Number(n || 0).toLocaleString('pl-PL', { maximumFractionDigits: miejsca });
const cenaT = (n) => liczba(n, Math.abs(n) < 1000 ? 2 : 0); // kr/t: przy tanich towarach liczą się setne
const doSetnych = (n) => Math.floor(n * 100 + 1e-6) / 100;
const kr = (n) => `${liczba(Math.round(n))} kr`;
function tKrotko(t) {
  if (t >= 1e6) return `${liczba(t / 1e6, 1)} mln t/d`;
  if (t >= 1e3) return `${liczba(t / 1e3, 0)} tys. t/d`;
  return `${liczba(t)} t/d`;
}
// Rozwój planety od dostaw (0,05 → „+5%”); małe wartości z większą dokładnością, żeby było widać ruch.
const rozwojTxt = (r) => `+${liczba(r * 100, r < 0.01 ? 3 : 1)}%`;
function krKrotko(n) {
  const a = Math.abs(n);
  if (a >= 1e9) return `${liczba(n / 1e9, 1)} mld kr`;
  if (a >= 1e6) return `${liczba(n / 1e6, 1)} mln kr`;
  if (a >= 1e3) return `${liczba(n / 1e3, a < 1e5 ? 1 : 0)} tys. kr`;
  return kr(n);
}

// Czas trwania po polsku: „41 h 5 min”, „12 min”.
export const ileCzasu = (sek) => {
  const s = Math.max(0, Math.round(sek)), g = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60);
  return g ? `${g} h ${mm} min` : `${mm} min`;
};

// Gdzie jest statek trasy w chwili t (sekundy świata), jak w api/ttd.php: przed start_s — dolot (pusty, z miejsca postoju
// na A); potem cykl: załadunek na A → lot A → B → rozładunek na B → powrót pusty na A. Z ładunkiem powrotnym (s.powrot)
// zamiast pustego powrotu jest druga noga: załadunek na B → lot B → A → rozładunek na A.
// Zwraca: etap (dolot | zaladunek | lot | rozladunek | powrot), noga (0 — kurs A → B, 1 — powrót z ładunkiem), w_porcie,
// skad, dokad (nazwy; w porcie — ten port i następny), postep 0–1, pelny (ładunek na pokładzie), x, y (położenie na mapie),
// od i do (punkty odcinka — kierunek grota liczy rysowanie, już w osiach ekranu), stan („Leci na Kuat”),
// co i koniec_s („Przylot” i chwila świata), opis (jedno zdanie).
export function fazaStatku(s, t) {
  // Cudzy statek: serwer podaje sam port albo (słaby raport wywiadu) sam namiar, bez trasy.
  if (s.port) return { etap: 'port', noga: 0, w_porcie: true, postep: 0, x: s.x, y: s.y, od: null, do: null, stan: `Stoi w porcie na ${s.port}`, co: '', koniec_s: null };
  if (s.namiar_s) return { etap: 'namiar', noga: 0, w_porcie: false, postep: 0, x: s.x, y: s.y, od: { x: s.x, y: s.y }, do: { x: s.x + s.dx, y: s.y + s.dy }, stan: 'W locie', co: '', koniec_s: null };
  const W = s.powrot || null;
  const L = s.ladunek_s || 10800, U = s.rozladunek_s || L, F = s.lot_s || 1;
  const PL = W ? W.ladunek_s || 10800 : 0, PU = W ? W.rozladunek_s || 10800 : 0;
  const T = s.obieg_s || 2 * F + L + U + PL + PU;
  const A = { x: s.ax, y: s.ay, nazwa: s.a }, B = { x: s.bx, y: s.by, nazwa: s.b };
  const gotowe = (w) => ({ ...w, opis: `${w.stan} · ${w.co.toLowerCase()} za ${ileCzasu(w.koniec_s - t)}` });
  const wPorcie = (etap, noga, P, dalej, od, ile) => gotowe({ etap, noga, w_porcie: true, skad: P.nazwa, dokad: dalej.nazwa, postep: Math.min(1, (t - od) / Math.max(1, ile)),
    pelny: etap === 'rozladunek', x: P.x, y: P.y, od: null, do: null, stan: `${etap === 'zaladunek' ? 'Załadunek' : 'Rozładunek'} na ${P.nazwa}`,
    co: etap === 'zaladunek' ? 'Odlot' : 'Koniec rozładunku', koniec_s: od + ile });
  const lot = (etap, noga, Z, D, od, koniec) => {
    const f = Math.min(1, Math.max(0, (t - od) / Math.max(1, koniec - od)));
    return gotowe({ etap, noga, w_porcie: false, skad: Z.nazwa, dokad: D.nazwa, postep: f, pelny: etap === 'lot',
      x: Z.x + (D.x - Z.x) * f, y: Z.y + (D.y - Z.y) * f, od: Z, do: D,
      stan: `${{ lot: 'Leci', powrot: 'Wraca pusty', dolot: 'Leci po ładunek' }[etap]} na ${D.nazwa}`, co: 'Przylot', koniec_s: koniec });
  };
  // Fracht bez zapłaty (api/ttd.php): statek stoi z ładunkiem w porcie docelowym, póki odbiorcy nie zapłacą.
  if (s.czeka_zaplata || s.zatrzymaj_po === 'zaplata') {
    const noga = W && s.noga ? 1 : 0, P = noga ? A : B, dalej = noga ? B : A;
    return { etap: 'rozladunek', noga, w_porcie: true, skad: P.nazwa, dokad: dalej.nazwa, postep: 0, pelny: true, czeka_zaplata: true,
      x: P.x, y: P.y, od: null, do: null, stan: s.czeka_blokada ? `Blokada na ${P.nazwa}` : `Czeka na zapłatę na ${P.nazwa}`, co: '', koniec_s: null, czeka_blokada: !!s.czeka_blokada,
      opis: s.czeka_blokada ? `Czeka z ładunkiem na koniec blokady na ${P.nazwa}` : `Czeka na zapłatę na ${P.nazwa} — bez niej się nie rozładuje` };
  }
  if (t < s.start_s) {
    // Powrót pusty z B na A po rozliczonym kursie serwer zapisuje jak dolot (skąd, od kiedy).
    if (s.dolot_z && s.b && s.dolot_od_s && s.dolot_z.toLowerCase() === String(s.b).toLowerCase()) return lot('powrot', 0, B, A, s.dolot_od_s, s.start_s);
    // Dolot: znane miejsce wylotu (migracja 107) — statek leci po mapie; bez niego stoi przy A i czeka na start.
    if (s.dolot_x != null && s.dolot_od_s) return lot('dolot', 0, { x: s.dolot_x, y: s.dolot_y, nazwa: s.dolot_z }, A, s.dolot_od_s, s.start_s);
    return { ...lot('dolot', 0, { ...A, nazwa: s.dolot_z || null }, A, t, s.start_s), od: null, do: null };
  }
  const c = (t - s.start_s) % T, p0 = t - c; // p0 — początek bieżącego cyklu (start załadunku na A)
  if (c < L) return wPorcie('zaladunek', 0, A, B, p0, L);
  if (c < L + F) return lot('lot', 0, A, B, p0 + L, p0 + L + F);
  const b0 = L + F + U; // koniec rozładunku na B
  if (c < b0) return wPorcie('rozladunek', 0, B, A, p0 + L + F, U);
  if (!W) return lot('powrot', 0, B, A, p0 + b0, p0 + T);
  if (c < b0 + PL) return wPorcie('zaladunek', 1, B, A, p0 + b0, PL);
  if (c < b0 + PL + F) return lot('lot', 1, B, A, p0 + b0 + PL, p0 + b0 + PL + F);
  return wPorcie('rozladunek', 1, A, B, p0 + b0 + PL + F, PU);
}

// Ładunek na pokładzie w chwili t: { towar, tony, ilosc } (przy załadunku i rozładunku proporcjonalnie do postępu).
function ladunekNaPokladzie(tr, p) {
  const n = p.noga ? tr.powrot : tr;
  let czesc = p.czeka_zaplata ? 1 : { zaladunek: p.postep, lot: 1, rozladunek: 1 - p.postep }[p.etap] ?? 0;
  // Blokada piratów na początku rozładunku: przez godzinę ładownia pełna, rozładunek dopiero po niej.
  const x = tr.napad, t = terazS();
  if (p.etap === 'rozladunek' && x && x.noga === (p.noga ? 1 : 0) && x.przybycie_s <= t && x.koniec_s < p.koniec_s && p.koniec_s - x.koniec_s < 86400)
    czesc = Math.min(1, (p.koniec_s - t) / (p.koniec_s - x.koniec_s));
  return { towar: n.towar_nazwa, tony: Math.round(czesc * n.ilosc_t), ilosc: n.ilosc_t };
}

export function utworzTTD(m) {
  const gosc = !!m.ctx.gosc;
  // Telefon (zalogowany): wykresy PKB, podgląd firmy i okno statku, w nim zmiana trasy; nowe trasy, stocznia i reszta na komputerze.
  const telefonGracza = !!m.telefon && !gosc;
  const moznaZmieniac = !gosc && !telefonGracza;
  const moznaZmienicTrase = !gosc; // istniejąca trasa: także na telefonie
  let pkb = new Map();          // klucz planety → { planeta, doba_kr, kategorie }
  let maksPkb = 1;
  let kolejnoscKategorii = [];
  let wykresy = true;
  try { wykresy = localStorage.getItem('hololink.mapa.ttdWykresy') !== '0'; } catch { /* bez pamięci */ }
  let trasy = [];
  let bladRozliczen = null;    // błąd serwera przy rozliczaniu kursów (ttd_trasy) — pokazany na liście statków
  let statkiWLocie = [];        // aktywne trasy wszystkich firm (ttd_mapa)
  let napadyMapy = [];          // napady piratów z ostatnich dni (ttd_mapa): { planeta, x, y, ile, ostatni_s }
  let widok = null;             // otwarta zakładka panelu: statki | firma | stocznia | towary | ranking | podglad
  let trasyWidoczne = false;
  let filtrStatkow = 'wszystkie'; // wszystkie | trasa | stoja | uwaga
  let oknoStatek = null;        // { fid, sid } — statek w oknie na środku
  let historiaOtwarta = false;  // rozwinięte „Ostatnie kursy” w oknie statku
  let projekt = null;           // projektant trasy: { id, a, b, statek, status, tam, powrot } — tam i powrot: { towar, ilosc, tryb, oplata }, powrot null — wraca pusty
  let czekaNa = null;           // 'a' | 'b' — następny klik w planetę ustawia początek albo cel trasy
  let rysowanie = 0, zapytanie = 0; // numery ostatniego rysowania projektu i zapytania o czasy: spóźnione odpowiedzi odpadają
  let statki = null;
  let zakladkaFirmy = 'finanse';  // ostatnio wybrana zakładka karty firmy
  let statkiNaEkranie = [];      // [{ sx, sy, s }] — do kliknięcia w statek na mapie
  let stanFirm = null;          // odpowiedź ttd_firmy: firmy gracza, katalog statków, stocznie, kredyt
  let wyborPlanety = null;      // (planeta) => bool — następny klik w planetę (siedziba firmy, stocznia)
  let stoczniePokaz = false;
  let stoczniaWybrana = '';
  let stoczniaCaly = false;      // katalog: false — oferta wybranej stoczni, true — wszystkie statki
  let stoczniaTyp = '';          // filtr wielkości: lekki | sredni | ciezki
  let zakladkaRankingu = 'rozwoj', naDobeRankingu = true;
  let listaTowarow = null;
  let towarWybrany = null;      // { kod, nazwa, kategoria, planety: Map(klucz → { planeta, bilans, prod, zuz, cena }), maks }
  let kategoriaTowarow = '';
  let szukanyTowar = '';
  const rynki = new Map();      // nazwa planety → rynek z publiczne_planeta
  const kolor = (k) => KOLORY_KATEGORII[k] || ZAPAS_KOLOROW[Math.max(0, kolejnoscKategorii.indexOf(k)) % ZAPAS_KOLOROW.length];

  // ruch — samo odświeżenie statków i sald; gospodarka planet (ponad tysiąc wierszy) zmienia się powoli.
  async function wczytajPkb(ruch = false) {
    try {
      const d = await api('ttd_mapa', undefined, ruch && pkb.size ? { bez_planet: 1 } : undefined);
      if (d.planety) pkb = new Map(d.planety.map((p) => [m.norm(p.planeta), p]));
      statkiWLocie = d.statki || [];
      napadyMapy = d.napady || [];
      // Salda firm gracza (rozliczenie zaraz po rozładunku): odśwież rachunek w otwartym panelu.
      for (const [fid, saldo] of Object.entries(d.salda || {})) {
        const f = stanFirm?.firmy.find((x) => x.id === fid);
        if (f) f.saldo = saldo;
        for (const el of panel.querySelectorAll(`[data-saldo-firmy="${fid}"]`)) { el.textContent = krKrotko(saldo); el.classList.toggle('status-nieobecny', saldo < 0); }
      }
      // Skala od PKB bez rozwoju: bańka każdej planety (także największej) rośnie razem z jej gospodarką.
      maksPkb = Math.max(1, ...[...pkb.values()].map((p) => p.baza_kr || p.doba_kr));
      const suma = {};
      for (const p of pkb.values()) for (const [k, v] of Object.entries(p.kategorie)) suma[k] = (suma[k] || 0) + v;
      kolejnoscKategorii = Object.keys(suma).sort((a, b) => suma[b] - suma[a]);
      rysujLegende();
      m.odswiez();
    } catch { /* bez danych gospodarki — mapa bez wykresów */ }
  }
  async function wczytajTrasy() {
    if (gosc) return;
    try { const d = await api('ttd_trasy'); trasy = d.trasy || []; bladRozliczen = d.blad_rozliczen || null; m.odswiez(); } catch { trasy = []; }
  }
  async function rynek(nazwa) {
    if (!nazwa) return [];
    if (!rynki.has(nazwa)) rynki.set(nazwa, api('publiczne_planeta', undefined, { planeta: nazwa }).then((d) => d.rynek || []).catch(() => []));
    return rynki.get(nazwa);
  }

  // ---------- pasek i legenda ----------
  const legenda = h('div.mapa-ttd-legenda', { hidden: true });
  function rysujLegende() {
    if (towarWybrany) {
      legenda.hidden = false;
      wyczysc(legenda).append(h('b', towarWybrany.nazwa), h('span', h('i', { style: 'background:#4da6ff' }), 'nadwyżka'),
        h('span', h('i', { style: 'background:#ff4d5e' }), 'niedobór'), h('span.slaby', 'wielkość = tony na dobę'));
      return;
    }
    legenda.hidden = !wykresy || !kolejnoscKategorii.length;
    wyczysc(legenda).append(h('b', 'PKB planet'), ...kolejnoscKategorii.map((k) =>
      h('span', h('i', { style: `background:${kolor(k)}` }), nazwaKategorii(k))),
      h('span.slaby', 'wielkość koła = legalne PKB'));
  }
  const przycisk = (k, tekst, tytul, fn) => h('button.mapa-ttd-przycisk', { type: 'button', title: tytul, 'aria-label': tytul, onclick: fn }, ikona(k), h('span', tekst));
  const pGosp = przycisk('gospodarka', 'Gospodarka', 'Wykresy PKB planet (struktura według towarów)', () => {
    wykresy = !wykresy; pGosp.classList.toggle('wl', wykresy);
    try { localStorage.setItem('hololink.mapa.ttdWykresy', wykresy ? '1' : '0'); } catch { /* bez pamięci */ }
    rysujLegende(); m.odswiez();
  });
  pGosp.classList.toggle('wl', wykresy);
  // Transport: zakładka Statki; drugie kliknięcie zamyka panel.
  const pTransport = przycisk('transport', 'Transport', 'Twoje statki, trasy, firma, stocznia, towary i rankingi', () => (panel.hidden || !widok ? otworzStatki() : zamknijPanel()));
  const pTowary = przycisk('towary', 'Towary', 'Towary: gdzie nadwyżka, gdzie niedobór', () => otworzTowary());
  const pPodglad = przycisk('firma', 'Moja firma', 'Podgląd firmy: rachunek, wynik, statki', () => otworzPodglad());
  const waskiPanel = () => m.rozmiar()[0] < 760;
  const pasek = h('div.mapa-ttd',
    pGosp,
    telefonGracza ? pPodglad : null,
    moznaZmieniac ? pTransport : null,
    gosc ? pTowary : null,
    gosc ? przycisk('firma', 'Spółki', 'Spółki giełdy CDEX: branża, siedziba, kurs', () => otworzSpolki()) : null,
    gosc ? przycisk('ranking', 'Ranking', 'Ranking planet według PKB', () => m.otworzPubliczne('ranking')) : null,
    telefonGracza ? null : przycisk('linie', 'Linie', 'Linie pasażerskie i rozkłady', () => m.otworzPubliczne('linie')));

  // ---------- panel z lewej: jedno miejsce na cały transport, stałe zakładki u góry ----------
  const ZAKLADKI = [['statki', 'Statki', () => otworzStatki()], ['firma', 'Firma', () => otworzFirme()], ['kontrakty', 'Kontrakty', () => otworzKontrakty()], ['stocznia', 'Stocznia', () => otworzStocznie()],
    ['towary', 'Towary', () => otworzTowary()], ['ranking', 'Rankingi', () => otworzRanking()],
    ['spolki', 'Spółki', () => otworzSpolki()]];
  const panel = h('section.mapa-floty-panel.mapa-ttd-panel', { hidden: true });
  function zaznaczPasek() {
    pTransport.classList.toggle('wl', !!widok && widok !== 'podglad' && !gosc);
    pTowary.classList.toggle('wl', widok === 'towary');
    pPodglad.classList.toggle('wl', widok === 'podglad');
  }
  // Wspólne otwarcie widoku panelu: zakładka, warstwy mapy należące do widoku (stocznie, towar, linie tras).
  function otworzPanel(k, tytul, ...tresc) {
    widok = k;
    wyborPlanety = null;
    stoczniePokaz = k === 'stocznia';
    trasyWidoczne = k === 'statki' || k === 'podglad';
    if (k !== 'towary') towarWybrany = null;
    rysujLegende();
    zaznaczPasek();
    panel.hidden = false;
    m.schowajInne?.(panel);
    wyczysc(panel).append(
      h('div.mapa-publ-glowa', h('h2', tytul), h('button.mapa-publ-przycisk', { type: 'button', title: 'Zamknij', 'aria-label': 'Zamknij', onclick: zamknijPanel }, '×')),
      moznaZmieniac ? h('nav.mapa-ttd-nawigacja', { 'aria-label': 'Transport' }, ZAKLADKI.map(([kk, n, fn]) =>
        h('button' + (kk === k ? '.wl' : ''), { type: 'button', 'aria-current': kk === k ? 'page' : null, onclick: fn }, n))) : '',
      ...tresc.filter(Boolean));
    m.odswiez();
  }
  function zamknijPanel() {
    panel.hidden = true; widok = null; towarWybrany = null; wyborPlanety = null; stoczniePokaz = false; trasyWidoczne = false;
    zaznaczPasek(); rysujLegende(); m.odswiez();
  }

  const plus = (n) => `${n < 0 ? '−' : '+'}${krKrotko(Math.abs(n))}`;
  const klasaWyniku = (n) => (n < 0 ? '.status-nieobecny' : '.status-dostepny');
  const kafelek = (opis, wartosc, klasa = '', dopisek = '') => h('div', h('small', opis), h('b' + klasa, wartosc), dopisek ? h('span.slaby', dopisek) : null);
  const nazwaTrasy = (t) => `${t.a} ${t.powrot ? '⇄' : '→'} ${t.b}`;
  const trasyStatku = (fid, sid) => trasy.filter((t) => t.firma_id === fid && t.statek_id === sid);
  // Trasa, którą statek teraz obsługuje, a bez niej — ostatnio wstrzymana albo szkic.
  const glownaTrasa = (fid, sid) => {
    const l = trasyStatku(fid, sid);
    return l.find((t) => t.status === 'aktywna') || l.filter((t) => t.status === 'wstrzymana').pop() || l[l.length - 1] || null;
  };
  const wTrasie = (t) => !!t && t.status === 'aktywna' && !!t.start_s;
  const daneStatku = (fid, sid) => (statki || []).find((s) => s.firma_id === fid && s.id === sid) || null;
  // Komunikat, na który gracz powinien zareagować (reszta to zwykłe wiadomości o locie, kapitanie i zatrzymaniu na polecenie).
  // Blokada piratów, która czeka na rozkaz (api/ttd_piraci.php): ważniejsza od każdego komunikatu.
  const napadTrwa = (t) => !!t?.napad?.trwa && terazS() < t.napad.koniec_s;
  const problem = (t) => (napadTrwa(t) ? `Piraci zablokowali statek przy ${t.napad.planeta} i czekają na rozkaz.` : t?.komunikat && !/^(Dolot|Nowy kapitan|Kapitan |Statek prowadzi|Ostatni kurs|Statek wrócił na|Statek rozładował|Ładunek powrotny odwołany|(?:Powrót: )?Ładunek czeka w magazynie)/.test(t.komunikat) ? t.komunikat : null);
  // Średni zysk trasy na dobę z kursów ostatnich 7 dni, po utrzymaniu statku i pensji kapitana; null — brak kursów.
  function zyskDoba(t) {
    if (!t?.tydzien?.kursy || !t.obieg_s) return null;
    const okres = t.obieg_s / (t.powrot ? 2 : 1);
    const dni = Math.max(okres, Math.min(7 * 86400, terazS() - t.tydzien.od_s + okres)) / 86400;
    const st = daneStatku(t.firma_id, t.statek_id);
    return t.tydzien.wynik / dni - (st?.utrzymanie_kr_doba || 0) - (t.kapitan?.pensja_kr_doba || 0);
  }
  function stanStatku(t, p) {
    if (!t) return ['stoi', 'bez trasy'];
    if (!wTrasie(t)) return ['stoi', t.status === 'szkic' ? 'szkic trasy' : 'trasa wstrzymana'];
    if (napadTrwa(t)) return ['uwaga', 'piraci'];
    if (p.czeka_blokada) return ['uwaga', 'blokada'];
    if (p.czeka_zaplata) return ['uwaga', 'czeka na zapłatę'];
    return p.w_porcie ? ['port', p.etap === 'zaladunek' ? 'załadunek' : 'rozładunek'] : ['lot', p.pelny ? 'w drodze' : 'leci pusty'];
  }

  // ---------- zakładka Statki: jeden wiersz na statek, problemy na górze, klik otwiera okno statku ----------
  async function wczytajFlote() {
    const [, f, s] = await Promise.all([wczytajTrasy(), api('ttd_firmy'), api('ttd_statki')]);
    stanFirm = f;
    statki = s.statki || [];
  }

  function wierszStatku(f, s) {
    const t = glownaTrasa(f.id, s.id);
    const uwaga = problem(t);
    const zysk = wTrasie(t) ? zyskDoba(t) : null;
    const pigulka = h('span.mapa-ttd-pigulka'), kiedy = h('span'), ladunek = h('span.slaby'), pasek = h('i');
    const el = h('button.mapa-ttd-wiersz', { type: 'button', 'data-statek': `${f.id}|${s.id}`, onclick: () => otworzStatek(f.id, s.id) },
      h('span.gora', h('b', s.nazwa), pigulka),
      h('span.srodek', h('span', t ? nazwaTrasy(t) : `stoi${s.planeta ? ` na ${s.planeta}` : ''}`),
        zysk === null ? null : h('b' + (t.tryb === 'zaklad' || t.powrot?.tryb === 'zaklad' ? '' : klasaWyniku(zysk)), `${plus(zysk)}/d`)),
      wTrasie(t) ? h('span.mapa-ttd-postep', pasek) : null,
      wTrasie(t) ? h('span.srodek', kiedy, ladunek) : null,
      uwaga ? h('span.mapa-ttd-komunikat', uwaga) : null);
    const tik = () => {
      const p = wTrasie(t) ? fazaStatku(t, terazS()) : null;
      const [kod, tekst] = stanStatku(t, p);
      el.className = `mapa-ttd-wiersz stan-${uwaga ? 'uwaga' : kod}` + (oknoStatek?.fid === f.id && oknoStatek?.sid === s.id ? ' wybrany' : '');
      pigulka.textContent = tekst;
      if (!p) return;
      pasek.style.width = `${p.postep * 100}%`;
      kiedy.textContent = p.koniec_s ? `${p.co} za ${ileCzasu(p.koniec_s - terazS())}` : p.stan;
      const l = ladunekNaPokladzie(t, p);
      ladunek.textContent = l.tony > 0 ? `${l.towar} ${liczba(l.tony)} t` : 'pusty';
    };
    tik();
    return { el, tik, t, uwaga };
  }

  // Lista ze stanu w pamięci (po odczycie w tle rysuje się od nowa bez migania i z tym samym przewinięciem).
  function rysujListeStatkow(tresc) {
    wyczysc(tresc);
    if (bladRozliczen) tresc.append(h('div.komunikat.blad', `Izba rozliczeniowa nie zaksięgowała kursów: ${bladRozliczen}`));
    const firmy = stanFirm?.firmy || [];
    if (!firmy.length) {
      tresc.append(h('p.maly-tekst', 'Nie masz jeszcze firmy przewozowej.'),
        h('button.przycisk.maly', { type: 'button', onclick: () => otworzFirme() }, 'Załóż firmę'));
      return;
    }
    const wszystkie = firmy.flatMap((f) => f.flota.map((s) => ({ f, s, ...wierszStatku(f, s) })));
    const grupy = { wszystkie, trasa: wszystkie.filter((x) => wTrasie(x.t)), stoja: wszystkie.filter((x) => !wTrasie(x.t)), uwaga: wszystkie.filter((x) => x.uwaga) };
    if (!grupy[filtrStatkow]?.length) filtrStatkow = 'wszystkie';
    for (const f of firmy) {
      if (!f.flota.length && firmy.length > 1) continue;
      const tygodniowo = trasy.filter((t) => t.firma_id === f.id).reduce((x, t) => x + (t.tydzien?.wynik || 0), 0);
      tresc.append(h('div.mapa-ttd-firma',
        firmy.length > 1 ? h('b.mapa-ttd-firma-nazwa', f.nazwa) : null,
        h('div.mapa-ttd-kafle',
          h('div', h('small', 'Rachunek'), h('b' + (f.saldo < 0 ? '.status-nieobecny' : ''), { 'data-saldo-firmy': f.id }, krKrotko(f.saldo))),
          kafelek('Kursy, 7 dni', plus(tygodniowo), klasaWyniku(tygodniowo)),
          kafelek('W trasie', `${grupy.trasa.filter((x) => x.f === f).length} z ${f.flota.length}`))));
    }
    tresc.append(h('button.przycisk.mapa-ttd-nowa', { type: 'button', disabled: !wszystkie.length, onclick: () => otworzProjekt({}) }, '+ Nowa trasa'));
    if (!wszystkie.length) {
      tresc.append(h('p.maly-tekst', 'Firma nie ma jeszcze statków.'), h('button.przycisk.maly', { type: 'button', onclick: () => otworzStocznie() }, 'Kup pierwszy statek'));
      return;
    }
    if (grupy.trasa.length && grupy.stoja.length || grupy.uwaga.length) {
      tresc.append(h('div.mapa-ttd-chipy', [['wszystkie', 'Wszystkie'], ['trasa', 'W trasie'], ['stoja', 'Stoją'], ['uwaga', 'Do sprawdzenia']]
        .filter(([k]) => grupy[k].length).map(([k, n]) => h('button.mapa-ttd-chip' + (filtrStatkow === k ? '.wl' : ''),
          { type: 'button', onclick: () => { filtrStatkow = k; rysujListeStatkow(tresc); } }, `${n} · ${grupy[k].length}`))));
    }
    // Najpierw to, co wymaga reakcji, potem statki bez pracy, na końcu pracujące.
    const waga = (x) => (x.uwaga ? 0 : wTrasie(x.t) ? 2 : 1);
    const lista = [...grupy[filtrStatkow]].sort((a, b) => waga(a) - waga(b) || a.s.nazwa.localeCompare(b.s.nazwa, 'pl'));
    tresc.append(h('div.mapa-ttd-flota', lista.map((x) => x.el)));
    const bezStatku = trasy.filter((t) => !wszystkie.some((x) => x.f.id === t.firma_id && x.s.id === t.statek_id));
    if (bezStatku.length) {
      tresc.append(h('div.slaby.maly-tekst', { style: 'margin-top:10px' }, 'Trasy bez statku'),
        ...bezStatku.map((t) => h('div.rzad.maly-tekst', h('span.rozpycha', nazwaTrasy(t)), przyciskiTrasy(t))));
    }
    const zegar = setInterval(() => {
      if (!lista[0]?.el.isConnected) { clearInterval(zegar); return; }
      for (const x of lista) x.tik();
    }, 1000);
  }

  async function otworzStatki(komunikat) {
    if (gosc) return;
    const tresc = h('div', { 'data-ttd-statki': '1' }, h('p.slaby.maly-tekst', 'Łączenie ze statkami…'));
    otworzPanel('statki', 'Transport', komunikat ? h('div.komunikat.ok', komunikat) : null, tresc);
    try { await wczytajFlote(); } catch (e) { wyczysc(tresc).append(h('div.komunikat.blad', e.message)); return; }
    if (tresc.isConnected) { rysujListeStatkow(tresc); m.odswiez(); }
  }

  // Odczyt w tle: po rozliczeniu kursu (start cyklu, status, komunikat…) lista i okno statku rysują się od nowa.
  const podpisTras = () => JSON.stringify([bladRozliczen, trasy.map((t) => [t.id, t.kursow, t.start_s, t.noga, t.status, t.komunikat, t.zatrzymaj_po, t.obieg_s, t.nastepna])]);
  async function odswiezWidok() {
    const przed = podpisTras();
    await wczytajTrasy();
    if (podpisTras() !== przed) przerysuj();
  }
  function przerysuj() {
    const lista = widok === 'statki' && !panel.hidden ? panel.querySelector('[data-ttd-statki]') : null;
    if (lista && stanFirm) { const y = panel.scrollTop; rysujListeStatkow(lista); panel.scrollTop = y; }
    if (oknoStatek) { const y = okno.scrollTop; rysujOknoStatku(); okno.scrollTop = y; }
    m.odswiez();
  }

  // ---------- okno na środku mapy: statek, projektant trasy ----------
  const okno = h('section.mapa-ttd-okno', { hidden: true, role: 'dialog', 'aria-label': 'Transport', tabIndex: -1 });
  const naEsc = (e) => {
    if (!okno.isConnected) { document.removeEventListener('keydown', naEsc); return; }
    if (e.key !== 'Escape' || okno.hidden) return;
    if (czekaNa) { czekaNa = null; rysujProjekt(); } else zamknijOkno();
  };
  function zamknijOkno() {
    okno.hidden = true; okno.classList.remove('wybor');
    oknoStatek = null; projekt = null; czekaNa = null; rysowanie++;
    document.removeEventListener('keydown', naEsc);
    for (const x of panel.querySelectorAll('.mapa-ttd-wiersz.wybrany')) x.classList.remove('wybrany');
    m.odswiez();
  }
  function pokazOkno(...tresc) {
    const noweOkno = okno.hidden;
    okno.hidden = false; okno.classList.remove('wybor');
    wyczysc(okno).append(...tresc.filter(Boolean));
    document.removeEventListener('keydown', naEsc);
    document.addEventListener('keydown', naEsc);
    if (noweOkno) { okno.scrollTop = 0; okno.focus({ preventScroll: true }); }
  }
  // Kopalnie, huty i elektrownie planety (js/aplikacje/zaklady.js); na telefonie tak samo jak na komputerze.
  function oknoZakladow(el) {
    oknoStatek = null; projekt = null; czekaNa = null; rysowanie++;
    pokazOkno(h('div.mapa-ttd-okno-glowa', h('h2', 'Zakłady'), przyciskZamknij()), el);
    okno.scrollTop = 0;
  }
  // Magazyn firmy na planecie (js/aplikacje/magazyny.js): budowa, stan i wyprzedaż.
  const magazynFirmy = (f, planeta) => f?.magazyny?.find((x) => m.norm(x.planeta) === m.norm(planeta)) || null;
  function oknoMagazynu(planeta) {
    oknoStatek = null; projekt = null; czekaNa = null; rysowanie++;
    pokazOkno(h('div.mapa-ttd-okno-glowa', h('h2', `Magazyn: ${planeta}`), przyciskZamknij()),
      utworzMagazyny({ firmy: stanFirm?.firmy || [], planeta, poZmianie: (firmy) => { if (stanFirm) stanFirm.firmy = firmy; } }));
    okno.scrollTop = 0;
  }
  function przyciskMagazynu(planeta) {
    const stany = (stanFirm?.firmy || []).map((f) => magazynFirmy(f, planeta)).filter(Boolean);
    const suma = (k) => stany.reduce((s, x) => s + x[k], 0);
    return h('button.przycisk.maly.drugi', { type: 'button', style: 'display:block;width:100%;margin-top:6px', onclick: (e) => { e.stopPropagation(); oknoMagazynu(planeta); } },
      stany.length ? `Magazyn: ${liczba(suma('zajete_t'))} / ${liczba(suma('pojemnosc_t'))} t` : 'Zbuduj magazyn');
  }
  // Opcja trasy: ładunek, którego cena spadła poniżej ceny zakupu, zamiast na rynek idzie do magazynu firmy w porcie rozładunku.
  function magazynTrasy(t, f, zmiany) {
    const porty = [[t.tryb, t.b], ...(t.powrot ? [[t.powrot.tryb, t.a]] : [])].filter(([tryb]) => tryb !== 'fracht').map(([, p]) => p);
    if (!f?.magazyny || !porty.length || (!zmiany && !t.magazyn_strata)) return null;
    return [h('dt', 'Strata'), h('dd',
      zmiany ? h('label.mapa-ttd-ochrona', h('input', { type: 'checkbox', checked: t.magazyn_strata, onchange: (e) => polecenie('ttd_trasa_magazyn', { id: t.id, wl: e.target.checked ? 1 : 0 }) }),
        h('span', 'Gdy cena spadnie, składaj towar w magazynie'))
        : h('div', 'Gdy cena spadnie, towar idzie do magazynu.'),
      t.magazyn_strata ? porty.map((p) => {
        const x = magazynFirmy(f, p);
        return h('div', h('span.slaby', `${p}: `), x ? `${liczba(x.zajete_t)} / ${liczba(x.pojemnosc_t)} t` : h('span.status-nieobecny', 'brak magazynu'),
          zmiany ? [' ', h('button.mapa-ttd-chip', { type: 'button', onclick: () => oknoMagazynu(p) }, x ? 'Otwórz' : 'Zbuduj magazyn')] : null);
      }) : null)];
  }
  // Towar na wybranej planecie (js/aplikacje/towar_planety.js): ceny, źródła, odbiorcy, opłacalność — dane publiczne.
  function oknoTowaru(planeta, towar) {
    oknoStatek = null; projekt = null; czekaNa = null; rysowanie++;
    const tytul = h('h2', 'Towar');
    pokazOkno(h('div.mapa-ttd-okno-glowa', tytul, przyciskZamknij()), utworzTowar({ planeta, towar, wspolrzedne: (n) => m.planeta(n), doPlanety: (n) => m.doPlanety?.(n),
      trasa: moznaZmieniac ? (p) => otworzProjekt(p) : null, tytul: (t) => { tytul.textContent = t; okno.scrollTop = 0; } }));
    okno.scrollTop = 0;
  }
  // Kontrakty Imperialne (js/aplikacje/kontrakty.js): lista w panelu, jeden kontrakt w oknie na środku; pamięć na minutę.
  let kontraktyPamiec = null;
  async function wczytajKontrakty(odNowa = false) {
    if (odNowa || !kontraktyPamiec || Date.now() - kontraktyPamiec.czas > 60000) kontraktyPamiec = { czas: Date.now(), dane: await api('kontrakty') };
    return kontraktyPamiec.dane;
  }
  async function otworzKontrakty() {
    const tresc = h('div', h('p.slaby.maly-tekst', 'Łączenie z biurem kontraktów…'));
    otworzPanel('kontrakty', 'Transport', tresc);
    try { wyczysc(tresc).append(listaKontraktow(await wczytajKontrakty(true), oknoKontraktu, (planeta) => oknoTowaru(planeta, 'zlom_przemyslowy'))); } catch (e) { wyczysc(tresc).append(h('div.komunikat.blad', e.message)); }
  }
  function oknoKontraktu(k) {
    oknoStatek = null; projekt = null; czekaNa = null; rysowanie++;
    pokazOkno(h('div.mapa-ttd-okno-glowa', h('div', h('h2', k.okret), h('span.slaby', `Kontrakt Imperialny, ${k.planeta}`)),
      h('button.przycisk.maly.drugi', { type: 'button', onclick: () => m.doPlanety?.(k.planeta) }, 'Pokaż planetę'), przyciskZamknij()),
      kartaKontraktu(k, kontraktyPamiec.dane, {
        dostarcz: moznaZmieniac ? (kk, p) => otworzProjekt({ b: kk.planeta, naKontrakt: p.towar }) : null,
        skad: (kk, p) => oknoTowaru(kk.planeta, p.towar) }));
    okno.scrollTop = 0;
  }
  const przyciskZamknij = () => h('button.mapa-publ-przycisk', { type: 'button', title: 'Zamknij (Esc)', 'aria-label': 'Zamknij', onclick: zamknijOkno }, '×');
  const bladOkna = (e) => { const el = okno.querySelector('[data-ttd-blad]'); if (el) { wyczysc(el).append(h('div.komunikat.blad', e.message)); el.scrollIntoView({ block: 'nearest' }); } };

  // Polecenie dla trasy: serwer odsyła listę tras, a lista i okno rysują się z nowym stanem.
  async function polecenie(akcja, dane) {
    try {
      trasy = (await api(akcja, dane)).trasy || [];
      stanFirm = await api('ttd_firmy');
      wczytajPkb();
      przerysuj();
    } catch (e) { if (okno.hidden) alert(e.message); else bladOkna(e); }
  }
  const edytuj = (t, zPowrotem = false) => {
    const x = t.nastepna || t; // zaplanowaną zmianę poprawia się dalej od niej
    otworzProjekt({ id: t.id, a: x.a, b: x.b, statek: `${t.firma_id}|${t.statek_id}`, status: t.status,
      tam: { towar: x.towar, ilosc: x.ilosc_t, tryb: x.tryb, oplata: x.oplata_kr_t, wlasny: !!x.z_zakladu },
      powrot: x.powrot ? { towar: x.powrot.towar, ilosc: x.powrot.ilosc_t, tryb: x.powrot.tryb, oplata: x.powrot.oplata_kr_t, wlasny: !!x.powrot.z_zakladu } : zPowrotem ? pustaNoga() : null });
  };
  // Gdzie i kiedy statek skończy to, co robi teraz, zanim przejdzie na inną trasę.
  const koniecPracy = (t) => {
    if (t.czeka_blokada) return 'po zniesieniu blokady';
    if (t.zatrzymaj_po === 'zaplata') return `gdy odbiorcy na ${t.noga ? t.a : t.b} zapłacą za ładunek`;
    if (!t.noga && terazS() < t.start_s) return `po przylocie na ${t.a}`;
    return `po rozładunku na ${t.noga ? t.a : t.b}`;
  };
  const usunTrase = (t) => { if (confirm(`Usunąć trasę ${nazwaTrasy(t)}? Historia jej kursów zniknie.`)) polecenie('ttd_trasa_usun', { id: t.id }); };
  const przyciskiTrasy = (t) => [
    h('button.przycisk.maly.drugi', { type: 'button', onclick: () => edytuj(t) }, 'Zmień'),
    h('button.przycisk.maly.zly', { type: 'button', onclick: () => usunTrase(t) }, 'Usuń')];

  function otworzStatek(fid, sid) {
    projekt = null; czekaNa = null; rysowanie++;
    oknoStatek = { fid, sid };
    for (const x of panel.querySelectorAll('.mapa-ttd-wiersz')) x.classList.toggle('wybrany', x.dataset.statek === `${fid}|${sid}`);
    const gotowe = stanFirm && statki;
    if (gotowe) rysujOknoStatku();
    else pokazOkno(h('div.mapa-ttd-okno-glowa', h('h2', 'Statek'), przyciskZamknij()), h('p.slaby', 'Łączenie ze statkiem…'));
    m.odswiez();
    // Świeży stan z serwera (kapitan, rachunek, kursy) — także gdy okno pokazało już dane z pamięci.
    const moj = oknoStatek;
    wczytajFlote().then(() => { if (oknoStatek === moj) przerysuj(); })
      .catch((e) => { if (oknoStatek === moj && !gotowe) wyczysc(okno).append(h('div.mapa-ttd-okno-glowa', h('h2', 'Statek'), przyciskZamknij()), h('div.komunikat.blad', e.message)); });
  }

  // Ceny i czasy trasy z serwera (zapasy rynków i Negocjacje kapitana, jak przy rozliczeniu); pamięć na minutę.
  const pamiecKursu = new Map();
  // Surowce, które przyjmą zakłady firm gracza: [{ firma_id, planeta, nazwa, towar, na_dobe, jest_t, miejsce_t }]; pamięć na minutę.
  // Wyroby, które wydadzą na statek: [{ firma_id, planeta, nazwa, towar, na_dobe, jest_t, towar_nazwa, kategoria, cena_kr_t }].
  let zakladyPamiec = null;
  async function wczytajZaklady() {
    if (zakladyPamiec && Date.now() - zakladyPamiec.czas < 60000) return zakladyPamiec;
    try { const d = await api('ttd_zaklady'); zakladyPamiec = { czas: Date.now(), odbiorcy: d.zaklady || [], dostawcy: d.wydaja || [], spis: d.spis || [], braki: d.braki || [],
      blad: d.spis ? '' : 'spis jest nieaktualny.' }; }
    catch (e) { return { odbiorcy: [], dostawcy: [], spis: [], braki: [], ...zakladyPamiec, blad: e.message || 'brak łączności' }; }
    return zakladyPamiec;
  }
  const TRYB = { handel: 'handel własny', fracht: 'fracht', zaklad: 'do twojego zakładu', kontrakt: 'kontrakt Imperialny' };
  // Dostawa do zakładu nie ma zysku, tylko porównanie z kupnem tego samego na miejscu; towar z zakładu: ze sprzedażą bez wożenia.
  const taniejTekst = (n, kr) => (n.tryb === 'zaklad' ? (kr < 0 ? 'Drożej niż na miejscu: ' : 'Taniej niż na miejscu: ')
    : n.wlasny && n.tryb !== 'fracht' ? (kr < 0 ? 'Strata wobec sprzedaży przy zakładzie: ' : 'Zysk ponad sprzedaż przy zakładzie: ') : null);
  function parametryKursu(t) {
    return { skad: t.a, dokad: t.b, towar: t.towar, ilosc: String(t.ilosc_t), tryb: t.tryb, firma_id: t.firma_id, statek_id: t.statek_id,
      p_towar: t.powrot?.towar || '', p_ilosc: String(t.powrot?.ilosc_t || 0), p_tryb: t.powrot?.tryb || '',
      ...(t.z_zakladu ? { z_zakladu: '1' } : {}), ...(t.powrot?.z_zakladu ? { p_z_zakladu: '1' } : {}) };
  }
  function dajKurs(par) {
    const klucz = JSON.stringify(par), teraz = Date.now();
    const x = pamiecKursu.get(klucz);
    if (x && teraz - x.czas < 60000) return x.dane;
    if (pamiecKursu.size > 40) pamiecKursu.clear();
    const dane = api('ttd_czas_kursu', undefined, par);
    pamiecKursu.set(klucz, { czas: teraz, dane });
    dane.catch(() => pamiecKursu.delete(klucz));
    return dane;
  }
  // Wynik jednego kursu przy danych cenach: { zysk, maks } — fracht powyżej maks. stawki nie zostanie zapłacony (zysk null).
  function wynikNogi(n, ceny) {
    if (!ceny) return { zysk: null, maks: null };
    const imp = n.ilosc * ((ceny.polityka?.dotacja_kr_t || 0) - (ceny.polityka?.clo_kr_t || 0)); // cła i dotacje
    // Kontrakt: tyle ton, ile etap jeszcze przyjmie, po stawce kontraktu; reszta po cenie rynku.
    const doKontraktu = n.tryb === 'kontrakt' ? Math.min(n.ilosc, ceny.kontrakt?.wolne_t || 0) : 0;
    if (n.tryb !== 'fracht') return { zysk: n.ilosc * (ceny.b - ceny.a) + (doKontraktu ? doKontraktu * (ceny.kontrakt.stawka - ceny.b) : 0) + imp, maks: ceny.maks };
    return { zysk: n.oplata <= ceny.maks ? n.ilosc * n.oplata + imp : null, maks: ceny.maks };
  }
  // Cła, dotacje, licencje i blokady na nodze: każda informacja w osobnej linii.
  const przepisyNogi = (n, ceny) => {
    const p = ceny?.polityka;
    if (!p) return null;
    return [p.clo_kr_t ? h('div', `Cło: ${plus(-n.ilosc * p.clo_kr_t)}`) : null,
      p.dotacja_kr_t ? h('div', `Dotacja: do ${plus(n.ilosc * p.dotacja_kr_t)}`) : null,
      p.licencja ? h('div.status-nieobecny', `Brak licencji: ${p.licencja}`) : null,
      p.blokady.map((b) => h('div.status-nieobecny', `Blokada: ${b.planeta} do ${czasGry(b.do_s)}`))];
  };
  const cenyKontraktu = (n, ceny) => {
    const u = cenaJednostki(n.towar);
    return `${n.wlasny ? 'z twojego zakładu, wart' : 'kupno'} ${cenaT(ceny.a)} ${u} → ` + (!ceny.kontrakt
      ? `rynek ${cenaT(ceny.b)} ${u}${'kontrakt' in ceny ? '; kontrakt nie przyjmie teraz więcej od twojej firmy' : ''}`
      : `kontrakt ${cenaT(ceny.kontrakt.stawka)} ${u}${ceny.kontrakt.potem ? ` i ${cenaT(ceny.kontrakt.potem)} ${u} po etapie w terminie` : ''}`
        + (ceny.kontrakt.wolne_t < n.ilosc ? `; przyjmie ${iloscTowaru(ceny.kontrakt.wolne_t, n.towar)}, reszta na rynek po ${cenaT(ceny.b)} ${u}` : ''));
  };
  const cenyTekst = (n, ceny) => {
    const u = cenaJednostki(n.towar);
    return ceny && n.tryb === 'kontrakt' ? cenyKontraktu(n, ceny) : !ceny ? (n.tryb === 'fracht' ? `stawka ${cenaT(n.oplata)} ${u}` : 'brak cen rynku') : n.tryb === 'fracht'
      ? `stawka ${cenaT(n.oplata)} ${u} · płacą do ${cenaT(ceny.maks)} ${u}`
      : `${n.wlasny ? 'z twojego zakładu, wart' : 'kupno'} ${cenaT(ceny.a)} → ${n.tryb === 'zaklad' ? 'cena na miejscu' : 'sprzedaż'} ${cenaT(ceny.b)} ${u}`;
  };
  // Średnie ceny ładunku: połowa ładunku przesuwa cenę o 0,5 marży na każdą głębokość rynku (api/ttd.php, ttd_cena).
  const cenyBazowe = (rX, rY, towar, ilosc = 0) => {
    const x = rX.find((r) => r.towar === towar), y = rY.find((r) => r.towar === towar);
    if (!x || !y) return null;
    const a = x.cena_kr_t + (x.glebia_t ? 0.25 * x.marza_kr_t * ilosc / x.glebia_t : 0), b = y.cena_kr_t - (y.glebia_t ? 0.25 * y.marza_kr_t * ilosc / y.glebia_t : 0);
    return { a, b, maks: 0.6 * Math.max(0, b - a), spadek: x.glebia_t && y.glebia_t ? 0.25 * x.marza_kr_t * (1 / x.glebia_t + 1 / y.glebia_t) : 0 }; // 0,6 jak TTD_FRACHT_UDZIAL
  };
  // Najlepsze towary z planety X na Y: produkowane na X, droższe na Y, w ilości leżącej w magazynach (ok. 2 doby produkcji).
  // Szacunek z cen bazowych, bez zapasów; dokładne ceny podaje serwer po wyborze towaru.
  function propozycje(rX, rY, st) {
    return rX.filter((r) => r.produkcja_t_doba > 0 && (!Array.isArray(st?.kategorie) || st.kategorie.includes(r.kategoria))).map((r) => {
      const ceny = cenyBazowe(rX, rY, r.towar);
      const limit = listaTowarow?.find((t) => t.kod === r.towar)?.ladunek_max_t || Infinity;
      const marza = ceny ? ceny.b - ceny.a : 0;
      // Więcej niż tyle zbija cenę, a przy stałych kursach rynek nie zdąży odpocząć.
      const rozsadnie = ceny?.spadek ? marza / ceny.spadek / 12 : Infinity;
      const ilosc = Math.max(1, Math.floor(Math.min(st?.ladownosc_t || 10000, limit, 2 * r.produkcja_t_doba, Math.max(1, rozsadnie))));
      return { r, ilosc, marza, zysk: ceny ? (marza - ceny.spadek * ilosc) * ilosc : 0 };
    }).filter((x) => x.marza > 0).sort((a, b) => b.zysk - a.zysk);
  }
  async function wczytajTowary() {
    if (!listaTowarow) { try { listaTowarow = (await api('publiczne_towary')).towary || []; } catch { return []; } }
    return listaTowarow;
  }

  // Karta kierunku w oknie statku: skąd → dokąd, towar, ceny i wynik kursu.
  function kartaKierunku(t, nr, wynikEl) {
    const n = nr ? t.powrot : t;
    const [X, Y] = nr ? [t.b, t.a] : [t.a, t.b];
    return h('div.mapa-ttd-kierunek', { 'data-noga': nr },
      h('div.mapa-ttd-kierunek-glowa', h('span', nr ? 'Powrót' : 'Tam'), h('b', `${X} → ${Y}`)),
      n ? [h('div.mapa-ttd-kierunek-towar', n.towar_nazwa),
        h('div.slaby', `${liczba(n.ilosc_t)} t · ${[n.z_zakladu ? 'z twojego zakładu' : null, n.z_zakladu && n.tryb === 'handel' ? 'na sprzedaż' : TRYB[n.tryb] || n.tryb].filter(Boolean).join(' · ')}`)] : h('div.mapa-ttd-kierunek-towar.slaby', 'Wraca pusty'),
      wynikEl);
  }

  // Wybór kapitana w oknie statku: zatrudnieni w rezerwie i wolni kapitanowie z portu, w którym statek stoi (w locie — do którego leci).
  // Ostatnia odpowiedź zostaje w pamięci, żeby odświeżenie okna nie mrugało.
  let kapitanowiePortu = null;
  let wyborKapitanaOtwarty = true;
  function wyborKapitana(fid, sid, wLocie) {
    const lista = h('div', h('p.slaby.maly-tekst', 'Łączenie z biurem portowym…'));
    const naglowek = h('summary', 'Wybierz kapitana');
    const el = h('details.mapa-ttd-kapitanowie', { open: wyborKapitanaOtwarty, ontoggle: (e) => { wyborKapitanaOtwarty = e.target.open; } }, naglowek, lista);
    const klucz = `${fid}|${sid}`;
    const daj = async (akcja, dane, przycisk) => {
      przycisk.disabled = true;
      try {
        await api(akcja, { firma_id: fid, statek_id: sid, ...dane });
        kapitanowiePortu = null;
        statki = null;
        await Promise.all([wczytajTrasy(), wczytajFirmy(), wczytajFlote()]);
        przerysuj();
      } catch (e) { przycisk.disabled = false; bladOkna(e); }
    };
    const wiersz = (k, opis, przycisk) => h('li', h('div.rozpycha', h('b', k.imie), h('div.slaby', [opis, k.bonusy?.length ? k.bonusy.join(', ') : 'bez specjalności'].join(' · '))), przycisk);
    const rysuj = (d) => {
      naglowek.textContent = d.port ? `Wybierz kapitana · ${d.port}${wLocie ? ' (tam leci statek)' : ''}` : 'Wybierz kapitana';
      const rezerwa = d.zatrudnieni.filter((k) => !k.statek_id).sort((a, b) => (b.planeta === d.port) - (a.planeta === d.port));
      const moj = d.zatrudnieni.find((k) => k.statek_id === sid);
      wyczysc(lista).append(
        moj ? h('div.rzad', h('span.rozpycha.slaby', `Nowy kapitan zastąpi: ${moj.imie} (przejdzie do rezerwy).`),
          h('button.przycisk.maly.drugi', { type: 'button', onclick: (e) => daj('ttd_kapitan_przydziel', { osoba_id: moj.osoba_id, statek_id: '' }, e.currentTarget) }, 'Do rezerwy')) : '',
        rezerwa.length || d.w_porcie.length ? h('ul.lista',
          rezerwa.map((k) => wiersz(k, k.planeta === d.port ? 'twoja rezerwa, na miejscu' : `twoja rezerwa, czeka na ${k.planeta}`,
            h('button.przycisk.maly', { type: 'button', onclick: (e) => daj('ttd_kapitan_przydziel', { osoba_id: k.osoba_id }, e.currentTarget) }, 'Przydziel'))),
          d.w_porcie.map((k) => wiersz(k, `${k.gatunek}, ${krKrotko(k.pensja_kr_doba)}/dobę`,
            h('button.przycisk.maly', { type: 'button', title: 'Zaliczka: 10 dni pensji', onclick: (e) => daj('ttd_kapitan_zatrudnij', { klucz: k.klucz }, e.currentTarget) }, `Zatrudnij · ${krKrotko(k.zaliczka_kr)}`))))
          : h('p.slaby.maly-tekst', d.port ? 'W tym porcie nie ma teraz wolnych kapitanów — nowi przylatują co 2 dni.' : 'Statek nie ma wpisanej planety postoju.'));
    };
    if (kapitanowiePortu?.klucz === klucz) rysuj(kapitanowiePortu.d);
    api('ttd_kapitanowie', undefined, { firma_id: fid, statek_id: sid }).then((d) => { kapitanowiePortu = { klucz, d }; rysuj(d); })
      .catch((e) => { wyczysc(lista).append(h('p.slaby.maly-tekst', e.message)); });
    return el;
  }

  // Ultimatum piratów: rozkaz dla kapitana w czasie blokady, a po wszystkim — co się stało.
  const ROZKAZY = [['wyrzuc', 'Wyrzućcie ładunek', 'Kapitan odda tyle, ile żądają piraci.'],
    ['targ', 'Targujcie się', 'Kapitan spróbuje zbić żądanie o połowę. Jeśli piraci nie ustąpią, zażądają więcej.'],
    ['odmowa', 'Przebijcie się', 'Ucieczka przez blokadę. Pomagają uzbrojenie i szybki napęd. Gdy się nie uda, piraci wejdą na pokład i zabiorą dużo więcej.']];
  function alertNapadu(t) {
    const n = t?.napad;
    if (!n) return { el: null, tik: () => {} };
    if (!napadTrwa(t)) {
      const opis = n.opis || `Piraci zatrzymali statek przy ${n.planeta}. Kapitan ustąpił i wyrzucił ${liczba(n.zadanie_pct)}% ładunku.`;
      return { el: h('div.mapa-ttd-alert.zwykly', h('span.slaby', `${czasGry(n.przybycie_s)} · `), h('span', opis)), tik: () => {} };
    }
    const za = h('b');
    const pule = t.piraci?.pule;
    const przyciski = h('div.mapa-ttd-akcje', ROZKAZY.map(([k, tekst, tytul]) => h('button.przycisk.maly' + (k === 'wyrzuc' ? '' : '.drugi'), { type: 'button', title: tytul,
      onclick: async () => {
        for (const b of przyciski.children) b.disabled = true;
        try { trasy = (await api('ttd_napad_decyzja', { id: n.id, decyzja: k })).trasy || trasy; przerysuj(); }
        catch (e) { bladOkna(e); for (const b of przyciski.children) b.disabled = false; }
      } }, tekst)));
    const el = h('div.mapa-ttd-alert.mapa-ttd-piraci',
      h('div', h('b', 'Piraci!'), ' ', h('span', `Blokada na krawędzi systemu ${n.planeta}. Żądają wyrzucenia ${liczba(n.zadanie_pct)}% ładunku (${liczba((n.ilosc_t * n.zadanie_pct) / 100)} t ${n.towar_nazwa}), inaczej ostrzelają statek.`)),
      h('div.slaby', h('span', { targ: 'Bez rozkazu kapitan zacznie się targować za', odmowa: 'Bez rozkazu kapitan spróbuje się przebić za' }[t.piraci?.rozkaz] || 'Bez rozkazu kapitan ustąpi za'), ' ', za),
      przyciski, pule ? szanseKapitana(pule) : null);
    const tik = () => {
      if (el.classList.contains('zwykly')) return;
      const s = n.koniec_s - terazS();
      if (s > 0) { za.textContent = ileCzasu(s); return; }
      wyczysc(el).append('Czas minął: kapitan ustąpił piratom.');
      el.classList.add('zwykly');
    };
    tik();
    return { el, tik };
  }
  // Ocena zagrożenia trasy i ochrona kontrwywiadowcza (myli trop piratów, podmienia dokumenty przewozowe).
  const zagrozenie = (p) => (p < 0.002 ? 'znikome' : p < 0.01 ? 'niskie' : p < 0.04 ? 'średnie' : 'wysokie');
  const procentRyzyka = (p) => `${liczba(p * 100, p < 0.01 ? 2 : 1)}%`;
  function ochronaTrasy(t, zmiany) {
    const o = t.piraci;
    const mn = o.kontrwywiad ? o.mnoznik : 1;
    const ryzyko = Math.max(0, ...o.nogi.map((x) => x.ryzyko));
    return [h('div', o.nogi.map((x, i) => h('span', i ? ' · ' : '', `${i ? t.a : t.b}: `, h('b', zagrozenie(x.ryzyko * mn))))),
      h('div.slaby', ryzyko > 0 ? `Ocena wywiadu: blokada grozi przy ok. ${procentRyzyka(ryzyko)} przylotów${o.kontrwywiad ? `, pod ochroną ok. ${procentRyzyka(ryzyko * mn)}` : ''}.`
        : 'Ładunek za mały, żeby piraci się nim interesowali.'),
      zmiany ? h('label.mapa-ttd-ochrona', h('input', { type: 'checkbox', checked: o.kontrwywiad, onchange: (e) => polecenie('ttd_trasa_kontrwywiad', { id: t.id, wl: e.target.checked ? 1 : 0 }) }),
        h('span', `Ochrona kontrwywiadowcza · ok. ${krKrotko(o.kw_kr_doba || 0)} na dobę`))
        : o.kontrwywiad ? h('div', 'Ładunek pod ochroną kontrwywiadu.') : null,
      // Stawka zależy od dzikości planety, koszt na dobę od tego, jak często statek zawija do portów.
      zmiany && o.kw_porty ? h('div.slaby', 'Za zawinięcie do portu: ', o.kw_porty.map((x, i) => h('span', i ? ' · ' : '', `${x.planeta} ${liczba(x.kr)} kr`))) : null,
      zmiany ? h('label.mapa-ttd-pole', h('span.slaby', 'Gdy mnie nie ma, kapitan ma'), h('select', { onchange: (e) => polecenie('ttd_trasa_rozkaz', { id: t.id, rozkaz: e.target.value }) },
        [['', 'ustąpić i wyrzucić, ile żądają'], ['targ', 'targować się'], ['odmowa', 'przebić się']].map(([k, n]) => h('option', { value: k, selected: o.rozkaz === k }, n)))) : null,
      zmiany ? h('label.mapa-ttd-pole', h('span.slaby', 'Ochrona na pokładzie (na wypadek abordażu)'), h('select', { onchange: (e) => polecenie('ttd_statek_ochrona', { firma_id: t.firma_id, statek_id: t.statek_id, poziom: Number(e.target.value) }) },
        h('option', { value: 0, selected: !o.ochrona }, 'bez ochrony'), o.ochrony.map((x) => h('option', { value: x.poziom, selected: o.ochrona === x.poziom }, `${x.nazwa} · ${krKrotko(x.kr_doba)} na dobę`)))) : null,
      o.polisy ? polisyTrasy(t, o.polisy, zmiany) : null,
      o.pule ? szanseKapitana(o.pule) : null];
  }
  // Polisy na wypadek napadu (api/ttd_polisy.php): składka za obieg, odszkodowanie 90% straty.
  function polisyTrasy(t, p, zmiany) {
    const wiersz = (klucz, tekst, kwotaObiegu) => (zmiany
      ? h('label.mapa-ttd-ochrona', h('input', { type: 'checkbox', checked: p[klucz], onchange: (e) => polecenie('ttd_trasa_polisa', { id: t.id, ladunek: p.ladunek ? 1 : 0, statek: p.statek ? 1 : 0, [klucz]: e.target.checked ? 1 : 0 }) }),
        h('span', `${tekst} · ${liczba(kwotaObiegu)} kr za obieg`))
      : p[klucz] ? h('div', `${tekst}: wykupiona`) : null);
    return [wiersz('ladunek', 'Polisa na ładunek', p.ladunek_kr), p.najem ? null : wiersz('statek', 'Polisa na statek', p.statek_kr),
      p.szkodowosc > 1 ? h('div.slaby', `Składki wyższe za ostatnie szkody: ×${liczba(p.szkodowosc, 2)}`) : null];
  }
  // Pule kapitana (kości EotE) na trzy rozkazy i szansa powodzenia — jak prognoza misji szpiegów.
  const szansa = (p) => `${liczba(p * 100)}%`;
  function szanseKapitana(p) {
    return h('details.mapa-ttd-pule', h('summary', 'Kości kapitana na rozkazy'),
      h('div', h('b', 'Targ: '), h('span', p.targ.opis), h('span.slaby', ` · szansa ${szansa(p.targ.szansa)}`)),
      h('div', h('b', 'Przebicie: '), h('span', p.przebicie.opis), h('span.slaby', ` · szansa ${szansa(p.przebicie.szansa)}`)),
      h('div', h('b', 'Odparcie abordażu: '), h('span', p.abordaz.opis), h('span.slaby', ` · szansa ${szansa(p.abordaz.szansa)}`)));
  }

  function rysujOknoStatku() {
    const { fid, sid } = oknoStatek;
    const f = stanFirm?.firmy.find((x) => x.id === fid), s = f?.flota.find((x) => x.id === sid);
    const wszystkie = (stanFirm?.firmy || []).flatMap((ff) => ff.flota.map((x) => [ff.id, x.id]));
    if (!s) { pokazOkno(h('div.mapa-ttd-okno-glowa', h('h2', 'Statek'), przyciskZamknij()), h('p', 'Tego statku nie ma już we flocie.')); return; }
    const st = daneStatku(fid, sid);
    const t = glownaTrasa(fid, sid);
    const aktywna = wTrasie(t);
    const kap = t?.kapitan || st?.kapitan;
    const zmiany = moznaZmieniac;
    const klasaS = stanFirm.katalog?.find((k) => k.kod === s.klasa && k.skup_kr);
    const idz = (o) => { const i = wszystkie.findIndex(([a, b]) => a === fid && b === sid); otworzStatek(...wszystkie[(i + o + wszystkie.length) % wszystkie.length]); };

    // 1. Co robi teraz — największy napis w oknie, pod nim droga i odliczanie.
    const pigulka = h('span.mapa-ttd-pigulka'), stan = h('div.mapa-ttd-teraz-stan'), zaIle = h('b'), kiedy = h('span.slaby');
    const osL = h('span'), osP = h('span'), osPasek = h('i'), osStatek = h('em', '▶'), naPokladzie = h('b'), czegoNaPokladzie = h('span.slaby');
    const os = h('div.mapa-ttd-os', osL, h('div', osPasek, osStatek), osP);
    const teraz = h('div.mapa-ttd-teraz', h('div.mapa-ttd-teraz-gora', stan, h('div.mapa-ttd-teraz-czas', zaIle, kiedy)), aktywna ? os : null);
    const zysk = zyskDoba(t);
    const ostatni = t?.ostatnie?.[0];
    const dostawy = t?.tryb === 'zaklad' || t?.powrot?.tryb === 'zaklad';
    const kafle = h('div.mapa-ttd-kafle.duze',
      kafelek(dostawy ? 'Gotówka na dobę' : 'Zysk na dobę', zysk === null ? '—' : plus(zysk), zysk === null || dostawy ? '' : klasaWyniku(zysk), zysk === null ? 'brak kursów z 7 dni' : dostawy ? 'z zakupem surowca dla zakładu' : 'średnio z 7 dni, po kosztach'),
      kafelek('Ostatni kurs', ostatni ? plus(ostatni.przychod - ostatni.koszt) : '—', ostatni && !dostawy ? klasaWyniku(ostatni.przychod - ostatni.koszt) : '', ostatni ? czasGry(ostatni.koniec_s) : 'jeszcze żadnego'),
      h('div', h('small', 'Na pokładzie'), naPokladzie, czegoNaPokladzie),
      kafelek('Cały obieg', t?.obieg_s ? ileCzasu(t.obieg_s) : '—', '', t?.kursow ? `kursy razem: ${liczba(t.kursow)}` : ''));

    // 2. Kierunki: tam i powrót.
    const wynikEl = [h('div.mapa-ttd-kierunek-wynik'), h('div.mapa-ttd-kierunek-wynik')];
    const kierunki = t ? h('div.mapa-ttd-kierunki', kartaKierunku(t, 0, wynikEl[0]), kartaKierunku(t, 1, wynikEl[1])) : null;
    if (t) {
      const pokazWynik = (nr, n, ceny, szacunek) => {
        const w = wynikNogi(n, ceny);
        wyczysc(wynikEl[nr]).append(h('div.slaby', cenyTekst(n, ceny)), h('div', przepisyNogi(n, ceny)),
          w.zysk !== null ? h('div', taniejTekst(n, w.zysk) || 'Zysk na kurs dziś: ', h('b' + klasaWyniku(w.zysk), `${szacunek ? 'ok. ' : ''}${plus(w.zysk)}`))
            : ceny && n.tryb === 'fracht' ? h('div.status-nieobecny', 'Opłata za wysoka — odbiorcy nie zapłacą.') : '');
      };
      const nogi = [[0, t, 'tam', t.a, t.b], ...(t.powrot ? [[1, t.powrot, 'powrot', t.b, t.a]] : [])];
      dajKurs(parametryKursu(t)).catch(() => null).then(async (d) => {
        for (const [nr, n, klucz, X, Y] of nogi) {
          const ceny = d?.ceny?.[klucz];
          pokazWynik(nr, { ilosc: n.ilosc_t, tryb: n.tryb, oplata: n.oplata_kr_t, wlasny: n.z_zakladu }, ceny || cenyBazowe(await rynek(X), await rynek(Y), n.towar, n.ilosc_t), !ceny);
        }
      });
      if (!t.powrot && moznaZmienicTrase) {
        // Pusty powrót: podpowiedź najlepszego towaru w drugą stronę.
        const dodaj = h('button.przycisk.maly', { type: 'button', onclick: () => edytuj(t, true) }, '+ Dodaj ładunek powrotny');
        const rada = h('div.slaby');
        wynikEl[1].append(rada, dodaj);
        Promise.all([rynek(t.b), rynek(t.a), wczytajTowary()]).then(([rB, rA]) => {
          const p = propozycje(rB, rA, st || s)[0];
          rada.textContent = p ? `Najlepszy towar: ${p.r.towar_nazwa}, ok. ${plus(p.zysk)} na kurs` : `${t.b} nie produkuje nic, co opłaca się zawieźć na ${t.a}.`;
        });
      }
    }

    // 3. Kapitan i statek.
    const dane = h('dl.mapa-ttd-dane',
      h('dt', 'Kapitan'), h('dd', kap ? [h('b' + (kap.premium ? '.mapa-ttd-premium' : ''), kap.imie), ` · ${s.najem ? 'właściciel statku' : kap.premium ? 'na umowie' : 'z przydziału'}`,
        h('div.slaby', kap.bonusy?.length ? kap.bonusy.join(', ') : 'bez specjalności'),
        kap.czeka ? h('div.mapa-ttd-premium', czekaNaPoklad(kap.czeka.imie, kap.czeka.planeta, kap.czeka.na_poklad_s)) : null] : '—'),
      t ? magazynTrasy(t, f, moznaZmienicTrase) : null,
      t?.piraci ? [h('dt', 'Piraci'), h('dd', ochronaTrasy(t, zmiany))] : null,
      s.dzialka ? [h('dt', 'Działka'), h('dd', utworzDzialka({ klucz: sid, d: s.dzialka, zmiany, zapisz: (cel) => polecenie('ttd_statek_dzialka', { firma_id: fid, statek_id: sid, ...cel }) }))] : null,
      t ? [h('dt', 'Skrytki'), h('dd', utworzPrzemyt({ trasa: t, zmiany: moznaZmienicTrase, poZmianie: async () => { trasy = (await api('ttd_trasy')).trasy || trasy; stanFirm = await api('ttd_firmy'); przerysuj(); } }))] : null,
      h('dt', 'Statek'), h('dd', [`${liczba(s.ladownosc_t)} t`, s.hipernaped ? `hipernapęd ${liczba(s.hipernaped, 2)}` : null, s.stan].filter(Boolean).join(' · '),
        st?.utrzymanie_kr_doba ? h('div.slaby', `${s.najem ? 'stawka kapitana' : 'utrzymanie'} ${krKrotko(st.utrzymanie_kr_doba)} na dobę`) : null));
    const historia = t?.ostatnie?.length ? h('details.mapa-ttd-kursy', { open: historiaOtwarta, ontoggle: (e) => { historiaOtwarta = e.target.open; } },
      h('summary', `Ostatnie kursy · razem ${plus(t.przychod - t.koszt)}`),
      h('table.tabela.mapa-ttd-historia', t.ostatnie.map((k) => h('tr', h('td.slaby', czasGry(k.koniec_s)),
        h('td', `${k.powrot ? `${t.b} → ${t.a}` : `${t.a} → ${t.b}`}`, h('div.slaby', k.uwagi || `${k.towar_nazwa || (k.powrot ? '' : t.towar_nazwa)} · ${liczba(k.ilosc_t)} t`)),
        h('td.wartosc', h('b' + klasaWyniku(k.przychod - k.koszt), plus(k.przychod - k.koszt))))))) : null;
    const inne = trasyStatku(fid, sid).filter((x) => x !== t);

    // 4. Polecenia. Praca statku: jedno pole zamiast czterech przycisków.
    const praca = aktywna && zmiany ? h('select', { 'aria-label': 'Praca statku', disabled: t.zatrzymaj_po === 'na_a', onchange: () => {
      if (praca.value === 'stop') polecenie('ttd_trasa_status', { id: t.id, status: 'wstrzymana' });
      else polecenie('ttd_trasa_zatrzymaj', { id: t.id, po: praca.value });
    } },
    ...(t.zatrzymaj_po === 'na_a' ? [h('option', `Wraca na ${t.a} i stanie`)] : t.zatrzymaj_po === 'zaplata'
      ? [h('option', { value: '' }, t.czeka_blokada ? 'Czeka na koniec blokady' : 'Czeka na zapłatę'), h('option', { value: 'stop' }, `Wstrzymaj od razu (staje na ${t.a})`)] : [
        ['', 'Pracuje bez przerwy'], ['rozladunek', `Stanie po rozładunku na ${t.b}`],
        ['powrot', t.powrot ? `Stanie na ${t.a} po rozładunku powrotu` : `Wróci pusty i stanie na ${t.a}`], ['stop', `Wstrzymaj od razu (staje na ${t.a})`]]
        .map(([k, n]) => h('option', { value: k, selected: (t.zatrzymaj_po || '') === k }, n)))) : null;
    const akcje = h('div.mapa-ttd-akcje',
      t && zmiany && !aktywna ? h('button.przycisk.maly', { type: 'button', onclick: () => polecenie('ttd_trasa_status', { id: t.id, status: 'aktywna' }) }, 'Uruchom trasę') : null,
      !t && zmiany ? h('button.przycisk.maly', { type: 'button', onclick: () => otworzProjekt({ statek: `${fid}|${sid}`, a: s.planeta || '' }) }, '+ Zaplanuj trasę') : null,
      praca,
      t && moznaZmienicTrase ? h('button.przycisk.maly.drugi', { type: 'button', onclick: () => edytuj(t) }, t.nastepna ? 'Popraw nową trasę' : 'Zmień trasę') : null,
      t ? h('button.przycisk.maly.drugi', { type: 'button', onclick: () => { zamknijOkno(); if (waskiPanel()) zamknijPanel(); m.pokazOdcinek(t.ax, t.ay, t.bx, t.by); } }, 'Pokaż na mapie') : null,
      t && zmiany ? h('button.przycisk.maly.zly', { type: 'button', onclick: () => usunTrase(t) }, 'Usuń trasę') : null,
      zmiany && !aktywna && s.najem ? h('button.przycisk.maly.zly', { type: 'button', onclick: () => koniecNajmu(fid, s.najem, kap?.imie || 'kapitan').catch(bladOkna) }, 'Zakończ umowę') : null,
      zmiany && !aktywna && !s.najem && klasaS ? h('button.przycisk.maly.zly', { type: 'button', onclick: async () => {
        if (!confirm(`Sprzedać ${s.nazwa} za ${kwota(klasaS.skup_kr + (s.dzialka?.zwrot_kr || 0))}? Jego trasy zostaną usunięte.`)) return;
        try { const r = await api('ttd_statek_sprzedaj', { firma_id: fid, statek_id: sid }); zamknijOkno(); stanFirm = null; statki = null; otworzStatki(`Sprzedano ${s.nazwa} za ${kwota(r.cena)}.`); } catch (e) { bladOkna(e); }
      } }, `Sprzedaj · ${kwota(klasaS.skup_kr + (s.dzialka?.zwrot_kr || 0))}`) : null);

    const napadEl = alertNapadu(t);
    const tik = () => {
      napadEl.tik();
      const p = aktywna ? fazaStatku(t, terazS()) : null;
      const [kod, tekst] = stanStatku(t, p);
      pigulka.className = `mapa-ttd-pigulka stan-${kod}`;
      pigulka.textContent = tekst;
      stan.textContent = napadTrwa(t) ? `Zatrzymany przez piratów przy ${t.napad.planeta}` : p ? p.stan : s.planeta ? `Stoi na ${s.planeta}` : 'Stoi w porcie';
      zaIle.textContent = p?.koniec_s ? ileCzasu(p.koniec_s - terazS()) : '';
      kiedy.textContent = p?.koniec_s ? `${p.co.toLowerCase()} ${czasGry(p.koniec_s)}` : !p && t ? nazwaTrasy(t) : '';
      for (const el of kierunki?.children || []) el.classList.toggle('teraz', !!p && p.etap !== 'dolot' && (p.etap === 'powrot' ? 1 : p.noga) === Number(el.dataset.noga));
      if (!p) { naPokladzie.textContent = '0 t'; czegoNaPokladzie.textContent = 'pusty'; return; }
      // Oś drogi: zawsze A po lewej i B po prawej (przy dolocie: miejsce wylotu i A), statek zwrócony w stronę lotu.
      const doA = p.etap !== 'dolot' && p.dokad === t.a;
      [osL.textContent, osP.textContent] = p.etap === 'dolot' ? [p.skad || '—', t.a] : [t.a, t.b];
      const miejsce = p.w_porcie ? (p.skad === t.a ? 0 : 1) : doA ? 1 - p.postep : p.postep;
      osPasek.style.cssText = p.w_porcie ? 'width:0' : doA ? `left:${miejsce * 100}%;right:0` : `left:0;width:${miejsce * 100}%`;
      osStatek.style.left = `${miejsce * 100}%`;
      osStatek.textContent = p.w_porcie ? '●' : doA ? '◀' : '▶';
      const l = ladunekNaPokladzie(t, p);
      naPokladzie.textContent = `${liczba(l.tony)} t`;
      czegoNaPokladzie.textContent = l.tony > 0 ? `${l.towar}, z ${liczba(l.ilosc)} t` : 'pusty';
    };
    tik();
    pokazOkno(
      h('div.mapa-ttd-okno-glowa',
        wszystkie.length > 1 ? h('button.mapa-publ-przycisk', { type: 'button', title: 'Poprzedni statek', 'aria-label': 'Poprzedni statek', onclick: () => idz(-1) }, '‹') : null,
        wszystkie.length > 1 ? h('button.mapa-publ-przycisk', { type: 'button', title: 'Następny statek', 'aria-label': 'Następny statek', onclick: () => idz(1) }, '›') : null,
        h('div', h('h2', s.nazwa), h('span.slaby', [st?.klasa, f.nazwa].filter(Boolean).join(' · '))), pigulka, przyciskZamknij()),
      h('div', { 'data-ttd-blad': '1' }),
      t?.nastepna ? h('div.mapa-ttd-alert.zwykly', h('div', `Zmiana trasy: ${koniecPracy(t)} statek poleci na ${t.nastepna.a} i zacznie trasę ${t.nastepna.a} ${t.nastepna.powrot ? '⇄' : '→'} ${t.nastepna.b}.`),
        moznaZmienicTrase ? h('button.przycisk.maly.drugi', { type: 'button', style: 'margin-top:8px', onclick: () => polecenie('ttd_trasa_zatrzymaj', { id: t.id, po: '' }) }, 'Zostań na starej trasie') : null) : null,
      napadEl.el,
      t?.komunikat ? h('div.mapa-ttd-alert' + (t.komunikat === problem(t) ? '' : '.zwykly'), t.komunikat) : null,
      teraz, kafle,
      kierunki || h('p', 'Statek nie ma trasy. Zaplanuj ją, żeby zaczął zarabiać.'),
      dane, zmiany && !s.najem ? wyborKapitana(fid, sid, aktywna && !fazaStatku(t, terazS())?.w_porcie) : null, historia,
      inne.length ? h('div.mapa-ttd-inne', h('div.slaby', 'Inne trasy tego statku'), inne.map((x) => h('div.rzad', h('span.rozpycha', `${nazwaTrasy(x)} · ${x.towar_nazwa}`),
        zmiany ? [h('button.przycisk.maly.drugi', { type: 'button', disabled: aktywna, title: aktywna ? 'Najpierw wstrzymaj trasę, którą statek teraz obsługuje' : '',
          onclick: () => polecenie('ttd_trasa_status', { id: x.id, status: 'aktywna' }) }, 'Uruchom'), ...przyciskiTrasy(x)] : null))) : null,
      akcje);
    const zegar = setInterval(() => (stan.isConnected ? tik() : clearInterval(zegar)), 1000);
  }

  // ---------- projektant trasy (w tym samym oknie): planety, statek, karty „Tam” i „Powrót”, podsumowanie ----------
  function pustaNoga() { return { towar: '', ilosc: 0, tryb: 'handel', oplata: 0, wlasny: false }; }
  async function otworzProjekt(p) {
    if (!(p.id ? moznaZmienicTrase : moznaZmieniac)) return;
    oknoStatek = null; czekaNa = null;
    projekt = { id: 0, a: '', b: '', statek: '', status: 'szkic', tam: pustaNoga(), powrot: null, ...p };
    m.schowajInne?.(panel);
    if (telefonGracza) pokazOkno(h('div.mapa-ttd-okno-glowa', h('h2', 'Trasa'), przyciskZamknij()), h('p.slaby', 'Wczytywanie rynków…')); // wolna sieć: od razu widać, że się otwiera
    const pr = projekt;
    rysujProjekt().then(() => { if (projekt === pr) okno.scrollTop = 0; });
    m.odswiez();
  }

  // Wybór planety na mapie: okno zwija się do paska u góry, żeby nie zasłaniać mapy; klik albo Esc przywraca projekt.
  function wybierzNaMapie(k) {
    czekaNa = k;
    pokazOkno(h('span.rozpycha', k === 'a' ? 'Kliknij na mapie planetę, z której statek rusza' : 'Kliknij na mapie planetę docelową'),
      h('button.przycisk.maly.drugi', { type: 'button', onclick: () => { czekaNa = null; rysujProjekt(); } }, 'Anuluj'));
    okno.classList.add('wybor');
  }
  function ustawPlanete(k, nazwa) {
    const pr = projekt;
    if (!nazwa || nazwa === pr[k]) return;
    if (nazwa === pr[k === 'a' ? 'b' : 'a']) { [pr.a, pr.b] = [pr.b, pr.a]; [pr.tam, pr.powrot] = [pr.powrot || pustaNoga(), pr.powrot ? pr.tam : null]; return; } // ta sama planeta po drugiej stronie — zamiana
    pr[k] = nazwa;
    Object.assign(pr.tam, { towar: '' });
    if (pr.powrot) Object.assign(pr.powrot, { towar: '' });
  }

  async function rysujProjekt(blad = '') {
    const pr = projekt;
    if (!pr) return;
    const moj = ++rysowanie;
    if (okno.hidden || okno.classList.contains('wybor')) pokazOkno(h('div.mapa-ttd-okno-glowa', h('h2', 'Trasa'), przyciskZamknij()), h('p.slaby', 'Wczytywanie rynków…'));
    let bladDanych = blad;
    if (statki === null || !stanFirm) { try { await wczytajFlote(); } catch (e) { statki ??= []; bladDanych ||= e.message; } }
    let [rA, rB] = await Promise.all([rynek(pr.a), rynek(pr.b), wczytajTowary()]);
    const { odbiorcy, dostawcy, spis: mojeZaklady, braki: brakiSql, blad: bladZakladow } = await wczytajZaklady();
    const kontrakty = await wczytajKontrakty().catch(() => null);
    if (projekt !== pr || moj !== rysowanie || czekaNa) return;

    if (!pr.statek && statki.length) {
      const wolny = statki.find((s) => !trasyStatku(s.firma_id, s.id).some((t) => t.status === 'aktywna')) || statki[0];
      pr.statek = `${wolny.firma_id}|${wolny.id}`;
    }
    const st = statki.find((s) => `${s.firma_id}|${s.id}` === pr.statek) || null;
    const [firmaId, statekId] = pr.statek.split('|');
    const zajety = st && trasyStatku(firmaId, statekId).find((t) => t.status === 'aktywna' && t.id !== pr.id);
    const gotowePlanety = !!(pr.a && pr.b);
    // Wyroby własnych zakładów na planecie; tych, którymi jej rynek nie handluje, dopisujemy do wyboru po cenie bazowej.
    const moiDostawcy = (X) => dostawcy.filter((z) => z.firma_id === firmaId && m.norm(z.planeta) === m.norm(X));
    const zWlasnymi = (r, X) => [...r, ...moiDostawcy(X).filter((z, i, l) => !r.some((x) => x.towar === z.towar) && l.findIndex((x) => x.towar === z.towar) === i)
      .map((z) => ({ towar: z.towar, towar_nazwa: z.towar_nazwa, kategoria: z.kategoria, produkcja_t_doba: 0, zuzycie_t_doba: 0, cena_kr_t: z.cena_kr_t }))];
    rA = zWlasnymi(rA, pr.a); rB = zWlasnymi(rB, pr.b);
    let czasy = null;

    // --- góra: statek i planety ---
    const spis = h('datalist', { id: 'mapa-ttd-planety' }, [...pkb.values()].map((p) => h('option', { value: p.planeta })));
    const polePlanety = (k, opis) => {
      const pole = h('input', { list: 'mapa-ttd-planety', value: pr[k], placeholder: 'wpisz nazwę', 'aria-label': opis, autocomplete: 'off', onchange: () => {
        const P = m.planeta(pole.value.trim());
        if (P) ustawPlanete(k, P.nazwa);
        rysujProjekt(P || !pole.value.trim() ? '' : `Nie ma na mapie planety „${pole.value.trim()}”.`);
        m.odswiez();
      } });
      return h('div.mapa-ttd-pole', h('label.maly-tekst', opis), h('div.mapa-ttd-pole-planety', pole,
        h('button.przycisk.maly.drugi', { type: 'button', title: 'Wybierz na mapie', 'aria-label': `${opis}: wybierz na mapie`, onclick: () => wybierzNaMapie(k) }, 'Mapa')));
    };
    const wyborStatku = statki.length ? h('select', { 'aria-label': 'Statek', onchange: () => {
      pr.statek = wyborStatku.value;
      for (const n of [pr.tam, pr.powrot]) if (n) n.ilosc = 0; // pełna ładowność nowego statku
      rysujProjekt();
    } }, statki.map((s) => h('option', { value: `${s.firma_id}|${s.id}`, selected: `${s.firma_id}|${s.id}` === pr.statek },
      `${s.nazwa} · ${liczba(s.ladownosc_t)} t`))) : h('button.przycisk.maly.drugi', { type: 'button', onclick: () => { zamknijOkno(); otworzStocznie(); } }, 'Najpierw kup statek');

    // --- karta jednego kierunku ---
    const wyniki = [h('div.mapa-ttd-kierunek-wynik'), h('div.mapa-ttd-kierunek-wynik')];
    const przyciskiMaks = [null, null];
    // Dlaczego na tej trasie nie ma załadunku z własnego zakładu (Z) albo dostawy do niego (Dla). Puste, gdy są oba przyciski.
    function czemuBezZakladow(X, Y, rX, saDostawcy, saOdbiorcy) {
      if (saDostawcy && saOdbiorcy) return null;
      const linie = [];
      if (bladZakladow) linie.push(`Rejestr zakładów nie odpowiada: ${bladZakladow}`);
      if (brakiSql.length) linie.push(`Rejestr zakładów jest niepełny (kod ${brakiSql.map((x) => String(x).match(/\d{3}/)?.[0] || x).join(', ')}).`);
      if (!linie.length) {
        const firmy = mojeZaklady.filter((z) => z.firma_id === firmaId), na = (P) => firmy.filter((z) => m.norm(z.planeta) === m.norm(P));
        const spis = (l) => l.map((t) => t.nazwa).join(', ');
        const wozi = (k) => { const r = rX.find((x) => x.towar === k); return !!r && (!Array.isArray(st?.kategorie) || st.kategorie.includes(r.kategoria)); };
        // Na planecie nie stoi żaden zakład firmy statku: może stoi tam zakład innej firmy gracza.
        const obce = (P) => mojeZaklady.filter((z) => z.firma_id !== firmaId && m.norm(z.planeta) === m.norm(P))
          .map((z) => `${z.nazwa} na ${P} należy do firmy ${z.firma}, a ten statek do innej. Wybierz statek tamtej firmy.`);
        const stan = (z, kod) => (z.status === 'budowa' ? `${z.nazwa} na ${z.planeta} jest jeszcze w budowie.` : kod);
        if (!saDostawcy) {
          const tu = na(X);
          linie.push(...(tu.length ? tu.map((z) => stan(z, z.wyroby.length ? `${z.nazwa} daje: ${spis(z.wyroby)}. Ten statek tego nie wozi.` : `${z.nazwa} na ${X} nie wydaje towaru na statek.`)) : obce(X)));
        }
        if (!saOdbiorcy) {
          const tu = na(Y).filter((z) => z.status === 'budowa' || z.surowce.length || !z.wyroby.length); // kopalnia nic nie przyjmuje, to nie błąd
          linie.push(...(tu.length ? tu.map((z) => stan(z, !z.surowce.length ? `${z.nazwa} na ${Y} nie potrzebuje surowców albo nie ma ustawionej receptury.`
            : `${z.nazwa} potrzebuje: ${spis(z.surowce)}. ${z.surowce.some((t) => wozi(t.towar)) ? '' : z.surowce.some((t) => rX.some((x) => x.towar === t.towar)) ? 'Ten statek tego nie wozi.' : `Na ${X} nie ma tego na rynku.`}`)) : obce(Y)));
        }
        if (!linie.length && !saDostawcy && !saOdbiorcy) {
          linie.push(firmy.length ? `Na ${X} i ${Y} firma tego statku nie ma zakładu. Ma zakłady: ${firmy.map((z) => `${z.nazwa} (${z.planeta})`).join(', ')}.`
            : 'Firma tego statku nie ma żadnego zakładu. Kopalnię albo hutę kupisz w aplikacji Firma → Zakłady.');
        }
      }
      return linie.length ? h('div.mapa-ttd-uwaga.maly-tekst', h('b', 'Twoje zakłady'), linie.map((t) => h('div', t))) : null;
    }
    function karta(nr) {
      const [X, Y, rX, rY] = nr ? [pr.b, pr.a, rB, rA] : [pr.a, pr.b, rA, rB];
      const n = nr ? pr.powrot : pr.tam;
      const glowa = h('div.mapa-ttd-kierunek-glowa', h('span', nr ? 'Powrót' : 'Tam'), h('b', gotowePlanety ? `${X} → ${Y}` : '—'));
      const tryby = nr ? h('div.mapa-ttd-chipy', [[false, 'Wraca pusty'], [true, 'Bierze ładunek']].map(([z, opis]) =>
        h('button.mapa-ttd-chip' + (!!n === z ? '.wl' : ''), { type: 'button', 'aria-pressed': String(!!n === z),
          onclick: () => { if (!!pr.powrot !== z) { pr.powrot = z ? pustaNoga() : null; rysujProjekt(); } } }, opis))) : null;
      if (!gotowePlanety) return h('div.mapa-ttd-kierunek', glowa, h('p.slaby', 'Najpierw wybierz obie planety.'));
      const rady = propozycje(rX, rY, st);
      // Surowce dla własnych zakładów na planecie rozładunku, które można kupić na planecie załadunku.
      const dlaZakladu = odbiorcy.filter((z) => z.firma_id === firmaId && m.norm(z.planeta) === m.norm(Y)
        && rX.some((r) => r.towar === z.towar && (!Array.isArray(st?.kategorie) || st.kategorie.includes(r.kategoria))));
      const woziZMoich = moiDostawcy(X).some((z) => rX.some((r) => r.towar === z.towar && (!Array.isArray(st?.kategorie) || st.kategorie.includes(r.kategoria))));
      const czemu = czemuBezZakladow(X, Y, rX, woziZMoich, dlaZakladu.length > 0);
      // Towary z X, których potrzebuje teraz kontrakt Imperialny na Y.
      const dlaKontraktu = potrzebyPlanety(kontrakty, (p) => m.norm(p) === m.norm(Y), st?.ladownosc_t)
        .filter((x) => rX.some((r) => r.towar === x.pozycja.towar && (!Array.isArray(st?.kategorie) || st.kategorie.includes(r.kategoria))));
      if (!n) {
        const ladunki = woziZMoich || dlaZakladu.length ? h('div.mapa-ttd-uwaga.maly-tekst', h('b', 'Twoje zakłady'),
          h('div', 'Wybierz „Bierze ładunek”, żeby zabrać towar z twojego zakładu albo dostawić do niego surowiec.')) : null;
        return h('div.mapa-ttd-kierunek', glowa, tryby, ladunki, h('div.slaby', rady.length
          ? `Możesz zabrać: ${rady.slice(0, 3).map((x) => x.r.towar_nazwa).join(', ')}. Najlepszy kurs: ok. ${plus(rady[0].zysk)}.`
          : `${X} nie produkuje nic, co opłaca się zawieźć na ${Y}.`));
      }
      const mozliwe = rX.filter((r) => !Array.isArray(st?.kategorie) || st.kategorie.includes(r.kategoria));
      if (n.towar && !mozliwe.some((r) => r.towar === n.towar)) n.towar = '';
      // Trasa otwarta z karty kontraktu: zamówiony towar, gdy X nim handluje.
      if (!nr && pr.naKontrakt && dlaKontraktu.some((x) => x.pozycja.towar === pr.naKontrakt)) { Object.assign(n, { towar: pr.naKontrakt, tryb: 'kontrakt', ilosc: 0 }); pr.naKontrakt = ''; }
      if (!n.towar && rady.length) Object.assign(n, { towar: rady[0].r.towar, ilosc: rady[0].ilosc });
      if (!n.towar && mozliwe.length) n.towar = (mozliwe.find((r) => r.produkcja_t_doba > 0) || mozliwe[0]).towar;
      if (!n.towar) return h('div.mapa-ttd-kierunek', glowa, tryby, czemu, h('p.slaby', rX.length ? `Ten statek nie wozi towarów z ${X}.` : `${X} nie ma rynku.`));
      const wym = listaTowarow?.find((x) => x.kod === n.towar) || null;
      const limity = [st?.ladownosc_t, wym?.ladunek_max_t].filter((x) => x > 0);
      const maks = limity.length ? Math.min(...limity) : Infinity;
      // Kontrakt nie zbija ceny u odbiorcy, więc statek bierze pełny ładunek, najwyżej dwie doby produkcji planety.
      if (!n.ilosc && n.tryb === 'kontrakt') {
        const prod = rX.find((r) => r.towar === n.towar)?.produkcja_t_doba || 0, brakuje = dlaKontraktu.filter((x) => x.pozycja.towar === n.towar).reduce((s, x) => s + x.pozycja.ilosc_t - x.pozycja.dost_t, 0);
        n.ilosc = Math.floor(Math.min(maks, prod ? Math.max(1, 2 * prod) : Infinity, brakuje || Infinity));
        if (!Number.isFinite(n.ilosc)) n.ilosc = 0;
      }
      if (!n.ilosc) n.ilosc = rady.find((x) => x.r.towar === n.towar)?.ilosc || (Number.isFinite(maks) ? maks : 10000);
      n.ilosc = Math.min(n.ilosc, maks);
      const odbiera = dlaZakladu.filter((z) => z.towar === n.towar);
      if (n.tryb === 'zaklad' && !odbiera.length) n.tryb = 'handel'; // ten towar nie jest nikomu potrzebny
      const zamowione = dlaKontraktu.filter((x) => x.pozycja.towar === n.towar);
      // Kontrakt z tym towarem w późniejszym etapie albo z pełną pozycją: tryb zostaje, statek sprzedaje wtedy na rynku.
      const wKontrakcie = zamowione.length > 0 || (kontrakty?.kontrakty || []).some((k) => k.status === 'otwarty' && m.norm(k.planeta) === m.norm(Y) && k.etapy.some((e) => e.pozycje.some((p) => p.towar === n.towar)));
      if (n.tryb === 'kontrakt' && kontrakty && !wKontrakcie) n.tryb = 'handel';
      const zrodla = moiDostawcy(X);
      const wydaje = zrodla.filter((z) => z.towar === n.towar);
      if (n.wlasny && (!wydaje.length || n.tryb === 'fracht')) n.wlasny = false;
      const doWziecia = [...new Set(zrodla.map((z) => z.towar))].filter((k) => mozliwe.some((r) => r.towar === k));
      const wezDlaZakladu = (towar) => { Object.assign(n, { towar, tryb: 'zaklad', ilosc: 0 }); rysujProjekt(); };
      const wybierz = (towar) => { const x = rady.find((y) => y.r.towar === towar); Object.assign(n, { towar, ilosc: x ? x.ilosc : 0 }); rysujProjekt(); };
      const produkowane = mozliwe.filter((r) => r.produkcja_t_doba > 0), reszta = mozliwe.filter((r) => !(r.produkcja_t_doba > 0));
      const opcja = (r) => h('option', { value: r.towar, selected: r.towar === n.towar }, r.towar_nazwa);
      const wybor = h('select', { 'aria-label': `${nr ? 'Powrót' : 'Tam'}: towar`, onchange: () => wybierz(wybor.value) },
        produkowane.length ? h('optgroup', { label: `Produkowane na ${X}` }, produkowane.map(opcja)) : null,
        reszta.length ? h('optgroup', { label: 'Inne w obrocie' }, reszta.map(opcja)) : null);
      const ilosc = h('input', { type: 'number', min: 1, step: 1, max: Number.isFinite(maks) ? maks : null, value: String(n.ilosc), 'aria-label': `Ładunek [${jednostkaTowaru(n.towar)}]`,
        oninput: () => { n.ilosc = Math.min(Number(ilosc.value) || 0, maks); licz(); } });
      const oplata = h('input', { type: 'number', min: 0, step: 0.01, value: String(n.oplata), 'aria-label': `Opłata [${cenaJednostki(n.towar)}]`, oninput: () => { n.oplata = Number(oplata.value) || 0; liczTeraz(); } });
      przyciskiMaks[nr] = h('button.mapa-ttd-odnosnik', { type: 'button', onclick: () => { const c = ceny(nr); if (c) { n.oplata = doSetnych(c.maks); oplata.value = n.oplata; liczTeraz(); } } }, '');
      const ranga = st?.kapitan_ranga;
      return h('div.mapa-ttd-kierunek', glowa, tryby,
        rady.length ? h('div.mapa-ttd-rady', { role: 'group', 'aria-label': 'Najlepsze towary' },
          rady.slice(0, 4).map((x) => h('button' + (x.r.towar === n.towar && !['zaklad', 'kontrakt'].includes(n.tryb) ? '.wl' : ''), { type: 'button', 'aria-pressed': String(x.r.towar === n.towar && !['zaklad', 'kontrakt'].includes(n.tryb)),
            onclick: () => { if (n.tryb !== 'fracht') n.tryb = 'handel'; wybierz(x.r.towar); } },
            h('span', x.r.towar_nazwa), h('b', `ok. ${plus(x.zysk)}`)))) : h('p.slaby', `Na tej trasie żaden towar z ${X} nie daje zysku według dzisiejszych cen.`),
        doWziecia.length ? h('div.mapa-ttd-rady', { role: 'group', 'aria-label': `Towary z twoich zakładów na ${X}` }, doWziecia.map((k) => {
          const z = zrodla.filter((x) => x.towar === k), wl = n.wlasny && n.towar === k;
          return h('button' + (wl ? '.wl' : ''), { type: 'button', 'aria-pressed': String(wl), onclick: () => {
            if (n.towar !== k) Object.assign(n, { towar: k, ilosc: 0 });
            if (n.tryb === 'fracht') n.tryb = 'handel';
            n.wlasny = true; rysujProjekt();
          } }, h('span', `Z: ${z.map((x) => x.nazwa).join(', ')}`), h('b', z[0].towar_nazwa));
        })) : null,
        dlaZakladu.length ? h('div.mapa-ttd-rady', { role: 'group', 'aria-label': `Surowce dla twoich zakładów na ${Y}` }, [...new Set(dlaZakladu.map((z) => z.towar))].map((k) => {
          const z = dlaZakladu.filter((x) => x.towar === k), wl = n.tryb === 'zaklad' && n.towar === k;
          return h('button' + (wl ? '.wl' : ''), { type: 'button', 'aria-pressed': String(wl), onclick: () => wezDlaZakladu(k) },
            h('span', `Dla: ${z.map((x) => x.nazwa).join(', ')}`), h('b', rX.find((r) => r.towar === k).towar_nazwa));
        })) : null,
        dlaKontraktu.length ? h('div.mapa-ttd-rady', { role: 'group', 'aria-label': `Materiały na kontrakt na ${Y}` }, [...new Set(dlaKontraktu.map((x) => x.pozycja.towar))].map((k) => {
          const x = dlaKontraktu.find((y) => y.pozycja.towar === k), wl = n.tryb === 'kontrakt' && n.towar === k;
          return h('button' + (wl ? '.wl' : ''), { type: 'button', 'aria-pressed': String(wl), onclick: () => { Object.assign(n, { towar: k, tryb: 'kontrakt', ilosc: 0 }); rysujProjekt(); } },
            h('span', x.pozycja.nazwa), h('b', 'na kontrakt'));
        })) : null,
        czemu,
        h('div.mapa-ttd-pole', h('label.maly-tekst', 'Towar'), wybor),
        h('div.mapa-ttd-dwa',
          h('div.mapa-ttd-pole', h('label.maly-tekst', `Ładunek [${jednostkaTowaru(n.towar)}]${Number.isFinite(maks) ? `, maks. ${liczba(maks)}` : ''}`), ilosc),
          n.tryb === 'fracht' ? h('div.mapa-ttd-pole', h('label.maly-tekst', `Opłata [${cenaJednostki(n.towar)}] `, przyciskiMaks[nr]), oplata) : null),
        wydaje.length && n.tryb !== 'fracht' ? h('div.mapa-ttd-chipy', [[false, 'Kupuje na rynku'], [true, 'Z mojego zakładu']].map(([z, nazwa]) =>
          h('button.mapa-ttd-chip' + (!!n.wlasny === z ? '.wl' : ''), { type: 'button', 'aria-pressed': String(!!n.wlasny === z), onclick: () => { n.wlasny = z; rysujProjekt(); } }, nazwa))) : null,
        n.wlasny ? h('div.mapa-ttd-uwaga.maly-tekst', wydaje.map((z) => h('div', h('b', z.nazwa), ` daje ${liczba(z.na_dobe)} t na dobę, w magazynie ${liczba(z.jest_t)} t.`)),
          h('div.slaby', 'Zakład odłoży towar dla statku. Czego zabraknie, firma kupi na rynku.')) : null,
        h('div.mapa-ttd-chipy', [['handel', 'Handel własny', 'Firma kupuje towar i sprzedaje go na miejscu'], ['fracht', 'Fracht', 'Wozisz cudzy ładunek za opłatę od tony'],
          ...(odbiera.length ? [['zaklad', 'Do mojego zakładu', 'Firma kupuje towar i rozładowuje go w magazynie swojego zakładu, bez sprzedaży']] : []),
          ...(wKontrakcie ? [['kontrakt', 'Na kontrakt', 'Firma oddaje towar Imperium na budowę okrętu i dostaje więcej niż na rynku']] : [])]
          .map(([k, nazwa, opis]) => h('button.mapa-ttd-chip' + (n.tryb === k ? '.wl' : ''), { type: 'button', title: opis, 'aria-pressed': String(n.tryb === k), onclick: () => {
            n.tryb = k;
            if (k === 'fracht' && !n.oplata) n.oplata = doSetnych(cenyBazowe(rX, rY, n.towar, n.ilosc)?.maks || 0);
            rysujProjekt();
          } }, nazwa))),
        n.tryb === 'zaklad' ? h('div.mapa-ttd-uwaga.maly-tekst', odbiera.map((z) => h('div', h('b', z.nazwa), ` zużywa ${liczba(z.na_dobe)} t na dobę, ma ${liczba(z.jest_t)} t, przyjmie jeszcze ${liczba(z.miejsce_t)} t.`)),
          h('div.slaby', 'Co się nie zmieści, statek sprzeda na rynku.')) : null,
        n.tryb === 'kontrakt' ? h('div.mapa-ttd-uwaga.maly-tekst', zamowione.length
          ? zamowione.map((x) => h('div', h('b', x.kontrakt.okret), `, etap ${x.etap.nazwa}: brakuje ${liczba(x.pozycja.ilosc_t - x.pozycja.dost_t)} t${x.pozycja.lekkie ? ' w puli dla małych statków' : ''}.`))
          : h('div', 'Bieżący etap nie potrzebuje teraz tego towaru, statek sprzeda go na rynku.'),
          h('div.slaby', 'Nadwyżkę przyjmuje rynek. Na następny etap i okręt statek powiezie bez nowych poleceń.')) : null,
        wym?.unikat ? h('div.mapa-ttd-uwaga.maly-tekst', h('b', 'Towar unikalny'),
          h('div', [wym.ladunek_max_t ? `najwyżej ${liczba(wym.ladunek_max_t)} t na kurs` : null,
            wym.kapitan_min_ranga ? `kapitan z Pilotażem kosmicznym albo Astronawigacją co najmniej ${wym.kapitan_min_ranga}` : null, wym.warunki || null].filter(Boolean).join(' · ')),
          wym.kapitan_min_ranga && st ? (ranga == null ? h('div.mapa-ttd-uwaga-zla', 'Statek nie ma kapitana.')
            : h(ranga < wym.kapitan_min_ranga ? 'div.mapa-ttd-uwaga-zla' : 'div.mapa-ttd-uwaga-ok', `Kapitan ma rangę ${ranga}${ranga < wym.kapitan_min_ranga ? ' — za mało.' : ' — wystarczy.'}`)) : null) : null,
        wyniki[nr]);
    }

    // --- podsumowanie: liczby z serwera (czasy portów, ceny z zapasami); do odpowiedzi — szacunek z cen bazowych ---
    const podsumowanie = h('div.mapa-ttd-kafle.duze'), szczegoly = h('div.slaby.maly-tekst'), uwagi = h('div');
    const ceny = (nr) => czasy?.ceny?.[nr ? 'powrot' : 'tam'] || (nr ? cenyBazowe(rB, rA, pr.powrot?.towar, pr.powrot?.ilosc) : cenyBazowe(rA, rB, pr.tam.towar, pr.tam.ilosc));
    const liczTeraz = () => {
      if (!gotowePlanety) return;
      const nogi = [pr.tam, pr.powrot];
      const dostawy = nogi.some((n) => n?.towar && (n.tryb === 'zaklad' || n.wlasny));
      let suma = 0, pelna = true, zakup = 0;
      nogi.forEach((n, nr) => {
        if (!n?.towar) return;
        const c = ceny(nr), w = wynikNogi(n, c);
        if (w.zysk === null) pelna = false; else suma += w.zysk;
        if (c && n.tryb !== 'fracht' && !n.wlasny) zakup = Math.max(zakup, n.ilosc * c.a);
        if (przyciskiMaks[nr]) przyciskiMaks[nr].textContent = c ? `(wstaw maks. ${cenaT(doSetnych(c.maks))})` : '';
        wyczysc(wyniki[nr]).append(h('div.slaby', cenyTekst(n, c)), h('div', przepisyNogi(n, c)), w.zysk !== null ? h('div', taniejTekst(n, w.zysk) || 'Zysk na kurs: ', h('b' + klasaWyniku(w.zysk), plus(w.zysk)))
          : c ? h('div.status-nieobecny', 'Opłata za wysoka — odbiorcy nie zapłacą.') : '');
      });
      const obieg = czasy?.obieg_s;
      const doba = obieg && pelna ? suma * 86400 / obieg - (st?.utrzymanie_kr_doba || 0) : null;
      const saldo = stanFirm?.firmy.find((f) => f.id === firmaId)?.saldo;
      wyczysc(podsumowanie).append(
        kafelek(dostawy ? 'Korzyść na dobę' : 'Zysk na dobę', doba === null ? '—' : plus(doba), doba === null ? '' : klasaWyniku(doba), st?.utrzymanie_kr_doba ? 'po utrzymaniu statku' : ''),
        kafelek(dostawy ? 'Korzyść na obieg' : 'Zysk na obieg', pelna ? plus(suma) : '—', pelna ? klasaWyniku(suma) : '', pr.powrot ? 'tam i z powrotem' : 'powrót pusty'),
        kafelek('Cały obieg', obieg ? ileCzasu(obieg) : '…', '', obieg ? `${liczba(86400 / obieg, 2)} na dobę` : ''),
        kafelek('Zakup ładunku', zakup ? krKrotko(zakup) : '—', zakup && saldo != null && zakup > saldo ? '.status-nieobecny' : '',
          zakup && saldo != null ? `na rachunku ${krKrotko(saldo)}` : ''));
      const port = (nazwa, j, sek, co) => `${nazwa}: ${co} ${ileCzasu(sek)}${j ? ` (port ${j}/5)` : ''}`;
      wyczysc(uwagi);
      wyczysc(szczegoly);
      if (!czasy) return;
      szczegoly.append([`lot w jedną stronę ${ileCzasu(czasy.lot_s)}`, port(pr.a, czasy.jakosc_a, czasy.ladunek_s, 'załadunek'), port(pr.b, czasy.jakosc_b, czasy.rozladunek_s, 'rozładunek'),
        ...(pr.powrot ? [port(pr.b, null, czasy.p_ladunek_s, 'załadunek powrotu'), port(pr.a, null, czasy.p_rozladunek_s, 'rozładunek powrotu')] : [])].join(' · '));
      for (const [sek, zapas, X] of [[czasy.czekanie_s, czasy.dostepne_t, pr.a], [czasy.p_czekanie_s, czasy.p_dostepne_t, pr.b]]) {
        if (sek > 0) uwagi.append(h('div.mapa-ttd-alert', `${X} ma w magazynach tylko ${liczba(zapas || 0)} t — statek poczeka ${ileCzasu(sek)} na produkcję. Zmniejsz ładunek, żeby latał szybciej.`));
      }
      if (pr.powrot && czasy.powrot_dostepny === false) uwagi.append(h('div.mapa-ttd-alert', 'Biuro portowe nie przyjmuje jeszcze tras z ładunkiem powrotnym (kod 029).'));
    };
    let zegarCzasow = null;
    const licz = () => {
      liczTeraz();
      clearTimeout(zegarCzasow);
      if (!gotowePlanety || !pr.tam.towar) return;
      zegarCzasow = setTimeout(async () => {
        const par = parametryKursu({ a: pr.a, b: pr.b, firma_id: firmaId || '', statek_id: statekId || '', towar: pr.tam.towar, ilosc_t: pr.tam.ilosc, tryb: pr.tam.tryb, z_zakladu: pr.tam.wlasny,
          powrot: pr.powrot?.towar ? { towar: pr.powrot.towar, ilosc_t: pr.powrot.ilosc, tryb: pr.powrot.tryb, z_zakladu: pr.powrot.wlasny } : null });
        const nr = ++zapytanie;
        try { const d = await dajKurs(par); if (projekt === pr && moj === rysowanie && nr === zapytanie) { czasy = d; liczTeraz(); } } catch { /* bez serwera zostaje szacunek */ }
      }, 250);
    };

    const kartaTam = karta(0), kartaPowrot = karta(1);
    const info = h('div', { 'data-ttd-blad': '1' }, bladDanych ? h('div.komunikat.blad', bladDanych) : null);
    const gotowe = !!st && gotowePlanety && !!pr.tam.towar && (!pr.powrot || !!pr.powrot.towar);
    const zapisz = async (status, przycisk) => {
      const noga = (n) => ({ towar: n.towar, ilosc_t: n.ilosc, tryb: n.tryb, oplata_kr_t: n.tryb === 'fracht' ? n.oplata : 0, z_zakladu: !!n.wlasny });
      przycisk.disabled = true; zakladyPamiec = kontraktyPamiec = null;
      try {
        trasy = (await api('ttd_trasa_zapisz', { id: pr.id, firma_id: firmaId, statek_id: statekId, a: pr.a, b: pr.b, status, ...noga(pr.tam),
          powrot: pr.powrot ? noga(pr.powrot) : null })).trasy || [];
        wczytajPkb();
        otworzStatek(firmaId, statekId);
        przerysuj();
        okno.scrollTop = 0;
      } catch (e) { przycisk.disabled = false; bladOkna(e); }
    };
    const dziala = pr.status === 'aktywna';
    // Inne planety działającej trasy: zmiana wchodzi po bieżącym kursie.
    const obecna = dziala ? trasy.find((t) => t.id === pr.id) : null;
    const innyStatek = !!obecna && `${obecna.firma_id}|${obecna.statek_id}` !== pr.statek;
    const poKursie = !!obecna && !innyStatek && gotowePlanety && (pr.a !== obecna.a || pr.b !== obecna.b);
    pokazOkno(
      h('div.mapa-ttd-okno-glowa',
        pr.id && st ? h('button.mapa-publ-przycisk', { type: 'button', title: 'Wróć do statku', 'aria-label': 'Wróć do statku', onclick: () => otworzStatek(firmaId, statekId) }, '‹') : null,
        h('div', h('h2', pr.id ? 'Zmiana trasy' : 'Nowa trasa'), h('span.slaby', gotowePlanety ? `${pr.a} ${pr.powrot ? '⇄' : '→'} ${pr.b}` : 'Wybierz statek i dwie planety')), przyciskZamknij()),
      info, spis,
      h('div.mapa-ttd-trzy', h('div.mapa-ttd-pole', h('label.maly-tekst', 'Statek'), wyborStatku), polePlanety('a', 'Skąd'), polePlanety('b', 'Dokąd')),
      zajety ? h('div.mapa-ttd-alert', `Ten statek obsługuje teraz trasę ${nazwaTrasy(zajety)}. Uruchomisz nową, gdy ją wstrzymasz — na razie zapisz szkic.`) : null,
      poKursie ? h('div.mapa-ttd-alert.zwykly', `Statek najpierw skończy obecny kurs. Zmieni trasę ${koniecPracy(obecna)}, a potem poleci na ${pr.a}.`) : null,
      innyStatek ? h('div.mapa-ttd-alert', 'Zmieniasz statek działającej trasy: obecny od razu stanie w najbliższym porcie i porzuci kurs. Żeby go nie przerywać, zaplanuj nową trasę dla drugiego statku.') : null,
      h('div.mapa-ttd-kierunki', kartaTam, kartaPowrot),
      gotowePlanety ? podsumowanie : null, gotowePlanety ? szczegoly : null, uwagi,
      h('div.mapa-ttd-akcje',
        h('button.przycisk.maly', { type: 'button', disabled: !gotowe || !!zajety, onclick: (e) => zapisz('aktywna', e.currentTarget) }, poKursie ? 'Zmień po tym kursie' : dziala ? 'Zapisz zmiany' : 'Zapisz i uruchom'),
        dziala ? null : h('button.przycisk.maly.drugi', { type: 'button', disabled: !gotowe, onclick: (e) => zapisz(pr.status, e.currentTarget) }, pr.id ? 'Zapisz bez uruchamiania' : 'Zapisz szkic'),
        h('span.slaby.maly-tekst.mapa-ttd-notowania', 'Ceny z dzisiejszych notowań.')));
    licz();
  }

  // ---------- towary: kategorie, wybór towaru, hologram nadwyżek (niebieski) i niedoborów (czerwony) ----------

  async function wybierzTowar(t, szczegoly) {
    wyczysc(szczegoly).append(h('p.slaby.maly-tekst', `Liczę bilans: ${t.nazwa}…`));
    try {
      const d = await api('publiczne_towar', undefined, { towar: t.kod });
      const planety = new Map();
      for (const r of [...(d.producenci || []), ...(d.odbiorcy || [])]) {
        const b = (r.produkcja_t_doba || 0) - (r.zuzycie_t_doba || 0);
        planety.set(m.norm(r.planeta), { planeta: r.planeta, bilans: b, prod: r.produkcja_t_doba || 0, zuz: r.zuzycie_t_doba || 0, cena: r.cena_kr_t });
      }
      towarWybrany = { ...t, planety, maks: Math.max(1, ...[...planety.values()].map((p) => Math.abs(p.bilans))) };
      rysujLegende();
      m.odswiez();
      const nadwyzki = [...planety.values()].filter((p) => p.bilans > 0).sort((a, b) => b.bilans - a.bilans);
      const niedobory = [...planety.values()].filter((p) => p.bilans < 0).sort((a, b) => a.bilans - b.bilans);
      const wiersz = (p) => h('li.mapa-ttd-bilans', { onclick: () => m.doPlanety?.(p.planeta) },
        h('span.rozpycha', p.planeta), h('b', `${p.bilans > 0 ? '+' : '−'}${iloscTowaru(Math.abs(p.bilans), t.kod)}/d`), h('span.slaby', `${cenaT(p.cena)} ${cenaJednostki(t.kod)}`));
      const tania = nadwyzki.length ? Math.min(...nadwyzki.map((p) => p.cena)) : null;
      const droga = niedobory.length ? Math.max(...niedobory.map((p) => p.cena)) : null;
      wyczysc(szczegoly).append(
        h('div.mapa-ttd-towar-glowa', h('i', { style: `background:${kolor(t.kategoria)}` }), h('b.rozpycha', t.nazwa),
          h('button.mapa-publ-przycisk', { type: 'button', title: 'Wyczyść z mapy', 'aria-label': 'Wyczyść z mapy',
            onclick: () => { towarWybrany = null; rysujLegende(); m.odswiez(); otworzTowary(); } }, '×')),
        h('div.slaby.maly-tekst', `${nazwaKategorii(t.kategoria)} · giełda CDEX ${liczba(t.cena_cdex_kr_t ?? t.cena_bazowa_kr_t)} ${cenaJednostki(t.kod)}`
          + (tania !== null && droga !== null ? ` · od ${cenaT(tania)} do ${cenaT(droga)} ${cenaJednostki(t.kod)}` : '')),
        h('div.mapa-ttd-kolumny',
          h('div', h('div.mapa-ttd-naglowek.nadwyzka', `Nadwyżka · ${nadwyzki.length}`),
            nadwyzki.length ? h('ul.lista', nadwyzki.slice(0, 12).map(wiersz)) : h('p.slaby.maly-tekst', 'Nikt nie ma nadwyżki.')),
          h('div', h('div.mapa-ttd-naglowek.niedobor', `Niedobór · ${niedobory.length}`),
            niedobory.length ? h('ul.lista', niedobory.slice(0, 12).map(wiersz)) : h('p.slaby.maly-tekst', 'Nikt nie zgłasza niedoboru.'))),
        h('p.slaby.maly-tekst', 'Na mapie: niebieski — nadwyżka (produkcja ponad zużycie), czerwony — niedobór. Wielkość = tony na dobę.'));
    } catch (e) { wyczysc(szczegoly).append(h('div.komunikat.blad', e.message)); }
  }

  async function otworzTowary(kod = null) {
    if (kod) { kategoriaTowarow = ''; szukanyTowar = ''; towarWybrany = null; }
    const kafelki = h('div.mapa-ttd-kafelki');
    const chipy = h('div.mapa-ttd-chipy');
    const szczegoly = h('div.mapa-ttd-szczegoly');
    const szukaj = h('input.mapa-ttd-szukaj', { placeholder: 'Szukaj towaru', value: szukanyTowar, oninput: () => { szukanyTowar = szukaj.value; rysujKafelki(); } });
    otworzPanel('towary', gosc ? 'Towary' : 'Transport', chipy, szukaj, kafelki, szczegoly);
    if (!listaTowarow) {
      kafelki.append(h('p.slaby.maly-tekst', 'Ładowanie towarów…'));
      try { listaTowarow = (await api('publiczne_towary')).towary || []; } catch (e) { wyczysc(kafelki).append(h('div.komunikat.blad', e.message)); return; }
    }
    if (kod) {
      const t = listaTowarow.find(t => t.kod === kod);
      if (t) towarWybrany = { ...t, planety: new Map(), maks: 1 };
    }
    const kategorie = [...new Set(listaTowarow.map((t) => t.kategoria))].sort((a, b) => nazwaKategorii(a).localeCompare(nazwaKategorii(b), 'pl'));
    const rysujChipy = () => wyczysc(chipy).append(
      h('button.mapa-ttd-chip' + (!kategoriaTowarow ? '.wl' : ''), { type: 'button', onclick: () => { kategoriaTowarow = ''; rysujChipy(); rysujKafelki(); } }, 'wszystkie'),
      ...kategorie.map((k) => h('button.mapa-ttd-chip' + (kategoriaTowarow === k ? '.wl' : ''), { type: 'button', onclick: () => { kategoriaTowarow = k; rysujChipy(); rysujKafelki(); } },
        h('i', { style: `background:${kolor(k)}` }), nazwaKategorii(k))));
    function rysujKafelki() {
      const f = szukanyTowar.trim().toLowerCase();
      const widoczne = listaTowarow.filter((t) => (!kategoriaTowarow || t.kategoria === kategoriaTowarow) && (!f || t.nazwa.toLowerCase().includes(f) || t.kod.includes(f)));
      wyczysc(kafelki).append(...(widoczne.length ? widoczne.map((t) => h('button.mapa-ttd-kafelek' + (towarWybrany?.kod === t.kod ? '.wl' : ''), {
        type: 'button', style: `--kolor:${kolor(t.kategoria)}`, onclick: () => { towarWybrany = { ...t, planety: new Map(), maks: 1 }; rysujKafelki(); wybierzTowar(t, szczegoly); } },
        h('span.mapa-ttd-kafelek-nazwa', t.nazwa), h('span.mapa-ttd-kafelek-cena', `${liczba(t.cena_cdex_kr_t ?? t.cena_bazowa_kr_t)} ${cenaJednostki(t.kod)}`))) : [h('p.slaby.maly-tekst', 'Brak towarów.')]));
    }
    rysujChipy();
    rysujKafelki();
    if (towarWybrany) wybierzTowar(towarWybrany, szczegoly);
  }

  // ---------- spółki giełdy CDEX: branża, siedziba, kurs ----------
  let spolki = null, branzaSpolek = '';
  let spolkiKiedy = 0;
  async function wczytajSpolki() {
    if (!spolki || Date.now() - spolkiKiedy > 60000) { spolki = (await api('ttd_spolki')).spolki || []; spolkiKiedy = Date.now(); } // kursy zmieniają się co dobę świata
    return spolki;
  }
  const wierszSpolki = (s, zPlaneta) => h('li',
    h('div.rzad', h('b.rozpycha', s.nazwa), h('span', `${s.symbol} ${liczba(s.kurs, 2)} kr`)),
    h('div.slaby.maly-tekst', [s.branza, s.towary.join(', ')].filter(Boolean).join(' · '),
      s.zmiana_30 === null ? null : h('span' + klasaWyniku(s.zmiana_30), ` · 30 dni ${s.zmiana_30 < 0 ? '−' : '+'}${liczba(Math.abs(s.zmiana_30) * 100, 1)}%`)),
    zPlaneta && s.siedziba ? h('button.przycisk.maly.drugi', { type: 'button', onclick: () => m.doPlanety?.(s.siedziba) }, `Siedziba: ${s.siedziba}`) : null);
  async function otworzSpolki() {
    const chipy = h('div.mapa-ttd-chipy'), lista = h('ul.lista', h('li.slaby.maly-tekst', 'Łączenie z giełdą…'));
    otworzPanel('spolki', gosc ? 'Spółki' : 'Transport', chipy, lista);
    let d;
    try { d = await wczytajSpolki(); } catch (e) { wyczysc(lista).append(h('li', h('div.komunikat.blad', e.message))); return; }
    const branze = [...new Set(d.map((s) => s.branza))].sort((a, b) => a.localeCompare(b, 'pl'));
    const rysujSpolki = () => {
      wyczysc(chipy).append(...['', ...branze].map((b) => h('button.mapa-ttd-chip' + (branzaSpolek === b ? '.wl' : ''), { type: 'button', onclick: () => { branzaSpolek = b; rysujSpolki(); } }, b || 'wszystkie')));
      wyczysc(lista).append(...d.filter((s) => !branzaSpolek || s.branza === branzaSpolek).map((s) => wierszSpolki(s, true)));
    };
    rysujSpolki();
  }

  function znacznikBilansu(g, p, sx, sy) {
    const nadwyzka = p.bilans > 0;
    const c = nadwyzka ? '#4da6ff' : '#ff4d5e';
    const r = 5 + 26 * Math.sqrt(Math.abs(p.bilans) / towarWybrany.maks);
    g.save();
    g.globalCompositeOperation = 'lighter';
    const gr = g.createRadialGradient(sx, sy, 0, sx, sy, r * 1.6);
    gr.addColorStop(0, c + '99'); gr.addColorStop(0.55, c + '44'); gr.addColorStop(1, c + '00');
    g.fillStyle = gr;
    g.beginPath(); g.arc(sx, sy, r * 1.6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = c + 'dd'; g.lineWidth = 1.2;
    g.beginPath(); g.arc(sx, sy, r, 0, Math.PI * 2); g.stroke();
    g.setLineDash([2, 4]); g.strokeStyle = c + '88';
    g.beginPath(); g.arc(sx, sy, r + 4, 0, Math.PI * 2); g.stroke();
    g.restore();
    if (r >= 10 && m.skala() >= 0.03) {
      g.save();
      g.font = `10px ${m.kroj()}`; g.textAlign = 'center'; g.fillStyle = c;
      m.napis(g, `${nadwyzka ? '+' : '−'}${tKrotko(Math.abs(p.bilans))}`, sx, sy + r + 14, { waga: 2 });
      g.restore();
    }
  }

  // Ile firma może wydać: rachunek, a w świecie z księgą także wolny limit kredytu.
  const srodkiFirmy = (f) => f.saldo + (stanFirm?.kredyt?.od_majatku && !f.zalegle ? Math.max(0, f.kredyt_limit - f.kredyt) : 0);

  // ---------- firma przewozowa i stocznia (OpenTTD: założenie firmy z kredytem, zakup pojazdu w doku) ----------
  const kwota = (n) => krKrotko(n);
  async function wczytajFirmy() { stanFirm = await api('ttd_firmy'); statki = null; return stanFirm; }

  function formularzZalozenia(d) {
    const nazwa = h('input', { placeholder: 'np. Corellian Express', maxlength: 80 });
    let siedziba = '';
    const siedzibaEl = h('b.rozpycha', '—');
    const info = h('div');
    const wybierz = h('button.przycisk.maly.drugi', { type: 'button', onclick: () => {
      siedzibaEl.textContent = '— kliknij planetę na mapie —';
      wyborPlanety = (p) => { siedziba = p.nazwa; siedzibaEl.textContent = p.nazwa; wybierz.textContent = 'Zmień'; wyborPlanety = null; return true; };
    } }, 'Wybierz na mapie');
    return h('div.mapa-ttd-blok',
      h('p.maly-tekst', `Zakładasz firmę przewozową. Bank Galaktyczny daje kredyt startowy ${kwota(d.kredyt.start)}`
        + ` (limit ${d.kredyt.od_majatku ? `rośnie z wartością floty, najwyżej ${kwota(d.kredyt.maks)}` : kwota(d.kredyt.maks)}, ${liczba(d.kredyt.procent_rok, 1)}% rocznie). ${d.statki_start ? `Na start dostajesz też ${d.statki_start} lekkich frachtowców YT-1300. Czekają w siedzibie firmy.` : 'Za te pieniądze kupisz pierwsze statki w stoczni.'}`),
      h('div.mapa-ttd-pole', h('label.maly-tekst', 'Nazwa firmy'), nazwa),
      h('div.mapa-ttd-pole', h('label.maly-tekst', 'Siedziba'), h('div.rzad', { style: 'gap:6px' }, siedzibaEl, wybierz)),
      h('button.przycisk.maly', { type: 'button', onclick: async () => {
        try {
          await api('ttd_firma_zaloz', { nazwa: nazwa.value, siedziba });
          otworzFirme(d.statki_start ? 'Firma założona. Kredyt jest na rachunku, a frachtowce czekają w siedzibie — wyznacz im trasy.' : 'Firma założona. Kredyt startowy jest na rachunku — kup pierwszy statek w stoczni.');
        } catch (e) { wyczysc(info).append(h('div.komunikat.blad', e.message)); }
      } }, 'Załóż firmę'),
      info);
  }

  // ---------- początek firmy: dwanaście historii (api/ttd_scenariusze.php), każda z inną flotą; siedziba dowolna ----------
  const wybor = { kod: '', planeta: '', nazwa: '', okolica: '' }; // zostaje po zamknięciu okna

  // Wszystkie historie, od tej, której stocznia leży najbliżej planety. Siedziba może być dowolna, kolejność tylko podpowiada.
  function historieDla(d, nazwa) {
    const p = m.planeta(nazwa);
    if (!p) return d.scenariusze;
    return d.scenariusze.map((s) => { const st = m.planeta(s.stocznia); return { s, o: st ? Math.hypot(st.x - p.x, st.y - p.y) : Infinity }; })
      .sort((a, b) => a.o - b.o).map((x) => x.s);
  }
  function wskazPlanete(tekst, gotowe, anuluj) {
    wyborPlanety = (p) => { wyborPlanety = null; if (okno.hidden) return false; gotowe(p.nazwa); return true; };
    pokazOkno(h('span.rozpycha', tekst), h('button.przycisk.maly.drugi', { type: 'button', onclick: () => { wyborPlanety = null; anuluj(); } }, 'Anuluj'));
    okno.classList.add('wybor');
  }
  function flotaHistorii(d, s) {
    const statkiH = s.flota.map((x) => ({ ...x, k: d.katalog.find((k) => k.kod === x.klasa) || {} }));
    const suma = (pole) => statkiH.reduce((r, x) => r + (x.k[pole] || 0), 0);
    return { statkiH, tony: suma('ladownosc_t'), doba: suma('utrzymanie_kr_doba') };
  }
  const ileStatkow = (n) => `${n} ${n === 1 ? 'statek' : n % 10 >= 2 && n % 10 <= 4 && (n < 12 || n > 14) ? 'statki' : 'statków'}`;

  function oknoHistorii(d) {
    oknoStatek = null; projekt = null; czekaNa = null; rysowanie++;
    const lista = wybor.okolica ? historieDla(d, wybor.okolica) : d.scenariusze;
    pokazOkno(h('div.mapa-ttd-okno-glowa', h('h2', 'Jak to się zaczęło?'), przyciskZamknij()),
      h('div.rzad', { style: 'gap:8px;flex-wrap:wrap' },
        h('span.rozpycha.slaby', wybor.okolica ? `Siedziba: ${wybor.okolica}. Najbliżej są historie z góry listy.` : 'Każda historia to inna flota. Siedzibę wybierzesz dowolnie.'),
                h('button.przycisk.maly.drugi', { type: 'button', onclick: () => wskazPlanete('Kliknij na mapie planetę, na której chcesz mieć siedzibę',
          (n) => { wybor.okolica = wybor.planeta = n; oknoHistorii(d); }, () => oknoHistorii(d)) }, 'Wskaż planetę na mapie')),
      h('div.mapa-ttd-historie', lista.map((s) => {
        const f = flotaHistorii(d, s);
        return h('button.mapa-ttd-historia', { type: 'button', onclick: () => { wybor.kod = s.kod; oknoHistoria(d, s); } },
          h('b', s.tytul), h('span.mapa-ttd-historia-dane', `${s.stocznia} · ${ileStatkow(s.flota.length)} · ${liczba(f.tony)} t`), h('span', s.profil));
      })));
    okno.scrollTop = 0;
  }

  function oknoHistoria(d, s) {
    const f = flotaHistorii(d, s);
    if (!wybor.planeta) wybor.planeta = s.planety[0];
    const info = h('div');
    const nazwa = h('input', { placeholder: 'np. Corellian Express', maxlength: 80, value: wybor.nazwa, oninput: () => { wybor.nazwa = nazwa.value; } });
    const planety = h('div.mapa-ttd-chipy');
    const rysujPlanety = () => wyczysc(planety).append(...[...new Set([...s.planety, wybor.planeta])].map((n) =>
      h('button.mapa-ttd-chip' + (n === wybor.planeta ? '.wl' : ''), { type: 'button', onclick: () => { wybor.planeta = n; rysujPlanety(); } }, n)),
    h('button.mapa-ttd-chip', { type: 'button', onclick: () => wskazPlanete('Kliknij na mapie planetę, na której chcesz mieć siedzibę',
      (n) => { wybor.planeta = n; oknoHistoria(d, s); }, () => oknoHistoria(d, s)) }, 'Inna na mapie…'));
    rysujPlanety();
    const zaloz = h('button.przycisk', { type: 'button', onclick: async () => {
      zaloz.disabled = true;
      try {
        await api('ttd_firma_zaloz', { nazwa: nazwa.value, siedziba: wybor.planeta, scenariusz: s.kod });
        const gdzie = wybor.planeta;
        Object.assign(wybor, { kod: '', planeta: '', nazwa: '', okolica: '' });
        zamknijOkno();
        otworzFirme(`Firma działa. Flota czeka na ${gdzie}. Wyznacz statkom trasy.`);
      } catch (e) { zaloz.disabled = false; wyczysc(info).append(h('div.komunikat.blad', e.message)); info.scrollIntoView({ block: 'nearest' }); }
    } }, 'Zakładam firmę');
    pokazOkno(h('div.mapa-ttd-okno-glowa', h('h2', s.tytul), h('button.przycisk.maly.drugi', { type: 'button', onclick: () => oknoHistorii(d) }, '← Inna historia'), przyciskZamknij()),
      h('p.mapa-ttd-historia-tekst', s.historia),
      h('div', { 'data-ttd-blad': '' }),
      h('div.mapa-ttd-kafle.cztery',
        h('div', h('small', 'Flota'), h('b', ileStatkow(s.flota.length))), h('div', h('small', 'Ładowność'), h('b', `${liczba(f.tony)} t`)),
        h('div', h('small', 'Gotówka'), h('b', kwota(s.gotowka))), h('div', h('small', 'Utrzymanie floty'), h('b', `${liczba(f.doba)} kr/d`))),
      h('table.tabela.mapa-ttd-flota-startowa', h('tr', h('th', 'Statek'), h('th', 'Typ'), h('th', 'Ładownia'), h('th', 'Hipernapęd')),
        f.statkiH.map((x) => h('tr', h('td', x.nazwa), h('td.slaby', x.k.nazwa || x.klasa), h('td', `${liczba(x.k.ladownosc_t || 0)} t`), h('td', liczba(x.k.hipernaped || 0, 2))))),
      h('div.mapa-ttd-pole', h('label.maly-tekst', 'Siedziba'), planety),
      h('div.mapa-ttd-pole', h('label.maly-tekst', 'Nazwa firmy'), nazwa),
      h('p.slaby.maly-tekst', `Bank Galaktyczny dokłada kredyt startowy ${kwota(d.kredyt.start)} na ${liczba(d.kredyt.procent_rok, 1)}% rocznie.`),
      info, zaloz);
    okno.scrollTop = 0;
  }

  function zapowiedzHistorii(d) {
    return h('div.mapa-ttd-blok', h('p.maly-tekst', 'Każda firma ma swój początek. Wybierz swój: od niego zależą flota, siedziba i pierwsza gotówka.'),
      h('button.przycisk.maly', { type: 'button', onclick: () => oknoHistorii(d) }, 'Wybierz początek'));
  }

  // Karta firmy w zakładkach: Finanse i Kapitanowie (ostatnio wybrana zostaje); statki i trasy ma zakładka Statki.
  function kartaFirmy(f, d) {
    const info = h('div');
    // Kredyt bez przeładowania panelu: liczby zmieniają się od razu po kliknięciu, żądania idą do banku po kolei,
    // więc można klikać szybko. Odmowa banku cofa tylko tę jedną transzę.
    let wToku = 0, kolejka = Promise.resolve();
    const kredyt = (zmiana) => {
      wyczysc(info);
      wToku += zmiana;
      odswiezFinanse();
      kolejka = kolejka.then(async () => {
        try {
          const r = await api('ttd_kredyt', { firma_id: f.id, zmiana });
          const nowa = r.firmy?.find((x) => x.id === f.id);
          if (nowa) Object.assign(f, { saldo: nowa.saldo, kredyt: nowa.kredyt, kredyt_limit: nowa.kredyt_limit, zalegle: nowa.zalegle });
        } catch (e) { wyczysc(info).append(h('div.komunikat.blad', e.message)); }
        wToku -= zmiana;
        odswiezFinanse();
      });
    };
    const odswiezFinanse = () => { if (zakladkaFirmy === 'finanse') wyczysc(tresc).append(widoki.finanse()); };
    const wartoscFloty = f.flota.filter((x) => !x.najem).reduce((s, x) => s + (d.katalog.find((k) => k.kod === x.klasa)?.cena_kr || 0), 0);
    const zakladki = [['finanse', 'Finanse'], ['kapitanowie', 'Kapitanowie'], ['armatorzy', 'Ze statkiem'], ...(f.magazyny ? [['magazyny', 'Magazyny']] : []), ['licencje', 'Licencje']];
    const pasekZakladek = h('div.mapa-ttd-zakladki');
    const tresc = h('div.mapa-ttd-zakladka');
    const widoki = {
      finanse: () => {
        const saldo = f.saldo + wToku, dlug = f.kredyt + wToku, krok = d.kredyt.krok, limit = f.kredyt_limit ?? d.kredyt.maks;
        const pozycz = (n) => h('button.przycisk.maly.drugi', { type: 'button', disabled: dlug + n * krok > limit || f.zalegle > 0, onclick: () => kredyt(n * krok) }, kwota(n * krok));
        const splac = (n) => h('button.przycisk.maly.drugi', { type: 'button', disabled: dlug < n * krok || saldo < n * krok, onclick: () => kredyt(-n * krok) }, kwota(n * krok));
        const uzyte = limit > 0 ? Math.min(100, Math.max(0, dlug / limit * 100)) : 0;
        return h('div.mapa-ttd-finanse',
          h('div.mapa-ttd-kafle',
            h('div', h('small', 'Rachunek'), h('b', { 'data-saldo-firmy': f.id }, kwota(saldo))),
            h('div', { title: 'Rachunek − kredyt + flota po cenie zakupu' }, h('small', 'Wartość firmy'), h('b', kwota(f.saldo - f.kredyt + wartoscFloty)))),
          f.zalegle > 0 ? h('div.mapa-ttd-alert', `Zaległości: ${kwota(f.zalegle)}. Spłaci je każdy następny wpływ, do tego czasu bank nie pożycza.`) : null,
          h('div.mapa-ttd-kredyt',
            h('div.mapa-ttd-kredyt-glowa', h('small', 'Kredyt'), h('span', h('b', kwota(dlug)), h('span.slaby', ` z ${kwota(limit)}`))),
            h('span.mapa-ttd-postep', h('i', { style: `width:${uzyte}%` })),
            h('div.mapa-ttd-kredyt-przyciski', h('small', 'Pożycz'), pozycz(1), pozycz(10), h('small', 'Spłać'), splac(1), splac(10)),
            h('small', wToku ? 'Bank księguje…' : d.kredyt.od_majatku ? 'Limit rośnie z flotą, raz na dobę. Gdy zabraknie na rachunku, bank sam dopłaci z wolnego limitu.' : `Oprocentowanie ${liczba(d.kredyt.procent_rok, 1)}% rocznie.`)),
          h('button.przycisk.maly', { type: 'button', onclick: () => otworzFinanse(f.id) }, 'Wykres finansów'));
      },
      kapitanowie: () => sekcjaKapitanow(f),
      armatorzy: () => sekcjaArmatorow(f, d),
      licencje: () => utworzLicencje({ firma: f.id, poZmianie: (firmy) => { if (stanFirm) stanFirm.firmy = firmy; Object.assign(f, firmy.find((x) => x.id === f.id)); } }),
      ...(f.magazyny ? { magazyny: () => utworzMagazyny({ firmy: d.firmy, firma: f.id, poZmianie: (firmy) => { if (stanFirm) stanFirm.firmy = firmy; Object.assign(f, firmy.find((x) => x.id === f.id)); } }) } : {}),
    };
    const pokaz = (k) => {
      zakladkaFirmy = widoki[k] ? k : 'finanse';
      wyczysc(pasekZakladek).append(...zakladki.map(([kk, n]) => h('button.mapa-ttd-chip' + (kk === zakladkaFirmy ? '.wl' : ''), { type: 'button', onclick: () => pokaz(kk) }, n)));
      wyczysc(tresc).append(widoki[zakladkaFirmy]());
    };
    pokaz(zakladkaFirmy);
    return h('div.mapa-ttd-blok',
      h('div.rzad', h('b.rozpycha', f.nazwa), h('span.slaby.maly-tekst', f.siedziba ? `siedziba: ${f.siedziba}` : f.profil)),
      f.poczatek ? h('div.slaby.maly-tekst', `Początek: ${f.poczatek}`) : null,
      pasekZakladek, tresc, info);
  }

  // Kapitanowie firmy: każdy statek ma kapitana — z przydziału (zwykły, rangi 0–1, w utrzymaniu statku) albo premium
  // (zatrudniony w porcie siedziby: lepsze rangi i bonusy, pensja; wozi najcenniejsze unikaty). api/ttd.php.
  // Kapitan premium przydzielony do statku czeka w porcie — bonusy działają dopiero od wejścia na pokład (api/ttd.php, migracja 108).
  function czekaNaPoklad(imie, planeta, s) {
    const kto = imie ? `${imie} czeka` : 'Czeka';
    if (!s) return `${kto} na ${planeta} — statek tam nie zawija; zmień trasę albo przydział.`;
    const teraz = terazS();
    return `${kto} na ${planeta} — wejdzie na pokład ${czasGry(s)}${s > teraz ? ` (za ${ileCzasu(s - teraz)})` : ''}; do tego czasu prowadzi kapitan z przydziału.`;
  }

  async function koniecNajmu(fid, klucz, imie) {
    if (!confirm(`Zakończyć umowę (${imie})? Kapitan odleci ze swoim statkiem, a trasy tego statku zostaną usunięte.`)) return;
    await api('ttd_najem_koniec', { firma_id: fid, klucz });
    zamknijOkno(); stanFirm = null; statki = null;
    otworzStatki(`Umowa zakończona: ${imie}.`);
  }

  // Kapitanowie z własnymi statkami: firma płaci stawkę za dobę, statek lata na jej trasach. Bez kupowania statku.
  function sekcjaArmatorow(f, d) {
    const lista = d.swiat?.kapitanowie || [];
    const blad = h('div');
    return h('div',
      h('p.slaby.maly-tekst', 'Kapitan przylatuje swoim statkiem i wozi ładunki na twoich trasach. Paliwo, załogę i naprawy opłaca sam. Stawka zostaje taka jak w dniu umowy.'), blad,
      lista.length ? h('ul.lista', lista.map((k) => h('li',
        h('div.rzad', h('b.rozpycha', k.imie), h('span.maly-tekst' + (k.najety ? '.mapa-ttd-premium' : '.slaby'), `${kwota(k.stawka)}/dobę`)),
        h('div.maly-tekst', `${k.klasa} · ${liczba(k.ladownosc_t)} t · hipernapęd ${liczba(k.hipernaped, 2)}`),
        h('div.slaby.maly-tekst', k.bonusy?.length ? k.bonusy.join(', ') : 'bez specjalności'),
        h('div.slaby.maly-tekst', k.na_sluzbie ? 'Lata dla ciebie.' : k.wolny_s > terazS() + 60 ? `${k.najety ? 'Dołączy' : 'Wolny'} za ${ileCzasu(k.wolny_s - terazS())} na ${k.planeta}, po obecnym kursie.` : `Czeka na ${k.planeta}.`),
        k.na_sluzbie ? h('button.przycisk.maly.drugi', { type: 'button', style: 'margin-top:4px', onclick: () => otworzStatek(f.id, k.statek_id) }, 'Pokaż statek')
          : k.najety ? h('button.przycisk.maly.zly', { type: 'button', style: 'margin-top:4px', onclick: () => koniecNajmu(f.id, k.klucz, k.imie).catch((e) => wyczysc(blad).append(h('div.komunikat.blad', e.message))) }, 'Zakończ umowę')
            : h('button.przycisk.maly', { type: 'button', style: 'margin-top:4px', disabled: k.zaliczka > srodkiFirmy(f), onclick: async () => {
              try { await api('ttd_najem', { firma_id: f.id, klucz: k.klucz }); otworzFirme(`Umowa podpisana: ${k.imie}. Statek dołączy na ${k.planeta}.`); } catch (e) { wyczysc(blad).append(h('div.komunikat.blad', e.message)); blad.scrollIntoView({ block: 'nearest' }); }
            } }, `Zatrudnij · zaliczka ${kwota(k.zaliczka)}`))))
        : h('p.slaby.maly-tekst', 'Nie ma teraz wolnych kapitanów ze statkami.'));
  }

  function sekcjaKapitanow(f) {
    const el = h('div');
    const tresc = h('div', h('p.slaby.maly-tekst', 'Łączenie z biurem portowym…'));
    el.append(tresc);
    const bonusy = (b) => (b?.length ? b.join(', ') : 'bez specjalności');
    const wczytaj = async (komunikat) => {
      let d, st;
      try {
        [d, st] = await Promise.all([api('ttd_kapitanowie', undefined, { firma_id: f.id }), api('ttd_statki').then((x) => x.statki || [])]);
      } catch (e) { wyczysc(tresc).append(h('p.slaby.maly-tekst', e.message)); return; }
      statki = st;
      const flota = st.filter((s) => s.firma_id === f.id && !s.id.startsWith('najem_'));
      const akcja = async (nazwa, dane, ok) => {
        try { await api(nazwa, { firma_id: f.id, ...dane }); wczytaj(ok); wczytajTrasy(); } catch (e) { wyczysc(blad).append(h('div.komunikat.blad', e.message)); }
      };
      const blad = h('div');
      wyczysc(tresc).append(
        komunikat ? h('div.komunikat.ok', komunikat) : '', blad,
        h('div.slaby.maly-tekst', 'Na statkach'),
        flota.length ? h('ul.lista', flota.map((s) => h('li',
          h('div.rzad', h('b.rozpycha', s.nazwa), s.kapitan ? h('span.maly-tekst' + (s.kapitan.premium ? '.mapa-ttd-premium' : '.slaby'), s.kapitan.premium ? 'na umowie' : 'z przydziału') : null),
          s.kapitan ? h('div.slaby.maly-tekst', `${s.kapitan.imie} · ${bonusy(s.kapitan.bonusy)}`) : null,
          s.kapitan?.czeka ? h('div.maly-tekst.mapa-ttd-premium', czekaNaPoklad(s.kapitan.czeka.imie, s.kapitan.czeka.planeta, s.kapitan.czeka.na_poklad_s)) : null)))
          : h('p.slaby.maly-tekst', 'Brak statków.'),
        h('div.slaby.maly-tekst', { style: 'margin-top:8px' }, `Zatrudnieni · ${d.zatrudnieni.length}`),
        d.zatrudnieni.length ? h('ul.lista', d.zatrudnieni.map((k) => {
          const wybor = h('select', { onchange: () => akcja('ttd_kapitan_przydziel', { osoba_id: k.osoba_id, statek_id: wybor.value }, `${k.imie}: przydział zmieniony.`) },
            h('option', { value: '' }, 'rezerwa (bez statku)'),
            flota.map((s) => h('option', { value: s.id, selected: s.id === k.statek_id }, s.nazwa)));
          return h('li',
            h('div.rzad', h('b.rozpycha', k.imie), h('span.slaby.maly-tekst', `${kwota(k.pensja_kr_doba)}/dobę`)),
            h('div.slaby.maly-tekst', [k.gatunek, k.wiek ? `${k.wiek} lat` : '', bonusy(k.bonusy)].filter(Boolean).join(' · ')),
            k.opis ? h('div.slaby.maly-tekst', k.opis) : null,
            k.statek_id && k.na_pokladzie === false ? h('div.maly-tekst.mapa-ttd-premium', czekaNaPoklad('', k.planeta, k.na_poklad_s)) : null,
            !k.statek_id && k.planeta ? h('div.slaby.maly-tekst', `W rezerwie, czeka na ${k.planeta}.`) : null,
            h('div.rzad', { style: 'gap:6px;margin-top:4px;flex-wrap:wrap' }, wybor,
              h('button.przycisk.maly.zly', { type: 'button', onclick: () => {
                if (confirm(`Zwolnić kapitana ${k.imie}? Zejdzie ze statku w najbliższym porcie, a od następnego kursu poprowadzi go kapitan z przydziału.`)) akcja('ttd_kapitan_zwolnij', { osoba_id: k.osoba_id }, `${k.imie} zwolniony.`);
              } }, 'Zwolnij')));
        })) : h('p.slaby.maly-tekst', 'Nikogo — statki prowadzą kapitanowie z przydziału.'),
        h('div.slaby.maly-tekst', { style: 'margin-top:8px' }, d.port ? `Do zatrudnienia w porcie ${d.port}` : 'Do zatrudnienia'),
        !d.port ? h('p.slaby.maly-tekst', 'Firma nie ma siedziby — kapitanów zatrudnia się w jej porcie.')
          : d.w_porcie.length ? h('ul.lista', d.w_porcie.map((k) => h('li',
            h('div.rzad', h('b.rozpycha', k.imie), h('span.slaby.maly-tekst', `${kwota(k.pensja_kr_doba)}/dobę`)),
            h('div.slaby.maly-tekst', [k.gatunek, k.wiek ? `${k.wiek} lat` : '', bonusy(k.bonusy)].filter(Boolean).join(' · ')),
            k.opis ? h('div.slaby.maly-tekst', k.opis) : null,
            h('div.rzad', { style: 'gap:6px;margin-top:4px;align-items:center;flex-wrap:wrap' },
              h('button.przycisk.maly', { type: 'button', onclick: () => akcja('ttd_kapitan_zatrudnij', { klucz: k.klucz }, `Zatrudniono: ${k.imie}. Przydziel go do statku.`) },
                `Zatrudnij · zaliczka ${kwota(k.zaliczka_kr)}`),
              h('span.slaby.maly-tekst', `odlatuje ${czasGry(k.odlot_s)}`)))))
            : h('p.slaby.maly-tekst', 'W porcie nie ma teraz wolnych kapitanów — zajrzyj później.'));
    };
    wczytaj();
    return el;
  }

  async function otworzFirme(komunikat) {
    const tresc = h('div', h('p.slaby.maly-tekst', 'Łączenie z rejestrem firm…'));
    otworzPanel('firma', 'Transport', komunikat ? h('div.komunikat.ok', komunikat) : null, tresc);
    let d;
    try { d = await wczytajFirmy(); } catch (e) { wyczysc(tresc).append(h('div.komunikat.blad', e.message)); return; }
    wyczysc(tresc);
    if (!d.zalozona && d.scenariusze?.length) { tresc.append(zapowiedzHistorii(d)); oknoHistorii(d); } else if (!d.zalozona) tresc.append(formularzZalozenia(d));
    for (const f of d.firmy) tresc.append(kartaFirmy(f, d));
  }

  async function otworzStocznie(firmaId, stocznia = '') {
    const tresc = h('div', h('p.slaby.maly-tekst', 'Łączenie ze stoczniami…'));
    otworzPanel('stocznia', 'Transport', tresc);
    let d;
    try { d = await wczytajFirmy(); } catch (e) { wyczysc(tresc).append(h('div.komunikat.blad', e.message)); return; } // ceny i place zmieniają się co dobę
    wyczysc(tresc);
    if (!d.firmy.length) {
      tresc.append(h('p.slaby.maly-tekst', 'Statki kupuje firma. Najpierw załóż firmę przewozową — dostaniesz kredyt startowy.'),
        h('button.przycisk.maly', { type: 'button', onclick: () => otworzFirme() }, 'Załóż firmę'));
      return;
    }
    const firma = d.firmy.find((f) => f.id === firmaId) || d.firmy[0];
    stoczniaWybrana = stocznia || stoczniaWybrana || (d.stocznie.includes(firma.siedziba) ? firma.siedziba : d.stocznie[0]);
    const info = h('div');
    // Oferta wybranej stoczni albo cały katalog (ceny we wszystkich stoczniach), z filtrem wielkości.
    const filtry = h('div.mapa-ttd-chipy');
    const katalog = h('div.mapa-ttd-katalog');
    const TYPY = [['', 'Wszystkie wielkości'], ['lekki', 'Lekkie'], ['sredni', 'Średnie'], ['ciezki', 'Ciężkie']];
    const oferta = d.katalog.filter((k) => !k.wycofany); // model wycofany przez MG: tylko istniejące statki
    const ileWStoczni = (s) => oferta.filter((k) => k.stocznie[s] !== undefined).length;
    const ustawStocznie = (s, zMapy = false) => {
      stoczniaWybrana = s; wyborStoczni.value = s;
      if (!zMapy) m.pokazPlanete?.(s);
      rysujOferte(); m.odswiez();
    };
    const chip = (tekst, on, fn) => h('button.mapa-ttd-chip' + (on ? '.wl' : ''), { type: 'button', onclick: fn }, tekst);
    function kartaStatku(k) {
      const ceny = Object.entries(k.stocznie).sort((a, b) => a[1] - b[1]);
      const cena = k.stocznie[stoczniaWybrana];
      const tutaj = cena !== undefined;
      const inne = ceny.filter(([s]) => s !== stoczniaWybrana);
      const nazwa = h('input', { placeholder: 'nazwa statku (opcjonalnie)', maxlength: 80 });
      const zaDrogo = tutaj && cena > srodkiFirmy(firma);
      const naPlacu = k.na_placu?.[stoczniaWybrana] || 0, dni = k.dni_budowy?.[stoczniaWybrana];
      const roznica = (c) => { const r = Math.round((c / cena - 1) * 100); return r ? ` (${r > 0 ? '+' : '−'}${Math.abs(r)}%)` : ''; };
      return h('div.mapa-ttd-statek' + (k.dostepny ? '' : '.niedostepny'),
        h('div.rzad', h('b.rozpycha', k.nazwa), h('span.mapa-ttd-cena', tutaj ? kwota(cena) : `od ${kwota(ceny[0][1])}`)),
        h('div.mapa-ttd-cechy',
          ceny.length === 1 ? h('span.wylacznosc', `tylko ${ceny[0][0]}`) : null,
          tutaj && k.dostepny ? h('span', naPlacu ? `na placu: ${naPlacu}` : `budowa ok. ${dni} dni`) : null,
          h('span', `${liczba(k.ladownosc_t)} t`), h('span', `hipernapęd klasy ${liczba(k.hipernaped, 2)}`),
          h('span', `przeładunek ${liczba(k.ladowanie_t_h)} t/h`), h('span', `${kwota(k.utrzymanie_kr_doba)}/dobę`),
          h('span', k.kategorie ? k.kategorie.map(nazwaKategorii).join(', ') : 'każdy ładunek')),
        h('div.slaby.maly-tekst', k.dostepny ? k.opis : `Dostępny od roku ${k.od_roku}. ${k.opis}`),
        inne.length ? h('div.mapa-ttd-ceny', h('span.slaby', tutaj ? 'Także:' : 'Kupisz w:'),
          inne.map(([s, c]) => h('button.mapa-ttd-chip', { type: 'button', title: `Przejdź do stoczni ${s}`, onclick: () => ustawStocznie(s) },
            `${s} ${kwota(c)}${tutaj ? roznica(c) : ''}${k.na_placu?.[s] ? ' · na placu' : ''}`))) : null,
        k.dostepny && tutaj ? h('div.rzad', { style: 'gap:6px;margin-top:6px' }, nazwa,
          h('button.przycisk.maly', { type: 'button', disabled: zaDrogo, title: zaDrogo ? 'Za mało środków — weź kredyt w panelu Firma' : '', onclick: async () => {
            const gdzie = stoczniaWybrana;
            try {
              const r = await api('ttd_statek_kup', { firma_id: firma.id, klasa: k.kod, stocznia: gdzie, nazwa: nazwa.value, zamow: !naPlacu });
              stanFirm = null; statki = null;
              if (r.zamowiono) { await otworzStatki(`Zamówiono: ${r.nazwa}. Stocznia ${gdzie} skończy za ok. ${r.dni} dni. Metal dowieziony na ${gdzie} przyspieszy budowę.`); return; }
              await otworzStatki(`Kupiono: ${r.statek.nazwa} — czeka w stoczni ${gdzie}. Zaplanuj jego pierwszą trasę.`);
              if (r.statek.id) otworzStatek(firma.id, String(r.statek.id));
            } catch (e) { wyczysc(info).append(h('div.komunikat.blad', e.message)); info.scrollIntoView({ block: 'nearest' }); }
          } }, zaDrogo ? 'Za mało środków' : naPlacu ? 'Kup' : 'Zamów')) : null);
    }
    // Stan stoczni: pochylnie, tempo i zapas metalu, który je przyspiesza.
    const stanStoczni = h('div');
    function rysujStanStoczni() {
      const s = d.swiat?.stocznie?.[stoczniaWybrana];
      wyczysc(stanStoczni);
      if (!s) return;
      const metal = Math.min(1, s.metal_t / s.metal_pelny_t);
      stanStoczni.append(h('div.mapa-ttd-blok',
        h('div.rzad', h('b.rozpycha', `Stocznia ${stoczniaWybrana}`), h('span.slaby.maly-tekst', `tempo ${liczba(s.tempo * 100)}%`)),
        h('div.maly-tekst', `Metal: ${liczba(s.metal_t)} z ${liczba(s.metal_pelny_t)} t`),
        h('span.mapa-ttd-postep', { style: '--stan:#ffd166;margin:4px 0' }, h('i', { style: `width:${metal * 100}%` })),
        h('div.slaby.maly-tekst', metal < 1 ? 'Stocznia czeka na durastal, metale i komponenty. Płaci za nie więcej niż zwykle.' : 'Pełny zapas metalu. Budowa idzie pełną parą.'),
        h('div.slaby.maly-tekst', { style: 'margin-top:6px' }, `Pochylnie: ${s.budowa.length} z ${s.pochylnie} zajęte${s.w_kolejce ? ` · w kolejce ${s.w_kolejce}` : ''}`),
        ...s.budowa.map((b) => h('div.rzad.maly-tekst', h('span.rozpycha' + (b.moj ? '.mapa-ttd-premium' : ''), `${b.nazwa}${b.moj ? ' · twój' : b.zajety ? ' · zamówiony' : ''}`), h('span.slaby', `${liczba(b.postep * 100)}% · ok. ${b.dni} dni`)))));
    }
    function rysujOferte() {
      rysujStanStoczni();
      wyczysc(filtry).append(
        chip(`Oferta: ${stoczniaWybrana} · ${ileWStoczni(stoczniaWybrana)}`, !stoczniaCaly, () => { stoczniaCaly = false; rysujOferte(); }),
        chip(`Cały katalog · ${oferta.length}`, stoczniaCaly, () => { stoczniaCaly = true; rysujOferte(); }),
        ...TYPY.map(([k, n]) => chip(n, stoczniaTyp === k, () => { stoczniaTyp = k; rysujOferte(); })));
      const lista = oferta.filter((k) => (stoczniaCaly || k.stocznie[stoczniaWybrana] !== undefined) && (!stoczniaTyp || k.typ === stoczniaTyp));
      wyczysc(katalog).append(...(lista.length ? lista.map(kartaStatku)
        : [h('p.slaby.maly-tekst', `Stocznia ${stoczniaWybrana} nie buduje statków tej wielkości. Wybierz inną stocznię albo cały katalog.`)]));
    }
    const wyborStoczni = h('select', { onchange: () => ustawStocznie(wyborStoczni.value) },
      d.stocznie.map((s) => h('option', { value: s, selected: s === stoczniaWybrana }, `${s} (${ileWStoczni(s)})`)));
    wyborPlanety = (p) => {
      if (!d.stocznie.includes(p.nazwa)) return false; // zwykła planeta — karta jak zawsze
      ustawStocznie(p.nazwa, true);
      return true;
    };
    tresc.append(...[
      h('div.mapa-ttd-pole', h('label.maly-tekst', 'Firma'),
        d.firmy.length > 1
          ? h('select', { onchange: (e) => otworzStocznie(e.target.value, stoczniaWybrana) }, d.firmy.map((f) => h('option', { value: f.id, selected: f.id === firma.id }, f.nazwa)))
          : h('b', firma.nazwa),
        h('div.slaby.maly-tekst', `rachunek ${kwota(firma.saldo)} · kredyt ${kwota(firma.kredyt)} · rok ${d.rok}`)),
      h('div.mapa-ttd-pole', h('label.maly-tekst', 'Stocznia — wybierz albo kliknij złoty znacznik na mapie'), wyborStoczni),
      d.swiat ? h('div.mapa-ttd-blok', h('div.mapa-ttd-kafle',
        kafelek('Statki w galaktyce', liczba(d.swiat.statkow), '', `innych armatorów: ${liczba(d.swiat.npc)}`),
        kafelek('Potrzeby przewozu', `${liczba(Math.min(1, d.swiat.zaspokojenie) * 100)}%`, '', 'tyle pokrywa flota'),
        kafelek('Ceny statków', `×${liczba(d.swiat.ceny, 2)}`, '', 'do ceny katalogowej')),
        h('p.slaby.maly-tekst', d.swiat.zaspokojenie < 0.95 ? 'W galaktyce brakuje statków. Są drogie, a za przewóz płaci się więcej.' : 'Statków nie brakuje. Są tanie, a stawki za przewóz zwykłe.')) : null,
      stanStoczni,
      h('p.slaby.maly-tekst', 'Statek z placu dostajesz od razu. Inny stocznia zbuduje na zamówienie, płatne z góry.'),
      info, filtry, katalog].filter(Boolean));
    rysujOferte();
  }

  // ---------- rankingi firm ----------
  // Pierwsza zakładka: planety (PKB i rozwój od dostaw), dalej rankingi z api/ttd.php (ttd_ranking). W zakładkach
  // niejawnych serwer przysyła samo miejsce, a wartość tylko przy firmach gracza.
  async function otworzRanking() {
    const tresc = h('div', h('p.slaby.maly-tekst', 'Ładowanie rankingów…'));
    otworzPanel('ranking', 'Transport', tresc);
    let d;
    try { d = await api('ttd_ranking'); } catch (e) { wyczysc(tresc).append(h('div.komunikat.blad', e.message)); return; }
    const zakladki = [...d.zakladki.map((z) => [z.kod, z.nazwa]), ['planety', 'PKB planet'], ['isd', 'Zbudowane ISD']];
    const pasekZ = h('div.mapa-ttd-zakladki');
    const widok = h('div');
    let planeta = '';
    // Na dobę: wynik podzielony przez doby świata od założenia firmy, więc stara firma nie wygrywa samym wiekiem.
    const dzien = (n) => `${liczba(n)} ${n === 1 ? 'dobę' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'doby' : 'dób'}`;
    const punkty = (p) => `${liczba(p, p < 0.01 ? 5 : p < 1 ? 3 : 2)} pkt`;
    const wartosc = (z, v) => (z.jednostka === 'pkt' ? punkty(v) : z.jednostka === 'kr' ? krKrotko(v)
      : z.jednostka === 'kr/dobę' ? `${krKrotko(v)}/dobę` : `${liczba(v, naDobeRankingu && v < 10 ? 2 : 0)} ${z.jednostka}`);
    const naDobe = (tekst) => (naDobeRankingu ? `${tekst} na dobę` : tekst);
    const tabela = (lista, opis) => (lista.length ? h('table.tabela.mapa-ttd-ranking', lista.map((x) => h('tr' + (x.moja ? '.moja' : ''),
      h('td.miejsce', `${x.miejsce}.`), h('td', x.firma, x.moja ? h('span.slaby.maly-tekst', ' · twoja firma') : null,
        naDobeRankingu && x.dni != null ? h('div.slaby.maly-tekst', `istnieje ${dzien(x.dni)}`) : null),
      h('td.wartosc', x.wartosc == null ? '' : opis(x.wartosc)))))
      : h('p.slaby.maly-tekst', 'Nikt jeszcze nie ma wyniku. Pierwszy rozliczony kurs otworzy ranking.'));
    const rysuj = () => {
      wyczysc(pasekZ).append(...zakladki.map(([k, n]) => h('button.mapa-ttd-chip' + (k === zakladkaRankingu ? '.wl' : ''),
        { type: 'button', onclick: () => { zakladkaRankingu = k; rysuj(); } }, n)));
      wyczysc(widok);
      if (!d.dostepny && zakladkaRankingu !== 'isd') widok.append(h('div.komunikat.blad', 'Rejestr rozwoju planet jest nieczynny (kod 024).'));
      if (zakladkaRankingu === 'isd') { widok.append(rankingIsd(d.isd)); return; }
      if (zakladkaRankingu === 'planety') {
        const lista = [...pkb.values()].sort((a, b) => b.doba_kr - a.doba_kr).slice(0, 50);
        widok.append(h('p.slaby.maly-tekst', 'Legalne PKB na dobę. Zielony procent to wzrost dzięki dostawom transportowców.'),
          h('table.tabela.mapa-ttd-ranking', lista.map((p, i) => h('tr', h('td.miejsce', `${i + 1}.`),
            h('td', h('button.mapa-ttd-odnosnik', { type: 'button', onclick: () => m.doPlanety(p.planeta) }, p.planeta)),
            h('td.wartosc', krKrotko(p.doba_kr), p.rozwoj > 0 ? h('div.status-dostepny.maly-tekst', rozwojTxt(p.rozwoj)) : null)))));
        return;
      }
      const z = d.zakladki.find((x) => x.kod === zakladkaRankingu) || d.zakladki[0];
      widok.append(h('div.mapa-ttd-chipy', [[true, 'Na dobę istnienia'], [false, 'Razem']].map(([k, n]) => h('button.mapa-ttd-chip' + (k === naDobeRankingu ? '.wl' : ''),
        { type: 'button', 'aria-pressed': String(k === naDobeRankingu), onclick: () => { naDobeRankingu = k; rysuj(); } }, n))),
        h('p.slaby.maly-tekst', z.opis, naDobeRankingu ? ` Wynik dzielimy przez wiek firmy w dobach (najmniej ${d.min_dni}).` : ''));
      if (z.kod === 'rozwoj' && d.planety.length) {
        const wybor = h('select', { 'aria-label': 'Planeta', onchange: () => { planeta = wybor.value; rysuj(); } },
          h('option', { value: '' }, 'Wszystkie planety razem'),
          d.planety.map((p) => h('option', { value: p.planeta, selected: p.planeta === planeta }, `${p.planeta} (${punkty(p.rozwoj)})`)));
        widok.append(h('div.mapa-ttd-pole', wybor));
        const p = d.planety.find((x) => x.planeta === planeta);
        if (p) { widok.append(tabela(naDobeRankingu ? p.lista_doba : p.lista, (v) => naDobe(punkty(v)))); return; }
      }
      widok.append(tabela(naDobeRankingu ? z.lista_doba : z.lista, (v) => (naDobeRankingu && z.jednostka === 'kr/dobę' ? `${krKrotko(v)} co dobę` : naDobe(wartosc(z, v)))));
    };
    if (!zakladki.some(([k]) => k === zakladkaRankingu)) zakladkaRankingu = 'rozwoj';
    wyczysc(tresc).append(pasekZ, widok);
    rysuj();
  }

  // Stocznie na mapie (złote sześciokąty), gdy otwarty panel Stoczni.
  function rysujStocznie(g, szer, wys) {
    for (const nazwa of stanFirm?.stocznie || []) {
      const P = m.planeta(nazwa);
      if (!P) continue;
      const [sx, sy] = m.naEkran(P.x, P.y);
      if (sx < -30 || sy < -30 || sx > szer + 30 || sy > wys + 30) continue;
      const wybrana = nazwa === stoczniaWybrana;
      g.save();
      g.strokeStyle = wybrana ? '#ffd166' : 'rgba(255, 209, 102, 0.6)';
      g.lineWidth = wybrana ? 2 : 1.2;
      g.shadowColor = '#ffd166'; g.shadowBlur = wybrana ? 12 : 6;
      const r = wybrana ? 12 : 9;
      g.beginPath();
      for (let i = 0; i < 6; i++) { const k = Math.PI / 3 * i + Math.PI / 6; g[i ? 'lineTo' : 'moveTo'](sx + Math.cos(k) * r, sy + Math.sin(k) * r); }
      g.closePath(); g.stroke();
      g.shadowBlur = 0;
      g.font = `10px ${m.kroj()}`; g.fillStyle = g.strokeStyle; g.textAlign = 'center';
      m.napis(g, 'stocznia', sx, sy - r - 5, { waga: 2 });
      g.restore();
    }
  }

  // ---------- podgląd firmy (telefon): co słychać w firmie, bez zmieniania czegokolwiek ----------
  async function otworzPodglad() {
    const tresc = h('div', h('p.slaby.maly-tekst', 'Łączenie z firmą…'));
    otworzPanel('podglad', 'Moja firma', tresc);
    let d;
    try { d = await api('ttd_podglad'); } catch (e) { wyczysc(tresc).append(h('div.komunikat.blad', e.message)); return; }
    trasy = d.trasy || [];
    m.odswiez();
    wyczysc(tresc);
    if (!d.firmy?.length) {
      tresc.append(h('p.slaby.maly-tekst', 'W tym świecie nie masz jeszcze firmy przewozowej. Załóż ją na komputerze: mapa → Firma.'));
      return;
    }
    for (const f of d.firmy) {
      const statki = h('div.mapa-ttd-podglad-statki');
      const rysujStatki = () => {
        const t = terazS();
        wyczysc(statki).append(...(f.flota.length ? f.flota.map((s) => {
          const tr = trasy.find((x) => x.firma_id === f.id && x.statek_id === s.id && x.status === 'aktywna' && x.start_s);
          const opis = tr ? fazaStatku(tr, t).opis : `stoi${s.planeta ? ` na ${s.planeta}` : ''}`;
          const kom = trasy.find((x) => x.firma_id === f.id && x.statek_id === s.id && x.komunikat)?.komunikat;
          return h('button.mapa-ttd-podglad-statek', { type: 'button', onclick: () => otworzStatek(f.id, s.id) },
            h('div.rzad', h('b.rozpycha', s.nazwa), tr ? h('span.maly-tekst.status-dostepny', nazwaTrasy(tr)) : h('span.maly-tekst.slaby', 'bez trasy')),
            h('div.maly-tekst', opis),
            ['rozladunek', 'powrot', 'na_a'].includes(tr?.zatrzymaj_po) ? h('div.maly-tekst.mapa-ttd-premium', tr.zatrzymaj_po === 'rozladunek' ? `stanie po rozładunku na ${tr.b}` : `stanie po powrocie na ${tr.a}`) : null,
            tr?.nastepna ? h('div.maly-tekst.mapa-ttd-premium', `potem nowa trasa: ${tr.nastepna.a} → ${tr.nastepna.b}`) : null,
            kom ? h('div.maly-tekst.mapa-ttd-komunikat', kom) : null);
        }) : [h('p.slaby.maly-tekst', 'Brak statków.')]));
      };
      rysujStatki();
      const zegar = setInterval(() => (statki.isConnected ? rysujStatki() : clearInterval(zegar)), 5000);
      const w = f.wynik || {};
      tresc.append(h('div.mapa-ttd-blok.mapa-ttd-podglad',
        h('div.rzad', h('b.rozpycha', f.nazwa), f.siedziba ? h('span.slaby.maly-tekst', f.siedziba) : null),
        h('div.mapa-ttd-podglad-liczby',
          h('div', h('small', 'Rachunek'), h('b' + (f.saldo < 0 ? '.status-nieobecny' : ''), { 'data-saldo-firmy': f.id }, krKrotko(f.saldo))),
          h('div', h('small', 'Ostatnia doba'), h('b' + ((w.doba || 0) < 0 ? '.status-nieobecny' : '.status-dostepny'), plus(w.doba || 0))),
          h('div', h('small', '7 dni'), h('b' + ((w.tydzien || 0) < 0 ? '.status-nieobecny' : '.status-dostepny'), plus(w.tydzien || 0))),
          h('div', h('small', 'Koszty / dobę'), h('b', `−${krKrotko(f.koszty_doba || 0)}`))),
        h('div.slaby.maly-tekst', `Kredyt ${krKrotko(f.kredyt)} · ${w.kursy_tydzien || 0} kursów w 7 dni · wynik kursów bez kosztów stałych`),
        statki));
    }
    tresc.append(h('p.slaby.maly-tekst', `Stan na ${czasGry(d.teraz)}. Trasę zmienisz w oknie statku, resztę na dużym ekranie.`));
  }

  // ---------- finanse firmy (jak okno finansów w OpenTTD): wykres okresów, kafelki, tabela, wyniki tras ----------
  // Serie w stałej kolejności palety (sprawdzone walidatorem na ciemnym tle panelu #0a1114): przychód w górę od osi,
  // koszty w dół, ułożone warstwami; wynik okresu — punkt w kolorze tekstu z pierścieniem tła.
  const SERIE_FINANSOW = [
    ['przychod', 'Przychód z kursów', '#3987e5'],
    ['zakupy', 'Zakup ładunku', '#d95926'],
    ['flota', 'Flota i załogi', '#199e70'],
    ['odsetki', 'Odsetki', '#c98500'],
  ];
  const svg = (tag, atr = {}, ...dzieci) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(atr)) if (v !== null && v !== undefined) el.setAttribute(k, v);
    for (const d of dzieci) if (d) el.append(d);
    return el;
  };
  // Prostokąt z zaokrąglonym tylko końcem danych (4 px), prostym przy osi.
  function slupek(x, y, w, h, wGore) {
    const r = Math.min(4, h, w / 2);
    if (h <= 0) return null;
    const d = wGore
      ? `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`
      : `M${x},${y}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w - r}Q${x + w},${y + h} ${x + w},${y + h - r}V${y}Z`;
    return d;
  }

  async function otworzFinanse(fid, okres = 'tydzien') {
    const tresc = h('div', h('p.slaby.maly-tekst', 'Liczę finanse…'));
    otworzPanel('firma', 'Transport', tresc);
    let d;
    try { d = await api('ttd_finanse', undefined, { firma_id: fid, okres }); } catch (e) { wyczysc(tresc).append(h('div.komunikat.blad', e.message)); return; }
    const okresy = d.okresy || [];
    const etykieta = (o) => czasGry(o.od).slice(0, 5); // DD|MM
    const biezacy = okresy[okresy.length - 1], poprzedni = okresy[okresy.length - 2];
    const nazwaOkresu = d.okres === 'doba' ? 'doba' : 'tydzień';
    const koszty = (o) => o.zakupy + o.flota + o.odsetki;

    // Wykres: jedna oś (kr), przychód w górę, koszty w dół; wynik jako punkt.
    const W = 360, H = 210, L = 44, P = 8, G = 14, D = 24;
    const maksG = Math.max(1, ...okresy.map((o) => o.przychod));
    const maksD = Math.max(1, ...okresy.map(koszty));
    const zakres = maksG + maksD;
    const wys = H - G - D;
    const y0 = G + (maksG / zakres) * wys; // oś zera
    const skala = wys / zakres;
    const szerSlotu = (W - L - P) / okresy.length;
    const szerSlupka = Math.min(24, szerSlotu * 0.62);
    const wykres = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mapa-ttd-wykres', role: 'img',
      'aria-label': `Finanse: przychód i koszty w ostatnich okresach (${nazwaOkresu})` });
    // Siatka: oś zera i dwie linie pomocnicze (połowa przychodu, połowa kosztów), opisy w kolorze tekstu.
    const linia = (y, kl) => svg('line', { x1: L, x2: W - P, y1: y, y2: y, class: kl });
    const opisOsi = (y, t) => { const e = svg('text', { x: L - 6, y: y + 3, class: 'mapa-ttd-wykres-os', 'text-anchor': 'end' }); e.textContent = t; return e; };
    wykres.append(linia(y0 - (maksG / 2) * skala, 'siatka'), linia(y0 + (maksD / 2) * skala, 'siatka'),
      opisOsi(y0 - (maksG / 2) * skala, krKrotko(maksG / 2).replace(' kr', '')), opisOsi(y0 + (maksD / 2) * skala, '−' + krKrotko(maksD / 2).replace(' kr', '')),
      opisOsi(y0, '0'));
    const podpowiedz = h('div.mapa-ttd-wykres-podpowiedz', { hidden: true });
    okresy.forEach((o, i) => {
      const x = L + i * szerSlotu + (szerSlotu - szerSlupka) / 2;
      const grupa = svg('g', { class: 'mapa-ttd-wykres-okres' + (i === okresy.length - 1 ? ' trwa' : '') });
      // Pole najechania większe niż słupek: cały slot.
      grupa.append(svg('rect', { x: L + i * szerSlotu, y: G, width: szerSlotu, height: wys, class: 'tlo' }));
      const hp = o.przychod * skala;
      if (hp > 0) grupa.append(svg('path', { d: slupek(x, y0 - hp, szerSlupka, hp, true), fill: SERIE_FINANSOW[0][2] }));
      // Koszty warstwami w dół, 2 px przerwy w kolorze tła między warstwami; zaokrąglony tylko ostatni (koniec danych).
      let y = y0;
      const warstwy = SERIE_FINANSOW.slice(1).filter(([k]) => o[k] > 0);
      warstwy.forEach(([k, , kolor], j) => {
        const hk = o[k] * skala;
        const ostatnia = j === warstwy.length - 1;
        const gora = y + (j ? 2 : 0), wysW = Math.max(0, hk - (j ? 2 : 0));
        if (wysW > 0) grupa.append(ostatnia ? svg('path', { d: slupek(x, gora, szerSlupka, wysW, false), fill: kolor })
          : svg('rect', { x, y: gora, width: szerSlupka, height: wysW, fill: kolor }));
        y += hk;
      });
      // Wynik okresu: punkt (r 4) z 2-pikselowym pierścieniem tła.
      const yw = y0 - o.wynik * skala;
      grupa.append(svg('circle', { cx: x + szerSlupka / 2, cy: Math.max(G, Math.min(H - D, yw)), r: 4, class: 'wynik' }));
      const opis = svg('text', { x: x + szerSlupka / 2, y: H - 8, class: 'mapa-ttd-wykres-os', 'text-anchor': 'middle' });
      // Co trzeci podpis, licząc od bieżącego okresu (pełne daty — w podpowiedzi i tabeli).
      opis.textContent = (okresy.length - 1 - i) % 3 === 0 ? etykieta(o) : '';
      grupa.append(opis);
      const pokaz = () => {
        podpowiedz.hidden = false;
        wyczysc(podpowiedz).append(h('b', `${nazwaOkresu} od ${czasGry(o.od)}${i === okresy.length - 1 ? ' (trwa)' : ''}`),
          ...SERIE_FINANSOW.map(([k, n, kolor]) => h('div', h('i', { style: `background:${kolor}` }), `${n}: `, h('b', krKrotko(o[k])))),
          h('div', h('i.wynik'), 'Wynik: ', h('b', plus(o.wynik))),
          h('div.slaby', `${o.kursy} kursów${o.inwestycje ? ` · inwestycje ${krKrotko(o.inwestycje)}` : ''}`));
        // Po lewej połowie wykresu — przy słupku, po prawej — przypięta do prawej krawędzi (nie wychodzi poza panel).
        const pol = (x - L) / (W - L);
        podpowiedz.style.left = pol < 0.5 ? `${Math.max(0, (x / W) * 100)}%` : 'auto';
        podpowiedz.style.right = pol < 0.5 ? 'auto' : '0';
      };
      grupa.addEventListener('pointerenter', pokaz);
      grupa.addEventListener('pointerleave', () => { podpowiedz.hidden = true; });
      grupa.addEventListener('click', pokaz);
      wykres.append(grupa);
    });
    wykres.append(linia(y0, 'os'));

    const tabela = h('table.tabela.mapa-ttd-kalk',
      h('tr', h('th', nazwaOkresu === 'doba' ? 'Doba od' : 'Tydzień od'), h('th', 'Przychód'), h('th', 'Koszty'), h('th', 'Wynik')),
      [...okresy].reverse().map((o) => h('tr',
        h('td', czasGry(o.od).slice(0, 8)),
        h('td', krKrotko(o.przychod)),
        h('td', h('span', { title: `zakup ładunku ${krKrotko(o.zakupy)} · flota i załogi ${krKrotko(o.flota)} · odsetki ${krKrotko(o.odsetki)}` }, krKrotko(koszty(o)))),
        h('td' + (o.wynik < 0 ? '.status-nieobecny' : ''), plus(o.wynik), o.inwestycje ? h('div.slaby.maly-tekst', `inwestycje ${krKrotko(o.inwestycje)}`) : null))));

    wyczysc(tresc).append(
      h('div.rzad', { style: 'gap:6px;flex-wrap:wrap;margin-bottom:6px' }, h('b.rozpycha', d.firma),
        ...[['tydzien', 'Tygodnie'], ['doba', 'Doby']].map(([k, n]) => h('button.mapa-ttd-chip' + (d.okres === k ? '.wl' : ''), { type: 'button', onclick: () => otworzFinanse(fid, k) }, n))),
      h('div.mapa-ttd-podglad-liczby',
        kafelek(`Wynik — ${nazwaOkresu} trwa`, plus(biezacy?.wynik || 0), (biezacy?.wynik || 0) < 0 ? '.status-nieobecny' : '.status-dostepny'),
        kafelek(`Wynik — poprzedni ${nazwaOkresu}`, plus(poprzedni?.wynik || 0), (poprzedni?.wynik || 0) < 0 ? '.status-nieobecny' : '.status-dostepny'),
        kafelek('Rachunek', krKrotko(d.saldo), d.saldo < 0 ? '.status-nieobecny' : ''),
        kafelek('Kredyt', krKrotko(d.kredyt))),
      h('div.mapa-ttd-wykres-ramka', wykres, podpowiedz),
      h('div.mapa-ttd-legenda-wykresu', ...SERIE_FINANSOW.map(([, n, kolor]) => h('span', h('i', { style: `background:${kolor}` }), n)),
        h('span', h('i.wynik'), 'Wynik (bez inwestycji)')),
      h('details.mapa-ttd-kursy', h('summary.maly-tekst', 'Tabela okresów'), tabela),
      d.trasy?.length ? h('div', h('div.slaby.maly-tekst', { style: 'margin-top:8px' }, `Trasy w tym zakresie (${okresy.length} × ${nazwaOkresu})`),
        h('table.tabela.mapa-ttd-kalk', d.trasy.map((t) => h('tr', h('th', `${t.a} → ${t.b}`), h('td', `${t.kursy} kursów · `, h('b' + (t.wynik < 0 ? '.status-nieobecny' : ''), plus(t.wynik)))))))
        : h('p.slaby.maly-tekst', 'W tym zakresie nie było rozliczonych kursów.'),
      h('p.slaby.maly-tekst', 'Wynik = przychód − zakup ładunku − flota i załogi − odsetki. Inwestycje (statki, zaliczki kapitanów) osobno.'),
      h('button.przycisk.maly.drugi', { type: 'button', onclick: () => otworzFirme() }, '← Firma'));
  }

  // Klik w lecący statek na mapie (do 12 px od znacznika). Statek w porcie nie przejmuje kliknięcia: otwiera się karta planety
  // z listą statków w porcie. Tuż po starcie i przed lądowaniem wygrywa to, co bliżej kursora: planeta albo statek.
  function klikStatek(px, py) {
    let naj = null, d = 12;
    for (const p of statkiNaEkranie) { const dd = Math.hypot(p.sx - px, p.sy - py); if (dd <= d) { d = dd; naj = p.s; } }
    if (!naj) return false;
    for (const [x, y] of [[naj.ax, naj.ay], [naj.bx, naj.by], [naj.dolot_x ?? naj.ax, naj.dolot_y ?? naj.ay]]) { const [sx, sy] = m.naEkran(x, y); if (Math.hypot(sx - px, sy - py) <= d) return false; }
    return otworzStatekMapy(naj);
  }
  // Okno na środku — mój statek ze wszystkim, cudzy z tym, co widać z zewnątrz.
  function otworzStatekMapy(naj) {
    const moja = gosc ? null : trasy.find((t) => t.id === naj.trasa);
    if (moja) { otworzStatek(moja.firma_id, moja.statek_id); return true; }
    projekt = null; czekaNa = null; oknoStatek = null; rysowanie++;
    const stan = h('div.mapa-ttd-teraz-stan'), kiedy = h('span');
    const tik = () => { const p = fazaStatku(naj, terazS()); stan.textContent = p.stan; kiedy.textContent = p.koniec_s ? `${p.co.toLowerCase()} za ${ileCzasu(p.koniec_s - terazS())}` : ''; };
    tik();
    pokazOkno(
      h('div.mapa-ttd-okno-glowa', h('div', h('h2', naj.statek), h('span.slaby', naj.firma)), przyciskZamknij()),
      h('div.mapa-ttd-teraz', h('div.mapa-ttd-teraz-gora', stan, h('div.mapa-ttd-teraz-czas', kiedy))),
      naj.namiar_s ? h('p', `Namiar z ${czasGry(naj.namiar_s)}`) : null,
      !naj.towar ? null : h('div.mapa-ttd-kierunki',
        h('div.mapa-ttd-kierunek', h('div.mapa-ttd-kierunek-glowa', h('span', 'Tam'), h('b', `${naj.a} → ${naj.b}`)), h('div.mapa-ttd-kierunek-towar', naj.towar)),
        h('div.mapa-ttd-kierunek', h('div.mapa-ttd-kierunek-glowa', h('span', 'Powrót'), h('b', naj.npc ? '—' : `${naj.b} → ${naj.a}`)),
          h('div.mapa-ttd-kierunek-towar' + (naj.powrot ? '' : '.slaby'), naj.powrot?.towar_nazwa || (naj.npc ? 'Szuka następnego ładunku po rozładunku' : 'Wraca pusty')))),
      h('p.slaby.maly-tekst', naj.namiar_s ? 'Namiar od wywiadu. Trasy i ładunku nie ustalono.' : naj.wywiad ? 'Trasa i ładunek od wywiadu.'
        : naj.port ? 'Kapitanat portu nie podaje trasy ani ładunku. Może je ustalić wywiad.' : 'Statek innej firmy. Widać tylko trasę, towary i to, co robi.'));
    const zegar = setInterval(() => (stan.isConnected ? tik() : clearInterval(zegar)), 1000);
    m.odswiez();
    return true;
  }

  // Klik w planetę na mapie: w trybie wyboru ustawia początek albo cel trasy (zamiast otwierać kartę).
  function klikPlanety(p) {
    if (wyborPlanety && p) { const zuzyty = wyborPlanety(p); m.odswiez(); if (zuzyty) return true; }
    if (!projekt || !czekaNa) return false;
    if (!p) return true; // chybione dotknięcie: dalej czeka na planetę, nie otwiera karty punktu
    ustawPlanete(czekaNa, p.nazwa);
    czekaNa = null;
    rysujProjekt();
    m.odswiez();
    return true;
  }

  // ---------- rysowanie (warstwa statyczna mapy) ----------
  function wykres(g, p, sx, sy) {
    const dane = Object.entries(p.kategorie).filter(([, v]) => v > 0);
    const suma = dane.reduce((s, [, v]) => s + v, 0);
    if (!suma) return;
    const r = 6 + 30 * Math.sqrt(p.doba_kr / maksPkb);
    const ri = r * 0.48;
    g.save();
    g.globalCompositeOperation = 'lighter';
    // poświata pod wykresem
    const tlo = g.createRadialGradient(sx, sy, ri * 0.5, sx, sy, r * 1.5);
    tlo.addColorStop(0, 'rgba(77, 226, 201, 0.10)');
    tlo.addColorStop(1, 'rgba(77, 226, 201, 0)');
    g.fillStyle = tlo;
    g.beginPath(); g.arc(sx, sy, r * 1.5, 0, Math.PI * 2); g.fill();
    let k0 = -Math.PI / 2;
    for (const [kat, v] of dane) {
      const k1 = k0 + (v / suma) * Math.PI * 2;
      const c = kolor(kat);
      const gr = g.createRadialGradient(sx, sy, ri, sx, sy, r);
      gr.addColorStop(0, c + '33');
      gr.addColorStop(1, c + 'aa');
      g.fillStyle = gr;
      g.beginPath(); g.arc(sx, sy, r, k0, k1); g.arc(sx, sy, ri, k1, k0, true); g.closePath(); g.fill();
      g.strokeStyle = c + 'cc'; g.lineWidth = 1;
      g.beginPath(); g.arc(sx, sy, r, k0, k1); g.stroke();
      k0 = k1;
    }
    // pierścienie hologramu
    g.strokeStyle = 'rgba(158, 240, 255, 0.35)'; g.lineWidth = 0.7;
    g.beginPath(); g.arc(sx, sy, ri, 0, Math.PI * 2); g.stroke();
    g.setLineDash([2, 4]);
    g.beginPath(); g.arc(sx, sy, r + 4, 0, Math.PI * 2); g.stroke();
    g.restore();
    if (r >= 14 && m.skala() >= 0.03) {
      g.save();
      g.font = `10px ${m.kroj()}`;
      g.textAlign = 'center';
      g.fillStyle = 'rgba(158, 240, 255, 0.85)';
      m.napis(g, krKrotko(p.doba_kr) + '/d', sx, sy + r + 14, { waga: 4 });
      g.restore();
    }
  }

  // dwie — trasa z ładunkiem w obie strony: groty w obu kierunkach.
  function linia(g, x0, y0, x1, y1, kolorLinii, przerywana, podpis, dwie = false) {
    const [ax, ay] = m.naEkran(x0, y0), [bx, by] = m.naEkran(x1, y1);
    g.save();
    g.strokeStyle = kolorLinii; g.lineWidth = 2;
    g.shadowColor = kolorLinii; g.shadowBlur = 8;
    if (przerywana) g.setLineDash([8, 6]);
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
    // grot w połowie: kierunek A → B (i B → A przy ładunku powrotnym)
    const kat = Math.atan2(by - ay, bx - ax), mx = (ax + bx) / 2, my = (ay + by) / 2;
    g.setLineDash([]);
    g.fillStyle = kolorLinii;
    const grot = (k, przesun) => {
      const px = mx + Math.cos(kat) * przesun, py = my + Math.sin(kat) * przesun;
      g.beginPath(); g.moveTo(px + Math.cos(k) * 8, py + Math.sin(k) * 8);
      g.lineTo(px + Math.cos(k + 2.5) * 7, py + Math.sin(k + 2.5) * 7);
      g.lineTo(px + Math.cos(k - 2.5) * 7, py + Math.sin(k - 2.5) * 7); g.fill();
    };
    grot(kat, dwie ? 10 : 0);
    if (dwie) grot(kat + Math.PI, -10);
    if (podpis) {
      g.shadowBlur = 0;
      g.font = `10px ${m.kroj()}`;
      g.fillStyle = kolorLinii;
      m.napis(g, podpis, mx + 8, my - 8, { waga: 2 });
    }
    g.restore();
  }

  function rysuj(g) {
    const [szer, wys] = m.rozmiar();
    if (towarWybrany) {
      for (const p of towarWybrany.planety.values()) {
        if (!p.bilans) continue;
        const P = m.planeta(p.planeta);
        if (!P) continue;
        const [sx, sy] = m.naEkran(P.x, P.y);
        if (sx < -50 || sy < -50 || sx > szer + 50 || sy > wys + 50) continue;
        znacznikBilansu(g, p, sx, sy);
      }
    } else if (wykresy && pkb.size) {
      // Największe gospodarki w kadrze (lista z serwera idzie od największego PKB); przybliżenie odsłania mniejsze.
      // Mniejsze, które wypadłyby na większym wykresie (do 14 px), czekają na przybliżenie.
      let zostalo = 200;
      const zajete = [];
      for (const p of pkb.values()) {
        const P = m.planeta(p.planeta);
        if (!P) continue;
        const [sx, sy] = m.naEkran(P.x, P.y);
        if (sx < -50 || sy < -50 || sx > szer + 50 || sy > wys + 50) continue;
        if (zajete.some(([x, y]) => Math.hypot(x - sx, y - sy) < 14)) continue;
        if (!zostalo--) break;
        zajete.push([sx, sy]);
        wykres(g, p, sx, sy);
      }
    }
    if (stoczniePokaz) rysujStocznie(g, szer, wys);
    if (!towarWybrany) rysujNapady(g, szer, wys);
    // Statki — osobno, co klatkę (rysujRuch), nie w warstwie galaktyki.
    // Trasy: wszystkie przy otwartej zakładce Statki; trasa statku z okna zawsze, na złoto.
    const wybrana = oknoStatek ? glownaTrasa(oknoStatek.fid, oknoStatek.sid) : null;
    const podpisTrasy = (t) => (t.powrot ? `${t.towar_nazwa} ⇄ ${t.powrot.towar_nazwa}` : t.towar_nazwa);
    if (trasyWidoczne) {
      for (const t of trasy) {
        if (t !== wybrana) linia(g, t.ax, t.ay, t.bx, t.by, t.status === 'aktywna' ? '#4de2c9' : 'rgba(158, 240, 255, 0.55)', t.status !== 'aktywna', podpisTrasy(t), !!t.powrot);
      }
    }
    if (wybrana) linia(g, wybrana.ax, wybrana.ay, wybrana.bx, wybrana.by, '#ffd166', wybrana.status !== 'aktywna', podpisTrasy(wybrana), !!wybrana.powrot);
    if (projekt?.a && projekt?.b) {
      const A = m.planeta(projekt.a), B = m.planeta(projekt.b);
      if (A && B) linia(g, A.x, A.y, B.x, B.y, '#ffd166', true, 'projekt', !!projekt.powrot);
    }
    if (projekt?.a) {
      const A = m.planeta(projekt.a);
      if (A) { const [sx, sy] = m.naEkran(A.x, A.y); g.save(); g.strokeStyle = '#ffd166'; g.lineWidth = 2; g.beginPath(); g.arc(sx, sy, 9, 0, Math.PI * 2); g.stroke(); g.restore(); }
    }
  }

  // Napady piratów z ostatnich dni: czerwony przerywany pierścień przy planecie, z bliska liczba napadów.
  function rysujNapady(g, szer, wys) {
    for (const n of napadyMapy) {
      const [sx, sy] = m.naEkran(n.x, n.y);
      if (sx < -20 || sy < -20 || sx > szer + 20 || sy > wys + 20) continue;
      g.save();
      g.strokeStyle = '#ff5e57'; g.globalAlpha = 0.85; g.lineWidth = 1.5; g.setLineDash([3, 3]);
      g.beginPath(); g.arc(sx, sy, 12 + Math.min(6, n.ile), 0, Math.PI * 2); g.stroke();
      if (m.skala() >= 0.05) { g.setLineDash([]); g.font = `10px ${m.kroj()}`; g.fillStyle = '#ff5e57'; m.napis(g, `piraci ×${n.ile}`, sx + 14, sy + 16, { waga: 2, odstep: 14 }); }
      g.restore();
    }
  }

  // Warstwa ruchu (mapa.js, klatka): statki liczone z zegara świata w każdej klatce — płynny lot przy każdym tempie.
  function rysujRuch(g) {
    const [szer, wys] = m.rozmiar();
    rysujSwiatelka(g, szer, wys);
    if (!statkiWLocie.length) { statkiNaEkranie = []; return; }
    rysujStatki(g, szer, wys);
  }

  // Światełka ruchu na głównych szlakach: sama ozdoba z przeglądarki, nie ma za nimi żadnych statków ani zapytań.
  const SWIATELEK = 90;
  let swiatelka = null, swiatelkaZ = null, swiatelkaDroga = 0, swiatelkaCzas = 0;
  function rysujSwiatelka(g, szer, wys) {
    const szlaki = m.szlaki?.() || [], skala = m.skala();
    if (!szlaki.length || skala > 20) return;
    if (swiatelkaZ !== szlaki) {
      swiatelkaZ = szlaki;
      const odcinki = [];
      let razem = 0;
      for (const s of szlaki) if (s.z <= 1) for (const p of s.sciezki) {
        const km = [0];
        for (let i = 2; i < p.length; i += 2) km.push(km[km.length - 1] + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]));
        const dl = km[km.length - 1];
        if (dl > 0) { odcinki.push({ p, km, dl, od: razem }); razem += dl; }
      }
      swiatelka = [];
      for (let i = 0, k = 0; i < SWIATELEK && odcinki.length; i++) {
        const gdzie = ((i + ((i * 0.618) % 1)) / SWIATELEK) * razem;
        while (k < odcinki.length - 1 && odcinki[k].od + odcinki[k].dl <= gdzie) k++;
        swiatelka.push({ o: odcinki[k], start: gdzie - odcinki[k].od, tempo: (i % 2 ? -1 : 1) * (0.7 + ((i * 0.37) % 0.6)) });
      }
    }
    // Około 5 px na sekundę w każdym zbliżeniu; przy zatrzymanym czasie świata stoją.
    const teraz = performance.now(), dt = Math.min(0.1, (teraz - swiatelkaCzas) / 1000);
    swiatelkaCzas = teraz;
    if (zegarSwiata().tempo > 0) swiatelkaDroga += (dt * 5) / Math.max(skala, 0.02);
    g.save();
    g.fillStyle = '#bff5ea';
    for (const { o, start, tempo } of swiatelka) {
      const d = (((start + swiatelkaDroga * tempo) % o.dl) + o.dl) % o.dl;
      let i = 1;
      while (i < o.km.length - 1 && o.km[i] < d) i++;
      const f = (d - o.km[i - 1]) / (o.km[i] - o.km[i - 1] || 1), a = 2 * (i - 1);
      const [sx, sy] = m.naEkran(o.p[a] + (o.p[a + 2] - o.p[a]) * f, o.p[a + 1] + (o.p[a + 3] - o.p[a + 1]) * f);
      if (sx < 0 || sy < 0 || sx > szer || sy > wys) continue;
      g.globalAlpha = 0.55 * Math.min(1, (Math.min(d, o.dl - d) * skala) / 20); // gaśnie przy końcach szlaku
      g.fillRect(sx - 1, sy - 1, 2, 2);
    }
    g.restore();
  }

  // Cudzy statek z portu znika, gdy minie czas jego odlotu (dalej serwer go nie pokazuje).
  const widoczneStatki = (t) => statkiWLocie.filter((s) => !s.port || s.koniec_s == null || s.koniec_s > t);

  // Statki na trasach: grot w kierunku lotu, w porcie — kółko. Moje złote, a czerwone, gdy z kursów ostatnich 7 dni wychodzi strata na dobę
  // (dostawy do własnego zakładu i trasy bez kursów zostają złote). Namierzone przez wywiad fioletowe, reszta turkusowa.
  function rysujStatki(g, szer, wys) {
    if (!statkiWLocie.length) return;
    const moje = new Map(trasy.map((x) => {
      const zaklad = x.tryb === 'zaklad' || x.powrot?.tryb === 'zaklad';
      const zysk = wTrasie(x) && !zaklad ? zyskDoba(x) : null;
      return [x.id, zysk !== null && zysk < 0 ? '#ff5e57' : '#ffd166'];
    }));
    const t = terazS();
    statkiNaEkranie = [];
    for (const s of widoczneStatki(t)) {
      const p = fazaStatku(s, t);
      const [sx, sy] = m.naEkran(p.x, p.y);
      if (sx < -20 || sy < -20 || sx > szer + 20 || sy > wys + 20) continue;
      if (p.od) statkiNaEkranie.push({ sx, sy, s });
      const c = moje.get(s.trasa) || (s.wywiad ? '#c9a2ff' : s.npc ? '#7f9bb0' : '#4de2c9'); // statki NPC przygaszone, podpisane dopiero z bliska
      g.save();
      g.fillStyle = c; g.strokeStyle = c; g.shadowColor = c; g.shadowBlur = 10;
      if (!p.od) {
        g.lineWidth = 1.5; g.beginPath(); g.arc(sx, sy, 6, 0, Math.PI * 2); g.stroke();
      } else {
        // Grot w kierunku lotu: kąt z punktów odcinka już na ekranie (na mapie północ ma rosnące y, na ekranie y rośnie w dół).
        const [x1, y1] = m.naEkran(p.od.x, p.od.y), [x2, y2] = m.naEkran(p.do.x, p.do.y);
        g.translate(sx, sy); g.rotate(Math.atan2(y2 - y1, x2 - x1));
        g.beginPath(); g.moveTo(8, 0); g.lineTo(-6, 5); g.lineTo(-3, 0); g.lineTo(-6, -5); g.closePath(); g.fill();
      }
      g.restore();
      if (m.skala() >= (s.npc && !s.wywiad ? 0.4 : 0.05)) {
        g.save(); g.font = `10px ${m.kroj()}`; g.fillStyle = c;
        const ladunek = p.etap === 'powrot' || p.etap === 'dolot' ? 'pusty' : p.noga ? s.powrot.towar_nazwa : s.towar;
        m.napis(g, s.towar ? `${s.statek} · ${ladunek}` : s.statek, sx + 10, sy - 8);
        g.restore();
      }
    }
  }

  // ---------- sekcja karty planety ----------
  function sekcjaPlanety(p) {
    const d = pkb.get(m.norm(p.nazwa));
    if (!d && gosc) return null;
    const el = h('div.mapa-statki.mapa-ttd-karta', h('div.slaby.maly-tekst', 'Struktura gospodarki'));
    if (d) {
      const suma = Object.values(d.kategorie).reduce((s, v) => s + v, 0) || 1;
      el.append(h('div', h('b', krKrotko(d.doba_kr)), h('span.slaby', ' PKB na dobę' + (d.szacunek ? ' (szacunek)' : ''))),
        d.rozwoj > 0 ? h('div.status-dostepny.maly-tekst', `${rozwojTxt(d.rozwoj)} dzięki dostawom transportowców`) : null,
        h('div.mapa-ttd-pasek', Object.entries(d.kategorie).map(([k, v]) => h('i', { style: `width:${(v / suma) * 100}%;background:${kolor(k)}`, title: `${nazwaKategorii(k)} ${liczba((v / suma) * 100)}%` }))),
        h('ul.mapa-ttd-udzialy', Object.entries(d.kategorie).map(([k, v]) => h('li', h('i', { style: `background:${kolor(k)}` }),
          `${nazwaKategorii(k)} `, h('b', `${liczba((v / suma) * 100)}%`)))));
    } else {
      el.append(h('p.slaby.maly-tekst', 'Brak zarejestrowanej gospodarki.'));
    }
    if (!gosc) {
      const kontraktyTu = h('div');
      el.append(przepisyPlanety(p.nazwa, p.region), kontraktyTu, przyciskZakladow(p.nazwa, oknoZakladow), moznaZmienicTrase ? przyciskMagazynu(p.nazwa) : '', rynekNaMiejscu(p.nazwa));
      wczytajKontrakty().then((dane) => {
        const tu = dane.kontrakty.filter((k) => k.status === 'otwarty' && m.norm(k.planeta) === m.norm(p.nazwa));
        if (tu.length) kontraktyTu.append(h('div.slaby.maly-tekst', { style: 'margin-top:8px' }, 'Kontrakt Imperialny'), h('div.mapa-ttd-flota', tu.map((k) => wierszKontraktu(k, oknoKontraktu))));
      }).catch(() => {});
    }
    const napady = napadyMapy.find((n) => m.norm(n.planeta) === m.norm(p.nazwa));
    if (napady) el.append(h('div.mapa-ttd-alert.mapa-ttd-piraci', { style: 'margin-top:8px' }, `Napady piratów w ostatnich 7 dniach: ${napady.ile}, ostatni ${czasGry(napady.ostatni_s)}.`));
    const t = terazS();
    const wPorcie = widoczneStatki(t).map((s) => ({ s, f: fazaStatku(s, t) })).filter(({ f }) => !f.od && Math.hypot(f.x - p.x, f.y - p.y) < 0.2)
      .map(({ s, f }) => ({ nazwa: s.statek, opis: s.port ? s.firma : f.stan, otworz: () => otworzStatekMapy(s) }));
    if (!gosc) for (const f of stanFirm?.firmy || []) for (const s of f.flota) {
      if (s.planeta && m.norm(s.planeta) === m.norm(p.nazwa) && !trasy.some((x) => x.status === 'aktywna' && x.statek_id === s.id)) wPorcie.push({ nazwa: s.nazwa, opis: 'stoi bez trasy', otworz: () => otworzStatek(f.id, s.id) });
    }
    if (wPorcie.length) el.append(h('div.slaby.maly-tekst', { style: 'margin-top:8px' }, 'Statki w porcie'),
      ...wPorcie.map((s) => h('button.przycisk.maly.drugi', { type: 'button', style: 'display:block;width:100%;margin-top:4px;text-align:left', onclick: (e) => { e.stopPropagation(); s.otworz(); } }, `${s.nazwa} · ${s.opis}`)));
    const firmyTu = h('div');
    el.append(firmyTu);
    wczytajSpolki().then((l) => {
      const tu = l.filter((s) => s.siedziba && m.norm(s.siedziba) === m.norm(p.nazwa));
      if (tu.length) firmyTu.append(h('div.slaby.maly-tekst', { style: 'margin-top:8px' }, 'Spółki z siedzibą tutaj'), h('ul.lista', tu.map((s) => wierszSpolki(s, false))));
    }).catch(() => {});
    if (moznaZmieniac) el.append(h('div.rzad', { style: 'gap:6px;margin-top:8px;flex-wrap:wrap' },
      h('button.przycisk.maly', { type: 'button', onclick: (e) => { e.stopPropagation(); otworzProjekt({ a: p.nazwa }); } }, 'Zaprojektuj trasę stąd'),
      stanFirm?.stocznie?.includes(p.nazwa) ? h('button.przycisk.maly.drugi', { type: 'button', onclick: (e) => { e.stopPropagation(); otworzStocznie(undefined, p.nazwa); } }, 'Stocznia: kup statek') : null));
    return el;
  }

  wczytajPkb();
  // Zegary gasną same, gdy mapa zniknie ze strony (pasek odłączony).
  // Odczyt z serwera (rozliczenia, położenia): co minutę; z aktywnymi trasami albo przy szybkim tempie (powyżej x60)
  // co 20 s. Ruch statków między odczytami liczy przeglądarka z zegara świata (rysujRuch), więc rzadszy odczyt nie szarpie.
  let odOdczytu = 0, odczytow = 0;
  const odczyt = setInterval(() => {
    if (!pasek.isConnected) { clearInterval(odczyt); return; }
    if (document.hidden) return; // karta w tle — bez odpytywania serwera
    odOdczytu += 10;
    const czesto = zegarSwiata().tempo > 60 || trasy.some((t) => t.status === 'aktywna');
    if (odOdczytu >= 60 || (czesto && odOdczytu >= 20)) { odOdczytu = 0; odczytow++; wczytajPkb(odczytow % 10 !== 0); if (oknoStatek || widok === 'statki') odswiezWidok(); }
  }, 10000);
  wczytajTrasy();
  if (!gosc) wczytajFirmy().catch(() => {});
  // pasek: przyciski do wiersza .mapa-przyciski (obok Szlaków i Flot), legenda: osobny wiersz pod nim.
  return { pasek, legenda, panel, okno, rysuj, rysujRuch, sekcjaPlanety, oknoTowaru, klikPlanety, klikStatek,
    pokazTowar: (kod) => otworzTowary(kod), wybieraPlanete: () => !!((projekt && czekaNa) || wyborPlanety),
    zamknij: () => { zamknijOkno(); zamknijPanel(); } };
}
