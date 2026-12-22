// Portrety proceduralne. Wymiary są w jednostkach głowy modelu postaci.
// szczeka, broda, policzki, nos, asymetria, usmiech, wiek, przedzialek, dlugosc
const profile = [
  ['Kasztanowy', 1.00, 1.00, 1.00, 1.00, 0.35, 0.75, 0.75, 0.9, 1.00, [207,158,126], [75,43,29], [110,86,48]],
  ['Szeroka szczęka', 1.20, 1.18, 0.88, 1.16, 0.40, 0.55, 0.90, 0.7, 1.00, [194,141,108], [42,32,28], [82,66,42]],
  ['Srebrny weteran', 1.04, 1.12, 1.13, 1.24, 0.70, 0.35, 1.00, 1.1, 1.08, [205,151,120], [146,139,130], [71,98,105]],
  ['Rudy brodacz', 1.13, 1.07, 1.10, 1.18, 0.50, 0.60, 0.95, 0.8, 1.00, [229,177,145], [143,67,34], [82,99,60]],
  ['Łysy nawigator', 1.08, 1.15, 0.96, 1.28, 0.45, 0.42, 0.95, 1.0, 1.00, [172,113,80], [51,34,26], [73,54,34]],
  ['Kręcony kurier', 0.91, 0.92, 1.16, 0.83, 0.30, 0.95, 0.55, 1.2, 1.12, [119,76,53], [32,26,24], [65,48,30]],
  ['Surowy kapitan', 1.12, 1.22, 1.00, 1.11, 0.75, 0.20, 0.95, 0.6, 0.92, [188,132,99], [54,40,31], [104,112,92]],
  ['Smukły pilot', 0.85, 0.86, 1.12, 0.87, 0.35, 0.85, 0.55, 1.2, 1.12, [231,183,153], [48,37,32], [77,104,116]],
  ['Długowłosy handlarz', 0.98, 1.04, 1.06, 1.07, 0.50, 0.72, 0.80, 0.8, 1.24, [177,121,90], [37,29,25], [78,65,41]],
  ['Siwy urzędnik', 1.03, 0.92, 0.92, 1.02, 0.25, 0.25, 1.00, 0.7, 0.90, [215,166,135], [116,106,94], [91,112,101]],
  ['Ogółony mechanik', 1.16, 1.08, 1.04, 1.14, 0.62, 0.56, 0.85, 1.0, 1.00, [146,93,64], [34,27,24], [72,53,32]],
  ['Zaczesany bankier', 0.96, 1.16, 0.95, 0.96, 0.24, 0.40, 0.75, 0.7, 0.92, [208,156,121], [66,43,33], [82,91,63]],
];
// Szerokość i wysokość twarzy, fryzura, zarost, szerokość oczu, kąt brwi, szerokość ust.
const cechy = [
  null,
  [1.13, 0.94, 'krotkie', 1, 0.08, 0.12, 1.10],
  [0.98, 1.10, 'zaczes', 2, -0.04, 0.18, 0.95],
  [1.05, 1.00, 'dlugie', 3, 0.02, -0.12, 1.12],
  [1.10, 1.03, 'lyse', 0, 0.05, 0.15, 1.05],
  [0.94, 0.98, 'loki', 0, 0.10, -0.10, 1.03],
  [1.06, 0.96, 'krotkie', 1, -0.07, 0.25, 0.92],
  [0.90, 1.12, 'zaczes', 0, -0.02, -0.08, 0.90],
  [1.00, 1.06, 'dlugie', 1, 0.05, 0.07, 1.08],
  [1.02, 1.04, 'zaczes', 0, -0.05, -0.18, 0.98],
  [1.15, 0.92, 'lyse', 2, 0.08, 0.20, 1.15],
  [0.98, 1.07, 'krotkie', 0, 0.00, -0.14, 0.92],
];
const MESKIE = Object.fromEntries(profile.map(([nazwa, szczeka, broda, policzki, nos, asymetria, usmiech, wiek, przedzialek, dlugosc, skora, wlosy, oczy], i) => [
  `smugler${String(i + 1).padStart(2, '0')}`,
  { nazwa: `Wędrowiec · ${nazwa}`, szczeka, broda, policzki, nos, asymetria, usmiech, wiek, przedzialek, dlugosc, skora, wlosy, oczy,
    cechy: cechy[i] && (([szerokosc, wysokosc, fryzura, zarost, oczy, brwi, usta]) => ({ szerokosc, wysokosc, fryzura, zarost, oczy, brwi, usta }))(cechy[i]) },
]));
// Kobiece portrety mają własne proporcje, fryzury i kolory.
const kobiety = [
  ['Kasztanowe fale', 0.94, 0.94, 1.08, 0.95, 0.35, 0.8, 'falowane', 1.00, 0.97, 1.02, 0.05, 0.08, 1.02, [214,164,132], [88,48,30], [107,83,44]],
  ['Czarny bob', 0.88, 0.89, 1.02, 0.86, 0.45, 0.6, 'bob', 0.95, 0.94, 0.98, 0.00, 0.18, 0.94, [225,181,151], [31,25,24], [65,78,79]],
  ['Miedziane loki', 1.02, 0.98, 1.16, 1.11, 0.48, 0.95, 'loki', 1.06, 1.00, 0.97, 0.09, -0.10, 1.12, [231,179,148], [151,70,37], [90,104,57]],
  ['Wysoki kok', 0.95, 1.08, 0.96, 1.12, 0.22, 0.35, 'kok', 0.99, 1.08, 1.04, -0.05, 0.20, 0.91, [175,116,82], [41,29,25], [76,61,38]],
  ['Krótka platyna', 0.99, 0.93, 1.10, 0.92, 0.34, 0.58, 'krotkie', 1.00, 0.96, 0.97, 0.06, -0.12, 0.94, [219,175,148], [175,161,139], [84,113,123]],
  ['Długi warkocz', 1.03, 1.02, 1.10, 1.03, 0.50, 0.68, 'warkocz', 1.04, 1.02, 1.01, 0.02, 0.12, 1.08, [135,85,58], [39,28,23], [81,61,35]],
  ['Prosta grzywka', 0.85, 0.85, 0.97, 0.80, 0.28, 0.40, 'grzywka', 0.96, 1.04, 0.94, 0.08, -0.16, 0.90, [225,182,151], [46,31,26], [72,65,41]],
  ['Srebrne fale', 0.97, 1.02, 1.10, 1.10, 0.60, 0.50, 'falowane', 1.12, 0.99, 1.05, -0.02, 0.05, 1.06, [197,146,112], [150,143,134], [77,106,111]],
  ['Zaczesana asymetria', 1.05, 1.04, 0.98, 1.17, 0.65, 0.32, 'zaczes', 1.01, 1.06, 1.03, -0.06, 0.22, 1.02, [163,104,73], [55,35,27], [91,96,59]],
  ['Bujne afro', 1.06, 0.98, 1.18, 1.20, 0.40, 0.86, 'afro', 1.02, 0.98, 1.04, 0.08, -0.04, 1.13, [105,65,45], [29,23,22], [65,47,29]],
  ['Długi blond', 0.91, 1.04, 1.03, 0.91, 0.33, 0.91, 'dlugie', 1.16, 1.05, 0.98, 0.02, -0.07, 1.04, [233,185,151], [158,112,62], [87,111,75]],
  ['Prosty ciemny bob', 1.00, 0.96, 1.07, 1.02, 0.42, 0.75, 'bob', 0.97, 0.96, 1.05, -0.03, 0.10, 1.08, [189,133,98], [46,30,26], [90,72,41]],
];
const ZENSKIE = Object.fromEntries(kobiety.map(([nazwa, szczeka, broda, policzki, nos, asymetria, usmiech, fryzura, dlugosc, szerokosc, wysokosc, oczySzer, brwi, usta, skora, wlosy, oczy], i) => [
  `portretka${String(i + 1).padStart(2, '0')}`,
  { nazwa: `Wędrowczyni · ${nazwa}`, plec: 'k', szczeka, broda, policzki, nos, asymetria, usmiech, wiek: 0.75, przedzialek: 0.9, dlugosc, skora, wlosy, oczy,
    cechy: { szerokosc, wysokosc, fryzura, zarost: 0, oczy: oczySzer, brwi, usta } },
]));
export const TWARZE = { ...MESKIE, ...ZENSKIE };
