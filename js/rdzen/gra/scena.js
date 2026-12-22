'use strict';
// Wspólne rysowanie na scenie (Desant, Misje solo i wyprawy, Śledztwa): czcionki, kolory, pierścień pod postacią, cel, trasa, podpis,
// dymek, podziałka i popiersie na pulpicie. Zwykły skrypt: globalThis.GRA_SCENA. Rzut wszędzie ten sam: izometria 2:1.
globalThis.GRA_SCENA = (() => {
  const TLO = '#05070a', KROJ = '"Segoe UI", "Noto Sans", system-ui, sans-serif';
  const KOL = { swoj: '111,230,244', cel: '247,183,51', wrog: '255,92,64', dobry: '143,227,155', napis: '#b9f3fa', zloty: '#f7b733', zly: '#ffa08c' };
  const czcionka = (px, waga = 600) => `${waga} ${px}px ${KROJ}`;
  const kolor = (k, a = 1) => `rgba(${KOL[k] || k},${a})`;
  function pierscien(g, x, y, r, rodzaj = 'swoj', a = 0.8, grub = 2) { g.save(); g.strokeStyle = kolor(rodzaj, a); g.lineWidth = grub; g.beginPath(); g.ellipse(x, y, r, r / 2, 0, 0, 7); g.stroke(); g.restore(); }
  // Miejsce, do którego idzie postać: elipsa rozchodząca się co 0,9 s.
  function cel(g, x, y, r, teraz) { const f = (teraz / 900) % 1; pierscien(g, x, y, r * (0.35 + f), 'cel', 0.9 * (1 - f)); pierscien(g, x, y, r * 0.35, 'cel', 0.75, 1.5); }
  function trasa(g, pkt, skala = 1) { if (pkt.length < 2) return; g.save(); g.setLineDash([6 * skala, 5 * skala]); g.lineDashOffset = -performance.now() / 60; g.strokeStyle = 'rgba(255,214,120,.8)'; g.lineWidth = 1.5 * skala; g.beginPath(); pkt.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.restore(); }
  // Napis z ciemną obwódką: czytelny na każdym tle.
  function podpis(g, t, x, y, { kol = KOL.napis, px = 13, wyr = 'center', waga = 600 } = {}) { g.save(); g.font = czcionka(px, waga); g.textAlign = wyr; g.lineJoin = 'round'; g.lineWidth = Math.max(3, px / 4); g.strokeStyle = 'rgba(3,8,11,.85)'; g.strokeText(t, x, y); g.fillStyle = kol; g.fillText(t, x, y); g.restore(); }
  // Dymek z wypowiedzią: (x, y) to środek dolnej krawędzi; długi tekst łamie się na szerokość maks.
  function dymek(g, t, x, y, { px = 13, maks = 260, kol = '#eafcff', a = 1 } = {}) {
    g.save(); g.globalAlpha *= a; g.font = czcionka(px, 400); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const wiersze = ['']; for (const s of String(t).split(' ')) { const p = wiersze[wiersze.length - 1], n = p ? `${p} ${s}` : s; if (p && g.measureText(n).width > maks) wiersze.push(s); else wiersze[wiersze.length - 1] = n; }
    const w = Math.max(...wiersze.map((q) => g.measureText(q).width)) + px * 1.6, lh = px * 1.4, h = wiersze.length * lh + px * 0.8, sk = g.getTransform(), szer = g.canvas.width / sk.a; if (!sk.e && x > 0 && x < szer && w + 12 < szer) x = Math.max(w / 2 + 6, Math.min(szer - w / 2 - 6, x)); const x0 = x - w / 2, y0 = y - h; g.beginPath(); g.roundRect(x0, y0, w, h, px * 0.5); g.fillStyle = 'rgba(3,16,21,.9)'; g.fill(); g.strokeStyle = '#2f7f90'; g.lineWidth = Math.max(1, px / 10); g.stroke();
    g.fillStyle = kol; wiersze.forEach((q, i) => g.fillText(q, x, y0 + px * 0.4 + lh * (i + 0.76))); g.restore(); return h;
  }
  function podzialka(g, xPrawy, y, dl, napis, skala = 1) { g.save(); g.lineWidth = 1.5 * skala; g.strokeStyle = 'rgba(185,243,250,.85)'; const x = xPrawy - dl, h = 5 * skala; g.beginPath(); g.moveTo(x, y - h); g.lineTo(x, y); g.lineTo(x + dl, y); g.lineTo(x + dl, y - h); g.stroke(); podpis(g, napis, xPrawy, y - 9 * skala, { px: 12 * skala, wyr: 'right' }); g.restore(); }
  // Mgła na brzegu kadru, ta sama na planecie i w budynku.
  function mgla(g, w, h, sila = 0.55) { const r = Math.hypot(w, h) / 2, m = g.createRadialGradient(w / 2, h / 2, r * 0.55, w / 2, h / 2, r); m.addColorStop(0, 'rgba(5,7,10,0)'); m.addColorStop(1, `rgba(5,7,10,${sila})`); g.fillStyle = m; g.fillRect(0, 0, w, h); }
  // Ziarno materiału (beton, blacha, wykładzina): powtarzalny kafel, który nadaje płaskim wypełnieniom fakturę jak na planecie.
  const ziarna = new Map();
  function ziarno(g, rodzaj = 'beton') {
    let k = ziarna.get(rodzaj); if (!k) { k = document.createElement('canvas'); k.width = k.height = 128; const c = k.getContext('2d'); let s = 7 + rodzaj.length * 131; const los = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 2600; i++) { const j = los() > 0.5; c.fillStyle = j ? `rgba(255,255,255,${0.035 + los() * 0.05})` : `rgba(0,0,0,${0.06 + los() * 0.1})`; const w = rodzaj === 'blacha' ? 3 + los() * 12 : 1 + los() * 1.6; c.fillRect(los() * 128, los() * 128, w, rodzaj === 'blacha' ? 1 : w); }
      for (let i = 0; i < 9; i++) { const x = los() * 128, y = los() * 128, r = 8 + los() * 22, p = c.createRadialGradient(x, y, 0, x, y, r); p.addColorStop(0, 'rgba(0,0,0,.10)'); p.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = p; c.fillRect(x - r, y - r, 2 * r, 2 * r); } ziarna.set(rodzaj, k); }
    return g.createPattern(k, 'repeat');
  }
  // Popiersie na pulpicie z tego samego modelu co postać na scenie. Zwraca false, dopóki siatki się liczą.
  function popiersie(c, w, ubior = null) {
    const O = globalThis.OSOBY3D, P = O?.plyn, stroj0 = O?.strojOsoby(w), g = c.getContext('2d'), s = c.width / 170;
    if (!P || !P.umie(stroj0) || !O.modelGotowy(w)) { if (!c._rys && w.glowa) { g.clearRect(0, 0, c.width, c.height); c._rys = !!globalThis.POSTACIE?.rysujGlowe(g, c.width / 2, c.height * 0.56, c.width * 0.4, w.glowa.split(':')[0], { kat: Math.PI * 0.6 }); } return false; }      // do czasu policzenia siatek: malowana głowa
    const stroj = globalThis.UBIOR && ubior ? globalThis.UBIOR.strojDla(stroj0, ubior) : stroj0; if (!P.gotowy(stroj, ubior)) return false; g.clearRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high';
    P.rysuj(g, c.width / 2, c.height / 2 + 478 * s, 560 * s, stroj, { ubior, ...O.glowaOsoby(w), z: P.ruchPozy({}, 'stoi', 0, 0), kat: Math.PI * 0.6, t: 1 }); return true;
  }
  return { TLO, KOL, KROJ, czcionka, kolor, pierscien, cel, trasa, podpis, dymek, podzialka, mgla, ziarno, popiersie };
})();
