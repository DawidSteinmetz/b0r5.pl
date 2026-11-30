// Nasłuch: kartridż ISB do wyławiania słabych sygnałów z szumu galaktyki (api/nasluch.php,
// narzedzia/planety/MECHANIKA.md 14). 12 parametrów w czterech etapach; serwer odsyła tylko jakość odbioru
// etapów, a po dokładnym ustawieniu wszystkich — treść i przybliżoną pozycję nadawcy.

import { h, wyczysc, pamiec, dataKrotka, zegarSwiata } from '../rdzen/narzedzia.js';
import { api } from '../rdzen/api.js';

const IKONA = '<path d="M10 34a20 20 0 0 1 0-20"/><path d="M38 14a20 20 0 0 1 0 20"/><path d="M16 29a11 11 0 0 1 0-10"/><path d="M32 19a11 11 0 0 1 0 10"/><circle cx="24" cy="24" r="3"/><path d="M24 27v13"/>';

const utc = (s) => (s ? String(s).replace(' ', 'T') + 'Z' : s);
const procent = (v) => (v == null ? 'szum' : `${(v * 100).toFixed(v > 0.999 ? 1 : 3)}%`);

export default {
  id: 'nasluch',
  nazwa: 'Nasłuch',
  ikona: IKONA,
  // Tylko gra właściwa (instancje, np. OPEN TTD, nie mają nasłuchu ani tabel 117–120).
  dostep: (stan) => !zegarSwiata().instancja && (stan.uzytkownik?.rola === 'mg' || !!stan.nasluch?.zainstalowano),

  uruchom(w, ctx) {
    let def = null, wartosci = null, wynik = null, zegar = 0, ramka = 0, zywy = true, numer = 0;
    let naEkranie = false, doStrojenia = false;             // naEkranie: choć kawałek aplikacji widać (obserwator niżej)
    const etapyEl = h('div.nasluch-etapy');
    const tekst = h('div.nasluch-tekst', '…');
    const pozycja = h('div');
    const komunikat = h('div');
    const dziennik = h('ul.lista');
    const mg = h('div');
    const plotno = h('canvas.nasluch-plotno', { width: 640, height: 150 });
    const g = plotno.getContext('2d');

    w.append(h('div.nasluch',
      h('p.slaby.maly-tekst', 'Kartridż ISB · NS-12. Słabe nadajniki giną w szumie galaktyki. Dostrój nośną, a gdy sygnał się zaczepi, kolejne etapy: demodulację, dekodowanie i odszyfrowanie. Każdy parametr musi być ustawiony co do jednostki.'),
      plotno, etapyEl,
      h('div.slaby.maly-tekst', { style: 'margin-top:12px' }, 'Odebrana treść'), tekst, pozycja, komunikat,
      h('details', { style: 'margin-top:14px' }, h('summary', 'Dziennik czujników po skokach'), dziennik),
      mg));

    const zapamietaj = () => pamiec.zapisz('nasluch_wartosci', wartosci);

    function rysujEtapy() {
      wyczysc(etapyEl);
      def.etapy.forEach((nazwa, e) => {
        const st = wynik?.etapy?.[e];
        const pole = h('fieldset.nasluch-etap' + (st?.lacznie == null ? '.wyciszony' : ''),
          h('legend', h('span', `${e + 1}. ${nazwa}`), h('b', { 'data-etap': e }, procent(st?.lacznie))));
        for (let k = 0; k < 3; k++) {
          const i = e * 3 + k, p = def.parametry[i];
          const liczba = h('input', { type: 'number', min: p.min, max: p.max, step: 1, value: wartosci[i], inputmode: 'numeric', 'aria-label': p.nazwa });
          const suwak = h('input', { type: 'range', min: p.min, max: p.max, step: 1, value: wartosci[i], 'aria-label': p.nazwa + ' (suwak)' });
          const ustaw = (v) => {
            v = Math.round(Number(v));
            if (!Number.isFinite(v)) return;
            if (p.kat) v = ((v - p.min) % (p.max - p.min + 1) + (p.max - p.min + 1)) % (p.max - p.min + 1) + p.min;
            v = Math.max(p.min, Math.min(p.max, v));
            wartosci[i] = v; liczba.value = v; suwak.value = v;
            zapamietaj(); strojenie();
          };
          liczba.addEventListener('change', () => ustaw(liczba.value));
          suwak.addEventListener('input', () => ustaw(suwak.value));
          pole.append(h('label.nasluch-param',
            h('span', p.nazwa, p.jednostka ? h('small.slaby', ` ${p.jednostka}`) : null, h('small.slaby', ` ${p.min}–${p.max}`)),
            h('div.nasluch-wiersz',
              h('button.przycisk.drugi.maly', { type: 'button', onclick: () => ustaw(wartosci[i] - 1) }, '−'),
              liczba,
              h('button.przycisk.drugi.maly', { type: 'button', onclick: () => ustaw(wartosci[i] + 1) }, '+')),
            suwak));
        }
        etapyEl.append(pole);
      });
    }

    function pokazWynik() {
      def.etapy.forEach((_, e) => {
        const st = wynik?.etapy?.[e];
        const b = etapyEl.querySelector(`[data-etap="${e}"]`);
        if (b) b.textContent = procent(st?.lacznie);
        b?.closest('fieldset')?.classList.toggle('wyciszony', st?.lacznie == null);
      });
      tekst.textContent = wynik?.tekst || '…';
      tekst.classList.toggle('czysty', !!wynik?.odkodowano);
      wyczysc(pozycja);
      const p = wynik?.wspolrzedne;
      if (p) {
        pozycja.append(h('div.komunikat.ok', `Nadawca namierzony: X ${p.x.toFixed(1)} · Y ${p.y.toFixed(1)} pc (dokładność ok. 1 pc).`),
          h('div.rzad', { style: 'margin-top:6px' },
            h('button.przycisk.maly', { type: 'button', onclick: () => ctx.otworzApp('mapa', { punkt: p }) }, 'Pokaż na mapie i skocz')));
      }
    }

    // Nasłuch pracuje tylko otwarty i widoczny: nie po zamknięciu, nie w ukrytym oknie ani w karcie w tle.
    const widoczny = () => zywy && naEkranie && !document.hidden && w.isConnected;

    // Strojenie: zapytanie po chwili bez zmian (suwak nie zasypuje serwera); starsze odpowiedzi są pomijane.
    // Niewidoczny Nasłuch nie pyta serwera: zaległe strojenie rusza po powrocie (stanWidoku).
    function strojenie() {
      clearTimeout(zegar); zegar = 0;
      doStrojenia = true;
      if (!widoczny()) return;
      zegar = setTimeout(async () => {
        zegar = 0;
        if (!widoczny()) return;
        doStrojenia = false;
        const moj = ++numer;
        try {
          const r = await api('nasluch_strojenie', { wartosci });
          if (moj !== numer || !zywy) return;
          wynik = r; wyczysc(komunikat); pokazWynik();
        } catch (e) { if (zywy) wyczysc(komunikat).append(h('div.komunikat.blad', e.message)); }
      }, 220);
    }

    // Wodospad widma: szum z cichą linią nadajnika pośrodku (jasność rośnie z jakością nośnej) i konstelacja
    // symboli po prawej (skupia się, gdy demodulacja trzyma). Rysowany ok. 20 razy na sekundę, ale przewija się
    // tak samo szybko jak przy 60: na klatkę przybywa tyle wierszy, ile wynika z czasu, a reszta obrazu tylko się przesuwa.
    const KLATKA_MS = 50, WIERSZ_MS = 1000 / 60;
    let obraz = null, ostatnio = 0;
    function rysujWidmo(teraz) {
      ramka = 0;
      if (!def || !widoczny()) return;
      ramka = requestAnimationFrame(rysujWidmo);
      if (teraz - ostatnio < KLATKA_MS - 4) return;           // 4 ms zapasu na nierówny rytm odświeżania
      const nowe = Math.max(1, Math.min(6, Math.round((teraz - ostatnio) / WIERSZ_MS)));
      ostatnio = teraz;
      const W = plotno.width, H = plotno.height, szer = W - H;
      const s1 = wynik?.etapy?.[0]?.lacznie ?? 0, s2 = wynik?.etapy?.[1]?.lacznie ?? 0, s4 = wynik?.jakosc ?? 0;
      obraz ||= g.createImageData(szer, H);
      const piks = obraz.data;
      piks.copyWithin(nowe * szer * 4, 0, (H - nowe) * szer * 4);
      for (let y = 0; y < nowe; y++) for (let x = 0; x < szer; x++) {
        const d = (x - szer / 2) / (4 + 40 * (1 - s1)), o = (y * szer + x) * 4;
        const v = Math.min(1, Math.random() * 0.55 + Math.random() * Math.random() * 0.3 + s1 * 0.9 * Math.exp(-d * d) * (0.7 + Math.random() * 0.3));
        piks[o] = 30 + 200 * v * v; piks[o + 1] = 60 + 170 * v; piks[o + 2] = 70 + 150 * v; piks[o + 3] = 255;
      }
      g.putImageData(obraz, 0, 0);
      g.fillStyle = '#05080a'; g.fillRect(szer, 0, H, H);
      g.strokeStyle = 'rgba(120,220,210,0.25)'; g.strokeRect(szer + 0.5, 0.5, H - 1, H - 1);
      const cx = szer + H / 2, cy = H / 2, rozrzut = 6 + 50 * (1 - s2);
      g.fillStyle = s4 > 0.999 ? '#6fe07a' : '#4de2c9';
      for (let n = 0; n < 90; n++) {
        const a = (Math.floor(Math.random() * 4) + 0.5) * Math.PI / 2;
        const r = 30 * Math.min(1, s2 * 3);
        g.fillRect(cx + Math.cos(a) * r + (Math.random() - 0.5) * rozrzut * 2, cy + Math.sin(a) * r + (Math.random() - 0.5) * rozrzut * 2, 2, 2);
      }
    }

    // Widać / nie widać: wstrzymuje pętlę i strojenie albo je wznawia.
    function stanWidoku() {
      if (!widoczny()) { cancelAnimationFrame(ramka); ramka = 0; clearTimeout(zegar); zegar = 0; return; }
      if (!def) return;
      if (!ramka) ramka = requestAnimationFrame(rysujWidmo);
      if (doStrojenia && !zegar) strojenie();
    }
    const obserwator = new IntersectionObserver((wpisy) => { naEkranie = wpisy[wpisy.length - 1].isIntersecting; stanWidoku(); });
    obserwator.observe(w.querySelector('.nasluch'));
    document.addEventListener('visibilitychange', stanWidoku);

    async function wczytajDziennik() {
      try {
        const d = await api('czujniki_odkrycia');
        if (!zywy) return;
        wyczysc(dziennik);
        if (!d.odczyty.length) dziennik.append(h('li.pusto', 'Brak odczytów. Czujniki notują, co zobaczyły po skoku poza znanym układem.'));
        for (const o of d.odczyty) dziennik.append(h('li', h('div', o.opis),
          h('div.slaby.maly-tekst', `${o.jednostka} · ${Number(o.x).toFixed(1)} · ${Number(o.y).toFixed(1)} · ${dataKrotka(utc(o.utc), { godz: true })}`)));
      } catch { /* bez dziennika */ }
    }

    function panelMg(d) {
      if (!d.mg) return;
      const login = h('input', { placeholder: 'login konta, np. ISB-2137' });
      const info = h('div');
      wyczysc(mg).append(h('details', { style: 'margin-top:14px' }, h('summary', 'Mistrz Gry'),
        h('p.slaby.maly-tekst', d.rozwiazanie ? `Właściwe ustawienia: ${d.rozwiazanie.join(' · ')}. Pozycja z odkodowania: ${d.wspolrzedne.x} · ${d.wspolrzedne.y}.` : 'Wrak Jedi jeszcze nie wylosowany (migracja 118).'),
        h('div.rzad', { style: 'flex-wrap:wrap' },
          h('button.przycisk.drugi.maly', { type: 'button', onclick: () => { if (d.rozwiazanie) { wartosci = [...d.rozwiazanie]; zapamietaj(); rysujEtapy(); strojenie(); } } }, 'Wstaw rozwiązanie'),
          login,
          h('button.przycisk.maly', { type: 'button', onclick: async () => {
            try { await api('nasluch_przyznaj', { login: login.value.trim() }); wyczysc(info).append(h('div.komunikat.ok', 'Kartridż przyznany. Gracz zainstaluje go z pulpitu.')); }
            catch (e) { wyczysc(info).append(h('div.komunikat.blad', e.message)); }
          } }, 'Przyznaj kartridż')),
        info,
        h('table.tabela', h('tr', h('th', 'Konto'), h('th', 'Instalacja'), h('th', 'Próby'), h('th', 'Odkodowano')),
          ...(d.moduly || []).map((m) => h('tr', h('td', m.konto_login), h('td', m.zainstalowano_utc ? dataKrotka(utc(m.zainstalowano_utc)) : '—'),
            h('td', String(m.proby)), h('td', m.odkodowano_utc ? dataKrotka(utc(m.odkodowano_utc), { godz: true }) : '—'))))));
    }

    api('nasluch_dostep').then((d) => {
      if (!zywy) return;
      if (!d.parametry) { wyczysc(komunikat).append(h('div.komunikat.blad', 'Tablet nie ma zainstalowanego kartridża nasłuchu.')); return; }
      def = d;
      const zapis = pamiec.czytaj('nasluch_wartosci', null);
      wartosci = Array.isArray(zapis) && zapis.length === d.parametry.length ? zapis.map(Number) : d.parametry.map((p) => Math.round((p.min + p.max) / 2));
      rysujEtapy();
      strojenie();
      panelMg(d);
      stanWidoku();
    }).catch((e) => zywy && wyczysc(komunikat).append(h('div.komunikat.blad', e.message)));
    wczytajDziennik();

    return () => {
      zywy = false; numer++;
      clearTimeout(zegar); cancelAnimationFrame(ramka); zegar = ramka = 0;
      obserwator.disconnect();
      document.removeEventListener('visibilitychange', stanWidoku);
      obraz = null;
    };
  },
};
