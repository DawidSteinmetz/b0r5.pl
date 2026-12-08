"""Okna z fasad: w każdej fasadzie (prostokąt w pikselach obrazu) szukamy siatki — jaśniejszych linii
między ciemnymi oknami — z profili jasności kolumn i wierszy, potem bierzemy każdą komórkę ciemniejszą od swoich linii.
Wynik: lista [x, y, szer, wys, kolumna, wiersz, fasada] w pikselach obrazu."""
import sys, json
from PIL import Image

src, out_json, out_png = sys.argv[1:4]
im = Image.open(src).convert('RGB')
W, H = im.size
g = im.convert('L')
L = list(g.getdata())
lum = lambda x, y: L[y * W + x]
P = im.load()

# fasady z kratką (x0, y0, x1, y1), od lewej
FASADY = json.load(open(sys.argv[4]))
PROG = float(sys.argv[5]) if len(sys.argv) > 5 else 1.2

def linie(profil, min_odstep=3):
    """Maksima lokalne profilu (jaśniejsze linie siatki), co najmniej min_odstep od siebie."""
    wygl = [sum(profil[max(0, i - 1):i + 2]) / len(profil[max(0, i - 1):i + 2]) for i in range(len(profil))]
    pk = [i for i in range(1, len(profil) - 1) if profil[i] >= profil[i - 1] and profil[i] > profil[i + 1] and profil[i] > wygl[i] - 0.01]
    wynik = []
    for i in pk:
        if wynik and i - wynik[-1] < min_odstep:
            if profil[i] > profil[wynik[-1]]: wynik[-1] = i
        else: wynik.append(i)
    return wynik

def regularne(profil, wykryte, poczatek):
    """Siatka o stałym kroku: krok = mediana odstępów wykrytych linii, faza = najjaśniejsze położenie linii."""
    d = sorted(b - a for a, b in zip(wykryte, wykryte[1:]) if 3 <= b - a <= 12)
    krok = d[len(d) // 2] if d else 5
    # krok ułamkowy: dopasowanie w okolicy mediany
    najl = None
    for k10 in range(int((krok - 1) * 10), int((krok + 1) * 10) + 1):
        k = k10 / 10
        for f10 in range(0, int(k * 10)):
            f = f10 / 10
            poz = [round(f + i * k) for i in range(int((len(profil) - f) / k) + 1)]
            poz = [p for p in poz if p < len(profil)]
            wynik = sum(profil[p] for p in poz) / len(poz) - sum(profil) / len(profil)
            if najl is None or wynik > najl[0]: najl = (wynik, poz)
    return [poczatek + p for p in najl[1]]

okna = []
siatki = []
for f, (x0, y0, x1, y1) in enumerate(FASADY):
    kol = [sum(lum(x, y) for y in range(y0, y1)) / (y1 - y0) for x in range(x0, x1)]
    pion = regularne(kol, linie(kol), x0)
    # wiersze liczymy w pasach, bo fasada bywa długa: profil z całej szerokości
    wier = [sum(lum(x, y) for x in range(x0, x1)) / (x1 - x0) for y in range(y0, y1)]
    poz = regularne(wier, linie(wier, 4), y0)
    for r in range(len(poz) - 1):
        for c in range(len(pion) - 1):
            ax, bx, ay, by = pion[c] + 1, pion[c + 1], poz[r] + 1, poz[r + 1]
            if bx - ax < 2 or by - ay < 2 or bx - ax > 8 or by - ay > 10: continue
            srodek = [lum(x, y) for x in range(ax, bx) for y in range(ay, by)]
            brzeg = [lum(pion[c], y) for y in range(ay, by)] + [lum(pion[c + 1], y) for y in range(ay, by)] \
                  + [lum(x, poz[r]) for x in range(ax, bx)] + [lum(x, poz[r + 1]) for x in range(ax, bx)]
            s, b = sum(srodek) / len(srodek), sum(brzeg) / len(brzeg)
            rgb = [P[x, y] for x in range(ax - 1, bx + 1) for y in range(ay - 1, by + 1)]
            rdza = max(r - bb for r, _, bb in rgb)  # rura albo rdza przed fasadą: wyraźnie czerwieńsza od szkła
            if s < 40 and b - s >= PROG and rdza < 14 and max(lum(x, y) for x in range(ax, bx) for y in range(ay, by)) < 48:
                okna.append([ax, ay, bx - ax, by - ay, c, r, f])
    siatki.append({'x': pion, 'y': poz, 'maska': ''.join('1' if any(o[6] == f and o[4] == c and o[5] == r for o in okna[-(len(pion) * len(poz)):] ) else '0'
                   for r in range(len(poz) - 1) for c in range(len(pion) - 1))})
    print(f, (x0, y0, x1, y1), 'kolumn', len(pion) - 1, 'wierszy', len(poz) - 1)

print(len(okna), 'okien')
json.dump(siatki, open(out_json, 'w'), separators=(',', ':'))
vis = im.copy(); px = vis.load()
for x, y, bw, bh, *_ in okna:
    for yy in range(y, y + bh):
        for xx in range(x, x + bw): px[xx, yy] = (255, 210, 130)
vis.save(out_png)
