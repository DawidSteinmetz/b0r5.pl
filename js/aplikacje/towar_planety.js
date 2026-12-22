// Towar na jednej planecie: okno na środku mapy po kliknięciu towaru na karcie planety (sekcja „Gospodarka”).
// Same dane publiczne (api/publiczne.php, akcja publiczne_towar_planety): z czego składa się cena, kurs giełdy, skąd towar
// się bierze i kto go zużywa, ceny na innych planetach, opłacalność przewozu, wpływ dostawy na cenę i receptury.
// Okno podaje mapa_ttd.js; utworzTowar(m) zwraca samą treść. Klik w planetę albo składnik przechodzi dalej w tym samym oknie.

import { h, wyczysc } from '../rdzen/narzedzia.js';
import { api } from '../rdzen/api.js';
import { listaWydarzen } from './rynek_planety.js';
import { cenaJednostki, jednostkaTowaru, iloscTowaru } from '../rdzen/jednostki_towarow.js';

const PROD = '#338ced', ZUZ = '#e76624', LINIA = '#4de2c9'; // produkcja, zużycie i pojedyncza seria
const GLEBIA_SPADEK = 0.5, POZIOM_MIN = -2.5, CENA_MIN = 0.4; // wpływ dostawy na cenę: jak ttd_cena() w api/ttd.php

const liczba = (n, miejsca = 0) => Number(n || 0).toLocaleString('pl-PL', { maximumFractionDigits: miejsca });
const cena = (n) => liczba(n, Math.abs(n) < 100 ? 2 : 0);
const tony = (n) => `${liczba(n, Math.abs(n) < 10 ? 1 : 0)} t`;
const procent = (n, miejsca = 0) => `${liczba(n * 100, miejsca)}%`;
const znak = (n, f) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${f(Math.abs(n))}`;
const naTone = (t) => (t < 1 ? `${liczba(t * 1000, t < 0.01 ? 1 : 0)} kg` : `${liczba(t, 2)} t`);
function krotko(n) {
  const a = Math.abs(n);
  for (const [prog, dziel, nazwa] of [[1e12, 1e12, 'bln'], [1e9, 1e9, 'mld'], [1e6, 1e6, 'mln'], [1e4, 1e3, 'tys.']]) {
    if (a >= prog) return `${liczba(n / dziel, a / dziel < 100 ? 1 : 0)} ${nazwa}`;
  }
  return liczba(n, a < 10 ? 1 : 0);
}
const dataGry = (d) => { const [r, m, dz] = d.split('-'); return `${dz}|${m}|${String(r - 2010).padStart(2, '0')}`; };

// ---------- wykresy ----------
function svg(tag, atrybuty = {}, ...dzieci) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(atrybuty)) el.setAttribute(k, v);
  el.append(...dzieci);
  return el;
}
const napis = (x, y, tekst, kotwica = 'start', klasa = 'towar-os') => svg('text', { x, y, 'text-anchor': kotwica, class: klasa }, tekst);

// Równe podziałki osi (1, 2, 2,5 albo 5 razy potęga dziesięciu).
function podzialki(min, max, ile = 4) {
  const surowy = (max - min) / ile || 1, p = 10 ** Math.floor(Math.log10(surowy));
  const krok = [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= surowy * 0.999);
  const w = [];
  for (let i = Math.ceil(min / krok - 1e-9); i * krok <= max + krok * 1e-6; i++) w.push(i * krok);
  return w;
}

// Wykres w prawdziwych pikselach: rysuj(svg, szerokość, dymek) od nowa po każdej zmianie szerokości okna.
function wykres(wys, opis, rysuj) {
  const obraz = svg('svg', { height: wys, role: 'img', 'aria-label': opis });
  const dymek = h('div.towar-dymek', { hidden: true });
  const el = h('div.towar-wykres', obraz, dymek);
  let W = 0;
  const pokaz = (x, ...tresc) => {
    dymek.hidden = false;
    wyczysc(dymek).append(...tresc);
    dymek.style.left = `${Math.max(0, Math.min(W - dymek.offsetWidth, x > W / 2 ? x - dymek.offsetWidth - 12 : x + 12))}px`;
  };
  const schowaj = () => { dymek.hidden = true; };
  new ResizeObserver(() => {
    const szer = Math.floor(el.clientWidth);
    if (!szer || szer === W) return;
    W = szer;
    obraz.replaceChildren();
    obraz.setAttribute('width', W);
    schowaj();
    rysuj(obraz, W, { pokaz, schowaj });
  }).observe(el);
  return el;
}

// Linia z polem, krzyżykiem i dymkiem. punkty: [x, y]; opisX(x) do osi i dymka; odniesienie: { wartosc, nazwa }.
function wykresLinii(punkty, { opis, opisX, opisY, wys = 190, odniesienie = null, osX = null, jednostka = '' }) {
  return wykres(wys, opis, (s, W, dymek) => {
    const ys = [...punkty.map((p) => p[1]), ...(odniesienie ? [odniesienie.wartosc] : [])];
    const zapas = (Math.max(...ys) - Math.min(...ys)) * 0.1 || Math.abs(ys[0]) * 0.05 || 1;
    const min = Math.max(0, Math.min(...ys) - zapas), max = Math.max(...ys) + zapas, skale = podzialki(min, max);
    const L = 14 + 7 * Math.max(...skale.map((v) => opisY(v).length)), P = 12, G = 14, D = 24, H = wys;
    const x0 = punkty[0][0], x1 = punkty[punkty.length - 1][0];
    const sx = (x) => L + (x - x0) / (x1 - x0 || 1) * (W - L - P), sy = (y) => H - D - (y - min) / (max - min) * (H - G - D);
    for (const v of skale) s.append(svg('line', { x1: L, x2: W - P, y1: sy(v), y2: sy(v), class: 'towar-siatka' }), napis(L - 8, sy(v) + 4, opisY(v), 'end'));
    const ile = W < 460 ? 3 : 5;
    const znaczniki = osX || Array.from({ length: ile }, (_, i) => x0 + (x1 - x0) * i / (ile - 1));
    znaczniki.forEach((x, i) => s.append(napis(sx(x), H - 6, opisX(x), i === 0 ? 'start' : i === znaczniki.length - 1 ? 'end' : 'middle')));
    const d = punkty.map((p, i) => `${i ? 'L' : 'M'}${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join('');
    s.append(svg('path', { d: `${d}L${sx(x1)},${H - D}L${sx(x0)},${H - D}Z`, fill: LINIA, opacity: 0.1 }));
    if (odniesienie) {
      const y = sy(odniesienie.wartosc);
      s.append(svg('line', { x1: L, x2: W - P, y1: y, y2: y, class: 'towar-odniesienie' }), napis(L + 6, y + (y < G + 20 ? 15 : -6), `${odniesienie.nazwa} ${opisY(odniesienie.wartosc)}`, 'start', 'towar-os jasny'));
    }
    s.append(svg('path', { d, class: 'towar-linia', stroke: LINIA }));
    const kreska = svg('line', { y1: G, y2: H - D, class: 'towar-kreska', visibility: 'hidden' });
    const kropka = svg('circle', { r: 4, fill: LINIA, class: 'towar-kropka', visibility: 'hidden' });
    const pole = svg('rect', { x: L, y: 0, width: Math.max(0, W - L - P), height: H, fill: 'transparent' });
    s.append(kreska, kropka, pole);
    const widac = (v) => { kreska.setAttribute('visibility', v); kropka.setAttribute('visibility', v); };
    const ruch = (e) => {
      const x = x0 + (e.clientX - s.getBoundingClientRect().left - L) / (W - L - P) * (x1 - x0);
      const p = punkty.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a));
      kreska.setAttribute('x1', sx(p[0]));
      kreska.setAttribute('x2', sx(p[0]));
      kropka.setAttribute('cx', sx(p[0]));
      kropka.setAttribute('cy', sy(p[1]));
      widac('visible');
      dymek.pokaz(sx(p[0]), h('b', `${opisY(p[1])}${jednostka}`), h('div', opisX(p[0])));
    };
    pole.addEventListener('pointermove', ruch);
    pole.addEventListener('pointerdown', ruch);
    pole.addEventListener('pointerleave', () => { dymek.schowaj(); widac('hidden'); });
  });
}

// Słupki doba po dobie; dane: tony od najdawniejszej doby do ostatniej.
function wykresDni(dane, kod) {
  const kiedy = (i) => {
    const n = dane.length - 1 - i;
    return n === 0 ? 'ostatnia doba' : n === 1 ? '1 dobę wcześniej' : `${n} ${n % 10 > 1 && n % 10 < 5 && (n < 10 || n > 20) ? 'doby' : 'dób'} wcześniej`;
  };
  return wykres(150, 'Dostawy wolnych przewoźników w ostatnich 30 dobach', (s, W, dymek) => {
    const max = Math.max(...dane) * 1.1, skale = podzialki(0, max, 3);
    const L = 14 + 7 * Math.max(...skale.map((v) => krotko(v).length)), P = 4, G = 8, D = 24, H = 150;
    const slot = (W - L - P) / dane.length, w = Math.min(24, slot - 2), sy = (y) => H - D - y / max * (H - G - D);
    for (const v of skale) s.append(svg('line', { x1: L, x2: W - P, y1: sy(v), y2: sy(v), class: 'towar-siatka' }), napis(L - 8, sy(v) + 4, krotko(v), 'end'));
    dane.forEach((t, i) => {
      const x = L + i * slot, wysokosc = H - D - sy(t), r = Math.min(4, w / 2, wysokosc);
      const g = svg('g', { class: 'towar-slupek' }, svg('rect', { x, y: 0, width: slot, height: H - D, fill: 'transparent' }));
      if (t > 0) g.append(svg('path', { fill: LINIA, d: `M${x + (slot - w) / 2},${H - D}v${-(wysokosc - r)}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}v${wysokosc - r}Z` }));
      for (const z of ['pointerenter', 'pointerdown']) g.addEventListener(z, () => dymek.pokaz(x + slot / 2, h('b', iloscTowaru(t, kod)), h('div', kiedy(i))));
      g.addEventListener('pointerleave', dymek.schowaj);
      s.append(g);
    });
    s.append(napis(L, H - 6, '30 dób temu'), napis(W - P, H - 6, 'teraz', 'end'));
  });
}

// Ceny na wszystkich planetach na jednej osi: u góry planety z nadwyżką, niżej z niedoborem, kreska = ta planeta.
function wykresCen(planety, tu, idz, kod) {
  return wykres(190, 'Ceny towaru na planetach: z nadwyżką i z niedoborem', (s, W, dymek) => {
    const ceny = planety.map((p) => p.cena), zapas = (Math.max(...ceny) - Math.min(...ceny)) * 0.06 || 1;
    const min = Math.max(0, Math.min(...ceny) - zapas), max = Math.max(...ceny) + zapas, L = 12, P = 12, H = 190;
    const sx = (v) => L + (v - min) / (max - min) * (W - L - P);
    for (const v of podzialki(min, max, W < 460 ? 3 : 5)) {
      s.append(svg('line', { x1: sx(v), x2: sx(v), y1: 18, y2: H - 24, class: 'towar-siatka' }), napis(Math.max(24, Math.min(W - 24, sx(v))), H - 6, cena(v), 'middle'));
    }
    const xt = sx(tu.cena);
    s.append(svg('line', { x1: xt, x2: xt, y1: 18, y2: H - 24, class: 'towar-odniesienie' }),
      napis(Math.max(4, Math.min(W - 4, xt)), 12, `${tu.planeta} ${cena(tu.cena)}`, xt < W * 0.25 ? 'start' : xt > W * 0.75 ? 'end' : 'middle', 'towar-os jasny'));
    [['Nadwyżka', (p) => p.prod >= p.zuz, PROD, 66], ['Niedobór', (p) => p.prod < p.zuz, ZUZ, 138]].forEach(([nazwa, ktore, kolor, y]) => {
      const zajete = []; // kropki obok siebie rozsuwają się w pionie zamiast zasłaniać
      s.append(napis(L, y - 34, nazwa));
      for (const p of planety.filter(ktore).sort((a, b) => a.cena - b.cena)) {
        const x = sx(p.cena), ta = p.planeta === tu.planeta;
        let n = 0;
        while (n < 4 && zajete.some((z) => z[1] === n && x - z[0] < 10)) n++;
        zajete.push([x, n]);
        const cy = y + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 10;
        const g = svg('g', { class: 'towar-punkt' }, svg('circle', { cx: x, cy, r: ta ? 6 : 4, fill: kolor, class: ta ? 'ta' : '' }), svg('circle', { cx: x, cy, r: 10, fill: 'transparent' }));
        g.addEventListener('pointerenter', () => dymek.pokaz(x, h('b', `${cena(p.cena)} ${cenaJednostki(kod)}`), h('div', p.planeta), h('div', `produkcja ${iloscTowaru(p.prod, kod)}/d, zużycie ${iloscTowaru(p.zuz, kod)}/d`)));
        g.addEventListener('pointerleave', dymek.schowaj);
        if (!ta) g.addEventListener('click', () => idz(p.planeta));
        s.append(g);
      }
    });
  });
}

// ---------- treść ----------
export function utworzTowar(m) {
  const el = h('div.towar');
  const droga = []; // skąd przyszliśmy, do „Wróć”
  let biezace = { planeta: m.planeta, towar: m.towar };
  const jm = () => jednostkaTowaru(biezace.towar);
  const ck = () => cenaJednostki(biezace.towar);
  const tony = (n) => iloscTowaru(n, biezace.towar);

  const idz = (planeta, towar = biezace.towar) => { droga.push(biezace); wczytaj({ planeta, towar }); };
  const linkPlanety = (nazwa) => (nazwa === biezace.planeta ? h('b', nazwa) : h('button.mapa-link', { type: 'button', onclick: () => idz(nazwa) }, nazwa));
  // Przejść można do towaru, który ma tu notowanie (cenę).
  const linkTowaru = (kod, nazwa, c) => (c === null ? nazwa : h('button.mapa-link', { type: 'button', onclick: () => idz(biezace.planeta, kod) }, nazwa));

  async function wczytaj(co) {
    biezace = co;
    el.classList.add('czeka');
    if (!el.firstChild) el.append(h('p.slaby', 'Pobieranie danych...'));
    try {
      const d = await api('publiczne_towar_planety', undefined, co);
      if (biezace !== co) return; // w międzyczasie kliknięto coś innego
      wyczysc(el).append(...widok(d));
      m.tytul?.(`${d.tu.towar_nazwa}: ${d.tu.planeta}`);
    } catch (e) {
      if (biezace !== co) return;
      wyczysc(el).append(h('div.towar-kroki', wstecz()), h('div.komunikat.blad', e.message));
    }
    el.classList.remove('czeka');
  }
  const wstecz = () => (droga.length ? h('button.przycisk.maly.drugi', { type: 'button', onclick: () => wczytaj(droga.pop()) }, 'Wróć') : null);

  const panel = (tytul, opis, ...tresc) => h('section.towar-panel', h('h3', tytul), opis ? h('p.slaby.maly-tekst', opis) : null, ...tresc);
  const kafel = (nazwa, wartosc, opis) => h('div', h('small', nazwa), h('b', wartosc), opis ? h('span.slaby', opis) : null);

  // Poziome paski w jednej skali. wiersze: [nazwa, ilość, kolor, dopisek, czy to ta planeta].
  function paski(wiersze) {
    const max = Math.max(...wiersze.map((w) => w[1]), 1e-9);
    return h('div.towar-paski', wiersze.map(([nazwa, ile, kolor, dopisek, ta]) => h(`div.towar-pasek${ta ? '.ta' : ''}`,
      h('span', nazwa, dopisek ? h('div.slaby.maly-tekst', dopisek) : null), h('b', `${krotko(ile)} ${jm()}/d`), h('i', h('i', { style: `width:${ile / max * 100}%;background:${kolor}` })))));
  }
  // Najwięksi po kolei, reszta w jednym wierszu.
  function zwin(wiersze, ile = 6) {
    if (wiersze.length <= ile + 1) return wiersze;
    const reszta = wiersze.slice(ile);
    return [...wiersze.slice(0, ile), [`Pozostali (${reszta.length})`, reszta.reduce((s, w) => s + w[1], 0), wiersze[0][2], wiersze[0][3]]];
  }

  function widok(d) {
    const { tu } = d;
    const prod = tu.produkcja_t_doba, zuz = tu.zuzycie_t_doba, bilans = prod - zuz;
    const ja = { planeta: tu.planeta, prod, zuz, cena: tu.cena_kr_t };
    const planety = [ja, ...d.planety.filter((p) => p.planeta !== tu.planeta && (p.prod > 0 || p.zuz > 0))];
    const miejsce = (pole) => `${1 + planety.filter((p) => p[pole] > ja[pole]).length}. miejsce, ${procent(ja[pole] / planety.reduce((s, p) => s + p[pole], 0), 1)} galaktyki`;
    return [
      h('div.towar-kroki', wstecz(),
        m.doPlanety ? h('button.przycisk.maly.drugi', { type: 'button', onclick: () => m.doPlanety(tu.planeta) }, 'Pokaż planetę na mapie') : null,
        tu.szacunek ? h('span.slaby.maly-tekst', 'Produkcja i zużycie to szacunek B0R5.') : null),
      listaWydarzen(d.wydarzenia, { [tu.towar]: tu.towar_nazwa }),
      h('div.mapa-ttd-kafle.duze.towar-kafle',
        kafel('Cena', `${cena(tu.cena_kr_t)} ${ck()}`, tu.cena_cdex_kr_t ? `${znak(tu.cena_kr_t / tu.cena_cdex_kr_t - 1, procent)} wobec giełdy CDEX` : null),
        kafel('Miejsce od najtańszej', `${1 + planety.filter((p) => p.cena < ja.cena).length}. z ${planety.length}`, 'planet z tym towarem'),
        kafel('Produkcja', prod ? `${krotko(prod)} ${jm()}/d` : 'brak', prod ? miejsce('prod') : null),
        kafel('Zużycie', zuz ? `${krotko(zuz)} ${jm()}/d` : 'brak', zuz ? miejsce('zuz') : null),
        kafel(bilans < 0 ? 'Niedobór' : 'Nadwyżka', `${krotko(Math.abs(bilans))} ${jm()}/d`,
          bilans < 0 ? `produkcja pokrywa ${procent(prod / zuz)} zużycia` : zuz ? `na miejscu zostaje ${procent(zuz / prod)}` : 'wszystko na wywóz'),
        kafel('Udział w PKB planety', d.pkb.doba_kr ? procent(tu.wartosc_pkb_doba / d.pkb.doba_kr, 1) : 'brak', `${krotko(tu.wartosc_pkb_doba)} kr na dobę`)),
      panelKursu(d), panelZrodel(d), panelDostaw(d),
      panel('Ceny na innych planetach', `Cena za ${jm()}. Każda kropka to planeta: kliknij, żeby zobaczyć ten towar na niej.`, wykresCen(planety, ja, idz, biezace.towar)),
      panelRankingow(planety, ja), panelHandlu(d, planety, ja), panelWplywu(d), panelReceptur(d),
      h('p.slaby.maly-tekst', 'Tylko legalny obrót zarejestrowany w B0R5. W porcie cena może być trochę inna.'),
    ].filter(Boolean);
  }

  function panelKursu(d) {
    if (d.kurs.length < 2) return null;
    const miejsce = h('div'), wybor = h('div.towar-kroki');
    const zakresy = [[30, '30 dni'], [90, '90 dni'], [368, 'rok']].filter((_, i, w) => i === 0 || d.kurs.length > w[i - 1][0]);
    const pokaz = (dni) => {
      const k = d.kurs.slice(-dni), ceny = k.map((x) => x[1]);
      wyczysc(wybor).append(
        ...zakresy.map(([n, nazwa]) => h(`button.mapa-ttd-chip${n === dni ? '.wl' : ''}`, { type: 'button', 'aria-pressed': String(n === dni), onclick: () => pokaz(n) }, nazwa)),
        h('span.slaby.maly-tekst', `Zmiana: ${znak(ceny[ceny.length - 1] / ceny[0] - 1, (x) => procent(x, 1))}. Od ${cena(Math.min(...ceny))} do ${cena(Math.max(...ceny))} ${ck()}.`));
      wyczysc(miejsce).append(wykresLinii(ceny.map((c, i) => [i, c]), { opis: 'Średnia cena w galaktyce według giełdy', opisX: (i) => dataGry(k[Math.round(i)][0]), opisY: cena, jednostka: ' ' + ck(),
        odniesienie: { wartosc: d.tu.cena_kr_t, nazwa: d.tu.planeta } }));
    };
    pokaz(zakresy[Math.min(1, zakresy.length - 1)][0]);
    return panel('Średnia cena w galaktyce', `Notowania giełdy CDEX, cena za ${jm()}.`, wybor, miejsce);
  }

  function panelZrodel(d) {
    const { tu } = d, z = d.receptury.zrodlo, prod = tu.produkcja_t_doba, zuz = tu.zuzycie_t_doba;
    const grupuj = (lista, klucz) => {
      const w = new Map();
      for (const k of lista) w.set(k[klucz], (w.get(k[klucz]) || 0) + k.t_doba * d.kontrakty_czesc);
      return [...w].sort((a, b) => b[1] - a[1]);
    };
    const naMiejsce = d.kontrakty.filter((k) => k.odbiorca_planeta === tu.planeta), wywoz = d.kontrakty.filter((k) => k.odbiorca_planeta !== tu.planeta);
    const skad = [
      prod ? ['Produkcja na miejscu', prod, PROD, z?.t_doba > 0 ? `tyle co ${liczba(Math.max(1, prod / z.t_doba))} × ${z.nazwa.toLowerCase()} typowej wielkości` : ''] : null,
      ...zwin(grupuj(naMiejsce, 'producent').map(([n, t]) => [linkPlanety(n), t, PROD, 'stały kontrakt'])),
      d.dostawy_24h.gracze ? ['Wolni przewoźnicy', d.dostawy_24h.gracze, PROD, 'ostatnia doba'] : null,
    ].filter(Boolean);
    const odbiorcy = grupuj(naMiejsce, 'odbiorca'), reszta = zuz - odbiorcy.reduce((s, x) => s + x[1], 0);
    const dokad = [
      ...zwin(odbiorcy.map(([n, t]) => [n, t, ZUZ, 'na miejscu, stały kontrakt'])),
      reszta > zuz * 0.005 ? [odbiorcy.length ? 'Reszta planety' : 'Zużycie na miejscu', reszta, ZUZ, ''] : null,
      ...zwin(grupuj(wywoz, 'odbiorca_planeta').map(([n, t]) => [linkPlanety(n), t, ZUZ, 'wywóz, stały kontrakt'])),
    ].filter(Boolean);
    return h('div.towar-dwa',
      panel('Skąd się bierze', null, skad.length ? paski(skad) : h('p.slaby', 'Nic tu nie powstaje i nie ma stałych dostaw.')),
      panel('Dokąd idzie', null, dokad.length ? paski(dokad) : h('p.slaby', 'Nikt go tu nie zużywa i nie ma stałych kontraktów na wywóz.')));
  }

  function panelDostaw(d) {
    const dni = [...d.dostawy_dni].reverse(), suma = dni.reduce((s, x) => s + x, 0);
    return suma ? panel('Dostawy wolnych przewoźników', `W ostatnich 30 dobach razem ${tony(suma)}.`, wykresDni(dni, biezace.towar)) : null;
  }

  function panelRankingow(planety, ja) {
    const ranking = (pole, kolor) => {
      const l = planety.filter((p) => p[pole] > 0).sort((a, b) => b[pole] - a[pole]), w = l.slice(0, 8), n = l.indexOf(ja);
      if (n >= 8) w.push(ja);
      return w.length ? paski(w.map((p) => [linkPlanety(p.planeta), p[pole], kolor, `${l.indexOf(p) + 1}. miejsce, ${cena(p.cena)} ${ck()}`, p === ja])) : h('p.slaby', 'Brak.');
    };
    return h('div.towar-dwa', panel('Najwięksi producenci', null, ranking('prod', PROD)), panel('Najwięksi odbiorcy', null, ranking('zuz', ZUZ)));
  }

  function panelHandlu(d, planety, ja) {
    const p0 = m.wspolrzedne?.(ja.planeta);
    const odleglosc = (nazwa) => { const b = m.wspolrzedne?.(nazwa); return p0 && b ? `${liczba(Math.hypot(b.x - p0.x, b.y - p0.y))} pc` : null; };
    const tabela = (lista, trasa) => h('table.tabela.towar-tabela', h('tr', h('th', 'Planeta'), h('th', 'Cena'), h('th', `Zysk [${ck()}]`), m.trasa ? h('th', { 'aria-label': 'Trasa' }) : null),
      lista.map((p) => h('tr', h('td', linkPlanety(p.planeta), h('div.slaby.maly-tekst', odleglosc(p.planeta))), h('td', cena(p.cena)), h('td', `+${cena(Math.abs(p.zysk))}`),
        m.trasa ? h('td', h('button.przycisk.maly.drugi', { type: 'button', onclick: () => m.trasa({ ...trasa(p.planeta), tam: { towar: d.tu.towar, ilosc: 0, tryb: 'handel', oplata: 0, wlasny: false } }) }, 'Trasa')) : null)));
    // Wywozić warto tam, gdzie towar zużywają; przywozić stamtąd, gdzie go robią.
    const inne = planety.filter((p) => p !== ja).map((p) => ({ ...p, zysk: p.cena - ja.cena }));
    const wywoz = inne.filter((p) => p.zysk > 0 && p.zuz > 0).sort((x, y) => y.zysk - x.zysk).slice(0, 6);
    const przywoz = inne.filter((p) => p.zysk < 0 && p.prod > 0).sort((x, y) => x.zysk - y.zysk).slice(0, 6);
    return h('div.towar-dwa',
      ja.prod ? panel('Gdzie sprzedać towar stąd', 'Różnica cen bez kosztów lotu.', wywoz.length ? tabela(wywoz, (n) => ({ a: ja.planeta, b: n })) : h('p.slaby', 'Nigdzie nie jest drożej.')) : null,
      ja.zuz ? panel('Skąd go tu przywieźć', 'Różnica cen bez kosztów lotu.', przywoz.length ? tabela(przywoz, (n) => ({ a: n, b: ja.planeta })) : h('p.slaby', 'Nigdzie nie jest taniej.')) : null);
  }

  function panelWplywu({ tu, wycena: c }) {
    if (!c || !(tu.glebia_t > 0) || !(tu.marza_kr_t > 0)) return null;
    const poziom = c.miejsce / tu.marza_kr_t;
    const po = (t) => Math.max(CENA_MIN * c.srednia, c.srednia + tu.marza_kr_t * Math.max(POZIOM_MIN, poziom - GLEBIA_SPADEK * t / tu.glebia_t));
    // Oś do ilości, przy której cena przestaje spadać.
    const koniec = Math.max(0.5, Math.min(poziom - POZIOM_MIN, poziom + (1 - CENA_MIN) * c.srednia / tu.marza_kr_t)) / GLEBIA_SPADEK * tu.glebia_t;
    const os = podzialki(0, koniec, 4);
    os.push(os[os.length - 1] + os[1]);
    const max = os[os.length - 1], ile = os[1];
    return panel('Wycena maklera portowego', `Za partię ${tony(ile)} port zapłaci ${cena(po(ile))} ${ck()} zamiast ${cena(po(0))}.`,
      wykresLinii(Array.from({ length: 81 }, (_, i) => [max * i / 80, po(max * i / 80)]), { opis: 'Cena według wielkości partii', opisX: (t) => `${krotko(t)} ${jm()}`, opisY: cena, wys: 170, osX: os, jednostka: ' ' + ck() }));
  }

  function panelReceptur({ receptury: r, tu }) {
    if (!r.z.length && !r.do.length && !r.zrodlo?.wydobycie) return null;
    const sklad = (x) => {
      const koszt = x.sklad.reduce((s, k) => s + k.na_tone * (k.cena || 0), 0);
      return h('div.towar-receptura', h('b', x.nazwa),
        h('table.tabela.towar-tabela', h('tr', h('th', 'Surowiec'), h('th', jm() === 'szt.' ? 'Na 1 szt.' : 'Na 1 tonę'), h('th', 'Koszt tutaj')),
          x.sklad.map((s) => h('tr', h('td', linkTowaru(s.towar, s.nazwa, s.cena)), h('td', naTone(s.na_tone)), h('td', s.cena === null ? 'brak ceny' : `${cena(s.na_tone * s.cena)} kr`)))),
        x.sklad.length && x.sklad.every((s) => s.cena !== null)
          ? h('p.slaby.maly-tekst', `Surowce razem: ${cena(koszt)} kr, czyli ${procent(koszt / tu.cena_kr_t)} ceny gotowego towaru na tej planecie.`) : null);
    };
    return h('div.towar-dwa',
      panel('Z czego powstaje', null, r.z.length ? r.z.map(sklad) : h('p.slaby', r.zrodlo?.wydobycie ? 'Towar się wydobywa, nie potrzebuje surowców.' : 'Receptura jest zastrzeżona.')),
      panel('Do czego służy', null, r.do.length ? h('table.tabela.towar-tabela', h('tr', h('th', 'Wyrób'), h('th', 'Zużycie na jednostkę wyrobu')),
        r.do.map((x) => h('tr', h('td', linkTowaru(x.wyrob, x.wyrob_nazwa, x.cena)), h('td', naTone(x.sklad.find((k) => k.towar === tu.towar)?.na_tone || 0)))))
        : h('p.slaby', 'Nie ma go w żadnej jawnej recepturze.')));
  }

  wczytaj(biezace);
  return el;
}
