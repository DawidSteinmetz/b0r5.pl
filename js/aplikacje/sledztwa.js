// Droid śledczy: konsola operatora droida detektywistycznego (konto wpisane w sledztwo_detektywi; MG nadaje rolę
// w zakładce Konta). Przygodówka z widokiem z góry: piętro budynku jako scena (sledztwa_scena.js) na cały ekran, droid
// prowadzony klikiem albo WASD. U góry jedna linia: gdzie jest droid i przyciski Notatnik, Teczka, Mapa, Dziennik; na dole
// słowa droida i akcje w miejscu. Start sprawy: odprawa u przełożonego (sledztwo_odprawa). Podłączenie do komputera
// otwiera jego ekran na całą przestrzeń. Projekt: narzedzia/sledztwa/PROJEKT.md. API: api/sledztwa.php. Gracz nigdy
// nie dostaje prawdy o sprawie ani informacji, który lokal jest fabularny.

import { h, wyczysc, czasGry, terazMs, terazS, terazData } from '../rdzen/narzedzia.js';
import { api } from '../rdzen/api.js';
import { utworzScene, rysujPortret } from './sledztwa_scena.js';

const STAN = {
  losowanie: 'Biuro przyjmuje zgłoszenie…',
  pisanie: 'Biuro kompletuje akta sprawy.',
  trwa: 'Śledztwo w toku.',
  porzucone: 'Sprawa porzucona.',
  wznowienie_prosba: 'Prośba o wznowienie czeka na decyzję.',
  rozwiazane: 'Sprawa zamknięta.',
  blad: 'Akta sprawy uszkodzone — biuro je odtwarza.',
};
const KTO = { droid: 'Droid', gracz: 'Ty', system: 'Biuro', npc: 'Rozmówca' };
const RODZAJ_P = { datapad: 'datapad', stanowisko: 'stanowisko pracy', terminal: 'terminal', kostka: 'kostka danych', dokument: 'dokument', osobisty: 'przedmiot osobisty' };
const PODEJSCIA = [['oszustwo', 'Blef (Oszustwo)'], ['urok', 'Urok'], ['zastraszanie', 'Zastraszanie']];

// Daty zawsze w formacie gry: DD|MM|RR GG:MM (rok gry = rok realny − 2010) — czasGry() z gry głównej.
const zUtc = (t) => new Date(String(t).replace(' ', 'T') + 'Z');
const data = (t) => (t ? czasGry(zUtc(t)) : '');
const godz = (t) => (t ? zUtc(t).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }) : '');
const czas = (s) => { s = Math.max(0, Math.round(s)); const g = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return g ? `${g} h ${m} min` : m ? `${m} min ${String(r).padStart(2, '0')} s` : `${r} s`; };
const lokalTxt = (p) => (p === 'korytarz' ? 'korytarz' : `lokal ${p}`);

// SVG: h() tworzy tylko elementy HTML.
const NS = 'http://www.w3.org/2000/svg';
function s(tag, atr = {}, ...dzieci) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(atr)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v);
  }
  for (const d of dzieci.flat()) if (d !== null && d !== undefined && d !== false) el.append(d instanceof Node ? d : document.createTextNode(String(d)));
  return el;
}

// Geometria planu (jednostki skanu; pokój = 60 j.).
const P = 100, GLEB = 110, KOR = 44, WINDA = 44;
const ZASIEG_TERMINALA = 18;
// Podejścia w rozmowie (jak SLEDZTWO_PODEJSCIA_ROZMOWY w api/sledztwa.php): [klucz, napis, opis testu].
const PODEJSCIA_R = [
  ['grozba', 'Groźba', 'Zastraszanie: Wola droida przeciw Woli i Dyscyplinie rozmówcy'],
  ['negocjacje', 'Negocjacje', 'Wymiana: Prezencja i Negocjacje przeciw Prezencji i Negocjacjom'],
  ['urok', 'Urok', 'Zjednanie: Prezencja i Urok przeciw Prezencji i Opanowaniu'],
  ['blef', 'Blef', 'Oszustwo: Spryt przeciw Intelektowi i Czujności (mało rozgarniętych łatwo nabrać)'],
  ['autorytet', 'Autorytet', 'Przywództwo: powołanie się na biuro; Prezencja przeciw Woli i Dyscyplinie'],
]; // jak SLEDZTWO_ZASIEG_TERMINALA w api/sledztwa.php

const przycisk = (napis, akcja, klasa = '.drugi.maly', atr = {}) => {
  const b = h(`button.przycisk${klasa}`, atr, napis);
  b.onclick = akcja;
  return b;
};

export default {
  id: 'sledztwa',
  nazwa: 'Droid śledczy',
  ikona: '<circle cx="20" cy="20" r="11"/><path d="M28 28l12 12"/><path d="M15 17h10M15 23h6"/>',
  // Ikona tylko dla detektywów (stan.detektyw ustawia pulpit po zapytaniu sledztwo_moje).
  dostep: (stan) => !!stan.detektyw,

  uruchom(w) {
    w.classList.add('widok-mapa');
    const korzen = h('div', { style: 'position:absolute;inset:0;display:flex;flex-direction:column;background:var(--tlo);color:var(--tekst)' });
    // Górny pasek: jedna linia — gdzie jest droid i cztery przyciski (Notatnik, Teczka, Mapa, Dziennik).
    const gora = h('div', { style: 'display:flex;align-items:center;gap:12px;padding:6px 12px;border-bottom:1px solid var(--linia);'
      + 'background:var(--panel-mocny);flex:none;min-height:38px' });
    const obszar = h('div', { style: 'flex:1;position:relative;overflow:hidden;min-height:0' });
    const planBox = h('div', { style: 'position:absolute;inset:0' });
    const postepBox = h('div', { style: 'position:absolute;left:12px;top:10px;pointer-events:none;z-index:1' });
    const komunikat = h('div', { style: 'position:absolute;left:50%;transform:translateX(-50%);top:36px;width:min(640px,90%);z-index:3' });
    const szuflada = h('div', { style: 'position:absolute;top:0;right:0;bottom:0;width:min(460px,94%);overflow-y:auto;padding:12px 14px;'
      + 'background:var(--panel-mocny);border-left:1px solid var(--linia-mocna);z-index:2', hidden: true });
    const dol = h('div', { style: 'padding:6px 12px;border-top:1px solid var(--linia);background:var(--panel-mocny);font-size:13px' });
    const komputerBox = h('div', { style: 'position:absolute;inset:0;z-index:10', hidden: true });
    obszar.append(planBox, postepBox, komunikat, szuflada);
    korzen.append(gora, obszar, dol, komputerBox);
    w.append(korzen);

    let moje = null, d = null, zakladka = 'skan', escK = null;
    let zegar = null, zegarSkanu = null, licznik = null, koniec = false, maSprawe = false;
    // zamiar: co zrobić po dotarciu (np. podłączyć się do terminala); animacja trasy; raport przeszukania lokalu.
    let zamiar = null, animacja = null, koniecDrogi = 0, calaDroga = 1, raport = null;
    let monitoring = null, monitoringT = 0, monitoringBlad = '';      // ostatnia analiza monitoringu (api: sledztwo_monitoring)
    async function monitor(poziom = 0) {
      clearTimeout(monitoringT);
      try { monitoring = (await api('sledztwo_monitoring', poziom ? { poziom } : {})).analiza; }
      catch (e) { monitoringBlad = e.message || String(e); }
      if (zakladka === 'monitoring') rysujSzuflade();
      rysujGore();
      rysujDol();
      if (monitoring?.trwa) monitoringT = setTimeout(() => monitor(), monitoring.pierwszy_za_s > 0 ? monitoring.pierwszy_za_s * 1000 + 300 : 5000);
    }
    const panel = (tytul, ...dzieci) => h('div.panel', h('h2', tytul), ...dzieci);
    // Figuranci (api: figuranci w skanie): imiona osób sprawy w tablecie oznaczone kolorem wg stosunku do poszukiwanego.
    const KAT_FIG = {
      // [kolor napisu, tło podkreślenia, opis]: każde imię na kolorowym tle, jak plakietka.
      sprawa: ['#fff', '#d42a2a', 'sprawa: poszukiwany albo denat'], przychylny: ['#062', '#4fe08a', 'przychylny poszukiwanemu'],
      niezalezny: ['#3a2a00', '#ffd84d', 'niezależny'], wrogi: ['#0b0b0b', '#c8c8c8', 'wrogi wobec poszukiwanego'],
    };
    let wzorFig = null, wzorFigZ = '';
    function oznaczImiona(el) {
      const znani = (d?.figuranci || []).filter((f) => f.znany && f.imie);
      const klucz = znani.map((f) => f.id + f.kat).join(',');
      if (!znani.length || !el) return;
      if (klucz !== wzorFigZ) {
        // Pełne imię i nazwisko przed samym imieniem; samo imię tylko od 3 liter.
        const naz = [];
        for (const f of znani) { naz.push([f.imie, f]); if (f.krotko && f.krotko.length >= 3 && f.krotko !== f.imie && znani.filter((g) => g.krotko === f.krotko).length === 1) naz.push([f.krotko, f]); }
        naz.sort((a, b) => b[0].length - a[0].length);
        const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        wzorFig = { re: new RegExp(`(^|[^\\p{L}])(${naz.map(([n]) => esc(n)).join('|')})(\\p{L}{0,3})(?![\\p{L}])`, 'gu'), mapa: new Map(naz) };
        wzorFigZ = klucz;
      }
      const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => n.parentElement?.closest('input,textarea,button,select,.fig')
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
      const wezly = [];
      while (tw.nextNode()) if (wzorFig.re.test(tw.currentNode.nodeValue)) { wezly.push(tw.currentNode); wzorFig.re.lastIndex = 0; } else wzorFig.re.lastIndex = 0;
      for (const n of wezly) {
        const frag = document.createDocumentFragment();
        let ost = 0;
        const t = n.nodeValue;
        t.replace(wzorFig.re, (m, przed, imie, kon, poz) => {   // kon: końcówka odmiany (Bella, Oczkinsa)
          const f = wzorFig.mapa.get(imie);
          const [kol, tlo] = KAT_FIG[f.kat] || KAT_FIG.niezalezny;
          frag.append(t.slice(ost, poz + przed.length),
            h('span.fig', { style: `color:${kol};background:${tlo};font-weight:700;padding:0 2px;border-radius:2px`, title: `${f.imie} · ${f.rola}` }, imie + kon));
          ost = poz + m.length;
          return m;
        });
        frag.append(t.slice(ost));
        n.replaceWith(frag);
      }
    }
    function panelFigurantow() {
      const fig = d?.figuranci || [];
      if (!fig.length) return null;
      const znani = fig.filter((f) => f.znany), obcy = fig.filter((f) => !f.znany);
      return panel('FIGURANCI',
        h('div.maly-tekst', { style: 'display:flex;flex-wrap:wrap;gap:4px 12px;margin-bottom:6px' }, Object.values(KAT_FIG).map(([kol, tlo, opis]) =>
          h('span', h('span', { style: `display:inline-block;width:10px;height:10px;margin-right:4px;background:${tlo};border:1px solid ${tlo}` }), opis))),
        znani.map((f) => h('div', { style: 'margin:3px 0' }, h('span.fig', { style: `color:${KAT_FIG[f.kat]?.[0]};background:${KAT_FIG[f.kat]?.[1]};font-weight:700;padding:0 2px` }, f.imie),
          h('span.slaby', ` · ${f.rola}`))),
        obcy.length ? h('p.maly-tekst', { style: 'margin-top:6px;opacity:.8' }, `Jeszcze ${obcy.length} ${obcy.length === 1 ? 'osoba' : obcy.length < 5 ? 'osoby' : 'osób'} bez imienia. Kamera i rozmowy opisują je z wyglądu, np. „${obcy[0].opis}”.`) : null);
    }
    const blad = (e) => h('div.komunikat.blad', e.message || String(e));
    const ok = (t) => h('div.komunikat.ok', t);
    const wiersz = (etykieta, wartosc) => h('tr', h('td.slaby', etykieta), h('td', wartosc ?? '—'));
    const pokaz = (el) => { wyczysc(komunikat).append(el); setTimeout(() => { if (komunikat.firstChild === el) wyczysc(komunikat); }, 9000); };
    const zawolaj = async (akcja, dane, sukces) => {
      try { const r = await api(akcja, dane); if (sukces) pokaz(ok(typeof sukces === 'function' ? sukces(r) : sukces)); await skanuj(); odswiez(); return r; }
      catch (e) { pokaz(blad(e)); return null; }
    };

    // ---------- ruch ----------

    async function idz(lokalizacja_id, poziom, pokoj, punkt = null) {
      try {
        await api('sledztwo_idz', { lokalizacja_id, poziom, pokoj, ...(punkt || {}) });
        raport = null;
        wyczysc(komunikat);
        await skanuj();
        odswiez();
      } catch (e) { pokaz(blad(e)); }
    }

    // ---------- plan piętra ----------
    const odl = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

    // Terminal: blisko — podłączenie; daleko — droid podchodzi, a po dotarciu ekran otwiera się sam.
    function terminal(etykieta) {
      const t = d?.plan?.terminale?.[etykieta];
      const { droid } = d;
      if (!t) return otworzKomputer({ terminal: etykieta });
      if (droid.stan !== 'w_drodze' && droid.pokoj === t.pokoj && odl(droid, t) <= ZASIEG_TERMINALA) return otworzKomputer({ terminal: etykieta });
      zamiar = { terminal: etykieta };
      idz(d.plan.budynek_id, d.plan.poziom, t.pokoj, { x: t.podejscie_x, y: t.podejscie_y });
    }

    // Winda: wybór poziomu (parter / góra budynku albo dowolny numer).
    // Winda: droid najpierw do niej wchodzi; dopiero w środku panel boczny pokazuje listę pięter.
    const WINDA_XY = { x: -WINDA / 2, y: GLEB + KOR / 2 };
    const wWindzie = () => d && d.droid.stan !== 'w_drodze' && d.droid.pokoj === 'korytarz' && d.droid.x < 0;
    // Etap drogi na inne piętro: 'idzie' (do windy) albo 'jedzie' (winda w ruchu); null — droid nie jedzie windą.
    const postepDrogi = () => 1 - Math.max(0, (koniecDrogi - terazMs()) / 1000) / Math.max(1, calaDroga);
    function jazdaWindy() {
      if (!d || d.droid.stan !== 'w_drodze' || !d.droid.cel) return null;
      const inne = d.droid.cel.poziom !== d.plan.poziom || d.droid.cel.budynek_id !== d.plan.budynek_id;
      if (!inne) return null;
      return postepDrogi() >= (d.droid.trasa?.do ?? 0) ? 'jedzie' : 'idzie';
    }

    function winda() {
      if (jazdaWindy() === 'jedzie') { zakladka = 'winda'; rysujSzuflade(); return; }
      if (wWindzie()) { zakladka = 'winda'; rysujSzuflade(); rysujGore(); return; }
      zamiar = { winda: true };
      idz(d.plan.budynek_id, d.plan.poziom, 'korytarz', WINDA_XY);
    }

    function zakladkaWinda() {
      const { plan, poziom_max } = d;
      const jedz = (p) => { p = Number(p); if (p >= 1 && p <= poziom_max && p !== plan.poziom) { zamiar = { winda: true }; idz(plan.budynek_id, p, 'korytarz', WINDA_XY); } };
      const pietra = [];
      for (let p = plan.gora; p >= plan.parter; p--) pietra.push(p);
      const nr = h('input', { type: 'number', min: 1, max: poziom_max, placeholder: 'np. 2', style: 'width:80px' });
      nr.onkeydown = (e) => { if (e.key === 'Enter') jedz(nr.value); };
      return panel(`WINDA · ${plan.budynek}`,
        h('p.maly-tekst', `Droid w windzie, poziom ${plan.poziom}. Wybierz piętro — droid wysiądzie przy windzie na wybranym poziomie.`),
        h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(52px,1fr));gap:4px;margin:8px 0' },
          pietra.map((p) => {
            const opis = p === plan.parter ? 'P' : p === plan.gora ? 'G' : '';
            return przycisk(`${p}${opis ? ` ${opis}` : ''}`, () => jedz(p), p === plan.poziom ? '.maly' : '.drugi.maly',
              { disabled: p === plan.poziom, title: p === plan.parter ? 'Parter' : p === plan.gora ? 'Najwyższy poziom budynku' : `Poziom ${p}` });
          })),
        h('div', { style: 'display:flex;gap:6px;align-items:center;flex-wrap:wrap' },
          h('span.slaby', 'Poziom techniczny (poza zakresem budynku):'), nr, przycisk('Jedź', () => jedz(nr.value))),
        h('div', { style: 'margin-top:10px' }, przycisk('Wyjdź z windy na korytarz', () => {
          zakladka = 'skan'; idz(plan.budynek_id, plan.poziom, 'korytarz', { x: 12, y: GLEB + KOR / 2 });
        })));
    }

    // Położenie droida w drodze: wzdłuż trasy (przez drzwi i korytarz), proporcjonalnie do czasu.
    function polozenieWDrodze() {
      const { droid } = d;
      const tr = droid.trasa;
      if (!tr || !tr.punkty?.length) return null;
      const postep = 1 - Math.max(0, (koniecDrogi - terazMs()) / 1000) / Math.max(1, calaDroga);
      // Odcinek widoczny na tym piętrze: od → do (ułamki całej drogi). Przed nim (piętro celu) — droid wysiada z windy;
      // po nim: na tym samym piętrze — punkt docelowy, na inne piętro — droid w windzie, dopóki jedzie.
      const od = tr.od ?? 0;
      if (postep < od) return { ...WINDA_XY };
      if (postep >= tr.do) { if (tr.do < 1) return { ...WINDA_XY }; const o = tr.punkty[tr.punkty.length - 1]; return { x: o[0], y: o[1] }; }
      const pkt = tr.punkty;
      const dl = [0];
      for (let i = 1; i < pkt.length; i++) dl.push(dl[i - 1] + Math.hypot(pkt[i][0] - pkt[i - 1][0], pkt[i][1] - pkt[i - 1][1]));
      const cel = (dl[dl.length - 1] * (postep - od)) / Math.max(0.0001, tr.do - od);
      for (let i = 1; i < pkt.length; i++) {
        if (dl[i] >= cel) {
          const u = (cel - dl[i - 1]) / Math.max(0.0001, dl[i] - dl[i - 1]);
          return { x: pkt[i - 1][0] + (pkt[i][0] - pkt[i - 1][0]) * u, y: pkt[i - 1][1] + (pkt[i][1] - pkt[i - 1][1]) * u };
        }
      }
      return { x: pkt[pkt.length - 1][0], y: pkt[pkt.length - 1][1] };
    }

    // W czasie jazdy windą piętro znika: widać tylko szyb, kabinę z droidem i licznik poziomów.
    function widokSzybu() {
      const { plan, droid } = d;
      const z = plan.poziom, na = droid.cel.poziom, start = droid.trasa?.do ?? 0, koniecJazdy = droid.trasa?.wysiada ?? 1;
      const W = 120, H = 260;
      const kabina = s('g', {},
        s('rect', { x: W / 2 - 22, y: -18, width: 44, height: 36, fill: 'currentColor', 'fill-opacity': 0.08, stroke: 'currentColor', 'stroke-width': 1.2 }),
        s('circle', { cx: W / 2, cy: 0, r: 6, fill: 'none', stroke: 'var(--ok)', 'stroke-width': 1.5 }),
        s('circle', { cx: W / 2, cy: 0, r: 2, fill: 'var(--ok)' }));
      const licznik = s('text', { x: W / 2, y: -34, 'text-anchor': 'middle', 'font-size': 14, fill: 'var(--ok)' }, String(z));
      const svg = s('svg', { viewBox: `-60 -40 ${W + 120} ${H + 80}`, width: '100%', height: '100%', preserveAspectRatio: 'xMidYMid meet',
        style: 'display:block;color:var(--akcent);font-family:var(--czcionka)' },
        s('rect', { x: W / 2 - 30, y: 0, width: 60, height: H, fill: 'none', stroke: 'currentColor', 'stroke-opacity': 0.5, 'stroke-dasharray': '3 3' }),
        s('text', { x: W / 2 + 40, y: 8, 'font-size': 9, fill: 'currentColor', 'fill-opacity': 0.7 }, `poziom ${Math.max(z, na)}`),
        s('text', { x: W / 2 + 40, y: H, 'font-size': 9, fill: 'currentColor', 'fill-opacity': 0.7 }, `poziom ${Math.min(z, na)}`),
        s('text', { x: W / 2, y: H + 30, 'text-anchor': 'middle', 'font-size': 10, fill: 'currentColor' },
          `WINDA · ${plan.budynek} · ${z} → ${na}${droid.cel.budynek_id !== plan.budynek_id ? ` · ${droid.cel.budynek}` : ''}`),
        kabina, licznik);
      const ustaw = () => {
        const u = Math.min(1, Math.max(0, (postepDrogi() - start) / Math.max(0.0001, koniecJazdy - start)));
        const poziomTeraz = Math.round(z + (na - z) * u);
        const gora = Math.max(z, na), dol = Math.min(z, na);
        const y = gora === dol ? H / 2 : ((gora - poziomTeraz) / (gora - dol)) * H;
        kabina.setAttribute('transform', `translate(0 ${y.toFixed(1)})`);
        licznik.setAttribute('y', (y - 26).toFixed(1));
        licznik.textContent = String(poziomTeraz);
      };
      ustaw();
      clearInterval(animacja);
      animacja = setInterval(() => { if (!svg.isConnected) clearInterval(animacja); else ustaw(); }, 100);
      return svg;
    }

    // Droga między budynkami (odcinki: winda / chodnik / mostek): bieżący odcinek wg czasu od wyjścia.
    function odcinekDrogi() {
      const dr = d?.droid?.droga;
      if (!dr) return null;
      const s = postepDrogi() * calaDroga;
      const i = dr.odcinki.findIndex((o) => s >= o.od && s < o.do);
      return i < 0 ? null : { i, o: dr.odcinki[i], u: Math.min(1, Math.max(0, (s - dr.odcinki[i].od) / Math.max(0.001, dr.odcinki[i].do - dr.odcinki[i].od))) };
    }

    function widokDrogi() {
      const dr = d.droid.droga;
      const akt = odcinekDrogi();
      const o = akt?.o;
      const W = 640, H = 200;
      const svg = s('svg', { viewBox: `-30 -40 ${W + 60} ${H + 90}`, width: '100%', height: '100%', preserveAspectRatio: 'xMidYMid meet',
        style: 'display:block;color:var(--akcent);font-family:var(--czcionka)' });
      const droidZn = s('g', {}, s('circle', { r: 7, fill: 'none', stroke: 'var(--ok)', 'stroke-width': 1.5 }), s('circle', { r: 2, fill: 'var(--ok)' }));
      const licznik = s('text', { 'text-anchor': 'middle', 'font-size': 14, fill: 'var(--ok)' }, '');
      if (!o || o.typ === 'winda') {
        // Szyb windy: kabina z licznikiem poziomów.
        const z = o ? o.z : d.plan.poziom, na = o ? o.na : d.droid.cel.poziom;
        svg.append(s('rect', { x: W / 2 - 30, y: 0, width: 60, height: H, fill: 'none', stroke: 'currentColor', 'stroke-opacity': 0.5, 'stroke-dasharray': '3 3' }),
          s('text', { x: W / 2 + 40, y: 8, 'font-size': 9, fill: 'currentColor', 'fill-opacity': 0.7 }, `poziom ${Math.max(z, na)}`),
          s('text', { x: W / 2 + 40, y: H, 'font-size': 9, fill: 'currentColor', 'fill-opacity': 0.7 }, `poziom ${Math.min(z, na)}`),
          s('text', { x: W / 2, y: H + 30, 'text-anchor': 'middle', 'font-size': 11, fill: 'currentColor' }, `WINDA · ${o?.budynek || d.plan.budynek} · ${z} → ${na}`),
          droidZn, licznik);
        const ustaw = () => {
          const a = odcinekDrogi();
          const u = a ? a.u : 0;
          const teraz = Math.round(z + (na - z) * u), gora = Math.max(z, na), dol = Math.min(z, na);
          const y = gora === dol ? H / 2 : ((gora - teraz) / (gora - dol)) * H;
          droidZn.setAttribute('transform', `translate(${W / 2} ${y.toFixed(1)})`);
          licznik.setAttribute('x', W / 2); licznik.setAttribute('y', (y - 14).toFixed(1)); licznik.textContent = String(teraz);
          return a ? a.i : -1;
        };
        return animujDroge(svg, ustaw);
      }
      // Chodnik albo mostek: pas z mijanymi lokalami (u góry) i ludźmi (u dołu); droid idzie od lewej do prawej.
      const Y = H / 2;
      svg.append(s('text', { x: W / 2, y: -20, 'text-anchor': 'middle', 'font-size': 12, fill: 'currentColor' },
        o.typ === 'mostek' ? `MOSTEK · poziom ${o.poziom} · ${o.z} → ${o.do_b} · ${o.dlugosc_m} m` : `CHODNIK · ${o.z} → ${o.do_b} · ${o.dlugosc_m} m`),
        s('line', { x1: 0, y1: Y, x2: W, y2: Y, stroke: 'currentColor', 'stroke-width': o.typ === 'mostek' ? 6 : 2, 'stroke-opacity': 0.5 }),
        s('text', { x: 0, y: Y + 28, 'font-size': 9, fill: 'currentColor' }, o.z), s('text', { x: W, y: Y + 28, 'text-anchor': 'end', 'font-size': 9, fill: 'currentColor' }, o.do_b));
      if (o.typ === 'chodnik') {
        (dr.miejsca || []).forEach((m, i) => {
          const x = m.u * W;
          const y0 = Y - 30 - (i % 3) * 22;
          svg.append(s('g', {}, s('title', {}, `${m.budynek} — ${m.rodzaj} ${m.nr} (poziom ${m.poziom})`),
            s('rect', { x: x - 3, y: y0, width: 6, height: 6, fill: 'var(--akcent-2)' }),
            s('line', { x1: x, y1: y0 + 6, x2: x, y2: Y, stroke: 'var(--akcent-2)', 'stroke-opacity': 0.3 }),
            s('text', { x: x + 6, y: y0 + 6, 'font-size': 8, fill: 'var(--akcent-2)' }, `${m.rodzaj} ${m.nr}`)));
        });
      }
      (dr.ludzie || []).forEach((l, i) => svg.append(s('g', {}, s('title', {}, `${l.gatunek}, ${l.wyglad}${l.przy ? ` (przy ${l.przy})` : ''}`),
        s('circle', { cx: l.u * W, cy: Y + 12 + (i % 3) * 8, r: 3, fill: 'var(--akcent-2)' }))));
      svg.append(droidZn);
      const ustaw = () => {
        const a = odcinekDrogi();
        droidZn.setAttribute('transform', `translate(${((a && a.o === o ? a.u : 1) * W).toFixed(1)} ${Y})`);
        return a ? a.i : -1;
      };
      return animujDroge(svg, ustaw);
    }

    // Animacja widoku drogi; zmiana odcinka — przerysowanie (szyb ↔ chodnik / mostek).
    function animujDroge(svg, ustaw) {
      const start = ustaw();
      clearInterval(animacja);
      animacja = setInterval(() => {
        if (!svg.isConnected) { clearInterval(animacja); return; }
        if (ustaw() !== start) wyczysc(planBox).append(planPietra());
      }, 100);
      return svg;
    }

    // Scena piętra (sledztwa_scena.js): widok z góry pod kątem, sterowanie droidem klikiem i WASD.
    let scena = null, zegarReczny = null;
    function polozenieDroida() {
      if (!d) return null;
      return d.droid.stan === 'w_drodze' ? polozenieWDrodze() : { x: d.droid.x, y: d.droid.y ?? GLEB + KOR / 2 };
    }
    async function ruchReczny(p) {
      if (!d) return;
      try { await api('sledztwo_idz', { lokalizacja_id: d.plan.budynek_id, poziom: d.plan.poziom, pokoj: 'korytarz', ...p }); raport = null; }
      catch (e) { pokaz(blad(e)); }
      clearTimeout(zegarReczny);
      zegarReczny = setTimeout(() => skanuj(), 1800);
    }
    function planPietra() {
      if (jazdaWindy() === 'jedzie') return d.droid.droga ? widokDrogi() : widokSzybu();
      clearInterval(animacja);
      if (!scena) {
        scena = utworzScene({
          pozycja: polozenieDroida,
          wolno: () => komputerBox.hidden && jazdaWindy() !== 'jedzie',
          klikPunkt: (p) => { zamiar = null; idz(d.plan.budynek_id, d.plan.poziom, 'korytarz', p); },
          klikKontakt: (k) => zacznijRozmowe(k.token),
          klikTerminal: (et) => terminal(et),
          klikWinda: () => winda(),
          ruchReczny,
          zaslona: () => (szuflada.hidden ? 0 : szuflada.offsetWidth),
        });
      }
      scena.ustaw(d);
      return scena.el;
    }

    // ---------- górny pasek: gdzie jest droid i cztery przyciski ----------

    const jednaLinia = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
    const pasekTytul = h('b', { style: `flex:1;min-width:0;${jednaLinia}` });
    const pasekZakladki = h('div', { style: 'display:flex;gap:4px;flex-wrap:nowrap;overflow-x:auto;flex:none;max-width:70%' });
    const ustawTekst = (el, txt) => { if (el.textContent !== txt) { el.textContent = txt; el.title = txt; } };
    const otworz = (k) => { zakladka = zakladka === k ? 'skan' : k; rysujSzuflade(); rysujGore(); };

    function rysujGore() {
      if (!d) { wyczysc(gora); return; }
      if (!gora.firstChild) gora.append(pasekTytul, pasekZakladki);
      const { plan } = d;
      const liczba = (n) => (n ? ` (${n})` : '');
      const zakl = [...(rozmowa ? [['rozmowa', 'Rozmowa']] : []), ['notatnik', 'Notatnik' + liczba(d.tropy_ile)], ['teczka', 'Teczka'],
        ['monitoring', monitoring?.trwa ? `Monitoring ${Math.round(monitoring.postep * 100)}%` : 'Monitoring'], ['mapa', 'Mapa'], ['dziennik', 'Dziennik']];
      ustawTekst(pasekTytul, `${plan.budynek} · poziom ${plan.poziom}`);
      wyczysc(pasekZakladki).append(...zakl.map(([k, n]) =>
        przycisk(n, () => otworz(k), zakladka === k ? '.maly' : '.drugi.maly', { style: 'white-space:nowrap;flex:none' })));
    }

    // Formularz celu (Mapa): budynek rejonu albo namiar, poziom, lokal.
    function formularzCelu() {
      const { plan, budynki, poziom_max } = d;
      const namiary = d.namiary || [];
      const budynek = h('select', { style: 'flex:1;min-width:0' },
        h('optgroup', { label: 'Budynki' }, budynki.length ? budynki.map((b) => h('option', { value: b.id, selected: b.id === plan.budynek_id }, b.nazwa))
          : [h('option', { value: '' }, 'Kompleks')]),
        namiary.length ? h('optgroup', { label: 'Namiary' },
          namiary.map((n) => h('option', { value: `n${n.id}`, title: `Źródło: ${n.skad}` }, `◆ ${n.nazwa}`))) : null);
      const poziom = h('input', { type: 'number', min: 1, max: poziom_max, value: plan.poziom, style: 'width:64px', title: 'Poziom' });
      const lokal = h('input', { placeholder: 'lokal', style: 'width:80px' });
      const namiar = () => (budynek.value.startsWith('n') ? namiary.find((n) => `n${n.id}` === budynek.value) : null);
      budynek.onchange = () => { const n = namiar(); if (n) { poziom.value = n.poziom; lokal.value = n.pokoj; } };
      const jedz = przycisk('Idź', () => {
        const n = namiar();
        zakladka = 'skan';
        if (n) return idz(n.lokalizacja_id, Number(poziom.value) || n.poziom, lokal.value.trim() || n.pokoj);
        idz(budynek.value === '' ? null : Number(budynek.value), Number(poziom.value), lokal.value.trim() || 'korytarz');
      }, '.maly');
      lokal.onkeydown = (e) => { if (e.key === 'Enter') jedz.click(); };
      return panel('DOKĄD', h('div', { style: 'display:flex;gap:6px;align-items:center' }, budynek, poziom, lokal, jedz));
    }

    function rysujPostep() {
      wyczysc(postepBox);
      clearInterval(licznik);
      const { droid } = d;
      if (droid.stan !== 'w_drodze') return;
      const ile = h('b', czas(droid.zostalo_s));
      let zostalo = droid.zostalo_s;
      licznik = setInterval(() => {
        zostalo -= 1;
        ile.textContent = czas(zostalo);
        if (zostalo <= 0) { clearInterval(licznik); skanuj().then(odswiez); }
      }, 1000);
      const inne = droid.cel.poziom !== d.plan.poziom || droid.cel.budynek_id !== d.plan.budynek_id;
      postepBox.append(h('div', { style: 'background:rgba(5,8,10,.8);border:1px solid var(--linia);padding:4px 10px;font-size:13px' },
        inne ? `W drodze: ${droid.cel.budynek}, poziom ${droid.cel.poziom} · ` : 'W drodze · ', ile));
    }

    // Akcje w miejscu: przeszukanie lokalu i nasłuch (wynik w linii droida na dole).
    async function przeszukaj() {
      const pokoj = d.droid.pokoj;
      scena?.gest('kuca', 3500);
      try {
        const r = await api('sledztwo_przeszukaj', {});
        raport = { pokoj, ok: true, tekst: r.znalezione.length ? `Znalazłem: ${r.znalezione.join(', ')}.` : r.udane ? 'Nic tu nie ma.' : 'Niczego nie zauważyłem.' };
      } catch (e) { raport = { pokoj, ok: false, tekst: e.message || String(e) }; }
      await skanuj();
    }
    async function nasluch() {
      const pokoj = d.droid.pokoj;
      scena?.gest('nasluch', 5000);
      try {
        const r = await api('sledztwo_nasluch', {});
        raport = { rodzaj: 'nasluch', pokoj, ok: r.udane, tekst: (r.uslyszane.length ? `Wyłapałem: ${r.uslyszane.join(' | ')}`
          : r.udane ? `Nic o sprawie.${r.plotka ? ` Plotki: ${r.plotka}` : ''}` : 'Gwar, nic wyraźnego.') + (r.zauwazony ? ' Ktoś zauważył, że podsłuchuję!' : '') };
      } catch (e) { raport = { rodzaj: 'nasluch', pokoj, ok: false, tekst: e.message || String(e) }; }
      await skanuj();
    }

    // Dolny pasek: ostatnie słowa droida (albo wynik akcji) i przyciski tego, co można zrobić tutaj.
    function rysujDol() {
      wyczysc(dol);
      if (!d) return;
      const { droid, plan } = d;
      const stoi = droid.stan !== 'w_drodze';
      const wLokalu = stoi && droid.pokoj !== 'korytarz';
      const ostatni = (d.meldunki || []).find((m) => m.kto === 'droid');
      const swiezy = raport && raport.pokoj === droid.pokoj && stoi;
      const mowi = swiezy ? raport.tekst : ostatni ? ostatni.tresc : 'Gotowy. Kliknij, dokąd mam iść, albo prowadź mnie klawiszami WASD.';
      const akcje = [];
      if (wLokalu) akcje.push(przycisk('Przeszukaj', przeszukaj, '.maly', { title: 'Droid przeszukuje lokal (Percepcja).' }));
      if (stoi) akcje.push(przycisk('Podsłuchaj', nasluch, '.drugi.maly', { title: 'Droid łowi strzępy rozmów obecnych tu ludzi. Raz na 10 minut w jednym miejscu.' }));
      akcje.push(przycisk(monitoring?.trwa ? `Monitoring ${Math.round(monitoring.postep * 100)}%` : 'Monitoring', () => { zakladka = 'monitoring'; rysujSzuflade(); rysujGore(); monitor(); }, '.drugi.maly',
        { title: 'Analiza nagrań monitoringu całego obiektu (zgoda lokalnych władz z urzędu).' }));
      const przedm = (d.przedmioty || []).length;
      if (wLokalu && przedm) akcje.push(przycisk(`Przedmioty (${przedm})`, () => otworz('lokal'), '.drugi.maly'));
      const strzezone = stoi && plan.pokoje.some((p) => p.dostep === 'straz' && !p.zamkniete && Math.abs(p.x + (p.szer || 1) * P / 2 - droid.x) <= d.zasieg);
      if (strzezone) akcje.push(przycisk('Strażnik', () => otworz('lokal'), '.drugi.maly', { title: 'Przekonaj strażnika, żeby wpuścił droida.' }));
      dol.append(h('div', { style: 'display:flex;align-items:center;gap:10px;min-height:30px' },
        h('div', { style: `flex:1;min-width:0;${jednaLinia};${swiezy ? `color:var(${raport.ok ? '--ok' : '--zly'})` : ''}`, title: mowi },
          h('b', `${d.oznaczenie || 'DT-4'} › `), mowi),
        h('div', { style: 'display:flex;gap:6px;flex:none' }, ...akcje)));
    }

    // ---------- panel boczny ----------

    function wstep() {
      const { plan, droid, zasieg, nakazy = [] } = d;
      const wZasiegu = (p) => Math.abs(p.x + (p.szer || 1) * P / 2 - droid.x) <= zasieg;
      const strzezone = droid.stan === 'w_drodze' ? [] : plan.pokoje.filter((p) => p.dostep === 'straz' && !p.zamkniete && wZasiegu(p));
      const nakazowe = plan.pokoje.filter((p) => p.dostep === 'nakaz');
      const STAN_N = { wniosek: 'czeka na decyzję', wydany: 'wydany', odrzucony: 'odrzucony' };
      const tenBudynek = nakazy.find((n) => n.lokalizacja_id === plan.budynek_id && n.stan !== 'odrzucony');
      return panel('WSTĘP',
        strzezone.map((p) => h('div', { style: 'margin:6px 0' }, h('div', `Lokal ${p.nr} (${p.rodzaj}) — strzeżony. Przekonaj strażnika:`),
          h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin-top:4px' },
            PODEJSCIA.map(([k, n]) => przycisk(n, () => zawolaj('sledztwo_straz', { pokoj: p.nr, podejscie: k },
              (r) => (r.juz ? 'Droid ma już wstęp — wchodzi.' : `${r.udana ? 'Strażnik wpuszcza droida.' : 'Strażnik odmawia.'} ${r.opis}`))))))),
        nakazowe.length ? h('p.maly-tekst', `Tylko z nakazem: ${nakazowe.map((p) => `${p.nr} (${p.rodzaj})`).join(', ')}.`) : null,
        h('p.maly-tekst', 'Nakazy: ' + (nakazy.length ? nakazy.map((n) => `${n.budynek} — ${STAN_N[n.stan] || n.stan}`).join(' · ') : 'brak') + '.'),
        plan.budynek_id && !tenBudynek ? przycisk(`Wniosek o nakaz: ${plan.budynek}`, () => {
          const uzasadnienie = window.prompt(`Wniosek o nakaz: ${plan.budynek}.\nUzasadnienie dla biura (co najmniej 10 znaków):`);
          if (uzasadnienie) zawolaj('sledztwo_nakaz_wniosek', { lokalizacja_id: plan.budynek_id, uzasadnienie }, 'Wniosek złożony. Decyzja biura pojawi się w dzienniku.');
        }) : null);
    }

    // Monitoring: zdalny wgląd w nagrania całego obiektu na mocy zgody lokalnych władz (bez konsoli i bez wchodzenia za drzwi z nakazem).
    function zakladkaMonitoring() {
      if (!monitoring && !monitoringT) { monitoringT = 1; monitor(); }
      return panel('MONITORING OBIEKTU', h('p.maly-tekst', 'DT-4 łączy się zdalnie z siecią kamer całego obiektu: biuro ma z urzędu zgodę lokalnych władz, więc nie trzeba szukać konsoli ani wchodzić za drzwi z nakazem. Im dłuższa analiza, tym więcej faktów, także występków ludzi.'),
        monitoringBlad ? h('div.komunikat.blad', monitoringBlad) : null,
          h('div', { style: 'margin-top:8px' },
            monitoring?.trwa ? null : h('div.npcR-rzad', h('span', { style: 'opacity:.75;font-size:12px' }, 'Analiza monitoringu:'),
              [[1, 'Powierzchowna · 1 min'], [2, 'Średnia · 3 min'], [3, 'Dokładna · 5 min']].map(([p, n]) => przycisk(n, () => { monitoringBlad = ''; monitor(p); }, '.drugi.maly',
                { title: 'DT-4 przegląda nagrania całego obiektu (ma zgodę lokalnych władz). Im dłużej, tym więcej faktów, także występki ludzi.' }))),
            monitoring ? h('div.komunikat.ok', { style: 'margin-top:6px' },
              h('b', `MONITORING · ANALIZA ${monitoring.nazwa.toUpperCase()} › `),
              monitoring.trwa ? `${Math.round(monitoring.postep * 100)}% · zostało ${czas(monitoring.zostalo_s)}. ` : 'Zakończona. ',
              monitoring.pierwszy_za_s > 0 ? 'Pierwszy raport za chwilę…' : `Wyłapane: ${monitoring.raport.length} z możliwych dla tej analizy (w notatniku).`,
              monitoring.raport.map((x) => h('div', { style: `margin-top:3px${x.wystepek ? ';color:#ff9a8a' : ''}` }, (x.wystepek ? '⚠ ' : '· ') + x.tresc)),
              monitoring.raport.some((x) => x.wystepek) ? h('div', { style: 'margin-top:4px;opacity:.8' }, '⚠ = występek: w rozmowie z tą osobą wybierz ten trop i „Szantaż”.') : null) : null));
    }
    function zakladkaLokal() {
      const { droid, plan, kontakty, przedmioty = [] } = d;
      const wLokalu = droid.stan !== 'w_drodze' && droid.pokoj !== 'korytarz';
      const lok = plan.pokoje.find((p) => p.nr === droid.pokoj);
      const term = droid.stan === 'w_drodze' ? null : wLokalu ? lok?.terminal : plan.terminal_korytarz;
      return h('div',
        panel(wLokalu ? `LOKAL ${droid.pokoj} · ${lok?.rodzaj || ''}` : droid.stan === 'w_drodze' ? 'W DRODZE' : 'KORYTARZ',
          !d.przedmioty_dostepne ? h('p.maly-tekst', 'Przedmioty są niedostępne (kod 087).') : null,
          wLokalu && przedmioty.length ? h('div', przedmioty.map((p) => h('div', { style: 'margin:8px 0;padding:6px 8px;border:1px solid var(--linia)' },
            h('div', h('b', p.nazwa), h('span.slaby', ` · ${RODZAJ_P[p.rodzaj] || p.rodzaj}${Number(p.zabezpieczenie) && !Number(p.odblokowany) ? ' · zabezpieczony' : ''}`)),
            h('div.maly-tekst', p.opis),
            h('div', { style: 'display:flex;gap:6px;margin-top:4px' },
              Number(p.przenosny) ? przycisk('Zabierz', () => zawolaj('sledztwo_zabierz', { przedmiot_id: p.id }, `Zabrano: ${p.nazwa}.`)) : null,
              przycisk('Podłącz / czytaj', () => otworzKomputer({ przedmiot_id: p.id })))))) : null,
          wLokalu && !przedmioty.length ? h('p.maly-tekst', 'Na pierwszy rzut oka nic tu nie ma.') : null,
          wLokalu ? przycisk('Przeszukaj lokal (Percepcja)', async () => {
            // Raport przeszukania w okienku pod przyciskiem (nie na środku ekranu).
            try {
              const r = await api('sledztwo_przeszukaj', {});
              raport = { pokoj: droid.pokoj, ok: true, tekst: (r.znalezione.length ? `Znaleziono: ${r.znalezione.join(', ')}.`
                : r.udane ? 'Nic tu nie ma.' : 'Droid niczego nie zauważył.') + ` ${r.opis}` };
            } catch (e) { raport = { pokoj: droid.pokoj, ok: false, tekst: e.message || String(e) }; }
            await skanuj();
            odswiez();
          }) : null,
          wLokalu && raport && raport.rodzaj !== 'nasluch' && raport.pokoj === droid.pokoj ? h(`div.komunikat.${raport.ok ? 'ok' : 'blad'}`, { style: 'margin-top:6px' },
            h('b', 'RAPORT Z PRZESZUKANIA › '), raport.tekst) : null,
          // Nasłuch: strzępy rozmów ludzi między sobą — gdy nikt nie chce mówić do droida.
          droid.stan === 'czeka' ? h('div', { style: 'margin-top:8px' }, przycisk('Nasłuch (Percepcja)', async () => {
            try {
              const r = await api('sledztwo_nasluch', {});
              raport = { rodzaj: 'nasluch', pokoj: droid.pokoj, ok: r.udane, tekst: (r.uslyszane.length ? `Wyłapane: ${r.uslyszane.join(' | ')} (w notatniku).`
                : r.udane ? `Nic o sprawie.${r.plotka ? ` Plotki: ${r.plotka}` : ''}` : 'Gwar — nic wyraźnego.')
                + (r.zauwazony ? ' Ktoś zauważył, że droid podsłuchuje!' : '') + ` ${r.opis}` };
            } catch (e) { raport = { rodzaj: 'nasluch', pokoj: droid.pokoj, ok: false, tekst: e.message || String(e) }; }
            await skanuj();
            odswiez();
          }, '.drugi.maly', { title: 'Droid stoi i łowi strzępy rozmów obecnych tu ludzi. Raz na 10 minut w jednym miejscu.' })) : null,
          raport && raport.rodzaj === 'nasluch' && raport.pokoj === droid.pokoj ? h(`div.komunikat.${raport.ok ? 'ok' : 'blad'}`, { style: 'margin-top:6px' },
            h('b', 'RAPORT Z NASŁUCHU › '), raport.tekst) : null,
          term ? h('div', { style: 'margin-top:8px' }, przycisk(`Podejdź i podłącz się do terminala ${term}`, () => terminal(term), '.maly')) : null),
        kontakty.length ? panel('KONTAKTY W ZASIĘGU', kontakty.map((k) => h('div', { style: 'margin:4px 0' },
          h('a', { href: '#', onclick: (e) => { e.preventDefault(); zacznijRozmowe(k.token); } }, `${k.kod}: ${k.gatunek}, ${k.wyglad}`),
          h('span.slaby', k.strona === 'korytarz' ? ` (przy drzwiach ${k.pokoj})` : ` (lokal ${k.pokoj})`)))) : null,
        wstep());
    }

    function zakladkaEkwipunek() {
      const e = d.ekwipunek || [];
      return panel(`EKWIPUNEK ${d.oznaczenie || 'DT-4'}`, e.length ? e.map((p) => h('div', { style: 'margin:8px 0;padding:6px 8px;border:1px solid var(--linia)' },
        h('div', h('b', p.nazwa), h('span.slaby', ` · ${RODZAJ_P[p.rodzaj] || p.rodzaj}`)),
        h('div.maly-tekst', Number(p.zabezpieczenie) && !Number(p.odblokowany) ? `Zabezpieczony (poziom ${p.zabezpieczenie}).`
          : Number(p.odblokowany) ? `Odblokowany (${p.sposob_odblokowania === 'terminal' ? 'terminal publiczny' : 'droid'}).` : p.opis),
        przycisk('Podłącz / czytaj', () => otworzKomputer({ przedmiot_id: p.id })))) : h('p.maly-tekst', 'Droid niczego nie niesie. Przedmioty z lokalu zabierasz przyciskiem „Przedmioty” na dole ekranu.'));
    }

    function zakladkaAkta() {
      const x = moje?.biezace;
      return h('div',
        x ? panel(`SPRAWA #${x.id}`, h('table.tabela', wiersz('Tytuł', x.tytul), wiersz('Zgłoszenie', x.zgloszenie),
          wiersz('Rejon', x.skupisko ? `${x.skupisko}, Nar Shaddaa` : 'Nar Shaddaa'), wiersz('Przyjęto', data(x.utworzono_utc)), wiersz('Stan', STAN[x.stan] || x.stan)),
        x.zaczyn ? h('div', { style: 'white-space:pre-wrap;margin-top:10px' }, x.zaczyn)
          : h('p.maly-tekst', 'Akta wstępne (zlecenie, tło, ludzie, od czego zacząć) pojawią się tutaj, gdy biuro je skompletuje.')) : null,
        (moje?.archiwum || []).length ? panel('ARCHIWUM', h('table.tabela', h('tr', h('th', '#'), h('th', 'Sprawa'), h('th', 'Stan'), h('th', 'Ocena')),
          moje.archiwum.map((a) => h('tr', h('td', a.id), h('td', a.tytul || a.zgloszenie), h('td', STAN[a.stan] || a.stan),
            h('td', a.ocena !== null && a.ocena !== undefined ? `${a.ocena}/100` : '—'))))) : null,
        x ? panel('PORZUCENIE', h('p.maly-tekst', 'Porzucona sprawa wraca do przełożonych, a ten rodzaj sprawy zostaje zajęty. Możesz od razu przyjąć nową. '
          + 'Powrót do porzuconej — po uzasadnieniu i za ich zgodą.'),
        przycisk('Porzuć sprawę', async () => {
          if (!window.confirm(`Porzucić sprawę #${x.id}? Tego nie da się cofnąć bez zgody przełożonych.`)) return;
          const uzasadnienie = window.prompt('Powód porzucenia (opcjonalnie, dla przełożonych):', '') ?? '';
          try {
            await api('sledztwo_porzuc', { uzasadnienie });
            zakladka = 'skan'; rozmowa = null; wyczysc(rozmowaBox);
            await odswiez();
          } catch (e) { pokaz(blad(e)); }
        }, '.zly.maly')) : null);
    }

    function zakladkaDziennik() {
      const wpisy = moje?.dziennik || [];
      return panel('DZIENNIK', wpisy.length ? wpisy.map((x) => h('div', { style: 'margin:6px 0' },
        h('span.slaby', `${x.data ? `${x.data}, lokalnie ${x.lokalnie}` : data(x.kiedy_utc)} · ${KTO[x.kto] || x.kto} · `), h('span', { style: 'white-space:pre-wrap' }, x.tresc)))
        : h('p.maly-tekst', 'Brak wpisów.'));
    }

    // ---------- notatnik detektywa: tropy, oś czasu, powiązania, rozwiązanie ----------

    // „Nar Shaddaa [x, y] · 12.3° N, 45.6° E · lokalnie 14:20, popołudnie (doba 87 h)”.
    const miejsceSprawy = (m) => `${m.planeta}${m.galaktyka ? ` [${m.galaktyka[0]}, ${m.galaktyka[1]}]` : ''}`
      + `${m.skupisko ? ` · ${m.skupisko}` : ''} · ${m.wspolrzedne} · lokalnie ${m.czas_lokalny}, ${m.pora} (doba ${m.doba_h} h)`;
    const RODZAJ_T = { zeznanie: 'Zeznanie', obserwacja: 'Obserwacja', namiar: 'Namiar', dokument: 'Dokument' };
    const OZNACZ = { wazny: ['★ ważny', 'var(--ok)'], podejrzany: ['? podejrzany', 'var(--akcent-2)'], odrzucony: ['✕ odrzucony', 'var(--zly)'] };
    const notatnikBox = h('div');
    let notatnik = null, widokN = 'tropy', filtrN = 'aktywne', wynikSprawy = null;
    const zaznaczone = new Set();

    async function notatnikWolaj(akcja, dane) {
      try {
        const r = akcja ? await api(akcja, dane) : await api('sledztwo_notatnik');
        if (r && r.tropy) notatnik = r;
        rysujNotatnik();
        return r;
      } catch (e) { wyczysc(notatnikBox).append(blad(e)); return null; }
    }

    // Notatnik rysuje się tylko przy wczytaniu i po akcjach — odświeżenie skanu go nie przerysowuje (wpisywany tekst zostaje).
    function zakladkaNotatnik() {
      if (!notatnik) { wyczysc(notatnikBox).append(panel('NOTATNIK DETEKTYWA', h('p.maly-tekst', 'Wczytywanie…'))); notatnikWolaj(); }
      else if (!notatnikBox.firstChild) rysujNotatnik();
      return notatnikBox;
    }

    function kartaTropu(x, wybor = null) {
      const oz = OZNACZ[x.oznaczenie];
      const przelacz = (o) => notatnikWolaj('sledztwo_trop', { id: x.id, oznaczenie: x.oznaczenie === o ? '' : o });
      const notatka = h('textarea', { rows: 2, maxlength: 1000, placeholder: 'Twoja notatka…', style: 'width:100%;box-sizing:border-box;margin-top:4px;font:inherit' });
      notatka.value = x.notatka || '';
      notatka.onchange = () => notatnikWolaj('sledztwo_trop', { id: x.id, notatka: notatka.value });
      const zazn = h('input', { type: 'checkbox', checked: zaznaczone.has(x.id), title: 'Zaznacz do powiązania' });
      zazn.onchange = () => { if (zazn.checked) zaznaczone.add(x.id); else zaznaczone.delete(x.id); rysujNotatnik(); };
      return h('div', { style: `margin:8px 0;padding:6px 8px;border:1px solid ${oz ? oz[1] : 'var(--linia)'};${x.oznaczenie === 'odrzucony' ? 'opacity:.55' : ''}` },
        h('div', { style: 'display:flex;gap:6px;align-items:center;flex-wrap:wrap' }, wybor || zazn,
          h('b', RODZAJ_T[x.rodzaj] || x.rodzaj), h('span.slaby', `· ustalono ${x.kiedy}${x.kiedy_lokalnie ? `, ${x.kiedy_lokalnie}` : ''} · wiarygodność ${x.wiarygodnosc}%`),
          oz ? h('span', { style: `color:${oz[1]}` }, oz[0]) : null),
        h('div', { style: 'margin-top:4px;white-space:pre-wrap' }, x.tresc),
        x.czas_zdarzenia ? h('div.maly-tekst', `Kiedy się wydarzyło: ${x.czas_zdarzenia}${x.czas_lokalny ? ` (${x.czas_lokalny})` : ''}`) : null,
        h('div.maly-tekst', `Źródło: ${x.zrodlo}`),
        wybor ? null : h('div', { style: 'display:flex;gap:4px;margin-top:4px;flex-wrap:wrap' },
          przycisk('★ Ważny', () => przelacz('wazny')), przycisk('? Podejrzany', () => przelacz('podejrzany')), przycisk('✕ Odrzuć', () => przelacz('odrzucony'))),
        wybor ? null : notatka);
    }

    function rysujNotatnik() {
      if (!notatnik) return;
      const { tropy, powiazania, miejsce_sprawy: ms, formularz: f } = notatnik;
      const poId = new Map(tropy.map((x) => [x.id, x]));
      const zakl = [['tropy', `Tropy (${tropy.length})`], ['os', 'Oś czasu'], ['powiazania', `Powiązania (${powiazania.length})`], ['rozwiaz', 'Rozwiąż sprawę']];
      const gora = h('div', { style: 'display:flex;gap:4px;flex-wrap:wrap;margin:6px 0' },
        zakl.map(([k, n]) => przycisk(n, () => { widokN = k; rysujNotatnik(); }, widokN === k ? '.maly' : '.drugi.maly')));
      let tresc;
      if (widokN === 'tropy') {
        const filtr = h('select', {}, [['aktywne', 'Bez odrzuconych'], ['wszystkie', 'Wszystkie'], ['wazny', 'Tylko ważne'], ['podejrzany', 'Tylko podejrzane']]
          .map(([k, n]) => h('option', { value: k, selected: filtrN === k }, n)));
        filtr.onchange = () => { filtrN = filtr.value; rysujNotatnik(); };
        const lista = tropy.filter((x) => (filtrN === 'wszystkie' ? true : filtrN === 'aktywne' ? x.oznaczenie !== 'odrzucony' : x.oznaczenie === filtrN));
        const wybrane = [...zaznaczone].filter((id) => poId.has(id));
        tresc = h('div',
          h('div', { style: 'display:flex;gap:6px;align-items:center;flex-wrap:wrap' }, filtr,
            wybrane.length === 2 ? przycisk('Połącz zaznaczone', () => {
              const opis = window.prompt('Co łączy te dwa tropy? (krótko)', '') ?? null;
              if (opis === null) return;
              zaznaczone.clear();
              notatnikWolaj('sledztwo_powiaz', { a: wybrane[0], b: wybrane[1], opis });
            }, '.maly') : h('span.slaby', 'Zaznacz dwa tropy, by je powiązać.')),
          lista.length ? lista.map((x) => kartaTropu(x))
            : h('p.maly-tekst', 'Brak tropów. Tropy zapisują się same, gdy rozmówca powie coś konkretnego, gdy droid dostanie namiary albo odczyta dokument.'));
      } else if (widokN === 'os') {
        const os = tropy.filter((x) => x.czas_zdarzenia_utc && x.oznaczenie !== 'odrzucony').sort((a, b) => (a.czas_zdarzenia_utc < b.czas_zdarzenia_utc ? -1 : 1));
        tresc = os.length ? h('div', os.map((x) => h('div', { style: 'margin:6px 0;padding-left:10px;border-left:2px solid var(--akcent)' },
          h('b', x.czas_zdarzenia), h('span.slaby', x.czas_lokalny ? ` · ${x.czas_lokalny}` : ''), h('div', x.tresc))))
          : h('p.maly-tekst', 'Oś czasu jest pusta. Wypełniają ją obserwacje z datą: kiedy i gdzie ktoś widział osobę ze sprawy.');
      } else if (widokN === 'powiazania') {
        tresc = powiazania.length ? h('div', powiazania.map((p) => h('div', { style: 'margin:8px 0;padding:6px 8px;border:1px solid var(--linia)' },
          h('div', h('b', p.opis || 'Powiązanie'), ' ', przycisk('✕', () => notatnikWolaj('sledztwo_powiaz', { usun: p.id }), '.drugi.maly', { title: 'Usuń powiązanie' })),
          h('div.maly-tekst', `A: ${poId.get(p.a)?.tresc || '?'}`), h('div.maly-tekst', `B: ${poId.get(p.b)?.tresc || '?'}`))))
          : h('p.maly-tekst', 'Brak powiązań. W zakładce Tropy zaznacz dwa tropy i kliknij „Połącz zaznaczone”.');
      } else {
        tresc = formularzRozwiazania(f, tropy);
      }
      const scr = szuflada.scrollTop;
      wyczysc(notatnikBox).append(panel('NOTATNIK DETEKTYWA', ms ? h('p.maly-tekst', miejsceSprawy(ms)) : null, gora, tresc));
      if (widokN === 'tropy') notatnikBox.prepend(panelFigurantow() || '');
      oznaczImiona(notatnikBox);
      szuflada.scrollTop = scr;
    }

    function formularzRozwiazania(f, tropy) {
      if (wynikSprawy) return wynikPanel(wynikSprawy);
      const zd = h('select', {}, h('option', { value: '' }, '— wybierz —'), f.zdarzenia.map((z) => h('option', { value: z.id }, z.nazwa)));
      const gdzie = h('select', {}, h('option', { value: '' }, '— nie wiem —'), f.miejsca.map((m) => h('option', { value: m.klucz }, m.nazwa)));
      const kto = h('select', {}, h('option', { value: '0' }, 'Nikt — zgłoszenie było szczere'), f.osoby.map((o) => h('option', { value: o.id }, o.nazwa)));
      const uz = h('textarea', { rows: 5, maxlength: 4000, placeholder: 'Uzasadnienie: co się stało, kiedy, gdzie i skąd to wiesz (min. 120 znaków)…',
        style: 'width:100%;box-sizing:border-box;font:inherit' });
      const wybor = new Map();
      const karty = tropy.filter((x) => x.oznaczenie !== 'odrzucony').map((x) => {
        const c = h('input', { type: 'checkbox', checked: x.oznaczenie === 'wazny' });
        wybor.set(x.id, c);
        return kartaTropu(x, c);
      });
      const wiersz2 = (etykieta, pole) => h('div', { style: 'margin:8px 0' }, h('div.maly-tekst', etykieta), pole);
      return h('div',
        h('p.maly-tekst', 'Rozwiązanie składasz raz. Ocena (0–100): co się stało 30, gdzie jest osoba ze sprawy 30, kto ukrywa prawdę 20, tropy 15, uzasadnienie 5.'),
        wiersz2('Co się naprawdę stało?', zd),
        wiersz2('Gdzie teraz jest osoba ze sprawy?', gdzie),
        wiersz2('Kto ukrywa prawdę?', kto),
        wiersz2('Na które tropy się powołujesz?', karty.length ? h('div', karty) : h('p.maly-tekst', 'Nie masz jeszcze tropów.')),
        wiersz2('Uzasadnienie', uz),
        przycisk('Złóż rozwiązanie', async () => {
          if (!zd.value) { window.alert('Wybierz, co się stało.'); return; }
          if (!window.confirm('Złożyć rozwiązanie? Sprawa zostanie zamknięta i oceniona.')) return;
          const r = await notatnikWolaj('sledztwo_rozwiaz', { zdarzenie_id: Number(zd.value), miejsce: gdzie.value, postac_id: Number(kto.value),
            tropy: [...wybor].filter(([, c]) => c.checked).map(([id]) => id), uzasadnienie: uz.value });
          if (r?.wynik) { wynikSprawy = r.wynik; rysujNotatnik(); }
        }, '.maly'));
    }

    function wynikPanel(w) {
      return h('div', { style: 'margin:8px 0' },
        h('div', { style: 'font-size:22px;letter-spacing:2px;margin:6px 0' }, `OCENA: ${w.ocena}/100`),
        h('ul', w.szczegoly.map((x) => h('li', x))),
        h('p', { style: 'white-space:pre-wrap' }, w.prawda),
        przycisk('Wróć do biura', () => { zakladka = 'skan'; notatnik = null; odswiez(); }, '.maly'));
    }

    // ---------- rejon: spis kompleksów i budynków planety, wyszukiwarka, jazda (pieszo albo taksówką) ----------

    const rejonBox = h('div');
    let rejon = null, szukajR = '';
    async function wczytajRejon() {
      try { rejon = await api('sledztwo_rejon'); rysujRejon(); } catch (e) { wyczysc(rejonBox).append(blad(e)); }
    }
    function zakladkaRejon() {
      if (!rejon) { wyczysc(rejonBox).append(panel('REJON', h('p.maly-tekst', 'Wczytywanie spisu…'))); wczytajRejon(); }
      else if (!rejonBox.firstChild) rysujRejon();
      return rejonBox;
    }
    function rysujRejon() {
      if (!rejon) return;
      const pole = h('input', { placeholder: 'Szukaj: kantyna, hotel, nazwa…', value: szukajR, style: 'width:100%;box-sizing:border-box' });
      const lista = h('div');
      const pasuje = (b, k) => !szukajR || `${b.nazwa} ${b.rodzaj} ${k.nazwa}`.toLowerCase().includes(szukajR.toLowerCase());
      const rysujListe = () => {
        wyczysc(lista);
        for (const k of rejon.kompleksy) {
          const bud = k.budynki.filter((b) => pasuje(b, k));
          if (!bud.length) continue;
          lista.append(h('div', { style: 'margin:10px 0 4px' }, h('b', k.nazwa),
            h('span.slaby', ` · ${k.w_rejonie ? 'rejon sprawy' : 'poza rejonem'}${k.km !== null ? ` · ${k.km} km` : ''}`)),
            ...bud.map((b) => h('div', { style: `display:flex;gap:6px;align-items:center;padding:4px 6px;border:1px solid ${b.tutaj ? 'var(--ok)' : 'var(--linia)'};margin:3px 0` },
              h('div', { style: 'flex:1;min-width:0' }, h('div', `${b.namiar ? '◆ ' : ''}${b.nazwa}`),
                h('div.maly-tekst', `${b.rodzaj} · wejście: poziom ${b.parter} (góra ${b.gora})${b.czas ? ` · droga: ${b.czas}${b.km > 1 ? ' taksówką' : ''}` : ''}`)),
              b.tutaj ? h('span.slaby', 'tutaj') : przycisk('Jedź', () => idz(b.id, b.parter, 'korytarz'), '.maly'))));
        }
        if ((rejon.po_drodze || []).length && !szukajR) {
          lista.prepend(h('div', { style: 'margin:6px 0 10px' }, h('b', 'Po drodze (lokale minięte w trasie)'),
            ...rejon.po_drodze.map((m) => h('div', { style: 'display:flex;gap:6px;align-items:center;padding:3px 6px;border:1px solid var(--linia);margin:3px 0' },
              h('div', { style: 'flex:1;min-width:0' }, `${m.budynek} — ${m.rodzaj} ${m.nr}`, h('span.slaby', ` · poziom ${m.poziom}`)),
              przycisk('Jedź', () => idz(m.bid, m.poziom, m.nr), '.maly')))));
        }
        if (!lista.firstChild) lista.append(h('p.maly-tekst', 'Nic nie pasuje.'));
      };
      pole.oninput = () => { szukajR = pole.value; rysujListe(); };
      rysujListe();
      wyczysc(rejonBox).append(panel(`REJON · ${rejon.planeta} · ${rejon.czas_lokalny}`,
        h('p.maly-tekst', 'Wszystkie budynki planety. W rejonie sprawy chodzi się pieszo; do innych kompleksów droid jedzie taksówką powietrzną. ◆ — masz namiary.'),
        h('div', { style: 'display:flex;gap:6px' }, pole, przycisk('Odśwież', () => { rejon = null; zakladkaRejon(); })), lista));
    }

    function rysujSzuflade() {
      szuflada.hidden = zakladka === 'skan' || !d;
      if (szuflada.hidden) return;
      if (zakladka === 'notatnik' && notatnik && szuflada.contains(notatnikBox)) return; // nie przerywaj pisania w notatniku
      if (zakladka === 'mapa' && rejon && szuflada.contains(rejonBox)) return; // nie przerywaj wyszukiwania ani wpisywania celu
      const zamknij = przycisk('×', () => { zakladka = 'skan'; rysujSzuflade(); rysujGore(); }, '.drugi.maly', { style: 'float:right;position:sticky;top:0;z-index:3', title: 'Zamknij panel' });
      // Panel windy tylko, gdy droid jest w windzie (albo do niej idzie).
      if (zakladka === 'winda' && !wWindzie() && !zamiar?.winda) { zakladka = 'skan'; szuflada.hidden = true; return; }
      const tresc = { lokal: zakladkaLokal, rozmowa: () => rozmowaBox, dziennik: zakladkaDziennik, notatnik: zakladkaNotatnik,
        // Teczka: odprawa, ekwipunek (z teczką od biura), wstęp i nakazy, akta sprawy.
        monitoring: zakladkaMonitoring,
        teczka: () => h('div', panel('ODPRAWA', przycisk('Posłuchaj odprawy jeszcze raz', () => pokazOdprawe(true), '.drugi.maly')), panelFigurantow(),
          zakladkaEkwipunek(), wstep(), zakladkaAkta()),
        mapa: () => h('div', formularzCelu(), zakladkaRejon()),
        winda: () => {
          if (wWindzie()) return zakladkaWinda();
          const etap = jazdaWindy();
          if (etap === 'jedzie') {
            return panel(`WINDA · ${d.droid.cel.budynek || d.plan.budynek}`,
              h('p', `Winda jedzie: poziom ${d.plan.poziom} → ${d.droid.cel.poziom}.`),
              h('p.maly-tekst', 'Drzwi zamknięte — droid wysiądzie dopiero na wybranym poziomie. Wybór piętra i wyjście są zablokowane do zatrzymania windy.'));
          }
          return panel('WINDA', h('p.maly-tekst', d.droid.stan === 'w_drodze' && d.droid.cel && d.droid.cel.poziom === d.plan.poziom && d.droid.trasa?.pietro === 'cel'
            ? 'Droid wysiadł z windy i idzie do celu…' : 'Droid idzie do windy…'));
        } }[zakladka];
      // Ta sama zakładka: widok zostaje tam, gdzie był (nowe wpisy nie przerzucają na górę ani na dół).
      const przewin = szuflada.dataset.zakladka === zakladka ? szuflada.scrollTop : 0;
      wyczysc(szuflada).append(zamknij, tresc ? tresc() : null);
      oznaczImiona(szuflada);
      szuflada.dataset.zakladka = zakladka;
      szuflada.scrollTop = przewin;
    }

    function rysujWszystko() {
      if (!d) return;
      const widok = planPietra();
      if (planBox.firstChild !== widok || planBox.childNodes.length !== 1) wyczysc(planBox).append(widok);
      rysujGore();
      rysujPostep();
      rysujDol();
      rysujSzuflade();
    }

    // ---------- ekran komputera (na całą przestrzeń) ----------

    async function otworzKomputer(arg) {
      try {
        const r = await api('sledztwo_komputer', arg);
        pokazKomputer(r.komputer, arg);
      } catch (e) { pokaz(blad(e)); }
    }

    function pokazKomputer(k, arg) {
      const ZIELEN = '#7dffb0';
      const tresc = h('pre', { style: 'flex:1;margin:0;padding:14px;white-space:pre-wrap;overflow:auto;font:inherit' });
      const lista = h('div', { style: `width:min(240px,40%);border-right:1px solid ${ZIELEN}44;overflow:auto;padding:8px` });
      const zamknij = () => { komputerBox.hidden = true; wyczysc(komputerBox); document.removeEventListener('keydown', esc); escK = null; };
      const esc = (e) => { if (e.key === 'Escape') zamknij(); };
      if (escK) document.removeEventListener('keydown', escK);
      escK = esc;
      document.addEventListener('keydown', esc);
      const naglowek = h('div', { style: `display:flex;gap:10px;align-items:center;padding:8px 12px;border-bottom:1px solid ${ZIELEN}55` },
        h('b', { style: 'flex:1' }, `◉ POŁĄCZONO · ${k.nazwa}`), przycisk('Rozłącz', zamknij, '.drugi.maly'));
      const ekran = h('div', { style: `position:absolute;inset:0;display:flex;flex-direction:column;background:#020805;color:${ZIELEN};`
        + 'font-family:var(--lat);text-shadow:0 0 4px rgba(125,255,176,.35)' }, naglowek);
      if (k.zablokowany) {
        const doBlokady = k.blokada_do ? new Date(String(k.blokada_do).replace(' ', 'T') + 'Z') : null;
        ekran.append(h('div', { style: 'flex:1;display:grid;place-items:center;text-align:center;padding:20px' }, h('div',
          h('div', { style: 'font-size:22px;letter-spacing:4px;margin-bottom:10px' }, 'NOŚNIK ZABEZPIECZONY'),
          h('div', `Poziom zabezpieczenia: ${k.zabezpieczenie} · ${k.opis || ''}`),
          doBlokady && doBlokady > terazData() ? h('div', { style: 'color:var(--zly);margin-top:6px' }, `Tryb blokady do ${czasGry(doBlokady)}.`) : null,
          h('div', { style: 'margin-top:16px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap' },
            przycisk('Złam zabezpieczenie (Intelekt + Komputery)', async () => {
              const r = await zawolaj('sledztwo_zlam', { przedmiot_id: k.przedmiot_id }, (x) => `${x.udana ? 'Zabezpieczenie złamane.' : 'Nie udało się.'} ${x.opis}`);
              if (r) otworzKomputer(arg);
            }, '.maly')),
          h('p', { style: 'opacity:.7;margin-top:14px;max-width:520px' }, 'Albo zabierz nośnik i zdekoduj go na publicznym terminalu — szybko i pewnie, '
            + 'ale sieć publiczna zapisze identyfikator nośnika, a właściciel danych może się dowiedzieć, gdzie i kiedy.'))));
      } else {
        const pliki = k.pliki || [];
        const wybierz = (i) => {
          tresc.textContent = pliki[i]?.tresc || '';
          [...lista.children].forEach((el, j) => { el.style.background = j === i ? `${ZIELEN}22` : 'transparent'; });
        };
        pliki.forEach((p, i) => lista.append(h('div', { style: 'padding:6px 8px;cursor:pointer', onclick: () => wybierz(i) }, `▸ ${p.nazwa}`)));
        if (k.publiczny && (k.do_dekodowania || []).length) {
          lista.append(h('div', { style: 'margin-top:14px;padding:6px 8px;border-top:1px solid #7dffb044' }, 'DEKODUJ NOŚNIK',
            h('div', { style: 'opacity:.7;font-size:12px;margin:4px 0' }, 'Uwaga: zostawia ślad w sieci publicznej.'),
            k.do_dekodowania.map((x) => h('div', { style: 'margin:4px 0' }, przycisk(x.nazwa, async () => {
              const r = await zawolaj('sledztwo_dekoduj', { przedmiot_id: x.id, terminal: k.terminal }, `Odszyfrowano: ${x.nazwa}.`);
              if (r) otworzKomputer(arg);
            })))));
        }
        ekran.append(h('div', { style: 'flex:1;display:flex;min-height:0' }, lista, tresc));
        if (pliki.length) wybierz(0); else tresc.textContent = 'Brak plików.';
      }
      wyczysc(komputerBox).append(ekran);
      komputerBox.hidden = false;
    }

    // ---------- rozmowa: zapis tekstowy pisany na żywo, polecenia operatora ----------

    // Okno rozmowy w wyglądzie wypraw (css/rozmowa.css, wspólne z wyprawami i Desantem).
    if (!document.querySelector('link[data-npc-rozmowa]')) {
      const l = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('../../css/rozmowa.css', import.meta.url).href });
      l.setAttribute('data-npc-rozmowa', '');
      document.head.append(l);
    }
    const rozmowaBox = h('div');
    const listaR = h('div.npcR-zapis');
    let rozmowa = null, pisze = false, zaplanowany = null, kolejka = Promise.resolve();
    const wypisane = new Set();
    const KTO_R = { droid: 'DT-4', operator: 'Operator', system: '' };
    // Procedura śledcza: 'wlasna' — droid zadaje pytania operatora jako swoje; 'jawna' — może mówić, że pyta operator.
    let procedura = 'wlasna', szkic = '', bladR = '', wybranyTrop = 0;
    try { if (localStorage.getItem('dt4-procedura') === 'jawna') procedura = 'jawna'; } catch (e) { /* bez pamięci przeglądarki */ }

    // Rozmówca mówi sam za siebie (pełna wypowiedź, pisana na żywo), a pod nią DT-4 dopisuje swoją analizę (wpis
    // „Analiza:” z serwera): postawa, sens, co idzie do notatnika, namiary, ocena szczerości i wniosek — zwięźle.
    const POSTAWA = { 'współpracuje': 'var(--ok)', wrogi: 'var(--zly)', odmawia: 'var(--zly)', przestraszony: 'var(--akcent-2)', uprzejmy: 'var(--ok)', zbywa: 'currentColor' };
    function analizaEl(a) {
      const linia = (etykieta, tresc) => h('div', { style: 'margin:1px 0' }, h('span.slaby', `${etykieta}: `), tresc);
      const szczera = a.szczerosc && a.szczerosc !== 'nie da się ocenić';
      return h('div.npcR-analiza', { style: 'margin:2px 0 10px 14px;padding:4px 8px;border-left:2px solid var(--akcent);font-size:12.5px;opacity:.9' },
        h('div', h('b', `${d?.oznaczenie || 'DT-4'} › `), h('span', { style: `color:${POSTAWA[a.postawa] || 'currentColor'}` }, a.postawa),
          a.sens?.length ? ` — ${a.sens.join(', ')}.` : ''),
        a.ustalenia?.length ? linia('Do notatnika', a.ustalenia.join('; ')) : null,
        a.miejsca?.length ? linia('Namiary', a.miejsca.join('; ')) : null,
        szczera ? linia('Szczerość', a.szczerosc) : null,
        a.wniosek ? h('div', { style: 'margin:1px 0;font-style:italic;opacity:.8' }, a.wniosek) : null);
    }

    // Zapis przewija się sam tylko wtedy, gdy gracz jest przy końcu — inaczej zostaje tam, gdzie czyta.
    // Gdy gracz sam przewinie w górę (kółko, dotyk, klawisze), pisany tekst przestaje go ściągać na dół,
    // dopóki sam nie wróci na koniec zapisu.
    const naDole = (zapas = 60) => szuflada.scrollHeight - szuflada.scrollTop - szuflada.clientHeight < zapas;
    let czyta = false;
    szuflada.addEventListener('wheel', (e) => { if (e.deltaY < 0) czyta = true; }, { passive: true });
    szuflada.addEventListener('touchmove', () => { czyta = true; }, { passive: true });
    szuflada.addEventListener('keydown', (e) => { if (['PageUp', 'ArrowUp', 'Home'].includes(e.key) && e.target.tagName !== 'TEXTAREA') czyta = true; });
    szuflada.addEventListener('pointerdown', (e) => { if (e.target === szuflada) czyta = true; }); // pasek przewijania
    szuflada.addEventListener('scroll', () => { if (naDole(8)) czyta = false; }, { passive: true });
    const przewinNaDol = () => { if (!czyta) szuflada.scrollTop = szuflada.scrollHeight; };

    function wypisz(wp, odRazu) {
      if (wp.kto === 'system' && wp.tresc.startsWith('Analiza:')) {
        let a = null;
        try { a = JSON.parse(wp.tresc.slice(8)); } catch { a = null; }
        const el = a ? analizaEl(a) : null;
        if (el) { listaR.append(el); przewinNaDol(); }
        return Promise.resolve();
      }
      const kto = wp.kto === 'npc' ? (rozmowa?.kod || 'Rozmówca') : KTO_R[wp.kto];
      const tekst = h('span', { style: 'white-space:pre-wrap' });
      const el = h(`div.npcR-wp.k-${wp.kto}`, { style: `margin:6px 0;${wp.kto === 'system' ? (wp.tresc.startsWith('Test:') ? `font-weight:bold;color:var(${wp.tresc.includes(' UDANY') && !wp.tresc.includes('NIEUDANY') ? '--ok' : '--zly'})` : 'opacity:.6;font-style:italic') : ''}${wp.kto === 'operator' ? 'color:var(--akcent-2)' : ''}` },
        kto ? h('b', `${kto} › `) : null, tekst);
      listaR.append(el);
      przewinNaDol();
      if (odRazu) { tekst.textContent = wp.tresc; return Promise.resolve(); }
      return new Promise((gotowe) => {
        let i = 0;
        const krok = () => {
          if (koniec) return gotowe();
          i = Math.min(wp.tresc.length, i + 2);
          tekst.textContent = wp.tresc.slice(0, i);
          przewinNaDol();
          if (i < wp.tresc.length) setTimeout(krok, 28); else gotowe();
        };
        krok();
      });
    }

    function pokazRozmowe(r, odRazu = false) {
      if (!r) { rozmowa = null; wyczysc(rozmowaBox); if (zakladka === 'rozmowa') zakladka = 'skan'; rysujGore(); rysujSzuflade(); return; }
      if (!rozmowa || rozmowa.id !== r.id) { wyczysc(listaR); wypisane.clear(); czyta = false; }
      rozmowa = r;
      for (const wp of r.wpisy || []) {
        if (wypisane.has(wp.id)) continue;
        wypisane.add(wp.id);
        kolejka = kolejka.then(() => wypisz(wp, odRazu));
      }
      rysujSterowanieRozmowy();
      const bezDroida = !(r.wpisy || []).some((x) => x.kto === 'droid');
      if (r.stan !== 'zakonczona' && bezDroida && zaplanowany !== r.id) {
        zaplanowany = r.id;
        setTimeout(() => { if (!koniec && rozmowa?.id === r.id) tura(''); }, (r.gotowa_za_s + 0.5) * 1000);
      }
    }

    function rysujSterowanieRozmowy() {
      if (!rozmowa) return;
      const zakonczona = rozmowa.stan === 'zakonczona';
      // Duże pole polecenia (Enter — wyślij, Shift+Enter — nowa linia); szkic przetrwa przerysowanie.
      const pole = h('textarea', { placeholder: 'Polecenie dla droida, np. „spytaj, komu jest winien pieniądze” albo „powiedz, że wrócimy z nakazem”',
        rows: 3, maxlength: 300, disabled: zakonczona || pisze,
        style: 'width:100%;box-sizing:border-box;resize:vertical;min-height:64px;font:inherit' });
      pole.value = szkic;
      pole.oninput = () => { szkic = pole.value; };
      const wyslij = (podejscie = '') => { const v = pole.value.trim(); if (v || podejscie) { szkic = ''; tura(v, podejscie); } };
      const zadaj = przycisk('Wyślij polecenie', () => wyslij(), '.glowny', { disabled: zakonczona || pisze });
      pole.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); wyslij(); } };
      // Podejścia: test EotE droida przeciw rozmówcy; wynik wpływa na odpowiedź i jego dalszą chęć do rozmowy.
      const podejscia = h('div.npcR-podejscia',
        PODEJSCIA_R.map(([k, n, opis]) => przycisk(n, () => wyslij(k), '.drugi.maly', { disabled: zakonczona || pisze, title: opis })));
      // Konfrontacja: droid przedstawia trop z notatnika (Intelekt + Czujność przeciw Woli i Opanowaniu; wiarygodny trop ułatwia).
      if (!notatnik && !zakonczona) api('sledztwo_notatnik').then((r) => { if (r?.tropy) { notatnik = r; rysujSterowanieRozmowy(); } }).catch(() => {});
      const tropyK = (notatnik?.tropy || []).filter((x) => x.oznaczenie !== 'odrzucony');
      const wyborTropu = h('select', { style: 'flex:1;min-width:0', disabled: zakonczona || pisze || !tropyK.length },
        h('option', { value: '' }, tropyK.length ? '— trop do konfrontacji —' : 'Brak tropów w notatniku'),
        tropyK.map((x) => h('option', { value: x.id, selected: wybranyTrop === x.id }, `${x.oznaczenie === 'wazny' ? '★ ' : ''}${x.tresc.slice(0, 90)}`)));
      wyborTropu.onchange = () => { wybranyTrop = Number(wyborTropu.value) || 0; };
      const konfrontacja = h('div.npcR-rzad', wyborTropu,
        przycisk('Konfrontacja', () => { if (!wybranyTrop) { bladR = 'Wybierz trop z notatnika do konfrontacji.'; rysujSterowanieRozmowy(); return; }
          const v = pole.value.trim(); szkic = ''; tura(v, 'konfrontacja', wybranyTrop); }, '.drugi.maly',
          { disabled: zakonczona || pisze || !tropyK.length, title: 'Droid przedstawia ustalenie z notatnika i żąda wyjaśnień.' }),
        przycisk('Szantaż', () => { if (!wybranyTrop) { bladR = 'Wybierz z notatnika występek tej osoby z analizy monitoringu.'; rysujSterowanieRozmowy(); return; }
          const v = pole.value.trim(); szkic = ''; tura(v, 'szantaz', wybranyTrop); }, '.drugi.maly',
          { disabled: zakonczona || pisze || !tropyK.some((x) => x.temat === 'wystepek'), title: 'Nagranie występku tej osoby z monitoringu: łamie się i mówi wszystko, co wie.' }));
      const status = pisze ? 'DT-4 nadaje… czekam na odpowiedź rozmówcy.'
        : rozmowa.stan === 'podejscie' ? `DT-4 podchodzi do rozmówcy (2–3 m)${rozmowa.gotowa_za_s ? ` · ok. ${czas(rozmowa.gotowa_za_s)}` : ''}…`
          : zakonczona ? 'Rozmowa zakończona.' : 'Rozmowa trwa. Wpisz polecenie albo pozwól droidowi pytać samemu.';
      const wyborProcedury = h('select', { title: 'Procedura śledcza dla pytań operatora', disabled: zakonczona, style: 'width:100%;max-width:100%' },
        h('option', { value: 'wlasna', selected: procedura === 'wlasna' }, 'Pytania operatora: jako własne droida'),
        h('option', { value: 'jawna', selected: procedura === 'jawna' }, 'Pytania operatora: jawnie („mój operator pyta”)'));
      wyborProcedury.onchange = () => {
        procedura = wyborProcedury.value;
        try { localStorage.setItem('dt4-procedura', procedura); } catch (e) { /* bez pamięci przeglądarki */ }
      };
      wyczysc(rozmowaBox).append(h('div.npcR', h('header', h('b', rozmowa.rozmowca), h('span', `rozmowa · ${lokalTxt(rozmowa.pokoj)}`)),
        listaR,
        h('p.npcR-opis', status),
        zakonczona ? null : h('div', { style: 'margin:0 0 6px' }, wyborProcedury),
        bladR && !zakonczona ? h('div.komunikat.blad', { style: 'margin:0 0 6px' }, bladR) : null,
        zakonczona ? przycisk('Zamknij zapis', () => pokazRozmowe(null))
          : h('div', pole, h('div.npcR-opis', { style: 'margin-top:6px' }, 'Podejście (dołącza się do polecenia z pola, jeśli jest):'), podejscia, konfrontacja,
            h('div.npcR-rzad', { style: 'margin-top:6px' }, zadaj,
            przycisk('Dalej (droid pyta sam)', () => tura(''), '.drugi.maly', { disabled: pisze }),
            przycisk('Zakończ', async () => {
              try { await api('sledztwo_rozmowa_koniec', { rozmowa_id: rozmowa.id }); await odswiezRozmowe(); skanuj(); }
              catch (e) { pokaz(blad(e)); }
            }, '.konczy', { disabled: pisze })))));
      oznaczImiona(rozmowaBox);
      if (!zakonczona && !pisze && zakladka === 'rozmowa' && naDole()) setTimeout(() => pole.focus({ preventScroll: true }), 0);
    }

    async function tura(polecenie, podejscie = '', tropId = 0) {
      if (!rozmowa || pisze || rozmowa.stan === 'zakonczona') return;
      pisze = true;
      rysujSterowanieRozmowy();
      try {
        const r = await api('sledztwo_rozmowa_tura', { rozmowa_id: rozmowa.id, polecenie, procedura, podejscie, trop_id: tropId });
        pisze = false;
        pokazRozmowe(r.rozmowa);
        // Nowe namiary od rozmówcy: odśwież skan, żeby pojawiły się w polu wyboru celu.
        const namiaryTeraz = (r.rozmowa.wpisy || []).slice(-4).some((x) => x.kto === 'system'
          && (x.tresc.startsWith('Namiary zapisane') || (x.tresc.startsWith('Analiza:') && (x.tresc.includes('"miejsca":["') || x.tresc.includes('"ustalenia":["')))));
        if (r.rozmowa.stan === 'zakonczona') { skanuj(); odswiez(); } else if (namiaryTeraz) skanuj();
      } catch (e) {
        // Błąd tury (np. to samo pytanie drugi raz) — w panelu rozmowy, a polecenie wraca do pola.
        pisze = false;
        bladR = e.message || String(e);
        if (!szkic) szkic = polecenie;
        await odswiezRozmowe();
        return;
      }
      bladR = '';
    }

    async function odswiezRozmowe(id) {
      const ktora = id || rozmowa?.id;
      try {
        const r = await api('sledztwo_rozmowa', undefined, ktora ? { id: ktora } : {});
        pokazRozmowe(r.rozmowa, !rozmowa);
      } catch (e) { pokaz(blad(e)); }
    }

    async function zacznijRozmowe(token) {
      if (pisze) return;
      try {
        const r = await api('sledztwo_rozmowa_start', { kontakt: token });
        wyczysc(komunikat);
        zakladka = 'rozmowa';
        pokazRozmowe(r.rozmowa);
        await skanuj();
      } catch (e) { pokaz(blad(e)); }
    }

    // ---------- odprawa u przełożonego (intro sprawy) ----------

    const odprawaBox = h('div', { style: 'position:absolute;inset:0;z-index:20;display:none;align-items:center;justify-content:center;padding:24px;'
      + 'background:radial-gradient(ellipse at 35% 45%,#142028 0%,#05080a 72%)' });
    korzen.append(odprawaBox);
    let odprawaSprawdzona = null, odprawaKlawisz = null;
    async function pokazOdprawe(wymus) {
      const id = moje?.biezace?.id;
      if (!id) return;
      const kluczO = `dt4-odprawa-${id}`;
      try { if (!wymus && localStorage.getItem(kluczO)) return; } catch { /* bez pamięci przeglądarki */ }
      let o;
      try { o = await api('sledztwo_odprawa'); } catch (e) { if (wymus) pokaz(blad(e)); return; }
      if (koniec || !o?.kwestie?.length) return;
      const portret = h('canvas', { width: 240, height: 330, style: 'width:min(200px,28vw);height:auto;flex:none' });
      rysujPortret(portret, 'przelozony');
      const kto = `${o.przelozony.stopien} ${o.przelozony.imie}`;
      const tekst = h('div', { style: 'min-height:5.2em;font-size:17px;line-height:1.55;white-space:pre-wrap' });
      const licz = h('span.slaby', { style: 'font-size:12px' });
      const dalej = przycisk('Dalej ▸', () => naprzod(), '');
      let i = -1, pisanie = null, pelny = '';
      const zamknij = () => {
        try { localStorage.setItem(kluczO, '1'); } catch { /* bez pamięci */ }
        clearInterval(pisanie); odprawaBox.style.display = 'none'; wyczysc(odprawaBox);
        document.removeEventListener('keydown', odprawaKlawisz, true); odprawaKlawisz = null;
      };
      const pokazKwestie = () => {
        pelny = o.kwestie[i]; let n = 0;
        licz.textContent = `${i + 1} / ${o.kwestie.length}`;
        dalej.textContent = i === o.kwestie.length - 1 ? 'Do roboty' : 'Dalej ▸';
        clearInterval(pisanie);
        pisanie = setInterval(() => { n = Math.min(pelny.length, n + 2); tekst.textContent = pelny.slice(0, n); if (n >= pelny.length) { clearInterval(pisanie); pisanie = null; } }, 22);
      };
      function naprzod() {
        if (pisanie) { clearInterval(pisanie); pisanie = null; tekst.textContent = pelny; return; }
        if (i >= o.kwestie.length - 1) { zamknij(); return; }
        i++; pokazKwestie();
      }
      if (odprawaKlawisz) document.removeEventListener('keydown', odprawaKlawisz, true);
      odprawaKlawisz = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); zamknij(); }
        else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); naprzod(); }
      };
      document.addEventListener('keydown', odprawaKlawisz, true);
      wyczysc(odprawaBox).append(h('div', { style: 'width:min(860px,100%);display:flex;flex-direction:column;gap:14px' },
        h('div.slaby', { style: 'letter-spacing:.2em;font-size:12px' }, `ODPRAWA · ${o.przelozony.biuro.toUpperCase()}`),
        h('div', { style: 'display:flex;gap:22px;align-items:flex-end' }, portret,
          h('div', { style: 'flex:1;min-width:0;border:1px solid var(--linia-mocna);background:rgba(5,8,10,.85);padding:16px 18px;cursor:pointer',
            onclick: (e) => { if (e.target.tagName !== 'BUTTON') naprzod(); } },
            h('div', { style: 'color:var(--akcent-2);margin-bottom:8px;text-transform:capitalize' }, kto), tekst,
            h('div', { style: 'display:flex;gap:10px;align-items:center;margin-top:12px' }, licz, h('span', { style: 'flex:1' }),
              przycisk('Pomiń', zamknij, '.drugi.maly'), dalej)))));
      odprawaBox.style.display = 'flex';
      naprzod();
    }

    // ---------- odświeżanie ----------

    async function skanuj() {
      clearTimeout(zegarSkanu);
      if (koniec || !maSprawe) return;
      try {
        const nowe = await api('sledztwo_skan');
        nowe.oznaczenie = moje?.droid || 'DT-4';
        d = nowe;
        // Nowe tropy od ostatniego otwarcia notatnika — wczytaj go od nowa.
        if (notatnik && d.tropy_ile !== notatnik.tropy.length) notatnik = null;
        if (d.droid.stan === 'w_drodze') {
          koniecDrogi = terazMs() + d.droid.zostalo_s * 1000;
          calaDroga = d.droid.zostalo_s / Math.max(0.0001, 1 - d.droid.postep);
        }
        if (d.rozmowa && (!rozmowa || rozmowa.id !== d.rozmowa.id)) await odswiezRozmowe(d.rozmowa.id);
        rysujWszystko();
        // Pierwsze wejście w sprawę: odprawa u przełożonego (raz na sprawę).
        if (moje?.biezace && odprawaSprawdzona !== moje.biezace.id) { odprawaSprawdzona = moje.biezace.id; pokazOdprawe(false); }
        // Po dotarciu: zaplanowane podłączenie do terminala.
        if (zamiar?.winda && d.droid.stan !== 'w_drodze') {
          zamiar = null;
          if (wWindzie()) { zakladka = 'winda'; rysujSzuflade(); rysujGore(); }
        }
        if (zamiar?.terminal && d.droid.stan !== 'w_drodze') {
          const t = d.plan.terminale?.[zamiar.terminal];
          const z = zamiar; zamiar = null;
          if (t && d.droid.pokoj === t.pokoj && Math.hypot(d.droid.x - t.x, d.droid.y - t.y) <= ZASIEG_TERMINALA) otworzKomputer({ terminal: z.terminal });
        }
        // W drodze co 15 s (rozmowy w drzwiach po drodze pojawiają się w meldunkach), na miejscu co minutę.
        // W drodze: co 15 s, a tuż przed dotarciem — zaraz po czasie dotarcia (serwer rozlicza je przy odczycie).
        let za = d.droid.stan === 'w_drodze' ? Math.min(15000, Math.max(1500, d.droid.zostalo_s * 1000 + 1500)) : 60000;
        const tr = d.droid.trasa;
        if (d.droid.stan === 'w_drodze' && tr?.pietro === 'start' && tr.wysiada < 1) {
          za = Math.min(za, Math.max(1000, (tr.wysiada - postepDrogi()) * calaDroga * 1000 + 500)); // wyjście z windy → piętro celu
        }
        if (!koniec) zegarSkanu = setTimeout(skanuj, za);
      } catch (e) { wyczysc(planBox).append(h('div', { style: 'padding:20px' }, blad(e))); }
    }

    function biuro() {
      const nowa = przycisk('Przyjmij nową sprawę', async () => {
        nowa.disabled = true;
        // Nowa sprawa: od razu otwarty ekwipunek z teczką od biura (zgłoszenie, akta osobowe, profil psychologiczny).
        try { await api('sledztwo_nowe', {}); zakladka = 'skan'; notatnik = null; wynikSprawy = null; zaznaczone.clear(); await odswiez(); }
        catch (e) { pokaz(blad(e)); nowa.disabled = false; }
      }, '');
      return h('div', { style: 'position:absolute;inset:0;overflow:auto;padding:24px' },
        panel(`BIURO DETEKTYWISTYCZNE · ${moje?.droid || 'DT-4'}`,
          h('p.maly-tekst', `Rozwiązane rodzaje spraw: ${moje?.rozwiazane ?? 0} / ${moje?.wszystkie_typy ?? 144}`),
          h('p', 'Brak otwartej sprawy.'), nowa),
        wynikSprawy ? panel('OSTATNIA SPRAWA — ROZWIĄZANIE', wynikPanel(wynikSprawy)) : null,
        (moje?.archiwum || []).length ? zakladkaAkta() : null);
    }

    async function odswiez() {
      if (koniec) return;
      try {
        moje = await api('sledztwo_moje');
        if (!moje.detektyw) {
          maSprawe = false;
          wyczysc(planBox).append(h('div', { style: 'padding:24px' }, panel('DROID ŚLEDCZY', h('p.maly-tekst', 'To konto nie ma przydzielonego droida śledczego.'))));
        } else {
          const bylaSprawa = maSprawe;
          maSprawe = !!moje.biezace;
          if (!maSprawe) { d = null; wyczysc(gora); wyczysc(dol); szuflada.hidden = true; wyczysc(planBox).append(biuro()); }
          else if (!bylaSprawa) skanuj();
          else if (['akta', 'dziennik'].includes(zakladka)) rysujSzuflade();
        }
      } catch (e) { pokaz(blad(e)); }
      clearTimeout(zegar);
      if (!koniec) zegar = setTimeout(odswiez, 30000);
    }

    odswiez();
    return () => {
      koniec = true; clearTimeout(zegar); clearTimeout(zegarSkanu); clearInterval(licznik); clearInterval(animacja); komputerBox.hidden = true;
      clearTimeout(zegarReczny); scena?.zniszcz();
      if (odprawaKlawisz) document.removeEventListener('keydown', odprawaKlawisz, true);
      if (escK) document.removeEventListener('keydown', escK);
    };
  },
};
