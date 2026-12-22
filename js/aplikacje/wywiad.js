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
const TYPY_CELU = { gracz: 'Postać', npc: 'Inna osoba', firma: 'Firma', statek: 'Statek' };
const WYNIKI = { sukces: ['Sukces', 'var(--ok)'], porazka: ['Przerwana', 'var(--niepewny)'], spalony: ['Spalony', 'var(--zly)'], zatrzymany: ['Zatrzymany', 'var(--zly)'] };
const STAN_ETAPU = { zaliczony: '✔', przerwany: '✘', w_toku: '…', czeka: '·' };
const SLADY = { slad: 'Ślad', proba: 'Próba infiltracji', zatrzymanie: 'Zatrzymanie', ujawnienie: 'Ujawnienie zleceniodawcy',
  dezinformacja: 'Fałszywka połknięta', przejrzana: 'Fałszywka przejrzana', meldunek: 'Meldunek agenta', przewerbowanie: 'Przewerbowanie' };
const SLADY_MG = ['slad', 'proba', 'zatrzymanie', 'ujawnienie'];
const POZIOMY_PULAPKI = { 1: 'prosta', 2: 'staranna', 3: 'mistrzowska' };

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
        ['teczka', `Teczka (${d.raporty.length})`], ['rynek', 'Rynek'], ['kontrwywiad', `Kontrwywiad${d.slady.length ? ` (${d.slady.length})` : ''}`]];
      if (d.mg) zakladki.push(['mg', 'MG']);
      const tresc = h('div');
      wyczysc(korzen).append(
        h('div.app-glowa', h('h1', 'Wywiad'), h('span.podtytul', d.planeta ? `Jesteś na: ${d.planeta}` : 'Pozycja nieustalona')),
        komunikat,
        h('div.zakladki', zakladki.map(([k, n]) => h('button' + (k === zakladka ? '.aktywna' : ''), { onclick: () => { zakladka = k; komunikat = null; rysuj(); } }, n))),
        tresc);
      komunikat = null;
      try {
        tresc.append(await ({ misje, nowa, siatka, kantyna, teczka, rynek, kontrwywiad, mg }[zakladka])());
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
      const status = m.status === 'oczekuje_mg' ? h('span', { style: 'color:var(--niepewny)' }, 'Czeka na decyzję')
        : m.status === 'anulowana' ? h('span.slaby', 'Odwołana')
        : wynik ? h('span', { style: `color:${wynik[1]}` }, wynik[0] + (m.jakosc ? ` · jakość ${gwiazdki(m.jakosc)}` : ''))
        : h('span', { style: 'color:var(--akcent)' }, 'W toku · ' + m.nastroj);
      return panel(null,
        h('div.rzad', h('div.rozpycha', h('strong', m.cel_nazwa), h('div.slaby.maly-tekst',
          [TYPY_CELU[m.cel_typ], kat(m.kategoria), m.tryb === 'sesja' ? 'operacja specjalna' : m.podejscie_nazwa, m.tryb === 'sam' ? 'osobiście' : null,
            'start ' + czasGry(m.start_s), m.koszt_kr ? kr(m.koszt_kr) : null].filter(Boolean).join(' · '))), status),
        m.tryb === 'sesja' ? h('p.maly-tekst', m.opis) : h('ul.lista', m.etapy.map(etapWidok)),
        m.ucieczka ? h('p.maly-tekst', `Alarm! Ucieczka (${m.ucieczka.pula}): ${m.ucieczka.ok ? 'udana' : 'nieudana'}.`) : null,
        m.raport_id ? h('button.przycisk.drugi.maly', { onclick: () => raport(m.raport_id) }, 'Otwórz raport') : null);
    }

    async function misje() {
      if (!d.misje.length) return h('div.pusto', 'Brak misji. Wynajmij szpiega w kantynie albo zgłoś operację specjalną w zakładce „Nowa misja”.');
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
        h('option', { value: 'sesja' }, 'Operacja specjalna')]);
      const typ = h('select', Object.entries(TYPY_CELU).map(([k, n]) => h('option', { value: k }, n)));
      const cel = h('select');
      const szukaj = h('input', { placeholder: 'Imię i nazwisko (co najmniej 4 znaki)', hidden: true });
      const kategoria = h('select');
      const podejscie = h('select');
      const opisPod = h('div.maly-tekst');
      const opisSesji = h('textarea', { placeholder: 'Jak chcesz to rozegrać? (przykrywka, kontakty, sprzęt, plan B)', maxlength: 4000 });
      const polePod = h('div.pole', h('label', 'PODEJŚCIE'), podejscie, opisPod);
      const poleSesji = h('div.pole', { hidden: true }, h('label', 'PLAN OPERACJI'), opisSesji);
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
              : `Ochrona celu znana z rozpoznania: ${r.ochrona}/5.`, r.wzmocnienie ? ` Rozpoznanie ułatwi zadanie.` : ''),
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
          await przeladuj('Zgłoszenie wysłane do centrali wywiadu.');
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
          s.kaucja_kr ? h('button.przycisk.maly', { onclick: dwaKroki(`Kaucja ${kr(s.kaucja_kr)}?`, async () => {
            try { await api('wywiad_wykup', { osoba_id: s.osoba_id }); await przeladuj(`${s.imie} wychodzi za kaucją.`); } catch (e) { await przeladuj(e.message, true); }
          }) }, 'Wykup') : null,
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
        h('p.maly-tekst.slaby', `Ludzie do wynajęcia na ${r.planeta}. Nowi zjawiają się co dwie doby i nikt nie zostaje długo.`),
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
          h('div.slaby.maly-tekst', [TYPY_CELU[r.cel_typ], `dane z ${czasGry(r.chwila_s)}`, r.zrodlo === 'mg' ? 'od centrali' : null, r.przekazal ? `od: ${r.przekazal}` : null].filter(Boolean).join(' · '))),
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
            h('div.slaby.maly-tekst', `${TYPY_CELU[r.cel_typ]} · dane z ${czasGry(r.chwila_s)} · jakość ${gwiazdki(r.jakosc)} · ${r.zrodlo === 'mg' ? 'materiał centrali' : ({ przekaz: 'kopia przekazana', rynek: 'kupiony na rynku', spreparowany: 'spreparowany przez ciebie' })[r.zrodlo] || 'materiał własny'}`),
            r.falszywy !== undefined ? h('div.maly-tekst', { style: `color:${r.falszywy ? 'var(--zly)' : 'var(--ok)'}` }, r.falszywy ? 'MG: to fałszywka (gracz tego nie widzi).' : 'MG: materiał prawdziwy.') : null,
            r.mapa_do_s ? h('div.maly-tekst.status-dostepny', r.jakosc >= 3 ? `Statki celu widać na mapie galaktyki do ${czasGry(r.mapa_do_s)}.` : `Namiary statków celu są na mapie galaktyki do ${czasGry(r.mapa_do_s)}.`) : null,
            daneR.wiersze.length ? tabela(['Pozycja', 'Wartość'], daneR.wiersze.map((x) => h('tr', h('td.slaby', x.e),
              h('td', x.w === null ? h('span', { style: 'letter-spacing:-1px;opacity:.7' }, '████████ ', h('span.slaby.maly-tekst', 'niezgrane')) : x.w)))) : null),
          ...daneR.tabele.map((t) => panel(t.t + (t.fragment ? ' (fragment)' : ''),
            t.brak ? h('div.pusto', '████ Materiał nieczytelny przy tej jakości.')
              : tabela(t.k, t.w.map((wr) => h('tr', wr.map((c) => h('td', c))))))),
          ...(r.rynek ? [rynekRaportu(r)] : []),
          panel('Przekaż kopię',
            h('div.rzad', odbiorca, h('button.przycisk.drugi.maly', { onclick: async () => {
              try { await api('wywiad_przekaz', { id: r.id, uid: odbiorca.value }); pokaz('Kopia przekazana.'); rysuj(); } catch (e) { tresc.prepend(h('div.komunikat.blad', e.message)); }
            } }, 'Przekaż'))));
      } catch (e) { wyczysc(tresc).append(h('div.komunikat.blad', e.message)); }
    }

    // ---------- kontrwywiad ----------

    // ---------- rynek ----------

    // Panel rynku w widoku raportu: ocena zakupu, aktywna oferta albo wystawienie na sprzedaż.
    function rynekRaportu(r) {
      const rk = r.rynek;
      const info = h('div');
      const zrobTu = (akcja, dane) => async () => {
        try { await api(akcja, dane); await wczytaj(); await raport(r.id); } catch (e) { wyczysc(info).append(h('div.komunikat.blad', e.message)); }
      };
      const ocena = !rk.zakup ? null : rk.zakup.ocena !== null
        ? h('p.maly-tekst', `Twoja ocena zakupu: ${rk.zakup.ocena > 0 ? '✓ zgodny' : '✗ podejrzany'}.`)
        : h('div.rzad', { style: 'flex-wrap:wrap;gap:6px;margin-bottom:8px' }, h('span.maly-tekst', 'Oceń sprzedawcę (raz):'),
          h('button.przycisk.drugi.maly', { onclick: zrobTu('wywiad_rynek_ocen', { id: rk.zakup.id, ocena: 1 }) }, '✓ Zgodny'),
          h('button.przycisk.drugi.maly', { onclick: zrobTu('wywiad_rynek_ocen', { id: rk.zakup.id, ocena: -1 }) }, '✗ Podejrzany'));
      if (rk.oferta) {
        return panel('Rynek', ocena,
          h('p.maly-tekst', `Wystawiony za ${kr(rk.oferta.cena_kr)}${rk.oferta.wylacznosc ? ' na wyłączność' : ''} do ${czasGry(rk.oferta.wygasa_s)} · sprzedano ${rk.oferta.sprzedano}×.`),
          h('button.przycisk.drugi.maly', { onclick: zrobTu('wywiad_rynek_wycofaj', { id: rk.oferta.id }) }, 'Wycofaj ofertę'), info);
      }
      const cena = h('input', { type: 'number', min: 50, step: 50, value: Math.max(50, rk.sugestia_kr), style: 'width:9em' });
      const wylacznosc = h('input', { type: 'checkbox' });
      const opis = h('input', { placeholder: 'krótki opis dla kupujących (bez zdradzania treści)', maxlength: 500 });
      return panel('Rynek', ocena,
        h('p.maly-tekst.slaby', `Cena sugerowana: ${kr(rk.sugestia_kr)} (kategoria, jakość, świeżość). Kupujący nie pozna twojej tożsamości.`),
        h('div.rzad', { style: 'flex-wrap:wrap;gap:6px' }, cena, h('span.maly-tekst', 'kr'), h('label.maly-tekst', { title: 'Oryginał przejdzie na kupującego, zniknie z twojej teczki' }, wylacznosc, ' na wyłączność')),
        h('div.pole', { style: 'margin-top:8px' }, opis),
        h('button.przycisk.maly', { onclick: dwaKroki('Wystawić?', async () => {
          await zrobTu('wywiad_rynek_wystaw', { raport_id: r.id, cena: Number(cena.value), wylacznosc: wylacznosc.checked, opis: opis.value })();
        }) }, 'Wystaw na rynek'), info);
    }

    const notowanie = (n) => `${n.sprzedaze} sprzedaży · ✓ ${n.plus} · ✗ ${n.minus}`;
    const wiekDanych = (chwila, teraz) => { const dni = Math.max(0, (teraz - chwila) / 86400); return dni < 1 ? 'świeże' : `${Math.round(dni)} dób temu`; };

    async function rynek() {
      const r = await api('wywiad_rynek');
      if (!r.dostepny) return h('div.pusto', 'Rynek raportów jest jeszcze zamknięty (kod 023).');
      const filtrKat = h('select', [h('option', { value: '' }, 'wszystkie kategorie'), ...d.kategorie.map((k) => h('option', { value: k.kod }, k.nazwa))]);
      const filtrTyp = h('select', [h('option', { value: '' }, 'wszystkie cele'), ...Object.entries(TYPY_CELU).map(([k, n]) => h('option', { value: k }, n))]);
      const szukaj = h('input', { placeholder: 'szukaj celu' });
      const lista = h('div');
      const oferta = (o) => panel(null,
        h('div.rzad', h('div.rozpycha', h('strong', `${o.cel_nazwa} — ${kat(o.kategoria)}`),
          h('div.slaby.maly-tekst', [TYPY_CELU[o.cel_typ], `jakość ${gwiazdki(o.jakosc)}`, `dane: ${czasGry(o.chwila_s)} (${wiekDanych(o.chwila_s, r.teraz)})`,
            o.wylacznosc ? 'na wyłączność' : (o.sprzedano ? `sprzedano ${o.sprzedano}×` : null)].filter(Boolean).join(' · '))),
          h('strong', kr(o.cena_kr))),
        o.opis ? h('p.maly-tekst', o.opis) : null,
        h('div.rzad', h('span.slaby.maly-tekst.rozpycha', `${o.sprzedawca} · ${notowanie(o.notowanie)}`),
          o.moja ? h('span.slaby.maly-tekst', 'twoja oferta')
            : o.kupiona ? h('span.maly-tekst', { style: 'color:var(--ok)' }, 'kupione — w teczce')
            : h('button.przycisk.maly', { onclick: dwaKroki(`Zapłacić ${kr(o.cena_kr)}?`, async () => {
              try { const x = await api('wywiad_rynek_kup', { id: o.id }); await wczytaj(); raport(x.raport_id); } catch (e) { await przeladuj(e.message, true); }
            }) }, 'Kup')));
      const filtruj = () => {
        const f = szukaj.value.trim().toLowerCase();
        const pasuje = r.oferty.filter((o) => (!filtrKat.value || o.kategoria === filtrKat.value) && (!filtrTyp.value || o.cel_typ === filtrTyp.value)
          && (!f || o.cel_nazwa.toLowerCase().includes(f)));
        wyczysc(lista).append(...(pasuje.length ? pasuje.map(oferta) : [h('div.pusto', 'Nic takiego teraz nie krąży.')]));
      };
      filtrKat.onchange = filtruj; filtrTyp.onchange = filtruj; szukaj.oninput = filtruj; filtruj();
      return h('div',
        h('p.maly-tekst.slaby', `Giełda półświatka: sprzedawcy są anonimowi, widać tylko ich notowanie. Pośrednik bierze ${Math.round(r.prowizja * 100)}% od sprzedaży. Treść raportu widać dopiero po zakupie — i nikt nie gwarantuje, że jest prawdziwa.`),
        h('div.rzad', { style: 'flex-wrap:wrap;gap:6px;margin-bottom:10px' }, filtrKat, filtrTyp, szukaj),
        lista,
        r.moje.length ? panel(`Twoje oferty · ${notowanie(r.notowanie)}`, tabela(['Raport', 'Cena', 'Sprzedano', 'Status', ''], r.moje.map((o) => h('tr',
          h('td', `${o.cel_nazwa} — ${kat(o.kategoria)}`), h('td', kr(o.cena_kr)), h('td', o.sprzedano), h('td', { aktywna: 'aktywna', sprzedana: 'sprzedana', wycofana: 'wycofana', wygasla: 'wygasła' }[o.status] || o.status),
          h('td', o.status === 'aktywna' ? h('button.przycisk.drugi.maly', { onclick: wykonaj('wywiad_rynek_wycofaj', { id: o.id }, 'Oferta wycofana.') }, 'Wycofaj') : null))))) : null);
    }

    const wykonaj = (akcja, dane, tekst) => async () => {
      try { const x = await api(akcja, dane); await przeladuj(x?.komunikat || tekst); } catch (e) { await przeladuj(e.message, true); }
    };

    // Edytor fałszywki o celu, który kontrolujesz (MG: o dowolnym, bez opłat). Zastawia pułapkę na szpiegów
    // albo od razu wystawia spreparowany raport na rynek. cennik null — MG.
    function edytorFalszywki(c, el, cennik) {
      const kategoria = h('select', d.kategorie.filter((k) => k.cele.includes(c.typ)).map((k) => h('option', { value: k.kod }, k.nazwa)));
      const poziom = h('select', Object.entries(POZIOMY_PULAPKI).map(([p, n]) => h('option', { value: p }, cennik ? `${n} · ${kr(cennik.pulapka[p])}/dobę` : n)));
      const dni = h('select', (cennik?.dni || [7, 30]).map((x) => h('option', { value: x }, `${x} dób`)));
      const znieksztalc = h('input', { type: 'checkbox', checked: true });
      const ukryj = h('input', { type: 'checkbox' });
      const jakosc = h('select', [1, 2, 3, 4, 5].map((j) => h('option', { value: j, selected: j === 4 }, `wygląda na jakość ${j}`)));
      const cena = h('input', { type: 'number', min: 50, step: 50, value: 3000, style: 'width:9em' });
      const wylacznosc = h('input', { type: 'checkbox' });
      const pola = h('div');
      let wpisy = {};
      const wczytajWzor = async () => {
        wyczysc(pola).append(h('div.pusto', 'Wyciągam prawdziwe dane…'));
        try {
          const w = await api('wywiad_pulapka_wzor', { cel_typ: c.typ, cel_id: c.id, kategoria: kategoria.value });
          wpisy = {};
          wyczysc(pola).append(
            tabela(['Pozycja', 'Prawda', 'Fałszywa wartość'], w.wiersze.map((x) => {
              const pole = h('input', { placeholder: x.n ? 'puste = zniekształcona albo prawdziwa' : 'puste = prawdziwa', maxlength: 300 });
              wpisy[x.e] = pole;
              return h('tr', h('td.slaby', x.e), h('td', x.w), h('td', pole));
            })),
            w.tabele.length ? h('p.maly-tekst.slaby', 'Zestawienia: ' + w.tabele.join(', ') + '.') : null);
        } catch (e) { wyczysc(pola).append(h('div.komunikat.blad', e.message)); }
      };
      kategoria.onchange = wczytajWzor;
      const tresc = () => ({ cel_typ: c.typ, cel_id: c.id, kategoria: kategoria.value, znieksztalc: znieksztalc.checked, ukryj_tabele: ukryj.checked,
        nadpisania: Object.fromEntries(Object.entries(wpisy).map(([e, p]) => [e, p.value.trim()]).filter(([, v]) => v)) });
      const zastaw = () => wykonaj('wywiad_pulapka_ustaw', { ...tresc(), poziom: Number(poziom.value), dni: Number(dni.value) }, 'Fałszywka zastawiona.')();
      const sprzedaj = () => wykonaj('wywiad_rynek_spreparuj', { ...tresc(), jakosc: Number(jakosc.value), cena: Number(cena.value), wylacznosc: wylacznosc.checked },
        'Spreparowany raport wystawiony na rynek.')();
      wyczysc(el).append(h('div', { style: 'margin-top:10px;border-top:1px solid var(--linia);padding-top:10px' },
        h('p.maly-tekst', 'Fałszywka podmienia materiał o tym celu. Zastawiona — czeka na szpiegów (ich analityk może ją przejrzeć). Wystawiona na rynek — trafia do kupujących jako zwykły raport.'),
        h('div.rzad', { style: 'flex-wrap:wrap;gap:6px' }, kategoria),
        pola,
        h('label.maly-tekst', { style: 'display:block;margin-top:6px' }, znieksztalc, ' zniekształć pozostałe liczby'),
        h('label.maly-tekst', { style: 'display:block' }, ukryj, ' ukryj zestawienia (wyjdą jako nieczytelne)'),
        h('div.rzad', { style: 'flex-wrap:wrap;gap:6px;margin-top:8px' }, poziom, dni,
          h('button.przycisk.maly', { onclick: dwaKroki(cennik ? 'Zapłacić i zastawić?' : 'Zastawić?', zastaw) }, 'Zastaw na szpiegów')),
        h('div.rzad', { style: 'flex-wrap:wrap;gap:6px;margin-top:6px' }, jakosc, cena, h('span.maly-tekst', 'kr'),
          h('label.maly-tekst', wylacznosc, ' na wyłączność'),
          h('button.przycisk.drugi.maly', { onclick: dwaKroki('Wystawić?', sprzedaj) }, 'Sprzedaj na rynku'))));
      wczytajWzor();
    }

    async function kontrwywiad() {
      const r = await api('wywiad_kontrwywiad');
      const slady = panel('Co zauważyła ochrona', r.slady.length ? h('ul.lista', r.slady.map((s) => h('li',
        h('div', h('strong', SLADY[s.rodzaj] || s.rodzaj), h('span.slaby.maly-tekst', ` · ${TYPY_CELU[s.cel_typ]} · ${czasGry(s.chwila_s)}`)),
        h('div.maly-tekst', s.opis))))
        : h('div.pusto', 'Nic nie wskazuje, by ktoś się tobą (albo twoimi firmami) interesował.'));
      if (!r.dostepny) return h('div', h('p.maly-tekst.slaby', 'Ochrony i fałszywek nie da się jeszcze zamówić (kod 022).'), slady);
      const zrob = (akcja, dane, tekst) => async () => {
        try { const x = await api(akcja, dane); await przeladuj(x?.komunikat || tekst); } catch (e) { await przeladuj(e.message, true); }
      };

      const zatrzymani = r.zatrzymani.length ? panel(`Zatrzymani (${r.zatrzymani.length})`, r.zatrzymani.map((s) => h('div', { style: 'border-bottom:1px solid var(--linia);padding:8px 0' },
        h('div.rzad', h('div.rozpycha', h('strong', s.imie), h('div.slaby.maly-tekst', `z siatki: ${s.siatka} · zatrzymany przy: ${s.cel} · ${czasGry(s.zatrzymany_s)}`)),
          h('button.przycisk.maly', { disabled: s.proba, title: s.proba ? 'Próba już była' : 'Szansa zależy od jego lojalności wobec mocodawcy',
            onclick: dwaKroki(`Oferta ${kr(s.koszt_kr)}?`, zrob('wywiad_zatrzymany', { osoba_id: s.osoba_id, decyzja: 'przewerbuj' })) }, s.proba ? 'Odmówił' : 'Przewerbuj'),
          h('button.przycisk.drugi.maly', { onclick: dwaKroki('Wypuścić?', zrob('wywiad_zatrzymany', { osoba_id: s.osoba_id, decyzja: 'wypusc' })) }, 'Wypuść')),
        h('p.maly-tekst.slaby', 'Przewerbowany wraca do swojej siatki, jakby go wypuszczono, i melduje o każdym zleceniu. Misje przeciw tobie przyniosą jego mocodawcy fałszywki.'),
        h('details', h('summary.maly-tekst', 'Karta z przesłuchania'), rysujCV(h, s.eote))))) : null;

      const informatorzy = r.informatorzy.length ? panel('Nasi ludzie w obcych siatkach', tabela(['Agent', 'Siatka', 'Pracuje dla', 'Stan'],
        r.informatorzy.map((x) => h('tr', h('td', x.imie), h('td', x.siatka), h('td', x.dla), h('td', x.stan))))) : null;

      const cenaOchrony = (typ, plus, dni) => (r.cennik.ochrona[typ] || 1000) * plus * plus * dni;
      const celPanel = (c) => {
        const plus = h('select', [1, 2].map((p) => h('option', { value: p }, `+${p}`)));
        const dni = h('select', r.cennik.dni.map((x) => h('option', { value: x }, `${x} dób`)));
        const cena = h('span.slaby.maly-tekst');
        const przelicz = () => { cena.textContent = kr(cenaOchrony(c.typ, Number(plus.value), Number(dni.value))); };
        plus.onchange = przelicz; dni.onchange = przelicz; przelicz();
        const edytor = h('div');
        return panel(null,
          h('div.rzad', h('div.rozpycha', h('strong', c.nazwa), h('div.slaby.maly-tekst', TYPY_CELU[c.typ])),
            h('span', { title: `bazowa ${c.ochrona_bazowa}${c.kupiona ? `, wynajęta +${c.kupiona.plus}` : ''}` }, `Ochrona ${c.ochrona}/5`)),
          c.kupiona ? h('div.maly-tekst', `Wynajęta ochrona +${c.kupiona.plus} do ${czasGry(c.kupiona.do_s)}.`) : null,
          h('div.rzad', { style: 'flex-wrap:wrap;gap:6px;margin-top:8px' }, h('span.maly-tekst', 'Wynajmij ochronę'), plus, dni, cena,
            h('button.przycisk.drugi.maly', { onclick: dwaKroki('Zapłacić?', async () => {
              await zrob('wywiad_ochrona_kup', { cel_typ: c.typ, cel_id: c.id, plus: Number(plus.value), dni: Number(dni.value) }, 'Ochrona wynajęta.')();
            }) }, 'Wynajmij')),
          c.pulapki.length ? h('div', { style: 'margin-top:10px' }, h('div.maly-tekst', 'Zastawione fałszywki'), tabela(['Kategoria', 'Poziom', 'Do', 'Połknięta / przejrzana', ''],
            c.pulapki.map((p) => h('tr', h('td', kat(p.kategoria)), h('td', POZIOMY_PULAPKI[p.poziom]), h('td', czasGry(p.do_s)), h('td', `${p.zadzialala} / ${p.przejrzana}`),
              h('td', h('button.przycisk.drugi.maly', { onclick: dwaKroki('Zwinąć?', zrob('wywiad_pulapka_usun', { id: p.id }, 'Fałszywka zwinięta.')) }, 'Zwiń')))))) : null,
          h('div.rzad', { style: 'margin-top:8px' }, h('button.przycisk.drugi.maly', { onclick: () => edytorFalszywki(c, edytor, r.cennik) }, 'Przygotuj fałszywkę')),
          edytor);
      };

      return h('div', zatrzymani, informatorzy, ...r.cele.map(celPanel), slady);
    }

    // ---------- MG ----------

    async function mg() {
      const r = await api('mg_wywiad');
      await wczytajCele();
      const zamknij = (m) => {
        const wyn = h('select', Object.entries(WYNIKI).map(([k, [n]]) => h('option', { value: k }, n)));
        const jak = h('select', [1, 2, 3, 4, 5].map((j) => h('option', { value: j, selected: j === 3 }, `jakość ${j}`)));
        const sl = h('select', [h('option', { value: '' }, 'bez śladu'), ...SLADY_MG.map((k) => h('option', { value: k }, SLADY[k]))]);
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
      const rTyp = h('select', Object.keys(TYPY_CELU).map((k) => h('option', { value: k }, TYPY_CELU[k])));
      const rSzukaj = h('input', { placeholder: 'Imię i nazwisko (co najmniej 4 znaki)', hidden: true });
      const rCel = h('select');
      const rKat = h('select');
      const rJak = h('select', [1, 2, 3, 4, 5].map((j) => h('option', { value: j, selected: j === 3 }, `jakość ${j}`)));
      const rOch = h('select', [0, 1, 2, 3, 4, 5].map((j) => h('option', { value: j }, j ? `ochrona ${j}` : 'domyślna')));
      const rUwagi = h('input', { placeholder: 'uwagi o ochronie (widoczne w raporcie zabezpieczeń)' });
      const rEdytor = h('div');
      const rTypZmien = () => {
        wyczysc(rEdytor);
        rSzukaj.hidden = rTyp.value !== 'npc';
        wyczysc(rCel).append(...(cele[rTyp.value] || []).map((c) => h('option', { value: c.id }, c.nazwa)));
        wyczysc(rKat).append(...d.kategorie.filter((k) => k.cele.includes(rTyp.value)).map((k) => h('option', { value: k.kod }, k.nazwa)));
      };
      rTyp.onchange = rTypZmien; rTypZmien();
      rCel.onchange = () => wyczysc(rEdytor);
      let rSzukajT = null;
      rSzukaj.oninput = () => {
        clearTimeout(rSzukajT);
        rSzukajT = setTimeout(async () => {
          try {
            const { npc } = await api('wywiad_cele', undefined, { q: rSzukaj.value.trim() || '-' });
            wyczysc(rEdytor);
            wyczysc(rCel).append(...npc.map((c) => h('option', { value: c.id }, c.nazwa + (c.opis ? ` — ${c.opis}` : ''))));
          } catch { /* następna litera spróbuje znowu */ }
        }, 350);
      };

      return h('div',
        panel(`Otwarte misje (${otwarte.length})`, otwarte.length ? otwarte.map((m) => h('div', { style: 'border-bottom:1px solid var(--linia);padding:8px 0' },
          h('div', h('strong', `${m.zleceniodawca} → ${m.cel_nazwa}`), h('span.slaby.maly-tekst',
            ` · ${kat(m.kategoria)} · ${m.tryb === 'sesja' ? 'sesja' : m.podejscie_nazwa} · ochrona ${m.ochrona}`
            + (m.tryb !== 'sesja' ? ` · plan: ${WYNIKI[m.wynik]?.[0] || '?'}${m.jakosc ? ' ' + m.jakosc + '/5' : ''}, podejrzenie ${m.podejrzenie}/${m.prog}${m.slad ? ', ślad: ' + SLADY[m.slad] : ''}, koniec ${m.koniec_s ? czasGry(m.koniec_s) : '?'}` : ''))),
          m.tryb === 'sesja' ? h('p.maly-tekst', m.opis) : h('ul.lista', m.etapy.map(etapWidok)),
          zamknij(m))) : h('div.pusto', 'Brak.')),
        panel('Wydaj raport lub ustaw ochronę',
          h('div.rzad', { style: 'flex-wrap:wrap;gap:6px' }, rTyp, rSzukaj, rCel),
          h('div.rzad', { style: 'flex-wrap:wrap;gap:6px;margin-top:6px' }, rGracz, rKat, rJak,
            h('button.przycisk.maly', { onclick: async () => {
              try { await api('mg_wywiad_raport', { uid: rGracz.value, cel_typ: rTyp.value, cel_id: rCel.value, kategoria: rKat.value, jakosc: Number(rJak.value) }); await przeladuj('Raport wydany.'); } catch (e) { await przeladuj(e.message, true); }
            } }, 'Wydaj raport')),
          h('div.rzad', { style: 'flex-wrap:wrap;gap:6px;margin-top:6px' }, rOch, rUwagi,
            h('button.przycisk.drugi.maly', { onclick: async () => {
              try { await api('mg_wywiad_ochrona', { cel_typ: rTyp.value, cel_id: rCel.value, poziom: Number(rOch.value), uwagi: rUwagi.value }); await przeladuj('Ochrona zapisana.'); } catch (e) { await przeladuj(e.message, true); }
            } }, 'Zapisz ochronę'),
            h('button.przycisk.drugi.maly', { onclick: () => { if (rCel.value) edytorFalszywki({ typ: rTyp.value, id: rCel.value }, rEdytor, null); } }, 'Przygotuj fałszywkę')),
          rEdytor,
          r.ochrona.length ? tabela(['Cel', 'Poziom', 'Uwagi'], r.ochrona.map((o) => h('tr', h('td', `${TYPY_CELU[o.cel_typ]} ${o.cel_id}`), h('td', o.poziom), h('td', o.uwagi)))) : null),
        panel(`Szpiedzy graczy (${r.szpiedzy.length})`, r.szpiedzy.length ? tabela(['Szpieg', 'Siatka', 'Planeta', 'Stan', 'Lojalność', 'Konspiracja', 'Udane', 'Zatrzymany przez', 'Podwójny dla'],
          r.szpiedzy.map((s) => h('tr', h('td', s.imie), h('td', s.wlasciciel), h('td', s.planeta), h('td', s.stan), h('td', s.ukryte.lojalnosc ?? '—'),
            h('td', s.ukryte.konspiracja ?? '—'), h('td', s.misje_udane), h('td', s.zatrzymal || '—'), h('td', s.podwojny || '—')))) : h('div.pusto', 'Brak.')),
        (r.kupione?.length || r.pulapki?.length) ? panel('Kontrwywiad graczy',
          r.kupione.length ? tabela(['Wynajęta ochrona', 'Plus', 'Do', 'Koszt'], r.kupione.map((k) => h('tr', h('td', `${TYPY_CELU[k.cel_typ]} ${k.cel_id}`), h('td', '+' + k.plus),
            h('td', czasGry(Number(k.do_s))), h('td', kr(k.koszt_kr))))) : null,
          r.pulapki.length ? tabela(['Fałszywka', 'Kategoria', 'Poziom', 'Nadpisania', 'Do', 'Połknięta / przejrzana'], r.pulapki.map((p) => h('tr', h('td', `${TYPY_CELU[p.cel_typ]} ${p.cel_id}`),
            h('td', kat(p.kategoria)), h('td', POZIOMY_PULAPKI[p.poziom]),
            h('td.maly-tekst', Object.entries(JSON.parse(p.nadpisania || '{}')).map(([e, v]) => `${e} → ${v}`).join('; ') + (Number(p.znieksztalc) ? ' · liczby zniekształcone' : '') + (Number(p.ukryj_tabele) ? ' · bez zestawień' : '')),
            h('td', czasGry(Number(p.do_s))), h('td', `${p.zadzialala} / ${p.przejrzana}`)))) : null) : null,
        r.rynek?.length ? panel('Rynek raportów', tabela(['Sprzedawca', 'Raport', 'Jakość', 'Cena', 'Sprzedano', 'Prawda'], r.rynek.map((x) => h('tr', { style: 'cursor:pointer', onclick: () => raport(x.raport_id) },
          h('td', x.sprzedawca), h('td', `${x.cel_nazwa} — ${kat(x.kategoria)}`), h('td', gwiazdki(x.jakosc)), h('td', kr(x.cena_kr)), h('td', x.sprzedano),
          h('td', { style: `color:${x.falszywy ? 'var(--zly)' : 'var(--ok)'}` }, x.falszywy ? (x.zrodlo === 'spreparowany' ? 'spreparowany' : 'fałszywka') : 'prawdziwy'))))) : null,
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
