"""Wspólne funkcje narzędzi Myśloodsiewni (tylko biblioteka standardowa).
Narzędzia leżą w silnik/narzedzia/, a pracują na folderze postaci obok silnika (np. henryk albo artemida)."""
import json
import re
import sys
import unicodedata
from pathlib import Path

SILNIK = Path(__file__).resolve().parent.parent
STRONA = SILNIK.parent                      # folder z silnikiem i folderami postaci (korzeń strony)
ID_RE = re.compile(r'^[a-z0-9_-]+$')
DOMYSLNE_FOLDERY = [{"nazwa": "przedmioty", "rodzaj": "przedmiot"}]


def postac(nazwa):
    """Folder istniejącej postaci (np. "henryk") albo koniec z komunikatem."""
    p = STRONA / nazwa
    if not ID_RE.match(nazwa) or p == SILNIK or not (p / 'postac.json').is_file():
        sys.exit(f'Nie ma postaci "{nazwa}" (folder obok silnika z postac.json).')
    return p


def wczytaj_json(sciezka):
    try:
        return json.loads(Path(sciezka).read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return None


def zapisz_json(sciezka, obj):
    Path(sciezka).write_text(json.dumps(obj, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')


def slug(tekst):
    t = tekst.lower().replace('ł', 'l')
    t = unicodedata.normalize('NFKD', t).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9]+', '-', t).strip('-') or 'bez-nazwy'


def foldery_pokoju(pokoj):
    f = pokoj.get('foldery')
    return f if isinstance(f, list) and f else DOMYSLNE_FOLDERY


def nastepna_kolejnosc(korzen):
    """Numer dla nowego pokoju postaci: o jeden większy od największego używanego."""
    numery = [(wczytaj_json(p) or {}).get('kolejnosc', 0) for p in korzen.glob('*/pokoj.json') if not p.parent.name.startswith('_')]
    return max(numery + [0]) + 1
