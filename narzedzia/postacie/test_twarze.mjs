// Sprawdza siatki portretów. Opcjonalnie --podglad zapisuje planszę z widokami z przodu.
import { TWARZE, GLOWY, czescModelu } from '../../js/rdzen/plynne.js';
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const kobiety = process.argv.includes('--kobiety');
const ids = Object.keys(TWARZE).filter(id => (TWARZE[id].plec === 'k') === kobiety), hashes = new Set(), podglad = process.argv.includes('--podglad');
assert.equal(ids.length, 12);
const cw = 200, ch = 250, width = cw * 4, height = ch * 3;
const pixels = new Uint8Array(width * height * 3).fill(28), depth = new Float32Array(width * height).fill(-Infinity);
function render(V, I, p, k) {
  const ox = (k % 4) * cw, oy = Math.floor(k / 4) * ch;
  const f = p.cechy?.zarost === 1 ? 0.25 : 0.60;
  const pal = { 6: p.skora.map((v,i) => v*(1-f)+p.wlosy[i]*f), 8: p.skora, 9: p.wlosy, 10: [177,166,151], 11: [34,30,30], 12: p.skora.map((v,i) => v * [0.88,0.72,0.70][i]), 13: p.oczy };
  const skala = kobiety ? 8.6 : 10, srodek = kobiety ? 110 : 115;
  const v = (i) => { const j = i * 11; return [ox + cw / 2 + V[j+1] * skala, oy + srodek - V[j+2] * skala, V[j], V[j+3], V[j+4], V[j+5], V[j+6], V[j+7]]; };
  for (let i = 0; i < I.length; i += 3) {
    const [a,b,c] = [v(I[i]),v(I[i+1]),v(I[i+2])], d = (b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
    if (Math.abs(d) < 1e-8) continue;
    for (let y = Math.max(oy, Math.floor(Math.min(a[1],b[1],c[1]))); y <= Math.min(oy+ch-1, Math.ceil(Math.max(a[1],b[1],c[1]))); y++)
      for (let x = Math.max(ox, Math.floor(Math.min(a[0],b[0],c[0]))); x <= Math.min(ox+cw-1, Math.ceil(Math.max(a[0],b[0],c[0]))); x++) {
        const u = ((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/d, w = ((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/d, t = 1-u-w;
        if (u < 0 || w < 0 || t < 0) continue;
        const z = a[2]*u+b[2]*w+c[2]*t, j = y*width+x;
        if (z <= depth[j]) continue;
        depth[j] = z;
        const nx = a[3]*u+b[3]*w+c[3]*t, ny = a[4]*u+b[4]*w+c[4]*t, nz = a[5]*u+b[5]*w+c[5]*t;
        const light = (0.36 + 0.64 * Math.max(0, nx*0.78-ny*0.32+nz*0.51)) * Math.max(0.55,a[6]*u+b[6]*w+c[6]*t);
        let col = pal[a[7]] || p.skora;
        if (a[7] === 6) {
          const yy = (x - ox - cw / 2) / skala, zz = (oy + srodek - y) / skala, granica = -3.5 + Math.max(0, Math.abs(yy) - 1.6) * 0.5;
          const m = Math.max(0, Math.min(1, (granica - zz) / 0.65));
          col = col.map((v,q) => p.skora[q] * (1-m) + v*m);
        }
        for (let q = 0; q < 3; q++) pixels[j*3+q] = Math.min(255, col[q] * Math.sqrt(light));
      }
  }
}
for (const [k, id] of ids.entries()) {
  const { V, I } = czescModelu('gl_' + id);
  assert.ok(GLOWY[id] && I.length > 1000 && V.length % 11 === 0 && V.every(Number.isFinite));
  assert.ok(I.every(i => i < V.length / 11));
  hashes.add(createHash('sha256').update(new Uint8Array(V.buffer)).digest('hex'));
  if (podglad) render(V, I, TWARZE[id], k);
  console.log(id, V.length / 11, 'wierzchołków');
}
assert.equal(hashes.size, 12);
if (podglad) {
  const crc = (b) => { let c = 0xffffffff; for (const v of b) { c ^= v; for (let i=0;i<8;i++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0); } return (c ^ 0xffffffff) >>> 0; };
  const chunk = (name, data) => { const n = Buffer.from(name), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(data.length); c.writeUInt32BE(crc(Buffer.concat([n,data]))); return Buffer.concat([l,n,data,c]); };
  const h = Buffer.alloc(13); h.writeUInt32BE(width); h.writeUInt32BE(height,4); h[8]=8; h[9]=2;
  const rows = []; for (let y=0;y<height;y++) rows.push(Buffer.from([0]),Buffer.from(pixels.subarray(y*width*3,(y+1)*width*3)));
  writeFileSync(new URL(kobiety ? './portrety_kobiet_3d.png' : './portrety_3d.png', import.meta.url), Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',h),chunk('IDAT',deflateSync(Buffer.concat(rows))),chunk('IEND',Buffer.alloc(0))]));
}
