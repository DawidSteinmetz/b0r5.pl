'use strict';
// Lot okrętu nad współrzędne planety (narzedzia/planety/MECHANIKA.md 31): gdzie okręt jest w chwili t i dokąd zwraca dziób.
// Te same wzory ma api/lot_nad.php (nad_stan): zmiany rób w obu miejscach. Wspólne dla kuli w prototypie, okna i mapy.
//
// Plik działa jako zwykły skrypt (prototyp) i jako import (scena, mapa). Wszystko jest w globalThis.LotNad.
//
// nad (z serwera): od, obrot, lot, powrot (s) · szer0, dl0 → szer1, dl1 (°) · rel0: kurs − kąt orbity na początku (°)
//   nos: dziób na początku [ku planecie, na wschód, na północ] · kurs: czy lot steruje kursem okrętu · cykl: obrót i obieg planety
// Tor jest liczony względem obracającej się powierzchni, więc cel nie ucieka, a po locie okręt zostaje nad punktem.

(() => {
  const RAD = Math.PI / 180;
  const il = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const suma = (a, x, b, y) => [a[0] * x + b[0] * y, a[1] * x + b[1] * y, a[2] * x + b[2] * y];
  const ogr = (x) => Math.max(-1, Math.min(1, x));
  const kat360 = (k) => ((k % 360) + 360) % 360;
  const gladko = (f) => { const x = Math.max(0, Math.min(1, f)); return x * x * (3 - 2 * x); };
  const kula = (szer, dl) => [Math.cos(szer * RAD) * Math.cos(dl * RAD), Math.cos(szer * RAD) * Math.sin(dl * RAD), Math.sin(szer * RAD)];
  const wschod = (dl) => [-Math.sin(dl * RAD), Math.cos(dl * RAD), 0];
  const polnoc = (szer, dl) => [-Math.sin(szer * RAD) * Math.cos(dl * RAD), -Math.sin(szer * RAD) * Math.sin(dl * RAD), Math.cos(szer * RAD)];

  // Najkrótszy łuk na kuli: punkt startu, styczna na starcie i długość w radianach. Punkt po drugiej stronie: łuk na wschód.
  function luk(szer0, dl0, szer1, dl1) {
    const p0 = kula(szer0, dl0), p1 = kula(szer1, dl1), c = il(p0, p1), t = suma(p1, 1, p0, -c), d = Math.sqrt(il(t, t));
    return { p0, t0: d < 1e-6 ? wschod(dl0) : suma(t, 1 / d, t, 0), sigma: Math.atan2(d, c) };
  }
  // Miejsce po przebyciu kąta s: szerokość, długość i dziób [0, na wschód, na północ].
  function naLuku(l, s) {
    const p = suma(l.p0, Math.cos(s), l.t0, Math.sin(s)), t = suma(l.p0, -Math.sin(s), l.t0, Math.cos(s));
    const szer = Math.asin(ogr(p[2])) / RAD, dl = Math.atan2(p[1], p[0]) / RAD;
    const e = il(t, wschod(dl)), n = il(t, polnoc(szer, dl)), d = Math.hypot(e, n) || 1;
    return { szer, dl, nos: [0, e / d, n / d] };
  }
  // Obrót dziobu najkrótszą drogą. Zwrot o 180° prowadzi przez kierunek ku planecie.
  function obrocDziob(a, b, f) {
    const kat = Math.acos(ogr(il(a, b)));
    if (kat < 1e-6) return b;
    if (kat > Math.PI - 0.01) return f < 0.5 ? obrocDziob(a, [1, 0, 0], 2 * f) : obrocDziob([1, 0, 0], b, 2 * f - 1);
    return suma(a, Math.sin((1 - f) * kat) / Math.sin(kat), b, Math.sin(f * kat) / Math.sin(kat));
  }
  function roznicaKursu(od, cel) {
    let r = kat360(cel - od); if (r > 180) r -= 360;
    return Math.abs(r) > 179.99 ? (kat360(od) < 180 ? 180 : -180) : r;
  }
  // Kierunek na mapie, w którym leży długość dl (atm_kierunek w api/atmosfera.php).
  function kierunek(c, dl, t) {
    const dni = (t - c.epoka) / 86400;
    return kat360(c.faza_orbity + 360 * dni / c.rok_dni + 180 + c.faza_obrotu + 360 * dni * 24 / c.doba_h + dl);
  }

  // faza: obrot, lot, powrot albo nad (okręt trzyma się nad punktem). doKonca: ile sekund zostało całego manewru.
  function stan(nad, t) {
    const t1 = nad.od + nad.obrot, t2 = t1 + nad.lot, t3 = t2 + nad.powrot, l = luk(nad.szer0, nad.dl0, nad.szer1, nad.dl1);
    const start = naLuku(l, 0), bok = start.nos[1] >= -1e-9 ? 90 : 270;
    let szer = nad.szer1, dl = nad.dl1, nos, rel, faza;
    if (nad.lot > 0 && t < t1) {
      const f = gladko((t - nad.od) / Math.max(1, nad.obrot));
      faza = 'obrot'; szer = nad.szer0; dl = nad.dl0;
      nos = obrocDziob(nad.nos, start.nos, f); rel = nad.rel0 + roznicaKursu(nad.rel0, bok) * f;
    } else if (nad.lot > 0 && t < t2) {
      const m = naLuku(l, l.sigma * gladko((t - t1) / nad.lot));
      faza = 'lot'; szer = m.szer; dl = m.dl; nos = m.nos; rel = bok;
    } else {
      const f = t < t3 ? gladko((t - t2) / nad.powrot) : 1, rel2 = nad.lot > 0 ? bok : nad.rel0;
      faza = t < t3 ? 'powrot' : 'nad';
      nos = obrocDziob(nad.lot > 0 ? naLuku(l, l.sigma).nos : nad.nos, [1, 0, 0], f); rel = rel2 + roznicaKursu(rel2, 180) * f;
    }
    const orbita = kierunek(nad.cykl, dl, t);
    return { szer, dl, nos, orbita, rel: kat360(rel), kurs: kat360(orbita + rel), faza, doKonca: Math.max(0, t3 - t) };
  }

  // Punkty łuku [szerokość, długość] od ułamka drogi `od` do celu (do narysowania trasy).
  function trasa(nad, od = 0, ile = 48) {
    const l = luk(nad.szer0, nad.dl0, nad.szer1, nad.dl1);
    return Array.from({ length: ile + 1 }, (_, i) => { const m = naLuku(l, l.sigma * (od + (1 - od) * i / ile)); return [m.szer, m.dl]; });
  }
  const przebyte = (nad, t) => (nad.lot > 0 ? gladko((t - nad.od - nad.obrot) / nad.lot) : 1);

  globalThis.LotNad = { stan, trasa, przebyte };
})();
