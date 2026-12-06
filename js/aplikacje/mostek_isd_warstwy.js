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
  podwojna: { tlo: ASSET('isd-obudowa-podwojna.jpg'), W: 3840, H: 2160,
    ramka: { x: 142, y: 103, w: 3561, h: 1947 },
    plyty: { gora: { x: 367, y: 294, w: 3113, h: 1017 }, dol: { x: 340, y: 1448, w: 3172, h: 457 } } },
};

const R = (x, y, w, h, rx = 0) => ({ t: 'rect', x, y, w, h, rx });
const O = (cx, cy, r) => ({ t: 'circle', cx, cy, r });

// Układ 3E-15 (grafika P1): trzy ekrany, dwa suwaki, 6 lampek, 15 klawiszy, 2 przełączniki, 2 osłony.
function uklad3E15() {
  const el = {
    SL: R(410, 350, 120, 900), E2: R(590, 350, 620, 620), E1: R(1474, 350, 900, 900), E3: R(2637, 350, 620, 620), SP: R(3317, 350, 120, 900),
  };
  [740, 900, 1060].forEach((cx, i) => { el[`A${i + 1}`] = O(cx, 1150, 48); });
  [2787, 2947, 3107].forEach((cx, i) => { el[`A${i + 4}`] = O(cx, 1150, 48); });
  for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) el[`K${r * 5 + c + 1}`] = R(400 + c * 410, 1492 + r * 138, 380, 110, 8);
  el.T1 = R(2600, 1555, 130, 250); el.T2 = R(2790, 1555, 130, 250);
  el.R1 = R(2990, 1500, 160, 360); el.R2 = R(3230, 1500, 160, 360);
  return el;
}

// pulpit → { obudowa, strefy (kod → strefa) }
export const WARSTWY_ISD = {
  L5: { obudowa: 'podwojna', strefy: uklad3E15() },
};
