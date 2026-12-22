'use strict';
// Misje solo: silnik scenariuszy na scenie wypraw (opis danych: narzedzia/misje/SCENARIUSZE.md). Tu nie ma żadnej fabuły: osoby, plany dnia,
// teksty, dowody i oś zdarzeń przychodzą z serwera (api/scenariusz.php, tabela scenariusze), bo repozytorium jest publiczne.
// Osoby chodzą z zegara: miejsce wynika z czasu gry, więc każdy jest tam, gdzie powinien, także gdy nikt na niego nie patrzy.
globalThis.SCENARIUSZ = (() => {
  let D = null, M = null, st = null, gra = false, osoby = [], rzeczy = [], okno = null, zapT = 0, dymki = [], trwa = null, notesKarta = 'pytania';
  const TEMPO = 2, CHOD = 4.2, BLOK = 3;                   // m/s z planu, m/s gdy nadrabia po rozmowie, długość bloku planu w godzinach
  const el = (id) => document.getElementById(id), odl = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), wez = (x) => (x === undefined ? [] : Array.isArray(x) ? x : [x]);
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const klucz = () => `b0r5-scenariusz-${D.kod}`, znajdz = (k) => osoby.find((o) => o.kod === k);

  // ---------- Czas ----------
  // st.t: sekundy rozgrywki. Godzina na planecie = pora startu + st.t × tempo doby. Koniec zależy od tego, co robi gracz.
  const minuta = () => st.t / 60, godzina = (t = st.t) => ((st.godz + t * D.tempo / 3600) % 24 + 24) % 24;
  const koniecM = () => Math.max(D.czas.min, Math.min(D.czas.max, D.czas.max - st.krysztaly * D.czas.krysztal_s / 60));
  const hm = (g) => `${String(Math.floor(g)).padStart(2, '0')}:${String(Math.floor((g % 1) * 60)).padStart(2, '0')}`;
  const kiedy = (z) => (z.od_konca !== undefined ? koniecM() - z.od_konca : z.min);
  function ustawZegar() { const f = (st.godz + st.t * D.tempo / 3600) / 24; zegar.przes += ((((f + (D.slonce || 0) / 24 - fazaDnia(st.x)) % 1 + 1.5) % 1) - 0.5) * dobaS(); }      // słońce sceny idzie za zegarem misji; D.slonce: o ile godzin wcześniej wstaje
  const blok = (t = st.t) => Math.floor(((godzina(t) - 5 + 24) % 24) / BLOK) % 8;      // 0: 5–8, 1: 8–11 … 7: 2–5

  // ---------- Warunki i skutki (ten sam zapis w kwestiach, rzeczach i zdarzeniach) ----------
  const zauf = (k) => st.zauf[k] ?? 0, ma = (k) => st.dowody.includes(k);
  const nazwa = (o) => (o.imie && (!o.opis || st.znani[o.kod]) ? o.imie : o.opis || o.nazwa);      // imię dopiero po rozmowie, wcześniej opis z wyglądu
  function spelnia(g, kto) {
    if (!g) return true; const f = (k) => !!st.flagi[k];
    return (g.zauf === undefined || zauf(kto) >= g.zauf) && Object.entries(g.zaufK || {}).every(([k, n]) => zauf(k) >= n)
      && wez(g.ma).every(ma) && (!g.ma1 || g.ma1.some(ma)) && !wez(g.bez).some(ma) && wez(g.flagi).every(f) && (!g.flaga1 || g.flaga1.some(f)) && !wez(g.nie).some(f)
      && (!g.pora || wez(g.pora).includes(st.pora)) && (g.po === undefined || minuta() >= g.po) && (g.przed === undefined || minuta() < g.przed) && (!g.zd || wez(g.zd).includes(trwa?.kod))
      && (!g.blok || wez(g.blok).includes(blok())) && (!g.krysztal || M.stan.postac.krysztaly.length > 0);
  }
  function skutki(s, kto) {
    if (!s) return; const o = znajdz(kto);
    for (const d of wez(s.daj)) if (D.dowody[d] && !ma(d)) { st.dowody.push(d); M.zapis(`Nowy dowód: ${D.dowody[d].nazwa}.`, 'dobre'); el('scNotesB')?.classList.add('nowe'); }
    for (const f of wez(s.flaga)) st.flagi[f] = 1; for (const k of wez(s.poznaj)) st.znani[k] = 1;
    for (const m of wez(s.odkryj)) if (D.miejsca[m] && !st.miejsca.includes(m)) { st.miejsca.push(m); M.zapis(`Na holomapie: ${D.miejsca[m].nazwa}.`, 'dobre'); }
    const zm = { ...s.zaufK }; if (s.zauf && o) zm[kto] = (zm[kto] || 0) + s.zauf;
    for (const [k, n] of Object.entries(zm)) { const bylo = zauf(k), q = znajdz(k); st.zauf[k] = Math.max(0, Math.min(5, bylo + n)); if (q && st.zauf[k] !== bylo) M.zapis(`${nazwa(q)} ufa ci ${n > 0 ? 'bardziej' : 'mniej'}.`, n > 0 ? 'dobre' : 'zle'); }
    if (s.zabierz === 'krysztal') { const k = M.stan.postac.krysztaly; if (k.length) k.splice(k.reduce((n, q, i) => (q.j < k[n].j ? i : n), 0), 1); }
    if (s.lecz) { M.stan.postac.rany = 0; M.stan.postac.skutki = {}; }
    if (s.idz && o) { st.za[kto] = 1; M.zapis(`${nazwa(o)} idzie z tobą.`, 'dobre'); } if (s.zostan && o) delete st.za[kto];
    zapisz();
  }

  // ---------- Świat: obóz na równym miejscu, reszta w zadanym kierunku i odległości, suchą drogą ----------
  const suche = (x, y) => { const h = wysokosc(x, y); return h > 0.6 && Math.abs(wysokosc(x + 4, y) - h) < 2.2 && Math.abs(wysokosc(x, y + 4) - h) < 2.2; };
  const droga = (a, b) => { const n = Math.ceil(odl(a, b) / 12); for (let i = 1; i < n; i++) if (wysokosc(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n) < 0.1) return false; return true; };
  function rozstaw() {
    const s = { x: st.x, y: st.y }; Object.assign(D.miejsca.oboz, s);
    for (const [k, m] of Object.entries(D.miejsca)) if (k !== 'oboz') {
      let n = null; for (let i = 0; i < 240 && !n; i++) { const a = (m.kat + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 1.5) * Math.PI / 180, d = m.d * (1 - (i % 5) * 0.03), p = { x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d }; if (suche(p.x, p.y) && (i > 200 || droga(s, p))) n = p; }
      Object.assign(m, n || { x: s.x + Math.cos(m.kat) * 60, y: s.y + Math.sin(m.kat) * 60 });
    }
    rzeczy = D.rzeczy.map((r) => ({ ...r, x: D.miejsca[r.m].x + (r.dx || 0), y: D.miejsca[r.m].y + (r.dy || 0) }));
  }
  const polana = (x, y) => !!st && Object.values(D.miejsca).some((m) => { const r = m.polana || 9; return Math.abs(x - m.x) < r && Math.abs(y - m.y) < r && Math.hypot(x - m.x, y - m.y) < r; });      // bez drzew i głazów
  const wRzeczy = (x, y, r) => gra && rzeczy.some((q) => q.r && Math.abs(x - q.x) < 9 && Math.hypot(x - q.x, y - q.y) < q.r + r * 0.5);

  // ---------- Plan dnia: lista odcinków { t, a: skąd, b: dokąd } z pory startu, osi zdarzeń i przesunięcia osoby ----------
  const gdzie = (p) => { const m = D.miejsca[p.m] || D.miejsca.oboz; return { b: { x: m.x + (p.dx || 0), y: m.y + (p.dy || 0) }, p }; };
  function naOdcinku(c, t) { const d = odl(c.a, c.b), k = d < 0.1 ? 1 : Math.max(0, Math.min(1, (t - c.t) * TEMPO / d)); return { x: c.a.x + (c.b.x - c.a.x) * k, y: c.a.y + (c.b.y - c.a.y) * k, idzie: k < 1 }; }
  function uloz(o) {
    const prz = (o.przes || 0) * 60, kon = (D.czas.max + 5) * 60, rusza = (D.czas.rozejscie ?? 12) * 60 + Math.abs(prz), l = [{ t: -1, ...gdzie({ m: 'oboz', ...o.start }) }, { t: rusza, ...gdzie(o.plan[blok(rusza)]) }];
    const s1 = BLOK * 3600 / D.tempo, w = (((st.godz - 5 + 24) % 24) % BLOK) * 3600 / D.tempo;      // zmiana bloku co s1 sekund rozgrywki
    for (let t = s1 - w; t < kon; t += s1) if (t + prz > rusza + 60) l.push({ t: t + prz, ...gdzie(o.plan[blok(t + 1)]) });
    for (const z of D.zdarzenia) if (z.miejsca?.[o.kod]) {      // wspólna scena: wychodzi tak, żeby zdążyć, potem wraca do planu
      const g = gdzie({ m: z.m, ...z.miejsca[o.kod] }), od = kiedy(z) * 60, po = od + (z.trwa || 3) * 60, skad = l.filter((q) => q.t <= od).pop(), wyjscie = Math.max(0, od - odl(skad.b, g.b) / TEMPO);
      for (let i = l.length - 1; i > 0; i--) if (l[i].t > wyjscie && l[i].t < po) l.splice(i, 1);
      l.push({ t: wyjscie, ...g, zd: z.kod }); if (z.od_konca === undefined) l.push({ t: po, ...gdzie(o.plan[blok(po)]) }); l.sort((a, b) => a.t - b.t);
    }
    l.forEach((c, i) => { c.a = i ? naOdcinku(l[i - 1], c.t) : c.b; }); o.odcinki = l;      // rusza stamtąd, dokąd zdążył dojść
  }
  function zPlanu(o, t) { let c = o.odcinki[0]; for (const q of o.odcinki) { if (q.t > t) break; c = q; } return { ...naOdcinku(c, t), p: c.p, zd: c.zd }; }
  const wNamiocie = (o) => o.cel.p.p === 'namiot' && !o.cel.idzie && !o.idzie && !st.za[o.kod];
  const IDZIE = { o: 'idzie z tobą', p: 'stoi', mowi: 'Idę z tobą. Prowadź.' };
  function osobyKrok(dt) {
    for (const o of osoby) {
      const c = o.cel = zPlanu(o, st.t), za = !!st.za[o.kod]; let { x: tx, y: ty } = c, v = CHOD; if (za) { const a = M.stan.kat + Math.PI + (o.nr % 2 ? 0.7 : -0.7); tx = gracz.x + Math.cos(a) * 2.2; ty = gracz.y + Math.sin(a) * 2.2; v = 9; c.p = IDZIE; }
      const d = Math.hypot(tx - o.x, ty - o.y), daleko = odl(o, gracz) > 110; o.idzie = false;
      if (okno?.o === o) { const q = Math.atan2(gracz.y - o.y, gracz.x - o.x); o.kat += Math.atan2(Math.sin(q - o.kat), Math.cos(q - o.kat)) * Math.min(1, dt * 8); }
      else if ((daleko && d > 3) || (!za && !c.idzie && d > 0.12 && ((c.p.p === 'namiot' && d < 5) || (o.utknal = (o.utknal || 0) + dt) > 15 + d / CHOD))) { o.x = tx; o.y = ty; o.utknal = 0; }      // wchodzi do namiotu; kto utknął za przeszkodą, trafia na miejsce
      else if (d > (za ? 1.6 : 0.12)) {
        const s = Math.min(d, (d > 3 ? v : TEMPO) * dt), k = Math.atan2(ty - o.y, tx - o.x); let nx = o.x + Math.cos(k) * s, ny = o.y + Math.sin(k) * s;
        if (!daleko && zajete(nx, ny)) for (const a of [0.6, -0.6, 1.2, -1.2, 1.7, -1.7]) { const bx = o.x + Math.cos(k + a * o.strona) * s, by = o.y + Math.sin(k + a * o.strona) * s; if (!zajete(bx, by)) { nx = bx; ny = by; break; } }
        o.kat = Math.atan2(ny - o.y, nx - o.x); o.faza += Math.hypot(nx - o.x, ny - o.y) * 2.2; o.x = nx; o.y = ny; o.idzie = true;
      } else { o.utknal = 0; const s = D.miejsca[c.p.m] || D.miejsca.oboz, q = c.p.patrz === undefined ? Math.atan2(s.y - o.y, s.x - o.x) : c.p.patrz * Math.PI / 180; o.kat += Math.atan2(Math.sin(q - o.kat), Math.cos(q - o.kat)) * Math.min(1, dt * 4); }
      const widac = !wNamiocie(o) && odl(o, gracz) < 85 && WZROK.widac(o.x, o.y); o.al = Math.max(0, Math.min(1, o.al + dt * (widac ? 5 : -5)));
      if (widac && !o.idzie && !za && (o.widT += dt) > 2) zobacz(o);
    }
  }
  function zobacz(o) {                                     // gracz poznaje plan dnia po trochu: kogo, gdzie i o której widział
    o.widT = -15; const l = st.widziani[o.kod] ||= [], c = o.cel.p, m = c.m || 'oboz', p = l.find((q) => q.m === m && q.o === (c.o || '')); if (p) p.g = godzina(); else { l.push({ m, o: c.o || '', g: godzina() }); if (l.length > 8) l.shift(); }
    if (c.widok && !ma(c.widok) && odl(o, gracz) < 45) skutki({ daj: c.widok }, o.kod);      // przyłapany na czymś, czego nie chce pokazać: dowód bez rozmowy
  }

  // ---------- Oś zdarzeń ----------
  function zdarzeniaKrok() {
    for (const z of D.zdarzenia) {
      const od = kiedy(z) * 60, trwaS = (z.trwa || 3) * 60; if (st.t < od || st.zdarzenia[z.kod] === 2) continue;
      if (!st.zdarzenia[z.kod]) {
        if (st.t > od + trwaS || !spelnia(z.gdy)) { st.zdarzenia[z.kod] = 2; continue; }
        st.zdarzenia[z.kod] = 1; trwa = z; z.od = st.t; z.i = 0; skutki(z.skutki); M.zapis(!z.m || odl(D.miejsca[z.m], gracz) < 70 ? z.wpis : z.daleko || z.wpis);
        if (z.wataha) { const a = Math.random() * 6.283; for (let i = 0; i < 30; i++) { const x = st.x + Math.cos(a + i * 0.6) * 62, y = st.y + Math.sin(a + i * 0.6) * 62; if (suche(x, y)) { STWORZENIA.D.dodatkowe.push({ klucz: `sc_${z.kod}`, kl: 'drapieznik', x, y, ile: z.wataha }); break; } } }
      }
      if (trwa !== z) { trwa ||= z; z.od ??= od; z.i ??= 1e9; }      // wznowiona gra: scena trwa, ale bez powtarzania kwestii
      const n = z.mowa?.[z.i]; if (n && st.t - z.od >= n[2]) { z.i++; powie(n[0], n[1]); }
      if (st.t > z.od + trwaS) { st.zdarzenia[z.kod] = 2; if (trwa === z) trwa = null; skutki(z.po); }
    }
  }
  function powie(kto, t, ms) { const o = znajdz(kto); if (!o) return; dymki = ms ? [] : dymki.filter((d) => d.o !== o); dymki.push({ o, t, kon: performance.now() + (ms || Math.max(3500, t.length * 75)) }); if (ms) o.mowiDo = performance.now() + ms * 0.7; else if (odl(o, gracz) < 45) M.zapis(`<b>${esc(nazwa(o))}:</b> ${esc(t)}`); }

  // ---------- Okno rozmowy; tym samym oknem przeszukuje się rzeczy ----------
  const UMIE = { urok: ['prezencja', 'Urok'], oszustwo: ['spryt', 'Oszustwo'], percepcja: ['spryt', 'Percepcja'], skradanie: ['zwinnosc', 'Skradanie'], medycyna: ['intelekt', 'Medycyna'], mechanika: ['intelekt', 'Mechanika'], opanowanie: ['prezencja', 'Opanowanie'], czujnosc: ['wola', 'Czujność'], negocjacje: ['prezencja', 'Negocjacje'], przetrwanie: ['spryt', 'Przetrwanie'], atletyka: ['krzepa', 'Atletyka'] };
  const wariant = (w, kto) => { const l = wez(w).filter((q) => typeof q === 'string' || spelnia(q.gdy, kto)), q = l[l.length - 1]; return typeof q === 'string' ? q : q?.t || ''; };      // ostatni pasujący z listy
  const uzyte = (o, id) => st.uzyte.includes(`${o.kod}.${id}`), zuzyj = (o, id) => { if (!uzyte(o, id)) st.uzyte.push(`${o.kod}.${id}`); };
  function dodaj(k, t, kto) { const h = st.historia[okno.o.kod] ||= []; h.push(kto ? [k, t, kto] : [k, t]); if (h.length > 60) h.splice(0, h.length - 60); }
  const odpowiedz = (l) => { for (const t of wez(l)) if (typeof t === 'string') dodaj(okno.osoba ? 'npc' : 'system', t); else dodaj(t.k || 'npc', t.t, t.kto); };
  function otworz(o) {
    const osoba = osoby.includes(o); gracz.cel = null; klawisze.clear(); M.stan.cel = null; okno = { o, osoba, spi: osoba && wNamiocie(o), dowody: false }; const h = st.historia[o.kod] ||= [];
    if (okno.spi) dodaj('system', o.spi?.t || `${nazwa(o)} śpi.`);
    else if (osoba) { if (!st.znani[o.kod]) { odpowiedz(o.powitanie); st.znani[o.kod] = 1; skutki(o.poznanie, o.kod); } else { const l = wez(o.witaj).filter((q) => typeof q === 'string'), s = wariant(wez(o.witaj).filter((q) => typeof q !== 'string'), o.kod); odpowiedz(s || l[h.length % l.length] || 'Tak?'); } }
    else { const t = wariant(o.opisT); if (t && h[h.length - 1]?.[1] !== t) dodaj('system', t); }
    rysujOkno();
  }
  function opcje() {                                       // co gracz może teraz powiedzieć albo zrobić
    const o = okno.o, l = []; if (okno.koniec) return l;
    if (okno.spi) {
      if (o.spi?.szukaj && !uzyte(o, 'szukaj')) l.push({ id: 'szukaj', pyt: 'Przeszukaj rzeczy po cichu', czyn: 1, test: { um: 'skradanie', tr: 2 }, odp: o.spi.szukaj.t, skutki: o.spi.szukaj.skutki, zle: { budzi: 1, skutki: { zauf: -2 } } });
      l.push({ id: 'obudz', pyt: 'Obudź', czyn: 1, budzi: 1, skutki: zauf(o.kod) >= 3 ? undefined : { zauf: -1 } }); return l;
    }
    for (const q of o.kwestie || []) if ((q.raz === 0 || !uzyte(o, q.id)) && spelnia(q.gdy, o.kod)) l.push(q);
    if (okno.osoba) { const t = o.cel?.p.mowi; if (t && okno.robi !== t) l.push({ id: 'robi', raz: 0, pyt: 'Co teraz robisz?', odp: t, robi: t }); if (st.za[o.kod]) l.push({ id: 'zostan', raz: 0, pyt: 'Dalej idę bez ciebie.', odp: o.zostan || 'Dobrze.', skutki: { zostan: 1 } }); }
    return l;
  }
  function test(t) {                                       // rzut z wypraw: cecha i umiejętność postaci przeciw kościom trudności; zaufanie ułatwia
    const p = M.stan.postac, [cecha, n] = UMIE[t.um], r = WALKA.rzut(p.cechy[cecha] || 2, p.um[t.um] || 0, Math.max(1, (t.tr || 2) - (okno.osoba && zauf(okno.o.kod) >= 2 ? 1 : 0)), 0, 0, Math.random); dodaj('system', `${n}: ${r.s > 0 ? 'udało się' : 'nie udało się'}.`); return r.s > 0;
  }
  function wybierz(id) {
    const q = opcje().find((w) => w.id === id), o = okno.o; if (!q) { rysujOkno(); return; }
    dodaj(okno.osoba && !q.czyn ? 'ja' : 'czyn', q.mow || q.pyt); if (q.raz !== 0 && q.id !== 'obudz') zuzyj(o, q.id); if (q.robi) okno.robi = q.robi;
    const w = !q.test || test(q.test) ? q : q.zle || {}; if (w.budzi) { okno.spi = false; dodaj('npc', o.obudzony || 'Co się dzieje?'); st.znani[o.kod] = 1; } if (w.odp) odpowiedz(w.odp); else if (w !== q && !w.budzi) odpowiedz('…');
    skutki(w.skutki, o.kod); if (w.koniec === 2) { zamknij(); return; } if (w.koniec) okno.koniec = true; rysujOkno();
  }
  function pokazDowod(d) {                                 // pokazany dowód działa zawsze, bez rzutu
    const o = okno.o, r = o.dowody?.[d]; okno.dowody = false; dodaj('czyn', `Pokazujesz: ${D.dowody[d].nazwa}`); if (!r) { odpowiedz(wariant(o.nic) || 'Nic mi to nie mówi.'); rysujOkno(); return; }
    const pierwszy = !uzyte(o, `dowod_${d}`); zuzyj(o, `dowod_${d}`); odpowiedz(r.t ?? r); if (pierwszy) skutki(r.skutki, o.kod); rysujOkno();
  }
  const wynikTestu = (t) => { const m = /^(.+): (nie )?udało się\.$/.exec(t); return m ? `<div class="npcR-wp k-system">${GRA_UI.rzut(m[1], !m[2])}</div>` : ''; };      // ta sama plakietka co w Śledztwach
  function rysujOkno() {
    const d = el('scOkno'); d.hidden = !okno; document.body.classList.toggle('scrozmowa', !!okno); if (!okno) return; const o = okno.o, os = okno.osoba, kto = (w) => (w[2] ? nazwa(znajdz(w[2]) || { nazwa: w[2] }) : nazwa(o));
    const wp = (st.historia[o.kod] || []).slice(-30).map((w) => (w[0] === 'npc' ? `<div class="npcR-wp k-npc"><b>${esc(kto(w))}</b>${esc(w[1])}</div>` : w[0] === 'ja' ? `<div class="npcR-wp k-droid"><b>${esc(M.stan.postac.imie)}</b>${esc(w[1])}</div>` : wynikTestu(w[1]) || `<div class="npcR-wp k-system${w[0] === 'czyn' ? ' czyn' : ''}">${esc(w[1])}</div>`)).join('');
    const stan = !os ? '' : okno.spi ? 'śpi' : [o.kim, o.cel?.p.o].filter(Boolean).join(', '), z5 = zauf(o.kod);
    d.innerHTML = `<div class="npcR" role="dialog" aria-label="${esc(nazwa(o))}"><header><b>${esc(nazwa(o))}</b><span>${esc(stan)}</span>${os && st.znani[o.kod] ? `<span class="sc-zauf" title="Zaufanie: ${z5} z 5">Zaufanie ${'●'.repeat(z5)}${'○'.repeat(5 - z5)}</span>` : ''}</header><div class="npcR-zapis" aria-live="polite">${wp}</div>
      ${okno.dowody ? `<div class="sc-opcje">${st.dowody.map((k) => `<button type="button" class="przycisk" data-dowod="${k}">${esc(D.dowody[k].nazwa)}</button>`).join('')}</div><div class="sc-dol"><button type="button" class="przycisk konczy" data-sc="bezdowodu">Wróć</button></div>`
        : `<div class="sc-opcje">${opcje().map((q, i) => `<button type="button" class="przycisk${q.wazne ? ' glowny' : ''}" data-kw="${esc(q.id)}"><i>${i + 1}</i><span>${esc(q.pyt)}${q.test ? ` <small>${UMIE[q.test.um][1]}</small>` : ''}</span></button>`).join('')}</div>
      <div class="sc-dol">${os && !okno.spi && !okno.koniec && st.dowody.length ? '<button type="button" class="przycisk" data-sc="dowod">Pokaż dowód</button>' : ''}<button type="button" class="przycisk konczy" data-sc="zamknij">${os ? 'Zakończ rozmowę' : 'Odejdź'}</button></div>`}</div>`;
    const z = d.querySelector('.npcR-zapis'); z.scrollTop = z.scrollHeight;
  }
  function zamknij() { const o = okno?.o; okno = null; rysujOkno(); if (o?.poZamknieciu && !uzyte(o, 'zamkniecie')) { zuzyj(o, 'zamkniecie'); skutki(o.poZamknieciu, o.kod); } zapisz(); }

  // ---------- Notatnik: pytania z tropami, dowody, ludzie ----------
  function notes(wl = el('scNotes').hidden) { if (wl && okno) zamknij(); if (wl) dziennik(false); el('scNotes').hidden = !wl; el('scNotesB').classList.remove('nowe'); if (wl) { gracz.cel = null; klawisze.clear(); rysujNotes(); } }
  // Dziennik: wszystko, co przewinęło się nad pulpitem (ten sam w Desancie i Śledztwach).
  function dziennik(wl = el('scDzien').hidden) { if (wl) { if (okno) zamknij(); if (!el('scNotes').hidden) notes(false); gracz.cel = null; klawisze.clear(); const t = el('scDzien').querySelector('.tresc'); t.innerHTML = M.stan.log.map(([a, k]) => `<p class="${k}">${a}</p>`).join('') || '<p class="maly-tekst">Brak wpisów.</p>'; el('scDzien').hidden = false; t.scrollTop = t.scrollHeight; } else el('scDzien').hidden = true; }
  const kropki = (o) => (st.znani[o.kod] && !D.czat ? ` <span class="sc-zauf" title="Zaufanie">${'●'.repeat(zauf(o.kod))}${'○'.repeat(5 - zauf(o.kod))}</span>` : '');
  function rysujNotes() {
    const f = st.flagi, czat = !!D.czat; let t;
    if (notesKarta === 'rozmowa') t = CZAT.wpisy().map((w) => `<p><b>${esc(w.k === 'gracz' ? M.stan.postac.imie : nazwa(znajdz(w.k)))}:</b> ${esc(w.t)}</p>`).join('') || '<p>Nikt się jeszcze nie odezwał.</p>'; else
    if (notesKarta === 'pytania') t = D.pytania.filter((p) => spelnia(p.gdy)).map((p) => {
      const tr = p.tropy.filter(ma), wie = f[`odp_${p.kod}`]; return `<section class="${wie ? 'wie' : ''}"><h3>${esc(p.pytanie)}</h3>${tr.length ? `<ul>${tr.map((k) => `<li>${esc(D.dowody[k].nazwa)}</li>`).join('')}</ul>` : '<p>Na razie brak tropów.</p>'}${wie ? `<p class="sc-odp">${esc(p.odp)}</p>`
        : tr.length >= (p.wymaga || 2) ? `<p>Tropów wystarczy. Jaka jest odpowiedź?</p><div class="sc-opcje">${p.wybor.map((w, i) => `<button type="button" class="przycisk" data-odp="${p.kod}:${i}"><span>${esc(w.t)}</span></button>`).join('')}</div>${f[`zle_${p.kod}`] ? '<p class="sc-zle">To się nie zgadza z tym, co już wiesz.</p>' : ''}` : tr.length ? `<p>To za mało: ${tr.length} z ${p.wymaga || 2} potrzebnych tropów.</p>` : ''}</section>`; }).join('');
    else if (notesKarta === 'dowody') t = st.dowody.map((k) => `<section><h3>${esc(D.dowody[k].nazwa)}</h3><p>${esc(D.dowody[k].opis)}</p></section>`).join('') || '<p>Nic jeszcze nie masz.</p>';
    else t = osoby.filter((o) => st.znani[o.kod] || st.widziani[o.kod]).map((o) => `<section><h3>${esc(nazwa(o))}${kropki(o)}</h3>${(st.widziani[o.kod] || []).map((w) => `<p>${hm(w.g)} ${esc(D.miejsca[w.m]?.nazwa || '')}${w.o ? `: ${esc(w.o)}` : ''}</p>`).join('')}</section>`).join('') || '<p>Nikogo jeszcze nie znasz.</p>';
    el('scNotes').innerHTML = `<div class="npcR" role="dialog" aria-label="Notatnik"><header><b>Notatnik</b><span>na planecie jest ${hm(godzina())}</span><button type="button" class="gra-zam" data-sc="notes" title="Zamknij (Esc)" aria-label="Zamknij">×</button></header><div class="sc-karty">${(czat ? [['rozmowa', 'Rozmowa'], ['ludzie', 'Ludzie']] : [['pytania', 'Pytania'], ['dowody', `Dowody (${st.dowody.length})`], ['ludzie', 'Ludzie']]).map(([k, n]) => `<button type="button" class="przycisk${k === notesKarta ? ' glowny' : ''}" data-karta="${k}">${n}</button>`).join('')}</div><div class="npcR-zapis">${t}</div></div>`;
  }
  function odpowiedzNa(k) { const [p, i] = k.split(':'), q = D.pytania.find((w) => w.kod === p); if (q.wybor[i]?.ok) { st.flagi[`odp_${p}`] = 1; M.zapis('To się zgadza. Znasz odpowiedź na jedno z pytań.', 'dobre'); skutki(q.skutki); } else st.flagi[`zle_${p}`] = 1; zapisz(); rysujNotes(); }

  // ---------- Zapis w przeglądarce (na serwerze dopiero w następnym etapie) ----------
  function zapisz() { if (!gra || st.koniec) return; const p = M.stan.postac; Object.assign(st, { gx: gracz.x, gy: gracz.y, postac: { rany: p.rany, krysztaly: p.krysztaly, medpakiety: p.medpakiety } }); try { localStorage.setItem(klucz(), JSON.stringify(st)); } catch { /* bez pamięci przeglądarki gra działa, tylko bez wznowienia */ } }
  const zapisane = () => { try { const z = JSON.parse(localStorage.getItem(klucz())); return z && z.wersja === D.wersja ? z : null; } catch { return null; } };

  // ---------- Start ----------
  async function wczytaj(kod) {
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) { const r = await fetch(new URL(`../../../assets/misje/scenariusze/${kod}.prywatne.json`, location.href), { cache: 'no-store' }); if (r.ok) D = await r.json(); }      // lokalny serwer plików bez PHP
    if (!D) { const r = await fetch(new URL(`../../../api/?a=scenariusz&kod=${encodeURIComponent(kod)}`, location.href), { credentials: 'same-origin' }), d = await r.json().catch(() => ({})); if (!d.dane) throw new Error(d.blad || 'Ta misja nie jest teraz dostępna.'); D = d.dane; }
    zegar.tempo = D.tempo; return D;
  }
  const nowy = (p, x, y) => ({ wersja: D.wersja, pora: p.kod, godz: p.godz, x, y, t: 0, krysztaly: 0, zauf: Object.fromEntries(D.osoby.map((o) => [o.kod, o.zauf || 0])), dowody: [], flagi: {}, miejsca: ['oboz'], znani: {}, uzyte: [], historia: {}, widziani: {}, zdarzenia: {}, za: {} });
  function przygotuj(m, x, y) { M = m; st = nowy(D.pory[0], x, y); rozstaw(); ustawZegar(); }      // świat musi znać obóz, zanim gracz wybierze porę
  function wyborPory() {
    const z = zapisane(); return new Promise((ok) => {
      M.plansza(esc(D.tytul), `<p>${esc(D.wstep)}</p><div class="gra-kafle sc-pory">${D.pory.map((p) => `<button type="button" class="gra-kafel" data-pora="${p.kod}"><b>${esc(p.nazwa)}</b><span>${esc(p.opis)}</span><em>${hm(p.godz)}</em></button>`).join('')}</div>`, z ? `<button type="button" data-pora="!">Wróć do przerwanej gry (${esc(D.pory.find((p) => p.kod === z.pora)?.nazwa || '')}, minuta ${Math.floor(z.t / 60)})</button>` : '');
      const k = el('mKoniec'), f = (e) => { const b = e.target.closest('[data-pora]'); if (!b) return; k.removeEventListener('click', f); k.hidden = true; k.classList.remove('sc-start'); ok(b.dataset.pora === '!' ? z : b.dataset.pora); }; k.classList.add('sc-start'); k.addEventListener('click', f);
    });
  }
  async function start(wybor) { await pozy();                                // wybor: pora startu albo zapisana gra
    const dalej = typeof wybor === 'object'; st = dalej ? wybor : nowy(D.pory.find((p) => p.kod === wybor) || D.pory[0], st.x, st.y); rozstaw(); ustawZegar();
    osoby = D.osoby.map((o, i) => ({ ...o, nr: i, kat: 0, faza: 0, al: 0, widT: 0, strona: i % 2 ? 1 : -1, postac: { wyglad: o.wyglad, nr: 900 + i, plecak3d: 0 } })); for (const o of osoby) { uloz(o); o.cel = zPlanu(o, st.t); o.x = o.cel.x; o.y = o.cel.y; } gra = true;
    ui(); const r = rzeczy.find((q) => q.kod === D.start.rzecz); if (dalej) { [gracz.x, gracz.y] = [st.gx, st.gy]; Object.assign(M.stan.postac, st.postac || {}); } else { naMiejsce(r); if (!D.czat) otworz(r); }
    if (D.czat) { for (const o of osoby) st.znani[o.kod] = 1; notesKarta = 'rozmowa'; CZAT.start({ dane: D, stan: st, osoby: () => osoby, postac: () => M.stan.postac, godzina, zapisz, powie: (k, t, ms) => powie(k, t, ms) }); }
    kamera.x = gracz.x; kamera.y = gracz.y;
  }
  const naMiejsce = (r) => { gracz.x = r.x + (D.start.dx || 2); gracz.y = r.y + (D.start.dy || 2); gracz.cel = null; };
  function ui() {
    const d = document.createElement('div'); d.id = 'scUI'; d.className = 'gra-ui'; d.innerHTML = `<div class="gra-gora">${GRA_UI.guzikGory({ a: 'notes', id: 'scNotesB', n: 'Notatnik', k: 'N', ik: 'notatnik', zegar: true })}${GRA_UI.guzikGory({ a: 'dziennik', id: 'scDzienB', n: 'Dziennik', k: 'J', ik: 'dziennik' })}</div><div id="scDzien" class="gra-okno" hidden><header><b>Dziennik</b><button type="button" class="gra-zam" data-a="dziennik" title="Zamknij (Esc)" aria-label="Zamknij">×</button></header><div class="tresc"></div></div><div id="scNotes" hidden></div><div id="scOkno" hidden></div>`; d.querySelector('[data-zegar]').id = 'scZegar';
    document.body.append(d); document.body.classList.add('scenariusz'); el('scZegar').textContent = hm(godzina());
    d.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; const s = b.dataset; if (s.a === 'notes') notes(); else if (s.a === 'dziennik') dziennik(); else if (s.kw) wybierz(s.kw); else if (s.dowod) pokazDowod(s.dowod); else if (s.karta) { notesKarta = s.karta; rysujNotes(); } else if (s.odp) odpowiedzNa(s.odp);
      else if (s.sc === 'notes') notes(); else if (s.sc === 'zamknij') zamknij(); else if (s.sc === 'dowod') { okno.dowody = true; rysujOkno(); } else if (s.sc === 'bezdowodu') { okno.dowody = false; rysujOkno(); } b.blur();
    });
  }

  // ---------- Krok ----------
  function krok(dt) {
    if (!gra || st.koniec || M.stan.koniec) return; st.t += dt; if ((zapT -= dt) <= 0) { zapT = 5; ustawZegar(); zapisz(); el('scZegar').textContent = hm(godzina()); }
    osobyKrok(dt); zdarzeniaKrok(); if (D.czat) CZAT.krok(dt); if (okno && odl(okno.o, gracz) > 12) zamknij();
    for (const [k, m] of Object.entries(D.miejsca)) if (!st.miejsca.includes(k) && odl(m, gracz) < 45) skutki({ odkryj: k });
    if (minuta() >= koniecM()) koniec();
  }
  function krysztal() { if (!gra) return; st.krysztaly++; for (const o of osoby) uloz(o); const q = D.poKrysztale?.[st.krysztaly - 1]; if (q) { M.zapis(q.t); skutki(q.skutki); } }
  function padl(przez) {                                   // postać nie ginie: budzi się w obozie, mija trochę czasu
    if (okno) zamknij(); const p = M.stan.postac; p.rany = 0; p.skutki = {}; st.za = {}; for (const g of STWORZENIA.D.grupy.values()) if (g.stan === 'walka') { g.stan = 'wraca'; g.t = 9; }
    st.t += D.czas.upadek_s || 300; naMiejsce(rzeczy.find((q) => q.kod === D.start.rzecz)); kamera.x = gracz.x; kamera.y = gracz.y; for (const o of osoby) { o.cel = zPlanu(o, st.t); o.x = o.cel.x; o.y = o.cel.y; }
    ustawZegar(); zapisz(); M.stan.koniec = true; M.plansza(esc(D.upadek.tytul), `<p>${esc(D.upadek.t)}</p><p>Zabrakło sił: ${esc(przez)}.</p>`, '<button type="button" data-a="scWstan">Wstań</button>');
  }
  function koniec() {
    if (okno) zamknij(); if (D.czat) CZAT.koniec(); el('scNotes').hidden = true; dziennik(false); st.koniec = 1; M.stan.koniec = true; try { localStorage.removeItem(klucz()); } catch { /* nic do usunięcia */ }
    const odp = D.pytania.filter((p) => st.flagi[`odp_${p.kod}`]), losy = osoby.filter((o) => st.znani[o.kod]).map((o) => `<li><b>${esc(o.imie)}.</b> ${esc(wariant(o.losy, o.kod))}</li>`).join('');
    M.plansza(esc(D.koniec.tytul), `<div class="gra-koniec">${wez(D.koniec.t).map((t) => `<p>${esc(t)}</p>`).join('')}${D.pytania.length ? `<h3>Odpowiedzi: ${odp.length} z ${D.pytania.length}</h3>` : ''}${odp.map((p) => `<p><b>${esc(p.pytanie)}</b> ${esc(p.odp)}</p>`).join('')}${D.czat ? '' : `<h3>Ludzie</h3><ul>${losy || '<li>Nikogo nie udało się poznać.</li>'}</ul>`}${D.koniec.po ? `<p>${esc(D.koniec.po)}</p>` : ''}</div>`, '<button type="button" data-a="odNowa">Zagraj o innej porze</button>'); el('mKoniec').classList.add('sc-start');
  }
  function akcje() {                                       // co jest pod klawiszem E
    const l = []; if (!gra) return l; for (const o of osoby) if (wNamiocie(o)) l.push([odl(o, gracz), 3.5, { n: `Zajrzyj do namiotu: ${nazwa(o)}`, czas: 0.3, f: () => otworz(o) }]); else if (o.al > 0.3 && D.czat) l.push([odl(o, gracz) - 1, 2.6, { n: `Zagadnij: ${nazwa(o)}`, czas: 0.05, f: () => CZAT.zagadnij(o) }]); else if (o.al > 0.3) l.push([odl(o, gracz) - 1, 2.6, { n: `Porozmawiaj: ${nazwa(o)}`, czas: 0.05, f: () => otworz(o) }]);
    for (const r of rzeczy) if (r.n && spelnia(r.gdy)) l.push([odl(r, gracz), (r.zasieg || 3) + (r.r || 0), { n: r.n, czas: 0.2, f: () => otworz(r) }]); return l;
  }
  const notesOtwarty = () => { const n = el('scNotes'); return (!!n && !n.hidden) || !!(el('scDzien') && !el('scDzien').hidden); }, zajety = () => gra && (!!okno || notesOtwarty());
  function klawisz(k, e) {                                 // true: klawisz zajęty przez okno misji
    if (!gra || st.koniec || M.stan.koniec) return false;
    if (okno) { if (k === 'escape') { if (okno.dowody) { okno.dowody = false; rysujOkno(); } else zamknij(); } else if (/^[1-9]$/.test(k) && !okno.dowody) { const q = opcje()[Number(k) - 1]; if (q) wybierz(q.id); } else if (k === 'n') notes(true); else if (k === 'j') dziennik(true); return true; }
    if (notesOtwarty()) { if (k === 'j') dziennik(); else if (k === 'n') notes(); else if (k === 'escape') { notes(false); dziennik(false); } return true; } if (k === 'n') { notes(true); return true; } if (k === 'j') { dziennik(true); return true; } return !!D.czat && CZAT.klawisz(k, e);
  }

  // Pozy z danych → czynności płynnego modelu (js/rdzen/plynne.js). Nieznana poza nie zatrzymuje obrazu: osoba po prostu stoi.
  const POZY = { skrzyzowane: 'zalozone', biodra: 'podparty', nasluch: 'o_sluchawka', siega: 'm_skrzynka', blat: 'miesza', pisze: 'siedzi_stol' }; let CZYN = null;
  const pozaO = (p) => { const n = POZY[p] || p || 'stoi'; return !CZYN || CZYN[n] ? n : 'stoi'; };
  async function pozy() { try { CZYN = (await import(new URL('../../../js/rdzen/plynne.js', location.href).href)).CZYNNOSCI; CZYN.siedzi ||= { tempo: 0.4, kolej: [0, 1, 2, 3] }; CZYN.siedzi_stol ||= { tempo: 0.5, kolej: [0, 1, 2, 3] }; } catch { CZYN = {}; } }
  // ---------- Rysunek w scenie ----------
  const grunt = (x, y) => Math.max(0, wysokosc(x, y));
  function doListy(lista) {
    if (!gra) return; const t = performance.now() / 1000;
    for (const r of rzeczy) if (RYS[r.rys] && odl(r, gracz) < 95 && spelnia(r.widac)) lista.push({ t: 'm', x: r.x, y: r.y, h: grunt(r.x, r.y), m: (g, x, y) => { g.save(); RYS[r.rys](g, x, y, r, t); g.restore(); } });
    for (const o of osoby) if (o.al > 0.02) lista.push({ t: 'm', x: o.x, y: o.y, h: grunt(o.x, o.y), m: (g, x, y) => {
      const p = o.idzie ? 'chod' : okno?.o === o || o.cel.p.p === 'namiot' ? 'stoi' : o.mowiDo > performance.now() && !/^siedzi/.test(o.cel.p.p || '') ? 'rozmawia' : pozaO(o.cel.p.p); g.globalAlpha = o.al; M.zaslania(x, y, o.al);
      OSOBY3D.rysujTlum(g, x, y, o.postac, { poza: p, model: { poza: p }, kat: OSOBY3D.katEkranu(o.kat), faza: o.faza, t, zegar: t, ziarno: o.nr }); g.globalAlpha = 1;
    } });
  }
  function nakladki(g) {                                   // imiona i dymki na wierzchu, żeby noc ich nie gasiła
    if (!gra || st.koniec) return; const s = cv.width / innerWidth, teraz = performance.now(), wys = widok.q / (Math.SQRT2 * A) * WZROST_PX * 1.2;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.textAlign = 'center'; dymki = dymki.filter((d) => d.kon > teraz);
    for (const o of osoby) if (o.al > 0.3 && odl(o, gracz) < (st.znani[o.kod] ? 13 : 7)) { const [x, y] = naEkranW(o.x, o.y, grunt(o.x, o.y)), t = nazwa(o); g.globalAlpha = o.al; GRA_SCENA.podpis(g, t, x, y - wys, { px: 13 * s, kol: st.znani[o.kod] ? '#b9f3fa' : '#d7cfae' }); }
    g.globalAlpha = 1; for (const d of dymki) if (d.o.al > 0.3 && odl(d.o, gracz) < 45 && d.o !== okno?.o) {
      const [x, y] = naEkranW(d.o.x, d.o.y, grunt(d.o.x, d.o.y)); GRA_SCENA.dymek(g, d.t, Math.max(140 * s, Math.min(cv.width - 140 * s, x)), y - wys - 18 * s, { px: 14 * s, maks: Math.min(250 * s, cv.width * 0.6) });
    }
    g.restore();
  }
  // Zastępcze rysunki rzeczy, póki nie ma obrazów autora. Skala: WZROST_PX to wzrost człowieka.
  const bar = (k, f) => { const n = parseInt(k.slice(1), 16); return `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(Math.max(0, Math.min(255, v * f)))).join()})`; };
  const pole = (g, p, k) => { g.fillStyle = k; g.beginPath(); p.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](a, b)); g.closePath(); g.fill(); }, cien = (g, x, y, a, b) => { g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); };
  const RYS = {
    namiot(g, x, y, r) { const k = r.kol || '#8b7f63', s = r.skala || 1, p = (l) => l.map(([a, b]) => [x + a * s * (r.lustro ? -1 : 1), y + b * s]); cien(g, x + 3, y + 1, 46 * s, 18 * s); pole(g, p([[-38, 2], [-12, -40], [10, 14]]), bar(k, 1.12)); pole(g, p([[-12, -40], [28, -52], [46, -8], [10, 14]]), bar(k, 0.78)); pole(g, p([[-24, 5], [-12, -28], [0, 11]]), '#16130e'); g.strokeStyle = bar(k, 0.5); g.lineWidth = 1.3; g.beginPath(); for (const l of [[[-12, -40], [28, -52]], [[-12, -40], [10, 14]], [[-38, 2], [-50, 8]], [[46, -8], [57, -3]], [[-4, -13], [34, -27]]]) { const [a, b] = p(l); g.moveTo(...a); g.lineTo(...b); } g.stroke(); },
    ognisko(g, x, y, r, t) {
      cien(g, x, y, 22, 10); for (let i = 0; i < 11; i++) { g.fillStyle = i % 2 ? '#5a544e' : '#48433e'; g.beginPath(); g.ellipse(x + Math.cos(i * 0.571) * 18, y + Math.sin(i * 0.571) * 9, 5, 3.6, 0, 0, 7); g.fill(); } g.strokeStyle = '#3b2818'; g.lineWidth = 4; g.lineCap = 'round'; for (const a of [0.4, 2.2, 3.9]) { g.beginPath(); g.moveTo(x + Math.cos(a) * 11, y + Math.sin(a) * 5); g.lineTo(x - Math.cos(a) * 4, y - 5); g.stroke(); }
      const m = 1 + Math.sin(t * 9) * 0.12, b = g.createRadialGradient(x, y - 5, 1, x, y - 5, 110 * m); b.addColorStop(0, 'rgba(255,175,80,.5)'); b.addColorStop(0.35, 'rgba(255,140,50,.18)'); b.addColorStop(1, 'rgba(255,120,30,0)'); g.fillStyle = b; g.fillRect(x - 130, y - 135, 260, 260); for (const [q, k] of [[2, '#d8541a'], [1.4, '#f08a2c'], [0.8, '#ffd27a']]) { g.fillStyle = k; g.beginPath(); g.moveTo(x - 6 * q, y); g.quadraticCurveTo(x - 5 * q, y - 9 * q, x + Math.sin(t * 7 + q) * 2.5, y - 20 * q * m); g.quadraticCurveTo(x + 6 * q, y - 8 * q, x + 6 * q, y); g.fill(); }
    },
    skrzynie(g, x, y, r) { const b = (a, c, s, k) => { pole(g, [[x + a - 11 * s, y + c - 6 * s], [x + a, y + c], [x + a, y + c - 13 * s], [x + a - 11 * s, y + c - 19 * s]], bar(k, 0.85)); pole(g, [[x + a + 11 * s, y + c - 6 * s], [x + a, y + c], [x + a, y + c - 13 * s], [x + a + 11 * s, y + c - 19 * s]], bar(k, 0.62)); pole(g, [[x + a - 11 * s, y + c - 19 * s], [x + a, y + c - 13 * s], [x + a + 11 * s, y + c - 19 * s], [x + a, y + c - 25 * s]], bar(k, 1.12)); }, k = r.kol || '#7a6a4a'; cien(g, x, y, 30, 12); b(-12, -6, 1, k); b(11, -5, 1.15, '#5f6a5a'); b(-2, 4, 1, k); },
    drewno(g, x, y) { cien(g, x, y, 26, 10); for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) { const a = x - 16 + i * 9 + r * 4.5, b = y - 2 - r * 7; g.strokeStyle = '#5b4028'; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(a, b); g.lineTo(a + 15, b - 8); g.stroke(); g.fillStyle = '#b58a58'; g.beginPath(); g.ellipse(a, b, 3.6, 3.8, 0, 0, 7); g.fill(); } },
    stol(g, x, y, r) { cien(g, x, y, 28, 11); g.strokeStyle = '#3c3a38'; g.lineWidth = 2.4; for (const [a, b] of [[-20, 0], [0, 9], [20, 0], [0, -8]]) { g.beginPath(); g.moveTo(x + a, y + b); g.lineTo(x + a * 0.96, y + b - 16); g.stroke(); } pole(g, [[x - 25, y - 17], [x, y - 5], [x + 25, y - 17], [x, y - 29]], r.kol || '#c9cdc8'); pole(g, [[x - 25, y - 17], [x, y - 5], [x, y - 2], [x - 25, y - 14]], '#8d918d'); g.fillStyle = '#a13a32'; g.fillRect(x - 3, y - 22, 7, 5); g.fillStyle = '#e9efe9'; g.fillRect(x - 12, y - 19, 6, 3); },
    palisada(g, x, y) { cien(g, x, y, 48, 12); for (let i = 0; i < 11; i++) { const a = x - 44 + i * 8.6, b = y - 10 + i * 2, h = 32 + (i * 7) % 9; g.fillStyle = i % 2 ? '#5f452c' : '#6d5135'; g.fillRect(a, b - h, 7.4, h); pole(g, [[a, b - h], [a + 3.7, b - h - 8], [a + 7.4, b - h]], '#8a6a45'); } g.strokeStyle = '#3a2a1a'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x - 45, y - 26); g.lineTo(x + 50, y - 5); g.stroke(); },
    wrak(g, x, y) { cien(g, x, y, 130, 40); pole(g, [[x - 118, y - 8], [x - 150, y + 8], [x - 120, y + 12], [x - 80, y + 18]], '#4d3b2b'); pole(g, [[x - 118, y - 8], [x - 86, y - 46], [x + 24, y - 62], [x + 96, y - 30], [x + 112, y + 6], [x + 20, y + 22], [x - 80, y + 18]], '#6e6f6c'); pole(g, [[x - 86, y - 46], [x + 24, y - 62], [x + 96, y - 30], [x - 14, y - 20]], '#8b8c86'); g.strokeStyle = '#3e403f'; g.lineWidth = 2; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(x - 70 + i * 28, y - 44 - i * 2); g.lineTo(x - 64 + i * 28, y + 14); g.stroke(); } pole(g, [[x - 44, y - 12], [x - 22, y - 30], [x + 20, y - 26], [x + 10, y + 6], [x - 34, y + 6]], '#191a1b'); pole(g, [[x + 60, y - 36], [x + 92, y - 82], [x + 104, y - 78], [x + 92, y - 30]], '#585a59'); g.fillStyle = '#b5622e'; g.fillRect(x + 30, y - 22, 46, 5); },
    kamienie(g, x, y, r) { const n = r.ile || 14; for (let i = 0; i < n; i++) { const a = i / n * 6.283, q = x + Math.cos(a) * 105, p = y + Math.sin(a) * 52, h = 17 + (i * 5) % 8; cien(g, q + 2, p, 11, 5); pole(g, [[q - 8, p], [q - 6, p - h], [q + 1, p - h - 5], [q + 7, p - h + 3], [q + 9, p]], '#7c7d7a'); pole(g, [[q + 1, p - h - 5], [q + 7, p - h + 3], [q + 9, p], [q + 2, p]], '#5d5e5c'); } },
    maszt(g, x, y, r, t) { cien(g, x, y, 26, 11); pole(g, [[x - 20, y - 4], [x, y + 6], [x + 20, y - 4], [x + 16, y - 24], [x - 16, y - 24]], '#4c5357'); g.strokeStyle = '#8d979b'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 9, y - 22); g.lineTo(x, y - 190); g.lineTo(x + 9, y - 22); for (let i = 0; i < 7; i++) { const a = i / 7, b = (i + 1) / 7; g.moveTo(x - 9 * (1 - a), y - 22 - 168 * a); g.lineTo(x + 9 * (1 - b), y - 22 - 168 * b); } g.stroke(); g.fillStyle = `rgba(255,70,50,${Math.sin(t * 2.4) > 0.6 ? 1 : 0.35})`; g.beginPath(); g.arc(x, y - 192, 4, 0, 7); g.fill(); g.fillStyle = '#7fe6c0'; g.fillRect(x - 7, y - 17, 14, 6); },
    sluza(g, x, y) { cien(g, x, y, 60, 22); pole(g, [[x - 62, y + 6], [x - 40, y - 34], [x + 6, y - 50], [x + 52, y - 30], [x + 66, y + 8], [x, y + 20]], '#6b6152'); pole(g, [[x - 22, y + 10], [x - 22, y - 24], [x + 6, y - 32], [x + 26, y - 22], [x + 26, y + 10]], '#3d4346'); pole(g, [[x - 15, y + 8], [x - 15, y - 18], [x + 6, y - 25], [x + 19, y - 17], [x + 19, y + 8]], '#596166'); g.fillStyle = '#8a7f6b'; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(x - 30 + i * 8, y + 10 + (i * 3) % 6, 9, 5, 0, 0, 7); g.fill(); } },
    skaly(g, x, y, r) { const k = r.kol || '#77746c'; cien(g, x, y, 50, 18); for (const [a, b, s] of [[-24, -6, 1], [18, -8, 1.3], [0, 6, 0.8]]) { pole(g, [[x + a - 20 * s, y + b], [x + a - 14 * s, y + b - 22 * s], [x + a + 2 * s, y + b - 30 * s], [x + a + 17 * s, y + b - 16 * s], [x + a + 21 * s, y + b + 2]], bar(k, 1.05)); pole(g, [[x + a + 2 * s, y + b - 30 * s], [x + a + 17 * s, y + b - 16 * s], [x + a + 21 * s, y + b + 2], [x + a + 3 * s, y + b + 3]], bar(k, 0.7)); } },
  };

  // ---------- Holomapa i pasek kierunków ----------
  const kolM = (k) => (k === 'oboz' ? '#ffb050' : '#b9f3fa');
  const znaki = () => [...st.miejsca.map((k) => ({ x: D.miejsca[k].x, y: D.miejsca[k].y, n: D.miejsca[k].nazwa.toLowerCase(), kol: kolM(k), i: 0 })), ...(M.stan.punkt ? [{ ...M.stan.punkt, n: 'cel', kol: '#ffffff', i: 7 }] : [])];
  function naMapie(znacznik) {
    if (!gra) return; for (const k of st.miejsca) { const kto = k === 'oboz' ? [] : osoby.flatMap((o) => (st.widziani[o.kod] || []).filter((q) => q.m === k).slice(-1).map((q) => `${nazwa(o)} ${hm(q.g)}`)); znacznik(D.miejsca[k].x, D.miejsca[k].y, kolM(k), `${D.miejsca[k].nazwa.toUpperCase()}${kto.length ? ` (${kto.join(', ')})` : ''}`, 'romb'); }
  }
  const bezpieczne = (x, y) => Math.hypot(x - st.x, y - st.y) < (D.oboz_r || 26);
  return { get akt() { return !!st; }, get dane() { return D; }, get stan() { return st; }, osoby: () => osoby, wczytaj, przygotuj, wyborPory, start, krok, krysztal, padl, akcje, klawisz, zajety, zamknij: () => { if (okno) zamknij(); else if (notesOtwarty()) { notes(false); dziennik(false); } }, doListy, nakladki, znaki, naMapie, bezpieczne, polana, wRzeczy, skutki, otworz, godzina };
})();
