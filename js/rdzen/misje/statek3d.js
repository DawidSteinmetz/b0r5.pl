// Statki w pełnym 3D i wspólny rdzeń brył z kodu. BRYLY3D: narzędzia siatki, faktury i światło shadera, kamera i słońce.
// Używa go też wnetrze3d.js (piętra Śledztw), więc ściany i meble mają tę samą blachę, brud i światło co kadłuby Desantu i wypraw.
globalThis.BRYLY3D = (() => {
  const PANEL = 0, WALEC = 1, GLADKI = 2, SZYBA = 3, CIEPLE = 4, BLEKIT = 5, KRATA = 6, RAMPA = 7;
  const odejm = (a, b) => a.map((v, i) => v - b[i]), kros = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], skal = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], jedn = (v) => { const d = Math.hypot(...v) || 1; return v.map((q) => q / d); };
  // Nowa siatka: B to narzędzia dla opisu, wez() oddaje wierzchołki (po 12 liczb: położenie, normalna, barwa, materiał, część, długość łuku).
  function siatka(barwy = {}, ziarno = 7) {
    let D = [];
    const wierz = (p, n, k, mat, cz, w = 0) => D.push(...p, ...n, ...k, mat, cz, w);
    function sciana(p, srodek, k, mat, cz, doSrodka = false) {      // czworokąt z normalną na zewnątrz bryły o podanym środku
      let n = jedn(kros(odejm(p[1], p[0]), odejm(p[2], p[0]))); if (!skal(n, n)) n = jedn(kros(odejm(p[2], p[0]), odejm(p[3], p[0])));
      const s = [0, 1, 2].map((i) => (p[0][i] + p[1][i] + p[2][i] + p[3][i]) / 4); if ((skal(n, odejm(s, srodek)) < 0) !== doSrodka) n = n.map((v) => -v); for (const i of [0, 1, 2, 0, 2, 3]) wierz(p[i], n, k, mat, cz);
    }
    function osiem(p, k = B.SZARY, mat = PANEL, cz = 0, o = {}) {      // p: 4 punkty dołu i 4 góry w tej samej kolejności
      const s = [0, 1, 2].map((i) => p.reduce((a, v) => a + v[i], 0) / 8);
      sciana([p[4], p[5], p[6], p[7]], s, o.gora || k, mat, cz); sciana([p[0], p[1], p[2], p[3]], s, k, mat, cz); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; sciana([p[i], p[j], p[j + 4], p[i + 4]], s, k, mat, cz); }
    }
    const prost = ([f0, f1, s0, s1, z]) => [[f0, s0, z], [f1, s0, z], [f1, s1, z], [f0, s1, z]];
    const klin = (a, b, ...r) => osiem([...prost(a), ...prost(b)], ...r), pud = (f0, f1, s0, s1, z0, z1, ...r) => klin([f0, f1, s0, s1, z0], [f0, f1, s0, s1, z1], ...r);
    // Bryła obrotowa wzdłuż f: prof to [f, promień]; gładkie normalne z pochylenia profilu.
    function toczone(s, z, prof, k = B.SZARY, mat = WALEC, n = 28, cz = 0) {
      for (let i = 1; i < prof.length; i++) {
        const [f0, r0] = prof[i - 1], [f1, r1] = prof[i], nf = -(r1 - r0), nr = f1 - f0, d = Math.hypot(nf, nr) || 1, kier = nr < 0 ? -1 : 1;
        for (let j = 0; j < n; j++) { const q = [[f0, r0, j], [f1, r1, j], [f1, r1, j + 1], [f0, r0, j + 1]].map(([f, r, m]) => { const a = m / n * 2 * Math.PI; return [[f, s + Math.cos(a) * r, z + Math.sin(a) * r], [nf / d * kier, Math.cos(a) * nr / d * kier, Math.sin(a) * nr / d * kier], a * Math.max(r0, r1)]; }); for (const m of [0, 1, 2, 0, 2, 3]) wierz(q[m][0], q[m][1], k, mat, cz, q[m][2]); }
      }
    }
    function rura(a, b, r, k = B.CIEMNY, cz = 0, n = 8, r2 = r) {
      const o = jedn(odejm(b, a)), u = jedn(kros(o, Math.abs(o[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])), v = kros(o, u), pkt = (c, R, j) => { const q = j / n * 2 * Math.PI, e = [0, 1, 2].map((i) => u[i] * Math.cos(q) + v[i] * Math.sin(q)); return [c.map((w, i) => w + e[i] * R), e]; };
      for (let j = 0; j < n; j++) { const q = [pkt(a, r, j), pkt(b, r2, j), pkt(b, r2, j + 1), pkt(a, r, j + 1)]; for (const m of [0, 1, 2, 0, 2, 3]) wierz(q[m][0], q[m][1], k, GLADKI, cz); }
      for (const [c, R, z] of [[a, r, -1], [b, r2, 1]]) for (let j = 0; j < n; j++) for (const p of [c, pkt(c, R, j)[0], pkt(c, R, j + 1)[0]]) wierz(p, o.map((w) => w * z), k, GLADKI, cz);
    }
    // Narzędzia dla opisu statku: bryły, materiały i barwy. los(): stałe ziarno, więc drobiazgi leżą zawsze w tych samych miejscach.
    const B = { PANEL, WALEC, GLADKI, SZYBA, CIEPLE, BLEKIT, KRATA, RAMPA, SZARY: [0.385, 0.415, 0.435], JASNY: [0.45, 0.475, 0.485], CIEMNY: [0.2, 0.21, 0.22], OLIWKA: [0.46, 0.455, 0.345], RDZA: [0.4, 0.29, 0.2],
      sciana, osiem, klin, pud, toczone, rura, wierz, los: () => (ziarno = (ziarno * 16807) % 2147483647) / 2147483647, ...barwy };
    return { B, get ile() { return D.length / 12; }, get D() { return D; }, wez() { const a = new Float32Array(D); D = []; return a; } };
  }
  // Kawałki GLSL wspólne dla kadłubów i wnętrz. PANEL: płyty blachy z rowkami, nitami i przetarciami (uv w jednostkach modelu, fw: ile ich ma piksel).
  const GLSL = {
    SZUM: `float h1(vec2 p){ p = fract(p * vec2(.1031, .1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float szum(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1,0)), f.x), mix(h1(i + vec2(0,1)), h1(i + vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ return szum(p) * .55 + szum(p * 2.3 + 7.) * .3 + szum(p * 5.1 + 3.) * .15; }`,
    PANEL: (lata) => `    float rz = floor(uv.y / 1.9), prz = h1(vec2(rz, 3.)) * 2., sz = 2.2 + h1(vec2(rz, 9.)) * 1.8, kol = floor((uv.x + prz) / sz); vec2 id = vec2(kol, rz), c = vec2(mod(uv.x + prz, sz), mod(uv.y, 1.9)), w = vec2(sz, 1.9); float r = h1(id + 5.);
    if (r > .55) { float pol = w.x * (.35 + .3 * h1(id)); if (c.x < pol) w.x = pol; else { c.x -= pol; w.x -= pol; id.x += .5; } r = h1(id * 2. + 1.); }
    vec2 b = min(c, w - c); float d = min(b.x, b.y), gr = max(.03, fw * .6), cienko = clamp(.045 / fw, .35, 1.), rowek = 1. - smoothstep(gr * .5, gr * 1.6, d), kraw = smoothstep(gr * 4.5, gr * 1.8, d) * (1. - rowek);
    k *= .93 + .13 * h1(id + 11.); if (h1(id + 21.) > .9) k = mix(k, ${lata || 'vec3(.47, .46, .35)'}, .7); if (h1(id + 31.) > .93) k = mix(k, vec3(.32, .34, .36), .6);
    float zn = smoothstep(.35, .75, fbm(uv * 1.7 + id)); k = mix(k, k * 1.28 + .03, kraw * (.1 + .5 * zn) * cienko); k *= 1. - .58 * rowek * cienko; blask = .2 * (1. - rowek);
    vec2 nit = abs(fract(c / .4) - .5) * .4; if (fw < .06 && d < .16 && d > .07) k *= 1. - .25 * (1. - smoothstep(.02, .035, length(nit)));`,
    KRATA: `if (m == 6) { vec2 g = abs(fract(uv * vec2(1.5, 2.2)) - .5); float kr = step(.4, max(g.x, g.y)); k = mix(vec3(.05, .07, .08) + vec3(.05, .2, .26) * step(.75, h1(floor(uv * vec2(1.5, 2.2)))), vec3(.36, .38, .39), kr); }`,
    BRUD: (rdza, sadza) => `float b = fbm(uv * vec2(.9, .55) + 13.), zac = fbm(vec2(uv.x * 3.2, uv.y * .35) + 40.); k *= .82 + .36 * b; k = mix(k, vec3(.33, .2, .12), smoothstep(.6, .82, zac) * ${rdza || '.5'} * (1. - q.z * .6)); k = mix(k, vec3(.36, .31, .23), smoothstep(2.6, .2, v_p.z) * .38 * (m == 7 ? 0. : 1.)); ${sadza || ''}`,
    CIEN: (rozm) => `for (int i = 0; i < 4; i++) c += texture(uMapa, vec3(sm.xy + (vec2(i & 1, i >> 1) - .5) * 1.4 / ${rozm}, sm.z - .0016 - .003 * (1. - ndl))); c *= .25;`,
    SWIATLO: `vec3 slonce(vec3 k, vec3 n, float ndl, float c, float sp, float bl, float z){ vec3 niebo = mix(vec3(.30, .28, .25), vec3(.50, .55, .62), n.z * .5 + .5) * mix(.7, 1., smoothstep(1.2, 4., z)); return k * (niebo + vec3(1.16, 1.08, .96) * ndl * c * .92) + vec3(1., .96, .88) * sp * c * bl; }`,
  };
  const SW = jedn([-0.5, 0.2, 0.86]);                     // słońce z lewej u góry ekranu, jak na obrazach roślin
  const PZ = 12 * Math.SQRT2 * Math.cos(Math.PI / 6), OKO = jedn([0.6124, 0.6124, 0.5]);
  function program(gl, ws, fs, nazwy) {
    const prog = gl.createProgram(), U = {}; for (const [t, s] of [[gl.VERTEX_SHADER, ws], [gl.FRAGMENT_SHADER, fs]]) { const q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q); if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(q)); gl.attachShader(prog, q); } gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    for (const n of nazwy) U[n] = gl.getUniformLocation(prog, n); return { prog, U };
  }
  function bufor(gl, d) { const vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 48, i * 12); } return { vao, b, ile: d.length / 12 }; }
  // Mapa cienia i pusta tekstura, która stoi w jej miejscu podczas zapisu (inaczej czyta się to, co się pisze).
  function mapaCienia(gl, w, h = w) {
    const mapa = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, mapa); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    const pusta = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, pusta); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 1, 1); for (const [a, b] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, mapa, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return { mapa, pusta, fbo };
  }
  return { siatka, GLSL, SW, PZ, OKO, jedn, kros, program, bufor, mapaCienia };
})();

// Statki w pełnym 3D: siatka z kodu, WebGL 2, rzut taki jak iso() terenu. Ten sam model stoi na ziemi, leci i widać go w lornetce.
// ZROB_STATEK3D(opis) to wspólny silnik: shader, cień, obraz z pamięci, kolizje kadłuba, droga dookoła do trapu i wysokość stopy na trapie.
// Z niego powstają kurier wypraw (STATEK3D, niżej) i Sentinel Desantu (sentinel3d.js), więc oba statki wyglądają i działają tak samo.
// Układ statku: f do dziobu, s na prawą burtę, z w górę, w jednostkach modelu; SKALA robi z nich metry świata. Kąt kat: kierunek dziobu w świecie.
// Bez WebGL 2 gotowy() jest fałszem.
// opis: { SKALA, PODLOGA, TYL (zawias trapu), DRZWI, TRAP (długość), WNETRZE, STOPA (koniec trapu na ziemi), BIODRO, NOGI, OBRYS, NAROZNIKI, BRYLA,
//   zbuduj(B) (siatka z narzędzi B), kurs(x, y), statek() (gdzie stoi: {x, y, h, wlocie}), probki (punkty brzucha), zasieg, otwor (połowa szerokości wejścia),
//   glsl: { blekit, sadza, lata, rdza }, dysze (płomień w locie), skrzydla: [zawias s, zawias z] dla części 6 (lewe) i 7 (prawe) }
globalThis.ZROB_STATEK3D = (opis) => {
  const { SKALA, PODLOGA, TYL, DRZWI, TRAP, WNETRZE, STOPA, BIODRO, NOGI, OBRYS, NAROZNIKI, BRYLA } = opis;
  const PX = 12 * Math.SQRT2, PZ = PX * Math.cos(Math.PI / 6);      // px na metr w poziomie (w osi ekranu) i w pionie przy kamerze 30°
  const WYS = SKALA * PZ / 11;                            // jednostka modelu w pionie to tyle metrów wysokości terenu (B = 11 px)
  const G = opis.glsl || {}, f2 = (v) => Number(v).toFixed(2), SKRZ = opis.skrzydla || [0, 0];

  // ---------- Siatka ----------
  const { GLSL, SW, OKO, jedn, kros, program, bufor, mapaCienia } = BRYLY3D;
  function zbuduj() { const s = BRYLY3D.siatka(opis.barwy, opis.ziarno || 7); opis.zbuduj(s.B); return s.wez(); }

  // ---------- WebGL ----------
  // Części (cz): 0 kadłub, 1 trap (zawias w f = TYL, z = PODLOGA), 2–5 golenie, 6 i 7 lewe i prawe skrzydło składane na zawiasie wzdłuż f.
  const WS = `#version 300 es
precision highp float; layout(location=0) in vec3 a_p; layout(location=1) in vec3 a_n; layout(location=2) in vec3 a_k; layout(location=3) in vec3 a_m;
uniform mat3 uR, uV, uS; uniform vec4 uK; uniform vec4 uNogi; uniform vec3 uTrap; uniform vec4 uCien; uniform highp int uTryb; uniform float uSkrz;
out vec3 v_p, v_n, v_k, v_w, v_s; flat out vec2 v_m; out float v_l;
void main(){ vec3 p = a_p, n = a_n; int cz = int(a_m.y + .5);
  if (cz == 1) { float al = mix(1.5708, -uTrap.y, uTrap.x), L = mix(${f2(DRZWI)}, ${f2(TRAP)}, uTrap.x); vec2 d = vec2(-cos(al), sin(al)), g = vec2(sin(al), cos(al)); p = vec3(${f2(TYL)} + d.x * a_p.x * L + g.x * a_p.z, a_p.y, ${f2(PODLOGA)} + d.y * a_p.x * L + g.y * a_p.z); n = vec3(d.x * a_n.x + g.x * a_n.z, a_n.y, d.y * a_n.x + g.y * a_n.z); v_p = vec3(a_p.x * L, a_p.y, a_p.z); }
  else if (cz >= 6) { float st = cz == 6 ? -1. : 1., a = st * uSkrz, c = cos(a), s = sin(a); vec2 d = vec2(p.y - st * ${f2(SKRZ[0])}, p.z - ${f2(SKRZ[1])}); p.yz = vec2(st * ${f2(SKRZ[0])} + d.x * c - d.y * s, ${f2(SKRZ[1])} + d.x * s + d.y * c); n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c); v_p = a_p; }
  else { if (cz > 1) p.z = ${f2(BIODRO)} - (${f2(BIODRO)} - p.z) * uNogi[cz - 2]; v_p = p; }
  vec3 w = uR * p; v_w = w; v_n = uR * n; v_k = a_k; v_m = a_m.xy; v_l = a_m.z; v_s = uS * w; gl_PointSize = 1.;
  if (uTryb == 1) { gl_Position = vec4(v_s.xy, v_s.z, 1.); return; }
  if (uTryb == 2) w = vec3(w.xy - uCien.xy * (w.z + uCien.z), uCien.w);
  vec3 e = uV * w; gl_Position = vec4(e.x * uK.x + uK.z, e.y * uK.y + uK.w, -e.z / 70., 1.); }`;
  const FS = `#version 300 es
precision highp float; in vec3 v_p, v_n, v_k, v_w, v_s; flat in vec2 v_m; in float v_l; out vec4 o;
uniform highp int uTryb; uniform vec3 uL, uOko, uBarwa; uniform float uProg, uMoc, uSwiatlo; uniform highp sampler2DShadow uMapa;
${GLSL.SZUM}
${GLSL.SWIATLO}
void main(){
  if (uTryb == 1) { o = vec4(1.); return; } if (uTryb == 2) { o = vec4(0., 0., 0., 1.); return; }
  if (v_w.x + v_w.y < uProg) discard;
  vec3 n = normalize(v_n), q = abs(normalize(cross(dFdx(v_p), dFdy(v_p)))); int m = int(v_m.x + .5); vec3 k = v_k;
  vec2 uv = m == 1 ? vec2(v_p.x, v_l) : q.z > .62 ? v_p.xy : q.y > q.x ? v_p.xz : v_p.yz; float blask = .12;
  float fw = max(length(fwidth(uv)), .001);
  if (m == 5) { ${G.blekit || ''} o = vec4(k * 1.1, 1.); return; }
  if (m == 0 || m == 1) {
${GLSL.PANEL(G.lata)}
  }
  ${GLSL.KRATA}
  if (m == 7) { float p = abs(fract(v_p.x * 2.4) - .5); k *= .72 + .4 * smoothstep(.05, .16, p); if (abs(v_p.y) > ${f2((opis.otwor || 1.65) - 0.3)}) k = mix(vec3(.72, .55, .18), vec3(.13), step(.5, fract((v_p.x + v_p.y * 2.) * 1.3))); }
  if (m != 3 && m != 4) {                                                     // brud: zacieki, rdza, sadza przy silniku i kurz od ziemi
    ${GLSL.BRUD(G.rdza, G.sadza)}
  }
  vec3 sm = v_s * .5 + .5; float ndl = max(dot(n, uL), 0.), c = 0.; ${GLSL.CIEN('1024.')}
  vec3 pol = normalize(uL + uOko); float sp = pow(max(dot(n, pol), 0.), m == 3 ? 60. : 22.);
  vec3 kol = slonce(k, n, ndl, c, sp, m == 3 ? .9 : blask, v_p.z);
  if (m == 3) kol += vec3(.5, .3, .12) * (.35 + .5 * fbm(v_p.yz * 1.4 + v_p.x)) * uSwiatlo;
  if (m == 4) kol = k * (.5 + .75 * smoothstep(${f2(TYL - 0.4)}, ${f2(TYL + 5)}, v_p.x) + .25 * n.z) * uSwiatlo;
  if (m == 7 || (v_p.x < ${f2(TYL + 0.4)} && v_p.x > ${f2(TYL - 0.4)} && abs(v_p.y) < ${f2((opis.otwor || 1.65) + 0.65)})) kol += k * vec3(1., .66, .34) * .34 * uSwiatlo * smoothstep(5., .5, m == 7 ? v_p.x : 0.);
  o = vec4(pow(kol, vec3(.92)) * uBarwa, 1.); }`;
  let gl = null, cv = null, prog, U = {}, ile = 0, mapa = null, fbo = null, stanGL = 0, mapaKl = '', vao, mapaPr;      // stanGL: 0 nie próbowano, 1 działa, -1 brak
  function start() {
    if (stanGL) return stanGL > 0; stanGL = -1;
    try {
      cv = document.createElement('canvas'); gl = cv.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true }); if (!gl) return false;
      ({ prog, U } = program(gl, WS, FS, ['uR', 'uV', 'uS', 'uK', 'uNogi', 'uTrap', 'uCien', 'uTryb', 'uL', 'uOko', 'uProg', 'uMoc', 'uSwiatlo', 'uMapa', 'uBarwa', 'uSkrz']));
      ({ vao, ile } = bufor(gl, zbuduj())); ({ mapa, pusta: mapaPr, fbo } = mapaCienia(gl, 1024));
      gl.enable(gl.DEPTH_TEST); cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stanGL = -1; }); cv.addEventListener('webglcontextrestored', () => { stanGL = 0; mapaKl = ''; postoj = null; bok.clear(); }); stanGL = 1;
    } catch (e) { console.warn('Statek 3D niedostępny, zostaje obraz.', e); stanGL = -1; }
    return stanGL > 0;
  }
  // Obrót: kurs, dziób w górę, przechył na prawą burtę. Macierze trzymane kolumnami, jak chce WebGL.
  function obrot({ kat = 0, dziob = 0, przechyl = 0 }) {
    const c = Math.cos(kat), s = Math.sin(kat), cd = Math.cos(dziob), sd = Math.sin(dziob), cp = Math.cos(przechyl), sp = Math.sin(przechyl);
    const kol = (f, b, z) => { const b1 = b * cp + z * sp, z1 = -b * sp + z * cp, f2 = f * cd - z1 * sd, z2 = f * sd + z1 * cd; return [f2 * c - b1 * s, f2 * s + b1 * c, z2]; }; return [...kol(1, 0, 0), ...kol(0, 1, 0), ...kol(0, 0, 1)];
  }
  const razy = (m, x, y, z) => [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z];
  const SKOS = [12, 6, 0.6124, -12, 6, 0.6124, 0, -PZ, 0.5];      // rzut terenu: ekran x, ekran y (w dół), bliskość kamery
  function ramka(R, V, sk, dol = 0) {                      // prostokąt ekranu zajęty przez statek, w px sceny względem punktu postoju
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const f of BRYLA.slice(0, 2)) for (const s of BRYLA.slice(2, 4)) for (const z of BRYLA.slice(4)) { const [x, y] = razy(V, ...razy(R, f, s, z)); a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y); } return [a * sk - 3, b * sk - 3, c * sk + 3, d * sk + 3 + dol];
  }
  const wal4 = (l) => new Float32Array(l);
  // Skrzydła: st.skrzydla 1 = złożone na postoju (kąt z opisu), 0 = rozłożone w locie.
  const katSkrzydel = (st) => (opis.katSkrzydel ? opis.katSkrzydel(st.skrzydla ?? 1) : 0);
  // Rysuje statek na wspólnym płótnie WebGL: r to prostokąt ekranu (px sceny), gest to piksele płótna na piksel sceny. Zwraca [płótno, sx, sy, sw, sh].
  function maluj(st, V, oko, r, sk, gest, tryb = 0, prog1 = -1e4) {
    const R = obrot(st), w = Math.max(1, Math.ceil((r[2] - r[0]) * gest)), h = Math.max(1, Math.ceil((r[3] - r[1]) * gest)); if (cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h); }
    gl.useProgram(prog); gl.bindVertexArray(vao); gl.uniformMatrix3fv(U.uR, false, wal4(R)); gl.uniform4fv(U.uNogi, wal4(st.nogi || [1, 1, 1, 1])); gl.uniform3f(U.uTrap, st.trap ?? 1, st.spad ?? 0.33, 0); gl.uniform3f(U.uL, ...SW); gl.uniform3f(U.uOko, ...oko); gl.uniform1f(U.uMoc, st.moc || 0); gl.uniform1f(U.uSwiatlo, st.swiatlo ?? 1); gl.uniform1i(U.uMapa, 0); gl.uniform3f(U.uBarwa, ...(st.barwa || [1, 1, 1])); gl.uniform1f(U.uSkrz, katSkrzydel(st));
    const b = jedn(kros(SW, [0, 0, 1])), g = kros(b, SW), S = [b[0] / 22, g[0] / 22, -SW[0] / 40, b[1] / 22, g[1] / 22, -SW[1] / 40, b[2] / 22, g[2] / 22, -SW[2] / 40]; gl.uniformMatrix3fv(U.uS, false, wal4(S));
    const kl = [...R, st.trap, st.spad, st.skrzydla, ...(st.nogi || [])].map((v) => (v ?? 9).toFixed(3)).join(); if (tryb === 0 && kl !== mapaKl) { mapaKl = kl; gl.bindTexture(gl.TEXTURE_2D, mapaPr); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, 1024, 1024); gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniform1i(U.uTryb, 1); gl.drawArrays(gl.TRIANGLES, 0, ile); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
    gl.bindTexture(gl.TEXTURE_2D, mapa); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const kx = 2 * sk / (r[2] - r[0]), ky = -2 * sk / (r[3] - r[1]); gl.uniform4f(U.uK, kx, ky, -1 - 2 * r[0] / (r[2] - r[0]), 1 + 2 * r[1] / (r[3] - r[1])); gl.uniformMatrix3fv(U.uV, false, wal4(V)); gl.uniform1i(U.uTryb, tryb); gl.uniform1f(U.uProg, prog1); if (tryb === 2) gl.uniform4f(U.uCien, SW[0] / SW[2], SW[1] / SW[2], st.unos || 0, -(st.grunt || 0)); gl.drawArrays(gl.TRIANGLES, 0, ile);
    return [cv, 0, cv.height - h, w, h, w / gest, h / gest];
  }
  // Cień na ziemi: ta sama siatka rzucona na grunt, rozmyta tym mocniej, im wyżej leci statek. unos w metrach modelu.
  const cienCv = document.createElement('canvas');
  function cien(st, sk, gest, unos = 0, mgla2 = 0) {
    const R = obrot(st), w = [1e9, 1e9, -1e9, -1e9], e = 14; for (const f of BRYLA.slice(0, 2)) for (const s of BRYLA.slice(2, 4)) for (const z of [0, 8]) { const p = razy(R, f, s, z), q = p[2] + unos, x = p[0] - SW[0] / SW[2] * q, y = p[1] - SW[1] / SW[2] * q, a = (x - y) * 12 * sk, b = (x + y) * 6 * sk; w[0] = Math.min(w[0], a - e); w[1] = Math.min(w[1], b - e); w[2] = Math.max(w[2], a + e); w[3] = Math.max(w[3], b + e); }
    const [c, sx, sy, sw, sh] = maluj({ ...st, unos }, SKOS, OKO, w, sk, gest, 2); if (cienCv.width < sw || cienCv.height < sh) { cienCv.width = Math.max(cienCv.width, sw); cienCv.height = Math.max(cienCv.height, sh); } const g = cienCv.getContext('2d'); g.clearRect(0, 0, cienCv.width, cienCv.height); g.filter = `blur(${((2 + mgla2) * gest).toFixed(1)}px)`; g.drawImage(c, sx, sy, sw, sh, 0, 0, sw, sh); g.filter = 'none'; w[2] = w[0] + sw / gest; w[3] = w[1] + sh / gest; return [cienCv, 0, 0, sw, sh, w];
  }

  // ---------- Statek w scenie ----------
  const L = opis.statek;
  const kurs = opis.kurs;
  const naSwiat = (f0, s0, q = L(), k = kurs(q.x, q.y), f = f0 * SKALA, s = s0 * SKALA) => [q.x + f * Math.cos(k) - s * Math.sin(k), q.y + f * Math.sin(k) + s * Math.cos(k)];
  const naStatek = (x, y, q = L(), k = kurs(q.x, q.y)) => { const a = (x - q.x) / SKALA, b = (y - q.y) / SKALA; return [a * Math.cos(k) + b * Math.sin(k), -a * Math.sin(k) + b * Math.cos(k)]; };
  const hGr = (x, y) => Math.max(0, wysokosc(x, y));
  // Wysokość, na której stoi statek: brzuch nie wchodzi w ziemię, resztę dobierają golenie.
  function podstawa(x, y) { let h = hGr(x, y); for (const [f, s] of opis.probki) h = Math.max(h, hGr(...naSwiat(f, s, { x, y })) - 1.4); return h; }
  function postawa() {                                     // golenie i trap do gruntu pod nimi
    const q = L(); if (postoj && postoj.x === q.x && postoj.y === q.y && postoj.h === q.h) return postoj; const pod = (f, s) => (hGr(...naSwiat(f, s)) - q.h) / WYS;
    const st = { x: q.x, y: q.y, h: q.h, kat: kurs(q.x, q.y), nogi: NOGI.map(([f, s]) => Math.max(0.45, Math.min(1.9, (BIODRO - pod(f, s)) / BIODRO))), spad: Math.asin(Math.max(0.05, Math.min(0.62, (PODLOGA - 0.12 - pod(STOPA + 1.4, 0)) / TRAP))), trap: 1, skrzydla: 1, obraz: null, gest: 0 }; postoj = st; return st;
  }
  let postoj = null;
  const gotowy = () => start();
  function rysuj(g, x, y, zmiana) {                        // na postoju: obraz i cień z pamięci, dopóki nic się nie rusza. zmiana: { trap, skrzydla } (Desant)
    const st = postawa(); if (zmiana) Object.assign(st, zmiana); const a = Math.min(3, Math.max(0.5, g.getTransform().a)), gest = Math.ceil(a * 4) / 4, kl = `${gest}|${st.trap.toFixed(2)}|${(st.skrzydla ?? 1).toFixed(2)}`;
    if (st.kl !== kl) { st.kl = kl; const r = ramka(obrot(st), SKOS, SKALA), m = maluj(st, SKOS, OKO, r, SKALA, gest), o = st.obraz ||= document.createElement('canvas'); o.width = m[3]; o.height = m[4]; o.getContext('2d').drawImage(m[0], m[1], m[2], m[3], m[4], 0, 0, m[3], m[4]); st.r = [r[0], r[1], r[0] + m[5], r[1] + m[6]]; const c = cien(st, SKALA, 0.6), q = st.cien ||= document.createElement('canvas'); q.width = c[3]; q.height = c[4]; q.getContext('2d').drawImage(c[0], 0, 0, c[3], c[4], 0, 0, c[3], c[4]); st.cr = c[5]; }
    const r = st.r, c = st.cr; g.save(); g.imageSmoothingQuality = 'high'; g.globalAlpha = 0.46; g.drawImage(st.cien, x + c[0], y + c[1], c[2] - c[0], c[3] - c[1]); g.globalAlpha = 1; g.drawImage(st.obraz, x + r[0], y + r[1], r[2] - r[0], r[3] - r[1]); g.restore();
  }
  // Statek w locie na płótnie o układzie 1:1. unos w px ekranu, sk: skala sceny.
  function rysujLot(g, x, y, sk0, st, unos) {
    const sk = sk0 * SKALA;
    const u = unos / (PZ * sk), c = cien(st, sk, 0.5, u, Math.min(10, u * 0.7)), q = c[5]; g.save(); g.globalAlpha = 0.44 * (1 - Math.min(0.55, u * 0.04)); g.drawImage(c[0], 0, 0, c[3], c[4], x + q[0], y + q[1], q[2] - q[0], q[3] - q[1]); g.globalAlpha = 1;
    const R = obrot(st), r = ramka(R, SKOS, sk), m = maluj(st, SKOS, OKO, r, sk, sk < 0.6 ? 2 : 1); g.imageSmoothingQuality = 'high'; g.drawImage(m[0], m[1], m[2], m[3], m[4], x + r[0], y - unos + r[1], m[5], m[6]);
    if (st.moc > 0.02) { g.globalCompositeOperation = 'lighter'; for (const [f, s, z, R2] of opis.dysze || []) { const p = razy(R, f, s, z), e = razy(SKOS, ...p), px = x + e[0] * sk, py = y - unos + e[1] * sk, v = R2 * PX * sk * (0.7 + st.moc * 0.8 + Math.sin(performance.now() / 40) * 0.05), gr = g.createRadialGradient(px, py, 0, px, py, v); gr.addColorStop(0, `rgba(150,215,255,${0.75 * st.moc})`); gr.addColorStop(0.3, `rgba(70,150,255,${0.36 * st.moc})`); gr.addColorStop(1, 'rgba(40,90,220,0)'); g.fillStyle = gr; g.fillRect(px - v, py - v, v * 2, v * 2); } } g.restore();
  }
  // Ktoś za kadłubem, na trapie albo w ładowni: rysunek r(g, x, y, o), z którego znika to, co zasłania statek. widac: ile z zasłoniętej części zostaje.
  const tmp = document.createElement('canvas'), Z = opis.zasieg || [-22, 20, -14, 21];
  // Maski zasłaniania całego kadłuba dla progów głębokości co 0,3 m: tłum przy trapie korzysta z gotowych zamiast rysować kadłub dla każdej osoby.
  const maski = new Map(); let maskiKl = '';
  function maska(st, a, prog, R) {
    if (!st.r) return maluj(st, SKOS, OKO, R, SKALA, a, 0, prog);
    const kl = st.kl + '|' + a.toFixed(2), kr = 0.3 / SKALA, n = Math.round(prog / kr); if (kl !== maskiKl) { maskiKl = kl; maski.clear(); }
    let c = maski.get(n);
    if (c) { maski.delete(n); maski.set(n, c); } else {
      const m = maluj(st, SKOS, OKO, st.r, SKALA, a, 0, n * kr); if (maski.size >= Math.max(6, Math.floor(3e7 / (m[3] * m[4])))) maski.delete(maski.keys().next().value);
      c = document.createElement('canvas'); c.width = m[3]; c.height = m[4]; c.getContext('2d').drawImage(m[0], m[1], m[2], m[3], m[4], 0, 0, m[3], m[4]); maski.set(n, c);
    }
    return [c, (R[0] - st.r[0]) * a, (R[1] - st.r[1]) * a, Math.ceil((R[2] - R[0]) * a), Math.ceil((R[3] - R[1]) * a)];
  }
  function zaslon(g, x, y, o, r, widac = 0.25) {
    const q = L(), [f, s] = naStatek(o.x, o.y); if (!gotowy() || q.wlocie || f < Z[0] || f > Z[1] || s < Z[2] || s > Z[3]) { r(g, x, y, o); return; }
    const st = postawa(); if (st.maxK === undefined) st.maxK = Math.max(...[BRYLA[0], BRYLA[1]].flatMap((f) => [BRYLA[2], BRYLA[3]].map((s) => { const p = naSwiat(f, s); return p[0] + p[1]; })));
    if (o.x + o.y > st.maxK + 0.3) { r(g, x, y, o); return; }      // bliżej kamery niż cały kadłub: nic go nie zasłania
    const a = Math.min(3, Math.max(0.5, g.getTransform().a)), [bx, by] = iso(q.x, q.y, q.h), [ox, oy] = iso(o.x, o.y, Math.max(0, o.h)), dx = ox - bx, dy = oy - by, R = [dx - 60, dy - 92, dx + 60, dy + 34], k = [-60, -92, 120, 126];
    if (R[2] < st.r?.[0] || R[0] > st.r?.[2] || R[3] < st.r?.[1] || R[1] > st.r?.[3]) { r(g, x, y, o); return; }
    const w = Math.ceil(k[2] * a), h = Math.ceil(k[3] * a); if (tmp.width !== w || tmp.height !== h) { tmp.width = w; tmp.height = h; } const t = tmp.getContext('2d'); t.setTransform(1, 0, 0, 1, 0, 0); t.globalAlpha = 1; t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, w, h); t.setTransform(a, 0, 0, a, -(x + k[0]) * a, -(y + k[1]) * a); r(t, x, y, o);
    const m = maska(st, a, (o.x - q.x + o.y - q.y + 0.4) / SKALA, R); t.setTransform(1, 0, 0, 1, 0, 0); t.globalAlpha = 1 - widac; t.globalCompositeOperation = 'destination-out'; t.drawImage(m[0], m[1], m[2], m[3], m[4], 0, 0, m[3], m[4]); t.globalAlpha = 1;
    g.save(); g.globalAlpha = 1; g.drawImage(tmp, 0, 0, w, h, x + k[0], y + k[1], k[2], k[3]); g.restore();
  }
  // Widok z boku dla pasa horyzontu i lornetki: obraz co 5 stopni, z szerokością w metrach.
  const bok = new Map();
  function zBoku(az) {
    if (!gotowy() || !L()) return null; const st = postawa(), n = Math.round((az - st.kat) / (Math.PI / 36)), kl = ((n % 72) + 72) % 72, wz = bok.get(kl); if (wz && wz.st === st) return wz; const a = st.kat + n * Math.PI / 36, c = Math.cos(a), s = Math.sin(a), V = [-s, -0.06 * -c, -c, c, -0.06 * -s, -s, 0, -1, 0];
    const r = ramka(obrot(st), V, 1).map((v, i) => v + (i < 2 ? 3 : -3)); r[3] = 0.1; r[1] = -(BRYLA[5] - 1.8); const m = maluj(st, V, [-c, -s, 0.05], r, 1, 22), o = document.createElement('canvas'); o.width = m[3]; o.height = m[4]; o.getContext('2d').drawImage(m[0], m[1], m[2], m[3], m[4], 0, 0, m[3], m[4]); const w = { st, im: o, w: m[5] * SKALA, h: m[6] * SKALA }; bok.set(kl, w); return w;
  }

  // ---------- Kolizje i droga do trapu ----------
  const ZASIEG_M = (Math.max(...BRYLA.slice(0, 4).map(Math.abs)) + 4) * SKALA;
  function wKadlubie(x, y, r0 = 0.55) { const q = L(), r = r0 / SKALA; if (!q || q.wlocie || Math.abs(x - q.x) > ZASIEG_M || Math.abs(y - q.y) > ZASIEG_M) return false; const [f, s] = naStatek(x, y); return OBRYS.some(([a, b, c, d]) => f > a - r && f < b + r && s > c - r && s < d + r); }
  function wypchnij(x, y, r0 = 0.7) {                      // najbliższe miejsce obok kadłuba dla kogoś, kto znalazł się w środku
    if (!wKadlubie(x, y, r0)) return [x, y]; const r = r0 / SKALA, [f, s] = naStatek(x, y); let n = null; for (const [a, b, c, d] of OBRYS) for (const [u, v] of [[a - r - 0.05, s], [b + r + 0.05, s], [f, c - r - 0.05], [f, d + r + 0.05]]) { const p = naSwiat(u, v), e = Math.hypot(u - f, v - s); if (!wKadlubie(...p, r0) && (!n || e < n[0])) n = [e, p]; } return n ? n[1] : naSwiat(STOPA, 0);
  }
  const doKadluba = (x, y) => { if (L()?.wlocie) return 1e3; const [f, s] = naStatek(x, y); return SKALA * Math.min(...OBRYS.map(([a, b, c, d]) => Math.hypot(Math.max(a - f, 0, f - b), Math.max(c - s, 0, s - d)))); };
  // Najkrótsza droga dookoła kadłuba do stopy trapu (albo do punktu cel w układzie statku): lista punktów świata.
  function droga(x, y, cel = [STOPA, 0]) {
    const w = [naStatek(x, y), ...NAROZNIKI, cel], n = w.length, wolno = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.ceil(d / 0.4); for (let i = 1; i < m; i++) if (wKadlubie(...naSwiat(a[0] + (b[0] - a[0]) * i / m, a[1] + (b[1] - a[1]) * i / m), 0.75)) return false; return true; };
    const ko = Array(n).fill(1e9), sk = Array(n).fill(-1), byl = Array(n).fill(false); ko[0] = 0; for (;;) { let i = -1; for (let j = 0; j < n; j++) if (!byl[j] && ko[j] < 1e9 && (i < 0 || ko[j] < ko[i])) i = j; if (i < 0 || i === n - 1) break; byl[i] = true; for (let j = 1; j < n; j++) if (!byl[j]) { const d = ko[i] + Math.hypot(w[j][0] - w[i][0], w[j][1] - w[i][1]); if (d < ko[j] && wolno(w[i], w[j])) { ko[j] = d; sk[j] = i; } } }
    const l = []; for (let i = n - 1; i > 0; i = sk[i]) l.unshift(naSwiat(...w[i])); return l;
  }
  // Wysokość stopy (m terenu) na trapie i w ładowni dla położenia f wzdłuż osi statku.
  function hTrapu(f) { const q = L(), st = postawa(), dl = TRAP * Math.cos(st.spad); if (f >= TYL) return q.h + PODLOGA * WYS; const t = (TYL - f) / dl, [x, y] = naSwiat(f, 0); if (t >= 1) return hGr(x, y); return Math.max(hGr(x, y), q.h + (PODLOGA - t * TRAP * Math.sin(st.spad)) * WYS); }
  return { gotowy, rysuj, rysujLot, zaslon, zBoku, wKadlubie, wypchnij, doKadluba, droga, hTrapu, SKALA, podstawa, kurs, naSwiat, naStatek, postawa, WNETRZE, STOPA, TYL, PZ, WYS };
};

// Statek kuriera (frachtowiec G9 Rigger) wypraw: 33 m długości, jak w opisie typu.
globalThis.STATEK3D = ZROB_STATEK3D({
  SKALA: 1.32, PODLOGA: 1.9, TYL: -10, DRZWI: 3.3, TRAP: 5.8, WNETRZE: -6.4, STOPA: -16.6, BIODRO: 2.2,
  NOGI: [[8.4, -1.7], [8.4, 1.7], [-7.6, 2.6], [-6.4, -7.2]],
  // Obrys nie do przejścia: [f od, f do, s od, s do]. Skrzydło wisi wysoko, pod nim się przechodzi.
  OBRYS: [[-10, 12.5, -3.6, 3.5], [-12.5, 8.1, -9.5, -3.4], [-15.5, -10, -1.9, 1.9]],
  NAROZNIKI: [[14.2, 5.2], [-11.2, 5.2], [-17.3, 3.4], [-17.3, -3.6], [-14.2, -11.2], [9.8, -11.2], [14.2, -5.4]],      // obejście kadłuba
  BRYLA: [-15.8, 13, -9.6, 17.2, -1.4, 10],
  statek: () => ladownik,
  kurs: (x, y) => 3.6 + Math.sin(x * 0.131 + y * 0.077) * 0.2,      // postój: rufą do kamery, żeby było widać trap; kąt zależy tylko od miejsca
  probki: [-9, -2, 5, 11].flatMap((f) => [-8, -3, 3].filter((s) => !(s < -4 && f > 8)).map((s) => [f, s])),
  otwor: 1.65,
  glsl: {
    blekit: 'if (v_p.x < -10.9 && v_p.y < -4.) { float r = length(v_p.yz - vec2(-7.1, 3.85)); k = mix(vec3(.07, .08, .09) + .1 * step(.5, fract(r * 3.4)) + vec3(.02, .06, .08) * smoothstep(1., .0, r), mix(vec3(.25, .7, 1.), vec3(1.), smoothstep(1.2, .2, r)) * 1.2, uMoc); o = vec4(k, 1.); return; }',
    sadza: 'if (v_p.y < -4. && m == 1) k *= mix(.5, 1., smoothstep(-12.6, -9.8, v_p.x));',
  },
  dysze: [[-12.6, -7.1, 3.85, 3.4]],
  zbuduj(B) {
    const { PANEL, WALEC, GLADKI, SZYBA, CIEPLE, BLEKIT, KRATA, RAMPA, SZARY, JASNY, CIEMNY, OLIWKA, RDZA, sciana, osiem, klin, pud, toczone, rura, los } = B;
    const PODLOGA = 1.9, TYL = -10, BIODRO = 2.2, NOGI = [[8.4, -1.7], [8.4, 1.7], [-7.6, 2.6], [-6.4, -7.2]];
      // Kabina: dolna bryła, pas szyb ze słupkami, skośny dach z osłoną
      klin([5.2, 11.1, -3, 3, 1.5], [5.2, 12.6, -2.9, 2.9, 3.6]); klin([5.2, 12.35, -2.65, 2.65, 3.6], [5.2, 11.75, -2.6, 2.6, 4.75], [0.2, 0.17, 0.12], SZYBA);
      for (const s of [-2.75, -1, 1, 2.75]) osiem([[12.2, s - 0.13, 3.55], [12.62, s - 0.13, 3.55], [12.62, s + 0.13, 3.55], [12.2, s + 0.13, 3.55], [11.5, s - 0.13, 4.8], [11.95, s - 0.13, 4.8], [11.95, s + 0.13, 4.8], [11.5, s + 0.13, 4.8]], SZARY, GLADKI);
      for (const s of [-2.72, 2.72]) for (const f of [7.2, 9.6]) pud(f - 0.15, f + 0.15, s - 0.12, s + 0.12, 3.5, 4.8, SZARY, GLADKI);
      klin([5.2, 12.75, -3.02, 3.02, 4.72], [5.2, 12.3, -2.95, 2.95, 5.15], OLIWKA); klin([5.2, 12.3, -2.95, 2.95, 5.15], [5.2, 9.7, -2.2, 2.2, 6.25]);
      klin([6.2, 11, -1.3, 1.3, 1.1], [6.2, 11.4, -1.6, 1.6, 1.5], CIEMNY, GLADKI); for (const s of [-2.1, 2.1]) pud(10.4, 10.9, s - 0.25, s + 0.25, 5.4, 5.85, JASNY, GLADKI);
      // Szyja i środek kadłuba
      klin([2.6, 5.4, -3.35, 3.25, 1.5], [2.6, 5.4, -3.2, 3.1, 4.6]); klin([2.6, 5.4, -3.2, 3.1, 4.6], [1, 5.4, -2.5, 2.4, 6.5], SZARY, PANEL, 0, { gora: OLIWKA });
      pud(-4.2, 2.8, -3.6, 3.4, 1.5, 5);
      // Tył: ładownia z prawdziwym otworem (podłoga, dwie ściany, strop), w środku ciepłe światło
      pud(TYL, -4.2, -3.6, 3.4, 1.5, PODLOGA, CIEMNY, GLADKI); pud(TYL, -4.2, -3.6, -1.8, PODLOGA, 5); pud(TYL, -4.2, 1.8, 3.4, PODLOGA, 5);
      const wn = [-7, 0, 3.4], g = 0.02; sciana([[TYL + 0.1, -1.8 + g, PODLOGA], [-4.2, -1.8 + g, PODLOGA], [-4.2, -1.8 + g, 5], [TYL + 0.1, -1.8 + g, 5]], wn, [0.62, 0.44, 0.27], CIEPLE, 0, true); sciana([[TYL + 0.1, 1.8 - g, PODLOGA], [-4.2, 1.8 - g, PODLOGA], [-4.2, 1.8 - g, 5], [TYL + 0.1, 1.8 - g, 5]], wn, [0.62, 0.44, 0.27], CIEPLE, 0, true);
      sciana([[-4.2 - g, -1.8, PODLOGA], [-4.2 - g, 1.8, PODLOGA], [-4.2 - g, 1.8, 5], [-4.2 - g, -1.8, 5]], wn, [0.75, 0.55, 0.34], CIEPLE, 0, true); sciana([[TYL, -1.8, PODLOGA + g], [-4.2, -1.8, PODLOGA + g], [-4.2, 1.8, PODLOGA + g], [TYL, 1.8, PODLOGA + g]], [-7, 0, 9], [0.4, 0.31, 0.22], CIEPLE, 0, false);
      // Dwa rzędy po 6 foteli wzdłuż burt, przodem do przejścia; między nimi 1,9 m korytarza. Na końcu niska konsola.
      for (const z of [-1, 1]) for (let i = 0; i < 6; i++) {
        const f = -9.35 + i * 0.78, w = z * 1.8, o = z * 1.2;
        pud(f - 0.3, f + 0.3, Math.min(w, o), Math.max(w, o), PODLOGA + 0.42, PODLOGA + 0.52, [0.24, 0.26, 0.3], CIEPLE);                         // siedzisko
        pud(f - 0.3, f + 0.3, Math.min(w, w - z * 0.12), Math.max(w, w - z * 0.12), PODLOGA + 0.52, PODLOGA + 1.45, [0.34, 0.36, 0.4], CIEPLE);  // oparcie przy burcie
        pud(f - 0.06, f + 0.06, Math.min(o + z * 0.1, o + z * 0.2), Math.max(o + z * 0.1, o + z * 0.2), PODLOGA, PODLOGA + 0.42, [0.2, 0.2, 0.22], CIEPLE);   // noga
        pud(f - 0.28, f + 0.28, Math.min(w - z * 0.13, w - z * 0.17), Math.max(w - z * 0.13, w - z * 0.17), PODLOGA + 1.2, PODLOGA + 1.3, [0.75, 0.55, 0.2], CIEPLE);   // pałąk pasów
      }
      pud(-4.75, -4.3, -0.9, 0.9, PODLOGA, 2.95, [0.3, 0.32, 0.35], CIEPLE); pud(-4.8, -4.7, -0.7, 0.7, 2.7, 2.9, [0.3, 0.75, 1], BLEKIT);
      for (const s of [-1.98, 1.98]) pud(TYL - 0.16, TYL + 0.1, s - 0.2, s + 0.2, PODLOGA - 0.2, 5.1, JASNY, GLADKI); pud(TYL - 0.2, TYL + 0.1, -2.2, 2.2, 5, 5.35, JASNY, GLADKI); pud(TYL - 0.24, TYL - 0.16, -1.5, 1.5, 5.06, 5.2, [1, 0.72, 0.36], CIEPLE);
      for (const s of [-2.75, 2.65]) { pud(TYL - 0.12, TYL, s - 0.45, s + 0.45, 2.3, 4.3, CIEMNY, KRATA); pud(TYL - 0.2, TYL - 0.05, s - 0.3, s + 0.3, 4.5, 4.75, [1, 0.3, 0.12], BLEKIT); }
      // Wysoka część na stropie ładowni, skośny przód z okienkiem
      klin([-10.2, 2.9, -3.6, 3.4, 5], [-10.2, 2.4, -3.6, 3.4, 5.4], OLIWKA); klin([-10.2, 2.4, -3.6, 3.4, 5.4], [-9.3, 0.2, -2.6, 2.5, 7.5]);
      const skos = (f, s, o) => { const t = (f - 2.4) / (0.2 - 2.4); return [f + 0.7 * o, s, 5.4 + t * 2.1 + 0.72 * o]; };
      for (const [a, b] of [[-1.25, -0.08], [0.08, 1.25]]) { const p = (o) => [skos(1.75, a, o), skos(1.75, b, o), skos(0.85, b, o), skos(0.85, a, o)]; osiem([...p(-0.05), ...p(0.09)], [0.22, 0.17, 0.1], SZYBA); } { const p = (o) => [skos(1.95, -1.5, o), skos(1.95, 1.5, o), skos(0.65, 1.5, o), skos(0.65, -1.5, o)]; osiem([...p(-0.05), ...p(0.05)], JASNY, GLADKI); }
      pud(-8, -3.4, -1.5, 1.4, 7.45, 7.75, SZARY, PANEL, 0, { gora: OLIWKA }); pud(-2.6, -1.4, 0.2, 1.4, 7.45, 7.7, JASNY, GLADKI); rura([-2, -1.4, 7.4], [-2, -1.4, 8.1], 0.5, JASNY, 0, 12, 0.35); rura([-6, 1.9, 7.4], [-6.3, 1.9, 10], 0.05); rura([-6.6, 2.1, 7.4], [-6.8, 2.1, 9.2], 0.04);
      for (const [a, b] of [[-3.9, -2.5], [2.3, 3.7]]) { osiem([[-12, a, 5.7], [-8, a, 5.5], [-8, b, 5.5], [-12, b, 5.7], [-12.4, a + 0.2, 6.2], [-8, a + 0.2, 6.7], [-8, b - 0.2, 6.7], [-12.4, b - 0.2, 6.2]], OLIWKA); }      // ogonowe płyty
      // Lewa burta: długa półka z kratownicą z przodu, zbiornik i wielki silnik
      klin([-9, 7.6, -8.7, -3.5, 1.55], [-9, 8.1, -8.5, -3.5, 3.1], SZARY, PANEL, 0, { gora: OLIWKA }); pud(7.6, 8.2, -8.2, -3.9, 1.85, 2.9, CIEMNY, KRATA); pud(-8.6, 7.4, -8.78, -8.6, 2.1, 2.25, CIEMNY, GLADKI); pud(0.6, 3.4, -8.84, -8.6, 2.35, 2.62, [0.3, 0.75, 1], BLEKIT); pud(-3, 6.6, -8.1, -4, 3.1, 3.3);
      toczone(-5.2, 4.75, [[-4.2, 0.6], [-4.15, 1.05], [-2.7, 1.1], [-2.65, 1.28], [-1.9, 1.28], [-1.85, 1.1], [3, 1.1], [3.9, 0.95], [4.45, 0.62], [4.7, 0.02]], SZARY); toczone(-5.2, 4.75, [[-4.2, 0.02], [-4.2, 0.6]], CIEMNY, GLADKI); for (const f of [-1, 2.2]) pud(f - 0.35, f + 0.35, -6, -4.4, 3.2, 4.2, JASNY, GLADKI); for (const f of [-0.2, 0.6, 1.4]) rura([f, -4.6, 5.2], [f, -3.5, 5], 0.12);
      toczone(-7.1, 3.85, [[-12.4, 1.75], [-11.7, 2.05], [-11.6, 2.25], [-10.9, 2.25], [-10.8, 2.1], [-8.2, 2.25], [-8.1, 2.4], [-7.3, 2.4], [-7.2, 2.25], [-4.9, 2.05], [-4, 1.6], [-3.4, 0.9], [-3.2, 0.02]], SZARY); toczone(-7.1, 3.85, [[-12.4, 1.75], [-11.6, 1.5], [-11.2, 1.3]], CIEMNY, GLADKI); toczone(-7.1, 3.85, [[-11.2, 1.3], [-11.22, 0.02]], [0.35, 0.8, 1], BLEKIT);
      pud(-11.4, -5, -7.9, -6.3, 1.6, 2.2, CIEMNY, GLADKI); rura([-4.6, -6.6, 5.2], [-1.8, -5.8, 5.4], 0.2, RDZA); rura([-6, -4.9, 5], [-6, -3.4, 5], 0.35, JASNY, 0, 10); rura([-9, -5, 4.6], [-9, -3.4, 4.6], 0.28, RDZA, 0, 10);
      // Prawa burta: skrzydło z gondolą działka, u nasady obudowa i podwójne działko
      const skrz = (s, f0, f1, z0, z1) => [[f0, s, z0], [f1, s, z0], [f1, s, z1], [f0, s, z1]], laty = [[3.2, -4.6, 4.4, 2.9, 4.5], [6.2, -3.9, 3.7, 3.35, 4.35], [14.6, -2, 1.9, 3.5, 4.1], [16.4, -1.4, 1.3, 3.55, 4.05], [17, -0.6, 0.6, 3.65, 3.95]];
      for (let i = 1; i < laty.length; i++) { const a = skrz(...laty[i - 1]), b = skrz(...laty[i]); osiem([a[0], a[1], b[1], b[0], a[3], a[2], b[2], b[3]], SZARY, PANEL, 0, { gora: i === 1 ? OLIWKA : SZARY }); }
      for (const s of [7.4, 9.8]) rura([2.6 - (s - 7) * 0.22, s, 4.3], [-2.4 + (s - 7) * 0.2, s, 4.3], 0.12); pud(-1.6, 1.4, 11.6, 12.6, 4.1, 4.3, OLIWKA);
      pud(-0.7, 0.8, 15.3, 16.5, 4, 5.4, SZARY, GLADKI); rura([0.1, 15.1, 5.2], [0.1, 16.7, 5.2], 0.55, JASNY, 0, 12); for (const s of [15.65, 16.15]) { rura([0.4, s, 5.2], [3.1, s, 5.1], 0.11); rura([2.6, s, 5.12], [3.2, s, 5.1], 0.17); }
      klin([1.4, 5, 3.1, 5, 4.4], [2, 4.4, 3.1, 4.6, 5.2], JASNY, GLADKI); rura([3.2, 3.9, 5.1], [3.2, 3.9, 5.5], 0.7, SZARY, 0, 12, 0.5); for (const s of [3.6, 4.2]) rura([3.3, s, 5.35], [6.8, s, 5.3], 0.1);
      for (let i = 0; i < 7; i++) pud(4.1 - i * 0.5, 4.3 - i * 0.5, 4.2, 4.9, 2.9, 3.6, CIEMNY, GLADKI); rura([-4, 3.5, 2.4], [2.4, 3.5, 2.4], 0.16, RDZA); rura([-4, 3.55, 2.9], [4.6, 3.4, 2.9], 0.1);
      // Drobiazgi na poszyciu: klapy, zawory i skrzynki na stałych miejscach
      for (const [f0, f1, s0, s1, z, n] of [[-8.8, -0.4, -2.2, 2.1, 7.5, 12], [5.6, 9.2, -1.8, 1.8, 6.22, 5], [-8.6, -3.4, -8.1, -3.9, 3.1, 8], [-1.6, 1.4, 7, 14, 4.18, 9], [5, 7, -8, -4, 3.28, 4]]) for (let i = 0; i < n; i++) { const a = f0 + los() * (f1 - f0), b = s0 + los() * (s1 - s0), w = 0.15 + los() * 0.35, d = 0.12 + los() * 0.3; pud(a - w, a + w, b - d, b + d, z - 0.12, z + 0.08 + los() * 0.16, los() < 0.25 ? RDZA : los() < 0.5 ? CIEMNY : JASNY, GLADKI); }
      for (let i = 0; i < 12; i++) { const s = i % 2 ? 3.44 : -3.64, f = -9 + los() * 12, z = 3.6 + los() * 1.1, w = 0.15 + los() * 0.3; pud(f - w, f + w, s - 0.08, s + 0.08, z - 0.16, z + 0.16, los() < 0.4 ? RDZA : JASNY, GLADKI); } pud(3.2, 4.4, -3.42, -3.3, 3.6, 4.2, CIEMNY, GLADKI); for (let i = 0; i < 3; i++) pud(3.35 + i * 0.33, 3.5 + i * 0.33, -3.5, -3.3, 3.7, 4.1, [0.3, 0.75, 1], BLEKIT);
      // Trap: [odległość od zawiasu 0–1, s, grubość]; zawias i długość liczy shader. Szyny po bokach
      const tr = (a, b, s0, s1, z0, z1, k, m) => pud(a, b, s0, s1, z0, z1, k, m, 1); tr(0, 1, -1.65, 1.65, -0.16, 0, JASNY, RAMPA); for (const s of [-1.72, 1.6]) tr(0, 1, s, s + 0.12, -0.2, 0.14, OLIWKA, GLADKI);
      // Podwozie: golenie zsuwają się z kadłuba, stopy stają na gruncie
      NOGI.forEach(([f, s], i) => { rura([f, s, 0.9], [f, s, BIODRO], 0.3, JASNY, i + 2, 10); rura([f, s, 0.12], [f, s, 1], 0.17, CIEMNY, i + 2, 8); rura([f + 0.9, s, BIODRO], [f + 0.1, s, 0.7], 0.1, CIEMNY, i + 2, 6); klin([f - 0.75, f + 0.75, s - 0.6, s + 0.6, 0], [f - 0.4, f + 0.4, s - 0.3, s + 0.3, 0.26], SZARY, GLADKI, i + 2); });
  },
});
