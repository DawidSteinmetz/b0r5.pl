'use strict';
// Wyprawa na nieznaną planetę (narzedzia/misje/PROJEKT.md), etap 1: demo dla jednej osoby, bez serwera i bez zapisu.
// Strona planety z ?misja=1 ładuje ten plik i oddaje mu sterowanie. Teren, biomy, mapa i postacie są wspólne z grą, a scena
// woła stąd tylko kilka funkcji (MISJA.*); bez ?misja=1 tego pliku nie ma i nic się nie zmienia.
globalThis.MISJA = (() => {
  const los = WALKA.kosci((Date.now() ^ 0x5bd1e995) >>> 0), el = (id) => document.getElementById(id), odl = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const bar = (k, a = 1) => `rgba(${k.map((v) => v | 0).join(',')},${a})`;
  const stan = { postac: null, cel: null, strzalT: 0, celujeT: 0, stoiT: 0, akcja: null, padlina: [], zmarli: [], zloza: new Map(), znane: new Map(), wydobyte: {}, strzaly: [], napisy: [], log: [],
    panel: false, wybrany: null, uderzenie: 0, halas: 0, skan: null, punkt: null, budzT: 0, dalekie: [], dalT: 0, jedzenie: 6, marudziT: 45, koniec: false, nr: 0, pomoc: 12, doskok: null, doskokT: 0, oddech: 1, kat: 0 };

  // ---------- Postać: początkujący poszukiwacz z podstawowym sprzętem ----------
  const IMIONA = [['Da', 'Re', 'Ko', 'Va', 'Je', 'Mi', 'To', 'Sha', 'Or', 'Li'], ['rek', 'na', 'ran', 'lis', 'vik', 'ra', 'mo', 'ten', 'sa', 'dor']], NAZWISKA = [['Vel', 'Tor', 'Kas', 'Ond', 'Bry', 'Hal', 'Ser', 'Mok'], ['ari', 'ven', 'osh', 'ik', 'anto', 'ek', 'orr', 'ul']];
  const jeden = (l) => l[Math.floor(los() * l.length)];
  function nowaPostac(poZmarlym) {
    const glowy = POSTACIE.osoby('m'), stroje = ['przemytnik_kamizelka', 'przemytnik_kurtka'].filter((n) => POSTACIE.ma(n)); stan.nr++;
    stan.postac = { imie: `${IMIONA.map(jeden).join('')} ${NAZWISKA.map(jeden).join('')}`, cechy: { krzepa: 2, zwinnosc: 3, intelekt: 2, spryt: 3, wola: 2, prezencja: 2 }, um: { bron_lekka: 2, walka_wrecz: 1, spostrzegawczosc: 1, sztuka_przetrwania: 1 },
      rany: 0, progBazowy: 12, krytyczne: 0, skutki: {}, medpakiety: poZmarlym ? 1 : 3, bronie: [{ typ: 'pistolet', krysztaly: [null, null] }, { typ: 'noz', krysztaly: [null] }], wReku: 0,
      lornetka: [null], skaner: [null], pancerz: [null, null], krysztaly: [], skoraD: 0, skoraR: 0, plyty: 0, lezyT: 0, glowa: glowy.length ? glowy[stan.nr % glowy.length] : undefined, stroj: stroje[stan.nr % Math.max(1, stroje.length)] };
  }
  const WZMOCNIENIA = { skoraD: ['skóra drapieżnika', 'pochłania 1 obrażenie więcej', 2], skoraR: ['skóra roślinożercy', 'próg ran +2', 2], plyty: ['płyta kostna', 'trudniej trafić postać', 1] };      // [nazwa, działanie, ile sztuk]
  const ileWzm = (k) => stan.postac.pancerz.filter((w) => w === k).length;
  const prog = () => stan.postac.progBazowy + 2 * ileWzm('skoraR');
  const wyparowanie = () => stan.postac.cechy.krzepa + 1 + ileWzm('skoraD');
  const bron = () => WALKA.uzbrojona(stan.postac.bronie[stan.postac.wReku]);
  const maKr = (gdzie, kolor) => stan.postac[gdzie].find((k) => k?.kolor === kolor) || null;
  const zywy = () => !stan.koniec && stan.postac.lezyT <= 0;
  const razy = () => { const b = maKr('lornetka', 'bialy'); return b ? 8 + b.j * 2 : 8; };

  // ---------- Świat: złoża kryształów i miejsca dla stworzeń ----------
  const KR_ZLOZ = 420;
  const suche = (x, y) => { const h = wysokosc(x, y); return h > 0.6 && Math.abs(wysokosc(x + 4, y) - h) < 2 && Math.abs(wysokosc(x, y + 4) - h) < 2; };
  function kolorZloza(i, j) { const k = Object.keys(WALKA.KOLORY), r = los2(741, i, j); return r < 0.66 ? k[hash(S + 742, r < 0.36 ? 1 : 2, 0) % k.length] : k[hash(SP + 743, i, j) % k.length]; }
  const los2 = (s, i, j) => hash(SP + s, i, j) / 4294967296;
  function zlozeKratki(i, j) {                             // złoże z ziarna powierzchni: zawsze to samo w tym samym miejscu
    const kl = `${i},${j}`; if (stan.zloza.has(kl)) return stan.zloza.get(kl); let z = null;
    if (los2(740, i, j) < 0.62) for (let k = 0; k < 5 && !z; k++) {
      const x = (i + 0.1 + los2(744, i, j * 8 + k) * 0.8) * KR_ZLOZ, y = (j + 0.1 + los2(745, i, j * 8 + k) * 0.8) * KR_ZLOZ;
      if (suche(x, y) && Math.hypot(x - ladownik.x, y - ladownik.y) > 260) { const r = los2(746, i, j); z = { kl, x, y, h: wysokosc(x, y), kolor: kolorZloza(i, j), j: r < 0.68 ? 1 : r < 0.95 ? 2 : 3, ile: 2 + hash(SP + 747, i, j) % 3 }; }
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
    dobreMiejsce: (x, y, kl) => { if (Math.hypot(x - ladownik.x, y - ladownik.y) < (kl === 'drapieznik' ? 150 : 70) || !suche(x, y)) return false; const b = biom(wysokosc(x, y), wilgotnosc(x, y), x, y); return kl === 'drapieznik' ? b !== 'snieg' : b === 'laka' || b === 'las'; },
    bezpieczne: (x, y) => Math.hypot(x - ladownik.x, y - ladownik.y) < 60,
    mozna: (x, y, ox, oy) => { const h = wysokosc(x, y); return h > -0.4 && Math.abs(h - wysokosc(ox, oy)) < 0.15 + Math.hypot(x - ox, y - oy) * 1.8 && !zajete(x, y, 0.6); },
    widac: (x, y) => WZROK.widac(x, y),
    warknal: (g) => { if (g.gat.kl === 'drapieznik') { dzwiek('warkot'); zapis(`${g.gat.nazwa}: ${WZROK.widac(g.lista[0].x, g.lista[0].y) ? 'wataha nas wyczuła' : 'słychać warkot w zaroślach'}.`, 'zle'); } },
    atakuje(m) {
      const p = stan.postac; if (!zywy() || stan.doskok) { if (stan.doskok) napis(gracz, 'unik', [160, 220, 255]); return; }
      const w = WALKA.atak(m.gat, m.gat.atak, { pancerz: wyparowanie(), obrona: ileWzm('plyty') }, 1, {}, los); if (!w) return;
      if (!stan.cel && !gracz.cel && !stan.akcja) stan.cel = m;      // postać sama się broni
      if (!w.trafil) { napis(gracz, 'pudło', [170, 170, 165]); return; }
      if (!w.obr) { napis(gracz, 'pancerz', [170, 190, 210]); dzwiek('tep'); return; }
      p.rany += w.obr; stan.uderzenie = 1; stan.akcja = null; drgania = Math.max(drgania, 4); napis(gracz, `−${w.obr}`, [255, 96, 72]); dzwiek('rana');
      if (w.kryt) { WALKA.naloz(p, w.kryt); napis(gracz, SKUTKI[w.kryt], [255, 150, 90], 14); }
      if (p.rany >= prog()) upadek(m.gat.nazwa);
    },
    rani: (m, ile) => zadaj(m, ile, null),
  };
  const SKUTKI = { krwawi: 'krwawi', ogluszony: 'ogłuszenie', okulawiony: 'okulawienie' };

  // ---------- Walka ----------
  function zadaj(m, ile, kryt) {
    napis(m, `−${ile}`, [255, 226, 140]); if (kryt) { WALKA.naloz(m, kryt); napis(m, SKUTKI[kryt], [255, 170, 90], 14); }
    if (!STWORZENIA.ranny(m, ile)) return;
    stan.padlina.push(Object.assign(m, { padl: 0, v: 0, stan: 'padl', zabrane: false })); if (stan.cel === m) stan.cel = null; dzwiek('pada');
    zapis(`${m.gat.nazwa} pada.`); if (stan.padlina.length > 40) stan.padlina.shift();
  }
  function strzel(m) {
    const p = stan.postac, b = bron(), d = odl(m, gracz); stan.strzalT = b.tempo; stan.celujeT = 0.7; stan.kat = Math.atan2(m.y - gracz.y, m.x - gracz.x);
    const w = WALKA.atak(p, b, m.gat, d, { premie: (stan.stoiT > 0.9 ? 1 : 0) + (m.skutki.ogluszony ? 1 : 0), przeszkody: stan.stoiT < 0.2 && !b.wrecz ? 1 : 0 }, los); if (!w) return;
    const h0 = wysokosc(gracz.x, gracz.y), h1 = wysokosc(m.x, m.y), boki = w.trafil ? 0 : (los() - 0.5) * 2.6 + (los() < 0.5 ? -0.9 : 0.9), kx = Math.cos(stan.kat), ky = Math.sin(stan.kat), dal = w.trafil ? 0 : 7;
    if (b.wrecz) dzwiek('ciecie');
    else { stan.strzaly.push({ a: [gracz.x + kx * 0.7, gracz.y + ky * 0.7, Math.max(0, h0) + 2.1], b: [m.x - ky * boki + kx * dal, m.y + kx * boki + ky * dal, Math.max(0, h1) + m.gat.wys * 0.9], t: 0, barwa: b.barwa }); dzwiek('strzal'); stan.halas = 60; STWORZENIA.zaalarmuj(gracz.x, gracz.y, 70); }
    if (!w.trafil) { napis(m, 'pudło', [170, 170, 165]); if (m.g.stan === 'spokoj') { m.g.stan = 'czujna'; m.g.t = 0.4; } return; }
    if (!w.obr) { napis(m, 'pancerz', [170, 190, 210]); return; }
    zadaj(m, w.obr, w.kryt);
  }
  function walkaKrok(dt) {
    const p = stan.postac; stan.strzalT -= dt * (p.skutki.ogluszony ? 0 : 1); stan.celujeT -= dt; const m = stan.cel; if (!m) return;
    if (m.rany <= 0 || !m.g.lista.includes(m) || odl(m, gracz) > 130) { stan.cel = null; return; }
    if (stan.akcja) return;
    const b = bron(), d = odl(m, gracz), steruje = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].some((k) => klawisze.has(k));
    if (d > b.zasieg * 0.95 || !WZROK.widac(m.x, m.y)) { if (!steruje && !stan.trzyma) { gracz.cel = [m.x, m.y]; stan.podchodzi = true; } return; }
    if (stan.podchodzi) { gracz.cel = null; stan.podchodzi = false; }
    if (stan.strzalT <= 0 && !p.skutki.ogluszony) strzel(m);
  }
  function upadek(przez) {
    const p = stan.postac, w = WALKA.upadek(p.krytyczne, p.medpakiety > 0, los); p.rany = prog(); gracz.cel = null; stan.cel = null; stan.akcja = null; klawisze.clear();
    if (w.zginal) {
      stan.koniec = true; stan.padT = performance.now(); HORYZONT.lornetka(false); stan.zmarli.push({ x: gracz.x, y: gracz.y, postac: p, t: performance.now() }); zapis(`${p.imie} ginie (rzut ${w.rzut}).`, 'zle');
      el('mKoniec').innerHTML = `<h2>${p.imie} nie żyje</h2><p>Zabójca: ${przez}. Rzut na ranę krytyczną: ${w.rzut}, śmierć od 81.</p><p>Ekwipunek został przy ciele. Kurier przywiezie następną osobę. Umowa jest prosta: bierze to, co zostało po poprzedniej.</p><button type="button" data-a="nowa">Następna osoba</button>`;
      setTimeout(() => { if (stan.koniec) el('mKoniec').hidden = false; }, 1600); return;
    }
    if (p.medpakiety > 0) p.medpakiety--; p.krytyczne++; p.lezyT = 5; stan.padT = performance.now();
    zapis(`${p.imie} traci przytomność. Rana krytyczna (rzut ${w.rzut}), wyleczą ją dopiero na statku.`, 'zle');
  }
  function nastepna() { nowaPostac(true); stan.koniec = false; stan.cel = null; gracz.x = ladownik.x + 8; gracz.y = ladownik.y + 11; kamera.x = gracz.x; kamera.y = gracz.y; el('mKoniec').hidden = true; mow(`To ${stan.postac.imie}. Ciało jest zaznaczone na mapie, ekwipunek po poprzedniej osobie jest twój.`); }

  // ---------- Czynności: E przy czymś ciekawym ----------
  function naWyciagniecie() {
    const w = []; for (const q of stan.zmarli) w.push([odl(q, gracz), 3, { n: `Zabierz ekwipunek: ${q.postac.imie}`, czas: 2, f: () => dziedzicz(q) }]);
    for (const m of stan.padlina) if (!m.zabrane) w.push([odl(m, gracz), 2.8, { n: `Oskóruj: ${m.gat.nazwa}`, czas: 2.2, f: () => oskoruj(m) }]);
    for (const z of zlozaWokol(gracz.x, gracz.y, 5)) w.push([odl(z, gracz), 3.2, { n: `Wydobądź: ${WALKA.KOLORY[z.kolor].nazwa} ${WALKA.JAKOSC[z.j]}`, czas: 2.6, f: () => wydobadz(z) }]);
    w.push([odl(ladownik, gracz) - 10, 5, { n: 'Wejdź na statek kuriera', czas: 0.6, f: prom }]);
    const b = w.filter(([d, r]) => d < r).sort((a, c) => a[0] - c[0]); return b.length ? b[0][2] : null;
  }
  function uzyj() { if (!zywy()) return; const q = naWyciagniecie(); if (!q) return; gracz.cel = null; stan.cel = null; stan.akcja = { n: q.n, t: 0, czas: q.czas, f: q.f, x: gracz.x, y: gracz.y }; }
  function lecz() { const p = stan.postac; if (!zywy() || stan.akcja) return; if (!p.medpakiety) { mow('Nie masz medpakietów. Na statku jest zapas.'); return; } if (p.rany <= 0) { mow('Nie masz ran.'); return; } gracz.cel = null; stan.akcja = { n: 'Opatrywanie', t: 0, czas: 2, x: gracz.x, y: gracz.y, f: () => { p.medpakiety--; p.rany = Math.max(0, p.rany - 5); delete p.skutki.krwawi; napis(gracz, '+5', [120, 230, 140]); } }; }
  function oskoruj(m) {
    const p = stan.postac, w = WALKA.rzut(p.cechy.spryt, p.um.sztuka_przetrwania || 0, 1, 0, 0, los); m.zabrane = true;
    if (w.s > 0) { p[m.gat.kl === 'drapieznik' ? 'skoraD' : 'skoraR']++; napis(m, m.gat.skora, [230, 210, 160], 14); zapis(`Zdobycz: ${m.gat.skora}.`, 'dobre'); } else zapis('Skóra zniszczona przy zdejmowaniu.');
    if (m.gat.kl === 'drapieznik' && (w.p > 0 || los() < 0.3)) { p.plyty++; napis(m, 'płyta kostna', [230, 230, 220], 14); zapis('Zdobycz: płyta kostna.', 'dobre'); }
  }
  function wydobadz(z) {
    z.ile--; if (z !== pierwsze) stan.wydobyte[z.kl] = (stan.wydobyte[z.kl] || 0) + 1; const k = { kolor: z.kolor, j: z.j }; stan.postac.krysztaly.push(k); dzwiek('krysztal');
    napis(z, `${WALKA.KOLORY[k.kolor].nazwa} ${WALKA.JAKOSC[k.j]}`, WALKA.KOLORY[k.kolor].kol, 14); zapis(`Zdobycz: ${WALKA.KOLORY[k.kolor].nazwa} ${WALKA.JAKOSC[k.j]}. I: osadź go w sprzęcie.`, 'dobre');
    if (z.ile <= 0) stan.znane.delete(z.kl);
  }
  function dziedzicz(q) {
    const p = stan.postac, s = q.postac; stan.zmarli = stan.zmarli.filter((w) => w !== q); for (const k of ['skoraD', 'skoraR', 'plyty', 'medpakiety']) p[k] += s[k];
    p.krysztaly.push(...s.krysztaly); p.bronie = s.bronie; p.lornetka = s.lornetka; p.skaner = s.skaner; p.pancerz = s.pancerz; zapis(`${p.imie} przejmuje ekwipunek po: ${s.imie}.`, 'dobre');
  }
  const MARUDZI = ['Spiżarnia świeci pustkami. Kryształy, ludzie, kryształy!', 'Na orbicie jem trzeci dzień te same racje. Macie coś na wymianę?', 'Paliwo kosztuje, jedzenie kosztuje. Wy na razie tylko kosztujecie.', 'Skaner pokazuje kryształy na całym kontynencie, a wy oglądacie kwiatki?', 'Jak jedzenie się skończy, wracam do cywilizacji. Z wami albo bez was.'];
  function prom() {                                        // bezpieczne miejsce: leczenie kosztuje jedzenie
    const p = stan.postac; if (stan.jedzenie > 0) { stan.jedzenie--; p.rany = 0; p.krytyczne = 0; p.skutki = {}; p.medpakiety = Math.max(3, p.medpakiety); mow(`Rany opatrzone, medpakiety uzupełnione. Racji zostało: ${stan.jedzenie}.${stan.jedzenie < 3 ? ' Przynieście kryształy!' : ''}`); }
    else { p.rany = Math.min(p.rany, Math.ceil(prog() / 2)); mow('Koniec racji, więc i koniec leczenia. Daj mi kryształ, to załatwię jedzenie.'); }
    stan.panel = true; stan.wybrany = null; odswiez();
  }
  const przyPromie = () => odl(ladownik, gracz) < 16;

  // ---------- Skaner ----------
  function skanuj() {
    if (!zywy() || mapa.skanuje) return; if (!wBezruchu()) { komunikat('Skaner działa tylko w bezruchu.'); return; }
    const f = maKr('skaner', 'fioletowy'), z = maKr('skaner', 'zolty'), R = 600 + (f ? f.j * 150 : 0); stan.skan = { x: gracz.x, y: gracz.y, R, szybciej: z ? z.j * 0.2 : 0 }; mapa.skanuje = { t0: performance.now(), x: gracz.x, y: gracz.y, r: 0, zasieg: R, cicho: true }; dzwiek('skan');
  }
  function skanKrok(dt) {
    const s = stan.skan; if (!s) return; if (mapa.skanuje) { mapa.skanuje.t0 -= dt * 1000 * s.szybciej; return; } stan.skan = null;
    const l = zlozaWokol(s.x, s.y, s.R), nowe = l.filter((z) => !stan.znane.has(z.kl)); for (const z of nowe) stan.znane.set(z.kl, z);
    if (!l.length) { zapis(`Skaner: brak sygnatur w promieniu ${s.R} m.`); return; }
    const b = l.sort((a, c) => odl(a, gracz) - odl(c, gracz))[0]; zapis(`Skaner: ${l.length === 1 ? 'jedna sygnatura' : `sygnatury: ${l.length}`}. Najbliższa ${Math.round(odl(b, gracz))} m, ${kierunekSwiata(b.x - gracz.x, b.y - gracz.y)}.`, 'dobre');
  }

  // ---------- Krok gry ----------
  let px = 0, py = 0;
  function krok(dt) {
    const p = stan.postac; if (!p) return; const vx = gracz.x - px, vy = gracz.y - py, ruszyl = Math.hypot(vx, vy); px = gracz.x; py = gracz.y;
    if (ruszyl > 0.002 && ruszyl < 2 && stan.celujeT < 0.35) stan.kat = Math.atan2(vy, vx);
    stan.stoiT = ruszyl < 0.005 ? stan.stoiT + dt : 0; stan.halas = Math.max(stan.halas - dt * 40, ruszyl < 0.005 ? 5 : ruszyl / dt > 6 ? 24 : 12);
    const bieg = klawisze.has('shift') && ruszyl > 0.01; stan.oddech = Math.max(0, Math.min(1, stan.oddech + dt * (bieg ? -0.13 : 0.16))); if (stan.oddech <= 0.01) { klawisze.delete('shift'); komunikatRzadko('Brak tchu. Zwolnij.'); }
    const krew = WALKA.skutkiKrok(p, dt); if (krew && zywy()) { p.rany += krew; napis(gracz, `−${krew}`, [220, 60, 60], 14); if (p.rany >= prog()) upadek('utrata krwi'); }
    if (p.lezyT > 0 && !stan.koniec) { p.lezyT -= dt; if (p.lezyT <= 0) { p.rany = Math.max(0, prog() - 4); p.skutki = {}; for (const g of STWORZENIA.D.grupy.values()) if (g.stan === 'walka') { g.stan = 'wraca'; g.t = 9; } zapis(`${p.imie} odzyskuje przytomność.`); } }
    stan.doskokT -= dt; if (stan.doskok) { stan.doskok.t -= dt; const nx = gracz.x + stan.doskok.x * 13 * dt, ny = gracz.y + stan.doskok.y * 13 * dt; if (swiat.mozna(nx, ny, gracz.x, gracz.y)) { gracz.x = nx; gracz.y = ny; } if (stan.doskok.t <= 0) stan.doskok = null; }
    const a = stan.akcja; if (a) { if (Math.hypot(gracz.x - a.x, gracz.y - a.y) > 0.4) stan.akcja = null; else if ((a.t += dt) >= a.czas) { stan.akcja = null; a.f(); if (stan.panel) odswiez(); } }
    WZROK.krok(gracz.x, gracz.y, noc(gracz.x), !!maKr('lornetka', 'niebieski') && HORYZONT.lor.wl); if (!mapa.otwarta) HORYZONT.krok(gracz.x, gracz.y);
    if ((stan.budzT -= dt) <= 0) { stan.budzT = 0.5; STWORZENIA.wokol(gracz.x, gracz.y); }
    STWORZENIA.krok({ x: gracz.x, y: gracz.y, zywy: zywy() && !przyPromie(), halas: stan.halas }, dt);
    if (zywy()) walkaKrok(dt); skanKrok(dt);
    for (const m of STWORZENIA.wszystkie()) m.al = Math.max(0, Math.min(1, (m.al || 0) + dt * (WZROK.widac(m.x, m.y) ? 5 : -5)));
    for (const z of zlozaWokol(gracz.x, gracz.y, 60)) if (!stan.znane.has(z.kl) && WZROK.widac(z.x, z.y)) { stan.znane.set(z.kl, z); zapis(`Widać kryształy: ${WALKA.KOLORY[z.kolor].nazwa}.`, 'dobre'); }
    for (const m of stan.padlina) m.padl += dt; for (const l of [stan.strzaly, stan.napisy]) { for (const q of l) q.t += dt; while (l.length && l[0].t > 1.6) l.shift(); }
    stan.uderzenie = Math.max(0, stan.uderzenie - dt * 2.5); if ((stan.marudziT -= dt) <= 0 && zywy()) { stan.marudziT = 150 + los() * 120; mow(jeden(MARUDZI)); }
    if (HORYZONT.lor.wl) { HORYZONT.lorKrok(gracz.x, gracz.y, dt, mysz ? mysz[2] / cv.width * 2 - 1 : 0, mysz ? mysz[3] / cv.height * 2 - 1 : 0); if ((stan.dalT -= dt) <= 0) { stan.dalT = 1.5; stan.dalekie = STWORZENIA.daleko(gracz.x, gracz.y, 1800); } }
    uiKrok(dt);
  }
  const predkosc = () => (!stan.postac ? 1 : !zywy() || stan.doskok || HORYZONT.lor.wl || stan.panel ? 0 : WALKA.tempoRuchu(stan.postac));

  // ---------- Rysunek w scenie ----------
  const zaslaniane = []; let gpx0 = 0; const katEkranu = (k) => Math.atan2((Math.cos(k) + Math.sin(k)) / 2, Math.cos(k) - Math.sin(k));
  function rysPostac(g, x, y) {
    const p = stan.postac, lezy = !zywy(), t = performance.now() / 1000; zaslaniane.push([x, y, 1]); gpx0 = x;
    const poza = lezy ? 'ginie' : stan.akcja ? 'kuca' : stan.doskok ? 'skok' : stan.celujeT > 0 ? 'celuje' : gracz.amp >= 0.3 ? 'chod' : mapa.skanuje ? 'skanuje' : 'stoi';
    if (POSTACIE.rysuj(g, x, y, WZROST_PX, p.stroj, { poza, kat: katEkranu(stan.kat), faza: gracz.krok, t: lezy ? (performance.now() - stan.padT) / 1000 : t, glowa: p.glowa, ziarno: stan.nr })) return;
    g.fillStyle = '#8a7a5c'; g.fillRect(x - 5, y - WZROST_PX, 10, WZROST_PX);      // zanim wczyta się plansza
  }
  function rysZloze(g, x, y, o) {
    const z = o.z, k = WALKA.KOLORY[z.kolor].kol, t = performance.now() / 1000, puls = 0.75 + Math.sin(t * 1.7 + z.x) * 0.15; if (!stan.znane.has(z.kl)) return;
    const gr = g.createRadialGradient(x, y - 8, 2, x, y - 8, 46); gr.addColorStop(0, bar(k, 0.42 * puls)); gr.addColorStop(1, bar(k, 0)); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y - 6, 46, 30, 0, 0, 7); g.fill();
    const ile = z.ile * 2 + 1; for (let i = 0; i < ile; i++) {
      const a = los2(750, i, Math.round(z.x)), bx = x + (i - ile / 2 + 0.5) * 6 + a * 3, by = y + (i % 2 ? 3 : -3) + a * 3, w = 3 + a * 2.4, h = (13 + los2(751, i, Math.round(z.y)) * 14) * (0.8 + z.j * 0.15), n = (i - ile / 2) * 1.7;
      g.fillStyle = bar(mieszaj(k, [20, 24, 34], 0.45)); g.beginPath(); g.moveTo(bx - w, by); g.lineTo(bx - w + n, by - h * 0.75); g.lineTo(bx + n, by - h); g.lineTo(bx + n * 0.5, by + 2); g.closePath(); g.fill();
      g.fillStyle = bar(mieszaj(k, [255, 255, 255], 0.35), 0.95); g.beginPath(); g.moveTo(bx + n * 0.5, by + 2); g.lineTo(bx + n, by - h); g.lineTo(bx + w + n, by - h * 0.72); g.lineTo(bx + w, by); g.closePath(); g.fill();
    }
  }
  function rysZmarly(g, x, y, o) { POSTACIE.rysuj(g, x, y, WZROST_PX, o.q.postac.stroj, { poza: 'ginie', kat: 0.4, t: (performance.now() - o.q.t) / 1000, glowa: o.q.postac.glowa }); g.strokeStyle = 'rgba(224,160,64,.8)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(x, y, 24, 11, 0, 0, 7); g.stroke(); }
  // Statek kuriera: stary frachtowiec G9 Rigger, w metrach (f: przód, b: prawa burta, h: góra). Na postoju dolna płetwa jest złożona.
  // Nos w prawo i do kamery, wysięgnik z działkiem na prawej burcie, duży silnik na lewej.
  // Docelowo malowany obraz assets/misje/statek_kuriera.webp (polecenie: narzedzia/misje/GRAFIKI.md); bez niego tymczasowa bryła.
  const STATEK = { szer: 330, dol: 0.9, obraz: new Image() }; STATEK.obraz.src = new URL('../../../assets/misje/statek_kuriera.webp', location.href).href;      // szer: px sceny, dol: wysokość punktu na ziemi pod środkiem (0–1)
  function rysProm(g, x, y) {
    const im = STATEK.obraz; if (im.complete && im.naturalWidth) { const s = STATEK.szer, h = s * im.naturalHeight / im.naturalWidth; g.fillStyle = 'rgba(8,10,8,.34)'; g.beginPath(); g.ellipse(x, y, s * 0.4, s * 0.13, 0, 0, 7); g.fill(); g.imageSmoothingQuality = 'high'; g.drawImage(im, x - s / 2, y - h * STATEK.dol, s, h); return; }
    const K = 0.92, p = (f, b, h) => [x + (f - b) * A * K * 0.8, y + (f + b) * A / 2 * K * 0.8 - h * B * K], obrys = (l) => { g.beginPath(); for (const w of l) g.lineTo(...w); g.closePath(); };
    const bryla3 = (dol, gora, h0, h1, kol, dach = kol) => {      // ostrosłup ścięty: dol i gora to obrysy [f, b] o tej samej liczbie punktów
      for (let i = 0; i < dol.length; i++) { const j = (i + 1) % dol.length, q = [p(...dol[i], h0), p(...dol[j], h0), p(...gora[j], h1), p(...gora[i], h1)]; if (q[1][0] >= q[0][0]) continue; const nf = dol[j][1] - dol[i][1], nb = dol[i][0] - dol[j][0], n = Math.hypot(nf, nb) || 1; g.fillStyle = bar(kol.map((v) => v * (0.72 + 0.2 * nb / n - 0.1 * nf / n))); obrys(q); g.fill(); g.strokeStyle = 'rgba(18,18,20,.35)'; g.lineWidth = 1; g.stroke(); }
      g.fillStyle = bar(dach); obrys(gora.map((w) => p(...w, h1))); g.fill(); g.stroke();
    };
    const KREM = [176, 170, 150], GRAN = [86, 94, 112], RDZA = [142, 82, 48], lufa = (f, b, h, d = 2.6) => { g.strokeStyle = '#33363c'; g.lineWidth = 2.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(...p(f, b, h)); g.lineTo(...p(f + d, b, h)); g.stroke(); };
    g.fillStyle = 'rgba(8,10,8,.36)'; obrys([[10, -3], [8, 5], [2, 7], [1, 17], [-2, 17], [-3, 7], [-9, 6], [-10, -9], [0, -10], [8, -6]].map((w) => p(...w, 0))); g.fill();
    const wal = (h, r, kol) => { g.lineCap = 'butt'; g.strokeStyle = kol; g.lineWidth = r * B * K; g.beginPath(); g.moveTo(...p(-9, -7.6, h)); g.lineTo(...p(1, -7.6, h)); g.stroke(); };      // silnik
    wal(4.2, 4.2, '#6f6b60'); wal(4.9, 2.4, '#a39d8b'); wal(5.4, 0.8, '#c4beaa'); { const c = p(1, -7.6, 4.2); g.fillStyle = '#4b4a46'; g.beginPath(); g.ellipse(c[0], c[1], 1.4 * B * K, 2.1 * B * K, -0.35, 0, 7); g.fill(); g.fillStyle = '#2a2b2d'; g.beginPath(); g.ellipse(c[0] + 1, c[1], 0.8 * B * K, 1.4 * B * K, -0.35, 0, 7); g.fill(); }
    for (const [f, b] of [[6, 2.6], [-5, 4.4], [5, -3]]) { g.strokeStyle = '#3b3d40'; g.lineWidth = 6; g.beginPath(); g.moveTo(...p(f, b, 0)); g.lineTo(...p(f, b, 2)); g.stroke(); }
    const dol = [[7.5, -2.6], [7.5, 2.6], [4.6, 5], [-7, 5], [-8.4, 3.4], [-8.4, -4], [-7, -5.4], [4.6, -5.4]], sr = dol.map(([f, b]) => [f * 1.06, b * 1.08]), gora = dol.map(([f, b]) => [f * 0.66 - 1, b * 0.6]);
    bryla3(dol.map(([f, b]) => [f * 0.84, b * 0.8]), sr, 1.5, 3.1, KREM); bryla3(sr, sr, 3.1, 3.9, KREM); bryla3(sr.map(([f, b]) => [f * 0.96, b * 0.94]), gora, 3.9, 6.6, GRAN, GRAN.map((v) => v * 1.14));
    g.fillStyle = '#16212b'; obrys([p(6.6, -1.9, 4.5), p(6.6, 1.9, 4.5), p(5, 2.1, 5.7), p(5, -2, 5.7)]); g.fill(); obrys([p(6, 2.9, 4.5), p(4.3, 4, 4.5), p(3.2, 3.3, 5.7), p(4.5, 2.5, 5.7)]); g.fill(); g.strokeStyle = 'rgba(150,190,210,.5)'; g.lineWidth = 1; g.stroke();      // kabina
    g.strokeStyle = 'rgba(20,22,28,.45)'; for (const f of [-1.5, -4]) { g.beginPath(); g.moveTo(...p(f, 4.9, 4)); g.lineTo(...p(f * 0.8 - 0.8, 3, 6.6)); g.lineTo(...p(f * 0.8 - 0.8, -3, 6.6)); g.stroke(); } g.fillStyle = bar(RDZA, 0.75); obrys([p(-4.4, 5.35, 3.2), p(-6.6, 5.35, 3.2), p(-6.6, 5.35, 3.85), p(-4.9, 5.35, 3.85)]); g.fill();
    bryla3([[-0.4, 1.2], [-0.4, 2.2], [-3.2, 2.2], [-3.2, 1.2]], [[-0.9, 1.3], [-0.9, 2.1], [-2.8, 2.1], [-2.8, 1.3]], 6.6, 8.9, GRAN); lufa(-0.8, 1.7, 8.1);      // działko na grzbiecie
    obrys([p(2.4, 4.6, 2.1), p(-0.4, 4.6, 2.1), p(0.2, 8.4, 0), p(2.8, 8.4, 0)]); g.fillStyle = '#6d675c'; g.fill(); g.fillStyle = 'rgba(255,214,140,.85)'; obrys([p(2.3, 4.8, 2.1), p(-0.3, 4.8, 2.1), p(-0.3, 5.3, 3.7), p(2.3, 5.3, 3.7)]); g.fill();      // rampa
    bryla3([[-2, 5], [-2.9, 16.4], [-4, 16.4], [-5.2, 5]], [[-2.2, 5], [-3, 16.4], [-3.9, 16.4], [-5, 5]], 3.3, 4, GRAN.map((v) => v * 0.82)); bryla3([[-2, 15.6], [-2, 17], [-5, 17], [-5, 15.6]], [[-2.2, 15.8], [-2.2, 16.8], [-4.8, 16.8], [-4.8, 15.8]], 2.3, 5.4, GRAN); lufa(-2, 16.3, 4.6);      // wysięgnik
  }
  function doListy(lista) {
    zaslaniane.length = 0; stan.zaslon = false; const t = performance.now() / 1000;
    lista.push({ t: 'm', x: gracz.x, y: gracz.y, h: wysokosc(gracz.x, gracz.y), m: rysPostac });
    for (const m of STWORZENIA.wszystkie()) if (m.al > 0.02) lista.push({ t: 'm', x: m.x, y: m.y, h: wysokosc(m.x, m.y), m: (g, x, y) => {
      m.ekran = [x, y]; zaslaniane.push([x, y, m.al]); g.globalAlpha = m.al;
      if (stan.cel === m || stan.najechany === m) { g.strokeStyle = stan.cel === m ? 'rgba(255,92,64,.95)' : 'rgba(255,220,150,.7)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, m.gat.dl * STWORZENIA.PX * 0.62, m.gat.dl * STWORZENIA.PX * 0.3, 0, 0, 7); g.stroke(); }
      STWORZENIA.rysuj(g, x, y, m, t); g.globalAlpha = 1;
      if (m.rany < m.maks || stan.cel === m) { const w = 34, yy = y - m.gat.wys * STWORZENIA.PX * 1.5 - 16; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x - w / 2 - 1, yy - 1, w + 2, 6); g.fillStyle = '#d8452f'; g.fillRect(x - w / 2, yy, w * Math.max(0, m.rany / m.maks), 4); }
    } });
    for (const m of stan.padlina) if (odl(m, gracz) < 90) lista.push({ t: 'm', x: m.x, y: m.y, h: wysokosc(m.x, m.y), m: (g, x, y) => { g.globalAlpha = m.zabrane ? 0.5 : 1; STWORZENIA.rysuj(g, x, y, m, 0); g.globalAlpha = 1; } });
    for (const z of zlozaWokol(gracz.x, gracz.y, 95)) lista.push({ t: 'm', x: z.x, y: z.y, h: z.h, m: rysZloze, z });
    for (const q of stan.zmarli) if (odl(q, gracz) < 95) lista.push({ t: 'm', x: q.x, y: q.y, h: wysokosc(q.x, q.y), m: rysZmarly, q });
  }
  // Drzewo stojące przed postacią albo widocznym stworzeniem jest przezroczyste.
  function alfa(o, x, y) {
    if (o.t !== 'drzewo' && o.t !== 'swierk' && o.t !== 'palma') return 1; let a = 1;
    for (const [px2, py2, s] of zaslaniane) { const dx = Math.abs(x - px2), dy = y - py2; if (dy > -2 && dy < 185 * o.rozm && dx < 74 * o.rozm) { a = Math.min(a, 1 - 0.88 * s * Math.min(1, (74 * o.rozm - dx) / 22)); if (px2 === gpx0) stan.zaslon = true; } } return a;
  }
  function mgla(g, kx, ky) {                               // zamiast okrągłej mgły: prawdziwy zasięg wzroku, potem strzały i napisy
    WZROK.mgla(g, kx, ky); const e = (x, y, h) => { const [a, b] = iso(x, y, h); return [a - kx + W / 2, b - ky + H / 2]; };
    if (stan.zaslon) { const [x, y] = e(gracz.x, gracz.y, Math.max(0, wysokosc(gracz.x, gracz.y))), n = zaslaniane.length; g.globalAlpha = 0.5; rysPostac(g, x, y); g.globalAlpha = 1; zaslaniane.length = n; }      // sylwetka widoczna przez korony
    g.save(); g.lineCap = 'round'; g.globalCompositeOperation = 'lighter';
    for (const s of stan.strzaly) { const k = s.t / 0.16; if (k > 1.6) continue; const q = (u) => s.a.map((v, i) => v + (s.b[i] - v) * Math.max(0, Math.min(1, u))), a = e(...q(k - 0.4)), b = e(...q(k + 0.1)); for (const [w, al] of [[9, 0.25], [4.5, 0.6], [2, 1]]) { g.globalAlpha = al; g.strokeStyle = w === 2 ? '#fff' : s.barwa; g.lineWidth = w; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); } if (k < 0.5) { g.globalAlpha = 0.7; g.fillStyle = s.barwa; const c = e(...s.a); g.beginPath(); g.arc(c[0], c[1], 8, 0, 7); g.fill(); } }
    g.restore(); g.textAlign = 'center';
    for (const n of stan.napisy) { if (n.t > 1.3) continue; const [x, y] = e(n.x, n.y, n.h); g.globalAlpha = Math.min(1, (1.3 - n.t) * 2.5); g.font = `700 ${n.r}px system-ui, sans-serif`; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.75)'; g.strokeText(n.tekst, x, y - 50 - n.t * 34 - n.i * 15); g.fillStyle = bar(n.kol); g.fillText(n.tekst, x, y - 50 - n.t * 34 - n.i * 15); } g.globalAlpha = 1;
    if (stan.akcja) { const [x, y] = e(gracz.x, gracz.y, Math.max(0, wysokosc(gracz.x, gracz.y))), k = stan.akcja.t / stan.akcja.czas; g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(x - 31, y - 58, 62, 7); g.fillStyle = '#e0a040'; g.fillRect(x - 30, y - 57, 60 * k, 5); }
    if (gracz.cel && !stan.podchodzi) { const [x, y] = e(gracz.cel[0], gracz.cel[1], Math.max(0, wysokosc(...gracz.cel))); g.strokeStyle = 'rgba(224,160,64,.7)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(x, y, 9, 4.5, 0, 0, 7); g.stroke(); }
    g.textAlign = 'left';
  }
  const znaki = () => [{ x: ladownik.x, y: ladownik.y, n: 'statek', kol: '#e0a040', i: 0 }, ...[...stan.znane.values()].sort((a, b) => odl(a, gracz) - odl(b, gracz)).slice(0, 5).map((z, i) => ({ x: z.x, y: z.y, n: WALKA.KOLORY[z.kolor].nazwa, kol: bar(WALKA.KOLORY[z.kolor].kol), i: i + 1 })), ...stan.zmarli.map((q) => ({ x: q.x, y: q.y, n: 'ciało', kol: '#ff8a70', i: 6 })), ...(stan.punkt ? [{ ...stan.punkt, n: 'cel', kol: '#ffffff', i: 7 }] : [])];
  function naMapie(znacznik) { for (const z of stan.znane.values()) znacznik(z.x, z.y, bar(WALKA.KOLORY[z.kolor].kol), `${WALKA.KOLORY[z.kolor].nazwa} ×${z.ile}`.toUpperCase(), 'romb'); for (const q of stan.zmarli) znacznik(q.x, q.y, '#ff8a70', 'CIAŁO', 'romb'); if (stan.punkt) znacznik(stan.punkt.x, stan.punkt.y, '#fff', 'CEL', 'romb'); }
  function lornetkaObraz(g) {                              // rysowana zamiast sceny
    if (!HORYZONT.lor.wl) return false; const cieplo = maKr('lornetka', 'czerwony'), syg = maKr('lornetka', 'fioletowy'), dal = maKr('lornetka', 'zolty'), l = [], c = HORYZONT.cel(), gat = STWORZENIA.gatunkiPlanety();
    for (const q of stan.dalekie) { const t = gat[q.kl]; for (let i = 0; i < q.ile; i++) { const a = i * 2.4; l.push({ x: q.x + Math.cos(a) * i * 2.2, y: q.y + Math.sin(a) * i * 2.2, h: t.wys * 0.7, wys: t.wys * 1.6, rys: cieplo ? null : (g) => { g.scale(1 / STWORZENIA.PX, 1 / STWORZENIA.PX); STWORZENIA.rysuj(g, 0, 0, { gat: t, kat: a + q.x, v: 0, krok: i, skala: 1, stan: i % 3 ? 'pasie' : 'stoi', nr: i, skutki: {} }, performance.now() / 1000); }, r: t.wys * 0.55, szer: 1.7, kol: cieplo ? '#ff6a30' : bar(mieszaj(t.kol, [20, 20, 20], noc(gracz.x) * 0.7)), przez: !!cieplo, swieci: !!cieplo, n: i ? '' : q.d < 900 || cieplo ? `${t.nazwa} ×${q.ile}` : '' }); } }
    for (const z of syg ? zlozaWokol(gracz.x, gracz.y, 1500 * syg.j) : [...stan.znane.values()]) l.push({ x: z.x, y: z.y, h: 1, r: 1.3, kol: bar(WALKA.KOLORY[z.kolor].kol), przez: !!syg, swieci: true, n: syg ? WALKA.KOLORY[z.kolor].nazwa : '' });
    l.push({ x: ladownik.x, y: ladownik.y, h: 2.6, wys: 9, r: 2.6, kol: '#a89c84', n: 'statek', rys: (g) => { g.scale(1 / 12, 1 / 12); rysProm(g, 0, 0); } }); l.sort((a, b) => odl(b, gracz) - odl(a, gracz));
    const ok = (d) => (dal ? `${d < 10000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km'}` : d < 300 ? 'blisko' : d < 2000 ? 'ok. ' + Math.round(d / 100) * 100 + ' m' : 'ok. ' + (d < 20000 ? Math.round(d / 1000) : Math.round(d / 10000) * 10) + ' km');
    HORYZONT.rysujLornetke(g, l, `×${razy()}   ${c ? ok(c.d) : 'niebo'}   ${c ? kierunekSwiata(c.x - gracz.x, c.y - gracz.y) : ''}`); return true;
  }
  function nakladki() { if (mapa.otwarta) return; if (!HORYZONT.lor.wl) HORYZONT.rysujPas(ctx, znaki()); if (stan.uderzenie > 0) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); const g = ctx.createRadialGradient(cv.width / 2, cv.height / 2, cv.height * 0.3, cv.width / 2, cv.height / 2, cv.width * 0.62); g.addColorStop(0, 'rgba(160,10,0,0)'); g.addColorStop(1, `rgba(160,10,0,${stan.uderzenie * 0.5})`); ctx.fillStyle = g; ctx.fillRect(0, 0, cv.width, cv.height); ctx.restore(); } }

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
  const kropka = (k) => (k ? `<i class="kr" style="--k:${bar(WALKA.KOLORY[k.kolor].kol)}"></i>` : '<i class="kr pusty"></i>');
  const opisKr = (k) => `${WALKA.KOLORY[k.kolor].nazwa} ${WALKA.JAKOSC[k.j]}`;
  function odswiez() {
    const p = stan.postac, e = el('mPlecak'); e.hidden = !stan.panel; if (!stan.panel) return; const w = stan.wybrany, kr = w?.typ === 'kr' ? p.krysztaly[w.i] : null, wz = w?.typ === 'wz' ? w.k : null;
    const gniazdo = (lista, gdzie, nr, i) => { const k = lista[i], dz = kr && WALKA.dziala(kr, gdzie); return `<button type="button" class="gn${kr && dz ? ' moze' : ''}" data-a="gn" data-g="${gdzie}" data-n="${nr}" data-i="${i}" ${kr ? (dz ? '' : 'disabled') : k ? '' : 'disabled'}>${kropka(k)}<span>${kr ? (dz || 'bez działania') : k ? `${opisKr(k)}: ${WALKA.dziala(k, gdzie)}` : 'wolne gniazdo'}</span></button>`; };
    const sprzet = (n, opis, lista, gdzie, nr) => `<div class="sp"><h4>${n}<small>${opis}</small></h4>${lista.map((_, i) => gniazdo(lista, gdzie, nr, i)).join('')}</div>`, op = p.bronie.map((b) => { const u = WALKA.uzbrojona(b); return `obrażenia ${u.obr + (u.zKrzepy ? p.cechy.krzepa : 0)}, kryt ${u.kryt}, co ${u.tempo.toFixed(1).replace('.', ',')} s`; });
    e.innerHTML = `<div class="gl"><h3>${p.imie}</h3><button type="button" data-a="plecak" aria-label="Zamknij">×</button></div>
      <p class="op">Próg ran ${prog()}, pancerz pochłania ${wyparowanie()}, rany krytyczne: ${p.krytyczne}. ${kr ? '<b>Wskaż gniazdo dla kryształu.</b>' : wz ? '<b>Wskaż miejsce na pancerzu.</b>' : 'Wybierz kryształ, potem gniazdo.'}</p>
      <div class="kol"><div><h5>Kryształy</h5><div class="torba">${p.krysztaly.map((k, i) => `<button type="button" data-a="kr" data-i="${i}" class="${w?.typ === 'kr' && w.i === i ? 'wyb' : ''}">${kropka(k)}<span>${opisKr(k)}</span></button>`).join('') || '<p class="op">Brak. Skanuj (R) i szukaj sygnatur.</p>'}</div>
      <h5>Zdobycze</h5><div class="torba">${Object.entries(WZMOCNIENIA).map(([k, [n, d, ile]]) => `<button type="button" data-a="wz" data-k="${k}" class="${wz === k ? 'wyb' : ''}" ${p[k] >= ile && przyPromie() ? '' : 'disabled'}><span>${n} × ${p[k]}<small>${ile > 1 ? 'dwie sztuki: ' : ''}${d}</small></span></button>`).join('')}</div>
      ${przyPromie() ? `<h5>Statek kuriera</h5><div class="torba"><button type="button" data-a="jedzenie" ${kr ? '' : 'disabled'}><span>Oddaj wybrany kryształ za racje<small>zostało racji: ${stan.jedzenie}</small></span></button></div>` : '<p class="op">Pancerz wzmocnisz na statku, przy stole warsztatowym.</p>'}</div>
      <div>${p.bronie.map((b, n) => sprzet(WALKA.BRONIE[b.typ].nazwa, op[n], b.krysztaly, 'bron', n)).join('')}${sprzet('Lornetka', `powiększenie ×${razy()}`, p.lornetka, 'lornetka', 0)}${sprzet('Skaner', 'zasięg 600 m', p.skaner, 'skaner', 0)}
      <div class="sp"><h4>Ciężkie ubranie<small>dwa miejsca na wzmocnienia</small></h4>${p.pancerz.map((k, i) => `<button type="button" class="gn${wz && !k ? ' moze' : ''}" data-a="pa" data-i="${i}" ${wz && !k ? '' : 'disabled'}><span>${k ? `${WZMOCNIENIA[k][0]}: ${WZMOCNIENIA[k][1]}` : 'wolne miejsce'}</span></button>`).join('')}</div></div></div>`;
  }
  const AKCJE = {
    plecak() { if (!zywy()) return; stan.panel = !stan.panel; stan.wybrany = null; gracz.cel = null; klawisze.clear(); odswiez(); },
    kr(d) { stan.wybrany = stan.wybrany?.typ === 'kr' && stan.wybrany.i === Number(d.i) ? null : { typ: 'kr', i: Number(d.i) }; odswiez(); },
    wz(d) { stan.wybrany = { typ: 'wz', k: d.k }; odswiez(); },
    gn(d) {                                                // wkłada wybrany kryształ (stary wraca do torby) albo wyjmuje
      const p = stan.postac, l = d.g === 'bron' ? p.bronie[d.n].krysztaly : p[d.g], i = Number(d.i), stary = l[i], w = stan.wybrany; if (w?.typ === 'kr') { const k = p.krysztaly[w.i]; if (!WALKA.dziala(k, d.g)) return; l[i] = k; p.krysztaly.splice(w.i, 1); dzwiek('krysztal'); } else l[i] = null;
      if (stary) p.krysztaly.push(stary); stan.wybrany = null; odswiez();
    },
    pa(d) { const p = stan.postac, k = stan.wybrany?.k, i = Number(d.i); if (!k || p.pancerz[i] || !przyPromie() || p[k] < WZMOCNIENIA[k][2]) return; p[k] -= WZMOCNIENIA[k][2]; p.pancerz[i] = k; stan.wybrany = null; odswiez(); },
    jedzenie() { const w = stan.wybrany, p = stan.postac; if (w?.typ !== 'kr' || !przyPromie()) return; const [k] = p.krysztaly.splice(w.i, 1); stan.jedzenie += k.j * 2; stan.wybrany = null; mow(`No, wreszcie. Racji jest teraz ${stan.jedzenie}.`); odswiez(); },
    nowa: nastepna, skan: skanuj, lecz, uzyj, mapa() { HORYZONT.lornetka(false); przelaczMape(); },
    bron(d) { stan.postac.wReku = Number(d.n); stan.strzalT = Math.max(stan.strzalT, 0.4); },
    lornetka() { if (!zywy() || mapa.otwarta) return; const wl = !HORYZONT.lor.wl; let az = stan.kat; if (wl && mysz) { const m = naSwiatW(mysz[2], mysz[3]); if (m && Math.hypot(m[0] - gracz.x, m[1] - gracz.y) > 2) az = Math.atan2(m[1] - gracz.y, m[0] - gracz.x); } if (wl && !wBezruchu()) gracz.cel = null; stan.dalT = 0; HORYZONT.lornetka(wl, az, razy()); },
  };
  const IKONY = { pistolet: 'M3 9h13l1-2h3v5h-8l-2 5H6l1-5H3z', noz: 'M4 20l5-5M8 12l4 4L21 5c-5 0-9 3-13 7z', skan: 'M12 12l5-7M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5', lornetka: 'M4 17a3.5 3.5 0 1 0 6 0l-1-10H6zM14 17a3.5 3.5 0 1 0 6 0L18 7h-3zM10 12h4', mapa: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14', lecz: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z', plecak: 'M6 9a6 6 0 0 1 12 0v11H6zM9 9h6M8 14h8v6H8z' };
  function budujUI() {
    const d = document.createElement('div'); d.id = 'misjaUI'; const p = (a, n, k, ik, dane = '') => `<button type="button" data-a="${a}" ${dane} id="mB_${ik}" title="${n} (${k})" aria-label="${n}"><svg viewBox="0 0 24 24"><path d="${IKONY[ik]}"/></svg><i>${k}</i></button>`;
    d.innerHTML = `<div id="mStan"><div class="im"><b id="mImie"></b><span id="mSkutki"></span></div><div class="zy"><div id="mZycie"></div><span id="mZycieT"></span></div><div class="od"><div id="mOddech"></div></div><div id="mBron"></div></div>
      <div id="mPasek">${p('bron', 'Pistolet', '1', 'pistolet', 'data-n="0"')}${p('bron', 'Wibronóż', '2', 'noz', 'data-n="1"')}${p('skan', 'Skaner', 'R', 'skan')}${p('lornetka', 'Lornetka', 'B', 'lornetka')}${p('mapa', 'Holomapa', 'M', 'mapa')}${p('lecz', 'Medpakiet', 'H', 'lecz')}${p('plecak', 'Ekwipunek', 'I', 'plecak')}</div>
      <button type="button" id="mUzyj" data-a="uzyj" hidden></button><div id="mLog" aria-live="polite"></div><div id="mKurier" hidden></div><div id="mPlecak" hidden></div><div id="mKoniec" hidden></div>`;
    document.body.append(d); d.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) { AKCJE[b.dataset.a]?.(b.dataset); b.blur(); } });
  }
  let uiT = 0;
  function uiKrok(dt) {
    if ((uiT -= dt) > 0) return; uiT = 0.1; const p = stan.postac, pr = prog(), r = Math.min(pr, p.rany), b = p.bronie[p.wReku], q = zywy() && !stan.akcja && !stan.panel && !HORYZONT.lor.wl && naWyciagniecie(), u = el('mUzyj');
    el('mImie').textContent = p.imie; el('mSkutki').textContent = [...Object.keys(p.skutki).map((k) => SKUTKI[k]), p.krytyczne ? `rany krytyczne: ${p.krytyczne}` : ''].filter(Boolean).join(', ');
    el('mZycie').style.width = `${(1 - r / pr) * 100}%`; el('mZycieT').textContent = `rany ${r} / ${pr}`; el('mOddech').style.width = `${stan.oddech * 100}%`; el('mBron').innerHTML = `${WALKA.BRONIE[b.typ].nazwa} ${b.krysztaly.map(kropka).join('')}`;
    u.hidden = !q || mapa.otwarta; if (q) u.textContent = `E: ${q.n}`; el('mB_pistolet').classList.toggle('akt', p.wReku === 0); el('mB_noz').classList.toggle('akt', p.wReku === 1); el('mB_lornetka').classList.toggle('akt', HORYZONT.lor.wl); el('mB_lecz').querySelector('i').textContent = `H ${p.medpakiety}`; el('misjaUI').classList.toggle('zmapa', mapa.otwarta);
    stan.najechany = mysz && !HORYZONT.lor.wl && !mapa.otwarta ? podKursorem(mysz[0], mysz[1]) : null; cv.style.cursor = stan.najechany ? 'crosshair' : 'default';
  }

  // ---------- Sterowanie: przejmuje klawisze i kliknięcia przed sceną ----------
  function podKursorem(x, y) { let n = null, dn = 1e9; for (const m of STWORZENIA.wszystkie()) { if (!m.ekran || m.al < 0.4) continue; const s = STWORZENIA.PX, d = Math.hypot((x - m.ekran[0]) / (m.gat.dl * 0.55 * s + 8), (y - m.ekran[1] + m.gat.wys * s * 0.6) / (m.gat.wys * 0.8 * s + 8)); if (d < 1 && d < dn) { dn = d; n = m; } } return n; }
  function naGrunt(e) { const m = naSwiatW(e.clientX, e.clientY); return m && [m[0], m[1]]; }
  function doskok() { if (!zywy() || stan.doskokT > 0 || stan.oddech < 0.25 || stan.postac.skutki.ogluszony) return; const [dx, dy] = kierunek(); const d = dx || dy ? [dx, dy] : [Math.cos(stan.kat), Math.sin(stan.kat)]; stan.doskok = { x: d[0], y: d[1], t: 0.28 }; stan.doskokT = 1.6; stan.oddech -= 0.25; stan.akcja = null; }
  function sterowanie() {
    const stop = (e) => { e.stopImmediatePropagation(); }, KL = { i: 'plecak', b: 'lornetka', h: 'lecz', e: 'uzyj', r: 'skan', m: 'mapa' };
    addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase(); au ||= new AudioContext(); if (e.ctrlKey || e.metaKey || e.altKey) return; if (k === ' ') e.preventDefault();
      if (k === 'escape') { stop(e); if (stan.panel) AKCJE.plecak(); else if (HORYZONT.lor.wl) HORYZONT.lornetka(false); else if (mapa.otwarta) mapa.otwarta = false; else { stan.cel = null; gracz.cel = null; } return; }
      if (stan.koniec) { stop(e); return; }
      if (mapa.otwarta && k !== 'm' && k !== 'r') return;      // w holomapie działają jej klawisze
      if (KL[k]) { stop(e); if (!e.repeat) AKCJE[KL[k]]({}); return; }
      if (k === '1' || k === '2') { stop(e); AKCJE.bron({ n: Number(k) - 1 }); return; }
      if (k === ' ') { stop(e); if (!e.repeat) doskok(); return; }
      if (/^[vzptf03-9]$/.test(k)) stop(e);                    // rozkazy oddziału, próbki i śmigacz nie należą do wyprawy
      if (/^[+=-]$/.test(k)) { stop(e); zoom(k === '-' ? 1 / 1.2 : 1.2); }
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { stan.podchodzi = false; if (HORYZONT.lor.wl && !e.repeat) HORYZONT.lornetka(false); }
    }, true);
    const zoom = (r) => { widok.tempo = 6; widok.cel = ogran(widok.cel * r, Q0 * 0.85, Q_MAX); };
    addEventListener('wheel', (e) => { if (mapa.otwarta || e.target !== cv) return; e.preventDefault(); stop(e); if (HORYZONT.lor.wl) return; zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { capture: true, passive: false });
    addEventListener('pointerdown', (e) => {
      au ||= new AudioContext(); if (e.target !== cv || mapa.otwarta) return; mysz = [e.clientX / Z, e.clientY / Z, e.clientX, e.clientY]; stop(e); if (!zywy()) return;
      if (stan.panel) { AKCJE.plecak(); return; }
      if (HORYZONT.lor.wl) { const c = HORYZONT.cel(); if (c && e.button === 0) { stan.punkt = { x: c.x, y: c.y }; zapis('Cel zaznaczony na horyzoncie i holomapie.'); } return; }
      const m = podKursorem(mysz[0], mysz[1]); if (m) { stan.cel = m; stan.akcja = null; stan.podchodzi = false; gracz.cel = null; return; }
      if (e.button !== 0) return; const g = naGrunt(e); if (g) { stan.cel = null; stan.podchodzi = false; gracz.cel = g; stan.trzyma = true; }
    }, true);
    addEventListener('pointermove', (e) => { if (stan.trzyma && e.target === cv) { const g = naGrunt(e); if (g) gracz.cel = g; } });
    addEventListener('pointerup', () => { stan.trzyma = false; }); addEventListener('pointercancel', () => { stan.trzyma = false; });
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
  function start(ziarno) {
    let m = null; for (let z = ziarno ?? (Math.random() * 4294967296) >>> 0, i = 0; i < 40 && !m; i++, z = (Math.random() * 4294967296) >>> 0) { przygotuj(z); if (ziarno === undefined && (P.miasto || P.rodzaj || P.preset.las < 4 || P.preset.gory < 3)) continue; m = ladowisko(); if (m && ziarno === undefined && ladowisko.ocena < 0.02 && i < 25) m = null; if (!m && ziarno !== undefined) { komunikat('Na tej planecie nie ma gdzie wylądować.'); ziarno = undefined; } }
    if (!m) return; document.body.classList.add('misja'); const [x, y] = ladowiskoPrzy(...m); kawalki.clear(); ladownik = { t: 'm', m: rysProm, x, y, h: wysokosc(x, y), rozm: 1, z: 0 };
    Object.assign(gracz, { x: x + 8, y: y + 11, cel: null, jazda: false, maSmig: false }); Object.assign(smig, { x, y, vx: 0, vy: 0, zaplon: false }); px = gracz.x; py = gracz.y; kamera.x = gracz.x; kamera.y = gracz.y; zolnierze.length = 0; desant.aktywny = false; dowodzenie = false; odReset(); od.sx = x; od.sy = y; mapaReset(x, y);
    orbita.aktywna = false; orbita.wiersz = 1e9; orbitaUI(); Object.assign(widok, { q: Q0 * 1.15, cel: Q0 * 1.15, sledz: true, tempo: 6 });
    if (!zegar.cykl) zegar.przes += ((0.34 - fazaDnia(x)) % 1 + 1) % 1 * P.doba * 60;      // demo zaczyna się rano
    const kier = hash(SP + 761, 0, 0) / 4294967296 * 6.283; for (let k = 0; k < 60 && !pierwsze; k++) { const a = kier + k * 2.4, d = 170 + (k * 37) % 90, zx = x + Math.cos(a) * d, zy = y + Math.sin(a) * d; if (suche(zx, zy) && suche((x + zx) / 2, (y + zy) / 2)) pierwsze = { kl: 'pierwsze', x: zx, y: zy, h: wysokosc(zx, zy), kolor: jedenZ(['czerwony', 'zielony', 'zolty', 'fioletowy']), j: 1, ile: 3 }; }
    STWORZENIA.D.swiat = swiat; STWORZENIA.D.los = los; if (pierwsze) for (let k = 0; k < 24; k++) { const a = k * 2.4, d = 13 + k * 0.5, gx = pierwsze.x + Math.cos(a) * d, gy = pierwsze.y + Math.sin(a) * d; if (suche(gx, gy)) { STWORZENIA.D.dodatkowe.push({ klucz: 'straz', kl: 'drapieznik', x: gx, y: gy, ile: 3, straznik: true }); break; } }
    HORYZONT.zeruj(); budujUI(); nowaPostac(false); sterowanie(); mow(`Jesteśmy na ${P.nazwa}. Kryształy są wszędzie, tak mówi skaner. Wciśnij R i ruszaj, zanim zjem ostatnie racje.`);
    zapis('Klik: idź, klik na stworzeniu: atakuj. Spacja: odskok. Shift: bieg. E: użyj.');
  }
  const jedenZ = (l) => l[hash(S + 762, 0, 0) % l.length];
  return { stan, start, ladowisko, krok, predkosc, doListy, alfa, mgla, nakladki, naMapie, lornetkaObraz, swiat, zlozaWokol, AKCJE };
})();
