// Desant: konsola pokładowa ISD (api/desant.php, narzedzia/planety/MECHANIKA.md 26). Z lewej kula planety: prototyp
// planety w trybie konsoli (?konsola=1), który tylko przekazuje wskazane lądowisko. Rozkazy wykonuje serwer.
// Wygląd wspólny z Misjami solo i Śledztwami (css/gra.css). Przy oddziale scena zajmuje cały ekran, a konsola wysuwa się (K).

import { h, wyczysc, terazS, zegarSwiata } from '../rdzen/narzedzia.js';
import { api, odstep } from '../rdzen/api.js';
import '../rdzen/gra/ui.js';               // globalThis.GRA_UI: style, guziki, plansze, klawisze
import '../rdzen/planety/lot_nad.js';      // ustawia globalThis.LotNad

const IKONA = '<path d="M24 5l5 13 12 9H30l-6 6-6-6H7l12-9z"/><path d="M10 40c8-5 20-5 28 0"/>';
const ETAPY = { hangar: 'Wyjście z hangaru', dolot: 'Dolot na bliską orbitę', przelot: 'Przelot nad cel', atmosfera: 'Wejście w atmosferę' };
const ROLE = { mg: 'Dowodzenie: dowództwo', kapitan: 'Dowodzenie: kapitan', zastepca: 'Dowodzenie: pierwszy oficer, kapitana nie ma na pokładzie',
  zaloga: 'Podgląd. Rozkazy wydaje kapitan, a pod jego nieobecność pierwszy oficer.' };
const ROZKAZY = { marsz: 'Marsz', przeczesz: 'Przeczesywanie terenu', kordon: 'Kordon wokół Sentinela', obrona: 'Obrona okrężna', kryj: 'Rozproszenie i krycie',
  skan: 'Skan terenu', baza: 'Budowa bazy z nadajnikiem', powrot: 'Powrót pod prom', okop: 'Okopanie', analiza: 'Analiza obszaru', oslona: 'Ochrona bazy i promu' };
const FAZY_LOTU = { obrot: 'Obrót na kurs', lot: 'Lot po łuku', powrot: 'Zwrot ku planecie', nad: 'Okręt utrzymuje pozycję' };
const ODSWIEZ_MS = 10000;
const km = (v) => { const k = Math.round(v); return (k < 0 ? '−' : '') + String(Math.abs(k)).replace(/\B(?=(\d{3})+$)/g, ' '); };
const zegar = (s) => { const t = Math.max(0, Math.ceil(s)); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };

export default {
  id: 'desant',
  nazwa: 'Desant',
  ikona: IKONA,
  dostep: (stan) => !zegarSwiata().instancja && !!stan.desant?.okrety?.length,

  uruchom(w) {
    let d = null, zywy = true, numer = 0, numerPlanu = 0, wRozkazie = false, okret = null, cel = null, plan = null, podglad = null;      // podglad: id desantu, którego oddział pokazuje kula
    let roznica = 0, ramka = null, kluczRamki = '', ponowPo = 0, podpis = '';
    // Nawigacja (api/lot_nad.php): wpisane współrzędne (tekst), plan lotu, wskazywanie celu na planecie
    const nav = { x: '', y: '', plan: null, punkt: false, liczy: false, numer: 0, planeta: null };
    w.classList.add('widok-desant');
    const kula = h('div.desant-kula');
    const panel = h('div.gra-okno.gra-stale.desant-panel');
    const { GRA_UI } = globalThis;
    GRA_UI.style();
    const komunikat = h('div', { role: 'status' });
    const tresc = h('div.desant-tresc');
    const korzen = h('div.desant.gra-ui');
    const zam = h('button.gra-zam', { type: 'button', title: 'Zamknij (Esc)', 'aria-label': 'Zamknij konsolę', onclick: () => konsola(false) }, '×');
    const srodek = h('div.tresc', tresc);
    panel.append(h('header', h('b', 'Konsola'), zam), srodek, komunikat);
    const meldunek = h('div.gra-komunikat', { role: 'status' });
    korzen.append(kula, panel, meldunek);
    w.append(korzen);
    const koniecSkali = GRA_UI.skala(korzen);
    // Konsola: przy planecie stoi obok, przy oddziale wysuwa się na scenę (K albo guzik „Konsola” w widoku).
    let otwarta = false;
    function uklad() { korzen.classList.toggle('scena', !!podglad); panel.hidden = !!podglad && !otwarta; zam.hidden = !podglad; }
    function konsola(wl = panel.hidden) { otwarta = wl; if (!wl) panel.contains(document.activeElement) && document.activeElement.blur(); uklad(); if (podglad && !wl) ramka?.focus(); }
    const koniecKlawiszy = GRA_UI.klawisze({ k: () => { if (!podglad) return false; konsola(); return true; }, o: () => { if (!podglad) return false; zmienPodglad(null); return true; }, escape: () => { if (!podglad || !otwarta) return false; konsola(false); return true; } }, () => korzen.isConnected && korzen.offsetParent !== null);

    const teraz = () => terazS() + roznica;
    const pokaz = (tekst, rodzaj = 'blad') => { wyczysc(komunikat); wyczysc(meldunek); clearTimeout(pokaz.t); if (!tekst) return; komunikat.append(h(`div.komunikat.${rodzaj}`, tekst)); if (podglad && panel.hidden) { meldunek.append(h(`div.${rodzaj}`, tekst)); pokaz.t = setTimeout(() => wyczysc(meldunek), 7000); } };
    const doKuli = (dane) => ramka?.contentWindow?.postMessage({ zrodlo: 'desant', ...dane }, location.origin);
    const znaczniki = () => doKuli({ typ: 'znaczniki', okret: d.okret.nazwa, niebo: d.niebo, lista: d.desanty.filter((x) => x.planeta_id === d.planeta?.id).flatMap((x) => {
      const b = x.oddzial?.baza;                                  // baza oddziału: osobny znacznik (gotowa albo w budowie)
      return [{ x: x.x, y: x.y, nazwa: x.nazwa, stan: x.stan }, ...(b ? [{ x: b.x, y: b.y, nazwa: `Baza · ${x.nazwa}`, stan: b.gotowa ? 'baza' : 'baza_budowa' }] : [])];
    }) });
    const nawigacjaDoKuli = () => doKuli({ typ: 'nawigacja', punkt: nav.punkt && !podglad, plan: nav.plan?.nad || null, lokacje: d.nawigacja?.lokacje || [] });
    const zapomnijKurs = () => { nav.plan = null; nav.punkt = false; nav.liczy = false; nav.numer++; nawigacjaDoKuli(); };
    const zapomnijCel = () => { cel = plan = null; numerPlanu++; doKuli({ typ: 'bez_celu' }); };

    // Planeta oddziału na kuli: ta pod okrętem albo, przy łączności przez bazę z daleka, planeta oddziału (x.widok z serwera).
    const planetaOddzialu = (x) => (x.planeta_id === d.planeta?.id ? d.planeta : x.widok ? { id: x.planeta_id, nazwa: x.planeta, widok: x.widok } : null);
    const obserwowany = () => d.desanty.find((x) => x.id === podglad && (x.stan === 'w_locie' || (x.stan === 'na_powierzchni' && x.oddzial)) && planetaOddzialu(x)?.widok);
    const daneOddzialu = () => {
      const x = obserwowany(); if (!x) return;
      const o = x.oddzial;
      doKuli({ typ: 'oddzial', teraz: teraz(), okret: d.okret.nazwa, niebo: x.planeta_id === d.planeta?.id ? d.niebo : null, nazwa: x.nazwa, prom: { x: x.x, y: x.y }, lot: { ladowanie: x.ladowanie, etapy: x.etapy },
        oddzial: o ? { x: o.x, y: o.y, rozkaz: o.rozkaz, baza: o.baza || null, grupy: o.grupy || null, okopy: o.okopy || [], questy: o.questy || {}, kolejka: o.kolejka || [], skany: o.skany || [] } : null, przy_okrecie: x.przy_okrecie, lacznosc: !!x.lacznosc,
        odmowa: wRozkazie ? 'Rozkaz w drodze.' : o ? o.odmowa : 'Oddział opuszcza Sentinela.', wDrodze: wRozkazie, prowadzi: d.rozkazy || !!o?.porucznik?.ja });
    };

    // Ramka ładuje się tylko przy zmianie planety, jej wyglądu albo oglądanego oddziału.
    function ustawKule() {
      if (podglad && !obserwowany()) podglad = null;
      uklad();
      const p = podglad ? planetaOddzialu(obserwowany()) : d.planeta;
      const klucz = p?.widok ? `${podglad || ''}|${p.id}|${p.widok.ziarno}|${JSON.stringify(p.widok.parametry || null)}` : '';
      if (klucz && klucz === kluczRamki) { if (podglad) daneOddzialu(); else znaczniki(); return; }
      if (klucz !== kluczRamki || !klucz) zapomnijCel();
      kluczRamki = klucz;
      wyczysc(kula); ramka = null;
      if (!klucz) { kula.append(GRA_UI.plansza({ tytul: d.planeta?.nazwa || 'Desant', wstep: d.odmowa || 'Brak odczytu powierzchni.', srodek: true })); return; }
      ramka = h('iframe.desant-ramka', { title: `Planeta ${p.nazwa}`, src: new URL(`../../narzedzia/planety/prototyp/?konsola=1&planeta=${p.id}${podglad ? '&widok=oddzial' : ''}#z${p.widok.ziarno}`, import.meta.url).href });
      ramka.addEventListener('load', () => { if (podglad && !otwarta) ramka?.focus(); });
      kula.append(ramka);
    }

    function przyjmij(nowe) {
      d = nowe; roznica = d.teraz - terazS(); okret = d.okret.id;
      ustawKule();
      if (cel && (!d.rozkazy || d.odmowa || podglad)) zapomnijCel();
      const planetaId = d.nawigacja ? d.planeta.id : null;
      if (nav.planeta !== planetaId || !d.rozkazy) { if (nav.planeta !== planetaId) { nav.x = nav.y = ''; } nav.planeta = planetaId; zapomnijKurs(); }
      nawigacjaDoKuli();
      const nowyPodpis = podpisStanu();
      if (nowyPodpis !== podpis && !panel.contains(document.activeElement?.closest?.('select, input'))) rysuj();   // nie zwijaj otwartej listy i nie przerywaj wpisywania
      tik();
    }
    async function wczytaj() {
      const n = ++numer;
      try {
        const nowe = await api('desant_stan', undefined, okret ? { okret } : {});
        if (!zywy || n !== numer || wRozkazie) return;
        if (!nowe.okrety?.length) { wyczysc(tresc).append(h('p.slaby', 'Konsola nie ma połączenia z hangarem.')); return; }
        przyjmij({ ...nowe, lista: nowe.okrety });
      } catch (e) { if (zywy && n === numer) pokaz(e.message); }
    }
    async function rozkaz(akcja, dane, gotowe) {
      if (wRozkazie) return;
      wRozkazie = true; numer++; pokaz(''); rysuj();
      let nowe = null, powod = null;
      try { nowe = await api(akcja, dane); } catch (e) { powod = e.message; if (zywy) pokaz(powod); }
      wRozkazie = false;
      if (!zywy) return powod;
      if (nowe) { if (akcja === 'desant_start') zapomnijCel(); pokaz(gotowe(nowe), 'ok'); przyjmij({ ...nowe, lista: d.lista }); rysuj(); }
      else { rysuj(); wczytaj(); }                           // odmowa: stan mógł się zmienić
      return powod;
    }
    // Rozkaz z widoku oddziału. Odpowiedź wraca do ramki, żeby było w niej widać powód odmowy.
    async function rozkazOddzialu(q) {
      const x = obserwowany();
      if (!x || wRozkazie) { doKuli({ typ: 'odpowiedz', blad: 'Łączność zajęta. Powtórz rozkaz.' }); return; }
      const g = Number(q.grupa) || 0, kto = g ? `${x.nazwa}, grupa ${g + 1}` : x.nazwa, dane = { id: x.id, grupa: g };
      let powod;
      pokaz('');
      if (q.typ === 'podzial') {                                 // drużyny odchodzą z grupy jako nowa grupa
        dane.druzyny = (Array.isArray(q.druzyny) ? q.druzyny : []).map(Number);
        powod = await rozkaz('desant_podziel', dane, () => `${kto}: drużyny ${dane.druzyny.map((i) => i + 1).join(', ')} odchodzą jako osobna grupa.`);
      } else if (q.typ === 'quest') {                           // grupa dotarła do celu questa: serwer sprawdza meldunek
        for (const pole of ['quest', 'ziarno', 'w']) dane[pole] = q[pole];
        powod = await rozkaz('desant_quest', dane, () => `${kto}: odnaleziony wrak statku Jedi. Drużyny zdobywają doświadczenie.`);
      } else if (q.typ === 'polacz') {
        dane.do = Number(q.do);
        powod = await rozkaz('desant_polacz', dane, () => `${kto} dołącza do grupy ${dane.do + 1}.`);
      } else {
        dane.rodzaj = String(q.rodzaj || '');
        for (const pole of ['x', 'y', 'trasa', 'pas', 'drogi', 'r']) if (q[pole] !== undefined) dane[pole] = q[pole];   // drogi, r: analiza obszaru
        // Trasy jako napis: filtr hostingu odrzuca JSON z tysiącami elementów tablicy (HTTP 400 bez treści).
        const napis = (t) => t.map((p) => p.map((v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v ? 1 : 0)).join(',')).join(';');
        for (const pole of ['trasa', 'pas']) if (Array.isArray(dane[pole])) dane[pole] = napis(dane[pole]);
        if (Array.isArray(dane.drogi)) dane.drogi = dane.drogi.map(napis).join('|');
        if (q.kolejka) dane.kolejka = true;                       // Shift: po bieżącym rozkazie
        powod = await rozkaz('desant_rozkaz', dane, () => (dane.rodzaj === 'stoj' ? `${kto}: grupa staje.` : `${kto}: ${ROZKAZY[dane.rodzaj] || 'rozkaz'}. ${dane.kolejka ? 'Rozkaz w kolejce.' : 'Rozkaz przyjęty.'}`));
      }
      if (zywy) doKuli({ typ: 'odpowiedz', blad: powod || null });
    }
    async function policzPlan() {
      const n = ++numerPlanu; plan = null; rysuj();
      try {
        const p = await api('desant_plan', undefined, { okret, planeta_id: d.planeta.id, x: cel.x, y: cel.y });
        if (!zywy || n !== numerPlanu) return;
        plan = p.czasy; pokaz('');
      } catch (e) { if (!zywy || n !== numerPlanu) return; zapomnijCel(); pokaz(e.message); }
      rysuj();
    }

    // Liczba wpisana po polsku: spacje między tysiącami, przecinek i minus typograficzny. NaN: to nie liczba.
    const liczba = (t) => { const s = String(t).replace(/[\s ]/g, '').replace('−', '-').replace(',', '.'); return /^[+-]?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN; };
    async function policzKurs() {
      const x = liczba(nav.x), y = liczba(nav.y), n = ++nav.numer;
      nav.plan = null; nav.punkt = false;
      if (!Number.isFinite(x) || !Number.isFinite(y)) { nawigacjaDoKuli(); pokaz('Wpisz obie współrzędne w kilometrach, np. 1200 i −350.'); rysuj(); return; }
      nav.liczy = true; nawigacjaDoKuli(); pokaz(''); rysuj();
      let odp = null;
      try { odp = await api('lot_nad_plan', undefined, { okret, planeta_id: d.planeta.id, x, y }); }
      catch (e) { if (zywy && n === nav.numer) pokaz(e.message); }
      if (!zywy || n !== nav.numer) return;
      nav.liczy = false; nav.plan = odp; nawigacjaDoKuli(); rysuj();
    }
    const ustawWsp = (x, y) => { nav.x = km(x); nav.y = km(y); };
    function sekcjaNawigacji() {
      const n = d.nawigacja; if (!n) return null;
      const faza = n.lot && globalThis.LotNad.stan(n.lot, teraz()).faza, wDrodze = faza === 'obrot' || faza === 'lot';
      const pole = (os, opis) => h('label.desant-wsp', h('span', opis), h('input', { type: 'text', inputmode: 'text', autocomplete: 'off', value: nav[os], disabled: wRozkazie,
        // Zmiana współrzędnych unieważnia policzony kurs: znika razem z przyciskiem, który by go wykonał.
        oninput: (e) => { nav[os] = e.target.value; if (nav.plan || nav.liczy) { nav.plan = null; nav.liczy = false; nav.numer++; nawigacjaDoKuli(); tresc.querySelector('[data-plan]')?.remove(); } },
        onkeydown: (e) => { if (e.key === 'Enter') { e.target.blur(); policzKurs(); } } }));
      const miejsca = n.lokacje.length ? h('select', { 'aria-label': 'Znane miejsce', disabled: wRozkazie,
        onchange: (e) => { const m = n.lokacje[Number(e.target.value)]; e.target.blur(); if (m) { nav.x = String(m.x).replace('.', ','); nav.y = String(m.y).replace('.', ','); policzKurs(); } } },
      h('option', { value: '' }, 'znane miejsce…'), ...n.lokacje.map((m, i) => h('option', { value: String(i) }, m.nazwa))) : null;
      const p = nav.plan;
      return h('section.gra-sek', h('h2', 'Nawigacja'),
        h('div.gra-wiersz', h('span', 'Pozycja X / Y'), h('b', { 'data-poz': '' })),
        n.lot ? h('div', { 'data-lot': '' }, h('div.gra-wiersz', h('span', { 'data-faza': '' }), h('b', { 'data-lot-czas': '' })),
          h('div.gra-wiersz', h('span', 'Cel X / Y'), h('b', `${km(n.cel[0])} / ${km(n.cel[1])} km`))) : null,
        d.rozkazy && wDrodze ? h('div.desant-guziki', h('button.przycisk.drugi', { type: 'button', disabled: wRozkazie,
          onclick: () => { zapomnijKurs(); rozkaz('lot_nad_stop', { okret }, () => 'Okręt zatrzymuje się i zwraca dziób ku planecie.'); } }, 'Zatrzymaj okręt')) : null,
        ...(d.rozkazy ? [
          h('div.desant-wspolrzedne', pole('x', 'X, na wschód (km)'), pole('y', 'Y, na północ (km)')),
          miejsca ? h('div.desant-guziki', miejsca) : null,
          h('div.desant-guziki',
            h('button.przycisk.drugi', { type: 'button', disabled: wRozkazie || nav.liczy, onclick: policzKurs }, nav.liczy ? 'Komputer liczy…' : 'Oblicz kurs'),
            ramka && !podglad ? h('button.przycisk.drugi', { type: 'button', 'aria-pressed': String(nav.punkt), disabled: wRozkazie,
              onclick: () => { nav.punkt = !nav.punkt; if (nav.punkt) { nav.plan = null; nav.liczy = false; nav.numer++; zapomnijCel(); } nawigacjaDoKuli(); rysuj(); } }, nav.punkt ? 'Anuluj wskazywanie' : 'Wskaż na planecie') : null),
          nav.punkt ? h('div.slaby', 'Dotknij miejsca na planecie. Może to być także morze.') : null,
          p ? h('div', { 'data-plan': '' },
            p.kurs_lotu !== null ? wiersz('Kurs', `${String(p.kurs_lotu).padStart(3, '0')}°`) : null,
            p.obrot ? wiersz('Obrót na kurs', zegar(p.obrot)) : null,
            p.lot ? wiersz(`Lot po łuku, ${km(p.km)} km`, zegar(p.lot)) : null,
            p.powrot ? wiersz('Zwrot ku planecie', zegar(p.powrot)) : null,
            wiersz('Razem', zegar(p.razem)),
            h('div.desant-guziki',
              h('button.przycisk', { type: 'button', disabled: wRozkazie, onclick: async () => {
                if (nav.plan !== p) return;
                const powod = await rozkaz('lot_nad_start', { okret, planeta_id: d.planeta.id, x: p.x, y: p.y }, () => `Kurs ${p.kurs_lotu === null ? 'bez zmian' : `${String(p.kurs_lotu).padStart(3, '0')}°`}. Okręt rozpoczyna manewr.`);
                if (zywy && !powod) { zapomnijKurs(); rysuj(); }
              } }, 'Leć nad współrzędne'),
              h('button.przycisk.drugi', { type: 'button', disabled: wRozkazie, onclick: () => { zapomnijKurs(); rysuj(); } }, 'Anuluj'))) : null,
        ] : []).filter(Boolean));
    }

    const opisRoli = () => {
      const moj = !d.rozkazy && d.desanty.find((x) => x.oddzial?.porucznik?.ja);
      return moj ? `Dowodzenie: porucznik oddziału, ${moj.nazwa}` : ROLE[d.rola];
    };
    const wiersz = (nazwa, wartosc) => h('div.gra-wiersz', h('span', nazwa), h('b', wartosc));
    function sekcjaCelu() {
      if (d.odmowa) return d.planeta?.widok ? h('div.desant-odmowa', d.odmowa) : null;     // bez kuli powód jest już w jej miejscu
      if (!d.rozkazy) return null;
      if (!d.sentinele.w_hangarze) return h('div.desant-odmowa', 'Wszystkie Sentinele są poza hangarem.');
      if (podglad) return h('div.slaby', 'Wróć do widoku planety, aby wskazać lądowisko.');
      if (!cel) return h('div.slaby', 'Wskaż lądowisko na planecie.');
      return h('div',
        ...(plan ? [...Object.entries(ETAPY).filter(([k]) => plan[k]).map(([k, n]) => wiersz(n, zegar(plan[k]))), wiersz('Razem', zegar(plan.razem))] : [h('div.slaby', 'Komputer liczy podejście…')]),
        h('div.desant-guziki', h('button.przycisk', { type: 'button', disabled: !plan || wRozkazie,
          onclick: () => rozkaz('desant_start', { okret, planeta_id: d.planeta.id, x: cel.x, y: cel.y }, (r) => `Sentinel ${r.numer} opuszcza hangar.`) }, 'Wyślij Sentinela'),
        h('button.przycisk.drugi', { type: 'button', disabled: wRozkazie, onclick: () => { zapomnijCel(); rysuj(); } }, 'Zmień cel')));
    }
    function sekcjaLadowiska() {
      const tresc = sekcjaCelu();
      return tresc && h('section.gra-sek', h('h2', 'Lądowisko'), tresc);
    }
    function oddzial(x) {
      const o = x.oddzial; if (!o || x.stan !== 'na_powierzchni') return null;
      const wybor = d.zaloga ? h('select', { 'aria-label': `Porucznik: ${x.nazwa}`, disabled: wRozkazie }, h('option', { value: '' }, 'dowodzi kapitan'),
        ...(o.porucznik && !d.zaloga.some((k) => k.login === o.porucznik.login) ? [h('option', { value: o.porucznik.login }, `${o.porucznik.postac} (poza pokładem)`)] : []),
        ...d.zaloga.map((k) => h('option', { value: k.login }, k.postac))) : null;
      if (wybor) wybor.value = o.porucznik?.login || '';
      return h('div',
        wybor ? h('div.desant-guziki', wybor, h('button.przycisk.drugi', { type: 'button', disabled: wRozkazie, onclick: () => {
          if (wybor.value !== (o.porucznik?.login || '')) rozkaz('desant_porucznik', { id: x.id, login: wybor.value }, () => (wybor.value ? `${x.nazwa}: oddział przejmuje porucznik.` : `${x.nazwa}: oddziałem dowodzi kapitan.`));
        } }, 'Przydziel'))
          : h('div.gra-wiersz', h('span', 'Porucznik'), h('b', o.porucznik ? (o.porucznik.ja ? 'Ty' : o.porucznik.postac) : 'nie wyznaczono')),
        druzynyXp(x));
    }
    // Doświadczenie drużyn Sentinela (XP za rozkazy i questy, poziom przyspiesza grupę). MG może dać premię.
    function druzynyXp(x) {
      const lista = x.oddzial?.druzyny_xp; if (!lista?.length) return null;
      const opis = lista.map((q) => `dr. ${q.dr + 1} · poz. ${q.poziom} · ${q.xp}${q.nastepny ? `/${q.nastepny}` : ''} XP`).join('\n');
      if (d.rola !== 'mg') return h('div.desant-grupy.slaby', opis);
      const dr = h('select', { 'aria-label': 'Drużyny' }, h('option', { value: 'all' }, 'wszystkie drużyny'), ...lista.map((q) => h('option', { value: q.dr }, `drużyna ${q.dr + 1}`)));
      const xp = h('input', { type: 'number', min: -500, max: 1000, step: 5, value: 50, 'aria-label': 'XP', style: 'width:5em' });
      const powod = h('input', { type: 'text', maxlength: 160, placeholder: 'Powód premii', 'aria-label': 'Powód premii' });
      return h('div', h('div.desant-grupy.slaby', opis),
        h('div.desant-guziki', dr, xp, powod, h('button.przycisk.drugi', { type: 'button', disabled: wRozkazie, onclick: () => {
          const druzyny = dr.value === 'all' ? lista.map((q) => q.dr) : [Number(dr.value)];
          rozkaz('desant_xp_premia', { id: x.id, druzyny, xp: Number(xp.value), powod: powod.value }, () => `${x.nazwa}: premia ${xp.value} XP przyznana.`);
        } }, 'Premia XP')));
    }
    function zmienPodglad(id) { if (id) zapomnijCel(); podglad = id; otwarta = false; pokaz(''); ustawKule(); rysuj(); }
    // W locie „Podążaj za”, po lądowaniu „Obserwuj oddział”. To ten sam widok, więc lądowanie ogląda się bez przerwy.
    function przyciskPodgladu(x) {
      if (x.stan === 'powrot' || !planetaOddzialu(x)?.widok || !x.lacznosc) return null;
      return h('div.desant-guziki', podglad === x.id ? h('button.przycisk.drugi', { type: 'button', onclick: () => zmienPodglad(null) }, 'Widok planety')
        : h('button.przycisk.glowny', { type: 'button', onclick: () => zmienPodglad(x.id) }, x.stan === 'w_locie' ? 'Podążaj za' : 'Obserwuj oddział'));
    }
    function sentinel(x) {
      const wraca = d.rozkazy && x.stan === 'na_powierzchni' && x.przy_okrecie, wolno = wraca && x.gotowy !== false;
      return h('div.gra-karta.desant-prom', { 'data-prom': x.id },
        h('div.gra-wiersz', h('span', `${x.nazwa} · ${x.planeta}`), h('b', { 'data-czas': '' })),
        h('div.desant-etap', { 'data-etap': '' }),
        h('div.gra-miara', h('i', { 'data-pasek': '' })),
        h('div.desant-grupy.slaby', { 'data-grupy': '' }),
        x.stan !== 'w_locie' && !x.przy_okrecie ? (x.lacznosc ? h('div.slaby', 'Okręt nie jest przy tej planecie. Łączność przez nadajnik bazy.')
          : h('div.desant-odmowa', 'Okręt nie jest przy tej planecie.')) : null,
        oddzial(x),
        przyciskPodgladu(x),
        wraca && !wolno ? h('div.slaby', 'Powrót na okręt, gdy oddział wróci pod prom.') : null,
        wolno ? h('button.przycisk.drugi', { type: 'button', disabled: wRozkazie, onclick: () => rozkaz('desant_powrot', { id: x.id }, () => `${x.nazwa} wraca na okręt.`) }, 'Powrót na okręt') : null);
    }
    function sekcjaZastepcy() {
      if (!d.zaloga || d.zastepca === undefined) return null;
      const obecny = d.zastepca && !d.zaloga.some((k) => k.login === d.zastepca) ? [{ login: d.zastepca, postac: `${d.zastepca} (poza pokładem)` }] : [];
      const wybor = h('select', { 'aria-label': 'Pierwszy oficer', disabled: wRozkazie }, h('option', { value: '' }, 'nie wyznaczono'),
        ...[...obecny, ...d.zaloga].map((k) => h('option', { value: k.login }, k.postac)));
      wybor.value = d.zastepca || '';
      return h('section.gra-sek', h('h2', 'Pierwszy oficer'), h('div.desant-guziki', wybor, h('button.przycisk.drugi', { type: 'button', disabled: wRozkazie, onclick: () => {
        if (wybor.value === (d.zastepca || '')) return;
        rozkaz('desant_zastepca', { okret, login: wybor.value }, (r) => (r.zastepca ? 'Pierwszy oficer wyznaczony.' : 'Pierwszy oficer odwołany.'));
      } }, 'Wyznacz')));
    }
    const podpisStanu = () => JSON.stringify({ ...d, teraz: 0, niebo: 0, cel, plan, wRozkazie, kurs: [nav.plan, nav.punkt, nav.liczy], faza: d.nawigacja?.lot && globalThis.LotNad.stan(d.nawigacja.lot, teraz()).faza });
    function rysuj() {
      if (!d || !zywy) return;
      podpis = podpisStanu();
      const okrety = d.lista.length > 1 ? h('select', { 'aria-label': 'Okręt', disabled: wRozkazie, onchange: (e) => { okret = Number(e.target.value); pokaz(''); e.target.blur(); wczytaj(); } },
        ...d.lista.map((o) => h('option', { value: o.id }, o.nazwa))) : h('h2', d.okret.nazwa);
      if (d.lista.length > 1) okrety.value = String(d.okret.id);
      wyczysc(tresc).append(...[
        h('section.gra-sek', okrety, d.planeta ? wiersz('Orbita', d.planeta.nazwa) : null, h('div.slaby', opisRoli()),
          h('div.desant-hangar', { role: 'img', 'aria-label': `Sentinele w hangarze: ${d.sentinele.w_hangarze} z ${d.sentinele.razem}` },
            ...Array.from({ length: d.sentinele.razem }, (_, i) => h('i' + (d.desanty.some((x) => x.numer === i + 1) ? '' : '.gotowy'), String(i + 1)))),
          wiersz('Sentinele w hangarze', `${d.sentinele.w_hangarze} z ${d.sentinele.razem}`)),
        h('section.gra-sek', h('h2', 'Sentinele w akcji'), ...(d.desanty.length ? d.desanty.map(sentinel) : [h('div.slaby', 'Brak.')])),
        sekcjaLadowiska(),
        sekcjaNawigacji(),
        sekcjaZastepcy(),
      ].filter(Boolean));
      tik();
    }

    // Etap grupy oddziału (stan z serwera: oddział sam albo jedna z jego grup) i od–do paska.
    function etapGrupy(g, b, t) {
      const r = g.rozkaz, n = r && (ROZKAZY[r.rodzaj] || 'Rozkaz');
      if (r && g.stan === 'rozkaz') {
        const w = { etap: `${n}: ${t < r.narada_do ? 'narada' : t < r.marsz_do ? 'w marszu' : r.rodzaj === 'okop' ? 'kopią' : r.rodzaj === 'analiza' ? 'drużyny w terenie' : 'w toku'}`, od: r.od, doT: r.do };
        if (r.rodzaj === 'baza' && b?.w_toku && t >= r.marsz_do) { w.od = b.od; w.doT = b.do; }   // pasek całej budowy, z pracą sprzed przerwy
        return w;
      }
      const etap = g.stan === 'trzyma' ? (r?.rodzaj === 'okop' ? 'Okopani, trzymają pozycje' : r?.rodzaj === 'analiza' ? `Analiza obszaru zakończona, pilnują ${b?.gotowa ? 'nadajnika' : 'promu'}` : `${n}: pozycje zajęte`) : b?.gotowa ? 'Baza z nadajnikiem, patrol w terenie'
        : b && !b.w_toku ? `Obóz, patrol w terenie · budowa bazy przerwana (${Math.floor(b.postep * 100)}%)` : 'Obóz, patrol w terenie';
      return { etap, od: 0, doT: 0 };
    }
    // Co sekundę: etap, pasek i odliczanie. Gdy lot się kończy, konsola pyta serwer o nowy stan.
    function tik() {
      if (!d) return;
      const t = teraz(); let koniec = false;
      for (const x of d.desanty) {
        const el = tresc.querySelector(`[data-prom="${x.id}"]`); if (!el) continue;
        let etap = 'Na powierzchni', od = 0, doT = 0;
        if (x.stan === 'w_locie') {
          const e = x.etapy.find((q) => t < q.do);
          etap = e ? ETAPY[e.etap] : 'Lądowanie'; od = x.start; doT = x.ladowanie;
        } else if (x.powrot) { etap = 'Powrót na okręt'; od = x.powrot.od; doT = x.powrot.do; }
        else if (x.oddzial) ({ etap, od, doT } = etapGrupy(x.oddzial, x.oddzial.baza, t));
        const grupy = x.stan === 'na_powierzchni' && x.oddzial?.grupy?.length > 1 ? x.oddzial.grupy : null;
        if (grupy) etap = `Grupa 1 · ${etap}`;
        el.querySelector('[data-grupy]').textContent = grupy ? grupy.slice(1).map((g) => `Grupa ${g.nr + 1} (dr. ${g.druzyny.map((i) => i + 1).join(', ')}, ${g.ludzie} os.) · ${etapGrupy(g, x.oddzial.baza, t).etap}`).join('\n') : '';
        el.querySelector('[data-etap]').textContent = etap;
        el.querySelector('[data-czas]').textContent = doT ? zegar(doT - t) : '';
        el.querySelector('[data-pasek]').style.width = doT ? `${Math.min(100, Math.max(0, (t - od) / Math.max(1, doT - od) * 100))}%` : '100%';
        if (doT && t >= doT) koniec = true;
      }
      const n = d.nawigacja, poz = tresc.querySelector('[data-poz]');
      if (n && poz) {
        const s = n.lot ? globalThis.LotNad.stan(n.lot, t) : null, naKm = (st) => km((st / 360) * Math.PI * n.srednica_km);
        poz.textContent = `${naKm(s ? s.dl : d.niebo.okret.lon)} / ${naKm(s ? s.szer : d.niebo.okret.lat || 0)} km`;
        const faza = tresc.querySelector('[data-faza]');
        if (s && faza) {
          const { od, obrot, lot } = n.lot, do1 = { obrot: od + obrot, lot: od + obrot + lot }[s.faza];
          if (faza.textContent && faza.textContent !== FAZY_LOTU[s.faza]) koniec = true;          // nowy etap: serwer zna już nowe uprawnienia
          faza.textContent = FAZY_LOTU[s.faza];
          tresc.querySelector('[data-lot-czas]').textContent = do1 ? zegar(do1 - t) : s.doKonca > 0 ? zegar(s.doKonca) : '';
        }
      }
      if (koniec && performance.now() > ponowPo) { ponowPo = performance.now() + 3000; wczytaj(); }
    }

    function odKuli(e) {
      if (!ramka || e.source !== ramka.contentWindow || e.origin !== location.origin || e.data?.zrodlo !== 'planeta' || !d) return;
      if (e.data.typ === 'gotowa') nawigacjaDoKuli();
      if (e.data.typ === 'konsola' && podglad) konsola();
      if (e.data.typ === 'planeta' && podglad) zmienPodglad(null);
      if (e.data.typ === 'punkt' && nav.punkt && d.rozkazy && !wRozkazie && Number.isFinite(e.data.x) && Number.isFinite(e.data.y)) { ustawWsp(e.data.x, e.data.y); policzKurs(); }
      if (e.data.typ === 'gotowa') { if (podglad) daneOddzialu(); else { znaczniki(); if (!cel) doKuli({ typ: 'bez_celu' }); } }
      if (['rozkaz', 'podzial', 'polacz', 'quest'].includes(e.data.typ) && podglad) rozkazOddzialu(e.data);
      if (e.data.typ === 'skan' && d.odmowa) wczytaj();             // pierwszy skan odblokowuje desant
      if (e.data.typ === 'cel' && !podglad && Number.isFinite(e.data.x) && Number.isFinite(e.data.y)) {
        if (!d.rozkazy || d.odmowa || !d.sentinele.w_hangarze || wRozkazie) { doKuli({ typ: 'bez_celu' }); return; }
        cel = { x: e.data.x, y: e.data.y }; pokaz(''); policzPlan();
      }
    }
    addEventListener('message', odKuli);
    const sekunda = setInterval(tik, 1000);
    const odswiezanie = setInterval(() => { if (document.visibilityState === 'visible' && !wRozkazie) wczytaj(); }, odstep(ODSWIEZ_MS));
    wczytaj();

    return () => {
      zywy = false; numer++; numerPlanu++;
      clearInterval(sekunda); clearInterval(odswiezanie); clearTimeout(pokaz.t); koniecSkali(); koniecKlawiszy();
      removeEventListener('message', odKuli);
      ramka?.remove(); ramka = null;
    };
  },
};
