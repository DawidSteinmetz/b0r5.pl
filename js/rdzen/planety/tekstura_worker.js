'use strict';
// Worker okna mostka (js/rdzen/planety/kula_okna.js): liczy teksturę planety z ziarna i jej kulę tymi samymi wzorami co
// prototyp (teren.js), poza głównym wątkiem, więc okno się nie zacina. Tekstura powstaje coraz dokładniej (SZEROKOSCI).
//
//   do Workera: {typ: 'planeta', klucz, wyglad}                  nowa planeta; poprzednie liczenie jest przerywane
//               {typ: 'kula', klucz, n, lon, lat, lonS}          kula n × n px, tarcza na całą szerokość (kąty w radianach)
//               {typ: 'dane', klucz}                             najdokładniejsza gotowa tekstura dla WebGL
//               {typ: 'duza', klucz}                             po SZEROKOSCI policz jeszcze teksturę DUZA dla WebGL
//   z Workera:  {typ: 'tekstura', klucz, szer}                   gotowa tekstura o tej szerokości
//               {typ: 'kula', klucz, n, lon, lat, lonS, szer, px}   px: ArrayBuffer RGBA
//               {typ: 'dane', klucz, szer, px, barwa, chmury}            px: RGBA, alfa = światła miast; barwa gwiazdy (mnożniki); chmury (P.chmury)
//               {typ: 'blad', klucz, tresc}

importScripts('teren.js');

const SZEROKOSCI = [192, 768, 1536];
const DUZA = 3072;                     // ok. 40 MB, więc Worker jej nie trzyma: od razu oddaje ją WebGL
const PORCJA_MS = 12;                  // po takiej porcji Worker odbiera wiadomości
const PAMIEC = 1;                      // ile ostatnich planet trzymać (tekstura 1536 px to ok. 9 MB, a okręt widzi naraz jedną planetę)

const gotowe = new Map();              // klucz → {wyglad, tex, barwa, etap}
let biezaca = '';                      // planeta, dla której liczymy
let ustawiona = '';                    // planeta w zmiennych teren.js (S, P)
let duza = false;                      // okno chce teksturę DUZA bieżącej planety
let praca = null;                      // {klucz, etap, tex, wiersz}; etap = SZEROKOSCI.length: DUZA

const blad = (klucz, e) => { praca = null; postMessage({ typ: 'blad', klucz, tresc: String(e?.message || e) }); };

function wyslijDane(klucz, tex, { barwa, chmury }, kopia) {
  const px = kopia ? tex.d.slice() : tex.d;
  for (let i = 0; i < tex.sw.length; i++) px[i * 4 + 3] = tex.sw[i] * 255;
  postMessage({ typ: 'dane', klucz, szer: tex.szer, px: px.buffer, barwa, chmury }, [px.buffer]);
}

// Zaczyna kolejny etap bieżącej planety, jeśli jest co liczyć.
function dalej() {
  const klucz = biezaca, q = gotowe.get(klucz);
  if (praca || !q) return;
  const etap = q.etap + 1;
  if (etap > SZEROKOSCI.length || (etap === SZEROKOSCI.length && !duza)) return;
  if (ustawiona !== klucz) {
    ustawiona = '';
    ustawPlanete(q.wyglad.ziarno, q.wyglad, adresZ(q.wyglad.parametry));
    ustawiona = klucz;
    q.barwa = P.g.swiatlo.map((b) => 0.7 + 0.3 * b / 255);      // jak warstwa „multiply” 30% na kuli prototypu
    q.chmury = P.chmury;
  }
  const szer = SZEROKOSCI[etap] || DUZA, wys = szer / 2;
  const p = praca = { klucz, etap, wiersz: 0, tex: { szer, wys, d: new Uint8ClampedArray(szer * wys * 4), sw: new Float32Array(szer * wys) } };
  setTimeout(() => licz(p), 0);
}

function licz(p) {
  if (praca !== p) return;             // przyszła inna planeta
  try {
    const t0 = performance.now(), { d, sw, szer, wys } = p.tex;
    while (p.wiersz < wys && performance.now() - t0 < PORCJA_MS) wierszTekstury(d, sw, szer, wys, p.wiersz++);
    if (p.wiersz < wys) { setTimeout(() => licz(p), 0); return; }
    const q = gotowe.get(p.klucz);
    praca = null;
    if (szer === DUZA) { duza = false; wyslijDane(p.klucz, p.tex, q, false); return; }
    q.tex = p.tex; q.etap = p.etap;
    postMessage({ typ: 'tekstura', klucz: p.klucz, szer });
    dalej();
  } catch (e) { blad(p.klucz, e); }
}

function planetaNowa(klucz, wyglad) {
  const q = gotowe.get(klucz) || { wyglad, tex: null, barwa: null, etap: -1 };
  gotowe.delete(klucz); gotowe.set(klucz, q);                   // ostatnio używana na końcu
  while (gotowe.size > PAMIEC) gotowe.delete(gotowe.keys().next().value);
  biezaca = klucz; duza = false; praca = null;
  if (q.tex) postMessage({ typ: 'tekstura', klucz, szer: q.tex.szer });
  dalej();
}

function kula({ klucz, n, lon, lat, lonS }) {
  const q = gotowe.get(klucz);
  if (!q?.tex) return;
  const px = new Uint8ClampedArray(n * n * 4), f = q.barwa;
  kulaPiksele(px, n, n, n / 2, n / 2, n / 2, lon, lat, lonS, q.tex, true);
  for (let i = 0; i < px.length; i += 4) { px[i] *= f[0]; px[i + 1] *= f[1]; px[i + 2] *= f[2]; }
  postMessage({ typ: 'kula', klucz, n, lon, lat, lonS, szer: q.tex.szer, px: px.buffer }, [px.buffer]);
}

onmessage = (e) => {
  const m = e.data;
  try {
    if (m.typ === 'planeta') planetaNowa(m.klucz, m.wyglad);
    else if (m.typ === 'kula') kula(m);
    else if (m.typ === 'dane') { const q = gotowe.get(m.klucz); if (q?.tex) wyslijDane(m.klucz, q.tex, q, true); }
    else if (m.typ === 'duza' && m.klucz === biezaca) { duza = true; dalej(); }
  } catch (er) { blad(m.klucz, er); }
};
