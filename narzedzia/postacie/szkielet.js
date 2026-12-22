// Punkty sterujące szkieletem w układzie [przód, prawo, góra].
// Kształt kończyn i łokcie/kolana wylicza kinematyka odwrotna w plynne.js.
export const NEUTRALNE = [
  { id: 'neutral_luz', nazwa: 'Swobodnie' },
  { id: 'neutral_lewa', nazwa: 'Ciężar na lewej' },
  { id: 'neutral_prawa', nazwa: 'Ciężar na prawej' },
  { id: 'neutral_biodra', nazwa: 'Dłonie na biodrach' },
  { id: 'neutral_skrzyzowane', nazwa: 'Ręce skrzyżowane' },
  { id: 'neutral_tyl', nazwa: 'Ręce za plecami' },
  { id: 'neutral_przod', nazwa: 'Dłonie przed sobą' },
  { id: 'neutral_obserwuje', nazwa: 'Rozgląda się' },
];

const gladko = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

// Każda poza ma stałe punkty podparcia. Faza porusza jedynie tułowiem i głową.
export function neutralna(n, f) {
  if (!NEUTRALNE.some((p) => p.id === n)) return null;
  const o = Math.sin(f), w = Math.sin(f * 0.43);
  const z = {
    mied: [0, 0, 46.7 + 0.22 * o], kreg: [0.035, 0, 1], bark: [0, 1, 0], bio: [0, 1, 0], gl: [1, 0, -0.04],
    st: [[2, -7, 4], [-1, 7, 4]], palce: [[1, -0.25, -0.08], [1, 0.25, -0.08]],
    kol: [[1, -0.15, 0.1], [1, 0.15, 0.1]],
    dlon: [[3, -14.5, 45.5 + 0.3 * o], [2, 14.5, 45.5 + 0.3 * o]],
    lok: [[-1, -0.5, -0.2], [-1, 0.5, -0.2]],
  };
  switch (n) {
    case 'neutral_lewa':
    case 'neutral_prawa': {
      const s = n === 'neutral_lewa' ? -1 : 1;
      z.mied[1] = 2 * s; z.kreg[1] = -0.045 * s; z.bio = [0.04 * s, 1, 0.035 * s];
      z.bark = [-0.06 * s, 1, -0.04 * s]; z.gl = [1, -0.12 * s, -0.04]; break;
    }
    case 'neutral_biodra':
      z.dlon = [[3, -9, 54 + 0.2 * o], [3, 9, 54 + 0.2 * o]];
      z.lok = [[-0.65, -1, 0], [-0.65, 1, 0]]; break;
    case 'neutral_skrzyzowane':
      z.dlon = [[8, 6, 66 + 0.2 * o], [10, -5, 62 + 0.2 * o]];
      z.lok = [[0.1, -1, -0.7], [0.1, 1, -0.7]]; z.kreg = [0.025, 0, 1]; break;
    case 'neutral_tyl':
      z.dlon = [[-7, 2, 49 + 0.2 * o], [-8, -1, 51 + 0.2 * o]];
      z.lok = [[-0.5, -1, 0], [-0.5, 1, 0]]; z.bark = [-0.035, 1, 0]; break;
    case 'neutral_przod':
      z.dlon = [[8, -1, 53 + 0.2 * o], [9, 1, 54 + 0.2 * o]];
      z.lok = [[-0.5, -1, -0.5], [-0.5, 1, -0.5]]; break;
    case 'neutral_obserwuje':
      z.gl = [1, 0.7 * w, -0.04 + 0.04 * o]; z.bark = [-0.09 * w, 1, 0]; break;
  }
  return z;
}

// Chód w miejscu. W fazie podporu stopa przesuwa się ze stałą prędkością.
// Podczas przenoszenia krzywa Hermite'a zachowuje prędkość na obu końcach.
export function chodSzkielet(f) {
  const st = [], palce = [], L = 13, podpora = 0.62, tau = 2 * Math.PI;
  for (let i = 0; i < 2; i++) {
    const x = ((f / tau + i * 0.5) % 1 + 1) % 1, s = i ? 1 : -1;
    let przod, wysokosc, kat;
    if (x < podpora) {
      const q = x / podpora, pieta = 1 - gladko(q / 0.18), palce = gladko((q - 0.65) / 0.35);
      przod = L * (1 - 2 * q); kat = 0.27 * pieta - 0.78 * palce;
      wysokosc = 4 + 0.7 * pieta + 4.5 * palce;
    } else {
      const q = (x - podpora) / (1 - podpora), h = gladko(q), v = -2 * L * (1 - podpora) / podpora;
      przod = -L + 2 * L * h + v * (q * q * q - 2 * q * q + q + q * q * q - q * q);
      kat = -0.78 + 1.05 * h;
      wysokosc = 8.5 + (4.7 - 8.5) * h + 8.5 * Math.sin(Math.PI * q) ** 2;
    }
    st.push([przod, s * 6.5, wysokosc]);
    palce.push([Math.cos(kat), s * 0.16, Math.sin(kat)]);
  }
  const w = Math.cos(f), u = 46.1 - 0.8 * Math.cos(2 * f);
  return {
    mied: [0, -0.9 * Math.sin(f), u], kreg: [0.07, 0, 1], bark: [0.14 * w, 1, 0], bio: [-0.08 * w, 1, 0],
    st, palce, kol: [[1, -0.1, 0.1], [1, 0.1, 0.1]], gl: [1, 0, -0.06],
    dlon: [[2 - 11 * w, -13.5, 45 + 2 * Math.abs(w)], [2 + 11 * w, 13.5, 45 + 2 * Math.abs(w)]],
  };
}
