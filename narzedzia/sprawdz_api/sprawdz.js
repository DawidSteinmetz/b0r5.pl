// Kontrola API przed wgraniem na serwer (bez PHP na komputerze): każdy plik api/*.php jest dołączany
// przy każdym zapytaniu, więc jeden błąd składni, ucięty plik albo zdublowana funkcja to błąd 500 CAŁEGO API.
//
// Użycie (z katalogu repo):
//   npm install --prefix narzedzia/sprawdz_api      (raz)
//   node narzedzia/sprawdz_api/sprawdz.js            (kod wyjścia 1 = nie wgrywać)
//
// Sprawdza: składnię PHP 8 każdego pliku, zdublowane funkcje globalne między plikami (także w if-ach),
// pliki o rozmiarze równym potędze dwójki (typowy ślad uciętej kopii), brak zamknięcia na końcu pliku.

const fs = require('fs');
const path = require('path');
const { Engine } = require('php-parser');

const API = path.join(__dirname, '..', '..', 'api');
const parser = new Engine({ parser: { php8: true, suppressErrors: false }, ast: { withPositions: true } });
const funkcje = new Map(); // nazwa (małe litery) → [plik:linia]
let bledy = 0;

function zbierzFunkcje(wezly, plik) {
  for (const w of wezly || []) {
    if (!w) continue;
    if (w.kind === 'function') {
      const nazwa = String(w.name.name || w.name).toLowerCase();
      if (!funkcje.has(nazwa)) funkcje.set(nazwa, []);
      funkcje.get(nazwa).push(`${plik}:${w.loc ? w.loc.start.line : '?'}`);
    }
    // Funkcje warunkowe (if (!function_exists(...)) { function ... }) i w blokach.
    if (w.kind === 'if') { zbierzFunkcje(w.body && w.body.children, plik); zbierzFunkcje(w.alternate && (w.alternate.children || [w.alternate]), plik); }
    if (w.kind === 'block') zbierzFunkcje(w.children, plik);
    if (w.kind === 'namespace') zbierzFunkcje(w.children, plik);
  }
}

const pliki = fs.readdirSync(API).filter((f) => f.endsWith('.php')).sort();
for (const f of pliki) {
  const pelna = path.join(API, f);
  const tresc = fs.readFileSync(pelna, 'utf8');
  const rozmiar = fs.statSync(pelna).size;
  if (rozmiar >= 65536 && (rozmiar & (rozmiar - 1)) === 0) {
    console.log(`UCIĘTY?  ${f}: rozmiar dokładnie ${rozmiar} B (potęga dwójki) — porównaj z repo`);
    bledy++;
  }
  try {
    const ast = parser.parseCode(tresc, f);
    zbierzFunkcje(ast.children, f);
  } catch (e) {
    console.log(`SKŁADNIA ${f}: ${e.message}`);
    bledy++;
  }
}
for (const [nazwa, miejsca] of funkcje) {
  // Ta sama funkcja zadeklarowana warunkowo w dwóch miejscach też jest błędem, jeśli oba warunki są prawdziwe —
  // zgłaszamy każdą dublę, decyzja należy do autora.
  if (miejsca.length > 1) { console.log(`DUBEL    ${nazwa}(): ${miejsca.join(', ')}`); bledy++; }
}
console.log(bledy ? `\n${bledy} problem(ów) — NIE wgrywać api/ na serwer.` : `OK: ${pliki.length} plików api/*.php, ${funkcje.size} funkcji, bez dubli.`);
process.exit(bledy ? 1 : 0);
