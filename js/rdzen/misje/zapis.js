'use strict';
// Zapis wyprawy na serwerze (api/wyprawy.php). Przeglądarka nie wysyła stanu ekwipunku, tylko numerowane zdarzenia po kolei: po błędzie
// łącza idą jeszcze raz, a serwer pomija te, które już przyjął. Pozycja i rany idą co 20 s. W demo (?misja=1) nic stąd nie wychodzi.
globalThis.ZAPIS = (() => {
  const CO_S = 20, BLISKO_S = 4, ZARAZ_MS = 1200, API = new URL('../../../api/', location.href).href;
  const s = { probki: [], ostWys: 0, id: 0, postac: 0, zeton: '', w: 0, nr: 0, kolejka: [], energie: new Map(), leci: false, pelny: false, stop: false, blad: 0, termin: 0, ost: '' };
  async function pytaj(akcja, dane, zostan) {
    let o; try { o = await fetch(`${API}?a=${akcja}`, { method: 'POST', credentials: 'same-origin', keepalive: !!zostan, headers: { 'Content-Type': 'application/json', 'X-Datapad': '1', 'X-Swiat': 'gra' }, body: JSON.stringify(dane) }); } catch { throw Object.assign(new Error('Brak łączności ze statkiem kuriera.'), { kod: 0 }); }
    const d = await o.json().catch(() => null); if (!o.ok || !d) throw Object.assign(new Error(d?.blad || `Serwer nie odpowiada (HTTP ${o.status}).`), { kod: o.status, ponow: d?.ponow_za }); return d;
  }
  const wlaczony = () => !!s.postac && !s.stop;
  // Ścieżka ruchu: próbka co 250 ms, przy zapisie idzie jako [ile ms temu, x, y]. Inni gracze odtwarzają ją z opóźnieniem, więc widzą ruch płynnie.
  // Przy prowadzeniu eskorty próbka ma też jej miejsca. Gdy ruszam, a ktoś jest blisko, zapis idzie od razu (najwyżej co 2 s), żeby inni szybko dostali drogę.
  setInterval(() => {
    if (!wlaczony() || LOT.l.wl || MISJA.stan.orbita) return; const o = s.probki.at(-1), t = performance.now(), e = MISJA.eskortaProbka(), je = JSON.stringify(e);
    const stoi = o && Math.abs(o[1] - gracz.x) < 0.05 && Math.abs(o[2] - gracz.y) < 0.05 && o[4] === je; if (stoi && t - o[0] < 1000) return;
    s.probki.push([t, gracz.x, gracz.y, e, je]); if (s.probki.length > 120) s.probki.shift();
    if (!stoi && !s.leci && t - s.ostWys > 2000 && MISJA.graczBlisko()) { clearTimeout(s.termin); wyslij(); }
  }, 250);
  const slad = (t) => s.probki.map(([a, x, y, e]) => [Math.round(t - a), Math.round(x * 100) / 100, Math.round(y * 100) / 100, ...(e ? [e] : [])]);
  const coIle = () => (MISJA.graczBlisko() ? BLISKO_S : CO_S) * 1000;      // ktoś z innych graczy w pobliżu: zapis częściej, żeby widzieć się nawzajem
  const zaraz = (ms) => { if (!s.leci) { clearTimeout(s.termin); s.termin = setTimeout(wyslij, ms); } };
  function energieDoKolejki() { if (!s.energie.size) return; s.kolejka.push([++s.nr, 'energia', { e: [...s.energie.values()].map((m) => [m.r, Math.round(m.e * 1000) / 1000]) }]); s.energie.clear(); }
  function energia(m) { if (wlaczony()) s.energie.set(m.r, m); }
  function zdarzenie(typ, dane = {}) { if (!wlaczony()) return; energieDoKolejki(); s.kolejka.push([++s.nr, typ, dane]); zaraz(ZARAZ_MS); }
  const cialo = () => ({ postac: s.postac, zeton: s.zeton, w: s.w, x: LOT.l.wl ? LOT.l.dom[0] : gracz.x, y: LOT.l.wl ? LOT.l.dom[1] : gracz.y, rany: MISJA.stan.postac?.rany || 0, pelny: s.pelny ? 1 : 0, ...(MISJA.stan.orbita ? { orb: 1 } : {}), zdarzenia: s.kolejka.slice(0, 100), slad: slad(performance.now()), ...(s.dane ? { dane: s.dane } : {}) });
  const odcisk = () => `${Math.round(gracz.x / 3)},${Math.round(gracz.y / 3)},${MISJA.stan.postac?.rany}`;
  async function wyslij() {
    if (!wlaczony() || s.leci) return; s.leci = true; let za = coIle();
    try {
      const o = odcisk(), wyslane = s.ostWys = performance.now(), dane = s.dane, d = await pytaj('wyprawa_zapis', cialo()); if (dane && s.dane === dane) { s.dane = null; MISJA.daneWyslane(d.dane_ok); } if (d.dane) MISJA.przyjmijDane(d.dane); s.ost = o; s.probki = s.probki.filter((p) => p[0] > wyslane - 1); if (d.gracze) MISJA.przyjmijGraczy(d.gracze); s.kolejka = s.kolejka.filter((z) => z[0] > d.ostatnie); if (s.blad) { s.blad = 0; MISJA.zapis('Łącze wróciło, wszystko zapisane.', 'dobre'); }
      if (d.odrzucone) { s.pelny = true; console.warn('Serwer pominął zdarzenia:', d.odrzucone); }
      const czysto = !s.kolejka.length && !s.energie.size;      // w drodze nic nie zostało, więc stan z serwera jest najnowszy
      if (d.miejsce && czysto && !LOT.l.wl) MISJA.przenies(...d.miejsce);
      if (d.postac && czysto) { MISJA.przyjmijPostac(d.postac); if (s.pelny) { s.pelny = false; MISJA.zapis('Ktoś był szybszy. Ekwipunek sprawdzony na nowo.', 'zle'); } }
      if (d.swiat && czysto && !LOT.l.wl) { s.w = d.swiat.w; MISJA.przyjmijSwiat(d.swiat); }
      if (s.kolejka.length || s.pelny) za = ZARAZ_MS;
    } catch (e) {
      if ([401, 403, 404, 409, 503].includes(e.kod)) { s.stop = true; MISJA.plansza('Zapis przerwany', `<p>${e.message}</p>`, '<button type="button" data-a="odNowa">Wczytaj od nowa</button>'); }
      else { if (!s.blad++) MISJA.zapis('Brak łącza. Zapis czeka, graj dalej.', 'zle'); za = (Number(e.ponow) || Math.min(60, 4 * s.blad)) * 1000; }
    }
    s.leci = false; s.termin = setTimeout(() => { if (s.kolejka.length || s.energie.size || s.pelny || odcisk() !== s.ost) { energieDoKolejki(); wyslij(); } else zaraz(coIle()); }, za);
  }
  async function oproznij() { for (let i = 0; i < 20 && wlaczony() && (s.kolejka.length || s.leci); i++) { if (!s.leci) await wyslij(); else await new Promise((ok) => setTimeout(ok, 150)); if (s.blad) throw new Error('Nie udało się zapisać. Sprawdź łącze i spróbuj ponownie.'); } }
  function przyjmij(d) {                                   // odpowiedź na wejście albo przejęcie kompana: od teraz zapisuje ta karta
    clearTimeout(s.termin); Object.assign(s, { postac: d.postac?.id || 0, zeton: d.zeton || '', w: d.swiat.w, nr: d.ostatnie || 0, kolejka: [], pelny: false, stop: false, blad: 0 }); s.energie.clear(); if (s.postac) zaraz(CO_S * 1000);
  }
  async function wejscie(id) { s.id = id; return pytaj('wyprawa_wejscie', { id }); }
  addEventListener('pagehide', () => { if (wlaczony()) { energieDoKolejki(); if (s.kolejka.length || odcisk() !== s.ost) pytaj('wyprawa_zapis', cialo(), true).catch(() => {}); } });
  function wyslijDane(p) { if (!wlaczony()) return false; s.dane = p; zaraz(ZARAZ_MS); return true; }      // paczka danych mapy dla innego gracza (moduł przesyłu danych)
  return { s, pytaj, zdarzenie, energia, oproznij, przyjmij, wejscie, wyslijDane };
})();
