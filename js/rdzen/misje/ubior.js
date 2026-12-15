'use strict';
// Ubiór na wyprawie (narzedzia/misje/PROJEKT.md 21): jedenaście miejsc na ciele i zestawy. Część ubioru to zwykła rzecz z szafki (typ „zestaw_miejsce”),
// a p.stroj mówi, która jest założona: { miejsce: numer rzeczy, wlasny: 1 gdy gracz woli widzieć swój strój }. Wygląd robi js/rdzen/plynne.js (ubior).
// Te same liczby ma serwer (api/wyprawy.php, WYPRAWY_UBIOR). Zmiany: zdarzenia „ubierz”, „zdejmij” i „wlasny”.
globalThis.UBIOR = (() => {
  const MIEJSCA = { glowa: ['Hełm', 0.12], gora: ['Napierśnik', 0.3], pas: ['Pas', 0.05], spodnie: ['Spodnie', 0.08], buty: ['Buty', 0.07], kolana: ['Nakolanniki', 0.05], barki: ['Naramienniki', 0.08], ramiona: ['Naręczaki', 0.06], przedramie: ['Karwasze', 0.06], uda: ['Nabiodrki', 0.08], golenie: ['Nagolenniki', 0.05] };      // [nazwa, udział w wadze i ochronie]
  const ZESTAWY = {
    zwiad: { nazwa: 'Zwiadowca', czyj: 'zwiadowcy', kg: 5, ochrona: 1, ile: 4, kolor: '#c9a06a', opis: 'Skóra i płótno. Lekki, do długiego marszu.', premia: 'Idziesz o 8% szybciej', inne: { glowa: 'Kaptur z maską', gora: 'Kamizelka', pas: 'Pas z kocem' } },
    kompozyt: { nazwa: 'Piechur', czyj: 'piechura', kg: 16, ochrona: 3, ile: 2, kolor: '#b9c8d4', opis: 'Płyty z kompozytu. Ciężki, do walki.', premia: 'Trudniej cię trafić', inne: {} },
    lowca: { nazwa: 'Łowca', czyj: 'łowcy', kg: 10, ochrona: 2, ile: 2, kolor: '#ece0c0', opis: 'Futro i kość. Zwierzęta biorą cię za swojego.', premia: 'Zwierzęta zauważają cię później', inne: { glowa: 'Maska z czaszki', gora: 'Kaftan', barki: 'Naramienniki z kolcami' } },
  };
  const RZECZY = {}; for (const [z, o] of Object.entries(ZESTAWY)) for (const [m, [n, u]] of Object.entries(MIEJSCA)) RZECZY[`${z}_${m}`] = { nazwa: `${o.inne[m] || n} ${o.czyj}`, waga: Math.round(o.kg * u * 10 + 1e-6) / 10, rodzaj: 'ubranie', miejsce: m, miejsca: [m], zestaw: z, kat: 'zbroja' };
  // Części munduru ISB: jedna rzecz może zająć kilka miejsc naraz. Dostaje je postać w białym mundurze (serwer: WYPRAWY_OSOBNE, wyprawa_przydzial). znak: co rysuje model.
  const OSOBNE = {
    isb_napiersnik: { nazwa: 'Napierśnik ISB', waga: 5, ochrona: 2, miejsca: ['gora', 'barki', 'ramiona', 'przedramie'], znak: 'napiersnik', mundur: 1, kat: 'zbroja', opis: 'Zbroja taktyczna na mundur: płyty na pierś i plecy, naramienniki i karwasze.' },
    isb_czapka: { nazwa: 'Czapka oficerska ISB', waga: 0.2, ochrona: 0, miejsca: ['glowa'], znak: 'czapka', kat: 'ubior', opis: 'Czarna, z daszkiem i srebrnym krążkiem.' },
  };
  for (const [t, o] of Object.entries(OSOBNE)) RZECZY[t] = { ...o, rodzaj: 'ubranie', miejsce: o.miejsca[0], zestaw: 'isb', osobna: true };
  const pasuje = (p, q) => !opis(q)?.mundur || maIsb(p);      // napierśnik leży tylko na mundurze
  const ISB = { nazwa: 'Mundur ISB', kolor: '#e9edf2', opis: 'Mundur galowy z rangą kapitana, zbroja taktyczna i czapka.' }, rod = (z) => ZESTAWY[z] || ISB;
  // Własne ubranie postaci, które ma nazwy na miejscach ciała: [nazwa, dopiski]. Leży pod spodem, nie da się go zdjąć ani zgubić.
  const MUNDUR = { gora: ['Mundur galowy ISB', [['Ranga', 'kapitan']]], pas: ['Pas taktyczny ISB', []] }, OFICERKI = ['Oficerki ISB', [['Zajmują', 'buty i golenie']]], DOL = { spodnie: ['Bryczesy galowe ISB', []], buty: OFICERKI, golenie: OFICERKI };
  const SWOJE = { gora: ['Twoje ubranie', []], pas: ['Twój pas', []], spodnie: ['Twoje spodnie', []], buty: ['Twoje buty', []] };      // każdy inny strój z kreatora
  const bialy = (n) => /^mundur_bialy(_pancerz)?_(gora|dol)$/.test(n || ''), maIsb = (p) => bialy(p.wyglad?.gora) && !p.wyglad.caly;
  const wlasne = (p) => ({ ...SWOJE, ...(p.wyglad?.caly ? {} : { ...(bialy(p.wyglad?.gora) ? MUNDUR : {}), ...(bialy(p.wyglad?.dol) ? DOL : {}) }) });
  const opis = (q) => RZECZY[q.t] || null;
  // Zbroja (części zestawów, napierśnik) nie zwija się: zajmuje dużo miejsca w plecaku, zakłada się ją i zdejmuje tylko na statku i tam wisi.
  // Ubiór (czapka, mundur) da się zwinąć, zmienić wszędzie i domyślnie też czeka w szafie na statku.
  const zbroja = (q) => opis(q)?.kat === 'zbroja';
  // Ulepszenia zbroi w warsztacie (PROJEKT.md 21e): każde miejsce, którego część dotyka, a miejsca parzyste osobno z lewej i z prawej.
  // q.u = { 'barki:l': 'plyty', gora: 'skoraD' }. Jedna sztuka materiału na miejsce, na stałe. Działa, gdy część jest na sobie.
  const PARZYSTE = ['barki', 'ramiona', 'przedramie', 'uda', 'kolana', 'golenie', 'buty'], SILA = { skoraD: 4, skoraR: 8, plyty: 3 };
  const sloty = (q) => (opis(q)?.miejsca || []).flatMap((m) => (PARZYSTE.includes(m) ? [`${m}:l`, `${m}:p`] : [m]));
  const udzial = (s) => { const [m, b] = s.split(':'); return MIEJSCA[m][1] * (b ? 0.5 : 1); };
  function wzm(p) {                                       // { skoraD: pochłanianie, skoraR: zdrowie, plyty: trudniej trafić } z ulepszeń zbroi na sobie
    const w = { skoraD: 0, skoraR: 0, plyty: 0 }; for (const q of new Set(Object.keys(MIEJSCA).map((m) => nosi(p, m)).filter(Boolean))) for (const [s, k] of Object.entries(q.u || {})) if (SILA[k] && MIEJSCA[s.split(':')[0]]) w[k] += udzial(s) * SILA[k];
    for (const k of Object.keys(w)) w[k] = Math.floor(w[k] + 1e-6); return w;
  }
  const nosi = (p, m) => { const r = p.stroj?.[m]; return (r && p.rzeczy.find((q) => q.r === r && opis(q)?.miejsca.includes(m))) || null; };
  const naSobie = (p, q) => { const o = opis(q); return !!o && p.stroj?.[o.miejsce] === q.r; };
  const czesci = (p) => Object.fromEntries(Object.keys(MIEJSCA).map((m) => [m, nosi(p, m)]).filter((q) => q[1] && !opis(q[1]).osobna).map(([m, q]) => [m, opis(q).zestaw]));
  const osobne = (p) => p.rzeczy.filter((q) => opis(q)?.osobna && naSobie(p, q));
  const wyglad = (p) => { if (!p.rzeczy || !p.stroj || p.stroj.wlasny) return null; const c = czesci(p); for (const q of osobne(p)) c[opis(q).znak] = 'isb'; return Object.keys(c).length ? c : null; };      // do modelu
  const pelny = (z) => z === 'isb' ? { napiersnik: 'isb', czapka: 'isb' } : Object.fromEntries(Object.keys(MIEJSCA).map((m) => [m, z]));
  // Napierśnik jest w modelu osobną górą munduru, więc wybór stroju zależy od tego, co jest na sobie.
  const strojDla = (stroj, u) => { const [g, d] = stroj.split('+'); if (!d) return stroj; return `${u?.napiersnik && bialy(g) ? 'mundur_bialy_pancerz_gora' : g.replace('_bialy_pancerz_', '_bialy_')}+${d}`; };
  const ochrona = (p) => Math.floor(Object.entries(czesci(p)).reduce((s, [m, z]) => s + ZESTAWY[z].ochrona * MIEJSCA[m][1], 0) + 0.005) + osobne(p).reduce((s, q) => s + opis(q).ochrona, 0);
  const ile = (p, z) => z === 'isb' ? new Set([...Object.entries(wlasne(p)).filter(([, w]) => w[0].includes('ISB')).map((w) => w[0]), ...osobne(p).flatMap((q) => opis(q).miejsca)]).size : Object.values(czesci(p)).filter((q) => q === z).length;
  const komplet = (p) => Object.keys(ZESTAWY).find((z) => ile(p, z) === 11) || null;
  const zdejmijZ = (p, q) => { const o = opis(q); for (const m of o?.miejsca || []) if (p.stroj?.[m] === q.r) delete p.stroj[m]; };
  // Co da się teraz założyć w miejscu m: rzeczy z plecaka, a na statku także z szafek, po jednej z każdego zestawu.
  function dostepne(p, m) {
    const l = [...(GOSPODARZ.wBazie() ? p.rzeczy : p.rzeczy.filter((q) => !zbroja(q))), ...(GOSPODARZ.wBazie() ? GOSPODARZ.magazyn().szafki.filter((q) => globalThis.SZAFKI?.dostepna(q) ?? true) : [])].filter((q) => opis(q)?.miejsca.includes(m) && !naSobie(p, q) && pasuje(p, q)), z = new Set([nosi(p, m)].filter(Boolean).map((q) => opis(q).zestaw)); return l.filter((q) => !z.has(opis(q).zestaw) && z.add(opis(q).zestaw));
  }
  // Zakłada rzeczy z listy. Zdjęta część na statku wraca do szafki, w terenie do plecaka. True, 'statek': zbroja poza statkiem, false: za ciężko.
  function ubierz(p, l) {
    const S = GOSPODARZ.magazyn(), statek = GOSPODARZ.wBazie(), byl = [[...p.rzeczy], [...S.szafki], { ...p.stroj }];
    if (!statek && l.some((q) => zbroja(q) || opis(q).miejsca.some((m) => nosi(p, m) && zbroja(nosi(p, m))))) return 'statek';
    for (const q of l) {
      const stare = new Set(opis(q).miejsca.map((m) => nosi(p, m)).filter((w) => w && w !== q)); if (!p.rzeczy.includes(q)) { const i = S.szafki.indexOf(q); if (i < 0 || !statek) continue; S.szafki.splice(i, 1); p.rzeczy.push(q); }
      for (const w of stare) { zdejmijZ(p, w); if (statek) { p.rzeczy.splice(p.rzeczy.indexOf(w), 1); S.szafki.push(w); } } for (const m of opis(q).miejsca) p.stroj[m] = q.r;
    }
    if (SPRZET.waga(p) > SPRZET.udzwig(p) + 0.001) { [p.rzeczy, S.szafki, p.stroj] = byl; return false; }
    delete p.stroj.wlasny; GOSPODARZ.zdarzenie('ubierz', { l: l.map((q) => q.r), x: GOSPODARZ.gdzie()[0], y: GOSPODARZ.gdzie()[1] }); return true;
  }
  function zdejmij(p, miejsca) {
    const S = GOSPODARZ.magazyn(), statek = GOSPODARZ.wBazie(), byl = [[...p.rzeczy], [...S.szafki], { ...p.stroj }]; miejsca = miejsca.filter((m) => nosi(p, m)); if (!miejsca.length) return true;
    if (!statek && miejsca.some((m) => zbroja(nosi(p, m)))) return 'statek';
    for (const q of new Set(miejsca.map((m) => nosi(p, m)))) { zdejmijZ(p, q); if (statek) { p.rzeczy.splice(p.rzeczy.indexOf(q), 1); S.szafki.push(q); } }
    if (SPRZET.waga(p) > SPRZET.udzwig(p) + 0.001) { [p.rzeczy, S.szafki, p.stroj] = byl; return false; }
    GOSPODARZ.zdarzenie('zdejmij', { l: miejsca, x: GOSPODARZ.gdzie()[0], y: GOSPODARZ.gdzie()[1] }); return true;
  }
  const brakuje = (p, z) => Object.keys(MIEJSCA).filter((m) => { const q = nosi(p, m); return !q || opis(q).zestaw !== z; });
  const pod = (p) => [...p.rzeczy, ...(GOSPODARZ.wBazie() ? GOSPODARZ.magazyn().szafki.filter((q) => globalThis.SZAFKI?.dostepna(q) ?? true) : [])];      // wyprawy: tylko szafki, które da się otworzyć
  const doZalozenia = (p, z) => z === 'isb' ? Object.keys(OSOBNE).filter((t) => !osobne(p).some((q) => q.t === t)).map((t) => pod(p).find((q) => q.t === t)).filter((q) => q && pasuje(p, q)) : brakuje(p, z).map((m) => dostepne(p, m).find((q) => opis(q).zestaw === z)).filter(Boolean);
  function wlasny(p, tak) { if (tak) p.stroj.wlasny = 1; else delete p.stroj.wlasny; GOSPODARZ.zdarzenie('wlasny', { w: tak ? 1 : 0 }); }
  function szafki(nowa) { const w = []; for (const [z, o] of Object.entries(ZESTAWY)) for (let i = 0; i < o.ile; i++) for (const m of Object.keys(MIEJSCA)) w.push(nowa(`${z}_${m}`)); return w; }      // demo; na serwerze wyprawa_napelnij_szafki()
  return { PARZYSTE, SILA, zbroja, sloty, udzial, wzm, MIEJSCA, ZESTAWY, OSOBNE, ISB, RZECZY, rod, maIsb, pasuje, wlasne, osobne, strojDla, opis, nosi, naSobie, czesci, wyglad, pelny, ochrona, ile, komplet, zdejmijZ, dostepne, ubierz, zdejmij, brakuje, doZalozenia, wlasny, szafki };
})();
