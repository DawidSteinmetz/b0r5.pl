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
  // Obudowa pojedyncza (pulpity obrony w dokach, format telefonu) 2160 × 4680 z konsola_pojedyncza.png 851 × 1849.
  // Śruby: górna płyta x 475 / 1683, y 526 / 2961; dolna x 475 / 1683, y 3290 / 4121. Środek x 1080.
  pojedyncza: { tlo: ASSET('isd-obudowa-pojedyncza.jpg?v=d545fa77'), W: 2160, H: 4680,
    ramka: { x: 188, y: 235, w: 1782, h: 4192 },
    plyty: { gora: { x: 409, y: 466, w: 1342, h: 2571 }, dol: { x: 409, y: 3227, w: 1347, h: 962 } } },
};

const R = (x, y, w, h, rx = 0) => ({ t: 'rect', x, y, w, h, rx });
const O = (cx, cy, r) => ({ t: 'circle', cx, cy, r });

// Obudowa podwójna — miejsca wolne od śrub: górna płyta x 430–3410 przy górnej i dolnej krawędzi (śruby x 384 / 3454,
// y 351 / 1256), dolna płyta x 430–3410 (śruby x 384 / 3461, y 1506 / 1850). Środek płyt x 1919, środek dolnej y 1676.
const SRODEK = 1919, DOL_Y = 1676;
const lustro = (x, w) => 2 * SRODEK - x - w;   // x lustrzanego elementu tej szerokości po drugiej stronie środka

// Górna płyta 3E: dwa suwaki przy brzegach (krótsze niż płyta — śruby wolne), dwa małe ekrany 620 i duży 900 pośrodku;
// pod małymi ekranami lampki (A1–A3 lewy, A4–A6 prawy), jeśli są.
function gora3E(el, { lampy = 6 } = {}) {
  Object.assign(el, { SL: R(420, 390, 120, 830), E2: R(590, 350, 620, 620), E1: R(SRODEK - 450, 350, 900, 900),
    E3: R(lustro(590, 620), 350, 620, 620), SP: R(lustro(420, 120), 390, 120, 830) });
  if (lampy >= 3) [740, 900, 1060].forEach((cx, i) => { el[`A${i + 1}`] = O(cx, 1150, 48); });
  if (lampy >= 6) [740, 900, 1060].forEach((cx, i) => { el[`A${i + 4}`] = O(2 * SRODEK - 1060 + (cx - 740), 1150, 48); });
  return el;
}

// Dolna płyta: kolumny od lewej, każda kolumna to komórki z góry na dół (dwa rzędy):
//   'K1'      — kwadratowy klawisz a × a (też czerwony przycisk);   'T:T1' — przełącznik (wąski, wysokość a);
//   'L:L'     — lampka w komórce;   'R:R1' — osłona na oba rzędy;   'F:F1' — fader na oba rzędy;   null — pusta komórka;
//   kolumna null — odstęp między grupami.
function dol(el, kolumny, { x0 = 450, a = 200, odst = 28, grupa = 40 } = {}) {
  const wys = 2 * a + odst, y0 = Math.round(DOL_Y - wys / 2), y = [y0, y0 + a + odst];
  const szer = (k) => { const [t] = k.includes(':') ? k.split(':') : ['K'];
    return t === 'T' ? Math.round(a * 0.5) : t === 'L' ? Math.round(a * 0.55) : t === 'R' ? Math.round(Math.min(360, wys) / 2.25)
      : t === 'F' ? 90 : a; };
  let x = x0;
  for (const kol of kolumny) {
    if (!kol) { x += grupa; continue; }
    const w = Math.max(...kol.filter(Boolean).map(szer));
    kol.forEach((k, r) => {
      if (!k) return;
      const [t, kod] = k.includes(':') ? k.split(':') : ['K', k], sw = szer(k), cx = x + w / 2;
      if (t === 'K') el[kod] = R(Math.round(cx - a / 2), y[r], a, a, 10);
      else if (t === 'T') el[kod] = R(Math.round(cx - sw / 2), y[r], sw, a, 6);
      else if (t === 'L') el[kod] = O(Math.round(cx), Math.round(y[r] + a / 2), Math.round(a * 0.24));
      else if (t === 'R') { const h = Math.min(360, wys); el[kod] = R(Math.round(cx - sw / 2), Math.round(DOL_Y - h / 2), sw, h, 8); }
      else if (t === 'F') el[kod] = R(Math.round(cx - 45), y0, 90, wys, 8);
    });
    x += w + odst;
  }
  return el;
}

// barwy klawiszy: { barwa: 'K1 K2 …' } → { K1: barwa, … }
const barwy = (o) => Object.fromEntries(Object.entries(o).flatMap(([b, k]) => k.split(' ').map((x) => [x, b])));

// Reaktor (grafika L1 — L1 i reaktory pomocnicze P1–P3): trzy fadery z lampkami, suwak, duży ekran rdzenia, suwak,
// po prawej ekran E3 i siatka 15 lampek żył (5 × 3); na dole klawisze w grupach, przełącznik z lampką, dwie osłony.
function ukladReaktora(kolumny, { ogniwa = false } = {}) {
  const el = { F1: R(450, 380, 80, 690), F2: R(600, 380, 80, 690), F3: R(750, 380, 80, 690),
    A1: O(560, 1160, 46), A2: O(720, 1160, 46),
    SL: R(930, 390, 120, 830), E1: R(1110, 350, 900, 900), SP: R(2070, 390, 120, 830),
    E3: R(2490, 355, 660, 420) };
  // dwa ogniwa (P2): dwa ekrany 600 × 600, każdy ze swoim suwakiem mocy po zewnętrznej stronie; SP — fader na dole
  if (ogniwa) { delete el.SP; Object.assign(el, { SL: R(920, 390, 120, 830), E1: R(1070, 505, 600, 600), E2: R(1700, 505, 600, 600), S2: R(2330, 390, 120, 830) }); }
  // lampki stanu pod ekranem E3 — ekran i lampki odsunięte w prawo (przy dwóch ogniwach za suwakiem S2)
  const gx = 2600;
  el.E3 = R(2600, 355, 660, 420);
  for (let i = 0; i < 15; i++) el[`G${i + 1}`] = O(gx + (i % 5) * 170, 880 + Math.floor(i / 5) * 140, 46);
  return dol(el, [...kolumny, null, ['T:T', 'L:L'], ['R:R1'], ['R:R2']]);
}

// pulpit → { obudowa, strefy (kod → strefa), klawisze (kod → barwa sprite'a: bialy, blekitny, granat, czerwony,
// bursztyn, zielony, szary) }. Barwy: biały — cel / wskazanie, błękitny — tryby i skale, granat — wyrównania i
// synchronizacje, bursztyn — wzmocnienia, czerwony — blokady i stop, zielony — start / automat, szary — pomocnicze.
export const WARSTWY_ISD = {
  // Reaktory — L1 (rdzeń) i pomocnicze P1–P3
  L1: { obudowa: 'podwojna',
    strefy: ukladReaktora([['K1', 'B1'], ['B2', null], null, ['K2', 'K3'], null, ['K4', 'K5'], null, ['K6', 'K7'], null, ['K8', 'K9']]),
    klawisze: barwy({ zielony: 'K1 B1 B2', bursztyn: 'K2 K3', granat: 'K4 K5', blekitny: 'K6 K7', bialy: 'K8 K9' }) },
  P1: { obudowa: 'podwojna',
    strefy: ukladReaktora([['B1', 'B2'], null, ['K2', 'K3'], null, ['K1', 'K6'], ['K7', null], null, ['K5', 'K8'], ['K9', null], null, ['K4', null]]),
    klawisze: barwy({ zielony: 'B1', czerwony: 'B2', blekitny: 'K2 K3', bursztyn: 'K1 K6 K7', granat: 'K5 K8 K9', bialy: 'K4' }) },
  P2: { obudowa: 'podwojna',
    strefy: ukladReaktora([['B1', 'B2'], null, ['F:SP'], null, ['K2', 'K9'], null, ['K1', 'K5'], ['K6', null], null, ['K7', 'K8'], null, ['K3', 'K4']], { ogniwa: true }), dodatkowe: { E2: 'ekran', S2: 'suwak' },
    klawisze: barwy({ zielony: 'B1', czerwony: 'B2', blekitny: 'K2 K9', bursztyn: 'K1 K5 K6', granat: 'K7 K8', bialy: 'K3 K4' }) },
  P3: { obudowa: 'podwojna',
    strefy: ukladReaktora([['B1', 'B2'], null, ['K2', 'K8'], ['K9', null], null, ['K1', null], null, ['K6', 'K7'], null, ['K3', 'K4'], ['K5', null]]),
    klawisze: barwy({ zielony: 'B1', czerwony: 'B2', blekitny: 'K2 K8 K9', bursztyn: 'K1', granat: 'K6 K7', bialy: 'K3 K4 K5' }) },

  // Osłony — dwa duże ekrany burt, pośrodku mały ekran z lampkami i automatami; na dole 7 faderów sektorów,
  // wzmocnienia, wyrównania, 8 przełączników
  L2: { obudowa: 'podwojna',
    strefy: dol({ SL: R(420, 390, 120, 830), E1: R(590, 380, 800, 800), E3: R(SRODEK - 220, 355, 440, 470),
      A1: O(SRODEK - 110, 890, 44), A2: O(SRODEK + 110, 890, 44),
      B1: R(SRODEK - 195, 965, 180, 180, 10), B2: R(SRODEK + 15, 965, 180, 180, 10), L: O(SRODEK, 1210, 36),
      E2: R(lustro(590, 800), 380, 800, 800), SP: R(lustro(420, 120), 390, 120, 830) },
    ['F:F1', 'F:F2', 'F:F3', 'F:F4', 'F:F5', 'F:F6', 'F:F7'].map((f) => [f]).concat([null,
      ['K1', 'K5'], ['K2', 'K6'], ['K3', 'K7'], ['K4', null], null, ['K8', 'K9'], null,
      ['T:T1', 'T:T5'], ['T:T2', 'T:T6'], ['T:T3', 'T:T7'], ['T:T4', 'T:T8']])),
    klawisze: barwy({ zielony: 'B1 B2', bursztyn: 'K1 K2 K3 K4 K5 K6 K7', granat: 'K8 K9' }) },

  // Silniki — trzy sekcje (lewy, środkowy, prawy): ekran, lampki; przełączniki pod ekranami burt, czerwony przycisk
  // pod środkowym; na dole klawisze ciągu i wzmocnień sekcji z osłonami (mniejsze klawisze — 22 sztuki)
  L3: { obudowa: 'podwojna',
    strefy: (() => {
      const el = {}, ekr = [600, SRODEK - 310, lustro(600, 620)];
      ['L', 'S', 'P'].forEach((s, i) => {
        const x = ekr[i];
        el[`E${s}`] = R(x, 355, 620, 620);
        [0, 1, 2].forEach((j) => { el[`${s}G${j + 1}`] = O(x + 70 + j * 120, 1120, 42); });
        if (s !== 'S') [0, 1, 2].forEach((j) => { el[`${s}T${j + 1}`] = R(x + 380 + j * 82, 1030, 72, 180, 6); });
      });
      el.SC = R(ekr[1] + 400, 1020, 190, 190, 95);
      return dol(el, [['LA1', 'LB1'], ['LA2', 'LB2'], ['LA3', 'LB3'], ['LA4', null], ['R:LR'], null,
        ['SA1', 'SB1'], ['SA2', 'SB2'], ['SA3', 'SB3'], ['SA4', 'SB4'], ['R:SR'], null,
        ['PA1', 'PB3'], ['PA2', 'PB2'], ['PA3', 'PB1'], ['PA4', null], ['R:PR']], { x0: 445, a: 172, odst: 24, grupa: 36 });
    })(),
    klawisze: barwy({ blekitny: 'LA1 LA2 LA3 SA1 SA2 SA3 PA1 PA2 PA3', szary: 'LA4 SA4 PA4', bursztyn: 'LB1 LB2 SB3 PB1 PB2',
      bialy: 'LB3 PB3 SB4', granat: 'SB1 SB2' }) },

  // Nawigacja — 3E z lampkami pod lewym ekranem i klawiszami skali pod prawym; na dole 7 faderów, klawisze kursu,
  // przełączniki z lampką, osłona i czerwony przycisk
  L4: { obudowa: 'podwojna',
    strefy: dol(Object.assign(gora3E({}, { lampy: 3 }), { G1: R(2648, 1040, 170, 170, 10), G2: R(2853, 1040, 170, 170, 10), G3: R(3058, 1040, 170, 170, 10) }),
      ['F:F1', 'F:F2', 'F:F3', 'F:F4', 'F:F5', 'F:F6', 'F:F7'].map((f) => [f]).concat([null,
        ['K1', 'K2'], ['K9', 'K4'], null, ['K6', 'K7'], null, ['K5', 'K3'], ['K8', null], null,
        ['T:T1', 'T:T2'], ['T:T3', 'T:T4'], ['T:T5', 'L:L'], ['R:R1'], ['SC', null]])),
    klawisze: barwy({ blekitny: 'G1 G2 G3 K1 K2', zielony: 'K9', bialy: 'K4 K6', szary: 'K7', bursztyn: 'K5', czerwony: 'K3', granat: 'K8' }) },

  // Kontrola ognia — 3E-15
  L5: { obudowa: 'podwojna',
    strefy: dol(gora3E({}), [['K1', 'K6'], null, ['K2', 'K7'], ['K3', 'K8'], ['K4', 'K9'], null, ['K5', 'K10'], null,
      ['K11', 'K12'], ['K13', null], null, ['K14', 'K15'], null, ['T:T1', 'T:T2'], ['R:R1'], ['R:R2']]),
    // cel — biały, tryby ognia — błękitne, blokady — czerwone, wyrównania — granat, wzmocnienia — bursztyn
    klawisze: barwy({ bialy: 'K1 K6', blekitny: 'K2 K7 K3 K8 K4 K9', czerwony: 'K5 K10', granat: 'K11 K12 K13', bursztyn: 'K14 K15' }) },

  // Radar — 3E-15: skale, kontakty, tory, filtry, tryb
  L6: { obudowa: 'podwojna',
    strefy: dol(gora3E({}), [['K1', 'K4'], ['K2', 'K5'], ['K3', 'K6'], null, ['K7', 'K8'], null, ['K9', 'K10'], null,
      ['K11', 'K12'], ['K13', null], null, ['K14', 'K15'], null, ['T:T1', 'T:T2'], ['R:R1'], ['R:R2']]),
    klawisze: barwy({ blekitny: 'K1 K2 K3 K4 K5 K6', bialy: 'K7 K8', granat: 'K9 K10', zielony: 'K11 K12 K13', bursztyn: 'K14 K15' }) },

  // Hiperprzestrzeń — 3E-10 (bez lampek)
  P4: { obudowa: 'podwojna',
    strefy: dol(gora3E({}, { lampy: 0 }), [['K1', 'K2'], null, ['K3', 'K6'], ['K7', null], null, ['K4', 'K8'], null,
      ['K9', 'K10'], null, ['K5', null], null, ['T:T1', 'T:T2'], ['R:R1']]),
    klawisze: barwy({ bialy: 'K1 K2 K10', blekitny: 'K3 K6 K7', granat: 'K4 K8', bursztyn: 'K9', czerwony: 'K5' }) },

  // Kontrola jonu — 3E-15: cel, podsystem celu, ogień, wzmocnienia, synchronizacje
  P5: { obudowa: 'podwojna',
    strefy: dol(gora3E({}), [['K1', 'K3'], null, ['K11', 'K12'], ['K13', 'K14'], null, ['K6', 'K7'], ['K8', 'K9'], null,
      ['K2', 'K5'], null, ['K4', 'K15'], ['K10', null], null, ['T:T1', 'T:T2'], ['R:R1'], ['R:R2']]),
    klawisze: barwy({ bialy: 'K1 K3', blekitny: 'K11 K12 K13 K14', czerwony: 'K6 K7 K8', bursztyn: 'K9 K2 K5', granat: 'K4 K15', szary: 'K10' }) },

  // Myśliwce — 3E-15: start, rozkazy, powroty, alarmy, klucze
  P6: { obudowa: 'podwojna',
    strefy: dol(gora3E({}), [['K1', 'K2'], ['K3', null], null, ['K4', 'K6'], ['K7', null], null, ['K8', 'K9'], ['K10', null], null,
      ['K11', 'K12'], ['K13', null], null, ['K5', 'K14'], ['K15', null], null, ['T:T1', 'T:T2'], ['R:R1'], ['R:R2']], { grupa: 30 }),
    klawisze: barwy({ zielony: 'K1 K2 K3 K11', blekitny: 'K4 K6', czerwony: 'K7 K13', granat: 'K8 K9 K10', bursztyn: 'K12', bialy: 'K5 K14 K15' }) },
};

// Obrona punktowa (LP1–6, PP1–6; grafika LP5 / PP5) na obudowie pojedynczej: u góry duży ekran burty ze stożkami,
// pod nim suwak rozpiętości stożka i 5 lampek działek; na dole 5 kwadratowych klawiszy działek (3 + 2) i osłona WZMOCNIJ.
const OBRONA_STREFY = {
  E1: R(470, 600, 1220, 1220), SL: R(500, 1950, 120, 940),
  ...Object.fromEntries([0, 1, 2, 3, 4].map((i) => [`A${i + 1}`, O(760 + i * 200, 2420, 62)])),
  K1: R(517, 3413, 280, 280, 12), K2: R(827, 3413, 280, 280, 12), K3: R(1137, 3413, 280, 280, 12),
  K4: R(517, 3723, 280, 280, 12), K5: R(827, 3723, 280, 280, 12), R1: R(1467, 3506, 180, 405, 8),
};
for (const b of ['L', 'P']) for (let i = 1; i <= 6; i++) {
  WARSTWY_ISD[`${b}P${i}`] = { obudowa: 'pojedyncza', strefy: OBRONA_STREFY, klawisze: barwy({ blekitny: 'K1 K2 K3 K4 K5' }) };
}

// ------------------------------------------------------------------------------------------- telefon
// Układ telefonowy (ekran pionowy): bez ramy obudowy, tło z płyty; u góry duży kwadratowy ekran, pod nim jak
// najciaśniej kwadraty. Kilka ekranów — przełączane szarymi kwadratami (pseudo-elementy `@kod`); suwaki i fadery —
// pionowy pasek na dwa pola; lampki — kontrolki w siatce. Kolejność: przełączniki ekranów, suwaki, lampki, potem reszta
// jak na pulpicie (płyta górna, dolna; w płycie kolumnami od lewej) — grupy kolorów zostają razem.
// Liczba kolumn: najmniejsza (największe kwadraty), przy której całość mieści się w proporcjach ekranu.
export const TLO_TELEFONU = ASSET('isd-plyta-tel.jpg?v=187fa643');
const NAZWY_EKRANOW = { E1: 'GŁÓWNY', E2: 'LEWY', E3: 'PRAWY', EL: 'LEWY', ES: 'ŚRODEK', EP: 'PRAWY' };

export function ukladTelefonu(p, aspekt, aktywny) {
  const W = 1080, m = 0, g = 16, S = W - 2 * m;   // bez marginesu: ekran z ramką na całą szerokość
  const ekrany = p.elementy.filter((e) => e.r === 'ekran');
  const glowny = ekrany.find((e) => e.kod === aktywny) || ekrany.find((e) => e.kod === 'E1') || ekrany[0];
  const plyty = OBUDOWY_ISD[p.obudowa]?.plyty;
  const plyta = (e) => (plyty && (e.strefa.y ?? e.strefa.cy) >= plyty.dol.y ? 1 : 0);
  const sx = (e) => e.strefa.x ?? e.strefa.cx - e.strefa.r, sy = (e) => e.strefa.y ?? e.strefa.cy - e.strefa.r;
  // kolejność: suwaki, lampki, klawisze grupami barw (grupa tam, gdzie jej pierwszy klawisz na pulpicie; w grupie po
  // numerach — K1, K2 …), przełączniki i czerwone przyciski, osłony
  const rodzaj = (e) => ({ suwak: 1, fader: 1, lampa: 2, klawisz: 3, galka: 3, przelacznik: 4, czerwony: 4, oslona: 5 }[e.r] || 3);
  const pulpitowa = (a, b) => plyta(a) - plyta(b) || sx(a) - sx(b) || sy(a) - sy(b);
  const naturalnie = (a, b) => a.kod.localeCompare(b.kod, 'pl', { numeric: true });
  const pozostale = p.elementy.filter((e) => e.r !== 'ekran');
  const kl = pozostale.filter((e) => rodzaj(e) === 3).sort(pulpitowa);
  const grupy = [...new Set(kl.map((e) => e.barwa || 'bialy'))];
  const klawisze = grupy.flatMap((b) => kl.filter((e) => (e.barwa || 'bialy') === b).sort(naturalnie));
  const reszta = [...pozostale.filter((e) => rodzaj(e) < 3).sort((a, b) => rodzaj(a) - rodzaj(b) || naturalnie(a, b)),
    ...klawisze, ...pozostale.filter((e) => rodzaj(e) > 3).sort((a, b) => rodzaj(a) - rodzaj(b) || pulpitowa(a, b))];
  const przel = ekrany.length > 1 ? [...ekrany].sort((a, b) => sx(a) - sx(b)).map((e) => ({ kod: `@${e.kod}`, r: 'klawisz', barwa: 'bialy', ekranDla: e.kod,
    opis: `ekran ${NAZWY_EKRANOW[e.kod] || e.kod} na duży ekran`, napis: `EKRAN\n${NAZWY_EKRANOW[e.kod] || e.kod}` })) : [];
  const pozycje = [...przel, ...reszta];
  const wys = (e) => (e.r === 'suwak' || e.r === 'fader' ? 2 : 1);

  // rozkład w siatce N kolumn: każdy element w pierwsze wolne pole (wiersz po wierszu), pasek suwaka na dwa wiersze
  const rozloz = (N) => {
    const zajete = [], miejsca = [];
    const wolne = (r, c) => !zajete[r]?.[c];
    for (const e of pozycje) {
      let r = 0, c = 0;
      for (;; c = (c + 1) % N, r += c === 0 ? 1 : 0) if (wolne(r, c) && (wys(e) === 1 || wolne(r + 1, c))) break;
      for (let i = 0; i < wys(e); i++) (zajete[r + i] ||= [])[c] = true;
      miejsca.push([e, r, c]);
    }
    return { miejsca, wiersze: zajete.length };
  };
  // Standardowy schemat pulpitu telefonowego: kwadratowy ekran na całą szerokość, pod nim obszar przycisków do dołu
  // ekranu telefonu. Liczba kolumn — ta, przy której kwadraty są największe i wszystkie mieszczą się w obszarze;
  // siatka wyśrodkowana w obszarze.
  const H = Math.floor(W * aspekt), y0 = W + g, Hr = H - y0 - g;
  // Rzędy podane w pulpicie (p.wiersze — pulpity pilotów): każdy rząd od nowego wiersza; null — puste pole,
  // rząd krótszy od najdłuższego (bez pustych pól) — wyśrodkowany.
  const wiersze = p.wiersze?.map((w) => w.map((k) => (k == null ? null : p.elementy.find((e) => e.kod === k) || null))).filter((w) => w.some(Boolean));
  const rzedy = wiersze && ((N) => ({ wiersze: wiersze.length, miejsca: wiersze.flatMap((w, r) => {
    const od = w.includes(null) ? 0 : (N - w.length) / 2;
    return w.map((e, k) => [e, r, od + k]).filter(([e]) => e);
  }) }));
  let N = 2, uk = (rzedy || rozloz)(2), c = 0;
  if (rzedy) {
    N = Math.max(...wiersze.map((w) => w.length));
    uk = rzedy(N);
    c = Math.min((W - (N - 1) * g) / N, (Hr - (uk.wiersze - 1) * g) / uk.wiersze);
  } else for (let n = 2; n <= 10; n++) {
    const u = rozloz(n), cn = Math.min((W - (n - 1) * g) / n, (Hr - (u.wiersze - 1) * g) / u.wiersze);
    if (cn > c) { c = cn; N = n; uk = u; }
  }
  const ox = (W - (N * c + (N - 1) * g)) / 2, oy = y0 + (Hr - (uk.wiersze * c + (uk.wiersze - 1) * g)) / 2;
  const elementy = [{ ...glowny, strefa: R(0, 0, W, W, 20) }];
  for (const [e, r, k] of uk.miejsca) {
    const x = ox + k * (c + g), y = oy + r * (c + g), cx = x + c / 2, cy = y + c / 2;
    const s = e.r === 'lampa' ? O(cx, cy, c * 0.34)
      : e.r === 'przelacznik' ? R(cx - c * 0.26, y, c * 0.52, c, 6)
      : e.r === 'oslona' ? R(cx - c * 0.23, y, c * 0.46, c, 6)
      : wys(e) === 2 ? R(cx - c * 0.2, y, c * 0.4, 2 * c + g, 6)
      : R(x, y, c, c, 10);
    elementy.push({ ...e, strefa: s });
  }
  return { ...p, W, H, ramka: { x: 0, y: 0, w: W, h: H }, tloUrl: TLO_TELEFONU, telefon: true, ekranTel: glowny?.kod, elementy };
}
