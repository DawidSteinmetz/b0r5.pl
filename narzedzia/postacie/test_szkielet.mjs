import assert from 'node:assert/strict';
import { NEUTRALNE, chodSzkielet } from './szkielet.js';
import { poza } from './pozy.js';
import * as gra from '../../js/rdzen/plynne.js';

const blisko = (a, b, eps = 1e-5) => Math.abs(a - b) < eps;
assert.deepEqual(gra.NEUTRALNE, NEUTRALNE);
for (const { id } of NEUTRALNE) {
  assert.ok(gra.CZYNNOSCI[id]);
  for (const t of [0, 0.7, 3, 10]) {
    const z = gra.pozaW(id, t), ref = poza(id, t / 5, 1);
    for (const k of Object.keys(ref)) assert.deepEqual(z[k], ref[k], `${id}: ${k}`);
    assert.ok(z.st.every((p) => p[2] === 4));
    const r = gra.ruch(id, id, t);
    assert.ok(r.gl.every(Number.isFinite));
  }
}
const tau = 2 * Math.PI;
for (let i = 0; i < 100; i++) {
  const f = tau * i / 100, a = chodSzkielet(f), b = chodSzkielet(f + tau);
  for (const k of ['st', 'palce', 'mied']) assert.ok(a[k].flat(Infinity).every((v, j) => blisko(v, b[k].flat(Infinity)[j])), k);
  assert.ok(a.st.every((p) => p[2] >= 4 - 1e-6));
}
for (const faza of [0, 0.62, 0.5, 0.12]) {
  const a = chodSzkielet(tau * (faza - 1e-7)), b = chodSzkielet(tau * (faza + 1e-7));
  assert.ok(a.st.flat().every((v, i) => blisko(v, b.st.flat()[i], 0.001)), `ciągłość fazy ${faza}`);
}
for (const n of ['chod', 'bieg']) for (const t of [0, 0.1, 0.5, 1, 5]) {
  const z = gra.ruch(n, n, t);
  assert.ok([z.mied, z.st, z.palce, z.dlon].flat(Infinity).every(Number.isFinite), n);
}
console.log('Pozy stojące i cykle ruchu przeszły testy.');
