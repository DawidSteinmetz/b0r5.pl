import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { STROJE } from '../../js/rdzen/plynne.js';
// W Node odczytujemy ten sam plik, który przeglądarka pobiera przez HTTP.
globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(await readFile(url, 'utf8')) });
const { CENNIK, kosztUbrania, cenaKompletu } = await import('../../js/rdzen/ubrania.js');
const ids = CENNIK.grupy.flatMap((g) => g.ids);
assert.equal(new Set(ids).size, ids.length, 'Powtórzony kod w cenniku');
for (const n of Object.keys(STROJE)) assert.notEqual(cenaKompletu(n), undefined, n);
const suknia = { gora: 'suknia_mieszczanki_gora', dol: 'suknia_mieszczanki_dol' };
const zakup = kosztUbrania(suknia);
assert.equal(zakup.koszt, 3000);
assert.equal(CENNIK.start - zakup.koszt, 2000);
assert.equal(kosztUbrania(suknia, zakup.brak).koszt, 0);
assert.equal(kosztUbrania({ ...suknia, dol: 'suknia_balowa_dol' }, zakup.brak).koszt, 9600);
assert.equal(kosztUbrania({ caly: 'cywil' }).koszt, 100);
assert.equal(kosztUbrania({ caly: 'nieznany' }).koszt, null);
console.log('Cennik i rozliczenia klienta poprawne.');
