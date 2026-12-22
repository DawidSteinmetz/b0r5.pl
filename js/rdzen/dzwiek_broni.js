// Strzały broni okrętowej generowane na żywo (Web Audio, bez plików):
//   turbolaser   — wzorzec sound/wzorzec_turbolaser.mp3 = bateria przy 3600 Hz (tl_hz_max = 1, stopnie natywne 3600/k);
//   działka PDLC — z tego samego silnika: samo „pew” o oktawę wyżej i krótki ogon, seriami;
//   działo jonowe — wzorzec sound/wzorzec_dzialo_jonowe.mp3 = potężne działo przy 7200 Hz; działa jonowe ISD I
//                   mają 1800 Hz (profil uzbrojenia), prawa bateria × 2·jon_hz_p, wieże dodatkowe pół energii.
//
// Skala wysokości: (hz / hzWzorca) ^ wykladnik — 0,5 = pół oktawy w dół na każde dwukrotne zmniejszenie Hz
// (1 = pełna oktawa, jak taśma). Przy działach jonowych moc (hz / 7200) skraca ładowanie i huk, odejmuje basu
// i ścisza — słabe działo brzmi „mniejsze”, a nie niższe (bas na małych głośnikach i tak znika).
//
// Każda funkcja planuje jeden strzał od chwili t0 (czas kontekstu audio) i zwraca czas jego końca:
//   strzalTurbolasera(ctx, wyjscie, t0, { hz: 1800 });
//   seriaPDLC(ctx, wyjscie, t0, { wzmocnienie: true });
//   strzalJonowy(ctx, wyjscie, t0, { hz: 1800, moc: 0.5, obezwl: true });
// `wyjscie` najlepiej z szynaBroni(ctx, tor) — jedna na wszystkie działa, ogranicza salwy.
// Wspólne opcje: glosnosc, pan (-1…1), odl (0 = przy dziale … 1 = daleko: ciszej i przytłumione), los (0 = bez losowości).

export const TURBOLASER = { hzWzorca: 3600, wykladnik: 0.5, poziom: 2.8 };
export const PDLC = { oktawa: 2, ileMin: 3, ileMax: 5, odstepMin: 0.1, odstepMax: 0.16, poziom: 0.8 };
// MC80 (MCC): turbolasery natywnie 2187 Hz = 3⁷, stopnie to potęgi trójki (729, 243 … 3) — poza siatką ISD (3600 = 2⁴·3²·5²).
// Brzmią „zdesynchronizowane”: warstwy strzału lekko się rozjeżdżają (podwójny ćwierk, rozstrojone ślizgi, drżenie).
export const MCC = { hzNatywne: 2187, rozjazd: 1 };
export const JON = { hzWzorca: 7200, hzISD: 1800, wykladnik: 0.5, poziom: 1.2 };

// Stopnie natywne siatki N żył (N/k Hz) — jak suwaki konsoli.
export const stopnieNatywne = (n = 3600, min = 100) => {
  const out = [];
  for (let k = 1; n / k >= min; k++) if (Number.isInteger(n / k)) out.push(n / k);
  return out;
};

const bufory = new WeakMap();
function szumy(ctx) {
  if (!bufory.has(ctx)) {
    const n = Math.round(ctx.sampleRate * 3);
    const bialy = ctx.createBuffer(1, n, ctx.sampleRate), brazowy = ctx.createBuffer(1, n, ctx.sampleRate);
    const b = bialy.getChannelData(0), r = brazowy.getChannelData(0);
    let acc = 0;
    for (let i = 0; i < n; i++) b[i] = Math.random() * 2 - 1;
    for (let p = 0; p < 2; p++) for (let i = 0; i < n; i++) { acc = 0.995 * acc + b[i] * 0.05; if (p) r[i] = acc; }
    bufory.set(ctx, { bialy, brazowy });
  }
  return bufory.get(ctx);
}

const los = (a, b) => a + Math.random() * (b - a);
const MIN = 1e-5;
const LIMIT_DB = -4;
// DynamicsCompressorNode sam dokłada wzmocnienie (makeup ≈ 0,6 × spadek poziomu przy 0 dBFS) — tu je zdejmujemy.
const KOMPENSACJA = Math.pow(10, -0.6 * (-LIMIT_DB * (1 - 1 / 20)) / 20);

// Krzywa parametru: [[czas od t0, wartość], …]; wykładniczo (głośność, częstotliwość) albo liniowo.
function krzywa(param, t0, pkt, wykl = true) {
  param.cancelScheduledValues(t0);
  param.setValueAtTime(Math.max(MIN, pkt[0][1]), t0 + pkt[0][0]);
  for (const [dt, v] of pkt.slice(1)) {
    if (wykl) param.exponentialRampToValueAtTime(Math.max(MIN, v), t0 + dt);
    else param.linearRampToValueAtTime(v, t0 + dt);
  }
}

// Tor jednego strzału: suma → odległość (lowpass) → panorama → głośność → wyjście. Zrodla zatrzymują się na końcu,
// po czym tor się odłącza.
// poziom — przed ogranicznikiem (brzmienie wzorca), skala — za nim (słabsze działo, natężenie, głośność).
function torStrzalu(ctx, wyjscie, t0, czas, u, poziom, skala = 1) {
  const suma = new GainNode(ctx, { gain: 1 });
  const odl = Math.max(0, Math.min(1, u.odl || 0));
  // Ogranicznik jak we wzorcach (nagrania są skompresowane): ścina ostre wierzchołki „pew” i trzasku, barwy nie rusza.
  const przed = new GainNode(ctx, { gain: poziom });
  const lim = new DynamicsCompressorNode(ctx, { threshold: LIMIT_DB, knee: 3, ratio: 20, attack: 0.001, release: 0.12 });
  const lp = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 18000 * Math.pow(1500 / 18000, odl), Q: 0.5 });
  const pan = new StereoPannerNode(ctx, { pan: Math.max(-1, Math.min(1, u.pan || 0)) });
  const gl = new GainNode(ctx, { gain: (u.glosnosc ?? 1) * skala * KOMPENSACJA * (1 - 0.8 * odl) });
  suma.connect(przed).connect(lim).connect(lp).connect(pan).connect(gl).connect(wyjscie);
  const zrodla = [], koniec = t0 + czas;
  const t = {
    suma, zrodla, koniec,
    // Start przesunięty o losowy ułamek okresu: oscylatory nie startują w tej samej fazie (inaczej skoki pił się sumują).
    osc(type, frequency, cel = suma, od = t0) {
      const o = new OscillatorNode(ctx, { type, frequency });
      if (cel) o.connect(cel);
      o.start(od + Math.random() / Math.max(1, frequency));
      zrodla.push(o);
      return o;
    },
    szum(rodzaj, cel = suma, od = t0) { const z = new AudioBufferSourceNode(ctx, { buffer: szumy(ctx)[rodzaj], loop: true }); z.connect(cel); z.start(od, Math.random() * 2.5); zrodla.push(z); return z; },
    gain(g = 0, cel = suma) { const n = new GainNode(ctx, { gain: g }); n.connect(cel); return n; },
    filtr(type, frequency, Q = 0.7, cel = suma, gain = 0) { const n = new BiquadFilterNode(ctx, { type, frequency, Q, gain }); n.connect(cel); return n; },
    zakoncz() {
      for (const z of zrodla) z.stop(koniec);
      zrodla[zrodla.length - 1].onended = () => { try { gl.disconnect(); } catch { /* już odłączone */ } };
      return koniec;
    },
  };
  return t;
}

// Wolne „życie” tonów: wspólne LFO wibrata (cents) na detune oscylatorów.
function wibrato(ctx, t, hz, centy) {
  const lfo = t.osc('sine', hz, null);
  const g = new GainNode(ctx, { gain: centy });
  lfo.connect(g);
  return g;
}

// Wspólna szyna dla wszystkich strzałów (salwy nakładają się): ogranicznik przed wyjściem, żeby kilka strzałów naraz
// nie przesterowało. Zwraca węzeł, który podaje się strzałom jako `wyjscie`.
export function szynaBroni(ctx, wyjscie = ctx.destination) {
  const wej = new GainNode(ctx, { gain: 1 });
  const lim = new DynamicsCompressorNode(ctx, { threshold: -3, knee: 2, ratio: 20, attack: 0.002, release: 0.2 });
  const kom = new GainNode(ctx, { gain: Math.pow(10, -0.6 * (3 * (1 - 1 / 20)) / 20) });
  wej.connect(lim).connect(kom).connect(wyjscie);
  return wej;
}

// ---------------------------------------------------------------------------------------------------- turbolaser
// Budowa wzorca (spektrogram): gęsty szum od basu do ~6 kHz, który z czasem ciemnieje; na starcie ostry ćwierk
// opadający z ~4,5 do ~1,3 kHz w ~90 ms; w ciele kilka rozmytych, wąskopasmowych ślizgów szumu (powtarzają się
// w każdym strzale); dół szumu z drobnym, nieregularnym pulsowaniem.
// Ślizgi: [Hz od, Hz do (przy 3600 Hz baterii), od s, szczyt s, do s, głośność, dobroć Q].
const SLIZGI_TL = [
  [1300, 1150, 0.05, 0.10, 0.30, 0.6, 14],
  [1050, 880, 0.12, 0.20, 0.42, 1.0, 16],
  [470, 400, 0.15, 0.25, 0.55, 0.9, 14],
  [680, 540, 0.80, 0.92, 1.15, 1.3, 18],
  [1250, 1100, 0.90, 1.00, 1.22, 0.5, 16],
  [330, 290, 1.00, 1.15, 1.50, 0.22, 12],
];

// Wspólna część turbolasera i PDLC: ćwierk + szum ciała + ślizgi + pulsujący dół.
// s — parametry: k (mnożnik wysokości), dl (mnożnik czasu), ciala/slizgi/dolu (głośności), cwierk [od Hz, do Hz, czas s].
function wystrzalLaserowy(ctx, t, t0, s, u) {
  const { k, dl } = s, T = (x) => x * dl;
  const zm = () => 1 + los(-0.05, 0.05) * u.los;
  const rj = Math.max(0, s.rozjazd || 0);

  // Ćwierk: wąskie pasmo szumu i sinus, wykładniczo w dół.
  const [cOd, cDo, cCzas] = s.cwierk;
  const gC = t.gain();
  const bpC = t.filtr('bandpass', cOd * k, 7, gC);
  t.szum('bialy', bpC);
  const sin = t.osc('sine', cOd * k, t.gain(0.05, gC));
  const torC = [[0.012, cOd * k * zm()], [0.012 + T(cCzas), cDo * k * zm()], [0.012 + T(cCzas * 2.2), cDo * k * 0.7]];
  krzywa(bpC.frequency, t0, torC);
  krzywa(sin.frequency, t0, torC);
  krzywa(gC.gain, t0, [[0, MIN], [0.012, 0.9 * s.cwierkG], [0.012 + T(cCzas * 0.6), 1.1 * s.cwierkG], [0.012 + T(cCzas * 1.6), MIN]]);
  if (rj > 0) {
    // Rozjazd: drugi ćwierk spóźniony o 20–45 ms i niżej o ~3 półtony — jakby druga lufa wieży strzeliła nie w takt.
    const d = (0.02 + 0.025 * Math.random()) * rj, r = 0.84;
    const g2 = t.gain();
    const bp2 = t.filtr('bandpass', cOd * k * r, 7, g2);
    t.szum('bialy', bp2);
    krzywa(bp2.frequency, t0 + d, torC.map(([x, f]) => [x, f * r]));
    krzywa(g2.gain, t0 + d, [[0, MIN], [0.012, 0.6 * s.cwierkG * rj], [0.012 + T(cCzas * 0.6), 0.8 * s.cwierkG * rj], [0.012 + T(cCzas * 1.6), MIN]]);
  }

  // Ciało: szum z garbem w 400–1000 Hz, opadający ~7 dB/okt. nad 2,5 kHz i ostro nad 6 kHz; góra z czasem ciemnieje.
  const gB = t.gain();
  const lpB = t.filtr('lowpass', 7000 * k, 0.5, gB);
  const lpB2 = t.filtr('lowpass', 1200 * k, 0.4, lpB);
  t.szum('bialy', t.filtr('highpass', 260 * k, 0.5, lpB2));
  krzywa(lpB.frequency, t0, [[0, 8000 * k], [T(0.4), 4500 * k], [T(0.9), 2400 * k], [T(1.4), 2100 * k], [T(2.0), 1900 * k]]);
  krzywa(gB.gain, t0, s.obwiednia.map(([x, v]) => [T(x), v * s.ciala]));
  if (rj > 0) {
    // Drżenie ciała: dwa niewspółmierne LFO na głośności (fazy warstw się mijają).
    const drz = t.gain(1, gB);
    lpB.disconnect(); lpB.connect(drz);
    for (const hz of [5.3 + Math.random(), 8.1 + Math.random()]) t.osc('sine', hz, null).connect(new GainNode(ctx, { gain: 0.14 * rj })).connect(drz.gain);
  }

  // Ślizgi: rozmyte wąskie pasma szumu (wysokie Q), które powoli opadają, z lekkim falowaniem.
  const slizgi = rj > 0
    // Rozjazd: każdy ślizg przesunięty w czasie o ±60 ms i zdublowany ~70 centów wyżej, spóźniony — pasma się dudnią.
    ? s.slizgi.flatMap(([od, doHz, a, sz, b, g, Q]) => {
      const p = los(-0.06, 0.06) * rj, q = p + (0.03 + 0.05 * Math.random()) * rj, m = 1.04;
      return [[od, doHz, a + p, sz + p, b + p, g, Q], [od * m, doHz * m, a + q, sz + q, b + q, g * 0.6 * rj, Q]];
    }).map(([od, doHz, a, sz, b, g, Q]) => [od, doHz, Math.max(0.005, a), Math.max(0.01, sz), b, g, Q])
    : s.slizgi;
  for (const [od, doHz, a, szczyt, b, g, Q] of slizgi) {
    const gS = t.gain();
    const f1 = od * k * zm(), f2 = doHz * k * zm();
    // Pasmowy 2. rzędu ma zbocza 6 dB/okt. — bez obcięcia wąski ślizg wnosi szeroki syk aż do 12 kHz.
    const obc = t.filtr('highpass', Math.min(f1, f2) / 1.6, 0.7, t.filtr('lowpass', Math.max(f1, f2) * 1.6, 0.7, gS));
    const bp = t.filtr('bandpass', f1, Q, obc);
    t.szum('bialy', bp);
    // Falowanie ślizgu: wolne LFO na detune filtra (±~25 centów).
    t.osc('sine', los(2.5, 4), null).connect(new GainNode(ctx, { gain: 25 })).connect(bp.detune);
    krzywa(bp.frequency, t0, [[T(a), f1], [T(b), f2]]);
    // Linia, nie plamka: szybkie wejście, długie trzymanie, zejście w ostatniej ćwiartce.
    krzywa(gS.gain, t0, [[T(a), MIN], [T(szczyt), g * s.slizgow], [T(b - (b - szczyt) * 0.3), g * s.slizgow * 0.7], [T(b), MIN]]);
  }

  // Dół: brązowy szum 45–200 Hz, pulsujący nieregularnie (dwa LFO o niewspółmiernych częstościach).
  const gD = t.gain();
  const puls = t.gain(1, gD);
  for (const [hz, a] of [[17 * zm(), 0.35], [26.3 * zm(), 0.25]]) t.osc('triangle', hz, null).connect(new GainNode(ctx, { gain: a })).connect(puls.gain);
  t.szum('brazowy', t.filtr('lowpass', 210 * k, 0.6, t.filtr('highpass', 45 * k, 0.6, puls)));
  krzywa(gD.gain, t0, s.obwiedniaDolu.map(([x, v]) => [T(x), v * s.dolu]));
}

export function strzalTurbolasera(ctx, wyjscie, t0 = ctx.currentTime + 0.02, opcje = {}) {
  const u = { hz: TURBOLASER.hzWzorca, wykladnik: TURBOLASER.wykladnik, los: 1, ...opcje };
  const k = Math.pow(u.hz / TURBOLASER.hzWzorca, u.wykladnik) * (1 + los(-0.02, 0.02) * u.los);
  const ciez = Math.max(0, Math.log2(TURBOLASER.hzWzorca / u.hz));   // oktawy Hz poniżej wzorca: cięższy, dłuższy
  const dl = 1 + 0.12 * ciez;
  const t = torStrzalu(ctx, wyjscie, t0, 2.5 * dl, u, TURBOLASER.poziom);
  wystrzalLaserowy(ctx, t, t0, {
    k, dl, cwierk: [4500, 1300, 0.09], cwierkG: 2, ciala: 1, slizgow: 3.5, dolu: 0.3, rozjazd: u.rozjazd || 0,
    slizgi: SLIZGI_TL,
    obwiednia: [[0, MIN], [0.01, 0.4], [0.04, 1], [0.5, 0.75], [0.9, 0.5], [1.2, 0.3], [1.6, 0.15], [2.0, 0.05], [2.3, 0.012], [2.45, MIN]],
    obwiedniaDolu: [[0, MIN], [0.015, 1], [0.45, 0.5], [0.9, 0.22], [1.4, 0.07], [2.0, 0.008], [2.3, MIN]],
  }, u);
  return t.zakoncz();
}

// ---------------------------------------------------------------------------------------------------- działka PDLC
// Ten sam wystrzał co turbolaser, ale mały: PDLC.oktawa wyżej, ~4× krócej, bez ciężkiego dołu, jeden ślizg.
// Seria: kilka strzałów co 0,1–0,16 s (wzmocnienie: dłuższa, gęstsza i jaśniejsza).
const SLIZGI_PDLC = [[1050, 880, 0.03, 0.05, 0.11, 0.8, 12], [470, 400, 0.04, 0.06, 0.13, 0.6, 10]];

function strzalPDLC(ctx, wyjscie, t0, u) {
  const k = PDLC.oktawa * (1 + los(-0.05, 0.05) * u.los) * (u.wzmocnienie ? 1.1 : 1);
  const t = torStrzalu(ctx, wyjscie, t0, 0.32, u, PDLC.poziom);
  wystrzalLaserowy(ctx, t, t0, {
    k, dl: 1, cwierk: [3200, 900, 0.035], cwierkG: 1.2, ciala: 0.8, slizgow: 1, dolu: 0.25,
    slizgi: SLIZGI_PDLC,
    obwiednia: [[0, MIN], [0.006, 0.5], [0.015, 1], [0.08, 0.45], [0.18, 0.12], [0.3, MIN]],
    obwiedniaDolu: [[0, MIN], [0.008, 1], [0.12, 0.2], [0.3, MIN]],
  }, u);
  return t.zakoncz();
}

export function seriaPDLC(ctx, wyjscie, t0 = ctx.currentTime + 0.02, opcje = {}) {
  const u = { los: 1, wzmocnienie: false, ...opcje };
  const ile = Math.round(los(PDLC.ileMin, PDLC.ileMax)) + (u.wzmocnienie ? 2 : 0);
  let t = t0, koniec = t0;
  for (let i = 0; i < ile; i++) {
    koniec = strzalPDLC(ctx, wyjscie, t, { ...u, pan: (u.pan || 0) + los(-0.08, 0.08) * u.los });
    t += los(PDLC.odstepMin, PDLC.odstepMax) * (u.wzmocnienie ? 0.7 : 1);
  }
  return koniec;
}

// ---------------------------------------------------------------------------------------------------- działo jonowe
// Ładowanie (buczenie ~118 Hz i dwa falujące tony, które się wspinają) → trzask wyładowania (szum do 12 kHz) →
// huk (dudnienie 75–215 Hz, tony 1–1,3 kHz, elektryczne trzepotanie) → wybrzmienie z tonami 450–700 Hz.
// moc — nastawa jon_moc (0…1 = ×0,5…×1,5): głośność, trzask i gęstość iskrzenia; obezwl — iskrzący ogon;
// ciagly — ogień ciągły: krótsze ładowanie.
export function strzalJonowy(ctx, wyjscie, t0 = ctx.currentTime + 0.02, opcje = {}) {
  const u = { hz: JON.hzWzorca, wykladnik: JON.wykladnik, moc: 0.5, obezwl: false, ciagly: false, los: 1, ...opcje };
  const k = Math.pow(u.hz / JON.hzWzorca, u.wykladnik) * (1 + los(-0.02, 0.02) * u.los);
  const p = Math.max(0.05, Math.min(1.5, u.hz / JON.hzWzorca)), sp = Math.sqrt(p);
  const natezenie = 0.5 + Math.max(0, Math.min(1, u.moc));
  const Tc = 0.9 * (0.4 + 0.6 * sp) * (u.ciagly ? 0.6 : 1);       // ładowanie
  const Tr = 1.4 * (0.5 + 0.5 * sp);                                // huk
  const Td = 1.2 * (0.6 + 0.4 * sp);                                // wybrzmienie
  const koniecHuku = Tc + Tr, czas = Tc + Tr + Td + 0.1;
  const t = torStrzalu(ctx, wyjscie, t0, czas, u, JON.poziom, Math.pow(p, 0.83) * natezenie);

  // 1. Ładowanie.
  const gL = t.gain();
  const lpL = t.filtr('lowpass', 420 * k, 0.8, gL);
  t.osc('sawtooth', 118 * k, t.gain(0.35, lpL));
  t.osc('sawtooth', 119.6 * k, t.gain(0.3, lpL));
  t.osc('sine', 150 * k, t.gain(0.3, gL));
  t.osc('sine', 258 * k, t.gain(0.22, gL));
  const wib = wibrato(ctx, t, 6.5, 0);
  krzywa(wib.gain, t0, [[0, 5], [Tc, 30]], false);
  for (const [od, doHz, a] of [[530, 940, 0.3], [205, 400, 0.35]]) {
    const o = t.osc('triangle', od * k, t.gain(a, gL));
    wib.connect(o.detune);
    krzywa(o.frequency, t0, [[0, od * k], [Tc, doHz * k], [Tc + 0.4, doHz * k * 0.9]]);
  }
  // Syk ładowania: szum w paśmie, które wspina się razem z tonami.
  const bpL = t.filtr('bandpass', 1200 * k, 1.2, t.gain(0.6, gL));
  t.szum('bialy', bpL);
  krzywa(bpL.frequency, t0, [[0, 1000 * k], [Tc, 1800 * k]]);
  krzywa(gL.gain, t0, [[0, MIN], [0.03, 0.15], [Tc * 0.6, 0.35], [Tc, 0.5], [Tc + 0.25, 0.15], [koniecHuku, MIN]]);

  // 2. Trzask wyładowania.
  const gT = t.gain();
  const lpT = t.filtr('lowpass', 12000, 0.5, gT);
  t.szum('bialy', t.filtr('highpass', 400, 0.7, lpT));
  krzywa(lpT.frequency, t0, [[Tc, 12000], [Tc + 0.12, 2500]]);
  krzywa(gT.gain, t0, [[0, MIN], [Tc - 0.01, MIN], [Tc + 0.004, 0.9 * natezenie], [Tc + 0.05, 0.3], [Tc + 0.16, MIN]]);
  const gUd = t.gain();
  krzywa(t.osc('sine', 90 * k, gUd).frequency, t0, [[Tc, 90 * k], [Tc + 0.25, 40 * k]]);
  krzywa(gUd.gain, t0, [[0, MIN], [Tc, MIN], [Tc + 0.01, 0.12 * sp], [Tc + 0.35, MIN]]);

  // 3. Huk: brązowy szum przez dolne pasmo (słabsze działo — mniej basu), dudniące piły, tony 1–1,3 kHz,
  // elektryczne trzepotanie (dwa LFO na głośności).
  const gH = t.gain();
  const trzep = t.gain(1, gH);
  for (const [hz, a] of [[22, 0.22], [13.7, 0.15]]) {
    const l = t.osc('square', hz * (0.8 + 0.4 * sp), null);
    l.connect(new GainNode(ctx, { gain: a })).connect(trzep.gain);
  }
  const dol = t.filtr('highpass', 40 / sp, 0.7, trzep);
  t.szum('brazowy', t.filtr('lowpass', 260 * k, 0.7, t.gain(1.1, dol)));
  const lpH = t.filtr('lowpass', 650 * k, 0.7, dol);
  // Szerokie pasmo huku (we wzorcu 1–6 kHz tylko ~8–10 dB pod dołem).
  const szH = t.gain(0, t.filtr('lowpass', 4500 * k, 0.6, trzep));
  t.szum('bialy', szH);
  krzywa(szH.gain, t0, [[0, MIN], [Tc, MIN], [Tc + 0.12, 0.8], [koniecHuku, 0.4], [koniecHuku + 0.5 * Td, MIN]]);
  for (const [hz, a] of [[75, 0.3], [76.3, 0.25], [108, 0.3], [140, 0.25], [141.8, 0.2], [183, 0.22]]) t.osc('sawtooth', hz * k, t.gain(a, lpH));
  const gTony = t.gain(0, trzep);
  for (const [hz, a] of [[1000, 0.16], [1180, 0.12], [1300, 0.1], [560, 0.12], [760, 0.1]]) t.osc('triangle', hz * k, t.gain(a, gTony));
  krzywa(gTony.gain, t0, [[Tc, MIN], [Tc + 0.05, 1], [Tc + 0.8 * Tr, MIN]]);
  krzywa(gH.gain, t0, [[0, MIN], [Tc, MIN], [Tc + 0.12, 1], [Tc + 0.6 * Tr, 0.85], [koniecHuku, 0.6], [koniecHuku + Td, MIN]]);

  // 4. Wybrzmienie: tony 450–700 Hz.
  const gW = t.gain();
  for (const [hz, a] of [[450, 0.1], [520, 0.12], [640, 0.1], [700, 0.08], [880, 0.12], [1250, 0.12]]) t.osc('triangle', hz * k, t.gain(a, gW));
  krzywa(gW.gain, t0, [[0, MIN], [Tc + 0.6 * Tr, MIN], [koniecHuku, 1.3], [koniecHuku + Td, MIN]]);

  // 5. Obezwładnienie: iskrzenie — krótkie trzaski 2–6 kHz rozsiane po huku i chwilę dłużej.
  if (u.obezwl) {
    const gI = t.gain(0);
    const bpI = t.filtr('bandpass', 3000, 3, gI);
    t.szum('bialy', bpI);
    gI.gain.setValueAtTime(0, t0);
    const ile = Math.round((14 + 22 * Math.max(0, Math.min(1, u.moc))) * (0.5 + 0.5 * sp));
    const czasy = Array.from({ length: ile }, () => t0 + Tc + 0.05 + Math.random() * (Tr + 0.6)).sort((a, b) => a - b);
    let ostatni = -1;
    for (const c of czasy) {
      if (c - ostatni < 0.035) continue;
      ostatni = c;
      const a = los(0.25, 0.8) * natezenie, d = los(0.006, 0.03);
      bpI.frequency.setValueAtTime(los(2000, 6000), c);
      gI.gain.setValueAtTime(0, c);
      gI.gain.linearRampToValueAtTime(a, c + 0.002);
      gI.gain.exponentialRampToValueAtTime(MIN, c + d);
      gI.gain.setValueAtTime(0, c + d + 0.001);
    }
  }
  return t.zakoncz();
}
