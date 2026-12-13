// Strona pokazowa płynnych postaci (plynne.html): porównanie z planszami z gry, składanie stroju z części, arkusze części.
import { scena, STROJE, GLOWY, CZYNNOSCI, KROK_S, ruch, przejscie } from './plynne.js';

const $ = (id) => document.getElementById(id), PO = globalThis.POSTACIE;
export async function start() {
  const gl = document.createElement('canvas'); gl.width = 1400; gl.height = 900; const S = scena(gl), kroki = S.przygotuj();
  for (const [i, f] of kroki.entries()) { f(); $('postep').style.width = 100 * (i + 1) / kroki.length + '%'; await new Promise((r) => setTimeout(r)); }
  $('wczytuje').remove();

  const opcje = (el, l, w) => { el.innerHTML = l.map(([k, n]) => `<option value="${k}">${n}</option>`).join(''); el.value = w; };
  const st = Object.entries(STROJE).map(([k, s]) => [k, s.nazwa]), gr = {};
  for (const [k, c] of Object.entries(CZYNNOSCI)) (gr[c.gr] ||= []).push(`<option value="${k}">${c.opis}</option>`);
  opcje($('gora'), st, 'mundur_ochrony'); opcje($('dol'), st, 'mundur_ochrony'); opcje($('glowa'), Object.entries(GLOWY).map(([k, s]) => [k, s.nazwa]), 'brunet');
  $('ruch').innerHTML = $('nogi').innerHTML = Object.entries(gr).map(([n, o]) => `<optgroup label="${n}">${o.join('')}</optgroup>`).join('');
  $('nogi').insertAdjacentHTML('afterbegin', '<option value="">te same co góra</option>'); $('ruch').value = 'chod'; $('nogi').value = '';

  // Płótno 2D w gęstości ekranu: model rysuje się na wspólnym płótnie WebGL i jest tu kopiowany.
  const G = Math.min(2, devicePixelRatio || 1);
  const plotno = (id) => { const c = $(id), r = c.getBoundingClientRect(), w = Math.round(r.width * G), h = Math.round(r.height * G); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = c.getContext('2d'); g.clearRect(0, 0, w, h); return [g, w, h]; };
  const cien = (g, x, y, r) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(20,22,26,.42)'); q.addColorStop(1, 'rgba(20,22,26,0)'); g.save(); g.translate(0, y * 0.58); g.scale(1, 0.42); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); g.restore(); };
  function model(g, x, y, skala, o, w = 170, hg = 125, hd = 34) {        // x, y: stopy; w, hg, hd: zapas w jednostkach modelu
    const W = Math.min(gl.width, Math.ceil(w * skala)), H = Math.min(gl.height, Math.ceil((hg + hd) * skala)), sy = Math.round(hg * skala);
    S.postac([0, 0, W, H], { ...o, skala, stopy: [W / 2, sy] }); g.drawImage(gl, 0, 0, W, H, Math.round(x - W / 2), Math.round(y - sy), W, H);
  }

  let kat = Math.PI / 2 + 0.55, t = 0, ost = performance.now(), poprz = null, zmiana = 9, bylRuch = 'chod|', kl = 0, klT = 0, lista = Object.keys(STROJE);
  const gest = () => +$('gestosc').value, kwant = (x) => { const n = gest(); return n >= 60 ? x : Math.floor(x * n + 1e-6) / n; };
  const stroj = () => ({ gora: $('gora').value, dol: $('dol').value, glowa: $('glowa').value });
  const etykiety = () => { $('gestoscN').textContent = gest() >= 60 ? 'tyle, ile ekran' : gest() + ' na sekundę'; $('tempoN').textContent = (+$('tempo').value).toFixed(2).replace('.', ',') + '×'; $('czesciN').textContent = +$('czesci').value ? Math.round($('czesci').value * 100) + '%' : 'złożona'; };
  for (const i of document.querySelectorAll('input')) i.addEventListener('input', etykiety); etykiety();
  $('gora').addEventListener('input', () => { if ($('razem').checked) $('dol').value = $('gora').value; arkusz(); }); $('dol').addEventListener('input', () => { if ($('dol').value !== $('gora').value) $('razem').checked = false; arkusz(); }); $('glowa').addEventListener('input', () => arkusz());
  $('razem').addEventListener('input', () => { if ($('razem').checked) { $('dol').value = $('gora').value; arkusz(); } });
  $('losuj').addEventListener('click', () => { const l = (a) => a[Math.floor(Math.random() * a.length)]; $('razem').checked = false; $('gora').value = l(lista); $('dol').value = l(lista); $('glowa').value = l(Object.keys(GLOWY)); arkusz(); });
  for (const id of ['duza', 'teraz', 'nowa']) { let x = null; const c = $(id); c.addEventListener('pointerdown', (e) => { x = e.clientX; c.setPointerCapture(e.pointerId); $('obrot').checked = false; }); c.addEventListener('pointermove', (e) => { if (x === null) return; kat -= (e.clientX - x) * 0.012; x = e.clientX; }); for (const z of ['pointerup', 'pointercancel']) c.addEventListener(z, () => { x = null; }); }

  // Arkusze: każda część osobno, 24 klatki jednego kroku.
  const N = 24, CZ = [['glowa', 'Głowa'], ['tulow', 'Tułów'], ['rekaL', 'Lewa ręka'], ['rekaP', 'Prawa ręka'], ['nogi', 'Nogi']];
  function arkusz() {
    const c = $('arkusz'), P = 62, w = P * N, rz = [48, 60, 66, 66, 78]; c.width = w * 1.5; c.height = rz.reduce((a, b) => a + b, 0) * 1.5; const g = c.getContext('2d'); let y = 0;
    CZ.forEach(([cz], r) => { const h = rz[r], sr = [84, 62, 57, 57, 22][r], s = [1.5, 1.3, 1.25, 1.25, 1.25][r]; for (let i = 0; i < N; i++) { const X = Math.round(P * 1.5), Y = Math.round(h * 1.5); S.postac([0, 0, X, Y], { ...stroj(), z: ruch('chod', 'chod', i / N / KROK_S), kat: Math.PI * 0.75, czesci: [cz], skala: s, stopy: [X / 2, Y / 2 + sr * s] }); g.drawImage(gl, 0, 0, X, Y, i * X, Math.round(y * 1.5), X, Y); } y += h; });
  }
  arkusz();

  function klatka(now) {
    const dt = Math.min(0.1, (now - ost) / 1000); ost = now; t += dt * +$('tempo').value; kl++; if (now - klT > 1000) { $('fps').textContent = Math.round(kl * 1000 / (now - klT)); kl = 0; klT = now; }
    if ($('obrot').checked) kat += dt * 0.45;
    const tn = kwant(t), o = stroj(), naEkranie = (id) => { const r = $(id).getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };
    if (naEkranie('teraz')) {                            // to samo tempo kroku i ten sam kierunek po obu stronach
      const [g, w, h] = plotno('teraz'), s = h / 150, n = o.gora + '_gora+' + o.gora + '_dol'; cien(g, w / 2, h * 0.86, h * 0.2);
      const jest = PO?.spis[o.gora + '_gora']?.plansze.podstawowa?.img; if (jest) { g.imageSmoothingQuality = 'high'; PO.rysuj(g, w / 2, h * 0.86, 96 * s, n, { poza: 'chod', kat, faza: t * KROK_S * 2 * Math.PI, glowa: 'glowa_brunet', bezCienia: true }); }
      $('brak').hidden = !!jest;
      const [g2, w2, h2] = plotno('nowa'); cien(g2, w2 / 2, h2 * 0.86, h2 * 0.2); model(g2, w2 / 2, h2 * 0.86, s, { ...o, dol: o.gora, z: ruch('chod', 'chod', t), kat });
    }
    if (naEkranie('duza')) {
      const [g, w, h] = plotno('duza'), a = $('ruch').value, b = $('nogi').value || a, kluczR = a + '|' + $('nogi').value; if (kluczR !== bylRuch) { poprz = bylRuch.split('|'); bylRuch = kluczR; zmiana = 0; }
      let z = ruch(b, a, tn); zmiana += dt; if (poprz && zmiana < 0.35) { const q = zmiana / 0.35; z = przejscie(ruch(poprz[1] || poprz[0], poprz[0], tn), z, q * q * (3 - 2 * q)); }      // płynne przejście między czynnościami
      const s = h / 158, r = +$('czesci').value; if (r < 0.05) cien(g, w / 2, h * 0.84, h * 0.2); model(g, w / 2, h * (0.84 - r * 0.05), s, { ...o, z, kat, rozsuniecie: r }, Math.min(230, w / s), 130, 30);
    }
    if (naEkranie('rzad')) {
      const [g, w, h] = plotno('rzad'), kol = w / G > 900 ? 12 : w / G > 520 ? 6 : 4, rzedy = Math.ceil(12 / kol), hh = h / rzedy, s = Math.min(hh / 138, w / kol / 62);
      lista.forEach((k, i) => { const x = (i % kol + 0.5) * w / kol, y = (Math.floor(i / kol) + 0.9) * hh; cien(g, x, y, 24 * s); model(g, x, y, s, { gora: k, dol: k, glowa: Object.keys(GLOWY)[(i * 5 + 1) % 6], z: ruch('chod', 'chod', tn + i * 0.31), kat }, 84, 122, 18); });
    }
    requestAnimationFrame(klatka);
  }
  requestAnimationFrame(klatka);
  globalThis.PLYNNE = { ustaw: (o) => { for (const k in o) { const e = $(k); if (e) { e.type === 'checkbox' ? (e.checked = o[k]) : (e.value = o[k]); e.dispatchEvent(new Event('input')); } } if (o.kat !== undefined) kat = o.kat; } };
}
