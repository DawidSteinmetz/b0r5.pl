// Prowizoryczne pulpity mostka ISD (do czasu teł): pulpity bez gotowej grafiki rysowane szablonem (obudowa SVG z
// wyciętymi strefami) w uproszczonym układzie — tylko najważniejsze funkcje. Poziomy 1200×896: suwaki po bokach, 1–3
// ekrany u góry, rząd lampek, do 15 klawiszy z napisami, 2 osłonięte przyciski i 2 przełączniki na dole. Pionowy 600×896:
// suwaki, ekran, lampki, do 6 klawiszy (albo 4 + osłonięty przycisk + przełącznik).
// Wiązania: tekst elementu starej konsoli (początek tekstu wystarczy) — ta sama mechanika i rozkazy; bez wiązania
// element działa lokalnie („bez mechaniki”).

// ------------------------------------------------------------------------------------------- geometria
const prost = (x, y, w, h, rx) => ({ t: 'rect', x, y, w, h, rx });
const kolo = (cx, cy, r) => ({ t: 'circle', cx, cy, r });

function poziomy(d) {
  const el = [];
  const dodaj = (kod, r, strefa, opis, napis) => el.push({ kod, r, strefa, opis, ...(napis ? { napis } : {}) });
  if (d.SL) dodaj('SL', 'suwak', prost(72, 128, 40, 277, 6), d.SL[0]);
  if (d.SP) dodaj('SP', 'suwak', prost(1088, 128, 40, 277, 6), d.SP[0]);
  // ekrany: jeden szeroki, dwa (duży + szeroki) albo trzy (duży + dwa węższe)
  const ekr = ['E1', 'E2', 'E3'].filter((k) => d[k]);
  const pola = ekr.length === 1 ? [[140, 920]] : ekr.length === 2 ? [[140, 470], [640, 420]] : [[140, 470], [640, 205], [855, 205]];
  ekr.forEach((k, i) => dodaj(k, 'ekran', prost(pola[i][0], 80, pola[i][1], 350, 26), d[k][0]));
  (d.A || []).forEach(([opis], i, t) => dodaj(`A${i + 1}`, 'lampa', kolo(600 + (i - (t.length - 1) / 2) * 110, 470, 16), opis));
  (d.K || []).forEach(([napis, , opis], i) => dodaj(`K${i + 1}`, 'klawisz', prost(76 + (i % 5) * 168, 576 + Math.floor(i / 5) * 80, 150, 64, 4), opis || napis.replace(/\n/g, ' '), napis));
  if (d.R1) dodaj('R1', 'oslona', prost(939, 576, 72, 96, 6), d.R1[0]);
  if (d.R2) dodaj('R2', 'oslona', prost(1049, 576, 72, 96, 6), d.R2[0]);
  if (d.T1) dodaj('T1', 'przelacznik', prost(959, 712, 32, 72, 3), d.T1[0]);
  if (d.T2) dodaj('T2', 'przelacznik', prost(1069, 712, 32, 72, 3), d.T2[0]);
  return el;
}

function pionowy(d) {
  const el = [];
  const dodaj = (kod, r, strefa, opis, napis) => el.push({ kod, r, strefa, opis, ...(napis ? { napis } : {}) });
  if (d.SL) dodaj('SL', 'suwak', prost(62, 120, 36, 270, 6), d.SL[0]);
  if (d.SP) dodaj('SP', 'suwak', prost(502, 120, 36, 270, 6), d.SP[0]);
  if (d.E1) dodaj('E1', 'ekran', prost(120, 90, 360, 300, 26), d.E1[0]);
  (d.A || []).forEach(([opis], i, t) => dodaj(`A${i + 1}`, 'lampa', kolo(300 + (i - (t.length - 1) / 2) * 90, 450, 16), opis));
  (d.K || []).forEach(([napis, , opis], i) => dodaj(`K${i + 1}`, 'klawisz', prost(70 + (i % 2) * 240, 574 + Math.floor(i / 2) * 74, 220, 60, 4), opis || napis.replace(/\n/g, ' '), napis));
  if (d.R1) dodaj('R1', 'oslona', prost(144, 722, 72, 96, 6), d.R1[0]);
  if (d.T1) dodaj('T1', 'przelacznik', prost(374, 730, 32, 72, 3), d.T1[0]);
  return el;
}

// ------------------------------------------------------------------------------------------- pulpity
// [opis (podpowiedź), wiązanie]; klawisze: [napis, wiązanie, opis].
const NAPISY_TL = (b, B, burta) => ({
  konsola: 'Turbolasery',
  SL: [`Hz ${burta} baterii turbolaserów (tylko stopnie natywne)`, `suwak: maksymalna częstotliwość ${b} baterii turbolaserów`],
  E1: [`bateria ${B}: siatka żył 60 × 60, aktywne żyły = Hz`, `WYBRANA BATERIA ${B.toUpperCase()}`],
  A: [1, 2, 3, 4].map((n) => [`turbolaser ${burta === 'lewej' ? 'lewy' : 'prawy'} ${n} (8 luf)`, `Turbolaser ${burta === 'lewej' ? 'lewy' : 'prawy'} ${n}`])
    .concat([[`${B} bateria jonowa`, `${B} bateria jonowa`]]),
  K: [['WYRÓWNAJ\nBATERIE', 'wyrównaj baterie'], ['RÓWNAJ Hz\nZ REAKTOREM', 'równaj częstotliwość z reaktorem'],
    ['SYNC\nOSŁONY', `synchronizacja ${b} baterii z ${b === 'lewej' ? 'lewym' : 'prawym'} generatorem osłon`, `synchronizacja ${burta} baterii z generatorem osłon tej burty`],
    ['SYNC KONTR.\nOGNIA', `synchronizacja ${b} baterii z kontrolą ognia`], ['SYNC\nSENSORY', 'synchronizacja z konsolą sensorów (Hz celów)']],
  R1: [`osłonięty: WZMOCNIJ ${burta.toUpperCase()} BATERIĘ`, `wzmocnij ${b === 'lewej' ? 'lewą' : 'prawą'} baterię turbolaserów`],
});

const DEF = {
  P1: { typ: 'H', ...NAPISY_TL('lewej', 'Lewa', 'lewej') },
  P2: { typ: 'H', ...NAPISY_TL('prawej', 'Prawa', 'prawej') },
  P3: { typ: 'H', konsola: 'Kontrola ognia',
    SL: ['tempo ognia lewej baterii (maks.)', 'suwak: maksymalne tempo ognia lewej baterii'],
    SP: ['tempo ognia prawej baterii (maks.)', 'suwak: maksymalne tempo ognia prawej baterii'],
    E1: ['siatka taktyczna: wskazanie celu', 'wskazanie celu: siatka taktyczna'],
    E2: ['stan baterii i dział jonowych', 'stan baterii i dział jonowych'],
    K: [['CEL\nLEWEJ', 'przydziel cel lewej baterii', 'przydziel cel lewej baterii'], ['BLOKADA\nLEWEJ', 'blokada celu lewej baterii'],
      ['SALWA\nLEWA', 'tryb: salwa (lewa bateria)'], ['ZAPOROWY\nLEWA', 'tryb: ogień zaporowy (lewa bateria)'], ['WYRÓWNAJ\nNA CEL', 'wyrównaj baterie na cel'],
      ['CEL\nPRAWEJ', 'przydziel cel prawej baterii', 'przydziel cel prawej baterii'], ['BLOKADA\nPRAWEJ', 'blokada celu prawej baterii'],
      ['SALWA\nPRAWA', 'tryb: salwa (prawa bateria)'], ['ZAPOROWY\nPRAWA', 'tryb: ogień zaporowy (prawa bateria)'], ['TEMPO\n= REAKTOR', 'równaj tempo ognia z mocą reaktora']],
    R1: ['osłonięty: WZMOCNIJ SALWĘ', 'wzmocnij salwę'],
    T1: ['synchronizacja z konsolą sensorów', 'synchronizacja z konsolą sensorów'],
    T2: ['synchronizacja IFF z myśliwcami', 'synchronizacja z konsolą dowodzenia myśliwcami (IFF)'] },
  P4: { typ: 'H', konsola: 'Radar',
    SL: ['zasięg radaru (maks.)', 'suwak: maksymalny zasięg radaru'], SP: ['czułość odbiornika (maks.)', 'suwak: maksymalna czułość odbiornika'],
    E1: ['radar: sylwetka ISD w środku, kontakty, tory', 'EKRAN RADARU'],
    E2: ['zagrożenia lewej burty', 'LISTA ZAGROŻEŃ LEWEJ BURTY'], E3: ['zagrożenia prawej burty', 'LISTA ZAGROŻEŃ PRAWEJ BURTY'],
    K: [['SKALA\n12 KM', 'skala: 12 km'], ['SKALA\n30 KM', 'skala: 30 km'], ['SKALA\n60 KM', 'skala: 60 km'], ['POKAŻ\nTORY', 'pokaż tory'], ['PROGNOZY\nTORÓW', 'pokaż prognozy torów'],
      ['OZNACZ\nKONTAKT', 'oznacz kontakt'], ['ŚLEDŹ\nKONTAKT', 'śledź kontakt (tor)'], ['ALARM\nZBLIŻENIA', 'ALARM ZBLIŻENIA'], ['TRYB\nAKTYWNY', 'tryb aktywny (emisja)'], ['TRYB\nBIERNY', 'tryb bierny (nasłuch)']],
    R1: ['osłonięty: WZMOCNIJ NADAJNIK (zasięg)', 'wzmocnij nadajnik (zasięg)'],
    T1: ['synchronizacja z kontrolą ognia (przydział celów)', 'synchronizacja z kontrolą ognia (przydział celów)'],
    T2: ['synchronizacja IFF z konsolą myśliwców', 'synchronizacja IFF z konsolą myśliwców'] },
  P5: { typ: 'H', konsola: 'Sensory',
    SL: ['moc skanu (maks.)', 'suwak: maksymalna moc skanu'], SP: ['zasięg skanu nadprzestrzeni J (koszt k·J^1,618)', 'suwak: zasięg J skanu nadprzestrzeni'],
    E1: ['skan: przestrzeń normalna i nadprzestrzeń', 'EKRAN SKANU'], E2: ['widmo Hz grup celów, wykryte skany wroga', 'EKRAN: WIDMO Hz'],
    K: [['SKANUJ', 'SKANUJ'], ['SKAN Hz\nCELU', 'skan Hz celu (wybór grupy)'], ['Hz CELU →\nKONTR. OGNIA', 'wyślij Hz celu do kontroli ognia'], ['Hz CELU →\nOSŁONY', 'wyślij Hz celu do konsoli osłon'],
      ['WYRÓWNAJ\nCZUŁOŚĆ', 'wyrównaj czułość sensorów'], ['TRYB\nAKTYWNY', 'tryb aktywny (emisja)'], ['TRYB\nBIERNY', 'tryb bierny (nasłuch)'], ['ZAKŁÓCANIE', 'zakłócanie (walka elektroniczna)']],
    R1: ['osłonięty: WZMOCNIJ SKAN NADPRZESTRZENI', 'wzmocnij skan nadprzestrzeni'],
    T1: ['synchronizacja z nawigacją (prognoza wyjścia)', 'synchronizacja z konsolą nawigacji (prognoza wyjścia)'],
    T2: ['synchronizacja z kontrolą ognia (cele)', 'synchronizacja z kontrolą ognia (cele)'] },
  P6: { typ: 'H', konsola: 'Myśliwce',
    SL: ['liczba kluczy do poderwania (maks.)', 'suwak: maksymalna liczba kluczy do poderwania'], SP: ['tempo taśmociągu (maks.)', 'suwak: maksymalne tempo taśmociągu'],
    E1: ['piloci, załoga, taśmociąg', 'EKRAN: PILOCI'], E2: ['taśmociąg lewego pokładu: kolejka i ETA', 'taśmociąg lewego pokładu'], E3: ['taśmociąg prawego pokładu: kolejka i ETA', 'taśmociąg prawego pokładu'],
    K: [['START', 'START'], ['START\nLEWY', 'start klucza (lewy pokład)'], ['START\nPRAWY', 'start klucza (prawy pokład)'], ['ROZKAZ\nKLUCZA', 'rozkaz klucza'], ['PRZECHWYĆ', 'kurs przechwycenia'],
      ['WSTRZYMAJ\nZAWRÓĆ', 'wstrzymaj / zawróć'], ['POWRÓT\nLEWY', 'powrót do hangaru (lewy pokład)'], ['POWRÓT\nPRAWY', 'powrót do hangaru (prawy pokład)'], ['WEZWIJ\nZAŁOGĘ', 'wezwij załogę i pilotów'], ['ALARM\nŻÓŁTY', 'ALARM: żółty'],
      ['ALARM\nNORMALNY', 'ALARM: normalny'], ['ALARM\nCZERWONY', 'ALARM: czerwony']],
    R1: ['osłonięty: WZMOCNIJ TAŚMOCIĄG LEWY', 'wzmocnij taśmociąg lewego pokładu'], R2: ['osłonięty: WZMOCNIJ TAŚMOCIĄG PRAWY', 'wzmocnij taśmociąg prawego pokładu'],
    T1: ['synchronizacja IFF z kontrolą ognia', 'synchronizacja IFF z kontrolą ognia'], T2: ['synchronizacja z sensorami (Hz celów)', 'synchronizacja z sensorami (Hz celów)'] },

  // pionowe
  LP1: { typ: 'V', SL: ['priorytet napraw'], SP: ['moc ekip naprawczych'], E1: ['sekcje kadłuba: uszkodzenia, pożary, ekipy naprawcze'],
    A: [['uszkodzenia krytyczne'], ['pożar na pokładzie'], ['ekipy w drodze']],
    K: [['EKIPA\nDO SEKCJI'], ['GAŚ\nPOŻAR'], ['ODCIĘCIE\nSEKCJI'], ['RAPORT\nSTRAT']], R1: ['osłonięty: ZAMKNIJ GRODZIE'], T1: ['naprawy automatyczne'] },
  LP2: { typ: 'V', konsola: 'Grawitacja',
    SL: ['siła pola pokładowego (maks.)', 'suwak: maksymalna siła pola pokładowego'], SP: ['moc blokady Anchor/Lock (maks.)', 'suwak: maksymalna moc blokady'],
    E1: ['blokada: referencja, pozycja, stabilność', 'EKRAN: REFERENCJA'],
    K: [['WYBIERZ\nODNIESIENIE', 'wybierz ciało / punkt odniesienia'], ['USTAW\nPOZYCJĘ', 'ustaw pozycję względem odniesienia'], ['TRYB\nANCHOR/LOCK', 'tryb Anchor / Lock'], ['WYRÓWNAJ\nPOLE', 'wyrównaj pole w sekcjach']],
    R1: ['osłonięty: ZAŁÓŻ / ZWOLNIJ BLOKADĘ', 'ZAŁÓŻ / ZWOLNIJ BLOKADĘ'], T1: ['synchronizacja z reaktorem (zasilanie pokładowe)', 'synchronizacja z reaktorem'] },
  LP3: { typ: 'V', SL: ['przydział mocy do hipernapędu'], SP: ['skan nadprzestrzeni (zasięg)'], E1: ['trasa skoku, wyliczenie komputera nawigacyjnego, ETA'],
    A: [['wyliczanie'], ['gotowy do skoku'], ['napęd w nadprzestrzeni']],
    K: [['WYLICZ\nSKOK'], ['ANULUJ\nWYLICZENIE'], ['CEL\nSKOKU'], ['FLOTA\nW SKOKU']], R1: ['osłonięty: SKOK'], T1: ['awaryjne wyjście ze skoku'] },
  LP4: { typ: 'V', SL: ['moc nadajnika'], SP: ['czułość odbiornika'], E1: ['łączność: kanały, wiadomości floty, holonet'],
    A: [['wiadomość przychodząca'], ['kanał szyfrowany'], ['zakłócenia']],
    K: [['ODBIERZ'], ['NADAJ'], ['KANAŁ\nFLOTY'], ['KANAŁ\nOGÓLNY'], ['SZYFRUJ'], ['ALARM\nOGÓLNY']] },
  PP1: { typ: 'V', SL: ['tempo podejść'], SP: ['odstęp lądowań'], E1: ['ruch przy hangarze: podejścia, kolejka lądowań, starty'],
    A: [['hangar wolny'], ['podejście'], ['zakaz lądowań']],
    K: [['ZGODA NA\nLĄDOWANIE'], ['ZGODA NA\nSTART'], ['KOLEJKA'], ['WSTRZYMAJ\nRUCH'], ['PROMIEŃ\nNAPROWADZ.'], ['ALARM\nHANGARU']] },
  PP2: { typ: 'V', SL: ['moc lewego promienia'], SP: ['moc prawego promienia'], E1: ['promienie ściągające: cele w zasięgu, chwyt, holowanie'],
    A: [['cel uchwycony'], ['przeciążenie'], ['holowanie']],
    K: [['CHWYĆ\nCEL'], ['PUŚĆ\nCEL'], ['HOLUJ'], ['DO\nHANGARU']], R1: ['osłonięty: UNIERUCHOM CEL'], T1: ['awaryjne zwolnienie'] },
  PP3: { typ: 'V', konsola: 'Kontrola ognia',
    SL: ['natężenie wiązki jonowej', 'suwak: natężenie wiązki jonowej'],
    E1: ['stan baterii i dział jonowych', 'stan baterii i dział jonowych'],
    K: [['CEL DZIAŁ\nJONOWYCH', 'przydziel cel działom jonowym'], ['OBEZWŁADNIENIE', 'tryb: obezwładnienie'], ['WYRÓWNAJ\nNA CEL', 'wyrównaj baterie na cel'], ['TEMPO\n= REAKTOR', 'równaj tempo ognia z mocą reaktora']],
    R1: ['osłonięty: WZMOCNIJ DZIAŁA JONOWE', 'wzmocnij działa jonowe'], T1: ['synchronizacja z konsolą sensorów', 'synchronizacja z konsolą sensorów'] },
  PP4: { typ: 'V', konsola: 'Turbolasery',
    SL: ['kąt pokrycia dziobowych działek', 'suwak: kąt pokrycia dziobowych działek PDLC'], SP: ['kąt pokrycia rufowych działek', 'suwak: kąt pokrycia rufowych działek PDLC'],
    E1: ['sektory obrony punktowej, nadlatujące myśliwce'],
    K: [['WZM.\nDZIÓB', 'wzmocnij dziobowe działka PDLC'], ['WZM.\nRUFA', 'wzmocnij rufowe działka PDLC'], ['WZM.\nLEWE', 'wzmocnij lewe boczne działka PDLC'], ['WZM.\nPRAWE', 'wzmocnij prawe boczne działka PDLC'],
      ['WZM.\nDÓŁ', 'wzmocnij dolne działka PDLC'], ['IFF\nMYŚLIWCE', 'synchronizacja lewych PDLC z konsolą myśliwców']] },
};

// Pulpity prowizoryczne: { id: { W, H, typ, prowizorka, elementy } } i wiązania { id: { konsola, e: { kod: tekst } } }.
export const PROWIZORKA_ISD = {};
export const WIAZANIA_PROWIZORKA = {};
for (const [id, d] of Object.entries(DEF)) {
  const H = d.typ === 'H';
  PROWIZORKA_ISD[id] = { W: H ? 1200 : 600, H: 896, typ: d.typ, prowizorka: true, elementy: H ? poziomy(d) : pionowy(d) };
  const e = {};
  for (const k of ['SL', 'SP', 'E1', 'E2', 'E3', 'R1', 'R2', 'T1', 'T2']) if (d[k]?.[1]) e[k] = d[k][1];
  (d.A || []).forEach((x, i) => { if (x[1]) e[`A${i + 1}`] = x[1]; });
  (d.K || []).forEach((x, i) => { if (x[1]) e[`K${i + 1}`] = x[1]; });
  if (d.konsola) WIAZANIA_PROWIZORKA[id] = { konsola: d.konsola, e };
}
