// Szum reaktora głównego liczony na żywo — odpowiednik nagrania sound/szum 12 sec.mp3, które brzmi jak reaktor
// przy domyślnej częstotliwości bazowej 1800 Hz. Inna częstotliwość przesuwa całe brzmienie jak przyspieszenie
// taśmy: 3600 Hz = oktawa wyżej, szybsze „oddychanie”, a dwa razy szersze pasmo daje dwa razy większą moc (+3 dB).
// Analiza wzorca: prawie mono (korelacja L/P 0,997), rozkład gaussowski, energia 30–200 Hz
// z garbem przy ~60 Hz i słabszymi przy ~100, ~145, ~185 Hz; powyżej 200 Hz spadek ~-19 dB/okt,
// pod nim cichy „brązowy” ogon do ~2,5 kHz. Do tego trzy stałe, bardzo ciche tony
// (716, 964, 2019 Hz, ok. -40…-50 dB pod szumem) — elektryczne buczenie w tle.
// Głośność faluje ±2 dB — większość z tego daje sam wąskopasmowy szum; LFO tylko dokłada wolne „oddychanie”.
//
// Inne reaktory to ten sam szum z własną barwą (profil): jasność filtrów, podbicie, własne tony elektryczne
// i tempo falowania — zob. PROFILE_REAKTOROW w dzwiek_reaktorow.js.
//
// const s = new DzwiekSzumu(ctx, wyjscie);  s.wlacz();  s.ustawHz(3600);  s.ustawGlosnosc(0.5);  s.wylacz();

export const HZ_WZORCA = 1800; // częstotliwość reaktora, przy której generator brzmi jak nagranie

export const DOMYSLNE = {
  glosnosc: 1,       // 1 ≈ poziom wzorca (RMS ok. -15 dBFS); tory efektów zwykle chcą mniej
  hz: HZ_WZORCA,     // częstotliwość bazowa reaktora (1…3600 Hz)
  jasnosc: 1,        // mnożnik barwy (tylko filtry szumu): <1 ciemniej / głębiej, >1 jaśniej
  tony: 1,           // udział cichych tonów elektrycznych (0 = bez)
  tonyHz: null,      // [[Hz przy 1800 Hz reaktora, amplituda], …]; null = tony reaktora głównego
  podbicie: null,    // [Hz przy 1800 Hz reaktora, dB, Q] — dodatkowy rezonans korpusu; null = bez
  filtry: null,      // [[typ, Hz przy 1800 Hz reaktora, Q, dB], …] — dodatkowe filtry barwy (przesuwają się z Hz i jasnością)
  falowanie: 0.1,    // głębokość wolnej modulacji głośności (0,1 ≈ ±1 dB)
  lfoHz: [0.33, 0.417], // tempo „oddychania” przy 1800 Hz reaktora
  wejscie: 1.5,      // s
  wyciszenie: 2,     // s
};

const DLUGOSC_BUFORA = 9; // s; nieparzysta wobec LFO, żeby pętla bufora nie była słyszalna
const bufory = new WeakMap();

function przygotujBufory(ctx) {
  if (!bufory.has(ctx)) {
    const n = Math.round(ctx.sampleRate * DLUGOSC_BUFORA);
    const bialy = ctx.createBuffer(1, n, ctx.sampleRate), brazowy = ctx.createBuffer(1, n, ctx.sampleRate);
    const b = bialy.getChannelData(0), r = brazowy.getChannelData(0);
    let acc = 0;
    // Dwa przebiegi integratora, żeby koniec bufora płynnie przechodził w początek.
    for (let p = 0; p < 2; p++) {
      for (let i = 0; i < n; i++) {
        if (p === 0) b[i] = Math.random() * 2 - 1;
        acc = 0.998 * acc + b[i] * 0.02;
        if (p === 1) r[i] = acc;
      }
    }
    bufory.set(ctx, { bialy, brazowy });
  }
  return bufory.get(ctx);
}

// Wzmocnienia wyliczone dla tego łańcucha filtrów (biały szum ±1 → RMS 0,081).
const DO_POZIOMU = 2.1;     // RMS 0,17 jak we wzorcu
const BRAZ = 0.088;         // ogon średnich pasm: -28 dB względem dudnienia
const TONY = [[716, 0.0013], [963.6, 0.001], [2018.7, 0.00036]];

export class DzwiekSzumu {
  constructor(ctx, wyjscie = ctx.destination, ustawienia = {}) {
    this.ctx = ctx;
    this.wyjscie = wyjscie;
    this.u = { ...DOMYSLNE, ...ustawienia };
    this.wezly = null;
    this.wlaczone = false;
    this.zegar = null;
  }

  zbuduj() {
    const ctx = this.ctx, u = this.u, { bialy, brazowy } = przygotujBufory(ctx);
    const start = (buf) => {
      const z = new AudioBufferSourceNode(ctx, { buffer: buf, loop: true });
      z.start(0, Math.random() * DLUGOSC_BUFORA);
      return z;
    };
    // Q filtrów lowpass/highpass w Web Audio jest w dB: -3 ≈ Butterworth, 0 ≈ lekki garb.
    const f = (type, frequency, Q, gain = 0) => new BiquadFilterNode(ctx, { type, frequency, Q, gain });
    const lancuch = (zr, filtry) => filtry.reduce((a, b) => a.connect(b), zr);

    const suma = new GainNode(ctx, { gain: 1 });
    // Dudnienie: biały szum → pasmo 38–190 Hz z rezonansami korpusu.
    const filtryDudnienia = [
      f('highpass', 38, -3), f('highpass', 38, 0),
      f('lowpass', 130, 0), f('lowpass', 190, -3),
      f('peaking', 62, 2, 7), f('peaking', 100, 4, 2), f('peaking', 148, 4, 6),
      f('peaking', 185, 5, 6), f('peaking', 125, 4, -2),
    ];
    if (u.podbicie) filtryDudnienia.push(f('peaking', u.podbicie[0], u.podbicie[2] ?? 4, u.podbicie[1]));
    for (const [typ, hz, q, db] of u.filtry || []) filtryDudnienia.push(f(typ, hz, q, db ?? 0));
    const zrDud = start(bialy);
    lancuch(zrDud, filtryDudnienia).connect(suma);
    // Ogon średnich pasm: szum brązowy 220 Hz – 2,5 kHz.
    const filtryOgona = [f('highpass', 220, -3), f('lowpass', 2200, -3), f('lowpass', 3000, -3)];
    const zrBraz = start(brazowy);
    const glBraz = new GainNode(ctx, { gain: BRAZ });
    lancuch(zrBraz, filtryOgona).connect(glBraz).connect(suma);
    // Stałe ciche tony.
    const glTony = new GainNode(ctx, { gain: u.tony });
    const osc = (u.tonyHz || TONY).map(([hz, a]) => {
      const o = new OscillatorNode(ctx, { frequency: hz });
      o.f0 = hz;
      o.connect(new GainNode(ctx, { gain: a })).connect(glTony);
      o.start();
      return o;
    });
    glTony.connect(suma);

    // Wolne oddychanie głośności: dwa LFO o niewspółmiernych częstotliwościach (jak 0,33 i 0,42 Hz we wzorcu).
    const modul = new GainNode(ctx, { gain: 1 });
    const lfo = u.lfoHz.map((hz) => {
      const o = new OscillatorNode(ctx, { frequency: hz });
      o.f0 = hz;
      const g = new GainNode(ctx, { gain: u.falowanie / 2 });
      o.connect(g).connect(modul.gain);
      o.start(ctx.currentTime + Math.random() * 3);
      return { o, g };
    });
    const poziom = new GainNode(ctx, { gain: 0 });
    suma.connect(modul).connect(poziom).connect(this.wyjscie);

    this.wezly = {
      zrodla: [zrDud, zrBraz, ...osc, ...lfo.map((l) => l.o)],
      // Wszystko, co przesuwa się z częstotliwością reaktora: filtry (także z jasnością), tony i LFO (tylko z Hz).
      strojone: [...[...filtryDudnienia, ...filtryOgona].map((n) => ({ n, f0: n.frequency.value, barwa: true })),
        ...[...osc, ...lfo.map((l) => l.o)].map((n) => ({ n, f0: n.f0, barwa: false }))],
      glTony, lfo, poziom, wszystkie: [suma, glBraz, modul, ...filtryDudnienia, ...filtryOgona],
    };
    this.przestroj(0);
  }

  wlacz() {
    clearTimeout(this.zegar);
    if (!this.wezly) this.zbuduj();
    this.wlaczone = true;
    const g = this.wezly.poziom.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(this.u.glosnosc * DO_POZIOMU, t + this.u.wejscie);
  }

  wylacz() {
    if (!this.wezly) return;
    this.wlaczone = false;
    const g = this.wezly.poziom.gain, t = this.ctx.currentTime, czas = this.u.wyciszenie;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0, t + czas);
    clearTimeout(this.zegar);
    this.zegar = setTimeout(() => this.rozbierz(), (czas + 0.2) * 1000);
  }

  rozbierz() {
    if (!this.wezly || this.wlaczone) return;
    for (const z of this.wezly.zrodla) { try { z.stop(); } catch { /* już zatrzymane */ } }
    for (const n of this.wezly.wszystkie) { try { n.disconnect(); } catch { /* już odłączone */ } }
    this.wezly.poziom.disconnect();
    this.wezly = null;
  }

  ustawGlosnosc(v, czas = 0.3) {
    this.u.glosnosc = v;
    if (this.wezly && this.wlaczone) this.wezly.poziom.gain.setTargetAtTime(v * DO_POZIOMU, this.ctx.currentTime, czas / 3);
  }

  // Częstotliwość bazowa reaktora: przy 1800 Hz brzmi jak nagranie, 3600 Hz = oktawa wyżej i dwa razy mocniej.
  ustawHz(hz, czas = 2) {
    this.u.hz = Math.max(1, Math.min(3600, hz));
    this.przestroj(czas);
  }

  ustawJasnosc(m, czas = 0.5) {
    this.u.jasnosc = m;
    this.przestroj(czas);
  }

  przestroj(czas) {
    if (!this.wezly) return;
    const m = this.u.hz / HZ_WZORCA, t = this.ctx.currentTime, nyq = this.ctx.sampleRate / 2 - 100;
    for (const { n, f0, barwa } of this.wezly.strojone) {
      const cel = Math.min(nyq, f0 * m * (barwa ? this.u.jasnosc : 1));
      if (czas > 0) n.frequency.setTargetAtTime(cel, t, czas / 3);
      else { n.frequency.cancelScheduledValues(t); n.frequency.setValueAtTime(cel, t); }
    }
  }

  ustawTony(v, czas = 0.3) {
    this.u.tony = v;
    if (this.wezly) this.wezly.glTony.gain.setTargetAtTime(v, this.ctx.currentTime, czas / 3);
  }
}
