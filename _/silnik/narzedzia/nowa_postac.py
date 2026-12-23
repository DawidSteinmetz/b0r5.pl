#!/usr/bin/env python3
"""Tworzy myśloodsiewnię nowej postaci: folder obok silnika z postac.json, pismem i stroną główną.

  python3 _/silnik/narzedzia/nowa_postac.py <folder> "Nazwa myśloodsiewni" [--pokoje-z <postać> <pokój,pokój,...>]

Przykłady:
  python3 _/silnik/narzedzia/nowa_postac.py tadeusz "Myśloodsiewnia Tadeusza"
  python3 _/silnik/narzedzia/nowa_postac.py tadeusz "Myśloodsiewnia Tadeusza" --pokoje-z henryk piwnica,ogrod

Strona postaci będzie pod <adres>/_/<folder>/. Z --pokoje-z kopiują się pokoje innej postaci razem z notatkami
i tabelami, ale bez stanu gry i bez tajnych plików (rynek.json, poczta.json, poczta_odbior.json).
Potem: popraw postac.json (rok, słowa), pismo.css, opisy i notatki; nowe pokoje dodaje nowy_pokoj.py."""
import shutil
import sys

from _wspolne import ID_RE, SILNIK, STRONA, postac, wczytaj_json, zapisz_json

TAJNE = {'rynek.json', 'poczta.json', 'poczta_odbior.json'}

arg = sys.argv[1:]
pokoje_z = None
if '--pokoje-z' in arg:
    i = arg.index('--pokoje-z')
    if len(arg) < i + 3:
        sys.exit(__doc__)
    pokoje_z = (postac(arg[i + 1]), [p for p in arg[i + 2].split(',') if p])
    del arg[i:i + 3]
if len(arg) < 2:
    sys.exit(__doc__)
nazwa_f, nazwa = arg[0], arg[1]
if not ID_RE.match(nazwa_f) or nazwa_f in ('silnik',):
    sys.exit('Folder: tylko małe litery a-z, cyfry, - i _, np. "tadeusz".')
cel = STRONA / nazwa_f
if cel.exists():
    sys.exit(f'Folder "{cel}" już istnieje.')

shutil.copytree(SILNIK / 'szablony' / 'postac', cel)
(cel / 'radio').mkdir(exist_ok=True)
p = wczytaj_json(cel / 'postac.json') or {}
p['nazwa'] = nazwa
zapisz_json(cel / 'postac.json', p)


def bez_stanu(kat, pliki):
    """Przy kopiowaniu pokoju: bez stanu gry (poza .keep), bez tajnych plików i śmieci."""
    pomin = {f for f in pliki if f in TAJNE or f == '__pycache__' or f.endswith('.pyc')}
    if kat.replace('\\', '/').endswith('_logika/stan'):
        pomin |= {f for f in pliki if f != '.keep'}
    return pomin


if pokoje_z:
    zrodlo, pokoje = pokoje_z
    for pid in pokoje:
        if not (zrodlo / pid / 'pokoj.json').is_file():
            sys.exit(f'Postać "{zrodlo.name}" nie ma pokoju "{pid}".')
        shutil.copytree(zrodlo / pid, cel / pid, ignore=bez_stanu)
        print(f'Skopiowano pokój {zrodlo.name}/{pid}')
print(f'Gotowe: {cel}  (strona: <adres>/_/{nazwa_f}/)')
