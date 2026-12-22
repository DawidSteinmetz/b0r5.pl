// Odtwarzacz efektów osłon i turbolaserów z ustawieniami z dzwieki_baza.json.
// Użycie w obsłudze gestu użytkownika:
//   const audio = new OdtwarzaczDzwiekow();
//   await audio.wlaczOslony(3600);
//   audio.trafienie({ hz: 1800, sila: 0.8 });
//   audio.wystrzal({ hz: 3600, sila: 1, pan: -0.6 });
// Nasze strzały (turbolaser, działo jonowe, działka PDLC) grają generatory z dzwiek_broni.js przez wspólną szynę
// z limiterem, żeby salwy się nie przesterowały.

import { pobierzTorAudio } from './dzwiek.js';
import { wczytajBazeDzwiekow } from './dzwieki_baza.js';
import { DzwiekOslon } from './dzwiek_oslon.js';
import { przygotujTrafienia, trafienieOslony } from './dzwiek_trafienia.js';
import { szynaBroni, strzalTurbolasera, strzalJonowy, seriaPDLC, MCC } from './dzwiek_broni.js';

// Głośność broni względem trafień i osłon: wyrównana z dawnym wystrzałem w paśmie > 250 Hz (tablet), trochę mocniej.
const GLOSNOSC_BRONI = 0.35;

export class OdtwarzaczDzwiekow {
  constructor({ ctx = null, wyjscie = null } = {}) {
    this.ctx = ctx;
    this.wyjscie = wyjscie;
    this.baza = null;
    this.oslona = null;
    this.oslony = [];
    this.generatoryHz = new Map();
    this.magistralaOslon = null;
    this.gotowe = null;
  }

  przygotuj() {
    if (!this.gotowe) {
      this.gotowe = this._przygotuj().catch((e) => {
        this.gotowe = null;
        throw e;
      });
    }
    return this.gotowe;
  }

  async _przygotuj() {
    if (!this.ctx) {
      const tor = pobierzTorAudio();
      if (!tor) throw new Error('Ta przeglądarka nie obsługuje Web Audio');
      this.ctx = tor.ctx;
      this.wyjscie ||= tor.wyjscie;
      this.wyjscieEfektow ||= tor.efekty;
    }
    this.wyjscie ||= this.ctx.destination;
    this.wyjscieEfektow ||= this.wyjscie;
    // Bez czekania: przed dotknięciem ekranu resume() wisi aż do gestu i blokowało cały odtwarzacz (dźwięki „czasem nie”).
    // Kontekst budzi dzwiek.js przy każdym dotknięciu i powrocie do karty.
    this.ctx.resume().catch(() => {});
    this.baza = await wczytajBazeDzwiekow();
    await przygotujTrafienia(this.ctx);
    this.szynaBroni = szynaBroni(this.ctx, this.wyjscieEfektow);
    this.magistralaOslon = new GainNode(this.ctx, { gain: 0.42 });
    this.limiterOslon = new DynamicsCompressorNode(this.ctx, { threshold: -5, knee: 2, ratio: 18, attack: 0.003, release: 0.2 });
    this.magistralaOslon.connect(this.limiterOslon).connect(this.wyjscie);
    this.oslony = [-0.28, 0.28].map((pan) => new DzwiekOslon(this.ctx, this.magistralaOslon, this.baza.oslona, { pan }));
    this.oslona = this.oslony[0]; // zgodność z dotychczasową reakcją dźwiękową na trafienie
    await Promise.all(this.oslony.map((glos) => glos.przygotuj()));
    return this;
  }

  async wlaczOslony(hz = 3600) {
    await this.przygotuj();
    this.oslona.wlacz(hz);
    return this;
  }

  wylaczOslony() {
    this.oslony.forEach((glos) => glos.wylacz());
    this.generatoryHz.clear();
  }

  // Każdy generator ISD ma własny, niezależny głos; `hz_osiagane` śledzi faktyczną pracę generatora.
  async ustawGeneratory(generatory = []) {
    await this.przygotuj();
    generatory.slice(0, 2).forEach((generator, i) => {
      const glos = this.oslony[i];
      const hz = Math.max(0, Number(generator.hz_osiagane) || 0);
      const klucz = generator.id ?? i;
      const poprzednie = this.generatoryHz.get(klucz);
      if (poprzednie === hz && glos.wlaczone === (hz > 0)) return;
      this.generatoryHz.set(klucz, hz);
      if (hz > 0) {
        if (!glos.wlaczone) glos.wlacz(hz);
        else glos.ustawHz(hz);
      } else glos.wylacz();
    });
    for (let i = generatory.length; i < this.oslony.length; i++) this.oslony[i].wylacz();
  }

  async trafienie({ hz = 1800, sila = 1, pan = null } = {}) {
    await this.przygotuj();
    trafienieOslony(this.ctx, this.wyjscieEfektow, this.baza.trafienie_oslony, {
      hz, sila, pan, oslona: this.oslona?.wlaczone ? this.oslona : null,
    });
  }

  // Turbolaser: wysokość z Hz baterii (wzorzec 3600 Hz, pół oktawy na 2× Hz). rozjazd > 0 — MC80: warstwy strzału nie w takt.
  async wystrzal({ hz = 3600, sila = 1, pan = null, rozjazd = 0 } = {}) {
    await this.przygotuj();
    strzalTurbolasera(this.ctx, this.szynaBroni, this.ctx.currentTime + 0.02,
      { hz: Math.max(1, hz), rozjazd, pan: pan ?? (Math.random() * 2 - 1) * 0.6, glosnosc: GLOSNOSC_BRONI * (0.3 + 0.7 * sila) });
  }

  // Działo jonowe: Hz wieży (ISD I 1800 Hz) — słabsze = krótsze ładowanie, mniej basu, ciszej; natężenie jon_moc 0…1.
  async jon({ hz = 1800, moc = 0.5, obezwl = false, ciagly = false, sila = 1, pan = null } = {}) {
    await this.przygotuj();
    strzalJonowy(this.ctx, this.szynaBroni, this.ctx.currentTime + 0.02,
      { hz: Math.max(1, hz), moc, obezwl, ciagly, pan: pan ?? 0, glosnosc: GLOSNOSC_BRONI * (0.5 + 0.5 * sila) });
  }

  // Działka PDLC: krótka seria; wzmocnienie = dłuższa, gęstsza i jaśniejsza.
  async pd({ wzmocnienie = false, pan = null } = {}) {
    await this.przygotuj();
    seriaPDLC(this.ctx, this.szynaBroni, this.ctx.currentTime + 0.02, { wzmocnienie, pan: pan ?? 0, glosnosc: GLOSNOSC_BRONI });
  }

  // Ostrzał z bitwa_stan (pole `ostrzal`: broń tl / jon / pd, kto, do kogo, burta, Hz, lufy, trafienia w kolejnych sekundach bitwy).
  // Odpowiedzi nachodzą na siebie, więc gramy tylko sekundy nowsze od ostatnio zagranej, rozłożone w czasie.
  ostrzal(lista = [], tik = 0, mojNr = null) {
    if (this.tikOstrzalu == null || tik < this.tikOstrzalu) { this.tikOstrzalu = tik; return; }
    const nowe = lista.filter((o) => o.tik >= this.tikOstrzalu);
    const pierwszy = this.tikOstrzalu;
    this.tikOstrzalu = tik;
    const ile = new Map();
    for (const o of nowe) {
      const bron = o.bron || 'tl';
      const nasz = o.z === mojNr, wNas = bron !== 'pd' && o.do === mojNr && o.trafienia > 0;
      if (!nasz && !wNas) continue;
      // Osobne limity: do 3 salw turbolaserów, 1 strzał jonowy i 1 seria PDLC na burtę w sekundzie, 2 trafienia w nas.
      const klucz = `${o.tik}:${nasz}:${nasz ? bron : ''}:${bron === 'pd' ? o.burta : ''}`, n = ile.get(klucz) || 0;
      if (n >= (!nasz ? 2 : bron === 'tl' ? 3 : 1)) continue; // więcej naraz zlewa się w hałas
      ile.set(klucz, n + 1);
      const strona = o.burta === 'l' ? -1 : 1;
      const mcc = o.profil === 'MC80'; // MCC: turbolasery zdesynchronizowane — rozjechany strzał i nierówne odstępy salwy
      setTimeout(() => {
        if (!this.oslony.length) return; // symulacja zamknięta
        const sila = Math.min(1, 0.55 + 0.08 * (nasz ? o.lufy : o.trafienia));
        let gra;
        if (!nasz) gra = this.trafienie({ hz: o.hz, sila });
        else if (bron === 'jon') gra = this.jon({ hz: o.hz, moc: o.moc ?? 0.5, obezwl: !!o.obezwl, ciagly: !!o.ciagly, pan: strona * 0.4 });
        else if (bron === 'pd') gra = this.pd({ wzmocnienie: !!o.wzm, pan: strona * (0.5 + 0.3 * Math.random()) });
        else gra = this.wystrzal({ hz: o.hz, sila, pan: strona * (0.3 + 0.4 * Math.random()), rozjazd: mcc ? MCC.rozjazd : 0 });
        gra.catch(() => {});
      }, Math.min(3000, (o.tik - pierwszy) * 1000) + n * (mcc ? 120 + Math.random() * 450 : 180) + Math.random() * (bron === 'pd' || mcc ? 400 : 160));
    }
  }

  zniszcz() {
    this.wylaczOslony();
    this.oslony.forEach((glos) => glos.zniszcz());
    this.oslony = [];
    this.magistralaOslon?.disconnect();
    this.szynaBroni?.disconnect();
    this.szynaBroni = null;
    this.limiterOslon?.disconnect();
    this.magistralaOslon = null;
    this.limiterOslon = null;
    this.oslona = null;
    this.gotowe = null;
  }
}
