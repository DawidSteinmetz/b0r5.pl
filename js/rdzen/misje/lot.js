// Lot statkiem kuriera między lądowiskami: start, przelot nad zdjęciem planety, wybór miejsca i lądowanie.
// Statek leci za klawiszami WSAD albo za przytrzymaną myszą; prędkość rośnie z wysokością (kółko oddala).
// Na wspólnej wyprawie serwer dostaje zdarzenie „lot” po lądowaniu; w czasie lotu zapisuje się miejsce startu (dom).
const LOT = (() => {
  const Q_LOT = 1.1, Q_GORA = 0.02, Q_DOL = 4, START_S = 3.2, LAD_S = 3, TRAP_S = 0.8, SZUKAJ = 160;      // q: piksele na metr
  const l = { wl: false, faza: '', t: 0, vx: 0, vy: 0, lewo: true, kat: 0, kat0: 0, prz: 0, ped: 0, mysz: false, cel: null, zPanelu: 0 };
  const STATEK = () => HORYZONT.STATEK.obraz, nic = () => {};
  let rysPrawdziwy = null;
  // Podkład pod zdjęcie planety: zgrubny skan całości, liczony po kawałku w czasie lotu (dokładne kafle rysuje silnik).
  let skan = null;
  function podklad() {
    if (!orbita.tex) { orbita.tex = document.createElement('canvas'); orbita.tex.width = TEX_W; orbita.tex.height = TEX_H; orbita.gt = orbita.tex.getContext('2d'); }
    if (skan?.s !== S) { skan = { s: S, w: 0, sw: new Float32Array(TEX_W * TEX_H), img: orbita.gt.createImageData(TEX_W, TEX_H) }; for (let k = 3; k < skan.img.data.length; k += 4) { skan.img.data[k - 2] = 22; skan.img.data[k - 1] = 30; skan.img.data[k] = 255; } orbita.gt.putImageData(skan.img, 0, 0); }
    // Najpierw co ósmy wiersz od równika, powielony w dół: cała planeta od razu widoczna, potem się wyostrza.
    if (skan.w >= TEX_H) return; if (!skan.kol) { const q = Array.from({ length: TEX_H }, (_, i) => i).sort((a, b) => Math.abs(a - TEX_H / 2) - Math.abs(b - TEX_H / 2)); skan.kol = [...q.filter((v) => v % 8 === 0), ...q.filter((v) => v % 8 === 4), ...q.filter((v) => v % 4 === 2), ...q.filter((v) => v % 2)]; }
    const t0 = performance.now(), d = skan.img.data; while (skan.w < TEX_H && performance.now() - t0 < 4) { const v = skan.kol[skan.w], ile = v % 8 === 0 ? 8 : v % 8 === 4 ? 4 : v % 4 === 2 ? 2 : 1; wierszTekstury(d, skan.sw, TEX_W, TEX_H, v); for (let k = 1; k < ile && v + k < TEX_H; k++) { d.copyWithin((v + k) * TEX_W * 4, v * TEX_W * 4, (v + 1) * TEX_W * 4); skan.sw.copyWithin((v + k) * TEX_W, v * TEX_W, (v + 1) * TEX_W); } skan.w++; orbita.gt.putImageData(skan.img, 0, 0, 0, v, TEX_W, ile); }
  }
  const postep = () => (skan?.s === S ? skan.w / TEX_H : 0);
  // kurs: miejsce wybrane z orbity. Statek startuje i od razu podchodzi do lądowania.
  function start(kurs = null) {
    if (l.wl || !ladownik) return; przerwij(); rysPrawdziwy = ladownik.m; ladownik.m = nic;
    Object.assign(l, { wl: true, faza: 'start', t: 0, vx: 0, vy: 0, mysz: false, cel: null, kurs, dom: [gracz.x, gracz.y], x0: gracz.x, y0: gracz.y, sx: ladownik.x, sy: ladownik.y }); podklad(); gracz.cel = null; klawisze.clear(); HORYZONT.lornetka(false);
    l.kat = l.kat0 = STATEK3D.kurs(ladownik.x, ladownik.y); l.prz = l.ped = 0; document.body.classList.add('lot'); widok.sledz = true; widok.tempo = 1.5; widok.cel = Q_LOT;
  }
  function zOrbity(x, y) {                                 // pierwsze lądowanie wyprawy: samo zejście, bez startu
    if (l.wl || !ladownik) return; przerwij(); rysPrawdziwy = ladownik.m; ladownik.m = nic; Object.assign(l, { wl: true, faza: 'siada', t: -1.2, vx: 0, vy: 0, mysz: false, cel: null, kurs: null, lewo: true, dom: [x, y], x0: x, y0: y, sx: x, sy: y, zGory: true, kat0: STATEK3D.kurs(x, y) - 1.4, prz: 0, ped: 0 });
    podklad(); klawisze.clear(); document.body.classList.add('lot'); widok.sledz = true; widok.q = Q_GORA * 1.5; widok.tempo = 1.7; widok.cel = Q0 * 1.15;
    // Najpierw wczytanie: teren, statek i ludzie powstają za zasłoną; statek rusza w dół dopiero, gdy nic nowego się nie dorysowuje, i schodzi powoli.
    Object.assign(l, { lad: LAD_Z_ORBITY, czeka: { od: performance.now(), n: -1, stoi: 0 } }); zaslona(true);
  }
  const LAD_Z_ORBITY = 7;
  function zaslona(wl) {
    let e = document.getElementById('mSchodzi'); if (!e && wl) { e = document.createElement('div'); e.id = 'mSchodzi'; e.innerHTML = '<b>Wejście w atmosferę</b><span>Kurier szuka lądowiska…</span>'; document.body.append(e); }
    if (e) e.classList.toggle('wl', wl);
  }
  function wczytane(dt) {                                  // teren wokół lądowiska gotowy: ten sam zestaw kawałków przez pół sekundy, statek 3D gotowy (albo bez WebGL), najwyżej 12 s
    const c = l.czeka, n = kawalki.size; c.stoi = n === c.n ? c.stoi + dt : 0; c.n = n; const t = performance.now() - c.od;
    return t > 12000 || (t > 1200 && c.stoi > 0.5 && (STATEK3D.gotowy() || t > 4000));
  }
  // Równe, suche miejsce pod całym kadłubem, najbliżej punktu (x, y).
  function rowno(x, y) { const h = wysokosc(x, y); if (h < 1.2) return false; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, g = wysokosc(x + Math.cos(a) * 14, y + Math.sin(a) * 14); if (g < 0.8 || Math.abs(g - h) > 2.4) return false; } return true; }
  function miejsce(x, y) { for (let k = 0; k < 260; k++) { const a = k * 2.4, r = Math.sqrt(k / 260) * SZUKAJ, mx = x + Math.cos(a) * r, my = y + Math.sin(a) * r; if (rowno(mx, my)) return [mx, my]; } return null; }
  function laduj() {
    if (l.faza !== 'lot') return; const m = miejsce(gracz.x, gracz.y); if (!m) { komunikat('Nie ma tu gdzie usiąść: woda albo za stromo. Poleć kawałek dalej.'); return; }
    Object.assign(l, { faza: 'siada', t: 0, lad: LAD_S, czeka: null, x0: gracz.x, y0: gracz.y, sx: m[0], sy: m[1], mysz: false, lewo: true, kat0: l.kat }); const dal = Math.hypot(zawinDx(mapa.x0 * MK + MR * MK / 2 - m[0]), mapa.y0 * MK + MR * MK / 2 - m[1]);
    kawalki.clear(); Object.assign(ladownik, { x: m[0], y: m[1], h: STATEK3D.podstawa(...m) }); od.sx = m[0]; od.sy = m[1]; if (dal > MR * MK * 0.35) mapaReset(...m); HORYZONT.zeruj(); widok.tempo = 1.9; widok.cel = Q0 * 1.15;
  }
  const plynnie = (t) => t * t * (3 - 2 * t);
  function krok(dt) {                                      // zwraca true w klatce, w której statek usiadł
    if (l.czeka) { podklad(); if (!wczytane(dt)) return false; l.czeka = null; zaslona(false); }
    l.t += dt; podklad();
    if (l.faza === 'start') { const k = plynnie(Math.min(1, l.t / 0.8)); gracz.x = l.x0 + (l.sx - l.x0) * k; gracz.y = l.y0 + (l.sy - l.y0) * k; if (l.t >= START_S) { l.faza = 'lot'; widok.tempo = 6; if (l.kurs) { gracz.x = l.kurs[0]; gracz.y = l.kurs[1]; l.kurs = null; laduj(); } } }
    else if (l.faza === 'siada') {
      const k = plynnie(Math.max(0, Math.min(1, l.t / (l.lad * 0.6)))); gracz.x = l.x0 + (l.sx - l.x0) * k; gracz.y = l.y0 + (l.sy - l.y0) * k;
      const kd = plynnie(ogran(l.t / (l.lad * 0.75), 0, 1)), dk = kat180(STATEK3D.kurs(l.sx, l.sy) - l.kat0); l.kat = l.kat0 + dk * kd; l.prz += (ogran(dk, -1, 1) * 0.3 * Math.sin(kd * Math.PI) - l.prz) * Math.min(1, dt * 5); l.ped *= Math.exp(-dt * 1.6);
      if (l.t >= l.lad + TRAP_S && widok.q > Q0) { l.wl = false; l.faza = ''; ladownik.m = rysPrawdziwy; document.body.classList.remove('lot'); kamera.x = gracz.x; kamera.y = gracz.y; return true; }
    } else {
      let [dx, dy] = kierunek(); if (l.mysz && mysz) { const c = naSwiatW(mysz[2], mysz[3]); if (c) { dx = zawinDx(c[0] - gracz.x); dy = c[1] - gracz.y; const d = Math.hypot(dx, dy), ile = Math.min(1, d * widok.q / 160); dx *= ile / (d || 1); dy *= ile / (d || 1); } }
      const v = 230 / widok.q * (klawisze.has('shift') ? 2 : 1), k = 1 - Math.exp(-dt * 2.2); l.vx += (dx * v - l.vx) * k; l.vy += (dy * v - l.vy) * k;
      gracz.x = zawinDx(gracz.x + l.vx * dt); gracz.y = ogran(gracz.y + l.vy * dt, latNaY(1.2) < latNaY(-1.2) ? latNaY(1.2) : latNaY(-1.2), Math.max(latNaY(1.2), latNaY(-1.2)));
      const pr = Math.hypot(l.vx, l.vy), dk = pr > v * 0.06 ? kat180(Math.atan2(l.vy, l.vx) - l.kat) : 0; l.kat += dk * (1 - Math.exp(-dt * 2.6)); l.prz += (ogran(dk * 0.7, -0.5, 0.5) - l.prz) * Math.min(1, dt * 4); l.ped += (ogran(pr / v, 0, 1) - l.ped) * Math.min(1, dt * 3);      // dziób za kursem, przechył w zakręcie
      const ex = l.vx - l.vy; if (Math.abs(ex) > v * 0.12) l.lewo = ex < 0;
    }
    kamera.x = gracz.x; kamera.y = gracz.y; return false;
  }
  function zoom(r) { if (l.faza === 'lot') { widok.tempo = 5; widok.cel = ogran(widok.cel * r, Q_GORA, Q_DOL); } }
  const kat180 = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  // Model 3D: przy starcie zamyka trap i chowa podwozie, przed lądowaniem je wysuwa, a trap opuszcza dopiero na ziemi.
  function rysuj3d(g) {
    const z = widok.q / (Math.SQRT2 * A), sk = Math.max(z, 0.17), start = l.faza === 'start', siada = l.faza === 'siada', wys = start ? plynnie(ogran((l.t - 0.6) / (START_S - 0.6), 0, 1)) : siada ? 1 - plynnie(ogran(l.t / l.lad, 0, 1)) : 1;
    const [x, y] = start ? naEkranW(l.sx, l.sy, ladownik.h) : naEkranW(gracz.x, gracz.y, siada && l.t > LAD_S * 0.6 ? ladownik.h : undefined), p = STATEK3D.postawa(), kn = start ? 1 - plynnie(ogran((l.t - 0.9) / 0.9, 0, 1)) : siada ? plynnie(ogran((l.t / LAD_S - 0.35) / 0.4, 0, 1)) : 0;
    const bl = P.typ === 'M' ? 0.9 : 0.6, nc = 1 - noc(gracz.x) * 0.8;      // światło gwiazdy i noc jak na scenie, żeby statek nie zmieniał barwy przy dotknięciu ziemi
    const st = { barwa: P.g.swiatlo.map((v) => (1 - bl + bl * v / 255) * nc), kat: l.kat, przechyl: l.prz, dziob: start ? 0.1 * wys * (1 - wys) * 4 : -0.1 * l.ped, trap: start ? 1 - plynnie(ogran(l.t / 0.7, 0, 1)) : siada ? plynnie(ogran((l.t - LAD_S) / TRAP_S, 0, 1)) : 0, spad: p.spad, nogi: p.nogi.map((n) => n * kn), moc: start ? ogran(l.t / 0.9, 0, 1) : siada ? 1 - plynnie(ogran((l.t - LAD_S * 0.8) / 0.9, 0, 1)) : 0.55 + 0.45 * l.ped };
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    if (l.faza === 'lot') { const ok = rowno(gracz.x, gracz.y); g.beginPath(); g.ellipse(x, y, Math.max(16, 12 * widok.q), Math.max(9, 7 * widok.q), 0, 0, 7); g.lineWidth = 2; g.strokeStyle = ok ? 'rgba(130,220,130,.9)' : 'rgba(240,120,90,.9)'; g.stroke(); }
    STATEK3D.rysujLot(g, x, y, sk, st, wys * (200 * sk + 26) + wys * Math.sin(performance.now() / 600) * 2); g.restore();
  }
  // ---------- Kurier leci sam: przylot do gracza albo odlot, a gracz w tym czasie gra dalej ----------
  // pr: { x, y: cel, t, t0: kiedy wlatuje w kadr, od: skąd startuje (gdy stał w pobliżu) albo null, daleko: siada poza widokiem, naMiejsce, gotowe }
  let pr = null, klab = null; const DOLOT_S = 3.8, KURZ_T = DOLOT_S + LAD_S * 0.4;
  const cel = () => (pr ? [pr.x, pr.y] : null);
  function przylot(x, y, { naMiejsce, gotowe, daleko = false }) {
    przerwij(); const blisko = Math.hypot(zawinDx(ladownik.x - gracz.x), ladownik.y - gracz.y) < 170;
    pr = { x, y, t: 0, t0: blisko ? START_S + 1.2 : 2, od: blisko ? { x: ladownik.x, y: ladownik.y, h: ladownik.h, p: STATEK3D.postawa() } : null, daleko, naMiejsce, gotowe, m: ladownik.m, siadl: false, kurz: Array.from({ length: 150 }, (_, i) => [i * 2.4, Math.sqrt((i + 0.5) / 150), 0.75 + (i * 0.618 % 1) * 0.6, i * 0.37 % 1]) };
    ladownik.m = nic; ladownik.wlocie = true; if (blisko) MISJA.dzwiek('warkot');
  }
  function przerwij() { if (!pr) return; ladownik.m = pr.m; ladownik.wlocie = false; pr = null; }
  function przylotKrok(dt) {
    if (!pr) return; const a = pr.t, b = (pr.t += dt), u = b - pr.t0, minal = (t) => a < t && b >= t;
    if (pr.daleko) { if (b >= (pr.od ? START_S : 0.1)) { const q = pr; przerwij(); q.naMiejsce(); q.gotowe(); } return; }
    if (minal(pr.t0 + DOLOT_S * 0.4) || minal(pr.t0 + DOLOT_S + 0.6)) MISJA.dzwiek('warkot');
    if (!pr.siadl && u >= KURZ_T) { pr.siadl = true; pr.naMiejsce(); ladownik.m = nic; }      // drzewa pod statkiem znikają w chmurze pyłu
    if (u >= DOLOT_S + LAD_S * 0.8 && ladownik.wlocie) { ladownik.wlocie = false; MISJA.dzwiek('pada'); pr.gotowe(); }      // od teraz kadłub jest przeszkodą
    if (u >= DOLOT_S + LAD_S + TRAP_S) przerwij();
  }
  const barwaLotu = (x) => { const bl = P.typ === 'M' ? 0.9 : 0.6, nc = 1 - noc(x) * 0.8; return P.g.swiatlo.map((v) => (1 - bl + bl * v / 255) * nc); };
  function kurz(g, u) {                                    // pył spod silników: kłęby rozchodzą się od środka i opadają
    const w = u - KURZ_T, al = w < 0 ? plynnie(ogran(1 + w / 1.1, 0, 1)) : 1 - plynnie(ogran(w / 2.2, 0, 1)); if (al <= 0) return; const q = widok.q;
    if (!klab || klab.s !== S) { const [k] = barwaKomorki(pr.x, pr.y, wysokosc(pr.x, pr.y), 0, 0); klab = { s: S, l: [0.72, 0.9, 1.08, 1.26].map((j, n) => {      // cztery odcienie; każdy kłąb z kilku mniejszych, więc ma postrzępiony brzeg
      const cv2 = document.createElement('canvas'), c = cv2.getContext('2d'), b = k.map((v) => Math.min(255, Math.round((v * 0.85 + 30) * j))); cv2.width = cv2.height = 128;
      for (let i = 0; i < 16; i++) { const a = i * 2.4 + n, r = i ? 12 + (i * 0.618 % 1) * 26 : 0, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, R = i ? 15 + (i * 0.383 % 1) * 13 : 34, gr = c.createRadialGradient(x, y, 1, x, y, R); gr.addColorStop(0, `rgba(${b},.5)`); gr.addColorStop(0.6, `rgba(${b},.26)`); gr.addColorStop(1, `rgba(${b},0)`); c.fillStyle = gr; c.fillRect(0, 0, 128, 128); }
      return cv2;
    }) }; }
    const [x, y] = naEkranW(pr.x, pr.y, STATEK3D.podstawa(pr.x, pr.y)), R = 40 * q * plynnie(ogran((u - KURZ_T + 1.3) / 1.3, 0, 1)); g.save(); g.filter = noc(pr.x) > 0.05 ? `brightness(${(1 - noc(pr.x) * 0.7).toFixed(2)})` : 'none';
    for (const [i, [a, r, s, f]] of pr.kurz.entries()) { const rr = R * r * (1 + 0.12 * Math.max(0, w)), d = 25 * q * s * (0.7 + 0.3 * al); g.globalAlpha = al * (0.7 + 0.3 * f) * (r > 0.8 ? 0.7 : 1); g.drawImage(klab.l[(i * 7 + (i >> 2)) % 4], x + Math.cos(a + w * 0.1) * rr - d / 2, y + Math.sin(a + w * 0.1) * rr * 0.5 - d * 0.42 - (6 + f * 10) * q * (0.4 + 0.6 * r), d, d * 0.72); }
    g.restore();
  }
  function rysujPrzylot(g) {                               // nad sceną, jak statek w locie
    if (!pr || !STATEK3D.gotowy()) return; const sk = widok.q / (Math.SQRT2 * A), bar = barwaLotu(gracz.x), bujn = Math.sin(performance.now() / 600) * 2; g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    if (pr.od && pr.t < START_S + 1.6) {                   // start: pionowo w górę, potem odlot za dziobem
      const t = pr.t, k = plynnie(ogran((t - 0.6) / (START_S - 0.6), 0, 1)), d = 170 * ogran((t - 2.1) / 2.6, 0, 1) ** 2, kat = STATEK3D.kurs(pr.od.x, pr.od.y), x = pr.od.x + Math.cos(kat) * d, y = pr.od.y + Math.sin(kat) * d, [ex, ey] = naEkranW(x, y, pr.od.h);
      STATEK3D.rysujLot(g, ex, ey, sk, { barwa: bar, kat, przechyl: 0, dziob: -0.1 * ogran(d / 60, 0, 1), trap: 1 - plynnie(ogran(t / 0.7, 0, 1)), spad: pr.od.p.spad, nogi: pr.od.p.nogi.map((n) => n * (1 - plynnie(ogran((t - 0.9) / 0.9, 0, 1)))), moc: ogran(t / 0.9, 0, 1) }, k * (260 * sk + 30) + bujn * k);
    }
    const u = pr.t - pr.t0; if (!pr.daleko && u > 0) {
      kurz(g, u); const k = ogran(u / DOLOT_S, 0, 1), d = 190 * (1 - k) ** 1.7, s = ogran((u - DOLOT_S * 0.85) / (LAD_S + DOLOT_S * 0.15), 0, 1), wys = (1 - plynnie(s)) * (1 + 0.5 * (1 - k)), kk = STATEK3D.kurs(pr.x, pr.y), kat0 = kk - 1.1, ob = plynnie(ogran((u - DOLOT_S * 0.55) / 2.4, 0, 1)), x = pr.x - Math.cos(kat0) * d, y = pr.y - Math.sin(kat0) * d, [ex, ey] = naEkranW(x, y, STATEK3D.podstawa(pr.x, pr.y));
      const p = pr.siadl ? STATEK3D.postawa() : { spad: 0.4, nogi: [1, 1, 1, 1] }, kn = plynnie(ogran((s - 0.2) / 0.4, 0, 1));
      STATEK3D.rysujLot(g, ex, ey, sk, { barwa: bar, kat: kat0 + (kk - kat0) * ob, przechyl: 0.28 * Math.sin(ob * Math.PI), dziob: 0.12 * Math.sin(k * Math.PI) - 0.08 * (1 - k), trap: plynnie(ogran((u - DOLOT_S - LAD_S) / TRAP_S, 0, 1)), spad: p.spad, nogi: p.nogi.map((n) => n * kn), moc: 1 - plynnie(ogran((s - 0.85) / 0.15, 0, 1)) * 0.95 }, wys * (260 * sk + 30) + bujn * Math.min(1, wys));
    }
    g.restore();
  }
  function rysuj(g) {
    if (STATEK3D.gotowy()) { rysuj3d(g); return; }
    const im = STATEK(); if (!im?.naturalWidth) return; const z = widok.q / (Math.SQRT2 * A), w = Math.max(84, 480 * z), h = w * im.naturalHeight / im.naturalWidth, [x, y] = naEkranW(gracz.x, gracz.y);
    const wys = l.faza === 'start' ? plynnie(Math.min(1, l.t / START_S)) : l.faza === 'siada' ? 1 - plynnie(Math.max(0, Math.min(1, l.t / l.lad))) : 1, unos = wys * (w * 0.35 + 26) + 16 * z, kol = wys * Math.sin(performance.now() / 600) * 2;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingQuality = 'high'; const zwrot = (px, py) => { g.setTransform(l.lewo ? 1 : -1, 0, 0, 1, px, py); };
    if (misjaCien()) { zwrot(x + unos * 0.45, y + 8 * z); g.globalAlpha = 0.5 - wys * 0.18; g.drawImage(misjaCien(), -w * 0.55, -h * 0.75, w, h); }
    zwrot(x, y); g.globalAlpha = 1; g.drawImage(im, -w * 0.55, -h * 0.8 - unos + kol, w, h); g.setTransform(1, 0, 0, 1, 0, 0);
    if (l.faza === 'lot') {
      const ok = rowno(gracz.x, gracz.y); g.beginPath(); g.ellipse(x, y, Math.max(16, 12 * widok.q), Math.max(9, 7 * widok.q), 0, 0, 7); g.lineWidth = 2; g.strokeStyle = ok ? 'rgba(130,220,130,.9)' : 'rgba(240,120,90,.9)'; g.stroke();
    }
    g.restore();
  }
  const misjaCien = () => MISJA.cienStatku();
  return { l, cel, przylot, przylotKrok, rysujPrzylot, przerwij, podklad, postep, skan: () => (skan?.s === S ? skan : null), miejsce, start, zOrbity, laduj, krok, zoom, rysuj, rowno };
})();
