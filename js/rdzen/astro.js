// Astronomia gry liczona na tablecie: dzień i noc w lokacji oraz położenia w układzie planetarnym.
// Parametry („cykl”) podaje serwer (api/astro.php). Kąty w stopniach, układ mapy:
// 0° = wschód, 90° = północ, przeciwnie do ruchu wskazówek zegara. Czas: sekundy UTC.

import { terazS } from './narzedzia.js';

const RAD = Math.PI / 180;
const norm360 = (k) => ((k % 360) + 360) % 360;

const dni = (cykl, t) => (t - cykl.epoka) / 86400;

// Położenie planety wokół słońca, kierunek do słońca i księżyce (kąty w układzie mapy).
export function stanUkladu(cykl, t = terazS()) {
  const d = dni(cykl, t);
  const katPlanety = norm360(cykl.faza_orbity + 360 * d / cykl.rok_dni);
  return {
    katPlanety,
    katSlonca: norm360(katPlanety + 180), // kierunek od planety do słońca
    ksiezyce: (cykl.ksiezyce || []).map((k) => ({ ...k, kat: norm360(k.faza + 360 * d / k.okres_dni) })),
  };
}

// Deklinacja słońca (pory roku) i kąt godzinny w danej długości geograficznej.
function deklinacja(cykl, t) {
  return cykl.nachylenie * Math.sin((360 * dni(cykl, t) / cykl.rok_dni + cykl.faza_roku) * RAD);
}

function katGodzinny(cykl, dl, t) {
  return norm360(cykl.faza_obrotu + 360 * (t - cykl.epoka) / (cykl.doba_h * 3600) + dl + 180) - 180;
}

// Długość geograficzna (−180…180), nad którą jest ciało w kierunku `kier` (układ mapy, od planety); bez `kier` słońce.
// To samo co atm_dl_pod w api/atmosfera.php.
export function dlugoscPod(cykl, kier = null, t = terazS()) {
  const odSlonca = kier === null ? 0 : kier - stanUkladu(cykl, t).katSlonca;
  return norm360(odSlonca - cykl.faza_obrotu - 360 * (t - cykl.epoka) / (cykl.doba_h * 3600) + 180) - 180;
}

// Wysokość słońca nad horyzontem w lokacji (stopnie).
export function wysokoscSlonca(cykl, szer, dl, t = terazS()) {
  const dek = deklinacja(cykl, t) * RAD;
  const fi = szer * RAD;
  const H = katGodzinny(cykl, dl, t) * RAD;
  return Math.asin(Math.sin(fi) * Math.sin(dek) + Math.cos(fi) * Math.cos(dek) * Math.cos(H)) / RAD;
}

// Obrót nieba nad lokacją (stopnie): kąt godzinny słońca. Przez dobę niebo obraca się o 360° ze wschodu na zachód.
export const obrotNieba = (cykl, dl, t = terazS()) => katGodzinny(cykl, dl, t);

// Gdzie na niebie lokacji jest ciało leżące w kierunku `kier` (stopnie w układzie mapy, od planety);
// bez `kier` — słońce. Orbity leżą w płaszczyźnie mapy, więc kąt godzinny i deklinacja wynikają z kąta
// między ciałem a słońcem. Wynik: składowe kierunku (wschod, polnoc, zenit: −1…1) i wysokość w stopniach.
export function polozenieNaNiebie(cykl, szer, dl, kier = null, t = terazS()) {
  const odSlonca = kier === null ? 0 : kier - stanUkladu(cykl, t).katSlonca;
  const H = (katGodzinny(cykl, dl, t) - odSlonca) * RAD;
  const dek = cykl.nachylenie * Math.sin((360 * dni(cykl, t) / cykl.rok_dni + cykl.faza_roku + odSlonca) * RAD) * RAD;
  const fi = szer * RAD;
  const zenit = Math.sin(fi) * Math.sin(dek) + Math.cos(fi) * Math.cos(dek) * Math.cos(H);
  return {
    wschod: -Math.cos(dek) * Math.sin(H),
    polnoc: Math.cos(fi) * Math.sin(dek) - Math.sin(fi) * Math.cos(dek) * Math.cos(H),
    zenit,
    wysokosc: Math.asin(Math.max(-1, Math.min(1, zenit))) / RAD,
  };
}

// 'dzien' | 'zmierzch' | 'noc' (zmierzch: słońce do 6° pod horyzontem).
export function pora(cykl, szer, dl, t = terazS()) {
  const h = wysokoscSlonca(cykl, szer, dl, t);
  return h > -0.833 ? 'dzien' : h > -6 ? 'zmierzch' : 'noc';
}

// Długość dnia w godzinach (od wschodu do zachodu) w danej chwili roku.
export function dlugoscDnia(cykl, szer, t = terazS()) {
  const dek = deklinacja(cykl, t) * RAD;
  const fi = szer * RAD;
  const cosH0 = (Math.sin(-0.833 * RAD) - Math.sin(fi) * Math.sin(dek)) / (Math.cos(fi) * Math.cos(dek));
  if (cosH0 <= -1) return cykl.doba_h; // dzień polarny
  if (cosH0 >= 1) return 0;            // noc polarna
  return cykl.doba_h * Math.acos(cosH0) / Math.PI;
}

// Strona orbity jednostki stojącej pod kątem `kat` przy planecie: dzienna albo nocna,
// i czy wisi między planetą a którymś księżycem (różnica kątów do 20°).
export function stronaOrbity(cykl, kat, t = terazS()) {
  const u = stanUkladu(cykl, t);
  const roznica = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  return {
    dzien: roznica(kat, u.katSlonca) < 90,
    ksiezyc: u.ksiezyce.find((k) => roznica(kat, k.kat) < 20)?.nazwa || null,
  };
}

// Promień orbity okrętu wokół planety (km od jej środka) dla podejścia — tak samo jak serwer
// (api/floty.php, floty_promien_orbity_km): bliska 300 km nad powierzchnią, średnia 4 R, daleka 15 R.
// Brak podejścia przy planecie = bliska orbita (jak w rozkazach serwera). „krawedz” przy planecie (stare dane) — daleko.
const ORBITY_KOLEJ = ['krawedz', 'daleka', 'srednia', 'bliska'];
const ETAPY_DOLOTU_MIN = [60, 15, 8]; // krawędź↔daleka, daleka↔średnia, średnia↔bliska (api/floty.php DOLOT_ETAPY_MIN)
export function promienOrbity(R, podejscie) {
  return { srednia: R * 4, daleka: R * 15, krawedz: R + 5000000 }[podejscie] ?? R + 300;
}
// To samo w chwili t, z trwającą zmianą orbity (podlot: { od, do, start, cel }, sekundy): okręt przesuwa się płynnie
// między orbitami, etap po etapie, w tempie etapów serwera (geometrycznie — planeta rośnie równo).
export function promienOrbityTeraz(R, podejscie, podlot, t) {
  const i = podlot ? ORBITY_KOLEJ.indexOf(podlot.start) : -1;
  const j = podlot ? ORBITY_KOLEJ.indexOf(podlot.cel) : -1;
  if (i < 0 || j < 0 || i === j || !(t < podlot.do)) return promienOrbity(R, podlot && t >= podlot.do ? podlot.cel : podejscie);
  if (t <= podlot.od) return promienOrbity(R, podlot.start);
  const krok = j > i ? 1 : -1;
  const etapy = [];
  for (let k = i; k !== j; k += krok) etapy.push([ORBITY_KOLEJ[k], ORBITY_KOLEJ[k + krok], ETAPY_DOLOTU_MIN[Math.min(k, k + krok)]]);
  let reszta = ((t - podlot.od) / Math.max(1, podlot.do - podlot.od)) * etapy.reduce((s, e) => s + e[2], 0);
  for (const [a, b, c] of etapy) {
    if (reszta <= c) {
      const ra = promienOrbity(R, a), rb = promienOrbity(R, b);
      return ra * (rb / ra) ** (reszta / c);
    }
    reszta -= c;
  }
  return promienOrbity(R, podlot.cel);
}
