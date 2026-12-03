// Dźwięk głównego reaktora Kom'rka: cztery rdzenie R1–R4, każdy to osobny szum (DzwiekSzumu) na swojej częstotliwości.
// Lewa para (R1, R3) gra trochę z lewej, prawa (R2, R4) z prawej. Każdy rdzeń ma własne tony, więc rozstrojone rdzenie
// dudnią (tak jak pokazuje pulpit), a zgrane brzmią czysto.
// Barwa rdzenia jest celowo inna niż reaktor ISD przy tych samych Hz: lżejsza i smuklejsza — bez głębokiego dołu,
// węższe pasmo wyżej, czystszy wysoki ton i szybsze, płytsze falowanie. Mały reaktor, mały okręt.
//
// Stan bierze wprost z mechaniki pulpitu (js/aplikacje/reaktor_panel.js, obliczReaktor): Hz każdego rdzenia (z rozruchem
// po resecie i programem regeneracyjnym), wyłączone rdzenie, tłumienie par, maksymalna moc i przegrzanie.
//
// const r = new ReaktorKomrk(ctx, wyjscie);  r.wlacz();  r.aktualizuj(obliczReaktor(nastawy, teraz));  r.wylacz();

import { DzwiekSzumu } from './dzwiek_szumu.js';

// Częstotliwości w profilu są podane dla 1800 Hz (jak w DzwiekSzumu) — przy 900 Hz rdzenia wszystko jest o połowę niżej.
export const PROFIL_RDZENIA_KOMRK = {
  jasnosc: 2.6,                                             // pasmo szumu ~2,6× wyżej niż ISD przy tych samych Hz
  filtry: [['highpass', 75, 0], ['highpass', 75, -3],       // wycięty głęboki dół — „lekki”
    ['lowpass', 210, -3], ['peaking', 150, 3, 3]],          // węższe pasmo z wyraźnym środkiem — „smukły”
  tony: 1,
  tonyHz: [[1200, 0.0035], [2400, 0.0012], [3300, 0.0005]], // czysty wysoki ton rdzenia (przy 900 Hz: 600 / 1200 / 1650 Hz)
  falowanie: 0.07,
  lfoHz: [1.0, 1.37],                                       // przy 900 Hz: 0,5 i 0,68 Hz — szybciej niż ISD
};

export const USTAWIENIA_KOMRK = {
  poziomRdzenia: 0.4,   // cztery rdzenie razem ≈ 0,8 poziomu reaktora ISD przy tych samych Hz
  panorama: [-0.35, 0.35, -0.2, 0.2], // R1, R2, R3, R4
  tlumienie: { jasnosc: 0.8, glosnosc: 0.7 },
  maks: { jasnosc: 1.08, glosnosc: 1.2 },
  przegrzanie: { tony: 3 },  // przegrzany rdzeń piszczy
  wygladzenie: 0.4,     // s: zmiany suwaków
};

const RDZENIE = ['R1', 'R2', 'R3', 'R4'];
const PARA = { R1: 'L', R2: 'P', R3: 'L', R4: 'P' };
const STAN_DOMYSLNY = {
  rdzenie: Object.fromEntries(RDZENIE.map((k) => [k, { wl: true, hz: 900, przegrzany: false }])),
  nastawy: { tlum: { L: false, P: false }, maks: false },
};

export class ReaktorKomrk {
  constructor(ctx, wyjscie = ctx.destination, { profil = PROFIL_RDZENIA_KOMRK, ...ustawienia } = {}) {
    this.ctx = ctx;
    this.u = { ...USTAWIENIA_KOMRK, ...ustawienia };
    this.profil = profil;
    this.glowne = new GainNode(ctx, { gain: 1 });
    this.glowne.connect(wyjscie);
    this.wlaczone = false;
    this.R = STAN_DOMYSLNY;
    this.rdzenie = {};
    RDZENIE.forEach((k, i) => {
      const pan = ctx.createStereoPanner ? new StereoPannerNode(ctx, { pan: this.u.panorama[i] }) : new GainNode(ctx);
      pan.connect(this.glowne);
      this.rdzenie[k] = new DzwiekSzumu(ctx, pan, { ...profil, hz: 900, glosnosc: this.u.poziomRdzenia, wejscie: 1, wyciszenie: 1.5 });
    });
  }

  wlacz() {
    this.wlaczone = true;
    this.zastosuj(0);
  }

  wylacz() {
    this.wlaczone = false;
    for (const s of Object.values(this.rdzenie)) s.wylacz();
  }

  // R — wynik obliczReaktor(nastawy, teraz) z pulpitu; wołać przy każdej zmianie nastaw i co ~0,5 s w czasie
  // rozruchu po resecie (Hz rdzeni rośnie wtedy od 20%).
  aktualizuj(R) {
    this.R = R || STAN_DOMYSLNY;
    if (this.wlaczone) this.zastosuj();
  }

  zastosuj(czas = this.u.wygladzenie) {
    const u = this.u, p = this.profil, n = this.R.nastawy;
    for (const k of RDZENIE) {
      const r = this.R.rdzenie[k], s = this.rdzenie[k];
      if (!r?.wl || !(r.hz > 0)) { if (s.wlaczone) s.wylacz(); continue; }
      const tl = n.tlum?.[PARA[k]], maks = n.maks;
      s.ustawHz(r.hz, czas);
      s.ustawJasnosc(p.jasnosc * (tl ? u.tlumienie.jasnosc : 1) * (maks ? u.maks.jasnosc : 1), czas);
      s.ustawTony(p.tony * (r.przegrzany ? u.przegrzanie.tony : 1), czas);
      s.ustawGlosnosc(u.poziomRdzenia * (tl ? u.tlumienie.glosnosc : 1) * (maks ? u.maks.glosnosc : 1), czas);
      if (!s.wlaczone) s.wlacz();
    }
  }

  ustawGlosnosc(v, czas = 0.3) {
    this.glowne.gain.setTargetAtTime(v, this.ctx.currentTime, czas / 3);
  }
}
