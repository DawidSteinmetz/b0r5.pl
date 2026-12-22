// Meldunki między stanowiskami mostka (na próbę): małe wiadomości o tym, co robią inni, np. „Stanowisko osłon zwiększa
// częstotliwość prawego generatora (900 → 1800 Hz), potrzebuje więcej mocy”. Powstają z porównania kolejnych stanów okrętu,
// które i tak przychodzą na każdy pulpit — serwer i baza o nich nie wiedzą. Włącza je przycisk obok pełnego ekranu.

import { h } from '../rdzen/narzedzia.js';

const KLUCZ = 'hololink-mostek-meldunki';
const USTALONE_MS = 1200;   // tyle wartość musi stać, żeby przeciąganie suwaka dało jeden meldunek
const WIDAC_MS = 9000, NAJWIECEJ = 4, CO_MS = 250;

const proc = (v) => `${Math.round(v * 100)}%`;
// Suwaki: nastawa → [stanowisko, co (biernik)]. Meldunek: „{stanowisko} zwiększa / zmniejsza {co} (50% → 80%)”.
const SUWAKI = {
  rozdz_os: ['Reaktor główny', 'moc dla osłon'], rozdz_bron: ['Reaktor główny', 'moc dla broni'], rozdz_sil: ['Reaktor główny', 'moc dla silników'],
  wklad_paliwa: ['Reaktor główny', 'moc rdzenia'],
  uzbr_max: ['Reaktor uzbrojenia', 'moc'], moc_przedni: ['Reaktor osłon', 'moc'], moc_zapas: ['Reaktor silników', 'moc'],
  przydz_os: ['Reaktor osłon', 'moc oddawaną osłonom'],
  pokr_dziob: ['Stanowisko osłon', 'osłonę dziobu'], pokr_rufa_l: ['Stanowisko osłon', 'osłonę rufy z lewej'], pokr_rufa_p: ['Stanowisko osłon', 'osłonę rufy z prawej'], pokr_hangar: ['Stanowisko osłon', 'osłonę hangaru'],
  pokr_gora_l: ['Stanowisko osłon', 'osłonę górnej lewej burty'], pokr_gora_p: ['Stanowisko osłon', 'osłonę górnej prawej burty'],
  pokr_dol_l: ['Stanowisko osłon', 'osłonę dolnej lewej burty'], pokr_dol_p: ['Stanowisko osłon', 'osłonę dolnej prawej burty'],
  sil_max_l: ['Stanowisko silników', 'ciąg lewego silnika'], sil_srodek: ['Stanowisko silników', 'ciąg środkowego silnika'], sil_max_p: ['Stanowisko silników', 'ciąg prawego silnika'],
  przydz_tl: ['Kontrola ognia', 'moc turbolaserów'], tempo_l: ['Bateria lewa', 'tempo ognia'], tempo_p: ['Bateria prawa', 'tempo ognia'],
  przydz_jon: ['Działa jonowe', 'pobór mocy'], jon_moc: ['Działa jonowe', 'moc strzału'],
  radar_moc: ['Radar', 'moc nadajnika'], sens_nad: ['Sensory', 'moc nadajnika'],
};
// Przełączniki: nastawa → [tekst po włączeniu, tekst po wyłączeniu].
const PRZELACZNIKI = {
  blokada: ['Grawitacja: pole blokujące skoki włączone', 'Grawitacja: pole blokujące skoki wyłączone'],
  zaklocanie: ['Radar: zakłócanie włączone', 'Radar: zakłócanie wyłączone'],
  radar_aktywny: ['Radar pracuje aktywnie', 'Radar przechodzi na nasłuch'],
  sens_aktywny: ['Sensory pracują aktywnie', 'Sensory przechodzą na nasłuch'],
  hiper_zgoda: ['Kapitan zgadza się na skok', 'Zgoda na skok wygasła'],
  zrzut_glowny: ['Reaktor główny: awaryjny zrzut ciepła, połowa mocy', 'Reaktor główny: koniec zrzutu ciepła'],
  zrzut_uzbr: ['Reaktor uzbrojenia: awaryjny zrzut ciepła, brak mocy', 'Reaktor uzbrojenia: koniec zrzutu ciepła'],
  zrzut_przedni: ['Reaktor osłon: awaryjny zrzut ciepła, brak mocy', 'Reaktor osłon: koniec zrzutu ciepła'],
  zrzut_zapas: ['Reaktor silników: awaryjny zrzut ciepła, brak mocy', 'Reaktor silników: koniec zrzutu ciepła'],
};
// Zasilanie działu: pole zasil → [komu brakuje, komu wróciło].
const ZASILANIE = {
  os_hz: ['Stanowisko osłon', 'Osłony'], bron: ['Kontrola ognia', 'Broń'], sil: ['Stanowisko silników', 'Silniki'],
};
const BURTA = ['lewego', 'prawego'];

// Czy po przestrojeniu osłonom braknie mocy: pobór na 1 Hz × zadane Hz wobec mocy przydzielonej (25% rdzenia wystarcza zawsze).
function oslonomBraknie(j) {
  const g = j.generatory || [], z = j.zasil;
  if (!z) return false;
  if ((z.os_hz ?? 1) < 0.99) return true;
  const hz = g.reduce((a, x) => a + (x.hz_skuteczne ?? x.hz_osiagane ?? 0), 0);
  if (!(hz > 0) || !(j.pobor_oslon_proc > 0) || z.budzet_os == null) return false;
  return Math.min(25, (j.pobor_oslon_proc / hz) * g.reduce((a, x) => a + x.hz_zadane, 0)) > z.budzet_os + 0.01;
}

// Spłaszczony stan okrętu: klucz → wartość porównywana między odczytami.
function migawka(j) {
  const n = j.nastawy || {}, m = {};
  for (const k of [...Object.keys(SUWAKI), ...Object.keys(PRZELACZNIKI), 'alarm']) if (k in n) m[k] = +n[k];
  // lot z mapy: silnikami rusza komputer, nie załoga
  if (j.prognoza || j.autopilot) for (const k of ['sil_max_l', 'sil_srodek', 'sil_max_p']) delete m[k];
  (j.generatory || []).slice(0, 2).forEach((g, i) => { m['gen_' + i] = g.hz_zadane; });
  // zasilanie w trzech stopniach, żeby drobne wahania nie sypały meldunkami
  if (j.zasil) for (const k of Object.keys(ZASILANIE)) if (j.zasil[k] != null) m['zas_' + k] = j.zasil[k] <= 0.01 ? 0 : j.zasil[k] < 0.95 ? 1 : 2;
  m.autopilot = j.autopilot?.cel ?? '';
  m.kurs = j.autopilot || j.prognoza?.silniki || j.kurs_cel == null ? '' : Math.round(j.kurs_cel) % 360;
  m.skok = j.galaktyka?.skok?.cel ?? '';
  m.planeta = j.lot?.blokada_planety ?? '';
  m.dlawienie = j.dlawienie ? 1 : 0;
  if (j.kadlub != null) m.kadlub = Math.round(j.kadlub * 100);
  return m;
}

const istotna = (k, a, b) => (k in SUWAKI ? Math.abs(a - b) >= 0.045 : k in PRZELACZNIKI ? (a >= 0.5) !== (b >= 0.5) : a !== b);

// Meldunek o zmianie k: a → b. Zwraca { t: tekst, r: '' | 'prosba' | 'alarm' } albo null (bez meldunku).
function meldunek(k, a, b, j) {
  if (k in SUWAKI) {
    const [kto, co] = SUWAKI[k];
    return { t: b <= 0.005 && a > 0 ? `${kto} wyłącza ${co}` : `${kto} ${b > a ? 'zwiększa' : 'zmniejsza'} ${co} (${proc(a)} → ${proc(b)})` };
  }
  if (k in PRZELACZNIKI) return { t: PRZELACZNIKI[k][b >= 0.5 ? 0 : 1], r: k.startsWith('zrzut_') && b >= 0.5 ? 'alarm' : '' };
  if (k.startsWith('gen_')) {
    const i = +k.slice(4), kto = j.generatory?.[i]?.auto ? 'Automat osłon' : 'Stanowisko osłon', brak = b > a && oslonomBraknie(j);
    return { t: `${kto} ${b > a ? 'zwiększa' : 'zmniejsza'} częstotliwość ${BURTA[i]} generatora (${a} → ${b} Hz)${brak ? ', potrzebuje więcej mocy' : ''}`, r: brak ? 'prosba' : '' };
  }
  if (k.startsWith('zas_')) {
    const p = k.slice(4), [kto, co] = ZASILANIE[p];
    if (b === 2) return { t: `${co}: zasilanie znów wystarcza` };
    return b === 0 ? { t: `${co} bez mocy`, r: 'alarm' } : { t: `${kto} ma za mało mocy (${proc(j.zasil?.[p] ?? 0)}), prosi reaktor o więcej`, r: 'prosba' };
  }
  switch (k) {
    case 'alarm': return b >= 0.75 ? { t: 'Ogłoszono czerwony alarm', r: 'alarm' } : b >= 0.25 ? { t: 'Ogłoszono żółty alarm', r: 'prosba' } : { t: 'Alarm odwołany' };
    case 'autopilot': return { t: b ? `Nawigacja: komputer prowadzi okręt, cel: ${b}` : 'Nawigacja: komputer oddaje stery' };
    case 'kurs': return b === '' ? null : { t: `Nawigacja: nowy kurs ${String(b).padStart(3, '0')}°` };
    case 'skok': return b ? { t: `Hipernapęd: przygotowanie skoku, cel: ${b}`, r: 'prosba' } : { t: 'Hipernapęd: koniec rozkazu skoku' };
    case 'planeta': return b ? { t: `Blokada silników: okręt za blisko planety ${b}`, r: 'alarm' } : { t: 'Blokada silników zdjęta' };
    case 'dlawienie': return b ? { t: 'Reaktor główny przegrzany, spada moc', r: 'alarm' } : { t: 'Reaktor główny ostygł, pełna moc' };
    case 'kadlub': return b < a ? { t: `Kontrola uszkodzeń: kadłub ${b}%`, r: 'alarm' } : null;
  }
  return null;
}

// Porównywanie kolejnych stanów: zwraca meldunki o zmianach, które się już ustaliły. teraz — ms.
export function sledzenieZmian() {
  let id = null, znane = {}, czeka = {};
  return (j, teraz) => {
    const m = migawka(j);
    if (id !== j.id) { id = j.id; znane = m; czeka = {}; return []; }
    const gotowe = [];
    for (const k of Object.keys(m)) {
      if (!(k in znane)) { znane[k] = m[k]; continue; }
      if (!istotna(k, znane[k], m[k])) { delete czeka[k]; continue; }
      if (!czeka[k] || czeka[k].v !== m[k]) { czeka[k] = { v: m[k], t: teraz }; continue; }
      if (teraz - czeka[k].t >= USTALONE_MS) gotowe.push(k);
    }
    for (const k of Object.keys(znane)) if (!(k in m)) { delete znane[k]; delete czeka[k]; }
    // alarm sam ustawia reaktory pomocnicze — wystarczy meldunek o alarmie
    const alarm = gotowe.includes('alarm') || 'alarm' in czeka;
    const out = [];
    for (const k of gotowe) {
      const r = alarm && ['uzbr_max', 'moc_przedni', 'moc_zapas'].includes(k) ? null : meldunek(k, znane[k], m[k], j);
      znane[k] = m[k];
      delete czeka[k];
      if (r) out.push(r);
    }
    return out;
  };
}

// Okienka meldunków i przełącznik (do sceny pulpitu). krok(j) wolno wołać co klatkę.
export function meldunki() {
  style();
  let wl = true, ostatnio = 0, sledz = sledzenieZmian();
  try { wl = localStorage.getItem(KLUCZ) !== '0'; } catch { /* brak pamięci przeglądarki */ }
  const lista = h('div.isd-meldunki', { role: 'log', 'aria-label': 'Meldunki stanowisk' });
  const przycisk = h('button.isd-meldunki-przycisk', { type: 'button',
    html: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M7 9h34v23H22l-9 8v-8H7z"/><path d="M15 17h18M15 24h12"/><path class="kreska" d="M6 43 42 5"/></svg>' });
  const stan = () => {
    przycisk.classList.toggle('wl', wl);
    przycisk.setAttribute('aria-pressed', String(wl));
    przycisk.title = wl ? 'Meldunki stanowisk: włączone (dotknij, żeby wyłączyć)' : 'Meldunki stanowisk: wyłączone (dotknij, żeby włączyć)';
    przycisk.setAttribute('aria-label', przycisk.title);
  };
  const pokaz = ({ t, r }) => {
    const w = h('div' + (r ? '.' + r : ''), t);
    lista.append(w);
    while (lista.children.length > NAJWIECEJ) lista.firstChild.remove();
    setTimeout(() => w.remove(), WIDAC_MS);
  };
  przycisk.addEventListener('click', () => {
    wl = !wl;
    try { localStorage.setItem(KLUCZ, wl ? '1' : '0'); } catch { /* jw. */ }
    lista.replaceChildren();
    sledz = sledzenieZmian();   // po włączeniu liczą się tylko nowe zmiany
    stan();
    if (wl) pokaz({ t: 'Meldunki stanowisk włączone' });
  });
  stan();
  return { lista, przycisk,
    krok(j) {
      const teraz = Date.now();
      if (!wl || !j || teraz - ostatnio < CO_MS) return;
      ostatnio = teraz;
      sledz(j, teraz).forEach(pokaz);
    } };
}

function style() {
  if (document.getElementById('isd-meldunki-style')) return;
  document.head.append(h('style', { id: 'isd-meldunki-style' }, `
.isd-meldunki { position: absolute; left: 10px; bottom: 50px; z-index: 4; display: flex; flex-direction: column; gap: 4px; align-items: flex-start;
  max-width: min(340px, 78%); pointer-events: none; }
.isd-meldunki > div { padding: 5px 9px; border: 1px solid rgba(77,226,201,.4); border-left-width: 3px; border-radius: 5px; background: rgba(5,8,10,.88); color: #cfe;
  font-family: var(--czcionka); font-size: 12px; line-height: 1.3; animation: isd-meldunek ${WIDAC_MS}ms linear both; }
.isd-meldunki > .prosba { border-color: #ffc14d; color: #ffe2a8; }
.isd-meldunki > .alarm { border-color: #ff5b4a; color: #ffc9c2; }
@keyframes isd-meldunek { 0% { opacity: 0; transform: translateX(-10px); } 2.5% { opacity: 1; transform: none; } 92% { opacity: 1; } 100% { opacity: 0; } }
/* telefon pionowo: nad dymkiem z opisem elementu */
@media (max-width: 600px) { .isd-meldunki { bottom: 120px; } }
@media (prefers-reduced-motion: reduce) { .isd-meldunki > div { animation: none; } }
.isd-meldunki-przycisk { position: absolute; right: 50px; top: 8px; z-index: 5; width: 34px; height: 30px; padding: 4px; border: 1px solid rgba(77,226,201,.45);
  border-radius: 6px; background: rgba(5,8,10,.72); color: #7d8b8e; cursor: pointer; }
.isd-meldunki-przycisk.wl { color: #4de2c9; }
.isd-meldunki-przycisk svg { width: 100%; height: 100%; fill: none; stroke: currentColor; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
.isd-meldunki-przycisk.wl .kreska { display: none; }
/* w grze: pełny ekran wyłącza okrągły znaczek oprawy w rogu (30 px), poza pełnym ekranem róg jest wolny */
.pulpit-oprawa .isd-meldunki-przycisk { right: 10px; }
html.pulpit-pelny-ekran .pulpit-oprawa .isd-meldunki-przycisk { right: calc(max(4px, env(safe-area-inset-right)) + 36px); top: max(4px, env(safe-area-inset-top)); }
`));
}
