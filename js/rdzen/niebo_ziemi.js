// Niebo widziane z powierzchni planety albo księżyca: prawdziwe kierunki słońca, planety macierzystej, księżyców i gwiazd,
// rzut na ekran wzdłuż ustalonej linii widoku oraz zaćmienia. Rysuje js/rdzen/scena.js; tu jest sama geometria.
//
// Układ miejscowy: wektory [wschód, północ, zenit]. Położenia ciał liczą się z tych samych cykli co mapa i okno okrętu
// (js/rdzen/astro.js). Bliskie ciała widać z powierzchni, a nie ze środka globu (paralaksa).

import { niebo, stanUkladu, cienNaKsiezycu } from './astro.js';
import { terazS } from './narzedzia.js';

const RAD = Math.PI / 180;
export const KM_AU = 149597870.7;
const R_SLONCA_KM = 695700;
const iloczyn = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const przytnij = (x) => Math.max(-1, Math.min(1, x));
const jednostka = (v) => { const d = Math.hypot(...v) || 1; return [v[0] / d, v[1] / d, v[2] / d]; };
// Promień kątowy (stopnie) kuli o promieniu r z odległości d.
const katPromienia = (r, d) => Math.asin(Math.min(1, r / Math.max(r, d))) / RAD;
export const katMiedzy = (a, b) => Math.acos(przytnij(iloczyn(a, b))) / RAD;

// Kamera okna: linia widoku w azymucie `azymut` (stopnie od północy przez wschód), poziomo. Rzut stereograficzny: horyzont
// zostaje linią prostą, a tarcze okrągłe w całym kadrze. sx, sy: piksel, w który celuje linia widoku; px: piksele na stopień.
export function kamera(azymut, sx, sy, px) {
  const a = azymut * RAD, przod = [Math.sin(a), Math.cos(a)], prawo = [Math.cos(a), -Math.sin(a)], M = px / RAD;
  return {
    px, azymut,
    // [x, y, skala] albo null (za plecami); skala: powiększenie rzutu w tym miejscu (1 na linii widoku).
    rzut(v) {
      const f = v[0] * przod[0] + v[1] * przod[1];
      if (f < -0.2) return null;
      const k = 2 / (1 + f);
      return [sx + (v[0] * prawo[0] + v[1] * prawo[1]) * k * M, sy - v[2] * k * M, k];
    },
  };
}

// Ciała nad lokacją w chwili t. Każde: { rodzaj, v (kierunek), km (odległość), r (promień kątowy, stopnie), … }.
// Planety i księżyce mają `faza` (1 pełnia … −1 nów) i `cien` (0–1: zaćmienie księżyca, czyli cień jego planety).
export function cialaNieba(cykl, szer, dl, t = terazS()) {
  const kier = niebo(cykl, szer, dl, t), u = stanUkladu(cykl, t);
  const Rg = (Number(cykl.srednica_km) || 12000) / 2, D = (cykl.promien_orbity_au || 1) * KM_AU;
  const gwiazdy = cykl.gwiazdy?.length ? cykl.gwiazdy : [{ rgb: [255, 244, 225], rozmiar: 1, moc: 1 }];
  const slonca = gwiazdy.map((dane, i) => ({ rodzaj: 'slonce', i, dane, km: D,
    v: kier(u.katSlonca + (dane.przesuniecie || 0), (dane.wysokosc || 0) * 45),
    r: katPromienia(dane.promien_km || R_SLONCA_KM * (dane.rozmiar || 1), D) }));
  const slonce = slonca[0].v, Rs = gwiazdy[0].promien_km || R_SLONCA_KM * (gwiazdy[0].rozmiar || 1);
  const bliskie = [];
  // geo: położenie środka ciała względem środka globu (km).
  const dodaj = (rodzaj, geo, promien, dane, wiecej = {}) => {
    const w = [geo[0], geo[1], geo[2] - Rg], km = Math.hypot(...w), v = jednostka(w);
    bliskie.push({ rodzaj, dane, geo, promien, km, v, r: katPromienia(promien, km), faza: -iloczyn(v, slonce), cien: 0, ...wiecej });
  };
  const razy = (v, d) => [v[0] * d, v[1] * d, v[2] * d];
  for (const k of u.ksiezyce) {
    dodaj('ksiezyc', razy(kier(k.kat), Number(k.promien_km) || 400000), (Number(k.srednica_km) || 3000) / 2, k, { cien: k.cien, od: cykl.nazwa });
  }
  const m = cykl.macierz;
  if (m) {
    const d = (t - cykl.epoka) / 86400, rk = Number(m.promien_km) || 400000, Rm = (Number(m.srednica_km) || 12000) / 2;
    const kat = m.faza + 360 * d / m.okres_dni, planeta = razy(kier(kat + 180), rk);
    dodaj('planeta', planeta, Rm, m, { plama: plamaCienia(planeta, slonce, Rg, Rs / D) });
    // Pozostałe księżyce planety macierzystej: ich miejsce względem planety plus planeta względem nas.
    for (const k of m.ksiezyce || []) {
      const a = k.faza + 360 * d / k.okres_dni, r = Number(k.promien_km) || 400000, q = razy(kier(a), r), rm = (Number(k.srednica_km) || 3000) / 2;
      const s = (a - u.katSlonca - 180) * RAD;
      dodaj('ksiezyc', [planeta[0] + q[0], planeta[1] + q[1], planeta[2] + q[2]], rm, k,
        { cien: cienNaKsiezycu(r * Math.cos(s), r * Math.sin(s), Rm, rm, Rs, D), od: m.nazwa });
    }
  }
  bliskie.sort((a, b) => b.km - a.km);                       // dalsze rysują się pierwsze
  return { slonca, bliskie, promien: Rg };
}

// Cień naszego globu na planecie macierzystej (gdy stoimy między nią a słońcem): środek w przestrzeni i promienie (km)
// cienia pełnego i półcienia oraz siła w środku; null, gdy nie trafia w planetę.
function plamaCienia(planeta, slonce, Rg, katSlonca) {
  const s = -iloczyn(planeta, slonce);                       // odległość wzdłuż osi cienia
  if (s <= 0) return null;
  const pol = Rg + s * katSlonca, pelny = Rg - s * katSlonca;
  return { geo: [-slonce[0] * s, -slonce[1] * s, -slonce[2] * s], pol, pelny: Math.max(0, pelny),
    sila: pelny > 0 ? 1 : Math.min(1, (Rg / (s * katSlonca)) ** 2) };
}

// Jaką część tarczy o promieniu a zasłania tarcza o promieniu b, gdy środki dzieli d (te same jednostki).
export function zasloniecie(a, b, d) {
  if (d >= a + b) return 0;
  if (d <= Math.abs(a - b)) return b >= a ? 1 : (b / a) ** 2;
  const x = (d * d + a * a - b * b) / (2 * d * a), y = (d * d + b * b - a * a) / (2 * d * b);
  const pole = a * a * Math.acos(przytnij(x)) + b * b * Math.acos(przytnij(y))
    - 0.5 * Math.sqrt(Math.max(0, (-d + a + b) * (d + a - b) * (d - a + b) * (d + a + b)));
  return Math.min(1, pole / (Math.PI * a * a));
}

// Zaćmienie w tej chwili: ile światła słońc brakuje (0–1, ważone ich jasnością) i co je zasłania. Każde słońce dostaje
// `zakryte` i `czym`. Pod horyzontem też liczone: rozstrzyga ten, kto pyta.
export function zacmienieTeraz(ciala) {
  let suma = 0, brak = 0, czym = null, naj = 0;
  for (const s of ciala.slonca) {
    s.zakryte = 0; s.czym = null;
    for (const c of ciala.bliskie) {
      const z = zasloniecie(s.r, c.r, katMiedzy(s.v, c.v));
      if (z > s.zakryte) { s.zakryte = z; s.czym = c; }
    }
    const moc = Math.max(0.0001, s.dane.moc || 0);
    suma += moc; brak += moc * s.zakryte;
    if (s.zakryte > naj) { naj = s.zakryte; czym = s.czym; }
  }
  return { ile: suma ? brak / suma : 0, czym };
}

// O ile ciemnieje dzień (0–0,9) przy zasłoniętej części słońca: oko i niebo reagują logarytmicznie, więc połowa tarczy
// prawie nie robi różnicy, a przy pełnym zaćmieniu zostaje głęboki zmierzch, nie noc.
export const ciemnoscZacmienia = (ile) => 0.9 * (1 - Math.max(0, 1 - ile) ** 0.3);

// Najbliższe zaćmienie głównego słońca widoczne w lokacji (słońce nad horyzontem) po chwili t:
// { od, maks, do (sekundy), ile (0–1 w maksimum), czym (nazwa) } albo null w ciągu `lat` lat planety.
export function nastepneZacmienie(cykl, szer, dl, t = terazS(), lat = 3) {
  const ile = (x) => {
    const c = cialaNieba(cykl, szer, dl, x);
    zacmienieTeraz(c);
    return { z: c.slonca[0].v[2] > 0 ? c.slonca[0].zakryte : 0, czym: c.slonca[0].czym?.dane.nazwa };
  };
  const katSlonca0 = stanUkladu(cykl, t).katSlonca, dzien = 86400;
  const obiegi = (cykl.ksiezyce || []).map((k) => ({ kat: k.faza, okres: k.okres_dni }));
  if (cykl.macierz) obiegi.push({ kat: cykl.macierz.faza + 180, okres: cykl.macierz.okres_dni });
  let naj = null;
  for (const o of obiegi) {
    // Złączenia ciała ze słońcem powtarzają się co okres synodyczny; przy każdym próbujemy okno czasu wokół niego.
    const tempo = 360 / o.okres - 360 / cykl.rok_dni;        // stopnie na dobę
    if (Math.abs(tempo) < 1e-6) continue;
    const kat = o.kat + 360 * (t - cykl.epoka) / dzien / o.okres;
    const brak = (((katSlonca0 - kat) * Math.sign(tempo)) % 360 + 360) % 360 / Math.abs(tempo), synod = 360 / Math.abs(tempo);
    const pol = 4 / Math.abs(tempo) * dzien, krok = pol / 60, koniec = t + lat * cykl.rok_dni * dzien;
    for (let n = -1; n < 400; n++) {
      const srodek = t + (brak + n * synod) * dzien;
      if (srodek - pol > koniec || (naj && srodek - pol > naj.maks)) break;
      let w = null;
      for (let x = Math.max(t, srodek - pol); x <= srodek + pol; x += krok) {
        const q = ile(x);
        if (q.z > 0.001) { w ??= { od: x, maks: x, do: x, ile: 0, czym: q.czym }; w.do = x; if (q.z > w.ile) { w.ile = q.z; w.maks = x; w.czym = q.czym; } } else if (w) break;
      }
      if (w) { if (!naj || w.maks < naj.maks) naj = w; break; }
    }
  }
  return naj;
}
