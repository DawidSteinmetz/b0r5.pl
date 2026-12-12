// Dźwięk maszyn okrętu, na którego pokładzie jest postać — z pola `poklad` odpowiedzi sceny (api/sceny.php dzwiek_pokladu):
//   ISD — pięć reaktorów (dzwiek_reaktorow.js): stan i Hz z nastaw mostka, głośność z odległości od pomieszczeń reaktorów;
//   Kom'rk — cztery rdzenie reaktora (dzwiek_reaktora_komrk.js) z nastaw pulpitu, głośność zależna od pomieszczenia.
// Gra na wspólnym torze audio (wyciszenie aplikacji obejmuje także maszyny). system.js po każdej scenie: ustawPoklad(poklad).
//
// Scena przychodzi co 6 s, a pulpity zapisują nastawy z opóźnieniem — żeby ruch suwaka było słychać od razu, pulpity
// podają nastawę także tutaj (nastawaPokladuISD z konsol mostka, nastawyPokladuKomrk z pulpitu reaktora Kom'rka).
// Taka nastawa lokalna wygrywa z odczytem serwera, dopóki serwer jej nie potwierdzi (albo przez WAZNOSC_LOKALNYCH_MS).

import { pobierzTorAudio } from './dzwiek.js';
import { terazS } from './narzedzia.js';
import { ReaktoryISD, USTAWIENIA_MIKSERA } from './dzwiek_reaktorow.js';
import { ReaktorKomrk } from './dzwiek_reaktora_komrk.js';
import { obliczReaktor } from '../aplikacje/reaktor_panel.js';

const GLOSNOSC_ISD = 0.6;
// Kom'rk: maszynownia tuż przy reaktorze, kokpit najdalej (statek ma 75 m — odległość to raczej ściany niż metry).
const GLOSNOSC_KOMRK = { maszynownia: 0.75, kokpit: 0.3, inne: 0.45 };
const WAZNOSC_LOKALNYCH_MS = 20000;
const PRZEJSCIE_LOKALNE_S = 0.8; // s: zmiana Hz z ruchu suwaka (z serwera — domyślne 2 s)

// Nastawy mostka ISD → reaktory (to samo co api/sceny.php dzwiek_pokladu; tu na wypadek nastaw lokalnych).
// Domyślne wartości jak BITWA_NASTAWY: częstotliwość bazowa 0,5 (1800 Hz), reaktory pomocnicze stoją (włącza je alarm).
const DOMYSLNE_ISD = { czest_bazowa: 0.5, wklad_paliwa: 1, uzbr_max: 0, gen_max: 1, moc_zapas: 0, moc_przedni: 0 };
const ALARM_ISD = ['uzbr_max', 'moc_zapas', 'moc_przedni'];   // alarm ustawia moc reaktorów P1–P3
const WLACZNIKI_ISD = {
  generator: ['sync_gen_glowny', 'sync_glowny_gen', 'sync_gen_os', 'sync_gen_sil'],
};
const HZ_ISD = { glowny: ['czest_bazowa', 3600], uzbr: ['uzbr_max', 3600], generator: ['gen_max', 3600], zapas: ['moc_zapas', 3600], przedni: ['moc_przedni', 1200] };
const KLUCZE_ISD = new Set([...Object.values(HZ_ISD).map(([k]) => k), ...Object.values(WLACZNIKI_ISD).flat(), 'wklad_paliwa']);

export function reaktoryZNastaw(n = {}) {
  const v = (k) => Number(n[k] ?? DOMYSLNE_ISD[k] ?? 0);
  const out = {};
  for (const [kod, [k, max]] of Object.entries(HZ_ISD)) {
    const hz = Math.round(max * v(k));
    const wl = WLACZNIKI_ISD[kod] ? WLACZNIKI_ISD[kod].some((x) => v(x) >= 0.5) : true;
    out[kod] = { wl: wl && hz >= 1, hz };
  }
  out.glowny.paliwo = v('wklad_paliwa');   // wkład paliwa rdzenia: głośność i barwa reaktora głównego
  return out;
}

let isd = null, komrk = null, zegarKomrk = null, nastawyKomrk = null;
let ostatni = null;                 // ostatnie `poklad` z serwera
const lokalneIsd = {};              // kod nastawy → { v, t }
let lokalneKomrk = null;            // { n, t }

function glosnoscKomrk(pomieszczenie) {
  const p = String(pomieszczenie || '').toLowerCase();
  return p.includes('maszynown') ? GLOSNOSC_KOMRK.maszynownia : p.includes('kokpit') ? GLOSNOSC_KOMRK.kokpit : GLOSNOSC_KOMRK.inne;
}

function zatrzymajIsd() { isd?.wylacz(); }
function zatrzymajKomrk() {
  komrk?.wylacz();
  clearInterval(zegarKomrk);
  zegarKomrk = null;
}

// Reaktory ISD z nastaw serwera i lokalnych; nastawa lokalna znika, gdy serwer ma już tę samą wartość albo minął czas.
function reaktoryIsd(p) {
  if (!p.nastawy) return p.reaktory || {};
  const n = { ...p.nastawy };
  for (const [k, l] of Object.entries(lokalneIsd)) {
    if (Date.now() - l.t > WAZNOSC_LOKALNYCH_MS || Math.abs(Number(p.nastawy[k] ?? NaN) - l.v) < 1e-4) delete lokalneIsd[k];
    else n[k] = l.v;
  }
  return reaktoryZNastaw(n);
}

function zastosujIsd(p, czas) {
  for (const [kod, r] of Object.entries(reaktoryIsd(p))) isd.ustawReaktor(kod, { wl: !!r.wl, hz: Number(r.hz) || 1, paliwo: r.paliwo, czas });
}

function nastawyKomrkTeraz() {
  if (lokalneKomrk && Date.now() - lokalneKomrk.t > WAZNOSC_LOKALNYCH_MS) lokalneKomrk = null;
  return lokalneKomrk?.n || nastawyKomrk;
}
const odswiezKomrk = () => komrk?.aktualizuj(obliczReaktor(nastawyKomrkTeraz(), terazS()));

export function ustawPoklad(p) {
  const tor = p ? pobierzTorAudio() : null;
  if (p?.rodzaj !== 'isd' || !tor) zatrzymajIsd();
  if (p?.rodzaj !== 'komrk' || !tor) zatrzymajKomrk();
  if (Number(p?.okret_id) !== Number(ostatni?.okret_id)) { for (const k in lokalneIsd) delete lokalneIsd[k]; lokalneKomrk = null; }
  ostatni = p || null;
  if (!tor) return;

  if (p.rodzaj === 'isd') {
    if (!isd) { isd = new ReaktoryISD(tor.ctx, tor.wyjscie); isd.ustawGlosnosc(GLOSNOSC_ISD, 0); }
    zastosujIsd(p);
    // Bez planu wnętrza (brak pomieszczenia) — reaktory daleko; główny i tak słychać przez kadłub.
    const odl = {};
    for (const [kod, m] of Object.entries(p.odl || {})) odl[kod] = m == null ? USTAWIENIA_MIKSERA.daleko : Number(m);
    isd.ustawOdleglosci(odl);
    if (!isd.wlaczone) isd.wlacz();
  }

  if (p.rodzaj === 'komrk') {
    if (!komrk) komrk = new ReaktorKomrk(tor.ctx, tor.wyjscie);
    nastawyKomrk = p.nastawy || null;
    komrk.ustawGlosnosc(glosnoscKomrk(p.pomieszczenie), 1.5);
    // Mechanika pulpitu liczy rozruch po resecie i program regeneracyjny z czasu — odświeżamy co pół sekundy.
    odswiezKomrk();
    if (!komrk.wlaczone) komrk.wlacz();
    zegarKomrk ||= setInterval(odswiezKomrk, 500);
  }
}

// Konsola mostka ISD (rozkaz nastawa / synchronizuj / przelacz) — słychać od razu, jeśli postać jest na tym okręcie.
export function nastawaPokladuISD(okretId, kod, wartosc) {
  if (kod === 'alarm') { for (const k of ALARM_ISD) nastawaPokladuISD(okretId, k, wartosc); return; }
  if (!KLUCZE_ISD.has(kod) || ostatni?.rodzaj !== 'isd' || !ostatni.nastawy || Number(okretId) !== Number(ostatni.okret_id)) return;
  lokalneIsd[kod] = { v: Number(wartosc), t: Date.now() };
  if (isd?.wlaczone) zastosujIsd(ostatni, PRZEJSCIE_LOKALNE_S);
}

// Pulpit reaktora Kom'rka (kokpit, stanowisko 2): nastawy przy każdym ruchu kontrolki.
export function nastawyPokladuKomrk(nastawy) {
  if (ostatni?.rodzaj !== 'komrk' || !nastawy) return;
  lokalneKomrk = { n: nastawy, t: Date.now() };
  odswiezKomrk();
}
