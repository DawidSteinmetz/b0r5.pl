// Napisy na płótnie mapy bez nakładania się. Rysowanie tylko zgłasza napisy (dodaj), a na końcu klatki rysuj():
// 1) kto ma miejsce, stoi tam, gdzie zwykle; 2) kto na kogoś wpada, staje obok (z drugiej strony, wyżej, niżej);
// 3) dla kogo obok też nie ma miejsca, ten pokazuje się na zmianę z sąsiadami, co ZMIANA_MS.
// Dwie listy: stałe (warstwa galaktyki, zmienia się po ruchu mapy) i ruchome (statki, zaznaczenie — co klatkę).
//
// Opcje napisu: waga (mniejsza = ważniejszy), przypiety (zawsze widoczny), faz (ile napisów najwyżej czeka w kolejce
// do jednego miejsca; reszta dopiero po przybliżeniu), wMiejscu (nie odsuwać), odstep (px od punktu do napisu),
// tlo (ramka pod napisem), bezObwodki.

export const ZMIANA_MS = 2500;
const PRZELICZ_MS = 250, ZANIK_MS = 250, KUBEL = 100, ZAPAS = 2;

function siatka() {
  const kubly = new Map();
  const kazdy = (b, fn) => {
    for (let kx = Math.floor(b[0] / KUBEL); kx <= Math.floor(b[2] / KUBEL); kx++) for (let ky = Math.floor(b[1] / KUBEL); ky <= Math.floor(b[3] / KUBEL); ky++) if (fn(kx * 100003 + ky)) return true;
    return false;
  };
  return {
    dodaj(b, n) { kazdy(b, (k) => { const l = kubly.get(k); if (l) l.push([b, n]); else kubly.set(k, [[b, n]]); }); },
    zajete: (b) => kazdy(b, (k) => (kubly.get(k) || []).some(([a]) => naklada(a, b))),
    sasiedzi(b) { const s = new Set(); kazdy(b, (k) => { for (const [a, n] of kubly.get(k) || []) if (naklada(a, b)) s.add(n); }); return s; },
  };
}
const naklada = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

// Miejsca do wypróbowania: przesunięcia od zwykłego położenia.
function miejsca(n) {
  if (n.wMiejscu) return [[0, 0]];
  const h = n.h + 2 * ZAPAS, bok = n.srodek ? n.w * 0.6 + 8 : -(n.w + 2 * n.odstep);
  return n.srodek ? [[0, 0], [0, -h], [0, h], [bok, 0], [-bok, 0], [0, -2 * h], [0, 2 * h]]
    : [[0, 0], [bok, 0], [0, -h], [0, h], [bok, -h], [bok, h], [0, -2 * h], [0, 2 * h]];
}
const prostokat = (n, [dx, dy]) => [n.x + dx - ZAPAS, n.y + n.gora + dy - ZAPAS, n.x + dx + n.w + ZAPAS, n.y + n.gora + n.h + dy + ZAPAS];

// Czysta część (bez płótna): ustawia napisom { gdzie: [dx, dy], widac }. pamiec: klucz → poprzednie miejsce i kolejka.
export function rozmiesc(napisy, { szer = Infinity, wys = Infinity, przeszkody = [], faza = 0, nowaFaza = false, pamiec = new Map() } = {}) {
  const lista = napisy.map((n, i) => ({ n, i })).sort((a, b) => (b.n.przypiety ? 1 : 0) - (a.n.przypiety ? 1 : 0) || a.n.waga - b.n.waga || a.i - b.i).map((x) => x.n);
  const stoja = siatka(), czekaja = [], teksty = new Map();
  const naEkranie = (b) => b[0] >= 0 && b[1] >= 0 && b[2] <= szer && b[3] <= wys;
  const wolne = [];
  for (const n of lista) {
    n.widac = false; n.kolej = 0; n.gdzie = [0, 0]; n.miejsce = 0; n.pudlo = prostokat(n, n.gdzie);
    // Ta sama nazwa w tym samym miejscu (np. planeta i jej zaznaczenie): wystarczy ważniejsza.
    const takie = teksty.get(n.tekst) || [];
    if (takie.some((x) => Math.abs(x.x - n.x) < 40 && Math.abs(x.y - n.y) < 40)) { n.zbedny = true; continue; }
    teksty.set(n.tekst, [...takie, n]);
    const m = miejsca(n), p = pamiec.get(n.klucz)?.miejsce || 0;
    const kolejnosc = p && p < m.length ? (nowaFaza ? [0, p] : [p, 0]) : [0];
    for (let i = 1; i < m.length; i++) if (i !== p) kolejnosc.push(i);
    let znalezione = -1;
    // Pod przyciskami mapy nie ma miejsca; zostaje tam tylko napis przypięty, gdy nie da się go odsunąć.
    const dobre = kolejnosc.filter((i) => { const b = prostokat(n, m[i]); return (!i || naEkranie(b)) && !przeszkody.some((q) => naklada(q, b)); });
    if (!dobre.length && !n.przypiety) continue;
    znalezione = kolejnosc.indexOf((dobre.length ? dobre : kolejnosc).find((i) => !stoja.zajete(prostokat(n, m[i]))));
    if (znalezione < 0) {
      if (!dobre.length) continue;
      n.miejsce = Math.min(...dobre); n.gdzie = m[n.miejsce]; n.pudlo = prostokat(n, n.gdzie);
      czekaja.push(n); continue;
    }
    n.miejsce = kolejnosc[znalezione]; n.gdzie = m[n.miejsce]; n.pudlo = prostokat(n, n.gdzie);
    stoja.dodaj(n.pudlo, n); wolne.push(n);
  }
  // Kolejki: napisy, które na siebie wpadają, dostają różne numery; grupa połączonych sąsiadów ma wspólny obieg.
  const grupa = new Map(), korzen = (n) => { while (grupa.has(n)) n = grupa.get(n); return n; };
  const wKolejce = siatka(), kolejka = [];
  for (const n of czekaja) {
    const stojacy = [...stoja.sasiedzi(n.pudlo)], inni = [...wKolejce.sasiedzi(n.pudlo)];
    if (stojacy.some((x) => x.przypiety)) continue;
    const zajete = new Set(inni.map((x) => x.kolej)), byla = pamiec.get(n.klucz)?.kolej || 0;
    let k = 1;
    while (zajete.has(k)) k++;
    if (byla && byla <= k + inni.length && !zajete.has(byla)) k = byla;
    if (k >= n.faz) continue;
    n.kolej = k;
    wKolejce.dodaj(n.pudlo, n); kolejka.push(n);
    for (const x of [...stojacy, ...inni]) { const a = korzen(n), b = korzen(x); if (a !== b) grupa.set(a, b); }
  }
  const numery = new Map();
  for (const n of kolejka) { const g = korzen(n); if (!numery.has(g)) numery.set(g, new Set([0])); numery.get(g).add(n.kolej); }
  for (const [g, s] of numery) numery.set(g, [...s].sort((a, b) => a - b));
  // Teraz kolej numeru z obiegu grupy; kto nikomu z pokazanych nie przeszkadza, też zostaje.
  const pokazane = siatka();
  const pokaz = (n) => { n.widac = true; pokazane.dodaj(n.pudlo, n); };
  const wszystkie = [...wolne, ...kolejka], reszta = [];
  for (const n of wszystkie) {
    const s = numery.get(korzen(n));
    if (!s || n.przypiety || s[faza % s.length] === n.kolej) pokaz(n); else reszta.push(n);
  }
  for (const n of reszta) if (!pokazane.zajete(n.pudlo)) pokaz(n);
  return napisy;
}

export function utworzNapisy({ przeszkody = () => [], kolorTla = () => '#000' } = {}) {
  const miara = document.createElement('canvas').getContext('2d');
  const warstwa = document.createElement('canvas'), cs = warstwa.getContext('2d');
  const szerokosci = new Map();
  document.fonts?.addEventListener?.('loadingdone', () => { szerokosci.clear(); ostatnio = -1e9; });
  let stale = [], ruchome = [], noweStale = true, ostatnio = -1e9, ostatniaFaza = -1, sygnatura = '';
  let pamiec = new Map(), zawady = [], zawadyCzas = -1e9;

  function szerokosc(font, tekst) {
    const k = `${font}|${tekst}`;
    let w = szerokosci.get(k);
    if (w === undefined) {
      if (szerokosci.size > 6000) szerokosci.clear();
      miara.font = font; w = miara.measureText(tekst).width; szerokosci.set(k, w);
    }
    return w;
  }
  // Napis w bieżącym stylu płótna g (krój, kolor, wyrównanie, przezroczystość); czyStaly: należy do warstwy galaktyki.
  function dodaj(czyStaly, g, dpr, tekst, x, y, o = {}) {
    const T = g.getTransform();
    const X = (T.a * x + T.c * y + T.e) / dpr, Y = (T.b * x + T.d * y + T.f) / dpr;
    const wielkosc = parseFloat(/(\d+(?:\.\d+)?)px/.exec(g.font)?.[1] || 11), w = szerokosc(g.font, tekst);
    const srodek = g.textAlign === 'center', prawo = g.textAlign === 'right' || g.textAlign === 'end';
    const gora = g.textBaseline === 'middle' ? -0.6 : g.textBaseline === 'top' ? 0 : -0.9;
    (czyStaly ? stale : ruchome).push({ tekst, x: srodek ? X - w / 2 : prawo ? X - w : X, y: Y, w, h: wielkosc * 1.2, gora: gora * wielkosc, srodek,
      font: g.font, kolor: g.fillStyle, alfa: g.globalAlpha, linia: g.textBaseline, stal: czyStaly,
      waga: o.waga ?? 1, przypiety: !!o.przypiety, faz: o.faz ?? 12, wMiejscu: !!o.wMiejscu, odstep: o.odstep ?? 10, tlo: !!o.tlo, bezObwodki: !!o.bezObwodki });
  }
  // Klucz bez cyfr: odliczanie albo prędkość w napisie nie robi z niego co chwilę nowego napisu.
  function klucze(lista, przed) {
    const ile = new Map();
    for (const n of lista) {
      const k = przed + n.tekst.replace(/\d+/g, '#'), i = ile.get(k) || 0;
      ile.set(k, i + 1); n.klucz = `${k}|${i}`;
    }
  }
  function maluj(g, n, t) {
    const p = pamiec.get(n.klucz);
    if (!p?.widac) return;
    const x = n.x + p.gdzie[0], y = n.y + p.gdzie[1];
    g.globalAlpha = n.alfa * Math.max(0, Math.min(1, (t - p.od) / ZANIK_MS));
    g.font = n.font; g.textBaseline = n.linia;
    if (n.tlo) {
      g.fillStyle = 'rgba(5, 12, 14, 0.84)'; g.strokeStyle = 'rgba(77, 226, 201, 0.25)'; g.lineWidth = 0.7;
      g.fillRect(x - 4, y + n.gora - 2, n.w + 8, n.h + 4); g.strokeRect(x - 4, y + n.gora - 2, n.w + 8, n.h + 4);
    } else if (!n.bezObwodki) { g.strokeStyle = kolorTla(); g.lineWidth = 4; g.lineJoin = 'round'; g.strokeText(n.tekst, x, y); }
    g.fillStyle = n.kolor;
    g.fillText(n.tekst, x, y);
  }
  // Koniec klatki: t — czas klatki [ms]. Rozmieszczenie liczone po ruchu mapy, przy zmianie kolejki i co ćwierć sekundy.
  function rysuj(c, t, szer, wys, dpr) {
    klucze(ruchome, 'r');
    const faza = Math.floor(t / ZMIANA_MS), nowaFaza = faza !== ostatniaFaza;
    if (noweStale || nowaFaza || t - ostatnio > PRZELICZ_MS || ruchome.some((n) => !pamiec.has(n.klucz))) {
      if (noweStale) klucze(stale, 's');
      if (t - zawadyCzas > 500) { zawady = przeszkody(); zawadyCzas = t; }
      const wszystkie = [...ruchome, ...stale], nowa = new Map();
      rozmiesc(wszystkie, { szer, wys, przeszkody: zawady, faza, nowaFaza, pamiec });
      for (const n of wszystkie) {
        const p = pamiec.get(n.klucz);
        nowa.set(n.klucz, { miejsce: n.miejsce, kolej: n.kolej, gdzie: n.gdzie, widac: n.widac, od: p && n.widac && !p.widac ? t : p?.od ?? -1e9 });
      }
      pamiec = nowa; ostatnio = t; ostatniaFaza = faza;
    }
    let podpis = `${dpr}|${szer}|${wys}|`, zanika = false;
    for (const n of stale) { const p = pamiec.get(n.klucz); podpis += p?.widac ? p.miejsce : '-'; if (p?.widac && t - p.od < ZANIK_MS + 50) zanika = true; }
    if (noweStale || zanika || podpis !== sygnatura) {
      if (warstwa.width !== c.canvas.width || warstwa.height !== c.canvas.height) { warstwa.width = c.canvas.width; warstwa.height = c.canvas.height; }
      cs.setTransform(1, 0, 0, 1, 0, 0); cs.clearRect(0, 0, warstwa.width, warstwa.height);
      cs.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const n of stale) maluj(cs, n, t);
      sygnatura = podpis; noweStale = false;
    }
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
    if (stale.length) c.drawImage(warstwa, 0, 0);
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.textAlign = 'left'; c.setLineDash([]); c.shadowBlur = 0;
    for (const n of ruchome) maluj(c, n, t);
    c.restore();
    ruchome = [];
  }
  return { dodaj, rysuj, odNowa() { stale = []; noweStale = true; }, podglad: () => ({ stale, pamiec }) };
}
