// Wejście na statek kuriera i zejście: postać obchodzi kadłub, wchodzi od rufy po trapie do ładowni i dopiero tam otwiera się wnętrze.
// Zamknięcie wnętrza sprowadza ją z powrotem po trapie. Ruch gracza przerywa tylko dojście; na trapie postać idzie sama.
globalThis.POKLAD = (() => {
  const KROK = 4, ZA_TRAPEM = STATEK3D.STOPA - 0.4;       // m/s na trapie; tu kończy się zejście (układ statku)
  const s = { faza: '', droga: [], f: 0, b: 0, stoi: 0, czeka: 0, x: 0, y: 0, cel: null };      // faza: '' na zewnątrz, 'idzie', 'wchodzi', 'wewnatrz', 'schodzi'
  let K = null;                                            // { stan, zywy, prom, zapis } z misja.js
  const start = (k) => { K = k; };
  const wewnatrz = () => s.faza === 'wewnatrz', naTrapie = () => s.faza === 'wchodzi' || s.faza === 'schodzi', zajety = () => !!s.faza;
  const bezpiecznie = () => wewnatrz() || naTrapie() || STATEK3D.doKadluba(gracz.x, gracz.y) < 6;      // przy kadłubie zwierzęta nie atakują
  function ustaw() { [gracz.x, gracz.y] = STATEK3D.naSwiat(s.f, s.b); }
  function wejdz() {
    if (wewnatrz() && K.zywy()) { K.prom(); return; }      // siedzi w środku z zamkniętym oknem: otwiera statek
    if (s.faza || !K.zywy()) return; gracz.cel = null; K.stan.cel = null; K.stan.akcja = null;
    if (!STATEK3D.gotowy()) { s.faza = 'wewnatrz'; K.prom(); return; }      // sam obraz statku, bez trapu
    s.droga = STATEK3D.droga(gracz.x, gracz.y); s.faza = 'idzie'; s.stoi = 0; s.cel = null; s.x = gracz.x; s.y = gracz.y; if (!s.droga.length) s.droga = [STATEK3D.naSwiat(STATEK3D.STOPA, 0)];
  }
  function naPoklad() { if (MISJA.prowadze()) ESKORTA.naPoklad(); s.faza = 'wewnatrz'; s.f = STATEK3D.WNETRZE; s.b = 0; gracz.cel = null; if (STATEK3D.gotowy()) ustaw(); else [gracz.x, gracz.y] = STATEK3D.naSwiat(ZA_TRAPEM, 0); }
  function zejdz(potem) { if (!wewnatrz()) return; gracz.cel = null; s.potem = potem || null; if (!STATEK3D.gotowy()) { s.faza = ''; return; } s.f = STATEK3D.WNETRZE; s.b = 0; ustaw(); s.faza = 'schodzi'; s.czeka = 0; }
  function zeruj() { s.faza = ''; s.droga = []; s.cel = null; }
  function przerwij() { if (s.faza === 'idzie') { zeruj(); gracz.cel = null; } }
  const RUCH = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
  // Kamera bliżej statku: podejście 1,35×, trap i ładownia 1,9×. Płynnie, a zoom gracza zostaje (mnożnik, nie nadpisanie).
  let zb = 1;
  const przyblizenie = () => zb;
  function zblizaj(dt) {
    const cel = !K.zywy() ? 1 : wewnatrz() || naTrapie() ? 1.9 : s.faza === 'idzie' || STATEK3D.doKadluba(gracz.x, gracz.y) < 5 ? 1.35 : 1, nz = zb + (cel - zb) * Math.min(1, dt * 1.6);
    if (Math.abs(nz - zb) < 1e-4) return; widok.cel *= nz / zb; zb = nz;
  }
  function krok(dt) {
    zblizaj(dt); const st = K.stan; if (wewnatrz() && !st.panel && !st.orbita && K.zywy() && RUCH.some((k) => klawisze.has(k))) zejdz();      // ruch w środku: wyjście po trapie
    if (!s.faza || wewnatrz()) return; if (!K.zywy()) { if (s.faza === 'idzie') zeruj(); return; }
    if (s.faza === 'idzie') {
      if (RUCH.some((k) => klawisze.has(k)) || st.doskok || (gracz.cel && s.cel && gracz.cel !== s.cel)) { zeruj(); return; }      // gracz zmienił zdanie
      const c = s.droga[0], d = Math.hypot(c[0] - gracz.x, c[1] - gracz.y), ruszyl = Math.hypot(gracz.x - s.x, gracz.y - s.y); s.x = gracz.x; s.y = gracz.y;
      if (d < 0.5) { s.droga.shift(); s.stoi = 0; if (!s.droga.length) { const [f, b] = STATEK3D.naStatek(gracz.x, gracz.y); Object.assign(s, { faza: 'wchodzi', f, b }); gracz.cel = null; return; } }
      s.stoi = ruszyl < dt * 0.5 ? s.stoi + dt : 0; if (s.stoi > 0.6) { const e = Math.min(d, KROK * dt) / (d || 1); gracz.x += (c[0] - gracz.x) * e; gracz.y += (c[1] - gracz.y) * e; gracz.krok += KROK * dt * 2.2; gracz.ruszyl = true; }      // coś stoi na drodze: przeciska się obok
      gracz.cel = s.cel = s.droga[0]; return;
    }
    if (st.akcja && !st.akcja.ruch) return;                // opatrunek kończy się przed zejściem
    const wej = s.faza === 'wchodzi', d = KROK * dt; if (!wej && s.f >= STATEK3D.WNETRZE && MISJA.prowadze() && !ESKORTA.wyszli() && (s.czeka += dt) < 12) { ustaw(); st.kat = STATEK3D.kurs(ladownik.x, ladownik.y) + Math.PI; return; }      // najpierw wychodzi eskorta, dowódca ostatni
    s.f += (wej ? d : -d) / STATEK3D.SKALA; s.b *= Math.max(0, 1 - dt * 5); ustaw(); gracz.krok += d * 2.2; gracz.ruszyl = true;
    const q = STATEK3D.kurs(ladownik.x, ladownik.y) + (wej ? 0 : Math.PI); st.kat = q;
    if (wej && s.f >= STATEK3D.WNETRZE) { s.faza = 'wewnatrz'; s.f = STATEK3D.WNETRZE; ustaw(); K.prom(); } else if (!wej && s.f <= ZA_TRAPEM) { zeruj(); gracz.cel = s.potem; s.potem = null; }      // zszedł: idzie tam, gdzie gracz kliknął
  }
  const wys = () => (naTrapie() || (wewnatrz() && STATEK3D.gotowy()) ? STATEK3D.hTrapu(s.f) : null);      // wysokość stóp albo null: na ziemi
  // Szyk eskorty, gdy oficer schodzi: warta przy stopie trapu.
  const warta = (i) => (s.faza === 'schodzi' ? STATEK3D.naSwiat(...[[-18.6, -2.6], [-18.6, 2.6], [-21, 0]][i % 3]) : null);
  // Czy eskorta ma wchodzić za oficerem albo siedzieć w środku.
  const zaMna = () => wewnatrz() || (s.faza === 'wchodzi' && s.f > -11.5);
  return { s, zaMna, start, wejdz, naPoklad, zejdz, zeruj, przerwij, krok, wys, warta, wewnatrz, naTrapie, zajety, bezpiecznie, przyblizenie };
})();
