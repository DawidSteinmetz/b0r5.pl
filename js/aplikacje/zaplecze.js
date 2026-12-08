// Zaplecze: wydobycie, magazyny i partie prowadzone przez poruczników (api/zaplecze.php). Widzi je właściciel i MG.

import { h, wyczysc, dataKrotka, zegarSwiata } from '../rdzen/narzedzia.js';
import { api, odstep } from '../rdzen/api.js';

const IKONA = '<path d="M6 40h36"/><path d="M10 40V24l10 6v-6l10 6V12h8v28"/><path d="M16 35h4M26 35h4"/>';
const liczba = (v, m = 0) => Number(v).toLocaleString('pl-PL', { maximumFractionDigits: m });
const opisPodejrzenia = (p) => (p < 15 ? 'cisza' : p < 35 ? 'pojedyncze pytania' : p < 60 ? 'ktoś się interesuje' : 'gorąco');

export default {
  id: 'zaplecze',
  nazwa: 'Zaplecze',
  ikona: IKONA,
  dostep: (stan) => !zegarSwiata().instancja && !!stan.zaplecze,

  uruchom(w) {
    let zywy = true, zegar = 0;
    const komunikat = h('div');
    const tresc = h('div', h('p.slaby', 'Odbieram meldunki…'));
    w.append(h('div', { style: 'max-width:760px' }, komunikat, tresc));

    async function wyslij(akcja, dane) {
      try {
        const r = await api(akcja, dane);
        if (!zywy) return;
        wyczysc(komunikat);
        if (r.zaplecze) rysuj(r.zaplecze);
      } catch (e) { if (zywy) wyczysc(komunikat).append(h('div.komunikat.blad', e.message)); }
    }
    const guzik = (napis, akcja, klasa = '.drugi') => h(`button.przycisk.maly${klasa}`, { type: 'button', onclick: akcja }, napis);
    const panel = (tytul, ...dzieci) => h('section.panel', h('h2', tytul), ...dzieci);

    function rysuj(z) {
      const kto = (f) => z.porucznicy[f]?.imie || z.funkcje[f] || '';
      const p = z.partia, kroki = Object.entries(z.kroki);
      const teraz = p ? kroki.findIndex(([k]) => k === p.krok) : -1;
      const panele = [];
      if (p?.decyzja) {
        panele.push(panel('Potrzebna decyzja',
          h('p', `${kto(p.decyzja.kto)}: ${p.decyzja.tekst}`),
          h('div.rzad', ...p.decyzja.wybory.map(([k, n]) => guzik(n, () => wyslij('zaplecze_decyzja', { partia: p.nr, wybor: k }), ''))),
          h('p.slaby.maly-tekst', `Bez odpowiedzi w ciągu ${p.decyzja.zostalo_h} h zdecyduje sam.`)));
      }
      panele.push(panel('Partia w drodze', ...(p ? [
        h('p', `Nr ${p.nr} · ${p.towar} · ${liczba(p.ilosc, 2)} t`),
        h('ul.lista', ...kroki.map(([, k], i) => h(i > teraz ? 'li.slaby' : 'li',
          `${i < teraz ? '✓' : i === teraz ? '▸' : '·'} ${k.nazwa} — ${kto(k.kto)}${i === teraz && !p.decyzja ? `, ok. ${p.zostalo_h} h` : ''}`))),
      ] : [h('p.slaby', z.przerwa_h ? `Ludzie odpoczywają. Następna partia za ok. ${z.przerwa_h} h.` : 'Ludzie czekają na towar albo rozkaz.')])));
      panele.push(panel('Stan',
        h('p', `Kasa: ${liczba(z.kasa)} kr · racje i paliwo na ${liczba(z.zapasy_dni)} dób · firma: ${z.firma}`),
        h('p', `Zainteresowanie władz: ${opisPodejrzenia(z.podejrzenie)} (${liczba(z.podejrzenie)}%)`)));
      panele.push(panel('Kopalnie i magazyny', h('ul.lista', ...Object.entries(z.linie).map(([kod, l]) => h('li',
        h('div', h('b', l.nazwa), ` · ${l.miejsce}${l.awaria_h ? ` · awaria, ${l.awaria_h} h` : ''}`),
        h('div.slaby.maly-tekst', `${liczba(l.stan, 1)} t${l.ruda != null ? ` + ${l.ruda_nazwa} ${liczba(l.ruda, 1)} t` : ''} z ${liczba(l.pojemnosc)} t · kurs ${liczba(l.kurs)} kr/t`),
        h('div.rzad', guzik(l.sprzedaz ? 'Na sprzedaż' : 'Tylko magazyn', () => wyslij('zaplecze_ustaw', { linie: { [kod]: !l.sprzedaz } })),
          p ? null : guzik('Przygotuj partię', () => wyslij('zaplecze_partia', { kod }))))))));
      panele.push(panel('Rozkazy',
        h('div.rzad', ...Object.entries(z.style).map(([k, n]) => guzik(n, () => wyslij('zaplecze_ustaw', { styl: k }), k === z.styl ? '' : '.drugi'))),
        h('div.rzad', { style: 'margin-top:8px' }, guzik(z.auto ? 'Makler wysyła partie sam' : 'Partie tylko na rozkaz', () => wyslij('zaplecze_ustaw', { auto: !z.auto }))),
        h('label', { style: 'display:block;margin-top:8px' }, 'Zapas, którego nie sprzedajemy (t każdego towaru) ',
          h('input', { type: 'number', min: 0, max: 100, value: z.rezerwa, style: 'width:80px', onchange: (e) => wyslij('zaplecze_ustaw', { rezerwa: Number(e.target.value) }) }))));
      panele.push(panel('Meldunki', h('ul.lista', ...z.meldunki.slice(0, 15).map((m) => h('li',
        h('span.slaby.maly-tekst', `${dataKrotka(new Date(m.t * 1000).toISOString())} · ${kto(m.kto)}: `), m.tekst)))));
      panele.push(panel('Porucznicy', h('ul.lista', ...Object.entries(z.porucznicy).map(([f, o]) => h('li', h('label', `${z.funkcje[f]} (doświadczenie ${o.xp}) `,
        h('input', { type: 'text', maxlength: 60, value: o.imie, placeholder: 'imię', onchange: (e) => wyslij('zaplecze_ustaw', { porucznicy: { [f]: e.target.value } }) })))))));
      if (z.historia.length) {
        panele.push(panel('Rozliczone partie', h('ul.lista', ...z.historia.map((x) => h('li',
          `Nr ${x.nr} · ${x.towar} · ${liczba(x.ilosc, 2)} t · ${x.kwota ? `${liczba(x.kwota)} kr` : 'stracona'}`)))));
      }
      wyczysc(tresc).append(...panele);
    }

    // Odświeżanie nie zabiera pola, w którym gracz właśnie pisze.
    const petla = async () => {
      const pisze = document.activeElement?.tagName === 'INPUT' && tresc.contains(document.activeElement);
      if (!document.hidden && !pisze) await wyslij('zaplecze_stan');
      if (zywy) zegar = setTimeout(petla, odstep(60000));
    };
    petla();
    return () => { zywy = false; clearTimeout(zegar); };
  },
};
