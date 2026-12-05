// Prowizoryczne pulpity mostka ISD (do czasu teł): pulpity bez gotowej grafiki rysowane szablonem (obudowa SVG z
// wyciętymi strefami) w uproszczonym układzie — tylko najważniejsze funkcje. Elementy (suwaki, osłonięte przyciski)
// z wzoru pulpitu (isd-elementy), jak na pulpitach z tłem.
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
  // poziome (ściana mostka; wszystkie pulpity mają tła z gotowych grafik)
  L5: { typ: 'H', nazwa: 'Kontrola ognia', miejsce: 'ściana mostka · 5', konsola: 'Kontrola ognia',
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
  P4: { typ: 'H', nazwa: 'Radar', miejsce: 'ściana mostka · 10', konsola: 'Radar',
    SL: ['zasięg radaru (maks.)', 'suwak: maksymalny zasięg radaru'], SP: ['czułość odbiornika (maks.)', 'suwak: maksymalna czułość odbiornika'],
    E1: ['radar: sylwetka ISD w środku, kontakty, tory', 'EKRAN RADARU'],
    E2: ['zagrożenia lewej burty', 'LISTA ZAGROŻEŃ LEWEJ BURTY'], E3: ['zagrożenia prawej burty', 'LISTA ZAGROŻEŃ PRAWEJ BURTY'],
    K: [['SKALA\n12 KM', 'skala: 12 km'], ['SKALA\n30 KM', 'skala: 30 km'], ['SKALA\n60 KM', 'skala: 60 km'], ['POKAŻ\nTORY', 'pokaż tory'], ['PROGNOZY\nTORÓW', 'pokaż prognozy torów'],
      ['OZNACZ\nKONTAKT', 'oznacz kontakt'], ['ŚLEDŹ\nKONTAKT', 'śledź kontakt (tor)'], ['ALARM\nZBLIŻENIA', 'ALARM ZBLIŻENIA'], ['TRYB\nAKTYWNY', 'tryb aktywny (emisja)'], ['TRYB\nBIERNY', 'tryb bierny (nasłuch)']],
    R1: ['osłonięty: WZMOCNIJ NADAJNIK (zasięg)', 'wzmocnij nadajnik (zasięg)'],
    T1: ['synchronizacja z kontrolą ognia (przydział celów)', 'synchronizacja z kontrolą ognia (przydział celów)'],
    T2: ['synchronizacja IFF z konsolą myśliwców', 'synchronizacja IFF z konsolą myśliwców'] },
  // nowe podwójne (projekt: narzedzia/mostek/pulpity_isd_brakujace.xlsx) — na razie bez mechaniki
  P3: { typ: 'H', nazwa: 'Desant', miejsce: 'ściana mostka · 9',
    SL: ['promy w fali: ile Sentineli startuje rozkazem START FALI'], SP: ['odstęp startów w fali (0–60 s)'],
    E1: ['powierzchnia planety: miejsce desantu (dotyk), Sentinele w locie, oddziały, zakazy MG'],
    E2: ['hangar Sentineli: w hangarze / w locie / na powierzchni'], E3: ['oddziały: stan, XP, rozkaz i kolejka rozkazów'],
    A: [['hangar gotowy'], ['prom w locie'], ['zakaz desantu (MG)'], ['oddział w walce'], ['straty'], ['łączność z ziemią']],
    K: [['PLAN\nLOTU', , 'czasy lotu do wskazanego miejsca'], ['START\nSENTINELA', , 'start wybranego promu'], ['START\nFALI', , 'start tylu promów, ile na suwaku'],
      ['POWRÓT\nPROMU', , 'wybrany Sentinel wraca do hangaru'], ['POWRÓT\nWSZYSTKICH', , 'wszystkie Sentinele wracają'],
      ['NAPRZÓD'], ['ZAJMIJ\nPOZYCJĘ'], ['PRZECZESZ'], ['WYCOFAJ'], ['DO\nKOLEJKI', , 'następny rozkaz do kolejki (jak Shift)'],
      ['NASTĘPNA\nDRUŻYNA'], ['WSPARCIE\nZ ORBITY', , 'prośba o ostrzał przy drużynie (P2)'], ['ESKORTA', , 'prośba o myśliwce dla promów (PP6)'],
      ['PIERWSZY\nOFICER', , 'kapitan wyznacza zastępcę dowodzącego desantem'], ['RAPORT\nDESANTU']],
    T1: ['synchronizacja: cele oddziałów → cele P2 (wsparcie z orbity)'], T2: ['synchronizacja: każdy start promu zamawia eskortę (PP6)'],
    R1: ['osłonięty: DESANT CAŁĄ SIŁĄ'], R2: ['osłonięty: EWAKUACJA oddziałów'] },
  L6: { typ: 'H', nazwa: 'Flota', miejsce: 'ściana mostka · 6',
    SL: ['rozstaw szyku (ciasny…szeroki)'], SP: ['tempo zespołu (% najwolniejszej jednostki)'],
    E1: ['mapa floty: okręty zespołu, szyk, wektory, cele (dotyk)'], E2: ['jednostki: kadłub, osłony, rozkaz, odległość'], E3: ['rozkazy floty: bieżący, kolejka, gotowość do skoku'],
    A: [['w szyku'], ['jednostka uszkodzona'], ['brak łączności'], ['flota gotowa do skoku'], ['wróg w zasięgu'], ['rozkaz potwierdzony']],
    K: [['SZYK:\nKLIN'], ['SZYK:\nLINIA'], ['SZYK:\nOBRONNY'], ['SZYK:\nROZPROSZ'], ['TRZYMAJ\nSZYK'],
      ['ZA\nFLAGOWCEM'], ['ATAKUJ\nCEL'], ['OSŁANIAJ\nFLAGOWCA'], ['WOLNY\nOGIEŃ'], ['WSTRZYMAJ\nOGIEŃ'],
      ['WYBIERZ\nJEDNOSTKĘ'], ['ROZKAZ\nJEDNOSTCE'], ['ODŁĄCZ'], ['DOŁĄCZ'], ['RAPORT\nFLOTY']],
    T1: ['synchronizacja z hipernapędem: skok ISD = skok floty'], T2: ['synchronizacja z kontrolą ognia: cel L5 = cel floty'],
    R1: ['osłonięty: ODWRÓT FLOTY'], R2: ['osłonięty: ATAK GENERALNY'] },
  P1: { typ: 'H', nazwa: 'Dowodzenie', miejsce: 'ściana mostka · 7',
    SL: ['gotowość bojowa: pokój → gotowość → alarm'], SP: ['próg alarmów automatycznych'],
    E1: ['sytuacja okrętu: zasilanie, osłony, uszkodzenia, cel, zagrożenia'], E2: ['obsada mostka: pulpity, gracze, uprawnienia'], E3: ['dziennik: rozkazy, odmowy, komunikaty MG'],
    A: [['alarm bojowy'], ['kadłub krytyczny'], ['wróg w zasięgu'], ['wiadomość dowództwa'], ['pulpit bez obsady'], ['autopilot']],
    K: [['ALARM\nBOJOWY'], ['ALARM\nŻÓŁTY'], ['ODWOŁAJ\nALARM'], ['NADAJ\nUPRAWNIENIA'], ['ODBIERZ\nUPRAWNIENIA'],
      ['PIERWSZY\nOFICER'], ['OBSADA\nAUTO', , 'wolne pulpity obsługuje załoga NPC'], ['PODGLĄD\nPULPITU'], ['CEL\nOKRĘTU', , 'wspólny cel dla L5, L4 i L6'], ['KOMUNIKAT\nDO ZAŁOGI'],
      ['RAPORT\nSTANU'], ['POŁĄCZ Z\nDOWÓDZTWEM'], ['ODPRAWA'], ['DZIENNIK:\nWPIS'], ['PRZEJMIJ\nPULPIT']],
    T1: ['rozkazy kapitana wymagają potwierdzenia stanowiska'], T2: ['cisza emisyjna (radar i sensory bierne, łączność tylko odbiór)'],
    R1: ['osłonięty: PRZEJĘCIE STERU'], R2: ['osłonięty: OPUŚCIĆ OKRĘT'] },
  P2: { typ: 'H', nazwa: 'Orbita i planeta', miejsce: 'ściana mostka · 8',
    SL: ['wysokość orbity zadana'], SP: ['skupienie ostrzału: precyzyjny … strefowy'],
    E1: ['planeta: teren, miasta, lądowiska, cele naziemne, strefy zakazu (dotyk)'], E2: ['orbita: wysokość, okres, ślad, przelot nad celem'], E3: ['skan powierzchni: obrona, tarcze, ruch w atmosferze'],
    A: [['orbita stabilna'], ['nad celem'], ['tarcza planetarna'], ['obrona naziemna celuje'], ['cywile w strefie'], ['zgoda kapitana']],
    K: [['WEJDŹ NA\nORBITĘ'], ['ORBITA\nNISKA'], ['ORBITA\nWYSOKA'], ['NAD\nCELEM'], ['SKANUJ\nPOWIERZCHNIĘ'],
      ['OZNACZ\nCEL'], ['WSPARCIE\nDESANTU'], ['OSTRZAŁ\nPRECYZYJNY'], ['OSTRZAŁ\nSTREFOWY'], ['WSTRZYMAJ\nOSTRZAŁ'],
      ['BLOKADA\nPLANETY'], ['WEZWIJ DO\nPODDANIA'], ['KORYTARZ\nLĄDOWAŃ'], ['PROGNOZA\nPRZELOTU'], ['RAPORT\nPLANETY']],
    T1: ['synchronizacja z desantem: cele oddziałów na liście celów'], T2: ['synchronizacja z kontrolą ognia: baterie dolne na cele naziemne'],
    R1: ['osłonięty: BOMBARDOWANIE ORBITALNE'], R2: ['osłonięty: PRZEBIJ TARCZĘ'] },
  P5: { typ: 'H', nazwa: 'Wywiad i nasłuch', miejsce: 'ściana mostka · 11',
    SL: ['nośna: strojenie częstotliwości'], SP: ['pasmo / czułość odbiornika'],
    E1: ['mapa sygnałów: źródła emisji, namiary, triangulacja (dotyk)'], E2: ['widmo: nośna, demodulacja, dekodowanie, szyfr'], E3: ['kartoteka: jednostki, przechwycenia, odszyfrowania'],
    A: [['sygnał wykryty'], ['sygnał trzyma'], ['odszyfrowano'], ['namierzają nas'], ['transmisja szyfrowana'], ['sygnał awaryjny']],
    K: [['STROJENIE\nAUTO'], ['ETAP:\nNOŚNA'], ['ETAP:\nDEMODULACJA'], ['ETAP:\nDEKODOWANIE'], ['ETAP:\nSZYFR'],
      ['NAMIAR'], ['TRIANGU-\nLACJA'], ['IDENTYFIKUJ'], ['PRZECHWYĆ'], ['DO\nKARTOTEKI'],
      ['ZAKŁÓCAJ\nWROGA'], ['PRZEKAŻ\nDOWÓDZTWU'], ['ARCHIWUM'], ['ŚLEDZTWO'], ['RAPORT\nWYWIADU']],
    T1: ['synchronizacja z sensorami (LP6)'], T2: ['synchronizacja z łącznością (LP4)'],
    R1: ['osłonięty: ZAGŁUSZANIE PEŁNE'], R2: ['osłonięty: FAŁSZYWY TRANSPONDER'] },
  P6: { typ: 'H', nazwa: 'Bezpieczeństwo pokładu', miejsce: 'ściana mostka · 12',
    SL: ['poziom dostępu między sekcjami'], SP: ['atmosfera wybranej sekcji'],
    E1: ['plan pokładów: sekcje, postacie, intruzi, grodzie, szturmowcy (dotyk)'], E2: ['kamera wybranego pomieszczenia'], E3: ['oddziały pokładowe i areszt'],
    A: [['intruz'], ['abordaż'], ['grodzie zamknięte'], ['alarm hangaru'], ['areszt'], ['sekcja bez powietrza']],
    K: [['ZAMKNIJ\nSEKCJĘ'], ['OTWÓRZ\nSEKCJĘ'], ['KAMERA\n←'], ['KAMERA\n→'], ['ŚLEDŹ\nPOSTAĆ'],
      ['ODDZIAŁ DO\nSEKCJI'], ['PRZESZUKAJ'], ['ZATRZYMAJ'], ['ODEPRZYJ\nABORDAŻ'], ['BLOKADA\nWIND'],
      ['KODY\nDOSTĘPU'], ['SPIS\nZAŁOGI'], ['ALARM\nWEWNĘTRZNY'], ['INTERKOM'], ['RAPORT\nBEZPIECZ.']],
    T1: ['synchronizacja z kontrolą uszkodzeń (grodzie, LP1)'], T2: ['synchronizacja z kontrolą lotów (hangar, PP1)'],
    R1: ['osłonięty: ODETNIJ POWIETRZE'], R2: ['osłonięty: LOCKDOWN OKRĘTU'] },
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
