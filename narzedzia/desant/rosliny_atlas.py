# Atlas roślin sceny desantu: wycina arkusze z assets/desant/umiarkowany/ i składa assets/desant/rosliny.webp.
# Wypisuje tablicę ATLAS_ROSLIN do wklejenia w narzedzia/planety/prototyp/index.html.
# Uruchomienie z katalogu repo: python narzedzia/desant/rosliny_atlas.py
from PIL import Image
import numpy as np
from scipy import ndimage as nd
K = 'assets/desant/umiarkowany/'
ZAPAS = 1.6   # ile razy większa grafika w atlasie niż na ekranie przy zwykłym zbliżeniu
# arkusz: (plik, skala na ekranie, {pole siatki 4x3: grupa}); grupa = nazwa listy w scenie
A = [
 ('ogólne_12.png', .36, {0:'dab',1:'dab',2:'brzoza',3:'swierk',4:'swierk',5:'martwe',6:'krzak',7:'krzak',8:'kwiaty',9:'paproc',10:'trzcina',11:'krzak'}),
 ('liściaste_12.png', .42, {0:'dab',1:'dab',2:'dab',3:'brzoza',4:'wierzba',5:'jesien',6:'brzoza',7:'dab',8:'dab',9:'topola',10:'martwe',11:'pien'}),
 ('liściaste_3x4_1.png', .46, {0:'dab',1:'dab',2:'dab',3:'martwe',4:'dab',5:'dab',6:'dab',7:'martwe',8:'brzoza',9:'brzoza',10:'brzoza',11:'martwe'}),
 ('liściaste_3x4_2.png', .46, {0:'jesien',1:'jesien',2:'jesien',3:'martwe',4:'wierzba',5:'wierzba',6:'wierzba',7:'martwe',8:'topola',9:'topola',10:'topola',11:'martwe'}),
 ('iglaste_12.png', .46, {0:'swierk',1:'swierk',2:'swierk',3:'sosna',4:'sosna',5:'swierk',6:'modrzew',7:'cyprys',8:'cedr',9:'krzak',10:'martwe',11:'pien'}),
]
NISKIE = {'krzak': .17, 'kwiaty': .16, 'paproc': .15, 'trzcina': .17, 'pien': .2}
sz = []
for plik, sk, pola in A:
    im = np.array(Image.open(K + plik).convert('RGBA')); a = im[..., 3]
    # Granice pól: w każdej kolumnie wiersz z najmniejszą ilością rysunku blisko 1/3 i 2/3 wysokości, bo korony wychodzą z siatki.
    H, W = a.shape; ink = a.astype(float); kol = [0] + [W * k // 4 - 60 + int(np.argmin(ink[:, W * k // 4 - 60:W * k // 4 + 60].sum(0))) for k in (1, 2, 3)] + [W]
    ws = np.zeros((H, W), int)
    for c in range(4):
        pas = ink[:, kol[c]:kol[c + 1]].sum(1); w = [0] + [H * k // 3 - 30 + int(np.argmin(pas[H * k // 3 - 30:H * k // 3 + 150])) for k in (1, 2)] + [H]
        for r in range(3): ws[w[r]:w[r + 1], kol[c]:kol[c + 1]] = r * 4 + c + 1
    for p, gr in pola.items():
        w = (ws == p + 1) & (a > 24); l, n = nd.label(nd.binary_dilation(w & (a > 60), iterations=4))
        w &= l == (np.argmax(nd.sum(w, l, range(1, n + 1))) + 1)
        ys, xs = np.where(w); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        c = im[y0:y1, x0:x1].copy(); c[~w[y0:y1, x0:x1]] = 0
        s = NISKIE.get(gr, sk) if not (gr == 'krzak' and plik.startswith('iglaste')) else .2
        dol = np.where((c[..., 3] > 120)[-max(6, int((y1 - y0) * .05)):])[1]      # pień przy ziemi: punkt zaczepienia
        k = s * ZAPAS; c = Image.fromarray(c).convert('RGBa').resize((round((x1 - x0) * k), round((y1 - y0) * k)), Image.LANCZOS).convert('RGBA')
        sz.append((gr, c, (np.median(dol) if gr not in NISKIE else (x1 - x0) / 2) * k))
sz.sort(key=lambda e: -e[1].height); S, x, y, rz, wpis = 2048, 0, 0, 0, {}
at = Image.new('RGBA', (S, 4000))
for gr, c, ax in sz:
    if x + c.width > S: x = 0; y += rz + 2; rz = 0
    at.paste(c, (x, y)); wpis.setdefault(gr, []).append([x, y, c.width, c.height, round(ax)]); x += c.width + 2; rz = max(rz, c.height)
at = at.crop((0, 0, S, y + rz)); at.save('assets/desant/rosliny.webp', quality=80, alpha_quality=80, method=6)
print(at.size); print('const ATLAS_ROSLIN = {'); [print(f'  {g}: {v},') for g, v in wpis.items()]; print('};')
