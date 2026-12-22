// Symulacje bitew: scenariusze, tworzenie i prowadzenie symulacji (instancje bez trwałych skutków), podgląd na żywo,
// rozkazy dla kluczy i osłon, XP pilotów po zakończeniu, test silnika dla MG. Mostek bez symulacji: pulpity okrętu
// w spoczynku (api/?a=mostek_stan) — kapitan podchodzi do każdego, gracz ze stałym stanowiskiem do swoich.
// Widoczna tylko dla upoważnionych (MG i dowodzący okrętem z profilem klasy) — api/?a=bitwa_dostep.
// Mechanika i plan wdrożenia: narzedzia/mostek/ (MECHANIKA.md, WDROZENIE.md, PULPITY.md).

import { h, wyczysc } from '../rdzen/narzedzia.js';
import { api, odstep } from '../rdzen/api.js';
import { nastawaPokladuISD } from '../rdzen/dzwiek_pokladu.js';
import { konsola, KONSOLE, nowyStanKonsol, zapiszSlady, zapiszZwroty, pulpityKlasy, oprawaPulpitu, wlasna, boltyBitwy } from './konsole.js';
import { scenaISD, pulpitISD, OBCHOD_ISD, OBCHOD_PELNY, MYSLIWCE_ISD } from './mostek_isd.js';

// Nowe pulpity mostka ISD (mostek_isd.js — te same co na mostku w grze: tła, przyciski, funkcje) zamiast starych konsol
// 13×7 tam, gdzie już są gotowe; pozostałe stanowiska zostają na starych konsolach. Nazwa stanowiska (przydziały) bez zmian.
// Okręt ISD: pełny podgląd ma wszystkie pulpity nowego mostka w kolejności obchodu (OBCHOD_PELNY), jak mostek;
// NOWE_ISD przekłada dawne nazwy przydziałów (Reaktory, Osłony …) na nowe pulpity.
const NOWE_ISD = { Reaktory: 'L1', 'Osłony': 'L2', Silniki: 'L3', Nawigacja: 'L4',
  'Kontrola ognia': 'L5', Radar: 'L6', 'Myśliwce': 'P6' };
const klasaISD = (profil) => String(profil || '').trim().replace(/[\s-]+/g, '_').toUpperCase() === 'ISD_I';
import { OdtwarzaczDzwiekow } from '../rdzen/odtwarzacz_dzwiekow.js';

const DOWODZENIE = { gracze: 'gracze', radus: 'AI: Radus (agresywny)', ackbar: 'AI: Ackbar (defensywny)', calrissian: 'AI: Calrissian (zrównoważony)' };
const STATUS = { przygotowanie: 'w przygotowaniu', aktywna: 'trwa', zakonczona: 'zakończona', anulowana: 'anulowana' };
const RANGA = { as: 'as', standard: 'standardowy', kadet: 'kadet' };
// Lampa klucza (PULPITY.md 1b): kolor według stanu.
const LAMPA = { hangar: ['#2a2a80', '#fff', 'hangar'], gotowy: ['#6666ff', '#fff', 'gotowy'], w_locie: ['#66ccff', '#000', 'w locie'],
  powrot: ['#66ccff', '#000', 'powrót'], stracony: ['#999999', '#000', 'stracony'] };

const mmss = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export default {
  id: 'symulacje',
  nazwa: 'Symulacje',
  ikona: '<circle cx="24" cy="24" r="16"/><circle cx="24" cy="24" r="9"/><path d="M24 4v6M24 38v6M4 24h6M38 24h6"/><path d="M24 24l8-8"/>',
  // Ikona tylko dla upoważnionych; stan.symulacje ustawia pulpit po zapytaniu bitwa_dostep.
  dostep: (stan) => stan.uzytkownik?.rola === 'mg' || (stan.symulacje === true && !stan.stanowisko),

  uruchom(w, ctx) {
    const tresc = h('div');
    let dane = null;
    let zegar = null;
    let koniec = false;
    let oprawaSym = null;  // oprawa pulpitu (konsole.js): stała wielkość, komunikaty nad pulpitem, pełny ekran z doku
    let powrotKioskZaplanowany = false;
    const audio = new OdtwarzaczDzwiekow();
    // Tryb stanowiska (pulpit systemu otworzył symulację graczowi z przydziałem): tylko konsola, bez listy i nagłówka.
    const kiosk = !!ctx.parametr?.stanowisko;
    if (kiosk) w.classList.add('widok-mostka-stanowisko');

    const panel = (tytul, ...zawartosc) => h('div.panel', h('h2', tytul), ...zawartosc);
    const para = (etykieta, wartosc) => h('tr', h('td.slaby', { style: 'width:120px;white-space:nowrap' }, etykieta), h('td', wartosc));
    const blad = (e) => h('div.komunikat.blad', e.message || String(e));
    const zatrzymaj = () => { if (zegar) clearTimeout(zegar); zegar = null; };

    // ------------------------------------------------------------------ lista
    async function lista() {
      zatrzymaj();
      oprawaSym?.zniszcz(); oprawaSym = null;
      audio.wylaczOslony();
      ctx.ustawWstecz?.(null);
      poPowrocieDoKarty = null;
      try {
        dane = await api('bitwa_scenariusze');
        const sym = dane.silnik ? (await api('bitwa_symulacje')).symulacje : [];
        rysujListe(sym);
      } catch (e) {
        wyczysc(tresc).append(blad(e));
      }
    }

    function rysujListe(sym) {
      const okrety = dane.okrety || [];
      wyczysc(tresc).append(
        panel('SYMULACJE BITEW',
          h('p.maly-tekst', 'Instancje bitew na symulatorach pokładowych. Uszkodzenia jednostek nie zostają po symulacji; '
            + 'piloci z pokładu zdobywają w nich doświadczenie, które zatwierdza dowództwo.'),
          h('table.tabela', para('Twoje okręty', okrety.length ? h('div', okrety.map((o) => h('div', `${o.nazwa} · ${o.profil_klasy}`))) : 'brak')),
          dane.silnik ? null : h('div.komunikat', 'Symulatory są jeszcze nieczynne (kod 070).')),
        mostki(okrety),
        sym.length ? panel('TWOJE SYMULACJE', h('table.tabela', sym.map((s) => h('tr',
          h('td', h('div', s.nazwa), h('div.slaby.maly-tekst', `${STATUS[s.status] || s.status}${s.pauza ? ' · pauza' : ''} · ${mmss(s.czas_s)} z ${mmss(s.okno_s)}`
            + (s.xp_czeka ? ` · XP pilotów czeka na zatwierdzenie (${s.xp_czeka})` : ''))),
          h('td', { style: 'text-align:right' }, h('button.przycisk.drugi.maly', { onclick: () => otworzSymulacje(s.id) }, 'Otwórz')))))) : null,
        ...dane.scenariusze.map((s) => scenariusz(s, okrety)),
        dane.mg ? test() : null);
    }

    // Mostek bez symulacji: okręty, którymi dowodzisz (wszystkie pulpity), i Twoje stałe stanowiska.
    function mostki(okrety) {
      const stale = (dane.stale || []).filter((x) => !okrety.some((o) => Number(o.id) === x.obiekt_id));
      if (!okrety.length && !stale.length) return null;
      const wiersz = (nazwa, opis, obiektId) => h('tr', h('td', h('div', nazwa), h('div.slaby.maly-tekst', opis)),
        h('td', { style: 'text-align:right' }, h('button.przycisk.drugi.maly', { onclick: () => otworzSymulacje(null, obiektId) }, 'Podejdź do pulpitów')));
      return panel('MOSTEK',
        h('p.maly-tekst', 'Pulpity okrętu bez symulacji: okręt w spoczynku, bez wroga i zegara — do nauki i przydziału stałych stanowisk. '
          + 'Rozkazy działają dopiero w symulacji.'),
        h('table.tabela', ...okrety.map((o) => wiersz(o.nazwa, `${o.profil_klasy} · wszystkie pulpity`, Number(o.id))),
          ...stale.map((x) => wiersz(x.nazwa, `${x.profil} · Twoje stanowisko: ${x.pulpity.join(', ')}`, x.obiekt_id))),
        dane.stale_migracja === false ? h('div.slaby.maly-tekst', { style: 'margin-top:6px' }, 'Stałych stanowisk nie da się jeszcze przydzielać (kod 077).') : null);
    }

    function scenariusz(s, okrety) {
      const strony = s.strony.map((x) => `${x.strona} — ${x.rola}, ${DOWODZENIE[x.dowodzenie] || x.dowodzenie}`);
      const jednostki = s.jednostki.map((j) => `${j.nazwa} (${j.profil_kod}, ${j.strona})${Number(j.z_mapy) ? ' — okręt z mapy' : ''}`);
      const klucze = s.klucze.map((k) => `${k.strona}: ${k.typ_maszyny} × ${k.klucze}`);
      const potrzebne = s.jednostki.filter((j) => Number(j.z_mapy)).map((j) => j.profil_kod);
      const pasujace = okrety.filter((o) => potrzebne.includes(o.profil_klasy));
      const wybor = pasujace.length > 1 ? h('select', { style: 'width:100%;min-height:36px;margin-top:8px' },
        pasujace.map((o) => h('option', { value: o.id }, `${o.nazwa} · ${o.profil_klasy}`))) : null;
      const komunikat = h('div');
      const utworz = h('button.przycisk', { style: 'width:100%;margin-top:10px', onclick: async () => {
        utworz.disabled = true;
        try {
          const { id } = await api('bitwa_utworz', { scenariusz: s.kod, obiekt_id: wybor ? Number(wybor.value) : (pasujace[0]?.id ?? null) });
          otworzSymulacje(id);
        } catch (e) { wyczysc(komunikat).append(blad(e)); utworz.disabled = false; }
      } }, 'Utwórz symulację');
      return panel(s.nazwa,
        h('p.maly-tekst', s.odprawa),
        h('table.tabela',
          para('Czas', `${Math.round(s.okno_s / 60)} min`),
          para('Strony', h('div', strony.map((x) => h('div', x)))),
          para('Okręty', h('div', jednostki.map((x) => h('div', x)))),
          para('Klucze', h('div', klucze.map((x) => h('div', x)))),
          para('Zwycięstwo', s.zwyciestwo),
          para('Porażka', s.porazka),
          para('Status', s.status === 'gotowy' ? 'gotowy' : 'roboczy — liczby do strojenia')),
        dane.silnik && (!potrzebne.length || pasujace.length) ? [wybor, utworz] : h('div.slaby.maly-tekst', { style: 'margin-top:10px' },
          dane.silnik ? `Potrzebny okręt klasy ${potrzebne.join(', ')}, którym dowodzisz.` : 'Symulator jest jeszcze nieczynny (kod 070).'),
        komunikat);
    }

    function test() {
      const wynik = h('div');
      const przycisk = h('button.przycisk', { style: 'width:100%', onclick: async () => {
        przycisk.disabled = true;
        wyczysc(wynik).append(h('div.slaby.maly-tekst', 'Sprawdzanie…'));
        try {
          const t = await api('bitwa_test');
          wyczysc(wynik).append(
            h('div.komunikat' + (t.ok ? '.ok' : '.blad'), t.ok ? `Silnik zgodny ze wzorcem: ${t.sprawdzono}/${t.sprawdzono}.`
              : `Niezgodności: ${t.bledy.length} z ${t.sprawdzono}.`),
            t.ok ? null : h('table.tabela', t.bledy.map((b) => h('tr', h('td', b[0]), h('td.slaby', { style: 'word-break:break-all' }, `oczekiwane ${b[1]}, jest ${b[2]}`)))));
        } catch (e) {
          wyczysc(wynik).append(blad(e));
        }
        przycisk.disabled = false;
      } }, 'Sprawdź zgodność silnika ze wzorcem');
      return panel('TEST SILNIKA', h('p.slaby.maly-tekst', 'Porównuje silnik na serwerze z silnikiem wzorcowym: losowanie, czas wykonania rozkazów, '
        + 'żyły osłon, filtr energii i całe przebiegi scenariusza.'), przycisk, wynik);
    }

    // ------------------------------------------------------------------ symulacja
    // id — symulacja; mostek — id okrętu z mapy (mostek bez symulacji, id = null).
    function otworzSymulacje(id, mostek = null) {
      zatrzymaj();
      ctx.ustawWstecz?.(kiosk ? () => true : () => { lista(); return true; });
      // Elementy sterujące tworzone raz (wybór figury i Hz nie gubi się przy odświeżaniu co sekundę).
      const wyborFigury = h('select', { style: 'width:100%;min-height:36px' });
      const wyborRozkazu = h('select', { style: 'width:100%;min-height:36px' });
      const wyborHz = h('select', { style: 'min-height:32px' });
      const komunikat = h('div');
      const naglowek = h('div');
      let audioOsłonWlaczone = !mostek; // w symulacji dźwięki walki grają od razu, także na stanowisku załogi
      const przyciskAudio = h('button.przycisk.drugi', {
        style: 'width:100%',
        onclick: async (e) => {
          e.currentTarget.disabled = true;
          try {
            audioOsłonWlaczone = !audioOsłonWlaczone;
            if (!audioOsłonWlaczone) audio.wylaczOslony();
            else if (ostatni) await audio.ustawGeneratory(wlasna(ostatni).generatory);
            przyciskAudio.textContent = audioOsłonWlaczone ? 'WYŁĄCZ DŹWIĘKI WALKI' : 'WŁĄCZ DŹWIĘKI WALKI';
            if (audioOsłonWlaczone) wyczysc(komunikat);
          } catch (err) {
            audioOsłonWlaczone = false;
            przyciskAudio.textContent = 'WŁĄCZ DŹWIĘKI WALKI';
            wyczysc(komunikat).append(h('div.komunikat.blad', `Nie udało się uruchomić dźwięku: ${err.message || err}`));
          } finally { przyciskAudio.disabled = false; }
        },
      }, audioOsłonWlaczone ? 'WYŁĄCZ DŹWIĘKI WALKI' : 'WŁĄCZ DŹWIĘKI WALKI');
      const panelAudio = panel('DŹWIĘKI WALKI', h('p.slaby.maly-tekst', 'Osłony, nasze wystrzały (turbolasery, działa jonowe, działka PDLC) i trafienia w naszą tarczę. Dwa generatory brzmią niezależnie i zmieniają ton zgodnie z osiąganym Hz. Lewy i prawy głos są lekko rozdzielone w stereo.'), przyciskAudio);
      const radar = h('div', { style: 'display:flex;justify-content:center' });
      const okrety = h('div');
      const klucze = h('div');
      const zdarzenia = h('div');
      const wynikXp = h('div');
      let ostatni = null;
      // Widoki: przegląd albo konsola mostka. MG, prowadzący i kapitan widzą wszystko; gracz ze stanowiskiem — tylko
      // przypisane mu pulpity (bitwy_stanowiska); bez przydziału czeka na niego.
      let widok = mostek ? null : 'przeglad';
      let podpisZakladek = '';
      let podpisStanowisk = '';
      let gracze = null;
      const stanowiskaEl = h('div');
      // W symulacji: przydział jednorazowy albo stały (zapis na okręcie — obowiązuje też poza symulacją i w kolejnych).
      const naStale = h('input', { type: 'checkbox' });
      const stanKonsol = nowyStanKonsol();
      oprawaSym?.zniszcz();
      const oprawa = oprawaSym = oprawaPulpitu(kiosk ? null : ctx);
      const komunikatNaMiejsce = () => { oprawa.ukryj(); if (!kiosk && zakladki.parentNode && komunikat.previousSibling !== zakladki) zakladki.after(komunikat); };
      const zakladki = h('div.zakladki');
      const konsolaEl = h('div', { hidden: true, style: 'margin:10px 0' });
      const przeglad = h('div');
      const akcjeKonsoli = {
        odswiez: () => rysujKonsole(),
        // Mostek bez symulacji: rozkaz do prawdziwego okrętu (api/lot_reczny.php — ster, nastawy, wzmocnienia).
        rozkaz: (dane) => (mostek ? (dane?.nastawa != null && nastawaPokladuISD(mostek, dane.nastawa, dane.wartosc), api('mostek_rozkaz', { okret: mostek, ...dane })).then((r) => {
          wyczysc(komunikat).append(h(r.ok === false ? 'div.komunikat' : 'div.komunikat.ok', r.ok === false ? r.odmowa : r.komunikat || 'Rozkaz przyjęty.'));
          odswiez();
          return r;
        }).catch((e) => wyczysc(komunikat).append(blad(e))) : rozkaz(dane)),
        komunikat: (tekst) => wyczysc(komunikat).append(h('div.komunikat.blad', tekst)),
      };
      function rysujKonsole() {
        if (!ostatni) return;
        const st = ostatni.stanowiska || { pelny: true, moje: [] };
        przeglad.hidden = !!mostek || !(st.pelny && widok === 'przeglad');
        konsolaEl.hidden = !przeglad.hidden ? true : false;
        if (!przeglad.hidden) { komunikatNaMiejsce(); return; }
        if (!widok) {
          komunikatNaMiejsce();
          wyczysc(konsolaEl).append(panel('STANOWISKO', h('p.maly-tekst', 'Czekasz na przydział stanowiska. Pulpit przydziela kapitan okrętu albo dowództwo.')));
          return;
        }
        // Strzałki: poprzedni / następny pulpit z zakładek (bez przeglądu), w kółko — na pełnym ekranie oprawy (stare
        // konsole) albo po bokach sceny nowego pulpitu ISD (podpisane nazwami sąsiednich zakładek).
        const pulpityStrzalek = listaWidokow().map(([k]) => k).filter((k) => k !== 'przeglad');
        const zmien = pulpityStrzalek.length > 1 ? (d) => {
          const i = pulpityStrzalek.indexOf(widok);
          widok = pulpityStrzalek[(i + d + pulpityStrzalek.length) % pulpityStrzalek.length];
          rysujZakladki();
          rysujKonsole();
        } : null;
        const nowyIsd = nowyPulpitIsd(widok);
        let ekran;
        if (nowyIsd) {
          try {
            ekran = scenaISD({ id: nowyIsd, s: ostatni, st: stanKonsol, akcje: akcjeKonsoli, zmien });
            const i = pulpityStrzalek.indexOf(widok), n = pulpityStrzalek.length;
            for (const [kl, d] of [['lewa', -1], ['prawa', 1]]) {
              const b = ekran.querySelector(`.isd-strzalka.${kl}`);
              if (!b) continue;
              b.style.display = zmien ? '' : 'none';
              const podpis = b.querySelector('span'), nazwa = zmien ? nazwaWidoku(pulpityStrzalek[(i + d + n) % n]) : '';
              if (podpis && podpis.textContent !== nazwa) podpis.textContent = nazwa;
            }
          } catch (e) { console.error(e); ekran = h('div.komunikat.blad', `Pulpit ${nowyIsd} nie dał się narysować: ${e.message}`); }
        } else ekran = konsola(widok, ostatni, stanKonsol, akcjeKonsoli);
        if (kiosk) { if (konsolaEl.firstChild !== ekran) wyczysc(konsolaEl).append(ekran); return; }
        // Ten sam układ co mostek: pulpit w oprawie (stała wielkość, komunikat nad pulpitem, pełny ekran z doku).
        oprawa.pokaz(ekran, komunikat, nowyIsd ? null : zmien);
        if (oprawa.el.parentNode !== konsolaEl) wyczysc(konsolaEl).append(oprawa.el);
      }
      // Stanowisko z nowym pulpitem ISD (L1–L5) — tylko okręt klasy ISD I.
      function nowyPulpitIsd(k) {
        if (OBCHOD_ISD.includes(k)) return k;   // przydział do pulpitu ISD (L1…PP6)
        const profil = ostatni?.stanowiska?.okret?.profil || ostatni?.jednostki?.[0]?.profil;
        return klasaISD(profil) ? NOWE_ISD[k] || (MYSLIWCE_ISD.includes(k) ? k : null) : null;   // pilot: pulpit telefonowy klucza / eskadry
      }
      const nazwaWidoku = (k) => { const n = nowyPulpitIsd(k); return n && n !== k ? `${n} ${pulpitISD(n)?.nazwa || k}` : k; };
      // Zakładki: pełny podgląd — przegląd, pulpity z mechaniką, potem pozostałe pulpity klasy; gracz — tylko swoje.
      function listaWidokow() {
        const st = ostatni?.stanowiska || { pelny: true, moje: [] };
        const profil = st.okret?.profil || ostatni?.jednostki?.[0]?.profil;
        if (!st.pelny) return st.moje.map((k) => [k, nazwaWidoku(k)]);
        // okręt ISD: pulpity nowego mostka w kolejności obchodu (OBCHOD_PELNY: ściana L1–L6, P1–P6, doki, potem eskadry
        // i klucze TIE) — te same co na mostku; stare konsole tylko dla innych klas
        if (klasaISD(profil)) return [...(mostek ? [] : [['przeglad', 'Przegląd']]), ...OBCHOD_PELNY.map((k) =>
          [k, MYSLIWCE_ISD.includes(k) ? k.replace('Eskadra ', 'E').replace('Klucz ', 'K') : `${k} ${pulpitISD(k)?.nazwa || ''}`.trim()])];
        const inne = pulpityKlasy(profil).filter((k) => !KONSOLE.includes(k));
        return [...(mostek ? [] : [['przeglad', 'Przegląd']]), ...KONSOLE.map((k) => [k, nazwaWidoku(k)]), ...inne.map((k) => [k, k])];
      }
      function rysujZakladki() {
        const lista = listaWidokow();
        const podpis = JSON.stringify([lista, widok]);
        if (podpis === podpisZakladek) return;
        podpisZakladek = podpis;
        wyczysc(zakladki).append(...lista.map(([k, n]) =>
          h('button' + (k === widok ? '.aktywna' : ''), { onclick: () => { widok = k; rysujZakladki(); rysujKonsole(); } }, n)));
      }
      // Panel przydziału stanowisk (MG i kapitan): pulpity klasy, przypisana postać, wybór gracza.
      function rysujStanowiska(force = false) {
        const st = ostatni?.stanowiska;
        if (!st?.okret || !(st.mg || st.kapitan)) { wyczysc(stanowiskaEl); podpisStanowisk = ''; return; }
        const podpis = JSON.stringify([st.przypisane, gracze]);
        if (!force && podpis === podpisStanowisk) return;
        podpisStanowisk = podpis;
        const przypisany = Object.fromEntries(st.przypisane.map((p) => [p.pulpit, p]));
        const wiersz = (pulpit) => {
          const wybor = gracze ? h('select', { style: 'min-height:32px;max-width:200px' }, h('option', { value: '' }, '— osoba —'),
            gracze.map((g) => h('option', { value: g.login, selected: przypisany[pulpit]?.login === g.login },
              `${g.postac}${g.na_pokladzie ? '' : ' (spoza pokładu)'}`))) : null;
          return h('tr',
            h('td', OBCHOD_ISD.includes(pulpit) ? `${pulpit} · ${pulpitISD(pulpit)?.nazwa || ''}` : pulpit),
            h('td', przypisany[pulpit] ? przypisany[pulpit].postac : h('span.slaby', '—')),
            h('td', { style: 'text-align:right;white-space:nowrap' }, h('div', { style: 'display:flex;gap:4px;justify-content:flex-end' },
              wybor,
              wybor ? h('button.przycisk.drugi.maly', { onclick: () => przydziel(pulpit, wybor.value) }, 'Przydziel') : null,
              przypisany[pulpit] ? h('button.przycisk.drugi.maly', { onclick: () => przydziel(pulpit, '') }, 'Zwolnij') : null)));
        };
        wyczysc(stanowiskaEl).append(panel('STANOWISKA · ' + st.okret.nazwa,
          h('p.slaby.maly-tekst', (st.stale ? 'Stałe stanowiska: przydział obowiązuje poza symulacją i w każdej symulacji tego okrętu. ' : '')
            + (st.mg ? 'MG przydziela każdego gracza — postać spoza pokładu zostaje teleportowana na mostek.'
              : 'Kapitan przydziela osoby obecne na pokładzie. Kapitan widzi wszystkie pulpity.')),
          st.stale && st.migracja === false ? h('div.komunikat', 'Stałych stanowisk nie da się jeszcze przydzielać (kod 077).') : null,
          !st.stale && st.okret.obiekt_id && st.stale_migracja ? h('label.maly-tekst', { style: 'display:flex;gap:6px;align-items:center;margin-bottom:8px' }, naStale,
            'Przydzielaj na stałe (okręt: także poza symulacją i w każdej następnej)') : null,
          gracze ? null : h('button.przycisk.drugi', { style: 'width:100%;margin-bottom:8px', onclick: wczytajGraczy }, 'Wczytaj osoby do przydziału'),
          h('table.tabela', pulpityStanowisk(st.okret.profil).map(wiersz))));
      }
      // Pulpity do przydziału: pulpity okrętu (bez ogólnych Klucz / Eskadra) oraz każdy klucz i każda eskadra (3 klucze)
      // graczy osobno — pilot dostaje jeden klucz albo jedną eskadrę na telefonie.
      function pulpityStanowisk(profil) {
        const klucze = (ostatni?.klucze || []).filter((k) => !k.ai).map((k) => k.nr).sort((a, b) => a - b);
        const eskadry = [...new Set(klucze.map((n) => Math.ceil(n / 3)))];
        // okręt ISD: pulpity nowego mostka (L1…PP6), każdy z mechaniką swojej konsoli
        return [...(klasaISD(profil) ? OBCHOD_ISD : pulpityKlasy(profil).filter((p) => p !== 'Klucz' && p !== 'Eskadra')),
          ...eskadry.map((n) => `Eskadra ${n}`), ...klucze.map((n) => `Klucz ${n}`)];
      }
      async function wczytajGraczy() {
        try { gracze = (await api(mostek ? 'mostek_gracze' : 'bitwa_gracze', undefined, mostek ? { okret: mostek } : { id })).gracze; rysujStanowiska(true); }
        catch (e) { wyczysc(komunikat).append(blad(e)); }
      }
      async function przydziel(pulpit, login) {
        try {
          const okret = mostek || (naStale.checked ? ostatni?.stanowiska?.okret?.obiekt_id : null);
          const r = okret ? await api('mostek_stanowisko', { okret, pulpit, login }) : await api('bitwa_stanowisko', { id, pulpit, login });
          const stale = mostek || naStale.checked ? ' (na stałe)' : '';
          wyczysc(komunikat).append(h('div.komunikat.ok', !login ? `Pulpit ${pulpit} zwolniony${stale}.`
            : r.teleport ? `${r.postac}: teleport na mostek i przydział do pulpitu ${pulpit}${stale}.` : `${r.postac}: przydział do pulpitu ${pulpit}${stale}.`));
          if (r.teleport) gracze = null;
          odswiez();
        } catch (e) { wyczysc(komunikat).append(blad(e)); }
      }

      // Rozkaz liczy się od chwili, gdy przyjmie go komputer centralny okrętu — opóźnienie łącza i czas wykonania to
      // w grze opóźnienie okrętu, dlatego osłony trzeba przestawiać z wyprzedzeniem. Ekran od razu mówi, że rozkaz poszedł.
      const rozkaz = async (dane) => {
        wyczysc(komunikat).append(h('div.komunikat', 'Rozkaz wysłany do komputera centralnego…'));
        try {
          const r = await api('bitwa_rozkaz', { id, uid: crypto.randomUUID(), ...dane });
          wyczysc(komunikat).append(r.ok === false ? h('div.komunikat.blad', r.odmowa)
            : h('div.komunikat.ok', r.dziala_za_s != null ? `Komputer centralny przyjął rozkaz — wykona go za ${r.dziala_za_s} s.` : 'Komputer centralny przyjął rozkaz.'));
          odswiez();
        } catch (e) { wyczysc(komunikat).append(blad(e)); }
      };
      const prowadz = async (akcja, dodatkowe = {}) => {
        try {
          const r = await api(akcja, { id, ...dodatkowe });
          if (akcja === 'bitwa_zakoncz') pokazXp(r.xp || []);
          odswiez();
        } catch (e) { wyczysc(komunikat).append(blad(e)); }
      };

      // XP pilotów po końcu symulacji: z odpowiedzi na „Zakończ” albo z odczytu stanu (koniec po czasie scenariusza,
      // ponowne otwarcie). Dowództwo zatwierdza je raz; zatwierdzone mają znacznik przy pilocie.
      let podpisXp = null;
      function pokazXp(xp) {
        const podpis = JSON.stringify(xp);
        if (podpis === podpisXp) return;
        podpisXp = podpis;
        const czeka = xp.filter((p) => !p.zatwierdzone);
        wyczysc(wynikXp).append(panel('XP PILOTÓW',
          xp.length ? h('table.tabela', h('tr', h('th', 'Pilot'), h('th', 'Ranga'), h('th', 'Akcje'), h('th', 'XP'), h('th', '')),
            xp.map((p) => h('tr', h('td', p.pilot), h('td', RANGA[p.ranga] || p.ranga), h('td', p.akcje), h('td', p.xp),
              h('td.slaby.maly-tekst', p.zatwierdzone ? 'zapisane' : 'czeka'))))
            : h('div.slaby.maly-tekst', 'Brak pilotów z pokładu w tej symulacji.'),
          xp.length && !czeka.length ? h('div.slaby.maly-tekst', { style: 'margin-top:8px' }, 'Doświadczenie zapisane w aktach pilotów.') : null,
          ostatni?.mg && czeka.length ? h('button.przycisk', { style: 'width:100%;margin-top:10px', onclick: async (e) => {
            e.target.disabled = true;
            try {
              const r = await api('bitwa_xp_zatwierdz', { id });
              wyczysc(komunikat).append(h('div.komunikat.ok', `XP zapisane: ${r.piloci} pilotów.`));
              pokazXp(xp.map((p) => ({ ...p, zatwierdzone: true })));
            } catch (er) { wyczysc(komunikat).append(blad(er)); e.target.disabled = false; }
          } }, 'Zatwierdź XP (MG)') : null));
      }

      // ---------------------------------------------------------------- przegląd
      // Elementy przeglądu powstają raz i są odświeżane w miejscu. Przebudowa przy każdym odczycie migała, przesuwała
      // stronę i gubiła kliknięcia trafiające w przycisk w chwili jego podmiany.
      const ustaw = (el, t) => { t = String(t); if (el.textContent !== t) el.textContent = t; };

      // Radar: środek = nasz okręt, skala dobrana tak, żeby mieścił się każdy okręt w bitwie (15 / 30 / 60 / 120 / 240 km; dalsze
      // przy krawędzi, przygaszone). Między odczytami okręty i klucze lecą dalej po swoim kursie, rysowane w każdej klatce.
      const NS = 'http://www.w3.org/2000/svg';
      const svgEl = (tag, at = {}) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); return e; };
      const RP = 150;
      const SKALE_RADARU = [15, 30, 60, 120, 240];
      const radarSvg = svgEl('svg', { viewBox: `0 0 ${2 * RP} ${2 * RP}`, width: '100%', style: 'max-width:300px;background:rgba(77,226,201,.035);border-radius:50%' });
      const radarPierscienie = svgEl('g'), radarZnaki = svgEl('g');
      radarSvg.append(radarPierscienie, radarZnaki);
      // Bolty (turbolasery, działa jonowe, obrona punktowa, promienie ściągające, ogień kluczy) — osobny SVG nad radarem,
      // tworzony od nowa przy każdym odczycie: animacje SMIL liczą fazę od jego początku, więc nowy zegar = ciągłość salw.
      const radarRamka = h('div', { style: 'position:relative;max-width:300px;margin:0 auto' }, radarSvg);
      let radarBolty = null, przesuniecieBoltow = null;
      radar.append(radarRamka);
      const znakiRadaru = new Map();   // 'j<id>' / 'k<id>' → element SVG
      let zasiegRadaru = 0;
      const widocznaJednostka = (j) => j.stan !== 'oczekuje';   // jeszcze w nadprzestrzeni — nie ma jej na radarze
      const widocznyKlucz = (k) => k.stan === 'w_locie';
      // Pozycja przewidziana dt s po odczycie: łuk o prędkości kątowej z dwóch ostatnich odczytów (jak na konsolach).
      const przewidziana = (o, id, dt) => {
        if (!o.v || dt <= 0) return [o.x, o.y];
        const w = stanKonsol.zwroty?.get(id)?.w || 0;
        const k0 = (o.kurs || 0) * Math.PI / 180;
        if (Math.abs(w) < 1e-3) return [o.x + o.v * dt * Math.sin(k0), o.y + o.v * dt * Math.cos(k0)];
        const om = w * Math.PI / 180, k1 = k0 + om * dt;
        return [o.x + (o.v / om) * (Math.cos(k0) - Math.cos(k1)), o.y + (o.v / om) * (Math.sin(k1) - Math.sin(k0))];
      };
      function ustawZasiegRadaru(R) {
        if (R === zasiegRadaru) return;
        zasiegRadaru = R;
        radarPierscienie.replaceChildren();
        for (const r of [R / 6, R / 2, R]) {
          radarPierscienie.append(svgEl('circle', { cx: RP, cy: RP, r: (r / R) * RP, fill: 'none', stroke: 'rgba(77,226,201,.35)', 'stroke-width': 1 }));
          const t = svgEl('text', { x: RP + 3, y: RP - (r / R) * RP + 11, fill: 'rgba(77,226,201,.6)', 'font-size': 10 });
          t.textContent = `${r} km`;
          radarPierscienie.append(t);
        }
      }
      // Przy odczycie: skala i zestaw znaków (nowe dochodzą, znikające odpadają). Położenie ustawia klatka().
      function rysujRadar(s) {
        const sr = wlasna(s) || { x: 0, y: 0, strona: null };
        const daleko = Math.max(0, ...s.jednostki.filter(widocznaJednostka).map((j) => Math.hypot(j.x - sr.x, j.y - sr.y)));
        ustawZasiegRadaru(SKALE_RADARU.find((r) => r >= daleko * 1.08) || SKALE_RADARU[SKALE_RADARU.length - 1]);
        const sa = new Set();
        for (const j of s.jednostki) {
          if (!widocznaJednostka(j)) continue;
          const id = 'j' + j.id;
          sa.add(id);
          if (!znakiRadaru.has(id)) { const e = svgEl('rect', { x: -5, y: -5, width: 10, height: 10 }); znakiRadaru.set(id, e); radarZnaki.append(e); }
          znakiRadaru.get(id).setAttribute('fill', j.strona === sr.strona ? '#9fb4c8' : '#ff6b55');
        }
        for (const k of s.klucze) {
          if (!widocznyKlucz(k)) continue;
          const id = 'k' + k.id;
          sa.add(id);
          if (!znakiRadaru.has(id)) { const e = svgEl('path', { d: 'M0 -4 L3.5 3 L-3.5 3Z' }); znakiRadaru.set(id, e); radarZnaki.append(e); }
          znakiRadaru.get(id).setAttribute('fill', k.strona === sr.strona ? '#9fb4c8' : '#ff6b55');
        }
        for (const [id, e] of znakiRadaru) if (!sa.has(id)) { e.remove(); znakiRadaru.delete(id); }
        radarBolty?.remove();
        radarBolty = przesuniecieBoltow = null;
        const R = zasiegRadaru, px = (x) => RP + ((x - sr.x) / R) * RP, py = (y) => RP - ((y - sr.y) / R) * RP;
        const g = boltyBitwy(s, {}, px, py, RP / R);
        if (g) {
          radarBolty = svgEl('svg', { viewBox: `0 0 ${2 * RP} ${2 * RP}`, style: 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:hidden;border-radius:50%' });
          przesuniecieBoltow = svgEl('g');
          przesuniecieBoltow.append(g);
          radarBolty.append(przesuniecieBoltow);
          radarRamka.append(radarBolty);
        }
      }

      // Klatka: radar i zegar symulacji między odczytami. Stoi, gdy przegląd jest schowany albo karta ukryta.
      let petla = null;
      const czasEl = h('span');
      function klatka() {
        petla = null;
        const s = ostatni;
        if (koniec || !s || mostek || document.hidden || !naglowek.isConnected) return;
        const trwa = s.status === 'aktywna' && !s.pauza;
        const minelo = trwa && s._odebrano ? (Date.now() - s._odebrano) / 1000 : 0;
        ustaw(czasEl, `${mmss(Math.min(s.okno_s, s.czas_s + Math.min(10, minelo)))} z ${mmss(s.okno_s)}`);
        if (!przeglad.hidden && zasiegRadaru) {
          const dt = Math.min(3, minelo);   // dłużej bez odczytu nie zgadujemy — stoją do następnego
          const sr = wlasna(s);
          const [cx, cy] = sr ? przewidziana(sr, 'j' + sr.id, dt) : [0, 0];
          const R = zasiegRadaru;
          // bolty narysowano względem naszego okrętu z odczytu — przesuwają się razem z nim
          if (przesuniecieBoltow && sr) przesuniecieBoltow.setAttribute('transform', `translate(${(-(cx - sr.x) / R * RP).toFixed(1)} ${((cy - sr.y) / R * RP).toFixed(1)})`);
          const ustawZnak = (id, o) => {
            const e = znakiRadaru.get(id);
            if (!e) return;
            const [x, y] = przewidziana(o, id, dt);
            let dx = (x - cx) / R, dy = (y - cy) / R;
            const d = Math.hypot(dx, dy);
            if (d > 0.97) { dx *= 0.97 / d; dy *= 0.97 / d; }   // poza zasięgiem: na krawędzi, przygaszony
            e.setAttribute('transform', `translate(${(RP + dx * RP).toFixed(1)} ${(RP - dy * RP).toFixed(1)})`);
            e.setAttribute('opacity', d > 0.97 ? '0.45' : '1');
          };
          for (const j of s.jednostki) if (widocznaJednostka(j)) ustawZnak('j' + j.id, j);
          for (const k of s.klucze) if (widocznyKlucz(k)) ustawZnak('k' + k.id, k);
        }
        if (trwa) petla = requestAnimationFrame(klatka);
      }
      const ruszKlatki = () => { if (!petla) petla = requestAnimationFrame(klatka); };

      // Nagłówek: przebudowa tylko przy zmianie stanu (start, pauza, koniec), czas płynie w klatce.
      const stanEl = h('span'), prowadziEl = h('span');
      let podpisNaglowka = '';
      function rysujNaglowek(s) {
        const podpis = JSON.stringify([s.nazwa, s.status, s.pauza, s.moge_prowadzic]);
        if (podpis !== podpisNaglowka) {
          podpisNaglowka = podpis;
          wyczysc(naglowek).append(panel(s.nazwa,
            h('table.tabela', para('Stan', stanEl), para('Czas', czasEl), para('Prowadzi', prowadziEl)),
            s.moge_prowadzic ? h('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px' },
              s.status === 'przygotowanie' ? h('button.przycisk', { onclick: () => prowadz('bitwa_start') }, 'Start') : null,
              s.status === 'aktywna' ? h('button.przycisk.drugi', { onclick: () => prowadz('bitwa_pauza', { pauza: !s.pauza }) }, s.pauza ? 'Wznów' : 'Pauza') : null,
              ['przygotowanie', 'aktywna'].includes(s.status) ? h('button.przycisk.drugi', { onclick: () => {
                if (confirm(s.status === 'aktywna' ? 'Zakończyć symulację i policzyć XP pilotów?' : 'Anulować symulację?')) prowadz('bitwa_zakoncz');
              } }, s.status === 'aktywna' ? 'Zakończ' : 'Anuluj') : null) : null));
        }
        ustaw(stanEl, `${STATUS[s.status] || s.status}${s.pauza ? ' · pauza' : ''}`);
        ustaw(prowadziEl, s.prowadzacy || '—');
        ustaw(czasEl, `${mmss(s.czas_s)} z ${mmss(s.okno_s)}`);
      }

      // Okręty: panel na jednostkę, wiersz na generator osłon; przyciski tylko dla naszej strony w trakcie bitwy.
      const paneleOkretow = new Map();
      let podpisOkretow = '';
      function rysujOkrety(s, trwa) {
        const nasza = wlasna(s)?.strona;
        const podpis = JSON.stringify(s.jednostki.map((j) => [j.id, j.generatory.map((g) => g.id)]));
        if (podpis !== podpisOkretow) {
          podpisOkretow = podpis;
          paneleOkretow.clear();
          let hzDodane = false;
          wyczysc(okrety).append(...s.jednostki.map((j) => {
            const p = { kadlub: h('span'), sekcje: h('div.maly-tekst'), gen: new Map(),
              nastawaHz: h('div', { style: 'margin-top:8px' }, h('span.slaby.maly-tekst', 'Hz do ustawienia: ')) };
            // Jedna lista Hz dla naszego okrętu (przy pierwszym panelu naszej strony).
            if (!hzDodane && j.strona === nasza) { p.nastawaHz.append(wyborHz); p.maHz = true; hzDodane = true; }
            const wiersze = j.generatory.map((g) => {
              const tekst = h('div');
              const auto = h('button.przycisk.drugi.maly', { onclick: () => rozkaz({ generator_id: g.id, kod: 'auto' }) }, 'Auto');
              const przyciski = h('div', { style: 'display:flex;gap:6px;margin-top:4px' },
                h('button.przycisk.drugi.maly', { onclick: () => rozkaz({ generator_id: g.id, kod: 'przestrojenie_reczne', hz: Number(wyborHz.value) }) }, 'Ustaw Hz z listy'),
                auto);
              p.gen.set(g.id, { tekst, przyciski, auto });
              return para(g.kod.replace('oslona_', 'osłona '), h('div', tekst, przyciski));
            });
            paneleOkretow.set(j.id, p);
            return panel(`${j.nazwa.toUpperCase()} · ${j.strona}`,
              h('table.tabela', para('Kadłub', p.kadlub), para('Sekcje', p.sekcje), ...wiersze), p.nastawaHz);
          }));
        }
        for (const j of s.jednostki) {
          const p = paneleOkretow.get(j.id);
          if (!p) continue;
          const nasz = trwa && j.strona === nasza;
          ustaw(p.kadlub, `${j.kadlub.toFixed(2)}%`);
          ustaw(p.sekcje, Object.entries(j.sekcje).map(([k, v]) => `${k} ${Number(v).toFixed(2)}%`).join(' · '));
          for (const g of j.generatory) {
            const w = p.gen.get(g.id);
            if (!w) continue;
            ustaw(w.tekst, `${g.hz_osiagane} Hz${g.hz_zadane !== g.hz_osiagane ? ` → ${g.hz_zadane} Hz` : ''} · skuteczne ${g.hz_skuteczne} · obciążenie ${g.obciazenie_proc}%`
              + ` · martwe żyły ${g.martwe}${g.auto ? ' · auto' : ''}`);
            w.przyciski.hidden = !nasz;
            w.auto.hidden = !!g.auto;
          }
          p.nastawaHz.hidden = !(nasz && p.maHz);
        }
      }

      // Klucze: wiersz na klucz; lampa i opisy w miejscu, przyciski od nowa tylko przy zmianie stanu klucza.
      const wierszeKluczy = new Map();
      let podpisKluczy = '';
      const wyboryKluczy = h('div', { style: 'display:grid;gap:6px;margin-bottom:8px' },
        h('div.slaby.maly-tekst', 'Rozkaz dla klucza (przycisk „Rozkaz”): domyślnie ochrona — klucz trzyma się okrętu matki.'), wyborRozkazu,
        h('div.slaby.maly-tekst', 'Figura dla klucza w locie (przycisk „Figura”):'), wyborFigury);
      const tabelaKluczy = h('table.tabela');
      klucze.append(panel('KLUCZE', wyboryKluczy, tabelaKluczy));
      function rysujKlucze(s, trwa) {
        wyboryKluczy.hidden = !(trwa && s.klucze.some((k) => !k.ai));
        const podpis = s.klucze.map((k) => k.id).join(',');
        if (podpis !== podpisKluczy) {
          podpisKluczy = podpis;
          wierszeKluczy.clear();
          wyczysc(tabelaKluczy).append(...s.klucze.map((k) => {
            const r = { lampa: h('span', { style: 'display:inline-block;min-width:74px;text-align:center;padding:3px 6px;border-radius:3px;font-size:12px' }),
              tytul: h('div'), opis: h('div.slaby.maly-tekst'), przyciski: h('div', { style: 'display:flex;gap:4px;justify-content:flex-end' }), podpis: null };
            wierszeKluczy.set(k.id, r);
            return h('tr', h('td', r.lampa), h('td', r.tytul, r.opis), h('td', { style: 'text-align:right;white-space:nowrap' }, r.przyciski));
          }));
        }
        for (const k of s.klucze) {
          const r = wierszeKluczy.get(k.id);
          if (!r) continue;
          const [tlo, kolor, opis] = LAMPA[k.stan] || LAMPA.hangar;
          if (r.lampa.dataset.tlo !== tlo) { r.lampa.dataset.tlo = tlo; r.lampa.style.background = tlo; r.lampa.style.color = kolor; }
          ustaw(r.lampa, k.stan === 'hangar' && k.start_za_s != null ? `start ${mmss(k.start_za_s)}` : opis);
          ustaw(r.tytul, `${k.strona} ${k.nr} · ${k.maszyna}`);
          ustaw(r.opis, `${RANGA[k.ranga] || k.ranga} · ${k.rozkaz_nazwa || k.rozkaz} · akcje ${k.akcje}`
            + (k.figura ? ` · ${k.figura}` : '') + (k.przygotowanie ? ` · przygotowanie: ${k.przygotowanie.nazwa} za ${k.przygotowanie.dziala_za_s} s` : ''));
          const moje = !k.ai && trwa;
          const podpisPrzyciskow = `${moje}|${k.stan}|${k.start_za_s == null}`;
          if (podpisPrzyciskow === r.podpis) continue;
          r.podpis = podpisPrzyciskow;
          const przyciski = [];
          if (moje && ['w_locie', 'powrot'].includes(k.stan)) przyciski.push(h('button.przycisk.drugi.maly', { onclick: () => rozkaz({ klucz_id: k.id, kod: wyborRozkazu.value }) }, 'Rozkaz'));
          if (moje && k.stan === 'w_locie') przyciski.push(h('button.przycisk.drugi.maly', { onclick: () => rozkaz({ klucz_id: k.id, kod: wyborFigury.value }) }, 'Figura'));
          if (moje && k.stan === 'hangar' && k.start_za_s == null) przyciski.push(h('button.przycisk.drugi.maly', { onclick: () => rozkaz({ klucz_id: k.id, kod: 'start' }) }, 'Start'));
          wyczysc(r.przyciski).append(...przyciski);
        }
      }

      // Zdarzenia: lista od nowa tylko, gdy doszło nowe.
      let podpisZdarzen = null;
      function rysujZdarzenia(s) {
        const podpis = `${s.zdarzenia.length}|${JSON.stringify(s.zdarzenia[0] || null)}`;
        if (podpis === podpisZdarzen) return;
        podpisZdarzen = podpis;
        wyczysc(zdarzenia).append(panel('ZDARZENIA', s.zdarzenia.length
          ? h('table.tabela', s.zdarzenia.map((z) => h('tr', h('td.slaby', { style: 'width:60px' }, mmss(z.tik)), h('td', z.opis))))
          : h('div.slaby.maly-tekst', 'Jeszcze nic się nie wydarzyło.')));
      }

      function rysuj(s) {
        s._odebrano = Date.now(); // chwila odczytu — konsole przewidują ruch od niej
        ostatni = s;
        zapiszSlady(stanKonsol, s);
        zapiszZwroty(stanKonsol, s);
        const st = s.stanowiska || { pelny: true, moje: [] };
        if (!st.pelny && !st.moje.includes(widok)) widok = st.moje[0] || null;
        if (kiosk && !st.pelny) widok = st.moje[0] || null;
        if (mostek && st.pelny && !widok) widok = klasaISD(st.okret?.profil || s.jednostki?.[0]?.profil) ? OBCHOD_ISD[0] : KONSOLE[0];
        // Gracz ze stanowiskiem widzi tylko swój pulpit: bez nagłówka symulacji, zakładki tylko przy kilku pulpitach.
        naglowek.hidden = !st.pelny;
        zakladki.hidden = kiosk || (!st.pelny && st.moje.length < 2);
        if (!st.pelny && ['zakonczona', 'anulowana'].includes(s.status)) {
          wyczysc(konsolaEl).append(panel('SYMULACJA ZAKOŃCZONA', h('p.maly-tekst', 'Stanowisko zwolnione. Za chwilę powrót na pulpit.')));
          konsolaEl.hidden = false;
          if (kiosk && !powrotKioskZaplanowany) { powrotKioskZaplanowany = true; setTimeout(() => ctx.pulpit?.(), 5000); }
          return;
        }
        if (kiosk && !st.pelny && !st.moje.length) {
          wyczysc(konsolaEl).append(panel('STANOWISKO ZABLOKOWANE', h('p.maly-tekst', 'Kapitan zwolnił przydział. Wracam do HOLOLINK.')));
          konsolaEl.hidden = false;
          if (!powrotKioskZaplanowany) { powrotKioskZaplanowany = true; setTimeout(() => ctx.pulpit?.(), 1200); }
          return;
        }
        rysujZakladki();
        rysujKonsole();
        rysujStanowiska();
        if (mostek) {
          if (podpisNaglowka !== s.nazwa) podpisNaglowka = s.nazwa, wyczysc(naglowek).append(panel(s.nazwa.toUpperCase(), h('p.slaby.maly-tekst',
            'Okręt w spoczynku, bez symulacji: pulpity pokazują okręt (osłony na domyślnych Hz, hangar pełny), rozkazy nie mają skutku.')));
          naglowek.hidden = false;
          if (!st.pelny && !st.moje.length) wyczysc(konsolaEl).append(panel('STANOWISKO', h('p.maly-tekst', 'Nie masz już stanowiska na tym mostku.')));
          return;
        }
        const trwa = s.status === 'aktywna' && !s.pauza;
        if (audioOsłonWlaczone) {
          const generatory = trwa ? wlasna(s).generatory : [];
          if (trwa) audio.ostrzal(s.ostrzal, s.tik, wlasna(s).nr_jednostki);
          audio.ustawGeneratory(generatory).catch((err) => {
            audioOsłonWlaczone = false;
            przyciskAudio.textContent = 'WŁĄCZ DŹWIĘKI WALKI';
            wyczysc(komunikat).append(h('div.komunikat.blad', `Dźwięk walki został zatrzymany: ${err.message || err}`));
          });
        }
        rysujNaglowek(s);
        rysujRadar(s);
        // osłony: wybór Hz (stopnie natywne naszego okrętu)
        const nasz = wlasna(s);
        if (!wyborHz.options.length && nasz) {
          wyborHz.append(...nasz.stopnie.map((x) => h('option', { value: x, selected: x === 1800 }, `${x} Hz`)));
        }
        rysujOkrety(s, trwa);
        // klucze
        if (!wyborFigury.options.length) {
          wyborFigury.append(...s.figury.filter((f) => f.grupa !== 'rozkaz_klucza').map((f) =>
            h('option', { value: f.kod }, `${f.nazwa} (${f.przygotowanie_s} s${f.ranga_min === 'as' ? ', tylko as' : ''})`)));
          wyborRozkazu.append(...s.figury.filter((f) => f.grupa === 'rozkaz_klucza' && f.kod !== 'start').map((f) =>
            h('option', { value: f.kod, selected: f.kod === 'ochrona' }, `${f.nazwa} (${f.przygotowanie_s} s)`)));
        }
        rysujKlucze(s, trwa);
        rysujZdarzenia(s);
        if (Array.isArray(s.xp)) pokazXp(s.xp);
        ruszKlatki();
      }

      // Odpytywanie bez nakładania: następne zapytanie dopiero po odpowiedzi (co ok. 1 s); błąd sieci — ponowienie po 3 s.
      // W ukrytej karcie co 5 s (dźwięk walki dalej idzie), po powrocie do karty od razu.
      let wToku = false;
      async function odswiez() {
        if (koniec || wToku) return;
        wToku = true;
        const t0 = Date.now();
        let nastepne = document.hidden ? 5000 : 1000;
        try {
          const { stan } = mostek ? await api('mostek_stan', undefined, { okret: mostek }) : await api('bitwa_stan', undefined, { id });
          if (mostek) nastepne = document.hidden ? 10000 : 3000; // mostek bez symulacji: ruch prawdziwego okrętu (lot ręczny) i przydziały
          rysuj(stan);
          if (['zakonczona', 'anulowana'].includes(stan.status)) nastepne = null;
          else if (komunikat.querySelector('.blad-sieci')) wyczysc(komunikat);
        } catch (e) {
          if (e.kod === 403 || e.kod === 404) { wyczysc(komunikat).append(blad(e)); nastepne = null; }
          else { wyczysc(komunikat).append(h('div.komunikat.blad.blad-sieci', `${e.message} Ponawiam…`)); nastepne = 3000; }
        } finally {
          wToku = false;
        }
        zatrzymaj();
        if (nastepne !== null && !koniec) zegar = setTimeout(odswiez, Math.max(0, odstep(nastepne) - (Date.now() - t0)));
      }

      przeglad.append(...(mostek ? [] : [stanowiskaEl]), panel('RADAR', radar), okrety, klucze, zdarzenia);
      if (kiosk) tresc.classList.add('panel-stanowiska');
      wyczysc(tresc).append(naglowek, zakladki, komunikat, ...(kiosk ? [] : [panelAudio]), konsolaEl,
        ...(mostek ? [stanowiskaEl] : []), przeglad, wynikXp);
      poPowrocieDoKarty = () => { odswiez(); ruszKlatki(); };
      odswiez();
    }
    // Powrót do ukrytej karty: od razu świeży odczyt i ruch radaru (otwarta symulacja ustawia, co zrobić).
    let poPowrocieDoKarty = null;
    const naWidocznosc = () => { if (!document.hidden && !koniec) poPowrocieDoKarty?.(); };
    document.addEventListener('visibilitychange', naWidocznosc);

    w.append(tresc);
    if (ctx.parametr?.bitwa) otworzSymulacje(Number(ctx.parametr.bitwa));
    else lista();
    return () => { koniec = true; zatrzymaj(); document.removeEventListener('visibilitychange', naWidocznosc); oprawaSym?.zniszcz(); audio.zniszcz(); w.classList.remove('widok-mostka-stanowisko'); };
  },
};
