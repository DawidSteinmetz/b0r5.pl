// Pulpity ISD w trzech warstwach:
//   1. obudowa — sam obraz konsoli bez otworów (assets/wnetrza/isd-obudowa-*.jpg), leży POD wszystkim;
//   2. osprzęt — ekrany (ramka 9-slice), suwaki, klawisze, lampki, przełączniki z gotowych sprite'ów
//      (assets/wnetrza/isd-osprzet/*.png, wycięte z arkuszy: narzedzia/mostek/wydruk/szablony/wytnij_osprzet.ps1),
//      ułożone według układu poniżej; podświetlenie i kolor stanu dokłada kod;
//   3. treść — to, co pokazują ekrany i jak świecą elementy (mostek_isd.js, te same wiązania co pulpit z grafiki).
// Kody elementów są te same co w grafice pulpitu (TLA_ISD), więc mechanika (specyfikacje) działa bez zmian.

const ASSET = (n) => new URL(`../../assets/wnetrza/${n}`, import.meta.url).href;
export const OSPRZET = (n) => ASSET(`isd-osprzet/${n}.png`);

// Obudowa podwójna 3840 × 2160 (z konsola_podwojna.png 1672 × 941): zarys i dwie płyty w pikselach obrazu.
export const OBUDOWY_ISD = {
  podwojna: { tlo: ASSET('isd-obudowa-podwojna.jpg?v=1376a520'), W: 3840, H: 2160,
    ramka: { x: 140, y: 110, w: 3558, h: 1938 },
    // płyty (wnętrze rowków) i śruby w narożnikach: górna x 384 / 3454, y 351 / 1256; dolna x 384 / 3461, y 1506 / 1850
    plyty: { gora: { x: 331, y: 303, w: 3176, h: 1001 }, dol: { x: 331, y: 1453, w: 3183, h: 447 } } },
};

const R = (x, y, w, h, rx = 0) => ({ t: 'rect', x, y, w, h, rx });
const O = (cx, cy, r) => ({ t: 'circle', cx, cy, r });

// Układ 3E-15 (grafika P1): trzy ekrany, dwa suwaki, 6 lampek, 15 klawiszy, 2 przełączniki, 2 osłony.
function uklad3E15() {
  const el = {
    // symetrycznie wokół środka płyty (x 1919); suwaki krótsze niż płyta i obok śrub (x 384 / 3454, y 351 / 1256)
    SL: R(420, 390, 120, 830), E2: R(590, 350, 620, 620), E1: R(1469, 350, 900, 900), E3: R(2628, 350, 620, 620), SP: R(3298, 390, 120, 830),
  };
  [740, 900, 1060].forEach((cx, i) => { el[`A${i + 1}`] = O(cx, 1150, 48); });
  [2778, 2938, 3098].forEach((cx, i) => { el[`A${i + 4}`] = O(cx, 1150, 48); });
  // dolna płyta: kwadratowe klawisze w dwóch rzędach, kolumny pogrupowane (odstęp między grupami); null — puste miejsce
  KLAWISZE_2R(el, [['K1', 'K6'], null, ['K2', 'K7'], ['K3', 'K8'], ['K4', 'K9'], null, ['K5', 'K10'], null,
    ['K11', 'K12'], ['K13', null], null, ['K14', 'K15']]);
  el.T1 = R(2530, 1550, 130, 250); el.T2 = R(2710, 1550, 130, 250);
  el.R1 = R(2940, 1495, 160, 360); el.R2 = R(3180, 1495, 160, 360);
  return el;
}

// Kwadratowe klawisze 200 × 200 w dwóch rzędach dolnej płyty; kolumna null = odstęp grupy. Start od x 450 — lewe śruby
// dolnej płyty stoją ok. x 384 (y 1506 i 1850).
function KLAWISZE_2R(el, kolumny, x0 = 450, a = 200, odst = 28, grupa = 40) {
  const y = [1463, 1463 + a + odst];
  let x = x0;
  for (const k of kolumny) {
    if (!k) { x += grupa; continue; }
    k.forEach((kod, r) => { if (kod) el[kod] = R(x, y[r], a, a, 10); });
    x += a + odst;
  }
}

// pulpit → { obudowa, strefy (kod → strefa), klawisze (kod → barwa sprite'a: bialy, blekitny, granat, czerwony,
// bursztyn, zielony, szary) }
export const WARSTWY_ISD = {
  L5: { obudowa: 'podwojna', strefy: uklad3E15(),
    // cel — biały, tryby ognia — błękitne, blokady — czerwone, wyrównania — granat, wzmocnienia — bursztyn
    klawisze: { K1: 'bialy', K6: 'bialy', K2: 'blekitny', K7: 'blekitny', K3: 'blekitny', K8: 'blekitny', K4: 'blekitny', K9: 'blekitny',
      K5: 'czerwony', K10: 'czerwony', K11: 'granat', K12: 'granat', K13: 'granat', K14: 'bursztyn', K15: 'bursztyn' } },
};
