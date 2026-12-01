// Planeta z ziarna w oknie mostka (narzedzia/planety/MECHANIKA.md 29): ten sam teren i światło co na kuli w konsoli
// „Desant”. Liczy je Worker, scena dostaje gotowy obraz tarczy. Nowy obraz powstaje tylko, gdy coś się na nim zmieni
// (obrót albo światło o pół piksela, rozmiar, dokładniejsza tekstura), więc okno prawie nic nie kosztuje.

const N_MIN = 16, N_MAKS = 768;        // bok obrazu tarczy (px); większą tarczę scena powiększa

export function utworzKuleOkna() {
  let worker = null, klucz = '', wyglad0 = null, szer = 0;      // szer: szerokość gotowej tekstury (0: jeszcze żadnej)
  let zepsuta = '';                                             // klucz planety, której nie udało się policzyć
  let obraz = null;                                             // {plotno, n, lon, lonS, szer}
  let wDrodze = false;

  function awaria(tresc) {
    console.error('Planeta w oknie:', tresc);
    zepsuta = klucz; worker?.terminate(); worker = null; obraz = null; wDrodze = false; szer = 0;
  }
  function odbierz(m) {
    if (m.klucz !== klucz) return;                              // spóźniona odpowiedź dla poprzedniej planety
    if (m.typ === 'blad') { awaria(m.tresc); return; }
    if (m.typ === 'tekstura') { szer = m.szer; return; }
    wDrodze = false;
    if (!obraz || obraz.n !== m.n) { const c = document.createElement('canvas'); c.width = c.height = m.n; obraz = { plotno: c }; }
    Object.assign(obraz, { n: m.n, lon: m.lon, lonS: m.lonS, szer: m.szer });
    obraz.plotno.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(m.px), m.n, m.n), 0, 0);
  }
  function nowaPlaneta(wyglad, k) {
    klucz = k; szer = 0; obraz = null; wDrodze = false;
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

  return {
    // Obraz tarczy (płótno) dla planety `wyglad` (api/planety_mg.php, planeta_wyglad_okna) o średnicy `srednicaPx` pikseli
    // ekranu. lon: długość pod okrętem, lonS: długość, nad którą stoi słońce (stopnie). null: jeszcze się liczy,
    // false: nie da się policzyć, więc scena rysuje planetę po staremu.
    daj(wyglad, srednicaPx, lonStopnie, lonSStopnie) {
      if (wyglad !== wyglad0) {                                 // nowy obiekt po każdej odpowiedzi serwera, zwykle z tą samą treścią
        wyglad0 = wyglad;
        const k = JSON.stringify(wyglad);
        if (k !== klucz) nowaPlaneta(wyglad, k);
      }
      if (zepsuta === klucz) return false;
      const lon = lonStopnie * Math.PI / 180, lonS = lonSStopnie * Math.PI / 180;
      const n = Math.min(N_MAKS, Math.max(N_MIN, 2 ** Math.ceil(Math.log2(Math.max(1, srednicaPx)))));
      const prog = 1 / n;                                       // pół piksela na środku tarczy (promień n / 2)
      if (szer && !wDrodze && (!obraz || obraz.n !== n || obraz.szer !== szer || roznica(obraz.lon, lon) > prog || roznica(obraz.lonS, lonS) > prog)) {
        wDrodze = true;
        worker.postMessage({ typ: 'kula', klucz, n, lon, lonS });
      }
      return obraz ? obraz.plotno : null;
    },
  };
}
