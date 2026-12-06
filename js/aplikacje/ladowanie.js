// Lądowanie: konsola prywatnego statku (api/ladowanie.php, narzedzia/planety/MECHANIKA.md 33). Ten sam przycisk co
// „Desant”, ale dla statków bez Sentineli: z lewej kula planety (prototyp w trybie konsoli) ze wszystkimi znanymi
// miejscami z SQL, z prawej lądowiska. Klik na kuli wybiera najbliższe lądowisko. Lot w atmosferze liczy serwer.
// Statek na lądowisku: przelot po niskiej orbicie na inne lądowisko (MECHANIKA.md 34). Nawigacja otwiera konsolę
// z parametrem { lokacja } — lądowiskiem wybranym w pulpicie „Statkiem”.

import { h, wyczysc, terazS, zegarSwiata } from '../rdzen/narzedzia.js';
import { api, odstep } from '../rdzen/api.js';

const IKONA = '<path d="M24 5l5 13 12 9H30l-6 6-6-6H7l12-9z"/><path d="M10 40c8-5 20-5 28 0"/>';
const ORBITY = { krawedz: 'krawędź układu', daleka: 'daleka orbita', srednia: 'średnia orbita', bliska: 'bliska orbita' };
const ODSWIEZ_MS = 10000;
const km = (v) => { const k = Math.round(v); return (k < 0 ? '−' : '') + String(Math.abs(k)).replace(/\B(?=(\d{3})+$)/g, ' '); };
const zegar = (s) => { const t = Math.max(0, Math.ceil(s)); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };

// Nazwa od ciała, przy którym (albo na którym) jest statek: „Księżyc · Nar Shaddaa”, „Planeta · Kuat” (api: `miejsce`).
// Pulpit (js/system.js) ustawia ją po pierwszym odczycie stanu, konsola — po każdym.
const APLIKACJA = {
  id: 'ladowanie',
  nazwa: 'Lądowanie',
  ikona: IKONA,
  dostep: (stan) => !zegarSwiata().instancja && !!stan.ladowanie,

  uruchom(w, ctx) {
    let d = null, zywy = true, numer = 0, roznica = 0, ramka = null, kluczRamki = '', wybrane = Number(ctx?.parametr?.lokacja) || null, czeka = false, ponow = false;
    w.classList.add('widok-desant');
    const kula = h('div.desant-kula');
    const tresc = h('div.desant-tresc');
    const komunikat = h('div', { role: 'status' });
    w.append(h('div.desant', kula, h('div.desant-panel', tresc, komunikat)));

    const teraz = () => terazS() + roznica;
    const pokaz = (tekst, rodzaj = 'blad') => { wyczysc(komunikat); if (tekst) komunikat.append(h(`div.komunikat.${rodzaj}`, tekst)); };
    const doKuli = (dane) => ramka?.contentWindow?.postMessage({ zrodlo: 'desant', ...dane }, location.origin);
    // Cele: z orbity — znane lądowiska; z lądowiska — te, na które da się przelecieć (z km i minutami przelotu).
    const naLadowisku = () => !!d?.statek?.ladowisko;
    const cele = () => {
      const lad = d?.ladowiska || [];
      if (!naLadowisku()) return lad;
      const p = new Map((d.przelot || []).map((c) => [c.id, c]));
      return lad.filter((l) => p.has(l.id)).map((l) => ({ ...l, km_lotu: p.get(l.id).km, minuty: p.get(l.id).minuty }));
    };
    const moznaWybrac = () => d?.rozkazy && !czeka && (naLadowisku() ? cele().length > 0 : !d.odmowa);
    // Na kuli: znane miejsca (żółte) i lądowiska (niebieskie, wybrane zielone). Lądowisko bywa też na liście miejsc.
    function doKuliStan() {
      if (!d?.planeta) return;
      const lad = (d.ladowiska || []).map((l) => ({ nazwa: l.nazwa, x: l.x, y: l.y, l: 1, w: l.id === wybrane ? 1 : 0 }));
      const juz = new Set(lad.map((l) => `${l.nazwa}|${Math.round(l.x)}|${Math.round(l.y)}`));
      const miejsca = (d.miejsca || []).filter((m) => !juz.has(`${m.nazwa}|${Math.round(m.x)}|${Math.round(m.y)}`));
      doKuli({ typ: 'znaczniki', okret: d.statek.nazwa, niebo: d.niebo, lista: [] });
      doKuli({ typ: 'nawigacja', punkt: moznaWybrac(), plan: null, lokacje: [...miejsca, ...lad] });
    }

    function ustawKule() {
      const p = d.planeta, wid = p?.widok;
      const klucz = wid ? `${p.id}|${wid.ziarno}|${JSON.stringify(wid.parametry || null)}` : '';
      if (klucz && klucz === kluczRamki) { doKuliStan(); return; }
      kluczRamki = klucz;
      wyczysc(kula); ramka = null;
      if (!klucz) { kula.append(h('div.desant-brak', d.statek && !p ? (d.odmowa || 'Statek nie jest przy planecie.') : 'Brak odczytu powierzchni planety.')); return; }
      ramka = h('iframe.desant-ramka', { title: `Planeta ${p.nazwa}`,
        src: new URL(`../../narzedzia/planety/prototyp/?konsola=1&planeta=${p.id}#z${wid.ziarno}`, import.meta.url).href });
      kula.append(ramka);
    }

    function przyjmij(nowe) {
      d = nowe; roznica = (d.teraz || terazS()) - terazS();
      const nazwa = d.miejsce || 'Lądowanie', tytul = document.getElementById('pasek-tytul');
      if (tytul && tytul.textContent === APLIKACJA.nazwa) tytul.textContent = nazwa;
      APLIKACJA.nazwa = nazwa;
      if (!d.statek) { wyczysc(kula).append(h('div.desant-brak', 'Nie jesteś na pokładzie statku, który może lądować.')); wyczysc(tresc); kluczRamki = ''; ramka = null; return; }
      if (wybrane && !cele().some((l) => l.id === wybrane)) wybrane = null;
      ustawKule();
      if (!tresc.contains(document.activeElement?.closest?.('select'))) rysuj();
    }
    async function wczytaj() {
      const n = ++numer;
      try { const nowe = await api('ladowanie_stan'); if (zywy && n === numer) przyjmij(nowe); }
      catch (e) { if (zywy && n === numer) pokaz(e.message); }
    }
    async function rozkaz(akcja, dane, ok) {
      czeka = true; pokaz(''); rysuj(); doKuliStan();
      try {
        const r = await api(akcja, dane);
        pokaz(ok(r), 'ok');
        if (r.stan) przyjmij(r.stan);
      } catch (e) { pokaz(e.message); }
      finally { czeka = false; rysuj(); doKuliStan(); }
    }

    const wiersz = (a, b) => h('div.desant-wiersz', h('span', a), h('b', b));
    function rysuj() {
      if (!d?.statek) return;
      const s = d.statek, lad = cele(), l = lad.find((x) => x.id === wybrane);
      const stan = s.ladowisko ? `na lądowisku: ${s.ladowisko}` : s.atmosfera ? ({ ladowanie: 'lot w atmosferze, lądowanie', przelot: 'przelot po niskiej orbicie' }[s.atmosfera.rodzaj] || 'start, wznoszenie')
        : s.podejscie ? ORBITY[s.podejscie] || s.podejscie : 'w przestrzeni';
      const wybor = h('select', { 'aria-label': 'Lądowisko', disabled: !moznaWybrac() || !lad.length, onchange: (e) => { wybrane = Number(e.target.value) || null; rysuj(); doKuliStan(); } },
        h('option', { value: '' }, lad.length ? 'Wybierz lądowisko…' : 'Brak znanych lądowisk'),
        ...lad.map((x) => h('option', { value: x.id, selected: x.id === wybrane }, `${x.nazwa}${x.rodzaj ? ` (${x.rodzaj})` : ''}${x.minuty ? ` · ${km(x.km_lotu)} km · ${x.minuty} min` : ''}`)));
      const bliska = s.podejscie === 'bliska';
      wyczysc(tresc).append(
        h('section', h('h2', d.miejsce || 'Lądowanie'),
          wiersz('Statek', s.nazwa + (s.klasa ? ` · ${s.klasa}` : '')),
          wiersz(d.miejsce?.startsWith('Księżyc') ? 'Księżyc' : 'Planeta', d.planeta?.nazwa || '—'),
          wiersz('Położenie', stan),
          s.atmosfera ? wiersz('Na miejscu za', h('span', { 'data-do': s.atmosfera.do }, zegar(s.atmosfera.do - teraz()))) : null,
          d.rozkazy ? null : h('p.slaby', 'Podgląd. Lądowaniem kieruje właściciel statku albo jego kapitan.'),
          d.rozkazy && d.sterownia === false ? h('p.slaby', 'Statkiem steruje się z kokpitu (na większym statku: z mostka). Przejdź tam w Nawigacji: Idź po statku.') : null,
          d.odmowa ? h('p.slaby', d.odmowa) : null),
        naLadowisku() && d.przelot ? h('section', h('h2', 'Przelot na inne lądowisko'),
          h('p.slaby', 'Statek wzniesie się na niską orbitę i wyląduje na wybranym lądowisku. Wybierz z listy albo wskaż miejsce na planecie.'),
          h('div.rzad', wybor),
          d.rozkazy ? h('div.rzad', h('button.btn.glowny', { type: 'button', disabled: czeka || !l,
            onclick: () => rozkaz('ladowanie_przelot', { lokacja_id: l.id }, (r) => `Start! ${r.ladowisko}: ${km(r.km)} km, przyziemienie za ${zegar((r.koniec || teraz()) - teraz())}.`) },
          l ? `Leć: ${l.nazwa} (${l.minuty} min)` : 'Leć')) : null) : null,
        d.planeta && !s.ladowisko && !s.atmosfera ? h('section', h('h2', 'Lądowisko'),
          h('p.slaby', 'Wybierz z listy albo wskaż miejsce na planecie: wybierze się najbliższe znane lądowisko.'),
          h('div.rzad', wybor),
          l ? h('div', wiersz('Współrzędne', `${km(l.x)} / ${km(l.y)} km`)) : null,
          d.rozkazy ? h('div.rzad',
            !bliska ? h('button.btn', { type: 'button', disabled: czeka || !!d.odmowa, onclick: () => rozkaz('ladowanie_dolot', {}, (r) => `Statek schodzi na bliską orbitę${r.koniec ? ` (${zegar(r.koniec - teraz())})` : ''}.`) }, 'Zejdź na bliską orbitę') : null,
            h('button.btn.glowny', { type: 'button', disabled: czeka || !l || !bliska || !!d.odmowa,
              title: bliska ? '' : 'Do lądowania potrzebna jest bliska orbita.',
              onclick: () => rozkaz('ladowanie_start', { lokacja_id: l.id }, (r) => `Kurs na ${r.ladowisko}. Przyziemienie za ${zegar((r.koniec || teraz()) - teraz())}.`) },
            l ? `Ląduj: ${l.nazwa}` : 'Ląduj')) : null) : null);
    }
    function tik() {
      for (const el of tresc.querySelectorAll('[data-do]')) {
        const s = Number(el.dataset.do) - teraz();
        el.textContent = zegar(s);
        if (s <= 0 && !ponow) { ponow = true; setTimeout(() => { ponow = false; wczytaj(); }, 1500); }
      }
    }

    function odKuli(e) {
      if (!ramka || e.source !== ramka.contentWindow || e.origin !== location.origin || e.data?.zrodlo !== 'planeta' || !d) return;
      if (e.data.typ === 'gotowa') doKuliStan();
      if (e.data.typ === 'punkt' && moznaWybrac() && Number.isFinite(e.data.x) && Number.isFinite(e.data.y)) {
        // Najbliższe znane lądowisko (km po powierzchni w przybliżeniu płaskim; wystarczy do wyboru).
        let naj = null, min = Infinity;
        for (const l of cele()) { const o = Math.hypot(l.x - e.data.x, l.y - e.data.y); if (o < min) { min = o; naj = l; } }
        if (naj) { wybrane = naj.id; pokaz(`Najbliższe lądowisko: ${naj.nazwa} (${km(min)} km od wskazanego miejsca).`, 'ok'); rysuj(); doKuliStan(); }
      }
    }
    addEventListener('message', odKuli);
    const sekunda = setInterval(tik, 1000);
    const odswiezanie = setInterval(() => { if (document.visibilityState === 'visible' && !czeka) wczytaj(); }, odstep(ODSWIEZ_MS));
    wczytaj();

    return () => {
      zywy = false; numer++;
      clearInterval(sekunda); clearInterval(odswiezanie);
      removeEventListener('message', odKuli);
      ramka?.remove(); ramka = null;
    };
  },
};

export default APLIKACJA;
