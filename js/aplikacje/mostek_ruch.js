// Ruch między odczytami stanu mostka: serwer podaje stan co kilka sekund, a pulpity dorysowują prędkość, kurs,
// pozycje kontaktów i kluczy oraz układ (L6) płynnie, tymi samymi wzorami co api/lot_reczny.php (przelicz):
// prędkość dąży do celu ze stałym przyspieszeniem, kurs zadany — z obrotem profilu × mnożnik burty, do tego łuk
// z różnicy ciągu burt i silniki manewrowe (trym). Jednostki bitwy (1 = SKALA_KM km), czas świata = realny × tempo.
// Następny odczyt z serwera zastępuje przewidywanie.

import { skretLokalny, lagodz, trwaLagodzenie } from '../rdzen/orbity.js';
import { wStudni, vKordonu } from '../rdzen/kordon.js';

const SKALA_KM = 10000;
const norm180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180;
const norm360 = (a) => ((a % 360) + 360) % 360;
const MAKS_S = 30;   // dłużej bez odczytu — stan stoi (serwer nie odpowiada)

// Parametry ruchu tylko z serwera (j.ruch, api/lot_reczny.php). Bez nich nie zgadujemy: zgadnięty obrót (pełny skręt,
// bez blokady i mnożników burt) kręcił okrętem, którego serwer nie obracał, a każdy odczyt cofał go skokiem do kursu
// z serwera (5.12.2026, ISD Walako). Wtedy pulpity pokazują po prostu ostatni odczyt.
const ruchJ = (j) => j?.ruch || null;

// Czy stan się zmienia sam z siebie (warto dorysowywać): okręt płynie, skręca albo coś wokół się porusza.
export function stanRuchomy(s) {
  const j = s?.jednostki?.[0], r = ruchJ(j);
  if (!j || !r || !s.realny) return false;
  if (trwaLagodzenie()) return true;
  if (j.prognoza) return true;
  if (Math.abs(r.cel - j.v) > 1e-9 || j.v > 0 || Math.abs(r.trym) > 1e-9) return true;
  if (j.kurs_cel != null && Math.abs(norm180(j.kurs_cel - j.kurs)) > 1e-6) return true;
  return (s.jednostki || []).some((o, i) => i > 0 && o.v > 0) || (s.klucze || []).some((k) => k.stan === 'w_locie' && k.v > 0);
}

// Lot z mapy (j.prognoza, api/lot_reczny.php lot_reczny_prognoza): próbki prędkości, kursu i nastaw co `co` sekund świata.
// Między próbkami wszystko przesuwa się płynnie; przełączniki (sync_) przeskakują. T — sekundy świata od odczytu.
function zPrognozy(p, T) {
  const x = Math.max(0, Math.min(p.n.length - 1, T / p.co)), i = Math.min(p.n.length - 2, Math.floor(x)), f = x - i;
  const a = p.n[i], b = p.n[i + 1], mix = (u, w) => u + (w - u) * f;
  return { v: mix(a.v, b.v), kurs: a.kurs + norm180(b.kurs - a.kurs) * f,
    nastawy: Object.fromEntries(Object.entries(a.n).map(([k, u]) => [k, k.startsWith('sync_') ? (f < 0.5 ? u : b.n[k]) : mix(u, b.n[k] ?? u)])) };
}

// Stan po dt sekundach realnych od odczytu (kopia — odczyt zostaje nietknięty).
// dtPytania — sekundy od wysłania pytania o ten odczyt (skręt zmieniony później jeszcze się w nim nie znalazł).
export function przewidzStan(s, dtReal, dtPytania = dtReal) {
  const j0 = s?.jednostki?.[0], r = ruchJ(j0);
  if (!j0 || !r || !s.realny || !(dtReal > 0)) return s;
  const T = Math.min(MAKS_S, dtReal) * (r.tempo ?? 1);
  if (!(T > 0)) return s;
  const j = { ...j0 };
  let kurs = j.kurs, v = j.v, kc = j.kurs_cel, dx = 0, dy = 0;
  // całkowanie krokami ≤ 0,25 s świata (przy szybkim tempie najwyżej 400 kroków)
  const kroki = Math.min(400, Math.max(1, Math.ceil(T / 0.25))), dt = T / kroki;
  // Autopilot kręci okrętem suwakami skrętu (silniki manewrowe, w trymie): obrót z ich prędkością, do kursu na cel
  // i ani stopnia dalej. Bez autopilota kurs zadany prowadzi komputer steru.
  let auto = !!r.autopilot;
  // skręt zmieniony suwakiem na tym tablecie po odczycie (js/rdzen/orbity.js): od tej chwili nowy trym, ster ręczny
  const lok = skretLokalny(j.id, { ...r, autopilot: false }, dtReal, r.tempo ?? 1, dtPytania);   // j.ruch.trym zawiera manewrowe także pod autopilotem
  const prog = j.prognoza?.n?.length > 1 && (j.prognoza.silniki || !lok) ? j.prognoza : null;   // ręka na suwaku skrętu kończy kurs zadany
  // kordon grawitacyjny: w studni ciała prędkość najwyżej ślimacza, jak na serwerze — bez tego prędkość rosła między
  // odczytami i co odczyt spadała skokiem
  const k0 = r.kordon ? j.lot?.uklad_km : null, vK = vKordonu(r.kordon) / SKALA_KM;
  for (let i = 0; i < kroki; i++) {
    if (prog) {
      const p = zPrognozy(prog, (i + 1) * dt), kr = (p.kurs * Math.PI) / 180;
      kurs = p.kurs;
      if (prog.silniki) v = p.v;
      else v += Math.max(-r.a * dt, Math.min(r.a * dt, r.cel - v));
      dx += v * Math.sin(kr) * dt;
      dy += v * Math.cos(kr) * dt;
      continue;
    }
    const poZmianie = lok && i * dt >= lok.odS;
    if (poZmianie) { kc = null; auto = false; }
    if (kc != null && !r.blokada && !auto) {
      const d = norm180(kc - kurs), zw = (r.obrot / 60) * (d < 0 ? r.ml : r.mp) * dt;
      kurs = norm180(kurs + Math.max(-zw, Math.min(zw, d)));
      if (Math.abs(norm180(kc - kurs)) < 1e-6) { kurs = kc; kc = null; }
    }
    const studnia = k0 && wStudni(k0[0] + dx * SKALA_KM, k0[1] + dy * SKALA_KM, r.kordon), cel = studnia ? Math.min(r.cel, vK) : r.cel;
    if (studnia) v = Math.min(v, vK);
    v += Math.max(-r.a * dt, Math.min(r.a * dt, cel - v));
    const omega = (v > 0 ? (r.skret_roznicy ?? 0.1) * r.roznica * (r.obrot / 60) * Math.min(1, (2 * v) / Math.max(1e-12, r.v_maks)) : 0) + (poZmianie ? lok.trym : r.trym);
    const krok = omega * dt, doCelu = auto && kc != null ? norm180(kc - kurs) : null;
    if (doCelu != null && Math.abs(doCelu) < 1e-9) kurs = kc;   // na kursie — stoi
    else kurs = doCelu != null && Math.sign(krok) === Math.sign(doCelu) && Math.abs(krok) >= Math.abs(doCelu) ? kc : norm180(kurs + krok);
    const kr = (kurs * Math.PI) / 180;
    dx += v * Math.sin(kr) * dt;
    dy += v * Math.cos(kr) * dt;
  }
  j.kurs = Math.round(norm360(kurs) * 100) / 100;
  j.v = Math.max(0, v);
  if (prog) {
    const p = zPrognozy(prog, T).nastawy;
    j.nastawy = { ...j.nastawy, ...Object.fromEntries(Object.entries(p).filter(([k]) => k in (j.nastawy || {}))) };
  }
  if (!prog && j.kurs_cel != null && kc == null) j.kurs_cel = j.kurs;
  if (j.wzmocnienia) {
    j.wzmocnienia = Object.fromEntries(Object.entries(j.wzmocnienia).map(([k, w]) => [k, { ...w, za_s: Math.max(0, w.za_s - T) }])
      .filter(([, w]) => w.za_s > 0));
  }
  // inne jednostki i klucze: położenie względem okrętu (własny ruch odejmuje się)
  const przesun = (o) => {
    if (!(o.v > 0) && !dx && !dy) return o;
    const k = ((o.kurs || 0) * Math.PI) / 180, ov = o.v > 0 ? o.v : 0;
    return { ...o, x: o.x + ov * Math.sin(k) * T - dx, y: o.y + ov * Math.cos(k) * T - dy };
  };
  const wynik = { ...s, jednostki: [j, ...s.jednostki.slice(1).map(przesun)] };
  if (s.klucze) wynik.klucze = s.klucze.map((k) => (k.stan === 'w_locie' && k.x != null ? przesun(k) : k));
  // układ (L6): km względem okrętu
  if (s.uklad && (dx || dy)) {
    const ox = dx * SKALA_KM, oy = dy * SKALA_KM, rel = (q) => [q[0] - ox, q[1] - oy];
    const u = s.uklad;
    wynik.uklad = { ...u, tu: [u.tu[0] + ox, u.tu[1] + oy], slonce: { ...u.slonce, k: rel(u.slonce.k) },
      planety: u.planety.map((p) => ({ ...p, k: rel(p.k) })),
      autopilot: u.autopilot ? { ...u.autopilot, trasa: (u.autopilot.trasa || []).map((q, i) => (i === 0 ? q : rel(q))) } : u.autopilot };
    const tr = wynik.uklad.autopilot?.trasa;
    // odległość autopilota do celu (jak serwer: w linii prostej do końca trasy)
    if (j.autopilot && tr?.length > 1) j.autopilot = { ...j.autopilot, km: Math.round(Math.hypot(tr[tr.length - 1][0], tr[tr.length - 1][1])) };
  }
  return wynik;
}

// Stan do narysowania: przewidywanie, w które nowy odczyt serwera wchodzi łagodnie (kurs, prędkość) zamiast skokiem.
export function plynnyStan(s, dtReal, dtPytania = dtReal) {
  const p = przewidzStan(s, dtReal, dtPytania), j = p?.jednostki?.[0];
  if (!j || !s.realny) return p;
  const w = { ...p, _klatki: stanRuchomy(s) };   // ekrany rysowane co klatkę — bez własnych animacji (konsole.js ekranPlot)
  const kurs = lagodz(`pulpit|${j.id}|kurs`, s, j.kurs, { kat: true, maks: 25 });
  const v = lagodz(`pulpit|${j.id}|v`, s, j.v);
  if (Math.abs(norm180(kurs - j.kurs)) < 0.005 && Math.abs(v - j.v) < 1e-9) return w;
  return { ...w, jednostki: [{ ...j, kurs: Math.round(kurs * 100) / 100, v: Math.max(0, v) }, ...w.jednostki.slice(1)] };
}
