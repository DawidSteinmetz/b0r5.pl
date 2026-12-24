// Pliki systemu w pamięci tabletu: datapad uruchamia się nawet przy słabym zasięgu.
// Dane gry (api/) zawsze idą z sieci. Po zmianie plików systemu podbijcie WERSJA.
const WERSJA = 'hololink-563';
const PLIKI = [
  'js/rdzen/jednostki_towarow.js',
  'js/rdzen/cywile.js', 'js/rdzen/plynne.js', 'js/rdzen/ubrania.js', 'js/rdzen/cennik_ubran.json',
  './', 'index.html', 'manifest.webmanifest', 'css/system.css', 'css/gra.css', 'css/cv.css', 'js/rdzen/eote.js', 'js/rdzen/awatar.js', 'js/aplikacje/kreator.js', 'kreator/index.html', 'kreator/kreator.js', 'kreator/kreator.css', 'kreator/plynny.js', 'kreator/ostrosc.js', 'assets/ikona.svg', 'assets/czcionki/aurebesh-original.otf',
  'assets/wnetrza/isd-winda.svg', 'assets/wnetrza/isd-stolowka.svg', 'assets/wnetrza/isd-umywalnia.svg', 'assets/wnetrza/isd-szatnia.svg', 'assets/wnetrza/isd-reaktor.svg', 'assets/wnetrza/isd-korytarz.svg', 'assets/wnetrza/isd-kajuta.svg', 'assets/wnetrza/isd-koszary.svg', 'assets/wnetrza/isd-hangar.svg', 'assets/wnetrza/isd-ambulatorium.svg', 'assets/wnetrza/isd-cela.svg', 'assets/wnetrza/isd-maszynownia.svg', 'assets/wnetrza/isd-centrum.svg', 'assets/wnetrza/isd-zbrojownia.svg', 'assets/wnetrza/isd-magazyn.svg', 'assets/wnetrza/isd-iluminator-okno.svg', 'assets/wnetrza/isd-panorama-okno.svg',
  'assets/frakcje/imperium.webp', 'assets/desant/baza.webp', 'assets/desant/iglo.webp', 'assets/desant/rosliny.webp', 'assets/desant/sentinel.webp', 'js/rdzen/postacie.js', 'assets/postacie/spis.js', 'assets/postacie/szturmowiec/ruch.webp', 'assets/postacie/szturmowiec/walka.webp', 'assets/postacie/szturmowiec/pojazd.webp', 'assets/postacie/zwiadowca/pojazd.webp', 'assets/postacie/oficer/ruch.webp', 'assets/postacie/oficer/walka.webp', 'assets/postacie/oficer/pojazd.webp', 'assets/widoki/rama-okna.webp', 'assets/widoki/rama-kamienna.webp', 'assets/widoki/rama-isd.webp',
  'js/system.js', 'js/rdzen/kafle_lotu.js', 'js/rdzen/api.js', 'js/rdzen/narzedzia.js', 'js/rdzen/dialekt.js', 'js/rdzen/dialekt_basic.js', 'js/rdzen/dialekt_basic_kod.js', 'js/rdzen/dialekt_basic_dane.js', 'js/rdzen/dialekt_basic_reszta.js', 'js/rdzen/urzadzenie.js', 'js/rdzen/scena.js', 'js/rdzen/orbity.js', 'js/rdzen/autopilot.js', 'js/rdzen/kordon.js', 'js/rdzen/nawigacja.js', 'js/rdzen/planety/kula_okna.js', 'js/rdzen/planety/kula_gl.js', 'js/rdzen/planety/tekstura_worker.js', 'js/rdzen/planety/teren.js', 'js/rdzen/planety/lot_nad.js', 'js/rdzen/astro.js', 'js/rdzen/niebo_ziemi.js', 'js/rdzen/krajobraz_gl.js', 'js/rdzen/plan_widoku.js', 'js/rdzen/oboz_pracy.js', 'js/rdzen/ruiny_dzungla.js', 'js/rdzen/lesna_huta.js', 'js/rdzen/gwiazdy_tla.js', 'js/rdzen/napisy_mapy.js', 'js/rdzen/ciala.js', 'js/rdzen/wskazniki.js', 'js/rdzen/dzwiek.js',
  'narzedzia/planety/prototyp/',           // kula w konsoli „Desant” i widok z orbity: strona otwierana w ramce albo w nowej karcie
  'js/rdzen/odtwarzacz_dzwiekow.js', 'js/rdzen/dzwieki_baza.js', 'js/rdzen/dzwieki_baza.json', 'narzedzia/dzwieki/osłona_isd_i_1.json', 'js/rdzen/dzwiek_oslon.js',
  'js/rdzen/dzwiek_trafienia.js', 'js/rdzen/dzwiek_wystrzalu.js', 'js/rdzen/dzwiek_broni.js', 'js/rdzen/oslony_worklet.js', 'js/rdzen/dzwiek_droida.js', // mouse droid na mostku ISD (dźwięki MS1–MS12 idą z sieci)
  'js/rdzen/dzwiek_pokladu.js', 'js/rdzen/dzwiek_szumu.js', 'js/rdzen/dzwiek_reaktorow.js', 'js/rdzen/dzwiek_reaktora_komrk.js', // reaktory ISD i Kom'rka
  'js/aplikacje/holonet.js', 'js/aplikacje/dekoder.js', 'js/aplikacje/kalendarz.js', 'js/aplikacje/symulacje.js', 'js/aplikacje/konsole.js', 'js/aplikacje/mostek.js', 'js/rdzen/kultury.js',
  'js/aplikacje/frakcja.js', 'js/aplikacje/ustawienia.js', 'js/aplikacje/bank.js', 'js/aplikacje/karta.js', 'js/aplikacje/nawigacja.js', 'js/aplikacje/mapa.js', 'js/aplikacje/mapa_ttd.js', 'js/aplikacje/rynek_planety.js', 'js/aplikacje/towar_planety.js', 'js/aplikacje/zaklady.js', 'js/aplikacje/kontrakty.js', 'js/aplikacje/sylwetka_komrk.js', 'js/aplikacje/gielda.js', 'js/aplikacje/nasluch.js', 'js/aplikacje/zaplecze.js', 'js/aplikacje/desant.js', 'js/aplikacje/ladowanie.js', 'js/aplikacje/wyprawa.js', 'js/aplikacje/misje_solo.js', 'js/rdzen/gra/ui.js', 'js/rdzen/gra/scena.js',
  'js/aplikacje/kokpit.js', 'js/aplikacje/kokpit_stanowiska.js', 'js/aplikacje/kokpit_panel.js', 'assets/wnetrza/komrk-kokpit-okno.webp', 'assets/wnetrza/komrk-panel-ramka.webp', // kokpit Kom'rka
  'js/aplikacje/reaktor.js', 'js/aplikacje/reaktor_panel.js', 'assets/wnetrza/reaktor-panel-ramka.webp', // reaktor Kom'rka
  'js/aplikacje/biblioteka_panel.js', 'assets/wnetrza/biblioteka-panel-ramka.webp', // biblioteka i archiwum Kom'rka (stanowisko 6)
  'js/aplikacje/nawigacja_panel.js', 'assets/wnetrza/nawigacja-panel-ramka.webp', // nawigacja automatyczna Kom'rka (stanowisko 4)
  'js/aplikacje/maszynownia_panel.js', // maszynownia Kom'rka (stanowisko 3)
  'assets/wnetrza/maszynownia-panel-ramka.webp', // ramka maszynowni (grafika)
  'js/aplikacje/uzbrojenie_panel.js', 'assets/wnetrza/uzbrojenie-panel-ramka.webp', // uzbrojenie Kom'rka (stanowisko 5)
  'js/aplikacje/wneka_panel.js', 'assets/wnetrza/wneka-panel.webp', // wolne gniazdo kokpitu (stanowisko 7)
  'js/aplikacje/firma.js', 'js/aplikacje/firma/transport.js', 'js/aplikacje/firma/komorka.js', 'js/aplikacje/firma/agencja.js',
  'js/aplikacje/firma/wydobycie.js', 'js/aplikacje/firma/produkcja.js', 'js/aplikacje/firma/finanse.js', 'js/aplikacje/firma/zaklady.js',
];

self.addEventListener('install', (e) => {
  // no-cache: serwer potwierdza niezmienione pliki (304), więc nowa wersja pobiera tylko to, co się zmieniło.
  // Każdy plik osobno: brak jednego (np. 404) nie może zablokować instalacji nowej wersji na telefonach.
  e.waitUntil(caches.open(WERSJA)
    .then((c) => Promise.all(PLIKI.map((p) => c.add(new Request(p, { cache: 'no-cache' })).catch(() => {}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((k) => Promise.all(k.filter((n) => n !== WERSJA).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

// Obsługujemy tylko pliki z listy. Na tej samej domenie żyją inne projekty (np. /_/, /__/),
// których ten skrypt nie może dotykać.
const NASZE = new Set(PLIKI.map((p) => new URL(p, self.registration.scope).href));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // Odpowiedź mapy może zależeć od uprawnień konta, więc nie wolno jej współdzielić w cache offline.
  if (e.request.method === 'GET' && url.pathname.endsWith('/api/') && url.searchParams.get('a') === 'mapa_dane') {
    e.respondWith(fetch(e.request).catch(() => new Response('{}', { status: 503, headers: { 'Content-Type': 'application/json' } })));
    return;
  }
  url.search = ''; url.hash = '';          // np. prototyp/?konsola=1#z123: adres strony w ramce ma też część po #
  if (e.request.method !== 'GET' || !NASZE.has(url.href)) return;
  // Najpierw sieć (świeże pliki), pamięć tylko gdy sieci brak. no-cache: przeglądarka zawsze pyta serwer (304, gdy plik
  // się nie zmienił) — bez tego telefon potrafi dniami brać stary plik z własnej pamięci HTTP.
  e.respondWith(fetch(e.request, { cache: 'no-cache' })
    .then((odp) => {
      const kopia = odp.clone();
      caches.open(WERSJA).then((c) => c.put(e.request, kopia));
      return odp;
    })
    .catch(() => caches.match(e.request)));
});
