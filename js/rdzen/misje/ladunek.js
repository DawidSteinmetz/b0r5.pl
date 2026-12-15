'use strict';
// Ładunek u eskorty (premium, narzedzia/misje/PROJEKT.md 20): oficer oddaje szturmowcom to, co sam niesie, i odbiera, kiedy chce.
// Osoba z załogi ma to samo co postać: plecak (kryształy, skóry, płyty) i rzeczy. Serwer: zdarzenia „przekaz” i „odbierz” w api/wyprawy.php.
globalThis.LADUNEK = (() => {
  const TORBA = ['skoraD', 'skoraR', 'plyty', 'medpakiety'], BLISKO = 14, stan = () => GOSPODARZ.magazyn();
  function nosi(z) {                                       // ładunek jednej osoby; z.karta daje jej udźwig
    if (z.nosi) return z.nosi; const t = z.plecak || {}; z.nosi = { cechy: z.karta.cechy, krysztaly: [...(t.krysztaly || [])], rzeczy: (z.rzeczy || []).map((q) => ({ ...q })) }; for (const k of TORBA) z.nosi[k] = t[k] || 0; return z.nosi;
  }
  // Kto może teraz wziąć albo oddać: szturmowcy, którzy stoją obok. Na statku także ci, którzy go pilnują.
  const obecni = () => (GOSPODARZ.wBazie() ? stan().zaloga.filter(ESKORTA.szturmowiec) : ESKORTA.ludzie.filter((q) => !(q.pada > 0) && Math.hypot(q.x - GOSPODARZ.gdzie()[0], q.y - GOSPODARZ.gdzie()[1]) < BLISKO).map((q) => q.zrodlo));
  const mam = () => stan().zaloga.some(ESKORTA.szturmowiec);
  const torbaPusta = (p) => !p.krysztaly.length && !p.skoraD && !p.skoraR && !p.plyty;
  const pusty = (p) => torbaPusta(p) && !p.medpakiety && !p.rzeczy.length;
  const wolne = (p) => SPRZET.udzwig(p) - SPRZET.waga(p) + 0.01;
  const odswiez = (z) => { const p = nosi(z); for (const q of ESKORTA.ludzie) if (q.zrodlo === z) { q.p.plecak3d = rozmiar(z); q.p.rolki = SPRZET.rolki(p); } return p; };
  const rozmiar = (z) => (z && SPRZET.waga(nosi(z)) > 6 ? 3 : 2);      // szturmowiec ma własny plecak polowy; z ładunkiem większy
  function oddaj() {                                       // cała torba, po kolei temu, kto ma jeszcze miejsce. Zwraca, ile sztuk poszło
    const p = stan().postac; let ile = 0; const { krysztal, skoraD, skoraR, plyty } = SPRZET.WAGI, W = { skoraD, skoraR, plyty };
    for (const z of obecni()) {
      if (torbaPusta(p)) break; const c = nosi(z); let w = wolne(c), n = 0;      // ta sama kolejność co na serwerze
      while (p.krysztaly.length && w >= krysztal) { c.krysztaly.push(p.krysztaly.shift()); w -= krysztal; n++; }
      for (const k of ['skoraD', 'skoraR', 'plyty']) while (p[k] > 0 && w >= W[k]) { p[k]--; c[k]++; w -= W[k]; n++; }
      if (n) { ile += n; GOSPODARZ.zdarzenie('przekaz', { k: z.id || 0, r: 0, x: GOSPODARZ.gdzie()[0], y: GOSPODARZ.gdzie()[1] }); odswiez(z); }
    }
    return ile;
  }
  // Same łupy (skóry i płyty, bez kryształów), np. gdy oskórowane zwierzę, a nie masz plecaka. Zwraca, ile sztuk poszło.
  function lupy() {
    const p = stan().postac, W = { skoraD: SPRZET.WAGI.skoraD, skoraR: SPRZET.WAGI.skoraR, plyty: SPRZET.WAGI.plyty }; let ile = 0;
    for (const z of obecni()) { const c = nosi(z); let w = wolne(c), n = 0; for (const k of Object.keys(W)) while (p[k] > 0 && w >= W[k]) { p[k]--; c[k]++; w -= W[k]; n++; } if (n) { ile += n; GOSPODARZ.zdarzenie('przekaz', { k: z.id || 0, r: 0, l: 1, x: GOSPODARZ.gdzie()[0], y: GOSPODARZ.gdzie()[1] }); odswiez(z); } }
    return ile;
  }
  function odbierz() {
    const p = stan().postac; let ile = 0;
    for (const z of obecni()) { const c = nosi(z); if (torbaPusta(c) && !c.medpakiety) continue; ile += c.krysztaly.length; p.krysztaly.push(...c.krysztaly.splice(0)); for (const k of TORBA) { ile += c[k]; p[k] += c[k]; c[k] = 0; } GOSPODARZ.zdarzenie('odbierz', { k: z.id || 0, r: 0, x: GOSPODARZ.gdzie()[0], y: GOSPODARZ.gdzie()[1] }); odswiez(z); }
    return ile;
  }
  function rzecz(r) {                                      // moja rzecz → pierwszy, który ją uniesie
    const p = stan().postac, i = p.rzeczy.findIndex((q) => q.r === r), q = p.rzeczy[i], z = q && obecni().find((w) => wolne(nosi(w)) >= SPRZET.wagaRzeczy(q)); if (!z) return false;
    UBIOR.zdejmijZ(p, q); p.rzeczy.splice(i, 1); nosi(z).rzeczy.push(q); GOSPODARZ.zdarzenie('przekaz', { k: z.id || 0, r, x: GOSPODARZ.gdzie()[0], y: GOSPODARZ.gdzie()[1] }); odswiez(z); return true;
  }
  function wez(r) {
    const p = stan().postac, z = obecni().find((w) => nosi(w).rzeczy.some((q) => q.r === r)); if (!z) return false; const l = nosi(z).rzeczy, i = l.findIndex((q) => q.r === r); if (!SPRZET.zmiesci(p, l[i])) return false;
    p.rzeczy.push(...l.splice(i, 1)); GOSPODARZ.zdarzenie('odbierz', { k: z.id || 0, r, x: GOSPODARZ.gdzie()[0], y: GOSPODARZ.gdzie()[1] }); odswiez(z); return true;
  }
  return { nosi, obecni, mam, torbaPusta, pusty, rozmiar, oddaj, lupy, odbierz, rzecz, wez };
})();
