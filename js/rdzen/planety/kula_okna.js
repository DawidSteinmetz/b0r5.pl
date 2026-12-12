// Planeta z ziarna w oknie mostka (narzedzia/planety/MECHANIKA.md 29 i 30): ten sam teren i światło co na kuli w konsoli
// „Desant”. Teksturę liczy Worker. Z dalszych orbit tarczę rysuje z niej WebGL (kula_gl.js). Na bliskiej orbicie i bez
// WebGL robi to Worker, a scena dostaje gotowy obraz. Nowy obraz powstaje tylko, gdy coś się na nim zmieni (obrót albo
// światło o ułamek piksela, rozmiar, dokładniejsza tekstura), więc okno prawie nic nie kosztuje.

import { utworzKuleGl } from './kula_gl.js';

const N_MIN = 16, N_MAKS = 768;        // bok obrazu tarczy z Workera (px); większą tarczę scena powiększa
const DUZA = 3072, DUZA_OD = 640;      // dokładniejsza tekstura, tylko dla WebGL i tarczy od tylu pikseli
// Duża tekstura to ok. 25 MB w karcie i kilkadziesiąt sekund liczenia na tablecie: tylko przy co najmniej 4 GB pamięci.
// Przeglądarki, które jej nie podają (Safari, Firefox), traktujemy jak komputer.
const DUZA_WOLNO = (navigator.deviceMemory ?? 8) >= 4;

export function utworzKuleOkna() {
  let worker = null, klucz = '', wyglad0 = null, szer = 0;      // szer: szerokość gotowej tekstury w Workerze (0: jeszcze żadnej)
  let zepsuta = '';                                             // klucz planety, której nie udało się policzyć
  let obraz = null;                                             // z Workera: {plotno, x, y, n, lon, lat, lonS, szer}
  let wDrodze = false;
  let kulaGl;                                                   // undefined: jeszcze nie potrzebna, null: nie ma jej albo zawiodła
  let chmury = null;                                            // chmury bieżącej planety (P.chmury z Workera)
  let szerGl = 0, duzaProszona = false;                         // szerokość ostatniej tekstury zamówionej dla WebGL

  function bezGl(powod) {
    console.error('Planeta w oknie, WebGL:', powod);
    kulaGl?.zapomnij(); kulaGl = null;
  }
  function naGl(co) { try { return co(); } catch (e) { bezGl(e); return null; } }
  const odNowaGl = () => { szerGl = 0; duzaProszona = false; };

  function awaria(tresc) {
    console.error('Planeta w oknie:', tresc);
    zepsuta = klucz; worker?.terminate(); worker = null; obraz = null; wDrodze = false; szer = 0;
  }
  function odbierz(m) {
    if (m.klucz !== klucz) return;                              // spóźniona odpowiedź dla poprzedniej planety
    if (m.typ === 'blad') { awaria(m.tresc); return; }
    if (m.typ === 'tekstura') { szer = m.szer; return; }
    if (m.typ === 'dane') { if (kulaGl && m.szer >= szerGl) naGl(() => { szerGl = m.szer; chmury = m.chmury; kulaGl.wgraj(m.szer, m.px, m.barwa); }); return; }
    wDrodze = false;
    if (!obraz || obraz.n !== m.n) { const c = document.createElement('canvas'); c.width = c.height = m.n; obraz = { plotno: c, x: 0, y: 0 }; }
    Object.assign(obraz, { n: m.n, lon: m.lon, lat: m.lat, lonS: m.lonS, szer: m.szer });
    obraz.plotno.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(m.px), m.n, m.n), 0, 0);
  }
  function nowaPlaneta(wyglad, k) {
    klucz = k; szer = 0; obraz = null; wDrodze = false;
    odNowaGl();
    if (kulaGl) naGl(() => kulaGl.zapomnij());
    if (zepsuta === klucz) return;
    try {
      if (!worker) {
        const w = worker = new Worker(new URL('./tekstura_worker.js', import.meta.url));
        w.onmessage = (e) => { if (w === worker) odbierz(e.data); };
        w.onerror = (e) => { if (w === worker) awaria(e.message || 'Worker nie wystartował'); };
      }
      worker.postMessage({ typ: 'planeta', klucz, wyglad });
    } catch (e) { awaria(e.message); }
  }
  const roznica = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

  // Tarcza z WebGL albo null, gdy nie ma WebGL lub tekstura jeszcze nie jest w karcie.
  function zGl(srednicaPx, lon, lonS, lat, czas) {
    if (kulaGl === undefined) kulaGl = naGl(() => utworzKuleGl(odNowaGl));
    if (!kulaGl?.dziala) return null;
    if (szer > szerGl) { szerGl = szer; worker.postMessage({ typ: 'dane', klucz }); }
    if (DUZA_WOLNO && !duzaProszona && szer && srednicaPx > DUZA_OD && kulaGl.maksSzer >= DUZA) { duzaProszona = true; worker.postMessage({ typ: 'duza', klucz }); }
    return naGl(() => {
      if (!kulaGl.krok()) { bezGl('karta nie przyjęła tekstury'); return null; }
      return kulaGl.szer ? kulaGl.rysuj(srednicaPx, lon, lonS, lat, chmury, czas) : null;
    });
  }

  return {
    // Obraz tarczy dla planety `wyglad` (api/planety_mg.php, planeta_wyglad_okna) o średnicy `srednicaPx` pikseli ekranu:
    // wycinek płótna {plotno, x, y, n}. lon i szerokosc: miejsce pod okrętem, lonS: długość, nad którą stoi słońce (stopnie).
    // czas: czas świata (s), z niego wynika ruch chmur (tylko WebGL).
    // gl: wolno użyć WebGL. null: jeszcze się liczy, false: nie da się policzyć, więc scena rysuje planetę po staremu.
    daj(wyglad, srednicaPx, lonStopnie, lonSStopnie, gl = false, szerokosc = 0, czas = 0) {
      if (wyglad !== wyglad0) {                                 // nowy obiekt po każdej odpowiedzi serwera, zwykle z tą samą treścią
        wyglad0 = wyglad;
        const k = JSON.stringify(wyglad);
        if (k !== klucz) nowaPlaneta(wyglad, k);
      }
      if (zepsuta === klucz) return false;
      const lon = lonStopnie * Math.PI / 180, lonS = lonSStopnie * Math.PI / 180, lat = szerokosc * Math.PI / 180;
      const tarcza = gl ? zGl(srednicaPx, lon, lonS, lat, czas) : null;
      if (tarcza) return tarcza;
      if (gl && kulaGl?.dziala) return obraz;                   // tekstura jest w drodze do karty: bez dodatkowej pracy Workera
      const n = Math.min(N_MAKS, Math.max(N_MIN, 2 ** Math.ceil(Math.log2(Math.max(1, srednicaPx)))));
      const prog = 1 / n;                                       // pół piksela na środku tarczy (promień n / 2)
      if (szer && !wDrodze && (!obraz || obraz.n !== n || obraz.szer !== szer || roznica(obraz.lon, lon) > prog || Math.abs(obraz.lat - lat) > prog || roznica(obraz.lonS, lonS) > prog)) {
        wDrodze = true;
        worker.postMessage({ typ: 'kula', klucz, n, lon, lat, lonS });
      }
      return obraz;
    },
  };
}
