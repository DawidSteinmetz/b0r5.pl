'use strict';
// Postacie z plansz grafik: jeden układ dla całej gry (narzedzia/postacie/WORKFLOW.md). Wspólne dla Desantu i Śledztw.
//
// Zwykły skrypt, nie moduł: prototyp planety ładuje go przez <script src> (także z dysku), a moduły przez import dla skutku.
// Wszystko jest w globalnym POSTACIE. Spis gotowych postaci to assets/postacie/spis.js, zapisuje go narzędzie
// narzedzia/postacie/index.html. Nowa postać nie wymaga żadnej zmiany w kodzie: wystarczą plansze i wpis w spisie.
//
// Plansza to 1536 × 1024 px („Podstawowa” 1536 × 1152). Siatka wynika z rodzaju planszy, więc kod nie zna współrzędnych klatek:
//   ruch, czynnosci, walka, glowy: 12 × 8 pól po 128 px; podstawowa: 12 × 9; pojazd: 6 × 4 pola po 256 px; glowa: 12 × 3 (wzór 6 × 6).
// Stojąca postać ma 96 px wysokości, stopy na y = 104 pola, środek ciała na x = 64. Skosy i profil patrzą w LEWO
// (w prawo: odbicie). Postać bez własnej głowy ma w polu zieloną kulę; narzędzie wycina ją i zapisuje miejsce głowy.
globalThis.POSTACIE = globalThis.POSTACIE || (() => {
  const PLANSZE = {
    podstawowa: { nazwa: 'Podstawowa', kol: 12, rz: 9, pole: 128 },
    ruch: { nazwa: 'Ruch', kol: 12, rz: 8, pole: 128 }, czynnosci: { nazwa: 'Czynności', kol: 12, rz: 8, pole: 128 },
    walka: { nazwa: 'Walka', kol: 12, rz: 8, pole: 128 }, pojazd: { nazwa: 'Śmigacz', kol: 6, rz: 4, pole: 256 },
    glowy: { nazwa: 'Głowy', kol: 12, rz: 8, pole: 128 }, glowa: { nazwa: 'Głowa, jedna osoba', kol: 12, rz: 3, pole: 128, wzor: [6, 6] },
  };
  const WYS = 96, STOPY = 104, SRODEK = 64;              // px pola 128: wysokość stojącego, linia stóp, oś ciała
  const KULA = 8, GLOWA = 41;                            // promień zielonej kuli w polu postaci i czaszki w polu głowy
  const POJAZD = { stopy: 190, srodek: 128 };            // px pola 256: punkt na ziemi pod środkiem śmigacza
  // Pozy. kier: ile kierunków (5: przodem, skos przodem, profil, skos tyłem, tyłem; 3: przodem, profil, tyłem; 1: jeden widok).
  // rz: rząd, kol: pierwsza kolumna, n: klatek na kierunek, rzedami: kolejny kierunek to następny rząd, tempo: klatek na
  // sekundę, marsz: klatka z drogi, nie z czasu, raz: gra raz i zostaje na ostatniej klatce, zamiast: pozy zastępcze (pierwsza, którą postać ma).
  const POZY = {
    chod: { p: 'ruch', rz: 0, n: 12, kier: 5, rzedami: true, marsz: true, opis: 'marsz' },
    stoi: { p: 'ruch', rz: 5, n: 2, kier: 5, tempo: 0.5, opis: 'stoi, oddycha', zamiast: ['chod'] },
    skok: { p: 'ruch', rz: 5, kol: 10, n: 2, kier: 1, tempo: 2.5, opis: 'podskok', zamiast: ['stoi'] },
    rozmawia: { p: 'ruch', rz: 6, n: 2, kier: 5, tempo: 1.6, opis: 'mówi, gestykuluje', zamiast: ['stoi'] },
    wola: { p: 'ruch', rz: 6, kol: 10, n: 2, kier: 1, tempo: 2, opis: 'macha ręką', zamiast: ['rozmawia', 'stoi'] },
    ginie: { p: 'ruch', rz: 7, n: 12, kier: 1, tempo: 10, raz: true, opis: 'osuwa się i pada' },
    kuca: { p: 'czynnosci', rz: 0, n: 4, kier: 3, tempo: 2.5, opis: 'kuca, przeszukuje', zamiast: ['celuje_kleczac'] },
    siedzi: { p: 'czynnosci', rz: 1, n: 4, kier: 3, tempo: 0.7, opis: 'siedzi', zamiast: ['siedzi_stol'] },
    siedzi_stol: { p: 'czynnosci', rz: 2, n: 4, kier: 3, tempo: 3, opis: 'siedzi przy stole, karty, klawiatura', zamiast: ['siedzi'] },
    siedzi_pije: { p: 'czynnosci', rz: 3, n: 4, kier: 3, tempo: 0.8, opis: 'siedzi i pije', zamiast: ['siedzi_stol', 'siedzi'] },
    blat: { p: 'czynnosci', rz: 4, n: 4, kier: 3, tempo: 2, opis: 'stoi i pracuje przy blacie', zamiast: ['rozmawia', 'stoi'] },
    siega: { p: 'czynnosci', rz: 5, n: 4, kier: 3, tempo: 2, opis: 'sięga przed siebie (terminal, automat)', zamiast: ['blat', 'stoi'] },
    skrzyzowane: { p: 'czynnosci', rz: 6, kol: 0, n: 2, kier: 3, krok: 4, tempo: 0.5, opis: 'skrzyżowane ręce', zamiast: ['stoi'] },
    biodra: { p: 'czynnosci', rz: 6, kol: 2, n: 2, kier: 3, krok: 4, tempo: 0.5, opis: 'ręce na biodrach', zamiast: ['stoi'] },
    nasluch: { p: 'czynnosci', rz: 7, n: 4, kier: 3, tempo: 0.8, opis: 'nasłuchuje, dłoń przy uchu', zamiast: ['stoi'] },
    celuje: { p: 'walka', rz: 0, n: 2, kier: 5, tempo: 0, opis: 'celuje stojąc, strzał', zamiast: ['stoi'] },
    celuje_kleczac: { p: 'walka', rz: 1, n: 2, kier: 5, tempo: 0, opis: 'celuje klęcząc, strzał', zamiast: ['celuje', 'kuca'] },
    lezy: { p: 'walka', rz: 2, n: 2, kier: 5, tempo: 0, opis: 'leży i celuje, strzał', zamiast: ['celuje_kleczac'] },
    czolga: { p: 'walka', rz: 0, kol: 10, n: 2, kier: 3, rzedami: true, marsz: true, tempo: 2, opis: 'czołga się', zamiast: ['lezy', 'celuje_kleczac'] },
    kopie: { p: 'walka', rz: 3, n: 4, kier: 3, tempo: 2.5, opis: 'kopie, buduje', zamiast: ['kuca', 'celuje_kleczac'] },
    skanuje: { p: 'walka', rz: 4, n: 4, kier: 3, tempo: 1, opis: 'trzyma skaner', zamiast: ['siega', 'stoi'] },
    niesie: { p: 'walka', rz: 5, n: 4, kier: 3, tempo: 5, opis: 'niesie skrzynię', zamiast: ['chod'] },
    rzuca: { p: 'walka', rz: 6, n: 4, kier: 3, tempo: 5, raz: true, opis: 'rzuca granat', zamiast: ['celuje'] },
    ginie_odrzut: { p: 'walka', rz: 7, n: 12, kier: 1, tempo: 12, raz: true, opis: 'odrzut po trafieniu', zamiast: ['ginie'] },
  };
  // Plansza „Podstawowa”: 108 najważniejszych póz na jednej grafice. Rzędy 1–5 to pięć kierunków (marsz, stoi, celuje), niżej reszta.
  // Opis i pozy zastępcze jak w POZY; kl: które klatki pełnej pozy rysuje manekin. Osobne plansze mają pierwszeństwo.
  const PODSTAWOWA = Object.fromEntries(Object.entries({
    chod: { rz: 0, n: 8, kier: 5, rzedami: true }, stoi: { rz: 0, kol: 8, n: 1, kier: 5, rzedami: true, kl: [0] },
    celuje: { rz: 0, kol: 9, n: 1, kier: 5, rzedami: true, kl: [0] }, celuje_kleczac: { rz: 0, kol: 10, n: 1, kier: 5, rzedami: true, kl: [0] }, lezy: { rz: 0, kol: 11, n: 1, kier: 5, rzedami: true, kl: [0] },
    rozmawia: { rz: 5, n: 2, kier: 3 }, kuca: { rz: 5, kol: 6, n: 2, kier: 3, tempo: 1.6, kl: [1, 3] },
    siedzi_stol: { rz: 6, n: 2, kier: 3, tempo: 1.6, kl: [1, 3] }, blat: { rz: 6, kol: 6, n: 2, kier: 3, tempo: 1.4, kl: [1, 3] },
    siedzi: { rz: 7, n: 1, kier: 3, kl: [0] }, wola: { rz: 7, kol: 3, n: 2, kier: 1 }, nasluch: { rz: 7, kol: 5, n: 1, kier: 1, kl: [0] }, ginie: { rz: 7, kol: 6, n: 6, kier: 1, tempo: 5 },
    czolga: { rz: 8, n: 2, kier: 5 }, skok: { rz: 8, kol: 10, n: 2, kier: 1 },
  }).map(([n, z]) => [n, { ...POZY[n], kol: 0, krok: 0, rzedami: false, ...z, p: 'podstawowa' }]));
  const uklad = (plansza) => Object.entries(plansza === 'podstawowa' ? PODSTAWOWA : POZY).filter(([, z]) => z.p === plansza);      // pozy leżące na planszy: [nazwa, z]
  // Śmigacz: 9 kierunków co 22,5° od „do kamery” przez lewo do „od kamery”; druga strona to odbicie, razem 16.
  const SMIGACZ = { jazda: 0, pusty: 9, zsiada: 18, wybuch: 21 };
  const KIER3 = [0, 0, 1, 2, 2];                          // 5 kierunków → 3 (skosy do przodu i tyłu)

  // Ustawienia głowy [azymut, wysokość kamery nad głową, mina] w stopniach, w kolejności pól planszy „Głowa”: 36 na osobę, we
  // wzorze 6 × 6. Rzędy: prosto, mówi, pochylona, mocno pochylona, uniesiona, mocno uniesiona. Pierwsze pięć ma też plansza
  // „Głowy”. Przechyłu na bok nie ma, bo obraca gra. Z miną: tylko na żądanie, „martwy” w pozach umierania.
  const K5 = (el) => [0, 45, 90, 135, 180].map((az) => [az, el]);
  const WIDOKI = [...K5(25), [0, 25, 'oczy'], [0, 25, 'mowi'], [45, 25, 'mowi'], [90, 25, 'mowi'], [0, 43, 'mowi'], [0, 43, 'oczy'], [90, 25, 'oczy'],
    ...K5(43), [90, 46, 'martwy'], ...K5(63), [0, 80], ...K5(-5), [0, -60], ...K5(-32), [75, -38, 'martwy']];
  const MOWI = { 0: 6, 1: 7, 2: 8, 12: 9 }, MRUGA = { 0: 5, 2: 11, 12: 10 };      // ustawienie → to samo z otwartymi ustami, z zamkniętymi oczami
  // Pola, w których głowa nie jest prosto: [pole, azymut, wysokość, przechył]. Liczy je ulozenia() z narzedzia/postacie/manekin.js.
  const GLOWY_POZ = {
    podstawowa: [11,0,66,0,23,72,48,-43,35,107,19,-44,47,140,-6,-28,59,180,-16,0,66,11,55,-1,67,11,55,-1,68,113,21,-32,69,113,21,-32,70,-170,-5,1,71,-170,-5,1,72,0,42,0,73,0,42,0,74,98,24,-19,75,98,24,-19,76,180,8,0,77,180,8,0,78,0,44,0,79,0,44,0,80,99,24,-21,81,99,24,-21,82,180,6,0,83,180,6,0,90,46,27,-2,91,57,35,-22,92,65,39,-33,93,77,41,-45,94,99,48,-56,95,-161,62,-119,96,46,75,-78,97,-46,75,78,98,63,35,-73,99,130,64,-79,100,80,-2,-58,101,146,25,-70,102,111,-31,-30,103,165,-11,-53,104,159,-35,18,105,-159,-35,-18],
    ruch: [84,46,27,-2,85,50,31,-11,86,56,34,-20,87,61,37,-28,88,64,38,-32,89,67,40,-36,90,72,40,-41,91,80,41,-48,92,89,43,-54,93,103,50,-56,94,138,63,-73,95,-161,62,-119],
    czynnosci: [0,0,55,0,1,11,55,-1,2,0,55,0,3,11,55,-1,4,103,22,-32,5,113,21,-32,6,103,22,-32,7,113,21,-32,8,180,-5,0,9,-170,-5,1,10,180,-5,0,11,-170,-5,1,24,0,42,0,25,0,42,0,26,0,42,0,27,0,42,0,28,98,24,-19,29,98,24,-19,30,98,24,-19,31,98,24,-19,32,180,8,0,33,180,8,0,34,180,8,0,35,180,8,0,38,0,12,0,42,84,24,14,46,180,38,0,48,0,44,0,49,0,44,0,50,0,44,0,51,0,44,0,52,99,24,-21,53,99,24,-21,54,99,24,-21,55,99,24,-21,56,180,6,0,57,180,6,0,58,180,6,0,59,180,6,0,85,-24,32,0,93,156,18,0],
    walka: [24,0,66,0,25,0,66,0,26,72,48,-43,27,72,48,-43,28,107,19,-44,29,107,19,-44,30,140,-6,-28,31,140,-6,-28,32,180,-16,0,33,180,-16,0,10,46,75,-78,11,-46,75,78,22,80,-2,-58,23,146,25,-70,34,159,-35,18,35,-159,-35,-18,36,0,52,0,37,0,55,0,38,0,58,0,39,0,56,0,40,102,22,-30,41,103,22,-32,42,104,21,-36,43,103,21,-34,44,180,-2,0,45,180,-5,0,46,180,-8,0,47,180,-6,0,48,0,41,0,49,0,41,0,50,0,41,0,51,0,41,0,52,97,24,-17,53,97,24,-17,54,97,24,-17,55,97,24,-17,56,180,9,0,57,180,9,0,58,180,9,0,59,180,9,0,79,94,25,-9,84,46,27,-2,85,43,19,6,86,41,11,14,87,40,4,19,88,40,-2,25,89,40,-8,29,90,41,-12,33,91,42,-17,38,92,44,-23,43,93,53,-28,47,94,64,-34,51,95,76,-40,56],
  };
  function osieWidoku(az, el) {                          // przód, prawo i góra głowy w układzie ekranu [x, y w dół, do kamery]
    const D = Math.PI / 180, a = Math.sin(az * D), b = Math.cos(az * D), s = Math.sin(el * D), c = Math.cos(el * D);
    return [[-a, b * s, b * c], [-b, -a * s, -a * c], [0, -c, s]];
  }
  const ulozenia = new Map();
  // Najbliższy widok dla pola: [numer w WIDOKI, obrót, odbicie] albo null (głowa prosto). poz 0: plansza „Głowy”, tylko
  // pierwszych pięć; 1: plansza „Głowa”; 2: także martwe.
  function ulozenie(plansza, pole, poz) {
    const kl = plansza + pole + poz; if (ulozenia.has(kl)) return ulozenia.get(kl);
    const t = GLOWY_POZ[plansza] || []; let n = 0, naj = null; while (n < t.length && t[n] !== pole) n += 4;
    if (n < t.length) {
      const r = t[n + 3] * Math.PI / 180, cr = Math.cos(r), sr = Math.sin(r), T = osieWidoku(t[n + 1], t[n + 2]).map(([x, y, z]) => [x * cr - y * sr, x * sr + y * cr, z]); let m = -9;
      for (let i = 0; i < (poz ? WIDOKI.length : 5); i++) for (const odb of [false, true]) {
        if (WIDOKI[i][2] && !(poz === 2 && WIDOKI[i][2] === 'martwy')) continue;
        const C = osieWidoku(odb ? -WIDOKI[i][0] : WIDOKI[i][0], WIDOKI[i][1]); let a = 0, b = 0, c = 0;
        for (let k = 0; k < 3; k++) { a += T[k][0] * C[k][0] + T[k][1] * C[k][1]; b += T[k][1] * C[k][0] - T[k][0] * C[k][1]; c += T[k][2] * C[k][2]; }
        const oc = Math.hypot(a, b) + c - (WIDOKI[i][1] > 60 ? 0.2 : 0) - (WIDOKI[i][0] === 135 ? 0.1 : 0);      // w razie wątpliwości widok z twarzą, nie czubek ani tył
        if (oc > m + 1e-6) { m = oc; naj = [i, Math.atan2(b, a), odb]; }
      }
    }
    ulozenia.set(kl, naj); return naj;
  }

  const spis = {};                                       // nazwa → { wys, glowa, plansze: { ruch: { plik, g: [x, y, r, …] } } }
  const baza = (() => { const s = typeof document !== 'undefined' && document.currentScript?.src; return s ? new URL('../../assets/postacie/', s).href : null; })();
  let adres = baza;
  const obrazy = new Map();
  function obraz(nazwa, plansza) {
    const d = spis[nazwa]?.plansze?.[plansza]; if (!d) return null;
    if (d.img) return d.img;
    const kl = nazwa + '/' + plansza; let o = obrazy.get(kl);
    if (!o) { o = new Image(); o.src = new URL(d.plik || `${nazwa}/${plansza}.webp`, adres).href + (d.v ? `?v=${d.v}` : ''); obrazy.set(kl, o); }
    return o.complete && o.naturalWidth ? o : null;
  }
  function dodaj(wpisy) { for (const [n, w] of Object.entries(wpisy)) { spis[n] = { wys: 1, glowa: true, ...w }; for (const p of Object.keys(PLANSZE)) obrazy.delete(n + '/' + p); } }
  // Nazwa postaci to wpis ze spisu albo "góra+dół": dwa ubrania o wspólnych pozach, rysowane jedno na drugim.
  const czesci = (nazwa) => nazwa.split('+');
  const ma = (nazwa, plansza) => czesci(nazwa).every((n) => spis[n] && (!plansza || spis[n].plansze?.[plansza]));
  const gdziePoza = (nazwa, poza) => [POZY[poza], PODSTAWOWA[poza]].find((z) => z && ma(nazwa, z.p)) || null;      // pole z osobnej planszy, bez niej z „Podstawowej”
  const maPoze = (nazwa, poza) => !!gdziePoza(nazwa, poza);
  // Poza, którą ta postać naprawdę ma: proszona albo pierwsza zastępcza. Null: postać nie ma żadnej.
  function dobierz(nazwa, poza, byly = new Set()) {
    if (maPoze(nazwa, poza)) return poza;
    byly.add(poza);
    for (const z of POZY[poza]?.zamiast || []) { if (byly.has(z)) continue; const w = dobierz(nazwa, z, byly); if (w) return w; }
    return null;
  }

  // Kierunek: kąt na ekranie (rad): 0 w prawo, π/2 do kamery, −π/2 w głąb. Zwraca [rząd 0–4, czy odbić].
  function kierunek(kat) {
    const dx = Math.cos(kat), dy = Math.sin(kat), a = Math.atan2(Math.abs(dy), Math.abs(dx));
    return [a > 1.178 ? (dy > 0 ? 0 : 4) : a > 0.393 ? (dy > 0 ? 1 : 3) : 2, dx > 0.01];
  }
  // Numer klatki: chód z fazy kroku (pełny cykl 2π), reszta z czasu t (s). ziarno rozsuwa ludzi w fazie.
  function numer(z, o) {
    if (o.klatka !== undefined) return Math.min(z.n - 1, o.klatka);
    if (o.faza !== undefined && z.marsz) return Math.floor((((o.faza / (2 * Math.PI)) % 1) + 1) % 1 * z.n) % z.n;
    if (!z.tempo) return 0;
    const k = ((o.t || 0) + (z.raz ? 0 : (o.ziarno || 0) * 1.37)) * z.tempo;
    return z.raz ? Math.max(0, Math.min(z.n - 1, Math.floor(k))) : Math.floor(((k % z.n) + z.n) % z.n);
  }
  function pole(z, kat, o = {}) {                        // z: wiersz POZY albo PODSTAWOWA → [kolumna, rząd, odbicie, kierunek 0–4]
    const i = numer(z, o), [k5, lewo] = kierunek(kat);
    if (z.kier === 1) return [(z.kol || 0) + i, z.rz, lewo && !!z.odbij, 0];
    const k = z.kier === 3 ? KIER3[k5] : k5, odb = lewo && (z.kier === 3 ? k === 1 : k5 >= 1 && k5 <= 3);
    return z.rzedami ? [(z.kol || 0) + i, z.rz + k, odb, k5] : [(z.kol || 0) + k * (z.krok || z.n) + i, z.rz, odb, z.kier === 3 ? [0, 2, 4][k] : k5];
  }

  function cien(g, w) { g.fillStyle = 'rgba(8,10,8,.32)'; g.beginPath(); g.ellipse(0, 0, w, w * 0.38, 0, 0, 7); g.fill(); }
  // Rysuje postać. (x, y): stopy na ekranie, h: wysokość stojącego człowieka w px ekranu. o: { poza, kat, faza, t, ziarno,
  // klatka, glowa (nazwa planszy głów), wariant (wiersz głów), mowi, dokladnie (bez póz zastępczych), bezCienia }.
  // Zwraca false, gdy postaci albo pozy nie ma lub obraz się jeszcze wczytuje: wołający rysuje wtedy po swojemu.
  function rysuj(g, x, y, h, nazwa, o) {
    const cz = czesci(nazwa), w = spis[cz[0]]; if (!w) return false;
    const poza = o.dokladnie ? (maPoze(nazwa, o.poza) ? o.poza : null) : dobierz(nazwa, o.poza); if (!poza) return false;
    const z = gdziePoza(nazwa, poza), pl = z.p, obr = cz.map((n) => obraz(n, pl)).reverse(); if (obr.includes(null)) return false;      // od dołu: spodnie, potem góra
    const [kol, rz, odb, k5] = pole(z, o.kat ?? Math.PI / 2, o), P = 128, s = h * (w.wys || 1) / WYS;
    const gl = !w.glowa && w.plansze[pl].g, n = (rz * 12 + kol) * 3;
    g.save(); g.translate(x, y); if (!o.bezCienia) cien(g, h * 0.2);
    if (odb) g.scale(-1, 1);
    g.scale(s, s);
    const glowa = () => {
      if (!gl || !gl[n + 2]) return;
      const gn = o.glowa || 'glowy_ludzie', gj = obraz(gn, 'glowa'), gi = gj || obraz(gn, 'glowy'); if (!gi) return;      // gj: plansza jednej osoby
      const q = gl[n + 2] / GLOWA, os = (o.wariant || 0) % 8, u = ulozenie(pl, rz * 12 + kol, !gj ? 0 : /^ginie/.test(poza) ? 2 : 1), czas = (o.t || 0) + (o.ziarno || 0) * 3;
      const mowi = o.mowi && Math.sin((o.t || 0) * 11 + (o.ziarno || 0)) > 0, mruga = !mowi && czas % 4.3 < 0.13;
      let i = u ? u[0] : k5; g.save(); g.translate(gl[n] - SRODEK, gl[n + 1] - STOPY); g.scale(q, q);
      if (u) { g.rotate(u[1]); if (u[2]) g.scale(-1, 1); }                 // leży, klęczy, pada: najbliższe ustawienie obrócone wokół środka czaszki
      if (gj) { i = (mowi && MOWI[i]) || (mruga && MRUGA[i]) || i; g.drawImage(gj, (i % 12) * P, Math.floor(i / 12) * P, P, P, -64, -60, P, P); }
      else g.drawImage(gi, (mowi && !u ? i + 5 : mruga && i === 0 ? 10 : i) * P, os * P, P, P, -64, -60, P, P);
      g.restore();
    };
    if (k5 >= 3) glowa();                                // tyłem: kołnierz i kaptur zasłaniają kark
    for (const img of obr) g.drawImage(img, kol * P, rz * P, P, P, -SRODEK, -STOPY, P, P);
    if (k5 < 3) glowa();
    g.restore();
    return true;
  }
  // Śmigacz: (x, y) punkt na ziemi pod maszyną, h: wysokość stojącego człowieka w px, unos: wysokość lotu w px ekranu.
  function rysujPojazd(g, x, y, h, nazwa, o) {
    const img = obraz(nazwa, 'pojazd'); if (!img) return false;
    let nr, odb = false;
    if (o.stan === 'zsiada' || o.stan === 'wybuch') { nr = SMIGACZ[o.stan] + Math.min(2, Math.max(0, Math.floor(o.klatka || 0))); odb = Math.cos(o.kat) > 0.01; }
    else {
      let a = o.kat - Math.PI / 2; a = Math.atan2(Math.sin(a), Math.cos(a));                  // 0: do kamery, dodatnie: w lewo
      nr = Math.round(Math.abs(a) / (Math.PI / 8)); odb = a < 0 && nr > 0 && nr < 8; nr += o.jezdziec ? SMIGACZ.jazda : SMIGACZ.pusty;
    }
    const s = h * (spis[nazwa].wys || 1) / WYS;
    g.save(); g.translate(x, y); if (!o.bezCienia) cien(g, h * 0.75);
    g.translate(0, -(o.unos || 0)); if (odb) g.scale(-1, 1); if (o.przechyl) g.rotate(o.przechyl);
    g.scale(s, s); g.drawImage(img, (nr % 6) * 256, Math.floor(nr / 6) * 256, 256, 256, -POJAZD.srodek, -POJAZD.stopy, 256, 256);
    g.restore();
    return true;
  }
  // Zestaw ubrań dla człowieka: "góra+dół" wybrane stałym ziarnem. plec: 'm' | 'k', dla: rola ('' zwykły gość). Gdy są już
  // narysowane ubrania, szkice z manekina wypadają. Z tych samych kilku plansz powstaje góry × doły różnych ludzi.
  function zestaw(ziarno, plec, dla = '', szkice = true) {
    const wez = (warstwa) => { const l = Object.keys(spis).filter((n) => { const s = spis[n]; return s.warstwa === warstwa && (s.plec || plec) === plec && (s.dla || '') === dla; }).sort(), got = l.filter((n) => !spis[n].szkic); return got.length ? got : szkice ? l : []; };
    const g = wez('gora'), dol = wez('dol');
    for (let i = 0; i < g.length; i++) {                 // dół musi mieć choć jedną planszę wspólną z górą
      const gora = g[(ziarno + i) % g.length], d = dol.filter((n) => Object.keys(spis[n].plansze).some((p) => spis[gora].plansze[p]));
      if (d.length) return gora + '+' + d[Math.floor(ziarno / g.length) % d.length];
    }
    return null;
  }
  // Postacie w jednym kawałku (własna głowa, cały strój) dla danej roli i płci, w stałej kolejności.
  const calosci = (dla, plec) => Object.keys(spis).filter((n) => { const s = spis[n]; return !s.warstwa && s.dla === dla && (s.plec || plec) === plec; }).sort();
  return { PLANSZE, POZY, WIDOKI, uklad, SMIGACZ, WYS, STOPY, SRODEK, KULA, GLOWA, POJAZD, spis, dodaj, ma, maPoze, dobierz, kierunek, pole, obraz, rysuj, rysujPojazd, zestaw, calosci,
    ustawAdres: (a) => { adres = a; }, adres: () => adres };
})();
