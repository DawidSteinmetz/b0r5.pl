'use strict';
// Ekrany wyprawy poza ekwipunkiem (panel.js), według schematów przyjętych przez autora (narzedzia/misje/ui/schematy): teren, holomapa, lornetka, lot,
// orbita z wyborem lądowiska, statek (kurier, warsztat, załoga, rozwój) i śmierć. Pokazują tylko to, co gra naprawdę liczy. Zmiany w sprzęcie robi SPRZET.
// Układ: css/misja.css. Na komputerze sekcje leżą w oknie 1440 × 683 (połowa schematu), na telefonie jedna pod drugą.
globalThis.EKRANY = (() => {
  const el = (id) => document.getElementById(id), M = () => MISJA.stan, RAD = Math.PI / 180, duza = (t) => t[0].toUpperCase() + t.slice(1), L = (v, n = 1) => v.toFixed(n).replace('.', ',');
  const st = { zakl: 'kurier', mowa: '', kr: new Set(), stol: 'bron', urz: 0, gn: 0, kam: -1, mat: 'skoraD', zbr: 0, slot: '', osoba: 0, wybor: false, um: 'bron_lekka', lista: 'um', zgon: 0 };
  const guzik = (a, dane, tresc, kl = 'guz', wyl = false, opis = '', styl = '') => `<button type="button" data-a="${a}" ${Object.entries(dane).map(([k, v]) => `data-${k}="${v}"`).join(' ')} class="${kl}" ${styl ? `style="${styl}"` : ''} ${opis ? `title="${opis}" aria-label="${opis}"` : ''} ${wyl ? 'disabled' : ''}>${tresc}</button>`;
  const dl = (l) => `<dl>${l.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`, pas = (ile, kl = '') => `<div class="miara ${kl}"><i style="width:${Math.max(0, Math.min(100, ile * 100))}%"></i></div>`;
  const kropki = (n, z = 5) => `<span class="kropki" aria-label="${n} z ${z}">${Array.from({ length: z }, (_, i) => `<b${i < n ? ' class="p"' : ''}></b>`).join('')}</span>`;
  const sek = (n, tresc, x, y, w, h) => `<section class="sek ${n}" style="--x:${x}px;--y:${y}px;--w:${w}px;--h:${h}px">${tresc}</section>`, ZAM = '<button type="button" class="zam" data-a="zamknij" aria-label="Zamknij">×</button>';
  const twarz = (nr, kl = '') => `<canvas class="twarz ${kl}" data-osoba="${nr}" width="300" height="300"></canvas>`;

  // ---------- Osoby: ja, inni gracze i kompani ----------
  function osoby() { const s = M(), p = s.postac; return [...(p && !s.koniec ? [{ id: p.id, imie: p.imie, karta: p.karta, wyglad: p.wyglad, ja: true }] : []), ...(s.inni || []), ...s.zaloga]; }
  // Dowództwo na wyprawie: kto rozdziela eskortę (mianowany dowódca albo kurier), przy kim idzie szturmowiec, a dowódcy i MG przyciski przydziału.
  function dowodztwo(z, szt) {
    const D = MISJA.dowodzenie(), przy = szt ? D.przydzial.get(z.id) ?? 0 : null, kogo = (id) => (id === D.ja ? 'tobą' : D.grajacy.find((o) => o.id === id)?.imie || 'nieobecnym');
    let h = `<p>Eskortę rozdziela ${D.dowodca ? (D.dowodca === D.ja ? '<b>ty</b> jako dowódca' : `dowódca <b>${D.kto}</b>`) : '<b>kurier</b>: po równo, najwyżej ' + ESKORTA.ILU + ' na osobę'}.</p>`;
    if (szt) {
      h += `<p>${przy ? `Idzie z ${kogo(przy)}.` : 'Pilnuje statku.'}</p>`;
      if (D.moge) { const ile = (id) => [...D.przydzial.values()].filter((v) => v === id).length;
        h += `<div class="dwa">${D.grajacy.map((o) => guzik('przydziel', { k: z.id, d: o.id }, o.ja ? 'Ze mną' : `Z: ${o.imie}`, `guz${przy === o.id ? ' zl' : ''}`, przy !== o.id && ile(o.id) >= ESKORTA.ILU)).join('')}${guzik('przydziel', { k: z.id, d: 0 }, 'Pilnuje statku', `guz${przy ? '' : ' zl'}`)}</div><p>Z jedną osobą idzie najwyżej ${ESKORTA.ILU} szturmowców.</p>`; }
      return h;
    }
    if (z.ja) { h = '<p>To ty.</p>' + h; if (D.dowodca === D.ja) h += guzik('mianuj', { id: 0 }, 'Oddaj dowodzenie kurierowi', 'guz'); else if (D.mg) h += guzik('mianuj', { id: D.ja }, 'Obejmij dowodzenie', 'guz'); return h; }
    if (z.kompan === false) { h = '<p>Ta osoba decyduje za siebie.</p>' + h; if (D.moge && D.dowodca !== z.id) h += guzik('mianuj', { id: z.id }, 'Mianuj dowódcą', 'guz'); else if (D.dowodca === z.id && D.mg) h += guzik('mianuj', { id: 0 }, 'Dowodzi kurier', 'guz'); return h; }
    return '<p>Pilnuje statku. Gdy zginiesz, może przejąć twoje miejsce.</p>' + h;
  }
  const imie = (z) => z.imie || z.karta.imie, wTerenie = (z) => (z.ja ? true : z.kompan === false ? MISJA.dowodzenie().grajacy.some((o) => o.id === z.id) : M().wyprawa && ESKORTA.szturmowiec(z) ? (MISJA.dowodzenie().przydzial.get(z.id) || 0) > 0 : ESKORTA.ludzie.some((q) => q.zrodlo === z));
  function zdrowie(z) { if (z.ja) { const p = M().postac; return [Math.max(0, MISJA.prog() - p.rany), MISJA.prog()]; } const q = ESKORTA.ludzie.find((w) => w.zrodlo === z), n = MISJA.osoby().naWyprawe(z.karta).progBazowy; return [q ? Math.max(0, n - q.rany) : n, n]; }
  const UMIE = ['bron_lekka', 'bron_ciezka', 'walka_wrecz', 'medycyna', 'mechanika', 'przetrwanie', 'skradanie', 'atletyka'];
  const ranga = (k, u) => Number(k.umiejetnosci?.[u]?.ranga || 0), umiejki = (k, n) => `<div class="umie">${UMIE.slice(0, n).map((u) => `<span>${MISJA.osoby().UMIEJ[u].nazwa}</span>${kropki(ranga(k, u))}`).join('')}</div>`;

  // ---------- Skupiska kryształów widoczne z orbity ----------
  // Z ziarna planety: miejsca, w których w promieniu 1200 m jest najwięcej złóż. Zawsze te same, więc po wylądowaniu naprawdę tam są.
  let skup = null;
  function skupiska() {
    if (skanStan().gotowy) return pelny.kr; if (skup?.s === S) return skup.l; const l = [], r = (n, i) => hash(SP + n, i, 3) / 4294967296;
    for (let i = 0; i < 400 && l.length < 46; i++) { const x = (r(770, i) - 0.5) * OBW_M, y = latNaY((r(771, i) - 0.5) * 2); if (wysokosc(x, y) < 1.5) continue; const z = MISJA.zlozaWokol(x, y, 1200); if (!z.length) continue; const c = {}; for (const q of z) c[q.kolor] = (c[q.kolor] || 0) + q.j * q.ile; const [kolor] = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; l.push({ x, y, kolor, ile: z.length, moc: z.reduce((s, q) => s + q.j * q.ile, 0) }); }
    const w = []; for (const q of l.sort((a, b) => b.moc - a.moc)) if (w.length < 6 && w.filter((z) => z.kolor === q.kolor).length < 3 && !w.some((z) => Math.hypot(zawinDx(z.x - q.x), z.y - q.y) < OBW_M / 14)) w.push(q); skup = { s: S, l: w }; return w;
  }
  const TEREN = { laka: 'łąka', las: 'las', bagno: 'bagno', snieg: 'śnieg', pustynia: 'pustynia', skaly: 'skały', plaza: 'plaża' };
  const teren = (x, y) => { const h = wysokosc(x, y); return h < 0 ? 'woda' : TEREN[biom(h, wilgotnosc(x, y), x, y)] || 'teren'; };
  const pora = (x) => { const f = fazaDnia(x); return f < 0.2 || f > 0.85 ? 'noc' : f < 0.3 ? 'świt' : f < 0.45 ? 'rano' : f < 0.58 ? 'południe' : f < 0.75 ? 'popołudnie' : 'zmierzch'; };
  const dal = (d) => (d < 1000 ? `${Math.round(d)} m` : d < 1e5 ? `${L(d / 1000)} km` : `${Math.round(d / 1000)} km`);

  // ---------- Orbita: sygnatury kryształów i stworzeń, pełny skan planety ----------
  // Pełny skan sprawdza do 170 miejsc na lądzie, po kawałku na klatkę. Wszystko wynika z ziarna, więc po wylądowaniu naprawdę tam jest.
  const pelny = { s: null, i: 0, n: 0, l: [], leci: false, gotowy: false, kr: [], zw: [] }, SKAN_PROB = 420, SKAN_MIEJSC = 170;
  const kluczSkanu = () => `b0r5-wyprawa-${M().wyprawa}-skan`;
  function skanStan() {                                    // skan tej planety; raz zrobiony pamięta przeglądarka
    if (pelny.s === S) return pelny; Object.assign(pelny, { s: S, i: 0, n: 0, l: [], leci: false, gotowy: false, kr: [], zw: [] });
    if (M().wyprawa) try { const z = JSON.parse(localStorage.getItem(kluczSkanu())); if (z?.kr && z.zw) Object.assign(pelny, { kr: z.kr, zw: z.zw, gotowy: true }); } catch { /* brak zapisu: skan trzeba powtórzyć */ } return pelny;
  }
  function rozrzuc(l, ile, odstep, dobre = () => true) { const w = []; for (const q of l) if (w.length < ile && dobre(q, w) && !w.some((z) => Math.hypot(zawinDx(z.x - q.x), z.y - q.y) < odstep)) w.push(q); return w; }
  function skanPelnyKrok() {
    const q = skanStan(); if (!q.leci) return; const t0 = performance.now(), r = (n, i) => hash(SP + n, i, 3) / 4294967296;
    while (performance.now() - t0 < 7 && q.i < SKAN_PROB && q.n < SKAN_MIEJSC) {
      const i = q.i++, x = (r(772, i) - 0.5) * OBW_M, y = latNaY((r(773, i) - 0.5) * 2.1); if (wysokosc(x, y) < 1.5) continue; q.n++;
      const z = MISJA.zlozaWokol(x, y, 1200), c = {}, st = STWORZENIA.daleko(x, y, 1500); for (const k of z) c[k.kolor] = (c[k.kolor] || 0) + k.j * k.ile;
      q.l.push({ x, y, kolor: Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0], ile: z.length, moc: z.reduce((s, k) => s + k.j * k.ile, 0), stad: st.length, sztuk: st.reduce((s, k) => s + k.ile, 0), drap: st.reduce((s, k) => s + (k.kl === 'drapieznik' ? k.ile : 0), 0) });
    }
    if (q.i < SKAN_PROB && q.n < SKAN_MIEJSC) return;
    q.kr = rozrzuc(q.l.filter((k) => k.ile).sort((a, b) => b.moc - a.moc), 10, OBW_M / 16, (k, w) => w.filter((z) => z.kolor === k.kolor).length < 4);
    q.zw = rozrzuc(q.l.filter((k) => k.sztuk).sort((a, b) => b.sztuk - a.sztuk), 8, OBW_M / 18); Object.assign(q, { leci: false, gotowy: true, l: [] }); if (orb.cel) orb.cel.nr = -1; orb.rys = 0;
    if (M().wyprawa) try { localStorage.setItem(kluczSkanu(), JSON.stringify({ kr: q.kr, zw: q.zw })); } catch { /* bez pamięci przeglądarki skan powtarza się po odświeżeniu */ } MISJA.dzwiek('skan'); odswiez();
  }
  const skanIle = () => (pelny.gotowy ? 1 : Math.max(pelny.i / SKAN_PROB, pelny.n / SKAN_MIEJSC));
  const sygnatury = () => [...skupiska().map((q) => ({ ...q, typ: 'k' })), ...(skanStan().gotowy ? pelny.zw.map((q) => ({ ...q, typ: 'z' })) : [])];
  const LAPA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 12c-3 0-6 3-6 6 0 2 1.500 3 3 3 1.200 0 2-.6 3-.6s1.800.6 3 .6c1.500 0 3-1 3-3 0-3-3-6-6-6zM5.500 8.500a2 2.600 0 1 0 .01 0zM9.500 4a2 2.700 0 1 0 .01 0zM14.500 4a2 2.700 0 1 0 .01 0zM18.500 8.500a2 2.600 0 1 0 .01 0z"/></svg>';
  function sygnatura(q, i, wyb) {
    const gdzieTo = M().orbita ? `${teren(q.x, q.y)}, ${pora(q.x)}` : `${dal(odl(q))} stąd`; if (q.typ === 'k') return guzik('skup', { i }, `<i class="pole">${PANEL.kropka({ kolor: q.kolor, j: 2 })}</i><span>${duza(WALKA.KOLORY[q.kolor].nazwa)}<small>${q.ile} złóż, ${gdzieTo}</small></span>`, `skup${wyb ? ' wyb' : ''}`);
    const g = STWORZENIA.gatunkiPlanety(), wiecej = q.drap * 2 > q.sztuk ? g.drapieznik : g.roslinozerca; return guzik('skup', { i }, `<i class="pole lapa${q.drap * 4 > q.sztuk ? ' zle' : ''}">${LAPA}</i><span>Stworzenia: ok. ${Math.round(q.sztuk / 10) * 10}<small>głównie ${wiecej.nazwa}, drapieżników ${q.drap}. ${duza(gdzieTo)}</small></span>`, `skup${wyb ? ' wyb' : ''}`);
  }
  // Wspólny wybór lądowiska: gracze proponują i popierają, sadza MG. Stan przychodzi z serwera co 5 s, dopóki statek krąży.
  const wsp = { prop: [], ekipa: [], dowodca: false, potrzeba: 1, termin: 0, leci: false, blad: '', odp: '' };
  async function wspolnie(akcja = 'wyprawa_orbita', dane = {}) {
    const s = M(); if (!s.wyprawa || wsp.leci) return; wsp.leci = true; wsp.termin = performance.now() + 5000;
    try {
      const d = await ZAPIS.pytaj(akcja, { id: s.wyprawa, ...dane }), t = JSON.stringify([d.propozycje, d.ekipa, d.dowodca, d.potrzeba]); if (!d.orbita) { MISJA.zejdz(d.lx, d.ly, d.przes); return; }
      if (t !== wsp.odp || wsp.blad) { Object.assign(wsp, { odp: t, prop: d.propozycje, ekipa: d.ekipa, dowodca: !!d.dowodca, potrzeba: d.potrzeba || 1, blad: '' }); orb.rys = 0; if (s.ekran === 'orbita') odswiez(); }
    } catch (e) { if (wsp.blad !== e.message) { wsp.blad = e.message; if (s.ekran === 'orbita') odswiez(); } } finally { wsp.leci = false; }
  }
  // Bez MG statek sadza dowódca (pierwszy gracz na pokładzie) albo każdy, gdy miejsce popiera co najmniej połowa załogi. Tak wyprawa nie utknie na orbicie.
  // Miejsce z poparciem połowy załogi: najbliższe zaznaczonemu (do 400 m, jak WYPRAWY_TO_SAMO w api/wyprawy.php), a bez zaznaczenia najpopularniejsze
  const zgoda = (c) => wsp.prop.find((q) => q.kto.length >= wsp.potrzeba && (!c || Math.hypot(q.x - c.x, q.y - c.y) < 400));
  const ladujeKto = () => `<p>Lądowanie zatwierdza kurier, dowódca${wsp.ekipa[0] ? ` (${wsp.ekipa[0]})` : ''} albo miejsce poparte przez ${wsp.potrzeba} z załogi.</p>`;
  const propozycje = () => `<h3>Propozycje załogi</h3><div class="przewija props">${wsp.prop.map((q, i) => `<div class="prop${q.moja ? ' moja' : ''}">${guzik('prop', { i }, `<b>${q.kto.length}</b><span>${duza(teren(q.x, q.y))}, ${pora(q.x)}<small>${q.kto.join(', ')}</small></span>`, 'skup')}${q.moja ? '<em>twoja</em>' : guzik('popieram', { i }, 'Popieram')}</div>`).join('') || `<p>${wsp.blad || 'Nikt jeszcze nic nie wskazał. Wybierz miejsce i zaproponuj je reszcie.'}</p>`}</div><p>Na pokładzie: ${wsp.ekipa.join(', ') || M().postac?.imie || ''}</p>`;

  // ---------- Statek ----------
  // Pasek u góry każdego ekranu: „← poziom wyżej”, nazwa i X (narzedzia/misje/PROJEKT.md 24). Na orbicie to tablet gracza połączony z komputerem statku.
  const NAZWY = { statek: 'Statek', kurier: 'Kurier', warsztat: 'Stół warsztatowy', zaloga: 'Załoga', rozwoj: 'Karta postaci', orbita: 'Skan planety', ekwipunek: 'Ekwipunek' };
  function wyzej() { const s = M(); if (s.orbita) return null; if (s.ekran === 'orbita') return 'kurier'; return s.ekran !== 'statek' && MISJA.przyPromie() ? 'statek' : null; }
  function droga(tytul) {
    const s = M(), w = wyzej(); if (s.orbita) return `<nav class="droga tablet">${PANEL.ik('tablet')}<h2>B0R5-HOLOLINK<small>połączono z komputerem statku kuriera</small></h2></nav>`;
    return `<nav class="droga">${w ? guzik('wstecz', {}, `← ${NAZWY[w]}`, 'guz', false, `Wróć: ${NAZWY[w]} (Esc)`) : ''}<h2>${tytul || (s.ekran === 'statek' ? 'Moduł statku kuriera' : NAZWY[s.ekran])}</h2></nav>${ZAM}`;
  }
  const nagl = () => droga();
  // Kolejność szafek: gracze według numeru postaci, potem kompani. Szafka n należy do n-tej osoby.
  function zalogaStatku() { const s = M(), p = s.postac, g = [...(p && !s.koniec ? [{ id: p.id, imie: p.imie, ja: true }] : []), ...(s.inni || [])].sort((a, b) => (a.id || 0) - (b.id || 0)); return [...g, ...s.zaloga].slice(0, 12); }
  const PYTANIA = [['Ile nam zostało?', () => { const s = M(); return `Racji ${s.jedzenie}, medpakietów w szafce ${s.medpakiety}. ${s.jedzenie < 3 ? 'Cienko. Bez kryształów będziemy jeść trawę.' : 'Na razie nikt nie głoduje.'}`; }],
    ['Gdzie szukać kryształów?', () => { const l = [...skupiska()].sort((a, b) => odl(a) - odl(b)), q = l[0]; return q ? `Najbliższe duże skupisko jest ${dal(odl(q))} stąd, ${kierunekSwiata(zawinDx(q.x - gracz.x), q.y - gracz.y)}. Głównie ${WALKA.KOLORY[q.kolor].nazwa}. Mogę tam podrzucić.` : 'Skaner milczy. Trzeba chodzić i patrzeć pod nogi.'; }],
    ['Co słychać?', () => MISJA.MARUDZI[Math.floor(Math.random() * MISJA.MARUDZI.length)]]];
  const odl = (q) => Math.hypot(zawinDx(q.x - gracz.x), q.y - gracz.y);
  const WIDOK = {
    statek() {                                             // moduł po lądowaniu: każdy obiekt otwiera swój ekran
      SZAFKI.porzadek(0); const s = M(), l = zalogaStatku(), sz = SZAFKI.lista(), tok = s.szafki.filter((q) => q.s).length, kr = s.schowek?.krysztaly?.length || 0;
      const ob = (a, dane, ikona, nazwa, opis, kl) => guzik(a, dane, `${PANEL.ik(ikona)}<b>${nazwa}</b><small>${opis}</small>`, `obiekt ${kl}`);
      return nagl() + sek('modul', `<div class="plan">${ob('ekran', { n: 'kurier' }, 'kurier', 'Kurier', 'rozmowa, racje za kryształy, lot', 'kokpit')}${ob('ekran', { n: 'warsztat' }, 'wydobywak', 'Stół warsztatowy', 'połóż broń albo zbroję', 'stol')}`
        + `${ob('ekran', { n: 'ekwipunek', o: 'ladowarka' }, 'magazynek', 'Ładowarka', `magazynków ${tok} z ${SPRZET.STOJAK}`, 'lad')}${ob('ekran', { n: 'ekwipunek', o: 'sejf' }, 'sejf', 'Sejf', kr ? `kryształów ${kr}` : 'pusty', 'sejf')}`
        + `<div class="szafki">${Array.from({ length: 12 }, (_, i) => { const q = sz[i], z = q.kto, moja = SZAFKI.wlasciciel(i + 1); return guzik('ekran', { n: 'ekwipunek', o: 'szafka', i: i + 1 }, `<b>${i + 1}</b><small>${z ? (moja ? 'twoja' : imie(z)) : 'wolna'}</small>${q.zamek !== 'otwarta' ? `<i class="klodka" title="${q.zamek === 'klucz' ? 'na klucz' : 'na szyfr'}">${q.zamek === 'klucz' ? 'klucz' : 'szyfr'}</i>` : ''}`, `drzwi${moja ? ' moja' : ''}`, false, `Szafka ${i + 1}`); }).join('')}</div>`
        + `${ob('ekran', { n: 'zaloga' }, 'ludzie', 'Załoga', `na pokładzie ${l.length}`, 'ludzie')}${ob('ekran', { n: 'rozwoj' }, 'glowa', 'Karta postaci', 'cechy, umiejętności, talenty', 'kp')}${ob('trap', {}, 'trap', 'Trap', 'wyjście na zewnątrz', 'trap')}</div>`, 10, 65, 1420, 608);
    },
    kurier() {
      const s = M(), p = s.postac, pelne = [...s.szafki, ...s.szafki.map((q) => q.mag).filter(Boolean)].filter(SPRZET.czyMag), gotowe = pelne.filter((q) => SPRZET.stopien(q) === 4).length, wart = [...st.kr].reduce((n, i) => n + (p.krysztaly[i]?.j || 0) * 2, 0), wolne = 12 - osoby().length;
      return nagl() + sek('rozmowa', `<div class="kadr"><img src="${PANEL.UI}../statek_kuriera.webp" alt="Statek kuriera"></div><p class="mowa"><b>Kurier</b> ${st.mowa || 'Słucham. Tylko krótko, silniki stygną.'}</p>${PYTANIA.map(([t], i) => guzik('pytanie', { i }, t)).join('')}`, 10, 65, 430, 608)
        + sek('zapasy', `<h3>Zapasy na statku</h3><div class="stany"><span>Racje</span>${pas(s.jedzenie / 12, 'zl')}<b>${s.jedzenie}</b><span>Medpakiety</span>${pas(s.medpakiety / 12)}<b>${s.medpakiety}</b><span>Pełne magazynki</span>${pas(pelne.length ? gotowe / pelne.length : 0)}<b>${gotowe}</b></div>${guzik('apteczka', {}, `Weź medpakiet (masz ${p.medpakiety} z 3)`, 'guz', !s.medpakiety || p.medpakiety >= 3)}<hr>
          <h3>Oddaj za racje</h3><div class="pola k5">${p.krysztaly.map((k, i) => guzik('zaznacz', { i }, PANEL.kropka(k), `pole${st.kr.has(i) ? ' wyb' : ''}`, false, duza(PANEL.opisKr(k)))).join('')}${'<i class="pole"></i>'.repeat(Math.max(0, 10 - p.krysztaly.length))}</div>${guzik('oddaj', {}, wart ? `Oddaj wybrane za ${wart} racji` : 'Wybierz kryształy', 'guz zl', !wart)}<div class="dwa">${guzik('opatrz', {}, s.jedzenie > 0 ? 'Opatrz rany' : 'Opatrz do połowy', 'guz', !p.rany && !p.krytyczne)}${guzik('zostaje', {}, 'Zostaję na dziko')}</div>`, 450, 65, 490, 608)
        + sek('lot', `<h3>Lot</h3>${s.orbita ? `${guzik('ekran', { n: 'orbita' }, 'Wybierz lądowisko', 'guz zl')}<p>Krążymy nad planetą. Zeskanujcie ją i wskażcie, gdzie siadać.</p>` : `${guzik('ekran', { n: 'orbita' }, 'W inne miejsce planety', 'guz zl')}${guzik('odlec', {}, 'Nisko nad terenem, ja prowadzę')}<p>Z orbity widać skupiska kryształów i stworzeń. Lecąc nisko, sam szukasz miejsca.</p>`}<hr><h3>Po sprzęt i ludzi</h3><p>Kurs na cywilizowaną planetę ustala prowadzący. Tam kurier uzupełnia załogę i zapasy.</p>${dl([['Na pokładzie', `${osoby().length} z 12`], ['Wolne miejsca', Math.max(0, wolne)], ['Polegli', s.zmarli.length]])}`, 950, 65, 480, 608);
    },
    warsztat() {
      const s = M(), p = s.postac, stoly = [['analiza', 'Analiza', 'skan'], ['bron', 'Broń', 'pistolet'], ['pancerz', 'Zbroja', 'napiersnik'], ['lab', 'Laboratorium', 'lecz']], urz = p.rzeczy.filter((q) => q.k?.length), [lewo, srodek, prawo] = STOL[st.stol](p, urz);
      const tok = s.szafki.filter((q) => q.s), wToku = tok.map((q) => { const o = SPRZET.opis(q), e = SPRZET.energia(q) / o.poj; return `<div class="tok">${PANEL.ik('magazynek')}<span>${o.nazwa}</span><em>${e >= 1 ? 'gotowy' : `${Math.ceil((1 - e) * o.h * 60)} min`}</em>${pas(e)}</div>`; }).join('') || '<p>Stojak jest pusty. Włóż magazynki, naładują się także wtedy, gdy cię nie ma.</p>';
      return nagl() + sek('stol', `<h3>Stół</h3><div class="pola k4 stoly">${stoly.map(([n, t, i]) => guzik('stol', { n }, `${PANEL.ik(i)}<span>${t}</span>`, `pole${st.stol === n ? ' wyb' : ''}`)).join('')}</div>${lewo.startsWith('<h3') ? '' : '<h3>Ładownia</h3>'}${lewo}`, 10, 65, 400, 608) + sek('rzecz', srodek, 420, 65, 600, 608) + sek('praca', `<h3>Praca</h3>${prawo}<hr><h3>Na stojaku <small>${tok.length} z ${SPRZET.STOJAK}</small></h3><div class="toki">${wToku}</div>${guzik('szafki', { z: 'stojak' }, 'Otwórz stojak')}`, 1030, 65, 400, 608);
    },
    zaloga() {
      const l = osoby(), z = l[st.osoba] || l[0]; if (!z) return nagl(); const [r, n] = zdrowie(z), o = MISJA.osoby().opisOsoby(z.karta), szt = !z.ja && ESKORTA.szturmowiec(z), idzie = wTerenie(z);
      return nagl() + sek('ludzie', Array.from({ length: 12 }, (_, i) => { const q = l[i]; if (!q) return '<i class="osoba pusta">wolne miejsce</i>'; const [a, b] = zdrowie(q); return guzik('osoba', { i }, `${twarz(i)}<i class="slup"><i style="height:${a / b * 100}%"></i></i><b>${q.ja ? 'Ty' : imie(q)}</b><small>${wTerenie(q) ? 'w terenie' : 'na statku'}</small>`, `osoba${q === z ? ' wyb' : ''}`); }).join(''), 10, 65, 890, 608)
        + sek('wybrany', `<div class="kto">${twarz(l.indexOf(z))}<div><h3>${imie(z)}</h3><p>${o.kim}</p>${pas(r / n, 'kz')}<p>Zdrowie ${r} / ${n}${z.ja && M().postac.krytyczne ? `, rany krytyczne: ${M().postac.krytyczne}` : ''}</p></div></div><hr>${umiejki(z.karta, 6)}<hr><h3>Co robi</h3>${M().wyprawa ? dowodztwo(z, szt) : z.ja ? '<p>To ty.</p>' : szt ? `<div class="dwa">${guzik('rola', { i: l.indexOf(z), r: 1 }, 'Idzie ze mną', `guz${idzie ? ' zl' : ''}`)}${guzik('rola', { i: l.indexOf(z), r: 0 }, 'Pilnuje statku', `guz${idzie ? '' : ' zl'}`)}</div><p>W teren idzie najwyżej ${ESKORTA.ILU} szturmowców.</p>` : z.kompan === false ? '<p>Ta osoba decyduje za siebie.</p>' : '<p>Pilnuje statku. Gdy zginiesz, może przejąć twoje miejsce.</p>'}${guzik(z.ja ? 'ekwipunek' : '', {}, z.ja ? 'Pokaż ekwipunek' : szt ? 'Ma karabin szturmowy' : 'Sprzęt weźmie z szafek', 'guz', !z.ja)}`, 910, 65, 520, 608);
    },
    rozwoj() {
      const p = M().postac, O = MISJA.osoby(), k = { ...O.nowaKarta('gracz'), ...p.karta }, po = O.pochodne(k), o = O.opisOsoby(p.karta), um = [...new Set([...UMIE, ...O.UMIEJETNOSCI.map(([n]) => n).filter((n) => ranga(k, n))])], kosci = (n) => { const q = O.pula(k, n); return `<span class="kosci" title="Kości biegłości: ${q.bieglosc}, zdolności: ${q.zdolnosc}">${'<b class="b"></b>'.repeat(q.bieglosc)}${'<b></b>'.repeat(q.zdolnosc)}</span>`; };
      const lista = st.lista === 'um' ? um.map((n) => guzik('um', { n }, `<span>${O.UMIEJ[n].nazwa}</span>${kropki(ranga(k, n))}${kosci(n)}`, `wiersz${st.um === n ? ' wyb' : ''}`)).join('') : (k.talenty || []).map((t) => `<div class="talent"><b>${t.nazwa}${t.ranga > 1 ? ` ${t.ranga}` : ''}</b><p>${O.TALENT[t.nazwa]?.opis || ''}</p></div>`).join('') || '<p>Nie masz jeszcze talentów.</p>';
      const c = O.UMIEJ[st.um], u = SPRZET.uchwyt(p), bronie = [u.reka, u.pas];
      return nagl() + sek('karta1', `<div class="kto">${twarz(0)}<div><h3>${p.imie}</h3><p>${o.kim}</p><p class="pd">PD: ${O.rachunekPD(k).zostalo}</p></div></div><h3>Cechy</h3><div class="cechy">${O.CECHY.map(([n, t]) => `<div><b>${k.cechy[n]}</b><span>${t}</span></div>`).join('')}</div>${dl([['Zdrowie', `${MISJA.prog() - p.rany} / ${MISJA.prog()}`], ['Wysiłek', po.wysilek], ['Pochłania obrażeń', MISJA.wyparowanie()]])}`, 10, 65, 350, 608)
        + sek('listy', `<div class="zakl dwa">${guzik('lista', { n: 'um' }, 'Umiejętności', `guz${st.lista === 'um' ? ' zl' : ''}`)}${guzik('lista', { n: 'tal' }, 'Talenty', `guz${st.lista === 'tal' ? ' zl' : ''}`)}</div><div class="przewija">${lista}</div>`, 370, 65, 580, 608)
        + sek('wybrane', `<h3>${c.nazwa}</h3><div class="kadr tekst"><p>${DZIALA[st.um] || 'Na razie przydaje się poza wyprawą.'}</p></div>${dl([['Ranga', `${ranga(k, st.um)} z 5`], ['Cecha', O.CECHY.find((q) => q[0] === c.cecha)[1]], ['Kości w rzucie', kosci(st.um)]])}<p class="legenda"><b class="b"></b> biegłość <b></b> zdolność</p><hr><h3>Pod klawiszami</h3><div class="pola k3 klawisze">${[0, 1].map((i) => { const q = bronie[i]; return `<div class="pole${q && i === 0 ? ' wyb' : ''}">${q ? PANEL.ik(PANEL.ikona(q)) : ''}<span>${i + 1}. ${['W ręku', 'Przy pasie'][i]}: ${q ? SPRZET.opis(q).nazwa : 'pusto'}</span></div>`; }).join('')}</div>${guzik('ekwipunek', {}, 'Pokaż ekwipunek')}`, 960, 65, 470, 608);
    },
    orbita() {
      const s = M(), na = s.orbita, w = na && s.wyprawa, l = sygnatury(), c = orb.cel, q = skanStan(), moge = !!c && c.ok && (na || MISJA.przyPromie()), kr = c ? Math.min(...MISJA.zlozaWokol(c.x, c.y, 1500).map((z) => Math.hypot(z.x - c.x, z.y - c.y)), Infinity) : 0, Y = na ? 65 : 10, H = 673 - Y, sam = !w || s.mg, lad = s.mg || wsp.dowodca || !!zgoda(c);
      const skan = q.gotowy ? `<p>Skan pełny: skupisk kryształów ${q.kr.length}, skupisk stworzeń ${q.zw.length}.</p>` : q.leci ? `<p>Skanuję całą planetę…</p>${pas(skanIle())}` : guzik('skanPlanety', {}, 'Pełny skan planety', c ? 'guz' : 'guz zl');
      const dol = w ? `${guzik('proponuj', {}, 'Proponuję to miejsce', lad ? 'guz' : 'guz zl', !moge)}${lad ? guzik('ladujTu', {}, zgoda(c) && !s.mg && !wsp.dowodca ? `Ląduj (${zgoda(c).kto.length} głosy)` : 'Ląduj tutaj', 'guz zl', !moge && !(na && zgoda(c))) : ladujeKto()}` : `${na ? '' : guzik('ostatnie', {}, 'Ostatnie miejsce', 'guz', !s.poprzednie)}${guzik('ladujTu', {}, moge || !c || !c.ok ? 'Ląduj tutaj' : 'Najpierw wróć na statek', 'guz zl', !moge)}`;
      return nagl() + sek('sygn', `<h3>Sygnatury</h3><div class="przewija skupy">${l.map((z, i) => sygnatura(z, i, c?.nr === i)).join('')}</div>${skan}`, 10, Y, 360, w ? H - 240 : H) + (w ? sek('propoz', propozycje(), 10, 443, 360, 230) : '')
        + sek('kula', `<canvas id="mKula" aria-label="Planeta. Przeciągnij, żeby obrócić, kliknij, żeby wybrać lądowisko."></canvas><p>Przeciągnij: obrót. Klik: lądowisko.</p><div class="zoomy">${guzik('orbBlizej', { r: 1.35 }, 'Przybliż')}${guzik('orbBlizej', { r: 0.74 }, 'Oddal')}</div>`, 380, Y, 680, H)
        + sek('ladow', `<h3>Lądowisko</h3><canvas id="mZdjecie" class="kadr" width="320" height="200"></canvas>${c ? `${dl([['Teren', c.teren], ['Pora dnia', pora(c.x)], ['Wysokość', `${Math.round(Math.max(0, c.h))} m`], ['Kryształy', Number.isFinite(kr) ? dal(kr) : 'brak w 1,5 km'], ['Stworzenia', c.sztuk ? `${c.sztuk} w promieniu 900 m` : 'nie widać'], ['Zagrożenie', kropki(c.groza)]])}<p class="uwaga">${wsp.blad && w ? wsp.blad : c.ok ? c.groza > 3 ? 'Kurier: „Dużo zębów na dole. Nie wysiadam.”' : 'Kurier: „Usiądę. Płacicie za lakier.”' : 'Kurier: „Tu nie usiądę. Woda albo za stromo.”'}</p>` : `<p class="uwaga">${na ? 'Jesteśmy na orbicie. Wybierz sygnaturę albo kliknij planetę, żeby obejrzeć miejsce z bliska.' : 'Wybierz sygnaturę albo kliknij planetę.'}</p>`}<div class="dol">${dol}</div>`, 1070, Y, 360, H);
    },
  };
  const DZIALA = { bron_lekka: 'Strzały z pistoletów. Każda ranga zamienia zwykłą kość na kość biegłości, więc częściej trafiasz i łatwiej o ranę krytyczną.', bron_ciezka: 'Strzały z karabinów. Ranga działa jak przy broni lekkiej.', walka_wrecz: 'Ciosy wibronożem.', bijatyka: 'Walka gołymi rękami.', medycyna: 'Medpakiet leczy o jedną ranę więcej za każdą rangę.', mechanika: 'Wydobycie kryształów narzędziem. Udany rzut zachowuje ich jakość.', przetrwanie: 'Zdejmowanie skór i płyt z upolowanych zwierząt.', skradanie: 'Zwierzęta widzą cię z mniejszej odległości, gdy się skradasz.', atletyka: 'Wydobycie kryształów gołymi rękami, gdy nie masz narzędzia.' };

  // ---------- Stoły warsztatu: [ładownia, rzecz na środku, praca] ----------
  const pola = (l, min = 15) => `<div class="pola k5 lad">${l.join('')}${'<i class="pole"></i>'.repeat(Math.max(0, min - l.length))}</div>`;
  const krysztaly = (p) => p.krysztaly.map((k, i) => guzik('kam', { i }, PANEL.kropka(k, i), `pole${st.kam === i ? ' wyb' : ''}`, false, duza(PANEL.opisKr(k))));
  const zmiana = (l) => `<h4>Przed → po</h4><dl class="zmiana">${l.map(([n, a, b]) => `<dt>${n}</dt><dd>${a} → <b class="${a === b ? '' : 'inne'}">${b}</b></dd>`).join('')}</dl>`;
  const gdzie = (k) => [['bron', 'Broń'], ['lornetka', 'Lornetka'], ['skaner', 'Skaner'], ['wydobywak', 'Wydobycie']].map(([g, n]) => [n, WALKA.dziala(k, g) || 'bez działania']);
  const STOL = {
    analiza(p) {
      const k = p.krysztaly[st.kam]; return [pola(krysztaly(p)), k ? `<h3 class="sr">${duza(PANEL.opisKr(k))}</h3><div class="kadr duzy"><span class="wielki">${PANEL.kropka(k)}</span></div><h4>Co zrobi w sprzęcie</h4>${dl(gdzie(k))}` : '<h3 class="sr">Analiza kryształów</h3><div class="kadr duzy"></div><p class="sr">Wybierz kryształ z ładowni, a zobaczysz, co zrobi w każdym urządzeniu.</p>',
        `${dl([['Kto', p.imie], ['Kryształów', p.krysztaly.length]])}${guzik('stol', { n: 'bron' }, 'Osadź go w sprzęcie', 'guz zl', !k)}`];
    },
    bron(p, urz) {
      const q = urz.find((w) => w.r === st.urz) || urz[0], k = p.krysztaly[st.kam]; if (!q) return [pola(krysztaly(p)), '<h3 class="sr">Nie masz sprzętu z gniazdami</h3><div class="kadr duzy"></div><p class="sr">Broń, lornetka, skaner i narzędzie leżą w szafkach.</p>', guzik('szafki', {}, 'Otwórz szafki', 'guz zl')];
      st.urz = q.r; st.gn = Math.min(st.gn, q.k.length - 1); const g = SPRZET.opis(q).rodzaj, stary = q.k[st.gn], po = { ...q, k: q.k.map((w, i) => (i === st.gn ? k || (st.kam === -2 ? 0 : w) : w)) }, dziala = k && WALKA.dziala(k, g), opis = (w) => (w.k.map((z) => z && WALKA.dziala(z, g)).filter(Boolean).join(', ') || 'nic');
      const cyfry = (w) => { const u = WALKA.uzbrojona(w); return [u.obr + (u.zKrzepy ? p.cechy.krzepa : 0), u.kryt, `${L(u.tempo)} s`, `${Math.round(u.zasieg)} m`]; }, a = g === 'bron' ? cyfry(q) : [], b = g === 'bron' ? cyfry(po) : [];
      const lista = [...(g === 'bron' ? ['Obrażenia', 'Rana krytyczna od', 'Strzał co', 'Zasięg'].map((n, i) => [n, a[i], b[i]]) : [['Daje', opis(q), opis(po)]]), ['Zużycie energii', `×${L(SPRZET.zuzycie(q))}`, `×${L(SPRZET.zuzycie(po))}`]];
      return [`<h3>Sprzęt z gniazdami</h3>${pola(urz.map((w) => guzik('urz', { r: w.r }, PANEL.ik(PANEL.ikona(w)), `pole${w === q ? ' wyb' : ''}`, false, SPRZET.opis(w).nazwa)), 5)}<h3>Kryształy</h3>${pola(krysztaly(p), 10)}`,
        `<h3 class="sr">${SPRZET.opis(q).nazwa}</h3><div class="stanowisko n${q.k.length}"><div class="kadr duzy">${PANEL.ik(PANEL.ikona(q))}</div>${q.k.map((w, i) => guzik('gniazdo', { i }, `${PANEL.kropka(i === st.gn && k ? k : w)}<small>Gniazdo ${i + 1}</small>`, `pole g${i}${i === st.gn ? ' wyb' : ''}`)).join('')}</div>${zmiana(lista)}`,
        `${dl([['Kto', p.imie], ['Gniazdo', st.gn + 1], ['Teraz w nim', stary ? PANEL.opisKr(stary) : 'puste'], ['Czas', 'od ręki']])}${k ? guzik('osadzTu', { i: st.kam }, dziala ? 'Osadź kryształ' : 'Ten kolor nic tu nie daje', 'guz zl', !dziala) : guzik('osadzTu', { i: -1 }, stary ? 'Wyjmij kryształ' : 'Wybierz kryształ', 'guz zl', !stary)}<p>Kryształ można wyjąć bez straty.</p>`];
    },
    pancerz(p) {                                           // zbroja: każde miejsce, którego część dotyka, parzyste osobno z lewej i z prawej; ekran postaci bez postaci
      const s = M(), W = MISJA.WZMOCNIENIA, IK = { skoraD: 'skora', skoraR: 'skora', plyty: 'plyta' }, NAZWY = { skoraD: 'Pochłania obrażeń', skoraR: 'Zdrowie', plyty: 'Utrudnia trafienie' };
      const na = [...new Set(Object.keys(UBIOR.MIEJSCA).map((m) => UBIOR.nosi(p, m)).filter((q) => q && UBIOR.zbroja(q)))], plecak = p.rzeczy.filter((q) => UBIOR.zbroja(q) && !UBIOR.naSobie(p, q));
      const szafa = [...new Map(s.szafki.filter((q) => UBIOR.zbroja(q) && SZAFKI.dostepna(q)).map((q) => [`${q.t}|${JSON.stringify(q.u || 0)}`, q])).values()], wszy = [...na, ...plecak, ...szafa];
      // Najpierw wybór: to, co na sobie, albo jeden zestaw; potem tylko jego części
      const zest = (w) => (na.includes(w) ? 'na' : UBIOR.ZESTAWY[w.t.split('_')[0]] ? w.t.split('_')[0] : 'inne'), wyb = wszy.find((w) => w.r === st.zbr), grp = [...new Set(wszy.map(zest))];
      if (wyb) st.zest = zest(wyb); if (!grp.includes(st.zest)) st.zest = grp[0]; const l = wszy.filter((w) => zest(w) === st.zest), q = l.find((w) => w.r === st.zbr) || l[0];
      const NZ = (g) => (g === 'na' ? 'Na tobie' : g === 'inne' ? 'Osobne' : UBIOR.ZESTAWY[g].nazwa), zestawy = grp.map((g) => guzik('zest', { z: g }, NZ(g), `guz${g === st.zest ? ' zl' : ''}`)).join('');
      const kafel = (w) => guzik('zbr', { r: w.r }, `${PANEL.obRz(w)}<small>${na.includes(w) ? 'na tobie' : plecak.includes(w) ? 'w plecaku' : 'w szafie'}</small>`, `pole${w === q ? ' wyb' : ''}${w.u ? ' ul' : ''}`, false, SPRZET.opis(w).nazwa);
      const lewo = pola(Object.keys(W).map((k) => guzik('mat', { k }, `${PANEL.ik(IK[k])}<em>${SPRZET.materialu(p, k)}</em>`, `pole${st.mat === k ? ' wyb' : ''}`, false, duza(W[k][0]))), 5) + `<h3>Zbroja</h3><div class="zestawy">${zestawy}</div>${pola(l.map(kafel), 5)}`;
      if (!q) return [lewo, '<h3 class="sr">Nie masz zbroi</h3><div class="kadr duzy"></div><p class="sr">Zbroje wiszą w szafie na statku. Weź część albo cały zestaw.</p>', guzik('szafki', { z: 'szafa' }, 'Otwórz szafę', 'guz zl')];
      st.zbr = q.r; const sl = UBIOR.sloty(q); if (!sl.includes(st.slot) || q.u?.[st.slot]) st.slot = sl.find((x) => !q.u?.[x]) || sl[0];
      const JEDNO = { barki: ['Bark lewy', 'Bark prawy'], ramiona: ['Ramię lewe', 'Ramię prawe'], przedramie: ['Przedramię lewe', 'Przedramię prawe'], uda: ['Udo lewe', 'Udo prawe'], kolana: ['Kolano lewe', 'Kolano prawe'], golenie: ['Goleń lewa', 'Goleń prawa'], buty: ['But lewy', 'But prawy'] };
      const nazwa = (x) => { const [m, b] = x.split(':'); return b ? JEDNO[m][b === 'l' ? 0 : 1] : PANEL.CIALO.find((c) => c[0] === m)[1]; };      // jedno miejsce: liczba pojedyncza
      // Bez postaci miejsca stoją w rzędach od głowy do stóp: lewe po lewej, prawe po prawej, środkowe pośrodku
      const RZ = ['glowa', 'barki', 'ramiona', 'gora', 'przedramie', 'pas', 'uda', 'spodnie', 'kolana', 'golenie', 'buty'], rz = [...new Set(sl.map((x) => x.split(':')[0]))].sort((a, b) => RZ.indexOf(a) - RZ.indexOf(b)), yR = (m) => (rz.length < 2 ? 50 : 14 + (72 * rz.indexOf(m)) / (rz.length - 1));
      const miejsce = (x) => { const [m, b] = x.split(':'), k = q.u?.[x], px = b ? (b === 'l' ? 24 : 76) : 50, py = yR(m), px2 = px, py2 = py;
        return guzik('slot', { s: x }, `${k ? PANEL.ik(IK[k]) : `<span class="cien">${PANEL.ik(m)}</span>`}<span>${k ? W[k][0].split(' ')[0] : nazwa(x)}</span>`, `cz${k ? ' ul' : ' bez'}${x === st.slot ? ' wyb' : ''}`, false, `${nazwa(x)}: ${k ? W[k][0] : 'wolne'}`, `--x:${px}%;--y:${py}%;--x2:${px2}%;--y2:${py2}%`); };
      const ile = (u) => { const w = { skoraD: 0, skoraR: 0, plyty: 0 }; for (const [x, k] of Object.entries(u || {})) w[k] += UBIOR.udzial(x) * UBIOR.SILA[k]; return w; }, po = { ...q.u, ...(q.u?.[st.slot] ? {} : { [st.slot]: st.mat }) }, a = ile(q.u), b = ile(po), f = (v) => `+${L(v)}`;
      const wolne = !q.u?.[st.slot], mam = SPRZET.materialu(p, st.mat), moge = wolne && mam >= 1;
      return [lewo,
        `<h3 class="sr">${SPRZET.opis(q).nazwa}</h3><div class="zbr">${sl.map(miejsce).join('')}</div>${zmiana(Object.keys(NAZWY).map((k) => [NAZWY[k], f(a[k]), f(b[k])]))}<p class="sr potrzeba">Działa, gdy część jest na tobie. Z całej zbroi liczą się pełne punkty.</p>`,
        `${dl([['Kto', p.imie], ['Miejsce', nazwa(st.slot)], ['Wzmocnienie', q.u?.[st.slot] ? W[q.u[st.slot]][0] : 'jeszcze żadne'], ['Materiał', `${W[st.mat][0]}, masz ${mam}`], ['Zużyje', '1 sztukę'], ['Czas', 'od ręki']])}${guzik('ulepsz', {}, !wolne ? 'To miejsce jest już wzmocnione' : moge ? 'Wzmocnij to miejsce' : 'Za mało materiału', 'guz zl', !moge)}<p>Wzmocnienia nie da się zdjąć. Zostaje na tej części, kto by jej nie nosił.</p>`];
    },
    lab(p) {
      const s = M(); return [pola([...(p.medpakiety ? [`<div class="pole wyb" title="Medpakiety przy sobie">${PANEL.ik('lecz')}<em>${p.medpakiety}</em></div>`] : [])]), `<h3 class="sr">Medpakiety</h3><div class="kadr duzy">${PANEL.ik('lecz')}</div>${dl([['W szafce', s.medpakiety], ['Przy sobie', `${p.medpakiety} z 3`], ['Leczy ran', 5 + (p.um.medycyna || 0)], ['Twoje rany', p.rany]])}`,
        `${dl([['Kto', p.imie], ['Umiejętność', `Medycyna ${p.um.medycyna || 0}`]])}${guzik('wezMed', {}, 'Weź medpakiet', 'guz zl', !s.medpakiety || p.medpakiety >= 3)}${guzik('opatrz', {}, 'Opatrz rany za rację', 'guz', !p.rany && !p.krytyczne)}`];
    },
  };

  // ---------- Orbita: kula z tekstury planety, obrót i wybór miejsca ----------
  const orb = { lon: 0, lat: 0.3, zoom: 1, cel: null, rys: 0, c: null, ile: 0 };
  const pokazNaKuli = (q) => { orb.lon = xNaLon(q.x); orb.lat = Math.max(-1.2, Math.min(1.2, yNaLat(q.y))); orb.rys = 0; };
  function wybierzMiejsce(x, y, nr = -1) {
    const h = wysokosc(x, y), m = h > 0 && LOT.miejsce(x, y), [mx, my] = m || [x, y], stada = STWORZENIA.daleko(mx, my, 900), groza = stada.filter((q) => q.kl === 'drapieznik').length; orb.cel = { sztuk: stada.reduce((n, q) => n + q.ile, 0), x: mx, y: my, h, ok: !!m, teren: teren(mx, my), groza: Math.min(5, groza), nr };
    if (nr >= 0) { orb.lon = xNaLon(x); orb.lat = Math.max(-1.2, Math.min(1.2, yNaLat(y))); } orb.rys = 0; odswiez();
  }
  function zdjecie() {                                     // 640 m terenu z góry
    const c = el('mZdjecie'), q = orb.cel; if (!c || !q || c.dataset.m === `${q.x},${q.y}`) return; c.dataset.m = `${q.x},${q.y}`; const g = c.getContext('2d'), w = 160, h = 100, im = g.createImageData(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = q.x + (i - w / 2) * 4, y = q.y + (j - h / 2) * 4, z = wysokosc(x, y, 4), k = satBarwa(x, y, z, 4), s = z > 0 ? Math.max(0.6, Math.min(1.35, 1 + (z - wysokosc(x - 4, y - 4, 4)) * 0.12)) : 1, n = (j * w + i) * 4; for (let a = 0; a < 3; a++) im.data[n + a] = k[a] * s; im.data[n + 3] = 255; }
    const t = document.createElement('canvas'); t.width = w; t.height = h; t.getContext('2d').putImageData(im, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(t, 0, 0, c.width, c.height); for (const z of MISJA.zlozaWokol(q.x, q.y, 340)) { g.fillStyle = MISJA.bar(WALKA.KOLORY[z.kolor].kol); g.beginPath(); g.arc(160 + (z.x - q.x) / 2, 100 + (z.y - q.y) / 2, 4, 0, 7); g.fill(); }
    for (const z of STWORZENIA.daleko(q.x, q.y, 380)) { g.fillStyle = z.kl === 'drapieznik' ? '#ff6a4a' : '#ffd9a0'; for (let i = 0; i < z.ile; i++) g.fillRect(160 + (z.x - q.x) / 2 + Math.cos(i * 2.4) * i * 1.3 - 1, 100 + (z.y - q.y) / 2 + Math.sin(i * 2.4) * i * 1.3 - 1, 2.5, 2.5); }
    g.strokeStyle = '#f7b733'; g.lineWidth = 2; g.beginPath(); g.arc(160, 100, 11, 0, 7); g.stroke();
  }
  const naKuli = (x, y, R, cx, cy) => { const la = yNaLat(y), dlg = xNaLon(x) - orb.lon, X = Math.cos(la) * Math.sin(dlg), Y = Math.sin(la), Zw = Math.cos(la) * Math.cos(dlg), c = Math.cos(orb.lat), s = Math.sin(orb.lat); return Zw * c + Y * s < 0 ? null : [cx + X * R, cy - (Y * c - Zw * s) * R]; };
  function kula() {
    const c = el('mKula'); if (!c) return; LOT.podklad();   // światło od prawdziwego słońca: linia dnia i nocy obraca się razem z globem i zgadza z porą dnia w opisie miejsca
    const t = performance.now(), sk = LOT.skan(); if (t < orb.rys || !sk) return;
    const w = Math.round(c.clientWidth), h = Math.round(c.clientHeight); if (!w) return; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = c.getContext('2d'), R = Math.min(w, h) * 0.46 * orb.zoom, cx = w / 2, cy = h / 2;
    if (!orb.im || orb.im.width !== w || orb.im.height !== h) orb.im = g.createImageData(w, h); orb.im.data.fill(0); kulaPiksele(orb.im.data, w, h, cx, cy, R, orb.lon, orb.lat, lonSlonca(), { d: sk.img.data, sw: sk.sw, szer: TEX_W, wys: TEX_H }); g.putImageData(orb.im, 0, 0);
    g.strokeStyle = 'rgba(111,230,244,.65)'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke(); g.font = '600 13px "Segoe UI", system-ui, sans-serif';
    sygnatury().forEach((q, i) => { const m = naKuli(q.x, q.y, R, cx, cy); if (!m) return; g.save(); g.translate(...m); if (q.typ === 'k') { g.fillStyle = MISJA.bar(WALKA.KOLORY[q.kolor].kol); g.rotate(0.785); g.shadowBlur = 12; g.shadowColor = g.fillStyle; g.fillRect(-5, -5, 10, 10); } else { g.fillStyle = q.drap * 4 > q.sztuk ? '#ff7a55' : '#ffd9a0'; g.shadowBlur = 5; g.shadowColor = '#000'; for (let k = 0; k < Math.min(14, 4 + q.sztuk / 20); k++) { g.beginPath(); g.arc(Math.cos(k * 2.4) * Math.sqrt(k) * 4, Math.sin(k * 2.4) * Math.sqrt(k) * 4, 1.9, 0, 7); g.fill(); } } g.restore(); if (orb.cel?.nr === i) { g.strokeStyle = '#f7b733'; g.lineWidth = 2; g.beginPath(); g.arc(...m, 15, 0, 7); g.stroke(); } });
    if (pelny.leci) { const v = skanIle() * 2 - 1, y = cy + v * R, rx = Math.sqrt(1 - v * v) * R; g.save(); g.strokeStyle = 'rgba(111,230,244,.9)'; g.shadowColor = '#6fe6f4'; g.shadowBlur = 16; g.lineWidth = 2.5; g.beginPath(); g.ellipse(cx, y, rx, rx * 0.12, 0, 0, Math.PI); g.stroke(); g.restore(); }
    for (const [q, n, k] of [...(M().orbita ? wsp.prop.map((z) => [z, z.kto.length > 1 ? `${z.kto[0]} i ${z.kto.length - 1}` : z.kto[0], '#8ff0a4']) : [[ladownik, 'statek', '#fff']]), ...(orb.cel ? [[orb.cel, 'lądowisko', '#f7b733']] : [])]) { const m = naKuli(q.x, q.y, R, cx, cy); if (!m) continue; g.strokeStyle = g.fillStyle = k; g.lineWidth = 2; g.beginPath(); g.arc(...m, 7, 0, 7); g.stroke(); g.lineWidth = 3; const tx = m[0] + 12, ty = m[1] + (n === 'statek' ? 16 : -8); g.strokeStyle = 'rgba(0,0,0,.8)'; g.strokeText(n, tx, ty); g.fillText(n, tx, ty); }
    orb.rys = pelny.leci ? t + 60 : LOT.postep() < 1 ? t + 350 : 1e12; const p = document.querySelector('.sygn .miara i'); if (p) p.style.width = `${skanIle() * 100}%`;
  }
  function kulaKlik(e, c) {
    const b = c.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * c.width, y = (e.clientY - b.top) / b.height * c.height, R = Math.min(c.width, c.height) * 0.46 * orb.zoom, cx = c.width / 2, cy = c.height / 2;
    const bl = sygnatury().findIndex((q) => { const m = naKuli(q.x, q.y, R, cx, cy); return m && Math.hypot(m[0] - x, m[1] - y) < 16; }); if (bl >= 0) { const q = sygnatury()[bl]; wybierzMiejsce(q.x, q.y, bl); return; }
    const X = (x - cx) / R, Y = -(y - cy) / R, rr = X * X + Y * Y; if (rr > 1) return; const Zc = Math.sqrt(1 - rr), co = Math.cos(orb.lat), s = Math.sin(orb.lat), Y1 = Y * co + Zc * s, Z1 = Zc * co - Y * s; wybierzMiejsce(lonNaX(orb.lon + Math.atan2(X, Z1)), latNaY(Math.max(-1.15, Math.min(1.15, Math.asin(Math.max(-1, Math.min(1, Y1)))))));
  }
  addEventListener('pointerdown', (e) => { if (e.target.id === 'mKula') { orb.c = { x: e.clientX, y: e.clientY, d: 0 }; e.target.setPointerCapture?.(e.pointerId); } });
  addEventListener('pointermove', (e) => { const c = el('mKula'); if (!orb.c || !c) return; const dx = e.clientX - orb.c.x, dy = e.clientY - orb.c.y, R = c.getBoundingClientRect().height * 0.46 * orb.zoom; orb.c.d += Math.hypot(dx, dy); orb.c.x = e.clientX; orb.c.y = e.clientY; if (orb.c.d < 5) return; orb.lon -= dx / R; orb.lat = Math.max(-1.3, Math.min(1.3, orb.lat + dy / R)); orb.rys = 0; });
  addEventListener('pointerup', (e) => { const c = orb.c; orb.c = null; if (c && c.d < 5 && e.target.id === 'mKula') kulaKlik(e, e.target); });
  addEventListener('wheel', (e) => { if (e.target.id === 'mKula') { e.preventDefault(); orb.zoom = Math.max(0.8, Math.min(6, orb.zoom * (e.deltaY < 0 ? 1.15 : 0.87))); orb.rys = 0; } }, { passive: false });

  // ---------- Śmierć i przejęcie kompana ----------
  function smierc(dane, wybor = st.wybor) {                // dane: { p: poległa postać, przyczyna } albo null po wczytaniu. wybor: MG bez postaci wybiera, kim leci
    const s = M(), z = s.zaloga[st.zgon] || s.zaloga[0], k = el('mKoniec'); st.smierc = dane; st.wybor = wybor && !dane; if (!z) return false; const i = s.zaloga.indexOf(z), o = MISJA.osoby().opisOsoby(z.karta), n = MISJA.osoby().naWyprawe(z.karta), p = dane?.p, li = p?.licz || {}, szt = ESKORTA.szturmowiec(z);
    const d = new Date(), dz = (v) => String(v).padStart(2, '0'), data = `${dz(d.getDate())}|${dz(d.getMonth() + 1)}|${dz((d.getFullYear() - 2010) % 100)} ${dz(d.getHours())}:${dz(d.getMinutes())}`, c = s.zmarli.find((q) => q.postac === p || q.id === p?.id);
    k.className = 'smierc'; k.innerHTML = `<div class="okno"><header><h2>${p ? `${p.imie} ginie` : st.wybor ? 'Kim lecisz?' : 'Twoja postać nie żyje'}</h2><p>${p ? `${dane.przyczyna}, ${data}` : st.wybor ? 'Prowadzisz wyprawę bez własnej postaci. Wybierz kogoś z załogi.' : 'Dalej prowadzisz jednego z kompanów.'}</p></header>`
      + sek('polegly', st.wybor ? `<div class="kadr duza"><img src="${PANEL.UI}../statek_kuriera.webp" alt="Statek kuriera"></div>${dl([['Planeta', P.nazwa], ['Racje', s.jedzenie], ['Medpakiety', s.medpakiety], ['Osoby na pokładzie', s.inni.length], ['Wolni kompani', s.zaloga.length]])}<div class="kadr tekst"><p>${s.inni.length ? `Na pokładzie: ${s.inni.map(imie).join(', ')}.` : 'Planeta jest wybrana. Pozostali mogą już wejść na pokład: aplikacja „Wyprawa”, „Dołącz do wyprawy”.'}</p></div>` : `${p ? twarz('zmarly', 'duza') : '<div class="kadr"></div>'}${dl([['Przeżyte dni', li.od ? Math.floor((Date.now() - li.od) / 864e5) + 1 : '–'], ['Zabite stworzenia', li.zabite ?? '–'], ['Wydobyte kryształy', li.krysztaly ?? '–'], ['Przebyta droga', li.m === undefined ? '–' : `${L(li.m / 1000)} km`]])}<div class="kadr tekst"><p>${c ? `Ciało leży ${dal(Math.hypot(zawinDx(c.x - ladownik.x), c.y - ladownik.y))} od statku, ${kierunekSwiata(c.x - ladownik.x, c.y - ladownik.y)}. Zostało przy nim: ${c.postac.rzeczy.map((r) => SPRZET.opis(r).nazwa.toLowerCase()).slice(0, 5).join(', ') || 'nic'}.` : 'Ciało jest zaznaczone na holomapie razem ze sprzętem.'}</p></div>`, 10, 102, 350, 711)
      + sek('kim', `<h3>${st.wybor ? 'Załoga' : 'Kim grasz dalej?'}</h3><div class="ludzie">${s.zaloga.map((q, j) => guzik('zgon', { i: j }, `${twarz(`k${j}`)}<b>${imie(q)}</b><small>${MISJA.osoby().opisOsoby(q.karta).kim}</small>`, `osoba${j === i ? ' wyb' : ''}`)).join('')}</div>`, 370, 102, 590, 711)
      + sek('nowy', `<div class="kto">${twarz(`k${i}`)}<div><h3>${imie(z)}</h3><p>${o.kim}</p><p>Zdrowie ${n.progBazowy}</p></div></div>${umiejki(z.karta, 7)}<div class="kadr tekst"><p>${szt ? 'Pancerz szturmowca. ' : ''}Na początek dostanie z szafek pistolet, wibronóż i medpakiet, jeśli jeszcze są.</p></div>${guzik('kompan', { i }, 'Graj tą postacią', 'guz zl')}`, 970, 102, 460, 711) + '</div>'; k.hidden = false; return true;
  }

  // ---------- Pokaz i pętla: twarze, kula, zdjęcie ----------
  const ostre = new Map();                                 // osoba → gotowe popiersie, żeby nie rysować modelu po każdym odświeżeniu
  function twarze() {
    const l = osoby(), w = document.querySelectorAll('canvas.twarz:not([data-ok])'); if (!w.length) return; let raz = 0;
    for (const c of w) { const n = c.dataset.osoba, z = n === 'zmarly' ? st.smierc?.p : n[0] === 'k' ? M().zaloga[Number(n.slice(1))] : l[Number(n)]; if (!z) continue; const k = JSON.stringify(z.wyglad); let o = ostre.get(k); if (!o) { if (raz++ > 1) return; o = document.createElement('canvas'); o.width = o.height = 300; if (!MISJA.popiersie(o, z.wyglad)) continue; ostre.set(k, o); } c.getContext('2d').drawImage(o, 0, 0); c.dataset.ok = 1; }
  }
  let chodzi = false, ostT = 0;
  function petla(t) { const s = M(); if (!(s.panel && s.ekran !== 'ekwipunek') && el('mKoniec').hidden) { chodzi = false; return; } requestAnimationFrame(petla); if (t - ostT > 120) { ostT = t; twarze(); } if (s.ekran === 'orbita' && s.panel) { skanPelnyKrok(); kula(); zdjecie(); } }
  const rusz = () => { if (!chodzi) { chodzi = true; orb.rys = 0; requestAnimationFrame(petla); } };
  function pokaz(e) {                                      // e: #mPlecak
    const s = M(), byl = e.dataset.ekran === s.ekran, y = e.scrollTop, gdziePrz = [...e.querySelectorAll('.przewija')].map((q) => q.scrollTop); if (s.ekran !== 'orbita' && !MISJA.przyPromie()) { s.ekran = 'ekwipunek'; return false; }
    const kl = el('mKula'), zd = el('mZdjecie'); e.innerHTML = WIDOK[s.ekran](); e.dataset.ekran = s.ekran; e.classList.toggle('tablet', !!s.orbita); if (kl && el('mKula')) el('mKula').replaceWith(kl); if (zd && el('mZdjecie') && orb.cel) el('mZdjecie').replaceWith(zd); if (byl) { e.scrollTop = y; e.querySelectorAll('.przewija').forEach((q, i) => (q.scrollTop = gdziePrz[i] || 0)); } else e.scrollTop = 0; rusz(); return true;
  }
  const odswiez = () => MISJA.odswiez();
  const AKCJE = {
    ekran(d) { const s = M(); s.ekran = d.n; s.wybrany = null; if (d.n === 'ekwipunek') PANEL.obiekt(d.o ? { t: d.o, i: Number(d.i) || 0 } : null); st.kr.clear(); st.kam = -1; if (d.s) st.stol = d.s; if (d.r) st.zbr = Number(d.r); if (d.n === 'orbita') { orb.lon = xNaLon(gracz.x); orb.lat = Math.max(-1.2, Math.min(1.2, yNaLat(gracz.y))); } odswiez(); },
    ekwipunek() { M().ekran = 'ekwipunek'; odswiez(); }, szafki(d) { M().ekran = 'ekwipunek'; PANEL.obiekt(d.z === 'stojak' ? { t: 'ladowarka' } : null); odswiez(); },
    wstecz() { if (M().ekran === 'ekwipunek' && PANEL.zamknijKarte()) return; const w = wyzej(); if (w) AKCJE.ekran({ n: w }); else MISJA.AKCJE.zamknij(); },
    trap() { MISJA.AKCJE.zamknij(); POKLAD.zejdz(); },
    pytanie(d) { st.mowa = PYTANIA[Number(d.i)][1](); odswiez(); }, zaznacz(d) { const i = Number(d.i); if (!st.kr.delete(i)) st.kr.add(i); odswiez(); },
    oddaj() { const s = M(), p = s.postac; if (!MISJA.przyPromie()) return; let n = 0; for (const i of [...st.kr].sort((a, b) => b - a)) { const [k] = p.krysztaly.splice(i, 1); if (!k) continue; n += k.j * 2; ZAPIS.zdarzenie('racje', { kr: { kolor: k.kolor, j: k.j }, x: gracz.x, y: gracz.y }); } s.jedzenie += n; st.kr.clear(); st.mowa = `No, wreszcie. Racji jest teraz ${s.jedzenie}.`; odswiez(); },
    stol(d) { st.stol = d.n; odswiez(); }, urz(d) { st.urz = Number(d.r); st.gn = 0; odswiez(); }, gniazdo(d) { st.gn = Number(d.i); odswiez(); }, kam(d) { const i = Number(d.i); st.kam = st.kam === i ? -1 : i; odswiez(); }, mat(d) { st.mat = d.k; odswiez(); },
    osadzTu(d) { const p = M().postac, q = p.rzeczy.find((w) => w.r === st.urz), i = Number(d.i); if (!q || (i >= 0 && !p.krysztaly[i])) return; SPRZET.osadz(p, q, st.gn, i); MISJA.dzwiek(i >= 0 ? 'krysztal' : 'tep'); st.kam = -1; odswiez(); },
    zbr(d) { st.zbr = Number(d.r); st.slot = ''; odswiez(); }, zest(d) { st.zest = d.z; st.zbr = 0; st.slot = ''; odswiez(); }, slot(d) { st.slot = d.s; odswiez(); },
    ulepsz() {
      const p = M().postac, q = [...p.rzeczy, ...M().szafki].find((w) => w.r === st.zbr), k = st.mat; if (!q || !UBIOR.zbroja(q) || !UBIOR.sloty(q).includes(st.slot) || q.u?.[st.slot] || !MISJA.przyPromie() || SPRZET.materialu(p, k) < 1) return;
      SPRZET.zuzyjMaterial(p, k, 1); (q.u ||= {})[st.slot] = k; ZAPIS.zdarzenie('ulepsz', { r: q.r, m: st.slot, k, x: gracz.x, y: gracz.y }); MISJA.dzwiek('tep'); MISJA.zapis(`${SPRZET.opis(q).nazwa}: wzmocnione.`, 'dobre'); odswiez();
    },
    wzmocnij() { const s = M(); s.wybrany = { typ: 'wz', k: st.mat }; PANEL.AKCJE.pa({ i: s.postac.pancerz.findIndex((q) => !q) }); }, wezMed() { PANEL.AKCJE.apteczka(); },
    osoba(d) { st.osoba = Number(d.i); odswiez(); }, przydziel(d) { if (!MISJA.dowodzenie().moge) return; MISJA.przydziel(Number(d.k), Number(d.d)); odswiez(); }, mianuj(d) { const D = MISJA.dowodzenie(); if (!D.mg && D.dowodca !== D.ja) return; MISJA.mianuj(Number(d.id)); odswiez(); }, rola(d) { const z = osoby()[Number(d.i)]; if (z) ESKORTA.rola(z, d.r === '1'); setTimeout(odswiez, 60); odswiez(); }, um(d) { st.um = d.n; odswiez(); }, lista(d) { st.lista = d.n; odswiez(); },
    skanPlanety() { const q = skanStan(); if (q.gotowy || q.leci) return; q.leci = true; orb.rys = 0; MISJA.dzwiek('skan'); odswiez(); },
    proponuj() { const c = orb.cel; if (c?.ok) wspolnie('wyprawa_orbita', { x: c.x, y: c.y }); }, popieram(d) { const q = wsp.prop[Number(d.i)]; if (q) wspolnie('wyprawa_orbita', { x: q.x, y: q.y }); }, prop(d) { const q = wsp.prop[Number(d.i)]; if (q) { wybierzMiejsce(q.x, q.y); pokazNaKuli(q); } },
    skup(d) { const q = sygnatury()[Number(d.i)]; if (q) wybierzMiejsce(q.x, q.y, Number(d.i)); }, orbBlizej(d) { orb.zoom = Math.max(0.8, Math.min(6, orb.zoom * Number(d.r))); orb.rys = 0; },
    ostatnie() { const q = M().poprzednie; if (q) { wybierzMiejsce(q[0], q[1]); orb.lon = xNaLon(q[0]); orb.lat = yNaLat(q[1]); orb.rys = 0; } },
    ladujTu() {
      const c = orb.cel, s = M(); if (s.orbita) { const z = zgoda(c); if (s.wyprawa && !s.mg && !wsp.dowodca) { if (z) wspolnie('wyprawa_laduj', { x: z.x, y: z.y }); return; } if (!c?.ok) return; if (s.wyprawa) wspolnie('wyprawa_laduj', { x: c.x, y: c.y }); else MISJA.zejdz(c.x, c.y); return; } if (!c?.ok || !MISJA.przyPromie() || !MISJA.zywy()) return; orb.cel = null; MISJA.lecDo(c.x, c.y);
    },
    zgon(d) { st.zgon = Number(d.i); smierc(st.smierc); rusz(); },
  };

  // ---------- Teren, holomapa, lornetka i lot: stałe elementy wokół sceny ----------
  const WARSTWY = [['kr', 'Kryształy', '#6fe6f4'], ['statek', 'Statek', '#ffd278'], ['ciala', 'Ciała poległych', '#ff8a70'], ['kompani', 'Kompani', '#b6efb4'], ['groza', 'Niebezpiecznie', '#e2473a'], ['cel', 'Cel marszu', '#ffffff']], warstwy = Object.fromEntries(WARSTWY.map(([k]) => [k, true]));
  const HTML = `<div id="mEskorta"></div><div id="mSkutkiP"></div><div id="mPraca" hidden><span></span><div class="miara zl"><i></i></div></div>
    <aside id="mMapa" hidden><header><h3>Holomapa</h3>${guzik('mapa', {}, '×', 'zam', false, 'Zamknij holomapę')}</header><div class="warstwy">${WARSTWY.map(([k, n, kol]) => `<button type="button" data-a="warstwa" data-k="${k}" aria-pressed="true" style="--k:${kol}"><i></i>${n}</button>`).join('')}</div><hr><div id="mMapaDane"></div><div id="mMapaPrzesyl"></div><div class="dol">${guzik('zOrbity', {}, 'Zobacz z orbity')}${guzik('skanMapy', {}, 'Skanuj')}${guzik('idzDoCelu', {}, 'Idź do celu', 'guz zl')}</div></aside>
    <div id="mMapaZoom" hidden>${guzik('mapaZoom', { r: 1.3 }, 'Przybliż')}${guzik('mapaZoom', { r: 0.77 }, 'Oddal')}${guzik('mapaJa', {}, 'Do mnie')}</div>
    <div id="mLorn" hidden><dl><dt>Powiększenie</dt><dd id="mLornX"></dd><dt>Kierunek</dt><dd id="mLornK"></dd></dl><div id="mLornG"></div><b id="mLornC"></b>${guzik('oznacz', {}, 'Oznacz na mapie', 'guz zl')}${guzik('idzTam', {}, 'Idź tam')}${guzik('lornetka', {}, 'Opuść lornetkę')}</div>
    <div id="mLotW" class="wskaznik" hidden><b></b><i><i></i></i><span>Wysokość</span></div><div id="mLotV" class="wskaznik" hidden><b></b><i><i></i></i><span>Prędkość</span></div><canvas id="mLotM" width="240" height="240" hidden></canvas><div id="mLotO" hidden></div>`;
  const ust = (id, t) => { const e = el(id); if (e.ust !== t) { e.ust = t; e.innerHTML = t; } };
  function krok() {                                        // co 0,1 s z misja.js
    const s = M(), p = s.postac; if (s.orbita && s.wyprawa && p && !document.hidden && performance.now() > wsp.termin) wspolnie();
    const m = mapa.otwarta, lor = HORYZONT.lor.wl, lot = LOT.l.wl, pole = !m && !lor && !lot && !s.panel;
    const l = ESKORTA.ludzie; ust('mEskorta', pole || lot ? l.map((q) => `<div class="${q.pada > 0 ? 'lezy' : ''}" title="${q.imie}">${twarz(osoby().indexOf(q.zrodlo))}<span>${q.imie}</span>${pas(Math.round((1 - q.rany / q.prog) * 20) / 20, 'kz')}</div>`).join('') : ''); if (pole && l.length) twarze();
    const sk = { krwawi: 'Krwawi', ogluszony: 'Ogłuszenie', okulawiony: 'Kuleje' }; ust('mSkutkiP', pole ? [...Object.keys(p.skutki).map((k) => sk[k]), ...(p.krytyczne ? [`Rany krytyczne: ${p.krytyczne}`] : []), ...(SPRZET.waga(p) > SPRZET.LEKKO ? ['Ciężki plecak'] : []), ...(s.cicho ? ['Skradasz się'] : [])].map((t) => `<b>${t}</b>`).join('') : '');
    const a = pole && s.akcja; el('mPraca').hidden = !a; if (a) { ust2(el('mPraca').children[0], a.n); el('mPraca').querySelector('i').style.width = `${Math.min(100, a.t / a.czas * 100)}%`; }
    el('mMapa').hidden = el('mMapaZoom').hidden = !m; if (m) { const km2 = mapa.odkryte * MK * MK / 1e6, c = s.punkt; ust('mMapaDane', dl([['Odkryto', `${L(km2, 2)} km²`], ['Do statku', dal(Math.hypot(ladownik.x - gracz.x, ladownik.y - gracz.y))], ['Do celu', c ? dal(Math.hypot(c.x - gracz.x, c.y - gracz.y)) : 'kliknij mapę'], ['Pora dnia', pora(gracz.x)]])); el('mMapa').querySelector('[data-a=idzDoCelu]').disabled = !c;
      ust('mMapaPrzesyl', !s.wyprawa ? '' : !MISJA.maModul() ? '<p class="cicho">Moduł przesyłu danych z szafki pozwala wymieniać mapy z resztą wyprawy.</p>' : (s.inni || []).length ? `<div class="przesyl"><span>Prześlij mapę:</span>${s.inni.map((o) => guzik('przeslijMape', { id: o.id }, o.imie, 'guz maly')).join('')}</div>` : '<p class="cicho">Nie ma teraz komu przesłać mapy.</p>'); }
    el('mLorn').hidden = !lor; if (lor) { const c = HORYZONT.cel(), q = SPRZET.rodzaj(p, 'lornetka'); ust('mLornX', `×${String(Math.round(HORYZONT.lor.celR * 10) / 10).replace('.', ',')}`); ust('mLornK', c ? kierunekSwiata(c.x - gracz.x, c.y - gracz.y) : 'niebo'); ust('mLornC', MISJA.opisCelu()); ust('mLornG', q ? `<i class="pole">${PANEL.kropka(q.k[0])}</i><i class="pole">${PANEL.pasek(q.mag)}</i>` : ''); for (const n of ['oznacz', 'idzTam']) el('mLorn').querySelector(`[data-a=${n}]`).disabled = !c; }
    for (const n of ['mLotW', 'mLotV', 'mLotM', 'mLotO']) el(n).hidden = !lot; if (lot) lotKrok();
  }
  const ust2 = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  function lotKrok() {
    const q = widok.q, u = Math.log(4 / Math.max(0.02, q)) / Math.log(200), v = Math.hypot(LOT.l.vx, LOT.l.vy) * 3.6, w = el('mLotW'), p = el('mLotV'), ok = LOT.l.faza === 'lot' && LOT.rowno(gracz.x, gracz.y), h = wysokosc(gracz.x, gracz.y), wys = Math.round(900 / q / 10) * 10;
    ust2(w.children[0], wys < 1000 ? `${wys} m` : `${L(wys / 1000)} km`); w.querySelector('i i').style.height = `${Math.max(3, u * 100)}%`; ust2(p.children[0], `${Math.round(v / 10) * 10} km/h`); p.querySelector('i i').style.height = `${Math.min(100, Math.log1p(v / 100) / Math.log1p(700) * 100)}%`;
    ust2(el('mLotO'), LOT.l.faza === 'start' ? 'Startujemy…' : LOT.l.faza === 'siada' ? 'Podchodzimy do lądowania…' : `Lądowisko: ${ok ? 'równe' : h < 0.8 ? 'woda' : 'za stromo'}. Pod nami ${teren(gracz.x, gracz.y)}.`); el('mLotO').className = ok ? 'ok' : '';
    const c = el('mLotM'), g = c.getContext('2d'); if (orbita.tex) { const ile = TEX_W / 5, x = (gracz.x / OBW_M + 0.5) * TEX_W - ile / 2, y = Math.max(0, Math.min(TEX_H - ile, (gracz.y / (OBW_M / 2) + 0.5) * TEX_H - ile / 2)), k = 240 / ile, pkt = (z) => [(((z.x / OBW_M + 0.5) * TEX_W - x + TEX_W * 1.5) % TEX_W - TEX_W / 2) * k, ((z.y / (OBW_M / 2) + 0.5) * TEX_H - y) * k]; g.fillStyle = '#04161d'; g.fillRect(0, 0, 240, 240); for (const d of [-TEX_W, 0, TEX_W]) g.drawImage(orbita.tex, (d - x) * k, -y * k, TEX_W * k, TEX_H * k); for (const z of skupiska()) { const [a, b] = pkt(z); g.save(); g.translate(a, b); g.rotate(0.785); g.fillStyle = MISJA.bar(WALKA.KOLORY[z.kolor].kol); g.fillRect(-5, -5, 10, 10); g.restore(); } const [a, b] = pkt(gracz); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(a, b, 7, 0, 7); g.stroke(); }
  }
  Object.assign(AKCJE, {
    warstwa(d) { warstwy[d.k] = !warstwy[d.k]; document.querySelector(`#mMapa [data-k="${d.k}"]`).setAttribute('aria-pressed', warstwy[d.k]); }, mapaZoom(d) { mapa.zoom = Math.max(0.3, Math.min(8, mapa.zoom * Number(d.r))); }, mapaJa() { mapa.px = mapa.py = 0; },
    przeslijMape(d) { MISJA.wyslijMape(Number(d.id)); },
    zOrbity() { mapa.otwarta = false; M().panel = true; AKCJE.ekran({ n: 'orbita' }); }, skanMapy() { MISJA.AKCJE.skan({}); }, idzDoCelu() { const c = M().punkt; if (!c) return; mapa.otwarta = false; M().cel = null; gracz.cel = [c.x, c.y]; },
    oznacz() { const c = HORYZONT.cel(); if (c) { M().punkt = { x: c.x, y: c.y }; MISJA.zapis('Cel zaznaczony na horyzoncie i holomapie.'); } }, idzTam() { const c = HORYZONT.cel(); if (!c) return; M().punkt = { x: c.x, y: c.y }; HORYZONT.lornetka(false); M().cel = null; gracz.cel = [c.x, c.y]; },
  });
  return { AKCJE, HTML, warstwy, droga, zalogaStatku, pokaz, krok, smierc, rusz, skupiska, orb, st, WIDOK };
})();
