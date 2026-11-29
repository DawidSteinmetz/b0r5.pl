// Zakładka „Archiwum cen” panelu MG: historia cen zapisana w instancji jako punkty przegięcia (api/archiwum_cen.php)
// i dorysowana między nimi dobowa seria z szumem — do pokazania graczom jako archiwum notowań.
// Szum: most Browna w skali log (przechodzi dokładnie przez punkty), ziarno = seria + dzień, więc ten sam wykres
// i ten sam CSV przy każdym otwarciu. Odbija się od poziomów końców odcinka: między dwoma punktami nie powstaje
// ekstremum, które archiwum zapisałoby jako osobny punkt.

import { h, wyczysc, czasGry } from '../js/rdzen/narzedzia.js';
import { api } from '../js/rdzen/api.js';

const PROG = { gielda: 0.04, rynek: 0.03 }; // jak ARCHIWUM_PROG w api/archiwum_cen.php
const DOBA = 86400;
const RODZAJE = { gielda: 'Giełda CDEX', rynek: 'Rynek planety' };
const NS = 'http://www.w3.org/2000/svg';

const msg = (t, rodzaj = 'blad') => h('div.msg.' + rodzaj, t);
const nazwaSerii = (s) => (s.rodzaj === 'rynek' ? s.klucz.replace('|', ' · ') : s.klucz);
const data = (t) => czasGry(t).slice(0, 8); // DD|MM|RR
const cenaTxt = (c) => (c >= 1000 ? Math.round(c).toLocaleString('pl-PL') : c.toLocaleString('pl-PL', { maximumFractionDigits: 2 }));

function hash32(s) {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); }
  x ^= x >>> 15; x = Math.imul(x, 2246822507); x ^= x >>> 13;
  return x >>> 0;
}
const jednostajny = (s) => (hash32(s) + 0.5) / 4294967296;
const normalny = (s) => Math.sqrt(-2 * Math.log(jednostajny(s + '|a'))) * Math.cos(2 * Math.PI * jednostajny(s + '|b'));

// Seria co $krok sekund z punktów przegięcia. punkt: true — wartość zapisana w archiwum (nie z szumu).
export function seriaZSzumem(punkty, klucz, prog, szum = true, krok = DOBA) {
  const w = [];
  for (let i = 0; i < punkty.length - 1; i++) {
    const a = punkty[i], b = punkty[i + 1];
    const la = Math.log(a.cena), lb = Math.log(b.cena);
    // Odcinek prawie płaski: wąskie pasmo wahań wokół poziomu; zwykły odcinek: między poziomami końców.
    const m = Math.abs(lb - la) < prog ? prog * 0.25 : 0;
    const lo = Math.min(la, lb) - m, hi = Math.max(la, lb) + m;
    const n = Math.max(1, Math.round((b.t - a.t) / krok));
    const dt = (b.t - a.t) / n;
    const suma = [0];
    for (let j = 1; j <= n; j++) suma.push(suma[j - 1] + normalny(`${klucz}|${Math.round(a.t + j * dt)}`));
    // Odchylenie w połowie odcinka ok. 0,35 progu (most Browna: σ·√n/2).
    const sigma = szum ? (prog * 0.35) / Math.max(1, Math.sqrt(n) / 2) : 0;
    for (let j = 0; j < n; j++) {
      const f = j / n;
      let x = la + (lb - la) * f + sigma * (suma[j] - f * suma[n]);
      if (x > hi) x = hi - (x - hi);
      if (x < lo) x = lo + (lo - x);
      x = Math.min(hi, Math.max(lo, x));
      w.push({ t: Math.round(a.t + j * dt), cena: j === 0 ? a.cena : Math.exp(x), punkt: j === 0 });
    }
  }
  if (punkty.length) w.push({ ...punkty[punkty.length - 1], punkt: true });
  return w;
}

const el = (tag, atr = {}) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(atr)) e.setAttribute(k, v);
  return e;
};

// Wykres liniowy jednej serii: linia (akcent), punkty przegięcia (kropki w kolorze tekstu z pierścieniem tła),
// siatka i opisy osi w kolorach tekstu, krzyż z podpowiedzią przy najechaniu.
function wykres(seria, punkty, pokazPunkty) {
  const W = 900, H = 300, L = 64, P = 12, G = 12, D = 28;
  const ceny = seria.map((s) => s.cena);
  let min = Math.min(...ceny), max = Math.max(...ceny);
  if (max - min < max * 0.01) { min *= 0.99; max *= 1.01; }
  const t0 = seria[0].t, t1 = seria[seria.length - 1].t || t0 + 1;
  const x = (t) => L + ((t - t0) / Math.max(1, t1 - t0)) * (W - L - P);
  const y = (c) => G + (1 - (c - min) / (max - min)) * (H - G - D);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Historia ceny z archiwum' });
  svg.style.cssText = 'width:100%;height:auto;display:block;touch-action:none';
  const tekst = (tx, ty, s, kotw = 'end') => { const e = el('text', { x: tx, y: ty, 'text-anchor': kotw, fill: 'var(--slaby)', 'font-size': 12 }); e.textContent = s; return e; };
  for (let k = 0; k <= 3; k++) {
    const c = min + ((max - min) * k) / 3, yy = y(c);
    svg.append(el('line', { x1: L, x2: W - P, y1: yy, y2: yy, stroke: 'var(--linia)', 'stroke-width': 1 }), tekst(L - 8, yy + 4, cenaTxt(c)));
  }
  for (let k = 0; k <= 4; k++) {
    const t = t0 + ((t1 - t0) * k) / 4;
    svg.append(tekst(x(t), H - 8, data(t), k === 0 ? 'start' : k === 4 ? 'end' : 'middle'));
  }
  // Linia: przy wielu punktach co n-ty (ekran ma ok. 900 px), punkty przegięcia zawsze.
  const co = Math.max(1, Math.floor(seria.length / 1800));
  const pts = seria.filter((s, i) => s.punkt || i % co === 0 || i === seria.length - 1);
  svg.append(el('polyline', { points: pts.map((s) => `${x(s.t).toFixed(1)},${y(s.cena).toFixed(1)}`).join(' '), fill: 'none',
    stroke: 'var(--akcent)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  if (pokazPunkty && punkty.length <= 600) {
    for (const p of punkty) svg.append(el('circle', { cx: x(p.t), cy: y(p.cena), r: 4, fill: 'var(--tekst)', stroke: 'var(--karta)', 'stroke-width': 2 }));
  }
  // Krzyż i podpowiedź.
  const pion = el('line', { y1: G, y2: H - D, stroke: 'var(--slaby)', 'stroke-width': 1, 'stroke-dasharray': '3 3', visibility: 'hidden' });
  const kropka = el('circle', { r: 5, fill: 'var(--akcent)', stroke: 'var(--karta)', 'stroke-width': 2, visibility: 'hidden' });
  const pole = el('rect', { x: L, y: G, width: W - L - P, height: H - G - D, fill: 'transparent' });
  svg.append(pion, kropka, pole);
  const podp = h('div', { hidden: true, style: 'position:absolute;top:4px;pointer-events:none;background:var(--karta);border:1px solid var(--linia);border-radius:6px;padding:6px 8px;font-size:13px;white-space:nowrap' });
  const ruch = (ev) => {
    const r = svg.getBoundingClientRect();
    const px = ((ev.clientX - r.left) / r.width) * W;
    const t = t0 + ((px - L) / (W - L - P)) * (t1 - t0);
    let lo = 0, hi = seria.length - 1;
    while (hi - lo > 1) { const s = (lo + hi) >> 1; if (seria[s].t < t) lo = s; else hi = s; }
    const s = Math.abs(seria[lo].t - t) <= Math.abs(seria[hi].t - t) ? seria[lo] : seria[hi];
    const sx = x(s.t), sy = y(s.cena);
    pion.setAttribute('x1', sx); pion.setAttribute('x2', sx); kropka.setAttribute('cx', sx); kropka.setAttribute('cy', sy);
    pion.setAttribute('visibility', 'visible'); kropka.setAttribute('visibility', 'visible');
    wyczysc(podp).append(h('b', cenaTxt(s.cena) + ' kr'), h('div.slaby', czasGry(s.t)), s.punkt ? h('div.slaby', 'punkt z archiwum') : null);
    podp.hidden = false;
    const proc = (sx / W) * 100;
    podp.style.left = proc > 70 ? '' : `calc(${proc}% + 12px)`;
    podp.style.right = proc > 70 ? `calc(${100 - proc}% + 12px)` : '';
  };
  pole.addEventListener('pointermove', ruch);
  pole.addEventListener('pointerdown', ruch);
  pole.addEventListener('pointerleave', () => { podp.hidden = true; pion.setAttribute('visibility', 'hidden'); kropka.setAttribute('visibility', 'hidden'); });
  return h('div', { style: 'position:relative' }, svg, podp);
}

function pobierzCsv(nazwa, seria) {
  const tekst = 'czas_swiata;data_gry;cena_kr;punkt_archiwum\n'
    + seria.map((s) => `${s.t};${czasGry(s.t)};${s.cena.toFixed(4)};${s.punkt ? 1 : 0}`).join('\n');
  const a = h('a', { href: URL.createObjectURL(new Blob([tekst], { type: 'text/csv;charset=utf-8' })), download: `archiwum_${nazwa.replace(/[^\w.-]+/g, '_')}.csv` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function panelArchiwumCen(glowna) {
  let d;
  try { d = await api('mg_archiwum_cen'); } catch (e) { glowna.append(msg(e.message)); return; }
  const serie = d.serie || [];
  const rodzaj = h('select', { style: 'max-width:200px' }, h('option', { value: '' }, 'Wszystkie'),
    ...Object.entries(RODZAJE).map(([k, n]) => h('option', { value: k }, n)));
  const szukaj = h('input', { type: 'search', placeholder: 'Szukaj serii (symbol, planeta, towar)…' });
  const lista = h('div.przewijana', { style: 'max-height:320px;overflow-y:auto' });
  const widok = h('div');
  let wybrana = null;

  const rysujListe = () => {
    const q = szukaj.value.trim().toLowerCase();
    const widoczne = serie.filter((s) => (!rodzaj.value || s.rodzaj === rodzaj.value) && (!q || s.klucz.toLowerCase().includes(q)));
    wyczysc(lista).append(widoczne.length ? h('table',
      h('tr', h('th', 'Seria'), h('th', 'Źródło'), h('th', 'Punkty'), h('th', 'Od'), h('th', 'Do'), h('th', 'Ostatnia cena')),
      widoczne.map((s) => h('tr', { style: 'cursor:pointer' + (wybrana === s ? ';background:var(--tlo)' : ''), onclick: () => { wybrana = s; rysujListe(); otworzSerie(s); } },
        h('td', h('b', nazwaSerii(s))), h('td.slaby', RODZAJE[s.rodzaj] || s.rodzaj), h('td', s.punkty),
        h('td.slaby', s.od_s ? data(s.od_s) : '—'), h('td.slaby', data(s.do_s)), h('td', cenaTxt(s.cena) + ' kr'))))
      : h('p.slaby', serie.length ? 'Brak serii pasujących do filtra.' : 'Archiwum jest jeszcze puste. Zapełnia się przy dociąganiu kursów giełdy (otwarcie giełdy) i przy dostawach transportowców.'));
  };
  rodzaj.addEventListener('change', rysujListe);
  szukaj.addEventListener('input', rysujListe);

  async function otworzSerie(s) {
    wyczysc(widok).append(h('div.karta', h('p.slaby', 'Ładowanie serii…')));
    let p;
    try { p = await api('mg_archiwum_cen', undefined, { rodzaj: s.rodzaj, klucz: s.klucz }); } catch (e) { wyczysc(widok).append(msg(e.message)); return; }
    const punkty = p.punkty || [];
    if (punkty.length < 2) { wyczysc(widok).append(h('div.karta', h('h2', nazwaSerii(s)), h('p.slaby', 'Za mało punktów na wykres — seria dopiero się zaczyna.'))); return; }
    const prog = PROG[s.rodzaj] ?? 0.03;
    let szum = true, pokazPunkty = true, zakres = 'calosc';
    const ramka = h('div');
    const przelaczniki = h('div.rzad', { style: 'margin-bottom:10px' });
    const rysuj = () => {
      const ost = punkty[punkty.length - 1].t;
      const od = { calosc: -Infinity, rok: ost - 368 * DOBA, kw: ost - 92 * DOBA }[zakres];
      // Punkt sprzed zakresu zostaje, żeby linia zaczynała się na lewej krawędzi.
      const i0 = Math.max(0, punkty.findIndex((x) => x.t >= od) - 1);
      const wycinek = punkty.slice(i0);
      const pelna = seriaZSzumem(wycinek, `${s.rodzaj}|${s.klucz}`, prog, szum);
      const seria = pelna.filter((x) => x.t >= od || x === pelna[0]);
      const chip = (tekst, on, fn) => h('button.btn' + (on ? '.glowny' : ''), { type: 'button', onclick: fn, style: 'padding:6px 10px' }, tekst);
      wyczysc(przelaczniki).append(
        ...[['calosc', 'Cała historia'], ['rok', 'Rok'], ['kw', '92 dni']].map(([k, n]) => chip(n, zakres === k, () => { zakres = k; rysuj(); })),
        h('span', { style: 'flex:1' }),
        chip('Szum', szum, () => { szum = !szum; rysuj(); }),
        chip('Punkty przegięcia', pokazPunkty, () => { pokazPunkty = !pokazPunkty; rysuj(); }),
        h('button.btn', { type: 'button', style: 'padding:6px 10px', onclick: () => pobierzCsv(nazwaSerii(s), seriaZSzumem(punkty, `${s.rodzaj}|${s.klucz}`, prog, szum)) }, 'CSV (cała, dobowo)'));
      const ceny = seria.map((x) => x.cena);
      const zmiana = (seria[seria.length - 1].cena / seria[0].cena - 1) * 100;
      wyczysc(ramka).append(
        h('div.rzad', { style: 'margin-bottom:8px;gap:20px' },
          h('div', h('div.slaby', 'Ostatnia'), h('b', cenaTxt(seria[seria.length - 1].cena) + ' kr')),
          h('div', h('div.slaby', 'Zmiana w zakresie'), h('b', `${zmiana >= 0 ? '+' : '−'}${Math.abs(zmiana).toFixed(1)}%`)),
          h('div', h('div.slaby', 'Minimum'), h('b', cenaTxt(Math.min(...ceny)) + ' kr')),
          h('div', h('div.slaby', 'Maksimum'), h('b', cenaTxt(Math.max(...ceny)) + ' kr'))),
        wykres(seria, wycinek.filter((x) => x.t >= od), pokazPunkty));
    };
    rysuj();
    wyczysc(widok).append(h('div.karta',
      h('h2', `${nazwaSerii(s)} · ${RODZAJE[s.rodzaj] || s.rodzaj}`),
      przelaczniki, ramka,
      h('p.slaby', `W archiwum ${punkty.length} punktów przegięcia (zwrot o ponad ${Math.round(prog * 100)}% albo co 30 dni świata). `
        + 'Między nimi szum dobowy — stały dla serii i dnia, więc wykres i CSV wyglądają tak samo przy każdym otwarciu.'),
      h('details', h('summary.slaby', 'Punkty z archiwum (tabela)'),
        h('div.przewijana', { style: 'max-height:280px;overflow-y:auto' }, h('table',
          h('tr', h('th', 'Czas świata'), h('th', 'Cena'), h('th', 'Zmiana')),
          punkty.map((x, i) => h('tr', h('td', czasGry(x.t)), h('td', cenaTxt(x.cena) + ' kr'),
            h('td.slaby', i ? `${x.cena >= punkty[i - 1].cena ? '+' : '−'}${Math.abs((x.cena / punkty[i - 1].cena - 1) * 100).toFixed(1)}%` : '—'))))))));
  }

  glowna.append(h('div.karta', h('h2', 'Archiwum cen'),
    h('p.slaby', 'Historia cen tej instancji: kursy giełdy CDEX i ceny rynków planet po dostawach transportowców. Kliknij serię, żeby zobaczyć wykres.'),
    h('div.rzad', { style: 'margin-bottom:10px' }, rodzaj, h('div', { style: 'flex:1' }, szukaj)), lista), widok);
  rysujListe();
}
