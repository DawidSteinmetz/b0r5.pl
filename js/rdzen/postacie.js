'use strict';
// Postacie z plansz grafik: jeden układ dla całej gry (narzedzia/postacie/WORKFLOW.md). Wspólne dla Desantu i Śledztw.
//
// Zwykły skrypt, nie moduł: prototyp planety ładuje go przez <script src> (także z dysku), a moduły przez import dla skutku.
// Wszystko jest w globalnym POSTACIE. Spis gotowych postaci to assets/postacie/spis.js, zapisuje go narzędzie
// narzedzia/postacie/index.html. Nowa postać nie wymaga żadnej zmiany w kodzie: wystarczą plansze i wpis w spisie.
//
// Plansza to 1536 × 1024 px („Podstawowa” 1536 × 1152). Siatka wynika z rodzaju planszy, więc kod nie zna współrzędnych klatek:
//   ruch, czynnosci, walka, glowy: 12 × 8 pól po 128 px; podstawowa: 12 × 9; pojazd: 6 × 4 pola po 256 px; glowa: 12 × 9 jak podstawowa, pod spodem to samo bez szyi.
// Stojąca postać ma 96 px wysokości, stopy na y = 104 pola, środek ciała na x = 64. Skosy i profil patrzą w LEWO
// (w prawo: odbicie). Postać bez własnej głowy ma w polu zieloną kulę; narzędzie wycina ją i zapisuje miejsce głowy.
globalThis.POSTACIE = globalThis.POSTACIE || (() => {
  const PLANSZE = {
    podstawowa: { nazwa: 'Podstawowa', kol: 12, rz: 9, pole: 128 },
    ruch: { nazwa: 'Ruch', kol: 12, rz: 8, pole: 128 }, czynnosci: { nazwa: 'Czynności', kol: 12, rz: 8, pole: 128 },
    walka: { nazwa: 'Walka', kol: 12, rz: 8, pole: 128 }, pojazd: { nazwa: 'Śmigacz', kol: 6, rz: 4, pole: 256 },
    glowy: { nazwa: 'Głowy', kol: 12, rz: 8, pole: 128 }, glowa: { nazwa: 'Głowa, jedna osoba', kol: 12, rz: 9, pole: 128 },
    bezczynnosc: { nazwa: 'Bezczynność', kol: 12, rz: 9, pole: 128 }, praca_barman: { nazwa: 'Praca: barman', kol: 12, rz: 9, pole: 128 },
    praca_mechanik: { nazwa: 'Praca: mechanik', kol: 12, rz: 9, pole: 128 }, praca_ochrona: { nazwa: 'Praca: ochrona', kol: 12, rz: 9, pole: 128 }, praca_krupier: { nazwa: 'Praca: krupier', kol: 12, rz: 9, pole: 128 },
  };
  const WYS = 96, STOPY = 104, SRODEK = 64;              // px pola 128: wysokość stojącego, linia stóp, oś ciała
  const KULA = 8, GLOWA = 41;                            // promień zielonej kuli w polu postaci i czaszki w polu głowy
  const POJAZD = { stopy: 190, srodek: 128 };            // px pola 256: punkt na ziemi pod środkiem śmigacza
  // Pozy. kier: ile kierunków (5: przodem, skos przodem, profil, skos tyłem, tyłem; 3: przodem, profil, tyłem; 1: jeden widok).
  // rz: rząd, kol: pierwsza kolumna, n: klatek na kierunek, rzedami: kolejny kierunek to następny rząd, tempo: klatek na
  // sekundę, marsz: klatka z drogi, nie z czasu, raz: gra raz i zostaje na ostatniej klatce, zamiast: pozy zastępcze (pierwsza, którą postać ma).
  const POZY = {
    chod: { p: 'ruch', rz: 0, n: 12, kier: 5, rzedami: true, marsz: true, opis: 'marsz' },
    stoi: { p: 'ruch', rz: 5, n: 2, kier: 5, tempo: 0.5, opis: 'stoi, oddycha', zamiast: ['chod'] },
    skok: { p: 'ruch', rz: 5, kol: 10, n: 2, kier: 1, tempo: 2.5, opis: 'podskok', zamiast: ['stoi'] },
    rozmawia: { p: 'ruch', rz: 6, n: 2, kier: 5, tempo: 1.6, opis: 'mówi, gestykuluje', zamiast: ['stoi'] },
    wola: { p: 'ruch', rz: 6, kol: 10, n: 2, kier: 1, tempo: 2, opis: 'macha ręką', zamiast: ['rozmawia', 'stoi'] },
    ginie: { p: 'ruch', rz: 7, n: 12, kier: 1, tempo: 10, raz: true, opis: 'osuwa się i pada' },
    kuca: { p: 'czynnosci', rz: 0, n: 4, kier: 3, tempo: 2.5, opis: 'kuca, przeszukuje', zamiast: ['celuje_kleczac'] },
    siedzi: { p: 'czynnosci', rz: 1, n: 4, kier: 3, tempo: 0.7, opis: 'siedzi', zamiast: ['siedzi_stol'] },
    siedzi_stol: { p: 'czynnosci', rz: 2, n: 4, kier: 3, tempo: 3, opis: 'siedzi przy stole, karty, klawiatura', zamiast: ['siedzi'] },
    siedzi_pije: { p: 'czynnosci', rz: 3, n: 4, kier: 3, tempo: 0.8, opis: 'siedzi i pije', zamiast: ['siedzi_stol', 'siedzi'] },
    blat: { p: 'czynnosci', rz: 4, n: 4, kier: 3, tempo: 2, opis: 'stoi i pracuje przy blacie', zamiast: ['rozmawia', 'stoi'] },
    siega: { p: 'czynnosci', rz: 5, n: 4, kier: 3, tempo: 2, opis: 'sięga przed siebie (terminal, automat)', zamiast: ['blat', 'stoi'] },
    skrzyzowane: { p: 'czynnosci', rz: 6, kol: 0, n: 2, kier: 3, krok: 4, tempo: 0.5, opis: 'skrzyżowane ręce', zamiast: ['stoi'] },
    biodra: { p: 'czynnosci', rz: 6, kol: 2, n: 2, kier: 3, krok: 4, tempo: 0.5, opis: 'ręce na biodrach', zamiast: ['stoi'] },
    nasluch: { p: 'czynnosci', rz: 7, n: 4, kier: 3, tempo: 0.8, opis: 'nasłuchuje, dłoń przy uchu', zamiast: ['stoi'] },
    celuje: { p: 'walka', rz: 0, n: 2, kier: 5, tempo: 0, opis: 'celuje stojąc, strzał', zamiast: ['stoi'] },
    celuje_kleczac: { p: 'walka', rz: 1, n: 2, kier: 5, tempo: 0, opis: 'celuje klęcząc, strzał', zamiast: ['celuje', 'kuca'] },
    lezy: { p: 'walka', rz: 2, n: 2, kier: 5, tempo: 0, opis: 'leży i celuje, strzał', zamiast: ['celuje_kleczac'] },
    czolga: { p: 'walka', rz: 0, kol: 10, n: 2, kier: 3, rzedami: true, marsz: true, tempo: 2, opis: 'czołga się', zamiast: ['lezy', 'celuje_kleczac'] },
    kopie: { p: 'walka', rz: 3, n: 4, kier: 3, tempo: 2.5, opis: 'kopie, buduje', zamiast: ['kuca', 'celuje_kleczac'] },
    skanuje: { p: 'walka', rz: 4, n: 4, kier: 3, tempo: 1, opis: 'trzyma skaner', zamiast: ['siega', 'stoi'] },
    niesie: { p: 'walka', rz: 5, n: 4, kier: 3, tempo: 5, opis: 'niesie skrzynię', zamiast: ['chod'] },
    rzuca: { p: 'walka', rz: 6, n: 4, kier: 3, tempo: 5, raz: true, opis: 'rzuca granat', zamiast: ['celuje'] },
    ginie_odrzut: { p: 'walka', rz: 7, n: 12, kier: 1, tempo: 12, raz: true, opis: 'odrzut po trafieniu', zamiast: ['ginie'] },
  };
  // Plansze zawodów: 9 czynności, każda w rzędzie, 4 klatki × 3 kierunki. „Bezczynność” jest wspólna dla wszystkich zawodów, „praca_<zawód>” własna.
  // kolej: kolejność klatek jednego odegrania (dojście, powtórki, powrót), więc cztery rysunki dają pełny ruch.
  const ZAWODOWE = {
    bezczynnosc: [['ciezar', 'przestępuje z nogi na nogę', 0.9, [0, 1, 2, 3]], ['oglada', 'rozgląda się na boki', 1, [0, 1, 1, 0, 2, 3, 3, 2]], ['przeciaga', 'przeciąga się', 2.4, [0, 1, 2, 3, 3, 3, 2, 1, 0]],
      ['ziewa', 'ziewa, dłoń przy ustach', 2, [0, 1, 2, 3, 3, 2, 1, 0]], ['kark', 'masuje kark', 2, [0, 1, 2, 3, 2, 3, 2, 1, 0]], ['nadgarstek', 'patrzy na komunikator', 1.8, [0, 1, 2, 3, 2, 3, 1, 0]],
      ['zalozone', 'stoi z założonymi rękami', 0.8, [0, 1, 0, 2, 3, 2]], ['podparty', 'ręce na biodrach, prostuje plecy', 1.2, [0, 1, 2, 3, 3, 2, 1]], ['otrzepuje', 'strzepuje i poprawia rękaw', 2.6, [0, 1, 2, 3, 2, 3, 1, 0]]],
    praca_barman: [['wyciera', 'wyciera blat', 4, [0, 1, 2, 3]], ['poleruje', 'poleruje szklankę', 3.5, [0, 1, 0, 1, 2, 3, 2, 3]], ['nalewa', 'nalewa z butelki', 2, [0, 1, 2, 3, 3, 2, 1, 0]], ['miesza', 'potrząsa shakerem', 7, [0, 1, 2, 3]],
      ['podaje', 'podaje szklankę przez ladę', 2, [0, 1, 2, 3, 3, 2, 1, 0]], ['kran', 'nalewa z kranu', 1.6, [0, 1, 2, 3, 2, 3, 1, 0]], ['oparty', 'opiera się dłońmi o ladę', 0.8, [0, 1, 2, 3]], ['schyla', 'sięga pod ladę', 2, [0, 1, 2, 2, 3, 0]], ['taca', 'trzyma tacę ze szklankami', 1, [0, 1, 2, 3]]],
    praca_mechanik: [['m_klucz', 'dokręca kluczem', 3, [0, 1, 2, 3, 3, 0]], ['m_spawa', 'klęczy i spawa', 8, [0, 1, 2, 1, 3, 2, 1, 3]], ['m_mlotek', 'klęczy i stuka młotkiem', 6, [0, 1, 2, 3]], ['m_latarka', 'świeci latarką w głąb', 1.2, [0, 1, 2, 3, 2, 1]],
      ['m_wierci', 'wierci wiertarką', 9, [0, 1, 2, 3]], ['m_schemat', 'sprawdza schemat na datapadzie', 1, [0, 1, 0, 2, 3, 2]], ['m_szmata', 'wyciera ręce szmatą', 3.5, [0, 1, 2, 3]], ['m_pot', 'ociera czoło', 2, [0, 1, 2, 3, 2, 3, 1, 0]], ['m_skrzynka', 'podnosi skrzynkę z narzędziami', 1.8, [0, 1, 2, 2, 1, 0, 3, 3, 3, 0]]],
    praca_ochrona: [['o_lustruje', 'lustruje otoczenie, dłoń przy kaburze', 0.9, [0, 1, 1, 0, 2, 3, 3, 2]], ['o_sluchawka', 'słucha komunikatu w uchu', 1.5, [0, 1, 2, 3, 3, 2, 1, 0]], ['o_melduje', 'melduje przez komunikator', 1.8, [0, 1, 2, 3, 2, 3, 1, 0]], ['o_stop', 'zatrzymuje gestem dłoni', 2, [0, 1, 2, 3, 2, 3, 1, 0]],
      ['o_legitymuje', 'sprawdza identyfikator', 1.2, [0, 1, 2, 1, 3, 1]], ['o_skaner', 'sprawdza ręcznym skanerem', 2, [0, 1, 2, 3, 2, 1]], ['o_salutuje', 'salutuje', 2.4, [0, 1, 2, 3, 3, 3, 1, 0]], ['o_tyl', 'stoi z rękami za plecami', 0.8, [0, 1, 2, 3]], ['o_wskazuje', 'wskazuje drogę', 2, [0, 1, 2, 3, 2, 3, 1, 0]]],
    praca_krupier: [['k_tasuje', 'tasuje karty', 6, [0, 1, 2, 3]], ['k_rozdaje', 'rozdaje karty', 4, [0, 1, 0, 2, 0, 3]], ['k_wachlarz', 'rozkłada karty w wachlarz', 1.8, [0, 1, 2, 3, 2, 3, 1, 0]], ['k_odkrywa', 'odkrywa kartę na stole', 2, [0, 1, 2, 3, 3, 0]],
      ['k_zgarnia', 'zgarnia żetony', 2, [0, 1, 2, 3, 3, 0]], ['k_stos', 'układa stos żetonów', 2.5, [0, 1, 2, 3]], ['k_wygrana', 'przesuwa wygraną do gracza', 1.8, [0, 1, 2, 3, 3, 0]], ['k_zaprasza', 'zaprasza do gry', 1.8, [0, 1, 2, 3, 2, 1, 0]], ['k_zeton', 'podrzuca żeton', 5, [0, 1, 2, 3]]],
  };
  for (const [p, l] of Object.entries(ZAWODOWE)) l.forEach(([n, opis, tempo, kolej], rz) => { POZY[n] = { p, rz, n: 4, kier: 3, tempo, kolej, opis, zamiast: p === 'bezczynnosc' ? ['stoi'] : ['blat', 'stoi'] }; });
  const WSZEDZIE = new Set(['praca_mechanik', 'praca_ochrona']);      // praca bez lady i stołu: także poza stanowiskiem
  // Co robi postać stojąca w miejscu: w pracy głównie czynności zawodu, poza nią bezczynność, co pewien czas zwykła poza. Zwraca { poza, t } albo null
  // (strój bez tych plansz). t liczy się od początku czynności. Wybór wynika z czasu i ziarna, więc nie trzeba nic pamiętać.
  function zajecie(nazwa, wPracy, t, ziarno = 0) {
    const pr = Object.keys(ZAWODOWE).find((p) => p !== 'bezczynnosc' && (wPracy || WSZEDZIE.has(p)) && ma(nazwa, p)) || null, bz = ma(nazwa, 'bezczynnosc') ? 'bezczynnosc' : null; if (!pr && !bz) return null;
    const T = 5 + (ziarno % 3), c = t + ziarno * 7.3, nr = Math.floor(c / T), los = (k) => { const x = Math.sin((nr + 1) * 127.1 + ziarno * 311.7 + k * 74.7) * 43758.5453; return x - Math.floor(x); };
    const p = pr && (!bz || los(1) < 0.7) ? pr : bz; if (!pr && los(2) < 0.35) return null;
    const [poza, , tempo, kolej] = ZAWODOWE[p][Math.floor(los(3) * 9)], dl = kolej.length / tempo, ile = p === 'bezczynnosc' && !kolej[kolej.length - 1] ? 1 : Math.max(1, Math.floor(T / dl)), od = c - nr * T;
    return od < ile * dl ? { poza, t: od } : null;      // gest raz, czynność całymi powtórkami, potem zwykła poza
  }
  // Plansza „Podstawowa”: 108 najważniejszych póz na jednej grafice. Rzędy 1–5 to pięć kierunków (marsz, stoi, celuje), niżej reszta.
  // Opis i pozy zastępcze jak w POZY; kl: które klatki pełnej pozy rysuje manekin. Osobne plansze mają pierwszeństwo.
  const PODSTAWOWA = Object.fromEntries(Object.entries({
    chod: { rz: 0, n: 8, kier: 5, rzedami: true }, stoi: { rz: 0, kol: 8, n: 1, kier: 5, rzedami: true, kl: [0] },
    celuje: { rz: 0, kol: 9, n: 1, kier: 5, rzedami: true, kl: [0] }, celuje_kleczac: { rz: 0, kol: 10, n: 1, kier: 5, rzedami: true, kl: [0] }, lezy: { rz: 0, kol: 11, n: 1, kier: 5, rzedami: true, kl: [0] },
    rozmawia: { rz: 5, n: 2, kier: 3 }, kuca: { rz: 5, kol: 6, n: 2, kier: 3, tempo: 1.6, kl: [1, 3] },
    siedzi_stol: { rz: 6, n: 2, kier: 3, tempo: 1.6, kl: [1, 3] }, blat: { rz: 6, kol: 6, n: 2, kier: 3, tempo: 1.4, kl: [1, 3] },
    siedzi: { rz: 7, n: 1, kier: 3, kl: [0] }, wola: { rz: 7, kol: 3, n: 2, kier: 1 }, nasluch: { rz: 7, kol: 5, n: 1, kier: 1, kl: [0] }, ginie: { rz: 7, kol: 6, n: 6, kier: 1, tempo: 5 },
    czolga: { rz: 8, n: 2, kier: 5 }, skok: { rz: 8, kol: 10, n: 2, kier: 1 },
  }).map(([n, z]) => [n, { ...POZY[n], kol: 0, krok: 0, rzedami: false, ...z, p: 'podstawowa' }]));
  const uklad = (plansza) => Object.entries(plansza === 'podstawowa' ? PODSTAWOWA : POZY).filter(([, z]) => z.p === plansza);      // pozy leżące na planszy: [nazwa, z]
  // Śmigacz: 9 kierunków co 22,5° od „do kamery” przez lewo do „od kamery”; druga strona to odbicie, razem 16.
  const SMIGACZ = { jazda: 0, pusty: 9, zsiada: 18, wybuch: 21 };
  const KIER3 = [0, 0, 1, 2, 2];                          // 5 kierunków → 3 (skosy do przodu i tyłu)

  // Plansza „Głowa”: jedna osoba, 108 głów, pole w pole jak „Podstawowa”: każda poza ma swoją, z szyją biegnącą do barków. Dla osobnych
  // plansz numer najbliższej głowy + 1, ujemny: odbita, 0: pole puste. Liczy to tabelaGlow() z narzedzia/postacie/manekin.js.
  const GLOWA_POLA = {
    ruch: [1,1,1,1,1,1,1,1,1,1,1,1,13,13,13,13,13,13,13,13,13,13,13,13,25,25,25,25,25,25,25,25,25,25,25,25,37,37,37,37,37,37,37,37,37,37,37,37,49,49,49,49,49,49,49,49,49,49,49,49,9,9,21,21,33,33,45,45,57,57,107,9,61,-61,21,22,63,34,45,46,65,66,9,9,21,22,92,92,93,93,94,94,95,95,100,96],
    czynnosci: [67,67,67,67,69,69,69,69,71,71,71,71,85,-90,85,90,86,35,86,63,87,66,87,-66,73,73,73,73,75,75,75,75,77,77,77,77,10,61,61,61,34,63,63,63,58,65,65,65,79,79,79,79,81,81,81,81,83,83,83,83,10,10,10,10,34,34,34,34,58,58,58,58,9,9,9,9,33,33,33,33,57,57,57,57,90,90,90,90,63,22,63,63,-66,-66,-66,-66],
    walka: [10,10,22,22,34,34,46,46,58,58,97,-97,11,11,23,23,35,35,47,47,59,59,101,102,12,12,24,24,36,36,48,48,60,60,105,-105,79,67,67,67,81,69,69,69,83,71,71,71,73,73,73,73,75,75,75,75,77,77,77,77,9,9,9,9,33,33,33,33,57,57,57,57,9,9,11,107,33,33,35,35,57,57,59,59,21,21,21,21,21,21,21,21,21,21,21,63],
    bezczynnosc: [61,9,-61,9,63,33,33,33,-66,57,66,57,90,-21,-90,21,63,21,33,45,-66,45,66,-45,9,61,61,61,33,63,63,63,57,65,65,65,9,61,61,61,33,63,63,63,57,65,65,65,9,73,73,90,33,75,75,75,57,77,77,-71,9,73,79,79,33,75,81,81,57,77,83,83,9,-61,21,-90,33,33,45,34,57,-65,-45,66,9,61,61,61,33,63,63,63,57,65,65,65,90,90,90,90,75,75,75,75,-71,-71,-71,-71],
    praca_barman: [79,67,79,-67,81,69,81,81,83,71,83,-71,73,73,61,61,75,75,63,63,77,77,65,65,73,73,73,73,75,75,75,75,77,77,77,77,-90,-90,-90,-90,86,86,86,86,66,66,66,66,73,10,107,107,75,34,35,35,77,58,59,59,73,73,73,73,75,75,75,75,77,77,77,77,107,107,-90,-90,35,35,45,45,59,59,-45,66,79,67,67,73,81,69,69,75,83,71,71,77,85,-90,85,90,86,35,86,63,87,66,87,-66],
    praca_mechanik: [73,73,73,73,75,75,75,75,-66,-66,-66,-66,79,79,79,79,81,81,81,81,83,83,83,83,79,79,79,79,81,81,81,81,83,83,83,83,73,67,67,-67,75,69,69,36,77,71,71,-71,73,73,73,73,75,75,75,75,77,77,77,77,73,73,61,-90,75,75,63,33,77,77,65,66,73,73,73,73,75,75,75,75,77,77,77,77,9,61,61,61,33,63,63,63,57,65,65,65,9,67,67,9,33,69,69,33,57,71,71,57],
    praca_ochrona: [90,-21,-90,21,63,21,33,45,-66,45,66,-45,9,61,90,90,33,63,63,22,57,-66,-66,46,61,61,10,90,63,63,34,63,65,-66,-66,-66,9,9,9,9,33,33,33,33,57,57,57,57,73,73,61,61,75,75,63,63,77,77,65,65,10,73,73,79,34,75,75,81,58,77,77,83,61,61,61,61,63,63,63,63,65,65,65,65,9,-90,9,90,33,33,33,63,57,66,57,-66,9,-90,21,-90,33,33,45,45,57,66,-45,-45],
    praca_krupier: [73,73,73,73,75,75,75,75,77,77,77,77,73,90,73,-90,75,75,75,69,77,-71,77,71,73,73,10,61,75,75,34,63,77,77,58,65,79,79,79,11,81,81,81,35,83,83,83,59,79,79,79,79,81,81,81,81,83,83,83,83,79,79,79,79,81,81,81,81,83,83,83,83,73,73,73,107,75,75,75,75,77,77,77,77,61,61,61,61,63,63,63,63,65,65,65,65,-90,-61,-61,-61,75,33,33,33,66,66,-65,66],
  };
  const MOWI = { 0: 88, 1: 88, 2: 88, 3: 88, 4: 88, 5: 88, 6: 88, 7: 88, 8: 88, 9: 88, 10: 88, 24: 63, 25: 63, 26: 63, 27: 63, 28: 63, 29: 63, 30: 63, 31: 63, 32: 63, 33: 63, 34: 63, 60: 88, 72: 73, 74: 75, 78: 73, 79: 73, 80: 75, 81: 75, 84: 88, 85: 63, 87: 88, 107: 88 };
  const CICHO = { 61: 60, 63: 62, 73: 72, 75: 74 };      // MOWI: to samo ustawienie głowy z otwartymi ustami, CICHO: z zamkniętymi

  // Plansza „Głowy” (osiem osób, pięć kierunków): pola, w których głowa nie jest prosto i trzeba ją obrócić: [pole, azymut, wysokość, przechył]. Liczy je ulozenia() z narzedzia/postacie/manekin.js.
  const GLOWY_POZ = {
    podstawowa: [11,0,39,0,23,51,34,-12,35,96,24,-16,47,139,15,-10,59,180,11,0,66,11,55,-1,67,11,55,-1,68,113,21,-33,69,113,21,-33,70,-170,-5,1,71,-170,-5,1,72,0,44,0,73,0,44,0,74,98,24,-20,75,98,24,-20,76,180,6,0,77,180,6,0,78,0,46,0,79,0,46,0,80,99,23,-23,81,99,23,-23,82,180,4,0,83,180,4,0,90,46,27,-2,91,57,35,-23,92,67,40,-36,93,77,41,-45,94,94,49,-49,95,-155,68,-125,96,16,47,-45,97,-16,47,45,98,50,18,-44,99,56,67,1,100,83,-7,-28,101,130,48,-44,102,123,-17,1,103,164,19,-45,104,163,-6,29,105,-163,-6,-29],
    ruch: [84,46,27,-2,85,51,31,-11,86,56,35,-21,87,62,37,-29,88,65,39,-34,89,69,41,-39,90,74,41,-43,91,80,41,-47,92,86,43,-51,93,97,51,-49,94,127,67,-61,95,-155,68,-125],
    czynnosci: [0,0,56,0,1,11,55,-1,2,0,56,0,3,11,55,-1,4,103,21,-33,5,113,21,-33,6,103,21,-33,7,113,21,-33,8,180,-6,0,9,-170,-5,1,10,180,-6,0,11,-170,-5,1,24,0,44,0,25,0,44,0,26,0,44,0,27,0,44,0,28,98,24,-20,29,98,24,-20,30,98,24,-20,31,98,24,-20,32,180,6,0,33,180,6,0,34,180,6,0,35,180,6,0,38,0,10,0,42,83,24,17,46,180,40,0,48,0,46,0,49,0,46,0,50,0,46,0,51,0,46,0,52,99,23,-23,53,99,23,-23,54,99,23,-23,55,99,23,-23,56,180,4,0,57,180,4,0,58,180,4,0,59,180,4,0,85,-24,32,0,93,156,18,0],
    walka: [24,0,39,0,25,0,39,0,26,51,34,-12,27,51,34,-12,28,96,24,-16,29,96,24,-16,30,139,15,-10,31,139,15,-10,32,180,11,0,33,180,11,0,10,16,47,-45,11,-16,47,45,22,83,-7,-28,23,130,48,-44,34,163,-6,29,35,-163,-6,-29,36,0,55,0,37,0,56,0,38,0,57,0,39,0,56,0,40,103,22,-32,41,103,21,-33,42,104,21,-34,43,103,21,-34,44,180,-5,0,45,180,-6,0,46,180,-7,0,47,180,-6,0,48,0,43,0,49,0,43,0,50,0,43,0,51,0,43,0,52,98,24,-20,53,98,24,-20,54,98,24,-20,55,98,24,-20,56,180,7,0,57,180,7,0,58,180,7,0,59,180,7,0,84,46,27,-2,85,43,19,7,86,41,11,14,87,40,4,20,88,40,-2,24,89,40,-7,29,90,41,-12,33,91,42,-16,37,92,44,-22,42,93,52,-27,46,94,63,-33,49,95,75,-40,54],
    bezczynnosc: [13,-43,26,-2,15,43,26,2,17,47,23,-1,19,134,27,-1,21,136,24,2,23,-136,24,-2,26,0,12,0,27,0,2,0,30,84,24,14,31,80,23,25,34,180,38,0,35,180,48,0,39,0,6,0,42,86,25,11,43,81,23,21,47,180,44,0,49,0,38,0,50,0,45,0,51,-20,44,6,53,96,24,-14,54,99,23,-22,55,83,28,-22,57,180,12,0,58,180,5,0,59,165,6,-4,61,-5,40,1,62,-9,49,4,63,-9,49,4,65,93,25,-17,66,95,25,-27,67,95,25,-27,69,176,10,-1,70,174,1,-3,71,174,1,-3,74,31,26,1,75,23,34,-3,78,121,26,-1,79,116,22,-10,82,-149,24,-1,86,0,12,0,87,0,6,0,90,84,24,15,91,81,24,21,94,180,38,0,95,180,44,0,96,-24,44,8,97,-24,44,8,98,-24,44,8,99,-24,44,8,100,81,29,-22,101,81,29,-22,102,81,29,-22,103,81,29,-22,104,162,6,-6,105,162,6,-6,106,162,6,-6,107,162,6,-6],
    praca_barman: [0,0,51,0,1,9,50,-2,2,0,51,0,3,-9,50,2,4,101,22,-28,5,109,21,-27,6,101,22,-28,7,94,24,-28,8,180,-1,0,9,-172,-1,1,10,180,-1,0,11,172,-1,-1,12,0,45,0,13,0,45,0,16,99,23,-22,17,99,23,-22,20,180,5,0,21,180,5,0,24,0,46,0,25,0,46,0,26,0,46,0,27,0,46,0,28,100,23,-23,29,100,23,-23,30,100,23,-23,31,100,23,-23,32,180,4,0,33,180,4,0,34,180,4,0,35,180,4,0,48,0,38,0,52,96,24,-15,53,95,25,-12,54,94,25,-9,56,180,12,0,60,0,45,0,61,0,45,0,62,0,45,0,63,0,45,0,64,99,23,-22,65,99,23,-22,66,99,23,-22,67,99,23,-22,68,180,5,0,69,180,5,0,70,180,5,0,71,180,5,0,74,25,31,9,78,122,33,-7,79,117,32,-6,82,-148,19,-8,83,-153,20,-7,84,0,48,0,85,0,56,0,86,0,57,0,87,0,47,0,88,100,23,-25,89,103,21,-34,90,104,21,-34,91,100,23,-24,92,180,2,0,93,180,-6,0,94,180,-7,0,95,180,3,0],
    praca_mechanik: [4,90,25,-12,5,90,25,-12,6,90,25,-12,7,90,25,-12,12,0,51,0,13,0,51,0,14,0,51,0,15,0,51,0,16,102,22,-29,17,102,22,-29,18,102,22,-29,19,102,22,-29,20,180,-1,0,21,180,-1,0,22,180,-1,0,23,180,-1,0,24,0,51,0,25,0,51,0,26,0,51,0,27,0,51,0,28,102,22,-28,29,102,22,-28,30,102,22,-28,31,102,22,-28,32,180,-1,0,33,180,-1,0,34,180,-1,0,35,180,-1,0,36,0,45,0,37,0,46,0,38,0,46,0,39,-10,48,-9,40,99,23,-22,41,99,23,-23,42,100,23,-23,43,84,17,-24,44,180,5,0,45,180,4,0,46,180,4,0,47,164,2,6,52,95,24,-13,53,95,24,-13,54,95,24,-13,55,95,24,-13,60,0,46,0,61,0,46,0,64,100,23,-23,65,100,23,-23,68,180,4,0,69,180,4,0,72,0,45,0,73,0,45,0,74,0,45,0,75,0,45,0,76,99,23,-22,77,99,23,-22,78,99,23,-22,79,99,23,-22,80,180,5,0,81,180,5,0,82,180,5,0,83,180,5,0,97,10,56,-1,98,8,57,2,101,113,21,-33,102,114,22,-34,105,-170,-6,0,106,-170,-7,-1],
    praca_ochrona: [1,-41,26,-2,3,41,26,2,5,48,23,-1,7,132,27,-1,9,137,24,2,11,-137,24,-2,15,-30,32,3,18,82,26,-9,19,65,27,-8,23,152,18,-3,30,88,25,-9,48,0,47,0,49,0,45,0,52,100,23,-24,53,99,23,-22,56,180,3,0,57,180,5,0,61,0,39,0,62,0,46,0,63,0,53,0,65,96,24,-15,66,100,23,-23,67,102,22,-31,69,180,11,0,70,180,4,0,71,180,-3,0,98,31,26,1,99,29,26,1,102,121,26,-1,103,120,26,-1,106,-149,24,-1,107,-150,24,-1],
    praca_krupier: [0,0,43,0,1,0,43,0,2,0,43,0,3,0,43,0,4,98,24,-20,5,98,24,-20,6,98,24,-20,7,98,24,-20,8,180,7,0,9,180,7,0,10,180,7,0,11,180,7,0,12,0,44,0,13,-23,43,3,14,0,44,0,15,23,43,-3,16,98,24,-20,17,78,26,-20,18,98,24,-20,19,119,21,-19,20,180,6,0,21,160,7,-2,22,180,6,0,23,-160,7,2,24,0,40,0,28,97,24,-16,29,96,24,-13,30,94,25,-9,32,180,10,0,36,0,49,0,37,0,49,0,38,0,49,0,40,101,23,-26,41,101,23,-26,42,101,23,-26,44,180,1,0,45,180,1,0,46,180,1,0,48,0,49,0,49,0,49,0,50,0,48,0,51,0,48,0,52,101,23,-26,53,101,23,-26,54,100,23,-26,55,100,23,-25,56,180,1,0,57,180,1,0,58,180,2,0,59,180,2,0,60,6,48,-2,61,6,48,-2,62,6,48,-2,63,6,48,-2,64,106,22,-25,65,106,22,-25,66,106,22,-25,67,106,22,-25,68,-175,2,1,69,-175,2,1,70,-175,2,1,71,-175,2,1,72,0,46,0,73,0,42,0,76,99,23,-23,77,98,24,-18,78,96,24,-13,79,95,25,-11,80,180,4,0,81,180,8,0,96,13,38,-3,100,107,22,-14,102,97,27,11,104,-169,12,2],
  };
  function osieWidoku(az, el) {                          // przód, prawo i góra głowy w układzie ekranu [x, y w dół, do kamery]
    const D = Math.PI / 180, a = Math.sin(az * D), b = Math.cos(az * D), s = Math.sin(el * D), c = Math.cos(el * D);
    return [[-a, b * s, b * c], [-b, -a * s, -a * c], [0, -c, s]];
  }
  const ulozenia = new Map();
  // Najbliższy z pięciu kierunków dla pola: [kierunek, obrót, odbicie] albo null (głowa prosto).
  function ulozenie(plansza, pole) {
    const kl = plansza + pole; if (ulozenia.has(kl)) return ulozenia.get(kl);
    const t = GLOWY_POZ[plansza] || []; let n = 0, naj = null; while (n < t.length && t[n] !== pole) n += 4;
    if (n < t.length) {
      const r = t[n + 3] * Math.PI / 180, cr = Math.cos(r), sr = Math.sin(r), T = osieWidoku(t[n + 1], t[n + 2]).map(([x, y, z]) => [x * cr - y * sr, x * sr + y * cr, z]); let m = -9;
      for (let i = 0; i < 5; i++) for (const odb of [false, true]) {
        const C = osieWidoku(odb ? -i * 45 : i * 45, 25); let a = 0, b = 0, c = 0;
        for (let k = 0; k < 3; k++) { a += T[k][0] * C[k][0] + T[k][1] * C[k][1]; b += T[k][1] * C[k][0] - T[k][0] * C[k][1]; c += T[k][2] * C[k][2]; }
        const oc = Math.hypot(a, b) + c - (i === 3 ? 0.1 : 0);      // w razie wątpliwości widok z twarzą, nie tył
        if (oc > m + 1e-6) { m = oc; naj = [i, Math.atan2(b, a), odb]; }
      }
    }
    ulozenia.set(kl, naj); return naj;
  }

  const spis = {};                                       // nazwa → { wys, glowa, plansze: { ruch: { plik, g: [x, y, r, …] } } }
  const baza = (() => { const s = typeof document !== 'undefined' && document.currentScript?.src; return s ? new URL('../../assets/postacie/', s).href : null; })();
  let adres = baza;
  const obrazy = new Map();
  function obraz(nazwa, plansza) {
    const d = spis[nazwa]?.plansze?.[plansza]; if (!d) return null;
    if (d.img) return d.img;
    const kl = nazwa + '/' + plansza; let o = obrazy.get(kl);
    if (!o) { o = new Image(); o.src = new URL(d.plik || `${nazwa}/${plansza}.webp`, adres).href + (d.v ? `?v=${d.v}` : ''); obrazy.set(kl, o); }
    return o.complete && o.naturalWidth ? o : null;
  }
  function dodaj(wpisy) { for (const [n, w] of Object.entries(wpisy)) { spis[n] = { wys: 1, glowa: true, ...w }; for (const p of Object.keys(PLANSZE)) obrazy.delete(n + '/' + p); } }
  // Nazwa postaci to wpis ze spisu albo "góra+dół": dwa ubrania o wspólnych pozach, rysowane jedno na drugim.
  const czesci = (nazwa) => nazwa.split('+');
  const ma = (nazwa, plansza) => czesci(nazwa).every((n) => spis[n] && (!plansza || spis[n].plansze?.[plansza]));
  const gdziePoza = (nazwa, poza) => [POZY[poza], PODSTAWOWA[poza]].find((z) => z && ma(nazwa, z.p)) || null;      // pole z osobnej planszy, bez niej z „Podstawowej”
  const maPoze = (nazwa, poza) => !!gdziePoza(nazwa, poza);
  // Poza, którą ta postać naprawdę ma: proszona albo pierwsza zastępcza. Null: postać nie ma żadnej.
  function dobierz(nazwa, poza, byly = new Set()) {
    if (maPoze(nazwa, poza)) return poza;
    byly.add(poza);
    for (const z of POZY[poza]?.zamiast || []) { if (byly.has(z)) continue; const w = dobierz(nazwa, z, byly); if (w) return w; }
    return null;
  }

  // Kierunek: kąt na ekranie (rad): 0 w prawo, π/2 do kamery, −π/2 w głąb. Zwraca [rząd 0–4, czy odbić].
  function kierunek(kat) {
    const dx = Math.cos(kat), dy = Math.sin(kat), a = Math.atan2(Math.abs(dy), Math.abs(dx));
    return [a > 1.178 ? (dy > 0 ? 0 : 4) : a > 0.393 ? (dy > 0 ? 1 : 3) : 2, dx > 0.01];
  }
  // Numer klatki: chód z fazy kroku (pełny cykl 2π), reszta z czasu t (s). ziarno rozsuwa ludzi w fazie.
  function numer(z, o) {
    if (o.klatka !== undefined) return Math.min(z.n - 1, o.klatka);
    if (o.faza !== undefined && z.marsz) return Math.floor((((o.faza / (2 * Math.PI)) % 1) + 1) % 1 * z.n) % z.n;
    if (!z.tempo) return 0;
    if (z.kolej) { const k = Math.floor(((o.t || 0) + (o.ziarno || 0) * 1.37) * z.tempo), m = z.kolej.length; return z.kolej[((k % m) + m) % m]; }
    const k = ((o.t || 0) + (z.raz ? 0 : (o.ziarno || 0) * 1.37)) * z.tempo;
    return z.raz ? Math.max(0, Math.min(z.n - 1, Math.floor(k))) : Math.floor(((k % z.n) + z.n) % z.n);
  }
  function pole(z, kat, o = {}) {                        // z: wiersz POZY albo PODSTAWOWA → [kolumna, rząd, odbicie, kierunek 0–4]
    const i = numer(z, o), [k5, lewo] = kierunek(kat);
    if (z.kier === 1) return [(z.kol || 0) + i, z.rz, lewo && !!z.odbij, 0];
    const k = z.kier === 3 ? KIER3[k5] : k5, odb = lewo && (z.kier === 3 ? k === 1 : k5 >= 1 && k5 <= 3);
    return z.rzedami ? [(z.kol || 0) + i, z.rz + k, odb, k5] : [(z.kol || 0) + k * (z.krok || z.n) + i, z.rz, odb, z.kier === 3 ? [0, 2, 4][k] : k5];
  }

  // Przebarwianie skóry: głowa ze spisu z cechą skora ("#rrggbb", średnia barwa skóry na planszy) może dostać każdy inny kolor.
  // Zmieniają się tylko piksele o odcieniu skóry; oczy, usta w środku i rzemyki zostają. Liczone raz na pole, gdy jest potrzebne.
  const przebarwione = new Map(), rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), jasnosc = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
  function przebarw(img, klucz, sx, sy, R, wzor, barwa) {
    const kl = `${klucz}|${sx}|${sy}|${barwa}`, byl = przebarwione.get(kl); if (byl && byl.img === img) return byl.cv;
    const cv = document.createElement('canvas'); cv.width = cv.height = R;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, sx, sy, R, R, 0, 0, R, R);
    const d = g.getImageData(0, 0, R, R), p = d.data, W = rgb(wzor), B = rgb(barwa), mw = jasnosc(W), o = W.map((v) => v / mw - 1), dl = Math.hypot(...o);
    for (let i = 0; i < p.length; i += 4) {
      if (!p[i + 3]) continue;
      const m = jasnosc([p[i], p[i + 1], p[i + 2]]) || 1, z = ((p[i] / m - 1) * o[0] + (p[i + 1] / m - 1) * o[1] + (p[i + 2] / m - 1) * o[2]) / dl / dl;      // 1: odcień jak skóra, 0: szary, ujemne: ciepły
      const k = Math.max(0, Math.min(1, (z - 0.12) / 0.25)), j = m / mw * 0.9; if (!k) continue;
      for (let c = 0; c < 3; c++) { const v = j <= 1 ? B[c] * j : B[c] + (255 - B[c]) * Math.min(1, (j - 1) * 0.55); p[i + c] += (v - p[i + c]) * k; }
    }
    g.putImageData(d, 0, 0); if (przebarwione.size > 600) przebarwione.clear(); przebarwione.set(kl, { img, cv }); return cv;
  }

  // Miejsce głowy: wielkość jest jedna na całą planszę (mediana zmierzonych kul, w pojedynczych klatkach pomiar się waha i głowa pulsowała),
  // a środek idzie w górę wzdłuż szyi, bo broda sięga niżej niż kula i zachodziła na kołnierz.
  const SZYJA = 2.7, rowne = new WeakMap();
  function wielkoscGlowy(g) {
    let r = rowne.get(g); if (!r) { const l = g.filter((v, i) => i % 3 === 2 && v).sort((a, b) => a - b); rowne.set(g, r = (l[l.length >> 1] || KULA) * 1.05); }
    return r;
  }
  function wGore(plansza, pole) {                        // [x, y] przesunięcia w polu: głowa pochylona i leżąca odsuwa się od tułowia, nie od ziemi
    const t = GLOWY_POZ[plansza] || []; let n = 0; while (n < t.length && t[n] !== pole) n += 4;
    const D = Math.PI / 180, c = SZYJA * Math.cos((n < t.length ? t[n + 2] : 25) * D) / Math.cos(25 * D), r = (n < t.length ? t[n + 3] : 0) * D;
    return [c * Math.sin(r), -c * Math.cos(r)];
  }

  function cien(g, w) { g.fillStyle = 'rgba(8,10,8,.32)'; g.beginPath(); g.ellipse(0, 0, w, w * 0.38, 0, 0, 7); g.fill(); }
  // Rysuje postać. (x, y): stopy na ekranie, h: wysokość stojącego człowieka w px ekranu. o: { poza, kat, faza, t, ziarno,
  // klatka, glowa (nazwa planszy głów), wariant (wiersz głów), skora (barwa "#rrggbb" dla głowy do przebarwiania), mowi,
  // dokladnie (bez póz zastępczych), bezCienia }.
  // Zwraca false, gdy postaci albo pozy nie ma lub obraz się jeszcze wczytuje: wołający rysuje wtedy po swojemu.
  function rysuj(g, x, y, h, nazwa, o) {
    const cz = czesci(nazwa), w = spis[cz[0]]; if (!w) return false;
    const poza = o.dokladnie ? (maPoze(nazwa, o.poza) ? o.poza : null) : dobierz(nazwa, o.poza); if (!poza) return false;
    const z = gdziePoza(nazwa, poza), pl = z.p, obr = cz.map((n) => obraz(n, pl)).reverse(); if (obr.includes(null)) return false;      // od dołu: spodnie, potem góra
    const [kol, rz, odb, k5] = pole(z, o.kat ?? Math.PI / 2, o), P = 128, s = h * (w.wys || 1) / WYS;
    const gl = !w.glowa && w.plansze[pl].g, n = (rz * 12 + kol) * 3, gq = gl && wielkoscGlowy(gl) / GLOWA, [gx, gy] = gl ? wGore(pl, n / 3) : [0, 0];
    g.save(); g.translate(x, y); if (!o.bezCienia) cien(g, h * 0.2);
    if (odb) g.scale(-1, 1);
    g.scale(s, s);
    const gn = o.glowa || 'glowy_ludzie', gj = gl && obraz(gn, 'glowa');
    const mowi = o.mowi && Math.sin((o.t || 0) * 11 + (o.ziarno || 0)) > 0, mruga = !mowi && ((o.t || 0) + (o.ziarno || 0) * 3) % 4.3 < 0.13;
    const osoba = (bezSzyi) => {                         // plansza „Głowa”: szyja chowa się pod kołnierz, sama głowa leży na stroju
      const v = pl === 'podstawowa' ? n / 3 + 1 : GLOWA_POLA[pl]?.[n / 3]; if (!v || !gl[n + 2]) return;
      let i = Math.abs(v) - 1; const q = gq; i = (mowi ? MOWI[i] : CICHO[i]) ?? i;
      g.save(); g.translate(gl[n] + gx - SRODEK, gl[n + 1] + gy - STOPY); g.scale(v < 0 ? -q : q, q);
      const sx = (i % 12) * P, sy = (Math.floor(i / 12) + (bezSzyi ? PLANSZE.glowa.rz : 0)) * P, wz = spis[gn].skora;
      if (wz && o.skora) g.drawImage(przebarw(gj, gn, sx, sy, P, wz, o.skora), -64, -60); else g.drawImage(gj, sx, sy, P, P, -64, -60, P, P);
      g.restore();
    };
    const glowa = () => {                                // plansza „Głowy”: osiem osób, jeden rząd to jedna
      if (!gl || !gl[n + 2]) return;
      const gi = obraz(gn, 'glowy'); if (!gi) return;
      const q = gq, u = ulozenie(pl, n / 3), i = u ? u[0] : k5;
      g.save(); g.translate(gl[n] + gx - SRODEK, gl[n + 1] + gy - STOPY); g.scale(q, q);
      if (u) { g.rotate(u[1]); if (u[2]) g.scale(-1, 1); }                 // leży, klęczy, pada: obrócona wokół środka czaszki
      g.drawImage(gi, (mowi && !u ? i + 5 : mruga && i === 0 ? 10 : i) * P, ((o.wariant || 0) % 8) * P, P, P, -64, -60, P, P);
      g.restore();
    };
    if (gl && gl[n + 2]) {                               // po zielonej kuli w stroju zostaje dziura: wnętrze kołnierza to ten sam strój przysunięty do głowy i przyciemniony
      const r = gl[n + 2] + 1.5, d = Math.hypot(gx, gy) || 1, X = gl[n] - SRODEK, Y = gl[n + 1] - STOPY, ux = gx / d, uy = gy / d;
      g.save(); g.beginPath(); g.arc(X, Y, r, 0, 7); g.clip(); g.beginPath(); g.arc(X - ux * r, Y - uy * r, r * 1.02, 0, 7); g.clip();
      for (const img of obr) g.drawImage(img, kol * P, rz * P, P, P, ux * r * 0.95 - SRODEK, uy * r * 0.95 - STOPY, P, P);
      g.globalCompositeOperation = 'multiply'; for (const img of obr) g.drawImage(img, kol * P, rz * P, P, P, ux * r * 0.95 - SRODEK, uy * r * 0.95 - STOPY, P, P); g.restore();
    }
    if (gj) osoba(false); else if (k5 >= 3) glowa();     // tyłem: kołnierz i kaptur zasłaniają kark
    for (const img of obr) g.drawImage(img, kol * P, rz * P, P, P, -SRODEK, -STOPY, P, P);
    if (gj) osoba(true); else if (k5 < 3) glowa();
    g.restore();
    return true;
  }
  // Sama malowana głowa (stojąca), dla ciała z modelu (js/rdzen/plynne.js). (x, y): środek czaszki, r: jej promień w px, o: { kat: kierunek twarzy, obrot,
  // wariant, skora, mowi, t, bezSzyi }. Najpierw z szyją, pod strojem, potem bez szyi, na wierzch.
  function rysujGlowe(g, x, y, r, nazwa, o) {
    const jedna = obraz(nazwa, 'glowa'), img = jedna || obraz(nazwa, 'glowy'); if (!img) return false;
    const P = 128, [kol, rz, odb, k5] = pole(PODSTAWOWA.stoi, o.kat, { klatka: 0 }), q = r / GLOWA, mowi = o.mowi && Math.sin((o.t || 0) * 11) > 0, mruga = !mowi && (o.t || 0) % 4.3 < 0.13; if (!jedna && k5 >= 3 === !!o.bezSzyi) return true;
    g.save(); g.translate(x, y); g.rotate(o.obrot || 0); g.scale(odb ? -q : q, q);
    if (jedna) {
      let i = rz * 12 + kol; i = (mowi ? MOWI[i] : CICHO[i]) ?? i; const sx = (i % 12) * P, sy = (Math.floor(i / 12) + (o.bezSzyi ? PLANSZE.glowa.rz : 0)) * P, wz = spis[nazwa].skora;
      if (wz && o.skora) g.drawImage(przebarw(img, nazwa, sx, sy, P, wz, o.skora), -64, -60); else g.drawImage(img, sx, sy, P, P, -64, -60, P, P);
    } else g.drawImage(img, (mowi ? k5 + 5 : mruga && k5 === 0 ? 10 : k5) * P, ((o.wariant || 0) % 8) * P, P, P, -64, -60, P, P);
    g.restore(); return true;
  }
  // Śmigacz: (x, y) punkt na ziemi pod maszyną, h: wysokość stojącego człowieka w px, unos: wysokość lotu w px ekranu.
  function rysujPojazd(g, x, y, h, nazwa, o) {
    const img = obraz(nazwa, 'pojazd'); if (!img) return false;
    let nr, odb = false;
    if (o.stan === 'zsiada' || o.stan === 'wybuch') { nr = SMIGACZ[o.stan] + Math.min(2, Math.max(0, Math.floor(o.klatka || 0))); odb = Math.cos(o.kat) > 0.01; }
    else {
      let a = o.kat - Math.PI / 2; a = Math.atan2(Math.sin(a), Math.cos(a));                  // 0: do kamery, dodatnie: w lewo
      nr = Math.round(Math.abs(a) / (Math.PI / 8)); odb = a < 0 && nr > 0 && nr < 8; nr += o.jezdziec ? SMIGACZ.jazda : SMIGACZ.pusty;
    }
    const s = h * (spis[nazwa].wys || 1) / WYS;
    g.save(); g.translate(x, y); if (!o.bezCienia) cien(g, h * 0.75);
    g.translate(0, -(o.unos || 0)); if (odb) g.scale(-1, 1); if (o.przechyl) g.rotate(o.przechyl);
    g.scale(s, s); g.drawImage(img, (nr % 6) * 256, Math.floor(nr / 6) * 256, 256, 256, -POJAZD.srodek, -POJAZD.stopy, 256, 256);
    g.restore();
    return true;
  }
  // Zestaw ubrań dla człowieka: "góra+dół" wybrane stałym ziarnem. plec: 'm' | 'k', dla: rola ('' zwykły gość). Gdy są już
  // narysowane ubrania, szkice z manekina wypadają. Z tych samych kilku plansz powstaje góry × doły różnych ludzi.
  function zestaw(ziarno, plec, dla = '', szkice = true) {
    const wez = (warstwa) => { const l = Object.keys(spis).filter((n) => { const s = spis[n]; return s.warstwa === warstwa && (s.plec || plec) === plec && (s.dla || '') === dla; }).sort(), got = l.filter((n) => !spis[n].szkic); return got.length ? got : szkice ? l : []; };
    const g = wez('gora'), dol = wez('dol');
    for (let i = 0; i < g.length; i++) {                 // dół musi mieć choć jedną planszę wspólną z górą
      const gora = g[(ziarno + i) % g.length], d = dol.filter((n) => Object.keys(spis[n].plansze).some((p) => spis[gora].plansze[p]));
      if (d.length) return gora + '+' + d[Math.floor(ziarno / g.length) % d.length];
    }
    return null;
  }
  // Postacie w jednym kawałku (własna głowa, cały strój) dla danej roli i płci, w stałej kolejności.
  const calosci = (dla, plec) => Object.keys(spis).filter((n) => { const s = spis[n]; return !s.warstwa && s.dla === dla && (s.plec || plec) === plec; }).sort();
  // Osoby: głowy z planszą „Głowa” (cała plansza to jedna osoba), w stałej kolejności. dla: '' ludzie albo kod obcego gatunku ("rodianin").
  // Głowa z cechą premium (np. twarz prawdziwej osoby) nigdy nie wchodzi do losowań ani do NPC: zwraca ją tylko osoby(plec, dla, true).
  const osoby = (plec, dla = '', premium = false) => Object.keys(spis).filter((n) => spis[n].plansze.glowa && !!spis[n].premium === premium && (spis[n].dla || '') === dla && (spis[n].plec || plec) === plec).sort();
  return { PLANSZE, POZY, osoby, uklad, SMIGACZ, WYS, STOPY, SRODEK, KULA, GLOWA, POJAZD, spis, dodaj, ma, maPoze, dobierz, kierunek, pole, obraz, rysuj, rysujGlowe, rysujPojazd, zajecie, ZAWODOWE, zestaw, calosci,
    ustawAdres: (a) => { adres = a; }, adres: () => adres };
})();
