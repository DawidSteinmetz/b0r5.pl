// Kula planety w WebGL 2 dla okna mostka (narzedzia/planety/MECHANIKA.md 30). Rysuje na własnym płótnie poza stroną, a scena
// wkleja je w okno. Teksturę liczy Worker. Wzór światła jest taki sam jak w kulaPiksele (teren.js): zmiany rób w obu miejscach.

const N_MAKS = 2048;                   // największy bok obrazu tarczy (px)
const PORCJA = 1 << 20;                // tyle bajtów tekstury trafia do karty w jednej klatce

// Chmury (MECHANIKA.md 36): szum na kuli wypalany do osobnej tekstury (mapa walcowa). Całość płynie na wschód przez samo
// przesunięcie tej tekstury, a warstwy szumu obracają się w nieco innym tempie, więc kształty stale się zmieniają.
// Wypalanie na nowo dopiero, gdy warstwy rozjadą się o ułamek piksela: zwykle co kilka sekund, niezależnie od liczby klatek.
const CHMURY_OBROT_S = 7200;           // pełny obieg planety przy wietrze 1 (wiatr 12: 10 minut)
const CHMURY_TEMPO = [0.8, 1, 1.07, 0.9, 1.16, 0.82];         // tempo warstw: zawirowania i 5 oktaw szumu
const CHMURY_ROZJAZD = Math.max(...CHMURY_TEMPO.map((q) => Math.abs(q - 1)));
const CHMURY_DUZE_OD = 640;            // od takiej tarczy (px) tekstura chmur ma 2048 px, mniejsza 1024

// Burze piaskowe (parametr j): wiry pyłu w kanale G tej samej tekstury. Każda rodzi się, rośnie i rozwiewa się w BURZA_S, potem
// wstaje gdzie indziej. Miejsce i chwila wynikają z układu chmur i czasu świata, więc wszyscy widzą to samo.
const BURZE_MAKS = 6, BURZA_S = 14400, BURZE_OBIEG_S = 43200, BURZE_KROK_S = 20;
const los = (a, b, c) => { let h = Math.imul(a + 1, 374761393) ^ Math.imul(b + 7, 668265263) ^ Math.imul(c + 3, 2246822519); h = Math.imul(h ^ (h >>> 15), 2654435761); h = Math.imul(h ^ (h >>> 13), 3266489917); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function burzeTeraz(c, czas) {                                  // [środek na kuli (3), promień (rad)] i siła 0–1 każdej burzy
  const poz = new Float32Array(BURZE_MAKS * 4), moc = new Float32Array(BURZE_MAKS), gladko = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < Math.min(BURZE_MAKS, c.burze); i++) {
    const f = czas / BURZA_S + i * 0.37, nr = Math.floor(f), w = f - nr, s = c.uklad * 8 + i;
    const lon = los(s, nr, 1) * 2 * Math.PI, lat = (los(s, nr, 2) < 0.5 ? -1 : 1) * (0.12 + los(s, nr, 3) * 0.75);
    poz.set([Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon), 0.2 + los(s, nr, 4) * 0.24], i * 4);
    moc[i] = gladko(0, 0.15, w) * gladko(1, 0.8, w);
  }
  return { poz, moc };
}

const WIERZCHOLKI = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }`;

// Rzut ortograficzny. u0: długość pod okrętem na teksturze (0–1), szer: jego szerokość (rad), odSlonca: długość pod okrętem
// minus długość słońca. Piksele poza tarczą powtarzają jej brzeg (tarczę przycina scena). Alfa tekstury to światła miast.
const PIKSELE = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D tekstura;
uniform float n, u0, szer, odSlonca;
uniform vec3 barwa, chmuraKol, burzaKol;
uniform sampler2D chmury;
uniform float chmuraAlfa, chmuraU, burzaU;             // krycie (0: bez chmur), przesunięcie tekstury chmur (obroty)
out vec4 kolor;
const float PI = 3.14159265358979;
void main() {
  vec2 p = gl_FragCoord.xy / n * 2.0 - 1.0;
  float rr = dot(p, p);
  if (rr > 1.0) { p *= inversesqrt(rr); rr = 1.0; }
  float z = sqrt(1.0 - rr), y1 = p.y * cos(szer) + z * sin(szer), z1 = z * cos(szer) - p.y * sin(szer);
  if (abs(p.x) + abs(z1) < 1e-5) z1 = 1e-5;                  // dokładnie na biegunie
  float dl = atan(p.x, z1), lat = asin(clamp(y1, -1.0, 1.0));
  // Za biegunem długość przeskakuje o cały obrót. Z dwóch zapisów tej samej długości brany jest ciągły, inaczej byłby widoczny szew.
  float ua = u0 + dl / (2.0 * PI), ub = fract(ua + 0.5) - 0.5, uc = fract(ua);
  vec2 m = vec2(fwidth(ub) < fwidth(uc) ? ub : uc, 0.5 - lat / PI);
  vec4 t = texture(tekstura, m);
  float wysS = cos(lat) * cos(dl + odSlonca);
  float dzien = clamp((wysS + 0.06) / 0.2, 0.0, 1.0), brzeg = 0.55 + 0.45 * z;
  // Burze piaskowe: pod chmurami, z własnym cieniem i wypukłością jak chmury niżej.
  vec2 mb = m - vec2(burzaU, 0.0), doB = vec2(-sin(dl + odSlonca) / max(cos(lat), 0.2) / (2.0 * PI), sin(lat) * cos(dl + odSlonca) / PI) * 0.02;
  float bu = texture(chmury, mb).g * chmuraAlfa, buS = textureGrad(chmury, mb + doB, dFdx(mb), dFdy(mb)).g * chmuraAlfa;
  t.rgb = mix(t.rgb * (1.0 - 0.28 * buS * dzien), burzaKol * clamp(0.94 + 0.85 * (bu - buS) * dzien, 0.62, 1.16), min(1.0, bu * 1.05) * 0.95);
  t.a *= 1.0 - 0.85 * bu;
  // Chmury: próbka tutaj i trochę bliżej słońca. Z różnicy wychodzi wypukłość, a druga próbka rzuca cień na grunt.
  vec2 mc = m - vec2(chmuraU, 0.0), doS = vec2(-sin(dl + odSlonca), -sin(lat) * cos(dl + odSlonca)) * 0.014;
  float ch = texture(chmury, mc).r * chmuraAlfa;
  float chS = textureGrad(chmury, mc + vec2(doS.x / max(cos(lat), 0.2) / (2.0 * PI), -doS.y / PI), dFdx(mc), dFdy(mc)).r * chmuraAlfa;
  t.rgb = mix(t.rgb * (1.0 - 0.45 * chS * dzien), chmuraKol * clamp(0.9 + 0.7 * (ch - chS) * dzien, 0.55, 1.08), ch * 0.94);
  t.a *= 1.0 - 0.85 * ch;                                    // światła miast giną pod chmurami
  float f = (0.16 + 0.84 * dzien) * brzeg, zm = dzien > 0.0 && dzien < 1.0 ? (1.0 - abs(2.0 * dzien - 1.0)) * 0.25 : 0.0;
  float L = t.a * (1.0 - dzien) * brzeg;
  vec3 c = t.rgb * f + (vec3(153.0, 44.0, 0.0) * zm + vec3(255.0, 200.0, 110.0) * L + vec3(0.0, 0.0, 14.0) * (1.0 - dzien)) / 255.0;
  kolor = vec4(clamp(c, 0.0, 1.0) * barwa, 1.0);
}`;

const CHMURY_PIKSELE = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 rozmiar, obrot[6];                              // obrot: cos i sin kąta warstwy
uniform float ile, skala, faza;
uniform vec4 burza[6];                                       // środek na kuli i promień (rad)
uniform float moc[6];
uniform uint ziarno;
out vec4 kolor;
const float PI = 3.14159265358979;
float los(ivec3 q, uint s) {
  uvec3 u = uvec3(q);
  uint h = u.x * 374761393u + u.y * 668265263u + u.z * 2246822519u + s * 3266489917u;
  h = (h ^ (h >> 15)) * 2654435761u; h = (h ^ (h >> 13)) * 3266489917u; h ^= h >> 16;
  return float(h >> 8) / 16777215.0;
}
float szum(vec3 p, uint s) {
  ivec3 i = ivec3(floor(p)); vec3 f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec4 a = vec4(los(i, s), los(i + ivec3(1, 0, 0), s), los(i + ivec3(0, 1, 0), s), los(i + ivec3(1, 1, 0), s));
  vec4 b = vec4(los(i + ivec3(0, 0, 1), s), los(i + ivec3(1, 0, 1), s), los(i + ivec3(0, 1, 1), s), los(i + ivec3(1, 1, 1), s));
  a = mix(a, b, f.z); a.xy = mix(a.xz, a.yw, f.x); return mix(a.x, a.y, f.y);
}
vec3 obroc(vec3 p, vec2 o) { return vec3(p.x * o.x - p.z * o.y, p.y, p.x * o.y + p.z * o.x); }
float burze(vec3 p) {
  float w = 0.0;
  for (int i = 0; i < 6; i++) {
    vec3 c = burza[i].xyz;
    if (moc[i] <= 0.0 || dot(p, c) < 0.3) continue;
    vec3 e = normalize(vec3(c.z, 0.0, -c.x)), n = cross(c, e);
    vec2 q = vec2(dot(p, e) * 0.72, dot(p, n)) / burza[i].w;                    // wyciągnięta z zachodu na wschód
    float r = length(q);
    if (r > 1.7) continue;
    float k = (c.y < 0.0 ? -1.0 : 1.0) * 3.4 * exp(-r * 1.4), z = float(i) * 9.0 + faza;       // skręt wiru, na półkulach przeciwny
    q = vec2(q.x * cos(k) - q.y * sin(k), q.x * sin(k) + q.y * cos(k));
    float f = 0.0, a = 0.5, s = 1.9;
    for (int o = 0; o < 5; o++) { f += a * szum(vec3(q * s, z + float(o) * 3.7), ziarno + 20u + uint(o)); a *= 0.54; s *= 2.1; }
    f /= 1.037;
    float g = smoothstep(1.16, 0.2, r + (0.5 - f) * 1.8) * mix(0.35, 1.0, smoothstep(0.34, 0.66, f));
    w = max(w, g * moc[i]);
  }
  return w;
}
void main() {
  vec2 uv = gl_FragCoord.xy / rozmiar;
  float lon = uv.x * 2.0 * PI, lat = (0.5 - uv.y) * PI;
  vec3 p = vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon));
  vec3 p0 = p, w = obroc(p, obrot[0]) * skala * 0.9;                 // zawirowania
  p += (vec3(szum(w, ziarno + 11u), szum(w, ziarno + 12u), szum(w, ziarno + 13u)) - 0.5) * 0.95 / skala;
  p.y *= 1.5;                                                // formacje wyciągnięte wzdłuż równoleżników
  float v = 0.0, a = 0.5, s = skala;
  for (int i = 1; i < 6; i++) { v += a * szum(obroc(p, obrot[i]) * s + float(i) * 7.3, ziarno + uint(i)); a *= 0.62; s *= 2.15; }
  v = v / 1.1952 + 0.035 * cos(6.0 * lat);                   // więcej chmur przy równiku i ok. 60°, mniej przy zwrotnikach
  float prog = mix(0.66, 0.2, ile);
  kolor = vec4(ile > 0.0 ? pow(smoothstep(prog, prog + 0.24, v), 0.85) : 0.0, burze(p0), 0.0, 1.0);
}`;

// Zwraca null, gdy przeglądarka nie ma sprzętowego WebGL 2. poPowrocie: karta oddała kontekst, teksturę trzeba wgrać od nowa.
export function utworzKuleGl(poPowrocie) {
  const plotno = document.createElement('canvas');
  plotno.width = plotno.height = 1;
  const gl = plotno.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false,
    preserveDrawingBuffer: true, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true });
  if (!gl) return null;
  let zmienne = null, aniso = null, bok = 1, dziala = false;
  let tekstura = null;                 // gotowa: {t, szer, barwa}
  let wgrywana = null;                 // {t, szer, wys, px, barwa, wiersz}
  let stan = null;                     // {n, lon, lat, lonS, chm}: co jest na płótnie
  let program = null;                  // kula
  let chm = null;                      // chmury: {program, zmienne, ramka, t, szer, klucz, obroty, nr}; nr rośnie z każdym wypaleniem

  function przygotuj() {
    const shader = (typ, kod) => {
      const s = gl.createShader(typ);
      gl.shaderSource(s, kod); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const polacz = (piksele, nazwy) => {
      const prog = gl.createProgram();
      gl.attachShader(prog, shader(gl.VERTEX_SHADER, WIERZCHOLKI)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, piksele));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'shader się nie połączył');
      return [prog, Object.fromEntries(nazwy.map((z) => [z, gl.getUniformLocation(prog, z)]))];
    };
    const [pc, zc] = polacz(CHMURY_PIKSELE, ['rozmiar', 'obrot', 'ile', 'skala', 'ziarno', 'faza', 'burza', 'moc']);
    chm = { program: pc, zmienne: zc, ramka: gl.createFramebuffer(), t: null, szer: 0, klucz: '', obroty: 0, burza: 0, kiedy: 0, nr: 0 };
    [program, zmienne] = polacz(PIKSELE, ['n', 'u0', 'szer', 'odSlonca', 'barwa', 'chmury', 'chmuraKol', 'chmuraAlfa', 'chmuraU', 'burzaKol', 'burzaU']);
    gl.useProgram(program);
    gl.uniform1i(zmienne.chmury, 1);                            // jednostka 0: planeta, 1: chmury
    chmuryTekstura(4);                                          // pusta, żeby jednostka 1 zawsze coś miała
    gl.bindVertexArray(gl.createVertexArray());
    aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    dziala = true;
  }
  function chmuryTekstura(szer) {
    if (chm.t) gl.deleteTexture(chm.t);
    chm.t = gl.createTexture(); chm.szer = szer; chm.klucz = '';
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, chm.t);
    gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(szer)) + 1, gl.RG8, szer, szer / 2);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.activeTexture(gl.TEXTURE0);
  }
  // Wypala teksturę chmur, gdy zmieniły się ustawienia albo warstwy rozjechały się o ok. 1/3 piksela tarczy lub tekstury.
  function chmuryKrok(c, obroty, n, czas) {
    const szer = chm.szer === 2048 || (n > CHMURY_DUZE_OD && (navigator.deviceMemory ?? 8) >= 4) ? 2048 : 1024;
    if (szer !== chm.szer) chmuryTekstura(szer);
    const klucz = [c.ile, c.skala, c.uklad, c.burze].join(), krok = c.burze > 0 ? Math.floor(czas / BURZE_KROK_S) : 0;
    const burzaStoi = krok === chm.burza || performance.now() - chm.kiedy < 1000;       // przy szybkim czasie świata najwyżej raz na sekundę
    if (chm.klucz === klucz && burzaStoi && Math.abs(obroty - chm.obroty) * CHMURY_ROZJAZD < 0.33 / Math.min(szer, Math.PI * n)) return;
    const katy = CHMURY_TEMPO.flatMap((q) => { const k = (obroty * (q - 1)) % 1 * -2 * Math.PI; return [Math.cos(k), -Math.sin(k)]; });
    gl.bindFramebuffer(gl.FRAMEBUFFER, chm.ramka);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, chm.t, 0);
    gl.useProgram(chm.program);
    gl.viewport(0, 0, szer, szer / 2);
    gl.uniform2f(chm.zmienne.rozmiar, szer, szer / 2);
    gl.uniform2fv(chm.zmienne.obrot, katy);
    gl.uniform1f(chm.zmienne.ile, c.ile / 12);
    gl.uniform1f(chm.zmienne.skala, 7.5 - c.skala * 0.5);       // większy stopień: większe formacje
    gl.uniform1ui(chm.zmienne.ziarno, c.uklad * 32);
    const b = burzeTeraz(c, krok * BURZE_KROK_S);
    gl.uniform4fv(chm.zmienne.burza, b.poz); gl.uniform1fv(chm.zmienne.moc, b.moc);
    gl.uniform1f(chm.zmienne.faza, (krok * BURZE_KROK_S / 3000) % 4096);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE1); gl.generateMipmap(gl.TEXTURE_2D); gl.activeTexture(gl.TEXTURE0);
    Object.assign(chm, { klucz, obroty, burza: krok, kiedy: performance.now(), nr: chm.nr + 1 });
  }
  function zapomnij() {
    if (tekstura) gl.deleteTexture(tekstura.t);
    if (wgrywana) gl.deleteTexture(wgrywana.t);
    tekstura = wgrywana = stan = null;
  }
  plotno.addEventListener('webglcontextlost', (e) => { e.preventDefault(); dziala = false; tekstura = wgrywana = stan = null; });
  plotno.addEventListener('webglcontextrestored', () => {
    try { przygotuj(); poPowrocie(); } catch (e) { dziala = false; console.error('Planeta w oknie, WebGL:', e); }
  });
  try { przygotuj(); } catch (e) { console.error('Planeta w oknie, WebGL:', e); return null; }

  return {
    get dziala() { return dziala && !gl.isContextLost(); },
    get szer() { return tekstura ? tekstura.szer : 0; },       // szerokość tekstury, z której można rysować (0: żadnej)
    maksSzer: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    zapomnij,
    // Nowa tekstura (RGBA). Karta dostaje ją po kawałku w krok(), a do tego czasu rysowana jest poprzednia.
    wgraj(szer, px, barwa) {
      if (!dziala) return;
      if (wgrywana) gl.deleteTexture(wgrywana.t);
      const t = gl.createTexture(), wys = szer / 2;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(szer)) + 1, gl.RGBA8, szer, wys);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      wgrywana = { t, szer, wys, px: new Uint8Array(px), barwa, wiersz: 0 };
    },
    // Raz na klatkę: kolejny kawałek tekstury. Zwraca false, gdy karta jej nie przyjęła (np. za mało pamięci).
    krok() {
      const w = wgrywana;
      if (!w || !dziala) return true;
      const ile = Math.min(w.wys - w.wiersz, Math.max(1, Math.floor(PORCJA / (w.szer * 4))));
      gl.bindTexture(gl.TEXTURE_2D, w.t);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, w.wiersz, w.szer, ile, gl.RGBA, gl.UNSIGNED_BYTE, w.px, w.wiersz * w.szer * 4);
      w.wiersz += ile;
      if (w.wiersz < w.wys) return true;
      gl.generateMipmap(gl.TEXTURE_2D);
      wgrywana = null;
      const blad = gl.getError();
      if (blad !== gl.NO_ERROR && blad !== gl.CONTEXT_LOST_WEBGL) { gl.deleteTexture(w.t); return false; }
      if (tekstura) gl.deleteTexture(tekstura.t);
      tekstura = { t: w.t, szer: w.szer, barwa: w.barwa };
      stan = null;
      return true;
    },
    // Tarcza o średnicy srednicaPx: wycinek płótna {plotno, x, y, n}. Kąty w radianach. Rysuje tylko, gdy coś się zmieniło.
    // chmury: P.chmury z teren.js albo null, czas: czas świata (s), krycie: 0–1 (kula w prototypie gasi chmury przy zbliżeniu).
    rysuj(srednicaPx, lon, lonS, lat = 0, chmury = null, czas = 0, krycie = 1) {
      const n = Math.max(1, Math.min(N_MAKS, Math.round(srednicaPx)));
      const roznica = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
      const prog = 0.5 / n;                                     // ćwierć piksela na środku tarczy
      const alfa = chmury?.ile > 0 || chmury?.burze > 0 ? Math.round(krycie * 64) / 64 : 0, obroty = alfa ? czas * chmury.wiatr / CHMURY_OBROT_S : 0;
      if (alfa) chmuryKrok(chmury, obroty, n, czas);
      const ob = alfa && chmury.burze > 0 ? czas / BURZE_OBIEG_S : 0, burzaU = ob - Math.floor(ob), chmuryU = obroty - Math.floor(obroty), chm0 = alfa ? `${chm.nr}|${alfa}|${chmury.kol}` : '';
      if (!stan || stan.chm !== chm0 || roznica(stan.chmuryU * 2 * Math.PI, chmuryU * 2 * Math.PI) > prog || roznica(stan.burzaU * 2 * Math.PI, burzaU * 2 * Math.PI) > prog || stan.n !== n || roznica(stan.lon, lon) > prog || Math.abs(stan.lat - lat) > prog || roznica(stan.lonS, lonS) > prog) {
        if (n > bok) { bok = Math.min(N_MAKS, 2 ** Math.ceil(Math.log2(n))); plotno.width = plotno.height = bok; }
        const u0 = lon / (2 * Math.PI) + 0.5;
        gl.viewport(0, 0, n, n);
        gl.bindTexture(gl.TEXTURE_2D, tekstura.t);
        gl.uniform1f(zmienne.n, n);
        gl.uniform1f(zmienne.u0, u0 - Math.floor(u0));
        gl.uniform1f(zmienne.szer, lat);
        gl.uniform1f(zmienne.odSlonca, Math.atan2(Math.sin(lon - lonS), Math.cos(lon - lonS)));
        gl.uniform3fv(zmienne.barwa, tekstura.barwa);
        gl.uniform1f(zmienne.chmuraAlfa, alfa);
        gl.uniform1f(zmienne.chmuraU, chmuryU);
        gl.uniform1f(zmienne.burzaU, burzaU);
        if (alfa) { gl.uniform3fv(zmienne.chmuraKol, chmury.kol.map((v) => v / 255)); gl.uniform3fv(zmienne.burzaKol, (chmury.burzaKol || [226, 172, 108]).map((v) => v / 255)); }
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        stan = { n, lon, lat, lonS, chm: chm0, chmuryU, burzaU };
      }
      return { plotno, x: 0, y: bok - n, n };                   // WebGL liczy wiersze od dołu płótna
    },
  };
}
