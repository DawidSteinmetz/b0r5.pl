// Schemat ISD: domyślny rysunek okrętu na wszystkich konsolach (assets/sylwetki/isd_gora.png i isd_dol.png, dziób w górę,
// z grafiki użytkownika z 12|12|16) i rozstawienie uzbrojenia odczytane z tej samej grafiki.
// Współrzędne okrętu: x dodatnie — prawa burta, y od −0,5 (dziób) do 0,5 (rufa), w długościach okrętu (oś 637 px grafiki).
// Widok od dołu jest lustrzany: prawa burta rysuje się po lewej (naEkran).

const PLIK = (n) => new URL(`../../assets/sylwetki/${n}.png`, import.meta.url).href;
export const SCHEMAT_ISD = { proporcja: 350 / 637, gora: PLIK('isd_gora'), gora_maly: PLIK('isd_gora_maly'), dol: PLIK('isd_dol'), dol_maly: PLIK('isd_dol_maly') };

// punkty grafiki [px, py] (dziób w prawo): widok z góry ma oś na py 236, od dołu — 708,5
const gora = ([px, py]) => ['gora', (py - 236) / 637, (687 - px) / 637 - 0.5];
const dol = ([px, py]) => ['dol', (708.5 - py) / 637, (687 - px) / 637 - 0.5];
const grupa = (rodzaj, f, punkty) => punkty.map((p) => {
  const [widok, x, y] = f(p);
  return { rodzaj, widok, x: Math.round(x * 1e4) / 1e4, y: Math.round(y * 1e4) / 1e4 };
});
// punkty już w jednostkach okrętu (rysunek użytkownika z 12|12|16, przeliczony na sylwetkę: narzedzia/mostek/dane/uzbrojenie.py);
// widok „burta” — rów w krawędzi kadłuba, widoczny z góry i od dołu
const uklad = (rodzaj, widok, punkty) => punkty.map(([x, y]) => ({ rodzaj, widok, x, y }));
export const PUNKTY_ISD = [
  ...grupa('turbolaser', gora, [[258.5, 143.5], [236.8, 143.5], [214.5, 143.3], [192.2, 143.5], [258.5, 328.3], [236.8, 328.4], [214.5, 328.3], [192.2, 328.1]]),
  ...uklad('jon', 'gora', [[-0.0372, -0.3198], [0.0372, -0.3198], [-0.037, -0.0957], [0.037, -0.0957], [-0.0182, 0.0506], [0.0182, 0.0506], [-0.1011, 0.1171], [0.1011, 0.1171],
    [-0.1012, 0.1352], [0.1012, 0.1352], [-0.0386, 0.1369], [0.0386, 0.1369], [-0.084, 0.1731], [0.084, 0.1731], [-0.0843, 0.2168], [0.0843, 0.2168],
    [-0.084, 0.2625], [0.084, 0.2625], [-0.1023, 0.3536], [0.1023, 0.3536]]),
  ...uklad('jon', 'dol', [[-0.0408, -0.0541], [0.0408, -0.0541], [-0.1931, 0.1781], [0.1931, 0.1781], [-0.1645, 0.3707], [0.1645, 0.3707]]),
  ...uklad('jon', 'burta', [[-0.0541, -0.3477], [0.0541, -0.3477], [-0.0581, -0.3324], [0.0581, -0.3324], [-0.0805, -0.2564], [0.0805, -0.2564], [-0.0764, -0.2406], [0.0764, -0.2406],
    [-0.0805, -0.2036], [0.0805, -0.2036], [-0.1231, -0.1116], [0.1231, -0.1116], [-0.1277, -0.0962], [0.1277, -0.0962], [-0.1414, -0.0502], [0.1414, -0.0502],
    [-0.1459, -0.0351], [0.1459, -0.0351], [-0.1596, 0.0095], [0.1596, 0.0095], [-0.1642, 0.0249], [0.1642, 0.0249], [-0.1794, 0.0784], [0.1794, 0.0784],
    [-0.184, 0.0935], [0.184, 0.0935], [-0.216, 0.1993], [0.216, 0.1993], [-0.2205, 0.2144], [0.2205, 0.2144], [-0.2525, 0.3216], [0.2525, 0.3216],
    [-0.2586, 0.3445], [0.2586, 0.3445]]),
  ...uklad('laser', 'gora', [[-0.0224, -0.1677], [0.0224, -0.1677], [0.0, 0.0182], [-0.0527, 0.0357], [0.0527, 0.0357], [-0.0837, 0.0935], [0.0837, 0.0935], [-0.0601, 0.17],
    [0.0601, 0.17], [-0.1171, 0.3893], [0.1171, 0.3893]]),
  ...uklad('laser', 'dol', [[0.0, -0.2549], [-0.1015, -0.1082], [0.1015, -0.1082], [0.0, 0.1292], [-0.1822, 0.2709], [0.1822, 0.2709], [-0.1167, 0.3871], [0.1167, 0.3871]]),
  ...uklad('rakiety', 'gora', [[0, -0.4382], [0, -0.1262], [0, 0.397]]),
  ...uklad('rakiety', 'dol', [[0, -0.4425], [0, 0.1121], [0, 0.464]]),
  ...grupa('promien', dol, [[456.2, 682.6], [456.2, 734.7]]),
  ...grupa('oslona', gora, [[138.6, 183], [138.6, 288.6]]),
  ...grupa('namierzanie', gora, [[386.5, 236]]),
  ...grupa('reaktor', dol, [[251.8, 708]]),
  ...grupa('silnik', gora, [[84, 152], [66, 236], [84, 320]]),
];
export const punktyISD = (rodzaj, widok) => PUNKTY_ISD.filter((p) => p.rodzaj === rodzaj && (!widok || p.widok === widok));
export const naEkran = (p, widok = p.widok) => [widok === 'dol' ? -p.x : p.x, p.y];

// Sekcje kadłuba (profile_klas_kadlub) na schemacie: [widok, wielokąt w jednostkach okrętu, środek napisu, nazwa]
export const SEKCJE_ISD = {
  dziob: ['gora', [[-0.012, -0.5], [0.012, -0.5], [0.1, -0.2], [0.1, -0.02], [-0.1, -0.02], [-0.1, -0.2]], [0, -0.18], 'DZIÓB'],
  burta_l: ['gora', [[-0.1, -0.2], [-0.1, 0.37], [-0.262, 0.37], [-0.12, -0.13]], [-0.165, 0.28], 'LEWA'],
  burta_p: ['gora', [[0.1, -0.2], [0.1, 0.37], [0.262, 0.37], [0.12, -0.13]], [0.165, 0.28], 'PRAWA'],
  nadbudowka: ['gora', [[-0.095, -0.02], [0.095, -0.02], [0.095, 0.37], [-0.095, 0.37]], [0, 0.12], 'NADBUDÓWKA'],
  rufa: ['gora', [[-0.26, 0.375], [0.26, 0.375], [0.14, 0.44], [0, 0.5], [-0.14, 0.44]], [0, 0.42], 'RUFA'],
  hangar: ['dol', [[-0.045, -0.12], [0.045, -0.12], [0.045, -0.005], [-0.045, -0.005]], [0, -0.06], 'HANGAR'],
};

// Działka obrony punktowej (nr 101–160, położenie w UZBROJENIE) stojące od spodu i w rowach burt; reszta — na grzbiecie.
export const DZIALKA_DOL = new Set([105, 106, 110, 112, 116, 125, 128, 135, 139, 141, 155, 158]);
export const DZIALKA_BURTA = new Set([102, 103, 104, 108, 109, 118, 119, 123, 132, 133, 134, 137, 138, 147, 148, 153]);
