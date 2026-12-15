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
    napiersnik: 'M8 3l4 2 4-2 2 1 4 3-1 5-3-1v10H6V11l-3 1-1-5 4-3zM6 13l6 2 6-2M12 5v16', czapka: 'M4 14c0-6 3-9 9-9 5 0 8 3 8 9v2l-8-2zM4 14l9 0M4 14l-3 4c4 2 8 1 11-3M8 9.5a1.300 1.300 0 1 0 .1 0M12 5.500l9 8',
    pas: 'M2 9h20v6H2zM9 8h6v8H9zM11 11h2v2h-2zM4 11v2M19 11v2', dane: 'M5 6h14v10H5zM8 19h8M12 16v3M8 10l2 2-2 2M12 14h4M17 3l2 2-2 2', tablet: 'M4 3h16v18H4zM7 6h10v10H7zM11 18.500h2', kurier: 'M4 13a8 8 0 0 1 16 0v4h-4v-5h3M4 12h3v5H4zM16 17c0 2-2 3-5 3',
    sejf: 'M3 4h18v15H3zM6 7h12v9H6zM12 9.500a2 2 0 1 0 .1 0M15 11.500h2M5 19v2M19 19v2', ludzie: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c0-4 3-6 6-6s6 2 6 6M13 15c1-.700 2-1 3-1 3 0 6 2 6 6', trap: 'M3 21h18M6 21l4-9h4l4 9M10 12V4h4v8M8 16h8',
    glowa: 'M5 13a7 8 0 0 1 14 0v7h-4v-4H9v4H5zM7 12h10v4H7z', gora: 'M8 3l4 2 4-2 4 3-2 5v10H6V11L4 6zM6 14h12M12 5v16', spodnie: 'M7 3h10l2 18h-5l-2-11-2 11H5zM7 6h10', buty: 'M5 3h5v10l1 4v3H3v-4l2-3zM14 3h5v10l2 3v4h-8v-3l1-4zM5 8h5M14 8h5', kolana: 'M6 4h12l1 7-3 9H8l-3-9zM8 9a5 5 0 0 1 8 0v5H8z',
    barki: 'M2 15c0-6 3-9 8-10v6l-4 5zM22 15c0-6-3-9-8-10v6l4 5zM5 13l4-4M19 13l-4-4', ramiona: 'M6 5c5-3 11 0 12 6l1 9h-6l-1-7-6-2zM12 13l6-2', przedramie: 'M13 2l6 3-7 17-6-3zM11 7l6 3M8 15l6 3', uda: 'M5 4h14l1 7-3 9h-4l-1-8-1 8H7l-3-9zM5 7h14', golenie: 'M8 2h8l1 8-2 12H9L7 10zM12 4v16M8 9l4 3 4-3',
  };
  const ik = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${IKONY[n]}"/></svg>`;
  // Ubranie ma obrazek z modelu 3D (kreator/plynny.js, ikona), a dopóki go nie ma, rysunek kreskowy. n: miejsce na ciele, gdy rzecz zajmuje kilka.
  const czeka = new Set(); let czekaT = 0;
  function ob(co, zast) {
    const u = MISJA.ikona3d(co); if (u) return `<img class="ob" src="${u}" alt="" draggable="false">`; if (u === null) { czeka.add(co); czekaT ||= setTimeout(gotoweOb, 350); } return ik(zast);
  }
  function gotoweOb() { czekaT = 0; if (!M().panel || M().ekran !== 'ekwipunek') { czeka.clear(); return; } if ([...czeka].some((co) => MISJA.ikona3d(co))) { czeka.clear(); pokaz(); } else if (czeka.size) czekaT = setTimeout(gotoweOb, 350); }
  const obRz = (q, n) => (UBIOR.opis(q) ? ob(q.t === 'isb_napiersnik' && n ? `${q.t}:${n}` : q.t, ikona(q)) : ik(ikona(q)));
  const naMiejscu = (n) => { const p = M().postac, q = UBIOR.nosi(p, n); return q ? obRz(q, n) : UBIOR.wlasne(p)[n] ? ob(`wl:${n}`, n) : ik(n); };
  const ikona = (q) => UBIOR.opis(q)?.znak || UBIOR.opis(q)?.miejsce || ({ bron: q.t === 'wibronoz' ? 'noz' : q.t.startsWith('karabin') ? 'karabin' : 'pistolet', skaner: 'skan' }[SPRZET.opis(q).rodzaj] || SPRZET.opis(q).rodzaj || 'magazynek');
  // Kryształ: obrazek z krysztaly3d.js (n: który to z tego samego koloru i jakości, każdy wygląda trochę inaczej), a dopóki go nie ma, romb w kolorze.
  let czekaKr = 0;
  function kropka(k, n = 0) {
    if (!k) return '<i class="kr pusty"></i>'; const u = globalThis.KRYSZTALY3D?.obraz(k, n); if (u) return `<img class="krz j${k.j}" src="${u}" alt="" draggable="false">`;
    if (u === undefined && !czekaKr) czekaKr = setTimeout(() => { czekaKr = 0; if (M().panel) pokaz(); }, 90); return `<i class="kr j${k.j}" style="--k:${MISJA.bar(WALKA.KOLORY[k.kolor].kol)}"></i>`;
  }
  const kolejnosc = Object.keys(WALKA.KOLORY);
  // Sakwa: kryształy w trzech kolumnach czystości (okruch, kryształ, rdzeń), wierszami według kolorów. pole(k, i, n): przycisk jednego kryształu.
  function sakwa(l, pole1, tytul) {
    const kol = kolejnosc.filter((c) => l.some((k) => k.kolor === c)), nr = new Map(), n = (k) => { const kl = `${k.kolor}:${k.j}`; const v = nr.get(kl) || 0; nr.set(kl, v + 1); return v; };
    const z = l.map((k, i) => [k, i, n(k)]);
    return `<div class="sakwa"><div class="kol"><b>${tytul}</b>${[1, 2, 3].map((j) => `<span>${duza(WALKA.JAKOSC[j])}</span>`).join('')}</div>${kol.map((c) => `<div class="rzad" style="--k:${MISJA.bar(WALKA.KOLORY[c].kol)}"><i title="${duza(WALKA.KOLORY[c].nazwa)}"></i>${[1, 2, 3].map((j) => `<div>${z.filter(([k]) => k.kolor === c && k.j === j).map(([k, i, m]) => pole1(k, i, m)).join('')}</div>`).join('')}</div>`).join('') || '<p>Pusto. Kryształy z wydobycia trafiają tutaj.</p>'}</div>`;
  }
  const opisKr = (k) => `${WALKA.KOLORY[k.kolor].nazwa} ${WALKA.JAKOSC[k.j]}`, duza = (t) => t[0].toUpperCase() + t.slice(1), ILE = ['pusty', 'resztka', 'połowa', 'ponad połowa', 'pełny'];
  // Pasek magazynka w czterech stopniach, bez liczby strzałów.
  const pasek = (m) => { const n = SPRZET.stopien(m); return `<i class="mag${m ? '' : ' brak'}" title="${m ? ILE[n] : 'bez magazynka'}">${[1, 2, 3, 4].map((i) => `<b${i <= n ? ' class="p"' : ''}></b>`).join('')}</i>`; };
  const guzik = (a, dane, tresc, wyl, kl = '', opis = '', styl = '') => `<button type="button" data-a="${a}" ${Object.entries(dane).map(([k, v]) => `data-${k}="${v}"`).join(' ')} class="${kl}" ${styl ? `style="${styl}"` : ''} ${opis ? `title="${opis}" aria-label="${opis}"` : ''} ${wyl ? 'disabled' : ''}>${tresc}</button>`;
  st.obiekt = null;                                        // obiekt po prawej: { t: szafka, i: numer } | { t: ladowarka } | { t: sejf }
  const wybrana = () => { const w = M().wybrany, p = M().postac; return { kr: w?.typ === 'kr' ? p.krysztaly[w.i] : null, wz: w?.typ === 'wz' ? w.k : null, mag: w?.typ === 'mag' ? p.rzeczy.find((q) => q.r === w.r) : null }; };
  // Miejsca na ciele: części ubioru z ubior.js. Pod spodem jest ciężkie ubranie z dwoma wzmocnieniami, jego karta to górna część ciała.
  const CIALO = [['glowa', 'Głowa'], ['gora', 'Ubranie góra'], ['pas', 'Pas'], ['spodnie', 'Spodnie'], ['buty', 'Buty'], ['kolana', 'Kolana', 'nakolanniki'], ['barki', 'Barki', 'naramienniki'], ['ramiona', 'Ramiona', 'naręczaki'], ['przedramie', 'Przedramię', 'zarękawie'], ['uda', 'Uda', 'nabiodrki'], ['golenie', 'Golenie', 'nagolenniki']];
  const IKONA_WZ = { skoraD: 'skora', skoraR: 'skora', plyty: 'plyta' };

  // ---------- Karta: co pokazuje lewa strona okna ----------
  const dl = (l) => `<dl>${l.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;
  const wiersz = (obraz, t) => `<div class="wz">${obraz}<span>${t}</span></div>`;
  const linia = (q) => { const { mag } = wybrana(), pas = mag && SPRZET.pasuje(q, mag), t = mag ? (pas ? 'Włóż wybrany magazynek' : 'Wybrany magazynek nie pasuje') : q.mag ? `${duza(ILE[SPRZET.stopien(q.mag)])}. Wyjmij` : 'Bez magazynka'; return guzik('mag', { r: q.r }, `${pasek(q.mag)}<small>Magazynek</small>`, mag ? !pas : !q.mag, `pole${pas ? ' moze' : ''}`, t); };
  // Wymiana jednym kliknięciem: najpełniejszy pasujący magazynek, a stary od razu się ładuje (stojak na statku, w terenie ładowarka słoneczna).
  const wymiana = (q, stol) => { const m = SPRZET.najlepszy(M().postac, q); return `<div class="wymiana">${guzik('wymienMag', { r: q.r }, `${m ? pasek(m) : ''}<span>${m ? (stol ? 'Wymień, stary na stojak' : 'Wymień na pełniejszy') : 'Nie ma pełniejszego magazynka'}</span>`, !m, 'guz zl')}</div>`; };
  const cechyOsobnej = (o) => [...(o.ochrona ? [['Pochłania', `+${o.ochrona}`]] : []), ['Zajmuje', o.miejsca.map((m) => CIALO.find((c) => c[0] === m)[1].toLowerCase()).join(', ')]];
  // Mundur ISB jako zestaw: własne ubranie postaci i dwie rzeczy do założenia.
  function kartaIsb() {
    const p = M().postac, n = UBIOR.ile(p, 'isb'), l = UBIOR.doZalozenia(p, 'isb'), na = UBIOR.osobne(p), w = UBIOR.wlasne(p), O = UBIOR.OSOBNE, inne = Object.keys(UBIOR.czesci(p)).length;
    return { tytul: UBIOR.ISB.nazwa, obraz: ob('isb_napiersnik', 'napiersnik'), gora: dl([['Na sobie', `${n} z 11 miejsc`], ['Pochłania obrażeń', `+${O.isb_napiersnik.ochrona}`], ['Wolne', 'uda i kolana']]), dol: [...new Set(Object.values(w).map((q) => q[0]))].map((q) => wiersz(ik('gora'), q)).join('') + Object.entries(O).map(([t, o]) => wiersz(ik(o.znak), `${o.nazwa}${na.some((q) => q.t === t) ? '' : l.some((q) => q.t === t) ? ', nie założone' : ', nie ma pod ręką'}`)).join(''),
      akcje: guzik('zalozIsb', {}, l.length ? 'Załóż cały' : inne ? 'Tylko mundur ISB' : 'Masz go na sobie', !l.length && !inne, 'guz zl') + guzik('zdejmijIsb', {}, 'Zdejmij zbroję', !na.length, 'guz') };
  }
  const KARTY = {
    rzecz(v) {
      const s = M(), p = s.postac, stol = MISJA.przyPromie(), q = p.rzeczy.find((w) => w.r === Number(v)); if (!q) return null;
      const o = SPRZET.opis(q); if (o.rodzaj === 'ubranie') return { tytul: o.nazwa, obraz: obRz(q), gora: dl([...(o.osobna ? cechyOsobnej(o) : [['Zestaw', UBIOR.rod(o.zestaw).nazwa]]), ['Waga', `${L(o.waga)} kg`], ['Na tobie', `${L(o.waga / 2)} kg`]]), dol: o.osobna ? `<p>${o.opis}</p>` : '', akcje: guzik('ubierz', { r: q.r }, !UBIOR.pasuje(p, q) ? 'Tylko na mundur' : UBIOR.zbroja(q) && !stol ? 'Założysz na statku' : 'Załóż', !UBIOR.pasuje(p, q) || (UBIOR.zbroja(q) && !stol), 'guz zl') + guzik('odloz', { r: q.r }, stol ? 'Do szafy' : 'Zostaw', false, 'guz') + (UBIOR.zbroja(q) && stol ? guzik('ekran', { n: 'warsztat', s: 'pancerz', r: q.r }, 'Ulepsz', false, 'guz') : '') };
      const kg = ['Waga', `${L(SPRZET.wagaRzeczy(q))} kg`], zostaw = guzik('odloz', { r: q.r }, stol ? 'Do szafki' : 'Zostaw', false, 'guz') + (LADUNEK.mam() ? guzik('oddajRzecz', { r: q.r }, 'Daj eskorcie', !LADUNEK.obecni().length, 'guz') : '');
      if (SPRZET.czyMag(q)) {
        const b = p.rzeczy.filter((w) => SPRZET.pasuje(w, q)), gdzie = b[0] && { bron: ikona(b[0]) }[SPRZET.opis(b[0]).rodzaj];
        return { tytul: o.nazwa, obraz: ik('magazynek'), gora: dl([['Energia', ILE[SPRZET.stopien(q)]], ['Pojemność', `${o.poj} strzałów`], kg]), dol: `<p>${b.length ? 'Wskaż na pulpicie broń albo urządzenie, do którego go włożyć.' : 'Nie masz przy sobie niczego, do czego pasuje.'}</p>`,
          akcje: (stol ? guzik('stojak', {}, 'Na stojak', s.szafki.filter((w) => w.s).length >= SPRZET.STOJAK, 'guz zl') : b[0] ? guzik('mag', { r: b[0].r }, gdzie ? `Włóż w ${gdzie}` : 'Włóż', false, 'guz zl') : '') + (!stol && SPRZET.rodzaj(p, 'ladowarka') ? guzik('doLadowarki', { r: q.r }, 'Do ładowarki', SPRZET.stopien(q) === 4, 'guz') : '') + zostaw };
      }
      const { kr } = wybrana(), g = o.rodzaj, u = g === 'bron' ? WALKA.uzbrojona(q) : null, uch = SPRZET.uchwyt(p), gdzie = q === uch.reka ? 'reka' : q === uch.pas ? 'pas' : '';
      const dane = u ? [['Obrażenia', u.obr + (u.zKrzepy ? p.cechy.krzepa : 0)], ['Trafienie krytyczne', u.kryt], ['Zasięg', `${Math.round(u.zasieg)} m`], ['Strzał co', `${L(u.tempo)} s`]] : [{ lornetka: ['Powiększenie', `×${MISJA.razy()}`], skaner: ['Zasięg', '600 m'], wydobywak: ['Wydobycie', 'bez uszkodzeń'], ladowarka: ['Magazynek', '4 h słońca'] }[g], kg];
      const gniazda = (q.k || []).map((w, i) => { const dz = kr && WALKA.dziala(kr, g); return guzik('gn', { r: q.r, i }, `${kropka(w)}<small>${w ? 'Kryształ' : 'Wolne'}</small>`, kr ? !dz : !w, `pole${kr && dz ? ' moze' : ''}`, kr ? (dz ? `Osadź: ${dz}` : 'Ten kolor nic tu nie daje') : w ? `${duza(WALKA.KOLORY[w.kolor].nazwa)}: ${WALKA.dziala(w, g) || 'bez działania'}` : 'Wolne gniazdo'); }).join(''), opisy = kr ? `<p>${WALKA.dziala(kr, g) ? `Wskaż gniazdo. Kryształ da: ${WALKA.dziala(kr, g)}.` : 'Ten kolor nic tu nie daje.'}</p>` : (q.k || []).filter(Boolean).map((w) => `<p>${kropka(w)} ${duza(WALKA.KOLORY[w.kolor].nazwa)}: ${WALKA.dziala(w, g) || 'bez działania'}</p>`).join('') || (q.k?.length ? '<p>Kliknij kryształ w plecaku, a potem wolne gniazdo.</p>' : '');
      return { tytul: o.nazwa, obraz: ik(ikona(q)), gora: dl(dane), dol: `<div class="pola k4">${o.mag ? linia(q) : ''}${gniazda}</div>${o.mag && g !== 'ladowarka' ? wymiana(q, stol) : ''}${opisy}`, akcje: (g === 'bron' ? (gdzie !== 'reka' ? guzik('chwyc', { g: 'reka', r: q.r }, 'Do ręki', false, 'guz zl') : '') + (gdzie !== 'pas' && SPRZET.naPas(q) ? guzik('chwyc', { g: 'pas', r: q.r }, 'Na pas', false, gdzie ? 'guz zl' : 'guz') : '') + (gdzie ? guzik('chwyc', { g: gdzie, r: 0 }, 'Do plecaka', false, 'guz') : '') : '') + zostaw };
    },
    kr(v) {
      const q = M().postac.krysztaly[v]; if (!q) return null; const gdzie = [['bron', 'Broń:'], ['lornetka', 'Lornetka:'], ['skaner', 'Skaner:'], ['wydobywak', 'Wydobycie:']].map(([g, n]) => [n, WALKA.dziala(q, g)]).filter((w) => w[1]);
      return { tytul: duza(opisKr(q)), obraz: `<span class="wielki">${kropka(q)}</span>`, gora: `<ul>${gdzie.map(([a, b]) => `<li><b>${a}</b>${b}</li>`).join('')}</ul>`, dol: '<p>Wskaż na pulpicie broń albo urządzenie, a potem gniazdo.</p>', akcje: MISJA.przyPromie() ? guzik('racje', {}, `Oddaj za ${q.j * 2} racje`, false, 'guz') + (M().schowek ? guzik('schowaj', { k: 'krysztal', i: v }, 'Do sejfu', false, st.obiekt?.t === 'sejf' ? 'guz zl' : 'guz') : '') : '' };
    },
    wz(v) {
      const p = M().postac, stol = MISJA.przyPromie(), [n, d, ile] = MISJA.WZMOCNIENIA[v], wolne = p.pancerz.findIndex((w) => !w); if (!p[v]) return null; const s = M(), mam = SPRZET.materialu(p, v);
      return { tytul: duza(n), obraz: ik(IKONA_WZ[v]), gora: `${dl([['Masz', p[v]], ...(stol && s.schowek ? [['W szafce', s.schowek[v]]] : []), ['Na wzmocnienie', ile]])}<p>${duza(d)}.</p>`, dol: `<p>${stol ? (wolne < 0 ? 'Oba miejsca na ubraniu są już zajęte.' : 'Wzmocni ciężkie ubranie. Nie da się tego cofnąć.') : 'Ubranie wzmocnisz na statku, przy stole warsztatowym.'}</p>`, akcje: guzik('pa', { i: wolne }, 'Wzmocnij', !stol || wolne < 0 || mam < ile, 'guz zl') + (stol && s.schowek ? guzik('schowaj', { k: v }, 'Do szafki', false, 'guz') : '') };
    },
    niesie(v) {                                            // rzecz, którą niesie szturmowiec
      const z = LADUNEK.obecni().find((w) => LADUNEK.nosi(w).rzeczy.some((q) => q.r === Number(v))); if (!z) return null; const q = LADUNEK.nosi(z).rzeczy.find((w) => w.r === Number(v)), miesci = SPRZET.zmiesci(M().postac, q), m = SPRZET.czyMag(q) ? q : q.mag;
      return { tytul: SPRZET.opis(q).nazwa, obraz: ik(ikona(q)), gora: dl([['Niesie', z.imie || z.karta.imie], ['Waga', `${L(SPRZET.wagaRzeczy(q))} kg`]]), dol: (m ? wiersz(pasek(m), duza(ILE[SPRZET.stopien(m)])) : '') + (miesci ? '' : '<p>Nie uniesiesz więcej.</p>'), akcje: guzik('odbierzRzecz', { r: q.r }, 'Odbierz', !miesci, 'guz zl') };
    },
    med() { const p = M().postac; return { tytul: 'Medpakiet', obraz: ik('lecz'), gora: dl([['Masz', p.medpakiety], ['Waga', '0,5 kg']]), dol: '<p>Opatruje rany, a gdy padniesz, ratuje życie.</p>', akcje: guzik('opatrzSie', {}, 'Opatrz się', !p.medpakiety || !p.rany, 'guz zl') }; },
    schowek(v) {                                           // łupy w szafce statku: skóry, płyty albo kryształy jednego rodzaju (kolor:jakość)
      const s = M().schowek; if (!s || !MISJA.przyPromie()) return null; const kr = String(v).includes(':') ? { kolor: v.split(':')[0], j: Number(v.split(':')[1]) } : null, n = kr ? s.krysztaly.filter((q) => q.kolor === kr.kolor && q.j === kr.j).length : s[v]; if (!n) return null; const waga = SPRZET.WAGI[kr ? 'krysztal' : v];
      return { tytul: duza(kr ? opisKr(kr) : MISJA.WZMOCNIENIA[v][0]), obraz: kr ? `<span class="wielki">${kropka(kr)}</span>` : ik(IKONA_WZ[v]), gora: dl([['W szafce', n], ['Waga sztuki', `${L(waga)} kg`]]), dol: kr ? '' : '<p>Stół warsztatowy sam bierze materiał z szafki.</p>', akcje: guzik('zeSchowka', { k: v, n: 1 }, 'Weź jedną', SPRZET.waga(M().postac) + waga > SPRZET.udzwig(M().postac), 'guz zl') + (kr ? '' : guzik('zeSchowka', { k: v, n }, 'Weź wszystkie', SPRZET.waga(M().postac) + waga > SPRZET.udzwig(M().postac), 'guz')) };
    },
    zestaw(v) {                                            // cały zestaw; postać obok pokazuje się od razu w nim
      if (v === 'isb') return kartaIsb(); const p = M().postac, z = UBIOR.ZESTAWY[v], n = UBIOR.ile(p, v), l = UBIOR.doZalozenia(p, v), brak = 11 - n - l.length, C = UBIOR.MIEJSCA; if (!z) return null;
      return { tytul: z.nazwa, obraz: ob(`${v}_gora`, 'gora'), gora: `${dl([['Na sobie', `${n} z 11`], ['Pochłania obrażeń', `+${z.ochrona}`], ['Waga na tobie', `${L(z.kg / 2)} kg`]])}<p>Komplet: ${z.premia.toLowerCase()}.</p>`, dol: `<p>${z.opis}</p>${brak > 0 ? `<p>Brakuje: ${UBIOR.brakuje(p, v).filter((m) => !l.some((q) => UBIOR.opis(q).miejsce === m)).map((m) => C[m][0].toLowerCase()).join(', ')}.${MISJA.przyPromie() ? '' : ' Ubiór wisi w szafkach na statku.'}</p>` : ''}`,
        akcje: guzik('zalozZestaw', { z: v }, n === 11 ? 'Masz go na sobie' : brak > 0 && l.length ? `Załóż ${l.length} części` : 'Załóż cały', !l.length, 'guz zl') + guzik('zdejmijZestaw', { z: v }, 'Zdejmij', !n, 'guz') };
    },
    uchwyt(v) {                                            // broń w ręku albo przy pasie
      const p = M().postac, q = SPRZET.uchwyt(p)[v], nazwa = v === 'reka' ? 'W ręku' : 'Przy pasie', l = SPRZET.bronie(p).filter((w) => w !== q && SPRZET.wPlecaku(p, w) && (v === 'reka' || SPRZET.naPas(w)));
      const zPlecaka = l.length ? `<h5>Z plecaka</h5><div class="pola k4">${l.map((w) => guzik('chwyc', { g: v, r: w.r }, `${ik(ikona(w))}<small>${SPRZET.opis(w).nazwa}</small>`, false, 'pole', `${v === 'reka' ? 'Do ręki' : 'Na pas'}: ${SPRZET.opis(w).nazwa}`)).join('')}</div>` : '';
      if (q) { const k = KARTY.rzecz(q.r); return k && { ...k, tytul: `${nazwa}: ${k.tytul}`, dol: k.dol + zPlecaka }; }
      return { tytul: nazwa, obraz: `<span class="cien">${ik(v === 'reka' ? 'pistolet' : 'noz')}</span>`, gora: `<p>${v === 'reka' ? 'Pusta ręka: bijesz pięściami.' : 'Nic nie wisi przy pasie. Tu pasuje pistolet albo nóż.'}</p>`, dol: zPlecaka || '<p>W plecaku nie ma innej broni.</p>', akcje: '' };
    },
    cialo(v) {
      const p = M().postac, [n, nazwa, inna] = CIALO.find((c) => c[0] === v), q = UBIOR.nosi(p, n), o = q && UBIOR.opis(q), l = UBIOR.dostepne(p, n), wl = UBIOR.wlasne(p)[n];
      const wybor = l.length ? `<h5>Do założenia</h5><div class="pola k4">${l.map((w) => { const z = UBIOR.rod(UBIOR.opis(w).zestaw); return guzik('ubierz', { r: w.r }, `${obRz(w)}<small>${z.nazwa}</small>`, false, 'pole', `Załóż: ${UBIOR.opis(w).nazwa}`, `color:${z.kolor}`); }).join('')}</div>` : `<p>${MISJA.przyPromie() ? 'W szafie nie ma innej części na to miejsce.' : 'Zbroje wiszą w szafie na statku i tam się je zakłada.'}</p>`;
      const stol = MISJA.przyPromie(), akcje = (q ? guzik('zdejmij', { m: n }, UBIOR.zbroja(q) && !stol ? 'Zdejmiesz na statku' : 'Zdejmij', UBIOR.zbroja(q) && !stol, 'guz zl') : '') + (stol ? guzik('szafki', {}, 'Szafka', false, 'guz') + (q && UBIOR.zbroja(q) ? guzik('ekran', { n: 'warsztat', s: 'pancerz', r: q.r }, 'Ulepsz', false, 'guz') : '') : ''), czesc = q ? [...(o.osobna ? cechyOsobnej(o) : [['Zestaw', `${UBIOR.ZESTAWY[o.zestaw].nazwa}, ${UBIOR.ile(p, o.zestaw)} z 11`]]), ['Waga na tobie', `${L(o.waga / 2)} kg`], ...(wl ? [['Pod spodem', wl[0]]] : [])] : wl ? [...wl[1], ['Twoje ubranie', 'zostaje pod spodem']] : [];
      if (n !== 'gora') return { tytul: q ? o.nazwa : wl ? wl[0] : inna ? duza(inna) : nazwa, obraz: q || wl ? naMiejscu(n) : `<span class="cien">${ik(n)}</span>`, gora: q || wl ? dl(czesc) : '<p>Nic tu nie nosisz.</p>', dol: wybor, akcje };
      return { tytul: q ? o.nazwa : wl ? wl[0] : 'Ciężkie ubranie', obraz: naMiejscu('gora'), gora: dl([['Razem pochłaniasz', MISJA.wyparowanie()], ['Zdrowie', MISJA.prog()], ...czesc]), dol: wybor + p.pancerz.map((w) => (w ? wiersz(ik(IKONA_WZ[w]), `${duza(MISJA.WZMOCNIENIA[w][0])}: ${MISJA.WZMOCNIENIA[w][1]}`) : wiersz('<i class="kr pusty"></i>', 'Miejsce na wzmocnienie'))).join(''), akcje };
    },
    szafka(v) {
      const s = M(), q = MISJA.przyPromie() && s.szafki.find((w) => w.r === Number(v)); if (!q) return null; const o = SPRZET.opis(q), miesci = SPRZET.zmiesci(s.postac, q), m = SPRZET.czyMag(q) ? q : q.mag;
      const laduje = q.s ? [['Ładowanie', SPRZET.energia(q) >= o.poj ? 'gotowy' : `jeszcze ${Math.ceil((1 - SPRZET.energia(q) / o.poj) * o.h * 60)} min`]] : [];
      return { tytul: o.nazwa, obraz: obRz(q), gora: dl([['Waga', `${L(SPRZET.wagaRzeczy(q))} kg`], ...laduje, ...(UBIOR.opis(q) ? [['W plecaku', `${SPRZET.pola(q)} ${SPRZET.pola(q) > 1 ? 'pola' : 'pole'}`]] : [])]), dol: (m ? wiersz(pasek(m), duza(ILE[SPRZET.stopien(m)])) : '') + (q.k || []).filter(Boolean).map((w) => wiersz(kropka(w), duza(opisKr(w)))).join('') + (q.u ? wiersz(ik(IKONA_WZ[Object.values(q.u)[0]]), `Ulepszona w ${Object.keys(q.u).length} miejscach`) : '') + (miesci ? '' : `<p>${M().postac.zdjety ? 'Plecak jest zdjęty.' : SPRZET.zajete(M().postac) + SPRZET.pola(q) > SPRZET.POLA ? 'W plecaku nie ma miejsca.' : 'Nie uniesiesz więcej.'}</p>`), akcje: (UBIOR.opis(q) ? guzik('ubierz', { r: q.r }, UBIOR.pasuje(M().postac, q) ? 'Załóż' : 'Tylko na mundur', !UBIOR.pasuje(M().postac, q), 'guz zl') : '') + guzik('wez', { r: q.r }, UBIOR.opis(q) ? 'Do plecaka' : 'Weź', !miesci || !!M().postac.zdjety || !SZAFKI.dostepna(q), UBIOR.opis(q) ? 'guz' : 'guz zl') + (SZAFKI.DLUGIE.has(q.t) && q.sz ? guzik('obroc', { r: q.r }, 'Obróć', false, 'guz') : '') + (UBIOR.zbroja(q) ? guzik('ekran', { n: 'warsztat', s: 'pancerz', r: q.r }, 'Ulepsz', false, 'guz') : '') };
    },
    pakunek(v) {                                           // ubiór w szafce: 4 kratki, ale każda część osobno (każdą ulepsza się osobno)
      const [nr, kr] = String(v).split(':').map(Number), l = M().szafki.filter((q) => !q.s && q.sz === nr && q.p === kr && UBIOR.opis(q)); if (!l.length || !MISJA.przyPromie() || !SZAFKI.moge(nr)) return null; const z = UBIOR.opis(l[0]).zestaw;
      return { tytul: z ? UBIOR.ZESTAWY[z].nazwa : UBIOR.ISB.nazwa, obraz: ob(z ? `${z}_gora` : 'isb_napiersnik', 'gora'), gora: dl([['Części', `${l.length} z ${z ? 11 : 2}`], ['Ulepszone', l.filter((q) => q.u).length]]),
        dol: `<h5>Części: kliknij, żeby obejrzeć albo ulepszyć</h5><div class="pola k6">${l.map((q) => guzik('karta', { t: 'szafka', v: q.r }, `${obRz(q)}${q.u ? '<b class="ul"></b>' : ''}`, false, 'pole', UBIOR.opis(q).nazwa)).join('')}</div>`,
        akcje: z ? guzik('zalozZestaw', { z }, 'Załóż cały', !UBIOR.doZalozenia(M().postac, z).length, 'guz zl') : '' };
    },
    apteczka() { const s = M(), p = s.postac; return MISJA.przyPromie() ? { tytul: 'Medpakiety', obraz: ik('lecz'), gora: dl([['W szafce', s.medpakiety], ['Przy sobie', `${p.medpakiety} z 3`]]), dol: '', akcje: guzik('apteczka', {}, 'Weź', !s.medpakiety || p.medpakiety >= 3, 'guz zl') } : null; },
  };
  const karta = () => (st.karta ? KARTY[st.karta.t](st.karta.v) : null);      // null: rzeczy już nie ma

  // ---------- Siatka: plecak, szafki albo stojak ----------
  const pole = (t, v, obraz, opis, ile = '', dod = '', kl = '') => guzik('karta', { t, v }, `${obraz}${dod}${ile !== '' ? `<em>${ile}</em>` : ''}`, false, `pole${kl ? ` ${kl}` : ''}${st.karta?.t === t && String(st.karta.v) === String(v) ? ' wyb' : ''}`, opis);
  // Całe zestawy zbroi z listy rzeczy: [[zestaw, ile kompletów]] i to, co zostaje luzem. Części z ulepszeniami leżą zawsze osobno.
  function komplety(l) {
    const luz = [...l], wynik = [];
    for (const z of Object.keys(UBIOR.ZESTAWY)) { const n = Math.min(...Object.keys(UBIOR.MIEJSCA).map((m) => luz.filter((q) => q.t === `${z}_${m}` && !q.u).length)); if (!n) continue; wynik.push([z, n]); for (const m of Object.keys(UBIOR.MIEJSCA)) for (let i = 0; i < n; i++) luz.splice(luz.findIndex((q) => q.t === `${z}_${m}` && !q.u), 1); }
    return [wynik, luz];
  }
  const klucz = (q) => `${q.t}|${SPRZET.czyMag(q) ? SPRZET.stopien(q) : `${q.mag ? SPRZET.stopien(q.mag) : 'x'}|${(q.k || []).map((k) => (k ? k.kolor + k.j : 0)).join()}|${JSON.stringify(q.u || 0)}`}`;
  function grupy(l) {                                      // takie same rzeczy w jednym polu, z liczbą
    const g = new Map(), kolej = Object.keys(SPRZET.RZECZY), st2 = (q) => SPRZET.stopien(q.mag || q); for (const q of l) { const k = klucz(q); if (!g.has(k)) g.set(k, []); g.get(k).push(q); }
    return [...g.values()].sort((a, b) => kolej.indexOf(a[0].t) - kolej.indexOf(b[0].t) || st2(b[0]) - st2(a[0]));
  }
  const zestawPole = ([z, n]) => pole('zestaw', z, ob(`${z}_gora`, 'gora'), `${UBIOR.ZESTAWY[z].nazwa}: cały zestaw`, n > 1 ? n : '', `<small>${UBIOR.ZESTAWY[z].nazwa}</small>`, 'duze');
  function plecak(p) {                                     // to, co w plecaku: zbroja zajmuje cztery pola, bo nie da się jej zwinąć
    const l = p.rzeczy.filter((q) => SPRZET.wPlecaku(p, q));
    return [...l.filter((q) => !SPRZET.czyMag(q) && !UBIOR.zbroja(q)).map((q) => pole('rzecz', q.r, obRz(q), SPRZET.opis(q).nazwa)), ...l.filter(UBIOR.zbroja).map((q) => pole('rzecz', q.r, obRz(q), SPRZET.opis(q).nazwa, '', '', 'duze')),
      ...l.filter(SPRZET.czyMag).sort((a, b) => a.t.localeCompare(b.t) || b.e - a.e).map((q) => pole('rzecz', q.r, ik('magazynek'), `${SPRZET.opis(q).nazwa}, ${ILE[SPRZET.stopien(q)]}`, '', pasek(q))),
      ...(p.medpakiety ? [pole('med', 0, ik('lecz'), 'Medpakiet', p.medpakiety)] : []), ...Object.keys(MISJA.WZMOCNIENIA).filter((k) => p[k]).map((k) => pole('wz', k, ik(IKONA_WZ[k]), duza(MISJA.WZMOCNIENIA[k][0]), p[k]))];
  }
  function eskorta() {                                     // co niosą szturmowcy: rzeczy osobno, torba tylko do obejrzenia
    const l = LADUNEK.obecni().map((z) => [z.imie || z.karta.imie, LADUNEK.nosi(z)]), inf = (obraz, opis, ile = '') => `<i class="pole" title="${opis}">${obraz}${ile ? `<em>${ile}</em>` : ''}</i>`;
    return l.flatMap(([n, c]) => [...c.rzeczy.map((q) => pole('niesie', q.r, SPRZET.czyMag(q) ? ik('magazynek') : obRz(q), `${SPRZET.opis(q).nazwa}, niesie ${n}`)), ...c.krysztaly.map((k) => inf(kropka(k), `${duza(opisKr(k))}, niesie ${n}`)), ...Object.keys(MISJA.WZMOCNIENIA).filter((k) => c[k]).map((k) => inf(ik(IKONA_WZ[k]), `${duza(MISJA.WZMOCNIENIA[k][0])}, niesie ${n}`, c[k])), ...(c.medpakiety ? [inf(ik('lecz'), `Medpakiety, niesie ${n}`, c.medpakiety)] : [])]);
  }
  function stojak(s) {
    const l = s.szafki.filter((q) => q.s), { mag } = wybrana();
    return [...l.map((q) => pole('szafka', q.r, ik('magazynek'), SPRZET.opis(q).nazwa, '', pasek(q))), ...Array(Math.max(0, SPRZET.STOJAK - l.length)).fill(guzik('stojak', {}, '+', !mag, `pole wolne${mag ? ' moze' : ''}`, 'Wolne miejsce na stojaku'))];
  }
  // Na statku każda zakładka to jeden mebel: szafa na ubiór i zbroje, szafka na broń i sprzęt, stojak, sejf na kryształy i ładownia na skóry i płyty.
  const szafka = (s) => [...grupy(s.szafki.filter((q) => !q.s && !UBIOR.opis(q))).map((g) => pole('szafka', g[0].r, obRz(g[0]), SPRZET.opis(g[0]).nazwa, g.length > 1 ? g.length : '')), ...(s.medpakiety ? [pole('apteczka', 0, ik('lecz'), 'Medpakiet', s.medpakiety)] : [])];
  function szafa(s) {                                      // całe zestawy jako jedno pole, a reszta luzem
    const [kompl, luz] = komplety(s.szafki.filter((q) => UBIOR.opis(q))), l = grupy(luz);
    return [...kompl.map(zestawPole), ...l.filter((g) => !UBIOR.zbroja(g[0])).map((g) => pole('szafka', g[0].r, obRz(g[0]), SPRZET.opis(g[0]).nazwa, g.length > 1 ? g.length : '')), ...l.filter((g) => UBIOR.zbroja(g[0])).map((g) => pole('szafka', g[0].r, obRz(g[0]), SPRZET.opis(g[0]).nazwa, g.length > 1 ? g.length : '', g[0].u ? '<b class="ul"></b>' : '', 'duze'))];
  }
  const ladownia = (s) => Object.keys(MISJA.WZMOCNIENIA).filter((k) => s.schowek?.[k]).map((k) => pole('schowek', k, ik(IKONA_WZ[k]), duza(MISJA.WZMOCNIENIA[k][0]), s.schowek[k]));
  const siatka = (l) => `<div class="siatka">${l.join('')}</div>`;
  // Pod siatką puste pola tylko tyle, ile się mieści: okno kończy się tam, gdzie ma miejsce.
  function dopelnij(g) {
    const n = [...g.children].reduce((s, q) => s + (q.classList.contains('duze') ? 4 : 1), 0), rz = Math.ceil(n / 5), wid = g.scrollHeight > g.clientHeight + 2 ? rz : Math.max(rz, Math.floor((g.clientHeight + 6) / 73), document.body.classList.contains('waski') ? 2 : 3);
    g.insertAdjacentHTML('beforeend', '<i class="pole"></i>'.repeat(Math.max(0, wid * 5 - n)));
  }
  const przyciski = (l) => (l.filter(Boolean).length ? `<div class="przekaz">${l.filter(Boolean).join('')}</div>` : '');
  const TORBA = {
    plecak(p, s, stol, zEsk) {
      const tu = SPRZET.przyPlecaku(p), z = p.zdjety, gdzie = z === 'statek' ? 'w szafie na statku' : z ? `${Math.max(1, Math.round(Math.hypot(z[0] - gracz.x, z[1] - gracz.y)))} m stąd` : '';
      return przyciski([stol && guzik('naStatek', {}, 'Wszystko na statek', !tu || !p.rzeczy.some((q) => SPRZET.wPlecaku(p, q)) && !p.krysztaly.length && !Object.keys(MISJA.WZMOCNIENIA).some((k) => p[k]), 'guz maly', 'Rzeczy do szafek, kryształy do sejfu, skóry i płyty do ładowni'), stol && guzik('naladuj', {}, 'Naładuj magazynki', !doNaladowania(p), 'guz maly'),
        LADUNEK.mam() && guzik('oddajTorbe', {}, 'Przejmijcie ładunek', !zEsk.length || LADUNEK.torbaPusta(p), 'guz maly'), guzik('plecak3', {}, z ? 'Załóż plecak' : 'Zdejmij plecak', z && !tu, 'guz maly', z ? 'Plecak znów ciąży' : 'Plecak zostaje tu, a ty idziesz lżej')])
        + (tu ? siatka(plecak(p)) : `<div class="siatka pusto"><p>Plecak leży ${gdzie}. Podejdź do niego i załóż go (E).</p></div>`) + sakwa(p.krysztaly, (k, i, n) => pole('kr', i, kropka(k, n), duza(opisKr(k))), 'Sakwa');
    },
    szafka(p, s) {                                         // szafka nr: zamek, siatka 6 × 12, rzeczy na kratkach (szafki.js)
      const nr = st.obiekt.i, sf = SZAFKI.szafka(nr), wl = SZAFKI.wlasciciel(nr) || M().mg, imie = sf.kto ? sf.kto.imie || sf.kto.karta?.imie : '';
      const zamki = wl ? `<div class="zamek">${[['otwarta', 'Otwarta'], ['klucz', 'Na klucz'], ['szyfr', 'Na szyfr']].map(([z, n]) => guzik(z === 'szyfr' ? 'zamekSzyfr' : 'zamek', { z }, n, false, `guz maly${sf.zamek === z ? ' zl' : ''}`)).join('')}${st.szyfr ? `<input data-szyfr inputmode="numeric" maxlength="4" placeholder="4 cyfry" aria-label="Nowy szyfr">${guzik('zamek', { z: 'szyfr' }, 'Zamknij', false, 'guz maly zl')}` : ''}</div>` : '';
      if (!SZAFKI.moge(nr)) return sf.zamek === 'klucz' ? `<p class="cicho">Zamknięta na klucz. Otwiera ją tylko ${imie || 'właściciel'}.</p>` : `<p class="cicho">Zamknięta na szyfr.</p><div class="zamek"><input data-szyfr inputmode="numeric" maxlength="4" placeholder="szyfr" aria-label="Szyfr">${guzik('otworzSzafke', { n: nr }, 'Otwórz', false, 'guz maly zl')}</div>`;
      const K = SZAFKI.KOL, poz = (i, w = 1, h = 1) => `grid-area:${Math.floor(i / K) + 1} / ${i % K + 1} / span ${h} / span ${w}`, r = st.reka;
      const kratki = Array.from({ length: SZAFKI.KRATKI }, (_, i) => `<button type="button" class="kr" data-a="kratka" data-n="${nr}" data-i="${i}" style="${poz(i)}" aria-label="Kratka ${i + 1}"></button>`).join('');
      const rzeczy = SZAFKI.kafelki(nr).map((k) => { const q = k.l[0], u = SZAFKI.ubranie(q), z = UBIOR.opis(q)?.zestaw, wyb = r && r.l.includes(q);
        const obraz = u ? `${z ? ob(`${z}_gora`, 'gora') : ob('isb_napiersnik', 'napiersnik')}<em>${k.l.length}</em>` : SPRZET.czyMag(q) ? `${ik('magazynek')}${pasek(q)}` : `${obRz(q)}${q.mag ? pasek(q.mag) : ''}`;
        return `<button type="button" class="rz${wyb ? ' wyb' : ''}${k.h > k.w ? ' pion' : ''}" draggable="true" data-a="karta" data-t="${u ? 'pakunek' : 'szafka'}" data-v="${u ? `${nr}:${k.p}` : q.r}" style="${poz(k.p, k.w, k.h)}" title="${u ? `${z ? UBIOR.ZESTAWY[z].nazwa : UBIOR.ISB.nazwa}: ${k.l.length} ${k.l.length > 1 ? 'części' : 'część'}` : SPRZET.opis(q).nazwa}">${obraz}</button>`; }).join('');
      return zamki + `<div class="szaf${r ? ' trzyma' : ''}" data-n="${nr}">${kratki}${rzeczy}</div><p class="cicho">${r ? 'Kliknij kratkę, żeby tam położyć. Esc: puść.' : 'Kliknij rzecz, potem kratkę. Można też przeciągać.'}</p>`
        + (SZAFKI.wlasciciel(nr) ? `<label class="wlasny"><input type="checkbox" data-wlasny ${p.stroj.wlasny ? 'checked' : ''}> Pokazuj mój strój zamiast zbroi</label>` : '');
    },
    stojak(p, s) { return przyciski([guzik('naladuj', {}, 'Zużyte na stojak, pełne do broni', !doNaladowania(p), 'guz maly')]) + siatka(stojak(s)); },
    sejf(p, s) {                                          // kryształy: z sakwy (z lewej) do sejfu jednym przyciskiem albo po jednym z karty
      if (!s.schowek) return '<p class="cicho">Sejf ruszy po wykonaniu SQL 078 (schowek statku).</p>';
      return przyciski([guzik('naSejf', {}, p.krysztaly.length ? `Wszystkie kryształy z sakwy do sejfu (${p.krysztaly.length})` : 'Sakwa jest pusta', !p.krysztaly.length, 'guz maly zl')]) + '<p class="cicho">Pojedynczy: kliknij kryształ w sakwie, potem „Do sejfu”. Z sejfu: kliknij go tutaj, potem „Weź”.</p>' + sakwa(s.schowek?.krysztaly || [], (k, i, n) => pole('schowek', `${k.kolor}:${k.j}`, kropka(k, n), duza(opisKr(k))), 'Sejf').replace('class="sakwa"', 'class="sakwa pelna"'); },
    eskorta(p, s, stol, zEsk) { return przyciski([guzik('odbierzTorbe', {}, 'Odbierz kryształy i łupy', !zEsk.some((w) => { const c = LADUNEK.nosi(w); return !LADUNEK.torbaPusta(c) || c.medpakiety; }), 'guz maly'), !zEsk.length && '<small>Eskorta musi stać obok.</small>']) + siatka(eskorta()); },
  };
  // Miejsca na ciele: [klucz, odsunięcie od osi i y na komputerze w %, to samo na telefonie]. Boczne są parami.
  const POJ = { barki: 'Bark', ramiona: 'Ramię', przedramie: 'Przedramię', uda: 'Udo', kolana: 'Kolano', golenie: 'Goleń', buty: 'But' };      // jedno miejsce z pary
  const PARY = [['barki', 26.7, 15.5, 24, 13], ['ramiona', 32.5, 28.5, 30.8, 26.3], ['przedramie', 38.3, 41.5, 37.5, 39.7], ['uda', 29.2, 54.5, 27.9, 53], ['kolana', 25.8, 67.4, 25, 66.4], ['golenie', 25.8, 80.4, 25, 79.8], ['buty', 26.7, 93.3, 25, 92.8]];
  const SRODEK = [['glowa', 7, 7.5], ['gora', 35.3, 36.2], ['pas', 48.3, 49.6], ['spodnie', 61.2, 62.9]];
  function cialo(wz) {
    const p = M().postac, miejsce = (n, x, y, x2, y2) => { const c = CIALO.find((q) => q[0] === n); return guzik('karta', { t: 'cialo', v: n }, `${naMiejscu(n)}<span>${POJ[n] || c[1]}</span>`, false, `cz${UBIOR.nosi(p, n) || UBIOR.wlasne(p)[n] ? '' : ' wolne'}${st.karta?.t === 'cialo' && st.karta.v === n ? ' wyb' : ''}${wz && n === 'gora' ? ' moze' : ''}`, UBIOR.nosi(p, n) ? UBIOR.opis(UBIOR.nosi(p, n)).nazwa : UBIOR.wlasne(p)[n]?.[0] || duza(c[2] || c[1]), `--x:${x}%;--y:${y}%;--x2:${x2}%;--y2:${y2}%`); };
    const u = SPRZET.uchwyt(p), bron = (g, q, x, x2, nazwa) => guzik('karta', { t: 'uchwyt', v: g }, `${q ? ik(ikona(q)) : `<span class="cien">${ik(g === 'reka' ? 'pistolet' : 'noz')}</span>`}<span>${nazwa}</span>`, false, `cz bronz${q ? '' : ' wolne'}${st.karta?.t === 'uchwyt' && st.karta.v === g ? ' wyb' : ''}`, q ? `${nazwa}: ${SPRZET.opis(q).nazwa}` : nazwa, `--x:${x}%;--y:73.5%;--x2:${x2}%;--y2:73%`);
    return bron('reka', u.reka, 8, 8.5, 'Ręka') + bron('pas', u.pas, 92, 91.5, 'Przy pasie') + PARY.map((q) => [-1, 1].map((z) => miejsce(q[0], 50 + z * q[1], q[2], 50 + z * q[3], q[4])).join('')).join('') + SRODEK.map(([n, y, y2]) => miejsce(n, 50, y, 50, y2)).join('');
  }
  // Obiekt po prawej (PROJEKT.md 24): na statku szafka, ładowarka albo sejf, w terenie eskorta. Zwraca [tytuł, podpis, treść].
  function prawa(p, s, stol, zEsk) {
    const o = st.obiekt;
    if (stol && o?.t === 'ladowarka') return ['Ładowarka', `magazynków ${s.szafki.filter((q) => q.s).length} z ${SPRZET.STOJAK}`, TORBA.stojak(p, s)];
    if (stol && o?.t === 'sejf') return ['Sejf', 'wspólny dla załogi', TORBA.sejf(p, s)];
    if (stol) { const sf = SZAFKI.szafka(o.i), z = sf.kto; return [`Szafka ${o.i}`, `${z ? (SZAFKI.wlasciciel(o.i) ? 'twoja' : z.imie || z.karta?.imie) : 'wolna'}${sf.zamek === 'klucz' ? ', na klucz' : sf.zamek === 'szyfr' ? ', na szyfr' : ''}`, TORBA.szafka(p, s)]; }
    if (LADUNEK.mam()) return ['Eskorta', zEsk.length ? `obok ciebie: ${zEsk.length}` : 'nikogo obok', TORBA.eskorta(p, s, stol, zEsk)];
    return ['Obok ciebie', '', '<p class="cicho">Nic tu nie leży. Rzecz z plecaka zostawisz na ziemi przyciskiem „Zostaw” na jej karcie.</p>'];
  }
  // Z lewej zawsze ekwipunek gracza (plecak, sakwa), w środku postać, a karta wybranej rzeczy wyskakuje na dole postaci; z prawej oglądany obiekt.
  function pokaz() {
    const s = M(), p = s.postac, e = el('mPlecak'), otw = s.panel && p; e.hidden = !otw; el('misjaUI').classList.toggle('otwarte', !!otw); if (!otw) { st.karta = null; st.obiekt = null; e.dataset.ekran = ''; return; }
    if (s.ekran !== 'ekwipunek' && EKRANY.pokaz(e)) return; e.dataset.ekran = 'ekwipunek'; e.classList.remove('tablet');
    const stol = MISJA.przyPromie(); if (!stol) { st.obiekt = null; st.reka = null; } else if (!st.obiekt) st.obiekt = { t: 'szafka', i: SZAFKI.moja() }; if (stol) SZAFKI.porzadek(st.obiekt.t === 'szafka' ? st.obiekt.i : 0);
    const w = SPRZET.waga(p), u = SPRZET.udzwig(p), y = e.scrollTop, ys = [...e.querySelectorAll(':is(.siatka, .sakwa)')].map((q) => q.scrollTop), { wz } = wybrana(), zEsk = LADUNEK.mam() ? LADUNEK.obecni() : [];
    const k = karta(); if (!k) st.karta = null; const [tyt, podp, tresc] = prawa(p, s, stol, zEsk), ciezko = w > SPRZET.LEKKO, plotno = e.querySelector('.cialo canvas'), pola = SPRZET.zajete(p);
    e.innerHTML = `${EKRANY.droga(stol ? `${tyt}${podp && st.obiekt.t === 'szafka' ? ` · ${podp}` : ''}` : 'Ekwipunek')}
      <section class="sek ja" style="--x:10px;--y:65px;--w:400px;--h:608px"><header><h3>${p.imie}</h3><small>pas i plecak</small></header><p class="waga${ciezko ? ' ciezko' : ''}">${L(w)} / ${u} kg${ciezko ? ', idziesz wolniej' : ''}${p.zdjety ? ', plecak zdjęty' : `<span>miejsce ${pola} / ${SPRZET.POLA}</span>`}</p><div class="miara"><i style="width:${Math.min(100, w / u * 100)}%"></i><b style="left:${SPRZET.LEKKO / u * 100}%" title="Powyżej ${SPRZET.LEKKO} kg idziesz wolniej"></b></div>${TORBA.plecak(p, s, stol, zEsk)}</section>
      <section class="sek cialo" style="--x:420px;--y:65px;--w:600px;--h:608px"><canvas aria-label="Postać, przeciągnij, żeby obrócić"></canvas>${cialo(wz)}</section>
      ${k ? `<section class="sek karta wyskok" style="--x:432px;--y:318px;--w:576px;--h:343px"><header><h4>${k.tytul}</h4>${guzik('karta0', {}, '×', false, 'zamk', 'Zamknij kartę (Esc)')}</header><div class="kk"><div class="obraz">${k.obraz}</div><div class="gora">${k.gora}</div></div><div class="dol">${k.dol}</div><div class="akcje">${k.akcje}</div></section>` : ''}
      <section class="sek torba" style="--x:1030px;--y:65px;--w:400px;--h:608px"><header><h3>${tyt}</h3><small>${podp}</small></header>${tresc}</section>`;
    if (plotno) e.querySelector('.cialo canvas').replaceWith(plotno); e.scrollTop = y; e.querySelectorAll('.siatka:not(.pusto)').forEach(dopelnij); e.querySelectorAll(':is(.siatka, .sakwa)').forEach((q, i) => { q.scrollTop = ys[i] || 0; });
    przeciaganie(e);
    e.querySelector('[data-wlasny]')?.addEventListener('change', (w) => { UBIOR.wlasny(p, w.target.checked); st.karta = { t: 'cialo', v: 'gora' }; pokaz(); });
  }
  // Przeciąganie: rzecz z szafki albo z plecaka na kratkę szafki (miejsce liczone z położenia kursora nad siatką).
  function przeciaganie(e) {
    e.querySelectorAll('.szaf .rz, .ja .siatka [data-t="rzecz"]').forEach((b) => { b.draggable = true; b.addEventListener('dragstart', (w) => { st.reka = reka(b.dataset.t, b.dataset.v); if (!st.reka) { w.preventDefault(); return; } w.dataTransfer.setData('text/plain', b.dataset.v); w.dataTransfer.effectAllowed = 'move'; }); });
    const g = e.querySelector('.szaf'); if (!g) return;
    g.addEventListener('dragover', (w) => { if (st.reka) w.preventDefault(); });
    g.addEventListener('drop', (w) => { w.preventDefault(); const r = g.getBoundingClientRect(), x = Math.floor((w.clientX - r.left) / r.width * SZAFKI.KOL), y = Math.floor((w.clientY - r.top) / r.height * SZAFKI.WIER), l = st.reka?.l, d = l && SZAFKI.rozmiar(l[0]);
      if (!l || x < 0 || y < 0 || x >= SZAFKI.KOL || y >= SZAFKI.WIER) return; AKCJE.kratka({ n: g.dataset.n, i: Math.max(0, Math.min(y, SZAFKI.WIER - d[1])) * SZAFKI.KOL + Math.max(0, Math.min(x, SZAFKI.KOL - d[0])) }); });
  }
  // Czy jest co ładować albo wymieniać: zużyty magazynek w plecaku lub urządzenie, dla którego leży pełniejszy.
  const doNaladowania = (p) => p.rzeczy.some((q) => (SPRZET.czyMag(q) ? SPRZET.stopien(q) < 4 : SPRZET.opis(q).mag && SPRZET.opis(q).rodzaj !== 'ladowarka' && SPRZET.stopien(q.mag) < 4 && SPRZET.najlepszy(p, q)));
  const ciezko2 = (w) => MISJA.zapis(w === 'statek' ? 'Zbroję zakładasz i zdejmujesz na statku.' : 'Nie uniesiesz więcej.', 'zle');
  const rzecz = (d) => M().postac.rzeczy.find((q) => q.r === Number(d.r)), koniec = () => { M().wybrany = null; pokaz(); };
  // Rzecz „w ręku” do położenia na kratce: z szafki (jedna albo pakunek ubioru) albo z plecaka, gdy statek jest obok.
  function reka(t, v) {
    const s = M(), p = s.postac; if (!MISJA.przyPromie()) return null;
    if (t === 'szafka') { const q = s.szafki.find((w) => w.r === Number(v) && !w.s && w.sz); return q ? { l: [q] } : null; }
    if (t === 'pakunek') { const [nr, kr] = String(v).split(':').map(Number), l = s.szafki.filter((q) => !q.s && q.sz === nr && q.p === kr && UBIOR.opis(q)); return l.length ? { l } : null; }
    if (t === 'rzecz') { const q = p.rzeczy.find((w) => w.r === Number(v)); return q && SPRZET.wPlecaku(p, q) && SPRZET.przyPlecaku(p) ? { l: [q] } : null; }
    return null;
  }
  function wybierz(t, v) {                                 // karta rzeczy; kryształ, magazynek i wzmocnienie trafiają też „do ręki”, do wskazania miejsca
    const s = M(), q = t === 'rzecz' && s.postac.rzeczy.find((w) => w.r === Number(v)); st.karta = { t, v }; st.reka = reka(t, v);
    if (t === 'kr') s.wybrany = { typ: 'kr', i: Number(v) }; else if (t === 'wz') s.wybrany = { typ: 'wz', k: v }; else if (q && SPRZET.czyMag(q)) s.wybrany = { typ: 'mag', r: q.r }; else if (t !== 'rzecz') s.wybrany = null; pokaz();
  }
  const AKCJE = {
    ubierz(d) { const p = M().postac, q = [...p.rzeczy, ...M().szafki].find((w) => w.r === Number(d.r)); if (!q || !UBIOR.opis(q)) return; const m = UBIOR.opis(q).miejsce; const w = UBIOR.ubierz(p, [q]); if (w === true) MISJA.dzwiek('tep'); else ciezko2(w); st.karta = { t: 'cialo', v: m }; koniec(); },
    zdejmij(d) { const w = UBIOR.zdejmij(M().postac, [d.m]); if (w !== true) ciezko2(w); koniec(); },
    zalozZestaw(d) { const p = M().postac; const w = UBIOR.ubierz(p, UBIOR.doZalozenia(p, d.z)); if (w === true) { MISJA.dzwiek('tep'); MISJA.zapis(`${UBIOR.ZESTAWY[d.z].nazwa}: ${UBIOR.ile(p, d.z)} z 11 części na sobie.`, 'dobre'); } else ciezko2(w); koniec(); },
    zdejmijZestaw(d) { const p = M().postac, c = UBIOR.czesci(p); const w = UBIOR.zdejmij(p, Object.keys(c).filter((m) => c[m] === d.z)); if (w !== true) ciezko2(w); st.karta = { t: 'cialo', v: 'gora' }; koniec(); },
    zalozIsb() { const p = M().postac, c = Object.keys(UBIOR.czesci(p)); let w = UBIOR.zdejmij(p, c); if (w === true) w = UBIOR.ubierz(p, UBIOR.doZalozenia(p, 'isb')); if (w === true) MISJA.dzwiek('tep'); else ciezko2(w); koniec(); },
    zdejmijIsb() { const p = M().postac, w = UBIOR.zdejmij(p, UBIOR.osobne(p).filter(UBIOR.zbroja).map((q) => UBIOR.opis(q).miejsce)); if (w !== true) ciezko2(w); st.karta = { t: 'cialo', v: 'gora' }; koniec(); },
    zdejmijWszystko() { const p = M().postac, w = UBIOR.zdejmij(p, Object.keys(UBIOR.MIEJSCA)); if (w !== true) ciezko2(w); st.karta = { t: 'cialo', v: 'gora' }; koniec(); },
    chwyc(d) { const p = M().postac, q = Number(d.r) ? rzecz(d) : null; if (SPRZET.chwyc(p, d.g, q)) { MISJA.dzwiek('tep'); st.karta = { t: 'uchwyt', v: d.g }; } koniec(); },
    naStatek() { const n = SPRZET.naStatek(M().postac); MISJA.zapis(n ? 'Plecak rozładowany: rzeczy, skóry i płyty w szafce, kryształy w sejfie.' : 'Nie ma czego przenieść.', n ? 'dobre' : ''); if (n) MISJA.dzwiek('tep'); st.karta = null; koniec(); },
    plecak3() { const p = M().postac, z = !p.zdjety; if (SPRZET.zdejmijPlecak(p, z)) { MISJA.dzwiek('tep'); MISJA.zapis(z ? (MISJA.przyPromie() ? 'Plecak leży w szafie na statku.' : 'Plecak leży na ziemi. Wrócisz po niego.') : 'Plecak znów na plecach.'); } else ciezko2(); st.karta = null; koniec(); },
    wymienMag(d) { const q = rzecz(d), t = q && SPRZET.wymien(M().postac, q); if (t) { MISJA.zapis(t, 'dobre'); MISJA.dzwiek('tep'); } koniec(); },
    doLadowarki(d) { const q = rzecz(d); if (q) MISJA.zapis(SPRZET.doLadowarki(M().postac, q) ? 'Magazynek ładuje się w ładowarce słonecznej.' : 'W ładowarce jest już zużyty magazynek.'); koniec(); },
    naladuj() { const n = SPRZET.naladujWszystko(M().postac); if (n) { MISJA.zapis('Broń i urządzenia mają najpełniejsze magazynki, zużyte ładują się na stojaku.', 'dobre'); MISJA.dzwiek('tep'); } else MISJA.zapis('Stojak jest pełny.', 'zle'); st.karta = null; koniec(); },
    schowajLupy() { const p = M().postac; let n = 0; for (const k of Object.keys(MISJA.WZMOCNIENIA)) if (p[k] && SPRZET.schowek(p, k, p[k])) n++; if (n) MISJA.zapis('Skóry i płyty leżą w szafce statku.', 'dobre'); st.karta = null; koniec(); },
    naSejf() { const p = M().postac; let n = 0; while (p.krysztaly.length && SPRZET.schowek(p, 'krysztal', 1, p.krysztaly[0])) n++; MISJA.zapis(n ? `W sejfie: ${n} ${n === 1 ? 'kryształ' : n < 5 ? 'kryształy' : 'kryształów'} więcej.` : 'Nie udało się nic włożyć.', n ? 'dobre' : 'zle'); if (n) MISJA.dzwiek('tep'); st.karta = null; koniec(); },
    schowaj(d) { const p = M().postac; if (d.k === 'krysztal') SPRZET.schowek(p, 'krysztal', 1, p.krysztaly[Number(d.i)]); else SPRZET.schowek(p, d.k, p[d.k]); st.karta = null; koniec(); },
    zeSchowka(d) { const p = M().postac, [kolor, j] = d.k.split(':'); if (!(j ? SPRZET.schowek(p, 'krysztal', -1, { kolor, j: Number(j) }) : SPRZET.schowek(p, d.k, -Number(d.n)))) ciezko2(); koniec(); },
    oddajTorbe() { const n = LADUNEK.oddaj(), zostalo = !LADUNEK.torbaPusta(M().postac); MISJA.zapis(n ? (zostalo ? 'Eskorta wzięła, ile mogła. Reszta zostaje u ciebie.' : 'Eskorta przejęła twój ładunek.') : 'Eskorta nie uniesie więcej.', n ? 'dobre' : 'zle'); st.karta = null; koniec(); },
    odbierzTorbe() { if (LADUNEK.odbierz()) MISJA.zapis('Odbierasz ładunek od eskorty.', 'dobre'); st.karta = null; koniec(); },
    oddajRzecz(d) { if (!LADUNEK.rzecz(Number(d.r))) MISJA.zapis('Nikt z eskorty tego nie uniesie.', 'zle'); st.karta = null; koniec(); },
    odbierzRzecz(d) { LADUNEK.wez(Number(d.r)); st.karta = null; koniec(); },
    kratka(d) { const r = st.reka; if (!r) return; if (SZAFKI.poloz(r.l, Number(d.n), Number(d.i))) { MISJA.dzwiek('tep'); st.reka = null; st.karta = null; M().wybrany = null; } else MISJA.zapis('Tu się nie zmieści.', 'zle'); pokaz(); },
    obroc(d) { const q = M().szafki.find((w) => w.r === Number(d.r)); if (q && !SZAFKI.obroc(q)) MISJA.zapis('Obok nie ma miejsca.', 'zle'); pokaz(); },
    zamekSzyfr() { st.szyfr = !st.szyfr; pokaz(); },
    zamek(d) { const nr = st.obiekt?.i, s = d.z === 'szyfr' ? el('mPlecak').querySelector('[data-szyfr]')?.value || '' : ''; if (d.z === 'szyfr' && !/^\d{4}$/.test(s)) { MISJA.zapis('Szyfr to 4 cyfry.', 'zle'); return; } if (nr && SZAFKI.zamek(nr, d.z, s)) { st.szyfr = false; MISJA.zapis(d.z === 'otwarta' ? 'Szafka otwarta dla wszystkich.' : d.z === 'klucz' ? 'Szafka zamknięta na klucz.' : `Szafka zamknięta na szyfr ${s}.`, 'dobre'); } pokaz(); },
    otworzSzafke(d) { const s = el('mPlecak').querySelector('[data-szyfr]')?.value || ''; if (!/^\d{4}$/.test(s)) { MISJA.zapis('Szyfr to 4 cyfry.', 'zle'); return; } SZAFKI.otworz(Number(d.n), s); pokaz(); },
    karta: (d) => wybierz(d.t, d.v), karta0() { st.karta = null; st.reka = null; M().wybrany = null; pokaz(); },
    gn(d) { const q = rzecz(d), { kr } = wybrana(); if (!q || (kr && !WALKA.dziala(kr, SPRZET.opis(q).rodzaj))) return; SPRZET.osadz(M().postac, q, Number(d.i), kr ? M().wybrany.i : -1); if (kr) MISJA.dzwiek('krysztal'); koniec(); },
    mag(d) { const q = rzecz(d), { mag } = wybrana(); if (!q || (mag && !SPRZET.pasuje(q, mag))) return; SPRZET.magazynek(M().postac, q, mag || null, false); st.karta = { t: 'rzecz', v: q.r }; MISJA.dzwiek('tep'); koniec(); },
    wez(d) {                                               // kolejna taka sama rzecz tylko z tej samej szafki; inaczej karta wziętej. Gdy się nie da, gra mówi dlaczego
      const l = M().szafki, q = l.find((w) => w.r === Number(d.r)), p = M().postac; if (!q) { koniec(); return; }
      const czemu = !MISJA.przyPromie() ? 'Szafki są na statku.' : !SZAFKI.dostepna(q) ? 'Ta szafka jest zamknięta.' : p.zdjety ? 'Najpierw załóż plecak.' : !SPRZET.zmiesci(p, q) ? 'Nie uniesiesz więcej albo brak miejsca w plecaku.' : '';
      if (czemu) { MISJA.zapis(czemu, 'zle'); koniec(); return; }
      const naStojaku = q.s, sz = q.sz; if (SPRZET.wez(p, q, l)) { st.reka = null; MISJA.dzwiek?.('tep'); const n = l.find((w) => w.t === q.t && !w.s === !naStojaku && w.sz === sz); st.karta = n ? { t: 'szafka', v: n.r } : { t: 'rzecz', v: q.r }; } koniec();
    },
    odloz(d) { const q = rzecz(d); if (q && SPRZET.odloz(M().postac, q, MISJA.przyPromie() ? 'szafka' : 'ziemia') && MISJA.przyPromie()) SZAFKI.odlozone(q); st.reka = null; koniec(); },
    stojak() { const { mag } = wybrana(); if (mag && MISJA.przyPromie()) SPRZET.odloz(M().postac, mag, 'stojak'); koniec(); },
    opatrzSie() { MISJA.AKCJE.zamknij({}); MISJA.AKCJE.lecz({}); },
    apteczka() { const s = M(); if (!MISJA.przyPromie() || !s.medpakiety || s.postac.medpakiety >= 3) return; s.medpakiety--; s.postac.medpakiety++; ZAPIS.zdarzenie('apteczka', { x: gracz.x, y: gracz.y }); pokaz(); },
    pa(d) { const s = M(), p = s.postac, { wz } = wybrana(), i = Number(d.i); if (!wz || i < 0 || p.pancerz[i] || !MISJA.przyPromie() || SPRZET.materialu(p, wz) < MISJA.WZMOCNIENIA[wz][2]) return; SPRZET.zuzyjMaterial(p, wz, MISJA.WZMOCNIENIA[wz][2]); p.pancerz[i] = wz; ZAPIS.zdarzenie('pancerz', { k: wz, i, x: gracz.x, y: gracz.y }); st.karta = { t: 'cialo', v: 'gora' }; koniec(); },
    racje() { const s = M(), { kr } = wybrana(); if (!kr || !MISJA.przyPromie()) return; s.postac.krysztaly.splice(s.wybrany.i, 1); s.jedzenie += kr.j * 2; ZAPIS.zdarzenie('racje', { kr: { kolor: kr.kolor, j: kr.j }, x: gracz.x, y: gracz.y }); MISJA.mow(`No, wreszcie. Racji jest teraz ${s.jedzenie}.`); st.karta = null; koniec(); },
  };
  // Skala pulpitu i okna: układ 1440 × 823 (połowa strefy wspólnej schematów), na cały ekran. Na wąskim ekranie układ z css/misja.css.
  function miara() {
    const w = innerWidth, h = innerHeight, s = Math.min(1.6, (w - 12) / 1440, (h - 12) / 823), r = document.documentElement.style; document.body.classList.toggle('waski', w < 820 || h < 480);
    r.setProperty('--s', s.toFixed(4));
  }
  addEventListener('resize', miara); miara();
  return { UI, opisKr, obiekt(o) { st.obiekt = o; st.karta = null; }, zamknijKarte() { if (!st.karta && !st.reka) return false; st.karta = null; st.reka = null; M().wybrany = null; pokaz(); return true; }, pokaz, wybierz, pasek, kropka, ik, ikona, obRz, PARY, SRODEK, CIALO, AKCJE, karta: () => st.karta,
    podglad: () => (M().ekran === 'ekwipunek' && st.karta?.t === 'zestaw' ? UBIOR.pelny(st.karta.v) : undefined) };      // strój do pokazania na postaci w oknie
})();
