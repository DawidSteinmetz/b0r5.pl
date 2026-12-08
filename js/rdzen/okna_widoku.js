// Okna w widokach z obrazu (np. kwartał obserwacyjny Nar Shaddaa, WIDOKI_MIEJSC w scena.js). Okna nie są nigdzie
// spisane ręcznie: przy pierwszym wczytaniu obrazu szukamy w nim świecących szyb (jasne, żółtawe piksele łączone
// w plamy), robimy z obrazu dwie warstwy — „baza” ze wszystkimi oknami zgaszonymi na czarno i „światła” z oryginalnymi
// kolorami okien — i co pewien czas składamy widok: zapalone okna według tego samego harmonogramu co w pionowym
// mieście (szablonOkna / jasnoscOkna z okna_miasta.js). Czerwone niebo obrazu (#ff0000) staje się przezroczyste,
// bo niebo rysuje scena. Ta sama szyba na obrazie dziennym i nocnym ma to samo ziarno (środek plamy, siatka 6 px),
// więc dzień i noc zgadzają się ze sobą.
import { szablonOkna, jasnoscOkna } from './okna_miasta.js';

const SIATKA = 6;        // px: ziarno okna = środek plamy zaokrąglony do siatki
const DUZA = 40;         // px: plama szersza / wyższa dzielona jest na kafle (sklejone okna całej fasady)
const KAFEL = 10;
const przygotowane = new WeakMap();

// Czy piksel to świecąca szyba: żółtawy w stosunku do swojej jasności (ściany są szare albo ciemne) albo prawie
// biały. Progi dobrane na obrazach kwartału (narzędzie testowe: ten sam algorytm w C#, podgląd zgaszonych okien):
// noc — ściany ciemne, więc łapiemy też słabe szyby; dzień — ściany jasne i ciepłe, więc szyba musi być wyraźniej żółta.
function swieci(r, g, b, noc) {
  const jas = (r + g) / 2, zolc = jas - b;
  return noc ? (jas > 105 && zolc > 0.2 * jas) || (jas > 190 && zolc > 10)
    : (jas > 115 && zolc > 0.25 * jas) || (jas > 215 && zolc > 15);
}

// Warstwy i lista okien dla obrazu (liczone raz na obraz). `ziarno` rozróżnia widoki; `noc` — obraz nocny.
export function przygotujOknaWidoku(img, ziarno = 21, noc = true) {
  if (przygotowane.has(img)) return przygotowane.get(img);
  const W = img.naturalWidth, H = img.naturalHeight, N = W * H;
  const plotno = () => Object.assign(document.createElement('canvas'), { width: W, height: H });
  const swiatla = plotno(), gs = swiatla.getContext('2d', { willReadFrequently: true });
  gs.drawImage(img, 0, 0);
  const obraz = gs.getImageData(0, 0, W, H), d = obraz.data;
  const maska = new Uint8Array(N);
  for (let i = 0, p = 0; i < N; i++, p += 4) {
    const r = d[p], g = d[p + 1], b = d[p + 2];
    // Czerwone niebo (i czerwonawe brzegi przy horyzoncie) → przezroczyste.
    const czerw = r - Math.max(g, b);
    if (czerw > 90) { d[p + 3] = 0; continue; }
    if (czerw > 30 && r > 90) { d[p + 3] = Math.round(255 * (90 - czerw) / 60); d[p] = Math.max(g, b); }
    if (swieci(r, g, b, noc)) maska[i] = 1;
  }
  gs.putImageData(obraz, 0, 0);

  // Plamy (sąsiedztwo 4-kierunkowe).
  const etykieta = new Int32Array(N), stos = new Int32Array(N), plamy = [];
  for (let i = 0; i < N; i++) {
    if (!maska[i] || etykieta[i]) continue;
    const nr = plamy.length + 1;
    let n = 0, x0 = W, y0 = H, x1 = 0, y1 = 0, sx = 0, sy = 0, ile = 0;
    stos[n++] = i; etykieta[i] = nr;
    while (n) {
      const k = stos[--n], x = k % W, y = (k - x) / W;
      ile++; sx += x; sy += y;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && maska[k - 1] && !etykieta[k - 1]) { etykieta[k - 1] = nr; stos[n++] = k - 1; }
      if (x < W - 1 && maska[k + 1] && !etykieta[k + 1]) { etykieta[k + 1] = nr; stos[n++] = k + 1; }
      if (y > 0 && maska[k - W] && !etykieta[k - W]) { etykieta[k - W] = nr; stos[n++] = k - W; }
      if (y < H - 1 && maska[k + W] && !etykieta[k + W]) { etykieta[k + W] = nr; stos[n++] = k + W; }
    }
    plamy.push({ x0, y0, x1, y1, cx: sx / ile, cy: sy / ile, ile });
  }

  // Okna: małe plamy w całości, duże podzielone na kafle; szablon dnia z ziarna (środek okna na siatce).
  const okna = [];
  const dodaj = (x0, y0, x1, y1, cx, cy) => {
    const szablon = szablonOkna(ziarno, Math.round(cx / SIATKA), Math.round(cy / SIATKA));
    if (!szablon) return; // to okno zawsze zostaje ciemne (pustostan, zasłony na stałe)
    // +1 px wokół: poświata szyby gaśnie razem z oknem.
    const x = Math.max(0, x0 - 1), y = Math.max(0, y0 - 1);
    okna.push({ ...szablon, x, y, w: Math.min(W, x1 + 2) - x, h: Math.min(H, y1 + 2) - y,
      ziarno: (ziarno * 4096 + Math.round(cy / SIATKA)) * 4096 + Math.round(cx / SIATKA) });
  };
  for (const p of plamy) {
    if (p.ile < 3) continue; // pojedyncze iskry zostają, jakie są
    if (p.x1 - p.x0 < DUZA && p.y1 - p.y0 < DUZA) { dodaj(p.x0, p.y0, p.x1, p.y1, p.cx, p.cy); continue; }
    for (let ky = p.y0; ky <= p.y1; ky += KAFEL) {
      for (let kx = p.x0; kx <= p.x1; kx += KAFEL) {
        dodaj(kx, ky, Math.min(p.x1, kx + KAFEL - 1), Math.min(p.y1, ky + KAFEL - 1), kx + KAFEL / 2, ky + KAFEL / 2);
      }
    }
  }

  // Baza: szyby (i ich poświata 1 px wokół) zgaszone na czarno.
  const baza = plotno(), gb = baza.getContext('2d');
  const ciemne = new ImageData(new Uint8ClampedArray(d), W, H), c = ciemne.data;
  for (let i = 0; i < N; i++) {
    if (!maska[i] || (plamy[etykieta[i] - 1]?.ile ?? 0) < 3) continue;
    const zgas = (k, sila) => { const p = k * 4; c[p] *= 1 - sila; c[p + 1] *= 1 - sila; c[p + 2] *= 1 - sila; };
    zgas(i, 0.94);
    const x = i % W;
    if (x > 0 && !maska[i - 1]) zgas(i - 1, 0.5);
    if (x < W - 1 && !maska[i + 1]) zgas(i + 1, 0.5);
    if (i >= W && !maska[i - W]) zgas(i - W, 0.5);
    if (i + W < N && !maska[i + W]) zgas(i + W, 0.5);
  }
  gb.putImageData(ciemne, 0, 0);

  const wynik = { baza, swiatla, okna, W, H, sklad: plotno(), czas: -1e9 };
  przygotowane.set(img, wynik);
  return wynik;
}

// Widok ze światłami w oknach na godzinę `godz` (godziny lokalne liczone ciągle, jak w okna_miasta.js).
// `sila` 0…1 przyciemnia zapalone okna za dnia; `noc` — obraz nocny (inne progi wykrywania szyb). Składane najwyżej
// co `coIle` ms (okna zmieniają się powoli).
export function widokZOknami(img, godz, sila = 1, t = performance.now(), noc = true, coIle = 500, ziarno = 21) {
  const p = przygotujOknaWidoku(img, ziarno, noc);
  if (t - p.czas < coIle) return p.sklad;
  const g = p.sklad.getContext('2d');
  g.globalAlpha = 1;
  g.clearRect(0, 0, p.W, p.H);
  g.drawImage(p.baza, 0, 0);
  for (const o of p.okna) {
    const j = jasnoscOkna(o, godz) * sila;
    if (j < 0.02) continue;
    g.globalAlpha = Math.min(1, j);
    g.drawImage(p.swiatla, o.x, o.y, o.w, o.h, o.x, o.y, o.w, o.h);
  }
  g.globalAlpha = 1;
  p.czas = t;
  return p.sklad;
}
