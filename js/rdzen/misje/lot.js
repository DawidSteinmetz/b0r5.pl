// Lot statkiem kuriera między lądowiskami: start, przelot nad zdjęciem planety, wybór miejsca i lądowanie.
// Statek leci za klawiszami WSAD albo za przytrzymaną myszą; prędkość rośnie z wysokością (kółko oddala).
// Na wspólnej wyprawie serwer dostaje zdarzenie „lot” po lądowaniu; w czasie lotu zapisuje się miejsce startu (dom).
const LOT = (() => {
  const Q_LOT = 1.1, Q_GORA = 0.02, Q_DOL = 4, START_S = 3.2, LAD_S = 3, SZUKAJ = 160;      // q: piksele na metr
  const l = { wl: false, faza: '', t: 0, vx: 0, vy: 0, lewo: true, mysz: false, cel: null, zPanelu: 0 };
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
    if (l.wl || !ladownik) return; rysPrawdziwy = ladownik.m; ladownik.m = nic;
    Object.assign(l, { wl: true, faza: 'start', t: 0, vx: 0, vy: 0, mysz: false, cel: null, kurs, dom: [gracz.x, gracz.y], x0: gracz.x, y0: gracz.y, sx: ladownik.x, sy: ladownik.y }); podklad(); gracz.cel = null; klawisze.clear(); HORYZONT.lornetka(false);
    document.body.classList.add('lot'); widok.sledz = true; widok.tempo = 1.5; widok.cel = Q_LOT;
  }
  function zOrbity(x, y) {                                 // pierwsze lądowanie wyprawy: samo zejście, bez startu
    if (l.wl || !ladownik) return; rysPrawdziwy = ladownik.m; ladownik.m = nic; Object.assign(l, { wl: true, faza: 'siada', t: -1.2, vx: 0, vy: 0, mysz: false, cel: null, kurs: null, lewo: true, dom: [x, y], x0: x, y0: y, sx: x, sy: y, zGory: true });
    podklad(); klawisze.clear(); document.body.classList.add('lot'); widok.sledz = true; widok.q = Q_GORA * 1.5; widok.tempo = 1.7; widok.cel = Q0 * 1.15;
  }
  // Równe, suche miejsce pod całym kadłubem, najbliżej punktu (x, y).
  function rowno(x, y) { const h = wysokosc(x, y); if (h < 1.2) return false; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, g = wysokosc(x + Math.cos(a) * 11, y + Math.sin(a) * 11); if (g < 0.8 || Math.abs(g - h) > 2.4) return false; } return true; }
  function miejsce(x, y) { for (let k = 0; k < 260; k++) { const a = k * 2.4, r = Math.sqrt(k / 260) * SZUKAJ, mx = x + Math.cos(a) * r, my = y + Math.sin(a) * r; if (rowno(mx, my)) return [mx, my]; } return null; }
  function laduj() {
    if (l.faza !== 'lot') return; const m = miejsce(gracz.x, gracz.y); if (!m) { komunikat('Nie ma tu gdzie usiąść: woda albo za stromo. Poleć kawałek dalej.'); return; }
    Object.assign(l, { faza: 'siada', t: 0, x0: gracz.x, y0: gracz.y, sx: m[0], sy: m[1], mysz: false, lewo: true }); const dal = Math.hypot(zawinDx(mapa.x0 * MK + MR * MK / 2 - m[0]), mapa.y0 * MK + MR * MK / 2 - m[1]);
    kawalki.clear(); Object.assign(ladownik, { x: m[0], y: m[1], h: wysokosc(...m) }); od.sx = m[0]; od.sy = m[1]; if (dal > MR * MK * 0.35) mapaReset(...m); HORYZONT.zeruj(); widok.tempo = 1.9; widok.cel = Q0 * 1.15;
  }
  const plynnie = (t) => t * t * (3 - 2 * t);
  function krok(dt) {                                      // zwraca true w klatce, w której statek usiadł
    l.t += dt; podklad();
    if (l.faza === 'start') { const k = plynnie(Math.min(1, l.t / 0.8)); gracz.x = l.x0 + (l.sx - l.x0) * k; gracz.y = l.y0 + (l.sy - l.y0) * k; if (l.t >= START_S) { l.faza = 'lot'; widok.tempo = 6; if (l.kurs) { gracz.x = l.kurs[0]; gracz.y = l.kurs[1]; l.kurs = null; laduj(); } } }
    else if (l.faza === 'siada') {
      const k = plynnie(Math.max(0, Math.min(1, l.t / (LAD_S * 0.6)))); gracz.x = l.x0 + (l.sx - l.x0) * k; gracz.y = l.y0 + (l.sy - l.y0) * k;
      if (l.t >= LAD_S && widok.q > Q0) { l.wl = false; l.faza = ''; ladownik.m = rysPrawdziwy; document.body.classList.remove('lot'); kamera.x = gracz.x; kamera.y = gracz.y; return true; }
    } else {
      let [dx, dy] = kierunek(); if (l.mysz && mysz) { const c = naSwiatW(mysz[2], mysz[3]); if (c) { dx = zawinDx(c[0] - gracz.x); dy = c[1] - gracz.y; const d = Math.hypot(dx, dy), ile = Math.min(1, d * widok.q / 160); dx *= ile / (d || 1); dy *= ile / (d || 1); } }
      const v = 230 / widok.q * (klawisze.has('shift') ? 2 : 1), k = 1 - Math.exp(-dt * 2.2); l.vx += (dx * v - l.vx) * k; l.vy += (dy * v - l.vy) * k;
      gracz.x = zawinDx(gracz.x + l.vx * dt); gracz.y = ogran(gracz.y + l.vy * dt, latNaY(1.2) < latNaY(-1.2) ? latNaY(1.2) : latNaY(-1.2), Math.max(latNaY(1.2), latNaY(-1.2)));
      const ex = l.vx - l.vy; if (Math.abs(ex) > v * 0.12) l.lewo = ex < 0;
    }
    kamera.x = gracz.x; kamera.y = gracz.y; return false;
  }
  function zoom(r) { if (l.faza === 'lot') { widok.tempo = 5; widok.cel = ogran(widok.cel * r, Q_GORA, Q_DOL); } }
  function rysuj(g) {
    const im = STATEK(); if (!im?.naturalWidth) return; const z = widok.q / (Math.SQRT2 * A), w = Math.max(84, 480 * z), h = w * im.naturalHeight / im.naturalWidth, [x, y] = naEkranW(gracz.x, gracz.y);
    const wys = l.faza === 'start' ? plynnie(Math.min(1, l.t / START_S)) : l.faza === 'siada' ? 1 - plynnie(Math.max(0, Math.min(1, l.t / LAD_S))) : 1, unos = wys * (w * 0.35 + 26) + 16 * z, kol = wys * Math.sin(performance.now() / 600) * 2;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingQuality = 'high'; const zwrot = (px, py) => { g.setTransform(l.lewo ? 1 : -1, 0, 0, 1, px, py); };
    if (misjaCien()) { zwrot(x + unos * 0.45, y + 8 * z); g.globalAlpha = 0.5 - wys * 0.18; g.drawImage(misjaCien(), -w * 0.55, -h * 0.75, w, h); }
    zwrot(x, y); g.globalAlpha = 1; g.drawImage(im, -w * 0.55, -h * 0.8 - unos + kol, w, h); g.setTransform(1, 0, 0, 1, 0, 0);
    if (l.faza === 'lot') {
      const ok = rowno(gracz.x, gracz.y); g.beginPath(); g.ellipse(x, y, Math.max(16, 12 * widok.q), Math.max(9, 7 * widok.q), 0, 0, 7); g.lineWidth = 2; g.strokeStyle = ok ? 'rgba(130,220,130,.9)' : 'rgba(240,120,90,.9)'; g.stroke();
    }
    g.restore();
  }
  const misjaCien = () => MISJA.cienStatku();
  return { l, podklad, postep, skan: () => (skan?.s === S ? skan : null), miejsce, start, zOrbity, laduj, krok, zoom, rysuj, rowno };
})();
