// Prowizoryczne pulpity mostka ISD (do czasu teł): pulpity bez gotowej grafiki rysowane szablonem (obudowa SVG z
// wyciętymi strefami) w uproszczonym układzie — tylko najważniejsze funkcje. Elementy (suwaki, osłonięte przyciski)
// z wzoru pulpitu (isd-elementy), jak na pulpitach z tłem.
// Mostek: 6 pulpitów poziomych (ściana mostka) i po 6 pionowych w lewym i prawym doku (pionowy = pół szerokości).
// Poziomy 3840×2160 na pełny ekran (cover, jak szablony *_4k.svg): elementy tylko w części wspólnej kadrów 16:10, 4:3
// i 21:9 (x 480…3360, y 257…1903). Pionowy 1920×2160: wyznacznikiem jest wysokość (cały pulpit, boki — tło sceny).
// Wiązania: tekst elementu starej konsoli (początek tekstu wystarczy) — ta sama mechanika i rozkazy; bez wiązania
// element działa lokalnie („bez mechaniki”).

// Obchód mostka: ściana (6 poziomych), prawy dok, lewy dok.
export const OBCHOD_ISD = ['L1', 'L3', 'L5', 'L6', 'P3', 'P4', 'PP1', 'PP2', 'PP3', 'PP4', 'PP5', 'PP6', 'LP6', 'LP5', 'LP4', 'LP3', 'LP2', 'LP1'];

// ------------------------------------------------------------------------------------------- geometria
const prost = (x, y, w, h, rx) => ({ t: 'rect', x, y, w, h, rx });
const kolo = (cx, cy, r) => ({ t: 'circle', cx, cy, r });
const POZ = { W: 3840, H: 2160 }, PION = { W: 1920, H: 2160 };
// obudowa: rama i dwie płyty (górna z ekranami, dolna z przyciskami), jak na wzorze pulpitu
const OBUD_POZ = [['ramka', prost(440, 210, 2960, 1740, 40)], ['plyta', prost(500, 280, 2840, 920, 20)], ['plyta', prost(500, 1250, 2840, 630, 20)]];
const OBUD_PION = [['ramka', prost(40, 40, 1840, 2080, 40)], ['plyta', prost(100, 110, 1720, 1170, 20)], ['plyta', prost(100, 1330, 1720, 720, 20)]];

function poziomy(d) {
  const el = [];
  const dodaj = (kod, r, strefa, opis, napis) => el.push({ kod, r, strefa, opis, ...(napis ? { napis } : {}) });
  if (d.SL) dodaj('SL', 'suwak', prost(560, 360, 110, 760, 14), d.SL[0]);
  if (d.SP) dodaj('SP', 'suwak', prost(3170, 360, 110, 760, 14), d.SP[0]);
  // ekrany: jeden szeroki, dwa (duży + mniejszy) albo trzy (duży + dwa węższe)
  const ekr = ['E1', 'E2', 'E3'].filter((k) => d[k]);
  const pola = ekr.length === 1 ? [[740, 2360]] : ekr.length === 2 ? [[740, 1340], [2140, 960]] : [[740, 1340], [2140, 465], [2635, 465]];
  const hE = d.A ? 680 : 780;
  ekr.forEach((k, i) => dodaj(k, 'ekran', prost(pola[i][0], 340, pola[i][1], hE, 36), d[k][0]));
  (d.A || []).forEach(([opis], i, t) => dodaj(`A${i + 1}`, 'lampa', kolo(1920 + (i - (t.length - 1) / 2) * 190, 1110, 36), opis));
  (d.K || []).forEach(([napis, , opis], i) => dodaj(`K${i + 1}`, 'klawisz', prost(590 + (i % 5) * 410, 1310 + Math.floor(i / 5) * 180, 380, 150, 12), opis || napis.replace(/\n/g, ' '), napis));
  if (d.R1) dodaj('R1', 'oslona', prost(2770, 1300, 160, 250, 12), d.R1[0]);
  if (d.R2) dodaj('R2', 'oslona', prost(3060, 1300, 160, 250, 12), d.R2[0]);
  if (d.T1) dodaj('T1', 'przelacznik', prost(2815, 1630, 70, 180, 8), d.T1[0]);
  if (d.T2) dodaj('T2', 'przelacznik', prost(3105, 1630, 70, 180, 8), d.T2[0]);
  return el;
}

function pionowy(d) {
  const el = [];
  const dodaj = (kod, r, strefa, opis, napis) => el.push({ kod, r, strefa, opis, ...(napis ? { napis } : {}) });
  if (d.SL) dodaj('SL', 'suwak', prost(170, 220, 110, 880, 14), d.SL[0]);
  if (d.SP) dodaj('SP', 'suwak', prost(1640, 220, 110, 880, 14), d.SP[0]);
  if (d.E1) dodaj('E1', 'ekran', prost(350, 170, 1220, d.A ? 900 : 1040, 40), d.E1[0]);
  (d.A || []).forEach(([opis], i, t) => dodaj(`A${i + 1}`, 'lampa', kolo(960 + (i - (t.length - 1) / 2) * 200, 1170, 36), opis));
  // dolna płyta: 2 kolumny × 3 rzędy miejsc; klawisze po kolei, osłonięty przycisk i przełącznik razem w następnym miejscu
  const miejsce = (i) => [190 + (i % 2) * 790, 1390 + Math.floor(i / 2) * 215];
  const K = d.K || [];
  K.forEach(([napis, , opis], i) => { const [x, y] = miejsce(i); dodaj(`K${i + 1}`, 'klawisz', prost(x, y, 750, 175, 12), opis || napis.replace(/\n/g, ' '), napis); });
  if (d.R1 || d.T1) {
    const [x, y] = miejsce(K.length + (K.length % 2 ? 0 : 0));
    // osłona wyższa niż rząd — miejsce na dole płyty (ostatni rząd)
    const yy = Math.min(y, 1790);
    if (d.R1) dodaj('R1', 'oslona', prost(x + 140, yy, 160, 230, 12), d.R1[0]);
    if (d.T1) dodaj('T1', 'przelacznik', prost(x + 480, yy + 30, 70, 180, 8), d.T1[0]);
  }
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
  // poziome (ściana mostka; L1, L3, L5, L6 mają tła)
  P3: { typ: 'H', nazwa: 'Kontrola ognia', miejsce: 'ściana mostka · 5', konsola: 'Kontrola ognia',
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
  P4: { typ: 'H', nazwa: 'Radar', miejsce: 'ściana mostka · 6', konsola: 'Radar',
    SL: ['zasięg radaru (maks.)', 'suwak: maksymalny zasięg radaru'], SP: ['czułość odbiornika (maks.)', 'suwak: maksymalna czułość odbiornika'],
    E1: ['radar: sylwetka ISD w środku, kontakty, tory', 'EKRAN RADARU'],
    E2: ['zagrożenia lewej burty', 'LISTA ZAGROŻEŃ LEWEJ BURTY'], E3: ['zagrożenia prawej burty', 'LISTA ZAGROŻEŃ PRAWEJ BURTY'],
    K: [['SKALA\n12 KM', 'skala: 12 km'], ['SKALA\n30 KM', 'skala: 30 km'], ['SKALA\n60 KM', 'skala: 60 km'], ['POKAŻ\nTORY', 'pokaż tory'], ['PROGNOZY\nTORÓW', 'pokaż prognozy torów'],
      ['OZNACZ\nKONTAKT', 'oznacz kontakt'], ['ŚLEDŹ\nKONTAKT', 'śledź kontakt (tor)'], ['ALARM\nZBLIŻENIA', 'ALARM ZBLIŻENIA'], ['TRYB\nAKTYWNY', 'tryb aktywny (emisja)'], ['TRYB\nBIERNY', 'tryb bierny (nasłuch)']],
    R1: ['osłonięty: WZMOCNIJ NADAJNIK (zasięg)', 'wzmocnij nadajnik (zasięg)'],
    T1: ['synchronizacja z kontrolą ognia (przydział celów)', 'synchronizacja z kontrolą ognia (przydział celów)'],
    T2: ['synchronizacja IFF z konsolą myśliwców', 'synchronizacja IFF z konsolą myśliwców'] },
  // lewy dok
  LP5: { typ: 'V', nazwa: 'Turbolasery · bateria lewa', miejsce: 'lewy dok · 5', ...NAPISY_TL('lewej', 'Lewa', 'lewej') },
  LP6: { typ: 'V', nazwa: 'Sensory', miejsce: 'lewy dok · 6', konsola: 'Sensory',
    SL: ['moc skanu (maks.)', 'suwak: maksymalna moc skanu'], SP: ['zasięg skanu nadprzestrzeni J (koszt k·J^1,618)', 'suwak: zasięg J skanu nadprzestrzeni'],
    E1: ['skan: przestrzeń normalna i nadprzestrzeń', 'EKRAN SKANU'],
    K: [['SKANUJ', 'SKANUJ'], ['SKAN Hz\nCELU', 'skan Hz celu (wybór grupy)'], ['Hz CELU →\nKONTR. OGNIA', 'wyślij Hz celu do kontroli ognia'], ['Hz CELU →\nOSŁONY', 'wyślij Hz celu do konsoli osłon'],
      ['ZAKŁÓCANIE', 'zakłócanie (walka elektroniczna)']],
    R1: ['osłonięty: WZMOCNIJ SKAN NADPRZESTRZENI', 'wzmocnij skan nadprzestrzeni'],
    T1: ['tryb aktywny (emisja) / bierny', 'tryb aktywny (emisja)'] },
  LP1: { typ: 'V', nazwa: 'Kontrola uszkodzeń', miejsce: 'lewy dok · 1', SL: ['priorytet napraw'], SP: ['moc ekip naprawczych'], E1: ['sekcje kadłuba: uszkodzenia, pożary, ekipy naprawcze'],
    A: [['uszkodzenia krytyczne'], ['pożar na pokładzie'], ['ekipy w drodze']],
    K: [['EKIPA\nDO SEKCJI'], ['GAŚ\nPOŻAR'], ['ODCIĘCIE\nSEKCJI'], ['RAPORT\nSTRAT']], R1: ['osłonięty: ZAMKNIJ GRODZIE'], T1: ['naprawy automatyczne'] },
  LP2: { typ: 'V', nazwa: 'Grawitacja i blokada', miejsce: 'lewy dok · 2', konsola: 'Grawitacja',
    SL: ['siła pola pokładowego (maks.)', 'suwak: maksymalna siła pola pokładowego'], SP: ['moc blokady Anchor/Lock (maks.)', 'suwak: maksymalna moc blokady'],
    E1: ['blokada: referencja, pozycja, stabilność', 'EKRAN: REFERENCJA'],
    K: [['WYBIERZ\nODNIESIENIE', 'wybierz ciało / punkt odniesienia'], ['USTAW\nPOZYCJĘ', 'ustaw pozycję względem odniesienia'], ['TRYB\nANCHOR/LOCK', 'tryb Anchor / Lock'], ['WYRÓWNAJ\nPOLE', 'wyrównaj pole w sekcjach']],
    R1: ['osłonięty: ZAŁÓŻ / ZWOLNIJ BLOKADĘ', 'ZAŁÓŻ / ZWOLNIJ BLOKADĘ'], T1: ['synchronizacja z reaktorem (zasilanie pokładowe)', 'synchronizacja z reaktorem'] },
  LP3: { typ: 'V', nazwa: 'Hipernapęd', miejsce: 'lewy dok · 3', SL: ['przydział mocy do hipernapędu'], SP: ['skan nadprzestrzeni (zasięg)'], E1: ['trasa skoku, wyliczenie komputera nawigacyjnego, ETA'],
    A: [['wyliczanie'], ['gotowy do skoku'], ['napęd w nadprzestrzeni']],
    K: [['WYLICZ\nSKOK'], ['ANULUJ\nWYLICZENIE'], ['CEL\nSKOKU'], ['FLOTA\nW SKOKU']], R1: ['osłonięty: SKOK'], T1: ['awaryjne wyjście ze skoku'] },
  LP4: { typ: 'V', nazwa: 'Łączność', miejsce: 'lewy dok · 4', SL: ['moc nadajnika'], SP: ['czułość odbiornika'], E1: ['łączność: kanały, wiadomości floty, holonet'],
    A: [['wiadomość przychodząca'], ['kanał szyfrowany'], ['zakłócenia']],
    K: [['ODBIERZ'], ['NADAJ'], ['KANAŁ\nFLOTY'], ['KANAŁ\nOGÓLNY'], ['SZYFRUJ'], ['ALARM\nOGÓLNY']] },
  // prawy dok
  PP1: { typ: 'V', nazwa: 'Kontrola lotów', miejsce: 'prawy dok · 1', SL: ['tempo podejść'], SP: ['odstęp lądowań'], E1: ['ruch przy hangarze: podejścia, kolejka lądowań, starty'],
    A: [['hangar wolny'], ['podejście'], ['zakaz lądowań']],
    K: [['ZGODA NA\nLĄDOWANIE'], ['ZGODA NA\nSTART'], ['KOLEJKA'], ['WSTRZYMAJ\nRUCH'], ['PROMIEŃ\nNAPROWADZ.'], ['ALARM\nHANGARU']] },
  PP2: { typ: 'V', nazwa: 'Promienie ściągające', miejsce: 'prawy dok · 2', SL: ['moc lewego promienia'], SP: ['moc prawego promienia'], E1: ['promienie ściągające: cele w zasięgu, chwyt, holowanie'],
    A: [['cel uchwycony'], ['przeciążenie'], ['holowanie']],
    K: [['CHWYĆ\nCEL'], ['PUŚĆ\nCEL'], ['HOLUJ'], ['DO\nHANGARU']], R1: ['osłonięty: UNIERUCHOM CEL'], T1: ['awaryjne zwolnienie'] },
  PP3: { typ: 'V', nazwa: 'Działa jonowe', miejsce: 'prawy dok · 3', konsola: 'Kontrola ognia',
    SL: ['natężenie wiązki jonowej', 'suwak: natężenie wiązki jonowej'],
    E1: ['stan baterii i dział jonowych', 'stan baterii i dział jonowych'],
    K: [['CEL DZIAŁ\nJONOWYCH', 'przydziel cel działom jonowym'], ['OBEZWŁADNIENIE', 'tryb: obezwładnienie'], ['WYRÓWNAJ\nNA CEL', 'wyrównaj baterie na cel'], ['TEMPO\n= REAKTOR', 'równaj tempo ognia z mocą reaktora']],
    R1: ['osłonięty: WZMOCNIJ DZIAŁA JONOWE', 'wzmocnij działa jonowe'], T1: ['synchronizacja z konsolą sensorów', 'synchronizacja z konsolą sensorów'] },
  PP4: { typ: 'V', nazwa: 'Obrona punktowa', miejsce: 'prawy dok · 4', konsola: 'Turbolasery',
    SL: ['kąt pokrycia dziobowych działek', 'suwak: kąt pokrycia dziobowych działek PDLC'], SP: ['kąt pokrycia rufowych działek', 'suwak: kąt pokrycia rufowych działek PDLC'],
    E1: ['sektory obrony punktowej, nadlatujące myśliwce'],
    K: [['WZM.\nDZIÓB', 'wzmocnij dziobowe działka PDLC'], ['WZM.\nRUFA', 'wzmocnij rufowe działka PDLC'], ['WZM.\nLEWE', 'wzmocnij lewe boczne działka PDLC'], ['WZM.\nPRAWE', 'wzmocnij prawe boczne działka PDLC'],
      ['WZM.\nDÓŁ', 'wzmocnij dolne działka PDLC'], ['IFF\nMYŚLIWCE', 'synchronizacja lewych PDLC z konsolą myśliwców']] },
  PP5: { typ: 'V', nazwa: 'Turbolasery · bateria prawa', miejsce: 'prawy dok · 5', ...NAPISY_TL('prawej', 'Prawa', 'prawej') },
  PP6: { typ: 'V', nazwa: 'Myśliwce', miejsce: 'prawy dok · 6', konsola: 'Myśliwce',
    SL: ['liczba kluczy do poderwania (maks.)', 'suwak: maksymalna liczba kluczy do poderwania'], SP: ['tempo taśmociągu (maks.)', 'suwak: maksymalne tempo taśmociągu'],
    E1: ['piloci, załoga, taśmociąg', 'EKRAN: PILOCI'],
    K: [['START', 'START'], ['START\nLEWY', 'start klucza (lewy pokład)'], ['START\nPRAWY', 'start klucza (prawy pokład)'], ['PRZECHWYĆ', 'kurs przechwycenia'],
      ['POWRÓT\nLEWY', 'powrót do hangaru (lewy pokład)'], ['POWRÓT\nPRAWY', 'powrót do hangaru (prawy pokład)']] },
};

// Pulpity prowizoryczne: { id: { W, H, typ, prowizorka, elementy } } i wiązania { id: { konsola, e: { kod: tekst } } }.
export const PROWIZORKA_ISD = {};
export const WIAZANIA_PROWIZORKA = {};
for (const [id, d] of Object.entries(DEF)) {
  const H = d.typ === 'H';
  PROWIZORKA_ISD[id] = { ...(H ? POZ : PION), typ: d.typ, nazwa: d.nazwa, miejsce: d.miejsce, prowizorka: true, wzor: true, tresc: 2,
    obudowa: H ? OBUD_POZ : OBUD_PION, elementy: H ? poziomy(d) : pionowy(d) };
  const e = {};
  for (const k of ['SL', 'SP', 'E1', 'E2', 'E3', 'R1', 'R2', 'T1', 'T2']) if (d[k]?.[1]) e[k] = d[k][1];
  (d.A || []).forEach((x, i) => { if (x[1]) e[`A${i + 1}`] = x[1]; });
  (d.K || []).forEach((x, i) => { if (x[1]) e[`K${i + 1}`] = x[1]; });
  if (d.konsola) WIAZANIA_PROWIZORKA[id] = { konsola: d.konsola, e };
}
