'use strict';
// Stworzenia wypraw (narzedzia/misje/PROJEKT.md 6): gatunki z ziarna planety, stada i watahy w kratkach terenu, zachowanie
// i rysunek. Istnieją tylko wokół gracza. Ta sama kratka daje zawsze tę samą grupę; pamiętamy jedynie, ile z niej zginęło.
globalThis.STWORZENIA = (() => {
  const KRATKA = 300, BLISKO = 190, DALEKO = 290;         // m: bok kratki, budzenie i zapominanie grupy
  const D = { grupy: new Map(), zabite: {}, cialaId: 0, swiat: null, los: Math.random, dodatkowe: [] };
  const SYLABY = [['Kar', 'Veth', 'Mur', 'Osk', 'Tar', 'Gri', 'Zul', 'Nar'], ['ak', 'or', 'ish', 'un', 'esh', 'ar', 'ol'], ['', 'ak', 'is', 'un', 'or']];
  let gatunki = null, gatZiarno = null;

  // Dwa gatunki planety: wataha drapieżników i stado roślinożerców. Wymiary w metrach; skala postaci na ekranie jest większa niż terenu.
  function gatunkiPlanety() {
    if (gatunki && gatZiarno === S) return gatunki;
    const imie = (n) => SYLABY.map((l, i) => l[hash(S + 700, n, i) % l.length]).join(''), f = (n, a, b) => a + los(S + 701, n, 0) * (b - a), r = P.g.rosliny;
    const ciemny = mieszaj([92, 74, 62], [58, 62, 78], los(S + 702, 1, 0)), jasny = mieszaj(mieszaj([168, 138, 98], [128, 132, 112], los(S + 702, 2, 0)), r, 0.18);
    gatunki = {
      drapieznik: { kl: 'drapieznik', nazwa: imie(1), opis: 'drapieżnik stadny', dl: f(1, 1.5, 1.8), wys: f(2, 0.8, 0.95), gr: 0.25, szyja: 0.32, ogon: f(3, 0.7, 1.1), kol: ciemny, kol2: mieszaj(ciemny, [214, 112, 52], 0.55),
        rany: 8, pancerz: 1, obrona: 0, cechy: { krzepa: 3, zwinnosc: 3 }, um: { bijatyka: 1 }, v: 6.6, kolce: true,
        atak: { cecha: 'krzepa', um: 'bijatyka', obr: 4, kryt: 3, wrecz: true, tempo: 2.3 }, skora: 'skóra drapieżnika', wartosc: 40 },
      roslinozerca: { kl: 'roslinozerca', nazwa: imie(2), opis: 'roślinożerca stadny', dl: f(4, 2, 2.4), wys: f(5, 1.4, 1.65), gr: 0.36, szyja: f(6, 0.5, 1), ogon: 0.35, kol: jasny, kol2: mieszaj(jasny, [240, 232, 210], 0.5),
        rany: 12, pancerz: 1, obrona: 0, cechy: { krzepa: 3, zwinnosc: 2 }, um: {}, v: 7.6, rogi: true, skora: 'skóra roślinożercy', wartosc: 20 },
    };
    gatZiarno = S; return gatunki;
  }

  // Grupa kratki (i, j) z ziarna albo null. Wszystko w metrach świata.
  function grupaKratki(i, j) {
    const r = los(SP + 710, i, j); if (r > 0.82) return null;
    const kl = r < 0.3 ? 'drapieznik' : 'roslinozerca';
    for (let k = 0; k < 6; k++) {
      const x = (i + 0.15 + los(SP + 711, i, j * 8 + k) * 0.7) * KRATKA, y = (j + 0.15 + los(SP + 712, i, j * 8 + k) * 0.7) * KRATKA;
      if (D.swiat.dobreMiejsce(x, y, kl)) return { kl, x, y, ile: kl === 'drapieznik' ? 2 + hash(SP + 713, i, j) % 2 : 4 + hash(SP + 713, i, j) % 5 };
    }
    return null;
  }
  function zaloz(klucz, q) {
    const gat = gatunkiPlanety()[q.kl], ile = q.ile - (D.zabite[klucz] || 0), g = { klucz, gat, x: q.x, y: q.y, stan: 'spokoj', t: 0, lista: [], straznik: !!q.straznik };
    for (let n = 0; n < ile; n++) {
      const a = los(SP + 714, n, q.ile) * 6.283, d = 2 + los(SP + 715, n, q.ile) * (q.kl === 'drapieznik' ? 5 : 11);
      g.lista.push({ id: `${klucz}:${n}`, g, gat, x: q.x + Math.cos(a) * d, y: q.y + Math.sin(a) * d, kat: a + 2, v: 0, krok: n * 1.7, rany: gat.rany, maks: gat.rany, skutki: {}, stan: 'spokoj', t: los(SP + 716, n, 0) * 5, cel: null, nr: n, skala: 0.88 + los(SP + 717, n, q.ile) * 0.24, atakT: 0.6 + n * 0.7 });
    }
    D.grupy.set(klucz, g); return g;
  }
  function wokol(x, y) {                                   // budzi grupy w pobliżu, zapomina dalekie
    const ci = Math.floor(x / KRATKA), cj = Math.floor(y / KRATKA);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const kl = `${ci + a},${cj + b}`; if (D.grupy.has(kl)) continue;
      const q = grupaKratki(ci + a, cj + b); if (!q || Math.hypot(q.x - x, q.y - y) > BLISKO || (D.zabite[kl] || 0) >= q.ile) continue;
      if (!D.swiat.bezpieczne(q.x, q.y)) zaloz(kl, q);
    }
    for (const q of D.dodatkowe) if (!D.grupy.has(q.klucz) && (D.zabite[q.klucz] || 0) < q.ile && Math.hypot(q.x - x, q.y - y) < BLISKO) zaloz(q.klucz, q);
    for (const [kl, g] of D.grupy) if (!g.lista.length || g.lista.every((m) => Math.hypot(m.x - x, m.y - y) > DALEKO)) D.grupy.delete(kl);
  }
  // Grupy widziane z daleka (lornetka, horyzont): tylko z ziarna, bez budzenia.
  function daleko(x, y, promien) {
    const w = [], n = Math.ceil(promien / KRATKA), ci = Math.floor(x / KRATKA), cj = Math.floor(y / KRATKA);
    for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) {
      const kl = `${ci + a},${cj + b}`, q = !D.grupy.has(kl) && grupaKratki(ci + a, cj + b); if (!q || (D.zabite[kl] || 0) >= q.ile) continue;
      const d = Math.hypot(q.x - x, q.y - y); if (d <= promien) w.push({ ...q, d, ile: q.ile - (D.zabite[kl] || 0) });
    }
    for (const g of D.grupy.values()) if (g.lista.length) w.push({ kl: g.gat.kl, x: g.lista[0].x, y: g.lista[0].y, d: Math.hypot(g.lista[0].x - x, g.lista[0].y - y), ile: g.lista.length });
    return w;
  }
  const wszystkie = () => [...D.grupy.values()].flatMap((g) => g.lista);

  function idz(m, dx, dy, v, dt) {                         // krok z omijaniem przeszkód; zwraca, czy ruszył
    const d = Math.hypot(dx, dy); if (d < 0.05) { m.v *= 0.8; return false; }
    v *= WALKA.tempoRuchu(m); if (!v) { m.v = 0; return false; }
    for (const a of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
      const k = Math.atan2(dy, dx) + a * (m.nr % 2 ? 1 : -1), nx = m.x + Math.cos(k) * v * dt, ny = m.y + Math.sin(k) * v * dt;
      if (!D.swiat.mozna(nx, ny, m.x, m.y)) continue;
      m.x = nx; m.y = ny; m.v = v; m.krok += v * dt * 2.6; obroc(m, k, dt * 9); return true;
    }
    m.v = 0; return false;
  }
  function obroc(m, kat, k) { const d = Math.atan2(Math.sin(kat - m.kat), Math.cos(kat - m.kat)); m.kat += d * Math.min(1, k); }
  function zaalarmuj(x, y, promien) { for (const g of D.grupy.values()) if (g.stan === 'spokoj' && g.lista.some((m) => Math.hypot(m.x - x, m.y - y) < promien)) { g.stan = 'czujna'; g.t = 0.5; } }

  // Krok grupy. c: gracz { x, y, zywy, halas (m: z jak daleka go słychać) }. Zdarzenia zwraca przez swiat.atakuje(m) i swiat.warknal(g).
  function krokGrupy(g, c, dt) {
    g.t -= dt; const naj = Math.min(...g.lista.map((m) => Math.hypot(m.x - c.x, m.y - c.y))), drap = g.gat.kl === 'drapieznik';
    if (g.stan === 'spokoj' && c.zywy && naj < (drap ? 30 : 34)) {
      const czuje = g.lista.some((m) => { const d = Math.hypot(m.x - c.x, m.y - c.y); return d < c.halas || (d < (drap ? 28 : 34) * (c.widok ?? 1) && D.swiat.widac(m.x, m.y)); });
      if (czuje) { g.stan = 'czujna'; g.t = drap ? 1.4 : 0.6; D.swiat.warknal(g); }
    }
    if (g.stan === 'czujna' && g.t <= 0) { g.stan = drap ? 'walka' : 'ucieka'; g.t = drap ? 30 : 7; }
    if (g.stan === 'walka' && (!c.zywy || naj > 62 || Math.hypot(g.lista[0].x - g.x, g.lista[0].y - g.y) > (g.straznik ? 75 : 130))) { g.stan = 'wraca'; g.t = 9; }
    if (g.stan === 'ucieka' && g.t <= 0) { g.stan = naj < 40 && !drap ? 'ucieka' : 'wraca'; g.t = g.stan === 'ucieka' ? 4 : 8; }
    if (g.stan === 'wraca' && g.t <= 0) { g.stan = 'spokoj'; }
    const bije = g.lista.filter((m) => m.stan === 'skok' || m.stan === 'przyczaja').length; let wolne = Math.max(0, (g.straznik ? 2 : 1) + (g.lista.length > 3 ? 1 : 0) - bije);
    for (const m of [...g.lista]) {
      const krew = WALKA.skutkiKrok(m, dt); if (krew) D.swiat.rani(m, krew, 'krwawi');
      if (m.rany <= 0) continue;
      const dx = c.x - m.x, dy = c.y - m.y, d = Math.hypot(dx, dy); m.t -= dt; m.atakT -= dt; m.blysk = Math.max(0, (m.blysk || 0) - dt);
      for (const q of g.lista) if (q !== m) { const ex = m.x - q.x, ey = m.y - q.y, e = Math.hypot(ex, ey); if (e < 1.5 && e > 0.01) { const nx = m.x + ex / e * dt * 1.5, ny = m.y + ey / e * dt * 1.5; if (D.swiat.mozna(nx, ny, m.x, m.y)) { m.x = nx; m.y = ny; } } }
      if (m.skutki.ogluszony) { m.stan = 'stoi'; m.v = 0; continue; }
      if (g.stan === 'spokoj') {                           // pasie się albo krąży wokół gniazda
        if (m.t <= 0) { m.t = 3 + D.los() * 6; const a = D.los() * 6.283, r = D.los() * (drap ? 9 : 16); m.cel = D.los() < 0.6 ? [g.x + Math.cos(a) * r, g.y + Math.sin(a) * r] : null; }
        if (m.cel && Math.hypot(m.cel[0] - m.x, m.cel[1] - m.y) > 0.8) idz(m, m.cel[0] - m.x, m.cel[1] - m.y, drap ? 1.5 : 1, dt); else { m.cel = null; m.v = 0; }
        m.stan = m.v ? 'idzie' : 'pasie'; continue;
      }
      if (g.stan === 'czujna') { m.v = 0; m.stan = 'stoi'; obroc(m, Math.atan2(dy, dx), dt * 6); continue; }
      if (g.stan === 'ucieka') { m.stan = 'idzie'; const a = Math.atan2(-dy, -dx) + (m.nr % 3 - 1) * 0.25; idz(m, Math.cos(a), Math.sin(a), g.gat.v, dt); continue; }
      if (g.stan === 'wraca') { m.stan = 'idzie'; if (Math.hypot(g.x - m.x, g.y - m.y) > 4) idz(m, g.x - m.x, g.y - m.y, g.gat.v * 0.55, dt); else m.v = 0; m.rany = Math.min(m.maks, m.rany + dt * 0.4); continue; }
      // Walka: najwyżej dwa naraz skaczą, reszta okrąża i czeka na swoją kolej.
      if (m.stan === 'przyczaja') { m.v = 0; obroc(m, Math.atan2(dy, dx), dt * 10); if (m.t <= 0) { m.stan = 'skok'; m.t = 0.34; m.sk = [Math.cos(Math.atan2(dy, dx)), Math.sin(Math.atan2(dy, dx))]; m.trafil = false; } continue; }
      if (m.stan === 'skok') {
        const nx = m.x + m.sk[0] * 9 * dt, ny = m.y + m.sk[1] * 9 * dt; if (d > 0.9 && D.swiat.mozna(nx, ny, m.x, m.y)) { m.x = nx; m.y = ny; } m.krok += dt * 14; m.v = 9;
        if (!m.trafil && d < 1.7) { m.trafil = true; D.swiat.atakuje(m); }
        if (m.t <= 0) { m.stan = 'odskok'; m.t = 0.7; } continue;
      }
      if (m.stan === 'odskok') { idz(m, -dx, -dy, 3.5, dt); if (m.t <= 0) m.stan = 'krazy'; continue; }
      m.stan = 'krazy';
      if (d > 11) { idz(m, dx, dy, g.gat.v, dt); continue; }
      if (m.atakT <= 0 && wolne > 0 && D.swiat.widac(m.x, m.y)) {
        if (d < 4.2) { m.stan = 'przyczaja'; m.t = 0.5; m.atakT = g.gat.atak.tempo + D.los(); wolne--; } else idz(m, dx, dy, g.gat.v, dt);
        wolne--; continue;
      }
      const a = Math.atan2(-dy, -dx) + (m.nr % 2 ? 0.5 : -0.5), r = 6 + m.nr * 0.6; idz(m, c.x + Math.cos(a) * r - m.x, c.y + Math.sin(a) * r - m.y, g.gat.v * 0.6, dt); if (m.v < 1) obroc(m, Math.atan2(dy, dx), dt * 8);
    }
  }
  function krok(c, dt) { for (const g of D.grupy.values()) if (g.lista.length) krokGrupy(g, c, dt); }
  function ranny(m, ile) {                                 // zwraca true, gdy padł
    m.rany -= ile; m.blysk = 0.15; const g = m.g;
    if (g.stan === 'spokoj' || g.stan === 'czujna' || g.stan === 'wraca') { g.stan = g.gat.kl === 'drapieznik' ? 'walka' : 'ucieka'; g.t = 12; }
    if (m.rany > 0) return false;
    g.lista = g.lista.filter((q) => q !== m); D.zabite[g.klucz] = (D.zabite[g.klucz] || 0) + 1;
    if (g.gat.kl === 'drapieznik' && g.lista.length === 1 && !g.straznik && D.los() < 0.6) { g.stan = 'ucieka'; g.t = 8; }
    return true;
  }

  // ---------- Rysunek: bryła z kul i kończyn w metrach, obracana i rzutowana jak śmigacz ----------
  const PX = 20, barwa = (k, f) => 'rgb(' + k.map((v) => Math.max(0, Math.min(255, v * f)) | 0).join(',') + ')';   // PX: piksele na metr, zgodnie ze wzrostem postaci (36 px)
  function rysuj(g, x, y, m, t) {
    const q = m.gat, s = m.skala * PX, c = Math.cos(m.kat), sn = Math.sin(m.kat), lezy = m.padl !== undefined, pad = lezy ? Math.min(1, m.padl * 3) : 0;
    // [przód, bok, góra] w metrach → piksele ekranu i głębokość (większa: bliżej kamery)
    const e = (f, b, u) => { if (lezy) { const b2 = b + u * pad, u2 = Math.max(q.gr * 0.8, u * (1 - pad)) * (pad > 0.5 ? 0.75 : 1); b = b2; u = u2; } const wx = c * f - sn * b, wy = sn * f + c * b; return [(wx - wy) * s * 0.72, (wx + wy) * s * 0.36 - u * s * 0.92, wx + wy]; };
    const ruch = Math.min(1, m.v / 3), nis = m.stan === 'przyczaja' ? 0.72 : m.stan === 'skok' ? 1.12 : 1, oddech = Math.sin(t * 2 + m.nr) * 0.012;
    const W0 = q.wys * nis + oddech, L = q.dl / 2 * 0.62, glowaNis = m.stan === 'pasie' ? 1 : m.stan === 'przyczaja' ? 0.35 : 0;
    const gl = [L + q.szyja * (0.75 + glowaNis * 0.3), 0, W0 + q.szyja * (0.75 - glowaNis * 1.5)], cz = [];
    const kula = (p, r, k, f = 1) => cz.push({ z: p[2], r: () => { const R = r * s; const gr = g.createRadialGradient(p[0] - R * 0.35, p[1] - R * 0.45, R * 0.1, p[0], p[1], R); gr.addColorStop(0, barwa(k, 1.28 * f)); gr.addColorStop(0.65, barwa(k, 0.86 * f)); gr.addColorStop(1, barwa(k, 0.52 * f)); g.fillStyle = gr; g.beginPath(); g.arc(p[0], p[1], R, 0, 7); g.fill(); } });
    const pal = (a, b, w, k, f = 0.7) => cz.push({ z: (a[2] + b[2]) / 2 - 0.02, r: () => { g.strokeStyle = barwa(k, f); g.lineWidth = w * s; g.lineCap = 'round'; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); } });
    for (const [f, b, fz] of [[L * 0.8, 1, 0], [L * 0.8, -1, Math.PI], [-L * 0.85, 1, Math.PI], [-L * 0.85, -1, 0]]) {        // cztery nogi, po skosie
      const w = Math.sin(m.krok + fz) * 0.34 * ruch * q.wys, un = Math.max(0, Math.cos(m.krok + fz)) * 0.16 * ruch * q.wys, bb = b * q.gr * 0.62;
      const bi = e(f, bb, W0 * 0.8), ko = e(f + w * 0.5 + (f > 0 ? 0.04 : -0.09), bb * 1.1, W0 * 0.42 + un), st = e(f + w, bb * 1.05, un * 0.7 + 0.04);
      pal(bi, ko, q.gr * 0.52, q.kol, 0.72); pal(ko, st, q.gr * 0.3, q.kol, 0.6);
    }
    for (let i = 0; i <= 6; i++) { const f = -L + i / 6 * 2 * L, r = q.gr * (0.82 + Math.sin(i / 6 * Math.PI) * 0.26 + (i > 4 && q.kolce ? 0.1 : 0)); kula(e(f, 0, W0 + Math.sin(i / 6 * Math.PI) * 0.03), r, q.kol); }
    if (q.kolce) for (let i = 1; i < 6; i++) { const f = -L + i / 6 * 2 * L; pal(e(f, 0, W0 + q.gr * 0.8), e(f - 0.12, 0, W0 + q.gr * (1.25 + (i === 4 ? 0.3 : 0))), 0.05, q.kol2, 1); }
    for (let i = 1; i <= 4; i++) { const k = i / 4; pal(e(-L - q.ogon * (k - 0.25), Math.sin(t * 3 + i + m.nr) * 0.08 * i, W0 - 0.1 * i * q.ogon), e(-L - q.ogon * k, Math.sin(t * 3 + i + 1 + m.nr) * 0.08 * (i + 1), W0 - 0.1 * (i + 1) * q.ogon), q.gr * 0.42 * (1.15 - k), q.kol, 0.78); }
    for (let i = 1; i <= 3; i++) { const k = i / 4; kula(e(L + (gl[0] - L) * k, 0, W0 + (gl[2] - W0) * k), q.gr * (0.72 - k * 0.25), q.kol); }
    const gg = e(...gl), pysk = e(gl[0] + q.gr * (q.kolce ? 0.95 : 1.1), 0, gl[2] - q.gr * 0.3);
    kula(gg, q.gr * 0.62, q.kol, 1.05); kula(pysk, q.gr * 0.38, q.kol2, 0.9);
    for (const b of [1, -1]) {
      if (q.rogi) { pal(e(gl[0] - 0.05, b * 0.12, gl[2] + q.gr * 0.4), e(gl[0] - 0.22, b * 0.34, gl[2] + q.gr * 1.25), 0.07, [222, 214, 190], 0.95); pal(e(gl[0] - 0.22, b * 0.34, gl[2] + q.gr * 1.25), e(gl[0] + 0.02, b * 0.42, gl[2] + q.gr * 1.7), 0.05, [222, 214, 190], 1.05); }
      else pal(e(gl[0] - 0.02, b * 0.1, gl[2] + q.gr * 0.4), e(gl[0] - 0.14, b * 0.2, gl[2] + q.gr * 0.95), 0.07, q.kol, 0.6);
      const ok = e(gl[0] + q.gr * 0.42, b * q.gr * 0.36, gl[2] + q.gr * 0.14); if (!lezy) cz.push({ z: ok[2] + 0.05, r: () => { g.fillStyle = q.kolce ? '#ffcf4a' : '#1a1512'; g.beginPath(); g.arc(ok[0], ok[1], q.kolce ? 1.5 : 1.7, 0, 7); g.fill(); } });
    }
    cz.sort((a, b) => a.z - b.z);
    g.save(); g.translate(x, y + (m.stan === 'skok' ? -Math.sin(Math.min(1, (0.34 - m.t) / 0.34) * Math.PI) * 9 : 0));
    g.fillStyle = 'rgba(8,10,8,.34)'; g.beginPath(); g.ellipse(0, 0, q.dl * s * 0.42, q.dl * s * 0.19, 0, 0, 7); g.fill();
    if (m.blysk > 0) g.filter = 'brightness(1.9)';
    for (const p of cz) p.r(); g.filter = 'none'; g.restore();
  }
  return { D, KRATKA, gatunkiPlanety, wokol, daleko, krok, ranny, zaalarmuj, wszystkie, rysuj, PX };
})();
