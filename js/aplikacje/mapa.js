// Mapa galaktyki: planety, regiony i szlaki nadprzestrzenne. Pokazuje, gdzie jest postać,
// dokąd leci i gdzie stoją statki jej firm. Dane astronawigacyjne są pobierane z SQL
// przez API i buforowane przez service worker do pracy bez zasięgu.

import { h, wyczysc, czasGry, dwaKroki, pasekLadowania, ladowaniePelne, terazMs, terazS, terazData, zegarSwiata, ROZNICA_ZEGARA } from '../rdzen/narzedzia.js';
import { stanUkladu, stronaOrbity, wysokoscSlonca } from '../rdzen/astro.js';
import { panelZgod } from '../rdzen/wskazniki.js';
import { api, odstep } from '../rdzen/api.js';
import { rysujPowierzchnieGwiazdy } from '../rdzen/powierzchnie_gwiazd.js';
import { profilPlanety, tarczaPlanety } from '../rdzen/powierzchnie_planet.js';
import { rysujGwiazdyTla } from '../rdzen/gwiazdy_tla.js';
import { promienOrbity, promienWariantu, recznyStan, lagodz } from '../rdzen/orbity.js';
import { symulujAutopilota, celAutopilota } from '../rdzen/autopilot.js';
import { postepKordonu } from '../rdzen/kordon.js';
import * as Nav from '../rdzen/nawigacja.js';  // rdzeń nawigacji w układzie (to samo co api/nawigacja.php)
import '../rdzen/planety/lot_nad.js';      // ustawia globalThis.LotNad
import { utworzTTD } from './mapa_ttd.js';
import { KOMRK } from './sylwetka_komrk.js';
import { cenaJednostki, iloscTowaru } from '../rdzen/jednostki_towarow.js';
import { utworzNapisy } from '../rdzen/napisy_mapy.js';

const KOLOR_WYKRYCIA = '#ffb347'; // wykrycia radarowe skoków
const RAD = Math.PI / 180;
// Kolor jednostki z punktu widzenia gracza: sojusznik / wróg / neutralny (serwer: mapa_strony()).
const KOLORY_STRON = { sojusznik: '#3ddc84', wrog: '#ff5a4f', neutralny: '#9aa4ad' };
const kolorObiektu = (o) => {
  const k = o?.bitwa?.kolor || KOLORY_STRON[o?.strona] || o?.kolor;
  return /^#[0-9a-f]{6}$/i.test(k || '') ? k : '#00ff66';
};
const teraz = () => terazS();

// Rzeczywista skala: km na parsek i jednostkę astronomiczną, promienie gwiazd według typu (km),
// największe zbliżenie (px na pc) — okręt długości ok. 1,6 km na cały ekran.
const KM_NA_PC = 30856775814913.7;
const KM_NA_AU = 149597870.7;
const PROMIEN_GWIAZDY_KM = { O: 6960000, B: 3480000, A: 1250000, F: 905000, G: 696000, K: 557000, M: 278000, WD: 8400, RG: 69600000 };
const ZOOM_MAKS = 1e16; // ISD (1,6 km) ok. 500 px
// Mieszanie logarytmiczne: schemat (f = 0) → rzeczywista wielkość (f = 1), bez przeskoków.
const mieszajLog = (a, b, f) => (f <= 0 ? a : f >= 1 ? b : Math.exp(Math.log(Math.max(a, 1e-6)) * (1 - f) + Math.log(Math.max(b, 1e-6)) * f));

// Lot ręczny z mostka: wzory w js/rdzen/orbity.js (recznyStan), wspólne z oknem mostka.
export const recznyTeraz = (o, t = teraz()) => {
  const s = recznyStan(o.reczny, t);
  if (Math.abs(t - teraz()) > 0.05) return s;
  // bieżąca chwila: nowy odczyt serwera przechodzi łagodnie (bez przeskoku znacznika)
  return { ...s, kurs: lagodz(`mapa|${o.id}`, o.reczny, s.kurs, { kat: true, maks: 25 }),
    k: s.k && s.k.map((q, i) => lagodz(`mapa|${o.id}|${i}`, o.reczny, q, { maks: 3e5 })) };
};

// Kurs jednostki teraz (stopnie, układ mapy: 0° = wschód, 90° = północ), z trwającym manewrem.
export function kursTeraz(o, t = teraz()) {
  if (o?.reczny) return recznyTeraz(o, t).kurs;
  if (o?.lot_nad?.kurs) return globalThis.LotNad.stan(o.lot_nad, t).kurs;
  const m = o?.manewr;
  if (m && t < m.do) {
    const p = Math.max(0, Math.min(1, (t - m.od) / Math.max(1, m.do - m.od)));
    const r = ((m.cel - m.start + 540) % 360) - 180;
    return (m.start + r * p + 360) % 360;
  }
  if (m) return m.cel;
  return o?.kurs ?? 90;
}

// Miejsce na orbicie (°): zapisane albo — bez zapisu — po stronie przeciwnej do dziobu (dziób ku planecie).
const miejsceNaOrbicie = (o, t = teraz()) => (o?.lot_nad ? globalThis.LotNad.stan(o.lot_nad, t).orbita : o?.orbita) ?? (kursTeraz(o, t) + 180) % 360;

// Jednostka jest w nadprzestrzeni dopiero po manewrze (wejście w skok).
const wNadprzestrzeni = (o, t = teraz()) => !!o?.lot && t >= (o.lot.wejscie || 0);

// Sylwetka Kom'rka z góry (js/aplikacje/sylwetka_komrk.js), obrócona według kursu.
function sylwetkaKomrk(g, x, y, kurs, r = 10) {
  const a = -kurs * RAD, c = Math.cos(a), s = Math.sin(a);
  KOMRK.forEach(([px, py], i) => {
    const X = x + (px * c - py * s) * r, Y = y + (px * s + py * c) * r;
    if (i) g.lineTo(X, Y); else g.moveTo(X, Y);
  });
  g.closePath();
}

// Sylwetki okrętów z góry przy dużym zbliżeniu (dziób = +x, współrzędne w połówkach długości).
const SYLWETKI = {
  isd: [[1, 0], [-0.9, 0.6], [-1, 0.52], [-1, 0.16], [-0.86, 0.12], [-0.86, -0.12], [-1, -0.16], [-1, -0.52], [-0.9, -0.6]],
  arquitens: [[1, 0], [0.5, 0.17], [-0.15, 0.2], [-0.3, 0.46], [-0.58, 0.46], [-0.68, 0.22], [-1, 0.17], [-1, -0.17], [-0.68, -0.22],
    [-0.58, -0.46], [-0.3, -0.46], [-0.15, -0.2], [0.5, -0.17]],
  lambda: [[1, 0.1], [0.25, 0.14], [-0.25, 0.95], [-0.5, 0.95], [-0.42, 0.14], [-1, 0.1], [-1, -0.1], [-0.42, -0.14], [-0.5, -0.95],
    [-0.25, -0.95], [0.25, -0.14], [1, -0.1]],
  gozanti: [[1, 0.12], [0.7, 0.3], [0.3, 0.34], [0.2, 0.5], [-0.5, 0.5], [-0.6, 0.32], [-1, 0.24], [-1, -0.24], [-0.6, -0.32],
    [-0.5, -0.5], [0.2, -0.5], [0.3, -0.34], [0.7, -0.3], [1, -0.12]],
  // YT-1300: okrągły kadłub, dwa kły z przodu, kokpit po prawej burcie
  sokol: [[1, 0.24], [0.62, 0.24], [0.5, 0.62], [0.1, 0.78], [-0.3, 0.8], [-0.7, 0.62], [-0.95, 0.3], [-1, 0], [-0.95, -0.3],
    [-0.7, -0.62], [-0.3, -0.8], [0.05, -0.8], [0.3, -0.98], [0.5, -0.98], [0.5, -0.82], [0.62, -0.24], [1, -0.24], [1, -0.04],
    [0.5, -0.04], [0.5, 0.04], [1, 0.04]],
  komrk: KOMRK,
  prom: [[1, 0], [0.4, 0.3], [-1, 0.35], [-1, -0.35], [0.4, -0.3]],
};
// Długość okrętu (m), gdy baza jej nie podaje.
const DLUGOSCI_KLAS = { isd: 1600, arquitens: 325, lambda: 20, gozanti: 64, sokol: 35, komrk: 63, prom: 40 };
function rodzajSylwetki(o) {
  const t = `${o.klasa || ''} ${o.nazwa || ''}`.toLowerCase();
  if (/isd|imperial|star destroyer|niszczyciel/.test(t)) return 'isd';
  if (/arquitens/.test(t)) return 'arquitens';
  if (/lambda/.test(t)) return 'lambda';
  if (/gozanti/.test(t)) return 'gozanti';
  if (/yt-1300|sok[oó]ł|millennium|falcon/.test(t)) return 'sokol';
  if (/kom.?rk/.test(t) || o.znacznik === 'komrk') return 'komrk';
  return 'prom';
}
const dlugoscOkretu = (o) => o?.dlugosc_m || DLUGOSCI_KLAS[rodzajSylwetki(o)] || 100;

// Szyk floty (mapa_floty.szyk, migracja 065): miejsce i-tej jednostki względem prowadzącej w km — [do przodu, w prawo].
// obronny: pierścienie co odstęp (6, 12, 18… miejsc, co drugi przesunięty o pół kroku); eskortowy: klin za prowadzącą;
// linia: szereg w poprzek kursu.
function miejsceWSzyku(rodzaj, i, d) {
  if (i <= 0) return [0, 0];
  const n = Math.ceil(i / 2), bok = i % 2 ? 1 : -1;
  if (rodzaj === 'eskortowy') return [-n * d, bok * n * d];
  if (rodzaj === 'linia') return [0, bok * n * d];
  let k = 1, j = i - 1;
  while (j >= 6 * k) { j -= 6 * k; k++; }
  const a = ((360 / (6 * k)) * (j + (k % 2 ? 0 : 0.5))) * Math.PI / 180;
  return [Math.cos(a) * k * d, Math.sin(a) * k * d];
}
const odstepSzyku = (o) => Number(o?.flota?.odstep_km) || 8;
// Przesunięcie jednostki w szyku (km, osie mapy: x wschód, y północ) i prowadząca; członkowie — jednostki floty w tym
// samym miejscu. Kierunek szyku = kurs prowadzącej (pierwszej według kolejności floty).
function przesuniecieWSzyku(o, czlonkowie) {
  const lista = [...czlonkowie].sort((a, b) => (a.flota?.kolejnosc ?? 0) - (b.flota?.kolejnosc ?? 0) || a.id - b.id);
  const i = Math.max(0, lista.findIndex((x) => x.id === o.id));
  const [f, r] = miejsceWSzyku(o.flota?.szyk, i, odstepSzyku(o));
  const a = kursTeraz(lista[0]) * Math.PI / 180;
  return { prowadzaca: lista[0], km: [f * Math.cos(a) + r * Math.sin(a), f * Math.sin(a) - r * Math.cos(a)] };
}
function sylwetkaOkretu(g, o, x, y, kurs, r) {
  const a = -kurs * RAD, c = Math.cos(a), s = Math.sin(a);
  SYLWETKI[rodzajSylwetki(o)].forEach(([px, py], i) => {
    const X = x + (px * c - py * s) * r, Y = y + (px * s + py * c) * r;
    if (i) g.lineTo(X, Y); else g.moveTo(X, Y);
  });
  g.closePath();
}

// Strzałka (dziób w kierunku kursu); ekran ma oś y w dół, stąd minus przy kącie.
function strzalka(g, x, y, kurs, r = 8) {
  const a = -kurs * RAD;
  g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  g.lineTo(x + Math.cos(a + 2.45) * r * 0.85, y + Math.sin(a + 2.45) * r * 0.85);
  g.lineTo(x + Math.cos(a + Math.PI) * r * 0.3, y + Math.sin(a + Math.PI) * r * 0.3);
  g.lineTo(x + Math.cos(a - 2.45) * r * 0.85, y + Math.sin(a - 2.45) * r * 0.85);
  g.closePath();
}

// Planety ze stocznią naprawczą (klucz jak w norm(); serwer: STOCZNIE w api/floty.php).
const STOCZNIE_MAPY = ['kuat'];

const REGIONY = ['Głębokie Jądro', 'Światy Jądra', 'Kolonie', 'Wewnętrzne Rubieże', 'Obszar Ekspansji',
  'Środkowe Rubieże', 'Zewnętrzne Rubieże', 'Przestrzeń Huttów', 'Nieznane Regiony', 'Dzika Przestrzeń'];

// Nazwy do porównań: bez wielkości liter, ogonków, spacji i znaków przestankowych.
export const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/gi, 'l')
  .toLowerCase().replace(/[^a-z0-9]/g, '');

const liczba = (n, miejsca = 0) => Number(n).toLocaleString('pl-PL', { maximumFractionDigits: miejsca });

// ---------- dane (wczytane raz na uruchomienie systemu) ----------

// Dane mapy zależą od uprawnień konta (planety zastrzeżone) — pamięć modułu tylko dla tego samego konta.
// Wcześniej po zmianie konta na tym samym tablecie (bez przeładowania) mapa pokazywała planety poprzedniego.
let dane = null, daneKonta = null;
async function wczytajDane(konto = '') {
  if (dane && daneKonta === konto) return dane;
  dane = null;
  const { planety: surowePlanety, szlaki: suroweSzlaki } = await api('mapa_dane', undefined, konto === 'publiczny' ? { publiczny: '1' } : {});
  // [nazwa, region, x, y, grawitacja, słońca, księżyce, doba, rok, średnica, typ ciała]. Kolumny DECIMAL przychodzą
  // z bazy jako tekst — zamiana na liczby (inaczej „+” skleja tekst i kamera dostaje NaN).
  const planety = surowePlanety.map(([nazwa, r, x, y, g, slonca, ksiezyce, doba, rok, srednica, typCiala]) => ({
    nazwa, region: REGIONY[r] || '', x: +x, y: +y, g: +g, slonca: +slonca, ksiezyce: +ksiezyce, doba: +doba, rok: +rok,
    srednica: +srednica, typCiala: typCiala || 'planeta', klucz: norm(nazwa),
  }));
  const szlaki = suroweSzlaki.map((s) => {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of s.p) {
      for (let i = 0; i < p.length; i += 2) {
        minX = Math.min(minX, p[i]); maxX = Math.max(maxX, p[i]);
        minY = Math.min(minY, p[i + 1]); maxY = Math.max(maxY, p[i + 1]);
      }
    }
    return { nazwa: s.n || 'Szlak bez nazwy', z: s.z, dl: s.dl, sciezki: s.p, ramka: { minX, maxX, minY, maxY } };
  });
  // Środki regionów (do podpisów): średnia pozycja planet regionu.
  const regiony = REGIONY.map((nazwa) => {
    const w = planety.filter((p) => p.region === nazwa);
    return { nazwa, x: w.reduce((s, p) => s + p.x, 0) / (w.length || 1), y: w.reduce((s, p) => s + p.y, 0) / (w.length || 1), ile: w.length };
  }).filter((r) => r.ile);
  const wgKlucza = new Map(planety.map((p) => [p.klucz, p]));
  dane = { planety, szlaki, regiony, wgKlucza };
  daneKonta = konto;
  return dane;
}

// ---------- siatka kwadratów (jak na mapach astronawigacyjnych) ----------
// Kolumny literami (z zachodu na wschód), wiersze numerami (z północy na południe), kwadrat 1490 pc
// (≈ 5000 lś na mapie wzorcowej, w skali naszej bazy). Dopasowane do mapy wzorcowej (C–U, 1–21):
// Coruscant w L-9, Tatooine R-16, Kessel T-10, Hoth K-18, Eriadu M-18, Kashyyyk P-9.
// Kolumna L zaczyna się od x = −20, wiersz 9 kończy się (od południa) na y = −170.
// Inna siatka niż katalog gwiazd tła (gwiazdy_tla.js — oznaczenia ISK, osobny układ, nie zmieniać).
export const KWADRAT_PC = 1490, KWADRAT_X0 = -20, KWADRAT_Y0 = -170;
export const kolumnaKwadratu = (x) => Math.floor((x - KWADRAT_X0) / KWADRAT_PC); // 0 = L
export const wierszKwadratu = (y) => Math.floor((y - KWADRAT_Y0) / KWADRAT_PC); // 0 = wiersz 9
export const literaKolumny = (i) => String.fromCharCode(Math.max(65, Math.min(90, 76 + i))); // poza A–Z: skrajna litera (dysk mieści się w C–Z)
export const numerWiersza = (j) => 9 - j;
export const kwadrat = (x, y) => `${literaKolumny(kolumnaKwadratu(x))}-${numerWiersza(wierszKwadratu(y))}`;

// ---------- aplikacja ----------

export default {
  id: 'mapa',
  nazwa: 'Mapa galaktyki',
  ikona: '<circle cx="24" cy="24" r="3"/><path d="M24 24c6-10 18-6 16 2s-14 12-22 8-8-16 2-20 16 0 16 6"/><circle cx="12" cy="13" r="1.5"/><circle cx="37" cy="36" r="1.5"/>',

  uruchom(w, ctx) {
    w.classList.add('widok-mapa');
    const plotno = h('canvas.mapa-plotno');
    const warstwa = document.createElement('canvas'); // statyczna część mapy, przerysowywana tylko po ruchu
    const szukaj = h('input.mapa-szukaj', { placeholder: 'Szukaj planety lub szlaku', spellcheck: 'false', autocorrect: 'off', autocomplete: 'off', enterkeyhint: 'search' });
    const wyniki = h('ul.mapa-wyniki', { hidden: true });
    const karta = h('div.mapa-karta', { hidden: true });
    const podpowiedz = h('div.mapa-hover', { hidden: true });
    // Lewy dolny róg: współrzędne pod kursorem, a pod nimi data i godzina świata (format gry DD|MM|RR GG:MM).
    const wspTekst = h('span');
    const czasMapy = h('b.mapa-czas', czasGry());
    const wsp = h('div.mapa-wsp', wspTekst, czasMapy); // tempo świata (zarządca czasu) — w doku systemu (js/system.js)
    // Poza telefonem współrzędne i data siedzą w dolnym pasku systemu (#dok-info, js/system.js); znikają z nim, gdy mapa się zamyka.
    const naTelefonie = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600; // jak `telefon` niżej
    const dokInfo = !naTelefonie ? document.getElementById('dok-info') : null;
    const zegarCzasu = setInterval(() => {
      if (!plotno.isConnected && czasMapy.dataset.byl) { clearInterval(zegarCzasu); if (dokInfo && wsp.parentNode === dokInfo) wsp.remove(); return; }
      if (plotno.isConnected) czasMapy.dataset.byl = '1';
      czasMapy.textContent = czasGry();
    }, 1000);
    // Skala mapy w rogu: pasek „okrągłej” długości (m, km, j.a., pc, lata świetlne) i zbliżenie.
    const skalaPasek = h('i'), skalaNapis = h('span'), skalaZoom = h('small');
    const mojKwadratEl = h('small', { hidden: true }); // kwadrat siatki, w którym jestem
    const skalaEl = h('div.mapa-skala', h('div', skalaPasek, skalaNapis), skalaZoom, mojKwadratEl);
    let skalaPokazana = 0;
    function odswiezSkale() {
      if (skala === skalaPokazana || !szer) return;
      skalaPokazana = skala;
      const kmNaPx = KM_NA_PC / skala;
      const cel = kmNaPx * 90; // ok. 90 px
      // Jednostka według długości paska, potem „okrągła” wartość (1, 2, 5 × 10ⁿ) w tej jednostce.
      const [jedn, kmJedn] = cel < 1 ? ['m', 0.001] : cel < 0.05 * KM_NA_AU ? ['km', 1] : cel < 0.05 * KM_NA_PC ? ['j.a.', KM_NA_AU] : ['pc', KM_NA_PC];
      const ile = cel / kmJedn, rzad = 10 ** Math.floor(Math.log10(ile));
      const wart = [1, 2, 5, 10].map((m) => m * rzad).filter((v) => v <= ile * 1.4).pop() || rzad;
      skalaPasek.style.width = `${Math.round(wart * kmJedn / kmNaPx)}px`;
      const tekst = (v) => liczba(v, v < 1 ? Math.ceil(-Math.log10(v)) : 0);
      skalaNapis.textContent = `${tekst(wart)} ${jedn}` + (jedn === 'pc' ? ` · ${liczba(wart * 3.2616, wart < 1 ? 2 : 0)} lś` : '');
      const naPx = (km) => (km < 1 ? `${liczba(km * 1000, km < 0.01 ? 1 : 0)} m` : km < 0.05 * KM_NA_AU ? `${liczba(km, km < 10 ? 1 : 0)} km`
        : km < 0.05 * KM_NA_PC ? `${liczba(km / KM_NA_AU, 3)} j.a.` : `${liczba(km / KM_NA_PC, 3)} pc`);
      skalaZoom.textContent = skala >= ZOOM_MAKS * 0.98 ? 'zbliżenie maks. · 1:1' : `1 px = ${naPx(kmNaPx)}`;
    }
    // Pełny ekran ładowania (hologram znaku stronnictwa) do pobrania bazy astronawigacyjnej.
    const ladowanie = ladowaniePelne(ctx.uzytkownik?.frakcja);
    const panelFlot = h('section.mapa-floty-panel', { hidden: true });
    const panelRadar = h('section.mapa-radar', { hidden: true });
    const panelPatrol = h('section.mapa-patrol', { hidden: true }); // patrol floty (Shift+klik) i alarmy okrętów
    const panelPubl = h('section.mapa-floty-panel.mapa-publ', { hidden: true }); // dane publiczne (przyciski gościa)
    const ikonaPaska = (svg) => { const s = h('span.mapa-ttd-ikona'); s.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${svg}</svg>`; return s; };
    const przyciskSzlaki = h('button.mapa-ttd-przycisk', { type: 'button', title: 'Szlaki nadprzestrzenne', onclick: () => { szlakiWidoczne = !szlakiWidoczne; przyciskSzlaki.classList.toggle('wl', szlakiWidoczne); odswiez(); } },
      ikonaPaska('<path d="M6 38c10-2 12-14 20-18s14-2 16-12"/><path d="M6 24c8 0 12-8 20-8" stroke-dasharray="3 4"/>'), h('span', 'Szlaki'));
    przyciskSzlaki.classList.add('wl');
    // Na wąskim ekranie (telefon) panel floty i karta szczegółów nie są otwarte naraz.
    const waski = () => matchMedia('(max-width: 760px)').matches;
    const przyciskFloty = h('button.mapa-ttd-przycisk', { type: 'button', title: 'Floty i nawigacja', onclick: () => {
      panelFlot.hidden = !panelFlot.hidden;
      if (!panelFlot.hidden) { if (waski()) wybierz(null); odswiezFloty(); }
    } }, ikonaPaska('<path d="M24 6l6 14-6 4-6-4z"/><path d="M10 40l8-10M38 40l-8-10M24 24v16"/>'), h('span', 'Floty / nawigacja'));
    if (ctx.gosc) { przyciskSzlaki.hidden = true; przyciskFloty.hidden = true; }

    // Gwiazdy tła z ziarna (szum, z bliska oznaczenia): ikonka w prawym górnym rogu, wybór zapamiętany w przeglądarce.
    let gwiazdyTla = true;
    try { gwiazdyTla = localStorage.getItem('hololink.mapa.gwiazdyTla') !== '0'; } catch { /* bez pamięci */ }
    const przyciskGwiazd = h('button.mapa-ttd-przycisk.mapa-ikona', { title: 'Gwiazdy tła (z ziarna)', 'aria-label': 'Gwiazdy tła', onclick: () => {
      gwiazdyTla = !gwiazdyTla; przyciskGwiazd.classList.toggle('wl', gwiazdyTla);
      try { localStorage.setItem('hololink.mapa.gwiazdyTla', gwiazdyTla ? '1' : '0'); } catch { /* bez pamięci */ }
      odswiez();
    } });
    przyciskGwiazd.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 8l3 10 10 3-10 3-3 10-3-10-10-3 10-3z"/><circle cx="9" cy="38" r="1.8"/><circle cx="39" cy="10" r="1.8"/><circle cx="40" cy="37" r="1.4"/><circle cx="8" cy="11" r="1.4"/></svg>';
    przyciskGwiazd.classList.toggle('wl', gwiazdyTla);

    // Przyciski zoomu w doku (tabela GUI, 28.11.2026):
    // • po prawej — MOJA POZYCJA: z najbliższą planetą i z najbliższym słońcem (odcinek ja–cel w kadrze z marginesem),
    //   w krawędzi układu, w sektorze;
    // • po lewej — GDZIE LECĘ, tylko w locie: planeta celu, krawędź układu celu, sektor celu, cała trasa;
    //   bez lotu, z wybraną planetą — WYBRANA PLANETA: sektor, krawędź układu, ze słońcem, z księżycami.
    // Telefon: po 3 z każdej strony (bez sektora i całej trasy). Gość: bez przycisków zoomu (nie ma pozycji ani lotu).
    const telefon = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
    const goscTelefon = telefon && !ctx.uzytkownik;
    const STRZALKA = '<path d="M31 41h11M38 37l4 4-4 4"/>';
    const IK = {
      planeta: '<circle cx="21" cy="27" r="10"/><circle cx="37" cy="12" r="3.5"/>',
      slonce: '<circle cx="17" cy="24" r="8"/><path d="M17 10v-4M17 42v-4M6 13l-2-2M28 13l2-2M6 35l-2 2M28 35l2 2"/><circle cx="38" cy="24" r="3.5"/>',
      uklad: '<circle cx="24" cy="24" r="4"/><ellipse cx="24" cy="24" rx="17" ry="9"/><circle cx="39" cy="21" r="3"/>',
      sektor: '<rect x="10" y="10" width="28" height="28"/><path d="M10 24h28M24 10v28"/><circle cx="31" cy="17" r="3"/>',
      galaktyka: '<circle cx="24" cy="24" r="4"/><path d="M28 24c0 8-12 9-16 2S12 8 26 8M20 24c0-8 12-9 16-2s0 18-14 18"/>',
      trasa: '<path d="M8 38c8-2 10-10 16-14s14-4 16-14"/><circle cx="8" cy="38" r="3"/><circle cx="40" cy="10" r="3"/>',
      kwadrat: '<rect x="12" y="12" width="24" height="24"/><circle cx="24" cy="24" r="3"/><path d="M12 6v4M36 6v4M6 12h4M6 36h4"/>',
      kwadraty: '<rect x="6" y="6" width="36" height="36"/><path d="M18 6v36M30 6v36M6 18h36M6 30h36"/><circle cx="24" cy="24" r="2.5"/>',
    };
    // Kadr dwóch punktów w jednym układzie (km od słońca): oba na ekranie z marginesem — odcinek między nimi
    // wyznacza przekątną widoku.
    function ramkaKm(c, a, b) {
      const dx = Math.max(Math.abs(a[0] - b[0]), 2000), dy = Math.max(Math.abs(a[1] - b[1]), 2000);
      const pxNaKmCel = Math.min(szer * 0.8 / dx, wys * 0.8 / dy);
      return przelec(c.x, c.y, Math.min(ZOOM_MAKS, Math.max(PROG_UKLADU, pxNaKmCel * KM_NA_PC)), null, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
    }
    async function najblizszaPlaneta(c) {
      const wUkladzie = P.filter((p) => Math.abs(p.x - c.x) < 1e-3 && Math.abs(p.y - c.y) < 1e-3);
      for (const p of wUkladzie) if (!cyklPlanety(p)) await cyklWczytany(p);
      let najblizsza = null, odl = Infinity;
      for (const p of wUkladzie) {
        const k = kmWUkladzie(p);
        if (!k || !c.k) continue;
        const d = Math.hypot(k[0] - c.k[0], k[1] - c.k[1]);
        if (d < odl) { odl = d; najblizsza = p; }
      }
      return najblizsza;
    }
    // Moja pozycja w układzie (bez zaznaczenia, z wczytanym układem).
    async function mojaPozycjaWUkladzie() {
      wybierz(null);
      let c = celProgu();
      if (c?.p && !cyklPlanety(c.p)) { await cyklWczytany(c.p); c = celProgu(); }
      return c;
    }
    // Cel mojego lotu (nadprzestrzeń albo lot podświetlny) albo null, gdy nie lecę.
    function celLotu() {
      const o = mojZnacznik();
      if (!o) return null;
      if (o.lot && Number(o.lot.do || o.lot.eta || 0) > teraz()) {
        const x = Number(o.lot.x), y = Number(o.lot.y);
        const pl = o.lot.planeta ? wgKlucza.get(norm(o.lot.planeta)) : null;
        return { x, y, k: o.lot_k || (pl && kmWUkladzie(pl)) || null, p: pl || ukladWPunkcie(x, y), pl, miedzyUkladami: true };
      }
      const l = lotWidok(o.podswietlny);
      if (l && teraz() < l.do) {
        const pl = l.planeta ? wgKlucza.get(norm(l.planeta)) : null;
        return { x: l.x1, y: l.y1, k: l.k1 || (pl && kmWUkladzie(pl)) || null, p: pl || ukladWPunkcie(l.x1, l.y1), pl, miedzyUkladami: false };
      }
      return null;
    }
    async function calaTrasa() {
      const cel = celLotu(), moj = mojZnacznik();
      const poz = moj && pozycjaTeraz(moj);
      if (!cel || !poz) return;
      if (!cel.miedzyUkladami) {
        const ja = await mojaPozycjaWUkladzie();
        if (ja?.k && cel.k) return ramkaKm(ja, ja.k, cel.k);
        return doProgu('uklad', celLotu);
      }
      // Skok: cała linia od miejsca wejścia w nadprzestrzeń do wyjścia, od krawędzi do krawędzi ekranu. Minimum rozpiętości
      // to ok. strefa układu (dawniej 1 pc — przy krótkich skokach kadr był wielokrotnie większy niż trasa).
      const l = moj.lot, start = Number.isFinite(Number(l?.start_x)) && Number.isFinite(Number(l?.start_y)) ? [Number(l.start_x), Number(l.start_y)] : [poz.x, poz.y];
      const xs = [start[0], poz.x, cel.x], ys = [start[1], poz.y, cel.y];
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const dx = Math.max(x1 - x0, STREFA_UKLADU_PC), dy = Math.max(y1 - y0, STREFA_UKLADU_PC);
      return przelec((x0 + x1) / 2, (y0 + y1) / 2, Math.min(ZOOM_MAKS, szer * 0.9 / dx, wys * 0.9 / dy));
    }
    function ikonyZoomu() {
      // Gość i zalogowany bez pozycji na mapie: cztery przybliżenia — planeta, układ, sektor, galaktyka. Cel to wybrana
      // planeta, a bez wyboru najbliższa środka widoku.
      if (ctx.gosc || !mojZnacznik()) {
        const cel = () => {
          let p = wybrane?.planeta;
          if (!p) {
            const [x, y] = naMape(szer / 2, wys / 2);
            let odl = Infinity;
            for (const q of P) { const d = Math.hypot(q.x - x, q.y - y); if (d < odl) { odl = d; p = q; } }
          }
          return p ? { x: p.x, y: p.y, k: kmWUkladzie(p), p, pl: p } : null;
        };
        // Cel ustalany raz na kliknięcie: w trakcie wczytywania układu widok może się przesunąć.
        const zoom = (prog) => () => {
          const c = cel();
          if (c) doProgu(prog, () => ({ ...c, k: kmWUkladzie(c.p) }));
        };
        return [
          { ikona: IK.planeta, tytul: 'Zoom na planetę', akcja: zoom('planeta') },
          { ikona: IK.uklad, tytul: 'Zoom na układ', akcja: zoom('uklad') },
          { ikona: IK.sektor, tytul: 'Zoom na sektor', akcja: zoom('sektor') },
          { ikona: IK.galaktyka, tytul: 'Zoom na galaktykę', akcja: () => calaGalaktyka(true) },
        ];
      }
      // W pustej przestrzeni (poza układem) progi „planeta / słońce / krawędź” nie mają sensu: zamiast nich
      // najbliższy układ (choćby na końcu galaktyki), sektor wokół mnie, mój kwadrat siatki i kwadrat z sąsiednimi.
      const poz = pozycjaTeraz(mojZnacznik());
      if (poz && !ukladWPunkcie(poz.x, poz.y)) {
        const kw = kwadrat(poz.x, poz.y);
        const srodekKwadratu = () => {
          const p = pozycjaTeraz(mojZnacznik()) || poz;
          return [KWADRAT_X0 + (kolumnaKwadratu(p.x) + 0.5) * KWADRAT_PC, KWADRAT_Y0 + (wierszKwadratu(p.y) + 0.5) * KWADRAT_PC];
        };
        let prawoPrzestrzen = [
          { ikona: IK.uklad, tytul: 'Moja pozycja i najbliższy układ', akcja: () => {
            wybierz(null);
            const p = pozycjaTeraz(mojZnacznik()) || poz;
            let naj = null, odl = Infinity;
            for (const q of P) { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < odl) { odl = d; naj = q; } }
            if (!naj) return;
            const dx = Math.max(Math.abs(naj.x - p.x), 0.01), dy = Math.max(Math.abs(naj.y - p.y), 0.01);
            przelec((naj.x + p.x) / 2, (naj.y + p.y) / 2, Math.min(PROG_UKLADU / 2, szer * 0.8 / dx, wys * 0.8 / dy));
          } },
          { ikona: IK.sektor, tytul: 'Moja pozycja w sektorze', akcja: () => { wybierz(null); doProgu('sektor'); } },
          { ikona: IK.kwadrat, tytul: `Mój kwadrat ${kw}`, akcja: () => { const [x, y] = srodekKwadratu(); przelec(x, y, Math.min(szer, wys) * 0.9 / KWADRAT_PC); } },
          { ikona: IK.kwadraty, tytul: `Kwadrat ${kw} i sąsiednie`, akcja: () => { const [x, y] = srodekKwadratu(); przelec(x, y, Math.min(szer, wys) * 0.9 / (3 * KWADRAT_PC)); } },
        ];
        if (telefon) prawoPrzestrzen = prawoPrzestrzen.slice(0, 3);
        return [...lewoDoku().map((x) => ({ ...x, strona: 'lewo' })), ...prawoPrzestrzen];
      }
      let prawo = [
        { ikona: IK.planeta, tytul: 'Moja pozycja i najbliższa planeta', akcja: async () => {
          const c = await mojaPozycjaWUkladzie();
          const pl = c?.k && await najblizszaPlaneta(c);
          return pl ? ramkaKm(c, c.k, kmWUkladzie(pl)) : doProgu('planeta');
        } },
        { ikona: IK.slonce, tytul: 'Moja pozycja i najbliższe słońce', akcja: async () => {
          const c = await mojaPozycjaWUkladzie();
          return c?.k ? ramkaKm(c, c.k, [0, 0]) : doProgu('slonce');
        } },
        { ikona: IK.uklad, tytul: 'Moja pozycja w układzie (krawędź)', akcja: () => { wybierz(null); doProgu('uklad'); } },
        { ikona: IK.sektor, tytul: 'Moja pozycja w sektorze', akcja: () => { wybierz(null); doProgu('sektor'); } },
      ];
      if (telefon) prawo = prawo.slice(0, 3);
      return [...lewoDoku().map((x) => ({ ...x, strona: 'lewo' })), ...prawo];
    }
    // Lewa grupa: GDZIE LECĘ (w locie) albo WYBRANA PLANETA (bez lotu, z wybraną planetą).
    function lewoDoku() {
      let lewo = celLotu() ? [
        { ikona: IK.planeta + STRZALKA, tytul: 'Gdzie lecę: planeta', akcja: () => doProgu(celLotu()?.pl ? 'planeta' : 'uklad', celLotu) },
        { ikona: IK.uklad + STRZALKA, tytul: 'Gdzie lecę: krawędź układu', akcja: () => doProgu('uklad', celLotu) },
        { ikona: IK.sektor + STRZALKA, tytul: 'Gdzie lecę: sektor', akcja: () => doProgu('sektor', celLotu) },
        { ikona: IK.trasa, tytul: 'Gdzie lecę: cała trasa', akcja: calaTrasa },
      ] : [];
      // Nie lecę, a na mapie jest wybrana planeta: od lewej sektor, krawędź układu, słońce z planetą,
      // planeta z księżycami. Nazwa planety w tytule — zmiana wyboru zmienia zestaw, więc dok się odświeża.
      const wybrana = !lewo.length && wybrane?.planeta;
      if (wybrana) {
        const cel = () => ({ x: wybrana.x, y: wybrana.y, k: kmWUkladzie(wybrana), p: wybrana, pl: wybrana });
        lewo = [
          { ikona: IK.sektor, tytul: `${wybrana.nazwa}: w sektorze`, akcja: () => doProgu('sektor', cel) },
          { ikona: IK.uklad, tytul: `${wybrana.nazwa}: w układzie (krawędź)`, akcja: () => doProgu('uklad', cel) },
          { ikona: IK.slonce, tytul: `${wybrana.nazwa} i jej słońce`, akcja: () => doProgu('slonce', cel) },
          { ikona: IK.planeta, tytul: `${wybrana.nazwa} i jej księżyce`, akcja: () => doProgu('planeta', cel) },
        ];
      }
      if (telefon) lewo = wybrana ? lewo.slice(1) : lewo.slice(0, 3);
      return lewo;
    }
    // Lewa grupa pojawia się i znika z lotem: dok odświeżany, gdy zmienia się zestaw przycisków.
    let zestawDoku = null;
    function odswiezDokMapy() {
      // Kwadrat siatki, w którym jestem (pod skalą w rogu mapy).
      const ja = !ctx.gosc && pozycjaTeraz(mojZnacznik());
      mojKwadratEl.hidden = !ja;
      if (ja) mojKwadratEl.textContent = `jestem w kwadracie ${kwadrat(ja.x, ja.y)}`;
      const lista = ikonyZoomu();
      const zestaw = lista.map((x) => x.tytul).join('|');
      if (zestaw === zestawDoku) return;
      zestawDoku = zestaw;
      ctx.dok?.(lista);
    }
    setTimeout(odswiezDokMapy, 0); // po uruchomieniu mapy (zmienne mapy są zadeklarowane niżej)
    const zegarDoku = setInterval(odswiezDokMapy, 2000);
    // Telefon: mapa domyślnie na pełnym ekranie — bez górnego paska i ramki doku (style w system.css, html.mapa-telefon).
    if (goscTelefon) document.documentElement.classList.add('mapa-gosc');
    document.documentElement.classList.add('mapa-otwarta');
    if (telefon) document.documentElement.classList.add('mapa-telefon');

    // Transport galaktyczny (OPEN TTD): pasek narzędzi, wykresy PKB, projektant tras — js/aplikacje/mapa_ttd.js.
    let przyciskiRzad = null;
    const ttd = utworzTTD({ ctx, norm, telefon, odswiez: () => odswiez(), planeta: (nazwa) => wgKlucza.get(norm(nazwa)),
      naEkran: (x, y) => naEkran(x, y), szlaki: () => (D && (ctx.gosc || szlakiWidoczne) ? D.szlaki : null), skala: () => skala, kroj: () => kroj, napis: (...a) => napis(...a), rozmiar: () => [szer, wys],
      otworzPubliczne: (rodzaj) => otworzPubliczne(rodzaj), doPlanety: (nazwa) => doPlanety(nazwa),
      schowajInne: () => { panelPubl.hidden = true; if (waski()) { panelFlot.hidden = true; karta.hidden = true; } },
      pokazOdcinek: (ax, ay, bx, by) => {
        const dx = Math.max(Math.abs(bx - ax), 50), dy = Math.max(Math.abs(by - ay), 50);
        przelec((ax + bx) / 2, (ay + by) / 2, Math.min(4, szer * 0.6 / dx, wys * 0.5 / dy));
      } });
    w.append(plotno,
      h('div.mapa-gora', h('div.mapa-szukajka', szukaj, wyniki), przyciskiRzad = h('div.mapa-przyciski', ttd.pasek, przyciskSzlaki, przyciskFloty, przyciskGwiazd), h('div.mapa-lamanie'), ttd.legenda, skalaEl),
      panelFlot, panelRadar, panelPatrol, panelPubl, ttd.panel, karta, ttd.okno, podpowiedz, dokInfo ? '' : wsp, ladowanie);
    if (dokInfo) dokInfo.replaceChildren(wsp);

    const c = plotno.getContext('2d');
    const cw = warstwa.getContext('2d');
    // Napisy obu warstw: bez nakładania się na siebie i na przyciski mapy (js/rdzen/napisy_mapy.js).
    const napisy = utworzNapisy({ kolorTla: () => kolory.tlo, przeszkody: () => {
      const o = plotno.getBoundingClientRect();
      return [...w.querySelectorAll('.mapa-przyciski button, .mapa-szukajka, .mapa-ttd-legenda, .mapa-skala, .mapa-wsp > *'), ...document.querySelectorAll('#dok button')]
        .filter((el) => el.offsetParent).map((el) => el.getBoundingClientRect()).map((b) => [b.left - o.left, b.top - o.top, b.right - o.left, b.bottom - o.top]);
    } });

    // Kolory i krój z motywu systemu (krój zmienia się razem z alfabetem).
    let kolory = {};
    let kroj = 'monospace';
    const czytajMotyw = () => {
      const s = getComputedStyle(document.documentElement);
      const v = (n) => s.getPropertyValue(n).trim();
      kolory = { tlo: v('--tlo'), linia: v('--linia'), tekst: v('--tekst'), slaby: v('--tekst-slaby'), akcent: v('--akcent'), akcent2: v('--akcent-2'), zph: v('--zph') };
      kroj = getComputedStyle(plotno).fontFamily || 'monospace';
    };
    czytajMotyw();

    // Kamera: środek widoku w parsekach (camX, camY) plus przesunięcie w kilometrach (camKx, camKy).
    // W rzeczywistej skali (do ~10¹⁶ px/pc) sama liczba w parsekach traciłaby dokładność i obraz by skakał.
    // Ekran x = środek + ((X − camX)·km/pc + kx − camKx)·px/km; północ galaktyki u góry.
    let skala = 0.03, camX = 0, camY = 0, camKx = 0, camKy = 0, szer = 0, wys = 0, dpr = 1;
    let D = null;
    // Planety tego widoku: baza mapy plus planety z katalogu MG, które ta postać może widzieć
    // (także zastrzeżone). Dodatkowe żyją tylko w tej instancji, nie we wspólnej pamięci modułu.
    let P = [];
    let wgKlucza = new Map();
    let dodatkowe = [];
    let odciskDodatkowych = '';
    let szlakiWidoczne = !ctx.gosc;
    let trasyPubliczne = [];
    let wybrane = null;     // { planeta } albo { szlak }
    let celSzlakowZapytany = null;
    let sekwencjaPozycji = 0;
    let najechane = null;
    let klucze = []; // klucze myśliwców w locie (api mapa_klucze)
    let wykrycieNad = null; // id wykrycia skoku pod kursorem (opis tylko wtedy)
    let pozycja = null;     // odpowiedź api('mapa')
    let tuPlaneta = null, celPlaneta = null;
    let statkiNaMapie = []; // [{ planeta, statki: [...] }]
    let obiektyMapy = []; // Jednostki i postacie udostępnione temu kontu; MG otrzymuje pełną listę.
    let bitwyRadar = [];
    let mojeFloty = [];
    // Patrol floty (api/patrol.php): kolejka punktów na serwerze, alarmy okrętów konta; lokalnie ukryte zakończone patrole.
    let patrole = [], alarmyOkretow = [], komunikatPatrolu = '';
    const ukrytePatrole = new Set();
    let brudna = true;
    let ramka = 0;
    let animacja = null;

    const pxNaKm = () => skala / KM_NA_PC;
    const naEkran = (x, y, kx = 0, ky = 0) => {
      const k = skala / KM_NA_PC;
      return [szer / 2 + ((x - camX) * KM_NA_PC + (kx - camKx)) * k, wys / 2 - ((y - camY) * KM_NA_PC + (ky - camKy)) * k];
    };
    const naMape = (sx, sy) => {
      const k = skala / KM_NA_PC;
      return [camX + ((sx - szer / 2) / k + camKx) / KM_NA_PC, camY + (-(sy - wys / 2) / k + camKy) / KM_NA_PC];
    };
    const ustawSrodek = (x, y) => { camX = +x; camY = +y; camKx = 0; camKy = 0; };
    let sledz = null; // { poz: () => [x, y] na ekranie, ekran: [x, y] — gdzie ma zostać }
    // Przesunięcie w km przenoszone do parseków, gdy to bezpieczne (dokładność parseków ≪ piksel).
    const scalKamere = () => {
      if (Math.max(Math.abs(camX), Math.abs(camY), 1) * 2.3e-16 * skala < 0.001) {
        camX += camKx / KM_NA_PC; camY += camKy / KM_NA_PC; camKx = 0; camKy = 0;
      }
    };
    const odswiez = () => { brudna = true; };

    function planetaObiektu(o) {
      return o?.planeta ? wgKlucza.get(norm(o.planeta)) || null : null;
    }

    // Postać na pokładzie statku nie ma własnego znacznika: kto jest na statku, widać w karcie statku.
    const naPokladzie = (o) => o?.typ === 'postac' && !!o.na_pokladzie_id;

    function obiektyNaPlanecie(p) {
      return obiektyMapy.filter((o) => norm(o.planeta || '') === p.klucz && !naPokladzie(o));
    }

    const czyGM = () => ctx.uzytkownik?.rola === 'mg' || !!pozycja?.gm;
    function graczeWUkladzie(p) {
      if (!czyGM()) return [];
      return obiektyMapy.filter((o) => {
        if (!o.gracz || o.typ !== 'postac' || naPokladzie(o)) return false;
        if (o.planeta) return norm(o.planeta) === p.klucz;
        let naj = null, odl = Infinity;
        for (const kandydat of P) {
          const d = Math.hypot(Number(o.x) - kandydat.x, Number(o.y) - kandydat.y);
          if (d < odl) { odl = d; naj = kandydat; }
        }
        return naj === p && odl < STREFA_UKLADU_PC;
      });
    }

    // Moja pozycja: własna postać albo statek, na którego pokładzie jestem.
    function mojZnacznik() {
      const ja = obiektyMapy.find((o) => o.ja);
      if (!ja) return null;
      return (ja.na_pokladzie_id && obiektyMapy.find((x) => x.id === ja.na_pokladzie_id)) || ja;
    }

    // Lot podświetlny w toku (po obrocie na kurs): postęp 0–1, poza lotem null.
    function postepLotu(o, t = teraz()) {
      const l = o?.podswietlny;
      if (!l || t < l.od || t >= l.do) return null;
      // Rozpęd i hamowanie są krótkie: równe tempo po linii lotu (jak floty_lot_ulamek na serwerze). Lot między układami
      // z kordonem grawitacyjnym: w studni startu i celu jednostka pełznie, na mapie galaktyki stoi (l.kordon).
      return postepKordonu((t - l.od) / Math.max(1, l.do - l.od), l.kordon);
    }

    // f — ułamek czasu lotu; trasa z czasem przejścia ([kx, ky, u], kordon grawitacyjny) zamienia go na ułamek drogi.
    function punktNaTrasie(trasa, f) {
      return Array.isArray(trasa) && trasa.length >= 2 ? Nav.punktTrasy(trasa, f) : null;
    }

    // Lot na orbitę ciała liczy się względem tego ciała (api/nawigacja.php: rama + trasa_wzgl). Widok lotu w km od słońca
    // w chwili t: trasa przy ciele w tej chwili — punkt trasy po ułamku czasu to wtedy dokładnie pozycja z serwera, a linia
    // kończy się na orbicie ciała, które widać na mapie.
    function lotWidok(l, t = teraz()) {
      if (!l?.rama || !Array.isArray(l.trasa_wzgl) || l.trasa_wzgl.length < 2) return l;
      const o = kmWUkladzie(wgKlucza.get(norm(l.rama)), Math.min(Math.max(t, l.od), l.do));
      if (!o) return l;
      const trasa = l.trasa_wzgl.map((p) => [Number(p[0]) + o[0], Number(p[1]) + o[1], ...p.slice(2)]);
      return { ...l, trasa, k0: trasa[0].slice(0, 2), k1: trasa.at(-1).slice(0, 2) };
    }

    // Pozycja jednostki teraz: mapa (pc) i — w układzie — km od słońca; w locie podświetlnym po linii lotu.
    function pozycjaTeraz(o) {
      if (!o) return null;
      const pl = postepLotu(o);
      if (pl != null) {
        const l = lotWidok(o.podswietlny);
        const p = punktNaTrasie(l.trasa, pl);
        const k = p ? p.slice(0, 2) : l.k0 && l.k1 ? [l.k0[0] + (l.k1[0] - l.k0[0]) * pl, l.k0[1] + (l.k1[1] - l.k0[1]) * pl] : null;
        return { x: l.x0 + (l.x1 - l.x0) * pl, y: l.y0 + (l.y1 - l.y0) * pl, k };
      }
      if (o.uklad_k) return { x: Number(o.x), y: Number(o.y), k: o.uklad_k };
      const p = planetaObiektu(o);
      if (p) return { x: p.x, y: p.y, k: kmWUkladzie(p) };
      return { x: Number(o.x), y: Number(o.y), k: null };
    }
    // Odległość między pozycjami: w tym samym układzie w km / j.a., poza nim w parsekach.
    function opisOdleglosci(a, b) {
      if (!a || !b) return null;
      const pc = Math.hypot(a.x - b.x, a.y - b.y);
      if (pc < STREFA_UKLADU_PC && a.k && b.k) {
        const km = Math.hypot(a.k[0] - b.k[0], a.k[1] - b.k[1]);
        return km >= KM_NA_AU * 0.1 ? `${liczba(km / KM_NA_AU, 2)} j.a.` : `${liczba(km)} km`;
      }
      return `${liczba(pc, pc < 10 ? 2 : 1)} pc`;
    }
    // Komórka karty liczona na nowo co sekundę (np. odległość w trakcie lotu).
    const zywa = (licz) => { const el = h('td.mapa-zywe'); el._licz = licz; el.textContent = licz() ?? '—'; return el; };
    const zegarZywych = setInterval(() => w.querySelectorAll('.mapa-zywe').forEach((el) => { const v = el._licz?.(); if (v != null && el.textContent !== v) el.textContent = v; }), 1000);

    function nazwaPostaci(o) {
      if (o.typ !== 'postac') return o.nazwa;
      const stopien = String(o.status || '').trim().split(/\s+/).filter(Boolean).at(-1) || '';
      const rangi = new Set(['moff', 'kapitan', 'admiral', 'general', 'major', 'komandor', 'porucznik', 'polkownik', 'dowodca']);
      return rangi.has(norm(stopien)) && !norm(o.nazwa).startsWith(norm(stopien)) ? `${stopien} ${o.nazwa}` : o.nazwa;
    }

    // Przy oddaleniu flota na orbicie to jedna strzałka z liczbą okrętów; po przybliżeniu wachlarz.
    const PROG_ROZWINIECIA = 3;
    // Od tego przybliżenia (px na pc) mapa pobiera cykle planet i rysuje układy — zawsze w prawdziwej
    // skali: słońce w miejscu kropki, planeta na prawdziwej orbicie (ekosfera), księżyce, brzeg układu.
    // Ciała mniejsze niż kilka pikseli są kropkami minimalnej wielkości. Układ widać, gdy jego brzeg
    // ma na ekranie co najmniej BRZEG_MIN_PX.
    const PROG_UKLADU = 2e4;
    // Wczesny widok słońca: przy ok. 3 tys. j.a./px (ok. 69 px/pc).
    const PROG_POSWIATY = 55;
    const wygladZblizenia = (a, b, x) => {
      const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const minimalnyPromienGwiazdy = (gw) =>
      (SLONCE_MIN_PX + 5 * wygladZblizenia(PROG_POSWIATY, 500, skala) *
        (1 - wygladZblizenia(PROG_UKLADU, 2e5, skala))) * Math.sqrt(gw.rozmiar || 1);
    // Syntetyczne kontakty NPC nie są trafialne na mapie galaktyki. Pokazujemy je
    // dopiero przy dużym zbliżeniu na układ, do którego są przypisane.
    const PROG_NPC_GM = 2e5;
    const BRZEG_MIN_PX = 14;
    const PLANETA_MIN_PX = 3, SLONCE_MIN_PX = 4;
    // Strefa układu (pc), jak STREFA_UKLADU_PC na serwerze: te same współrzędne mapy = ten sam układ.
    const STREFA_UKLADU_PC = 0.05;
    // Planeta, w której układzie leży punkt mapy: przy widoku układu — w obrębie jego brzegu (z zapasem).
    function ukladWPunkcie(mx, my) {
      let naj = null, min = 1;
      for (const p of P) {
        const d = Math.hypot(p.x - mx, p.y - my);
        if (d > 0.05) continue; // cykl pobieramy tylko dla układów blisko punktu
        const u = skala >= PROG_UKLADU ? ukladNaEkranie(p) : null;
        const zasieg = u && !u.ksiezyc ? Math.max(STREFA_UKLADU_PC, (u.Rbrzeg * 1.5) / skala) : STREFA_UKLADU_PC;
        if (d / zasieg < min) { min = d / zasieg; naj = p; }
      }
      return naj;
    }
    // Punkt układu pod kursorem: km od słońca (osie mapy) i odległość od słońca w j.a.
    function punktUkladu(sx, sy, p) {
      const u = ukladNaEkranie(p);
      if (!u || u.ksiezyc) return null;
      const kx = (sx - u.sx) / u.skm, ky = -(sy - u.sy) / u.skm;
      return { k: [Math.round(kx), Math.round(ky)], au: Math.hypot(kx, ky) / KM_NA_AU, wBrzegu: Math.hypot(kx, ky) <= u.Rbrzeg / u.skm * 1.5 };
    }
    const cykle = new Map(); // nazwa planety → cykl (api ?a=uklad) albo null w trakcie pobierania
    const pobieranePoswiaty = new Set(), ponowPoswiate = new Map();
    // Ograniczamy pobieranie do układów widocznych podczas zbliżania.
    function pobierzCyklPoswiaty(p) {
      if (cykle.has(p.nazwa) || pobieranePoswiaty.has(p.nazwa) || pobieranePoswiaty.size >= 2 ||
          (ponowPoswiate.get(p.nazwa) || 0) > performance.now()) return;
      pobieranePoswiaty.add(p.nazwa);
      api('uklad', undefined, { planeta: p.nazwa }).then((d) => {
        if (d.cykl && !cykle.get(p.nazwa)) cykle.set(p.nazwa, d.cykl);
        ponowPoswiate.delete(p.nazwa); odswiez();
      }).catch(() => ponowPoswiate.set(p.nazwa, performance.now() + 15000))
        .finally(() => pobieranePoswiaty.delete(p.nazwa));
    }
    function rysujPoswiateUkladow(czas) {
      if (skala < PROG_POSWIATY) return;
      const wejscie = wygladZblizenia(PROG_POSWIATY, 180, skala);
      if (!wejscie) return;
      const widoczne = [];
      for (const p of P) {
        if (p.typCiala === 'czarna_dziura') continue;
        const [x, y] = naEkran(p.x, p.y);
        if (x < -20 || y < -20 || x > szer + 20 || y > wys + 20) continue;
        widoczne.push({ p, x, y });
      }
      widoczne.sort((a, b) => Math.hypot(a.x - szer / 2, a.y - wys / 2) - Math.hypot(b.x - szer / 2, b.y - wys / 2));
      const narysowane = new Set();
      for (const { p, x, y } of widoczne) {
        const cykl = cykle.get(p.nazwa);
        if (!cykl) { pobierzCyklPoswiaty(p); continue; }
        if (cykl.macierz) continue;
        const klucz = p.x + '|' + p.y;
        if (narysowane.has(klucz)) continue;
        narysowane.add(klucz);
        // Gdy zaczyna się właściwy widok układu, poświata zanika wraz z pojawieniem się tarczy.
        const brzeg = (cykl.krawedz_au || 50) * KM_NA_AU * skala / KM_NA_PC;
        const alfa = wejscie * (1 - wygladZblizenia(14, 40, brzeg));
        if (alfa <= 0) continue;
        const gw = cykl.gwiazdy?.[0] || { typ: 'G', rgb: [255, 244, 225], rozmiar: 1 };
        if (gw.typ === 'BH') continue;
        const r = minimalnyPromienGwiazdy(gw) * (.5 + .5 * wejscie);
        c.save(); c.globalAlpha = alfa;
        rysujPowierzchnieGwiazdy(c, gw, x, y, r, czas, p.x + '|' + p.y + '|0');
        c.restore();
      }
    }
    function cyklPlanety(p) {
      if (!cykle.has(p.nazwa)) {
        cykle.set(p.nazwa, null);
        // Odmowa łącza (429, api/limity.php): zapomnij po czasie z serwera — przy następnym rysowaniu zapyta znowu.
        api('uklad', undefined, { planeta: p.nazwa }).then((d) => { cykle.set(p.nazwa, d.cykl); odswiez(); })
          .catch((e) => { if (e?.ponowZa) setTimeout(() => cykle.delete(p.nazwa), e.ponowZa * 1000); });
      }
      return cykle.get(p.nazwa);
    }
    // Dane układu na pewno wczytane (z planetą macierzystą księżyca) — progi zbliżenia liczą z nich miejsce planety.
    async function cyklWczytany(p) {
      if (!p?.nazwa) return null;
      if (!cykle.get(p.nazwa)) {
        try { cykle.set(p.nazwa, (await api('uklad', undefined, { planeta: p.nazwa })).cykl); } catch { return null; }
      }
      const c = cykle.get(p.nazwa);
      const rodzic = c?.macierz ? wgKlucza.get(norm(c.macierz.nazwa)) : null;
      if (rodzic && rodzic !== p) await cyklWczytany(rodzic);
      return c;
    }
    // Układ na ekranie w prawdziwej skali: orbita z promien_orbity_au (ekosfera gwiazdy), średnice
    // z danych planet, brzeg układu z krawedz_au. f = 1 (dawne mieszanie schematu ze skalą — wyłączone).
    // Najdalszy brzeg układu (j.a.), jaki może mieć układ: dalej od ekranu nie ma po co pobierać jego danych.
    const BRZEG_MAKS_AU = 300;
    function ukladNaEkranie(p) {
      if (skala < PROG_UKLADU) return null;
      // Danych układu daleko poza ekranem nie pobieramy: przy dużym zbliżeniu pytały o nie pętle po wszystkich ciałach
      // mapy (z księżycami tysiące zapytań ?a=uklad naraz, przeglądarka odmawiała: ERR_INSUFFICIENT_RESOURCES).
      if (!cykle.has(p.nazwa)) {
        const [sx0, sy0] = naEkran(p.x, p.y);
        const zapas = Math.max(szer, wys) + BRZEG_MAKS_AU * KM_NA_AU * skala / KM_NA_PC;
        if (!(Math.hypot(sx0 - szer / 2, sy0 - wys / 2) <= zapas)) return null;
      }
      const cykl = cyklPlanety(p);
      if (!cykl) return null;
      const skm = skala / KM_NA_PC;
      const Rbrzeg = (cykl.krawedz_au || 50) * KM_NA_AU * skm;
      if (p.typCiala === 'czarna_dziura') {
        const [sx, sy] = naEkran(p.x, p.y);
        return { R: 0, Rs: 0, Rbrzeg, f: 1, skm, rpS: 0, srednicaKm: 0, rp: 0, sx, sy, px: sx, py: sy, u: { katPlanety: 0, katSlonca: 180, ksiezyce: [] }, cykl, blackHole: true };
      }
      if (Rbrzeg < BRZEG_MIN_PX) return null;
      if (cykl.macierz) {
        // Księżyc: miejsce na orbicie planety macierzystej (tam, gdzie rysuje go jej układ).
        const rodzic = wgKlucza.get(norm(cykl.macierz.nazwa));
        const pu = rodzic && rodzic !== p ? ukladNaEkranie(rodzic) : null;
        if (!pu) return null;
        const i = Math.max(0, pu.u.ksiezyce.findIndex((k) => norm(k.nazwa) === p.klucz));
        const k = pu.u.ksiezyce[i];
        if (!k) return null;
        const rk = (k.promien_km || cykl.macierz.promien_km || 400000) * skm, a = -k.kat * RAD;
        const srednicaKm = cykl.srednica_km || k.srednica_km || 3000;
        const rp = Math.max(PLANETA_MIN_PX - 1, srednicaKm / 2 * skm);
        return { ...pu, ksiezyc: true, cykl, rpS: rp, srednicaKm, rp, px: pu.px + Math.cos(a) * rk, py: pu.py + Math.sin(a) * rk };
      }
      const u = stanUkladu(cykl);
      const [sx, sy] = naEkran(p.x, p.y);
      const R = (cykl.promien_orbity_au || 1) * KM_NA_AU * skm, a = -u.katPlanety * RAD;
      const srednicaKm = cykl.srednica_km || 12000;
      const rp = Math.max(PLANETA_MIN_PX, srednicaKm / 2 * skm);
      return { R, Rs: R, Rbrzeg, f: 1, skm, rpS: rp, srednicaKm, rp, sx, sy, px: sx + Math.cos(a) * R, py: sy + Math.sin(a) * R, u, cykl };
    }

    function npcRadarWidocznyGM(o) {
      if (!czyGM() || !(o?.id < 0) || !o.radar?.faza) return true;
      const planeta = planetaObiektu(o);
      if (!planeta || skala < PROG_NPC_GM || !wybrane?.planeta) return false;
      if (planeta.klucz !== wybrane.planeta.klucz) return false;
      const u = ukladNaEkranie(planeta);
      return !!u && !u.ksiezyc && u.rp > 40;
    }
    const pozycjaPlanety = (p) => { const u = ukladNaEkranie(p); return u ? [u.px, u.py] : naEkran(p.x, p.y); };

    // Punkt geograficzny na tarczy planety (widok z góry, półkula północna; południowa tak samo): kierunek =
    // kierunek słońca + kąt godzinny długości (jak floty_start na serwerze), odległość od środka = R·cos(szerokości).
    // rPx — wprost promień na ekranie (np. w trakcie zejścia z orbity).
    function geoNaEkran(p, u, szer, dl, t, rPx = null) {
      const c = u.cykl;
      const H = ((((c.faza_obrotu + 360 * (t - c.epoka) / (c.doba_h * 3600) + dl + 180) % 360) + 360) % 360) - 180;
      const kier = (stanUkladu(c, t).katSlonca + H) * RAD;
      const r = rPx ?? u.rp * Math.cos(Math.max(-89.9, Math.min(89.9, szer)) * RAD);
      const [px, py] = pozycjaPlanety(p);
      return [px + Math.cos(-kier) * r, py + Math.sin(-kier) * r];
    }
    // Odwrotność geoNaEkran: punkt ekranu na tarczy planety → szerokość (półkula północna) i długość geograficzna.
    function geoZEkranu(p, u, sx, sy, t) {
      const [px, py] = pozycjaPlanety(p);
      const dx = sx - px, dy = sy - py, r = Math.hypot(dx, dy);
      if (r > u.rp) return null;
      const c = u.cykl;
      const kier = -Math.atan2(dy, dx) / RAD;
      const H = kier - stanUkladu(c, t).katSlonca;
      let dl = (H - c.faza_obrotu - 360 * (t - c.epoka) / (c.doba_h * 3600)) % 360;
      dl = ((dl + 540) % 360) - 180;
      return { szer: Math.acos(Math.min(1, r / u.rp)) / RAD, dl };
    }
    // Lokalna godzina (w godzinach doby planety) i pora dnia punktu: przy linii nocy — poranek albo wieczór.
    function lokalnyCzas(c, szer, dl, t = teraz()) {
      const H = ((((c.faza_obrotu + 360 * (t - c.epoka) / (c.doba_h * 3600) + dl + 180) % 360) + 360) % 360) - 180; // 0 = południe
      const godz = (H / 360 + 0.5) * c.doba_h;
      const g = Math.floor(godz), m = Math.floor((godz - g) * 60);
      const wys = wysokoscSlonca(c, szer, dl, t);
      const rano = H < 0;
      const pora = wys > 12 ? (Math.abs(H) < 20 ? 'południe' : rano ? 'przedpołudnie' : 'popołudnie')
        : wys > 0 ? (rano ? 'poranek' : 'wieczór') : wys > -6 ? (rano ? 'świt' : 'zmierzch') : wys > -18 ? (rano ? 'przed świtem' : 'późny wieczór') : 'noc';
      return `${String(g).padStart(2, '0')}:${String(m).padStart(2, '0')} (doba ${liczba(c.doba_h, 0)} h) · ${pora}`;
    }
    const geoTekst = (szer, dl) => `${Math.abs(szer).toFixed(1)}°${szer >= 0 ? 'N' : 'S'} ${Math.abs(dl).toFixed(1)}°${dl >= 0 ? 'E' : 'W'}`;
    // Miejsce obiektu tła na ekranie (jak w rysujObiektyTla) albo null.
    function punktTla(ob, t = teraz()) {
      const p = wgKlucza.get(norm(ob.planeta));
      const u = p && ukladNaEkranie(p);
      if (!u || u.ksiezyc || u.rp < 40) return null;
      if (ob.miejsce === 'pierscien') {
        const r = (pozycja?.orbitalne || []).find((x2) => norm(x2.planeta) === p.klucz);
        if (!r) return null;
        const [px, py] = pozycjaPlanety(p);
        const R = promienPierscienia(r, u) * u.skm;
        return [px + Math.cos(-ob.kat * RAD) * R, py + Math.sin(-ob.kat * RAD) * R];
      }
      return geoNaEkran(p, u, ob.szer, ob.dl, t);
    }

    // Punkt na łuku wielkiego koła z (szer0, dl0) do (szer1, dl1) po ułamku f drogi.
    function geoLuk(a, f) {
      f = Math.max(0, Math.min(1, f));
      const w = (s, d) => [Math.cos(s * RAD) * Math.cos(d * RAD), Math.cos(s * RAD) * Math.sin(d * RAD), Math.sin(s * RAD)];
      const A = w(a.szer0, a.dl0), B = w(a.szer1, a.dl1);
      const kat = Math.acos(Math.max(-1, Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2])));
      if (kat < 1e-6) return [a.szer1, a.dl1];
      const k0 = Math.sin((1 - f) * kat) / Math.sin(kat), k1 = Math.sin(f * kat) / Math.sin(kat);
      const v = [A[0] * k0 + B[0] * k1, A[1] * k0 + B[1] * k1, A[2] * k0 + B[2] * k1];
      return [Math.asin(Math.max(-1, Math.min(1, v[2]))) / RAD, Math.atan2(v[1], v[0]) / RAD];
    }

    // Najkrótszy łuk (stopnie, ze znakiem) — jak doki_luk na serwerze.
    const lukDeg = (od, d) => ((((d - od) % 360) + 540) % 360) - 180;
    // Promień pierścienia (km od środka planety) i planeta lokacji orbitalnej.
    const promienPierscienia = (r, u) => (u ? (u.srednicaKm || 12000) / 2 : 5000) + r.wysokosc_km;

    // Pozycja okrętu w doku orbitalnym albo w locie łukiem do doku: [kąt°, promień km od środka planety].
    function miejsceWDoku(o, t = teraz()) {
      const d = o.dok;
      const p = planetaObiektu(o);
      const u = p && ukladNaEkranie(p);
      const R = (u ? (u.srednicaKm || 12000) / 2 : 5000) + d.wysokosc_km;
      if (d.do && t < d.do && d.kat0 != null && d.r0 != null) {
        const f = Math.max(0, Math.min(1, (t - d.od) / Math.max(1, d.do - d.od)));
        return [d.kat0 + lukDeg(d.kat0, d.kat) * f, d.r0 + (R - d.r0) * f];
      }
      return [d.kat, R];
    }

    // Lokacje orbitalne: pierścień stoczniowy (okrąg w prawdziwej skali), przy dużym zbliżeniu sektory i stanowiska
    // doków — w budowie szkielet ISD, w naprawie sylwetka ISD, wolne zielony nawias.
    function rysujPierscienie() {
      if (skala < PROG_UKLADU) return;
      for (const r of pozycja?.orbitalne || []) {
        const p = wgKlucza.get(norm(r.planeta));
        const u = p && ukladNaEkranie(p);
        if (!u || u.ksiezyc) continue;
        const [px, py] = pozycjaPlanety(p);
        const R = promienPierscienia(r, u) * u.skm;
        if (R < u.rp + 2 || R > 4e6) continue;
        if (px + R < -20 || px - R > szer + 20 || py + R < -20 || py - R > wys + 20) continue;
        c.save();
        c.strokeStyle = 'rgba(190, 205, 220, 0.42)';
        c.lineWidth = Math.max(1, Math.min(8, 30 * u.skm));
        c.beginPath(); c.arc(px, py, R, 0, Math.PI * 2); c.stroke();
        const stDok = 2 * u.skm; // odstęp stanowisk (2 km) w px
        if (R > 120 && stDok < 6) {
          // Sektory doków ciężkich: litera przy środku sektora.
          c.font = `10px ${kroj}`; c.fillStyle = 'rgba(190, 205, 220, 0.7)';
          const sektory = new Map();
          for (const s of r.stanowiska) { const lit = String(s[3]).split('-')[0]; if (!sektory.has(lit)) sektory.set(lit, s[1]); }
          for (const [lit, kat] of sektory) {
            const a = -kat * RAD;
            c.fillRect(px + Math.cos(a) * R - 1.5, py + Math.sin(a) * R - 1.5, 3, 3);
            if (R > 260) napis(c, `Doki ${lit}`, px + Math.cos(a) * (R + 10) - 12, py + Math.sin(a) * (R + 10) + 4);
          }
        }
        if (stDok >= 6) {
          const dl = 0.8 * u.skm; // pół długości ISD (1,6 km) w px
          for (const [id, kat, stan, ozn, postep] of r.stanowiska) {
            const a = -kat * RAD;
            const x = px + Math.cos(a) * R, y = py + Math.sin(a) * R;
            if (x < -dl - 20 || x > szer + dl + 20 || y < -dl - 20 || y > wys + dl + 20) continue;
            const kursS = kat + 90; // ISD równolegle do pierścienia
            c.lineWidth = 1;
            if (stan === 0) { // budowa: szkielet
              c.strokeStyle = 'rgba(255, 200, 120, 0.55)'; c.setLineDash([2, 2]);
              c.beginPath(); sylwetkaOkretu(c, { klasa: 'isd' }, x, y, kursS, dl); c.stroke(); c.setLineDash([]);
            } else if (stan === 1) { // naprawa / zajęte
              c.fillStyle = 'rgba(150, 160, 170, 0.45)'; c.strokeStyle = 'rgba(200, 210, 220, 0.6)';
              c.beginPath(); sylwetkaOkretu(c, { klasa: 'isd' }, x, y, kursS, dl); c.fill(); c.stroke();
            } else { // wolne
              c.strokeStyle = 'rgba(61, 220, 132, 0.75)';
              c.beginPath(); sylwetkaOkretu(c, { klasa: 'isd' }, x, y, kursS, dl * 0.98); c.stroke();
            }
            if (stDok > 40) {
              c.font = `10px ${kroj}`; c.fillStyle = stan === 2 ? 'rgba(61, 220, 132, 0.9)' : 'rgba(200, 210, 220, 0.75)';
              napis(c, `${ozn}${stan === 0 ? ` · budowa ${postep}%` : stan === 1 ? ' · zajęte' : ' · wolne'}`, x + Math.cos(a) * dl * 1.4, y + Math.sin(a) * dl * 1.4);
            }
          }
        }
        if (R > 60 && R < Math.max(szer, wys) * 3) {
          c.font = `10px ${kroj}`; c.fillStyle = 'rgba(190, 205, 220, 0.75)';
          napis(c, r.nazwa, px + R * 0.71 + 6, py + R * 0.71 + 12);
        }
        c.restore();
      }
    }

    // Obiekty tła (huty, fabryki, porty, składy): na powierzchni — w swoich współrzędnych na tarczy planety (obracają
    // się z nią), na pierścieniu — w swoim miejscu. Widać je przy dużym zbliżeniu; napis przy jeszcze większym.
    function rysujObiektyTla() {
      if (skala < PROG_UKLADU) return;
      const t = teraz();
      const KOLORY_TLA = { huta: '#ff9a5a', fabryka: '#ffd27a', terminal: '#8fd0ff', sklad_paliwa: '#ff6b55', port: '#8fd0ff', zaklad: '#c9b6ff' };
      for (const ob of pozycja?.obiekty_tla || []) {
        const p = wgKlucza.get(norm(ob.planeta));
        const u = p && ukladNaEkranie(p);
        if (!u || u.ksiezyc || u.rp < 40) continue;
        const pt = punktTla(ob, t);
        if (!pt) continue;
        const [x, y] = pt;
        if (x < -10 || y < -10 || x > szer + 10 || y > wys + 10) continue;
        c.save(); c.fillStyle = KOLORY_TLA[ob.rodzaj] || '#cccccc'; c.globalAlpha = 0.85;
        c.fillRect(x - 2.5, y - 2.5, 5, 5);
        // Najechany albo wybrany znacznik — jak znacznik statku: pierścień wokół i pogrubiona nazwa.
        const aktywny = najechane?.tlo?.id === ob.id || wybrane?.tlo?.id === ob.id;
        if (aktywny) {
          c.globalAlpha = 1; c.strokeStyle = KOLORY_TLA[ob.rodzaj] || '#cccccc'; c.lineWidth = 1.5;
          c.beginPath(); c.arc(x, y, 10, 0, Math.PI * 2); c.stroke();
          c.font = 'bold 12px monospace'; napis(c, ob.nazwa, x + 10, y - 7);
        } else if (u.rp > 260) { c.font = `10px ${kroj}`; napis(c, ob.nazwa, x + 6, y + 3); }
        c.restore();
      }
    }

    // Ważne miejsca na powierzchni (pozycja.miejsca, scena_miejsca_mapy w api/sceny.php). Pierwsze miejsce okolicy stoi
    // w swoich współrzędnych i obraca się z planetą; sąsiednie — w prawdziwym kierunku od niego, w prawdziwej odległości,
    // a gdy ta jest na ekranie za mała, w kolejności odległości co kilkanaście pikseli.
    const OKOLICA_KM = 150, ODSTEP_MIEJSC = 24, KOLOR_MIEJSCA = '#ffcf6b';
    function rozlozoneMiejsca(p, t = teraz()) {
      const u = (pozycja?.miejsca || []).some((m) => norm(m.planeta) === p.klucz) ? ukladNaEkranie(p) : null;
      if (!u || u.rp < 40) return [];
      const okolice = [];
      for (const m of pozycja.miejsca) {
        if (norm(m.planeta) !== p.klucz) continue;
        const o = okolice.find(([g]) => Math.hypot(m.x - g.x, m.y - g.y) < OKOLICA_KM);
        if (o) o.push(m); else okolice.push([m]);
      }
      const [px, py] = pozycjaPlanety(p);
      return okolice.flatMap(([g, ...reszta]) => {
        const [gx, gy] = geoNaEkran(p, u, g.szer, g.dl, t);
        const d = Math.hypot(gx - px, gy - py) || 1, rx = (gx - px) / d, ry = (gy - py) / d, polnoc = g.szer >= 0 ? -1 : 1;
        let zajete = 0;
        return [{ m: g, x: gx, y: gy, gx, gy }, ...reszta.map((m) => ({ m, km: Math.hypot(m.x - g.x, m.y - g.y) })).sort((a, b) => a.km - b.km).map(({ m, km }) => {
          const e = (m.x - g.x) / (km || 1), n = (m.y - g.y) / (km || 1) * polnoc;   // wschód: przeciwnie do wskazówek zegara
          zajete = Math.max(zajete + ODSTEP_MIEJSC, km * u.skm);
          const x = gx + (e * ry + n * rx) * zajete, y = gy + (-e * rx + n * ry) * zajete;
          const k = Math.min(1, u.rp / (Math.hypot(x - px, y - py) || 1));             // przy brzegu tarczy: po jej krawędzi
          return { m, x: px + (x - px) * k, y: py + (y - py) * k, gx, gy };
        })];
      });
    }
    function miejscePod(sx, sy, promien = 11) {
      let miejsce = null, odl = promien;
      for (const p of new Set((pozycja?.miejsca || []).map((m) => wgKlucza.get(norm(m.planeta))))) {
        for (const r of p ? rozlozoneMiejsca(p) : []) {
          const d = Math.hypot(r.x - sx, r.y - sy);
          if (d < odl) { odl = d; miejsce = r.m; }
        }
      }
      return miejsce;
    }
    function rysujMiejsca() {
      if (skala < PROG_UKLADU || !pozycja?.miejsca?.length) return;
      const t = teraz();
      for (const klucz of new Set(pozycja.miejsca.map((m) => norm(m.planeta)))) {
        const p = wgKlucza.get(klucz);
        for (const { m, x, y, gx, gy } of p ? rozlozoneMiejsca(p, t) : []) {
          if (x < -10 || y < -10 || x > szer + 10 || y > wys + 10) continue;
          const aktywne = najechane?.miejsce?.id === m.id || wybrane?.miejsce?.id === m.id;
          c.save();
          c.strokeStyle = KOLOR_MIEJSCA; c.lineWidth = 1;
          if (x !== gx || y !== gy) { c.globalAlpha = 0.45; c.setLineDash([2, 3]); c.beginPath(); liniaNaEkranie(c, gx, gy, x, y); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }
          c.fillStyle = kolory.tlo; c.lineWidth = 1.5;
          c.beginPath(); c.moveTo(x, y - 5); c.lineTo(x + 5, y); c.lineTo(x, y + 5); c.lineTo(x - 5, y); c.closePath(); c.fill(); c.stroke();
          c.fillStyle = KOLOR_MIEJSCA; c.fillRect(x - 1, y - 1, 2, 2);
          if (aktywne) { c.beginPath(); c.arc(x, y, 10, 0, Math.PI * 2); c.stroke(); }
          c.font = `${aktywne ? 'bold ' : ''}11px ${kroj}`;
          napis(c, m.nazwa, x + 9, y + 4, { waga: 2, odstep: 9, przypiety: aktywne });
          c.restore();
        }
      }
    }
    // Widok z okna miejsca, nowa karta przeglądarki (tylko MG).
    const przyciskOkna = (m, tekst) => h('button.przycisk.maly', { type: 'button', onclick: () => {
      const url = new URL('../../gm/mostek.html', import.meta.url); url.searchParams.set('miejsce', String(m.id));
      window.open(url, '_blank', 'noopener');
    } }, tekst);
    // Karta planety albo księżyca: miejsca z mapy i — dla MG — widoki z okien.
    function sekcjaMiejsc(p) {
      const lista = (pozycja?.miejsca || []).filter((m) => norm(m.planeta) === p.klucz);
      const okna = h('div');
      if (czyGM()) api('mg_widoki', undefined, { planeta: p.nazwa }).then((d) => {
        if (d.miejsca?.length) okna.append(h('div.mapa-statki', h('div.slaby.maly-tekst', 'Widok z okna'), d.miejsca.map((m) => przyciskOkna(m, m.nazwa))));
      }).catch(() => {});
      return h('div', lista.length ? h('div.mapa-statki', h('div.slaby.maly-tekst', 'Miejsca'),
        lista.map((m) => h('button.przycisk.drugi.maly', { type: 'button', onclick: () => wybierz({ miejsce: m }) }, m.nazwa))) : null, okna);
    }

    // Klucze myśliwców i promów (api/klucze.php): trasa zaplanowana przez serwer (km od słońca w czasie gry),
    // po dolocie krążenie wokół celu. W locie pozycja dociągana do celu widocznego na mapie (szyk, miejsce
    // na orbicie), żeby przy dolocie nie było skoku. Widać je w widoku układu; krążące tuż przy okręcie (okrąg
    // poniżej 6 px) chowają się w jego znaczniku.
    function ukladKlucza(k) {
      const p = P.find((x) => Math.abs(x.x - k.uklad[0]) < 1e-3 && Math.abs(x.y - k.uklad[1]) < 1e-3 && !cyklPlanety(x)?.macierz);
      const u = p && ukladNaEkranie(p);
      return u && !u.ksiezyc ? u : null;
    }
    function punktKlucza(k, t = teraz()) {
      const tr = k.trasa;
      if (!tr?.length || t < tr[0][0]) return null;
      const u = ukladKlucza(k);
      if (!u) return null;
      const naEkr = (kx, ky) => [u.sx + kx * u.skm, u.sy - ky * u.skm];
      const n = tr.length - 1;
      const cel = k.po ? obiektyMapy.find((o) => o.id === k.po.id) : null;
      const celPt = cel && !naPokladzie(cel) ? punktObiektu(cel) : null;
      if (t < tr[n][0]) {
        let i = 0;
        while (i < n - 1 && t > tr[i + 1][0]) i++;
        const f = (t - tr[i][0]) / Math.max(1, tr[i + 1][0] - tr[i][0]);
        let [x, y] = naEkr(tr[i][1] + (tr[i + 1][1] - tr[i][1]) * f, tr[i][2] + (tr[i + 1][2] - tr[i][2]) * f);
        if (celPt) {
          const [ex, ey] = naEkr(tr[n][1] - k.po.r, tr[n][2]);
          const g = (t - tr[0][0]) / Math.max(1, tr[n][0] - tr[0][0]);
          x += (celPt[0] - ex) * g; y += (celPt[1] - ey) * g;
        }
        return [x, y];
      }
      if (celPt) {
        const a = (2 * Math.PI * (t - tr[n][0])) / (k.po.okres || 120);
        return [celPt[0] + Math.cos(a) * k.po.r * u.skm, celPt[1] - Math.sin(a) * k.po.r * u.skm];
      }
      return naEkr(tr[n][1], tr[n][2]);
    }
    const kluczPrzyOkrecie = (k, t = teraz()) => {
      const tr = k.trasa, u = ukladKlucza(k);
      return !!(u && k.po && tr?.length && t >= tr.at(-1)[0] && k.po.r * u.skm < 6);
    };
    function rysujKlucze() {
      if (skala < PROG_UKLADU || !klucze.length) return;
      const t = teraz();
      for (const k of klucze) {
        if (kluczPrzyOkrecie(k, t)) continue;
        const pt = punktKlucza(k, t);
        if (!pt) continue;
        const [x, y] = pt;
        if (x < -20 || y < -20 || x > szer + 20 || y > wys + 20) continue;
        const wczesniej = punktKlucza(k, t - 1) || pt;
        const kurs = Math.atan2(-(y - wczesniej[1]), x - wczesniej[0]) / RAD;
        const kolor = k.rodzaj === 'lambda' ? '#ffd27a' : '#8fe8ff';
        const aktywny = najechane?.obiekt?.id === k.okret_id || wybrane?.obiekt?.id === k.okret_id;
        c.save(); c.fillStyle = kolor; c.globalAlpha = aktywny ? 1 : 0.85;
        c.beginPath(); strzalka(c, x, y, kurs, 5); c.fill();
        if (aktywny || (k.po && k.po.r * (ukladKlucza(k)?.skm || 0) > 40)) {
          c.font = `10px ${kroj}`; napis(c, `${k.nazwa} · ${k.rozkaz_opis}`, x + 7, y - 5);
        }
        c.restore();
      }
    }

    // Klucze okrętu na karcie: hangar, start z taśmociągu, lista kluczy w locie i rozkaz dla zaznaczonych.
    function sekcjaKluczy(o) {
      const sekcja = h('section.mapa-obiekt-flota', { hidden: true });
      const rysuj = (d) => {
        const ht = d.hangar.tie, hl = d.hangar.lambda;
        const info = h('small.slaby');
        const odmiana = (n) => (n === 1 ? 'klucz' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'klucze' : 'kluczy');
        const wypusc = (rodzaj, ile, napisPrz) => h('button.przycisk.maly', { type: 'button', disabled: ile < 1, onclick: async () => {
          try {
            const w = await api('mapa_klucz_start', { obiekt_id: o.id, rodzaj, zaloga: zaloga.value });
            const kto = (w.zaloga || []).map((p) => `${p.imie} (${p.ranga_opis}, poz. ${p.poziom})`).join(', ');
            await odswiezKlucze(); wczytaj(`${w.nazwa} startuje z taśmociągu ${czasGry(w.start)}.${kto ? ` Załoga: ${kto}.` : ''}`);
          } catch (e) { info.textContent = e.message; }
        } }, napisPrz);
        const lista = h('ul.mapa-klucze-lista', d.klucze.map((k) => h('li',
          h('span', `${k.nazwa} · ${k.maszyny} ${k.rodzaj === 'lambda' ? 'Lambda' : 'TIE'}`),
          h('span.slaby', `${k.rozkaz_opis}${k.cel ? ` · ${k.cel}` : ''}${k.trasa?.[0]?.[0] > teraz() ? ` · start ${czasGry(k.trasa[0][0])}` : ''}`),
          k.zaloga?.length ? h('span.slaby', `załoga: ${opisZalogi(k.zaloga)}`) : null,
          k.skan ? h('span.slaby' + (k.skan.stan === 'udany' ? '.mapa-skan-udany' : ''), k.skan.stan === 'trwa'
            ? `skan z bliska${k.skan.koniec ? ` · wynik ${czasGry(k.skan.koniec)}` : ''}` : `skan ${k.skan.stan}: ${k.skan.opis || ''}`) : null,
          h('input', { type: 'checkbox', value: String(k.id), 'aria-label': k.nazwa }))));
        const rozkaz = h('select', Object.entries(d.rozkazy || {}).map(([v, n]) => h('option', { value: v }, n)));
        const opcjaCelu = (x) => h('option', { value: String(x.id) }, `${x.nazwa}${x.klasa ? ` · ${x.klasa}` : ''}`);
        const celeJ = (d.cele || []).filter((x) => !x.npc), celeN = (d.cele || []).filter((x) => x.npc);
        const cel = h('select', h('option', { value: '' }, 'Wybierz okręt'),
          celeJ.length ? h('optgroup', { label: 'Jednostki' }, celeJ.map(opcjaCelu)) : null,
          celeN.length ? h('optgroup', { label: 'Pozostały ruch' }, celeN.map(opcjaCelu)) : null);
        const zaloga = h('select', [['automat', 'automat (standardowi, potem kadeci)'], ['as', 'asy'], ['standard', 'standardowi'], ['kadet', 'kadeci']]
          .map(([v, n]) => h('option', { value: v }, n)));
        const p = d.piloci;
        const rangi = p ? ['as', 'standard', 'kadet'].filter((r) => p.rangi[r]).map((r) => `${p.rangi[r].opis} ${p.rangi[r].ile} (×${String(p.rangi[r].mnoznik).replace('.', ',')})`).join(' · ') : '';
        const piloci = p ? h('section.mapa-obiekt-flota', h('strong', 'Piloci'),
          h('small', `Na pokładzie: ${p.razem} · w locie: ${p.w_locie}. ${rangi}. W nawiasie mnożnik zdobywania doświadczenia.`),
          h('ul.mapa-klucze-lista', (p.najlepsi || []).map((x) => h('li', h('span', x.imie),
            h('span.slaby', `${x.ranga} · poziom ${x.poziom} · ${x.xp} PD${x.w_locie ? ' · w locie' : ''}`))))) : null;
        const polCelu = h('label.maly-tekst', 'Cel', cel);
        const bezCelu = () => { polCelu.hidden = ['patrol', 'powrot'].includes(rozkaz.value); };
        rozkaz.addEventListener('change', bezCelu); bezCelu();
        const wydaj = h('button.przycisk.maly', { type: 'button', onclick: async () => {
          const ids = [...lista.querySelectorAll('input:checked')].map((x) => Number(x.value));
          if (!ids.length) { info.textContent = 'Zaznacz klucze na liście.'; return; }
          wydaj.disabled = true;
          try {
            const w = await api('mapa_klucz_rozkaz', { klucze: ids, rozkaz: rozkaz.value, cel_obiekt_id: Number(cel.value) || null });
            await odswiezKlucze(); wczytaj(`Rozkaz przyjęty · dolot ${czasGry(w.dolot)}.`);
          } catch (e) { info.textContent = e.message; wydaj.disabled = false; }
        } }, 'Wydaj rozkaz zaznaczonym');
        wyczysc(sekcja).append(h('strong', 'Klucze myśliwców'),
          h('small', `W hangarze: ${ht.w_hangarze} ${odmiana(ht.w_hangarze)} TIE${hl.razem ? ` · ${hl.w_hangarze} ${odmiana(hl.w_hangarze)} Lambda` : ''} · w locie: ${ht.w_locie + hl.w_locie}. Klucz = 4 maszyny, taśmociąg: jeden klucz na minutę, zasięg operacyjny 1 mln km.`),
          p ? h('label.maly-tekst', 'Załoga', zaloga) : null,
          h('div.mapa-klucze-start', ht.razem ? wypusc('tie', ht.w_hangarze, `Wypuść klucz TIE (${ht.w_hangarze})`) : null,
            hl.razem ? wypusc('lambda', hl.w_hangarze, `Wypuść Lambdy (${hl.w_hangarze})`) : null),
          d.klucze.length ? lista : null,
          d.klucze.length ? h('label.maly-tekst', 'Rozkaz', rozkaz) : null,
          d.klucze.length ? polCelu : null,
          d.klucze.length ? wydaj : null,
          info);
        pilociEl?.remove();
        pilociEl = piloci;
        if (piloci) sekcja.after(piloci);
      };
      let pilociEl = null;
      const opisZalogi = (z) => {
        const ile = (r) => z.filter((x) => x.ranga === r).length;
        const sr = Math.round(z.reduce((s, x) => s + x.poziom, 0) / z.length);
        return [['as', 'as', 'asy'], ['standard', 'standardowy', 'standardowi'], ['kadet', 'kadet', 'kadeci']]
          .filter(([r]) => ile(r)).map(([r, j, m]) => `${ile(r)} ${ile(r) === 1 ? j : m}`).join(', ') + ` · śr. poziom ${sr}`;
      };
      const wczytaj = (komunikat) => api('mapa_klucze_okretu', undefined, { obiekt: o.id }).then((d) => {
        if (!d.mozna || !d.hangar || (!d.hangar.tie.razem && !d.hangar.lambda.razem)) return;
        sekcja.hidden = false;
        rysuj(d);
        if (komunikat) sekcja.querySelector('small.slaby:last-child').textContent = komunikat;
      }).catch(() => {});
      wczytaj();
      return sekcja;
    }
    async function odswiezKlucze() {
      try { klucze = (await api('mapa_klucze')).klucze || []; } catch { /* bez migracji 066 — bez kluczy */ }
    }

    function rysujUklady(czas) {
      if (skala < PROG_UKLADU) return;
      const [cxp, cyp] = naMape(szer / 2, wys / 2);
      const zasieg = 2 * Math.max(szer, wys);
      // Na ekranie (z zapasem); przy rzeczywistej skali ciała daleko poza ekranem pomijamy (i ogromne okręgi).
      const widac = (x, y, r) => x + r > -20 && x - r < szer + 20 && y + r > -20 && y - r < wys + 20;
      const OKRAG_MAKS = 2e5;
      const narysowane = new Set(); // planety jednego układu mają wspólne słońce i krawędź: rysujemy je raz
      for (const p of P) {
        const [sx0, sy0] = naEkran(p.x, p.y);
        // układ blisko ekranu albo kamera w jego wnętrzu (rzeczywista skala: słońce daleko poza ekranem)
        if (Math.hypot(sx0 - szer / 2, sy0 - wys / 2) > zasieg && Math.hypot(p.x - cxp, p.y - cyp) > 3e-3) continue;
        const u = ukladNaEkranie(p);
        if (!u || u.ksiezyc) continue; // księżyc rysuje układ planety macierzystej
        const { R, rp, sx, sy, px, py, skm } = u;
        if (u.blackHole) {
          if (!widac(sx, sy, 24)) continue;
          c.save(); c.strokeStyle = 'rgba(255, 145, 75, 0.78)'; c.lineWidth = 3; c.beginPath(); c.ellipse(sx, sy, 19, 7, -0.35, 0, Math.PI * 2); c.stroke();
          c.fillStyle = '#050608'; c.beginPath(); c.arc(sx, sy, 8, 0, Math.PI * 2); c.fill(); c.strokeStyle = 'rgba(255, 208, 135, 0.9)'; c.lineWidth = 1; c.beginPath(); c.arc(sx, sy, 8, 0, Math.PI * 2); c.stroke(); c.restore();
          c.font = '11px ' + kroj; c.fillStyle = kolory.tekst; napis(c, p.nazwa, sx + 13, sy - 12); continue;
        }
        const pierwsza = !narysowane.has(`${p.x}|${p.y}`);
        narysowane.add(`${p.x}|${p.y}`);
        // brzeg całego układu (przerywany okrąg) — tam kończy się skok „krawędź układu”
        if (pierwsza && u.Rbrzeg < OKRAG_MAKS) {
          c.save(); c.strokeStyle = 'rgba(160, 200, 220, 0.18)'; c.setLineDash([3, 7]); c.lineWidth = 1;
          c.beginPath(); c.arc(sx, sy, u.Rbrzeg, 0, Math.PI * 2); c.stroke(); c.restore();
          if (u.Rbrzeg < Math.max(szer, wys) * 2) { c.font = `10px ${kroj}`; c.fillStyle = kolory.slaby; napis(c, 'krawędź układu', sx + u.Rbrzeg * 0.71 + 4, sy - u.Rbrzeg * 0.71); }
        }
        // słońca układu w prawdziwej wielkości (z promienia gwiazdy), najmniej kilka pikseli; łuna dookoła
        if (pierwsza) (u.cykl.gwiazdy?.length ? u.cykl.gwiazdy : [{ rgb: [255, 244, 225], rozmiar: 1, typ: 'G' }]).forEach((gw, i) => {
          const [cr, cg, cb] = gw.rgb;
          const rReal = (gw.promien_km || PROMIEN_GWIAZDY_KM[gw.typ] || 696000) * skm;
          const rs = Math.max(minimalnyPromienGwiazdy(gw), rReal);
          const odstep = i ? Math.max(rs * 3, rReal * 8) : 0;
          const gx = sx + Math.cos(i * 2.4) * odstep, gy = sy + Math.sin(i * 2.4) * odstep;
          if (!widac(gx, gy, Math.max(rs * 1.6, rs + 6)) || rs > 1e7) return;
          c.save();
          c.globalAlpha *= wygladZblizenia(14, 40, u.Rbrzeg);
          rysujPowierzchnieGwiazdy(c, gw, gx, gy, rs, czas, p.x + '|' + p.y + '|' + i);
          c.restore();
        });
        // Nazwa układu przy słońcu (np. Havis, Yavin; migracja 143) — tylko gdy układ ją ma; pod gwiazdą, po prawej.
        if (pierwsza && u.cykl.uklad) {
          const gw = u.cykl.gwiazdy?.[0] || { rozmiar: 1, typ: 'G' };
          const rs = Math.max(minimalnyPromienGwiazdy(gw), (gw.promien_km || PROMIEN_GWIAZDY_KM[gw.typ] || 696000) * skm);
          const d = Math.min(rs, szer, wys) * 0.71;
          if (widac(sx + d, sy + d, 40)) { c.font = `11px ${kroj}`; c.fillStyle = kolory.akcent; napis(c, u.cykl.uklad, sx + d + 5, sy + d + 14); }
        }
        if (R < OKRAG_MAKS) { c.strokeStyle = 'rgba(160, 200, 220, 0.22)'; c.lineWidth = 1; c.beginPath(); c.arc(sx, sy, R, 0, Math.PI * 2); c.stroke(); }
        // księżyce: prawdziwe promienie obiegu i średnice (kropki najmniej 2 px)
        u.u.ksiezyce.forEach((k) => {
          const rk = (k.promien_km || 400000) * skm, a = -k.kat * RAD;
          const mr = Math.max(PLANETA_MIN_PX - 1, (k.srednica_km || u.srednicaKm * 0.27) / 2 * skm);
          if (rk < rp + mr + 2) return; // przy oddaleniu księżyc schowany w kropce planety
          const mx = px + Math.cos(a) * rk, my = py + Math.sin(a) * rk;
          if (rk < OKRAG_MAKS) { c.strokeStyle = 'rgba(160, 190, 220, 0.14)'; c.beginPath(); c.arc(px, py, rk, 0, Math.PI * 2); c.stroke(); }
          if (!widac(mx, my, mr)) return;
          // Dzień i noc: oświetlona połowa od strony słońca (kierunek z księżyca na słońce na ekranie), reszta w cieniu.
          const ak = Math.atan2(u.sy - my, u.sx - mx);
          const profil = profilPlanety(k.nazwa);
          if (mr >= 10) {
            c.drawImage(tarczaPlanety(k.nazwa, profil || 'ksiezyc', mr, ak, czas), mx - mr, my - mr, mr * 2, mr * 2);
          } else {
            c.fillStyle = '#1b2230'; c.beginPath(); c.arc(mx, my, mr, 0, Math.PI * 2); c.fill();
            c.fillStyle = '#b3c2d1'; c.beginPath(); c.arc(mx, my, mr, ak - Math.PI / 2, ak + Math.PI / 2); c.closePath(); c.fill();
          }
          if (!profil && mr >= 18) { c.font = `10px ${kroj}`; c.fillStyle = kolory.slaby; napis(c, 'brak danych wizualnych', mx + mr + 4, my + 11); }
          // Cień planety: przy słońcu, planecie i księżycu w jednej linii cała tarcza ciemna.
          if (k.cien > 0.01) { c.fillStyle = `rgba(27, 34, 48, ${(0.97 * k.cien).toFixed(3)})`; c.beginPath(); c.arc(mx, my, mr + 0.5, 0, Math.PI * 2); c.fill(); }
          if (mr >= 6) { c.strokeStyle = 'rgba(179, 194, 209, 0.35)'; c.lineWidth = 1; c.beginPath(); c.arc(mx, my, mr, 0, Math.PI * 2); c.stroke(); }
          if (rk > 30) { c.font = `11px ${kroj}`; c.fillStyle = kolory.slaby; napis(c, k.nazwa, mx + mr + 4, my - mr - 2); }
        });
        // planeta: oświetlona połowa od strony słońca
        if (!widac(px, py, rp)) continue;
        const as = -u.u.katSlonca * RAD;
        const profil = profilPlanety(p.nazwa);
        if (profil && rp >= 10) {
          c.drawImage(tarczaPlanety(p.nazwa, profil, rp, as, czas), px - rp, py - rp, rp * 2, rp * 2);
        } else {
          c.fillStyle = '#1b2433'; c.beginPath(); c.arc(px, py, rp, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#6fa8d8'; c.beginPath(); c.arc(px, py, rp, as - Math.PI / 2, as + Math.PI / 2); c.closePath(); c.fill();
        }
        if (!profil && rp >= 18) {
          c.font = `10px ${kroj}`; c.fillStyle = kolory.slaby;
          napis(c, 'brak danych wizualnych', px + rp * .71 + 5, py - rp * .71 + 10);
        }
        c.font = `11px ${kroj}`; c.fillStyle = kolory.tekst;
        napis(c, p.nazwa, px + Math.min(rp, szer) * 0.71 + 5, py - Math.min(rp, wys) * 0.71 - 3);
      }
    }
    // Studnia grawitacyjna wybranego ciała (klik w planetę, księżyc albo gwiazdę): prawdziwy promień z serwera gry
    // (floty_studnie: gwiazda 20 promieni, planeta i księżyc 30). Z daleka studnia ma ułamek piksela — wtedy krąg jest
    // tylko symbolem, a napis podaje wielkość.
    function rysujStudnieWybranego(g) {
      const p = wybrane?.planeta || wybrane?.gwiazda;
      const cykl = p && cyklPlanety(p);
      if (!cykl || p.typCiala === 'czarna_dziura') return;
      const u = ukladNaEkranie(p), slonce = !!wybrane.gwiazda;
      const km = slonce
        ? Math.max(...(cykl.gwiazdy?.length ? cykl.gwiazdy : [{}]).map((gw) => Number(gw.promien_km || PROMIEN_GWIAZDY_KM[gw.typ] || 696000))) * 20
        : Number(cykl.srednica_km || 12000) / 2 * 30;
      const [x, y] = u ? (slonce ? [u.sx, u.sy] : [u.px, u.py]) : naEkran(p.x, p.y);
      const rPraw = km * pxNaKm(), symbol = rPraw < 18, r = symbol ? 18 : rPraw;
      const przek = Math.hypot(szer, wys), dx = szer / 2 - x, dy = wys / 2 - y, d = Math.hypot(dx, dy);
      if (d - r > przek / 2) return; // cała studnia poza ekranem
      g.save();
      g.strokeStyle = 'rgba(255,110,100,.9)'; g.fillStyle = 'rgba(255,110,100,.07)'; g.lineWidth = 1.4; g.setLineDash(symbol ? [2, 4] : [6, 5]);
      if (r < przek * 2) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.stroke(); }
      else {
        // Wielki krąg: tylko łuk przy ekranie (miliony przerywanych kresek poza nim zatykałyby przeglądarkę).
        if (d < r - przek / 2) g.fillRect(0, 0, szer, wys); // cały ekran w studni
        else {
          const a = Math.atan2(dy, dx), pol = Math.min(Math.PI, przek / r), luk = new Path2D(), wnetrze = new Path2D();
          const punkt = (sciezka, b, rb) => sciezka.lineTo(x + Math.cos(b) * rb, y + Math.sin(b) * rb);
          for (let i = 0; i <= 48; i++) { const b = a + pol * (i / 24 - 1); punkt(luk, b, r); punkt(wnetrze, b, r); }
          punkt(wnetrze, a + pol, r - przek * 1.5); punkt(wnetrze, a - pol, r - przek * 1.5);
          g.fill(wnetrze); g.stroke(luk);
        }
      }
      g.setLineDash([]); g.font = `12px ${kroj}`; g.fillStyle = 'rgba(255,150,140,1)'; g.textAlign = 'center';
      // Napis nad kręgiem; gdy góra kręgu wychodzi poza ekran — u góry ekranu (okręgu i tak nie widać w całości).
      const tekst = `Studnia grawitacyjna: ${odlKm(km)}${symbol ? ' (krąg poza skalą)' : ''}`;
      const pol = g.measureText(tekst).width / 2 + 8;
      napis(g, tekst, Math.max(pol, Math.min(szer - pol, x)), Math.max(84, Math.min(wys - 8, y - r - 7)));
      g.restore();
    }
    // Podgląd obliczonego skoku: przerywane obwiednie studni i linia przewidywanego przelotu.
    function rysujPlanSkoku(g) {
      const plan = podgladTrasy;
      if (!plan) return;
      const podglad = plan.wynik;
      // Mapa planet nie ma identyfikatorów SQL; kluczem jest nazwa planety.
      const cele = new Set();
      const dodajCialo = (p) => { if (p?.klucz) cele.add(p.klucz); };
      const nazwaCelu = plan.dane.cel_planeta || podglad?.cel?.planeta || (!('x' in plan.dane) ? planSkoku?.planeta : '') || '';
      let cel = wgKlucza.get(norm(nazwaCelu));
      if (!cel) {
        const xCel = Number(plan.dane.x ?? podglad?.cel?.x), yCel = Number(plan.dane.y ?? podglad?.cel?.y);
        if (Number.isFinite(xCel) && Number.isFinite(yCel)) {
          const system = P.find((p) => Math.hypot(p.x - xCel, p.y - yCel) < STREFA_UKLADU_PC);
          cel = system && (P.find((p) => p.x === system.x && p.y === system.y && !cyklPlanety(p)?.macierz) || system);
        }
      }
      dodajCialo(cel);
      const ids = plan.dane.jednostki || [];
      const jednostkiStartu = new Set(ids.map(Number));
      (podglad?.jednostki || []).forEach((j) => { if (j.id != null) jednostkiStartu.add(Number(j.id)); });
      jednostkiStartu.forEach((id) => {
        const o = obiektyMapy.find((x) => Number(x.id) === Number(id));
        dodajCialo(o && planetaObiektu(o));
      });
      for (const klucz of [...cele]) {
        const p = wgKlucza.get(klucz);
        const rodzic = p && cyklPlanety(p)?.macierz ? wgKlucza.get(norm(cyklPlanety(p).macierz.nazwa)) : null;
        dodajCialo(rodzic);
      }
      // Studnie ciał są widoczne już podczas planowania na mapie galaktyki.
      // Na małych skalach stosujemy minimalną średnicę symbolu; po zbliżeniu
      // koło pokazuje rzeczywisty promień używany przez komputer (20/30 promieni).
      const systemyPodgladu = new Map();
      for (const klucz of cele) {
        const p = wgKlucza.get(klucz);
        const cykl = p && cyklPlanety(p);
        const rodzic = cykl?.macierz ? wgKlucza.get(norm(cykl.macierz.nazwa)) : p;
        if (rodzic) systemyPodgladu.set(`${rodzic.x}|${rodzic.y}`, rodzic);
      }
      g.save(); g.setLineDash([5, 5]); g.lineWidth = 1.4;
      for (const root of systemyPodgladu.values()) {
        const cyklSystemu = cyklPlanety(root);
        if (!cyklSystemu) continue;
        const skm = skala / KM_NA_PC;
        const gwiazdy = cyklSystemu.gwiazdy?.length ? cyklSystemu.gwiazdy : [{ promien_km: PROMIEN_GWIAZDY_KM.G }];
        const rSlonca = Math.max(...gwiazdy.map((gw) => Number(gw.promien_km || PROMIEN_GWIAZDY_KM[gw.typ] || 696000))) * 20 * skm;
        const [sx, sy] = naEkran(root.x, root.y, 0, 0);
        g.strokeStyle = 'rgba(255,190,90,.88)'; g.beginPath(); g.arc(sx, sy, Math.max(5, rSlonca), 0, Math.PI * 2); g.stroke();
        for (const p of P) {
          if (p.x !== root.x || p.y !== root.y) continue;
          const cykl = cyklPlanety(p), k = kmWUkladzie(p);
          if (!cykl || !k) continue;
          const [px, py] = naEkran(root.x, root.y, k[0], k[1]);
          const promien = Number(cykl.srednica_km || p.srednica || 12000) / 2 * 30 * skm;
          g.strokeStyle = cykl.macierz ? 'rgba(255,110,100,.62)' : 'rgba(255,110,100,.82)';
          g.beginPath(); g.arc(px, py, Math.max(cykl.macierz ? 3 : 5, promien), 0, Math.PI * 2); g.stroke();
        }
      }
      // W galaktycznym widoku komputer traktuje układ jako studnię o promieniu
      // STREFA_UKLADU_PC. Zaznacz te strefy na przewidywanej linii skoku — także
      // dla układów pośrednich, które wcześniej w ogóle nie dostawały obwiedni.
      if (plan.typ === 'skok') {
        const celX = Number(plan.dane.x ?? podglad?.cel?.x ?? cel?.x);
        const celY = Number(plan.dane.y ?? podglad?.cel?.y ?? cel?.y);
        if (Number.isFinite(celX) && Number.isFinite(celY)) {
          const starty = [...jednostkiStartu].map((id) => obiektyMapy.find((o) => Number(o.id) === id))
            .filter((o) => o?.x != null && o?.y != null && Number.isFinite(Number(o.x)) && Number.isFinite(Number(o.y)))
            .map((o) => [Number(o.x), Number(o.y)]);
          const zablokowane = new Map();
          for (const p of P) {
            const klucz = `${p.x}|${p.y}`;
            if (zablokowane.has(klucz) || p.x < Math.min(celX, ...starty.map((z) => z[0])) - STREFA_UKLADU_PC
              || p.x > Math.max(celX, ...starty.map((z) => z[0])) + STREFA_UKLADU_PC
              || p.y < Math.min(celY, ...starty.map((z) => z[1])) - STREFA_UKLADU_PC
              || p.y > Math.max(celY, ...starty.map((z) => z[1])) + STREFA_UKLADU_PC) continue;
            const trafia = starty.some(([x, y]) => {
              const dx = celX - x, dy = celY - y, l2 = dx * dx + dy * dy;
              const t = l2 ? Math.max(0, Math.min(1, ((p.x - x) * dx + (p.y - y) * dy) / l2)) : 0;
              return Math.hypot(p.x - (x + dx * t), p.y - (y + dy * t)) <= STREFA_UKLADU_PC;
            });
            if (trafia) zablokowane.set(klucz, p);
          }
          g.save(); g.setLineDash([3, 5]); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,190,90,.72)';
          for (const p of zablokowane.values()) {
            const [x, y] = naEkran(p.x, p.y);
            g.beginPath(); g.arc(x, y, Math.min(2 * Math.hypot(szer, wys), Math.max(6, STREFA_UKLADU_PC * skala)), 0, Math.PI * 2); g.stroke();
          }
          g.restore();
        }
      }
      g.setLineDash([]); g.restore();
      const punktCelu = () => {
        const celObiekt = obiektyMapy.find((o) => Number(o.id) === Number(plan.dane.cel_obiekt_id));
        if (celObiekt) return punktObiektu(celObiekt);
        if (cel && (plan.dane.cel_planeta || Number.isFinite(Number(plan.dane.x ?? c.x)))) return pozycjaPlanety(cel);
        const c = podglad?.cel || {};
        const x = Number(plan.dane.x ?? c.x), y = Number(plan.dane.y ?? c.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return cel ? pozycjaPlanety(cel) : null;
        const kx = plan.dane.kx ?? c.k?.[0], ky = plan.dane.ky ?? c.k?.[1];
        return kx != null && ky != null ? naEkran(x, y, Number(kx), Number(ky)) : naEkran(x, y);
      };
      const trasy = podglad?.jednostki || [];
      if (trasy.length) for (const j of trasy) {
        const jednostka = obiektyMapy.find((o) => j.id != null && Number(o.id) === Number(j.id))
          || obiektyMapy.find((o) => norm(o.nazwa) === norm(j.nazwa));
        let a = jednostka ? punktObiektu(jednostka) : null, b;
        // Lot na orbitę ciała: trasa względem ciała (j.rama) — rysowana przy ciele teraz.
        const o0 = j.rama ? kmWUkladzie(wgKlucza.get(norm(j.rama))) || [0, 0] : [0, 0];
        const przes = (p) => (p ? [Number(p[0]) + o0[0], Number(p[1]) + o0[1]] : p);
        const k0 = przes(j.trasa_k0 || j.k0), k1 = przes(j.trasa_k1 || j.k1);
        const przew = trasaPlanu(plan, j);
        const trasa = przew ? przew.punkty.map((p) => naEkran(Number(j.x0), Number(j.y0), p[0], p[1]))
          : Array.isArray(j.trasa_k) && j.trasa_k.length >= 2
          ? j.trasa_k.map((p) => przes(p)).map((p) => naEkran(Number(j.x0), Number(j.y0), p[0], p[1])) : null;
        if (trasa) a = trasa[0];
        if (!a) a = k0 ? naEkran(Number(j.x0), Number(j.y0), Number(k0[0]), Number(k0[1])) : naEkran(Number(j.x0), Number(j.y0));
        b = przew || (trasa && j.rama) ? trasa.at(-1) : punktCelu();
        if (plan.typ === 'skok' && cel && plan.dane.cel_planeta && j.kurs_wejscia != null && ['bliska', 'srednia', 'daleka'].includes(plan.dane.wariant)) {
          // Koniec skoku: miejsce na wybranej orbicie, po stronie nadlotu (kąt z serwera).
          const kCel = kmWUkladzie(cel), Rc = (Number(cyklPlanety(cel)?.srednica_km) || 12000) / 2;
          if (kCel) b = naEkran(cel.x, cel.y, ...Nav.punktOrbity(kCel, Rc, plan.dane.wariant, Number(j.kurs_wejscia) + 180));
        }
        // „Doleć i skocz”: skok zaczyna się w punkcie skoku, nie w bieżącym miejscu jednostki.
        const skad = a;
        if (plan.typ === 'skok' && j.doleci && k0) a = naEkran(Number(j.x0), Number(j.y0), k0[0], k0[1]);
        if (!b && k0 && k1) b = naEkran(Number(j.x0), Number(j.y0), Number(k1[0]), Number(k1[1]));
        if (!b && Number.isFinite(Number(j.x1)) && Number.isFinite(Number(j.y1))) b = naEkran(Number(j.x1), Number(j.y1));
        if (!b) continue;
        g.strokeStyle = j.kolizja ? '#ff5a4f' : '#a6adb5'; g.fillStyle = g.strokeStyle; g.lineWidth = 2;
        g.setLineDash([6, 6]);
        g.beginPath();
        if (trasa) for (let i = 0; i < trasa.length - 1; i++) liniaNaEkranie(g, trasa[i][0], trasa[i][1], trasa[i + 1][0], trasa[i + 1][1]);
        else { if (skad !== a) liniaNaEkranie(g, skad[0], skad[1], a[0], a[1]); liniaNaEkranie(g, a[0], a[1], b[0], b[1]); }
        g.stroke();
        g.setLineDash([]);
        for (const [x, y] of [a, b]) { g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); }
      }
      else {
        const b = punktCelu();
        if (b) for (const id of ids) {
          const o = obiektyMapy.find((x) => Number(x.id) === Number(id));
          if (!o) continue;
          const a = punktObiektu(o);
          g.strokeStyle = '#a6adb5'; g.fillStyle = g.strokeStyle; g.lineWidth = 2; g.setLineDash([6, 6]);
          g.beginPath(); liniaNaEkranie(g, a[0], a[1], b[0], b[1]); g.stroke(); g.setLineDash([]);
          g.beginPath(); g.arc(b[0], b[1], 4, 0, Math.PI * 2); g.fill();
        }
      }
      g.restore();
    }

    // Połowa długości okrętu na ekranie (px), gdy przerasta znacznik; inaczej null.
    function rozmiarNaEkranie(o) {
      if (!o || o.typ === 'postac' || !['statek', 'jednostka'].includes(o.typ) && !o.dlugosc_m) return null;
      const r = (dlugoscOkretu(o) / 2000) * (skala / KM_NA_PC);
      return r > 8 ? r : null;
    }

    // Flota w jednym miejscu: albo jeden znacznik floty (glowny + liczba), albo osobne jednostki — nigdy oba.
    // Przy planecie rozwija się od progu zbliżenia; w przestrzeni, gdy szyk na ekranie przekracza kilka pikseli.
    function grupaZwinieta(o) {
      if (!o?.flota || o.typ === 'postac' || wNadprzestrzeni(o) || postepLotu(o) != null) return null;
      const p = planetaObiektu(o);
      if (p) {
        if (o.flota.szyk ? odstepSzyku(o) * (skala / KM_NA_PC) >= 12 : skala >= PROG_ROZWINIECIA) return null;
        const czlonkowie = obiektyMapy.filter((x) => x.flota?.kod === o.flota.kod && x.typ !== 'postac'
          && planetaObiektu(x) === p && !wNadprzestrzeni(x) && postepLotu(x) == null);
        return { glowny: czlonkowie[0]?.id === o.id, ile: czlonkowie.length };
      }
      const czlonkowie = obiektyMapy.filter((x) => x.flota?.kod === o.flota.kod && x.typ !== 'postac' && !naPokladzie(x)
        && !planetaObiektu(x) && !wNadprzestrzeni(x) && postepLotu(x) == null
        && x.x === o.x && x.y === o.y && String(x.uklad_k || '') === String(o.uklad_k || ''));
      if (czlonkowie.length < 2) return null;
      if (o.flota.szyk) {
        if (odstepSzyku(o) * (skala / KM_NA_PC) >= 12) return null;
        return { glowny: przesuniecieWSzyku(o, czlonkowie).prowadzaca.id === o.id, ile: czlonkowie.length };
      }
      const odstepKm = 2.5 * Math.max(...czlonkowie.map(dlugoscOkretu)) / 1000;
      const rozpietoscPx = odstepKm * Math.ceil((czlonkowie.length - 1) / 2) * (skala / KM_NA_PC);
      if (rozpietoscPx >= 10) return null;
      return { glowny: czlonkowie[0].id === o.id, ile: czlonkowie.length };
    }

    // Pozycja ciała w jego układzie: km od słońca (osie mapy); księżyc — od słońca przez planetę macierzystą.
    // t — chwila (s świata); domyślnie teraz (przewidywana trasa autopilota goni cel, który krąży).
    function kmWUkladzie(pl, t = teraz()) {
      const c = pl && cyklPlanety(pl);
      if (!c) return null;
      if (c.macierz) {
        const r = wgKlucza.get(norm(c.macierz.nazwa));
        const m = r && r !== pl ? kmWUkladzie(r, t) : null;
        if (!m) return null;
        const k = stanUkladu(cyklPlanety(r), t).ksiezyce.find((x) => norm(x.nazwa) === pl.klucz);
        if (!k) return m;
        const rk = k.promien_km || c.macierz.promien_km || 400000;
        return [m[0] + Math.cos(k.kat * RAD) * rk, m[1] + Math.sin(k.kat * RAD) * rk];
      }
      const u = stanUkladu(c, t), R = (c.promien_orbity_au || 1) * KM_NA_AU;
      return [R * Math.cos(u.katPlanety * RAD), R * Math.sin(u.katPlanety * RAD)];
    }

    // Przewidywana trasa autopilota (js/rdzen/autopilot.js — ten sam sterownik i fizyka co serwer): od bieżącego ruchu
    // okrętu (o.reczny: prędkość, kurs, skręt; bez ruchu — stan z planu `start`) do celu. Liczona na nowo co sekundę,
    // więc łuk nadąża za okrętem, który się przesuwa i obraca, i za zmianą nastaw na mostku.
    // cel: { k: [kx, ky] } punkt układu albo { planeta (obiekt mapy), ro (km — promień orbity celu) }; trasa — łamana z serwera.
    const pamiecTras = new Map();
    function przewidywanaTrasa(klucz, o, start, trasa, krok, cel) {
      const t = Math.floor(teraz()), stare = pamiecTras.get(klucz);
      if (stare && stare.t === t) return stare.w;
      let w = null;
      const r = o?.reczny, ruch = r?.k && r.ap ? recznyStan(r, teraz()) : null;
      const st = ruch ? { k: ruch.k, kurs: ruch.kursNav, v: ruch.v, p: r.ap } : start;
      if (st?.k && st.p && Array.isArray(trasa) && trasa.length) {
        const t0 = teraz(), pl = cel.planeta;
        const celW = celAutopilota(cel.k || null, pl ? (s) => kmWUkladzie(pl, t0 + s) : null, cel.ro || 0);
        w = symulujAutopilota({ k: st.k, kurs: st.kurs, v: st.v, trasa: [st.k, ...trasa.slice(krok)], krok: 1, celW, p: st.p });
        if (w) w.eta = t0 + w.czas;
      }
      pamiecTras.set(klucz, { t, w });
      if (pamiecTras.size > 50) pamiecTras.delete(pamiecTras.keys().next().value);
      return w;
    }
    // Plan lotu z mapy (mapa_flota_lot plan): przewidywanie dla jednostki planu, która poleci autopilotem.
    function trasaPlanu(plan, j) {
      if (!j?.autopilot || !plan?.wynik) return null;
      const c = plan.wynik.cel || {}, o = obiektyMapy.find((x) => Number(x.id) === Number(j.id));
      const pl = c.planeta && !c.k ? wgKlucza.get(norm(c.planeta)) : null;
      return przewidywanaTrasa(`plan:${j.id}:${plan.dane.cel_planeta || ''}:${plan.dane.wariant || ''}:${c.k || ''}`, o, j.autopilot, j.trasa_k, 1,
        pl ? { planeta: pl, ro: c.orbita_km } : { k: c.k || j.k1 });
    }
    // Lot autopilota w toku (o.reczny.autopilot: pozostała trasa od bieżącego miejsca, cel).
    function trasaLotu(o) {
      const a = o?.reczny?.autopilot;
      if (!a?.trasa || !o.reczny.ap) return null;
      const pl = a.planeta ? wgKlucza.get(norm(a.planeta)) : null;   // planety mapy nie mają id SQL — kluczem jest nazwa
      return przewidywanaTrasa(`lot:${o.id}`, o, null, a.trasa, 1, pl ? { planeta: pl, ro: a.orbita_km || 0 } : { k: a.cel || a.trasa.at(-1) });
    }

    // Kierunek przylotu jednostki do planety (°, 0 = wschód, 90 = północ) — wstępny, zanim odpowie serwer; ostateczny kąt
    // podaje plan (kurs_wejscia): z nim jednostka wchodzi na orbitę. Spoza układu — po mapie galaktyki, w układzie — po km
    // od słońca, z tego samego miejsca, w którym mapa rysuje jednostkę. Nieznane położenie: null (podgląd nie zgaduje strony;
    // dawniej wychodziło z tego 0°, czyli przylot „z zachodu”).
    function kierunekPrzylotu(j, p) {
      const dx = p.x - Number(j.x || 0), dy = p.y - Number(j.y || 0);
      if (Math.hypot(dx, dy) >= STREFA_UKLADU_PC) return Nav.kat(dx, dy);
      const cel = kmWUkladzie(p), o = obiektyMapy.find((x) => Number(x.id) === Number(j.obiekt_id ?? j.id));
      const pl = o ? planetaObiektu(o) : j.planeta ? wgKlucza.get(norm(j.planeta)) : null;
      let skad = null;
      if (o?.reczny?.k && !pl) skad = recznyTeraz(o).k;
      else if (o && !pl) skad = pozycjaTeraz(o)?.k;
      else if (pl) {
        const k = kmWUkladzie(pl), R = (Number(cyklPlanety(pl)?.srednica_km) || 12000) / 2;
        skad = k && o ? Nav.punktOrbity(k, R, o.podejscie || 'daleka', miejsceNaOrbicie(o)) : k;
      }
      skad ??= j.uklad_kx != null ? [Number(j.uklad_kx), Number(j.uklad_ky)] : null;
      return cel && skad && Math.hypot(cel[0] - skad[0], cel[1] - skad[1]) > 1 ? Nav.kat(cel[0] - skad[0], cel[1] - skad[1]) : null;
    }
    // Plan z serwera: podgląd układu przyjmuje dokładnie ten kąt wejścia, z którym jednostka stanie na orbicie.
    function przyjmijKatWejscia(w, dane) {
      const kat = (w?.jednostki || []).find((j) => j.kurs_wejscia != null)?.kurs_wejscia;
      if (kat == null || !planSkoku || !dane.cel_planeta || norm(planSkoku.planeta) !== norm(dane.cel_planeta)) return;
      planSkoku = { ...planSkoku, kierunek: Number(kat) };
      odswiezUkladKarty?.();
    }

    function punktObiektu(o) {
      if (o.typ === 'postac' && o.na_pokladzie_id) {
        const okret = obiektyMapy.find((x) => x.id === o.na_pokladzie_id);
        if (okret) {
          const osobyNaPokladzie = obiektyMapy.filter((x) => x.typ === 'postac' && x.na_pokladzie_id === o.na_pokladzie_id);
          const indeksOsoby = Math.max(0, osobyNaPokladzie.findIndex((x) => x.id === o.id));
          const [sx, sy] = punktObiektu(okret);
          const katOsoby = -Math.PI / 2 + (2 * Math.PI * indeksOsoby / Math.max(osobyNaPokladzie.length, 1));
          return [sx + Math.cos(katOsoby) * 11, sy + Math.sin(katOsoby) * 11];
        }
      }
      if (wNadprzestrzeni(o) && Number.isFinite(Number(o.lot?.start_x)) && Number.isFinite(Number(o.lot?.start_y)) && Number.isFinite(Number(o.lot?.eta))) {
        const l = o.lot, udzial = Math.max(0, Math.min(1, (teraz() - Number(l.wejscie || 0)) / Math.max(1, Number(l.eta) - Number(l.wejscie || 0))));
        return naEkran(Number(l.start_x) + (Number(l.x) - Number(l.start_x)) * udzial, Number(l.start_y) + (Number(l.y) - Number(l.start_y)) * udzial);
      }
      const pl = postepLotu(o);
      if (pl != null && o.podswietlny?.k0) {
        // Lot w obrębie układu: po łukowej trasie antykolizyjnej w km od słońca (lot na orbitę — przy ciele).
        const l = lotWidok(o.podswietlny);
        const p = punktNaTrasie(l.trasa, pl);
        return naEkran(l.x0, l.y0, p ? p[0] : l.k0[0] + (l.k1[0] - l.k0[0]) * pl, p ? p[1] : l.k0[1] + (l.k1[1] - l.k0[1]) * pl);
      }
      // Punkt w układzie (np. między planetą a słońcem, brzeg układu): km od słońca. Kilka jednostek
      // w tym samym punkcie stoi w szyku (rozstaw w km — widać go dopiero przy dużym zbliżeniu).
      if (o.uklad_k && !planetaObiektu(o) && !wNadprzestrzeni(o) && pl == null) {
        const [dx, dy] = szykKm(o);
        const k = o.reczny?.k ? recznyTeraz(o).k : o.uklad_k;
        return naEkran(o.x, o.y, k[0] + dx, k[1] + dy);
      }
      if (pl != null) {
        // Między układami: po linii lotu na mapie; w układzie: między planetą a celem (np. księżycem).
        const l = o.podswietlny;
        if (Math.hypot(l.x1 - l.x0, l.y1 - l.y0) >= 0.05) return naEkran(l.x0 + (l.x1 - l.x0) * pl, l.y0 + (l.y1 - l.y0) * pl);
        const a = planetaObiektu(o), b = l.planeta ? wgKlucza.get(norm(l.planeta)) : null;
        if (a && b && a !== b) {
          const [ax, ay] = pozycjaPlanety(a), [bx, by] = pozycjaPlanety(b);
          return [ax + (bx - ax) * pl, ay + (by - ay) * pl];
        }
      }
      const p = planetaObiektu(o);
      if (!p && !wNadprzestrzeni(o) && o.typ !== 'postac') { const [dx, dy] = szykKm(o); return naEkran(o.x, o.y, dx, dy); }
      const pozycjaDomyslna = naEkran(o.x, o.y);
      if (!p || wNadprzestrzeni(o)) return pozycjaDomyslna;
      if (o.przelot && teraz() < o.przelot.do) {
        // Przelot orbitalny (dok, powrót do hangaru): łuk krótszą stroną planety, kąt i promień płynnie.
        const pr = o.przelot, f = Math.max(0, Math.min(1, (teraz() - pr.od) / Math.max(1, pr.do - pr.od)));
        const kat = pr.kat0 + lukDeg(pr.kat0, pr.kat1) * f, rKm = pr.r0 + (pr.r1 - pr.r0) * f;
        const [px, py] = pozycjaPlanety(p);
        const u = ukladNaEkranie(p);
        // Prawdziwa odległość od planety (bez minimum w pikselach) — przy oddaleniu okręt nie wyskakuje ponad sąsiadów.
        const R = u ? rKm * u.skm : 0;
        return [px + Math.cos(-kat * RAD) * R, py + Math.sin(-kat * RAD) * R];
      }
      if (o.dok) {
        // Dok orbitalny (albo lot łukiem do doku): kąt i promień od środka planety.
        const [kat, rKm] = miejsceWDoku(o);
        const [px, py] = pozycjaPlanety(p);
        const u = ukladNaEkranie(p);
        const R = u ? rKm * u.skm : 0;
        return [px + Math.cos(-kat * RAD) * R, py + Math.sin(-kat * RAD) * R];
      }
      const uPl = ukladNaEkranie(p);
      if (uPl && !uPl.ksiezyc && o.atmosfera && teraz() < o.atmosfera.do) {
        // Lot w atmosferze: zejście z orbity i lot nad powierzchnią (lądowanie) albo lot i wznoszenie (start).
        const a = o.atmosfera, t = teraz();
        const rOrb = Math.max(uPl.rp + 8, ((uPl.srednicaKm || 12000) / 2 + 300) * uPl.skm);
        if (a.rodzaj === 'przelot') {
          // Przelot między lądowiskami po niskiej orbicie (api/ladowanie.php): wznoszenie nad lądowiskiem, łuk, zejście nad
          // celem. Widok z góry, więc promień orbity × cos szerokości.
          const w0 = a.od + a.faza_s, w1 = a.do - (a.faza2_s || 180), cs = (s) => Math.cos(Math.max(-89.9, Math.min(89.9, s)) * RAD);
          if (t < w0) return geoNaEkran(p, uPl, a.szer0, a.dl0, t, (uPl.rp + (rOrb - uPl.rp) * ((t - a.od) / a.faza_s)) * cs(a.szer0));
          if (t < w1) { const [s, d] = geoLuk(a, (t - w0) / Math.max(1, w1 - w0)); return geoNaEkran(p, uPl, s, d, t, rOrb * cs(s)); }
          return geoNaEkran(p, uPl, a.szer1, a.dl1, t, (rOrb + (uPl.rp - rOrb) * ((t - w1) / Math.max(1, a.do - w1))) * cs(a.szer1));
        }
        if (a.rodzaj === 'ladowanie') {
          const tz = a.od + a.faza_s;
          if (t < tz) return geoNaEkran(p, uPl, a.szer0, a.dl0, t, rOrb + (uPl.rp - rOrb) * ((t - a.od) / a.faza_s));
          const [s, d] = geoLuk(a, (t - tz) / Math.max(1, a.do - tz));
          return geoNaEkran(p, uPl, s, d, t);
        }
        const tw = a.do - a.faza_s; // koniec lotu w atmosferze, potem wznoszenie
        if (t < tw) { const [s, d] = geoLuk(a, (t - a.od) / Math.max(1, tw - a.od)); return geoNaEkran(p, uPl, s, d, t); }
        const f = (t - tw) / a.faza_s;
        const [x0, y0] = geoNaEkran(p, uPl, a.szer1, a.dl1, t);
        const [px, py] = pozycjaPlanety(p);
        const kat = a.orbita != null ? -a.orbita * RAD : Math.atan2(y0 - py, x0 - px);
        const r0 = Math.hypot(x0 - px, y0 - py), r = r0 + (rOrb - r0) * f;
        return [px + Math.cos(kat) * r, py + Math.sin(kat) * r];
      }
      if (uPl && !uPl.ksiezyc && o.na_ladowisku && o.geo) {
        // Na lądowisku: współrzędne geograficzne lądowiska na tarczy planety (widok z góry; obraca się z planetą).
        return geoNaEkran(p, uPl, o.geo.szer, o.geo.dl, teraz());
      }
      if (o.na_ladowisku || o.rozbity) {
        // Na powierzchni (lądowisko albo wrak): na tarczy planety, nie na orbicie; kilka statków obok siebie.
        const [px, py] = pozycjaPlanety(p);
        const naPow = obiektyMapy.filter((x) => planetaObiektu(x) === p && (x.na_ladowisku || x.rozbity));
        const i = Math.max(0, naPow.findIndex((x) => x.id === o.id));
        const u = ukladNaEkranie(p);
        const r = Math.min(u ? u.rp * 0.55 : 4, 4 + i * 3);
        const a = i * 2.4;
        return [px + Math.cos(a) * r, py + Math.sin(a) * r];
      }
      // Sztywne miejsce na orbicie: każda jednostka ma własny kąt (orbita_deg) i promień z podejścia. Wachlarzem
      // rozstawia się tylko flota (albo strona bitwy); pojedyncza jednostka nie przesuwa się, gdy przy planecie
      // pojawi się ktoś inny (NPC, prom, lądujący) — wcześniej wtedy „skakała”.
      const orbita = o.typ !== 'postac';
      const naOrbicie = (x) => planetaObiektu(x) === p && !wNadprzestrzeni(x) && x.typ !== 'postac' && !(x.id < 0) && !x.na_ladowisku
        && !x.rozbity && !x.dok && !(x.atmosfera && teraz() < x.atmosfera.do) && !(x.przelot && teraz() < x.przelot.do);
      const grupaOrbity = (x) => x.flota?.kod || (x.bitwa ? `bitwa:${x.bitwa.nazwa}` : `jednostka:${x.id}`);
      const grupa = grupaOrbity(o);
      const rodzina = orbita ? (o.flota || o.bitwa ? obiektyMapy.filter((x) => naOrbicie(x) && grupaOrbity(x) === grupa) : [o])
        : obiektyMapy.filter((x) => planetaObiektu(x) === p && x.typ === 'postac' && !naPokladzie(x));
      const indeks = Math.max(0, rodzina.findIndex((x) => x.id === o.id));
      const grupyOrbit = [...new Set(obiektyMapy.filter((x) => naOrbicie(x) && (x.flota || x.bitwa)).map(grupaOrbity))];
      const numerOrbity = orbita ? Math.max(0, grupyOrbit.indexOf(grupa)) : 0;
      const zwinieta = !!grupaZwinieta(o);
      const uklad = ukladNaEkranie(p);
      // Okręty zawsze w prawdziwym położeniu względem innych obiektów: bez wachlarza i bez minimalnej odległości w pikselach
      // (wcześniej przy oddaleniu okręt na orbicie odsuwał się o kilka–kilkadziesiąt pikseli w stronę swojego kąta orbity
      // i lądował np. na północ od okrętu, który naprawdę stoi od niego bardziej na północ). Nakładające się okręty
      // pokazuje zwinięta grupa (×N). Postacie (nie okręty) dalej stoją wokół planety.
      let promien = uklad ? uklad.rp + 12 + numerOrbity * 11 : orbita ? 0 : 30;
      let rozrzutReal = null;
      if (uklad && orbita) {
        // Prawdziwa skala: promień orbity według podejścia (bliska 300 km nad powierzchnią, średnia 4 R,
        // daleka 15 R), ale nie bliżej kropki planety niż kilka pikseli; okręty obok siebie co trzy długości.
        const Rpl = (uklad.srednicaKm || 12000) / 2;
        // W dolocie na inny wariant orbity znacznik sunie po promieniu (js/rdzen/orbity.js — to samo liczy okno mostka).
        const km = promienOrbity(Rpl, o, teraz());
        promien = km * uklad.skm;
        // Okręt na północ albo południe od równika: mapa to widok z góry, więc bliżej bieguna jest bliżej środka planety.
        if (o.lot_nad) promien *= Math.cos((globalThis.LotNad.stan(o.lot_nad, teraz()).szer * Math.PI) / 180);
        rozrzutReal = { st: ((3 * Math.max(0.05, dlugoscOkretu(o) / 1000)) / km) / RAD };
      }
      const [px, py] = pozycjaPlanety(p);
      if (orbita && (o.orbita != null || o.kurs != null)) {
        // Miejsce na orbicie (orbita_deg): jednostki floty wachlarzem wokół niego; strzałka = kurs dziobu.
        // W widoku układu: tylko prawdziwy odstęp (trzy długości okrętu) — znacznik stoi tam, gdzie flota jest naprawdę
        // i skąd serwer liczy trasę; nakładające się okręty pokazuje zwinięta grupa (×N). Przy oddaleniu do galaktyki promień
        // jest zerowy (okręty w punkcie planety) — żaden wachlarz nie przestawia ich względem innych jednostek.
        if (o.flota?.szyk && uklad) {
          // Szyk: prowadząca w swoim miejscu na orbicie, reszta w stałych miejscach szyku (km) wokół niej.
          const { prowadzaca, km } = przesuniecieWSzyku(o, rodzina);
          const katP = -miejsceNaOrbicie(prowadzaca) * RAD;
          const s = zwinieta ? 0 : skala / KM_NA_PC;
          return [px + Math.cos(katP) * promien + km[0] * s, py + Math.sin(katP) * promien - km[1] * s];
        }
        const rozrzutS = zwinieta ? 0 : Math.min(18, 200 / Math.max(rodzina.length, 1));
        const rozrzut = rozrzutReal ? rozrzutReal.st : rozrzutS;
        const kat = -(miejsceNaOrbicie(o) + (indeks - (rodzina.length - 1) / 2) * rozrzut) * RAD;
        return [px + Math.cos(kat) * promien, py + Math.sin(kat) * promien];
      }
      const kat = -Math.PI / 2 + (2 * Math.PI * indeks / Math.max(rodzina.length, 1));
      return [px + Math.cos(kat) * promien, py + Math.sin(kat) * promien];
    }

    // Szyk jednostek stojących w tym samym punkcie przestrzeni: klin za prowadzącą (km, osie mapy),
    // odstęp 2,5 długości największej jednostki; obrócony według kursu prowadzącej.
    function szykKm(o) {
      if (o.typ === 'postac') return [0, 0];
      const tuSamo = (x) => x.typ !== 'postac' && !naPokladzie(x) && !wNadprzestrzeni(x) && x.x === o.x && x.y === o.y
        && !planetaObiektu(x) && String(x.uklad_k || '') === String(o.uklad_k || '') && postepLotu(x) == null;
      const grupa = obiektyMapy.filter(tuSamo);
      if (grupa.length < 2) return [0, 0];
      if (o.flota?.szyk) {
        const swoi = grupa.filter((x) => x.flota?.kod === o.flota.kod);
        if (swoi.length > 1) {
          const { prowadzaca, km } = przesuniecieWSzyku(o, swoi);
          if (prowadzaca.id === grupa[0].id || !grupa[0].flota || grupa[0].flota.kod === o.flota.kod) return km;
        }
      }
      const i = grupa.findIndex((x) => x.id === o.id);
      if (i <= 0) return [0, 0];
      const odstep = 2.5 * Math.max(...grupa.map(dlugoscOkretu)) / 1000;
      const rzad = Math.ceil(i / 2), bok = i % 2 ? 1 : -1;
      const tyl = -rzad * odstep, w = bok * rzad * odstep;
      const a = kursTeraz(grupa[0]) * RAD;
      return [tyl * Math.cos(a) - w * Math.sin(a), tyl * Math.sin(a) + w * Math.cos(a)];
    }

    function listaObecnych(p) {
      const obecni = obiektyNaPlanecie(p);
      const floty = new Map();
      for (const o of obecni) if (o.flota) {
        const klucz = `${norm(o.flota.nazwa)}:${norm(o.flota.dowodca)}`;
        if (!floty.has(klucz)) floty.set(klucz, o.flota);
      }
      const osoby = (czyGM() ? graczeWUkladzie(p) : []).concat(obecni.filter((o) => o.typ === 'postac' && !(czyGM() && o.gracz)))
        .sort((a, b) => a.nazwa.localeCompare(b.nazwa, 'pl'));
      // Ruch cywilny w tle (ujemne id, z radaru) nie zaśmieca listy orbity — widać go na mapie.
      const jednostki = obecni.filter((o) => ['statek','jednostka'].includes(o.typ) && !(o.id < 0));
      return h('div.mapa-obecni',
        floty.size ? [...floty.values()].map((f) => h('div.mapa-obecny',
          h('strong', f.nazwa), h('small', f.dowodca || 'Dowódca nieprzypisany'))) : null,
        osoby.length ? h('div', h('b.mapa-obecni-etykieta', 'Postacie'), osoby.map((o) => h('div.mapa-osoba', nazwaPostaci(o)))) : null,
        jednostki.length ? h('div', h('b.mapa-obecni-etykieta', 'Orbita'), jednostki.map((o) => h('div.mapa-osoba', o.bitwa ? `${o.nazwa} · ${o.bitwa.strona}` : o.na_ladowisku ? `${o.nazwa} · na lądowisku: ${o.na_ladowisku}` : o.nazwa))) : null,
        !floty.size && !osoby.length && !jednostki.length ? h('span.slaby', 'Brak przypisanych postaci i flot') : null);
    }

    function pokazPodpowiedz(cel, sx, sy) {
      if (!cel || cel.szlak) { podpowiedz.hidden = true; return; }
      wyczysc(podpowiedz);
      if (cel.gwiazda) {
        const gw = cyklPlanety(cel.gwiazda)?.gwiazdy?.[0];
        podpowiedz.append(h('strong.mapa-hover-tytul', `Gwiazda układu ${cel.gwiazda.nazwa}`), h('small', gw ? `${gw.typ} · ${gw.nazwa}` : 'gwiazda'));
      } else if (cel.planeta) {
        const ks = skala >= PROG_UKLADU && ukladNaEkranie(cel.planeta)?.ksiezyc;
        podpowiedz.append(h('strong.mapa-hover-tytul', `${ks ? 'Księżyc ' : ''}${cel.planeta.nazwa}`), listaObecnych(cel.planeta));
      } else if (cel.miejsce) {
        const m = cel.miejsce, pl = wgKlucza.get(norm(m.planeta)), c = pl && cyklPlanety(pl);
        podpowiedz.append(h('strong.mapa-hover-tytul', m.nazwa), h('div', m.planeta, h('small', geoTekst(m.szer, m.dl))),
          c ? h('small', `Lokalnie: ${lokalnyCzas(c, m.szer, m.dl)}`) : null);
      } else if (cel.tlo) {
        // Podpowiedź obiektu tła: nazwa i lokalna godzina (na pierścieniu — miejsce na orbicie).
        const ob = cel.tlo, pl = wgKlucza.get(norm(ob.planeta)), c = pl && cyklPlanety(pl);
        const RODZ = { huta: 'huta', fabryka: 'fabryka', terminal: 'terminal zaopatrzenia', sklad_paliwa: 'skład paliwa', port: 'port towarowy', zaklad: 'zakład' };
        podpowiedz.append(h('strong.mapa-hover-tytul', ob.nazwa),
          h('div', `${RODZ[ob.rodzaj] || ob.rodzaj} · ${ob.planeta}`, h('small', ob.miejsce === 'pierscien' ? `pierścień orbitalny · ${liczba(ob.kat, 1)}°` : geoTekst(ob.szer, ob.dl))),
          ob.miejsce !== 'pierscien' && c ? h('small', `Lokalnie: ${lokalnyCzas(c, ob.szer, ob.dl)}`) : null,
          ob.ladowisko_id ? h('small', 'Lądowisko — kliknij, by wylądować') : null);
      } else if (cel.obiekt) {
        const o = cel.obiekt;
        podpowiedz.append(h('strong.mapa-hover-tytul', o.nazwa),
          o.flota ? h('div', o.flota.nazwa, h('small', `Dowódca: ${o.flota.dowodca || 'nieprzypisany'}`)) : null,
          o.typ === 'postac' ? h('small', nazwaPostaci(o)) : h('small', `${o.klasa || o.rodzaj || o.typ}${o.planeta ? ` · ${o.planeta}` : ''}`));
      }
      podpowiedz.hidden = false;
      const lewo = Math.min(Math.max(8, sx + 16), Math.max(8, szer - Math.min(330, szer - 16) - 8));
      const gora = Math.min(Math.max(68, sy + 14), Math.max(68, wys - 210));
      podpowiedz.style.left = `${lewo}px`;
      podpowiedz.style.top = `${gora}px`;
    }

    function rozmiar() {
      const r = plotno.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      // Środek widoku (kamera) zostaje przy obrocie ekranu.
      szer = r.width; wys = r.height;
      for (const p of [plotno, warstwa]) { p.width = Math.round(szer * dpr); p.height = Math.round(wys * dpr); }
      odswiez();
    }

    function calaGalaktyka(plynnie = false) {
      if (!D) return;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of D.planety) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
      const s = Math.min(szer / ((maxX - minX) * 1.08), wys / ((maxY - minY) * 1.08));
      const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
      if (plynnie) return przelec(cx, cy, s);
      skala = s; ustawSrodek(cx, cy);
      odswiez();
    }

    // Płynny przelot do punktu mapy (k — opcjonalnie km od słońca w układzie punktu).
    function przelec(x, y, docelowa, potem, k = null) {
      sledz = null;
      const [x0, y0] = naMape(szer / 2, wys / 2);
      const s0 = skala;
      const t0 = performance.now();
      animacja = (t) => {
        const p = Math.min(1, Math.max(0, (t - t0) / 700));
        const e = 1 - (1 - p) ** 3;
        // Skala w logarytmie, żeby przybliżanie wyglądało równo; środek widoku sunie do celu.
        skala = Math.exp(Math.log(s0) + (Math.log(docelowa) - Math.log(s0)) * e);
        if (p >= 1) { ustawSrodek(x, y); if (k) { camKx = k[0]; camKy = k[1]; } }
        else { ustawSrodek(x0 + (x - x0) * e, y0 + (y - y0) * e); if (k) { camKx = k[0] * e; camKy = k[1] * e; } }
        odswiez();
        if (p >= 1) { animacja = null; potem?.(); }
      };
    }

    // Punkt zbliżenia: zaznaczony obiekt (jednostka, planeta, gwiazda, punkt), a bez zaznaczenia — moja postać
    // albo okręt, na którym jestem. Funkcja zwraca jego miejsce na ekranie albo null (środek ekranu).
    function kotwicaZoomu() {
      const w0 = wybrane;
      if (w0?.obiekt) return () => punktObiektu(w0.obiekt);
      if (w0?.planeta) return () => pozycjaPlanety(w0.planeta);
      if (w0?.gwiazda) return () => { const u = ukladNaEkranie(w0.gwiazda); return u ? [u.sx, u.sy] : naEkran(w0.gwiazda.x, w0.gwiazda.y); };
      if (w0?.punkt) { const pk = w0.punkt; return () => (pk.k ? naEkran(pk.x, pk.y, pk.k[0], pk.k[1]) : naEkran(pk.x, pk.y)); }
      // Mój znacznik za każdym razem od nowa: odświeżenie co 15 s podmienia obiekty, a stara kopia (np. z manewrem,
      // przelotem albo lotem nad współrzędne sprzed zmiany) ciągnęła kamerę w inne miejsce niż rysowany znacznik.
      return mojZnacznik() ? () => { const m = mojZnacznik(); return m ? punktObiektu(m) : null; } : null;
    }

    // Najwyższa skala, przy której gwiazda pod punktem (sx, sy) nie wypełnia ekranu (tarcza do ok. 40% ekranu);
    // poza gwiazdą — bez ograniczenia. Chroni przed „wjechaniem” w słońce.
    function limitGwiazdy(sx, sy) {
      if (skala < PROG_UKLADU) return Infinity;
      const [mx, my] = naMape(sx, sy);
      const p = ukladWPunkcie(mx, my);
      const u = p && ukladNaEkranie(p);
      if (!u || u.ksiezyc) return Infinity;
      const gw = u.cykl.gwiazdy?.[0];
      const R = gw?.promien_km || PROMIEN_GWIAZDY_KM[gw?.typ] || 696000;
      const d = Math.hypot(sx - u.sx, sy - u.sy) / u.skm; // km od środka gwiazdy
      if (d > R * 3) return Infinity;
      return (0.4 * Math.min(szer, wys) / R) * KM_NA_PC;
    }

    // +/−: płynne zbliżenie wokół punktu zbliżenia, który przy okazji dosuwa się do środka ekranu.
    function zoomOkolo(mnoznik) {
      const kotwica = kotwicaZoomu();
      const s0 = skala, t0 = performance.now();
      const a0 = kotwica?.() || [szer / 2, wys / 2];
      let docelowa = Math.max(0.005, Math.min(ZOOM_MAKS, skala * mnoznik));
      animacja = (t) => {
        const p = Math.min(1, (t - t0) / 300);
        const e = 1 - (1 - p) ** 3;
        // punkt zbliżenia sunie z miejsca startu na środek ekranu
        const cel = [a0[0] + (szer / 2 - a0[0]) * e, a0[1] + (wys / 2 - a0[1]) * e];
        const a = kotwica?.() || cel;
        camKx += (a[0] - cel[0]) / pxNaKm(); camKy -= (a[1] - cel[1]) / pxNaKm();
        scalKamere();
        if (mnoznik > 1) docelowa = Math.min(docelowa, Math.max(skala, limitGwiazdy(cel[0], cel[1])));
        przybliz(Math.exp(Math.log(s0) + (Math.log(docelowa) - Math.log(s0)) * e) / skala, cel[0], cel[1]);
        if (p >= 1) {
          animacja = null;
          if (kotwica) sledz = { poz: kotwica, ekran: [szer / 2, wys / 2] };
        }
      };
    }

    // Cel progu zbliżenia: zaznaczony obiekt, a bez zaznaczenia — moja pozycja (okręt na orbicie, w punkcie układu,
    // w locie). { x, y (pc), k (km od słońca albo null), p (układ — do skali) } albo null.
    function celProgu() {
      const w0 = wybrane;
      const zObiektu = (o) => {
        const poz = pozycjaTeraz(o);
        if (!poz) return null;
        const pl = planetaObiektu(o);
        let k = poz.k;
        if (pl && !o.uklad_k && postepLotu(o) == null) {
          // na orbicie: dokładne miejsce okrętu (promień według podejścia, kąt z miejsca na orbicie)
          const c = cyklPlanety(pl);
          const kP = kmWUkladzie(pl);
          if (kP) {
            const Rpl = (c?.srednica_km || 12000) / 2;
            const ro = promienOrbity(Rpl, o, teraz());
            const a = miejsceNaOrbicie(o) * RAD;
            if (o.dok) { const [kd, rd] = miejsceWDoku(o); k = [kP[0] + Math.cos(kd * RAD) * rd, kP[1] + Math.sin(kd * RAD) * rd]; return { x: poz.x, y: poz.y, k, p: pl }; }
            k = [kP[0] + Math.cos(a) * ro, kP[1] + Math.sin(a) * ro];
          }
        }
        return { x: poz.x, y: poz.y, k, p: pl || ukladWPunkcie(poz.x, poz.y) };
      };
      if (w0?.obiekt) return zObiektu(w0.obiekt);
      if (w0?.planeta) return { x: w0.planeta.x, y: w0.planeta.y, k: kmWUkladzie(w0.planeta), p: w0.planeta };
      if (w0?.gwiazda) return { x: w0.gwiazda.x, y: w0.gwiazda.y, k: [0, 0], p: w0.gwiazda };
      if (w0?.punkt) return { x: w0.punkt.x, y: w0.punkt.y, k: w0.punkt.k || null, p: w0.punkt.uklad || ukladWPunkcie(w0.punkt.x, w0.punkt.y) };
      const moj = mojZnacznik();
      if (moj) return zObiektu(moj);
      return tuPlaneta ? { x: tuPlaneta.x, y: tuPlaneta.y, k: kmWUkladzie(tuPlaneta), p: tuPlaneta } : null;
    }

    // Progi zbliżenia (przyciski w doku): sektor, układ (krawędź), słońce z planetą, planeta z księżycami, tarcza
    // planety. Cel: wybrana planeta (albo obiekt), a bez wyboru — moja pozycja; dla mojej pozycji „planeta” to
    // najbliższa planeta układu (ta, przy której stoję, albo najbliższa punktowi w układzie).
    // cel: funkcja zwracająca cel zamiast celProgu (np. cel mojego lotu — przyciski „gdzie lecę”); jej `pl` to planeta progu.
    async function doProgu(prog, cel = null) {
      const celTeraz = cel || celProgu;
      let c = celTeraz();
      if (!c) return;
      // Z widoku galaktyki układ nie był jeszcze rysowany, więc nie ma jego danych — bez nich kamera trafiała
      // w słońce zamiast w planetę. Wczytaj i policz cel jeszcze raz.
      if (c.p && prog !== 'sektor' && !cyklPlanety(c.p)) { await cyklWczytany(c.p); c = celTeraz(); if (!c) return; }
      const kr = Math.min(szer, wys) * 0.42; // promień widoku w px
      if (prog === 'sektor') return przelec(c.x, c.y, 4, null, c.k);
      const cykl = c.p ? cyklPlanety(c.p) : null;
      if (prog === 'uklad') {
        const Rbrzeg = (cykl?.krawedz_au || 50) * KM_NA_AU;
        return przelec(c.x, c.y, Math.max(PROG_UKLADU, kr / (Rbrzeg / KM_NA_PC)), null, [0, 0]);
      }
      // Planeta progu: wybrana planeta (księżyc — jego planeta macierzysta przy tarczy) albo najbliższa celowi.
      let pl = (cel ? c.pl : wybrane?.planeta) || null;
      if (!pl) {
        const wUkladzie = P.filter((p) => Math.abs(p.x - c.x) < 1e-3 && Math.abs(p.y - c.y) < 1e-3);
        for (const p of wUkladzie) if (!cyklPlanety(p)) await cyklWczytany(p);
        const dKm = (p) => { const k = kmWUkladzie(p); return k && c.k ? Math.hypot(k[0] - c.k[0], k[1] - c.k[1]) : Infinity; };
        pl = (c.p && P.includes(c.p) && !wybrane ? (dKm(c.p) < Infinity ? c.p : null) : null);
        for (const p of wUkladzie) if (!pl || dKm(p) < dKm(pl)) pl = p;
        pl = pl || c.p;
      }
      if (!pl) return;
      if (!cyklPlanety(pl)) await cyklWczytany(pl);
      const cp = cyklPlanety(pl);
      const kP = kmWUkladzie(pl) || c.k || [0, 0];
      if (prog === 'slonce') {
        // Słońce (środek układu) i planeta albo moja pozycja: oba w kadrze.
        const cel = wybrane?.planeta ? kP : (c.k || kP);
        const R = Math.max(1, Math.hypot(cel[0], cel[1])) * 0.62;
        return przelec(pl.x, pl.y, Math.min(ZOOM_MAKS, Math.max(PROG_UKLADU, kr / (R / KM_NA_PC))), null, [cel[0] / 2, cel[1] / 2]);
      }
      if (prog === 'tarcza') {
        const p = cp?.macierz ? wgKlucza.get(norm(cp.macierz.nazwa)) || pl : pl;
        const cpp = cyklPlanety(p) || cp;
        const srednica = Number(cpp?.srednica_km || 12000);
        const skalaTarczy = Math.min(ZOOM_MAKS, 0.86 * Math.min(szer, wys) * KM_NA_PC / (srednica / 2));
        return przelec(p.x, p.y, skalaTarczy, null, kmWUkladzie(p) || kP);
      }
      const ks = cp?.ksiezyce || [];
      const R = Math.max((cp?.srednica_km || 12000) * 20, ...ks.map((x) => (x.promien_km || 0) * 1.2));
      przelec(pl.x, pl.y, Math.min(ZOOM_MAKS, Math.max(PROG_UKLADU, kr / (R / KM_NA_PC))), null, kP);
    }

    // ---------- rysowanie ----------

    function rysujWarstwe() {
      const g = cw;
      napisy.odNowa();
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = kolory.tlo;
      g.fillRect(0, 0, szer, wys);
      rysujSiatke(g);
      if (gwiazdyTla) rysujGwiazdyTla(g, { naMape, naEkran, skala, szer, wys, kroj, napis: (gg, tekst, x, y) => napis(gg, tekst, x, y, { waga: 4 }) });
      rysujRegiony(g);
      if (szlakiWidoczne) rysujSzlaki(g);
      rysujPubliczne(g);
      rysujPlanSkoku(g);
      ttd.rysuj(g); // wykresy PKB i trasy transportowców pod kropkami planet
      rysujPlanety(g);
    }

    const NAPIS_SIATKI = { waga: 6, faz: 1, wMiejscu: true, bezObwodki: true }; // oznaczenia kwadratów ustępują nazwom
    function rysujSiatke(g) {
      // Siatka kwadratów (litera kolumny, numer wiersza): linie na granicach, oznaczenia przy górnej i lewej
      // krawędzi ekranu, a gdy kwadrat jest duży — także w jego lewym górnym rogu.
      const [x0, y1] = naMape(0, 0);
      const [x1, y0] = naMape(szer, wys);
      const bok = KWADRAT_PC * skala; // px
      const i0 = kolumnaKwadratu(x0), i1 = kolumnaKwadratu(x1), j0 = wierszKwadratu(y0), j1 = wierszKwadratu(y1);
      if (i1 - i0 > 200 || j1 - j0 > 200) return;
      g.strokeStyle = kolory.linia;
      g.globalAlpha = 0.45;
      g.lineWidth = 1;
      g.beginPath();
      for (let i = i0 + 1; i <= i1; i++) { const [sx] = naEkran(KWADRAT_X0 + i * KWADRAT_PC, 0); g.moveTo(Math.round(sx) + 0.5, 0); g.lineTo(Math.round(sx) + 0.5, wys); }
      for (let j = j0 + 1; j <= j1; j++) { const [, sy] = naEkran(0, KWADRAT_Y0 + j * KWADRAT_PC); g.moveTo(0, Math.round(sy) + 0.5); g.lineTo(szer, Math.round(sy) + 0.5); }
      g.stroke();
      if (bok < 22) { g.globalAlpha = 1; return; }
      g.globalAlpha = 0.7;
      g.fillStyle = kolory.slaby;
      g.font = `11px ${kroj}`;
      g.textBaseline = 'top';
      // Oznaczenia kolumn tuż pod przyciskami, legendą i linijką skali (ich dolna krawędź na ekranie).
      const goraPlotna = plotno.getBoundingClientRect().top;
      let gora = 46;
      for (const el of [przyciskiRzad, ttd.legenda, skalaEl]) {
        if (el && !el.hidden && el.offsetParent) gora = Math.max(gora, Math.round(el.getBoundingClientRect().bottom - goraPlotna + 8));
      }
      const lewo = 6;
      g.textAlign = 'center';
      for (let i = i0; i <= i1; i++) {
        const [a] = naEkran(KWADRAT_X0 + i * KWADRAT_PC, 0), [b] = naEkran(KWADRAT_X0 + (i + 1) * KWADRAT_PC, 0);
        const sx = Math.min(Math.max((Math.max(a, 0) + Math.min(b, szer)) / 2, 12), szer - 12);
        if (76 + i < 65 || 76 + i > 90) continue; // poza siatką A–Z — bez powtórzonych A i Z
        napis(g, literaKolumny(i), sx, gora, NAPIS_SIATKI);
      }
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      for (let j = j1; j >= j0; j--) {
        const [, a] = naEkran(0, KWADRAT_Y0 + (j + 1) * KWADRAT_PC), [, b] = naEkran(0, KWADRAT_Y0 + j * KWADRAT_PC);
        const sy = (Math.max(a, gora + 14) + Math.min(b, wys)) / 2;
        if (sy > gora + 14 && sy < wys - 8) napis(g, String(numerWiersza(j)), lewo, sy, NAPIS_SIATKI);
      }
      if (bok > 160) {
        g.textBaseline = 'top';
        g.globalAlpha = 0.45;
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
          const [sx, sy] = naEkran(KWADRAT_X0 + i * KWADRAT_PC, KWADRAT_Y0 + (j + 1) * KWADRAT_PC);
          if (sx > -40 && sy > -20 && sx < szer && sy < wys) napis(g, `${literaKolumny(i)}-${numerWiersza(j)}`, sx + 5, sy + 5, NAPIS_SIATKI);
        }
      }
      g.textBaseline = 'alphabetic';
      g.globalAlpha = 1;
    }

    function rysujRegiony(g) {
      // Podpisy regionów: wyraźne z daleka, bledną przy zbliżeniu.
      const alfa = Math.max(0, Math.min(0.5, 0.5 - (skala - 0.05) * 2));
      if (alfa <= 0.02) return;
      g.globalAlpha = alfa;
      g.fillStyle = kolory.slaby;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `13px ${kroj}`;
      for (const r of D.regiony) {
        const [sx, sy] = naEkran(r.x, r.y);
        napis(g, r.nazwa.toUpperCase(), sx, sy, { waga: 5, bezObwodki: true });
      }
      g.globalAlpha = 1;
      g.textAlign = 'left';
      g.textBaseline = 'alphabetic';
    }

    function rysujSzlak(g, s) {
      g.beginPath();
      for (const p of s.sciezki) {
        g.moveTo(...naEkran(p[0], p[1]));
        for (let i = 2; i < p.length; i += 2) g.lineTo(...naEkran(p[i], p[i + 1]));
      }
      g.stroke();
    }

    const szlakWidoczny = (s) => !(s.z > 2 && skala < 0.05);

    function rysujSzlaki(g) {
      if (ctx.gosc) {
        const planeta = wybrane?.planeta;
        if (!szlakiWidoczne || !planeta) return;
        const trasy = trasyPubliczne.filter((x) => norm(x.planeta) === planeta.klucz || norm(x.producent) === planeta.klucz);
        g.strokeStyle = '#3ddc84';
        g.globalAlpha = 0.82;
        g.lineWidth = 2.4;
        g.lineJoin = 'round';
        for (const x of trasy) {
          g.beginPath();
          g.moveTo(...naEkran(x.x1, x.y1));
          g.lineTo(...naEkran(x.x2, x.y2));
          g.stroke();
        }
        g.globalAlpha = 1;
        return;
      }
      g.strokeStyle = kolory.akcent;
      g.globalAlpha = 0.38;
      g.lineJoin = 'round';
      for (const s of D.szlaki) {
        if (!szlakWidoczny(s)) continue;
        g.lineWidth = s.z <= 1 ? 1.8 : 1;
        rysujSzlak(g, s);
      }
      g.globalAlpha = 1;
    }

    function rysujPlanety(g) {
      const r = skala > 0.5 ? 3 : skala > 0.1 ? 2 : 1.3;
      g.fillStyle = kolory.tekst;
      g.globalAlpha = skala > 0.1 ? 0.9 : 0.65;
      g.beginPath();
      for (const p of P) {
        const [sx, sy] = naEkran(p.x, p.y);
        if (sx < -10 || sy < -10 || sx > szer + 10 || sy > wys + 10) continue;
        g.moveTo(sx + r, sy);
        g.arc(sx, sy, r, 0, Math.PI * 2);
      }
      g.fill();
      g.globalAlpha = 1;
      // Planety zastrzeżone: romb w kolorze ZPH, nazwa zawsze widoczna.
      g.font = `11px ${kroj}`;
      for (const p of dodatkowe) {
        if (!p.zastrzezona) continue;
        const [sx, sy] = naEkran(p.x, p.y);
        g.fillStyle = kolory.zph;
        g.beginPath();
        g.moveTo(sx, sy - 5); g.lineTo(sx + 5, sy); g.lineTo(sx, sy + 5); g.lineTo(sx - 5, sy);
        g.fill();
        napis(g, p.nazwa, sx + 8, sy + 4);
      }
      // Nazwy: tylko z bliska; w ciasnym miejscu zmieniają się najwyżej cztery, reszta po przybliżeniu.
      const pokazNazwyPlanet = skala >= 0.09;
      if (pokazNazwyPlanet) {
      g.font = `11px ${kroj}`;
      g.fillStyle = kolory.slaby;
      for (const p of P) {
        if (p.zastrzezona) continue;
        const [sx, sy] = naEkran(p.x, p.y);
        if (sx < 0 || sy < 0 || sx > szer || sy > wys) continue;
        // W widoku układu nazwa stoi przy planecie na orbicie, nie przy słońcu.
        if (skala >= PROG_UKLADU && cykle.get(p.nazwa)) continue;
        napis(g, p.nazwa, sx + r + 7, sy + 4, { waga: 3, faz: 4, odstep: r + 7, tlo: true });
      }
      }
      if (czyGM()) {
        g.save();
        g.font = `bold 10px ${kroj}`;
        for (const p of P) {
          const ile = graczeWUkladzie(p).length;
          const [sx, sy] = naEkran(p.x, p.y);
          if (sx < -20 || sy < -20 || sx > szer + 20 || sy > wys + 20) continue;
          if (ile) {
            g.fillStyle = kolory.akcent;
            g.beginPath(); g.arc(sx, sy, 8, 0, Math.PI * 2); g.fill();
            g.fillStyle = kolory.tlo;
            g.textAlign = 'center'; g.textBaseline = 'middle';
            g.fillText(String(ile), sx, sy + 0.5);
            g.textAlign = 'start'; g.textBaseline = 'alphabetic';
          }
        }
        g.restore();
      }
    }

    // Napis z obwódką w kolorze tła, czytelny na szlakach i siatce. Na płótnach mapy tylko zgłoszony: rysuje go koniec klatki.
    function napis(g, tekst, x, y, opcje) {
      if (g === cw || g === c) { napisy.dodaj(g === cw, g, dpr, String(tekst), x, y, opcje); return; }
      g.save();
      g.strokeStyle = kolory.tlo;
      g.lineWidth = 4;
      g.lineJoin = 'round';
      g.strokeText(tekst, x, y);
      g.restore();
      g.fillText(tekst, x, y);
    }

    function znacznik(p, kolor, tekst, puls) {
      // W widoku układu znacznik stoi przy planecie (na jej orbicie), nie w słońcu.
      const [sx, sy] = pozycjaPlanety(p);
      c.strokeStyle = kolor;
      c.fillStyle = kolor;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(sx, sy, 7, 0, Math.PI * 2);
      c.stroke();
      if (puls !== undefined) {
        c.globalAlpha = 1 - puls;
        c.beginPath();
        c.arc(sx, sy, 7 + puls * 18, 0, Math.PI * 2);
        c.stroke();
        c.globalAlpha = 1;
      }
      if (tekst) {
        c.font = `bold 12px ${kroj}`;
        napis(c, tekst, sx + 12, sy - 12);
      }
    }

    // Odcinek przycięty do ekranu (z zapasem). Przy dużym zbliżeniu końce leżą miliardy pikseli poza
    // ekranem — canvas takich linii nie rysuje — a znacznik jednostki poza ekranem był pomijany razem
    // z linią kursu. Stąd znikająca trajektoria przy części przybliżeń.
    function liniaNaEkranie(g, ax, ay, bx, by) {
      const m = 50, x0 = -m, y0 = -m, x1 = szer + m, y1 = wys + m;
      let t0 = 0, t1 = 1;
      const dx = bx - ax, dy = by - ay;
      for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]]) {
        if (p === 0) { if (q < 0) return false; continue; }
        const r = q / p;
        if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
      }
      g.moveTo(ax + dx * t0, ay + dy * t0); g.lineTo(ax + dx * t1, ay + dy * t1);
      return true;
    }

    // ---------- rejestrator skoków (diagnostyka mrugań; włączany adresem ?rejestr albo localStorage „mapa-rejestr” = 1) ----------
    // W widoku układu co klatkę: mój znacznik i zaznaczona jednostka względem swojej planety oraz planeta względem słońca,
    // w km (niezależnie od kamery). Skok = odejście od ruchu przewidzianego z poprzednich klatek o więcej niż 3 px na ekranie.
    // Zapisuje też zmiany pól jednostek w każdej odpowiedzi serwera. Plakietka w rogu mapy kopiuje wpisy do schowka.
    const rejestr = (() => { try { return /[?&]rejestr\b/.test(location.search) || localStorage.getItem('mapa-rejestr') === '1'; } catch { return false; } })()
      ? { wpisy: [], ost: new Map(), odp: 0, licznik: h('span', 'Skoki: 0') } : null;
    const POLA_REJESTRU = ['planeta', 'orbita', 'kurs', 'podejscie', 'manewr', 'lot_nad', 'przelot', 'atmosfera', 'dok', 'na_ladowisku', 'reczny', 'podswietlny', 'lot', 'uklad_k'];
    const migawka = (o) => Object.fromEntries(POLA_REJESTRU.filter((k) => o?.[k] != null).map((k) => [k, o[k]]));
    function rejestrWpis(w) {
      rejestr.wpisy.push({ czas: new Date().toISOString().slice(11, 23), t: +teraz().toFixed(3), zegar: ROZNICA_ZEGARA.ms, ...w });
      if (rejestr.wpisy.length > 300) rejestr.wpisy.shift();
      rejestr.licznik.textContent = `Skoki: ${rejestr.wpisy.filter((x) => x.typ === 'skok').length} · wpisy: ${rejestr.wpisy.length}`;
    }
    function rejestrDane(stare, nowe) {
      rejestr.odp = performance.now();
      const sledzone = new Set([mojZnacznik()?.id, wybrane?.obiekt?.id].filter((x) => x != null));
      for (const id of sledzone) {
        const a = stare.find((x) => x.id === id), b = nowe.find((x) => x.id === id);
        const ma = JSON.stringify(migawka(a)), mb = JSON.stringify(migawka(b));
        if (ma !== mb) rejestrWpis({ typ: 'dane', id, przed: migawka(a), po: migawka(b) });
      }
    }
    function rejestruj() {
      if (skala < PROG_UKLADU) { rejestr.ost.clear(); return; }
      const t = teraz(), moj = mojZnacznik(), cele = [];
      if (moj) cele.push(moj);
      if (wybrane?.obiekt && wybrane.obiekt.id !== moj?.id) cele.push(wybrane.obiekt);
      for (const o of cele) {
        const p = planetaObiektu(o);
        if (!p || o.typ === 'postac') continue;            // postacie stoją wokół planety w pikselach: przybliżenie to nie skok
        const u = ukladNaEkranie(p);
        if (!u) { if (rejestr.ost.get(o.id)?.u) rejestrWpis({ typ: 'skok', id: o.id, co: 'planeta bez danych układu (cykl)', planeta: p.nazwa }); rejestr.ost.set(o.id, { u: false }); continue; }
        const [px, py] = pozycjaPlanety(p), [ox, oy] = punktObiektu(o);
        const s = { u: true, t, ref: o, x: (ox - px) / u.skm, y: (oy - py) / u.skm, plx: u.ksiezyc ? 0 : (px - u.sx) / u.skm, ply: u.ksiezyc ? 0 : (py - u.sy) / u.skm };
        const a = rejestr.ost.get(o.id);
        rejestr.ost.set(o.id, s);
        if (!a?.u || s.t <= a.t) continue;
        const dt = s.t - a.t, prog = 3 / u.skm;
        // Przewidywanie: ruch z poprzedniego kroku (planeta po orbicie, okręt w locie); bez niego — stoi.
        const vx = a.vx ?? 0, vy = a.vy ?? 0, vpx = a.vpx ?? 0, vpy = a.vpy ?? 0;
        const blad = Math.hypot(s.x - (a.x + vx * dt), s.y - (a.y + vy * dt)), bladPl = Math.hypot(s.plx - (a.plx + vpx * dt), s.ply - (a.ply + vpy * dt));
        Object.assign(s, { vx: (s.x - a.x) / dt, vy: (s.y - a.y) / dt, vpx: (s.plx - a.plx) / dt, vpy: (s.ply - a.ply) / dt });
        if (blad > prog || bladPl > prog) {
          rejestrWpis({ typ: 'skok', id: o.id, nazwa: o.nazwa, planeta: p.nazwa, co: bladPl > prog ? 'planeta' : 'jednostka',
            km: Math.round(Math.max(blad, bladPl)), px: Math.round(Math.max(blad, bladPl) * u.skm), skala: Math.round(skala),
            podmieniony: a.ref !== o, poOdswiezeniu_ms: Math.round(performance.now() - rejestr.odp), przed: [Math.round(a.x), Math.round(a.y)], po: [Math.round(s.x), Math.round(s.y)],
            rodzina: obiektyMapy.filter((x) => planetaObiektu(x) === p && x.typ !== 'postac').length, obiekt: migawka(o) });
          delete s.vx; delete s.vy; delete s.vpx; delete s.vpy;       // po skoku bez przewidywania
        }
      }
    }
    if (rejestr) {
      const kopiuj = h('button', { type: 'button', onclick: async () => {
        const tekst = JSON.stringify({ urzadzenie: navigator.userAgent, wpisy: rejestr.wpisy }, null, 1);
        try { await navigator.clipboard.writeText(tekst); kopiuj.textContent = 'Skopiowano'; }
        catch { const pole = h('textarea', { style: 'position:fixed;inset:10%;z-index:99;font-size:10px' }, tekst); document.body.append(pole); pole.select(); pole.onblur = () => pole.remove(); }
        setTimeout(() => { kopiuj.textContent = 'Kopiuj rejestr'; }, 2000);
      } }, 'Kopiuj rejestr');
      w.append(h('div.mapa-rejestr', rejestr.licznik, kopiuj));
    }

    function klatka(t) {
      ramka = requestAnimationFrame(klatka);
      if (animacja) animacja(t);
      if (!D || !warstwa.width || !warstwa.height) return; // np. ekran w trakcie obrotu
      if (rejestr) { try { rejestruj(); } catch (e) { rejestrWpis({ typ: 'blad', tresc: e.message }); } }
      // Śledzenie ciała w widoku układu: planety krążą naprawdę (dziesiątki km/s), więc w rzeczywistej
      // skali kamera leci za ciałem, w które przybliżano, i trzyma je w tym samym miejscu ekranu.
      if (sledz) {
        const p = skala >= PROG_UKLADU ? sledz.poz() : null;
        if (!p) sledz = null;
        else if (Math.abs(p[0] - sledz.ekran[0]) + Math.abs(p[1] - sledz.ekran[1]) > 0.05) {
          camKx += (p[0] - sledz.ekran[0]) / pxNaKm(); camKy -= (p[1] - sledz.ekran[1]) / pxNaKm();
          scalKamere(); odswiez();
        }
      }
      if (brudna) { rysujWarstwe(); brudna = false; odswiezSkale(); }
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(warstwa, 0, 0);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Statki transportowców co klatkę z zegara świata (płynnie także przy x3600), bez przerysowania warstwy galaktyki.
      ttd.rysujRuch(c);

      // Najechany i wybrany szlak.
      for (const [s, alfa] of [[najechane?.szlak, 0.7], [wybrane?.szlak, 1]]) {
        if (!s) continue;
        c.strokeStyle = kolory.akcent2;
        c.globalAlpha = alfa;
        c.lineWidth = 2.5;
        c.lineJoin = 'round';
        rysujSzlak(c, s);
        c.globalAlpha = 1;
      }
      // Kurs w nadprzestrzeni: linia przerywana z bieżącej pozycji do celu.
      if (tuPlaneta && celPlaneta) {
        const [ax, ay] = naEkran(tuPlaneta.x, tuPlaneta.y);
        const [bx, by] = naEkran(celPlaneta.x, celPlaneta.y);
        c.strokeStyle = kolory.zph;
        c.lineWidth = 1.5;
        c.setLineDash([6, 6]);
        c.lineDashOffset = -t / 60;
        c.beginPath(); liniaNaEkranie(c, ax, ay, bx, by); c.stroke();
        c.setLineDash([]);
        znacznik(celPlaneta, kolory.zph, 'Cel skoku');
      }
      for (const { planeta, statki } of statkiNaMapie) {
        if (planeta === tuPlaneta) continue;
        znacznik(planeta, kolory.akcent2, statki.length === 1 ? statki[0].nazwa : `Statki: ${statki.length}`);
      }
      rysujPoswiateUkladow(t);
      rysujUklady(t);
      rysujPierscienie();
      rysujObiektyTla();
      rysujMiejsca();
      rysujKlucze();
      rysujPatrole();
      const moj = mojZnacznik();
      // Korytarze skoków są warstwą szczegółową: pokazuj tylko trasy kończące się
      // w aktualnie klikniętym układzie. Bez wyboru nie zaśmiecają mapy GM.
      const wybranyUklad = czyGM() ? wybrane?.planeta : null;
      if (wybranyUklad) {
        const skoki = new Map();
        for (const o of obiektyMapy) {
          if (!o.lot || !wNadprzestrzeni(o) || !Number.isFinite(Number(o.lot.start_x)) || !Number.isFinite(Number(o.lot.start_y))) continue;
          const celPasuje = o.lot.planeta
            ? norm(o.lot.planeta) === wybranyUklad.klucz
            : Math.hypot(Number(o.lot.x) - wybranyUklad.x, Number(o.lot.y) - wybranyUklad.y) < STREFA_UKLADU_PC;
          if (!celPasuje) continue;
          const a = [Number(o.lot.start_x), Number(o.lot.start_y)], b = [Number(o.lot.x), Number(o.lot.y)];
          const ka = a.map((v) => v.toFixed(4)).join(','), kb = b.map((v) => v.toFixed(4)).join(','), klucz = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
          if (!skoki.has(klucz)) skoki.set(klucz, { a, b, ile: 0 });
          skoki.get(klucz).ile++;
        }
        for (const s of skoki.values()) {
          const [ax, ay] = naEkran(...s.a), [bx, by] = naEkran(...s.b), [mx, my] = naEkran((s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2);
          c.save(); c.strokeStyle = '#3ddc84'; c.fillStyle = '#3ddc84'; c.globalAlpha = 0.4 + Math.min(0.55, Math.log2(s.ile + 1) * 0.16);
          c.lineWidth = Math.min(6, 1.5 + Math.log2(s.ile) * 1.2); c.setLineDash([7, 6]); c.beginPath(); liniaNaEkranie(c, ax, ay, bx, by); c.stroke(); c.setLineDash([]);
          c.font = `bold 11px ${kroj}`; napis(c, `×${s.ile}`, mx + 5, my - 5); c.restore();
        }
      }
      for (const o of obiektyMapy) {
        if (naPokladzie(o)) continue;
        if (czyGM() && o.gracz && o.typ === 'postac') continue;
        if (!npcRadarWidocznyGM(o)) continue;
        // Korytarz ruchu pokazuje zagregowany strumień, ale rzeczywiste jednostki (np. Walako)
        // pozostają widoczne jako poruszające się znaczniki także podczas skoku.
        const zw = grupaZwinieta(o);
        if (zw && !zw.glowny) continue;
        const [sx, sy] = punktObiektu(o);
        const kolor = kolorObiektu(o);
        let kursRys = kursTeraz(o);
        // Linie kursu najpierw: widać je także wtedy, gdy sama jednostka jest poza ekranem.
        if (o.lot) {
          // Skok do punktu układu: linia kończy się w tym punkcie (km od słońca), nie w słońcu.
          const plCel = !o.lot_k && o.lot.planeta ? wgKlucza.get(norm(o.lot.planeta)) : null;
          const [cx, cy] = o.lot_k ? naEkran(o.lot.x, o.lot.y, o.lot_k[0], o.lot_k[1]) : plCel ? pozycjaPlanety(plCel) : naEkran(o.lot.x, o.lot.y);
          c.save(); c.strokeStyle = '#3ddc84'; c.globalAlpha = 0.9; c.setLineDash([5, 5]); c.beginPath(); liniaNaEkranie(c, sx, sy, cx, cy); c.stroke(); c.setLineDash([]); c.restore();
          if (wNadprzestrzeni(o)) kursRys = Math.atan2(-(cy - sy), cx - sx) / RAD;
        }
        if (o.podswietlny && teraz() < o.podswietlny.do && (!(o.id < 0) || wybrane?.obiekt?.id === o.id)) { // tło: linia tylko zaznaczonej
          // Lot podświetlny: kropkowana linia do celu.
          const l = lotWidok(o.podswietlny), b = l.planeta ? wgKlucza.get(norm(l.planeta)) : null;
          const punktyTrasy = Array.isArray(l.trasa) && l.trasa.length >= 2
            ? l.trasa.map((p) => naEkran(l.x0, l.y0, Number(p[0]), Number(p[1]))) : null;
          const [cx, cy] = l.k1 && !b ? naEkran(l.x1, l.y1, l.k1[0], l.k1[1])
            : b && Math.hypot(l.x1 - l.x0, l.y1 - l.y0) < 0.05 ? pozycjaPlanety(b) : naEkran(l.x1, l.y1);
          c.save(); c.strokeStyle = '#3ddc84'; c.globalAlpha = 0.9; c.setLineDash([2, 4]); c.beginPath();
          if (punktyTrasy) for (let i = 0; i < punktyTrasy.length - 1; i++) liniaNaEkranie(c, punktyTrasy[i][0], punktyTrasy[i][1], punktyTrasy[i + 1][0], punktyTrasy[i + 1][1]);
          else liniaNaEkranie(c, sx, sy, cx, cy);
          c.stroke(); c.setLineDash([]); c.restore();
        }
        if (o.reczny?.autopilot && (!(o.id < 0) || wybrane?.obiekt?.id === o.id)) {
          // Autopilot na fizyce steru: przewidywana trasa od bieżącego ruchu (łuk, zawracanie, przelot) — co sekundę na nowo.
          const przew = trasaLotu(o);
          if (przew && przew.punkty.length > 1) {
            const pkt = przew.punkty.map((p) => naEkran(o.x, o.y, p[0], p[1]));
            c.save(); c.strokeStyle = '#3ddc84'; c.globalAlpha = 0.9; c.setLineDash([2, 4]); c.beginPath();
            liniaNaEkranie(c, sx, sy, pkt[1][0], pkt[1][1]);
            for (let i = 1; i < pkt.length - 1; i++) liniaNaEkranie(c, pkt[i][0], pkt[i][1], pkt[i + 1][0], pkt[i + 1][1]);
            c.stroke(); c.setLineDash([]); c.restore();
          }
        }
        if (o.dolot && teraz() < o.dolot.do) {
          // Dolot na inny wariant orbity: kropkowana linia po promieniu do miejsca na docelowej orbicie.
          const pl = planetaObiektu(o), u = pl && ukladNaEkranie(pl);
          if (u) {
            const Rpl = (u.srednicaKm || 12000) / 2, rTeraz = promienOrbity(Rpl, o, teraz()), rCel = promienWariantu(Rpl, o.dolot.na);
            if (rCel && rTeraz > 0) {
              const [px, py] = pozycjaPlanety(pl), f = rCel / rTeraz;
              c.save(); c.strokeStyle = '#3ddc84'; c.globalAlpha = 0.9; c.setLineDash([2, 4]); c.beginPath();
              liniaNaEkranie(c, sx, sy, px + (sx - px) * f, py + (sy - py) * f); c.stroke(); c.setLineDash([]); c.restore();
            }
          }
        }
        if (sx < -12 || sy < -12 || sx > szer + 12 || sy > wys + 12) continue;
        if (zw && zw.ile > 1) {
          c.save(); c.font = `bold 10px ${kroj}`; c.fillStyle = kolory.tekst;
          napis(c, `${o.flota.grupa || o.flota.nazwa} ×${zw.ile}`, sx + 9, sy + 12);
          c.restore();
        }
        c.save(); c.fillStyle = kolor; c.strokeStyle = kolor; c.lineWidth = 1.7;
        if (o.bitwa) { c.globalAlpha = 0.28 + (Math.sin(t / 180) + 1) * 0.16; c.beginPath(); c.arc(sx, sy, 12 + (t % 900) / 120, 0, Math.PI * 2); c.stroke(); c.globalAlpha = 1; }
        c.beginPath();
        // Rzeczywista długość, gdy okręt na ekranie jest większy od znacznika; inaczej znacznik.
        const rz = rozmiarNaEkranie(o);
        if (rz && rz >= 12) {
          // Prawdziwa wielkość: kształt okrętu (kadłub ciemniejszy, obrys w kolorze strony).
          sylwetkaOkretu(c, o, sx, sy, kursRys, rz);
          c.globalAlpha = 0.35; c.fill(); c.globalAlpha = 1; c.lineWidth = Math.min(2, Math.max(1, rz / 120)); c.stroke();
          c.beginPath();
        } else if (o.znacznik === 'trojkat') strzalka(c, sx, sy, kursRys, rz ?? 8);
        else if (o.znacznik === 'komrk') sylwetkaKomrk(c, sx, sy, kursRys, rz ?? 10);
        else if (o.znacznik === 'kwadrat') { const r = rz ?? 5; c.rect(sx - r, sy - r, r * 2, r * 2); }
        else if (o.znacznik === 'romb') { const r = rz ?? 7; c.moveTo(sx, sy - r); c.lineTo(sx + r, sy); c.lineTo(sx, sy + r); c.lineTo(sx - r, sy); c.closePath(); }
        else c.arc(sx, sy, rz ?? 5, 0, Math.PI * 2);
        c.fill();
        if ((najechane?.obiekt?.id === o.id) || (wybrane?.obiekt?.id === o.id)) { c.beginPath(); c.arc(sx, sy, Math.max(10, (rz ?? 0) + 4), 0, Math.PI * 2); c.stroke(); }
        c.restore();
        if (o === moj) {
          // moja postać albo statek, na którym jestem: sam pulsujący pierścień radaru (bez napisu)
          const f = (t % 1800) / 1800;
          c.save(); c.strokeStyle = kolory.akcent; c.globalAlpha = 1 - f; c.lineWidth = 1.5;
          c.beginPath(); c.arc(sx, sy, (rozmiarNaEkranie(o) ?? 0) + 8 + f * 16, 0, Math.PI * 2); c.stroke(); c.restore();
        } else if (najechane?.obiekt?.id === o.id || wybrane?.obiekt?.id === o.id) {
          c.font = 'bold 12px monospace'; c.fillStyle = kolor;
          const label = nazwaPostaci(o);
          napis(c, label, sx + 10, sy - 7, { przypiety: true });
        }
        if ((wybrane?.obiekt?.id === o.id || o === moj) && o.podswietlny && teraz() < o.podswietlny.do) {
          c.font = `10px ${kroj}`; c.fillStyle = '#3ddc84';
          const v = `${liczba(o.podswietlny.predkosc_kms || 0, 1)} km/s`;
          napis(c, `PRĘDKOŚĆ ${v}`, sx + 10, sy + 9);
        } else if ((wybrane?.obiekt?.id === o.id || o === moj) && o.lot && wNadprzestrzeni(o)) {
          c.font = `10px ${kroj}`; c.fillStyle = '#3ddc84';
          napis(c, `PRĘDKOŚĆ ${liczba(o.lot.predkosc_pc_doba || 0, 1)} pc/dobę`, sx + 10, sy + 9);
        }
      }
      // Wykrycia radarowe skoków: kierunek, szacowany punkt wyjścia z marginesem błędu i ETA.
      for (const w of pozycja?.wykrycia || []) {
        const [ax, ay] = naEkran(w.x0, w.y0);
        const [bx, by] = naEkran(w.x, w.y);
        // Cienka przerywana linia i okrąg niepewności (wypełniony tylko, gdy mały — po zbliżeniu okrąg
        // przykrywał cały ekran na żółto). Opis dopiero po najechaniu kursorem na punkt wyjścia.
        const r = Math.max(4, w.margines * skala);
        c.save(); c.strokeStyle = KOLOR_WYKRYCIA; c.fillStyle = KOLOR_WYKRYCIA; c.lineWidth = 1;
        c.globalAlpha = 0.45; c.setLineDash([2, 6]); c.beginPath(); liniaNaEkranie(c, ax, ay, bx, by); c.stroke();
        c.setLineDash([]);
        if (r < 60) { c.globalAlpha = 0.1; c.beginPath(); c.arc(bx, by, r, 0, Math.PI * 2); c.fill(); }
        if (r < Math.max(szer, wys)) { c.globalAlpha = 0.4; c.beginPath(); c.arc(bx, by, r, 0, Math.PI * 2); c.stroke(); }
        c.restore();
        if (wykrycieNad === w.id) {
          c.font = '11px monospace'; c.fillStyle = KOLOR_WYKRYCIA;
          const eta = w.eta * 1000 > terazMs() ? `ETA ~${czasGry(w.eta)}` : 'wyjście szacowane';
          napis(c, `Wykryty skok · ${w.nazwa} · ${eta} · wykrył: ${w.wykryl}`, bx + Math.min(r, 40) + 6, by + 4, { przypiety: true });
        }
      }
      if (tuPlaneta && !mojZnacznik()) znacznik(tuPlaneta, kolory.akcent, '', (t % 1800) / 1800);
      if (wybrane?.punkt) {
        // Wybrany punkt mapy: celownik.
        const pk = wybrane.punkt;
        const [sx, sy] = pk.k ? naEkran(pk.x, pk.y, pk.k[0], pk.k[1]) : naEkran(pk.x, pk.y);
        c.save(); c.strokeStyle = kolory.akcent2; c.lineWidth = 1.5; c.beginPath();
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(sx + dx * 3, sy + dy * 3); c.lineTo(sx + dx * 11, sy + dy * 11); }
        c.stroke(); c.restore();
      }
      rysujStudnieWybranego(c);
      for (const [x, alfa] of [[najechane, 0.7], [wybrane, 1]]) {
        const p = x?.planeta || x?.gwiazda;
        if (!p) continue;
        const u = skala >= PROG_UKLADU ? ukladNaEkranie(p) : null;
        let sx, sy, r = 9, opis = p.nazwa;
        if (x.gwiazda && u) {
          const gw = u.cykl.gwiazdy?.[0];
          [sx, sy] = [u.sx, u.sy];
          r = Math.max(9, Math.max(minimalnyPromienGwiazdy(gw || {}), (gw?.promien_km || 696000) * u.skm) + 4);
          opis = `Gwiazda ${p.nazwa}${gw ? ` · ${gw.typ}` : ''}`;
        } else if (u) {
          [sx, sy] = [u.px, u.py];
          r = Math.max(9, u.rp + 4);
          opis = `${u.ksiezyc ? 'Księżyc' : 'Planeta'} ${p.nazwa}`;
        } else [sx, sy] = naEkran(p.x, p.y);
        if (r > Math.max(szer, wys) * 2) continue;
        c.globalAlpha = alfa;
        c.strokeStyle = kolory.akcent2;
        c.lineWidth = 1.5;
        c.strokeRect(sx - r, sy - r, r * 2, r * 2);
        c.font = `13px ${kroj}`;
        c.fillStyle = kolory.akcent2;
        napis(c, opis, sx + r + 4, sy + r + 9, { przypiety: true });
        c.globalAlpha = 1;
      }
      napisy.rysuj(c, t, szer, wys, dpr);
    }

    // ---------- trafienia ----------

    function trafienie(sx, sy) {
      let najblizszyObiekt = null, odlObiektu = 15;
      for (const obiekt of obiektyMapy) {
        if (naPokladzie(obiekt)) continue;
        if (!npcRadarWidocznyGM(obiekt)) continue;
        const zw = grupaZwinieta(obiekt);
        if (zw && !zw.glowny) continue;
        const [px, py] = punktObiektu(obiekt);
        const d = Math.hypot(px - sx, py - sy) - (rozmiarNaEkranie(obiekt) ?? 0);
        if (d < odlObiektu) { odlObiektu = d; najblizszyObiekt = obiekt; }
      }
      // Klucz myśliwców: wybiera okręt macierzysty (tam są rozkazy kluczy).
      for (const k of klucze) {
        if (kluczPrzyOkrecie(k)) continue;
        const pt = punktKlucza(k);
        const m = pt && obiektyMapy.find((x) => x.id === k.okret_id);
        const d = pt ? Math.hypot(pt[0] - sx, pt[1] - sy) : Infinity;
        if (m && d < odlObiektu) { odlObiektu = d; najblizszyObiekt = m; }
      }
      // Ciała: w widoku układu słońce, planeta i księżyc to osobne cele (każde w swoim miejscu na ekranie);
      // przy małym zbliżeniu układ to jedna kropka — wtedy wybiera się planetę.
      let najblizsza = null, odl = 16, slonce = null;
      for (const p of P) {
        const u = skala >= PROG_UKLADU && Math.hypot(...naMape(sx, sy).map((v, i) => v - (i ? p.y : p.x))) < 3e-3 ? ukladNaEkranie(p) : null;
        if (u) {
          const dp = Math.hypot(u.px - sx, u.py - sy) - u.rp;
          if (dp < odl) { odl = dp; najblizsza = p; slonce = null; }
          if (!u.ksiezyc) {
            const gw = u.cykl.gwiazdy?.[0];
            const rs = Math.max(minimalnyPromienGwiazdy(gw || {}), (gw?.promien_km || 696000) * u.skm);
            const ds = Math.hypot(u.sx - sx, u.sy - sy) - rs;
            if (ds < odl) { odl = ds; najblizsza = p; slonce = u; }
          }
          continue;
        }
        for (const [px, py] of [naEkran(p.x, p.y), pozycjaPlanety(p)]) {
          const d = Math.hypot(px - sx, py - sy);
          if (d < odl) { odl = d; najblizsza = p; slonce = null; }
        }
      }
      // Obiekty tła (kopalnie, huty, porty…) — małe cele na tarczy planety albo na pierścieniu.
      let tlo = null, odlTla = 12;
      for (const ob of pozycja?.obiekty_tla || []) {
        const pt = punktTla(ob);
        if (!pt) continue;
        const d = Math.hypot(pt[0] - sx, pt[1] - sy);
        if (d < odlTla) { odlTla = d; tlo = ob; }
      }
      // Miejsca na powierzchni: znacznik pod kursorem wygrywa z tarczą i obiektami tła.
      const miejsce = miejscePod(sx, sy);
      if (miejsce && !(najblizszyObiekt && odlObiektu < 4)) return { miejsce };
      // Duża tarcza (super zbliżenie): pierwszeństwo mają małe cele — obiekt tła, jednostka; klik w pustą powierzchnię
      // wybiera planetę razem ze wskazanym punktem (współrzędne i lokalna godzina).
      const uDuza = najblizsza && !slonce ? ukladNaEkranie(najblizsza) : null;
      if (uDuza && !uDuza.ksiezyc && uDuza.rp > 40 && odl <= 0) {
        if (najblizszyObiekt && odlObiektu < 6) return { obiekt: najblizszyObiekt };
        if (tlo) return { tlo };
        return { planeta: najblizsza, geo: geoZEkranu(najblizsza, uDuza, sx, sy, teraz()) };
      }
      if (tlo && (!najblizszyObiekt || odlTla < odlObiektu)) return { tlo };
      // Klik w samą tarczę ciała (albo tuż przy kropce) wybiera ciało — cel podróży — nawet gdy
      // na jego orbicie stoi flota; jednostkę wybiera się klikiem w jej znacznik.
      if (najblizsza && (!najblizszyObiekt || (odl <= 3 && odlObiektu > 2))) return slonce ? { gwiazda: najblizsza } : { planeta: najblizsza };
      if (najblizszyObiekt) return { obiekt: najblizszyObiekt };
      if (!szlakiWidoczne) return null;
      const [mx, my] = naMape(sx, sy);
      const tol = 10 / skala;
      for (const s of D.szlaki) {
        if (!szlakWidoczny(s)) continue;
        const b = s.ramka;
        if (mx < b.minX - tol || mx > b.maxX + tol || my < b.minY - tol || my > b.maxY + tol) continue;
        for (const p of s.sciezki) {
          for (let i = 2; i < p.length; i += 2) {
            if (odcinek(mx, my, p[i - 2], p[i - 1], p[i], p[i + 1]) < tol) return { szlak: s };
          }
        }
      }
      return null;
    }

    function odcinek(px, py, x1, y1, x2, y2) {
      const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
      const t = l2 ? Math.max(0, Math.min(1, ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2)) : 0;
      return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
    }

    // ---------- karta wybranego obiektu ----------

    // Widok układu w karcie planety: planeta z dzienną i nocną stroną, kierunek słońca, księżyce
    // na orbitach i jednostki na orbicie ze strzałkami (rufa ku planecie). Liczone na żywo
    // z cyklu planety (api ?a=uklad, js/rdzen/astro.js); w małej ramce: obieg planety wokół słońca.
    // Plan skoku pokazywany przerywanymi liniami w widoku układu karty planety:
    // { planeta, kierunek (°, skąd leci flota → planeta), wariant, reczny, policzony, aktywny }.
    let planSkoku = null;
    let podgladTrasy = null; // szara prognoza pojawia się natychmiast po wybraniu skoku lub lotu
    let odswiezUkladKarty = null;
    const pokazPrognoze = (typ, dane, wynik = null, stan = 'liczenie') => {
      podgladTrasy = { typ, dane, wynik, stan };
      brudna = true;
    };

    function widokUkladu(p) {
      const W = 300, H = 220;
      const plotnoUkladu = h('canvas.mapa-uklad', { width: W * 2, height: H * 2, style: `width:${W}px;height:${H}px;max-width:100%` });
      const opis = h('div.slaby.maly-tekst');
      const sekcja = h('div.mapa-uklad-sekcja', h('div.slaby.maly-tekst', 'Układ planetarny'), plotnoUkladu, opis);
      let cykl = null;
      const g = plotnoUkladu.getContext('2d');
      g.scale(2, 2);
      const rysuj = () => {
        if (!plotnoUkladu.isConnected) { clearInterval(zegar); return; }
        if (!cykl) return;
        const t = teraz();
        const cx = W * 0.56, cy = H * 0.54, rp = 15;
        if (cykl.gwiazdy?.[0]?.typ === 'BH') {
          g.clearRect(0, 0, W, H); g.save(); g.strokeStyle = 'rgba(255, 145, 75, 0.9)'; g.lineWidth = 5; g.beginPath(); g.ellipse(cx, cy, 70, 20, -0.3, 0, Math.PI * 2); g.stroke();
          g.strokeStyle = 'rgba(255, 210, 140, 0.55)'; g.lineWidth = 2; g.beginPath(); g.ellipse(cx, cy, 49, 12, -0.3, 0, Math.PI * 2); g.stroke();
          g.fillStyle = '#030405'; g.beginPath(); g.arc(cx, cy, 27, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(255, 218, 160, 0.8)'; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, 27, 0, Math.PI * 2); g.stroke(); g.restore();
          if (!opis.childNodes.length || Date.now() - (opis._zmieniono || 0) >= 60000) { opis._zmieniono = Date.now(); wyczysc(opis).append(h('div', 'Supermasywna czarna dziura · brak planet i księżyców')); }
          return;
        }
        const u = stanUkladu(cykl, t);
        const ekr = (kat) => -kat * RAD;
        g.clearRect(0, 0, W, H);
        // kierunek słońca: smuga światła od strony słońca
        const as = ekr(u.katSlonca);
        const [sr, sg, sb] = cykl.gwiazdy?.[0]?.rgb || [255, 214, 120];
        g.save(); g.strokeStyle = `rgba(${sr}, ${sg}, ${sb}, 0.35)`; g.lineWidth = 1;
        for (let i = -3; i <= 3; i++) {
          const dx = Math.cos(as), dy = Math.sin(as), px = -dy * i * 7, py = dx * i * 7;
          g.beginPath(); g.moveTo(cx + dx * 140 + px, cy + dy * 140 + py); g.lineTo(cx + dx * (rp + 6) + px, cy + dy * (rp + 6) + py); g.stroke();
        }
        g.fillStyle = `rgba(${sr}, ${sg}, ${sb}, 0.9)`; g.font = '10px monospace';
        g.fillText('Słońce', Math.max(4, Math.min(W - 44, cx + Math.cos(as) * 120 - 18)), Math.max(12, Math.min(H - 4, cy + Math.sin(as) * 90)));
        g.restore();
        // księżyce: orbity w skali logarytmicznej
        // (kolejność od najbliższego; odległości schematyczne, nie w skali)
        u.ksiezyce.forEach((k, i) => {
          const r = 38 + (Math.min(W, H) / 2 - 48) * (i + 1) / u.ksiezyce.length;
          g.strokeStyle = 'rgba(160, 190, 220, 0.25)'; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
          const a = ekr(k.kat), mx = cx + Math.cos(a) * r, my = cy + Math.sin(a) * r;
          g.fillStyle = '#9fb2c4'; g.beginPath(); g.arc(mx, my, 3.5, 0, Math.PI * 2); g.fill();
          g.fillStyle = 'rgba(30, 30, 40, 0.8)'; g.beginPath(); g.arc(mx, my, 3.5, as + Math.PI / 2, as - Math.PI / 2); g.fill();
          g.fillStyle = '#9fb2c4'; g.font = '9px monospace'; g.fillText(k.nazwa, mx + 5, my - 4);
        });
        // planeta: noc i oświetlona połowa od strony słońca
        g.fillStyle = '#1b2433'; g.beginPath(); g.arc(cx, cy, rp, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#6fa8d8'; g.beginPath(); g.arc(cx, cy, rp, as - Math.PI / 2, as + Math.PI / 2); g.closePath(); g.fill();
        // jednostki na orbicie
        const jednostki = obiektyMapy.filter((o) => planetaObiektu(o) === p && ['statek', 'jednostka'].includes(o.typ) && !wNadprzestrzeni(o, t));
        const grupy = new Map();
        for (const o of jednostki) {
          const klucz = o.flota?.kod || `o:${o.id}`;
          if (!grupy.has(klucz)) grupy.set(klucz, []);
          grupy.get(klucz).push(o);
        }
        const linie = [];
        [...grupy.values()].forEach((lista, nr) => {
          lista.forEach((o, i) => {
            const miejsce = miejsceNaOrbicie(o, t) + (i - (lista.length - 1) / 2) * Math.min(10, 80 / lista.length);
            const r = rp + 9 + nr * 6, a = ekr(miejsce);
            const kolor = kolorObiektu(o);
            g.fillStyle = kolor; g.beginPath(); strzalka(g, cx + Math.cos(a) * r, cy + Math.sin(a) * r, kursTeraz(o, t), 6); g.fill();
          });
          const o = lista[0];
          const st = stronaOrbity(cykl, miejsceNaOrbicie(o, t), t);
          linie.push(`${o.flota?.nazwa || o.nazwa}${o.rozbity ? ' (wrak na powierzchni)' : ''}: strona ${st.dzien ? 'dzienna' : 'nocna'}${st.ksiezyc ? `, między planetą a: ${st.ksiezyc}` : ''} · orbita ${Math.round(miejsceNaOrbicie(o, t))}° · kurs ${Math.round(kursTeraz(o, t))}°`);
        });
        // plan przylotu: przerywany okrąg wybranej orbity, linia przylotu z kierunku floty, punkt wyjścia
        const planKarty = planSkoku?.planeta === p.nazwa ? planSkoku : null;
        if (planKarty && planKarty.wariant !== 'krawedz') {
          const pl = planKarty;
          const odl = { bliska: rp + 14, srednia: rp + 32, daleka: rp + 52 }[pl.wariant] ?? rp + 14;
          const a = ekr(pl.kierunek + 180); // przylot od strony, z której nadlatuje flota
          const kolor = pl.policzony ? 'rgba(255, 214, 120, 0.95)' : 'rgba(255, 214, 120, 0.45)';
          g.save(); g.strokeStyle = kolor; g.fillStyle = kolor; g.lineWidth = 1.2; g.setLineDash([4, 4]);
          if (!pl.reczny) { g.beginPath(); g.arc(cx, cy, odl, 0, Math.PI * 2); g.stroke(); }
          if (pl.kierunek != null) {
            const koniec = pl.reczny ? rp + 8 : odl;
            const daleko = Math.hypot(W, H);
            g.beginPath(); g.moveTo(cx + Math.cos(a) * daleko, cy + Math.sin(a) * daleko); g.lineTo(cx + Math.cos(a) * koniec, cy + Math.sin(a) * koniec); g.stroke();
            g.setLineDash([]); g.beginPath(); strzalka(g, cx + Math.cos(a) * koniec, cy + Math.sin(a) * koniec, pl.kierunek, 6); g.fill();
          }
          g.restore();
        } else if (planKarty && planKarty.kierunek != null) {
          // Krawędź układu: wyjście na brzegu całego układu, daleko poza kadrem planety — strzałka zatrzymuje
          // się na brzegu kadru (od strony nadlotu) z opisem; dokładny punkt pokazuje ramka z obiegiem planety.
          const pl = planKarty;
          const a = ekr(pl.kierunek + 180);
          const kolor = pl.policzony ? 'rgba(255, 214, 120, 0.95)' : 'rgba(255, 214, 120, 0.45)';
          const dx = Math.cos(a), dy = Math.sin(a);
          const t0 = Math.min(dx ? ((dx > 0 ? W - 8 : 8) - cx) / dx : Infinity, dy ? ((dy > 0 ? H - 8 : 8) - cy) / dy : Infinity);
          const ex = cx + dx * t0, ey = cy + dy * t0;
          g.save(); g.strokeStyle = kolor; g.fillStyle = kolor; g.lineWidth = 1.2; g.setLineDash([4, 4]);
          g.beginPath(); g.moveTo(ex + dx * 40, ey + dy * 40); g.lineTo(ex, ey); g.stroke();
          g.setLineDash([]); g.beginPath(); strzalka(g, ex, ey, pl.kierunek, 6); g.fill();
          g.font = '9px monospace'; g.textAlign = ex > W / 2 ? 'right' : 'left';
          g.fillText('wyjście: krawędź układu', Math.max(10, Math.min(W - 10, ex - dx * 12)), Math.max(12, Math.min(H - 6, ey - dy * 14)));
          g.restore();
        }
        // ramka: obieg planety wokół słońca
        g.strokeStyle = 'rgba(255,255,255,0.15)'; g.strokeRect(4, 4, 62, 62);
        g.fillStyle = '#ffd678'; g.beginPath(); g.arc(35, 35, 3.5, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.2)'; g.beginPath(); g.arc(35, 35, 24, 0, Math.PI * 2); g.stroke();
        const ap = ekr(u.katPlanety);
        g.fillStyle = '#6fa8d8'; g.beginPath(); g.arc(35 + Math.cos(ap) * 24, 35 + Math.sin(ap) * 24, 3, 0, Math.PI * 2); g.fill();
        if (planKarty?.wariant === 'krawedz' && planKarty.kierunek != null) {
          // punkt wyjścia na brzegu układu (od strony nadlotu, względem słońca) i strzałka kursu
          const a = ekr(planKarty.kierunek + 180), bx = 35 + Math.cos(a) * 29, by = 35 + Math.sin(a) * 29;
          g.save(); g.strokeStyle = 'rgba(160,200,220,0.35)'; g.setLineDash([2, 3]); g.beginPath(); g.arc(35, 35, 29, 0, Math.PI * 2); g.stroke();
          g.setLineDash([]); g.fillStyle = 'rgba(255, 214, 120, 0.95)'; g.beginPath(); strzalka(g, bx, by, planKarty.kierunek, 5); g.fill(); g.restore();
        }
        const gwiazdy = (cykl.gwiazdy || []).map((x) => `${x.nazwa} (${x.typ})`).join(' + ');
        // Schemat układu rysuje się co sekundę, ale opis zmienia się najwyżej co minutę (nie skacze pod okiem).
        if (opis.childNodes.length && Date.now() - (opis._zmieniono || 0) < 60000) return;
        opis._zmieniono = Date.now();
        wyczysc(opis).append(...[gwiazdy ? `Gwiazda: ${gwiazdy}` : null, `Doba ${liczba(cykl.doba_h, 1)} h · rok ${liczba(cykl.rok_dni, 1)} dni · nachylenie osi ${liczba(cykl.nachylenie, 1)}°`, ...linie].filter(Boolean)
          .map((l) => h('div', l)));
      };
      odswiezUkladKarty = rysuj;
      const zegar = setInterval(rysuj, 1000);
      zLadowaniem(opis, api('uklad', undefined, { planeta: p.nazwa }), 'Dane astronawigacyjne').then((d) => { cykl = d.cykl; opis._zmieniono = 0; rysuj(); })
        .catch(() => { wyczysc(opis).append(h('div', 'Brak danych astronawigacyjnych układu.')); });
      return sekcja;
    }

    const NAZWY_WARIANTOW = { bliska: 'Bliska orbita', srednia: 'Średnia orbita', daleka: 'Daleka orbita', krawedz: 'Krawędź układu' };
    const czasTrwania = (s) => {
      s = Math.max(0, Math.round(s));
      const g = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
      return g ? `${g} h ${m} min` : m ? `${m} min` : `${s} s`;
    };

    // Sekcja w karcie planety dla dowódcy floty: skok do tego układu (automat: wariant orbity;
    // bez komputera: mostek liczy ręcznie współrzędne) albo dolot na inną orbitę, gdy flota już tu jest.
    // ---------- okienka krokowe (nawigacja floty) ----------
    // Kolejne widoki w tej samej ramce karty: „‹” wraca do poprzedniego kroku. Krok 1: co zrobić,
    // krok 2: wybór (orbita, lądowisko…), krok 3: szczegóły z komputera nawigacyjnego i rozkaz.
    function kroki() {
      const el = h('div.mapa-kroki');
      const stos = [];
      const pokaz = () => {
        wyczysc(el);
        const [tytul, tresc] = stos.at(-1);
        el.append(stos.length > 1 || tytul ? h('div.mapa-krok-glowa',
          stos.length > 1 ? h('button.mapa-wstecz', { type: 'button', 'aria-label': 'Wstecz', onclick: () => { stos.pop(); pokaz(); } }, '‹') : null,
          tytul ? h('b', tytul) : null) : null, tresc);
      };
      return {
        el,
        dalej(tytul, tresc) { stos.push([tytul, tresc]); pokaz(); },
        zamien(tytul, tresc) { stos[stos.length - 1] = [tytul, tresc]; pokaz(); },
        doPoczatku() { stos.splice(1); pokaz(); },
      };
    }
    const tabelaPlanu = (wiersze) => h('table.tabela.mapa-plan', wiersze.filter(Boolean).map(([k, v]) => h('tr', h('th', k), v?.tagName === 'TD' ? v : h('td', v))));   // zywa() to już komórka
    const odlKm = (km) => (km >= KM_NA_AU * 0.1 ? `${liczba(km / KM_NA_AU, 2)} j.a.` : `${liczba(km)} km`);
    const odlTrasy = (km) => (km >= KM_NA_PC * 0.05 ? `${liczba(km / KM_NA_PC, 1)} pc` : odlKm(km));
    const blad = (e) => h('p.maly-tekst.mapa-blad', e.message || String(e));
    const liczy = () => h('div.mapa-liczy', pasekLadowania('Komputer nawigacyjny liczy'));
    // Małe okienka mapy: pasek ładowania, dopóki zapytanie trwa (znika i po odpowiedzi, i po błędzie).
    const zLadowaniem = (el, obietnica, napis = 'Odbiór danych') => {
      const pasek = pasekLadowania(napis);
      el.prepend(pasek);
      return obietnica.finally(() => pasek.remove());
    };
    const pobierzFlotyNawigacji = () => {
      let zegar;
      return Promise.race([
        api('mapa_floty_gracza'),
        new Promise((_, odrzuc) => { zegar = setTimeout(() => odrzuc(new Error('Serwer nawigacji nie odpowiedział w 20 sekund.')), 20000); }),
      ]).finally(() => clearTimeout(zegar));
    };

    // Krok 3 skoku: plan z komputera (albo obliczenia mostka), potem rozkaz i „Skok w toku”.
    // Skok ze studni grawitacyjnej (api/studnia.php): potrzebna moc, bezpieczny limit hipernapędu i wybór przeciążenia
    // (mniej lotu do punktu skoku za ryzyko uszkodzeń) — zmiana liczy plan od nowa.
    function krokSkoku(k, dane, poRozkazie, wTymOknie = false) {
      const tresc = h('div', liczy(), h('p.slaby.maly-tekst', 'Na mapie: szara trasa — obliczana; zielona — realizowana.'));
      pokazPrognoze('skok', dane);
      k[wTymOknie ? 'zamien' : 'dalej']('Skok w nadprzestrzeń', tresc);
      api('mapa_flota_rozkaz', { ...dane, plan: true, studnia: true }).then((w) => {
        pokazPrognoze('skok', dane, w, 'gotowe');
        przyjmijKatWejscia(w, dane);
        const wykonaj = h('button.przycisk.glowny.mapa-krok-akcja', { type: 'button', onclick: async () => {
          wykonaj.disabled = true;
          try {
            const r = await api('mapa_flota_rozkaz', dane);
            podgladTrasy = null;
            brudna = true;
            const info = h('p.maly-tekst');
            k.zamien('Skok w toku', h('div', tabelaPlanu([['Wejście w nadprzestrzeń', czasGry(r.wejscie)], ['ETA', czasGry(r.eta)]]),
              h('div.mapa-krok-przyciski', przyciskPrzerwij(r.rozkaz_id, info)), info));
            poRozkazie?.(r);
            przyjmijKatWejscia(r, dane);
            await pobierzPozycje();
          } catch (e) { wykonaj.disabled = false; tresc.append(blad(e)); }
        } }, 'Wykonaj skok');
        const kolizje = (w.jednostki || []).map((j) => j.kolizja).filter(Boolean);
        if (kolizje.length) { wykonaj.disabled = true; wykonaj.textContent = 'Trasa kolizyjna — zmień cel'; }
        const zeStudni = (w.jednostki || []).filter((j) => j.studnia), odmowy = zeStudni.filter((j) => j.studnia.odmowa);
        if (odmowy.length && !kolizje.length) { wykonaj.disabled = true; wykonaj.textContent = 'Za mało mocy na skok ze studni'; }
        // Studnia nie pozwala skoczyć stąd: lot podświetlny do miejsca, z którego można, i skok bez dalszych rozkazów.
        const zablokowane = (w.jednostki || []).filter((j) => j.kolizja || j.studnia?.odmowa);
        const doleci = (w.jednostki || []).some((j) => j.doleci);
        const mozeDoleciec = zablokowane.length > 0 && zablokowane.every((j) => j.dolot_s != null);
        // Przeszkoda po stronie innego układu: wyjście na jego brzegu omija jego studnie.
        const naKrawedz = !mozeDoleciec && dane.cel_planeta && dane.wariant !== 'krawedz' && zablokowane.some((j) => j.kolizja && !j.trasa_k0);
        if (doleci && !zablokowane.length) wykonaj.textContent = 'Leć i skocz';
        const podpowiedz = mozeDoleciec ? h('div',
          h('button.przycisk.glowny.mapa-krok-akcja', { type: 'button', onclick: () => krokSkoku(k, { ...dane, dolec: 1 }, poRozkazie, true) }, 'Doleć podświetlnie i skocz'),
          h('p.slaby.maly-tekst', `Lot podświetlny ${czasDlugi(Math.max(...zablokowane.map((j) => j.dolot_s)))} do miejsca, z którego można skoczyć. Potem skok zacznie się sam.`))
          : naKrawedz ? h('div',
            h('button.przycisk.glowny.mapa-krok-akcja', { type: 'button', onclick: () => krokSkoku(k, { ...dane, wariant: 'krawedz' }, poRozkazie, true) }, 'Skocz na krawędź układu'),
            h('p.slaby.maly-tekst', 'Przeszkoda jest w układzie celu. Wyjście na jego krawędzi ją omija, dalej lecisz podświetlnie.')) : null;
        const opisLimitu = ({ studnia: s }) => `hipernapęd kl. ${liczba(s.klasa, 1)}: do ${s.limit_klasy}%, reaktor daje ${s.reaktor}%`;
        const wielu = zeStudni.length > 1;
        wyczysc(tresc).append(...odmowy.map((j) => h('div.komunikat.blad', j.studnia.odmowa)), kolizje.length
          ? h('div.komunikat.blad', `Uwaga: przewidywana trajektoria przecina ${[...new Set(kolizje)].join(', ')}.${podpowiedz ? '' : ' Zmień współrzędne, by wyznaczyć bezpieczną trasę.'}`)
          : h('p.slaby.maly-tekst', 'Na mapie: szara linia — obliczana trasa; zielona — lot w toku. Bursztynowy i czerwony okrąg oznaczają studnie grawitacyjne.'),
        podpowiedz,
        doleci ? h('div.komunikat', 'Jednostka poleci podświetlnie do miejsca, z którego można skoczyć, i skoczy sama. Do wejścia w nadprzestrzeń możesz to odwołać.') : null,
        zablokowane.length ? null : tabelaPlanu([
          [w.tryb === 'reczny' ? 'Obliczenia mostka' : 'Komputer', czasTrwania(w.obliczenia_s)],
          ['Obrót na kurs', czasTrwania(w.manewr_s)],
          w.punkt_s > 0 ? [doleci ? 'Lot podświetlny' : 'Do punktu skoku', czasDlugi(w.punkt_s)] : null,
          ['Lot', czasDlugi(w.lot_s)],
          ['Wejście', czasGry(w.wejscie)],
          ['ETA', czasGry(w.eta)],
          w.jednostki?.length ? ['Paliwo', w.jednostki.map((j) => `${j.nazwa}: ${j.paliwo}`).join(', ')] : null,
          ...zeStudni.map((j) => [wielu ? `Moc skoku: ${j.nazwa}` : 'Moc skoku', h('span', j.studnia.moc == null ? 'za mała' : `${j.studnia.moc}% (bezpiecznie do ${j.studnia.limit}%)`,
            h('small.slaby', { style: 'display:block' }, opisLimitu(j)))]),
          ...zeStudni.filter((j) => j.studnia.ryzyko > 0).map((j) => [wielu ? `Ryzyko: ${j.nazwa}` : 'Ryzyko uszkodzeń', h('span.mapa-blad', `${j.studnia.ryzyko}%`)]),
        ]),
        zeStudni.length && w.przeciazenie_dostepne ? h('div',
          h('p.slaby.maly-tekst', 'Przeciążenie hipernapędu: skok bliżej planety, ale grozi uszkodzeniem hipernapędu i reaktora oraz większym błędem wyjścia.'),
          h('div.mapa-krok-przyciski', [0, 25, 50].map((n) => h('button.przycisk.maly' + (n === w.przeciazenie ? '' : '.drugi'), { type: 'button', disabled: n === w.przeciazenie,
            onclick: () => krokSkoku(k, { ...dane, przeciazenie: n }, poRozkazie, true) }, n ? `+${n}%` : 'Bezpiecznie')))) : null,
        wykonaj);
      }).catch((e) => { pokazPrognoze('skok', dane, null, 'odrzucono'); wyczysc(tresc).append(blad(e)); });
    }

    // Krok 3 lotu podświetlnego: plan (dystans, prędkość, czas), „Leć”, potem „W locie” z „Przerwij lot”.
    function krokLotu(k, f, cel, czyLeci = () => true) {
      const jednostki = (f.jednostki || []).filter((j) => !j.rozkaz_id && !j.ladowisko_id && czyLeci(j));
      const tresc = h('div', liczy(), h('p.slaby.maly-tekst', 'Na mapie: szara trasa — obliczana; zielona — realizowana.'));
      const dane = { flota_id: f.id, jednostki: jednostki.map((j) => j.obiekt_id), ...cel };
      pokazPrognoze('lot', dane);
      planSkoku = null; odswiezUkladKarty?.();
      k.dalej('Lot podświetlny', tresc);
      if (!jednostki.length) { podgladTrasy = null; wyczysc(tresc).append(h('p.slaby.maly-tekst', 'Żadna jednostka nie może teraz lecieć (skok, lądowisko).')); return; }
      api('mapa_flota_lot', { ...dane, plan: true }).then((w) => {
        pokazPrognoze('lot', dane, w, 'gotowe');
        if (dane.cel_planeta) {
          planSkoku = { planeta: dane.cel_planeta, kierunek: null, wariant: dane.wariant || 'daleka', policzony: true };
          przyjmijKatWejscia(w, dane);
        }
        const lec = h('button.przycisk.glowny.mapa-krok-akcja', { type: 'button', onclick: async () => {
          lec.disabled = true;
          try {
            const r = await api('mapa_flota_lot', dane);
            podgladTrasy = null;
            brudna = true;
            const info = h('p.maly-tekst');
            k.zamien('W locie', h('div', tabelaPlanu([['Silniki', czasGry(r.start)], ['ETA', czasGry(r.eta)]]),
              h('div.mapa-krok-przyciski', przyciskPrzerwijLot(f, dane.jednostki, info)), info));
            await pobierzPozycje(); await odswiezFloty();
          } catch (e) { lec.disabled = false; tresc.append(blad(e)); }
        } }, 'Leć');
        // Autopilot (okręt z mostkiem w układzie): czasy z przewidywanej trasy od bieżącego ruchu, odświeżane co sekundę.
        const ja = (w.jednostki || []).find((j) => j.autopilot);
        const przew = () => (ja && podgladTrasy?.wynik === w ? trasaPlanu(podgladTrasy, ja) : null);
        wyczysc(tresc).append(h('p.slaby.maly-tekst', ja ? 'Na mapie: szara linia — trasa autopilota liczona od bieżącego ruchu okrętu (przelicza się, gdy okręt leci albo skręca); zielona — lot w toku.'
          : 'Na mapie: szara linia — obliczana trasa; zielona — lot w toku.'), tabelaPlanu([
          ['Dystans', odlTrasy(w.km)],
          w.cel?.wariant && w.w_ukladzie ? ['Orbita celu', NAZWY_WARIANTOW[w.cel.wariant] || w.cel.wariant] : null,
          ['Prędkość', w.w_ukladzie ? `${liczba(w.predkosc_kms)} km/s, w studniach ${liczba(w.kordon_kms || 200)} km/s` : w.pc_doba ? `${liczba(w.pc_doba, 1)} pc/doba` : `${liczba(w.predkosc_kms)} km/s`],
          ['Obrót na kurs', ja ? zywa(() => { const p = przew(); return p ? czasTrwania(p.obrot) : null; }) : czasTrwania(w.manewr_s)],
          ['Lot', ja ? zywa(() => { const p = przew(); return p ? `${czasDlugi(p.czas)}${p.przylot ? '' : ' (ponad 12 h)'}` : null; }) : czasDlugi(w.lot_s)],
          ['ETA', ja ? zywa(() => { const p = przew(); return p ? czasGry(p.eta) : null; }) : czasGry(w.eta)],
        ]), lec);
      }).catch((e) => { pokazPrognoze('lot', dane, null, 'odrzucono'); wyczysc(tresc).append(blad(e)); });
    }

    function przyciskPrzerwijLot(f, ids, info) {
      return h('button.przycisk.maly', { type: 'button', onclick: async () => {
        try { await api('mapa_lot_przerwij', { flota_id: f.id, jednostki: ids }); info.textContent = 'Lot przerwany.'; await pobierzPozycje(); await odswiezFloty(); }
        catch (e) { info.textContent = e.message; }
      } }, 'Przerwij lot');
    }

    // Wybór floty (gdy dowodzi się kilkoma) nad krokiem 1.
    function wyborFloty(floty, naZmiane) {
      if (floty.length < 2) return null;
      return h('select.mapa-krok-flota', { onchange: (e) => naZmiane(floty.find((f) => String(f.id) === e.target.value)) },
        floty.map((f) => h('option', { value: f.id }, f.nazwa)));
    }

    // Trwające skoki i loty floty (na górze kroku 1): ETA i przerwanie.
    function wTokuFloty(f) {
      const info = h('p.maly-tekst');
      const skoki = [...new Set((f.jednostki || []).filter((j) => j.rozkaz_id).map((j) => j.rozkaz_id))];
      const wLocie = (f.jednostki || []).filter((j) => j.lot && j.lot.do > teraz());
      if (!skoki.length && !wLocie.length) return null;
      return h('div.mapa-nawigacja-blok',
        skoki.length ? h('div', h('b', 'Skok w toku'), h('div.mapa-krok-przyciski', ...skoki.map((id) => przyciskPrzerwij(id, info)))) : null,
        wLocie.length ? h('div', h('b', `W locie → ${wLocie[0].lot.planeta || 'punkt'}`), h('div.slaby.maly-tekst', `ETA ${czasGry(wLocie[0].lot.do)}`),
          h('table.tabela', h('tr', h('th', 'Do celu'), zywa(() => {
            const o = obiektyMapy.find((x) => x.id === wLocie[0].obiekt_id);
            const l = lotWidok(o?.podswietlny);
            if (!l) return null;
            const cel = { x: l.x1, y: l.y1, k: l.k1 || (l.planeta ? kmWUkladzie(wgKlucza.get(norm(l.planeta))) : null) };
            return opisOdleglosci(pozycjaTeraz(o), cel);
          }))),
          h('div.mapa-krok-przyciski', przyciskPrzerwijLot(f, wLocie.map((j) => j.obiekt_id), info))) : null,
        info);
    }

    function sekcjaNawigacji(p) {
      const sekcja = h('div.mapa-nawigacja');
      zLadowaniem(sekcja, pobierzFlotyNawigacji(), 'Przeliczanie współrzędnych').then((dane) => {
        const floty = dane.floty || [];
        if (!floty.length) return;
        let f = floty[0];
        const k = kroki();
        const krok1 = () => {
          const jednostki = f.jednostki || [];
          const wUkladzie = jednostki.filter((j) => norm(j.planeta || '') === p.klucz && !j.rozkaz_id);
          const naLadowisku = wUkladzie.filter((j) => j.ladowisko_id);
          const tutaj = wUkladzie.filter((j) => !j.ladowisko_id);
          const mogaLadowac = tutaj.filter((j) => Number(j.moze_ladowac) === 1 && (j.podejscie_teraz || 'bliska') === 'bliska');
          const pozaUkladem = jednostki.filter((j) => !j.rozkaz_id && Math.hypot(Number(j.x) - p.x, Number(j.y) - p.y) >= STREFA_UKLADU_PC);
          // W tym samym układzie, ale nie na orbicie tej planety: mikroskok na jej orbitę (automat).
          const obokWUkladzie = jednostki.filter((j) => !j.rozkaz_id && !j.ladowisko_id && norm(j.planeta || '') !== p.klucz
            && Math.hypot(Number(j.x) - p.x, Number(j.y) - p.y) < STREFA_UKLADU_PC);
          const doSkoku = [...pozaUkladem, ...obokWUkladzie];
          const wDrodze = jednostki.find((j) => j.rozkaz_id && j.cel_x != null && Math.hypot(j.cel_x - p.x, j.cel_y - p.y) < STREFA_UKLADU_PC);
          const automat = jednostki[0]?.automat !== false;
          const info = h('p.maly-tekst');
          const opcja = (napis, opis, akcja) => h('button.przycisk.mapa-krok-opcja', { type: 'button', onclick: akcja }, h('span', napis), opis ? h('small', opis) : null);
          const opcje = [];
          if (naLadowisku.length) {
            opcje.push(opcja('Start', `z: ${naLadowisku[0].ladowisko || 'lądowisko'}`, async () => {
              try {
                const w = await api('mapa_flota_start', { flota_id: f.id, jednostki: naLadowisku.map((j) => j.obiekt_id) });
                info.textContent = `Start. Bliska orbita ok. ${czasGry(w.orbita)}.`;
                await pobierzPozycje(); await odswiezFloty();
              } catch (e) { info.textContent = e.message; }
            }));
          }
          if (mogaLadowac.length) {
            opcje.push(opcja('Lądowanie', 'wybór lądowiska', () => {
              const lista = h('div.mapa-krok-lista', liczy());
              k.dalej('Lądowanie', lista);
              api('mapa_ladowiska', undefined, { planeta: p.nazwa }).then((d) => {
                wyczysc(lista).append(...(d.ladowiska || []).map((l) => opcja(l.nazwa, l.rodzaj, async () => {
                  try {
                    const w = await api('mapa_flota_ladowanie', { flota_id: f.id, jednostki: mogaLadowac.map((j) => j.obiekt_id), lokacja_id: l.id });
                    k.zamien('Lądowanie', h('p.maly-tekst', `Wylądowano: ${w.ladowisko}.`));
                    await pobierzPozycje(); await odswiezFloty();
                  } catch (e) { lista.append(blad(e)); }
                })));
                if (!(d.ladowiska || []).length) lista.append(h('p.slaby.maly-tekst', 'Nie znasz tu żadnego lądowiska.'));
              }).catch((e) => wyczysc(lista).append(blad(e)));
            }));
          }
          if (tutaj.length && STOCZNIE_MAPY.includes(p.klucz)) {
            // Stocznia naprawcza: jedno kliknięcie oddaje uszkodzone okręty floty z tej orbity do doku.
            opcje.push(opcja('Oddaj do naprawy', 'stocznia: prognoza dla każdego podzespołu', async () => {
              try {
                const w = await api('mapa_naprawa_zglos', { flota_id: f.id, jednostki: tutaj.map((j) => j.obiekt_id) });
                const n = w.naprawa;
                k.zamien('Naprawa', h('div', tabelaPlanu([['Stocznia', n?.stocznia || '—'], n ? ['Prognoza całości', czasGry(n.koniec)] : null]),
                  n ? h('ul.lista', n.naprawy.map((x) => h('li', `${x.nazwa}: ${x.stan === 'w_toku' ? 'w toku' : 'w kolejce'} · do ${czasGry(x.koniec)}`))) : null));
                await pobierzPozycje(); await odswiezFloty();
              } catch (e) { info.textContent = e.message; }
            }));
          }
          // Dok orbitalny (pierścień stoczniowy): wybór okrętu, potem automat albo sektor i stanowisko.
          const pierscien = (pozycja?.orbitalne || []).find((r) => norm(r.planeta) === p.klucz);
          const dokOkretu = (j) => obiektyMapy.find((x) => x.id === j.obiekt_id)?.dok || null;
          if (pierscien && tutaj.length) {
            const wDoku = tutaj.filter((j) => dokOkretu(j));
            const bezDoku = tutaj.filter((j) => !dokOkretu(j));
            const dokuj = (j) => {
              const lista = h('div.mapa-krok-lista', liczy());
              k.dalej(`Dokuj: ${j.obiekt_nazwa || 'okręt'}`, lista);
              api('doki', undefined, { obiekt: j.obiekt_id }).then((d) => {
                const wykonaj = async (stanowiskoId) => {
                  try {
                    const w = await api('dokuj', { obiekt_id: j.obiekt_id, stanowisko_id: stanowiskoId || 0 });
                    const licznik = h('span.mapa-zywe'); licznik._licz = () => (w.koniec > teraz() ? `za ${czasTrwania(w.koniec - teraz())} (${czasGry(w.koniec)})` : 'w doku');
                    licznik.textContent = licznik._licz();
                    k.zamien('Dokowanie', tabelaPlanu([['Stanowisko', w.stanowisko], ['Trasa', `łukiem ${Math.abs(w.luk_deg)}° (${w.kierunek}), ok. ${liczba(w.km)} km`], ['W doku', licznik]]));
                    await pobierzPozycje(); await odswiezFloty();
                  } catch (e) { info.textContent = e.message; k.doPoczatku(); }
                };
                const wolneRazem = d.sektory.reduce((s, x) => s + x.wolne, 0);
                wyczysc(lista).append(
                  h('p.slaby.maly-tekst', `${d.pierscien.nazwa}: ${d.sektory.length} sektorów, wolnych stanowisk: ${wolneRazem}. Trasa łukiem po orbicie, krótszą stroną planety.`),
                  opcja('Automat', 'najbliższe wolne stanowisko naprawcze', () => wykonaj(0)),
                  ...d.sektory.map((s) => opcja(`Sektor ${s.litera}`, `wolne ${s.wolne} · budowa ${s.budowa} · zajęte ${s.naprawa} · ${Math.round(Math.abs(lukDeg(d.kat_okretu, s.kat)))}° łuku`, () => {
                    const wolne = s.stanowiska.filter((x) => x.stan === 'wolne');
                    k.dalej(`Sektor ${s.litera}`, h('div.mapa-krok-lista',
                      ...s.stanowiska.map((x) => x.stan === 'wolne'
                        ? opcja(`${x.oznaczenie} · wolne`, 'dokuj tutaj', () => wykonaj(x.id))
                        : h('div.slaby.maly-tekst', `${x.oznaczenie} · ${x.opis}${x.stan === 'budowa' ? ` (${x.postep}%)` : ''}`)),
                      wolne.length ? null : h('p.slaby.maly-tekst', 'W tym sektorze nie ma wolnych stanowisk.')));
                  })));
              }).catch((e) => wyczysc(lista).append(blad(e)));
            };
            if (bezDoku.length) {
              opcje.push(opcja('Dokuj', `${pierscien.nazwa} · wybór stanowiska albo automat`, () => {
                if (bezDoku.length === 1) return dokuj(bezDoku[0]);
                k.dalej('Dokuj: który okręt?', h('div.mapa-krok-lista', ...bezDoku.map((j) => opcja(j.obiekt_nazwa || 'okręt', null, () => dokuj(j)))));
              }));
            }
            for (const j of wDoku) {
              const d = dokOkretu(j);
              opcje.push(opcja(`Oddokuj ${j.obiekt_nazwa || ''}`.trim(), d.do && d.do > teraz() ? `w drodze do ${d.oznaczenie} · ${czasGry(d.do)}` : `stanowisko ${d.oznaczenie}`, async () => {
                try { await api('oddokuj', { obiekt_id: j.obiekt_id }); info.textContent = 'Oddokowanie rozpoczęte — okręt wraca tą samą trasą na orbitę.'; await pobierzPozycje(); await odswiezFloty(); }
                catch (e) { info.textContent = e.message; }
              }));
            }
          }
          if (tutaj.length) {
            const obecna = tutaj[0].podejscie_teraz || 'bliska';
            opcje.push(opcja('Zmiana orbity', `teraz: ${(NAZWY_WARIANTOW[obecna] || obecna).toLowerCase()}`
              + (tutaj[0].podlot_do > teraz() ? ` · dolot do ${czasGry(tutaj[0].podlot_do)}` : ''), () => {
              k.dalej('Zmiana orbity', h('div.mapa-krok-lista', ...Object.keys(NAZWY_WARIANTOW).filter((x) => x !== obecna).map((x) =>
                opcja(NAZWY_WARIANTOW[x], x === 'krawedz' ? 'lot podświetlny na brzeg układu' : null, async () => {
                  try {
                    const w = await api('mapa_flota_dolot', { flota_id: f.id, jednostki: tutaj.map((j) => j.obiekt_id), cel: x });
                    k.zamien('Zmiana orbity', tabelaPlanu([['Cel', NAZWY_WARIANTOW[x]], w.koniec > teraz() ? ['Koniec', czasGry(w.koniec)] : null]));
                    await pobierzPozycje(); await odswiezFloty();
                  } catch (e) { info.textContent = e.message; k.doPoczatku(); }
                }))));
            }));
          }
          if (doSkoku.length && !wDrodze && (pozaUkladem.length || automat)) {
            const glowna = doSkoku[0] || {};
            const kierunek = kierunekPrzylotu(glowna, p);
            const odbiorcy = doSkoku.map((j) => j.obiekt_id);
            const wariantySkoku = Object.entries(NAZWY_WARIANTOW).filter(([x]) => !(obokWUkladzie.length && x === 'krawedz'));
            const plan = (wariant, zmiany = {}) => { planSkoku = { planeta: p.nazwa, kierunek, wariant, reczny: !automat, policzony: false, ...zmiany }; odswiezUkladKarty?.(); };
            opcje.push(opcja(pozaUkladem.length ? 'Skok do układu' : 'Skok na orbitę', automat ? (pozaUkladem.length ? 'wybór orbity wyjścia' : 'mikroskok w układzie, wybór orbity') : 'obliczenia mostka', () => {
              if (automat) {
                k.dalej('Skok: orbita wyjścia', h('div.mapa-krok-lista', ...wariantySkoku.map(([x, n]) => opcja(n, null, () => {
                  plan(x);
                  krokSkoku(k, { flota_id: f.id, jednostki: odbiorcy, cel_planeta: p.nazwa, wariant: x }, () => plan(x, { policzony: true, aktywny: true }));
                }))));
              } else {
                const x = h('input', { type: 'number', step: '0.1', placeholder: 'X' });
                const y = h('input', { type: 'number', step: '0.1', placeholder: 'Y' });
                k.dalej('Skok: współrzędne', h('div',
                  h('p.slaby.maly-tekst', 'Komputer nawigacyjny nie odpowiada. Mostek musi wyliczyć skok sam: podaj współrzędne wyjścia.'),
                  h('div.mapa-nawigacja-xy', x, y),
                  h('button.przycisk.mapa-krok-akcja', { type: 'button', onclick: () => {
                    if (x.value === '' || y.value === '') return;
                    plan('daleka');
                    krokSkoku(k, { flota_id: f.id, jednostki: odbiorcy, x: Number(x.value), y: Number(y.value) });
                  } }, 'Sprawdź skok')));
              }
            }));
          }
          if (jednostki.some((j) => norm(j.planeta || '') !== p.klucz && !j.rozkaz_id)) {
            // Lot kończy się na wybranej orbicie celu (krawędź układu to nie orbita ciała, więc jej tu nie ma).
            opcje.push(opcja('Lot podświetlny', `do ${p.nazwa} · wybór orbity`, () => k.dalej('Lot podświetlny: orbita',
              h('div.mapa-krok-lista', ...Object.entries(NAZWY_WARIANTOW).filter(([x]) => x !== 'krawedz').map(([x, n]) =>
                opcja(n, null, () => krokLotu(k, f, { cel_planeta: p.nazwa, wariant: x }, (j) => norm(j.planeta || '') !== p.klucz)))))));
          }
          if (wDrodze) {
            // Kierunek przylotu = kurs skoku, jak na serwerze (start → cel: w układzie po km od słońca, poza nim po mapie
            // galaktyki) i jak linia skoku na mapie. Dopóki jednostka stoi w miejscu startu (planeta, księżyc, punkt układu),
            // liczony z tej samej geometrii (kierunekPrzylotu). Dopiero w nadprzestrzeni, przy skoku w obrębie układu
            // (x/y na mapie galaktyki prawie równe celowi) — kurs jednostki, który po manewrze jest kursem skoku.
            // Dawniej brany był kurs_cel, a przy pustym kursie zadanym serwer dawał 0°: przylot zawsze „z zachodu” (6.12.2026).
            // Od 12.12.2026 kąt podaje serwer (kurs rozkazu skoku) — ten sam, z którym jednostka wejdzie na orbitę.
            planSkoku = { planeta: p.nazwa, kierunek: wDrodze.kurs_wejscia ?? kierunekPrzylotu(wDrodze, p),
              wariant: wDrodze.wariant || 'daleka', reczny: !wDrodze.wariant, policzony: true, aktywny: true };
            odswiezUkladKarty?.();
          }
          return h('div', wyborFloty(floty, (nowa) => { f = nowa; k.zamien(null, krok1()); }), wTokuFloty(f),
            opcje.length ? h('div.mapa-krok-lista', ...opcje) : h('p.slaby.maly-tekst', 'Flota nie ma tu nic do zrobienia.'), info);
        };
        k.dalej(null, krok1());
        sekcja.append(h('div.slaby.maly-tekst', 'Nawigacja floty'), k.el);
      }).catch((e) => sekcja.append(blad(e)));
      return sekcja;
    }

    // Przerwanie skoku (z potwierdzeniem): w nadprzestrzeni grozi uszkodzeniem reaktora i hipernapędu.
    function przyciskPrzerwij(rozkazId, info) {
      return h('button.przycisk.maly', { onclick: dwaKroki('W nadprzestrzeni uszkodzi to reaktor i hipernapęd.', async () => {
        try {
          const w = await api('mapa_rozkaz_anuluj', { id: rozkazId });
          info.textContent = w.komunikat || 'Skok przerwany.';
          await pobierzPozycje(); await odswiezFloty();
          // Wyjście awaryjne: po przeliczeniu odśwież mapę (jednostka wychodzi z nadprzestrzeni).
          if (w.wyjscie) setTimeout(() => { pobierzPozycje().then(odswiezFloty).catch(() => {}); }, Math.max(1000, (w.wyjscie - teraz() + 1) * 1000));
        } catch (e) { info.textContent = e.message; }
      }) }, 'Przerwij skok');
    }

    // Czas trwania także w dniach i latach (lot podświetlny między układami trwa lata).
    const czasDlugi = (s) => (s >= 2 * 31557600 ? `${liczba(s / 31557600)} lat` : s >= 2 * 86400 ? `${liczba(s / 86400)} dni` : czasTrwania(s));

    // Blok lotu podświetlnego dla floty: trwający lot (przerwij) albo wyliczenie i rozkaz lotu do celu.
    // Karta punktu mapy dla dowódcy floty: krok 1 — skok albo lot; krok 3 — szczegóły i rozkaz.
    // Gwiazda szumu skatalogowana skokiem floty (api/planety.php, narzedzia/planety/MECHANIKA.md 13): jej dzikie planety.
    function sekcjaGwiazdySzumu(x, y) {
      const sekcja = h('div');
      api('gwiazda_szumu', undefined, { x, y }).then((d) => {
        const g = d?.gwiazda; if (!g) return;
        const kiedy = (u) => czasGry(new Date(String(u).replace(' ', 'T') + 'Z'));
        // Co już określono: 1 katalog (skok), 2 skan z orbity, 3 pierwsze lądowanie (MECHANIKA.md 22).
        const etapy = (p) => (p.nazwa ? h('div.slaby.maly-tekst', { style: 'margin-top:6px' },
          h('div', `${p.nazwa} · ${p.typ} · Ø ${liczba(p.srednica)} km · doba ${p.doba} h · księżyce: ${p.ksiezyce}`),
          h('div', `Odkrycie: ${p.okret || 'nieznana jednostka'}, ${kiedy(p.odkryto_utc)}`),
          h('div', p.skan ? `Skan z orbity: ${p.skan.opis}; ląd ${p.skan.lad}%, morza ${p.skan.morze}%, lód ${p.skan.lod}% (na lądzie: lasy ${p.skan.las}%, góry ${p.skan.gory}%). ${p.skan.konto}, ${kiedy(p.skan.utc)}` : 'Skan z orbity: jeszcze nikt'),
          h('div', p.ladowanie ? `Pierwsze lądowanie: ${p.ladowanie.konto}, ${kiedy(p.ladowanie.utc)}` : 'Lądowanie: jeszcze nikt')) : null);
        sekcja.append(h('div.slaby.maly-tekst', { style: 'margin-top:8px' }, `Gwiazda szumu ${g.oznaczenie} · ${g.typ} (skatalogowana)`),
          ...(d.planety.length ? d.planety.map(etapy) : [h('p.slaby.maly-tekst', 'Brak planet, na których da się wylądować.')]));
        // Księżyce układów dodanych przed migracją 132 serwer właśnie zamienił w ciała mapy: widać je po ponownym otwarciu.
        if (d.mapa?.jest && d.planety.some((p) => p.nazwa && p.ksiezyce > 0 && !wgKlucza.get(norm(`${p.nazwa} I`)))) {
          dane = null;
          sekcja.append(h('p.slaby.maly-tekst', 'Księżyce tego układu można zaznaczyć i obrać za cel po ponownym otwarciu mapy.'));
        }
        // Układ jest w bazie, ale na mapie dopiero wtedy, gdy gracz, który tu był, sam go doda (api/planety_uklady.php).
        if (d.mapa?.jest) sekcja.append(h('p.slaby.maly-tekst', 'Układ jest na twojej mapie.'));
        else if (d.mapa?.mozna) {
          const info = h('div.slaby.maly-tekst');
          const dodaj = h('button.przycisk.maly', { type: 'button', onclick: async () => {
            dodaj.disabled = true;
            try {
              await api('uklad_dodaj', { gwiazda: g.oznaczenie });
              dane = null;                                   // następne otwarcie mapy pobierze planety od nowa
              dodaj.remove(); info.textContent = 'Układ dodany do twojej mapy. Zobaczysz go po ponownym otwarciu mapy.';
            } catch (e) { info.textContent = e.message; dodaj.disabled = false; }
          } }, 'Dodaj do mojej mapy');
          sekcja.append(h('div.rzad', { style: 'margin-top:6px' }, dodaj), info);
        }
      }).catch(() => {});

      return sekcja;
    }


    function sekcjaPunktu(pkt) {
      const sekcja = h('div.mapa-nawigacja');
      zLadowaniem(sekcja, pobierzFlotyNawigacji(), 'Przeliczanie współrzędnych').then((dane) => {
        const floty = dane.floty || [];
        if (!floty.length) return;
        let f = floty[0];
        const cel = { x: pkt.x, y: pkt.y, ...(pkt.k ? { kx: pkt.k[0], ky: pkt.k[1] } : {}) };
        const k = kroki();
        const opcja = (napis, opis, akcja) => h('button.przycisk.mapa-krok-opcja', { type: 'button', onclick: akcja }, h('span', napis), opis ? h('small', opis) : null);
        const krok1 = () => h('div', wyborFloty(floty, (nowa) => { f = nowa; k.zamien(null, krok1()); }), wTokuFloty(f),
          h('div.mapa-krok-lista',
            // Punkt poza znanymi układami: skok w nieznane. Po wyjściu czujniki (ok. 1 pc) katalogują gwiazdę szumu,
            // dodają nieznany układ do map albo meldują pustą przestrzeń (api/nasluch.php, dziennik w aplikacji Nasłuch).
            pkt.k || zegarSwiata().instancja
              ? opcja('Skok w nadprzestrzeń', 'szybko, z obliczeniami i obrotem', () => krokSkoku(k, { flota_id: f.id, ...cel }))
              : opcja('Skok w nieznane', 'poza mapą nawigacyjną; po wyjściu czujniki zbadają okolicę (ok. 1 pc)', () => krokSkoku(k, { flota_id: f.id, ...cel })),
            opcja('Lot podświetlny', pkt.k ? 'w układzie: ostrożnie, minuty–godziny' : 'silniki podświetlne', () => krokLotu(k, f, cel))));
        k.dalej(null, krok1());
        sekcja.append(h('div.slaby.maly-tekst', 'Nawigacja floty'), k.el);
      }).catch((e) => sekcja.append(blad(e)));
      return sekcja;
    }

    // Pokład statku: pasażerowie i więźniowie (widzą osoby na pokładzie, dowódca lub właściciel i MG).
    // Kontakt radaru: dane z transpondera (mogą być fałszywe), list gończy z bazy sygnatur, udostępnienie pozycji
    // i analiza sygnatury silnika i osłon (6 h, tylko duże okręty; cel musi zostać w zasięgu).
    function sekcjaRadaru(o) {
      const r = o.radar;
      const status = h('div');
      const znaczki = [
        r.udostepniony ? h('span.znaczek-tu', 'Pozycja udostępniona') : null,
        r.zidentyfikowany ? h('span.znaczek-cel', 'Zidentyfikowany (analiza sygnatury)') : null,
        r.poszukiwany != null ? h('span.znaczek-cel', `Poszukiwany${r.poszukiwany ? ` · nagroda ${r.poszukiwany.toLocaleString('pl-PL')} kr` : ''}`) : null,
        o.id < 0 ? h('span.slaby.maly-tekst', r.trasa ? 'Ruch cywilny (stała trasa)' : 'Bez transpondera — trasa nieznana') : null,
      ].filter(Boolean);
      const analiza = r.analiza_do && teraz() < r.analiza_do
        ? h('p.slaby.maly-tekst', (() => { const el = h('span.mapa-zywe'); el._licz = () => `Analiza sygnatury: jeszcze ${czasTrwania(r.analiza_do - teraz())}`; el.textContent = el._licz(); return el; })())
        : r.mozna_analizowac ? h('button.przycisk.maly', { onclick: async (e) => {
          e.currentTarget.disabled = true;
          try {
            const d = await api('radar_analiza', { cel: o.id });
            r.analiza_do = d.koniec; r.mozna_analizowac = false;
            wybierz(wybrane);
          } catch (err) { wyczysc(status).append(h('div.komunikat.blad', err.message)); e.currentTarget.disabled = false; }
        } }, 'Analiza sygnatury (6 h)') : null;
      return h('div.mapa-kontakt',
        h('div.slaby.maly-tekst', 'Kontakt radaru'),
        h('table.tabela',
          h('tr', h('th', 'Transponder'), h('td', r.transponder || '—')),
          h('tr', h('th', 'Frakcja'), h('td', r.frakcja || 'brak')),
          r.trasa ? h('tr', h('th', 'Trasa'), h('td', r.trasa)) : null,
          r.ladunek ? h('tr', h('th', 'Ładunek (deklarowany)'), h('td', r.ladunek)) : null,
          r.faza ? h('tr', h('th', 'Teraz'), h('td', r.faza + (r.faza_do ? ` · do ${czasGry(r.faza_do)}` : ''))) : null),
        znaczki.length ? h('div.mapa-znaczki', ...znaczki) : null,
        analiza, status);
    }

    // Lądowanie przy obiekcie tła: jednostki floty na bliskiej orbicie tej planety (z możliwością lądowania)
    // i promy w hangarach okrętów przy niej — ten sam rozkaz co „Lądowanie” w nawigacji floty (lot w atmosferze).
    function sekcjaLadowaniaTla(ob, pl) {
      const sekcja = h('div.mapa-nawigacja');
      if (!ob.ladowisko_id || !pl) return sekcja;
      const info = h('p.maly-tekst');
      zLadowaniem(sekcja, pobierzFlotyNawigacji(), 'Przeliczanie współrzędnych').then((dane) => {
        const przyciski = [];
        for (const f of dane.floty || []) {
          for (const j of f.jednostki || []) {
            if (norm(j.planeta || '') !== pl.klucz || j.rozkaz_id) continue;
            if (j.w_hangarze && Number(j.moze_ladowac) === 1) {
              przyciski.push(h('button.przycisk.mapa-krok-opcja', { type: 'button', onclick: async () => {
                try { const w = await api('prom_wylot', { obiekt_id: j.obiekt_id, ladowisko_id: ob.ladowisko_id }); info.textContent = w.komunikat || 'Prom w drodze.'; await pobierzPozycje(); await odswiezFloty(); }
                catch (e) { info.textContent = e.message; }
              } }, h('span', `Ląduj: ${j.obiekt_nazwa}`), h('small', `z hangaru ${j.okret_macierzysty || 'okrętu'}`)));
            } else if (!j.w_hangarze && !j.ladowisko_id && Number(j.moze_ladowac) === 1) {
              const bliska = (j.podejscie_teraz || 'bliska') === 'bliska';
              przyciski.push(h('button.przycisk.mapa-krok-opcja', { type: 'button', disabled: !bliska, onclick: async () => {
                try { const w = await api('mapa_flota_ladowanie', { flota_id: f.id, jednostki: [j.obiekt_id], lokacja_id: ob.ladowisko_id }); info.textContent = `Lot w atmosferze na: ${w.ladowisko}${w.koniec > teraz() ? ` · na miejscu za ${czasTrwania(w.koniec - teraz())}` : ''}.`; await pobierzPozycje(); await odswiezFloty(); }
                catch (e) { info.textContent = e.message; }
              } }, h('span', `Ląduj: ${j.obiekt_nazwa}`), h('small', bliska ? 'z bliskiej orbity' : 'najpierw zejdź na bliską orbitę')));
            }
          }
        }
        if (przyciski.length) sekcja.append(h('div.slaby.maly-tekst', 'Lądowanie przy obiekcie'), h('div.mapa-krok-lista', ...przyciski), info);
      }).catch((e) => sekcja.append(blad(e)));
      return sekcja;
    }

    function sekcjaPokladu(o) {
      const sekcja = h('div.mapa-poklad');
      zLadowaniem(sekcja, api('mapa_poklad', undefined, { obiekt: o.id }), 'Odczyt pokładu').then((d) => {
        let zakladka = 'pasazerowie';
        const zakladki = h('div.mapa-poklad-zakladki');
        const tresc = h('div');
        const rysuj = () => {
          wyczysc(zakladki); wyczysc(tresc);
          for (const [k, n] of [['pasazerowie', 'Pasażerowie'], ['wiezniowie', 'Więźniowie']]) {
            zakladki.append(h(k === zakladka ? 'button.przycisk.maly' : 'button.przycisk.maly.drugi', { onclick: () => { zakladka = k; rysuj(); } }, `${n} (${d[k].length})`));
          }
          const lista = d[zakladka];
          tresc.append(lista.length
            ? h('ul.lista', lista.map((x) => h('li', h('span', x.nazwa), x.status ? h('span.slaby', ` · ${x.status}`) : null,
              d.mg ? h('button.przycisk.maly.drugi', { onclick: async () => {
                try { await api('mg_poklad_rola', { id: x.id, rola: x.rola === 'wiezien' ? 'pasazer' : 'wiezien' }); wybierz(wybrane); }
                catch (e) { tresc.append(h('p.maly-tekst', e.message)); }
              } }, x.rola === 'wiezien' ? '→ pasażer' : '→ więzień') : null)))
            : h('p.slaby.maly-tekst', zakladka === 'wiezniowie' ? 'Brak więźniów.' : 'Brak pasażerów.'));
        };
        sekcja.append(h('div.slaby.maly-tekst', 'Pokład'), zakladki, tresc,
          d.hangar?.length ? h('div.maly-tekst', { style: 'margin-top:8px' }, h('span.slaby', 'Hangar: '),
            d.hangar.map((p) => `${p.nazwa}${p.klasa ? ` (${p.klasa})` : ''}${p.w_hangarze ? '' : ' — poza hangarem'}`).join(', ')) : null);
        rysuj();
      }).catch(() => {});
      return sekcja;
    }

    function proceduraPrzechwycenia(okret) {
      const sekcja = h('section.mapa-obiekt-flota', h('strong', 'Procedura przechwycenia'),
        h('small.slaby', 'Szacunek: taśmociąg wynosi jeden klucz (4 maszyny) na minutę; poza alarmem przygotowanie załogi zajmuje 4 minuty na dodatkowy klucz.'));
      const cele = obiektyMapy.filter((x) => x.id !== okret.id && ['statek', 'jednostka'].includes(x.typ) && !wNadprzestrzeni(x)
        && (!okret.flota || x.flota?.kod !== okret.flota.kod)
        && !(x.wlasciciel && okret.wlasciciel && norm(x.wlasciciel) === norm(okret.wlasciciel)));
      const wyborCelu = h('select', h('option', { value: '' }, 'Wybierz kontakt'),
        cele.map((x) => h('option', { value: String(x.id) }, `${x.nazwa}${x.planeta ? ` · ${x.planeta}` : ''}`)));
      const alarm = h('select',
        h('option', { value: 'normalny' }, 'Alarm normalny · 1 klucz w gotowości'),
        h('option', { value: 'zolty' }, 'Alarm żółty · 4 klucze w gotowości'),
        h('option', { value: 'czerwony' }, 'Alarm czerwony · 18 kluczy w gotowości'));
      const liczbaKluczy = h('select'), wynik = h('div.mapa-obecni');
      const nazwaKlucza = (n) => n === 1 ? 'klucz' : n >= 5 ? 'kluczy' : 'klucze';
      const odswiezOpcje = () => {
        const max = alarm.value === 'normalny' ? 3 : 18;
        const poprzednia = Number(liczbaKluczy.value || 1);
        liczbaKluczy.replaceChildren(...Array.from({ length: max }, (_, i) => h('option', { value: String(i + 1) }, `${i + 1} ${nazwaKlucza(i + 1)} · ${(i + 1) * 4} TIE`)));
        liczbaKluczy.value = String(Math.min(poprzednia, max));
      };
      alarm.addEventListener('change', odswiezOpcje);
      odswiezOpcje();
      const oblicz = () => {
        const cel = obiektyMapy.find((x) => String(x.id) === wyborCelu.value);
        const ile = Number(liczbaKluczy.value || 1), tryb = alarm.value;
        const gotowe = tryb === 'czerwony' ? 18 : tryb === 'zolty' ? 4 : 1;
        const harmonogram = Array.from({ length: ile }, (_, i) => {
          const nr = i + 1;
          const mobilizacja = tryb === 'czerwony' || nr <= gotowe ? 0 : (nr - gotowe) * 240;
          const transport = nr * 60;
          return h('div.mapa-obecny', h('strong', `${nr}. klucz · 4 TIE`),
            h('small', `start za ${czasTrwania(mobilizacja + transport)}${nr === 1 ? ' · kurs przechwytujący' : mobilizacja ? ` · przygotowanie załogi ${czasTrwania(mobilizacja)}` : ' · gotowy do startu'}`));
        });
        wyczysc(wynik).append(
          h('div.mapa-osoba', `Cel: ${cel?.nazwa || 'kontakt nierozpoznany'}`),
          h('div.mapa-osoba', `Łącznie: ${ile * 4} TIE · ${gotowe} ${nazwaKlucza(gotowe)} gotowych na alarmie`),
          ...harmonogram,
          h('small.slaby', 'Plan wyznacza starty i kurs przechwytujący.'));
      };
      sekcja.append(
        h('label.maly-tekst', 'Kontakt', wyborCelu),
        h('label.maly-tekst', 'Alarm', alarm),
        h('label.maly-tekst', 'Wysłane klucze', liczbaKluczy),
        h('button.przycisk.maly', { type: 'button', onclick: oblicz }, 'Oblicz mobilizację'), wynik);
      return sekcja;
    }

    // ---------- Dane publiczne (migracja 096, api/publiczne.php) ----------
    // Każdy — także gość — widzi rynek planety (legalny, zarejestrowany w B0R5), stałe kontrakty dostaw (bez godzin,
    // tras i konkretnych statków) i linie turystyczne z rozkładami. Szarej strefy nikt nie szacuje.
    let publLinia = null;   // linia turystyczna rysowana na mapie
    let publTowar = null;   // { producenci: Set, odbiorcy: Set } — klucze planet podświetlonych dla towaru
    let publZwin = null;    // zwijanie panelu publicznego (ustawiane przy otwarciu)
    const kr = (n) => `${liczba(n)} kr`;
    const tDoba = (n) => `${liczba(n, n < 10 ? 1 : 0)} t/d`;
    const bladPubl = (el) => (e) => el.append(h('p.maly-tekst.mapa-blad', e?.message || 'Dane publiczne niedostępne.'));
    function rysujPubliczne(g) {
      if (publLinia) {
        g.save();
        g.strokeStyle = '#ffb347'; g.fillStyle = '#ffb347'; g.lineWidth = 2.4; g.globalAlpha = 0.9; g.setLineDash([8, 6]);
        g.beginPath();
        publLinia.przystanki.forEach((s, i) => { const [x, y] = naEkran(s.x, s.y); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
        g.stroke();
        g.setLineDash([]);
        for (const s of publLinia.przystanki) { const [x, y] = naEkran(s.x, s.y); g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); }
        g.restore();
      }
      if (publTowar) {
        g.save();
        g.lineWidth = 2;
        for (const [zbior, kolor] of [[publTowar.producenci, '#3ddc84'], [publTowar.odbiorcy, '#ff8b78']]) {
          g.strokeStyle = kolor;
          for (const k of zbior) {
            const p = wgKlucza.get(k);
            if (!p) continue;
            const [x, y] = pozycjaPlanety(p);
            g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.stroke();
          }
        }
        g.restore();
      }
    }
    function doPlanety(nazwa) {
      const p = wgKlucza.get(norm(nazwa));
      if (!p) return;
      if (waski()) panelPubl.hidden = true;
      wybierz({ planeta: p });
      przelec(p.x, p.y, Math.max(skala, 4));
    }
    const linkPlanety = (nazwa) => h('button.mapa-link', { type: 'button', onclick: () => doPlanety(nazwa) }, nazwa);
    function pokazLinie(l) {
      publLinia = l;
      const xs = l.przystanki.map((s) => s.x), ys = l.przystanki.map((s) => s.y);
      const dx = Math.max(Math.max(...xs) - Math.min(...xs), 50), dy = Math.max(Math.max(...ys) - Math.min(...ys), 50);
      przelec((Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2, Math.min(4, szer * 0.7 / dx, wys * 0.6 / dy));
      odswiez();
      // Panel zwija się, żeby nie zasłaniał trasy; rozwija go strzałka albo tytuł.
      if (!panelPubl.hidden) publZwin?.(true);
    }
    // Kurs linii: odjazd, przystanki z godzinami (format gry) i przylot na koniec trasy.
    const opisKursu = (k) => h('li',
      h('b', `${k.etapy[0].planeta} → ${k.etapy[k.etapy.length - 1].planeta}`),
      h('div.slaby.maly-tekst', k.etapy.map((e) => `${e.planeta} ${e.odlot ? `odl. ${czasGry(e.odlot)}` : `przyl. ${czasGry(e.przylot)}`}`).join(' · ')));
    const kartaLinii = (l) => h('details.mapa-flota-sekcja',
      h('summary', `${l.kod} · ${l.nazwa}`),
      h('p.slaby.maly-tekst', l.opis),
      h('table.tabela',
        h('tr', h('th', 'Trasa'), h('td', ...l.przystanki.flatMap((s, i) => [i ? ' → ' : '', linkPlanety(s.planeta)]))),
        h('tr', h('th', 'Przewoźnik'), h('td', l.operator)),
        h('tr', h('th', 'Statek'), h('td', `${l.statek_klasa} · ${liczba(l.pasazerow)} miejsc`)),
        h('tr', h('th', 'Odjazdy'), h('td', `co ${liczba(l.odstep_h, 1)} h w każdą stronę`)),
        h('tr', h('th', 'Bilet (cała trasa)'), h('td', kr(l.cena_kr)))),
      h('button.przycisk.maly.drugi', { type: 'button', onclick: () => pokazLinie(l) }, 'Pokaż trasę na mapie'),
      h('div.slaby.maly-tekst', { style: 'margin-top:8px' }, 'Najbliższe kursy'),
      h('ul.lista', l.kursy.map(opisKursu)));
    // Tabele składane (.tabela-skladana): na wąskim ekranie pierwsza kolumna idzie na całą szerokość, a pozostałe
    // stają pod nią w równych kolumnach z etykietą (data-etykieta) nad wartością — na komputerze zwykła tabela.
    const tabelaKontraktow = (lista, kierunek) => h('table.tabela.tabela-skladana', { style: '--kolumny:2' },
      h('tr.naglowek', h('th', 'Towar'), h('th', kierunek === 'do' ? 'Od' : 'Do'), h('th', 'Ilość')),
      lista.map((k) => h('tr',
        h('td', k.towar_nazwa),
        h('td', { 'data-etykieta': kierunek === 'do' ? 'Od' : 'Do' }, linkPlanety(kierunek === 'do' ? k.producent : k.odbiorca_planeta), kierunek === 'z' ? h('div.slaby.maly-tekst', k.odbiorca) : null),
        h('td', { 'data-etykieta': 'Ilość' }, tDoba(k.t_doba), h('div.slaby.maly-tekst', `${liczba(k.kursow_doba, 1)} kursów/d · ${k.klasa}`)))));
    // Sekcja karty planety: gospodarka (legalne PKB, rynek), stałe kontrakty i połączenia turystyczne.
    function sekcjaDanychPublicznych(p) {
      const el = h('div.mapa-statki.mapa-publiczne');
      zLadowaniem(el, api('publiczne_planeta', undefined, { planeta: p.nazwa }), 'Dane publiczne B0R5').then((d) => {
        const sekcja = (tytul, otwarta, ...tresc) => h('details.mapa-flota-sekcja', { open: otwarta }, h('summary', tytul), ...tresc);
        const rynek = d.rynek || [];
        const przych = d.kontrakty_przychodzace || [], wych = d.kontrakty_wychodzace || [];
        el.append(
          sekcja('Gospodarka (rejestr B0R5)', !!rynek.length,
            rynek.length ? h('table.tabela',
              h('tr', h('th', 'PKB legalne'), h('td', `${kr(d.pkb.doba_kr)}/dobę`, h('div.slaby.maly-tekst', `${kr(d.pkb.rok_kr)} na rok standardowy (${d.pkb.dni_roku} dni)`)))) : null,
            // Towar w dwóch wierszach: nazwa i cena, pod nimi ruch w kolorach (legenda nad listą) i kurs CDEX. Zer nie pokazujemy.
            rynek.length ? h('div.mapa-rynek-legenda', h('span.produkcja', 'produkcja'), h('span.przywoz', 'przewoźnicy'), h('span.zuzycie', 'zużycie'),
              rynek.some((r) => r.szacunek) ? h('span.slaby', '≈ szacunek') : null) : null,
            rynek.length ? h('div.mapa-rynek', rynek.map((r) => {
              const cena = (n) => `${liczba(n, n < 1000 ? 2 : 0)} ${cenaJednostki(r.towar)}`;
              const ruchTowaru = (n) => iloscTowaru(n, r.towar, n < 10 ? 1 : 0) + '/d';
              const przywoz = (r.dostawy_24h?.npc || 0) + (r.dostawy_24h?.gracze || 0); // ostatnie 24 h świata, stali i wolni przewoźnicy
              const ruch = [r.produkcja_t_doba ? ['produkcja', 'Produkcja', `+${ruchTowaru(r.produkcja_t_doba)}`] : null,
                przywoz ? ['przywoz', 'Przewoźnicy', `+${ruchTowaru(przywoz)}`] : null,
                r.zuzycie_t_doba ? ['zuzycie', 'Zużycie', `−${ruchTowaru(r.zuzycie_t_doba)}`] : null].filter(Boolean);
              return h('button.mapa-rynek-towar', { type: 'button', title: 'Pokaż szczegóły towaru', onclick: () => ttd.oknoTowaru(p.nazwa, r.towar) },
                h('span.mapa-rynek-linia', h('span.mapa-rynek-nazwa', r.towar_nazwa), h('b', cena(r.cena_kr_t))),
                h('span.mapa-rynek-linia', h('span.mapa-rynek-ruch', r.szacunek && ruch.length ? h('span.slaby', '≈') : null, ruch.length ? ruch.map(([kl, nazwa, t]) => h('span.' + kl, { 'aria-label': `${nazwa}: ${t}` }, t)) : '—'),
                  r.cena_cdex_kr_t ? h('span.slaby', `CDEX ${cena(r.cena_cdex_kr_t)}`) : null));
            }))
              : h('p.slaby.maly-tekst', 'Brak zarejestrowanego obrotu tej planety w B0R5.'),
            h('p.slaby.maly-tekst', 'Tylko legalny obrót zarejestrowany w B0R5. Szarej strefy nikt nie umie oszacować.')),
          sekcja(`Stałe kontrakty (${przych.length + wych.length})`, false,
            przych.length ? h('div', h('div.slaby.maly-tekst', 'Dostawy na planetę'), tabelaKontraktow(przych, 'do')) : null,
            wych.length ? h('div', h('div.slaby.maly-tekst', 'Dostawy z planety'), tabelaKontraktow(wych, 'z')) : null,
            !przych.length && !wych.length ? h('p.slaby.maly-tekst', 'Brak jawnych kontraktów.') : null),
          sekcja(`Połączenia turystyczne (${(d.linie || []).length})`, false,
            d.linie?.length ? d.linie.map(kartaLinii) : h('p.slaby.maly-tekst', 'Żadna regularna linia turystyczna tu nie zawija.')));
      }).catch(bladPubl(el));
      return el;
    }
    // Panel publiczny (przyciski gościa w doku): linie turystyczne, kontrakty według towaru, ranking PKB.
    function otworzPubliczne(rodzaj) {
      wyczysc(panelPubl);
      panelPubl.hidden = false;
      if (waski()) { karta.hidden = true; panelFlot.hidden = true; }
      const tresc = h('div');
      // Nagłówek: tytuł (zwinięty panel pokazuje też wybraną linię), zwijanie — trasa i podświetlenia zostają na mapie — i zamknięcie.
      const podpis = h('span.mapa-publ-podpis');
      const zwin = h('button.mapa-publ-przycisk', { type: 'button' });
      const ustawZwiniecie = (v) => {
        panelPubl.classList.toggle('zwiniety', v);
        zwin.textContent = v ? '▴' : '▾';
        zwin.title = v ? 'Rozwiń panel' : 'Zwiń panel (trasa zostaje na mapie)';
        zwin.setAttribute('aria-label', zwin.title);
        podpis.textContent = publLinia ? `${publLinia.kod} · ${publLinia.nazwa}` : '';
      };
      zwin.onclick = () => ustawZwiniecie(!panelPubl.classList.contains('zwiniety'));
      publZwin = ustawZwiniecie;
      panelPubl.append(
        h('div.mapa-publ-glowa',
          h('h2', { onclick: () => panelPubl.classList.contains('zwiniety') && ustawZwiniecie(false) },
            { linie: 'Połączenia turystyczne', towar: 'Kontrakty handlowe', ranking: 'Dane gospodarcze' }[rodzaj], podpis),
          zwin,
          h('button.mapa-publ-przycisk', { type: 'button', title: 'Zamknij (usuwa trasę z mapy)', 'aria-label': 'Zamknij',
            onclick: () => { panelPubl.hidden = true; publLinia = null; publTowar = null; odswiez(); } }, '×')),
        tresc);
      ustawZwiniecie(false);
      if (rodzaj === 'linie') {
        zLadowaniem(tresc, api('publiczne_linie'), 'Rozkłady linii').then((d) => {
          tresc.append(h('p.slaby.maly-tekst', 'Regularne linie pasażerskie. Godziny standardowe, kursy w obie strony.'),
            ...(d.linie?.length ? d.linie.map(kartaLinii) : [h('p.slaby.maly-tekst', 'Brak regularnych linii.')]));
        }).catch(bladPubl(tresc));
      } else if (rodzaj === 'towar') {
        const wynik = h('div');
        const wybor = h('select', { onchange: () => pokazTowar(wybor.value, wynik) }, h('option', { value: '' }, 'Wybierz towar…'));
        tresc.append(h('label.maly-tekst', 'Towar', wybor), wynik);
        zLadowaniem(tresc, api('publiczne_towary'), 'Lista towarów').then((d) => {
          for (const t of d.towary || []) wybor.append(h('option', { value: t.kod }, `${t.nazwa} · ${t.kategoria}`));
        }).catch(bladPubl(tresc));
      } else {
        zLadowaniem(tresc, api('publiczne_ranking'), 'Ranking PKB').then((d) => {
          tresc.append(h('p.slaby.maly-tekst', `Legalne PKB (rejestr B0R5): wartość zarejestrowanej produkcji i przetwórstwa (30% wartości zużywanych towarów), rok standardowy ${d.dni_roku} dni. Szara strefa nieoszacowana.`),
            h('table.tabela', h('tr', h('th', 'Planeta'), h('th', 'PKB / rok')),
              (d.ranking || []).map((x) => h('tr', h('td', linkPlanety(x.planeta), x.szacunek ? h('div.slaby.maly-tekst', 'częściowo szacunek') : null),
                h('td', kr(x.rok_kr), h('div.slaby.maly-tekst', `${kr(x.doba_kr)}/d`))))));
        }).catch(bladPubl(tresc));
      }
    }
    function pokazTowar(kod, wynik) {
      wyczysc(wynik);
      publTowar = null;
      odswiez();
      if (!kod) return;
      zLadowaniem(wynik, api('publiczne_towar', undefined, { towar: kod }), 'Rynek towaru').then((d) => {
        publTowar = { producenci: new Set(d.producenci.map((x) => norm(x.planeta))), odbiorcy: new Set(d.odbiorcy.map((x) => norm(x.planeta))) };
        odswiez();
        const tabela = (lista, ile, nazwa) => h('table.tabela.tabela-skladana', { style: '--kolumny:2' },
          h('tr.naglowek', h('th', 'Planeta'), h('th', nazwa), h('th', 'Cena')),
          lista.map((x) => h('tr', h('td', linkPlanety(x.planeta)), h('td', { 'data-etykieta': nazwa }, iloscTowaru(x[ile], kod) + '/d'),
            h('td', { 'data-etykieta': 'Cena' }, `${liczba(x.cena_kr_t, 2)} ${cenaJednostki(kod)}`))));
        wynik.append(
          h('p.slaby.maly-tekst', 'Na mapie: zielone kółka — producenci, czerwone — odbiorcy.'),
          h('div.slaby.maly-tekst', `Producenci (${d.producenci.length}) · od najtańszego`),
          d.producenci.length ? tabela(d.producenci, 'produkcja_t_doba', 'Produkcja') : h('p.slaby.maly-tekst', 'Brak.'),
          h('div.slaby.maly-tekst', `Odbiorcy (${d.odbiorcy.length}) · od najdroższego`),
          d.odbiorcy.length ? tabela(d.odbiorcy, 'zuzycie_t_doba', 'Zużycie') : h('p.slaby.maly-tekst', 'Brak.'),
          h('div.slaby.maly-tekst', `Stałe kontrakty (${d.kontrakty.length})`),
          d.kontrakty.length ? h('table.tabela', h('tr', h('th', 'Od → do'), h('th', 'Ilość')),
            d.kontrakty.map((k) => h('tr', h('td', linkPlanety(k.producent), ' → ', linkPlanety(k.odbiorca_planeta), h('div.slaby.maly-tekst', k.odbiorca)),
              h('td', tDoba(k.t_doba), h('div.slaby.maly-tekst', `${liczba(k.kursow_doba, 1)} kursów/d`))))) : h('p.slaby.maly-tekst', 'Brak.'));
      }).catch(bladPubl(wynik));
    }

    function sekcjaDostawPlanety(planeta) {
      if (ctx.gosc) return null; // gość: kontrakty są w sekcji danych publicznych
      if (!czyGM()) return null;
      const sekcja = h('div.mapa-statki', h('div.slaby.maly-tekst', '✦ Transportowce przybywające · średnio na godzinę'));
      zLadowaniem(sekcja, api('gosp_planeta_dostawy', undefined, { planeta: planeta.nazwa }), 'Zliczanie dostaw').then((d) => {
        if (!d.dostawy?.length) {
          sekcja.append(h('p.slaby.maly-tekst', 'Brak aktywnych szlaków dostaw na tę planetę.'));
          return;
        }
        sekcja.append(h('ul.lista', d.dostawy.map((x) => h('li',
          h('b', x.towar),
          h('span.slaby', x.t_h == null
            ? ` · ok. ${liczba(x.statki_h, 2)} przybyć/h`
            : ` · ${liczba(x.t_h, 1)} t/h · ${liczba(x.statki_h, 2)} statków/h`),
          h('small.slaby', `${x.szlaki} ${x.szlaki === 1 ? 'szlak' : x.szlaki >= 5 ? 'szlaków' : 'szlaki'}${x.trasa ? ` · ${x.trasa}` : ''}${x.t_h == null ? ' · tonaż nieokreślony w bazie' : ''}`)))));
      }).catch((e) => sekcja.append(h('p.maly-tekst.mapa-blad', e.message)));
      return sekcja;
    }

    function wybierz(obiekt, odswiezWarstweRuchu = true) {
      wybrane = obiekt;
      setTimeout(odswiezDokMapy, 0); // lewa grupa: przybliżenia wybranej planety (po starcie mapy)
      if (ctx.gosc) szlakiWidoczne = !!obiekt?.planeta;
      if (odswiezWarstweRuchu) pobierzSzlakiWybranegoUkladu();
      if (ctx.gosc) odswiez();
      podpowiedz.hidden = true;
      if (obiekt && waski()) panelFlot.hidden = true;
      wyczysc(karta);
      karta.classList.remove('szeroka');
      karta.hidden = !obiekt;
      if (!obiekt) return;
      const wiersz = (k, v) => h('tr', h('th', k), h('td', v));
      const nieznane = (v, tekst) => (v ? tekst : 'brak danych');
      const zamknij = h('button.mapa-zamknij', { 'aria-label': 'Zamknij', onclick: () => wybierz(null) }, '×');
      const postac = obiekt.obiekt?.typ === 'postac' ? obiekt.obiekt : null;
      const planetaKontekstu = obiekt.planeta || (postac
        ? P.find((p) => p.klucz === norm(postac.planeta))
        : null);
      const osobyNaPlanecie = planetaKontekstu
        ? obiektyMapy.filter((o) => o.typ === 'postac' && norm(o.planeta) === planetaKontekstu.klucz)
          .sort((a, b) => a.nazwa.localeCompare(b.nazwa, 'pl'))
        : [];
      const widoki = planetaKontekstu ? [{ planeta: planetaKontekstu }, ...osobyNaPlanecie.map((o) => ({ obiekt: o }))] : [];
      const indeksWidoku = obiekt.planeta
        ? 0
        : postac ? widoki.findIndex((w) => w.obiekt?.id === postac.id) : -1;
      if (obiekt.obiekt) {
        const o = obiekt.obiekt;
        const mostekDostepny = ['statek', 'jednostka'].includes(o.typ)
          ? (ctx.mostki || []).find((x) => Number(x.obiekt_id) === Number(o.id)) : null;
        const otworzMostek = mostekDostepny ? h('button.przycisk.drugi.maly', { type: 'button', onclick: (e) => {
          e.stopPropagation(); ctx.otworzApp?.('mostek', { obiekt: o.id });
        } }, mostekDostepny.pelny ? 'Otwórz mostek' : 'Otwórz moje stanowisko') : null;
        // Karta jednostki: szeroka, w dwóch kolumnach — po lewej dane, flota i lot, po prawej dowodzenie
        // (procedura przechwycenia, radar) i pokład. Postać bez pokładu zostaje wąska.
        const prawa = [
          czyGM() && o.id > 0 && ['statek', 'jednostka'].includes(o.typ) && /isd|star destroyer|niszczyciel gwiezdny/i.test(`${o.klasa || ''} ${o.nazwa || ''}`)
            ? proceduraPrzechwycenia(o) : null,
          o.radar ? sekcjaRadaru(o) : null,
          o.id > 0 && ['statek', 'jednostka'].includes(o.typ) ? sekcjaKluczy(o) : null,
          o.typ !== 'postac' && !o.radar ? sekcjaPokladu(o) : null].filter(Boolean);
        const lewa = [
          h('div', h('div.mapa-karta-etykieta', o.typ === 'postac' ? 'Postać' : 'Dane jednostki'), h('table.tabela',
            wiersz('Typ', o.rodzaj || o.typ),
            o.klasa ? wiersz('Klasa', o.klasa) : null,
            o.wlasciciel ? wiersz('Właściciel / frakcja', o.wlasciciel) : null,
            o.status ? wiersz('Status', o.status) : null,
            o.planeta ? wiersz('Planeta', o.planeta) : null,
            o.na_ladowisku ? wiersz('Na lądowisku', o.na_ladowisku + (o.geo ? ` · ${Math.abs(o.geo.szer).toFixed(1)}°${o.geo.szer >= 0 ? 'N' : 'S'} ${Math.abs(o.geo.dl).toFixed(1)}°${o.geo.dl >= 0 ? 'E' : 'W'}` : '')) : null,
            o.geo && planetaObiektu(o) && cyklPlanety(planetaObiektu(o)) ? h('tr', h('th', 'Lokalna godzina'), zywa(() => lokalnyCzas(cyklPlanety(planetaObiektu(o)), o.geo.szer, o.geo.dl))) : null,
            o.atmosfera && o.atmosfera.do > teraz() ? wiersz('W atmosferze', `${{ start: 'start i wznoszenie', przelot: 'przelot na inne lądowisko' }[o.atmosfera.rodzaj] || 'lądowanie'} · do ${czasGry(o.atmosfera.do)}`) : null,
            o.dok ? h('tr', h('th', 'Dok'), zywa(() => {
              const x = obiektyMapy.find((y) => y.id === o.id)?.dok || o.dok;
              return x.do && x.do > teraz() ? `lot łukiem do ${x.oznaczenie} · w doku za ${czasTrwania(x.do - teraz())}` : `stanowisko ${x.oznaczenie}`;
            })) : null,
            wiersz('Współrzędne', `${liczba(o.x, 1)} · ${liczba(o.y, 1)}`),
            o.opis ? wiersz('Opis', o.opis) : null)),
          o.flota ? h('div.mapa-obiekt-flota', h('strong', o.flota.nazwa), o.flota.grupa ? h('span.slaby', o.flota.grupa) : null,
            h('span', `Dowódca: ${o.flota.dowodca || 'nieprzypisany'}`),
            o.flota.tie_liczba == null ? null : h('span', `${o.flota.tie_liczba} myśliwców TIE`)) : null,
          o.podswietlny && teraz() < o.podswietlny.do ? h('p.slaby.maly-tekst', `Lot podświetlny → ${o.podswietlny.planeta || `${liczba(o.podswietlny.x1, 1)} · ${liczba(o.podswietlny.y1, 1)}`} · prędkość ${liczba(o.podswietlny.predkosc_kms || 0, 1)} km/s · ETA ${czasGry(o.podswietlny.do)}`) : null,
          o.lot && wNadprzestrzeni(o) ? h('p.slaby.maly-tekst', `Nadprzestrzeń · prędkość ${liczba(o.lot.predkosc_pc_doba || 0, 1)} pc/dobę · ETA ${czasGry(o.lot.eta)}`) : null,
          czyGM() && o.id > 0 && ['statek', 'jednostka'].includes(o.typ) ? h('button.przycisk.maly', { type: 'button', onclick: () => {
            const url = new URL('../../gm/mostek.html', import.meta.url); url.searchParams.set('obiekt', String(o.id));
            window.open(url, '_blank', 'noopener');
          } }, 'Testuj widok z mostka') : null,
          otworzMostek];
        karta.classList.toggle('szeroka', prawa.length > 0);
        karta.append(zamknij, h('h2', nazwaPostaci(o)),
          h('div.mapa-znaczki', h('span.znaczek-cel', o.typ === 'postac' ? 'Pozycja postaci' : 'Pozycja jednostki')),
          prawa.length ? h('div.mapa-karta-kolumny', h('div.mapa-karta-kolumna', ...lewa), h('div.mapa-karta-kolumna', ...prawa)) : h('div', ...lewa));
      } else if (obiekt.miejsce) {
        const m = obiekt.miejsce, pl = wgKlucza.get(norm(m.planeta));
        karta.append(zamknij, h('h2', m.nazwa),
          h('table.tabela', wiersz('Planeta', pl ? h('button.przycisk.drugi.maly', { type: 'button', onclick: () => wybierz({ planeta: pl }) }, m.planeta) : m.planeta),
            wiersz('Współrzędne', geoTekst(m.szer, m.dl)),
            pl && cyklPlanety(pl) ? h('tr', h('th', 'Lokalna godzina'), zywa(() => lokalnyCzas(cyklPlanety(pl), m.szer, m.dl))) : null),
          m.opis ? h('p.slaby.maly-tekst', m.opis) : null,
          czyGM() && m.okno ? przyciskOkna(m, 'Widok z okna') : null);
      } else if (obiekt.tlo) {
        // Obiekt tła gospodarki: opis, miejsce i lokalna godzina, zużycie na dobę, linie dostaw z najbliższą dostawą.
        const ob = obiekt.tlo;
        const pl = wgKlucza.get(norm(ob.planeta));
        const RODZAJE_TLA = { huta: 'huta', fabryka: 'fabryka', terminal: 'terminal zaopatrzenia', sklad_paliwa: 'skład paliwa', port: 'port towarowy', zaklad: 'zakład' };
        const szczegoly = h('div');
        karta.append(zamknij, h('h2', ob.nazwa),
          h('div.mapa-znaczki', h('span.znaczek-cel', RODZAJE_TLA[ob.rodzaj] || ob.rodzaj)),
          h('table.tabela',
            wiersz('Planeta', ob.planeta),
            wiersz('Miejsce', ob.miejsce === 'pierscien' ? `pierścień orbitalny · ${liczba(ob.kat, 1)}°` : geoTekst(ob.szer, ob.dl)),
            ob.miejsce !== 'pierscien' && pl && cyklPlanety(pl) ? h('tr', h('th', 'Lokalna godzina'), zywa(() => lokalnyCzas(cyklPlanety(pl), ob.szer, ob.dl))) : null,
            ob.miejsce === 'pierscien' && pl && cyklPlanety(pl) ? h('tr', h('th', 'Strona'), zywa(() => (stronaOrbity(cyklPlanety(pl), ob.kat).dzien ? 'dzienna (w słońcu)' : 'nocna (w cieniu planety)'))) : null),
          sekcjaLadowaniaTla(ob, pl),
          szczegoly);
        zLadowaniem(szczegoly, api('gosp_obiekt', undefined, { id: ob.id }), 'Dane zakładu').then((d) => {
          const t = (x) => `${liczba(x, x < 100 ? 1 : 0)} t`;
          szczegoly.append(
            d.obiekt.opis ? h('p.slaby.maly-tekst', d.obiekt.opis) : null,
            h('div.slaby.maly-tekst', 'Zużycie na dobę'),
            h('table.tabela', d.zuzycie.map((z) => wiersz(z.towar, t(z.t_doba)))),
            h('div.slaby.maly-tekst', { style: 'margin-top:8px' }, `Dostawy (${d.linie.length} linii)`),
            h('ul.lista', d.linie.map((l) => h('li',
              h('div', h('b', l.towar), h('span.slaby', ` · z ${l.producent}`)),
              h('div.slaby.maly-tekst', `${t(l.ladownosc_t)} co ${czasTrwania(l.odstep_s)} · ${l.klasa} · w obiegu ${l.w_drodze}`),
              h('div.maly-tekst', (() => { const el = h('span.mapa-zywe'); el._licz = () => `najbliższa dostawa: za ${czasTrwania(l.przylot - teraz())}`; el.textContent = el._licz(); return el; })())))));
        }).catch((e) => szczegoly.append(h('p.komunikat.blad', e.message)));
      } else if (obiekt.planeta) {
        const p = obiekt.planeta;
        const tutaj = statkiNaMapie.find((x) => x.planeta === p)?.statki || [];
        const odleglosc = tuPlaneta && tuPlaneta !== p ? Math.hypot(p.x - tuPlaneta.x, p.y - tuPlaneta.y) : null;
        karta.append(zamknij,
          h('h2', p.nazwa),
          h('div.mapa-znaczki',
            p === tuPlaneta ? h('span.znaczek-tu', 'Twoja pozycja') : null,
            p === celPlaneta ? h('span.znaczek-cel', 'Cel skoku') : null,
            p.zastrzezona ? h('span.znaczek-cel', 'Dane zastrzeżone') : null),
          obiekt.geo && cyklPlanety(p) ? h('div.mapa-statki', h('div.slaby.maly-tekst', 'Wskazany punkt'),
            h('table.tabela', wiersz('Współrzędne', geoTekst(obiekt.geo.szer, obiekt.geo.dl)),
              h('tr', h('th', 'Lokalna godzina'), zywa(() => lokalnyCzas(cyklPlanety(p), obiekt.geo.szer, obiekt.geo.dl))))) : null,
          h('table.tabela',
            p.sektor ? wiersz('Sektor', p.sektor) : null,
            wiersz('Region', p.region || 'nieznany'),
            wiersz('Kwadrat', kwadrat(p.x, p.y)),
            wiersz('Współrzędne', `${liczba(p.x, 1)} · ${liczba(p.y, 1)}`),
            odleglosc !== null || (mojZnacznik() && p !== tuPlaneta) ? h('tr', h('th', 'Odległość od ciebie'),
              zywa(() => opisOdleglosci(pozycjaTeraz(mojZnacznik()), { x: p.x, y: p.y, k: kmWUkladzie(p) }) ?? (odleglosc !== null ? `${liczba(odleglosc)} pc` : null))) : null,
            wiersz(p.typCiala === 'czarna_dziura' ? 'Obiekt centralny' : 'Grawitacja', p.typCiala === 'czarna_dziura' ? 'Czarna dziura' : nieznane(p.g, `${liczba(p.g, 2)} G`)),
            wiersz(p.typCiala === 'czarna_dziura' ? 'Układ' : 'Słońca · księżyce', p.typCiala === 'czarna_dziura' ? '0 planet · 0 księżyców' : nieznane(p.doba, `${p.slonca} · ${p.ksiezyce}`)),
            p.typCiala === 'czarna_dziura' ? null : wiersz('Doba · rok', nieznane(p.doba, `${liczba(p.doba, 1)} h · ${liczba(p.rok, 1)} dni`)),
            p.srednica > 0 ? wiersz('Średnica', `${liczba(p.srednica)} km`) : null),
          p.typCiala === 'czarna_dziura' ? null : ttd.sekcjaPlanety(p),
          p.typCiala === 'czarna_dziura' ? null : sekcjaDanychPublicznych(p),
          p.typCiala === 'czarna_dziura' ? null : sekcjaDostawPlanety(p),
          (() => {
            // Lokacje orbitalne planety: pierścień stoczniowy i obłożenie doków.
            const r = (pozycja?.orbitalne || []).find((x) => norm(x.planeta) === p.klucz);
            if (!r) return null;
            const n = [0, 0, 0];
            for (const s of r.stanowiska) n[s[2]]++;
            return h('div.mapa-statki', h('div.slaby.maly-tekst', 'Orbita'), h('div', h('b', r.nazwa)),
              h('div.slaby.maly-tekst', `${liczba(r.wysokosc_km)} km nad powierzchnią · doki ISD: ${r.stanowiska.length} — budowa ${n[0]}, zajęte ${n[1]}, wolne ${n[2]}`));
          })(),
          // Odkryta dzika planeta (nazwa z ziarna, np. „AR-8186 b”): wejście na orbitę i etapy odkrycia.
          // Planeta z map: wejście, jeśli MG ustalił jej powierzchnię.
          ctx.gosc || zegarSwiata().instancja || p.typCiala === 'czarna_dziura' ? null
            : /^[A-Z]{2}-\d{4} [bcd]( ·|$)/.test(p.nazwa) ? sekcjaGwiazdySzumu(p.x, p.y) : null,
          ctx.gosc ? null : listaObecnych(p),
          ctx.gosc ? null : sekcjaMiejsc(p),
          ctx.gosc ? null : sekcjaNawigacji(p),
          widokUkladu(p),
          tutaj.length ? h('div.mapa-statki', h('div.slaby.maly-tekst', 'Statki twoich firm'),
            h('ul.lista', tutaj.map((s) => h('li', h('b', s.nazwa), h('span.slaby', ` · ${s.firma}`),
              s.w_locie ? h('span.slaby', s.cel ? ` · w nadprzestrzeni → ${s.cel}` : ' · na orbicie') : null)))) : null);
      } else if (obiekt.gwiazda) {
        const p = obiekt.gwiazda;
        const cykl = cyklPlanety(p);
        const gw = cykl?.gwiazdy || [];
        // Punkt docelowy: 30 promieni gwiazdy od niej (najmniej 0,05 j.a.), od strony kamery/planety.
        const u = ukladNaEkranie(p);
        const promien = gw[0]?.promien_km || 696000;
        const odlKm = Math.max(promien * 30, KM_NA_AU * 0.05);
        const a = u ? Math.atan2(-(u.py - u.sy), u.px - u.sx) : 0;
        const kCel = [Math.round(Math.cos(a) * odlKm), Math.round(Math.sin(a) * odlKm)];
        karta.append(zamknij,
          h('h2', gw.length > 1 ? `Gwiazdy układu ${p.nazwa}` : `Gwiazda układu ${p.nazwa}`),
          h('div.mapa-znaczki', h('span.znaczek-cel', 'Gwiazda')),
          h('table.tabela',
            ...(gw.length ? gw.map((g0, i) => wiersz(gw.length > 1 ? `Gwiazda ${i + 1}` : 'Klasa', `${g0.typ} · ${g0.nazwa}`)) : [wiersz('Klasa', 'brak danych')]),
            gw[0]?.temperatura ? wiersz('Temperatura', `${liczba(gw[0].temperatura)} K`) : null,
            gw[0]?.promien_km ? wiersz('Promień', `${liczba(gw[0].promien_km)} km`) : null,
            wiersz('Współrzędne', `${liczba(p.x, 1)} · ${liczba(p.y, 1)}`)),
          h('p.slaby.maly-tekst', `Cel przy gwieździe: punkt ${liczba(odlKm / KM_NA_AU, 2)} j.a. od niej (bliżej nie pozwala osłona termiczna).`),
          h('div.rzad', { style: 'margin-top:8px;flex-wrap:wrap' },
            h('button.przycisk.maly', { onclick: () => wybierz({ punkt: { x: p.x, y: p.y, k: kCel, uklad: p } }) }, 'Wyznacz cel przy gwieździe'),
            h('button.przycisk.maly.drugi', { onclick: () => wybierz({ planeta: p }) }, `Planeta ${p.nazwa}`)));
      } else if (obiekt.punkt) {
        const { x, y, k, uklad } = obiekt.punkt;
        const moj = mojZnacznik();
        const odl = moj && !k ? Math.hypot(x - moj.x, y - moj.y) : null;
        // Punkt w układzie: odległość od słońca i od planety (km / j.a.).
        let odPlanety = null;
        if (k && uklad) {
          const u = ukladNaEkranie(uklad);
          if (u) odPlanety = Math.hypot((u.px - u.sx) / u.skm - k[0], -(u.py - u.sy) / u.skm - k[1]);
        }
        const odlKm = (km) => (km >= KM_NA_AU * 0.1 ? `${liczba(km / KM_NA_AU, 2)} j.a.` : `${liczba(km)} km`);
        karta.append(zamknij,
          h('h2', k ? `Punkt w układzie ${uklad?.nazwa || ''}` : `Punkt ${liczba(x, 1)} · ${liczba(y, 1)}`),
          h('table.tabela',
            wiersz('Współrzędne', `${liczba(x, 1)} · ${liczba(y, 1)}`),
            k ? wiersz('Od słońca', odlKm(Math.hypot(k[0], k[1]))) : null,
            odPlanety != null ? wiersz(`Od planety ${uklad.nazwa}`, odlKm(odPlanety)) : null,
            moj ? h('tr', h('th', 'Odległość od ciebie'), zywa(() => opisOdleglosci(pozycjaTeraz(mojZnacznik()), { x, y, k: k || null }) ?? (odl !== null ? `${liczba(odl, 1)} pc` : null))) : null),
          k || zegarSwiata().instancja ? null : sekcjaGwiazdySzumu(x, y),
          sekcjaPunktu(obiekt.punkt));
      } else {
        const s = obiekt.szlak;
        karta.append(zamknij,
          h('h2', s.nazwa),
          h('table.tabela',
            wiersz('Klasa', s.z <= 1 ? 'szlak główny' : s.z <= 3 ? 'szlak drugorzędny' : 'szlak lokalny'),
            wiersz('Długość', `${liczba(s.dl)} pc`)));
      }
      if (widoki.length > 1 && indeksWidoku >= 0) {
        const etykieta = (widok) => widok.planeta ? `Planeta: ${widok.planeta.nazwa}` : widok.obiekt.nazwa;
        karta.append(h('div.mapa-przelaczanie',
          h('button.mapa-przelacz', { type: 'button', 'aria-label': 'Poprzednia karta', onclick: () => wybierz(widoki[(indeksWidoku - 1 + widoki.length) % widoki.length]) }, '‹'),
          h('span', `${indeksWidoku + 1} / ${widoki.length} · ${etykieta(widoki[indeksWidoku])}`),
          h('button.mapa-przelacz', { type: 'button', 'aria-label': 'Następna karta', onclick: () => wybierz(widoki[(indeksWidoku + 1) % widoki.length]) }, '›')));
      }
    }

    // ---------- wyszukiwarka ----------

    function szukajTeraz() {
      const q = norm(szukaj.value);
      wyczysc(wyniki);
      if (!D || q.length < 2) { wyniki.hidden = true; return; }
      const zaczyna = (k) => k.startsWith(q);
      const planety = P.filter((p) => p.klucz.includes(q)).sort((a, b) => zaczyna(b.klucz) - zaczyna(a.klucz)).slice(0, 7);
      const obiekty = obiektyMapy.filter((o) => norm(`${o.nazwa} ${o.klasa || ''} ${o.wlasciciel || ''}`).includes(q)).slice(0, 7);
      const szlaki = D.szlaki.filter((s) => norm(s.nazwa).includes(q)).slice(0, 3);
      const pozycje = [
        ...planety.map((p) => h('li', { onclick: () => { przelec(p.x, p.y, Math.max(skala, 0.6), () => wybierz({ planeta: p })); koniec(p.nazwa); } },
          h('span', p.nazwa), h('span.slaby', p.region))),
        ...obiekty.map((o) => h('li', { onclick: () => { przelec(o.x, o.y, Math.max(skala, 0.6), () => wybierz({ obiekt: o })); koniec(o.nazwa); } },
          h('span', o.nazwa), h('span.slaby', `${o.typ} · ${o.rodzaj || ''}`))),
        ...szlaki.map((s) => h('li', { onclick: () => { pokazSzlak(s); koniec(s.nazwa); } }, h('span', s.nazwa), h('span.slaby', 'szlak'))),
      ];
      wyniki.append(...(pozycje.length ? pozycje : [h('li.slaby', 'Brak wyników w bazie astronawigacyjnej')]));
      wyniki.hidden = false;
    }
    const koniec = (tekst) => { szukaj.value = tekst; wyniki.hidden = true; szukaj.blur(); };
    function pokazSzlak(s) {
      const b = s.ramka;
      const docelowa = Math.min(1.5, szer / ((b.maxX - b.minX) * 1.3 || 1), wys / ((b.maxY - b.minY) * 1.3 || 1));
      przelec((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, docelowa, () => wybierz({ szlak: s }));
    }
    szukaj.addEventListener('input', szukajTeraz);
    szukaj.addEventListener('focus', szukajTeraz);
    szukaj.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') wyniki.querySelector('li:not(.slaby)')?.click();
      if (e.key === 'Escape') koniec(szukaj.value);
    });

    // ---------- dotyk, mysz, kółko ----------

    const wskazniki = new Map();
    let przesuniety = false;
    let szczypanie = null;

    plotno.addEventListener('pointerdown', (e) => {
      plotno.setPointerCapture(e.pointerId);
      wskazniki.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      przesuniety = false;
      animacja = null;
      wyniki.hidden = true;
      szukaj.blur();
      if (wskazniki.size === 2) {
        const [a, b] = [...wskazniki.values()];
        szczypanie = Math.hypot(a.x - b.x, a.y - b.y);
      }
    });
    plotno.addEventListener('pointermove', (e) => {
      const [mx, my] = naMape(e.offsetX, e.offsetY);
      wspTekst.textContent = `${kwadrat(mx, my)} · ${liczba(mx)} · ${liczba(my)}`;
      const poprzedni = wskazniki.get(e.pointerId);
      if (!poprzedni) {
        if (e.pointerType === 'mouse' && D) {
          const n = trafienie(e.offsetX, e.offsetY);
          const klucz = (x) => x?.obiekt || x?.szlak || (x?.tlo ? `t:${x.tlo.id}` : x?.miejsce ? `m:${x.miejsce.id}` : x?.gwiazda ? `g:${x.gwiazda.nazwa}` : x?.planeta);
          const zmienilSieCel = klucz(n) !== klucz(najechane);
          if (zmienilSieCel) { najechane = n; pokazPodpowiedz(n, e.offsetX, e.offsetY); odswiez(); }
          else if (n) { podpowiedz.style.left = `${Math.min(Math.max(8, e.offsetX + 16), Math.max(8, szer - 340))}px`; podpowiedz.style.top = `${Math.min(Math.max(68, e.offsetY + 14), Math.max(68, wys - 210))}px`; }
          plotno.style.cursor = n ? 'pointer' : 'grab';
          const wk = (pozycja?.wykrycia || []).find((w) => { const [bx, by] = naEkran(w.x, w.y); return Math.hypot(bx - e.offsetX, by - e.offsetY) < 14; });
          if ((wk?.id ?? null) !== wykrycieNad) { wykrycieNad = wk?.id ?? null; odswiez(); }
        }
        return;
      }
      const dx = e.offsetX - poprzedni.x, dy = e.offsetY - poprzedni.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) przesuniety = true;
      wskazniki.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      if (wskazniki.size === 1) {
        camKx -= dx / pxNaKm(); camKy += dy / pxNaKm();
        if (sledz) sledz.ekran = [sledz.ekran[0] + dx, sledz.ekran[1] + dy];
        scalKamere();
      } else if (wskazniki.size === 2 && szczypanie) {
        const [a, b] = [...wskazniki.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        przybliz(d / szczypanie, (a.x + b.x) / 2, (a.y + b.y) / 2);
        szczypanie = d;
      }
      odswiez();
    });
    const pusc = (e) => {
      const byl = wskazniki.has(e.pointerId);
      wskazniki.delete(e.pointerId);
      if (wskazniki.size < 2) szczypanie = null;
      if (byl && !przesuniety && wskazniki.size === 0 && e.type === 'pointerup' && D) {
        const [mx, my] = naMape(e.offsetX, e.offsetY);
        // Pusty klik w obrębie układu (także w słońce w widoku układu) → karta planety, poza układami → karta punktu.
        const uklad = ukladWPunkcie(mx, my);
        const wUkladzie = uklad && punktUkladu(e.offsetX, e.offsetY, uklad);
        const uk = wUkladzie && ukladNaEkranie(uklad);
        // Klik w słońce (z zapasem) — karta planety układu; pusty punkt w widoku układu — punkt w km od słońca.
        const wSlonce = uk && Math.hypot(e.offsetX - uk.sx, e.offsetY - uk.sy) < SLONCE_MIN_PX + 6;
        // Shift + klik: kolejny punkt patrolu floty (w widoku układu — punkt w km od słońca; na układzie — ten układ).
        if (e.shiftKey && !ctx.gosc) {
          dodajPunktPatrolu(wUkladzie?.wBrzegu && !wSlonce ? { x: uklad.x, y: uklad.y, k: wUkladzie.k }
            : uklad ? { x: uklad.x, y: uklad.y } : { x: Math.round(mx * 1000) / 1000, y: Math.round(my * 1000) / 1000 });
          return;
        }
        const punkt = wUkladzie?.wBrzegu && !wSlonce ? { punkt: { x: uklad.x, y: uklad.y, k: wUkladzie.k, uklad } }
          : uklad ? (wSlonce ? { gwiazda: uklad } : { planeta: uklad }) : { punkt: { x: Math.round(mx * 10) / 10, y: Math.round(my * 10) / 10 } };
        // Statek transportowy (OPEN TTD): okno na środku mapy (cudzy — krótkie).
        if (!ttd.wybieraPlanete() && ttd.klikStatek(e.offsetX, e.offsetY)) return;
        const traf = trafienie(e.offsetX, e.offsetY);
        // Projektant trasy czeka na planetę: klik ustawia początek albo cel trasy zamiast otwierać kartę.
        if (ttd.wybieraPlanete() && ttd.klikPlanety(traf?.planeta || (uklad && !wUkladzie?.wBrzegu ? uklad : null))) return;
        wybierz(traf || (wybrane ? null : punkt));
      }
    };
    plotno.addEventListener('pointerup', pusc);
    plotno.addEventListener('pointercancel', pusc);
    plotno.addEventListener('pointerleave', () => { najechane = null; podpowiedz.hidden = true; odswiez(); });
    plotno.addEventListener('wheel', (e) => {
      e.preventDefault();
      animacja = null;
      przybliz(Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY);
    }, { passive: false });

    function przybliz(mnoznik, sx, sy) {
      // Punkt pod kursorem zostaje w miejscu (liczone w km, dokładne także w rzeczywistej skali). Gdy pod
      // kursorem jest planeta, księżyc albo okręt w widoku układu — w miejscu zostaje to ciało (na schemacie
      // nie leży w stałym punkcie mapy, więc inaczej uciekałoby przy zbliżaniu).
      const kotwica = kotwicaPod(sx, sy);
      const przed = kotwica?.();
      const k0 = pxNaKm();
      const limit = mnoznik > 1 ? Math.max(skala, limitGwiazdy(sx, sy)) : Infinity;
      skala = Math.max(0.005, Math.min(ZOOM_MAKS, limit, skala * mnoznik));
      const d = 1 / k0 - 1 / pxNaKm();
      camKx += (sx - szer / 2) * d;
      camKy -= (sy - wys / 2) * d;
      const po = przed && kotwica();
      if (po) { camKx += (po[0] - przed[0]) / pxNaKm(); camKy -= (po[1] - przed[1]) / pxNaKm(); }
      // Zbliżanie w ciało: kamera dalej za nim leci; zbliżanie w pusty punkt kończy śledzenie.
      if (przed) sledz = { poz: kotwica, ekran: przed };
      else if (!sledz || mnoznik > 1) sledz = null;
      scalKamere();
      odswiez();
    }

    // Ciało pod kursorem w widoku układu: funkcja zwracająca jego pozycję na ekranie albo null.
    function kotwicaPod(sx, sy) {
      if (skala < PROG_UKLADU) return null;
      for (const o of obiektyMapy) {
        if (naPokladzie(o) || o.typ === 'postac') continue;
        const [px, py] = punktObiektu(o);
        if (Math.hypot(px - sx, py - sy) < Math.max(8, rozmiarNaEkranie(o) ?? 0)) return () => punktObiektu(o);
      }
      // Miejsce na powierzchni obraca się z planetą: przy dużym zbliżeniu (kilometr to już kilka pikseli) kamera trzyma się
      // najbliższego, inaczej uciekłoby spod kursora.
      const m = miejscePod(sx, sy, pxNaKm() > 1 ? Math.max(szer, wys) : 11), pm = m && wgKlucza.get(norm(m.planeta));
      if (m) return () => { const r = rozlozoneMiejsca(pm).find((x) => x.m.id === m.id); return r ? [r.x, r.y] : null; };
      const [cxp, cyp] = naMape(szer / 2, wys / 2);
      for (const p of P) {
        const [sx0, sy0] = naEkran(p.x, p.y);
        if (Math.hypot(sx0 - szer / 2, sy0 - wys / 2) > 2 * Math.max(szer, wys) && Math.hypot(p.x - cxp, p.y - cyp) > 3e-3) continue;
        const u = ukladNaEkranie(p);
        if (u && Math.hypot(u.px - sx, u.py - sy) < Math.max(8, u.rp + 3)) return () => pozycjaPlanety(p);
      }
      return null;
    }

    // ---------- pozycja postaci ----------

    function pobierzSzlakiWybranegoUkladu() {
      if (!czyGM()) return;
      const cel = wybrane?.planeta?.nazwa || '';
      if (cel === celSzlakowZapytany) return;
      celSzlakowZapytany = cel;
      pobierzPozycje();
    }

    async function pobierzPozycje() {
      if (ctx.gosc) { pozycja = null; return; }
      const numerZapytania = ++sekwencjaPozycji;
      const celSzlakow = czyGM() ? wybrane?.planeta?.nazwa || '' : '';
      try {
        const dane = await api('mapa', undefined, celSzlakow ? { szlaki_do: celSzlakow } : undefined);
        if (numerZapytania !== sekwencjaPozycji) return;
        pozycja = dane;
      } catch {
        return; // bez zasięgu mapa działa dalej, tylko bez znaczników
      }
      if (!D) return;
      ustawDodatkowe(pozycja.dodatkowe || []);
      if (rejestr) rejestrDane(obiektyMapy, pozycja.obiekty || []);
      obiektyMapy = pozycja.obiekty || [];
      patrole = pozycja.patrole || [];
      alarmyOkretow = pozycja.alarmy || [];
      rysujPanelPatrolu();
      odswiezKlucze();
      bitwyRadar = pozycja.bitwy_radar || [];
      wyczysc(panelRadar);
      panelRadar.hidden = !bitwyRadar.length;
      if (bitwyRadar.length) panelRadar.append(h('strong', `RADAR · ${pozycja.tu}`), ...bitwyRadar.map((b) => h('div', h('b', b.nazwa), h('small', b.strony.join(' ↔ ')))));
      const znajdz = (nazwa) => (nazwa ? wgKlucza.get(norm(nazwa)) || null : null);
      tuPlaneta = znajdz(pozycja.tu);
      celPlaneta = pozycja.stan === 'nadprzestrzen' ? znajdz(pozycja.cel) : null;
      const grupy = new Map();
      for (const s of pozycja.statki) {
        const p = znajdz(s.planeta);
        if (!p) continue;
        if (!grupy.has(p)) grupy.set(p, []);
        grupy.get(p).push(s);
      }
      statkiNaMapie = [...grupy].map(([planeta, statki]) => ({ planeta, statki }));
      // Karta zostaje (nie przebudowujemy jej co 15 s — gubiło to kroki nawigacji i wyniki rozkazów); zaznaczona
      // jednostka wskazuje na świeży obiekt, więc kamera i karta śledzą jej aktualną pozycję, a nie starą kopię.
      if (wybrane?.obiekt) { const n = obiektyMapy.find((x) => x.id === wybrane.obiekt.id); if (n) wybrane.obiekt = n; }
    }

    async function odswiezFloty() {
      if (!panelFlot.childNodes.length) panelFlot.append(pasekLadowania('Łączność z flotą'));
      try {
        const daneFlot = await api('mapa_floty_gracza');
        mojeFloty = daneFlot.floty || [];
        rysujPanelFlot();
      } catch (e) { wyczysc(panelFlot).append(h('p.komunikat.blad', e.message)); }
    }

    // ---------- patrol floty (Shift + klik) ----------
    // Kolejka punktów żyje na serwerze (api/patrol.php): patrol trwa po zamknięciu mapy. W punkcie: wyjście ze skoku
    // albo koniec lotu podświetlnego, skan radaru; nieznana jednostka na kursie podejścia → stop i żółty alarm.
    const STAN_PUNKTU = { czeka: 'w kolejce', w_drodze: 'w drodze', skan: 'skan', czysto: 'czysto', wykryto: 'WYKRYTO', pominiety: 'pominięty' };
    const KOLOR_PUNKTU = { czeka: '#ffc845', w_drodze: '#3ddc84', skan: '#4fd1ff', czysto: '#3ddc84', wykryto: '#ffd400', pominiety: '#ff6b55' };
    const STAN_PATROLU = { trwa: 'w toku', alarm: 'ZATRZYMANY — ŻÓŁTY ALARM', zakonczony: 'zakończony', anulowany: 'anulowany' };
    const punktPatroluNaEkranie = (q) => (q.k ? naEkran(q.x, q.y, q.k[0], q.k[1]) : naEkran(q.x, q.y));

    function rysujPatrole() {
      const t = teraz();
      for (const p of patrole) {
        if (ukrytePatrole.has(p.id) || !p.punkty?.length) continue;
        const aktywny = p.status === 'trwa' || p.status === 'alarm';
        const jednostka = obiektyMapy.find((o) => p.jednostki.includes(o.id));
        const pts = p.punkty.map((q) => ({ q, xy: punktPatroluNaEkranie(q) }));
        c.save();
        c.globalAlpha = aktywny ? 0.9 : 0.45;
        c.strokeStyle = '#ffc845'; c.lineWidth = 1.5; c.setLineDash([6, 5]);
        for (let i = 1; i < pts.length; i++) { c.beginPath(); liniaNaEkranie(c, ...pts[i - 1].xy, ...pts[i].xy); c.stroke(); }
        // Od jednostki do bieżącego celu patrolu: linia ciągła.
        const biezacy = pts.find(({ q }) => q.status === 'w_drodze' || q.status === 'skan') || (aktywny && pts.find(({ q }) => q.status === 'czeka'));
        if (jednostka && biezacy) {
          const [sx, sy] = punktObiektu(jednostka);
          c.setLineDash([]); c.lineWidth = 2; c.beginPath(); liniaNaEkranie(c, sx, sy, ...biezacy.xy); c.stroke();
        }
        c.setLineDash([]);
        c.font = `bold 11px ${kroj}`; c.textAlign = 'center'; c.textBaseline = 'middle';
        for (const { q, xy: [x, y] } of pts) {
          if (x < -30 || y < -30 || x > szer + 30 || y > wys + 30) continue;
          const kolor = KOLOR_PUNKTU[q.status] || '#ffc845';
          const puls = q.status === 'skan' ? 3 + 2 * Math.sin(t * 4) : 0;
          c.fillStyle = q.status === 'wykryto' ? kolor : kolory.tlo; c.strokeStyle = kolor; c.lineWidth = 2;
          c.beginPath(); c.arc(x, y, 9 + puls, 0, Math.PI * 2); c.fill(); c.stroke();
          if (q.rodzaj === 'skok') { c.beginPath(); c.arc(x, y, 13 + puls, -0.6, 0.6); c.stroke(); c.beginPath(); c.arc(x, y, 13 + puls, Math.PI - 0.6, Math.PI + 0.6); c.stroke(); }
          c.fillStyle = q.status === 'wykryto' ? '#1a1400' : kolor;
          c.fillText(String(q.nr), x, y + 0.5);
        }
        c.restore();
      }
      // Okręty z ogłoszonym alarmem: żółty (czerwony) pierścień.
      for (const a of alarmyOkretow) {
        const o = obiektyMapy.find((x) => x.id === a.obiekt_id);
        if (!o) continue;
        const [x, y] = punktObiektu(o);
        c.save(); c.strokeStyle = a.poziom === 'czerwony' ? '#ff3b30' : '#ffd400'; c.lineWidth = 2; c.setLineDash([4, 3]);
        c.globalAlpha = 0.6 + 0.4 * Math.abs(Math.sin(t * 2));
        c.beginPath(); c.arc(x, y, 17, 0, Math.PI * 2); c.stroke(); c.restore();
      }
    }

    async function akcjaPatrolu(przycisk, nazwa, dane) {
      przycisk.disabled = true;
      try {
        const r = await api(nazwa, dane);
        patrole = r.patrole || patrole; alarmyOkretow = r.alarmy || alarmyOkretow; komunikatPatrolu = '';
        rysujPanelPatrolu(); odswiez();
        await pobierzPozycje();
      } catch (e) { komunikatPatrolu = e.message; rysujPanelPatrolu(); }
    }

    function rysujPanelPatrolu() {
      wyczysc(panelPatrol);
      const widoczne = patrole.filter((p) => !ukrytePatrole.has(p.id));
      panelPatrol.hidden = !widoczne.length && !alarmyOkretow.length && !komunikatPatrolu;
      if (panelPatrol.hidden) return;
      const przycisk = (napis, nazwa, dane, klasa = '') => {
        const b = h(`button.przycisk.maly${klasa}`, { type: 'button', onclick: () => akcjaPatrolu(b, nazwa, dane) }, napis);
        return b;
      };
      if (alarmyOkretow.length) {
        const ids = alarmyOkretow.map((a) => a.obiekt_id);
        const czerwony = alarmyOkretow.some((a) => a.poziom === 'czerwony');
        panelPatrol.append(h(`div.mapa-patrol-alarm${czerwony ? '.czerwony' : ''}`,
          h('strong', czerwony ? 'CZERWONY ALARM' : 'ŻÓŁTY ALARM'),
          ...alarmyOkretow.map((a) => h('div', h('b', a.nazwa), h('small', ` · ${czasGry(a.od)} · ${a.powod}`))),
          h('div.mapa-krok-przyciski', przycisk('Odwołaj alarm', 'mapa_alarm_odwolaj', { jednostki: ids }, '.drugi'))));
      }
      for (const p of widoczne) {
        const aktywny = p.status === 'trwa' || p.status === 'alarm';
        const czeka = p.punkty.some((q) => q.status === 'czeka');
        const faza = p.status === 'trwa' ? (p.faza === 'skan' && p.skan_do ? ` · skan w punkcie ${p.nr} do ${czasGry(p.skan_do)}`
          : p.faza === 'w_drodze' ? ` · ${p.punkty.find((q) => q.nr === p.nr)?.rodzaj === 'skok' ? 'skok' : 'lot'} do punktu ${p.nr}` : '') : '';
        panelPatrol.append(h('div.mapa-patrol-flota',
          aktywny ? null : h('button.mapa-zamknij', { 'aria-label': 'Ukryj', onclick: () => { ukrytePatrole.add(p.id); rysujPanelPatrolu(); odswiez(); } }, '×'),
          h('strong', `PATROL · ${p.flota}`), h('small', ` ${STAN_PATROLU[p.status] || p.status}${faza}`),
          h('ol.mapa-patrol-punkty', p.punkty.map((q) => h(`li.${q.status}`,
            h('span', `${q.rodzaj === 'skok' ? 'skok' : 'lot podświetlny'} · ${STAN_PUNKTU[q.status] || q.status}`),
            q.wynik && (q.status === 'wykryto' || q.status === 'pominiety') ? h('small', q.wynik) : null))),
          p.powod && p.status !== 'trwa' ? h('p.maly-tekst', p.powod) : null,
          aktywny ? h('div.mapa-krok-przyciski',
            p.status === 'alarm' ? przycisk('Wznów patrol', 'mapa_patrol_wznow', { patrol_id: p.id }, '.glowny') : null,
            czeka ? przycisk('Cofnij ostatni punkt', 'mapa_patrol_cofnij', { patrol_id: p.id }, '.drugi') : null,
            przycisk('Anuluj patrol', 'mapa_patrol_anuluj', { patrol_id: p.id }, '.drugi')) : null));
      }
      if (komunikatPatrolu) panelPatrol.append(h('p.maly-tekst.mapa-blad', komunikatPatrolu));
      panelPatrol.append(h('small.slaby', 'Shift + klik na mapie — kolejny punkt patrolu.'));
    }

    async function dodajPunktPatrolu(pkt) {
      try {
        if (!mojeFloty.length) mojeFloty = (await api('mapa_floty_gracza')).floty || [];
        if (!mojeFloty.length) throw new Error('Shift + klik dodaje punkt patrolu — to konto nie dowodzi żadną flotą.');
        const trwa = (flotaId) => patrole.find((p) => (p.status === 'trwa' || p.status === 'alarm') && (flotaId == null || p.flota_id === flotaId));
        // Flota: zaznaczonej jednostki, z trwającym patrolem, wybrana w panelu albo pierwsza.
        const zObiektu = wybrane?.obiekt && mojeFloty.find((f) => f.jednostki.some((j) => j.obiekt_id === wybrane.obiekt.id));
        const zPatrolu = trwa() && mojeFloty.find((f) => f.id === trwa().flota_id);
        const f = zObiektu || zPatrolu || mojeFloty.find((x) => x.id === wybranaFlota) || mojeFloty[0];
        const jednostki = trwa(f.id)?.jednostki || f.jednostki.filter((j) => !j.w_hangarze && !j.ladowisko_id).map((j) => j.obiekt_id);
        if (!jednostki.length) throw new Error(`Flota ${f.nazwa}: żadna jednostka nie może patrolować (hangar, lądowisko).`);
        const r = await api('mapa_patrol_punkt', { flota_id: f.id, jednostki, x: pkt.x, y: pkt.y, ...(pkt.k ? { kx: pkt.k[0], ky: pkt.k[1] } : {}) });
        patrole = r.patrole || []; alarmyOkretow = r.alarmy || [];
        const ten = patrole.find((p) => p.id === r.patrol_id);
        komunikatPatrolu = ten?.status === 'anulowany' ? ten.powod || 'Komputer odrzucił odcinek.' : '';
        rysujPanelPatrolu(); odswiez();
        if (r.nr === 1) await pobierzPozycje(); // pierwszy odcinek rusza od razu
      } catch (e) { komunikatPatrolu = e.message; rysujPanelPatrolu(); }
    }

    // Odmowa skoku w panelu floty: gdy blokuje studnia, a lot podświetlny ją omija — przycisk „Doleć i skocz” z czasem lotu.
    async function pokazOdmoweSkoku(info, e, dane) {
      info.textContent = e.message;
      if (!/studni/i.test(e.message)) return;
      try {
        const w = await api('mapa_flota_rozkaz', { ...dane, plan: true, studnia: true, dolec: 1 });
        if (w.jednostki.some((j) => j.kolizja || j.studnia?.odmowa) || !w.jednostki.some((j) => j.doleci)) return;
        info.append(h('div.mapa-krok-przyciski', h('button.przycisk.maly', { type: 'button', onclick: async (z) => {
          z.currentTarget.disabled = true;
          try { const r = await api('mapa_flota_rozkaz', { ...dane, dolec: 1 }); info.textContent = `Rozkaz przyjęty. ${opisSkoku(r)}.`; await pobierzPozycje(); }
          catch (b) { info.textContent = b.message; }
        } }, `Doleć podświetlnie i skocz (${czasDlugi(w.punkt_s)} lotu)`)));
      } catch { /* zostaje sama odmowa */ }
    }

    function opisSkoku(w) {
      const manewr = w.manewr_s > 0 ? `Manewr na kurs skoku: ${Math.ceil(w.manewr_s / 60)} min, wejście w nadprzestrzeń ${czasGry(w.wejscie)}. ` : '';
      return `${manewr}ETA: ${czasGry(w.eta)}`;
    }

    function stanJednostki(j) {
      const t = teraz();
      if (j.w_hangarze) return `w hangarze ${j.okret_macierzysty || 'okrętu'}`;
      const czesci = [`kurs ${Math.round(j.kurs ?? 90)}°`];
      if (j.cel_ladowania) czesci.push(`leci na lądowisko: ${j.cel_ladowania}`);
      if (j.manewr_do > t) czesci.push(`manewr → ${Math.round(j.kurs_cel)}° do ${czasGry(j.manewr_do)}`);
      if (j.wejscie > t) czesci.push(`skok od ${czasGry(j.wejscie)}`);
      if (j.eta) czesci.push(`ETA ${czasGry(j.eta)}`);
      return czesci.join(' · ');
    }

    // Tarcza kursu: przeciągnij strzałkę (albo użyj przycisków), podgląd kąta i czasu obrotu,
    // „Wykonaj obrót” dla całej floty albo zaznaczonych okrętów. Kąty: 0° = wschód, 90° = północ.
    function tarczaKursu(flota, zaznaczone, info) {
      const jednostki = flota.jednostki || [];
      const glowna = jednostki[0] || {};
      let cel = Math.round(glowna.kurs ?? 90);
      const S = 180, srodek = S / 2, r = S / 2 - 16;
      const plotnoT = h('canvas.mapa-tarcza', { width: S * 2, height: S * 2, style: `width:${S}px;height:${S}px` });
      const g = plotnoT.getContext('2d');
      g.scale(2, 2);
      const opis = h('div.maly-tekst');
      const wybrane = () => { const ids = zaznaczone(); return ids.length ? jednostki.filter((j) => ids.includes(j.obiekt_id)) : jednostki; };
      const roznica = (a, b) => Math.abs(((b - a + 540) % 360) - 180);
      const rysuj = () => {
        const w = wybrane(), teraz0 = Math.round(glowna.kurs ?? 90);
        g.clearRect(0, 0, S, S);
        g.strokeStyle = 'rgba(120,220,210,0.35)'; g.lineWidth = 1;
        g.beginPath(); g.arc(srodek, srodek, r, 0, Math.PI * 2); g.stroke();
        g.font = '10px monospace'; g.fillStyle = 'rgba(200,230,230,0.7)'; g.textAlign = 'center'; g.textBaseline = 'middle';
        for (const [k, t] of [[90, 'N'], [0, 'E'], [270, 'S'], [180, 'W']]) g.fillText(t, srodek + Math.cos(-k * RAD) * (r + 9), srodek + Math.sin(-k * RAD) * (r + 9));
        for (let k = 0; k < 360; k += 15) {
          const a = -k * RAD, d = k % 45 ? 4 : 8;
          g.beginPath(); g.moveTo(srodek + Math.cos(a) * r, srodek + Math.sin(a) * r); g.lineTo(srodek + Math.cos(a) * (r - d), srodek + Math.sin(a) * (r - d)); g.stroke();
        }
        if (glowna.orbita_deg != null && glowna.planeta) {
          // planeta: kierunek od okrętu do planety (przeciwnie do miejsca na orbicie)
          const a = -(Number(glowna.orbita_deg) + 180) * RAD;
          g.fillStyle = '#6fa8d8'; g.beginPath(); g.arc(srodek + Math.cos(a) * (r - 14), srodek + Math.sin(a) * (r - 14), 5, 0, Math.PI * 2); g.fill();
        }
        g.globalAlpha = 0.45; g.fillStyle = '#e8edf2'; g.beginPath(); strzalka(g, srodek, srodek, teraz0, r * 0.55); g.fill();
        g.globalAlpha = 1; g.fillStyle = '#3ddc84'; g.beginPath(); strzalka(g, srodek, srodek, cel, r * 0.8); g.fill();
        const obrot = Math.min(...w.map((j) => Number(j.obrot_deg_na_min) || 90));
        opis.textContent = `Kurs ${cel}° (teraz ${teraz0}°) · obrót ok. ${czasTrwania(roznica(teraz0, cel) / obrot * 60)} · ${w.length === jednostki.length ? 'cała flota' : `zaznaczone: ${w.length}`}`;
      };
      const zKursu = (e) => {
        const b = plotnoT.getBoundingClientRect();
        const x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2;
        cel = (Math.round(Math.atan2(-y, x) / RAD) + 360) % 360;
        rysuj();
      };
      let ciagnij = false;
      plotnoT.addEventListener('pointerdown', (e) => { ciagnij = true; plotnoT.setPointerCapture(e.pointerId); zKursu(e); });
      plotnoT.addEventListener('pointermove', (e) => { if (ciagnij) zKursu(e); });
      plotnoT.addEventListener('pointerup', () => { ciagnij = false; });
      const przesun = (d) => h('button.przycisk.maly.drugi', { onclick: () => { cel = (cel + d + 360) % 360; rysuj(); } }, `${d > 0 ? '+' : ''}${d}°`);
      const naPlanete = glowna.orbita_deg != null && glowna.planeta;
      const wykonaj = h('button.przycisk.glowny', { onclick: async () => {
        const ids = zaznaczone();
        try {
          const w = await api('mapa_flota_kurs', { flota_id: flota.id, ...(ids.length ? { jednostki: ids } : {}), kurs: cel });
          info.textContent = w.koniec > teraz() ? `Obrót na kurs ${Math.round(w.kurs)}° zakończy się ${czasGry(w.koniec)}.` : `Kurs ${Math.round(w.kurs)}°.`;
          await odswiezFloty(); await pobierzPozycje();
        } catch (e) { info.textContent = e.message; }
      } }, 'Wykonaj obrót');
      rysuj();
      return h('div.mapa-tarcza-blok', plotnoT, h('div.mapa-tarcza-sterowanie',
        h('div.mapa-nawigacja-przyciski.mapa-obrot', przesun(15), przesun(45), przesun(-15), przesun(-45)),
        naPlanete ? h('div.mapa-nawigacja-przyciski',
          h('button.przycisk.maly.drugi', { onclick: () => { cel = Math.round((Number(glowna.orbita_deg) + 180) % 360); rysuj(); } }, 'Dziobem na planetę'),
          h('button.przycisk.maly.drugi', { onclick: () => { cel = Math.round(Number(glowna.orbita_deg) % 360); rysuj(); } }, 'Rufą do planety')) : null,
        opis, wykonaj));
    }

    let wybranaFlota = null;
    // Prom z hangaru okrętu: wylot (potem zwykłe rozkazy: skok, lot, lądowanie) albo powrót do hangaru.
    function przyciskHangaru(j, info) {
      const wylot = !!j.w_hangarze;
      return h('button.przycisk.maly.drugi', { onclick: async () => {
        try { const w = await api(wylot ? 'prom_wylot' : 'prom_powrot', { obiekt_id: j.obiekt_id }); info.textContent = w.komunikat || 'Gotowe.'; await odswiezFloty(); await pobierzPozycje(); }
        catch (e) { info.textContent = e.message; }
      } }, wylot ? `${j.obiekt_nazwa}: wylot z hangaru` : `${j.obiekt_nazwa}: powrót do hangaru`);
    }

    // Szyk floty: rodzaj i odstęp (km). Prowadzi pierwsza jednostka floty; przy zbliżeniu trójkąt floty rozdziela się
    // na okręty w ich miejscach szyku.
    function sekcjaSzyku(flota, info) {
      const rodzaj = h('select', [['', 'bez szyku'], ['obronny', 'obronny — pierścienie wokół prowadzącego'], ['eskortowy', 'eskortowy — klin za prowadzącym'], ['linia', 'linia — szereg w poprzek kursu']]
        .map(([v, n]) => h('option', { value: v, selected: (flota.szyk || '') === v }, n)));
      const odstep = h('input', { type: 'number', min: '1', max: '200', step: '1', value: String(Number(flota.szyk_odstep_km) || 8) });
      const zapisz = h('button.przycisk.maly', { onclick: async () => {
        try {
          await api('mapa_flota_szyk', { flota_id: flota.id, szyk: rodzaj.value, odstep_km: Number(odstep.value) });
          info.textContent = rodzaj.value ? `Szyk ${rodzaj.value}, odstęp ${odstep.value} km.` : 'Flota bez szyku.';
          await odswiezFloty(); await pobierzPozycje();
        } catch (e) { info.textContent = e.message; }
      } }, 'Ustaw szyk');
      const prowadzi = flota.jednostki[0]?.obiekt_nazwa;
      return h('div.mapa-flota-form', rodzaj, h('label.maly-tekst', 'Odstęp (km) ', odstep), zapisz,
        prowadzi ? h('p.slaby.maly-tekst', `Prowadzi: ${prowadzi} (pierwsza jednostka floty).`) : null);
    }

    function rysujPanelFlot() {
      wyczysc(panelFlot);
      panelFlot.append(h('button.mapa-zamknij', { 'aria-label': 'Zamknij', onclick: () => { panelFlot.hidden = true; } }, '×'), h('h2', 'Dowodzenie flotą'));
      if (!mojeFloty.length) { panelFlot.append(h('p.slaby', 'Do tego konta nie przypisano flot.')); return; }
      // Jedna flota naraz: wybór na górze zamiast długiej listy formularzy.
      if (!mojeFloty.some((f) => f.id === wybranaFlota)) wybranaFlota = mojeFloty[0].id;
      if (mojeFloty.length > 1) {
        panelFlot.append(h('select.mapa-floty-wybor', { onchange: (e) => { wybranaFlota = Number(e.target.value); rysujPanelFlot(); } },
          mojeFloty.map((f) => h('option', { value: f.id, selected: f.id === wybranaFlota }, f.nazwa))));
      }
      for (const flota of mojeFloty.filter((f) => f.id === wybranaFlota)) {
        const wybor = h('div.mapa-flota-jednostki', flota.jednostki.map((j) => h('label',
          h('input', { type: 'checkbox', value: j.obiekt_id, 'data-flota': String(flota.id) }),
          ` ${j.obiekt_nazwa} · ${j.klasa || j.typ}${j.tie_liczba == null ? '' : ` · ${j.tie_liczba} TIE`} · ${stanJednostki(j)}`)));
        const nazwaGrupy = h('input', { placeholder: 'Nazwa nowej grupy' });
        const x = h('input', { type: 'number', step: '0.1', placeholder: 'X' });
        const y = h('input', { type: 'number', step: '0.1', placeholder: 'Y' });
        const cel = h('select', [h('option', { value: '' }, 'Współrzędne X/Y'), ...mojeFloty.flatMap((f) => f.jednostki.map((j) => h('option', { value: j.obiekt_id }, `${f.nazwa} · ${j.obiekt_nazwa}`)))]);
        const info = h('p.slaby');
        const zaznaczone = () => [...wybor.querySelectorAll('input:checked')].map((el) => Number(el.value));
        const stan = h('p.slaby.maly-tekst', flota.opis || '');
        const podziel = h('button.przycisk.maly', { onclick: async () => {
          const ids = zaznaczone();
          try { await api('mapa_flota_podziel', { flota_id: flota.id, nazwa: nazwaGrupy.value, jednostki: ids }); await odswiezFloty(); }
          catch (e) { info.textContent = e.message; }
        } }, 'Utwórz grupę z zaznaczonych');
        const rozkaz = h('button.przycisk.maly.glowny', { onclick: async () => {
          const ids = zaznaczone();
          if (!ids.length) { info.textContent = 'Zaznacz jednostki, które mają wykonać rozkaz.'; return; }
          if (cel.value) {
            const j = ids.length === 1 ? { obiekt_id: ids[0] } : { flota_id: flota.id };
            try { const wynik = await api('mapa_flota_rozkaz', { ...j, cel_obiekt_id: Number(cel.value) }); info.textContent = `Rozkaz przyjęty. ${opisSkoku(wynik)}. Szum nawigacyjny: ${wynik.jednostki.map((a) => `${a.nazwa} ${a.szum_stopnie}°`).join(', ')}`; await pobierzPozycje(); }
            catch (e) { pokazOdmoweSkoku(info, e, { ...j, cel_obiekt_id: Number(cel.value) }); }
          } else if (x.value !== '' && y.value !== '') {
            const j = ids.length === 1 ? { obiekt_id: ids[0] } : { flota_id: flota.id };
            try { const wynik = await api('mapa_flota_rozkaz', { ...j, x: Number(x.value), y: Number(y.value) }); info.textContent = `Rozkaz przyjęty. ${opisSkoku(wynik)}. Szum: ${wynik.jednostki.map((a) => `${a.nazwa} ${a.szum_stopnie}°`).join(', ')}`; await pobierzPozycje(); }
            catch (e) { pokazOdmoweSkoku(info, e, { ...j, x: Number(x.value), y: Number(y.value) }); }
          } else info.textContent = 'Podaj współrzędne albo wybierz jednostkę docelową.';
        } }, 'Wyślij zaznaczone');
        const tarcza = tarczaKursu(flota, zaznaczone, info);
        const defaultEskorta = flota.kod === 'havis-iii-eskortowa' ? h('button.przycisk.maly.drugi', { onclick: () => {
          let krążnik = false;
          wybor.querySelectorAll('input').forEach((el) => { const j = flota.jednostki.find((u) => u.obiekt_id === Number(el.value));
            if (j?.obiekt_nazwa.startsWith('Arquitens') && !krążnik) { el.checked = true; krążnik = true; }
            else if (j?.obiekt_nazwa.startsWith('Gozanti')) el.checked = Number(j.obiekt_nazwa.match(/\d+/)?.[0]) <= 3;
            else el.checked = false;
          });
        } }, 'Zaznacz domyślną eskortę (1 krążownik + 3 Gozanti)') : null;
        // Wąska ramka (jak karta nawigacji, lustrzanie po lewej): sekcje zwinięte, rozwijane dotknięciem.
        const sekcjaFloty = (tytul, otwarta, ...tresc) => h('details.mapa-flota-sekcja', { open: otwarta }, h('summary', tytul), ...tresc);
        const skoki = [...new Set(flota.jednostki.filter((j) => j.rozkaz_id).map((j) => j.rozkaz_id))];
        const promy = flota.jednostki.filter((j) => j.okret_macierzysty);
        panelFlot.append(h('article.mapa-flota-karta', h('h3', flota.nazwa), h('p.slaby.maly-tekst', `Dowódca: ${flota.dowodca_efektywny || 'nieprzypisany'}`), stan,
          skoki.length ? h('div.mapa-krok-przyciski', ...skoki.map((id) => przyciskPrzerwij(id, info))) : null,
          sekcjaFloty(`Jednostki (${flota.jednostki.length})`, true, defaultEskorta, wybor),
          sekcjaFloty('Kurs', false, tarcza,
            h('p.slaby.maly-tekst', 'Kurs to kierunek dziobu: 0° = wschód, 90° = północ. Przed skokiem flota sama obraca się na kurs skoku.')),
          sekcjaFloty('Skok na współrzędne', false,
            h('p.slaby.maly-tekst', 'Skok do planety albo punktu w układzie: kliknij go na mapie. Tu: współrzędne albo inna jednostka.'),
            h('div.mapa-flota-form', x, y, cel, rozkaz)),
          promy.length ? sekcjaFloty('Hangar', false, h('div.mapa-krok-przyciski', ...promy.map((j) => przyciskHangaru(j, info)))) : null,
          'szyk' in flota ? sekcjaFloty('Szyk', false, sekcjaSzyku(flota, info)) : null,
          sekcjaFloty('Podział na grupy', false, h('div.mapa-flota-form', nazwaGrupy, podziel)),
          sekcjaFloty('Wskaźniki pokładowe', false, panelZgod({ filtr: (o) => flota.jednostki.some((j) => `okret:${j.obiekt_id}` === o.klucz) })),
          info));
      }
    }

    // Planety z katalogu MG spoza bazy mapy. Przebudowa tylko przy zmianie, żeby zaznaczenie
    // i znaczniki dalej wskazywały te same obiekty.
    function ustawDodatkowe(lista) {
      const odcisk = JSON.stringify(lista);
      if (odcisk === odciskDodatkowych && P.length) return;
      odciskDodatkowych = odcisk;
      dodatkowe = lista.map((d) => {
        // Bez podanego regionu: region najbliższej planety z bazy.
        let region = d.region;
        if (!region) {
          let min = Infinity;
          for (const p of D.planety) {
            const o = (p.x - d.x) ** 2 + (p.y - d.y) ** 2;
            if (o < min) { min = o; region = p.region; }
          }
        }
        return { nazwa: d.nazwa, region, x: +d.x, y: +d.y, g: 0, slonca: 0, ksiezyce: 0, doba: 0, rok: 0, srednica: 0,
          sektor: d.sektor, kwadrat: d.kwadrat, zastrzezona: d.zastrzezona, klucz: norm(d.nazwa) };
      });
      const klucze = new Set(dodatkowe.map((p) => p.klucz));
      P = [...D.planety.filter((p) => !klucze.has(p.klucz)), ...dodatkowe];
      wgKlucza = new Map(P.map((p) => [p.klucz, p]));
      if (wybrane?.planeta && !P.includes(wybrane.planeta)) wybierz(null, false);
      odswiez();
    }

    // ---------- start ----------

    const sledzRozmiar = new ResizeObserver(rozmiar);
    sledzRozmiar.observe(plotno);
    // Po zmianie alfabetu krój Aurebesh może dopiero się wczytywać: przerysuj, gdy będzie gotowy.
    const zmianaAlfabetu = () => setTimeout(() => { czytajMotyw(); odswiez(); }, 220);
    const krojGotowy = () => { czytajMotyw(); odswiez(); };
    window.addEventListener('datapad:alfabet', zmianaAlfabetu);
    document.fonts?.addEventListener('loadingdone', krojGotowy);
    ramka = requestAnimationFrame(klatka);
    const odpytywanie = setInterval(pobierzPozycje, odstep(15000)); // co 15 s premium, 30 s gracz (api/limity.php)
    // Pamięć widoku na czas logowania (sessionStorage, klucz konta; wylogowanie czyści — js/system.js).
    const kluczWidoku = `hololink.mapa.widok.${ctx.uzytkownik?.id ?? ctx.uzytkownik?.postac ?? ''}`;
    let widokGotowy = false;
    function czytajWidok() {
      try {
        const v = JSON.parse(sessionStorage.getItem(kluczWidoku) || 'null');
        return v && [v.skala, v.camX, v.camY].every(Number.isFinite) && v.skala > 0 ? v : null;
      } catch { return null; }
    }
    function zapiszWidok() {
      if (!widokGotowy) return;
      try { sessionStorage.setItem(kluczWidoku, JSON.stringify({ skala, camX, camY, camKx, camKy })); } catch { /* bez pamięci */ }
    }
    const zapisWidoku = setInterval(zapiszWidok, 1500);

    wczytajDane(ctx.gosc ? 'publiczny' : String(ctx.uzytkownik?.login ?? ctx.uzytkownik?.id ?? '')).then(async (d) => {
      D = d;
      ustawDodatkowe([]);
      rozmiar();
      await pobierzPozycje();
      if (ctx.gosc) {
        try {
          const jawne = await api('publiczny_panel');
          trasyPubliczne = jawne.trasy || [];
          if (wybrane?.planeta) wybierz(wybrane, false);
        } catch { /* mapa publiczna pozostaje dostępna bez danych o kontraktach */ }
      }
      // Zoom i kadr z bieżącego logowania (osobno dla każdego konta); bez zapisu — moja pozycja albo galaktyka.
      const zapisany = czytajWidok();
      if (zapisany) {
        skala = Math.max(0.005, Math.min(ZOOM_MAKS, zapisany.skala));
        camX = zapisany.camX; camY = zapisany.camY; camKx = zapisany.camKx || 0; camKy = zapisany.camKy || 0;
      } else if (tuPlaneta) {
        skala = 0.25; ustawSrodek(tuPlaneta.x, tuPlaneta.y);
      } else {
        calaGalaktyka();
      }
      widokGotowy = true;
      ladowanie.remove();
      odswiez();
      if (ctx.parametr?.planeta) doPlanety(ctx.parametr.planeta);
      if (ctx.parametr?.towar) {
        calaGalaktyka();
        ttd.pokazTowar(ctx.parametr.towar);
      }
      // Wejście z innej aplikacji (np. Nasłuch: odkodowana pozycja nadawcy) — przelot i karta punktu.
      const pp = ctx.parametr?.punkt;
      if (pp && Number.isFinite(+pp.x) && Number.isFinite(+pp.y)) przelec(+pp.x, +pp.y, Math.max(skala, 0.6), () => wybierz({ punkt: { x: +pp.x, y: +pp.y } }));
    }).catch(() => {
      wyczysc(ladowanie).append(h('div.komunikat.blad', 'Baza astronawigacyjna niedostępna. Połącz się z holonetem, aby ją pobrać.'));
    });

    ctx.ustawWstecz(() => {
      if (!wyniki.hidden) { wyniki.hidden = true; return true; }
      if (wybrane) { wybierz(null); return true; }
      return false;
    });

    return () => {
      clearInterval(zegarDoku);
      document.documentElement.classList.remove('mapa-otwarta', 'mapa-telefon', 'mapa-gosc', 'stanowisko-paski');
      cancelAnimationFrame(ramka);
      clearInterval(odpytywanie);
      zapiszWidok();
      clearInterval(zapisWidoku);
      clearInterval(zegarZywych);
      sledzRozmiar.disconnect();
      window.removeEventListener('datapad:alfabet', zmianaAlfabetu);
      document.fonts?.removeEventListener('loadingdone', krojGotowy);
    };
  },
};
