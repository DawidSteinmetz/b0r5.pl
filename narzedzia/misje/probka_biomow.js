// Próba barw terenu: przenosi postać na granicę dwóch biomów (do oglądania przejść). W konsoli: await probkaBiomow('laka', 'skaly').
window.probkaBiomow = async (a, b, los = 0) => {
  const ram = () => new Promise((r) => { let z = 0; const k = () => { if (!z) { z = 1; r(); } }; requestAnimationFrame(k); setTimeout(k, 200); }), co = (x, y) => biom(wysokosc(x, y), wilgotnosc(x, y), x, y);
  if (MISJA.stan.orbita) { MISJA.zejdz(ladownik.x, ladownik.y); let n = 0; while (LOT.l.wl && n++ < 900) await ram(); }
  if (MISJA.stan.panel) MISJA.AKCJE.zamknij(); let w = null;
  for (let i = los; i < 400000 && !w; i++) { const x = (hash(S + 5, i, 1) / 4294967296 - 0.5) * OBW_M, y = (hash(S + 5, i, 2) / 4294967296 - 0.5) * OBW_M * 0.35; if (co(x, y) !== a) continue; for (const k of [0, 1, 2, 3, 4, 5]) { let d = 0; for (const r of [15, 60, 250, 1000, 4000]) if (!d && co(x + Math.cos(k) * r, y + Math.sin(k) * r) === b) d = r; if (d) { let p = 0, q = d; for (let t = 0; t < 14; t++) { const s = (p + q) / 2; if (co(x + Math.cos(k) * s, y + Math.sin(k) * s) === a) p = s; else q = s; } w = [x + Math.cos(k) * p, y + Math.sin(k) * p]; break; } } }
  if (!w) return 'brak granicy'; MISJA.przenies(...w); zegar.przes += ((0.45 - fazaDnia(w[0]) + 1) % 1) * (zegar.cykl ? zegar.cykl.doba_h * 3600 : P.doba * 60); for (let i = 0; i < 90; i++) await ram(); return JSON.stringify([w.map(Math.round), wysokosc(...w), udzialyBiomow(wysokosc(...w), wilgotnosc(...w), ...w).map((v) => +v.toFixed(2)), P.rodzaj, P.pelna]);
};
