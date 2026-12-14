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
  const RZECZY = {}; for (const [z, o] of Object.entries(ZESTAWY)) for (const [m, [n, u]] of Object.entries(MIEJSCA)) RZECZY[`${z}_${m}`] = { nazwa: `${o.inne[m] || n} ${o.czyj}`, waga: Math.round(o.kg * u * 10 + 1e-6) / 10, rodzaj: 'ubranie', miejsce: m, zestaw: z };
  const opis = (q) => RZECZY[q.t] || null;
  const nosi = (p, m) => { const r = p.stroj?.[m]; return (r && p.rzeczy.find((q) => q.r === r && opis(q)?.miejsce === m)) || null; };
  const naSobie = (p, q) => { const o = opis(q); return !!o && p.stroj?.[o.miejsce] === q.r; };
  const czesci = (p) => Object.fromEntries(Object.keys(MIEJSCA).map((m) => [m, nosi(p, m)]).filter((q) => q[1]).map(([m, q]) => [m, opis(q).zestaw]));
  const wyglad = (p) => { if (!p.rzeczy || !p.stroj || p.stroj.wlasny) return null; const c = czesci(p); return Object.keys(c).length ? c : null; };      // do modelu
  const pelny = (z) => Object.fromEntries(Object.keys(MIEJSCA).map((m) => [m, z]));
  const ochrona = (c) => Math.floor(Object.entries(c).reduce((s, [m, z]) => s + ZESTAWY[z].ochrona * MIEJSCA[m][1], 0) + 0.005);
  const ile = (p, z) => Object.values(czesci(p)).filter((q) => q === z).length;
  const komplet = (p) => Object.keys(ZESTAWY).find((z) => ile(p, z) === 11) || null;
  const zdejmijZ = (p, q) => { const o = opis(q); if (o && p.stroj?.[o.miejsce] === q.r) delete p.stroj[o.miejsce]; };
  // Co da się teraz założyć w miejscu m: rzeczy z plecaka, a na statku także z szafek, po jednej z każdego zestawu.
  function dostepne(p, m) {
    const l = [...p.rzeczy, ...(MISJA.przyPromie() ? MISJA.stan.szafki : [])].filter((q) => opis(q)?.miejsce === m && !naSobie(p, q)), z = new Set([nosi(p, m)].filter(Boolean).map((q) => opis(q).zestaw)); return l.filter((q) => !z.has(opis(q).zestaw) && z.add(opis(q).zestaw));
  }
  // Zakłada rzeczy z listy. Zdjęta część na statku wraca do szafki, w terenie do plecaka. False: za ciężko.
  function ubierz(p, l) {
    const S = MISJA.stan, statek = MISJA.przyPromie(), byl = [[...p.rzeczy], [...S.szafki], { ...p.stroj }];
    for (const q of l) {
      const m = opis(q).miejsce, stara = nosi(p, m); if (!p.rzeczy.includes(q)) { const i = S.szafki.indexOf(q); if (i < 0 || !statek) continue; S.szafki.splice(i, 1); p.rzeczy.push(q); }
      p.stroj[m] = q.r; if (stara && stara !== q && statek) { p.rzeczy.splice(p.rzeczy.indexOf(stara), 1); S.szafki.push(stara); }
    }
    if (SPRZET.waga(p) > SPRZET.udzwig(p) + 0.001) { [p.rzeczy, S.szafki, p.stroj] = byl; return false; }
    delete p.stroj.wlasny; ZAPIS.zdarzenie('ubierz', { l: l.map((q) => q.r), x: gracz.x, y: gracz.y }); return true;
  }
  function zdejmij(p, miejsca) {
    const S = MISJA.stan, statek = MISJA.przyPromie(), byl = [[...p.rzeczy], [...S.szafki], { ...p.stroj }]; miejsca = miejsca.filter((m) => nosi(p, m)); if (!miejsca.length) return true;
    for (const m of miejsca) { const q = nosi(p, m); delete p.stroj[m]; if (statek) { p.rzeczy.splice(p.rzeczy.indexOf(q), 1); S.szafki.push(q); } }
    if (SPRZET.waga(p) > SPRZET.udzwig(p) + 0.001) { [p.rzeczy, S.szafki, p.stroj] = byl; return false; }
    ZAPIS.zdarzenie('zdejmij', { l: miejsca, x: gracz.x, y: gracz.y }); return true;
  }
  const brakuje = (p, z) => Object.keys(MIEJSCA).filter((m) => { const q = nosi(p, m); return !q || opis(q).zestaw !== z; });
  const doZalozenia = (p, z) => brakuje(p, z).map((m) => dostepne(p, m).find((q) => opis(q).zestaw === z)).filter(Boolean);
  function wlasny(p, tak) { if (tak) p.stroj.wlasny = 1; else delete p.stroj.wlasny; ZAPIS.zdarzenie('wlasny', { w: tak ? 1 : 0 }); }
  function szafki(nowa) { const w = []; for (const [z, o] of Object.entries(ZESTAWY)) for (let i = 0; i < o.ile; i++) for (const m of Object.keys(MIEJSCA)) w.push(nowa(`${z}_${m}`)); return w; }      // demo; na serwerze wyprawa_napelnij_szafki()
  return { MIEJSCA, ZESTAWY, RZECZY, opis, nosi, naSobie, czesci, wyglad, pelny, ochrona, ile, komplet, zdejmijZ, dostepne, ubierz, zdejmij, brakuje, doZalozenia, wlasny, szafki };
})();
