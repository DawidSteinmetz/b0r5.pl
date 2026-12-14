// Wyprawa: wejście na nieznaną planetę (narzedzia/misje/PROJEKT.md, api/wyprawy.php). Gracz widzi tu swoją postać i załogę,
// a sama wyprawa otwiera się w osobnej karcie (narzedzia/planety/prototyp z ?wyprawa=<id>). MG zakłada wyprawę, pilnuje racji i werbuje.

import { h, wyczysc, dwaKroki, dataKrotka, zegarSwiata } from '../rdzen/narzedzia.js';
import { api, odstep } from '../rdzen/api.js';
import { GATUNKI, KARIERY } from '../rdzen/eote.js';

const IKONA = '<path d="M24 5l9 12-9 26-9-26z"/><path d="M15 17h18M24 5v38"/><path d="M8 30l4 5-4 8-4-8zM40 30l4 5-4 8-4-8z"/>';
const STANY = { przygotowanie: 'przygotowanie', otwarta: 'trwa', zamknieta: 'zakończona' };
const kim = (o) => [GATUNKI[o.gatunek]?.nazwa || (o.gatunek === 'bith' ? 'Bith' : ''), (KARIERY[o.kariera]?.nazwa || '').toLowerCase()].filter(Boolean).join(', ');
const zdrowie = (o) => (o.stan !== 'zywa' ? `nie żyje (${[o.przyczyna, dataKrotka(o.czas, { rok: true, godz: true })].filter(Boolean).join(', ')})`
  : [o.rany ? `rany ${o.rany} z ${o.prog}` : 'bez ran', o.krytyczne ? `rany krytyczne: ${o.krytyczne}` : ''].filter(Boolean).join(', '));

// Losowe osoby do załogi: te same co w wyprawie. Spis plansz wczytuje się dopiero, gdy MG werbuje.
async function zaloga(ile, eskorta = false) {
  for (const plik of ['../rdzen/postacie.js', '../../assets/postacie/spis.js']) await import(plik);
  const m = await import('../rdzen/misje/zaloga.js'); return eskorta ? m.zalogaSzturmowcow(ile) : m.losowaZaloga(ile);
}

// Planeta nowej wyprawy: znajduje ją strona planety w niewidocznej ramce i sama zapisuje na serwerze. Wynik: '' albo powód niepowodzenia.
function znajdzPlanete(x) {
  return new Promise((gotowe) => {
    const ramka = h('iframe', { title: 'Wybór planety', 'aria-hidden': 'true', tabindex: '-1', style: 'position:fixed;left:-2000px;top:0;width:640px;height:400px;border:0;visibility:hidden', src: new URL(`../../narzedzia/planety/prototyp/index.html?wyprawa=${x.id}&przygotuj=1&eskorta=${x.eskorta ? 1 : 0}`, import.meta.url).href });
    const koniec = (t) => { clearTimeout(limit); removeEventListener('message', odbior); ramka.remove(); gotowe(t); };
    const odbior = (e) => { if (e.source === ramka.contentWindow && e.origin === location.origin && e.data?.wyprawaGotowa === x.id) koniec(e.data.blad || ''); };
    const limit = setTimeout(() => koniec('Szukanie planety trwa za długo.'), 90000);
    addEventListener('message', odbior); document.body.append(ramka);
  });
}

export default {
  id: 'wyprawa',
  nazwa: 'Wyprawa',
  ikona: IKONA,
  dostep: (stan) => !zegarSwiata().instancja && !!stan.uzytkownik && !stan.gosc,      // stała ikona na pulpicie każdego gracza

  uruchom(w, ctx) {
    let d = null, zywy = true, szuka = 0; const probowane = new Set();
    const tresc = h('div'), komunikat = h('div', { role: 'status' });
    // Lot próbny: losowa planeta bez serwera, działa także wtedy, gdy żadna wyprawa nie rusza.
    const probny = h('div', { style: 'margin-top:18px' }, h('h3', 'Lot próbny'), h('p', 'Losowa planeta, żeby poznać sterowanie. Nic się nie zapisuje, a postaci nic nie grozi.'),
      h('a.przycisk.drugi', { style: 'text-decoration:none', href: 'narzedzia/planety/prototyp/index.html?misja=1', target: '_blank', rel: 'noopener' }, 'Leć na próbę'), ctx?.stan?.uzytkownik?.rola === 'mg' ? h('a.przycisk.drugi', { style: 'text-decoration:none;margin-left:8px', href: 'narzedzia/planety/prototyp/index.html?misja=1&eskorta=1', target: '_blank', rel: 'noopener' }, 'Próba z eskortą') : null);
    w.append(tresc, komunikat, probny);
    const pokaz = (t, rodzaj = 'blad') => { wyczysc(komunikat); if (t) { komunikat.append(h(`div.komunikat.${rodzaj}`, t)); komunikat.scrollIntoView({ block: 'nearest' }); } };
    async function wczytaj() { try { d = await api('wyprawy'); if (zywy) { rysuj(); planety(); } } catch (e) { pokaz(e.message); } }
    async function planety() {                             // MG: wyprawa bez planety dostaje ją od razu, żeby gracze mogli wejść
      const x = d.mg && !szuka && d.wyprawy.find((q) => !q.ma_planete && q.stan !== 'zamknieta' && !probowane.has(q.id)); if (!x) return;
      szuka = x.id; probowane.add(x.id); rysuj(); const powod = await znajdzPlanete(x); szuka = 0; if (!zywy) return;
      await wczytaj(); if (zywy) pokaz(powod ? `Planeta dla wyprawy „${x.tytul}” się nie znalazła. ${powod}` : `Wyprawa „${x.tytul}” ma planetę. Zabrani gracze mogą już wejść.`, powod ? 'blad' : 'ok');
    }
    const rozkaz = (akcja, dane, tekst) => async (e) => {
      const b = e?.currentTarget; if (b) b.disabled = true; pokaz('');
      try { await api(akcja, typeof dane === 'function' ? await dane() : dane); await wczytaj(); if (tekst) pokaz(tekst, 'ok'); } catch (x) { pokaz(x.message); if (b) b.disabled = false; }
    };
    const guzik = (tekst, fn, kl = '.drugi.maly') => h(`button.przycisk${kl}`, { type: 'button', onclick: fn }, tekst);
    const wejscie = (x, tekst) => h('a.przycisk', { style: 'text-decoration:none', href: `narzedzia/planety/prototyp/index.html?wyprawa=${x.id}`, target: '_blank', rel: 'noopener' }, tekst);

    // Kreator jest aplikacją w grze; gdy jej tu nie ma, odnośnik otwiera samą stronę kreatora.
    const kreator = (tekst) => h('a', { href: 'kreator/index.html', target: '_blank', rel: 'noopener', onclick: (e) => { ctx?.otworzApp?.('kreator'); if (!w.isConnected) e.preventDefault(); } }, tekst);
    function mojaPostac() {
      if (d.moja) return h('p', h('b', d.moja.imie), `, ${kim(d.moja.karta)}. `, d.moja.wyprawa ? 'Jest na wyprawie, więc karty nie da się już zmienić. ' : 'Czeka na wylot. ', d.moja.wyprawa ? null : kreator('Zmień w kreatorze'));
      return h('p', 'Nie masz jeszcze postaci. ', kreator('Stwórz ją w kreatorze'), ' i kliknij „Zatwierdź postać”, potem wróć tutaj. Jeśli masz już kartę, MG zabierze ją na wyprawę razem z całym doświadczeniem.');
    }
    function wyprawa(x) {
      const zywi = x.zaloga.filter((o) => o.stan === 'zywa'), moja = zywi.find((o) => o.moja), bylem = x.zaloga.some((o) => o.moja), kompani = zywi.filter((o) => o.kompan).length, gdzieIndziej = d.moja?.wyprawa && d.moja.wyprawa !== x.id;
      let wejdz = null;
      if (x.stan === 'zamknieta') wejdz = h('p.maly-tekst', 'Wyprawa zakończona.');
      else if (!x.ma_planete && d.mg) wejdz = szuka === x.id ? h('p.maly-tekst', 'Kurier szuka planety i zbiera załogę. To potrwa kilka, kilkanaście sekund, nie zamykaj tego okna.')
        : [wejscie(x, 'Znajdź planetę i wyląduj'), h('p.maly-tekst', 'Wyprawa nie ma jeszcze planety, więc nikt nie może wejść na pokład.')];
      else if (!x.ma_planete) wejdz = h('p.maly-tekst', `${x.zaproszony ? 'Jesteś na liście. ' : ''}Kurier szuka jeszcze planety. Gdy ją znajdzie, ${x.zaproszony ? 'pojawi się tu wejście na pokład' : 'wyprawa ruszy'}.`);
      else if (gdzieIndziej) wejdz = h('p.maly-tekst', 'Twoja postać jest na innej wyprawie.');
      else if (moja) wejdz = wejscie(x, 'Wróć na planetę');
      else if (bylem) wejdz = wejscie(x, 'Przejmij kompana');
      else if (!x.zaproszony && !d.mg) wejdz = h('p.maly-tekst', 'O składzie wyprawy decyduje MG. Nie ma cię na liście.');
      else if (d.moja) wejdz = kompani ? wejscie(x, 'Dołącz do wyprawy') : h('p.maly-tekst', 'Na statku nie ma wolnych miejsc.');
      else if (x.zaproszony) wejdz = wejscie(x, 'Dołącz do wyprawy');      // bez karty serwer odeśle do kreatora
      else if (d.mg && kompani) wejdz = [wejscie(x, 'Wejdź jako kompan'), h('p.maly-tekst', 'Nie masz własnej postaci na wyprawy, więc wybierzesz kogoś z załogi. Zabrani gracze wchodzą ze swoich kont.')];
      const osoba = (o) => h('tr', h('td', o.moja ? h('b', o.imie) : o.imie, h('div.maly-tekst', kim(o))), h('td', o.kompan ? 'kompan' : o.moja ? 'ty' : o.gracz ? `gracz (${o.gracz})` : 'gracz'), h('td', zdrowie(o)));
      // MG: kto leci. Bierze każde konto, także doświadczoną postać z własną kartą.
      const imie = (l) => { const k = (d.konta || []).find((q) => q.login === l); return k?.postac ? `${k.postac} (${l})` : l; }, lista = x.zaproszeni || [], wolni = (d.konta || []).filter((k) => !lista.includes(k.login));
      const kogo = h('select', { 'aria-label': 'Kogo zabrać' }, wolni.map((k) => h('option', { value: k.login }, imie(k.login))));
      const sklad = d.mg && x.stan !== 'zamknieta' ? h('div', { style: 'margin-top:12px' }, h('b', 'Kogo zabierasz'),
        lista.length ? h('div.rzad', { style: 'margin:6px 0;flex-wrap:wrap' }, lista.map((l) => guzik(`${imie(l)} ✕`, rozkaz('wyprawa_zapros', { id: x.id, login: l, zabierz: 0 }, 'Skreślono z listy.')))) : h('p.maly-tekst', 'Nikogo jeszcze nie ma na liście. Gracze spoza listy nie wejdą na pokład.'),
        wolni.length ? h('div.rzad', kogo, guzik('Zabierz', rozkaz('wyprawa_zapros', () => ({ id: x.id, login: kogo.value, zabierz: 1 }), 'Na liście. Postać leci ze swoją kartą; kto jej nie ma, tworzy ją w kreatorze.'))) : null) : null;
      // Premium „Leć do mnie”: zaznacza MG przy każdym, kto leci. Należy do konta, więc działa na wszystkich jego wyprawach.
      const lecacy = [...new Set([...lista, ...zywi.filter((o) => o.gracz).map((o) => o.gracz)])].map((l) => (d.konta || []).find((k) => k.login === l)).filter(Boolean);
      const premium = d.mg && x.stan !== 'zamknieta' && lecacy.length ? h('fieldset', { style: 'margin:12px 0 0;border:0;padding:0' }, h('legend', { style: 'font-weight:700;padding:0' }, '„Leć do mnie” (premium)'), h('p.maly-tekst', 'Kurier przylatuje tam, gdzie stoi gracz. Zaznacz, kto ma tę funkcję.'),
        d.premium_baza ? lecacy.map((k) => h('label', { style: 'display:flex;gap:8px;align-items:center;min-height:28px' }, h('input', { type: 'checkbox', checked: k.przylot || k.mg, disabled: k.mg, onchange: (e) => rozkaz('wyprawa_premium', { login: k.login, przylot: e.currentTarget.checked ? 1 : 0 }, e.currentTarget.checked ? 'Gracz ma „Leć do mnie”. Zobaczy przycisk po ponownym wejściu na wyprawę.' : 'Gracz nie ma już „Leć do mnie”.')(e) }), k.mg ? `${imie(k.login)}, MG ma ją zawsze` : imie(k.login))) : h('p.maly-tekst', 'Ruszy po wykonaniu SQL/hololink/077_wyprawy_przylot.sql.')) : null;
      const racje = h('input', { type: 'number', min: 0, max: 9999, value: String(x.jedzenie), 'aria-label': 'Racje', style: 'width:80px' }), brak = 12 - zywi.length;
      return h('section', { style: 'margin:18px 0' }, h('h3', x.tytul), h('p.maly-tekst', [STANY[x.stan] || x.stan, x.eskorta ? 'eskorta szturmowców' : '', x.swiat, x.ma_planete ? `racje: ${x.jedzenie}, medpakiety na statku: ${x.medpakiety}` : ''].filter(Boolean).join(' · ')),
        h('div.rzad', wejdz), sklad, premium,
        x.zaloga.length ? h('table.tabela', h('thead', h('tr', h('th', 'Załoga'), h('th', 'Kto prowadzi'), h('th', 'Stan'))), h('tbody', x.zaloga.map(osoba))) : null,
        d.mg && x.ma_planete ? h('div.rzad', { style: 'margin-top:10px' }, racje, guzik('Ustaw racje', rozkaz('wyprawa_mg', () => ({ id: x.id, jedzenie: Number(racje.value) || 0 }), 'Racje zmienione.')),
          brak > 0 ? guzik(`Zwerbuj ${brak} ${brak === 1 ? 'osobę' : brak < 5 ? 'osoby' : 'osób'}`, rozkaz('wyprawa_werbunek', async () => ({ id: x.id, zaloga: await zaloga(brak, x.eskorta) }), 'Nowi są na pokładzie.')) : null,
          x.stan === 'zamknieta' ? guzik('Wznów wyprawę', rozkaz('wyprawa_mg', { id: x.id, stan: 'otwarta' })) : guzik('Zakończ wyprawę', dwaKroki('Zakończyć?', rozkaz('wyprawa_mg', { id: x.id, stan: 'zamknieta' })))) : null,
        d.mg && d.eskorta_baza && x.stan !== 'zamknieta' && szuka !== x.id ? h('div.rzad', { style: 'margin-top:10px' }, guzik(x.eskorta ? 'Zamień szturmowców na poszukiwaczy' : 'Daj eskortę szturmowców (premium)', dwaKroki(x.ma_planete ? 'Wymienić wolnych kompanów?' : 'Zmienić załogę?', rozkaz('wyprawa_mg', async () => ({ id: x.id, eskorta: x.eskorta ? 0 : 1, zaloga: x.ma_planete ? await zaloga(12, !x.eskorta) : [] }), 'Załoga zmieniona.')))) : null,
        d.mg ? h('div', { style: 'margin-top:10px' }, guzik('Skasuj wyprawę', dwaKroki('Skasować na zawsze?', rozkaz('wyprawa_usun', { id: x.id }, 'Wyprawa skasowana.')), '.zly.maly'),
          x.ma_planete ? h('p.maly-tekst', 'Znikną planeta, kompani, ciała i sprzęt. Żywe postacie graczy zostają, razem z plecakami, i mogą lecieć na następną wyprawę.') : null) : null);
    }
    function rysuj() {
      wyczysc(tresc);
      if (d.brak_bazy) { tresc.append(h('div.pusto', 'Wyprawy ruszą po wykonaniu SQL/hololink/072_wyprawy.sql.')); return; }
      tresc.append(h('p', 'Kurier zabiera niezależnych poszukiwaczy na planety, których nie ma na mapach. Statek jest bezpieczny, reszta nie. Kto zginie, zostaje na planecie razem ze sprzętem.'), h('h3', 'Twoja postać'), mojaPostac());
      if (d.mg) {
        const nazwa = h('input', { maxlength: '80', placeholder: 'np. Trzecia wyprawa', id: 'nazwa-wyprawy' }), eskorta = h('input', { type: 'checkbox', id: 'eskorta-wyprawy', disabled: !d.eskorta_baza });
        tresc.append(h('form.rzad', { onsubmit: (e) => { e.preventDefault(); rozkaz('wyprawa_nowa', { nazwa: nazwa.value.trim(), eskorta: eskorta.checked ? 1 : 0 }, 'Wyprawa założona. Teraz wybierz, kogo zabierasz.')(); } }, h('div.pole', { style: 'margin:0;flex:1;min-width:200px' }, h('label', { for: 'nazwa-wyprawy' }, 'Nowa wyprawa'), nazwa), h('button.przycisk.drugi', { type: 'submit' }, 'Załóż')),
          h('label', { for: 'eskorta-wyprawy', style: 'display:flex;gap:8px;align-items:center;margin-top:8px' }, eskorta, 'Eskorta szturmowców (premium): kompani ochraniają oficera Imperium i walczą u jego boku.'),
          d.eskorta_baza ? null : h('p.maly-tekst', 'Eskorta ruszy po wykonaniu SQL/hololink/075_wyprawy_eskorta.sql.'));
      }
      tresc.append(...(d.wyprawy.length ? d.wyprawy.map(wyprawa) : [h('div.pusto', 'Żadna wyprawa teraz nie rusza.')]));
    }
    const powrot = () => { if (!document.hidden) wczytaj(); };      // po powrocie z kreatora albo z planety
    document.addEventListener('visibilitychange', powrot);
    const odswiez = setInterval(() => { if (d && !d.mg) powrot(); }, odstep(15000));      // gracz czeka na ruch MG; MG ma tu pola do wypełnienia, więc u niego bez tego
    wczytaj();
    return () => { zywy = false; clearInterval(odswiez); document.removeEventListener('visibilitychange', powrot); };
  },
};
