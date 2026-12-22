'use strict';
// Wyprawa na nieznaną planetę (narzedzia/misje/PROJEKT.md). Strona planety z ?misja=1 (demo dla jednej osoby, bez zapisu) albo ?wyprawa=<id>
// (zapis na serwerze: zapis.js i api/wyprawy.php) ładuje ten plik i oddaje mu sterowanie. Teren, biomy, mapa i postacie są wspólne z grą,
// a scena woła stąd tylko kilka funkcji (MISJA.*). Sprzęt i magazynki: sprzet.js, okno ekwipunku i szafek: panel.js, nowe osoby: zaloga.js.
globalThis.MISJA = (() => {
  const los = WALKA.kosci((Date.now() ^ 0x5bd1e995) >>> 0), el = (id) => document.getElementById(id), odl = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const bar = (k, a = 1) => `rgba(${k.map((v) => v | 0).join(',')},${a})`;
  const stan = { postac: null, cel: null, strzalT: 0, celujeT: 0, biodro: false, strzalOd: -1e9, stoiT: 0, akcja: null, padlina: [], zmarli: [], zloza: new Map(), znane: new Map(), wydobyte: {}, strzaly: [], napisy: [], log: [],
    panel: false, ekran: 'ekwipunek', inni: [], poprzednie: null, wybrany: null, uderzenie: 0, halas: 0, skan: null, punkt: null, budzT: 0, dalekie: [], dalT: 0, marudziT: 45, koniec: false, nr: 0, pomoc: 12, doskok: null, doskokT: 0, oddech: 1, kat: 0,
    jedzenie: 6, medpakiety: 12, szafki: [], schowek: { skoraD: 0, skoraR: 0, plyty: 0, krysztaly: [] }, ziemia: [], zaloga: [], slonceT: 0, slonce: 0, wyprawa: 0 };
  let OSOBY = null, PLYN = null;                           // moduły: zaloga.js (karty) i kreator/plynny.js (płynny bohater)

  // ---------- Postać: z kreatora, z serwera albo losowy członek załogi ----------
  const PUSTY_PLECAK = () => ({ medpakiety: 0, krysztaly: [], skoraD: 0, skoraR: 0, plyty: 0, pancerz: [0, 0], stroj: {} });
  const obiekt = (v) => (v && !Array.isArray(v) ? { ...v } : {});      // pusta tablica z PHP to lista
  const doRzeczy = (l) => l.map((q) => ({ ...q, ...(q.s ? { od: Date.now() } : {}), ...(q.mag ? { mag: { ...q.mag } } : {}) }));
  function osoba(d) {                                      // d: { karta, wyglad } i to, co zapisał serwer: plecak, rzeczy, rany, krytyczne
    return { id: d.id || 0, imie: d.imie || d.karta.imie, karta: d.karta, wyglad: d.wyglad, ...OSOBY.naWyprawe(d.karta), ...PUSTY_PLECAK(), ...(d.plecak || {}), stroj: obiekt(d.plecak?.stroj), rzeczy: doRzeczy(d.rzeczy || []), rany: d.rany || 0, krytyczne: d.krytyczne || 0, skutki: {}, wReku: 0, lezyT: 0, nr: ++stan.nr };
  }
  // Dorobek postaci (dni, zabite, kryształy, droga): pokazuje go ekran śmierci. Trzyma go przeglądarka, to nie jest stan gry.
  const kluczLicz = (p) => `b0r5-wyprawa-dorobek-${stan.wyprawa}-${p.id}`;
  function liczWczytaj(p) { p.licz = { od: Date.now(), zabite: 0, krysztaly: 0, m: 0 }; if (stan.wyprawa) try { Object.assign(p.licz, JSON.parse(localStorage.getItem(kluczLicz(p))) || {}); } catch { /* liczymy od nowa */ } }
  function liczZapisz() { const p = stan.postac; if (stan.wyprawa && p) try { localStorage.setItem(kluczLicz(p), JSON.stringify(p.licz)); } catch { /* bez pamięci przeglądarki dorobek znika po odświeżeniu */ } }
  function wejdz(p, mx, my) {                              // osoba zaczyna na pokładzie statku albo tam, gdzie ją zapisano
    stan.postac = p; liczWczytaj(p); stan.oboz = null; stan.koniec = false; stan.cel = null; stan.akcja = null; gracz.cel = null; if (mx === undefined) POKLAD.naPoklad(); else { POKLAD.zeruj(); [gracz.x, gracz.y] = STATEK3D.wypchnij(mx, my); } px = gracz.x; py = gracz.y; kamera.x = gracz.x; kamera.y = gracz.y; el('mKoniec').hidden = true;
  }
  const WZMOCNIENIA = { skoraD: ['skóra drapieżnika', 'pochłania 1 obrażenie więcej', 2], skoraR: ['skóra roślinożercy', 'próg ran +2', 2], plyty: ['płyta kostna', 'trudniej trafić postać', 1] };      // [nazwa, działanie, ile sztuk]
  const ileWzm = (k) => stan.postac.pancerz.filter((w) => w === k).length;
  const prog = () => stan.postac.progBazowy + 2 * ileWzm('skoraR') + UBIOR.wzm(stan.postac).skoraR;      // ulepszenia zbroi z warsztatu
  const wyparowanie = () => stan.postac.cechy.krzepa + 1 + ileWzm('skoraD') + UBIOR.ochrona(stan.postac) + UBIOR.wzm(stan.postac).skoraD;
  const obrona = () => ileWzm('plyty') + UBIOR.wzm(stan.postac).plyty + (UBIOR.komplet(stan.postac) === 'kompozyt' ? 1 : 0);
  const wReku = () => SPRZET.uchwyt(stan.postac).reka;      // null: gołe ręce
  const bron = () => WALKA.uzbrojona(wReku());
  const maKr = (gdzie, kolor) => SPRZET.krysztal(stan.postac, gdzie, kolor);
  const zywy = () => !!stan.postac && !LOT.l.wl && !stan.koniec && stan.postac.lezyT <= 0;
  const razy = () => { const b = maKr('lornetka', 'bialy'); return b ? 8 + b.j * 2 : 8; };

  // ---------- Świat: złoża kryształów i miejsca dla stworzeń ----------
  const KR_ZLOZ = 420;
  const SC = globalThis.SCENARIUSZ, solo = () => !!SC?.akt;      // misja solo (scenariusz.js): obóz i ludzie z danych zamiast kuriera i załogi
  const suche = (x, y) => { const h = wysokosc(x, y); return h > 0.6 && Math.abs(wysokosc(x + 4, y) - h) < 2 && Math.abs(wysokosc(x, y + 4) - h) < 2; };
  function kolorZloza(i, j) { const k = Object.keys(WALKA.KOLORY), r = los2(741, i, j); if (los2(748, i, j) < 0.25) return k[6 + hash(SP + 749, i, j) % 3]; return r < 0.66 ? k[hash(S + 742, r < 0.36 ? 1 : 2, 0) % 6] : k[hash(SP + 743, i, j) % 6]; }      // co czwarte złoże: pomarańczowy, indygo albo czarny
  const los2 = (s, i, j) => hash(SP + s, i, j) / 4294967296;
  function zlozeKratki(i, j) {                             // złoże z ziarna powierzchni: zawsze to samo w tym samym miejscu
    const kl = `${i},${j}`; if (stan.zloza.has(kl)) return stan.zloza.get(kl); let z = null;
    if (los2(740, i, j) < 0.62) for (let k = 0; k < 5 && !z; k++) {
      const x = (i + 0.1 + los2(744, i, j * 8 + k) * 0.8) * KR_ZLOZ, y = (j + 0.1 + los2(745, i, j * 8 + k) * 0.8) * KR_ZLOZ;
      if (suche(x, y) && Math.hypot(x - stan.baza[0], y - stan.baza[1]) > 260) { const r = los2(746, i, j); z = { kl, x, y, h: wysokosc(x, y), kolor: kolorZloza(i, j), j: r < 0.68 ? 1 : r < 0.95 ? 2 : 3, ile: 2 + hash(SP + 747, i, j) % 3 }; }
    }
    if (z) z.ile -= stan.wydobyte[kl] || 0;
    if (stan.zloza.size > 4000) stan.zloza.clear(); stan.zloza.set(kl, z); return z;
  }
  let pierwsze = null;
  function zlozaWokol(x, y, R) {
    const w = [], n = Math.ceil(R / KR_ZLOZ), ci = Math.floor(x / KR_ZLOZ), cj = Math.floor(y / KR_ZLOZ);
    for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const z = zlozeKratki(ci + a, cj + b); if (z && z.ile > 0 && Math.hypot(z.x - x, z.y - y) <= R) w.push(z); }
    if (pierwsze && pierwsze.ile > 0 && Math.hypot(pierwsze.x - x, pierwsze.y - y) <= R) w.push(pierwsze); return w;
  }
  const swiat = {
    dobreMiejsce: (x, y, kl) => { if (solo() && Math.hypot(x - stan.baza[0], y - stan.baza[1]) < 120) return false; if (Math.hypot(x - ladownik.x, y - ladownik.y) < (kl === 'drapieznik' ? 150 : 70) || !suche(x, y)) return false; const b = biom(wysokosc(x, y), wilgotnosc(x, y), x, y); return kl === 'drapieznik' ? b !== 'snieg' : b === 'laka' || b === 'las'; },
    bezpieczne: (x, y) => (solo() && SC.bezpieczne(x, y)) || Math.hypot(x - ladownik.x, y - ladownik.y) < 60 || (!!stan.oboz && Math.hypot(x - stan.oboz.x, y - stan.oboz.y) < 14),
    mozna: (x, y, ox, oy) => { const h = wysokosc(x, y); return h > -0.4 && Math.abs(h - wysokosc(ox, oy)) < 0.15 + Math.hypot(x - ox, y - oy) * 1.8 && !zajete(x, y, 0.6); },
    widac: (x, y) => WZROK.widac(x, y),
    warknal: (g) => { if (g.gat.kl === 'drapieznik') { dzwiek('warkot'); zapis(`${g.gat.nazwa}: ${WZROK.widac(g.lista[0].x, g.lista[0].y) ? 'wataha nas wyczuła' : 'słychać warkot w zaroślach'}.`, 'zle'); } },
    atakuje(m) {
      const p = stan.postac; if (!zywy() || stan.doskok) { if (stan.doskok) napis(gracz, 'unik', [160, 220, 255]); return; } if (ESKORTA.zaslania(m)) return;
      const w = WALKA.atak(m.gat, m.gat.atak, { pancerz: wyparowanie(), obrona: obrona() }, 1, {}, los); if (!w) return;
      if (!stan.cel && !gracz.cel && !stan.akcja) stan.cel = m;      // postać sama się broni
      if (!w.trafil) { napis(gracz, 'pudło', [170, 170, 165]); return; }
      if (!w.obr) { napis(gracz, 'pancerz', [170, 190, 210]); dzwiek('tep'); return; }
      p.rany += w.obr; stan.uderzenie = 1; if (!stan.akcja?.ruch) stan.akcja = null; drgania = Math.max(drgania, 4); napis(gracz, `−${w.obr}`, [255, 96, 72]); dzwiek('rana');
      if (w.kryt) { WALKA.naloz(p, w.kryt); napis(gracz, SKUTKI[w.kryt], [255, 150, 90], 14); }
      if (p.rany >= prog()) upadek(m.gat.nazwa);
    },
    rani: (m, ile) => zadaj(m, ile, null),
  };
  const SKUTKI = { krwawi: 'krwawi', ogluszony: 'ogłuszenie', okulawiony: 'okulawienie' };

  // ---------- Walka ----------
  const ESK = () => ESKORTA.start({ stan, mojaEskorta, swiat, los, osoba, zadaj, napis, zapis, dzwiek, rysOsobe, katEkranu, przyPromie: POKLAD.bezpiecznie, warta: POKLAD.warta, zaslon: (x, y) => zaslaniane.push([x, y, 1]) });      // szturmowcy przy oficerze (premium)
  function zadaj(m, ile, kryt) {
    napis(m, `−${ile}`, [255, 226, 140]); if (kryt) { WALKA.naloz(m, kryt); napis(m, SKUTKI[kryt], [255, 170, 90], 14); }
    if (!STWORZENIA.ranny(m, ile)) return;
    stan.padlina.push(Object.assign(m, { padl: 0, v: 0, stan: 'padl', zabrane: false })); if (stan.cel === m) stan.cel = null; dzwiek('pada');
    stan.postac.licz.zabite++; liczZapisz(); zapis(`${m.gat.nazwa} pada.`); if (stan.padlina.length > 40) stan.padlina.shift();
  }
  function strzel(m) {
    const p = stan.postac, b = bron(), q = wReku(), d = odl(m, gracz);
    if (!b.wrecz && !SPRZET.zuzyj(q, SPRZET.zuzycie(q))) { dzwiek('tep'); stan.strzalT = 0.5; if (SPRZET.zapas(p, q)) przeladuj(); else komunikatRzadko(q.mag ? 'Pusty magazynek, zapasowego nie ma.' : 'W broni nie ma magazynka.'); return; }
    const ps = b.wrecz ? { tempo: 1, premie: 0, przeszkody: 0 } : WALKA.postawa(zBiodra(), stan.stoiT < 0.2, stan.stoiT, d);
    stan.strzalT = b.tempo * ps.tempo; stan.celujeT = Math.max(0.7, stan.strzalT + 0.5); stan.strzalOd = performance.now(); stan.kat = Math.atan2(m.y - gracz.y, m.x - gracz.x);
    const w = WALKA.atak(p, b, m.gat, d, { premie: ps.premie + (m.skutki.ogluszony ? 1 : 0), przeszkody: ps.przeszkody }, los); if (!w) return;
    const h0 = wysokosc(gracz.x, gracz.y), h1 = wysokosc(m.x, m.y), boki = w.trafil ? 0 : (los() - 0.5) * 2.6 + (los() < 0.5 ? -0.9 : 0.9), kx = Math.cos(stan.kat), ky = Math.sin(stan.kat), dal = w.trafil ? 0 : 7;
    if (b.wrecz) dzwiek('ciecie');
    else { stan.strzaly.push({ a: [gracz.x + kx * 1.1, gracz.y + ky * 1.1, Math.max(0, h0) + (zBiodra() ? 1.25 : 2)], b: [m.x - ky * boki + kx * dal, m.y + kx * boki + ky * dal, Math.max(0, h1) + m.gat.wys * 0.9], t: 0, barwa: b.barwa }); dzwiek('strzal'); stan.halas = 60; STWORZENIA.zaalarmuj(gracz.x, gracz.y, 70); }
    if (!w.trafil) { napis(m, 'pudło', [170, 170, 165]); if (m.g.stan === 'spokoj') { m.g.stan = 'czujna'; m.g.t = 0.4; } return; }
    if (!w.obr) { napis(m, 'pancerz', [170, 190, 210]); return; }
    zadaj(m, w.obr, w.kryt);
  }
  const zBiodra = () => stan.biodro || stan.stoiT < 0.2;      // w ruchu nie da się przymierzyć
  // Nikt nie patrzy (karta w tle): postać sama odpowiada ogniem temu, kto ją atakuje, ale nie rusza się z miejsca.
  const nikt = () => document.hidden;
  function autoCel() {
    if (!nikt() || POKLAD.bezpiecznie() || (stan.cel && stan.cel.rany > 0)) return; const b = bron(); let n = null, dn = Math.max(8, b.zasieg * 0.95);
    for (const m of STWORZENIA.wszystkie()) { if (m.rany <= 0 || m.g?.stan !== 'walka') continue; const d = odl(m, gracz); if (d < dn) { dn = d; n = m; } } if (n) { stan.cel = n; stan.akcja = null; }
  }
  function walkaKrok(dt) {
    const p = stan.postac; stan.strzalT -= dt * (p.skutki.ogluszony ? 0 : 1); stan.celujeT -= dt; const m = stan.cel; if (!m) return;
    if (m.rany <= 0 || !m.g.lista.includes(m) || odl(m, gracz) > 130) { stan.cel = null; return; }
    if (stan.akcja) return;
    const b = bron(), d = odl(m, gracz), steruje = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].some((k) => klawisze.has(k));
    if (d > b.zasieg * 0.95 || !WZROK.widac(m.x, m.y)) { if (!steruje && !stan.trzyma && !nikt()) { gracz.cel = [m.x, m.y]; stan.podchodzi = true; } return; }
    if (stan.podchodzi) { gracz.cel = null; stan.podchodzi = false; }
    if (stan.celujeT <= 0) { stan.strzalT = Math.max(stan.strzalT, b.wrecz ? 0 : zBiodra() ? 0.15 : 0.45); stan.kat = Math.atan2(m.y - gracz.y, m.x - gracz.x); } stan.celujeT = Math.max(stan.celujeT, 0.3);      // najpierw składa się do strzału
    if (stan.strzalT <= 0 && !p.skutki.ogluszony) strzel(m);
  }
  function upadek(przez) {
    if (solo()) { HORYZONT.lornetka(false); stan.cel = null; stan.akcja = null; klawisze.clear(); if (stan.panel) AKCJE.zamknij(); SC.padl(przez); return; }
    const p = stan.postac, w = WALKA.upadek(p.krytyczne, p.medpakiety > 0, los); p.rany = prog(); gracz.cel = null; stan.cel = null; stan.akcja = null; klawisze.clear(); if (stan.panel) AKCJE.zamknij();
    if (w.zginal) {
      stan.koniec = true; stan.padT = performance.now(); HORYZONT.lornetka(false); stan.zmarli.push({ id: p.id, x: gracz.x, y: gracz.y, postac: p, t: performance.now() }); zapis(`${p.imie} ginie (rzut ${w.rzut}).`, 'zle');
      liczZapisz(); ZAPIS.zdarzenie('smierc', { przez, x: gracz.x, y: gracz.y }); const wstep = `<p>Zabójca: ${przez}. Rzut na ranę krytyczną: ${w.rzut}, śmierć od 81.</p>`;
      setTimeout(() => { if (stan.koniec && !EKRANY.smierc({ p, przyczyna: `Przyczyna: ${przez}` })) wybierzKompana(`${p.imie} nie żyje`, `${wstep}<p>Ekwipunek został przy ciele. Dalej prowadzisz jednego z kompanów.</p>`); }, 1600); return;
    }
    ZAPIS.zdarzenie('upadek'); if (p.medpakiety > 0) p.medpakiety--; p.krytyczne++; p.lezyT = 5; stan.padT = performance.now();
    zapis(`${p.imie} traci przytomność. Rana krytyczna (rzut ${w.rzut}), wyleczą ją dopiero na statku.`, 'zle');
  }
  function plansza(tytul, tresc, przyciski = '') { el('mKoniec').className = ''; el('mKoniec').innerHTML = `<h2>${tytul}</h2>${tresc}${przyciski}`; el('mKoniec').hidden = false; }
  function wybierzKompana(tytul, wstep) {                  // śmierć jest trwała: gracz przejmuje kompana razem z jego umiejętnościami
    if (!stan.zaloga.length) { plansza(tytul, `${wstep}<p>Na statku nie ma już nikogo. Kurier uzupełni załogę na cywilizowanej planecie.</p>`, stan.wyprawa ? '<button type="button" data-a="odNowa">Sprawdź ponownie</button>' : '<button type="button" data-a="odNowa">Nowa wyprawa</button>'); return; }
    plansza(tytul, wstep, `<div id="mKompani">${stan.zaloga.map((z, i) => { const o = OSOBY.opisOsoby(z.karta); return `<button type="button" data-a="kompan" data-i="${i}"><b>${z.imie || z.karta.imie}</b><span>${o.kim}</span><small>${o.umie}</small></button>`; }).join('')}</div>`);
  }
  async function kompan(i) {
    const z = stan.zaloga[i], pierwsza = !!EKRANY.st.wybor; if (!z) return;
    if (stan.wyprawa) {
      try { await ZAPIS.oproznij(); const d = await ZAPIS.pytaj('wyprawa_przejmij', { id: stan.wyprawa, kompan: z.id }); ZAPIS.przyjmij(d); przyjmijGraczy(d.gracze || []); przyjmijSwiat(d.swiat, d.postac.id); wejdz(osoba(d.postac)); }
      catch (e) { plansza('Nie udało się', `<p>${e.message}</p>`, '<button type="button" data-a="odNowa">Wczytaj od nowa</button>'); return; }
    } else { stan.zaloga.splice(i, 1); const p = osoba(z); SPRZET.wydaj(p); wejdz(p); }
    if (pierwsza && (stan.orbita || LOT.l.wl)) { EKRANY.st.wybor = false; if (stan.orbita) naOrbicie(); return; }
    if (pierwsza) { EKRANY.st.wybor = false; prom(); mow(`${stan.postac.imie}, witaj na pokładzie. Weź z szafek, co trzeba, i po kryształy.`); return; }
    mow(`${stan.postac.imie}, teraz twoja kolej. Ciało jest zaznaczone na mapie, razem z całym sprzętem.`); if (!stan.panel && !stan.orbita) POKLAD.zejdz();
  }

  // ---------- Czynności: E przy czymś ciekawym ----------
  function naWyciagniecie() {
    const w = []; for (const q of stan.zmarli) w.push([odl(q, gracz), 3, { n: `Zabierz ekwipunek: ${q.postac.imie}`, czas: 2, f: () => dziedzicz(q) }]);
    for (const m of stan.padlina) if (!m.zabrane) w.push([odl(m, gracz), 2.8, { n: `Oskóruj: ${m.gat.nazwa}`, czas: 2.2, f: () => oskoruj(m) }]);
    for (const z of zlozaWokol(gracz.x, gracz.y, 5)) w.push([odl(z, gracz), 3.2, { n: `Wydobądź: ${WALKA.KOLORY[z.kolor].nazwa} ${WALKA.JAKOSC[z.j]}`, czas: gornik().czas, z, f: () => wydobadz(z) }]);
    for (const q of stan.ziemia) w.push([Math.hypot(q.mx - gracz.x, q.my - gracz.y), 2, { n: `Podnieś: ${SPRZET.opis(q).nazwa}`, czas: 0.5, f: () => podnies(q) }]);
    { const z = stan.postac.zdjety; if (Array.isArray(z)) w.push([Math.hypot(z[0] - gracz.x, z[1] - gracz.y), 2.5, { n: 'Załóż plecak', czas: 1.2, f: () => { if (SPRZET.zdejmijPlecak(stan.postac, false)) { dzwiek('tep'); if (stan.panel) odswiez(); } else komunikat('Nie uniesiesz plecaka.'); } }]); }
    if (stan.oboz) w.push([odl(stan.oboz, gracz), 5, stan.postac.rany > Math.ceil(prog() / 2) ? { n: 'Odpocznij w obozie', czas: 6, f: odpocznij } : { n: 'Wezwij kuriera', czas: 2, f: wezwij }]);
    if (solo()) w.push(...SC.akcje()); else w.push([STATEK3D.doKadluba(gracz.x, gracz.y), 5, { n: 'Wejdź na statek kuriera', czas: 0.05, f: POKLAD.wejdz }]);
    const b = w.filter(([d, r]) => d < r).sort((a, c) => a[0] - c[0]); return b.length ? b[0][2] : null;
  }
  // ---------- Obóz: kurier odleciał, a postać została ----------
  // Namiot z płachty na otwartym terenie, szałas z gałęzi w lesie. Odpoczynek leczy do połowy progu, ogień trzyma zwierzęta z dala.
  const kluczObozu = () => `b0r5-wyprawa-oboz-${stan.wyprawa}`;
  function notujOboz() { if (stan.wyprawa) try { if (stan.oboz) localStorage.setItem(kluczObozu(), JSON.stringify(stan.oboz)); else localStorage.removeItem(kluczObozu()); } catch { /* obóz stanie od nowa po odświeżeniu */ } }
  const maOboz = () => { try { return !!localStorage.getItem(kluczObozu()); } catch { return false; } };
  function rozbijOboz() {
    let m = null; try { const z = stan.wyprawa && JSON.parse(localStorage.getItem(kluczObozu())); if (z && Math.hypot(z.x - gracz.x, z.y - gracz.y) < 5000) m = z; } catch { /* brak zapisu */ }
    for (let k = 0; k < 40 && !m; k++) { const a = k * 2.4, d = 4 + k * 0.5, x = gracz.x + Math.cos(a) * d, y = gracz.y + Math.sin(a) * d; if (suche(x, y)) m = { x, y, las: biom(wysokosc(x, y), wilgotnosc(x, y), x, y) === 'las' }; }
    if (!m) m = { x: gracz.x + 4, y: gracz.y, las: false }; stan.oboz = m; notujOboz(); odNowaWokol(m.x, m.y, 10);
    zapis(m.las ? 'Stawiasz szałas z gałęzi. Od dziś żyjesz na dziko.' : 'Rozbijasz namiot z płachty. Od dziś żyjesz na dziko.', 'dobre');
  }
  // Teren z roślinami liczy się od nowa tylko tam, gdzie stał albo staje statek; reszta kadru zostaje na ekranie.
  function odNowaWokol(x, y, r = 36) { for (const k of [...kawalki.keys()]) { const [i, j] = k.split(',').map(Number); if (Math.hypot(zawinDx((i + 0.5) * KAW - x), (j + 0.5) * KAW - y) < r + KAW * 0.71) kawalki.delete(k); } }
  function statekNa(x, y, zostawPas = false) { odNowaWokol(ladownik.x, ladownik.y); ladownik.x = x; ladownik.y = y; ladownik.h = STATEK3D.podstawa(x, y); POKLAD.zeruj(); if (stan.postac && !LOT.l.wl) [gracz.x, gracz.y] = STATEK3D.wypchnij(gracz.x, gracz.y); od.sx = x; od.sy = y; odNowaWokol(x, y); if (!zostawPas) HORYZONT.zeruj(); }
  const daleko = () => odl(ladownik, gracz) > 400;
  function statekZmienil(x, y) { stan.poprzednie = [ladownik.x, ladownik.y]; statekNa(x, y); if (daleko()) { if (!stan.oboz) rozbijOboz(); mow('Lecimy dalej. Kto został, niech pali ognisko, znajdziemy was po dymie.'); } else { stan.oboz = null; notujOboz(); mow('Wylądowaliśmy. Ktoś zamawiał transport?'); } if (stan.panel) AKCJE.zamknij(); }
  // Statek zmienia miejsce: gdy startuje albo siada w pobliżu, widać to, a gracz gra dalej. Daleko od gracza po prostu już tam stoi.
  function statekLeci(x, y) {
    const tu = Math.hypot(zawinDx(x - gracz.x), y - gracz.y) < 250; if (!STATEK3D.gotowy() || !stan.postac || LOT.l.wl || (!tu && odl(ladownik, gracz) > 170)) { LOT.przerwij(); statekZmienil(x, y); return; }
    POKLAD.przerwij(); stan.poprzednie = [ladownik.x, ladownik.y];
    LOT.przylot(x, y, tu ? { naMiejsce: () => statekNa(x, y, true), gotowe: () => { [gracz.x, gracz.y] = STATEK3D.wypchnij(gracz.x, gracz.y); stan.oboz = null; notujOboz(); mow('Wylądowaliśmy. Ktoś zamawiał transport?'); } } : { daleko: true, naMiejsce: () => {}, gotowe: () => statekZmienil(x, y) });
  }
  // Premium „Leć do mnie”: kurier siada na równym miejscu obok gracza, najchętniej tam, gdzie widać to na ekranie.
  function przylec() {
    if (solo()) return;
    if (!stan.przylot || !zywy() || stan.orbita || POKLAD.zajety()) return; if (LOT.cel() || stan.odlotPo) { mow('Już lecę. Daj mi chwilę.'); return; }
    if (STATEK3D.doKadluba(gracz.x, gracz.y) < 45) { mow('Stoję tuż obok. Rozejrzyj się.'); return; }
    let m = null; for (const d of [36, 43, 51, 60, 72]) for (let k = 0; k < 16 && !m; k++) { const a = (k % 2 ? 0.75 : -0.25) * Math.PI + Math.ceil((k >> 1) / 2) * (k & 2 ? 1 : -1) * 0.39, x = gracz.x + Math.cos(a) * d, y = gracz.y + Math.sin(a) * d; if (LOT.rowno(x, y)) m = [x, y]; }
    if (!m) { const q = LOT.miejsce(gracz.x + 60, gracz.y - 60); if (q && Math.hypot(q[0] - gracz.x, q[1] - gracz.y) > 34) m = q; } if (!m) { mow('Nie mam u was gdzie usiąść. Przejdźcie na równiejszy teren.'); return; }
    ZAPIS.zdarzenie('przylec', { x: gracz.x, y: gracz.y, sx: m[0], sy: m[1] }); mow('Widzę cię. Siadam obok, uważaj na oczy.'); statekLeci(...m);
  }
  function przenies(x, y) { LOT.przerwij(); stan.odlotPo = null; gracz.x = px = kamera.x = x; gracz.y = py = kamera.y = y; gracz.cel = null; stan.cel = null; stan.akcja = null; stan.oboz = null; notujOboz(); mapaReset(x, y); POKLAD.zeruj(); [gracz.x, gracz.y] = STATEK3D.wypchnij(x, y); px = gracz.x; py = gracz.y; HORYZONT.zeruj(); zapis('Statek wystartował z tobą na pokładzie.', 'dobre'); }
  function odpocznij() { const p = stan.postac, do_ = Math.ceil(prog() / 2); p.rany = Math.min(p.rany, do_); p.skutki = {}; zapis('Odpoczynek przy ogniu. Rany opatrzone byle czym, ale trzyma.', 'dobre'); }
  function wezwij() {
    if (LOT.cel()) return;
    const a = hash(SP + 763, Math.round(stan.oboz.x), 0) / 4294967296 * 6.283, m = LOT.miejsce(stan.oboz.x + Math.cos(a) * 45, stan.oboz.y + Math.sin(a) * 45); if (!m) { mow('Nie mam u was gdzie usiąść. Przejdźcie na równiejszy teren.'); return; }
    ZAPIS.zdarzenie('wezwij', { x: gracz.x, y: gracz.y, sx: m[0], sy: m[1] }); mow('Widzę dym. Siadam.'); statekLeci(...m);
  }
  function rysOboz(g, x, y) {                              // zastępczy rysunek do czasu obrazu (PRZEKAZANIE.md)
    const las = stan.oboz.las, t = performance.now() / 1000; g.save(); g.lineCap = 'round'; g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x + 4, y + 2, 44, 17, 0, 0, 7); g.fill();
    const sc = (p, k) => { g.fillStyle = k; g.beginPath(); p.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](x + a, y + b)); g.closePath(); g.fill(); };
    sc([[-38, -4], [-6, -46], [8, 10]], las ? '#3b2f1e' : '#8b7f63'); sc([[-6, -46], [34, -34], [42, -2], [8, 10]], las ? '#4d4a2a' : '#6d634d'); sc([[-22, 0], [-7, -32], [0, 6]], '#14110c');
    if (las) { for (let i = 0; i < 26; i++) { const u = (i * 0.618) % 1, v = (i * 0.383) % 1, ax = x - 6 + u * 40 + v * 8, ay = y - 44 + u * 11 + v * 42; g.strokeStyle = ['#5d6b34', '#6f5a36', '#465627'][i % 3]; g.lineWidth = 2.4; g.beginPath(); g.moveTo(ax, ay); g.lineTo(ax + 5 - (i % 4) * 3, ay + 11); g.stroke(); } }
    else { g.strokeStyle = 'rgba(30,24,14,.6)'; g.lineWidth = 1.2; for (const [a, b, c, d] of [[-6, -46, 8, 10], [-6, -46, 34, -34], [34, -34, 48, 2], [-38, -4, -46, 4]]) { g.beginPath(); g.moveTo(x + a, y + b); g.lineTo(x + c, y + d); g.stroke(); } }
    const ox = x - 34, oy = y + 22, m = 1 + Math.sin(t * 9) * 0.12; g.fillStyle = '#4a4540'; for (let i = 0; i < 8; i++) { g.beginPath(); g.ellipse(ox + Math.cos(i * 0.785) * 10, oy + Math.sin(i * 0.785) * 5, 3, 2, 0, 0, 7); g.fill(); }
    const s = g.createRadialGradient(ox, oy - 5, 1, ox, oy - 5, 34 * m); s.addColorStop(0, 'rgba(255,170,70,.55)'); s.addColorStop(1, 'rgba(255,120,30,0)'); g.fillStyle = s; g.fillRect(ox - 40, oy - 45, 80, 80);
    for (const [r, k] of [[1, '#e0641e'], [0.6, '#ffc65a']]) { g.fillStyle = k; g.beginPath(); g.moveTo(ox - 6 * r, oy); g.quadraticCurveTo(ox - 5 * r, oy - 9 * r, ox + Math.sin(t * 7) * 2, oy - 19 * r * m); g.quadraticCurveTo(ox + 6 * r, oy - 8 * r, ox + 6 * r, oy); g.fill(); } g.restore();
  }
  function uzyj() { if (zywy() && POKLAD.wewnatrz() && !stan.panel) { prom(); return; } if (!zywy() || POKLAD.zajety()) return; const q = naWyciagniecie(); if (!q) return; gracz.cel = null; stan.cel = null; stan.akcja = { n: q.n, t: 0, czas: q.czas, f: q.f, x: gracz.x, y: gracz.y, z: q.z }; }
  function lecz() {
    const p = stan.postac; if (!zywy() || stan.akcja) return; if (!p.medpakiety) { mow('Nie masz medpakietów. Na statku jest zapas.'); return; } if (p.rany <= 0) { mow('Nie masz ran.'); return; }
    gracz.cel = null; stan.akcja = { n: 'Opatrywanie', t: 0, czas: 2, x: gracz.x, y: gracz.y, f: () => { const ile = 5 + (p.um.medycyna || 0); p.medpakiety--; p.rany = Math.max(0, p.rany - ile); delete p.skutki.krwawi; napis(gracz, `+${ile}`, [120, 230, 140]); ZAPIS.zdarzenie('medpakiet'); } };
  }
  function oskoruj(m) {
    const p = stan.postac, w = WALKA.rzut(p.cechy.spryt, p.um.przetrwanie || 0, 1, maKr('wydobywak', 'zielony') ? 1 : 0, 0, los); let co = '', plyta = 0; m.zabrane = true;
    if (w.s > 0) { co = m.gat.kl === 'drapieznik' ? 'skoraD' : 'skoraR'; p[co]++; napis(m, m.gat.skora, [230, 210, 160], 14); zapis(`Zdobycz: ${m.gat.skora}.`, 'dobre'); } else zapis('Skóra zniszczona przy zdejmowaniu.');
    if (m.gat.kl === 'drapieznik' && (w.p > 0 || los() < 0.3)) { plyta = 1; p.plyty++; napis(m, 'płyta kostna', [230, 230, 220], 14); zapis('Zdobycz: płyta kostna.', 'dobre'); }
    if (co || plyta) ZAPIS.zdarzenie('skora', { co, plyta });
    if ((co || plyta) && p.zdjety) {                       // bez plecaka na plecach łupy bierze eskorta (inaczej trafiłyby do zdjętego plecaka)
      const n = LADUNEK.mam() ? LADUNEK.lupy() : 0; zapis(n ? 'Nie masz plecaka: skórę niesie eskorta.' : `Nie masz plecaka, a eskorty nie ma obok: łup trafia do plecaka, który leży ${p.zdjety === 'statek' ? 'na statku' : 'tam, gdzie go zdjąłeś'}.`, n ? 'dobre' : 'zle');
    }
    ciezar();
  }
  // Wydobycie: narzędziem szybko, cicho i na Intelekt. Gołymi rękami długo, głośno i na Krzepę, a rdzeń wychodzi najwyżej jako kryształ.
  function gornik() {
    const p = stan.postac, q = SPRZET.rodzaj(p, 'wydobywak'), ok = q && SPRZET.zasilone(q), j = (k) => (ok && maKr('wydobywak', k)?.j) || 0;
    return ok ? { q, czas: 2.6 * (1 - 0.1 * j('czerwony') - 0.15 * j('zolty')), cecha: p.cechy.intelekt, um: p.um.mechanika || 0, trud: 0, halas: j('niebieski') ? 10 : 25 + 15 * j('czerwony'), latwiej: j('fioletowy') ? 1 : 0 } : { q: null, czas: 6, cecha: p.cechy.krzepa, um: p.um.atletyka || 0, trud: 1, halas: 60, latwiej: 0 };
  }
  function wydobadz(z) {
    const n = gornik(), p = stan.postac, w = WALKA.rzut(n.cecha, n.um, Math.max(1, z.j + n.trud - (z.j > 2 ? n.latwiej : 0)), 1, 0, los), j = Math.min(z.j, n.q ? 3 : 2) - (w.s > 0 ? 0 : 1), nazwa = WALKA.KOLORY[z.kolor].nazwa;
    if (n.q) SPRZET.zuzyj(n.q, SPRZET.zuzycie(n.q)); rozpadnij(z); z.ile--; stan.wydobyte[z.kl] = (stan.wydobyte[z.kl] || 0) + 1; stan.halas = Math.max(stan.halas, n.halas); STWORZENIA.zaalarmuj(gracz.x, gracz.y, n.halas); ZAPIS.zdarzenie('wydobycie', { kl: z.kl, j, x: gracz.x, y: gracz.y });
    if (j < 1) { napis(z, 'rozsypany', [170, 170, 165], 14); zapis(`Kryształ (${nazwa}) rozsypał się przy wydobyciu.`, 'zle'); }
    else { p.licz.krysztaly++; liczZapisz(); p.krysztaly.push({ kolor: z.kolor, j }); dzwiek('krysztal'); napis(z, `${nazwa} ${WALKA.JAKOSC[j]}`, WALKA.KOLORY[z.kolor].kol, 14); zapis(`Zdobycz: ${nazwa} ${WALKA.JAKOSC[j]}${j < z.j ? ', uszkodzony przy wydobyciu' : ''}. I: osadź go w sprzęcie.`, 'dobre'); }
    if (z.ile <= 0) stan.znane.delete(z.kl); ciezar(); if (solo()) SC.krysztal();
  }
  function ciezar() { const p = stan.postac, w = SPRZET.waga(p); if (w > SPRZET.LEKKO && w - (stan.wagaB || 0) > 2) { komunikatRzadko(`Plecak waży ${Math.round(w)} kg i spowalnia.`); } stan.wagaB = w; }
  function podnies(q) { if (!SPRZET.wez(stan.postac, q, stan.ziemia)) komunikat('Plecak jest pełny.'); }
  function dziedzicz(q) {                                  // torba w całości, sprzęt po kolei, póki plecak uniesie. Reszta zostaje przy ciele
    const p = stan.postac, s = q.postac; for (const k of ['skoraD', 'skoraR', 'plyty', 'medpakiety']) { p[k] += s[k]; s[k] = 0; } p.krysztaly.push(...s.krysztaly); s.krysztaly = []; ZAPIS.zdarzenie('cialo', { id: q.id, x: gracz.x, y: gracz.y });
    for (const r of [...s.rzeczy].sort((a, b) => SPRZET.wagaRzeczy(a) - SPRZET.wagaRzeczy(b))) SPRZET.wez(p, r, s.rzeczy);
    if (!s.rzeczy.length) { stan.zmarli = stan.zmarli.filter((w) => w !== q); zapis(`${p.imie} przejmuje ekwipunek po: ${s.imie}.`, 'dobre'); } else zapis(`Przy ciele zostało: ${s.rzeczy.map((r) => SPRZET.opis(r).nazwa.toLowerCase()).join(', ')}. Plecak jest pełny.`);
    ciezar();
  }
  // Wymiana magazynka: w walce szybka, stary spada na ziemię; w spokoju wolniejsza, stary wraca do plecaka.
  function przeladuj(urz) {
    const p = stan.postac, q = urz || wReku(); if (!zywy() || stan.akcja?.ruch) return; if (!q || !SPRZET.opis(q).mag) { komunikatRzadko('Ta broń nie ma magazynka.'); return; } const m = SPRZET.zapas(p, q); if (!m) { komunikatRzadko('Nie masz pełniejszego magazynka.'); return; }
    const szybko = !urz && (!!stan.cel || [...STWORZENIA.D.grupy.values()].some((g) => g.stan === 'walka')); stan.akcja = { n: 'Wymiana magazynka', ruch: true, t: 0, czas: szybko ? 1.5 : 3, x: gracz.x, y: gracz.y, f: () => { if (p.rzeczy.includes(m) && p.rzeczy.includes(q)) { const stary = q.mag; SPRZET.magazynek(p, q, m, szybko && !!stary); if (stary && !szybko && SPRZET.doLadowarki(p, stary)) zapis('Stary magazynek ładuje się w ładowarce słonecznej.', 'dobre'); } dzwiek('tep'); } };
  }
  const MARUDZI = ['Wracam w Taungsday. Albo w Zhellday. Zależy, co będzie w zbiorniku.', 'Znałem jednego, co został na dziko. Dziś ma szałas z widokiem i nie odbiera.', 'Spiżarnia świeci pustkami. Kryształy, ludzie, kryształy!', 'Na orbicie jem trzeci dzień te same racje. Macie coś na wymianę?', 'Paliwo kosztuje, jedzenie kosztuje. Wy na razie tylko kosztujecie.', 'Skaner pokazuje kryształy na całym kontynencie, a wy oglądacie kwiatki?', 'Jak jedzenie się skończy, wracam do cywilizacji. Z wami albo bez was.'];
  function prom() { stan.panel = true; stan.ekran = 'statek'; PANEL.obiekt(null); gracz.cel = null; klawisze.clear(); stan.wybrany = null; stan.szafka = true; odswiez(); }      // na statku: szafki, stojak, opatrunek, stół do pancerza
  // ---------- Orbita: początek wyprawy. Pod spodem nic nie widać, dostępne jest wnętrze statku i wybór lądowiska ----------
  function naOrbicie() {
    stan.orbita = true; POKLAD.zeruj(); document.body.classList.add('naorbicie'); stan.panel = true; stan.szafka = true; gracz.cel = null; klawisze.clear(); EKRANY.st.mowa = `Krążymy nad ${P.nazwa}. Skanujcie i mówcie, gdzie siadać. Po lądowaniu nie ma reklamacji.`; AKCJE.ekran({ n: 'orbita' }); zapis(WSTEP);
  }
  function zejdz(x, y, przes) {                            // lądowisko wybrane: świat przenosi się tam, a statek schodzi z góry
    if (!stan.orbita) return; stan.orbita = false; document.body.classList.remove('naorbicie'); stan.panel = false; stan.wybrany = null; if (stan.postac) odswiez(); if (przes !== undefined) zegar.przes = przes;
    pierwsze = null; stan.zloza.clear(); STWORZENIA.D.dodatkowe.length = 0; STWORZENIA.D.grupy.clear(); statekNa(x, y); stan.baza = [x, y]; gracz.x = px = kamera.x = x; gracz.y = py = kamera.y = y; mapaReset(x, y); pierwszeZloze(x, y);
    for (const z of zlozaWokol(x, y, 1500)) stan.znane.set(z.kl, z); notuj(); LOT.zOrbity(x, y); if (stan.postac) mow('Trzymać się. Schodzimy.');
  }
  function opatrz() {                                      // bezpieczne miejsce: leczenie kosztuje rację
    const p = stan.postac; if (!przyPromie()) return; if (stan.jedzenie > 0) { stan.jedzenie--; p.rany = 0; p.krytyczne = 0; p.skutki = {}; mow(`Rany opatrzone. Racji zostało: ${stan.jedzenie}.${stan.jedzenie < 3 ? ' Przynieście kryształy!' : ''}`); }
    else { p.rany = Math.min(p.rany, Math.ceil(prog() / 2)); mow('Koniec racji, więc i koniec leczenia. Daj mi kryształ, to załatwię jedzenie.'); }
    ZAPIS.zdarzenie('statek', { x: gracz.x, y: gracz.y }); odswiez();
  }
  const przyPromie = () => !!stan.orbita || POKLAD.wewnatrz();      // w środku statku: szafki, warsztat, kurier

  // ---------- Skaner ----------
  function skanuj() {
    if (!zywy() || mapa.skanuje) return; const q = SPRZET.rodzaj(stan.postac, 'skaner'); if (!q) { komunikat('Nie masz skanera. Trzy wiszą w szafkach na statku.'); return; }
    if (!SPRZET.zasilone(q)) { if (SPRZET.zapas(stan.postac, q)) przeladuj(q); else komunikat('Skaner potrzebuje magazynka pistoletowego.'); return; } if (!wBezruchu()) { komunikat('Skaner działa tylko w bezruchu.'); return; }
    const f = maKr('skaner', 'fioletowy'), z = maKr('skaner', 'zolty'), R = 600 + (f ? f.j * 150 : 0); SPRZET.zuzyj(q, SPRZET.zuzycie(q)); stan.skan = { x: gracz.x, y: gracz.y, R, szybciej: z ? z.j * 0.2 : 0 }; mapa.skanuje = { t0: performance.now(), x: gracz.x, y: gracz.y, r: 0, zasieg: R, cicho: true }; dzwiek('skan');
  }
  function skanKrok(dt) {
    const s = stan.skan; if (!s) return; if (mapa.skanuje) { mapa.skanuje.t0 -= dt * 1000 * s.szybciej; return; } stan.skan = null;
    const l = zlozaWokol(s.x, s.y, s.R), nowe = l.filter((z) => !stan.znane.has(z.kl)); for (const z of nowe) stan.znane.set(z.kl, z); notuj();
    if (!l.length) { zapis(`Skaner: brak sygnatur w promieniu ${s.R} m.`); return; }
    const b = l.sort((a, c) => odl(a, gracz) - odl(c, gracz))[0]; zapis(`Skaner: ${l.length === 1 ? 'jedna sygnatura' : `sygnatury: ${l.length}`}. Najbliższa ${Math.round(odl(b, gracz))} m, ${kierunekSwiata(b.x - gracz.x, b.y - gracz.y)}.`, 'dobre');
  }

  // ---------- Krok gry ----------
  const LADUJE = ['Stoimy. Tym razem nic nie odpadło.', 'Ładnie tu. Zobaczymy, co nas tu zje.', 'Silniki stygną. Bierzcie skaner i ruszajcie.', 'Miękko, prawda? Proszę o tym pamiętać przy wypłacie.'];
  let px = 0, py = 0;
  function krok(dt) {
    const p = stan.postac; if (!p) { px = gracz.x; py = gracz.y; return; }
    if (LOT.l.wl) { if (LOT.l.faza === 'start') stan.poprzednie = [LOT.l.sx, LOT.l.sy]; POKLAD.zeruj(); const siadl = LOT.krok(dt); px = gracz.x; py = gracz.y; if (siadl) { const q = LOT.l, zGory = q.zGory; q.zGory = false; if (!zGory) ZAPIS.zdarzenie('lot', { x: q.dom[0], y: q.dom[1], sx: ladownik.x, sy: ladownik.y }); stan.oboz = null; notujOboz(); POKLAD.naPoklad(); px = gracz.x; py = gracz.y; stan.strzaly.length = stan.napisy.length = 0; STWORZENIA.wokol(gracz.x, gracz.y); mow(LADUJE[Math.floor(los() * LADUJE.length)]); zapis('Statek wylądował. Szafki i medpakiety masz pod ręką.', 'dobre'); if (zGory && stan.postac) { zapis('Skaner statku zaznaczył złoża w promieniu 1,5 km.', 'dobre'); EKRANY.st.mowa = 'Stoimy. Weźcie z szafek, co trzeba, i po kryształy.'; prom(); } else POKLAD.zejdz(); } uiKrok(dt); return; }
    LOT.przylotKrok(dt); POKLAD.krok(dt);
    if (stan.odlotPo && !POKLAD.zajety() && ESKORTA.wyszli() && STATEK3D.doKadluba(gracz.x, gracz.y) > 1.5) { const m = stan.odlotPo; stan.odlotPo = null; statekLeci(...m); }      // kurier startuje, gdy wszyscy zeszli z trapu
    const vx = gracz.x - px, vy = gracz.y - py, ruszyl = Math.hypot(vx, vy); px = gracz.x; py = gracz.y;
    if (ruszyl > 0.002 && ruszyl < 2 && stan.celujeT < 0.35) stan.kat = Math.atan2(vy, vx);
    if (ruszyl < 2) p.licz.m += ruszyl;
    stan.stoiT = ruszyl < 0.005 ? stan.stoiT + dt : 0; stan.halas = Math.max(stan.halas - dt * 40, ruszyl < 0.005 ? 5 : (ruszyl / dt > 6 ? 24 : stan.cicho ? 4 : 12) * (2 - SPRZET.tempo(p)));
    const bieg = klawisze.has('shift') && ruszyl > 0.01; if (bieg) stan.cicho = false; stan.oddech = Math.max(0, Math.min(1, stan.oddech + dt * (bieg ? -0.13 : 0.16))); if (stan.oddech <= 0.01) { klawisze.delete('shift'); komunikatRzadko('Brak tchu. Zwolnij.'); }
    const krew = WALKA.skutkiKrok(p, dt); if (krew && zywy()) { p.rany += krew; napis(gracz, `−${krew}`, [220, 60, 60], 14); if (p.rany >= prog()) upadek('utrata krwi'); }
    if (p.lezyT > 0 && !stan.koniec) { p.lezyT -= dt; if (p.lezyT <= 0) { p.rany = Math.max(0, prog() - 4); p.skutki = {}; for (const g of STWORZENIA.D.grupy.values()) if (g.stan === 'walka') { g.stan = 'wraca'; g.t = 9; } zapis(`${p.imie} odzyskuje przytomność.`); } }
    stan.doskokT -= dt; if (stan.doskok) { stan.doskok.t -= dt; const nx = gracz.x + stan.doskok.x * 13 * dt, ny = gracz.y + stan.doskok.y * 13 * dt; if (swiat.mozna(nx, ny, gracz.x, gracz.y)) { gracz.x = nx; gracz.y = ny; } if (stan.doskok.t <= 0) stan.doskok = null; }
    const a = stan.akcja; if (a) { if (!a.ruch && Math.hypot(gracz.x - a.x, gracz.y - a.y) > 0.4) stan.akcja = null; else if ((a.t += dt) >= a.czas) { stan.akcja = null; a.f(); if (stan.panel) odswiez(); } }
    WZROK.krok(gracz.x, gracz.y, noc(gracz.x), !!maKr('lornetka', 'niebieski') && HORYZONT.lor.wl); if (!mapa.otwarta) HORYZONT.krok(gracz.x, gracz.y);
    if ((stan.budzT -= dt) <= 0) { stan.budzT = 0.5; STWORZENIA.wokol(gracz.x, gracz.y); }
    STWORZENIA.krok({ x: gracz.x, y: gracz.y, zywy: zywy() && !POKLAD.bezpiecznie(), halas: stan.halas, widok: widocznosc() }, dt);
    if (zywy()) { autoCel(); walkaKrok(dt); } ESKORTA.krok(dt); graczeKrok(dt); skanKrok(dt);
    for (const m of STWORZENIA.wszystkie()) m.al = Math.max(0, Math.min(1, (m.al || 0) + dt * (WZROK.widac(m.x, m.y) ? 5 : -5)));
    for (const z of zlozaWokol(gracz.x, gracz.y, 60)) if (!stan.znane.has(z.kl) && WZROK.widac(z.x, z.y)) { stan.znane.set(z.kl, z); notuj(); zapis(`Widać kryształy: ${WALKA.KOLORY[z.kolor].nazwa}.`, 'dobre'); }
    for (const m of stan.padlina) m.padl += dt; for (const l of [stan.strzaly, stan.napisy]) { for (const q of l) q.t += dt; while (l.length && l[0].t > 1.6) l.shift(); }
    stan.uderzenie = Math.max(0, stan.uderzenie - dt * 2.5); if ((stan.marudziT -= dt) <= 0 && zywy() && !solo()) { stan.marudziT = 150 + los() * 120; mow(MARUDZI[Math.floor(los() * MARUDZI.length)]); }
    if (HORYZONT.lor.wl) { const kl = (...l) => (l.some((k) => klawisze.has(k)) ? 1 : 0); HORYZONT.lorKrok(gracz.x, gracz.y, dt, kl('d', 'arrowright') - kl('a', 'arrowleft'), kl('w', 'arrowup') - kl('s', 'arrowdown'), klawisze.has('shift')); stan.kat = HORYZONT.norm(HORYZONT.lor.az); if ((stan.dalT -= dt) <= 0) { stan.dalT = 1.5; stan.dalekie = STWORZENIA.daleko(gracz.x, gracz.y, 1800); } }
    if ((stan.slonceT -= dt) <= 0) { stan.slonceT = 2; stan.slonce = noc(gracz.x) < 0.3 && biom(wysokosc(gracz.x, gracz.y), wilgotnosc(gracz.x, gracz.y), gracz.x, gracz.y) !== 'las' ? 1 : 0; } SPRZET.ladujSloncem(p, dt, stan.slonce);
    if (HORYZONT.lor.wl) { const q = SPRZET.rodzaj(p, 'lornetka'), n = q ? q.k.filter(Boolean).length : 0; if (!q) HORYZONT.lornetka(false); else if (n && SPRZET.zasilone(q)) SPRZET.zuzyj(q, dt * n / 30); }      // kryształ w lornetce: strzał na pół minuty
    if (solo()) SC.krok(dt); uiKrok(dt);
  }
  const predkosc = () => (!stan.postac ? 1 : !zywy() || stan.doskok || HORYZONT.lor.wl || stan.panel || SC?.zajety() || POKLAD.naTrapie() || POKLAD.wewnatrz() ? 0 : WALKA.tempoRuchu(stan.postac) * SPRZET.tempo(stan.postac) * (UBIOR.komplet(stan.postac) === 'zwiad' ? 1.08 : 1) * (stan.cicho && !klawisze.has('shift') ? 0.5 : 1));

  // ---------- Rysunek w scenie ----------
  const zaslaniane = []; let gpx0 = 0; const { katEkranu, strojOsoby, glowaOsoby, modelGotowy } = OSOBY3D;
  // Postacie: wspólny moduł osoby3d.js (płynny model z kreatora albo plansze), ten sam w Desancie.
  const rysOsobe = (g, x, y, p, o) => OSOBY3D.rysuj(g, x, y, p, o);
  function rysPostac(g, x, y) {
    const p = stan.postac, lezy = !zywy() && !(solo() && stan.koniec), t = performance.now() / 1000; zaslaniane.push([x, y, 1]); gpx0 = x;
    const b = bron(), q = wReku(), rodz = !q ? '' : b.wrecz ? '_noz' : q.t.startsWith('karabin') ? '_karabin' : '_pistolet', idzie = gracz.amp >= 0.3, bieg = idzie && klawisze.has('shift');
    const marsz = `${bieg ? 'bieg' : stan.cicho ? 'skrada' : 'chod'}${rodz}`, stoj = rodz === '_karabin' ? 'straz_stoi' : rodz ? `stoi${rodz}` : 'stoi', walczy = stan.celujeT > 0 && !lezy, odStrzalu = (performance.now() - stan.strzalOd) / 1000;
    const poza = lezy ? 'ginie' : stan.akcja && !stan.akcja.ruch ? 'kuca' : stan.doskok ? 'skok' : walczy ? 'celuje' : idzie ? 'chod' : mapa.skanuje ? 'skanuje' : 'stoi';
    // Model: dokładniejsza poza niż na planszach. Góra i nogi osobno, więc z biodra strzela się także w marszu.
    const cios = walczy && b.wrecz && odStrzalu < 0.75, m3 = poza === 'celuje' ? (b.wrecz ? (cios ? 'tnie' : stoj) : `${zBiodra() ? 'z_biodra' : rodz === '_karabin' ? 'celuje_strzal' : 'celuje_pistolet'}${zBiodra() && rodz === '_pistolet' ? '_pistolet' : ''}`) : poza === 'chod' ? marsz : poza === 'stoi' ? (stan.cicho ? `skrada${rodz}` : stoj) : poza;
    const model = { poza: m3, strzal: poza === 'celuje' && (!b.wrecz || cios) ? odStrzalu : undefined, dol: (poza === 'celuje' && idzie) ? marsz : undefined, stoi: poza === 'stoi' && stan.cicho, pusteRece: !q };
    if (rysOsobe(g, x, y, p, { model, poza,kat: katEkranu(stan.kat), faza: gracz.krok, t: lezy ? (performance.now() - stan.padT) / 1000 : t, zegar: t, ziarno: p.nr })) return;
    g.fillStyle = '#8a7a5c'; g.fillRect(x - 5, y - WZROST_PX, 10, WZROST_PX);      // zanim wczyta się plansza
  }
  // ---------- Rozpad złoża (edytor „Rozpad złoża” autora): przy kopaniu bryła drży i pęka, po każdym podejściu część odpada, na końcu zostaje pył ----------
  const ROZPAD_S = 0.9, PYL_S = 2.6, nrZloza = (z) => Math.round(z.x * 7 + z.y * 3) & 3;
  const rozpady = [];
  function rozpadnij(z) {
    z.bm ??= biom(z.h, wilgotnosc(z.x, z.y), z.x, z.y);
    const r = { z, przed: z.ile, po: z.ile - 1, od: performance.now(), parts: [] }, K = WALKA.KOLORY[z.kolor].kol, B = { plaza: [190, 165, 115], laka: [95, 90, 45], las: [70, 62, 35], bagno: [80, 80, 40], skaly: [165, 160, 150], snieg: [235, 232, 228] }[z.bm] || [150, 140, 120];
    const R = Math.max(0.62, [0.62, 0.8, 0.98, 1.18][Math.max(0, Math.min(3, z.ile - 1))]), g3 = () => Math.random() + Math.random() + Math.random() - 1.5, F = 0.143, col = `rgb(${B})`;
    for (let i = 0; i < (r.po <= 0 ? 130 : 60); i++) r.parts.push({ x: (Math.random() - 0.5) * R * 260 * F, y: (Math.random() - 0.4) * 70 * F, vx: (Math.random() - 0.5) * 340 * R * F, vy: (-40 - Math.random() * 240) * F, g: 140 * F, r: (3 + Math.random() * 7) * 0.3, a0: 0.3 + Math.random() * 0.3, life: 0.9 + Math.random() * 0.9, age: 0, col });
    for (let i = 0; i < 14; i++) r.parts.push({ x: g3() * 60 * F, y: g3() * 30 * F, vx: g3() * 220 * F, vy: -Math.random() * 200 * F, g: 60 * F, r: (1.5 + Math.random() * 2.5) * 0.4, a0: 0.9, life: 0.6 + Math.random() * 0.6, age: 0, col: `rgb(${K})`, add: 1 });
    if (r.po <= 0) for (let i = 0; i < 90; i++) r.parts.push({ x: 0, y: 0, tx: g3() * 110 * F, ty: (75 + g3() * 16) * F, rest: 1, r: (2 + Math.random() * 3) * 0.3, a0: 0.55, age: 0, col: `rgb(${B.map((v) => Math.round(v * 0.85))})` });
    for (let i = rozpady.length - 1; i >= 0; i--) if (rozpady[i].z === z) rozpady.splice(i, 1);
    rozpady.push(r); if (r.po > 0) KRYSZTALY3D.zloze?.(z.kolor, z.j, r.po, nrZloza(z), z.bm);      // obrazek po podejściu: niech czeka gotowy
  }
  function rysRozpad(g, x, y, o) {
    const r = o.r, z = r.z, now = performance.now(), s = (now - r.od) / 1000, dt = Math.min(0.05, (now - (r.ost || now)) / 1000); r.ost = now;
    if (s < ROZPAD_S) { const im = KRYSZTALY3D.rozpad?.(z.kolor, z.j, r.przed, r.po, nrZloza(z), z.bm, 2, 0, s / ROZPAD_S, s); if (im) { const w = 124, h = w * im.height / im.width; g.drawImage(im, x - w / 2, y - h * 0.62, w, h); } }
    const cx = x, cy = y - 3; g.save();
    for (const q of r.parts) {
      q.age += dt; if (q.rest) { const k = Math.min(1, dt * 3); q.x += (q.tx - q.x) * k; q.y += (q.ty - q.y) * k; } else { q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= Math.pow(0.25, dt); q.vy *= Math.pow(0.5, dt); }
      const a = q.rest ? q.a0 * Math.min(1, q.age * 1.5) * Math.min(1, (PYL_S + ROZPAD_S - s) / 0.8) : q.a0 * Math.max(0, 1 - q.age / q.life); if (a <= 0) continue;
      g.globalCompositeOperation = q.add ? 'lighter' : 'source-over'; g.globalAlpha = a; g.fillStyle = q.col; g.beginPath(); g.arc(cx + q.x, cy + q.y, q.r * (q.rest ? 1 : 1 + q.age * 0.6), 0, 7); g.fill();
    }
    g.restore();
  }
  function rysZloze(g, x, y, o) {
    const z = o.z, k = WALKA.KOLORY[z.kolor].kol, t = performance.now() / 1000, puls = 0.75 + Math.sin(t * 1.7 + z.x) * 0.15; if (!stan.znane.has(z.kl)) return;
    const a = stan.akcja; if (a?.z === z) {                 // kopanie: bryła drży i pęka coraz mocniej
      z.bm ??= biom(z.h, wilgotnosc(z.x, z.y), z.x, z.y); const im = KRYSZTALY3D.rozpad?.(z.kolor, z.j, z.ile, z.ile, nrZloza(z), z.bm, 1, Math.min(1, a.t / a.czas), 0, t);
      if (im) { const w = 124, h = w * im.height / im.width; g.drawImage(im, x - w / 2, y - h * 0.62, w, h); return; }
    }
    if (rozpady.some((r) => r.z === z && performance.now() - r.od < ROZPAD_S * 1000)) return;
    const gr = g.createRadialGradient(x, y - 8, 2, x, y - 8, 46); gr.addColorStop(0, bar(k, 0.42 * puls)); gr.addColorStop(1, bar(k, 0)); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y - 6, 46, 30, 0, 0, 7); g.fill();
    // Kryształy z edytora złóż (krysztaly3d.js, zloze): wielkość z tego, ile zostało, brud i pęknięcia z jakości; póki obrazka nie ma, proste graniastosłupy
    z.bm ??= biom(z.h, wilgotnosc(z.x, z.y), z.x, z.y);
    const im = KRYSZTALY3D.zloze?.(z.kolor, z.j, z.ile, nrZloza(z), z.bm); if (im) { const w = 124, h = w * im.height / im.width; g.drawImage(im, x - w / 2, y - h * 0.62, w, h); return; }
    const ile = z.ile * 2 + 1; for (let i = 0; i < ile; i++) {
      const a = los2(750, i, Math.round(z.x)), bx = x + (i - ile / 2 + 0.5) * 6 + a * 3, by = y + (i % 2 ? 3 : -3) + a * 3, w = 3 + a * 2.4, h = (13 + los2(751, i, Math.round(z.y)) * 14) * (0.8 + z.j * 0.15), n = (i - ile / 2) * 1.7;
      g.fillStyle = bar(mieszaj(k, [20, 24, 34], 0.45)); g.beginPath(); g.moveTo(bx - w, by); g.lineTo(bx - w + n, by - h * 0.75); g.lineTo(bx + n, by - h); g.lineTo(bx + n * 0.5, by + 2); g.closePath(); g.fill();
      g.fillStyle = bar(mieszaj(k, [255, 255, 255], 0.35), 0.95); g.beginPath(); g.moveTo(bx + n * 0.5, by + 2); g.lineTo(bx + n, by - h); g.lineTo(bx + w + n, by - h * 0.72); g.lineTo(bx + w, by); g.closePath(); g.fill();
    }
  }
  function rysZmarly(g, x, y, o) { rysOsobe(g, x, y, o.q.postac, { poza: 'ginie', kat: 0.4, t: (performance.now() - o.q.t) / 1000, zegar: performance.now() / 1000 }); g.strokeStyle = 'rgba(224,160,64,.8)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(x, y, 24, 11, 0, 0, 7); g.stroke(); }
  function rysPlecak(g, x, y) {                            // zdjęty plecak leży na ziemi: stelaż, worek, klapa i zwinięta karimata
    g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x, y, 15, 6, 0, 0, 7); g.fill(); g.save(); g.translate(x, y); g.rotate(-0.15);
    const r = (a, b, c, d, k) => { g.fillStyle = k; g.beginPath(); g.roundRect(a, b, c, d, 3); g.fill(); };
    r(-9, -22, 18, 22, '#4e5a3a'); r(-10, -24, 20, 8, '#3d4830'); r(-7, -10, 14, 6, '#46522f'); g.fillStyle = '#2b2f26'; g.fillRect(-9, -15, 18, 1.5); r(-11, -4, 22, 5, '#7a6a52');
    g.strokeStyle = '#1d211b'; g.lineWidth = 1.2; g.strokeRect(-9, -22, 18, 22); g.restore();
  }
  function rysRzecz(g, x, y, o) { const mag = SPRZET.czyMag(o.q); g.fillStyle = 'rgba(224,160,64,.28)'; g.beginPath(); g.ellipse(x, y, 11, 5.5, 0, 0, 7); g.fill(); g.save(); g.translate(x, y - 2); g.rotate(-0.4); g.fillStyle = '#23282e'; g.fillRect(mag ? -4 : -9, -2.5, mag ? 8 : 18, 5); g.fillStyle = '#e0a040'; g.fillRect(mag ? -3 : -8, -2, 3, 1.6); g.restore(); }
  // Statek kuriera: stary frachtowiec G9 Rigger. Model 3D jest w statek3d.js, a obraz autora zostaje w panelach i tam, gdzie nie ma WebGL 2.
  const STATEK = { szer: 480, x: 0.55, y: 0.8, zawis: 16, obraz: new Image(), cien: null };      // szer: px sceny; x, y: punkt obrazu nad miejscem postoju (0–1); zawis: px nad ziemią
  STATEK.obraz.onload = () => {
    const im = STATEK.obraz, c = document.createElement('canvas'); c.width = 300; c.height = Math.round(300 * im.naturalHeight / im.naturalWidth); const g = c.getContext('2d');
    g.filter = 'blur(5px)'; g.drawImage(im, 12, 8, c.width - 24, c.height - 16); g.filter = 'none'; g.globalCompositeOperation = 'source-in'; g.fillStyle = '#080a08'; g.fillRect(0, 0, c.width, c.height); STATEK.cien = c;
  };
  HORYZONT.STATEK.obraz = STATEK.obraz;
  STATEK.obraz.src = new URL('../../../assets/misje/statek_kuriera.webp', location.href).href;
  function rysProm(g, x, y) {
    if (STATEK3D.gotowy()) { STATEK3D.rysuj(g, x, y); return; }
    const im = STATEK.obraz; if (!STATEK.cien) return; const s = STATEK.szer, h = s * im.naturalHeight / im.naturalWidth, lx = x - s * STATEK.x, ly = y - h * STATEK.y;
    const za = zaslaniane.some(([a, b]) => a === gpx0 && b < y && a > lx + 10 && a < lx + s - 10 && b > ly);      // postać za kadłubem
    g.save(); g.globalAlpha = 0.5; g.drawImage(STATEK.cien, lx + 10, ly + h * 0.1, s, h); g.globalAlpha = za ? 0.45 : 1; g.imageSmoothingQuality = 'high'; g.drawImage(im, lx, ly - STATEK.zawis, s, h); g.restore();
  }
  // ---------- Inni gracze: serwer podaje ich ścieżkę z ostatnich sekund (co 2–4 s, gdy są blisko), a tu odtwarza się ją z opóźnieniem ----------
  // Każdy ma własny zegar odtwarzania: idzie zwykłym tempem, trochę szybciej, gdy zostaje w tyle, trochę wolniej, gdy dogania koniec ścieżki.
  // Nigdy nie przeskakuje, więc ruch jest płynny; opóźnienie ustala się na ok. 7 s. Przebiegła obok mnie o 12:30:15, u ciebie przebiegnie o 12:30:22.
  // Eskorta: każdy szturmowiec idzie przy jednym graczu. Rozdziela dowódca (stan.dowodca, mianuje MG), a bez niego kurier: po równo, najwyżej
  // ESKORTA.ILU na gracza, reszta pilnuje statku. Przeglądarka gracza liczy tylko swoją eskortę i wysyła ją w ścieżce, u innych jest odtwarzana.
  const gracze = new Map(), ZAPAS = 7000;
  const grajacy = () => [...(stan.postac ? [{ id: stan.postac.id, imie: stan.postac.imie, ja: true }] : []), ...[...gracze.values()].map((q) => ({ id: q.id, imie: q.imie }))].sort((a, b) => a.id - b.id);
  function przydzial() {                                   // kompan → postać gracza, przy której idzie (0: pilnuje statku)
    const szt = stan.zaloga.filter(ESKORTA.szturmowiec).sort((a, b) => a.id - b.id), g = grajacy().map((o) => o.id), m = new Map();
    if (stan.dowodca) { for (const z of szt) m.set(z.id, g.includes(z.przy) ? z.przy : 0); return m; }
    const ile = new Map(); let i = 0;
    for (const z of szt) { let kto = 0; for (let n = 0; n < g.length; n++) { const k = g[(i + n) % g.length]; if ((ile.get(k) || 0) < ESKORTA.ILU) { kto = k; i = (i + n + 1) % g.length; break; } } m.set(z.id, kto); if (kto) ile.set(kto, (ile.get(kto) || 0) + 1); }
    return m;
  }
  const mojaEskorta = () => { if (!stan.wyprawa) return null; const m = przydzial(), ja = stan.postac?.id; return stan.zaloga.filter((z) => ja && m.get(z.id) === ja); };
  function dowodzenie() {                                   // dla zakładki Załoga
    const ja = stan.postac?.id, d = stan.dowodca, kto = d ? grajacy().find((o) => o.id === d)?.imie || stan.inni.find((o) => o.id === d)?.imie || 'dowódca' : 'kurier';
    return { kto, dowodca: d, ja, mg: !!stan.mg, moge: !!stan.wyprawa && (!!stan.mg || (!!d && d === ja)), grajacy: grajacy(), przydzial: przydzial() };
  }
  function przydziel(k, doKogo) { const z = stan.zaloga.find((q) => q.id === k); if (!z) return; z.przy = doKogo; ZAPIS.zdarzenie('przydziel', { k, do: doKogo }); }
  function mianuj(id) {                                    // nowy dowódca zaczyna od tego, jak rozstawił eskortę kurier (zapisane na serwerze, żeby wszyscy widzieli to samo)
    const m = przydzial(); stan.dowodca = id || null; ZAPIS.zdarzenie('dowodca', { id: id || 0 }); if (!id) return;
    for (const [k, v] of m) { const z = stan.zaloga.find((q) => q.id === k); if (z && z.przy == null) { z.przy = v; ZAPIS.zdarzenie('przydziel', { k, do: v }); } }
  }
  function eskortaProbka() {
    if (LOT.l.wl) return null; const o = []; for (const q of ESKORTA.ludzie) if (q.trap?.faza !== 'srodek' && q.zrodlo?.id) o.push([q.zrodlo.id, Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100, q.pada > 0 ? 1 : q.celujeT > 0 ? 2 : 0]); return o;
  }
  function przyjmijGraczy(l) {
    const byli = new Set(gracze.keys());
    for (const o of l) { byli.delete(o.id); let q = gracze.get(o.id); if (!q) gracze.set(o.id, q = { id: o.id, x: o.slad?.[0]?.[1] ?? o.x, y: o.slad?.[0]?.[2] ?? o.y, tx: o.x, ty: o.y, v: 0, kat: 0, krok: 0, slad: [], p: { wyglad: o.wyglad || {}, nr: o.id } });
      q.imie = o.imie; q.tx = o.x; q.ty = o.y; const ost = q.slad.at(-1)?.[0] ?? 0; for (const p of o.slad || []) if (p[0] > ost) q.slad.push(p); }
    for (const id of byli) gracze.delete(id);
  }
  const graczBlisko = () => { for (const q of gracze.values()) if (Math.hypot(zawinDx(q.x - gracz.x), q.y - gracz.y) < 300) return true; return false; };
  function graczeKrok(dt) {
    for (const q of gracze.values()) {
      const L = q.slad; let nx, ny;
      if (L.length) {
        const kon = L.at(-1)[0]; if (q.pt === undefined) q.pt = Math.max(L[0][0], kon - ZAPAS);
        const lag = kon - q.pt, tempo = lag > ZAPAS * 1.6 ? 1.25 : lag > ZAPAS * 1.15 ? 1.06 : lag < ZAPAS * 0.4 ? 0.8 : lag < ZAPAS * 0.75 ? 0.94 : 1;
        q.pt = Math.min(kon, q.pt + dt * 1000 * tempo); while (L.length > 2 && L[1][0] <= q.pt) L.shift();
        const [a, b = a] = L, u = b[0] > a[0] ? Math.max(0, Math.min(1, (q.pt - a[0]) / (b[0] - a[0]))) : 1; nx = a[1] + (b[1] - a[1]) * u; ny = a[2] + (b[2] - a[2]) * u;
        eskortaKrok(q, a, b, u, dt);
      }
      else { const dx = q.tx - q.x, dy = q.ty - q.y, d = Math.hypot(dx, dy), s = Math.min(d, Math.min(9, Math.max(1.4, d / 3.5)) * dt); nx = d < 0.05 ? q.x : q.x + dx / d * s; ny = d < 0.05 ? q.y : q.y + dy / d * s; }
      const d = Math.hypot(nx - q.x, ny - q.y); if (d > 150) { q.x = nx; q.y = ny; q.v = 0; continue; }
      const v = dt > 0 ? d / dt : 0; q.v += (v - q.v) * Math.min(1, dt * 8); if (d > 0.01) { q.kat = Math.atan2(ny - q.y, nx - q.x); q.krok += d * 2.2; } q.x = nx; q.y = ny;
    }
  }
  // Cudza eskorta: te same osoby co w stan.zaloga, w miejscach z próbek gracza prowadzącego.
  function eskortaKrok(q, a, b, u, dt) {
    const ea = a[3], eb = b[3]; if (!ea) { q.esk = null; return; } q.esk ||= new Map(); const byli = new Set(q.esk.keys());
    for (const [id, x0, y0, st] of ea) { byli.delete(id); const w = (eb || []).find((e) => e[0] === id) || [id, x0, y0, st], x = x0 + (w[1] - x0) * u, y = y0 + (w[2] - y0) * u;
      let e = q.esk.get(id); if (!e) { const z = stan.zaloga.find((k) => k.id === id); q.esk.set(id, e = { id, x, y, kat: 0, krok: 0, v: 0, st, p: { wyglad: z?.wyglad || { gora: 'szturmowiec', dol: 'szturmowiec' }, nr: id } }); }
      const d = Math.hypot(x - e.x, y - e.y); if (d > 0.01 && d < 60) { e.kat = Math.atan2(y - e.y, x - e.x); e.krok += d * 2.2; } e.v += ((dt > 0 ? d / dt : 0) - e.v) * Math.min(1, dt * 8); e.x = x; e.y = y; e.st = st; }
    for (const id of byli) q.esk.delete(id);
  }
  function graczeDoListy(lista) {
    for (const q of gracze.values()) for (const e of q.esk?.values() || []) lista.push({ t: 'm', x: e.x, y: e.y, h: wysokosc(e.x, e.y), m: (g, x, y) => {
      const t = performance.now() / 1000, lezy = e.st === 1, rusza = e.v > 0.3, poza = lezy ? 'ginie' : e.st === 2 ? 'celuje' : rusza ? 'chod' : 'stoi';
      OSOBY3D.rysujTlum(g, x, y, e.p, { poza, model: { poza: lezy ? 'ginie' : e.st === 2 ? 'celuje_strzal' : rusza ? (e.v > 6 ? 'bieg_karabin' : 'chod_karabin') : 'straz_stoi' }, kat: katEkranu(e.kat), faza: e.krok, t: lezy ? 3 : t + e.id * 1.7, zegar: t, ziarno: e.id });
    } });
    for (const q of gracze.values()) { if (STATEK3D.gotowy() && STATEK3D.doKadluba(q.x, q.y) < 0.3) continue;      // na pokładzie
      lista.push({ t: 'm', x: q.x, y: q.y, h: wysokosc(q.x, q.y), m: (g, x, y) => {
        const t = performance.now() / 1000, rusza = q.v > 0.3; zaslaniane.push([x, y, 1]);
        OSOBY3D.rysujTlum(g, x, y, q.p, { poza: rusza ? 'chod' : 'stoi', model: { poza: rusza ? (q.v > 6 ? 'bieg' : 'chod') : 'stoi' }, kat: katEkranu(q.kat), faza: q.krok, t: t + q.id * 1.3, zegar: t, ziarno: q.id });
        g.save(); g.font = '600 11px system-ui, sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(8,10,13,.8)'; g.strokeText(q.imie, x, y - 50); g.fillStyle = '#cfe8ff'; g.fillText(q.imie, x, y - 50); g.restore();
      } }); }
  }
  function doListy(lista) {
    zaslaniane.length = 0; stan.zaslon = false; if (LOT.l.wl) return; const t = performance.now() / 1000;
    const od0 = lista.length; if (stan.postac && !POKLAD.wewnatrz()) lista.push({ t: 'm', x: gracz.x, y: gracz.y, h: POKLAD.wys() ?? wysokosc(gracz.x, gracz.y), m: rysPostac, widac: POKLAD.naTrapie() ? 0 : 0.5 });
    ESKORTA.doListy(lista); graczeDoListy(lista); SC?.doListy(lista);
    if (stan.oboz && odl(stan.oboz, gracz) < 95) lista.push({ t: 'm', x: stan.oboz.x, y: stan.oboz.y, h: wysokosc(stan.oboz.x, stan.oboz.y), m: rysOboz });
    for (const m of STWORZENIA.wszystkie()) if (m.al > 0.02) lista.push({ t: 'm', x: m.x, y: m.y, h: wysokosc(m.x, m.y), m: (g, x, y) => {
      m.ekran = [x, y]; zaslaniane.push([x, y, m.al]); g.globalAlpha = m.al;
      if (stan.cel === m || stan.najechany === m) { g.strokeStyle = stan.cel === m ? 'rgba(255,92,64,.95)' : 'rgba(255,220,150,.7)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, m.gat.dl * STWORZENIA.PX * 0.62, m.gat.dl * STWORZENIA.PX * 0.3, 0, 0, 7); g.stroke(); }
      STWORZENIA.rysuj(g, x, y, m, t); g.globalAlpha = 1;
      if (m.rany < m.maks || stan.cel === m) { const w = 34, yy = y - m.gat.wys * STWORZENIA.PX * 1.5 - 16; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x - w / 2 - 1, yy - 1, w + 2, 6); g.fillStyle = '#d8452f'; g.fillRect(x - w / 2, yy, w * Math.max(0, m.rany / m.maks), 4); }
      if (stan.cel === m || stan.najechany === m) { const yy = y - m.gat.wys * STWORZENIA.PX * 1.5 - 22; g.font = '600 10px "Segoe UI", system-ui, sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.75)'; g.strokeText(m.gat.nazwa, x, yy); g.fillStyle = '#ff9a88'; g.fillText(m.gat.nazwa, x, yy); }
    } });
    for (const m of stan.padlina) if (odl(m, gracz) < 90) lista.push({ t: 'm', x: m.x, y: m.y, h: wysokosc(m.x, m.y), m: (g, x, y) => { if (!m.zabrane) { zaslaniane.push([x, y, 0.9]); g.strokeStyle = 'rgba(224,160,64,.75)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(x, y, 26, 12, 0, 0, 7); g.stroke(); } g.globalAlpha = m.zabrane ? 0.5 : 1; STWORZENIA.rysuj(g, x, y, m, 0); g.globalAlpha = 1; } });
    for (const z of zlozaWokol(gracz.x, gracz.y, 95)) lista.push({ t: 'm', x: z.x, y: z.y, h: z.h, m: rysZloze, z });
    for (let i = rozpady.length - 1; i >= 0; i--) { const r = rozpady[i]; if (performance.now() - r.od > (ROZPAD_S + PYL_S) * 1000 || odl(r.z, gracz) > 120) rozpady.splice(i, 1); else lista.push({ t: 'm', x: r.z.x, y: r.z.y + 0.01, h: r.z.h, m: rysRozpad, r }); }
    for (const q of stan.zmarli) if (odl(q, gracz) < 95) lista.push({ t: 'm', x: q.x, y: q.y, h: wysokosc(q.x, q.y), m: rysZmarly, q });
    for (const q of stan.ziemia) if (Math.hypot(q.mx - gracz.x, q.my - gracz.y) < 60) lista.push({ t: 'm', x: q.mx, y: q.my, h: wysokosc(q.mx, q.my), m: rysRzecz, q });
    { const z = stan.postac?.zdjety; if (Array.isArray(z) && Math.hypot(z[0] - gracz.x, z[1] - gracz.y) < 80) lista.push({ t: 'm', x: z[0], y: z[1], h: wysokosc(z[0], z[1]), m: rysPlecak }); }
    // Przy statku o zasłanianiu decyduje jego bryła, nie kolejność: najpierw rysuje się statek, potem wszyscy wokół bez tego, co zakrywa kadłub.
    if (STATEK3D.gotowy()) for (let i = od0, k0 = ladownik.x + ladownik.y; i < lista.length; i++) { const o = lista[i], m = o.m; if (!m || Math.abs(o.x - ladownik.x) > 34 || Math.abs(o.y - ladownik.y) > 34) continue; if (o.x + o.y < k0) o.kk = k0 + 0.001 * (60 + o.x + o.y - k0); o.m = (g, x, y, q) => STATEK3D.zaslon(g, x, y, q, m, o.widac); }
  }
  // Drzewo stojące przed postacią albo widocznym stworzeniem jest przezroczyste.
  function alfa(o, x, y) {
    if (o.t !== 'drzewo' && o.t !== 'swierk' && o.t !== 'palma') return 1; let a = 1;
    for (const [px2, py2, s] of zaslaniane) { const dx = Math.abs(x - px2), dy = y - py2; if (dy > -2 && dy < 185 * o.rozm && dx < 74 * o.rozm) { a = Math.min(a, 1 - 0.88 * s * Math.min(1, (74 * o.rozm - dx) / 22)); if (px2 === gpx0) stan.zaslon = true; } } return a;
  }
  function mgla(g, kx, ky) {                               // zamiast okrągłej mgły: prawdziwy zasięg wzroku, potem strzały i napisy
    if (LOT.l.wl) return;
    WZROK.mgla(g, kx, ky); const e = (x, y, h) => { const [a, b] = iso(x, y, h); return [a - kx + W / 2, b - ky + H / 2]; };
    if (stan.zaslon && !POKLAD.wewnatrz()) { const [x, y] = e(gracz.x, gracz.y, Math.max(0, POKLAD.wys() ?? wysokosc(gracz.x, gracz.y))), n = zaslaniane.length; g.globalAlpha = 0.5; rysPostac(g, x, y); g.globalAlpha = 1; zaslaniane.length = n; }      // sylwetka widoczna przez korony
    g.save(); g.lineCap = 'round'; g.globalCompositeOperation = 'lighter';
    for (const s of stan.strzaly) { const k = s.t / 0.16; if (k > 1.6) continue; const q = (u) => s.a.map((v, i) => v + (s.b[i] - v) * Math.max(0, Math.min(1, u))), a = e(...q(k - 0.4)), b = e(...q(k + 0.1)); for (const [w, al] of [[9, 0.25], [4.5, 0.6], [2, 1]]) { g.globalAlpha = al; g.strokeStyle = w === 2 ? '#fff' : s.barwa; g.lineWidth = w; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); } if (k < 0.5) { g.globalAlpha = 0.7; g.fillStyle = s.barwa; const c = e(...s.a); g.beginPath(); g.arc(c[0], c[1], 8, 0, 7); g.fill(); } }
    g.restore(); g.textAlign = 'center';
    for (const n of stan.napisy) { if (n.t > 1.3) continue; const [x, y] = e(n.x, n.y, n.h); g.globalAlpha = Math.min(1, (1.3 - n.t) * 2.5); g.font = `700 ${n.r}px system-ui, sans-serif`; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.75)'; g.strokeText(n.tekst, x, y - 50 - n.t * 34 - n.i * 15); g.fillStyle = bar(n.kol); g.fillText(n.tekst, x, y - 50 - n.t * 34 - n.i * 15); } g.globalAlpha = 1;

    if (gracz.cel && !stan.podchodzi) { const [x, y] = e(gracz.cel[0], gracz.cel[1], Math.max(0, wysokosc(...gracz.cel))); g.strokeStyle = 'rgba(224,160,64,.7)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(x, y, 9, 4.5, 0, 0, 7); g.stroke(); }
    g.textAlign = 'left';
  }
  const znaki = () => solo() ? SC.znaki() : [{ x: ladownik.x, y: ladownik.y, n: 'statek', kol: '#e0a040', i: 0 }, ...(stan.oboz ? [{ x: stan.oboz.x, y: stan.oboz.y, n: 'obóz', kol: '#ffb050', i: 0 }] : []), ...[...stan.znane.values()].sort((a, b) => odl(a, gracz) - odl(b, gracz)).slice(0, 5).map((z, i) => ({ x: z.x, y: z.y, n: WALKA.KOLORY[z.kolor].nazwa, kol: bar(WALKA.KOLORY[z.kolor].kol), i: i + 1 })), ...stan.zmarli.map((q) => ({ x: q.x, y: q.y, n: 'ciało', kol: '#ff8a70', i: 6 })), ...(stan.punkt ? [{ ...stan.punkt, n: 'cel', kol: '#ffffff', i: 7 }] : [])];
  // Holomapa: scena rysuje mapę, panel obok (ekrany.js) włącza warstwy, kliknięcie stawia cel marszu.
  const naBoku = () => !document.body.classList.contains('waski') || innerHeight < 480, brzegMapy = () => { const p = el('mMapa'); return p && !p.hidden && naBoku() ? p.getBoundingClientRect().width / 2 : 0; }, dolMapy = () => { const p = el('mMapa'); return p && !p.hidden && !naBoku() ? (innerHeight - p.getBoundingClientRect().top) / 2 : 0; }, naMapieStatek = () => EKRANY.warstwy.statek && !solo();
  // Klik na holomapie przyciąga się do najbliższego znanego złoża (albo statku, obozu) w promieniu ~26 px, żeby nie celować na oko
  function naMape(x, y) {
    const tol = 26 * MK / (3 * mapa.zoom); let best = null, bd = tol;
    for (const z of [...stan.znane.values(), ...znaki()]) { const d = Math.hypot(zawinDx(z.x - x), z.y - y); if (d < bd) { bd = d; best = z; } }
    stan.punkt = best ? { x: best.x, y: best.y } : { x, y };
  }
  function naMapie(znacznik) { const w = EKRANY.warstwy; if (solo()) SC.naMapie(znacznik); if (w.kompani) for (const q of ESKORTA.ludzie) znacznik(q.x, q.y, '#b6efb4', mapa.zoom > 3 ? q.imie : ''); if (w.groza) for (const q of [...STWORZENIA.D.grupy.values()]) if (q.gat.kl === 'drapieznik' && q.lista.some((m) => m.al > 0.3 || q.widziana)) { q.widziana = true; znacznik(q.lista[0].x, q.lista[0].y, '#e2473a', q.gat.nazwa.toUpperCase(), 'romb'); }
    if (w.kr) for (const z of stan.znane.values()) znacznik(z.x, z.y, bar(WALKA.KOLORY[z.kolor].kol), `${WALKA.KOLORY[z.kolor].nazwa} ×${z.ile}`.toUpperCase(), 'romb'); if (w.ciala) for (const q of stan.zmarli) znacznik(q.x, q.y, '#ff8a70', 'CIAŁO', 'romb'); if (w.cel && stan.punkt) znacznik(stan.punkt.x, stan.punkt.y, '#fff', 'CEL', 'romb'); }
  const ok = (d) => (maKr('lornetka', 'zolty') ? `${d < 10000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km'}` : d < 300 ? 'blisko' : d < 2000 ? 'ok. ' + Math.round(d / 100) * 100 + ' m' : 'ok. ' + (d < 20000 ? Math.round(d / 1000) : Math.round(d / 10000) * 10) + ' km');
  const opisCelu = () => { const c = HORYZONT.cel(); return c ? ok(c.d) : 'niebo'; };
  function lornetkaObraz(g) {                              // rysowana zamiast sceny
    if (!HORYZONT.lor.wl) return false; const cieplo = maKr('lornetka', 'czerwony'), syg = maKr('lornetka', 'fioletowy'), l = [], c = HORYZONT.cel(), gat = STWORZENIA.gatunkiPlanety();
    for (const q of stan.dalekie) { const t = gat[q.kl]; for (let i = 0; i < q.ile; i++) { const a = i * 2.4; l.push({ x: q.x + Math.cos(a) * i * 2.2, y: q.y + Math.sin(a) * i * 2.2, h: t.wys * 0.7, wys: t.wys * 1.6, rys: cieplo ? null : (g) => { g.scale(1 / STWORZENIA.PX, 1 / STWORZENIA.PX); STWORZENIA.rysuj(g, 0, 0, { gat: t, kat: a + q.x, v: 0, krok: i, skala: 1, stan: i % 3 ? 'pasie' : 'stoi', nr: i, skutki: {} }, performance.now() / 1000); }, r: t.wys * 0.55, szer: 1.7, kol: cieplo ? '#ff6a30' : bar(mieszaj(t.kol, [20, 20, 20], noc(gracz.x) * 0.7)), przez: !!cieplo, swieci: !!cieplo, n: i ? '' : q.d < 900 || cieplo ? `${t.nazwa} ×${q.ile}` : '' }); } }
    for (const z of syg ? zlozaWokol(gracz.x, gracz.y, 1500 * syg.j) : [...stan.znane.values()]) l.push({ x: z.x, y: z.y, h: 1, r: 1.3, kol: bar(WALKA.KOLORY[z.kolor].kol), przez: !!syg, swieci: true, n: syg ? WALKA.KOLORY[z.kolor].nazwa : '' });
    l.push({ x: ladownik.x, y: ladownik.y, h: 2.6, wys: 10.5, r: 2.6, kol: '#a89c84', n: 'statek', rys: () => {} }); l.sort((a, b) => odl(b, gracz) - odl(a, gracz));
    HORYZONT.rysujLornetke(g, l, document.body.classList.contains('waski') ? '' : `×${Math.round(HORYZONT.lor.celR * 10) / 10}   ${c ? ok(c.d) : 'niebo'}   ${c ? kierunekSwiata(c.x - gracz.x, c.y - gracz.y) : ''}`.replace('.', ','), znaki()); return true;
  }
  function nakladki() { if (mapa.otwarta) return; if (LOT.l.wl) { LOT.rysuj(ctx); return; } if (!HORYZONT.lor.wl) SC?.nakladki(ctx); if (!HORYZONT.lor.wl) LOT.rysujPrzylot(ctx); if (!HORYZONT.lor.wl) { const f = POKLAD.s.faza, cel = f === 'wchodzi' || f === 'wewnatrz' || f === 'schodzi' ? 0 : 1, t = performance.now(), dt = Math.min(0.1, (t - (stan.pasT || t)) / 1000); stan.pasT = t;      // widok z oczu gaśnie na trapie i w środku, wraca dopiero po zejściu
      stan.pasA = (stan.pasA ?? 1) + (cel - (stan.pasA ?? 1)) * Math.min(1, dt * (cel ? 1.6 : 2.4)); if (stan.pasA > 0.01) { ctx.save(); ctx.globalAlpha = Math.min(1, stan.pasA); HORYZONT.rysujPas(ctx, znaki(), stan.kat); ctx.restore(); } } if (stan.uderzenie > 0) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); const g = ctx.createRadialGradient(cv.width / 2, cv.height / 2, cv.height * 0.3, cv.width / 2, cv.height / 2, cv.width * 0.62); g.addColorStop(0, 'rgba(160,10,0,0)'); g.addColorStop(1, `rgba(160,10,0,${stan.uderzenie * 0.5})`); ctx.fillStyle = g; ctx.fillRect(0, 0, cv.width, cv.height); ctx.restore(); } }

  // ---------- Dźwięki (własne, z oscylatora) ----------
  let au = null; const szumB = () => { const b = au.createBuffer(1, au.sampleRate * 0.4, au.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
  const D = { strzal: ['sawtooth', 1150, 170, 0.17, 0.12, 0.05], ciecie: ['triangle', 320, 120, 0.12, 0.06, 0.12], rana: ['square', 130, 60, 0.16, 0.1, 0.12], tep: ['sine', 160, 70, 0.1, 0.12, 0.04], warkot: ['sawtooth', 74, 46, 0.9, 0.13, 0.08], pada: ['sine', 110, 38, 0.3, 0.16, 0.1], krysztal: ['sine', 1320, 1980, 0.5, 0.08, 0], skan: ['sine', 420, 840, 1.1, 0.05, 0] };
  function dzwiek(n) {
    if (!au) return; const [typ, od1, do1, czas, glos, sz] = D[n], t = au.currentTime, o = au.createOscillator(), v = au.createGain(); o.type = typ; o.frequency.setValueAtTime(od1 * (0.94 + Math.random() * 0.12), t); o.frequency.exponentialRampToValueAtTime(do1, t + czas); v.gain.setValueAtTime(glos, t); v.gain.exponentialRampToValueAtTime(0.0005, t + czas); o.connect(v).connect(au.destination); o.start(t); o.stop(t + czas);
    if (sz) { const s = au.createBufferSource(), f = au.createBiquadFilter(), g = au.createGain(); s.buffer = dzwiek.b ||= szumB(); f.type = 'lowpass'; f.frequency.value = n === 'strzal' ? 3800 : 700; g.gain.setValueAtTime(sz, t); g.gain.exponentialRampToValueAtTime(0.0005, t + Math.min(0.35, czas)); s.connect(f).connect(g).connect(au.destination); s.start(t); s.stop(t + 0.4); }
  }

  // ---------- Panel ----------
  function napis(q, tekst, kol, r = 17) { stan.napisy.push({ x: q.x, y: q.y, h: Math.max(0, wysokosc(q.x, q.y)), tekst, kol, r, t: 0, i: stan.napisy.filter((n) => n.t < 0.25 && Math.hypot(n.x - q.x, n.y - q.y) < 1.5).length }); }
  function zapis(t, kl = '') { stan.log.push([t, kl]); if (stan.log.length > 5) stan.log.shift(); el('mLog').innerHTML = stan.log.map(([a, b]) => `<div class="${b}">${a}</div>`).join(''); }
  function mow(t) { const k = el('mKurier'); k.innerHTML = `<b>Kurier</b> ${t}`; k.hidden = false; clearTimeout(mow.t); mow.t = setTimeout(() => (k.hidden = true), 8000); }
  const odswiez = () => { PANEL.pokaz(); if (stan.panel && !lalka.rysuje) { lalka.rysuje = true; requestAnimationFrame(rysLalke); } };
  // Lot do miejsca wybranego z orbity: start i lądowanie jak przy locie ręcznym, bez drogi pośrodku.
  function lecDo(x, y) { if (!zywy() || !przyPromie()) return; AKCJE.zamknij(); stan.cel = null; stan.akcja = null; stan.cicho = false; LOT.start([x, y]); mow('Wychodzimy na orbitę i schodzimy prosto na miejsce. Trzymać kubki.'); }
  // Popiersie osoby z modelu na podanym płótnie. Zwraca false, dopóki wątek liczy siatki.
  function popiersie(c, w, ubior = null) {
    const g = c.getContext('2d'), s = c.width / 170; if (PLYN && PLYN.umie(strojOsoby(w))) { const str = ubior ? UBIOR.strojDla(strojOsoby(w), ubior) : strojOsoby(w); if (!modelGotowy(w) || !PLYN.gotowy(str, ubior)) return false; g.clearRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; PLYN.rysuj(g, c.width / 2, c.height / 2 + 478 * s, 560 * s, str, { ubior, ...glowaOsoby(w), z: PLYN.ruchPozy({}, 'stoi', 0, 0), kat: Math.PI * 0.6, t: 1 }); return true; }
    const o = glowaOsoby(w); return !!POSTACIE.rysujGlowe(g, c.width / 2, c.height * 0.54, 78 * s, o.glowa, { kat: Math.PI / 2, wariant: o.wariant, skora: o.skora, t: 1, bezSzyi: !POSTACIE.spis[o.glowa]?.plansze?.glowa });
  }
  const AKCJE = {
    ...PANEL.AKCJE, ...EKRANY.AKCJE,
    plecak() { if (!zywy()) return; if (stan.panel && stan.ekran !== 'ekwipunek') { stan.ekran = 'ekwipunek'; PANEL.obiekt(null); stan.szafka = przyPromie(); odswiez(); return; } if (stan.panel) { AKCJE.zamknij(); return; } stan.panel = true; stan.ekran = 'ekwipunek'; PANEL.obiekt(null); stan.szafka = przyPromie(); stan.wybrany = null; gracz.cel = null; klawisze.clear(); odswiez(); },
    zamknij() { if (stan.orbita) { if (stan.ekran !== 'orbita') AKCJE.ekran({ n: 'orbita' }); return; } stan.panel = false; stan.wybrany = null; odswiez(); if (POKLAD.wewnatrz()) komunikatRzadko('Siedzisz na statku. Kliknij ziemię przed nim albo ruszaj, żeby wyjść. E: statek, I: ekwipunek.'); },      // zamknięcie okna nie wyprowadza ze statku
    przylec, skan: skanuj, lecz, uzyj() { if (LOT.l.wl) LOT.laduj(); else uzyj(); }, zostaje() {
      if (!zywy() || !przyPromie()) return; let m = null; const a0 = los() * 6.283; for (let k = 0; k < 24 && !m; k++) { const a = a0 + k * 2.4, d = 2500 + k * 150; m = LOT.miejsce(gracz.x + Math.cos(a) * d, gracz.y + Math.sin(a) * d); } if (!m) { mow('Nie mam dokąd odlecieć. Zostajemy razem.'); return; }
      AKCJE.zamknij(); ZAPIS.zdarzenie('lot', { x: gracz.x, y: gracz.y, sx: m[0], sy: m[1], zostaje: 1 }); stan.odlotPo = m;
    }, odlec() { if (!zywy() || !przyPromie()) return; AKCJE.zamknij(); stan.cel = null; stan.akcja = null; stan.cicho = false; LOT.start(); mow('Zapiąć pasy. Albo przynajmniej się czegoś złapać.'); }, przeladuj: () => przeladuj(), opatrz, mapa() { HORYZONT.lornetka(false); przelaczMape(); }, kompan: (d) => kompan(Number(d.i)), odNowa: () => location.reload(), scWstan() { el('mKoniec').hidden = true; stan.koniec = false; },
    bron(d) { if (!stan.postac || !SPRZET.zamien(stan.postac, Number(d.n))) return; stan.strzalT = Math.max(stan.strzalT, 0.4); },      // 1: broń do ręki, 2: z pasa do ręki
    lornetka() {
      if (!zywy() || mapa.otwarta || POKLAD.naTrapie()) return; POKLAD.przerwij(); const wl = !HORYZONT.lor.wl; if (wl && !SPRZET.rodzaj(stan.postac, 'lornetka')) { komunikat('Nie masz lornetki. Cztery wiszą w szafkach na statku.'); return; }
      let az = stan.kat; if (wl && mysz && !document.body.classList.contains('dotyk')) { const m = naSwiatW(mysz[2], mysz[3]); if (m && Math.hypot(m[0] - gracz.x, m[1] - gracz.y) > 2) az = Math.atan2(m[1] - gracz.y, m[0] - gracz.x); } if (wl && !wBezruchu()) gracz.cel = null; stan.dalT = 0; HORYZONT.lornetka(wl, az, razy());
    },
  };
  // Twarz na pulpicie: popiersie z tego samego modelu, rysowane raz, gdy są siatki. Bez WebGL 2 głowa malowana.
  function twarz(p) {
    const u = { ...UBIOR.wyglad(p) }; delete u.glowa; const kl = `${p.imie}|${Object.values(p.wyglad).join()}|${Object.entries(u).join()}`;      // w hełmie na pulpicie nadal widać twarz
    if (stan.twarz === kl) return; const c = el('mTwarz'); if (popiersie(c, p.wyglad, u)) stan.twarz = kl;
  }
  // Postać w oknie ekwipunku: ten sam model, obraca się powoli, przeciągnięcie obraca go ręcznie.
  const lalka = { kat: Math.PI * 0.62, ruch: {}, trzyma: 0 };
  function rysLalke() {
    if (!stan.panel) { lalka.rysuje = false; return; } requestAnimationFrame(rysLalke); const c = document.querySelector('#mPlecak .cialo canvas'), p = stan.postac; if (!c || !p) return; const t = performance.now() / 1000, dt = Math.min(0.1, t - (lalka.t || t)); lalka.t = t;
    const w = Math.round(c.clientWidth * 2), h = Math.round(c.clientHeight * 2); if (w && (c.width !== w || c.height !== h)) { c.width = w; c.height = h; } const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); if (!PLYN || !PLYN.umie(strojOsoby(p.wyglad)) || !modelGotowy(p.wyglad)) return; const podglad = PANEL.podglad(), ubior = OSOBY3D.ubiorDo(lalka, strojOsoby(p.wyglad), podglad === undefined ? UBIOR.wyglad(p) : podglad); c.classList.add('jest'); if (!lalka.trzyma) lalka.kat += dt * 0.35;
    g.imageSmoothingQuality = 'high'; PLYN.rysuj(g, c.width / 2, c.height * 0.93, c.height * 0.79, UBIOR.strojDla(strojOsoby(p.wyglad), ubior), { ubior, ...glowaOsoby(p.wyglad), z: PLYN.ruchPozy(lalka.ruch, 'stoi', t, t), kat: lalka.kat, t, plecak: SPRZET.plecak(p), rolki: SPRZET.rolki(p) });
  }
  addEventListener('pointerdown', (e) => { if (e.target.matches?.('#mPlecak .cialo canvas')) lalka.trzyma = e.clientX; }); addEventListener('pointerup', () => { lalka.trzyma = 0; });
  addEventListener('pointermove', (e) => { if (lalka.trzyma) { lalka.kat -= (e.clientX - lalka.trzyma) * 0.012; lalka.trzyma = e.clientX; } });
  function budujUI() {
    const d = document.createElement('div'); d.id = 'misjaUI'; const p = (i, a, n, k, ik, dane = '', id = `mB_${ik}`) => `<button type="button" data-a="${a}" ${dane} id="${id}" title="${n} (${k})" aria-label="${n}">${PANEL.ik(ik)}<i>${k}</i><em></em></button>`;
    d.innerHTML = `<div id="mPulpit"><canvas id="mTwarz" width="170" height="176"></canvas><div id="mStan"><div class="im"><b id="mImie"></b><span id="mPD"></span></div><span>Zdrowie</span><div class="pas"><i id="mZycie"></i></div><span id="mZycieT"></span><span>Oddech</span><div class="pas od"><i id="mOddech"></i></div><span></span></div>
      <div id="mPasek">${[0, 1].map((n) => p(n, 'bron', ['W ręku', 'Przy pasie'][n], n + 1, ['pistolet', 'noz'][n], `data-n="${n}"`, `mBron${n}`)).join('')}${p(3, 'skan', 'Skaner', 'R', 'skan')}${p(4, 'lornetka', 'Lornetka', 'B', 'lornetka')}${p(5, 'lecz', 'Medpakiet', 'H', 'lecz')}${p(6, 'mapa', 'Holomapa', 'M', 'mapa')}${p(7, 'plecak', 'Ekwipunek', 'I', 'plecak')}</div>
      <button type="button" id="mBron" data-a="przeladuj" title="Wymień magazynek (F)"></button><div id="mGniazda"></div><button type="button" id="mMag" data-a="przeladuj" title="Wymień magazynek (F)" aria-label="Wymień magazynek"></button></div>
      <button type="button" id="mUzyj" data-a="uzyj" hidden></button><button type="button" id="mPrzylot" data-a="przylec" hidden><i>L</i>Leć do mnie</button>
      <div id="mDotyk"><button type="button" data-a="odskok">Odskok</button><button type="button" data-a="bieg" id="mBieg">Bieg</button><button type="button" data-a="cicho" id="mCicho">Cicho</button><button type="button" data-a="biodro" id="mBiodro">Z biodra</button></div>
      <div id="mLot"><button type="button" data-a="nizej">Niżej</button><button type="button" data-a="uzyj">Ląduj</button><button type="button" data-a="wyzej">Wyżej</button></div>${EKRANY.HTML}<div id="mLog" aria-live="polite"></div><div id="mKurier" hidden></div><div id="mPlecak" hidden></div><div id="mKoniec" hidden></div>`;
    if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('dotyk');
    document.body.append(d); d.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && !b.disabled && !(stan.orbita && NA_ZIEMI.has(b.dataset.a))) { AKCJE[b.dataset.a]?.(b.dataset); b.blur(); } });
  }
  let uiT = 0;
  function uiKrok(dt) {
    if ((uiT -= dt) > 0) return; uiT = 0.1; document.body.classList.toggle('lornetka', HORYZONT.lor.wl); EKRANY.krok(); el('mBieg').classList.toggle('akt', klawisze.has('shift')); el('mCicho').classList.toggle('akt', !!stan.cicho); el('mBiodro').classList.toggle('akt', stan.biodro); const p = stan.postac, pr = prog(), r = Math.min(pr, p.rany), b = wReku(), uch = SPRZET.uchwyt(p), l = [uch.reka, uch.pas], q = zywy() && !stan.akcja && !POKLAD.zajety() && !stan.panel && !HORYZONT.lor.wl && naWyciagniecie(), u = el('mUzyj');
    el('mImie').textContent = p.imie; if (p.pd === undefined) { const r = OSOBY.rachunekPD({ ...OSOBY.nowaKarta('gracz'), ...p.karta }); p.pd = Math.max(0, r.zostalo); p.pdZdobyte = r.zdobyte; }      // zdobyte PD z karty w grze (api: wyprawa_pd_konta), te same co w konsoli MG
    el('mPD').textContent = stan.oboz || solo() ? 'na dziko' : p.pdZdobyte ? `PD ${p.pdZdobyte} · wolne ${p.pd}` : `PD ${p.pd}`;
    el('mZycie').style.width = `${(1 - r / pr) * 100}%`; el('mZycieT').textContent = `${pr - r} / ${pr}`;el('mOddech').style.width = `${stan.oddech * 100}%`;
    const bt = b ? `${PANEL.ik(PANEL.ikona(b))}<b>${SPRZET.opis(b).nazwa}</b>${bron().wrecz ? '' : `<small>${stan.biodro ? 'z biodra' : 'przymierzona'}</small>`}` : '<b>Gołe ręce</b>', gt = b ? b.k.map(PANEL.kropka).map((k) => `<i class="pole">${k}</i>`).join('') : '', mt = b && SPRZET.opis(b).mag ? PANEL.pasek(b.mag) : ''; if (stan.bronT !== bt + gt + mt) { stan.bronT = bt + gt + mt; el('mBron').innerHTML = bt; el('mGniazda').innerHTML = gt; el('mMag').innerHTML = mt; } twarz(p);
    const kt = stan.panel ? PANEL.karta() : null, wr = kt?.t === 'rzecz' ? Number(kt.v) : 0, w0 = stan.panel ? stan.wybrany : null, kw = w0?.typ === 'kr' ? p.krysztaly[w0.i] : null, mw = w0?.typ === 'mag' ? p.rzeczy.find((w) => w.r === w0.r) : null;
    const znak = (g, w) => { g.classList.toggle('brak', !w); g.classList.toggle('wyb', !!w && w.r === wr); g.classList.toggle('moze', !!w && !!(kw ? w.k?.length && WALKA.dziala(kw, SPRZET.opis(w).rodzaj) : mw && SPRZET.pasuje(w, mw))); };      // moze: tu pasuje wybrany kryształ albo magazynek
    for (let n = 0; n < 2; n++) { const g = el(`mBron${n}`), w = n === 0 && !l[0] ? uch.bylo : l[n], i = w ? PANEL.ikona(w) : ['pistolet', 'noz'][n], t = w ? `${['W ręku', 'Przy pasie'][n]}: ${SPRZET.opis(w).nazwa} (${n + 1})` : ['Pusta ręka', 'Nic przy pasie'][n]; g.classList.toggle('akt', !!w && w === b); znak(g, w); if (g.title !== t) { g.title = t; g.setAttribute('aria-label', t); g.querySelector('svg').outerHTML = PANEL.ik(i); } }
    znak(el('mB_skan'), SPRZET.rodzaj(p, 'skaner')); znak(el('mB_lornetka'), SPRZET.rodzaj(p, 'lornetka')); el('mB_lecz').classList.toggle('brak', !p.medpakiety); el('mB_plecak').classList.toggle('akt', stan.panel);
    { const b = el('mPrzylot'), w = !stan.przylot || stan.orbita || LOT.l.wl || mapa.otwarta || HORYZONT.lor.wl || (!LOT.cel() && (POKLAD.zajety() || STATEK3D.doKadluba(gracz.x, gracz.y) < 45)); if (b.hidden !== w) { b.hidden = w; document.body.classList.toggle('przylot', !w); } b.disabled = !!LOT.cel(); }
    const wS = zywy() && POKLAD.wewnatrz() && !stan.panel && !stan.orbita; u.hidden = !(q || wS) || mapa.otwarta; if (q || wS) u.textContent = `${document.body.classList.contains("dotyk") ? "" : "E: "}${wS ? 'Statek kuriera' : q.n}`; el('mB_lornetka').classList.toggle('akt', HORYZONT.lor.wl); el('mB_lecz').querySelector('em').textContent = p.medpakiety || ''; el('misjaUI').classList.toggle('zmapa', mapa.otwarta);
    stan.najechany = mysz && !HORYZONT.lor.wl && !mapa.otwarta ? podKursorem(mysz[0], mysz[1]) : null; cv.style.cursor = HORYZONT.lor.wl ? (HORYZONT.lor.chwyt ? 'grabbing' : 'grab') : stan.najechany ? 'crosshair' : 'default';
  }

  // ---------- Sterowanie: przejmuje klawisze i kliknięcia przed sceną ----------
  function podKursorem(x, y) { let n = null, dn = 1e9; for (const m of STWORZENIA.wszystkie()) { if (!m.ekran || m.al < 0.4) continue; const s = STWORZENIA.PX, d = Math.hypot((x - m.ekran[0]) / (m.gat.dl * 0.55 * s + 8), (y - m.ekran[1] + m.gat.wys * s * 0.6) / (m.gat.wys * 0.8 * s + 8)); if (d < 1 && d < dn) { dn = d; n = m; } } return n; }
  function naGrunt(e) { const m = naSwiatW(e.clientX, e.clientY); return m && [m[0], m[1]]; }
  function doskok() { if (!zywy() || POKLAD.naTrapie() || stan.doskokT > 0 || stan.oddech < 0.25 || stan.postac.skutki.ogluszony) return; const [dx, dy] = kierunek(); const d = dx || dy ? [dx, dy] : [Math.cos(stan.kat), Math.sin(stan.kat)]; stan.doskok = { x: d[0], y: d[1], t: 0.28 }; stan.doskokT = 1.6; stan.oddech -= 0.25; stan.akcja = null; }
  // Skradanie: pół prędkości, kroki słychać z 4 m, a zwierzęta widzą postać z mniejszej odległości (ranga Skradania pomaga). Bieg je przerywa.
  const widocznosc = () => (stan.postac && UBIOR.komplet(stan.postac) === 'lowca' ? 0.75 : 1) * (stan.cicho ? Math.max(0.4, 0.65 - 0.05 * (stan.postac?.um?.skradanie || 0)) : 1);
  AKCJE.odskok = () => doskok(); AKCJE.bieg = () => { if (klawisze.has('shift')) klawisze.delete('shift'); else if (zywy()) klawisze.add('shift'); };
  AKCJE.nizej = () => LOT.zoom(1.6); AKCJE.wyzej = () => LOT.zoom(1 / 1.6);
  AKCJE.biodro = () => { if (!zywy()) return; stan.biodro = !stan.biodro; zapis(stan.biodro ? 'Strzelasz z biodra: szybciej, ale mniej celnie.' : 'Przymierzasz się do strzału: wolniej, ale celnie. W ruchu i tak strzelasz z biodra.'); };
  AKCJE.cicho = () => { if (!zywy()) return; stan.cicho = !stan.cicho; zapis(stan.cicho ? 'Skradasz się.' : 'Idziesz normalnie.'); };
  // Przy otwartym ekwipunku przyciski pulpitu nie działają w świecie, tylko pokazują kartę rzeczy.
  const gra = { ...AKCJE }, pokazKarte = (q, brak) => { if (q) PANEL.wybierz('rzecz', q.r); else if (brak) komunikat(brak); };
  AKCJE.bron = (d) => { if (!stan.panel) { gra.bron(d); return; } const u = SPRZET.uchwyt(stan.postac), q = Number(d.n) ? u.pas : u.reka; if (q && PANEL.karta()?.t === 'rzecz' && Number(PANEL.karta().v) === q.r && !stan.wybrany) gra.bron(d); pokazKarte(q, 'Pusto. Broń z plecaka weźmiesz w jej karcie.'); };      // drugie kliknięcie zamienia
  AKCJE.skan = (d) => (stan.panel ? pokazKarte(SPRZET.rodzaj(stan.postac, 'skaner'), 'Nie masz skanera. Trzy leżą w szafkach na statku.') : gra.skan(d));
  AKCJE.lornetka = (d) => (stan.panel ? pokazKarte(SPRZET.rodzaj(stan.postac, 'lornetka'), 'Nie masz lornetki. Cztery wiszą w szafkach na statku.') : gra.lornetka(d));
  AKCJE.lecz = (d) => { if (!stan.panel) gra.lecz(d); else if (stan.postac.medpakiety) PANEL.wybierz('med', 0); }; for (const n of ['bron', 'skan', 'lornetka', 'lecz']) { const f = AKCJE[n]; AKCJE[n] = (d) => { if (stan.panel && stan.ekran !== 'ekwipunek') { stan.ekran = 'ekwipunek'; odswiez(); } f(d); }; }
  AKCJE.mapa = (d) => { if (stan.panel) AKCJE.zamknij(); gra.mapa(d); };
  AKCJE.przeladuj = (d) => { gra.przeladuj(d); if (stan.panel) odswiez(); };
  const NA_ZIEMI = new Set(['mapa', 'uzyj', 'odlec', 'zostaje', 'idzTam']);      // na orbicie nie działają
  function sterowanie() {
    const stop = (e) => { e.stopImmediatePropagation(); }, KL = { i: 'plecak', b: 'lornetka', h: 'lecz', e: 'uzyj', r: 'skan', m: 'mapa', f: 'przeladuj', c: 'cicho', v: 'biodro', l: 'przylec' };
    addEventListener('keydown', (e) => {
      if (solo() && e.target.closest?.('textarea')) { CZAT.klawiszPola(e); stop(e); return; }      // gracz pisze: klawisze nie sterują postacią
      const k = e.key.toLowerCase(); au ||= new AudioContext(); if (e.ctrlKey || e.metaKey || e.altKey) return; if (k === ' ') e.preventDefault();
      if (SC?.klawisz(k, e)) { stop(e); if (stan.panel) AKCJE.zamknij(); return; }
      if (k === 'escape') { stop(e); if (stan.panel) AKCJE.wstecz(); else if (HORYZONT.lor.wl) HORYZONT.lornetka(false); else if (mapa.otwarta) mapa.otwarta = false; else { stan.cel = null; gracz.cel = null; } return; }
      if (stan.koniec) { stop(e); return; }
      if (stan.orbita) { stop(e); if (k === 'i' && !e.repeat) AKCJE.plecak({}); return; }
      if (mapa.otwarta && k !== 'm' && k !== 'r') return;      // w holomapie działają jej klawisze
      if (HORYZONT.lor.wl && k === 'e') { stop(e); if (!e.repeat) AKCJE.oznacz(); return; }
      if (KL[k]) { stop(e); if (!e.repeat) AKCJE[KL[k]]({}); return; }
      if (k === '1' || k === '2' || k === '3') { stop(e); AKCJE.bron({ n: Number(k) - 1 }); return; }
      if (k === ' ') { stop(e); if (!e.repeat) doskok(); return; }
      if (/^[zpt04-9]$/.test(k)) stop(e);                    // rozkazy oddziału, próbki i śmigacz nie należą do wyprawy
      if (/^[+=-]$/.test(k)) { stop(e); (HORYZONT.lor.wl ? HORYZONT.przybliz : LOT.l.wl ? LOT.zoom : zoom)(k === '-' ? 1 / 1.2 : 1.2); }
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) stan.podchodzi = false;      // w lornetce te klawisze obracają wzrok
    }, true);
    const zoom = (r) => { widok.tempo = 6; widok.cel = ogran(widok.cel * r, Q0 * 0.85, qMaxTeraz()); };
    addEventListener('wheel', (e) => { if (mapa.otwarta || e.target !== cv) return; e.preventDefault(); stop(e); if (HORYZONT.lor.wl) { HORYZONT.przybliz(e.deltaY < 0 ? 1.2 : 1 / 1.2); return; } if (LOT.l.wl) { LOT.zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15); return; } zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { capture: true, passive: false });
    const palce = new Map(); let rozstaw = 0;                // dwa palce na ekranie: przybliżanie zamiast marszu
    addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' && e.target === cv) { document.body.classList.add('dotyk'); palce.set(e.pointerId, [e.clientX, e.clientY]); if (palce.size === 2) { const [a, b] = [...palce.values()]; rozstaw = Math.hypot(a[0] - b[0], a[1] - b[1]); stan.trzyma = false; LOT.l.mysz = false; gracz.cel = null; if (HORYZONT.lor.wl) HORYZONT.pusc(false); stop(e); return; } }
      au ||= new AudioContext(); if (e.target !== cv || mapa.otwarta) return; mysz = [e.clientX / Z, e.clientY / Z, e.clientX, e.clientY]; stop(e); if (LOT.l.wl) { LOT.l.mysz = e.button === 0; return; } if (!zywy()) return;
      if (stan.panel) { AKCJE.zamknij(); return; } if (SC?.zajety()) { SC.zamknij(); return; }
      if (HORYZONT.lor.wl) { try { cv.setPointerCapture(e.pointerId); } catch { /* bez przechwycenia działa tylko nad obrazem */ } HORYZONT.chwyc(e.clientX, e.clientY); return; }
      const m = podKursorem(mysz[0], mysz[1]); if (m) { stan.cel = m; stan.akcja = null; stan.podchodzi = false; gracz.cel = null; return; }
      if (e.button !== 0) return; const g = naGrunt(e); if (g && POKLAD.wewnatrz()) { if (!STATEK3D.wKadlubie(g[0], g[1], 0)) POKLAD.zejdz(g); return; } if (g && !POKLAD.naTrapie()) { stan.cel = null; stan.podchodzi = false; if (!solo() && STATEK3D.gotowy() && STATEK3D.wKadlubie(g[0], g[1], 0) && STATEK3D.doKadluba(gracz.x, gracz.y) < 26) { POKLAD.zeruj(); POKLAD.wejdz(); return; } gracz.cel = g; stan.trzyma = true; }      // klik na statku: wejście na pokład
    }, true);
    addEventListener('pointermove', (e) => { if (palce.has(e.pointerId)) { palce.set(e.pointerId, [e.clientX, e.clientY]); if (palce.size === 2 && !mapa.otwarta) { const [a, b] = [...palce.values()], r = Math.hypot(a[0] - b[0], a[1] - b[1]); if (rozstaw > 20 && r > 20) (HORYZONT.lor.wl ? HORYZONT.przybliz : LOT.l.wl ? LOT.zoom : zoom)(r / rozstaw); rozstaw = r; return; } } if (HORYZONT.lor.wl) { HORYZONT.ciagnij(e.clientX, e.clientY); return; } if (stan.trzyma && e.target === cv) { const g = naGrunt(e); if (g) gracz.cel = g; } });
    for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => palce.delete(e.pointerId));
    addEventListener('pointerup', () => { stan.trzyma = false; LOT.l.mysz = false; if (HORYZONT.lor.wl) HORYZONT.pusc(true); }); addEventListener('pointercancel', () => { stan.trzyma = false; LOT.l.mysz = false; if (HORYZONT.lor.wl) HORYZONT.pusc(false); });
    addEventListener('contextmenu', (e) => { if (e.target === cv) { e.preventDefault(); stop(e); } }, true);
  }

  // ---------- Początek ----------
  // Lądowisko: łąka w umiarkowanym pasie z lasem w pobliżu i górami w zasięgu wzroku. Zawsze to samo dla ziarna.
  function ladowisko() {
    const r = (n, i) => hash(S + n, i, 0) / 4294967296, las = (x, y) => { const h = wysokosc(x, y); return h > 0 && biom(h, wilgotnosc(x, y), x, y) === 'las'; }; let naj = null, ocena = -1;
    for (let i = 0; i < 24000; i++) {      // szukamy kawałka lasu, potem łąki na jego skraju
      const lx = (r(760, i) - 0.5) * OBW_M, ly = latNaY((r(761, i) - 0.5) * 1.6); if (!las(lx, ly) || wysokosc(lx, ly) > 420 || !las(lx + 40, ly) || !las(lx, ly + 40)) continue;
      for (let k = 0; k < 16; k++) {
        const a = k * 2.4, d = 90 + k * 14, x = lx + Math.cos(a) * d, y = ly + Math.sin(a) * d, h = wysokosc(x, y); if (h < 2 || biom(h, wilgotnosc(x, y), x, y) !== 'laka' || !suche(x, y)) continue;
        let gory = 0; for (let q = 0; q < 16; q++) { const b = q / 16 * 6.283; for (const [s, mp] of [[5000, 100], [12000, 250], [26000, 500], [45000, 900]]) gory = Math.max(gory, (wysokosc(x + Math.cos(b) * s, y + Math.sin(b) * s, mp) - h) / s); }
        if (gory > ocena) { ocena = gory; naj = [x, y]; } break;
      }
      if (ocena > 0.06) break;                               // góry na ponad trzy stopnie nad horyzontem
    }
    ladowisko.ocena = ocena; return naj;
  }
  // ---------- Świat z serwera ----------
  const czystaRzecz = (l) => doRzeczy(l || []);
  function przyjmijSwiat(s, ja = stan.postac?.id) {        // złoża, ciała, szafki i załoga; moja postać idzie osobno
    if (stan.orbita && s.orbita === false) zejdz(s.sx, s.sy, s.przes);
    if (s.sx !== undefined && stan.postac && ((q) => Math.hypot(s.sx - q[0], s.sy - q[1]) > 5)(stan.odlotPo || LOT.cel() || [ladownik.x, ladownik.y])) { const wolany = !!LOT.cel(); stan.odlotPo = null; statekLeci(s.sx, s.sy); if (wolany && daleko()) mow('Ktoś z wyprawy jest właśnie przy statku, nie mogę go zostawić. Idźcie do mnie albo poczekajcie, aż odejdzie.'); }
    stan.dowodca = s.dowodca ?? null; stan.jedzenie = s.jedzenie; stan.medpakiety = s.medpakiety; stan.wydobyte = Object.fromEntries(s.zloza); stan.szafki = czystaRzecz(s.szafki); stan.szafkiWl = s.szafki_wl || null; stan.schowek = s.schowek || null; stan.ziemia = czystaRzecz(s.ziemia); stan.zaloga = s.ekipa.filter((z) => z.kompan); stan.inni = s.ekipa.filter((z) => !z.kompan && z.id !== ja);
    stan.zmarli = s.ciala.filter((c) => c.mx !== undefined).map((c) => { const byl = stan.zmarli.find((q) => q.id === c.id); return { id: c.id, x: c.mx, y: c.my, t: byl?.t ?? -1e9, postac: osoba(c) }; });
    stan.zloza.clear(); if (pierwsze) pierwsze.ile = 3 - (stan.wydobyte.pierwsze || 0); for (const kl of [...stan.znane.keys()]) { const z = zlozePoKluczu(kl); if (z && z.ile > 0) stan.znane.set(kl, z); else stan.znane.delete(kl); } if (stan.panel) odswiez();
  }
  function przyjmijPostac(d) { const p = osoba(d), b = stan.postac; Object.assign(b, { plecak: undefined, krysztaly: p.krysztaly, skoraD: p.skoraD, skoraR: p.skoraR, plyty: p.plyty, medpakiety: p.medpakiety, pancerz: p.pancerz, stroj: p.stroj, rzeczy: p.rzeczy, krytyczne: p.krytyczne }); stan.wybrany = null; if (stan.panel) odswiez(); }
  const zlozePoKluczu = (kl) => (kl === 'pierwsze' ? pierwsze : zlozeKratki(...kl.split(',').map(Number)));
  // Przeskanowane złoża pamięta przeglądarka: to notatki gracza, nie stan gry.
  const kluczNotatek = () => `b0r5-wyprawa-${stan.wyprawa}`;
  function notuj() { if (stan.wyprawa) try { localStorage.setItem(kluczNotatek(), JSON.stringify([...stan.znane.keys()].slice(-300))); } catch { /* bez pamięci przeglądarki znaki znikną po odświeżeniu */ } }
  function zNotatek() { try { for (const kl of JSON.parse(localStorage.getItem(kluczNotatek())) || []) { const z = /^(pierwsze|-?\d+,-?\d+)$/.test(kl) && zlozePoKluczu(kl); if (z && z.ile > 0) stan.znane.set(kl, z); } } catch { /* brak notatek */ } }

  function ustawScene(x, y, przes) {                       // świat wokół lądowiska, zanim wejdzie postać
    document.body.classList.add('misja'); kawalki.clear(); ladownik = { t: 'm', m: rysProm, x, y, h: STATEK3D.podstawa(x, y), rozm: 1, z: 0 }; stan.baza = [x, y];
    const [gx, gy] = STATEK3D.naSwiat(STATEK3D.STOPA - 1, 0); Object.assign(gracz, { x: gx, y: gy, cel: null, jazda: false, maSmig: false }); Object.assign(smig, { x, y, vx: 0, vy: 0, zaplon: false }); zolnierze.length = 0; desant.aktywny = false; dowodzenie = false; odReset(); od.sx = x; od.sy = y; mapaReset(x, y);
    orbita.aktywna = false; orbita.wiersz = 1e9; orbitaUI(); Object.assign(widok, { q: Q0 * 1.15, cel: Q0 * 1.15, sledz: true, tempo: 6 });
    if (przes !== undefined) zegar.przes = przes; else if (!zegar.cykl) zegar.przes += ((0.34 - fazaDnia(x)) % 1 + 1) % 1 * dobaS();      // pierwsze lądowanie rano
    STWORZENIA.D.swiat = swiat; STWORZENIA.D.los = los; pierwszeZloze(x, y); HORYZONT.zeruj(); budujUI(); sterowanie();
  }
  function pierwszeZloze(x, y) {                           // pewne złoże blisko lądowiska i trójka, która go pilnuje
    const kier = hash(SP + 761, 0, 0) / 4294967296 * 6.283; for (let k = 0; k < 60 && !pierwsze; k++) { const a = kier + k * 2.4, d = 170 + (k * 37) % 90, zx = x + Math.cos(a) * d, zy = y + Math.sin(a) * d; if (suche(zx, zy) && suche((x + zx) / 2, (y + zy) / 2)) pierwsze = { kl: 'pierwsze', x: zx, y: zy, h: wysokosc(zx, zy), kolor: jedenZ(['czerwony', 'zielony', 'zolty', 'fioletowy']), j: 1, ile: 3 }; }
    if (pierwsze) for (let k = 0; k < 24; k++) { const a = k * 2.4, d = 13 + k * 0.5, gx = pierwsze.x + Math.cos(a) * d, gy = pierwsze.y + Math.sin(a) * d; if (suche(gx, gy)) { STWORZENIA.D.dodatkowe.push({ klucz: 'straz', kl: 'drapieznik', x: gx, y: gy, ile: 3, straznik: true }); break; } }
  }
  function szukajPlanety(ziarno) {                         // dzika planeta z lasami i górami, na której da się wylądować
    let m = null; for (let z = ziarno ?? (Math.random() * 4294967296) >>> 0, i = 0; i < 40 && !m; i++, z = (Math.random() * 4294967296) >>> 0) { przygotuj(z); if (ziarno === undefined && (P.miasto || P.rodzaj || P.preset.las < 4 || P.preset.gory < 3)) continue; m = ladowisko(); if (m && ziarno === undefined && ladowisko.ocena < 0.02 && i < 25) m = null; if (!m && ziarno !== undefined) { komunikat('Na tej planecie nie ma gdzie wylądować.'); ziarno = undefined; } }
    return m && ladowiskoPrzy(...m);
  }
  async function moduly() {
    OSOBY = await import(new URL('../../../js/rdzen/misje/zaloga.js', location.href).href);
    PLYN = await OSOBY3D.start(); POKLAD.start({ stan, zywy, prom, zapis }); ESK();      // bez WebGL 2 zostają rysowane klatki
  }
  const WSTEP = matchMedia('(pointer: coarse)').matches ? 'Dotknij, żeby iść, przytrzymaj, żeby prowadzić, dotknij zwierzęcia, żeby atakować. Dwa palce: przybliżenie.' : 'Klik: idź, klik na stworzeniu: atakuj. Spacja: odskok. Shift: bieg, C: skradanie, V: z biodra. E: użyj. F: magazynek.';
  async function start(ziarno) {                           // demo: postać z kreatora (jeśli jest w tej przeglądarce) i losowa załoga
    stan.przylot = true; await moduly(); const m = szukajPlanety(ziarno); if (!m) return; stan.szafki = SPRZET.szafkiDemo(); ustawScene(...m); const eskorta = new URLSearchParams(location.search).get('eskorta') === '1'; stan.zaloga = eskorta ? OSOBY.zalogaSzturmowcow(11) : OSOBY.losowaZaloga(11); let moja = null;
    try { const z = JSON.parse(localStorage.getItem('b0r5-kreator')); if (z?.wersja === 1 && z.karta?.cechy) moja = z; } catch { /* bez pamięci przeglądarki: losowa osoba */ }
    const p = osoba(moja || OSOBY.losowaOsoba()); SPRZET.wydaj(p); wejdz(p); if (eskorta && !moja) Object.assign(p.wyglad, { plec: 'm', gora: 'mundur_bialy_gora', dol: 'mundur_bialy_dol', caly: '' }); if (UBIOR.maIsb(p)) Object.keys(UBIOR.OSOBNE).forEach((t, i) => p.rzeczy.push({ r: 900001 + i, t })); naOrbicie();
  }
  async function solowa(kod, pora) {                       // misja solo: planeta, obóz i ludzie z danych scenariusza, postać gracza z kreatora
    const d = await SC.wczytaj(kod); await moduly(); const m = szukajPlanety(d.ziarno); if (!m) throw new Error('Nie udało się znaleźć miejsca na obóz. Odśwież stronę.');
    P.doba = 24; ustawScene(...m, zegar.przes); SC.przygotuj({ stan, zapis, plansza, zaslania: (x, y, a) => zaslaniane.push([x, y, a]) }, ...m);
    const k = (d.ladownik?.kat || 0) * Math.PI / 180, r = d.ladownik?.d || 600, l = LOT.miejsce(m[0] + Math.cos(k) * r, m[1] + Math.sin(k) * r); if (l) statekNa(...l);      // jedyny lądownik w okolicy jest cudzy
    let moja = null; try { const z = JSON.parse(localStorage.getItem('b0r5-kreator')); if (z?.wersja === 1 && z.karta?.cechy) moja = z; } catch { /* bez pamięci przeglądarki: losowa osoba */ }
    const p = osoba(moja || OSOBY.losowaOsoba()); stan.szafki = SPRZET.szafkiDemo(); SPRZET.wydaj(p); for (const t of d.start.rzeczy || []) { const q = stan.szafki.find((w) => w.t === t); if (q) SPRZET.wez(p, q, stan.szafki); } stan.zaloga = [];
    wejdz(p, m[0] + 3, m[1] + 3); stan.przylot = false; mapaReset(...m); ruszaj(); await SC.start(d.pory.some((q) => q.kod === pora) ? pora : await SC.wyborPory()); zapis(WSTEP);
  }
  async function wybierzPlanete(id, eskorta) {             // dzika planeta, ranek na lądowisku i załoga; serwer przyjmuje to raz
    const m = szukajPlanety(); if (!m) throw new Error('Nie udało się znaleźć lądowiska. Odśwież stronę.');
    const przes = zegar.przes + ((0.34 - fazaDnia(m[0])) % 1 + 1) % 1 * dobaS();
    await ZAPIS.pytaj('wyprawa_ladowisko', { id, ziarno: S, x: m[0], y: m[1], nazwa: P.nazwa, przes, zaloga: eskorta ? OSOBY.zalogaSzturmowcow(12) : OSOBY.losowaZaloga(12) });
  }
  async function przygotujWyprawe(id) {                    // niewidoczna ramka w aplikacji „Wyprawa” (?wyprawa=<id>&przygotuj=1): sama planeta, bez wejścia na pokład
    let blad = ''; try { OSOBY = await import(new URL('../../../js/rdzen/misje/zaloga.js', location.href).href); await wybierzPlanete(id, new URLSearchParams(location.search).get('eskorta') === '1'); } catch (e) { console.error(e); blad = e.message; }
    parent.postMessage({ wyprawaGotowa: id, blad }, location.origin);
  }
  async function wyprawa(id) {                             // wyprawa z gry: świat i postać z serwera
    stan.wyprawa = id; document.body.classList.add('misja'); await moduly(); let d = await ZAPIS.wejscie(id);
    if (d.bez_planety) { await wybierzPlanete(id, d.wyprawa.eskorta); d = await ZAPIS.wejscie(id); } stan.mg = !!d.mg; stan.orbita = !!d.swiat.orbita; document.body.classList.toggle('naorbicie', stan.orbita);
    przygotuj(d.wyprawa.ziarno >>> 0); ustawScene(d.wyprawa.lx, d.wyprawa.ly, d.wyprawa.przes); stan.przylot = !!d.przylot; if (d.swiat.sx !== undefined) statekNa(d.swiat.sx, d.swiat.sy); ZAPIS.przyjmij(d); przyjmijGraczy(d.gracze || []); przyjmijSwiat(d.swiat, d.postac?.id); zNotatek(); ruszaj();
    if (!d.postac) { stan.koniec = true; if (EKRANY.smierc(null, !!d.wybor)) { EKRANY.rusz(); return; } wybierzKompana(d.wybor ? 'Kim lecisz?' : 'Twoja postać nie żyje', '<p>Dalej prowadzisz jednego z kompanów.</p>'); return; }
    const nowa = d.postac.mx === undefined; wejdz(osoba(d.postac), d.postac.mx, d.postac.my); if (stan.orbita) { naOrbicie(); return; } if (stan.postac.rany >= prog()) stan.postac.rany = prog() - 1; if (Math.hypot(gracz.x - stan.baza[0], gracz.y - stan.baza[1]) > 1500) mapaReset(gracz.x, gracz.y); if (!nowa && (maOboz() ? daleko() : odl(ladownik, gracz) > 1500 && Math.hypot(ladownik.x - stan.baza[0], ladownik.y - stan.baza[1]) > 5)) rozbijOboz(); if (nowa) prom();
    mow(nowa ? `${stan.postac.imie}, witaj na pokładzie. Weź z szafek, co trzeba, i po kryształy.` : 'Wracamy do pracy. Wszystko jest tak, jak zostało.'); zapis(WSTEP);
  }
  // ---------- Moduł przesyłu danych: odkryta mapa i znane złoża dla innego gracza (PROJEKT.md 24e) ----------
  const maModul = () => !!stan.postac?.rzeczy.some((q) => q.t === 'modul_danych');
  function kafleRLE() {                                    // pamięć mapy: [kafel i, kafel j, [wartość, ile, wartość, ile…]]
    const l = []; for (const t of mapa.kafle.values()) { const r = [], z = t.znane; let v = z[0], n = 0; for (let i = 0; i < z.length; i++) { if (z[i] === v) n++; else { r.push(v, n); v = z[i]; n = 1; } } r.push(v, n); if (r.length > 2 || v) l.push([t.ti, t.tj, r]); }
    return l;
  }
  function wyslijMape(id) {
    const o = (stan.inni || []).find((q) => q.id === id); if (!o || !maModul() || !stan.wyprawa) return;
    if (ZAPIS.wyslijDane({ do: id, p: { z: [...stan.znane.keys()].slice(-300), k: kafleRLE() } })) zapis(`Wysyłam mapę do: ${o.imie}…`);
  }
  function daneWyslane(ok) { zapis(ok ? 'Mapa wysłana. Odbiorca dostanie ją, gdy będzie miał przy sobie moduł danych.' : 'Nie udało się wysłać mapy.', ok ? 'dobre' : 'zle'); }
  function przyjmijDane(l) {                               // scala po kafelku na klatkę, żeby gra się nie zacięła
    for (const { od, p } of l) {
      let zl = 0; for (const kl of p?.z || []) { const z = /^(pierwsze|-?\d+,-?\d+)$/.test(kl) && !stan.znane.has(kl) && zlozePoKluczu(kl); if (z && z.ile > 0) { stan.znane.set(kl, z); zl++; } } if (zl) notuj();
      const kafle = (p?.k || []).filter((q) => Array.isArray(q) && Array.isArray(q[2])), byl = mapa.odkryte;
      const krok = () => { const q = kafle.shift(); if (!q) { zapis(`${od} przesyła mapę: ${((mapa.odkryte - byl) * MK * MK / 1e6).toFixed(2).replace(".", ",")} km² nowego terenu${zl ? `, złóż: ${zl}` : ''}.`, 'dobre'); return; }
        const [ti, tj, r] = q; let i = 0; for (let k = 0; k + 1 < r.length; k += 2) { const v = r[k] | 0, n = r[k + 1] | 0; if (v >= 1 && v <= 3) for (let m = 0; m < n; m++) { const c = i + m, ci = ti * KR + (c % KR), cj = tj * KR + Math.floor(c / KR); if (znaneW(ci, cj) < v) oznacz(ci, cj, v); } i += n; if (i >= KR * KR) break; }
        requestAnimationFrame(krok); };
      krok();
    }
  }
  const jedenZ = (l) => l[hash(S + 762, 0, 0) % l.length];
  return { stan, maModul, wyslijMape, daneWyslane, przyjmijDane, przyjmijGraczy, graczBlisko, eskortaProbka, dowodzenie, przydziel, mianuj, przenies, cienStatku: () => STATEK.cien, start, solowa, wyprawa, przygotujWyprawe, ladowisko, krok, predkosc, doListy, alfa, mgla, nakladki, naMapie, naMapieStatek, naMape, brzegMapy, dolMapy, opisCelu, lornetkaObraz, popiersie, ikona3d: (co) => (PLYN?.ikona && stan.postac ? PLYN.ikona(co, strojOsoby(stan.postac.wyglad)) : undefined), lecDo, zejdz, odswiez, osoby: () => OSOBY, MARUDZI, swiat, zlozaWokol, AKCJE, plansza, zapis, przyjmijSwiat, przyjmijPostac, prog, wyparowanie, przyPromie, razy, bar, WZMOCNIENIA, opatrz, mow, dzwiek, przeladuj, zywy };
})();
