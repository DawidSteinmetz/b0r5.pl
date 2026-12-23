#!/usr/bin/env python3
"""Tworzy nowy pokój postaci (podstronę <adres>/_/<postać>/<id>/).
Użycie: python3 _/silnik/narzedzia/nowy_pokoj.py <postać> <id> "Nazwa" ["Opis"] [--mechanika <nazwa>]
Przykłady:
  python3 _/silnik/narzedzia/nowy_pokoj.py henryk spizarnia "Spiżarnia" "Chłód, półki i zapach octu."
  python3 _/silnik/narzedzia/nowy_pokoj.py artemida oranzeria "Oranżeria" "Szkło i paprocie." --mechanika ogrod
Mechaniki z silnika: alchemia, ogrod, notes, sekretarzyk (silnik/mechaniki/). Pokój z mechaniką potrzebuje jeszcze
swoich tabel w _logika/tabele/; najprościej skopiować je z pokoju innej postaci, który ma tę mechanikę.
"""
import shutil
import sys

from _wspolne import ID_RE, SILNIK, nastepna_kolejnosc, postac, zapisz_json

arg = sys.argv[1:]
mech = None
if '--mechanika' in arg:
    i = arg.index('--mechanika')
    if len(arg) < i + 2:
        sys.exit(__doc__)
    mech = arg[i + 1]
    del arg[i:i + 2]
    if not (SILNIK / 'mechaniki' / mech).is_dir():
        sys.exit(f'Nie ma mechaniki "{mech}" w silnik/mechaniki/.')
if len(arg) < 3:
    sys.exit(__doc__)
korzen = postac(arg[0])
pid, nazwa = arg[1], arg[2]
opis = arg[3] if len(arg) > 3 else ''
if not ID_RE.match(pid) or pid.startswith('_'):
    sys.exit('Identyfikator: tylko małe litery a-z, cyfry, - i _ (bez polskich znaków), np. "spizarnia".')
cel = korzen / pid
if cel.exists():
    sys.exit(f'Folder "{pid}" już istnieje.')

kolejnosc = nastepna_kolejnosc(korzen)
shutil.copytree(SILNIK / 'szablony' / 'pokoj', cel)
html = cel / 'index.html'
html.write_text(html.read_text(encoding='utf-8').replace('__ID__', pid), encoding='utf-8')
(cel / 'przedmioty').mkdir()
dane = {
    'nazwa': nazwa,
    'opis': opis,
    'ikona': '<path d="M30 90V20h40v70M22 90h56"/><circle cx="60" cy="56" r="2"/>',
    'kolejnosc': kolejnosc,
    'foldery': [{'nazwa': 'przedmioty', 'rodzaj': 'przedmiot'}],
}
if mech:
    dane['mechanika'] = mech
    for k in ('_logika/tabele', '_logika/stan'):
        (cel / k).mkdir(parents=True)
    (cel / '_logika' / 'stan' / '.keep').write_text('')
    shutil.copy2(korzen / '_dane' / '.htaccess', cel / '_logika' / '.htaccess')
zapisz_json(cel / 'pokoj.json', dane)
print(f'Utworzono pokój "{nazwa}": {cel}')
print(f'Przedmioty dodawaj jako pliki .md w {cel / "przedmioty"}')
