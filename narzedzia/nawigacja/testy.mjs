// Rdzeń nawigacji w przeglądarce (js/rdzen/nawigacja.js) na przypadkach z serwera (przypadki.json z testy.php).
// Uruchom: php narzedzia/nawigacja/testy.php && node narzedzia/nawigacja/testy.mjs
import { readFileSync } from 'node:fs';
import { punktTrasy, pozycjaLotu, punktOrbity } from '../../js/rdzen/nawigacja.js';

const AU = 149597870.7;
const planeta = (t) => { const w = 30 / AU; return [AU * Math.cos(w * t), AU * Math.sin(w * t)]; };
const przypadki = JSON.parse(readFileSync(new URL('./przypadki.json', import.meta.url), 'utf8'));
let bledy = 0;
for (const p of przypadki) {
  const w = p.typ === 'punkt' ? punktTrasy(p.trasa, p.f)
    : p.typ === 'lot' ? pozycjaLotu(p.trasa, p.od, p.do, p.t, planeta)
    : punktOrbity(p.srodek, p.R, p.wariant, p.kat);
  const roznica = Math.max(...p.wynik.map((x, i) => Math.abs(x - w[i]) / Math.max(1, Math.abs(x))));
  if (!(roznica < 1e-12)) { bledy++; console.log('BŁĄD', p.typ, JSON.stringify(p.wynik), JSON.stringify(w)); }
}
console.log(bledy ? `${bledy} z ${przypadki.length} przypadków różni się od serwera.` : `OK: ${przypadki.length} przypadków zgodnych z serwerem.`);
process.exit(bledy ? 1 : 0);
