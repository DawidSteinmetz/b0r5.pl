'use strict';
// Walka wypraw według EotE (narzedzia/misje/PROJEKT.md 5 i 7). Same reguły: bez ekranu, myszy i terenu, żeby dało się je
// przepisać na PHP, gdy walkę w grupie będzie liczył serwer. Losowość podaje wołający (los: funkcja 0…1).
globalThis.WALKA = (() => {
  // Ściany kości [sukcesy, przewagi], te same co w api/poklad.php: zdolność, biegłość, trudność; do tego premia i przeszkoda.
  const SCIANY = {
    z: [[0, 0], [1, 0], [1, 0], [2, 0], [0, 1], [0, 1], [1, 1], [0, 2]],
    b: [[0, 0], [1, 0], [1, 0], [2, 0], [2, 0], [0, 1], [1, 1], [1, 1], [1, 1], [0, 2], [0, 2], [1, 0]],
    t: [[0, 0], [-1, 0], [-2, 0], [0, -1], [0, -1], [0, -1], [0, -2], [-1, -1]],
    n: [[0, 0], [0, 0], [1, 0], [1, 1], [0, 2], [0, 1]],
    p: [[0, 0], [0, 0], [-1, 0], [-1, 0], [0, -1], [0, -1]],
  };
  function kosci(ziarno) {                                // generator z ziarna: ta sama walka da ten sam wynik
    let a = ziarno >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function rzut(cecha, ranga, trudnosc, premie, przeszkody, los) {
    const b = Math.min(cecha, ranga), z = Math.max(cecha, ranga) - b; let s = 0, p = 0;
    for (const [rodzaj, ile] of [['z', z], ['b', b], ['t', trudnosc], ['n', premie], ['p', przeszkody]]) {
      for (let i = 0; i < ile; i++) { const w = SCIANY[rodzaj], [ds, dp] = w[Math.floor(los() * w.length)]; s += ds; p += dp; }
    }
    return { s, p };
  }
  const ZASIEGI = [[3, 'przylegający', 2], [15, 'krótki', 1], [40, 'średni', 2], [90, 'daleki', 3], [200, 'ekstremalny', 4]];
  const zasieg = (odl, wrecz) => (wrecz ? ZASIEGI[0] : ZASIEGI.slice(1).find((z) => odl <= z[0]) || null);

  // Broń według typu rzeczy (sprzet.js). tempo: sekundy między atakami, zasieg: metry.
  const BRONIE = {
    pistolet_blastech: { um: 'bron_lekka', cecha: 'zwinnosc', obr: 6, kryt: 3, zasieg: 40, tempo: 1.2, barwa: '#ff5a3c' },
    pistolet_sorosuub: { um: 'bron_lekka', cecha: 'zwinnosc', obr: 6, kryt: 3, zasieg: 40, tempo: 1.2, barwa: '#ff7a3c' },
    karabin_blastech: { um: 'bron_ciezka', cecha: 'zwinnosc', obr: 9, kryt: 3, zasieg: 90, tempo: 1.6, barwa: '#ff5a3c' },
    wibronoz: { um: 'walka_wrecz', cecha: 'krzepa', obr: 1, zKrzepy: true, kryt: 2, zasieg: 2.4, tempo: 1, wrecz: true, przebicie: 2 },
    piesci: { um: 'bijatyka', cecha: 'krzepa', obr: 0, zKrzepy: true, kryt: 5, zasieg: 2, tempo: 1, wrecz: true },
  };
  const KOLORY = {
    czerwony: { nazwa: 'czerwony', kol: [232, 58, 46] }, niebieski: { nazwa: 'niebieski', kol: [70, 140, 255] }, zielony: { nazwa: 'zielony', kol: [70, 214, 110] },
    zolty: { nazwa: 'żółty', kol: [250, 206, 60] }, fioletowy: { nazwa: 'fioletowy', kol: [176, 92, 246] }, bialy: { nazwa: 'biały', kol: [232, 240, 250] },
    pomaranczowy: { nazwa: 'pomarańczowy', kol: [255, 132, 34] }, indygo: { nazwa: 'indygo', kol: [92, 70, 236] }, czarny: { nazwa: 'czarny', kol: [96, 104, 124] },
  };
  const JAKOSC = ['', 'okruch', 'kryształ', 'rdzeń'];
  // Co daje kryształ: [w broni, w lornetce, w skanerze, w narzędziu do wydobycia]. null: ten kolor nic tam nie zmienia.
  const DZIALANIE = {
    czerwony: [(j) => `obrażenia +${j}`, () => 'widać ciepło stworzeń', null, (j) => `praca krótsza o ${j * 10}%, głośniejsza`],
    niebieski: [(j) => `ogłusza: ${15 + j * 10}%`, () => 'widzi w nocy', null, () => 'cicha praca'],
    zielony: [(j) => `kryt ${j > 2 ? '−2' : '−1'}, trafienie krytyczne krwawi`, null, null, () => 'łatwiejsze skórowanie'],
    zolty: [(j) => `strzał szybszy o ${j * 10 + 5}%`, () => 'odległość do celu', (j) => `skan szybszy o ${j * 20}%`, (j) => `praca krótsza o ${j * 15}%`],
    fioletowy: [(j) => `przebija pancerz ${j}`, () => 'widać sygnatury kryształów', (j) => `zasięg skanu +${j * 150} m`, () => 'rdzeń wydobywa się łatwiej'],
    bialy: [() => 'sąsiedni kryształ działa jak o stopień lepszy', (j) => `powiększenie ×${8 + j * 2}`, null, null],
    pomaranczowy: [(j) => `zasięg +${j * 15}%`, null, null, null],
    indygo: [(j) => `zużywa mniej energii: −${j * 15}%`, (j) => `zużywa mniej energii: −${j * 15}%`, (j) => `zużywa mniej energii: −${j * 15}%`, (j) => `zużywa mniej energii: −${j * 15}%`],
    czarny: [(j) => `trafienie krytyczne okulawia${j > 2 ? ', kryt −1' : ''}`, null, null, null],
  };
  const GDZIE = { bron: 0, lornetka: 1, skaner: 2, wydobywak: 3 };
  const dziala = (kr, gdzie) => { const f = DZIALANIE[kr.kolor]?.[GDZIE[gdzie]]; return f ? f(kr.j) : null; };

  // Broń z kryształami: gotowe liczby do rzutu. null: gołe ręce.
  function uzbrojona(b) {
    const w = { ...BRONIE[b?.t || 'piesci'], ogluszenie: 0, krwawienie: false }; w.przebicie ||= 0;
    const k = (b?.k || []).filter(Boolean);
    k.forEach((q, i) => {
      const j = q.kolor === 'bialy' ? 0 : Math.min(4, q.j + (k.some((r, n) => n !== i && r.kolor === 'bialy') ? 1 : 0));
      if (q.kolor === 'czerwony') w.obr += j;
      if (q.kolor === 'niebieski') w.ogluszenie = Math.min(0.75, w.ogluszenie + 0.05 + j * 0.1);
      if (q.kolor === 'zielony') { w.kryt = Math.max(1, w.kryt - (j > 2 ? 2 : 1)); w.krwawienie = true; }
      if (q.kolor === 'zolty') w.tempo *= 1 - (j * 0.1 + 0.05);
      if (q.kolor === 'fioletowy') w.przebicie += j;
      if (q.kolor === 'pomaranczowy') w.zasieg *= 1 + j * 0.15;
      if (q.kolor === 'czarny') { w.okulawia = true; if (j > 2) w.kryt = Math.max(1, w.kryt - 1); }
    });
    const barwny = k.find((q) => q.kolor !== 'bialy'); if (barwny) w.barwa = `rgb(${KOLORY[barwny.kolor].kol.join(',')})`;
    return w;
  }

  // Jeden atak. kto: { cechy, um }, cel: { pancerz, obrona }. Zwraca { trafil, obr, kryt, ogluszenie, krwawienie } albo null (za daleko).
  const KRYTY = ['krwawi', 'ogluszony', 'okulawiony'];
  function atak(kto, bron, cel, odl, o, los) {
    const z = zasieg(odl, bron.wrecz); if (!z) return null;
    const w = rzut(kto.cechy[bron.cecha] || 2, kto.um[bron.um] || 0, z[2], o.premie || 0, (o.przeszkody || 0) + (cel.obrona || 0), los);
    if (w.s <= 0) return { trafil: false, obr: 0, kryt: null, przewagi: w.p };
    const baza = bron.obr + (bron.zKrzepy ? kto.cechy.krzepa : 0);
    const obr = Math.max(0, baza + w.s - Math.max(0, (cel.pancerz || 0) - (bron.przebicie || 0)));
    const kryt = obr && w.p >= bron.kryt ? (bron.krwawienie ? 'krwawi' : bron.okulawia ? 'okulawiony' : KRYTY[Math.floor(los() * 3)]) : null;
    return { trafil: true, obr, kryt: kryt || (obr && los() < (bron.ogluszenie || 0) ? 'ogluszony' : null), przewagi: w.p };
  }

  // Postawa strzelca. Przymierzona broń (stoi): celniej, zwłaszcza po chwili bezruchu. Z biodra, także w ruchu: szybciej o dwie piąte, ale mniej celnie, tym mniej, im dalej.
  const postawa = (biodro, wRuchu, stoiT, odl) => (biodro ? { tempo: 0.6, premie: 0, przeszkody: 1 + (wRuchu ? 1 : 0) + (odl > 20 ? 1 : 0) } : { tempo: 1, premie: stoiT > 0.9 ? 1 : 0, przeszkody: 0 });

  // Skutki trafień: postać i stworzenia trzymają je w polu skutki { krwawi, ogluszony, okulawiony }: sekundy do końca.
  const CZAS_SKUTKU = { krwawi: 6, ogluszony: 1.6, okulawiony: 7 };
  function naloz(x, skutek) { x.skutki ||= {}; x.skutki[skutek] = Math.max(x.skutki[skutek] || 0, CZAS_SKUTKU[skutek]); }
  function skutkiKrok(x, dt) {                            // zwraca obrażenia z krwawienia w tym kroku (całe punkty)
    let ile = 0; if (!x.skutki) return 0;
    for (const s of Object.keys(x.skutki)) {
      const byl = x.skutki[s]; x.skutki[s] -= dt;
      if (s === 'krwawi' && Math.floor(byl / 2) !== Math.floor(x.skutki[s] / 2)) ile++;
      if (x.skutki[s] <= 0) delete x.skutki[s];
    }
    return ile;
  }
  const tempoRuchu = (x) => (x.skutki?.ogluszony ? 0 : x.skutki?.okulawiony ? 0.5 : 1);

  // Zero ran: k100 na ranę krytyczną. Nieleczone rany dodają 25, medpakiet odejmuje 20. Powyżej 80: śmierć.
  function upadek(krytyczne, medpakiet, los) { const k = 1 + Math.floor(los() * 100) + 25 * krytyczne - (medpakiet ? 20 : 0); return { rzut: k, zginal: k > 80 }; }

  return { kosci, rzut, zasieg, ZASIEGI, BRONIE, KOLORY, JAKOSC, dziala, uzbrojona, atak, naloz, skutkiKrok, tempoRuchu, postawa, upadek };
})();
