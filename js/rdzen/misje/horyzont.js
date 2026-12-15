'use strict';
// Horyzont wypraw (narzedzia/misje/PROJEKT.md 4): panorama z oczu postaci liczona z prawdziwego terenu, z krzywizną planety.
// Pas u góry ekranu to obręcz wokół gracza: pokazuje stronę, w którą patrzy postać, i obraca się za nią płynnie. Lornetka rysuje
// wąski wycinek na cały ekran. Obraz powstaje kolumnami po kilka milisekund na klatkę.
globalThis.HORYZONT = (() => {
  const RAD = Math.PI / 180, POLNOC = -135 * RAD;          // kierunek świata, który na ekranie wypada w górę
  const DALEKO = 200000;                                   // m: dalej nie patrzymy
  const promienPlanety = () => OBW_M / (2 * Math.PI);
  const norm = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  function niebo(x) {                                      // barwy nieba: [góra, przy horyzoncie]
    const n = noc(x), s = Math.max(0, 1 - Math.abs(n - 0.5) * 2), sw = P.g.swiatlo, dzien = mieszaj([104, 148, 190], sw, 0.35), hor = mieszaj([196, 208, 212], sw, 0.45);
    return [mieszaj(dzien, [8, 12, 26], n), mieszaj(mieszaj(hor, [22, 28, 46], n), [236, 138, 74], s * 0.55)];
  }

  // Jedna kolumna obrazu: idzie w dal i dokłada to, co wystaje ponad wszystko bliższe. Zwraca odległość do każdego wiersza.
  function kolumna(ob, u, a = ob.az0 + (u + 0.5) / ob.w * ob.kat) {
    const { dane, w, h } = ob, zak = ob.zakres || ob.el1 - ob.el0, ca = Math.cos(a), sa = Math.sin(a), R = promienPlanety();
    const wiersz = (k) => h - (k - ob.el0) / (ob.el1 - ob.el0) * h, gora = ob.barwy[0], hor = ob.barwy[1];
    let d = 22, dol = h, hp = ob.ziemia, szczyt = 0;
    for (let v = 0; v < h; v++) { const k = ob.el0 + (1 - (v + 0.5) / h) * (ob.el1 - ob.el0), t = Math.max(0, Math.min(1, k / (0.16 + zak * 0.4))), i = (v * w + u) * 4; for (let c = 0; c < 3; c++) dane[i + c] = hor[c] + (gora[c] - hor[c]) * Math.sqrt(t); dane[i + 3] = 255; ob.dal[v * w + u] = 0; }
    while (d < DALEKO && dol > 0) {
      const x = ob.x + ca * d, y = ob.y + sa * d, mp = Math.max(1, d * 0.015), ht = Math.max(0, wysokosc(x, y, mp)); let wys = ht, las = false;
      if (d > 85 && d < 5000 && ht > 0.5) { las = biom(ht, wilgotnosc(x, y), x, y) === 'las'; if (las) wys += 7 + szum(S + 730, x / 14, y / 14) * 3; }
      const kat = (wys - ob.oko - d * d / (2 * R)) / d, g = wiersz(kat);
      if (g < dol) {
        const stok = Math.max(0.5, Math.min(1.4, 1 + (hp - ht) / (d * (ob.krok - 1)) * (d > 3000 ? 5 : 1.2) * ob.slonce)), cz = d > 3000 ? (stok - 1) * 46 * (1 - ob.noc) : 0, mg = 0.9 * (1 - Math.exp(-d / 60000)), fak = d < 9000 ? 1 + szum(S + 731, x / (d * 0.012 + 0.3), y / (d * 0.012 + 0.3)) * 0.1 : 1, k = las ? mieszaj(P.g.rosliny, [10, 26, 16], 0.5) : satBarwa(x, y, ht, mp), od2 = Math.max(0, Math.floor(g)), jas = (1 - 0.8 * ob.noc) * stok * fak, dal2 = mieszaj(hor, [92, 112, 140], d > 4000 ? 0.45 * (1 - ob.noc) : 0);
        for (let v = od2; v < dol; v++) { const i = (v * w + u) * 4; for (let c = 0; c < 3; c++) { const b = k[c] * jas; dane[i + c] = b + (dal2[c] + cz - b) * mg; } ob.dal[v * w + u] = d; }
        dol = Math.min(dol, od2); szczyt = d;
      }
      hp = ht; d *= ob.krok > 1.03 || d > 350 ? ob.krok : 1.011;
    }
    ob.szczyt[u] = szczyt;
  }
  function nowy(w, h, x, y, az0, kat, el0, el1, krok, czytany = false) {
    const cv2 = document.createElement('canvas'); cv2.width = w; cv2.height = h; const g = cv2.getContext('2d', { willReadFrequently: czytany }), img = g.createImageData(w, h), z = Math.max(0, wysokosc(x, y));
    return { cv: cv2, g, img, dane: img.data, w, h, x, y, ziemia: z, oko: z + WZROK.OKO, az0, kat, el0, el1, krok, dal: new Float32Array(w * h), szczyt: new Float32Array(w), barwy: niebo(x), noc: noc(x), slonce: 0.5, u: 0, gotowy: false, kolejnosc: null };
  }
  function licz(ob, ms) {                                  // dolicza kolumny przez ms milisekund
    const t0 = performance.now(); while (!ob.gotowy && performance.now() - t0 < ms) { const u = ob.kolejnosc ? ob.kolejnosc[ob.u] : ob.u; kolumna(ob, u); if (++ob.u >= ob.w) { ob.gotowy = true; ob.g.putImageData(ob.img, 0, 0); } }
  }

  // ---------- Pas horyzontu: całe 360°, liczone od nowa po przejściu 35 m, po zmianie wysokości o 0,7 m albo co minutę ----------
  const PAS_W = 1440, PAS_H = 96, EL = [-0.026, 0.085], POLE = 132 * RAD, WYS_PASA = 92;
  let pas = null, nast = null, pasT = 0;
  function krok(x, y) {
    if (nast) { licz(nast, pas ? 3 : 25); if (nast.gotowy) { pas = nast; nast = null; pasT = performance.now(); } return; }
    if (!pas || Math.hypot(x - pas.x, y - pas.y) > 35 || Math.abs(Math.max(0, wysokosc(x, y)) - pas.ziemia) > 0.7 || performance.now() - pasT > 60000) nast = nowy(PAS_W, PAS_H, x, y, -Math.PI, 2 * Math.PI, EL[0], EL[1], 1.06);
  }
  // Środek pasa idzie za kierunkiem postaci dokładnie, bez stałych pozycji. Dwa kolejne wygładzenia: obrót miękko rusza i miękko staje.
  let srodek = POLNOC, cel2 = POLNOC, obrotT = 0;
  function obroc(kat) {
    const t = performance.now(), dt = Math.min(0.1, (t - obrotT) / 1000); obrotT = t;
    if (Number.isFinite(kat)) cel2 = norm(cel2 + norm(kat - cel2) * (1 - Math.exp(-dt * 7))); srodek = norm(srodek + norm(cel2 - srodek) * (1 - Math.exp(-dt * 7)));
  }
  const naPasie = (az, szer) => szer / 2 + norm(az - srodek) / POLE * szer;      // kierunek → piksel pasa (poza [0, szer]: za plecami)
  // Drzewa obok to te same rysunki co w scenie, w wielkości kątowej: w lesie zasłaniają panoramę.
  // Statek kuriera stoi między nimi: bliższe drzewa go zasłaniają, a wzgórze po drodze chowa.
  const STATEK = { szer: 18, obraz: null };                // m; obraz podaje misja.js
  function statekNaHoryzoncie(ob) {
    if (!ladownik) return null; const dx = ladownik.x - gracz.x, dy = ladownik.y - gracz.y, d = Math.max(8, Math.hypot(dx, dy)), az = Math.atan2(dy, dx), b = STATEK3D.zBoku(az), im = b ? b.im : STATEK.obraz; if (!b && !im?.naturalWidth) return null; const w = b ? b.w : STATEK.szer, h = b ? b.h : w * im.naturalHeight / im.naturalWidth;      // model 3D od strony patrzącego
    const el = (Math.max(0, wysokosc(ladownik.x, ladownik.y)) - Math.max(0, wysokosc(gracz.x, gracz.y)) - WZROK.OKO - d * d / (2 * promienPlanety())) / d;
    if (ob && d > 40) {                                    // teren na wysokości 70% kadłuba jest bliżej niż statek: nie widać
      const u = kol(ob, az), v = Math.floor((1 - (el + h * 0.7 / d - ob.el0) / (ob.el1 - ob.el0)) * ob.h), t = u >= 0 && u < ob.w && v >= 0 && v < ob.h ? ob.dal[v * ob.w + u] : 0;
      if (t && t < d * 0.9) return null;
    }
    return { im, d, az, el, w, h };
  }
  // Kąt, pod którym w narysowanym terenie widać ziemię nie dalszą niż d: tu kończy się niebo przed kimś, kto tam stoi. Najniższy z kilku
  // kierunków (az ± pol), żeby nic szerokiego nie wisiało na skarpie. Null: ziemi w tym miejscu obrazu nie widać.
  function grunt(ob, az, d, pol = 0) {
    let w = null; for (const r of pol ? [-1, -0.5, 0, 0.5, 1] : [0]) {
      const u = kol(ob, az + r * pol); if (u < 0) continue; const v = wierszZiemi(ob, u, d * 1.04 + 1);
      if (v && v < ob.h) { const k = ob.el0 + (1 - v / ob.h) * (ob.el1 - ob.el0); if (w === null || k < w) w = k; }
    }
    return w;
  }
  // Stawia rysunek na ziemi: y podstawy i linia, poniżej której zasłania go bliższy grunt (null: nic nie zasłania).
  function osadz(ob, az, d, pol, y, naY) { const k = ob ? grunt(ob, az, d, pol) : null; if (k === null) return [y, null]; const yz = naY(k); return y <= yz + 1 ? [yz, null] : [y, yz]; }
  function drzewa(g, szer, wys, naX, skX, skY, naY, od, ob) {
    const s = statekNaHoryzoncie(ob), sk = Math.sqrt(skX * skY), naPas = od === 9;      // sk: jedna skala rysunku, żeby wąski ekran go nie rozciągał
    const ziemia = naPas && ob ? ob.ziemia : Math.max(0, wysokosc(WZROK.stan.x, WZROK.stan.y));      // ta sama wysokość oczu co w narysowanym terenie
    const n = noc(WZROK.stan.x); g.save(); if (n > 0.05) g.filter = `brightness(${1 - 0.82 * n})`;
    for (const [d, az, rozm, t, o] of [...WZROK.stan.drzewa, ...(s ? [[s.d, s.az, 1, 'statek', null]] : [])].sort((a, b) => b[0] - a[0])) {
      if (t === 'statek') { let kw = s.w / d * sk, kh = s.h / d * sk, dol = naY(naPas && ob ? s.el + (Math.max(0, wysokosc(gracz.x, gracz.y)) - ziemia) / d : s.el); if (naPas) { const m = Math.min(1, wys * 0.8 / kh); kw *= m; kh *= m; dol = Math.min(dol, wys - 5); } dol = Math.max(dol, osadz(ob, s.az, s.d, 0, dol, naY)[0]); if (naPas) dol = Math.min(dol, wys - 5); if (kw > 2) { g.globalAlpha = 1; g.imageSmoothingQuality = 'high'; g.drawImage(s.im, naX(az) - kw * 0.5, dol - kh, kw, kh); } continue; }
      if (d < od) continue; const sp = roslina(o) || sprite(o.t, o.z % 6), hd = (t === 'swierk' ? 10 : t === 'palma' ? 7 : 8) * rozm, kh = hd / d * sk, kw = hd * sp.cv.width / sp.cv.height / d * sk, x = naX(az); if (x + kw < 0 || x - kw > szer) continue;
      // Wysokość liczona tak samo jak w narysowanym terenie, a podstawa zawsze dosunięta do widocznej ziemi: drzewo nigdy nie wisi.
      const zy = ob ? ob.ziemia : ziemia, hz = Math.max(0, wysokosc(o.x ?? WZROK.stan.x + Math.cos(az) * d, o.y ?? WZROK.stan.y + Math.sin(az) * d, Math.max(1, d * 0.015))), [dol, linia] = osadz(ob, az, d, kw * 0.14 / skX, naY((hz - zy - WZROK.OKO - d * d / (2 * promienPlanety())) / d), naY), wgl = kh * 0.022;
      g.save(); if (linia !== null) { g.beginPath(); g.rect(0, -1e4, szer, 1e4 + linia + 1); g.clip(); }
      g.globalAlpha = 1; g.imageSmoothingQuality = 'high'; if (linia === null && dol < wys + kh) { g.fillStyle = 'rgba(10,16,6,.42)'; g.beginPath(); g.ellipse(x, dol + wgl * 0.4, Math.max(2, kw * 0.17), Math.max(1, kh * 0.018), 0, 0, 7); g.fill(); }
      g.globalAlpha = Math.min(1, 0.55 + d / 60); g.drawImage(sp.cv, x - kw * (sp.ax ?? sp.cv.width / 2) / sp.cv.width, dol - kh * (sp.ay ?? sp.cv.height) / sp.cv.height + wgl, kw, kh);
      if (linia === null && kh > 60 && dol < wys + kh) { const tr = P.g.rosliny, pol = kw * 0.2, zd = Math.min(kh * 0.035, 26); for (const [k, f] of [[mieszaj(tr, [12, 20, 8], 0.45), 1], [mieszaj(tr, [150, 160, 80], 0.25), 0.7]]) { g.fillStyle = `rgb(${k.map((v) => v | 0)})`; g.beginPath(); for (let i = 0; i < 26; i++) { const a = hash(S + 733, i + f * 50, o.z) / 4294967296, b = hash(S + 734, i + f * 50, o.z) / 4294967296, gx = x + (a * 2 - 1) * pol, gy = dol + wgl * (1.1 - Math.abs(a * 2 - 1) * 0.9) + b * 2; g.moveTo(gx - zd * 0.12, gy); g.lineTo(gx + (b - 0.5) * zd * 0.7, gy - zd * f * (0.5 + b)); g.lineTo(gx + zd * 0.12, gy); } g.fill(); } }      // trawa zakrywa styk korzeni z ziemią
      g.restore();
    }
    g.restore();
  }
  function znak(g, x, y, kol, tekst, dol) { g.fillStyle = kol; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 4, y - 7); g.lineTo(x + 4, y - 7); g.closePath(); g.fill(); if (tekst) { g.textAlign = 'center'; obrys(g, tekst, x, dol ? y + 11 : y - 10); } }
  function obrys(g, t, x, y) { g.lineWidth = 3; g.lineJoin = 'round'; g.strokeStyle = 'rgba(8,10,13,.85)'; g.strokeText(t, x, y); g.fillText(t, x, y); }
  // Pas maluje się na własnym płótnie: przy obrocie co klatkę, a gdy kierunek stoi, siedem razy na sekundę (setki drzew w każdym rysowaniu).
  const plotnoPasa = document.createElement('canvas'), odPasa = { s: NaN, t: 0 };
  function rysujPas(g, znaki, kat) {
    obroc(kat); const t = performance.now(), c = plotnoPasa;
    if (c.width !== cv.width || c.height !== WYS_PASA) { c.width = cv.width; c.height = WYS_PASA; odPasa.s = NaN; } if (!c.width || !c.height) return;
    if (!(Math.abs(srodek - odPasa.s) < 2e-4 && t - odPasa.t < 140)) { odPasa.s = srodek; odPasa.t = t; malujPas(c.getContext('2d'), znaki); }
    const al = g.globalAlpha; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = al; g.drawImage(c, 0, 0); g.restore();
  }
  function malujPas(g, znaki) {
    const szer = cv.width, wys = WYS_PASA; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.beginPath(); g.rect(0, 0, szer, wys); g.clip();
    const mg = niebo(gracz.x)[1].map((v) => v | 0).join(','); g.fillStyle = `rgb(${mg})`; g.fillRect(0, 0, szer, wys);
    if (pas) {
      const od = (norm(srodek - POLE / 2) + Math.PI) / (2 * Math.PI) * PAS_W, ile = POLE / (2 * Math.PI) * PAS_W, a = Math.min(ile, PAS_W - od); g.imageSmoothingEnabled = true;
      g.drawImage(pas.cv, od, 0, a, PAS_H, 0, 0, szer * a / ile, wys); if (a < ile) g.drawImage(pas.cv, 0, 0, ile - a, PAS_H, szer * a / ile - 0.5, 0, szer * (1 - a / ile) + 0.5, wys);
    }
    drzewa(g, szer, wys, (az) => naPasie(az, szer), szer / POLE, wys / (EL[1] - EL[0]), (k) => wys - (k - EL[0]) / (EL[1] - EL[0]) * wys, 9, pas);
    // Mgła: pas to daleki widok, więc teren rozpływa się w kolorze nieba. Najgęściej nisko, gdzie bliskie stoki malują się grubo i z ostrymi brzegami.
    const hy = wys - (0 - EL[0]) / (EL[1] - EL[0]) * wys, mgla = g.createLinearGradient(0, 0, 0, wys);
    mgla.addColorStop(0, `rgba(${mg},.12)`); mgla.addColorStop(Math.max(0.05, hy / wys - 0.12), `rgba(${mg},.3)`); mgla.addColorStop(Math.min(0.95, hy / wys + 0.1), `rgba(${mg},.62)`); mgla.addColorStop(1, `rgba(${mg},.82)`);
    g.fillStyle = mgla; g.fillRect(0, 0, szer, wys);
    const dol = g.createLinearGradient(0, wys - 26, 0, wys); dol.addColorStop(0, 'rgba(0,0,0,0)'); dol.addColorStop(1, 'rgba(0,0,0,1)');      // dolny brzeg znika w obrazie gry, bez twardej krawędzi
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = dol; g.fillRect(0, wys - 26, szer, 26); g.globalCompositeOperation = 'source-over';
    g.font = '600 10px ui-monospace, Menlo, Consolas, monospace'; g.textAlign = 'center';
    for (const [k, n] of [[0, 'PÓŁNOC'], [45, 'PN-WSCH.'], [90, 'WSCHÓD'], [135, 'PD-WSCH.'], [180, 'POŁUDNIE'], [-135, 'PD-ZACH.'], [-90, 'ZACHÓD'], [-45, 'PN-ZACH.']]) { const x = naPasie(POLNOC + k * RAD, szer); if (x < 30 || x > szer - 30) continue; g.fillStyle = 'rgba(230,226,214,.8)'; obrys(g, n, x, wys - 5); }
    g.font = '600 12px ui-monospace, Menlo, Consolas, monospace';
    for (const z of znaki) {                               // za plecami: strzałka przy bliższym brzegu
      const az = Math.atan2(z.y - gracz.y, z.x - gracz.x), x = naPasie(az, szer), d = Math.hypot(z.x - gracz.x, z.y - gracz.y), t = `${z.n} ${d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km'}`;
      if (x >= 24 && x <= szer - 24) { znak(g, x, 34, z.kol, t); continue; }
      g.fillStyle = z.kol; g.textAlign = x < 24 ? 'left' : 'right'; obrys(g, x < 24 ? '◂ ' + t : t + ' ▸', x < 24 ? 8 : szer - 8, 46 + (z.i || 0) * 13);
    }
    g.restore();
  }

  // ---------- Lornetka: wycinek na cały ekran. Obraz ciągnie się ręką (myszą albo palcem), pas 360° nad oknem przenosi w dowolną stronę ----------
  // Teren trzymamy w kolumnach o stałym kierunku (numer n → kierunek (n + ½) · krokK), w buforze zawiniętym w kółko: przy obrocie liczą się
  // tylko nowe kolumny, od grubych do drobnych. Pod spodem leży rozciągnięty pas horyzontu, więc nigdzie nie ma dziury. lor.az nie jest zawijany.
  const lor = { wl: false, az: 0, el: 0.01, razy: 4, celR: 4, max: 8, b: null, stary: null, vaz: 0, vel: 0, dokad: null, chwyt: null, zmianaR: 0, od: 0 }, RAZY_MIN = 2, EL_LOR = [-0.12, 0.3];
  const poleLor = (r = lor.razy) => 64 * RAD / r, mod = (a, b) => ((a % b) + b) % b;
  // Wysokość widnokręgu w danym kierunku (z pasa): tam patrzy lornetka po podniesieniu i po skoku, a nie w zbocze pod nogami.
  function widnokrag(az) { if (!pas) return 0.012; const v = wierszZiemi(pas, kol(pas, az), Infinity); return v >= pas.h ? 0.012 : Math.max(EL_LOR[0], EL[0] + (1 - v / pas.h) * (EL[1] - EL[0])); }
  function lornetka(wl, az, max) {
    if (lor.wl && !wl) srodek = cel2 = norm(lor.az); lor.wl = wl; lor.chwyt = null; if (!wl) { lor.b = lor.stary = null; return; }
    lor.max = max; lor.celR = Math.min(max, Math.max(RAZY_MIN, lor.celR)); Object.assign(lor, { az, el: widnokrag(az), razy: lor.celR * 0.6, b: null, stary: null, vaz: 0, vel: 0, dokad: null, zmianaR: 0, od: performance.now() });
  }
  function nowyLor(x, y, o) {
    const W = Math.min(880, Math.round(cv.width / 2)), kat = poleLor(lor.celR), krokK = kat / W, pol = kat / 2 * o.h / cv.width, dol = EL_LOR[0] - pol, gora = EL_LOR[1] + pol, BW = Math.ceil(W * o.w / cv.width * 1.5 / 16) * 16 + 32, BH = Math.ceil(Math.min(gora - dol, pol * 8) / krokK);
    const el1 = Math.max(dol + BH * krokK, Math.min(gora, lor.el + BH * krokK / 2)), ob = nowy(BW, BH, x, y, 0, 0, el1 - BH * krokK, el1, 1.028, true);
    return Object.assign(ob, { krokK, n0: Math.floor((lor.az / krokK - BW / 2) / 16) * 16, pix: new Uint32Array(ob.img.data.buffer), poz: new Uint8Array(BW), razy: lor.celR, pol, zakres: EL[1] - EL[0], kiedy: performance.now(), jest: false });      // poz: 0 pusta, 1 policzona, k powtórzona z grubszej
  }
  // Kolumna bufora dla kierunku albo −1. Pas horyzontu ma stałe 360°, bufor lornetki jeździ za wzrokiem.
  function kol(ob, az) {
    if (ob.n0 === undefined) { const a = norm(az - ob.az0 - ob.kat / 2) + ob.kat / 2, u = Math.min(ob.w - 1, Math.floor(a / ob.kat * ob.w)); return u < 0 || a > ob.kat ? -1 : u; }
    const n = Math.floor((lor.az + norm(az - lor.az)) / ob.krokK); if (n < ob.n0 || n >= ob.n0 + ob.w) return -1; const u = mod(n, ob.w); return ob.poz[u] ? u : -1;
  }
  // Pierwszy wiersz od góry z ziemią nie dalszą niż d (ob.h: nie ma). W dół kolumny jest coraz bliżej, więc wystarczy połowienie.
  function wierszZiemi(ob, u, d) { let a = 0, b = ob.h; while (a < b) { const v = (a + b) >> 1, q = ob.dal[v * ob.w + u]; if (q && q <= d) b = v; else a = v + 1; } return a; }
  function przesunBufor(ob) {
    const n0 = Math.floor((lor.az / ob.krokK - ob.w / 2) / 16) * 16, ile = n0 - ob.n0; if (!ile) return; const od = Math.abs(ile) >= ob.w ? n0 : ile > 0 ? ob.n0 + ob.w : n0, po = Math.abs(ile) >= ob.w ? n0 + ob.w : ile > 0 ? n0 + ob.w : ob.n0; ob.n0 = n0;
    for (let n = od; n < po; n += 16) { const u = mod(n, ob.w); for (let v = 0, i = u; v < ob.h; v++, i += ob.w) ob.pix.fill(0, i, i + 16); ob.poz.fill(0, u, u + 16); ob.g.clearRect(u, 0, 16, ob.h); }
  }
  function liczLor(ob, ms, pw) {                           // pw: połowa widocznego pola w kolumnach
    const t0 = performance.now(), s = lor.az / ob.krokK, a = Math.max(ob.n0, Math.floor((s - pw) / 16) * 16), b = Math.min(ob.n0 + ob.w, Math.ceil(s + pw)), c = ob.n0, d = c + ob.w, brudne = [];
    etapy: for (const [k, l, p] of [[16, a, b], [8, a, b], [4, a, b], [16, c, d], [2, a, b], [1, a, b], [4, c, d], [1, c, d]]) for (let n = l; n < p; n += k) {
      const u = mod(n, ob.w); if (ob.poz[u] === 1) continue; if (performance.now() - t0 > ms) break etapy;
      kolumna(ob, u, (n + 0.5) * ob.krokK); ob.poz[u] = 1; let q = 1; for (; q < k && u + q < ob.w && (!ob.poz[u + q] || ob.poz[u + q] > k); q++) ob.poz[u + q] = k;
      if (q > 1) for (let v = 0, i = u; v < ob.h; v++, i += ob.w) { ob.pix.fill(ob.pix[i], i + 1, i + q); ob.dal.fill(ob.dal[i], i + 1, i + q); }
      brudne.push([u, u + q]);
    }
    brudne.sort((p, q) => p[0] - q[0]); for (let i = 0; i < brudne.length;) { const l = brudne[i][0]; let p = brudne[i][1]; while (++i < brudne.length && brudne[i][0] <= p) p = Math.max(p, brudne[i][1]); ob.g.putImageData(ob.img, 0, 0, l, 0, p - l, ob.h); }
    if (brudne.length) ob.jest = true;
  }
  function lorKrok(x, y, dt, kx, ky, szybko) {             // kx, ky: klawisze −1…1
    const kat = poleLor(), o = okno(cv.width, cv.height), t = performance.now(), dk = Math.min(0.05, dt); lor.razy += (lor.celR - lor.razy) * (1 - Math.exp(-dk * 11)); if (Math.abs(lor.celR - lor.razy) < 0.004) lor.razy = lor.celR;
    if (kx || ky) lor.dokad = null;
    if (!lor.chwyt) {
      const v = kat * (szybko ? 2.4 : 0.8), g = Math.exp(-dk * (kx || ky ? 7 : 4.5)); lor.vaz = kx * v + (lor.vaz - kx * v) * g; lor.vel = ky * v * 0.6 + (lor.vel - ky * v * 0.6) * g; lor.az += lor.vaz * dk; lor.el += lor.vel * dk;
      if (lor.dokad) { const r = norm(lor.dokad[0] - lor.az), e = lor.dokad[1] - lor.el, q = 1 - Math.exp(-dk * 9); lor.az += r * q; lor.el += e * q; if (Math.abs(r) + Math.abs(e) < kat * 0.002) lor.dokad = null; }
    } else if (t - lor.chwyt.t > 70) lor.vaz = lor.vel = 0;      // ręka stanęła: po puszczeniu obraz nie odjeżdża
    lor.el = Math.max(EL_LOR[0], Math.min(EL_LOR[1], lor.el)); srodek = cel2 = norm(lor.az);
    const b = lor.b, zle = !b || Math.hypot(b.x - x, b.y - y) > 1 || t - b.kiedy > 60000 || (b.razy !== lor.celR && t - lor.zmianaR > 130) || b.szer !== cv.width || b.wys !== cv.height || lor.el + b.pol > b.el1 + 1e-6 || lor.el - b.pol < b.el0 - 1e-6;
    if (zle) { if (b?.jest) lor.stary = b; lor.b = Object.assign(nowyLor(x, y, o), { szer: cv.width, wys: cv.height }); } else przesunBufor(b);
    const pw = poleLor() / 2 * o.w / cv.width / lor.b.krokK; liczLor(lor.b, lor.chwyt || lor.dokad || Math.abs(lor.vaz) + Math.abs(lor.vel) > kat * 0.02 ? 6 : 11, pw);      // w ruchu ważniejsza płynność niż ostrość
    if (lor.stary && pelny(lor.b, pw)) lor.stary = null;
  }
  function pelny(ob, pw) { const s = lor.az / ob.krokK; for (let n = Math.max(ob.n0, Math.floor(s - pw)); n < Math.min(ob.n0 + ob.w, s + pw); n++) { const p = ob.poz[mod(n, ob.w)]; if (!p || p > 2) return false; } return true; }
  // Ręka na obrazie: ciągnięcie przesuwa go 1:1, krótkie stuknięcie ustawia ten punkt na środku. Na pasie 360°: patrz w tę stronę.
  const naPas360 = (x, y) => { const o = okno(cv.width, cv.height), z = 8 * o.u; return y > o.ps - z && y < o.ps + o.hs + z && x > o.x - 12 && x < o.x + o.w + 12; };
  const patrzPasem = (x) => { const o = okno(cv.width, cv.height), r = Math.max(-0.5, Math.min(0.5, (x - o.cx) / o.w)); const az = POLNOC + r * 2 * Math.PI; lor.dokad = [az, widnokrag(az)]; lor.vaz = lor.vel = 0; };
  function chwyc(x, y) { const pasek = naPas360(x, y); lor.chwyt = pasek ? null : { x, y, x0: x, y0: y, t: performance.now(), t0: performance.now() }; lor.naPasku = pasek; if (pasek) patrzPasem(x); else { lor.dokad = null; lor.vaz = lor.vel = 0; } }
  function ciagnij(x, y) {
    if (lor.naPasku) { patrzPasem(x); return; } const c = lor.chwyt; if (!c) return; const t = performance.now(), k = poleLor() / cv.width, da = -(x - c.x) * k, de = (y - c.y) * k, dt = Math.max(0.004, (t - c.t) / 1000), w = Math.min(1, dt * 18);
    lor.az += da; lor.el += de; lor.vaz += (da / dt - lor.vaz) * w; lor.vel += (de / dt - lor.vel) * w; c.x = x; c.y = y; c.t = t;
  }
  function pusc(stuk) {
    const c = lor.chwyt; lor.chwyt = null; lor.naPasku = false; if (!c) return; const m = poleLor() * 3; lor.vaz = Math.max(-m, Math.min(m, lor.vaz)); lor.vel = Math.max(-m, Math.min(m, lor.vel)); if (performance.now() - c.t > 70) lor.vaz = lor.vel = 0;
    if (stuk && Math.hypot(c.x - c.x0, c.y - c.y0) < 7 && performance.now() - c.t0 < 350) { const o = okno(cv.width, cv.height), k = poleLor() / cv.width; lor.vaz = lor.vel = 0; lor.dokad = [lor.az + (c.x0 - o.cx) * k, Math.max(EL_LOR[0], Math.min(EL_LOR[1], lor.el - (c.y0 - o.cy) * k))]; }
  }
  function przybliz(r) { const n = Math.max(RAZY_MIN, Math.min(lor.max, lor.celR * r)); if (n !== lor.celR) { lor.celR = n; lor.zmianaR = performance.now(); } }
  // Punkt w środku lornetki: { d, x, y, h } albo null (niebo).
  function cel() {
    for (const b of [lor.b, lor.stary]) {
      const u = b ? kol(b, lor.az) : -1; if (u < 0) continue; const v = Math.max(0, Math.min(b.h - 1, Math.floor((b.el1 - lor.el) / b.krokK))); let d = b.dal[v * b.w + u]; if (!d) { const q = wierszZiemi(b, u, Infinity); if (q < b.h && q - v < b.pol * 0.12 / b.krokK) d = b.dal[q * b.w + u]; }
      if (!d) return null; const x = b.x + Math.cos(lor.az) * d, y = b.y + Math.sin(lor.az) * d; return { d, x, y, h: Math.max(0, wysokosc(x, y, Math.max(1, d * 0.015))) };
    } return null;
  }
  function podpis(g, t, x, y) { g.font = '600 12px ui-monospace, Menlo, Consolas, monospace'; g.textAlign = 'center'; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillText(t, x + 1, y + 1); g.fillStyle = '#e6e2d6'; g.fillText(t, x, y); }
  // Elektrolornetka: szerokie okno z zaokrąglonymi rogami i wcięciami, z lewej zielona skala nachylenia, czerwone znaczniki, u dołu pasek azymutu.
  let maska = null;
  function okno(szer, wys) {
    const pul = (document.querySelector('#mLorn:not([hidden])') || document.getElementById('mPulpit'))?.getBoundingClientRect(), k = wys / innerHeight, dno = pul && pul.height ? Math.min(wys, pul.top * k) : wys, u = Math.max(0.55, Math.min(1.5, szer / 1500)), hs = Math.max(34, 44 * u), gora = hs + 34 * u, dol = Math.max(gora + 160, dno - 54 * u);
    const h = Math.min(dol - gora, szer * 0.8 / (szer < wys ? 1.15 : 2.2)), w = Math.min(szer * 0.8, h * 2.9), cy = (gora + dol) / 2; return { u, w, h, cx: szer / 2, cy, x: szer / 2 - w / 2, y: cy - h / 2, hs, ps: cy - h / 2 - hs - 16 * u };      // hs, ps: wysokość i góra pasa 360°
  }
  function obrysOkna(g, o) {
    const { x, y, w, h, u } = o, r = h * 0.13, nw = w * 0.19, nh = h * 0.075, s = nh * 1.5, bw = w * 0.1, bh = h * 0.045; g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, o.cy - bh); g.lineTo(x + w - bw, o.cy - bh * 0.3); g.lineTo(x + w - bw, o.cy + bh * 0.3); g.lineTo(x + w, o.cy + bh); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(o.cx + nw + s, y + h); g.quadraticCurveTo(o.cx + nw + s * 0.5, y + h, o.cx + nw, y + h - nh); g.lineTo(o.cx - nw, y + h - nh); g.quadraticCurveTo(o.cx - nw - s * 0.5, y + h, o.cx - nw - s, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, o.cy + bh); g.lineTo(x + bw, o.cy + bh * 0.3); g.lineTo(x + bw, o.cy - bh * 0.3); g.lineTo(x, o.cy - bh); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  }
  const ZNAKI = [0b1111011, 0b1010111, 0b1101101, 0b0111110, 0b1110101, 0b1011110, 0b1101011, 0b0111101, 0b1011011, 0b1110110];      // własne pismo: siedem kresek w kwadracie
  function pismo(g, t, x, y, a) { for (let i = 0; i < t.length; i++) { const z = ZNAKI[t.charCodeAt(i) % 10], X = x + i * a * 1.5; g.beginPath(); [[0, 0, 1, 0], [1, 0, 1, 0.5], [1, 0.5, 1, 1], [0, 1, 1, 1], [0, 0.5, 0, 1], [0, 0, 0, 0.5], [0.5, 0, 0.5, 1]].forEach(([p, q, r, s], k) => { if (z >> k & 1) { g.moveTo(X + p * a, y + q * a); g.lineTo(X + r * a, y + s * a); } }); g.stroke(); } }
  function pulpitLornetki(g, o, opis) {
    const { x, y, w, h, u, cx, cy } = o, ZIEL = '#39e07a', CZERW = '#ff3b34', t = performance.now(), cz = (n) => `600 ${Math.round(n * u)}px Bahnschrift, "Segoe UI", system-ui, sans-serif`; g.save();
    g.save(); obrysOkna(g, o); g.clip(); g.globalCompositeOperation = 'soft-light'; g.fillStyle = 'rgba(70,120,190,.5)'; g.fillRect(x, y, w, h); g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgba(60,96,150,.12)'; g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(6,12,24,.1)'; for (let v = y; v < y + h; v += 3) g.fillRect(x, v, w, 1); const gr = g.createRadialGradient(cx, cy, h * 0.35, cx, cy, w * 0.58); gr.addColorStop(0, 'rgba(4,8,20,0)'); gr.addColorStop(1, 'rgba(4,8,20,.5)'); g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(210,232,255,.2)'; g.lineWidth = 1.5 * u; g.strokeRect(cx - w * 0.27, cy - h * 0.28, w * 0.54, h * 0.56); g.restore();
    g.strokeStyle = 'rgba(120,170,225,.45)'; g.lineWidth = 1.5 * u; obrysOkna(g, o); g.stroke(); g.shadowBlur = 7 * u;
    // Nachylenie w stopniach: skala i wskaźnik
    const sx = x - 16 * u, gs = y + h * 0.18, ds = y + h * 0.82, st = lor.el / RAD, gd = 18, dd = -7; g.shadowColor = g.fillStyle = g.strokeStyle = ZIEL; g.lineWidth = 2 * u; g.beginPath(); for (let i = 0; i <= 10; i++) { const v = gs + (ds - gs) * i / 10; g.moveTo(sx, v); g.lineTo(sx - (i % 5 ? 7 : 14) * u, v); } g.stroke();
    g.font = cz(15); g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText(`${gd}°`, sx - 19 * u, gs); g.fillText(`−${-dd}°`, sx - 19 * u, ds); const vs = ds - (Math.max(dd, Math.min(gd, st)) - dd) / (gd - dd) * (ds - gs); g.beginPath(); g.moveTo(sx - 17 * u, vs); g.lineTo(sx - 29 * u, vs - 7 * u); g.lineTo(sx - 29 * u, vs + 7 * u); g.closePath(); g.fill();
    // Azymut w stopniach: pasek w dolnym wcięciu
    const pw = w * 0.27, ph = 27 * u, py = y + h - h * 0.075 + 8 * u, az = ((norm(lor.az - POLNOC) / RAD) % 360 + 360) % 360; g.shadowBlur = 0; g.fillStyle = '#0f5a35'; g.beginPath(); g.roundRect(cx - pw / 2, py, pw, ph, 4 * u); g.fill(); g.strokeStyle = 'rgba(90,240,160,.6)'; g.lineWidth = 1; g.stroke();
    g.save(); g.clip(); g.fillStyle = 'rgba(100,235,160,.45)'; g.fillRect(cx - 27 * u, py + 3 * u, 54 * u, ph - 6 * u); g.font = cz(19); g.textAlign = 'center'; const krok = 5, skok = pw / 3.1; for (let k = -2; k <= 2; k++) { const v = (Math.round(az / krok) + k) * krok, X = cx + (v - az) / krok * skok; g.fillStyle = '#d4ffe4'; g.fillText(String((v + 360) % 360).padStart(3, '0'), X, py + ph / 2 + 1); g.fillRect(X + skok / 2 - 2 * u, py + ph / 2 - 2 * u, 4 * u, 4 * u); } g.restore();
    // Czerwone znaczniki: zapis własnym pismem i lampka, opis celu pod spodem
    g.shadowBlur = 7 * u; g.shadowColor = g.fillStyle = g.strokeStyle = CZERW;
    g.lineWidth = 1.8 * u; pismo(g, String(Math.round(Math.abs(gracz.x)) % 90000 + 10000), x + w * 0.13, y + h + 12 * u, 11 * u); if (t % 1400 < 900) { g.beginPath(); g.arc(x + w * 0.065, y + h * 0.12, 5 * u, 0, 7); g.fill(); }
    g.shadowColor = g.fillStyle = ZIEL; g.font = cz(16); g.textAlign = 'right'; g.fillText(opis.replace(/\s{2,}/g, '  ·  ').replace(/[ ·]+$/, ''), x + w - h * 0.06, y + h + 18 * u); g.restore();
  }
  // Pas 360° nad oknem: cały widnokrąg, północ na środku, jasna ramka to wycinek w lornetce. Dotknięcie przenosi wzrok.
  function pas360(g, o, znaki) {
    const { x, w, ps: y, hs: h, u, cx } = o, naX = (az) => cx + norm(az - POLNOC) / (2 * Math.PI) * w; g.save(); g.beginPath(); g.roundRect(x, y, w, h, 5 * u); g.save(); g.clip(); g.fillStyle = '#0b1420'; g.fillRect(x, y, w, h);
    if (pas) { const od = mod((POLNOC - Math.PI + Math.PI) / (2 * Math.PI) * PAS_W, PAS_W), a = PAS_W - od, p = w * a / PAS_W; g.drawImage(pas.cv, od, 0, a, PAS_H, x, y, p + 0.5, h); if (od) g.drawImage(pas.cv, 0, 0, od, PAS_H, x + p, y, w - p, h); }
    const kat = poleLor() * o.w / cv.width, rw = Math.max(8, kat / (2 * Math.PI) * w), rx = naX(lor.az); g.fillStyle = 'rgba(4,10,20,.45)'; g.beginPath(); g.rect(x, y, w, h); for (const d of [-w, 0, w]) { g.moveTo(rx + d - rw / 2, y); g.lineTo(rx + d - rw / 2, y + h); g.lineTo(rx + d + rw / 2, y + h); g.lineTo(rx + d + rw / 2, y); g.closePath(); } g.fill('evenodd');
    g.font = `600 ${Math.round(Math.max(10, 12 * u))}px Bahnschrift, "Segoe UI", system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; for (const [k, n] of [[0, 'Północ'], [90, 'Wschód'], [-90, 'Zachód']]) { g.fillStyle = '#e6f4ff'; obrys(g, n, naX(POLNOC + k * RAD), y + h - 5); } g.textAlign = 'left'; obrys(g, 'Płd.', x + 6, y + h - 5); g.textAlign = 'right'; obrys(g, 'Płd.', x + w - 6, y + h - 5);
    for (const z of znaki) znak(g, naX(Math.atan2(z.y - gracz.y, z.x - gracz.x)), y + 10, z.kol, ''); g.strokeStyle = '#d4ffe4'; g.lineWidth = Math.max(1.5, 2 * u); for (const d of [-w, 0, w]) g.strokeRect(rx + d - rw / 2, y + 1, rw, h - 2); g.restore();
    g.strokeStyle = 'rgba(120,170,225,.55)'; g.lineWidth = 1.5 * u; g.beginPath(); g.roundRect(x, y, w, h, 5 * u); g.stroke(); g.restore();
  }
  function rysujBufor(g, b, szer, kat, naY) {              // bufor jest zawinięty: najwyżej dwa kawałki
    const p = b.krokK / kat * szer, x0 = szer / 2 + (b.n0 * b.krokK - lor.az) / kat * szer, u0 = mod(b.n0, b.w), y0 = naY(b.el1), wy = naY(b.el0) - y0; g.drawImage(b.cv, u0, 0, b.w - u0, b.h, x0, y0, (b.w - u0) * p + 0.5, wy); if (u0) g.drawImage(b.cv, 0, 0, u0, b.h, x0 + (b.w - u0) * p, y0, u0 * p, wy);
  }
  function rysujTlo(g, szer, wys, kat, naY) {              // rozmyty teren z pasa horyzontu, zanim policzą się ostre kolumny
    const nb = niebo(gracz.x); g.fillStyle = `rgb(${nb[1].map((v) => v | 0)})`; g.fillRect(0, -wys, szer, wys * 3); if (!pas) return;
    const od = (norm(lor.az - kat / 2) + Math.PI) / (2 * Math.PI) * PAS_W, ile = kat / (2 * Math.PI) * PAS_W, a = Math.min(ile, PAS_W - od), y1 = naY(EL[1]), y0 = naY(EL[0]);
    for (const [s, w, x] of [[od, a, 0], ...(a < ile ? [[0, ile - a, szer * a / ile]] : [])]) { const d = szer * w / ile + 0.5; g.drawImage(pas.cv, s, 0, w, 1, x, y1 - wys * 3, d, wys * 3 + 1); g.drawImage(pas.cv, s, PAS_H - 2, w, 1, x, y0 - 1, d, wys * 3); g.drawImage(pas.cv, s, 0, w, PAS_H, x, y1, d, y0 - y1); }
  }
  function rysujLornetke(g, punkty, opis, znaki = []) {                // punkty: [{ x, y, h, kol, r (m), n, przez: widać przez zasłony }]
    const szer = cv.width, wys = cv.height, b = lor.b?.jest ? lor.b : lor.stary, kat = poleLor(), R = promienPlanety();
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#05070a'; g.fillRect(0, 0, szer, wys);
    const naX = (az) => szer / 2 + norm(az - lor.az) / kat * szer, naY = (k) => wys / 2 - (k - lor.el) / kat * szer;
    const o = okno(szer, wys); g.save(); g.translate(0, o.cy - wys / 2); rysujTlo(g, szer, wys, kat, naY); if (lor.stary) rysujBufor(g, lor.stary, szer, kat, naY); if (lor.b?.jest) rysujBufor(g, lor.b, szer, kat, naY);
    for (const p of b ? punkty : []) {                       // bez policzonego terenu nie byłoby na czym ich postawić
      const dx = p.x - gracz.x, dy = p.y - gracz.y, d = Math.hypot(dx, dy), az = Math.atan2(dy, dx); if (d < 8 || Math.abs(norm(az - lor.az)) > kat * 0.55) continue;
      const u = kol(b, az), elp = (Math.max(0, wysokosc(p.x, p.y)) + p.h - (Math.max(0, wysokosc(gracz.x, gracz.y)) + WZROK.OKO) - d * d / (2 * R)) / d, v = Math.floor((b.el1 - elp) / b.krokK);
      const zasl = u >= 0 && v >= 0 && v < b.h && b.dal[v * b.w + u] && b.dal[v * b.w + u] < d * 0.9; if (zasl && !p.przez) continue;
      const x = naX(az), y = naY(elp), r = Math.max(2, Math.atan(p.r / d) / kat * szer), m1 = szer / kat / d;
      if (p.rys && m1 > 1) { const [y0, linia] = osadz(b, az, d, 0, naY(elp - p.h / d), naY); g.save(); if (linia !== null) { g.beginPath(); g.rect(0, -1e4, szer, 1e4 + linia + 1); g.clip(); } g.translate(x, y0); g.scale(m1, m1); p.rys(g); g.restore(); if (p.n) podpis(g, p.n, x, y0 - p.wys * m1 - 10); continue; }
      g.globalAlpha = zasl ? 0.5 : 1; if (p.swieci) { const gr = g.createRadialGradient(x, y, 0, x, y, r * 5); gr.addColorStop(0, p.kol); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha *= 0.6; g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 5, 0, 7); g.fill(); g.globalAlpha = zasl ? 0.5 : 1; }
      g.fillStyle = p.kol; g.beginPath(); g.ellipse(x, y, r * (p.szer || 1), r, 0, 0, 7); g.fill(); g.globalAlpha = 1;
      if (p.n) podpis(g, p.n, x, y - r * 2.2 - 6);
    }
    if (b) drzewa(g, szer, wys, naX, szer / kat, szer / kat, naY, 20, b); g.restore();      // bliższe drzewa odsuwa się głową
    if (!maska || maska.width !== szer || maska.height !== wys || maska.okno !== `${o.x | 0},${o.y | 0},${o.h | 0}`) {
      maska = document.createElement('canvas'); maska.width = szer; maska.height = wys; maska.okno = `${o.x | 0},${o.y | 0},${o.h | 0}`; const m = maska.getContext('2d'); m.fillStyle = '#02040a'; m.fillRect(0, 0, szer, wys); const s = m.createLinearGradient(0, o.y - 40 * o.u, 0, o.y + o.h + 40 * o.u); s.addColorStop(0, 'rgba(14,24,50,0)'); s.addColorStop(0.12, 'rgba(14,24,50,.75)'); s.addColorStop(0.88, 'rgba(14,24,50,.75)'); s.addColorStop(1, 'rgba(14,24,50,0)'); m.fillStyle = s; m.fillRect(0, o.y - 40 * o.u, szer, o.h + 80 * o.u);
      m.globalCompositeOperation = 'destination-out'; m.filter = 'blur(1.2px)'; obrysOkna(m, o); m.fill();
    }
    g.drawImage(maska, 0, 0); pulpitLornetki(g, o, opis); pas360(g, o, znaki);
    const tp = (performance.now() - lor.od) / 1000; if (tp < 9) { g.globalAlpha = Math.min(1, (9 - tp) / 1.5); g.textBaseline = 'alphabetic'; const l = document.body.classList.contains('dotyk') ? ['Przeciągnij palcem, żeby się rozejrzeć', 'Dwa palce: powiększenie. Pas u góry: inna strona świata'] : ['Przeciągnij obraz myszą albo użyj strzałek', 'Kółko: powiększenie. Pas u góry: inna strona świata']; g.fillStyle = 'rgba(4,12,22,.78)'; const sw = Math.min(o.w * 0.94, 430); g.beginPath(); g.roundRect(o.cx - sw / 2, o.y + 14 * o.u, sw, 48, 8); g.fill(); g.font = '600 14px Bahnschrift, "Segoe UI", system-ui, sans-serif'; g.textAlign = 'center'; g.fillStyle = '#d4ffe4'; l.forEach((q, i) => g.fillText(q, o.cx, o.y + 14 * o.u + 20 + i * 18, sw - 16)); g.globalAlpha = 1; }
    g.strokeStyle = 'rgba(214,234,255,.55)'; g.lineWidth = 1.2; g.beginPath(); for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(o.cx + a * 7, o.cy + c * 7); g.lineTo(o.cx + a * 20, o.cy + c * 20); } g.stroke();
    g.restore();
  }
  return { STATEK, POLNOC, WYS_PASA, lor, krok, rysujPas, lornetka, lorKrok, chwyc, ciagnij, pusc, przybliz, rysujLornetke, cel, norm, get pas() { return pas; }, get srodek() { return srodek; }, zeruj() { pas = nast = null; } };
})();
