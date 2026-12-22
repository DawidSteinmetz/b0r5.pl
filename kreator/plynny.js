// Płynny bohater kreatora: ciało i głowa z modelu (js/rdzen/plynne.js). Głowa 3D powstaje sama z malowanej planszy (narzedzia/postacie/glowa3d.js),
// zanim policzy ją wątek, na ciele leży głowa malowana. Ruch liczony jest na bieżąco, kierunek dowolny.
// Siatki liczy osobny wątek, najpierw dla wybranego stroju; dopóki ich nie ma (albo przeglądarka nie ma WebGL 2), kreator rysuje z plansz.
const P = globalThis.POSTACIE, PROMIEN = 7.9, W = 168, GORA = 128, DOL = 34;      // promień czaszki i zapas płótna przy wzroście 96
const rdzen = (n) => n.replace(/_(gora|dol)$/, '');
let duze = 0, M = null, S = null, cv = null, watek = null; const zamowione = new Set(), skory = new Map();

export async function start(gotowe) {                    // gotowe(): wołane, gdy dojdzie nowa siatka
  zamowione.clear(); ikony.clear(); try {
    M = await import('../js/rdzen/plynne.js'); M.wczytajCzynnosci(P.ZAWODOWE); M.CZYNNOSCI.skok ||= { tempo: 2.8, kolej: [0, 1] }; M.CZYNNOSCI.skanuje ||= { tempo: 1, kolej: [0, 1, 2, 3] }; cv = document.createElement('canvas'); cv.width = 900; cv.height = 900; S = M.scena(cv);
    if (S) P.dodaj(Object.fromEntries(Object.entries(M.TWARZE).map(([id, p]) => [id, { nazwa: p.nazwa, plec: p.plec || 'm', plansze: { glowa: true }, modelGlowy: true }])));
    cv.addEventListener('webglcontextlost', () => { S = null; gotowe(); });
    watek = new Worker(new URL('../js/rdzen/plynne.js', import.meta.url), { type: 'module' }); watek.onmessage = ({ data }) => { (data.gl ? S?.glowy3d : S)?.wstaw(data.n, data.m); gotowe(); };
  } catch (b) { S = null; console.warn('Płynne postacie niedostępne, zostają malowane:', b.message); }
  return !!S;
}
// Koniec rysowania (awatar w karcie postaci, js/rdzen/awatar.js): zwalnia wątek i WebGL, następny start() zaczyna od nowa.
export function zamknij() { watek?.terminate(); cv?.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(); watek = S = cv = null; zamowione.clear(); }
const para = (stroj) => { const [a, b] = stroj.split('+'); return b && M?.STROJE[rdzen(a)] && M.STROJE[rdzen(b)] ? [rdzen(a), rdzen(b)] : null; };
export const umie = (stroj) => !!(S && para(stroj));
// Strój z hełmem (szturmowiec) albo z głową w modelu (gatunek z ciałem, np. Shistavanen): żadnej malowanej głowy nie trzeba.
const zHelmem = (stroj) => { const p = para(stroj); return !!(p && (M.STROJE[p[0]].helm || M.STROJE[p[0]].glowaM)); };
// Czy strój można już narysować; brakujące siatki zamawia w wątku.
export function gotowy(stroj, ubior) {                   // ubior: części zestawów z wypraw, { miejsce: zestaw }
  const p = S && para(stroj); if (!p) return false; const brak = S.czesci(...p, ubior).filter((n) => !S.gotowa(n)), nowe = brak.filter((n) => !zamowione.has(n));
  if (nowe.length) { nowe.forEach((n) => zamowione.add(n)); watek.postMessage(nowe); } return !brak.length;
}
// Plecak (wyprawy): 0 albo rozmiar 1–3. Dopóki wątek liczy siatkę, postać jest bez niego.
function plecakGotowy(stroj, r, ubior) {
  if (!zamowione.has('rolka')) { zamowione.add('rolka'); watek.postMessage(['rolka']); } const n = M.nazwaPlecaka(r, para(stroj)[0], ubior); if (S.gotowa(n)) return r; if (!zamowione.has(n)) { zamowione.add(n); watek.postMessage([n]); } return 0;
}
// Barwa skóry z malowanej twarzy, dla strojów bez rękawic.
function skoraGlowy(o) {
  if (o.skora) return [1, 3, 5].map((i) => parseInt(o.skora.slice(i, i + 2), 16) / 255).concat(0.14);
  if (M?.TWARZE[o.glowa]) return M.GLOWY[o.glowa].skora;
  const kl = `${o.glowa}:${o.wariant || 0}`; if (skory.has(kl)) return skory.get(kl);
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d', { willReadFrequently: true }); if (!P.rysujGlowe(g, 32, 26, 24, o.glowa, { ...o, kat: Math.PI / 2, bezSzyi: true })) return null;
  const d = g.getImageData(24, 22, 16, 12).data, s = [0, 0, 0]; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { n++; for (let k = 0; k < 3; k++) s[k] += d[i + k]; }
  const w = n ? [...s.map((v) => v / n / 255), 0.14] : null; skory.set(kl, w); return w;
}
// Głowa 3D: [siatka, obraz, podniesienie] dla postac() albo null, gdy plansza się wczytuje lub siatkę liczy jeszcze wątek. Barwa skóry zmienia tylko obraz.
// Usuwa ze zdjęć oprawkę okularów (linie: na każde pole łamane w px): barwa z sąsiedztwa rozlewa się na miejsce kresek. Okulary są potem osobną bryłą.
function bezOkularow(g, linie) {
  const R = M.POLE, t = document.createElement('canvas'), q = t.getContext('2d', { willReadFrequently: true }); t.width = t.height = R;
  linie.forEach((l, k) => {
    if (!l.length) return; q.clearRect(0, 0, R, R); q.lineWidth = 5.5; q.lineJoin = q.lineCap = 'round'; for (const p of l) { q.beginPath(); for (let i = 0; i < p.length; i += 2) q.lineTo(p[i], p[i + 1]); q.stroke(); }
    const m = q.getImageData(0, 0, R, R).data, I = g.getImageData(0, k * R, R, R), d = I.data, F = Float32Array.from(d), L = []; for (let i = 0; i < R * R; i++) if (m[i * 4 + 3] > 90 && d[i * 4 + 3] > 40) L.push(i * 4);
    const wolne = (i) => d[i + 3] > 200 && m[i + 3] <= 90; for (const i of L) { let s = [0, 0, 0], n = 0; for (let r = 1; r < 12 && !n; r++) for (const o of [4 * r, -4 * r, 4 * R * r, -4 * R * r]) if (wolne(i + o)) { n++; for (let c = 0; c < 3; c++) s[c] += d[i + o + c]; } if (n) for (let c = 0; c < 3; c++) F[i + c] = s[c] / n; }
    for (let s = 0; s < 80; s++) for (const i of L) for (let c = 0; c < 3; c++) { let a = 0, n = 0; for (const o of [4, -4, 4 * R, -4 * R]) if (d[i + o + 3] > 200) { a += F[i + o + c]; n++; } if (n) F[i + c] = a / n; }
    for (const i of L) for (let c = 0; c < 3; c++) d[i + c] = F[i + c]; g.putImageData(I, 0, k * R);
  });
}
function glowa3d(o) {
  const n = `${o.glowa}:${o.wariant || 0}`, obr = `${n}|${o.skora || ''}`, w = P.spis[o.glowa]; if (!S || !w) return null;
  if (!S.glowy3d.maObraz(obr)) {
    const R = M.POLE, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = R; c.height = R * M.WIDOKI;
    for (let k = 0; k < M.WIDOKI; k++) if (!P.rysujGlowe(g, R / 2, R * k + 60, P.GLOWA, o.glowa, { kat: M.katWidoku(k), wariant: o.wariant, skora: o.skora, t: 1, bezSzyi: !w.plansze.glowa && k < 3 })) return null;
    const dane = g.getImageData(0, 0, R, c.height).data;
    // Głowa ze zdjęć („punkty” w spis.js): ta sama rozdzielczość co malowane, a barwa z brzegu wylewa się na puste tło, żeby na bryle nie było dziur.
    if (w.okulary) bezOkularow(g, w.okulary.linie);
    if (w.punkty) { const t = document.createElement('canvas'), q = t.getContext('2d'); t.width = R; t.height = c.height; for (const d of [1, 2, 4, 8, 16]) { q.clearRect(0, 0, R, c.height); q.drawImage(c, 0, 0); g.globalCompositeOperation = 'destination-over'; for (let k = 0; k < M.WIDOKI; k++) { g.save(); g.beginPath(); g.rect(0, k * R, R, R); g.clip(); for (let i = 0; i < 8; i++) g.drawImage(t, 0, k * R, R, R, Math.round(Math.cos(i * Math.PI / 4) * d), k * R + Math.round(Math.sin(i * Math.PI / 4) * d), R, R); g.restore(); } } }
    S.glowy3d.obraz(obr, c); if (!zamowione.has(n)) { zamowione.add(n); watek.postMessage([{ glowa: n, gatunek: w.dla || '', punkty: w.punkty || null, widoki: dane.filter((v, i) => i % 4 === 3) }]); }
  }
  if (w.okulary && !S.gotowa('okulary')) { if (!zamowione.has('okulary')) { zamowione.add('okulary'); watek.postMessage(['okulary']); } return null; }
  return S.glowy3d.gotowa(n, obr) ? [n, obr, w.plansze.glowa ? 0 : 1.7] : null;      // ośmioro ludzi z pierwszej planszy malowano na wprost, bez pochylenia, więc siedzą wyżej
}
// Obrazek części ubioru (wyprawy) jako adres danych. null: wątek liczy jeszcze siatki, undefined: nie da się. co: zob. ikona() w narzedzia/postacie/plynne.js.
const ikony = new Map();
export function ikona(co, stroj) {
  const p = S && M.ikona && para(stroj); if (!p) return undefined; const kl = co.startsWith('wl:') ? `${co}|${stroj}` : co; if (ikony.has(kl)) return ikony.get(kl);
  const I = M.ikona(co, ...p), brak = [...new Set(I.rz.map((r) => r[0]))].filter((n) => !S.gotowa(n)), nowe = brak.filter((n) => !zamowione.has(n)); if (nowe.length) { nowe.forEach((n) => zamowione.add(n)); watek.postMessage(nowe); } if (brak.length) return null;
  const R = 400, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = c.height = R; const maluj = (s, x, y) => { S.rzeczy(R, I, s, x, y); g.clearRect(0, 0, R, R); g.drawImage(cv, 0, 0, R, R, 0, 0, R, R); return g.getImageData(0, 0, R, R).data; };
  let d = maluj(3.4, R / 2, R * 0.55), x0 = R, y0 = R, x1 = 0, y1 = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) { const x = (i >> 2) % R, y = (i >> 2) / R | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 <= x0) return undefined; const k = Math.min(12, R * 0.9 / Math.max(x1 - x0, y1 - y0)); d = maluj(3.4 * k, R / 2 + (R / 2 - (x0 + x1) / 2) * k, R / 2 + (R * 0.55 - (y0 + y1) / 2) * k);
  let sw = 0, ile = 0; for (let i = 0; i < d.length; i += 16) if (d[i + 3] > 200) { sw += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; ile++; } const jas = Math.min(2.6, Math.max(1.05, 100 / (sw / ile + 1)));      // czarne rzeczy rozjaśnione, bo tło kafla też jest ciemne
  const w = document.createElement('canvas'), q = w.getContext('2d'); w.width = w.height = 200; q.imageSmoothingQuality = 'high'; q.filter = `brightness(${jas.toFixed(2)}) drop-shadow(0 0 3px rgba(111,230,244,.75))`; q.drawImage(c, 6, 6, 188, 188); const u = w.toDataURL('image/png'); ikony.set(kl, u); return u;
}
export const modelGlowy = (id) => !!M?.TWARZE[id];
export function glowaGotowa(o, stroj) {
  if (stroj && zHelmem(stroj)) return true;
  if (modelGlowy(o.glowa)) {
    if (!S) return false;
    const n = 'gl_' + o.glowa;
    if (S.gotowa(n)) return true;
    if (!zamowione.has(n)) { zamowione.add(n); watek.postMessage([n]); }
    return false;
  }
  return !!glowa3d(o);
}
// Rysuje postać: (x, y) stopy, h: wysokość stojącego w px. o: { z: poza z ruchPozy, kat, glowa, wariant, skora, t, widokGlowy,
// gestosc: ile px ekranu ma jeden px rysunku (scena powiększona zoomem), żeby model był ostry, a nie rozciągnięty }.
export function rysuj(g, x, y, h, stroj, o) {
  const [gora, dol] = para(stroj), q0 = o.gestosc || 1, s = h / 96 * q0, w = Math.ceil(W * s), H = Math.ceil((GORA + DOL) * s), sy = Math.round(GORA * s), helm = o.ubior?.glowa ? true : zHelmem(stroj), tu = performance.now();
  // Duże płótno (portret, postać w ekwipunku) kopiuje się w całości przy każdej postaci na scenie, więc po użyciu wraca do zwykłej wielkości.
  if (w > 900 || H > 900) duze = tu; else if (cv.width * cv.height > 820000 && tu - duze > 2000) { cv.width = cv.height = 900; }
  if (cv.width < w || cv.height < H) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, H); }
  const nat = modelGlowy(o.glowa), m = M.miejsceGlowy(o.z, o.kat, s), a = { z: o.z, kat: o.kat, skala: s, stopy: [w / 2, sy], gora, dol, glowa: o.glowa, bezGlowy: !nat, ubior: o.ubior, plecak: o.plecak ? plecakGotowy(stroj, o.plecak, o.ubior) : 0, rolki: o.rolki, skora: helm ? null : skoraGlowy(o) }, X = q0 === 1 ? Math.round(x - w / 2) : x - w / 2 / q0, Y = q0 === 1 ? Math.round(y - sy) : y - sy / q0, kopia = () => g.drawImage(cv, 0, 0, w, H, X, Y, w / q0, H / q0), gl3 = helm || nat ? null : glowa3d(o);
  if (helm) { S.postac([0, 0, w, H], a); kopia(); return; }
  if (nat) { S.postac([0, 0, w, H], a); kopia(); return; }
  if (gl3) { S.postac([0, 0, w, H], { ...a, glowa3d: gl3, okulary: P.spis[o.glowa].okulary?.barwy }); kopia(); return; }
  const glowa = (bezSzyi) => {                           // zastępczo głowa malowana, ma 8 kierunków: przy obrocie nowy widok przenika się ze starym
    const v = o.widokGlowy || {}, zl = (k) => Math.atan2(Math.sin(k), Math.cos(k)), cel = Math.round(m.kat / (Math.PI / 4)) * Math.PI / 4;
    if (v.kat === undefined) v.kat = cel; else if (!bezSzyi && Math.abs(zl(m.kat - v.kat)) > 0.46) { v.byl = v.kat; v.od = o.t; v.kat = cel; }
    const q = v.byl === undefined ? 1 : Math.min(1, Math.max(0, (o.t - v.od) / 0.14)), je = (kat) => P.rysujGlowe(g, x + m.x / q0, y + m.y / q0, PROMIEN * s / q0, o.glowa, { kat, obrot: m.przechyl, wariant: o.wariant, skora: o.skora, t: o.t, bezSzyi });
    if (q < 1) je(v.byl); else v.byl = undefined; g.save(); g.globalAlpha *= q; je(v.kat); g.restore();
  };
  glowa(false); S.postac([0, 0, w, H], a); kopia(); glowa(true); S.postac([0, 0, w, H], { ...a, przed: m.z + 4 }); kopia();      // na końcu ręce i broń, które są przed twarzą
}
// Poza na chwilę t z płynnym przejściem, gdy zmienia się czynność. st: pamięć jednej postaci.
// dol, czasDol: nogi z innej czynności (np. marsz), gdy ręce robią swoje. szybko: czas przejścia w s.
export function ruchPozy(st, poza, czas, t, { dol = poza, czasDol = czas, szybko = 0.4, pusteRece = false } = {}) {
  const n = `${poza}|${dol}`; if (st.poza !== n) { st.z0 = st.z; st.od = t; st.poza = n; }
  let z = M.ruch(dol, poza, czas, czasDol, dol === poza ? czas : t); if (pusteRece) delete z.bron; const q = (t - st.od) / szybko; if (st.z0 && q < 1) z = M.przejscie(st.z0, z, q * q * (3 - 2 * q)); st.z = z; return z;
}
export const KROK_S = () => M.KROK_S;
export const neutralne = () => M?.NEUTRALNE || [];
