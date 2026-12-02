// Stanowiska kokpitu Kom'rka: jeden widok (gwiazdy za szybą, okno kokpitu, pulpit) i siedem stanowisk przełączanych
// strzałkami w prawo i w lewo (w kółko: z ostatniego na pierwsze i odwrotnie): 1 osłony (kokpit_panel.js), 2 reaktor (reaktor_panel.js),
// 3 maszynownia (maszynownia_panel.js, dane z kokpit_maszynownia), 4 nawigacja automatyczna (nawigacja_panel.js, dane z kokpit_nawigacja), 5 wolne, 6 biblioteka i archiwum (biblioteka_panel.js, dane z kokpit_biblioteka), 7 wolne. Aplikacje Kokpit i Reaktor otwierają ten widok
// na swoim stanowisku. Dane: api/kokpit.php — kokpit_stan co ODSWIEZ_MS; każdy pulpit zapisuje swoje nastawy po chwili
// od ruchu kontrolką (kilka ruchów = jeden zapis), a własny ruch wygrywa z odczytem, dopóki się nie zapisze.

import { h, wyczysc } from '../rdzen/narzedzia.js';
import { api } from '../rdzen/api.js';
import { utworzPanelKomrk, gwiazdyZaSzyba, OKNO_KOMRK } from './kokpit_panel.js';
import { utworzPanelReaktora } from './reaktor_panel.js';
import { utworzPanelBiblioteki } from './biblioteka_panel.js';
import { utworzPanelNawigacji } from './nawigacja_panel.js';
import { utworzPanelMaszynowni } from './maszynownia_panel.js';
import { utworzPanelUzbrojenia } from './uzbrojenie_panel.js';

const ODSWIEZ_MS = 6000;
const ZAPIS_PO_MS = 400;
const NS = 'http://www.w3.org/2000/svg';
const hash = (s) => { let x = 0; for (const z of String(s)) x = (x * 31 + z.charCodeAt(0)) | 0; return Math.abs(x); };

// Kontakty radaru z serwera → echa panelu osłon: a (rad, 0 = dziób, dodatnie w prawo), r (0–1 zasięgu).
export function echaRadaru(radar) {
  if (!radar) return null;
  const z = Math.max(1e-6, radar.zasieg_pc);
  const typ = (s) => (s === 'wrog' ? 'wrog' : s === 'sojusznik' || s === 'wlasny' ? 'swoj' : 'nieznany');
  return { zasieg: `${String(radar.zasieg_pc).replace('.', ',')} PC`, kontakty: radar.kontakty.map((k) => ({
    klucz: k.klucz, typ: typ(k.strona), a: -k.namiar * Math.PI / 180,
    r: k.blisko ? 0.04 + (hash(k.klucz) % 8) / 100 : Math.min(1, k.pc / z) })) };
}

// Stanowisko: klucz w kokpit_stan (dane i prawo sterowania), akcja zapisu, panel i dane dla niego.
// Bez `utworz` — puste miejsce (wolne albo w budowie).
export const STANOWISKA = [
  { id: 'oslony', nazwa: 'Osłony', klucz: 'oslony', zapis: 'kokpit_oslony', blad: 'Nie udało się zapisać nastaw osłon.',
    podglad: 'Podgląd: osłonami steruje właściciel statku albo kapitan.',
    utworz: (svg, zmiana) => utworzPanelKomrk(svg, { zmiana }),
    dane: (d, nastawy) => {
      const l = d.liczniki;
      // Liczniki serwera mają już pobór zapisanych osłon; panel dolicza pobór bieżących nastaw do „bazy”.
      const baza = l?.reaktor != null ? Math.max(0, l.reaktor / 100 - (d.oslony?.pobor ?? 0)) : null;
      return { nastawy, sterowanie: !!d.oslony?.sterowanie, radar: echaRadaru(d.radar), reaktor: baza, kadlub: l?.kadlub != null ? l.kadlub / 100 : null };
    },
    poZapisie: (d, r) => { if (d.oslony) d.oslony.pobor = r.pobor; } },
  { id: 'reaktor', nazwa: 'Reaktor', klucz: 'reaktor', zapis: 'kokpit_reaktor', blad: 'Nie udało się zapisać nastaw reaktora.',
    podglad: 'Podgląd: reaktorem steruje właściciel statku albo kapitan.',
    utworz: (svg, zmiana) => utworzPanelReaktora(svg, { zmiana }),
    dane: (d, nastawy, pobrano) => {
      const l = d.liczniki;
      // Liczniki serwera: obciążenie względem mocy z zapisanych nastaw; zapotrzebowanie w jednostkach mocy panelu.
      const zap = l?.reaktor != null ? (l.reaktor / 100) * d.reaktor.moc : null;
      return { nastawy, sterowanie: !!d.reaktor?.sterowanie, teraz: d.teraz + (Date.now() - pobrano) / 1000,
        zapotrzebowanie: zap, kadlub: l?.kadlub != null ? l.kadlub / 100 : null };
    },
    poZapisie: (d, r) => { if (d.reaktor) d.reaktor.moc = r.moc; } },
  // Maszynownia: podzespoły, paliwo, naprawy i alarm okrętu przez srodki.akcja.
  { id: 'maszynownia', nazwa: 'Maszynownia', klucz: 'maszynownia', zrodlo: 'kokpit_maszynownia', zapis: 'kokpit_maszynownia',
    blad: 'Nie udało się zapisać nastaw maszynowni.', podglad: '',
    utworz: (svg, zmiana, srodki) => utworzPanelMaszynowni(svg, { zmiana, akcja: srodki.akcja, odswiez: srodki.odswiez }),
    dane: (d, nastawy, pobrano) => {
      const m = d.maszynownia;
      return { nastawy, dane: m, teraz: m.teraz + (Date.now() - (m._pobrano || pobrano)) / 1000 };
    },
    poZapisie: (d, r) => { if (r?.statek !== undefined) { r._pobrano = Date.now(); d.maszynownia = r; } } },
  // Nawigacja automatyczna: plan lotu i rozkazy ruchu przez srodki.akcja; radar z kokpit_stan do ostrzeżeń.
  { id: 'nawigacja', nazwa: 'Nawigacja automatyczna', klucz: 'nawigacja', zrodlo: 'kokpit_nawigacja', zapis: 'kokpit_nawigacja', wysoki: 2,
    blad: 'Nie udało się zapisać nastaw nawigacji.', podglad: 'Podgląd: nawigacją steruje właściciel statku albo kapitan.',
    utworz: (svg, zmiana, srodki) => utworzPanelNawigacji(svg, { zmiana, akcja: srodki.akcja }),
    dane: (d, nastawy, pobrano) => {
      const n = d.nawigacja;
      return { nastawy, dane: n, radar: d.radar, teraz: n.teraz + (Date.now() - (n._pobrano || pobrano)) / 1000 };
    },
    poZapisie: (d, r) => { if (r?.statek !== undefined) { r._pobrano = Date.now(); d.nawigacja = r; } } },
  // Uzbrojenie: grupy broni, tryb ognia, cel z radaru, przełącznik UZBROJENIE; rakiety przez srodki.akcja.
  { id: 'uzbrojenie', nazwa: 'Uzbrojenie', klucz: 'uzbrojenie', zrodlo: 'kokpit_uzbrojenie', zapis: 'kokpit_uzbrojenie',
    blad: 'Nie udało się zapisać nastaw uzbrojenia.', podglad: 'Podgląd: uzbrojeniem steruje właściciel statku albo kapitan.',
    utworz: (svg, zmiana, srodki) => utworzPanelUzbrojenia(svg, { zmiana, akcja: srodki.akcja, odswiez: srodki.odswiez }),
    dane: (d, nastawy) => ({ nastawy, dane: d.uzbrojenie }),
    poZapisie: (d, r) => { if (r?.statek !== undefined) { r._pobrano = Date.now(); d.uzbrojenie = r; } } },
  // Biblioteka ma własne źródło danych (pobierane, gdy stanowisko jest na wierzchu) i działania przez srodki.akcja.
  { id: 'archiwum', nazwa: 'Biblioteka i archiwum', klucz: 'biblioteka', zrodlo: 'kokpit_biblioteka', zapis: 'kokpit_biblioteka', wysoki: true,
    blad: 'Nie udało się zapisać nastaw biblioteki.', podglad: '',
    utworz: (svg, zmiana, srodki) => utworzPanelBiblioteki(svg, { zmiana, akcja: srodki.akcja, odswiez: srodki.odswiez }),
    dane: (d, nastawy, pobrano) => {
      const b = d.biblioteka;
      return { nastawy, dane: b, teraz: b.teraz + (Date.now() - (b._pobrano || pobrano)) / 1000 };
    },
    poZapisie: (d, r) => { if (r?.statek !== undefined) { r._pobrano = Date.now(); d.biblioteka = r; } } },
  { id: 'wolne7', nazwa: 'Wolne' },
];

// Puste stanowisko: ciemna płyta w kształcie pulpitu z numerem i podpisem.
function pustyPulpit(svg, nr, st) {
  svg.setAttribute('viewBox', '0 0 1376 768');
  const el = (tag, at, tekst) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (tekst != null) e.textContent = tekst; svg.appendChild(e); return e; };
  el('rect', { x: 8, y: 8, width: 1360, height: 752, rx: 22, fill: '#0c0f11', stroke: '#2b3236', 'stroke-width': 4 });
  el('rect', { x: 190, y: 90, width: 996, height: 520, rx: 14, fill: '#07090a', stroke: '#1d2326', 'stroke-width': 3, 'stroke-dasharray': '14 10' });
  const t = { 'font-family': 'Consolas, "Lucida Console", monospace', 'text-anchor': 'middle', 'letter-spacing': 3 };
  el('text', { ...t, x: 688, y: 330, 'font-size': 26, fill: '#4f585d' }, `STANOWISKO ${nr}`);
  el('text', { ...t, x: 688, y: 375, 'font-size': 18, fill: st.wBudowie ? '#ffb347' : '#3a4246' }, st.wBudowie ? `${st.nazwa.toUpperCase()} · W BUDOWIE` : 'WOLNE');
  return { ustaw() {}, zatrzymaj() {} };
}

export function uruchomKokpit(w, start = 0) {
  let d = null, zywy = true, pobrano = 0, i = -1, panel = null;
  const stan = STANOWISKA.map(() => ({ nastawy: null, zmienionoMs: 0, zapis: null }));
  let wysylam = Promise.resolve();
  w.classList.add('widok-kokpit');
  const plotno = h('canvas.kokpit-gwiazdy');
  const miejsce = h('div.kokpit-panel');
  const nazwa = h('div.kokpit-nazwa');
  const komunikat = h('div.kokpit-komunikat', { role: 'status', hidden: true });
  // podpisy strzałek: dokąd prowadzi strzałka (widoczne po najechaniu, css .kokpit-dalej:hover + .kokpit-stanowisko)
  const numer = h('span.kokpit-stanowisko'), numerWstecz = h('span.kokpit-stanowisko');
  const dalej = h('button.kokpit-dalej', { type: 'button', title: 'Następne stanowisko', 'aria-label': 'Następne stanowisko', onclick: () => przelacz((i + 1) % STANOWISKA.length) }, '›');
  const wstecz = h('button.kokpit-dalej.kokpit-wstecz', { type: 'button', title: 'Poprzednie stanowisko', 'aria-label': 'Poprzednie stanowisko', onclick: () => przelacz((i - 1 + STANOWISKA.length) % STANOWISKA.length) }, '‹');
  w.append(h('div.kokpit', plotno, h('img.kokpit-okno', { src: OKNO_KOMRK, alt: '' }), h('div.kokpit-cien'), miejsce, nazwa, komunikat,
    h('div.kokpit-przelacznik', dalej, numer), h('div.kokpit-przelacznik.kokpit-przelacznik-lewy', wstecz, numerWstecz)));
  const zatrzymajGwiazdy = gwiazdyZaSzyba(plotno);

  const pokaz = (tekst) => { komunikat.hidden = !tekst; komunikat.textContent = tekst || ''; };
  const st = () => STANOWISKA[i];

  function wyslij(k, nastawy) {
    const s = STANOWISKA[k];
    wysylam = wysylam.then(() => api(s.zapis, { nastawy })
      .then((r) => { if (zywy && d) s.poZapisie(d, r); if (zywy && i === k) pokaz(''); })
      .catch((e) => { if (zywy) pokaz(e?.message || s.blad); }));
  }
  function zaplanujZapis(k) {
    const z = stan[k];
    clearTimeout(z.zapis);
    z.zapis = setTimeout(() => { z.zapis = null; wyslij(k, z.nastawy); }, ZAPIS_PO_MS);
  }
  function dokonczZapis(k) {
    const z = stan[k];
    if (!z.zapis) return;
    clearTimeout(z.zapis); z.zapis = null;
    wyslij(k, z.nastawy);
  }

  function odswiezPanel() {
    const s = st();
    if (!s?.utworz || !panel) return;
    if (!d?.statek || d.odmowa || !d[s.klucz]) { panel.ustaw({}); return; }
    panel.ustaw(s.dane(d, stan[i].nastawy, pobrano));
  }
  function opisz() {
    const s = st();
    const podpis = (k) => `${k + 1}/${STANOWISKA.length} · ${STANOWISKA[k].nazwa}`;
    numer.textContent = podpis((i + 1) % STANOWISKA.length);
    numerWstecz.textContent = podpis((i - 1 + STANOWISKA.length) % STANOWISKA.length);
    wyczysc(nazwa);
    if (d?.statek) nazwa.append(h('b', d.statek.nazwa), h('span', `${d.statek.klasa || 'Kom\'rk'} · ${s.nazwa.toLowerCase()}`));
    if (!d) return;
    if (!d.statek) pokaz('Nie jesteś na pokładzie Kom\'rka.');
    else pokaz(d.odmowa || (s.utworz && !d[s.klucz]?.sterowanie ? s.podglad : ''));
  }
  function przelacz(k) {
    if (k === i) return;
    if (i >= 0) dokonczZapis(i);
    panel?.zatrzymaj();
    wyczysc(miejsce);
    const svg = document.createElementNS(NS, 'svg');
    miejsce.append(svg);
    i = k;
    const s = st();
    miejsce.classList.toggle('kokpit-panel-wysoki', s.wysoki === true);
    miejsce.classList.toggle('kokpit-panel-najwyzszy', s.wysoki === 2);
    const srodki = {
      akcja: (op, dane) => api(s.zapis, { op, ...dane }).then((r) => { if (zywy && d) { s.poZapisie(d, r); odswiezPanel(); } return r; }),
      odswiez: () => wczytaj(),
    };
    panel = s.utworz
      ? s.utworz(svg, (n) => { stan[k].nastawy = n; stan[k].zmienionoMs = Date.now(); odswiezPanel(); zaplanujZapis(k); }, srodki)
      : pustyPulpit(svg, k + 1, s);
    opisz();
    odswiezPanel();
    if (s.zrodlo && d) wczytaj();
  }

  async function wczytaj() {
    try {
      const s = st();
      const [nowe, dodatkowe] = await Promise.all([api('kokpit_stan'), s?.zrodlo ? api(s.zrodlo).catch(() => null) : null]);
      if (!zywy) return;
      if (s?.zrodlo) {
        if (dodatkowe) { dodatkowe._pobrano = Date.now(); nowe[s.klucz] = dodatkowe; }
        else if (d?.[s.klucz]) nowe[s.klucz] = d[s.klucz];
      }
      d = nowe; pobrano = Date.now();
      STANOWISKA.forEach((s, k) => {
        const z = stan[k];
        if (s.klucz && d[s.klucz]?.nastawy && !z.zapis && Date.now() - z.zmienionoMs > ZAPIS_PO_MS + 2500) z.nastawy = d[s.klucz].nastawy;
      });
      opisz();
      odswiezPanel();
    } catch (e) { if (zywy) pokaz(e?.message || 'Brak łączności z komputerem pokładowym.'); }
  }

  przelacz(Math.max(0, Math.min(STANOWISKA.length - 1, start)));
  const odswiezanie = setInterval(() => { if (document.visibilityState === 'visible') wczytaj(); }, ODSWIEZ_MS);
  wczytaj();

  return () => {
    zywy = false;
    clearInterval(odswiezanie);
    STANOWISKA.forEach((s, k) => { const z = stan[k]; if (z.zapis) { clearTimeout(z.zapis); api(s.zapis, { nastawy: z.nastawy }).catch(() => {}); } });
    panel?.zatrzymaj(); zatrzymajGwiazdy();
  };
}
