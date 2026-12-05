"""Rozstawienie uzbrojenia i urządzeń na kadłubie (punkty), z rysunku ISD od użytkownika (25.11.2026, poprawione
stanowiska 4.12.2026 — kropki na rysunku 584 × 1047 jak assets/sylwetki/isd_i.png): turbolasery (8 dużych, 4 na burtę
przy nadbudówce), 60 szybkich działek obrony punktowej równomiernie wzdłuż obu burt, 2 baterie jonowe przed mostkiem,
2 generatory osłon (kopuły), radar i sensory (2: śródokręcie i wieża mostka), 3 silniki główne. MC80 — propozycja (M5).

Współrzędne jak sylwetka w konsolach: długość okrętu = 1, dziób w (0, −0,5), x > 0 — prawa burta. Łuk ostrzału:
środek (° od dziobu, + w prawo) i połowa szerokości. Zaokrąglenie do 4 miejsc — te same liczby w SQL i w silniku.
"""
import math


def _r(v):
    return round(v, 4)


def _nam(x, y):
    """Namiar wektora (x, y) w układzie okrętu: 0° = dziób (−y), 90° = prawa burta (+x)."""
    return round(math.degrees(math.atan2(x, -y)), 1)


def _krawedz(od, do, n, start_nr, rodzaj, zasieg, theta, hz, strona):
    """n punktów równomiernie na krawędzi od → do; łuk: na zewnątrz krawędzi ±90°."""
    (x0, y0), (x1, y1) = od, do
    dx, dy = x1 - x0, y1 - y0
    nx, ny = (dy, -dx) if strona == 'P' else (-dy, dx)      # normalna na zewnątrz
    out = []
    for i in range(n):
        t = (i + 0.5) / n
        out.append((start_nr + i, rodzaj, _r(x0 + t * dx), _r(y0 + t * dy), _nam(nx, ny), 90.0, zasieg, theta, hz))
    return out


# nr, rodzaj, x, y, luk_srodek_deg, luk_pol_deg, zasieg_km, theta_mrad, hz
def _isd():
    p = []
    # turbolasery (duże czerwone): 4 na burtę wzdłuż nadbudówki, od rufy; wieże na grzbiecie — łuk ±100° wokół trawersu
    for i, y in enumerate([0.3154, 0.2773, 0.2389, 0.2011]):
        p.append((1 + i, 'turbolaser', -0.1458, y, -90.0, 100.0, 40.0, 5.0, 3600))
        p.append((5 + i, 'turbolaser', 0.1458, y, 90.0, 100.0, 40.0, 5.0, 3600))
    # baterie jonowe (na rysunku jasnoniebieskie) przed mostkiem — wieże, pełny obrót
    p.append((9, 'jon', -0.0161, 0.1652, 0.0, 180.0, 20.0, 6.0, 1800))
    p.append((10, 'jon', 0.0161, 0.1652, 0.0, 180.0, 20.0, 6.0, 1800))
    # generatory osłon (na rysunku granatowe, kopuły na wieży), radar i sensory (bordowe), silniki (żółte, rufa)
    p.append((11, 'oslona', -0.0644, 0.3863, 0.0, 0.0, 0.0, 0.0, 0))
    p.append((12, 'oslona', 0.0644, 0.3863, 0.0, 0.0, 0.0, 0.0, 0))
    p.append((13, 'sensory', 0.0, 0.3859, 0.0, 0.0, 0.0, 0.0, 0))
    for i, (x, y) in enumerate([(-0.1307, 0.476), (0.0, 0.4804), (0.1308, 0.476)]):
        p.append((14 + i, 'silnik', x, y, 180.0, 0.0, 0.0, 0.0, 0))
    p.append((17, 'sensory', 0.0, -0.0088, 0.0, 0.0, 0.0, 0.0, 0))
    # obrona punktowa (czerwona linia): 60 działek, po 30 na burtach klina od dziobu do narożników rufy — na krawędzi
    # zmierzonej na isd_i.png (5.12.2026; równo po wysokości, narożniki y 968 / 965 px), łuk ±90° od normalnej burty
    for i, (x, y) in enumerate(_PD_ISD_L):
        p.append((101 + i, 'pd', x, y, -73.3, 90.0, 5.0, 8.0, 1500))
    for i, (x, y) in enumerate(_PD_ISD_P):
        p.append((131 + i, 'pd', x, y, 73.6, 90.0, 5.0, 8.0, 1500))
    return p


# Działka obrony punktowej ISD na burtach: obrys kadłuba z rysunku 584 × 1047 (mediana ±7 wierszy, 2 px do środka linii
# obrysu), x = (px − 292) / 1047, y = (py − 523,5) / 1047. Burta nie jest idealnie prosta (uskoki do ±13 px).
_PD_ISD_L = [
    (-0.0057, -0.4847), (-0.0143, -0.4542), (-0.0239, -0.4226), (-0.0363, -0.3921), (-0.0411, -0.3615), (-0.0506, -0.3309),
    (-0.0602, -0.2994), (-0.0697, -0.2689), (-0.0764, -0.2383), (-0.0802, -0.2068), (-0.0917, -0.1762), (-0.0993, -0.1457),
    (-0.1079, -0.1151), (-0.1184, -0.0836), (-0.1356, -0.053), (-0.1433, -0.0224), (-0.15, 0.0081), (-0.1605, 0.0396),
    (-0.1643, 0.0702), (-0.1815, 0.1008), (-0.1882, 0.1313), (-0.1977, 0.1628), (-0.2073, 0.1934), (-0.213, 0.224),
    (-0.2225, 0.2555), (-0.2292, 0.2861), (-0.2397, 0.3166), (-0.2512, 0.3472), (-0.2627, 0.3787), (-0.2674, 0.4093),
]
_PD_ISD_P = [
    (0.0057, -0.4847), (0.0143, -0.4542), (0.0239, -0.4236), (0.0363, -0.3921), (0.042, -0.3615), (0.0516, -0.3309),
    (0.0592, -0.3004), (0.0697, -0.2698), (0.0764, -0.2393), (0.0812, -0.2077), (0.0888, -0.1772), (0.0993, -0.1466),
    (0.107, -0.116), (0.1146, -0.0855), (0.1347, -0.0549), (0.1433, -0.0234), (0.15, 0.0072), (0.1605, 0.0377),
    (0.1652, 0.0683), (0.1805, 0.0989), (0.1882, 0.1294), (0.1977, 0.1609), (0.2063, 0.1915), (0.2139, 0.2221),
    (0.2225, 0.2526), (0.2292, 0.2832), (0.2388, 0.3138), (0.2493, 0.3453), (0.2627, 0.3758), (0.2674, 0.4064),
]


def _mc80():
    p = []
    for i, y in enumerate([-0.15, 0.05, 0.25]):
        p.append((1 + i, 'turbolaser', -0.095, y, -90.0, 100.0, 40.0, 5.0, 2187))
        p.append((4 + i, 'turbolaser', 0.095, y, 90.0, 100.0, 40.0, 5.0, 2187))
    for i, y in enumerate([-0.3, 0.0, 0.3]):
        p.append((7 + i, 'jon', -0.05, y, -90.0, 100.0, 20.0, 6.0, 1458))
        p.append((10 + i, 'jon', 0.05, y, 90.0, 100.0, 20.0, 6.0, 1458))
    for i, (x, y) in enumerate([(-0.15, -0.1), (-0.15, 0.1), (-0.15, 0.25), (0.15, -0.1), (0.15, 0.1), (0.15, 0.25)]):
        p.append((13 + i, 'oslona', x, y, 0.0, 0.0, 0.0, 0.0, 0))
    p.append((19, 'sensory', 0.0, -0.27, 0.0, 0.0, 0.0, 0.0, 0))
    for i, x in enumerate([-0.05, 0.0, 0.05]):
        p.append((20 + i, 'silnik', x, 0.5, 180.0, 0.0, 0.0, 0.0, 0))
    p += _krawedz((-0.09, -0.4), (-0.09, 0.42), 14, 101, 'pd', 5.0, 8.0, 1458, 'L')
    p += _krawedz((0.09, -0.4), (0.09, 0.42), 13, 115, 'pd', 5.0, 8.0, 1458, 'P')
    return p


UZBROJENIE = {'ISD_I': _isd(), 'MC80': _mc80()}
