'use strict';
// Okno ekwipunku wyprawy (klawisz I), a przy statku także szafki, stojak do ładowania i stół (narzedzia/misje/PROJEKT.md 7, 8 i 14).
// Wybiera się rzecz z plecaka (kryształ, magazynek, wzmocnienie), a potem miejsce dla niej. Zmiany robi SPRZET.
globalThis.PANEL = (() => {
  const el = (id) => document.getElementById(id), M = () => MISJA.stan, L = (v) => v.toFixed(1).replace('.', ',');
  const kropka = (k) => (k ? `<i class="kr" style="--k:${MISJA.bar(WALKA.KOLORY[k.kolor].kol)}"></i>` : '<i class="kr pusty"></i>');
  const opisKr = (k) => `${WALKA.KOLORY[k.kolor].nazwa} ${WALKA.JAKOSC[k.j]}`;
  // Pasek magazynka w czterech stopniach, bez liczby strzałów.
  const pasek = (m) => { const n = SPRZET.stopien(m); return `<i class="mag${m ? '' : ' brak'}" title="${m ? ['pusty', 'resztka', 'połowa', 'ponad połowa', 'pełny'][n] : 'bez magazynka'}">${[1, 2, 3, 4].map((i) => `<b${i <= n ? ' class="p"' : ''}></b>`).join('')}</i>`; };
  const krotko = (q) => SPRZET.opis(q).nazwa.replace('Magazynek pistoletowy ', '').replace('Magazynek karabinowy ', 'karabin ');
  const guzik = (a, dane, tresc, wyl, kl = '') => `<button type="button" data-a="${a}" ${Object.entries(dane).map(([k, v]) => `data-${k}="${v}"`).join(' ')} class="${kl}" ${wyl ? 'disabled' : ''}>${tresc}</button>`;
  const wybrana = () => { const w = M().wybrany, p = M().postac; return { kr: w?.typ === 'kr' ? p.krysztaly[w.i] : null, wz: w?.typ === 'wz' ? w.k : null, mag: w?.typ === 'mag' ? p.rzeczy.find((q) => q.r === w.r) : null }; };

  function urzadzenie(q) {                                 // jedna rzecz: opis, magazynek, gniazda i odłożenie
    const p = M().postac, o = SPRZET.opis(q), { kr, mag } = wybrana(), gdzie = o.rodzaj, u = gdzie === 'bron' ? WALKA.uzbrojona(q) : null, naStatku = MISJA.przyPromie();
    const opis = u ? `obrażenia ${u.obr + (u.zKrzepy ? p.cechy.krzepa : 0)}, kryt ${u.kryt}, co ${L(u.tempo)} s, do ${Math.round(u.zasieg)} m` : { lornetka: `powiększenie ×${MISJA.razy()}`, skaner: 'zasięg 600 m', wydobywak: 'szybko i bez uszkodzeń', ladowarka: 'jeden magazynek na 4 h słońca, nie w lesie' }[gdzie];
    const pasuje = mag && SPRZET.pasuje(q, mag), linia = o.mag ? guzik('mag', { r: q.r }, `${pasek(q.mag)}<span>${mag ? (pasuje ? 'Włóż wybrany magazynek' : 'nie pasuje') : q.mag ? `${krotko(q.mag)}: wyjmij` : 'bez magazynka'}</span>`, mag ? !pasuje : !q.mag || !!kr, `gn${pasuje ? ' moze' : ''}`) : '';
    const gniazda = (q.k || []).map((k, i) => { const dz = kr && WALKA.dziala(kr, gdzie); return guzik('gn', { r: q.r, i }, `${kropka(k)}<span>${kr ? dz || 'bez działania' : k ? `${opisKr(k)}: ${WALKA.dziala(k, gdzie)}` : 'wolne gniazdo'}</span>`, kr ? !dz : !k || !!mag, `gn${kr && dz ? ' moze' : ''}`); }).join('');
    return `<div class="sp"><h4>${o.nazwa}<small>${opis}</small>${guzik('odloz', { r: q.r }, naStatku ? 'Do szafki' : 'Zostaw', false, 'maly')}</h4>${linia}${gniazda}</div>`;
  }
  function szafki() {                                      // statek: co wisi na ścianach, stojak, opatrunek i stół
    const s = M(), p = s.postac, grupy = new Map(), { kr, mag } = wybrana();
    for (const q of s.szafki) if (!q.s) { const kl = `${q.t}|${SPRZET.czyMag(q) ? SPRZET.stopien(q) : `${q.mag ? SPRZET.stopien(q.mag) : 'x'}|${(q.k || []).map((k) => (k ? k.kolor + k.j : 0)).join()}`}`; if (!grupy.has(kl)) grupy.set(kl, []); grupy.get(kl).push(q); }
    const kolej = Object.keys(SPRZET.RZECZY), l = [...grupy.values()].sort((a, b) => kolej.indexOf(a[0].t) - kolej.indexOf(b[0].t) || SPRZET.stopien(b[0].mag || b[0]) - SPRZET.stopien(a[0].mag || a[0]));
    const st = s.szafki.filter((q) => q.s);
    return `<h5>Szafki na statku</h5><div class="torba dwie">${l.map((g) => { const q = g[0], o = SPRZET.opis(q); return guzik('wez', { r: q.r }, `${o.poj ? pasek(q) : o.mag ? pasek(q.mag) : ''}<span>${o.nazwa} × ${g.length}<small>${L(SPRZET.wagaRzeczy(q))} kg</small></span>${(q.k || []).filter(Boolean).map(kropka).join('')}`, !SPRZET.zmiesci(p, q)); }).join('') || '<p class="op">Puste.</p>'}
      ${guzik('apteczka', {}, `<span>Medpakiet × ${s.medpakiety}<small>${p.medpakiety >= 3 ? 'masz już trzy' : 'do trzech w plecaku'}</small></span>`, !s.medpakiety || p.medpakiety >= 3)}</div>
      <h5>Stojak do ładowania</h5><div class="torba dwie">${st.map((q) => guzik('wez', { r: q.r }, `${pasek(q)}<span>${krotko(q)}<small>${SPRZET.stopien(q) >= 4 && SPRZET.energia(q) >= SPRZET.opis(q).poj ? 'naładowany' : `jeszcze ${Math.ceil((1 - SPRZET.energia(q) / SPRZET.opis(q).poj) * SPRZET.opis(q).h * 60)} min`}</small></span>`)).join('')}
      ${st.length < SPRZET.STOJAK ? guzik('stojak', {}, `<span>${mag ? 'Włóż tu wybrany magazynek' : 'Wolne miejsce: wybierz magazynek z plecaka'}<small>wolnych miejsc: ${SPRZET.STOJAK - st.length}</small></span>`, !mag, mag ? 'moze' : '') : ''}</div>
      <h5>Kurier</h5><div class="torba dwie">${guzik('opatrz', {}, `<span>${s.jedzenie > 0 ? 'Opatrz rany' : 'Opatrz rany do połowy'}<small>${s.jedzenie > 0 ? `zużywa rację, zostało: ${s.jedzenie}` : 'racje się skończyły'}</small></span>`, !p.rany && !p.krytyczne)}
      ${guzik('racje', {}, `<span>Oddaj wybrany kryształ za racje<small>${kr ? `${opisKr(kr)}: ${kr.j * 2} racje` : 'najpierw wybierz kryształ'}</small></span>`, !kr, kr ? 'moze' : '')}
      ${guzik('odlec', {}, '<span>Leć w inne miejsce<small>statek startuje, a kto przy nim stoi, leci z tobą</small></span>')}
      ${guzik('zostaje', {}, '<span>Zostaję na dziko<small>kurier odlatuje, ty rozbijasz obóz</small></span>')}</div>`;
  }
  function pokaz() {
    const s = M(), p = s.postac, e = el('mPlecak'); e.hidden = !s.panel || !p; if (e.hidden) return; const { kr, wz, mag } = wybrana(), stol = MISJA.przyPromie(), y = e.scrollTop, W = MISJA.WZMOCNIENIA, w = s.wybrany;
    const mags = p.rzeczy.filter(SPRZET.czyMag), co = kr ? 'Wskaż gniazdo dla kryształu.' : mag ? `Wskaż urządzenie dla magazynka${stol ? ' albo stojak' : ''}.` : wz ? 'Wskaż miejsce na pancerzu.' : '';
    e.innerHTML = `<div class="gl"><h3>${p.imie}</h3><button type="button" data-a="zamknij" aria-label="Zamknij">×</button></div>
      <p class="op">Próg ran ${MISJA.prog()}, pancerz pochłania ${MISJA.wyparowanie()}. Plecak ${L(SPRZET.waga(p))} z ${SPRZET.udzwig(p)} kg${SPRZET.waga(p) > SPRZET.LEKKO ? ', spowalnia' : ''}. ${co ? `<b>${co}</b>` : ''}</p>
      ${stol ? szafki() : ''}
      <div class="kol"><div><h5>Magazynki w plecaku</h5><div class="torba">${mags.map((q) => `<div class="para">${guzik('wybmag', { r: q.r }, `${pasek(q)}<span>${krotko(q)}</span>`, false, mag === q ? 'wyb' : '')}${guzik('odloz', { r: q.r }, stol ? 'Do szafki' : 'Zostaw', false, 'maly')}</div>`).join('') || '<p class="op">Brak zapasowych.</p>'}</div>
      <h5>Kryształy</h5><div class="torba">${p.krysztaly.map((k, i) => guzik('kr', { i }, `${kropka(k)}<span>${opisKr(k)}</span>`, false, w?.typ === 'kr' && w.i === i ? 'wyb' : '')).join('') || '<p class="op">Brak. Skanuj (R) i szukaj sygnatur.</p>'}</div>
      <h5>Zdobycze</h5><div class="torba">${Object.entries(W).map(([k, [n, d, ile]]) => guzik('wz', { k }, `<span>${n} × ${p[k]}<small>${ile > 1 ? 'dwie sztuki: ' : ''}${d}</small></span>`, p[k] < ile || !stol, wz === k ? 'wyb' : '')).join('')}</div>${stol ? '' : '<p class="op">Pancerz wzmocnisz na statku, przy stole warsztatowym.</p>'}</div>
      <div><h5>Sprzęt</h5>${p.rzeczy.filter((q) => !SPRZET.czyMag(q)).map(urzadzenie).join('') || '<p class="op">Nic. Weź broń z szafki na statku.</p>'}
      <div class="sp"><h4>Ciężkie ubranie<small>dwa miejsca na wzmocnienia</small></h4>${p.pancerz.map((k, i) => guzik('pa', { i }, `<span>${k ? `${W[k][0]}: ${W[k][1]}` : 'wolne miejsce'}</span>`, !wz || !!k, `gn${wz && !k ? ' moze' : ''}`)).join('')}</div></div></div>`;
    e.scrollTop = y;
  }
  const rzecz = (d) => M().postac.rzeczy.find((q) => q.r === Number(d.r)), koniec = () => { M().wybrany = null; pokaz(); }, wyb = (w, ten) => { M().wybrany = ten ? null : w; pokaz(); };
  const AKCJE = {
    kr: (d) => wyb({ typ: 'kr', i: Number(d.i) }, M().wybrany?.typ === 'kr' && M().wybrany.i === Number(d.i)),
    wz: (d) => wyb({ typ: 'wz', k: d.k }, M().wybrany?.k === d.k),
    wybmag: (d) => wyb({ typ: 'mag', r: Number(d.r) }, M().wybrany?.r === Number(d.r)),
    gn(d) { const q = rzecz(d), { kr } = wybrana(); if (!q || (kr && !WALKA.dziala(kr, SPRZET.opis(q).rodzaj))) return; SPRZET.osadz(M().postac, q, Number(d.i), kr ? M().wybrany.i : -1); if (kr) MISJA.dzwiek('krysztal'); koniec(); },
    mag(d) { const q = rzecz(d), { mag } = wybrana(); if (!q || (mag && !SPRZET.pasuje(q, mag))) return; SPRZET.magazynek(M().postac, q, mag || null, false); MISJA.dzwiek('tep'); koniec(); },
    wez(d) { const l = M().szafki, q = l.find((w) => w.r === Number(d.r)); if (q && MISJA.przyPromie()) SPRZET.wez(M().postac, q, l); koniec(); },
    odloz(d) { const q = rzecz(d); if (q) SPRZET.odloz(M().postac, q, MISJA.przyPromie() ? 'szafka' : 'ziemia'); koniec(); },
    stojak() { const { mag } = wybrana(); if (mag && MISJA.przyPromie()) SPRZET.odloz(M().postac, mag, 'stojak'); koniec(); },
    apteczka() { const s = M(); if (!MISJA.przyPromie() || !s.medpakiety || s.postac.medpakiety >= 3) return; s.medpakiety--; s.postac.medpakiety++; ZAPIS.zdarzenie('apteczka', { x: gracz.x, y: gracz.y }); pokaz(); },
    pa(d) { const s = M(), p = s.postac, { wz } = wybrana(), i = Number(d.i); if (!wz || p.pancerz[i] || !MISJA.przyPromie() || p[wz] < MISJA.WZMOCNIENIA[wz][2]) return; p[wz] -= MISJA.WZMOCNIENIA[wz][2]; p.pancerz[i] = wz; ZAPIS.zdarzenie('pancerz', { k: wz, i, x: gracz.x, y: gracz.y }); koniec(); },
    racje() { const s = M(), { kr } = wybrana(); if (!kr || !MISJA.przyPromie()) return; s.postac.krysztaly.splice(s.wybrany.i, 1); s.jedzenie += kr.j * 2; ZAPIS.zdarzenie('racje', { kr: { kolor: kr.kolor, j: kr.j }, x: gracz.x, y: gracz.y }); MISJA.mow(`No, wreszcie. Racji jest teraz ${s.jedzenie}.`); koniec(); },
  };
  return { pokaz, pasek, kropka, AKCJE };
})();
