// Płynny bohater kreatora: ciało z modelu (js/rdzen/plynne.js), na nim malowana głowa z plansz. Ruch liczony jest na bieżąco, kierunek dowolny.
// Siatki liczy osobny wątek, najpierw dla wybranego stroju; dopóki ich nie ma (albo przeglądarka nie ma WebGL 2), kreator rysuje z plansz.
const P = globalThis.POSTACIE, PROMIEN = 7.9, W = 168, GORA = 128, DOL = 34;      // promień czaszki i zapas płótna przy wzroście 96
const rdzen = (n) => n.replace(/_(gora|dol)$/, '');
let M = null, S = null, cv = null, watek = null; const zamowione = new Set(), skory = new Map();

export async function start(gotowe) {                    // gotowe(): wołane, gdy dojdzie nowa siatka
  try {
    M = await import('../js/rdzen/plynne.js'); M.wczytajCzynnosci(P.ZAWODOWE); M.CZYNNOSCI.skok ||= { tempo: 2.8, kolej: [0, 1] }; M.CZYNNOSCI.skanuje ||= { tempo: 1, kolej: [0, 1, 2, 3] }; cv = document.createElement('canvas'); cv.width = 900; cv.height = 900; S = M.scena(cv);
    cv.addEventListener('webglcontextlost', () => { S = null; gotowe(); });
    watek = new Worker(new URL('../js/rdzen/plynne.js', import.meta.url), { type: 'module' }); watek.onmessage = ({ data }) => { S?.wstaw(data.n, data.m); gotowe(); };
  } catch (b) { S = null; console.warn('Płynne postacie niedostępne, zostają malowane:', b.message); }
  return !!S;
}
// Koniec rysowania (awatar w karcie postaci, js/rdzen/awatar.js): zwalnia wątek i WebGL, następny start() zaczyna od nowa.
export function zamknij() { watek?.terminate(); cv?.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(); watek = S = cv = null; zamowione.clear(); }
const para = (stroj) => { const [a, b] = stroj.split('+'); return b && M?.STROJE[rdzen(a)] && M.STROJE[rdzen(b)] ? [rdzen(a), rdzen(b)] : null; };
export const umie = (stroj) => !!(S && para(stroj));
// Czy strój można już narysować; brakujące siatki zamawia w wątku.
export function gotowy(stroj) {
  const p = S && para(stroj); if (!p) return false; const brak = S.czesci(...p).filter((n) => !S.gotowa(n)), nowe = brak.filter((n) => !zamowione.has(n));
  if (nowe.length) { nowe.forEach((n) => zamowione.add(n)); watek.postMessage(nowe); } return !brak.length;
}
// Barwa skóry z malowanej twarzy, dla strojów bez rękawic.
function skoraGlowy(o) {
  if (o.skora) return [1, 3, 5].map((i) => parseInt(o.skora.slice(i, i + 2), 16) / 255).concat(0.14);
  const kl = `${o.glowa}:${o.wariant || 0}`; if (skory.has(kl)) return skory.get(kl);
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d', { willReadFrequently: true }); if (!P.rysujGlowe(g, 32, 26, 24, o.glowa, { ...o, kat: Math.PI / 2, bezSzyi: true })) return null;
  const d = g.getImageData(24, 22, 16, 12).data, s = [0, 0, 0]; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { n++; for (let k = 0; k < 3; k++) s[k] += d[i + k]; }
  const w = n ? [...s.map((v) => v / n / 255), 0.14] : null; skory.set(kl, w); return w;
}
// Rysuje postać: (x, y) stopy, h: wysokość stojącego w px. o: { z: poza z ruchPozy, kat, glowa, wariant, skora, t, widokGlowy }.
export function rysuj(g, x, y, h, stroj, o) {
  const [gora, dol] = para(stroj), s = h / 96, w = Math.ceil(W * s), H = Math.ceil((GORA + DOL) * s), sy = Math.round(GORA * s); if (cv.width < w || cv.height < H) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, H); }
  const m = M.miejsceGlowy(o.z, o.kat, s), a = { z: o.z, kat: o.kat, skala: s, stopy: [w / 2, sy], gora, dol, bezGlowy: true, skora: skoraGlowy(o) }, X = Math.round(x - w / 2), Y = Math.round(y - sy), kopia = () => g.drawImage(cv, 0, 0, w, H, X, Y, w, H);
  const glowa = (bezSzyi) => {                           // malowana głowa ma 8 kierunków: przy obrocie nowy widok przenika się ze starym
    const v = o.widokGlowy || {}, zl = (k) => Math.atan2(Math.sin(k), Math.cos(k)), cel = Math.round(m.kat / (Math.PI / 4)) * Math.PI / 4;
    if (v.kat === undefined) v.kat = cel; else if (!bezSzyi && Math.abs(zl(m.kat - v.kat)) > 0.46) { v.byl = v.kat; v.od = o.t; v.kat = cel; }
    const q = v.byl === undefined ? 1 : Math.min(1, Math.max(0, (o.t - v.od) / 0.14)), je = (kat) => P.rysujGlowe(g, x + m.x, y + m.y, PROMIEN * s, o.glowa, { kat, obrot: m.przechyl, wariant: o.wariant, skora: o.skora, t: o.t, bezSzyi });
    if (q < 1) je(v.byl); else v.byl = undefined; g.save(); g.globalAlpha *= q; je(v.kat); g.restore();
  };
  glowa(false); S.postac([0, 0, w, H], a); kopia(); glowa(true); S.postac([0, 0, w, H], { ...a, przed: m.z + 4 }); kopia();      // na końcu ręce i broń, które są przed twarzą
}
// Poza na chwilę t z płynnym przejściem, gdy zmienia się czynność. st: pamięć jednej postaci.
export function ruchPozy(st, poza, czas, t) {
  if (st.poza !== poza) { st.z0 = st.z; st.od = t; st.poza = poza; }
  let z = M.ruch(poza, poza, czas); const q = (t - st.od) / 0.4; if (st.z0 && q < 1) z = M.przejscie(st.z0, z, q * q * (3 - 2 * q)); st.z = z; return z;
}
export const KROK_S = () => M.KROK_S;
