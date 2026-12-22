// Powierzchnie gwiazd są buforowane w rozdzielczości zależnej od zoomu.
const tekstury = new Map();

const BARWY = {
  O: [150, 178, 255], B: [175, 198, 255], A: [211, 224, 255],
  F: [255, 246, 221], G: [255, 201, 105], K: [255, 151, 66],
  M: [255, 95, 48], WD: [208, 225, 255], RG: [255, 106, 52]
};
function szumSiatki(rozmiar, ziarno) {
  const dane = new Float32Array(rozmiar * rozmiar);
  let stan = ziarno >>> 0;
  for (let i = 0; i < dane.length; i++) {
    stan = (Math.imul(stan, 1664525) + 1013904223) >>> 0;
    dane[i] = stan / 4294967296;
  }
  return (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    let u = x - ix, v = y - iy;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const a = ((iy % rozmiar + rozmiar) % rozmiar) * rozmiar;
    const b = (((iy + 1) % rozmiar + rozmiar) % rozmiar) * rozmiar;
    const l = (ix % rozmiar + rozmiar) % rozmiar, r = (l + 1) % rozmiar;
    return (dane[a + l] * (1 - u) + dane[a + r] * u) * (1 - v)
      + (dane[b + l] * (1 - u) + dane[b + r] * u) * v;
  };
}
function ziarnoGwiazdy(id) {
  let h = 2166136261;
  for (const znak of String(id)) h = Math.imul(h ^ znak.charCodeAt(0), 16777619);
  return h >>> 0;
}
function pobierzBufor(bufor, klucz) {
  const obraz = bufor.get(klucz);
  if (obraz) { bufor.delete(klucz); bufor.set(klucz, obraz); }
  return obraz;
}
function zapiszBufor(bufor, klucz, obraz, limit) {
  while (bufor.size >= limit) bufor.delete(bufor.keys().next().value);
  bufor.set(klucz, obraz);
}
function powierzchnia(typ, ROZMIAR, ziarno) {
  const klucz = typ + ':' + ROZMIAR + ':' + ziarno;
  const gotowy = pobierzBufor(tekstury, klucz);
  if (gotowy) return gotowy;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ROZMIAR;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const obraz = ctx.createImageData(ROZMIAR, ROZMIAR), piksele = obraz.data;
  const seed = ziarno;
  let stan = seed;
  const los = () => { stan = (Math.imul(stan, 1664525) + 1013904223) >>> 0; return stan / 4294967296; };
  const obszaryAktywne = Array.from({ length: 2 + Math.floor(los() * 5) }, () => {
    const kat = los() * Math.PI * 2, odleglosc = Math.sqrt(los()) * .88;
    return [Math.cos(kat) * odleglosc, Math.sin(kat) * odleglosc, 20 + los() * 100, .3 + los() * .7];
  });
  const n = szumSiatki(256, seed), m = szumSiatki(256, seed + 901);
  const [r, g, b] = BARWY[typ] || BARWY.G;
  const skala = typ === 'RG' ? 7 : typ === 'M' ? 18 : typ === 'WD' ? 34 : 24;
  const ogranicz = (x) => Math.max(0, Math.min(255, x));
  for (let y = 0; y < ROZMIAR; y++) for (let x = 0; x < ROZMIAR; x++) {
    const dx = (x + .5) / (ROZMIAR / 2) - 1, dy = (y + .5) / (ROZMIAR / 2) - 1;
    const d = dx * dx + dy * dy, k = (y * ROZMIAR + x) * 4;
    if (d >= 1) continue;
    const z = Math.sqrt(1 - d);
    // Zawirowania pola szumu tworzą włókna fotosfery.
    const X = dx * skala + z * 3 + 50, Y = dy * skala + 50;
    const w = m(X * .43, Y * .43);
    const q = n(X * .8 + w * 3, Y * .8 - w * 3);
    const U = X + (w - .5) * 3 + q * 1.3;
    const V = Y + (q - .5) * 3 - w;
    const wlokno = n(U * 2.8, V * 5.5) * .55 + m(U * 6, V * 12) * .30 + n(U * 14, V * 19) * .15;
    const aktywnosc = m(dx * 4 + 30, dy * 4 + 40);
    const plama = Math.pow(Math.max(0, (aktywnosc - .60) / .40), 1.5);
    const jasna = Math.max(0, wlokno - .55) * 1.5;
    let obszary = 0;
    for (const [ax, ay, rozmycie, moc] of obszaryAktywne) {
      obszary = Math.max(obszary, moc * Math.exp(-((dx - ax) ** 2 + (dy - ay) ** 2) * rozmycie));
    }
    const wlokaAktywna = obszary * (.25 + 1.8 * Math.max(0, wlokno - .36));
    const jasnosc = (.54 + .25 * z + (wlokno - .5) * .75 - plama * .7 + wlokaAktywna);
    const cieplo = jasna * 75 + wlokaAktywna * 125;
    piksele[k] = ogranicz(r * jasnosc + cieplo);
    piksele[k + 1] = ogranicz(g * jasnosc + cieplo * .8);
    piksele[k + 2] = ogranicz(b * jasnosc + cieplo * .45);
    piksele[k + 3] = 255 * Math.min(1, (1 - d) / .025);
  }
  ctx.putImageData(obraz, 0, 0);
  zapiszBufor(tekstury, klucz, canvas, ROZMIAR >= 1024 ? 8 : 32);
  return canvas;
}
function rysujTarcze(ctx, gw, x, y, promien, czas, ziarno) {
  const typ = Object.hasOwn(BARWY, gw.typ) ? gw.typ : 'G';
  const rgb = BARWY[typ];
  ctx.save();
  const luna = Math.max(promien * 1.6, promien + 6);
  const blask = ctx.createRadialGradient(x, y, promien * .65, x, y, luna);
  blask.addColorStop(0, `rgba(${rgb.join(',')},.42)`);
  blask.addColorStop(1, `rgba(${rgb.join(',')},0)`);
  ctx.fillStyle = blask;
  ctx.beginPath(); ctx.arc(x, y, luna, 0, Math.PI * 2); ctx.fill();
  if (promien < 24) {
    const tarcza = ctx.createRadialGradient(x, y, 0, x, y, promien);
    tarcza.addColorStop(0, '#fffaf0'); tarcza.addColorStop(1, `rgb(${rgb.join(',')})`);
    ctx.fillStyle = tarcza;
    ctx.beginPath(); ctx.arc(x, y, promien, 0, Math.PI * 2); ctx.fill();
  }
  if (promien >= 7) {
    const ROZMIAR = promien >= 400 ? 2048 : promien >= 180 ? 1024 : promien >= 65 ? 512 : 128;
    const obraz = powierzchnia(typ, ROZMIAR, ziarno);
    if (obraz && promien < 10000) {
      const t = Math.max(0, Math.min(1, (promien - 7) / 17));
      ctx.globalAlpha *= t * t * (3 - 2 * t);
      // Powolny ruch powierzchni. Symetryczna krawędź tarczy pozostaje na miejscu.
      const faza = czas * .00012;
      const kat = .035 * Math.sin(faza) + .012 * Math.sin(faza * 1.73);
      ctx.translate(x, y);
      ctx.rotate(kat);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(obraz, -promien, -promien, promien * 2, promien * 2);
      ctx.restore(); return;
    }
    if (obraz) {
      // Kadrowanie ogranicza koszt rysowania ogromnej tarczy poza ekranem.
      const lewy = Math.max(0, x - promien), gorny = Math.max(0, y - promien);
      const prawy = Math.min(ctx.canvas.clientWidth || ctx.canvas.width, x + promien);
      const dolny = Math.min(ctx.canvas.clientHeight || ctx.canvas.height, y + promien);
      if (prawy > lewy && dolny > gorny) {
        const s = ROZMIAR / (2 * promien);
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(obraz, (lewy - x + promien) * s, (gorny - y + promien) * s,
          (prawy - lewy) * s, (dolny - gorny) * s, lewy, gorny, prawy - lewy, dolny - gorny);
      }
      ctx.restore(); return;
    }
  }
  const tarcza = ctx.createRadialGradient(x, y, 0, x, y, promien);
  tarcza.addColorStop(0, '#fffaf0'); tarcza.addColorStop(1, `rgb(${rgb.join(',')})`);
  ctx.fillStyle = tarcza;
  ctx.beginPath(); ctx.arc(x, y, promien, 0, Math.PI * 2); ctx.fill();
  if (promien >= 7) {
    let stan = ziarno;
    const los = () => { stan = (Math.imul(stan, 1664525) + 1013904223) >>> 0; return stan / 4294967296; };
    ctx.beginPath(); ctx.arc(x, y, promien, 0, Math.PI * 2); ctx.clip();
    for (let i = 0; i < 4; i++) {
      const kat = los() * Math.PI * 2, odl = los() * promien * .8;
      ctx.fillStyle = 'rgba(80,35,15,.20)';
      ctx.beginPath();
      ctx.arc(x + Math.cos(kat) * odl, y + Math.sin(kat) * odl, promien * (.06 + los() * .15), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}


const korony = new Map();
function teksturaKorony(typ, ziarno, rozmiar) {
  const klucz = typ + ':' + ziarno + ':' + rozmiar;
  const gotowy = pobierzBufor(korony, klucz);
  if (gotowy) return gotowy;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = rozmiar;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(rozmiar, rozmiar), p = img.data;
  const n = szumSiatki(256, ziarno), m = szumSiatki(256, ziarno ^ 1973);
  const [r, g, b] = BARWY[typ];
  for (let y = 0; y < rozmiar; y++) for (let x = 0; x < rozmiar; x++) {
    // Promień tarczy zajmuje 80% połowy tekstury.
    const dx = ((x + .5) / rozmiar * 1024 - 512) / 410;
    const dy = ((y + .5) / rozmiar * 1024 - 512) / 410;
    const d = Math.hypot(dx, dy), h = d - 1;
    if (h < -.025 || h > .245) continue;
    const ux = dx / d, uy = dy / d;
    const aktywnosc = Math.pow(Math.max(0, (m(ux * 5 + 30, uy * 5 + 30) - .52) * 2.5), 2);
    const szum = n(ux * 45 + h * 20 + 70, uy * 45 - h * 12 + 70);
    const drobny = m(ux * 110 + h * 45, uy * 110 + h * 45);
    const brzeg = Math.exp(-Math.abs(h) * 110);
    const luna = Math.exp(-Math.max(0, h) * 16) * .42;
    const wyrzut = aktywnosc * Math.max(0, szum * .75 + drobny * .25 - h * 2.1 - .30)
      * Math.exp(-Math.max(0, h) * 8) * 2.5;
    const wygas = Math.min(1, Math.max(0, (h + .025) / .018), Math.max(0, (.245 - h) / .04));
    const a = Math.min(1, (brzeg * .95 + luna + wyrzut) * wygas);
    const k = (y * rozmiar + x) * 4;
    p[k] = r + (255 - r) * brzeg * .8;
    p[k + 1] = g + (255 - g) * brzeg * .8;
    p[k + 2] = b + (255 - b) * brzeg * .8;
    p[k + 3] = 255 * a;
  }
  ctx.putImageData(img, 0, 0);
  // Włókna koronalne skupione w kilku obszarach aktywnych.
  let stan = ziarno ^ 8591;
  const los = () => { stan = (Math.imul(stan, 1664525) + 1013904223) >>> 0; return stan / 4294967296; };
  ctx.save();
  ctx.scale(rozmiar / 1024, rozmiar / 1024);
  ctx.translate(512, 512);
  ctx.globalCompositeOperation = 'lighter';
  for (let j = 0, ile = 2 + Math.floor(los() * 6); j < ile; j++) {
    const kat = los() * Math.PI * 2;
    const sila = .45 + los() * .55;
    ctx.save(); ctx.rotate(kat);
    for (let i = 0; i < 85; i++) {
      const t = (los() - .5) * .20;
      const dl = (8 + los() ** 2 * 75) * sila;
      const start = 410 - los() * 5;
      const przes = (los() - .5) * 36;
      ctx.beginPath();
      ctx.moveTo(start * Math.cos(t), start * Math.sin(t));
      ctx.bezierCurveTo(410 + dl * .45, 410 * t + przes,
        410 + dl * 1.3, 410 * t + przes * 1.6,
        410 + dl * .45, 410 * t + przes * 2);
      ctx.strokeStyle = `rgba(${Math.min(255, r + 65)},${Math.min(255, g + 55)},${Math.min(255, b + 35)},${.018 + los() * .065})`;
      ctx.lineWidth = .4 + los() * 1.6;
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
  zapiszBufor(korony, klucz, canvas, rozmiar >= 1024 ? 8 : 32);
  return canvas;
}
export function rysujPowierzchnieGwiazdy(ctx, gw, x, y, promien, czas = 0, id = gw.typ) {
  const ziarno = ziarnoGwiazdy(id);
  rysujTarcze(ctx, gw, x, y, promien, czas, ziarno);
  if (promien < 18 || promien > 10000) return;
  const typ = Object.hasOwn(BARWY, gw.typ) ? gw.typ : 'G';
  const korona = teksturaKorony(typ, ziarno, promien >= 180 ? 1024 : 256);
  if (!korona) return;
  ctx.save();
  ctx.translate(x, y);
  // Powolny ruch korony zachowuje ciągłość jasnego brzegu.
  ctx.rotate(.018 * Math.sin(czas * .00023));
  ctx.globalCompositeOperation = 'lighter';
  const t = Math.max(0, Math.min(1, (promien - 18) / 32));
  ctx.globalAlpha *= t * t * (3 - 2 * t) * (.90 + .08 * Math.sin(czas * .0007));
  const bok = promien * 512 / 410;
  ctx.drawImage(korona, -bok, -bok, bok * 2, bok * 2);
  ctx.restore();
}
