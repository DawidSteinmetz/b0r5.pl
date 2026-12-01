'use strict';
// Worker okna mostka (js/rdzen/planety/kula_okna.js): liczy teksturę planety z ziarna i jej kulę tymi samymi wzorami co
// prototyp (teren.js), poza głównym wątkiem, więc okno się nie zacina. Tekstura powstaje coraz dokładniej (SZEROKOSCI).
//
//   do Workera: {typ: 'planeta', klucz, wyglad}                  nowa planeta; poprzednie liczenie jest przerywane
//               {typ: 'kula', klucz, n, lon, lonS}               kula n × n px, tarcza na całą szerokość (kąty w radianach)
//   z Workera:  {typ: 'tekstura', klucz, szer}                   gotowa tekstura o tej szerokości
//               {typ: 'kula', klucz, n, lon, lonS, szer, px}     px: ArrayBuffer RGBA
//               {typ: 'blad', klucz, tresc}

importScripts('teren.js');

const SZEROKOSCI = [192, 768, 1536];
const PORCJA_MS = 12;                  // po takiej porcji Worker odbiera wiadomości
const PAMIEC = 3;                      // ile ostatnich planet trzymać

const gotowe = new Map();              // klucz → {tex, barwa, etap}
let praca = null;                      // {klucz, etap, tex, wiersz}

const blad = (klucz, e) => { praca = null; postMessage({ typ: 'blad', klucz, tresc: String(e?.message || e) }); };

function nowyEtap(klucz, etap) {
  const szer = SZEROKOSCI[etap], wys = szer / 2;
  praca = { klucz, etap, wiersz: 0, tex: { szer, wys, d: new Uint8ClampedArray(szer * wys * 4), sw: new Float32Array(szer * wys) } };
}

function licz(p) {
  if (praca !== p) return;             // przyszła inna planeta
  try {
    const t0 = performance.now(), { d, sw, szer, wys } = p.tex;
    while (p.wiersz < wys && performance.now() - t0 < PORCJA_MS) wierszTekstury(d, sw, szer, wys, p.wiersz++);
    if (p.wiersz >= wys) {
      const q = gotowe.get(p.klucz);
      q.tex = p.tex; q.etap = p.etap;
      postMessage({ typ: 'tekstura', klucz: p.klucz, szer });
      praca = null;
      if (p.etap + 1 >= SZEROKOSCI.length) return;
      nowyEtap(p.klucz, p.etap + 1);
    }
    const n = praca;
    setTimeout(() => licz(n), 0);
  } catch (e) { blad(p.klucz, e); }
}

function planetaNowa(klucz, wyglad) {
  let q = gotowe.get(klucz);
  if (q) { gotowe.delete(klucz); if (q.tex) postMessage({ typ: 'tekstura', klucz, szer: q.tex.szer }); }
  else q = { tex: null, barwa: null, etap: -1 };
  gotowe.set(klucz, q);                // ostatnio używana na końcu
  while (gotowe.size > PAMIEC) gotowe.delete(gotowe.keys().next().value);
  praca = null;
  if (q.etap + 1 >= SZEROKOSCI.length) return;
  ustawPlanete(wyglad.ziarno, wyglad, adresZ(wyglad.parametry));
  q.barwa = P.g.swiatlo;
  nowyEtap(klucz, q.etap + 1);
  licz(praca);
}

function kula({ klucz, n, lon, lonS }) {
  const q = gotowe.get(klucz);
  if (!q?.tex) return;
  const px = new Uint8ClampedArray(n * n * 4);
  kulaPiksele(px, n, n, n / 2, n / 2, n / 2, lon, 0, lonS, q.tex, true);
  const f = q.barwa.map((b) => 0.7 + 0.3 * b / 255);              // barwa gwiazdy: jak warstwa „multiply” 30% na kuli prototypu
  for (let i = 0; i < px.length; i += 4) { px[i] *= f[0]; px[i + 1] *= f[1]; px[i + 2] *= f[2]; }
  postMessage({ typ: 'kula', klucz, n, lon, lonS, szer: q.tex.szer, px: px.buffer }, [px.buffer]);
}

onmessage = (e) => {
  const m = e.data;
  try { if (m.typ === 'planeta') planetaNowa(m.klucz, m.wyglad); else if (m.typ === 'kula') kula(m); }
  catch (er) { blad(m.klucz, er); }
};
