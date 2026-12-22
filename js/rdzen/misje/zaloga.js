// Losowa osoba do załogi wyprawy: karta EotE jak z kreatora (kreator/kreator.js) i wygląd z plansz. Z tego samego korzysta
// wyprawa (kompani, demo) i aplikacja „Wyprawa” (werbunek). Wymaga wczytanych js/rdzen/postacie.js i assets/postacie/spis.js.
import { CECHY, GATUNKI, KARIERY, SPECJALIZACJE, TALENTY, TALENT, UMIEJ, UMIEJETNOSCI, ZOBOWIAZANIA, MOTYWACJE, nowaKarta, cechyGatunku, limityDarmowych, darmoweRangi, pochodne, pula, rachunekPD, kosztCechy, losujImie } from '../eote.js';
import { strojCywila } from '../cywile.js';

GATUNKI.bith ||= { nazwa: 'Bith', cechy: [1, 2, 2, 2, 2, 2], rany: 9, wysilek: 11, pd: 110, opis: 'Wrażliwy wzrok i słuch, bystry umysł, kruche ciało.' };      // jak w kreatorze
const los = (l) => l[Math.floor(Math.random() * l.length)], P = globalThis.POSTACIE;
const SKORY = ['#4f94b8', '#4f949c', '#5f9a58', '#8a6fb0', '#b5577a', '#c0503f', '#d08a3c'], STARE = { m: [0, 1, 2, 3, 7], k: [4, 5, 6] };
const glowy = (gat, plec) => [...P.osoby(plec, gat === 'czlowiek' ? '' : gat), ...(gat === 'czlowiek' && P.spis.glowy_ludzie ? STARE[plec].map((i) => `glowy_ludzie:${i}`) : [])];
const biore = (l, n) => [...l].sort(() => Math.random() - 0.5).slice(0, n);

function losowyWyglad(gatunek) {
  const S = P.spis, plec = los(['k', 'm'].filter((p) => glowy(gatunek, p).length)), w = { plec, glowa: los(glowy(gatunek, plec)), gora: '', dol: '', caly: '', skora: los(SKORY) };
  if (gatunek === 'czlowiek' && Math.random() < 0.75) {
    const n = strojCywila(Math.random());
    w.gora = `${n}_gora`; w.dol = `${n}_dol`; return w;
  }
  const cz = (war) => Object.keys(S).filter((n) => S[n].warstwa === war && !S[n].szkic && !S[n].model && (S[n].plec || plec) === plec && P.dobierz(n, 'stoi')), pary = cz('gora').map((g) => [g, cz('dol').filter((d) => S[g].plansze.podstawowa && S[d].plansze.podstawowa)]).filter(([, d]) => d.length);
  const [g, d] = los(pary); w.gora = g; w.dol = d.includes(g.replace('_gora', '_dol')) && Math.random() < 0.6 ? g.replace('_gora', '_dol') : los(d); return w;
}
export { CECHY, UMIEJ, UMIEJETNOSCI, TALENT, nowaKarta, pochodne, pula, rachunekPD };
export function losowaOsoba() {
  const e = nowaKarta('gracz'), gatunek = los(['czlowiek', 'czlowiek', 'czlowiek', 'bith', 'bothanin', 'rodianin', 'trandoshanin', 'twilek'].filter((g) => glowy(g, 'm').length || glowy(g, 'k').length)), g = GATUNKI[gatunek];
  e.gatunek = gatunek; e.cechy = cechyGatunku(gatunek); e.kariera = los(Object.keys(KARIERY).filter((k) => !KARIERY[k].poziomy)); e.specjalizacje = [los(KARIERY[e.kariera].specjalizacje)]; e.imie = losujImie(gatunek === 'bith' ? 'czlowiek' : gatunek);
  if (g.talent) e.talenty.push({ nazwa: g.talent, poziom: TALENT[g.talent]?.poziom || 1, ranga: 1, gatunku: true });
  const kar = KARIERY[e.kariera].umiejetnosci, spec = SPECJALIZACJE[e.specjalizacje[0]].umiejetnosci, lim = limityDarmowych(e), um = (k) => (e.umiejetnosci[k] ||= {});
  for (const k of biore(kar, lim.kariera)) um(k).wK = true; for (const k of biore(spec, lim.specjalizacja)) um(k).wS = true;
  for (const k of biore(['bron_lekka', 'przetrwanie', 'mechanika', 'medycyna', 'walka_wrecz', 'atletyka', 'percepcja'].filter((u) => !kar.includes(u) && !spec.includes(u)), lim.dowolne)) um(k).wD = true;
  if (g.umiejetnosc) um(g.umiejetnosc); if (g.wybor) um(los(g.wybor)).wG = true;
  for (const [k] of UMIEJETNOSCI) if (e.umiejetnosci[k]) e.umiejetnosci[k].ranga = darmoweRangi(e, k);
  for (let i = 0; i < 12; i++) { const [k] = los(CECHY), n = e.cechy[k] + 1; if (n <= 4 && kosztCechy(n) <= rachunekPD(e).zostalo) e.cechy[k] = n; }      // PD najpierw na cechy, reszta na talenty
  for (const [n, p] of biore(TALENTY.filter(([t, q]) => q === 1 && t !== g.talent), 4)) if (rachunekPD(e).zostalo >= 5) e.talenty.push({ nazwa: n, poziom: p, ranga: 1 });
  e.zobowiazanie.typ = los(ZOBOWIAZANIA); e.motywacja.typ = los(Object.keys(MOTYWACJE)); e.motywacja.szczegol = los(MOTYWACJE[e.motywacja.typ]);
  return { karta: e, wyglad: losowyWyglad(gatunek) };
}
export const losowaZaloga = (n = 12) => Array.from({ length: n }, losowaOsoba);

// Załoga premium: cztery warianty elitarnego pancerza dla ochrony oficera. Poziom 1 jak u innych (110 PD), żołnierz z karabinem.
export function szturmowiec(numer = 1000 + Math.floor(Math.random() * 9000), wariant = Math.abs(numer) % 4) {
  const e = nowaKarta('gracz'), um = (k) => (e.umiejetnosci[k] ||= {}); e.gatunek = 'czlowiek'; e.cechy = cechyGatunku('czlowiek'); e.kariera = 'najemnik'; e.specjalizacje = ['zolnierz']; e.imie = `TK-${numer}`;
  const kar = KARIERY.najemnik.umiejetnosci, spec = SPECJALIZACJE.zolnierz.umiejetnosci, lim = limityDarmowych(e), najpierw = (l, w) => [...w.filter((k) => l.includes(k)), ...l.filter((k) => !w.includes(k))];
  for (const k of najpierw(kar, ['czujnosc', 'atletyka', 'odpornosc', 'bijatyka', 'walka_wrecz']).slice(0, lim.kariera)) um(k).wK = true; for (const k of najpierw(spec, ['bron_ciezka', 'dyscyplina']).slice(0, lim.specjalizacja)) um(k).wS = true;
  for (const k of ['percepcja', 'medycyna', 'przetrwanie'].filter((u) => !kar.includes(u) && !spec.includes(u)).slice(0, lim.dowolne)) um(k).wD = true;
  for (const [k] of UMIEJETNOSCI) if (e.umiejetnosci[k]) e.umiejetnosci[k].ranga = darmoweRangi(e, k);
  for (const k of ['zwinnosc', 'krzepa', 'zwinnosc', 'spryt', 'wola']) { const n = e.cechy[k] + 1; if (n <= 4 && kosztCechy(n) <= rachunekPD(e).zostalo) e.cechy[k] = n; }
  e.zobowiazanie.typ = los(ZOBOWIAZANIA); e.motywacja.typ = los(Object.keys(MOTYWACJE)); e.motywacja.szczegol = los(MOTYWACJE[e.motywacja.typ]);
  const elitarni = globalThis.OSOBY3D?.ELITARNE || ['elita_dowodca', 'elita_liniowy', 'elita_zwiadowca', 'elita_ciezki'];
  return { karta: e, wyglad: { plec: 'm', glowa: los(P.osoby('m')) || 'glowa_brunet', gora: 'szturmowiec', dol: 'szturmowiec', caly: elitarni[((wariant % elitarni.length) + elitarni.length) % elitarni.length], skora: '' } };
}
export const zalogaSzturmowcow = (n = 12) => { const nr = new Set(); while (nr.size < n) nr.add(1000 + Math.floor(Math.random() * 9000)); return [...nr].map((num, i) => szturmowiec(num, i % 4)); };

// Liczby z karty, których używa wyprawa: cechy, rangi i próg ran.
export function naWyprawe(karta) {
  const e = { ...nowaKarta('gracz'), ...karta }; return { cechy: e.cechy, um: Object.fromEntries(Object.entries(e.umiejetnosci).map(([k, u]) => [k, Number(u.ranga || 0)])), progBazowy: pochodne(e).rany };
}
// Jedno zdanie o osobie: „Technik · Mechanik. Mechanika 2, Bijatyka 1.”
export function opisOsoby(karta) {
  const um = Object.entries(karta.umiejetnosci).filter(([k, u]) => u.ranga && UMIEJ[k]).sort((a, b) => b[1].ranga - a[1].ranga).slice(0, 4).map(([k, u]) => `${UMIEJ[k].nazwa} ${u.ranga}`);
  return { kim: `${GATUNKI[karta.gatunek]?.nazwa || ''}, ${(KARIERY[karta.kariera]?.nazwa || '').toLowerCase()}`, umie: um.join(', ') };
}
