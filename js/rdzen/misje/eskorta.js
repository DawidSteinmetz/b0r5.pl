'use strict';
// Eskorta szturmowców (premium, narzedzia/misje/PROJEKT.md): kompani w pancerzach nie czekają na statku, tylko idą przy oficerze, strzelają do tego, co go
// atakuje, i zasłaniają go własnym ciałem. To ci sami ludzie, których gracz przejmuje po śmierci (stan.zaloga). Wszystko liczy przeglądarka,
// serwer nie dostaje żadnych dodatkowych zapytań. Ranny szturmowiec pada i po chwili wstaje: nikt z eskorty nie ginie na stałe.
globalThis.ESKORTA = (() => {
  const ILU = 3, WSTAJE = 25, BRON = { um: 'bron_ciezka', cecha: 'zwinnosc', obr: 6, kryt: 3, zasieg: 45, tempo: 2.4, barwa: '#ff5a3c', przebicie: 0 };
  const SZYK = [[-1.2, -2.6], [-1.2, 2.6], [-3.6, 0.3]], ZAPAS = [[2.4, -2.8], [2.6, 2.6], [-3.4, 0.4]];      // [przód, prawo] w m: w marszu klin za oficerem, na postoju trójkąt wokół
  let K = null, ludzie = new Map();                        // osoba z załogi → { x, y, kat, krok, v, … }
  const start = (kontekst) => { K = kontekst; };
  const szturmowiec = (z) => z.wyglad?.gora === 'szturmowiec' || z.wyglad?.caly === 'szturmowiec' || z.wyglad?.caly?.startsWith('elita_');
  const klucz = (z) => z.id || z;
  const zostaja = new Set();                               // kto pilnuje statku (wybór w oknie załogi)
  const sklad = () => (K.mojaEskorta?.() ?? K.stan.zaloga.filter((z) => !zostaja.has(klucz(z)))).filter(szturmowiec).slice(0, ILU);      // na wyprawie: przydział dowódcy albo kuriera
  function rola(z, idzie) { if (!idzie) { zostaja.add(klucz(z)); for (const w of K.stan.zaloga.filter(szturmowiec)) if (w !== z && !ludzie.has(klucz(w))) zostaja.add(klucz(w)); return; } const l = sklad(); if (!l.includes(z)) { if (l.length >= ILU) zostaja.add(klucz(l[l.length - 1])); for (const w of K.stan.zaloga.filter(szturmowiec)) if (w !== z && !l.includes(w)) zostaja.add(klucz(w)); } zostaja.delete(klucz(z)); }
  const zywi = () => [...ludzie.values()].filter((q) => q.pada <= 0);

  function wstaw(q, i) {                                   // obok oficera, na wolnym miejscu
    const { x, y } = gracz, w = K.warta(i); if (w) { q.x = w[0]; q.y = w[1]; q.v = 0; q.idzie = false; return; } for (let n = 0; n < 24; n++) { const a = K.stan.kat + Math.PI + (i - 1) * 0.9 + n * 0.7, d = 2.4 + n * 0.25, nx = x + Math.cos(a) * d, ny = y + Math.sin(a) * d; if (K.swiat.mozna(nx, ny, nx, ny)) { q.x = nx; q.y = ny; q.v = 0; q.idzie = false; return; } } q.x = x; q.y = y;
  }
  // Trap: eskorta wsiada za oficerem i wysiada przed nim, po kolei. q.trap: { faza: 'wchodzi' | 'srodek' | 'schodzi', f, b } w układzie statku.
  const V_TRAP = 4, wejsciem = () => STATEK3D.gotowy(), wolnyTrap = (f, ja) => ![...ludzie.values()].some((w) => w !== ja && w.trap && w.trap.faza !== 'srodek' && Math.abs(w.trap.f - f) < 1.9);
  function naPoklad() { if (wejsciem()) for (const q of ludzie.values()) { q.trap = { faza: 'srodek', f: STATEK3D.WNETRZE, b: 0 }; q.cel = null; q.v = 0; [q.x, q.y] = STATEK3D.naSwiat(STATEK3D.WNETRZE, 0); } }
  const wyszli = () => ![...ludzie.values()].some((q) => q.trap && (q.trap.faza === 'srodek' || q.trap.f > -12));
  function trap(q, dt) {                                   // zwraca true, gdy tą klatką rządzi trap
    if (!wejsciem()) return false; const za = POKLAD.zaMna(), t = q.trap;
    if (!t) {
      // Kolejka: każdy staje na osi statku za stopą trapu, chwilę czeka i wchodzi dopiero, gdy poprzedni jest już na trapie. Z boku nikt nie celuje w trap.
      if (!za) { q.czekaT = 0; return false; } q.cel = null; q.celujeT = 0; const d = STATEK3D.naSwiat(STATEK3D.STOPA, 0), kol = [...ludzie.values()].filter((w) => !w.trap).sort((a, b) => a.nr - b.nr), nr = kol.indexOf(q);
      const k = STATEK3D.naSwiat(STATEK3D.STOPA - 2.6 - nr * 1.7, 0), dk = Math.hypot(k[0] - q.x, k[1] - q.y), odl = Math.hypot(d[0] - q.x, d[1] - q.y); if ((q.drT = (q.drT || 0) - dt) <= 0) { q.drT = 0.5; q.dr = STATEK3D.droga(q.x, q.y)[0] || d; }
      if (nr === 0 && q.czekaT >= 0.7 && wolnyTrap(STATEK3D.STOPA, q)) { if (odl < 1.2) { q.trap = { faza: 'wchodzi', f: STATEK3D.STOPA, b: 0 }; q.czekaT = 0; } else idz(q, ...d, 3.5, dt); return true; }
      if (dk < 0.6) { q.v = 0; q.czekaT = (q.czekaT || 0) + dt; obroc(q, STATEK3D.kurs(ladownik.x, ladownik.y), dt * 8); return true; }
      idz(q, ...(dk < 4 ? k : q.dr), 5.5, dt); return true;
    }
    if (t.faza === 'srodek') { q.v = 0; q.rany = 0; if (za || !wolnyTrap(STATEK3D.WNETRZE, q)) return true; t.faza = 'schodzi'; t.b = [-0.5, 0.5, 0][q.nr % 3]; }
    if (t.faza === 'wchodzi' && !za && POKLAD.s.faza !== 'wchodzi') t.faza = 'schodzi';
    const w = t.faza === 'wchodzi', kat = STATEK3D.kurs(ladownik.x, ladownik.y) + (w ? 0 : Math.PI); t.f += (w ? 1 : -1) * V_TRAP * dt / STATEK3D.SKALA; if (w) t.b *= Math.max(0, 1 - dt * 4); [q.x, q.y] = STATEK3D.naSwiat(t.f, t.b); q.v = V_TRAP; q.krok += V_TRAP * dt * 2.2; obroc(q, kat, dt * 12);
    if (w && t.f >= STATEK3D.WNETRZE) t.faza = 'srodek'; else if (!w && t.f <= STATEK3D.STOPA - 0.5) q.trap = null; return true;
  }
  function idz(q, cx, cy, v, dt) {                         // krok z omijaniem przeszkód
    const d = Math.hypot(cx - q.x, cy - q.y); if (d < 0.02) { q.v = 0; return; } const s = Math.min(d, v * dt), k0 = Math.atan2(cy - q.y, cx - q.x);
    for (const a of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) { const k = k0 + a * (q.nr % 2 ? 1 : -1), nx = q.x + Math.cos(k) * s, ny = q.y + Math.sin(k) * s; if (!K.swiat.mozna(nx, ny, q.x, q.y)) continue; q.x = nx; q.y = ny; q.v = v; q.krok += s * 2.2; if (!q.cel) obroc(q, k, dt * 9); return; }
    q.v = 0;
  }
  function obroc(q, kat, s) { q.kat += Math.atan2(Math.sin(kat - q.kat), Math.cos(kat - q.kat)) * Math.min(1, s); }
  function wybierzCel(q) {                                 // cel oficera, potem najbliższe stworzenie, które już atakuje. Spokojnych zwierząt nie rusza
    const s = K.stan, d = (m) => Math.hypot(m.x - q.x, m.y - q.y), dobry = (m) => m && m.rany > 0 && m.g.lista.includes(m) && d(m) < BRON.zasieg && m.al > 0.3;
    const l = STWORZENIA.wszystkie().filter((m) => m.g.stan === 'walka' && dobry(m)).sort((a, b) => d(a) - d(b)); return l[0] && d(l[0]) < 9 ? l[0] : dobry(s.cel) ? s.cel : l[0] || null;
  }
  function strzel(q, m) {
    const d = Math.hypot(m.x - q.x, m.y - q.y), ps = WALKA.postawa(q.biodro, q.v > 0.3, q.stoiT, d), w = WALKA.atak(q.osoba, BRON, m.gat, d, { premie: ps.premie, przeszkody: ps.przeszkody }, K.los); q.strzalT = BRON.tempo * ps.tempo * (0.85 + K.los() * 0.4); if (!w) return;
    q.odStrzalu = performance.now(); const kx = Math.cos(q.kat), ky = Math.sin(q.kat), boki = w.trafil ? 0 : (K.los() - 0.5) * 2.6 + (K.los() < 0.5 ? -0.9 : 0.9), dal = w.trafil ? 0 : 7;
    K.stan.strzaly.push({ a: [q.x + kx * 1.1, q.y + ky * 1.1, Math.max(0, wysokosc(q.x, q.y)) + (q.biodro ? 1.25 : 2)], b: [m.x - ky * boki + kx * dal, m.y + kx * boki + ky * dal, Math.max(0, wysokosc(m.x, m.y)) + m.gat.wys * 0.9], t: 0, barwa: BRON.barwa });
    K.dzwiek('strzal'); STWORZENIA.zaalarmuj(q.x, q.y, 70); if (!w.trafil) K.napis(m, 'pudło', [170, 170, 165]); else if (!w.obr) K.napis(m, 'pancerz', [170, 190, 210]); else K.zadaj(m, w.obr, w.kryt);
  }
  function krok(dt) {
    if (!K) return; const s = K.stan, l = sklad(), jest = new Set(l.map(klucz)); for (const k of ludzie.keys()) if (!jest.has(k)) ludzie.delete(k);
    if (!s.postac || LOT.l.wl) return; const idzieOficer = s.stoiT < 0.35, c = Math.cos(s.kat), sn = Math.sin(s.kat);
    l.forEach((z, i) => {
      let q = ludzie.get(klucz(z)); if (!q) { const o = K.osoba(z); q = { nr: i, zrodlo: z, osoba: o, p: { wyglad: z.wyglad, plecak3d: LADUNEK.rozmiar(z), rolki: SPRZET.rolki(LADUNEK.nosi(z)) }, imie: o.imie, rany: 0, prog: o.progBazowy, kat: s.kat, krok: i * 2, v: 0, pada: 0, strzalT: 1 + i * 0.5, stoiT: 0, celujeT: 0, odStrzalu: -1e9, x: 0, y: 0 }; ludzie.set(klucz(z), q); wstaw(q, i); if (wejsciem() && (POKLAD.zaMna() || (K.bylo && Math.hypot(ladownik.x - gracz.x, ladownik.y - gracz.y) < 80))) q.trap = { faza: 'srodek', f: STATEK3D.WNETRZE, b: 0 }; }      // nowy w szyku wychodzi ze statku
      q.nr = i; if (q.zrodlo !== z) { q.zrodlo = z; q.p.plecak3d = LADUNEK.rozmiar(z); q.p.rolki = SPRZET.rolki(LADUNEK.nosi(z)); } const odl = Math.hypot(q.x - gracz.x, q.y - gracz.y); if (odl > 110 || (odl > 60 && !q.trap && !POKLAD.zajety())) { q.trap = null; wstaw(q, i); return; }      // lot, transport
      if (q.pada > 0) { q.v = 0; q.pada -= dt; if (q.pada <= 0) { q.rany = Math.ceil(q.prog / 2); K.zapis(`${q.imie} wstaje i wraca do szyku.`); } return; }
      if (trap(q, dt)) return;
      if (K.przyPromie() && q.rany) q.rany = 0;            // na statku opatruje się sam
      q.cel = wybierzCel(q); q.strzalT -= dt; q.celujeT = q.cel ? 0.6 : q.celujeT - dt;
      const sz = idzieOficer || q.cel ? SZYK[i] : ZAPAS[i], wt = K.warta(i), px = wt ? wt[0] : gracz.x + c * sz[0] - sn * sz[1], py = wt ? wt[1] : gracz.y + sn * sz[0] + c * sz[1], d = Math.hypot(px - q.x, py - q.y);
      q.idzie = q.cel && odl < 11 ? false : q.idzie ? d > 0.35 : d > (idzieOficer ? 0.9 : 1.8);
      if (q.idzie) idz(q, px, py, Math.min(9.4, (s.cicho ? 1.6 : 2.4) + d * 1.5), dt); else q.v = 0; q.stoiT = q.v > 0.2 ? 0 : q.stoiT + dt; q.biodro = q.v > 0.2 || (q.cel && Math.hypot(q.cel.x - q.x, q.cel.y - q.y) < 7);      // z bliska nie ma czasu przymierzyć
      for (const w of ludzie.values()) if (w !== q) { const ex = q.x - w.x, ey = q.y - w.y, e = Math.hypot(ex, ey); if (e < 1.1 && e > 0.01) { const nx = q.x + ex / e * dt * 1.4, ny = q.y + ey / e * dt * 1.4; if (K.swiat.mozna(nx, ny, q.x, q.y)) { q.x = nx; q.y = ny; } } }
      if (q.cel) { obroc(q, Math.atan2(q.cel.y - q.y, q.cel.x - q.x), dt * 10); if (q.strzalT <= 0 && (q.stoiT > 0.4 || q.biodro)) strzel(q, q.cel); }
      else if (!q.idzie) obroc(q, s.kat + [-0.9, 0.9, Math.PI][i] * (q.stoiT > 2 ? 1 : 0), dt * 3);      // na postoju każdy pilnuje swojej strony
    }); K.bylo = true;
  }
  // Stworzenie skacze na oficera: stojący najbliżej szturmowiec może przyjąć cios. Zwraca true, gdy przyjął.
  function zaslania(m) {
    if (!K) return false; const q = zywi().filter((w) => Math.hypot(w.x - gracz.x, w.y - gracz.y) < 4.5).sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y))[0]; if (!q || K.los() > 0.5) return false;
    const w = WALKA.atak(m.gat, m.gat.atak, { pancerz: q.osoba.cechy.krzepa + 3, obrona: 1 }, 1, {}, K.los); if (!w) return false; if (!w.trafil || !w.obr) { K.napis(q, w.trafil ? 'pancerz' : 'pudło', [170, 190, 210]); return true; }
    q.rany += w.obr; K.napis(q, `−${w.obr}`, [255, 150, 110]); K.dzwiek('tep'); if (q.rany >= q.prog) { q.pada = WSTAJE; q.padT = performance.now(); q.v = 0; q.cel = null; K.zapis(`${q.imie} zasłonił cię i padł. Dojdzie do siebie za chwilę.`, 'zle'); } return true;
  }
  function doListy(lista) {
    if (!K || LOT.l.wl) return; for (const q of ludzie.values()) if (q.trap?.faza !== 'srodek') lista.push({ t: 'm', x: q.x, y: q.y, h: q.trap ? STATEK3D.hTrapu(q.trap.f) : wysokosc(q.x, q.y), widac: q.trap ? 0 : undefined, m: (g, x, y) => {
      const t = performance.now() / 1000, lezy = q.pada > 0, walczy = !lezy && q.celujeT > 0, rusza = q.v > 0.3, marsz = q.v > 6 ? 'bieg_karabin' : K.stan.cicho ? 'skrada_karabin' : 'chod_karabin', od = (performance.now() - q.odStrzalu) / 1000;
      K.zaslon(x, y); const poza = lezy ? 'ginie' : walczy ? 'celuje' : rusza ? 'chod' : 'stoi', model = lezy ? { poza: 'ginie' } : { poza: walczy ? (q.biodro ? 'z_biodra' : 'celuje_strzal') : rusza ? marsz : 'straz_stoi', strzal: walczy ? od : undefined, dol: walczy && rusza ? marsz : undefined };
      OSOBY3D.rysujTlum(g, x, y, q.p, { poza, model, kat: K.katEkranu(q.kat), faza: q.krok, t: lezy ? (performance.now() - q.padT) / 1000 : t + q.nr * 1.7, zegar: t, ziarno: q.nr });
      if (q.rany > 0 && !lezy) { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x - 13, y - 46, 26, 5); g.fillStyle = '#d8e2ea'; g.fillRect(x - 12, y - 45, 24 * Math.max(0, 1 - q.rany / q.prog), 3); }
    } });
  }
  return { ILU, naPoklad, wyszli, rola, start, krok, doListy, zaslania, szturmowiec, get ludzie() { return [...ludzie.values()]; }, zeruj() { ludzie.clear(); } };
})();
