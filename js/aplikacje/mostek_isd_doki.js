// Doki mostka ISD: 12 pulpitów pionowych (telefonowych, mostek_isd_warstwy.js ukladTelefonu). Lewy dok — okręt: obrona
// lewej burty (LP1, LP2), kontrola uszkodzeń (LP3), sensory (LP4), grawitacja (LP5), hangar i desant (LP6). Prawy dok —
// uzbrojenie: obrona prawej burty (PP1, PP2), wyrzutnie rakiet (PP3), promienie ściągające (PP4), średnie działa (PP5),
// namierzanie (PP6).
// Okręt na ekranach rysuje się wspólnym schematem (schemat_isd.js): z góry albo od dołu.

import { h } from '../rdzen/narzedzia.js';
import { api } from '../rdzen/api.js';
import { sylwetka, nastawyKonsoli } from './konsole.js';
import { UZBROJENIE } from './pulpity_uklady.js';
import { punktyISD, naEkran, SEKCJE_ISD, DZIALKA_DOL, DZIALKA_BURTA } from './schemat_isd.js';

const ZIELONY = '#3df07a', ZOLTY = '#ffd23a', CZERWONY = '#ff4433', TEKST = '#9fe8c8', TLO = '#06121a', KADLUB = '#4d6f74';
const NS = 'http://www.w3.org/2000/svg';
const klamra = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const norm180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180;
function svg(tag, at = {}, ...dzieci) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(at)) if (v != null) e.setAttribute(k, v);
  e.append(...dzieci.filter((d) => d != null));
  return e;
}

// ------------------------------------------------------------------------------------------- schemat okrętu na ekranie
// Ekran 300 × 300: okręt długości `dl` dziobem w górę, na nim warstwy w jednostkach okrętu (px, py).
const W = 300, DL = 262;
const px = (x, dl = DL) => W / 2 + x * dl, py = (y, dl = DL) => W / 2 + y * dl;
function schemat(j, widok, warstwy, { dl = DL, kolor = KADLUB } = {}) {
  const syl = sylwetka(j.profil || 'ISD_I', kolor, 1, widok);
  syl.setAttribute('transform', `translate(${W / 2} ${W / 2}) scale(${dl})`);
  return svg('svg', { viewBox: `0 0 ${W} ${W}`, style: `width:100%;height:100%;display:block;background:${TLO}` }, syl, ...warstwy);
}
const napis = (x, y, t, at = {}) => svg('text', { x, y, fill: TEKST, 'font-size': 11, ...at }, t);
const podpis = (t) => napis(W / 2, W - 6, t, { 'text-anchor': 'middle' });   // u góry ekranu leży pasek alarmu
const opisBurt = (widok) => [napis(6, W - 8, widok === 'dol' ? 'PRAWA' : 'LEWA', { 'font-size': 9, opacity: 0.7 }),
  napis(W - 6, W - 8, widok === 'dol' ? 'LEWA' : 'PRAWA', { 'font-size': 9, opacity: 0.7, 'text-anchor': 'end' })];
const kropki = (rodzaj, widok, kolor, r = 5) => punktyISD(rodzaj, widok).map((p) => {
  const [x, y] = naEkran(p);
  return svg('circle', { cx: px(x).toFixed(1), cy: py(y).toFixed(1), r, fill: kolor, stroke: '#021008', 'stroke-width': 1 });
});

// ------------------------------------------------------------------------------------------- obrona punktowa (4 pulpity)
// Silnik walki zna działka w dwunastu piątkach (nastawy pd_wyl_lp1 … pd_srodek_pp6) i trzech grupach łuku (przód, bok,
// rufa). Pulpit prowadzi kilka piątek naraz: dziób — 1–2, burta — 3–6 (bok i rufa).
// Działka na grzbiecie rysują się pełną kropką, w rowie burty mniejszą, od spodu okręgiem.
const PD = Object.fromEntries((UZBROJENIE.ISD_I || []).filter((u) => u[1] === 'pd').map((u) => [u[0], u]));
const obrona = (b, piatki, luki) => ({ burta: b, luki,
  sekcje: piatki.map((n) => ({ kl: `${b === 'L' ? 'l' : 'p'}p${n}`, od: (b === 'L' ? 101 : 131) + 5 * (n - 1) })) });
const OBRONA = {
  LP1: obrona('L', [1, 2], ['przod_l']), LP2: obrona('L', [3, 4, 5, 6], ['bok_l', 'rufa']),
  PP1: obrona('P', [1, 2], ['przod_p']), PP2: obrona('P', [3, 4, 5, 6], ['bok_p', 'rufa']),
};
const nObr = (j, st, akcje) => nastawyKonsoli(j, st, akcje, 'Turbolasery');
const sekcjaWl = (n, s) => Math.round(n.N(`pd_wyl_${s.kl}`) * 31) !== 31;
const skupienie = (n, o) => { const v = n.N(`pd_srodek_${o.sekcje[0].kl}`); return v > 0 ? Math.round(v * 360 - 180) : null; };
const skup = (n, o, kat) => { for (const s of o.sekcje) n.ustaw(`pd_srodek_${s.kl}`, kat == null ? 0 : ((kat <= -180 ? 180 : kat) + 180) / 360); };
// wrogie klucze w zasięgu działek: kąt od dziobu i odległość, najbliższe pierwsze
const zagrozenia = (s, j, zasieg) => (s.klucze || []).filter((k) => k.strona !== j.strona && k.stan === 'w_locie' && k.x != null)
  .map((k) => ({ k, d: Math.hypot(k.x - j.x, k.y - j.y), kat: Math.round(norm180((Math.atan2(k.x - j.x, k.y - j.y) * 180) / Math.PI - (j.kurs || 0))) }))
  .filter((z) => z.d <= zasieg).sort((a, b) => a.d - b.d);
const naBurcie = (o, z) => (o.burta === 'L' ? z.kat < 0 : z.kat >= 0);
const zasiegPd = Math.max(...Object.values(PD).map((u) => u[6] || 0), 1);
const kier = (a) => [Math.sin((a * Math.PI) / 180), -Math.cos((a * Math.PI) / 180)];
function klin(cx, cy, r, od, po, at) {
  const [x1, y1] = kier(od), [x2, y2] = kier(po);
  return svg('path', { d: `M${cx.toFixed(1)} ${cy.toFixed(1)} L${(cx + x1 * r).toFixed(1)} ${(cy + y1 * r).toFixed(1)} `
    + `A${r} ${r} 0 ${po - od > 180 ? 1 : 0} 1 ${(cx + x2 * r).toFixed(1)} ${(cy + y2 * r).toFixed(1)} Z`, ...at });
}

function ekranObrony(o, j, s, st, akcje) {
  const n = nObr(j, st, akcje), srodek = skupienie(n, o), dl = 225, R = 62;
  const warstwy = [], czynne = o.sekcje.filter((x) => sekcjaWl(n, x)).length;
  o.sekcje.forEach((sek, i) => {
    const dz = [0, 1, 2, 3, 4].map((k) => PD[sek.od + k]).filter(Boolean), wl = sekcjaWl(n, sek);
    if (!dz.length) return;
    const cx = px(dz.reduce((a, u) => a + u[2], 0) / dz.length, dl), cy = py(dz.reduce((a, u) => a + u[3], 0) / dz.length, dl);
    const pol = Math.min(179, (dz[0][5] ?? 90) * (0.5 + n.N(`pd_kat_${o.luki[Math.floor(i / 2)]}`)));   // łuk jak w silniku walki
    warstwy.push(klin(cx, cy, R, dz[0][4] - pol, dz[0][4] + pol, { fill: wl ? '#3df07a1c' : 'none', stroke: wl ? '#3df07a77' : '#33433b', 'stroke-width': 1 }));
    for (const u of dz) {
      const kol = wl ? ZIELONY : '#46554e', spod = DZIALKA_DOL.has(u[0]);
      warstwy.push(svg('circle', { cx: px(u[2], dl).toFixed(1), cy: py(u[3], dl).toFixed(1), r: spod ? 3 : DZIALKA_BURTA.has(u[0]) ? 2.2 : 3.2, fill: spod ? TLO : kol, stroke: spod ? kol : '#021008', 'stroke-width': spod ? 1.4 : 0.6 }));
    }
    const [nx, ny] = kier(dz[0][4]);   // numer sekcji w stożku ognia, poza kadłubem
    warstwy.push(napis(cx + nx * R * 0.82, cy + ny * R * 0.82 + 4, String(i + 1), { 'font-size': 13, fill: wl ? '#eafff4' : '#7d8f86', 'text-anchor': 'middle' }));
  });
  if (srodek != null) warstwy.push(klin(W / 2, W / 2, 140, srodek - 30, srodek + 30, { fill: '#ffd23a14', stroke: ZOLTY, 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }));
  // zagrożenia: znaczniki na obwodzie w kierunku klucza; ciemne — po drugiej burcie
  const zagr = zagrozenia(s, j, zasiegPd), moje = zagr.filter((z) => naBurcie(o, z)).length;
  for (const z of zagr) {
    const [x, y] = kier(z.kat);
    warstwy.push(svg('circle', { cx: (W / 2 + x * 138).toFixed(1), cy: (W / 2 + y * 138).toFixed(1), r: 4.5, fill: naBurcie(o, z) ? CZERWONY : '#8a3a32' }));
  }
  warstwy.push(napis(W - 6, W - 8, `DZIAŁKA ${czynne * 5} / ${o.sekcje.length * 5}`, { 'text-anchor': 'end' }),
    napis(W - 6, 14, srodek == null ? 'BEZ SKUPIENIA' : `SKUPIENIE ${srodek}°`, { 'text-anchor': 'end', fill: srodek == null ? TEKST : ZOLTY }),
    napis(6, W - 8, `CELE W ZASIĘGU ${moje}`, { fill: moje ? '#ff8a7a' : TEKST }));
  const e = schemat(j, 'gora', warstwy, { dl });
  e.style.cursor = 'crosshair';
  e.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const r = e.getBoundingClientRect(), x = ((ev.clientX - r.left) / r.width) * W - W / 2, y = ((ev.clientY - r.top) / r.height) * W - W / 2;
    skup(n, o, Math.hypot(x, y) < 20 ? null : Math.round((Math.atan2(x, -y) * 180) / Math.PI));
  });
  return e;
}

// ------------------------------------------------------------------------------------------- hangar i desant (LP6)
// Stan desantu z serwera (api/desant.php), odczyt co 10 s, tylko gdy pulpit jest na ekranie.
const desant = { okret: null, d: null, blad: '', t: 0, wToku: false, wybrany: 0, roznica: 0 };
const ODCZYT_DESANTU_MS = 10000;
function stanDesantu(akcje, teraz = false) {
  const okret = akcje.okretId;
  if (!okret) return null;
  if (desant.okret !== okret) Object.assign(desant, { okret, d: null, blad: '', t: 0, wybrany: 0 });
  if (!desant.wToku && (teraz || Date.now() - desant.t > ODCZYT_DESANTU_MS)) {
    desant.wToku = true;
    desant.t = Date.now();
    api('desant_stan', undefined, { okret }).then((d) => {
      if (desant.okret !== okret) return;
      desant.d = d?.sentinele ? d : null;
      desant.blad = desant.d ? '' : 'Ten okręt nie ma hangaru Sentineli.';
      if (d?.teraz) desant.roznica = d.teraz - Date.now() / 1000;
    }).catch((e) => { if (desant.okret === okret && !desant.d) desant.blad = e.message || 'Brak danych hangaru.'; })
      .finally(() => { desant.wToku = false; akcje.odswiez(); });
  }
  return desant.d;
}
const zegar = (s) => {
  const t = Math.max(0, Math.ceil(s)), g = Math.floor(t / 3600);
  return `${g ? `${g}:` : ''}${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};
const OPIS_DESANTU = { w_locie: 'LĄDUJE', na_powierzchni: 'NA PLANECIE', powrot: 'WRACA' };
function opisSentinela(x) {
  const t = Date.now() / 1000 + desant.roznica;
  return `${OPIS_DESANTU[x.stan] || x.stan}${x.stan === 'w_locie' ? ` ${zegar(x.ladowanie - t)}` : x.stan === 'powrot' && x.powrot ? ` ${zegar(x.powrot.do - t)}` : ''}`;
}
const wybranyDesant = (d) => (d?.desanty?.length ? d.desanty[((desant.wybrany % d.desanty.length) + d.desanty.length) % d.desanty.length] : null);
const tekst = (...w) => h('div.isd-tekst-ekranu', { style: 'padding:30px 6px 6px;font-size:14px;line-height:1.45' }, ...w);
const wiersz = (a, b, kolor) => h('div', { style: `display:flex;justify-content:space-between;gap:8px;${kolor ? `color:${kolor}` : ''}` }, h('span', a), h('span', b));
function ekranHangaru(j, s, akcje) {
  const d = stanDesantu(akcje), wyb = wybranyDesant(d), wlasne = (s.klucze || []).filter((k) => k.strona === j.strona && !k.ai);
  const n = (...stany) => wlasne.filter((k) => stany.includes(k.stan)).length;
  const naglowek = (t, styl = '') => h('b', { style: `display:block;color:#eafff4;${styl}` }, t);
  const sentinele = !akcje.okretId ? [h('div', 'Desant działa tylko na prawdziwym okręcie, nie w symulacji.')]
    : !d ? [h('div', desant.blad || 'Łączenie z hangarem…')]
      : [wiersz('w hangarze', `${d.sentinele.w_hangarze} / ${d.sentinele.razem}`, d.sentinele.w_hangarze ? ZIELONY : ZOLTY),
        wiersz('planeta', d.planeta?.nazwa || 'brak'), ...(d.odmowa ? [h('div', { style: `color:${ZOLTY}` }, d.odmowa)] : []),
        ...d.desanty.map((x) => wiersz(`${x === wyb ? '▸ ' : ''}${x.nazwa}`, opisSentinela(x), x === wyb ? '#eafff4' : null))];
  return tekst(naglowek('SENTINELE'), ...sentinele, naglowek('KLUCZE MYŚLIWCÓW', 'margin-top:10px'),
    wiersz('w hangarze', String(n('hangar', 'gotowy'))), wiersz('w locie', String(n('w_locie', 'powrot'))));
}

// ------------------------------------------------------------------------------------------- kadłub (LP3) i pole grawitacji (LP5)
const kolStanu = (v) => (v >= 75 ? ZIELONY : v >= 40 ? ZOLTY : CZERWONY);
const wielokat = (p, widok) => p.map(([x, y]) => `${px(widok === 'dol' ? -x : x).toFixed(1)},${py(y).toFixed(1)}`).join(' ');
function warstwySekcji(j, widok, opis) {
  const obrys = { 'text-anchor': 'middle', stroke: TLO, 'stroke-width': 2.5, 'paint-order': 'stroke' };
  return Object.entries(SEKCJE_ISD).filter(([, [wid]]) => wid === widok).flatMap(([kod, [, wiel, [tx, ty], nazwa]]) => {
    const o = opis(j.sekcje?.[kod]), x = px(widok === 'dol' ? -tx : tx), y = py(ty);
    return [svg('polygon', { points: wielokat(wiel, widok), fill: o.kolor, 'fill-opacity': 0.28, stroke: o.kolor, 'stroke-width': 1.5 }),
      napis(x, y, nazwa, { ...obrys, 'font-size': 9, fill: '#eafff4' }), napis(x, y + 12, o.tekst, { ...obrys, 'font-size': 12, fill: '#ffffff' })];
  });
}
// Ekipy napraw: waga 0…1 (nastawy nap_*) pokazana kropkami 0–3; klawisz i dotyk sekcji dokładają ekipę (0 → 3 → 0).
const nUszk = (j, st, akcje) => nastawyKonsoli(j, st, akcje, 'Kontrola uszkodzeń');
const ekip = (n, k) => Math.round(n.N(`nap_${k}`) * 3);
const dolozEkipe = (n, k) => n.ustaw(`nap_${k}`, ((ekip(n, k) + 1) % 4) / 3);
const kropkiEkip = (i) => '●'.repeat(i) + '○'.repeat(3 - i);
function ekranKadluba(j, widok, st, akcje) {
  const n = nUszk(j, st, akcje), obrys = { 'text-anchor': 'middle', stroke: TLO, 'stroke-width': 2.5, 'paint-order': 'stroke' };
  const sekcje = Object.entries(SEKCJE_ISD).filter(([, [wid]]) => wid === widok);
  const e = schemat(j, widok, [...warstwySekcji(j, widok, (v = 100) => ({ kolor: kolStanu(v), tekst: `${Math.round(v)}%` })),
    ...sekcje.flatMap(([kod, [, wiel, [tx, ty]]]) => {
      const x = px(widok === 'dol' ? -tx : tx), y = py(ty), i = ekip(n, kod);
      return [n.N(`grodz_${kod}`) >= 0.5 ? svg('polygon', { points: wielokat(wiel, widok), fill: 'none', stroke: '#eafff4', 'stroke-width': 2.5, 'stroke-dasharray': '6 4' }) : null,
        i ? napis(x, y + 23, kropkiEkip(i), { ...obrys, 'font-size': 10, fill: ZOLTY }) : null];
    }), ...opisBurt(widok), podpis('STAN KADŁUBA')].filter(Boolean));
  e.style.cursor = 'pointer';
  e.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const r = e.getBoundingClientRect(), x = (((ev.clientX - r.left) / r.width) * W - W / 2) / DL, y = (((ev.clientY - r.top) / r.height) * W - W / 2) / DL;
    const naj = sekcje.map(([kod, [, , [tx, ty]]]) => [kod, Math.hypot((widok === 'dol' ? -tx : tx) - x, ty - y)]).sort((p1, p2) => p1[1] - p2[1])[0];
    if (naj && naj[1] < 0.2) dolozEkipe(n, naj[0]);
  });
  return e;
}
function ekranSystemow(j, s, st, akcje) {
  const n = nUszk(j, st, akcje), gen = j.generatory || [], pol = Math.max(1, Math.floor(gen.length / 2)), tik = s.tik ?? 0;
  const zyly = (g) => { const m = g.reduce((a, x) => a + (x.martwe || 0), 0), r = g.reduce((a, x) => a + (x.n || 0), 0); return r ? `${m} / ${r}` : '—'; };
  const jony = (k) => { const z = Math.ceil(n.N(k) - tik); return z > 0 ? `pół mocy ${z} s` : 'sprawne'; };
  const naglowek = (x, styl = '') => h('b', { style: `display:block;color:#eafff4;${styl}` }, x);
  const suma = EKIPY.reduce((a, [k]) => a + ekip(n, k), 0), walka = Object.keys(j.sekcje || {}).length > 0;
  return tekst(naglowek('MARTWE ŻYŁY OSŁON'), wiersz('lewy generator', zyly(gen.slice(0, pol))), wiersz('prawy generator', zyly(gen.slice(pol))),
    naglowek('SYSTEMY', 'margin-top:10px'), wiersz('silniki', jony('jon_silniki_do')), wiersz('broń', jony('jon_bron_do')),
    wiersz('ciepło rdzenia', `${Math.round(j.cieplo || 0)}`, (j.cieplo || 0) >= 60 ? ZOLTY : null),
    naglowek('EKIPY', 'margin-top:10px'), ...(suma ? EKIPY.filter(([k]) => ekip(n, k)).map(([k, opis]) => wiersz(opis, `${Math.round((100 * ekip(n, k)) / Math.max(3, suma))}%`)) : [h('div', 'wszystkie czekają')]),
    walka ? null : h('div', { style: `color:${ZOLTY};margin-top:10px` }, 'Ekipy naprawiają w bitwie. Poza nią — stocznia.'));
}
const EKIPY = [['dziob', 'dziób', 'DZIÓB'], ['burta_l', 'lewa burta', 'LEWA\nBURTA'], ['burta_p', 'prawa burta', 'PRAWA\nBURTA'], ['nadbudowka', 'nadbudówka', 'NAD-\nBUDÓWKA'],
  ['rufa', 'rufa', 'RUFA'], ['hangar', 'hangar', 'HANGAR'], ['oslony', 'żyły osłon', 'ŻYŁY\nOSŁON'], ['systemy', 'systemy', 'SYSTEMY']];
function ekranPola(j, st, akcje) {
  const { N } = nastawyKonsoli(j, st, akcje, 'Grawitacja'), slabe = N('grav_zasil') < 0.3 && N('sync_grav_reak') < 0.5;
  const g = 2 * klamra(N('pole'), N('pole_min'), N('pole_max')) * (slabe ? 0.7 : 1);
  return schemat(j, 'gora', [...warstwySekcji(j, 'gora', (v = 100) => {
    const gs = g * (v > 25 ? 1 : 0.6), r = Math.abs(gs - 1);
    return { kolor: r < 0.15 ? ZIELONY : r < 0.4 ? ZOLTY : CZERWONY, tekst: `${gs.toFixed(2).replace('.', ',')} g` };
  }), podpis('POLE POKŁADOWE'), slabe ? napis(W - 6, 14, 'SŁABE ZASILANIE', { 'text-anchor': 'end', fill: ZOLTY }) : null]);
}

// ------------------------------------------------------------------------------------------- namierzanie (PP6)
// Cel: wskazany okręt (cel_ognia — ten sam co na radarze i w kontroli ognia), bez wskazania najbliższy. Sekcje celu liczą
// się alfabetycznie (nastawa nam_sekcja = nr / 10), jak w silniku walki.
const nNam = (j, st, akcje) => nastawyKonsoli(j, st, akcje, 'Namierzanie');
const wrogowie = (s, j) => (s.jednostki || []).filter((x) => x.strona !== j.strona && x.stan === 'w_bitwie')
  .map((x) => ({ x, d: Math.hypot(x.x - j.x, x.y - j.y) })).sort((a, b) => a.d - b.d);
const celNam = (s, j) => { const w = wrogowie(s, j); return w.find((c) => c.x.nr_jednostki === j.cel_ognia) || w[0] || null; };
const sekcjeCelu = (c) => Object.keys(c?.x.sekcje || {}).sort();
const wybranaSekcja = (n, c) => sekcjeCelu(c)[Math.round(n.N('nam_sekcja') * 10) - 1] || null;
const celujW = (n, c, kod) => n.ustaw('nam_sekcja', kod ? (sekcjeCelu(c).indexOf(kod) + 1) / 10 : 0);
const jakosc = (n, c) => (c && n.N('nam_tryb') >= 0.5 && Math.round(n.N('nam_na')) === c.x.nr_jednostki ? n.N('nam_jakosc') : 0);
const NAZWY_SEKCJI = { dziob: 'DZIÓB', burta_l: 'LEWA', burta_p: 'PRAWA', nadbudowka: 'NADBUDÓWKA', rufa: 'RUFA', hangar: 'HANGAR', calosc: 'KADŁUB' };
const MIEJSCA_SEKCJI = { dziob: [0, -0.3], burta_l: [-0.14, 0.12], burta_p: [0.14, 0.12], nadbudowka: [0, 0.22], rufa: [0, 0.4], hangar: [0, -0.06], calosc: [0, 0.05] };
const brakCelu = (t) => svg('svg', { viewBox: `0 0 ${W} ${W}`, style: `width:100%;height:100%;display:block;background:${TLO}` }, napis(W / 2, W / 2, t, { 'text-anchor': 'middle', 'font-size': 14 }));
const kmDo = (d) => `${Math.round(d * 10000).toLocaleString('pl-PL')} km`;
function ekranCelu(j, s, st, akcje) {
  const c = celNam(s, j), n = nNam(j, st, akcje);
  if (!c) return brakCelu('BRAK CELU');
  const wyb = wybranaSekcja(n, c), kody = sekcjeCelu(c).filter((k) => MIEJSCA_SEKCJI[k]), obrys = { 'text-anchor': 'middle', stroke: TLO, 'stroke-width': 2.5, 'paint-order': 'stroke' };
  const e = schemat(c.x, 'gora', [...kody.flatMap((k) => {
    const [sx, sy] = MIEJSCA_SEKCJI[k], x = px(sx), y = py(sy), v = c.x.sekcje[k], kol = kolStanu(v);
    return [svg('circle', { cx: x, cy: y, r: 19, fill: kol, 'fill-opacity': 0.22, stroke: k === wyb ? '#ffffff' : kol, 'stroke-width': k === wyb ? 3 : 1.2 }),
      napis(x, y - 2, NAZWY_SEKCJI[k], { ...obrys, 'font-size': 8, fill: '#eafff4' }), napis(x, y + 10, `${Math.round(v)}%`, { ...obrys, 'font-size': 11, fill: '#ffffff' })];
  }), napis(W / 2, W - 6, (c.x.nazwa || 'CEL').toUpperCase(), { 'text-anchor': 'middle' }), napis(6, W - 22, kmDo(c.d)),
  napis(W - 6, W - 22, wyb ? `CEL: ${NAZWY_SEKCJI[wyb]}` : 'CAŁY KADŁUB', { 'text-anchor': 'end', fill: wyb ? ZOLTY : TEKST })]);
  e.style.cursor = 'crosshair';
  e.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const r = e.getBoundingClientRect(), x = (((ev.clientX - r.left) / r.width) * W - W / 2) / DL, y = (((ev.clientY - r.top) / r.height) * W - W / 2) / DL;
    const naj = kody.map((k) => [k, Math.hypot(MIEJSCA_SEKCJI[k][0] - x, MIEJSCA_SEKCJI[k][1] - y)]).sort((a, b) => a[1] - b[1])[0];
    if (naj && naj[1] < 0.12) celujW(n, c, naj[0] === wyb ? null : naj[0]);
  });
  return e;
}
function ekranNamiaru(j, s, st, akcje) {
  const c = celNam(s, j), n = nNam(j, st, akcje), q = jakosc(n, c), wl = n.N('nam_tryb') >= 0.5;
  if (!c) return brakCelu('BRAK CELU');
  const auto = n.N('nam_auto') >= 0.5, opt = n.N('nam_opt'), moje = auto ? opt : n.N('nam_wyprz'), kol = q >= 0.7 ? ZIELONY : q >= 0.35 ? ZOLTY : CZERWONY;
  const R = 92, skala = (v) => 30 + v * 240, obwod = 2 * Math.PI * R, cx = W / 2, cy = 138;
  // celownik ściska się wraz z jakością; kreska celownika odchodzi od celu o błąd wyprzedzenia
  const blad = (moje - opt) * 150, ramka = 74 - 44 * q;
  return svg('svg', { viewBox: `0 0 ${W} ${W}`, style: `width:100%;height:100%;display:block;background:${TLO}` },
    svg('circle', { cx, cy, r: R, fill: 'none', stroke: '#1d4238', 'stroke-width': 7 }),
    svg('circle', { cx, cy, r: R, fill: 'none', stroke: kol, 'stroke-width': 7, 'stroke-dasharray': `${(obwod * q).toFixed(1)} ${obwod.toFixed(1)}`, transform: `rotate(-90 ${cx} ${cy})` }),
    svg('path', { d: `M${cx} ${cy - 9} L${cx + 7} ${cy + 8} L${cx} ${cy + 4} L${cx - 7} ${cy + 8} Z`, fill: CZERWONY, transform: `rotate(${((c.x.kurs || 0) - (j.kurs || 0)).toFixed(1)} ${cx} ${cy})` }),
    ...(wl ? [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => svg('path', { fill: 'none', stroke: '#eafff4', 'stroke-width': 2,
      d: `M${(cx + blad + a * ramka).toFixed(1)} ${(cy + b * (ramka - 14)).toFixed(1)} v${b * 14} h${-a * 14}` })) : []),
    napis(cx, cy + 62, `${Math.round(q * 100)}%`, { 'text-anchor': 'middle', 'font-size': 20, fill: kol }),
    svg('line', { x1: 30, x2: 270, y1: 252, y2: 252, stroke: '#2c5a4d', 'stroke-width': 3 }),
    svg('rect', { x: skala(opt) - 9, y: 244, width: 18, height: 16, fill: 'none', stroke: ZIELONY, 'stroke-width': 1.5 }),
    svg('line', { x1: skala(moje), x2: skala(moje), y1: 242, y2: 262, stroke: ZOLTY, 'stroke-width': 3 }),
    napis(W / 2, 278, auto ? 'WYPRZEDZENIE: AUTOMAT' : 'WYPRZEDZENIE', { 'text-anchor': 'middle', 'font-size': 10 }),
    napis(W / 2, W - 6, wl ? (c.x.nazwa || 'CEL').toUpperCase() : 'NAMIERZANIE WYŁĄCZONE', { 'text-anchor': 'middle', fill: wl ? TEKST : ZOLTY }));
}

// ------------------------------------------------------------------------------------------- rakiety (PP3)
// Wyrzutnie 1–3 na grzbiecie, 4–6 od spodu (kolejność od dziobu). Pusk tylko w bitwie, do okrętu z namiarem z PP6.
const RAK = { namiar: 0.3, zasieg: 40, wyrzutnie: 6, zapas: 4 };   // jak silnik walki (rakiety_*)
const POMARANCZ = '#ffa000', ROZ = '#ff20d7', BRON = '#ff5040';
const nRak = (j, st, akcje) => nastawyKonsoli(j, st, akcje, 'Rakiety');
const stanWyrzutni = (n, s, i) => {
  const zapas = Math.round(n.N(`rak_zapas_${i}`)), za = Math.ceil(n.N(`rak_do_${i}`) - (s.tik ?? 0)), uzbr = n.N(`rak_w${i}`) >= 0.5;
  return { zapas, za: Math.max(0, za), uzbr, gotowa: uzbr && zapas > 0 && za <= 0 };
};
const opisWyrzutni = (w) => (!w.zapas ? 'PUSTA' : w.za ? `ŁADUJE ${w.za} s` : w.uzbr ? 'GOTOWA' : 'ODŁĄCZONA');
const wyrzutnie = (n, s) => Array.from({ length: RAK.wyrzutnie }, (x, i) => stanWyrzutni(n, s, i + 1));
const obrysNapisu = { 'text-anchor': 'middle', stroke: TLO, 'stroke-width': 2.5, 'paint-order': 'stroke' };
const naEkranie = (zawartosc) => svg('svg', { viewBox: `0 0 ${W} ${W}`, style: `width:100%;height:100%;display:block;background:${TLO}` }, ...zawartosc);
function ekranWyrzutni(j, s, st, akcje) {
  const n = nRak(j, st, akcje), lista = wyrzutnie(n, s), dl = 168;
  const polowa = (widok, x0, od) => {
    const syl = sylwetka(j.profil || 'ISD_I', KADLUB, 1, widok);
    syl.setAttribute('transform', `translate(${x0} 150) scale(${dl})`);
    return [syl, napis(x0, 40, widok === 'gora' ? 'GRZBIET' : 'SPÓD', { 'text-anchor': 'middle', 'font-size': 10 }),
      ...punktyISD('rakiety', widok).flatMap((p, i) => {
        const [x, y] = naEkran(p), w = lista[od + i], cx = x0 + x * dl, cy = 150 + y * dl, kol = w.gotowa ? ZIELONY : w.zapas && w.uzbr ? ZOLTY : w.zapas ? '#7d8f86' : CZERWONY;
        return [svg('circle', { cx, cy, r: 11, fill: TLO, stroke: kol, 'stroke-width': 2.5 }), napis(cx, cy + 4, String(od + i + 1), { 'text-anchor': 'middle', fill: '#eafff4' }),
          napis(cx, cy + 25, opisWyrzutni(w), { ...obrysNapisu, 'font-size': 9, fill: kol }),
          napis(cx, cy + 37, '▮'.repeat(w.zapas) + '▯'.repeat(Math.max(0, RAK.zapas - w.zapas)), { ...obrysNapisu, 'font-size': 9, fill: POMARANCZ })];
      })];
  };
  return naEkranie([...polowa('gora', 78, 0), ...polowa('dol', 222, 3), podpis(`GOTOWE WYRZUTNIE ${lista.filter((w) => w.gotowa).length} / ${RAK.wyrzutnie}`)]);
}
const salwa = (n, s) => (n.N('rak_lot_ile') > 0 ? { ile: Math.round(n.N('rak_lot_ile')), za: Math.max(0, Math.ceil(n.N('rak_lot_do') - (s.tik ?? 0))) } : null);
// Powód, dla którego pusk by nie wyszedł (jak silnik walki); null — można strzelać.
function przeszkodaPusku(j, s, n) {
  const c = celNam(s, j);
  if (!c) return 'brak celu';
  if (jakosc(n, c) < RAK.namiar) return 'brak namiaru 30% (PP6)';
  if (c.d > RAK.zasieg) return 'cel za daleko';
  if (salwa(n, s)) return 'poprzednia salwa w locie';
  return wyrzutnie(n, s).some((w) => w.gotowa) ? null : 'żadna wyrzutnia nie jest gotowa';
}
function ekranSalwy(j, s, st, akcje) {
  const c = celNam(s, j), n = nRak(j, st, akcje);
  if (!c) return brakCelu('BRAK CELU');
  const q = jakosc(n, c), lot = salwa(n, s), powod = przeszkodaPusku(j, s, n), czas = Math.max(3, c.d / 1.5), post = lot ? klamra(1 - lot.za / czas) : 0;
  const pasek = (y, v, prog, kol) => [svg('rect', { x: 30, y, width: 240, height: 10, fill: '#12302a' }), svg('rect', { x: 30, y, width: (240 * klamra(v)).toFixed(1), height: 10, fill: kol }),
    prog == null ? null : svg('line', { x1: 30 + 240 * prog, x2: 30 + 240 * prog, y1: y - 4, y2: y + 14, stroke: '#eafff4', 'stroke-width': 2 })].filter(Boolean);
  return naEkranie([napis(W / 2, 54, (c.x.nazwa || 'CEL').toUpperCase(), { 'text-anchor': 'middle', 'font-size': 13, fill: '#eafff4' }),
    napis(30, 86, 'NAMIAR'), napis(270, 86, `${Math.round(q * 100)}%`, { 'text-anchor': 'end' }), ...pasek(94, q, RAK.namiar, q >= RAK.namiar ? ZIELONY : CZERWONY),
    napis(30, 132, 'ODLEGŁOŚĆ'), napis(270, 132, kmDo(c.d), { 'text-anchor': 'end' }), ...pasek(140, c.d / RAK.zasieg, null, c.d <= RAK.zasieg ? ZIELONY : CZERWONY),
    svg('line', { x1: 40, x2: 260, y1: 198, y2: 198, stroke: '#2c5a4d', 'stroke-width': 2, 'stroke-dasharray': '4 5' }),
    svg('path', { d: 'M40 188 L52 198 L40 208 Z', fill: ZIELONY }), svg('circle', { cx: 260, cy: 198, r: 7, fill: 'none', stroke: CZERWONY, 'stroke-width': 2.5 }),
    ...(lot ? Array.from({ length: lot.ile }, (x, i) => svg('circle', { cx: 52 + 200 * post, cy: 198 + (i - (lot.ile - 1) / 2) * 7, r: 3, fill: POMARANCZ })) : []),
    napis(W / 2, 242, lot ? `RAKIETY W LOCIE ${lot.ile}, TRAFIENIE ZA ${lot.za} s` : powod ? powod.toUpperCase() : 'GOTOWE DO ODPALENIA', { 'text-anchor': 'middle', fill: lot ? POMARANCZ : powod ? ZOLTY : ZIELONY }),
    podpis(n.N('rak_glow') >= 0.5 ? 'GŁOWICE JONOWE' : 'GŁOWICE UDERZENIOWE')]);
}

// ------------------------------------------------------------------------------------------- promienie ściągające (PP4)
const PROM = { okret: 12, klucz: 6 };   // zasięgi jak w silniku walki (promien_zasieg*)
const nProm = (j, st, akcje) => nastawyKonsoli(j, st, akcje, 'Promienie ściągające');
const wrogieKlucze = (s, j) => (s.klucze || []).filter((k) => k.strona !== j.strona && k.stan === 'w_locie' && k.x != null && k.maszyny > 0)
  .map((x) => ({ x, d: Math.hypot(x.x - j.x, x.y - j.y) })).sort((a, b) => a.d - b.d);
// Co weźmie wiązka: chwycony obiekt (nastawa prom_na; klucz: nr + 1000), inaczej najbliższy w zasięgu.
function celPromienia(j, s, n) {
  const na = Math.round(n.N('prom_na')), klucz = n.N('prom_cel') >= 0.5;
  const lista = klucz ? wrogieKlucze(s, j) : wrogowie(s, j), zasieg = klucz ? PROM.klucz : PROM.okret, znak = (c) => (klucz ? c.x.nr + 1000 : c.x.nr_jednostki);
  const c = lista.find((k) => na > 0 && znak(k) === na) || (klucz ? lista[0] : celNam(s, j));
  return c ? { ...c, klucz, zasieg, nazwa: klucz ? `KLUCZ ${c.x.nr}` : (c.x.nazwa || 'OKRĘT').toUpperCase(), chwyt: znak(c) === na ? n.N('prom_uchwyt') : 0 } : null;
}
const wiazki = (n) => (n.N('prom_l') >= 0.5 ? 1 : 0) + (n.N('prom_p') >= 0.5 ? 1 : 0);
function ekranChwytu(j, s, st, akcje) {
  const n = nProm(j, st, akcje), c = celPromienia(j, s, n);
  if (!c) return brakCelu('BRAK CELU');
  const w = c.d <= c.zasieg, kol = c.chwyt >= 0.7 ? ZIELONY : c.chwyt > 0 ? ZOLTY : '#46554e', y = 205 - 135 * klamra(c.d / c.zasieg), cx = W / 2;
  const promien = (x, k) => (n.N(k) >= 0.5 && w ? svg('path', { d: `M${cx + x} 226 L${cx - 13} ${y} L${cx + 13} ${y} Z`, fill: ROZ, 'fill-opacity': (0.1 + 0.35 * c.chwyt).toFixed(2), stroke: ROZ, 'stroke-width': 1 }) : null);
  return naEkranie([svg('line', { x1: 60, x2: 240, y1: 70, y2: 70, stroke: '#2c5a4d', 'stroke-dasharray': '4 5' }), napis(240, 62, `ZASIĘG ${kmDo(c.zasieg)}`, { 'text-anchor': 'end', 'font-size': 10 }),
    promien(-26, 'prom_l'), promien(26, 'prom_p'), svg('path', { d: `M${cx - 60} 246 L${cx - 26} 224 L${cx + 26} 224 L${cx + 60} 246 Z`, fill: KADLUB }),
    svg('circle', { cx, cy: y, r: c.klucz ? 7 : 13, fill: TLO, stroke: CZERWONY, 'stroke-width': 2.5 }), napis(cx + 20, y + 4, c.nazwa, { fill: '#eafff4' }), napis(cx + 20, y + 18, kmDo(c.d), { 'font-size': 10 }),
    svg('rect', { x: 30, y: 262, width: 240, height: 8, fill: '#12302a' }), svg('rect', { x: 30, y: 262, width: (240 * klamra(c.chwyt)).toFixed(1), height: 8, fill: kol }),
    podpis(!wiazki(n) ? 'WIĄZKI WYŁĄCZONE' : w ? `CHWYT ${Math.round(c.chwyt * 100)}%` : 'CEL POZA ZASIĘGIEM')].filter(Boolean));
}
function ekranWiazek(j, st, akcje) {
  const n = nProm(j, st, akcje);
  return schemat(j, 'dol', [...punktyISD('promien', 'dol').flatMap((p) => {
    const [x, y] = naEkran(p), wl = n.N(p.x < 0 ? 'prom_l' : 'prom_p') >= 0.5, cx = px(x), cy = py(y);
    return [wl ? svg('circle', { cx, cy, r: 13, fill: ROZ, 'fill-opacity': 0.25 }) : null, svg('circle', { cx, cy, r: 6.5, fill: wl ? ROZ : '#46554e', stroke: '#021008' })].filter(Boolean);
  }), ...opisBurt('dol'), podpis(`WIĄZKI ${wiazki(n)} / 2`)]);
}

// ------------------------------------------------------------------------------------------- średnie działa (PP5)
const SRED = { okret: 20, klucz: 8 };   // zasięgi jak w silniku walki (srednie_zasieg*)
const nSred = (j, st, akcje) => nastawyKonsoli(j, st, akcje, 'Średnie działa');
const trybSrednich = (n) => Math.round(n.N('sr_tryb') * 2);   // 0 wstrzymane, 1 klucze, 2 okręty
const celeSrednich = (j, s, n) => { const o = trybSrednich(n) === 2; return (o ? wrogowie(s, j) : wrogieKlucze(s, j)).filter((c) => c.d <= (o ? SRED.okret : SRED.klucz)); };
function ekranSrednich(j, s, widok, st, akcje) {
  const n = nSred(j, st, akcje), tryb = trybSrednich(n), wl = tryb > 0 && n.N(widok === 'gora' ? 'sr_gora' : 'sr_dol') >= 0.5, dl = 225, tu = punktyISD('laser', widok);
  return schemat(j, widok, [...tu.map((p) => { const [x, y] = naEkran(p); return svg('circle', { cx: px(x, dl).toFixed(1), cy: py(y, dl).toFixed(1), r: 5, fill: wl ? BRON : '#46554e', stroke: '#021008' }); }),
    ...celeSrednich(j, s, n).slice(0, 12).map((c) => {
      const [x, y] = kier(norm180((Math.atan2(c.x.x - j.x, c.x.y - j.y) * 180) / Math.PI - (j.kurs || 0)));
      return svg('circle', { cx: (W / 2 + (widok === 'dol' ? -x : x) * 132).toFixed(1), cy: (W / 2 + y * 132).toFixed(1), r: tryb === 2 ? 7 : 4.5, fill: CZERWONY });
    }), ...opisBurt(widok), napis(W - 6, W - 24, ['OGIEŃ WSTRZYMANY', 'OGIEŃ: KLUCZE', 'OGIEŃ: OKRĘTY'][tryb], { 'text-anchor': 'end', fill: tryb ? ZIELONY : ZOLTY }),
    podpis(`DZIAŁA ${wl ? tu.length : 0} / ${tu.length}`)], { dl });
}

// ------------------------------------------------------------------------------------------- definicje
// element: [kod, rodzaj, opis, napis, barwa]; wiązanie: początek tekstu elementu starej konsoli albo funkcja (j, s, w, akcje, st)
export const PULPITY_DOKOW = {}, WIAZANIA_DOKOW = {};
const el = (lista) => lista.map(([kod, r, opis, nap, barwa], i) => ({ kod, r, opis, strefa: { t: 'rect', x: i * 10, y: 0, w: 10, h: 10, rx: 0 },
  ...(r === 'ekran' ? { dotyk: 1, ...(nap ? { ekranNazwa: nap } : {}) } : nap ? { napis: nap } : {}), ...(barwa ? { barwa } : {}) }));
function pulpit(id, nazwa, elementy, e, konsole = []) {
  PULPITY_DOKOW[id] = { id, nazwa, miejsce: `${id[0] === 'L' ? 'lewy' : 'prawy'} dok · ${id[2]}`, elementy: el(elementy) };
  WIAZANIA_DOKOW[id] = { konsole, e };
}

// Obrona: LP1, LP2, PP1, PP2
// Rzędy pod ekranem (mostek_isd_warstwy.js ukladTelefonu, `wiersze`); `_` — pole pod suwakiem albo puste
const _ = null;
const WIERSZE = {
  DZIOB: [['S1', 'K1', 'K2', 'A1'], [_, 'K6', 'K7', 'A2'], ['K5', 'R1']],
  BURTA: [['S1', 'S2', 'K1', 'K2'], [_, _, 'K3', 'K4'], ['K5', 'K6', 'K7'], ['A1', 'A2', 'R1', 'R2']],
  LP3: [['K1', 'K2', 'K3', 'K4', '@E1'], ['K5', 'K6', 'K7', 'K8', '@E2'], ['T1', 'T2', 'T3', 'K9', '@E3'], ['T4', 'T5', 'T6', 'K10', 'R1']],
  PP3: [['K1', 'K2', 'K3', '@E1'], ['K4', 'K5', 'K6', '@E2'], ['K7', 'K8', 'A1', 'A2'], ['R1']],
  PP4: [['S1', 'K1', 'K2', '@E1'], [_, 'K3', 'K4', '@E2'], ['K5', 'K6', 'A1', 'A2'], ['R1']],
  PP5: [['S1', 'S2', 'K1', '@E1'], [_, _, 'K2', '@E2'], ['K3', 'K4', 'K5'], ['A1', 'A2', 'R1']],
  PP6: [['S1', 'S2', 'K1', '@E1'], [_, _, 'K4', '@E2'], ['K2', 'K3', 'K5', 'K6'], ['T1', 'A1', 'A2', 'R1']],
  LP4: [['S1', 'S2', 'S3', 'S4', '@E1'], [_, _, _, _, '@E2'], ['K1', 'K2', 'K3', 'K4', 'K10'], ['K5', 'K6', 'K7', 'K8', 'K9'], ['T1', 'T2', _, 'R1', 'R2']],
  LP5: [['S1', 'S2', 'S3', 'S4', '@E1'], [_, _, _, _, '@E2'], ['K1', 'K2', 'K3', 'K4', 'K5'], ['T1', 'T2', 'A1', 'R1', 'R2']],
  LP6: [['@E1', '@E2'], ['A1', 'A2', 'A3'], ['K1', 'K3', 'K2'], ['K4']],
};

const LUKI = { przod_l: ['lewych przednich', 'lewe przednie'], bok_l: ['lewych bocznych', 'lewe boczne'], przod_p: ['prawych przednich', 'prawe przednie'],
  bok_p: ['prawych bocznych', 'prawe boczne'], rufa: ['rufowych', 'rufowe'] };
for (const [id, o] of Object.entries(OBRONA)) {
  const dziob = o.sekcje.length === 2, burta = o.burta === 'L' ? 'lewa' : 'prawa';
  const elementy = [['E1', 'ekran', 'stożki ognia działek; dotyk — centrum skupienia ognia, dotyk na środku okrętu zdejmuje skupienie']];
  const e = { E1: (j, s, w, akcje, st) => ({ ekran: () => ekranObrony(o, j, s, st, akcje) }) };
  o.luki.forEach((g, i) => {
    elementy.push([`S${i + 1}`, 'suwak', `rozpiętość stożka działek: ${LUKI[g][1]}${g === 'rufa' ? ' (wspólna dla obu burt)' : ''}`]);
    e[`S${i + 1}`] = `suwak: kąt pokrycia ${LUKI[g][0]} działek PDLC`;
  });
  elementy.push(['A1', 'lampa', 'cel w zasięgu działek tej burty'], ['A2', 'lampa', 'zasilanie działek']);
  e.A1 = (j, s) => {
    const n = zagrozenia(s, j, zasiegPd).filter((z) => naBurcie(o, z)).length;
    return { wl: n > 0, kolor: CZERWONY, etykieta: n ? `cele w zasięgu: ${n}` : 'brak celów w zasięgu' };
  };
  e.A2 = (j) => {
    const moc = (j.zasil?.bron ?? 1) > 0;
    return { wl: true, kolor: moc ? ZIELONY : CZERWONY, etykieta: moc ? 'działka mają zasilanie' : 'BEZ MOCY — L1 (rozdział: broń) albo reaktor P1' };
  };
  o.sekcje.forEach((sek, i) => {
    elementy.push([`K${i + 1}`, 'klawisz', `sekcja ${i + 1}: działka ${sek.od}–${sek.od + 4}, włącz / wyłącz`, `SEKCJA ${i + 1}\n${sek.od}–${sek.od + 4}`, 'blekitny']);
    e[`K${i + 1}`] = (j, s, w, akcje, st) => {
      const n = nObr(j, st, akcje), wl = sekcjaWl(n, sek);
      return { wl, etykieta: `sekcja ${i + 1}: ${wl ? 'prowadzi ogień' : 'wstrzymana'}`, klik: () => n.ustaw(`pd_wyl_${sek.kl}`, wl ? 1 : 0) };
    };
  });
  elementy.push(['K5', 'klawisz', 'wszystkie sekcje: ogień / wstrzymaj', 'WSZYSTKIE\nSEKCJE', 'zielony'],
    ['K6', 'klawisz', 'skup ogień na najbliższym celu', 'NAJBLIŻSZY\nCEL', 'bialy'], ['K7', 'klawisz', 'zdejmij skupienie ognia', 'BEZ\nSKUPIENIA', 'bialy'],
    ['R1', 'oslona', `osłonięty: WZMOCNIJ DZIAŁKA (${LUKI[o.luki[0]][1]})`]);
  e.K5 = (j, s, w, akcje, st) => {
    const n = nObr(j, st, akcje), wl = o.sekcje.every((x) => sekcjaWl(n, x));
    return { wl, etykieta: wl ? 'wszystkie sekcje prowadzą ogień' : 'włącz wszystkie sekcje', klik: () => o.sekcje.forEach((x) => n.ustaw(`pd_wyl_${x.kl}`, wl ? 1 : 0)) };
  };
  e.K6 = (j, s, w, akcje, st) => {
    const z = zagrozenia(s, j, zasiegPd).find((x) => naBurcie(o, x));
    return { etykieta: z ? `najbliższy cel: ${z.kat}°` : 'brak celów po tej burcie',
      klik: () => (z ? skup(nObr(j, st, akcje), o, z.kat) : akcje.komunikat('Brak celów w zasięgu po tej burcie.')) };
  };
  e.K7 = (j, s, w, akcje, st) => {
    const n = nObr(j, st, akcje), wl = skupienie(n, o) == null;
    return { wl, etykieta: wl ? 'ogień bez skupienia' : 'zdejmij skupienie', klik: () => skup(n, o, null) };
  };
  e.R1 = `wzmocnij ${LUKI[o.luki[0]][1]} działka PDLC`;
  if (!dziob) { elementy.push(['R2', 'oslona', 'osłonięty: WZMOCNIJ DZIAŁKA (rufowe)']); e.R2 = 'wzmocnij rufowe działka PDLC'; }
  pulpit(id, `Obrona · ${dziob ? `${burta} strona dziobu` : `${burta} burta`}`, elementy, e, ['Turbolasery']);
  PULPITY_DOKOW[id].wiersze = dziob ? WIERSZE.DZIOB : WIERSZE.BURTA;
}

// LP3 Kontrola uszkodzeń: podział ekip napraw (klawisz dokłada ekipę, 0–3), grodzie sekcji
const GRODZIE = EKIPY.slice(0, 6);
pulpit('LP3', 'Kontrola uszkodzeń', [['E1', 'ekran', 'stan sekcji kadłuba, widok z góry; dotyk sekcji — dołóż ekipę', 'Z GÓRY'],
  ['E2', 'ekran', 'stan hangaru, widok od dołu; dotyk — dołóż ekipę', 'OD DOŁU'], ['E3', 'ekran', 'żyły osłon, skutki jonów, podział ekip', 'SYSTEMY'],
  ...EKIPY.map(([, opis, nap], i) => [`K${i + 1}`, 'klawisz', `ekipy napraw: ${opis} (0–3)`, nap, 'bialy']),
  ['K9', 'klawisz', 'wszystkie ekipy do najbardziej uszkodzonej sekcji', 'NAJGORSZA\nSEKCJA', 'zielony'], ['K10', 'klawisz', 'odwołaj wszystkie ekipy', 'ODWOŁAJ\nEKIPY', 'bialy'],
  ...GRODZIE.map(([, opis], i) => [`T${i + 1}`, 'przelacznik', `gródź: ${opis}`]), ['R1', 'oslona', 'osłonięty: WZMOCNIJ NAPRAWY']],
{ E1: (j, s, w, akcje, st) => ({ ekran: () => ekranKadluba(j, 'gora', st, akcje) }), E2: (j, s, w, akcje, st) => ({ ekran: () => ekranKadluba(j, 'dol', st, akcje) }),
  E3: (j, s, w, akcje, st) => ({ ekran: () => ekranSystemow(j, s, st, akcje) }),
  ...Object.fromEntries(EKIPY.map(([k, opis], i) => [`K${i + 1}`, (j, s, w, akcje, st) => {
    const n = nUszk(j, st, akcje), ile = ekip(n, k);
    return { wl: ile > 0, etykieta: `ekipy: ${opis} ${ile} / 3`, klik: () => dolozEkipe(n, k) };
  }])),
  ...Object.fromEntries(GRODZIE.map(([k, opis], i) => [`T${i + 1}`, (j, s, w, akcje, st) => nUszk(j, st, akcje).przelacznik(`grodz_${k}`,
    `gródź: ${opis} — ${k === 'hangar' ? 'uszkodzenia −30%, naprawa i starty o połowę wolniejsze' : 'uszkodzenia −30%, naprawa o połowę wolniejsza'}`)])),
  K9: (j, s, w, akcje, st) => {
    const naj = GRODZIE.map(([k, opis]) => [k, opis, j.sekcje?.[k] ?? 100]).sort((a, b) => a[2] - b[2])[0], trzeba = naj[2] < 90;
    return { etykieta: trzeba ? `najgorsza sekcja: ${naj[1]} ${Math.round(naj[2])}%` : 'żadna sekcja nie wymaga naprawy', klik: () => {
      if (!trzeba) return akcje.komunikat('Żadna sekcja nie wymaga naprawy — ekipy łatają kadłub do 90%.');
      const n = nUszk(j, st, akcje);
      for (const [k] of EKIPY) if (ekip(n, k) !== (k === naj[0] ? 3 : 0)) n.ustaw(`nap_${k}`, k === naj[0] ? 1 : 0);
    } };
  },
  K10: (j, s, w, akcje, st) => ({ etykieta: 'odwołaj wszystkie ekipy', klik: () => { const n = nUszk(j, st, akcje); for (const [k] of EKIPY) if (ekip(n, k)) n.ustaw(`nap_${k}`, 0); } }),
  R1: (j, s, w, akcje, st) => nUszk(j, st, akcje).wzmocnij('naprawy', 'wzmocnij naprawy') });

// LP4 Sensory
pulpit('LP4', 'Sensory', [['E1', 'ekran', 'ekran skanu: kontakty i ślady nadprzestrzenne', 'SKAN'], ['E2', 'ekran', 'widmo Hz grup celów', 'WIDMO'],
  ['S1', 'suwak', 'moc skanu (zasięg i koszt)'], ['S2', 'suwak', 'pasmo skanu: niskie — małe cele, wysokie — dokładna pozycja'],
  ['S3', 'suwak', 'liczba próbek pomiaru Hz'], ['S4', 'suwak', 'zasięg skanu nadprzestrzeni'],
  ['K1', 'klawisz', 'skanuj przestrzeń', 'SKANUJ', 'zielony'], ['K2', 'klawisz', 'tryb aktywny (emisja)', 'TRYB\nAKTYWNY', 'blekitny'],
  ['K3', 'klawisz', 'tryb bierny (nasłuch)', 'TRYB\nBIERNY', 'blekitny'], ['K4', 'klawisz', 'wybór mierzonej grupy celów', 'WYBIERZ\nCEL', 'bialy'],
  ['K5', 'klawisz', 'wyślij Hz celu do osłon', 'Hz DO\nOSŁON', 'bialy'], ['K6', 'klawisz', 'wyślij Hz celów do baterii', 'Hz DO\nBATERII', 'bialy'],
  ['K7', 'klawisz', 'pokaż ślady nadprzestrzenne', 'ŚLADY\nSKOKÓW', 'granat'], ['K8', 'klawisz', 'pokaż kontakty w przestrzeni normalnej', 'KONTAKTY', 'granat'],
  ['K9', 'klawisz', 'wyrównaj czułość sensorów', 'WYRÓWNAJ\nCZUŁOŚĆ', 'granat'], ['K10', 'klawisz', 'zakłócanie celowników wroga', 'ZAKŁÓCANIE', 'czerwony'],
  ['T1', 'przelacznik', 'synchronizacja z nawigacją'], ['T2', 'przelacznik', 'synchronizacja z kontrolą ognia'],
  ['R1', 'oslona', 'osłonięty: WZMOCNIJ ROZDZIELCZOŚĆ SKANU'], ['R2', 'oslona', 'osłonięty: WZMOCNIJ SKAN NADPRZESTRZENI']],
{ E1: 'EKRAN SKANU', E2: 'EKRAN: WIDMO', S1: 'suwak: maksymalna moc skanu', S2: 'suwak: pasmo skanu', S3: 'suwak: liczba próbek', S4: 'suwak: zasięg J skanu nadprzestrzeni',
  K1: 'SKANUJ', K2: 'tryb aktywny (emisja)', K3: 'tryb bierny (nasłuch)', K4: 'skan Hz celu', K5: 'wyślij Hz celu do konsoli osłon', K6: 'wyślij Hz celu do kontroli ognia',
  K7: 'filtr: ślady nadprzestrzenne', K8: 'filtr: kontakty w przestrzeni normalnej', K9: 'wyrównaj czułość sensorów', K10: 'zakłócanie',
  T1: 'synchronizacja z konsolą nawigacji', T2: 'synchronizacja z kontrolą ognia', R1: 'wzmocnij rozdzielczość skanu', R2: 'wzmocnij skan nadprzestrzeni' }, ['Sensory']);

// LP5 Grawitacja
pulpit('LP5', 'Grawitacja', [['E1', 'ekran', 'pole pokładowe w sekcjach okrętu', 'POLE'], ['E2', 'ekran', 'blokada: odniesienie, pozycja, stabilność', 'BLOKADA'],
  ['S1', 'suwak', 'siła pola pokładowego (1 g = połowa)'], ['S2', 'suwak', 'siła pola blokady'], ['S3', 'suwak', 'zasilanie grawitacji pokładowej'], ['S4', 'suwak', 'rezerwa mocy blokady'],
  ['A1', 'lampa', 'stan blokady'], ['K1', 'klawisz', 'załóż / zwolnij blokadę', 'BLOKADA', 'zielony'], ['K2', 'klawisz', 'wybierz punkt odniesienia', 'PUNKT\nODNIESIENIA', 'bialy'],
  ['K3', 'klawisz', 'kurs na punkt odniesienia', 'KURS NA\nPUNKT', 'bialy'], ['K4', 'klawisz', 'równaj pole z reaktorem', 'RÓWNAJ Z\nREAKTOREM', 'granat'],
  ['K5', 'klawisz', 'wyrównaj pole w sekcjach', 'WYRÓWNAJ\nPOLE', 'granat'], ['T1', 'przelacznik', 'synchronizacja z reaktorem'], ['T2', 'przelacznik', 'synchronizacja z nawigacją'],
  ['R1', 'oslona', 'osłonięty: WZMOCNIJ GRAWITACJĘ POKŁADOWĄ'], ['R2', 'oslona', 'osłonięty: WZMOCNIJ POLE BLOKADY']],
{ E1: (j, s, w, akcje, st) => ({ ekran: () => ekranPola(j, st, akcje) }), E2: 'EKRAN: REFERENCJA', S1: 'suwak: siła pola pokładowego', S2: 'suwak: siła pola blokady',
  S3: 'suwak: zasilanie grawitacji pokładowej', S4: 'suwak: rezerwa mocy blokady',
  A1: (j, s, w) => {
    const t = w[Object.keys(w).find((k) => k.startsWith('stan blokady'))]?.etykieta || '', u = t.includes('utrzymana'), z = t.includes('stabilizowanie');
    return { wl: u || z, kolor: u ? ZIELONY : ZOLTY, etykieta: t };
  },
  K1: 'ZAŁÓŻ / ZWOLNIJ BLOKADĘ', K2: 'wybierz ciało / punkt odniesienia', K3: 'ustaw pozycję względem odniesienia', K4: 'równaj pole z częstotliwością reaktora',
  K5: 'wyrównaj pole w sekcjach', T1: 'synchronizacja z reaktorem', T2: 'synchronizacja z konsolą nawigacji', R1: 'wzmocnij grawitację pokładową', R2: 'wzmocnij pole blokady' }, ['Grawitacja']);

// LP6 Hangar i desant
const wybierzDesant = (krok) => (j, s, w, akcje) => ({ etykieta: krok < 0 ? 'poprzedni Sentinel' : 'następny Sentinel',
  klik: () => { desant.wybrany += krok; akcje.odswiez(); } });
pulpit('LP6', 'Hangar i desant', [['E1', 'ekran', 'Sentinele i klucze myśliwców', 'HANGAR'], ['E2', 'ekran', 'hangar od spodu okrętu', 'OKRĘT'],
  ['A1', 'lampa', 'Sentinel gotowy w hangarze'], ['A2', 'lampa', 'desant możliwy z tej orbity'], ['A3', 'lampa', 'oddziały na planecie'],
  ['K1', 'klawisz', 'poprzedni Sentinel', 'POPRZEDNI', 'bialy'], ['K2', 'klawisz', 'następny Sentinel', 'NASTĘPNY', 'bialy'],
  ['K3', 'klawisz', 'powrót wybranego Sentinela do hangaru', 'POWRÓT', 'bursztyn'], ['K4', 'klawisz', 'konsola desantu: lądowisko i start', 'DESANT', 'zielony']],
{ E1: (j, s, w, akcje) => ({ ekran: () => ekranHangaru(j, s, akcje) }),
  E2: (j, s, w, akcje) => ({ ekran: () => {
    const d = stanDesantu(akcje), kolor = d?.sentinele.w_hangarze ? ZIELONY : ZOLTY;
    return schemat(j, 'dol', [svg('polygon', { points: wielokat(SEKCJE_ISD.hangar[1], 'dol'), fill: kolor, 'fill-opacity': 0.3, stroke: kolor, 'stroke-width': 1.5 }),
      ...opisBurt('dol'), podpis(d ? `SENTINELE ${d.sentinele.w_hangarze} / ${d.sentinele.razem}` : 'HANGAR')]);
  } }),
  A1: (j, s, w, akcje) => { const n = stanDesantu(akcje)?.sentinele.w_hangarze || 0; return { wl: n > 0, kolor: ZIELONY, etykieta: `Sentinele w hangarze: ${n}` }; },
  A2: (j, s, w, akcje) => {
    const d = stanDesantu(akcje);
    return { wl: !!d, kolor: d && !d.odmowa ? ZIELONY : ZOLTY, etykieta: d ? d.odmowa || `desant możliwy: ${d.planeta?.nazwa || ''}` : desant.blad || 'brak danych hangaru' };
  },
  A3: (j, s, w, akcje) => {
    const n = (stanDesantu(akcje)?.desanty || []).filter((x) => x.stan === 'na_powierzchni').length;
    return { wl: n > 0, kolor: '#ffb020', etykieta: `oddziały na planecie: ${n}` };
  },
  K1: wybierzDesant(-1), K2: wybierzDesant(1),
  K3: (j, s, w, akcje) => {
    const x = wybranyDesant(stanDesantu(akcje));
    return { wl: !!x?.gotowy && x.stan === 'na_powierzchni', etykieta: x ? `${x.nazwa}: ${opisSentinela(x)}` : 'żaden Sentinel nie jest poza hangarem', klik: async () => {
      if (!x) return akcje.komunikat('Żaden Sentinel nie jest poza hangarem.');
      try {
        await api('desant_powrot', { id: x.id });
        akcje.komunikat(`${x.nazwa} wraca na okręt.`);
        stanDesantu(akcje, true);
      } catch (e) { akcje.komunikat(e.message || 'Powrót odrzucony.'); }
    } };
  },
  K4: (j, s, w, akcje) => ({ etykieta: 'otwórz konsolę desantu',
    klik: () => (akcje.otworzDesant && stanDesantu(akcje) ? akcje.otworzDesant() : akcje.komunikat(desant.blad || 'Desant działa tylko na prawdziwym okręcie.')) }) });

// PP3 Wyrzutnie rakiet
pulpit('PP3', 'Wyrzutnie rakiet', [['E1', 'ekran', 'wyrzutnie: gotowość i zapas rakiet', 'WYRZUTNIE'], ['E2', 'ekran', 'cel, namiar i salwa w locie', 'SALWA'],
  ...[1, 2, 3, 4, 5, 6].map((i) => [`K${i}`, 'klawisz', `wyrzutnia ${i}: uzbrój / odłącz`, `WYRZUTNIA\n${i}`, 'bialy']),
  ['K7', 'klawisz', 'wszystkie wyrzutnie: uzbrój / odłącz', 'WSZYSTKIE', 'zielony'], ['K8', 'klawisz', 'głowice jonowe zamiast uderzeniowych', 'GŁOWICE\nJONOWE', 'blekitny'],
  ['A1', 'lampa', 'zgoda na pusk'], ['A2', 'lampa', 'salwa w locie'], ['R1', 'oslona', 'osłonięty: PUSK RAKIET']],
{ E1: (j, s, w, akcje, st) => ({ ekran: () => ekranWyrzutni(j, s, st, akcje) }), E2: (j, s, w, akcje, st) => ({ ekran: () => ekranSalwy(j, s, st, akcje) }),
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((i) => [`K${i}`, (j, s, w, akcje, st) => {
    const n = nRak(j, st, akcje), x = stanWyrzutni(n, s, i);
    return { wl: x.uzbr, etykieta: `wyrzutnia ${i}: ${opisWyrzutni(x).toLowerCase()}, zapas ${x.zapas}`, klik: () => n.ustaw(`rak_w${i}`, x.uzbr ? 0 : 1) };
  }])),
  K7: (j, s, w, akcje, st) => {
    const n = nRak(j, st, akcje), wl = wyrzutnie(n, s).every((x) => x.uzbr);
    return { wl, etykieta: wl ? 'odłącz wszystkie wyrzutnie' : 'uzbrój wszystkie wyrzutnie', klik: () => wyrzutnie(n, s).forEach((x, i) => { if (x.uzbr === wl) n.ustaw(`rak_w${i + 1}`, wl ? 0 : 1); }) };
  },
  K8: (j, s, w, akcje, st) => nRak(j, st, akcje).przelacznik('rak_glow', 'głowice jonowe'),
  A1: (j, s, w, akcje, st) => { const p = przeszkodaPusku(j, s, nRak(j, st, akcje)); return { wl: true, kolor: p ? CZERWONY : ZIELONY, etykieta: p || 'można strzelać' }; },
  A2: (j, s, w, akcje, st) => { const l = salwa(nRak(j, st, akcje), s); return { wl: !!l, kolor: POMARANCZ, etykieta: l ? `rakiety w locie: ${l.ile}, trafienie za ${l.za} s` : 'brak rakiet w locie' }; },
  R1: (j, s, w, akcje, st) => {
    const p = przeszkodaPusku(j, s, nRak(j, st, akcje));
    return { wl: !p, etykieta: p ? `PUSK niemożliwy: ${p}` : 'PUSK RAKIET', klik: () => (p ? akcje.komunikat(`Pusk niemożliwy: ${p}.`)
      : akcje.rozkaz({ jednostka_id: j.id, kod: 'nastawa', nastawa: 'rak_pusk', wartosc: 1, pulpit: 'Rakiety' })) };
  } });

// PP4 Promienie ściągające
const wiazka = (k, opis) => (j, s, w, akcje, st) => nProm(j, st, akcje).przelacznik(k, opis);
const celWiazki = (v, opis) => (j, s, w, akcje, st) => { const n = nProm(j, st, akcje); return { wl: (n.N('prom_cel') >= 0.5) === (v === 1), etykieta: opis, klik: () => n.ustaw('prom_cel', v) }; };
pulpit('PP4', 'Promienie ściągające', [['E1', 'ekran', 'cel w wiązce, odległość i siła chwytu', 'CHWYT'], ['E2', 'ekran', 'emitery wiązek, widok od dołu', 'OD DOŁU'],
  ['S1', 'suwak', 'moc wiązek: siła chwytu i pobór'], ['K1', 'klawisz', 'lewa wiązka: włącz / wyłącz', 'LEWA\nWIĄZKA', 'zielony'], ['K2', 'klawisz', 'prawa wiązka: włącz / wyłącz', 'PRAWA\nWIĄZKA', 'zielony'],
  ['K3', 'klawisz', 'chwytaj okręty', 'CEL:\nOKRĘT', 'bialy'], ['K4', 'klawisz', 'chwytaj klucze myśliwców', 'CEL:\nKLUCZ', 'bialy'],
  ['K5', 'klawisz', 'przyciągaj chwycony cel', 'PRZYCIĄGAJ', 'blekitny'], ['K6', 'klawisz', 'zwolnij cel: obie wiązki wyłączone', 'ZWOLNIJ', 'bialy'],
  ['A1', 'lampa', 'siła chwytu'], ['A2', 'lampa', 'cel w zasięgu wiązek'], ['R1', 'oslona', 'osłonięty: WZMOCNIJ WIĄZKI']],
{ E1: (j, s, w, akcje, st) => ({ ekran: () => ekranChwytu(j, s, st, akcje) }), E2: (j, s, w, akcje, st) => ({ ekran: () => ekranWiazek(j, st, akcje) }),
  S1: (j, s, w, akcje, st) => nProm(j, st, akcje).suwak('prom_moc', 'moc wiązek'),
  K1: wiazka('prom_l', 'lewa wiązka'), K2: wiazka('prom_p', 'prawa wiązka'), K3: celWiazki(0, 'cel wiązek: okręt'), K4: celWiazki(1, 'cel wiązek: klucz myśliwców'),
  K5: wiazka('prom_ciag', 'przyciąganie'),
  K6: (j, s, w, akcje, st) => ({ etykieta: 'zwolnij cel', klik: () => { const n = nProm(j, st, akcje); for (const k of ['prom_l', 'prom_p']) if (n.N(k) >= 0.5) n.ustaw(k, 0); } }),
  A1: (j, s, w, akcje, st) => { const q = celPromienia(j, s, nProm(j, st, akcje))?.chwyt || 0; return { wl: q > 0, kolor: q >= 0.7 ? ZIELONY : ZOLTY, etykieta: `chwyt ${Math.round(q * 100)}%` }; },
  A2: (j, s, w, akcje, st) => { const c = celPromienia(j, s, nProm(j, st, akcje)), wl = !!c && c.d <= c.zasieg; return { wl, kolor: ZIELONY, etykieta: wl ? 'cel w zasięgu wiązek' : 'brak celu w zasięgu wiązek' }; },
  R1: (j, s, w, akcje, st) => nProm(j, st, akcje).wzmocnij('promien', 'wzmocnij wiązki') });

// PP5 Średnie działa
const trybOgnia = (v, opis) => (j, s, w, akcje, st) => { const n = nSred(j, st, akcje); return { wl: trybSrednich(n) === v, ...(v ? {} : { kolor: CZERWONY }), etykieta: opis, klik: () => n.ustaw('sr_tryb', v / 2) }; };
pulpit('PP5', 'Średnie działa', [['E1', 'ekran', 'średnie działa na grzbiecie i cele w zasięgu', 'Z GÓRY'], ['E2', 'ekran', 'średnie działa od spodu i cele w zasięgu', 'OD DOŁU'],
  ['S1', 'suwak', 'moc średnich dział: tempo i pobór'], ['S2', 'suwak', 'Hz średnich dział (900–2700)'],
  ['K1', 'klawisz', 'wstrzymaj ogień średnich dział', 'WSTRZYMAJ\nOGIEŃ', 'czerwony'], ['K2', 'klawisz', 'ogień do kluczy myśliwców', 'OGIEŃ:\nKLUCZE', 'zielony'], ['K3', 'klawisz', 'ogień do okrętów', 'OGIEŃ:\nOKRĘTY', 'zielony'],
  ['K4', 'klawisz', 'działa na grzbiecie: włącz / wyłącz', 'DZIAŁA\nGÓRNE', 'blekitny'], ['K5', 'klawisz', 'działa od spodu: włącz / wyłącz', 'DZIAŁA\nDOLNE', 'blekitny'],
  ['A1', 'lampa', 'cele w zasięgu średnich dział'], ['A2', 'lampa', 'zasilanie średnich dział'], ['R1', 'oslona', 'osłonięty: WZMOCNIJ ŚREDNIE DZIAŁA']],
{ E1: (j, s, w, akcje, st) => ({ ekran: () => ekranSrednich(j, s, 'gora', st, akcje) }), E2: (j, s, w, akcje, st) => ({ ekran: () => ekranSrednich(j, s, 'dol', st, akcje) }),
  S1: (j, s, w, akcje, st) => nSred(j, st, akcje).suwak('sr_moc', 'moc średnich dział'),
  S2: (j, s, w, akcje, st) => nSred(j, st, akcje).suwak('sr_hz', 'Hz średnich dział', (v) => `${Math.round(900 + 1800 * v)} Hz`),
  K1: trybOgnia(0, 'średnie działa milczą'), K2: trybOgnia(1, 'ogień do kluczy myśliwców'), K3: trybOgnia(2, 'ogień do okrętów'),
  K4: (j, s, w, akcje, st) => nSred(j, st, akcje).przelacznik('sr_gora', 'działa na grzbiecie'), K5: (j, s, w, akcje, st) => nSred(j, st, akcje).przelacznik('sr_dol', 'działa od spodu'),
  A1: (j, s, w, akcje, st) => { const n = celeSrednich(j, s, nSred(j, st, akcje)).length; return { wl: n > 0, kolor: CZERWONY, etykieta: n ? `cele w zasięgu: ${n}` : 'brak celów w zasięgu' }; },
  A2: (j) => { const moc = (j.zasil?.bron ?? 1) > 0; return { wl: true, kolor: moc ? ZIELONY : CZERWONY, etykieta: moc ? 'działka mają zasilanie' : 'BEZ MOCY — L1 (rozdział: broń) albo reaktor P1' }; },
  R1: (j, s, w, akcje, st) => nSred(j, st, akcje).wzmocnij('srednie', 'wzmocnij średnie działa') });

// PP6 Namierzanie
const wskaz = (j, akcje, nr) => akcje.rozkaz({ jednostka_id: j.id, kod: 'cel_ognia', cel_nr: nr, pulpit: 'Namierzanie' });
pulpit('PP6', 'Namierzanie', [['E1', 'ekran', 'cel i jego sekcje; dotyk sekcji — celuj w nią, drugi dotyk — cały kadłub', 'CEL'], ['E2', 'ekran', 'jakość namiaru i wyprzedzenie', 'NAMIAR'],
  ['S1', 'suwak', 'wyprzedzenie celu (działa bez automatu)'], ['S2', 'suwak', 'moc namierzania: tempo i pobór'],
  ['K1', 'klawisz', 'śledzenie celu: włącz / wyłącz', 'ŚLEDŹ\nCEL', 'zielony'], ['K2', 'klawisz', 'następny okręt wroga', 'NASTĘPNY\nCEL', 'bialy'],
  ['K3', 'klawisz', 'najbliższy okręt wroga', 'NAJBLIŻSZY\nCEL', 'bialy'], ['K4', 'klawisz', 'automat wyprzedzenia (namiar do 70%)', 'AUTOMAT', 'bialy'],
  ['K5', 'klawisz', 'następna sekcja celu', 'SEKCJA\nCELU', 'bialy'], ['K6', 'klawisz', 'celuj w cały kadłub', 'CAŁY\nKADŁUB', 'bialy'],
  ['T1', 'przelacznik', 'synchronizacja z sensorami'], ['A1', 'lampa', 'jakość namiaru'], ['A2', 'lampa', 'przeszkody: zasięg sensorów, zakłócanie'],
  ['R1', 'oslona', 'osłonięty: WZMOCNIJ NAMIERZANIE']],
{ E1: (j, s, w, akcje, st) => ({ ekran: () => ekranCelu(j, s, st, akcje) }), E2: (j, s, w, akcje, st) => ({ ekran: () => ekranNamiaru(j, s, st, akcje) }),
  S1: (j, s, w, akcje, st) => nNam(j, st, akcje).suwak('nam_wyprz', 'wyprzedzenie celu', (v) => `${v < 0.495 ? '◂ ' : v > 0.505 ? '▸ ' : ''}${Math.round(Math.abs(v - 0.5) * 200)}%`),
  S2: (j, s, w, akcje, st) => nNam(j, st, akcje).suwak('nam_moc', 'moc namierzania'),
  K1: (j, s, w, akcje, st) => nNam(j, st, akcje).przelacznik('nam_tryb', 'śledzenie celu'),
  K2: (j, s, w, akcje) => {
    const lista = wrogowie(s, j), i = lista.findIndex((c) => c === lista.find((x) => x.x.nr_jednostki === (celNam(s, j)?.x.nr_jednostki)));
    return { etykieta: `okręty wroga: ${lista.length}`, klik: () => (lista.length ? wskaz(j, akcje, lista[(i + 1) % lista.length].x.nr_jednostki) : akcje.komunikat('Brak okrętów wroga.')) };
  },
  K3: (j, s, w, akcje) => ({ wl: j.cel_ognia == null, etykieta: 'najbliższy okręt wroga', klik: () => (wrogowie(s, j).length ? wskaz(j, akcje, null) : akcje.komunikat('Brak okrętów wroga.')) }),
  K4: (j, s, w, akcje, st) => nNam(j, st, akcje).przelacznik('nam_auto', 'automat wyprzedzenia'),
  K5: (j, s, w, akcje, st) => {
    const c = celNam(s, j), n = nNam(j, st, akcje), kody = sekcjeCelu(c), wyb = wybranaSekcja(n, c);
    return { wl: !!wyb, etykieta: wyb ? `sekcja celu: ${(NAZWY_SEKCJI[wyb] || wyb).toLowerCase()}` : 'sekcja celu: cały kadłub',
      klik: () => (kody.length ? celujW(n, c, kody[(kody.indexOf(wyb) + 1) % kody.length]) : akcje.komunikat('Brak okrętów wroga.')) };
  },
  K6: (j, s, w, akcje, st) => { const n = nNam(j, st, akcje); return { wl: n.N('nam_sekcja') < 0.05, etykieta: 'celuj w cały kadłub', klik: () => n.ustaw('nam_sekcja', 0) }; },
  T1: (j, s, w, akcje, st) => nNam(j, st, akcje).przelacznik('sync_nam_sens', 'synchronizacja z sensorami'),
  A1: (j, s, w, akcje, st) => {
    const q = jakosc(nNam(j, st, akcje), celNam(s, j));
    return { wl: q > 0, kolor: q >= 0.7 ? ZIELONY : q >= 0.35 ? ZOLTY : CZERWONY, etykieta: `namiar ${Math.round(q * 100)}%` };
  },
  A2: (j, s, w, akcje, st) => {
    const c = celNam(s, j), aktywne = nNam(j, st, akcje).N('sens_aktywny') >= 0.5;
    const t = !c ? '' : c.d > (aktywne ? 200 : 60) ? `cel poza zasięgiem sensorów${aktywne ? '' : ' (tryb bierny)'}` : (c.x.nastawy?.zaklocanie ?? 0) >= 0.5 ? 'cel zakłóca namiar' : '';
    return { wl: !!t, kolor: ZOLTY, etykieta: t || 'brak przeszkód' };
  },
  R1: (j, s, w, akcje, st) => nNam(j, st, akcje).wzmocnij('namiar', 'wzmocnij namierzanie') });
for (const id of ['LP3', 'LP4', 'LP5', 'LP6', 'PP3', 'PP4', 'PP5', 'PP6']) PULPITY_DOKOW[id].wiersze = WIERSZE[id];
