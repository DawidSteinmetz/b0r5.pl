// Scena w tle datapada: „stan faktyczny” postaci, ustawiany przez MG.
//
//   kosmos      — gwiazdy powoli dryfują
//   wejscie     — gwiazdy rozciągają się w smugi, błysk, potem tunel nadprzestrzeni
//   nadswietlna — tunel nadprzestrzeni
//   wyjscie     — smugi się kurczą, błysk, z ciemności wyłania się planeta
//   orbita      — planeta (typ i odległość od MG) na tle gwiazd
//   powierzchnia — widok za oknem (biuro, hotel) albo z wrót hangaru: niebo i krajobraz planety
//   start       — wznoszenie: ~5 min chmur w kolorze atmosfery, potem czarne niebo i gwiazdy (planeta za rufą)
//
// `okno: 'isd'` / `'komrk'` / `'lambda'` — widok przez okno mostka gwiezdnego niszczyciela albo kokpit Kom'rka czy promu Lambda (okna symetryczne względem
// środkowego). `widok` (kurs dziobu z manewrem, miejsce na orbicie, cykl planety) przesuwa planetę
// i słońce w oknie zgodnie z kierunkiem dziobu i oświetla planetę zgodnie z położeniem słońca.
//
// Wszystko rysowane kodem na <canvas>; obrazki mają tylko grafiki miejsc (assets/wnetrza) i widoki z wybranych
// lokacji (WIDOKI_MIEJSC, assets/widoki — niebo za nimi też jest rysowane). Animacja zatrzymuje się, gdy scena
// jest niewidoczna (otwarta aplikacja, wygaszony ekran), żeby nie drenować baterii.

import { cienNaKsiezycu, dlugoscPod, niebo as kierunkiNieba, polozenieNaNiebie, pora as poraAstro, stanUkladu } from './astro.js';
import { cialaNieba, ciemnoscZacmienia, kamera, katMiedzy, zacmienieTeraz } from './niebo_ziemi.js';
import { promienOrbity, promienDolotu, NISKA_ORBITA_KM, recznyStan, lagodz } from './orbity.js';
import { drogaZCzasu, postepKordonu } from './kordon.js';
import { terazMs, terazData } from './narzedzia.js';
import { gwiazdyWokol } from './gwiazdy_tla.js';
import { parametry as parametryCiala, tarczaSlonca, tarczaKsiezyca, barwaKsiezyca, swiatlo as swiatloCiala } from './ciala.js';
import { utworzKrajobraz, maKrajobraz } from './krajobraz_gl.js';
import { planObozu } from './oboz_pracy.js';
import { planRuin } from './ruiny_dzungla.js';
import { planHuty } from './lesna_huta.js';
import { utworzKuleOkna } from './planety/kula_okna.js';
import { OBRAZ_MIASTA, rysujOknaMiasta } from './okna_miasta.js';
import { widokZOknami } from './okna_widoku.js';
import './planety/lot_nad.js';           // ustawia globalThis.LotNad

export const TYPY_PLANET = {
  pustynna: { nazwa: 'pustynna', kolory: ['#d9a35b', '#b97834', '#e8c58a'], atmosfera: '#f3c27a', chmury: 0.15 },
  lodowa: { nazwa: 'lodowa', kolory: ['#dbe9f4', '#9fc2dc', '#ffffff'], atmosfera: '#bfe3ff', chmury: 0.35 },
  oceaniczna: { nazwa: 'oceaniczna', kolory: ['#1f5fa8', '#163f7a', '#3b86c9'], atmosfera: '#6fb7ff', chmury: 0.55, lad: '#4f8a4a' },
  lesna: { nazwa: 'leśna', kolory: ['#2f6b34', '#1f4d26', '#5b8f3e'], atmosfera: '#9be0a6', chmury: 0.45, woda: '#235a8a' },
  wulkaniczna: { nazwa: 'wulkaniczna', kolory: ['#2a1a17', '#3d211a', '#1a1010'], atmosfera: '#ff6a3a', chmury: 0.1, lawa: '#ff5a1f' },
  gazowa: { nazwa: 'gazowy olbrzym', kolory: ['#c98a4b', '#e3b77d', '#8f5a35', '#f0d3a3'], atmosfera: '#ffd59a', pasy: true },
  miasto: { nazwa: 'miasto-planeta', kolory: ['#5d6470', '#454b55', '#7a818c'], atmosfera: '#ffd27a', chmury: 0.12, swiatla: true },
  bagienna: { nazwa: 'bagienna', kolory: ['#3b4f2f', '#2a3a24', '#55663a'], atmosfera: '#a9c98a', chmury: 0.6 },
  skalista: { nazwa: 'skalista', kolory: ['#8a8580', '#6b6661', '#a39e98'], atmosfera: '#d0d0d0', chmury: 0.05 },
  pionowe_miasto: { nazwa: 'księżyc-miasto', kolory: ['#3d424b', '#2c3038', '#4d535d'], atmosfera: '#c9a46a', chmury: 0.05, swiatla: true },
};

// Wysokość orbity nad powierzchnią (km) dla podejścia; widok może też podać `wysokosc_km` wprost
// (docelowo płynny lot ku planecie i od niej).
export const WYSOKOSCI_KM = { blisko: 400, srednio: 20000, daleko: 150000, krawedz: 5000000 };
const SREDNICA_DOMYSLNA_KM = 12000;
// Rozmiar kątowy kuli (stopnie) o średnicy `srednica` z odległości `odSrodka` od jej środka.
const rozmiarKatowy = (srednica, odSrodka) => (2 * Math.asin(Math.min(1, srednica / 2 / Math.max(srednica / 2, odSrodka))) * 180) / Math.PI;

// Niebo i krajobraz z powierzchni: [góra nieba, horyzont], warstwy terenu (od dalekiej do bliskiej), styl terenu.
const POWIERZCHNIE = {
  pustynna: { niebo: ['#5f9fd0', '#f3d3a0'], teren: ['#e2b06c', '#cf9452', '#b47638'], styl: 'wydmy', slonce: '#fff2c4' },
  lodowa: { niebo: ['#86b7e3', '#eaf6ff'], teren: ['#d3e6f3', '#b5d0e4', '#f4f9fc'], styl: 'szczyty', slonce: '#ffffff' },
  oceaniczna: { niebo: ['#3d86d0', '#c4e4ff'], teren: ['#4f8a4a', '#1f5fa8', '#174d8c'], styl: 'morze', slonce: '#fff6d8' },
  lesna: { niebo: ['#5ea7d9', '#d6efe0'], teren: ['#5d8f63', '#3d7442', '#24522a'], styl: 'las', slonce: '#fff6d8' },
  wulkaniczna: { niebo: ['#1d0907', '#a8401c'], teren: ['#3a2420', '#2a1714', '#140b0a'], styl: 'wulkany', slonce: '#ff9a5a' },
  gazowa: { niebo: ['#d8925a', '#ffe0b0'], teren: ['#f0c48e', '#e3a96c', '#c98a4b'], styl: 'chmury', slonce: '#fff1d0' },
  miasto: { niebo: ['#33415f', '#e0b27a'], teren: ['#4a5262', '#343a46', '#22262e'], styl: 'miasto', slonce: '#ffd59a' },
  bagienna: { niebo: ['#6f7f62', '#cbd4b2'], teren: ['#55663f', '#3b4f2f', '#25331e'], styl: 'bagno', slonce: '#f4f0cf' },
  skalista: { niebo: ['#7fa6c4', '#e3e2d6'], teren: ['#a59a8d', '#8a8075', '#675f57'], styl: 'plaskowyze', slonce: '#fffbe8' },
  // Pionowe miasto (Nar Shaddaa): wieże do góry kadru w kilku warstwach, kładki, neony, mgła i łuna.
  pionowe_miasto: { niebo: ['#1a1e2a', '#4b4048'], teren: ['#5a5f6a', '#3a3e47', '#262a31', '#121418'], styl: 'pionowe', slonce: '#ffe2b0' },
};
// Widoki z konkretnych lokacji (`stan.widok_miejsca` z serwera, SCENA_WIDOKI_MIEJSC w api/sceny.php): obraz na dzień
// i na noc z przezroczystym niebem. Wymiary w pikselach obrazu dziennego: szer × wys to kadr wspólny dla obu obrazów,
// `horyzont` — linia horyzontu, `skalaNocy` — ile pikseli obrazu nocnego przypada na piksel dziennego.
// `azymut` — linia widoku: dokąd wychodzi okno (stopnie od północy przez wschód; 270 = zachód). Na niej stoi całe niebo:
// gwiazdy, słońce, planeta macierzysta i księżyce są tam, gdzie naprawdę. `niebo` — część wysokości okna nad horyzontem.
const WIDOKI_MIEJSC = {
  'nar-shaddaa-kwartal-obserwacyjny': {
    // Obraz z czerwonym niebem (#ff0000) i świecącymi oknami (`okna: true`): niebo staje się przezroczyste,
    // a okna gasną i zapalają się według harmonogramu (js/rdzen/okna_widoku.js).
    dzien: 'assets/widoki/nar-shaddaa-kwartal-obserwacyjny-2-dzien.webp',
    noc: 'assets/widoki/nar-shaddaa-kwartal-obserwacyjny-2-noc.webp',
    szer: 1688, wys: 932, horyzont: 236, skalaNocy: 1, okna: true, azymut: 255, niebo: 0.42,
  },
  // Widoki liczone przez silnik (`silnik: true`, js/rdzen/krajobraz_gl.js): własna linia widoku, wysokość okna i najwyższe
  // dachy w metrach. Wspólne `ziarno` = to samo miejsce w mieście, więc oba okna wieży pokazują jedno miasto z dwóch stron.
  'nar-shaddaa-wieza-zachod': { silnik: true, azymut: 270, niebo: 0.44, oko: 1420, szczyt: 1330, ziarno: 'nar-shaddaa-wieza' },
  'nar-shaddaa-wieza-wschod': { silnik: true, azymut: 90, niebo: 0.44, oko: 1420, szczyt: 1330, ziarno: 'nar-shaddaa-wieza' },
  // Widok z planem (`plan`: js/rdzen/oboz_pracy.js, `typ`: rodzaj terenu pod nim): imperialny obóz pracy z kopalnią, hangarem
  // i lądowiskami, widziany z wieży dowodzenia. Niezależny od planety: miejsce wybiera go w kolumnie lokalizacje.widok.
  'oboz-pracy': { silnik: true, typ: 'skalista', plan: planObozu, azymut: 262, niebo: 0.47, oko: 128, ziarno: 'oboz-pracy' },
  // Odremontowane skrzydło dawnego pałacu wśród ruin zarośniętych dżunglą (js/rdzen/ruiny_dzungla.js).
  'ruiny-dzungla': { silnik: true, typ: 'lesna', plan: planRuin, azymut: 256, niebo: 0.47, oko: 25, ziarno: 'ruiny-dzungla', rama: 'kamienna' },
  // Niski budynek na dachu hangaru: polana w lesie z małą kopalnią i hutą (js/rdzen/lesna_huta.js).
  'lesna-huta': { silnik: true, typ: 'lesna', plan: planHuty, azymut: 74, niebo: 0.45, oko: 19.6, ziarno: 'lesna-huta' },
};
const CZAS_STARTU = 300000; // 5 min chmur, potem przejście w kosmos

const mieszaj = (a, b, f) => {
  const x = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [p, q] = [x(a), x(b)];
  return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * f)).join(',')})`;
};
const gladko = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const CZAS_WEJSCIA = 3600;  // ms
const CZAS_WYJSCIA = 3200;

const ATMOSFERA_Z_ZIARNA = '#78beff';   // poświata planet z ziarna, jak na kuli w prototypie

// Prosty generator liczb pseudolosowych z ziarnem (ta sama planeta wygląda zawsze tak samo).
function losowe(ziarno) {
  let s = ziarno >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function hash(t) {
  let x = 2166136261;
  for (const c of t) x = Math.imul(x ^ c.charCodeAt(0), 16777619);
  return x >>> 0;
}

// Tekstura powierzchni planety: pas o szerokości 2× średnicy, przewijany przy obrocie.
function teksturaPlanety(typ, d, ziarno) {
  const t = TYPY_PLANET[typ] || TYPY_PLANET.skalista;
  const c = document.createElement('canvas');
  c.width = d * 2;
  c.height = d;
  const g = c.getContext('2d');
  const los = losowe(ziarno);
  g.fillStyle = t.kolory[0];
  g.fillRect(0, 0, c.width, c.height);

  // Rysuje plamę także „za krawędzią”, żeby pas łączył się bez szwu.
  const plama = (x, y, rx, ry, kolor, alfa) => {
    g.globalAlpha = alfa;
    g.fillStyle = kolor;
    for (const dx of [0, -c.width / 2, c.width / 2]) {
      g.beginPath();
      g.ellipse(((x + dx) % c.width + c.width) % c.width, y, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  };
  const okres = c.width / 2;

  if (t.pasy) {
    for (let y = 0; y < d; y += 2) {
      const f = Math.sin(y / d * 18 + los() * 0.6) * 0.5 + Math.sin(y / d * 47) * 0.25;
      g.fillStyle = t.kolory[Math.floor((f + 1) * 1.99) % t.kolory.length];
      g.globalAlpha = 0.55;
      g.fillRect(0, y, c.width, 2);
    }
    g.globalAlpha = 1;
    plama(okres * 0.3, d * 0.62, d * 0.09, d * 0.05, '#b4552e', 0.8); // wielka burza
  } else {
    for (let i = 0; i < 70; i++) {
      const kolor = t.lad && los() < 0.5 ? t.lad : t.woda && los() < 0.3 ? t.woda : t.kolory[1 + Math.floor(los() * (t.kolory.length - 1))];
      plama(los() * okres, d * (0.1 + los() * 0.8), d * (0.03 + los() * 0.12), d * (0.02 + los() * 0.07), kolor, 0.55);
    }
    if (t.lawa) {
      for (let i = 0; i < 40; i++) plama(los() * okres, los() * d, d * 0.01 + los() * d * 0.02, d * 0.004 + los() * d * 0.01, t.lawa, 0.85);
    }
    // czapy polarne
    if (typ !== 'wulkaniczna' && typ !== 'pustynna') {
      g.globalAlpha = typ === 'lodowa' ? 0.9 : 0.6;
      g.fillStyle = '#f4f8fb';
      g.fillRect(0, 0, c.width, d * 0.06);
      g.fillRect(0, d * 0.94, c.width, d * 0.06);
      g.globalAlpha = 1;
    }
    for (let i = 0; i < 90 * (t.chmury || 0); i++) {
      plama(los() * okres, d * (0.05 + los() * 0.9), d * (0.05 + los() * 0.15), d * (0.006 + los() * 0.02), '#ffffff', 0.35);
    }
  }
  return c;
}

// Światła miast po nocnej stronie.
function teksturaSwiatel(d, ziarno) {
  const c = document.createElement('canvas');
  c.width = d * 2;
  c.height = d;
  const g = c.getContext('2d');
  const los = losowe(ziarno ^ 0x5bd1e995);
  for (let i = 0; i < d * 6; i++) {
    g.fillStyle = `rgba(255, ${190 + los() * 60 | 0}, 110, ${0.4 + los() * 0.6})`;
    const x = los() * d, y = d * (0.08 + los() * 0.84);
    g.fillRect(x, y, 1.2, 1.2);
    g.fillRect(x + d, y, 1.2, 1.2);
  }
  return c;
}

const POLE_WIDZENIA = 100;
const KM_NA_AU_SCENA = 149597870.7; // stopnie w poziomie na całą szerokość ekranu
const KM_NA_PC_SCENA = 3.0857e13;
const norm180 = (k) => ((((k + 180) % 360) + 360) % 360) - 180;

// Kurs dziobu teraz (z trwającym manewrem). Kąty w układzie mapy: 0° = wschód, 90° = północ.
function kursDziobu(widok, t) {
  // Lot ręczny z mostka: kurs liczony co klatkę tymi samymi wzorami co serwer i mapa (obrót płynie między odczytami sceny).
  // Nowy odczyt (i koniec lotu ręcznego) przechodzi łagodnie, bez przeskoku obrazu.
  if (widok?.reczny) return lagodz('okno', widok.reczny, recznyStan(widok.reczny, t).kurs, { kat: true, maks: 25 });
  return lagodz('okno', 'mapa', kursZManewru(widok, t), { kat: true, maks: 5 });
}
function kursZManewru(widok, t) {
  const m = widok?.manewr;
  if (m && t < m.do) {
    const p = Math.max(0, Math.min(1, (t - m.od) / Math.max(1, m.do - m.od)));
    return m.start + norm180(m.cel - m.start) * p;
  }
  return m ? m.cel : (widok?.kurs ?? 90);
}

// Zaokrąglony wielokąt (okna mostka).
function wielokat(g, pkt, r) {
  const n = pkt.length;
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = pkt[(i + n - 1) % n], b = pkt[i], c = pkt[(i + 1) % n];
    const sx = (a[0] + b[0]) / 2, sy = (a[1] + b[1]) / 2;
    if (i === 0) g.moveTo(sx, sy);
    g.arcTo(b[0], b[1], (b[0] + c[0]) / 2, (b[1] + c[1]) / 2, r);
  }
  g.closePath();
}

// Ramy okien rysujemy na stałym, kwadratowym WZORZE (w = h). Ekran pokazuje zawsze środkowy wycinek
// wzoru we własnych proporcjach („cover”): wąski ekran ucina boki, szeroki — górę i dół. Wzór nigdy
// się nie rozciąga, a tło (niebo, planeta, krajobraz) leży w tym samym kadrze.
//
// Mostek ISD: trzy środkowe okna w proporcjach z rysunku mostka (H = wysokość okna):
// środkowe — trapez rozszerzający się ku dołowi (góra 0,9 H, dół 1,65 H); boczne — odwrócone trapezy
// (góra 1,33 H, dół 0,7 H), których wewnętrzne boki biegną równolegle do boków środkowego, za skośnym
// słupkiem szerokości 0,12 H. Na telefonie w pionie obok środkowego okna widać górne skosy bocznych.
function geometriaOknaIsd(w, h) {
  const sx = w / 2, H = Math.min(w, h) * 0.27;
  const gora = h / 2 - H / 2, dol = gora + H;
  const sGora = 0.45 * H, sDol = 0.825 * H, slupek = 0.12 * H, bokGora = 1.33 * H, bokDol = 0.7 * H;
  const wGora = sGora + slupek, wDol = sDol + slupek; // wewnętrzne krawędzie bocznych okien
  return { gora, dol, okna: [
    [[sx - sGora, gora], [sx + sGora, gora], [sx + sDol, dol], [sx - sDol, dol]],
    [[sx - wGora - bokGora, gora], [sx - wGora, gora], [sx - wDol, dol], [sx - wDol - bokDol, dol]],
    [[sx + wGora, gora], [sx + wGora + bokGora, gora], [sx + wDol + bokDol, dol], [sx + wDol, dol]],
  ] };
}

// Kokpit Kom'rka: szeroka, kanciasta owiewka (rozciągnięty sześciokąt) podzielona pionowym wspornikiem
// na dwie szyby; pod nią konsola do dołu wzoru.
function geometriaOknaKomrk(w, h) {
  const x0 = w * 0.08, x1 = w - x0, sx = w / 2;
  const gora = h * 0.3, dol = h * 0.6, srodek = (gora + dol) / 2;
  const skos = (x1 - x0) * 0.07, wspornik = Math.max(4, w * 0.006);
  return { gora, dol, konsola: true, okna: [
    [[x0 + skos, gora], [sx - wspornik, gora], [sx - wspornik, dol], [x0 + skos, dol], [x0, srodek]],
    [[sx + wspornik, gora], [x1 - skos, gora], [x1, srodek], [x1 - skos, dol], [sx + wspornik, dol]],
  ] };
}

// Wnętrza z ramą: okno budynku (grafika RAMA_OKNA na cały ekran) i wrota hangaru (kwadratowy wzór: widok na
// całą szerokość, rama tylko u góry i u dołu).
const OKNA_BUDYNKOW = ['biuro', 'hotel', 'kantyna', 'sklep', 'garaz'];
const HANGARY = ['hangar', 'port', 'poklad'];
// Wrota hangaru portowego (statek stoi w hangarze na planecie): obraz z przezroczystym otworem, widziany frontalnie.
// `otwor` w pikselach obrazu [x0, y0, x1, y1]; obraz wypełnia ekran (jak object-fit: cover), widok wypełnia otwór.
const HANGAR_PORTU = { plik: 'assets/widoki/hangar-port.webp', szer: 1672, wys: 941, otwor: [236, 135, 1435, 809] };

// Rama okna budynku: obraz z przezroczystym otworem [x0, y0, x1, y1]. `rogi` [lewy, górny, prawy, dolny] to szerokości
// pasów, które zachowują proporcje; rozciągają się tylko proste odcinki między nimi, więc rama pasuje do każdego ekranu.
// `brzeg`: skrajny pas ściany, który przedłuża ramę pod pasek stanu i dok (okno jest wyśrodkowane między nimi).
const RAMA_OKNA = { plik: 'assets/widoki/rama-okna.webp', szer: 1376, wys: 768, otwor: [137, 88, 1240, 681], rogi: [290, 225, 281, 233], brzeg: 4 };
// Rama z ciemnego kamienia dla starych budowli (pole `rama` w WIDOKI_MIEJSC). Generator: narzedzia/planety/rama_kamienna.html.
// Obraz ma dwa piksele na jednostkę (`gestosc`); wymiary jak wyżej podane są w jednostkach.
const RAMA_KAMIENNA = { plik: 'assets/widoki/rama-kamienna.webp', szer: 1376, wys: 768, gestosc: 2, otwor: [150, 96, 1226, 672], rogi: [320, 228, 320, 228], brzeg: 4 };
// Ramy z obrazu (mostek ISD, kokpit Kom'rka): obraz wypełnia ekran (jak object-fit: cover), bez przeróbek.
// `otwor`: góra i dół środkowej szyby, `srodek`: jej oś (piksele obrazu). Zanim obraz się wczyta, okno rysuje kod.
const RAMY_OBRAZ = {
  isd: { plik: 'assets/widoki/rama-isd.webp', szer: 1254, wys: 1254, srodek: 627, otwor: [387, 896] },
  // Kom'rk: obraz dociśnięty do dołu ekranu, żeby było widać konsole pod szybami.
  komrk: { plik: 'assets/wnetrza/komrk-kokpit-okno.webp', szer: 1424, wys: 750, srodek: 712, otwor: [210, 439], dol: true },
};
function skalaRamy(W, H, rama) {
  const [l, g, p, d] = rama.rogi;
  const s = Math.max(0.34, Math.min(W / rama.szer, H / rama.wys)); // na telefonie rama nie robi się za cienka
  return Math.min(s, W / (l + p + 1), H / (g + d + 1));
}

// Boczne iluminatory w burcie okrętu: rząd prostokątnych okien na środku wzoru (na telefonie w pionie
// widać jedno–dwa, na szerokim ekranie cały rząd).
function geometriaOknaBoczne(w, h) {
  const H = Math.min(w, h) * 0.2, W = H * 1.15, odstep = H * 0.42;
  const gora = h / 2 - H / 2, dol = gora + H;
  const okna = [];
  for (let i = -3; i <= 3; i++) {
    const x = w / 2 + i * (W + odstep) - W / 2;
    okna.push([[x, gora], [x + W, gora], [x + W, dol], [x, dol]]);
  }
  return { gora, dol, okna };
}

// Kokpit promu Lambda: owiewka z grubymi wspornikami — szeroka szyba środkowa (trapez zwężający się ku górze),
// dwie skośne szyby boczne zawinięte do tyłu i dwa wąskie okienka nad nimi; pod spodem pulpit pilota.
function geometriaOknaLambda(w, h) {
  const sx = w / 2, H = Math.min(h * 0.3, w * 0.3);
  const gora = h * 0.34, dol = gora + H;
  const sDol = Math.min(w * 0.17, H * 0.95), sGora = sDol * 0.72, wsp = Math.max(8, w * 0.012);
  const bDol = sDol + wsp, bGora = sGora + wsp, bokDol = Math.min(w * 0.17, H * 0.95), bokGora = bokDol * 0.8;
  const gGora = gora - H * 0.24, gDol = gora - wsp * 0.9;
  return { gora: gGora, dol, konsola: true, okna: [
    [[sx - sGora, gora], [sx + sGora, gora], [sx + sDol, dol], [sx - sDol, dol]],
    [[sx - bGora - bokGora, gora + H * 0.12], [sx - bGora, gora], [sx - bDol, dol], [sx - bDol - bokDol, dol - H * 0.06]],
    [[sx + bGora, gora], [sx + bGora + bokGora, gora + H * 0.12], [sx + bDol + bokDol, dol - H * 0.06], [sx + bDol, dol]],
    [[sx - sGora * 0.9, gGora], [sx - wsp * 0.6, gGora], [sx - wsp * 0.6, gDol], [sx - sGora, gDol]],
    [[sx + wsp * 0.6, gGora], [sx + sGora * 0.9, gGora], [sx + sGora, gDol], [sx + wsp * 0.6, gDol]],
  ] };
}

const geometriaOkna = (typ, w, h) => (typ === 'komrk' ? geometriaOknaKomrk(w, h) : typ === 'lambda' ? geometriaOknaLambda(w, h)
  : typ === 'iluminator' ? geometriaOknaBoczne(w, h) : geometriaOknaIsd(w, h));
const OKNA_Z_RAMA = ['isd', 'komrk', 'lambda', 'iluminator'];

function rysujOknoIsd(w, h, dpr, typ = 'isd') {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w * dpr); c.height = Math.max(1, h * dpr);
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  const geo = geometriaOkna(typ, w, h);
  const { gora, dol, okna } = geo;
  const r = Math.min(w, h) * 0.02;
  // poszycie
  const kad = g.createLinearGradient(0, 0, 0, h);
  kad.addColorStop(0, '#202326'); kad.addColorStop(0.6, '#1a1c1f'); kad.addColorStop(1, '#141618');
  g.fillStyle = kad; g.fillRect(0, 0, w, h);
  // szyby: wycięte z poszycia
  g.globalCompositeOperation = 'destination-out';
  for (const o of okna) { wielokat(g, o, r); g.fill(); }
  g.globalCompositeOperation = 'source-over';
  // lekki połysk szyb
  for (const o of okna) {
    g.save(); wielokat(g, o, r); g.clip();
    const pol = g.createLinearGradient(0, gora, w * 0.3, dol);
    pol.addColorStop(0, 'rgba(255,255,255,0.035)'); pol.addColorStop(0.5, 'rgba(255,255,255,0)'); pol.addColorStop(1, 'rgba(255,255,255,0.02)');
    g.fillStyle = pol; g.fillRect(0, 0, w, h);
    g.restore();
  }
  // rama: ciemny kołnierz, stalowa faza i jasna krawędź (najjaśniej u dołu)
  const jasna = g.createLinearGradient(0, gora, 0, dol);
  jasna.addColorStop(0, 'rgba(110,116,120,0.35)'); jasna.addColorStop(1, 'rgba(205,210,208,0.9)');
  for (const o of okna) {
    for (const [szer, kolor] of [[Math.max(10, w * 0.016), '#101214'], [Math.max(6, w * 0.01), '#2b2f33'], [Math.max(3, w * 0.004), '#454a4f']]) {
      wielokat(g, o, r); g.lineWidth = szer; g.strokeStyle = kolor; g.stroke();
    }
    wielokat(g, o, r); g.lineWidth = Math.max(1.5, w * 0.0018); g.strokeStyle = jasna; g.stroke();
  }
  if (geo.konsola) {
    // konsola pod owiewką: ciemniejszy pulpit z przygaszonymi wskaźnikami
    const top = dol + Math.max(10, h * 0.03);
    const kon = g.createLinearGradient(0, top, 0, h);
    kon.addColorStop(0, '#16181b'); kon.addColorStop(1, '#0c0d0f');
    g.fillStyle = kon; g.fillRect(0, top, w, h - top);
    g.strokeStyle = '#2b2f33'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, top); g.lineTo(w, top); g.stroke();
    let ziarno = 7;
    const los = () => ((ziarno = (ziarno * 1664525 + 1013904223) >>> 0) / 4294967296);
    const kolory = ['rgba(77,226,201,0.75)', 'rgba(255,179,71,0.7)', 'rgba(255,90,79,0.65)', 'rgba(140,170,255,0.6)'];
    for (let i = 0; i < 26; i++) {
      const x = w * (0.08 + los() * 0.84), y = top + (h - top) * (0.2 + los() * 0.6);
      g.fillStyle = kolory[Math.floor(los() * kolory.length)];
      if (los() < 0.6) g.fillRect(x, y, 3 + los() * 10, 2.5);
      else { g.beginPath(); g.arc(x, y, 2.2, 0, Math.PI * 2); g.fill(); }
    }
  }
  return c;
}

export function utworzScene(canvas) {
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, dpr = 1;
  // Ekran (CSS px) i przesunięcie kadru: przy ramie w × h to wymiary wzoru, większe od ekranu.
  let ekranW = 0, ekranH = 0, kadrX = 0;
  let stan = { scena: 'kosmos', planeta: 'oceaniczna', odleglosc: 'srednio', zmieniono: 0 };
  let start = performance.now();
  let klatka = null;
  let gwiazdy = [];
  let tunel = [];
  let gwiazdyBok = []; // z bocznego iluminatora: gwiazdy przesuwają się poziomo (x, y w ułamkach wzoru, z = odległość)
  let planeta = null; // { tekstura, swiatla, d, typ }; tekstura: null, dopóki nie jest potrzebna
  const kulaOkna = utworzKuleOkna(); // planeta z ziarna (`widok.wyglad`)
  let krajobraz = null; // { klucz, plotno, swiatla: [{x, y}] }
  let chmury = [];
  let oknoIsd = null; // { klucz, plotno }
  let niebo = null;    // { x, y, gwiazdy } — gwiazdy szumu widziane z pozycji okrętu (nieboSzumu)
  let panorama = null; // { ziarno, gwiazdy: [{ k, y, r, a, m, f }] } — niebo 360° widziane z mostka
  const spokojnie = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Gwiazdy narysowane w tej klatce (do zaznaczania): { x, y (px ekranu), klucz, g (układ z serwera) albo i (tło) }.
  let narysowane = [], zbierane = [];
  let zaznaczona = null; // klucz zaznaczonej gwiazdy
  let kadrYTeraz = 0;
  let marginesy = { lewo: 0, gora: 0, prawo: 0, dol: 0 }; // części ekranu zasłonięte paskami (px)

  function rozmiar() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    ekranW = canvas.clientWidth;
    ekranH = canvas.clientHeight;
    w = ekranW; h = ekranH;
    canvas.width = Math.max(1, ekranW * dpr);
    canvas.height = Math.max(1, ekranH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    planeta = null;
    krajobraz = null;
    oknoIsd = null;
  }

  function noweGwiazdy() {
    gwiazdy = Array.from({ length: 420 }, () => ({ x: (Math.random() - 0.5) * 2, y: (Math.random() - 0.5) * 2, z: Math.random(), pz: 0 }));
    tunel = Array.from({ length: 360 }, () => ({ a: Math.random() * Math.PI * 2, z: Math.random(), r: 0.6 + Math.random() * 0.8, j: Math.random() }));
    gwiazdyBok = Array.from({ length: 320 }, () => ({ x: Math.random(), y: Math.random(), z: 0.08 + Math.random() * 0.92, j: Math.random() }));
  }

  // Widok w tej chwili: w locie podświetlnym w obrębie układu tablet sam przesuwa okręt po linii lotu
  // (km od słońca) między odpowiedziami serwera — gwiazda i planeta rosną albo maleją płynnie.
  function widokTeraz() {
    const v = stan.widok;
    // W doku albo w przelocie do doku: miejsce i wysokość okrętu z pierścienia (łuk po orbicie liczony na tablecie).
    if (v?.cykl && (v.przelot || v.dok)) {
      const t = (terazMs() + (stan.przesuniecie || 0)) / 1000;
      const Rp = (Number(v.cykl.srednica_km) || SREDNICA_DOMYSLNA_KM) / 2;
      const p = v.przelot;
      if (p && t < p.do) {
        const f = Math.max(0, Math.min(1, (t - p.od) / Math.max(1, p.do - p.od)));
        const luk = ((((p.kat1 - p.kat0) % 360) + 540) % 360) - 180;
        return { ...v, orbita: p.kat0 + luk * f, wysokosc_km: Math.max(50, p.r0 + (p.r1 - p.r0) * f - Rp) };
      }
      if (v.dok) return { ...v, orbita: v.dok.kat, wysokosc_km: v.dok.wysokosc_km };
    }
    // Dolot na inny wariant orbity: wysokość z czasu (ten sam promień co znacznik na mapie, js/rdzen/orbity.js),
    // więc planeta płynnie rośnie albo maleje; obrót dziobu przed dolotem i po nim to zwykły manewr.
    if (v?.dolot && v.cykl) {
      const Rp = (Number(v.cykl.srednica_km) || SREDNICA_DOMYSLNA_KM) / 2;
      const r = promienDolotu(Rp, v.dolot, (terazMs() + (stan.przesuniecie || 0)) / 1000);
      if (r != null) return { ...v, wysokosc_km: r - Rp };
    }
    // Lot nad współrzędne (api/lot_nad.php): miejsce, szerokość i kurs z czasu. Kursu nie ma, gdy przejął go inny rozkaz.
    if (v?.lot_nad && v.cykl && !v.slonce && !v.podswietlny && stan.scena !== 'nadswietlna') {
      const s = globalThis.LotNad.stan(v.lot_nad, (terazMs() + (stan.przesuniecie || 0)) / 1000);
      return { ...v, orbita: s.orbita, szer: s.szer, ...(v.lot_nad.kurs ? { kurs: s.kurs, manewr: null } : {}) };
    }
    const l = v?.podswietlny;
    // Lot ręczny z mostka w punkcie układu (poza orbitą): miejsce co klatkę z wzorów serwera, a z niego kierunek i odległość
    // planety oraz słońca — bez czekania na kolejny odczyt sceny.
    if (v?.reczny?.k && !l && v.cykl && v.slonce) {
      const t = (terazMs() + (stan.przesuniecie || 0)) / 1000;
      const [kx, ky] = recznyStan(v.reczny, t).k.map((q, i) => lagodz(`okno-k${i}`, v.reczny, q, { maks: 3e5 }));
      return zPunktuUkladu(v, kx, ky, t);
    }
    // Zmiana orbity (dolot): okręt płynnie zbliża się do planety albo od niej oddala (ten sam promień co na mapie).
    if (v?.dolot && v.cykl && !l) {
      const t = (terazMs() + (stan.przesuniecie || 0)) / 1000;
      const Rp = (Number(v.cykl.srednica_km) || SREDNICA_DOMYSLNA_KM) / 2;
      return { ...v, wysokosc_km: Math.max(50, promienOrbity(Rp, v, t) - Rp) };
    }
    // Lot z innego układu do planety (bez km od słońca): planeta przed dziobem rośnie z pozostałą drogą,
    // tak jak liczy serwer (api/sceny.php) — między jego odczytami co klatkę, nie co kilka sekund.
    if (l && !l.k0 && l.planeta && v.cykl && !v.slonce && v.wysokosc_km != null) {
      const t = (terazMs() + (stan.przesuniecie || 0)) / 1000;
      if (t < l.od || t >= l.do) return v;
      // Kordon grawitacyjny: w studni startu i celu okręt pełznie (js/rdzen/kordon.js).
      const f = postepKordonu((t - l.od) / Math.max(1, l.do - l.od), l.kordon);
      const sr = Number(v.cykl.srednica_km) || SREDNICA_DOMYSLNA_KM;
      return { ...v, wysokosc_km: Math.max(300, (Number(l.km) || 0) * (1 - f) + sr * 15 / 2) };
    }
    if (!l?.k0 || !l?.k1 || !v.cykl || !v.slonce) return v;
    const t = (terazMs() + (stan.przesuniecie || 0)) / 1000;
    if (t < l.od || t >= l.do) return v;
    const RAD = Math.PI / 180;
    const f = (t - l.od) / Math.max(1, l.do - l.od);
    let kx, ky, kurs;
    if (Array.isArray(l.trasa) && l.trasa.length >= 2) {
      const odcinki = []; let calosc = 0;
      for (let i = 0; i < l.trasa.length - 1; i++) {
        const a = l.trasa[i], b = l.trasa[i + 1], dl = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (dl > 0) { odcinki.push([a, b, dl]); calosc += dl; }
      }
      let cel = drogaZCzasu(l.trasa, f) * calosc;   // trasa z czasem przejścia: w studniach ciał okręt pełznie
      for (const [a, b, dl] of odcinki) {
        if (cel <= dl) {
          const p = cel / dl;
          kx = a[0] + (b[0] - a[0]) * p; ky = a[1] + (b[1] - a[1]) * p;
          kurs = Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD;
          break;
        }
        cel -= dl;
      }
    }
    if (kx == null || ky == null) {
      kx = l.k0[0] + (l.k1[0] - l.k0[0]) * f; ky = l.k0[1] + (l.k1[1] - l.k0[1]) * f;
    }
    return zPunktuUkladu(v, kx, ky, t, kurs);
  }
  // Widok z punktu układu (kx, ky km od słońca) w chwili t: kierunek i wysokość nad planetą, kierunek i odległość słońca.
  function zPunktuUkladu(v, kx, ky, t, kurs = null) {
    const RAD = Math.PI / 180;
    const [px, py] = polozenieCiala(v.cykl, t);
    const d = Math.max(1, Math.hypot(kx - px, ky - py));
    return { ...v, ...(kurs != null ? { kurs } : {}), orbita: Math.atan2(ky - py, kx - px) / RAD, wysokosc_km: Math.max(300, d - (Number(v.cykl.srednica_km) || SREDNICA_DOMYSLNA_KM) / 2),
      slonce: { kat: Math.atan2(-ky, -kx) / RAD, km: Math.max(1, Math.hypot(kx, ky)) } };
  }
  // Położenie planety albo księżyca (km od słońca) w chwili t.
  function polozenieCiala(cykl, t) {
    const RAD = Math.PI / 180;
    const R = (cykl.promien_orbity_au || 1) * KM_NA_AU_SCENA, kp = stanUkladu(cykl, t).katPlanety * RAD;
    let px = R * Math.cos(kp), py = R * Math.sin(kp);
    // Księżyc: jego cykl ma orbitę planety macierzystej, więc do niej dochodzi miejsce na orbicie wokół planety
    // (jak astro_pozycja_km w api/astro.php). Bez tego odległość liczyła się do planety, a po przylocie skakała.
    if (cykl.macierz) {
      const km = katKsiezyca(cykl, t) * RAD, rk = Number(cykl.macierz.promien_km) || 400000;
      px += rk * Math.cos(km); py += rk * Math.sin(km);
    }
    return [px, py];
  }
  // Prędkość okrętu (km/s) w chwili t: lot ręczny, lot podświetlny, dolot na inną orbitę, przelot do doku; na postoju 0.
  function predkoscLotu(v, t) {
    if (v.reczny) return lagodz('okno-v', v.reczny, recznyStan(v.reczny, t).v);
    const l = v.podswietlny;
    if (l && t >= l.od && t < l.do) {
      const czas = Math.max(1, l.do - l.od), droga = (f) => (Array.isArray(l.trasa) ? drogaZCzasu(l.trasa, f) : postepKordonu(f, l.kordon));
      const f = (t - l.od) / czas, df = Math.min(1 / czas, 1 - f);
      return df > 0 ? (Number(l.km) || 0) * (droga(f + df) - droga(f)) / (df * czas) : 0;
    }
    const Rp = (Number(v.cykl?.srednica_km) || SREDNICA_DOMYSLNA_KM) / 2, p = v.przelot;
    if (p && t < p.do) {
      const luk = ((((p.kat1 - p.kat0) % 360) + 540) % 360 - 180) * Math.PI / 180;
      return Math.hypot(p.r1 - p.r0, luk * (p.r0 + p.r1) / 2) / Math.max(1, p.do - p.od);
    }
    if (v.dolot && t > v.dolot.od && t < v.dolot.do) return Math.abs((promienDolotu(Rp, v.dolot, t + 1) ?? 0) - (promienDolotu(Rp, v.dolot, t) ?? 0));
    const n = stan.widok?.lot_nad;
    if (n && n.cykl && t < n.od + n.obrot + n.lot + n.powrot) {
      // po łuku nad powierzchnią: droga kątowa między dwiema chwilami × promień
      const a = globalThis.LotNad.stan(n, t), b = globalThis.LotNad.stan(n, t + 1), q = Math.PI / 180;
      const c = Math.sin(a.szer * q) * Math.sin(b.szer * q) + Math.cos(a.szer * q) * Math.cos(b.szer * q) * Math.cos((b.dl - a.dl) * q);
      return Math.acos(Math.max(-1, Math.min(1, c))) * (Rp + (Number(v.wysokosc_km) || NISKA_ORBITA_KM));
    }
    return 0;
  }

  // Wysokość nad planetą (km): z serwera (lot, punkt układu) albo z wariantu orbity — tak samo jak na mapie
  // (bliska 300 km nad powierzchnią, średnia 4 R, daleka 15 R od środka).
  function wysokoscOrbity(srednica) {
    const v = widokTeraz();
    if (v?.wysokosc_km != null) return Number(v.wysokosc_km);
    const R = srednica / 2;
    return { blisko: 300, srednio: 3 * R, daleko: 14 * R }[stan.odleglosc] ?? WYSOKOSCI_KM[stan.odleglosc] ?? 3 * R;
  }

  // Księżyce planety za oknem: kierunek i wielkość z położenia okrętu (strona orbity, wysokość) i księżyca
  // (ten sam cykl co mapa), oświetlona połowa od strony słońca.
  function rysujKsiezyce() {
    const v = widokTeraz(), k = kierunki();
    if (!v?.cykl?.ksiezyce?.length || !k || v.bez_planety) return;
    const t = (terazMs() + (stan.przesuniecie || 0)) / 1000;
    const RAD = Math.PI / 180;
    const srednica = Number(v.cykl.srednica_km) || SREDNICA_DOMYSLNA_KM;
    const dOkretu = srednica / 2 + wysokoscOrbity(srednica);
    const ox = Math.cos(k.orbita * RAD) * dOkretu, oy = Math.sin(k.orbita * RAD) * dOkretu;
    for (const m of stanUkladu(v.cykl, t).ksiezyce) {
      const rk = Number(m.promien_km) || 400000;
      const mx = Math.cos(m.kat * RAD) * rk - ox, my = Math.sin(m.kat * RAD) * rk - oy;
      const dist = Math.hypot(mx, my);
      const kier = Math.atan2(my, mx) / RAD;
      if (Math.abs(norm180(kier - k.kurs)) > POLE_WIDZENIA / 2 + 10) continue;
      const sm = Number(m.srednica_km) || 3000;
      const r = Math.max(1.5, rozmiarKatowy(sm, Math.max(sm, dist)) * w / POLE_WIDZENIA / 2);
      const x = xKierunku(k.kurs, kier), y = yWidoku(0.46 - Math.min(0.12, (hash(m.nazwa || '') % 100) / 1000));
      ctx.save();
      // Z bliska kula z ziarna (kratery, równiny, lód: js/rdzen/ciala.js) zwrócona do planety jedną stroną; z daleka
      // tarcza nocna i oświetlona część (faza jak u planety: księżyc „widziany z kierunku” kier) w barwie skały.
      const pk = parametryCiala('ksiezyc', m.klucz || String(m.nazwa || '').toLowerCase(), m.wyglad);
      const kk = { slonce: k.slonce, swiatloPlanety: k.swiatloPlanety, orbita: kier + 180, doPlanety: kier };
      const tarczaK = tarczaKsiezyca(m.klucz || String(m.nazwa || '').toLowerCase(), pk, r * dpr, norm180(kier - m.kat), swiatloKsiezyca(kk));
      if (tarczaK) { ctx.imageSmoothingEnabled = true; ctx.drawImage(tarczaK, x - r, y - r, r * 2, r * 2); }
      else {
        ctx.fillStyle = '#15191e'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = barwaKsiezyca(pk); ctx.fill(sciezkaSwiatla(x, y, r, kk));
      }
      // W cieniu planety (słońce, planeta i księżyc w jednej linii) gaśnie cała tarcza.
      if (m.cien > 0.01) { ctx.fillStyle = `rgba(5, 3, 2, ${(0.97 * m.cien).toFixed(3)})`; ctx.beginPath(); ctx.arc(x, y, r + 0.5, 0, Math.PI * 2); ctx.fill(); }
      if (r > 3) { ctx.font = '10px monospace'; ctx.fillStyle = 'rgba(180, 200, 215, 0.55)'; ctx.fillText(m.nazwa || '', x + r + 4, y - r - 2); }
      zbierz(x, y, `k:${m.nazwa || ''}`, { cialo: { rodzaj: 'ksiezyc', nazwa: m.nazwa || '', opis: `księżyc planety ${stan.miejsce || ''}`, km: dist, r: Math.max(r, 6) } });
      ctx.restore();
    }
  }

  // Planeta macierzysta w oknie, gdy ciałem widoku jest księżyc (orbita księżyca albo lot do niego): kierunek i wielkość
  // z miejsca okrętu względem księżyca i księżyca na orbicie planety, faza od słońca. przed: rysowana za księżycem
  // (dalej niż on) — przed nim, gdy okręt jest bliżej planety niż księżyca.
  function rysujMacierzZOkretu(przed) {
    const v = widokTeraz(), k = kierunki(), m = v?.cykl?.macierz;
    if (!m || !k || v.bez_planety) return;
    const RAD = Math.PI / 180, t = czasSwiataS();
    const sr = Number(v.cykl.srednica_km) || SREDNICA_DOMYSLNA_KM, dOk = sr / 2 + wysokoscOrbity(sr);
    const km = katKsiezyca(v.cykl, t) * RAD, rk = Number(m.promien_km) || 400000;
    const mx = -rk * Math.cos(km) - Math.cos(k.orbita * RAD) * dOk, my = -rk * Math.sin(km) - Math.sin(k.orbita * RAD) * dOk;
    const dist = Math.hypot(mx, my);
    if ((dist > dOk) !== przed) return;
    const kier = Math.atan2(my, mx) / RAD, srM = Number(m.srednica_km) || SREDNICA_DOMYSLNA_KM;
    const r = Math.max(1.5, rozmiarKatowy(srM, Math.max(srM / 2 + 1, dist)) * w / POLE_WIDZENIA / 2);
    if (Math.abs(norm180(kier - k.kurs)) > POLE_WIDZENIA / 2 + Math.max(10, (r / w) * POLE_WIDZENIA)) return;
    const x = xKierunku(k.kurs, kier), y = yWidoku(0.46), info = TYPY_PLANET[m.typ] || TYPY_PLANET.skalista;
    ctx.save();
    ctx.fillStyle = '#05070c'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = info.kolory[0]; ctx.fill(sciezkaSwiatla(x, y, r, { slonce: k.slonce, orbita: kier + 180, doPlanety: kier }));
    if (r > 3) { ctx.font = '10px monospace'; ctx.fillStyle = 'rgba(180, 200, 215, 0.55)'; ctx.fillText(m.nazwa || '', x + r + 4, y - r - 2); }
    zbierz(x, y, `p:${m.nazwa || ''}`, { cialo: { rodzaj: 'planeta', nazwa: m.nazwa || '', opis: info.nazwa || '', km: dist, r: Math.max(r, 6) } });
    ctx.restore();
  }

  // Pierścień orbitalny (stocznie Kuat) widziany z okrętu: punkty pierścienia w 3D (płaszczyzna równika), okręt
  // nieco ponad nią — z daleka elipsa wokół planety, z bliskiej orbity łuk przez całe niebo, z doku konstrukcja
  // tuż obok. Rzut tą samą skalą co planeta (stopnie → piksele). 'tyl' — za planetą (zasłania go tarcza), 'przod'.
  function rysujPierscien(t, warstwa) {
    const v = widokTeraz(), k = kierunki();
    if (!v?.pierscien || !v.cykl || !k || v.bez_planety) return;
    const RAD = Math.PI / 180;
    const Rp = (Number(v.cykl.srednica_km) || SREDNICA_DOMYSLNA_KM) / 2;
    const Rr = Rp + Number(v.pierscien.wysokosc_km || 1000);
    const POL = 60;                                             // pół szerokości pierścienia (km): razem ok. 120 km
    const dO = Rp + wysokoscOrbity(Rp * 2);
    const teraz = (terazMs() + (stan.przesuniecie || 0)) / 1000;
    const wDoku = !!(v.dok && !(v.przelot && teraz < v.przelot.do));
    const e = wDoku ? 2 : Math.max(40, dO * 0.1);               // wysokość okrętu nad płaszczyzną pierścienia (km)
    const ox = Math.cos(k.orbita * RAD) * dO, oy = Math.sin(k.orbita * RAD) * dO;
    const ppd = w / POLE_WIDZENIA;
    const elPlanety = Math.atan2(-e, dO) / RAD;
    // Z bliskiej orbity planeta wypełnia dół okna (stylizacja) — horyzont pierścienia zostaje na środku okna.
    const cy = yWidoku(stan.okno ? 0.46 : 0.55);
    const styczna = Math.sqrt(Math.max(0, dO * dO + e * e - Rp * Rp)); // dalej — za horyzontem planety
    const rzut = (fi, r) => {
      const px = Math.cos(fi) * r - ox, py = Math.sin(fi) * r - oy;
      const poz = Math.hypot(px, py);
      const az = Math.atan2(py, px) / RAD;
      return { x: xKierunku(k.kurs, az), y: cy - (Math.atan2(-e, poz) / RAD - elPlanety) * ppd, roz: norm180(az - k.kurs), d: Math.hypot(poz, e), az };
    };
    // Kąty próbek: gęsto tuż przy okręcie (pod nim pierścień to płaszczyzna aż po horyzont), rzadziej dalej.
    const fi0 = Math.atan2(oy, ox);
    const kroki = [0];
    for (let d = 0.00002; d < Math.PI; d *= 1.07) kroki.push(d);
    kroki.push(Math.PI);
    const katy = [...kroki.slice(1).reverse().map((d) => fi0 - d), ...kroki.map((d) => fi0 + d)];
    ctx.save();
    let poprzedni = null;
    katy.forEach((fi, i) => {
      const a = rzut(fi, Rr - POL), b = rzut(fi, Rr + POL);
      if (poprzedni) {
        const [a0, b0] = poprzedni;
        const widac = [a, b, a0, b0].every((q) => Math.abs(q.roz) < 89);
        const tyl = (a.d + b.d) / 2 > styczna;
        if (widac && (warstwa === 'tyl') === tyl) {
          const dist = (a.d + b.d) / 2;
          const jasn = (0.5 + 0.4 * Math.max(0, Math.cos(((a.az + b.az) / 2 - (k.slonce ?? 0)) * RAD))) * (dist < 400 ? 0.85 + 0.15 * dist / 400 : 1);
          ctx.fillStyle = `rgba(${Math.round(150 * jasn + 55)}, ${Math.round(158 * jasn + 55)}, ${Math.round(168 * jasn + 55)}, 0.95)`;
          ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(b0.x, b0.y); ctx.lineTo(b.x, b.y); ctx.lineTo(a.x, a.y); ctx.closePath(); ctx.fill();
          // z daleka pierścień ogląda się prawie z boku — krawędź co najmniej 1 px, żeby nie znikał
          ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(a0.x, (a0.y + b0.y) / 2); ctx.lineTo(a.x, (a.y + b.y) / 2); ctx.stroke();
          const wys = Math.abs(b.y - a.y) + Math.abs(b.x - a.x);
          if (wys > 10) {
            // z bliska: dźwigary w poprzek pierścienia, krawędzie i światła doków
            ctx.strokeStyle = 'rgba(35, 40, 46, 0.75)'; ctx.lineWidth = Math.max(1, Math.min(6, wys * 0.01));
            if (i % 2 === 0) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
            ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a.x, a.y); ctx.moveTo(b0.x, b0.y); ctx.lineTo(b.x, b.y); ctx.stroke();
            for (const f of [0.18, 0.5, 0.82]) {
              if ((i + f * 10) % 3 > 1) continue;
              ctx.fillStyle = f === 0.5 ? 'rgba(255, 220, 150, 0.9)' : 'rgba(180, 220, 255, 0.85)';
              const lx = a.x + (b.x - a.x) * f, ly = a.y + (b.y - a.y) * f, r = Math.max(1, Math.min(4, wys * 0.004));
              ctx.fillRect(lx - r, ly - r, 2 * r, 2 * r);
            }
          } else if (i % 5 === 0 && wys > 1.5) {
            ctx.fillStyle = 'rgba(255, 225, 170, 0.8)'; ctx.fillRect((a.x + b.x) / 2 - 0.75, (a.y + b.y) / 2 - 0.75, 1.5, 1.5);
          }
        }
      }
      poprzedni = [a, b];
    });
    ctx.restore();
    if (wDoku && warstwa === 'przod') rysujDok(cy, k);
  }

  // Okręt w doku pierścienia: rama stoczniowa wokół okrętu — pokład i strop przez całą szerokość okna, dźwigary
  // zbiegające się w perspektywie wzdłuż pierścienia, światła stanowisk. Przez szczelinę widać dalszy pierścień.
  function rysujDok(cy, k) {
    // Okręt stoi w doku: przez okno widać tunel stoczniowy — pokład, strop i ściany boczne zbiegają się
    // w perspektywie do wylotu doku na wprost (tam widać kosmos i dalszy pierścień). Zasłania całe okno.
    const RAD = Math.PI / 180;
    const vx = w / 2, vy = cy;
    const okno = stan.okno ? geometriaWidoku() : null;
    const wysOkna = okno ? okno.dol - okno.gora : h;
    const oh = wysOkna * 0.1, ow = oh * 2.4;                    // wylot doku (połowy wymiarów)
    const W = w / 2 + 20, Hg = vy + 20, Hd = h - vy + 20;       // zewnętrzne krawędzie (poza oknem)
    const jasn = 0.55 + 0.35 * Math.max(0, Math.cos(((k.orbita ?? 0) - (k.slonce ?? 0)) * RAD));
    const kolor = (f, a = 1) => `rgba(${Math.round((58 + 82 * jasn) * f)}, ${Math.round((62 + 86 * jasn) * f)}, ${Math.round((68 + 92 * jasn) * f)}, ${a})`;
    // prostokąt przekroju tunelu w ułamku s głębokości (0 — wylot, 1 — przy oknie)
    const ramka = (s) => { const f = Math.pow(s, 2.4); return [vx - (ow + (W - ow) * f), vy - (oh + (Hg - oh) * f), vx + (ow + (W - ow) * f), vy + (oh + (Hd - oh) * f)]; };
    const [l0, g0, p0, d0] = ramka(0), [l1, g1, p1, d1] = ramka(1);
    ctx.save();
    const sciana = (pkt, f0, f1, gx0, gy0, gx1, gy1) => {
      const g = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
      g.addColorStop(0, kolor(f0)); g.addColorStop(1, kolor(f1));
      ctx.fillStyle = g; ctx.beginPath(); pkt.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill();
    };
    sciana([[l1, d1], [p1, d1], [p0, d0], [l0, d0]], 1.0, 0.45, 0, d1, 0, d0);   // pokład
    sciana([[l1, g1], [p1, g1], [p0, g0], [l0, g0]], 0.8, 0.4, 0, g1, 0, g0);    // strop
    sciana([[l1, g1], [l0, g0], [l0, d0], [l1, d1]], 0.9, 0.42, l1, 0, l0, 0);   // lewa ściana
    sciana([[p1, g1], [p0, g0], [p0, d0], [p1, d1]], 0.72, 0.38, p1, 0, p0, 0);  // prawa ściana
    // podłużne belki: od krawędzi przy oknie do krawędzi wylotu
    ctx.strokeStyle = 'rgba(22, 25, 29, 0.85)';
    for (let i = 0; i <= 10; i++) {
      const f = i / 10;
      for (const [xa, ya, xb, yb] of [[l1 + (p1 - l1) * f, d1, l0 + (p0 - l0) * f, d0], [l1 + (p1 - l1) * f, g1, l0 + (p0 - l0) * f, g0],
        [l1, g1 + (d1 - g1) * f, l0, g0 + (d0 - g0) * f], [p1, g1 + (d1 - g1) * f, p0, g0 + (d0 - g0) * f]]) {
        ctx.lineWidth = i % 5 === 0 ? 4 : 1.5;
        ctx.beginPath(); ctx.moveTo(xa, ya); ctx.lineTo(xb, yb); ctx.stroke();
      }
    }
    // żebra poprzeczne (przekroje tunelu) i światła stanowisk na nich — gęstnieją w głąb
    for (let i = 1; i < 16; i++) {
      const s = i / 16;
      const [l, g, pr, d] = ramka(s);
      ctx.strokeStyle = 'rgba(28, 31, 36, 0.9)'; ctx.lineWidth = Math.max(1, 8 * Math.pow(s, 2.4));
      ctx.strokeRect(l, g, pr - l, d - g);
      const r = Math.max(0.8, 3.5 * Math.pow(s, 2.4));
      for (let j = 1; j < 8; j++) {
        const fx = l + (pr - l) * j / 8, fy = g + (d - g) * j / 8;
        ctx.fillStyle = (i + j) % 3 === 0 ? 'rgba(255, 214, 140, 0.95)' : 'rgba(170, 215, 255, 0.85)';
        ctx.fillRect(fx - r, d - r * 0.6, 2 * r, r * 1.2); ctx.fillRect(fx - r, g - r * 0.6, 2 * r, r * 1.2);
        ctx.fillRect(l - r * 0.6, fy - r, r * 1.2, 2 * r); ctx.fillRect(pr - r * 0.6, fy - r, r * 1.2, 2 * r);
      }
    }
    // obramowanie wylotu doku (światła ostrzegawcze)
    ctx.strokeStyle = 'rgba(255, 190, 110, 0.75)'; ctx.lineWidth = 2;
    ctx.strokeRect(l0, g0, p0 - l0, d0 - g0);
    ctx.restore();
  }

  function przygotujPlanete() {
    const typ = TYPY_PLANET[stan.planeta] ? stan.planeta : 'skalista';
    // Średnica na ekranie z rozmiaru kątowego: prawdziwa średnica planety i wysokość orbity,
    // przeliczone przez pole widzenia (POLE_WIDZENIA stopni na szerokość wzoru).
    const srednica = Number(stan.widok?.cykl?.srednica_km) || SREDNICA_DOMYSLNA_KM;
    const wysokosc = wysokoscOrbity(srednica);
    // Z krawędzi układu (miliony km) prawdziwa tarcza to 2–3 px — gubiła się w czerni okna, więc
    // trzyma co najmniej 14 px (patrz też szersza poświata w rysujPlanete).
    const minimum = stan.odleglosc === 'krawedz' ? 14 : 3;
    const d = Math.max(minimum, rozmiarKatowy(srednica, srednica / 2 + wysokosc) * w / POLE_WIDZENIA);
    // Tekstura w rozmiarach potęgi dwójki (8–1024 px): przy zbliżaniu i oddalaniu nie generuje się co klatkę.
    const dt = Math.min(1024, 2 ** Math.ceil(Math.log2(Math.max(8, d))));
    if (planeta && planeta.typ === typ && planeta.dt === dt) { planeta.d = d; return; }
    planeta = { typ, d, dt, tekstura: null, swiatla: null };
  }
  function przygotujTeksture() {
    if (planeta.tekstura) return;
    const { typ, dt } = planeta, ziarno = hash((stan.miejsce || '') + typ);
    planeta.tekstura = teksturaPlanety(typ, dt, ziarno);
    planeta.swiatla = TYPY_PLANET[typ].swiatla ? teksturaSwiatel(dt, ziarno) : null;
  }
  // Planeta z ziarna (`widok.wyglad`): wycinek płótna z tarczą, null (jeszcze się liczy) albo false (zwykła planeta z typu).
  // Rysuje ją WebGL, a bez niego Worker (MECHANIKA.md 30).
  // Teren i obrót z cyklu planety, światło od jej słońca: to samo co na kuli w konsoli „Desant”.
  function tarczaZZiarna(k, srednicaPx) {
    const { wyglad, cykl } = stan.widok || {};
    if (!wyglad || !k || !(cykl?.doba_h > 0)) return false;
    const t = (terazMs() + (stan.przesuniecie || 0)) / 1000;
    return kulaOkna.daj(wyglad, srednicaPx, dlugoscPod(cykl, k.orbita, t), dlugoscPod(cykl, null, t), true, k.szer, t);
  }

  // ---------- warstwy ----------

  function tlo(kolorSrodka = '#060b14') {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.75);
    g.addColorStop(0, kolorSrodka);
    g.addColorStop(1, '#010204');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  // Gwiazdy 3D: predkosc 0 = stoją, duże = smugi. Smuga = odcinek od poprzedniej pozycji.
  function rysujGwiazdy(predkosc, dt, jasnosc = 1, smugi = 1) {
    const cx = w / 2, cy = h / 2, skala = Math.max(w, h) * 0.6;
    for (const s of gwiazdy) {
      s.pz = s.z;
      s.z -= predkosc * dt;
      if (s.z <= 0.02) {
        s.x = (Math.random() - 0.5) * 2;
        s.y = (Math.random() - 0.5) * 2;
        s.z = 1;
        s.pz = 1;
      }
      const x = cx + (s.x / s.z) * skala, y = cy + (s.y / s.z) * skala;
      if (x < -50 || x > w + 50 || y < -50 || y > h + 50) continue;
      const a = Math.min(1, (1 - s.z) * 1.4) * jasnosc;
      const dlug = Math.min(1, smugi);
      const px = cx + (s.x / (s.z + (s.pz - s.z) * dlug * 18 + 0.0001)) * skala;
      const py = cy + (s.y / (s.z + (s.pz - s.z) * dlug * 18 + 0.0001)) * skala;
      const grubosc = Math.max(0.6, (1 - s.z) * 2.2);
      if (smugi > 0.15) {
        ctx.strokeStyle = `rgba(${200 + (1 - s.z) * 55 | 0}, ${225 + (1 - s.z) * 30 | 0}, 255, ${a})`;
        ctx.lineWidth = grubosc;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(x, y);
        ctx.stroke();
      } else {
        ctx.fillStyle = `rgba(220, 235, 255, ${a})`;
        ctx.fillRect(x, y, grubosc, grubosc);
      }
    }
  }

  // Tunel nadprzestrzeni: wirujące, niebiesko-białe smugi uciekające od środka.
  function rysujTunel(t, dt, sila = 1) {
    const cx = w / 2, cy = h / 2, R = Math.max(w, h) * 0.55;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 1.2);
    g.addColorStop(0, `rgba(235, 245, 255, ${0.9 * sila})`);
    g.addColorStop(0.08, `rgba(140, 190, 255, ${0.55 * sila})`);
    g.addColorStop(0.35, `rgba(30, 70, 160, ${0.45 * sila})`);
    g.addColorStop(1, `rgba(2, 6, 20, ${sila})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const wir = t * 0.00035;
    ctx.lineCap = 'round';
    for (const p of tunel) {
      p.z -= dt * 0.00055 * (0.7 + p.j * 0.6);
      if (p.z <= 0.03) {
        p.z = 1;
        p.a = Math.random() * Math.PI * 2;
      }
      const a = p.a + wir + (1 - p.z) * 0.9;
      const r1 = (p.r * R * 0.08) / p.z, r2 = (p.r * R * 0.08) / (p.z + 0.08);
      const x1 = cx + Math.cos(a) * r1, y1 = cy + Math.sin(a) * r1;
      const x2 = cx + Math.cos(a - 0.12) * r2, y2 = cy + Math.sin(a - 0.12) * r2;
      const alfa = Math.min(1, (1 - p.z) * 1.6) * sila;
      ctx.strokeStyle = p.j > 0.85 ? `rgba(255, 255, 255, ${alfa})` : `rgba(${120 + p.j * 100 | 0}, ${170 + p.j * 70 | 0}, 255, ${alfa * 0.8})`;
      ctx.lineWidth = Math.max(0.8, (1 - p.z) * 4);
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    // „mgła” tunelu: pulsujące pierścienie
    for (let i = 0; i < 3; i++) {
      const f = ((t * 0.00025 + i / 3) % 1);
      ctx.strokeStyle = `rgba(160, 200, 255, ${(1 - f) * 0.12 * sila})`;
      ctx.lineWidth = 30 * f + 4;
      ctx.beginPath();
      ctx.arc(cx, cy, f * R * 1.3, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Z bocznego iluminatora: gwiazdy płyną poziomo od dziobu ku rufie (lewa burta: z prawej na lewo,
  // prawa burta: z lewej na prawo). `predkosc` w szerokościach wzoru na ms dla najbliższych gwiazd;
  // dalsze płyną wolniej (paralaksa), smuga = droga z ostatnich ~70 ms × `smugi`.
  const kierunekBoku = () => (stan.burta === 'prawa' ? 1 : -1);
  function rysujGwiazdyBok(predkosc, dt, jasnosc = 1, smugi = 1) {
    const kier = kierunekBoku();
    ctx.lineCap = 'round';
    for (const s of gwiazdyBok) {
      const v = predkosc * (0.12 / s.z);
      s.x += kier * v * dt;
      if (s.x < -0.3 || s.x > 1.3) { s.x = kier > 0 ? -0.25 * Math.random() : 1 + 0.25 * Math.random(); s.y = Math.random(); }
      const x = s.x * w, y = s.y * h;
      const dl = Math.min(w * 0.9, v * w * 70 * smugi);
      const a = Math.min(1, (1.1 - s.z) * 1.2) * jasnosc;
      ctx.strokeStyle = s.j > 0.85 ? `rgba(255, 255, 255, ${a})` : `rgba(${200 + s.j * 50 | 0}, ${215 + s.j * 35 | 0}, 255, ${a * 0.85})`;
      ctx.lineWidth = Math.max(0.6, (1.1 - s.z) * 2.2);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - kier * Math.max(0.5, dl), y); ctx.stroke();
    }
  }

  // Tunel widziany z boku: niebiesko-białe pasma i długie poziome smugi pędzące ku rufie.
  function rysujTunelBok(t, dt, sila = 1) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    // Iluminatory widzą tylko pas wokół środka wzoru (ok. 0,4–0,6 h), więc tam leży cała gra światła.
    g.addColorStop(0, `rgba(2, 6, 20, ${sila})`);
    g.addColorStop(0.38, `rgba(6, 16, 52, ${sila})`);
    g.addColorStop(0.5, `rgba(28, 64, 150, ${0.9 * sila})`);
    g.addColorStop(0.62, `rgba(6, 16, 52, ${sila})`);
    g.addColorStop(1, `rgba(2, 6, 20, ${sila})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // falujące pasma mgły tunelu
    const kier = kierunekBoku();
    for (let i = 0; i < 5; i++) {
      const y = h * (0.41 + 0.045 * i + 0.012 * Math.sin(t * 0.0007 + i * 1.7));
      const grub = h * (0.008 + 0.006 * Math.sin(t * 0.0011 + i));
      const pas = ctx.createLinearGradient(0, y - grub, 0, y + grub);
      pas.addColorStop(0, 'rgba(170, 210, 255, 0)'); pas.addColorStop(0.5, `rgba(150, 200, 255, ${0.22 * sila})`); pas.addColorStop(1, 'rgba(170, 210, 255, 0)');
      ctx.fillStyle = pas; ctx.fillRect(0, y - grub, w, grub * 2);
    }
    rysujGwiazdyBok(0.0045 * (spokojnie ? 0.2 : 1) * (0.6 + 0.4 * sila), dt, sila, 2.2);
    void kier;
  }

  // Grafiki miejsc (pliki z assets/wnetrza): wczytane raz; do czasu wczytania — zwykłe tło.
  const grafiki = new Map();
  function obrazGrafiki(plik) {
    let g = grafiki.get(plik);
    if (!g) {
      g = { img: new Image(), gotowy: false };
      g.img.onload = () => { g.gotowy = true; };
      g.img.src = plik.startsWith('assets/') ? new URL(`../../${plik}`, import.meta.url).href : plik; // także z gm/
      grafiki.set(plik, g);
    }
    return g.gotowy ? g.img : null;
  }
  // Wypełnia ekran (jak object-fit: cover), przyciemnia brzegi; światło lekko „oddycha”. Okno: bez tła pod spodem.
  function rysujGrafike(img, t, okno = false) {
    const iw = img.naturalWidth || 1600, ih = img.naturalHeight || 900;
    const s = Math.max(ekranW / iw, ekranH / ih);
    w = ekranW; h = ekranH;
    if (!okno) { ctx.fillStyle = '#05080a'; ctx.fillRect(0, 0, w, h); }
    ctx.drawImage(img, (w - iw * s) / 2, (h - ih * s) / 2, iw * s, ih * s);
    const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = `rgba(0,0,0,${0.04 + 0.03 * Math.sin(t / 2300)})`; ctx.fillRect(0, 0, w, h);
  }

  // Pomieszczenie bez okien: ściana z panelami, pas świateł i konsola; scena za burtą niewidoczna.
  function rysujWnetrze(t) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#15191d'); g.addColorStop(0.55, '#1c2126'); g.addColorStop(1, '#0d1013');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const krok = Math.max(70, w * 0.12);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)'; ctx.lineWidth = 2;
    for (let x = (w % krok) / 2; x < w; x += krok) { ctx.beginPath(); ctx.moveTo(x, h * 0.18); ctx.lineTo(x, h * 0.78); ctx.stroke(); }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)'; ctx.fillRect(0, h * 0.18 - 3, w, 3); ctx.fillRect(0, h * 0.78, w, 3);
    // pas świateł pod stropem
    const sw = ctx.createLinearGradient(0, h * 0.1, 0, h * 0.2);
    sw.addColorStop(0, 'rgba(200, 225, 255, 0)'); sw.addColorStop(0.5, 'rgba(200, 225, 255, 0.16)'); sw.addColorStop(1, 'rgba(200, 225, 255, 0)');
    ctx.fillStyle = sw; ctx.fillRect(0, h * 0.1, w, h * 0.1);
    // wskaźniki na panelach (mrugają powoli)
    const takt = Math.floor(t / 1300);
    for (let i = 0; i < 18; i++) {
      const x = ((i * 977) % 1000) / 1000 * w, y = h * (0.3 + (((i * 389) % 100) / 100) * 0.4);
      if ((i + takt) % 7 === 0) continue;
      ctx.fillStyle = i % 3 ? 'rgba(77, 226, 201, 0.55)' : 'rgba(255, 179, 71, 0.5)';
      ctx.fillRect(x, y, 6, 2.5);
    }
  }

  // Rama z obrazu na wzorze: skala i lewy górny róg obrazu. Obraz zawsze zakrywa cały ekran, a w tych granicach środkowe
  // okno jest na środku widocznej części. null = okno bez ramy z obrazu albo obraz jeszcze się nie wczytał (rysuje kod).
  function ukladRamyIsd() {
    const r = RAMY_OBRAZ[stan.okno];
    if (!r || !obrazGrafiki(r.plik)) return null;
    const pole = poleRamy(), s = Math.max(ekranW / r.szer, ekranH / r.wys), [g, d] = r.otwor;
    const wGranicach = (v, ekran, rozmiar) => Math.min(0, Math.max(ekran - rozmiar, v));
    return { r, s, x: wGranicach(pole.x + pole.w / 2 - r.srodek * s, ekranW, r.szer * s) - kadrX,
      y: (r.dol ? ekranH - r.wys * s : wGranicach(pole.y + pole.h / 2 - (g + d) / 2 * s, ekranH, r.wys * s)) - kadrYTeraz };
  }
  // Góra i dół okna, według których ustawia się planeta, słońce i gwiazdy.
  function geometriaWidoku() {
    const u = ukladRamyIsd();
    return u ? { gora: u.y + u.r.otwor[0] * u.s, dol: u.y + u.r.otwor[1] * u.s } : geometriaOkna(stan.okno, w, h);
  }

  function rysujRameIsd({ r, s, x, y }) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.max(1, Math.round(h * dpr));
    c.getContext('2d').drawImage(obrazGrafiki(r.plik), x * dpr, y * dpr, r.szer * s * dpr, r.wys * s * dpr);
    return c;
  }

  // Wysokość na ekranie dla ułamka „poziomego” projektu (okno 0,08–0,84 h). W pionie z oknem ISD
  // liczona względem środkowego okna, żeby planeta i słońce nie chowały się pod poszyciem.
  const yWidoku = (u) => {
    if (!stan.okno) return h * u;
    const { gora, dol } = geometriaWidoku();
    return gora + (u - 0.08) / 0.76 * (dol - gora);
  };

  // Wielkość planety i słońca: z oknem mostka względem wysokości okna (jak dawny pas 0,08–0,84 ekranu),
  // bez okna względem krótszego boku ekranu.
  const skalaWidoku = () => {
    if (!stan.okno) return Math.min(w, h);
    const { gora, dol } = geometriaWidoku();
    return (dol - gora) / 0.76;
  };

  // Kierunki z mostka (stopnie w układzie mapy) liczone z `stan.widok` w danej chwili.
  function kierunki() {
    const v = widokTeraz();
    if (!v) return null;
    const t = (terazMs() + (stan.przesuniecie || 0)) / 1000;
    const dziob = kursDziobu(v, t);
    // Z bocznego iluminatora patrzymy prostopadle do kursu; reszta (orbita, słońce) zostaje bez zmian.
    const kurs = dziob + (stan.okno === 'iluminator' ? (stan.burta === 'prawa' ? -90 : 90) : 0);
    const orbita = v.orbita ?? norm180(dziob + 180);           // strona planety, przy której stoi okręt
    const doPlanety = orbita + 180;                           // kierunek z okrętu na planetę
    // Kierunek na słońce: z punktu układu podaje serwer (widok.slonce), przy planecie — z jej orbity.
    const slonce = v.slonce?.kat ?? (v.cykl ? stanUkladu(v.cykl, t).katSlonca : null);
    // Oświetlenie planety zależy od kierunku planeta → słońce (nie okręt → słońce): z daleka, np. z brzegu układu,
    // te kierunki bardzo się różnią i planeta wychodziła cała czarna zamiast w połowie oświetlona.
    const swiatloPlanety = v.cykl ? stanUkladu(v.cykl, t).katSlonca : slonce;
    return { kurs, orbita, doPlanety, slonce, swiatloPlanety, szer: v.szer || 0 };   // szer: szerokość geograficzna pod okrętem
  }
  // Pozioma pozycja na ekranie obiektu w danym kierunku (cel na lewo od dziobu → na lewo w oknie).
  const xKierunku = (kurs, kierunek) => w / 2 - norm180(kierunek - kurs) * (w / POLE_WIDZENIA);

  // Niebo z gwiazd szumu (js/rdzen/gwiazdy_tla.js) wokół pozycji okrętu (`widok.pc` z api/sceny.php): te same
  // gwiazdy co na mapie, w prawdziwych kierunkach. Liczone od nowa dopiero po przesunięciu o 0,05 pc.
  // Jasność: 0 na granicy zasięgu klasy, 1 przy 1/16 zasięgu. Wysokość: stała dla gwiazdy, bliższe rozrzucone
  // po całym niebie, dalsze w pasie wokół płaszczyzny galaktyki.
  const GRUBOSC_DYSKU_PC = 60;
  function nieboSzumu() {
    const pc = stan.widok?.pc ?? stan.niebo?.pc;
    if (!Array.isArray(pc)) return null;
    if (niebo && Math.hypot(niebo.x - pc[0], niebo.y - pc[1]) < 0.05) return niebo;
    const gwiazdy = gwiazdyWokol(pc[0], pc[1]).map((s) => {
      const j = Math.max(0, Math.min(1, -5 * Math.log10(s.d / s.zasieg) / 6));
      const n = parseInt(s.kolor.slice(1), 16);
      return { k: s.kat, e: 80 / Math.PI * Math.atan2(s.wys * GRUBOSC_DYSKU_PC, s.d), j,
        r: 1 + 1.6 * j ** 1.5, a: 0.4 + 0.6 * j, rgb: [n >> 16, (n >> 8) & 255, n & 255],
        m: 0.5 + ((s.i * 7919) % 100) / 50, f: (s.i % 628) / 100,
        szum: { oznaczenie: s.oznaczenie, klasa: s.klasa, typ: s.typ, d: s.d } };
    }).sort((p, q) => p.j - q.j);                               // jaśniejsze na wierzchu
    niebo = { x: pc[0], y: pc[1], gwiazdy };
    return niebo;
  }
  function rysujNieboSzumu(t, k, n) {
    const migot = spokojnie ? 0 : 0.18, y0 = yWidoku(0.42), px = w / POLE_WIDZENIA;
    const v = stan.widok, bliskie = new Set((v.bliskie || []).map((b) => b.nazwa));
    for (const g of n.gwiazdy) {
      if (Math.abs(norm180(g.k - k.kurs)) > POLE_WIDZENIA / 2 + 1) continue;
      // Własne słońce rysuje rysujSlonce, skatalogowane w zasięgu czujników — rysujBliskieGwiazdy.
      if ((v.cykl && g.szum.d < 0.08) || bliskie.has(g.szum.oznaczenie)) continue;
      const x = xKierunku(k.kurs, g.k), y = y0 - g.e * px;
      if (y < -4 || y > h + 4) continue;
      const [r, gr, b] = g.rgb, a = g.a * (1 - migot + migot * Math.sin(t * 0.0015 * g.m + g.f));
      if (g.j > 0.75) {
        const R = 4 + 8 * (g.j - 0.75) * 4, po = ctx.createRadialGradient(x, y, 0, x, y, R);
        po.addColorStop(0, `rgba(${r}, ${gr}, ${b}, ${0.45 * a})`); po.addColorStop(1, `rgba(${r}, ${gr}, ${b}, 0)`);
        ctx.fillStyle = po; ctx.fillRect(x - R, y - R, R * 2, R * 2);
      }
      ctx.fillStyle = `rgba(${r}, ${gr}, ${b}, ${a})`;
      if (g.r <= 1.2) ctx.fillRect(x - g.r / 2, y - g.r / 2, g.r, g.r);
      else { ctx.beginPath(); ctx.arc(x, y, g.r / 2 + 0.3, 0, Math.PI * 2); ctx.fill(); }
      zbierz(x, y, `sz:${g.szum.oznaczenie}`, { szum: g.szum });
    }
  }

  // Panorama tła z mostka w pełnym kole 360°: gwiazdy szumu, gdy znamy pozycję okrętu, a bez niej losowe
  // (ale stałe dla miejsca). Przy obrocie dziobu całe niebo przesuwa się razem z planetą i słońcem.
  function rysujPanorame(t, zTlem = true) {
    const k = kierunki();
    if (!k) return false;
    const n = nieboSzumu();
    if (n) {
      if (zTlem) tlo();
      rysujNieboSzumu(t, k, n);
      return true;
    }
    // Niebo zależy od miejsca (układu), nie od pomieszczenia na okręcie.
    const ziarno = hash(String(stan.miejsce || stan.opis || 'niebo'));
    if (panorama?.ziarno !== ziarno) {
      const los = losowe(ziarno);
      panorama = { ziarno, gwiazdy: Array.from({ length: 900 }, () => {
        const jasna = los() < 0.06;
        return { k: los() * 360, y: los(), r: jasna ? 1.1 + los() * 0.8 : 0.5 + los() * 0.6,
          a: jasna ? 0.75 + los() * 0.25 : 0.2 + los() * 0.5, m: 0.5 + los() * 2, f: los() * Math.PI * 2 };
      }) };
    }
    if (zTlem) tlo();
    const migot = spokojnie ? 0 : 0.18;
    panorama.gwiazdy.forEach((g, i) => {
      if (Math.abs(norm180(g.k - k.kurs)) > POLE_WIDZENIA / 2 + 1) return;
      ctx.fillStyle = `rgba(220, 232, 255, ${g.a * (1 - migot + migot * Math.sin(t * 0.0015 * g.m + g.f))})`;
      const x = xKierunku(k.kurs, g.k), y = g.y * h;
      ctx.fillRect(x, y, g.r, g.r);
      zbierz(x + g.r / 2, y + g.r / 2, `b:${panorama.ziarno}:${i}`, { i, ziarno: panorama.ziarno, jasnosc: g.a });
    });
    return true;
  }

  // Gwiazdy sąsiednich układów (`widok.gwiazdy`): w swoim kierunku względem dziobu, jasność
  // według odległości: do 50 pc jasna z poświatą, 50–300 pc jasny punkt, 300–1000 pc słaby punkt.
  const ODCIENIE = [[255, 244, 225], [210, 225, 255], [255, 225, 180]];
  function rysujSasiednieGwiazdy() {
    const k = kierunki();
    const lista = stan.widok?.gwiazdy;
    if (!k || !lista?.length) return;
    for (const g of lista) {
      if (Math.abs(norm180(g.k - k.kurs)) > POLE_WIDZENIA / 2 + 2) continue;
      const x = xKierunku(k.kurs, g.k), y = yWidoku(0.42 - g.w * 0.3);
      const [r, gr, b] = g.rgb || ODCIENIE[g.o] || ODCIENIE[0];
      // Odległość pozorna (jasny olbrzym z daleka świeci jak bliska gwiazda).
      const d = g.de ?? g.d;
      const blisko = d < 50, srednio = d < 300;
      const promien = blisko ? 2.6 : srednio ? 1.7 : 1.1;
      const alfa = blisko ? 1 : srednio ? 0.9 : Math.max(0.2, 0.55 - (d - 300) / 2000);
      if (blisko) {
        const po = ctx.createRadialGradient(x, y, 0, x, y, 18);
        po.addColorStop(0, `rgba(${r}, ${gr}, ${b}, 0.55)`); po.addColorStop(1, `rgba(${r}, ${gr}, ${b}, 0)`);
        ctx.fillStyle = po; ctx.fillRect(x - 18, y - 18, 36, 36);
      }
      ctx.fillStyle = `rgba(${r}, ${gr}, ${b}, ${alfa})`;
      ctx.beginPath(); ctx.arc(x, y, promien, 0, Math.PI * 2); ctx.fill();
      zbierz(x, y, `r:${g.n || g.t || g.k}`, { g });
    }
  }

  // Zapamiętanie gwiazdy do zaznaczania; zaznaczona dostaje celownik.
  function zbierz(x, y, klucz, dane) {
    zbierane.push({ x: x + kadrX, y: y + kadrYTeraz, klucz, ...dane });
    if (klucz !== zaznaczona) return;
    // Celownik: wokół tarczy ciała (słońce, planeta, księżyc) albo małej gwiazdy.
    const r = Math.max(9, (dane?.cialo?.r || 0) + 4);
    ctx.save(); ctx.strokeStyle = 'rgba(77, 226, 201, 0.95)'; ctx.lineWidth = 1.2; ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(x + dx * (r + 3), y + dy * (r + 3)); ctx.lineTo(x + dx * (r + 8), y + dy * (r + 8)); }
    ctx.stroke(); ctx.restore();
  }

  // Słońca układu (`cykl.gwiazdy`): kolor, wielkość tarczy i łuna według typu gwiazdy;
  // w układach wielokrotnych towarzysze świecą obok głównej gwiazdy.
  function rysujSlonce() {
    const k = kierunki();
    if (k?.slonce == null) return;
    const gwiazdy = stan.widok?.cykl?.gwiazdy?.length ? stan.widok.cykl.gwiazdy : [{ rgb: [255, 244, 225], rozmiar: 1, jasnosc: 1, przesuniecie: 0, wysokosc: 0 }];
    for (const gw of gwiazdy) {
      const kier = k.slonce + (gw.przesuniecie || 0);
      if (Math.abs(norm180(kier - k.kurs)) > POLE_WIDZENIA / 2 + 15) continue;
      const [cr, cg, cb] = gw.rgb;
      // Tarcza w prawdziwej wielkości kątowej (promień gwiazdy i odległość: z punktu układu albo orbita
      // planety); łuna słabnie z odległością (jasność pozorna ∝ √L / d, przy planecie w ekosferze = 1).
      const vt = widokTeraz();
      const dKm = vt?.slonce?.km ?? (vt?.cykl?.promien_orbity_au || 1) * KM_NA_AU_SCENA;
      const rKm = gw.promien_km || 695700 * gw.rozmiar;
      const r = Math.max(1.2, rozmiarKatowy(2 * rKm, dKm) * w / POLE_WIDZENIA / 2);
      const blask = Math.max(0.12, Math.min(1.6, Math.sqrt(gw.moc || 1) / (dKm / KM_NA_AU_SCENA)));
      const x = xKierunku(k.kurs, kier), y = yWidoku(0.3 + (gw.wysokosc || 0));
      const pc = parametryCiala('slonce', gw.klucz || `${stan.miejsce || ''}#0`, gw.wyglad);
      const R = Math.max(r * 3, skalaWidoku() * 0.022 * 14 * gw.jasnosc * blask) * (0.7 + pc.k * 0.05);
      const g = ctx.createRadialGradient(x, y, 0, x, y, R);
      g.addColorStop(0, 'rgba(255, 253, 248, 1)'); g.addColorStop(0.07, `rgba(${cr}, ${cg}, ${cb}, 0.9)`);
      g.addColorStop(0.25, `rgba(${cr}, ${cg}, ${cb}, 0.18)`); g.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);
      ctx.fillStyle = g; ctx.fillRect(x - R, y - R, R * 2, R * 2);
      // Z bliska tarcza z ziarna (plamy, granulacja, fluktuacje: js/rdzen/ciala.js), z daleka zwykłe koło.
      const tarczaS = tarczaSlonca(gw.klucz || `${stan.miejsce || ''}#0`, pc, r * dpr, gw.rgb, (terazMs() + (stan.przesuniecie || 0)) / 1000);
      if (tarczaS) { ctx.imageSmoothingEnabled = true; ctx.drawImage(tarczaS, x - r, y - r, r * 2, r * 2); }
      else {
        ctx.fillStyle = `rgb(${Math.min(255, cr + 30)}, ${Math.min(255, cg + 30)}, ${Math.min(255, cb + 30)})`;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
      // Celownik: słońce tego układu (nazwa układu z miejsca, klasa, odległość).
      zbierz(x, y, `s:${stan.miejsce || ''}:${gw.typ || ''}:${gw.przesuniecie || 0}`,
        { cialo: { rodzaj: 'gwiazda', nazwa: stan.miejsce || '', typ: gw.typ || 'G', opis: gw.nazwa || '', km: dKm, r: Math.max(r, 6) } });
    }
  }

  // Gwiazdy szumu w zasięgu czujników (`widok.bliskie`, do 1 pc; api/sceny.php): w prawdziwych kierunkach, ale celowo
  // dużo większe i jaśniejsze niż w naturze. Bliższa jest większa, barwa i wielkość zależą też od klasy, w układzie
  // podwójnym obok świeci towarzysz. Dalsze rysowane najpierw, więc bliższe są na wierzchu.
  const WIELKOSC_BLISKIEJ = { O: 1.5, B: 1.4, A: 1.25, F: 1.15, G: 1.08, K: 1, M: 0.9, RG: 1.6, WD: 0.75 };
  function rysujBliskieGwiazdy() {
    const lista = stan.widok?.bliskie, k = kierunki();
    if (!k || !lista?.length) return;
    const tarcza = (tx, ty, tr, tR, [cr, cg, cb]) => {
      const g = ctx.createRadialGradient(tx, ty, 0, tx, ty, tR);
      g.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, 0.95)`); g.addColorStop(0.1, `rgba(${cr}, ${cg}, ${cb}, 0.6)`);
      g.addColorStop(0.28, `rgba(${cr}, ${cg}, ${cb}, 0.22)`); g.addColorStop(0.6, `rgba(${cr}, ${cg}, ${cb}, 0.06)`); g.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);
      ctx.fillStyle = g; ctx.fillRect(tx - tR, ty - tR, tR * 2, tR * 2);
      const t = ctx.createRadialGradient(tx, ty, 0, tx, ty, tr);            // tarcza: biały środek, brzeg w barwie klasy
      t.addColorStop(0, 'rgb(255, 254, 250)'); t.addColorStop(0.55, 'rgb(255, 252, 244)');
      t.addColorStop(1, `rgb(${Math.min(255, cr + 20)}, ${Math.min(255, cg + 20)}, ${Math.min(255, cb + 20)})`);
      ctx.fillStyle = t; ctx.beginPath(); ctx.arc(tx, ty, tr, 0, Math.PI * 2); ctx.fill();
    };
    const S = skalaWidoku(), y = yWidoku(0.34);
    for (const b of [...lista].sort((p, q) => q.d - p.d)) {
      const wielkosc = (WIELKOSC_BLISKIEJ[b.klasa] || 1) * (1.25 - 0.9 * Math.max(0, Math.min(1, b.d)));   // z bliska 1,25, na granicy zasięgu 0,35
      const r = S * 0.05 * wielkosc, R = S * 0.74 * wielkosc ** 0.75;
      if (Math.abs(norm180(b.k - k.kurs)) > POLE_WIDZENIA / 2 + R / w * POLE_WIDZENIA) continue;
      const x = xKierunku(k.kurs, b.k);
      if (b.towarzysz) tarcza(x + r * 3.2, y - r * 0.9, r * 0.45, R * 0.35, b.towarzysz);
      tarcza(x, y, r, R, b.rgb);
      zbierz(x, y, `bl:${b.nazwa}`, { cialo: { rodzaj: 'gwiazda', nazwa: b.nazwa, typ: b.typ, opis: '', km: b.d * KM_NA_PC_SCENA, r } });
    }
  }

  // Czy słońce układu jest teraz w kadrze (przycisk „Zdjęcie” na pulpicie): na mostku — w polu
  // widzenia okna; na planecie — w dzień. Serwer sprawdza to samo przy zapisie zdjęcia.
  function slonceWidoczne() {
    if (['orbita', 'wyjscie', 'kosmos'].includes(stan.scena)) {
      const k = kierunki();
      if (!stan.widok) return stan.scena === 'orbita';
      if (k?.slonce == null) return false;
      return Math.abs(norm180(k.slonce - k.kurs)) <= POLE_WIDZENIA / 2 * Math.min(1, ekranW / Math.max(1, w)) + 5;
    }
    if (stan.scena === 'powierzchnia') return !!stan.swiatlo?.cykl && poraTeraz() === 'dzien';
    return false;
  }

  // Oświetlona część tarczy: od strony słońca, z terminatorem jako półelipsą (faza jak u Księżyca).
  // To samo światło co w sciezkaSwiatla jako wektor dla kuli z ziarna (js/rdzen/ciala.js swiatlo).
  function swiatloKsiezyca(k) {
    const RAD = Math.PI / 180, sl = k.swiatloPlanety ?? k.slonce ?? 0;
    return swiatloCiala(Math.cos((sl - k.orbita) * RAD), Math.cos((sl - (k.doPlanety - 90)) * RAD) >= 0 ? 1 : -1);
  }

  function sciezkaSwiatla(cx, cy, R, k) {
    const RAD = Math.PI / 180;
    const sl = k.swiatloPlanety ?? k.slonce;                        // kierunek z planety na słońce
    const faza = Math.cos((sl - k.orbita) * RAD);                   // 1 = pełnia (słońce za okrętem)
    const strona = Math.cos((sl - (k.doPlanety - 90)) * RAD) >= 0 ? 1 : -1; // 1: światło z prawej
    const p = new Path2D();
    p.arc(cx, cy, R, -Math.PI / 2, Math.PI / 2, strona < 0);
    for (let i = 0; i <= 24; i++) {
      const th = Math.PI / 2 - (Math.PI * i) / 24;
      p.lineTo(cx + strona * R * faza * Math.cos(th) * -1, cy + R * Math.sin(th));
    }
    p.closePath();
    return p;
  }

  // Tarcza pod oknem (ostatnio narysowana) i cień planety macierzystej na księżycu, przy którym stoi okręt: przy słońcu,
  // planecie i księżycu w jednej linii cały księżyc gaśnie.
  let tarczaPlanety = null;
  function cienMacierzy() {
    const cykl = stan.widok?.cykl, m = cykl?.macierz;
    if (!m) return 0;
    const t = czasSwiataS(), a = (katKsiezyca(cykl, t) - stanUkladu(cykl, t).katSlonca - 180) * Math.PI / 180;
    const rk = Number(m.promien_km) || 400000;
    return cienNaKsiezycu(rk * Math.cos(a), rk * Math.sin(a), (Number(m.srednica_km) || SREDNICA_DOMYSLNA_KM) / 2,
      (Number(cykl.srednica_km) || 3000) / 2, Number(cykl.gwiazdy?.[0]?.promien_km) || undefined, (cykl.promien_orbity_au || 1) * KM_NA_AU_SCENA);
  }
  function rysujPlanete(t, pojawienie = 1) {
    tarczaPlanety = null;
    rysujTarczePlanety(t, pojawienie);
    const c = tarczaPlanety && cienMacierzy();
    if (c > 0.01) {
      const { cx, cy, R } = tarczaPlanety;
      ctx.save(); ctx.globalAlpha = pojawienie; ctx.fillStyle = `rgba(5, 3, 2, ${(0.97 * c).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(cx, cy, R + 0.5, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
  }

  function rysujTarczePlanety(t, pojawienie = 1) {
    przygotujPlanete();
    const { d, dt, typ } = planeta;
    const r = d / 2;
    // Położenie: duża planeta wchodzi od dołu ekranu, mała wisi z boku. Z mostka: tam, gdzie
    // wskazuje kierunek na planetę względem dziobu (za plecami — nie widać jej wcale).
    // W dolocie położenie przechodzi płynnie: z bliskiej orbity planeta wypełnia dół okna, od 1,5 promienia — wisi na wprost.
    const srPl = Number(stan.widok?.cykl?.srednica_km) || SREDNICA_DOMYSLNA_KM;
    const nisko = stan.widok?.dolot
      ? Math.max(0, Math.min(1, 1 - (wysokoscOrbity(srPl) - NISKA_ORBITA_KM) / Math.max(1, srPl * 0.75 - NISKA_ORBITA_KM)))
      : stan.odleglosc === 'blisko' ? 1 : 0;
    const blisko = nisko > 0.5;
    const k = kierunki();
    let cx = blisko ? w * 0.62 : w * 0.68;
    if (k) {
      // Z bliska tarcza jest szersza niż okno, więc jej brzeg widać także, gdy środek planety jest daleko z boku.
      if (Math.abs(norm180(k.doPlanety - k.kurs)) > POLE_WIDZENIA / 2 + Math.max(40, (r / w) * POLE_WIDZENIA * 1.3)) return;
      cx = xKierunku(k.kurs, k.doPlanety);
    }
    // Z okna mostka planeta na wprost wisi dokładnie w środku okna (0,46 = środek pasa 0,08–0,84).
    const naWprost = stan.okno ? 0.46 : 0.55;
    const cy = yWidoku(naWprost + (0.98 - naWprost) * nisko);
    const skala = 0.85 + 0.15 * pojawienie;
    const R = r * skala;
    if (cx + R * 1.3 < 0 || cx - R * 1.3 > w) return;
    tarczaPlanety = { cx, cy, R };
    // Celownik: planeta (albo księżyc, przy którym stoi okręt) — nazwa, typ i odległość od środka.
    {
      const sr = Number(stan.widok?.cykl?.srednica_km) || SREDNICA_DOMYSLNA_KM;
      zbierz(cx, cy, `p:${stan.miejsce || ''}`, { cialo: { rodzaj: stan.widok?.cykl?.macierz ? 'ksiezyc' : 'planeta', nazwa: stan.miejsce || '',
        opis: TYPY_PLANET[typ]?.nazwa || '', km: sr / 2 + wysokoscOrbity(sr), r: Math.max(R, 6) } });
    }
    const info = TYPY_PLANET[typ];
    // Księżyc skalny, przy którym stoi okręt (api/ciala_wyglad.php wyglad_ciala): kula z ziarna bez atmosfery, zwrócona
    // do planety macierzystej jedną stroną. Ta sama co z daleka na niebie planety.
    const wc = stan.widok?.cykl?.wyglad_ciala;
    if (wc && k && stan.widok.cykl.macierz) {
      const t = (terazMs() + (stan.przesuniecie || 0)) / 1000;
      const doMacierzy = katKsiezyca(stan.widok.cykl, t) + 180;
      const pk = parametryCiala('ksiezyc', wc.klucz, wc.wyglad);
      const tk = tarczaKsiezyca(wc.klucz, pk, R * dpr, norm180(k.orbita - doMacierzy), swiatloKsiezyca(k), true);
      ctx.save();
      ctx.globalAlpha = pojawienie;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(tk, cx - R, cy - R, R * 2, R * 2);
      ctx.restore();
      return;
    }
    const tarcza = tarczaZZiarna(k, R * 2 * dpr);
    const atmosfera = tarcza === false ? info.atmosfera : stan.widok?.wyglad?.parametry?.y === 1 ? TYPY_PLANET.pustynna.atmosfera : ATMOSFERA_Z_ZIARNA;   // pustynna: pył zamiast błękitu
    ctx.save();
    ctx.globalAlpha = pojawienie;
    // poświata atmosfery (z krawędzi układu szersza: mała tarcza ma być widać także od nocnej strony)
    const zasieg = stan.odleglosc === 'krawedz' ? 2.4 : 1.25;
    const glow = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * zasieg);
    glow.addColorStop(0, atmosfera + 'aa');
    glow.addColorStop(1, atmosfera + '00');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, R * zasieg, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    if (tarcza !== false) {                                     // z ziarna: obraz tarczy jest już oświetlony
      ctx.fillStyle = '#05080e';                                // zanim Worker policzy pierwszy obraz: ciemna tarcza
      ctx.fill();
      if (tarcza) { ctx.clip(); ctx.imageSmoothingEnabled = true; ctx.drawImage(tarcza.plotno, tarcza.x, tarcza.y, tarcza.n, tarcza.n, cx - R, cy - R, R * 2, R * 2); }
      ctx.restore();
      return;
    }
    przygotujTeksture();
    const { tekstura, swiatla } = planeta;
    // powierzchnia (przewijana = obrót)
    ctx.clip();
    // Obrót planety pod okrętem: pełny obrót tekstury w stałym czasie (z bliska szybciej — tak przesuwa się powierzchnia
    // pod orbitującym okrętem), liczony z zegara, więc taki sam na wszystkich tabletach. Nie wyłącza go systemowe
    // „ogranicz animacje” — to powolny ruch, nie efekt (wcześniej planeta wtedy stała w miejscu).
    const okresS = { blisko: 360, srednio: 900, daleko: 2400 }[stan.odleglosc] ?? 1800;
    const przes = (((terazMs() + (stan.przesuniecie || 0)) / 1000 / okresS) % 1) * dt;
    ctx.drawImage(tekstura, przes, 0, dt, dt, cx - R, cy - R, R * 2, R * 2);
    const ciemna = k?.slonce != null ? (() => {
      // Z mostka: nocna strona tam, gdzie nie dociera słońce (faza zależna od miejsca na orbicie).
      const p = new Path2D();
      p.arc(cx, cy, R, 0, Math.PI * 2);
      p.addPath(sciezkaSwiatla(cx, cy, R, k));
      return p;
    })() : null;
    if (ciemna) {
      ctx.fillStyle = 'rgba(0,0,0,0.93)';
      ctx.fill(ciemna, 'evenodd');
      if (swiatla) {
        ctx.save();
        ctx.clip(ciemna, 'evenodd');
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(swiatla, przes, 0, dt, dt, cx - R, cy - R, R * 2, R * 2);
        ctx.restore();
      }
    } else {
    // cień nocnej strony (światło z lewej góry)
    const cien = ctx.createRadialGradient(cx - R * 0.45, cy - R * 0.4, R * 0.15, cx - R * 0.2, cy - R * 0.2, R * 1.45);
    cien.addColorStop(0, 'rgba(0,0,0,0)');
    cien.addColorStop(0.45, 'rgba(0,0,0,0.25)');
    cien.addColorStop(0.75, 'rgba(0,0,0,0.75)');
    cien.addColorStop(1, 'rgba(0,0,0,0.97)');
    ctx.fillStyle = cien;
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    }
    if (swiatla && !ciemna) {
      // Światła miast tylko po nocnej stronie: rysujemy je na osobnym płótnie
      // i wygaszamy maską jaśniejszą od strony słońca.
      const p = document.createElement('canvas');
      p.width = p.height = Math.max(2, Math.ceil(R * 2));
      const g = p.getContext('2d');
      g.drawImage(swiatla, przes, 0, d, d, 0, 0, p.width, p.height);
      const maska = g.createRadialGradient(R * 0.55, R * 0.6, R * 0.2, R * 0.8, R * 0.8, R * 1.5);
      maska.addColorStop(0, 'rgba(0,0,0,0)');
      maska.addColorStop(0.55, 'rgba(0,0,0,0.3)');
      maska.addColorStop(1, 'rgba(0,0,0,1)');
      g.globalCompositeOperation = 'destination-in';
      g.fillStyle = maska;
      g.fillRect(0, 0, p.width, p.height);
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(p, cx - R, cy - R);
      ctx.globalCompositeOperation = 'source-over';
    }
    // krawędź atmosfery
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = pojawienie * 0.6;
    ctx.strokeStyle = info.atmosfera;
    ctx.lineWidth = Math.max(1, R * 0.02);
    ctx.beginPath();
    ctx.arc(cx, cy, R, Math.PI * 0.75, Math.PI * 1.6);
    ctx.stroke();
    ctx.restore();
  }

  function blysk(alfa) {
    if (alfa <= 0) return;
    ctx.fillStyle = `rgba(235, 245, 255, ${Math.min(1, alfa)})`;
    ctx.fillRect(0, 0, w, h);
  }

  // ---------- widok z powierzchni ----------

  // Pora dnia: z cyklu planety i współrzędnych lokacji (`stan.swiatlo`, js/rdzen/astro.js);
  // bez tych danych według zegara tabletu (21:00–6:00). `stan.pora` może ją wymusić.
  const poraTeraz = () => {
    if (stan.pora) return stan.pora;
    const sw = stan.swiatlo;
    if (sw?.cykl) return poraAstro(sw.cykl, sw.szer, sw.dl, (terazMs() + (stan.przesuniecie || 0)) / 1000);
    const g = terazData().getHours();
    return g >= 21 || g < 6 ? 'noc' : 'dzien';
  };
  const noc = () => poraTeraz() === 'noc';
  const zmierzch = () => poraTeraz() === 'zmierzch';

  // Teren jako statyczny obraz (liczony raz na rozmiar / planetę / porę dnia).
  function przygotujKrajobraz() {
    const typ = POWIERZCHNIE[stan.planeta] ? stan.planeta : 'skalista';
    const klucz = `${typ}|${w}x${h}|${poraTeraz()}|${stan.miejsce || ''}`;
    if (krajobraz?.klucz === klucz) return;
    const p = POWIERZCHNIE[typ];
    const c = document.createElement('canvas');
    c.width = Math.max(1, w * dpr);
    c.height = Math.max(1, h * dpr);
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    const los = losowe(hash(typ + (stan.miejsce || '')));
    const ciemno = noc() ? 0.72 : zmierzch() ? 0.4 : 0;
    const swiatla = [];
    const horyzont = h * 0.58;

    if (p.styl === 'pionowe' && (w < 20 || h < 20)) {
      // Ukryte albo zwinięte tło (np. aplikacja na pełnym ekranie): nie budujemy miasta,
      // bo krok wież liczony z szerokości byłby zerowy i pętle nigdy by się nie skończyły.
      krajobraz = { klucz, plotno: c, swiatla, pionowe: true };
      return;
    }
    if (p.styl === 'pionowe') {
      // Pionowe miasto: warstwy wież od dalekich (jasnych od mgły) do bliskich (ciemnych, sięgających
      // ponad kadr), kładki między wieżami, okna i neony; nocą łuna miasta od dołu.
      const mgla = noc() ? '#2a2630' : zmierzch() ? '#4a4048' : '#8a8c92';
      const NEONY = ['#ff4d6d', '#4de2c9', '#ffb347', '#9d7bff'];
      p.teren.forEach((kolor, i) => {
        const glebia = i / (p.teren.length - 1);
        const baza = mieszaj(kolor, mgla, (1 - glebia) * 0.55);
        g.fillStyle = noc() ? mieszaj(baza, '#05070d', ciemno * (0.4 + glebia * 0.5)) : baza;
        const krok = Math.max(8, w * (0.035 + glebia * 0.05));
        for (let x = -krok * los(); x < w + krok; x += krok * (0.7 + los() * 0.9)) {
          const sz = krok * (0.55 + los() * 0.6);
          const gora = glebia > 0.6 ? -h * 0.1 : h * (0.08 + (1 - glebia) * 0.25 * los());
          g.fillRect(x, gora, sz, h - gora);
          // iglica albo antena
          if (los() < 0.35) g.fillRect(x + sz * 0.45, gora - h * 0.05 * (1 - glebia), Math.max(1, sz * 0.08), h * 0.05 * (1 - glebia));
          // okna: pionowe pasy świateł
          for (let kol = x + 3; kol < x + sz - 3; kol += 4 + glebia * 4) {
            if (los() < 0.45) continue;
            for (let wy = Math.max(gora + 6, 0); wy < h; wy += 6 + glebia * 6) {
              if (los() < (noc() ? 0.3 : zmierzch() ? 0.2 : 0.06)) swiatla.push([kol, wy]);
            }
          }
          // neony na bliższych wieżach
          if (glebia > 0.3 && los() < 0.35) {
            const ny = gora + (h - gora) * (0.2 + los() * 0.5), kn = NEONY[Math.floor(los() * NEONY.length)];
            g.save(); g.shadowColor = kn; g.shadowBlur = 12; g.fillStyle = kn;
            g.fillRect(x + sz * 0.15, ny, sz * 0.7, Math.max(2, h * 0.006)); g.restore();
            g.fillStyle = noc() ? mieszaj(baza, '#05070d', ciemno * (0.4 + glebia * 0.5)) : baza;
          }
        }
        // kładki i pomosty między wieżami
        if (i === 1 || i === 2) {
          for (let k = 0; k < 4; k++) {
            const y = h * (0.35 + los() * 0.4), x0 = los() * w * 0.6;
            g.fillRect(x0, y, w * (0.15 + los() * 0.35), Math.max(2, h * 0.008 * (1 + glebia)));
          }
        }
        // mgła między warstwami
        const fg = g.createLinearGradient(0, 0, 0, h);
        fg.addColorStop(0, 'rgba(0,0,0,0)'); fg.addColorStop(1, noc() ? 'rgba(80, 40, 60, 0.18)' : 'rgba(160, 160, 170, 0.12)');
        g.fillStyle = fg; g.fillRect(0, 0, w, h);
      });
      // lądowisko na pierwszym planie i barierka
      g.fillStyle = noc() ? '#0b0c10' : '#2a2c31';
      g.fillRect(0, h * 0.86, w, h * 0.14);
      g.fillStyle = noc() ? '#16181d' : '#3a3d44';
      for (let x = 0; x < w; x += Math.max(8, w * 0.06)) g.fillRect(x, h * 0.8, 3, h * 0.06);
      g.fillRect(0, h * 0.8, w, 3);
      krajobraz = { klucz, plotno: c, swiatla, pionowe: true };
      return;
    }

    p.teren.forEach((kolor, i) => {
      const glebia = i / (p.teren.length - 1); // 0 daleko, 1 blisko
      const baza = horyzont + glebia * h * 0.16;
      const amp = h * (0.03 + glebia * 0.05);
      const faza = [los() * 10, los() * 10, los() * 10];
      const yAt = (x) => {
        const u = x / w;
        switch (p.styl) {
          case 'wydmy': return baza - amp * (0.6 * Math.sin(u * 5 + faza[0]) + 0.4 * Math.sin(u * 11 + faza[1]));
          case 'szczyty': case 'wulkany': {
            const tr = (v) => 1 - Math.abs(((v % 2) + 2) % 2 - 1) * 2;
            return baza - amp * 1.6 * (0.6 * tr(u * 3 + faza[0]) + 0.3 * tr(u * 7 + faza[1]) + 0.1 * tr(u * 19 + faza[2]));
          }
          case 'plaskowyze': return baza - amp * 1.4 * (Math.sin(u * 4 + faza[0]) > 0.2 ? 1 : 0.15) - amp * 0.1 * Math.sin(u * 30);
          case 'morze': return i === 0 ? baza - amp * Math.max(0, Math.sin(u * 6 + faza[0])) * 1.2 : baza + (i - 1) * h * 0.06;
          case 'chmury': return baza - amp * 0.5 * Math.sin(u * 9 + faza[0] + i);
          case 'bagno': return baza - amp * 0.25 * Math.sin(u * 6 + faza[0]);
          default: return baza - amp * (0.5 * Math.sin(u * 4 + faza[0]) + 0.3 * Math.sin(u * 9 + faza[1]) + 0.2 * Math.sin(u * 23 + faza[2]));
        }
      };
      g.fillStyle = noc() ? mieszaj(kolor, '#05070d', ciemno) : kolor;
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= w; x += 4) g.lineTo(x, yAt(x));
      g.lineTo(w, h);
      g.closePath();
      g.fill();

      // Szczegóły terenu.
      if (p.styl === 'las' && i > 0) {
        for (let x = 0; x < w; x += 6 + los() * 10) {
          const y = yAt(x), wys = (8 + los() * 22) * (0.6 + glebia);
          g.beginPath(); g.moveTo(x - wys * 0.25, y + 2); g.lineTo(x, y - wys); g.lineTo(x + wys * 0.25, y + 2); g.fill();
        }
      }
      if (p.styl === 'bagno' && i === 2) {
        g.strokeStyle = g.fillStyle; g.lineWidth = 2;
        for (let k = 0; k < 9; k++) {
          const x = los() * w, y = yAt(x), wys = 30 + los() * 60;
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + (los() - 0.5) * 8, y - wys); g.lineTo(x + 14 * (los() - 0.5), y - wys * 1.15); g.stroke();
        }
      }
      if (p.styl === 'wulkany' && i < 2) {
        g.save(); g.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 14; k++) {
          const x = los() * w, y = yAt(x);
          g.strokeStyle = `rgba(255, ${80 + los() * 80 | 0}, 30, ${0.35 + los() * 0.4})`; g.lineWidth = 1 + los() * 2;
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + (los() - 0.5) * 30, y + 20 + los() * 60); g.stroke();
        }
        g.restore();
      }
      if (p.styl === 'miasto') {
        // Wieże: im bliżej, tym wyższe; światła okien zapamiętujemy do migotania.
        for (let x = -10; x < w; x += 18 + los() * 40) {
          const sz = 14 + los() * 30 * (1 + glebia), wys = (40 + los() * 160) * (0.5 + glebia * 0.8);
          const y0 = yAt(x) - wys;
          g.fillRect(x, y0, sz, wys + h);
          if (los() < 0.3) g.fillRect(x + sz / 2 - 1, y0 - 18, 2, 18);
          for (let wy = y0 + 6; wy < yAt(x) - 4; wy += 7) {
            for (let wx = x + 3; wx < x + sz - 3; wx += 5) {
              if (los() < (noc() ? 0.35 : zmierzch() ? 0.2 : 0.08)) swiatla.push([wx, wy]);
            }
          }
        }
      }
      if (p.styl === 'chmury' && i === 0) {
        // Miasto w chmurach: platforma na horyzoncie.
        const x = w * (0.25 + los() * 0.4), y = yAt(x) - h * 0.05;
        g.fillStyle = noc() ? '#1b1c22' : '#8a6f5a';
        g.beginPath(); g.ellipse(x, y, w * 0.06, h * 0.012, 0, 0, Math.PI * 2); g.fill();
        g.fillRect(x - w * 0.02, y - h * 0.05, w * 0.04, h * 0.05);
        g.fillRect(x - 2, y, 4, h * 0.08);
      }
      if (p.styl === 'morze' && i === 1) {
        g.strokeStyle = noc() ? 'rgba(160,190,255,0.08)' : 'rgba(255,255,255,0.18)'; g.lineWidth = 1;
        for (let k = 0; k < 60; k++) {
          const x = los() * w, y = yAt(x) + los() * h * 0.3;
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + 10 + los() * 30, y); g.stroke();
        }
      }
    });
    krajobraz = { klucz, plotno: c, swiatla };
  }

  function rysujNiebo(typ, ciemnosc = 0) {
    const p = POWIERZCHNIE[typ] || POWIERZCHNIE.skalista;
    const d = Math.max(ciemnosc, noc() ? 0.82 : zmierzch() ? 0.5 : 0);
    const g = ctx.createLinearGradient(0, 0, 0, h * 0.62);
    g.addColorStop(0, mieszaj(p.niebo[0], '#020309', d));
    g.addColorStop(1, mieszaj(p.niebo[1], '#0a0d18', d * 0.9));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    return d;
  }

  function rysujChmury(dt, typ, predkosc, alfa, gora = 0, dol = 0.55) {
    const kolor = (TYPY_PLANET[typ] || TYPY_PLANET.skalista).atmosfera;
    if (chmury.length < 40) {
      chmury = Array.from({ length: 40 }, () => ({ x: Math.random() * w, y: gora * h + Math.random() * (dol - gora) * h, r: 40 + Math.random() * 140, s: 0.4 + Math.random() }));
    }
    ctx.save();
    for (const c of chmury) {
      c.x += c.s * predkosc * dt;
      if (c.x - c.r * 2 > w) { c.x = -c.r * 2; c.y = gora * h + Math.random() * (dol - gora) * h; }
      const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.r);
      g.addColorStop(0, kolor + Math.round(alfa * 120).toString(16).padStart(2, '0'));
      g.addColorStop(1, kolor + '00');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.r * 2, c.r * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Planeta macierzysta na niebie księżyca (np. Nal Hutta nad Nar Shaddaa), z fazą od słońca.
  function rysujMacierz() {
    const cykl = stan.swiatlo?.cykl, m = cykl?.macierz;
    if (!m) return;
    const info = TYPY_PLANET[m.typ] || TYPY_PLANET.skalista;
    // Rozmiar z kąta: średnica planety macierzystej i odległość środek–środek (promień obiegu księżyca).
    const R = Math.max(2, rozmiarKatowy(Number(m.srednica_km) || SREDNICA_DOMYSLNA_KM, Number(m.promien_km) || 400000) * w / POLE_WIDZENIA / 2);
    const cx = w * 0.3, cy = h * 0.2;
    ctx.save();
    ctx.globalAlpha = noc() ? 0.95 : 0.75;
    ctx.fillStyle = info.kolory[0];
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = info.kolory[1];
    for (let i = 0; i < 5; i++) { ctx.globalAlpha *= 0.9; ctx.beginPath(); ctx.ellipse(cx - R * 0.3 + i * R * 0.15, cy - R * 0.4 + i * R * 0.2, R * 0.5, R * 0.08, 0.2, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    rysujCienMacierzy(cx, cy, R, 'rgba(5, 7, 12, 0.88)');
  }

  const czasSwiataS = () => (terazMs() + (stan.przesuniecie || 0)) / 1000;
  // Kierunek planeta macierzysta → księżyc (stopnie, układ mapy).
  const katKsiezyca = (cykl, t) => (cykl.macierz.faza + 360 * (t - cykl.epoka) / 86400 / cykl.macierz.okres_dni) % 360;

  // Cień na planecie macierzystej: faza z kąta słońce–planeta–księżyc (obserwator na księżycu).
  function rysujCienMacierzy(cx, cy, R, kolor) {
    const cykl = stan.swiatlo.cykl, t = czasSwiataS(), kat = katKsiezyca(cykl, t);
    const ciemna = new Path2D();
    ciemna.arc(cx, cy, R, 0, Math.PI * 2);
    ciemna.addPath(sciezkaSwiatla(cx, cy, R, { slonce: stanUkladu(cykl, t).katSlonca, orbita: kat, doPlanety: kat + 180 }));
    ctx.fillStyle = kolor;
    ctx.fill(ciemna, 'evenodd');
  }

  // ---------- widok z wybranej lokacji (obraz z przezroczystym niebem) ----------

  // Rama okna: w budynkach, a w lokacjach z własnym widokiem w każdym miejscu z rodzajem (baza, magazyn, „inne”…) poza
  // hangarami, które mają wrota, i odkrytymi platformami.
  // Za grafiką miejsca z oknem `wnetrze` jest puste (rysuj), więc druga rama się nie pojawi.
  const zOknem = () => OKNA_BUDYNKOW.includes(stan.wnetrze)
    || (!!stan.wnetrze && stan.wnetrze !== 'platforma' && !HANGARY.includes(stan.wnetrze) && Object.hasOwn(WIDOKI_MIEJSC, stan.widok_miejsca || ''));
  const ramaMiejsca = () => (Object.hasOwn(WIDOKI_MIEJSC, stan.widok_miejsca || '') && WIDOKI_MIEJSC[stan.widok_miejsca].rama === 'kamienna' ? RAMA_KAMIENNA : RAMA_OKNA);

  // Pole na ramę okna (px ekranu): ekran bez pasków; gdy zostaje z niego za mało — cały ekran.
  function poleRamy() {
    const { lewo, gora, prawo, dol } = marginesy;
    const p = { x: lewo, y: gora, w: ekranW - lewo - prawo, h: ekranH - gora - dol };
    return p.w >= 120 && p.h >= 120 ? p : { x: 0, y: 0, w: ekranW, h: ekranH };
  }

  // Widoczna część sceny: ekran, a przy ramie (okno budynku, wrota hangaru) tylko jej otwór.
  function kadrWidoku() {
    const rama = ramaMiejsca();
    if (zOknem() && obrazGrafiki(rama.plik)) {
      const pole = poleRamy(), s = skalaRamy(pole.w, pole.h, rama), [x0, y0, x1, y1] = rama.otwor;
      return { x: pole.x + x0 * s, y: pole.y + y0 * s,
        w: pole.w - (x0 + rama.szer - x1) * s, h: pole.h - (y0 + rama.wys - y1) * s };
    }
    const [l, p, g, d] = HANGARY.includes(stan.wnetrze) ? [0, 1, 0.32, 0.7] : [0, 1, 0, 1];
    const x = Math.max(w * l, -kadrX), y = Math.max(h * g, -kadrYTeraz);
    return { x, y, w: Math.min(w * p, ekranW - kadrX) - x, h: Math.min(h * d, ekranH - kadrYTeraz) - y };
  }

  const gwiazdyNocy = (() => {
    const los = losowe(hash('niebo z powierzchni'));
    return Array.from({ length: 420 }, () => ({ x: los(), y: los(), r: 0.5 + los() ** 4 * 1.4, a: 0.25 + los() * 0.75, f: los() * 6.3 }));
  })();
  let teksturaMacierzy = null; // { klucz, plotno }

  // Obraz widoku bez jasnej obwódki po wycięciu nieba: skrajne piksele (1 px) biorą kolor od sąsiadów z wnętrza,
  // kontur i cienkie anteny zostają bez zmian. Liczone raz na obraz.
  const widokiBezObwodki = new Map();
  function obrazWidoku(plik) {
    if (widokiBezObwodki.has(plik)) return widokiBezObwodki.get(plik);
    const img = obrazGrafiki(plik);
    if (!img) return null;
    const W = img.naturalWidth, H = img.naturalHeight, sasiedzi = [[-1, 0], [1, 0], [0, 1], [0, -1]];
    const plotno = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
    const wnetrze = plotno(), g = wnetrze.getContext('2d');
    g.drawImage(img, 0, 0);
    g.beginPath(); g.rect(1, 1, W - 2, H - 2); g.clip(); // brzegi kadru to nie kontur
    g.globalCompositeOperation = 'destination-in';
    for (const [x, y] of sasiedzi) g.drawImage(img, x, y);
    const wynik = plotno(), r = wynik.getContext('2d');
    r.drawImage(img, 0, 0);
    r.globalCompositeOperation = 'source-atop';
    for (const [x, y] of [...sasiedzi, [0, 0]]) r.drawImage(wnetrze, x, y);
    widokiBezObwodki.set(plik, wynik);
    return wynik;
  }

  // Zwraca false, gdy lokacja nie ma takiego widoku albo obraz się jeszcze nie wczytał (wtedy zwykły krajobraz).
  // Okno wychodzi na południe: wschód po lewej, zachód po prawej. Cała półkula nieba mieści się w pasie nad
  // horyzontem, więc gwiazda i planeta macierzysta idą łukiem, gdy tylko są nad horyzontem.
  function rysujWidokMiejsca(t) {
    const widok = Object.hasOwn(WIDOKI_MIEJSC, stan.widok_miejsca || '') ? WIDOKI_MIEJSC[stan.widok_miejsca] : null;
    if (!widok || widok.silnik) return false;
    const sw = stan.swiatlo, cykl = sw?.cykl, ts = czasSwiataS();
    const zCyklu = !!cykl && !stan.pora;
    const wysSlonca = zCyklu ? polozenieNaNiebie(cykl, sw.szer, sw.dl, null, ts).wysokosc : { dzien: 40, zmierzch: -3.4 }[poraTeraz()] ?? -30;
    const ciala = zCyklu ? cialaNieba(cykl, sw.szer, sw.dl, ts) : null, zacmienie = ciala ? zacmienieTeraz(ciala) : { ile: 0 };
    // 0 = dzień, 1 = noc; w zmierzchu (te same progi co w astro.js) obrazy płynnie przechodzą jeden w drugi.
    // Zaćmienie słońca ściemnia tak samo: gaśnie niebo i ulice, zapalają się okna, wychodzą gwiazdy.
    const nocne = gladko(0.833, 6, -wysSlonca), ciemno = 1 - (1 - nocne) * (1 - ciemnoscZacmienia(zacmienie.ile));
    // Widok z oknami: złożony z warstw (zgaszone okna + zapalone według harmonogramu); za dnia okna słabsze.
    const zOknami = (plik, nocny) => { const img = obrazGrafiki(plik); return img ? widokZOknami(img, godzinaMiasta(), 0.6 + 0.4 * ciemno, t, nocny) : null; };
    const obrazDnia = ciemno < 1 ? (widok.okna ? zOknami(widok.dzien, false) : obrazWidoku(widok.dzien)) : null;
    const obrazNocy = ciemno > 0 ? (widok.okna ? zOknami(widok.noc, true) : obrazWidoku(widok.noc)) : null;
    if (!obrazDnia && !obrazNocy) return false;

    const kadr = kadrWidoku();
    if (kadr.w < 1 || kadr.h < 1) return true;
    // Obraz wypełnia kadr; nadmiar obcinany jest po bokach i od dołu. Horyzont stoi na wysokości `niebo` kadru, więc nad
    // miastem jest prawdziwy wycinek nieba w tej samej skali kątowej co w oknie okrętu (POLE_WIDZENIA na szerokość obrazu).
    const pas = kadr.h * widok.niebo, skala = Math.max(kadr.w / widok.szer, (kadr.h - pas) / (widok.wys - widok.horyzont));
    const srodek = kadr.x + kadr.w / 2, horyzont = kadr.y + pas, goraObrazu = horyzont - widok.horyzont * skala;
    const kam = kamera(widok.azymut, srodek, horyzont, widok.szer * skala / POLE_WIDZENIA);

    // Niebo: kolor z poświaty słońc układu (średnia ważona jasnością), w nocy czerń kosmosu.
    const slonca = cykl?.gwiazdy?.length ? cykl.gwiazdy : [{ rgb: [255, 244, 225], rozmiar: 1, moc: 1 }];
    const wagi = slonca.map((s) => Math.max(0.0001, s.moc || 0)), suma = wagi.reduce((a, b) => a + b, 0);
    const poswiata = [0, 1, 2].map((i) => slonca.reduce((a, s, n) => a + s.rgb[i] * wagi[n], 0) / suma);
    const jasno = 0.55 + 0.45 * gladko(0, 30, wysSlonca);
    const kolor = (biel, moc) => `rgb(${poswiata.map((v) => Math.round((v + (255 - v) * biel) * moc)).join(',')})`;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    const wKadrze = (x, y) => x > kadr.x && x < kadr.x + kadr.w && y > kadr.y && y < horyzont;
    if (ciemno > 0) {
      if (ciala && stan.niebo?.pc) rysujGwiazdyZiemi(t, kam, ciemno, kadr, wKadrze);
      else {
        ctx.fillStyle = '#e6edff';                             // bez położenia na mapie: zwykłe tło
        for (const s of gwiazdyNocy) {
          ctx.globalAlpha = ciemno * s.a * (spokojnie ? 1 : 0.85 + 0.15 * Math.sin(t / 900 + s.f));
          ctx.beginPath(); ctx.arc(kadr.x + s.x * kadr.w, kadr.y + s.y * pas * 1.05, s.r, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    }
    if (nocne < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - ciemno;
      const g = ctx.createLinearGradient(0, kadr.y, 0, horyzont);
      g.addColorStop(0, kolor(0, 0.62 * jasno)); g.addColorStop(1, kolor(0.3, 0.95 * jasno));
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    if (ciala) rysujCialaZiemi(ciala, zacmienie, kam, ciemno, nocne, Math.max(kadr.w * 0.45, pas * 1.2), wKadrze);
    else if (nocne < 1) {
      const p = [-0.35, 0, Math.sin(wysSlonca * Math.PI / 180) * 0.35];
      for (const s of slonca) tarczaSloncaNaNiebie(s, srodek + p[0] * kadr.w, horyzont - p[2] * pas * 2, 5, Math.max(kadr.w * 0.45, pas * 1.2), 1 - nocne, wysSlonca > -0.833);
    }

    const naklej = (img, piksel) => ctx.drawImage(img, srodek - widok.szer * skala / 2, goraObrazu,
      img.width * skala / piksel, img.height * skala / piksel);
    if (obrazDnia) naklej(obrazDnia, 1);
    if (obrazNocy) {
      ctx.globalAlpha = obrazDnia ? ciemno : 1;
      naklej(obrazNocy, widok.skalaNocy);
      ctx.globalAlpha = 1;
    }
    zaslonaNieba = maskaZaslony(obrazNocy && !obrazDnia ? widok.noc : widok.dzien, obrazDnia || obrazNocy, srodek - widok.szer * skala / 2, goraObrazu, widok.szer * skala);
    rysujRame(stan.wnetrze);
    return true;
  }

  // ---------- prawdziwe niebo z powierzchni (geometria: js/rdzen/niebo_ziemi.js) ----------

  // Linia widoku okna w zwykłej lokacji: stała dla miejsca (z jego nazwy), w stronę wschodu albo zachodu (±40°),
  // bo tamtędy przechodzą słońce, planety i księżyce.
  const azymutMiejsca = () => { const z = hash(`okno|${stan.miejsce || ''}|${stan.opis || ''}`); return (z % 2 ? 90 : 270) + (z >> 3) % 81 - 40; };

  // Co zasłania niebo (budynki, wzgórza): funkcja (x, y) → true, gdy w tym punkcie jest nieprzezroczysty obraz. Mała kopia
  // obrazu liczona raz, więc sprawdzanie kursora nic nie kosztuje. x0, y0: róg obrazu, szer: jego szerokość na scenie.
  let zaslonaNieba = null, maska = null; // maska: { klucz, dane, W, H }
  function maskaZaslony(klucz, obraz, x0, y0, szer) {
    const k = `${klucz}|${obraz.width}x${obraz.height}`;
    if (maska?.klucz !== k) {
      const W = Math.min(844, obraz.width), H = Math.max(1, Math.round(obraz.height * W / obraz.width));
      const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(obraz, 0, 0, W, H);
      maska = { klucz: k, dane: g.getImageData(0, 0, W, H).data, W, H };
    }
    const { dane, W, H } = maska, s = W / szer;
    return (x, y) => {
      const i = Math.floor((x - x0) * s), j = Math.floor((y - y0) * s);
      return i >= 0 && j >= 0 && i < W && j < H && dane[(j * W + i) * 4 + 3] > 128;
    };
  }

  // Gwiazdy nad lokacją: te same co w oknie okrętu i na mapie (gwiazdy szumu, układy, gwiazdy w zasięgu czujników),
  // w tych samych kierunkach. Niebo obraca się powoli, więc rzut liczymy od nowa dopiero po obrocie o 0,02°.
  let rzutGwiazd = null; // { klucz, lista }
  function rysujGwiazdyZiemi(t, kam, ciemno, kadr, wKadrze) {
    const { cykl, szer, dl } = stan.swiatlo, ts = czasSwiataS(), nb = stan.niebo, n = nieboSzumu();
    if (!n) return;
    const obrot = Math.floor((ts - cykl.epoka) / (cykl.doba_h * 3600) * 18000);
    const klucz = [obrot, kam.px, kadr.x, kadr.y, kadr.w, kadr.h, szer, dl, n.x, n.y].join('|');
    if (rzutGwiazd?.klucz !== klucz || rzutGwiazd.nb !== nb) {
      const kier = kierunkiNieba(cykl, szer, dl, ts), lista = [];
      const dodaj = (k, e, dane) => {
        const v = kier(k, e);
        if (v[2] < -0.01) return;
        const p = kam.rzut(v);
        if (p && wKadrze(p[0], p[1])) lista.push({ x: p[0], y: p[1], mgla: 0.25 + 0.75 * gladko(0, 0.12, v[2]), ...dane });   // przy horyzoncie bledsze
      };
      const bliskie = new Set((nb.bliskie || []).map((b) => b.nazwa));
      for (const g of n.gwiazdy) {
        if (g.szum.d < 0.08 || bliskie.has(g.szum.oznaczenie)) continue;
        dodaj(g.k, g.e, { r: g.r, a: g.a, rgb: g.rgb, m: g.m, f: g.f, blask: g.j > 0.75 ? 4 + 16 * (g.j - 0.75) : 0, id: `sz:${g.szum.oznaczenie}`, dane: { szum: g.szum } });
      }
      for (const g of nb.gwiazdy || []) {
        const d = g.de ?? g.d;
        dodaj(g.k, g.w * 15, { r: d < 50 ? 5.2 : d < 300 ? 3.4 : 2.2, a: d < 50 ? 1 : d < 300 ? 0.9 : Math.max(0.2, 0.55 - (d - 300) / 2000),
          rgb: g.rgb || ODCIENIE[g.o] || ODCIENIE[0], m: 1, f: g.k, blask: d < 50 ? 14 : 0, id: `r:${g.n || g.t || g.k}`, dane: { g } });
      }
      for (const b of nb.bliskie || []) {
        const moc = (WIELKOSC_BLISKIEJ[b.klasa] || 1) * (1.25 - 0.9 * Math.max(0, Math.min(1, b.d)));
        dodaj(b.k, 4, { r: 4 + 5 * moc, a: 1, rgb: b.rgb, m: 1, f: b.k, blask: 26 * moc, id: `bl:${b.nazwa}`,
          dane: { cialo: { rodzaj: 'gwiazda', nazwa: b.nazwa, typ: b.typ, opis: '', km: b.d * KM_NA_PC_SCENA, r: 4 } } });
      }
      rzutGwiazd = { klucz, nb, lista };
    }
    const migot = spokojnie ? 0 : 0.2;
    ctx.save();
    for (const g of rzutGwiazd.lista) {
      const a = ciemno ** 2 * g.a * g.mgla * (1 - migot + migot * Math.sin(t * 0.0015 * g.m + g.f));
      if (a < 0.02) continue;
      const barwa = g.rgb.join(',');
      if (g.blask) {
        const po = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, g.blask);
        po.addColorStop(0, `rgba(${barwa},${(0.45 * a).toFixed(3)})`); po.addColorStop(1, `rgba(${barwa},0)`);
        ctx.fillStyle = po; ctx.fillRect(g.x - g.blask, g.y - g.blask, g.blask * 2, g.blask * 2);
      }
      ctx.fillStyle = `rgba(${barwa},${a.toFixed(3)})`;
      if (g.r <= 1.2) ctx.fillRect(g.x - g.r / 2, g.y - g.r / 2, g.r, g.r);
      else { ctx.beginPath(); ctx.arc(g.x, g.y, g.r / 2 + 0.3, 0, Math.PI * 2); ctx.fill(); }
      if (a > 0.12) zbierz(g.x, g.y, g.id, g.dane);
    }
    ctx.restore();
  }

  // Słońce: poświata na promień `R` i tarcza o promieniu r; nisko nad horyzontem czerwienieje.
  function tarczaSloncaNaNiebie(s, x, y, r, R, sila, tarcza, wysokosc = 30) {
    const nisko = 0.55 * (1 - gladko(0, 12, wysokosc)), rgb = s.rgb.map((v, i) => Math.round(v + ([255, 150, 80][i] - v) * nisko));
    const rozjasnij = (biel) => rgb.map((v) => Math.round(v + (255 - v) * biel * (1 - nisko * 0.7))).join(',');
    const g = ctx.createRadialGradient(x, y, 0, x, y, R);
    g.addColorStop(0, `rgba(${rozjasnij(0.65)},${0.95 * sila})`); g.addColorStop(0.1, `rgba(${rozjasnij(0.65)},${0.6 * sila})`);
    g.addColorStop(0.35, `rgba(${rgb.join(',')},${0.35 * sila})`); g.addColorStop(1, `rgba(${rgb.join(',')},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - R, y - R, R * 2, R * 2);
    if (!tarcza) return;
    ctx.fillStyle = `rgb(${rozjasnij(0.85)})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }

  // Oświetlona część tarczy ze słońcem po prawej (faza: 1 pełnia, −1 nów); obrót w stronę słońca robi rysujący.
  function sciezkaFazy(R, faza) {
    const p = new Path2D();
    p.arc(0, 0, R, -Math.PI / 2, Math.PI / 2);
    for (let i = 1; i <= 24; i++) { const th = Math.PI / 2 - (Math.PI * i) / 24; p.lineTo(-R * faza * Math.cos(th), R * Math.sin(th)); }
    p.closePath();
    return p;
  }

  // Słońca, planeta macierzysta i księżyce nad lokacją: miejsce, wielkość i faza z prawdziwego położenia, więc zaćmienia
  // wychodzą same. ciemno: 0 dzień … 1 noc (z zaćmieniem), nocne: bez zaćmienia, R: promień poświaty słońca (px).
  function rysujCialaZiemi(ciala, zacmienie, kam, ciemno, nocne, R, wKadrze) {
    const kolo = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); };
    const wys = (v) => Math.asin(Math.max(-1, Math.min(1, v[2]))) * 180 / Math.PI;
    const procent = (x) => (x > 0.995 ? 'całkowite' : `${Math.max(1, Math.round(x * 100))}% tarczy`);
    const slonca = [];
    for (const s of ciala.slonca) {
      const p = kam.rzut(s.v), h0 = wys(s.v);
      if (!p || h0 < -14) continue;
      const [x, y, k] = p, r = Math.max(1.5, s.r * kam.px * k), widac = 1 - s.zakryte;
      ctx.save();
      // Po zachodzie zostaje sama poświata, aż do końca zmierzchu.
      tarczaSloncaNaNiebie(s.dane, x, y, r, R, (1 - nocne) * widac ** 0.35, h0 > -0.833, h0);
      if (s.zakryte > 0.9 && h0 > -0.833) {                    // korona wokół zasłoniętej tarczy
        const sila = gladko(0.9, 1, s.zakryte) * (1 - nocne), Rk = Math.max(r, s.czym.r * kam.px * k) * 3.4, g = ctx.createRadialGradient(x, y, r * 0.8, x, y, Rk);
        g.addColorStop(0, `rgba(255,250,240,${0.85 * sila})`); g.addColorStop(0.3, `rgba(226,232,255,${0.4 * sila})`); g.addColorStop(1, 'rgba(200,214,255,0)');
        ctx.fillStyle = g; ctx.fillRect(x - Rk, y - Rk, Rk * 2, Rk * 2);
      }
      ctx.restore();
      slonca.push({ x, y, r, s });
      if (h0 > -0.833 && wKadrze(x, y)) {
        const cykl = stan.swiatlo.cykl;
        zbierz(x, y, `s:${stan.miejsce || ''}:${s.i}`, { cialo: { rodzaj: 'gwiazda', nazwa: cykl.uklad || cykl.slonce_od || cykl.macierz?.nazwa || stan.miejsce || '', typ: s.dane.typ || 'G',
          opis: s.dane.nazwa || '', km: s.km, r: Math.max(r, 8), slonce: true, stan: s.zakryte > 0.001 ? `Zaćmienie: ${s.czym.dane.nazwa}, ${procent(s.zakryte)}` : '' } });
      }
    }
    for (const c of ciala.bliskie) {
      const p = kam.rzut(c.v);
      if (!p || wys(c.v) < -c.r - 0.5) continue;
      const [x, y, k] = p, r = Math.max(1, c.r * kam.px * k), dane = c.dane, planetaM = c.rodzaj === 'planeta';
      // Sylwetka na tle słońca: zasłania tylko tarczę, reszta nocnej strony ma w dzień kolor nieba.
      for (const s of slonca) {
        if (s.s.zakryte <= 0 || s.s.czym !== c) continue;
        ctx.save();
        if (s.s.zakryte < 0.995) { kolo(s.x, s.y, s.r + 0.7); ctx.clip(); }
        ctx.fillStyle = '#06070b'; kolo(x, y, r); ctx.fill();
        ctx.restore();
        if (planetaM && s.s.zakryte > 0.97) {                  // światło słońca przechodzące przez atmosferę planety
          ctx.save(); ctx.globalAlpha = gladko(0.97, 1, s.s.zakryte) * (1 - nocne); ctx.lineWidth = Math.max(0.8, r * 0.07);
          const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * 2);
          g.addColorStop(0, 'rgba(255,190,120,1)'); g.addColorStop(1, 'rgba(255,90,40,0.35)');
          ctx.strokeStyle = g; kolo(x, y, r); ctx.stroke(); ctx.restore();
        }
      }
      ctx.save();
      ctx.translate(x, y);
      const zaslania = gladko(0.55, 1, ciemno);                // nocna strona zasłania gwiazdy; w dzień ma kolor nieba
      if (zaslania > 0) { ctx.globalAlpha = zaslania; ctx.fillStyle = '#04050a'; kolo(0, 0, r); ctx.fill(); }
      ctx.globalAlpha = 0.5 + 0.5 * ciemno;
      // Kierunek oświetlonego brzegu: ku słońcu po wielkim kole nieba.
      const sl = ciala.slonca[0].v, il = c.v[0] * sl[0] + c.v[1] * sl[1] + c.v[2] * sl[2];
      const q = [0, 1, 2].map((i) => c.v[i] + (sl[i] - c.v[i] * il) * 0.01), dl = Math.hypot(...q), p2 = kam.rzut(q.map((v) => v / dl));
      const obrot = p2 ? Math.atan2(p2[1] - y, p2[0] - x) : 0;
      ctx.rotate(obrot);
      const jasna = sciezkaFazy(r, c.faza);
      if (planetaM) {
        const klucz = `${dane.typ}|${dane.nazwa}`;
        if (teksturaMacierzy?.klucz !== klucz) teksturaMacierzy = { klucz, plotno: teksturaPlanety(dane.typ, 256, hash(dane.nazwa || '')) };
        ctx.save(); ctx.clip(jasna); ctx.rotate(-obrot);
        ctx.drawImage(teksturaMacierzy.plotno, 0, 0, 256, 256, -r, -r, r * 2, r * 2);
        ctx.restore();
      } else {
        const kl = dane.klucz || String(dane.nazwa || '').toLowerCase(), pk = parametryCiala('ksiezyc', kl, dane.wyglad);
        const tarcza = tarczaKsiezyca(kl, pk, r * dpr, 0, swiatloCiala(c.faza, 1));
        if (tarcza) { ctx.save(); ctx.clip(jasna); ctx.drawImage(tarcza, -r, -r, r * 2, r * 2); ctx.restore(); }
        else { ctx.fillStyle = barwaKsiezyca(pk); ctx.fill(jasna); }
      }
      // Zaćmienie księżyca: tarcza w cieniu planety gaśnie do miedzianej czerwieni.
      if (c.cien > 0.01) { ctx.fillStyle = `rgba(58, 18, 8, ${(0.88 * c.cien).toFixed(3)})`; kolo(0, 0, r + 0.3); ctx.fill(); }
      ctx.restore();
      // Cień naszego globu wędrujący po planecie macierzystej.
      let plama = 0;
      if (c.plama) {
        const g = c.plama.geo, v = [g[0], g[1], g[2] - ciala.promien], d = Math.hypot(...v), pv = v.map((q2) => q2 / d), pp = kam.rzut(pv);
        const rp = Math.atan(c.plama.pol / d) * 180 / Math.PI * kam.px * k, ru = rp * c.plama.pelny / c.plama.pol;
        if (pp && katMiedzy(pv, c.v) * kam.px * k < r + rp) {
          plama = c.plama.sila;
          ctx.save(); kolo(x, y, r); ctx.clip();
          const gr = ctx.createRadialGradient(pp[0], pp[1], ru, pp[0], pp[1], Math.max(ru + 0.5, rp));
          gr.addColorStop(0, `rgba(3,3,6,${0.9 * plama})`); gr.addColorStop(1, 'rgba(3,3,6,0)');
          ctx.fillStyle = gr; kolo(pp[0], pp[1], Math.max(ru + 0.5, rp)); ctx.fill(); ctx.restore();
        }
      }
      if (wKadrze(x, y) && (ciemno > 0.3 || c.faza > -0.8 || c.cien > 0)) {
        zbierz(x, y, `${planetaM ? 'p' : 'k'}:${dane.nazwa || ''}`, { cialo: { rodzaj: planetaM ? 'planeta' : 'ksiezyc', nazwa: dane.nazwa || '',
          opis: planetaM ? TYPY_PLANET[dane.typ]?.nazwa || '' : `księżyc planety ${c.od || ''}`, km: c.km, r: Math.max(r, 6),
          stan: c.cien > 0.01 ? `Zaćmienie: w cieniu planety ${c.od}${c.cien > 0.99 ? ', całkowite' : ''}` : plama ? `Cień: ${stan.miejsce || ''}`
            : `Oświetlone ${Math.round((1 + c.faza) * 50)}% tarczy` } });
      }
    }
    // Pełne zaćmienie: łuna zmierzchu wokół całego horyzontu.
    const luna = gladko(0.95, 1, zacmienie.ile) * (1 - nocne);
    if (luna > 0.01) {
      const y = kam.rzut([Math.sin(kam.azymut * Math.PI / 180), Math.cos(kam.azymut * Math.PI / 180), 0])[1], wysokosc = 13 * kam.px, g = ctx.createLinearGradient(0, y - wysokosc, 0, y);
      g.addColorStop(0, 'rgba(255,140,70,0)'); g.addColorStop(1, `rgba(255,150,80,${0.42 * luna})`);
      ctx.fillStyle = g; ctx.fillRect(0, y - wysokosc, w, wysokosc);
    }
  }

  // Przelatujące światła pojazdów nad pionowym miastem.
  function rysujRuchMiasta(t) {
    const los = losowe(hash(stan.miejsce || 'miasto'));
    for (let i = 0; i < 14; i++) {
      const y = h * (0.15 + los() * 0.6), v = (0.02 + los() * 0.05) * (los() < 0.5 ? 1 : -1), faza = los();
      const x = ((((t * v / 1000 + faza) % 1) + 1) % 1) * (w + 40) - 20;
      ctx.fillStyle = los() < 0.5 ? 'rgba(255, 230, 190, 0.85)' : 'rgba(255, 80, 90, 0.8)';
      ctx.fillRect(x, y, 3, 1.5);
    }
  }

  // Zegar lokalnej doby (godziny liczone w sposób ciągły: doba × 24 + godzina), jak katGodzinny w astro.js:
  // południe, gdy słońce jest najwyżej. Bez cyklu — zegar tabletu; wymuszona pora — stała godzina.
  function godzinaMiasta() {
    const sw = stan.swiatlo, cykl = sw?.cykl;
    if (stan.pora) return { dzien: 12, zmierzch: 19.6, noc: 22 }[stan.pora] ?? 22;
    if (cykl) return (cykl.faza_obrotu + 360 * (czasSwiataS() - cykl.epoka) / (cykl.doba_h * 3600) + (sw.dl || 0)) / 15 + 12;
    const d = terazData();
    return d.getTime() / 3600000 - d.getTimezoneOffset() / 60;
  }

  // Pionowe miasto (Nar Shaddaa) z obrazu: wypełnia ekran, a na nim zapalone okna według harmonogramu
  // (js/rdzen/okna_miasta.js). Warstwa okien zmienia się powoli, więc liczymy ją co pół sekundy.
  let oknaMiasta = null; // { plotno, czas }
  function rysujMiastoZObrazu(t) {
    const img = obrazGrafiki(OBRAZ_MIASTA.plik);
    if (!img) return false;
    // W hangarze portu miasto wypełnia otwór wrót (całe widać przez wrota), poza tym — cały ekran.
    const hangar = kadrHangaruPortu();
    const pole = hangar ? hangar.otwor : { x: 0, y: 0, w, h };
    const s = Math.max(pole.w / OBRAZ_MIASTA.szer, pole.h / OBRAZ_MIASTA.wys);
    const sz = OBRAZ_MIASTA.szer * s, wy = OBRAZ_MIASTA.wys * s, x0 = pole.x + (pole.w - sz) / 2, y0 = pole.y + (pole.h - wy) / 2;
    if (hangar) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); }
    ctx.drawImage(img, x0, y0, sz, wy);
    if (!oknaMiasta || Math.abs(t - oknaMiasta.czas) > 500) {
      const c = oknaMiasta?.plotno || Object.assign(document.createElement('canvas'), { width: OBRAZ_MIASTA.szer, height: OBRAZ_MIASTA.wys });
      const g = c.getContext('2d');
      g.clearRect(0, 0, c.width, c.height);
      rysujOknaMiasta(g, godzinaMiasta(), noc() ? 1 : zmierzch() ? 0.6 : 0);
      oknaMiasta = { plotno: c, czas: t };
    }
    ctx.drawImage(oknaMiasta.plotno, x0, y0, sz, wy);
    rysujRuchMiasta(t);
    rysujRame(stan.wnetrze);
    return true;
  }

  // Obraz wrót hangaru portowego na ekranie i jego otwór (px ekranu); null, gdy nie stoimy w hangarze na planecie
  // albo obraz się jeszcze nie wczytał (wtedy rysowane wrota).
  function kadrHangaruPortu() {
    if (stan.scena !== 'powierzchnia' || !HANGARY.includes(stan.wnetrze) || stan.kadlub === 'isd') return null;
    const img = obrazGrafiki(HANGAR_PORTU.plik);
    if (!img) return null;
    // W hangarze scena rysuje na kwadracie większym od ekranu (w = h = bok, przesunięty o kadrX, kadrY):
    // obraz wrót dopasowujemy do widocznego ekranu, nie do kwadratu.
    const s = Math.max(ekranW / HANGAR_PORTU.szer, ekranH / HANGAR_PORTU.wys);
    const x = -kadrX + (ekranW - HANGAR_PORTU.szer * s) / 2, y = -kadrYTeraz + (ekranH - HANGAR_PORTU.wys * s) / 2;
    const [a, b, c, d] = HANGAR_PORTU.otwor;
    return { img, x, y, w: HANGAR_PORTU.szer * s, h: HANGAR_PORTU.wys * s,
      otwor: { x: x + a * s, y: y + b * s, w: (c - a) * s, h: (d - b) * s } };
  }

  // Ruch śmigaczy nad miastem z silnika: sznury świateł wzdłuż ulic na różnych wysokościach. Budynki je zasłaniają
  // (głębia z krajobraz_gl.js), za dnia widać ciemne sylwetki, po zmroku światła: białe jadą ku nam, czerwone odjeżdżają.
  let trasySmigaczy = null; // { klucz, trasy }
  function rysujSmigacze(t, kam, kadr, obraz, ciemno, wejscie) {
    if (trasySmigaczy?.klucz !== obraz.klucz) {
      const los = losowe(hash(`smigacze|${obraz.klucz}`)), trasy = [], a = kam.azymut * Math.PI / 180, przod = [Math.sin(a), Math.cos(a)];
      for (let i = 0; i < 44; i++) {
        // Połowa tras w poprzek widoku, połowa wzdłuż; zawsze nad ulicą (krawędź oczka siatki miasta).
        const wPoprzek = i % 2 === 0, os = (Math.abs(przod[0]) > Math.abs(przod[1])) === wPoprzek ? 1 : 0, zasieg = wPoprzek ? 400 + 5200 * los() ** 1.5 : (los() - 0.5) * 3600;
        const znak = wPoprzek ? Math.sign(przod[1 - os]) || 1 : 1;
        trasy.push({ os, c: Math.round(znak * zasieg / obraz.ulica) * obraz.ulica + (los() - 0.5) * 14, z: Math.min(obraz.oko * 1.05, obraz.szczyt) * (0.22 + 0.72 * los()),
          v: (38 + 45 * los()) * (los() < 0.5 ? 1 : -1), odstep: 70 + 170 * los(), faza: los() * 1000, ziarno: Math.floor(los() * 1e6) });
      }
      trasySmigaczy = { klucz: obraz.klucz, trasy };
    }
    const M = kam.px * 180 / Math.PI, s = spokojnie ? 0 : t / 1000;
    ctx.save();
    for (const q of trasySmigaczy.trasy) {
      const ile = Math.floor(9000 / q.odstep), droga = ile * q.odstep;
      for (let i = 0; i < ile; i++) {
        const h1 = Math.imul(q.ziarno + i, 2654435761) >>> 0, luz = (h1 % 1000) / 1000;
        if (luz > 0.72) continue;                              // przerwy w sznurze
        const w = ((((i + luz) * q.odstep + q.faza + s * q.v) % droga) + droga) % droga - droga / 2;
        const v = q.os ? [q.c, w, q.z - obraz.oko + luz * 9] : [w, q.c, q.z - obraz.oko + luz * 9], d = Math.hypot(...v);
        if (d < 130) continue;
        const p = kam.rzut([v[0] / d, v[1] / d, v[2] / d]);
        if (!p || p[0] < kadr.x || p[0] > kadr.x + kadr.w || p[1] < kadr.y || p[1] > kadr.y + kadr.h) continue;
        if (obraz.glebia(p[0] - kadr.x, p[1] - kadr.y) < d) continue;
        const r = Math.max(0.9, 5.5 / d * M * p[2] * 0.5), a = wejscie * Math.exp(-d / 7000), kuNam = w * q.v < 0;
        if (ciemno < 0.75) { ctx.fillStyle = `rgba(38,40,46,${(0.75 * a * (1 - ciemno)).toFixed(3)})`; ctx.fillRect(p[0] - r, p[1] - r * 0.4, r * 2, r * 0.9); }
        // Światło z krótką smugą: droga śmigacza z ostatniej chwili.
        const o = w - q.v * 0.3, u = q.os ? [v[0], o, v[2]] : [o, v[1], v[2]], du = Math.hypot(...u), k = kam.rzut([u[0] / du, u[1] / du, u[2] / du]) || p;
        const j = a * (0.3 + 0.7 * ciemno), gr = Math.max(1.3, Math.min(4, r * 0.8)), kolor = kuNam ? '225,236,255' : '255,64,44';
        ctx.lineWidth = gr * 0.7; ctx.strokeStyle = `rgba(${kolor},${(j * 0.45).toFixed(3)})`;
        ctx.beginPath(); ctx.moveTo(k[0], k[1]); ctx.lineTo(p[0], p[1]); ctx.stroke();
        ctx.fillStyle = `rgba(${kolor},${j.toFixed(3)})`; ctx.fillRect(p[0] - gr / 2, p[1] - gr / 2, gr, gr);
      }
    }
    ctx.restore();
  }

  // Krajobraz liczony na karcie graficznej (js/rdzen/krajobraz_gl.js): teren, niebo i chmury w świetle tej chwili, a między
  // niebem a chmurami prawdziwe gwiazdy, słońce, planeta macierzysta i księżyce. false: karta nie daje rady (zwykły krajobraz).
  let krajobrazGl, terenOd = null; // terenOd: { klucz, od } — od kiedy widać teren (łagodne wejście)
  function rysujKrajobrazGl(t, typ) {
    const wm = Object.hasOwn(WIDOKI_MIEJSC, stan.widok_miejsca || '') && WIDOKI_MIEJSC[stan.widok_miejsca].silnik ? WIDOKI_MIEJSC[stan.widok_miejsca] : null;
    typ = wm?.typ ?? typ;
    if (!maKrajobraz(typ)) return false;
    if (krajobrazGl === undefined) { try { krajobrazGl = utworzKrajobraz(); } catch { krajobrazGl = null; } }
    if (!krajobrazGl) return false;
    const kadr = kadrWidoku();
    if (kadr.w < 20 || kadr.h < 20) return true;             // zwinięte tło: nic do pokazania
    const sw = stan.swiatlo, cykl = sw?.cykl, zCyklu = !!cykl && !stan.pora, ts = czasSwiataS(), RAD = Math.PI / 180;
    const ciala = zCyklu ? cialaNieba(cykl, sw.szer, sw.dl, ts) : null, zacmienie = ciala ? zacmienieTeraz(ciala) : { ile: 0 };
    const plan = wm?.plan?.() ?? null;
    const azymut = wm?.azymut ?? azymutMiejsca(), pas = wm?.niebo ?? 0.5, srodek = kadr.x + kadr.w / 2, horyzont = kadr.y + kadr.h * pas, px = Math.max(w, h) / POLE_WIDZENIA;
    const kam = kamera(azymut, srodek, horyzont, px);
    // Pora ustawiona ręcznie albo miejsce bez danych: umowne słońce po prawej stronie okna.
    const umowna = { dzien: 38, zmierzch: 2.5 }[poraTeraz()] ?? -25, ua = (azymut + 28) * RAD, uw = umowna * RAD;
    const dane = cykl?.gwiazdy?.length ? cykl.gwiazdy : [{ rgb: [255, 244, 225], rozmiar: 1, moc: 1 }];
    const slonca = ciala ? ciala.slonca.map((s) => ({ v: s.v, rgb: s.dane.rgb, moc: Math.max(0.0001, s.dane.moc || 0) }))
      : [{ v: [Math.sin(ua) * Math.cos(uw), Math.cos(ua) * Math.cos(uw), Math.sin(uw)], rgb: dane[0].rgb, moc: 1 }];
    const wys = Math.asin(Math.max(-1, Math.min(1, slonca[0].v[2]))) / RAD, nocne = gladko(0.833, 6, -wys);
    const sciemnienie = ciemnoscZacmienia(zacmienie.ile), ciemno = 1 - (1 - nocne) * (1 - sciemnienie);
    // Nocne światło: najjaśniejsze ciało nad horyzontem (faza × wielkość na niebie).
    let ksiezyc = null;
    for (const c of ciala?.bliskie || []) {
      const sila = Math.min(2.5, (c.r / 0.26) ** 1.2) * Math.max(0, (1 + c.faza) / 2) ** 1.6 * (1 - 0.97 * c.cien) * gladko(0, 0.12, c.v[2]);
      if (sila > (ksiezyc?.sila ?? 0.01)) ksiezyc = { v: c.v, sila };
    }
    // Pogoda: zachmurzenie zmienia się co kilka godzin świata, tak samo dla wszystkich na planecie.
    const godz = ts / 14400, los = (n) => hash(`pogoda|${stan.miejsce || ''}|${n}`) % 1000 / 1000, g0 = Math.floor(godz);
    const obraz = krajobrazGl.klatka({ typ, ziarno: hash(`planeta|${stan.miejsce || ''}`), ziarnoMiejsca: hash(wm?.ziarno ?? `miejsce|${stan.miejsce || ''}|${stan.opis || ''}`), oko: wm?.oko, szczyt: wm?.szczyt, plan,
      w: kadr.w, h: kadr.h, dpr, azymut, sx: kadr.w / 2, sy: kadr.h * pas, px, slonca, ksiezyc, zacmienie: sciemnienie,
      pogoda: los(g0) + (los(g0 + 1) - los(g0)) * gladko(0, 1, godz - g0), czasWiatru: spokojnie ? 0 : t / 1000 });
    if (!obraz) { krajobrazGl = null; return false; }
    const naklej = (img) => ctx.drawImage(img, kadr.x, kadr.y, kadr.w, kadr.h);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    if (obraz.niebo) naklej(obraz.niebo);
    ctx.save();
    ctx.beginPath(); ctx.rect(kadr.x, kadr.y, kadr.w, kadr.h); ctx.clip();
    if (ciala) {
      const wKadrze = (x, y) => x > kadr.x && x < kadr.x + kadr.w && y > kadr.y && y < Math.min(horyzont, kadr.y + kadr.h);
      if (ciemno > 0 && stan.niebo?.pc) rysujGwiazdyZiemi(t, kam, ciemno, kadr, wKadrze);
      rysujCialaZiemi(ciala, zacmienie, kam, ciemno, nocne, 7 * px, wKadrze);
    } else {
      const p = kam.rzut(slonca[0].v);
      if (p && umowna > 0) tarczaSloncaNaNiebie(dane[0], p[0], p[1], Math.max(2, 0.27 * px * p[2]), 7 * px, 1, true, umowna);
    }
    if (obraz.chmury) naklej(obraz.chmury);
    ctx.restore();
    if (obraz.teren) {
      if (terenOd?.klucz !== obraz.klucz) terenOd = { klucz: obraz.klucz, od: t };
      ctx.globalAlpha = Math.min(1, (t - terenOd.od) / 700); naklej(obraz.teren); ctx.globalAlpha = 1;
      if (obraz.glebia && plan) plan.rysuj({ ctx, t, kam: { ...kam, pasNieba: pas }, kadr, obraz, slonce: slonca[0].v, barwa: slonca[0].rgb.map((v) => v / 255), ciemno, wejscie: Math.min(1, (t - terenOd.od) / 700), spokojnie });
      else if (obraz.glebia) rysujSmigacze(t, kam, kadr, obraz, ciemno, Math.min(1, (t - terenOd.od) / 700));
      zaslonaNieba = maskaZaslony(`gl|${obraz.klucz}`, obraz.teren, kadr.x, kadr.y, kadr.w);
    }
    rysujRame(stan.wnetrze);
    return true;
  }

  function rysujPowierzchnie(t, dt) {
    zaslonaNieba = null;
    if (rysujWidokMiejsca(t)) return;
    const typ = POWIERZCHNIE[stan.planeta] ? stan.planeta : 'skalista';
    if (rysujKrajobrazGl(t, typ)) return;
    if (typ === 'pionowe_miasto' && rysujMiastoZObrazu(t)) return;
    const p = POWIERZCHNIE[typ], sw = stan.swiatlo;
    // Znane miejsce: prawdziwe niebo wzdłuż linii widoku tego okna. Bez danych o miejscu — umowne słońce i gwiazdy.
    const ciala = sw?.cykl && stan.niebo?.pc && !stan.pora ? cialaNieba(sw.cykl, sw.szer, sw.dl, czasSwiataS()) : null;
    const zacmienie = ciala ? zacmienieTeraz(ciala) : { ile: 0 }, sciemnienie = ciemnoscZacmienia(zacmienie.ile);
    const d = rysujNiebo(typ, ciala && !noc() ? sciemnienie * 0.8 : 0);
    if (ciala) {
      const wys = polozenieNaNiebie(sw.cykl, sw.szer, sw.dl, null, czasSwiataS()).wysokosc, nocne = gladko(0.833, 6, -wys);
      const ciemno = 1 - (1 - nocne) * (1 - sciemnienie), kadr = kadrWidoku(), horyzont = h * 0.58;
      const kam = kamera(azymutMiejsca(), kadr.x + kadr.w / 2, horyzont, Math.max(w, h) / POLE_WIDZENIA);
      const wKadrze = (x, y) => x > kadr.x && x < kadr.x + kadr.w && y > kadr.y && y < Math.min(horyzont, kadr.y + kadr.h);
      if (ciemno > 0) rysujGwiazdyZiemi(t, kam, ciemno, kadr, wKadrze);
      rysujCialaZiemi(ciala, zacmienie, kam, ciemno, nocne, Math.max(w, h) * 0.3, wKadrze);
    } else rysujMacierz();
    if (ciala) { /* niebo już narysowane */ } else if (d > 0.5) rysujGwiazdy(0.000004, dt, d - 0.3, 0.05);
    else {
      // słońce
      const sx = w * 0.78, sy = h * 0.2;
      const rgb = stan.swiatlo?.cykl?.gwiazdy?.[0]?.rgb;
      const kolorSlonca = rgb ? '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('') : p.slonce;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, h * 0.25);
      g.addColorStop(0, kolorSlonca); g.addColorStop(0.08, kolorSlonca + 'cc'); g.addColorStop(1, kolorSlonca + '00');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    rysujChmury(dt, typ, 0.012, d > 0.5 ? 0.25 : 0.7, 0.05, 0.45);
    przygotujKrajobraz();
    ctx.drawImage(krajobraz.plotno, 0, 0, w, h);
    if (sciemnienie > 0.01 && !noc()) {                        // zaćmienie: gaśnie także ziemia
      ctx.fillStyle = `rgba(4, 6, 12, ${(0.75 * sciemnienie).toFixed(3)})`; ctx.fillRect(0, h * 0.58, w, h * 0.42);
    }
    zaslonaNieba = ciala ? maskaZaslony(`teren|${krajobraz.klucz}`, krajobraz.plotno, 0, 0, w) : null;
    if (krajobraz.pionowe) rysujRuchMiasta(t);
    // migoczące światła miasta
    if (krajobraz.swiatla.length) {
      ctx.fillStyle = noc() ? 'rgba(255, 214, 140, 0.9)' : 'rgba(255, 240, 200, 0.35)';
      const krok = Math.floor(t / 900);
      krajobraz.swiatla.forEach(([x, y], i) => { if ((i * 7 + krok) % 23) ctx.fillRect(x, y, 2, 3); });
    }
    if (p.styl === 'bagno' || p.styl === 'chmury') {
      const g = ctx.createLinearGradient(0, h * 0.55, 0, h);
      g.addColorStop(0, 'rgba(220, 230, 210, 0)'); g.addColorStop(1, `rgba(220, 230, 210, ${noc() ? 0.08 : 0.3})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    rysujRame(stan.wnetrze);
  }

  // Okno budynku: rama złożona z części (rogi w proporcji, skrajny pas przedłużony pod paski ekranu),
  // liczona raz na rozmiar ekranu i położenie pasków.
  let ramaOkna = null; // { klucz, plotno }
  function rysujRameOkna() {
    const rama = ramaMiejsca(), img = obrazGrafiki(rama.plik), q = rama.gestosc ?? 1;
    if (!img || w < 2 || h < 2) return;
    const pole = poleRamy();
    const klucz = [rama.plik, w, h, dpr, pole.x, pole.y, pole.w, pole.h].join('|');
    if (ramaOkna?.klucz !== klucz) {
      const c = document.createElement('canvas');
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      const g = c.getContext('2d'), s = skalaRamy(pole.w, pole.h, rama), [l, gora, p, d] = rama.rogi, b = rama.brzeg;
      // Granice części: w obrazie i na ekranie (w całych pikselach, żeby między częściami nie było szpar).
      const wObrazie = (rozmiar, a, z) => [0, b, a, rozmiar - z, rozmiar - b, rozmiar].map((v) => v * q);
      const naEkranie = (od, dl, a, z, koniec) => [0, ...[od + b * s, od + a * s, od + dl - z * s, od + dl - b * s].map((v) => Math.round(v * dpr)), koniec];
      const zx = wObrazie(rama.szer, l, p), zy = wObrazie(rama.wys, gora, d);
      const nx = naEkranie(pole.x, pole.w, l, p, c.width), ny = naEkranie(pole.y, pole.h, gora, d, c.height);
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
        if (i === 2 && j === 2) continue; // sam otwór
        g.drawImage(img, zx[i], zy[j], zx[i + 1] - zx[i], zy[j + 1] - zy[j], nx[i], ny[j], nx[i + 1] - nx[i], ny[j + 1] - ny[j]);
      }
      ramaOkna = { klucz, plotno: c };
    }
    ctx.drawImage(ramaOkna.plotno, 0, 0, w, h);
  }

  // Rama okna (biuro, hotel…) na cały ekran albo wrota hangaru na kwadratowym wzorze. Na zewnątrz — bez ramy.
  function rysujRame(wnetrze) {
    if (zOknem()) { rysujRameOkna(); return; }
    if (!HANGARY.includes(wnetrze)) return;
    ctx.save();
    ctx.fillStyle = '#0a0e12';
    const port = kadrHangaruPortu();
    if (stan.kadlub === 'isd') {
      rysujHangarIsd();
    } else if (port) {
      // Hangar portu z obrazu: otwarte wrota, w otworze ledwo widoczne pole siłowe trzymające atmosferę.
      const o = port.otwor;
      ctx.fillStyle = 'rgba(120, 180, 255, 0.04)'; ctx.fillRect(o.x, o.y, o.w, o.h);
      ctx.drawImage(port.img, port.x, port.y, port.w, port.h);
    } else {
      // Wrota hangaru: cały środek to widok; strop z lampami u góry, posadzka z pasami u dołu.
      const gora = h * 0.32, podloga = h * 0.7;
      rysujWrota(0, gora, w, podloga);
      ctx.fillRect(0, 0, w, gora);
      ctx.fillStyle = '#1a2128'; ctx.fillRect(0, gora - 8, w, 8);
      ctx.fillStyle = '#14191e'; ctx.fillRect(0, podloga, w, h - podloga);
      for (let x = 0; x < w; x += 28) {
        ctx.fillStyle = (x / 28) % 2 < 1 ? '#c9a227' : '#14191e';
        ctx.fillRect(x, podloga, 14, 6);
      }
      for (let x = w * 0.04; x < w; x += Math.max(40, w * 0.08)) {
        ctx.fillStyle = '#2a3a44'; ctx.fillRect(x, gora - 6, 4, 6);
        const g = ctx.createRadialGradient(x + 2, gora, 0, x + 2, gora, 40);
        g.addColorStop(0, 'rgba(255,240,200,0.25)'); g.addColorStop(1, 'rgba(255,240,200,0)');
        ctx.fillStyle = g; ctx.fillRect(x - 40, gora, 84, 50);
      }
    }
    ctx.restore();
  }

  // Wrota hangaru: zamknięte w nadprzestrzeni (i przy wejściu w skok), poza nią otwarte (pole siłowe trzyma
  // atmosferę). Ruch płynny: ok. 3 s na pełne otwarcie albo zamknięcie.
  let otwarcieWrot = null, wrotaCzas = 0;
  function rysujWrota(x0, y0, x1, y1) {
    const cel = ['wejscie', 'nadswietlna'].includes(stan.scena) ? 0 : 1;
    const teraz = performance.now();
    if (otwarcieWrot === null) otwarcieWrot = cel;
    otwarcieWrot += Math.sign(cel - otwarcieWrot) * Math.min(Math.abs(cel - otwarcieWrot), (teraz - (wrotaCzas || teraz)) / 3000);
    wrotaCzas = teraz;
    const zamk = 1 - otwarcieWrot;
    if (zamk <= 0.001) {
      // otwarte: delikatna poświata pola siłowego
      ctx.fillStyle = 'rgba(120, 180, 255, 0.05)'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      return;
    }
    const polowa = (x1 - x0) / 2 * zamk;
    for (const [a, b] of [[x0, x0 + polowa], [x1 - polowa, x1]]) {
      ctx.fillStyle = '#2b3238'; ctx.fillRect(a, y0, b - a, y1 - y0);
      ctx.strokeStyle = '#3d474f'; ctx.lineWidth = 3;
      for (let y = y0 + (y1 - y0) / 6; y < y1; y += (y1 - y0) / 6) { ctx.beginPath(); ctx.moveTo(a, y); ctx.lineTo(b, y); ctx.stroke(); }
      ctx.fillStyle = '#c9a227';
      for (let y = y0 + 10; y < y1 - 10; y += 46) ctx.fillRect(a === x0 ? b - 12 : a + 4, y, 8, 22);
    }
    ctx.fillStyle = '#0a0d10'; ctx.fillRect(x0 + polowa - 2, y0, 4, y1 - y0); ctx.fillRect(x1 - polowa - 2, y0, 4, y1 - y0);
  }

  // Hangar ISD: otwór w brzuchu okrętu — widok w dół przez szyb startowy; dookoła pokład hangaru, w głębi
  // ściany szybu (poszycie burty), na dnie przestrzeń albo planeta pod okrętem. Wrota zamykają szyb.
  function rysujHangarIsd() {
    const X0 = w * 0.14, X1 = w * 0.86, Y0 = h * 0.28, Y1 = h * 0.8;   // krawędź otworu w pokładzie
    const d = Math.min(w, h) * 0.07;                                    // głębokość szybu w perspektywie
    const x0 = X0 + d, x1 = X1 - d, y0 = Y0 + d, y1 = Y1 - d;           // wylot szybu (na zewnątrz)
    // pokład hangaru dookoła otworu
    ctx.fillStyle = '#1b2126';
    ctx.fillRect(0, 0, w, Y0); ctx.fillRect(0, Y1, w, h - Y1); ctx.fillRect(0, Y0, X0, Y1 - Y0); ctx.fillRect(X1, Y0, w - X1, Y1 - Y0);
    for (let x = 0; x < w; x += 32) { ctx.fillStyle = (x / 32) % 2 < 1 ? '#c9a227' : '#1b2126'; ctx.fillRect(x, Y0 - 10, 16, 6); ctx.fillRect(x, Y1 + 4, 16, 6); }
    ctx.strokeStyle = '#2c353c'; ctx.lineWidth = 2;
    for (let y = 30; y < Y0 - 20; y += 60) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    // ściany szybu: poszycie burty, jaśniejsze od strony światła
    const sciana = (p, kolor) => { ctx.fillStyle = kolor; ctx.beginPath(); ctx.moveTo(...p[0]); for (const q of p.slice(1)) ctx.lineTo(...q); ctx.closePath(); ctx.fill(); };
    sciana([[X0, Y0], [X1, Y0], [x1, y0], [x0, y0]], '#3a434a');
    sciana([[X0, Y1], [X1, Y1], [x1, y1], [x0, y1]], '#262d33');
    sciana([[X0, Y0], [x0, y0], [x0, y1], [X0, Y1]], '#313940');
    sciana([[X1, Y0], [x1, y0], [x1, y1], [X1, Y1]], '#2c343a');
    ctx.strokeStyle = 'rgba(10, 13, 16, 0.7)'; ctx.lineWidth = 2;
    for (let i = 1; i < 6; i++) {
      const f = i / 6;
      ctx.beginPath(); ctx.moveTo(X0 + (X1 - X0) * f, Y0); ctx.lineTo(x0 + (x1 - x0) * f, y0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X0 + (X1 - X0) * f, Y1); ctx.lineTo(x0 + (x1 - x0) * f, y1); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(150, 165, 175, 0.35)'; ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    // lampy na krawędzi szybu
    for (let x = X0 + 30; x < X1 - 20; x += Math.max(60, w * 0.08)) {
      const g = ctx.createRadialGradient(x, Y0, 0, x, Y0, 50);
      g.addColorStop(0, 'rgba(255,240,200,0.3)'); g.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = g; ctx.fillRect(x - 50, Y0 - 10, 100, 60);
    }
    rysujWrota(x0, y0, x1, y1);
  }

  // Wznoszenie: chmury pędzą w dół (lecimy w górę), niebo ciemnieje, potem gwiazdy i planeta pod nami.
  function rysujStart(dt) {
    const typ = POWIERZCHNIE[stan.planeta] ? stan.planeta : 'skalista';
    const t = Date.now() - stan.zmienionoLokalnie;
    const f = t / CZAS_STARTU;
    rysujNiebo(typ, 0.25 + 0.75 * gladko(0.55, 1.25, f));
    const gwiazdy = gladko(0.9, 1.4, f);
    if (gwiazdy > 0) rysujGwiazdy(0.00001, dt, gwiazdy, 0.05);
    const alfaChmur = 1 - gladko(0.85, 1.2, f);
    if (alfaChmur > 0) {
      // Chmury w kolorze atmosfery: jaśniejsze szczyty, ciemniejszy spód, prześwity nieba między nimi.
      const atm = (TYPY_PLANET[typ] || TYPY_PLANET.skalista).atmosfera;
      const jasna = mieszaj(atm, '#ffffff', 0.45), ciemna = mieszaj(atm, '#202838', 0.35);
      if (!chmury.length || chmury[0].pion === undefined) {
        chmury = Array.from({ length: 34 }, () => ({ x: Math.random() * w, y: Math.random() * h * 1.4 - h * 0.2, r: 70 + Math.random() * 190, s: 0.5 + Math.random(), pion: true }));
      }
      const szybkosc = 0.32 * (1 - gladko(0.7, 1.2, f) * 0.8);
      ctx.save();
      ctx.globalAlpha = alfaChmur;
      for (const c of chmury) {
        c.y += c.s * szybkosc * dt;
        if (c.y - c.r > h) { c.y = -c.r * 1.2; c.x = Math.random() * w; }
        // cień spodu
        let g = ctx.createRadialGradient(c.x, c.y + c.r * 0.25, 0, c.x, c.y + c.r * 0.25, c.r * 1.1);
        g.addColorStop(0, ciemna.replace('rgb', 'rgba').replace(')', ',0.55)'));
        g.addColorStop(1, ciemna.replace('rgb', 'rgba').replace(')', ',0)'));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(c.x, c.y + c.r * 0.25, c.r * 1.7, c.r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
        // jasna bryła
        g = ctx.createRadialGradient(c.x - c.r * 0.2, c.y - c.r * 0.15, 0, c.x, c.y, c.r);
        g.addColorStop(0, jasna.replace('rgb', 'rgba').replace(')', ',0.95)'));
        g.addColorStop(0.55, jasna.replace('rgb', 'rgba').replace(')', ',0.7)'));
        g.addColorStop(1, jasna.replace('rgb', 'rgba').replace(')', ',0)'));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(c.x, c.y, c.r * 1.6, c.r * 0.9, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    // Planety nie widać: przy wznoszeniu jest za rufą. Zostaje czarne niebo i gwiazdy.
  }

  // ---------- pętla ----------

  let poprzednio = performance.now();
  function rysuj(teraz) {
    klatka = requestAnimationFrame(rysuj);
    const dt = Math.min(50, teraz - poprzednio);
    poprzednio = teraz;
    const t = teraz - start; // czas od wejścia w bieżącą scenę
    const ruch = spokojnie ? 0.15 : 1;
    // Scena z ramą: rysujemy na kwadratowym wzorze o boku dłuższego wymiaru ekranu, wyśrodkowanym —
    // ekran pokazuje jego środek. Bez ramy: cały ekran.
    // Prom w hangarze okrętu: kosmos przez wrota hangaru (wnetrze „hangar” poza powierzchnią).
    // Grafika miejsca przypisana przez MG: postać stoi przy ścianie pomieszczenia i patrzy na nią (albo w okno).
    // Pełna ściana — tylko grafika; ściana z oknem (plik „…-okno…”, przezroczysty otwór) — za nią prawdziwa scena.
    const obraz = stan.grafika ? obrazGrafiki(stan.grafika) : null;
    if (obraz && !/-okno/.test(stan.grafika)) {
      w = ekranW; h = ekranH; kadrX = 0; kadrYTeraz = 0;
      narysowane = zbierane; zbierane = [];
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      rysujGrafike(obraz, t);
      return;
    }
    if (obraz) {
      const zapis = [stan.okno, stan.wnetrze];
      stan.okno = ''; stan.wnetrze = '';
      try { rysujSwiat(t, dt, ruch); } finally { [stan.okno, stan.wnetrze] = zapis; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      rysujGrafike(obraz, t, true);
      return;
    }
    rysujSwiat(t, dt, ruch);
  }

  function rysujSwiat(t, dt, ruch) {
    const zHangaru = !stan.okno && stan.scena !== 'powierzchnia' && stan.scena !== 'start' && HANGARY.includes(stan.wnetrze);
    const zRama = OKNA_Z_RAMA.includes(stan.okno) || zHangaru
      || (stan.scena === 'powierzchnia' && HANGARY.includes(stan.wnetrze));
    const bok = zRama ? Math.max(ekranW, ekranH) : 0;
    w = zRama ? bok : ekranW; h = zRama ? bok : ekranH;
    kadrX = zRama ? (ekranW - bok) / 2 : 0;
    const kadrY = zRama ? (ekranH - bok) / 2 : 0;
    kadrYTeraz = kadrY;
    narysowane = zbierane; zbierane = [];
    ctx.setTransform(dpr, 0, 0, dpr, kadrX * dpr, kadrY * dpr);

    // Pomieszczenie okrętu bez okien: tylko wnętrze (przestrzeń i skok niewidoczne).
    if (stan.okno === 'brak' && stan.scena !== 'powierzchnia' && stan.scena !== 'start') { rysujWnetrze(t); return; }
    const zBoku = stan.okno === 'iluminator';

    switch (stan.scena) {
      case 'wejscie': {
        // 0–70%: gwiazdy przyspieszają i rozciągają się; 70–80%: błysk; potem tunel.
        const f = t / CZAS_WEJSCIA;
        if (f < 0.72) {
          tlo();
          const k = f / 0.72;
          if (stan.widok) {
            // Widok sprzed skoku gaśnie płynnie: niebo i planeta szybciej, słońce z łuną odrobinę wolniej,
            // wszystko znika, zanim smugi zgęstnieją.
            const zanik = Math.max(0, 1 - k * 1.6), zanikSlonca = Math.max(0, 1 - k * 1.3);
            ctx.save();
            ctx.globalAlpha = zanik;
            if (zanik > 0) { rysujPanorame(t, false); rysujSasiednieGwiazdy(); }
            ctx.globalAlpha = zanikSlonca;
            if (zanikSlonca > 0) { rysujBliskieGwiazdy(); rysujSlonce(); }
            ctx.restore();
            if (zanik > 0 && !stan.widok.bez_planety) rysujPlanete(t, zanik);
          }
          if (zBoku) rysujGwiazdyBok((0.000002 + Math.pow(k, 3) * 0.004) * ruch, dt, 1, 0.1 + k * 2);
          else rysujGwiazdy((0.00004 + Math.pow(k, 3) * 0.004) * ruch, dt, 1, 0.2 + k * 1.5);
        } else if (f < 1) {
          if (zBoku) rysujTunelBok(t, dt, (f - 0.72) / 0.28); else rysujTunel(t, dt, (f - 0.72) / 0.28);
          blysk(1 - (f - 0.72) / 0.28);
        } else if (zBoku) {
          rysujTunelBok(t, dt);
        } else {
          rysujTunel(t, dt);
        }
        break;
      }
      case 'nadswietlna':
        if (zBoku) rysujTunelBok(t, dt * ruch); else rysujTunel(t, dt * ruch);
        break;
      case 'wyjscie': {
        // 0–15%: błysk ze smug; 15–60%: smugi zwalniają; potem pojawia się planeta.
        const f = t / CZAS_WYJSCIA;
        tlo();
        const k = Math.min(1, f / 0.6);
        if (zBoku) rysujGwiazdyBok((0.004 * Math.pow(1 - k, 2.2) + 0.000002) * ruch, dt, 1, 2 * (1 - k) + 0.05);
        else rysujGwiazdy((0.004 * Math.pow(1 - k, 2.2) + 0.00003) * ruch, dt, 1, 1.6 * (1 - k) + 0.05);
        if (f > 0.45) {
          // Słońce i gwiazdy sąsiednich układów wyłaniają się razem z planetą, gdy smugi gasną.
          ctx.save(); ctx.globalAlpha = Math.min(1, (f - 0.45) / 0.55);
          rysujSasiednieGwiazdy(); rysujBliskieGwiazdy(); rysujSlonce();
          ctx.restore();
        }
        if (f > 0.45 && !stan.widok?.bez_planety) rysujPlanete(t, Math.min(1, (f - 0.45) / 0.55));
        blysk(f < 0.15 ? 1 - f / 0.15 : 0);
        break;
      }
      case 'orbita':
        if (!rysujPanorame(t)) { tlo(); rysujGwiazdy(0.000012 * ruch, dt, 0.9, 0.05); }
        rysujSasiednieGwiazdy();
        rysujBliskieGwiazdy();
        rysujSlonce();
        rysujMacierzZOkretu(true);
        rysujKsiezyce();
        rysujPierscien(t, 'tyl');
        rysujPlanete(t, 1);
        rysujPierscien(t, 'przod');
        rysujMacierzZOkretu(false);
        break;
      case 'powierzchnia':
        rysujPowierzchnie(t, dt * ruch);
        break;
      case 'start':
        rysujStart(dt * ruch);
        break;
      default:
        if (!rysujPanorame(t)) { tlo(); rysujGwiazdy(0.00003 * ruch, dt, 1, 0.05); }
        rysujSasiednieGwiazdy();
        rysujBliskieGwiazdy();
    }
    if (zHangaru) rysujRame(stan.wnetrze);
    if (OKNA_Z_RAMA.includes(stan.okno)) {
      const uklad = ukladRamyIsd();
      const klucz = [stan.okno, w, h, dpr, ...(uklad ? [uklad.s, uklad.x, uklad.y] : [])].join('|');
      if (oknoIsd?.klucz !== klucz) oknoIsd = { klucz, plotno: uklad ? rysujRameIsd(uklad) : rysujOknoIsd(w, h, dpr, stan.okno) };
      ctx.drawImage(oknoIsd.plotno, 0, 0, w, h);
    }
  }

  const obserwator = new ResizeObserver(() => rozmiar());
  obserwator.observe(canvas);
  rozmiar();
  noweGwiazdy();

  return {
    // Nowy stan z serwera. Animacje przejść grają tylko, jeśli zmiana jest świeża;
    // tablet włączony później od razu pokazuje stan końcowy.
    // `przesuniecie` = zegar serwera − zegar tabletu (ms), żeby liczyć czas od zmiany jak serwer.
    ustaw(nowy) {
      const zmiana = nowy.scena !== stan.scena || nowy.planeta !== stan.planeta || nowy.odleglosc !== stan.odleglosc
        || nowy.zmieniono !== stan.zmieniono || nowy.wnetrze !== stan.wnetrze || nowy.miejsce !== stan.miejsce;
      if (!zmiana) {
        // Ten sam stan, nowy widok z mostka (np. trwa manewr) albo światło: bez restartu animacji.
        stan.widok = nowy.widok; stan.swiatlo = nowy.swiatlo; stan.niebo = nowy.niebo; stan.okno = nowy.okno; stan.burta = nowy.burta; stan.opis = nowy.opis;
        stan.przesuniecie = nowy.przesuniecie; stan.grafika = nowy.grafika; stan.kadlub = nowy.kadlub;
        stan.widok_miejsca = nowy.widok_miejsca;
        return;
      }
      const zmienionoLokalnie = (nowy.zmieniono || 0) - (nowy.przesuniecie || 0);
      const swieza = Date.now() - zmienionoLokalnie < 15000;
      stan = { ...nowy, zmienionoLokalnie };
      chmury = [];
      krajobraz = null;
      if (stan.scena === 'wejscie' && !swieza) stan.scena = 'nadswietlna';
      if (stan.scena === 'wyjscie' && !swieza) stan.scena = 'orbita';
      planeta = null;
      start = performance.now();
    },
    slonceWidoczne,
    // Dane lotu okrętu w tej chwili (kafelki pulpitu, js/rdzen/kafle_lotu.js) albo null, gdy nie leci w normalnej przestrzeni:
    // v km/s · k km od słońca układu · pc — miejsce na mapie galaktyki (lot między układami) · kurs od północy · wysokosc km ·
    // nachylenie: kąt dziobu nad horyzontem planety (90 — prosto od niej, 0 — równolegle do powierzchni, −90 — prosto w nią).
    lot() {
      const t = (terazMs() + (stan.przesuniecie || 0)) / 1000, v = widokTeraz();
      if (!v || v.na_ladowisku || !['orbita', 'kosmos', 'wyjscie'].includes(stan.scena)) return null;
      const kurs = kursDziobu(v, t), RAD = Math.PI / 180, l = v.podswietlny;
      const w = { v: predkoscLotu(v, t), kurs: Number.isFinite(kurs) ? (((90 - kurs) % 360) + 360) % 360 : null, k: null, pc: null, nachylenie: null, wysokosc: null };
      if (l && !l.k0 && t >= l.od && t < l.do) {
        const f = postepKordonu((t - l.od) / Math.max(1, l.do - l.od), l.kordon);
        w.pc = [l.x0 + (l.x1 - l.x0) * f, l.y0 + (l.y1 - l.y0) * f];
      }
      if (v.cykl && !v.bez_planety) {
        const sr = Number(v.cykl.srednica_km) || SREDNICA_DOMYSLNA_KM;
        w.wysokosc = wysokoscOrbity(sr);
        if (v.orbita != null) {
          if (w.kurs != null) w.nachylenie = 90 - Math.abs(norm180(kurs - v.orbita));
          if (!w.pc && !v.slonce) {
            const [px, py] = polozenieCiala(v.cykl, t), r = sr / 2 + w.wysokosc;
            w.k = [px + r * Math.cos(v.orbita * RAD), py + r * Math.sin(v.orbita * RAD)];
          }
        }
      }
      if (!w.pc && v.slonce?.km > 1) w.k = [-v.slonce.km * Math.cos(v.slonce.kat * RAD), -v.slonce.km * Math.sin(v.slonce.kat * RAD)];
      return w;
    },
    // Części ekranu zasłonięte paskiem stanu, dokiem i wcięciami telefonu (px): okno środkuje się w reszcie.
    ustawMarginesy(m) { marginesy = m; },
    // Gwiazda najbliżej punktu ekranu (px względem płótna), niezasłonięta ramą okna; albo null.
    // Gwiazdy układów łapią się z 16 px, drobne gwiazdy tła z 7 px (inaczej każdy klik trafiałby w tło).
    gwiazdaPod(px, py) {
      let naj = null, min = 1;
      for (const s of narysowane) {
        // Ciała (słońce, planeta, księżyc) łapią się w całej tarczy (+6 px), gwiazdy układów z 16 px, tła z 7 px.
        const d = Math.hypot(s.x - px, s.y - py) / (s.cialo ? s.cialo.r + 6 : s.g ? 16 : 7);
        if (d < min) { min = d; naj = s; }
      }
      if (naj && stan.scena === 'powierzchnia' && zaslonaNieba?.(naj.x - kadrX, naj.y - kadrYTeraz)) return null;   // za budynkiem albo wzgórzem
      if (naj && oknoIsd && OKNA_Z_RAMA.includes(stan.okno)) {
        // Rama okna: nieprzezroczysty piksel poszycia w tym miejscu → gwiazda zasłonięta.
        try {
          const a = oknoIsd.plotno.getContext('2d').getImageData(Math.round((naj.x - kadrX) * dpr), Math.round((naj.y - kadrYTeraz) * dpr), 1, 1).data[3];
          if (a > 128) return null;
        } catch { /* bez sprawdzenia */ }
      }
      return naj;
    },
    // Ciało albo gwiazda o tym kluczu w ostatniej klatce (aktualne położenie i odległość) albo null.
    punkt(klucz) { return narysowane.find((s) => s.klucz === klucz) || null; },
    zaznacz(klucz) { zaznaczona = klucz; },
    // Miniatura bieżącego widoku (z oknem mostka) jako JPEG, najwyżej 480 px szerokości.
    zdjecie() {
      const szer = Math.min(480, canvas.width);
      const c = document.createElement('canvas');
      c.width = szer; c.height = Math.round(canvas.height * szer / canvas.width);
      c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.72);
    },
    start() {
      if (klatka) return;
      poprzednio = performance.now();
      klatka = requestAnimationFrame(rysuj);
    },
    stop() {
      if (klatka) cancelAnimationFrame(klatka);
      klatka = null;
    },
  };
}
