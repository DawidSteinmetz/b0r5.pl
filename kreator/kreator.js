// Kreator postaci dla nowych graczy. W grze otwiera go aplikacja js/aplikacje/kreator.js (ramka), postać zapisuje na koncie api/kreator.php;
// bez serwera albo bez zalogowania strona też działa, ale zostaje tylko szkic w przeglądarce. Wygląd składa z plansz (js/rdzen/postacie.js), karta i rachunek PD
// pochodzą z js/rdzen/eote.js. Bohater rusza się płynnie (plynny.js), a stroje bez modelu rysują się z plansz. Nowa głowa albo strój w assets/postacie/spis.js pojawia się tu sam. Opis: narzedzia/kreator/OPIS.md.
import { CECHY, GATUNKI, KARIERY, SPECJALIZACJE, TALENTY, TALENT, UMIEJ, UMIEJETNOSCI, ZOBOWIAZANIA, MOTYWACJE, nowaKarta, cechyGatunku, limityDarmowych, darmoweRangi, pochodne, rachunekPD, karieraPostaci, kosztCechy, losujImie } from '../js/rdzen/eote.js';
import { ostra } from './ostrosc.js';
import * as plynny from './plynny.js';

// Tło: obraz 1920 × 1080. Stopy bohatera stoją w punkcie (x, y), a wzrost to liczba px obrazu. Podmiana tła: zmień plik.
const TLO = { plik: '../assets/kreator/podest-wzor.png', w: 1920, h: 1080, x: 960, y: 772, wzrost: 400 };
// Stroje, które są tylko modelem (js/rdzen/plynne.js), bez plansz: [nazwa, krój, premium]. Bez WebGL 2 znikają z listy.
// Premium widzi tylko gracz z przydziałem (STROJE_PREMIUM w api/kreator.php, tam też jest właściwa blokada).
const TYLKO_MODEL = { mundur_bialy: ['Biały mundur', 'm', true], mundur_bialy_pancerz: ['Biały mundur z pancerzem', 'm', true], pancerz_peleryna: ['Pancerz z peleryną', 'm', true], pancerz_zlocony: ['Pancerz złocony', 'k', true] };
for (const [n, [, plec, premium]] of Object.entries(TYLKO_MODEL)) for (const warstwa of ['gora', 'dol']) globalThis.POSTACIE.spis[`${n}_${warstwa}`] = { wys: 1, glowa: false, warstwa, plec, plansze: {}, model: true, premium };
const P = globalThis.POSTACIE, $ = (id) => document.getElementById(id), los = (l) => l[Math.floor(Math.random() * l.length)];
const KLUCZ = 'b0r5-kreator', GAT = ['czlowiek', 'bith', 'bothanin', 'rodianin', 'trandoshanin', 'twilek'], KAR = Object.keys(KARIERY).filter((k) => !KARIERY[k].poziomy);
const SKORY = ['#4f94b8', '#4f949c', '#5f9a58', '#8a6fb0', '#b5577a', '#c0503f', '#d08a3c', '#c9b26a', '#8d8f96'];
const POZY = [['stoi', 'Stoi'], ['chod', 'Idzie'], ['celuje', 'Celuje'], ['kuca', 'Kuca']];
const RANGA_MAKS = 2;                                    // najwyższa ranga umiejętności na start, ta sama w api/kreator.php
const OPIS_CECHY = { krzepa: 'siła, walka wręcz, próg ran i pancerz', zwinnosc: 'strzelanie, skradanie, pilotaż', intelekt: 'mechanika, medycyna, komputery', spryt: 'percepcja, przetrwanie, oszustwo',
  wola: 'dyscyplina, czujność, próg wysiłku', prezencja: 'urok, negocjacje, przywództwo' };

// ---------- Spis części ----------
const OGONKI = { barman: 'Strój barmana', kombinezon_mechanika: 'Kombinezon mechanika', koszula_kremowa: 'Koszula kremowa', kurtka_bordowa: 'Kurtka bordowa', kurtka_granatowa: 'Kurtka granatowa', kurtka_oliwkowa: 'Kurtka oliwkowa',
  kurtka_pomaranczowa: 'Kurtka pomarańczowa', kurtka_rdzawa: 'Kurtka rdzawa', kurtka_rozpieta: 'Kurtka rozpięta', kurtka_technika: 'Kurtka technika', mundur_ochrony: 'Mundur ochrony', tunika_biala: 'Tunika biała', blekitna: 'Błękitny strój',
  ciemna: 'Ciemny strój', jasna: 'Jasny strój', liberia: 'Liberia', recepcja: 'Strój recepcji', robocza: 'Strój roboczy', cywil: 'Cywil', oficer: 'Oficer desantu', oficer_floty: 'Oficer floty',
  przemytnik_kamizelka: 'Przemytnik w kamizelce', przemytnik_kurtka: 'Przemytnik w kurtce', szturmowiec: 'Szturmowiec' };
const rdzen = (n) => n.replace(/_(gora|dol)$/, ''), nazwa = (n) => OGONKI[rdzen(n)] || TYLKO_MODEL[rdzen(n)]?.[0] || rdzen(n).replace(/_/g, ' ').replace(/^./, (z) => z.toUpperCase());
const S = P.spis, szkic = (n) => (S[n].szkic ? 1 : 0), stojace = (n) => P.dobierz(n, 'stoi');
const warstwa = (w) => Object.keys(S).filter((n) => S[n].warstwa === w).sort((a, b) => szkic(a) - szkic(b) || a.localeCompare(b));
const CALE = Object.keys(S).filter((n) => !S[n].warstwa && !S[n].plansze.glowa && !S[n].plansze.glowy && stojace(n)).sort();
const model = (n) => n.split('+').some((c) => S[c]?.model), maModel = (n) => plynny.umie(`${n.replace(/_dol$/, '_gora')}+${n.replace(/_gora$/, '_dol')}`) || !!S[n].model;
const pasuja = (g, d) => ((S[g].model || S[d].model) && maModel(g) && maModel(d)) || Object.keys(S[g].plansze).some((p) => (p === 'podstawowa' || p === 'ruch') && S[d].plansze[p]);
const wKroju = (n, plec) => (S[n].plec || plec) === plec;
// Głowa: "nazwa" (plansza jednej osoby) albo "glowy_ludzie:nr" (starsza plansza z ośmioma osobami).
const STARE = { m: [0, 1, 2, 3, 7], k: [4, 5, 6] };
const glowy = (gat, plec) => [...P.osoby(plec, gat === 'czlowiek' ? '' : gat), ...(gat === 'czlowiek' && S.glowy_ludzie ? STARE[plec].map((i) => `glowy_ludzie:${i}`) : [])];
const glowyPremium = (gat, plec) => P.osoby(plec, gat === 'czlowiek' ? '' : gat, true);      // osobna półka, poza losowaniem

// ---------- Stan ----------
let e = null, w = null;                                  // karta EotE i wygląd
const widok = { kier: 0, poza: 'stoi', zakladka: 'gora', obcyKroj: false, t0: performance.now(), plynny: true, kat: Math.PI / 2 };
const GESTY = 'barman_gora+barman_dol';                  // płynny strój bez własnej planszy bezczynności bierze gesty z tego wpisu spisu
const naPlynnie = (n) => (widok.plynny || model(n)) && plynny.gotowy(n);
function nowy() {
  e = nowaKarta('gracz'); w = { plec: los(['k', 'm']), glowa: '', gora: '', dol: '', caly: '', skora: SKORY[1] }; widok.chce = w.plec; widok.wlasneImie = false;
  ustawGatunek('czlowiek', true); ustawKariere('odkrywca'); losujUbranie(); e.imie = losujImie(e.gatunek);
}
// Każdy gatunek ma inne cechy na start, więc podniesione wracają do jego wartości. Reszta wyborów zostaje, a powrót do gatunku oddaje to, co miał.
const pamiecGat = {};
function ustawGatunek(g, start = false) {
  if (!start && g === e.gatunek) return;
  const z = (f) => Object.keys(e.umiejetnosci).filter((k) => e.umiejetnosci[k][f]), baza = cechyGatunku(e.gatunek), podniesione = !start && CECHY.some(([k]) => e.cechy[k] > baza[k]);
  if (!start) pamiecGat[e.gatunek] = { cechy: { ...e.cechy }, wD: z('wD'), wG: z('wG') };
  const bylo = start ? null : pamiecGat[g], t = GATUNKI[g].talent; e.gatunek = g; e.cechy = bylo ? { ...bylo.cechy } : cechyGatunku(g);
  for (const u of Object.values(e.umiejetnosci)) { delete u.wD; delete u.wG; } for (const f of ['wD', 'wG']) for (const k of bylo?.[f] || []) (e.umiejetnosci[k] ||= {})[f] = true;
  e.talenty = e.talenty.filter((q) => !q.gatunku && q.nazwa !== t); if (t) e.talenty.unshift({ nazwa: t, poziom: TALENT[t]?.poziom || 1, ranga: 1, gatunku: true });
  przelicz(); while (rachunekPD(e).zostalo < 0 && e.talenty.some((q) => !q.gatunku)) e.talenty.pop();
  const p = widok.chce || w.plec; w.plec = glowy(g, p).length ? p : p === 'k' ? 'm' : 'k'; w.glowa = los(glowy(g, w.plec)); if (w.gora && !w.caly && !(wKroju(w.gora, w.plec) && wKroju(w.dol, w.plec))) losujUbranie();
  if (podniesione && !bylo) wiesc(`${GATUNKI[g].nazwa} ma inne cechy na start, więc rozdaj je od nowa. Pozostałe wybory zostały.`);
}
function ustawPlec(p) { if (p === w.plec) return; widok.chce = w.plec = p; w.glowa = los(glowy(e.gatunek, p)); if (!w.caly && !(wKroju(w.gora, p) && wKroju(w.dol, p))) losujUbranie(); }
function ustawKariere(k) { e.kariera = k; e.specjalizacje = [KARIERY[k].specjalizacje[0]]; for (const u of Object.values(e.umiejetnosci)) { delete u.wK; delete u.wS; delete u.wD; } przelicz(); }
function losujUbranie() {
  const g = warstwa('gora').filter((n) => wKroju(n, w.plec) && !szkic(n) && !S[n].model); ustawGore(los(g)); const d = warstwa('dol').filter((n) => wKroju(n, w.plec) && !szkic(n) && !S[n].model && pasuja(w.gora, n)); if (Math.random() < 0.5) w.dol = los(d);
}
function ustawGore(n) {                                  // dół musi mieć te same pozy: gdy nie pasuje, wchodzi dół z tego samego kompletu
  w.caly = ''; w.gora = n; if (S[n].model) { w.dol = `${rdzen(n)}_dol`; return; } if (!S[w.dol] || S[w.dol].model) w.dol = '';
  if (w.dol && pasuja(n, w.dol) && wKroju(w.dol, w.plec) && szkic(w.dol) === szkic(n)) return;
  const para = `${rdzen(n)}_dol`, l = warstwa('dol').filter((d) => pasuja(n, d)); w.dol = l.includes(para) ? para : l.find((d) => wKroju(d, w.plec)) || l[0];
}
const stroj = () => w.caly || `${w.gora}+${w.dol}`;
const glowaO = (g = w.glowa) => { const [n, i] = g.split(':'); return { glowa: n, wariant: Number(i || 0), skora: S[n]?.skora ? w.skora : undefined }; };
const wlasnaGlowa = () => !!w.caly && S[w.caly].glowa;

// Rangi na start są tylko darmowe: dalej rosną z praktyki, a nie za PD (ustalenie z PROJEKT.md wypraw).
function przelicz() {
  const spec = new Set(e.specjalizacje.flatMap((s) => SPECJALIZACJE[s].umiejetnosci)), kar = new Set(karieraPostaci(e).umiejetnosci), g = GATUNKI[e.gatunek];
  for (const [k] of UMIEJETNOSCI) {
    const u = (e.umiejetnosci[k] ||= {}); if (!kar.has(k)) delete u.wK; if (!spec.has(k)) delete u.wS; if (kar.has(k) || spec.has(k)) delete u.wD; if (!g.wybor?.includes(k)) delete u.wG;
    for (const f of ['wS', 'wK', 'wD']) if (darmoweRangi(e, k) > RANGA_MAKS) delete u[f];
    u.ranga = darmoweRangi(e, k); if (!u.ranga) delete e.umiejetnosci[k];
  }
}
const ileWzietych = (f) => Object.values(e.umiejetnosci).filter((u) => u[f]).length;

// ---------- Miniatury: rysuje je ten sam kod co bohatera, gdy wczyta się plansza ----------
let czekaja = [], wszystkie = [];
function miniatura(c, co, o) { const m = { c, co, o }; czekaja.push(m); wszystkie.push(m); }
function gotowaCzesc() { for (const m of wszystkie) if (!m.plynna && !czekaja.includes(m) && plynny.umie(m.co)) czekaja.push(m); if (!widok.maPlynne) { widok.maPlynne = true; pokaz(); } }      // doszła siatka: miniatury stroju rysują się od nowa
function wczytana(n, o) { const g = o.glowa; return S[n.split('+')[0]].glowa || !!(P.obraz(g, 'glowa') || P.obraz(g, 'glowy')); }
function rysujMiniatury() {
  const t0 = performance.now(); czekaja = czekaja.filter((m) => {
    if (!m.c.isConnected) return false; if (performance.now() - t0 > 12) return true;
    const r = m.c.getBoundingClientRect(); if (!r.width || r.bottom < -200 || r.top > innerHeight + 200) return true;
    const d = Math.min(2, devicePixelRatio || 1), W = Math.round(r.width * d), H = Math.round(r.height * d); if (m.c.width !== W || m.c.height !== H) { m.c.width = W; m.c.height = H; }
    if (!wczytana(m.co, m.o)) return true; const g = m.c.getContext('2d'); g.clearRect(0, 0, W, H); g.imageSmoothingQuality = 'high';
    const h = m.o.zblizenie ? H * 2.9 : H * 0.84, y = m.o.zblizenie ? H * 0.45 + h * 0.85 : H * 0.95;
    if (naPlynnie(m.co)) { plynny.rysuj(g, W / 2, y, h, m.co, { ...m.o, z: plynny.ruchPozy({}, 'stoi', 0, 0), kat: Math.PI * 0.72, t: 1 }); m.plynna = true; return false; }
    return !P.rysuj(g, W / 2, y, h, m.co, { poza: 'stoi', kat: Math.PI * 0.75, t: 1, klatka: 0, bezCienia: true, ...m.o });
  });
}

// ---------- Panele ----------
const el = (t, a = {}, ...d) => { const x = document.createElement(t); for (const [k, v] of Object.entries(a)) { if (k === 'class') x.className = v; else if (k === 'klik') x.addEventListener('click', v); else if (k === 'zmiana') x.addEventListener('change', v); else if (k in x && typeof v === 'boolean') x[k] = v; else if (v !== undefined) x.setAttribute(k, v); } x.append(...d.flat().filter((q) => q !== null && q !== undefined && q !== false)); return x; };
const tyt = (t, m, zle) => el('h2', {}, t, m ? el('small', { class: zle ? 'zle' : '' }, m) : null);
const guzik = (t, wybrany, klik, a = {}) => el('button', { type: 'button', 'aria-pressed': String(!!wybrany), klik, ...a }, t);
function kafel(opis, wybrany, klik, co, o) { const c = el('canvas'), b = el('button', { type: 'button', 'aria-pressed': String(wybrany), 'aria-label': opis, title: opis, klik }, c); miniatura(c, co, o); return b; }
const zmien = (f) => () => { f(); pokaz(); };

function panelWygladu() {
  const g = GATUNKI[e.gatunek], cialo = w.caly && !S[w.caly].glowa ? w.caly : `${w.gora}+${w.dol}`, plcie = ['k', 'm'].filter((p) => glowy(e.gatunek, p).length), kroj = (n) => widok.obcyKroj || wKroju(n, w.plec) || n === w.gora || n === w.dol;
  const polka = (l, kl, wybr, f, skl) => el('div', { class: 'siatka ub' + kl }, l.map((n) => kafel(nazwa(n), n === wybr, zmien(() => f(n)), skl(n), glowaO())));
  const ub = (l, ...r) => { const pr = l.filter((n) => S[n].premium); return [pr.length ? [tyt('Ubranie premium', 'tylko dla ciebie'), polka(pr, ' premium', ...r), tyt('Pozostałe')] : null, polka(l.filter((n) => !S[n].premium), '', ...r)].flat(); };
  const para = (n) => { const d = `${rdzen(n)}_dol`; return `${n}+${S[d] ? d : warstwa('dol').find((q) => pasuja(n, q) && wKroju(q, S[n].plec || w.plec))}`; };
  const premium = glowyPremium(e.gatunek, w.plec), polkaGlow = (l, opis, kl = '') => el('div', { class: 'siatka' + kl }, l.map((n, i) => kafel(`${opis} ${i + 1}`, n === w.glowa && !wlasnaGlowa(), zmien(() => { w.glowa = n; if (wlasnaGlowa()) { w.caly = ''; if (!w.gora) losujUbranie(); } }), cialo, { ...glowaO(n), zblizenie: true })));
  return [
    el('h1', {}, 'Kto leci z kurierem?'),
    tyt('Gatunek'), el('div', { class: 'rz' }, GAT.map((k) => guzik(GATUNKI[k].nazwa, k === e.gatunek, zmien(() => { ustawGatunek(k); if (!widok.wlasneImie) e.imie = losujImie(k); })))), el('p', { class: 'opis' }, g.opis),
    tyt('Płeć'), el('div', { class: 'rz' }, [['k', 'Kobieta'], ['m', 'Mężczyzna']].map(([p, n]) => guzik(n, p === w.plec, zmien(() => ustawPlec(p)), { disabled: !plcie.includes(p), title: plcie.includes(p) ? undefined : 'Nie ma jeszcze takiej głowy' }))),
    tyt('Głowa', wlasnaGlowa() ? 'ten strój ma własną głowę' : ''), polkaGlow(glowy(e.gatunek, w.plec), 'Głowa'), premium.length ? [tyt('Głowa premium'), polkaGlow(premium, 'Głowa premium', ' premium')] : null,
    glowaO().skora && !wlasnaGlowa() ? [tyt('Kolor skóry'), el('div', { class: 'rz barwy' }, SKORY.map((b, i) => guzik('', b === w.skora, zmien(() => (w.skora = b)), { style: `--b:${b}`, 'aria-label': `Odcień ${i + 1}` })))] : null,
    tyt('Ubranie', w.caly ? nazwa(w.caly) : widok.zakladka === 'dol' ? nazwa(w.dol) : nazwa(w.gora)),
    el('div', { class: 'rz', style: 'margin-bottom:8px' }, [['gora', 'Góra'], ['dol', 'Dół'], ['caly', 'Cały strój']].map(([k, n]) => guzik(n, widok.zakladka === k, zmien(() => (widok.zakladka = k))))),
    widok.zakladka === 'gora' ? ub(warstwa('gora').filter(kroj), w.caly ? '' : w.gora, ustawGore, para)
      : widok.zakladka === 'dol' ? ub(warstwa('dol').filter((n) => kroj(n) && pasuja(w.gora, n)), w.caly ? '' : w.dol, (n) => { w.caly = ''; w.dol = n; }, (n) => `${w.gora}+${n}`)
        : ub(CALE, w.caly, (n) => (w.caly = n), (n) => n),
    widok.zakladka !== 'caly' ? el('label', { class: 'zn' }, el('input', { type: 'checkbox', checked: widok.obcyKroj, zmiana: zmien(() => (widok.obcyKroj = !widok.obcyKroj)) }), w.plec === 'k' ? 'Pokaż też męski krój' : 'Pokaż też damski krój') : null,
    el('p', {}, guzik('Losuj wygląd', false, zmien(() => { w.glowa = los(glowy(e.gatunek, w.plec)); w.skora = los(SKORY); losujUbranie(); }))),
  ];
}
function panelKarty() {
  const g = GATUNKI[e.gatunek], baza = cechyGatunku(e.gatunek), r = rachunekPD(e), poch = pochodne(e), lim = limityDarmowych(e), kar = karieraPostaci(e).umiejetnosci, spec = SPECJALIZACJE[e.specjalizacje[0]].umiejetnosci;
  const wybor = (opis, lista, akt, f) => el('label', { class: 'pole' }, el('span', {}, opis), el('select', { zmiana: (z) => { f(z.target.value); pokaz(); } }, lista.map(([k, n]) => el('option', { value: k, selected: k === akt }, n))));
  const umiej = (tytul, klucze, pole, ile) => { const ma = ileWzietych(pole); return [tyt(tytul, `${ma} z ${ile}`), el('div', { class: 'rz um' }, klucze.map((k) => { const u = e.umiejetnosci[k] || {}, n = u.ranga || 0; return guzik([UMIEJ[k].nazwa, n ? el('i', { 'aria-label': `ranga ${n}` }, '●'.repeat(n)) : null], u[pole], zmien(() => { const q = (e.umiejetnosci[k] ||= {}); if (q[pole]) delete q[pole]; else { if (pole === 'wG') for (const x of Object.values(e.umiejetnosci)) delete x.wG; q[pole] = true; } przelicz(); }), { disabled: !u[pole] && (n >= RANGA_MAKS || (ma >= ile && pole !== 'wG')), title: !u[pole] && n >= RANGA_MAKS ? `Na start najwyżej ranga ${RANGA_MAKS}` : undefined }); }))]; };
  const imie = el('input', { type: 'text', maxlength: '40', autocomplete: 'off' }); imie.value = e.imie; imie.disabled = konto.imieStale; imie.addEventListener('input', () => { e.imie = imie.value; widok.wlasneImie = !!imie.value.trim(); szkicuj(); });
  const maT = (n) => e.talenty.find((t) => t.nazwa === n);
  return [
    el('div', { class: 'imie' }, el('label', { class: 'pole' }, el('span', {}, 'Imię i nazwisko'), imie), konto.imieStale ? null : guzik('Losuj', false, zmien(() => { e.imie = losujImie(e.gatunek); widok.wlasneImie = false; }))),
    el('p', { class: 'opis' }, konto.imieStale ? 'Imię postaci zmienia już tylko MG.' : 'Pod tym imieniem zobaczą Cię inni gracze.'),
    el('div', { class: 'dwa' }, wybor('Kariera', KAR.map((k) => [k, KARIERY[k].nazwa]), e.kariera, ustawKariere), wybor('Specjalizacja', KARIERY[e.kariera].specjalizacje.map((k) => [k, SPECJALIZACJE[k].nazwa]), e.specjalizacje[0], (k) => { e.specjalizacje = [k]; przelicz(); })),
    tyt('Cechy', '+1 kosztuje 10 PD × nowa wartość'),
    el('div', { class: 'cechy' }, CECHY.map(([k, n]) => { const v = e.cechy[k], kosz = kosztCechy(v + 1); return el('div', { class: 'cecha' }, el('span', {}, n, el('small', {}, OPIS_CECHY[k])), guzik('−', false, zmien(() => e.cechy[k]--), { disabled: v <= baza[k], 'aria-label': `${n}: mniej` }), el('b', {}, String(v)), guzik('+', false, zmien(() => e.cechy[k]++), { disabled: v >= 5 || kosz > r.zostalo, 'aria-label': `${n}: więcej`, title: v < 5 ? `${kosz} PD` : 'najwyżej 5' })); })),
    el('div', { class: 'liczby' }, [['Próg ran', poch.rany], ['Próg wysiłku', poch.wysilek], ['Pancerz', poch.pancerz]].map(([n, v]) => el('span', {}, n, ' ', el('b', {}, String(v))))),
    el('p', { class: 'opis' }, 'Próg ran mówi, ile obrażeń wytrzymasz, próg wysiłku, na ile starczy Ci sił. Pancerz odejmuje się od każdego trafienia.'),
    umiej('Umiejętności z kariery', kar, 'wK', lim.kariera), umiej('Umiejętności ze specjalizacji', spec, 'wS', lim.specjalizacja),
    lim.dowolne ? umiej('Dowolne spoza zawodu', UMIEJETNOSCI.map(([k]) => k).filter((k) => !kar.includes(k) && !spec.includes(k)), 'wD', lim.dowolne) : null, g.wybor ? umiej('Dar gatunku', g.wybor, 'wG', 1) : null,
    g.umiejetnosc ? el('p', { class: 'opis' }, `Ranga od gatunku: ${UMIEJ[g.umiejetnosc].nazwa}.`) : null, el('p', { class: 'opis' }, 'Kolejne rangi przyjdą z praktyki, nie za PD.'),
    tyt('Talenty', '5 PD każdy'),
    el('div', { class: 'talenty' }, TALENTY.filter(([, p]) => p === 1).map(([n, p, , o]) => { const t = maT(n); return guzik([el('b', {}, n), el('span', {}, t?.gatunku ? `${o} Dar gatunku.` : o)], t, zmien(() => { if (t) e.talenty = e.talenty.filter((q) => q !== t); else e.talenty.push({ nazwa: n, poziom: p, ranga: 1 }); }), { disabled: !!t?.gatunku || (!t && r.zostalo < 5) }); })),
    tyt('Dlaczego przyjmuje tę robotę?'),
    el('div', { class: 'dwa', style: 'margin:0 0 20px' }, wybor('Zobowiązanie', ZOBOWIAZANIA.map((z) => [z, z]), e.zobowiazanie.typ, (z) => (e.zobowiazanie.typ = z)), wybor('Motywacja', Object.entries(MOTYWACJE).flatMap(([t, l]) => l.map((s) => [`${t}|${s}`, `${t}: ${s}`])), `${e.motywacja.typ}|${e.motywacja.szczegol}`, (z) => { [e.motywacja.typ, e.motywacja.szczegol] = z.split('|'); })),
    konto.zamkniete ? null : el('p', {}, guzik('Zacznij od nowa', false, odNowa)),
    el('div', { id: 'stopka', class: r.zostalo < 0 ? 'zle' : '' }, el('div', {}, el('b', {}, String(r.zostalo)), ` z ${r.start} PD`), konto.zamkniete ? el('span', { class: 'opis' }, 'Postać zatwierdzona. Zmiany wprowadza MG.') : el('button', { type: 'button', klik: zapisz }, 'Zatwierdź postać')),
  ];
}
function pokaz() {
  szkicuj();
  czekaja = []; wszystkie = []; for (const [id, f] of [['wyglad', panelWygladu], ['karta', panelKarty]]) {
    const p = $(id), y = p.scrollTop, akt = p.contains(document.activeElement) ? [...p.querySelectorAll('button,input,select')].indexOf(document.activeElement) : -1;
    p.replaceChildren(...f().flat(2).filter(Boolean)); p.scrollTop = y; if (akt >= 0) p.querySelectorAll('button,input,select')[akt]?.focus({ preventScroll: true });
  }
  const maP = (z) => ((widok.plynny || model(stroj())) && plynny.umie(stroj())) || P.dobierz(stroj(), z) === z;      // model ma wszystkie pozy, plansze szkiców tylko część
  if (!maP(widok.poza)) widok.poza = 'stoi';
  const um = plynny.umie(stroj()); $('plynny').disabled = !um || model(stroj()); $('plynny').setAttribute('aria-pressed', String(um && (widok.plynny || model(stroj())))); $('plynny').title = um ? 'Ruch liczony na bieżąco zamiast rysowanych klatek' : 'Ten strój ma tylko rysowane klatki';
  $('pozy').replaceChildren(...POZY.map(([k, n]) => guzik(n, widok.poza === k, zmien(() => { widok.poza = k; widok.t0 = performance.now(); }), { disabled: !maP(k), title: maP(k) ? undefined : 'Ten strój nie ma takiej pozy' })));
}
function wiesc(t, ms = 4000) { const x = $('wiesc'); x.textContent = t; x.hidden = false; clearTimeout(wiesc.t); wiesc.t = setTimeout(() => (x.hidden = true), ms); }
function braki() {
  const lim = limityDarmowych(e), b = []; if (!e.imie.trim()) b.push('imię');
  const n = lim.kariera - ileWzietych('wK') + lim.specjalizacja - ileWzietych('wS') + lim.dowolne - ileWzietych('wD') + (GATUNKI[e.gatunek].wybor && !ileWzietych('wG') ? 1 : 0); if (n > 0) b.push(`umiejętności do wybrania: ${n}`); return b;
}
// Okno z pytaniem: tak → true. Zwykły <dialog>, więc Esc i klawiatura działają same.
function pytanie(tytul, tresc, tak, nie) {
  return new Promise((gotowe) => {
    const d = el('dialog', { 'aria-label': tytul }, el('h1', {}, tytul), tresc, el('div', { class: 'rz koniec' }, nie ? el('button', { type: 'button', klik: () => d.close('') }, nie) : null, el('button', { type: 'button', class: 'glowny', klik: () => d.close('tak') }, tak)));
    d.addEventListener('close', () => { d.remove(); gotowe(d.returnValue === 'tak'); }); document.body.append(d); d.showModal();
  });
}
async function odNowa() {
  if (!(await pytanie('Zacząć od nowa?', [el('p', {}, 'Wygląd, cechy, umiejętności i talenty tego szkicu znikną.')], 'Zacznij od nowa', 'Zostaw'))) return;
  const imie = e.imie; for (const k in pamiecGat) delete pamiecGat[k]; nowy(); if (konto.imieStale) e.imie = imie; pokaz();
}
function podsumowanie() {
  const r = rachunekPD(e), poch = pochodne(e), wiersz = (n, v) => [el('dt', {}, n), el('dd', {}, v)];
  return [
    el('dl', {}, wiersz('Kim jest', `${GATUNKI[e.gatunek].nazwa}, ${karieraPostaci(e).nazwa}, ${SPECJALIZACJE[e.specjalizacje[0]].nazwa}`), wiersz('Cechy', CECHY.map(([k, n]) => `${n} ${e.cechy[k]}`).join(', ')), wiersz('Progi', `rany ${poch.rany}, wysiłek ${poch.wysilek}, pancerz ${poch.pancerz}`),
      wiersz('Umiejętności', UMIEJETNOSCI.filter(([k]) => e.umiejetnosci[k]?.ranga).map(([k, n]) => `${n} ${e.umiejetnosci[k].ranga}`).join(', ')), wiersz('Talenty', e.talenty.map((t) => t.nazwa).join(', ') || 'brak'), wiersz('Dlaczego leci', `${e.zobowiazanie.typ}, ${e.motywacja.szczegol}`)),
    r.zostalo >= 5 ? el('p', { class: 'uwaga' }, `Masz jeszcze ${r.zostalo} PD. Cechy podniesiesz tylko teraz, później PD kupują już same talenty.`) : null,
    el('p', { class: 'opis' }, 'Po zatwierdzeniu zmiany wprowadza MG.'),
  ].filter(Boolean);
}
let wysyla = false;
async function zapisz() {
  if (wysyla) return; const b = braki(); if (b.length) { wiesc(`Jeszcze brakuje: ${b.join(', ')}.`); return; } e.imie = e.imie.trim().replace(/\s+/g, ' ');
  if (!(await pytanie(e.imie, podsumowanie(), 'Zatwierdź postać', 'Jeszcze zmieniam'))) return;
  wysyla = true; const o = await serwer('kreator_zapisz', { karta: e, wyglad: w }); wysyla = false;
  if (!o.ok) { wiesc(`${o.powod} Szkic czeka w tej przeglądarce.`, 8000); return; }
  try { localStorage.removeItem(klucz()); } catch { /* bez pamięci */ } konto.zamkniete = true; pokaz();
  await pytanie(`${e.imie} jest w grze`, [el('p', {}, 'Kartę i wygląd znajdziesz w aplikacji „Karta postaci”.'), o.d.wyprawa ? el('p', { class: 'uwaga' }, o.d.wyprawa) : null].filter(Boolean), 'Wejdź do gry');
  if (parent !== window) parent.postMessage({ zrodlo: 'kreator', typ: 'gotowa' }, location.origin); else location.href = '../';
}

// ---------- Konto i szkic ----------
// Szkic zapisuje się sam po każdej zmianie, osobno dla każdego konta. Po zatwierdzeniu postać jest już na serwerze.
const konto = { uid: '', swiat: 'gra', zamkniete: false, imieStale: false, gotowe: false }, klucz = () => KLUCZ + (konto.uid ? `:${konto.uid}` : '') + (konto.swiat === 'gra' ? '' : `:${konto.swiat}`);
function szkicuj() { if (konto.gotowe && !konto.zamkniete) try { localStorage.setItem(klucz(), JSON.stringify({ wersja: 1, karta: e, wyglad: w })); } catch { /* bez pamięci szkicu nie będzie */ } }
async function serwer(akcja, dane) {
  try {
    const o = await fetch(new URL(`../api/?a=${akcja}`, import.meta.url), { method: dane ? 'POST' : 'GET', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Datapad': '1', ...(dane ? { 'X-Swiat': konto.swiat } : {}) }, body: dane && JSON.stringify(dane) }), d = await o.json().catch(() => null);
    if (!dane) konto.swiat = o.headers.get('X-Swiat')?.split(';')[0] || 'gra';      // świat wybrany przy otwarciu kreatora (api/instancje.php)
    return o.ok && d ? { ok: true, d } : { ok: false, powod: o.status === 401 ? 'Zaloguj się w HOLOLINK, żeby zatwierdzić postać.' : d?.blad || 'Serwer gry nie odpowiada.' };
  } catch { return { ok: false, powod: 'Brak łącza z serwerem gry.' }; }
}
function przyjmij(z) {
  if (z?.wersja !== 1 || !GATUNKI[z.karta?.gatunek] || !KAR.includes(z.karta.kariera) || !z.wyglad) return false; if (z.wyglad.caly ? !S[z.wyglad.caly] : !S[z.wyglad.glowa?.split(':')[0]]) return false;
  e = { ...nowaKarta('gracz'), ...z.karta, cechy: { ...z.karta.cechy }, umiejetnosci: { ...z.karta.umiejetnosci } }; w = z.wyglad; widok.chce = w.plec; widok.wlasneImie = !!e.imie; przelicz(); if (!w.caly && !(S[w.gora] && S[w.dol])) losujUbranie(); return true;      // strój, którego już nie wolno nosić, nie kasuje szkicu
}
function wczytaj(k) { try { return przyjmij(JSON.parse(localStorage.getItem(k))); } catch { return false; } }
async function postac() {
  const { d } = await serwer('kreator_stan'), zKonta = () => !!d?.wyglad && przyjmij({ wersja: 1, karta: d.karta, wyglad: d.wyglad }); let jest;
  const lokalnie = !d && ['localhost', '127.0.0.1'].includes(location.hostname);      // podgląd z plików, bez serwera gry
  for (const n of Object.keys(S)) if (S[n].model && S[n].premium && !lokalnie && !d?.stroje?.includes(rdzen(n))) delete S[n];
  if (d) { konto.uid = d.konto; konto.zamkniete = !d.moze; konto.imieStale = d.imie_stale; }
  if (konto.zamkniete) jest = zKonta(); else jest = wczytaj(klucz()) || zKonta() || (konto.uid && wczytaj(KLUCZ));
  if (!jest) { nowy(); if (d?.imie) { e.imie = d.imie; widok.wlasneImie = true; } } if (konto.imieStale) e.imie = d.karta?.imie || d.imie;
  konto.gotowe = true;
}

// ---------- Podest ----------
const cv = $('plotno'), ctx = cv.getContext('2d'), tlo = new Image(); tlo.src = new URL(TLO.plik, import.meta.url).href;
function klatka(t) {
  requestAnimationFrame(klatka); const d = Math.min(2, devicePixelRatio || 1), W = Math.round(cv.clientWidth * d), H = Math.round(cv.clientHeight * d); if (!W || !H) return; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const s = Math.max(W / TLO.w, H / TLO.h), ox = W / 2 - TLO.x * s, oy = Math.min(0, Math.max(H - TLO.h * s, H * 0.72 - TLO.y * s));
  ctx.fillStyle = '#0b0d10'; ctx.fillRect(0, 0, W, H); ctx.imageSmoothingQuality = 'high'; if (tlo.complete && tlo.naturalWidth) ctx.drawImage(tlo, ox, oy, TLO.w * s, TLO.h * s);
  const n = stroj(), o = glowaO(), x = ox + TLO.x * s, y = oy + TLO.y * s, h = TLO.wzrost * s, kat = Math.PI / 2 + widok.kier * Math.PI / 4, dt = Math.min(0.1, (t - (widok.t || t)) / 1000); widok.t = t; let poza = widok.poza, czas = (t - widok.t0) / 1000;
  if (poza === 'stoi') { const z = P.zajecie(naPlynnie(n) && !P.ma(n, 'bezczynnosc') ? GESTY : n, false, czas, 1); if (z) { poza = z.poza; czas = z.t; } }
  if (!chwyt) widok.kat += ((widok.cel ?? widok.kat) - widok.kat) * (1 - Math.exp(-dt * 11));
  if (wczytana(n, o) && naPlynnie(n)) {
    const z = plynny.ruchPozy(ruch, poza, czas, t / 1000); cienBohatera(x, y, h); plynny.rysuj(ctx, x, y, h, n, { ...o, z, kat: widok.kat, t: t / 1000, widokGlowy });
  } else if (wczytana(n, o)) bohater(n, { ...o, poza, kat, t: czas, faza: widok.poza === 'chod' ? czas * 6.2 : undefined }, x, y, h);
  rysujMiniatury();
}
const ruch = {}, widokGlowy = {};                       // pamięć bohatera: ostatnia poza i widok głowy, do płynnych przejść
function cienBohatera(x, y, h) { ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.4); const g = ctx.createRadialGradient(h * 0.03, 0, 0, h * 0.03, 0, h * 0.24); g.addColorStop(0, 'rgba(10,7,4,.62)'); g.addColorStop(0.5, 'rgba(10,7,4,.34)'); g.addColorStop(1, 'rgba(10,7,4,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(h * 0.03, 0, h * 0.24, 0, 7); ctx.fill(); ctx.restore(); }
// Klatka pozy zmienia się kilka razy na sekundę, więc wyostrzony obrazek z pamięci starcza na wiele klatek ekranu.
function bohater(n, o, x, y, h) {
  const z = P.POZY[o.poza], tempo = z.marsz ? 12 : (z.tempo || 1), ost = ostra(n, { ...o, t: Math.floor(o.t * tempo + 0.001) / tempo + 0.001, faza: o.faza === undefined ? undefined : Math.floor(o.faza / Math.PI * 4) * Math.PI / 4 + 0.01 }, Math.min(560, h), kluczKlatki(n, o, tempo));
  cienBohatera(x, y, h);
  if (ost) { const s = h / Math.min(560, Math.round(h)); ctx.drawImage(ost.cv, x - ost.x * s, y - ost.y * s, ost.cv.width * s, ost.cv.height * s); }
}
function kluczKlatki(n, o, tempo) {
  const z = P.POZY[o.poza], mod = z.kolej ? z.kolej.length : z.n, nr = o.faza === undefined ? Math.floor(o.t * tempo + 0.001) % mod : Math.floor(o.faza / Math.PI * 4) % 8;
  return [o.poza, o.kat.toFixed(2), nr, o.glowa, o.wariant, o.skora].join();
}
// widok.kier: jeden z 8 kierunków plansz, widok.kat: dowolny kąt płynnego bohatera, widok.cel: kąt, do którego się obraca.
const obroc = (v) => { widok.cel = (Math.round((widok.cel ?? widok.kat) / (Math.PI / 4)) + v) * Math.PI / 4; kierZKata(widok.cel); };
const kierZKata = (k) => { widok.kier = ((Math.round((k - Math.PI / 2) / (Math.PI / 4)) % 8) + 8) % 8; };
$('plynny').addEventListener('click', () => { widok.plynny = !widok.plynny; pokaz(); });
document.querySelectorAll('[data-a="obrot"]').forEach((b) => b.addEventListener('click', () => obroc(Number(b.dataset.v))));
let chwyt = null; cv.addEventListener('pointerdown', (z) => { chwyt = { x: z.clientX }; cv.setPointerCapture(z.pointerId); });
cv.addEventListener('pointermove', (z) => { if (!chwyt) return; widok.kat -= (z.clientX - chwyt.x) * 0.011; chwyt.x = z.clientX; widok.cel = widok.kat; kierZKata(widok.kat); });
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => (chwyt = null));
addEventListener('keydown', (z) => { if (/INPUT|SELECT/.test(z.target.tagName)) return; if (z.key === 'ArrowLeft') obroc(-1); if (z.key === 'ArrowRight') obroc(1); });

await postac(); pokaz(); requestAnimationFrame(klatka); plynny.start(gotowaCzesc).then((jest) => {
  if (!jest) { for (const n of Object.keys(S)) if (S[n].model) delete S[n]; if (!S[w.gora] || !S[w.dol]) losujUbranie(); }
  pokaz();
});
