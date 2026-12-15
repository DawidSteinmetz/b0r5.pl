'use strict';
// Sprzęt wypraw (narzedzia/misje/PROJEKT.md 7, 14 i 15): spis, magazynki, waga plecaka, szafki na statku. Każda sztuka to osobny przedmiot
// { r: numer, t: typ, e: energia (zostało strzałów), k: kryształy w gniazdach, mag: magazynek w środku, s: 1 = ładuje się w stojaku }.
// Te same liczby ma serwer (api/wyprawy.php, WYPRAWY_RZECZY). Każda zmiana idzie też do ZAPIS jako zdarzenie; w demo ZAPIS tylko je pomija.
globalThis.SPRZET = (() => {
  const RZECZY = {
    pistolet_blastech: { nazwa: 'Pistolet BlasTech', waga: 1, sloty: 2, mag: 'mag_pistolet_blastech', rodzaj: 'bron' }, pistolet_sorosuub: { nazwa: 'Pistolet SoroSuub', waga: 1, sloty: 2, mag: 'mag_pistolet_sorosuub', rodzaj: 'bron' },
    karabin_blastech: { nazwa: 'Karabin BlasTech', waga: 3.5, sloty: 3, mag: 'mag_karabin_blastech', rodzaj: 'bron' }, wibronoz: { nazwa: 'Wibronóż', waga: 0.5, sloty: 1, rodzaj: 'bron' },
    lornetka: { nazwa: 'Lornetka', waga: 1, sloty: 1, mag: 'mag_pistolet', rodzaj: 'lornetka' }, skaner: { nazwa: 'Skaner', waga: 1, sloty: 1, mag: 'mag_pistolet', rodzaj: 'skaner' },
    wydobywak: { nazwa: 'Narzędzie do wydobycia', waga: 2.5, sloty: 1, mag: 'mag_pistolet', rodzaj: 'wydobywak' }, ladowarka_sloneczna: { nazwa: 'Ładowarka słoneczna', waga: 2, sloty: 0, mag: 'mag_', rodzaj: 'ladowarka' },
    modul_danych: { nazwa: 'Moduł przesyłu danych', waga: 0.3, sloty: 0, rodzaj: 'dane' },
    mag_pistolet_blastech: { nazwa: 'Magazynek pistoletowy BlasTech', waga: 0.2, poj: 20, h: 1 }, mag_pistolet_sorosuub: { nazwa: 'Magazynek pistoletowy SoroSuub', waga: 0.2, poj: 16, h: 1 }, mag_karabin_blastech: { nazwa: 'Magazynek karabinowy BlasTech', waga: 0.5, poj: 30, h: 2 },
    ...UBIOR.RZECZY,                                        // części ubioru: ubior.js
  };
  const SZAFKI = [['pistolet_blastech', 6, 3], ['pistolet_sorosuub', 6, 3], ['karabin_blastech', 2, 2], ['wibronoz', 12, 0], ['lornetka', 4, 0], ['skaner', 12, 0], ['wydobywak', 2, 0], ['ladowarka_sloneczna', 1, 0], ['modul_danych', 6, 0]];
  const WAGI = { krysztal: 0.3, skoraD: 1.5, skoraR: 1.5, plyty: 1, medpakiety: 0.5 }, STOJAK = 6, LEKKO = 15, SLONCE_H = 4;
  const opis = (q) => RZECZY[q.t], czyMag = (q) => !!opis(q).poj;

  // ---------- Pytania o ekwipunek jednej osoby p ----------
  const bronie = (p) => p.rzeczy.filter((q) => opis(q).rodzaj === 'bron');
  // Broń w ręku i przy pasie (PROJEKT.md 21d): p.uchwyt = { reka, pas, bylo } numery rzeczy, 0 = pusto. Na pasie wisi tylko pistolet albo nóż,
  // karabin wraca do plecaka, gdy ręka bierze broń z pasa (bylo: ten karabin, klawisz 1 oddaje go do ręki). Pozostała broń leży w plecaku.
  const naPas = (q) => !!q && (q.t.startsWith('pistolet') || q.t === 'wibronoz');
  function uchwyt(p) {
    const l = bronie(p), u = p.uchwyt && !Array.isArray(p.uchwyt) ? p.uchwyt : (p.uchwyt = {}), jest = (r) => (r && l.find((q) => q.r === r)) || null;
    if (u.reka === undefined) u.reka = (l.find((q) => q.t !== 'wibronoz') || l[0])?.r || 0;
    if (u.pas === undefined) u.pas = l.find((q) => q.r !== u.reka && naPas(q))?.r || 0;
    const reka = jest(u.reka), pas = jest(u.pas) !== reka && naPas(jest(u.pas)) ? jest(u.pas) : null; return { reka, pas, bylo: jest(u.bylo) };
  }
  const wDloni = (p, q) => { const u = uchwyt(p); return q === u.reka || q === u.pas; };
  function zapiszUchwyt(p) { GOSPODARZ.zdarzenie('uchwyt', { reka: p.uchwyt.reka || 0, pas: p.uchwyt.pas || 0, bylo: p.uchwyt.bylo || 0 }); }
  function chwyc(p, gdzie, q) {                           // gdzie: reka albo pas; q: broń albo null (wraca do plecaka). Zajęte miejsce zamienia się z drugim
    const u = uchwyt(p), inne = gdzie === 'reka' ? 'pas' : 'reka'; if (gdzie === 'pas' && q && !naPas(q)) return false;
    if (q && (u[inne] === q)) p.uchwyt[inne] = u[gdzie] && (inne === 'reka' || naPas(u[gdzie])) ? u[gdzie].r : 0;
    p.uchwyt[gdzie] = q ? q.r : 0; p.uchwyt.bylo = 0; zapiszUchwyt(p); return true;
  }
  function zamien(p, n) {                                 // klawisz 1: broń „do ręki” (karabin z plecaka, jeśli go odłożyłeś), 2: broń z pasa do ręki
    const u = uchwyt(p), U = p.uchwyt;
    if (n === 0) { if (!u.bylo || u.bylo === u.reka) return false; U.pas = u.reka && naPas(u.reka) ? u.reka.r : u.pas?.r || 0; U.reka = u.bylo.r; U.bylo = 0; }
    else { if (!u.pas) return false; U.bylo = u.reka && !naPas(u.reka) ? u.reka.r : 0; U.reka = u.pas.r; U.pas = u.reka && naPas(u.reka) ? u.reka.r : 0; }
    zapiszUchwyt(p); return true;
  }
  // Plecak można zdjąć: p.zdjety = 'statek' (leży w szafie, osobno od rzeczy statku) albo [x, y] na ziemi. Wtedy nie ciąży, ale to, co w nim, jest pod ręką tylko obok.
  const przyPlecaku = (p) => !p.zdjety || (p.zdjety === 'statek' ? GOSPODARZ.wBazie() : Math.hypot(p.zdjety[0] - GOSPODARZ.gdzie()[0], p.zdjety[1] - GOSPODARZ.gdzie()[1]) < 3);
  const wPlecaku = (p, q) => !UBIOR.naSobie(p, q) && !wDloni(p, q);
  const podReka = (p) => (przyPlecaku(p) ? p.rzeczy : p.rzeczy.filter((q) => !wPlecaku(p, q)));
  const rodzaj = (p, n) => podReka(p).find((q) => opis(q).rodzaj === n) || null;
  // Miejsce w plecaku: zbroja zajmuje cztery pola, bo nie da się jej zwinąć, reszta po jednym. Kryształy mają osobną sakwę, skóry i płyty leżą stosami.
  const POLA = 30, pola = (q) => (UBIOR.zbroja(q) ? 4 : 1);
  const zajete = (p) => p.rzeczy.reduce((s, q) => s + (wPlecaku(p, q) ? pola(q) : 0), 0) + ['skoraD', 'skoraR', 'plyty'].filter((k) => p[k]).length;
  const pasuje = (urz, m) => czyMag(m) && !!opis(urz).mag && m.t.startsWith(opis(urz).mag);
  const wagaRzeczy = (q) => opis(q).waga + (q.mag ? opis(q.mag).waga : 0);
  const waga = (p) => { const z = p.zdjety ? 0 : 1; return p.rzeczy.reduce((s, q) => s + wagaRzeczy(q) * (UBIOR.naSobie(p, q) ? 0.5 : wDloni(p, q) ? 1 : z), 0)      /* to, co na ciele, ciąży o połowę mniej; zdjęty plecak wcale */ + z * ['skoraD', 'skoraR', 'plyty'].reduce((s, k) => s + p[k] * WAGI[k], 0) + p.krysztaly.length * WAGI.krysztal + p.medpakiety * WAGI.medpakiety; };      // kryształy w sakwie i medpakiety przy pasie
  const plecak = (p) => { if (p.zdjety) return 0; const w = waga(p) - Math.max(0, ...bronie(p).map(wagaRzeczy)) - p.rzeczy.reduce((s, q) => s + (UBIOR.naSobie(p, q) ? wagaRzeczy(q) * 0.5 : 0), 0), s = (p.skoraD || 0) + (p.skoraR || 0); return w > 10 || s > 2 ? 3 : w > 3 || s ? 2 : 1; };      // rozmiar plecaka na modelu: ładunek bez broni w ręku i skóry, bo zajmują najwięcej miejsca
  // Skóry widoczne na plecaku: najwyżej sześć rolek, na przemian drapieżnik i roślinożerca, póki są.
  const rolki = (p) => { let d = p.skoraD || 0, r = p.skoraR || 0, s = ''; while (s.length < 6 && d + r > 0) s += d > 0 && (r <= 0 || s.length % 2 === 0) ? (d--, 'D') : (r--, 'R'); return s; };
  const udzwig = (p) => 35 + 3 * (p.cechy.krzepa - 2);
  const tempo = (p) => 1 - 0.45 * Math.max(0, Math.min(1, (waga(p) - LEKKO) / (udzwig(p) - LEKKO)));      // do 15 kg bez skutków
  const energia = (m) => (m.s ? Math.min(opis(m).poj, m.e + opis(m).poj * (Date.now() - m.od) / 3.6e6 / opis(m).h) : m.e);      // w stojaku rośnie
  // Kryształ działa tylko w urządzeniu z energią. Wibronóż i broń bez magazynka nie mają tego warunku.
  const zasilone = (q) => !!q.mag && q.mag.e >= 1;
  const krysztal = (p, n, kolor) => { const q = rodzaj(p, n); return (q && zasilone(q) && q.k.find((k) => k && k.kolor === kolor)) || null; };
  const zuzycie = (q) => (1 + (q.k || []).reduce((s, k) => s + (k && k.kolor !== 'indygo' ? k.j / 3 : 0), 0)) * Math.max(0.4, 1 - (q.k || []).reduce((s, k) => s + (k?.kolor === 'indygo' ? k.j * 0.15 : 0), 0));      // kryształy szybciej opróżniają magazynek, indygo wolniej
  const stopien = (m) => (m ? Math.ceil(energia(m) / opis(m).poj * 4 - 0.02) : 0);      // pasek w czterech stopniach, bez liczby
  function zapas(p, urz) {                                // najpełniejszy pasujący magazynek z plecaka, lepszy niż ten w środku
    const l = podReka(p).filter((m) => pasuje(urz, m) && m.e >= 1).sort((a, b) => b.e - a.e); return l.length && (!urz.mag || l[0].e > urz.mag.e + 0.5) ? l[0] : null;
  }

  // ---------- Zmiany ----------
  function zuzyj(q, ile) { if (!q.mag || q.mag.e < 1) return false; q.mag.e = Math.max(0, q.mag.e - ile); GOSPODARZ.energia(q.mag); return true; }
  const wyjmij = (l, q) => { const i = l.indexOf(q); if (i >= 0) l.splice(i, 1); return i >= 0; };
  function magazynek(p, urz, m, naZiemie) {                // m: nowy magazynek albo null. Stary wraca do plecaka albo zostaje na ziemi
    const stary = urz.mag; if (m && !wyjmij(p.rzeczy, m)) return; urz.mag = m || undefined;
    if (stary) { if (naZiemie) { Object.assign(stary, { mx: GOSPODARZ.gdzie()[0], my: GOSPODARZ.gdzie()[1] }); GOSPODARZ.magazyn().ziemia.push(stary); } else p.rzeczy.push(stary); }
    GOSPODARZ.zdarzenie('magazynek', { r: urz.r, m: m ? m.r : 0, z: stary && naZiemie ? 1 : 0, x: GOSPODARZ.gdzie()[0], y: GOSPODARZ.gdzie()[1] });
  }
  const zmiesci = (p, q) => waga(p) + wagaRzeczy(q) <= udzwig(p) + 0.001 && zajete(p) + pola(q) <= POLA;
  function wez(p, q, skad) {                              // skad: lista, w której rzecz leży (szafki, ziemia, sprzęt zmarłej osoby)
    if (p.zdjety || !zmiesci(p, q) || !wyjmij(skad, q)) return false; if (q.s) { q.e = energia(q); delete q.s; } delete q.mx; delete q.my; p.rzeczy.push(q); delete q.sz; delete q.p; delete q.o; GOSPODARZ.zdarzenie('wez', { r: q.r, ...(Object.keys(globalThis.SZAFKI?.kody || {}).length ? { kod: { ...globalThis.SZAFKI.kody } } : {}), x: GOSPODARZ.gdzie()[0], y: GOSPODARZ.gdzie()[1] }); return true;
  }
  function odloz(p, q, gdzie) { if (UBIOR.naSobie(p, q) && UBIOR.zbroja(q) && !GOSPODARZ.wBazie()) return false; UBIOR.zdejmijZ(p, q); if (wDloni(p, q)) chwyc(p, uchwyt(p).reka === q ? 'reka' : 'pas', null);                           // gdzie: szafka, stojak albo ziemia
    const s = GOSPODARZ.magazyn(); if (gdzie === 'stojak' && (!czyMag(q) || s.szafki.filter((m) => m.s).length >= STOJAK)) return false; if (!wyjmij(p.rzeczy, q)) return false;
    if (gdzie === 'szafka') globalThis.SZAFKI?.odlozone(q);      // wyprawy: przeglądarka kładzie ją na kratce otwartej szafki
    if (gdzie === 'ziemia') { Object.assign(q, { mx: GOSPODARZ.gdzie()[0], my: GOSPODARZ.gdzie()[1] }); s.ziemia.push(q); } else { if (gdzie === 'stojak') Object.assign(q, { s: 1, od: Date.now() }); s.szafki.push(q); }
    GOSPODARZ.zdarzenie('odloz', { r: q.r, gdzie, x: GOSPODARZ.gdzie()[0], y: GOSPODARZ.gdzie()[1] }); return true;
  }
  function osadz(p, q, i, nr) {                           // nr: kryształ z torby albo −1 (samo wyjęcie). Stary wraca do torby
    const stary = q.k[i], k = nr >= 0 ? p.krysztaly.splice(nr, 1)[0] : 0; if (stary) p.krysztaly.push(stary); q.k[i] = k || 0; GOSPODARZ.zdarzenie('osadz', { r: q.r, i, kr: k ? { kolor: k.kolor, j: k.j } : 0 });
  }
  // Wymiana magazynka jednym kliknięciem. Na statku bierze najpełniejszy z plecaka, szafek i stojaka, a stary kładzie na stojak; w terenie stary
  // trafia do ładowarki słonecznej, jeśli jest przy postaci i ma wolne miejsce. Zwraca zdanie dla gracza.
  const niepelny = (m) => energia(m) < opis(m).poj - 0.5, wolnyStojak = () => GOSPODARZ.magazyn().szafki.filter((m) => m.s).length < STOJAK;
  function najlepszy(p, urz) {
    const l = [...podReka(p), ...(GOSPODARZ.wBazie() ? GOSPODARZ.magazyn().szafki.filter((q) => globalThis.SZAFKI?.dostepna(q) ?? true) : [])].filter((m) => pasuje(urz, m) && energia(m) >= 1).sort((a, b) => energia(b) - energia(a) || p.rzeczy.includes(b) - p.rzeczy.includes(a)); return l.length && (!urz.mag || energia(l[0]) > urz.mag.e + 0.5) ? l[0] : null;
  }
  function doLadowarki(p, m) { const q = rodzaj(p, 'ladowarka'); if (!q || q === m || !niepelny(m) || (q.mag && niepelny(q.mag))) return false; magazynek(p, q, m); return true; }
  function odlozStary(p, m) {
    if (!m || !niepelny(m)) return ''; if (GOSPODARZ.wBazie()) return wolnyStojak() && odloz(p, m, 'stojak') ? 'Stary ładuje się na stojaku.' : 'Stojak jest pełny, stary wrócił do plecaka.'; return doLadowarki(p, m) ? 'Stary ładuje się w ładowarce słonecznej.' : 'Stary wrócił do plecaka.';
  }
  function wymien(p, urz) {
    const m = najlepszy(p, urz), stary = urz.mag; if (!m) return ''; const obcy = !p.rzeczy.includes(m); if (obcy && !zmiesci(p, m)) return 'Nie uniesiesz więcej.'; if (obcy) wez(p, m, GOSPODARZ.magazyn().szafki); magazynek(p, urz, m); return `Pełniejszy magazynek w środku. ${odlozStary(p, stary)}`.trim();
  }
  // Wszystko naraz: urządzenia dostają najpełniejsze magazynki, a zużyte z plecaka zamieniają się na pełne z szafek.
  function naladujWszystko(p) {
    let n = 0; for (const q of p.rzeczy.filter((w) => opis(w).mag && opis(w).rodzaj !== 'ladowarka')) if ((!q.mag || niepelny(q.mag)) && najlepszy(p, q)) { wymien(p, q); n++; }
    for (const m of p.rzeczy.filter((w) => czyMag(w) && niepelny(w))) { if (!wolnyStojak()) break; const nowy = GOSPODARZ.magazyn().szafki.find((w) => w.t === m.t && !niepelny(w) && (globalThis.SZAFKI?.dostepna(w) ?? true)); if (!odloz(p, m, 'stojak')) break; if (nowy) wez(p, nowy, GOSPODARZ.magazyn().szafki); n++; } return n;
  }
  // Schowek statku na łupy: skóry, płyty i kryształy, wspólny dla całej wyprawy. ile > 0 odkłada, ile < 0 bierze; kr: { kolor, j }.
  const taki = (a, b) => a.kolor === b.kolor && a.j === b.j;
  function schowek(p, k, ile, kr) {
    const s = GOSPODARZ.magazyn().schowek; if (!s || !GOSPODARZ.wBazie() || !ile) return false;
    if (k === 'krysztal') { const [z, d] = ile > 0 ? [p.krysztaly, s.krysztaly] : [s.krysztaly, p.krysztaly], i = z.findIndex((q) => taki(q, kr)); if (i < 0 || (ile < 0 && waga(p) + WAGI.krysztal > udzwig(p) + 0.001)) return false; d.push(...z.splice(i, 1)); ile = Math.sign(ile); }
    else { if (ile > 0) ile = Math.min(ile, p[k]); else ile = -Math.min(-ile, s[k], Math.floor((udzwig(p) - waga(p) + 0.001) / WAGI[k])); if (!ile) return false; p[k] -= ile; s[k] += ile; }
    GOSPODARZ.zdarzenie('schowek', { k, n: ile, ...(kr ? { kr: { kolor: kr.kolor, j: kr.j } } : {}), x: GOSPODARZ.gdzie()[0], y: GOSPODARZ.gdzie()[1] }); return true;
  }
  const materialu = (p, k) => p[k] + (GOSPODARZ.wBazie() && GOSPODARZ.magazyn().schowek ? GOSPODARZ.magazyn().schowek[k] : 0);      // na stole warsztatowym liczy się też schowek
  function zuzyjMaterial(p, k, ile) { const moje = Math.min(p[k], ile); p[k] -= moje; if (ile > moje) GOSPODARZ.magazyn().schowek[k] -= ile - moje; }
  // Wszystko z plecaka na statek naraz: rzeczy do szafek, kryształy do sejfu, skóry i płyty do ładowni. Zostaje to, co na sobie i w dłoni. Zwraca, ile przeniosło.
  function naStatek(p) {
    if (!GOSPODARZ.wBazie() || !przyPlecaku(p)) return 0; let n = 0;
    for (const q of p.rzeczy.filter((w) => wPlecaku(p, w))) if (odloz(p, q, 'szafka')) n++;
    if (GOSPODARZ.magazyn().schowek) { for (const k of ['skoraD', 'skoraR', 'plyty']) if (p[k] && schowek(p, k, p[k])) n++; while (p.krysztaly.length && schowek(p, 'krysztal', 1, p.krysztaly[0])) n++; }
    return n;
  }
  function zdejmijPlecak(p, tak) {                        // tak: zdjąć; false: założyć (trzeba stać obok)
    if (tak) { if (p.zdjety) return false; p.zdjety = GOSPODARZ.wBazie() ? 'statek' : [GOSPODARZ.gdzie()[0], GOSPODARZ.gdzie()[1]]; } else { if (!p.zdjety || !przyPlecaku(p) || (waga({ ...p, zdjety: undefined }) > udzwig(p) + 0.001)) return false; delete p.zdjety; }
    GOSPODARZ.zdarzenie('plecak', { z: tak ? 1 : 0, x: GOSPODARZ.gdzie()[0], y: GOSPODARZ.gdzie()[1] }); return true;
  }
  // Podstawowy zestaw dla osoby, która wchodzi do gry: jak wyprawa_wydaj() na serwerze, więc tylko w demo.
  function wydaj(p) {
    const s = GOSPODARZ.magazyn(), daj = (f) => { const q = s.szafki.find((w) => !w.s && f(w)); if (q) { wyjmij(s.szafki, q); p.rzeczy.push(q); } return q; };
    const b = daj((w) => w.t.startsWith('pistolet')); if (b) daj((w) => w.t === opis(b).mag); daj((w) => w.t === 'wibronoz'); if (s.medpakiety > 0) { s.medpakiety--; p.medpakiety++; }
  }
  function szafkiDemo() {
    let r = 0; const nowa = (t) => ({ r: ++r, t, ...(opis({ t }).sloty ? { k: Array(opis({ t }).sloty).fill(0) } : {}), ...(opis({ t }).poj ? { e: opis({ t }).poj } : {}) }), w = [];
    for (const [t, sztuk, mag] of SZAFKI) for (let i = 0; i < sztuk; i++) { const q = nowa(t); w.push(q); for (let m = 0; m < mag; m++) { const n = nowa(opis(q).mag); if (m) w.push(n); else q.mag = n; } } w.push(...UBIOR.szafki(nowa)); return w;
  }
  // Ładowarka słoneczna pracuje w dzień pod gołym niebem, z magazynkiem w środku.
  function ladujSloncem(p, dt, slonce) { const q = rodzaj(p, 'ladowarka'); if (!q?.mag || slonce <= 0) return; const m = q.mag, n = Math.min(opis(m).poj, m.e + opis(m).poj * slonce * dt / 3600 / SLONCE_H); if (Math.floor(n) !== Math.floor(m.e)) GOSPODARZ.energia(m); m.e = n; }

  return { RZECZY, WAGI, STOJAK, LEKKO, POLA, opis, czyMag, rodzaj, bronie, naPas, uchwyt, wDloni, chwyc, zamien, przyPlecaku, wPlecaku, podReka, pola, zajete, naStatek, zdejmijPlecak, pasuje, plecak, rolki, waga, wagaRzeczy, udzwig, tempo, energia, zasilone, krysztal, zuzycie, stopien, zapas, zuzyj, magazynek, zmiesci, wez, odloz, osadz, wydaj, szafkiDemo, ladujSloncem, najlepszy, doLadowarki, wymien, naladujWszystko, schowek, materialu, zuzyjMaterial };
})();
