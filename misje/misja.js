// Wyprawa: pętla gry i obraz. Etapy: orbita → lot (lądowanie i przeloty) → ziemia → statek → odlot. Zasady i świat: swiat.js.
// Szkielet: postęp zostaje w przeglądarce, serwer daje tylko kartę i awatar gracza (kreator_stan), bez odpytywania w trakcie gry.
import { nowaKarta, normalizujKarte, pochodne, pula, losujImie } from '../js/rdzen/eote.js';
import { KOLORY, NAZWY, STOPNIE, BRONIE, PLECAK, MAGAZYNKI, ISTOTY, swiat, los, rzut, strzal, moc } from './swiat.js';

const $ = (id) => document.getElementById(id), cv = $('p'), g = cv.getContext('2d'), mg = $('mapa').getContext('2d'), POST = globalThis.POSTACIE;
POST.ustawAdres(new URL('../assets/postacie/', import.meta.url).href);
const obraz = (p) => { const o = new Image(); o.src = new URL('../assets/' + p, import.meta.url).href; return o; }, STATEK = obraz('misje/statek_kuriera.webp'), ROSL = obraz('desant/rosliny.webp');
const DRZEWA = [[0, 0, 152, 248], [153, 0, 246, 248], [402, 0, 170, 248], [572, 0, 196, 248], [1392, 0, 190, 248], [1582, 0, 148, 248]], KRZEWY = [[1257, 945, 95, 62], [1480, 945, 64, 62], [1547, 947, 60, 58], [1607, 947, 90, 52]];
const ZIARNO = Number(new URLSearchParams(location.search).get('ziarno')) || 4711, S = swiat(ZIARNO), KLUCZ = 'hololink.wyprawa.proba.' + ZIARNO, PION = 0.62, bron = BRONIE.pistolet;
const nazwaK = (k) => `${NAZWY[k.kolor] || k.kolor} ${STOPNIE[k.stopien]}`, odl = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), ogr = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- Stan ----------
let karta = nowaKarta('gracz'), wyglad = { stroj: 'przemytnik_kurtka' }, etap = 'orbita', czas = 0, kolega = 0;
const z = { zebrane: {}, zabite: {}, ladownia: [], lup: {}, ulepszenia: { plyta: 0, skora: 0 }, osadzone: [null, null], ciala: [] };                   // zapis
try { Object.assign(z, JSON.parse(localStorage.getItem(KLUCZ))); } catch { /* pierwsza wyprawa */ }
const zapisz = () => { try { localStorage.setItem(KLUCZ, JSON.stringify(z)); } catch { /* bez zapisu */ } };
const st = { x: 0, y: 0, vx: 0, vy: 0, wys: 0, lewo: false }, ja = { x: 0, y: 0, kat: Math.PI / 2, rany: 0, wysilek: 0, krytyczne: 0, plecak: [], lup: [], naboje: 0, zapas: 0 };
let istoty = [], bolty = [], napisy = [], skan = null, praca = null, odrodzone = new Set(), P = {};
const kl = new Set(), mysz = { x: 0, y: 0, wcisnieta: false };
const ULEPSZENIA = { plyta: { nazwa: 'Płyta na ubraniu', z: 'płyta pancerza', ile: 2, maks: 2, opis: 'pancerz +1' }, skora: { nazwa: 'Skórzana wyściółka', z: 'skóra', ile: 4, maks: 3, opis: 'próg ran +2' } };
function policz() { P = { ...pochodne(karta) }; P.pancerz = Number(P.pancerz || 0) + z.ulepszenia.plyta; P.rany += z.ulepszenia.skora * 2; }
function nowaPostac(k) { karta = k; policz(); Object.assign(ja, { rany: P.rany, wysilek: P.wysilek, krytyczne: 0, plecak: [], lup: [], naboje: bron.magazynek, zapas: MAGAZYNKI, lezy: 0, martwy: false }); }

// ---------- Okna i napisy ----------
const el = (t, a = {}, ...d) => { const e = document.createElement(t); for (const [k, v] of Object.entries(a)) k === 'klik' ? (e.onclick = v) : k === 'style' ? (e.style.cssText = v) : typeof v === 'boolean' ? (e[k] = v) : e.setAttribute(k, v); e.append(...d.flat(3).filter((x) => x != null)); return e; };
const guzik = (t, klik, gl, nie) => el('button', { type: 'button', klik, class: gl ? 'gl' : '', disabled: !!nie }, t);
function okno(...d) { $('okno').firstElementChild.replaceChildren(...d.flat(3).filter((x) => x != null)); $('okno').hidden = false; kl.clear(); mysz.wcisnieta = false; $('okno').querySelector('button:not(:disabled)')?.focus(); }
const zamknij = () => { $('okno').hidden = true; document.activeElement?.blur(); };
let wT; function wiesc(t, ms = 4500) { $('wiesc').textContent = t; clearTimeout(wT); wT = setTimeout(() => { $('wiesc').textContent = ''; }, ms); }
const napis = (x, y, t, b = '#fff') => napisy.push({ x, y, t, b, c: 1.2 });

function orbita() {
  etap = 'orbita';
  const miejsca = []; for (let i = 0; miejsca.length < 4 && i < 90; i++) { const a = i * 2.4, r = 200 + i * 45, x = Math.cos(a) * r, y = Math.sin(a) * r; if (S.wolne(x, y) && miejsca.every((m) => odl(m, { x, y }) > 900)) miejsca.push({ x, y, n: S.zlozaWokol(x, y, 600).filter((q) => (z.zebrane[q.id] || 0) < q.ile).length, zag: S.zagrozenie(x, y) }); }
  okno(el('h1', {}, 'Skan z orbity'), el('p', {}, `${karta.imie || 'Kurier'}, wybierz rejon. Dokładne miejsce lądowania znajdziesz z powietrza.`),
    miejsca.map((m, i) => el('p', { class: 'rz' }, guzik(`Rejon ${i + 1}`, () => { Object.assign(st, { x: m.x, y: m.y, vx: 0, vy: 0, wys: 260 }); lec('Shift obniża lot. Siadaj na równym, suchym gruncie.'); }, !i), el('span', {}, `skupiska w zasięgu: ${m.n}, zagrożenie ${m.zag} z 5`))),
    z.ladownia.length ? el('p', { class: 'op' }, `W ładowni: ${z.ladownia.length} kryształów.`) : null,
    el('h2', {}, 'Sterowanie'), el('p', { class: 'op' }, 'Lot: WSAD kierunek, Shift w dół, spacja w górę. Ziemia: WSAD marsz, Shift bieg, mysz celuje i strzela, C skradanie, F lornetka, Q skaner, E wydobycie i wejście na statek, R magazynek.'));
}
function lec(t) { etap = 'lot'; istoty = []; odrodzone.clear(); bolty = []; zamknij(); wiesc(t, 8000); }
function mozeSiasc() { for (const [a, b] of [[0, 0], [9, 0], [-9, 0], [0, 7], [0, -7]]) if (!S.wolne(st.x + a, st.y + b)) return false; const w = [[10, 0], [-10, 0], [0, 10], [0, -10]].map(([a, b]) => S.wys(st.x + a, st.y + b)); return Math.max(...w) - Math.min(...w) < 0.075; }
function usiadl() { etap = 'ziemia'; Object.assign(ja, { x: st.x, y: st.y + 9 }); wiesc('Statek stoi. Skaner pokaże najbliższe kryształy.', 7000); }

function statek() {
  for (const k of ja.plecak.splice(0)) z.ladownia.push(k); for (const l of ja.lup.splice(0)) z.lup[l] = (z.lup[l] || 0) + 1;
  Object.assign(ja, { wysilek: P.wysilek, naboje: bron.magazynek, zapas: MAGAZYNKI }); zapisz();
  const grupy = new Map(); for (const k of z.ladownia) { const n = k.kolor + k.stopien; grupy.set(n, { ...k, n: (grupy.get(n)?.n || 0) + 1 }); }
  const zabierz = (k, n) => { for (let i = 0; i < n; i++) z.ladownia.splice(z.ladownia.findIndex((q) => q.kolor === k.kolor && q.stopien === k.stopien), 1); }, wolny = z.osadzone.indexOf(null);
  okno(el('h1', {}, 'Na pokładzie'), el('p', {}, `Plecak rozładowany, magazynki pełne. Rany ${Math.ceil(ja.rany)} z ${P.rany}${ja.krytyczne ? `, rany krytyczne: ${ja.krytyczne}` : ''}.`),
    el('div', { class: 'rz' }, guzik('Wyjdź', zamknij, true), guzik('Odpocznij i opatrz rany', () => { ja.rany = P.rany; ja.krytyczne = 0; statek(); }, false, ja.rany >= P.rany && !ja.krytyczne), guzik('Przeleć dalej', () => { st.wys = 8; st.vx = st.vy = 0; lec('Spacja w górę, WSAD kierunek, Shift w dół.'); }), guzik('Na orbitę', orbita)),
    el('h2', {}, `${bron.nazwa}: gniazda na kryształy`), z.osadzone.map((k, i) => el('p', { class: 'rz' }, k ? [el('span', { class: 'kr', style: `--k:${KOLORY[k.kolor].hex}` }, `${nazwaK(k)}, ${KOLORY[k.kolor].dziala}`), guzik('Wyjmij', () => { z.ladownia.push(k); z.osadzone[i] = null; statek(); })] : el('span', { class: 'op' }, 'puste gniazdo'))),
    el('h2', {}, 'Ładownia'), grupy.size ? [...grupy.values()].map((k) => el('p', { class: 'rz' }, el('span', { class: 'kr', style: `--k:${KOLORY[k.kolor].hex}` }, `${nazwaK(k)} × ${k.n}`), guzik('Osadź', () => { zabierz(k, 1); z.osadzone[wolny] = { kolor: k.kolor, stopien: k.stopien }; statek(); }, false, wolny < 0), k.stopien < 2 ? guzik(`Połącz 3 w ${STOPNIE[k.stopien + 1]}`, () => { zabierz(k, 3); z.ladownia.push({ kolor: k.kolor, stopien: k.stopien + 1 }); statek(); }, false, k.n < 3) : null)) : el('p', { class: 'op' }, 'Nie ma jeszcze kryształów.'),
    el('h2', {}, 'Ulepszenia ubrania'), Object.entries(ULEPSZENIA).map(([k, u]) => { const n = z.ulepszenia[k], ma = z.lup[u.z] || 0; return el('p', { class: 'rz' }, el('span', {}, `${u.nazwa} ${n} z ${u.maks}, ${u.opis}`), n < u.maks ? guzik(`Zrób: ${u.z} ${ma} z ${u.ile}`, () => { z.lup[u.z] -= u.ile; if (!z.lup[u.z]) delete z.lup[u.z]; z.ulepszenia[k]++; policz(); if (k === 'skora') ja.rany += 2; statek(); }, false, ma < u.ile) : null); }),
    Object.keys(z.lup).length ? el('p', { class: 'op' }, 'Z polowania: ' + Object.entries(z.lup).map(([n, i]) => `${n} × ${i}`).join(', ')) : null);
}
function upadek() {
  if (ja.lezy) return;
  const k = Math.ceil(Math.random() * 100) + ja.krytyczne * 25;
  if (k <= 80) { ja.krytyczne++; ja.lezy = 4; ja.rany = 0; wiesc('Padasz nieprzytomny. Rana krytyczna: każda następna jest groźniejsza, wracaj na statek.', 8000); return; }
  ja.martwy = true; ja.lezy = 1e9; z.ciala.push({ x: ja.x, y: ja.y, imie: karta.imie || 'Poszukiwacz', plecak: ja.plecak.splice(0), lup: ja.lup.splice(0) }); zapisz();
  setTimeout(() => okno(el('h1', {}, `${karta.imie || 'Poszukiwacz'} nie żyje`), el('p', {}, 'Ciało i zawartość plecaka zostają w terenie. Ktoś z załogi musi po nie pójść.'), guzik('Przejmij kompana', () => {
    const n = nowaKarta('gracz'); n.imie = losujImie(n.gatunek); wyglad = { stroj: ['kurtka_technika_gora+kurtka_technika_dol', 'kurtka_oliwkowa_gora+kurtka_oliwkowa_dol', 'przemytnik_kamizelka'][kolega++ % 3], glowa: 'glowy_ludzie', wariant: kolega }; nowaPostac(n); istoty = []; odrodzone.clear(); usiadl(); zamknij(); wiesc(`${n.imie} wychodzi ze statku.`);
  }, true)), 1600);
}

// ---------- Ruch i walka ----------
const kier = () => { if (galka) { const d = Math.hypot(galka.dx, galka.dy); return d < 12 ? [0, 0] : [galka.dx / d, galka.dy / d]; } let x = (kl.has('KeyD') || kl.has('ArrowRight')) - (kl.has('KeyA') || kl.has('ArrowLeft')), y = (kl.has('KeyS') || kl.has('ArrowDown')) - (kl.has('KeyW') || kl.has('ArrowUp')); const d = Math.hypot(x, y) || 1; return [x / d, y / d]; };
function przeszkoda(x, y, r) { if (!S.wolne(x, y)) return true; if (etap === 'ziemia' && Math.abs(x - st.x) < 7 + r && Math.abs(y - st.y) < 4.5 + r) return true; const i = Math.floor(x / 5), j = Math.floor(y / 5); for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) { const o = S.roslina(a, b); if (o && !o.krzew && !podStatkiem(o) && Math.hypot(o.x - x, o.y - y) < 0.45 + r) return true; } return false; }
const podStatkiem = (o) => etap === 'ziemia' && Math.hypot(o.x - st.x, (o.y - st.y) * 1.2) < 15;
function idz(o, dx, dy, r = 0.3) { const przed = o.x + o.y; if (!przeszkoda(o.x + dx, o.y, r)) o.x += dx; if (!przeszkoda(o.x, o.y + dy, r)) o.y += dy; return przed !== o.x + o.y; }
function lot(dt) {
  const [x, y] = kier(), v = 14 + st.wys * 0.35; st.vx += (x * v - st.vx) * dt * 1.6; st.vy += (y * v - st.vy) * dt * 1.6; st.x += st.vx * dt; st.y += st.vy * dt; if (Math.abs(st.vx) > 1) st.lewo = st.vx < 0;
  const wD = kl.has('ShiftLeft') || kl.has('ShiftRight'), wG = kl.has('Space'); st.wys = ogr(st.wys + (wG - wD) * (12 + st.wys * 0.45) * dt, 0, 400);
  if (st.wys <= 4 && wD) { if (mozeSiasc() && Math.hypot(st.vx, st.vy) < 5) { st.wys = 0; usiadl(); } else { st.wys = 4; wiesc(mozeSiasc() ? 'Za szybko. Puść kierunek i siadaj pionowo.' : 'Tu nie usiądziesz: woda, skała albo stromizna.', 1800); } }
}
function stworz() {                                             // istoty przy złożach i stada: stałe miejsca z ziarna, wybite nie wracają
  for (const q of S.zlozaWokol(ja.x, ja.y, 130)) if (q.straznik && !odrodzone.has(q.id)) { odrodzone.add(q.id); dodaj(q.straznik, q.x, q.y, 's' + q.id); }
  const R = 190, i0 = Math.floor(ja.x / R), j0 = Math.floor(ja.y / R);
  for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) { const id = `h${i},${j}`, x = (i + los(ZIARNO, 30, i, j)) * R, y = (j + los(ZIARNO, 31, i, j)) * R, d = Math.hypot(x - ja.x, y - ja.y); if (odrodzone.has(id) || d > 130 || d < 45) continue; odrodzone.add(id); const q = los(ZIARNO, 32, i, j); if (q < 0.4) dodaj(q < 0.1 ? 'wataha' : 'trawnik', x, y, id); }
  istoty = istoty.filter((q) => odl(q, ja) < 260 || (odrodzone.delete(q.gniazdo), false));
}
function dodaj(rodzaj, x, y, gniazdo) { const w = ISTOTY[rodzaj]; for (let n = 0; n < w.stado; n++) { const id = gniazdo + '#' + n; if (z.zabite[id]) continue; const a = n * 2.1; let p = { x: x + Math.cos(a) * 4, y: y + Math.sin(a) * 4 }; if (przeszkoda(p.x, p.y, 0.4)) p = { x, y }; if (S.wolne(p.x, p.y)) istoty.push({ ...p, id, gniazdo, rodzaj, w, rany: w.rany, stan: 'spokoj', kat: a, cel: 0, czeka: 0, krok: 0, dom: { x, y } }); } }
function istota(q, dt) {
  const d = odl(q, ja), zyje = !ja.lezy; q.czeka -= dt; if (q.oglusz > 0) { q.oglusz -= dt; return; }
  if (q.stan === 'spokoj' && zyje && d < q.w.wzrok * (ja.bieg ? 1.4 : ja.cicho ? 0.45 : 1)) for (const o of istoty) if (o.gniazdo === q.gniazdo) o.stan = q.w.zly ? 'goni' : 'ucieka';
  if (q.stan === 'goni' && (!zyje || d > 75)) q.stan = 'spokoj'; if (q.stan === 'ucieka' && d > 60) q.stan = 'spokoj';
  let v = 0; if (q.stan === 'goni') { q.kat = Math.atan2(ja.y - q.y, ja.x - q.x); v = d > 1.5 ? q.w.v : 0; if (d < 1.8 && q.czeka <= 0) { q.czeka = 1.6; ugryz(q); } } else if (q.stan === 'ucieka') { q.kat = Math.atan2(q.y - ja.y, q.x - ja.x); v = q.w.v; } else { if ((q.cel -= dt) < 0) { q.cel = 2 + Math.random() * 4; q.idzie = Math.random() < 0.5; q.kat = odl(q, q.dom) > 12 ? Math.atan2(q.dom.y - q.y, q.dom.x - q.x) : Math.random() * 6.3; } v = q.idzie ? 0.8 : 0; }
  if (v) { const b = q.kat + (q.omija || 0); if (idz(q, Math.cos(b) * v * dt, Math.sin(b) * v * dt, 0.35)) { q.krok += v * dt; if (q.omija) q.omija *= 1 - dt; } else q.omija = (q.omija || (Math.random() < 0.5 ? -1 : 1)) * 1.25; if (Math.abs(q.omija) > 3) q.omija = 0; }
}
function ugryz(q) { const r = rzut({ zdolnosc: 1, bieglosc: q.rodzaj === 'pancerny' ? 2 : 1 }, 2); if (!r.udany) { napis(ja.x, ja.y, 'unik', '#b9c7bd'); return; } const o = Math.max(1, q.w.obr + r.sukcesy - P.pancerz); ja.rany -= o; napis(ja.x, ja.y, '−' + o, '#ff7a66'); praca = null; if (ja.rany <= 0) upadek(); }
function celuj() { const [x, y] = naSwiat(mysz.x, mysz.y); return { x, y }; }
function ogien() {
  if (ja.czeka > 0 || ja.laduje > 0 || ja.lezy) return; if (!ja.naboje) { ja.czeka = 0.6; laduj(); return; } praca = null;
  const c = celuj(), cel = istoty.filter((q) => odl(q, c) < 1.4 + q.w.wys * 0.5).sort((a, b) => odl(a, c) - odl(b, c))[0]; ja.kat = Math.atan2(c.y - ja.y, c.x - ja.x); ja.czeka = bron.tempo * moc(z.osadzone).tempo; ja.strzela = 0.25; ja.naboje--;
  const d = cel ? odl(cel, ja) : 0, t = cel && d <= 90 ? strzal(karta, bron, z.osadzone, d, cel.w.pancerz, zaslona(cel)) : { trafiony: false }, k = cel ? Math.atan2(cel.y - ja.y, cel.x - ja.x) + (t.trafiony ? 0 : (Math.random() < 0.5 ? -1 : 1) * (0.04 + Math.random() * 0.05)) : ja.kat;
  bolty.push({ x: ja.x + Math.cos(k) * 0.7, y: ja.y + Math.sin(k) * 0.7, k, zasieg: t.trafiony ? d : 60, cel: t.trafiony ? cel : null, t });
  for (const q of istoty) if (q.stan === 'spokoj' && odl(q, ja) < 45) q.stan = q.w.zly ? 'goni' : 'ucieka';                   // huk
}
function zaslona(c) { const n = Math.floor(odl(c, ja) / 2); for (let i = 1; i < n; i++) { const x = ja.x + (c.x - ja.x) * i / n, y = ja.y + (c.y - ja.y) * i / n, o = S.roslina(Math.floor(x / 5), Math.floor(y / 5)); if (o && Math.hypot(o.x - x, o.y - y) < 1.2) return 1; } return 0; }
function traf({ cel: q, t }) { q.rany -= t.obr; napis(q.x, q.y, (t.kryt ? 'kryt −' : '−') + t.obr, t.kryt ? '#ffd84a' : '#fff'); if (t.ogluszony) q.oglusz = 2; q.stan = q.w.zly ? 'goni' : 'ucieka'; if (q.rany > 0 || z.zabite[q.id]) return; z.zabite[q.id] = 1; istoty = istoty.filter((o) => o !== q); zapisz(); if (ja.plecak.length + ja.lup.length < PLECAK) { ja.lup.push(q.w.lup); napis(q.x, q.y + 1, q.w.lup, '#cfe3c8'); } }
function laduj() { if (ja.laduje > 0 || ja.naboje === bron.magazynek) return; if (!ja.zapas) { wiesc('Nie masz już magazynków. Nowe są na statku.'); return; } ja.zapas--; ja.laduje = 1.6; }
function skanuj() { if (skan && czas - skan.t < 6) return; skan = { t: czas, x: ja.x, y: ja.y }; const q = S.zlozaWokol(ja.x, ja.y, 600).filter((o) => (z.zebrane[o.id] || 0) < o.ile).sort((a, b) => odl(a, ja) - odl(b, ja)); skan.q = q; const s = ['wschód', 'południowy wschód', 'południe', 'południowy zachód', 'zachód', 'północny zachód', 'północ', 'północny wschód']; wiesc(q[0] ? `Najbliższe skupisko: ${Math.round(odl(q[0], ja))} m, ${s[(Math.round(Math.atan2(q[0].y - ja.y, q[0].x - ja.x) / (Math.PI / 4)) + 8) % 8]}.` : 'W promieniu 600 m nic nie ma. Przeleć dalej.', 7000); }
function skradaj() { ja.cicho = !ja.cicho; wiesc(ja.cicho ? 'Skradasz się: wolniej, ale zwierzęta zauważą cię dopiero z bliska.' : 'Idziesz normalnie.', 2500); }
const przyStatku = () => Math.abs(ja.x - st.x) < 10 && Math.abs(ja.y - st.y) < 10, zlozeObok = () => S.zlozaWokol(ja.x, ja.y, 3.5).find((q) => (z.zebrane[q.id] || 0) < q.ile), cialoObok = () => z.ciala.find((c) => odl(c, ja) < 2.5);
function uzyj() {
  if (ja.lezy) return; const c = cialoObok(), q = zlozeObok();
  if (c) { const miejsce = PLECAK - ja.plecak.length - ja.lup.length; ja.plecak.push(...c.plecak.splice(0, miejsce)); if (!c.plecak.length) { ja.lup.push(...c.lup.splice(0, Math.max(0, PLECAK - ja.plecak.length - ja.lup.length))); z.ciala = z.ciala.filter((o) => o !== c); } zapisz(); wiesc(c.plecak.length ? 'Zabierasz, ile się mieści.' : `Zabierasz rzeczy, które niósł(a) ${c.imie}.`); return; }
  if (q) { if (ja.plecak.length + ja.lup.length >= PLECAK) wiesc('Plecak pełny. Zanieś łup na statek.'); else praca = { q, t: 0 }; return; }
  if (przyStatku()) statek();
}
function wydobyl(q) {                                           // Mechanika na Intelekcie; nieudany rzut obniża jakość i robi hałas
  const r = rzut(pula(karta, 'mechanika'), 1 + q.stopien), s = r.udany ? q.stopien : Math.max(0, q.stopien - 1), k = { kolor: q.kolor, stopien: s }; z.zebrane[q.id] = (z.zebrane[q.id] || 0) + 1; ja.plecak.push(k); zapisz(); napis(ja.x, ja.y, '+ ' + nazwaK(k), KOLORY[k.kolor].hex);
  if (!r.udany) { wiesc(q.stopien ? 'Kryształ pękł przy wyjmowaniu: jakość o stopień niższa.' : 'Wyszło głośno. Coś mogło to usłyszeć.'); for (const o of istoty) if (o.w.zly && odl(o, ja) < 50) o.stan = 'goni'; }
}
function ziemia(dt) {
  for (const k of ['czeka', 'laduje', 'strzela']) if (ja[k] > 0) { ja[k] -= dt; if (k === 'laduje' && ja[k] <= 0) ja.naboje = bron.magazynek; }
  let [x, y] = kier(); ja.lornetka = kl.has('KeyF') && !ja.lezy && !praca; if (ja.lornetka) x = y = 0; ja.bieg = false; ja.idzie = false;
  if (ja.lezy) { ja.lezy -= dt; if (ja.lezy <= 0 && !ja.martwy) { ja.lezy = 0; ja.rany = Math.ceil(P.rany / 3); for (const q of istoty) if (q.stan === 'goni') { q.stan = 'spokoj'; const a = Math.atan2(q.y - ja.y, q.x - ja.x); idz(q, Math.cos(a) * 14, Math.sin(a) * 14); } } else x = y = 0; }
  if ((x || y) && !ja.lezy) { praca = null; ja.bieg = (kl.has('ShiftLeft') || kl.has('ShiftRight')) && ja.wysilek > 0.2 && !(ja.strzela > 0); if (ja.bieg) ja.cicho = false; const v = ja.bieg ? 6.2 : ja.cicho ? 1.7 : 3.4; if (ja.bieg) ja.wysilek -= dt; ja.idzie = idz(ja, x * v * dt, y * v * dt); ja.droga = (ja.droga || 0) + v * dt; if (!(ja.strzela > 0)) ja.kat = Math.atan2(y, x); }
  if (!ja.bieg) ja.wysilek = Math.min(P.wysilek, ja.wysilek + dt * 0.6); if (mysz.wcisnieta && !ja.lornetka) { if (dotyk) namierz(); ogien(); }
  if (praca) { praca.t += dt; if (praca.t > 3) { const q = praca.q; praca = null; wydobyl(q); if ((z.zebrane[q.id] || 0) < q.ile && ja.plecak.length + ja.lup.length < PLECAK) praca = { q, t: 0 }; } }
  if ((ja.sprawdz = (ja.sprawdz || 0) - dt) < 0) { ja.sprawdz = 0.7; stworz(); } for (const q of istoty) istota(q, dt);
  for (const b of bolty) { const v = 70 * dt; b.x += Math.cos(b.k) * v; b.y += Math.sin(b.k) * v; b.zasieg -= v; if (b.zasieg <= 0 && b.cel) traf(b); } bolty = bolty.filter((b) => b.zasieg > 0);
}

// ---------- Obraz ----------
let W = 0, H = 0, skala = 26; const kam = { x: 0, y: 0 };
const naEkran = (x, y, h = 0) => [(x - kam.x) * skala + W / 2, (y - kam.y) * skala * PION + H / 2 - h * skala * 0.85], naSwiat = (x, y) => [(x - W / 2) / skala + kam.x, (y - H / 2) / skala / PION + kam.y];
const kafle = new Map(), KAF = 64; let naKlatke = 0;
function kafel(i, j, n) {                                       // teren: kafel 64 × 2^n m jako obraz 128 px, liczony raz
  const k = `${n}:${i},${j}`; let o = kafle.get(k); if (o) { kafle.delete(k); kafle.set(k, o); return o; } if (naKlatke++ > 3) return null;
  const R = 128, b = KAF * 2 ** n; o = document.createElement('canvas'); o.width = o.height = R; const q = o.getContext('2d'), d = q.createImageData(R, R);
  for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) { const X = (i + (x + 0.5) / R) * b, Y = (j + (y + 0.5) / R) * b, w = S.wys(X, Y), l = S.las(X, Y), c = (S.wys(X + 3, Y + 3) - w) * 900, s = (los(ZIARNO, 40, Math.floor(X * 2), Math.floor(Y * 2)) - 0.5) * 15; let r;
    if (w < S.WODA) { const m = ogr((S.WODA - w) * 9, 0, 1), u = ogr((S.WODA - w) * 130, 0, 1); r = [142 + (62 - 30 * m - 142) * u, 130 + (92 - 34 * m - 130) * u, 98 + (98 - 24 * m - 98) * u]; } else if (w > S.SKALA) r = [112, 110, 104]; else { const m = ogr((l - 0.4) * 4, 0, 1), u = ogr((w - 0.52) * 5, 0, 1); r = [112 - 48 * m + 22 * u, 118 - 34 * m + 2 * u, 68 - 22 * m + 14 * u]; const b = ogr((S.WODA + 0.024 - w) * 90, 0, 1); r = [r[0] + (142 - r[0]) * b, r[1] + (130 - r[1]) * b, r[2] + (98 - r[2]) * b]; }
    const p = (y * R + x) * 4, f = w < S.WODA ? s * 0.2 : s - ogr(c, -26, 26); d.data[p] = r[0] + f; d.data[p + 1] = r[1] + f; d.data[p + 2] = r[2] + f; d.data[p + 3] = 255; }
  q.putImageData(d, 0, 0); kafle.set(k, o); if (kafle.size > 500) kafle.delete(kafle.keys().next().value); return o;
}
function teren() {
  const n = skala > 9 ? 0 : skala > 4 ? 1 : skala > 2 ? 2 : 3, b = KAF * 2 ** n, [x0, y0] = naSwiat(0, 0), [x1, y1] = naSwiat(W, H); naKlatke = 0; g.imageSmoothingEnabled = true;
  for (let j = Math.floor(y0 / b); j <= y1 / b; j++) for (let i = Math.floor(x0 / b); i <= x1 / b; i++) { const o = kafel(i, j, n), [X, Y] = naEkran(i * b, j * b); if (o) g.drawImage(o, X, Y, b * skala + 1, b * skala * PION + 1); }
}
function cien(x, y, r, a = 0.3) { g.fillStyle = `rgba(8,12,8,${a})`; g.beginPath(); g.ellipse(x, y, r, r * 0.42, 0, 0, 7); g.fill(); }
function rysujStatek() { const [x, y] = naEkran(st.x, st.y), s = 19 * skala / 1000, w = 1000 * s, h = 560 * s; cien(x, y + h * 0.18, w * 0.42, ogr(0.5 - st.wys / 900, 0.15, 0.5)); if (!STATEK.naturalWidth) return; g.save(); g.translate(x, y - st.wys * skala * 0.3); if (etap === 'lot' && !st.lewo) g.scale(-1, 1); g.drawImage(STATEK, -w / 2, -h * 0.62, w, h); g.restore(); }
function rysujIstote(q) {                                       // zastępcza sylwetka, póki nie ma malowanych plansz (narzedzia/istoty)
  const [x, y] = naEkran(q.x, q.y), h = q.w.wys * skala, lewo = Math.cos(q.kat) < 0 ? -1 : 1, k = Math.sin(q.krok * 4) * h * 0.14; cien(x, y, h * 0.75); g.save(); g.translate(x, y); g.scale(lewo, 1); g.fillStyle = g.strokeStyle = q.w.barwa; g.lineWidth = h * 0.13; g.lineCap = 'round';
  for (const [a, s] of [[-0.45, 1], [-0.3, -1], [0.35, 1], [0.5, -1]]) { g.beginPath(); g.moveTo(a * h, -h * 0.5); g.lineTo(a * h + k * s, 0); g.stroke(); } g.beginPath(); g.ellipse(0, -h * 0.62, h * 0.68, h * 0.3, -0.05, 0, 7); g.fill(); g.beginPath(); g.ellipse(h * 0.78, -h * 0.75, h * 0.26, h * 0.18, 0.3, 0, 7); g.fill(); if (q.w.zly) { g.fillStyle = '#ffb347'; g.beginPath(); g.arc(h * 0.86, -h * 0.79, Math.max(1.5, h * 0.035), 0, 7); g.fill(); } g.restore();
  if (q.rany < q.w.rany) { g.fillStyle = '#1a1f1b'; g.fillRect(x - 18, y - h * 1.2, 36, 4); g.fillStyle = '#d9593f'; g.fillRect(x - 18, y - h * 1.2, 36 * Math.max(0, q.rany / q.w.rany), 4); }
}
function rysujZloze(q) { const n = q.ile - (z.zebrane[q.id] || 0); if (n <= 0) return; const [x, y] = naEkran(q.x, q.y), s = skala * (0.7 + q.stopien * 0.3), b = KOLORY[q.kolor].hex; const gr = g.createRadialGradient(x, y, 0, x, y, s * 2.4); gr.addColorStop(0, b + '66'); gr.addColorStop(1, b + '00'); g.fillStyle = gr; g.fillRect(x - s * 3, y - s * 3, s * 6, s * 6); for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * 0.42, h = s * (1 + (i % 2) * 0.35), X = x + a * s * 1.3, l = s * 0.17; g.save(); g.translate(X, y); g.rotate(a * 0.7); g.fillStyle = b; g.beginPath(); g.moveTo(-l, 0); g.lineTo(-l, -h * 0.75); g.lineTo(0, -h); g.lineTo(l, -h * 0.75); g.lineTo(l, 0); g.fill(); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, -h * 0.75, l, h * 0.75); g.restore(); } }
function rysujJa() { const [x, y] = naEkran(ja.x, ja.y), poza = ja.lezy ? 'ginie' : praca ? 'kuca' : ja.lornetka ? 'oglada' : ja.strzela > 0 || mysz.wcisnieta ? 'celuje' : ja.idzie ? 'chod' : 'stoi', h = 1.85 * skala; const t = ja.lezy ? (ja.martwy ? 9 : 4 - ja.lezy) : czas; if (!POST.rysuj(g, x, y, h, wyglad.stroj, { ...wyglad, poza, kat: Math.atan2(Math.sin(ja.kat) * PION, Math.cos(ja.kat)), t, droga: ja.droga || 0, klatka: ja.lezy ? undefined : poza === 'chod' ? Math.floor((ja.droga || 0) * 7) % 12 : undefined })) { cien(x, y, h * 0.2); g.fillStyle = '#d8c9a8'; g.fillRect(x - h * 0.1, y - h, h * 0.2, h); } }
function rysuj() {
  const d = Math.min(2, devicePixelRatio || 1); if (cv.width !== innerWidth * d | 0 || cv.height !== innerHeight * d | 0) { cv.width = innerWidth * d; cv.height = innerHeight * d; } W = innerWidth; H = innerHeight; g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#39422f'; g.fillRect(0, 0, W, H);
  const lot = etap !== 'ziemia', cel = lot ? 30 / (1 + st.wys / 22) : ja.lornetka ? 13 : W < 700 ? 24 : 34; skala += (cel - skala) * 0.12; const lk = !lot && ja.lornetka ? Math.atan2((mysz.y - H / 2) / PION, mysz.x - W / 2) : null, o = lot ? st : lk === null ? ja : { x: ja.x + Math.cos(lk) * 55, y: ja.y + Math.sin(lk) * 55 }; kam.x += (o.x - kam.x) * (lot ? 1 : 0.2); kam.y += (o.y - kam.y) * (lot ? 1 : 0.2); if (Math.hypot(o.x - kam.x, o.y - kam.y) > 120) { kam.x = o.x; kam.y = o.y; } teren();
  const [x0, y0] = naSwiat(-120, -60), [x1, y1] = naSwiat(W + 120, H + 340), rzeczy = [];
  if (skala > 2.6) for (let j = Math.floor(y0 / 5); j <= y1 / 5; j++) for (let i = Math.floor(x0 / 5); i <= x1 / 5; i++) { const r = S.roslina(i, j); if (r && !podStatkiem(r) && (skala > 6 || !r.krzew)) rzeczy.push([r.y, () => { const [x, y] = naEkran(r.x, r.y), [a, b, c, e] = (r.krzew ? KRZEWY : DRZEWA)[r.rodzaj], h = r.h * skala * 0.85, w = h * c / e; cien(x, y, w * 0.24, 0.28); const zaslania = !lot && !r.krzew && r.y > ja.y && Math.abs(r.x - ja.x) < w / skala / 2 && r.y - ja.y < r.h * 1.4; g.globalAlpha = zaslania ? 0.35 : 1; if (ROSL.naturalWidth) g.drawImage(ROSL, a, b, c, e, x - w / 2, y - h * 0.97, w, h); g.globalAlpha = 1; }]); }
  if (skala > 4) for (const q of S.zlozaWokol(kam.x, kam.y, W / skala)) rzeczy.push([q.y, () => rysujZloze(q)]); for (const q of istoty) rzeczy.push([q.y, () => rysujIstote(q)]);
  for (const c of z.ciala) if (odl(c, kam) < 60) rzeczy.push([c.y, () => { const [x, y] = naEkran(c.x, c.y); POST.rysuj(g, x, y, 1.85 * skala, 'przemytnik_kurtka', { poza: 'ginie', kat: 1.57, t: 9 }); }]);
  if (etap === 'ziemia') rzeczy.push([ja.y, rysujJa], [st.y + 3, rysujStatek]); rzeczy.sort((a, b) => a[0] - b[0]).forEach((r) => r[1]()); if (lot && etap === 'lot') rysujStatek();
  for (const b of bolty) { const [x, y] = naEkran(b.x, b.y, 1.2), c = Math.cos(b.k) * skala * 0.9, s = Math.sin(b.k) * skala * 0.9 * PION, k = z.osadzone.find(Boolean); g.lineCap = 'round'; for (const [q, f] of [[7, (KOLORY[k?.kolor]?.hex || '#ff5a3c') + '88'], [2.5, '#fff3e6']]) { g.lineWidth = q; g.strokeStyle = f; g.beginPath(); g.moveTo(x - c, y - s); g.lineTo(x, y); g.stroke(); } }
  g.textAlign = 'center'; g.font = '600 16px "Segoe UI",sans-serif'; for (const n of napisy) { const [x, y] = naEkran(n.x, n.y, 2.2 + (1.2 - n.c) * 1.2); g.globalAlpha = Math.min(1, n.c * 2); g.lineWidth = 3; g.strokeStyle = '#000a'; g.strokeText(n.t, x, y); g.fillStyle = n.b; g.fillText(n.t, x, y); } g.globalAlpha = 1;
  if (praca) { const [x, y] = naEkran(ja.x, ja.y, 2.3); g.fillStyle = '#0009'; g.fillRect(x - 30, y, 60, 6); g.fillStyle = KOLORY[praca.q.kolor].hex; g.fillRect(x - 30, y, 20 * praca.t, 6); }
  if (!lot && ja.lornetka) { const r = Math.min(W, H) * 0.47, q = g.createRadialGradient(W / 2, H / 2, r * 0.92, W / 2, H / 2, r * 1.08); q.addColorStop(0, '#0000'); q.addColorStop(1, '#050706f2'); g.fillStyle = q; g.fillRect(0, 0, W, H); }
  if (ja.lezy && etap === 'ziemia') { g.fillStyle = 'rgba(40,0,0,.35)'; g.fillRect(0, 0, W, H); }
}
function pulpit() {
  const E_ = dotyk ? 'Użyj: ' : 'E: ';
  const lot = etap === 'lot', o = lot ? st : ja, R = lot ? 1200 : 320; mg.clearRect(0, 0, 380, 380); mg.strokeStyle = '#4a5850'; mg.lineWidth = 2; for (const r of [60, 120, 186]) { mg.beginPath(); mg.arc(190, 190, r, 0, 7); mg.stroke(); }
  const kropka = (q, b, r) => { let x = (q.x - o.x) / R * 186, y = (q.y - o.y) / R * 186; const d = Math.hypot(x, y); if (d > 178) { x *= 178 / d; y *= 178 / d; r *= 0.7; } mg.fillStyle = b; mg.beginPath(); mg.arc(190 + x, 190 + y, r, 0, 7); mg.fill(); };
  for (const q of lot ? S.zlozaWokol(o.x, o.y, R) : skan?.q || []) if ((z.zebrane[q.id] || 0) < q.ile) kropka(q, KOLORY[q.kolor].hex, 6 + q.stopien * 2); if (!lot) { kropka(st, '#e8ece6', 8); for (const q of istoty) if (q.stan === 'goni') kropka(q, '#ff5a3c', 5); } for (const c of z.ciala) kropka(c, '#9a9a9a', 5); mg.fillStyle = '#e0a83a'; mg.beginPath(); mg.arc(190, 190, 6, 0, 7); mg.fill();
  $('dotyk').hidden = !dotyk || etap === 'orbita' || !$('okno').hidden; for (const b of $('dotyk').children) b.hidden = b.dataset.gdy !== etap;
  if (etap === 'orbita') { $('stan').hidden = true; $('cel').textContent = ''; return; } $('stan').hidden = false;
  const pas = (n, v, m, b) => `${n} ${Math.max(0, Math.ceil(v))} z ${m}<div class="pas"><i style="width:${ogr(v / m, 0, 1) * 100}%;background:${b}"></i></div>`;
  $('stan').innerHTML = lot ? pas('Wysokość w metrach:', st.wys, 400, '#7fb2d6') + `Prędkość ${Math.round(Math.hypot(st.vx, st.vy) * 3.6)} km/h, zagrożenie ${S.zagrozenie(st.x, st.y)} z 5` : pas('Rany', ja.rany, P.rany, '#c9523d') + pas('Wysiłek', ja.wysilek, P.wysilek, '#c9a13d') + `Pistolet: ${ja.laduje > 0 ? 'wymiana' : ja.naboje + ' strzałów'}, magazynki ${ja.zapas}${ja.cicho ? '<br>Skradasz się' : ''}<br>Plecak ${ja.plecak.length + ja.lup.length} z ${PLECAK}${ja.krytyczne ? `<br>Rany krytyczne: ${ja.krytyczne}` : ''}`;
  $('cel').textContent = lot ? (st.wys < 45 ? (mozeSiasc() ? 'Teren nadaje się do lądowania. Shift: siadaj.' : 'Tu nie usiądziesz. Szukaj równego, suchego gruntu.') : 'Leć nad skupiska widoczne na skanerze i zejdź niżej (Shift).') : cialoObok() ? E_ + 'zabierz rzeczy' : zlozeObok() ? (praca ? 'Wydobywasz. Ruch przerywa pracę.' : E_ + 'wydobądź kryształ') : przyStatku() ? E_ + 'wejdź na statek' : dotyk ? 'Skaner pokaże kryształy' : 'Q: skaner';
}

// ---------- Wejście i start ----------
addEventListener('keydown', (e) => { if (!$('okno').hidden) { if (e.code === 'Escape' && etap === 'ziemia' && !ja.martwy) zamknij(); return; } if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); kl.add(e.code); if (e.repeat || etap !== 'ziemia') return; if (e.code === 'KeyE') uzyj(); if (e.code === 'KeyQ') skanuj(); if (e.code === 'KeyR') laduj(); if (e.code === 'KeyC') skradaj(); });
addEventListener('keyup', (e) => kl.delete(e.code)); addEventListener('blur', () => { kl.clear(); mysz.wcisnieta = false; });
addEventListener('pointermove', (e) => { mysz.x = e.clientX; mysz.y = e.clientY; }); cv.addEventListener('pointerdown', (e) => { mysz.x = e.clientX; mysz.y = e.clientY; if (etap === 'ziemia') mysz.wcisnieta = true; }); addEventListener('pointerup', () => { mysz.wcisnieta = false; });
// Dotyk: lewa połowa ekranu to gałka ruchu, po prawej przyciski. Strzał sam wybiera najbliższy cel.
let dotyk = false, galka = null;
function namierz() { const q = istoty.filter((o) => odl(o, ja) < 45).sort((a, b) => (b.stan === 'goni') - (a.stan === 'goni') || odl(a, ja) - odl(b, ja))[0]; [mysz.x, mysz.y] = q ? naEkran(q.x, q.y) : naEkran(ja.x + Math.cos(ja.kat) * 12, ja.y + Math.sin(ja.kat) * 12); }
function przyciski() {
  dotyk = true; const trzymaj = (t, kod, gdy) => { const b = guzik(t); b.dataset.gdy = gdy; b.onpointerdown = (e) => { e.preventDefault(); kod === 'ogien' ? (mysz.wcisnieta = true) : kl.add(kod); }; b.onpointerup = b.onpointercancel = b.onpointerleave = () => { kod === 'ogien' ? (mysz.wcisnieta = false) : kl.delete(kod); }; return b; }, raz = (t, f) => { const b = guzik(t, f); b.dataset.gdy = 'ziemia'; return b; };
  $('dotyk').replaceChildren(trzymaj('W górę', 'Space', 'lot'), trzymaj('W dół', 'ShiftLeft', 'lot'), raz('Skaner', skanuj), raz('Skradanie', skradaj), raz('Magazynek', laduj), trzymaj('Bieg', 'ShiftLeft', 'ziemia'), raz('Użyj', uzyj), trzymaj('Strzał', 'ogien', 'ziemia'));
}
cv.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') return; mysz.wcisnieta = false; if (!dotyk) przyciski(); if (e.clientX < innerWidth * 0.6) galka = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; });
addEventListener('pointermove', (e) => { if (galka?.id === e.pointerId) { galka.dx = e.clientX - galka.x; galka.dy = e.clientY - galka.y; } });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { if (galka?.id === e.pointerId) galka = null; });
function krok(dt) { czas += dt; if (!$('okno').hidden) return; if (etap === 'lot') lot(dt); else if (etap === 'ziemia') ziemia(dt); for (const n of napisy) n.c -= dt; napisy = napisy.filter((n) => n.c > 0); }
let ost = performance.now(), pt = 0; function klatka(t) { krok(Math.min(0.05, (t - ost) / 1000)); ost = t; rysuj(); if (t - pt > 120) { pt = t; pulpit(); } requestAnimationFrame(klatka); }
try { const o = await fetch(new URL('../api/?a=kreator_stan', import.meta.url), { credentials: 'same-origin', headers: { 'X-Datapad': '1' } }), d = o.ok && await o.json(); if (d?.karta) { karta = normalizujKarte(d.karta); const a = d.wyglad || d.karta.awatar; if (a) { const [gl, w] = String(a.glowa || '').split(':'), s = a.caly || `${a.gora}+${a.dol}`; if (s.split('+').every((n) => POST.spis[n])) wyglad = { stroj: s, glowa: gl, wariant: Number(w || 0), skora: POST.spis[gl]?.skora ? a.skora : undefined }; } } } catch { /* bez serwera: postać próbna */ }
if (matchMedia('(pointer:coarse)').matches) przyciski();
nowaPostac(karta); orbita(); requestAnimationFrame(klatka);
if (['localhost', '127.0.0.1'].includes(location.hostname)) globalThis.WYPRAWA = { wyglad: () => wyglad, P: () => P, S, z, st, ja, krok, kl, mysz, uzyj, skanuj, naEkran, dodaj, istoty: () => istoty, etap: () => etap };      // próby z konsoli
