// Kokpit: panel pokładowy myśliwca-transportowca Kom'rk (api/kokpit.php). Ikona jest na pulpicie, gdy postać jest
// na pokładzie Kom'rka; panel działa w kokpicie. Za szybą gwiazdy, przed nią panel z 7 ekranami (kokpit_panel.js).
// Ekran, do którego gra nie ma danych (liczniki bez zgody kapitana, radar bez migracji), jest przygaszony.
// Uzbrojenia gra jeszcze nie liczy: poza aktywną bitwą broń jest zabezpieczona, w bitwie tylko gotowa (bez ciepła i amunicji).

import { h, wyczysc, terazS, zegarSwiata } from '../rdzen/narzedzia.js';
import { api } from '../rdzen/api.js';
import { utworzPanelKomrk, gwiazdyZaSzyba, OKNO_KOMRK } from './kokpit_panel.js';

const IKONA = '<path d="M6 30l8-16h20l8 16"/><path d="M14 14l6 16M34 14l-6 16"/><path d="M4 30h40v6H4z"/><path d="M12 40h6M30 40h6"/>';
const ODSWIEZ_MS = 6000;
const ORBITY = { bliska: 'BLISKA', srednia: 'ŚREDNIA', daleka: 'DALEKA', krawedz: 'KRAWĘDŹ' };
const ETAPY_SKOKU = ['Obliczenia skoku', 'Obrót na kurs skoku', 'Lot do punktu skoku'];
const duze = (s) => String(s ?? '').toLocaleUpperCase('pl');
const zegar = (s) => { const t = Math.max(0, Math.round(s)); const p = (n) => String(n).padStart(2, '0'); return t >= 3600 ? `${Math.floor(t / 3600)}:${p(Math.floor(t % 3600 / 60))}:${p(t % 60)}` : `${p(Math.floor(t / 60))}:${p(t % 60)}`; };
const hash = (s) => { let x = 0; for (const z of String(s)) x = (x * 31 + z.charCodeAt(0)) | 0; return Math.abs(x); };

// Dane z serwera → dane panelu (opis pól: kokpit_panel.js).
export function naPanel(d, teraz, poprzedni = null) {
  const l = d.liczniki || null, n = d.naped || null, r = d.ruch || {}, bitwa = !!d.bitwa;
  const odl = l?.odliczanie || null;
  const atm = r.atmosfera && r.atmosfera.do > teraz ? r.atmosfera : null;
  const lot = r.podswietlny && r.podswietlny.od <= teraz && r.podswietlny.do > teraz ? r.podswietlny : null;
  const manewr = r.manewr && r.manewr.do > teraz ? r.manewr : null;
  const nadprzestrzen = !!r.skok?.w_nadprzestrzeni, skok = !!r.skok;

  // Kurs: w czasie manewru między kursem startowym a docelowym (krótszą drogą).
  let kurs = Number(r.kurs) || 0, przechyl = 0, pochyl = 0;
  if (manewr) {
    const f = Math.max(0, Math.min(1, (teraz - manewr.od) / Math.max(1, manewr.do - manewr.od)));
    const roz = ((manewr.cel - manewr.start + 540) % 360) - 180;
    kurs = manewr.start + roz * f; przechyl = roz > 0 ? -15 : 15;
  }
  if (atm) pochyl = atm.rodzaj === 'ladowanie' ? -10 : 12;
  else if (r.wznosi) pochyl = 15;

  let stan, ciag;
  if (nadprzestrzen) { stan = 'NADPRZESTRZEŃ'; ciag = .6; }
  else if (atm) { stan = { ladowanie: 'ZEJŚCIE W ATMOSFERZE', start: 'WZNOSZENIE', przelot: 'PRZELOT NAD PLANETĄ' }[atm.rodzaj] || 'LOT W ATMOSFERZE'; ciag = .8; }
  else if (r.na_ladowisku) { stan = 'LĄDOWISKO: ' + duze(r.na_ladowisku); ciag = 0; }
  else if (r.wznosi) { stan = 'WZNOSZENIE'; ciag = 1; }
  else if (skok) { stan = 'PRZYGOTOWANIE SKOKU'; ciag = .4; }
  else if (manewr) { stan = `OBRÓT NA KURS ${Math.round(((manewr.cel % 360) + 360) % 360)}°`; ciag = .35; }
  else if (lot) { stan = 'LOT → ' + duze(lot.planeta || 'PUNKT'); ciag = .85; }
  else if (r.planeta) { stan = `ORBITA ${ORBITY[r.podejscie] || ''} · ${duze(r.planeta)}`; ciag = .1; }
  else { stan = 'DRYF W PRZESTRZENI'; ciag = .05; }

  // Hipernapęd: etap skoku z liczników; bez liczników — tylko czy trwa.
  const klasa = n?.klasa_hipernapedu ? `KLASA ${String(n.klasa_hipernapedu).replace('.', ',')}` : '';
  let hiper;
  if (odl && (ETAPY_SKOKU.includes(odl.etykieta) || odl.etykieta === 'Wyjście z nadprzestrzeni')) {
    const postep = odl.od ? (teraz - odl.od) / Math.max(1, odl.koniec - odl.od) : null;
    hiper = { postep, stan: duze(odl.etykieta), gotowy: false, cel: (nadprzestrzen ? 'WYJŚCIE ZA ' : 'ZA ') + zegar(odl.koniec - teraz), klasa };
  } else if (nadprzestrzen) hiper = { postep: null, stan: 'W NADPRZESTRZENI', gotowy: false, cel: '', klasa };
  else if (n) hiper = (n.sprawnosc_hipernapedu ?? 100) > 0
    ? { postep: 1, stan: 'GOTOWY', gotowy: true, cel: `SPRAWNOŚĆ ${Math.round(n.sprawnosc_hipernapedu ?? 100)}%`, klasa }
    : { postep: 0, stan: 'USZKODZONY', gotowy: false, cel: '', klasa };
  else hiper = { postep: null, stan: skok ? 'SKOK W TOKU' : '', gotowy: false, cel: '', klasa };

  // Radar i najbliższy kontakt (wróg ma pierwszeństwo).
  let radar = null, cel = null;
  if (d.radar) {
    const z = Math.max(1e-6, d.radar.zasieg_pc);
    const typ = (s) => s === 'wrog' ? 'wrog' : s === 'sojusznik' || s === 'wlasny' ? 'swoj' : 'nieznany';
    radar = { zasieg: `${String(d.radar.zasieg_pc).replace('.', ',')} PC`, kontakty: d.radar.kontakty.map((k) => ({
      klucz: k.klucz, typ: typ(k.strona), a: -k.namiar * Math.PI / 180,
      r: k.blisko ? .12 + (hash(k.klucz) % 12) / 100 : .25 + .7 * Math.min(1, k.pc / z) })) };
    const k = d.radar.kontakty.find((x) => x.strona === 'wrog') || d.radar.kontakty[0];
    if (k) cel = { nazwa: duze(k.nazwa) || 'NIEZNANY', klasa: duze(k.klasa), odleglosc: k.blisko ? 'TA SAMA ORBITA' : `${k.pc.toFixed(2).replace('.', ',')} PC`,
      iff: k.strona === 'wrog' ? 'WRÓG' : typ(k.strona) === 'swoj' ? 'SWÓJ' : 'NEUTRALNY', wrog: k.strona === 'wrog',
      os: null, kad: null, ksztalt: /tie/i.test(k.klasa || k.nazwa) ? 'tie' : 'statek', czas: k.blisko ? 'W ZASIĘGU' : 'POZA ZASIĘGIEM' };
  }

  const hiperAktywny = !!odl && ETAPY_SKOKU.includes(odl.etykieta);
  const moc = l ? { reaktor: (l.reaktor ?? 0) / 100, paliwo: l.paliwo != null ? l.paliwo / 100 : 0,
    mw: n?.moc_reaktora != null ? n.moc_reaktora * (l.reaktor ?? 0) / 100 : null,
    przydzial: { SILNIKI: ciag * .45, 'OSŁONY': (l.oslony ?? 0) > 0 ? (bitwa ? .4 : .12) : 0, 'BROŃ': bitwa ? .35 : 0, SYSTEMY: .1 + (hiperAktywny || nadprzestrzen ? .3 : 0) } } : null;
  const os = l?.oslony != null ? l.oslony / 100 : null, kad = l?.kadlub != null ? l.kadlub / 100 : null;
  const L = d.ladownia;
  const zejscie = atm?.rodzaj === 'ladowanie';
  return {
    moc, radar, cel,
    lot: { kurs, przechyl, pochyl, predkosc: lot ? lot.predkosc_kms : nadprzestrzen ? null : r.na_ladowisku ? 0 : null, jednostka: lot ? 'KM/S' : '', ciag, stan, hiper },
    bron: { aktywna: bitwa, laserL: 0, laserP: 0, ogien: false, rakiety: null, rakietyMaks: 8, tryb: bitwa ? 'SPRZĘŻONY' : 'BEZPIECZNIK' },
    oslony: os == null ? null : { P: os, T: os, L: os, Pr: os },
    kadlub: kad == null ? null : { dziob: kad, kokpit: kad, ladownia: kad, lewe: kad, prawe: kad, silniki: kad },
    skrzydla: atm || r.na_ladowisku ? 2 : bitwa ? 1 : 0,
    ladownia: L ? { osoby: L.osoby, miejsca: L.miejsca, ladunek: L.ladunek ? `${L.ladunek} POZ.` : 'PUSTA', rampa: !!r.na_ladowisku,
      atmosfera: r.na_ladowisku ? 'GRODZIE OTWARTE' : 'HERMETYCZNA',
      stan: zejscie ? '▼ ZEJŚCIE ▼' : bitwa ? 'ALARM BOJOWY' : r.na_ladowisku ? 'POSTÓJ' : 'GOTOWOŚĆ', alarm: zejscie || bitwa } : null,
    // Trafienie: spadek osłon albo kadłuba od poprzedniego odczytu.
    alarm: !!poprzedni && ((os != null && poprzedni.os != null && os < poprzedni.os) || (kad != null && poprzedni.kad != null && kad < poprzedni.kad)),
    _os: os, _kad: kad,
  };
}

export default {
  id: 'kokpit',
  nazwa: 'Kokpit',
  ikona: IKONA,
  dostep: (stan) => !zegarSwiata().instancja && !!stan.kokpit,

  uruchom(w) {
    let d = null, zywy = true, roznica = 0, poprzedni = null;
    w.classList.add('widok-kokpit');
    const plotno = h('canvas.kokpit-gwiazdy');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const nazwa = h('div.kokpit-nazwa');
    const komunikat = h('div.kokpit-komunikat', { role: 'status', hidden: true });
    w.append(h('div.kokpit', plotno, h('img.kokpit-okno', { src: OKNO_KOMRK, alt: '' }), h('div.kokpit-cien'), h('div.kokpit-panel', svg), nazwa, komunikat));
    const zatrzymajGwiazdy = gwiazdyZaSzyba(plotno);
    const panel = utworzPanelKomrk(svg);
    panel.ustaw({});
    const teraz = () => terazS() + roznica;

    function pokaz(tekst) { komunikat.hidden = !tekst; komunikat.textContent = tekst || ''; }
    function odswiezPanel() {
      if (!d?.statek || d.odmowa) return;
      const dane = naPanel(d, teraz(), poprzedni);
      poprzedni = { os: dane._os, kad: dane._kad };
      panel.ustaw(dane);
    }
    async function wczytaj() {
      try {
        const nowe = await api('kokpit_stan');
        if (!zywy) return;
        d = nowe; roznica = (Number(d.teraz) || terazS()) - terazS();
        wyczysc(nazwa);
        if (!d.statek) { pokaz('Nie jesteś na pokładzie Kom\'rka.'); panel.ustaw({}); return; }
        nazwa.append(h('b', d.statek.nazwa), h('span', d.statek.klasa || 'Kom\'rk'));
        pokaz(d.odmowa || (!d.liczniki ? 'Wskaźniki okrętu widzi kapitan albo gość za jego zgodą.' : ''));
        if (d.odmowa) panel.ustaw({}); else odswiezPanel();
      } catch (e) { if (zywy) pokaz(e?.message || 'Brak łączności z komputerem pokładowym.'); }
    }
    const sekunda = setInterval(odswiezPanel, 1000);
    const odswiezanie = setInterval(() => { if (document.visibilityState === 'visible') wczytaj(); }, ODSWIEZ_MS);
    wczytaj();

    return () => {
      zywy = false;
      clearInterval(sekunda); clearInterval(odswiezanie);
      panel.zatrzymaj(); zatrzymajGwiazdy();
    };
  },
};
