// Pulpity pilotów ISD: 18 kluczy TIE („Klucz 1” … „Klucz 18”) i 6 eskadr po 3 klucze („Eskadra 1” … „Eskadra 6”,
// eskadra N = klucze 3N−2 … 3N). Zawsze telefonowe (mostek_isd_warstwy.js ukladTelefonu): u góry kwadratowy ekran,
// pod nim kwadraty. Identyfikator pulpitu = nazwa stanowiska pilota (przydział jak dotąd: „Klucz N” / „Eskadra N”),
// mechanika — ta sama co w starych konsolach Klucz / Eskadra (konsole.js), po tekstach elementów.

// figury i rozkazy klucza (teksty z konsole.js FIGURY) → [kod, napis, barwa]
const FIGURY = [
  ['PROSTO', 'PROSTO', 'szary'],
  ['łagodnie w lewo', 'ŁAGODNIE\nW LEWO', 'bialy'], ['łagodnie w prawo', 'ŁAGODNIE\nW PRAWO', 'bialy'],
  ['ostro w lewo', 'OSTRO\nW LEWO', 'bialy'], ['ostro w prawo', 'OSTRO\nW PRAWO', 'bialy'],
  ['beczka w lewo', 'BECZKA\nW LEWO', 'blekitny'], ['beczka w prawo', 'BECZKA\nW PRAWO', 'blekitny'],
  ['zygzak', 'ZYGZAK', 'blekitny'], ['burst', 'BURST', 'blekitny'],
  ['rozejście klucza w lewo', 'ROZEJŚCIE\nW LEWO', 'blekitny'], ['rozejście klucza w prawo', 'ROZEJŚCIE\nW PRAWO', 'blekitny'],
  ['zwarcie szyku', 'ZWARCIE\nSZYKU', 'blekitny'],
  ['spirala asa', 'SPIRALA\nASA', 'granat'], ['skok cieniowy', 'SKOK\nCIENIOWY', 'granat'],
  ['pętla', 'PĘTLA', 'bursztyn'], ['split-S', 'SPLIT-S', 'bursztyn'], ['atak z nurkowania', 'NURKO-\nWANIE', 'bursztyn'],
  ['nożyce', 'NOŻYCE', 'bursztyn'], ['ogon', 'OGON', 'bursztyn'], ['przelot przez cel', 'PRZELOT', 'bursztyn'],
];
const ROZKAZY_KLUCZA = [
  ['eskorta wskazanej jednostki', 'ESKORTA', 'zielony'], ['patrol', 'PATROL', 'zielony'], ['ochrona okrętu', 'OCHRONA\nOKRĘTU', 'zielony'],
  ['skan z bliska', 'SKAN', 'zielony'], ['powrót do hangaru', 'POWRÓT', 'czerwony'],
];

// Rzędy przycisków pod ekranem, 5 kolumn, lustrzanie wokół środka (ukladTelefonu; null — puste pole): rozkazy z PROSTO
// w środku, zakręty (ostro / łagodnie) z POWROTEM w środku, rozejścia i beczki ze zwarciem szyku, burst / pętla / zygzak,
// figury ataku.
const wierszeFigur = (powrot, rozkazy, srodek5 = [null, 'F9', 'F15', 'F8', null]) => [rozkazy,
  ['F4', 'F2', powrot, 'F3', 'F5'], ['F10', 'F6', 'F12', 'F7', 'F11'], srodek5, ['F18', 'F19', 'F20', 'F16', 'F17']];

// element w kolejności podania (strefa tylko porządkuje; układ telefonu liczy własne miejsca)
const el = (lista) => lista.map(([kod, r, opis, napis, barwa], i) => ({ kod, r, opis, strefa: { t: 'rect', x: i * 10, y: 0, w: 10, h: 10, rx: 0 },
  ...(napis ? { napis } : {}), ...(barwa ? { barwa } : {}), ...(r === 'ekran' ? { dotyk: 1 } : {}) }));
// lampka klucza: bez kliknięcia (w starej konsoli klik przełącza klucz albo otwiera zbliżenie — tu pulpit jest stały);
// świeci kolorem stanu (gotowy, w locie, powrót), zgaszona w hangarze i po stracie
const lampa = (tekst) => (j, s, w) => { const x = w[tekst] || w[Object.keys(w).find((k) => k.startsWith(tekst))]; return x ? { ...x, klik: null, wl: x.wl ?? (!!x.kolor && !['#2a2a80', '#999999'].includes(x.kolor)) } : null; };

// Eskadra: lampka klucza startuje go z hangaru, ATAK — gdy nikt nie leci — startuje całą eskadrę.
const kluczEskadry = (s, j, nr) => (s.klucze || []).find((k) => k.nr === nr && k.strona === j.strona && !k.ai);
const gotowy = (k) => !!k && k.stan === 'hangar' && k.start_za_s == null;
const startuj = (akcje, k) => akcje.rozkaz({ klucz_id: k.id, kod: 'start', pulpit: 'Eskadra' });
const lampaStartu = (tekst, nr) => (j, s, w, akcje) => { const x = lampa(tekst)(j, s, w), k = kluczEskadry(s, j, nr);
  return x && gotowy(k) ? { ...x, etykieta: `${x.etykieta || `Klucz ${nr}`} (dotknij — START)`, klik: () => startuj(akcje, k) } : x; };
const atakEskadry = (od) => (j, s, w, akcje) => { const moje = [od, od + 1, od + 2].map((nr) => kluczEskadry(s, j, nr)).filter(Boolean), hangar = moje.filter(gotowy);
  const start = hangar.length > 0 && !moje.some((k) => ['w_locie', 'powrot'].includes(k.stan));
  return { ...w['ATAK ESKADRY'], ...(start ? { etykieta: `START eskadry: ${hangar.length} kluczy z hangaru`, klik: () => hangar.forEach((k) => startuj(akcje, k)) } : {}) }; };

export const KLUCZE_ISD = Array.from({ length: 18 }, (_, i) => `Klucz ${i + 1}`);
export const ESKADRY_ISD = Array.from({ length: 6 }, (_, i) => `Eskadra ${i + 1}`);
export const MYSLIWCE_ISD = [...ESKADRY_ISD, ...KLUCZE_ISD];

export const PULPITY_MYSLIWCOW = {};
export const WIAZANIA_MYSLIWCOW = {};

for (const [i, id] of KLUCZE_ISD.entries()) {
  const nr = i + 1, figury = FIGURY.map(([t, n, b], k) => [`F${k + 1}`, t, n, b]), rozk = ROZKAZY_KLUCZA.map(([t, n, b], k) => [`R${k + 1}`, t, n, b]);
  PULPITY_MYSLIWCOW[id] = { id, nazwa: `pilot prowadzący TIE`, miejsce: `hangar · eskadra ${Math.ceil(nr / 3)}`,
    wiersze: [['L1', 'L2', 'K1', 'F13', 'F14'], ...wierszeFigur('R5', ['R3', 'R4', 'F1', 'R1', 'R2'])],
    elementy: el([
      ['E1', 'ekran', 'ekran klucza: klucz w środku, okręgi 2 / 10 / 30 km (dotknięcie zmienia skalę), kurs, cele, okręt macierzysty'],
      ['L1', 'lampa', 'stan klucza: maszyny, pilot, ranga, rozkaz, figura (kolor = lampa klucza)'],
      ['L2', 'lampa', 'Hz klucza i prędkość'],
      ['K1', 'klawisz', 'START (w hangarze, gdy gotowy) · ATAK (w locie)', 'START\nATAK', 'zielony'],
      ...rozk.map(([kod, t, n, b]) => [kod, 'klawisz', t, n, b]),
      ...figury.map(([kod, t, n, b]) => [kod, 'klawisz', t, n, b]),
    ]) };
  WIAZANIA_MYSLIWCOW[id] = { konsole: [id], e: {
    E1: 'EKRAN KLUCZA', L1: lampa('KLUCZ N'),
    L2: 'odczyt: Hz klucza', K1: 'START (gdy gotowy)',
    ...Object.fromEntries([...rozk, ...figury].map(([kod, t]) => [kod, t])) } };
}

for (const [i, id] of ESKADRY_ISD.entries()) {
  const nr = i + 1, od = 3 * nr - 2;
  const rozk = [['K1', 'ATAK ESKADRY', 'START\nATAK', 'zielony'], ['K2', 'przechwycenie', 'PRZE-\nCHWYĆ', 'zielony'], ['K3', 'patrol', 'PATROL', 'zielony'],
    ['K4', 'eskorta', 'ESKORTA', 'zielony'], ['K5', 'skan eskadry', 'SKAN', 'zielony'], ['K6', 'ochrona okrętu', 'OCHRONA\nOKRĘTU', 'zielony'],
    ['K7', 'powrót eskadry', 'POWRÓT', 'czerwony']];
  const figury = FIGURY.map(([t, n, b], k) => [`F${k + 1}`, t, n, b]);
  PULPITY_MYSLIWCOW[id] = { id, nazwa: `dowódca eskadry TIE`, miejsce: `hangar · dowódca eskadry · klucze ${od}–${od + 2}`,
    wiersze: [['L1', 'L2', 'L3', 'L4'], ['F13', 'K1', 'K2', 'F14'], ...wierszeFigur('K7', ['K6', 'K5', 'F1', 'K4', 'K3'])],
    elementy: el([
      ['E1', 'ekran', 'ekran eskadry: środek eskadry w środku, okręgi 5 / 15 / 40 km, 3 klucze z kursami, okręt macierzysty, cele'],
      ['L1', 'lampa', 'eskadra: klucze w locie'],
      ['L2', 'lampa', `klucz ${od}: stan i start`], ['L3', 'lampa', `klucz ${od + 1}: stan i start`], ['L4', 'lampa', `klucz ${od + 2}: stan i start`],
      ...rozk.map(([kod, t, n, b]) => [kod, 'klawisz', `${t} (cała eskadra)`, n, b]),
      ...figury.map(([kod, t, n, b]) => [kod, 'klawisz', `${t} (każdy klucz eskadry w locie)`, n, b]),
    ]) };
  WIAZANIA_MYSLIWCOW[id] = { konsole: [id], e: {
    E1: 'EKRAN ESKADRY', L1: lampa('ESKADRA N'), ...Object.fromEntries([1, 2, 3].map((k) => [`L${k + 1}`, lampaStartu(`Klucz ${k} · start za mm:ss`, od + k - 1)])),
    ...Object.fromEntries([...rozk, ...figury].map(([kod, t]) => [kod, t])), K1: atakEskadry(od) } };
}
