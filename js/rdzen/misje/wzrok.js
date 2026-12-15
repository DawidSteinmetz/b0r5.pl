'use strict';
// Wzrok wypraw (narzedzia/misje/PROJEKT.md 4): co postać naprawdę widzi. Promienie wokół oczu zatrzymuje teren, a osłabiają
// drzewa i krzewy, więc na łące widać po krawędź ekranu, a w gęstym lesie kilkanaście do trzydziestu metrów.
globalThis.WZROK = (() => {
  const N = 240, MAKS = 95, OKO = 1.7, PROG = 0.22;       // promieni, zasięg izometrii (m), wysokość oczu, ile światła musi przejść
  // Promień zasłony (m) i ile światła zatrzymuje jeden obiekt.
  const ZASLONA = { drzewo: [0.95, 0.5], swierk: [0.85, 0.55], palma: [0.55, 0.35], krzak: [0.8, 0.2], paproc: [0.5, 0.05], trzcina: [0.4, 0.16], kamien: [0.8, 0.5] };
  const W2 = { x: NaN, y: NaN, d: new Float32Array(N).fill(MAKS), h: new Float32Array(N), moc: new Float32Array(N).fill(1), drzewa: [], zasieg: MAKS, kawalki: -1, t: 0 };
  const promien = (dx, dy) => ((Math.round(Math.atan2(dy, dx) / (2 * Math.PI) * N) % N) + N) % N;

  function licz(x, y, zasieg) {
    const h0 = Math.max(0, wysokosc(x, y)), oko = h0 + OKO; Object.assign(W2, { x, y, zasieg, t: performance.now() });
    const ter = new Float32Array(N), hk = W2.h;
    for (let i = 0; i < N; i += 2) {                       // teren: co drugi promień, krok rośnie z odległością
      const a = i / N * 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a); let kat = -9, d = 2, h = h0, kon = zasieg;
      while (d < zasieg) { h = Math.max(0, wysokosc(x + ca * d, y + sa * d)); if ((h + 0.9 - oko) / d < kat) { kon = d; break; } kat = Math.max(kat, (h - oko) / d); d += 2 + d * 0.035; }
      ter[i] = kon; hk[i] = h;
    }
    for (let i = 1; i < N; i += 2) { ter[i] = (ter[i - 1] + ter[(i + 1) % N]) / 2; hk[i] = (hk[i - 1] + hk[(i + 1) % N]) / 2; }
    const R = Math.ceil(zasieg / KAW), ci = Math.floor(x / KAW), cj = Math.floor(y / KAW), zd = []; W2.drzewa = [];
    for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) for (const o of kawalki.get((ci + a) + ',' + (cj + b))?.obiekty || []) {
      const z = ZASLONA[o.t]; if (!z) continue; const dx = o.x - x, dy = o.y - y, d = Math.hypot(dx, dy); if (d > zasieg || d < 0.8) continue;
      if (o.t === 'kamien' && o.rozm < 1) continue;
      zd.push([d, dx, dy, z[0] * o.rozm, z[1]]); if (o.t === 'drzewo' || o.t === 'swierk' || o.t === 'palma') W2.drzewa.push([d, Math.atan2(dy, dx), o.rozm, o.t, o]);
    }
    zd.sort((p, q) => p[0] - q[0]); const moc = W2.moc.fill(1), kon = W2.d; for (let i = 0; i < N; i++) kon[i] = ter[i];
    for (const [d, dx, dy, r, g] of zd) {
      const pol = Math.atan(r / d) / (2 * Math.PI) * N, sr = Math.atan2(dy, dx) / (2 * Math.PI) * N;
      for (let k = Math.ceil(sr - pol); k <= sr + pol; k++) { const i = ((k % N) + N) % N; if (moc[i] < PROG) continue; moc[i] *= 1 - g; if (moc[i] < PROG) kon[i] = Math.min(kon[i], d + 1.2); }
      if (pol < 0.5 && Math.abs(sr - Math.round(sr)) > pol) { const i = ((Math.round(sr) % N) + N) % N; if (moc[i] >= PROG) { moc[i] *= 1 - g * pol * 2; if (moc[i] < PROG) kon[i] = Math.min(kon[i], d + 1.2); } }
    }
  }
  // Liczy od nowa po ruchu o metr, po doliczeniu nowych kawałków terenu i co sekundę.
  function krok(x, y, ciemno, noktowizja) {
    const z = MAKS * (1 - (noktowizja ? 0.25 : 0.72) * ciemno);
    if (Math.hypot(x - W2.x, y - W2.y) > 1 || !(Math.abs(z - W2.zasieg) < 2) || (kawalki.size !== W2.kawalki && performance.now() - W2.t > 250) || performance.now() - W2.t > 1500) { W2.kawalki = kawalki.size; licz(x, y, z); return true; }
    return false;
  }
  function widac(x, y, zapas = 1) { const dx = x - W2.x, dy = y - W2.y, d = Math.hypot(dx, dy); return d < 3 || d <= W2.d[promien(dx, dy)] + zapas; }
  const przeslona = (x, y) => W2.moc[promien(x - W2.x, y - W2.y)];      // ile światła przechodzi w tę stronę (0–1)

  // Poza wzrokiem obraz jest przygaszony: to pamięć terenu, bez stworzeń. Maska na małym płótnie, więc brzeg sam się rozmywa.
  let cv2 = null;
  function mgla(g, kx, ky) {
    const K = 8, w = Math.ceil(W / K), h = Math.ceil(H / K); if (!w || !h) return; cv2 ||= document.createElement('canvas'); if (cv2.width !== w || cv2.height !== h) { cv2.width = w; cv2.height = h; }
    const m = cv2.getContext('2d'); m.setTransform(1, 0, 0, 1, 0, 0); m.globalCompositeOperation = 'source-over'; m.filter = 'none'; m.clearRect(0, 0, w, h); m.fillStyle = 'rgba(6,8,12,.7)'; m.fillRect(0, 0, w, h);
    m.globalCompositeOperation = 'destination-out'; m.filter = 'blur(1.6px)'; m.setTransform(1 / K, 0, 0, 1 / K, 0, 0); m.fillStyle = '#000'; m.beginPath();
    for (let i = 0; i < N; i++) { const a = i / N * 2 * Math.PI, d = W2.d[i] + 1.5, [sx, sy] = iso(W2.x + Math.cos(a) * d, W2.y + Math.sin(a) * d, W2.h[i]); m.lineTo(sx - kx + W / 2, sy - ky + H / 2); }
    m.closePath(); m.fill(); const [gx, gy] = iso(W2.x, W2.y, Math.max(0, wysokosc(W2.x, W2.y))); m.beginPath(); m.ellipse(gx - kx + W / 2, gy - ky + H / 2 - 10, 62, 46, 0, 0, 7); m.fill(); m.filter = 'none';
    g.imageSmoothingEnabled = true; g.drawImage(cv2, 0, 0, w, h, 0, 0, w * K, h * K);
  }
  return { N, MAKS, OKO, stan: W2, krok, licz, widac, przeslona, mgla };
})();
