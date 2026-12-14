'use strict';
// Zapis wyprawy na serwerze (api/wyprawy.php). Przeglądarka nie wysyła stanu ekwipunku, tylko numerowane zdarzenia po kolei: po błędzie
// łącza idą jeszcze raz, a serwer pomija te, które już przyjął. Pozycja i rany idą co 20 s. W demo (?misja=1) nic stąd nie wychodzi.
globalThis.ZAPIS = (() => {
  const CO_S = 20, ZARAZ_MS = 1200, API = new URL('../../../api/', location.href).href;
  const s = { id: 0, postac: 0, zeton: '', w: 0, nr: 0, kolejka: [], energie: new Map(), leci: false, pelny: false, stop: false, blad: 0, termin: 0, ost: '' };
  async function pytaj(akcja, dane, zostan) {
    let o; try { o = await fetch(`${API}?a=${akcja}`, { method: 'POST', credentials: 'same-origin', keepalive: !!zostan, headers: { 'Content-Type': 'application/json', 'X-Datapad': '1', 'X-Swiat': 'gra' }, body: JSON.stringify(dane) }); } catch { throw Object.assign(new Error('Brak połączenia z serwerem.'), { kod: 0 }); }
    const d = await o.json().catch(() => null); if (!o.ok || !d) throw Object.assign(new Error(d?.blad || `Serwer nie odpowiada (HTTP ${o.status}).`), { kod: o.status, ponow: d?.ponow_za }); return d;
  }
  const wlaczony = () => !!s.postac && !s.stop;
  const zaraz = (ms) => { if (!s.leci) { clearTimeout(s.termin); s.termin = setTimeout(wyslij, ms); } };
  function energieDoKolejki() { if (!s.energie.size) return; s.kolejka.push([++s.nr, 'energia', { e: [...s.energie.values()].map((m) => [m.r, Math.round(m.e * 1000) / 1000]) }]); s.energie.clear(); }
  function energia(m) { if (wlaczony()) s.energie.set(m.r, m); }
  function zdarzenie(typ, dane = {}) { if (!wlaczony()) return; energieDoKolejki(); s.kolejka.push([++s.nr, typ, dane]); zaraz(ZARAZ_MS); }
  const cialo = () => ({ postac: s.postac, zeton: s.zeton, w: s.w, x: LOT.l.wl ? LOT.l.dom[0] : gracz.x, y: LOT.l.wl ? LOT.l.dom[1] : gracz.y, rany: MISJA.stan.postac?.rany || 0, pelny: s.pelny ? 1 : 0, ...(MISJA.stan.orbita ? { orb: 1 } : {}), zdarzenia: s.kolejka.slice(0, 100) });
  const odcisk = () => `${Math.round(gracz.x / 3)},${Math.round(gracz.y / 3)},${MISJA.stan.postac?.rany}`;
  async function wyslij() {
    if (!wlaczony() || s.leci) return; s.leci = true; let za = CO_S * 1000;
    try {
      const o = odcisk(), d = await pytaj('wyprawa_zapis', cialo()); s.ost = o; s.kolejka = s.kolejka.filter((z) => z[0] > d.ostatnie); if (s.blad) { s.blad = 0; MISJA.zapis('Łącze wróciło, wszystko zapisane.', 'dobre'); }
      if (d.odrzucone) { s.pelny = true; console.warn('Serwer pominął zdarzenia:', d.odrzucone); }
      const czysto = !s.kolejka.length && !s.energie.size;      // w drodze nic nie zostało, więc stan z serwera jest najnowszy
      if (d.miejsce && czysto && !LOT.l.wl) MISJA.przenies(...d.miejsce);
      if (d.postac && czysto) { MISJA.przyjmijPostac(d.postac); if (s.pelny) { s.pelny = false; MISJA.zapis('Ktoś był szybszy. Ekwipunek wczytany z serwera.', 'zle'); } }
      if (d.swiat && czysto && !LOT.l.wl) { s.w = d.swiat.w; MISJA.przyjmijSwiat(d.swiat); }
      if (s.kolejka.length || s.pelny) za = ZARAZ_MS;
    } catch (e) {
      if ([401, 403, 404, 409, 503].includes(e.kod)) { s.stop = true; MISJA.plansza('Zapis przerwany', `<p>${e.message}</p>`, '<button type="button" data-a="odNowa">Wczytaj od nowa</button>'); }
      else { if (!s.blad++) MISJA.zapis('Brak łącza. Zapis czeka, graj dalej.', 'zle'); za = (Number(e.ponow) || Math.min(60, 4 * s.blad)) * 1000; }
    }
    s.leci = false; s.termin = setTimeout(() => { if (s.kolejka.length || s.energie.size || s.pelny || odcisk() !== s.ost) { energieDoKolejki(); wyslij(); } else zaraz(CO_S * 1000); }, za);
  }
  async function oproznij() { for (let i = 0; i < 20 && wlaczony() && (s.kolejka.length || s.leci); i++) { if (!s.leci) await wyslij(); else await new Promise((ok) => setTimeout(ok, 150)); if (s.blad) throw new Error('Nie udało się zapisać. Sprawdź łącze i spróbuj ponownie.'); } }
  function przyjmij(d) {                                   // odpowiedź na wejście albo przejęcie kompana: od teraz zapisuje ta karta
    clearTimeout(s.termin); Object.assign(s, { postac: d.postac?.id || 0, zeton: d.zeton || '', w: d.swiat.w, nr: d.ostatnie || 0, kolejka: [], pelny: false, stop: false, blad: 0 }); s.energie.clear(); if (s.postac) zaraz(CO_S * 1000);
  }
  async function wejscie(id) { s.id = id; return pytaj('wyprawa_wejscie', { id }); }
  addEventListener('pagehide', () => { if (wlaczony()) { energieDoKolejki(); if (s.kolejka.length || odcisk() !== s.ost) pytaj('wyprawa_zapis', cialo(), true).catch(() => {}); } });
  return { s, pytaj, zdarzenie, energia, oproznij, przyjmij, wejscie };
})();
