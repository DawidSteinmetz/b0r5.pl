// Kokpit: konsola osłon myśliwca-transportowca Kom'rk (api/kokpit.php). Ikona jest na pulpicie, gdy postać jest
// na pokładzie Kom'rka; konsola działa w kokpicie. Za szybą gwiazdy, przed nią panel (kokpit_panel.js): radar osłon,
// odczyty burt i ikony na ekranie, a suwaki, pokrętła i przełączniki ramki sterują osłonami.
// Ruch kontrolki od razu zmienia panel; zapis idzie na serwer po chwili (kilka ruchów = jeden zapis). Kto nie ma
// prawa sterować, widzi nastawy, ale kontrolki się nie ruszają.

import { h, wyczysc, zegarSwiata } from '../rdzen/narzedzia.js';
import { api } from '../rdzen/api.js';
import { utworzPanelKomrk, gwiazdyZaSzyba, OKNO_KOMRK } from './kokpit_panel.js';

const IKONA = '<path d="M6 30l8-16h20l8 16"/><path d="M14 14l6 16M34 14l-6 16"/><path d="M4 30h40v6H4z"/><path d="M12 40h6M30 40h6"/>';
const ODSWIEZ_MS = 6000;
const ZAPIS_PO_MS = 400;
const hash = (s) => { let x = 0; for (const z of String(s)) x = (x * 31 + z.charCodeAt(0)) | 0; return Math.abs(x); };

// Kontakty radaru z serwera → echa panelu: a (rad, 0 = dziób, dodatnie w prawo), r (0–1 zasięgu).
export function echaRadaru(radar) {
  if (!radar) return null;
  const z = Math.max(1e-6, radar.zasieg_pc);
  const typ = (s) => (s === 'wrog' ? 'wrog' : s === 'sojusznik' || s === 'wlasny' ? 'swoj' : 'nieznany');
  return { zasieg: `${String(radar.zasieg_pc).replace('.', ',')} PC`, kontakty: radar.kontakty.map((k) => ({
    klucz: k.klucz, typ: typ(k.strona), a: -k.namiar * Math.PI / 180,
    r: k.blisko ? 0.04 + (hash(k.klucz) % 8) / 100 : Math.min(1, k.pc / z) })) };
}

export default {
  id: 'kokpit',
  nazwa: 'Kokpit',
  ikona: IKONA,
  dostep: (stan) => !zegarSwiata().instancja && !!stan.kokpit,

  uruchom(w) {
    let d = null, zywy = true, nastawy = null, zapis = null, zmienionoMs = 0, wysylam = Promise.resolve();
    w.classList.add('widok-kokpit');
    const plotno = h('canvas.kokpit-gwiazdy');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const nazwa = h('div.kokpit-nazwa');
    const komunikat = h('div.kokpit-komunikat', { role: 'status', hidden: true });
    w.append(h('div.kokpit', plotno, h('img.kokpit-okno', { src: OKNO_KOMRK, alt: '' }), h('div.kokpit-cien'), h('div.kokpit-panel', svg), nazwa, komunikat));
    const zatrzymajGwiazdy = gwiazdyZaSzyba(plotno);
    const panel = utworzPanelKomrk(svg, { zmiana: (n) => { nastawy = n; zmienionoMs = Date.now(); odswiezPanel(); zaplanujZapis(); } });

    const pokaz = (tekst) => { komunikat.hidden = !tekst; komunikat.textContent = tekst || ''; };
    function odswiezPanel() {
      if (!d?.statek || d.odmowa) { panel.ustaw({}); return; }
      const l = d.liczniki;
      // Liczniki serwera mają już pobór zapisanych osłon; panel dolicza pobór bieżących nastaw do „bazy”.
      const baza = l?.reaktor != null ? Math.max(0, l.reaktor / 100 - (d.oslony?.pobor ?? 0)) : null;
      panel.ustaw({ nastawy, sterowanie: !!d.oslony?.sterowanie, radar: echaRadaru(d.radar), reaktor: baza,
        kadlub: l?.kadlub != null ? l.kadlub / 100 : null });
    }
    function zaplanujZapis() {
      clearTimeout(zapis);
      zapis = setTimeout(() => {
        zapis = null;
        const wyslij = nastawy;
        wysylam = wysylam.then(() => api('kokpit_oslony', { nastawy: wyslij })
          .then((r) => { if (zywy && d?.oslony) d.oslony.pobor = r.pobor; pokaz(''); })
          .catch((e) => { if (zywy) pokaz(e?.message || 'Nie udało się zapisać nastaw osłon.'); }));
      }, ZAPIS_PO_MS);
    }
    async function wczytaj() {
      try {
        const nowe = await api('kokpit_stan');
        if (!zywy) return;
        d = nowe;
        // Własny ruch kontrolką wygrywa z odczytem, dopóki nie zapisze się na serwerze.
        if (d.oslony?.nastawy && Date.now() - zmienionoMs > ZAPIS_PO_MS + 2500) nastawy = d.oslony.nastawy;
        wyczysc(nazwa);
        if (!d.statek) { pokaz('Nie jesteś na pokładzie Kom\'rka.'); odswiezPanel(); return; }
        nazwa.append(h('b', d.statek.nazwa), h('span', d.statek.klasa || 'Kom\'rk'));
        pokaz(d.odmowa || (!d.oslony?.sterowanie ? 'Podgląd: osłonami steruje właściciel statku albo kapitan.' : ''));
        odswiezPanel();
      } catch (e) { if (zywy) pokaz(e?.message || 'Brak łączności z komputerem pokładowym.'); }
    }
    const odswiezanie = setInterval(() => { if (document.visibilityState === 'visible') wczytaj(); }, ODSWIEZ_MS);
    wczytaj();

    return () => {
      zywy = false;
      clearInterval(odswiezanie);
      if (zapis) { clearTimeout(zapis); if (nastawy) api('kokpit_oslony', { nastawy }).catch(() => {}); }
      panel.zatrzymaj(); zatrzymajGwiazdy();
    };
  },
};
