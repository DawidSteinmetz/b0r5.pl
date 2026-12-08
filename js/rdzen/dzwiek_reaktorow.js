// Dźwięk reaktorów ISD słyszany z miejsca, w którym stoi postać.
// Każdy reaktor to DzwiekSzumu z własnym profilem barwy, częstotliwością i pomieszczeniem na planie wnętrza.
// Głośność zależy od odległości: czasu dojścia (min) z bieżącego pomieszczenia — tę liczbę API pokładu podaje już
// przy każdym pomieszczeniu (wnetrze.pomieszczenia[].min, zob. api/poklad.php wnetrze_info). Im bliżej reaktora
// pomocniczego, tym bardziej cichnie główny (zagłusza go maszyna obok), ale główny nie milknie całkiem — kadłub
// przenosi jego dudnienie wszędzie.
//
// const r = new ReaktoryISD(ctx, wyjscie);
// r.ustawReaktor('uzbr', { wl: true });          // rozruch do 3600 Hz
// r.ustawReaktor('glowny', { hz: 3600 });        // częstotliwość bazowa z konsoli Reaktory
// r.ustawPolozenie(okr.wnetrze);                 // { tu: { nazwa }, pomieszczenia: [{ nazwa, min }] }
// r.wlacz();  r.wylacz();

import { DzwiekSzumu } from './dzwiek_szumu.js';

// tonyHz — częstotliwości przy 1800 Hz reaktora (przesuwają się z jego Hz), amplitudy w skali szumu.
export const PROFILE_REAKTOROW = {
  glowny: {
    nazwa: 'Reaktor główny', pomieszczenie: 'Główna komora reaktora',
    wl: true, hz: 1800, poziom: 1,
    dzwiek: {},                                   // brzmienie wzorca (sound/szum 12 sec.mp3)
  },
  uzbr: {
    nazwa: 'Reaktor pomocniczy uzbrojenia', pomieszczenie: 'Pomieszczenie zasilania baterii uzbrojenia',
    wl: false, hz: 3600, poziom: 0.4,
    // Jaśniejszy i ostrzejszy, z gryzącym podbiciem i gęstszym, wyższym piskiem kondensatorów; szybciej pulsuje.
    dzwiek: { jasnosc: 1.25, podbicie: [230, 5, 3], tony: 1.6, falowanie: 0.12, lfoHz: [0.5, 0.71],
      tonyHz: [[580, 0.0016], [870, 0.0011], [1740, 0.0008], [2610, 0.0004]] },
  },
  generator: {
    nazwa: 'Główny generator mocy', pomieszczenie: 'Rozdzielnia główna',
    wl: false, hz: 3600, poziom: 0.4,
    // Ciemniejszy i gładki, wyraźne harmoniczne buczenie (jak transformator), spokojne, równe falowanie.
    dzwiek: { jasnosc: 0.85, podbicie: [100, 4, 6], tony: 2, falowanie: 0.05, lfoHz: [0.2, 0.27],
      tonyHz: [[400, 0.002], [800, 0.0012], [1200, 0.0006], [1600, 0.0003]] },
  },
  zapas: {
    nazwa: 'Zapasowy reaktor silników', pomieszczenie: 'Główna maszynownia',
    wl: false, hz: 3600, poziom: 0.4,
    // Najciemniejszy, z grubym dołem i nierównym, głębszym „oddechem” — bliżej silników niż elektryki.
    dzwiek: { jasnosc: 0.75, podbicie: [45, 5, 2], tony: 0.8, falowanie: 0.18, lfoHz: [0.21, 0.29],
      tonyHz: [[523, 0.0009], [1311, 0.0006]] },
  },
  przedni: {
    nazwa: 'Przedni reaktor pomocniczy', pomieszczenie: 'Obsługa przedniego projektora traktora',
    wl: true, hz: 600, poziom: 0.6,
    // Spokojny: głęboki, powolny pomruk z jednym cichym tonem.
    dzwiek: { jasnosc: 1, tony: 0.6, falowanie: 0.06, tonyHz: [[880, 0.0005]] },
  },
};

export const USTAWIENIA_MIKSERA = {
  polowa: 2,         // min dojścia, przy których reaktor jest dwa razy ciszej (odległość ~ jedno sąsiednie pomieszczenie)
  daleko: 12,        // min — gdy pomieszczenia reaktora nie ma w danych
  zagluszanie: 0.6,  // o ile ścisza główny reaktor pomocniczy, przy którym się stoi (działa tylko, gdy jest bliżej niż główny)
  tloGlownego: 0.06, // najniższa głośność głównego — przez kadłub słychać go zawsze
  rozruch: 5,        // s: rozpędzanie przy włączeniu (od 10% Hz do zadanej)
  wybieg: 4,         // s: zwalnianie i wyciszanie przy wyłączeniu
  przejscie: 3,      // s: wygładzenie zmian głośności przy chodzeniu po okręcie
};

const blisko = (min, polowa) => 1 / (1 + Math.max(0, min) / polowa);
const norm = (s) => String(s || '').toLowerCase().trim();

export class ReaktoryISD {
  constructor(ctx, wyjscie = ctx.destination, { profile = PROFILE_REAKTOROW, ...ustawienia } = {}) {
    this.ctx = ctx;
    this.u = { ...USTAWIENIA_MIKSERA, ...ustawienia };
    this.glowne = new GainNode(ctx, { gain: 1 });
    this.glowne.connect(wyjscie);
    this.wlaczone = false;
    this.odl = {};
    this.r = {};
    for (const [kod, p] of Object.entries(profile)) {
      const tor = new GainNode(ctx, { gain: 0 });
      tor.connect(this.glowne);
      this.r[kod] = {
        p, tor, wl: p.wl, hz: p.hz,
        s: new DzwiekSzumu(ctx, tor, { ...p.dzwiek, hz: p.hz, glosnosc: p.poziom, wejscie: this.u.rozruch * 0.6, wyciszenie: this.u.wybieg }),
      };
      this.odl[kod] = this.u.daleko;
    }
  }

  wlacz() {
    this.wlaczone = true;
    for (const r of Object.values(this.r)) if (r.wl) { r.s.ustawHz(r.hz, 0); r.s.wlacz(); }
    this.miksuj(0);
  }

  wylacz() {
    this.wlaczone = false;
    for (const r of Object.values(this.r)) r.s.wylacz();
  }

  // { wl, hz, paliwo } — włączenie rozpędza reaktor od 10% Hz, wyłączenie go wygasza; zmiana Hz w trakcie pracy płynnie.
  // paliwo (0…1, wkład paliwa rdzenia): mniej paliwa — ciszej i ciemniej (przygaszony rdzeń), pełne — poziom wzorca.
  ustawReaktor(kod, { wl, hz, paliwo, czas } = {}) {
    const r = this.r[kod];
    if (!r) return;
    if (paliwo != null && Math.abs((r.paliwo ?? 1) - paliwo) > 1e-3) {
      r.paliwo = Math.max(0, Math.min(1, paliwo));
      r.s.ustawGlosnosc(r.p.poziom * (0.2 + 0.8 * r.paliwo), czas ?? 2);
      r.s.ustawJasnosc((r.p.dzwiek.jasnosc ?? 1) * (0.7 + 0.3 * r.paliwo), czas ?? 2);
    }
    if (hz != null) r.hz = Math.max(1, Math.min(3600, hz));
    const zmiana = wl != null && wl !== r.wl;
    if (wl != null) r.wl = wl;
    if (this.wlaczone) {
      if (zmiana && r.wl) { r.s.ustawHz(r.hz * 0.1, 0); r.s.wlacz(); r.s.ustawHz(r.hz, this.u.rozruch); }
      else if (zmiana) { r.s.ustawHz(r.hz * 0.1, this.u.wybieg); r.s.wylacz(); }
      else if (r.wl) r.s.ustawHz(r.hz, czas ?? 2);
    }
    this.miksuj();
  }

  // Dane wnętrza z API (wnetrze_info): bieżące pomieszczenie i czasy dojścia do pozostałych.
  ustawPolozenie(wnetrze) {
    if (!wnetrze?.tu) return;
    const czasy = new Map((wnetrze.pomieszczenia || []).map((x) => [norm(x.nazwa), Number(x.min)]));
    const odl = {};
    for (const [kod, r] of Object.entries(this.r)) {
      const cel = norm(r.p.pomieszczenie);
      odl[kod] = norm(wnetrze.tu.nazwa) === cel ? 0 : (czasy.get(cel) ?? this.u.daleko);
    }
    this.ustawOdleglosci(odl);
  }

  // { kod: minuty dojścia } — bezpośrednio, np. do testów albo innego planu wnętrza.
  ustawOdleglosci(odl) {
    Object.assign(this.odl, odl);
    this.miksuj();
  }

  ustawGlosnosc(v, czas = 0.3) {
    this.glowne.gain.setTargetAtTime(v, this.ctx.currentTime, czas / 3);
  }

  // Głośność każdego toru (0…1, bez poziomu profilu — ten jest w samym DzwiekSzumu).
  poziomy() {
    const u = this.u, b = {};
    for (const [kod, r] of Object.entries(this.r)) b[kod] = blisko(this.odl[kod], u.polowa);
    const pomocnicze = Object.entries(this.r).filter(([kod, r]) => kod !== 'glowny' && r.wl).map(([kod]) => b[kod]);
    // Zagłuszanie rośnie z tym, o ile reaktor pomocniczy jest bliżej niż główny: w jego pomieszczeniu pełne,
    // w komorze głównego żadne, w równej odległości (np. mostek) też żadne.
    const przewaga = Math.max(0, ...pomocnicze.map((x) => x - b.glowny)) / Math.max(1e-6, 1 - b.glowny);
    const zag = 1 - u.zagluszanie * Math.min(1, przewaga);
    const wynik = {};
    for (const kod of Object.keys(this.r)) wynik[kod] = kod === 'glowny' ? Math.max(u.tloGlownego, b[kod] * zag) : b[kod];
    return wynik;
  }

  miksuj(czas = this.u.przejscie) {
    const t = this.ctx.currentTime;
    for (const [kod, g] of Object.entries(this.poziomy())) {
      const p = this.r[kod].tor.gain;
      if (czas > 0) p.setTargetAtTime(g, t, czas / 3);
      else { p.cancelScheduledValues(t); p.setValueAtTime(g, t); }
    }
  }
}
