'use strict';
// Grafika od generatora albo grafika → plansza w układzie gry. Bez serwera i bez modułów: działa też z dysku (file://).
// Kolejność: skala do 1536×1024 („Podstawowa” 1536×1152) → wycięcie tła → postacie do pól → wspólna skala → wyrównanie do wzorca (MIARY) → zielone kule
// głów. Ręcznie nie trzeba poprawiać ani siatki, ani tła, ani wysokości. Wynik: canvas, miejsca głów i lista uwag.
globalThis.IMPORT = (() => {
  const SZER = 1536, wysPl = (pl) => pl.rz * pl.pole;
  const plotno = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const mediana = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };

  // Tło: przezroczystość pliku albo jednolity kolor z brzegu. Kolor nasycony (magenta) znika wszędzie, biały i szary tylko
  // od brzegu obrazu, bo inaczej zniknęłaby też biała zbroja.
  function wytnijTlo(d, w, h, uwagi) {
    const p = d.data, N = w * h; let puste = 0;
    for (let i = 3; i < p.length; i += 4) if (p[i] < 16) puste++;
    if (puste > N * 0.15) return 'przezroczyste';
    // Wąska ramka na brzegu obrazu (do 8 px, inny kolor niż tło 12 px dalej): zamalowana tłem, żeby nie skleiła postaci.
    { const s = [[], [], []], daj = (x, y) => { const i = (y * w + x) * 4; for (let c = 0; c < 3; c++) s[c].push(p[i + c]); }; for (let x = 12; x < w - 12; x += 3) { daj(x, 12); daj(x, h - 13); } for (let y = 12; y < h - 12; y += 3) { daj(12, y); daj(w - 13, y); }
      const t = s.map(mediana), inny = (i) => Math.hypot(p[i] - t[0], p[i + 1] - t[1], p[i + 2] - t[2]) > 60;
      if (Math.max(...t) - Math.min(...t) > 90) for (const [ile, dl, gdzie] of [[w, h, (k, q) => q * w + k], [w, h, (k, q) => q * w + w - 1 - k], [h, w, (k, q) => k * w + q], [h, w, (k, q) => (h - 1 - k) * w + q]]) for (let k = 0; k < Math.min(8, ile); k++) {
        let n = 0; for (let q = 0; q < dl; q++) if (inny(gdzie(k, q) * 4)) n++; if (n < dl * 0.7) break;
        for (let m = k; m <= k + 10; m++) for (let q = 0; q < dl; q++) { const i = gdzie(m, q) * 4; for (let c = 0; c < 3; c++) p[i + c] = t[c]; }
      } }
    const br = [[], [], []], wez = (x, y) => { const i = (y * w + x) * 4; for (let c = 0; c < 3; c++) br[c].push(p[i + c]); };
    for (let x = 0; x < w; x += 4) { wez(x, 0); wez(x, 1); wez(x, h - 1); } for (let y = 0; y < h; y += 4) { wez(0, y); wez(w - 1, y); }
    const t = br.map(mediana), nas = Math.max(...t) - Math.min(...t) > 90, magenta = nas && t[0] > 140 && t[2] > 140 && t[1] < 110;
    const roz = (i) => Math.hypot(p[i] - t[0], p[i + 1] - t[1], p[i + 2] - t[2]);
    const odstaje = br[0].filter((_, i) => Math.hypot(br[0][i] - t[0], br[1][i] - t[1], br[2][i] - t[2]) > 60).length / br[0].length;
    if (odstaje > 0.12) uwagi.push(['tło', 'Tło nie jest jednolite. Wygeneruj planszę na gładkiej magencie (#FF00FF) albo z przezroczystym tłem.']);
    const A = nas ? 70 : 22, B = nas ? 170 : 60;
    if (magenta) {
      // Piksel brzegu to mieszanka postaci i tła. Udział tła widać po różowej domieszce (tyle, o ile czerwień i błękit górują nad
      // zielenią), więc odejmujemy dokładnie tyle koloru tła: skóra przy brzegu zostaje skórą, a ciemny but nie dostaje obwódki.
      const pelnia = Math.min(t[0], t[2]) - t[1], udzial = new Float32Array(N), od = new Uint8Array(N).fill(9); let brzeg = [];
      for (let i = 0; i < N; i++) { const q = i * 4; udzial[i] = Math.max(0, Math.min(1, (Math.min(p[q], p[q + 2]) - p[q + 1]) / pelnia)); if (udzial[i] > 0.5) { od[i] = 0; brzeg.push(i); } }
      for (let k = 1; k <= 4; k++) { const dalej = []; for (const i of brzeg) for (const j of [i % w ? i - 1 : -1, (i + 1) % w ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < N && od[j] === 9) { od[j] = k; dalej.push(j); } brzeg = dalej; }
      for (let i = 0; i < N; i++) {
        const q = i * 4, u = udzial[i]; if (u > 0.85) { p[q + 3] = 0; continue; }
        if (u > 0.02) for (let c = 0; c < 3; c++) p[q + c] = Math.max(0, Math.min(255, (p[q + c] - u * t[c]) / (1 - u)));
        // W głębi sylwetki domieszka to tylko kolor rozlany przez kompresję (albo fioletowawy materiał), nie prześwit.
        p[q + 3] = od[i] > 3 ? 255 : Math.round(255 * Math.max(0, Math.min(1, (1 - u - 0.2) / 0.65)));
      }
      // Odcień brzegu (3 px) i miejsc z różową domieszką z czystych pikseli obok, jasność własna: kompresja rozlewa róż na jasne ubranie
      // i samo odjęcie tła go nie zdejmuje.
      const zielen = (q) => p[q + 1] > 130 && p[q + 1] - Math.max(p[q], p[q + 2]) > 70, jas = (r, gr, b) => 0.3 * r + 0.59 * gr + 0.11 * b;
      const brudny = new Uint8Array(N); for (let i = 0; i < N; i++) brudny[i] = od[i] <= 3 || udzial[i] > 0.1 ? 1 : 0;
      for (let k = 0; k < 4; k++) {
        const czyste = []; for (let i = 0; i < N; i++) {
          const q = i * 4; if (!brudny[i] || !p[q + 3] || zielen(q)) continue;
          let r = 0, gr = 0, b = 0, ile = 0; for (const s of [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1]) { const j = i + s, e = j * 4; if (j < 0 || j >= N || brudny[j] || p[e + 3] < 120 || zielen(e)) continue; r += p[e]; gr += p[e + 1]; b += p[e + 2]; ile++; }
          if (!ile) continue; const m = jas(p[q], p[q + 1], p[q + 2]) - jas(r / ile, gr / ile, b / ile); czyste.push(i, r / ile + m, gr / ile + m, b / ile + m);
        }
        for (let a = 0; a < czyste.length; a += 4) { const i = czyste[a]; brudny[i] = 0; for (let c = 0; c < 3; c++) p[i * 4 + c] = Math.max(0, Math.min(255, p[i * 4 + c] * 0.2 + czyste[a + 1 + c] * 0.8)); }
      }
    } else if (nas) {
      for (let i = 0; i < p.length; i += 4) p[i + 3] = Math.round(255 * Math.max(0, Math.min(1, (roz(i) - A) / (B - A))));
    } else {
      const stos = [], byl = new Uint8Array(N), dod = (x, y) => { const i = y * w + x; if (x >= 0 && y >= 0 && x < w && y < h && !byl[i] && roz(i * 4) < B) { byl[i] = 1; stos.push(i); } };
      for (let x = 0; x < w; x++) { dod(x, 0); dod(x, h - 1); } for (let y = 0; y < h; y++) { dod(0, y); dod(w - 1, y); }
      while (stos.length) { const i = stos.pop(), x = i % w, y = (i / w) | 0; p[i * 4 + 3] = Math.round(255 * Math.max(0, Math.min(1, (roz(i * 4) - A) / (B - A)))); dod(x + 1, y); dod(x - 1, y); dod(x, y + 1); dod(x, y - 1); }
    }
    return nas ? 'kolor' : 'jasne';
  }

  // Plansza przerysowana z wersji opisowej (*-opis.png): z lewej kolumna podpisów, u góry tytuł, w polach szare tło, linia stóp
  // i napis. Wycinamy każde pole z osobna, bez podpisu, i składamy czystą planszę na przezroczystym tle. Null: to nie opisowa.
  const OPIS = { lewo: 270, gora: 64, napis: 19 };         // px obrazu 1806 × 1088, jak w manekin.js (opisana)
  function zOpisowej(obraz, pl, w0, h0) {
    const WYS = wysPl(pl);
    const c = plotno(w0, h0), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(obraz, 0, 0); const z = g.getImageData(0, 0, w0, h0).data;
    const kx = w0 / (OPIS.lewo + SZER), ky = h0 / (OPIS.gora + WYS), X0 = OPIS.lewo * kx, Y0 = OPIS.gora * ky;
    const jasn = (x, y) => { const l = []; for (let k = 0; k < 200; k++) { const i = (Math.floor(y(k / 200)) * w0 + Math.floor(x(k / 200))) * 4; if (z[i + 3] < 200) return -1; l.push(Math.max(z[i], z[i + 1], z[i + 2])); } return mediana(l); };
    const pas = jasn(() => X0 * 0.03, (q) => Y0 + q * (h0 - Y0)), tyt = jasn((q) => w0 * (0.75 + q * 0.24), () => Y0 * 0.15), pola = jasn((q) => X0 + q * (w0 - X0), () => Y0 + 4 * ky);
    if (pas < 0 || tyt < 0 || pas > 70 || tyt > 70 || pola < pas + 10 || pola > 130) return null;
    const R = pl.pole, pw = R * kx, ph = R * ky, s = Math.min(R / pw, R / ph), wy = plotno(SZER, WYS), o = wy.getContext('2d'); o.imageSmoothingQuality = 'high';
    for (let n = 0; n < pl.kol * pl.rz; n++) {
      const x0 = Math.round(X0 + (n % pl.kol) * pw) + 2, y0 = Math.round(Y0 + Math.floor(n / pl.kol) * ph) + 2, w = Math.min(w0 - x0, Math.round(pw) - 4), h = Math.min(h0 - y0, Math.round(ph) - 4), dol = h - Math.ceil(OPIS.napis * ky);
      const t = plotno(w, h), tg = t.getContext('2d'), d = wytnijSzare(tg.createImageData(w, h), z, w0, x0, y0, w, h, dol, R === 256 ? 190 / 256 : 104 / 128); tg.putImageData(d, 0, 0);
      const kx0 = (n % pl.kol) * R, ky0 = Math.floor(n / pl.kol) * R; o.drawImage(t, kx0 + R / 2 + (2 - pw / 2) * s, ky0 + R / 2 + (2 - ph / 2) * s, w * s, h * s);
    }
    return wy;
  }
  // Tło pola to łagodne przejście szarości: powierzchnia 2. stopnia dopasowana do pikseli tła, plus poprawka wiersza (linia stóp).
  function wytnijSzare(d, z, w0, x0, y0, w, h, dol, stopy) {
    const N = w * h, p = d.data, tlo = new Float32Array(N * 3), roz = new Float32Array(N), baza = (x, y) => { const a = x / w - 0.5, b = y / h - 0.5; return [1, a, b, a * a, b * b, a * b]; };
    const zr = (x, y, c) => z[((y0 + y) * w0 + x0 + x) * 4 + c];
    const odl = (r, g, b) => Math.sqrt(r * r + g * g + b * b + 4 * (r - b) * (r - b));                         // tło jest niebieskawe, więc odcień waży więcej niż jasność
    let wspol = null;
    for (let kr = 0; kr < 7; kr++) {
      const M = Array.from({ length: 6 }, () => new Float64Array(9)), prog = [0, 60, 40, 28, 20, 16, 16][kr];
      for (let y = 0; y < dol; y += 2) for (let x = 0; x < w; x += 2) {
        if (!wspol && x > 5 && x < w - 6 && y > 5) continue;
        const f = baza(x, y); if (wspol) { if (odl(...[0, 1, 2].map((c) => wspol.reduce((v, r, i) => v + r[c] * f[i], -zr(x, y, c)))) > prog) continue; }
        for (let i = 0; i < 6; i++) { for (let j = 0; j < 6; j++) M[i][j] += f[i] * f[j]; for (let c = 0; c < 3; c++) M[i][6 + c] += f[i] * zr(x, y, c); }
      }
      for (let i = 0; i < 6; i++) M[i][i] += 1e-3;
      for (let i = 0; i < 6; i++) { const q = M[i][i]; for (let j = i; j < 9; j++) M[i][j] /= q; for (let k = 0; k < 6; k++) if (k !== i) { const m = M[k][i]; for (let j = i; j < 9; j++) M[k][j] -= m * M[i][j]; } }
      wspol = M.map((r) => [r[6], r[7], r[8]]);
    }
    for (let y = 0; y < h; y++) {
      const r = [[], [], []], linia = Math.abs(y / h - stopy) < 0.03;
      for (let x = 0; x < w; x++) { const f = baza(x, y), i = (y * w + x) * 3; for (let c = 0; c < 3; c++) { let v = 0; for (let k = 0; k < 6; k++) v += wspol[k][c] * f[k]; tlo[i + c] = v; } const e = [0, 1, 2].map((c) => zr(x, y, c) - tlo[i + c]); if (linia && (x < w * 0.3 || x > w * 0.7)) e.forEach((v, c) => r[c].push(v)); }
      let pop = r.map(mediana); if (r[0].filter((_, k) => odl(...r.map((l, c) => l[k] - pop[c])) < 22).length < Math.max(1, r[0].length * 0.6)) pop = [0, 0, 0];   // linia: ten sam kolor przez boki pola
      for (let x = 0; x < w; x++) { const i = y * w + x; for (let c = 0; c < 3; c++) tlo[i * 3 + c] += pop[c]; roz[i] = y >= dol ? 0 : odl(zr(x, y, 0) - tlo[i * 3], zr(x, y, 1) - tlo[i * 3 + 1], zr(x, y, 2) - tlo[i * 3 + 2]); }
    }
    // Od brzegu pola do sylwetki; potem zamknięte prześwity (między drążkami, pod ramieniem), jeśli są gładkie jak tło.
    const A = 12, B = 28, byl = new Uint8Array(N), stos = []; const dod = (x, y, q) => { const i = y * w + x; if (x >= 0 && y >= 0 && x < w && y < h && !byl[i] && roz[i] < q) { byl[i] = 1; stos.push(i); } };
    const zalej = (q, l) => { while (stos.length) { const i = stos.pop(), x = i % w, y = (i / w) | 0; l?.push(i); dod(x + 1, y, q); dod(x - 1, y, q); dod(x, y + 1, q); dod(x, y - 1, q); } };
    for (let x = 0; x < w; x++) { dod(x, 0, B); dod(x, h - 1, B); } for (let y = 0; y < h; y++) { dod(0, y, B); dod(w - 1, y, B); } zalej(B);
    for (let i = 0; i < N; i++) if (!byl[i] && roz[i] < 12) { const l = []; byl[i] = 1; stos.push(i); zalej(18, l); if (l.length < 10 || l.filter((j) => roz[j] < 12).length < l.length * 0.55) for (const j of l) byl[j] = 2; }
    for (let i = 0; i < N; i++) {
      const a = byl[i] === 1 ? Math.max(0, Math.min(1, (roz[i] - A) / (B - A))) : 1, x = i % w, y = (i / w) | 0;
      for (let c = 0; c < 3; c++) p[i * 4 + c] = a > 0.2 ? (zr(x, y, c) - (1 - a) * tlo[i * 3 + c]) / a : zr(x, y, c); p[i * 4 + 3] = Math.round(255 * a);
    }
    return d;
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

  // Gemini oddaje „Podstawową” także jako kwadrat z 10 rzędami: profil (rząd 3) jest w nim dwa razy. Przekładamy pola na 12 × 9 i omijamy
  // stałe pomyłki tego układu: plecak w krokach 4–6 profilu (biorą je kroki drugiej nogi, z boku takie same) i blat, gdzie druga klatka
  // jest już tyłem, a dwie ostatnie przodem. Pole docelowe → [kolumna, rząd] w kwadracie.
  const KWADRAT = { 27: [7, 2], 28: [0, 2], 29: [1, 2], 79: [6, 7], 82: [7, 7], 83: [7, 7] };
  function zKwadratu(obraz, pl, w0, h0) {
    const R = pl.pole, c = plotno(SZER, wysPl(pl)), g = c.getContext('2d'), pw = w0 / 12, ph = h0 / 10, s = R / ph, t = plotno(1, 1), tg = t.getContext('2d');
    tg.drawImage(obraz, 4, 4, 1, 1, 0, 0, 1, 1); const b = tg.getImageData(0, 0, 1, 1).data; g.fillStyle = `rgba(${b[0]},${b[1]},${b[2]},${b[3] / 255})`; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high';
    for (let n = 0; n < pl.kol * pl.rz; n++) {
      const x = n % pl.kol, y = Math.floor(n / pl.kol), [k, r] = KWADRAT[n] || [x, y < 3 ? y : y + 1];
      g.drawImage(obraz, k * pw, r * ph, pw, ph, x * R + (R - pw * s) / 2, y * R, pw * s, R);
    }
    return c;
  }

  // Plansza Full HD (16 : 9): pola szersze niż wyższe. Każde pole osobno, bez rozciągania.
  function zHD(obraz, pl, w0, h0) {
    const R = pl.pole, c = plotno(SZER, wysPl(pl)), g = c.getContext('2d'), pw = w0 / pl.kol, ph = h0 / pl.rz, sw = Math.min(pw, ph); g.imageSmoothingQuality = 'high';
    for (let n = 0; n < pl.kol * pl.rz; n++) g.drawImage(obraz, (n % pl.kol) * pw + (pw - sw) / 2, Math.floor(n / pl.kol) * ph + (ph - sw) / 2, sw, sw, (n % pl.kol) * R, Math.floor(n / pl.kol) * R, R, R);
    return c;
  }

  // obraz: Image albo canvas. rodzaj: plansza z POSTACIE.PLANSZE. pelna: postać ma własną głowę.
  function plansza(obraz, rodzaj, pelna = true) {
    const PO = globalThis.POSTACIE, pl = PO.PLANSZE[rodzaj], R = pl.pole, WYS = wysPl(pl), wz = globalThis.MIARY[rodzaj], uwagi = [], osoba = rodzaj === 'glowa'; if (osoba) pelna = true;
    let w0 = obraz.naturalWidth || obraz.width, h0 = obraz.naturalHeight || obraz.height;
    const czysta = !osoba && zOpisowej(obraz, pl, w0, h0); if (czysta) { obraz = czysta; w0 = SZER; h0 = WYS; }
    if (!czysta && rodzaj === 'podstawowa' && Math.abs(w0 / h0 - 1) < 0.04) { obraz = zKwadratu(obraz, pl, w0, h0); w0 = SZER; h0 = WYS; uwagi.push(['format', 'Kwadratowa plansza, 12 × 10: pominięty drugi rząd profilu, trzy kroki profilu i blat złożone z sąsiednich klatek.']); }
    if (osoba || !czysta && Math.abs(w0 / h0 / (16 / 9) - 1) < 0.04) { obraz = zHD(obraz, pl, w0, h0); w0 = SZER; h0 = WYS; }
    // Pierwsza wersja „Podstawowej” miała 8 rzędów (3 : 2): trafia na górę, a pozy z dziewiątego rzędu dostają najbliższe zastępcze.
    const stara = rodzaj === 'podstawowa' && Math.abs(w0 / h0 - 1.5) < 0.06, DOL = stara ? 1024 : WYS;
    if (stara) uwagi.push(['format', 'Starsza plansza, 12 × 8: bez czołgania i podskoku. Zamiast nich będzie leżenie i postój.']);
    else if (Math.abs(w0 / h0 / (SZER / WYS) - 1) > 0.04) uwagi.push(['format', `Obraz ma ${w0} × ${h0} px, a plansza ma proporcje ${WYS === 1152 ? '4 : 3' : '3 : 2'}. Rozciągam, ale lepiej wygenerować ją ponownie.`]);
    const c = plotno(SZER, WYS), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(obraz, 0, 0, SZER, DOL);
    if (stara) { const t = g.getImageData(12, 12, 1, 1).data; g.fillStyle = `rgba(${t[0]},${t[1]},${t[2]},${t[3] / 255})`; g.fillRect(0, DOL, SZER, WYS - DOL); }
    const d = g.getImageData(0, 0, SZER, WYS), p = d.data; wytnijTlo(d, SZER, WYS, uwagi);

    // Plama należy do pola, w którym leży jej środek. Plama na kilka pól to zetknięte postacie: dzielimy ją na granicach pól.
    const [et, lista] = plamy(p, SZER, WYS), nrPola = (x, y) => Math.min(pl.rz - 1, Math.max(0, Math.floor(y / R))) * pl.kol + Math.min(pl.kol - 1, Math.max(0, Math.floor(x / R)));
    // Aplikacja Gemini stawia w prawym dolnym rogu znak (gwiazdkę). Osobna, mała plama w tym miejscu wypada razem z brzegiem.
    const rog = lista.filter((q) => q && q.sx / q.ile > SZER - 128 && q.sy / q.ile > DOL - 128 && q.sy / q.ile < DOL), najw = Math.max(0, ...rog.map((q) => q.ile));
    for (const q of rog) if (q.ile < najw * 0.6 && q.sy / q.ile < DOL - 24 && q.sx / q.ile > SZER - 115 && q.x1 - q.x0 < 80 && q.y1 - q.y0 < 80) {
      for (let y = Math.max(0, q.y0 - 6); y <= Math.min(WYS - 1, q.y1 + 6); y++) for (let x = Math.max(0, q.x0 - 6); x <= Math.min(SZER - 1, q.x1 + 6); x++) { const i = y * SZER + x; if (!et[i] || et[i] === q.n) { p[i * 4 + 3] = 0; et[i] = 0; } }
      lista[q.n] = null;
    }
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

    const ksztalt = osoba ? maski.glowa : null, wynik = plotno(SZER, WYS), o = wynik.getContext('2d'), glowy = new Array(pola.length * 3).fill(0), gotowe = new Set(); o.imageSmoothingQuality = 'high';
    for (const [n, q] of pola.entries()) {
      const m = wz[n], kx = (n % pl.kol) * R, ky = Math.floor(n / pl.kol) * R;
      if (!ma(q)) { if (m && ky < DOL) uwagi.push(['brak', `${opis(n)}: brak postaci.`, n]); continue; }
      if (!m) { uwagi.push(['nadmiar', `${opis(n)}: to pole powinno być puste, pomijam.`, n]); continue; }
      if (zlane.has(n)) uwagi.push(['zlane', `${opis(n)}: postać styka się z sąsiednią, rozcięta na granicy pola.`, n]);
      const w = q.x1 - q.x0 + 3, h = q.y1 - q.y0 + 3, t = plotno(w, h), tg = t.getContext('2d'), td = tg.createImageData(w, h);
      let zr = 0, gx = 0, gy = 0;
      if (q.gn > 12) { gx = q.gx / q.gn; gy = q.gy / q.gn; zr = Math.max(Math.sqrt(q.gn / Math.PI), (q.gx1 - q.gx0 + 1) / 2, (q.gy1 - q.gy0 + 1) / 2); gx = (gx + (q.gx0 + q.gx1) / 2) / 2; gy = (gy + (q.gy0 + q.gy1) / 2) / 2; }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const X = q.x0 - 1 + x, Y = q.y0 - 1 + y, i = Y * SZER + X; if (X < 0 || Y < 0 || X >= SZER || Y >= WYS || czyje[i] !== n) continue;
        const j = (y * w + x) * 4; let a = p[i * 4 + 3]; const odk = zr ? Math.hypot(X - gx, Y - gy) : 0;
        // obwódka kuli: zieleń zmieszana z tłem jest szara; wypada, gdy tuż za nią jest już tylko tło (kołnierz i dłoń zostają)
        if (zr && odk > zr - 3 && odk < zr + 3) { const s = (zr + 5) / odk, ii = Math.round(gy + (Y - gy) * s) * SZER + Math.round(gx + (X - gx) * s); if (!(p[ii * 4 + 3] >= 60)) a = 0; }
        let gr = p[i * 4 + 1]; const rb = Math.max(p[i * 4], p[i * 4 + 2]);
        if (zr && Math.hypot(X - gx, Y - gy) < zr + 3 && gr - rb > 14) { a = Math.round(a * Math.max(0, 1 - (gr - rb - 14) / 50)); gr = rb; }   // kula głowy i jej zielony brzeg
        td.data[j] = p[i * 4]; td.data[j + 1] = gr; td.data[j + 2] = p[i * 4 + 2]; td.data[j + 3] = a;
      }
      tg.putImageData(td, 0, 0);
      // Głowy: czubek na czubku wzorca, bo generator ucina szyję na różnej wysokości.
      // Stopy na linii wzorca; w poziomie środek ciężkości na środek ciężkości wzorca. Śmigacz wisi w powietrzu: środek na środek,
      // żeby maszyna innej długości niż wzorzec nie skakała przy skręcie.
      let dx = kx + m[4] - (q.sx / q.ile - q.x0 + 1.5) * skala, dy = rodzaj === 'pojazd' ? ky + (m[1] + m[3]) / 2 - h * skala / 2 : rodzaj.startsWith('glow') ? ky + m[1] - skala : ky + m[3] + 1 - (h - 1) * skala;
      if (ksztalt) { const [sx, sy] = doKsztaltu(ksztalt, p, czyje, n, kx, ky, R); dx = q.x0 - 1 + sx; dy = q.y0 - 1 + sy; }      // głowa do pozy: skala i miejsce z wzoru
      const sk = ksztalt ? 1 : skala; o.save(); o.beginPath(); o.rect(kx, ky, R, R); o.clip(); o.drawImage(t, dx, dy, w * sk, h * sk); o.restore(); gotowe.add(n);
      if (dx + 3 < kx || dy + 3 < ky || dx + w * skala > kx + R + 3) uwagi.push(['przycięte', `${opis(n)}: wystaje poza pole, brzeg przycięty.`, n]);
      const wys = (rodzaj === 'pojazd' ? Math.max(q.y1 - q.y0, q.x1 - q.x0) : q.y1 - q.y0) * skala / Math.max(1, m[3] - m[1], rodzaj === 'pojazd' ? m[2] - m[0] : 0); if (!zlane.has(n) && (wys < (rodzaj === 'pojazd' ? 0.55 : 0.72) || wys > 1.35)) uwagi.push(['poza', `${opis(n)}: wielkość ${Math.round(wys * 100)}% wzorca, sprawdź pozę.`, n]);
      if (!pelna) {
        if (zr) { glowy[n * 3] = dx - kx + (gx - q.x0 + 1.5) * skala; glowy[n * 3 + 1] = dy - ky + (gy - q.y0 + 1.5) * skala; glowy[n * 3 + 2] = zr * skala; }
        else if (opisPozy(rodzaj, n)) uwagi.push(['głowa', `${opis(n)}: nie widać zielonej kuli, postać będzie tu bez głowy.`, n]);
      }
    }
    // Brak klatki: najbliższa klatka tej samej pozy i kierunku, żeby animacja nie migała.
    for (const [n, m] of wz.entries()) {
      if (!m || gotowe.has(n)) continue; const z = [...sasiedzi(rodzaj, n), ...zastepcze(rodzaj, n)].find((s) => gotowe.has(s)); if (z === undefined) continue;
      o.drawImage(wynik, (z % pl.kol) * R, Math.floor(z / pl.kol) * R, R, R, (n % pl.kol) * R, Math.floor(n / pl.kol) * R, R, R);
      for (let i = 0; i < 3; i++) glowy[n * 3 + i] = glowy[z * 3 + i];
    }
    const pozy = new Map(); for (const [n, m] of wz.entries()) if (m) { const z = opisPozy(rodzaj, n); if (z) { const s = pozy.get(z) || [0, 0]; s[1]++; if (gotowe.has(n)) s[0]++; pozy.set(z, s); } }
    if (!pelna && !rodzaj.startsWith('glow') && rodzaj !== 'pojazd') bezObwodki(wynik, glowy, pl);
    if (ksztalt) return { plansza: zBezSzyi(wynik, ksztalt, pl), g: null, uwagi, pozy: new Map(), skala, pola: gotowe.size, razem: wz.filter(Boolean).length };
    return { plansza: wynik, g: !pelna && !rodzaj.startsWith('glow') && rodzaj !== 'pojazd' ? glowy.map((v) => Math.round(v * 10) / 10) : null, uwagi, pozy, skala, pola: gotowe.size, razem: wz.filter(Boolean).length };
  }

  // Cienkie kreski po obwódce wyciętej kuli: przy jej brzegu znika wszystko, co ma najwyżej dwa piksele grubości.
  function bezObwodki(c, g, pl) {
    const R = pl.pole, o = c.getContext('2d', { willReadFrequently: true });
    for (let n = 0; n * 3 < g.length; n++) {
      const r = g[n * 3 + 2]; if (!r) continue;
      const X0 = (n % pl.kol) * R, Y0 = Math.floor(n / pl.kol) * R, d = o.getImageData(X0, Y0, R, R), p = d.data, a = new Uint8Array(R * R); for (let i = 0; i < a.length; i++) a[i] = p[i * 4 + 3];
      for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) {
        const od = Math.hypot(x - g[n * 3], y - g[n * 3 + 1]) - r; if (!a[y * R + x] || od < -4 || od > 7) continue;
        let ile = 0; for (let b = -2; b <= 2; b++) for (let q = -2; q <= 2; q++) if (x + q >= 0 && x + q < R && y + b >= 0 && y + b < R && a[(y + b) * R + x + q] > 60) ile++;
        if (ile < 11) p[(y * R + x) * 4 + 3] = 0;
      }
      o.putImageData(d, X0, Y0);
    }
  }

  // ---------- Głowa jednej osoby ----------
  // Przesunięcie, przy którym narysowana głowa najlepiej pokrywa się z wzorem (maska: 1 głowa, 2 szyja).
  function doKsztaltu(ks, p, czyje, n, kx, ky, R) {
    let naj = [0, 0], m = -1e9;
    for (let sy = -10; sy <= 10; sy++) for (let sx = -10; sx <= 10; sx++) {
      let s = -(sx * sx + sy * sy) * 0.15;
      for (let y = 0; y < R; y += 3) for (let x = 0; x < R; x += 3) {
        const X = x - sx, Y = y - sy, i = (ky + Y) * SZER + kx + X, jest = X >= 0 && Y >= 0 && X < R && Y < R && czyje[i] === n && p[i * 4 + 3] > 128;
        if (jest === ks[(ky + y) * SZER + kx + x] > 0) s++;
      }
      if (s > m) { m = s; naj = [sx, sy]; }
    }
    return naj;
  }
  // Dokleja pod planszą te same głowy bez szyi. Piksel jest szyją, gdy bliżej mu do szyi wzoru niż do głowy; granica miękka.
  function zBezSzyi(c, ks, pl) {
    const R = pl.pole, H = wysPl(pl), w = plotno(SZER, H * 2), g = w.getContext('2d'); g.drawImage(c, 0, 0);
    const d = c.getContext('2d').getImageData(0, 0, SZER, H), p = d.data, kl = new Uint8Array(ks); let l = []; for (let i = 0; i < kl.length; i++) if (kl[i]) l.push(i);
    while (l.length) { const dal = []; for (const i of l) { const x = i % SZER, y = (i / SZER) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b, j = Y * SZER + X; if (X < 0 || Y < 0 || X >= SZER || Y >= H || kl[j] || ((X / R) | 0) !== ((x / R) | 0) || ((Y / R) | 0) !== ((y / R) | 0)) continue; kl[j] = kl[i]; dal.push(j); } } l = dal; }
    for (let i = 0; i < kl.length; i++) { if (!p[i * 4 + 3]) continue; const x = i % SZER, y = (i / SZER) | 0; let s = 0, ile = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= SZER || Y >= H) continue; ile++; if (kl[Y * SZER + X] !== 2) s++; } p[i * 4 + 3] *= s / ile; }
    const t = plotno(SZER, H); t.getContext('2d').putImageData(d, 0, 0); g.drawImage(t, 0, H); return w;
  }

  // ---------- Strój → góra i dół ----------
  // Maska (maski.js) mówi, która część manekina leży w każdym punkcie pola. Rysunek od generatora bywa przesunięty o parę
  // pikseli, więc przy granicy decyduje barwa: piksel idzie do tej części, do której najbliższych pewnych pikseli pasuje.
  const maski = {};
  const gotowe = Promise.all(Object.entries(globalThis.MASKI || {}).map(async ([r, src]) => {
    const o = new Image(); o.src = src; await o.decode(); const WYS = o.naturalHeight, c = plotno(SZER, WYS), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(o, 0, 0);
    const d = g.getImageData(0, 0, SZER, WYS).data, m = maski[r] = new Uint8Array(SZER * WYS); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] < 128 ? 0 : d[i * 4] > 128 ? 1 : 2;
  }));
  const ZAKLAD = 4;                                        // px: o tyle dół zachodzi pod górę, żeby w pasie nie było szpar
  function podziel(cv, rodzaj, klasy = null) {
    const M = klasy || maski[rodzaj]; if (!M) return null;
    const pl = globalThis.POSTACIE.PLANSZE[rodzaj], R = pl.pole, WYS = wysPl(pl), N = R * R, gora = plotno(SZER, WYS), dol = plotno(SZER, WYS), gg = gora.getContext('2d'), gd = dol.getContext('2d'), zr = cv.getContext('2d', { willReadFrequently: true });
    const SAS = [1, -1, R, -R], PAS = 6, OKNO = 9, DALEKO = 14;
    // Barwy całej góry i całego dołu (z pikseli pewnych, daleko od pasa): odcień, który ma tylko jedna część, rozstrzyga także dalej od granicy.
    const hist = [null, new Float32Array(4096), new Float32Array(4096)], suma = [0, 0, 0], kosz = (p, q) => (p[q] >> 4) << 8 | (p[q + 1] >> 4) << 4 | p[q + 2] >> 4;
    if (!klasy) {
      const p = zr.getImageData(0, 0, SZER, WYS).data, G = 7;
      for (let y = G; y < WYS - G; y++) for (let x = G; x < SZER - G; x++) { const i = y * SZER + x, c = M[i]; if (c && p[i * 4 + 3] > 220 && M[i - G] === c && M[i + G] === c && M[i - G * SZER] === c && M[i + G * SZER] === c) { hist[c][kosz(p, i * 4)]++; suma[c]++; } }
      for (const c of [1, 2]) { const h = hist[c], g = h.slice(); for (let i = 0; i < 4096; i++) if (h[i]) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++) { const r = (i >> 8) + a, s = (i >> 4 & 15) + b, t = (i & 15) + e; if ((a || b || e) && r >= 0 && s >= 0 && t >= 0 && r < 16 && s < 16 && t < 16) g[r << 8 | s << 4 | t] += h[i] / 2; } hist[c] = g; }
    }
    const zBarwy = (p, q) => { if (Math.max(p[q], p[q + 1], p[q + 2]) < 70 && Math.max(p[q], p[q + 1], p[q + 2]) - Math.min(p[q], p[q + 1], p[q + 2]) < 22 || !suma[1] || !suma[2]) return 0; const k = kosz(p, q), a = hist[1][k] / suma[1], b = hist[2][k] / suma[2]; return Math.max(a, b) < 4e-4 ? 0 : a > b * 6 ? 1 : b > a * 6 ? 2 : 0; };
    for (let n = 0; n < pl.kol * pl.rz; n++) {
      const kx = (n % pl.kol) * R, ky = Math.floor(n / pl.kol) * R, d = zr.getImageData(kx, ky, R, R), p = d.data, kl = new Uint8Array(N), kol = []; let jest = false;
      for (let i = 0; i < N; i++) { const w = M[(ky + ((i / R) | 0)) * SZER + kx + i % R]; if (w) { kl[i] = w; kol.push(i); } if (p[i * 4 + 3] > 8) jest = true; }
      if (!jest) continue;
      const obok = (i, f) => { for (const s of SAS) { const j = i + s; if (j >= 0 && j < N && !(s === 1 && j % R === 0) && !(s === -1 && i % R === 0)) f(j); } };
      for (let q = 0; q < kol.length; q++) obok(kol[q], (j) => { if (!kl[j]) { kl[j] = kl[kol[q]]; kol.push(j); } });                // poza sylwetką wzorca: najbliższa część
      if (!klasy) {
        const gl = new Uint8Array(N).fill(99), f = []; for (let i = 0; i < N; i++) obok(i, (j) => { if (kl[j] !== kl[i] && gl[i] === 99) { gl[i] = 0; f.push(i); } });
        for (let q = 0; q < f.length; q++) if (gl[f[q]] < DALEKO) obok(f[q], (j) => { if (gl[j] === 99) { gl[j] = gl[f[q]] + 1; f.push(j); } });
        const nowe = kl.slice();
        for (const i of f) {
          if (p[i * 4 + 3] < 40) continue; const zb = zBarwy(p, i * 4); if (zb) { nowe[i] = zb; continue; } if (gl[i] >= PAS - 1) continue; const x = i % R, y = (i / R) | 0, l = [null, [], []];
          for (let b = -OKNO; b <= OKNO; b++) for (let a = -OKNO; a <= OKNO; a++) { const X = x + a, Y = y + b, j = Y * R + X; if (X < 0 || Y < 0 || X >= R || Y >= R || p[j * 4 + 3] < 200 || gl[j] < 3) continue; l[kl[j]].push(Math.hypot(p[j * 4] - p[i * 4], p[j * 4 + 1] - p[i * 4 + 1], p[j * 4 + 2] - p[i * 4 + 2]) + Math.hypot(a, b)); }
          if (l[1].length < 6 || l[2].length < 6) continue; const s = [1, 2].map((c) => l[c].sort((a, b) => a - b).slice(0, 5).reduce((a, b) => a + b, 0) / 5);
          if (Math.abs(s[0] - s[1]) > 14) nowe[i] = s[0] < s[1] ? 1 : 2;
        }
        for (const i of f) { let s = 0, ile = 0; const x = i % R, y = (i / R) | 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (x + a >= 0 && x + a < R && y + b >= 0 && y + b < R) { ile++; s += nowe[i + b * R + a] === 1; } kl[i] = s * 2 > ile ? 1 : s * 2 < ile ? 2 : nowe[i]; }
        // Strzępy: mały kawałek jednej części otoczony drugą należy do tej drugiej.
        const by = new Uint8Array(N); for (let s0 = 0; s0 < N; s0++) {
          if (by[s0] || p[s0 * 4 + 3] < 40) continue; const c = kl[s0], l = [s0]; by[s0] = 1; let styk = 0;
          for (let q = 0; q < l.length; q++) obok(l[q], (j) => { if (p[j * 4 + 3] < 40) return; if (kl[j] !== c) styk++; else if (!by[j]) { by[j] = 1; l.push(j); } });
          if (l.length < 45 && styk * 2 > Math.sqrt(l.length)) for (const i of l) kl[i] = 3 - c;
        }
      }
      const G = gg.createImageData(R, R), D = gd.createImageData(R, R);
      for (let i = 0; i < N; i++) { const c = (kl[i] === 1 ? G : D).data; for (let q = 0; q < 4; q++) c[i * 4 + q] = p[i * 4 + q]; }
      let br = []; for (let i = 0; i < N; i++) if (kl[i] === 2 && p[i * 4 + 3] > 200) obok(i, (j) => { if (kl[j] === 1 && p[j * 4 + 3] > 200) br.push([j, i]); });
      for (let q = 0; q < ZAKLAD; q++) { const dalej = []; for (const [j, i] of br) { if (D.data[j * 4 + 3]) continue; for (let c = 0; c < 4; c++) D.data[j * 4 + c] = D.data[i * 4 + c]; obok(j, (m) => { if (kl[m] === 1 && p[m * 4 + 3] > 200) dalej.push([m, j]); }); } br = dalej; }
      gg.putImageData(G, kx, ky); gd.putImageData(D, kx, ky);
    }
    return { gora, dol };
  }

  // Która poza, kierunek i klatka leży w polu n.
  function gdzie(rodzaj, n) {
    if (rodzaj === 'glowa') rodzaj = 'podstawowa';         // głowa leży w polu swojej pozy
    const PO = globalThis.POSTACIE, pl = PO.PLANSZE[rodzaj], x = n % pl.kol, y = Math.floor(n / pl.kol);
    for (const [nazwa, z] of PO.uklad(rodzaj)) {
      for (let q = 0; q < z.kier; q++) { const x0 = (z.kol || 0) + (z.rzedami ? 0 : q * (z.krok || z.n)), y0 = z.rz + (z.rzedami ? q : 0); if (y === y0 && x >= x0 && x < x0 + z.n) return { nazwa, z, q, i: x - x0, x0 }; }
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
  // Pola póz zastępczych w tym samym kierunku (gdy na planszy nie ma żadnej klatki pozy).
  function zastepcze(rodzaj, n) {
    const PO = globalThis.POSTACIE, m = gdzie(rodzaj, n), pl = PO.PLANSZE[rodzaj], u = Object.fromEntries(PO.uklad(rodzaj)); if (!m) return [];
    return (m.z.zamiast || []).filter((k) => u[k]?.kier === 5 && (m.z.kier === 5 || m.z.kier === 1)).map((k) => { const s = u[k]; return (s.rz + (s.rzedami ? m.q : 0)) * pl.kol + (s.kol || 0) + (s.rzedami ? 0 : m.q * (s.krok || s.n)); });
  }
  // Wpis do assets/postacie/spis.js: cały plik od nowa, w stałej kolejności.
  function spisJs(spis) {
    const w = (o) => JSON.stringify(o), l = Object.keys(spis).sort().map((n) => {
      const s = spis[n], p = [...Object.keys(globalThis.POSTACIE.PLANSZE), 'widoki'].filter((k) => s.plansze[k]).map((k) => { const { plik, v, g } = s.plansze[k]; return `      ${k}: ${w({ plik, v, ...(g ? { g } : {}) })},`; });
      const cechy = ['warstwa', 'plec', 'dla', 'skora', 'szkic', 'premium', 'punkty', 'okulary'].filter((k) => s[k]).map((k) => `, ${k}: ${w(s[k])}`).join('');
      return `  ${w(n)}: {\n    wys: ${s.wys ?? 1}, glowa: ${s.glowa !== false}${cechy},\n    plansze: {\n${p.join('\n')}\n    },\n  },`;
    });
    return `// Spis postaci z plansz. Zapisuje go narzędzie narzedzia/postacie/index.html, nie trzeba go zmieniać ręcznie.\n// wys: wzrost względem człowieka, glowa: false = głowa z osobnej planszy, g: miejsca głów (x, y, promień na pole).\n// warstwa: gora albo dol (samo ubranie, gra łączy je w "góra+dół"), plec i dla: kto to nosi, szkic: te plansze są z manekina, do podmiany.\n// punkty: głowa ze zdjęć, miejsca rysów w polu 128 px na pięciu widokach (narzedzia/postacie/glowa3d.js, glowaZeZdjec).\n// okulary: linie oprawki do usunięcia ze zdjęć i barwy [oprawka, zauszniki] osobnej bryły.\nPOSTACIE.dodaj({\n${l.join('\n')}\n});\n`;
  }
  return { plansza, bezObwodki, gdzie, opisPola, spisJs, plamy, zOpisowej, podziel, gotowe };
})();
