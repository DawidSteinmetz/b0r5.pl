'use strict';
// Postacie 3D wspólne dla wypraw i Desantu: płynny model z kreatora (kreator/plynny.js, siatki z js/rdzen/plynne.js) albo plansze 2D (POSTACIE),
// gdy przeglądarka nie ma WebGL 2. Wygląd osoby to p.wyglad z kreatora ({ caly } albo { gora, dol }, głowa); ubiór i plecak z wypraw (UBIOR, SPRZET)
// działają, gdy osoba ma rzeczy. Poza: o.model { poza, strzal, dol, stoi, pusteRece } albo samo o.poza z plansz. o.kat: kąt na ekranie (katEkranu).
globalThis.OSOBY3D = (() => {
  let PLYN = null, laduje = null;
  const katEkranu = (k) => Math.atan2((Math.cos(k) + Math.sin(k)) / 2, Math.cos(k) - Math.sin(k));      // kurs w świecie → kąt postaci na ekranie
  // Wczytuje płynny model raz na stronę; bez WebGL 2 zwraca null i zostają plansze.
  function start() {
    return laduje ||= (async () => { let m = null; try { m = await import(new URL('../../../kreator/plynny.js', location.href).href); if (!await m.start(() => {})) m = null; } catch { m = null; } PLYN = m; return m; })();
  }
  // Wygląd z kreatora: płynny bohater, gdy strój ma model, inaczej plansze. Strój tylko z modelem dostaje zastępczy, zanim powstanie siatka.
  const ZASTEPCZY = 'robocza_gora+robocza_dol';
  // Stroje rysowane dawniej w jednym kawałku mają w misji swój model. Plansze 2D zostają tylko tam, gdzie nie ma WebGL 2.
  // Oficer desantu (dowódcy w Sentinelu) to porucznik w pancerzu taktycznym, nie agent ISB w białym mundurze.
  const ELITARNE = ['elita_dowodca', 'elita_liniowy', 'elita_zwiadowca', 'elita_ciezki'];
  const MODEL_CALEGO = { szturmowiec: 'szturmowiec', ...Object.fromEntries(ELITARNE.map((n) => [n, n])), oficer: 'pancerz_porucznika', oficer_floty: 'mundur_bialy', zwiadowca: 'szturmowiec', cywil: 'kurtka_rdzawa', przemytnik_kamizelka: 'kurtka_rozpieta', przemytnik_kurtka: 'kurtka_bordowa' };
  const CALY_2D = Object.fromEntries(ELITARNE.map((n) => [n, 'szturmowiec']));
  const strojOsoby = (w) => { const n = w.caly ? MODEL_CALEGO[w.caly] || 'robocza' : ''; return n ? `${n}_gora+${n}_dol` : `${w.gora}+${w.dol}`; };
  const glowaOsoby = (w) => { const [glowa, wariant] = (w.glowa || 'glowa_brunet').split(':'); return { glowa, wariant: Number(wariant || 0), skora: POSTACIE.spis[glowa]?.skora ? w.skora || undefined : undefined }; };
  const modelGotowy = (w) => PLYN.umie(strojOsoby(w)) && PLYN.gotowy(strojOsoby(w)) && PLYN.glowaGotowa(glowaOsoby(w), strojOsoby(w));
  // Części ubioru do narysowania. Zanim wątek policzy siatki nowych, postać nosi to, co miała.
  function ubiorDo(p, stroj, u) { if (!globalThis.UBIOR) return null; if (PLYN.gotowy(UBIOR.strojDla(stroj, u), u)) p.ubiorOk = u; return p.ubiorOk || null; }
  // o.model: { poza, strzal (s od strzału), dol (czynność nóg), stoi, pusteRece } z modelu; bez tego pola poza z plansz. Bieg ma dłuższy krok niż marsz.
  function pozaModelu(st, o) {
    const m = o.model || { poza: o.poza }, marsz = (n) => { const bieg = n.startsWith('bieg'), d = o.faza - (st.faza ?? o.faza); st.faza = o.faza; st.krok = (st.krok || 0) + (Math.abs(d) < 3 ? d : 0) / (2 * Math.PI) / PLYN.KROK_S() * (bieg ? 0.5 : 0.82); return st.krok; };
    if (m.poza === 'ginie') return PLYN.ruchPozy(st, 'ginie', Math.min(3, o.t + 0.4), o.zegar);
    const w = { szybko: m.strzal !== undefined ? 0.16 : 0.3, pusteRece: m.pusteRece };
    if (m.dol) return PLYN.ruchPozy(st, m.poza, m.strzal ?? o.zegar, o.zegar, { ...w, dol: m.dol, czasDol: marsz(m.dol) });
    if (m.stoi) return PLYN.ruchPozy(st, m.poza, 0.27, o.zegar, w);      // skrada się i stoi: nieruchomo na ugiętych nogach
    return PLYN.ruchPozy(st, m.poza, m.strzal ?? (/^(chod|bieg|skrada|straz_chod)/.test(m.poza) ? marsz(m.poza) : o.t), o.zegar, w);
  }
  // Wysokość postaci w px: o.wzrost (Śledztwa mają własną skalę), inaczej WZROST_PX gospodarza (wyprawy, Desant).
  const wzrostPx = (o) => o.wzrost ?? (typeof WZROST_PX === 'number' ? WZROST_PX : 36);
  function rysOsobe(g, x, y, p, o) {
    const WZ = wzrostPx(o);
    const w = p.wyglad, c = glowaOsoby(w); let stroj = strojOsoby(w);
    if (PLYN && !PLYN.umie(stroj)) stroj = ZASTEPCZY;
    if (PLYN?.umie(stroj)) {                               // dopóki wątek liczy siatki, stoi sam cień
      const cien = () => { p.ruch ||= {}; p.widokGlowy ||= {}; g.fillStyle = 'rgba(8,10,8,.32)'; g.beginPath(); g.ellipse(x, y, WZ * 0.2, WZ * 0.076, 0, 0, 7); g.fill(); }; p.model ||= { od: performance.now() }; cien();
      const ubior = ubiorDo(p, stroj, globalThis.UBIOR?.wyglad(p) ?? null); if (p.rzeczy) stroj = UBIOR.strojDla(stroj, ubior); if (!PLYN.gotowy(stroj, ubior) || (!ubior?.glowa && !PLYN.glowaGotowa(c, stroj) && performance.now() - p.model.od < 8000)) return true;
      PLYN.rysuj(g, x, y, WZ, stroj, { ubior, gestosc: Math.min(8, g.getTransform().a * 1.6), ...c, z: o.bezStolka ? { ...pozaModelu(p.ruch, o), stolek: false } : pozaModelu(p.ruch, o), kat: o.kat, t: o.zegar, widokGlowy: p.widokGlowy, plecak: p.plecak3d ?? (p.rzeczy ? SPRZET.plecak(p) : 1), rolki: p.rolki ?? (p.rzeczy ? SPRZET.rolki(p) : '') }); return true;
    }
    stroj = CALY_2D[w.caly] || w.caly || (w.gora === 'szturmowiec' ? 'szturmowiec' : stroj); if (!POSTACIE.ma(stroj)) stroj = ZASTEPCZY; return POSTACIE.rysuj(g, x, y, WZ, stroj, { ...o, ...c });
  }
  // Tłum (Desant: do 75 osób naraz): każda osoba ma swój obrazek, odświeżany na zmianę w budżecie BUDZET ms na klatkę
  // (model 3D to ok. 2 ms). Najpierw ci bez obrazka, potem zmiana pozy albo kierunku, potem najdawniej odświeżeni. Gospodarz woła klatka() raz na klatkę.
  const BUDZET = 6, TW = 70, TH = 68, TX = 35, TY = 54; let nrKlatki = 0, wydano = 0, ile = 0, co = 3, koszt = 2;
  function klatka() { co = Math.max(3, Math.ceil(ile * koszt / BUDZET)); wydano = 0; ile = 0; nrKlatki++; }
  function rysujTlum(g, x, y, p, o) {
    ile++; const f = wzrostPx(o) / 36, a = Math.min(3, Math.max(0.5, g.getTransform().a)) * f, k = p.tlum ||= { cv: document.createElement('canvas'), nr: -1e9, a: 0, poza: '', kat: 0 }, poza = o.model?.poza || o.poza;
    const brak = k.nr < 0, zmiana = k.poza !== poza || Math.abs(Math.atan2(Math.sin(o.kat - k.kat), Math.cos(o.kat - k.kat))) > 0.35 || Math.abs(k.a - a) > 0.15 * a;
    if (brak || (wydano < BUDZET && (zmiana || nrKlatki - k.nr >= co + ((o.ziarno | 0) % co)))) {
      const t0 = performance.now(), cw = Math.ceil(TW * a), ch = Math.ceil(TH * a), c = k.cv.getContext('2d'); if (k.cv.width !== cw || k.cv.height !== ch) { k.cv.width = cw; k.cv.height = ch; }
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cw, ch); c.setTransform(a, 0, 0, a, TX * a, TY * a); const ok = rysOsobe(c, 0, 0, p, { ...o, wzrost: 36 }); const d = performance.now() - t0; wydano += d; koszt += (d - koszt) * 0.05; if (!ok) return false;
      Object.assign(k, { nr: nrKlatki, a, poza, kat: o.kat });
    }
    g.drawImage(k.cv, x - TX * f, y - TY * f, TW * f, TH * f); return true;
  }
  return { start, MODEL_CALEGO, ELITARNE, ubiorDo, rysuj: rysOsobe, rysujTlum, klatka, katEkranu, strojOsoby, glowaOsoby, modelGotowy, ZASTEPCZY, get plyn() { return PLYN; } };
})();
