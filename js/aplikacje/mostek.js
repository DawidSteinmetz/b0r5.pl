// Mostek HOLOLINK: pełny widok dla dowódcy okrętu i pojedynczy pulpit dla przypisanej załogi.
import { h, wyczysc } from '../rdzen/narzedzia.js';
import { api, odstep } from '../rdzen/api.js';
import { nastawaPokladuISD } from '../rdzen/dzwiek_pokladu.js';
import { konsola, KONSOLE, nowyStanKonsol, pulpityKlasy, oprawaPulpitu } from './konsole.js';
import { scenaISD, OBCHOD_ISD, OBCHOD_PELNY, MYSLIWCE_ISD, pulpitISD } from './mostek_isd.js';
import { plynnyStan, stanRuchomy } from './mostek_ruch.js';
// Ikonka doku „Nadaj uprawnienia” (klucz) — przydział załogi do pulpitów.
// Nazwa stanowiska do wyświetlenia: pulpit ISD z nazwą (L1 · Reaktor główny), inne bez zmian.
const nazwaStanowiska = (p) => (OBCHOD_ISD.includes(p) ? `${p} · ${pulpitISD(p)?.nazwa || p}` : p);
const IKONA_UPRAWNIENIA = '<circle cx="17" cy="24" r="8"/><path d="M25 24h17M35 24v7M41 24v5"/>';

// Odczyt stanu z serwera co ODCZYT_MS (karta ukryta — wcale); między odczytami pulpity dorysowują ruch okrętu
// (mostek_ruch.js) co KLATKA_MS, stare konsole 13×7 co KLATKA_STARE_MS.
const ODCZYT_MS = 6000, KLATKA_MS = 50, KLATKA_STARE_MS = 250;
// Stan pulpitów (wybrany cel, oznaczony punkt, skale, pulpit, przesunięcie widoku…) zostaje po wyjściu z mostka.
const KLUCZ_PAMIECI = (id) => `hololink-mostek-${id}`;
const POMIN_W_PAMIECI = new Set(['slady', 'hzPamiec', 'zmarszczki', 'echo', 'isd']);

const IKONA = '<path d="M7 34h34M12 34V19l12-9 12 9v15M18 34V23h12v11M4 40h40"/><circle cx="24" cy="18" r="2"/>';

export default {
  id: 'mostek',
  nazwa: 'Mostek',
  ikona: IKONA,
  dostep: (stan) => !!stan.mostki?.length,

  uruchom(w, ctx) {
    const tresc = h('div');
    const panel = (tytul, ...dzieci) => h('div.panel', h('h2', tytul), ...dzieci);
    const blad = (e) => h('div.komunikat.blad', e.message || String(e));
    const lista = h('div');
    const trescMostka = h('div');
    const komunikat = h('div');
    let mostki = [];
    let aktywny = null;
    let stanOkretu = null;
    let sygnaturaStanu = '';
    let pulpitAktywny = null;
    let gracze = null;
    let timer = null;
    let wToku = false;
    let zamkniete = false;
    let kiosk = !!ctx.parametr?.stanowisko;
    const stanKonsol = nowyStanKonsol();
    let odczytT = 0;           // performance.now() chwili, z której jest ostatni odczyt stanu
    let pytanieT = 0;          // performance.now() wysłania pytania o ten odczyt
    let klatka = null, licznikKlatek = 0;
    let strukturaMostka = '';
    let ramkaKiosku = null;
    // Strzałki pełnego ekranu (stare pulpity): poprzedni / następny dozwolony pulpit (po kolei, w kółko).
    const zmienStary = (d) => {
      const st = stanOkretu?.stanowiska || {};
      const dozwolone = st.pelny ? pulpity(stanOkretu) : (st.moje || []);
      const i = dozwolone.indexOf(pulpitAktywny);
      pulpitAktywny = dozwolone[(i + d + dozwolone.length) % dozwolone.length];
      rysujMostek();
    };  // co jest na ekranie poza samym pulpitem (zmiana — pełne przerysowanie)
    let zapisPamieci = null;
    // Nowy mostek ISD (20 pulpitów na tle ściany, mostek_isd.js) — na razie dla dowódcy; „Stare pulpity” wraca do konsol 13×7.
    let widokISD = true;
    let widokZalogi = false;   // dowódca: przydział załogi osobno od używania pulpitów
    let pulpitIsd = OBCHOD_ISD[0];
    // Pulpit w oprawie: stała wielkość, komunikaty nad pulpitem, pełny ekran z doku (jak w symulacji).
    const oprawa = oprawaPulpitu(ctx);

    const stacjaParam = typeof ctx.parametr?.stanowisko === 'string' ? ctx.parametr.stanowisko : null;
    if (kiosk) document.documentElement.classList.add('tryb-stanowiska');
    w.classList.toggle('widok-mostka-stanowisko', kiosk);
    if (kiosk) { tresc.classList.add('panel-stanowiska'); lista.hidden = true; }

    function zapiszPamiec() {
      clearTimeout(zapisPamieci);
      zapisPamieci = null;
      if (!aktywny) return;
      try {
        const st = {};
        for (const [k, v] of Object.entries(stanKonsol)) if (!POMIN_W_PAMIECI.has(k) && !(v instanceof Map) && typeof v !== 'function') st[k] = v;
        const isd = stanKonsol.isd;
        localStorage.setItem(KLUCZ_PAMIECI(aktywny.obiekt_id), JSON.stringify({ st, pulpitIsd, widokISD, pulpitAktywny,
          isd: isd ? { pan: isd.pan, lok: [...isd.lok] } : null }));
      } catch { /* pełna pamięć przeglądarki — trudno */ }
    }
    const zapamietaj = () => { if (!zapisPamieci) zapisPamieci = setTimeout(zapiszPamiec, 800); };
    function wczytajPamiec(obiektId) {
      let p = null;
      try { p = JSON.parse(localStorage.getItem(KLUCZ_PAMIECI(obiektId)) || 'null'); } catch { p = null; }
      if (!p) return;
      for (const [k, v] of Object.entries(p.st || {})) if (k in stanKonsol || v != null) stanKonsol[k] = v;
      if (OBCHOD_ISD.includes(p.pulpitIsd) || MYSLIWCE_ISD.includes(p.pulpitIsd)) pulpitIsd = p.pulpitIsd;
      if (typeof p.widokISD === 'boolean') widokISD = p.widokISD;
      if (p.pulpitAktywny && !pulpitAktywny) pulpitAktywny = p.pulpitAktywny;
      if (p.isd) stanKonsol.isd = { lok: new Map(p.isd.lok || []), pan: p.isd.pan || {}, chwyt: false, scena: stanKonsol.isd?.scena || null };
    }
    window.addEventListener('pagehide', zapiszPamiec);

    // Pętla klatek: dorysowuje ruch między odczytami, tylko gdy coś się zmienia i karta jest widoczna.
    function startKlatek() {
      if (klatka) return;
      // Następna klatka po przerwie co najmniej 4× dłuższej niż samo rysowanie: na słabszym tablecie mniej klatek, ale bez
      // zatykania dotyku i obrazu w oknie.
      const krok = () => {
        if (zamkniete) return;
        const t0 = performance.now();
        try { klatkaRysuj(); } finally { klatka = setTimeout(krok, Math.max(KLATKA_MS, Math.min(400, (performance.now() - t0) * 4))); }
      };
      const klatkaRysuj = () => {
        if (!aktywny || !stanOkretu || document.hidden || !stanRuchomy(stanOkretu)) return;
        // pulpity nowego mostka (dowódca i gracz na stanowisku) płynnie; stare konsole rzadziej
        const isd = stanOkretu.stanowiska?.pelny ? !kiosk && widokISD && !widokZalogi : OBCHOD_ISD.includes(pulpitAktywny) || MYSLIWCE_ISD.includes(pulpitAktywny);
        if (!isd && ++licznikKlatek % Math.round(KLATKA_STARE_MS / KLATKA_MS)) return;
        rysujMostek(true);
      };
      klatka = setTimeout(krok, KLATKA_MS);
    }
    const widocznosc = () => { if (!document.hidden && aktywny && !zamkniete) odswiez(); };
    document.addEventListener('visibilitychange', widocznosc);

    function wlaczKiosk() {
      if (kiosk) return;
      kiosk = true;
      document.documentElement.classList.add('tryb-stanowiska');
      w.classList.add('widok-mostka-stanowisko');
      tresc.classList.add('panel-stanowiska');
    }

    function ustawWstecz() {
      // Systemowy Wstecz zawsze zamyka aplikację i wraca na pulpit. Do listy mostków
      // służy osobny przycisk „← Mostki” w nagłówku panelu.
      ctx.ustawWstecz?.(() => false);
    }

    function pokazListe() {
      if (kiosk) return;
      zapiszPamiec();
      oprawa.ukryj();
      strukturaMostka = '';
      clearTimeout(timer);
      aktywny = null;
      trescMostka.hidden = true;
      lista.hidden = false;
      wyczysc(tresc).append(lista);
      ustawWstecz();
    }

    async function otworzMostek(obiektId, stanowisko = null) {
      clearTimeout(timer);
      const dostep = mostki.find((x) => Number(x.obiekt_id) === Number(obiektId));
      if (!dostep) { wyczysc(komunikat).append(blad(new Error('Nie masz dostępu do tego mostka.'))); return; }
      aktywny = dostep;
      if (!dostep.pelny) wlaczKiosk();
      pulpitAktywny = stanowisko || stacjaParam || (!dostep.pelny ? dostep.pulpity[0] : null);
      wczytajPamiec(dostep.obiekt_id);
      // Dowódca: wejście na mostek = pulpit nr 1 (L1 Reaktor główny) na pełnym ekranie; po pomniejszeniu w doku
      // jest ikonka „Nadaj uprawnienia” (przydział załogi do pulpitów).
      if (dostep.pelny) { pulpitIsd = OBCHOD_ISD[0]; widokZalogi = false; oprawa.pelny(true); }
      stanOkretu = null;
      strukturaMostka = '';
      sygnaturaStanu = '';
      gracze = null;
      wyczysc(komunikat);
      lista.hidden = true;
      trescMostka.hidden = false;
      wyczysc(tresc).append(trescMostka);
      ustawWstecz();
      await odswiez();
    }

    function rysujListe() {
      const wiersze = mostki.map((o) => h('tr',
        h('td', h('b', o.nazwa), h('div.slaby.maly-tekst', o.profil)),
        h('td', o.pelny ? 'dowódca · wszystkie stanowiska' : `przydział: ${o.pulpity.map(nazwaStanowiska).join(', ')}`),
        h('td', { style: 'text-align:right' }, h('button.przycisk.drugi.maly', {
          onclick: () => otworzMostek(o.obiekt_id, o.pelny ? null : o.pulpity[0]),
        }, o.pelny ? 'Otwórz mostek' : 'Otwórz stanowisko'))));
      wyczysc(lista).append(panel('MOSTEK · HOLOLINK',
        h('p.maly-tekst', 'Pulpity okrętów, do których masz dostęp. Załoga widzi tylko przydzielone jej stanowisko.'),
        wiersze.length ? h('table.tabela', wiersze) : h('div.slaby.maly-tekst', 'Nie masz przydzielonego stanowiska.'), komunikat));
    }

    // Klucz układów klasy okrętu (np. ISD_I) z profilu okrętu.
    function klasaOkretu(stan) {
      const profile = [stan.stanowiska?.okret?.profil, aktywny?.profil, stan.jednostki?.[0]?.profil]
        .map((x) => String(x || '').trim()).filter(Boolean);
      for (const profil of profile) {
        for (const klucz of [profil, profil.replace(/[\s-]+/g, '_').toUpperCase()]) if (pulpityKlasy(klucz).length) return klucz;
      }
      return null;
    }

    function pulpity(stan) {
      if (!stan.stanowiska?.pelny) return stan.stanowiska?.moje || [];
      const profile = [stan.stanowiska?.okret?.profil, aktywny?.profil, stan.jednostki?.[0]?.profil]
        .map((x) => String(x || '').trim()).filter(Boolean);
      let uklady = [];
      for (const profil of profile) {
        for (const klucz of [profil, profil.replace(/[\s-]+/g, '_').toUpperCase()]) {
          uklady = pulpityKlasy(klucz);
          if (uklady.length) break;
        }
        if (uklady.length) break;
      }
      return uklady.filter((p) => KONSOLE.includes(p) || !['Klucz', 'Eskadra'].includes(p));
    }

    // Załoga na pokładzie (kapitan widzi tylko obecnych na okręcie, MG — wszystkich); wybór w listach przetrwa
    // przerysowanie mostka (stan okrętu odświeża się co kilka sekund).
    let wczytujeZaloge = false;
    const wybory = {};
    async function wczytajZaloge() {
      if (wczytujeZaloge) return;
      wczytujeZaloge = true;
      try {
        gracze = (await api('mostek_gracze', undefined, { okret: aktywny.obiekt_id })).gracze;
        rysujMostek();
      } catch (e) { wyczysc(komunikat).append(blad(e)); }
      wczytujeZaloge = false;
    }

    async function ustawPrzydzial(nazwa, login, cicho = false) {
      try {
        const r = await api('mostek_stanowisko', { okret: aktywny.obiekt_id, pulpit: nazwa, login });
        if (!cicho) {
          const tekst = login ? `${r.postac || login}: przydzielono do pulpitu ${nazwa}${r.teleport ? ' (teleport na mostek)' : ''}.` : `Odebrano dostęp do pulpitu ${nazwa}.`;
          wyczysc(komunikat).append(h('div.komunikat.ok', tekst));
        }
        delete wybory[nazwa];
        if (!cicho) await odswiez();
      } catch (e) { wyczysc(komunikat).append(blad(e)); }
    }

    // Bunt: odebranie graczowi wszystkich stanowisk na tym okręcie naraz (także w trwających symulacjach) —
    // jego ekran stanowiska zamyka się przy najbliższym odświeżeniu i wraca na pulpit HOLOLINK.
    async function odbierzWszystko(osoba) {
      if (!confirm(`Odebrać ${osoba.postac} dostęp do wszystkich stanowisk (${osoba.pulpity.map(nazwaStanowiska).join(', ')})?`)) return;
      for (const p of osoba.pulpity) await ustawPrzydzial(p, '', true);
      wyczysc(komunikat).append(h('div.komunikat.ok', `${osoba.postac}: odebrano dostęp do wszystkich stanowisk.`));
      await odswiez();
    }

    // Stanowiska do przydziału: pulpity okrętu, każda eskadra (3 klucze) i każdy klucz myśliwców — pilot dostaje
    // jeden klucz albo jedną eskadrę na telefonie.
    function stanowiskaDoPrzydzialu(stan) {
      const klucze = (stan.klucze || []).filter((k) => !k.ai).map((k) => k.nr).sort((a, b) => a - b);
      const eskadry = [...new Set(klucze.map((n) => Math.ceil(n / 3)))];
      // okręt ISD: przydział do pulpitów nowego mostka (L1…PP6); każdy obsługuje mechanikę swojej konsoli
      const isd = klasaOkretu(stan) === 'ISD_I';
      // ISD: zawsze 6 eskadr i 18 kluczy (pulpity pilotów), także poza symulacją, gdy okręt nie podaje kluczy
      return { pulpity: isd ? [...OBCHOD_ISD] : pulpity(stan).filter((p) => p !== 'Klucz' && p !== 'Eskadra'),
        mysliwce: isd ? [...MYSLIWCE_ISD] : [...eskadry.map((n) => `Eskadra ${n}`), ...klucze.map((n) => `Klucz ${n}`)] };
    }

    function rysujAdmin(st) {
      if (!(st.stanowiska?.pelny && (st.stanowiska?.mg || st.stanowiska?.kapitan))) return null;
      if (!gracze) wczytajZaloge();
      const przypisane = Object.fromEntries((st.stanowiska.przypisane || []).map((x) => [x.pulpit, x]));
      const wiersz = (nazwa) => {
        const teraz = przypisane[nazwa];
        const wybor = gracze ? h('select', { style: 'min-height:32px;max-width:220px', onchange: (e) => { wybory[nazwa] = e.target.value; } },
          h('option', { value: '' }, '— wybierz z załogi —'),
          gracze.map((g) => h('option', { value: g.login, selected: (wybory[nazwa] ?? teraz?.login) === g.login }, `${g.postac}${g.na_pokladzie ? '' : ' (poza okrętem — teleport)'}`))) : null;
        return h('tr', h('td', nazwaStanowiska(nazwa)), h('td', teraz?.postac || h('span.slaby', 'wolne')),
          h('td', { style: 'text-align:right' }, h('div', { style: 'display:flex;justify-content:flex-end;gap:5px;flex-wrap:wrap' },
            wybor,
            wybor ? h('button.przycisk.drugi.maly', { onclick: () => (wybor.value ? ustawPrzydzial(nazwa, wybor.value) : null) }, 'Przydziel') : null,
            teraz ? h('button.przycisk.drugi.maly', { onclick: () => ustawPrzydzial(nazwa, '') }, 'Odbierz dostęp') : null)));
      };
      const { pulpity: pp, mysliwce } = stanowiskaDoPrzydzialu(st);
      // załoga ze stanowiskami: kto obsadza co — z przyciskiem odebrania wszystkiego
      const osoby = {};
      for (const x of st.stanowiska.przypisane || []) (osoby[x.login.toLowerCase()] ||= { login: x.login, postac: x.postac, pulpity: [] }).pulpity.push(x.pulpit);
      const obsada = Object.values(osoby);
      return panel(`ZAŁOGA · ${aktywny.nazwa}`,
        h('p.slaby.maly-tekst', 'Przydział jest stały: obowiązuje na co dzień i w każdej symulacji tego okrętu. Każdy widzi tylko swój pulpit '
          + '(jedno stanowisko na osobę). „Odbierz dostęp” działa od razu — ekran jego stanowiska zamyka się w kilka sekund. '
          + (st.stanowiska.mg ? 'MG może przydzielić każdego gracza (postać zostaje przeniesiona na mostek).' : 'Kapitan przydziela osoby obecne na pokładzie.')),
        !gracze ? h('div.slaby.maly-tekst', 'Wczytywanie załogi…') : !gracze.length ? h('div.komunikat', 'Na pokładzie nie ma nikogo, kogo można przydzielić.') : null,
        obsada.length ? h('div', { style: 'margin:8px 0' }, h('div.slaby.maly-tekst', 'Obsada stanowisk:'),
          h('table.tabela', obsada.map((o) => h('tr', h('td', h('b', o.postac)), h('td', o.pulpity.map(nazwaStanowiska).join(', ')),
            h('td', { style: 'text-align:right' }, h('button.przycisk.drugi.maly', { onclick: () => odbierzWszystko(o) }, 'Odbierz wszystkie stanowiska')))))) : null,
        h('div.slaby.maly-tekst', { style: 'margin-top:8px' }, 'Pulpity okrętu:'),
        h('table.tabela', pp.map(wiersz)),
        mysliwce.length ? h('div.slaby.maly-tekst', { style: 'margin-top:8px' }, 'Piloci (telefon):') : null,
        mysliwce.length ? h('table.tabela', mysliwce.map(wiersz)) : null);
    }

    // klatka: tylko dorysowanie ruchu (bez zapisu pamięci); stan przewidziany na teraz z ostatniego odczytu.
    function rysujMostek(klatka = false) {
      if (!stanOkretu || !aktywny) return;
      if (!klatka) zapamietaj();
      const s = plynnyStan(stanOkretu, (performance.now() - odczytT) / 1000, (performance.now() - pytanieT) / 1000);
      const st = stanOkretu.stanowiska || {};
      const dozwolone = st.pelny ? pulpity(stanOkretu) : (st.moje || []);
      if (!pulpitAktywny || !dozwolone.includes(pulpitAktywny)) pulpitAktywny = dozwolone[0] || null;
      const isd = st.pelny && !kiosk && klasaOkretu(stanOkretu) === 'ISD_I';
      const nowyIsd = isd && widokISD;
      // dowódca ISD: pulpity mostka, pod nimi pulpity pilotów (eskadry i klucze TIE, telefonowe)
      const zakladkaIsd = (n, napis, opis) => h('button' + (n === pulpitIsd ? '.aktywna' : ''), { title: opis, onclick: () => { pulpitIsd = n; rysujMostek(); } }, napis);
      const pasek = klatka ? null : nowyIsd ? h('div',
        h('div.zakladki', OBCHOD_ISD.map((n) => zakladkaIsd(n, `${n} ${pulpitISD(n)?.nazwa || ''}`, pulpitISD(n)?.nazwa))),
        h('div.zakladki', MYSLIWCE_ISD.map((n) => zakladkaIsd(n, n.replace('Eskadra ', 'E').replace('Klucz ', 'K'), `${n} · ${pulpitISD(n)?.miejsce || ''}`))))
        : st.pelny && !kiosk ? h('div.zakladki', dozwolone.map((n) => h('button' + (n === pulpitAktywny ? '.aktywna' : ''), {
        onclick: () => { pulpitAktywny = n; rysujMostek(); },
      }, n))) : null;
      const przywrocListe = st.pelny && !kiosk ? h('button.przycisk.drugi.maly', { onclick: pokazListe }, '← Mostki') : null;
      const akcje = {
        odswiez: () => rysujMostek(),
        okretId: aktywny.obiekt_id,   // hangar i desant (LP6) czytają stan prawdziwego okrętu
        otworzDesant: ctx.otworzApp ? () => ctx.otworzApp('desant') : null,
        // Rozkazy z konsol trafiają do prawdziwego okrętu (api/lot_reczny.php): ster i ciąg, nastawy, wyrównania,
        // wzmocnienia. Pozostałe (osłony, baterie, klucze) działają tylko w symulacji — serwer odpowie odmową.
        rozkaz: async (dane) => {
          // Nastawa reaktora słychać od razu (dźwięk pokładu nie czeka na zapis i scenę).
          if (dane?.nastawa != null) nastawaPokladuISD(aktywny.obiekt_id, dane.nastawa, dane.wartosc);
          try {
            const r = await api('mostek_rozkaz', { okret: aktywny.obiekt_id, ...dane });
            if (r.ok === false) wyczysc(komunikat).append(h('div.komunikat', r.odmowa));
            else { wyczysc(komunikat); if (r.komunikat) komunikat.append(h('div.komunikat.ok', r.komunikat)); sygnaturaStanu = ''; window.dispatchEvent(new Event('hololink-ruch')); await odswiez(); }
            return r;   // pulpit P4 czyta plan skoku z odpowiedzi
          } catch (e) { wyczysc(komunikat).append(blad(e)); }
        },
        komunikat: (tekst) => wyczysc(komunikat).append(h('div.komunikat', tekst)),
      };
      // Błąd rysowania konsoli nie może zostawić pustego mostka: pokazuje się zamiast pulpitu. Błąd samej klatki między
      // odczytami jest pomijany (zostaje poprzedni obraz) — inaczej komunikat migał w miejscu całego pulpitu.
      // Nowy mostek ISD: strzałki sceny chodzą obchodem mostka (L1…L6, P6…P1, PP1…PP4, LP4…LP1).
      const zmienIsd = (d) => {
        // obchód: mostek, potem eskadry i klucze TIE (OBCHOD_PELNY)
        const i = OBCHOD_PELNY.indexOf(pulpitIsd);
        pulpitIsd = OBCHOD_PELNY[(i + d + OBCHOD_PELNY.length) % OBCHOD_PELNY.length];
        rysujMostek();
      };
      let ekran;
      // gracz z przydziałem do pulpitu ISD (L1…PP6): ten pulpit (strzałki — po jego stanowiskach, jeśli ma kilka)
      const pulpitGraczaIsd = !st.pelny && (OBCHOD_ISD.includes(pulpitAktywny)
        || (MYSLIWCE_ISD.includes(pulpitAktywny) && klasaOkretu(stanOkretu) === 'ISD_I')) ? pulpitAktywny : null;
      if (pulpitGraczaIsd) {
        try { ekran = scenaISD({ id: pulpitGraczaIsd, s, st: stanKonsol, akcje, zmien: dozwolone.length > 1 ? zmienStary : null }); }
        catch (e) { console.error(e); if (klatka) return; ekran = h('div.komunikat.blad', `Pulpit ${pulpitGraczaIsd} nie dał się narysować: ${e.message}`); }
      } else if (nowyIsd) {
        try { ekran = scenaISD({ id: pulpitIsd, s, st: stanKonsol, akcje, zmien: zmienIsd }); }
        catch (e) { console.error(e); if (klatka) return; ekran = h('div.komunikat.blad', `Pulpit ${pulpitIsd} nie dał się narysować: ${e.message}`); }
      } else try { ekran = pulpitAktywny ? konsola(pulpitAktywny, s, stanKonsol, akcje) : null; }
      catch (e) { console.error(e); if (klatka) return; ekran = h('div.komunikat.blad', `Pulpit ${pulpitAktywny} nie dał się narysować: ${e.message}`); }
      ekran ||= h('div.komunikat', st.pelny ? `Brak układów konsol dla profilu ${st.okret?.profil || aktywny?.profil || 'nieznanego'}.`
          : 'To stanowisko nie jest już przydzielone.');
      const zaloga = !kiosk && widokZalogi && !!(st.pelny && (st.mg || st.kapitan));   // jak warunek rysujAdmin
      // Reszta ekranu (nagłówek, zakładki, oprawa) bez zmian — wymienia się tylko pulpit (scena ISD sama, w miejscu).
      // Przebudowa całości co odczyt mrugała ekranem i przewijała stronę.
      const struktura = JSON.stringify([pulpitAktywny, pulpitIsd, nowyIsd, isd, kiosk, zaloga, dozwolone, stanOkretu.bitwa_trwa, stanOkretu.blad_swiata || null]);
      if (!zaloga && struktura === strukturaMostka && (kiosk ? !!ramkaKiosku?.isConnected : oprawa.el.isConnected)) {
        if (!kiosk) oprawa.pokaz(ekran, komunikat, nowyIsd ? null : (dozwolone.length > 1 ? zmienStary : null));
        else if (ramkaKiosku && ramkaKiosku.firstChild !== ekran) ramkaKiosku.replaceChildren(ekran);
        return;
      }
      if (klatka) return;   // klatka nie przebudowuje ekranu (ani przydziału załogi) — zrobi to odczyt
      strukturaMostka = zaloga ? '' : struktura;
      let ramka;
      if (kiosk) ramka = ramkaKiosku = h('div.mostek-pulpit', ekran);
      else if (zaloga) { oprawa.ukryj(); ramka = null; }
      else {
        oprawa.pokaz(ekran, komunikat, nowyIsd ? null : (dozwolone.length > 1 ? zmienStary : null));
        ramka = oprawa.el;
      }
      oprawa.ikony(!kiosk && !zaloga && st.pelny && (st.mg || st.kapitan)
        ? [{ ikona: IKONA_UPRAWNIENIA, tytul: 'Nadaj uprawnienia', akcja: () => { widokZalogi = true; rysujMostek(); } }] : null);
      // Okręt w trwającej bitwie (starcie): pulpity działają w bitwie — stanowisko przechodzi do niej samo, dowódca
      // dostaje przejście.
      if (stanOkretu.bitwa_trwa && kiosk) { ctx.otworzApp?.('symulacje', { bitwa: stanOkretu.bitwa_trwa, stanowisko: true }); return; }
      const doBitwy = stanOkretu.bitwa_trwa ? h('div.komunikat', { style: 'margin:8px 0' }, 'Okręt jest w bitwie. ',
        h('button.przycisk', { onclick: () => ctx.otworzApp?.('symulacje', { bitwa: stanOkretu.bitwa_trwa }) }, 'Do bitwy')) : null;
      const zawartosc = [
        kiosk ? null : panel('MOSTEK · ' + aktywny.nazwa, przywrocListe, doBitwy,
          stanOkretu.blad_swiata ? h('div.komunikat', `Część stanu ze świata nie wczytała się: ${stanOkretu.blad_swiata.join('; ')}`) : null,
          h('div', { style: 'margin:8px 0;display:flex;gap:6px;flex-wrap:wrap' },
            rysujAdmin(stanOkretu) ? h('button.przycisk.drugi.maly', { onclick: () => { widokZalogi = !widokZalogi; rysujMostek(); } },
              zaloga ? '← Pulpity' : 'Nadaj uprawnienia') : null,
            isd && !zaloga ? h('button.przycisk.drugi.maly', { onclick: () => { widokISD = !widokISD; rysujMostek(); } },
              widokISD ? 'Stare pulpity (13×7)' : 'Nowy mostek ISD') : null),
          zaloga ? rysujAdmin(stanOkretu) : pasek, kiosk ? komunikat : null),
        ramka,
      ];
      // Bez wyjmowania pulpitu z DOM: elementy, które już stoją na swoim miejscu (oprawa ze sceną), zostają —
      // wymienia się tylko to, co inne (nagłówek, zakładki). Wyjęcie i wstawienie sceny z tłem 4K mrugało.
      const nowe = zawartosc.filter(Boolean), zostaja = new Set(nowe);
      for (const o of [...trescMostka.children]) if (!zostaja.has(o)) o.remove();
      nowe.forEach((n, i) => { const o = trescMostka.children[i]; if (o !== n) (o ? o.before(n) : trescMostka.append(n)); });
      if (kiosk) { w.classList.add('widok-mostka-stanowisko'); trescMostka.classList.add('panel-stanowiska-tresc'); }
    }

    async function odswiez() {
      if (!aktywny || wToku || zamkniete) return;
      wToku = true;
      try {
        const pyt = performance.now();
        const { stan } = await api('mostek_stan', undefined, { okret: aktywny.obiekt_id });
        // wiek_s: ile sekund świata minęło od pełnej sekundy, na którą serwer policzył stan (bez tego kurs cofał się do 1 s)
        const ruch = stan?.jednostki?.[0]?.ruch, wiek = ruch?.wiek_s || 0, dotarlo = performance.now();
        if (ruch) delete ruch.wiek_s;
        const sygnatura = JSON.stringify(stan);
        if (sygnatura !== sygnaturaStanu) {
          sygnaturaStanu = sygnatura;
          stanOkretu = stan;
          odczytT = dotarlo - (ruch?.tempo > 0 ? (wiek / ruch.tempo) * 1000 : 0) - Math.min(300, (dotarlo - pyt) * 0.3);
          pytanieT = pyt;
          rysujMostek();
          startKlatek();
        }
      } catch (e) {
        wyczysc(komunikat).append(blad(e));
        // Pierwszy odczyt się nie udał — panelu mostka jeszcze nie ma, więc błąd idzie na ekran (inaczej byłoby pusto).
        if (!stanOkretu) wyczysc(trescMostka).append(panel('MOSTEK · ' + (aktywny?.nazwa || ''),
          kiosk ? null : h('button.przycisk.drugi.maly', { onclick: pokazListe }, '← Mostki'), komunikat));
        if (kiosk && (e.kod === 403 || e.kod === 404)) setTimeout(() => ctx.pulpit?.(), 1200);
      } finally {
        wToku = false;
        clearTimeout(timer);
        // karta ukryta: bez odczytów (wznowi visibilitychange)
        if (aktywny && !zamkniete && !document.hidden) timer = setTimeout(odswiez, odstep(ODCZYT_MS));
      }
    }

    async function start() {
      try {
        const d = await api('bitwa_dostep');
        mostki = d.mostki || [];
        if (kiosk) {
          const wpis = mostki.find((x) => Number(x.obiekt_id) === Number(ctx.parametr?.okret)) || mostki.find((x) => !x.pelny && x.pulpity.includes(stacjaParam));
          if (wpis) await otworzMostek(wpis.obiekt_id, stacjaParam || wpis.pulpity[0]);
          else wyczysc(tresc).append(blad(new Error('To stanowisko nie jest już przydzielone.')));
          return;
        }
        const obiekt = ctx.parametr?.obiekt;
        // bez wskazanego okrętu: od razu mostek, którym dowodzisz (albo jedyny dostępny); lista — „← Mostki”
        const wpis = obiekt ? mostki.find((x) => Number(x.obiekt_id) === Number(obiekt))
          : mostki.find((x) => x.pelny) || (mostki.length === 1 ? mostki[0] : null);
        if (wpis) await otworzMostek(wpis.obiekt_id, wpis.pelny ? null : wpis.pulpity[0]);
        else { rysujListe(); wyczysc(tresc).append(lista); }
      } catch (e) { wyczysc(tresc).append(blad(e)); }
    }

    w.append(tresc);
    w.classList.toggle('widok-mostka-stanowisko', kiosk);
    start();
    return () => {
      zapiszPamiec();
      zamkniete = true;
      clearTimeout(timer);
      clearTimeout(klatka);
      document.removeEventListener('visibilitychange', widocznosc);
      window.removeEventListener('pagehide', zapiszPamiec);
      oprawa.zniszcz();
      if (kiosk) document.documentElement.classList.remove('tryb-stanowiska');
      w.classList.remove('widok-mostka-stanowisko');
    };
  },
};
