'use strict';
// Horyzont wypraw (narzedzia/misje/PROJEKT.md 4): panorama z oczu postaci liczona z prawdziwego terenu, z krzywizną planety.
// Pas u góry ekranu to obręcz wokół gracza: pokazuje stronę, w którą patrzy postać, w ośmiu pozycjach co 45°. Lornetka rysuje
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
  function kolumna(ob, u) {
    const { dane, w, h } = ob, a = ob.az0 + (u + 0.5) / w * ob.kat, ca = Math.cos(a), sa = Math.sin(a), R = promienPlanety();
    const wiersz = (k) => h - (k - ob.el0) / (ob.el1 - ob.el0) * h, gora = ob.barwy[0], hor = ob.barwy[1];
    let d = 22, dol = h, hp = ob.ziemia, szczyt = 0;
    for (let v = 0; v < h; v++) { const k = ob.el0 + (1 - (v + 0.5) / h) * (ob.el1 - ob.el0), t = Math.max(0, Math.min(1, k / (0.16 + (ob.el1 - ob.el0) * 0.4))), i = (v * w + u) * 4; for (let c = 0; c < 3; c++) dane[i + c] = hor[c] + (gora[c] - hor[c]) * Math.sqrt(t); dane[i + 3] = 255; ob.dal[v * w + u] = 0; }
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
  function nowy(w, h, x, y, az0, kat, el0, el1, krok) {
    const cv2 = document.createElement('canvas'); cv2.width = w; cv2.height = h; const g = cv2.getContext('2d'), img = g.createImageData(w, h), z = Math.max(0, wysokosc(x, y));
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
  // Środek pasa: najbliższy z 8 kierunków. Zmienia się dopiero 8° za granicą sektora, żeby nie skakał, i dojeżdża płynnie krótszą stroną.
  const SEKTOR = 45 * RAD; let sektor = 0, srodek = POLNOC, obrotT = 0;
  function obroc(kat) {
    const t = performance.now(), dt = Math.min(0.1, (t - obrotT) / 1000); obrotT = t;
    if (Number.isFinite(kat) && Math.abs(norm(kat - POLNOC - sektor * SEKTOR)) > SEKTOR / 2 + 8 * RAD) sektor = (Math.round(norm(kat - POLNOC) / SEKTOR) + 8) % 8;
    const r = norm(POLNOC + sektor * SEKTOR - srodek); srodek = Math.abs(r) < 0.002 ? norm(POLNOC + sektor * SEKTOR) : norm(srodek + r * (1 - Math.exp(-dt * 6)));
  }
  const naPasie = (az, szer) => szer / 2 + norm(az - srodek) / POLE * szer;      // kierunek → piksel pasa (poza [0, szer]: za plecami)
  // Drzewa obok to te same rysunki co w scenie, w wielkości kątowej: w lesie zasłaniają panoramę.
  // Statek kuriera stoi między nimi: bliższe drzewa go zasłaniają, a wzgórze po drodze chowa.
  const STATEK = { szer: 18, obraz: null };                // m; obraz podaje misja.js
  function statekNaHoryzoncie(ob) {
    const im = STATEK.obraz; if (!im?.naturalWidth || !ladownik) return null;
    const dx = ladownik.x - gracz.x, dy = ladownik.y - gracz.y, d = Math.max(8, Math.hypot(dx, dy)), az = Math.atan2(dy, dx), w = STATEK.szer, h = w * im.naturalHeight / im.naturalWidth;
    const el = (Math.max(0, wysokosc(ladownik.x, ladownik.y)) - Math.max(0, wysokosc(gracz.x, gracz.y)) - WZROK.OKO - d * d / (2 * promienPlanety())) / d;
    if (ob && d > 40) {                                    // teren na wysokości 70% kadłuba jest bliżej niż statek: nie widać
      const a = norm(az - ob.az0 - ob.kat / 2) + ob.kat / 2, u = Math.floor(a / ob.kat * ob.w), v = Math.floor((1 - (el + h * 0.7 / d - ob.el0) / (ob.el1 - ob.el0)) * ob.h), t = u >= 0 && u < ob.w && v >= 0 && v < ob.h ? ob.dal[v * ob.w + u] : 0;
      if (t && t < d * 0.9) return null;
    }
    return { im, d, az, el, w, h };
  }
  // Kąt, pod którym w narysowanym terenie widać ziemię nie dalszą niż d: tu kończy się niebo przed kimś, kto tam stoi. Najniższy z kilku
  // kierunków (az ± pol), żeby nic szerokiego nie wisiało na skarpie. Null: ziemi w tym miejscu obrazu nie widać.
  function grunt(ob, az, d, pol = 0) {
    let w = null; for (const r of pol ? [-1, -0.5, 0, 0.5, 1] : [0]) {
      const a = norm(az + r * pol - ob.az0 - ob.kat / 2) + ob.kat / 2, u = Math.min(ob.w - 1, Math.floor(a / ob.kat * ob.w)); if (u < 0 || a > ob.kat) continue;
      for (let v = 0; v < ob.h; v++) { const q = ob.dal[v * ob.w + u]; if (q && q <= d * 1.04 + 1) { const k = ob.el0 + (1 - v / ob.h) * (ob.el1 - ob.el0); if (v && (w === null || k < w)) w = k; break; } }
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
  function rysujPas(g, znaki, kat) {
    obroc(kat);
    const szer = cv.width, wys = WYS_PASA; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.beginPath(); g.rect(0, 0, szer, wys); g.clip();
    g.fillStyle = `rgb(${niebo(gracz.x)[1].map((v) => v | 0)})`; g.fillRect(0, 0, szer, wys);
    if (pas) {
      const od = (norm(srodek - POLE / 2) + Math.PI) / (2 * Math.PI) * PAS_W, ile = POLE / (2 * Math.PI) * PAS_W, a = Math.min(ile, PAS_W - od); g.imageSmoothingEnabled = true;
      g.drawImage(pas.cv, od, 0, a, PAS_H, 0, 0, szer * a / ile, wys); if (a < ile) g.drawImage(pas.cv, 0, 0, ile - a, PAS_H, szer * a / ile - 0.5, 0, szer * (1 - a / ile) + 0.5, wys);
    }
    drzewa(g, szer, wys, (az) => naPasie(az, szer), szer / POLE, wys / (EL[1] - EL[0]), (k) => wys - (k - EL[0]) / (EL[1] - EL[0]) * wys, 9, pas);
    const gr = g.createLinearGradient(0, wys - 18, 0, wys); gr.addColorStop(0, 'rgba(8,10,13,0)'); gr.addColorStop(1, 'rgba(8,10,13,.85)'); g.fillStyle = gr; g.fillRect(0, wys - 18, szer, 18);
    g.font = '600 10px ui-monospace, Menlo, Consolas, monospace'; g.textAlign = 'center';
    for (const [k, n] of [[0, 'PÓŁNOC'], [45, 'PN-WSCH.'], [90, 'WSCHÓD'], [135, 'PD-WSCH.'], [180, 'POŁUDNIE'], [-135, 'PD-ZACH.'], [-90, 'ZACHÓD'], [-45, 'PN-ZACH.']]) { const x = naPasie(POLNOC + k * RAD, szer); if (x < 30 || x > szer - 30) continue; g.fillStyle = 'rgba(230,226,214,.75)'; g.fillText(n, x, wys - 5); }
    g.font = '600 12px ui-monospace, Menlo, Consolas, monospace';
    for (const z of znaki) {                               // za plecami: strzałka przy bliższym brzegu
      const az = Math.atan2(z.y - gracz.y, z.x - gracz.x), x = naPasie(az, szer), d = Math.hypot(z.x - gracz.x, z.y - gracz.y), t = `${z.n} ${d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km'}`;
      if (x >= 24 && x <= szer - 24) { znak(g, x, 34, z.kol, t); continue; }
      g.fillStyle = z.kol; g.textAlign = x < 24 ? 'left' : 'right'; obrys(g, x < 24 ? '◂ ' + t : t + ' ▸', x < 24 ? 8 : szer - 8, 46 + (z.i || 0) * 13);
    }
    g.restore();
  }

  // ---------- Lornetka: wycinek na cały ekran, od grubych kolumn do drobnych ----------
  const lor = { wl: false, az: 0, el: 0.01, razy: 8, ob: null, cel: [0, 0], stary: null };
  const poleLor = () => 64 * RAD / lor.razy;
  function lornetka(wl, az, razy) { lor.wl = wl; if (wl) { lor.az = az; lor.el = 0.012; lor.razy = razy; lor.ob = null; } }
  function lorKrok(x, y, dt, mx, my) {                     // mx, my: kursor −1…1; przy brzegu ekranu lornetka się obraca
    const s = (v) => (Math.abs(v) < 0.35 ? 0 : (v - Math.sign(v) * 0.35) / 0.65), kat = poleLor();
    lor.az = norm(lor.az + s(mx) * kat * 1.5 * dt); lor.el = Math.max(-0.12, Math.min(0.3, lor.el - s(my) * kat * 0.8 * dt));
    const w = Math.min(880, Math.round(cv.width / 2)), h = Math.round(w * cv.height / cv.width), b = lor.ob, pol = kat * h / w / 2;
    if (!b || Math.abs(norm(b.srodek - lor.az)) > kat * 0.004 || Math.abs(b.el - lor.el) > kat * 0.004 || b.w !== w || Math.hypot(b.x - x, b.y - y) > 1) {
      if (b && !b.pokazany && b.u < b.w / 16) { licz2(b); if (!b.pokazany) return; }
      const ob = nowy(w, h, x, y, lor.az - kat / 2, kat, lor.el - pol, lor.el + pol, 1.028); ob.srodek = lor.az; ob.el = lor.el; ob.kolejnosc = []; ob.grub = [];
      for (let k = 16; k >= 1; k >>= 1) for (let u = 0; u < w; u += k) if (k === 16 || u % (k * 2)) { ob.kolejnosc.push(u); ob.grub.push(k); }
      ob.stary = lor.ob?.pokazany ? lor.ob : lor.ob?.stary || null; if (ob.stary) ob.stary.stary = null; lor.ob = ob;
    }
    licz2(lor.ob);
  }
  function licz2(ob) {
    const t0 = performance.now();
    while (ob.u < ob.w && performance.now() - t0 < 11) {
      const u = ob.kolejnosc[ob.u], k = ob.grub[ob.u]; kolumna(ob, u);
      for (let q = u + 1; q < Math.min(ob.w, u + k); q++) for (let v = 0; v < ob.h; v++) { const i = (v * ob.w + u) * 4, j = (v * ob.w + q) * 4; ob.dane[j] = ob.dane[i]; ob.dane[j + 1] = ob.dane[i + 1]; ob.dane[j + 2] = ob.dane[i + 2]; ob.dane[j + 3] = 255; ob.dal[v * ob.w + q] = ob.dal[v * ob.w + u]; }
      ob.u++;
    }
    if (ob.u >= ob.w / 16) { ob.pokazany = true; ob.g.putImageData(ob.img, 0, 0); }
    ob.gotowy = ob.u >= ob.w;
  }
  // Punkt w środku lornetki: { d, x, y, h } albo null (niebo).
  function cel() {
    const b = lor.ob?.pokazany ? lor.ob : null; if (!b) return null; const u = b.w >> 1; let v = b.h >> 1, d = b.dal[v * b.w + u];
    if (!d) for (let q = v; q < Math.min(b.h, v + b.h * 0.06); q++) if (b.dal[q * b.w + u]) { d = b.dal[q * b.w + u]; break; }
    if (!d) return null; const a = b.srodek, x = b.x + Math.cos(a) * d, y = b.y + Math.sin(a) * d; return { d, x, y, h: Math.max(0, wysokosc(x, y, Math.max(1, d * 0.015))) };
  }
  function podpis(g, t, x, y) { g.font = '600 12px ui-monospace, Menlo, Consolas, monospace'; g.textAlign = 'center'; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillText(t, x + 1, y + 1); g.fillStyle = '#e6e2d6'; g.fillText(t, x, y); }
  // Elektrolornetka: szerokie okno z zaokrąglonymi rogami i wcięciami, z lewej zielona skala nachylenia, czerwone znaczniki, u dołu pasek azymutu.
  let maska = null;
  function okno(szer, wys) {
    const pul = (document.querySelector('#mLorn:not([hidden])') || document.getElementById('mPulpit'))?.getBoundingClientRect(), k = wys / innerHeight, dno = pul && pul.height ? Math.min(wys, pul.top * k) : wys, u = Math.max(0.55, Math.min(1.5, szer / 1500)), gora = 44 * u, dol = Math.max(gora + 160, dno - 54 * u);
    const h = Math.min(dol - gora, szer * 0.8 / (szer < wys ? 1.15 : 2.2)), w = Math.min(szer * 0.8, h * 2.9), cy = (gora + dol) / 2; return { u, w, h, cx: szer / 2, cy, x: szer / 2 - w / 2, y: cy - h / 2 };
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
    // Czerwone znaczniki: północ jeździ nad oknem, po bokach zapis własnym pismem, opis celu pod spodem
    g.shadowBlur = 7 * u; g.shadowColor = g.fillStyle = g.strokeStyle = CZERW; const zn = cx + Math.max(-1, Math.min(1, norm(POLNOC - lor.az) / (90 * RAD))) * w * 0.4; g.beginPath(); g.moveTo(zn - 7 * u, y - 24 * u); g.lineTo(zn - 7 * u, y - 7 * u); g.lineTo(zn + 9 * u, y - 7 * u); g.closePath(); g.fill();
    g.lineWidth = 1.8 * u; pismo(g, String(Math.floor(t / 700) % 900000 + 100000), x + w - 108 * u, y - 22 * u, 11 * u); pismo(g, String(Math.round(Math.abs(gracz.x)) % 90000 + 10000), x + w * 0.13, y + h + 12 * u, 11 * u); if (t % 1400 < 900) { g.beginPath(); g.arc(x + w * 0.065, y + h * 0.12, 5 * u, 0, 7); g.fill(); }
    g.shadowColor = g.fillStyle = ZIEL; g.font = cz(16); g.textAlign = 'right'; g.fillText(opis.replace(/\s{2,}/g, '  ·  ').replace(/[ ·]+$/, ''), x + w - h * 0.06, y + h + 18 * u); g.restore();
  }
  function rysujLornetke(g, punkty, opis) {                // punkty: [{ x, y, h, kol, r (m), n, przez: widać przez zasłony }]
    const szer = cv.width, wys = cv.height, b = lor.ob?.pokazany ? lor.ob : lor.ob?.stary, kat = poleLor(), R = promienPlanety();
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#05070a'; g.fillRect(0, 0, szer, wys);
    const naX = (az) => szer / 2 + norm(az - lor.az) / kat * szer, naY = (k) => wys / 2 - (k - lor.el) / kat * szer;
    const o = okno(szer, wys); g.save(); g.translate(0, o.cy - wys / 2); if (o.cy < wys / 2) { g.fillStyle = '#3a4426'; }
    if (b) g.drawImage(b.cv, (norm(b.srodek - lor.az)) / kat * szer, (lor.el - b.el) / kat * szer, szer, wys);
    for (const p of b ? punkty : []) {                       // bez policzonego terenu nie byłoby na czym ich postawić
      const dx = p.x - gracz.x, dy = p.y - gracz.y, d = Math.hypot(dx, dy), az = Math.atan2(dy, dx); if (d < 8 || Math.abs(norm(az - lor.az)) > kat * 0.55) continue;
      const u = b ? Math.floor((norm(az - b.srodek) / kat + 0.5) * b.w) : -1, elp = (Math.max(0, wysokosc(p.x, p.y)) + p.h - (Math.max(0, wysokosc(gracz.x, gracz.y)) + WZROK.OKO) - d * d / (2 * R)) / d, v = b ? Math.floor((0.5 - (elp - b.el) / (b.el1 - b.el0)) * b.h) : -1;
      const zasl = b && u >= 0 && u < b.w && v >= 0 && v < b.h && b.dal[v * b.w + u] && b.dal[v * b.w + u] < d * 0.9; if (zasl && !p.przez) continue;
      const x = naX(az), y = naY(elp), r = Math.max(2, Math.atan(p.r / d) / kat * szer), m1 = szer / kat / d;
      if (p.rys && m1 > 1) { const [y0, linia] = osadz(b, az, d, 0, naY(elp - p.h / d), naY); g.save(); if (linia !== null) { g.beginPath(); g.rect(0, -1e4, szer, 1e4 + linia + 1); g.clip(); } g.translate(x, y0); g.scale(m1, m1); p.rys(g); g.restore(); if (p.n) podpis(g, p.n, x, y0 - p.wys * m1 - 10); continue; }
      g.globalAlpha = zasl ? 0.5 : 1; if (p.swieci) { const gr = g.createRadialGradient(x, y, 0, x, y, r * 5); gr.addColorStop(0, p.kol); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha *= 0.6; g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 5, 0, 7); g.fill(); g.globalAlpha = zasl ? 0.5 : 1; }
      g.fillStyle = p.kol; g.beginPath(); g.ellipse(x, y, r * (p.szer || 1), r, 0, 0, 7); g.fill(); g.globalAlpha = 1;
      if (p.n) podpis(g, p.n, x, y - r * 2.2 - 6);
    }
    if (b) drzewa(g, szer, wys, naX, szer / kat, szer / kat, naY, 20, b); g.restore();      // bliższe drzewa odsuwa się głową
    if (!maska || maska.width !== szer || maska.height !== wys || maska.okno !== `${o.x | 0},${o.y | 0}`) {
      maska = document.createElement('canvas'); maska.width = szer; maska.height = wys; maska.okno = `${o.x | 0},${o.y | 0}`; const m = maska.getContext('2d'); m.fillStyle = '#02040a'; m.fillRect(0, 0, szer, wys); const s = m.createLinearGradient(0, o.y - 40 * o.u, 0, o.y + o.h + 40 * o.u); s.addColorStop(0, 'rgba(14,24,50,0)'); s.addColorStop(0.12, 'rgba(14,24,50,.75)'); s.addColorStop(0.88, 'rgba(14,24,50,.75)'); s.addColorStop(1, 'rgba(14,24,50,0)'); m.fillStyle = s; m.fillRect(0, o.y - 40 * o.u, szer, o.h + 80 * o.u);
      m.globalCompositeOperation = 'destination-out'; m.filter = 'blur(1.2px)'; obrysOkna(m, o); m.fill();
    }
    g.drawImage(maska, 0, 0); pulpitLornetki(g, o, opis);
    g.strokeStyle = 'rgba(214,234,255,.55)'; g.lineWidth = 1.2; g.beginPath(); for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(o.cx + a * 7, o.cy + c * 7); g.lineTo(o.cx + a * 20, o.cy + c * 20); } g.stroke();
    g.restore();
  }
  return { STATEK, POLNOC, WYS_PASA, lor, krok, rysujPas, lornetka, lorKrok, rysujLornetke, cel, norm, get pas() { return pas; }, zeruj() { pas = nast = null; } };
})();
