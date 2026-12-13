// Układ ładowni statku kuriera: wspólny dla szablonów, podglądu i (później) gry. Metry; x w prawo w dół, y w lewo w dół.
// SKALA: px na metr w poprzek ekranu na obrazach (dwa razy większe niż plansze postaci, gdzie człowiek ma 96 px).
export const SKALA = 41.5 * Math.SQRT2 * 2;
export const SALA = { w: 1920, h: 1080, sx: 780, sy: 296, dl: 11, szer: 7.5, wys: 2.7,      // sx, sy: narożnik ścian (0, 0) na obrazie
  szafki: [1.5, 4.6, 7.7], okna: [2.9, 6.0, 9.1], stojak: 6.0, zebraX: [0.35, 10.2], zebraY: [0.2, 2.95, 4.95, 7.4], drzwi: 3.95, stoly: [1.6, 6.2],
  fotele: { x0: 3.4, co: 1.05, n: 6 }, rzedy: [2.35, 5.35], rampa: 3.85, rampaSzer: 2.6 };
// Punkt podłogi (x, y) na wysokości h → piksel obrazu ładowni.
export const naObraz = (x, y, h = 0) => [SALA.sx + (x - y) * 83, SALA.sy + (x + y) * 41.5 - h * SKALA * Math.sqrt(0.75)];
// Plansza części 1536 × 1024, pola 256 × 256. id: bryła w szablonie, (sx, sy): punkt zaczepienia w polu, S: skala (px na metr).
const F = { S: SKALA, sx: 128, sy: 206 }, M = (S) => ({ S, sx: 128, sy: 128 });
export const CZESCI = [
  { n: 'fotel_przod', id: 1, kol: 0, rz: 0, ...F, sy: 222 }, { n: 'palak_dol', id: 2, kol: 1, rz: 0, ...F, sy: 222 }, { n: 'palak_gora', id: 4, kol: 2, rz: 0, ...F, sy: 222 }, { n: 'fotel_tyl_palak_dol', id: 8, kol: 3, rz: 0, ...F, sy: 222 }, { n: 'fotel_tyl_palak_gora', id: 9, kol: 4, rz: 0, ...F, sy: 222 }, { n: 'skrzynia', id: 23, kol: 5, rz: 0, ...M(250) },
  { n: 'pistolet_blastech', id: 10, kol: 0, rz: 1, ...M(560) }, { n: 'pistolet_sorosuub', id: 11, kol: 1, rz: 1, ...M(600) }, { n: 'karabin_blastech', id: 12, kol: 2, rz: 1, ...M(290) }, { n: 'wibronoz', id: 13, kol: 3, rz: 1, ...M(640) }, { n: 'lornetka', id: 14, kol: 4, rz: 1, ...M(680) }, { n: 'skaner', id: 15, kol: 5, rz: 1, ...M(440) },
  { n: 'wydobywak', id: 16, kol: 0, rz: 2, ...M(400) }, { n: 'ladowarka_sloneczna', id: 17, kol: 1, rz: 2, ...M(400) }, { n: 'medpakiet', id: 18, kol: 2, rz: 2, ...M(560) }, { n: 'plecak', id: 19, kol: 3, rz: 2, ...M(270) },
  { n: 'magazynek_pistolet', id: 20, kol: 0, rz: 3, ...M(1150) }, { n: 'magazynek_karabin', id: 21, kol: 1, rz: 3, ...M(760) }, { n: 'datapad', id: 22, kol: 2, rz: 3, ...M(600) },
  { n: 'rampa', id: 24, kol: 4, rz: 2, sz: 2, wy: 2, S: SKALA, sx: 128, sy: 190 },
];
