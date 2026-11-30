// Desant: konsola pokładowa ISD (api/desant.php, narzedzia/planety/MECHANIKA.md 26). Z lewej kula planety: prototyp
// planety w trybie konsoli (?konsola=1), który tylko przekazuje wskazane lądowisko. Rozkazy wykonuje serwer.

import { h, wyczysc, terazS, zegarSwiata } from '../rdzen/narzedzia.js';
import { api } from '../rdzen/api.js';

const IKONA = '<path d="M24 5l5 13 12 9H30l-6 6-6-6H7l12-9z"/><path d="M10 40c8-5 20-5 28 0"/>';
const ETAPY = { hangar: 'Wyjście z hangaru', dolot: 'Dolot na bliską orbitę', przelot: 'Przelot nad cel', atmosfera: 'Wejście w atmosferę' };
const ROLE = { mg: 'Dowodzenie: dowództwo', kapitan: 'Dowodzenie: kapitan', zastepca: 'Dowodzenie: pierwszy oficer, kapitana nie ma na pokładzie',
  zaloga: 'Podgląd. Rozkazy wydaje kapitan, a pod jego nieobecność pierwszy oficer.' };
const ODSWIEZ_MS = 10000;
const zegar = (s) => { const t = Math.max(0, Math.ceil(s)); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };

export default {
  id: 'desant',
  nazwa: 'Desant',
  ikona: IKONA,
  dostep: (stan) => !zegarSwiata().instancja && !!stan.desant?.okrety?.length,

  uruchom(w) {
    let d = null, zywy = true, numer = 0, numerPlanu = 0, wRozkazie = false, okret = null, cel = null, plan = null;
    let roznica = 0, ramka = null, kluczRamki = '', ponowPo = 0, podpis = '';
    w.classList.add('widok-desant');
    const kula = h('div.desant-kula');
    const panel = h('div.desant-panel');
    const komunikat = h('div', { role: 'status' });
    const tresc = h('div.desant-tresc');
    panel.append(tresc, komunikat);
    w.append(h('div.desant', kula, panel));

    const teraz = () => terazS() + roznica;
    const pokaz = (tekst, rodzaj = 'blad') => { wyczysc(komunikat); if (tekst) komunikat.append(h(`div.komunikat.${rodzaj}`, tekst)); };
    const doKuli = (dane) => ramka?.contentWindow?.postMessage({ zrodlo: 'desant', ...dane }, location.origin);
    const znaczniki = () => doKuli({ typ: 'znaczniki', okret: d.okret.nazwa, lista: d.desanty.filter((x) => x.planeta_id === d.planeta?.id).map((x) => ({ x: x.x, y: x.y, nazwa: x.nazwa, stan: x.stan })) });
    const zapomnijCel = () => { cel = plan = null; numerPlanu++; doKuli({ typ: 'bez_celu' }); };

    // Kula ładuje się tylko przy zmianie planety albo jej wyglądu.
    function ustawKule() {
      const p = d.planeta, klucz = p?.widok ? `${p.id}|${p.widok.ziarno}|${JSON.stringify(p.widok.parametry || null)}` : '';
      if (klucz && klucz === kluczRamki) { znaczniki(); return; }
      if (klucz !== kluczRamki || !klucz) zapomnijCel();
      kluczRamki = klucz;
      wyczysc(kula); ramka = null;
      if (!klucz) { kula.append(h('div.desant-brak', d.odmowa || 'Brak odczytu powierzchni.')); return; }
      ramka = h('iframe.desant-ramka', { title: `Planeta ${p.nazwa}`, src: new URL(`../../narzedzia/planety/prototyp/?konsola=1#z${p.widok.ziarno}`, import.meta.url).href });
      kula.append(ramka);
    }

    function przyjmij(nowe) {
      d = nowe; roznica = d.teraz - terazS(); okret = d.okret.id;
      ustawKule();
      if (cel && (!d.rozkazy || d.odmowa)) zapomnijCel();
      const nowyPodpis = JSON.stringify({ ...d, teraz: 0, cel, plan, wRozkazie });
      if (nowyPodpis !== podpis && !panel.contains(document.activeElement?.closest?.('select'))) rysuj();   // nie zwijaj otwartej listy
      tik();
    }
    async function wczytaj() {
      const n = ++numer;
      try {
        const nowe = await api('desant_stan', undefined, okret ? { okret } : {});
        if (!zywy || n !== numer || wRozkazie) return;
        if (!nowe.okrety?.length) { wyczysc(tresc).append(h('div.desant-brak', 'Konsola nie ma połączenia z hangarem.')); return; }
        przyjmij({ ...nowe, lista: nowe.okrety });
      } catch (e) { if (zywy && n === numer) pokaz(e.message); }
    }
    async function rozkaz(akcja, dane, gotowe) {
      if (wRozkazie) return;
      wRozkazie = true; numer++; pokaz(''); rysuj();
      let nowe = null;
      try { nowe = await api(akcja, dane); } catch (e) { if (zywy) pokaz(e.message); }
      wRozkazie = false;
      if (!zywy) return;
      if (nowe) { if (akcja === 'desant_start') zapomnijCel(); pokaz(gotowe(nowe), 'ok'); przyjmij({ ...nowe, lista: d.lista }); rysuj(); }
      else { rysuj(); wczytaj(); }                           // odmowa: stan mógł się zmienić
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

    const wiersz = (nazwa, wartosc) => h('div.desant-wiersz', h('span', nazwa), h('b', wartosc));
    function sekcjaCelu() {
      if (d.odmowa) return d.planeta?.widok ? h('div.desant-odmowa', d.odmowa) : null;     // bez kuli powód jest już w jej miejscu
      if (!d.rozkazy) return null;
      if (!d.sentinele.w_hangarze) return h('div.desant-odmowa', 'Wszystkie Sentinele są poza hangarem.');
      if (!cel) return h('div.slaby', 'Wskaż lądowisko na planecie.');
      return h('div',
        ...(plan ? [...Object.entries(ETAPY).filter(([k]) => plan[k]).map(([k, n]) => wiersz(n, zegar(plan[k]))), wiersz('Razem', zegar(plan.razem))] : [h('div.slaby', 'Komputer liczy podejście…')]),
        h('div.rzad', h('button.przycisk', { type: 'button', disabled: !plan || wRozkazie,
          onclick: () => rozkaz('desant_start', { okret, planeta_id: d.planeta.id, x: cel.x, y: cel.y }, (r) => `Sentinel ${r.numer} opuszcza hangar.`) }, 'Wyślij Sentinela'),
        h('button.przycisk.drugi', { type: 'button', disabled: wRozkazie, onclick: () => { zapomnijCel(); rysuj(); } }, 'Zmień cel')));
    }
    function sentinel(x) {
      const wolno = d.rozkazy && x.stan === 'na_powierzchni' && x.przy_okrecie;
      return h('div.desant-prom', { 'data-prom': x.id },
        h('div.desant-wiersz', h('span', `${x.nazwa} · ${x.planeta}`), h('b', { 'data-czas': '' })),
        h('div.desant-etap', { 'data-etap': '' }),
        h('div.desant-pasek', h('i', { 'data-pasek': '' })),
        x.stan !== 'w_locie' && !x.przy_okrecie ? h('div.desant-odmowa', 'Okręt nie jest przy tej planecie.') : null,
        wolno ? h('button.przycisk.maly.drugi', { type: 'button', disabled: wRozkazie, onclick: () => rozkaz('desant_powrot', { id: x.id }, () => `${x.nazwa} wraca na okręt.`) }, 'Powrót na okręt') : null);
    }
    function sekcjaZastepcy() {
      if (!d.zaloga) return null;
      const obecny = d.zastepca && !d.zaloga.some((k) => k.login === d.zastepca) ? [{ login: d.zastepca, postac: `${d.zastepca} (poza pokładem)` }] : [];
      const wybor = h('select', { 'aria-label': 'Pierwszy oficer', disabled: wRozkazie }, h('option', { value: '' }, 'nie wyznaczono'),
        ...[...obecny, ...d.zaloga].map((k) => h('option', { value: k.login }, k.postac)));
      wybor.value = d.zastepca || '';
      return h('section', h('h2', 'Pierwszy oficer'), h('div.rzad', wybor, h('button.przycisk.maly.drugi', { type: 'button', disabled: wRozkazie, onclick: () => {
        if (wybor.value === (d.zastepca || '')) return;
        rozkaz('desant_zastepca', { okret, login: wybor.value }, (r) => (r.zastepca ? 'Pierwszy oficer wyznaczony.' : 'Pierwszy oficer odwołany.'));
      } }, 'Wyznacz')));
    }
    function rysuj() {
      if (!d || !zywy) return;
      podpis = JSON.stringify({ ...d, teraz: 0, cel, plan, wRozkazie });
      const okrety = d.lista.length > 1 ? h('select', { 'aria-label': 'Okręt', disabled: wRozkazie, onchange: (e) => { okret = Number(e.target.value); pokaz(''); e.target.blur(); wczytaj(); } },
        ...d.lista.map((o) => h('option', { value: o.id }, o.nazwa))) : h('h2', d.okret.nazwa);
      if (d.lista.length > 1) okrety.value = String(d.okret.id);
      wyczysc(tresc).append(...[
        h('section', okrety, d.planeta ? wiersz('Orbita', d.planeta.nazwa) : null, h('div.slaby', ROLE[d.rola]),
          h('div.desant-hangar', { role: 'img', 'aria-label': `Sentinele w hangarze: ${d.sentinele.w_hangarze} z ${d.sentinele.razem}` },
            ...Array.from({ length: d.sentinele.razem }, (_, i) => h('i' + (d.desanty.some((x) => x.numer === i + 1) ? '' : '.gotowy'), String(i + 1)))),
          wiersz('Sentinele w hangarze', `${d.sentinele.w_hangarze} z ${d.sentinele.razem}`)),
        h('section', h('h2', 'Lądowisko'), sekcjaCelu()),
        h('section', h('h2', 'Sentinele w akcji'), ...(d.desanty.length ? d.desanty.map(sentinel) : [h('div.slaby', 'Brak.')])),
        sekcjaZastepcy(),
      ].filter(Boolean));
      tik();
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
        el.querySelector('[data-etap]').textContent = etap;
        el.querySelector('[data-czas]').textContent = doT ? zegar(doT - t) : '';
        el.querySelector('[data-pasek]').style.width = doT ? `${Math.min(100, Math.max(0, (t - od) / Math.max(1, doT - od) * 100))}%` : '100%';
        if (doT && t >= doT) koniec = true;
      }
      if (koniec && performance.now() > ponowPo) { ponowPo = performance.now() + 3000; wczytaj(); }
    }

    function odKuli(e) {
      if (!ramka || e.source !== ramka.contentWindow || e.origin !== location.origin || e.data?.zrodlo !== 'planeta' || !d) return;
      if (e.data.typ === 'gotowa') { znaczniki(); if (!cel) doKuli({ typ: 'bez_celu' }); }
      if (e.data.typ === 'skan' && d.odmowa) wczytaj();             // pierwszy skan odblokowuje desant
      if (e.data.typ === 'cel' && Number.isFinite(e.data.x) && Number.isFinite(e.data.y)) {
        if (!d.rozkazy || d.odmowa || !d.sentinele.w_hangarze || wRozkazie) { doKuli({ typ: 'bez_celu' }); return; }
        cel = { x: e.data.x, y: e.data.y }; pokaz(''); policzPlan();
      }
    }
    addEventListener('message', odKuli);
    const sekunda = setInterval(tik, 1000);
    const odswiezanie = setInterval(() => { if (document.visibilityState === 'visible' && !wRozkazie) wczytaj(); }, ODSWIEZ_MS);
    wczytaj();

    return () => {
      zywy = false; numer++; numerPlanu++;
      clearInterval(sekunda); clearInterval(odswiezanie);
      removeEventListener('message', odKuli);
      ramka?.remove(); ramka = null;
    };
  },
};
