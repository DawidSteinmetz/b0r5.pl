// Mostek ISD: 20 pulpitów (12 poziomych 1200×896 w dołkach, 8 pionowych 600×896) w jednej skali, na tle ściany mostka.
// Domyślnie połowa wysokości pulpitu = wysokość ekranu (widać górną płytę z ekranami stanu); wciśniętą myszą / palcem
// przesuwa się widok w dół do przycisków (i na boki, gdy pulpit jest szerszy niż ekran). Strzałki po bokach — obchód
// mostka (OBCHOD_ISD). Elementy podpinają się pod tę samą mechanikę co stare konsole (wiazaniaKonsoli), więc rozkazy
// i stan są wspólne; element bez mechaniki działa lokalnie (jak na starych pulpitach) i mówi o tym w podpowiedzi.
// Układ (strefy elementów) — js/aplikacje/mostek_isd_dane.js, generowany ze schematów (narzedzia/mostek/wydruk/).

import { h } from '../rdzen/narzedzia.js';
import { api } from '../rdzen/api.js';
import { symulujAutopilota, celAutopilota } from '../rdzen/autopilot.js';
import { sterLokalny } from '../rdzen/orbity.js';
import { meldunki } from './mostek_meldunki.js';
import { wiazaniaKonsoli, wlasna, ekranZyl, siatkaLampek, rangiLampek, BAYER, nastawyKonsoli, sylwetka, zasilanieOslon } from './konsole.js';
import { PULPITY_ISD } from './mostek_isd_dane.js';
import { TLA_ISD } from './mostek_isd_tla.js';
import { PROWIZORKA_ISD, WIAZANIA_PROWIZORKA, OBCHOD_ISD, REAKTORY_POM } from './mostek_isd_prowizorka.js';
import { PULPITY_DOKOW, WIAZANIA_DOKOW } from './mostek_isd_doki.js';
import { SCHEMAT_ISD } from './schemat_isd.js';
import { MYSLIWCE_ISD, PULPITY_MYSLIWCOW, WIAZANIA_MYSLIWCOW } from './mostek_isd_mysliwce.js';
import { WARSTWY_ISD, OBUDOWY_ISD, OSPRZET, TLO_TELEFONU, ukladTelefonu } from './mostek_isd_warstwy.js';

export { PULPITY_ISD, OBCHOD_ISD, MYSLIWCE_ISD };
// Obchód ze strzałkami: mostek (ściana, doki), potem pulpity pilotów — eskadry i klucze TIE — i z powrotem do L1.
export const OBCHOD_PELNY = [...OBCHOD_ISD, ...MYSLIWCE_ISD];
const PO_ID = Object.fromEntries(PULPITY_ISD.map((p) => [p.id, p]));
export const pulpitISD = (id) => PULPITY_DOKOW[id] || PROW[id] || PO_ID[id] || PULPITY_MYSLIWCOW[id] || null;
// Pulpit z gotowym tłem (TLA_ISD — 24 grafiki: 12 podwójnych 3840×2160, 12 pojedynczych telefonowych 2160×4680; strefy
// z otworów): domyślnie największe powiększenie, przy którym cała obudowa (`ramka`) jest na ekranie, wyśrodkowana.
// Reforma (mostek_isd_prowizorka.js): pulpit bierze grafikę `grafika` (tło i strefy z otworów — np. reaktory P1–P3
// grafikę L1, obrona LP5 / PP5), a napisy i opisy elementów — ze swojej definicji (po kodzie elementu).
const Z_TLEM = Object.fromEntries(OBCHOD_ISD.map((id) => {
  const pr = PROWIZORKA_ISD[id], t = TLA_ISD[pr?.grafika || id];
  if (!t) return null;
  return [id, { ...PO_ID[id], ...t, id, ...(pr ? { nazwa: pr.nazwa, miejsce: pr.miejsce, grafika: pr.grafika } : {}),
    elementy: t.elementy.map((e) => { const x = pr?.elementy.find((y) => y.kod === e.kod);
      return x ? { ...e, opis: x.opis, ...(x.napis ? { napis: x.napis } : {}) } : e; }),
    tloUrl: new URL('../../' + t.tlo, import.meta.url).href }];
}).filter(Boolean));
// Pulpit w trzech warstwach (mostek_isd_warstwy.js): obudowa bez otworów pod spodem, osprzęt ze sprite'ów w strefach
// z układu, treść z tych samych wiązań — kody elementów jak w grafice pulpitu.
for (const [id, w] of Object.entries(WARSTWY_ISD)) {
  const z = Z_TLEM[id], ob = OBUDOWY_ISD[w.obudowa];
  if (!z || !ob) continue;
  // elementy spoza grafiki pulpitu (np. drugi ekran i suwak ogniwa P2, rufa P na L2) — opis z definicji pulpitu albo `opisy` układu
  const dod = Object.entries(w.dodatkowe || {}).map(([kod, r]) => ({ kod, r, opis: w.opisy?.[kod] || PROWIZORKA_ISD[id]?.elementy.find((e) => e.kod === kod)?.opis || kod }));
  Z_TLEM[id] = { ...z, W: ob.W, H: ob.H, ramka: ob.ramka, tloUrl: ob.tlo, warstwy: true, obudowa: w.obudowa,
    elementy: [...z.elementy, ...dod].filter((e) => w.strefy[e.kod]).map((e) => ({ ...e, strefa: w.strefy[e.kod], ...(w.opisy?.[e.kod] ? { opis: w.opisy[e.kod] } : {}), ...(w.klawisze?.[e.kod] ? { barwa: w.klawisze[e.kod] } : {}) })) };
}
// Doki (mostek_isd_doki.js) i pulpity pilotów (klucze i eskadry, mostek_isd_mysliwce.js): bez grafiki, zawsze telefonowe na
// obudowie pojedynczej.
for (const [id, p] of Object.entries({ ...PULPITY_DOKOW, ...PULPITY_MYSLIWCOW })) {
  const ob = OBUDOWY_ISD.pojedyncza;
  Z_TLEM[id] = { ...p, typ: 'V', W: ob.W, H: ob.H, ramka: ob.ramka, tloUrl: ob.tlo, warstwy: true, obudowa: 'pojedyncza' };
}
// Pulpit bez tła: prowizoryczny układ (mostek_isd_prowizorka.js — tylko najważniejsze funkcje): poziomy na pełny ekran
// (cover, 3840×2160), pionowy (1920×2160) — cała wysokość ekranu.
const PROW = Object.fromEntries(Object.entries(PROWIZORKA_ISD).map(([id, p]) => [id, { ...PO_ID[id], ...p, id }]));
const pulpitSceny = (id) => Z_TLEM[id] || PROW[id] || PO_ID[id] || null;

const SCIANA = new URL('../../assets/wnetrza/isd-mostek-sciana.webp', import.meta.url).href;
const SCIANA_WYS = 1.4;          // wysokość tła ściany względem wysokości pulpitu (dół do dołu)
const OBUDOWA = { ramka: '#1d2328', krawedz: '#56626b', plyta: '#262d33', szczelina: '#11181b' };   // kolor szablonu (do zmiany)
const ZIELONY = '#3df07a', CIEMNY = '#0f2a1a', EKRAN_TLO = '#06121a';
const NS = 'http://www.w3.org/2000/svg';
// Grafiki elementów z wzoru pulpitu (uchwyt suwaka, nakładka fadera, przycisk pod klapką) — na pulpitach z tłem.
const GRAF = (n) => new URL(`../../assets/wnetrza/isd-elementy/${n}.webp`, import.meta.url).href;
const UCHWYT = { src: GRAF('suwak-uchwyt'), prop: 28 / 17 }, NAKLADKA = { src: GRAF('fader-nakladka'), prop: 31 / 23 };
const KLAPKA = { otwarta: GRAF('klapka-otwarta'), zamknieta: GRAF('klapka-zamknieta'), prop: 155 / 69,
  swiatlo: { l: 33.3, t: 39.4, w: 31.9, h: 20 }, zawias: 0.3 };   // światło przełącznika i dolna krawędź uniesionej klapki (ułamki)

// ------------------------------------------------------------------------------------------- wiązania pulpitów
// Kod elementu → tekst elementu starej konsoli (ta sama mechanika i rozkazy) albo funkcja (j, s) → specyfikacja
// { ekran, poz/ustawPoz, zakres/ustawZakres, wl, kolor, klik, etykieta }.
const REAKTOR_E1 = 'REAKTOR GŁÓWNY (jonizacji słonecznej I-a2b) · SIATKA 60×60 (3600 lampek) · ekran dynamiczny · porcje mocy, ciepło, dławienie';
// Lampki 5×3 (G1…G15): 5 głównych żył idących po statku, każda z 3 checkpointami (wiersz po wierszu, od lewej).
// Lampka = ile mocy dochodzi do checkpointu (j.zasil z silnika, 1 = całość): zielona ≥ 95%, żółta ≥ 60%, czerwona poniżej,
// zgaszona — brak mocy. Środek 3. żyły — desynchronizacja manewrowych: świeci, gdy lewa i prawa burta mają inną synchronizację.
const zasilU = (j, k) => j.zasil?.[k] ?? 1;
const syncTL = (b) => (j) => ((j.nastawy?.['sync_uzbr_tl_' + b] ?? 0) >= 0.5 && (j.nastawy?.uzbr_max ?? 1) > 0 ? 1 : zasilU(j, 'bron'));   // P1 „zasil baterię” — tylko gdy reaktor pracuje
const ZYLY = [
  ['lewy generator osłon', zasilanieOslon], ['radar', (j) => zasilU(j, 'podst')], ['prawy generator osłon', zasilanieOslon],
  ['lewy silnik', (j) => zasilU(j, 'sil')], ['środkowy silnik', (j) => zasilU(j, 'sil')], ['prawy silnik', (j) => zasilU(j, 'sil')],
  ['lewe silniki manewrowe', (j) => zasilU(j, 'sil')], ['desynchronizacja silników manewrowych', null], ['prawe silniki manewrowe', (j) => zasilU(j, 'sil')],
  ['lewa bateria turbolaserów', syncTL('l')], ['bateria dział jonowych', (j) => zasilU(j, 'bron')], ['prawa bateria turbolaserów', syncTL('p')],
  ['szybkie działka lewej burty', (j) => zasilU(j, 'bron')], ['szybkie działka dziobowe', (j) => zasilU(j, 'bron')], ['szybkie działka prawej burty', (j) => zasilU(j, 'bron')],
];
const ZYLY_GLOWNE = Object.fromEntries(ZYLY.map(([, f], i) => [`G${i + 1}`, (j) => {
  if (!f) {
    const l = (j.nastawy?.sync_man_l ?? 0) >= 0.5, p = (j.nastawy?.sync_man_p ?? 0) >= 0.5;
    return { wl: l !== p, kolor: '#ff8a30', etykieta: l !== p ? `DESYNCHRONIZACJA — synchronizacja tylko ${l ? 'lewej' : 'prawej'} burty` : 'manewrowe zgodne' };
  }
  const v = f(j);
  return { wl: v > 0.001, kolor: v >= 0.95 ? ZIELONY : v >= 0.6 ? '#ffd23a' : '#ff4433', etykieta: `zasilanie ${Math.round(100 * Math.min(1, v))}%` };
}]));

// Klawisze L1 (K2…K9 na tle pełnoekranowym): napis na klawiszu i wiązanie ze starej konsoli Reaktory.
const KLAWISZE_L1 = [
  ['WZM.\nGENERATOR', 'wzmocnij główny generator mocy'], ['WZM.\nUZBROJENIE', 'wzmocnij reaktor pomocniczy uzbrojenia'],
  ['WYRÓWNAJ\nMOC', 'wyrównaj dystrybucję mocy'], ['WYRÓWNAJ\nBATERIE', 'wyrównaj zasilanie baterii'],
  ['SILNIKI\n→ ZAPAS', 'przełącz silniki na zasilanie zapasowe'], ['SYSTEMY\n→ PRZEDNI', 'przełącz systemy podstawowe na przedni reaktor'],
  ['SYNC UZBR\n↔ RDZEŃ', 'synchronizacja reaktora uzbrojenia z reaktorem głównym'], ['SYNC GEN\n→ OSŁONY', 'synchronizacja generatora z konsolą osłon'],
];

// Napisy na klawiszach z tłem pełnoekranowym (także bez mechaniki).
const NAPISY = { L1: { B1: 'WYRÓWNAJ\nREAKTORY', B2: 'Hz\nAUTO' }, L2: { B1: 'AUTO\nLEWY', B2: 'AUTO\nPRAWY' } };

// L2 Osłony (oba generatory): sektory — [nastawa, opis suwaka, wzmocnienie, napis, kod suwaka, kod klawisza]. Rufa L i rufa P
// osobno, każda pod generatorem swojej burty.
const SEKT_L3 = [
  ['dol_l', 'dolnej osłony lewej burty', 'wzmocnij dolne osłony lewej burty', 'DÓŁ L', 'F1', 'K1'],
  ['gora_l', 'górnej osłony lewej burty', 'wzmocnij górne osłony lewej burty', 'GÓRA L', 'F2', 'K2'],
  ['dziob', 'osłony dziobowej', 'wzmocnij osłony dziobowe', 'DZIÓB', 'F3', 'K3'],
  ['hangar', 'osłony hangarów', 'wzmocnij osłonę hangaru', 'HANGAR', 'F4', 'K4'],
  ['rufa_l', 'lewej osłony rufowej', 'wzmocnij lewą osłonę rufową', 'RUFA L', 'F5', 'K5'],
  ['rufa_p', 'prawej osłony rufowej', 'wzmocnij prawą osłonę rufową', 'RUFA P', 'F8', 'K10'],
  ['gora_p', 'górnej osłony prawej burty', 'wzmocnij górne osłony prawej burty', 'GÓRA P', 'F6', 'K6'],
  ['dol_p', 'dolnej osłony prawej burty', 'wzmocnij dolne osłony prawej burty', 'DÓŁ P', 'F7', 'K7'],
];
const SYNC_L3 = ['synchronizacja z lewą baterią turbolaserów', 'synchronizacja z prawą baterią turbolaserów',
  'synchronizacja z lewym promieniem ściągającym', 'synchronizacja z prawym promieniem ściągającym',
  'synchronizacja osłony rufowej z lewym silnikiem głównym', 'synchronizacja osłony rufowej z prawym silnikiem głównym',
  'synchronizacja osłony rufowej z lewymi silnikami manewrowymi', 'synchronizacja osłony rufowej z prawymi silnikami manewrowymi'];
const kolObc = (v) => (v > 90 ? '#ff4433' : v > 60 ? '#ffd23a' : ZIELONY);
const genL3 = (i) => ({
  ekran: (j) => { const g = j.generatory?.[i]; return g && { ekran: () => ekranZyl(zasilanieOslon(j) > 0 ? g : { ...g, hz_osiagane: 0 }, { okragle: true }) }; },
  lampa: (j) => { const g = j.generatory?.[i]; if (!g) return { wl: false, etykieta: 'brak generatora' };
    const v = g.obciazenie_proc || 0, z = zasilanieOslon(j);
    if (z <= 0) return { wl: true, kolor: '#ff4433', etykieta: 'OSŁONA ZGASZONA — brak mocy: L1 (rozdział: osłony) albo reaktor osłon P2' };
    if (z < 0.95) return { wl: true, kolor: v > 90 ? '#ff4433' : '#ffd23a', etykieta: `za mało mocy — osłona pracuje na ${Math.round(100 * z)}% Hz · obciążenie ${Math.round(v)}%` };
    return { wl: true, kolor: kolObc(v), etykieta: `obciążenie ${Math.round(v)}%${v > 90 ? ' — ALARM' : ''} · martwe żyły ${g.martwe ?? 0}` }; },
  auto: (j, s, w, akcje) => { const g = j.generatory?.[i]; return g && { wl: !!g.auto, etykieta: g.auto ? 'tryb automatyczny' : 'strojenie ręczne — dotknij: AUTO',
    klik: () => akcje.rozkaz({ generator_id: g.id, kod: 'auto', pulpit: 'Osłony' }) }; },
});

// L3 Silniki: trzy piony (lewy, środkowy, prawy) — ekran silnika, 3 lampki, ciąg 100/75/50/0%, klawisze, klapka, synchronizacje.
// Ciąg silnika = nastawa sil_max_l / sil_srodek / sil_max_p (0…1). Prędkość zadana = v_maks × średni ciąg trzech silników
// (serwer i tak ogranicza nią prędkość), różnica burt skręca okręt (więcej z lewej — w prawo), gdy okręt płynie.
const SIL = {
  L: { nazwa: 'lewy', burta: 'l', zakres: 'suwak: maksymalny ciąg lewego silnika głównego', wzm: 'wzmocnij lewy silnik główny', cel: 'gl_l',
    man: [['lewego górnego', 'lewy górny'], ['lewego dolnego', 'lewy dolny']],
    sync: ['synchronizacja lewych silników manewrowych z lewym silnikiem głównym', 'synchronizacja lewego silnika głównego ze środkowym',
      'synchronizacja lewego silnika głównego z osłoną rufową'] },
  P: { nazwa: 'prawy', burta: 'p', zakres: 'suwak: maksymalny ciąg prawego silnika głównego', wzm: 'wzmocnij prawy silnik główny', cel: 'gl_p',
    man: [['prawego górnego', 'prawy górny'], ['prawego dolnego', 'prawy dolny']],
    sync: ['synchronizacja prawych silników manewrowych z prawym silnikiem głównym', 'synchronizacja prawego silnika głównego ze środkowym',
      'synchronizacja prawego silnika głównego z osłoną rufową'] },
  S: { nazwa: 'środkowy', wzm: 'wzmocnij środkowy silnik główny', cel: 'gl_s' },
};
const CIAGI = [1, 0.75, 0.5, 0];
const norm180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180;
const skretJ = (j) => (j.kurs_cel != null ? norm180(j.kurs_cel - j.kurs) : 0);
const KLUCZ_CIAGU = { L: 'sil_max_l', S: 'sil_srodek', P: 'sil_max_p' };
const CZEKA_CIAG = {};   // wysłany, a jeszcze nie odczytany ciąg (żeby drugi przycisk liczył średnią z nowej wartości)
const ciagSil = (j, z) => {
  const k = KLUCZ_CIAGU[z], c = CZEKA_CIAG[k], serwer = j.nastawy?.[k] ?? 0;
  if (j.autopilot || j.prognoza?.silniki) { delete CZEKA_CIAG[k]; return serwer; }   // ciąg ustawia autopilot albo lot z mapy
  if (c && (Math.abs(serwer - c.v) < 1e-6 || Date.now() - c.t > 20000)) delete CZEKA_CIAG[k];
  return CZEKA_CIAG[k]?.v ?? serwer;
};
const AUTOPILOT_SILNIKI = 'Autopilot prowadzi okręt — konsola silników: tylko AWARYJNY STOP, wzmocnienia i synchronizacje.';
async function ustawCiag(j, akcje, z, f) {
  if (!j.nastawy_mozliwe) return akcje.komunikat('Nastawy silników są nieczynne (kod 078).');
  if (j.autopilot) return akcje.komunikat(AUTOPILOT_SILNIKI);
  CZEKA_CIAG[KLUCZ_CIAGU[z]] = { v: f, t: Date.now() };
  // przepustnica = ciąg: silnik pracuje od razu, okręt przyspiesza do prędkości z ciągu (bez osobnego rozkazu prędkości)
  const wpis = CZEKA_CIAG[KLUCZ_CIAGU[z]], wynik = await akcje.rozkaz({ jednostka_id: j.id, kod: 'nastawa', nastawa: KLUCZ_CIAGU[z], wartosc: f, pulpit: 'Silniki' });
  // odmowa — przycisk gaśnie od razu, a nie po 20 s
  if (wynik?.ok === false && CZEKA_CIAG[KLUCZ_CIAGU[z]] === wpis) { delete CZEKA_CIAG[KLUCZ_CIAGU[z]]; akcje.odswiez(); }
}
function wiazaniaSilnikow() {
  const e = {};
  const zasil = (j) => { const v = j.zasil?.sil ?? 1;
    return { wl: v > 0.001, kolor: v >= 0.95 ? ZIELONY : v >= 0.6 ? '#ffd23a' : '#ff4433', etykieta: `zasilanie silników ${Math.round(100 * Math.min(1, v))}%` }; };
  const wzmLampa = (cel) => (j) => { const s = j.wzmocnienia?.[cel];
    return { wl: !!s, kolor: s?.stan === 'dziala' ? '#ffd23a' : '#5a7d6a', etykieta: !s ? 'bez wzmocnienia' : s.stan === 'dziala' ? `wzmocnienie aktywne ${Math.ceil(s.za_s)} s` : `wzmocnienie: ${s.stan} ${Math.ceil(s.za_s)} s` }; };
  for (const [z, d] of Object.entries(SIL)) {
    e['E' + z] = (j) => ({ ekran: () => ekranSilnika(j, z) });
    e[z + 'G2'] = zasil;
    e[z + 'G3'] = wzmLampa(d.cel);
    e[z + 'R'] = d.wzm;
    CIAGI.forEach((f, i) => {
      e[`${z}A${i + 1}`] = (j, s, w, akcje) => ({ wl: j.prognoza?.silniki ? CIAGI.reduce((a, b) => (Math.abs(b - ciagSil(j, z)) < Math.abs(a - ciagSil(j, z)) ? b : a)) === f   // lot z mapy: najbliższy stopień
        : Math.abs(ciagSil(j, z) - f) < 0.01, napis: `CIĄG
${Math.round(f * 100)}%`,
        etykieta: `ciąg silnika ${d.nazwa}ego ${Math.round(f * 100)}% — prędkość zadana = średni ciąg trzech silników`,
        klik: () => ustawCiag(j, akcje, z, f) });
    });
    if (z === 'S') continue;
    e[z + 'G1'] = (j) => { const wl = (j.nastawy?.['sync_man_' + d.burta] ?? 0) >= 0.5;
      return { wl, etykieta: wl ? `manewrowe ${d.burta === 'l' ? 'lewe' : 'prawe'} zsynchronizowane z głównym` : 'manewrowe bez synchronizacji' }; };
    d.man.forEach(([, kto], i) => { e[`${z}B${i + 1}`] = (j, s, w) => ({ ...w[`wzmocnij ${kto} silnik manewrowy`], napis: `WZM. MAN.\n${kto.split(' ')[1].toUpperCase()}` }); });
    e[z + 'B3'] = (j, s, w) => {
      const suwaki = d.man.flatMap(([kogo]) => [w[`suwak: ciąg ${kogo} silnika manewrowego`], w[`suwak: wychylenie dyszy ${kogo} silnika manewrowego`]]).filter(Boolean);
      const prosto = suwaki.every((x) => Math.abs((x.poz ?? 0.5) - 0.5) < 1e-3);
      return { wl: prosto, napis: 'MANEWROWE\nPROSTO', etykieta: prosto ? 'manewrowe: ciąg i dysze na środku' : 'dotknij: ciąg i dysze manewrowych na 50%',
        klik: () => suwaki.forEach((x) => { if (Math.abs((x.poz ?? 0.5) - 0.5) >= 1e-3) x.ustawPoz?.(0.5); }) };
    };
    d.sync.forEach((tekst, i) => { e[`${z}T${i + 1}`] = tekst; });
  }
  e.SG1 = (j) => { const sk = skretJ(j), l = ciagSil(j, 'L'), p = ciagSil(j, 'P');
    const luk = Math.abs(l - p) > 0.01;
    return { wl: Math.abs(sk) > 0.5 || luk, kolor: '#ff8a30', etykieta: Math.abs(sk) > 0.5 ? `skręt ${Math.round(sk)}°` : luk ? `różnica burt ${Math.round(100 * (l - p))}% — okręt na łuku` : 'kurs prosty' }; };
  e.SB1 = (j, s, w) => ({ ...w['wyrównaj ciąg silników'], napis: 'WYRÓWNAJ\nCIĄG' });
  e.SB2 = (j, s, w) => ({ ...w['równaj ciąg z mocą reaktora'], napis: 'CIĄG =\nREAKTOR' });
  e.SB3 = (j, s, w) => ({ ...w['wzmocnij wszystkie silniki manewrowe'], napis: 'WZM.\nMANEWROWE' });
  e.SB4 = (j, s, w, akcje) => ({ napis: 'TRZYMAJ\nKURS', wl: Math.abs(skretJ(j)) <= 0.5, etykieta: 'koniec skrętu: kurs zadany = obecny',
    klik: () => (j.autopilot ? akcje.komunikat(AUTOPILOT_SILNIKI) : j.ster ? akcje.rozkaz({ jednostka_id: j.id, kod: 'ster', kurs: j.kurs, pulpit: 'Silniki' })
      : akcje.komunikat('Ster okrętu jest nieczynny (kod 076).')) });
  // AWARYJNY STOP (także pod autopilotem): autopilot wył., ciąg trzech silników i manewrowe na 0, hamowanie do zera,
  // koniec skrętu — jednym rozkazem na serwerze. W bitwie (bez rozkazu awaryjny_stop) — jak STOP starej konsoli.
  e.SC = (j, s, w, akcje) => { const x = w.STOP; return x && { ...x, etykieta: j.autopilot ? 'AWARYJNY STOP — przejmuje stery od autopilota' : x.etykieta,
    klik: () => {
      for (const z of ['L', 'S', 'P']) CZEKA_CIAG[KLUCZ_CIAGU[z]] = { v: 0, t: Date.now() };
      if (s.realny) return akcje.rozkaz({ jednostka_id: j.id, kod: 'awaryjny_stop', pulpit: 'Silniki' });
      if (j.nastawy_mozliwe) for (const z of ['L', 'S', 'P']) akcje.rozkaz({ jednostka_id: j.id, kod: 'nastawa', nastawa: KLUCZ_CIAGU[z], wartosc: 0, pulpit: 'Silniki' });
      x.klik();
    } }; };
  return e;
}

// Ekran silnika (L3): łuk ciągu 0…100% — wypełnienie: ciąg bieżący, kreska: zadany, przerywany koniec: maksimum burty.
// Widok w jednostkach bitwy (konsole.js SKALA_KM): prędkość j.v w jednostkach/s → km/s.
const SKALA = 10000;
const kmsTekst = (v) => `${Math.round(Math.max(0, v) * SKALA).toLocaleString('pl-PL')} km/s`;

// Ekran silnika: siatka 30 × 30 okrągłych lampek (jak rdzeń reaktora) — świeci tyle lampek, ile ciągu daje silnik
// (bieżący ciąg × 900), rozsianych równomiernie po całej siatce (rangiLampek); lampki między ciągiem bieżącym a nastawionym tlą się bursztynem
// (nastawa, do której silnik jeszcze nie doszedł — np. przy słabym zasilaniu). Bez napisów — same światełka.
// Ruch okrętu → obciążenie silników. Prędkość: j.v z serwera, a gdy jej nie ma (lot automatem, stary lot do planety) —
// szacunek z tego, jak szybko zmienia się pozycja w układzie albo odległość do celu autopilota (czas realny × tempo świata).
// Obciążenie = prędkość / prędkość maksymalna; cel (bursztyn) = prędkość, do której prowadzi ciąg / maksymalna.
const HIST_RUCHU = new Map();
function predkoscKms(j) {
  const v = Math.max(0, (j.v || 0) * SKALA), t = performance.now(), tempo = j.ruch?.tempo || 1;
  const h = HIST_RUCHU.get(j.id) || {}, p = j.lot?.uklad_km, km = autopilotJ(j, {})?.km;
  let est = h.est || 0;
  if (h.t != null) {
    const dt = ((t - h.t) / 1000) * tempo;
    const d = p && h.p ? Math.hypot(p[0] - h.p[0], p[1] - h.p[1]) : km != null && h.km != null ? Math.abs(h.km - km) : null;
    if (d != null && d > 0 && dt > 0.5) est = d / dt;
  }
  if (h.t == null || (p && h.p && (p[0] !== h.p[0] || p[1] !== h.p[1])) || (km != null && km !== h.km)) HIST_RUCHU.set(j.id, { t, p, km, est });
  return v > 0 ? v : est;
}
export function obciazenieSilnikow(j) {
  const vMaks = (j.ruch?.v_maks || j.v_maks || 0) * SKALA;
  if (!vMaks) return { obc: 0, cel: 0, v: 0, vMaks: 0 };
  const v = predkoscKms(j), vCel = Math.max(0, (j.v_cel ?? j.ruch?.cel ?? 0) * SKALA);
  return { obc: Math.min(1, v / vMaks), cel: Math.min(1, vCel / vMaks), v, vMaks };
}

function ekranSilnika(j, z) {
  // Nastawa: ciąg zadany silnika (pod autopilotem — prędkość, do której prowadzi autopilot); bieżący: ile wynika z ruchu
  // okrętu (prędkość / maksymalna), rozłożony na silniki w proporcji nastaw (silnik ze słabszą nastawą daje mniej).
  const r = obciazenieSilnikow(j), naW = ['L', 'S', 'P'].map((x) => ciagSil(j, x)), maks = Math.max(...naW);
  const zad = j.autopilot || maks < 0.005 ? Math.max(r.cel, r.obc) : ciagSil(j, z);
  const udzial = maks >= 0.005 && !j.autopilot ? ciagSil(j, z) / maks : 1;
  // Ciąg otwarty ręką: silnik pracuje od razu z tą mocą, jaką dostaje z L1 i P3 (prędkość rośnie powoli — pokazuje ją L4).
  // Bez ciągu świeci hamowanie, a pod autopilotem — obciążenie z ruchu.
  const reka = maks >= 0.005 && !j.autopilot, stoi = !!j.ruch?.blokada || !!j.lot?.blokada_planety || (j.zasil?.v ?? 1) <= 1e-9;
  const biez = reka ? (stoi ? 0 : ciagSil(j, z) * Math.min(1, j.zasil?.sil ?? 1))
    : r.vMaks ? Math.min(1, r.obc * udzial) : Math.min(1, zad * Math.min(1, j.zasil?.sil ?? 1));
  const mapa = j.prognoza?.silniki ? ciagSil(j, z) : null;   // lot z mapy: ciąg z prognozy trasy
  const K = 30, n = K * K, wl = Math.round((mapa ?? biez) * n), nast = Math.round((mapa ?? zad) * n);
  const pelny = biez > 0.9 ? [255, 210, 58] : [61, 240, 122];
  const rangi = rangiLampek(n, K);
  return siatkaLampek(n, K, (x) => (rangi[x] < wl ? pelny : rangi[x] < nast ? [90, 68, 16] : [18, 50, 34]), { kropki: true });
}

// L4 Nawigacja: układ wokół okrętu (s.uklad z serwera: słońce, planety, trasa autopilota — km względem okrętu, oś y
// na północ), cel autopilota wybierany na ekranie albo z listy, kompas, rozkazy kursu, manewrowanie, synchronizacje.
// Stan pulpitu (st): celUklad — { planeta_id }, { slonce: true } (tylko podgląd studni, autopilot w słońce nie leci)
// albo { k: [kx, ky] od słońca }, skalaUklad, oznaczPunkt.
const NAW = 'Nawigacja';
const SKALE_L6 = [['blisko', 'BLISKO', 'okręt w środku, 3 mln km'], ['okolica', 'OKOLICA', 'okręt w środku, do najbliższej planety'],
  ['uklad', 'CAŁY\nUKŁAD', 'słońce w środku, wszystkie planety']];
const kmTekst = (km) => (km >= 1e9 ? `${(km / 1.496e8).toFixed(1)} AU` : km >= 1e6 ? `${(km / 1e6).toFixed(1)} mln km`
  : km >= 10 ? `${Math.round(km).toLocaleString('pl-PL')} km` : `${km.toFixed(2)} km`);
const namiar = (dx, dy) => ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
const autopilotJ = (j, s) => j.autopilot || s.uklad?.autopilot || s.autoPole || null;
// Symulacja (bitwa) nie ma układu gwiezdnego: ekran nawigacji pokazuje pole walki — okręty (można je wybrać na cel)
// i klucze, w km względem okrętu. null — jest układ albo to prawdziwy lot między układami.
function poleWalki(j, s) {
  if (s.uklad || s.realny || !j) return null;
  const k = (o) => [(o.x - j.x) * SKALA, (o.y - j.y) * SKALA];
  return { tu: [j.x * SKALA, j.y * SKALA],
    okrety: (s.jednostki || []).filter((o) => o.id !== j.id && o.stan === 'w_bitwie').map((o) => ({ id: o.id, nazwa: o.nazwa || o.profil, k: k(o), kurs: o.kurs, swoj: o.strona === j.strona })),
    klucze: (s.klucze || []).filter((o) => o.stan === 'w_locie').map((o) => ({ k: k(o), swoj: o.strona === j.strona })) };
}
// cel wybrany na pulpicie: { nazwa, k (względem okrętu), planeta? }
function celL6(s, st) {
  const u = s.uklad, c = st.celUklad;
  const pole = c && poleWalki(wlasna(s), s);
  if (pole) {
    if (c.okret) { const o = pole.okrety.find((x) => x.id === c.okret); return o ? { nazwa: o.nazwa, k: o.k, okret: o } : null; }
    return c.pole ? { nazwa: 'punkt', k: [c.k[0] - pole.tu[0], c.k[1] - pole.tu[1]] } : null;
  }
  if (!u || !c || c.okret || c.pole) return null;
  if (c.planeta_id) { const p = u.planety.find((x) => x.id === c.planeta_id); return p && { nazwa: p.nazwa, k: p.k, planeta: p, cialo: p }; }
  if (c.slonce) return { nazwa: 'słońce', k: u.slonce.k, slonce: true, cialo: u.slonce };
  return { nazwa: 'punkt układu', k: [c.k[0] - u.tu[0], c.k[1] - u.tu[1]] };
}
// zagrożenia: ciało na kursie w ciągu 10 min lotu (zbliżenie poniżej 5 promieni) i studnie, w których okręt jest
function zagrozeniaL6(j, s) {
  const u = s.uklad;
  if (!u) return { kolizja: null, studnia: null };
  const ciala = [{ nazwa: 'słońce', ...u.slonce }, ...u.planety];
  const kr = (j.kurs * Math.PI) / 180, vx = Math.sin(kr), vy = Math.cos(kr), droga = Math.max(0, j.v) * SKALA * 600;
  let kolizja = null, studnia = null;
  for (const c of ciala) {
    const d = Math.hypot(c.k[0], c.k[1]);
    if (d < c.studnia_km && (!studnia || d / c.studnia_km < studnia.f)) studnia = { nazwa: c.nazwa, f: d / c.studnia_km };
    const t = Math.max(0, Math.min(droga, c.k[0] * vx + c.k[1] * vy));
    const min = Math.hypot(c.k[0] - vx * t, c.k[1] - vy * t);
    if (droga > 0 && t > 0 && min < c.r_km * 5 && (!kolizja || t < kolizja.za_km)) kolizja = { nazwa: c.nazwa, za_km: t, z_prawej: c.k[0] * vy - c.k[1] * vx > 0 };
  }
  return { kolizja, studnia };
}
const sterL6 = (j, akcje, w) => (j.ster ? akcje.rozkaz({ jednostka_id: j.id, kod: 'ster', pulpit: NAW, ...w })
  : akcje.komunikat('Ster okrętu jest nieczynny (kod 076).'));
const ciagZero = (j, akcje) => { if (j.nastawy_mozliwe) for (const z of ['L', 'S', 'P']) if (ciagSil(j, z) > 0) {
  CZEKA_CIAG[KLUCZ_CIAGU[z]] = { v: 0, t: Date.now() };
  akcje.rozkaz({ jednostka_id: j.id, kod: 'nastawa', nastawa: KLUCZ_CIAGU[z], wartosc: 0, pulpit: NAW });
} };
// Przewidywana trasa autopilota — ta sama co na mapie galaktyki (js/rdzen/autopilot.js, sterownik i fizyka serwera):
// od bieżącego ruchu okrętu (prędkość, kurs, skręt z pulpitów) do celu. Autopilot w toku — jego cel i pozostała trasa;
// bez autopilota — wybrany cel (daleka orbita planety albo punkt), tam poleci po AUTOPILOT DO CELU. Liczona na nowo
// co pół sekundy, więc nadąża za okrętem sterowanym ręcznie. Km względem okrętu (okręt w [0, 0]); planeta krąży
// z prędkością z serwera (p.v). null — bez celu albo serwer bez parametrów sterownika (j.ruch.ap).
let pamiecL6 = null;
function trasaL6(j, s, st) {
  const u = s.uklad, ap = j.ruch?.ap;
  if (!u || !ap) return null;
  const auto = u.autopilot, c = celL6(s, st);
  if (auto?.mapa && auto.trasa?.length > 1) return { punkty: auto.trasa, czas: auto.za_s, przylot: true, obrot: 0, plan: false };   // lot z mapy: trasa z mapy
  let trasa, pl = null, ro = 0, k = null, plan = false;
  if (autopilotJ(j, s) && auto?.trasa?.length > 1) {
    trasa = auto.trasa;
    pl = auto.planeta_id != null ? u.planety.find((p) => p.id === auto.planeta_id) || null : null;
    ro = auto.orbita_km || 0; k = auto.cel || trasa[trasa.length - 1];
  } else if (c && !c.slonce) {
    plan = true; trasa = [[0, 0], c.k];
    pl = c.planeta || null; ro = pl ? (pl.orbity_km?.daleka || pl.r_km * 15) : 0; k = c.k;
  } else return null;
  const klucz = [Math.floor(Date.now() / 500), plan, pl?.id, k?.[0], k?.[1], trasa.length].join('|');
  if (pamiecL6?.klucz === klucz) return pamiecL6.w;
  const pozPl = pl ? (t) => [pl.k[0] + (pl.v?.[0] || 0) * t, pl.k[1] + (pl.v?.[1] || 0) * t] : null;
  const w = symulujAutopilota({ k: [0, 0], kurs: j.kurs, v: Math.max(0, j.v) * SKALA, trasa, krok: 1, celW: celAutopilota(k, pozPl, ro), p: ap });
  pamiecL6 = { klucz, w: w && { ...w, plan } };
  return pamiecL6.w;
}
// Autopilot w symulacji prowadzi z pulpitu rozkazami steru: obrót w miejscu na cel, pełny ciąg, hamowanie przed celem
// (przy pełnej prędkości okręt zataczałby łuk o promieniu milionów km, dlatego najpierw obrót). Krok po każdym odczycie
// stanu. Inny rozkaz steru albo suwak skrętu odbiera mu stery. Przyspieszenie jak api/bitwa_silnik.php.
const PRZYSP_KMS2 = { ISD_I: 2300 * 0.00980665, MC80: 3450 * 0.00980665 };
const POSTOJ_KM = 10000;   // przed okrętem; do punktu — na miejsce
const przyspKm = (j) => PRZYSP_KMS2[j.profil] || 0.005 * SKALA;
const drogaDo = (c) => Math.max(0, Math.hypot(c.k[0], c.k[1]) - (c.okret ? POSTOJ_KM : 0));
const czasLotuPola = (j, c) => Math.abs(norm180(namiar(c.k[0], c.k[1]) - j.kurs)) / ((j.obrot_deg_min || 30) / 60) + 2 * Math.sqrt(drogaDo(c) / przyspKm(j));
function prowadzPole(s, st, akcje) {
  const j = s?.jednostki?.length ? wlasna(s) : null, a = st.autoPole;
  if (s) s.autoPole = null;
  if (!a || !j) return;
  const c = poleWalki(j, s) && celL6(s, { celUklad: a.cel });
  const koniec = (tekst) => { st.autoPole = null; akcje.komunikat(tekst); };
  if (!c) return koniec('Autopilot: cel zniknął z pola walki.');
  const teraz = Date.now(), odRozkazu = teraz - a.t, nam = Math.round(namiar(c.k[0], c.k[1]) * 10) / 10, d = drogaDo(c), v = Math.max(0, j.v) * SKALA;
  s.autoPole = { cel: c.nazwa, km: Math.hypot(c.k[0], c.k[1]) };
  if (s.pauza) { a.t = teraz; return; }
  // rozkaz steru działa po 3 s; potem inny kurs albo prędkość zadana znaczy, że ktoś przejął stery
  if (odRozkazu > 9000 && a.v != null && (Math.abs((j.v_cel ?? 0) - a.v) > 0.01 || Math.abs(norm180((j.kurs_cel ?? j.kurs) - a.kurs)) > 1)
    || (j.nastawy?.man_skret_l || 0) + (j.nastawy?.man_skret_p || 0) > 0.001) {
    s.autoPole = null;
    return koniec('Autopilot wyłączony — ster przejęty ręcznie.');
  }
  const ster = (vz) => { a.v = vz; a.kurs = nam; a.t = teraz; sterL6(j, akcje, { kurs: nam, v: vz }); };
  if (a.v == null) return ster(0);
  if (d < 3000 && v < 200) { s.autoPole = null; if (a.v > 0) ster(0); return koniec(`Autopilot: u celu — ${c.nazwa}.`); }
  if (a.v > 0) {
    if (d <= (v * v) / (2 * przyspKm(j)) + v * 8) return ster(0);   // zapas na czas, zanim rozkaz zadziała
    if (odRozkazu > 6000 && Math.abs(norm180(nam - a.kurs)) > 2) return ster(Math.abs(norm180(nam - j.kurs)) > 20 ? 0 : a.v);
  } else if (odRozkazu > 4000) {
    if (Math.abs(norm180(nam - j.kurs)) < 3 && v < 200) return ster(j.v_maks || 0.3);
    if (Math.abs(norm180(nam - a.kurs)) > 2) return ster(0);
  }
}
function autopilotDoCelu(j, s, st, akcje) {
  if (poleWalki(j, s)) {
    const c = celL6(s, st);
    if (!c) return akcje.komunikat('Najpierw wybierz cel: okręt na ekranie albo z listy (albo OZNACZ PUNKT).');
    if (!j.ster) return sterL6(j, akcje, {});
    st.autoPole = { cel: st.celUklad, v: null, kurs: null, t: Date.now() };
    return akcje.odswiez();
  }
  const u = s.uklad, c = st.celUklad;
  if (!u) return akcje.komunikat('Autopilot w układzie: okręt nie jest w układzie gwiezdnym.');
  if (!c) return akcje.komunikat('Najpierw wybierz cel: planetę na ekranie układu albo z listy (albo OZNACZ PUNKT).');
  if (c.slonce) return akcje.komunikat('Słońce jest wybrane tylko do podglądu studni grawitacyjnej. Autopilot w słońce nie poleci: wybierz planetę albo punkt.');
  return akcje.rozkaz({ jednostka_id: j.id, kod: 'autopilot', pulpit: NAW, ...(c.planeta_id ? { planeta_id: c.planeta_id } : { kx: c.k[0], ky: c.k[1] }) });
}

// E1 w symulacji: pole walki — okręt w środku, północ u góry.
function ekranPola(j, s, st, akcje, pole) {
  const tryb = st.skalaUklad || 'okolica', odl = (o) => Math.hypot(o.k[0], o.k[1]), cel = celL6(s, st), auto = s.autoPole;
  const okrety = pole.okrety.map(odl);
  const R = tryb === 'blisko' ? 50000 : tryb === 'okolica' ? Math.max(50000, 1.3 * (okrety.length ? Math.min(...okrety) : 100000))
    : Math.max(50000, 1.1 * Math.max(0, ...okrety, ...pole.klucze.map(odl), cel ? odl(cel) : 0));
  const m = 140 / R, X = (k) => k[0] * m, Y = (k) => -k[1] * m, poza = (k) => Math.abs(X(k)) > 146 || Math.abs(Y(k)) > 146;
  const barwaS = (o) => (o.swoj ? '#7fb4d8' : '#ff6b55');
  const el = svg('svg', { viewBox: '-150 -150 300 300', style: `width:100%;height:100%;display:block;background:${EKRAN_TLO};cursor:crosshair` },
    ...[0.25, 0.5, 1].map((f) => svg('circle', { cx: 0, cy: 0, r: 140 * f, fill: 'none', stroke: '#123a30', 'stroke-width': 0.6 })),
    svg('text', { x: -146, y: 146, fill: '#4d8a78', 'font-size': 9 }, `pole walki · zasięg ${kmTekst(R)}${st.oznaczPunkt ? ' · DOTKNIJ PUNKT' : ''}`),
    ...pole.klucze.filter((o) => !poza(o.k)).map((o) => svg('circle', { cx: X(o.k), cy: Y(o.k), r: 1.6, fill: barwaS(o), opacity: 0.75 })),
    cel ? svg('line', { x1: 0, y1: 0, x2: X(cel.k), y2: Y(cel.k), stroke: auto ? '#4de2c9' : '#a6adb5', 'stroke-width': 1.2, 'stroke-dasharray': '5 4' }) : '',
    ...pole.okrety.flatMap((o) => {
      const wyb = cel?.okret?.id === o.id;
      if (poza(o.k)) { const f = 134 / Math.max(Math.abs(X(o.k)), Math.abs(Y(o.k)));   // poza ekranem — znak na krawędzi w swoim namiarze
        return [svg('circle', { cx: X(o.k) * f, cy: Y(o.k) * f, r: 3, fill: 'none', stroke: wyb ? '#ffd7a0' : barwaS(o), 'stroke-width': 1.2 })]; }
      const x = X(o.k), y = Y(o.k), wLewo = x > 60;
      return [svg('path', { d: 'M 0 -7 L 4.5 5 L 0 2.5 L -4.5 5 Z', fill: wyb ? '#ffd7a0' : barwaS(o), transform: `translate(${x} ${y}) rotate(${o.kurs || 0})` }),
        wyb ? svg('circle', { cx: x, cy: y, r: 10, fill: 'none', stroke: '#ffd7a0', 'stroke-width': 1.2 }) : '',
        svg('text', { x: x + (wLewo ? -11 : 11), y: y - 5, 'text-anchor': wLewo ? 'end' : 'start', fill: wyb ? '#ffd7a0' : barwaS(o), 'font-size': 8 }, o.nazwa)];
    }),
    cel && !cel.okret ? svg('path', { d: `M ${X(cel.k) - 5} ${Y(cel.k) - 5} l 10 10 M ${X(cel.k) - 5} ${Y(cel.k) + 5} l 10 -10`, stroke: '#ffd7a0', 'stroke-width': 1.5 }) : '',
    (() => { const kr = (j.kurs * Math.PI) / 180, dl = Math.min(140, Math.max(0, j.v) * SKALA * 60 * m);   // droga w minutę
      return dl > 2 ? svg('line', { x1: 0, y1: 0, x2: Math.sin(kr) * dl, y2: -Math.cos(kr) * dl, stroke: '#3df07a', 'stroke-width': 1 }) : ''; })(),
    svg('path', { d: 'M 0 -7 L 4.5 5 L 0 2.5 L -4.5 5 Z', fill: '#3df07a', transform: `rotate(${j.kurs})` }));
  el.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const pt = el.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
    const q = pt.matrixTransform(el.getScreenCTM().inverse());
    if (st.oznaczPunkt) { st.celUklad = { pole: true, k: [pole.tu[0] + q.x / m, pole.tu[1] - q.y / m] }; st.oznaczPunkt = false; return akcje.odswiez(); }
    const traf = pole.okrety.map((o) => { const f = poza(o.k) ? 134 / Math.max(Math.abs(X(o.k)), Math.abs(Y(o.k))) : 1; return [o, Math.hypot(X(o.k) * f - q.x, Y(o.k) * f - q.y)]; })
      .sort((a, b) => a[1] - b[1])[0];
    if (!traf || traf[1] > 14) return akcje.komunikat('Dotknij okrętu albo naciśnij OZNACZ PUNKT i dotknij miejsca na mapie.');
    st.celUklad = { okret: traf[0].id };
    akcje.odswiez();
  });
  return el;
}

// E1: mapa układu. Skala blisko / okolica — okręt w środku; cały układ — słońce w środku.
function ekranUkladu(j, s, st, akcje) {
  const u = s.uklad, pole = poleWalki(j, s);
  if (pole) return ekranPola(j, s, st, akcje, pole);
  if (!u) return h('div.isd-tekst-ekranu.przygaszony', 'Poza układem gwiezdnym — mapa układu niedostępna.');
  const tryb = st.skalaUklad || 'okolica';
  const najblizsza = Math.min(...u.planety.map((p) => Math.hypot(p.k[0], p.k[1])));
  const [sx, sy] = tryb === 'uklad' ? u.slonce.k : [0, 0];
  const R = tryb === 'blisko' ? 3e6 : tryb === 'okolica' ? Math.max(3e6, najblizsza * 1.3)
    : 1.1 * Math.max(...u.planety.map((p) => p.orbita_km), Math.hypot(u.slonce.k[0], u.slonce.k[1]));
  const m = 140 / R, X = (k) => (k[0] - sx) * m, Y = (k) => -(k[1] - sy) * m;
  const cel = celL6(s, st), auto = autopilotJ(j, s), trasa = u.autopilot?.trasa || [], przew = trasaL6(j, s, st);
  const el = svg('svg', { viewBox: '-150 -150 300 300', style: `width:100%;height:100%;display:block;background:${EKRAN_TLO};cursor:crosshair` },
    ...[0.25, 0.5, 1].map((f) => svg('circle', { cx: X([0, 0]), cy: Y([0, 0]), r: 140 * f, fill: 'none', stroke: '#123a30', 'stroke-width': 0.6 })),
    svg('text', { x: -146, y: 146, fill: '#4d8a78', 'font-size': 9 }, `zasięg ${kmTekst(R)}${st.oznaczPunkt ? ' · DOTKNIJ PUNKT' : ''}`),
    ...u.planety.filter((p) => !p.ksiezyc).map((p) => svg('circle', { cx: X(u.slonce.k), cy: Y(u.slonce.k), r: p.orbita_km * m, fill: 'none', stroke: '#1a2f3a', 'stroke-width': 0.5 })),
    // Studnia grawitacyjna słońca (przerywana, gdy widać ją na ekranie) i samo słońce; słońce też da się wybrać.
    u.slonce.studnia_km * m > 4 && !cel?.slonce ? svg('circle', { cx: X(u.slonce.k), cy: Y(u.slonce.k), r: u.slonce.studnia_km * m, fill: 'none', stroke: '#5a4a2a', 'stroke-width': 0.6, 'stroke-dasharray': '2 2' }) : '',
    svg('circle', { cx: X(u.slonce.k), cy: Y(u.slonce.k), r: Math.max(3, u.slonce.r_km * m), fill: '#ffd23a' }),
    cel?.slonce ? svg('circle', { cx: X(u.slonce.k), cy: Y(u.slonce.k), r: Math.max(7, u.slonce.r_km * m + 4), fill: 'none', stroke: '#ffd7a0', 'stroke-width': 1.2 }) : '',
    ...u.planety.flatMap((p) => {
      const wyb = cel?.planeta?.id === p.id, rs = p.studnia_km * m;
      return [rs > 4 && !wyb ? svg('circle', { cx: X(p.k), cy: Y(p.k), r: rs, fill: 'none', stroke: '#3a4b6a', 'stroke-width': 0.6, 'stroke-dasharray': '2 2' }) : '',
        svg('circle', { cx: X(p.k), cy: Y(p.k), r: Math.max(p.ksiezyc ? 1.5 : 2.5, p.r_km * m), fill: wyb ? '#ffd7a0' : '#7fb4d8' }),
        wyb ? svg('circle', { cx: X(p.k), cy: Y(p.k), r: Math.max(7, p.r_km * m + 4), fill: 'none', stroke: '#ffd7a0', 'stroke-width': 1.2 }) : '',
        p.ksiezyc && !wyb ? '' : svg('text', { x: X(p.k) + 5, y: Y(p.k) - 4, fill: wyb ? '#ffd7a0' : '#8fb8cf', 'font-size': 8 }, p.nazwa)];
    }),
    // przewidywana trasa autopilota (łuk od bieżącego ruchu); bez parametrów z serwera — łamana trasy jak dawniej
    przew && przew.punkty.length > 1 ? svg('polyline', { points: przew.punkty.map((k) => `${X(k).toFixed(1)},${Y(k).toFixed(1)}`).join(' '), fill: 'none',
      stroke: przew.plan ? '#a6adb5' : '#4de2c9', 'stroke-width': 1.2, 'stroke-dasharray': przew.plan ? '5 4' : '4 3' })
      : auto && trasa.length > 1 ? svg('polyline', { points: trasa.map((k) => `${X(k).toFixed(1)},${Y(k).toFixed(1)}`).join(' '), fill: 'none', stroke: '#4de2c9', 'stroke-width': 1.2, 'stroke-dasharray': '4 3' }) : '',
    cel && !cel.cialo ? svg('path', { d: `M ${X(cel.k) - 5} ${Y(cel.k) - 5} L ${X(cel.k) + 5} ${Y(cel.k) + 5} M ${X(cel.k) - 5} ${Y(cel.k) + 5} L ${X(cel.k) + 5} ${Y(cel.k) - 5}`, stroke: '#ffd7a0', 'stroke-width': 1.5 }) : '',
    // Studnia grawitacyjnej wybranego ciała (planeta, księżyc, słońce): wypełniony krąg i promień — w niej okręt pełznie
    // (kordon, api/kordon.php). Także mała (co najmniej obwódka przy ciele) i wychodząca poza ekran.
    ...(cel?.cialo ? (() => {
      const c = cel.cialo, rs = c.studnia_km * m, rc = Math.max(c.ksiezyc ? 1.5 : 2.5, c.r_km * m), rr = Math.max(rs, rc + 3);
      const w = Math.hypot(c.k[0], c.k[1]) < c.studnia_km;
      return [svg('circle', { cx: X(c.k), cy: Y(c.k), r: rr, fill: 'rgba(255, 154, 58, 0.10)', stroke: w ? '#ff5a3a' : '#ff9a3a', 'stroke-width': 1.3 }),
        svg('text', { x: X(c.k), y: Math.max(-136, Y(c.k) - Math.min(rr, 120) - 3), 'text-anchor': 'middle', fill: w ? '#ff7a5a' : '#ffb870', 'font-size': 8 },
          `studnia ${kmTekst(c.studnia_km)}${w ? ' · JESTEŚ W ŚRODKU' : ''}`)];
    })() : []),
    (() => { const kr = (j.kurs * Math.PI) / 180, dl = Math.min(140, Math.max(0, j.v) * SKALA * 600 * m);
      return dl > 2 ? svg('line', { x1: X([0, 0]), y1: Y([0, 0]), x2: X([0, 0]) + Math.sin(kr) * dl, y2: Y([0, 0]) - Math.cos(kr) * dl, stroke: '#3df07a', 'stroke-width': 1 }) : ''; })(),
    svg('path', { d: 'M 0 -7 L 4.5 5 L 0 2.5 L -4.5 5 Z', fill: '#3df07a', transform: `translate(${X([0, 0])} ${Y([0, 0])}) rotate(${j.kurs})` }));
  el.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const pt = el.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
    const q = pt.matrixTransform(el.getScreenCTM().inverse());
    const traf = u.planety.map((p) => [p, Math.hypot(X(p.k) - q.x, Y(p.k) - q.y)]).sort((a, b) => a[1] - b[1])[0];
    const dSlonca = Math.hypot(X(u.slonce.k) - q.x, Y(u.slonce.k) - q.y);
    if (!st.oznaczPunkt && traf && traf[1] < 10 && traf[1] <= dSlonca) st.celUklad = { planeta_id: traf[0].id };
    else if (!st.oznaczPunkt && dSlonca < Math.max(10, u.slonce.r_km * m + 4)) st.celUklad = { slonce: true };
    else if (st.oznaczPunkt) { st.celUklad = { k: [u.tu[0] + sx + q.x / m, u.tu[1] + sy - q.y / m] }; st.oznaczPunkt = false; }
    else return akcje.komunikat('Dotknij planety albo naciśnij OZNACZ PUNKT i dotknij miejsca na mapie.');
    akcje.odswiez();
  });
  return el;
}

// E2: kompas — zwrot dziobu, kurs zadany, prędkość, skręt.
function ekranKompasu(j, s, st) {
  const sk = skretJ(j), kc = j.kurs_cel;
  const c = s && st ? celL6(s, st) : null, naCel = c ? Math.round(namiar(c.k[0], c.k[1])) : null;
  const st3 = (x) => `${String(Math.round(((x % 360) + 360) % 360)).padStart(3, '0')}°`;
  return svg('svg', { viewBox: '0 0 300 300', style: `width:100%;height:100%;display:block;background:${EKRAN_TLO}` },
    svg('circle', { cx: 150, cy: 140, r: 110, fill: 'none', stroke: '#1d4a3c', 'stroke-width': 3 }),
    ...Array.from({ length: 36 }, (_, i) => { const a = (i * 10 * Math.PI) / 180, r0 = i % 3 ? 102 : 94;
      return svg('line', { x1: 150 + Math.sin(a) * r0, y1: 140 - Math.cos(a) * r0, x2: 150 + Math.sin(a) * 110, y2: 140 - Math.cos(a) * 110, stroke: '#3a7a64', 'stroke-width': i % 9 ? 1 : 2 }); }),
    ...[['N', 0], ['E', 90], ['S', 180], ['W', 270]].map(([t, a]) => svg('text', { x: 150 + Math.sin((a * Math.PI) / 180) * 80, y: 145 - Math.cos((a * Math.PI) / 180) * 80, 'text-anchor': 'middle', fill: '#8fd4b0', 'font-size': 15 }, t)),
    kc != null ? svg('path', { d: 'M 150 26 L 158 12 L 142 12 Z', fill: '#ffd7a0', transform: `rotate(${kc} 150 140)` }) : '',
    svg('path', { d: 'M 150 50 L 160 140 L 150 132 L 140 140 Z', fill: '#3df07a', transform: `rotate(${j.kurs} 150 140)` }),
    svg('circle', { cx: 150, cy: 140, r: 5, fill: '#3df07a' }),
    svg('text', { x: 150, y: 178, 'text-anchor': 'middle', fill: '#cfeedd', 'font-size': 22 }, `${Math.round(j.kurs)}°`),
    s?.realny && j.nastawy && !('man_skret_l' in j.nastawy)
      ? svg('text', { x: 150, y: 204, 'text-anchor': 'middle', fill: '#ff4433', 'font-size': 10 }, 'SERWER BEZ MANEWROWYCH')
      : j.ruch?.blokada ? svg('text', { x: 150, y: 204, 'text-anchor': 'middle', fill: '#ff4433', 'font-size': 10 }, 'BLOKADA — BEZ OBROTU') : '',
    // kurs, na którym okręt ma być: zadany (ster / autopilot) i namiar na wybrany cel
    svg('text', { x: 8, y: 18, fill: kc != null ? '#ffd7a0' : '#4d6b5e', 'font-size': 13 }, kc != null ? `ZADANY ${st3(kc)}` : 'ZADANY —'),
    naCel != null ? svg('text', { x: 292, y: 18, 'text-anchor': 'end', fill: '#9ff5e6', 'font-size': 13 }, `NA CEL ${st3(naCel)}`) : '',
    naCel != null ? svg('path', { d: 'M 150 22 L 155 32 L 145 32 Z', fill: '#9ff5e6', transform: `rotate(${naCel} 150 140)` }) : '',
    // prędkość i skręt w osobnych wierszach (długie liczby nie mogą wejść na siebie)
    svg('text', { x: 150, y: 270, 'text-anchor': 'middle', fill: '#cfeedd', 'font-size': 14 }, `${kmsTekst(j.v)} → ${kmsTekst(j.v_cel ?? j.v)}`),
    svg('text', { x: 150, y: 291, 'text-anchor': 'middle', fill: Math.abs(sk) > 0.5 ? '#ff8a30' : '#4d6b5e', 'font-size': 14 },
      Math.abs(sk) > 0.5 ? `skręt ${sk > 0 ? '→' : '←'} ${Math.abs(Math.round(sk))}°` : 'kurs osiągnięty'));
}

// E3: cel i autopilot — stan lotu, wybrany cel, lista planet (dotknij — cel).
function ekranCelu(j, s, st, akcje) {
  const u = s.uklad, pole = poleWalki(j, s), cel = celL6(s, st), auto = autopilotJ(j, s), przew = trasaL6(j, s, st);
  const wiersz = (a, b, kol = '#cfeedd') => h('div', { style: `display:flex;justify-content:space-between;color:${kol}` }, h('span', a), h('span', b));
  const d = cel ? Math.hypot(cel.k[0], cel.k[1]) : null, vm = j.v_maks || 5.666;
  const lista = (u?.planety || []).map((p) => [p, Math.hypot(p.k[0], p.k[1])]).sort((a, b) => a[1] - b[1]).slice(0, 9);
  return h('div', { style: `display:flex;flex-direction:column;gap:3px;width:100%;height:100%;padding:8px;box-sizing:border-box;background:${EKRAN_TLO};font:13px/1.25 ui-monospace,Consolas,monospace;color:#cfeedd` },
    h('div', { style: `color:${auto ? '#4de2c9' : '#ffd7a0'};letter-spacing:2px` }, auto ? `AUTOPILOT → ${String(auto.cel || cel?.nazwa || 'cel').toUpperCase()}` : 'STER RĘCZNY'),
    auto?.km != null ? wiersz('do celu', kmTekst(auto.km)) : '',
    wiersz('cel', cel ? cel.nazwa : '—', cel ? '#ffd7a0' : '#4d6b5e'),
    d != null ? wiersz('odległość · namiar', `${kmTekst(d)} · ${Math.round(namiar(cel.k[0], cel.k[1]))}°`) : '',
    // studnia grawitacyjna wybranego ciała: promień i czy okręt jest w środku (tam pełznie, kordon)
    cel?.cialo ? wiersz('studnia', `${kmTekst(cel.cialo.studnia_km)}${d < cel.cialo.studnia_km ? ' · w środku' : ` · ${kmTekst(d - cel.cialo.studnia_km)} do granicy`}`,
      d < cel.cialo.studnia_km ? '#ff7a5a' : '#ffb870') : '',
    // dolot autopilota liczony od bieżącego ruchu (łuk, zawracanie, hamowanie) — jak na mapie galaktyki
    przew ? wiersz(przew.plan ? 'dolot autopilotem' : 'do przylotu', przew.przylot ? mmssL6(przew.czas) : 'ponad 12 h', przew.plan ? '#a6adb5' : '#4de2c9')
      : pole && cel ? wiersz('dolot autopilotem', mmssL6(czasLotuPola(j, cel)))
      : d != null && !cel.slonce ? wiersz('dolot (pełny ciąg)', mmssL6(d / vm + 120)) : '',
    przew && przew.obrot > 1 ? wiersz('obrót na kurs', mmssL6(przew.obrot)) : '',
    h('div', { style: 'margin-top:4px;color:#4d8a78;font-size:11px' }, u ? 'CIAŁA UKŁADU — dotknij, żeby wybrać cel' : pole ? (pole.okrety.length ? 'OKRĘTY — dotknij, żeby wybrać cel' : 'brak innych okrętów — OZNACZ PUNKT') : 'poza układem'),
    ...(pole ? pole.okrety.map((o) => [o, Math.hypot(o.k[0], o.k[1])]).sort((a, b) => a[1] - b[1]).slice(0, 9).map(([o, dd]) => {
      const wyb = cel?.okret?.id === o.id, b = h('div', { style: `display:flex;justify-content:space-between;gap:6px;padding:1px 4px;cursor:pointer;color:${wyb ? '#ffd7a0;background:#3a2d12' : o.swoj ? '#9fc8e4' : '#ff8a78'}` },
        h('span', o.nazwa), h('span', { style: 'white-space:nowrap' }, kmTekst(dd)));
      b.addEventListener('click', (ev) => { ev.stopPropagation(); st.celUklad = { okret: o.id }; akcje.odswiez(); });
      return b; }) : []),
    ...(u ? [(() => { const wyb = !!cel?.slonce, b = h('div', { style: `display:flex;justify-content:space-between;padding:1px 4px;cursor:pointer;${wyb ? 'background:#3a2d12;color:#ffd7a0' : ''}` },
      h('span', 'słońce (tylko studnia)'), h('span', kmTekst(Math.hypot(u.slonce.k[0], u.slonce.k[1]))));
      b.addEventListener('click', (ev) => { ev.stopPropagation(); st.celUklad = { slonce: true }; akcje.odswiez(); });
      return b; })()] : []),
    ...lista.map(([p, dd]) => { const wyb = cel?.planeta?.id === p.id;
      const b = h('div', { style: `display:flex;justify-content:space-between;padding:1px 4px;cursor:pointer;${wyb ? 'background:#3a2d12;color:#ffd7a0' : ''}` },
        h('span', `${p.ksiezyc ? '· ' : ''}${p.nazwa}${u.orbita_planety_id === p.id ? ' (orbita)' : ''}`), h('span', kmTekst(dd)));
      b.addEventListener('click', (ev) => { ev.stopPropagation(); st.celUklad = { planeta_id: p.id }; akcje.odswiez(); });
      return b; }));
}
const mmssL6 = (sek) => { const m = Math.round(sek / 60); return m >= 120 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };

function wiazaniaNawigacji() {
  const e = {};
  const cel = (s, st) => celL6(s, st);
  e.E1 = (j, s, w, akcje, st) => ({ ekran: () => ekranUkladu(j, s, st, akcje) });
  e.E2 = (j, s, w, akcje, st) => ({ ekran: () => ekranKompasu(j, s, st) });
  e.E3 = (j, s, w, akcje, st) => ({ ekran: () => ekranCelu(j, s, st, akcje) });
  // Suwaki skrętu = silniki manewrowe: 0 (domyślnie) — nie skręca; w górę — okręt obraca się w tę stronę (pełny suwak
  // = obrót profilu, ISD 30°/min), także w miejscu. Ręka na suwaku odbiera stery autopilotowi.
  const skretSuwak = (b) => (j, s, w, akcje, st) => { const n = nastawyKonsoli(j, st, akcje, NAW), obr = j.obrot_deg_min || 30;
    // Serwer bez silników manewrowych (stare api/bitwa_silnik.php / lot_reczny.php) nie zna tej nastawy — suwak stałby na 0.
    if (s?.realny && j.nastawy && !(`man_skret_${b}` in j.nastawy)) return { poz: 0, etykieta: 'SERWER BEZ SILNIKÓW MANEWROWYCH — wgraj api/bitwa_silnik.php i api/lot_reczny.php',
      ustawPoz: () => akcje.komunikat('Serwer nie zna silników manewrowych: wgraj api/bitwa_silnik.php, api/lot_reczny.php i api/bitwa_wektory.php.') };
    // °/min — rzeczywista prędkość obrotu z serwera (obrót jednostki × moc manewrowych burty); blokada je wyłącza
    const r = j.ruch, m = r ? (b === 'l' ? r.ml : r.mp) ?? 1 : 1;
    const sw = n.suwak(`man_skret_${b}`, `skręt w ${b === 'l' ? 'lewo' : 'prawo'} (manewrowe)`, (v) => (r?.blokada ? `${Math.round(v * 100)}% · BLOKADA (Anchor/Lock) — okręt się nie obraca`
      : `${Math.round(v * 100)}% · ${(v * obr * m).toFixed(1).replace('.', ',')}°/min`));
    // nowy skręt od razu w przewidywaniu ruchu (okno mostka, mapa, pulpity) — bez czekania na odczyt serwera
    return { ...sw, ustawPoz: (v) => { const n0 = (k) => (j.prognoza ? 0 : n.N(k)); if (!j.prognoza?.silniki) sterLokalny(j.id, b === 'l' ? v : n0('man_skret_l'), b === 'p' ? v : n0('man_skret_p')); sw.ustawPoz(v); } }; };
  e.SL = skretSuwak('l');
  e.SP = skretSuwak('p');
  e.A1 = (j) => { const sk = skretJ(j); return { wl: Math.abs(sk) <= 0.5, etykieta: Math.abs(sk) <= 0.5 ? 'kurs osiągnięty' : `do kursu zadanego ${Math.round(sk)}°` }; };
  e.A2 = (j, s) => { const k = zagrozeniaL6(j, s).kolizja;
    return { wl: !!k, kolor: '#ff4433', etykieta: k ? `KOLIZJA: ${k.nazwa} na kursie za ${kmTekst(k.za_km)}` : 'kurs wolny' }; };
  e.A3 = (j, s) => { const st = zagrozeniaL6(j, s).studnia;
    return { wl: !!st, kolor: '#ffd23a', etykieta: st ? `w studni grawitacyjnej: ${st.nazwa} — skok tylko w kierunku od niej, na większej mocy` : 'poza studniami — skok możliwy' }; };
  SKALE_L6.forEach(([k, napis, opis], i) => { e[`G${i + 1}`] = (j, s, w, akcje, st) => ({ wl: (st.skalaUklad || 'okolica') === k, napis, etykieta: opis,
    klik: () => { st.skalaUklad = k; akcje.odswiez(); } }); });
  // fadery: manewrowe i dysze burt (konsola Nawigacja), przechył i trymy (nastawy okrętu)
  e.F1 = 'suwak: moc silników manewrowych lewej burty';
  e.F2 = 'suwak: moc silników manewrowych prawej burty';
  e.F3 = 'suwak: kąt dysz manewrowych lewej burty (przesuw pod skosem)';
  e.F4 = 'suwak: kąt dysz manewrowych prawej burty (przesuw pod skosem)';
  [['F5', 'przechyl', 'przechył (0 — w lewo, 50% — prosto, 100% — w prawo)'], ['F6', 'trym_poch', 'trym pochylenia'], ['F7', 'trym_odch', 'trym odchylenia (stały skręt)']]
    .forEach(([kod, k, opis]) => { e[kod] = (j, s, w, akcje, st) => nastawyKonsoli(j, st, akcje, NAW).suwak(k, opis); });
  const wymagajCelu = (s, st, akcje, fn) => { const c = cel(s, st); return c ? fn(c) : akcje.komunikat('Najpierw wybierz cel na ekranie układu albo z listy.'); };
  e.K1 = (j, s, w, akcje, st) => ({ napis: 'KURS\nNA CEL', etykieta: 'dziób na wybrany cel (prędkość bez zmian)',
    klik: () => wymagajCelu(s, st, akcje, (c) => { st.autoPole = null; sterL6(j, akcje, { kurs: Math.round(namiar(c.k[0], c.k[1]) * 10) / 10 }); }) });
  e.K2 = (j, s, w, akcje, st) => ({ napis: 'NA ORBITĘ\nCELU', etykieta: 'autopilot na daleką orbitę wybranej planety',
    klik: () => wymagajCelu(s, st, akcje, (c) => (poleWalki(j, s) ? akcje.komunikat('W symulacji nie ma planet: do okrętu albo punktu leć AUTOPILOTEM DO CELU.') : c.planeta ? autopilotDoCelu(j, s, st, akcje) : akcje.komunikat('Orbita — tylko przy planecie; do punktu: AUTOPILOT DO CELU.'))) });
  e.K3 = (j, s, w, akcje, st) => ({ napis: 'ZATRZYMAJ', wl: j.v_cel === 0, etykieta: 'hamuj do zera (ciąg 0, autopilot wył.)',
    klik: () => { st.autoPole = null; ciagZero(j, akcje); sterL6(j, akcje, { v: 0 }); } });
  e.K4 = (j, s, w, akcje, st) => ({ napis: 'TRZYMAJ\nKURS', wl: Math.abs(skretJ(j)) <= 0.5, etykieta: 'koniec skrętu: kurs zadany = obecny',
    klik: () => { st.autoPole = null; sterL6(j, akcje, { kurs: j.kurs }); } });
  e.K5 = (j, s, w, akcje, st) => ({ napis: 'ZAWRÓĆ', etykieta: 'kurs przeciwny (zawrót o 180°)', klik: () => { st.autoPole = null; sterL6(j, akcje, { kurs: norm180(j.kurs + 180) }); } });
  e.K6 = (j, s, w, akcje, st) => ({ napis: 'OZNACZ\nPUNKT', wl: !!st.oznaczPunkt, etykieta: st.oznaczPunkt ? 'dotknij miejsca na ekranie układu' : 'cel w dowolnym punkcie układu',
    klik: () => { st.oznaczPunkt = !st.oznaczPunkt; akcje.odswiez(); } });
  e.K7 = (j, s, w, akcje, st) => ({ napis: 'WYCZYŚĆ\nCEL', etykieta: 'usuń wybrany cel', klik: () => { st.celUklad = null; st.oznaczPunkt = false; akcje.odswiez(); } });
  e.K8 = (j, s, w, akcje, st) => ({ ...nastawyKonsoli(j, st, akcje, NAW).wyrownaj('nawigacja', 'wyrównaj nawigację (skręt, manewrowe, dysze, przechył)'), napis: 'WYRÓWNAJ\nNAWIGACJĘ' });
  e.K9 = (j, s, w, akcje, st) => { const a = autopilotJ(j, s), c = cel(s, st);
    return { napis: 'AUTOPILOT DO CELU', wl: !!a, etykieta: a ? `autopilot prowadzi → ${a.cel || 'cel'}` : c ? `lot do: ${c.nazwa}` : 'wybierz cel',
      klik: () => autopilotDoCelu(j, s, st, akcje) }; };
  e.T1 = 'synchronizacja z konsolą silników (ciąg lewej burty)';
  e.T2 = 'synchronizacja z konsolą silników (ciąg prawej burty)';
  e.T3 = (j, s, w, akcje, st) => nastawyKonsoli(j, st, akcje, NAW).przelacznik('sync_sens_nav', 'nawigacja ↔ sensory (skręt +5%)');
  e.T4 = (j, s, w, akcje, st) => nastawyKonsoli(j, st, akcje, NAW).przelacznik('sync_grav_nav', 'nawigacja ↔ grawitacja (kompensatory, skręt +5%)');
  // UNIK AWARYJNY: zwrot o 90° od ciała na kursie (bez zagrożenia — w prawo) i wzmocnienie skrętu w tę stronę
  e.R1 = (j, s, w, akcje, st) => { const k = zagrozeniaL6(j, s).kolizja, wPrawo = !k || !k.z_prawej;
    return { etykieta: `UNIK AWARYJNY — zwrot 90° w ${wPrawo ? 'prawo' : 'lewo'}${k ? ` od: ${k.nazwa}` : ''}`, klik: () => {
      st.autoPole = null;
      w[`wzmocnij skręt w ${wPrawo ? 'prawo' : 'lewo'}`]?.klik?.();
      sterL6(j, akcje, { kurs: norm180(j.kurs + (wPrawo ? 90 : -90)) });
    } }; };
  e.SC = (j, s, w, akcje, st) => ({ etykieta: 'STOP NAWIGACJI: autopilot wył., ciąg 0, koniec skrętu',
    klik: () => { st.autoPole = null; ciagZero(j, akcje); sterL6(j, akcje, { kurs: j.kurs, v: 0 }); } });
  e.T5 = (j, s, w, akcje, st) => { const a = autopilotJ(j, s);
    return { wl: !!a, etykieta: a ? 'autopilot (dotknij — ster ręczny, okręt hamuje)' : 'ster ręczny (dotknij — autopilot do wybranego celu)',
      klik: () => (a && s.autoPole ? (st.autoPole = null, sterL6(j, akcje, { kurs: j.kurs, v: 0 }), akcje.odswiez()) : a ? akcje.rozkaz({ jednostka_id: j.id, kod: 'autopilot_stop', pulpit: NAW }) : autopilotDoCelu(j, s, st, akcje)) }; };
  e.L = (j, s) => { const a = autopilotJ(j, s); return { wl: !!a, kolor: '#4de2c9', etykieta: a ? `autopilot prowadzi → ${a.cel || 'cel'}` : 'ster ręczny' }; };
  return e;
}

const WIAZANIA = {
  L3: { konsola: 'Silniki', tylkoTlo: true, e: wiazaniaSilnikow() },
  L4: { konsola: 'Nawigacja', tylkoTlo: true, e: wiazaniaNawigacji() },
  // Układ 4K — wiązania tylko na scenie z tłem (stary układ osłon ma inne kody).
  L2: { konsola: 'Osłony', tylkoTlo: true, e: {
    E1: genL3(0).ekran, E2: genL3(1).ekran,
    SL: 'suwak: maksymalna częstotliwość lewego generatora osłon',
    SP: 'suwak: maksymalna częstotliwość prawego generatora osłon',
    A1: genL3(0).lampa, A2: genL3(1).lampa, B1: genL3(0).auto, B2: genL3(1).auto,
    E3: (j, _s, _w, _akcje, st) => ({ ekran: () => kopula(j, st) }),
    L: (j) => { const baza = j.nastawy?.czest_bazowa ?? 0.5, g = j.generatory || [];
      if (zasilanieOslon(j) <= 0) return { wl: false, etykieta: 'osłony bez mocy' };
      const ok = g.length > 0 && g.every((x) => Math.abs(x.hz_osiagane / (x.n || 3600) - baza) < 1e-3);
      return { wl: ok, etykieta: ok ? 'Hz osłon zgodne z rdzeniem' : `rdzeń ${Math.round(baza * 3600)} Hz · osłony ${g.map((x) => x.hz_osiagane).join(' / ')} Hz` }; },
    ...Object.fromEntries(SEKT_L3.map(([, opis, , , f]) => [f, `suwak: stopień pokrycia granic ${opis}`])),
    ...Object.fromEntries(SEKT_L3.map(([, , tekst, napis, , k]) => [k, (j, s, w) => ({ ...w[tekst], napis: `WZM.\n${napis}` })])),
    K8: (j, s, w) => ({ ...w['wyrównaj osłony'], napis: 'WYRÓWNAJ\nOSŁONY' }),
    K9: (j, s, w) => { const x = w['równaj częstotliwość z reaktorem']; return { ...x, napis: x?.etykieta ? x.etykieta.replace('równaj z reaktorem', 'RÓWNAJ Hz Z REAKTOREM').toUpperCase() : 'RÓWNAJ Hz Z REAKTOREM' }; },
    ...Object.fromEntries(SYNC_L3.map((tekst, i) => [`T${i + 1}`, tekst])),
  } },
  L1: { konsola: 'Reaktory', e: {
    E1: REAKTOR_E1,
    SL: 'suwak: częstotliwość bazowa reaktora (wzorzec dla konsol)',
    SP: 'suwak: wkład paliwa reaktora głównego',
    F1: 'suwak: rozdział mocy rdzenia — osłony',
    F2: 'suwak: rozdział mocy rdzenia — silniki',
    F3: 'suwak: rozdział mocy rdzenia — broń',
    B1: 'wyrównaj obciążenie reaktorów',
    R1: 'wzmocnij reaktor główny',
    E2: (j, s, w, akcje) => ({ ekran: () => klawiatura(j, w, akcje) }),
    K1: (j, s, w, akcje) => autoBalans(j, akcje),
    ...Object.fromEntries(KLAWISZE_L1.map(([napis, tekst], i) => [`K${i + 2}`, (j, s, w) => (w[tekst] ? { ...w[tekst], napis } : { napis })])),
    ...ZYLY_GLOWNE,
    A1: (j) => { const c = Math.round(j.cieplo || 0); return { wl: true, kolor: c >= 80 ? '#ff4433' : c >= 50 ? '#ffd23a' : ZIELONY, etykieta: `ciepło rdzenia ${c}%` }; },
    A2: (j) => ({ wl: !!j.dlawienie, kolor: j.dlawienie ? '#ff8a30' : null, etykieta: j.dlawienie ? 'DŁAWIENIE — 70% mocy' : 'bez dławienia' }),
    L: (j) => ({ wl: !j.dlawienie, etykieta: j.dlawienie ? 'rdzeń dławiony' : 'rdzeń gotowy' }),
    E3: (j) => ({ ekran: () => przegrzanie(j) }),
  } },
};

// Reaktory pomocnicze P1–P3 (grafika L1): ciepło, dławienie, żyły i przegrzanie jak L1; E1 — siatka mocy tego reaktora
// (świeci tyle lampek, ile mocy nastawiono suwakiem reaktora); bez napisów — same światełka.
const wartoscSuwaka = (x) => (x ? (x.zakres ? x.zakres.max : x.poz ?? 0) : 0);
// Ogniwo reaktora pomocniczego: od połowy mocy w dół szachownica coraz rzadsza (co s-ta lampka: co b-ty rząd, w nim co a-ta,
// następny świecący rząd przesunięty o pół oczka) — nigdy proste linie; powyżej połowy dochodzą kolejne lampki,
// równomiernie po całej siatce (BAYER z konsole.js; przy połowie mocy szachownica).
const swieciOgniwo = (x, y, p) => {
  if (p > 0.5) return (BAYER[y % 8][x % 8] + 0.5) / 64 < p;
  if (p <= 0.001) return false;
  const s = Math.max(2, Math.round(1 / p)), b = Math.max(1, Math.round(Math.sqrt(s / 2))), a = Math.max(2, Math.round(s / b));
  return y % b === 0 && (x + Math.floor(a / 2) * (y / b)) % a === 0;
};
function siatkaMocy(r, v) {
  const [kx, ky] = r.siatka.split('×').map((x) => Number(x.trim())), n = kx * ky, p = klamra(v);
  return siatkaLampek(n, kx, (i) => (swieciOgniwo(i % kx, Math.floor(i / kx), p) ? [61, 240, 122] : [18, 50, 34]), { kropki: true });
}
for (const [id, r] of Object.entries(REAKTORY_POM)) {
  const L1 = WIAZANIA.L1.e;
  WIAZANIA[id] = { e: { ...ZYLY_GLOWNE, A1: L1.A1, A2: L1.A2, L: L1.L, E3: L1.E3,
    E1: (j, s, w) => ({ ekran: () => siatkaMocy(r, wartoscSuwaka(w[r.suwak])) }) } };
  // dwa ogniwa (P2): ekran i suwak każdego ogniwa; razem (średnia) idzie do nastawy reaktora, z której liczy silnik
  const o = r.ogniwa;
  if (o) {
    const nast = (j, st, akcje) => {
      const n = nastawyKonsoli(j, st, akcje, 'Reaktory');
      const v = (k) => (j.nastawy && k in j.nastawy) || st.nastawyCzeka?.[k] ? n.N(k) : n.N(o.razem);   // przed nową nastawą — moc reaktora
      return { n, v };
    };
    o.nastawy.forEach((k, i) => {
      const ekran = i ? 'E2' : 'E1', suwak = i ? 'S2' : 'SL';
      WIAZANIA[id].e[ekran] = (j, s, w, akcje, st) => { const { v } = nast(j, st, akcje); return { ekran: () => siatkaMocy(o, v(k)) }; };
      WIAZANIA[id].e[suwak] = (j, s, w, akcje, st) => {
        const { n, v } = nast(j, st, akcje);
        return { poz: v(k), etykieta: `ogniwo ${i + 1}: ${Math.round(v(k) * o.hz)} Hz`,
          ustawPoz: (x) => { const inne = v(o.nastawy[1 - i]); n.ustaw(k, x); n.ustaw(o.razem, (x + inne) / 2); } };
      };
    });
  }
}

// ------------------------------------------------------------------------------------------- dopięcia
// Elementy, które nie miały wiązania ze starą konsolą. Tam, gdzie jest mechanika — jej nastawy i rozkazy; nowe
// przełączniki to nastawy okrętu (BITWA_NASTAWY: zapis na serwerze, widać je na każdym pulpicie, liczy je silnik walki).
const NK = (pulpit) => (j, st, akcje) => nastawyKonsoli(j, st, akcje, pulpit);
const przel = (pulpit, k, opisWl, opisWyl) => (j, s, w, akcje, st) => {
  const n = NK(pulpit)(j, st, akcje), wl = n.N(k) >= 0.5;
  return { wl, etykieta: wl ? opisWl : opisWyl, klik: () => n.ustaw(k, wl ? 0 : 1) };
};
const zKlawisza = (tekst, napis, extra = {}) => (j, s, w) => (w[tekst] ? { ...w[tekst], napis, ...extra } : null);

// Awaryjny zrzut ciepła (L1, P1–P3): silnik walki chłodzi rdzeń do 20°, potem sam kończy zrzut i przywraca moc. Drugie
// dotknięcie przerywa. Poza bitwą rdzeń się nie grzeje.
const zrzutCiepla = (k, skutek) => (j, s, w, akcje, st) => {
  const n = NK('Reaktory')(j, st, akcje), wl = n.N(k) >= 0.5;
  return { wl, kolor: '#ff4433', etykieta: wl ? `ZRZUT CIEPŁA TRWA — rdzeń ${Math.round(j.cieplo || 0)}°, koniec przy 20° (dotknij — przerwij)` : `AWARYJNY ZRZUT CIEPŁA: ${skutek}, aż rdzeń ostygnie do 20°`,
    klik: () => (s.realny ? akcje.komunikat('Poza bitwą rdzeń się nie grzeje — zrzut ciepła działa w bitwie.')
      : !wl && (j.cieplo || 0) <= 20 ? akcje.komunikat('Rdzeń jest chłodny — zrzut niepotrzebny.') : n.ustaw(k, wl ? 0 : 1)) };
};
// Reaktory pomocnicze: START / STOP / WŁ-WYŁ — moc reaktora (jego nastawy) do zera albo z powrotem do wartości sprzed
// zatrzymania (pamięć pulpitu; bez pamięci — połowa mocy, w czerwonym alarmie pełna). Domyślnie stoją; włącza je alarm.
const MOC_POM = { P1: ['uzbr_max'], P2: ['moc_przedni_1', 'moc_przedni_2', 'moc_przedni'], P3: ['moc_zapas'] };
for (const [id, klucze] of Object.entries(MOC_POM)) {
  const e = WIAZANIA[id]?.e;
  if (!e) continue;
  const stan = (j, st, akcje) => { const n = NK('Reaktory')(j, st, akcje); return { n, moc: Math.max(...klucze.map((k) => n.N(k))) }; };
  const stop = (j, st, akcje) => { const { n, moc } = stan(j, st, akcje);
    if (moc > 0.001) (st.mocPrzedStop ||= {})[id] = Object.fromEntries(klucze.map((k) => [k, n.N(k)]));
    klucze.forEach((k) => n.ustaw(k, 0)); };
  const start = (j, st, akcje) => { const { n } = stan(j, st, akcje), pam = st.mocPrzedStop?.[id], pelna = n.N('alarm') >= 0.75;
    klucze.forEach((k) => n.ustaw(k, pelna ? 1 : pam?.[k] || 0.5)); };
  e.B1 = (j, s, w, akcje, st) => { const { moc } = stan(j, st, akcje);
    return { napis: 'START', wl: moc > 0.001, etykieta: moc > 0.001 ? `reaktor pracuje — ${Math.round(moc * 100)}% mocy` : 'reaktor stoi — START przywraca moc', klik: () => start(j, st, akcje) }; };
  e.B2 = (j, s, w, akcje, st) => { const { moc } = stan(j, st, akcje);
    return { napis: 'STOP', wl: moc <= 0.001, etykieta: 'STOP: moc reaktora na 0 (START przywraca)', klik: () => stop(j, st, akcje) }; };
  e.T = (j, s, w, akcje, st) => { const { moc } = stan(j, st, akcje);
    return { wl: moc > 0.001, etykieta: moc > 0.001 ? 'reaktor WŁ (dotknij — wyłącz)' : 'reaktor WYŁ (dotknij — włącz)', klik: () => (moc > 0.001 ? stop : start)(j, st, akcje) }; };
  e.R2 = zrzutCiepla({ P1: 'zrzut_uzbr', P2: 'zrzut_przedni', P3: 'zrzut_zapas' }[id], 'reaktor bez mocy, rdzeń chłodzi się o 1,5°/s szybciej');
}
// P2: zasil oba generatory — ogniwa na równą (większą) moc i cały przydział mocy dla osłon
WIAZANIA.P2.e.K9 = (j, s, w, akcje, st) => { const n = NK('Reaktory')(j, st, akcje), o1 = n.N('moc_przedni_1'), o2 = n.N('moc_przedni_2'), m = Math.max(o1, o2);
  const ok = Math.abs(o1 - o2) < 0.01 && n.N('przydz_os') >= 0.99;
  return { napis: 'ZASIL OBA\nGENERATORY', wl: ok, etykieta: ok ? 'oba generatory osłon zasilane równo' : 'dotknij: ogniwa na równą moc, przydział mocy dla osłon 100%',
    klik: () => { n.ustaw('moc_przedni_1', m); n.ustaw('moc_przedni_2', m); n.ustaw('moc_przedni', m); n.ustaw('przydz_os', 1); } }; };
// P3: zasilanie manewrowych i środkowego z zapasowego reaktora
WIAZANIA.P3.e.K8 = przel('Reaktory', 'zapas_man', 'manewrowe zasilane z zapasowego reaktora', 'zasil manewrowe z zapasowego reaktora');
WIAZANIA.P3.e.K9 = (j, s, w, akcje, st) => ({ ...przel('Reaktory', 'sync_zapas_sil', 'środkowy silnik zasilany z zapasowego reaktora', 'zasil środkowy silnik z zapasowego reaktora')(j, s, w, akcje, st) });
// L1: Hz rdzenia AUTO — dostrojenie Hz bazowego do zapotrzebowania (najbliższy stopień natywny z zapasem 10%);
// strojenie AUTO (T) — pulpit stroi sam, gdy zapotrzebowanie odjedzie o stopień.
const hzDoZapotrzebowania = (j) => {
  const z = j.zasil, stopnie = (j.stopnie?.length ? j.stopnie : [900, 1200, 1800, 3600]).slice().sort((a, b) => a - b);
  if (!z?.zrodla) return null;
  const potrzeba = 3600 * (z.zapotrzebowanie / z.zrodla) * 1.1;
  return (stopnie.find((x) => x >= potrzeba) ?? stopnie[stopnie.length - 1]) / 3600;
};
WIAZANIA.L1.e.B2 = (j, s, w, akcje, st) => { const n = NK('Reaktory')(j, st, akcje), cel = hzDoZapotrzebowania(j), baza = n.N('czest_bazowa');
  const ok = cel != null && Math.abs(cel - baza) < 1e-3;
  return { napis: 'Hz\nAUTO', wl: ok, etykieta: cel == null ? 'brak danych o zapotrzebowaniu' : ok ? `Hz rdzenia zgodne z zapotrzebowaniem (${Math.round(baza * 3600)} Hz)`
    : `dotknij: Hz rdzenia ${Math.round(baza * 3600)} → ${Math.round(cel * 3600)} (zapotrzebowanie ${Math.round(j.zasil.zapotrzebowanie)} / ${Math.round(j.zasil.zrodla)})`,
    klik: () => cel != null && n.ustaw('czest_bazowa', cel) }; };
WIAZANIA.L1.e.T = (j, s, w, akcje, st) => {
  const n = NK('Reaktory')(j, st, akcje), auto = n.N('reak_auto') >= 0.5, cel = hzDoZapotrzebowania(j);
  // strojenie automatem: najwyżej raz na 10 s, gdy Hz odjedzie od zapotrzebowania
  if (auto && cel != null && Math.abs(cel - n.N('czest_bazowa')) >= 1e-3 && Date.now() - (st.reakAutoT || 0) > 10000) { st.reakAutoT = Date.now(); n.ustaw('czest_bazowa', cel); }
  return { wl: auto, etykieta: auto ? 'strojenie AUTO — Hz rdzenia idzie za zapotrzebowaniem' : 'strojenie ręczne (dotknij — AUTO)', klik: () => n.ustaw('reak_auto', auto ? 0 : 1) };
};
WIAZANIA.L1.e.R2 = zrzutCiepla('zrzut_glowny', 'rdzeń na pół mocy, chłodzi się o 4°/s szybciej');

// L6: skale dalekie — radar okrętu w środku, zasięg: cały układ (krawędź układu), kwadrat (×10), galaktyka (×100)
const skalaDaleka = (mn, opis) => (j, s, w, akcje, st) => {
  const krawedz = (s.uklad?.krawedz_km || 7.5e9) / (s.skala_km || SKALA), km = krawedz * mn;
  return { wl: st.skala === km, etykieta: `skala: ${opis}`, klik: () => { st.skala = km; st.zoom.radar = 1; akcje.odswiez(); } };
};
WIAZANIA.L6 = { e: { K4: skalaDaleka(1, 'cały układ'), K5: skalaDaleka(10, 'kwadrat galaktyki'), K6: skalaDaleka(100, 'galaktyka') } };

// P5 Kontrola jonu: ogień wież, salwa, wstrzymanie, podsystem celu, ogień ciągły, Hz prawej wieży, synchronizacja wież
const JON = 'Kontrola ognia';
const podsystem = (i, nazwa) => (j, s, w, akcje, st) => { const n = NK(JON)(j, st, akcje), v = Math.round(n.N('jon_cel') * 4);
  return { wl: v === i, etykieta: `cel dział jonowych: ${nazwa}${v === i ? ' (wybrany)' : ''} · nastawa okrętu`, klik: () => n.ustaw('jon_cel', i / 4) }; };
WIAZANIA.P5 = { e: {
  K6: przel(JON, 'jon_ogien_l', 'lewa wieża jonowa strzela', 'OGIEŃ: lewa wieża jonowa'),
  K7: przel(JON, 'jon_ogien_p', 'prawa wieża jonowa strzela', 'OGIEŃ: prawa wieża jonowa'),
  K8: (j, s, w, akcje, st) => { const n = NK(JON)(j, st, akcje), oba = n.N('jon_ogien_l') >= 0.5 && n.N('jon_ogien_p') >= 0.5;
    return { wl: oba, etykieta: 'SALWA OBU WIEŻ: obie wieże jonowe strzelają', klik: () => { n.ustaw('jon_ogien_l', 1); n.ustaw('jon_ogien_p', 1); } }; },
  K9: (j, s, w, akcje, st) => { const n = NK(JON)(j, st, akcje), stoi = n.N('jon_ogien_l') < 0.5 && n.N('jon_ogien_p') < 0.5;
    return { wl: stoi, kolor: '#ff4433', etykieta: 'WSTRZYMAJ OGIEŃ: obie wieże jonowe milczą', klik: () => { n.ustaw('jon_ogien_l', 0); n.ustaw('jon_ogien_p', 0); n.ustaw('jon_ciagly', 0); } }; },
  K10: przel(JON, 'jon_dod', 'dodatkowe wieże jonowe (4) włączone', 'DODATKOWE WIEŻE jonowe (4): włącz'),
  K11: podsystem(0, 'osłony'), K12: podsystem(1, 'silniki'), K13: podsystem(2, 'broń'), K14: podsystem(3, 'reaktor'),
  K15: przel(JON, 'jon_sync', 'wieże jonowe zsynchronizowane', 'SYNC WIEŻ jonowych'),
  A6: (j, s, w, akcje, st) => { const wl = NK(JON)(j, st, akcje).N('jon_ciagly') >= 0.5; return { wl, kolor: '#ffd23a', etykieta: wl ? 'ogień ciągły' : 'ogień ciągły wył.' }; },
  R2: przel(JON, 'jon_ciagly', 'OGIEŃ CIĄGŁY wieże jonowe', 'osłonięty: OGIEŃ CIĄGŁY'),
  SP: (j, s, w, akcje, st) => { const n = NK(JON)(j, st, akcje); return n.suwak('jon_hz_p', 'Hz prawej wieży jonowej', (v) => `${Math.round(v * 900)} Hz`); },
  // wieże jonowe: siatki 20 × 20 lampek — lewa: natężenie wiązki (SL), prawa: Hz prawej wieży (SP)
  E2: (j, s, w) => ({ ekran: () => siatkaMocy({ siatka: '20 × 20' }, wartoscSuwaka(w['suwak: natężenie wiązki jonowej'])) }),
  E3: (j, s, w, akcje, st) => ({ ekran: () => siatkaMocy({ siatka: '20 × 20' }, NK(JON)(j, st, akcje).N('jon_hz_p')) }),
} };

// P6 Myśliwce: chroń okręt / atak na wybrany klucz, następny klucz, lampka „klucz bez rozkazu chroni okręt”
WIAZANIA.P6 = { e: {
  // ile kluczy poderwie START (nastawa ile_kluczy; dawny zakres ile_max nie może jej ukrócić)
  SL: (j, s, w, akcje, st) => { const n = NK('Myśliwce')(j, st, akcje), ile = (s.klucze || []).filter((k) => k.strona === j.strona && !k.ai).length;
    return { poz: n.N('ile_kluczy'), etykieta: `do poderwania: ${Math.round(Math.min(n.N('ile_kluczy'), n.N('ile_max')) * ile)} z ${ile} kluczy (START)`,
      ustawPoz: (v) => { if (n.N('ile_max') < 1) n.ustaw('ile_max', 1); n.ustaw('ile_kluczy', v); } }; },
  K6: zKlawisza('wstrzymaj / zawróć', 'CHROŃ\nOKRĘT', { etykieta: 'rozkaz wybranemu kluczowi: ochrona okrętu' }),
  K7: zKlawisza('kurs przechwycenia', 'ATAK', { etykieta: 'rozkaz wybranemu kluczowi: atak (kurs przechwycenia)' }),
  K15: (j, s, w, akcje, st) => { const kl = (s.klucze || []).filter((k) => k.strona === j.strona && !k.ai).sort((a, b) => a.nr - b.nr);
    const i = kl.findIndex((k) => k.id === st.wybranyKlucz), wyb = kl[i];
    return { napis: 'NASTĘPNY\nKLUCZ', etykieta: wyb ? `wybrany klucz ${wyb.nr} (dotknij — następny)` : 'dotknij — wybierz klucz 1',
      klik: () => { if (kl.length) { st.wybranyKlucz = kl[(i + 1) % kl.length].id; akcje.odswiez(); } } }; },
  A6: (j, s) => { const ile = (s.klucze || []).filter((k) => k.strona === j.strona && !k.ai && k.stan === 'w_locie' && (k.rozkaz === 'ochrona' || !k.rozkaz)).length;
    return { wl: ile > 0, etykieta: ile ? `${ile} kluczy chroni okręt` : 'żaden klucz nie chroni okrętu' }; },
} };

// P4 Hiperprzestrzeń: skok galaktyczny okrętu (mechanika floty — api/floty.php przez lot_reczny_skok). Cele: KOMPUTER
// POKŁADOWY (planety w zasięgu wyliczenia, suwak SP) albo HOLOLINK (wszystkie planety, które okręt widzi — mapa_dane).
// WYLICZ SKOK pyta serwer o plan (obliczenia, manewr, punkt skoku, lot, paliwo, kolizje), SKOK (pod klapką) go wykonuje —
// za zgodą kapitana (K9), chyba że rozkazuje kapitan albo MG; T1 — awaryjne wyjście, T2 — blokada skoku w walce.
let PLANETY_P4 = null, P4_LADUJE = false;
function planetyP4(s, akcje) {
  if (s.galaktyka_planety) return s.galaktyka_planety;   // podgląd bez serwera
  if (!PLANETY_P4 && !P4_LADUJE) {
    P4_LADUJE = true;
    api('mapa_dane').then((r) => { PLANETY_P4 = (r.planety || []).map((p) => ({ nazwa: p[0], region: p[1], x: +p[2], y: +p[3] })).filter((p) => isFinite(p.x) && isFinite(p.y)); akcje.odswiez(); })
      .catch(() => { PLANETY_P4 = []; });
  }
  return PLANETY_P4 || [];
}
const stanP4 = (st) => (st.p4 ||= { zrodlo: 'komputer', idx: 0, cel: null, plan: null, zasieg: 0.35, zoom: null, raport: '' });
const czasP4 = (s) => { if (s == null) return '—'; s = Math.max(0, Math.round(s)); const g = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return g ? `${g} h ${String(m).padStart(2, '0')} min` : m ? `${m} min ${String(x).padStart(2, '0')} s` : `${x} s`; };
function celeP4(j, s, st, akcje) {
  const p = stanP4(st), g = j.galaktyka, wszystkie = planetyP4(s, akcje);
  if (!g) return { lista: [], maks: 0, zasieg: 0 };
  const z = wszystkie.map((x) => ({ ...x, d: Math.hypot(x.x - g.x, x.y - g.y) })).filter((x) => x.nazwa !== g.planeta).sort((a, b) => a.d - b.d);
  const maks = z.length ? z[z.length - 1].d : 0, zasieg = Math.max(z[0]?.d || 0, p.zasieg * p.zasieg * maks);
  return { lista: p.zrodlo === 'komputer' ? z.filter((x) => x.d <= zasieg) : z, maks, zasieg };
}
const wierszeP4 = (wiersze) => h('div', { style: 'height:100%;display:grid;grid-template-rows:repeat(12,1fr);padding:2% 4%;box-sizing:border-box;color:#9fe8c8;background:' + EKRAN_TLO },
  ...wiersze.slice(0, 12).map(([t, kolor]) => h('div', { style: `white-space:nowrap;overflow:hidden;text-overflow:ellipsis;align-self:center;color:${kolor || 'inherit'}` }, t)));
function ekranCeleP4(j, s, st, akcje) {
  const p = stanP4(st), { lista, zasieg } = celeP4(j, s, st, akcje);
  if (!j.galaktyka) return wierszeP4([['BRAK POZYCJI W GALAKTYCE', '#ffd23a'], ['okręt poza mapą galaktyki']]);
  const od = Math.max(0, Math.min(p.idx - 5, lista.length - 11));
  return wierszeP4([[p.zrodlo === 'komputer' ? `KOMPUTER · ${Math.round(zasieg)} pc · ${lista.length}` : `HOLOLINK · ${lista.length} planet`, '#ffd23a'],
    ...(lista.length ? lista.slice(od, od + 11).map((x, i) => [`${od + i === p.idx ? '▶' : ' '} ${x.nazwa} · ${Math.round(x.d)} pc`, x.nazwa === p.cel ? ZIELONY : od + i === p.idx ? '#fff' : null])
      : [['brak celów w zasięgu']])]);
}
function ekranMapyP4(j, s, st, akcje) {
  const p = stanP4(st), g = j.galaktyka, { lista, zasieg } = celeP4(j, s, st, akcje), W = 600, H = 600;
  const el = svg('svg', { viewBox: `0 0 ${W} ${H}`, style: `width:100%;height:100%;display:block;background:${EKRAN_TLO};cursor:crosshair` });
  if (!g) return el;
  const cel = lista.find((x) => x.nazwa === p.cel) || planetyP4(s, akcje).find((x) => x.nazwa === p.cel);
  const sk = g.skok, r = p.zoom || Math.max(50, zasieg * 1.1), k = (W / 2 - 20) / r;
  const px = (x) => W / 2 + (x - g.x) * k, py = (y) => H / 2 + (y - g.y) * k;
  const wszystkie = p.zrodlo === 'komputer' ? planetyP4(s, akcje) : lista;
  el.append(svg('circle', { cx: W / 2, cy: H / 2, r: zasieg * k, fill: 'none', stroke: '#2a4a44', 'stroke-dasharray': '6 6' }),
    ...wszystkie.filter((x) => Math.abs(px(x.x) - W / 2) < W / 2 && Math.abs(py(x.y) - H / 2) < H / 2)
      .map((x) => svg('circle', { cx: px(x.x), cy: py(x.y), r: x.nazwa === p.cel ? 16 : 9, fill: x.nazwa === p.cel ? ZIELONY : lista.includes(x) ? '#9fe8c8' : '#3a5a54' })));
  const hl = lista[p.idx];
  if (hl) el.append(svg('circle', { cx: px(hl.x), cy: py(hl.y), r: 24, fill: 'none', stroke: '#fff', 'stroke-width': 3 }));
  if (cel) el.append(svg('line', { x1: W / 2, y1: H / 2, x2: px(cel.x), y2: py(cel.y), stroke: '#ffd23a', 'stroke-width': 4, 'stroke-dasharray': '10 6' }));
  if (sk) el.append(svg('line', { x1: W / 2, y1: H / 2, x2: px(sk.x), y2: py(sk.y), stroke: '#6fc8ff', 'stroke-width': 3 }));
  el.append(svg('path', { d: `M${W / 2} ${H / 2 - 20} L${W / 2 + 15} ${H / 2 + 15} L${W / 2 - 15} ${H / 2 + 15} Z`, fill: '#ffd23a' }));
  // dotyk na mapie: najbliższa planeta z listy celów zostaje podświetlona
  el.addEventListener('click', (e) => {
    const b = el.getBoundingClientRect(), mx = ((e.clientX - b.left) / b.width) * W, my = ((e.clientY - b.top) / b.height) * H;
    let best = -1, bd = Infinity;
    lista.forEach((x, i) => { const d = Math.hypot(px(x.x) - mx, py(x.y) - my); if (d < bd) { bd = d; best = i; } });
    if (best >= 0 && bd < 40) { p.idx = best; akcje.odswiez(); }
  });
  return el;
}
function ekranPlanuP4(j, s, st) {
  const p = stanP4(st), g = j.galaktyka, sk = g?.skok;
  if (sk) return wierszeP4([['W NADPRZESTRZENI', '#6fc8ff'], [`cel: ${sk.cel}`], [sk.wejscie_za_s > 0 ? `wejście za ${czasP4(sk.wejscie_za_s)}` : 'lot w nadprzestrzeni'],
    [`wyjście za ${czasP4(sk.eta_za_s)}`], [''], ['T1 — awaryjne wyjście', '#ff8866']]);
  const pl = p.plan, je = pl?.jednostki?.[0];
  const w = [[p.cel ? `CEL: ${p.cel}` : 'CEL: nie wybrano', '#ffd23a']];
  if (!pl) w.push([p.cel ? 'WYLICZ SKOK (K4)' : 'WYBIERZ CEL (K3)']);
  else if (blokadaP4(p)) w.push([je.studnia?.odmowa ? 'STUDNIA GRAWITACYJNA' : 'KOLIZJA', '#ff4433'], [je.kolizja || 'stąd nie da się skoczyć'],
    ...(je.dolot_s != null ? [[''], ['K4 — DOLEĆ I SKOCZ', '#ffd23a'], [`lot podświetlny ${czasP4(je.dolot_s)}`], ['potem skok sam']] : [['wybierz inny cel (K3)']]));
  else w.push([`obliczenia ${czasP4(pl.obliczenia_s)}`], [`manewr ${czasP4(pl.manewr_s)}`], [`${je?.doleci ? 'podświetlna' : 'do punktu'} ${czasP4(pl.punkt_s)}`], [`lot ${czasP4(pl.lot_s)}`],
    [`ETA ${pl.eta || '—'}`], [`paliwo ${je?.paliwo != null ? Math.round(je.paliwo) : '—'}${g?.paliwo != null ? ` / ${Math.round(g.paliwo)}` : ''}`],
    [je?.doleci ? 'doleci i skoczy sam' : 'trasa czysta', ZIELONY],
    ...(je?.studnia ? [[`skok ze studni ${je.studnia.moc}% · limit ${je.studnia.limit}%`]] : []));
  if (g) w.push([`moc ${g.moc != null ? Math.round(g.moc * 100) + '%' : '—'} · napęd ${g.naped ?? '—'}%`]);
  w.push([j.nastawy?.hiper_zgoda >= 0.5 ? 'zgoda kapitana: TAK' : 'zgoda kapitana: brak', j.nastawy?.hiper_zgoda >= 0.5 ? ZIELONY : '#ff8866']);
  return wierszeP4(w);
}
// Plan, którego nie da się wykonać: studnia albo kolizja. Ponowne WYLICZ SKOK (K4) liczy wtedy lot podświetlny do
// miejsca, z którego można skoczyć (dolec), a SKOK wykonuje jedno i drugie.
const blokadaP4 = (p) => { const je = p.plan?.cel === p.cel ? p.plan?.jednostki?.[0] : null; return !!(je && (je.kolizja || je.studnia?.odmowa)); };
const skokP4 = async (j, akcje, st, plan) => {
  const p = stanP4(st);
  const dolec = plan ? blokadaP4(p) && p.plan.jednostki[0].dolot_s != null : !!p.plan?.jednostki?.[0]?.doleci;
  if (!p.cel) return akcje.komunikat('Najpierw WYBIERZ CEL (K3).');
  const r = await akcje.rozkaz({ jednostka_id: j.id, kod: 'skok', plan: plan ? 1 : 0, cel_planeta: p.cel, wariant: 'bliska', dolec: dolec ? 1 : 0, pulpit: 'P4' });
  if (plan) { if (r && r.ok !== false && r.jednostki) p.plan = { ...r, cel: p.cel }; }
  else if (r && r.ok !== false) { p.plan = null; p.raport = r.komunikat || ''; }
  akcje.odswiez();
};
const wyborP4 = (krok) => (j, s, w, akcje, st) => ({ etykieta: krok < 0 ? 'poprzedni cel na liście' : 'następny cel na liście',
  klik: () => { const p = stanP4(st), n = celeP4(j, s, st, akcje).lista.length; if (n) { p.idx = (p.idx + krok + n) % n; akcje.odswiez(); } } });
const zrodloP4 = (z, opis) => (j, s, w, akcje, st) => { const p = stanP4(st);
  return { wl: p.zrodlo === z, etykieta: `cele: ${opis}`, klik: () => { p.zrodlo = z; p.idx = 0; p.zoom = null; akcje.odswiez(); } }; };
WIAZANIA.P4 = { e: {
  E1: (j, s, w, akcje, st) => ({ ekran: () => ekranMapyP4(j, s, st, akcje) }),
  E2: (j, s, w, akcje, st) => ({ ekran: () => ekranCeleP4(j, s, st, akcje) }),
  E3: (j, s, w, akcje, st) => ({ ekran: () => ekranPlanuP4(j, s, st) }),
  SL: (j) => { const m = j.galaktyka?.moc; return { poz: m == null ? 0 : klamra(m), etykieta: m == null ? 'moc hipernapędu: brak danych' : `moc hipernapędu ${Math.round(m * 100)}% (reaktor / hipernapęd)`,
    ustawPoz: () => {} }; },
  SP: (j, s, w, akcje, st) => { const p = stanP4(st), { zasieg } = celeP4(j, s, st, akcje);
    return { poz: p.zasieg, etykieta: `zasięg wyliczenia ${Math.round(zasieg)} pc`, ustawPoz: (v) => { p.zasieg = klamra(v); p.idx = 0; p.zoom = null; akcje.odswiez(); } }; },
  K1: zrodloP4('komputer', 'KOMPUTER POKŁADOWY (planety w zasięgu wyliczenia)'),
  K2: zrodloP4('hololink', 'HOLOLINK (wszystkie widoczne planety)'),
  K3: (j, s, w, akcje, st) => { const p = stanP4(st), x = celeP4(j, s, st, akcje).lista[p.idx];
    return { wl: !!p.cel && p.cel === x?.nazwa, etykieta: x ? `wybierz cel: ${x.nazwa}` : 'brak celu na liście',
      klik: () => { if (x) { if (p.cel !== x.nazwa) p.plan = null; p.cel = x.nazwa; akcje.odswiez(); } } }; },
  K4: (j, s, w, akcje, st) => { const p = stanP4(st);
    return { wl: !!p.plan && p.plan.cel === p.cel, etykieta: p.cel ? (blokadaP4(p) && p.plan.jednostki[0].dolot_s != null ? `doleć podświetlnie i skocz do ${p.cel}` : `wylicz skok do ${p.cel}`) : 'wylicz skok — najpierw wybierz cel', klik: () => skokP4(j, akcje, st, true) }; },
  K5: (j, s, w, akcje, st) => ({ etykieta: 'anuluj cel i wyliczenie', klik: () => { const p = stanP4(st); p.cel = null; p.plan = null; p.zoom = null; akcje.odswiez(); } }),
  K6: wyborP4(-1), K7: wyborP4(1),
  K8: (j, s, w, akcje, st) => { const p = stanP4(st), g = j.galaktyka, c = planetyP4(s, akcje).find((x) => x.nazwa === p.cel);
    return { wl: !!p.zoom, etykieta: p.zoom ? 'mapa: trasa (dotknij — zasięg)' : 'pokaż trasę skoku na mapie',
      klik: () => { p.zoom = p.zoom || !g || !c ? null : Math.max(20, Math.hypot(c.x - g.x, c.y - g.y) * 1.15); akcje.odswiez(); } }; },
  K9: (j, s, w, akcje, st) => { const n = NK('P4')(j, st, akcje), wl = n.N('hiper_zgoda') >= 0.5;
    return { wl, etykieta: wl ? 'zgoda kapitana na skok (dotknij — cofnij)' : 'ZGODA KAPITANA na skok (daje kapitan albo dowództwo)', klik: () => n.ustaw('hiper_zgoda', wl ? 0 : 1) }; },
  K10: (j, s, w, akcje, st) => ({ etykieta: 'raport skoku', klik: () => { const p = stanP4(st), g = j.galaktyka, pl = p.plan;
    akcje.komunikat(g?.skok ? `Skok do ${g.skok.cel}: wyjście za ${czasP4(g.skok.eta_za_s)}.`
      : pl ? `Skok do ${pl.cel}: lot ${czasP4(pl.lot_s)}, ETA ${pl.eta}, paliwo ${Math.round(pl.jednostki?.[0]?.paliwo ?? 0)}${pl.jednostki?.[0]?.kolizja ? ', KOLIZJA na trasie' : ''}.`
      : p.raport || `Okręt w ${g?.planeta || 'przestrzeni'} — brak wyliczonego skoku.`); } }),
  T1: (j, s, w, akcje) => { const sk = j.galaktyka?.skok;
    return { wl: !!sk, etykieta: sk ? `AWARYJNE WYJŚCIE ze skoku do ${sk.cel}` : 'awaryjne wyjście — okręt nie jest w skoku',
      klik: () => (sk ? akcje.rozkaz({ jednostka_id: j.id, kod: 'skok_przerwij', pulpit: 'P4' }) : akcje.komunikat('Okręt nie wykonuje skoku.')) }; },
  T2: przel('P4', 'hiper_blokada', 'BLOKADA SKOKU W WALCE włączona', 'blokada skoku w walce wyłączona'),
  R1: (j, s, w, akcje, st) => { const p = stanP4(st), gotowy = !!p.plan && p.plan.cel === p.cel && !blokadaP4(p);
    return { wl: gotowy, kolor: '#ff4433', etykieta: gotowy ? `SKOK do ${p.cel}` : 'SKOK — najpierw wylicz skok (K4)',
      klik: () => (gotowy ? skokP4(j, akcje, st, false) : akcje.komunikat(blokadaP4(p) ? `Studnia grawitacyjna na trasie skoku. ${p.plan.jednostki[0].dolot_s != null ? 'WYLICZ SKOK (K4) jeszcze raz: dolot podświetlny i skok.' : 'Wybierz inny cel (K3).'}` : 'Najpierw WYLICZ SKOK (K4) do wybranego celu.')) }; },
} };


// Klawiatura podstawowych funkcji (E2): auto-balans Hz i najczęstsze przyciski starej konsoli Reaktory.
// Auto-balans: generatory osłon na stopień natywny najbliższy częstotliwości bazowej rdzenia, obie baterie turbolaserów
// na tę samą częstotliwość; gdy wszystko jest zgodne, silnik szybciej chłodzi rdzeń (regeneracja).
const KLAWISZE = [
  ['WZM. GENERATOR', 'wzmocnij główny generator mocy'], ['WZM. UZBROJENIE', 'wzmocnij reaktor pomocniczy uzbrojenia'],
  ['WYRÓWNAJ MOC', 'wyrównaj dystrybucję mocy'], ['WYRÓWNAJ BATERIE', 'wyrównaj zasilanie baterii'],
  ['SILNIKI → ZAPAS', 'przełącz silniki na zasilanie zapasowe'], ['SYSTEMY → PRZEDNI', 'przełącz systemy podstawowe na przedni reaktor'],
  ['SYNC UZBR ↔ RDZEŃ', 'synchronizacja reaktora uzbrojenia z reaktorem głównym'], ['SYNC GEN → OSŁONY', 'synchronizacja generatora z konsolą osłon'],
];
function autoBalans(j, akcje) {
  const k = klawiatura(j, {}, akcje, true);
  return { klik: k.balans, wl: k.zgodne, napis: `AUTO-BALANS Hz · ${k.hzBaza}`,
    etykieta: k.zgodne ? 'Hz zgodne — rdzeń regeneruje się szybciej' : `do wyrównania: ${k.rozne.join(', ') || 'brak generatorów'}` };
}
function klawiatura(j, w, akcje, tylkoDane = false) {
  const baza = j.nastawy?.czest_bazowa ?? 0.5;
  const stopnie = j.stopnie?.length ? j.stopnie : [3600];
  const hzBaza = stopnie.reduce((a, b) => (Math.abs(b - baza * 3600) < Math.abs(a - baza * 3600) ? b : a), stopnie[0]);
  const rozne = [];
  for (const [i, g] of (j.generatory || []).entries()) if (Math.abs(g.hz_osiagane / (g.n || 3600) - baza) >= 1e-3) rozne.push(`osłona ${i + 1}: ${g.hz_osiagane}`);
  for (const b of ['l', 'p']) {
    const v = j.nastawy?.['tl_hz_max_' + b] ?? 1;
    if (Math.abs(v - baza) >= 1e-3) rozne.push(`TL ${b === 'l' ? 'lewa' : 'prawa'}: ${Math.round(v * 3600)}`);
  }
  const zgodne = !rozne.length && (j.generatory || []).length > 0;
  const balans = () => {
    for (const g of j.generatory || []) {
      if (g.hz_zadane !== hzBaza) akcje.rozkaz({ generator_id: g.id, kod: 'przestrojenie_reczne', hz: hzBaza, pulpit: 'Reaktory' });
    }
    for (const b of ['l', 'p']) {
      if (Math.abs((j.nastawy?.['tl_hz_max_' + b] ?? 1) - baza) >= 1e-3) {
        akcje.rozkaz({ jednostka_id: j.id, kod: 'nastawa', nastawa: 'tl_hz_max_' + b, wartosc: Math.round(baza * 10000) / 10000, pulpit: 'Reaktory' });
      }
    }
    akcje.komunikat?.(`auto-balans Hz: wszystko na ${hzBaza} Hz`);
  };
  if (tylkoDane) return { balans, zgodne, hzBaza, rozne };
  const klawisz = (napis, spec, duzy) => {
    const b = h('button.isd-klawisz-ekranu' + (spec?.wl ? '.wl' : '') + (duzy ? '.duzy' : ''), { type: 'button', title: spec?.etykieta || napis }, napis);
    if (spec?.klik) b.addEventListener('click', (ev) => { ev.stopPropagation(); spec.klik(ev); }); else b.disabled = true;
    return b;
  };
  return h('div.isd-klawiatura',
    klawisz(`AUTO-BALANS Hz · ${hzBaza}`, { klik: balans, wl: zgodne,
      etykieta: zgodne ? 'Hz zgodne — rdzeń regeneruje się szybciej' : `do wyrównania: ${rozne.join(', ') || 'brak generatorów'}` }, true),
    h('div.isd-klawiatura-stan' + (zgodne ? '.zgodne' : ''), zgodne ? 'Hz ZGODNE · SZYBSZA REGENERACJA' : `NIEZGODNE: ${rozne.join(' · ')}`),
    ...KLAWISZE.map(([napis, tekst]) => klawisz(napis, w[tekst])));
}

// Podgląd przegrzania rdzenia: ciepło 0–150 (silnik: dławienie od 100, koniec dławienia poniżej 60), pasek z progami
// i przebieg z ostatnich ~3 minut (próbka co 2 s, z każdego odświeżenia stanu).
const HIST_CIEPLA = new Map();   // jednostka → [{ t, c }]
function przegrzanie(j) {
  const c = Math.max(0, j.cieplo || 0), teraz = Date.now();
  const hist = HIST_CIEPLA.get(j.id) || [];
  HIST_CIEPLA.set(j.id, hist);
  if (!hist.length || teraz - hist[hist.length - 1].t >= 2000) hist.push({ t: teraz, c });
  while (hist.length > 90) hist.shift();
  const MAX = 150, kol = (v) => (v >= 100 ? '#ff4433' : v >= 60 ? '#ffd23a' : ZIELONY);
  const stan = j.dlawienie ? 'DŁAWIENIE · 70% MOCY' : c >= 100 ? 'PRZEGRZANIE' : c >= 60 ? 'CIEPŁO WYSOKIE' : 'NORMA';
  // wykres 200×110: oś pozioma — czas (prawa krawędź = teraz), pionowa — ciepło 0…150
  const W = 200, H = 110, y = (v) => H - (Math.min(MAX, v) / MAX) * H;
  const pkt = hist.map((p, i) => `${((W * (i + 90 - hist.length)) / 89).toFixed(1)},${y(p.c).toFixed(1)}`).join(' ');
  const wykres = svg('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', style: 'width:100%;height:110px;display:block;background:#04100c' },
    svg('rect', { x: 0, y: 0, width: W, height: y(100), fill: '#ff443318' }),
    svg('line', { x1: 0, x2: W, y1: y(100), y2: y(100), stroke: '#ff4433', 'stroke-dasharray': '4 3', 'stroke-width': 1 }),
    svg('line', { x1: 0, x2: W, y1: y(60), y2: y(60), stroke: '#ffd23a', 'stroke-dasharray': '4 3', 'stroke-width': 1 }),
    hist.length > 1 ? svg('polyline', { points: pkt, fill: 'none', stroke: kol(c), 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' }) : '');
  return h('div.isd-tekst-ekranu', { style: 'padding:6px;font-size:14px' },
    h('div', { style: 'display:flex;justify-content:space-between;align-items:baseline' }, h('span', 'CIEPŁO RDZENIA'),
      h('b', { style: `font-size:30px;color:${kol(c)}` }, `${Math.round(c)}`)),
    h('div', { style: `color:${j.dlawienie ? '#ff8a30' : kol(c)};letter-spacing:.08em;margin:2px 0 6px` }, stan),
    h('div', { style: 'position:relative;height:14px;background:#0c1d16;border:1px solid #1f4a33;margin-bottom:8px' },
      h('div', { style: `height:100%;width:${((100 * Math.min(MAX, c)) / MAX).toFixed(1)}%;background:${kol(c)}` }),
      h('div', { style: `position:absolute;top:-3px;bottom:-3px;left:${(100 * 60) / MAX}%;width:2px;background:#ffd23a` }),
      h('div', { style: `position:absolute;top:-3px;bottom:-3px;left:${(100 * 100) / MAX}%;width:2px;background:#ff4433` })),
    wykres);
}

// Kopuła osłon z góry (E3 na L2): sylwetka ISD (ta sama co na radarze), wokół niej błękitna powłoka 8 sektorów —
// grubość = stan osłony sektora (pokrycie granic × żywe żyły generatora burty × moc; dziób i hangar — oba generatory):
// gruba = 100%, połowa grubości = 50%, brak powłoki = 0%. Bez liczb. Powłoka żyje: energia płynie od rufy do dziobu
// (szybciej przy wyższych Hz), słaba drga. Zmiany (suwaki, moc, generatory, wzmocnienia) dochodzą z opóźnieniem —
// najpierw rufa, na końcu dziób — i płynnie. Wzmocnienie: jaśniejsza, szybka powłoka (przygotowanie — pulsuje,
// odnowienie — przygasa). Płótno żyje między przerysowaniami pulpitu tak samo jak siatka żył (zyly / ustawZyly / wznow).
const KOPULA = { W: 300, H: 300, dl: 180, T: 14, FPS: 30, PX: 600,
  ZWLOKA: { rufa_l: 0.5, rufa_p: 0.5, hangar: 0.7, dol_l: 0.8, dol_p: 0.8, gora_l: 1.1, gora_p: 1.1, dziob: 1.4 },   // s
  SPREZYSTOSC: 1.5 };   // 1/s: dojście bez przeskoku, 95% drogi w ok. 3 s
let kopulaKsztalty = null;
// Odcinki powłoki: każdy zaczyna się od strony dziobu (dziób — dwie połówki od czubka), energia płynie do początku odcinka.
function ksztaltyKopuly() {
  const { W, H, dl } = KOPULA, cx = W / 2, sz = dl * SCHEMAT_ISD.proporcja / 2, y0 = H / 2 - dl / 2, y1 = H / 2 + dl / 2, d = 16;
  const A = [cx, y0], L = [cx - sz, y1], P = [cx + sz, y1];
  const odsun = (a, b, t, znak) => { const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy);
    return [a[0] + dx * t + (znak * dy / n) * d, a[1] + dy * t - (znak * dx / n) * d]; };
  const sciezka = (f) => { const q = new Path2D(); f(q); return q; };
  const prosta = (a, b) => [sciezka((q) => { q.moveTo(...a); q.lineTo(...b); })];
  const krzywa = (a, s, b) => [sciezka((q) => { q.moveTo(...a); q.quadraticCurveTo(...s, ...b); })];
  const sr = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const dL = odsun(A, L, 0.16, -1), dP = odsun(A, P, 0.16, 1), st = [cx, y0 - 2.2 * d], szczyt = sr(sr(dL, st), sr(st, dP));
  return {
    dziob: [...krzywa(szczyt, sr(st, dL), dL), ...krzywa(szczyt, sr(st, dP), dP)],
    gora_l: prosta(odsun(A, L, 0.2, -1), odsun(A, L, 0.56, -1)), dol_l: prosta(odsun(A, L, 0.6, -1), odsun(A, L, 0.93, -1)),
    gora_p: prosta(odsun(A, P, 0.2, 1), odsun(A, P, 0.56, 1)), dol_p: prosta(odsun(A, P, 0.6, 1), odsun(A, P, 0.93, 1)),
    // rufa: łuk za silnikami, przecięty na osi okrętu — połowa na generator
    rufa_l: krzywa([cx - sz - d * 0.6, y1 + d * 0.5], [cx - sz * 0.5, y1 + d * 1.35], [cx - 10, y1 + d * 1.45]),
    rufa_p: krzywa([cx + sz + d * 0.6, y1 + d * 0.5], [cx + sz * 0.5, y1 + d * 1.35], [cx + 10, y1 + d * 1.45]),
    // hangar (spód okrętu, środek kadłuba): owal na sylwetce
    hangar: [sciezka((q) => q.ellipse(cx, H / 2 + dl * 0.18, sz * 0.42, dl * 0.1, 0, 0, 2 * Math.PI))],
  };
}
// Stan sektorów, do którego powłoka dąży: s — grubość 0–1, w — wzmocnienie 0–1, p — przygotowanie (pulsuje), o — odnowienie, hz 0–1.
// Nastawa puszczona na tym tablecie liczy się od razu (st.nastawyCzeka), cudza — z odczytem serwera.
function stanKopuly(j, st) {
  const nast = j.nastawy || {}, czeka = st?.nastawyCzeka || {}, [gl, gp] = j.generatory || [], moc = zasilanieOslon(j);   // bez mocy z L1 i P2 kopuła gaśnie
  const zywe = (g) => moc * (g ? klamra(1 - (g.martwe || 0) / (g.n || 3600)) : 1), hz = (g) => (g ? klamra((g.hz_osiagane || 0) / (g.n || 3600)) : 0.5);
  const burta = (k, f) => (k.endsWith('_l') ? f(gl) : k.endsWith('_p') ? f(gp ?? gl) : (f(gl) + f(gp ?? gl)) / 2);
  return Object.fromEntries(Object.keys(KOPULA.ZWLOKA).map((k) => {
    const wz = j.wzmocnienia?.[k]?.stan;
    return [k, { s: klamra(czeka['pokr_' + k]?.v ?? nast['pokr_' + k] ?? 1) * burta(k, zywe), w: wz === 'dziala' ? 1 : 0, p: wz === 'przygotowanie' ? 1 : 0,
      o: wz === 'odnowienie' ? 1 : 0, hz: burta(k, hz) }];
  }));
}
function kopula(j, st) {
  const { W, H, dl, T, PX } = KOPULA, cechy = ['s', 'w', 'p', 'o', 'hz'];
  kopulaKsztalty ||= ksztaltyKopuly();
  const syl = sylwetka(j.profil || 'ISD_I', '#c4d4dc', 1);   // rozmiar 1 — sam rysunek (bez kropek uzbrojenia), skala niżej
  syl.setAttribute('transform', `translate(${W / 2} ${H / 2}) scale(${dl})`);
  const c = h('canvas', { width: PX, height: PX, style: 'position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none' });
  const ctx = c.getContext('2d');
  const sektory = new Map();   // k → { v: pokazywane, u: prędkość zmian, cel, kolejka: [{ od, stan }], faza }
  const odRazu = (d) => { for (const k of Object.keys(KOPULA.ZWLOKA)) sektory.set(k, { v: { ...d.sektory[k] }, u: { s: 0, w: 0, p: 0, o: 0, hz: 0 }, cel: d.sektory[k], kolejka: [], faza: 0 }); };
  const inny = (a, b) => cechy.some((x) => Math.abs(a[x] - b[x]) > 1e-4);
  c.zyly = { id: j.id, sektory: stanKopuly(j, st) };
  odRazu(c.zyly);

  // dojście do celu bez przeskoku (tłumienie krytyczne): rusza łagodnie i łagodnie staje
  function krok(dt, teraz) {
    for (const [k, q] of sektory) {
      while (q.kolejka.length && q.kolejka[0].od <= teraz) q.cel = q.kolejka.shift().stan;
      const om = KOPULA.SPREZYSTOSC;
      for (const x of cechy) {
        const r = q.v[x] - q.cel[x], tmp = (q.u[x] + om * r) * dt, e = Math.exp(-om * dt);
        q.u[x] = (q.u[x] - om * tmp) * e;
        q.v[x] = q.cel[x] + (r + tmp) * e;
        if (Math.abs(q.v[x] - q.cel[x]) < 1e-4 && Math.abs(q.u[x]) < 1e-4) { q.v[x] = q.cel[x]; q.u[x] = 0; }
      }
      // droga energii wzdłuż powłoki: 8–26 jednostek na sekundę według Hz, przy wzmocnieniu i w trakcie zmian szybciej
      q.faza = (q.faza + dt * (8 + 18 * q.v.hz + 30 * q.v.w + 25 * Math.min(1, Math.abs(q.u.s) * 3))) % 1000;
    }
  }
  function rysuj(t) {
    ctx.setTransform(PX / W, 0, 0, PX / H, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = 'round';
    const mieszaj = (a, b, f) => a.map((x, i) => Math.round(x + (b[i] - x) * f)).join(',');
    let nr = 0;
    for (const [k, q] of sektory) {
      const { s, w, p, o } = q.v, n = ++nr;
      if (s < 0.01) continue;
      const puls = spokojnie ? 0.5 : 0.5 + 0.5 * Math.sin(t * 7);
      const oddech = spokojnie ? 0 : Math.sin(t * 1.3 + n * 1.7), slaba = klamra((0.4 - s) / 0.4);   // poniżej 40% powłoka drga
      const drga = spokojnie ? 0 : slaba * 0.35 * (0.5 + 0.5 * Math.sin(t * 11 + n * 5) * Math.sin(t * 4.3 + n));
      const moc = Math.min(1, s * 12) * (1 - drga) * (1 - 0.35 * o);   // przy zaniku gaśnie, a nie znika skokiem
      const gr = Math.max(0.8, T * s * (k === 'hangar' ? 0.7 : 1) * (1 + 0.05 * oddech + 0.1 * w));
      const jasno = klamra(w + p * puls * 0.7), kol = mieszaj([76, 200, 255], [200, 246, 255], jasno);
      for (const d of kopulaKsztalty[k]) {
        const linia = (grub, barwa, alfa) => { ctx.lineWidth = grub; ctx.strokeStyle = `rgba(${barwa},${(alfa * moc).toFixed(3)})`; ctx.stroke(d); };
        ctx.setLineDash([]);
        linia(gr + 7 + 3 * w, kol, 0.1 + 0.08 * jasno);   // poświata
        linia(gr + 3, kol, 0.18 + 0.1 * jasno);
        linia(gr, kol, 0.72 + 0.04 * oddech + 0.15 * jasno);
        if (spokojnie) continue;
        // płynąca energia: smugi z jasnym czołem, co 30 jednostek
        for (const [dlug, alfa] of [[15, 0.16], [9, 0.2], [4, 0.28]]) {
          ctx.setLineDash([dlug, 30 - dlug]);
          ctx.lineDashOffset = q.faza;
          linia(gr * 0.55, '225,250,255', alfa * (1 + 0.6 * jasno));
        }
      }
    }
    ctx.setLineDash([]);
  }
  // Nowy stan na tym samym płótnie: każdy sektor przyjmie go po swojej zwłoce; plynnie = false — od razu (ekran dawno nieoglądany).
  c.ustawZyly = (d, plynnie = true) => {
    const teraz = performance.now() / 1000;
    if (!plynnie || spokojnie || d.id !== c.zyly.id) { odRazu(d); narysowane = null; }
    else for (const [k, q] of sektory) {
      const stan = d.sektory[k], ost = q.kolejka.at(-1)?.stan || q.cel;
      if (inny(stan, ost)) q.kolejka.push({ od: teraz + KOPULA.ZWLOKA[k], stan });
    }
    c.zyly = d;
    c.wznow();
  };
  let start = performance.now(), ostatnia = 0, dziala = false, narysowane = null;
  const klatka = (ms) => {
    if (c.porzucony) { dziala = false; return; }
    if (!c.isConnected) { if (ms - start > 3000) { dziala = false; return; } } else {
      start = ms;
      if ((!spokojnie || narysowane !== c.zyly) && ms - ostatnia >= 1000 / KOPULA.FPS - 4) {
        krok(Math.min(1, Math.max(0, (ms - ostatnia) / 1000)), ms / 1000);   // także przy kilku klatkach na sekundę — prawdziwy czas
        ostatnia = ms;
        narysowane = c.zyly;
        rysuj(ms / 1000);
      }
    }
    requestAnimationFrame(klatka);
  };
  c.wznow = () => { start = performance.now(); if (!dziala) { dziala = true; requestAnimationFrame(klatka); } };
  c.wznow();
  return h('div', { style: 'position:relative;width:100%;height:100%' },
    svg('svg', { viewBox: `0 0 ${W} ${H}`, style: `width:100%;height:100%;display:block;background:${EKRAN_TLO}` }, syl), c);
}

function specyfikacje(p, s, st, akcje) {
  // własne wiązania (WIAZANIA) i wiązania z definicji pulpitu (WIAZANIA_PROWIZORKA) razem; własne mają pierwszeństwo
  const a = WIAZANIA[p.id], b = p.prowizorka || p.tloUrl ? WIAZANIA_DOKOW[p.id] || WIAZANIA_PROWIZORKA[p.id] || WIAZANIA_MYSLIWCOW[p.id] : null, out = {};
  const def = a && b ? { ...b, ...a, e: { ...b.e, ...a.e } } : a || b;
  if (!def || !s?.jednostki?.length || (def.tylkoTlo && !p.tloUrl)) return out;
  const j = wlasna(s);
  const konsole = [...new Set([...(b?.konsole || []), ...(a?.konsole || []), a?.konsola, b?.konsola].filter(Boolean))];
  let w = {};
  for (const k of konsole) { try { w = { ...w, ...wiazaniaKonsoli(k, s, st, akcje) }; } catch (e) { console.error(e); } }
  for (const [kod, x] of Object.entries(def.e)) {
    // tekst elementu starej konsoli — dokładnie albo jego początek (prowizorka)
    try { out[kod] = typeof x === 'function' ? x(j, s, w, akcje, st) : w[x] || w[Object.keys(w).find((k) => k.startsWith(x))] || null; } catch (e) { console.error(e); }
  }
  return out;
}

// ------------------------------------------------------------------------------------------- szablon (obudowa)
function svg(tag, at = {}, ...dzieci) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(at)) e.setAttribute(k, v);
  e.append(...dzieci);
  return e;
}
function ksztalt(o, at) {
  return o.t === 'rect' ? svg('rect', { x: o.x, y: o.y, width: o.w, height: o.h, rx: o.rx, ...at }) : svg('circle', { cx: o.cx, cy: o.cy, r: o.r, ...at });
}
// Obudowa z wyciętymi strefami elementów (jak szablony SVG); leży NAD elementami, nie łapie kliknięć.
function obudowa(p) {
  if (p.telefon) return h('div.isd-obudowa.isd-tlo-tel', { style: `width:${p.W}px;height:${p.H}px;background-image:url("${p.tloUrl}")` });
  if (p.tloUrl) return h('img.isd-obudowa', { src: p.tloUrl, width: p.W, height: p.H, alt: '', draggable: 'false' });
  const maska = `isd-wyc-${p.id}`;
  if (p.obudowa) {
    const kol = { ramka: [OBUDOWA.ramka, OBUDOWA.krawedz, 8], plyta: [OBUDOWA.plyta, OBUDOWA.szczelina, 6] };
    return svg('svg', { class: 'isd-obudowa', viewBox: `0 0 ${p.W} ${p.H}`, width: p.W, height: p.H, 'aria-hidden': 'true' },
      svg('defs', {}, svg('mask', { id: maska, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: p.W, height: p.H },
        svg('rect', { width: p.W, height: p.H, fill: '#fff' }), ...p.elementy.map((e) => ksztalt(e.strefa, { fill: '#000' })))),
      svg('g', { mask: `url(#${maska})` }, ...(p.W > p.H ? [svg('rect', { width: p.W, height: p.H, fill: '#0b1015' })] : []),
        ...p.obudowa.map(([r, o]) => ksztalt(o, { fill: kol[r][0], stroke: kol[r][1], 'stroke-width': kol[r][2] }))));
  }
  return svg('svg', { class: 'isd-obudowa', viewBox: `0 0 ${p.W} ${p.H}`, width: p.W, height: p.H, 'aria-hidden': 'true' },
    svg('defs', {}, svg('mask', { id: maska, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: p.W, height: p.H },
      svg('rect', { width: p.W, height: p.H, fill: '#fff' }), ...p.elementy.map((e) => ksztalt(e.strefa, { fill: '#000' })))),
    svg('g', { mask: `url(#${maska})` },
      svg('rect', { x: 4, y: 4, width: p.W - 8, height: 888, rx: 22, fill: OBUDOWA.ramka, stroke: OBUDOWA.krawedz, 'stroke-width': 6 }),
      svg('rect', { x: 40, y: 34, width: p.W - 80, height: 482, rx: 10, fill: OBUDOWA.plyta, stroke: OBUDOWA.szczelina, 'stroke-width': 4 }),
      svg('rect', { x: 44, y: 552, width: p.W - 88, height: 292, rx: 10, fill: OBUDOWA.plyta, stroke: OBUDOWA.szczelina, 'stroke-width': 4 })));
}
const pudelko = (o) => (o.t === 'rect' ? { x: o.x, y: o.y, w: o.w, h: o.h, rx: o.rx } : { x: o.cx - o.r, y: o.cy - o.r, w: 2 * o.r, h: 2 * o.r, rx: o.r });

// ------------------------------------------------------------------------------------------- elementy
// Przeciąganie wartości (suwak, fader, gałka): uchwyt idzie za palcem, puszczenie wysyła wartość.
function przeciagnij(el, isd, odczyt, podglad, koniec) {
  el.addEventListener('pointerdown', (ev0) => {
    ev0.stopPropagation();
    ev0.preventDefault();
    const b = el.getBoundingClientRect();
    let v = odczyt(ev0, ev0, b);
    isd.chwyt = true;
    el.odcisk = null;   // uchwyt przesunięty ręką: następne przerysowanie ustawia go według stanu
    podglad(v);
    const ruch = (ev) => { v = odczyt(ev, ev0, b); podglad(v); };
    const pusc = () => {
      window.removeEventListener('pointermove', ruch);
      window.removeEventListener('pointerup', pusc);
      window.removeEventListener('pointercancel', pusc);
      isd.chwyt = false;
      koniec(v);
    };
    window.addEventListener('pointermove', ruch);
    window.addEventListener('pointerup', pusc);
    window.addEventListener('pointercancel', pusc);
  });
}
const klamra = (v) => Math.min(1, Math.max(0, v));
const spokojnie = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Suwak i fader z wzoru pulpitu — jeden uchwyt = wartość (0 na dole, maksimum na górze). Suwak: szczelina, kanał świeci
// od dołu do uchwytu. Fader: wąska szczelina, żebrowana nakładka, podziałka.
function suwakZWzoru(e, b, spec, lok, el, isd, odswiez, akt = () => spec) {
  const duzy = e.r === 'suwak';
  const g = duzy ? UCHWYT : NAKLADKA;
  const uw = Math.round(b.w * (duzy ? 0.62 : 0.88)), uh = Math.round(uw * g.prop), m = uh / 2 + 2;
  const v0 = spec ? (spec.zakres ? spec.zakres.max : spec.poz ?? 0) : lok.poz;
  const y = (v) => m + (1 - v) * (b.h - 2 * m);
  const uchwyt = (v) => h('img.isd-wz-uchwyt', { src: g.src, alt: '', draggable: false, decoding: 'sync',
    style: `width:${uw}px;height:${uh}px;margin-left:${-uw / 2}px;top:${y(v) - uh / 2}px` });
  el.classList.add('z-wzoru');
  const gora = uchwyt(v0);
  let pokaz;
  if (duzy) {
    const kanal = h('div.isd-wz-kanal', { style: `top:${m}px;bottom:${m}px;width:${Math.round(b.w * 0.36)}px` });
    const swiatlo = h('div.isd-wz-swiatlo', { style: `width:${Math.round(b.w * 0.36)}px` });
    el.append(kanal, swiatlo, gora);
    pokaz = (v) => { gora.style.top = `${y(v) - uh / 2}px`; swiatlo.style.top = `${y(v)}px`; swiatlo.style.height = `${Math.max(0, b.h - m - y(v))}px`; };
  } else {
    el.append(h('div.isd-wz-szczelina', { style: `top:${m - uh / 2 + 3}px;bottom:${m - uh / 2 + 3}px` }), h('div.isd-wz-podzialka', { style: `top:${m}px;bottom:${m}px` }), gora);
    pokaz = (v) => { gora.style.top = `${y(v) - uh / 2}px`; };
  }
  pokaz(v0);
  const ustaw = zywyUstaw(spec, akt, lok, odswiez);
  if (ustaw) przeciagnij(el, isd, (ev, _e0, r) => klamra(1 - ((ev.clientY - r.top) / r.height * b.h - m) / (b.h - 2 * m)), pokaz, (v) => ustaw(v));
}
// Ustawienie wartości przez aktualną specyfikację (element może zostać na ekranie z poprzedniego odczytu — wtedy
// rozkaz idzie z najnowszym stanem, nie z tym, z którego element narysowano).
function zywyUstaw(spec, akt, lok, odswiez) {
  if (!spec) return (v) => { lok.poz = v; odswiez(); };
  if (!spec.ustawZakres && !spec.ustawPoz) return null;
  return (v) => { const a = akt() || spec; return a.ustawZakres ? a.ustawZakres(v, 'max') : a.ustawPoz?.(v); };
}

// ------------------------------------------------------------------------------------------- osprzęt (warstwa 2)
// Kolor stanu → najbliższa barwa sprite'a lampki (zielona, bursztynowa, czerwona, mleczna).
function barwa(kolor) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(kolor || '');
  if (!m) return 'zielona';
  const [r, g, b] = [1, 2, 3].map((i) => parseInt(m[i], 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, b, g);
  if (mx - mn < 0.18) return 'mleczna';
  if (g >= r && g >= b) return 'zielona';
  if (r >= g && g > b && g / r > 0.45) return 'bursztyn';
  return r >= b ? 'czerwona' : 'mleczna';
}
const BARWY_KLAWISZY = { blekitny: '#8fd8ff', granat: '#4a7dff', czerwony: '#ff3b30', bursztyn: '#ffb020', zielony: '#3df07a', szary: '#d0d8dc' };
const LAMPA = { zielona: 'lampa-zielona', bursztyn: 'lampa-bursztyn', czerwona: 'lampa-czerwona', mleczna: 'lampa-mleczna' };
const SPRITE = (n, styl = '') => h('img.isd-wa-sprite', { src: OSPRZET(n), alt: '', draggable: false, decoding: 'sync', style: styl });
// Obrazy osprzętu wczytane z góry i trzymane w pamięci: wczytywane dopiero przy wejściu na pulpit zostawiały na chwilę
// dziury po klawiszach i lampkach, a wyrzucone z pamięci przeglądarki — znikały przy zwykłej wymianie elementu.
let zapasObrazow = null;
function wczytajOsprzet() {
  if (zapasObrazow) return;
  const barwy = ['bialy', ...Object.keys(BARWY_KLAWISZY)];
  zapasObrazow = [...Object.values(LAMPA), ...barwy.map((b) => `klawisz-${b}`), 'klawisz-dlugi-bialy', 'przelacznik-gora', 'przelacznik-dol',
    'suwak-galka-czarna', 'suwak-szczelina', 'ramka-ekranu'].map(OSPRZET).concat(OBUDOWY_ISD.podwojna.tlo, TLO_TELEFONU, GRAF('klapka-zamknieta'), SCHEMAT_ISD.gora, SCHEMAT_ISD.gora_maly, SCHEMAT_ISD.dol)
    .map((src) => { const o = new Image(); o.src = src; o.decode?.().catch(() => {}); return o; });
}
// Barwa nałożona na biały klawisz to maska CSS — przeglądarka pobiera ją osobno (zwykły obraz w zapasie nie wystarcza),
// więc trzyma ją niewidoczny element sceny; bez niego zapalony klawisz mignął na biało.
const zapasMasek = () => ['klawisz-bialy', 'klawisz-dlugi-bialy'].map((n) => {
  const u = `url("${OSPRZET(n)}")`;
  return h('div', { 'aria-hidden': 'true', style: `position:absolute;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;background:#000;-webkit-mask-image:${u};mask-image:${u}` });
});

// Element ze sprite'ów (pulpit w trzech warstwach). Zwraca false, gdy typ rysuje zwykła ścieżka (ekran, osłona, gałka).
function osprzetWarstwy(p, e, b, spec, lok, el, isd, odswiez, akt, wl, kolor, klik) {
  const naKlik = () => { if (klik) { el.classList.add('klikalny'); el.addEventListener('click', (ev) => { ev.stopPropagation(); klik(ev); }); } };
  el.classList.add('wa');
  switch (e.r) {
    case 'lampa': {
      el.classList.toggle('wl', wl);
      el.append(SPRITE(LAMPA[barwa(kolor)]));
      if (wl) el.style.setProperty('--kolor', kolor);
      naKlik();
      return true;
    }
    case 'klawisz': {
      // klawisz w barwie z układu (domyślnie biały mleczny); zapalony świeci swoją barwą, a biały dostaje barwę stanu
      // nałożoną na sprite (maska z tego samego obrazka)
      el.classList.toggle('wl', wl);
      const bw = e.barwa || 'bialy', n = b.w / b.h > 1.8 ? 'klawisz-dlugi-bialy' : `klawisz-${bw}`;
      el.classList.add('b-' + bw);
      el.append(SPRITE(n));
      if (wl && bw !== 'bialy') el.style.setProperty('--kolor', BARWY_KLAWISZY[bw] || kolor);
      else if (wl) {
        el.style.setProperty('--kolor', kolor);
        const u = `url("${OSPRZET(n)}")`;
        el.append(h('div.isd-wa-swiatlo', { style: `-webkit-mask-image:${u};mask-image:${u}` }));
      }
      const napis = spec?.napis ?? e.napis ?? NAPISY[p.id]?.[e.kod];
      // jeden rozmiar napisu na wszystkich klawiszach tej wielkości (do 11 znaków w wierszu)
      if (napis) el.append(h('span.isd-napis', { style: `font-size:${Math.round(Math.min(b.h * 0.2, b.w * 0.098))}px` }, napis));
      naKlik();
      return true;
    }
    case 'przelacznik': {
      el.classList.toggle('wl', wl);
      el.append(SPRITE(wl ? 'przelacznik-gora' : 'przelacznik-dol'));
      naKlik();
      return true;
    }
    case 'czerwony': {
      // duży czerwony przycisk bez osłony: czerwona kopułka, świeci, gdy stan włączony
      el.classList.toggle('wl', wl);
      el.append(SPRITE('lampa-czerwona'));
      el.style.setProperty('--kolor', '#ff3b30');
      el.classList.add('klikalny');
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        el.classList.remove('wcisk'); void el.offsetWidth; el.classList.add('wcisk');
        if (klik) klik(ev); else { lok.wl = !lok.wl; odswiez(); }
      });
      return true;
    }
    case 'suwak': case 'fader': {
      // szczelina ze sprite'a na całą strefę, w niej kanał świecący od dołu do gałki; gałka ze sprite'a
      const gw = Math.round(b.w * 1.15), gh = Math.round(gw * 224 / 202), m = gh / 2;
      const v0 = spec ? (spec.zakres ? spec.zakres.max : spec.poz ?? 0) : lok.poz;
      const y = (v) => m + (1 - v) * (b.h - 2 * m);
      const swiatlo = h('div.isd-wa-kanal');
      const galka = SPRITE('suwak-galka-czarna', `position:absolute;left:50%;width:${gw}px;height:${gh}px;margin-left:${-gw / 2}px`);
      galka.classList.add('isd-wa-galka');
      el.append(SPRITE('suwak-szczelina'), swiatlo, galka);
      const pokaz = (v) => { galka.style.top = `${y(v) - gh / 2}px`; swiatlo.style.top = `${y(v)}px`; swiatlo.style.bottom = `${b.h * 0.07}px`; };
      pokaz(v0);
      const ustaw = zywyUstaw(spec, akt, lok, odswiez);
      if (ustaw) przeciagnij(el, isd, (ev, _e0, r) => klamra(1 - ((ev.clientY - r.top) / r.height * b.h - m) / (b.h - 2 * m)), pokaz, (v) => ustaw(v));
      return true;
    }
  }
  el.classList.remove('wa');
  return false;
}

// Pismo na ekranach: jedna wielkość w pikselach pulpitu (ściana 3840 i telefon 1080 — ta sama liczba, bo pulpit skaluje się
// cały), a gdy napis nie mieści się na szerokość ekranu — mniejsze. HTML — zmienna --f (CSS niżej), SVG — font-size w jednostkach viewBox przeliczony z rozmiaru rysunku na ekranie.
const CZCIONKA_EKRANU = 34;
// Zmierzony rozmiar zostaje w pamięci (CZCIONKI): kolejne klatki tego ekranu dostają go od razu, bez mierzenia układu strony.
const CZCIONKI = new Map();
// Szerokość napisu przy piśmie 1 px — z płótna, bez mierzenia układu strony.
const SZEROKOSCI = new Map(), PLOTNO_MIARY = document.createElement('canvas').getContext('2d');
function szerNapisu(napis, kroj) {
  const kl = `${kroj}|${napis.replace(/\d/g, '0')}`;
  if (!SZEROKOSCI.has(kl)) {
    if (SZEROKOSCI.size > 2000) SZEROKOSCI.clear();
    PLOTNO_MIARY.font = `100px ${kroj}`;
    SZEROKOSCI.set(kl, PLOTNO_MIARY.measureText(napis).width / 100);
  }
  return SZEROKOSCI.get(kl);
}
// Napisy SVG: pismo f (jednostki viewBox), a gdy napis jest szerszy niż ekran — mniejsze, żeby się zmieścił; napis
// wystający za brzeg wsuwa się na ekran. Dwa napisy w jednym wierszu (przy lewym i prawym brzegu) mieszczą się razem.
function ustawPismo(s, m) {
  const teksty = [...s.querySelectorAll('text')].map((el) => ({ el, x: Number(el.getAttribute('x')) || 0, y: el.getAttribute('y'),
    kotwica: el.getAttribute('text-anchor') || 'start', sz: szerNapisu(el.textContent, m.kroj) }));
  const margines = m.szer * 0.015, lewy = m.lewy + margines, prawy = m.lewy + m.szer - margines, cala = prawy - lewy;
  for (const t of teksty) {
    let razem = t.sz;
    if (t.kotwica !== 'middle') {
      const obok = teksty.find((o) => o.y === t.y && o.kotwica !== 'middle' && o.kotwica !== t.kotwica && (t.kotwica === 'start' ? o.x > t.x : o.x < t.x));
      if (obok) razem += obok.sz + 1;
    }
    const f = Math.min(m.f, cala / Math.max(0.1, razem)), px = `${f.toFixed(2)}px`;
    if (t.el.style.fontSize !== px) { t.el.style.fontSize = px; t.el.removeAttribute('font-size'); }
    if (t.x < m.lewy || t.x > m.lewy + m.szer || t.el.hasAttribute('transform')) continue;   // punkt poza ekranem: napis też
    const w = t.sz * f, od = t.kotwica === 'middle' ? t.x - w / 2 : t.kotwica === 'end' ? t.x - w : t.x;
    const dx = od < lewy ? lewy - od : od + w > prawy ? prawy - od - w : 0;
    if (Math.abs(dx) > 0.01) t.el.setAttribute('dx', dx.toFixed(2)); else t.el.removeAttribute('dx');
  }
}
function czcionkaSvg(tresc, px, klucz) {
  for (const [i, s] of [...tresc.querySelectorAll('svg')].entries()) {
    if (!s.querySelector('text')) continue;
    const kl = `${klucz}|${i}|${s.getAttribute('viewBox')}`, zna = CZCIONKI.get(kl);
    if (!s.isConnected) { if (zna) ustawPismo(s, zna); continue; }
    if (zna && performance.now() - zna.t < 1000) { ustawPismo(s, zna); continue; }
    const vb = s.viewBox?.baseVal, w = s.clientWidth, hh = s.clientHeight;
    if (!vb?.width || !w || !hh) continue;
    const naJedn = Math.min(w / vb.width, hh / vb.height), szer = w / naJedn;
    const m = { f: px / naJedn, szer, lewy: vb.x + (vb.width - szer) / 2, kroj: getComputedStyle(s.querySelector('text')).fontFamily, t: performance.now() };
    if (CZCIONKI.size > 400) CZCIONKI.clear();
    CZCIONKI.set(kl, m);
    ustawPismo(s, m);
  }
}
// Wiersze HTML (listy, opisy): jedno pismo na cały ekran, pomniejszone tak, żeby żaden wiersz się nie łamał ani nie ucinał,
// a lista zmieściła się na wysokość. Wiersz dużo dłuższy od reszty (podpowiedź) dostaje własne, mniejsze pismo i nie
// zmniejsza pozostałych. Wynik zostaje w pamięci (ta sama treść, inne cyfry — bez ponownego mierzenia).
const PISMO_WIERSZY = new Map(), PISMO_WSPOLNE_MIN = 0.7, PISMO_MIN = 0.5;
function czcionkaHtml(tresc, px, klucz) {
  if (!tresc.isConnected || tresc.querySelector('.isd-klawiatura, .przygaszony')) return;
  const wiersze = [...tresc.querySelectorAll('div, p')].filter((d) => d.textContent.trim() && !d.querySelector('div, p, svg, canvas'));
  if (!wiersze.length) return;
  const kl = `${klucz}|${document.documentElement.className}|${wiersze.map((d) => d.textContent).join('\n').replace(/\d/g, '0')}`;
  let m = PISMO_WIERSZY.get(kl);
  const ustaw = () => {
    tresc.style.setProperty('--f', `${(px * m.k).toFixed(2)}px`);
    wiersze.forEach((d, i) => {
      const wl = m.wlasne[i];
      d.style.whiteSpace = wl != null && wl < PISMO_MIN ? 'normal' : 'nowrap';
      for (const x of [d, ...d.querySelectorAll('*')]) {
        if (wl != null) x.style.setProperty('font-size', `${(px * Math.max(PISMO_MIN, Math.min(wl, m.k))).toFixed(2)}px`, 'important');
        else if (x.style.getPropertyPriority('font-size')) x.style.removeProperty('font-size');
      }
    });
  };
  if (!m) {
    m = { k: 1, wlasne: {} };
    ustaw();
    const jest = wiersze.map((d) => d.clientWidth), byly = wiersze.map((d) => d.style.width);
    if (!jest.some(Boolean)) return;
    wiersze.forEach((d) => { d.style.width = 'max-content'; });
    const trzeba = wiersze.map((d) => d.offsetWidth + (d.children.length > 1 ? px * 0.6 : 0));
    wiersze.forEach((d, i) => { d.style.width = byly[i]; });
    trzeba.forEach((w, i) => {
      const k = 0.99 * jest[i] / Math.max(1, w);
      if (k >= 0.99) return;
      if (k >= PISMO_WSPOLNE_MIN) m.k = Math.min(m.k, k); else m.wlasne[i] = k;
    });
    ustaw();
    // wysokość: lista dłuższa niż ekran — mniejsze pismo
    for (let n = 0; n < 4 && m.k > PISMO_MIN; n++) {
      const pud = tresc.firstElementChild, wys = Math.max(tresc.scrollHeight, pud?.scrollHeight || 0);
      if (wys <= tresc.clientHeight + 1) break;
      m.k = Math.max(PISMO_MIN, m.k * Math.min(0.97, tresc.clientHeight / wys));
      ustaw();
    }
    if (PISMO_WIERSZY.size > 400) PISMO_WIERSZY.clear();
    PISMO_WIERSZY.set(kl, m);
    return;
  }
  ustaw();
}

function element(p, e, spec, isd, info, odswiez) {
  const b = pudelko(e.strefa);
  const kluczL = `${p.id}|${e.kod}`;
  const akt = () => (isd.spec?.has(kluczL) ? isd.spec.get(kluczL) : spec);
  const lok = isd.lok.get(kluczL) || { wl: false, poz: 0.5, otwarta: 0 };
  isd.lok.set(kluczL, lok);
  const bezMechaniki = !spec;
  const el = h('div.isd-el.isd-' + e.r, { style: `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;border-radius:${b.rx}px`,
    'data-kod': e.kod, title: `${e.kod} · ${e.opis}${bezMechaniki ? ' (nieczynne)' : ''}` });
  const opisz = () => { const a = akt(); info(`${e.kod} · ${e.opis}${a?.etykieta ? ` — ${a.etykieta}` : ''}${bezMechaniki ? ' · niepodłączone' : ''}`); };
  el.addEventListener('pointerenter', opisz);
  el.addEventListener('pointerdown', opisz);
  const klik = spec ? (spec.klik ? (ev) => (akt() || spec).klik?.(ev) : null) : () => { lok.wl = !lok.wl; odswiez(); };
  const wl = spec ? !!spec.wl : lok.wl;
  const kolor = spec?.kolor || ZIELONY;

  if (p.warstwy && osprzetWarstwy(p, e, b, spec, lok, el, isd, odswiez, akt, wl, kolor, klik)) return el;

  switch (e.r) {
    case 'ekran': {
      // treść projektowana na ekran ≥ 300 px szerokości; mniejszy ekran (tło na pełny ekran) — ta sama treść pomniejszona
      const wcisk = p.warstwy ? Math.round(Math.min(b.w, b.h) * 0.094 * 1.05) : Math.max(4, Math.min(14 * (p.tresc || 1), Math.round(b.w * 0.04))), sz = b.w - 2 * wcisk, skala = sz < 300 ? sz / 300 : p.tresc || 1;
      const tresc = h('div.isd-ekran-tresc', { style: skala !== 1
        ? `inset:auto;left:${wcisk}px;top:${wcisk}px;width:${sz / skala}px;height:${(b.h - 2 * wcisk) / skala}px;transform:scale(${skala});transform-origin:0 0`
        : `inset:${wcisk}px` });
      // jedna wielkość pisma na wszystkich ekranach: CZCIONKA_EKRANU px pulpitu (treść w skali — przeliczona)
      tresc.style.setProperty('--f', `${CZCIONKA_EKRANU / skala}px`);
      if (spec?.ekran) tresc.append(spec.ekran());
      else tresc.append(h('div.isd-tekst-ekranu.przygaszony', e.opis, h('div', { style: 'margin-top:10px;opacity:.7' }, e.nowe ? 'nowe, jeszcze niepodłączone' : 'niepodłączone')));
      el.append(tresc);
      if (spec?.ekran && tresc.textContent.trim()) {
        const kl = `${kluczL}|${b.w}x${b.h}`, px = CZCIONKA_EKRANU / skala;
        const dopasuj = () => { czcionkaSvg(tresc, px, kl); czcionkaHtml(tresc, px, kl); };
        czcionkaSvg(tresc, px, kl);
        // Po wstawieniu na ekran i po tłumaczeniu (dialekt Basic podmienia napisy w mikrozadaniu zaraz po wstawieniu),
        // a jeszcze przed narysowaniem klatki.
        queueMicrotask(() => queueMicrotask(() => { if (tresc.isConnected) dopasuj(); else requestAnimationFrame(() => { if (tresc.isConnected) dopasuj(); }); }));
      }
      if (p.warstwy) {
        // ramka ekranu ze sprite'a (9-slice: narożniki stałe, boki rozciągane) nad treścią, ciemna szyba pod treścią
        const bw = Math.round(Math.min(b.w, b.h) * 0.094);
        el.prepend(h('div.isd-wa-szyba', { style: `inset:${Math.round(bw * 0.55)}px;border-radius:${Math.round(bw * 0.4)}px` }));
        el.append(h('div.isd-wa-ramka', { style: `border-width:${bw}px;border-image:url("${OSPRZET('ramka-ekranu')}") 64 / ${bw}px stretch` }));
      }
      break;
    }
    case 'suwak': case 'fader': if (p.tloUrl || p.wzor) { suwakZWzoru(e, b, spec, lok, el, isd, odswiez, akt); break; } {
      const v0 = spec ? (spec.zakres ? spec.zakres.max : spec.poz ?? 0) : lok.poz;
      const m = e.r === 'suwak' ? 22 : 14;
      const tor = h('div.isd-tor'), wyp = h('div.isd-tor-wyp'), uchwyt = h('div.isd-uchwyt');
      el.append(tor, wyp, uchwyt);
      const pokaz = (v) => {
        const yy = m + (1 - v) * (b.h - 2 * m);
        uchwyt.style.top = `${yy}px`;
        wyp.style.top = `${yy}px`;
        wyp.style.bottom = `${m}px`;
      };
      pokaz(v0);
      const ustaw = zywyUstaw(spec, akt, lok, odswiez);
      if (ustaw) przeciagnij(el, isd, (ev, _e0, r) => klamra(1 - ((ev.clientY - r.top) / r.height * b.h - m) / (b.h - 2 * m)), pokaz, (v) => ustaw(v));
      break;
    }
    case 'galka': {
      const v0 = spec ? spec.poz ?? 0 : lok.poz;
      const wsk = h('div.isd-galka-wsk');
      el.append(wsk);
      const pokaz = (v) => { wsk.style.transform = `rotate(${-135 + 270 * v}deg)`; };
      pokaz(v0);
      const ustaw = zywyUstaw(spec && { ustawPoz: spec.ustawPoz }, () => ({ ustawPoz: akt()?.ustawPoz }), lok, odswiez);
      if (ustaw) przeciagnij(el, isd, (ev, e0) => klamra(v0 + (e0.clientY - ev.clientY) / 160), pokaz, (v) => ustaw(v));
      break;
    }
    case 'lampa': case 'klawisz': {
      el.classList.toggle('wl', wl);
      const napis = spec?.napis ?? e.napis ?? NAPISY[p.id]?.[e.kod];
      if (e.r === 'klawisz' && napis) {
        el.append(h('span.isd-napis', { style: `font-size:${Math.max(7, Math.min(b.h * 0.26, (b.w / Math.max(...napis.split('\n').map((x) => x.length))) * 1.5))}px` }, napis));
      }
      if (wl) el.style.setProperty('--kolor', kolor);
      if (klik) { el.classList.add('klikalny'); el.addEventListener('click', (ev) => { ev.stopPropagation(); klik(ev); }); }
      break;
    }
    case 'przelacznik': {
      el.classList.toggle('wl', wl);
      el.append(h('div.isd-dzwignia'));
      if (klik) { el.classList.add('klikalny'); el.addEventListener('click', (ev) => { ev.stopPropagation(); klik(ev); }); }
      break;
    }
    // Osłonięte: pierwsze dotknięcie odbezpiecza (podnosi klapkę) i niczego nie naciska; dopiero przy otwartej klapce
    // dotknięcie przełącznika działa. Klapka zostaje otwarta, aż ktoś ją zamknie (dotknięcie uniesionej klapki).
    case 'oslona': case 'przelacznikZ': case 'czerwony': {
      const oslonieta = e.r !== 'czerwony';
      const otwarta = !oslonieta || !!lok.otwarta;
      el.classList.toggle('otwarta', otwarta);
      el.classList.toggle('wl', wl);
      el.classList.add('klikalny');
      let pudlo = el;
      if ((p.tloUrl || p.wzor) && e.r === 'oslona') {
        // przycisk z wzoru: żółta rama, czerwona klapka, podświetlany przełącznik (kolor ze stanu)
        const sw = KLAPKA.swiatlo, szer = Math.min(b.w, b.h / KLAPKA.prop), wys = szer * KLAPKA.prop;
        pudlo = h('div.isd-klapka', { style: `width:${szer}px;height:${wys}px` },
          h('div.isd-klapka-swiatlo', { style: `left:${sw.l}%;top:${sw.t}%;width:${sw.w}%;height:${sw.h}%;${wl ? `--kolor:${kolor}` : ''}` }),
          h('img', { src: otwarta ? KLAPKA.otwarta : KLAPKA.zamknieta, alt: '', draggable: false, decoding: 'sync' }));
        el.classList.add('z-wzoru');
        el.append(pudlo);
      } else {
        if (e.r === 'przelacznikZ') el.append(h('div.isd-dzwignia'));
        else el.append(h('div.isd-czerwony-przycisk'));
        if (oslonieta) el.append(h('div.isd-pokrywa'));
      }
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (oslonieta && !lok.otwarta) {
          lok.otwarta = true;
          info(`${e.kod} · odbezpieczone — dotknij przełącznika, żeby nacisnąć`);
          return odswiez();
        }
        if (oslonieta) {
          const r = pudlo.getBoundingClientRect();
          if (ev.clientY < r.top + r.height * (pudlo === el ? 0.25 : KLAPKA.zawias)) {
            lok.otwarta = false;
            info(`${e.kod} · zabezpieczone`);
            return odswiez();
          }
        }
        el.classList.remove('wcisk'); void el.offsetWidth; el.classList.add('wcisk');
        if (klik) klik(ev); else { lok.wl = !lok.wl; odswiez(); }
      });
      break;
    }
  }
  return el;
}

// ------------------------------------------------------------------------------------------- scena
function style() {
  if (document.getElementById('isd-style')) return;
  document.head.append(h('style', { id: 'isd-style' }, `
.isd-scena { position: relative; width: 100%; height: var(--pulpit-h, 70vh); overflow: hidden; user-select: none; -webkit-user-select: none;
  touch-action: none; cursor: grab; border-radius: 8px;
  background: radial-gradient(ellipse at 50% 20%, #0c1a2c 0, #04070d 60%, #020305 100%); }
.isd-scena.ciagnie { cursor: grabbing; }
.isd-swiat { position: absolute; left: 0; top: 0; will-change: transform; }
.isd-sciana { position: absolute; left: 0; bottom: 0; background-repeat: repeat-x; background-position: center bottom; pointer-events: none; }
.isd-miejsce { position: absolute; top: 0; filter: drop-shadow(0 10px 30px rgba(0,0,0,.7)); }
.isd-pulpit { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
.isd-obudowa { position: absolute; left: 0; top: 0; pointer-events: none; user-select: none; }
/* Mruganie: ekrany pulpitu zmieniają się do 20×/s. Tło 4K we własnej warstwie, a każdy element zamknięty (contain) —
   zmiana ekranu przemalowuje tylko jego prostokąt, nie cały obraz pulpitu; pulpit z tłem bez filtra cienia (cień
   rozmyty 30 px liczony od nowa przy każdej zmianie w środku — na pełnym ekranie migotało). */
img.isd-obudowa { will-change: transform; }
.isd-scena.z-tlem .isd-miejsce { filter: none; }
.isd-scena.z-tlem { cursor: default; background: #1e1c1b; }   /* kolor brzegów grafik pulpitów: ekran o innych proporcjach niż grafika */
.isd-napis { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; white-space: pre-line; pointer-events: none;
  font-family: var(--czcionka); font-weight: 700; letter-spacing: .05em; line-height: 1.1; color: #b9ffd0; text-shadow: 0 0 4px #000; }
.isd-klawisz.wl .isd-napis { color: #04140b; text-shadow: none; }
.pulpit-oprawa .isd-pelny { display: none; }   /* w grze pełny ekran daje oprawa pulpitu (dok) */
/* pełny ekran oprawy: scena od krawędzi do krawędzi (bez marginesów oprawy) — obraz jak cover, nadmiar odpada z góry
   i z dołu albo z boków, proporcje bez zmian */
html.pulpit-pelny-ekran .pulpit-oprawa:has(> .isd-scena) { padding: 0; }
html.pulpit-pelny-ekran .pulpit-oprawa > .isd-scena { width: 100%; height: 100%; border-radius: 0; }
.isd-pelny { position: absolute; right: 10px; top: 8px; z-index: 5; width: 34px; height: 30px; border: 1px solid rgba(77,226,201,.45);
  border-radius: 6px; background: rgba(5,8,10,.72); color: #4de2c9; cursor: pointer; font-size: 18px; line-height: 1; }
.isd-scena:fullscreen { --pulpit-h: 100vh; height: 100vh; border-radius: 0; }
.isd-el { position: absolute; box-sizing: border-box; overflow: hidden; background: ${CIEMNY}; contain: layout paint; }
.isd-el.klikalny { cursor: pointer; }
.isd-ekran { background: ${EKRAN_TLO}; }
.isd-ekran-tresc { position: absolute; inset: 14px; overflow: hidden; container-type: inline-size; border-radius: 12px; }
.isd-ekran-tresc > canvas { width: 100%; height: 100%; object-fit: contain; }
/* jedna wielkość pisma na wszystkich ekranach (--f z elementu ekranu) */
.isd-ekran-tresc :is(div, span, p, b, i, small, td, th, li, button, label) { font-size: var(--f) !important; }
.isd-tekst-ekranu { font-family: var(--czcionka); color: #9fe8c8; font-size: 17px; line-height: 1.3; padding: 10px; }
.isd-tekst-ekranu.przygaszony { color: ${ZIELONY}88; text-align: center; display: grid; place-content: center; height: 100%; box-sizing: border-box; }
.isd-klawiatura { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; height: 100%; padding: 4px; box-sizing: border-box;
  grid-template-rows: 46px 18px 1fr 1fr; font-family: var(--czcionka); }
.isd-klawisz-ekranu { border: 1px solid #2a6a48; border-radius: 6px; background: #0b2418; color: #9fe8c8; font: 600 11px/1.15 var(--czcionka);
  letter-spacing: .04em; cursor: pointer; padding: 2px; }
.isd-klawisz-ekranu:active { transform: translateY(1px); filter: brightness(1.4); }
.isd-klawisz-ekranu.wl { background: #1e7a4a; color: #fff; box-shadow: 0 0 10px ${ZIELONY}66; }
.isd-klawisz-ekranu.duzy { grid-column: 1 / -1; font-size: 15px; letter-spacing: .1em; }
.isd-klawisz-ekranu:disabled { opacity: .35; cursor: default; }
.isd-klawiatura-stan { grid-column: 1 / -1; font-size: 10px; color: #ffb347; letter-spacing: .06em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.isd-klawiatura-stan.zgodne { color: ${ZIELONY}; }
.isd-suwak, .isd-fader { background: #151b1f; cursor: ns-resize; }
.isd-tor { position: absolute; left: 50%; top: 22px; bottom: 22px; width: 14px; transform: translateX(-50%); background: #0a2414; }
.isd-fader .isd-tor { top: 14px; bottom: 14px; width: 6px; background: #05080a; }
.isd-tor-wyp { position: absolute; left: 50%; width: 14px; transform: translateX(-50%); background: ${ZIELONY}; box-shadow: 0 0 10px ${ZIELONY}88; }
.isd-fader .isd-tor-wyp { width: 4px; background: #ffb347; box-shadow: none; }
.isd-uchwyt { position: absolute; left: 2px; right: 2px; height: 24px; transform: translateY(-50%); border-radius: 3px;
  background: linear-gradient(180deg, #8a959d, #4c565d); border: 1px solid #0b1013; box-shadow: 0 2px 5px rgba(0,0,0,.7); }
.isd-galka { background: radial-gradient(circle at 40% 35%, #3a454c, #1c2328 70%); cursor: ns-resize; border-radius: 50% !important; }
.isd-galka-wsk { position: absolute; left: 50%; top: 4px; bottom: 50%; width: 3px; margin-left: -1.5px; background: #cfd8dc; transform-origin: 50% 100%; }
.isd-lampa { border-radius: 50% !important; background: radial-gradient(circle at 40% 35%, #1d4a2c, #0a1f12); transition: background .15s, box-shadow .15s; }
.isd-lampa.wl { background: radial-gradient(circle at 40% 35%, #fff 0, var(--kolor, ${ZIELONY}) 45%, var(--kolor, ${ZIELONY}) 100%);
  box-shadow: 0 0 10px var(--kolor, ${ZIELONY}), inset 0 0 6px rgba(0,0,0,.4); }
.isd-klawisz { background: linear-gradient(180deg, #1d4a2c, #0d2416); transition: transform .06s, background .15s; }
.isd-klawisz.wl { background: linear-gradient(180deg, #b9ffd0, var(--kolor, ${ZIELONY})); box-shadow: 0 0 12px var(--kolor, ${ZIELONY}); }
.isd-el.klikalny:active { transform: translateY(2px) scale(.95); filter: brightness(1.4); }
.isd-przelacznik, .isd-przelacznikZ { background: #0d1316; }
.isd-dzwignia { position: absolute; left: 6px; right: 6px; height: 32px; bottom: 6px; background: #1d4a2c; border-radius: 2px; transition: bottom .12s, background .12s; }
.isd-el.wl .isd-dzwignia { bottom: calc(100% - 38px); background: ${ZIELONY}; box-shadow: 0 0 8px ${ZIELONY}; }
.isd-przelacznikZ { background: repeating-linear-gradient(45deg, #c9a227 0 10px, #1a1a1a 10px 20px); }
.isd-przelacznikZ .isd-dzwignia { left: 18px; right: 18px; height: 50px; bottom: 30px; }
.isd-przelacznikZ.wl .isd-dzwignia { bottom: calc(100% - 92px); }
.isd-oslona { background: #1c2328; }
.isd-suwak.z-wzoru, .isd-fader.z-wzoru { background: #14191d; box-shadow: inset 0 2px 6px #000c, inset 0 -1px 0 #ffffff14; }
.isd-wz-kanal { position: absolute; left: 50%; transform: translateX(-50%); background: #0a2414; border-radius: 2px; box-shadow: inset 0 0 4px #000; }
.isd-wz-swiatlo { position: absolute; left: 50%; transform: translateX(-50%); background: linear-gradient(90deg, #2bd45f, #7dff9f 45%, #2bd45f);
  box-shadow: 0 0 8px ${ZIELONY}aa; border-radius: 1px; }
.isd-wz-uchwyt { position: absolute; left: 50%; pointer-events: none; filter: drop-shadow(0 2px 2px #000a); }
.isd-fader.z-wzoru { background: #1f2529; }
.isd-wz-szczelina { position: absolute; left: 50%; width: 22%; transform: translateX(-50%); background: #05080a; border-radius: 3px; box-shadow: inset 0 1px 3px #000; }
.isd-wz-podzialka { position: absolute; left: 4%; right: 4%; pointer-events: none; opacity: .55;
  background: repeating-linear-gradient(180deg, #c9d2d6 0 1px, transparent 1px 6.25%) left / 18% 100% no-repeat,
              repeating-linear-gradient(180deg, #c9d2d6 0 1px, transparent 1px 6.25%) right / 18% 100% no-repeat; }
.isd-oslona.z-wzoru { background: #1f2529; display: grid; place-items: center; }
.isd-klapka { position: relative; }
.isd-klapka img { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.isd-klapka-swiatlo { position: absolute; background: #0f2a1a; }
.isd-oslona.wl .isd-klapka-swiatlo { background: var(--kolor, ${ZIELONY}); box-shadow: 0 0 8px var(--kolor, ${ZIELONY}); }
.isd-oslona.z-wzoru.wcisk .isd-klapka { animation: isd-klapka-wcisk .25s ease-out; }
@keyframes isd-klapka-wcisk { 0% { transform: scale(.94); filter: brightness(1.5); } 100% { transform: none; filter: none; } }
.isd-oslona::before { content: ''; position: absolute; left: 50%; top: 4px; width: 20px; height: 20px; margin-left: -10px; border-radius: 50%;
  background: #5a1512; }
.isd-oslona.wl::before { background: #ff3b30; box-shadow: 0 0 10px #ff3b30; }
.isd-czerwony-przycisk { position: absolute; left: 50%; top: 50%; width: 38px; height: 38px; margin: -19px 0 0 -19px; border-radius: 50%;
  background: radial-gradient(circle at 40% 35%, #ff8a80, #e53935 45%, #8e1c1a); box-shadow: 0 3px 6px rgba(0,0,0,.6); }
.isd-oslona .isd-czerwony-przycisk { top: 62%; }
.isd-czerwony { background: #1c2328; }
.isd-czerwony.wl .isd-czerwony-przycisk { box-shadow: 0 0 14px #ff3b30; }
.isd-pokrywa { position: absolute; left: 0; right: 0; bottom: 0; top: 30px; transform-origin: 50% 0; transition: transform .25s ease-out;
  background: linear-gradient(180deg, rgba(220,60,50,.55), rgba(140,30,25,.75)); border: 2px solid #d32f2f; box-sizing: border-box; border-radius: 4px; }
.isd-przelacznikZ .isd-pokrywa { top: 0; background: linear-gradient(180deg, rgba(211,47,47,.7), rgba(120,20,20,.8)); }
.isd-el.otwarta .isd-pokrywa { transform: perspective(200px) rotateX(75deg); }
/* pulpit w trzech warstwach: obudowa (obraz bez otworów) pod osprzętem, osprzęt ze sprite'ów, treść z kodu */
.isd-scena.warstwy { background: #000; }
.isd-pulpit.warstwy > .isd-obudowa { z-index: 0; }
.isd-tlo-tel { background-size: cover; background-position: center; }
/* strzałki obchodu zawsze w tym samym miejscu (każdy pulpit, poziomy i telefon): na dole po bokach, małe */
.isd-scena .isd-strzalka { top: auto; bottom: 0; transform: none; flex-direction: row; width: auto; padding: 4px 10px; gap: 6px; }
.isd-scena .isd-strzalka b { font-size: 20px; }
.isd-pulpit.warstwy > .isd-el { z-index: 1; background: transparent; }
.isd-el.wa { overflow: visible; contain: layout; }
.isd-wa-sprite { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.isd-el.wa > .isd-wa-sprite:first-child { filter: drop-shadow(0 3px 4px #000b); }
.isd-lampa.wa > .isd-wa-sprite { filter: brightness(.42) saturate(.6) drop-shadow(0 3px 4px #000b) drop-shadow(0 0 0 transparent); transition: filter 1.1s cubic-bezier(.2,.7,.3,1); }
.isd-lampa.wa.wl > .isd-wa-sprite { transition-duration: .3s; }
.isd-lampa.wa.wl > .isd-wa-sprite { filter: brightness(1.25) saturate(1.2) drop-shadow(0 0 14px var(--kolor)) drop-shadow(0 0 5px var(--kolor)); }
.isd-lampa.wa, .isd-lampa.wa.wl { background: transparent; box-shadow: none; }
.isd-czerwony.wa { background: transparent; border-radius: 50%; }
.isd-czerwony.wa > .isd-wa-sprite { filter: brightness(.8) drop-shadow(0 4px 5px #000b); transition: filter .8s ease-out; }
.isd-czerwony.wa.wl > .isd-wa-sprite { filter: brightness(1.2) drop-shadow(0 0 14px var(--kolor)); }
.isd-klawisz.wa, .isd-klawisz.wa.wl { background: transparent; box-shadow: none; }
.isd-klawisz.wa > .isd-wa-sprite { filter: brightness(.7) drop-shadow(0 3px 4px #000b); transition: filter .8s ease-out; }
.isd-klawisz.wa.wl > .isd-wa-sprite { transition-duration: .25s; }
.isd-klawisz.wa.wl > .isd-wa-sprite { filter: brightness(1.05) drop-shadow(0 0 12px var(--kolor)); }
.isd-wa-swiatlo { position: absolute; inset: 0; pointer-events: none; background: var(--kolor); mix-blend-mode: multiply;
  -webkit-mask-size: 100% 100%; mask-size: 100% 100%; }
.isd-klawisz.wa .isd-napis { color: #1b2226; text-shadow: 0 1px 0 #fff6; }
.isd-klawisz.wa.wl .isd-napis { color: #08130c; text-shadow: 0 0 6px #fff8; }
.isd-klawisz.wa .isd-napis { padding: 7%; }
.isd-klawisz.wa.b-granat .isd-napis, .isd-klawisz.wa.b-czerwony .isd-napis, .isd-klawisz.wa.b-zielony .isd-napis { color: #eef4f8; text-shadow: 0 1px 2px #000a; }
.isd-przelacznik.wa { background: transparent; }
.isd-suwak.wa, .isd-fader.wa { background: transparent; }
/* płytka szczeliny (jasne aluminium 168) przyciemniona do płyty obudowy (~116 118 128): mniej się odróżnia */
.isd-suwak.wa > .isd-wa-sprite:first-child, .isd-fader.wa > .isd-wa-sprite:first-child {
  filter: brightness(.7) sepia(.15) hue-rotate(185deg) saturate(1.1) drop-shadow(0 2px 3px #0009); }
.isd-wa-kanal { position: absolute; left: 50%; width: 22%; transform: translateX(-50%); border-radius: 3px; pointer-events: none;
  background: linear-gradient(90deg, #2bd45f, #9dffb8 45%, #2bd45f); box-shadow: 0 0 10px ${ZIELONY}aa; }
.isd-wa-galka { pointer-events: none; filter: drop-shadow(0 4px 4px #000c); }
.isd-pulpit.warstwy .isd-ekran { background: transparent; overflow: visible; }
.isd-wa-szyba { position: absolute; background: ${EKRAN_TLO}; box-shadow: inset 0 0 30px #000; }
.isd-wa-ramka { position: absolute; inset: 0; border-style: solid; box-sizing: border-box; pointer-events: none;
  filter: drop-shadow(0 4px 6px #000a); }
.isd-pulpit.warstwy .isd-oslona.z-wzoru { background: transparent; }
.isd-tytul { position: absolute; left: 12px; top: 10px; z-index: 3; pointer-events: none; font-family: var(--czcionka); font-size: 12px;
  letter-spacing: .16em; color: #4de2c9; text-shadow: 0 1px 3px #000; text-transform: uppercase; }
.isd-info { position: absolute; left: 50%; bottom: 10px; transform: translateX(-50%); z-index: 3; max-width: min(760px, 86%); pointer-events: none;
  padding: 6px 12px; border: 1px solid rgba(77,226,201,.4); border-radius: 6px; background: rgba(5,8,10,.85); color: #cfe;
  font-family: var(--czcionka); font-size: 12px; line-height: 1.35; text-align: center; }
.isd-info:empty { display: none; }
.isd-alarm { position: absolute; left: 50%; top: 8px; transform: translateX(-50%); z-index: 4; display: flex; align-items: center; gap: 4px; padding: 3px 4px 3px 9px;
  border: 1px solid rgba(77,226,201,.4); border-radius: 6px; background: rgba(5,8,10,.82); color: #4de2c9; font-family: var(--czcionka); font-size: 11px; letter-spacing: .1em; }
.isd-alarm[hidden] { display: none; }
.isd-blokada { position: absolute; left: 50%; top: 46px; transform: translateX(-50%); z-index: 4; max-width: 86%; padding: 4px 10px; border: 1px solid #ff9a50; border-radius: 6px;
  background: rgba(60,26,4,.92); color: #ffd9b0; font-family: var(--czcionka); font-size: 12px; text-align: center; pointer-events: none; }
.isd-blokada[hidden] { display: none; }
.isd-alarm button { min-height: 24px; padding: 2px 8px; border: 1px solid #35505a; border-radius: 4px; background: #101a20; color: #8fa7b0; font: inherit; cursor: pointer; }
.isd-alarm button:disabled { cursor: default; }
.isd-alarm button.wl { border-color: #4de2c9; background: #12352f; color: #d8fff5; }
.isd-alarm button.wl.zolty { border-color: #ffd23a; background: #5a4300; color: #ffe9a0; }
.isd-alarm button.wl.czerwony { border-color: #ff5a48; background: #6a120c; color: #ffd9d4; }
.isd-scena.alarm-zolty::after, .isd-scena.alarm-czerwony::after { content: ''; position: absolute; inset: 0; z-index: 2; pointer-events: none; box-shadow: inset 0 0 46px 4px rgba(255,196,40,.42); }
.isd-scena.alarm-czerwony::after { box-shadow: inset 0 0 56px 8px rgba(255,44,28,.55); animation: isd-alarm 1.6s ease-in-out infinite; }
@keyframes isd-alarm { 50% { opacity: .35; } }
@media (prefers-reduced-motion: reduce) { .isd-scena.alarm-czerwony::after { animation: none; } }
@media (max-width: 760px) { .isd-alarm { top: 30px; left: 10px; transform: none; } .isd-blokada { top: 70px; } }
.isd-strzalka { position: absolute; top: 50%; z-index: 4; transform: translateY(-50%); display: flex; flex-direction: column; align-items: center; gap: 4px;
  width: 40px; padding: 14px 0; border: 1px solid rgba(77,226,201,.45); background: rgba(5,8,10,.72); color: #4de2c9; cursor: pointer;
  opacity: .8; transition: opacity .15s, background .15s; font-family: var(--czcionka); }
.isd-strzalka:hover { opacity: 1; background: rgba(77,226,201,.18); }
.isd-strzalka b { font-size: 30px; line-height: 1; }
.isd-strzalka span { font-size: 10px; letter-spacing: .08em; }
.isd-strzalka.lewa { left: 0; border-left: 0; border-radius: 0 10px 10px 0; }
.isd-strzalka.prawa { right: 0; border-right: 0; border-radius: 10px 0 0 10px; }
`));
}

// Scena jednego pulpitu. Element sceny jest trwały (st.isd), więc przesunięcie widoku i przeciągany suwak przeżywają
// odświeżenie stanu; przy każdym wywołaniu przerysowuje się tylko pulpit.
// opcje: { id, s, st, akcje, zmien(kierunek) | null }
export function scenaISD({ id, s, st, akcje, zmien = null }) {
  style();
  const p = pulpitSceny(id);
  const isd = (st.isd ||= { lok: new Map(), pan: {}, chwyt: false, scena: null });
  if (!isd.scena) isd.scena = budujScene(isd);
  const sc = isd.scena;
  sc.ustaw(p, s, st, akcje, zmien);
  return sc.el;
}

// Ekrany z lampkami zostają na ekranie na stałe: nowy odczyt podaje płótnu nowe dane, a ono samo gasi i zapala lampki
// (konsole.js siatkaLampek). Po przejściu na inny pulpit i z powrotem zmiana też jest widoczna — do ZNA_EKRAN_MS.
const ZNA_EKRAN_MS = 60000;
function zachowajPlotna(isd, klucz, n) {
  if (n.dataset.kod == null) return;
  const pam = (isd.plotna ||= new Map()), t = performance.now();
  n.querySelectorAll('canvas').forEach((nc, i) => {
    if (!nc.zyly) return;
    const kl = `${klucz}|${i}`, w = pam.get(kl), c = w?.c;
    if (!c || c === nc || c.width !== nc.width || c.height !== nc.height) { pam.set(kl, { c: nc, t }); return; }
    c.ustawZyly(nc.zyly, t - w.t < ZNA_EKRAN_MS);
    nc.porzucony = true;
    w.t = t;
    nc.replaceWith(c);
    c.wznow();
  });
}
// Element bez zmian zostaje: jego płótna dostają tylko nowe dane.
function zachowajNaMiejscu(isd, klucz, o, cs) {
  o.querySelectorAll('canvas').forEach((c, i) => {
    const nc = cs[i];
    if (!nc?.zyly || !c.ustawZyly) return;
    nc.porzucony = true;
    c.ustawZyly(nc.zyly);
    (isd.plotna ||= new Map()).set(`${klucz}|${i}`, { c, t: performance.now() });
  });
}
const jestPlynnie = !spokojnie;
// Ekran pulpitu: wymienia się tylko treść. Ramka (obraz 9-slice) i szyba zostają w DOM — ekran z ruchem (kompas, radar)
// wymieniany w całości 17 razy na sekundę kazał przeglądarce za każdym razem rysować ramkę od nowa i potrafił mignąć.
function podmienTresc(o, n) {
  if (!o.classList.contains('isd-ekran') || o.className !== n.className || o.style.cssText !== n.style.cssText) return false;
  const a = o.querySelector(':scope > .isd-ekran-tresc'), b = n.querySelector(':scope > .isd-ekran-tresc');
  if (!a || !b || o.children.length !== n.children.length) return false;
  a.replaceWith(b);
  o.title = n.title;
  o.odcisk = n.odcisk;
  return true;
}
// Wymiana elementu na nowy wygląd: lampka i klawisz rozjaśniają się albo gasną, uchwyt suwaka dojeżdża na miejsce.
function podmienPlynnie(o, n) {
  o.replaceWith(n);
  if (!jestPlynnie || o.dataset.kod !== n.dataset.kod) return;
  const byl = o.classList.contains('wl'), jest = n.classList.contains('wl');
  if (byl !== jest) {
    if (!n.style.getPropertyValue('--kolor')) n.style.setProperty('--kolor', o.style.getPropertyValue('--kolor'));
    n.classList.toggle('wl', byl); void n.offsetWidth; n.classList.toggle('wl', jest);
    const sw = (jest ? n : o).querySelector(':scope > .isd-wa-swiatlo');   // barwa nałożona na biały klawisz
    if (sw) {
      if (!jest) n.insertBefore(sw, n.children[1] || null);
      const a = sw.animate([{ opacity: jest ? 0 : 1 }, { opacity: jest ? 1 : 0 }], { duration: jest ? 250 : 800, easing: 'ease-out' });
      if (!jest) a.onfinish = a.oncancel = () => sw.remove();
    }
  }
  const CZESCI = '.isd-wa-galka, .isd-wz-uchwyt, .isd-uchwyt, .isd-wa-kanal, .isd-wz-swiatlo, .isd-tor-wyp';
  const stare = o.querySelectorAll(CZESCI);
  n.querySelectorAll(CZESCI).forEach((c, i) => {
    const s = stare[i], z = parseFloat(s?.style.top), na = parseFloat(c.style.top);
    if (!(Math.abs(z - na) > 6)) return;   // drobne ruchy (lot z mapy co klatkę) i tak są płynne
    const h0 = s.style.height, h1 = c.style.height;
    c.animate([{ top: `${z}px`, ...(h0 && h1 ? { height: h0 } : {}) }, { top: `${na}px`, ...(h0 && h1 ? { height: h1 } : {}) }], { duration: 450, easing: 'ease-in-out' });
  });
}

function budujScene(isd) {
  wczytajOsprzet();
  const el = h('div.isd-scena');
  const swiat = h('div.isd-swiat');
  const sciana = h('div.isd-sciana', { style: `background-image:url("${SCIANA}")` });
  const miejsce = h('div.isd-miejsce');
  const tytul = h('div.isd-tytul');
  const info = h('div.isd-info');
  const lewa = h('button.isd-strzalka.lewa', { type: 'button', title: 'Poprzedni pulpit' });
  const prawa = h('button.isd-strzalka.prawa', { type: 'button', title: 'Następny pulpit' });
  const pelny = h('button.isd-pelny', { type: 'button', title: 'Pełny ekran' }, '⛶');
  pelny.addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen?.())?.catch?.(() => {}));
  swiat.append(sciana, miejsce);
  // Alarm okrętu — na każdym pulpicie: żółty włącza reaktory P1–P3 na pół mocy, czerwony na pełną, odwołanie je gasi.
  // Ogłasza kapitan albo MG (inni widzą stan; P6 ma własne klawisze alarmu).
  const alarmy = [[0, 'BRAK', 'brak'], [0.5, 'ŻÓŁTY', 'zolty'], [1, 'CZERWONY', 'czerwony']].map(([v, napis, kl]) => {
    const b = h(`button.${kl}`, { type: 'button', title: ['Bez alarmu: reaktory P1–P3 stoją', 'Żółty alarm: reaktory P1–P3 na połowie mocy', 'Czerwony alarm: reaktory P1–P3 na pełnej mocy'][v * 2] }, napis);
    b.addEventListener('click', () => { if (dane) nastawyKonsoli(wlasna(dane.s), dane.st, dane.akcje, 'Reaktory').ustaw('alarm', v); });
    return { v, kl, b };
  });
  const alarm = h('div.isd-alarm', { role: 'group', 'aria-label': 'Alarm okrętu', hidden: true }, h('span', 'ALARM'), ...alarmy.map((a) => a.b));
  // Blokada silników przy planecie (serwer: lot_reczny_blokada_planety): napis na pulpitach silników, napędu i nawigacji.
  const blokada = h('div.isd-blokada', { role: 'status', hidden: true });
  function pokazBlokade({ s }, id) {
    const p = ['L3', 'L4', 'L6', 'P3'].includes(id) && s?.jednostki?.length ? wlasna(s)?.lot?.blokada_planety : null;
    const lot = ['L3', 'L4', 'P3'].includes(id) && s?.jednostki?.length ? wlasna(s) : null, n = lot?.nastawy || {};
    const stoi = lot?.lot?.stoi && Math.max(n.sil_max_l || 0, n.sil_srodek || 0, n.sil_max_p || 0) > 0.005 ? lot.lot.stoi : '';
    const tekst = !p ? stoi : `BLOKADA SILNIKÓW · za blisko planety ${p} — odwróć dziób od planety, żeby opuścić bliską orbitę`;
    if (blokada.textContent !== tekst) { blokada.textContent = tekst; blokada.hidden = !tekst; }
  }
  let alarmByl = '';
  function pokazAlarm({ s, st, akcje }) {
    const j = s?.jednostki?.length ? wlasna(s) : null, jest = !!j?.nastawy && 'alarm' in j.nastawy, wolno = jest && s.stanowiska?.pelny !== false && !j.ai;
    const v = jest ? nastawyKonsoli(j, st, akcje, 'Reaktory').N('alarm') : 0, stan = `${jest}|${wolno}|${v}`;
    if (stan === alarmByl) return;   // wołane co klatkę
    alarmByl = stan;
    alarm.hidden = !jest;
    for (const a of alarmy) { a.b.disabled = !wolno; a.b.classList.toggle('wl', a.v === v); a.b.setAttribute('aria-pressed', String(a.v === v)); if (a.v) el.classList.toggle(`alarm-${a.kl}`, jest && a.v === v); }
  }
  // Meldunki między stanowiskami (na próbę) — przełącznik obok pełnego ekranu.
  const mel = meldunki();
  el.append(swiat, tytul, info, lewa, prawa, pelny, alarm, blokada, mel.lista, mel.przycisk, ...zapasMasek());
  let p = null, k = 1, zmien = null, dane = null, zegarInfo = null;
  const pan = () => (isd.pan[p.id] ||= { x: null, y: 0 });   // w jednostkach płyty

  let ulozono = '';
  function uloz() {
    if (!p) return;
    const vw = el.clientWidth, vh = el.clientHeight;
    if (!vw || !vh) return;
    // układ tylko przy zmianie pulpitu albo rozmiaru (wołane co klatkę — bez zbędnych zapisów stylu)
    const klucz = `${p.id}|${p.W}x${p.H}|${vw}|${vh}|${miejsce.firstChild === plyta}`;
    if (klucz === ulozono) return;
    ulozono = klucz;
    el.classList.toggle('z-tlem', !!p.tloUrl || !!p.prowizorka);
    el.classList.toggle('warstwy', !!p.warstwy);
    el.classList.toggle('telefon', !!p.telefon);
    sciana.hidden = !!p.tloUrl || !!p.prowizorka;
    if (p.prowizorka && p.W < p.H) {
      // prowizorka pionowa (dok): wyznacznikiem jest wysokość — cały pulpit na wysokość ekranu, wyśrodkowany
      k = Math.min(vh / p.H, vw / p.W);
      const pw = p.W * k, ph = p.H * k;
      swiat.style.width = `${vw}px`;
      swiat.style.height = `${vh}px`;
      sciana.style.width = `${vw}px`;
      sciana.style.height = `${ph * SCIANA_WYS}px`;
      sciana.style.backgroundSize = `auto ${ph * SCIANA_WYS}px`;
      miejsce.style.left = `${(vw - pw) / 2}px`;
      miejsce.style.top = `${(vh - ph) / 2}px`;
      miejsce.style.width = `${pw}px`;
      miejsce.style.height = `${ph}px`;
      const pl = miejsce.firstChild;
      if (pl) pl.style.transform = `scale(${k})`;
      swiat.style.transform = 'none';
      return;
    }
    miejsce.style.top = '0px';
    if (p.tloUrl && p.ramka) {
      // pulpit z grafiki: największe powiększenie, przy którym cała obudowa (ramka) jest na ekranie — górna i dolna
      // albo lewa i prawa krawędź obudowy dotyka krawędzi ekranu; obudowa wyśrodkowana, tło grafiki dookoła
      const r = p.ramka;
      k = Math.min(vw / r.w, vh / r.h);
      swiat.style.width = `${p.W * k}px`;
      swiat.style.height = `${p.H * k}px`;
      miejsce.style.left = '0px';
      miejsce.style.width = `${p.W * k}px`;
      miejsce.style.height = `${p.H * k}px`;
      const pl = miejsce.firstChild;
      if (pl) pl.style.transform = `scale(${k})`;
      swiat.style.transform = `translate(${vw / 2 - (r.x + r.w / 2) * k}px, ${vh / 2 - (r.y + r.h / 2) * k}px)`;
      return;
    }
    if (p.tloUrl || p.prowizorka) {
      // tło jak object-fit: cover — wypełnia ekran, środek obrazu na środku ekranu, brzegi poza ekranem odpadają
      k = Math.max(vw / p.W, vh / p.H);
      swiat.style.width = `${p.W * k}px`;
      swiat.style.height = `${p.H * k}px`;
      miejsce.style.left = '0px';
      miejsce.style.width = `${p.W * k}px`;
      miejsce.style.height = `${p.H * k}px`;
      const pl = miejsce.firstChild;
      if (pl) pl.style.transform = `scale(${k})`;
      swiat.style.transform = `translate(${-(p.W * k - vw) / 2}px, ${-(p.H * k - vh) / 2}px)`;
      return;
    }
    k = (2 * vh) / p.H;
    const pw = p.W * k, ph = p.H * k, sw = Math.max(vw, pw);
    swiat.style.width = `${sw}px`;
    swiat.style.height = `${ph}px`;
    sciana.style.width = `${sw}px`;
    sciana.style.height = `${ph * SCIANA_WYS}px`;
    sciana.style.backgroundSize = `auto ${ph * SCIANA_WYS}px`;
    miejsce.style.left = `${(sw - pw) / 2}px`;
    miejsce.style.width = `${pw}px`;
    miejsce.style.height = `${ph}px`;
    const pl = miejsce.firstChild;
    if (pl) pl.style.transform = `scale(${k})`;
    przesun(0, 0);
  }
  // Zwraca true, gdy widok się przesunął (wtedy kółko myszy nie przewija strony).
  function przesun(dx, dy) {
    if (p.tloUrl || p.prowizorka) return false;   // pulpit z tłem (i cały pulpit prowizoryczny) stoi w miejscu
    const v = pan();
    const vw = el.clientWidth, vh = el.clientHeight, sw = Math.max(vw, p.W * k), ph = p.H * k;
    let x = v.x == null ? (sw - vw) / 2 : v.x * k + dx, y = v.y * k + dy;
    x = Math.min(Math.max(0, sw - vw), Math.max(0, x));
    y = Math.min(Math.max(0, ph - vh), Math.max(0, y));
    const ruszyl = Math.abs(x / k - (v.x ?? x / k)) > 0.01 || Math.abs(y / k - v.y) > 0.01;
    v.x = x / k;
    v.y = y / k;
    swiat.style.transform = `translate(${-x}px, ${-y}px)`;
    return ruszyl;
  }
  const pokazInfo = (t) => {
    info.textContent = t;
    clearTimeout(zegarInfo);
    zegarInfo = setTimeout(() => { info.textContent = ''; }, 6000);
  };

  // Przesuwanie widoku: wciśnięta mysz / palec poza elementami, kółko myszy (z Shift — na boki).
  el.addEventListener('pointerdown', (ev0) => {
    // ekran bez przycisków też przesuwa widok; elementy do klikania i przeciągania — nie
    if (ev0.button > 0 || ev0.target.closest('.klikalny, .isd-suwak, .isd-fader, .isd-galka, .isd-strzalka, button, [role=button]')) return;
    let px = ev0.clientX, py = ev0.clientY;
    el.classList.add('ciagnie');
    const ruch = (ev) => { przesun(px - ev.clientX, py - ev.clientY); px = ev.clientX; py = ev.clientY; };
    const pusc = () => {
      el.classList.remove('ciagnie');
      window.removeEventListener('pointermove', ruch);
      window.removeEventListener('pointerup', pusc);
      window.removeEventListener('pointercancel', pusc);
    };
    window.addEventListener('pointermove', ruch);
    window.addEventListener('pointerup', pusc);
    window.addEventListener('pointercancel', pusc);
  });
  el.addEventListener('wheel', (ev) => {
    if (ev.defaultPrevented) return;   // ekran z własnym powiększaniem kółkiem
    // kółko przesuwa pulpit tylko, gdy jest dokąd; inaczej (pulpit z tłem, koniec zakresu) przewija stronę
    if (przesun(ev.shiftKey ? ev.deltaY : ev.deltaX, ev.shiftKey ? 0 : ev.deltaY)) ev.preventDefault();
  }, { passive: false });
  // Wciśnięty element pulpitu nie jest podmieniany przy przerysowaniu (napis zmieniany co klatkę gubiłby kliknięcie).
  el.addEventListener('pointerdown', (ev) => { isd.wcisniety = ev.target.closest?.('.isd-pulpit > [data-kod]') || null; }, true);
  const puszczony = () => setTimeout(() => { isd.wcisniety = null; }, 0);
  window.addEventListener('pointerup', puszczony, true);
  window.addEventListener('pointercancel', puszczony, true);
  lewa.addEventListener('click', () => zmien?.(-1));
  prawa.addEventListener('click', () => zmien?.(1));
  // Pulpity poziome (obudowa podwójna) są zawsze poziome — z obudową, na każdym ekranie. Pulpity pionowe (obudowa
  // pojedyncza — obrona w dokach) są zawsze pionowe, w układzie telefonowym (ukladTelefonu): bez ramy obudowy, duży
  // kwadratowy ekran i siatka kwadratów w proporcjach telefonu 9 : 19,5 — niezależnie od ekranu. Układ liczony przy
  // zmianie pulpitu i ekranu na dużym ekranie (pamięć — telUklady).
  let pZ = null;
  const telUklady = new Map();
  const ASPEKT_TEL = 19.5 / 9;
  function widok() {
    if (!pZ?.warstwy || pZ.obudowa !== 'pojedyncza') return pZ;
    const akt = isd.ekranTel?.[pZ.id] || '';
    // na pionowym ekranie (telefon) — jego proporcje, żeby układ wypełnił szerokość; inaczej 9 : 19,5
    const vw = el.clientWidth, vh = el.clientHeight;
    const aspekt = vw && vh > vw ? Math.floor((vh / vw) * 20) / 20 : ASPEKT_TEL, klucz = `${pZ.id}|${aspekt}|${akt}`;
    if (!telUklady.has(klucz)) telUklady.set(klucz, ukladTelefonu(pZ, aspekt, akt));
    return telUklady.get(klucz);
  }
  function przelicz() {
    const n = widok();
    if (n === p || !dane) return;
    p = n;
    rysuj();
    uloz();
  }
  const ro = new ResizeObserver(() => { if (!el.isConnected) return; przelicz(); uloz(); });
  ro.observe(el);

  // Płyta i obudowa (obraz tła) zostają między odświeżeniami stanu — wymieniane są tylko elementy, inaczej tło
  // ładowałoby się od nowa co odczyt i ekran mrugał.
  let plyta = null, obud = null, plytaDla = null;
  const obudowy = new Map();
  function rysuj() {
    if (isd.chwyt) return;   // przeciągany suwak — przerysowanie po puszczeniu (następny odczyt stanu)
    const { s, st, akcje } = dane;
    const spec = { ...specyfikacje(p, s, st, akcje) };
    // telefon: przełączniki ekranów (pseudo-elementy @kod) — świeci ten, który jest na dużym ekranie
    if (p.telefon) for (const e of p.elementy) if (e.ekranDla) spec[e.kod] = { wl: e.ekranDla === p.ekranTel, kolor: '#7dffa8', napis: e.napis,
      etykieta: e.ekranDla === p.ekranTel ? 'na dużym ekranie' : 'dotknij — na duży ekran',
      klik: () => { (isd.ekranTel ||= {})[pZ.id] = e.ekranDla; przelicz(); } };
    if (plytaDla !== p) {
      plyta = h(p.warstwy ? 'div.isd-pulpit.warstwy' : 'div.isd-pulpit');
      // obraz obudowy (4K) wspólny dla pulpitów — nowy przy każdej zmianie dekodował się i szedł do karty graficznej od nowa
      const klO = p.tloUrl && !p.telefon ? `${p.tloUrl}|${p.W}x${p.H}` : null;
      obud = (klO && obudowy.get(klO)) || obudowa(p);
      if (klO) obudowy.set(klO, obud);
      plytaDla = p;
    }
    const styl = `width:${p.W}px;height:${p.H}px;transform:scale(${k})`;
    if (plyta.dataset.styl !== styl) { plyta.style.cssText = styl; plyta.dataset.styl = styl; }   // cssText wraca znormalizowany — porównanie z zapisanym
    // Specyfikacje do obsługi (kliknięcia, suwaki) zawsze najnowsze; element, który wygląda tak samo, zostaje w DOM —
    // wymiana wszystkiego co klatkę mrugała obrazkami i gubiła animacje przycisków.
    isd.spec = new Map(p.elementy.map((e) => [`${p.id}|${e.kod}`, spec[e.kod] || null]));
    const nowe = p.elementy.map((e) => element(p, e, spec[e.kod] || null, isd, pokazInfo, rysuj));
    // Wygląd porównuje się z odciskiem z chwili narysowania, nie z żywym elementem: tłumacz dialektu (js/rdzen/dialekt.js)
    // i dobór pisma zmieniają elementy już wstawione, więc po angielsku każdy był „inny” i cały pulpit (ok. 800 elementów
    // i obrazków na sekundę) wymieniał się co klatkę — mrugał i zacinał.
    for (const n of nowe) n.odcisk = n.outerHTML;
    const stare = plyta.children, klP = (i) => `${p.id}|${p.elementy[i].kod}`;
    if (stare.length === nowe.length + 1 && stare[nowe.length] === obud) {
      nowe.forEach((n, i) => {
        const o = stare[i];
        if (o !== isd.wcisniety && (o.dataset.kod !== n.dataset.kod || o.odcisk !== n.odcisk)) { zachowajPlotna(isd, klP(i), n); if (!podmienTresc(o, n)) podmienPlynnie(o, n); return; }
        // odcisk nie obejmuje zawartości canvasa: element zostaje, ale jego canvasy dostają nowy obraz
        // (siatka żył — nowe dane do własnej animacji; inny canvas — przerysowanie)
        const cs = n.querySelectorAll('canvas');
        if (cs.length) zachowajNaMiejscu(isd, klP(i), o, cs);
        if (cs.length) o.querySelectorAll('canvas').forEach((c, k) => {
          const nc = cs[k];
          if (!nc) return;
          if (nc.zyly) return;   // już obsłużone (zachowajPlotna)
          if (c.width === nc.width && c.height === nc.height) { const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.drawImage(nc, 0, 0); }
          else c.replaceWith(nc);
        });
      });
    } else { nowe.forEach((n, i) => zachowajPlotna(isd, klP(i), n)); plyta.replaceChildren(...nowe, obud); }
    if (miejsce.firstChild !== plyta) miejsce.replaceChildren(plyta);
  }

  return {
    el,
    ustaw(nowy, s, st, akcje, zm) {
      const inny = nowy !== pZ;
      pZ = nowy;
      p = widok();
      zmien = zm;
      dane = { s, st, akcje };
      prowadzPole(s, st, akcje);
      pokazAlarm(dane);
      pokazBlokade(dane, nowy?.id);
      mel.krok(s?.jednostki?.length ? wlasna(s) : null);
      // Napisy i strzałki tylko przy zmianie pulpitu: podmiana zawartości przycisku co klatkę (50 ms) gubiła
      // kliknięcia (wciśnięty element znikał z DOM przed puszczeniem myszy).
      if (inny || !lewa.firstChild) {
        tytul.textContent = `${p.id} · ${p.nazwa}`;
        const kol = OBCHOD_PELNY, i = kol.indexOf(p.id);
        const sasiad = (d) => kol[(i + d + kol.length) % kol.length];
        lewa.replaceChildren(h('b', '‹'), h('span', sasiad(-1)));
        prawa.replaceChildren(h('b', '›'), h('span', sasiad(1)));
      }
      if (lewa.hidden !== !zm) lewa.hidden = prawa.hidden = !zm;
      if (inny) info.textContent = '';
      rysuj();
      // Układ od razu, w tym samym zadaniu co wstawienie pulpitu: odłożony do następnej klatki pokazywał przez jedną klatkę
      // nowy pulpit w skali i położeniu poprzedniego. Przed wstawieniem sceny na ekran układa ją ResizeObserver.
      uloz();
    },
  };
}
