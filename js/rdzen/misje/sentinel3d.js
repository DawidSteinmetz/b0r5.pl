// Prom desantowy klasy Sentinel w pełnym 3D (Desant, ?konsola=1): ten sam silnik co statek kuriera wypraw (ZROB_STATEK3D w statek3d.js),
// więc ma ten sam shader, cień, kolizje kadłuba, drogę do rampy i wysokość stopy na rampie. Około 52 m długości (SKALA 1,6): ładownia 26 × 8 m, ławy na 76 miejsc dla 75 ludzi
// (ławy pod burtami) i 6 śmigaczy (rzędem na środku), rampa z tyłu na szerokość dwóch szeregów, kabina z przodu, dwie gondole silników,
// wysoka płetwa i dwa skrzydła dolne, które w locie są rozłożone w dół, a na postoju złożone do góry (część 6 i 7, zawias wzdłuż f).
// Kurs stały jak w dotychczasowym Desancie (PROM_KAT): nos w lewo-dół ekranu, rampa ku kamerze z prawej.
globalThis.SENTINEL3D = (() => {
  const TYL = -11, PODLOGA = 1.8, BIODRO = 2.0, PRZOD = 5, SC = 2.6, SZ = 3.6;      // SC: wewnętrzna ściana ładowni, SZ: burta
  return ZROB_STATEK3D({
    SKALA: 1.6, PODLOGA, TYL, DRZWI: 4.1, TRAP: 6.2, WNETRZE: -4.5, STOPA: -16.9, BIODRO,
    NOGI: [[10, -2.2], [10, 2.2], [-8.5, -3], [-8.5, 3]],
    OBRYS: [[TYL, 14.2, -3.8, 3.8], [-12.4, 4.5, -6.3, -3.2], [-12.4, 4.5, 3.2, 6.3], [-16.4, TYL, -2.6, 2.6]],
    NAROZNIKI: [[15.6, 4.6], [15.6, -4.6], [5.6, 7.5], [5.6, -7.5], [-13.6, 7.5], [-13.6, -7.5], [-17.6, 3.6], [-17.6, -3.6]],
    BRYLA: [-17.6, 15, -12.5, 12.5, -1.5, 16],
    statek: () => ladownik,
    kurs: () => (typeof PROM_KAT === 'number' ? PROM_KAT : 1.75),
    probki: [-10, -4, 2, 8, 13].flatMap((f) => [-3, 0, 3].map((s) => [f, s])),
    zasieg: [-26, 18, -15, 15],
    otwor: 2.4,
    barwy: { SZARY: [0.5, 0.52, 0.54], JASNY: [0.6, 0.615, 0.625], CIEMNY: [0.19, 0.2, 0.215] },
    glsl: {
      blekit: 'if (v_p.x < -11.9 && abs(abs(v_p.y) - 4.7) < 1.6) { float r = length(vec2(abs(v_p.y), v_p.z) - vec2(4.7, 3.)); k = mix(vec3(.07, .08, .09) + .1 * step(.5, fract(r * 3.4)) + vec3(.02, .06, .08) * smoothstep(1., .0, r), mix(vec3(.25, .7, 1.), vec3(1.), smoothstep(1.2, .2, r)) * 1.2, uMoc); o = vec4(k, 1.); return; }',
      sadza: 'if (abs(v_p.y) > 3.3 && m == 1) k *= mix(.55, 1., smoothstep(-12.2, -9.5, v_p.x));',
      lata: 'vec3(.42, .44, .47)', rdza: '.12',
    },
    dysze: [[-12.4, -4.7, 3, 1.7], [-12.4, 4.7, 3, 1.7]],
    skrzydla: [3.7, 5],
    katSkrzydel: (sk) => -(1 - sk) * 1.9,      // 1: złożone do góry (postój), 0: w dół i na zewnątrz (lot)
    zbuduj(B) {
      const { PANEL, GLADKI, SZYBA, CIEPLE, BLEKIT, KRATA, RAMPA, SZARY, JASNY, CIEMNY, sciana, osiem, klin, pud, toczone, rura, los } = B;
      const WEW = [0.5, 0.52, 0.55], LAWA = [0.3, 0.31, 0.33], CZERW = [1, 0.22, 0.12];
      // Brzuch i podłoga, burty ładowni (lekko pochylone do środka), dach ze skosem
      pud(TYL, PRZOD + 1, -SZ, SZ, 1.3, PODLOGA, CIEMNY, GLADKI);
      for (const z of [-1, 1]) klin([TYL, PRZOD + 1, z < 0 ? -SZ : SC, z < 0 ? -SC : SZ, PODLOGA], [TYL, PRZOD + 1, z < 0 ? -SZ + 0.3 : SC, z < 0 ? -SC : SZ - 0.3, 6]);
      klin([TYL, PRZOD + 1, -SZ + 0.3, SZ - 0.3, 6], [TYL + 0.5, PRZOD + 0.4, -2.5, 2.5, 6.9]); pud(TYL, PRZOD + 1, -SC, SC, 5.8, 6, CIEMNY, GLADKI);
      // Wnętrze: ściany, strop i podłoga oświetlone od środka, ławy pod burtami, śmigacze rzędem, czerwone lampy pod stropem
      const wn = [-3, 0, 3.8], g = 0.02;
      for (const s of [-SC + g, SC - g]) sciana([[TYL + 0.1, s, PODLOGA], [PRZOD, s, PODLOGA], [PRZOD, s, 5.8], [TYL + 0.1, s, 5.8]], wn, WEW, CIEPLE, 0, true);
      sciana([[PRZOD - g, -SC, PODLOGA], [PRZOD - g, SC, PODLOGA], [PRZOD - g, SC, 5.8], [PRZOD - g, -SC, 5.8]], wn, [0.6, 0.6, 0.62], CIEPLE, 0, true);
      sciana([[TYL, -SC, 5.8 - g], [PRZOD, -SC, 5.8 - g], [PRZOD, SC, 5.8 - g], [TYL, SC, 5.8 - g]], wn, [0.34, 0.35, 0.37], CIEPLE, 0, true);
      sciana([[TYL, -SC, PODLOGA + g], [PRZOD, -SC, PODLOGA + g], [PRZOD, SC, PODLOGA + g], [TYL, SC, PODLOGA + g]], [-3, 0, 9], [0.32, 0.33, 0.35], CIEPLE, 0, false);
      for (const s of [-1, 1]) { pud(TYL + 1.2, PRZOD - 0.3, s * SC - s * 0.75, s * SC - s * 0.05, PODLOGA, 2.35, LAWA, CIEPLE); pud(TYL + 1.2, PRZOD - 0.3, s * SC - s * 0.2, s * SC - s * 0.02, 2.35, 3.4, LAWA, CIEPLE);
        for (let f = TYL + 1.6; f < PRZOD - 0.6; f += 1.55) pud(f - 0.06, f + 0.06, s * SC - s * 0.3, s * SC - s * 0.02, 2.35, 3.6, [0.42, 0.43, 0.45], CIEPLE); }
      for (let i = 0; i < 6; i++) {                       // śmigacze 74-Z: kadłubek, siodło, przednie wysięgniki z lotkami
        const f = -7.6 + (i % 3) * 4.2, s = i < 3 ? -0.75 : 0.75;
        pud(f - 1.3, f + 0.9, s - 0.28, s + 0.28, PODLOGA + 0.45, PODLOGA + 1.0, [0.62, 0.63, 0.64], CIEPLE); pud(f - 1, f - 0.2, s - 0.22, s + 0.22, PODLOGA + 1.0, PODLOGA + 1.2, [0.15, 0.15, 0.16], CIEPLE);
        for (const b of [-0.13, 0.13]) pud(f + 0.9, f + 2.4, s + b - 0.05, s + b + 0.05, PODLOGA + 0.75, PODLOGA + 0.85, [0.4, 0.41, 0.42], CIEPLE); pud(f + 2.1, f + 2.5, s - 0.32, s + 0.32, PODLOGA + 0.6, PODLOGA + 1, [0.5, 0.51, 0.52], CIEPLE);
      }
      for (const f of [-8.5, -4.5, -0.5, 3.5]) pud(f - 0.6, f + 0.6, -0.12, 0.12, 5.62, 5.8, CZERW, BLEKIT);
      // Rama otworu z tyłu: słupki, nadproże, lampy
      for (const s of [-SC + 0.08, SC - 0.08]) pud(TYL - 0.18, TYL + 0.1, s - 0.2, s + 0.2, PODLOGA - 0.2, 6.1, JASNY, GLADKI);
      pud(TYL - 0.22, TYL + 0.1, -2.8, 2.8, 5.85, 6.3, JASNY, GLADKI); pud(TYL - 0.26, TYL - 0.18, -1.8, 1.8, 5.95, 6.1, [1, 0.8, 0.6], CIEPLE);
      for (const s of [-3.1, 3.1]) { pud(TYL - 0.12, TYL, s - 0.35, s + 0.35, 2.4, 4.4, CIEMNY, KRATA); pud(TYL - 0.2, TYL - 0.05, s - 0.25, s + 0.25, 4.7, 4.95, CZERW, BLEKIT); }
      // Przód: przegroda, kabina w dwóch kondygnacjach, skośna szyba, nos
      klin([PRZOD + 1, 11.6, -SZ, SZ, 1.3], [PRZOD + 1, 12.8, -3.2, 3.2, 3.7]); klin([PRZOD + 1, 12.6, -3.2, 3.2, 3.7], [PRZOD + 1, 9.8, -2.6, 2.6, 6.9]);
      klin([11.6, 14.2, -2.6, 2.6, 1.5], [12.8, 13.8, -2, 2, 3.2], JASNY); pud(13.6, 14.25, -0.9, 0.9, 1.9, 2.5, CIEMNY, KRATA);
      const skos = (f, s, o) => { const t = (f - 12.6) / (9.8 - 12.6); return [f + 0.75 * o, s * (1 - t * 0.19), 3.7 + t * 3.2 + 0.68 * o]; };
      for (const [a, b] of [[-2.7, -1.45], [-1.3, -0.07], [0.07, 1.3], [1.45, 2.7]]) { const p = (o) => [skos(12.2, a, o), skos(12.2, b, o), skos(11.1, b, o), skos(11.1, a, o)]; osiem([...p(-0.05), ...p(0.07)], [0.1, 0.12, 0.14], SZYBA); }
      for (const s of [-1, 1]) osiem([[9.6, s * 3.05, 4.2], [11.2, s * 3.05, 4.2], [11.2, s * 3.05, 5.2], [9.6, s * 3.05, 5.2], [9.6, s * 3.25, 4.2], [11.2, s * 3.25, 4.2], [11.2, s * 3.25, 5.2], [9.6, s * 3.25, 5.2]], [0.1, 0.12, 0.14], SZYBA);
      // Grzbiet: obudowa czujników, płetwa odchylona do tyłu z ciemną krawędzią
      pud(-7.5, 4, -1.3, 1.3, 6.9, 7.6, SZARY, PANEL, 0, { gora: JASNY }); pud(1, 3, -0.8, 0.8, 7.6, 8, JASNY, GLADKI); rura([2, 0, 8], [2, 0, 8.7], 0.45, JASNY, 0, 12, 0.3);
      osiem([[-9.5, -0.24, 7.6], [-0.5, -0.24, 7.6], [-0.5, 0.24, 7.6], [-9.5, 0.24, 7.6], [-13.2, -0.16, 15.6], [-9.6, -0.16, 15.6], [-9.6, 0.16, 15.6], [-13.2, 0.16, 15.6]]);
      osiem([[-0.9, -0.26, 7.6], [-0.2, -0.26, 7.6], [-0.2, 0.26, 7.6], [-0.9, 0.26, 7.6], [-9.9, -0.18, 15.6], [-9.4, -0.18, 15.6], [-9.4, 0.18, 15.6], [-9.9, 0.18, 15.6]], CIEMNY, GLADKI);
      pud(-13.3, -9.5, -0.3, 0.3, 15.5, 15.85, JASNY, GLADKI);
      // Gondole silników na pylonach, z dyszą z tyłu
      for (const z of [-1, 1]) {
        const s = 4.7 * z; pud(-8.5, 1.5, z < 0 ? -3.9 : 3.4, z < 0 ? -3.4 : 3.9, 2.4, 3.6, SZARY, PANEL);
        toczone(s, 3, [[-12.1, 1.15], [-11.7, 1.5], [-10.8, 1.6], [-10.7, 1.5], [2.6, 1.5], [3.6, 1.25], [4.3, 0.7], [4.5, 0.02]], SZARY); toczone(s, 3, [[-12.1, 1.15], [-11.9, 1.0]], CIEMNY, GLADKI); toczone(s, 3, [[-11.9, 1.0], [-11.92, 0.02]], [0.35, 0.8, 1], BLEKIT);
        pud(4.1, 4.6, s - 0.5, s + 0.5, 2.7, 3.3, CIEMNY, KRATA); rura([-6, s, 4.45], [1, s, 4.45], 0.1, JASNY);
      }
      // Skrzydła dolne, zbudowane złożone do góry (postój); w locie shader obraca je w dół wokół zawiasu (skrzydla w opisie)
      for (const [z, cz] of [[-1, 6], [1, 7]]) {
        const P = (f, s, h) => [f, z * s, h], W = (a, b, s0, s1, h) => [P(a, s0, h), P(b, s0, h), P(b, s1, h), P(a, s1, h)];
        const dol = W(-9.6, 0.6, 3.55, 3.85, 5), gora = W(-11.2, -6.4, 6.1, 6.4, 13.2); osiem([...dol, ...gora], SZARY, PANEL, cz);
        const pas = (t0, t1) => { const m = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t); const gr = (t) => dol.map((p, i) => m(p, gora[i], t)).map((p, i) => [p[0], p[1] + z * (i < 2 ? -0.04 : 0.04), p[2]]); osiem([...gr(t0), ...gr(t1)], CIEMNY, GLADKI, cz); };
        pas(0.5, 0.58); pas(0.95, 1);
        pud(-9.8, 0.8, z < 0 ? -3.95 : 3.35, z < 0 ? -3.35 : 3.95, 4.7, 5.3, JASNY, GLADKI);                       // zawias
      }
      // Drobiazgi na poszyciu: klapy i skrzynki na stałych miejscach
      for (const [f0, f1, s0, s1, z, n] of [[-9, 3.5, -2.2, 2.2, 6.9, 10], [6.5, 9.5, -2.2, 2.2, 6.9, 4], [-10, 4, -6, -3.6, 4.55, 6], [-10, 4, 3.6, 6, 4.55, 6]]) for (let i = 0; i < n; i++) { const a = f0 + los() * (f1 - f0), b = s0 + los() * (s1 - s0), w = 0.15 + los() * 0.35, d = 0.12 + los() * 0.25; pud(a - w, a + w, b - d, b + d, z - 0.1, z + 0.08 + los() * 0.14, los() < 0.5 ? CIEMNY : JASNY, GLADKI); }
      for (let i = 0; i < 14; i++) { const s = i % 2 ? SZ - 0.28 : -SZ + 0.28, f = -10 + los() * 15, z = 2.2 + los() * 3, w = 0.15 + los() * 0.35; pud(f - w, f + w, s - 0.09, s + 0.09, z - 0.15, z + 0.15, los() < 0.4 ? CIEMNY : JASNY, GLADKI); }
      // Rampa na szerokość dwóch szeregów, z szynami po bokach
      const tr = (a, b, s0, s1, z0, z1, k, m) => pud(a, b, s0, s1, z0, z1, k, m, 1); tr(0, 1, -2.4, 2.4, -0.18, 0, JASNY, RAMPA); for (const s of [-2.5, 2.38]) tr(0, 1, s, s + 0.12, -0.22, 0.16, SZARY, GLADKI);
      // Podwozie
      [[10, -2.2], [10, 2.2], [-8.5, -3], [-8.5, 3]].forEach(([f, s], i) => { rura([f, s, 0.9], [f, s, BIODRO], 0.32, JASNY, i + 2, 10); rura([f, s, 0.12], [f, s, 1], 0.18, CIEMNY, i + 2, 8); rura([f + 0.9, s, BIODRO], [f + 0.1, s, 0.7], 0.1, CIEMNY, i + 2, 6); klin([f - 0.8, f + 0.8, s - 0.65, s + 0.65, 0], [f - 0.4, f + 0.4, s - 0.3, s + 0.3, 0.26], SZARY, GLADKI, i + 2); });
    },
  });
})();
