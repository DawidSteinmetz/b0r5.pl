// Łączność z węzłem (api/index.php). Wszystkie komunikaty błędów są „w świecie gry".

import { h, ustawZegar, ustawSwiat, swiat, ustawDateSerwera } from './narzedzia.js';

const ADRES = new URL('../../api/', import.meta.url);

export class BladSieci extends Error {
  constructor(komunikat, kod) {
    super(komunikat);
    this.kod = kod;
  }
}

// Poziom łącza (api/limity.php, nagłówek X-Lacze): gość, gracz albo premium (też MG). Odświeżanie w tle
// mnoży się przez ten mnożnik — gracz odpytuje dwa razy rzadziej, gość trzy razy, premium z pełną prędkością.
// Zapamiętany w przeglądarce, żeby pętle odświeżania od pierwszej chwili szły w tempie konta.
const MNOZNIK_LACZA = { premium: 1, gracz: 2, gosc: 3 };
let lacze = (() => { try { return localStorage.getItem('hololink-lacze') || 'gracz'; } catch { return 'gracz'; } })();
export const poziomLacza = () => lacze;
export const odstep = (ms) => ms * (MNOZNIK_LACZA[lacze] ?? 2);
function ustawLacze(poziom) {
  if (!poziom || poziom === lacze || !(poziom in MNOZNIK_LACZA)) return;
  lacze = poziom;
  try { localStorage.setItem('hololink-lacze', poziom); } catch { /* bez pamięci */ }
}

// Zapytania w toku (bez cyklicznego tła sceny) — ekran ładowania aplikacji czeka, aż spadną do zera.
const TLO = new Set(['scena', 'bitwa_stan', 'desant_stan', 'kokpit_stan', 'kokpit_oslony', 'kokpit_reaktor', 'kokpit_biblioteka', 'kokpit_nawigacja', 'kokpit_maszynownia', 'kokpit_uzbrojenie', 'powiadomienia_przeczytane']); // zapytania w tle: bez wskaźnika ładowania
const sluchacze = new Set();
let wToku = 0;
export function nasluchujApi(fn) { sluchacze.add(fn); return () => sluchacze.delete(fn); }
const zglos = (zmiana) => { wToku += zmiana; sluchacze.forEach((fn) => { try { fn(wToku); } catch { /* słuchacz nie przerywa */ } }); };

export async function api(akcja, dane, parametry = {}) {
  if (TLO.has(akcja)) return zapytanie(akcja, dane, parametry);
  zglos(1);
  try { return await zapytanie(akcja, dane, parametry); } finally { zglos(-1); }
}

// Pytanie serwera przed rozkazem, którego skutków łatwo nie zauważyć (odlot okrętu, gdy oddziały są na planecie).
function zapytajGracza(tekst) {
  return new Promise((gotowe) => {
    const okno = h('dialog.pytanie', { 'aria-label': 'Ostrzeżenie mostka' }, h('h2', 'Ostrzeżenie mostka'), h('p', tekst), h('div.rzad',
      h('button.przycisk', { type: 'button', autofocus: true, onclick: () => okno.close('nie') }, 'Wstrzymaj odlot'),
      h('button.przycisk.zly', { type: 'button', onclick: () => okno.close('tak') }, 'Odlatuj')));
    okno.addEventListener('close', () => { okno.remove(); gotowe(okno.returnValue === 'tak'); });
    document.body.append(okno);
    okno.showModal();
  });
}

async function zapytanie(akcja, dane, parametry) {
  const url = new URL(ADRES);
  url.searchParams.set('a', akcja);
  for (const [k, v] of Object.entries(parametry)) url.searchParams.set(k, v);
  let odp;
  try {
    odp = await fetch(url, {
      method: dane === undefined ? 'GET' : 'POST',
      credentials: 'same-origin',
      // X-Swiat: świat, w którym otwarto tę kartę — serwer odrzuca zapis, gdy w innej karcie wybrano już inny
      headers: dane === undefined ? {} : { 'Content-Type': 'application/json', 'X-Datapad': '1', ...(swiat().strony ? { 'X-Swiat': swiat().strony } : {}) },
      body: dane === undefined ? undefined : JSON.stringify(dane),
    });
  } catch {
    throw new BladSieci('Brak połączenia z holonetem. Sprawdź nadajnik.', 0);
  }
  ustawLacze(odp.headers.get('X-Lacze'));
  ustawSwiat(odp.headers.get('X-Swiat'));
  ustawZegar(odp.headers.get('X-Zegar')); // zegar świata instancji; bez nagłówka — czas realny
  ustawDateSerwera(odp.headers.get('Date'));
  let json = null;
  try {
    json = await odp.json();
  } catch { /* odpowiedź nie jest JSON-em */ }
  if (odp.status === 409 && json?.potwierdz === 'desant' && dane && !dane.potwierdz_desant) {
    if (await zapytajGracza(json.blad)) return zapytanie(akcja, { ...dane, potwierdz_desant: true }, parametry);
    throw new BladSieci('Odlot wstrzymany. Oddziały są nadal poza okrętem.', 409);
  }
  if (!odp.ok || !json) {
    // Bez JSON-a (pusta odpowiedź, strona błędu hostingu): kod HTTP pomaga znaleźć przyczynę.
    const b = new BladSieci(json?.blad || `Węzeł holonetu nie odpowiada (HTTP ${odp.status}${json ? '' : ', bez danych'}). Spróbuj ponownie.`, odp.status);
    b.problemy = json?.problemy || [];
    // 429: limit łącza (api/limity.php). Pętle odświeżania i tak łapią błąd i spróbują w następnym kroku.
    if (odp.status === 429) b.ponowZa = Number(json?.ponow_za) || Number(odp.headers.get('Retry-After')) || 5;
    if (odp.status === 401) window.dispatchEvent(new CustomEvent('datapad:sesja-wygasla'));
    throw b;
  }
  return json;
}
