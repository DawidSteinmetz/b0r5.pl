// HoloNet News — wydania agencji HNN.
import { h, wyczysc, dataKrotka } from '../rdzen/narzedzia.js';
import { dialekt, t as tlumacz } from '../rdzen/dialekt.js';
import { api } from '../rdzen/api.js';

const L = (pl, en) => dialekt === 'basic' ? en : pl;
const KATEGORIE = [
  ['cena_w_gore', 'Wzrosty cen', 'Price rises'],
  ['cena_w_dol', 'Spadki cen', 'Price falls'],
  ['akcje_w_gore', 'Wzrosty akcji', 'Stock rallies'],
  ['akcje_w_dol', 'Spadki akcji', 'Stock declines'],
  ['piraci', 'Piraci', 'Piracy'],
  ['imperium', 'Kontrakty Imperium', 'Imperial contracts'],
  ['stocznia_pusta', 'Wolne stocznie', 'Idle shipyards'],
  ['stocznia_pelna', 'Pełne stocznie', 'Busy shipyards'],
  ['statek_w_gore', 'Drożejące statki', 'Rising ship prices'],
  ['statek_w_dol', 'Taniejące statki', 'Falling ship prices'],
  ['popyt', 'Popyt', 'Demand'],
  ['nadwyzka', 'Nadwyżki', 'Surpluses'],
];
const nazwa = (id) => {
  const k = KATEGORIE.find(([kod]) => kod === id);
  return k ? L(k[1], k[2]) : id;
};
const tekst = (n) => {
  const tekst = n.tekst[dialekt] || n.tekst.hune;
  if (dialekt !== 'basic' || !n.nazwa || !['cena_w_gore', 'cena_w_dol', 'popyt', 'nadwyzka'].includes(n.kategoria)) return tekst;
  const nazwa = tlumacz(n.nazwa);
  return { ...tekst, tytul: tekst.tytul.replaceAll(n.nazwa, nazwa), tresc: tekst.tresc.replaceAll(n.nazwa, nazwa) };
};
const data = (n) => dataKrotka(n.czas_s * 1000, { rok: true, godz: true });
const dataZdarzenia = (n) => n.czas_zdarzenia_s && Math.floor(n.czas_zdarzenia_s / 86400) !== Math.floor(n.czas_s / 86400)
  ? h('span', L('Zdarzenie', 'Event') + ' · ' + dataKrotka(n.czas_zdarzenia_s * 1000, { rok: true, godz: true })) : null;

export default {
  id: 'holonet',
  nazwa: 'Holonet',
  ikona: '<circle cx="24" cy="24" r="16"/><path d="M8 24h32M24 8c-6 5-6 27 0 32M24 8c6 5 6 27 0 32"/>',
  uruchom(w, ctx) {
    let aktywny = true, wybrana = KATEGORIE[0][0], artykul = null, news = [], specjalne = null,
      trybSpec = 'start', blad = '', ladowanie = true, pierwsze = true;
    const korzen = h('section.hnn', { 'data-bez-tlumaczenia': '' });
    w.append(korzen);

    function fragmenty(lista, zapas) {
      if (!Array.isArray(lista)) return zapas;
      return lista.map(f => {
        const napis = dialekt === 'basic' && f.rodzaj === 'towar' ? tlumacz(f.tekst) : f.tekst;
        if (!f.klucz || !['planeta', 'towar'].includes(f.rodzaj)) return napis;
        return h('a.hnn-link', { href: '#', onclick: (e) => {
          e.preventDefault();
          ctx.otworzApp?.('mapa', { [f.rodzaj]: f.klucz });
        } }, napis);
      });
    }

    function przejdz(kat, n = null) {
      wybrana = kat; artykul = n; rysuj();
      if (n) korzen.querySelector('.hnn-pelny')?.scrollIntoView({ block: 'start' });
    }
    function karta(n) {
      const t = tekst(n);
      return h('article.hnn-karta', { 'data-kat': n.kategoria },
        h('div.hnn-karta-tresc',
          h('div.hnn-meta', h('span.hnn-tag', n.kategoria === 'specjalne' ? L('Wydanie specjalne', 'Special edition') : nazwa(n.kategoria)), h('time', data(n)), dataZdarzenia(n)),
          h('h3', fragmenty(t.tytul_fragmenty, t.tytul)),
          h('p', fragmenty(t.tresc_fragmenty, t.tresc)),
          h('button.hnn-wiecej', { type: 'button', onclick: () => przejdz(n.kategoria, n) }, L('Czytaj artykuł →', 'Read article →'))));
    }
    function rysuj() {
      if (!aktywny) return;
      wyczysc(korzen);
      korzen.append(
        h('header.hnn-masthead',
          h('div.hnn-mark', 'HNN'),
          h('div.hnn-brand', h('div.hnn-eyebrow', L('AGENCJA HNN', 'HNN NEWS AGENCY')),
            h('h1', 'HoloNet News')),
          h('div.hnn-edition', h('span.hnn-dot'), L('Wydanie gospodarcze', 'Economic edition'))),
        h('nav.hnn-nav', { 'aria-label': L('Kategorie HNN', 'HNN categories') },
          KATEGORIE.map(([id, pl, en], i) => h('button' + (wybrana === id ? '.aktywny' : ''), {
            type: 'button', 'aria-pressed': String(wybrana === id), onclick: () => przejdz(id)
          }, h('span.hnn-numer', String(i + 1).padStart(2, '0')), h('span', L(pl, en))))),
        specjalne?.start?.length ? h('button.hnn-akcja' + (wybrana === 'specjalne' ? '.aktywny' : ''), {
          type: 'button', onclick: () => przejdz('specjalne')
        }, L('Wydania specjalne', 'Special editions')) : null);
      if (ladowanie) return korzen.append(h('p.hnn-stan', L('Pobieranie wydania…', 'Loading edition…')));
      if (blad) return korzen.append(h('div.hnn-stan', h('p', blad),
        h('button.hnn-akcja', { onclick: pobierz }, L('Spróbuj ponownie', 'Retry'))));
      if (artykul) {
        const t = tekst(artykul);
        korzen.append(h('button.hnn-wstecz', { onclick: () => przejdz(wybrana) }, '← ' + L('Wróć do kategorii', 'Back to category')),
          h('article.hnn-pelny', h('div.hnn-meta', h('span.hnn-tag', artykul.kategoria === 'specjalne' ? L('Wydanie specjalne', 'Special edition') : nazwa(artykul.kategoria)), h('time', data(artykul)), dataZdarzenia(artykul)),
            h('h2', fragmenty(t.tytul_fragmenty, t.tytul)), h('p.hnn-lead', fragmenty(t.tresc_fragmenty, t.tresc)),
            h('footer', 'HoloNet News · HNN')));
        return;
      }
      if (wybrana === 'specjalne') {
        const przycisk = (id, etykieta) => h('button.hnn-akcja' + (trybSpec === id ? '.aktywny' : ''), {
          type: 'button', 'aria-pressed': String(trybSpec === id), onclick: () => { trybSpec = id; rysuj(); }
        }, etykieta);
        const lista = specjalne?.[trybSpec] || [];
        korzen.append(h('div.hnn-sekcja-glowa', h('h2', L('Wydania specjalne', 'Special editions')),
          przycisk('start', L('Proklamacja', 'Proclamation')),
          specjalne?.roczne?.length ? przycisk('roczne', L('Przegląd roku ', 'Year in review ') + specjalne.rok) : null),
        lista.length ? h('div.hnn-siatka', lista.map(karta)) :
          h('p.hnn-stan', L('To wydanie nie jest jeszcze dostępne.', 'This edition is not available yet.')));
        return;
      }
      const lista = news.filter(n => n.kategoria === wybrana);
      korzen.append(h('div.hnn-sekcja-glowa', h('h2', nazwa(wybrana)),
        h('button.hnn-akcja', { type: 'button', onclick: pobierz }, L('Odśwież', 'Refresh'))),
        lista.length ? h('div.hnn-siatka', lista.map(n => karta(n))) :
          h('p.hnn-stan', L('Brak materiałów w tej kategorii. Redakcja czeka na dane.', 'No stories in this category yet. The newsroom is awaiting data.')));
    }
    async function pobierz() {
      ladowanie = true; blad = ''; rysuj();
      try {
        const d = await api('holonet_news');
        news = d.news || [];
        specjalne = d.specjalne || null;
        if (pierwsze && specjalne?.wyroznij && specjalne.start?.length) {
          wybrana = 'specjalne';
          trybSpec = specjalne.domyslne === 'roczne' && specjalne.roczne?.length ? 'roczne' : 'start';
        } else if (pierwsze && !news.some(n => n.kategoria === wybrana)) {
          wybrana = KATEGORIE.find(([id]) => news.some(n => n.kategoria === id))?.[0] || wybrana;
        }
        pierwsze = false;
      } catch (e) {
        blad = e.message || L('Nie udało się pobrać wydania.', 'Unable to load the edition.');
      } finally { ladowanie = false; rysuj(); }
    }
    pobierz();
    return () => { aktywny = false; };
  }
};
