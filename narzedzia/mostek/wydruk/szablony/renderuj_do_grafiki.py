# PNG do malowania gotowych grafik pulpitów ISD bez tła (prowizorki): uruchom
#   python narzedzia/mostek/wydruk/szablony/renderuj_do_grafiki.py
# (najpierw node generuj_4k_prowizorka.mjs, jeśli zmienił się układ). Źródło: uklady_4k_prowizorka.json.
# Do folderu do_grafiki/ dla każdego pulpitu:
# (podwojne/ — ściana, pojedyncze/ — doki):
#   {id}_tlo.png  — sama warstwa „tło” (obudowa), strefy elementów wycięte do przezroczystości: baza do przemalowania;
#   {id}_wzor.png — to samo plus szachownica w strefach i linie kadrów (jak L*_4k_wzor.png): podgląd/wzór;
#   {id}_maska.png — strefy elementów białe na czarnym: zaznaczenie stref w programie graficznym.
# Wymaga tylko Pillow. Rysowane w 2× i zmniejszane (wygładzone krawędzie).
import json, math, os
from PIL import Image, ImageDraw, ImageFont

KAT = os.path.dirname(os.path.abspath(__file__))
CEL = os.path.join(KAT, 'do_grafiki')
S = 2  # nadpróbkowanie
KADRY = [('16:10', 192, 0, 3456, 2160), ('4:3', 480, 0, 2880, 2160), ('21:9', 0, 257, 3840, 1646)]
OBUD_POZ = [('ramka', (500, 270, 2840, 1620, 40)), ('plyta', (540, 310, 2760, 1020, 16)), ('plyta', (540, 1370, 2760, 480, 16))]
KOLOR = {'ramka': ('#1d2328', '#56626b', 8), 'plyta': ('#262d33', '#11181b', 6)}
CZCIONKA = ImageFont.truetype('arial.ttf', 44 * S)


def hexrgb(h, a=255):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) + (a,)


def ksztalt(d, s, fill=None, outline=None, width=0):
    """Kształt ze strefy JSON; obrys jak w SVG — na środku krawędzi."""
    if s['t'] == 'rect':
        x, y, w, h, r = (s[k] * S for k in ('x', 'y', 'w', 'h', 'rx'))
        if fill:
            d.rounded_rectangle((x, y, x + w, y + h), r, fill=fill)
        if outline:
            p = width * S / 2
            d.rounded_rectangle((x - p, y - p, x + w + p, y + h + p), r + p, outline=outline, width=round(width * S))
    else:
        cx, cy, r = (s[k] * S for k in ('cx', 'cy', 'r'))
        if fill:
            d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=fill)
        if outline:
            p = width * S / 2
            d.ellipse((cx - r - p, cy - r - p, cx + r + p, cy + r + p), outline=outline, width=round(width * S))


def obwod(s):
    """Punkty obwodu (w pikselach 2×) do linii przerywanej."""
    if s['t'] == 'circle':
        cx, cy, r = (s[k] * S for k in ('cx', 'cy', 'r'))
        return [(cx + r * math.cos(a / 90 * math.pi), cy + r * math.sin(a / 90 * math.pi)) for a in range(181)]
    x, y, w, h, r = (s[k] * S for k in ('x', 'y', 'w', 'h', 'rx'))
    pkt = []
    for (cx, cy, a0) in ((x + w - r, y + r, -90), (x + w - r, y + h - r, 0), (x + r, y + h - r, 90), (x + r, y + r, 180)):
        pkt += [(cx + r * math.cos(math.radians(a0 + i * 6)), cy + r * math.sin(math.radians(a0 + i * 6))) for i in range(16)]
    return pkt + [pkt[0]]


def przerywana(d, pkt, kolor, szer, kreska, przerwa):
    kreska, przerwa, poz, rysuj, bufor = kreska * S, przerwa * S, 0.0, True, []
    for (x0, y0), (x1, y1) in zip(pkt, pkt[1:]):
        dl, t = math.hypot(x1 - x0, y1 - y0), 0.0
        while t < dl:
            krok = min(dl - t, (kreska if rysuj else przerwa) - poz)
            a = (x0 + (x1 - x0) * t / dl, y0 + (y1 - y0) * t / dl)
            b = (x0 + (x1 - x0) * (t + krok) / dl, y0 + (y1 - y0) * (t + krok) / dl)
            if rysuj:
                bufor.append((a, b))
            t += krok; poz += krok
            if poz >= (kreska if rysuj else przerwa) - 1e-6:
                poz, rysuj = 0.0, not rysuj
    for a, b in bufor:
        d.line((a, b), fill=kolor, width=round(szer * S))


def linia_prost(d, x, y, w, h, kolor, szer, kreska=None, przerwa=None):
    x, y, w, h = x + szer / 2, y + szer / 2, w - szer, h - szer  # obrys wewnątrz kadru, żeby był widoczny na brzegu
    rogi = [(x * S, y * S), ((x + w) * S, y * S), ((x + w) * S, (y + h) * S), (x * S, (y + h) * S), (x * S, y * S)]
    if kreska:
        przerywana(d, rogi, kolor, szer, kreska, przerwa)
    else:
        d.line(rogi, fill=kolor, width=round(szer * S), joint='curve')


def zmniejsz(img):
    return img.resize((img.width // S, img.height // S), Image.LANCZOS)


def renderuj(pid, p):
    cel = os.path.join(CEL, 'podwojne' if p['typ'] == 'H' else 'pojedyncze')
    os.makedirs(cel, exist_ok=True)
    W, H, poz, kadrowy = p['W'], p['H'], p['typ'] == 'H', p['W'] > p['H']
    # tło: gradient ściany + obudowa
    tlo = Image.new('RGBA', (W * S, H * S))
    g0, g1 = hexrgb('#0d1217'), hexrgb('#161d23')
    gr = Image.new('RGBA', (1, H * S))
    for y in range(H * S):
        t = y / (H * S - 1)
        gr.putpixel((0, y), tuple(round(g0[i] + (g1[i] - g0[i]) * t) for i in range(4)))
    tlo.paste(gr.resize((W * S, H * S)))
    d = ImageDraw.Draw(tlo)
    obud = p.get('obudowa') or [[r, {'t': 'rect', 'x': x, 'y': y, 'w': w, 'h': h, 'rx': rr}] for r, (x, y, w, h, rr) in OBUD_POZ]
    for rodzaj, st in obud:   # obudowa z JSON-a generatora (pojedyncze: pół szerokości na środku)
        f, o, sz = KOLOR[rodzaj]
        ksztalt(d, st, fill=hexrgb(f))
        ksztalt(d, st, outline=hexrgb(o), width=sz)
    # maska stref
    maska = Image.new('L', (W * S, H * S), 0)
    dm = ImageDraw.Draw(maska)
    for e in p['elementy']:
        ksztalt(dm, e['strefa'], fill=255)
    tlo.paste((0, 0, 0, 0), mask=maska)
    zmniejsz(tlo).save(os.path.join(cel, f'{pid}_tlo.png'), optimize=True)
    zmniejsz(maska).save(os.path.join(cel, f'{pid}_maska.png'), optimize=True)
    # wzór: szachownica w strefach, magenta, kadry
    wz = Image.new('RGBA', (W * S, H * S), hexrgb('#0d1217'))
    k = 12 * S
    kafel = Image.new('RGBA', (2 * k, 2 * k), hexrgb('#ffffff'))
    ImageDraw.Draw(kafel).rectangle((0, 0, k - 1, k - 1), fill=hexrgb('#cccccc'))
    ImageDraw.Draw(kafel).rectangle((k, k, 2 * k - 1, 2 * k - 1), fill=hexrgb('#cccccc'))
    szach = Image.new('RGBA', (W * S, H * S))
    for yy in range(0, H * S, 2 * k):
        for xx in range(0, W * S, 2 * k):
            szach.paste(kafel, (xx, yy))
    wz.paste(szach, mask=maska)
    wz.alpha_composite(tlo)
    d = ImageDraw.Draw(wz)
    for e in p['elementy']:
        przerywana(d, obwod(e['strefa']), hexrgb('#ff00ff'), 5, 16, 10)
    cyjan = hexrgb('#00e5ff')
    if kadrowy:
        st = p['strefa']
        linia_prost(d, st['x'], st['y'], st['w'], st['h'], hexrgb('#ffd23a'), 6)
        for n, x, y, w, h in KADRY:
            linia_prost(d, x, y, w, h, cyjan, 4, 30, 14)
            d.text(((x + 20) * S, (y + 20) * S), n, fill=cyjan, font=CZCIONKA)
    else:
        linia_prost(d, 0, 0, W, H, hexrgb('#ffd23a'), 6)
        d.text((24 * S, 20 * S), 'cała wysokość ekranu', fill=cyjan, font=CZCIONKA)
    pol = (0, 229, 255, 128)
    d.line(((W / 2 * S, 0), (W / 2 * S, H * S)), fill=pol, width=2 * S)
    d.line(((0, H / 2 * S), (W * S, H / 2 * S)), fill=pol, width=2 * S)
    zmniejsz(wz.convert('RGB')).save(os.path.join(cel, f'{pid}_wzor.png'), optimize=True)


def main():
    os.makedirs(CEL, exist_ok=True)
    uklady = {}
    with open(os.path.join(KAT, 'uklady_4k.json'), encoding='utf-8') as f:   # L1, L3, L5, L6 (generuj_4k.js)
        uklady.update({k: {**v, 'typ': 'H'} for k, v in json.load(f).items()})
    with open(os.path.join(KAT, 'uklady_4k_prowizorka.json'), encoding='utf-8') as f:
        uklady.update(json.load(f))
    kolej = [f'{s}{i}' for s in 'LP' for i in range(1, 7)] + [f'{s}{i}' for s in ('LP', 'PP') for i in range(1, 7)]
    uklady = {k: uklady[k] for k in sorted(uklady, key=lambda k: kolej.index(k) if k in kolej else 99)}
    opis = ['# Pulpity ISD do malowania (PLIK GENEROWANY: renderuj_do_grafiki.py)', '',
            'Każdy pulpit: `_tlo.png` (obudowa, strefy elementów przezroczyste — to przemalowujesz),',
            '`_wzor.png` (podgląd ze strefami i liniami kadrów), `_maska.png` (strefy białe — do zaznaczenia).',
            'Gotową grafikę zapisz w tym samym rozmiarze, a strefy elementów zostaw przezroczyste',
            '(gra rysuje w nich ekrany, suwaki, lampki i przyciski). Każdy pulpit ma 3840 × 2160 i elementy tylko w żółtej',
            'ramce; poza nią obraz może zostać ucięty (4:3 — boki, 21:9 — góra i dół). Podwójne (ściana, folder podwojne/)',
            'wypełniają żółtą ramkę;',
            'pojedyncze (doki, folder pojedyncze/) mają pół szerokości i stoją na środku — boki to tło do domalowania.', '']
    for pid, p in uklady.items():
        renderuj(pid, p)
        opis += [f"## {pid} — {p['nazwa']} ({'podwójny' if p['typ'] == 'H' else 'pojedynczy'}, {p['W']} × {p['H']})", '']
        for e in p['elementy']:
            s = e['strefa']
            gdzie = f"x {s['x']} y {s['y']} {s['w']}×{s['h']}" if s['t'] == 'rect' else f"środek {s['cx']},{s['cy']} r {s['r']}"
            opis.append(f"- **{e['kod']}** ({e['r']}, {gdzie}): {e['opis']}")
        opis.append('')
        print(pid)
    with open(os.path.join(CEL, 'README.md'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(opis))


main()
