#!/usr/bin/env python3
"""Ustawia hasło właściciela postaci (pióro w przeglądarce).

  python3 _/silnik/narzedzia/haslo.py <postać>

Pyta o hasło i zapisuje <postać>/_dane/wlasciciel.json (PBKDF2-SHA256, ten sam zapis co silnik/api/_konto.php).
Plik trzeba potem wgrać na serwer do <postać>/_dane/. Postać bez tego pliku nie ma właściciela: nikt się do niej
nie zaloguje. Tak samo resetuje się zapomniane hasło gracza: nowy plik nadpisuje stary, a stare logowania wygasają."""
import getpass
import hashlib
import json
import os
import sys
from datetime import datetime, timezone

from _wspolne import postac

ITER = 120000

if len(sys.argv) < 2:
    sys.exit(__doc__)
korzen = postac(sys.argv[1])
h1 = getpass.getpass('Nowe hasło (co najmniej 6 znaków): ')
if len(h1) < 6:
    sys.exit('Za krótkie.')
if getpass.getpass('Jeszcze raz: ') != h1:
    sys.exit('Hasła się różnią.')
sol = os.urandom(16).hex()
dane = {'alg': 'pbkdf2-sha256', 'iter': ITER, 'sol': sol,
        'hash': hashlib.pbkdf2_hmac('sha256', h1.encode('utf-8'), sol.encode('utf-8'), ITER).hex(),
        'zmienione': datetime.now(timezone.utc).isoformat(timespec='seconds')}
kat = korzen / '_dane'
kat.mkdir(exist_ok=True)
(kat / 'wlasciciel.json').write_text(json.dumps(dane, indent=4) + '\n', encoding='utf-8')
print(f'Zapisano {kat / "wlasciciel.json"}. Wgraj go na serwer do {korzen.name}/_dane/.')
