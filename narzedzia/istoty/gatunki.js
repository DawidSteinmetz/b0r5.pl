// Wzory istot: kształt ciała i barwy dla generatora. Wymiary w metrach, zgodne z js/rdzen/misje/stworzenia.js.
// metr: ile px wzoru (1920 × 1440, pole 160) ma metr; kotwica: y ziemi pod środkiem ciała w polu, osobno dla pięciu kierunków.
import { czworonog } from './czworonog.js';
import { k, kula, e, p, add, jed, krz } from '../postacie/bryly.js';

const KOSC = [222, 210, 178, 0.35], ROG = [92, 78, 66, 0.4], CIEMNY = [58, 46, 38, 0.2];
const racica = (b, st, pal, c) => { for (const w of [-1, 1]) { const a = add(st, [0, 1, 0], w * c * 0.34); b.push(k(a, add(a, pal, c * 0.95), c * 0.5, c * 0.36, ROG)); } };
const pazury = (b, st, pal, c) => { for (const w of [-1, 0, 1]) { const a = add(add(st, pal, c * 1.5), [0, 1, 0], w * c * 0.68); b.push(k(st, a, c * 0.56, c * 0.44, [146, 104, 70, 0.12]), k(a, add(add(a, pal, c * 0.8), [0, 0, -1], 0.014), c * 0.27, 0.006, KOSC)); } };
export const GATUNKI = {
  // Roślinożerca stadny z etapu 1: 2–2,4 m, 1,4–1,65 m w kłębie, długa szyja, rogi. Duże uszy niosą nasłuchiwanie.
  roslinozerca: {
    nazwa: 'Roślinożerca stadny', rola: 'roslinozerca', metr: 44, kotwica: [105, 111, 122, 128, 129], przesun: -0.3,
    kol: [186, 150, 104, 0.1], tulow: 1.3, wys: 1.16, klab: 0.12, masa: 1, szer: 0.34, gleb: 0.39, krok: 1.4, szyja: 0.62, szyjaR: 0.175, szyjaKat: 40, lebKat: -22, zerKat: -62, glowa: 0.6, ogon: 0.62, ogonR: 0.12,
    ramie: 0.42, przedramie: 0.44, nadgarstek: 0.28, udo: 0.46, golen: 0.46, skok: 0.38, stopa: 0.07, noga: 0.09, kolanoPrz: -1, lapa: racica,
    leb({ b, l, G, uszy, rozwarcie, zamkniete, K }) {           // długi pysk z szerokimi chrapami, kostny łuk nad czołem, rogi w tył i w górę, wielkie uszy
      const c = Math.cos(rozwarcie * 0.6), s = Math.sin(rozwarcie * 0.6), z = (f, u) => l(0.15 + (f - 0.15) * c + (u + 0.1) * s, 0, -0.1 + (u + 0.1) * c - (f - 0.15) * s);
      b.push(k(l(0.02, 0, 0.02), l(0.36, 0, 0.0), 0.25 * G, 0.2 * G, K), k(l(0.34, 0, 0.0), l(0.9, 0, -0.07), 0.19 * G, 0.135 * G, K), k(z(0.2, -0.16), z(0.82, -0.17), 0.12 * G, 0.08 * G, K));
      b.push(e(l(0.95, 0, -0.06), [jed([0, 0, 1]), jed([0, 1, 0]), jed([1, 0, 0])], [0.13 * G, 0.15 * G, 0.12 * G], CIEMNY));
      b.push(k(l(0.05, 0, 0.22), l(0.5, 0, 0.16), 0.085 * G, 0.05 * G, ROG));
      for (const r of [-1, 1]) {
        b.push(kula(l(0.36, r * 0.19, 0.06), 0.06 * G, zamkniete ? CIEMNY : [26, 18, 14, 1]));
        const R = [l(0.08, r * 0.14, 0.2), l(-0.2, r * 0.42, 0.42), l(-0.22, r * 0.62, 0.8), l(0.1, r * 0.56, 1.06)];
        for (let i = 0; i < 3; i++) b.push(k(R[i], R[i + 1], (0.125 - i * 0.033) * G, (0.092 - i * 0.034) * G, ROG));
        const u = uszy[r < 0 ? 0 : 1], od = l(-0.06, r * 0.18, 0.02), kon = u >= 0 ? l(-0.3 + u * 0.22, r * (0.86 - u * 0.1), -0.06 + u * 0.3) : l(-0.3 + u * 0.5, r * (0.86 + u * 0.46), -0.06 - u * 0.1);
        const sr = add(od, [kon[0] - od[0], kon[1] - od[1], kon[2] - od[2]], 0.5); b.push(k(od, sr, 0.06 * G, 0.15 * G, K), k(sr, kon, 0.15 * G, 0.04 * G, K));
      }
    },
    kark(b, a, s, c) {                                          // niski grzebień płytek na karku i worek na gardle
      for (let i = 0; i < 7; i++) { const t = i / 6, g = 0.16, q = t < 0.5 ? add(a, [s[0] - a[0], s[1] - a[1], s[2] + g - a[2]], t * 2) : add([s[0], s[1], s[2] + g], [c[0] - s[0], c[1] - s[1], c[2] - s[2]], t * 2 - 1); b.push(k(q, add(q, [-0.06, 0, 0.06]), 0.05, 0.025, ROG)); }
      b.push(k(add(s, [0.06, 0, -0.14]), add(c, [0.02, 0, -0.16]), 0.12, 0.08, this.kol));
    },
    grzbiet(b, pkt, L) { b.push(e(pkt(L * 0.55, 0, 0.2), [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0.34, 0.2, 0.26], this.kol)); for (let i = 0; i < 6; i++) { const f = L * (0.1 - i * 0.22); b.push(k(pkt(f, 0, 0.34), pkt(f - 0.07, 0, 0.42), 0.055, 0.025, ROG)); } },
  },
  // Wataha z etapu 1: 1,5–1,8 m, 0,8–0,95 m w kłębie, kolce na grzbiecie, żółte ślepia.
  wataha: {
    nazwa: 'Wataha: drapieżnik z kolcami', rola: 'wataha', metr: 52, kotwica: [104, 108, 114, 120, 122], przesun: 0.2, kol: [146, 104, 70, 0.12],
    tulow: 0.92, wys: 0.74, klab: 0.03, masa: 1, szer: 0.17, gleb: 0.23, krok: 1, szyja: 0.28, szyjaR: 0.11, szyjaKat: 14, lebKat: -6, zerKat: -60, glowa: 0.36, ogon: 0.95, ogonR: 0.085,
    ramie: 0.33, przedramie: 0.32, nadgarstek: 0.12, udo: 0.36, golen: 0.35, skok: 0.22, stopa: 0.035, noga: 0.06, kolanoPrz: -1, lapa: pazury,
    leb({ b, l, G, rozwarcie, zamkniete, K }) {                 // długi klinowaty łeb, kostna tarczka, żuchwa z kłami, po dwa kolce za policzkami
      const c = Math.cos(rozwarcie), s = Math.sin(rozwarcie), z = (f, r, u) => l(0.12 + (f - 0.12) * c + (u + 0.16) * s, r, -0.16 + (u + 0.16) * c - (f - 0.12) * s);
      b.push(k(l(-0.02, 0, 0.02), l(0.34, 0, 0.04), 0.27 * G, 0.22 * G, K), k(l(0.3, 0, 0.03), l(0.92, 0, -0.06), 0.2 * G, 0.11 * G, K));
      b.push(k(z(0.12, 0, -0.2), z(0.82, 0, -0.2), 0.13 * G, 0.07 * G, [116, 80, 54, 0.12]), k(l(0.1, 0, 0.24), l(0.8, 0, 0.07), 0.07 * G, 0.04 * G, KOSC));
      for (const r of [-1, 1]) {
        b.push(k(l(0.36, r * 0.17, 0.19), l(0.54, r * 0.15, 0.13), 0.07 * G, 0.05 * G, K), kula(l(0.46, r * 0.19, 0.09), 0.062 * G, zamkniete ? CIEMNY : [255, 206, 60, 0.6], zamkniete ? 0 : 1));
        b.push(k(l(0.8, r * 0.09, -0.1), l(0.82, r * 0.1, -0.3), 0.04 * G, 0.012 * G, KOSC), k(z(0.72, r * 0.07, -0.16), z(0.72, r * 0.08, 0), 0.03 * G, 0.01 * G, KOSC));
        b.push(k(l(-0.02, r * 0.22, 0.1), l(-0.42, r * 0.46, 0.22), 0.07 * G, 0.015 * G, KOSC), k(l(0.02, r * 0.23, -0.06), l(-0.32, r * 0.44, -0.12), 0.06 * G, 0.015 * G, KOSC));
      }
    },
    grzbiet(b, pkt, L, m) { for (let i = 0; i < 7; i++) { const f = L * (1.0 - i * 0.31), h = [0.13, 0.2, 0.23, 0.2, 0.16, 0.12, 0.09][i]; b.push(k(pkt(f, 0, 0.14), pkt(f - h * 0.55, 0, 0.19 + h), 0.036, 0.008, KOSC)); } },
    ogonOzdoba(b, a, c, i) { if (i > 0 && i < 5) b.push(k(add(a, [0, 0, 1], 0.04), add(add(a, [-1, 0, 0], 0.04), [0, 0, 1], 0.14 - i * 0.015), 0.022, 0.006, KOSC)); },
  },
};
export const bryly = (id, poza) => czworonog(GATUNKI[id], poza);
