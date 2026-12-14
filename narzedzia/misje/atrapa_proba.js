// Atrapa api/wyprawy.php do testu klienta: te same zasady zdarzeń, stan w localStorage.
(() => {
  const K = 'atrapa-wypraw', R = SPRZET.RZECZY; let B = JSON.parse(localStorage.getItem(K) || 'null') || { w: { id: 1, zmiana: 1, jedzenie: 6, medpakiety: 12, zloza: {} }, p: [], r: [], mg: true };
  window.BAZA = B; window.LOGA = []; window.awaria = 0; const zachowaj = () => localStorage.setItem(K, JSON.stringify(B)), kop = (x) => JSON.parse(JSON.stringify(x)), PUSTY = () => ({ medpakiety: 0, krysztaly: [], skoraD: 0, skoraR: 0, plyty: 0, pancerz: [0, 0], stroj: [] });
  const odm = (t, k = 400) => { throw { t, k }; }, rz = (q) => ({ r: q.r, t: q.t, ...(q.e != null ? { e: q.e } : {}), ...(q.k ? { k: q.k } : {}), ...(q.m === 'stojak' ? { s: 1 } : {}), ...(q.m === 'ziemia' ? { mx: q.x, my: q.y } : {}), ...(B.r.find((m) => m.w === q.r) ? { mag: rz(B.r.find((m) => m.w === q.r)) } : {}) });
  const gdzie = (f) => B.r.filter((q) => !q.w && f(q)).map(rz), osoba = (p) => ({ id: p.id, imie: p.karta.imie, karta: p.karta, wyglad: p.wyglad, rany: p.rany, krytyczne: p.krytyczne, plecak: p.plecak, rzeczy: gdzie((q) => q.p === p.id), ...(p.x == null ? {} : { mx: p.x, my: p.y }) });
  const swiat = () => ({ schowek: B.w.schowek ||= { skoraD: 0, skoraR: 0, plyty: 0, krysztaly: [] }, w: B.w.zmiana, orbita: !!B.w.orbita, sx: B.w.x, sy: B.w.y, przes: B.w.przes, jedzenie: B.w.jedzenie, medpakiety: B.w.medpakiety, zloza: Object.entries(B.w.zloza), ciala: B.p.filter((p) => p.stan === 'martwa').map(osoba), ekipa: B.p.filter((p) => p.stan === 'zywa').map((p) => ({ id: p.id, imie: p.karta.imie, kompan: !p.login, karta: p.karta, wyglad: p.wyglad, ...(!p.login && p.wyglad.gora === 'szturmowiec' ? { plecak: p.plecak, rzeczy: gdzie((q) => q.p === p.id) } : {}) })), szafki: gdzie((q) => q.m === 'szafka' || q.m === 'stojak'), ziemia: gdzie((q) => q.m === 'ziemia') });
  const naWage = (p) => SPRZET.waga({ ...p.plecak, stroj: { ...p.plecak.stroj }, rzeczy: gdzie((x) => x.p === p.id) }) <= 35 + 3 * (p.karta.cechy.krzepa - 2) + 0.01;
  const moja = () => B.p.find((p) => p.login && p.stan === 'zywa'), przenies = (q, m, p) => { for (const x of B.r) if (x === q || x.w === q.r) { x.m = m; x.p = p || 0; } };
  const wydaj = (p) => { const b = B.r.find((q) => q.m === 'szafka' && q.t.startsWith('pistolet')); for (const q of [b, B.r.find((q) => q.m === 'szafka' && !q.w && q.t === R[b.t].mag), B.r.find((q) => q.m === 'szafka' && q.t === 'wibronoz')]) if (q) przenies(q, 'postac', p.id); B.w.medpakiety--; p.plecak.medpakiety++; };
  const przydzial = (p) => { if (!p || p.plecak.przydzial || !UBIOR.maIsb(p)) return; p.plecak.przydzial = 1; for (const t of Object.keys(UBIOR.OSOBNE)) B.r.push({ r: Math.max(0, ...B.r.map((q) => q.r)) + 1, t, m: 'postac', p: p.id, w: 0 }); };
  const wejscie = () => { const p = moja(); przydzial(p); const o = { wyprawa: { id: 1, tytul: 'Próba', ziarno: B.w.ziarno, lx: B.w.x, ly: B.w.y, przes: B.w.przes }, mg: !window.GRACZ, przylot: !window.BEZ_PRZYLOTU, swiat: swiat() }; if (p) { p.zeton = String(Math.random()); Object.assign(o, { postac: osoba(p), zeton: p.zeton, ostatnie: p.ostatnie }); } return o; };
  const zTorby = (s, k) => { const i = s.krysztaly.findIndex((q) => q.kolor === k.kolor && q.j === k.j); if (i < 0) return false; s.krysztaly.splice(i, 1); return true; };
  function zd(p, typ, d) {
    const s = p.plecak, q = B.r.find((x) => x.r === d.r), moj = (x) => x && x.p === p.id; if (d.x != null) { p.x = d.x; p.y = d.y; } const st = p.x == null || Math.hypot(p.x - B.w.x, p.y - B.w.y) < 30;
    switch (typ) {
      case 'energia': for (const [r, e] of d.e) { const m = B.r.find((x) => x.r === r); if (moj(m)) m.e = Math.min(m.e, e); } return true;
      case 'wydobycie': { const z = MISJA.zlozaWokol(d.x, d.y, 8).find((x) => x.kl === d.kl) || { kolor: 'zielony' }; B.w.zloza[d.kl] = (B.w.zloza[d.kl] || 0) + 1; if (d.j > 0) s.krysztaly.push({ kolor: z.kolor, j: d.j }); B.w.zmiana++; return true; }
      case 'skora': if (d.co) s[d.co]++; if (d.plyta) s.plyty++; return true;
      case 'medpakiet': return s.medpakiety-- > 0;
      case 'magazynek': { if (!moj(q)) return false; const m = B.r.find((x) => x.r === d.m); if (d.m && (!moj(m) || m.w)) return false; for (const x of B.r) if (x.w === q.r) { x.w = 0; if (d.z) { przenies(x, 'ziemia'); x.x = p.x; x.y = p.y; B.w.zmiana++; } } if (m) m.w = q.r; return true; }
      case 'wez': { if (!q || q.w || moj(q) || q.zajete) return false; const c = q.m === 'postac' ? q.p : 0; przenies(q, 'postac', p.id); if (c) pusta(c); B.w.zmiana++; return true; }
      case 'odloz': if (!moj(q) || (d.gdzie !== 'ziemia' && !st)) return false; { const u = UBIOR.opis(q); for (const m of u?.miejsca || []) if (s.stroj?.[m] === q.r) delete s.stroj[m]; } przenies(q, d.gdzie); if (d.gdzie === 'ziemia') { q.x = p.x; q.y = p.y; } B.w.zmiana++; return true;
      case 'osadz': if (!moj(q) || (d.kr && !zTorby(s, d.kr))) return false; if (q.k[d.i]) s.krysztaly.push(q.k[d.i]); q.k[d.i] = d.kr || 0; return true;
      case 'ubierz': case 'zdejmij': { s.stroj = { ...s.stroj }; for (const co of d.l) { const x = B.r.find((w) => w.r === co), mm = typ === 'ubierz' ? UBIOR.opis(x).miejsca : [co]; if (typ === 'ubierz' && !moj(x) && !(st && x.m === 'szafka')) return false;
          for (const stara of B.r.filter((w) => mm.some((m) => s.stroj[m] === w.r))) { for (const m of Object.keys(s.stroj)) if (s.stroj[m] === stara.r) delete s.stroj[m]; if (stara !== x && st) przenies(stara, 'szafka'); } if (typ === 'ubierz') { przenies(x, 'postac', p.id); for (const m of mm) s.stroj[m] = co; } } if (typ === 'ubierz') delete s.stroj.wlasny; B.w.zmiana++; return naWage(p); }
      case 'wlasny': s.stroj = { ...s.stroj }; if (d.w) s.stroj.wlasny = 1; else delete s.stroj.wlasny; return true;
      case 'schowek': { const h = B.w.schowek; if (!st) return false; B.w.zmiana++; if (d.k === 'krysztal') { if (!zTorby(d.n > 0 ? s : h, d.kr)) return false; (d.n > 0 ? h : s).krysztaly.push(d.kr); return naWage(p); } if (d.n > 0 ? s[d.k] < d.n : h[d.k] < -d.n) return false; s[d.k] -= d.n; h[d.k] += d.n; return naWage(p); }
      case 'pancerz': { const ile = MISJA.WZMOCNIENIA[d.k][2], moje = Math.min(s[d.k], ile); if (s[d.k] + B.w.schowek[d.k] < ile) return false; s[d.k] -= moje; B.w.schowek[d.k] -= ile - moje; } s.pancerz[d.i] = d.k; return st;
      case 'statek': B.w.jedzenie--; p.rany = 0; p.krytyczne = 0; B.w.zmiana++; return st;
      case 'apteczka': B.w.medpakiety--; s.medpakiety++; B.w.zmiana++; return st;
      case 'racje': if (!zTorby(s, d.kr)) return false; B.w.jedzenie += 2 * d.kr.j; B.w.zmiana++; return true;
      case 'wezwij': case 'przylec': if (typ === 'przylec' && window.BEZ_PRZYLOTU) return false; B.w.x = d.sx; B.w.y = d.sy; B.w.zmiana++; return true;
      case 'lot': B.w.x = d.sx; B.w.y = d.sy; if (!d.zostaje) { p.x = d.sx + 8; p.y = d.sy + 11; } B.w.zmiana++; return true;
      case 'przekaz': case 'odbierz': {
        const c = B.p.find((x) => x.id === d.k && !x.login && x.wyglad.gora === 'szturmowiec'), daje = typ === 'przekaz', W = SPRZET.WAGI; if (!c) return false; const t = c.plecak;
        if (d.r) { if (!q || q.w || q.p !== (daje ? p.id : c.id)) return false; przenies(q, 'postac', daje ? c.id : p.id); } else if (daje) {
          let w = 35 + 3 * (c.karta.cechy.krzepa - 2) + 0.01 - SPRZET.waga({ ...t, rzeczy: gdzie((x) => x.p === c.id) }); while (s.krysztaly.length && w >= W.krysztal) { t.krysztaly.push(s.krysztaly.shift()); w -= W.krysztal; } for (const k of ['skoraD', 'skoraR', 'plyty']) while (s[k] > 0 && w >= W[k]) { s[k]--; t[k]++; w -= W[k]; }
        } else { s.krysztaly.push(...t.krysztaly.splice(0)); for (const k of ['skoraD', 'skoraR', 'plyty', 'medpakiety']) { s[k] += t[k]; t[k] = 0; } } B.w.zmiana++; return true;
      }
      case 'upadek': p.krytyczne++; if (s.medpakiety) s.medpakiety--; return true;
      case 'smierc': p.stan = 'martwa'; B.w.zmiana++; return true;
      case 'cialo': { const c = B.p.find((x) => x.id === d.id && x.stan === 'martwa'); if (!c) return false; s.krysztaly.push(...c.plecak.krysztaly); for (const k of ['skoraD', 'skoraR', 'plyty', 'medpakiety']) s[k] += c.plecak[k]; c.plecak = { ...PUSTY(), pancerz: c.plecak.pancerz, stroj: c.plecak.stroj }; pusta(c.id); B.w.zmiana++; return true; }
    } return false;
  }
  const pusta = (id) => { const c = B.p.find((x) => x.id === id); if (!B.r.some((q) => q.p === id) && !c.plecak.krysztaly.length) c.stan = 'pusta'; };
  function api(a, d) {
    if (a === 'wyprawa_wejscie') { if (B.w.ziarno == null) return { wyprawa: { id: 1, eskorta: location.search.includes('eskorta=1') }, mg: true, bez_planety: true }; if (window.BEZ_POSTACI && !moja()) return { ...wejscie(), wybor: true }; if (!moja() && !B.p.some((p) => p.login)) { const k = B.p.findLast((p) => !p.login); B.p = B.p.filter((p) => p !== k); const p = { ...k, id: 100, login: 'ja' }; B.p.push(p); wydaj(p); } return wejscie(); }
    if (a === 'wyprawa_ladowisko') { Object.assign(B.w, { ziarno: d.ziarno, x: d.x, y: d.y, przes: d.przes, orbita: !window.BEZ_ORBITY, prop: [] }); d.zaloga.forEach((z, i) => B.p.push({ id: i + 1, login: '', karta: z.karta, wyglad: z.wyglad, stan: 'zywa', rany: 0, krytyczne: 0, plecak: PUSTY(), ostatnie: 0 })); for (const q of SPRZET.szafkiDemo()) { const { mag, ...x } = q; B.r.push({ ...x, m: 'szafka', p: 0, w: 0 }); if (mag) B.r.push({ ...mag, m: 'szafka', p: 0, w: q.r }); } return { ok: true }; }
    const orb = () => ({ orbita: !!B.w.orbita, lx: B.w.x, ly: B.w.y, przes: B.w.przes, ekipa: ['Ja', 'Ania'], propozycje: (B.w.prop || []).map((q) => ({ ...q, moja: q.kto.includes('Ja') })) });
    if (a === 'wyprawa_orbita') { if (d.x !== undefined) { const q = B.w.prop; for (const z of q) z.kto = z.kto.filter((k) => k !== 'Ja'); const s = q.find((z) => z.x === d.x && z.y === d.y); if (s) s.kto.push('Ja'); else q.push({ x: d.x, y: d.y, kto: ['Ja'] }); B.w.prop = q.filter((z) => z.kto.length); } return orb(); }
    if (a === 'wyprawa_laduj') { Object.assign(B.w, { orbita: false, x: d.x, y: d.y, prop: [] }); B.w.zmiana++; return orb(); }
    if (a === 'wyprawa_przejmij') { const p = B.p.find((x) => x.id === d.kompan); if (p.login) odm('Tego kompana prowadzi już ktoś inny.', 409); p.login = 'ja'; wydaj(p); return wejscie(); }
    const p = B.p.find((x) => x.id === d.postac); if (p.zeton !== d.zeton) odm('Ta postać jest otwarta w innej karcie. Tu nic się już nie zapisze.', 409); const odrz = [];
    for (const [nr, typ, dane] of d.zdarzenia) { if (nr <= p.ostatnie) continue; p.ostatnie = nr; const ok = p.stan === 'zywa' && zd(p, typ, dane); LOGA.push([nr, typ, ok]); if (!ok) odrz.push(nr); } if (p.stan === 'zywa') { p.x = d.x; p.y = d.y; p.rany = d.rany; }
    const o = { ostatnie: p.ostatnie }, pelny = odrz.length || d.pelny; if (odrz.length) o.odrzucone = odrz; if (pelny && p.stan === 'zywa') o.postac = osoba(p); if (pelny || d.w !== B.w.zmiana) o.swiat = swiat(); return o;
  }
  window.fetch = async (u, o) => { const a = /a=(\w+)/.exec(u)?.[1]; await new Promise((ok) => setTimeout(ok, 120)); if (awaria > 0 && a === 'wyprawa_zapis') { awaria--; throw new TypeError('brak sieci'); } let d, k = 200; try { d = kop(api(a, JSON.parse(o.body))); } catch (e) { if (!e.t) throw e; d = { blad: e.t }; k = e.k; } zachowaj(); return new Response(JSON.stringify(d), { status: k }); };
})();
