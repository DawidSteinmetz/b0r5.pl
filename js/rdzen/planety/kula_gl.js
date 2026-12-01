// Kula planety w WebGL 2 dla okna mostka (narzedzia/planety/MECHANIKA.md 30). Rysuje na własnym płótnie poza stroną, a scena
// wkleja je w okno. Teksturę liczy Worker. Wzór światła jest taki sam jak w kulaPiksele (teren.js): zmiany rób w obu miejscach.

const N_MAKS = 2048;                   // największy bok obrazu tarczy (px)
const PORCJA = 1 << 20;                // tyle bajtów tekstury trafia do karty w jednej klatce

const WIERZCHOLKI = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }`;

// Rzut ortograficzny. u0: długość pod okrętem na teksturze (0–1), szer: jego szerokość (rad), odSlonca: długość pod okrętem
// minus długość słońca. Piksele poza tarczą powtarzają jej brzeg (tarczę przycina scena). Alfa tekstury to światła miast.
const PIKSELE = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D tekstura;
uniform float n, u0, szer, odSlonca;
uniform vec3 barwa;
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
  vec4 t = texture(tekstura, vec2(fwidth(ub) < fwidth(uc) ? ub : uc, 0.5 - lat / PI));
  float wysS = cos(lat) * cos(dl + odSlonca);
  float dzien = clamp((wysS + 0.06) / 0.2, 0.0, 1.0), brzeg = 0.55 + 0.45 * z;
  float f = (0.16 + 0.84 * dzien) * brzeg, zm = dzien > 0.0 && dzien < 1.0 ? (1.0 - abs(2.0 * dzien - 1.0)) * 0.25 : 0.0;
  float L = t.a * (1.0 - dzien) * brzeg;
  vec3 c = t.rgb * f + (vec3(153.0, 44.0, 0.0) * zm + vec3(255.0, 200.0, 110.0) * L + vec3(0.0, 0.0, 14.0) * (1.0 - dzien)) / 255.0;
  kolor = vec4(clamp(c, 0.0, 1.0) * barwa, 1.0);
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
  let stan = null;                     // {n, lon, lat, lonS}: co jest na płótnie

  function przygotuj() {
    const shader = (typ, kod) => {
      const s = gl.createShader(typ);
      gl.shaderSource(s, kod); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, WIERZCHOLKI)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, PIKSELE));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'shader się nie połączył');
    gl.useProgram(prog);
    zmienne = Object.fromEntries(['n', 'u0', 'szer', 'odSlonca', 'barwa'].map((z) => [z, gl.getUniformLocation(prog, z)]));
    gl.bindVertexArray(gl.createVertexArray());
    aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    dziala = true;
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
    rysuj(srednicaPx, lon, lonS, lat = 0) {
      const n = Math.max(1, Math.min(N_MAKS, Math.round(srednicaPx)));
      const roznica = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
      const prog = 0.5 / n;                                     // ćwierć piksela na środku tarczy
      if (!stan || stan.n !== n || roznica(stan.lon, lon) > prog || Math.abs(stan.lat - lat) > prog || roznica(stan.lonS, lonS) > prog) {
        if (n > bok) { bok = Math.min(N_MAKS, 2 ** Math.ceil(Math.log2(n))); plotno.width = plotno.height = bok; }
        const obroty = lon / (2 * Math.PI) + 0.5;
        gl.viewport(0, 0, n, n);
        gl.bindTexture(gl.TEXTURE_2D, tekstura.t);
        gl.uniform1f(zmienne.n, n);
        gl.uniform1f(zmienne.u0, obroty - Math.floor(obroty));
        gl.uniform1f(zmienne.szer, lat);
        gl.uniform1f(zmienne.odSlonca, Math.atan2(Math.sin(lon - lonS), Math.cos(lon - lonS)));
        gl.uniform3fv(zmienne.barwa, tekstura.barwa);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        stan = { n, lon, lat, lonS };
      }
      return { plotno, x: 0, y: bok - n, n };                   // WebGL liczy wiersze od dołu płótna
    },
  };
}
