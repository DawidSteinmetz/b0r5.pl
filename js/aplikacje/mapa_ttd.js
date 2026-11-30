// Transport galaktyczny na mapie (wątek „OPEN TTD”): pasek narzędzi na górze mapy, holograficzne wykresy kołowe PKB
// planet i projektant tras transportowców. Mechanika wspólna dla gry właściwej i instancji (czas świata z api).
//
// Pasek (odpowiedniki OpenTTD, bez menu gry): Gospodarka (wykresy PKB — jak nakładka przemysłu), Nowa trasa (budowa
// trasy i rozkaz dla pojazdu), Trasy (lista pojazdów i ich tras), Towary (stawki ładunków), Ranking (katalog miast
// i ranking), Linie (rozkłady). Dane: api/ttd.php (PKB, statki, trasy) i api/publiczne.php (rynek planety).
//
// mapa.js przekazuje pomocników (m) i wpina: pasek do .mapa-gora, panel obok paneli floty, rysuj(g) do warstwy
// statycznej, sekcjaPlanety(p) do karty planety, klikPlanety(p) przed zwykłym wyborem planety.

import { h, wyczysc, czasGry, terazS, zegarSwiata } from '../rdzen/narzedzia.js';
import { api } from '../rdzen/api.js';

// Kolory kategorii towarów (hologram: jasne barwy na ciemnym tle, rysowane addytywnie).
const KOLORY_KATEGORII = { surowiec: '#e0a83e', paliwo: '#ff6a4d', przemysl: '#4de2c9', zywnosc: '#86e05f', rolnictwo: '#c4ea6a',
  medycyna: '#ff7ad9', technika: '#6fa8ff', bron: '#ff4d6d', luksus: '#c08bff', przyprawy: '#ffd166' };
const ZAPAS_KOLOROW = ['#6fa8ff', '#c08bff', '#ffd166', '#9ef0ff', '#ff9f6e', '#a0ffa8'];
const NAZWY_KATEGORII = { surowiec: 'surowce', paliwo: 'paliwa', przemysl: 'przemysł', zywnosc: 'żywność', rolnictwo: 'rolnictwo',
  medycyna: 'medycyna', technika: 'technika', bron: 'broń', luksus: 'luksus', przyprawy: 'przyprawy' };
const nazwaKategorii = (k) => NAZWY_KATEGORII[k] || k;

const IKONY = {
  gospodarka: '<circle cx="24" cy="24" r="15"/><path d="M24 24V9M24 24l13 8"/>',
  nowa: '<circle cx="10" cy="36" r="4"/><circle cx="38" cy="12" r="4"/><path d="M13 33L35 15" stroke-dasharray="4 3"/><path d="M38 30v12M32 36h12"/>',
  trasy: '<circle cx="9" cy="12" r="3.5"/><circle cx="39" cy="12" r="3.5"/><circle cx="9" cy="36" r="3.5"/><circle cx="39" cy="36" r="3.5"/><path d="M13 12h22M13 36h22"/>',
  towary: '<rect x="8" y="18" width="14" height="14"/><rect x="26" y="18" width="14" height="14"/><rect x="17" y="6" width="14" height="12"/><path d="M6 40h36"/>',
  ranking: '<path d="M8 40V26h8v14M20 40V12h8v28M32 40V20h8v20"/>',
  firma: '<rect x="8" y="16" width="32" height="24" rx="2"/><path d="M18 16v-5h12v5M8 26h32"/>',
  stocznia: '<path d="M10 40V10h4l20 8v4H14"/><path d="M34 22v8"/><rect x="28" y="30" width="12" height="6"/><path d="M6 40h36"/>',
  linie: '<path d="M6 30c8-14 28-14 36 0"/><circle cx="6" cy="30" r="3"/><circle cx="24" cy="19" r="3"/><circle cx="42" cy="30" r="3"/>',
};
const ikona = (k) => { const s = h('span.mapa-ttd-ikona'); s.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${IKONY[k]}</svg>`; return s; };

const liczba = (n, miejsca = 0) => Number(n || 0).toLocaleString('pl-PL', { maximumFractionDigits: miejsca });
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
  if (a >= 1e3) return `${liczba(n / 1e3, 0)} tys. kr`;
  return kr(n);
}

// Szacunek czasu kursu jak w liniach dostaw (api/gospodarka.php): wznoszenie i lot do punktu skoku, skok
// (3 h + 1 h na 150 pc, najwyżej 40 h — dla hipernapędu klasy 2; klasa 1 o połowę krócej), dolot; do tego
// załadunek i rozładunek. Godziny czasu świata.
function czasKursu(pc, hipernaped = 2) {
  const skok = Math.min(40, 3 + pc / 150) * (hipernaped / 2);
  const lot = 1.5 + skok + 1.5;
  return { skok, lot, obieg: 2 * lot + 3 + 3 };
}

// Czas trwania po polsku: „41 h 5 min”, „12 min”.
export const ileCzasu = (sek) => {
  const s = Math.max(0, Math.round(sek)), g = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60);
  return g ? `${g} h ${mm} min` : `${mm} min`;
};

// Gdzie jest statek trasy w chwili t (sekundy świata), jak w api/ttd.php: przed start_s — dolot (pusty, z miejsca postoju
// na A); potem cykl: załadunek na A → lot A → B z ładunkiem → rozładunek na B → powrót pusty na A.
// Zwraca: etap (dolot | zaladunek | lot | rozladunek | powrot), w_porcie, skad, dokad (nazwy), odlot_s i przylot_s
// (chwile świata bieżącego odcinka; w porcie — koniec postoju i odlot), postep 0–1, pelny (wiezie ładunek),
// x, y (położenie na mapie), od i do (punkty odcinka — kierunek grota liczy rysowanie, już w osiach ekranu), opis (krótko).
export function fazaStatku(s, t) {
  const L = s.ladunek_s || 10800, U = s.rozladunek_s || L, F = s.lot_s || 1, T = s.obieg_s || 2 * F + L + U;
  const A = { x: s.ax, y: s.ay }, B = { x: s.bx, y: s.by };
  const lot = (od, dok, f) => ({ x: od.x + (dok.x - od.x) * f, y: od.y + (dok.y - od.y) * f, od, do: dok });
  // Fracht bez zapłaty (api/ttd.php): statek stoi na B z ładunkiem, póki odbiorcy nie zapłacą.
  if (s.zatrzymaj_po === 'zaplata') return { etap: 'rozladunek', w_porcie: true, skad: s.b, dokad: s.a, odlot_s: null, przylot_s: null, postep: 0,
    pelny: true, czeka_zaplata: true, x: B.x, y: B.y, od: null, do: null, opis: `czeka na ${s.b} na zapłatę — bez niej się nie rozładuje` };
  if (t < s.start_s && s.dolot_z && s.b && s.dolot_z.toLowerCase() === String(s.b).toLowerCase() && s.dolot_od_s) {
    // Powrót pusty z B na A po rozliczonym kursie (serwer zapisuje go jak dolot): lot po trasie, nie postój przy A.
    const f = Math.min(1, Math.max(0, (t - s.dolot_od_s) / Math.max(1, s.start_s - s.dolot_od_s)));
    return { etap: 'powrot', w_porcie: false, skad: s.b, dokad: s.a, odlot_s: s.dolot_od_s, przylot_s: s.start_s, postep: f, pelny: false,
      ...lot(B, A, f), opis: `powrót ${s.b} → ${s.a} · przylot za ${ileCzasu(s.start_s - t)}` };
  }
  if (t < s.start_s) {
    // Dolot: znane miejsce wylotu (migracja 107) — statek leci po mapie; bez niego stoi przy A i czeka na start.
    const Z = s.dolot_x != null && s.dolot_od_s ? { x: s.dolot_x, y: s.dolot_y } : null;
    const f = Z ? Math.min(1, Math.max(0, (t - s.dolot_od_s) / Math.max(1, s.start_s - s.dolot_od_s))) : 0;
    return { etap: 'dolot', w_porcie: false, skad: s.dolot_z || null, dokad: s.a, odlot_s: s.dolot_od_s || null, przylot_s: s.start_s,
      postep: f, pelny: false, ...(Z ? lot(Z, A, f) : { x: A.x, y: A.y, od: null, do: null }),
      opis: `dolot ${s.dolot_z ? `z ${s.dolot_z} ` : ''}na ${s.a} · za ${ileCzasu(s.start_s - t)}` };
  }
  const c = (t - s.start_s) % T, p0 = t - c; // p0 — początek bieżącego cyklu (start załadunku)
  if (c < L) return { etap: 'zaladunek', w_porcie: true, skad: s.a, dokad: s.b, odlot_s: p0 + L, przylot_s: p0 + L + F, postep: c / L, pelny: false,
    x: A.x, y: A.y, od: null, do: null, opis: `załadunek na ${s.a} · odlot za ${ileCzasu(L - c)}` };
  if (c < L + F) return { etap: 'lot', w_porcie: false, skad: s.a, dokad: s.b, odlot_s: p0 + L, przylot_s: p0 + L + F, postep: (c - L) / F, pelny: true,
    ...lot(A, B, (c - L) / F), opis: `lot ${s.a} → ${s.b} · przylot za ${ileCzasu(L + F - c)}` };
  if (c < L + F + U) return { etap: 'rozladunek', w_porcie: true, skad: s.b, dokad: s.a, odlot_s: p0 + L + F + U, przylot_s: p0 + T, postep: (c - L - F) / U,
    pelny: true, x: B.x, y: B.y, od: null, do: null, opis: `rozładunek na ${s.b} · odlot za ${ileCzasu(L + F + U - c)}` };
  const f = (c - L - F - U) / F;
  return { etap: 'powrot', w_porcie: false, skad: s.b, dokad: s.a, odlot_s: p0 + L + F + U, przylot_s: p0 + T, postep: f, pelny: false,
    ...lot(B, A, f), opis: `powrót ${s.b} → ${s.a} · przylot za ${ileCzasu(T - c)}` };
}

export function utworzTTD(m) {
  const gosc = !!m.ctx.gosc;
  let pkb = new Map();          // klucz planety → { planeta, doba_kr, kategorie }
  let maksPkb = 1;
  let kolejnoscKategorii = [];
  let wykresy = true;
  try { wykresy = localStorage.getItem('hololink.mapa.ttdWykresy') !== '0'; } catch { /* bez pamięci */ }
  let trasy = [];
  let bladRozliczen = null;    // błąd serwera przy rozliczaniu kursów (ttd_trasy) — pokazany na liście tras
  let statkiWLocie = [];        // aktywne trasy wszystkich firm (ttd_mapa)
  let trasyWidoczne = false;
  let projekt = null;           // { a, b, statek, towar, ilosc, oplata, id?, status }
  let czekaNa = null;           // 'a' | 'b' — następny klik w planetę ustawia początek albo cel trasy
  let statki = null;
  let zakladkaFirmy = 'finanse';  // ostatnio wybrana zakładka karty firmy
  let statkiNaEkranie = [];      // [{ sx, sy, s }] — do kliknięcia w statek na mapie
  // Lista tras jako drzewko: które trasy są rozwinięte (pamięć przeglądarki; bez niej — wszystko działa, tylko bez pamięci).
  const KLUCZ_ROZWINIETYCH = 'hololink.ttd.trasy.rozwiniete';
  let rozwinieteZapisane = false;
  const rozwiniete = new Set((() => {
    try { const v = JSON.parse(localStorage.getItem(KLUCZ_ROZWINIETYCH) || 'null'); rozwinieteZapisane = Array.isArray(v); return rozwinieteZapisane ? v : []; } catch { return []; }
  })());
  const zapiszRozwiniete = () => {
    rozwinieteZapisane = true;
    try { localStorage.setItem(KLUCZ_ROZWINIETYCH, JSON.stringify([...rozwiniete])); } catch { /* bez pamięci przeglądarki */ }
  };
  let stanFirm = null;          // odpowiedź ttd_firmy: firmy gracza, katalog statków, stocznie, kredyt
  let wyborPlanety = null;      // (planeta) => bool — następny klik w planetę (siedziba firmy, stocznia)
  let stoczniePokaz = false;
  let stoczniaWybrana = '';
  let stoczniaCaly = false;      // katalog: false — oferta wybranej stoczni, true — wszystkie statki
  let stoczniaTyp = '';          // filtr wielkości: lekki | sredni | ciezki
  let zakladkaRankingu = 'rozwoj';
  let listaTowarow = null;
  let towarWybrany = null;      // { kod, nazwa, kategoria, planety: Map(klucz → { planeta, bilans, prod, zuz, cena }), maks }
  let kategoriaTowarow = '';
  let szukanyTowar = '';
  const rynki = new Map();      // nazwa planety → rynek z publiczne_planeta
  const kolor = (k) => KOLORY_KATEGORII[k] || ZAPAS_KOLOROW[Math.max(0, kolejnoscKategorii.indexOf(k)) % ZAPAS_KOLOROW.length];

  async function wczytajPkb() {
    try {
      const d = await api('ttd_mapa');
      pkb = new Map((d.planety || []).map((p) => [m.norm(p.planeta), p]));
      statkiWLocie = d.statki || [];
      // Salda firm gracza (rozliczenie zaraz po rozładunku): odśwież rachunek w otwartym panelu.
      for (const [fid, saldo] of Object.entries(d.salda || {})) {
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
  const wczytajStatki = () => wczytajPkb();
  async function wczytajTrasy() {
    if (gosc) return;
    try { const d = await api('ttd_trasy'); trasy = d.trasy || []; bladRozliczen = d.blad_rozliczen || null; m.odswiez(); } catch { trasy = []; }
  }
  // Odczyt w tle: lista tras otwarta — po rozliczeniu kursu (kursy, start cyklu, status, komunikat) rysuje się od nowa,
  // żeby nie pokazywać stanu sprzed rozładunku.
  const podpisTras = (l) => l.map((t) => [t.id, t.kursow, t.start_s, t.status, t.komunikat, t.zatrzymaj_po, t.obieg_s].join(':')).join('|') + '|' + bladRozliczen;
  async function odswiezListe() {
    const przed = podpisTras(trasy);
    await wczytajTrasy();
    if (podpisTras(trasy) !== przed && !panel.hidden && pTrasy.classList.contains('wl')) otworzListe(null, panel.scrollTop);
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
  const pNowa = przycisk('nowa', 'Nowa trasa', 'Zaprojektuj trasę transportowca', () => otworzProjekt({}));
  const pTowary = przycisk('towary', 'Towary', 'Towary: gdzie nadwyżka, gdzie niedobór', () => otworzTowary());
  const pTrasy = przycisk('trasy', 'Trasy', 'Trasy twoich transportowców', () => otworzListe());
  const pFirma = przycisk('firma', 'Firma', 'Firma przewozowa: rachunek, kredyt, flota', () => otworzFirme());
  const pStocznia = przycisk('stocznia', 'Stocznia', 'Kup statek w stoczni', () => otworzStocznie());
  const pPodglad = przycisk('firma', 'Moja firma', 'Podgląd firmy: rachunek, wynik, statki', () => otworzPodglad());
  // Telefon (zalogowany): tylko wykresy PKB i podgląd firmy — projektant, stocznia i reszta na komputerze.
  const telefonGracza = !!m.telefon && !gosc;
  const pasek = h('div.mapa-ttd',
    pGosp,
    telefonGracza ? pPodglad : null,
    gosc || telefonGracza ? null : pNowa,
    gosc || telefonGracza ? null : pTrasy,
    gosc || telefonGracza ? null : pFirma,
    gosc || telefonGracza ? null : pStocznia,
    telefonGracza ? null : pTowary,
    telefonGracza ? null : przycisk('ranking', 'Ranking', gosc ? 'Ranking planet według PKB' : 'Rankingi firm i planet', () => (gosc ? m.otworzPubliczne('ranking') : otworzRanking())),
    telefonGracza ? null : przycisk('linie', 'Linie', 'Linie pasażerskie i rozkłady', () => m.otworzPubliczne('linie')));

  // ---------- panel ----------
  const panel = h('section.mapa-floty-panel.mapa-ttd-panel', { hidden: true });
  const zamknijPanel = () => {
    panel.hidden = true; projekt = null; czekaNa = null; towarWybrany = null; wyborPlanety = null; stoczniePokaz = false;
    for (const x of [pTrasy, pNowa, pTowary, pFirma, pStocznia, pPodglad]) x.classList.remove('wl');
    rysujLegende(); m.odswiez();
  };
  const glowa = (tytul) => h('div.mapa-publ-glowa', h('h2', tytul),
    h('button.mapa-publ-przycisk', { type: 'button', title: 'Zamknij', 'aria-label': 'Zamknij', onclick: zamknijPanel }, '×'));

  // Wynik trasy i ta sama kalkulacja co w projektancie (ceny dziś, zysk na dobę) — na liście tras.
  function kartaWyniku(t) {
    const zysk = t.przychod - t.koszt;
    const dni = t.kursow && t.obieg_s ? (t.kursow * t.obieg_s) / 86400 : 0;
    const wynik = t.kursow ? h('table.tabela.mapa-ttd-kalk',
      h('tr', h('th', 'Kursy'), h('td', `${liczba(t.kursow)}${t.ostatni_kurs_s ? ` · ostatni ${czasGry(t.ostatni_kurs_s)}` : ''}`)),
      h('tr', h('th', t.tryb === 'fracht' ? 'Opłaty' : 'Sprzedaż'), h('td', kr(t.przychod))),
      t.koszt ? h('tr', h('th', 'Zakupy ładunku'), h('td', kr(t.koszt))) : null,
      h('tr', h('th', 'Wynik'), h('td' + (zysk < 0 ? '.status-nieobecny' : '.status-dostepny'), `${zysk < 0 ? '' : '+'}${kr(zysk)}`,
        h('div.slaby.maly-tekst', `średnio ${kr(zysk / t.kursow)} na kurs${dni ? ` · ${kr(zysk / dni)} na dobę (bez utrzymania)` : ''}`))))
      : h('p.slaby.maly-tekst', 'Jeszcze bez rozliczonych kursów.');
    const kalk = h('table.tabela.mapa-ttd-kalk');
    kalk.append(h('tr', h('td.slaby', 'Liczę…')));
    Promise.all([rynek(t.a), rynek(t.b), statki === null ? api('ttd_statki').then((d) => { statki = d.statki || []; }).catch(() => { statki = []; }) : null]).then(([rA, rB]) => {
      const st = (statki || []).find((s) => s.firma_id === t.firma_id && s.id === t.statek_id);
      kalkulacja(kalk, { a: t.a, b: t.b, tryb: t.tryb, towar: t.towar, ilosc: t.ilosc_t, oplata: t.oplata_kr_t, statek: st, rA, rB,
        czasy: t.obieg_s ? { obieg_s: t.obieg_s, lot_s: t.lot_s, ladunek_s: t.ladunek_s, rozladunek_s: t.rozladunek_s, jakosc_a: t.port_a, jakosc_b: t.port_b } : null });
    });
    return h('details.mapa-ttd-kursy', { open: trasy.length <= 2 },
      h('summary.maly-tekst', t.kursow ? `${liczba(t.kursow)} kursów · wynik ${zysk < 0 ? '' : '+'}${krKrotko(zysk)}` : 'Wynik i kalkulacja'),
      wynik, h('div.slaby.maly-tekst', { style: 'margin-top:6px' }, 'Kalkulacja (ceny dziś, czas świata)'), kalk);
  }

  function otworzListe(wyroznij = null, przewin = null) {
    projekt = null; czekaNa = null;
    trasyWidoczne = true;
    pTrasy.classList.add('wl'); pNowa.classList.remove('wl'); pTowary.classList.remove('wl'); towarWybrany = null; rysujLegende(); pFirma.classList.remove('wl'); pStocznia.classList.remove('wl'); wyborPlanety = null; stoczniePokaz = false;
    panel.hidden = false;
    m.schowajInne?.(panel);
    const tresc = h('div', h('p.slaby.maly-tekst', 'Ładowanie tras...'));
    wyczysc(panel).append(glowa('Trasy transportowców'), tresc);
    (przewin !== null ? Promise.resolve() : wczytajTrasy()).then(() => {
      wyczysc(tresc);
      if (bladRozliczen) tresc.append(h('div.komunikat.blad', `Serwer nie rozliczył kursów: ${bladRozliczen}`));
      if (!trasy.length) {
        tresc.append(h('p.slaby.maly-tekst', 'Twoje firmy nie mają jeszcze tras. Zaprojektuj pierwszą: „Nowa trasa” albo karta planety.'));
        return;
      }
      const status = async (t, s) => {
        try { trasy = (await api('ttd_trasa_status', { id: t.id, status: s })).trasy || []; wczytajStatki(); otworzListe(); } catch (e) { alert(e.message); }
      };
      const zatrzymaj = async (t, po) => {
        try { trasy = (await api('ttd_trasa_zatrzymaj', { id: t.id, po })).trasy || []; wczytajStatki(); otworzListe(); } catch (e) { alert(e.message); }
      };
      // Zwiń / rozwiń wszystkie trasy naraz (drzewko).
      const przelacz = (otworz) => {
        for (const d of tresc.querySelectorAll('details.mapa-ttd-drzewo')) d.open = otworz;
        rozwiniete.clear();
        if (otworz) trasy.forEach((t) => rozwiniete.add(t.id));
        zapiszRozwiniete();
      };
      tresc.append(h('div.rzad', { style: 'gap:6px;margin-bottom:6px;flex-wrap:wrap' },
        h('button.przycisk.maly.drugi', { type: 'button', onclick: () => przelacz(false) }, 'Zwiń wszystkie'),
        h('button.przycisk.maly.drugi', { type: 'button', onclick: () => przelacz(true) }, 'Rozwiń wszystkie')));
      tresc.append(h('ul.lista', trasy.map((t) => {
        // Gdzie jest statek: teraz (w porcie / w nadprzestrzeni z postępem), skąd i dokąd, wylot i przylot (czas gry
        // i za ile), co wiezie, co dalej. Odświeżane co sekundę z zegara świata.
        const faza = h('div');
        const ladunekOpis = `${liczba(t.ilosc_t)} t · ${t.towar_nazwa} (${t.tryb === 'fracht' ? 'fracht za opłatą' : 'handel własny'})`;
        // Nagłówek zwiniętej trasy: ile towaru jest teraz na pokładzie (załadunek i rozładunek — proporcjonalnie do postępu).
        const ladunekKrotko = h('span', `${t.towar_nazwa} · ${t.status === 'aktywna' ? '…' : 'statek stoi'}`);
        const naPokladzie = (p) => (p.czeka_zaplata ? 1 : { dolot: 0, zaladunek: p.postep, lot: 1, rozladunek: 1 - p.postep, powrot: 0 }[p.etap] ?? 0) * t.ilosc_t;
        const tik = () => {
          if (!(t.status === 'aktywna' && t.start_s)) { wyczysc(faza); return; }
          const teraz = terazS(), p = fazaStatku(t, teraz);
          ladunekKrotko.textContent = `${t.towar_nazwa} ${liczba(Math.round(naPokladzie(p)))}/${liczba(t.ilosc_t)} t`;
          const pct = `${Math.round(p.postep * 100)}%`;
          const wiersz = (k, ...v) => h('tr', h('th', k), h('td', ...v));
          const kiedy = (s) => (s ? `${czasGry(s)} · ${s > teraz ? `za ${ileCzasu(s - teraz)}` : `${ileCzasu(teraz - s)} temu`}` : 'nieznany');
          const teraz_ = {
            dolot: p.skad ? `w nadprzestrzeni: ${p.skad} → ${p.dokad} · ${pct} drogi` : `w drodze do ${p.dokad} (dolot do portu załadunku)`,
            zaladunek: `w porcie ${p.skad} — załadunek · ${pct}`,
            lot: `w nadprzestrzeni: ${p.skad} → ${p.dokad} · ${pct} drogi`,
            rozladunek: `w porcie ${p.skad} — rozładunek · ${pct}`,
            powrot: `w nadprzestrzeni: ${p.skad} → ${p.dokad} · ${pct} drogi`,
          }[p.etap];
          const ladunek = {
            dolot: 'pusty — leci po pierwszy ładunek',
            zaladunek: `ładuje: ${ladunekOpis}`,
            lot: ladunekOpis,
            rozladunek: `rozładowuje: ${ladunekOpis}`,
            powrot: 'pusty — wraca po kolejny ładunek',
          }[p.etap];
          const dalej = {
            dolot: `załadunek na ${t.a}, potem lot do ${t.b}`,
            zaladunek: `lot do ${t.b} z ładunkiem`,
            lot: t.tryb === "fracht" ? `rozładunek na ${t.b} za przelewem ${kr(t.ilosc_t * t.oplata_kr_t)} na rachunek firmy` : `rozładunek na ${t.b}`,
            rozladunek: `powrót na ${t.a}`,
            powrot: `załadunek na ${t.a} i kolejny kurs do ${t.b}`,
          }[p.etap];
          // Polecenie „zatrzymaj statek po…” (api/ttd.php: ttd_trasa_zatrzymaj).
          if (p.czeka_zaplata) {
            wyczysc(faza).append(h('table.tabela.mapa-ttd-stan',
              wiersz('Teraz', h('span.status-nieobecny', `w porcie ${t.b} — czeka na zapłatę, nie rozładowuje`)),
              wiersz('Ładunek', `na pokładzie: ${ladunekOpis}`),
              wiersz('Potem', `rozładunek na ${t.b}, gdy odbiorcy zapłacą ${liczba(t.oplata_kr_t)} kr/t — obniż opłatę albo poczekaj, aż ceny wrócą`)));
            return;
          }
          const dalejTxt = t.zatrzymaj_po === 'na_a' ? `postój na ${t.a} — po przylocie trasa stanie`
            : t.zatrzymaj_po === 'rozladunek' ? `${p.etap === 'rozladunek' ? 'koniec rozładunku' : dalej} — po rozładunku na ${t.b} statek stanie`
            : t.zatrzymaj_po === 'powrot' ? `${dalej} — po rozładunku wraca pusty i staje na ${t.a}` : dalej;
          wyczysc(faza).append(h('table.tabela.mapa-ttd-stan',
            wiersz('Teraz', teraz_),
            p.w_porcie
              ? wiersz(`Odlot do ${p.dokad}`, kiedy(p.odlot_s))
              : wiersz('Wylot', `${p.skad || '—'} · ${kiedy(p.odlot_s)}`),
            wiersz(p.w_porcie ? `Przylot na ${p.dokad}` : `Przylot na ${p.dokad}`, kiedy(p.przylot_s)),
            wiersz('Ładunek', ladunek),
            wiersz('Potem', dalejTxt)));
        };
        tik();
        const zegar = setInterval(() => (faza.isConnected ? tik() : clearInterval(zegar)), 1000);
        const kap = t.kapitan;
        const kapitan = kap ? h('div.maly-tekst.mapa-ttd-kapitan',
          h('span', 'Kapitan: '), h('b', kap.imie),
          h('span' + (kap.premium ? '.mapa-ttd-premium' : '.slaby'), kap.premium ? ' · premium' : ' · z przydziału'),
          kap.bonusy?.length ? h('span.slaby', ` · ${kap.bonusy.join(', ')}`) : null,
          kap.czeka ? h('div.mapa-ttd-premium', czekaNaPoklad(kap.czeka.imie, kap.czeka.planeta, kap.czeka.na_poklad_s)) : null) : null;
        // Drzewko: zwinięta trasa — skąd → dokąd, status, kapitan i ładunek; rozwinięta — wszystkie szczegóły.
        const otwarta = wyroznij === t.id || (rozwiniete.has(t.id) ?? false) || (!rozwinieteZapisane && trasy.length <= 2);
        const drzewo = h('details.mapa-ttd-drzewo', { open: otwarta, ontoggle: () => { if (drzewo.open) rozwiniete.add(t.id); else rozwiniete.delete(t.id); zapiszRozwiniete(); } },
          h('summary',
            h('div.rzad', h('b.rozpycha', `${t.a} → ${t.b}`),
              h('span.maly-tekst' + (t.status === 'aktywna' ? '.status-dostepny' : t.status === 'wstrzymana' ? '.status-nieobecny' : '.slaby'),
                { aktywna: 'w trasie', wstrzymana: 'wstrzymana', szkic: 'szkic' }[t.status] || t.status)),
            h('div.maly-tekst.mapa-ttd-skrot',
              kap ? h('span' + (kap.premium ? '.mapa-ttd-premium' : '.slaby'), `${kap.premium ? '★ ' : ''}${kap.imie}`) : h('span.slaby', 'bez kapitana'),
              h('span.slaby', ' · '), ladunekKrotko,
              t.zatrzymaj_po === 'zaplata' ? h('span.status-nieobecny', ' · czeka na zapłatę') : null)));
        drzewo.append(
          h('div.slaby.maly-tekst', `${t.statek} · ${t.towar_nazwa} · ${liczba(t.ilosc_t)} t · `
            + (t.tryb === 'fracht' ? `fracht za ${liczba(t.oplata_kr_t)} kr/t` : 'handel własny')),
          kapitan,
          t.status === 'aktywna' ? h('div.maly-tekst.mapa-ttd-faza', faza) : null,
          kartaWyniku(t),
          t.ostatnie?.length ? h('details.mapa-ttd-kursy', h('summary.slaby.maly-tekst', 'Ostatnie kursy'),
            h('table.tabela.mapa-ttd-kalk', t.ostatnie.map((k) => h('tr', h('th', czasGry(k.koniec_s)),
              h('td', `${liczba(k.ilosc_t)} t · ${liczba(k.cena_a)} → ${liczba(k.cena_b)} kr/t · ${krKrotko(k.przychod - k.koszt)}`, k.uwagi ? h('div.slaby.maly-tekst', k.uwagi) : null))))) : null,
          t.komunikat ? h('div.maly-tekst.mapa-ttd-komunikat', t.komunikat) : null,
          // Zatrzymaj statek po zleceniu (jak „zatrzymaj w zajezdni” w OpenTTD): po rozładunku albo po powrocie na A.
          t.status === 'aktywna' && t.start_s ? h('div.rzad.mapa-ttd-zatrzymaj', { style: 'gap:6px;margin-top:6px;flex-wrap:wrap' },
            h('span.slaby.maly-tekst', 'Zatrzymaj statek:'),
            t.zatrzymaj_po === 'na_a' ? h('span.maly-tekst.mapa-ttd-premium', `wraca na ${t.a} i stanie`) : [
              h('button.przycisk.maly' + (t.zatrzymaj_po === 'rozladunek' ? '' : '.drugi'), { type: 'button', title: `Po najbliższym rozładunku zostaje na ${t.b}`,
                onclick: () => zatrzymaj(t, t.zatrzymaj_po === 'rozladunek' ? '' : 'rozladunek') }, `po rozładunku (na ${t.b})`),
              h('button.przycisk.maly' + (t.zatrzymaj_po === 'powrot' ? '' : '.drugi'), { type: 'button', title: `Po najbliższym rozładunku wraca pusty i staje na ${t.a}`,
                onclick: () => zatrzymaj(t, t.zatrzymaj_po === 'powrot' ? '' : 'powrot') }, `po powrocie (na ${t.a})`),
              t.zatrzymaj_po ? h('span.slaby.maly-tekst', '· kliknij ponownie, żeby odwołać') : null]) : null,
          h('div.rzad', { style: 'gap:6px;margin-top:6px;flex-wrap:wrap' },
            t.status === 'aktywna'
              ? h('button.przycisk.maly.drugi', { type: 'button', title: 'Statek staje od razu w porcie załadunku (bez dokończenia kursu)', onclick: () => status(t, 'wstrzymana') }, 'Wstrzymaj teraz')
              : h('button.przycisk.maly', { type: 'button', onclick: () => status(t, 'aktywna') }, 'Uruchom'),
            h('button.przycisk.maly.drugi', { type: 'button', onclick: () => { m.pokazOdcinek(t.ax, t.ay, t.bx, t.by); } }, 'Pokaż'),
            h('button.przycisk.maly.drugi', { type: 'button', onclick: () => otworzProjekt({ id: t.id, a: t.a, b: t.b, statek: `${t.firma_id}|${t.statek_id}`,
              towar: t.towar, ilosc: t.ilosc_t, oplata: t.oplata_kr_t, tryb: t.tryb, status: t.status }) }, 'Zmień'),
            h('button.przycisk.maly.zly', { type: 'button', onclick: async () => {
              if (!confirm(`Usunąć trasę ${t.a} → ${t.b}?`)) return;
              try { trasy = (await api('ttd_trasa_usun', { id: t.id })).trasy || []; wczytajStatki(); otworzListe(); } catch (e) { alert(e.message); }
            } }, 'Usuń')));
        return h('li.mapa-ttd-trasa' + (wyroznij === t.id ? '.wyrozniona' : ''), { 'data-trasa': t.id }, drzewo);
      })),
      h('p.slaby.maly-tekst', 'Kurs: załadunek na A → lot → rozładunek na B → powrót. Czas w porcie zależy od jakości portu, klasy statku, kapitana i magazynów (brak towaru — statek czeka). Rozliczenie przy rozładunku; utrzymanie floty, pensje i odsetki schodzą z rachunku firmy w czasie świata.'));
      m.odswiez();
      if (przewin !== null) panel.scrollTop = przewin;
      if (wyroznij !== null) panel.querySelector(`[data-trasa="${wyroznij}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
  }

  function otworzProjekt(p) {
    if (gosc) return;
    projekt = { a: '', b: '', statek: '', towar: '', ilosc: 0, oplata: 0, status: 'szkic', ...p };
    czekaNa = !projekt.a ? 'a' : !projekt.b ? 'b' : null;
    pNowa.classList.add('wl'); pTrasy.classList.remove('wl'); pTowary.classList.remove('wl'); towarWybrany = null; rysujLegende(); pFirma.classList.remove('wl'); pStocznia.classList.remove('wl'); wyborPlanety = null; stoczniePokaz = false;
    panel.hidden = false;
    m.schowajInne?.(panel);
    rysujProjekt();
    m.odswiez();
  }

  // Kalkulacja trasy (projektant i lista tras): odległość, czasy, ceny dziś, marża albo opłaty, utrzymanie, zysk na dobę.
  // d: { a, b, tryb, towar, ilosc, oplata, statek: { hipernaped, utrzymanie_kr_doba }, rA, rB, obieg_s?, lot_s? }.
  // Działająca trasa podaje obieg_s i lot_s z serwera (czasy, według których naprawdę lata).
  function kalkulacja(kalk, d) {
    wyczysc(kalk);
    const A = m.planeta(d.a), B = m.planeta(d.b);
    if (!A || !B) { kalk.append(h('tr', h('td.slaby', 'Wybierz obie planety.'))); return; }
    const pc = Math.hypot(B.x - A.x, B.y - A.y);
    const c = czasKursu(pc, d.statek?.hipernaped || 2);
    // Czasy z serwera (ttd_czas_kursu albo bieżący cykl trasy): porty według jakości, magazynu A, statku i kapitana.
    const cz = d.czasy;
    if (cz?.obieg_s) { c.obieg = cz.obieg_s / 3600; c.lot = (cz.lot_s || 0) / 3600 || c.lot; }
    const portOpis = (jakosc, sek, extra) => `${jakosc ? `port ${jakosc}/5 · ` : ''}~${ileCzasu(sek)}${extra || ''}`;
    const wA = d.rA.find((r) => r.towar === d.towar), wB = d.rB.find((r) => r.towar === d.towar);
    const obiegiDoba = 24 / c.obieg;
    const cA = wA?.cena_kr_t, cB = wB?.cena_kr_t;
    const roznica = cA != null && cB != null ? cB - cA : null;
    const maksOplata = roznica === null ? null : 0.6 * Math.max(0, roznica); // jak w api/ttd.php (TTD_FRACHT_UDZIAL)
    let naKurs = null, uwaga = '';
    if (d.tryb === 'fracht') {
      if (maksOplata === null) uwaga = 'Brak cen na obu planetach — nadawcy nie wycenią opłaty.';
      else if (d.oplata > maksOplata) { naKurs = 0; uwaga = `Za drogo: nadawcy zapłacą najwyżej ${liczba(Math.floor(maksOplata))} kr/t.`; }
      else naKurs = d.ilosc * d.oplata;
    } else if (roznica !== null) naKurs = d.ilosc * roznica;
    const utrzymanie = d.statek?.utrzymanie_kr_doba || 0;
    const w = (k, v, klasa = '') => h('tr', h('th', k), h('td' + klasa, v));
    kalk.append(
      w('Odległość', `${liczba(pc, 1)} pc`),
      w('Lot A → B', `~${liczba(c.lot, 1)} h${cz ? '' : ` (skok ${liczba(c.skok, 1)} h)`}`),
      cz?.ladunek_s ? w(`Załadunek na ${d.a}`, portOpis(cz.jakosc_a, cz.ladunek_s, cz.czekanie_s > 0
        ? ` (w magazynach ${liczba(cz.dostepne_t || 0)} t — czeka ~${ileCzasu(cz.czekanie_s)} na produkcję)` : cz.dostepne_t != null ? ` (w magazynach ${liczba(cz.dostepne_t)} t)` : ''),
        cz.czekanie_s > 0 ? '.status-nieobecny' : '') : null,
      cz?.rozladunek_s ? w(`Rozładunek na ${d.b}`, portOpis(cz.jakosc_b, cz.rozladunek_s)) : null,
      w('Obieg z załadunkiem i rozładunkiem', `~${liczba(c.obieg, 1)} h · ${liczba(obiegiDoba, 2)} na dobę`),
      w('Ceny dziś', cA != null ? `${d.a}: ${liczba(cA)} kr/t · ${d.b}: ${cB != null ? liczba(cB) + ' kr/t' : 'brak rynku (cena bazowa)'}` : '—'),
      d.tryb === 'fracht' ? w('Nadawcy płacą najwyżej', maksOplata === null ? '—' : `${liczba(Math.floor(maksOplata))} kr/t (60% różnicy cen)`) : null,
      w(d.tryb === 'fracht' ? 'Opłaty / kurs' : 'Marża / kurs', naKurs === null ? '—' : kr(naKurs), naKurs !== null && naKurs <= 0 ? '.status-nieobecny' : ''),
      d.tryb === 'handel' && cA != null ? w('Zakup ładunku / kurs', kr(d.ilosc * cA)) : null,
      utrzymanie ? w('Utrzymanie statku / dobę', kr(utrzymanie)) : null,
      w('Zysk / dobę', naKurs === null ? '—' : kr(naKurs * obiegiDoba - utrzymanie), naKurs !== null && naKurs * obiegiDoba - utrzymanie < 0 ? '.status-nieobecny' : '.status-dostepny'),
      uwaga ? h('tr', h('td.status-nieobecny', { colSpan: 2 }, uwaga)) : null,
      h('tr', h('td.slaby.maly-tekst', { colSpan: 2 }, 'Ceny bez wpływu twoich dostaw: każda dostawa obniża cenę na B, a zakupy podnoszą ją na A — zysk spada, gdy rynek się nasyca, i wraca w ciągu kilku dni.')));
  }

  async function rysujProjekt() {
    const pr = projekt;
    if (!pr) return;
    const info = h('div');
    const tresc = h('div');
    wyczysc(panel).append(glowa(pr.id ? 'Zmiana trasy' : 'Nowa trasa'), tresc, info);
    const planetaPole = (k, opis) => h('div.mapa-ttd-pole',
      h('label.maly-tekst', opis),
      h('div.rzad', { style: 'gap:6px' },
        h('b.rozpycha', pr[k] || (czekaNa === k ? '— kliknij planetę na mapie —' : '—')),
        h('button.przycisk.maly' + (czekaNa === k ? '' : '.drugi'), { type: 'button', onclick: () => { czekaNa = czekaNa === k ? null : k; rysujProjekt(); } },
          czekaNa === k ? 'Anuluj wybór' : 'Wybierz na mapie')));
    tresc.append(planetaPole('a', 'Skąd (załadunek)'), planetaPole('b', 'Dokąd (rozładunek)'));
    if (czekaNa) tresc.append(h('p.slaby.maly-tekst', 'Kliknij planetę na mapie.'));

    // Statek
    if (statki === null) {
      try { statki = (await api('ttd_statki')).statki || []; } catch (e) { statki = []; info.append(h('div.komunikat.blad', e.message)); }
      if (projekt !== pr) return;
    }
    // Bez floty projekt idzie dalej (towar, kalkulacja dla typowego frachtowca); zapis wymaga statku firmy.
    const bezFloty = !statki.length;
    if (!pr.statek && !bezFloty) pr.statek = `${statki[0].firma_id}|${statki[0].id}`;
    const statek = () => statki.find((s) => `${s.firma_id}|${s.id}` === pr.statek) || statki[0] || { ladownosc_t: 0 };
    const wyborStatku = bezFloty
      ? h('div', h('div.slaby.maly-tekst', 'Nie zarządzasz flotą żadnej firmy — kalkulacja dla typowego frachtowca. Zapis trasy wymaga firmy przewozowej ze statkiem.'),
        h('button.przycisk.maly.drugi', { type: 'button', style: 'margin-top:6px', onclick: () => otworzFirme() }, 'Załóż firmę i kup statek'))
      : h('select', { onchange: () => { pr.statek = wyborStatku.value; const s = statek(); if (s.ladownosc_t) pr.ilosc = s.ladownosc_t; rysujProjekt(); } },
      statki.map((s) => h('option', { value: `${s.firma_id}|${s.id}`, selected: `${s.firma_id}|${s.id}` === pr.statek },
        `${s.nazwa} · ${s.firma} · ${s.ladownosc_t ? liczba(s.ladownosc_t) + ' t' : 'ładowność ?'}${s.stan && s.stan !== 'sprawny' ? ' · ' + s.stan : ''}`)));
    tresc.append(h('div.mapa-ttd-pole', h('label.maly-tekst', 'Transportowiec'), wyborStatku));
    if (!pr.ilosc) pr.ilosc = statek().ladownosc_t || 10000;

    // Towar z rynku planety załadunku (co tam się produkuje, z ceną lokalną).
    const [rA, rB] = await Promise.all([rynek(pr.a), rynek(pr.b)]);
    if (projekt !== pr) return;
    const dozwolone = Array.isArray(statek().kategorie) ? statek().kategorie : null;
    const rAd = dozwolone ? rA.filter((r) => dozwolone.includes(r.kategoria)) : rA;
    if (pr.towar && !rAd.some((r) => r.towar === pr.towar)) pr.towar = '';
    const produkowane = rAd.filter((r) => r.produkcja_t_doba > 0);
    const lista = produkowane.length ? produkowane : rAd;
    if (!pr.towar && lista.length) pr.towar = lista[0].towar;
    // Unikaty (migracja 106): limit ładunku na kurs, kapitan z rangą Pilotażu kosmicznego albo Astronawigacji, warunki.
    if (!listaTowarow) {
      try { listaTowarow = (await api('publiczne_towary')).towary || []; } catch { listaTowarow = []; }
      if (projekt !== pr) return;
    }
    const wym = listaTowarow.find((t) => t.kod === pr.towar) || null;
    const limitTowaru = wym?.ladunek_max_t || null;
    if (limitTowaru && pr.ilosc > limitTowaru) pr.ilosc = limitTowaru;
    const maksLadunek = Math.min(...[statek().ladownosc_t, limitTowaru].filter((x) => x > 0));
    const ocenaKapitana = () => {
      if (!wym?.kapitan_min_ranga || bezFloty) return null;
      const r = statek().kapitan_ranga;
      if (r == null) return h('div.mapa-ttd-uwaga-zla', 'Statek bez kapitana — uruchomienie trasy wymaga kapitana (zatrudnisz go w porcie siedziby firmy).');
      if (r < wym.kapitan_min_ranga) return h('div.mapa-ttd-uwaga-zla', `Kapitan ma rangę ${r} — za mało dla tego ładunku.`);
      return h('div.mapa-ttd-uwaga-ok', `Kapitan ma rangę ${r} — wystarczy.`);
    };
    const uwagaUnikatu = wym?.unikat ? h('div.mapa-ttd-uwaga.maly-tekst',
      h('b', 'Towar unikalny'),
      h('div', [limitTowaru ? `najwyżej ${liczba(limitTowaru)} t na kurs` : null,
        wym.kapitan_min_ranga ? `kapitan: Pilotaż kosmiczny albo Astronawigacja ≥ ${wym.kapitan_min_ranga}` : null,
        wym.warunki || null].filter(Boolean).join(' · ')),
      ocenaKapitana()) : null;
    const wyborTowaru = h('select', { onchange: () => { pr.towar = wyborTowaru.value; rysujProjekt(); } },
      !lista.length ? h('option', { value: '' }, pr.a ? 'Na tej planecie nie ma rynku' : 'Najpierw wybierz planetę załadunku')
        : lista.map((r) => h('option', { value: r.towar, selected: r.towar === pr.towar },
          `${r.towar_nazwa} · ${nazwaKategorii(r.kategoria)} · ${liczba(r.cena_kr_t)} kr/t${r.produkcja_t_doba > 0 ? ` · ${liczba(r.produkcja_t_doba)} t/d` : ''}`)));
    const ilosc = h('input', { type: 'number', min: 1, step: 1, max: Number.isFinite(maksLadunek) ? maksLadunek : null, value: pr.ilosc,
      oninput: () => { pr.ilosc = Math.min(Number(ilosc.value) || 0, Number.isFinite(maksLadunek) ? maksLadunek : Infinity); licz(); } });
    const oplata = h('input', { type: 'number', min: 0, step: 1, value: pr.oplata, oninput: () => { pr.oplata = Number(oplata.value) || 0; licz(); } });
    pr.tryb = pr.tryb === 'fracht' ? 'fracht' : 'handel';
    const tryb = h('div.mapa-ttd-chipy',
      ...[['handel', 'Handel własny', 'Firma kupuje towar na A i sprzedaje na B'], ['fracht', 'Fracht za opłatą', 'Wozisz cudzy ładunek; nadawcy płacą opłatę tranzytową']]
        .map(([k, n, opis]) => h('button.mapa-ttd-chip' + (pr.tryb === k ? '.wl' : ''), { type: 'button', title: opis, onclick: () => { pr.tryb = k; rysujProjekt(); } }, n)));
    tresc.append(h('div.mapa-ttd-pole', h('label.maly-tekst', 'Towar'), wyborTowaru, uwagaUnikatu),
      h('div.mapa-ttd-pole', h('label.maly-tekst', 'Tryb'), tryb),
      h('div.rzad', { style: 'gap:10px' },
        h('div.mapa-ttd-pole.rozpycha', h('label.maly-tekst', `Ładunek [t]${Number.isFinite(maksLadunek) ? ` · maks. ${liczba(maksLadunek)}` : ''}`), ilosc),
        pr.tryb === 'fracht' ? h('div.mapa-ttd-pole.rozpycha', h('label.maly-tekst', 'Opłata tranzytowa [kr/t]'), oplata) : null));

    const kalk = h('table.tabela.mapa-ttd-kalk');
    tresc.append(h('div.slaby.maly-tekst', { style: 'margin-top:8px' }, 'Kalkulacja (szacunek, czas świata)'), kalk);
    let czasySerwera = null, zegarCzasow = null;
    const pobierzCzasy = () => {
      clearTimeout(zegarCzasow);
      if (!pr.a || !pr.b || !pr.towar) return;
      zegarCzasow = setTimeout(async () => {
        const [firma_id, statek_id] = (pr.statek || '').split('|');
        try {
          czasySerwera = await api('ttd_czas_kursu', undefined, { skad: pr.a, dokad: pr.b, towar: pr.towar, ilosc: String(pr.ilosc || 0), firma_id: firma_id || '', statek_id: statek_id || '' });
          if (projekt === pr) liczTeraz();
        } catch { /* bez serwera — szacunek z przeglądarki */ }
      }, 350);
    };
    const liczTeraz = () => kalkulacja(kalk, { a: pr.a, b: pr.b, tryb: pr.tryb, towar: pr.towar, ilosc: pr.ilosc, oplata: pr.oplata, statek: statek(), rA, rB, czasy: czasySerwera });
    const licz = () => { liczTeraz(); pobierzCzasy(); };
    licz();

    const zapisz = async (status) => {
      const [firma_id, statek_id] = pr.statek.split('|');
      try {
        const r = await api('ttd_trasa_zapisz', { id: pr.id || 0, firma_id, statek_id, a: pr.a, b: pr.b, towar: pr.towar, ilosc_t: pr.ilosc, oplata_kr_t: pr.tryb === 'fracht' ? pr.oplata : 0, tryb: pr.tryb, status });
        trasy = r.trasy || [];
        wczytajStatki();
        otworzListe();
      } catch (e) { wyczysc(info).append(h('div.komunikat.blad', e.message)); }
    };
    tresc.append(h('div.rzad', { style: 'gap:8px;margin-top:12px;flex-wrap:wrap' },
      h('button.przycisk.maly', { type: 'button', disabled: bezFloty || !(pr.a && pr.b && pr.towar), onclick: () => zapisz('aktywna') }, 'Zapisz i uruchom'),
      h('button.przycisk.maly.drugi', { type: 'button', disabled: bezFloty || !(pr.a && pr.b && pr.towar), onclick: () => zapisz('szkic') }, 'Zapisz szkic')),
      !pr.a || !pr.b ? h('p.slaby.maly-tekst', 'Wybierz obie planety — towar i kalkulacja pojawią się od razu.') : null);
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
        h('span.rozpycha', p.planeta), h('b', `${p.bilans > 0 ? '+' : '−'}${tKrotko(Math.abs(p.bilans))}`), h('span.slaby', `${liczba(p.cena)} kr/t`));
      const tania = nadwyzki.length ? Math.min(...nadwyzki.map((p) => p.cena)) : null;
      const droga = niedobory.length ? Math.max(...niedobory.map((p) => p.cena)) : null;
      wyczysc(szczegoly).append(
        h('div.mapa-ttd-towar-glowa', h('i', { style: `background:${kolor(t.kategoria)}` }), h('b.rozpycha', t.nazwa),
          h('button.mapa-publ-przycisk', { type: 'button', title: 'Wyczyść z mapy', 'aria-label': 'Wyczyść z mapy',
            onclick: () => { towarWybrany = null; rysujLegende(); m.odswiez(); otworzTowary(); } }, '×')),
        h('div.slaby.maly-tekst', `${nazwaKategorii(t.kategoria)} · cena bazowa ${liczba(t.cena_bazowa_kr_t)} kr/t`
          + (tania !== null && droga !== null ? ` · od ${liczba(tania)} do ${liczba(droga)} kr/t` : '')),
        h('div.mapa-ttd-kolumny',
          h('div', h('div.mapa-ttd-naglowek.nadwyzka', `Nadwyżka · ${nadwyzki.length}`),
            nadwyzki.length ? h('ul.lista', nadwyzki.slice(0, 12).map(wiersz)) : h('p.slaby.maly-tekst', 'Nikt nie ma nadwyżki.')),
          h('div', h('div.mapa-ttd-naglowek.niedobor', `Niedobór · ${niedobory.length}`),
            niedobory.length ? h('ul.lista', niedobory.slice(0, 12).map(wiersz)) : h('p.slaby.maly-tekst', 'Nikt nie zgłasza niedoboru.'))),
        h('p.slaby.maly-tekst', 'Na mapie: niebieski — nadwyżka (produkcja ponad zużycie), czerwony — niedobór. Wielkość = tony na dobę.'));
    } catch (e) { wyczysc(szczegoly).append(h('div.komunikat.blad', e.message)); }
  }

  async function otworzTowary() {
    projekt = null; czekaNa = null;
    pNowa.classList.remove('wl'); pTrasy.classList.remove('wl'); pTowary.classList.add('wl'); pFirma.classList.remove('wl'); pStocznia.classList.remove('wl');
    wyborPlanety = null; stoczniePokaz = false;
    panel.hidden = false;
    m.schowajInne?.(panel);
    const kafelki = h('div.mapa-ttd-kafelki');
    const chipy = h('div.mapa-ttd-chipy');
    const szczegoly = h('div.mapa-ttd-szczegoly');
    const szukaj = h('input.mapa-ttd-szukaj', { placeholder: 'Szukaj towaru', value: szukanyTowar, oninput: () => { szukanyTowar = szukaj.value; rysujKafelki(); } });
    wyczysc(panel).append(glowa('Towary'), chipy, szukaj, kafelki, szczegoly);
    if (!listaTowarow) {
      kafelki.append(h('p.slaby.maly-tekst', 'Ładowanie towarów…'));
      try { listaTowarow = (await api('publiczne_towary')).towary || []; } catch (e) { wyczysc(kafelki).append(h('div.komunikat.blad', e.message)); return; }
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
        h('span.mapa-ttd-kafelek-nazwa', t.nazwa), h('span.mapa-ttd-kafelek-cena', `${liczba(t.cena_bazowa_kr_t)} kr/t`))) : [h('p.slaby.maly-tekst', 'Brak towarów.')]));
    }
    rysujChipy();
    rysujKafelki();
    if (towarWybrany) wybierzTowar(towarWybrany, szczegoly);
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
      g.fillText(`${nadwyzka ? '+' : '−'}${tKrotko(Math.abs(p.bilans))}`, sx, sy + r + 14);
      g.restore();
    }
  }

  // ---------- firma przewozowa i stocznia (OpenTTD: założenie firmy z kredytem, zakup pojazdu w doku) ----------
  const kwota = (n) => krKrotko(n);
  async function wczytajFirmy() { stanFirm = await api('ttd_firmy'); statki = null; return stanFirm; }
  function podswietl(b) { for (const x of [pNowa, pTrasy, pTowary, pFirma, pStocznia]) x.classList.toggle('wl', x === b); }
  const klasaNazwa = (k, d) => d.katalog.find((x) => x.kod === k)?.nazwa || 'statek';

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
      h('p.maly-tekst', `Zakładasz firmę przewozową w tym świecie (rok ${d.rok}). Bank Galaktyczny daje kredyt startowy ${kwota(d.kredyt.start)}`
        + ` (limit ${kwota(d.kredyt.maks)}, ${liczba(d.kredyt.procent_rok, 1)}% rocznie). Za te pieniądze kupisz pierwsze statki w stoczni.`),
      h('div.mapa-ttd-pole', h('label.maly-tekst', 'Nazwa firmy'), nazwa),
      h('div.mapa-ttd-pole', h('label.maly-tekst', 'Siedziba'), h('div.rzad', { style: 'gap:6px' }, siedzibaEl, wybierz)),
      h('button.przycisk.maly', { type: 'button', onclick: async () => {
        try {
          await api('ttd_firma_zaloz', { nazwa: nazwa.value, siedziba });
          otworzFirme('Firma założona. Kredyt startowy jest na rachunku — kup pierwszy statek w stoczni.');
        } catch (e) { wyczysc(info).append(h('div.komunikat.blad', e.message)); }
      } }, 'Załóż firmę'),
      info);
  }

  // Karta firmy w zakładkach: Finanse, Flota, Kapitanowie, Trasy (ostatnio wybrana zostaje).
  function kartaFirmy(f, d) {
    const info = h('div');
    const kredyt = async (zmiana) => {
      try { await api('ttd_kredyt', { firma_id: f.id, zmiana }); otworzFirme(); } catch (e) { wyczysc(info).append(h('div.komunikat.blad', e.message)); }
    };
    const wartoscFloty = f.flota.reduce((s, x) => s + (d.katalog.find((k) => k.kod === x.klasa)?.cena_kr || 0), 0);
    const zakladki = [['finanse', 'Finanse'], ['flota', `Flota · ${f.flota.length}`], ['kapitanowie', 'Kapitanowie'], ['trasy', 'Trasy']];
    const pasekZakladek = h('div.mapa-ttd-zakladki');
    const tresc = h('div.mapa-ttd-zakladka');
    const trasyFirmy = () => trasy.filter((t) => t.firma_id === f.id);
    const widoki = {
      finanse: () => h('div',
        h('table.tabela.mapa-ttd-kalk',
          h('tr', h('th', 'Rachunek'), h('td', h('b', { 'data-saldo-firmy': f.id }, kwota(f.saldo)))),
          h('tr', h('th', 'Kredyt'), h('td', kwota(f.kredyt), h('div.rzad', { style: 'gap:4px;margin-top:4px;flex-wrap:wrap' },
            h('button.przycisk.maly.drugi', { type: 'button', disabled: f.kredyt + d.kredyt.krok > d.kredyt.maks, onclick: () => kredyt(d.kredyt.krok) }, `pożycz ${kwota(d.kredyt.krok)}`),
            h('button.przycisk.maly.drugi', { type: 'button', disabled: f.kredyt < d.kredyt.krok || f.saldo < d.kredyt.krok, onclick: () => kredyt(-d.kredyt.krok) }, `spłać ${kwota(d.kredyt.krok)}`)))),
          h('tr', h('th', 'Wartość firmy'), h('td', kwota(f.saldo - f.kredyt + wartoscFloty), h('div.slaby.maly-tekst', 'rachunek − kredyt + flota po cenie zakupu')))),
        h('button.przycisk.maly', { type: 'button', style: 'margin-top:8px', onclick: () => otworzFinanse(f.id) }, 'Wykres finansów')),
      flota: () => {
        const lista = h('div.mapa-ttd-podglad-statki');
        const rysuj = () => {
          const t = terazS();
          wyczysc(lista).append(...(f.flota.length ? f.flota.map((s) => {
            const tr = trasy.find((x) => x.firma_id === f.id && x.statek_id === s.id && x.status === 'aktywna' && x.start_s);
            return h('div.mapa-ttd-podglad-statek',
              h('div.rzad', h('b.rozpycha', s.nazwa), h('span.slaby.maly-tekst', s.stan)),
              h('div.slaby.maly-tekst', [klasaNazwa(s.klasa, d), `${liczba(s.ladownosc_t)} t`].join(' · ')),
              h('div.maly-tekst', tr ? `${tr.a} → ${tr.b} · ${fazaStatku(tr, t).opis}` : `stoi${s.planeta ? ` na ${s.planeta}` : ''}`),
              tr ? h('button.przycisk.maly.drugi', { type: 'button', style: 'margin-top:4px', onclick: () => otworzListe(tr.id) }, 'Trasa statku') : null);
          }) : [h('p.slaby.maly-tekst', 'Brak statków. Kup pierwszy w stoczni.')]));
        };
        rysuj();
        const zegar = setInterval(() => (lista.isConnected ? rysuj() : clearInterval(zegar)), 5000);
        return h('div', lista,
          h('div.rzad', { style: 'gap:6px;margin-top:8px;flex-wrap:wrap' },
            h('button.przycisk.maly', { type: 'button', onclick: () => otworzStocznie(f.id) }, 'Kup statek'),
            h('button.przycisk.maly.drugi', { type: 'button', disabled: !f.flota.length, onclick: () => otworzProjekt({}) }, 'Nowa trasa')));
      },
      kapitanowie: () => sekcjaKapitanow(f),
      trasy: () => {
        const t = trasyFirmy();
        return h('div',
          t.length ? h('table.tabela.mapa-ttd-kalk', t.map((x) => h('tr',
            h('th', `${x.a} → ${x.b}`, h('div.slaby.maly-tekst', x.statek)),
            h('td', h('span' + (x.status === 'aktywna' ? '.status-dostepny' : x.status === 'wstrzymana' ? '.status-nieobecny' : '.slaby'),
              { aktywna: 'w trasie', wstrzymana: 'wstrzymana', szkic: 'szkic' }[x.status] || x.status),
              x.kursow ? h('div.slaby.maly-tekst', `${liczba(x.kursow)} kursów · ${krKrotko(x.przychod - x.koszt)}`) : null,
              x.komunikat ? h('div.maly-tekst.mapa-ttd-komunikat', x.komunikat) : null))))
            : h('p.slaby.maly-tekst', 'Firma nie ma jeszcze tras.'),
          h('div.rzad', { style: 'gap:6px;margin-top:8px;flex-wrap:wrap' },
            h('button.przycisk.maly', { type: 'button', onclick: () => otworzListe() }, 'Wszystkie trasy'),
            h('button.przycisk.maly.drugi', { type: 'button', disabled: !f.flota.length, onclick: () => otworzProjekt({}) }, 'Nowa trasa')));
      },
    };
    const pokaz = (k) => {
      zakladkaFirmy = widoki[k] ? k : 'finanse';
      wyczysc(pasekZakladek).append(...zakladki.map(([kk, n]) => h('button.mapa-ttd-chip' + (kk === zakladkaFirmy ? '.wl' : ''), { type: 'button', onclick: () => pokaz(kk) }, n)));
      wyczysc(tresc).append(widoki[zakladkaFirmy]());
    };
    pokaz(zakladkaFirmy);
    return h('div.mapa-ttd-blok',
      h('div.rzad', h('b.rozpycha', f.nazwa), h('span.slaby.maly-tekst', f.siedziba ? `siedziba: ${f.siedziba}` : f.profil)),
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

  function sekcjaKapitanow(f) {
    const el = h('div');
    const tresc = h('div', h('p.slaby.maly-tekst', 'Łączenie z biurem portowym…'));
    el.append(tresc);
    const bonusy = (b) => (b?.length ? b.join(', ') : 'bez bonusów');
    const wczytaj = async (komunikat) => {
      let d, st;
      try {
        [d, st] = await Promise.all([api('ttd_kapitanowie', undefined, { firma_id: f.id }), api('ttd_statki').then((x) => x.statki || [])]);
      } catch (e) { wyczysc(tresc).append(h('p.slaby.maly-tekst', e.message)); return; }
      statki = st;
      const flota = st.filter((s) => s.firma_id === f.id);
      const akcja = async (nazwa, dane, ok) => {
        try { await api(nazwa, { firma_id: f.id, ...dane }); stanFirm = null; trasy = []; wczytaj(ok); } catch (e) { wyczysc(blad).append(h('div.komunikat.blad', e.message)); }
      };
      const blad = h('div');
      wyczysc(tresc).append(
        komunikat ? h('div.komunikat.ok', komunikat) : '', blad,
        h('div.slaby.maly-tekst', 'Na statkach'),
        flota.length ? h('ul.lista', flota.map((s) => h('li',
          h('div.rzad', h('b.rozpycha', s.nazwa), s.kapitan ? h('span.maly-tekst' + (s.kapitan.premium ? '.mapa-ttd-premium' : '.slaby'), s.kapitan.premium ? 'premium' : 'z przydziału') : null),
          s.kapitan ? h('div.slaby.maly-tekst', `${s.kapitan.imie} · ${bonusy(s.kapitan.bonusy)}`) : null,
          s.kapitan?.czeka ? h('div.maly-tekst.mapa-ttd-premium', czekaNaPoklad(s.kapitan.czeka.imie, s.kapitan.czeka.planeta, s.kapitan.czeka.na_poklad_s)) : null)))
          : h('p.slaby.maly-tekst', 'Brak statków.'),
        h('div.slaby.maly-tekst', { style: 'margin-top:8px' }, `Zatrudnieni (premium) · ${d.zatrudnieni.length}`),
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
                if (confirm(`Zwolnić kapitana ${k.imie}? Zejdzie ze statku w najbliższym porcie, a od nowego cyklu poprowadzi go kapitan z przydziału.`)) akcja('ttd_kapitan_zwolnij', { osoba_id: k.osoba_id }, `${k.imie} zwolniony.`);
              } }, 'Zwolnij')));
        })) : h('p.slaby.maly-tekst', 'Nikogo — statki prowadzą kapitanowie z przydziału.'),
        h('div.slaby.maly-tekst', { style: 'margin-top:8px' }, d.port ? `Do zatrudnienia w porcie ${d.port}` : 'Do zatrudnienia'),
        !d.port ? h('p.slaby.maly-tekst', 'Firma nie ma siedziby — kapitanów premium zatrudnia się w jej porcie.')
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
    projekt = null; czekaNa = null; wyborPlanety = null; stoczniePokaz = false; towarWybrany = null; rysujLegende();
    podswietl(pFirma);
    panel.hidden = false;
    m.schowajInne?.(panel);
    const tresc = h('div', h('p.slaby.maly-tekst', 'Łączenie z rejestrem firm…'));
    wyczysc(panel).append(glowa('Firma przewozowa'), komunikat ? h('div.komunikat.ok', komunikat) : '', tresc);
    m.odswiez();
    let d;
    try { d = await wczytajFirmy(); } catch (e) { wyczysc(tresc).append(h('div.komunikat.blad', e.message)); return; }
    wyczysc(tresc);
    if (!d.zalozona) tresc.append(formularzZalozenia(d));
    for (const f of d.firmy) tresc.append(kartaFirmy(f, d));
  }

  async function otworzStocznie(firmaId, stocznia = '') {
    projekt = null; czekaNa = null; towarWybrany = null; rysujLegende();
    podswietl(pStocznia);
    panel.hidden = false;
    m.schowajInne?.(panel);
    stoczniePokaz = true;
    const tresc = h('div', h('p.slaby.maly-tekst', 'Łączenie ze stoczniami…'));
    wyczysc(panel).append(glowa('Stocznia'), tresc);
    m.odswiez();
    let d;
    try { d = stanFirm || await wczytajFirmy(); } catch (e) { wyczysc(tresc).append(h('div.komunikat.blad', e.message)); return; }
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
    const ileWStoczni = (s) => d.katalog.filter((k) => k.stocznie[s] !== undefined).length;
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
      const zaDrogo = tutaj && cena > firma.saldo;
      const roznica = (c) => { const r = Math.round((c / cena - 1) * 100); return r ? ` (${r > 0 ? '+' : '−'}${Math.abs(r)}%)` : ''; };
      return h('div.mapa-ttd-statek' + (k.dostepny ? '' : '.niedostepny'),
        h('div.rzad', h('b.rozpycha', k.nazwa), h('span.mapa-ttd-cena', tutaj ? kwota(cena) : `od ${kwota(ceny[0][1])}`)),
        h('div.mapa-ttd-cechy',
          ceny.length === 1 ? h('span.wylacznosc', `tylko ${ceny[0][0]}`) : null,
          h('span', `${liczba(k.ladownosc_t)} t`), h('span', `hipernapęd klasy ${liczba(k.hipernaped, 2)}`),
          h('span', `przeładunek ${liczba(k.ladowanie_t_h)} t/h`), h('span', `${kwota(k.utrzymanie_kr_doba)}/dobę`),
          h('span', k.kategorie ? k.kategorie.map(nazwaKategorii).join(', ') : 'każdy ładunek')),
        h('div.slaby.maly-tekst', k.dostepny ? k.opis : `Dostępny od roku ${k.od_roku}. ${k.opis}`),
        inne.length ? h('div.mapa-ttd-ceny', h('span.slaby', tutaj ? 'Także:' : 'Kupisz w:'),
          inne.map(([s, c]) => h('button.mapa-ttd-chip', { type: 'button', title: `Przejdź do stoczni ${s}`, onclick: () => ustawStocznie(s) },
            `${s} ${kwota(c)}${tutaj ? roznica(c) : ''}`))) : null,
        k.dostepny && tutaj ? h('div.rzad', { style: 'gap:6px;margin-top:6px' }, nazwa,
          h('button.przycisk.maly', { type: 'button', disabled: zaDrogo, title: zaDrogo ? 'Za mało środków — weź kredyt w panelu Firma' : '', onclick: async () => {
            const gdzie = stoczniaWybrana;
            try {
              const r = await api('ttd_statek_kup', { firma_id: firma.id, klasa: k.kod, stocznia: gdzie, nazwa: nazwa.value });
              stanFirm = null; statki = null;
              otworzFirme(`Kupiono: ${r.statek.nazwa} — czeka w stoczni ${gdzie}.`);
            } catch (e) { wyczysc(info).append(h('div.komunikat.blad', e.message)); info.scrollIntoView({ block: 'nearest' }); }
          } }, zaDrogo ? 'Za mało środków' : 'Kup')) : null);
    }
    function rysujOferte() {
      wyczysc(filtry).append(
        chip(`Oferta: ${stoczniaWybrana} · ${ileWStoczni(stoczniaWybrana)}`, !stoczniaCaly, () => { stoczniaCaly = false; rysujOferte(); }),
        chip(`Cały katalog · ${d.katalog.length}`, stoczniaCaly, () => { stoczniaCaly = true; rysujOferte(); }),
        ...TYPY.map(([k, n]) => chip(n, stoczniaTyp === k, () => { stoczniaTyp = k; rysujOferte(); })));
      const lista = d.katalog.filter((k) => (stoczniaCaly || k.stocznie[stoczniaWybrana] !== undefined) && (!stoczniaTyp || k.typ === stoczniaTyp));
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
    tresc.append(
      h('div.mapa-ttd-pole', h('label.maly-tekst', 'Firma'),
        d.firmy.length > 1
          ? h('select', { onchange: (e) => otworzStocznie(e.target.value, stoczniaWybrana) }, d.firmy.map((f) => h('option', { value: f.id, selected: f.id === firma.id }, f.nazwa)))
          : h('b', firma.nazwa),
        h('div.slaby.maly-tekst', `rachunek ${kwota(firma.saldo)} · kredyt ${kwota(firma.kredyt)} · rok ${d.rok}`)),
      h('div.mapa-ttd-pole', h('label.maly-tekst', 'Stocznia — wybierz albo kliknij złoty znacznik na mapie'), wyborStoczni),
      h('p.slaby.maly-tekst', 'Każda stocznia ma własną ofertę i ceny. Modele „tylko …” kupisz w jednym miejscu.'),
      info, filtry, katalog);
    rysujOferte();
  }

  // ---------- rankingi firm ----------
  // Pierwsza zakładka: planety (PKB i rozwój od dostaw), dalej rankingi z api/ttd.php (ttd_ranking). W zakładkach
  // niejawnych serwer przysyła samo miejsce, a wartość tylko przy firmach gracza.
  async function otworzRanking() {
    projekt = null; czekaNa = null; wyborPlanety = null; stoczniePokaz = false; towarWybrany = null; rysujLegende();
    podswietl(null);
    panel.hidden = false;
    m.schowajInne?.(panel);
    m.odswiez();
    const tresc = h('div', h('p.slaby.maly-tekst', 'Ładowanie rankingów…'));
    wyczysc(panel).append(glowa('Rankingi'), tresc);
    let d;
    try { d = await api('ttd_ranking'); } catch (e) { wyczysc(tresc).append(h('div.komunikat.blad', e.message)); return; }
    const zakladki = [...d.zakladki.map((z) => [z.kod, z.nazwa]), ['planety', 'PKB planet']];
    const pasekZ = h('div.mapa-ttd-zakladki');
    const widok = h('div');
    let planeta = '';
    const punkty = (p) => `${liczba(p, p < 1 ? 3 : 2)} pkt`;
    const wartosc = (z, v) => (z.jednostka === 'pkt' ? punkty(v) : z.jednostka === 'kr' ? krKrotko(v)
      : z.jednostka === 'kr/dobę' ? `${krKrotko(v)}/dobę` : `${liczba(v)} ${z.jednostka}`);
    const tabela = (lista, opis) => (lista.length ? h('table.tabela.mapa-ttd-ranking', lista.map((x) => h('tr' + (x.moja ? '.moja' : ''),
      h('td.miejsce', `${x.miejsce}.`), h('td', x.firma, x.moja ? h('span.slaby.maly-tekst', ' · twoja firma') : null),
      h('td.wartosc', x.wartosc === null ? '' : opis(x.wartosc)))))
      : h('p.slaby.maly-tekst', 'Nikt jeszcze nie ma wyniku. Pierwszy rozliczony kurs otworzy ranking.'));
    const rysuj = () => {
      wyczysc(pasekZ).append(...zakladki.map(([k, n]) => h('button.mapa-ttd-chip' + (k === zakladkaRankingu ? '.wl' : ''),
        { type: 'button', onclick: () => { zakladkaRankingu = k; rysuj(); } }, n)));
      wyczysc(widok);
      if (!d.dostepny) widok.append(h('div.komunikat.blad', 'Rozwój planet i przewozy nie są jeszcze zapisywane — brakuje aktualizacji SQL/024.'));
      if (zakladkaRankingu === 'planety') {
        const lista = [...pkb.values()].sort((a, b) => b.doba_kr - a.doba_kr).slice(0, 50);
        widok.append(h('p.slaby.maly-tekst', 'Legalne PKB na dobę. Zielony procent to wzrost dzięki dostawom transportowców.'),
          h('table.tabela.mapa-ttd-ranking', lista.map((p, i) => h('tr', h('td.miejsce', `${i + 1}.`),
            h('td', h('button.mapa-ttd-odnosnik', { type: 'button', onclick: () => m.doPlanety(p.planeta) }, p.planeta)),
            h('td.wartosc', krKrotko(p.doba_kr), p.rozwoj > 0 ? h('div.status-dostepny.maly-tekst', rozwojTxt(p.rozwoj)) : null)))));
        return;
      }
      const z = d.zakladki.find((x) => x.kod === zakladkaRankingu) || d.zakladki[0];
      widok.append(h('p.slaby.maly-tekst', z.opis));
      if (z.kod === 'rozwoj' && d.planety.length) {
        const wybor = h('select', { 'aria-label': 'Planeta', onchange: () => { planeta = wybor.value; rysuj(); } },
          h('option', { value: '' }, 'Wszystkie planety razem'),
          d.planety.map((p) => h('option', { value: p.planeta, selected: p.planeta === planeta }, `${p.planeta} (${punkty(p.rozwoj)})`)));
        widok.append(h('div.mapa-ttd-pole', wybor));
        const p = d.planety.find((x) => x.planeta === planeta);
        if (p) { widok.append(tabela(p.lista, punkty)); return; }
      }
      widok.append(tabela(z.lista, (v) => wartosc(z, v)));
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
      g.fillText('stocznia', sx, sy - r - 5);
      g.restore();
    }
  }

  // ---------- podgląd firmy (telefon): co słychać w firmie, bez zmieniania czegokolwiek ----------
  async function otworzPodglad() {
    projekt = null; czekaNa = null; towarWybrany = null; wyborPlanety = null; stoczniePokaz = false; rysujLegende();
    for (const x of [pNowa, pTrasy, pTowary, pFirma, pStocznia]) x.classList.remove('wl');
    pPodglad.classList.add('wl');
    trasyWidoczne = true;
    panel.hidden = false;
    m.schowajInne?.(panel);
    const tresc = h('div', h('p.slaby.maly-tekst', 'Łączenie z firmą…'));
    wyczysc(panel).append(glowa('Moja firma'), tresc);
    let d;
    try { d = await api('ttd_podglad'); } catch (e) { wyczysc(tresc).append(h('div.komunikat.blad', e.message)); return; }
    trasy = d.trasy || [];
    m.odswiez();
    wyczysc(tresc);
    if (!d.firmy?.length) {
      tresc.append(h('p.slaby.maly-tekst', 'W tym świecie nie masz jeszcze firmy przewozowej. Załóż ją na komputerze: mapa → Firma.'));
      return;
    }
    const plus = (n) => `${n < 0 ? '' : '+'}${krKrotko(n)}`;
    for (const f of d.firmy) {
      const statki = h('div.mapa-ttd-podglad-statki');
      const rysujStatki = () => {
        const t = terazS();
        wyczysc(statki).append(...(f.flota.length ? f.flota.map((s) => {
          const tr = trasy.find((x) => x.firma_id === f.id && x.statek_id === s.id && x.status === 'aktywna' && x.start_s);
          const opis = tr ? fazaStatku(tr, t).opis : `stoi${s.planeta ? ` na ${s.planeta}` : ''}`;
          const kom = trasy.find((x) => x.firma_id === f.id && x.statek_id === s.id && x.komunikat)?.komunikat;
          return h('div.mapa-ttd-podglad-statek',
            h('div.rzad', h('b.rozpycha', s.nazwa), tr ? h('span.maly-tekst.status-dostepny', `${tr.a} → ${tr.b}`) : h('span.maly-tekst.slaby', 'bez trasy')),
            h('div.maly-tekst', opis),
            tr?.zatrzymaj_po ? h('div.maly-tekst.mapa-ttd-premium', tr.zatrzymaj_po === 'rozladunek' ? `stanie po rozładunku na ${tr.b}` : `stanie po powrocie na ${tr.a}`) : null,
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
    tresc.append(h('p.slaby.maly-tekst', `Stan na ${czasGry(d.teraz)} (czas świata). Zmiany — na komputerze.`));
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
    for (const x of [pNowa, pTrasy, pTowary, pStocznia]) x.classList.remove('wl');
    pFirma.classList.add('wl');
    panel.hidden = false;
    m.schowajInne?.(panel);
    const tresc = h('div', h('p.slaby.maly-tekst', 'Liczę finanse…'));
    wyczysc(panel).append(glowa('Finanse firmy'), tresc);
    let d;
    try { d = await api('ttd_finanse', undefined, { firma_id: fid, okres }); } catch (e) { wyczysc(tresc).append(h('div.komunikat.blad', e.message)); return; }
    const okresy = d.okresy || [];
    const etykieta = (o) => czasGry(o.od).slice(0, 5); // DD|MM
    const plus = (n) => `${n < 0 ? '−' : '+'}${krKrotko(Math.abs(n))}`;
    const biezacy = okresy[okresy.length - 1], poprzedni = okresy[okresy.length - 2];
    const nazwaOkresu = d.okres === 'doba' ? 'doba' : 'tydzień';
    const kafelek = (opis, wartosc, klasa = '') => h('div', h('small', opis), h('b' + klasa, wartosc));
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

  // Klik w statek na mapie (do 12 px od znacznika): mój — lista tras przewinięta do jego trasy; cudzy — krótka karta.
  function klikStatek(px, py) {
    let naj = null, d = 12;
    for (const p of statkiNaEkranie) { const dd = Math.hypot(p.sx - px, p.sy - py); if (dd <= d) { d = dd; naj = p.s; } }
    if (!naj) return false;
    if (!gosc && trasy.some((t) => t.id === naj.trasa)) { otworzListe(naj.trasa); return true; }
    projekt = null; czekaNa = null; wyborPlanety = null;
    for (const x of [pNowa, pTrasy, pTowary, pFirma, pStocznia]) x.classList.remove('wl');
    panel.hidden = false;
    m.schowajInne?.(panel);
    const opis = h('div.maly-tekst');
    const tik = () => { opis.textContent = fazaStatku(naj, terazS()).opis; };
    tik();
    const zegar = setInterval(() => (opis.isConnected ? tik() : clearInterval(zegar)), 1000);
    wyczysc(panel).append(glowa(naj.statek), h('table.tabela.mapa-ttd-kalk',
      h('tr', h('th', 'Firma'), h('td', naj.firma)),
      h('tr', h('th', 'Trasa'), h('td', `${naj.a} → ${naj.b}`)),
      h('tr', h('th', 'Ładunek'), h('td', naj.towar)),
      h('tr', h('th', 'Teraz'), h('td', opis))),
      h('p.slaby.maly-tekst', 'Statek innej firmy — widać tylko trasę i to, co robi.'));
    return true;
  }

  // Klik w planetę na mapie: w trybie wyboru ustawia początek albo cel trasy (zamiast otwierać kartę).
  function klikPlanety(p) {
    if (wyborPlanety && p) { const zuzyty = wyborPlanety(p); m.odswiez(); if (zuzyty) return true; }
    if (!projekt || !czekaNa || !p) return false;
    if ((czekaNa === 'b' && p.nazwa === projekt.a) || (czekaNa === 'a' && p.nazwa === projekt.b)) return true;
    if (czekaNa === 'a' && p.nazwa !== projekt.a) projekt.towar = '';
    projekt[czekaNa] = p.nazwa;
    czekaNa = czekaNa === 'a' && !projekt.b ? 'b' : null;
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
      g.fillText(krKrotko(p.doba_kr) + '/d', sx, sy + r + 14);
      g.restore();
    }
  }

  function linia(g, x0, y0, x1, y1, kolorLinii, przerywana, podpis) {
    const [ax, ay] = m.naEkran(x0, y0), [bx, by] = m.naEkran(x1, y1);
    g.save();
    g.strokeStyle = kolorLinii; g.lineWidth = 2;
    g.shadowColor = kolorLinii; g.shadowBlur = 8;
    if (przerywana) g.setLineDash([8, 6]);
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
    // grot w połowie: kierunek A → B
    const kat = Math.atan2(by - ay, bx - ax), mx = (ax + bx) / 2, my = (ay + by) / 2;
    g.setLineDash([]);
    g.fillStyle = kolorLinii;
    g.beginPath(); g.moveTo(mx + Math.cos(kat) * 8, my + Math.sin(kat) * 8);
    g.lineTo(mx + Math.cos(kat + 2.5) * 7, my + Math.sin(kat + 2.5) * 7);
    g.lineTo(mx + Math.cos(kat - 2.5) * 7, my + Math.sin(kat - 2.5) * 7); g.fill();
    if (podpis) {
      g.shadowBlur = 0;
      g.font = `10px ${m.kroj()}`;
      g.fillStyle = kolorLinii;
      g.fillText(podpis, mx + 8, my - 8);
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
      for (const p of pkb.values()) {
        const P = m.planeta(p.planeta);
        if (!P) continue;
        const [sx, sy] = m.naEkran(P.x, P.y);
        if (sx < -50 || sy < -50 || sx > szer + 50 || sy > wys + 50) continue;
        wykres(g, p, sx, sy);
      }
    }
    if (stoczniePokaz) rysujStocznie(g, szer, wys);
    // Statki — osobno, co klatkę (rysujRuch), nie w warstwie galaktyki.
    if (trasyWidoczne) for (const t of trasy) linia(g, t.ax, t.ay, t.bx, t.by, t.status === 'aktywna' ? '#4de2c9' : 'rgba(158, 240, 255, 0.55)', t.status !== 'aktywna', t.towar_nazwa);
    if (projekt?.a && projekt?.b) {
      const A = m.planeta(projekt.a), B = m.planeta(projekt.b);
      if (A && B) linia(g, A.x, A.y, B.x, B.y, '#ffd166', true, 'projekt');
    }
    if (projekt?.a) {
      const A = m.planeta(projekt.a);
      if (A) { const [sx, sy] = m.naEkran(A.x, A.y); g.save(); g.strokeStyle = '#ffd166'; g.lineWidth = 2; g.beginPath(); g.arc(sx, sy, 9, 0, Math.PI * 2); g.stroke(); g.restore(); }
    }
  }

  // Warstwa ruchu (mapa.js, klatka): statki liczone z zegara świata w każdej klatce — płynny lot przy każdym tempie.
  function rysujRuch(g) {
    if (!statkiWLocie.length) { statkiNaEkranie = []; return; }
    const [szer, wys] = m.rozmiar();
    rysujStatki(g, szer, wys);
  }

  // Statki na trasach: grot w kierunku lotu, w porcie — kółko. Moje (trasy gracza) złote, cudze turkusowe.
  function rysujStatki(g, szer, wys) {
    if (!statkiWLocie.length) return;
    const moje = new Set(trasy.map((t) => t.id));
    const t = terazS();
    statkiNaEkranie = [];
    for (const s of statkiWLocie) {
      const p = fazaStatku(s, t);
      const [sx, sy] = m.naEkran(p.x, p.y);
      if (sx < -20 || sy < -20 || sx > szer + 20 || sy > wys + 20) continue;
      statkiNaEkranie.push({ sx, sy, s });
      const c = moje.has(s.trasa) ? '#ffd166' : '#4de2c9';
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
      if (m.skala() >= 0.05) {
        g.save(); g.font = `10px ${m.kroj()}`; g.fillStyle = c;
        g.fillText(`${s.statek} · ${s.towar}`, sx + 10, sy - 8);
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
    if (!gosc) el.append(h('div.rzad', { style: 'gap:6px;margin-top:8px;flex-wrap:wrap' },
      h('button.przycisk.maly', { type: 'button', onclick: (e) => { e.stopPropagation(); otworzProjekt({ a: p.nazwa }); } }, 'Zaprojektuj trasę stąd'),
      stanFirm?.stocznie?.includes(p.nazwa) ? h('button.przycisk.maly.drugi', { type: 'button', onclick: (e) => { e.stopPropagation(); otworzStocznie(undefined, p.nazwa); } }, 'Stocznia: kup statek') : null));
    return el;
  }

  wczytajPkb();
  // Zegary gasną same, gdy mapa zniknie ze strony (pasek odłączony).
  // Odczyt z serwera (rozliczenia, położenia): co minutę; z aktywnymi trasami albo przy szybkim tempie (powyżej x60)
  // co 20 s. Ruch statków między odczytami liczy przeglądarka z zegara świata (rysujRuch), więc rzadszy odczyt nie szarpie.
  let odOdczytu = 0;
  const odczyt = setInterval(() => {
    if (!pasek.isConnected) { clearInterval(odczyt); return; }
    if (document.hidden) return; // karta w tle — bez odpytywania serwera
    odOdczytu += 10;
    const czesto = zegarSwiata().tempo > 60 || trasy.some((t) => t.status === 'aktywna');
    if (odOdczytu >= 60 || (czesto && odOdczytu >= 20)) { odOdczytu = 0; wczytajPkb(); if (!panel.hidden && pTrasy.classList.contains('wl')) odswiezListe(); }
  }, 10000);
  wczytajTrasy();
  if (!gosc) wczytajFirmy().catch(() => {});
  // pasek: przyciski do wiersza .mapa-przyciski (obok Szlaków i Flot), legenda: osobny wiersz pod nim.
  return { pasek, legenda, panel, rysuj, rysujRuch, sekcjaPlanety, klikPlanety, klikStatek, wybieraPlanete: () => !!((projekt && czekaNa) || wyborPlanety), zamknij: zamknijPanel };
}
