'use strict';
// Scena wyprawy w 3D (WebGL 2, bez bibliotek). Próba: włącza ją &3d=1 w adresie, bez niego rysuje wszystko jak dotąd strona planety.
// Kamera jest ta sama co w grze: rzut iso() zapisany jako kamera równoległa, więc klikanie, zasięg wzroku i napisy pasują bez zmian.
// Teren to siatka z wierzcholek(), rośliny i postacie to obrazy stojące w przestrzeni z głębią i cieniem, woda ma dno i fale.
// Postacie, stworzenia i statek rysują dalej swoje funkcje, tylko na wspólne płótno PL, które co klatkę trafia na kartę graficzną.
globalThis.SCENA3D = (() => {
  const s = { wl: new URLSearchParams(location.search).get('3d') === '1', ms: 0, trojkaty: 0 }; if (!s.wl) return s;
  const cvG = document.createElement('canvas'), gl = cvG.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) { s.wl = false; console.warn('Brak WebGL 2: wyprawa zostaje w obrazie 2D.'); return s; }
  const CIEN = 2048, MAKS_L = 8, M_PX = 14;               // M_PX: ile px sceny ma metr wysokości rośliny przy liczeniu jej cienia

  const WSP = `#version 300 es
precision highp float; precision highp sampler2DShadow;
uniform vec4 uS;                                           // px na metr w poziomie, w pionie, skala do ekranu (2 / w, 2 / h)
uniform mat3 uC; uniform vec4 uCp;                         // układ słońca: prawo, góra, do słońca; uCp: przesunięcie i 1 / zasięg
uniform vec3 uSl, uSlK, uNiebo, uZiemia; uniform float uT, uNoc;
uniform vec4 uL[${MAKS_L}]; uniform vec3 uLk[${MAKS_L}];
vec4 rzut(vec3 d) { return vec4((d.x - d.y) * uS.x * uS.z, (d.z * uS.y - (d.x + d.y) * uS.x * .5) * uS.w, -(d.x + d.y) * .0018 - d.z * .0015, 1.); }
vec3 naCien(vec3 d) { vec3 q = uC * d; return vec3((q.xy + uCp.xy) * uCp.z, -q.z * .0035) * .5 + .5; }
float szum(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1, 0), vec2(127.1, 311.7)), dot(i + vec2(0, 1), vec2(127.1, 311.7)), dot(i + 1., vec2(127.1, 311.7)))) * 43758.5453); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
vec3 lin(vec3 c) { return c * c * (c * .305 + .682) + c * .0125; }
vec3 obraz(vec3 c) { float j = dot(c, vec3(.3, .59, .11)); c = mix(vec3(j), c, .82) * 1.12; c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14); return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
vec3 lampy(vec3 p, vec3 n) { vec3 o = vec3(0); for (int i = 0; i < ${MAKS_L}; i++) { if (uL[i].w <= 0.) continue; vec3 v = uL[i].xyz - p; float d = length(v), k = max(0., 1. - d / uL[i].w); o += uLk[i] * k * k * (.35 + .65 * max(0., dot(n, v / max(d, .01)))); } return o; }
`;
  const CIENIE_F = 'uniform sampler2DShadow uM; float cien(vec3 d) { vec3 q = naCien(d); if (any(greaterThan(abs(q.xy - .5), vec2(.495)))) return 1.; float s = 0.; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += texture(uM, vec3(q.xy + vec2(i, j) * ' + (1.1 / CIEN).toFixed(6) + ', q.z - .0007)); return s / 9.; }\n';
  const TEREN_V = `${WSP} layout(location=0) in vec3 aP; layout(location=1) in vec3 aK; layout(location=2) in vec3 aN; uniform vec3 uO; uniform vec2 uW; uniform float uTryb;
out vec3 vP, vK, vN; out vec2 vW; out float vH;
void main() { vec3 d = aP; vH = d.z; if (uTryb > .5) d.z = 0.; d += uO; vP = d; vK = aK; vN = aN; vW = uW + aP.xy; gl_Position = uTryb < -.5 ? vec4(naCien(d) * 2. - 1., 1.) : rzut(d); }`;
  const TEREN_F = `${WSP}${CIENIE_F} in vec3 vP, vK, vN; in vec2 vW; in float vH; out vec4 o;
void main() {
  float n1 = szum(vW * 1.7), n2 = szum(vW * 6.3 + 9.), n3 = szum(vW * 19. + 3.), zdzblo = szum(vec2(vW.x * 24. + vW.y * 24., (vW.x - vW.y) * 7.));
  vec3 n = normalize(vN + vec3(n1 - .5, n2 - .5, 0.) * .34 + vec3(n3 - .5, zdzblo - .5, 0.) * .3);
  vec3 k = lin(vK) * (.72 + n1 * .22 + n2 * .18 + zdzblo * .2);
  float mokro = smoothstep(.55, .0, vH); k *= 1. - .45 * mokro;
  float c = cien(vP), l = max(0., dot(n, uSl));
  vec3 sw = uSlK * l * c + mix(uZiemia, uNiebo, n.z * .5 + .5) + lampy(vP, n);
  o = vec4(obraz(k * sw), 1.);
}`;
  const WODA_F = `${WSP}${CIENIE_F} in vec3 vP, vK, vN; in vec2 vW; in float vH; uniform vec3 uPl, uGl; out vec4 o;
void main() {
  if (vH > .05) discard; float g = -vH;
  vec2 a = vW * .55 + uT * vec2(.22, .13), b = vW * 1.3 - uT * vec2(.17, .28), e = vec2(.12, 0.);
  vec2 f = vec2(szum(a + e) - szum(a - e) + .6 * (szum(b + e) - szum(b - e)), szum(a + e.yx) - szum(a - e.yx) + .6 * (szum(b + e.yx) - szum(b - e.yx)));
  vec3 n = normalize(vec3(-f * .9, 1.)), w = normalize(vec3(.612, .612, .5)), h = normalize(uSl + w);
  float fr = .05 + .95 * pow(1. - max(0., dot(n, w)), 4.), c = cien(vP), bl = pow(max(0., dot(n, h)), 140.) * 2.2 * c;
  vec3 k = mix(lin(uPl), lin(uGl), smoothstep(.1, 5., g)) * (uSlK * max(.15, uSl.z) * mix(.5, 1., c) + uNiebo + lampy(vP, n)) + uNiebo * fr * 1.4 + uSlK * bl;
  float piana = smoothstep(.42, .0, g + (szum(vW * 2.6 + uT * .25) - .5) * .5 + sin(uT * .9 + szum(vW * .3) * 9.) * .1); k += (uSlK * .35 + uNiebo * .8) * piana * .8;
  o = vec4(obraz(k), clamp(.42 + g * .5 + piana * .4 + fr * .4, 0., .97));
}`;
  // Obraz stojący w przestrzeni: roślina, kępa trawy, postać, stworzenie albo statek.
  const OBR_V = `${WSP} layout(location=0) in vec3 aP; layout(location=1) in vec4 aR; layout(location=2) in vec4 aU; layout(location=3) in vec4 aT; uniform vec3 uO; uniform float uCienie; uniform vec4 uG; uniform vec4 uI;
out vec2 vU; out vec3 vT, vP; out vec2 vB; flat out float vF;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); vec3 d = aP + uO; vB = q; vP = d; vT = aT.rgb; vU = mix(aU.xy, aU.zw, q);
  vec2 p = vec2((q.x - aR.z) * aR.x, (aR.w - q.y) * aR.y);              // px sceny od punktu stania: w prawo, w górę
  float wiatr = aT.a * (1. - q.y) * (sin(uT * 1.7 + aP.x * .6 + aP.y * .4) + .5 * sin(uT * 3.9 + aP.x * 1.9)); p.x += wiatr;
  if (uCienie > .5) { if (uI.y > .5 && aR.x < 300.) p.x *= 1.9; vec3 bok = normalize(vec3(-uSl.y, uSl.x, 0.)); d += bok * p.x / ${M_PX}. + vec3(0, 0, max(0., p.y) / ${M_PX}.); vF = 0.; gl_Position = vec4(naCien(d) * 2. - 1., 1.); return; }
  vec4 c = rzut(d); float gl = c.z; c.xy += p * uI.x * uS.zw; c.z -= max(0., p.y) * .00012 + .0012; gl_Position = c; vF = uG.w > .5 && aR.y > 70. && gl < uG.z ? 1. : 0.;
}`;
  const OBR_F = `${WSP}${CIENIE_F} in vec2 vU; in vec3 vT, vP; in vec2 vB; flat in float vF; uniform sampler2D uA; uniform float uCienie; uniform vec4 uG; uniform vec4 uI; out vec4 o;
void main() {
  vec4 t = texture(uA, vU); if (uCienie > .5) { if (t.a < .55) discard; o = vec4(1); return; }
  if (t.a < .02) discard; vec3 k = lin(t.rgb / t.a) * vT; float a = t.a;
  if (vF > .5) { vec2 q = (gl_FragCoord.xy - uG.xy) / (vec2(58., 66.) * uI.x); a *= mix(.18, 1., smoothstep(.45, 1.15, length(q))); }      // okno na postać za koroną
  vec3 n = normalize(vec3((vB.x - .5) * 1.5 + .35, -(vB.x - .5) * 1.5 + .35, 1.05 - vB.y)); float l = .42 + .75 * max(0., dot(n, uSl));
  vec3 sw; if (uI.y > .5) { float c = cien(vP + uSl * 1.2); sw = uSlK * mix(.1, .82, c) + uNiebo * 1.15 + lampy(vP + vec3(0, 0, 1), vec3(0, 0, 1)); } else sw = uSlK * l * .95 + uNiebo * (1.1 - vB.y * .45) + lampy(vP + vec3(0, 0, 1.5), n) * .8;
  o = vec4(obraz(k * sw), a) ;
}`;
  function program(v, f) {
    const p = gl.createProgram(); for (const [t, z] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, z); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); } return { p, u };
  }
  const PT = program(TEREN_V, TEREN_F), PW = program(TEREN_V, WODA_F), PO = program(OBR_V, OBR_F);

  // ---------- Mapa cieni i obrazy ----------
  const mapaC = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, mapaC); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, CIEN, CIEN);
  for (const [k, w] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE'], ['COMPARE_MODE', 'COMPARE_REF_TO_TEXTURE'], ['COMPARE_FUNC', 'LEQUAL']]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}`], gl[w]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, mapaC, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const tekstura = (w, h, mip) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mip ? 4 : 1, gl.RGBA8, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
  const AW = 4096, AH = 2048, atlas = tekstura(AW, AH, true), miejsca = new Map(), polka = { x: 8, y: 8, h: 0 }; let brudny = false;
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  function wAtlasie(cv2) {                                 // [u0, v0, u1, v1] obrazu rośliny; wgrywa go przy pierwszym użyciu
    let m = miejsca.get(cv2); if (m) return m; if (polka.x + cv2.width + 8 > AW) { polka.x = 8; polka.y += polka.h + 8; polka.h = 0; } if (polka.y + cv2.height > AH) return null;
    gl.bindTexture(gl.TEXTURE_2D, atlas); gl.texSubImage2D(gl.TEXTURE_2D, 0, polka.x, polka.y, gl.RGBA, gl.UNSIGNED_BYTE, cv2); m = [polka.x / AW, polka.y / AH, (polka.x + cv2.width) / AW, (polka.y + cv2.height) / AH]; miejsca.set(cv2, m); polka.x += cv2.width + 8; polka.h = Math.max(polka.h, cv2.height); brudny = true; return m;
  }
  const kepy = Array.from({ length: 5 }, (_, n) => {       // kępy trawy: szare źdźbła, barwę nadaje grunt
    const c = document.createElement('canvas'); c.width = 48; c.height = 40; const g = c.getContext('2d'); g.lineCap = 'round';
    for (let k = 0; k < 13; k++) { const x = 24 + (Math.random() - 0.5) * 22, d = 13 + Math.random() * 20, w = (Math.random() - 0.5) * 17, j = 120 + Math.random() * 120, gr = g.createLinearGradient(0, 40, 0, 40 - d); gr.addColorStop(0, `rgb(${j * 0.45},${j * 0.45},${j * 0.4})`); gr.addColorStop(1, `rgb(${j},${j},${j * 0.86})`); g.strokeStyle = gr; g.lineWidth = 1.5 + Math.random() * 1.2; g.beginPath(); g.moveTo(x, 39); g.quadraticCurveTo(x, 39 - d * 0.6, x + w, 39 - d); g.stroke(); }
    if (n === 4) for (let k = 0; k < 5; k++) { g.fillStyle = k % 2 ? '#fff' : '#f2ead2'; g.beginPath(); g.arc(11 + Math.random() * 26, 7 + Math.random() * 13, 2.3, 0, 7); g.fill(); } return c;
  });

  // ---------- Kawałki terenu: siatka i rośliny, liczone raz ----------
  const bufor = (typ, d) => { const b = gl.createBuffer(); gl.bindBuffer(typ, b); gl.bufferData(typ, d, gl.STATIC_DRAW); return b; }, KR = N + 1, siatki = new Map();
  const idx = new Uint16Array(N * N * 6); for (let j = 0, n = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * KR + i; idx.set([a, a + 1, a + KR, a + 1, a + KR + 1, a + KR], n); n += 6; } const ebo = bufor(gl.ELEMENT_ARRAY_BUFFER, idx);
  const atryb = (l, w) => { const kr = l.reduce((a, b) => a + b, 0) * 4; let o = 0; l.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, kr, o); if (w) gl.vertexAttribDivisor(i, 1); o += n * 4; }); };
  const vaoObr = (b) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); atryb([3, 4, 4, 4], true); gl.bindVertexArray(null); return v; };
  function obrazRosliny(o) { const hd = roslina(o); if (hd) return [hd, o.rozm * 1.05 / ROSLINY_ZAPAS]; if (!roslinyObraz.naturalWidth) return null; return [sprite(o.t, o.z % 6), o.rozm * (o.t === 'palma' ? 1.05 : 1)]; }
  const blizej = (K) => { const d = (c) => Math.hypot(...K.map((v, n) => v * 255 - c[n])); return d([150, 122, 82]) < d(P.g.rosliny) * 0.85; };      // goła ziemia zamiast roślin planety
  function zbuduj(c) {                                     // c: kawałek z kawalek(), z listą obiektów
    const X0 = c.ci * KAW, Y0 = c.cj * KAW, H2 = new Float32Array((N + 3) * (N + 3)), w = []; let hMin = 1e9;
    for (let j = -1; j <= N + 1; j++) for (let i = -1; i <= N + 1; i++) { const q = wierzcholek(c.ci * N + i, c.cj * N + j); H2[(j + 1) * (N + 3) + i + 1] = q[2]; if (i >= 0 && j >= 0 && i <= N && j <= N) w.push(q); hMin = Math.min(hMin, q[2]); }
    const V = new Float32Array(KR * KR * 9), zielen = new Uint8Array(KR * KR); let trojw = 0;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const a = j * KR + i, q = w[a], h = (x, y) => H2[(j + y + 1) * (N + 3) + i + x + 1], dx = (h(1, 0) - h(-1, 0)) / (2 * G), dy = (h(0, 1) - h(0, -1)) / (2 * G), n = Math.hypot(dx, dy, 1);
      let [k, bm, , ud] = barwaKomorki(q[0], q[1], q[2], 0, 0); const br = ud ? biomZUdzialow(ud, los(SP + 57, c.ci * N + i, c.cj * N + j)) : bm; if (bm === 'woda') { const g = Math.min(1, -q[2] / 7); k = mieszaj([188, 172, 126], [52, 74, 74], g); } zielen[a] = br === 'laka' ? 2 : br === 'las' || br === 'bagno' ? 1 : 0;
      V.set([q[0] - X0, q[1] - Y0, q[2], k[0] / 241, k[1] / 241, k[2] / 241, -dx / n, -dy / n, 1 / n], a * 9);
    }
    const R = []; for (const o of c.obiekty) { const ob = obrazRosliny(o); if (!ob) return null; const u = wAtlasie(ob[0].cv); if (!u) continue; const im = ob[0], k = ob[1], drz = o.t === 'drzewo' || o.t === 'swierk' || o.t === 'palma'; R.push(o.x - X0, o.y - Y0, Math.max(0, o.h), im.cv.width * k, im.cv.height * k, im.ax / im.cv.width, im.ay / im.cv.height, ...u, 1, 1, 1, o.t === 'kamien' ? 0 : drz ? 2.6 : 1.2); } const nR = R.length / 15;
    if (P.rodzaj !== 1) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * KR + i, z = zielen[a]; if (!z) continue; const gi = c.ci * N + i, gj = c.cj * N + j; for (let q = 0; q < (z === 2 ? 5 : 3); q++) {
      const fx = los(SP + 47, gi * 9 + q, gj), fy = los(SP + 48, gi * 9 + q, gj), r = los(SP + 49, gi * 9 + q, gj), b = (n) => (V[a * 9 + n] * (1 - fx) + V[(a + 1) * 9 + n] * fx) * (1 - fy) + (V[(a + KR) * 9 + n] * (1 - fx) + V[(a + KR + 1) * 9 + n] * fx) * fy, K = [b(3), b(4), b(5)], h = b(2); if (h < 0.3 || blizej(K)) continue;      // goła ziemia bez trawy
      const u = wAtlasie(kepy[r > 0.975 ? 4 : Math.floor(r * 4)]), s1 = 0.34 + r * 0.36, f = 0.95; R.push(b(0), b(1), h, 48 * s1, 40 * s1, 0.5, 0.95, ...u, ...K.map((v) => Math.pow(v, 2.2) * f + 0.02), 0.9); trojw++;
    } }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const vb = bufor(gl.ARRAY_BUFFER, V); atryb([3, 3, 3]); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo); gl.bindVertexArray(null);
    const rb = bufor(gl.ARRAY_BUFFER, new Float32Array(R)); return { vao, vb, rb, rv: vaoObr(rb), nR, nT: trojw, hMin, X0, Y0, uzyty: 0 };
  }

  // ---------- Obrazy ruchome: rysowane co klatkę na płótno PL ----------
  const PL = document.createElement('canvas'); PL.width = 2048; PL.height = 2048; const gp = PL.getContext('2d'), plT = tekstura(2048, 2048, false), plB = gl.createBuffer(), plV = vaoObr(plB); let nPl = 0;
  function ruchome(lista, kx, ky, zk) {
    gp.setTransform(1, 0, 0, 1, 0, 0); gp.clearRect(0, 0, 2048, 2048); let x = 0, y = 0, hp = 0; const D = [];
    for (const o of lista) {
      if (!o.m) continue; const duzy = o === ladownik, pw = Math.ceil((duzy ? 1140 : 190) * zk), ph = Math.ceil((duzy ? 740 : 190) * zk), ax = duzy ? 0.45 : 0.5, ay = duzy ? 0.58 : 0.74; if (x + pw > 2048) { x = 0; y += hp; hp = 0; } if (y + ph > 2048) break;
      const [a, b] = iso(o.x, o.y, Math.max(0, o.h)), sx = a - kx + W / 2, sy = b - ky + H / 2; if (sx < -360 || sx > W + 360 || sy < -140 || sy > H + 360) continue;
      gp.save(); gp.beginPath(); gp.rect(x, y, pw, ph); gp.clip(); gp.setTransform(zk, 0, 0, zk, x + pw * ax - sx * zk, y + ph * ay - sy * zk); if (!duzy) { gp.fillStyle = 'rgba(6,8,6,.3)'; for (const r of [13, 9, 5]) { gp.beginPath(); gp.ellipse(sx, sy, r, r * 0.45, 0, 0, 7); gp.fill(); } }      // styk z ziemią: nogi są cieńsze niż punkt mapy cieni
      o.m(gp, sx, sy, o); gp.restore();
      D.push(o.x - kamera.x, o.y - kamera.y, Math.max(0, o.h), pw / zk, ph / zk, ax, ay, x / 2048, y / 2048, (x + pw) / 2048, (y + ph) / 2048, 1, 1, 1, 0); x += pw; hp = Math.max(hp, ph);
    }
    nPl = D.length / 15; gl.bindTexture(gl.TEXTURE_2D, plT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, PL); gl.bindBuffer(gl.ARRAY_BUFFER, plB); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(D), gl.DYNAMIC_DRAW);
  }

  // ---------- Światło: słońce według pory dnia, w nocy księżyc i lampy ----------
  const L3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), jedn = (v) => { const d = Math.hypot(...v); return v.map((q) => q / d); }, krzyz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  function swiatlo() {
    const f = fazaDnia(kamera.x), n = noc(kamera.x), a = (f - 0.25) * 2 * Math.PI, wys = Math.sin(a), nisko = Math.max(0, 1 - Math.max(0, wys) / 0.55), gw = P.g.swiatlo.map((v) => v / 255);
    const slon = jedn([Math.cos(a) * 0.95 - 0.25, -0.45, Math.max(0.34, wys * 1.05)]), ks = jedn([-0.6, -0.3, 0.75]), dir = n > 0.5 ? ks : slon, moc = n > 0.5 ? (n - 0.5) * 2 : 1 - n * 2;
    const kol = n > 0.5 ? [0.1, 0.14, 0.24] : L3([1.62, 1.52, 1.34], [1.9, 1.0, 0.5], nisko * 0.85).map((v, i) => v * (0.45 + 0.55 * gw[i])), nb = L3(L3([0.26, 0.33, 0.44], [0.3, 0.27, 0.33], nisko), [0.026, 0.036, 0.07], n), zm = L3([0.13, 0.12, 0.09], [0.012, 0.015, 0.022], n);
    return { dir, kol: kol.map((v) => v * moc), nb, zm, n };
  }
  function lampy(n, hk) {
    const l = []; const d = (x, y, h, r, k) => l.push([[x - kamera.x, y - kamera.y, Math.max(0, wysokosc(x, y)) - hk + h, r], k]);
    if (n > 0.02) { d(gracz.x, gracz.y, 2.2, 15, [1.5 * n, 1.25 * n, 0.85 * n]); d(ladownik.x + 5, ladownik.y + 7, 5, 24, [1.6 * n, 1.05 * n, 0.5 * n]); } const t = performance.now() / 1000;
    for (const z of MISJA.zlozaWokol(gracz.x, gracz.y, 70)) if (l.length < MAKS_L && MISJA.stan.znane.has(z.kl)) { const k = WALKA.KOLORY[z.kolor].kol, m = (0.5 + n * 1.5) * (0.9 + 0.12 * Math.sin(t * 2 + z.x)) / 255; d(z.x, z.y, 1.2, 6 + n * 5, k.map((v) => v * m)); } return l;
  }

  function rysuj(lista, kx, ky) {
    const t0 = performance.now(), w = cv.width, h = cv.height, hk = Math.max(0, wysokosc(kamera.x, kamera.y)); if (cvG.width !== w || cvG.height !== h) { cvG.width = w; cvG.height = h; }
    const zk = Z, ekr = [], pci = Math.floor(kamera.x / KAW), pcj = Math.floor(kamera.y / KAW), rogi = Math.min(6, Math.ceil(Math.max(W / A, H * 2 / A) / KAW / 1.4) + 1); let nowe = 0; s.trojkaty = 0;
    for (let a = -rogi; a <= rogi; a++) for (let b = -rogi; b <= rogi; b++) {
      const c = kawalki.get(`${pci + a},${pcj + b}`); if (!c) continue; const x = c.ox - kx + W / 2, y = c.oy - ky + H / 2; if (x > W + 260 || y > H + 420 || x + c.cv.width < -260 || y + c.cv.height < -200) continue;
      const kl = `${c.ci},${c.cj}`; let m = siatki.get(kl); if (!m) { if (nowe && performance.now() - t0 > 7) continue; m = zbuduj(c); nowe++; if (!m) continue; siatki.set(kl, m); } m.uzyty = klatka; ekr.push(m);
    }
    if (siatki.size > 260) for (const [k, m] of siatki) if (klatka - m.uzyty > 200) { gl.deleteVertexArray(m.vao); gl.deleteVertexArray(m.rv); gl.deleteBuffer(m.vb); gl.deleteBuffer(m.rb); siatki.delete(k); }
    if (brudny) { gl.bindTexture(gl.TEXTURE_2D, atlas); gl.generateMipmap(gl.TEXTURE_2D); brudny = false; } ruchome(lista, kx, ky, zk);
    const sw = swiatlo(), lm = lampy(sw.n, hk), zas = Math.max(60, Math.max(W / (A * Math.SQRT2), H / A) * 0.62), R = jedn([-sw.dir[1], sw.dir[0], 0]), U = krzyz(sw.dir, R), px = 2 * zas / CIEN, rowno = (v) => { const p = v[0] * kamera.x + v[1] * kamera.y; return p - Math.floor(p / px) * px; };
    const wspolne = ({ p, u }) => {
      gl.useProgram(p); const f4 = (n, ...v) => u[n] && gl.uniform4f(u[n], ...v), f3 = (n, v) => u[n] && gl.uniform3fv(u[n], v); f4('uS', A, B, 2 * zk / w, 2 * zk / h); gl.uniformMatrix3fv(u.uC, false, [R[0], U[0], sw.dir[0], R[1], U[1], sw.dir[1], R[2], U[2], sw.dir[2]]); f4('uCp', rowno(R), rowno(U), 1 / zas, 0);
      f3('uSl', sw.dir); f3('uSlK', sw.kol); f3('uNiebo', sw.nb); f3('uZiemia', sw.zm); if (u.uT) gl.uniform1f(u.uT, performance.now() / 1000 % 3600); if (u.uL) { const l = new Float32Array(MAKS_L * 4), k = new Float32Array(MAKS_L * 3); lm.forEach(([a, b], i) => { l.set(a, i * 4); k.set(b, i * 3); }); gl.uniform4fv(u.uL, l); gl.uniform3fv(u.uLk, k); } if (u.uM) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, mapaC); gl.uniform1i(u.uM, 1); gl.activeTexture(gl.TEXTURE0); }
    };
    const teren = (pr, tryb, l) => { for (const m of l) { gl.uniform3f(pr.u.uO, m.X0 - kamera.x, m.Y0 - kamera.y, -hk); if (pr.u.uW) gl.uniform2f(pr.u.uW, ((m.X0 % 1024) + 1024) % 1024, ((m.Y0 % 1024) + 1024) % 1024); gl.uniform1f(pr.u.uTryb, tryb); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0); s.trojkaty += idx.length / 3; } };
    const obrazy = (cienie) => {
      gl.uniform1f(PO.u.uCienie, cienie ? 1 : 0); gl.uniform4f(PO.u.uI, zk, 0, 0, 0); gl.bindTexture(gl.TEXTURE_2D, atlas);
      for (const m of ekr) { const n = cienie || zk < 0.45 ? m.nR : m.nR + m.nT; if (!n) continue; gl.uniform3f(PO.u.uO, m.X0 - kamera.x, m.Y0 - kamera.y, -hk); gl.bindVertexArray(m.rv); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); s.trojkaty += n * 2; }
      if (!nPl) return; gl.uniform4f(PO.u.uI, zk, 1, 0, 0); gl.uniform3f(PO.u.uO, 0, 0, -hk); gl.bindTexture(gl.TEXTURE_2D, plT); gl.bindVertexArray(plV); if (!cienie) { gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.enable(gl.BLEND); } gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nPl); if (!cienie) gl.disable(gl.BLEND);
    };
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, CIEN, CIEN); gl.clear(gl.DEPTH_BUFFER_BIT); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);
    wspolneBezCienia(PT); teren(PT, -1, ekr); wspolneBezCienia(PO); obrazy(true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.clearColor(0.02, 0.027, 0.04, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    wspolne(PT); teren(PT, 0, ekr); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); wspolne(PO);
    const [ga, gb] = iso(gracz.x, gracz.y, Math.max(0, wysokosc(gracz.x, gracz.y))), dg = [gracz.x - kamera.x, gracz.y - kamera.y, Math.max(0, wysokosc(gracz.x, gracz.y)) - hk]; gl.uniform4f(PO.u.uG, w / 2 + (ga - kx) * zk, h / 2 - (gb - ky - 18) * zk, -(dg[0] + dg[1]) * 0.0018 - dg[2] * 0.0015 - 0.0004, MISJA.stan.postac ? 1 : 0); obrazy(false);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); const mokre = ekr.filter((m) => m.hMin < 0.05); if (mokre.length) { gl.enable(gl.BLEND); gl.depthMask(false); wspolne(PW); gl.uniform3f(PW.u.uPl, 0.3, 0.66, 0.66); gl.uniform3f(PW.u.uGl, 0.05, 0.2, 0.34); teren(PW, 1, mokre); gl.depthMask(true); gl.disable(gl.BLEND); }
    gl.bindVertexArray(null); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(cvG, 0, 0); ctx.restore(); s.ms = s.ms * 0.9 + (performance.now() - t0) * 0.1;
    function wspolneBezCienia(pr) { const m = pr.u.uM; pr.u.uM = null; wspolne(pr); pr.u.uM = m; if (m) gl.uniform1i(m, 1); }
  }
  return Object.assign(s, { rysuj, siatki, gl });
})();
