"""Strefy elementów pulpitu odczytane z przezroczystych otworów w gotowym tle (np. assets/wnetrza/isd-pulpit-l1.webp).

Każdy otwór (alfa < 128, połączony obszar) dostaje kod elementu z układu szablonu (uklady_4k.json), najbliższy po
przeskalowaniu szablonu do rozmiaru tła. Wynik — js/aplikacje/mostek_isd_tla.js: strefy w pikselach obrazu tła,
więc tło może mieć dowolną rozdzielczość, byle otwory leżały mniej więcej tam, gdzie w szablonie.

    python narzedzia/mostek/wydruk/szablony/strefy_z_tla.py L1 assets/wnetrza/isd-pulpit-l1.webp
"""
import json, os, sys
from PIL import Image

TU = os.path.dirname(os.path.abspath(__file__))
KORZEN = os.path.normpath(os.path.join(TU, '..', '..', '..', '..'))


def otwory(sciezka):
    im = Image.open(sciezka).convert('RGBA')
    W, H = im.size
    a = im.getchannel('A').tobytes()
    widziany = bytearray(W * H)
    wynik = []
    for start in range(W * H):
        if widziany[start] or a[start] >= 128: continue
        stos, pkt = [start], 0
        widziany[start] = 1
        x0, y0, x1, y1 = W, H, 0, 0
        while stos:
            i = stos.pop()
            pkt += 1
            x, y = i % W, i // W
            x0, y0, x1, y1 = min(x0, x), min(y0, y), max(x1, x), max(y1, y)
            for j in (i - 1 if x else -1, i + 1 if x < W - 1 else -1, i - W, i + W):
                if 0 <= j < W * H and not widziany[j] and a[j] < 128:
                    widziany[j] = 1
                    stos.append(j)
        w, h = x1 - x0 + 1, y1 - y0 + 1
        if pkt < 30: continue                       # drobny szum alfy
        # przezroczystość dotykająca krawędzi obrazu to nie otwór elementu
        if x0 == 0 or y0 == 0 or x1 == W - 1 or y1 == H - 1: continue
        wypelnienie = pkt / (w * h)                 # koło ≈ 0,785, prostokąt ≈ 1
        wynik.append({'x': x0, 'y': y0, 'w': w, 'h': h, 'kolo': abs(w - h) <= 2 and wypelnienie < 0.85})
    return (W, H), wynik


def main():
    pulpit, plik = sys.argv[1], sys.argv[2]
    (W, H), dziury = otwory(os.path.join(KORZEN, plik))
    # układ szablonu: pulpity z generuj_4k.js albo prowizorki (generuj_4k_prowizorka.mjs, np. P3)
    uklady = json.load(open(os.path.join(TU, 'uklady_4k.json'), encoding='utf-8'))
    uklady = {**json.load(open(os.path.join(TU, 'uklady_4k_prowizorka.json'), encoding='utf-8')), **uklady}
    uklad = uklady[pulpit]
    sx, sy = W / uklad['W'], H / uklad['H']

    def srodek_szablonu(s):
        return ((s['cx'], s['cy']) if s['t'] == 'circle' else (s['x'] + s['w'] / 2, s['y'] + s['h'] / 2))
    # Tło bywa rozłożone trochę inaczej niż szablon (szerzej, przesunięte): środki elementów szablonu dopasowuje się
    # tak, żeby ich obrys pokrył obrys otworów tła, a dopiero potem szuka najbliższego otworu.
    st = [srodek_szablonu(e['strefa']) for e in uklad['elementy']]
    sd = [(d['x'] + d['w'] / 2, d['y'] + d['h'] / 2) for d in dziury]
    def obrys(pk): return min(p[0] for p in pk), min(p[1] for p in pk), max(p[0] for p in pk), max(p[1] for p in pk)
    if len(sd) >= 2:
        a0, b0, a1, b1 = obrys(st)
        c0, d0, c1, d1 = obrys(sd)
        fx = lambda x: c0 + (x - a0) * (c1 - c0) / max(1e-9, a1 - a0)
        fy = lambda y: d0 + (y - b0) * (d1 - d0) / max(1e-9, b1 - b0)
    else:
        fx, fy = (lambda x: x * sx), (lambda y: y * sy)
    pary = []
    for e, (cx, cy) in zip(uklad['elementy'], st):
        for k, (hx, hy) in enumerate(sd):
            dx, dy = hx - fx(cx), hy - fy(cy)
            pary.append((dx * dx + dy * dy, e['kod'], k))
    pary.sort()
    przydzial, zajete = {}, set()
    for _, kod, k in pary:
        if kod in przydzial or k in zajete: continue
        przydzial[kod] = k
        zajete.add(k)
    brak = [e['kod'] for e in uklad['elementy'] if e['kod'] not in przydzial]
    nadmiar = [dziury[k] for k in range(len(dziury)) if k not in zajete]
    elementy = []
    for e in uklad['elementy']:
        if e['kod'] not in przydzial: continue
        d = dziury[przydzial[e['kod']]]
        if d['kolo']: strefa = {'t': 'circle', 'cx': d['x'] + d['w'] / 2, 'cy': d['y'] + d['h'] / 2, 'r': d['w'] / 2}
        else: strefa = {'t': 'rect', 'x': d['x'], 'y': d['y'], 'w': d['w'], 'h': d['h'], 'rx': round(min(d['w'], d['h']) * 0.08)}
        elementy.append({'kod': e['kod'], 'r': e['r'], 'strefa': strefa, 'opis': e['opis']})
    print(f'{pulpit}: tło {W}×{H}, otworów {len(dziury)}, przypisanych {len(elementy)}')
    if brak: print('  bez otworu:', ', '.join(brak))
    for d in nadmiar: print('  otwór bez elementu:', d)

    cel = os.path.join(KORZEN, 'js', 'aplikacje', 'mostek_isd_tla.js')
    dane = {}
    if os.path.exists(cel):
        tekst = open(cel, encoding='utf-8').read()
        dane = json.loads(tekst[tekst.index('= {') + 2: tekst.rindex(';')])
    dane[pulpit] = {'nazwa': uklad['nazwa'], 'tlo': plik, 'W': W, 'H': H,
                    'strefa': {k: round(v * (sx if k in ('x', 'w') else sy)) for k, v in uklad['strefa'].items()},
                    'elementy': elementy}
    with open(cel, 'w', encoding='utf-8', newline='\n') as f:
        f.write('// PLIK GENEROWANY: python narzedzia/mostek/wydruk/szablony/strefy_z_tla.py <pulpit> <tło> — nie edytuj.\n'
                '// Pulpity ISD na pełny ekran: tło (obraz z przezroczystymi otworami) i strefy elementów w pikselach tła.\n'
                '// strefa — część obrazu widoczna na każdym ekranie (wspólna dla 16:10, 4:3, 21:9).\n')
        f.write('export const TLA_ISD = ' + json.dumps(dane, ensure_ascii=False, indent=1) + ';\n')
    print('zapisano js/aplikacje/mostek_isd_tla.js')


if __name__ == '__main__':
    main()
