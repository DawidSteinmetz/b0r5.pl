// Reaktor: pulpit głównego reaktora Kom'rka (api/kokpit.php: kokpit_stan → `reaktor`, zapis kokpit_reaktor).
// Ikona jest na pulpicie obok Kokpitu (na pokładzie Kom'rka); pulpit działa w kokpicie. Za szybą gwiazdy, przed nią
// panel (reaktor_panel.js): rdzenie R1–R4 i rdzeń główny na ekranie, suwaki Hz i podziału mocy, pokrętła chłodzenia,
// przełączniki rdzeni, tłumienia i zrzutu ciepła, cztery przyciski programów. Zapis jak w Kokpicie: po chwili od ruchu.

import { h, wyczysc, zegarSwiata } from '../rdzen/narzedzia.js';
import { api } from '../rdzen/api.js';
import { gwiazdyZaSzyba, OKNO_KOMRK } from './kokpit_panel.js';
import { utworzPanelReaktora } from './reaktor_panel.js';

const IKONA = '<circle cx="24" cy="24" r="8"/><circle cx="24" cy="24" r="17"/><path d="M24 7v9M24 32v9M7 24h9M32 24h9"/>';
const ODSWIEZ_MS = 6000;
const ZAPIS_PO_MS = 400;

export default {
  id: 'reaktor',
  nazwa: 'Reaktor',
  ikona: IKONA,
  dostep: (stan) => !zegarSwiata().instancja && !!stan.kokpit,

  uruchom(w) {
    let d = null, zywy = true, nastawy = null, zapis = null, zmienionoMs = 0, wysylam = Promise.resolve(), pobrano = 0;
    w.classList.add('widok-kokpit');
    const plotno = h('canvas.kokpit-gwiazdy');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const nazwa = h('div.kokpit-nazwa');
    const komunikat = h('div.kokpit-komunikat', { role: 'status', hidden: true });
    w.append(h('div.kokpit', plotno, h('img.kokpit-okno', { src: OKNO_KOMRK, alt: '' }), h('div.kokpit-cien'), h('div.kokpit-panel', svg), nazwa, komunikat));
    const zatrzymajGwiazdy = gwiazdyZaSzyba(plotno);
    const panel = utworzPanelReaktora(svg, { zmiana: (n) => { nastawy = n; zmienionoMs = Date.now(); odswiezPanel(); zaplanujZapis(); } });

    const pokaz = (tekst) => { komunikat.hidden = !tekst; komunikat.textContent = tekst || ''; };
    function odswiezPanel() {
      if (!d?.statek || d.odmowa || !d.reaktor) { panel.ustaw({}); return; }
      const l = d.liczniki;
      // Liczniki serwera: obciążenie względem mocy z zapisanych nastaw; zapotrzebowanie w jednostkach mocy panelu.
      const zap = l?.reaktor != null ? (l.reaktor / 100) * d.reaktor.moc : null;
      panel.ustaw({ nastawy, sterowanie: !!d.reaktor.sterowanie, teraz: d.teraz + (Date.now() - pobrano) / 1000,
        zapotrzebowanie: zap, kadlub: l?.kadlub != null ? l.kadlub / 100 : null });
    }
    function zaplanujZapis() {
      clearTimeout(zapis);
      zapis = setTimeout(() => {
        zapis = null;
        const wyslij = nastawy;
        wysylam = wysylam.then(() => api('kokpit_reaktor', { nastawy: wyslij })
          .then((r) => { if (zywy && d?.reaktor) d.reaktor.moc = r.moc; pokaz(''); })
          .catch((e) => { if (zywy) pokaz(e?.message || 'Nie udało się zapisać nastaw reaktora.'); }));
      }, ZAPIS_PO_MS);
    }
    async function wczytaj() {
      try {
        const nowe = await api('kokpit_stan');
        if (!zywy) return;
        d = nowe; pobrano = Date.now();
        // Własny ruch kontrolką wygrywa z odczytem, dopóki nie zapisze się na serwerze.
        if (d.reaktor?.nastawy && Date.now() - zmienionoMs > ZAPIS_PO_MS + 2500) nastawy = d.reaktor.nastawy;
        wyczysc(nazwa);
        if (!d.statek) { pokaz('Nie jesteś na pokładzie Kom\'rka.'); odswiezPanel(); return; }
        nazwa.append(h('b', d.statek.nazwa), h('span', `${d.statek.klasa || 'Kom\'rk'} · główny reaktor`));
        pokaz(d.odmowa || (!d.reaktor?.sterowanie ? 'Podgląd: reaktorem steruje właściciel statku albo kapitan.' : ''));
        odswiezPanel();
      } catch (e) { if (zywy) pokaz(e?.message || 'Brak łączności z komputerem pokładowym.'); }
    }
    const odswiezanie = setInterval(() => { if (document.visibilityState === 'visible') wczytaj(); }, ODSWIEZ_MS);
    wczytaj();

    return () => {
      zywy = false;
      clearInterval(odswiezanie);
      if (zapis) { clearTimeout(zapis); if (nastawy) api('kokpit_reaktor', { nastawy }).catch(() => {}); }
      panel.zatrzymaj(); zatrzymajGwiazdy();
    };
  },
};
