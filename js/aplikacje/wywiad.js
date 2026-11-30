// Wywiad: szpiedzy do wynajęcia, misje szpiegowskie, teczka raportów, kontrwywiad (api/wywiad.php).
//
// Szpieg ma pełną kartę EotE. Misja = cel + kategoria (12) + podejście (ciąg testów EotE). Przed startem prognoza
// (czas, szansa, ryzyko); po starcie etapy odsłaniają się w czasie świata. Tryb „sesja z MG” — misję prowadzi MG.

import { h, wyczysc, czasGry, dwaKroki } from '../rdzen/narzedzia.js';
import { api } from '../rdzen/api.js';
import { rysujCV } from '../rdzen/eote.js';

const kr = (n) => `${Number(n || 0).toLocaleString('pl-PL')} kr`;
const godz = (x) => (x >= 48 ? `${Math.round(x / 24 * 10) / 10} doby` : `${Math.round(x * 10) / 10} h`);
const gwiazdki = (j) => '●'.repeat(j) + '○'.repeat(Math.max(0, 5 - j));
const MIEJSCA = { w_srodku: 'w środku', przy_celu: 'przy celu', zdalnie: 'zdalnie' };
const TYPY_CELU = { gracz: 'Postać', npc: 'NPC', firma: 'Firma', statek: 'Statek' };
const WYNIKI = { sukces: ['Sukces', 'var(--ok)'], porazka: ['Przerwana', 'var(--niepewny)'], spalony: ['Spalony', 'var(--zly)'], zatrzymany: ['Zatrzymany', 'var(--zly)'] };
const STAN_ETAPU = { zaliczony: '✔', przerwany: '✘', w_toku: '…', czeka: '·' };
const SLADY = { slad: 'Ślad', proba: 'Próba infiltracji', zatrzymanie: 'Zatrzymanie', ujawnienie: 'Ujawnienie zleceniodawcy' };

export default {
  id: 'wywiad',
  nazwa: 'Wywiad',
  ikona: '<circle cx="24" cy="24" r="6"/><path d="M4 24c6-9 13-14 20-14s14 5 20 14c-6 9-13 14-20 14S10 33 4 24z"/><path d="M24 4v4M24 40v4"/>',

  uruchom(w, ctx) {
    let d = null, zakladka = 'misje', komunikat = null, cele = null, odswiez = null;
    const korzen = h('div');
    w.append(korzen);

    const kat = (k) => d?.kategorie.find((x) => x.kod === k)?.nazwa || k;
    const pokaz = (tekst, blad = false) => { komunikat = h('div.komunikat' + (blad ? '.blad' : '.ok'), tekst); };
    const panel = (tytul, ...dzieci) => h('div.panel', tytul ? h('h2', tytul) : null, ...dzieci);
    const tabela = (kolumny, wiersze) => h('table.tabela', h('thead', h('tr', kolumny.map((k) => h('th', k)))), h('tbody', wiersze));

    async function wczytaj() {
      d = await api('wywiad_stan');
    }

    async function rysuj() {
      ctx.ustawWstecz(null);
      const zakladki = [['misje', 'Misje'], ['nowa', 'Nowa misja'], ['siatka', `Siatka (${d.siatka.length})`], ['kantyna', 'Kantyna'],
        ['teczka', `Teczka (${d.raporty.length})`], ['kontrwywiad', `Kontrwywiad${d.slady.length ? ` (${d.slady.length})` : ''}`]];
      if (d.mg) zakladki.push(['mg', 'MG']);
      const tresc = h('div');
      wyczysc(korzen).append(
        h('div.app-glowa', h('h1', 'Wywiad'), h('span.podtytul', d.planeta ? `Jesteś na: ${d.planeta}` : 'Pozycja nieustalona')),
        komunikat,
        h('div.zakladki', zakladki.map(([k, n]) => h('button' + (k === zakladka ? '.aktywna' : ''), { onclick: () => { zakladka = k; komunikat = null; rysuj(); } }, n))),
        tresc);
      komunikat = null;
      try {
        tresc.append(await ({ misje, nowa, siatka, kantyna, teczka, kontrwywiad, mg }[zakladka])());
      } catch (e) {
        tresc.append(h('div.komunikat.blad', e.message));
      }
    }

    async function przeladuj(tekst = null, blad = false) {
      try { await wczytaj(); } catch (e) { tekst = e.message; blad = true; }
      if (tekst) pokaz(tekst, blad);
      await rysuj();
    }

    // ---------- misje ----------

    function etapWidok(et) {
      const proby = (et.proby || []).map((p) => h('span.maly-tekst', { style: `margin-right:8px;color:${p.ok ? 'var(--ok)' : 'var(--niepewny)'}` },
        `${p.ok ? '✔' : '✘'} ${p.s >= 0 ? '+' : ''}${p.s} sukc., ${p.a >= 0 ? '+' : ''}${p.a} przew.${p.tr ? ' ★ triumf' : ''}${p.de ? ' ☠ rozpacz' : ''}`));
      return h('li', h('div.rzad',
        h('span', { style: 'width:1.4em;display:inline-block' }, STAN_ETAPU[et.stan] || '·'),
        h('div.rozpycha',
          h('div', et.nazwa, h('span.slaby.maly-tekst', ` · ${MIEJSCA[et.miejsce] || ''}${et.pula ? ' · ' + et.pula : ''}`)),
          proby.length ? h('div', proby) : null),
        h('span.slaby.maly-tekst', et.do_s ? czasGry(et.do_s) : (et.stan === 'w_toku' ? 'w toku' : ''))));
    }

    function misjaWidok(m) {
      const wynik = m.wynik ? WYNIKI[m.wynik] : null;
      const status = m.status === 'oczekuje_mg' ? h('span', { style: 'color:var(--niepewny)' }, 'Czeka na MG')
        : m.status === 'anulowana' ? h('span.slaby', 'Odwołana')
        : wynik ? h('span', { style: `color:${wynik[1]}` }, wynik[0] + (m.jakosc ? ` · jakość ${gwiazdki(m.jakosc)}` : ''))
        : h('span', { style: 'color:var(--akcent)' }, 'W toku · ' + m.nastroj);
      return panel(null,
        h('div.rzad', h('div.rozpycha', h('strong', m.cel_nazwa), h('div.slaby.maly-tekst',
          [TYPY_CELU[m.cel_typ], kat(m.kategoria), m.tryb === 'sesja' ? 'sesja z MG' : m.podejscie_nazwa, m.tryb === 'sam' ? 'osobiście' : null,
            'start ' + czasGry(m.start_s), m.koszt_kr ? kr(m.koszt_kr) : null].filter(Boolean).join(' · '))), status),
        m.tryb === 'sesja' ? h('p.maly-tekst', m.opis) : h('ul.lista', m.etapy.map(etapWidok)),
        m.ucieczka ? h('p.maly-tekst', `Alarm! Ucieczka (${m.ucieczka.pula}): ${m.ucieczka.ok ? 'udana' : 'nieudana'}.`) : null,
        m.raport_id ? h('button.przycisk.drugi.maly', { onclick: () => raport(m.raport_id) }, 'Otwórz raport') : null);
    }

    async function misje() {
      if (!d.misje.length) return h('div.pusto', 'Brak misji. Wynajmij szpiega w kantynie albo zgłoś sesję z MG w zakładce „Nowa misja”.');
      return h('div', d.misje.map(misjaWidok));
    }

    // ---------- nowa misja ----------

    async function wczytajCele() {
      if (!cele) cele = await api('wywiad_cele');
      return cele;
    }

    async function nowa() {
      await wczytajCele();
      const wolni = d.siatka.filter((s) => s.stan === 'wolny');
      const wyk = h('select', [
        ...wolni.map((s) => h('option', { value: String(s.osoba_id) }, `${s.imie} (${s.planeta}, ${kr(s.stawka_kr_doba)}/dobę)`)),
        d.ma_karte ? h('option', { value: 'sam' }, 'Moja postać (osobiście)') : null,
        h('option', { value: 'sesja' }, 'Sesja z MG')]);
      const typ = h('select', Object.entries(TYPY_CELU).map(([k, n]) => h('option', { value: k }, n)));
      const cel = h('select');
      const szukaj = h('input', { placeholder: 'Imię i nazwisko NPC (min. 4 znaki)', hidden: true });
      const kategoria = h('select');
      const podejscie = h('select');
      const opisPod = h('div.maly-tekst');
      const opisSesji = h('textarea', { placeholder: 'Jak chcesz to rozegrać? (przykrywka, kontakty, sprzęt, plan B)', maxlength: 4000 });
      const polePod = h('div.pole', h('label', 'PODEJŚCIE'), podejscie, opisPod);
      const poleSesji = h('div.pole', { hidden: true }, h('label', 'PLAN DLA MG'), opisSesji);
      const wynik = h('div');

      const uzupelnijCele = (lista) => {
        wyczysc(cel).append(...lista.map((c) => h('option', { value: c.id }, c.nazwa + (c.opis ? ` — ${c.opis}` : ''))));
        if (!lista.length) cel.append(h('option', { value: '' }, '— brak —'));
      };
      const zmienTyp = () => {
        szukaj.hidden = typ.value !== 'npc';
        uzupelnijCele(typ.value === 'npc' ? [] : (cele[typ.value] || []));
        wyczysc(kategoria).append(...d.kategorie.filter((k) => k.cele.includes(typ.value)).map((k) => h('option', { value: k.kod, title: k.opis }, k.nazwa)));
        zmienKat();
      };
      const zmienKat = () => {
        const pasuje = d.podejscia.filter((p) => p.cele.includes(typ.value) && p.kategorie.includes(kategoria.value));
        wyczysc(podejscie).append(...pasuje.map((p) => h('option', { value: p.kod }, p.nazwa)));
        zmienPod();
      };
      const zmienPod = () => {
        const p = d.podejscia.find((x) => x.kod === podejscie.value);
        wyczysc(wynik);
        wyczysc(opisPod).append(...(p ? [h('p', p.opis), tabela(['Etap', 'Umiejętności', 'Trudn.', 'Czas', 'Miejsce'], p.etapy.map((e) => h('tr',
          h('td', e.nazwa + (e.rola ? ` (${e.rola})` : '')), h('td', e.umiejetnosci.join(', ')), h('td', '◆'.repeat(e.trudnosc)), h('td', godz(e.czas_h)), h('td', MIEJSCA[e.miejsce]))))]
          : [h('p.slaby', 'Żadne podejście nie daje tej kategorii o takim celu.')]));
      };
      const zmienWyk = () => {
        const sesja = wyk.value === 'sesja';
        polePod.hidden = sesja; poleSesji.hidden = !sesja;
        wyczysc(wynik);
      };
      let szukajT = null;
      szukaj.oninput = () => {
        clearTimeout(szukajT);
        szukajT = setTimeout(async () => {
          try { uzupelnijCele((await api('wywiad_cele', undefined, { q: szukaj.value.trim() })).npc); } catch { /* cicho */ }
        }, 350);
      };
      typ.onchange = zmienTyp; kategoria.onchange = zmienKat; podejscie.onchange = zmienPod; wyk.onchange = zmienWyk;
      zmienTyp(); zmienWyk();

      const dane = () => ({ wykonawca: wyk.value, cel_typ: typ.value, cel_id: cel.value, kategoria: kategoria.value, podejscie: podejscie.value });

      async function prognoza() {
        wyczysc(wynik).append(h('div.pusto', 'Szpieg ocenia robotę…'));
        try {
          const r = await api('wywiad_prognoza', dane());
          const p = r.prognoza;
          wyczysc(wynik).append(panel('Prognoza',
            h('p.maly-tekst.slaby', r.ochrona_szacunek ? 'Ochrona celu nieznana — ocena przy założeniu przeciętnej (zdobądź raport „Zabezpieczenia”).'
              : `Ochrona celu znana z rozpoznania: ${r.ochrona}/5.`, r.wzmocnienie ? ` Rozpoznanie daje ${r.wzmocnienie} kości wzmocnienia.` : ''),
            tabela(['', ''], [
              ['Cel', `${r.cel.nazwa}${r.cel.planeta ? ' · ' + r.cel.planeta : ''}`],
              ['Czas', `${godz(p.czas_h.mediana)} (zwykle ${godz(p.czas_h.min)} – ${godz(p.czas_h.max)})${p.podroz_h ? `, w tym podróż ${godz(p.podroz_h)}` : ''}`],
              ['Szansa powodzenia', `${p.sukces}%`],
              ['Ryzyko spalenia', `${p.ryzyko_slownie} (${p.spalenie}%, w tym zatrzymanie ${p.zatrzymanie}%)`],
              ['Ryzyko, że cel coś zauważy', `${p.slad_slownie} (${p.slad}%)`],
              ['Spodziewana jakość', p.jakosc ? `${p.jakosc} / 5` : '—'],
              ['Koszt', kr(r.koszt_kr)],
            ].map(([a, b]) => h('tr', h('td.slaby', a), h('td', b)))),
            h('h3', 'Kto co robi'),
            tabela(['Etap', 'Miejsce', 'Pula wykonawcy'], p.pule.map((x) => h('tr', h('td', x.nazwa), h('td', MIEJSCA[x.miejsce]), h('td', x.pula)))),
            h('div.rzad', { style: 'margin-top:12px' }, h('button.przycisk', { onclick: dwaKroki(`Zapłacić ${kr(r.koszt_kr)}?`, start) }, 'Rozpocznij misję'))));
        } catch (e) { wyczysc(wynik).append(h('div.komunikat.blad', e.message)); }
      }

      async function start() {
        try {
          await api('wywiad_start', dane());
          zakladka = 'misje';
          await przeladuj('Misja rozpoczęta. Etapy będą się odsłaniać w miarę upływu czasu.');
        } catch (e) { wyczysc(wynik).append(h('div.komunikat.blad', e.message)); }
      }

      async function zglosSesje() {
        try {
          await api('wywiad_sesja', { cel_typ: typ.value, cel_id: cel.value, kategoria: kategoria.value, opis: opisSesji.value });
          zakladka = 'misje';
          await przeladuj('Zgłoszenie wysłane do MG.');
        } catch (e) { wyczysc(wynik).append(h('div.komunikat.blad', e.message)); }
      }

      return h('div',
        panel('Zlecenie',
          h('div.pole', h('label', 'WYKONAWCA'), wyk),
          !wolni.length ? h('p.maly-tekst.slaby', 'Nie masz wolnych szpiegów — wynajmij kogoś w kantynie.') : null,
          h('div.pole', h('label', 'CEL'), typ, szukaj, cel),
          h('div.pole', h('label', 'KATEGORIA INFORMACJI'), kategoria),
          polePod, poleSesji,
          h('div.rzad',
            h('button.przycisk', { onclick: () => (wyk.value === 'sesja' ? zglosSesje() : prognoza()) }, 'Dalej'))),
        wynik);
    }

    // ---------- siatka ----------

    async function siatka() {
      if (!d.siatka.length) return h('div.pusto', 'Twoja siatka jest pusta. Kandydatów znajdziesz w kantynie planety, na której jesteś.');
      return h('div', d.siatka.map((s) => panel(null,
        h('div.rzad', h('div.rozpycha', h('strong', s.imie), h('div.slaby.maly-tekst',
          `${s.planeta} · ${({ wolny: 'wolny', w_misji: 'w misji', spalony: 'spalony', zatrzymany: 'zatrzymany' })[s.stan] || s.stan} · ${kr(s.stawka_kr_doba)}/dobę · udane misje: ${s.misje_udane}`)),
          s.stan !== 'w_misji' ? h('button.przycisk.drugi.maly', { onclick: dwaKroki('Zwolnić?', async () => {
            try { await api('wywiad_zwolnij', { osoba_id: s.osoba_id }); await przeladuj(`${s.imie} odchodzi z siatki.`); } catch (e) { await przeladuj(e.message, true); }
          }) }, 'Zwolnij') : null),
        h('details', h('summary.maly-tekst', 'Karta postaci'), rysujCV(h, s.eote)))));
    }

    // ---------- kantyna ----------

    async function kantyna() {
      const r = await api('wywiad_kandydaci');
      if (!r.planeta) return h('div.pusto', 'Nie wiadomo, gdzie jesteś — kantyny nie da się znaleźć.');
      if (!r.kandydaci.length) return h('div.pusto', `W kantynach na ${r.planeta} nikt się dziś nie nadaje. Zajrzyj za dobę lub dwie.`);
      const nazwyCech = { krzepa: 'Krz', zwinnosc: 'Zwi', intelekt: 'Int', spryt: 'Spr', wola: 'Wol', prezencja: 'Prez' };
      return h('div',
        h('p.maly-tekst.slaby', `Ludzie do wynajęcia na ${r.planeta}. Co dwie doby świata pojawiają się nowi, a każdy zostaje najwyżej kilka dni.`),
        r.kandydaci.map((k) => panel(null,
          h('div.rzad', h('div.rozpycha', h('strong', k.imie), h('div.slaby.maly-tekst', `${k.gatunek} · ${k.wiek} lat · ${k.profil}`)),
            h('button.przycisk.maly', { onclick: dwaKroki(`Zaliczka ${kr(k.zaliczka_kr)}?`, async () => {
              try { await api('wywiad_wynajmij', { klucz: k.klucz }); zakladka = 'siatka'; await przeladuj(`${k.imie} dołącza do siatki.`); } catch (e) { await przeladuj(e.message, true); }
            }) }, 'Wynajmij')),
          h('p.maly-tekst', { style: 'font-style:italic' }, k.charakter),
          h('div.maly-tekst', Object.entries(k.cechy).map(([c, v]) => `${nazwyCech[c] || c} ${v}`).join(' · ')),
          h('div.maly-tekst', Object.entries(k.umiejetnosci).sort((a, b) => b[1] - a[1]).map(([u, v]) => `${UMIEJ_NAZWY[u] || u} ${v}`).join(' · ')),
          h('div.slaby.maly-tekst', `Stawka ${kr(k.stawka_kr_doba)} za dobę misji · zaliczka ${kr(k.zaliczka_kr)}`))));
    }

    // ---------- teczka ----------

    async function teczka() {
      if (!d.raporty.length) return h('div.pusto', 'Teczka jest pusta.');
      return panel(null, h('ul.lista', d.raporty.map((r) => h('li', { style: 'cursor:pointer', onclick: () => raport(r.id) }, h('div.rzad',
        h('div.rozpycha', h('div', `${r.cel_nazwa} — ${kat(r.kategoria)}`),
          h('div.slaby.maly-tekst', [TYPY_CELU[r.cel_typ], `dane z ${czasGry(r.chwila_s)}`, r.zrodlo === 'mg' ? 'od MG' : null, r.przekazal ? `od: ${r.przekazal}` : null].filter(Boolean).join(' · '))),
        h('span', { title: `jakość ${r.jakosc}/5` }, gwiazdki(r.jakosc)))))));
    }

    async function raport(id) {
      const tresc = h('div', h('div.pusto', 'Odszyfrowuję…'));
      wyczysc(korzen).append(h('div.app-glowa', h('h1', 'Raport')), tresc);
      ctx.ustawWstecz(() => { rysuj(); return true; });
      try {
        const { raport: r } = await api('wywiad_raport', undefined, { id });
        await wczytajCele().catch(() => null);
        const odbiorca = h('select', (cele?.gracz || []).map((g) => h('option', { value: g.id }, g.nazwa)));
        const daneR = r.dane || { wiersze: [], tabele: [] };
        wyczysc(tresc).append(
          panel(`${r.cel_nazwa} — ${r.kategoria_nazwa}`,
            h('div.slaby.maly-tekst', `${TYPY_CELU[r.cel_typ]} · dane z ${czasGry(r.chwila_s)} · jakość ${gwiazdki(r.jakosc)} · ${r.zrodlo === 'mg' ? 'materiał od MG' : r.zrodlo === 'przekaz' ? 'kopia przekazana' : 'materiał własny'}`),
            daneR.wiersze.length ? tabela(['Pozycja', 'Wartość'], daneR.wiersze.map((x) => h('tr', h('td.slaby', x.e),
              h('td', x.w === null ? h('span', { style: 'letter-spacing:-1px;opacity:.7' }, '████████ ', h('span.slaby.maly-tekst', 'niezgrane')) : x.w)))) : null),
          ...daneR.tabele.map((t) => panel(t.t + (t.fragment ? ' (fragment)' : ''),
            t.brak ? h('div.pusto', '████ Materiał nieczytelny przy tej jakości.')
              : tabela(t.k, t.w.map((wr) => h('tr', wr.map((c) => h('td', c))))))),
          panel('Przekaż kopię',
            h('div.rzad', odbiorca, h('button.przycisk.drugi.maly', { onclick: async () => {
              try { await api('wywiad_przekaz', { id: r.id, uid: odbiorca.value }); pokaz('Kopia przekazana.'); rysuj(); } catch (e) { tresc.prepend(h('div.komunikat.blad', e.message)); }
            } }, 'Przekaż'))));
      } catch (e) { wyczysc(tresc).append(h('div.komunikat.blad', e.message)); }
    }

    // ---------- kontrwywiad ----------

    async function kontrwywiad() {
      if (!d.slady.length) return h('div.pusto', 'Nic nie wskazuje, by ktoś się tobą (albo twoimi firmami) interesował.');
      return panel('Co zauważyła ochrona', h('ul.lista', d.slady.map((s) => h('li',
        h('div', h('strong', SLADY[s.rodzaj] || s.rodzaj), h('span.slaby.maly-tekst', ` · ${TYPY_CELU[s.cel_typ]} · ${czasGry(s.chwila_s)}`)),
        h('div.maly-tekst', s.opis)))));
    }

    // ---------- MG ----------

    async function mg() {
      const r = await api('mg_wywiad');
      await wczytajCele();
      const zamknij = (m) => {
        const wyn = h('select', Object.entries(WYNIKI).map(([k, [n]]) => h('option', { value: k }, n)));
        const jak = h('select', [1, 2, 3, 4, 5].map((j) => h('option', { value: j, selected: j === 3 }, `jakość ${j}`)));
        const sl = h('select', [h('option', { value: '' }, 'bez śladu'), ...Object.entries(SLADY).map(([k, n]) => h('option', { value: k }, n))]);
        return h('div.rzad', { style: 'flex-wrap:wrap;gap:6px;margin-top:8px' }, wyn, jak, sl,
          h('button.przycisk.maly', { onclick: async () => {
            try { await api('mg_wywiad_zamknij', { id: m.id, wynik: wyn.value, jakosc: Number(jak.value), slad: sl.value }); await przeladuj('Misja zamknięta.'); } catch (e) { await przeladuj(e.message, true); }
          } }, 'Zamknij misję'),
          h('button.przycisk.drugi.maly', { onclick: dwaKroki('Odwołać?', async () => {
            try { await api('mg_wywiad_anuluj', { id: m.id }); await przeladuj('Misja odwołana.'); } catch (e) { await przeladuj(e.message, true); }
          }) }, 'Odwołaj'));
      };
      const otwarte = r.misje.filter((m) => ['oczekuje_mg', 'w_toku'].includes(m.status));
      const reszta = r.misje.filter((m) => !['oczekuje_mg', 'w_toku'].includes(m.status));

      // wydanie raportu bez misji
      const rGracz = h('select', r.gracze.map((g) => h('option', { value: g.id }, g.nazwa)));
      const rTyp = h('select', ['gracz', 'firma', 'statek'].map((k) => h('option', { value: k }, TYPY_CELU[k])));
      const rCel = h('select');
      const rKat = h('select');
      const rJak = h('select', [1, 2, 3, 4, 5].map((j) => h('option', { value: j, selected: j === 3 }, `jakość ${j}`)));
      const rOch = h('select', [0, 1, 2, 3, 4, 5].map((j) => h('option', { value: j }, j ? `ochrona ${j}` : 'domyślna')));
      const rUwagi = h('input', { placeholder: 'uwagi o ochronie (widoczne w raporcie zabezpieczeń)' });
      const rTypZmien = () => {
        wyczysc(rCel).append(...(cele[rTyp.value] || []).map((c) => h('option', { value: c.id }, c.nazwa)));
        wyczysc(rKat).append(...d.kategorie.filter((k) => k.cele.includes(rTyp.value)).map((k) => h('option', { value: k.kod }, k.nazwa)));
      };
      rTyp.onchange = rTypZmien; rTypZmien();

      return h('div',
        panel(`Otwarte misje (${otwarte.length})`, otwarte.length ? otwarte.map((m) => h('div', { style: 'border-bottom:1px solid var(--linia);padding:8px 0' },
          h('div', h('strong', `${m.zleceniodawca} → ${m.cel_nazwa}`), h('span.slaby.maly-tekst',
            ` · ${kat(m.kategoria)} · ${m.tryb === 'sesja' ? 'sesja' : m.podejscie_nazwa} · ochrona ${m.ochrona}`
            + (m.tryb !== 'sesja' ? ` · plan: ${WYNIKI[m.wynik]?.[0] || '?'}${m.jakosc ? ' ' + m.jakosc + '/5' : ''}, podejrzenie ${m.podejrzenie}/${m.prog}${m.slad ? ', ślad: ' + SLADY[m.slad] : ''}, koniec ${m.koniec_s ? czasGry(m.koniec_s) : '?'}` : ''))),
          m.tryb === 'sesja' ? h('p.maly-tekst', m.opis) : h('ul.lista', m.etapy.map(etapWidok)),
          zamknij(m))) : h('div.pusto', 'Brak.')),
        panel('Wydaj raport lub ustaw ochronę',
          h('div.rzad', { style: 'flex-wrap:wrap;gap:6px' }, rTyp, rCel),
          h('div.rzad', { style: 'flex-wrap:wrap;gap:6px;margin-top:6px' }, rGracz, rKat, rJak,
            h('button.przycisk.maly', { onclick: async () => {
              try { await api('mg_wywiad_raport', { uid: rGracz.value, cel_typ: rTyp.value, cel_id: rCel.value, kategoria: rKat.value, jakosc: Number(rJak.value) }); await przeladuj('Raport wydany.'); } catch (e) { await przeladuj(e.message, true); }
            } }, 'Wydaj raport')),
          h('div.rzad', { style: 'flex-wrap:wrap;gap:6px;margin-top:6px' }, rOch, rUwagi,
            h('button.przycisk.drugi.maly', { onclick: async () => {
              try { await api('mg_wywiad_ochrona', { cel_typ: rTyp.value, cel_id: rCel.value, poziom: Number(rOch.value), uwagi: rUwagi.value }); await przeladuj('Ochrona zapisana.'); } catch (e) { await przeladuj(e.message, true); }
            } }, 'Zapisz ochronę')),
          r.ochrona.length ? tabela(['Cel', 'Poziom', 'Uwagi'], r.ochrona.map((o) => h('tr', h('td', `${TYPY_CELU[o.cel_typ]} ${o.cel_id}`), h('td', o.poziom), h('td', o.uwagi)))) : null),
        panel(`Szpiedzy graczy (${r.szpiedzy.length})`, r.szpiedzy.length ? tabela(['Szpieg', 'Siatka', 'Planeta', 'Stan', 'Lojalność', 'Konspiracja', 'Udane'],
          r.szpiedzy.map((s) => h('tr', h('td', s.imie), h('td', s.wlasciciel), h('td', s.planeta), h('td', s.stan), h('td', s.ukryte.lojalnosc ?? '—'),
            h('td', s.ukryte.konspiracja ?? '—'), h('td', s.misje_udane)))) : h('div.pusto', 'Brak.')),
        panel('Historia', reszta.length ? tabela(['Start', 'Kto', 'Cel', 'Kategoria', 'Wynik'], reszta.map((m) => h('tr', h('td', czasGry(m.start_s)), h('td', m.zleceniodawca),
          h('td', m.cel_nazwa), h('td', kat(m.kategoria)), h('td', m.status === 'anulowana' ? 'odwołana' : `${WYNIKI[m.wynik]?.[0] || '—'}${m.jakosc ? ' ' + m.jakosc + '/5' : ''}`))))
          : h('div.pusto', 'Brak.')));
    }

    // ---------- start ----------

    (async () => {
      korzen.append(h('div.app-glowa', h('h1', 'Wywiad')), h('div.pusto', 'Łączenie z siecią informatorów…'));
      try { await wczytaj(); await rysuj(); } catch (e) { wyczysc(korzen).append(h('div.app-glowa', h('h1', 'Wywiad')), h('div.komunikat.blad', e.message)); }
    })();
    // Misje w toku odsłaniają etapy z czasem świata — lista odświeża się sama, gdy jest na wierzchu.
    odswiez = setInterval(async () => {
      if (zakladka !== 'misje' || !d || !d.misje.some((m) => m.status === 'w_toku')) return;
      try { await wczytaj(); await rysuj(); } catch { /* następnym razem */ }
    }, 30000);
    return () => clearInterval(odswiez);
  },
};

const UMIEJ_NAZWY = {
  astronawigacja: 'Astronawigacja', atletyka: 'Atletyka', urok: 'Urok', zastraszanie: 'Zastraszanie', komputery: 'Komputery', opanowanie: 'Opanowanie',
  koordynacja: 'Koordynacja', oszustwo: 'Oszustwo', dyscyplina: 'Dyscyplina', przywodztwo: 'Przywództwo', mechanika: 'Mechanika', medycyna: 'Medycyna',
  negocjacje: 'Negocjacje', percepcja: 'Percepcja', pilotaz_plan: 'Pilotaż (plan.)', pilotaz_kosm: 'Pilotaż (kosm.)', odpornosc: 'Odporność',
  kretactwo: 'Krętactwo', skradanie: 'Skradanie', ulica: 'Znajomość ulicy', przetrwanie: 'Przetrwanie', czujnosc: 'Czujność', bijatyka: 'Bijatyka',
  walka_wrecz: 'Walka wręcz', bron_lekka: 'Broń lekka', w_edukacja: 'W: Edukacja', w_polswiatek: 'W: Półświatek', w_ksenologia: 'W: Ksenologia',
  w_jadro: 'W: Jądro', w_rubieze: 'W: Rubieże',
};
