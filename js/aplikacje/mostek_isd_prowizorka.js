// Pulpity mostka ISD po reformie (narzedzia/mostek/pulpity_isd_plan.xlsx): definicje L5, L6, P1–P6 i 12 konsol obrony
// punktowej — napisy, opisy i wiązania z mechaniką; grafika (tło z otworami) z mostek_isd_tla.js, także cudza (`grafika`).
// Bez tła — szablon SVG z wyciętymi strefami. Elementy (suwaki, osłonięte przyciski) z wzoru pulpitu (isd-elementy).
// Mostek: 12 pulpitów podwójnych na ścianie (L1–L6, P1–P6) i po 6 pojedynczych w lewym i prawym doku.
// Każdy pulpit to obraz 3840×2160 na pełny ekran (cover, jak szablony *_4k.svg): na jednych ekranach dopasowany
// wysokością, na innych szerokością; elementy tylko w części wspólnej kadrów 16:10, 4:3 i 21:9 (x 480…3360,
// y 257…1903), poza nią tło. Pojedynczy (typ 'V') ma pół szerokości podwójnego, stoi na środku, po bokach tło.
// Wiązania: tekst elementu starej konsoli (początek tekstu wystarczy) — ta sama mechanika i rozkazy; bez wiązania
// element działa lokalnie („bez mechaniki”).

// Obchód mostka: ściana (12 podwójnych), prawy dok, lewy dok.
export const OBCHOD_ISD = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6','PP1', 'PP2', 'PP3', 'PP4', 'PP5', 'PP6', 'LP6', 'LP5', 'LP4', 'LP3', 'LP2', 'LP1'];

// ------------------------------------------------------------------------------------------- geometria
// Szablon jak *_4k.svg pulpitów z tłem (narzedzia/mostek/wydruk/szablony/generuj_4k.js): ta sama obudowa i te same
// rozmiary elementów (suwak 110×880, lampa r 36, klawisz 220×115, przełącznik 70×160, osłona 76×170, ekrany r 40).
// Szablony SVG prowizorek: node narzedzia/mostek/wydruk/szablony/generuj_4k_prowizorka.mjs (z tych danych).
const prost = (x, y, w, h, rx) => ({ t: 'rect', x, y, w, h, rx });
const kolo = (cx, cy, r) => ({ t: 'circle', cx, cy, r });
const POZ = { W: 3840, H: 2160 }, PION = POZ;
export const STREFA_POZ = { x: 480, y: 257, w: 2880, h: 1646 }, STREFA_PION = STREFA_POZ;
// obudowa: rama i dwie płyty (górna z ekranami, dolna z przyciskami); pojedyncza: pół szerokości, na środku
export const OBUD_POZ = [['ramka', prost(500, 270, 2840, 1620, 40)], ['plyta', prost(540, 310, 2760, 1020, 16)], ['plyta', prost(540, 1370, 2760, 480, 16)]];
export const OBUD_PION = [['ramka', prost(1220, 270, 1400, 1620, 40)], ['plyta', prost(1260, 310, 1320, 1020, 16)], ['plyta', prost(1260, 1370, 1320, 480, 16)]];

function poziomy(d) {
  const el = [];
  const dodaj = (kod, r, strefa, opis, napis) => el.push({ kod, r, strefa, opis, ...(napis ? { napis } : {}) });
  // płyta górna: suwaki na zewnątrz, duży ekran w środku, mniejsze po bokach (jak L6); lampki pod lewym ekranem
  if (d.SL) dodaj('SL', 'suwak', prost(580, 380, 110, 880, 14), d.SL[0]);
  if (d.E2) dodaj('E2', 'ekran', prost(730, 370, 640, 640, 40), d.E2[0]);
  if (d.E1) dodaj('E1', 'ekran', prost(1450, 350, 940, 940, 40), d.E1[0]);
  if (d.E3) dodaj('E3', 'ekran', prost(2470, 370, 640, 640, 40), d.E3[0]);
  if (d.SP) dodaj('SP', 'suwak', prost(3150, 380, 110, 880, 14), d.SP[0]);
  (d.A || []).forEach(([opis], i) => dodaj(`A${i + 1}`, 'lampa', i < 3 ? kolo(850 + 200 * i, 1120, 36) : kolo(2590 + 200 * (i - 3), 1120, 36), opis));
  // płyta dolna: klawiatura 5 × 3, po prawej przełączniki nad osłoniętymi przyciskami
  (d.K || []).forEach(([napis, , opis], i) => dodaj(`K${i + 1}`, 'klawisz', prost(640 + 410 * (i % 5), 1410 + 135 * Math.floor(i / 5), 380, 115, 12), opis || napis.replace(/\n/g, ' '), napis));
  if (d.T1) dodaj('T1', 'przelacznik', prost(2930, 1420, 70, 160, 8), d.T1[0]);
  if (d.T2) dodaj('T2', 'przelacznik', prost(3100, 1420, 70, 160, 8), d.T2[0]);
  if (d.R1) dodaj('R1', 'oslona', prost(2927, 1640, 76, 170, 10), d.R1[0]);
  if (d.R2) dodaj('R2', 'oslona', prost(3097, 1640, 76, 170, 10), d.R2[0]);
  return el;
}

function pionowy(d) {
  const el = [];
  const dodaj = (kod, r, strefa, opis, napis) => el.push({ kod, r, strefa, opis, ...(napis ? { napis } : {}) });
  // płyta górna: suwaki na zewnątrz, ekran w środku, lampki pod ekranem
  if (d.SL) dodaj('SL', 'suwak', prost(1300, 380, 110, 880, 14), d.SL[0]);
  if (d.E1) dodaj('E1', 'ekran', prost(1450, 350, 940, d.A ? 760 : 940, 40), d.E1[0]);
  if (d.SP) dodaj('SP', 'suwak', prost(2430, 380, 110, 880, 14), d.SP[0]);
  (d.A || []).forEach(([opis], i, t) => dodaj(`A${i + 1}`, 'lampa', kolo(1920 + (i - (t.length - 1) / 2) * 180, 1210, 36), opis));
  // płyta dolna: klawiatura 3 × 3, po prawej osłonięty przycisk nad przełącznikiem
  (d.K || []).forEach(([napis, , opis], i) => dodaj(`K${i + 1}`, 'klawisz', prost(1300 + 360 * (i % 3), 1410 + 135 * Math.floor(i / 3), 340, 115, 12), opis || napis.replace(/\n/g, ' '), napis));
  if (d.R1) dodaj('R1', 'oslona', prost(2427, 1405, 76, 170, 10), d.R1[0]);
  if (d.T1) dodaj('T1', 'przelacznik', prost(2430, 1640, 70, 160, 8), d.T1[0]);
  return el;
}

// ------------------------------------------------------------------------------------------- pulpity
// ------------------------------------------------------------------------------------------- pulpity (reforma)
// Reforma mostka (narzedzia/mostek/pulpity_isd_plan.xlsx, 05|12|16): każda konsola — jeden porucznik, jedno zadanie.
// L1–L4 mają własne wiązania w mostek_isd.js; tutaj L5, L6, P1–P6 i 12 konsol obrony punktowej.
// `grafika` — której grafiki (tło z otworami i strefy) używa pulpit: reaktory P1–P3 — grafiki L1, Kontrola ognia —
// grafiki z 3 ekranami (P1), obrona — grafik LP5 / PP5 (ekran, suwak, 5 lampek, 5 klawiszy, osłona); domyślnie własna.
// [opis (podpowiedź), wiązanie]; klawisze: [napis, wiązanie, opis]. Wiązanie: tekst elementu starej konsoli (początek
// wystarczy) z `konsole`; bez wiązania element działa lokalnie („bez mechaniki”).
const DEF = {
  L5: { typ: 'H', grafika: 'P1', nazwa: 'Kontrola ognia', miejsce: 'ściana mostka · 5', konsole: ['Kontrola ognia', 'Turbolasery'],
    SL: ['Hz lewej baterii: 4 wieżyczki × 900 Hz (8 luf × 100 Hz + 100 Hz chłodzenia)', 'suwak: maksymalna częstotliwość lewej baterii turbolaserów'],
    SP: ['Hz prawej baterii: 4 wieżyczki × 900 Hz', 'suwak: maksymalna częstotliwość prawej baterii turbolaserów'],
    E2: ['lewa bateria: 4 wieżyczki, siatka żył — aktywne żyły = Hz', 'WYBRANA BATERIA LEWA'],
    E1: ['radar z celami — cel wspólny oznaczony na L6', 'wskazanie celu: siatka taktyczna'],
    E3: ['prawa bateria: 4 wieżyczki, siatka żył — aktywne żyły = Hz', 'WYBRANA BATERIA PRAWA'],
    A: [['lewa bateria: salwa', 'tryb: salwa (lewa bateria)'], ['lewa bateria: pojedynczy strzał', 'tryb: pojedynczy strzał (lewa bateria)'],
      ['lewa bateria: ogień zaporowy', 'tryb: ogień zaporowy (lewa bateria)'], ['prawa bateria: salwa', 'tryb: salwa (prawa bateria)'],
      ['prawa bateria: pojedynczy strzał', 'tryb: pojedynczy strzał (prawa bateria)'], ['prawa bateria: ogień zaporowy', 'tryb: ogień zaporowy (prawa bateria)']],
    K: [['CEL\nLEWEJ', 'przydziel cel lewej baterii'], ['SALWA\nLEWA', 'tryb: salwa (lewa bateria)'], ['POJEDYNCZY\nLEWA', 'tryb: pojedynczy strzał (lewa bateria)'],
      ['ZAPOROWY\nLEWA', 'tryb: ogień zaporowy (lewa bateria)'], ['BLOKADA\nLEWEJ', 'blokada celu lewej baterii'],
      ['CEL\nPRAWEJ', 'przydziel cel prawej baterii'], ['SALWA\nPRAWA', 'tryb: salwa (prawa bateria)'], ['POJEDYNCZY\nPRAWA', 'tryb: pojedynczy strzał (prawa bateria)'],
      ['ZAPOROWY\nPRAWA', 'tryb: ogień zaporowy (prawa bateria)'], ['BLOKADA\nPRAWEJ', 'blokada celu prawej baterii'],
      ['WYRÓWNAJ\nNA CEL', 'wyrównaj baterie na cel'], ['WYRÓWNAJ\nBATERIE', 'wyrównaj baterie'], ['RÓWNAJ Hz\nZ REAKTOREM', 'równaj częstotliwość z reaktorem'],
      ['WZMOCNIJ\nOGIEŃ L', 'wzmocnij ogień lewej baterii'], ['WZMOCNIJ\nOGIEŃ P', 'wzmocnij ogień prawej baterii']],
    T1: ['synchronizacja z lewą baterią turbolaserów', 'synchronizacja z lewą baterią turbolaserów'],
    T2: ['synchronizacja z prawą baterią turbolaserów', 'synchronizacja z prawą baterią turbolaserów'],
    R1: ['osłonięty: WZMOCNIJ LEWĄ BATERIĘ', 'wzmocnij lewą baterię turbolaserów'], R2: ['osłonięty: WZMOCNIJ PRAWĄ BATERIĘ', 'wzmocnij prawą baterię turbolaserów'] },
  L6: { typ: 'H', nazwa: 'Radar', miejsce: 'ściana mostka · 6', konsole: ['Radar'],
    SL: ['zasięg radaru (maks.)', 'suwak: maksymalny zasięg radaru'], SP: ['czułość odbiornika (maks.)', 'suwak: maksymalna czułość odbiornika'],
    E2: ['zagrożenia lewej burty', 'LISTA ZAGROŻEŃ LEWEJ BURTY'], E1: ['radar: sylwetka ISD w środku, kontakty, tory — tu oznacza się cel wspólny', 'EKRAN RADARU'],
    E3: ['zagrożenia prawej burty', 'LISTA ZAGROŻEŃ PRAWEJ BURTY'],
    A: [['alarm zbliżenia', 'ALARM ZBLIŻENIA'], ['tryb aktywny (emisja)', 'tryb aktywny (emisja)'], ['tryb bierny (nasłuch)', 'tryb bierny (nasłuch)'],
      ['śledzenie kontaktu', 'śledź kontakt (tor)'], ['cele → kontrola ognia', 'synchronizacja z kontrolą ognia (przydział celów)'], ['IFF → myśliwce', 'synchronizacja IFF z konsolą myśliwców']],
    K: [['OKOLICA\n12 KM', 'skala: 12 km'], ['SKALA\n30 KM', 'skala: 30 km'], ['SKALA\n60 KM', 'skala: 60 km'], ['SKALA\nUKŁAD', , 'skala: cały układ (nowe)'],
      ['SKALA\nKWADRAT', , 'skala: kwadrat galaktyki (nowe)'],
      ['SKALA\nGALAKTYKA', , 'skala: galaktyka — to, co okręt zna (komputer pokładowy / HOLOLINK; nowe)'], ['OZNACZ\nKONTAKT', 'oznacz kontakt', 'oznacz kontakt = cel wspólny okrętu'],
      ['ŚLEDŹ\nKONTAKT', 'śledź kontakt (tor)'], ['POKAŻ\nTORY', 'pokaż tory'], ['PROGNOZY\nTORÓW', 'pokaż prognozy torów'],
      ['FILTR\nOKRĘTY', 'filtr: okręty'], ['FILTR\nMYŚLIWCE', 'filtr: klucze myśliwców'], ['FILTR\nPOCISKI', 'filtr: pociski i bolty'],
      ['TRYB\nAKTYWNY', 'tryb aktywny (emisja)'], ['TRYB\nBIERNY', 'tryb bierny (nasłuch)']],
    T1: ['synchronizacja z kontrolą ognia (przydział celów)', 'synchronizacja z kontrolą ognia (przydział celów)'],
    T2: ['synchronizacja IFF z konsolą myśliwców', 'synchronizacja IFF z konsolą myśliwców'],
    R1: ['osłonięty: WZMOCNIJ NADAJNIK (zasięg)', 'wzmocnij nadajnik (zasięg)'], R2: ['osłonięty: WZMOCNIJ ODBIORNIK (czułość)', 'wzmocnij odbiornik (czułość)'] },
  P4: { typ: 'H', nazwa: 'Hiperprzestrzeń', miejsce: 'ściana mostka · 10',
    SL: ['moc hipernapędu (nowe)'], SP: ['zasięg wyliczenia skoku (nowe)'],
    E2: ['baza celów: KOMPUTER POKŁADOWY (zawsze) · HOLOLINK (tylko planety, które okręt może widzieć)'],
    E1: ['mapa galaktyki — nawigacja jak w aplikacji Mapa galaktyki (nowe)'], E3: ['trasa skoku, czas, ETA (nowe)'],
    K: [['KOMPUTER\nPOKŁADOWY', , 'cele z komputera pokładowego'], ['HOLOLINK', , 'cele z HOLOLINK (z widocznością planet)'], ['WYBIERZ\nCEL'], ['WYLICZ\nSKOK'], ['ANULUJ'],
      ['POPRZEDNI\nCEL'], ['NASTĘPNY\nCEL'], ['TRASA\nNA MAPIE'], ['ZGODA\nKAPITANA', , 'skok wymaga zgody kapitana'], ['RAPORT\nSKOKU']],
    T1: ['awaryjne wyjście ze skoku'], T2: ['blokada skoku w walce'], R1: ['osłonięty: SKOK'] },
  P5: { typ: 'H', nazwa: 'Kontrola jonu', miejsce: 'ściana mostka · 11', konsole: ['Kontrola ognia', 'Turbolasery'],
    SL: ['natężenie wiązki jonowej', 'suwak: natężenie wiązki jonowej'], SP: ['Hz prawej wieży jonowej (nowe)'],
    E2: ['lewa wieża jonowa', 'Lewa bateria jonowa'], E1: ['radar z celami — cel wspólny z L6', 'wskazanie celu: siatka taktyczna'], E3: ['prawa wieża jonowa', 'Prawa bateria jonowa'],
    A: [['lewa wieża jonowa', 'Lewa bateria jonowa'], ['tryb: obezwładnienie', 'tryb: obezwładnienie (działa jonowe)'], ['cele z sensorów', 'synchronizacja z konsolą sensorów'],
      ['prawa wieża jonowa', 'Prawa bateria jonowa'], ['IFF myśliwców', 'synchronizacja z konsolą dowodzenia myśliwcami (IFF)'], ['ogień ciągły (nowe)']],
    K: [['CEL Z\nRADARU', 'przydziel cel działom jonowym'], ['OBEZWŁAD-\nNIENIE', 'tryb: obezwładnienie'], ['WYRÓWNAJ\nNA CEL', 'wyrównaj baterie na cel'],
      ['TEMPO\n= REAKTOR', 'równaj tempo ognia z mocą reaktora'], ['WZMOCNIJ\nJONY', 'wzmocnij działa jonowe'],
      ['OGIEŃ\nLEWA'], ['OGIEŃ\nPRAWA'], ['SALWA\nOBU WIEŻ'], ['WSTRZYMAJ\nOGIEŃ'], ['RAPORT\nTRAFIEŃ'],
      ['CEL:\nOSŁONY', , 'trafienie zbija osłony celu'], ['CEL:\nSILNIKI'], ['CEL:\nBROŃ'], ['CEL:\nREAKTOR'], ['SYNC\nWIEŻ']],
    T1: ['synchronizacja z konsolą sensorów', 'synchronizacja z konsolą sensorów'], T2: ['synchronizacja IFF z myśliwcami', 'synchronizacja z konsolą dowodzenia myśliwcami (IFF)'],
    R1: ['osłonięty: WZMOCNIJ DZIAŁA JONOWE', 'wzmocnij działa jonowe'], R2: ['osłonięty: OGIEŃ CIĄGŁY (nowe)'] },
  P6: { typ: 'H', nazwa: 'Zarządzanie myśliwcami', miejsce: 'ściana mostka · 12', konsole: ['Myśliwce'],
    SL: ['klucze do poderwania (maks.; 18 kluczy × 4 TIE)', 'suwak: maksymalna liczba kluczy do poderwania'], SP: ['tempo taśmociągu (maks.)', 'suwak: maksymalne tempo taśmociągu'],
    E2: ['taśmociąg lewego pokładu: kolejka i ETA', 'taśmociąg lewego pokładu'], E1: ['piloci, załoga, klucze: hangar · w locie · walka · straty', 'EKRAN: PILOCI'],
    E3: ['taśmociąg prawego pokładu: kolejka i ETA', 'taśmociąg prawego pokładu'],
    A: [['alarm normalny (1 klucz gotowy)', 'ALARM: normalny'], ['alarm żółty (4 klucze gotowe)', 'ALARM: żółty'], ['alarm czerwony (wszystkie klucze)', 'ALARM: czerwony'],
      ['IFF z kontrolą ognia', 'synchronizacja IFF z kontrolą ognia'], ['cele z sensorów', 'synchronizacja z sensorami'], ['klucz bez rozkazu chroni okręt (nowe)']],
    K: [['START', 'START'], ['START\nLEWY', 'start klucza (lewy pokład)'], ['START\nPRAWY', 'start klucza (prawy pokład)'], ['PRZECHWYĆ', 'kurs przechwycenia'],
      ['ROZKAZ\nKLUCZA', 'rozkaz klucza', 'rozkaz klucza: patrol · ochrona · atak · skan'],
      ['CHROŃ\nOKRĘT', , 'rozkaz: chroń okręt (nowe)'], ['ATAK', , 'rozkaz: atak na cel wspólny (nowe)'], ['POWRÓT\nLEWY', 'powrót do hangaru (lewy pokład)'],
      ['POWRÓT\nPRAWY', 'powrót do hangaru (prawy pokład)'], ['WSTRZYMAJ\nZAWRÓĆ', 'wstrzymaj / zawróć'],
      ['ALARM\nNORMALNY', 'ALARM: normalny'], ['ALARM\nŻÓŁTY', 'ALARM: żółty'], ['ALARM\nCZERWONY', 'ALARM: czerwony'], ['WEZWIJ\nZAŁOGĘ', 'wezwij załogę i pilotów'],
      ['NASTĘPNY\nKLUCZ', , 'wybór klucza 1–18 (nowe)']],
    T1: ['synchronizacja IFF z kontrolą ognia', 'synchronizacja IFF z kontrolą ognia'], T2: ['synchronizacja z sensorami (Hz celów)', 'synchronizacja z sensorami (Hz celów)'],
    R1: ['osłonięty: WZMOCNIJ TAŚMOCIĄG LEWY', 'wzmocnij taśmociąg lewego pokładu'], R2: ['osłonięty: WZMOCNIJ TAŚMOCIĄG PRAWY', 'wzmocnij taśmociąg prawego pokładu'] },
};

// Reaktory pomocnicze P1–P3 na grafice reaktora głównego (kody elementów L1). Ciepło, żyły i przegrzanie — jak L1
// (mostek_isd.js); siatka E1 — moc tego reaktora.
const REAKTOR_POM = (nr, n, hz, siatka, nazwaR, suwak, wzm, sp, f, k) => ({ typ: 'H', grafika: 'L1', nazwa: n, miejsce: `ściana mostka · ${nr}`,
  konsole: ['Reaktory'], reaktor: { hz, siatka, nazwa: nazwaR, suwak },
  el: {
    E1: [`${nazwaR}: siatka ${siatka} lampek (maks. ${hz} Hz) — świeci tyle, ile mocy`],
    SL: [`moc reaktora (0–${hz} Hz)`, suwak], SP: sp,
    F1: f[0], F2: f[1], F3: f[2],
    A1: ['ciepło rdzenia: zielona / żółta / czerwona'], A2: ['dławienie rdzenia (70% mocy)'], L: ['rdzeń gotowy'],
    E3: ['podgląd przegrzania: ciepło, progi dławienia, przebieg'],
    ...Object.fromEntries(k.map(([napis, wiaz, opis], i) => [`K${i + 1}`, [opis || napis.replace(/\n/g, ' '), wiaz, napis]])),
    B1: ['START reaktora (nowe)', , 'START'], B2: ['STOP reaktora (nowe)', , 'STOP'], T: ['reaktor: WŁ / WYŁ (nowe)'],
    R1: [`osłonięty: WZMOCNIJ — ${nazwaR.toLowerCase()}`, wzm], R2: ['osłonięty: awaryjny zrzut ciepła'],
  } });
DEF.P1 = REAKTOR_POM(7, 'Reaktor uzbrojenia', 900, '30 × 30', 'Reaktor pomocniczy uzbrojenia', 'suwak: maksymalna moc reaktora pomocniczego uzbrojenia',
  'wzmocnij reaktor pomocniczy uzbrojenia', ['przydział mocy dla turbolaserów', 'suwak: przydział mocy dla turbolaserów'],
  [['przydział mocy dla dział jonowych', 'suwak: przydział mocy dla dział jonowych'], ['rezerwa mocy na salwę', 'suwak: rezerwa mocy na salwę'], ['rozdział rdzenia: broń', 'suwak: rozdział mocy rdzenia — broń']],
  [['WZMOCNIJ\nREAKTOR', 'wzmocnij reaktor pomocniczy uzbrojenia'], ['ZASIL\nLEWĄ', 'synchronizacja reaktora uzbrojenia z lewą baterią', 'zasilanie lewej baterii turbolaserów'],
    ['ZASIL\nPRAWĄ', 'synchronizacja reaktora uzbrojenia z prawą baterią', 'zasilanie prawej baterii turbolaserów'],
    ['SYNC\nZ RDZENIEM', 'synchronizacja reaktora uzbrojenia z reaktorem głównym'], ['WYRÓWNAJ\nBATERIE', 'wyrównaj zasilanie baterii'],
    ['WZM. LEWA\nBURTA', 'wzmocnij zasilanie lewej burty'], ['WZM. PRAWA\nBURTA', 'wzmocnij zasilanie prawej burty'],
    ['WYRÓWNAJ\nREAKTORY', 'wyrównaj obciążenie reaktorów'], ['WYRÓWNAJ\nMOC', 'wyrównaj dystrybucję mocy']]);
DEF.P2 = REAKTOR_POM(8, 'Reaktor osłon', 1800, '60 × 30', 'Przedni reaktor pomocniczy', 'suwak: moc przedniego reaktora pomocniczego',
  'wzmocnij przedni reaktor pomocniczy', ['przydział mocy dla osłon', 'suwak: przydział mocy dla osłon'],
  [['rozdział rdzenia: osłony', 'suwak: rozdział mocy rdzenia — osłony'], ['rezerwa mocy awaryjnej', 'suwak: rezerwa mocy awaryjnej'], ['przydział mocy dla hipernapędu', 'suwak: przydział mocy dla hipernapędu']],
  [['WZMOCNIJ\nREAKTOR', 'wzmocnij przedni reaktor pomocniczy'], ['SYSTEMY →\nPRZEDNI', 'przełącz systemy podstawowe na przedni reaktor'],
    ['SYNC GEN\n→ OSŁONY', 'synchronizacja generatora z konsolą osłon'], ['SYNC\nZ RDZENIEM', 'synchronizacja reaktora głównego z reaktorami pomocniczymi'],
    ['WZM. LEWA\nBURTA', 'wzmocnij zasilanie lewej burty'], ['WZM. PRAWA\nBURTA', 'wzmocnij zasilanie prawej burty'],
    ['WYRÓWNAJ\nREAKTORY', 'wyrównaj obciążenie reaktorów'], ['WYRÓWNAJ\nMOC', 'wyrównaj dystrybucję mocy'], ['ZASIL OBA\nGENERATORY', , 'zasilanie obu generatorów osłon (nowe)']]);
// Reaktor osłon ma dwa ogniwa po 30 × 30 lampek (maks. 900 Hz każde, razem 1800): dwa ekrany i dwa suwaki mocy
// (nastawy moc_przedni_1 / _2; moc_przedni — ich średnia, z niej liczy silnik walki). Przydział mocy dla osłon (SP)
// zjeżdża na fader dolnej płyty (mostek_isd_warstwy.js).
Object.assign(DEF.P2.el, {
  E1: ['ogniwo 1: siatka 30 × 30 lampek (maks. 900 Hz) — świeci tyle, ile mocy'],
  E2: ['ogniwo 2: siatka 30 × 30 lampek (maks. 900 Hz) — świeci tyle, ile mocy'],
  SL: ['moc ogniwa 1 (0–900 Hz)'], S2: ['moc ogniwa 2 (0–900 Hz)'],
});
DEF.P2.reaktor.ogniwa = { hz: 900, siatka: '30 × 30', nastawy: ['moc_przedni_1', 'moc_przedni_2'], razem: 'moc_przedni' };
DEF.P3 = REAKTOR_POM(9, 'Reaktor awaryjny silników', 900, '30 × 30', 'Zapasowy reaktor silników', 'suwak: moc zapasowego reaktora silników',
  'wzmocnij zapasowy reaktor silników', ['przydział mocy dla silników', 'suwak: przydział mocy dla silników jonowych'],
  [['rozdział rdzenia: silniki', 'suwak: rozdział mocy rdzenia — silniki'], ['rezerwa mocy awaryjnej', 'suwak: rezerwa mocy awaryjnej'], ['przydział mocy dla hipernapędu', 'suwak: przydział mocy dla hipernapędu']],
  [['WZMOCNIJ\nREAKTOR', 'wzmocnij zapasowy reaktor silników'], ['SILNIKI →\nZAPAS', 'przełącz silniki na zasilanie zapasowe'],
    ['SYNC\nŚRODKOWY', 'synchronizacja zapasowego reaktora z silnikiem głównym środkowym'], ['SYNC GEN\n→ SILNIKI', 'synchronizacja generatora z konsolą silników'],
    ['SYNC\nZ RDZENIEM', 'synchronizacja reaktora głównego z reaktorami pomocniczymi'], ['WYRÓWNAJ\nREAKTORY', 'wyrównaj obciążenie reaktorów'],
    ['WYRÓWNAJ\nMOC', 'wyrównaj dystrybucję mocy'], ['ZASIL\nMANEWROWE', , 'zasilanie silników manewrowych (nowe)'], ['ZASIL\nŚRODKOWY', , 'zasilanie środkowego silnika (nowe)']]);

// Obrona punktowa: 12 jednakowych konsol po 5 szybkich działek (LP1–LP6 lewa burta od dziobu, PP1–PP6 prawa), na grafice
// LP5 / PP5. Numery działek w grze: lewa 101–130, prawa 131–160 (narzedzia/mostek/dane/uzbrojenie.py). Suwak = rozpiętość
// stożka grupy PDLC tej części burty; ekran, lampki i klawisze działek — mostek_isd.js (OBRONA).
export const OBRONA_ISD = {};
for (const [b, burta, nr0, grupy] of [['L', 'lewa', 101, [['lewych przednich', 'lewe przednie'], ['lewych bocznych', 'lewe boczne'], ['rufowych', 'rufowe']]],
  ['P', 'prawa', 131, [['prawych przednich', 'prawe przednie'], ['prawych bocznych', 'prawe boczne'], ['rufowych', 'rufowe']]]]) {
  for (let i = 1; i <= 6; i++) {
    const id = `${b}P${i}`, od = nr0 + 5 * (i - 1), [gD, gM] = grupy[Math.floor((i - 1) / 2)];
    OBRONA_ISD[id] = { burta: b, nr: [od, od + 1, od + 2, od + 3, od + 4] };
    DEF[id] = { typ: 'V', grafika: `${b}P5`, nazwa: `Obrona ${b}${i}`, miejsce: `${burta === 'lewa' ? 'lewy' : 'prawy'} dok · ${i}`, konsole: ['Turbolasery'],
      SL: [`rozpiętość stożka działek ${od}–${od + 4} (grupa ${gM})`, `suwak: kąt pokrycia ${gD} działek PDLC`],
      E1: [`burta ${burta}: działka ${od}–${od + 4}, stożki ognia; dotyk na ekranie = centrum skupienia ognia`],
      A: [0, 1, 2, 3, 4].map((k) => [`działko ${od + k}: gotowe / wyłączone`]),
      K: [0, 1, 2, 3, 4].map((k) => [`DZIAŁKO\n${od + k}`, , `działko ${od + k}: włącz / wyłącz`]),
      R1: [`osłonięty: WZMOCNIJ DZIAŁKA (${gM})`, `wzmocnij ${gM} działka PDLC`] };
  }
}

// Pulpity: { id: { W, H, typ, grafika, prowizorka, elementy } } i wiązania { id: { konsole, e: { kod: tekst } } }.
export const PROWIZORKA_ISD = {};
export const WIAZANIA_PROWIZORKA = {};
export const REAKTORY_POM = {};
for (const [id, d] of Object.entries(DEF)) {
  const H = d.typ === 'H';
  const elementy = d.el ? Object.entries(d.el).map(([kod, [opis, , napis]]) => ({ kod, opis, ...(napis ? { napis } : {}) })) : H ? poziomy(d) : pionowy(d);
  PROWIZORKA_ISD[id] = { ...(H ? POZ : PION), typ: d.typ, grafika: d.grafika || id, nazwa: d.nazwa, miejsce: d.miejsce, prowizorka: true, wzor: true, tresc: 2,
    obudowa: H ? OBUD_POZ : OBUD_PION, elementy };
  const e = {};
  if (d.el) for (const [kod, [, w]] of Object.entries(d.el)) { if (w) e[kod] = w; }
  else {
    for (const k of ['SL', 'SP', 'E1', 'E2', 'E3', 'R1', 'R2', 'T1', 'T2']) if (d[k]?.[1]) e[k] = d[k][1];
    (d.A || []).forEach((x, i) => { if (x[1]) e[`A${i + 1}`] = x[1]; });
    (d.K || []).forEach((x, i) => { if (x[1]) e[`K${i + 1}`] = x[1]; });
  }
  if (d.konsole) WIAZANIA_PROWIZORKA[id] = { konsole: d.konsole, e };
  if (d.reaktor) REAKTORY_POM[id] = d.reaktor;
}
