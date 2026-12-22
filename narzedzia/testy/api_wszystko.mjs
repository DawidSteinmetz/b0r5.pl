// Dymny test całego API: wywołuje każdą akcję z api/*.php jako gość, gracz i MG, w grze właściwej i w instancji,
// i szuka błędów serwera (HTTP 500, odpowiedź bez JSON-a, wpisy w api/dane/bledy.log). Odmowy 4xx są poprawne.
//
// TYLKO lokalna kopia (127.0.0.1) na bazie testowej — akcje MG naprawdę zmieniają i kasują dane.
//   node narzedzia/testy/api_wszystko.mjs http://127.0.0.1:8799 [świat] [część/ile] [rola,rola]
//     świat: pusty = gra właściwa, i1 = instancja; część/ile: np. 1/4, żeby uruchomić cztery części naraz
//   Konta: test_mg i test_gracz (hasło „test-lokalny”), zakłada je narzedzia/testy/przygotuj.php.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [adres = 'http://127.0.0.1:8799', swiat = '', czesc = '1/1', role = 'gosc,gracz,mg'] = process.argv.slice(2);
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(adres)) { console.error('Tylko lokalny adres.'); process.exit(2); }
const API = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'api');

const akcje = new Set();
for (const f of fs.readdirSync(API).filter((x) => x.endsWith('.php'))) {
  const t = fs.readFileSync(path.join(API, f), 'utf8');
  for (const m of t.matchAll(/case '([a-z][a-z_0-9]{2,})':/g)) akcje.add(m[1]);
  for (const m of t.matchAll(/\$akcja [!=]==? '([a-z_0-9]+)'/g)) akcje.add(m[1]);
}
// Wywołania na zewnątrz, zmiana świata i konta w trakcie testu.
const POMIN = new Set(['wyloguj', 'instancja_wybierz', 'zaloguj', 'mg_zaloz', 'zaproszenie_aktywuj', 'konto_zaloz', 'mg_ai_test',
  'mg_uzytkownik_usun', 'mg_uzytkownik_zapisz', 'mg_zegar', 'zegar_ustaw', 'mg_klucz_nowy', 'klucz_zmien', 'zmien_klucz']);
const [nr, ile] = czesc.split('/').map(Number);
// AKCJE=ttd_ — tylko akcje pasujące do wyrażenia.
const wzor = new RegExp(process.env.AKCJE || '');
const lista = [...akcje].filter((a) => !POMIN.has(a) && wzor.test(a)).sort().filter((_, i) => i % ile === nr - 1);

// Dane z przygotuj.php (firma, statek, trasa gracza) i zwykłe wartości; ten sam zestaw idzie do każdej akcji.
const stan = JSON.parse(fs.readFileSync(path.join(API, 'dane', 'test_stan.json'), 'utf8'))[swiat || 'gra'];
const DOBRE = { id: 1, firma: stan.firma, firma_id: stan.firma, fid: stan.firma, statek_id: stan.statek, statek: stan.statek, trasa_id: stan.trasa, trasa: stan.trasa, zaklad_id: 1, uid: stan.gracz, login: 'test_gracz',
  planeta: 'Corellia', a: 'Corellia', b: 'Kuat', planeta_a: 'Corellia', planeta_b: 'Kuat', cel: 'Kuat', skad: 'Corellia', dokad: 'Kuat', siedziba: 'Corellia', planeta_id: 499,
  towar: 'zywnosc', towar_kod: 'zywnosc', ilosc: 10, ilosc_t: 10, kwota: 100, cena: 100, zmiana: 100000, klasa: stan.klasa, nazwa: 'Próba', opis: 'Próba', tytul: 'Próba', tresc: 'Próba',
  status: 'aktywna', tryb: 'handel', typ: 'statek', rodzaj: 'towar', kategoria: 'zywnosc', kod: 'proba', symbol: 'CEC', okres: 'doba', x: 0, y: 0, lat: 0, lon: 0, szer: 0, dl: 0, kurs: 90,
  plan: true, limit: 5, od: 0, do: 0, wartosc: 1, klucz: 'proba', tekst: 'Próba', op: 'lista', swiat: '', flota_id: 1, okret_id: 1, obiekt_id: 1, jednostka_id: 1, bitwa_id: 1, misja_id: 1, lista: [], pozycje: [], dane: {} };
const ZLE = Object.fromEntries(Object.keys(DOBRE).map((k, i) => [k, [['x'], -1, '9'.repeat(30), '', { a: 1 }, null, "'\"<%"][i % 7]]));
const WARIANTY = [['pusty', {}], ['dobre', DOBRE], ['zle', ZLE]];

async function sesja(rola) {
  let ciastka = swiat ? `dp_instancja=${swiat}` : '';
  const pytaj = async (a, dane, parametry = {}) => {
    const url = new URL('/api/index.php', adres);
    url.searchParams.set('a', a);
    for (const [k, v] of Object.entries(parametry)) {
      if (Array.isArray(v)) url.searchParams.append(`${k}[]`, 'x');
      else if (v !== null && typeof v !== 'object') url.searchParams.set(k, v === true ? 1 : v);
    }
    const o = await fetch(url, { method: dane ? 'POST' : 'GET', headers: { cookie: ciastka, 'X-Forwarded-For': `10.${Math.random() * 250 | 0}.${Math.random() * 250 | 0}.1`, ...(dane ? { 'X-Datapad': '1', 'Content-Type': 'application/json' } : {}) }, body: dane ? JSON.stringify(dane) : undefined, signal: AbortSignal.timeout(60000) });
    const c = o.headers.getSetCookie().map((x) => x.split(';')[0]).filter((x) => x.startsWith('dp_sesja'));
    if (c.length) ciastka = [swiat ? `dp_instancja=${swiat}` : '', c.at(-1)].filter(Boolean).join('; ');
    const tekst = await o.text();
    let json = null; try { json = JSON.parse(tekst); } catch { /* bez JSON-a */ }
    return { kod: o.status, json, tekst };
  };
  if (rola !== 'gosc') {
    const w = await pytaj('zaloguj', { login: rola === 'mg' ? 'test_mg' : 'test_gracz', klucz: 'test-lokalny' });
    if (w.kod !== 200) throw new Error(`Logowanie ${rola}: ${w.kod} ${w.tekst.slice(0, 200)}`);
  }
  return pytaj;
}

const licz = {}; const zle = []; const wolne = [];
for (const rola of role.split(',')) {
  const pytaj = await sesja(rola);
  for (const a of lista) for (const metoda of ['GET', 'POST']) for (const [nazwa, dane] of WARIANTY) {
    if (rola === 'gosc' && nazwa === 'zle') continue;
    const t = Date.now(); let w;
    try { w = metoda === 'GET' ? await pytaj(a, null, dane) : await pytaj(a, dane); } catch (e) { w = { kod: 0, json: null, tekst: String(e.message) }; }
    const ms = Date.now() - t;
    licz[w.kod] = (licz[w.kod] || 0) + 1;
    if (ms > 4000) wolne.push(`${rola} ${metoda} ${a} ${nazwa} ${ms} ms`);
    if (w.kod >= 500 && w.kod !== 503 || w.kod === 0 || (w.json === null && a !== 'mg_minibaza')) // minibaza to plik SQL, nie JSON
       zle.push(`${rola} ${metoda} ${a} ${nazwa} → ${w.kod} ${w.tekst.slice(0, 120)}`);
  }
}
console.log(`świat ${swiat || 'gra'}, część ${czesc}: akcji ${lista.length}, odpowiedzi ${JSON.stringify(licz)}, błędów ${zle.length}`);
for (const z of zle) console.log('BŁĄD', z);
for (const z of wolne) console.log('WOLNE', z);
process.exit(zle.length ? 1 : 0);
