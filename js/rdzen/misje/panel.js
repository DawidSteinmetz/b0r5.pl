'use strict';
// Okno ekwipunku wyprawy (klawisz I): karta wybranej rzeczy, sylwetka z miejscami na części ubioru i plecak w siatce. Przy statku dochodzą
// szafki, stojak do ładowania i kurier (narzedzia/misje/PROJEKT.md 7, 8 i 14). Broń i urządzenia leżą na pulpicie u dołu: przy otwartym oknie
// kliknięcie pokazuje ich kartę. Ramki: assets/misje/ui z obrazów autora (narzedzia/misje/ui/ramki.html). Zmiany w plecaku robi SPRZET.
globalThis.PANEL = (() => {
  const UI = new URL('assets/misje/ui/', document.currentScript.src.replace(/js\/rdzen\/.*$/, '')).href;
  const el = (id) => document.getElementById(id), M = () => MISJA.stan, L = (v) => v.toFixed(1).replace('.', ','), st = { zakl: 'plecak', karta: null };
  const IKONY = {
    pistolet: 'M2 8h15l1-2h4v5h-3v1h-7l-1 2H9l-2 6H3l2-8H2zM10 8v4M18 8h4', karabin: 'M1 10h5l2-2h9v2h6v2h-6v1h-5l-1 4H9l1-4H8l-5 3H1zM9 8V6h6v2', noz: 'M3 21l5-5M7 13l4 4M9 14L20 3l1 1c0 6-4 10-9 13', skan: 'M5 3h14v18H5zM8 6h8v7H8zM12 13V9l3-2M8 17h2M12 17h1M15 17h1',
    lornetka: 'M3 17a4 4 0 1 0 7 0L9 6H5zM14 17a4 4 0 1 0 7 0L19 6h-4zM9 10h6', mapa: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14', lecz: 'M3 7h18v13H3zM8 7V4h8v3M12 10v7M8.500 13.500h7', plecak: 'M6 9a6 6 0 0 1 12 0v12H6zM9 4V2h6v2M6 14h12M9 14v3h6v-3',
    magazynek: 'M8 2h8v17l-2 3h-4l-2-3zM8 6h8M10 9v8M14 9v8', wydobywak: 'M4 20l9-9M10 5l9 9M8 7l4-4 9 9-4 4', ladowarka: 'M3 14h18l-2 7H5zM12 10V3M6 11L3 7M18 11l3-4M9 14v7M15 14v7', skora: 'M5 3l4 2h6l4-2 1 6-2 4 2 6-5 2-3-2-3 2-5-2 2-6-2-4z', plyta: 'M4 8l8-5 8 5-2 9-6 4-6-4zM4 8l8 4 8-4M12 12v9',
    pas: 'M2 9h20v6H2zM9 8h6v8H9zM11 11h2v2h-2zM4 11v2M19 11v2',
    glowa: 'M5 13a7 8 0 0 1 14 0v7h-4v-4H9v4H5zM7 12h10v4H7z', gora: 'M8 3l4 2 4-2 4 3-2 5v10H6V11L4 6zM6 14h12M12 5v16', spodnie: 'M7 3h10l2 18h-5l-2-11-2 11H5zM7 6h10', buty: 'M5 3h5v10l1 4v3H3v-4l2-3zM14 3h5v10l2 3v4h-8v-3l1-4zM5 8h5M14 8h5', kolana: 'M6 4h12l1 7-3 9H8l-3-9zM8 9a5 5 0 0 1 8 0v5H8z',
    barki: 'M2 15c0-6 3-9 8-10v6l-4 5zM22 15c0-6-3-9-8-10v6l4 5zM5 13l4-4M19 13l-4-4', ramiona: 'M6 5c5-3 11 0 12 6l1 9h-6l-1-7-6-2zM12 13l6-2', przedramie: 'M13 2l6 3-7 17-6-3zM11 7l6 3M8 15l6 3', uda: 'M5 4h14l1 7-3 9h-4l-1-8-1 8H7l-3-9zM5 7h14', golenie: 'M8 2h8l1 8-2 12H9L7 10zM12 4v16M8 9l4 3 4-3',
  };
  const ik = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${IKONY[n]}"/></svg>`;
  const ikona = (q) => ({ bron: q.t === 'wibronoz' ? 'noz' : q.t.startsWith('karabin') ? 'karabin' : 'pistolet', skaner: 'skan' }[SPRZET.opis(q).rodzaj] || SPRZET.opis(q).rodzaj || 'magazynek');
  const kropka = (k) => (k ? `<i class="kr j${k.j}" style="--k:${MISJA.bar(WALKA.KOLORY[k.kolor].kol)}"></i>` : '<i class="kr pusty"></i>');
  const opisKr = (k) => `${WALKA.KOLORY[k.kolor].nazwa} ${WALKA.JAKOSC[k.j]}`, duza = (t) => t[0].toUpperCase() + t.slice(1), ILE = ['pusty', 'resztka', 'połowa', 'ponad połowa', 'pełny'];
  // Pasek magazynka w czterech stopniach, bez liczby strzałów.
  const pasek = (m) => { const n = SPRZET.stopien(m); return `<i class="mag${m ? '' : ' brak'}" title="${m ? ILE[n] : 'bez magazynka'}">${[1, 2, 3, 4].map((i) => `<b${i <= n ? ' class="p"' : ''}></b>`).join('')}</i>`; };
  const guzik = (a, dane, tresc, wyl, kl = '', opis = '', styl = '') => `<button type="button" data-a="${a}" ${Object.entries(dane).map(([k, v]) => `data-${k}="${v}"`).join(' ')} class="${kl}" ${styl ? `style="${styl}"` : ''} ${opis ? `title="${opis}" aria-label="${opis}"` : ''} ${wyl ? 'disabled' : ''}>${tresc}</button>`;
  const wybrana = () => { const w = M().wybrany, p = M().postac; return { kr: w?.typ === 'kr' ? p.krysztaly[w.i] : null, wz: w?.typ === 'wz' ? w.k : null, mag: w?.typ === 'mag' ? p.rzeczy.find((q) => q.r === w.r) : null }; };
  // Miejsca na ciele: na razie tylko górę zajmuje ciężkie ubranie z dwoma wzmocnieniami, reszta czeka na części pancerza.
  const CIALO = [['glowa', 'Głowa'], ['gora', 'Ubranie góra'], ['pas', 'Pas'], ['spodnie', 'Spodnie'], ['buty', 'Buty'], ['kolana', 'Kolana', 'nakolanniki'], ['barki', 'Barki', 'naramienniki'], ['ramiona', 'Ramiona', 'naręczaki'], ['przedramie', 'Przedramię', 'zarękawie'], ['uda', 'Uda', 'nabiodrki'], ['golenie', 'Golenie', 'nagolenniki']];
  const IKONA_WZ = { skoraD: 'skora', skoraR: 'skora', plyty: 'plyta' };

  // ---------- Karta: co pokazuje lewa strona okna ----------
  function domyslna() { const p = M().postac, b = SPRZET.bronie(p)[p.wReku] || SPRZET.bronie(p)[0]; return b ? { t: 'rzecz', v: b.r } : { t: 'cialo', v: 'gora' }; }
  const dl = (l) => `<dl>${l.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;
  const wiersz = (obraz, t) => `<div class="wz">${obraz}<span>${t}</span></div>`;
  const linia = (q) => { const { mag } = wybrana(), pas = mag && SPRZET.pasuje(q, mag), t = mag ? (pas ? 'Włóż wybrany magazynek' : 'Wybrany magazynek nie pasuje') : q.mag ? `${duza(ILE[SPRZET.stopien(q.mag)])}. Wyjmij` : 'Bez magazynka'; return guzik('mag', { r: q.r }, `${pasek(q.mag)}<small>Magazynek</small>`, mag ? !pas : !q.mag, `pole${pas ? ' moze' : ''}`, t); };
  const KARTY = {
    rzecz(v) {
      const s = M(), p = s.postac, stol = MISJA.przyPromie(), q = p.rzeczy.find((w) => w.r === Number(v)); if (!q) return null;
      const o = SPRZET.opis(q), kg = ['Waga', `${L(SPRZET.wagaRzeczy(q))} kg`], zostaw = guzik('odloz', { r: q.r }, stol ? 'Do szafki' : 'Zostaw', false, 'guz') + (LADUNEK.mam() ? guzik('oddajRzecz', { r: q.r }, 'Daj eskorcie', !LADUNEK.obecni().length, 'guz') : '');
      if (SPRZET.czyMag(q)) {
        const b = p.rzeczy.filter((w) => SPRZET.pasuje(w, q)), gdzie = b[0] && { bron: ikona(b[0]) }[SPRZET.opis(b[0]).rodzaj];
        return { tytul: o.nazwa, obraz: ik('magazynek'), gora: dl([['Energia', ILE[SPRZET.stopien(q)]], ['Pojemność', `${o.poj} strzałów`], kg]), dol: `<p>${b.length ? 'Wskaż na pulpicie broń albo urządzenie, do którego go włożyć.' : 'Nie masz przy sobie niczego, do czego pasuje.'}</p>`,
          akcje: (stol ? guzik('stojak', {}, 'Na stojak', s.szafki.filter((w) => w.s).length >= SPRZET.STOJAK, 'guz zl') : b[0] ? guzik('mag', { r: b[0].r }, gdzie ? `Włóż w ${gdzie}` : 'Włóż', false, 'guz zl') : '') + zostaw };
      }
      const { kr } = wybrana(), g = o.rodzaj, u = g === 'bron' ? WALKA.uzbrojona(q) : null, nr = SPRZET.bronie(p).indexOf(q);
      const dane = u ? [['Obrażenia', u.obr + (u.zKrzepy ? p.cechy.krzepa : 0)], ['Trafienie krytyczne', u.kryt], ['Zasięg', `${Math.round(u.zasieg)} m`], ['Strzał co', `${L(u.tempo)} s`]] : [{ lornetka: ['Powiększenie', `×${MISJA.razy()}`], skaner: ['Zasięg', '600 m'], wydobywak: ['Wydobycie', 'bez uszkodzeń'], ladowarka: ['Magazynek', '4 h słońca'] }[g], kg];
      const gniazda = (q.k || []).map((w, i) => { const dz = kr && WALKA.dziala(kr, g); return guzik('gn', { r: q.r, i }, `${kropka(w)}<small>${w ? 'Kryształ' : 'Wolne'}</small>`, kr ? !dz : !w, `pole${kr && dz ? ' moze' : ''}`, kr ? (dz ? `Osadź: ${dz}` : 'Ten kolor nic tu nie daje') : w ? `${duza(WALKA.KOLORY[w.kolor].nazwa)}: ${WALKA.dziala(w, g) || 'bez działania'}` : 'Wolne gniazdo'); }).join(''), opisy = kr ? `<p>${WALKA.dziala(kr, g) ? `Wskaż gniazdo. Kryształ da: ${WALKA.dziala(kr, g)}.` : 'Ten kolor nic tu nie daje.'}</p>` : (q.k || []).filter(Boolean).map((w) => `<p>${kropka(w)} ${duza(WALKA.KOLORY[w.kolor].nazwa)}: ${WALKA.dziala(w, g) || 'bez działania'}</p>`).join('') || (q.k?.length ? '<p>Kliknij kryształ w plecaku, a potem wolne gniazdo.</p>' : '');
      return { tytul: o.nazwa, obraz: ik(ikona(q)), gora: dl(dane), dol: `<div class="pola k4">${o.mag ? linia(q) : ''}${gniazda}</div>${opisy}`, akcje: (nr >= 0 ? guzik('bron', { n: nr }, nr === p.wReku ? 'W ręku' : 'Weź do ręki', nr === p.wReku || nr > 2, 'guz zl') : '') + zostaw };
    },
    kr(v) {
      const q = M().postac.krysztaly[v]; if (!q) return null; const gdzie = [['bron', 'Broń:'], ['lornetka', 'Lornetka:'], ['skaner', 'Skaner:'], ['wydobywak', 'Wydobycie:']].map(([g, n]) => [n, WALKA.dziala(q, g)]).filter((w) => w[1]);
      return { tytul: duza(opisKr(q)), obraz: `<span class="wielki">${kropka(q)}</span>`, gora: `<ul>${gdzie.map(([a, b]) => `<li><b>${a}</b>${b}</li>`).join('')}</ul>`, dol: '<p>Wskaż na pulpicie broń albo urządzenie, a potem gniazdo.</p>', akcje: MISJA.przyPromie() ? guzik('racje', {}, `Oddaj za ${q.j * 2} racje`, false, 'guz') : '' };
    },
    wz(v) {
      const p = M().postac, stol = MISJA.przyPromie(), [n, d, ile] = MISJA.WZMOCNIENIA[v], wolne = p.pancerz.findIndex((w) => !w); if (!p[v]) return null;
      return { tytul: duza(n), obraz: ik(IKONA_WZ[v]), gora: `${dl([['Masz', p[v]], ['Na wzmocnienie', ile]])}<p>${duza(d)}.</p>`, dol: `<p>${stol ? (wolne < 0 ? 'Oba miejsca na ubraniu są już zajęte.' : 'Wzmocni ciężkie ubranie. Nie da się tego cofnąć.') : 'Ubranie wzmocnisz na statku, przy stole warsztatowym.'}</p>`, akcje: guzik('pa', { i: wolne }, 'Wzmocnij', !stol || wolne < 0 || p[v] < ile, 'guz zl') };
    },
    niesie(v) {                                            // rzecz, którą niesie szturmowiec
      const z = LADUNEK.obecni().find((w) => LADUNEK.nosi(w).rzeczy.some((q) => q.r === Number(v))); if (!z) return null; const q = LADUNEK.nosi(z).rzeczy.find((w) => w.r === Number(v)), miesci = SPRZET.zmiesci(M().postac, q), m = SPRZET.czyMag(q) ? q : q.mag;
      return { tytul: SPRZET.opis(q).nazwa, obraz: ik(ikona(q)), gora: dl([['Niesie', z.imie || z.karta.imie], ['Waga', `${L(SPRZET.wagaRzeczy(q))} kg`]]), dol: (m ? wiersz(pasek(m), duza(ILE[SPRZET.stopien(m)])) : '') + (miesci ? '' : '<p>Nie uniesiesz więcej.</p>'), akcje: guzik('odbierzRzecz', { r: q.r }, 'Odbierz', !miesci, 'guz zl') };
    },
    med() { const p = M().postac; return { tytul: 'Medpakiet', obraz: ik('lecz'), gora: dl([['Masz', p.medpakiety], ['Waga', '0,5 kg']]), dol: '<p>Opatruje rany, a gdy padniesz, ratuje życie.</p>', akcje: guzik('opatrzSie', {}, 'Opatrz się', !p.medpakiety || !p.rany, 'guz zl') }; },
    cialo(v) {
      const p = M().postac, [n, nazwa, inna] = CIALO.find((c) => c[0] === v); if (n !== 'gora') return { tytul: inna ? duza(inna) : nazwa, obraz: `<span class="cien">${ik(n)}</span>`, gora: '<p>Nic tu nie nosisz.</p>', dol: '', akcje: '' };
      return { tytul: 'Ciężkie ubranie', obraz: ik('gora'), gora: dl([['Pochłania obrażeń', MISJA.wyparowanie()], ['Zdrowie', MISJA.prog()]]), dol: p.pancerz.map((w) => (w ? wiersz(ik(IKONA_WZ[w]), `${duza(MISJA.WZMOCNIENIA[w][0])}: ${MISJA.WZMOCNIENIA[w][1]}`) : wiersz('<i class="kr pusty"></i>', 'Miejsce na wzmocnienie'))).join(''), akcje: '' };
    },
    szafka(v) {
      const s = M(), q = MISJA.przyPromie() && s.szafki.find((w) => w.r === Number(v)); if (!q) return null; const o = SPRZET.opis(q), miesci = SPRZET.zmiesci(s.postac, q), m = SPRZET.czyMag(q) ? q : q.mag;
      const laduje = q.s ? [['Ładowanie', SPRZET.energia(q) >= o.poj ? 'gotowy' : `jeszcze ${Math.ceil((1 - SPRZET.energia(q) / o.poj) * o.h * 60)} min`]] : [];
      return { tytul: o.nazwa, obraz: ik(ikona(q)), gora: dl([['Waga', `${L(SPRZET.wagaRzeczy(q))} kg`], ...laduje]), dol: (m ? wiersz(pasek(m), duza(ILE[SPRZET.stopien(m)])) : '') + (q.k || []).filter(Boolean).map((w) => wiersz(kropka(w), duza(opisKr(w)))).join('') + (miesci ? '' : '<p>Nie uniesiesz więcej.</p>'), akcje: guzik('wez', { r: q.r }, 'Weź', !miesci, 'guz zl') };
    },
    apteczka() { const s = M(), p = s.postac; return MISJA.przyPromie() ? { tytul: 'Medpakiety', obraz: ik('lecz'), gora: dl([['W szafce', s.medpakiety], ['Przy sobie', `${p.medpakiety} z 3`]]), dol: '', akcje: guzik('apteczka', {}, 'Weź', !s.medpakiety || p.medpakiety >= 3, 'guz zl') } : null; },
  };
  const karta = () => (st.karta ? KARTY[st.karta.t](st.karta.v) : null);      // null: rzeczy już nie ma

  // ---------- Siatka: plecak, szafki albo stojak ----------
  const pole = (t, v, obraz, opis, ile = '', dod = '') => guzik('karta', { t, v }, `${obraz}${dod}${ile !== '' ? `<em>${ile}</em>` : ''}`, false, `pole${st.karta?.t === t && String(st.karta.v) === String(v) ? ' wyb' : ''}`, opis);
  function plecak(p) {
    const bronie = SPRZET.bronie(p), naPulpicie = (q) => (bronie.includes(q) ? bronie.indexOf(q) < 3 : SPRZET.rodzaj(p, 'skaner') === q || SPRZET.rodzaj(p, 'lornetka') === q);
    return [...p.rzeczy.filter((q) => !SPRZET.czyMag(q) && !naPulpicie(q)).map((q) => pole('rzecz', q.r, ik(ikona(q)), SPRZET.opis(q).nazwa)),
      ...p.rzeczy.filter(SPRZET.czyMag).sort((a, b) => a.t.localeCompare(b.t) || b.e - a.e).map((q) => pole('rzecz', q.r, ik('magazynek'), `${SPRZET.opis(q).nazwa}, ${ILE[SPRZET.stopien(q)]}`, '', pasek(q))),
      ...(p.medpakiety ? [pole('med', 0, ik('lecz'), 'Medpakiet', p.medpakiety)] : []), ...p.krysztaly.map((k, i) => pole('kr', i, kropka(k), duza(opisKr(k)))),
      ...Object.keys(MISJA.WZMOCNIENIA).filter((k) => p[k]).map((k) => pole('wz', k, ik(IKONA_WZ[k]), duza(MISJA.WZMOCNIENIA[k][0]), p[k]))];
  }
  function eskorta() {                                     // co niosą szturmowcy: rzeczy osobno, torba tylko do obejrzenia
    const l = LADUNEK.obecni().map((z) => [z.imie || z.karta.imie, LADUNEK.nosi(z)]), inf = (obraz, opis, ile = '') => `<i class="pole" title="${opis}">${obraz}${ile ? `<em>${ile}</em>` : ''}</i>`;
    return l.flatMap(([n, c]) => [...c.rzeczy.map((q) => pole('niesie', q.r, ik(SPRZET.czyMag(q) ? 'magazynek' : ikona(q)), `${SPRZET.opis(q).nazwa}, niesie ${n}`)), ...c.krysztaly.map((k) => inf(kropka(k), `${duza(opisKr(k))}, niesie ${n}`)), ...Object.keys(MISJA.WZMOCNIENIA).filter((k) => c[k]).map((k) => inf(ik(IKONA_WZ[k]), `${duza(MISJA.WZMOCNIENIA[k][0])}, niesie ${n}`, c[k])), ...(c.medpakiety ? [inf(ik('lecz'), `Medpakiety, niesie ${n}`, c.medpakiety)] : [])]);
  }
  function stojak(s) {
    const l = s.szafki.filter((q) => q.s), { mag } = wybrana();
    return [...l.map((q) => pole('szafka', q.r, ik('magazynek'), SPRZET.opis(q).nazwa, '', pasek(q))), ...Array(Math.max(0, SPRZET.STOJAK - l.length)).fill(guzik('stojak', {}, '+', !mag, `pole wolne${mag ? ' moze' : ''}`, 'Wolne miejsce na stojaku'))];
  }
  function szafki(s) {                                     // takie same rzeczy w jednym polu, z liczbą
    const grupy = new Map(), st2 = (q) => SPRZET.stopien(q.mag || q), kolej = Object.keys(SPRZET.RZECZY);
    for (const q of s.szafki) if (!q.s) { const kl = `${q.t}|${SPRZET.czyMag(q) ? SPRZET.stopien(q) : `${q.mag ? SPRZET.stopien(q.mag) : 'x'}|${(q.k || []).map((k) => (k ? k.kolor + k.j : 0)).join()}`}`; if (!grupy.has(kl)) grupy.set(kl, []); grupy.get(kl).push(q); }
    const l = [...grupy.values()].sort((a, b) => kolej.indexOf(a[0].t) - kolej.indexOf(b[0].t) || st2(b[0]) - st2(a[0]));
    return [...l.map((g) => pole('szafka', g[0].r, ik(ikona(g[0])), SPRZET.opis(g[0]).nazwa, g.length)), ...(s.medpakiety ? [pole('apteczka', 0, ik('lecz'), 'Medpakiet', s.medpakiety)] : [])];
  }

  // Miejsca na ciele: [klucz, odsunięcie od osi i y na komputerze w %, to samo na telefonie, punkt na ciele w głowach]. Boczne są parami.
  const PARY = [['barki', 26.7, 15.5, 24, 13, 0.9, 1.6], ['ramiona', 32.5, 28.5, 30.8, 26.3, 1, 2.3], ['przedramie', 38.3, 41.5, 37.5, 39.7, 1.16, 3.4], ['uda', 29.2, 54.5, 27.9, 53, 0.6, 4.7], ['kolana', 25.8, 67.4, 25, 66.4, 0.49, 5.8], ['golenie', 25.8, 80.4, 25, 79.8, 0.47, 6.6], ['buty', 26.7, 93.3, 25, 92.8, 0.48, 7.85]];
  const SRODEK = [['glowa', 7, 7.5], ['gora', 35.3, 36.2], ['pas', 48.3, 49.6], ['spodnie', 61.2, 62.9]];
  function cialo(wz) {
    const miejsce = (n, x, y, x2, y2) => { const c = CIALO.find((q) => q[0] === n); return guzik('karta', { t: 'cialo', v: n }, `${ik(n)}<span>${c[1]}</span>`, false, `cz${n === 'gora' ? '' : ' wolne'}${st.karta.t === 'cialo' && st.karta.v === n ? ' wyb' : ''}${wz && n === 'gora' ? ' moze' : ''}`, duza(c[2] || c[1]), `--x:${x}%;--y:${y}%;--x2:${x2}%;--y2:${y2}%`); };
    const linie = (kl, sz, wy, yP, H, i) => `<svg class="linie ${kl}" viewBox="0 0 ${sz} ${wy}" preserveAspectRatio="none" aria-hidden="true">${PARY.map((q) => [-1, 1].map((z) => { const X = sz / 2 + z * q[5] * H, Y = yP + q[6] * H; return `<path d="M${sz / 2 + z * q[i] / 100 * sz} ${q[i + 1] / 100 * wy}L${X} ${Y}"/>`; }).join('')).join('')}</svg>`;
    return linie('szer', 600, 663, 92, 68.5, 1) + linie('wask', 2080, 1990, 300, 204, 3) + PARY.map((q) => [-1, 1].map((z) => miejsce(q[0], 50 + z * q[1], q[2], 50 + z * q[3], q[4])).join('')).join('') + SRODEK.map(([n, y, y2]) => miejsce(n, 50, y, 50, y2)).join('');
  }
  function pokaz() {
    const s = M(), p = s.postac, e = el('mPlecak'), otw = s.panel && p; e.hidden = !otw; el('misjaUI').classList.toggle('otwarte', !!otw); if (!otw) { st.karta = null; st.zakl = 'plecak'; e.dataset.ekran = ''; return; }
    if (s.ekran !== 'ekwipunek' && EKRANY.pokaz(e)) return; e.dataset.ekran = 'ekwipunek';
    const stol = MISJA.przyPromie(), w = SPRZET.waga(p), u = SPRZET.udzwig(p), y = e.scrollTop, ys = e.querySelector('.siatka')?.scrollTop || 0, { wz } = wybrana(); const esk = LADUNEK.mam(), zEsk = esk ? LADUNEK.obecni() : []; if (!stol && st.zakl !== 'eskorta') st.zakl = 'plecak'; if (!esk && st.zakl === 'eskorta') st.zakl = 'plecak'; let k = karta(); if (!k) { st.karta = domyslna(); k = karta(); }
    const z = st.zakl === 'plecak' ? plecak(p) : st.zakl === 'stojak' ? stojak(s) : st.zakl === 'eskorta' ? eskorta() : szafki(s), ciezko = w > SPRZET.LEKKO, plotno = e.querySelector('.cialo canvas');
    e.innerHTML = `<section class="sek karta" style="--x:10px;--y:10px;--w:400px;--h:663px"><header><h3>${p.imie}</h3>${stol ? guzik('ekran', { n: 'kurier' }, 'Na statek', false, 'guz maly') : ''}</header><div class="obraz">${k.obraz}</div><h4>${k.tytul}</h4><div class="gora">${k.gora}</div><hr><div class="dol">${k.dol}</div><div class="akcje">${k.akcje}</div></section>
      <section class="sek cialo" style="--x:420px;--y:10px;--w:600px;--h:663px"><canvas aria-label="Postać, przeciągnij, żeby obrócić"></canvas>${cialo(wz)}</section>
      <section class="sek torba" style="--x:1030px;--y:10px;--w:400px;--h:663px"><div class="zakl${esk ? ' cztery' : ''}">${[['plecak', 'Plecak'], ['szafki', esk ? 'Szafki' : 'Szafki statku'], ['stojak', 'Stojak'], ...(esk ? [['eskorta', 'Eskorta']] : [])].map(([n, a]) => guzik('zakl', { z: n }, a, !['plecak', 'eskorta'].includes(n) && !stol, `guz${st.zakl === n ? ' zl' : ''}`)).join('')}</div>
      <p class="waga${ciezko ? ' ciezko' : ''}">${L(w)} / ${u} kg${ciezko ? ', idziesz wolniej' : ''}</p><div class="miara"><i style="width:${Math.min(100, w / u * 100)}%"></i><b style="left:${SPRZET.LEKKO / u * 100}%" title="Powyżej ${SPRZET.LEKKO} kg idziesz wolniej"></b></div>
      ${esk && st.zakl !== 'szafki' && st.zakl !== 'stojak' ? `<div class="przekaz">${st.zakl === 'plecak' ? guzik('oddajTorbe', {}, 'Przejmijcie mój ładunek', !zEsk.length || LADUNEK.torbaPusta(p), 'guz maly') : guzik('odbierzTorbe', {}, 'Odbierz kryształy i łupy', !zEsk.some((w) => { const c = LADUNEK.nosi(w); return !LADUNEK.torbaPusta(c) || c.medpakiety; }), 'guz maly')}${zEsk.length ? '' : '<small>Eskorta musi stać obok.</small>'}</div>` : ''}
      <div class="siatka${z.length > 35 ? ' dluga' : ''}">${z.join('')}${'<i class="pole"></i>'.repeat(Math.max(0, 35 - z.length))}</div></section><button type="button" class="zam" data-a="zamknij" aria-label="Zamknij">×</button>`;
    if (plotno) e.querySelector('.cialo canvas').replaceWith(plotno); e.scrollTop = y; e.querySelector('.siatka').scrollTop = ys;
  }
  const rzecz = (d) => M().postac.rzeczy.find((q) => q.r === Number(d.r)), koniec = () => { M().wybrany = null; pokaz(); };
  function wybierz(t, v) {                                 // karta rzeczy; kryształ, magazynek i wzmocnienie trafiają też „do ręki”, do wskazania miejsca
    const s = M(), q = t === 'rzecz' && s.postac.rzeczy.find((w) => w.r === Number(v)); st.karta = { t, v };
    if (t === 'kr') s.wybrany = { typ: 'kr', i: Number(v) }; else if (t === 'wz') s.wybrany = { typ: 'wz', k: v }; else if (q && SPRZET.czyMag(q)) s.wybrany = { typ: 'mag', r: q.r }; else if (t !== 'rzecz') s.wybrany = null; pokaz();
  }
  const AKCJE = {
    oddajTorbe() { const n = LADUNEK.oddaj(), zostalo = !LADUNEK.torbaPusta(M().postac); MISJA.zapis(n ? (zostalo ? 'Eskorta wzięła, ile mogła. Reszta zostaje u ciebie.' : 'Eskorta przejęła twój ładunek.') : 'Eskorta nie uniesie więcej.', n ? 'dobre' : 'zle'); st.karta = null; koniec(); },
    odbierzTorbe() { if (LADUNEK.odbierz()) MISJA.zapis('Odbierasz ładunek od eskorty.', 'dobre'); st.karta = null; koniec(); },
    oddajRzecz(d) { if (!LADUNEK.rzecz(Number(d.r))) MISJA.zapis('Nikt z eskorty tego nie uniesie.', 'zle'); st.karta = null; koniec(); },
    odbierzRzecz(d) { LADUNEK.wez(Number(d.r)); st.karta = null; koniec(); },
    karta: (d) => wybierz(d.t, d.v), zakl(d) { st.zakl = d.z; st.karta = null; M().wybrany = null; pokaz(); },
    gn(d) { const q = rzecz(d), { kr } = wybrana(); if (!q || (kr && !WALKA.dziala(kr, SPRZET.opis(q).rodzaj))) return; SPRZET.osadz(M().postac, q, Number(d.i), kr ? M().wybrany.i : -1); if (kr) MISJA.dzwiek('krysztal'); koniec(); },
    mag(d) { const q = rzecz(d), { mag } = wybrana(); if (!q || (mag && !SPRZET.pasuje(q, mag))) return; SPRZET.magazynek(M().postac, q, mag || null, false); st.karta = { t: 'rzecz', v: q.r }; MISJA.dzwiek('tep'); koniec(); },
    wez(d) { const l = M().szafki, q = l.find((w) => w.r === Number(d.r)); if (q && MISJA.przyPromie()) { const naStojaku = q.s; if (SPRZET.wez(M().postac, q, l)) { const n = l.find((w) => w.t === q.t && !w.s === !naStojaku); st.karta = n ? { t: 'szafka', v: n.r } : { t: 'rzecz', v: q.r }; } } koniec(); },
    odloz(d) { const q = rzecz(d); if (q) SPRZET.odloz(M().postac, q, MISJA.przyPromie() ? 'szafka' : 'ziemia'); koniec(); },
    stojak() { const { mag } = wybrana(); if (mag && MISJA.przyPromie()) SPRZET.odloz(M().postac, mag, 'stojak'); koniec(); },
    opatrzSie() { MISJA.AKCJE.zamknij({}); MISJA.AKCJE.lecz({}); },
    apteczka() { const s = M(); if (!MISJA.przyPromie() || !s.medpakiety || s.postac.medpakiety >= 3) return; s.medpakiety--; s.postac.medpakiety++; ZAPIS.zdarzenie('apteczka', { x: gracz.x, y: gracz.y }); pokaz(); },
    pa(d) { const s = M(), p = s.postac, { wz } = wybrana(), i = Number(d.i); if (!wz || i < 0 || p.pancerz[i] || !MISJA.przyPromie() || p[wz] < MISJA.WZMOCNIENIA[wz][2]) return; p[wz] -= MISJA.WZMOCNIENIA[wz][2]; p.pancerz[i] = wz; ZAPIS.zdarzenie('pancerz', { k: wz, i, x: gracz.x, y: gracz.y }); st.karta = { t: 'cialo', v: 'gora' }; koniec(); },
    racje() { const s = M(), { kr } = wybrana(); if (!kr || !MISJA.przyPromie()) return; s.postac.krysztaly.splice(s.wybrany.i, 1); s.jedzenie += kr.j * 2; ZAPIS.zdarzenie('racje', { kr: { kolor: kr.kolor, j: kr.j }, x: gracz.x, y: gracz.y }); MISJA.mow(`No, wreszcie. Racji jest teraz ${s.jedzenie}.`); st.karta = null; koniec(); },
  };
  // Skala pulpitu i okna: układ 1440 × 823 (połowa strefy wspólnej schematów), na cały ekran. Na wąskim ekranie układ z css/misja.css.
  function miara() {
    const w = innerWidth, h = innerHeight, s = Math.min(1.6, (w - 12) / 1440, (h - 12) / 823), r = document.documentElement.style; document.body.classList.toggle('waski', w < 820 || h < 480);
    r.setProperty('--s', s.toFixed(4));
  }
  addEventListener('resize', miara); miara();
  return { UI, opisKr, zakladka(z) { st.zakl = z; st.karta = null; }, pokaz, wybierz, pasek, kropka, ik, ikona, AKCJE, karta: () => st.karta };
})();
