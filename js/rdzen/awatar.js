// Awatar gracza: postać z kreatora (karta.awatar, api/kreator.php) jako nieruchomy obrazek do karty postaci i panelu MG.
// Rysuje ją ten sam kod co w kreatorze, raz na wygląd: potem zostaje gotowy obraz, a wątek i WebGL są zwalniane.
// Kto nie ma awatara, zachowuje dotychczasowy znak (litera albo zarys), więc wstawAwatar() nic wtedy nie zmienia.

const W = 520, H = 720, STOPY = 690, WZROST = 620;       // obraz całej postaci w px
const gotowe = new Map();                                // wygląd → Promise z płótnem albo null
let kolej = Promise.resolve();                           // plynny.js ma jedną scenę, więc postacie rysują się po kolei
const czekaj = (ms) => new Promise((r) => setTimeout(r, ms));

async function narysuj(a) {
  await import('./postacie.js');
  if (!Object.keys(globalThis.POSTACIE.spis).length) await import('../../assets/postacie/spis.js');
  globalThis.POSTACIE.ustawAdres(new URL('../../assets/postacie/', import.meta.url).href);      // panel MG leży w gm/, więc adres nie może zależeć od strony
  const P = globalThis.POSTACIE, stroj = a.caly || `${a.gora}+${a.dol}`, [glowa, wariant] = String(a.glowa || '').split(':');
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), o = { glowa, wariant: Number(wariant || 0), skora: P.spis[glowa]?.skora && a.skora ? a.skora : undefined };
  cv.width = W; cv.height = H; g.imageSmoothingQuality = 'high';
  const plynny = await import('../../kreator/plynny.js');
  const model = !a.caly && await plynny.start(() => {}) && plynny.umie(stroj);
  try {
    for (const koniec = performance.now() + 15000; performance.now() < koniec; await czekaj(80)) {      // plansze i siatki dochodzą z sieci i z wątku
      const maGlowe = P.spis[a.caly]?.glowa || P.spis[glowa]?.modelGlowy || P.obraz(glowa, 'glowa') || P.obraz(glowa, 'glowy'); if (!maGlowe) continue;
      if (model) { if (!plynny.gotowy(stroj) || !plynny.glowaGotowa(o)) continue; plynny.rysuj(g, W / 2, STOPY, WZROST, stroj, { ...o, z: plynny.ruchPozy({}, 'stoi', 0, 0), kat: Math.PI * 0.75, t: 1 }); return cv; }
      if (!stroj.split('+').every((n) => P.spis[n])) return null;                                        // strój tylko z modelu, a WebGL 2 nie ma
      if (P.rysuj(g, W / 2, STOPY, WZROST, stroj, { ...o, poza: 'stoi', kat: Math.PI * 0.5, t: 1, klatka: 0, bezCienia: true })) { cv.kadr = 400; return cv; }      // plansze mają mało pikseli, więc portret bierze szerszy kadr
    }
    return null;
  } finally { if (!a.caly) plynny.zamknij(); }
}

export function awatar(a) {
  if (!a || !(a.caly || (a.glowa && a.gora && a.dol))) return Promise.resolve(null);
  const k = [a.glowa, a.gora, a.dol, a.caly, a.skora].join();
  if (!gotowe.has(k)) { const p = kolej.then(() => narysuj(a)).catch((b) => { console.warn('Awatar:', b.message); return null; }); kolej = p; gotowe.set(k, p); p.then((cv) => { if (!cv) gotowe.delete(k); }); }
  return gotowe.get(k);
}

// Podmienia zawartość elementu na awatar: popiersie (domyślnie) albo cała postać. Element musi mieć swój rozmiar z CSS.
export async function wstawAwatar(el, a, cala = false) {
  const zr = el && await awatar(a); if (!zr) return false;
  el.classList.add('z-awatarem');                        // najpierw klasa: CSS daje wtedy docelowy rozmiar
  const r = el.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.max(48, Math.round((r.width || 120) * d)), h = Math.max(48, Math.round((r.height || 150) * d));
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = w; cv.height = h; cv.className = 'awatar'; g.imageSmoothingQuality = 'high';
  const sh = cala ? H : zr.kadr || 230, sw = Math.min(W, sh * w / h), sy = cala ? 0 : 52, dh = sw * h / w;               // popiersie: głowa i ramiona
  g.drawImage(zr, (W - sw) / 2, sy, sw, Math.min(dh, H - sy), 0, 0, w, h * Math.min(dh, H - sy) / dh);
  el.replaceChildren(cv);
  return true;
}
