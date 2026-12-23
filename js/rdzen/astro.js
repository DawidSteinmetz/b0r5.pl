// Astronomia gry liczona na tablecie: dzień i noc w lokacji oraz położenia w układzie planetarnym.
// Parametry („cykl”) podaje serwer (api/astro.php). Kąty w stopniach, układ mapy:
// 0° = wschód, 90° = północ, przeciwnie do ruchu wskazówek zegara. Czas: sekundy UTC.

import { terazS } from './narzedzia.js';

const RAD = Math.PI / 180;
const norm360 = (k) => ((k % 360) + 360) % 360;

const dni = (cykl, t) => (t - cykl.epoka) / 86400;

const KM_NA_AU = 149597870.7, PROMIEN_SLONCA_KM = 696000;

// Cień planety na księżycu: 0 — w pełnym słońcu, 1 — cały w cieniu. s: odległość księżyca od środka planety wzdłuż osi
// słońce → planeta (km, dodatnia za planetą), q: odległość od tej osi, Rp, rm: promienie planety i księżyca, Rs, D:
// promień słońca i jego odległość od planety. Cień pełny zwęża się, półcień rozszerza (stożki od brzegów tarczy
// słońca); między nimi przejście liniowe. Gdy cień pełny nie sięga księżyca, planeta zasłania tylko część słońca.
export function cienNaKsiezycu(s, q, Rp, rm, Rs = PROMIEN_SLONCA_KM, D = KM_NA_AU) {
  if (s <= 0 || !(Rp > 0)) return 0;
  const ru = Rp - s * (Rs - Rp) / D, rp = Rp + s * (Rs + Rp) / D;
  const c = Math.min(1, Math.max(0, (rp + rm - Math.abs(q)) / Math.max(1, rp - ru + 2 * rm)));
  return ru > 0 ? c : c * Math.min(1, (Rp * D / (s * Rs)) ** 2);
}

// Cień planety na księżycu k (kat: stopnie od planety w układzie mapy) przy słońcu w kierunku katSlonca.
function cienKsiezyca(cykl, k, kat, katSlonca) {
  const a = (kat - katSlonca - 180) * RAD, rk = Number(k.promien_km) || 400000;
  return cienNaKsiezycu(rk * Math.cos(a), rk * Math.sin(a), (Number(cykl.srednica_km) || 12742) / 2, (Number(k.srednica_km) || 3000) / 2,
    Number(cykl.gwiazdy?.[0]?.promien_km) || PROMIEN_SLONCA_KM, (cykl.promien_orbity_au || 1) * KM_NA_AU);
}

// Położenie planety wokół słońca, kierunek do słońca i księżyce (kąty w układzie mapy; cien: 0–1, cień planety).
export function stanUkladu(cykl, t = terazS()) {
  const d = dni(cykl, t);
  const katPlanety = norm360(cykl.faza_orbity + 360 * d / cykl.rok_dni), katSlonca = norm360(katPlanety + 180);
  return {
    katPlanety,
    katSlonca, // kierunek od planety do słońca
    ksiezyce: (cykl.ksiezyce || []).map((k) => {
      const kat = norm360(k.faza + 360 * d / k.okres_dni);
      return { ...k, kat, cien: cienKsiezyca(cykl, k, kat, katSlonca) };
    }),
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

// Niebo nad lokacją w chwili t: zwraca funkcję (kier, nad) → [wschod, polnoc, zenit] (wektor jednostkowy). `kier` to
// kierunek ciała w układzie mapy (stopnie, od planety), `nad` jego wysokość nad płaszczyzną mapy (stopnie; gwiazdy).
// Orbity leżą w płaszczyźnie mapy, więc kąt godzinny i deklinacja wynikają z kąta między ciałem a słońcem. Stałe
// liczą się raz, więc funkcja nadaje się do tysięcy gwiazd na klatkę.
export function niebo(cykl, szer, dl, t = terazS()) {
  const slonce = stanUkladu(cykl, t).katSlonca, H0 = katGodzinny(cykl, dl, t), rok = 360 * dni(cykl, t) / cykl.rok_dni + cykl.faza_roku;
  const sf = Math.sin(szer * RAD), cf = Math.cos(szer * RAD);
  return (kier = null, nad = 0) => {
    const odSlonca = kier === null ? 0 : kier - slonce;
    const H = (H0 - odSlonca) * RAD, dek = (cykl.nachylenie * Math.sin((rok + odSlonca) * RAD) + nad) * RAD;
    const sd = Math.sin(dek), cd = Math.cos(dek), ch = Math.cos(H);
    return [-cd * Math.sin(H), cf * sd - sf * cd * ch, sf * sd + cf * cd * ch];
  };
}

// Gdzie na niebie lokacji jest ciało w kierunku `kier`; bez `kier` — słońce. Wynik: składowe kierunku
// (wschod, polnoc, zenit: −1…1) i wysokość w stopniach.
export function polozenieNaNiebie(cykl, szer, dl, kier = null, t = terazS()) {
  const [wschod, polnoc, zenit] = niebo(cykl, szer, dl, t)(kier);
  return { wschod, polnoc, zenit, wysokosc: Math.asin(Math.max(-1, Math.min(1, zenit))) / RAD };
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
