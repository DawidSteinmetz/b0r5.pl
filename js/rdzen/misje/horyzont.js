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
  function drzewa(g, szer, wys, naX, skX, skY, naY, od, ob) {
    const s = statekNaHoryzoncie(ob), sk = Math.sqrt(skX * skY), naPas = od === 9;      // sk: jedna skala rysunku, żeby wąski ekran go nie rozciągał
    const ziemia = naPas && ob ? ob.ziemia : Math.max(0, wysokosc(WZROK.stan.x, WZROK.stan.y));      // ta sama wysokość oczu co w narysowanym terenie
    const n = noc(WZROK.stan.x); g.save(); if (n > 0.05) g.filter = `brightness(${1 - 0.82 * n})`;
    for (const [d, az, rozm, t, o] of [...WZROK.stan.drzewa, ...(s ? [[s.d, s.az, 1, 'statek', null]] : [])].sort((a, b) => b[0] - a[0])) {
      if (t === 'statek') { let kw = s.w / d * sk, kh = s.h / d * sk, dol = naY(naPas && ob ? s.el + (Math.max(0, wysokosc(gracz.x, gracz.y)) - ziemia) / d : s.el); if (naPas) { const m = Math.min(1, wys * 0.8 / kh); kw *= m; kh *= m; dol = Math.min(dol, wys - 5); } if (kw > 2) { g.globalAlpha = 1; g.imageSmoothingQuality = 'high'; g.drawImage(s.im, naX(az) - kw * 0.5, dol - kh, kw, kh); } continue; }
      if (d < od) continue; const sp = roslina(o) || sprite(o.t, o.z % 6), hd = (t === 'swierk' ? 10 : t === 'palma' ? 7 : 8) * rozm, kh = hd / d * sk, kw = hd * sp.cv.width / sp.cv.height / d * sk, x = naX(az); if (x + kw < 0 || x - kw > szer) continue;
      const dol = naY((Math.max(0, o.h) - ziemia - 1.7) / d); g.globalAlpha = Math.min(1, 0.55 + d / 60); g.drawImage(sp.cv, x - kw * sp.ax / sp.cv.width, dol - kh, kw, kh);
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
  let maska = null;
  function rysujLornetke(g, punkty, opis) {                // punkty: [{ x, y, h, kol, r (m), n, przez: widać przez zasłony }]
    const szer = cv.width, wys = cv.height, b = lor.ob?.pokazany ? lor.ob : lor.ob?.stary, kat = poleLor(), R = promienPlanety();
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#05070a'; g.fillRect(0, 0, szer, wys);
    const naX = (az) => szer / 2 + norm(az - lor.az) / kat * szer, naY = (k) => wys / 2 - (k - lor.el) / kat * szer;
    if (b) g.drawImage(b.cv, (norm(b.srodek - lor.az)) / kat * szer, (lor.el - b.el) / kat * szer, szer, wys);
    for (const p of punkty) {
      const dx = p.x - gracz.x, dy = p.y - gracz.y, d = Math.hypot(dx, dy), az = Math.atan2(dy, dx); if (d < 8 || Math.abs(norm(az - lor.az)) > kat * 0.55) continue;
      const u = b ? Math.floor((norm(az - b.srodek) / kat + 0.5) * b.w) : -1, elp = (Math.max(0, wysokosc(p.x, p.y)) + p.h - (Math.max(0, wysokosc(gracz.x, gracz.y)) + WZROK.OKO) - d * d / (2 * R)) / d, v = b ? Math.floor((0.5 - (elp - b.el) / (b.el1 - b.el0)) * b.h) : -1;
      const zasl = b && u >= 0 && u < b.w && v >= 0 && v < b.h && b.dal[v * b.w + u] && b.dal[v * b.w + u] < d * 0.9; if (zasl && !p.przez) continue;
      const x = naX(az), y = naY(elp), r = Math.max(2, Math.atan(p.r / d) / kat * szer), m1 = szer / kat / d;
      if (p.rys && m1 > 1) { const y0 = naY(elp - p.h / d); g.save(); g.translate(x, y0); g.scale(m1, m1); p.rys(g); g.restore(); if (p.n) podpis(g, p.n, x, y0 - p.wys * m1 - 10); continue; }
      g.globalAlpha = zasl ? 0.5 : 1; if (p.swieci) { const gr = g.createRadialGradient(x, y, 0, x, y, r * 5); gr.addColorStop(0, p.kol); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha *= 0.6; g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 5, 0, 7); g.fill(); g.globalAlpha = zasl ? 0.5 : 1; }
      g.fillStyle = p.kol; g.beginPath(); g.ellipse(x, y, r * (p.szer || 1), r, 0, 0, 7); g.fill(); g.globalAlpha = 1;
      if (p.n) podpis(g, p.n, x, y - r * 2.2 - 6);
    }
    drzewa(g, szer, wys, naX, szer / kat, szer / kat, naY, 20, b); const r = Math.min(szer * 0.36, wys * 0.56);      // bliższe drzewa odsuwa się głową
    if (!maska || maska.width !== szer || maska.height !== wys) {      // dwa okulary o miękkim brzegu
      maska = document.createElement('canvas'); maska.width = szer; maska.height = wys; const m = maska.getContext('2d'); m.fillStyle = '#020304'; m.fillRect(0, 0, szer, wys); m.globalCompositeOperation = 'destination-out'; m.filter = 'blur(7px)'; for (const s of [-0.52, 0.52]) { m.beginPath(); m.arc(szer / 2 + s * r, wys / 2, r, 0, 7); m.fill(); }
    }
    g.drawImage(maska, 0, 0);
    g.strokeStyle = 'rgba(224,160,64,.8)'; g.lineWidth = 1; g.beginPath(); g.moveTo(szer / 2 - 26, wys / 2); g.lineTo(szer / 2 - 7, wys / 2); g.moveTo(szer / 2 + 7, wys / 2); g.lineTo(szer / 2 + 26, wys / 2); g.moveTo(szer / 2, wys / 2 - 18); g.lineTo(szer / 2, wys / 2 - 6); g.moveTo(szer / 2, wys / 2 + 6); g.lineTo(szer / 2, wys / 2 + 18); g.stroke();
    g.font = '600 13px ui-monospace, Menlo, Consolas, monospace'; g.textAlign = 'center'; g.fillStyle = '#e0a040'; g.fillText(opis, szer / 2, wys / 2 + r * 0.82);
    g.restore();
  }
  return { STATEK, POLNOC, WYS_PASA, lor, krok, rysujPas, lornetka, lorKrok, rysujLornetke, cel, norm, get pas() { return pas; }, zeruj() { pas = nast = null; } };
})();
