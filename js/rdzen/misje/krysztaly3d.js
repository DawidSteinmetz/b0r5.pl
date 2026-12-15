'use strict';
// Obrazki kryształów: bryły z półprzestrzeni i promień w shaderze, według edytora autora (proceduralne kryształy, dziewięć gatunków).
// Każdy kolor gry ma swój gatunek, jakość to czystość: okruch jest brudny i popękany, kryształ ma jedną wadę, rdzeń jest czysty i cały.
// n: który to kryształ tego koloru i jakości, więc każdy wygląda trochę inaczej, a ten sam zawsze tak samo. Bez WebGL 2: null (zostaje kropka).
globalThis.KRYSZTALY3D = (() => {
  const MAXB = 24, MAXP = 32, TW = MAXP + 3, SZER = 190, WYS = 116;
  const GATUNEK = { czerwony: 'rubin', niebieski: 'szafir', bialy: 'kwarc', zielony: 'szmaragd', fioletowy: 'ametyst', zolty: 'cytryn', pomaranczowy: 'pomarancz', indygo: 'indygo', czarny: 'obsydian' };

  function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const range = (r, a, b) => a + (b - a) * r();
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (a) => mul(a, 1 / Math.hypot(...a));
  function rot(v, x, y, z) { let [a, b, c] = v, s, k; s = Math.sin(y); k = Math.cos(y); [a, c] = [k * a + s * c, -s * a + k * c]; s = Math.sin(x); k = Math.cos(x); [b, c] = [k * b - s * c, s * b + k * c]; s = Math.sin(z); k = Math.cos(z); [a, b] = [k * a - s * b, s * a + k * b]; return [a, b, c]; }

  // ---------- Bryły: przecięcie półprzestrzeni n·p <= d ----------
  function prism(r, o) {                                   // słup sześciokątny; końce: ostrosłup albo skośne złamanie
    const { center, axis, radius: R, length: L, end0 = 'tip', end1 = 'tip', slope = 0.75, mat = 0 } = o, a = norm(axis), u = norm(cross(a, Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), v = cross(a, u), phase = r() * 6.28, planes = [], sides = [];
    const push = (n, d) => planes.push([...n, d + dot(n, center)]);
    for (let i = 0; i < 6; i++) { const t = phase + i * Math.PI / 3 + range(r, -0.09, 0.09), n = add(mul(u, Math.cos(t)), mul(v, Math.sin(t))), rr = R * range(r, 0.85, 1.12); sides.push([n, rr]); push(n, rr); }
    [[-1, end0], [1, end1]].forEach(([s, type]) => {
      if (type === 'flat') { const n = norm(add(mul(a, s), [range(r, -0.25, 0.25), range(r, -0.25, 0.25), range(r, -0.25, 0.25)])); push(n, dot(n, mul(a, s * L / 2))); return; }
      const ph = slope + range(r, -0.08, 0.08); for (const [n, rr] of sides) { const m = norm(add(mul(n, Math.cos(ph)), mul(a, s * Math.sin(ph)))); push(m, (rr * Math.cos(ph) + L / 2 * Math.sin(ph)) * range(r, 0.97, 1.03)); }
      push(mul(a, s), L / 2 + R / Math.tan(ph) * range(r, 0.55, 0.95));
    });
    return { planes, center, radius: Math.hypot(L / 2 + R * 1.5, R * 1.3), mat, axis: a };
  }
  function rock(r, center, [rx, ry, rz]) {
    const planes = [], N = 30; for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + 0.5) / N, q = Math.sqrt(1 - y * y), t = i * 2.39996 + range(r, -0.4, 0.4), n = norm([q * Math.cos(t) + range(r, -0.2, 0.2), y + range(r, -0.2, 0.2), q * Math.sin(t) + range(r, -0.2, 0.2)]); planes.push([...n, Math.hypot(rx * n[0], ry * n[1], rz * n[2]) * range(r, 0.8, 1.02) + dot(n, center)]); }
    return { planes, center, radius: Math.max(rx, ry, rz) * 1.7, mat: 1, axis: [0, 1, 0] };
  }
  function slab(r, center, [w, h, d], yaw) {
    const planes = [], push = (n, dist) => { n = rot(norm(n), range(r, -0.04, 0.04), yaw, range(r, -0.04, 0.04)); planes.push([...n, dist + dot(n, center)]); };
    push([1, 0, 0], w); push([-1, 0, 0], w); push([0, 1, 0], h); push([0, -1, 0], h); push([0, 0, 1], d); push([0, 0, -1], d);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) push([sx / w, 0, sz / d], (2 - range(r, 0.08, 0.3)) / Math.hypot(1 / w, 1 / d));
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) push([sx / w, sy / h, 0], (2 - range(r, 0.05, 0.18)) / Math.hypot(1 / w, 1 / h));
    return { planes, center, radius: Math.hypot(w, h, d) * 1.3, mat: 0, axis: [0, 1, 0] };
  }
  function octa(r, center, R, turn) {
    const planes = [], T = (n) => rot(n, ...turn), push = (n, d) => { n = T(norm(n)); planes.push([...n, d + dot(n, center)]); };
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) push([x, y, z], R / Math.sqrt(3) * range(r, 0.94, 1.06));
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const n = [0, 0, 0]; n[i] = s; push(n, R * range(r, 0.82, 0.94)); }
    return { planes, center, radius: R * 1.3, mat: 0, axis: T([0, 1, 0]) };
  }
  function cube(r, center, h, turn) {
    const planes = [], T = (n) => rot(n, ...turn), push = (n, d) => { n = T(norm(n)); planes.push([...n, d + dot(n, center)]); };
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const n = [0, 0, 0]; n[i] = s; push(n, h * range(r, 0.93, 1.07)); }
    for (let i = 0; i < 3; i++) for (const a of [-1, 1]) for (const b of [-1, 1]) { const n = [0, 0, 0]; n[(i + 1) % 3] = a; n[(i + 2) % 3] = b; push(n, h * Math.SQRT2 * range(r, 0.9, 0.95)); }
    return { planes, center, radius: h * 2.1, mat: 0, axis: T([0, 1, 0]) };
  }
  function shard(r, center, [rx, ry, rz]) {
    const planes = [], N = 13; for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + 0.5) / N, q = Math.sqrt(1 - y * y), t = i * 2.39996 + range(r, -0.7, 0.7), n = norm([q * Math.cos(t) + range(r, -0.35, 0.35), y + range(r, -0.3, 0.3), q * Math.sin(t) + range(r, -0.35, 0.35)]); planes.push([...n, Math.hypot(rx * n[0], ry * n[1], rz * n[2]) * range(r, 0.62, 1.02) + dot(n, center)]); }
    return { planes, center, radius: Math.max(rx, ry, rz) * 2, mat: 0, axis: norm([range(r, -1, 1), 1, 0]) };
  }

  // ---------- Gatunki ----------
  const KINDS = {
    rubin(r) {
      const b = [rock(r, [0, -0.34, -0.05], [1.25, 0.48, 0.7]), rock(r, [range(r, -0.7, -0.4), -0.2, 0.2], [0.45, 0.3, 0.35]), rock(r, [range(r, 0.4, 0.7), -0.25, 0.25], [0.45, 0.28, 0.35])], n = 7;
      for (let i = 0; i < n; i++) { const x = (i / (n - 1) - 0.5) * 1.7 + range(r, -0.15, 0.15), main = i === Math.floor(n / 2), axis = [x * 0.75 + range(r, -0.25, 0.25), 1, range(r, -0.1, 0.8)], L = main ? range(r, 0.95, 1.2) : range(r, 0.45, 0.85), R = main ? range(r, 0.27, 0.34) : range(r, 0.17, 0.27); b.push(prism(r, { center: add([x * 0.8, -0.2, range(r, -0.1, 0.35)], mul(norm(axis), L * 0.35)), axis, radius: R, length: L, slope: 0.72 })); }
      return { bodies: b, tilt: 0.15, color: [0.42, 0.012, 0.03] };
    },
    szafir(r) {
      const ang = range(r, 0.08, 0.2), a = [Math.cos(ang), Math.sin(ang), range(r, -0.12, 0.12)], R = range(r, 0.4, 0.47), split = range(r, -0.1, 0.4), L0 = 1.2 + split, L1 = 1.2 - split, gap = 0.015, off = [range(r, -0.02, 0.02), range(r, -0.03, 0.03), 0];
      return { tilt: 0.2, color: [0.045, 0.13, 0.38], bodies: [prism(r, { center: mul(a, split - L0 / 2 - gap), axis: a, radius: R, length: L0, end1: 'flat', slope: 0.95 }), prism(r, { center: add(mul(a, split + L1 / 2 + gap), off), axis: a, radius: R * range(r, 0.9, 1), length: L1, end0: 'flat', slope: 0.95 })] };
    },
    kwarc(r) {
      const R = range(r, 0.5, 0.6);
      return { tilt: 0.1, color: [0.5, 0.48, 0.44], bodies: [prism(r, { center: [-0.42, range(r, -0.12, 0), 0], axis: [1, range(r, 0.05, 0.45), range(r, 0.1, 0.5)], radius: R, length: range(r, 0.7, 1), slope: 0.85 }), prism(r, { center: [0.52, range(r, 0, 0.15), -0.1], axis: [range(r, 0.4, 1), range(r, 0.4, 0.9), range(r, 0.2, 0.8)], radius: R * range(r, 0.75, 0.95), length: range(r, 0.3, 0.7), slope: 0.85 })] };
    },
    ametyst(r) {                                           // geoda: skalna misa, a w niej wieniec ostrzy skierowanych do środka
      const b = [rock(r, [0, 0, -0.55], [1.12, 0.72, 0.3])];
      for (let i = 0; i < 14; i++) { const t = i / 14 * 6.283 + range(r, -0.06, 0.06), k = range(r, 0.9, 1.08); b.push(rock(r, [Math.cos(t) * 1.07 * k, Math.sin(t) * 0.66 * k, -0.3], [0.29, 0.22, 0.25])); }
      const n = 9, phase = r() * 6.28; for (let i = 0; i < n; i++) { const t = phase + i / n * 6.283 + range(r, -0.12, 0.12), axis = norm([-Math.cos(t) + range(r, -0.15, 0.15), -Math.sin(t) * 0.75 + range(r, -0.15, 0.15), range(r, 0.25, 0.6)]), L = range(r, 0.25, 0.6), R = range(r, 0.14, 0.22); b.push(prism(r, { center: add([Math.cos(t) * 0.82, Math.sin(t) * 0.5, -0.08], mul(axis, L * 0.45)), axis, radius: R, length: L, slope: 0.62 })); }
      return { bodies: b, tilt: 0, color: [0.3, 0.09, 0.5] };
    },
    cytryn(r) {                                            // wachlarz cienkich igieł z jednego punktu
      const b = [rock(r, [0, -0.66, 0], [0.5, 0.24, 0.38])], n = 13;
      for (let i = 0; i < n; i++) { const ang = (i / (n - 1) - 0.5) * 2.5 + range(r, -0.09, 0.09), axis = norm([Math.sin(ang), Math.cos(ang), range(r, -0.25, 0.45)]), L = range(r, 0.8, 1.3) * (1 + 0.15 * Math.cos(ang) * (i % 2 ? -1 : 1)), R = range(r, 0.065, 0.11); b.push(prism(r, { center: add([Math.sin(ang) * 0.12, -0.6, range(r, -0.08, 0.12)], mul(axis, L * 0.52)), axis, radius: R, length: L, slope: 1.0 })); }
      return { bodies: b, tilt: 0.08, color: [0.72, 0.43, 0.015] };
    },
    pomarancz(r) {                                         // zrost ośmiościanów
      const b = [rock(r, [0, -0.6, -0.2], [0.95, 0.28, 0.5])], turn = () => [range(r, -0.3, 0.3), range(r, 0.3, 1.2), range(r, -0.3, 0.3)];
      b.push(octa(r, [range(r, -0.1, 0.1), 0.04, 0], range(r, 0.82, 0.9), turn())); b.push(octa(r, [-0.82, range(r, -0.34, -0.2), 0.15], range(r, 0.46, 0.56), turn())); b.push(octa(r, [0.8, range(r, -0.3, -0.15), 0.1], range(r, 0.5, 0.62), turn())); b.push(octa(r, [range(r, 0.3, 0.5), -0.44, 0.55], range(r, 0.26, 0.34), turn()));
      return { bodies: b, tilt: 0.22, color: [0.75, 0.19, 0.008] };
    },
    indygo(r) {                                            // zrost sześcianów pod różnymi kątami
      const b = [rock(r, [0, -0.6, -0.2], [1, 0.28, 0.5])], q = (x, y, z, h) => b.push(cube(r, [x + range(r, -0.05, 0.05), y + range(r, -0.04, 0.04), z], h * range(r, 0.92, 1.08), [range(r, 0.2, 0.55), range(r, 0.35, 1.2), range(r, -0.4, 0.4)]));
      q(-0.12, 0.04, 0, 0.45); q(0.6, -0.17, 0.2, 0.34); q(-0.77, -0.23, 0.15, 0.29); q(0.44, 0.34, -0.25, 0.24); q(0.14, -0.42, 0.55, 0.19); q(1.03, -0.38, 0, 0.17);
      return { bodies: b, tilt: 0.12, color: [0.085, 0.035, 0.36] };
    },
    obsydian(r) {
      const b = [rock(r, [0, -0.62, -0.25], [0.95, 0.27, 0.5])]; b.push(shard(r, [-0.1, 0.04, 0], [1, 0.75, 0.6])); b.push(shard(r, [0.78, -0.3, 0.25], [0.55, 0.42, 0.4])); b.push(shard(r, [-0.85, -0.4, 0.3], [0.4, 0.3, 0.35]));
      return { bodies: b, tilt: 0.15, color: [0.035, 0.035, 0.05], glass: 1 };
    },
    szmaragd(r) {
      const b = [rock(r, [0, -0.12, -0.2], [0.95, 0.27, 0.45])], layers = 3;
      for (let l = 0; l < layers; l++) { const y = -0.32 + l * 0.27; for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.68 + range(r, -0.18, 0.18) + (l - 1) * 0.2; b.push(slab(r, [x, y + range(r, -0.05, 0.05), range(r, -0.2, 0.25)], [range(r, 0.38, 0.62), range(r, 0.11, 0.16), range(r, 0.2, 0.36)], range(r, 0.12, 0.42))); } }
      return { bodies: b, tilt: 0.42, color: [0.06, 0.27, 0.13] };
    },
  };

  // ---------- Shader: promień przez bryły, załamanie, chmury w środku, pęknięcia i brud ----------
  const VS = '#version 300 es\nvoid main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position=vec4(p*2.-1.,0,1); }';
  const FS = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D uData; uniform vec4 uView; uniform vec2 uHalf; uniform int uCount; uniform vec3 uColor; uniform float uSeed,uCrack,uDirt,uSize,uGlass,uCap,uWin,uWet,uHost,uBreak; uniform vec3 uHA,uHB,uHC,uGlow; out vec4 frag;
float hash(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+1.7; a*=.5; } return s; }
float crackNet(vec3 p){ vec3 i=floor(p),f=fract(p); float a=8.,b=8.; for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec3 g=vec3(x,y,z), c=g+vec3(hash(i+g),hash(i+g+7.1),hash(i+g+13.7)); float d=length(c-f); if(d<a){b=a;a=d;} else if(d<b) b=d; } return b-a; }
bool hit(int body,int cnt,vec3 ro,vec3 rd,out float t0,out float t1,out vec3 n0,out vec3 n1,out float edge){
  t0=-1e9; t1=1e9; float second=-1e9;
  for(int i=0;i<cnt;i++){ vec4 p=texelFetch(uData,ivec2(3+i,body),0); float den=dot(p.xyz,rd), dist=p.w-dot(p.xyz,ro);
    if(abs(den)<1e-6){ if(dist<0.) return false; continue; } float t=dist/den;
    if(den<0.){ if(t>t0){second=t0;t0=t;n0=p.xyz;} else second=max(second,t); } else if(t<t1){t1=t;n1=p.xyz;}
    if(t0>t1) return false; }
  edge=t0-second; return true; }
vec3 env(vec3 d){ float k=pow(max(dot(d,normalize(vec3(-.5,.7,.5))),0.),6.)*1.6+pow(max(dot(d,normalize(vec3(.8,.15,.4))),0.),14.)*1.1+pow(max(dot(d,normalize(vec3(.1,-.6,-.7))),0.),4.)*.7;
  k*=.35+1.3*noise(d*5.+uSeed); return vec3(.07+k*.8); }
void main(){
  vec2 uv=(gl_FragCoord.xy-uView.xy)/uView.zw*2.-1.; vec3 ro=vec3(uv*uHalf,8.), rd=vec3(0,0,-1);
  float best=1e9, be=1., bexit=0.; int bi=-1; vec3 bn=vec3(0);
  for(int b=0;b<uCount;b++){ vec4 m=texelFetch(uData,ivec2(0,b),0), s=texelFetch(uData,ivec2(1,b),0); vec3 o=ro; float wob=m.y>.5?.09:.022;
    o.xy+=(vec2(fbm(vec3(ro.xy*7.,uSeed)),fbm(vec3(ro.xy*7.,uSeed+9.)))-.5)*wob; if(length(o.xy-s.xy)>s.w) continue;
    float t0,t1,e; vec3 n0,n1; if(hit(b,int(m.x),o,rd,t0,t1,n0,n1,e)&&t0<best){ best=t0; bi=b; bn=n0; be=e; bexit=t1; } }
  if(bi<0){ frag=vec4(0); return; }
  vec4 meta=texelFetch(uData,ivec2(0,bi),0); vec3 axis=texelFetch(uData,ivec2(2,bi),0).xyz; vec3 p=ro+rd*best, q=p/uSize+uSeed, L=normalize(vec3(-.5,.7,.6));
  float grain=fbm(q*14.); vec3 bump=vec3(noise(q*11.),noise(q*11.+4.),noise(q*11.+8.))-.5;
  vec3 rockBase=mix(vec3(.17,.12,.075),vec3(.52,.44,.31),smoothstep(.3,.7,fbm(q*5.))); rockBase*=.6+.8*noise(q*38.);
  vec3 rn=normalize(bn+bump*1.3), rockCol=rockBase*(.22+.95*max(dot(rn,L),0.)), col;
  if(meta.y>.5 && uHost>.5){
    // bryła terenu (edytor złóż w biomach): tony biomu, pokrywa na wierzchu (śnieg, mech, wydma), szczeliny, a przez cienkie miejsca prześwituje kryształ
    vec3 ctr=texelFetch(uData,ivec2(1,bi),0).xyz, rad=normalize((p-ctr)*vec3(1.,1.5,1.2)), hn=normalize(mix(bn,rad,.6)+bump*.9);
    float f1=fbm(q*4.), f2=noise(q*34.), f3=fbm(q*14.);
    vec3 m=mix(uHA,uHB,smoothstep(.3,.7,f1))*(.6+.8*f2)*(.75+.5*f3);
    float cap=smoothstep(.45,.7,hn.y+(f3-.5)*.7)*uCap; m=mix(m,uHC*(.8+.4*f2),cap);
    vec3 hc=m*(vec3(.3,.34,.42)+vec3(1.,.95,.85)*.85*max(dot(hn,L),0.)); hc+=pow(max(dot(reflect(rd,hn),L),0.),40.)*uWet*.5;
    float fis=1.-smoothstep(0.,.045+.07*uBreak,crackNet(q*2.3)), thick=1e9;
    for(int b=0;b<uCount;b++){ vec4 mm=texelFetch(uData,ivec2(0,b),0); if(mm.y>.5) continue; vec4 s2=texelFetch(uData,ivec2(1,b),0); if(length(ro.xy-s2.xy)>s2.w) continue;
      float a0,a1,ae; vec3 an0,an1; if(hit(b,int(mm.x),ro,rd,a0,a1,an0,an1,ae)) thick=min(thick,max(a0-best,0.)); }
    hc=mix(hc,hc*.3,fis*.7*(1.-cap*.6));
    if(thick<1e8){ float win=smoothstep(.5,.78,fbm(q*2.2+7.))*uWin, v=clamp(win+fis*.9,0.,1.)*exp(-thick*(3.4-1.8*uWin)); vec3 gw=uGlow*(.9+1.5*pow(noise(q*55.),3.))+.1; hc=mix(hc,gw,v*.85)+uGlow*v*.35; }
    col=hc;
  }
  else if(meta.y>.5) col=rockCol;
  else{
    float wear=step(.001,uDirt);
    vec3 n=normalize(bn+bump*mix(.03,.24,wear)+(vec3(noise(q*3.),noise(q*3.+5.),noise(q*3.+9.))-.5)*mix(.1,.3,wear));
    vec3 r1=refract(rd,n,1./1.65); float t0,t1,e; vec3 n0,n1=-n; float len=.6;
    if(hit(bi,int(meta.x),p-n*.002,r1,t0,t1,n0,n1,e)) len=t1;
    vec3 r2=reflect(r1,-n1); float inner=env(r2).x, cloud=0.;
    for(int i=1;i<=4;i++) cloud+=fbm((p+r1*len*float(i)/5.)/uSize*3.5+uSeed); cloud/=4.;
    float light=.45+.55*max(dot(n,L),0.);
    vec3 body=uColor*(light*mix(.75+1.1*smoothstep(.3,.72,cloud),.45+1.9*smoothstep(.3,.72,cloud),max(wear,step(.001,uCrack)))+inner*1.1);
    body*=mix(1.2,.7,clamp(len/1.4,0.,1.));
    float F=.04+.96*pow(1.-max(dot(n,-rd),0.),5.), spec=pow(max(dot(reflect(rd,n),L),0.),30.);
    col=body+env(reflect(rd,n))*F*.6+spec*.3+pow(inner,3.)*.08;
    if(uGlass>.5){
      vec3 wave=vec3(0);
      for(int k=0;k<3;k++){ vec3 h=vec3(float(k)+2.,uSeed,5.), c=(vec3(hash(h),hash(h+3.1),hash(h+7.7))-.5)*vec3(2.4,1.7,1.4), d=p/uSize-c; float l=length(d); wave+=d/l*sin(l*30.+noise(q*2.))*smoothstep(1.5,.2,l); }
      vec3 gn=normalize(bn+wave*.035), rf=normalize(reflect(rd,gn)+vec3(p.xy/uSize*.45,0));
      float band=pow(sin(rf.x*3.2+rf.y*2.3+uSeed)*.5+.5,5.), soft=pow(max(dot(rf,normalize(vec3(-.5,.6,.6))),0.),5.), side=pow(max(dot(rf,normalize(vec3(.9,.1,.35))),0.),8.), sharp=pow(max(dot(rf,normalize(vec3(-.3,.5,.8))),0.),60.), rimG=pow(1.-max(dot(gn,-rd),0.),2.);
      col=vec3(.022,.022,.028)+vec3(.008)*max(dot(gn,L),0.)+soft*vec3(.42,.45,.54)+band*vec3(.26,.29,.38)+side*vec3(.2,.17,.3)+sharp*.8+rimG*vec3(.16,.17,.22);
      col+=(1.-smoothstep(0.,.03,be))*vec3(.32,.34,.42);
      float u=dot(p.xy/uSize,vec2(.8,1.))+dot(bn,vec3(1.7,-1.3,.9)), streak=exp(-pow(fract(u*.85)-.5,2.)*90.)+.5*exp(-pow(fract(u*.85)-.68,2.)*900.);
      col+=streak*vec3(.2,.22,.3)*(.35+max(dot(bn,L),0.))*(1.+wave.x*.3); col+=pow(max(dot(bn,L),0.),3.)*vec3(.09,.1,.14);
    }
    float clean=(1.-wear)*step(uCrack,.001), g1=pow(max(dot(r2,normalize(vec3(.4,.5,.75))),0.),3.), g2=pow(max(dot(reflect(r2,-n0),normalize(vec3(-.6,.2,.6))),0.),5.);
    col+=clean*(uColor*(1.-.65*dot(uColor,vec3(.6)))*(g1+g2)+pow(max(dot(reflect(rd,n),L),0.),90.)*.35);
    col*=1.-clean*.3*smoothstep(.3,.6,dot(uColor,vec3(.333)));
    float st=noise(vec3(dot(q,axis)*34.,uSeed,0)); col*=1.+(st-.5)*.2*(1.-.7*clean);
    col+=(1.-smoothstep(0.,.022*uSize,be))*(uColor*.45+.08)*smoothstep(.25,.8,noise(q*9.))*1.3;
    if(uCrack>0.){
      vec3 lp=p/uSize; float dark=0., glint=0.;
      for(int k=0;k<11;k++){ vec3 h=vec3(float(k),uSeed,1.), c=(vec3(hash(h),hash(h+3.1),hash(h+7.7))-.5)*vec3(2.6,1.3,1.), pn=normalize(vec3(hash(h+11.3),hash(h+17.9),hash(h+23.2))-.5);
        float jag=(noise(q*6.+float(k))-.5)*.09+(noise(q*19.)-.5)*.025, d=dot(lp-c,pn)+jag, reach=smoothstep(1.,.35,length(lp-c)/(.35+uCrack*.65)), w=.004+.012*reach;
        dark=max(dark,(1.-smoothstep(w*.4,w,abs(d)))*reach); glint=max(glint,smoothstep(0.,w,d)*(1.-smoothstep(w,.11,d))*reach*noise(q*4.+float(k)*3.)); }
      col+=glint*(uColor*.6+.16+.22*uGlass); col=mix(col,col*.2+vec3(.035,.028,.016),dark*.95);
    }
    float rough=smoothstep(.42,.75,fbm(q*6.+21.)); col=mix(col,col*(.55+.9*noise(q*45.))+.025,rough*.8*wear);
    float rim=(1.-smoothstep(0.,.09*uSize,be))*smoothstep(.48,.7,fbm(q*7.+5.))*step(.001,uDirt); col=mix(col,rockCol*1.2,rim*min(1.,uDirt*1.6)*(1.-.5*uGlass));
    float low=smoothstep(.2,-.7,p.y/uSize), dm=smoothstep(.64,.76,fbm(q*3.3+11.)+low*.17+(uDirt-.5)*.35)*step(.001,uDirt); col=mix(col,rockCol,dm*mix(.93,.7,uGlass));
  }
  col*=1.+(grain-.5)*.2*step(.001,uDirt);
  frag=vec4(pow(col/(1.+col*.18),vec3(.95)),1);
}`;

  let gl = null, cv = null, U = null, tex = null, nieDa = false;
  function przygotuj() {
    if (gl || nieDa) return !!gl;
    try {
      cv = document.createElement('canvas'); cv.width = SZER; cv.height = WYS; gl = cv.getContext('webgl2', { preserveDrawingBuffer: true, premultipliedAlpha: false, alpha: true });
      if (!gl) throw new Error('webgl2');
      const sh = (t, z) => { const s = gl.createShader(t); gl.shaderSource(s, z); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
      const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr)); gl.useProgram(pr);
      U = (n) => gl.getUniformLocation(pr, n); tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      return true;
    } catch (e) { console.warn('Kryształy bez WebGL 2:', e.message); gl = null; nieDa = true; return false; }
  }

  function rysuj(kolor, j, n) {
    const rodz = GATUNEK[kolor] || 'kwarc', ci = Object.keys(GATUNEK).indexOf(kolor), seed = (90001 + ci * 131 + j * 17 + n * 7919) >>> 0, r = rng(seed), size = 0.95;
    const dirty = j <= 1 || (j === 2 && n % 2 === 0), cracked = j <= 1 || (j === 2 && n % 2 === 1);
    const sp = KINDS[rodz](r); if (!dirty) sp.bodies = sp.bodies.filter((b) => b.mat === 0);
    if (!cracked && rodz === 'szafir') sp.bodies = [prism(r, { center: [0, 0, 0], axis: sp.bodies[0].axis, radius: range(r, 0.4, 0.47), length: 2.4, slope: 0.95 })];
    const data = new Float32Array(TW * MAXB * 4), tilt = sp.tilt + range(r, -0.07, 0.07), yaw = range(r, -0.2, 0.2), roll = range(r, -0.08, 0.08), T = (v) => rot(v, tilt, yaw, roll), bodies = sp.bodies.slice(0, MAXB);
    bodies.forEach((b, i) => { const c = mul(T(b.center), size), at = (k) => (i * TW + k) * 4; data.set([Math.min(b.planes.length, MAXP), b.mat, 0, 0], at(0)); data.set([...c, b.radius * size + 0.1], at(1)); data.set([...T(b.axis), 0], at(2)); b.planes.slice(0, MAXP).forEach(([x, y, z, d], k) => data.set([...T([x, y, z]), d * size], at(3 + k))); });
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, TW, MAXB, 0, gl.RGBA, gl.FLOAT, data);
    gl.viewport(0, 0, SZER, WYS); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform4f(U('uView'), 0, 0, SZER, WYS); gl.uniform2f(U('uHalf'), 1.9, 1.16); gl.uniform1i(U('uCount'), bodies.length); gl.uniform3fv(U('uColor'), sp.color); gl.uniform1f(U('uSeed'), (seed % 997) / 31); gl.uniform1f(U('uSize'), size);
    gl.uniform1f(U('uHost'), 0); gl.uniform1f(U('uBreak'), 0); gl.uniform1f(U('uCrack'), cracked ? 0.85 : 0); gl.uniform1f(U('uDirt'), dirty ? 0.85 : 0); gl.uniform1f(U('uGlass'), sp.glass || 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    return cv.toDataURL('image/png');
  }

  // Gotowe obrazki w pamięci. Na klatkę rysuje najwyżej kilka nowych, resztę oddaje jako null (undefined: jeszcze nie, okno odświeży się samo; null: bez WebGL 2, zostaje kropka).
  const pamiec = new Map(); let klatka = 0, ile = 0;
  function obraz(k, n = 0) {
    if (!k) return null; const kl = `${k.kolor}:${k.j}:${n % 6}`; if (pamiec.has(kl)) return pamiec.get(kl);
    const t = Math.floor(performance.now() / 50); if (t !== klatka) { klatka = t; ile = 0; } if (!przygotuj()) return null; if (ile >= 4) return undefined; ile++;
    let u = null; try { u = rysuj(k.kolor, k.j, n % 6); } catch (e) { console.warn(e); } pamiec.set(kl, u); return u;
  }
  // Złoża na mapie (według edytora złóż autora): same kryształy bez skały, wielkość i liczba brył z kolumny 0–3 (ile kryształów zostało),
  // brud i pęknięcia z jakości jak wyżej. Zwraca płótno do drawImage; undefined: jeszcze nie (budżet klatki), null: bez WebGL 2.
  const SZ = [0.62, 0.8, 0.98, 1.18], FR = [0.25, 0.5, 0.75, 1];
  // Bryła terenu, z której wydobywa się kryształy (edytor złóż w biomach autora). A, B: tony, C: pokrywa, cap: jej siła, win: prześwit, h: wysokość, wet: połysk.
  const BIOMY = {
    plaza: { A: [0.6, 0.48, 0.29], B: [0.8, 0.67, 0.43], C: [0.79, 0.66, 0.43], cap: 0.6, win: 0.3, h: 0.7, wet: 0 },
    laka: { A: [0.18, 0.15, 0.06], B: [0.31, 0.29, 0.12], C: [0.33, 0.32, 0.11], cap: 0.9, win: 0.25, h: 0.78, wet: 0 },
    las: { A: [0.13, 0.1, 0.05], B: [0.25, 0.22, 0.09], C: [0.2, 0.22, 0.08], cap: 0.8, win: 0.25, h: 0.8, wet: 0 },
    bagno: { A: [0.15, 0.15, 0.06], B: [0.3, 0.3, 0.11], C: [0.29, 0.3, 0.1], cap: 0.5, win: 0.3, h: 0.65, wet: 1 },
    skaly: { A: [0.42, 0.39, 0.37], B: [0.74, 0.71, 0.67], C: [0.72, 0.69, 0.66], cap: 0, win: 0.25, h: 1, wet: 0 },
    snieg: { A: [0.76, 0.79, 0.85], B: [0.96, 0.9, 0.83], C: [0.97, 0.92, 0.85], cap: 0.9, win: 0.85, h: 0.85, wet: 0.5 },
  };
  const BLASK = { rubin: [1, 0.2, 0.25], szafir: [0.3, 0.55, 1], kwarc: [0.85, 0.92, 1], szmaragd: [0.25, 1, 0.55], ametyst: [0.75, 0.4, 1], cytryn: [1, 0.82, 0.25], pomarancz: [1, 0.55, 0.15], indygo: [0.45, 0.35, 1], obsydian: [0.6, 0.5, 0.9] };
  function bryla(r, h, n) { const b = [rock(r, [range(r, -0.1, 0.1), -0.1, 0], [1.1, 0.78 * h, 0.8])]; for (let i = 0; i < n; i++) { const t = i * 2.4 + r(); b.push(rock(r, [Math.cos(t) * 0.85, -0.3 * h - 0.1, Math.sin(t) * 0.55], [range(r, 0.4, 0.55), 0.38 * h, range(r, 0.3, 0.45)])); } return b; }
  // Złoże z edytora „Rozpad złoża” autora: bryła terenu (główna i 3 boczne) i kryształy w środku. Jedna scena na złoże, więc kolejne podejścia
  // (kolumny 3 → 0) tylko ją zmniejszają: odpada boczna bryła, wylatuje część kryształów i odłamki, na końcu zostaje pył.
  const sceny = new Map();
  function scena(kolor, j, n, bm) {
    const kl = `${kolor}:${j}:${n}:${bm}`; if (sceny.has(kl)) return sceny.get(kl);
    const rodz = GATUNEK[kolor] || 'kwarc', ci = Object.keys(GATUNEK).indexOf(kolor), seed = (2024 * 1009 + ci * 131 + n * 7919 + j * 3) >>> 0, r = rng(seed), B = BIOMY[bm] || BIOMY.skaly;
    const sp = KINDS[rodz](r, 1); let cr = sp.bodies.filter((b) => b.mat === 0);
    for (let i = cr.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [cr[i], cr[k]] = [cr[k], cr[i]]; }
    cr = cr.slice(0, MAXB - 9);
    const debris = [0, 1, 2, 3].map(() => Array.from({ length: 5 }, () => { const c = [range(r, -0.8, 0.8), range(r, -0.1, 0.4), range(r, -0.5, 0.5)]; return { b: rock(r, c, [range(r, 0.12, 0.2), range(r, 0.08, 0.14), range(r, 0.1, 0.16)]), dir: norm([c[0] + range(r, -0.4, 0.4), range(r, 0.2, 0.9), c[2] + range(r, -0.4, 0.4)]), w: [range(r, 2, 5), range(r, 2, 5), range(r, 1, 4)] }; }));
    const sc = { rodz, B, sp, cr, debris, hb: bryla(r, B.h, 3), nk: FR.map((f) => Math.max(1, Math.ceil(cr.length * f))), tilt: 0.55, yaw: range(r, -0.4, 0.4), roll: range(r, -0.05, 0.05), seed,
      dirty: j <= 1 || (j === 2 && n % 2 === 0), cracked: j <= 1 || (j === 2 && n % 2 === 1) };
    sceny.set(kl, sc); return sc;
  }
  // k: kolumna przed podejściem (0–3), k2: po nim (-1: złoże wyczerpane), ph: 0 spokój, 1 drżenie (p 0–1, przy wydobyciu), 2 rozpad (tau 0–1)
  function rysujScene(sc, k, k2, ph, p, tau, t) {
    const burst = ph === 2, items = [], size = burst ? SZ[Math.max(0, k2)] : SZ[k], fin = burst && k2 < 0, inv = Math.max(0, 1 - tau), odpada = (i) => burst && i > k2;
    const sh = ph === 1 ? [Math.sin(t * 70) * 0.035 * p, Math.cos(t * 93) * 0.025 * p, 0] : [0, 0, 0];
    items.push({ b: sc.hb[0], size, s: 1, sc: fin ? Math.pow(inv, 0.7) : 1, o: sh });
    for (let i = 1; i <= k; i++) { const b = sc.hb[i];
      if (odpada(i)) { const d = norm([b.center[0] || 0.1, 0, b.center[2] || 0.1]); items.push({ b, size: SZ[k], s: 1, sc: Math.pow(inv, 0.8), o: [d[0] * tau * 1.7, 0.5 * tau - 1.3 * tau * tau, d[2] * tau * 1.7], spin: [tau * 3, tau * 2.2, tau * 1.4] }); }
      else items.push({ b, size, s: 1, o: sh }); }
    sc.cr.forEach((b, j) => { if (j >= sc.nk[k]) return;
      if (burst && (k2 < 0 || j >= sc.nk[k2])) items.push({ b, size: SZ[k], s: 0.5, sc: inv, o: [0, -0.12 + tau * 1.5, 0], spin: [tau * 4, 0, tau * 3] });
      else items.push({ b, size, s: 0.5, o: add([0, -0.12, 0], sh) }); });
    if (burst) sc.debris[k].forEach((d) => items.push({ b: d.b, size: SZ[k], s: 1, sc: inv, o: [d.dir[0] * tau * 2.2, d.dir[1] * tau * 2.2 - 1.6 * tau * tau + 0.3 * tau, d.dir[2] * tau * 2.2], spin: [tau * d.w[0], tau * d.w[1], tau * d.w[2]] }));
    const T = (v) => rot(v, sc.tilt, sc.yaw, sc.roll), data = new Float32Array(TW * MAXB * 4); let n = 0;
    for (const it of items) {
      const s = it.s * (it.sc === undefined ? 1 : it.sc); if (s < 0.03 || n >= MAXB) continue;
      const b = it.b, o = it.o, at = (q) => (n * TW + q) * 4, C = mul(T(add(mul(b.center, s), o)), it.size), sn = (v) => T(it.spin ? rot(v, ...it.spin) : v);
      data.set([Math.min(b.planes.length, MAXP), b.mat, 0, 0], at(0)); data.set([...C, b.radius * s * it.size + 0.1], at(1)); data.set([...sn(b.axis), 0], at(2));
      b.planes.slice(0, MAXP).forEach(([x, y, z, d], q) => { const nn = sn([x, y, z]); data.set([...nn, dot(nn, C) + (d - dot([x, y, z], b.center)) * s * it.size], at(3 + q)); });
      n++;
    }
    const B = sc.B;
    gl.uniform1f(U('uHost'), 1); gl.uniform3fv(U('uHA'), B.A); gl.uniform3fv(U('uHB'), B.B); gl.uniform3fv(U('uHC'), B.C); gl.uniform1f(U('uCap'), B.cap); gl.uniform1f(U('uWin'), B.win); gl.uniform1f(U('uWet'), B.wet); gl.uniform3fv(U('uGlow'), BLASK[sc.rodz]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, TW, MAXB, 0, gl.RGBA, gl.FLOAT, data);
    gl.viewport(0, 0, SZER, WYS); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform4f(U('uView'), 0, 0, SZER, WYS); gl.uniform2f(U('uHalf'), 1.9, 1.16); gl.uniform1i(U('uCount'), n); gl.uniform3fv(U('uColor'), sc.sp.color); gl.uniform1f(U('uSeed'), (sc.seed % 997) / 31); gl.uniform1f(U('uSize'), Math.max(SZ[k], 0.6));
    gl.uniform1f(U('uCrack'), sc.cracked ? 0.42 : 0); gl.uniform1f(U('uDirt'), sc.dirty ? 0.36 : 0); gl.uniform1f(U('uGlass'), sc.sp.glass || 0); gl.uniform1f(U('uBreak'), ph === 1 ? p : 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    return cv;
  }
  function zloze(kolor, j, ile, n = 0, bm = 'skaly') {
    const kol = Math.max(0, Math.min(3, ile - 1)), kl = `z:${kolor}:${j}:${kol}:${n % 4}:${bm}`; if (pamiec.has(kl)) return pamiec.get(kl);
    const t = Math.floor(performance.now() / 50); if (t !== klatka) { klatka = t; ile2 = 0; } if (!przygotuj()) return null; if (ile2 >= 2) return undefined; ile2++;
    let u = null; try { rysujScene(scena(kolor, j, n % 4, bm), kol, kol, 0, 0, 0, 0); u = document.createElement('canvas'); u.width = SZER; u.height = WYS; u.getContext('2d').drawImage(cv, 0, 0); } catch (e) { console.warn(e); u = null; }
    pamiec.set(kl, u); return u;
  }
  // Klatka animacji, rysowana na bieżąco (tylko złoże, które się właśnie kopie albo rozpada). Zwraca płótno ważne do następnego rysunku albo null.
  function rozpad(kolor, j, ilePrzed, ilePo, n, bm, ph, p, tau, t) {
    if (!przygotuj()) return null; const k = Math.max(0, Math.min(3, ilePrzed - 1)), k2 = ilePo > 0 ? Math.max(0, Math.min(3, ilePo - 1)) : -1;
    try { return rysujScene(scena(kolor, j, n % 4, bm), k, k2, ph, p, tau, t); } catch (e) { console.warn(e); return null; }
  }
  let ile2 = 0;
  return { GATUNEK, obraz, zloze, rozpad, dziala: () => przygotuj() };
})();
