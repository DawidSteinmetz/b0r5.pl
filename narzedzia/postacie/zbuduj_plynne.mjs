// Składanie modułu gry bez dodatkowych narzędzi. Uruchom przez Node.js.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const plik = (n) => new URL(n, import.meta.url);
const moduly = ['bryly', 'szkielet', 'pozy', 'zestawy', 'manekin', 'glowa3d', 'zbroja', 'twarze', 'plynne'];
function modul(m) {
  let k = readFileSync(plik(`${m}.js`), 'utf8').replace(/\r/g, '');
  const e = new Set([...k.matchAll(/^export\s+(?:async\s+)?(?:function|const|let)\s+(\w+)/gm)].map((a) => a[1]));
  for (const a of k.matchAll(/^export\s+const\s+([A-Z_]+ = [^;\n]*?);/gm))
    for (const b of a[1].matchAll(/(?:^|, )([A-Z][A-Z_0-9]*) = /g)) e.add(b[1]);
  k = k.replace(/^import\s*\{(.*?)\}\s*from\s*'\.\/(\w+)\.js';/gms, (_, a, b) => `const {${a.replace(/ as /g, ': ')}} = M_${b};`)
    .replace(/^export\s+/gm, '');
  return `const M_${m} = (() => {\n${k}\nreturn { ${[...e].sort().join(', ')} };\n})();\n`;
}
const naglowek = '// PLIK SKŁADANY: nie poprawiać tutaj, tylko w narzedzia/postacie/ i uruchomić narzedzia/postacie/zbuduj_plynne.sh.\n// Płynna postać: ciało z części (nogi, tułów, ręce) poruszane szkieletem, w WebGL 2. Ten sam plik działa jako wątek liczący siatki.\n';
const koniec = `export const { GLOWY } = M_plynne;
export const { TWARZE } = M_twarze;
export const { NEUTRALNE } = M_szkielet;
export const { STROJE, CZYNNOSCI, wczytajCzynnosci, KROK_S, pozaW, ruch, przejscie, miejsceGlowy, czescModelu, nazwaPlecaka, ubior, ikona, scena } = M_plynne;
export const { siatkaGlowy, katWidoku, POLE, WIDOKI } = M_glowa3d;
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = (e) => { for (const n of e.data) { const gl = typeof n === 'object', m = gl ? siatkaGlowy(n.widoki, n.gatunek, n.punkty) : czescModelu(n); self.postMessage({ n: gl ? n.glowa : n, gl, m }, [m.V.buffer, m.I.buffer]); } };
`;
const wynik = naglowek + moduly.map(modul).join('') + koniec;
if (process.argv.includes('--sprawdz')) {
  const obecny = readFileSync(plik('../../js/rdzen/plynne.js'), 'utf8').replace(/\r/g, '');
  if (obecny !== wynik) { console.error('Moduł gry wymaga ponownego złożenia.'); process.exit(1); }
  console.log('Moduł gry jest zgodny ze źródłami.'); process.exit(0);
}
writeFileSync(plik('../../js/rdzen/plynne.js'), wynik);
console.log(`Zapisano ${fileURLToPath(plik('../../js/rdzen/plynne.js'))}`);
