'use strict';
// Grafika od generatora albo grafika → plansza w układzie gry. Bez serwera i bez modułów: działa też z dysku (file://).
// Kolejność: skala do 1536×1024 → wycięcie tła → postacie do pól → wspólna skala → wyrównanie do wzorca (MIARY) → zielone kule
// głów. Ręcznie nie trzeba poprawiać ani siatki, ani tła, ani wysokości. Wynik: canvas, miejsca głów i lista uwag.
globalThis.IMPORT = (() => {
  const SZER = 1536, WYS = 1024;
  const plotno = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const mediana = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };

  // Tło: przezroczystość pliku albo jednolity kolor z brzegu. Kolor nasycony (magenta) znika wszędzie, biały i szary tylko
  // od brzegu obrazu, bo inaczej zniknęłaby też biała zbroja.
  function wytnijTlo(d, w, h, uwagi) {
    const p = d.data, N = w * h; let puste = 0;
    for (let i = 3; i < p.length; i += 4) if (p[i] < 16) puste++;
    if (puste > N * 0.15) return 'przezroczyste';
    const br = [[], [], []], wez = (x, y) => { const i = (y * w + x) * 4; for (let c = 0; c < 3; c++) br[c].push(p[i + c]); };
    for (let x = 0; x < w; x += 4) { wez(x, 0); wez(x, 1); wez(x, h - 1); } for (let y = 0; y < h; y += 4) { wez(0, y); wez(w - 1, y); }
    const t = br.map(mediana), nas = Math.max(...t) - Math.min(...t) > 90, magenta = nas && t[0] > 140 && t[2] > 140 && t[1] < 110;
    const roz = (i) => Math.hypot(p[i] - t[0], p[i + 1] - t[1], p[i + 2] - t[2]);
    const odstaje = br[0].filter((_, i) => Math.hypot(br[0][i] - t[0], br[1][i] - t[1], br[2][i] - t[2]) > 60).length / br[0].length;
    if (odstaje > 0.12) uwagi.push(['tło', 'Tło nie jest jednolite. Wygeneruj planszę na gładkiej magencie (#FF00FF) albo z przezroczystym tłem.']);
    const A = nas ? 70 : 22, B = nas ? 170 : 60;
    if (nas) {
      for (let i = 0; i < p.length; i += 4) {
        let a = Math.max(0, Math.min(1, (roz(i) - A) / (B - A)));
        if (magenta) {                                    // brzeg zabarwiony tłem: odjęcie różowej domieszki
          const dom = Math.min(p[i], p[i + 2]) - p[i + 1];
          if (dom > 24 && a < 1) { a = Math.min(a, 1 - Math.max(0, dom - 24) / 231); p[i] = Math.min(p[i], p[i + 1] + 24); p[i + 2] = Math.min(p[i + 2], p[i + 1] + 24); }
        }
        p[i + 3] = Math.round(255 * a);
      }
      // JPEG i skalowanie rozlewają kolor tła do środka sylwetki: im bliżej tła, tym mocniej odjęta różowa domieszka.
      if (magenta) {
        let brzeg = []; const od = new Uint8Array(N); for (let i = 0; i < N; i++) if (p[i * 4 + 3] < 30) { od[i] = 1; brzeg.push(i); }
        for (const sila of [1, 1, 0.85, 0.6, 0.35]) {
          const dalej = [];
          for (const i of brzeg) for (const j of [i % w ? i - 1 : -1, (i + 1) % w ? i + 1 : -1, i - w, i + w]) {
            if (j < 0 || j >= N || od[j]) continue; od[j] = 1; dalej.push(j);
            const q = j * 4, dom = Math.min(p[q], p[q + 2]) - p[q + 1] - 4; if (dom > 0) { p[q] -= dom * sila; p[q + 2] -= dom * sila; }
          }
          brzeg = dalej;
        }
      }
    } else {
      const stos = [], byl = new Uint8Array(N), dod = (x, y) => { const i = y * w + x; if (x >= 0 && y >= 0 && x < w && y < h && !byl[i] && roz(i * 4) < B) { byl[i] = 1; stos.push(i); } };
      for (let x = 0; x < w; x++) { dod(x, 0); dod(x, h - 1); } for (let y = 0; y < h; y++) { dod(0, y); dod(w - 1, y); }
      while (stos.length) { const i = stos.pop(), x = i % w, y = (i / w) | 0; p[i * 4 + 3] = Math.round(255 * Math.max(0, Math.min(1, (roz(i * 4) - A) / (B - A)))); dod(x + 1, y); dod(x - 1, y); dod(x, y + 1); dod(x, y - 1); }
    }
    return nas ? 'kolor' : 'jasne';
  }

  // Spójne plamy (sąsiedztwo 8) z kryciem powyżej 60. Zwraca [etykiety, plamy].
  function plamy(p, w, h) {
    const et = new Int32Array(w * h), l = [null], stos = [];
    for (let s = 0; s < w * h; s++) {
      if (et[s] || p[s * 4 + 3] < 60) continue;
      const n = l.length, q = { n, ile: 0, x0: w, y0: h, x1: 0, y1: 0, sx: 0, sy: 0 }; l.push(q); et[s] = n; stos.push(s);
      while (stos.length) {
        const i = stos.pop(), x = i % w, y = (i / w) | 0;
        q.ile++; q.sx += x; q.sy += y; if (x < q.x0) q.x0 = x; if (x > q.x1) q.x1 = x; if (y < q.y0) q.y0 = y; if (y > q.y1) q.y1 = y;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X = x + a, Y = y + b, j = Y * w + X; if (X >= 0 && Y >= 0 && X < w && Y < h && !et[j] && p[j * 4 + 3] >= 60) { et[j] = n; stos.push(j); } }
      }
    }
    return [et, l];
  }

  // obraz: Image albo canvas. rodzaj: plansza z POSTACIE.PLANSZE. pelna: postać ma własną głowę.
  function plansza(obraz, rodzaj, pelna = true) {
    const PO = globalThis.POSTACIE, pl = PO.PLANSZE[rodzaj], R = pl.pole, wz = globalThis.MIARY[rodzaj], uwagi = [], w0 = obraz.naturalWidth || obraz.width, h0 = obraz.naturalHeight || obraz.height;
    if (Math.abs(w0 / h0 - 1.5) > 0.06) uwagi.push(['format', `Obraz ma ${w0} × ${h0} px, a plansza ma proporcje 3 : 2. Rozciągam, ale lepiej wygenerować ją ponownie.`]);
    const c = plotno(SZER, WYS), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(obraz, 0, 0, SZER, WYS);
    const d = g.getImageData(0, 0, SZER, WYS), p = d.data; wytnijTlo(d, SZER, WYS, uwagi);

    // Plama należy do pola, w którym leży jej środek. Plama na kilka pól to zetknięte postacie: dzielimy ją na granicach pól.
    const [et, lista] = plamy(p, SZER, WYS), nrPola = (x, y) => Math.min(pl.rz - 1, Math.max(0, Math.floor(y / R))) * pl.kol + Math.min(pl.kol - 1, Math.max(0, Math.floor(x / R)));
    const pole = new Int32Array(lista.length).fill(-1), zlane = new Set();
    for (const q of lista) {
      if (!q || q.ile < 14) continue;
      if (q.x1 - q.x0 > R * 1.45 || q.y1 - q.y0 > R * 1.45) { pole[q.n] = -2; for (let x = q.x0; x <= q.x1; x += R / 2) zlane.add(nrPola(x, q.sy / q.ile)); } else pole[q.n] = nrPola(q.sx / q.ile, q.sy / q.ile);
    }
    const pola = Array.from({ length: pl.kol * pl.rz }, () => ({ x0: 1e9, y0: 1e9, x1: -1, y1: -1, ile: 0, sx: 0, gx: 0, gy: 0, gn: 0, gx0: 1e9, gx1: -1, gy0: 1e9, gy1: -1 }));
    const czyje = new Int16Array(SZER * WYS).fill(-1);
    for (let i = 0; i < SZER * WYS; i++) {
      if (p[i * 4 + 3] < 8) continue;
      const x = i % SZER, y = (i / SZER) | 0, f = et[i] ? pole[et[i]] : -3, n = f >= 0 ? f : f === -1 ? -1 : nrPola(x, y); if (n < 0) continue;   // drobiny wypadają
      czyje[i] = n; if (p[i * 4 + 3] < 60) continue;
      const q = pola[n]; q.ile++; q.sx += x; if (x < q.x0) q.x0 = x; if (x > q.x1) q.x1 = x; if (y < q.y0) q.y0 = y; if (y > q.y1) q.y1 = y;
      const G = p[i * 4 + 1], RB = Math.max(p[i * 4], p[i * 4 + 2]);
      if (!pelna && G > 130 && G - RB > 70) { q.gx += x; q.gy += y; q.gn++; q.gx0 = Math.min(q.gx0, x); q.gx1 = Math.max(q.gx1, x); q.gy0 = Math.min(q.gy0, y); q.gy1 = Math.max(q.gy1, y); }
    }

    // Skala: mediana stosunku wysokości do wzorca. Jedna dla planszy, więc postać nie rośnie i nie maleje między pozami.
    const opis = (n) => opisPola(rodzaj, n), ma = (q) => q.ile > 60, kand = [];
    for (const [n, q] of pola.entries()) if (ma(q) && wz[n] && !zlane.has(n)) kand.push((wz[n][3] - wz[n][1]) / Math.max(1, q.y1 - q.y0));
    const skala = kand.length ? mediana(kand) : 1; if (skala < 0.6 || skala > 1.7) uwagi.push(['skala', `Postacie mają wysokość ${Math.round(100 / skala)}% wzorca. Przeskalowane, ale mogą być nieostre albo przycięte.`]);

    const wynik = plotno(SZER, WYS), o = wynik.getContext('2d'), glowy = new Array(pola.length * 3).fill(0), gotowe = new Set(); o.imageSmoothingQuality = 'high';
    for (const [n, q] of pola.entries()) {
      const m = wz[n], kx = (n % pl.kol) * R, ky = Math.floor(n / pl.kol) * R;
      if (!ma(q)) { if (m) uwagi.push(['brak', `${opis(n)}: brak postaci.`, n]); continue; }
      if (!m) { uwagi.push(['nadmiar', `${opis(n)}: to pole powinno być puste, pomijam.`, n]); continue; }
      if (zlane.has(n)) uwagi.push(['zlane', `${opis(n)}: postać styka się z sąsiednią, rozcięta na granicy pola.`, n]);
      const w = q.x1 - q.x0 + 3, h = q.y1 - q.y0 + 3, t = plotno(w, h), tg = t.getContext('2d'), td = tg.createImageData(w, h);
      let zr = 0, gx = 0, gy = 0;
      if (q.gn > 12) { gx = q.gx / q.gn; gy = q.gy / q.gn; zr = Math.max(Math.sqrt(q.gn / Math.PI), (q.gx1 - q.gx0 + 1) / 2, (q.gy1 - q.gy0 + 1) / 2); gx = (gx + (q.gx0 + q.gx1) / 2) / 2; gy = (gy + (q.gy0 + q.gy1) / 2) / 2; }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const X = q.x0 - 1 + x, Y = q.y0 - 1 + y, i = Y * SZER + X; if (X < 0 || Y < 0 || X >= SZER || Y >= WYS || czyje[i] !== n) continue;
        const j = (y * w + x) * 4; let a = p[i * 4 + 3], gr = p[i * 4 + 1]; const rb = Math.max(p[i * 4], p[i * 4 + 2]);
        if (zr && Math.hypot(X - gx, Y - gy) < zr + 3 && gr - rb > 14) { a = Math.round(a * Math.max(0, 1 - (gr - rb - 14) / 50)); gr = rb; }   // kula głowy i jej zielony brzeg
        td.data[j] = p[i * 4]; td.data[j + 1] = gr; td.data[j + 2] = p[i * 4 + 2]; td.data[j + 3] = a;
      }
      tg.putImageData(td, 0, 0);
      // Stopy na linii wzorca; w poziomie środek ciężkości na środek ciężkości wzorca.
      const dx = kx + m[4] - (q.sx / q.ile - q.x0 + 1.5) * skala, dy = ky + m[3] + 1 - (h - 1) * skala;
      o.save(); o.beginPath(); o.rect(kx, ky, R, R); o.clip(); o.drawImage(t, dx, dy, w * skala, h * skala); o.restore(); gotowe.add(n);
      if (dx + 3 < kx || dy + 3 < ky || dx + w * skala > kx + R + 3) uwagi.push(['przycięte', `${opis(n)}: wystaje poza pole, brzeg przycięty.`, n]);
      const wys = (q.y1 - q.y0) * skala / Math.max(1, m[3] - m[1]); if (!zlane.has(n) && (wys < 0.72 || wys > 1.35)) uwagi.push(['poza', `${opis(n)}: wysokość ${Math.round(wys * 100)}% wzorca, sprawdź pozę.`, n]);
      if (!pelna) {
        if (zr) { glowy[n * 3] = dx - kx + (gx - q.x0 + 1.5) * skala; glowy[n * 3 + 1] = dy - ky + (gy - q.y0 + 1.5) * skala; glowy[n * 3 + 2] = zr * skala; }
        else if (opisPozy(rodzaj, n)) uwagi.push(['głowa', `${opis(n)}: nie widać zielonej kuli, postać będzie tu bez głowy.`, n]);
      }
    }
    // Brak klatki: najbliższa klatka tej samej pozy i kierunku, żeby animacja nie migała.
    for (const [n, m] of wz.entries()) {
      if (!m || gotowe.has(n)) continue; const z = sasiedzi(rodzaj, n).find((s) => gotowe.has(s)); if (z === undefined) continue;
      o.drawImage(wynik, (z % pl.kol) * R, Math.floor(z / pl.kol) * R, R, R, (n % pl.kol) * R, Math.floor(n / pl.kol) * R, R, R);
      for (let i = 0; i < 3; i++) glowy[n * 3 + i] = glowy[z * 3 + i];
    }
    const pozy = new Map(); for (const [n, m] of wz.entries()) if (m) { const z = opisPozy(rodzaj, n); if (z) { const s = pozy.get(z) || [0, 0]; s[1]++; if (gotowe.has(n)) s[0]++; pozy.set(z, s); } }
    return { plansza: wynik, g: !pelna && rodzaj !== 'glowy' && rodzaj !== 'pojazd' ? glowy.map((v) => Math.round(v * 10) / 10) : null, uwagi, pozy, skala, pola: gotowe.size, razem: wz.filter(Boolean).length };
  }

  // Która poza, kierunek i klatka leży w polu n.
  function gdzie(rodzaj, n) {
    const PO = globalThis.POSTACIE, pl = PO.PLANSZE[rodzaj], x = n % pl.kol, y = Math.floor(n / pl.kol);
    for (const [nazwa, z] of Object.entries(PO.POZY)) {
      if (z.p !== rodzaj) continue;
      for (let q = 0; q < z.kier; q++) { const x0 = z.rzedami ? 0 : (z.kol || 0) + q * (z.krok || z.n), y0 = z.rz + (z.rzedami ? q : 0); if (y === y0 && x >= x0 && x < x0 + z.n) return { nazwa, z, q, i: x - x0, x0 }; }
    }
    return null;
  }
  const opisPozy = (rodzaj, n) => gdzie(rodzaj, n)?.nazwa || null;
  function opisPola(rodzaj, n) {
    const pl = globalThis.POSTACIE.PLANSZE[rodzaj], x = n % pl.kol, y = Math.floor(n / pl.kol), m = gdzie(rodzaj, n), gd = `rząd ${y + 1}, pole ${x + 1}`;
    if (!m) return gd;
    const k = m.z.kier === 5 ? ['przodem', 'skos przodem', 'profil', 'skos tyłem', 'tyłem'][m.q] : m.z.kier === 3 ? ['przodem', 'profil', 'tyłem'][m.q] : '';
    return `${gd} (${m.z.opis.split(',')[0]}${k ? ', ' + k : ''}, klatka ${m.i + 1})`;
  }
  function sasiedzi(rodzaj, n) {
    const m = gdzie(rodzaj, n), pl = globalThis.POSTACIE.PLANSZE[rodzaj]; if (!m) return [];
    const b = n - m.i; return Array.from({ length: m.z.n }, (_, i) => i).sort((a, c) => Math.abs(a - m.i) - Math.abs(c - m.i)).map((i) => b + i).filter((s) => s !== n && Math.floor(s / pl.kol) === Math.floor(n / pl.kol));
  }
  // Wpis do assets/postacie/spis.js: cały plik od nowa, w stałej kolejności.
  function spisJs(spis) {
    const w = (o) => JSON.stringify(o), l = Object.keys(spis).sort().map((n) => {
      const s = spis[n], p = Object.keys(globalThis.POSTACIE.PLANSZE).filter((k) => s.plansze[k]).map((k) => { const { plik, v, g } = s.plansze[k]; return `      ${k}: ${w({ plik, v, ...(g ? { g } : {}) })},`; });
      return `  ${w(n)}: {\n    wys: ${s.wys ?? 1}, glowa: ${s.glowa !== false},\n    plansze: {\n${p.join('\n')}\n    },\n  },`;
    });
    return `// Spis postaci z plansz. Zapisuje go narzędzie narzedzia/postacie/index.html, nie trzeba go zmieniać ręcznie.\n// wys: wzrost względem człowieka, glowa: false = głowa z osobnej planszy, g: miejsca głów (x, y, promień na pole).\nPOSTACIE.dodaj({\n${l.join('\n')}\n});\n`;
  }
  return { plansza, gdzie, opisPola, spisJs, plamy };
})();
