"""Rozstawienie uzbrojenia i urządzeń na kadłubie (punkty), z rysunku ISD od użytkownika (25.11.2026, poprawione
stanowiska 4.12.2026, działka i jony z rysunku 12.12.2026): turbolasery (8 dużych, 4 na burtę przy nadbudówce), 60 szybkich
działek obrony punktowej na grzbiecie, od spodu i w rowach burt, 2 baterie jonowe przed mostkiem,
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
    # turbolasery (duże czerwone): 4 na burtę wzdłuż nadbudówki, od rufy; łuk ±115° wokół 55° od dziobu (jak SQL 047)
    for i, y in enumerate([0.3154, 0.2773, 0.2389, 0.2011]):
        p.append((1 + i, 'turbolaser', -0.1458, y, -55.0, 115.0, 40.0, 5.0, 3600))
        p.append((5 + i, 'turbolaser', 0.1458, y, 55.0, 115.0, 40.0, 5.0, 3600))
    # baterie jonowe (na rysunku jasnoniebieskie) przed mostkiem — wieże, pełny obrót
    p.append((9, 'jon', -0.0386, 0.1369, 0.0, 180.0, 20.0, 6.0, 1800))
    p.append((10, 'jon', 0.0386, 0.1369, 0.0, 180.0, 20.0, 6.0, 1800))
    # generatory osłon (na rysunku granatowe, kopuły na wieży), radar i sensory (bordowe), silniki (żółte, rufa)
    p.append((11, 'oslona', -0.0644, 0.3863, 0.0, 0.0, 0.0, 0.0, 0))
    p.append((12, 'oslona', 0.0644, 0.3863, 0.0, 0.0, 0.0, 0.0, 0))
    p.append((13, 'sensory', 0.0, 0.3859, 0.0, 0.0, 0.0, 0.0, 0))
    for i, (x, y) in enumerate([(-0.1307, 0.476), (0.0, 0.4804), (0.1308, 0.476)]):
        p.append((14 + i, 'silnik', x, y, 180.0, 0.0, 0.0, 0.0, 0))
    p.append((17, 'sensory', 0.0, -0.0088, 0.0, 0.0, 0.0, 0.0, 0))
    # obrona punktowa: 60 działek, po 30 na stronę okrętu, łuk ±90° od normalnej burty
    for i, (x, y) in enumerate(_PD_ISD_L):
        p.append((101 + i, 'pd', x, y, -73.3, 90.0, 5.0, 8.0, 1500))
    for i, (x, y) in enumerate(_PD_ISD_P):
        p.append((131 + i, 'pd', x, y, 73.6, 90.0, 5.0, 8.0, 1500))
    return p


# 60 działek obrony punktowej ISD (żółte wieże na rysunku użytkownika z 12.12.2026): 32 na grzbiecie, 12 od spodu, po 8 w rowie
# każdej burty. Wiersz = piątka pulpitu (LP1–LP6, PP1–PP6), od dziobu do rufy; cztery wieże na osi po dwie na stronę.
_PD_ISD_L = [
    (-0.0059, -0.4928), (-0.0287, -0.4348), (-0.0393, -0.3954), (-0.0683, -0.2966), (-0.0626, -0.2643),
    (-0.001, -0.2549), (-0.0224, -0.1677), (-0.0926, -0.1562), (-0.0972, -0.1415), (-0.1015, -0.1082),
    (-0.0754, -0.0783), (-0.0856, -0.0118), (-0.0527, 0.0357), (-0.1518, 0.0551), (-0.0837, 0.0935),
    (-0.001, 0.1292), (-0.0841, 0.1329), (-0.1987, 0.1405), (-0.2038, 0.1597), (-0.0601, 0.17),
    (-0.1003, 0.1732), (-0.1004, 0.217), (-0.2266, 0.2351), (-0.1015, 0.2623), (-0.1822, 0.2709),
    (-0.0827, 0.2964), (-0.2562, 0.35), (-0.1167, 0.3871), (-0.1171, 0.3893), (-0.0136, 0.3987),
]
_PD_ISD_P = [
    (0.0059, -0.4928), (0.0287, -0.4348), (0.0393, -0.3954), (0.0683, -0.2966), (0.0626, -0.2643),
    (0.0224, -0.1677), (0.0926, -0.1562), (0.0972, -0.1415), (0.1015, -0.1082), (0.0754, -0.0783),
    (0.0856, -0.0118), (0.001, 0.0182), (0.0527, 0.0357), (0.1518, 0.0551), (0.0837, 0.0935),
    (0.0841, 0.1329), (0.1987, 0.1405), (0.2038, 0.1597), (0.0601, 0.17), (0.1003, 0.1732),
    (0.001, 0.212), (0.1004, 0.217), (0.2266, 0.2351), (0.1015, 0.2623), (0.1822, 0.2709),
    (0.0827, 0.2964), (0.2562, 0.35), (0.1167, 0.3871), (0.1171, 0.3893), (0.0136, 0.3987),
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
