// Kreator postaci dla nowych graczy. W grze otwiera go aplikacja js/aplikacje/kreator.js (ramka), postać zapisuje na koncie api/kreator.php;
// konsola MG (gm/generator.js) otwiera go z ?mg=1 dla kart graczy i NPC i sama zapisuje wynik. Bez serwera albo bez zalogowania strona też działa, ale zostaje tylko szkic w przeglądarce. Wygląd składa z plansz (js/rdzen/postacie.js), karta i rachunek PD
// pochodzą z js/rdzen/eote.js. Bohater rusza się płynnie (plynny.js), a stroje bez modelu rysują się z plansz. Nowa głowa albo strój w assets/postacie/spis.js pojawia się tu sam. Opis: narzedzia/kreator/OPIS.md.
import { CECHY, GATUNKI, KARIERY, SPECJALIZACJE, TALENTY, TALENT, UMIEJ, UMIEJETNOSCI, ZOBOWIAZANIA, MOTYWACJE, nowaKarta, cechyGatunku, limityDarmowych, darmoweRangi, pochodne, rachunekPD, karieraPostaci, kosztCechy, kosztRangi, kosztTalentu, kosztSpecjalizacji, umiejetnosciKariery, specjalizacjaKariery, normalizujKarte, losujImie, TRYBY, SZABLONY, zSzablonu } from '../js/rdzen/eote.js';
import { ostra } from './ostrosc.js';
import * as plynny from './plynny.js';
import { CYWILE, wariantyCywila } from '../js/rdzen/cywile.js';
import { CENNIK, kosztUbrania, cenaKompletu } from '../js/rdzen/ubrania.js';

// Tło: obraz 1920 × 1080. Stopy bohatera stoją w punkcie (x, y), a wzrost to liczba px obrazu. Podmiana tła: zmień plik.
const TLO = { plik: '../assets/kreator/podest-wzor.png', w: 1920, h: 1080, x: 960, y: 772, wzrost: 400 };
// Stroje, które są tylko modelem (js/rdzen/plynne.js), bez plansz: [nazwa, krój, premium]. Bez WebGL 2 znikają z listy.
// Premium widzi tylko gracz z przydziałem (STROJE_PREMIUM w api/kreator.php, tam też jest właściwa blokada).
const TYLKO_MODEL = { przemytnik: ['Kamizelka przemytnika', 'm', false], mundur_bialy: ['Biały mundur', 'm', true], mundur_bialy_pancerz: ['Biały mundur z pancerzem', 'm', true], mundur_moffa: ['Mundur galowy Moffa', 'm', true], pancerz_moffa: ['Pancerz taktyczny Moffa', 'm', true], mundur_kapitana: ['Mundur galowy kapitana floty', 'm', true], pancerz_kapitana: ['Pancerz taktyczny kapitana floty', 'm', true], mundur_porucznika: ['Mundur galowy porucznika', 'm', true], pancerz_porucznika: ['Pancerz taktyczny porucznika', 'm', true], pancerz_peleryna: ['Pancerz z peleryną', 'm', true], pancerz_zlocony: ['Pancerz złocony', 'k', true] };
Object.assign(TYLKO_MODEL, {
  suknia_herbaciana: ['Suknia herbaciana', 'k', false],
  suknia_aksamitna: ['Suknia aksamitna', 'k', false],
  suknia_plisowana: ['Suknia z plisowaną spódnicą', 'k', false],
  garnitur_kupca: ['Garnitur kupca', null, false],
  garnitur_aksamitny: ['Garnitur aksamitny', null, false],
  garnitur_szyty: ['Garnitur szyty na miarę', null, false],
  suknia_mieszczanki: ['Suknia bogatej mieszczanki', 'k', false],
  suknia_balowa: ['Ekskluzywna suknia balowa', 'k', false],
  szata_senatorska: ['Uroczysty strój senatora', null, false],
  kreacja_historyczna: ['Kreacja historyczna', 'k', false],
  elita_dowodca: ['Elita zielona: dowódca', null, true],
  elita_liniowy: ['Elita zielona: żołnierz liniowy', null, true],
  elita_zwiadowca: ['Elita zielona: zwiadowca', null, true],
  elita_ciezki: ['Elita zielona: ciężki', null, true],
});
for (const c of CYWILE) for (const w of wariantyCywila(c)) TYLKO_MODEL[w.id] = [w.nazwa, null, false];
for (const [n, [, plec, premium]] of Object.entries(TYLKO_MODEL)) for (const warstwa of ['gora', 'dol']) globalThis.POSTACIE.spis[`${n}_${warstwa}`] = { wys: 1, glowa: false, warstwa, plec, plansze: {}, model: true, premium };
const P = globalThis.POSTACIE, $ = (id) => document.getElementById(id), los = (l) => l[Math.floor(Math.random() * l.length)];
const KLUCZ = 'b0r5-kreator', GAT = ['czlowiek', 'bith', 'bothanin', 'rodianin', 'trandoshanin', 'twilek', 'shistavanen'], KAR = Object.keys(KARIERY).filter((k) => !KARIERY[k].poziomy);
const SKORY = ['#4f94b8', '#4f949c', '#5f9a58', '#8a6fb0', '#b5577a', '#c0503f', '#d08a3c', '#c9b26a', '#8d8f96'];
const POZY = [['stoi', 'Stoi'], ['chod', 'Idzie'], ['celuje', 'Celuje'], ['kuca', 'Kuca']];
const RANGA_KUPIONA = 5, SPEC_MAKS = 5;                  // postać z PD zdobytymi w grze, też jak w api/kreator.php
const RANGA_MAKS = 2;                                    // najwyższa ranga umiejętności na start, ta sama w api/kreator.php
const OPIS_CECHY = { krzepa: 'siła, walka wręcz, próg ran i pancerz', zwinnosc: 'strzelanie, skradanie, pilotaż', intelekt: 'mechanika, medycyna, komputery', spryt: 'percepcja, przetrwanie, oszustwo',
  wola: 'dyscyplina, czujność, próg wysiłku', prezencja: 'urok, negocjacje, przywództwo' };

// ---------- Spis części ----------
const OGONKI = { barman: 'Strój barmana', kombinezon_mechanika: 'Kombinezon mechanika', koszula_kremowa: 'Koszula kremowa', kurtka_bordowa: 'Kurtka bordowa', kurtka_granatowa: 'Kurtka granatowa', kurtka_oliwkowa: 'Kurtka oliwkowa',
  kurtka_pomaranczowa: 'Kurtka pomarańczowa', kurtka_rdzawa: 'Kurtka rdzawa', kurtka_rozpieta: 'Kurtka rozpięta', kurtka_technika: 'Kurtka technika', mundur_ochrony: 'Mundur ochrony', tunika_biala: 'Tunika biała', blekitna: 'Błękitny strój',
  ciemna: 'Ciemny strój', jasna: 'Jasny strój', liberia: 'Liberia', recepcja: 'Strój recepcji', robocza: 'Strój roboczy', cywil: 'Cywil', oficer: 'Oficer desantu', oficer_floty: 'Oficer floty',
  przemytnik_kamizelka: 'Przemytnik w kamizelce', przemytnik_kurtka: 'Przemytnik w kurtce', szturmowiec: 'Szturmowiec' };
// Gatunek z ciałem z modelu (GATUNKI.cialo, np. Shistavanen): głowa, futro i strój są jednym strojem modelu, bez wyboru głowy i ubrania.
// Gatunek premium (GATUNKI.premium) ma przydział jak strój premium (STROJE_PREMIUM w api/kreator.php): bez przydziału znika z listy gatunków.
for (const c of new Set(Object.values(GATUNKI).map((g) => g.cialo).filter(Boolean))) { const s = globalThis.POSTACIE.spis; for (const w of ['gora', 'dol']) s[`${c}_${w}`] = { wys: 1, glowa: false, warstwa: w, plansze: {}, model: true, cialo: true, premium: !!GATUNKI[c]?.premium }; s[c] = { wys: 1, glowa: false, plansze: {}, model: true, cialo: true, premium: !!GATUNKI[c]?.premium }; }
const rdzen = (n) => n.replace(/_(gora|dol)$/, ''), nazwa = (n) => OGONKI[rdzen(n)] || TYLKO_MODEL[rdzen(n)]?.[0] || rdzen(n).replace(/_/g, ' ').replace(/^./, (z) => z.toUpperCase());
const S = P.spis, szkic = (n) => (S[n].szkic ? 1 : 0), stojace = (n) => P.dobierz(n, 'stoi');
const warstwa = (w) => Object.keys(S).filter((n) => S[n].warstwa === w && !S[n].cialo).sort((a, b) => szkic(a) - szkic(b) || a.localeCompare(b));
const CALE = Object.keys(S).filter((n) => !S[n].warstwa && !S[n].plansze.glowa && !S[n].plansze.glowy && stojace(n)).sort();
const model = (n) => n.split('+').some((c) => S[c]?.model), maModel = (n) => plynny.umie(`${n.replace(/_dol$/, '_gora')}+${n.replace(/_gora$/, '_dol')}`) || !!S[n].model;
const SUKNIE = new Set(['suknia_mieszczanki', 'suknia_balowa', 'kreacja_historyczna', 'szata_senatorska', 'suknia_herbaciana', 'suknia_aksamitna', 'suknia_plisowana']);
const pasuja = (g, d) => {
  if (!S[g] || !S[d]) return false;
  if (SUKNIE.has(rdzen(g)) || SUKNIE.has(rdzen(d))) return rdzen(g) === rdzen(d);
  return ((S[g].model || S[d].model) && maModel(g) && maModel(d)) || Object.keys(S[g].plansze).some((p) => (p === 'podstawowa' || p === 'ruch') && S[d].plansze[p]);
};
const wKroju = (n, plec) => (S[n].plec || plec) === plec;
// Głowa: "nazwa" (plansza jednej osoby) albo "glowy_ludzie:nr" (starsza plansza z ośmioma osobami).
const STARE = { m: [0, 1, 2, 3, 7], k: [4, 5, 6] };
const glowy = (gat, plec) => [...P.osoby(plec, gat === 'czlowiek' ? '' : gat).filter((n) => !S[n].modelGlowy), ...(gat === 'czlowiek' && S.glowy_ludzie ? STARE[plec].map((i) => `glowy_ludzie:${i}`) : [])];
const glowyModelowe = (gat, plec) => P.osoby(plec, gat === 'czlowiek' ? '' : gat).filter((n) => S[n].modelGlowy);
const glowyPremium = (gat, plec) => P.osoby(plec, gat === 'czlowiek' ? '' : gat, true);      // osobna półka, poza losowaniem

// ---------- Stan ----------
const npc = () => e.tryb !== 'gracz', zaPD = () => !npc() && (konto.mg || konto.zdobyte > 0);      // zaPD: rangi, dalsze talenty i specjalizacje kupuje się za PD
const kariery = () => [...KAR, ...(konto.mg || konto.stopien !== null ? ['kadet'] : [])];            // Flota: tylko karta, która już w niej jest, albo MG
const talentyKreatora = () => TALENTY.filter(([n, p]) => (konto.mg ? p > 0 || npc() : p > 0 && n !== 'Poświęcenie'));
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
  if (npc()) { e.gatunek = g; const p = widok.chce || w.plec; w.plec = glowy(g, p).length ? p : p === 'k' ? 'm' : 'k'; w.glowa = los(glowy(g, w.plec)); if (w.gora && !w.caly && !(wKroju(w.gora, w.plec) && wKroju(w.dol, w.plec))) losujUbranie(); ubierzGatunek(g); return; }
  const z = (f) => Object.keys(e.umiejetnosci).filter((k) => e.umiejetnosci[k][f]), baza = cechyGatunku(e.gatunek), podniesione = !start && CECHY.some(([k]) => e.cechy[k] > baza[k]);
  if (!start) pamiecGat[e.gatunek] = { cechy: { ...e.cechy }, wD: z('wD'), wG: z('wG') };
  const bylo = start ? null : pamiecGat[g], t = GATUNKI[g].talent; e.gatunek = g; e.cechy = bylo ? { ...bylo.cechy } : cechyGatunku(g);
  for (const u of Object.values(e.umiejetnosci)) { delete u.wD; delete u.wG; } for (const f of ['wD', 'wG']) for (const k of bylo?.[f] || []) (e.umiejetnosci[k] ||= {})[f] = true;
  e.talenty = e.talenty.filter((q) => !q.gatunku && q.nazwa !== t); if (t) e.talenty.unshift({ nazwa: t, poziom: TALENT[t]?.poziom || 1, ranga: 1, gatunku: true });
  przelicz(); while (!zaPD() && rachunekPD(e).zostalo < 0 && e.talenty.some((q) => !q.gatunku)) e.talenty.pop();
  const p = widok.chce || w.plec; w.plec = glowy(g, p).length ? p : p === 'k' ? 'm' : 'k'; w.glowa = los(glowy(g, w.plec)); if (w.gora && !w.caly && !(wKroju(w.gora, w.plec) && wKroju(w.dol, w.plec))) losujUbranie(); ubierzGatunek(g);
  if (podniesione && !bylo) wiesc(`${GATUNKI[g].nazwa} ma inne cechy na start, więc rozdaj je od nowa. Pozostałe wybory zostały.`);
}
const gatDostepny = (k) => !GATUNKI[k].premium || !!S[`${GATUNKI[k].cialo || k}_gora`];      // bez przydziału postac() usuwa ze spisu jego strój
function ubierzGatunek(g) { const c = GATUNKI[g].cialo; if (c) { w.glowa = c; w.caly = ''; w.gora = `${c}_gora`; w.dol = `${c}_dol`; } else if (S[w.gora]?.cialo) losujUbranie(); }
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
const kr = (n) => `${Number(n).toLocaleString('pl-PL')} kr`;
function problemZakupu() {
  const { koszt } = kosztUbrania(w, konto.portfel.posiadane);
  return koszt === null ? 'Wybrane ubranie nie jest w cenniku.' : koszt > konto.portfel.kredyty ? 'Za mało kredytów na wybrane ubranie.' : '';
}
function podgladZakupu() {
  const { koszt } = kosztUbrania(w, konto.portfel.posiadane), id = (w.caly || w.gora || '').replace(/_(gora|dol)$/, '');
  const opis = CENNIK.kreacje[id];
  return el('div', { class: 'zakup-ubran' },
    el('p', {}, `Portfel ${kr(konto.portfel.kredyty)} · zakup ${koszt === null ? '—' : kr(koszt)}`),
    el('p', { class: problemZakupu() ? 'zle' : 'opis' }, problemZakupu() || `Po zakupie zostanie ${kr(konto.portfel.kredyty - koszt)}.`),
    opis ? el('p', { class: 'opis' }, [opis.zakres, opis.opis].filter(Boolean).join(' · ')) : null);
}
const glowaO = (g = w.glowa) => { const [n, i] = g.split(':'); return { glowa: n, wariant: Number(i || 0), skora: S[n]?.skora ? w.skora : undefined }; };
const wlasnaGlowa = () => !!w.caly && S[w.caly].glowa;

// Rangi na start są tylko darmowe: dalej rosną z praktyki, a nie za PD (ustalenie z PROJEKT.md wypraw).
function przelicz() {
  if (npc()) { for (const k of Object.keys(e.umiejetnosci)) if (!e.umiejetnosci[k].ranga) delete e.umiejetnosci[k]; return; }
  (e.pd ||= {}).zdobyte = konto.zdobyte; (e.zobowiazanie.dodatki ||= { pd: 0, kr: 0 }).pd = konto.dodatki; if (e.kariera === 'kadet') e.poziom_kariery = konto.stopien ?? 0; else delete e.poziom_kariery;
  const wolno = karieraPostaci(e).specjalizacje; if (!wolno.includes(e.specjalizacje[0])) e.specjalizacje[0] = wolno[0];
  e.specjalizacje = [...new Set(e.specjalizacje)].filter((s, i) => !i || (zaPD() && (konto.mg || SPECJALIZACJE[s].kariera !== 'kadet' || wolno.includes(s))));
  const spec = new Set(SPECJALIZACJE[e.specjalizacje[0]].umiejetnosci), zawod = umiejetnosciKariery(e), kar = new Set(karieraPostaci(e).umiejetnosci), g = GATUNKI[e.gatunek];
  for (const [k] of UMIEJETNOSCI) {
    const u = (e.umiejetnosci[k] ||= {}); if (!kar.has(k)) delete u.wK; if (!spec.has(k)) delete u.wS; if (zawod.has(k)) delete u.wD; if (!g.wybor?.includes(k)) delete u.wG;
    for (const f of ['wS', 'wK', 'wD']) if (darmoweRangi(e, k) > RANGA_MAKS) delete u[f];
    const wolne = darmoweRangi(e, k); u.kup = zaPD() ? Math.max(0, Math.min(u.kup || 0, RANGA_KUPIONA - wolne)) : 0; u.ranga = wolne + u.kup; if (!u.kup) delete u.kup; if (!u.ranga) delete e.umiejetnosci[k];
  }
}
const ileWzietych = (f) => Object.values(e.umiejetnosci).filter((u) => u[f]).length;

// ---------- Miniatury: rysuje je ten sam kod co bohatera, gdy wczyta się plansza ----------
let czekaja = [], wszystkie = [];
function miniatura(c, co, o) { const m = { c, co, o }; czekaja.push(m); wszystkie.push(m); }
function gotowaCzesc() { for (const m of wszystkie) if (!m.plynna && !czekaja.includes(m) && plynny.umie(m.co)) czekaja.push(m); if (!widok.maPlynne) { widok.maPlynne = true; pokaz(); } }      // doszła siatka: miniatury stroju rysują się od nowa
function wczytana(n, o) { const g = o.glowa; if (S[g]?.modelGlowy) return plynny.umie(n) && plynny.glowaGotowa(o, n); return S[n.split('+')[0]].glowa || !!S[n.split('+')[0]].cialo || !!(P.obraz(g, 'glowa') || P.obraz(g, 'glowy')); }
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
  const nat = !!S[w.glowa?.split(':')[0]]?.modelGlowy, g = GATUNKI[e.gatunek], cialo = w.caly && !S[w.caly].glowa ? w.caly : `${w.gora}+${w.dol}`, plcie = ['k', 'm'].filter((p) => glowy(e.gatunek, p).length || glowyModelowe(e.gatunek, p).length), kroj = (n) => (!nat || maModel(n)) && (widok.obcyKroj || wKroju(n, w.plec) || n === w.gora || n === w.dol);
  const polka = (l, kl, wybr, f, skl) => el('div', { class: 'siatka ub' + kl }, l.map((n) => {
    const cena = cenaKompletu(rdzen(n)), opis = nazwa(n) + (cena === undefined ? '' : ` · komplet ${kr(cena)}`);
    return kafel(opis, n === wybr, zmien(() => f(n)), skl(n), glowaO());
  }));
  const ub = (l, ...r) => {
    const pr = l.filter((n) => S[n].premium), miesz = l.filter((n) => !S[n].premium && CENNIK.mieszczanskie.includes(rdzen(n)));
    const reszta = l.filter((n) => !S[n].premium && !miesz.includes(n));
    return [
      pr.length ? [tyt('Ubranie premium', konto.mg ? 'przydział w Kontach' : 'tylko dla ciebie'), polka(pr, ' premium', ...r)] : null,
      miesz.length ? [tyt('Stroje mieszczańskie'), polka(miesz, '', ...r)] : null,
      reszta.length ? [pr.length || miesz.length ? tyt('Pozostałe') : null, polka(reszta, '', ...r)] : null,
    ].flat();
  };
  const para = (n) => { const d = `${rdzen(n)}_dol`; return `${n}+${S[d] ? d : warstwa('dol').find((q) => pasuja(n, q) && wKroju(q, S[n].plec || w.plec))}`; };
  const premium = glowyPremium(e.gatunek, w.plec), polkaGlow = (l, opis, kl = '') => el('div', { class: 'siatka' + kl }, l.map((n, i) => kafel(`${opis} ${i + 1}`, n === w.glowa && !wlasnaGlowa(), zmien(() => { w.glowa = n; if (wlasnaGlowa()) { w.caly = ''; if (!w.gora) losujUbranie(); } }), cialo, { ...glowaO(n), zblizenie: true })));
  const portrety = glowyModelowe(e.gatunek, w.plec), wybierzPortret = (n) => {
    w.glowa = n;
    if (w.caly || !plynny.umie(stroj())) ustawGore('cywil_mieszczanin_1_gora');
    widok.plynny = true;
  };
  return [
    el('h1', {}, konto.garderoba ? 'Garderoba' : konto.mg || zaPD() ? 'Wygląd postaci' : 'Kto leci z kurierem?'),
    ...konto.garderoba ? [] : [tyt('Gatunek'), el('div', { class: 'rz' }, GAT.filter(gatDostepny).map((k) => guzik(GATUNKI[k].nazwa, k === e.gatunek, zmien(() => { ustawGatunek(k); if (!widok.wlasneImie) e.imie = losujImie(k); }), GATUNKI[k].premium ? { class: 'premium', title: konto.mg ? 'Gatunek premium: przydział w Kontach' : 'Gatunek premium, tylko dla ciebie' } : {}))), el('p', { class: 'opis' }, g.opis)],
    ...g.cialo ? [tyt('Wygląd'), el('p', { class: 'opis' }, `${g.nazwa}: całe ciało z modelu 3D, z głową, futrem, ogonem i strojem gatunku. Głowa obraca się z ruchem.`), plynny.umie(`${g.cialo}_gora+${g.cialo}_dol`) ? null : el('p', { class: 'opis' }, 'Model tego gatunku się nie wczytał. Jeśli tak zostaje: na serwerze jest starsza wersja js/rdzen/plynne.js albo kreator/plynny.js (wgraj je razem z sw.js i odśwież stronę Ctrl+F5) albo ta przeglądarka nie ma WebGL 2.')] : [tyt('Płeć'), el('div', { class: 'rz' }, [['k', 'Kobieta'], ['m', 'Mężczyzna']].map(([p, n]) => guzik(n, p === w.plec, zmien(() => ustawPlec(p)), { disabled: !plcie.includes(p), title: plcie.includes(p) ? undefined : 'Nie ma jeszcze takiej głowy' }))),
    tyt('Głowa', wlasnaGlowa() ? 'ten strój ma własną głowę' : ''), polkaGlow(glowy(e.gatunek, w.plec), 'Głowa'), premium.length ? [tyt('Głowa premium'), polkaGlow(premium, 'Głowa premium', ' premium')] : null,
    portrety.length ? [tyt('Portrety 3D', 'Głowy z szyją'), el('div', { class: 'siatka' }, portrety.map((n) => kafel(S[n].nazwa, w.glowa === n && !wlasnaGlowa(), zmien(() => wybierzPortret(n)), `cywil_mieszczanin_1_gora+cywil_mieszczanin_1_dol`, { ...glowaO(n), zblizenie: true })))] : null,
    glowaO().skora && !wlasnaGlowa() ? [tyt('Kolor skóry'), el('div', { class: 'rz barwy' }, SKORY.map((b, i) => guzik('', b === w.skora, zmien(() => (w.skora = b)), { style: `--b:${b}`, 'aria-label': `Odcień ${i + 1}` })))] : null,
    tyt('Ubranie', w.caly ? nazwa(w.caly) : widok.zakladka === 'dol' ? nazwa(w.dol) : nazwa(w.gora)),
    !konto.mg ? podgladZakupu() : null,
    el('div', { class: 'rz', style: 'margin-bottom:8px' }, [['gora', 'Góra'], ['dol', 'Dół'], ['caly', 'Cały strój']].map(([k, n]) => guzik(n, widok.zakladka === k, zmien(() => (widok.zakladka = k)), { disabled: nat && k === 'caly' }))),
    widok.zakladka === 'gora' ? ub(warstwa('gora').filter(kroj), w.caly ? '' : w.gora, ustawGore, para)
      : widok.zakladka === 'dol' ? ub(warstwa('dol').filter((n) => kroj(n) && pasuja(w.gora, n)), w.caly ? '' : w.dol, (n) => { w.caly = ''; w.dol = n; }, (n) => `${w.gora}+${n}`)
        : ub(CALE, w.caly, (n) => (w.caly = n), (n) => n),
    widok.zakladka !== 'caly' ? el('label', { class: 'zn' }, el('input', { type: 'checkbox', checked: widok.obcyKroj, zmiana: zmien(() => (widok.obcyKroj = !widok.obcyKroj)) }), w.plec === 'k' ? 'Pokaż też męski krój' : 'Pokaż też damski krój') : null,
    el('p', {}, guzik('Losuj wygląd', false, zmien(() => { w.glowa = los(glowy(e.gatunek, w.plec)); w.skora = los(SKORY); losujUbranie(); }))),]
  ];
}
const budzetCech = (r = rachunekPD(e)) => r.start + r.dodatkowe - (r.pozycje.find(([n]) => n === 'Cechy')?.[1] || 0);      // cechy podnosi tylko PD startowe
const maT = (n) => e.talenty.find((t) => t.nazwa === n);
const wybor = (opis, lista, akt, f) => el('label', { class: 'pole' }, el('span', {}, opis), el('select', { zmiana: (z) => { f(z.target.value); pokaz(); } }, lista.map(([k, n]) => el('option', { value: k, selected: String(k) === String(akt) }, n))));
const licznik = (n, opis, v, mniej, wiecej, a = {}) => el('div', { class: 'cecha' }, el('span', {}, n, opis ? el('small', {}, opis) : null), guzik('−', false, zmien(mniej), { disabled: !!a.dol, 'aria-label': `${n}: mniej` }), el('b', {}, String(v)), guzik('+', false, zmien(wiecej), { disabled: !!a.gora, 'aria-label': `${n}: więcej`, title: a.tytul }));

// Umiejętności jedna pod drugą: rangi kupowane za PD (postać doświadczona) albo wpisywane wprost (NPC).
function rangi(r) {
  const zawod = npc() ? new Set() : umiejetnosciKariery(e), wiersz = ([k, n]) => {
    const u = e.umiejetnosci[k] || {}, v = u.ranga || 0, kosz = kosztRangi(v + 1, zawod.has(k)), maks = e.tryb === 'slugus' ? 1 : RANGA_KUPIONA;
    const zmiana = (d) => () => { const q = (e.umiejetnosci[k] ||= {}); if (npc()) q.ranga = v + d; else q.kup = (q.kup || 0) + d; przelicz(); };
    return licznik(n, npc() || v >= maks ? '' : `następna ${kosz} PD${zawod.has(k) ? ', zawodowa' : ''}`, v, zmiana(-1), zmiana(1), { dol: npc() ? !v : !u.kup, gora: v >= maks || (!konto.mg && kosz > r.zostalo), tytul: npc() ? undefined : `${kosz} PD` });
  };
  const lista = npc() ? UMIEJETNOSCI : [...UMIEJETNOSCI].sort((a, b) => zawod.has(b[0]) - zawod.has(a[0]));
  return [tyt(npc() ? 'Umiejętności' : 'Rangi za PD', e.tryb === 'slugus' ? 'grupa ma je albo nie' : `najwyżej ${RANGA_KUPIONA}`), el('div', { class: 'cechy dlugie' }, lista.map(wiersz))];
}
function dalszeTalenty(r) {
  const wlasne = e.talenty.filter((t) => !TALENT[t.nazwa]).map((t) => [t.nazwa, t.poziom, true, t.opis || 'Własny talent MG.']);
  return [tyt('Talenty', npc() ? '' : '5 PD × poziom za rangę'), el('div', { class: 'cechy' }, [...wlasne, ...talentyKreatora()].sort((a, b) => a[1] - b[1]).map(([n, p, wiele, o]) => {
    const t = maT(n), v = t ? Number(t.ranga || 1) : 0, kosz = kosztTalentu(Number(p || 0));
    return licznik(n, `${npc() ? '' : `${kosz} PD. `}${o}${t?.gatunku ? ' Pierwsza ranga od gatunku.' : ''}`, v, () => { if (v > 1) t.ranga = v - 1; else e.talenty = e.talenty.filter((q) => q !== t); }, () => { if (t) t.ranga = v + 1; else e.talenty.push({ nazwa: n, poziom: p, ranga: 1, ...(konto.mg ? { opis: o } : {}) }); }, { dol: !v || (t.gatunku && v <= 1), gora: v >= (wiele ? 5 : 1) || (!konto.mg && kosz > r.zostalo) });
  }))];
}
function dalszeSpecjalizacje(r) {
  const wolno = karieraPostaci(e).specjalizacje, wolne = Object.entries(SPECJALIZACJE).filter(([k, s]) => !e.specjalizacje.includes(k) && (konto.mg || s.kariera !== 'kadet' || wolno.includes(k))), koszt = (k) => kosztSpecjalizacji(e.specjalizacje.length + 1, specjalizacjaKariery(e, k));
  return [tyt('Dodatkowe specjalizacje', 'ich umiejętności stają się zawodowe'),
    e.specjalizacje.length > 1 ? el('div', { class: 'rz', style: 'margin-bottom:8px' }, e.specjalizacje.slice(1).map((k) => guzik(`${SPECJALIZACJE[k].nazwa} ×`, true, zmien(() => { e.specjalizacje = e.specjalizacje.filter((q) => q !== k); przelicz(); }), { 'aria-label': `Usuń: ${SPECJALIZACJE[k].nazwa}` }))) : null,
    e.specjalizacje.length < SPEC_MAKS ? wybor('Dobierz', [['', 'Wybierz specjalizację'], ...wolne.map(([k, s]) => [k, `${s.nazwa}, ${koszt(k)} PD`])], '', (k) => { if (!k) return; if (!konto.mg && koszt(k) > r.zostalo) { wiesc(`Ta specjalizacja kosztuje ${koszt(k)} PD, a masz ${r.zostalo}.`); return; } e.specjalizacje.push(k); przelicz(); }) : null];
}
// Konsola MG: rodzaj karty, a dla gracza pula PD i stopień we Flocie. NPC nie ma rachunku PD.
function ustawieniaMG() {
  const liczba = (opis, v, maks, f) => { const p = el('input', { type: 'number', min: '0', max: String(maks), value: String(v) }); p.addEventListener('change', () => { f(Math.max(0, Math.min(maks, Math.trunc(Number(p.value) || 0)))); pokaz(); }); return el('label', { class: 'pole' }, el('span', {}, opis), p); };
  const zSzablonem = (k, rozrzut) => { const s = zSzablonu(k, rozrzut); for (const p of ['tryb', 'rola', 'cechy', 'umiejetnosci', 'talenty', 'bronie', 'pancerz', 'pochodne', 'grupa', 'szablon', 'kredyty']) e[p] = s[p]; if (s.gatunek !== e.gatunek) ustawGatunek(s.gatunek); if (rozrzut || !e.imie.trim()) e.imie = losujImie(e.gatunek); };
  if (!npc()) return el('div', { class: 'dwa' }, liczba('PD zdobyte w grze', konto.zdobyte, 5000, (v) => { konto.zdobyte = v; przelicz(); }), e.kariera === 'kadet' ? wybor('Stopień we Flocie', KARIERY.kadet.poziomy.map((p, i) => [i, p.nazwa]), konto.stopien ?? 0, (v) => { konto.stopien = Number(v); przelicz(); }) : el('span'));
  const rola = el('input', { type: 'text', maxlength: '120' }); rola.value = e.rola || ''; rola.addEventListener('input', () => (e.rola = rola.value));
  return [el('div', { class: 'dwa' }, wybor('Rodzaj NPC', Object.entries(TRYBY).filter(([k]) => k !== 'gracz'), e.tryb, (v) => { e.tryb = v; if (v === 'slugus') for (const u of Object.values(e.umiejetnosci)) u.ranga = 1; }), e.tryb === 'slugus' ? liczba('Liczebność grupy', e.grupa || 1, 12, (v) => (e.grupa = Math.max(1, v))) : el('label', { class: 'pole' }, el('span', {}, 'Rola'), rola)),
    el('div', { class: 'dwa' }, wybor('Szablon', [['', 'Wybierz szablon'], ...Object.entries(SZABLONY).map(([k, s]) => [k, s.nazwa])], e.szablon || '', (k) => k && zSzablonem(k, false)), el('div', { class: 'pole dol' }, guzik('Losuj NPC', false, zmien(() => { zSzablonem(los(Object.keys(SZABLONY)), true); losujUbranie(); }))))];
}
// Garderoba: karta jest zatwierdzona i tu się nie zmienia, więc obok wyglądu zostaje tylko nazwisko i zapis.
function panelGarderoby() {
  return [el('h1', {}, e.imie), el('p', { class: 'opis' }, [GATUNKI[e.gatunek].nazwa, karieraPostaci(e).nazwa].filter(Boolean).join(', ')),
    el('p', { class: 'opis' }, 'Wybierz ubranie. Posiadane części zakładasz bez ponownej opłaty.'),
    podgladZakupu(),
    el('div', { id: 'stopka' }, el('div', { class: 'rz' }, el('button', { type: 'button', class: 'cichy', klik: wyjdz }, 'Wróć'), el('button', { type: 'button', klik: przebierz, disabled: !!problemZakupu() }, 'Kup i załóż')))];
}
function wyjdz() { if (parent !== window) naPulpit('zamknij'); else location.href = '../'; }
async function przebierz() {
  if (wysyla) return; const problem = problemZakupu(); if (problem) { wiesc(problem); return; }
  wysyla = true; const o = await serwer('kreator_przebierz', { wyglad: w }); wysyla = false;
  if (!o.ok) { wiesc(o.powod, 8000); return; } if (o.d?.portfel) konto.portfel = o.d.portfel;
  if (parent !== window) naPulpit('gotowa'); else { pokaz(); wiesc('Zapisane.'); }
}
function panelKarty() {
  if (konto.garderoba) return panelGarderoby();
  const N = npc(), PD = zaPD(), g = GATUNKI[e.gatunek], baza = cechyGatunku(e.gatunek), r = N ? null : rachunekPD(e), poch = pochodne(e), pula = r && r.start + r.dodatkowe + r.zdobyte;
  const imie = el('input', { type: 'text', maxlength: '40', autocomplete: 'off' }); imie.value = e.imie; imie.disabled = konto.imieStale; imie.addEventListener('input', () => { e.imie = imie.value; widok.wlasneImie = !!imie.value.trim(); szkicuj(); });
  const umiej = (tytul, klucze, pole, ile) => { const ma = ileWzietych(pole); return [tyt(tytul, `${ma} z ${ile}`), el('div', { class: 'rz um' }, klucze.map((k) => { const u = e.umiejetnosci[k] || {}, wolne = darmoweRangi(e, k), n = u.ranga || 0; return guzik([UMIEJ[k].nazwa, n ? el('i', { 'aria-label': `ranga ${n}` }, '●'.repeat(n)) : null], u[pole], zmien(() => { const q = (e.umiejetnosci[k] ||= {}); if (q[pole]) delete q[pole]; else { if (pole === 'wG') for (const x of Object.values(e.umiejetnosci)) delete x.wG; q[pole] = true; } przelicz(); }), { disabled: !u[pole] && (wolne >= RANGA_MAKS || (ma >= ile && pole !== 'wG')), title: !u[pole] && wolne >= RANGA_MAKS ? `Darmowych rang najwyżej ${RANGA_MAKS}` : undefined }); }))]; };
  const cecha = ([k, n]) => { const v = e.cechy[k], kosz = kosztCechy(v + 1), dno = N ? 1 : baza[k], szczyt = konto.mg ? 6 : 5; return licznik(n, OPIS_CECHY[k], v, () => e.cechy[k]--, () => e.cechy[k]++, { dol: v <= dno, gora: v >= szczyt || (!konto.mg && (kosz > r.zostalo || kosz > budzetCech(r))), tytul: N ? undefined : v < szczyt ? `${kosz} PD` : `najwyżej ${szczyt}` }); };
  const gracz = () => {
    const lim = limityDarmowych(e), kar = karieraPostaci(e).umiejetnosci, spec = SPECJALIZACJE[e.specjalizacje[0]].umiejetnosci, zawod = umiejetnosciKariery(e);
    return [umiej('Umiejętności z kariery', kar, 'wK', lim.kariera), umiej('Umiejętności ze specjalizacji', spec, 'wS', lim.specjalizacja),
      lim.dowolne ? umiej('Dowolne spoza zawodu', UMIEJETNOSCI.map(([k]) => k).filter((k) => !zawod.has(k)), 'wD', lim.dowolne) : null, g.wybor ? umiej('Dar gatunku', g.wybor, 'wG', 1) : null,
      g.umiejetnosc ? el('p', { class: 'opis' }, `Ranga od gatunku: ${UMIEJ[g.umiejetnosc].nazwa}.`) : null,
      PD ? [dalszeSpecjalizacje(r), rangi(r), dalszeTalenty(r)].flat() : [el('p', { class: 'opis' }, 'Kolejne rangi przyjdą z praktyki, nie za PD.'), tyt('Talenty', '5 PD każdy'),
        el('div', { class: 'talenty' }, TALENTY.filter(([, p]) => p === 1).map(([n, p, , o]) => { const t = maT(n); return guzik([el('b', {}, n), el('span', {}, t?.gatunku ? `${o} Dar gatunku.` : o)], t, zmien(() => { if (t) e.talenty = e.talenty.filter((q) => q !== t); else e.talenty.push({ nazwa: n, poziom: p, ranga: 1 }); }), { disabled: !!t?.gatunku || (!t && r.zostalo < 5) }); }))],
      tyt(konto.mg || PD ? 'Zobowiązanie i motywacja' : 'Dlaczego przyjmuje tę robotę?'),
      el('div', { class: 'dwa', style: 'margin:0 0 20px' }, wybor('Zobowiązanie', ZOBOWIAZANIA.map((z) => [z, z]), e.zobowiazanie.typ, (z) => (e.zobowiazanie.typ = z)), wybor('Motywacja', Object.entries(MOTYWACJE).flatMap(([t, l]) => l.map((s) => [`${t}|${s}`, `${t}: ${s}`])), `${e.motywacja.typ}|${e.motywacja.szczegol}`, (z) => { [e.motywacja.typ, e.motywacja.szczegol] = z.split('|'); }))].flat();
  };
  return [
    el('div', { class: 'imie' }, el('label', { class: 'pole' }, el('span', {}, 'Imię i nazwisko'), imie), konto.imieStale ? null : guzik('Losuj', false, zmien(() => { e.imie = losujImie(e.gatunek); widok.wlasneImie = false; }))),
    konto.mg ? konto.imieStale ? el('p', { class: 'opis' }, 'Imię gracza zmienisz w zakładce Konta.') : null : el('p', { class: 'opis' }, konto.imieStale ? 'Imię zmieniają już tylko kadry.' : 'Pod tym imieniem zobaczą Cię inni.'),
    konto.mg ? ustawieniaMG() : null,
    N ? null : el('div', { class: 'dwa' }, wybor('Kariera', kariery().map((k) => [k, k === 'kadet' ? `Flota: ${KARIERY.kadet.poziomy[konto.stopien ?? 0].nazwa}` : KARIERY[k].nazwa]), e.kariera, ustawKariere), wybor('Specjalizacja', karieraPostaci(e).specjalizacje.map((k) => [k, SPECJALIZACJE[k].nazwa]), e.specjalizacje[0], (k) => { e.specjalizacje = [k, ...e.specjalizacje.slice(1)]; przelicz(); })),
    tyt('Cechy', N ? '' : PD && !konto.mg ? `z PD startowych, zostało ${Math.max(0, Math.min(budzetCech(r), r.zostalo))}` : '+1 kosztuje 10 PD × nowa wartość'),
    el('div', { class: 'cechy' }, CECHY.map(cecha)),
    el('div', { class: 'liczby' }, [['Próg ran', poch.rany], ['Próg wysiłku', poch.wysilek], ['Pancerz', poch.pancerz]].filter(([, v]) => v !== null && v !== undefined).map(([n, v]) => el('span', {}, n, ' ', el('b', {}, String(v))))),
    konto.mg ? null : el('p', { class: 'opis' }, 'Próg ran mówi, ile obrażeń wytrzymasz, próg wysiłku, na ile starczy Ci sił. Pancerz odejmuje się od każdego trafienia.'),
    ...(N ? [rangi(null), dalszeTalenty(null)].flat() : gracz()),
    konto.mg && r?.uwagi.length ? [tyt('Uwagi do zasad'), el('ul', { class: 'opis' }, r.uwagi.map((u) => el('li', {}, u)))] : null,
    konto.zamkniete ? null : el('p', {}, PD ? guzik('Rozdaj punkty od nowa', false, zmien(czystePunkty)) : null, PD ? ' ' : null, N || konto.mg ? null : guzik('Zacznij od nowa', false, odNowa)),
    el('div', { id: 'stopka', class: r && (r.zostalo < 0 || (!konto.mg && budzetCech(r) < 0)) ? 'zle' : '' }, N ? el('div', {}, TRYBY[e.tryb]) : el('div', {}, el('b', {}, String(r.zostalo)), ` z ${pula} PD`),
      konto.zamkniete ? el('span', { class: 'opis' }, 'Postać zatwierdzona. Zmiany wprowadzają kadry.') : konto.mg ? el('div', { class: 'rz' }, el('button', { type: 'button', class: 'cichy', klik: () => naPulpit('zamknij') }, 'Wróć'), el('button', { type: 'button', klik: zapisz }, 'Zapisz')) : el('button', { type: 'button', klik: zapisz }, 'Zatwierdź postać')),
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
  const neutralne = plynny.neutralne(), lista = el('select', {
    'aria-label': 'Neutralne pozy stojące', disabled: !maP('neutral_luz'),
    zmiana: (e) => { widok.poza = e.target.value; widok.t0 = performance.now(); pokaz(); },
  }, el('option', { value: '', disabled: true, selected: !neutralne.some((p) => p.id === widok.poza) }, 'Pozy stojące'),
  ...neutralne.map(({ id, nazwa }) => el('option', { value: id, selected: widok.poza === id }, nazwa)));
  $('pozy').replaceChildren(...POZY.map(([k, n]) => guzik(n, widok.poza === k, zmien(() => { widok.poza = k; widok.t0 = performance.now(); }), { disabled: !maP(k), title: maP(k) ? undefined : 'Ten strój nie ma takiej pozy' })), lista);
}
function wiesc(t, ms = 4000) { const x = $('wiesc'); x.textContent = t; x.hidden = false; clearTimeout(wiesc.t); wiesc.t = setTimeout(() => (x.hidden = true), ms); }
function braki() {
  const lim = limityDarmowych(e), b = []; if (!e.imie.trim()) b.push('imię'); if (konto.mg) return b;
  const n = lim.kariera - ileWzietych('wK') + lim.specjalizacja - ileWzietych('wS') + lim.dowolne - ileWzietych('wD') + (GATUNKI[e.gatunek].wybor && !ileWzietych('wG') ? 1 : 0); if (n > 0) b.push(`umiejętności do wybrania: ${n}`); return b;
}
function zaDuzo() {                                      // wydane ponad pulę; MG może zasady złamać świadomie
  if (konto.mg) return ''; const r = rachunekPD(e), c = budzetCech(r); return r.zostalo < 0 ? `Wydano o ${-r.zostalo} PD za dużo.` : c < 0 ? `Cechy kosztują o ${-c} PD więcej, niż masz startowych.` : '';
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
  const imie = e.imie; for (const k in pamiecGat) delete pamiecGat[k]; nowy(); if (konto.imieStale) e.imie = imie; if (konto.stopien !== null && !konto.mg) ustawKariere('kadet'); pokaz();
}
function podsumowanie() {
  const r = rachunekPD(e), poch = pochodne(e), wiersz = (n, v) => [el('dt', {}, n), el('dd', {}, v)];
  return [
    podgladZakupu(),
    el('dl', {}, wiersz('Kim jest', `${GATUNKI[e.gatunek].nazwa}, ${karieraPostaci(e).nazwa}, ${e.specjalizacje.map((s) => SPECJALIZACJE[s].nazwa).join(', ')}`), wiersz('Cechy', CECHY.map(([k, n]) => `${n} ${e.cechy[k]}`).join(', ')), wiersz('Progi', `rany ${poch.rany}, wysiłek ${poch.wysilek}, pancerz ${poch.pancerz}`),
      wiersz('Umiejętności', UMIEJETNOSCI.filter(([k]) => e.umiejetnosci[k]?.ranga).map(([k, n]) => `${n} ${e.umiejetnosci[k].ranga}`).join(', ')), wiersz('Talenty', e.talenty.map((t) => t.nazwa + (t.ranga > 1 ? ` ${t.ranga}` : '')).join(', ') || 'brak'), wiersz(zaPD() ? 'Zobowiązanie i motywacja' : 'Dlaczego leci', `${e.zobowiazanie.typ}, ${e.motywacja.szczegol}`)),
    r.zostalo >= 5 ? el('p', { class: 'uwaga' }, zaPD() ? `Zostaje ${r.zostalo} PD. Niewydane punkty czekają na karcie, wydasz je później w porozumieniu z kadrami.` : `Masz jeszcze ${r.zostalo} PD. Cechy podniesiesz tylko teraz, później PD kupują już same talenty.`) : null,
    el('p', { class: 'opis' }, 'Po zatwierdzeniu zmiany wprowadzają kadry.'),
  ].filter(Boolean);
}
let wysyla = false;
async function zapisz() {
  if (wysyla) return; const b = braki(); if (b.length) { wiesc(`Jeszcze brakuje: ${b.join(', ')}.`); return; } const zd = zaDuzo(); if (zd) { wiesc(zd); return; } e.imie = e.imie.trim().replace(/\s+/g, ' ');
  if (!konto.mg && problemZakupu()) { wiesc(problemZakupu()); return; }
  if (konto.mg) { naPulpit('zapisz', { karta: e, wyglad: w }); return; }
  if (!(await pytanie(e.imie, podsumowanie(), 'Kup i zatwierdź postać', 'Jeszcze zmieniam'))) return;
  wysyla = true; const o = await serwer('kreator_zapisz', { karta: e, wyglad: w }); wysyla = false;
  if (!o.ok) { wiesc(`${o.powod} Szkic czeka w tej przeglądarce.`, 8000); return; }
  try { localStorage.removeItem(klucz()); } catch { /* bez pamięci */ } konto.zamkniete = true; pokaz();
  await pytanie(`${e.imie} jest w grze`, [el('p', {}, 'Kartę i wygląd znajdziesz w aplikacji „Karta postaci”.'), o.d.wyprawa ? el('p', { class: 'uwaga' }, o.d.wyprawa) : null].filter(Boolean), 'Wejdź do gry');
  if (parent !== window) parent.postMessage({ zrodlo: 'kreator', typ: 'gotowa' }, location.origin); else location.href = '../';
}

// ---------- Konto i szkic ----------
// Szkic zapisuje się sam po każdej zmianie, osobno dla każdego konta. Po zatwierdzeniu postać jest już na serwerze.
const konto = { uid: '', swiat: 'gra', zamkniete: false, imieStale: false, gotowe: false, zdobyte: 0, dodatki: 0, stopien: null, otwarto: '', portfel: { kredyty: CENNIK.start, posiadane: [] }, mg: new URLSearchParams(location.search).has('mg') && parent !== window, garderoba: new URLSearchParams(location.search).has('garderoba') }, klucz = () => KLUCZ + (konto.uid ? `:${konto.uid}` : '') + (konto.swiat === 'gra' ? '' : `:${konto.swiat}`) + (konto.otwarto ? `:${konto.otwarto}` : '');      // każde oddanie karty przez MG zaczyna nowy szkic
function szkicuj() { if (konto.gotowe && !konto.zamkniete && !konto.mg) try { localStorage.setItem(klucz(), JSON.stringify({ wersja: 1, karta: e, wyglad: w })); } catch { /* bez pamięci szkicu nie będzie */ } }
async function serwer(akcja, dane) {
  try {
    const o = await fetch(new URL(`../api/?a=${akcja}`, import.meta.url), { method: dane ? 'POST' : 'GET', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Datapad': '1', ...(dane ? { 'X-Swiat': konto.swiat } : {}) }, body: dane && JSON.stringify(dane) }), d = await o.json().catch(() => null);
    if (!dane) konto.swiat = o.headers.get('X-Swiat')?.split(';')[0] || 'gra';      // świat wybrany przy otwarciu kreatora (api/instancje.php)
    return o.ok && d ? { ok: true, d } : { ok: false, powod: o.status === 401 ? 'Zaloguj się w HOLOLINK, żeby zatwierdzić postać.' : d?.blad || 'Serwer gry nie odpowiada.' };
  } catch { return { ok: false, powod: 'Brak łączności z kartoteką.' }; }
}
const naPulpit = (typ, dane = {}) => parent.postMessage({ zrodlo: 'kreator', typ, ...dane }, location.origin);
function przyjmij(z) {
  if (z?.wersja !== 1 || !GATUNKI[z.karta?.gatunek] || !((z.karta.tryb || 'gracz') !== 'gracz' || kariery().includes(z.karta.kariera)) || !z.wyglad) return false; if (z.wyglad.caly ? !S[z.wyglad.caly] : !S[z.wyglad.glowa?.split(':')[0]]) return false;
  e = { ...nowaKarta('gracz'), ...z.karta, cechy: { ...z.karta.cechy }, umiejetnosci: Object.fromEntries(Object.entries(z.karta.umiejetnosci || {}).filter(([k]) => UMIEJ[k]).map(([k, u]) => [k, { ...u }])), talenty: (z.karta.talenty || []).map((t) => ({ ...t })), specjalizacje: [...(z.karta.specjalizacje || [])] }; w = { ...z.wyglad }; const wzor = nowaKarta('gracz'); if (!npc()) { e.zobowiazanie = { ...wzor.zobowiazanie, ...e.zobowiazanie }; e.motywacja = { ...wzor.motywacja, ...e.motywacja }; }
  if (!npc()) {                                          // karta od MG: rangi ponad darmowe są kupione, a nieznane nazwy odpadają
    e.specjalizacje = e.specjalizacje.filter((s) => SPECJALIZACJE[s]); for (const [k, u] of Object.entries(e.umiejetnosci)) u.kup ??= Math.max(0, (u.ranga || 0) - darmoweRangi(e, k));
    const t = GATUNKI[e.gatunek].talent, znane = new Map(talentyKreatora().map((q) => [q[0], q])); if (!konto.mg) e.talenty = e.talenty.filter((q) => znane.has(q.nazwa) && (zaPD() || znane.get(q.nazwa)[1] === 1)).map((q) => ({ nazwa: q.nazwa, poziom: znane.get(q.nazwa)[1], ranga: zaPD() && znane.get(q.nazwa)[2] ? Math.min(5, Math.max(1, q.ranga || 1)) : 1 }));
    if (t) { const q = e.talenty.find((x) => x.nazwa === t); if (q) q.gatunku = true; else e.talenty.unshift({ nazwa: t, poziom: 1, ranga: 1, gatunku: true }); }
  }
  widok.chce = w.plec; widok.wlasneImie = !!e.imie; przelicz(); if (!w.caly && !(S[w.gora] && S[w.dol])) losujUbranie(); return true;      // strój, którego już nie wolno nosić, nie kasuje szkicu
}
function wczytaj(k) { try { return przyjmij(JSON.parse(localStorage.getItem(k))); } catch { return false; } }
// Gatunek, kariera i specjalizacja zostają, a punkty wracają do rozdania.
function czystePunkty() { e.cechy = cechyGatunku(e.gatunek); e.umiejetnosci = {}; e.specjalizacje = e.specjalizacje.slice(0, 1); const t = GATUNKI[e.gatunek].talent; e.talenty = t ? [{ nazwa: t, poziom: 1, ranga: 1, gatunku: true }] : []; przelicz(); }
// Karta bez wyglądu (od MG): wygląd losowy, a liczby z karty.
function zKarty(karta, wyglad, czysc) {
  if (!karta) return false; karta = normalizujKarte({ ...karta }); const g = GAT.includes(karta.gatunek) ? karta.gatunek : 'czlowiek';
  if (g !== karta.gatunek) { wiesc(`${GATUNKI[karta.gatunek]?.nazwa || 'Ten gatunek'} nie ma jeszcze głów w kreatorze. Wybierz inny gatunek.`, 9000); czysc = true; }
  const moze = wyglad && (S[wyglad.caly] || (S[wyglad.glowa?.split(':')[0]] && g === karta.gatunek)); if (!moze) { nowy(); if (g !== 'czlowiek') ustawGatunek(g); wyglad = w; }
  if ((karta.tryb || 'gracz') === 'gracz' && !kariery().includes(karta.kariera)) karta.kariera = 'przemytnik';
  if (!przyjmij({ wersja: 1, karta: { ...karta, gatunek: g, cechy: { ...cechyGatunku(g), ...karta.cechy } }, wyglad })) return false;
  if (npc() || konto.mg || konto.zamkniete) return true; const baza = cechyGatunku(g), zle = zaDuzo() || CECHY.some(([k]) => e.cechy[k] < baza[k] || e.cechy[k] > 5);
  if (czysc || zle) { czystePunkty(); if (!czysc) wiesc('Dawna karta nie zgadzała się z zasadami, więc punkty wróciły do rozdania.', 8000); } return true;
}
// Garderoba (?garderoba=1): karta z konta jest zamknięta, zapisuje się sam wygląd (kreator_przebierz).
// Konsola MG: karta przychodzi z gm/generator.js, a po „Zapisz” tam wraca. Zasady tylko podpowiadają.
function odMG() {
  return new Promise((gotowe) => {
    addEventListener('message', function sluchaj(z) {
      if (z.source !== parent || z.origin !== location.origin || z.data?.typ !== 'karta') return; removeEventListener('message', sluchaj); const k = normalizujKarte(z.data.karta);
      ustawBaze(k); konto.imieStale = !!z.data.gracz; konto.gotowe = true; if (!zKarty(k, k.awatar, false)) nowy(); gotowe();
    }); naPulpit('gotowy');
  });
}
function ustawBaze(k) { konto.zdobyte = Math.max(0, Math.trunc(k?.pd?.zdobyte || 0)); konto.dodatki = Math.max(0, Number(k?.zobowiazanie?.dodatki?.pd || 0)); konto.stopien = k && normalizujKarte({ ...k }).kariera === 'kadet' ? karieraPostaci(k).poziom : null; }
async function postac() {
  if (konto.mg) { await odMG(); return; }
  const { d } = await serwer('kreator_stan'), zKonta = () => zKarty(d?.karta, d?.wyglad, d?.czysc); let jest;
  const lokalnie = !d && ['localhost', '127.0.0.1'].includes(location.hostname);      // podgląd z plików, bez serwera gry
  for (const n of Object.keys(S)) if (S[n].model && S[n].premium && !lokalnie && !d?.stroje?.includes(rdzen(n))) delete S[n];
  if (d) { konto.uid = d.konto; konto.zamkniete = !d.moze; konto.imieStale = d.imie_stale; konto.otwarto = d.otwarto || ''; if (d.portfel) konto.portfel = d.portfel; if (d.zrodlo !== 'brak') ustawBaze(d.karta); }
  if (konto.garderoba && !d?.garderoba) { konto.garderoba = false; wiesc(d ? 'Garderoba wymaga zatwierdzonej postaci.' : 'Brak łączności z kartoteką.', 9000); }
  if (konto.garderoba) { document.title = 'Garderoba'; $('kreator').classList.add('garderoba'); }
  if (konto.zamkniete) { jest = zKonta(); if (jest && !d.wyglad && d.plec) ustawPlec(d.plec); } else jest = wczytaj(klucz()) || zKonta() || (konto.uid && !konto.otwarto && wczytaj(KLUCZ));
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
  if (widok.obrot && naPlynnie(n)) { widok.cel = (widok.cel ?? widok.kat) + widok.obrot * dt * 2.6; kierZKata(widok.cel); }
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
// Model obraca się bez skoków: przycisk albo strzałka trzymane kręcą nim stale, krótkie kliknięcie to 15°. Rysowane klatki mają 8 kierunków.
const obracaj = (v) => { if (!naPlynnie(stroj())) { obroc(v); return; } widok.obrot = v; widok.obrotT = performance.now(); };
const stoj = () => { if (!widok.obrot) return; if (performance.now() - widok.obrotT < 160) { widok.cel = (widok.cel ?? widok.kat) + widok.obrot * Math.PI / 16; kierZKata(widok.cel); } widok.obrot = 0; };
document.querySelectorAll('[data-a="obrot"]').forEach((b) => {
  b.addEventListener('pointerdown', () => obracaj(Number(b.dataset.v))); for (const n of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(n, stoj);
  b.addEventListener('click', (z) => { if (!z.detail) { obracaj(Number(b.dataset.v)); stoj(); } });      // z klawiatury
});
addEventListener('keyup', (z) => { if (z.key === 'ArrowLeft' || z.key === 'ArrowRight') stoj(); }); addEventListener('blur', stoj);
let chwyt = null; cv.addEventListener('pointerdown', (z) => { chwyt = { x: z.clientX }; cv.setPointerCapture(z.pointerId); });
cv.addEventListener('pointermove', (z) => { if (!chwyt) return; widok.kat -= (z.clientX - chwyt.x) * 0.011; chwyt.x = z.clientX; widok.cel = widok.kat; kierZKata(widok.kat); });
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => (chwyt = null));
addEventListener('keydown', (z) => { if (/INPUT|SELECT/.test(z.target.tagName)) return; if (z.repeat) return; if (z.key === 'ArrowLeft') obracaj(-1); if (z.key === 'ArrowRight') obracaj(1); });

const jestPlynny = await plynny.start(gotowaCzesc);
await postac(); pokaz(); requestAnimationFrame(klatka); {
  const jest = jestPlynny;
  if (!jest) { for (const n of Object.keys(S)) if (S[n].model) delete S[n]; if (!S[w.gora] || !S[w.dol]) losujUbranie(); }
  pokaz();
}
