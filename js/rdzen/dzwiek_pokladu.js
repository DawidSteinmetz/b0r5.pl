// Dźwięk maszyn okrętu, na którego pokładzie jest postać — z pola `poklad` odpowiedzi sceny (api/sceny.php dzwiek_pokladu):
//   ISD — pięć reaktorów (dzwiek_reaktorow.js): stan i Hz z nastaw mostka, głośność z odległości od pomieszczeń reaktorów;
//   Kom'rk — cztery rdzenie reaktora (dzwiek_reaktora_komrk.js) z nastaw pulpitu, głośność zależna od pomieszczenia.
// Gra na wspólnym torze audio (wyciszenie aplikacji obejmuje także maszyny). system.js po każdej scenie: ustawPoklad(poklad).

import { pobierzTorAudio } from './dzwiek.js';
import { terazS } from './narzedzia.js';
import { ReaktoryISD, USTAWIENIA_MIKSERA } from './dzwiek_reaktorow.js';
import { ReaktorKomrk } from './dzwiek_reaktora_komrk.js';
import { obliczReaktor } from '../aplikacje/reaktor_panel.js';

const GLOSNOSC_ISD = 0.6;
// Kom'rk: maszynownia tuż przy reaktorze, kokpit najdalej (statek ma 75 m — odległość to raczej ściany niż metry).
const GLOSNOSC_KOMRK = { maszynownia: 0.75, kokpit: 0.3, inne: 0.45 };

let isd = null, komrk = null, zegarKomrk = null, nastawyKomrk = null;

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

export function ustawPoklad(p) {
  const tor = p ? pobierzTorAudio() : null;
  if (p?.rodzaj !== 'isd' || !tor) zatrzymajIsd();
  if (p?.rodzaj !== 'komrk' || !tor) zatrzymajKomrk();
  if (!tor) return;

  if (p.rodzaj === 'isd') {
    if (!isd) { isd = new ReaktoryISD(tor.ctx, tor.wyjscie); isd.ustawGlosnosc(GLOSNOSC_ISD, 0); }
    for (const [kod, r] of Object.entries(p.reaktory || {})) isd.ustawReaktor(kod, { wl: !!r.wl, hz: Number(r.hz) || 1 });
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
    const odswiez = () => komrk.aktualizuj(obliczReaktor(nastawyKomrk, terazS()));
    odswiez();
    if (!komrk.wlaczone) komrk.wlacz();
    zegarKomrk ||= setInterval(odswiez, 500);
  }
}
