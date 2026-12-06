# Generator migracji 138: nowe kategorie i towary, rynki ponad 1000 jawnych planet, spięcie towarów z giełdą, nowe spółki.
#
# Użycie (z katalogu repo):  python narzedzia/gospodarka/rynek_138.py KATALOG_TSV
# KATALOG_TSV — zrzuty z bazy zbudowanej z api/schema.sql i SQL/hololink_i1 sprzed migracji 138 (mysql -N):
#   pl.tsv         SELECT id,nazwa,kategoria,region,x,y,ksiezyce,srednica,typ_ciala FROM mapa_planety
#   to.tsv         SELECT kod,nazwa,kategoria,cena_bazowa_kr_t FROM gosp_towary
#   ry.tsv         SELECT planeta,towar,produkcja_t_doba,zuzycie_t_doba,cena_indeks FROM gosp_rynek WHERE obieg='oficjalny_hurt'
#   naszlaku.json  {planeta: ważność szlaku, przy którym leży (1 = najważniejszy)}
# Dane ręczne: dane/planety_138.txt (znane planety: poziom 1–4, profile, towar szczególny), dane/spolki_138.json
# (symbol, nazwa, branża, giełda, kurs, siedziba, zmienność, profil firmy).
# Wynik: api/migracje/138_rynki_gielda.sql oraz kopie SQL/hololink/046_… i SQL/hololink_i1/046_….
# Planety bierze wyłącznie z publicznego api/mapa_seed.sql. Istniejących wierszy rynku nie zmienia (INSERT IGNORE).
# Wzór ceny ten sam co w rynek_050.py.
import json, math, re, sys, zlib

D = sys.argv[1].rstrip('/') + '/'
DANE = 'narzedzia/gospodarka/dane/'
def q(v): return 'NULL' if v is None else "'" + str(v).replace("'", "''") + "'"
def los(klucz, n): return zlib.crc32(klucz.encode()) % n
def tsv(plik): return [l.rstrip('\r\n').split('\t') for l in open(D + plik, encoding='utf-8')]

# ---------- towary ----------
# kod: (nazwa, kategoria, kr/t, kurs NPC t, klasa transportu NPC, limit t na kurs, min. ranga kapitana, warunki, symbol, giełda, zmienność)
NOWE = {
 'bron_lekka': ('broń lekka (blastery, granaty)', 'bron', 60000, 2000, 'pancerny transportowiec techniki', None, 0, '', 'BRL', 'cor', 1.1),
 'bron_ciezka': ('broń ciężka i działa okrętowe', 'bron', 85000, 3000, 'pancerny transportowiec techniki', 5000, 1, 'zezwolenie imperialne', 'BRC', 'kua', 1.2),
 'amunicja': ('amunicja, torpedy i ogniwa do broni', 'bron', 14000, 4000, 'pancerny transportowiec techniki', None, 0, '', 'AMU', 'cor', 1.1),
 'opancerzenie': ('pancerze osobiste i płyty pancerne', 'bron', 22000, 4000, 'frachtowiec kontenerowy', None, 0, '', 'PNC', 'kua', 1.0),
 'przyprawy_kuchenne': ('przyprawy kuchenne', 'przyprawy', 18000, 800, 'lekki frachtowiec', None, 0, '', 'PRZ', 'crl', 1.2),
 'andris': ('andris (legalna przyprawa)', 'przyprawy', 120000, 150, 'lekki frachtowiec', 150, 1, 'szczelne pojemniki', 'AND', 'cor', 1.6),
 'ryll_surowy': ('ryll surowy (na licencji)', 'przyprawy', 90000, 200, 'kurier opancerzony', 200, 2, 'plomby celne, ochrona', 'RYL', 'nar', 1.8),
 'chemikalia': ('chemikalia przemysłowe', 'chemia', 2200, 15000, 'tankowiec', None, 0, '', 'CHE', 'cor', 0.9),
 'tworzywa': ('tworzywa sztuczne i plastoid', 'chemia', 1900, 15000, 'frachtowiec kontenerowy', None, 0, '', 'TWO', 'cor', 0.8),
 'chlodziwa': ('chłodziwa i płyny reaktorowe', 'chemia', 5200, 10000, 'tankowiec', None, 0, '', 'CHL', 'kua', 1.0),
 'kleje_powloki': ('farby, powłoki i uszczelniacze', 'chemia', 3800, 8000, 'frachtowiec kontenerowy', None, 0, '', 'POW', 'crl', 0.8),
 'permabeton': ('permabeton i ferrobeton', 'budownictwo', 160, 60000, 'barka towarowa Action VI', None, 0, '', 'PBT', 'cor', 0.7),
 'transpastal': ('transpastal', 'budownictwo', 2600, 15000, 'frachtowiec kontenerowy', None, 0, '', 'TRP', 'kua', 0.9),
 'drewno': ('drewno budowlane', 'budownictwo', 420, 30000, 'frachtowiec drzewny', None, 0, '', 'DRW', 'crl', 0.8),
 'prefabrykaty': ('moduły kolonijne i prefabrykaty', 'budownictwo', 3400, 12000, 'transportowiec Action IV', None, 0, '', 'PRF', 'crl', 0.9),
 'smigacze': ('śmigacze lądowe i powietrzne', 'pojazdy', 32000, 2500, 'frachtowiec kontenerowy', None, 0, '', 'SMI', 'cor', 1.0),
 'skutery_repulsorowe': ('skutery i swoopy', 'pojazdy', 38000, 1000, 'frachtowiec kontenerowy', None, 0, '', 'SKU', 'crl', 1.2),
 'pojazdy_ciezkie': ('pojazdy gąsienicowe i robocze', 'pojazdy', 16000, 6000, 'transportowiec Action IV', None, 0, '', 'POJ', 'kua', 0.9),
 'czesci_repulsorow': ('napędy repulsorowe', 'pojazdy', 28000, 2000, 'frachtowiec kontenerowy', None, 0, '', 'REP', 'cor', 1.0),
 'tkaniny': ('tkaniny i odzież', 'tekstylia', 5500, 5000, 'frachtowiec kontenerowy', None, 0, '', 'TKN', 'cor', 0.8),
 'skory': ('skóry i futra', 'tekstylia', 9500, 2000, 'frachtowiec kontenerowy', None, 0, '', 'SKR', 'crl', 1.0),
 'jedwab': ('shimmersilk i jedwab hapański', 'tekstylia', 140000, 150, 'jacht kurierski', 150, 1, 'sucha, czysta ładownia', 'JED', 'cor', 1.2),
 'holonagrania': ('holonagrania i nośniki danych', 'kultura', 48000, 300, 'lekki frachtowiec', None, 0, '', 'HOL', 'cor', 1.1),
 'dziela_sztuki': ('dzieła sztuki i antyki', 'kultura', 1500000, 20, 'jacht kurierski', 20, 2, 'ubezpieczenie, bez wstrząsów', 'SZT', 'cor', 1.6),
 'instrumenty_muzyczne': ('instrumenty muzyczne i sprzęt sceniczny', 'kultura', 36000, 300, 'lekki frachtowiec', None, 0, '', 'INS', 'crl', 1.0),
 'zboze': ('zboże', 'zywnosc', 90, 60000, 'masowiec zbożowy', None, 0, '', 'ZBO', 'cor', 1.0),
 'mieso_nerfow': ('mięso nerfów i banth', 'zywnosc', 1400, 5000, 'frachtowiec chłodniczy', None, 0, '', 'NRF', 'cor', 1.0),
 'ryby': ('ryby i owoce morza', 'zywnosc', 1800, 5000, 'frachtowiec chłodniczy', None, 0, '', 'RYB', 'cor', 1.0),
 'owoce': ('owoce i warzywa świeże', 'zywnosc', 900, 5000, 'frachtowiec chłodniczy', None, 0, '', 'OWC', 'crl', 1.1),
 'kaf': ('kaf i napary', 'zywnosc', 8500, 1500, 'frachtowiec kontenerowy', None, 0, '', 'KAF', 'crl', 1.2),
 'blekitne_mleko': ('mleko i przetwory', 'zywnosc', 1100, 4000, 'frachtowiec chłodniczy', None, 0, '', 'MLK', 'crl', 0.8),
 'wino_korelianskie': ('wino i brandy koreliańska', 'luksus', 28000, 300, 'lekki frachtowiec', None, 0, '', 'WIN', 'crl', 1.0),
 'perfumy': ('perfumy i kosmetyki', 'luksus', 160000, 100, 'jacht kurierski', 100, 1, 'stała temperatura', 'PER', 'cor', 1.2),
 'bizuteria': ('biżuteria i kamienie ozdobne', 'luksus', 2400000, 10, 'kurier opancerzony', 10, 2, 'ochrona', 'BIZ', 'cor', 1.4),
 'drewno_greel': ('drewno greel', 'luksus', 52000, 400, 'frachtowiec drzewny', 400, 1, 'osłona przed wilgocią', 'GRE', 'cor', 1.1),
 'tibanna_czysta': ('gaz tibanna wysokiej czystości', 'paliwo', 11000, 4000, 'tankowiec gazowy', 6000, 1, 'zbiorniki ciśnieniowe', 'TIBW', 'bsp', 1.1),
 'ogniwa_paliwowe': ('ogniwa paliwowe i zasilające', 'paliwo', 4200, 6000, 'frachtowiec kontenerowy', None, 0, '', 'OGN', 'crl', 0.9),
 'bronzium': ('bronzium', 'surowiec', 1300, 15000, 'frachtowiec rudowy', None, 0, '', 'BRZ', 'crl', 1.0),
 'cortosis': ('cortosis', 'surowiec', 95000, 100, 'kurier opancerzony', 100, 2, 'ochrona', 'CRT', 'kua', 1.6),
 'woda_lod': ('woda i lód pitny', 'surowiec', 25, 100000, 'barka towarowa Action VI', None, 0, '', 'WOD', 'cor', 0.6),
 'aurodium': ('aurodium w sztabach', 'surowiec', 4500000, 5, 'kurier opancerzony', 5, 3, 'ochrona, plomby bankowe', 'AUR', 'cor', 0.8),
 'czesci_hipernapedu': ('części hipernapędu', 'technika', 74000, 1500, 'frachtowiec kontenerowy', None, 0, '', 'HIP', 'crl', 1.0),
 'moduly_droidow': ('moduły i mózgi droidów', 'technika', 58000, 800, 'frachtowiec kontenerowy', None, 0, '', 'MDR', 'cor', 1.0),
 'astromechy': ('droidy astromechaniczne i protokolarne', 'technika', 95000, 500, 'frachtowiec kontenerowy', None, 0, '', 'AST', 'cor', 1.1),
 'sensory': ('sensory i sprzęt łączności', 'technika', 66000, 800, 'frachtowiec kontenerowy', None, 0, '', 'SEN', 'cor', 1.0),
 'sprzet_domowy': ('sprzęt domowy i komlinki', 'technika', 15000, 4000, 'frachtowiec kontenerowy', None, 0, '', 'SPD', 'cor', 0.8),
 'narzedzia_gornicze': ('lasery i narzędzia górnicze', 'przemysl', 13500, 4000, 'transportowiec Action IV', None, 0, '', 'NGR', 'kua', 0.9),
}
# Dotychczasowe towary gospodarki: symbol notowania, giełda i zmienność (użyte tylko, gdy symbolu jeszcze nie ma).
STARE = {
 'bakta': ('BCT', 'cor', 1.2), 'czesci_maszyn': ('CZM', 'kua', 0.8), 'czesci_uzywane': ('CZU', 'crl', 1.0), 'dobra_konsumpcyjne': ('DKO', 'cor', 0.7),
 'drewno_wroshyr': ('WRO', 'cor', 1.1), 'droidy': ('DRO', 'cor', 1.0), 'glitterstim': ('GLT', 'nar', 1.8), 'klejnoty_corusca': ('CRS', 'cor', 1.4),
 'koaksjum': ('COAXR', 'cor', 1.2), 'kolto': ('KOL', 'cor', 1.0), 'komponenty_stoczniowe': ('KST', 'kua', 0.9), 'krysztal_nova': ('NOV', 'cor', 1.3),
 'krysztaly_christophsis': ('CHR', 'cor', 1.1), 'maszyny_rolnicze': ('MRO', 'crl', 0.8), 'medykamenty': ('MED', 'cor', 0.9), 'mineraly_hiperpaliwowe': ('MHP', 'kua', 1.3),
 'nasiona_ithor': ('ITH', 'cor', 1.0), 'nawozy': ('NAW', 'crl', 0.8), 'plazma_naboo': ('PLZ', 'cor', 1.0), 'podzespoly_tie': ('TIE', 'kua', 0.9),
 'rhydonium': ('RHY', 'cor', 1.4), 'ryll_medyczny': ('RYL', 'nar', 1.8), 'silniki_jonowe': ('SIL', 'cor', 1.0), 'surowiec_paliwowy': ('SPA', 'kua', 1.0),
 'wino_alderaanskie': ('WAL', 'cor', 1.1), 'wyciag_felucjanski': ('FEL', 'cor', 1.3), 'zlom_przemyslowy': ('ZLM', 'crl', 1.0),
 'durastal': ('DUR', 'kua', 1), 'elektronika': ('ELK', 'kua', 1), 'karwanium': ('KAR', 'kua', 1), 'lommit': ('LOM', 'kua', 1), 'luksus': ('LUX', 'kua', 1),
 'meleenium': ('MEL', 'kua', 1), 'metale_rzadkie': ('DOON', 'kua', 1), 'neutronium': ('NEU', 'kua', 1), 'paliwo': ('PRE', 'kua', 1), 'ruda_zelaza': ('FEO', 'kua', 1),
 'tibanna': ('TIBP', 'bsp', 1), 'wegiel': ('WEG', 'kua', 1), 'zersium': ('ZER', 'kua', 1), 'zywnosc': ('ZYW', 'kua', 1),
}
stareT = {k: (n, kat, float(c)) for k, n, kat, c in tsv('to.tsv') if k not in NOWE}
assert set(STARE) == set(stareT), set(STARE) ^ set(stareT)
CENA = {**{k: v[2] for k, v in stareT.items()}, **{k: v[2] for k, v in NOWE.items()}}

# ---------- profile planet: (produkcja {towar: udział wartości}, wsad {towar: udział wartości}) ----------
PROFILE = {
 'stocznie': ({'komponenty_stoczniowe': 4, 'czesci_hipernapedu': 2, 'czesci_maszyn': 1}, {'durastal': 2, 'transpastal': 1, 'chlodziwa': 1, 'elektronika': 1, 'metale_rzadkie': 1, 'sensory': 1, 'cortosis': 1, 'podzespoly_tie': 1}),
 'przemysl': ({'dobra_konsumpcyjne': 2, 'czesci_maszyn': 2, 'narzedzia_gornicze': 2, 'pojazdy_ciezkie': 1, 'durastal': 1, 'sprzet_domowy': 1}, {'ruda_zelaza': 1, 'wegiel': 1, 'lommit': 1, 'chemikalia': 1, 'tworzywa': 1, 'moduly_droidow': 1}),
 'hightech': ({'elektronika': 2, 'sensory': 2, 'sprzet_domowy': 2, 'holonagrania': 1}, {'metale_rzadkie': 1, 'tworzywa': 1, 'krysztaly_christophsis': 1, 'chemikalia': 1}),
 'bron': ({'bron_lekka': 2, 'bron_ciezka': 2, 'amunicja': 2, 'opancerzenie': 1}, {'durastal': 1, 'tibanna_czysta': 1, 'elektronika': 1, 'bronzium': 1, 'krysztal_nova': 1}),
 'droidy': ({'droidy': 2, 'moduly_droidow': 2, 'astromechy': 2}, {'elektronika': 2, 'durastal': 1, 'tworzywa': 1}),
 'pojazdy': ({'smigacze': 3, 'czesci_repulsorow': 2, 'skutery_repulsorowe': 2, 'pojazdy_ciezkie': 1}, {'durastal': 1, 'elektronika': 1, 'transpastal': 1, 'kleje_powloki': 1}),
 'rolnictwo': ({'zboze': 2, 'zywnosc': 2, 'mieso_nerfow': 2, 'owoce': 1, 'blekitne_mleko': 1}, {'nawozy': 2, 'maszyny_rolnicze': 2, 'ogniwa_paliwowe': 1}),
 'sady': ({'owoce': 2, 'kaf': 2, 'przyprawy_kuchenne': 1, 'wino_korelianskie': 1}, {'nawozy': 2, 'maszyny_rolnicze': 2}),
 'hodowla': ({'mieso_nerfow': 3, 'skory': 2, 'blekitne_mleko': 2, 'tkaniny': 1}, {'zboze': 2, 'maszyny_rolnicze': 1}),
 'ocean': ({'ryby': 4, 'zywnosc': 1, 'woda_lod': 1}, {'maszyny_rolnicze': 1, 'ogniwa_paliwowe': 1, 'tworzywa': 1}),
 'las': ({'drewno': 4, 'owoce': 1, 'skory': 1}, {'maszyny_rolnicze': 1, 'czesci_maszyn': 1}),
 'gornictwo': ({'ruda_zelaza': 1, 'lommit': 2, 'bronzium': 2, 'metale_rzadkie': 1, 'karwanium': 1}, {'narzedzia_gornicze': 3, 'pojazdy_ciezkie': 1, 'ogniwa_paliwowe': 1}),
 'kopalnie_rzadkie': ({'metale_rzadkie': 2, 'mineraly_hiperpaliwowe': 2, 'zersium': 1, 'krysztal_nova': 1}, {'narzedzia_gornicze': 3, 'pojazdy_ciezkie': 1, 'ogniwa_paliwowe': 1}),
 'paliwa': ({'paliwo': 3, 'ogniwa_paliwowe': 2, 'chlodziwa': 1}, {'surowiec_paliwowy': 3, 'chemikalia': 1}),
 'gaz': ({'tibanna': 2, 'tibanna_czysta': 2}, {'ogniwa_paliwowe': 1, 'czesci_maszyn': 1}),
 'chemia': ({'chemikalia': 3, 'tworzywa': 2, 'kleje_powloki': 1, 'nawozy': 1}, {'surowiec_paliwowy': 2, 'wegiel': 1}),
 'medycyna': ({'medykamenty': 4, 'chemikalia': 1}, {'chemikalia': 1, 'elektronika': 1, 'bakta': 1}),
 'budulec': ({'permabeton': 2, 'transpastal': 2, 'prefabrykaty': 2}, {'ruda_zelaza': 1, 'chemikalia': 1, 'narzedzia_gornicze': 1}),
 'tekstylia': ({'tkaniny': 4, 'skory': 1}, {'chemikalia': 1, 'sprzet_domowy': 1}),
 'luksus': ({'perfumy': 1, 'bizuteria': 1, 'tkaniny': 1, 'dziela_sztuki': 1}, {'owoce': 1, 'wino_korelianskie': 1, 'skory': 1}),
 'kultura': ({'holonagrania': 3, 'instrumenty_muzyczne': 2, 'dziela_sztuki': 1}, {'elektronika': 1, 'drewno': 1}),
 'finanse': ({'aurodium': 1, 'holonagrania': 1}, {'dziela_sztuki': 1, 'sensory': 1}),
 'handel': ({'czesci_uzywane': 1, 'dobra_konsumpcyjne': 1}, {'elektronika': 1, 'kaf': 1, 'smigacze': 1, 'ogniwa_paliwowe': 1, 'czesci_hipernapedu': 1, 'skory': 1, 'czesci_repulsorow': 1, 'moduly_droidow': 1}),
 'pustkowie': ({'zlom_przemyslowy': 1, 'skory': 1}, {'woda_lod': 2, 'prefabrykaty': 2, 'ogniwa_paliwowe': 1}),
 'lod': ({'woda_lod': 2, 'surowiec_paliwowy': 2}, {'prefabrykaty': 2, 'ogniwa_paliwowe': 1}),
}
BYTOWE = {'zywnosc': 3, 'paliwo': 2, 'dobra_konsumpcyjne': 2, 'medykamenty': 1, 'tkaniny': 1, 'owoce': 1, 'sprzet_domowy': 1, 'mieso_nerfow': 1, 'kaf': 1, 'permabeton': 1, 'smigacze': 1, 'ryby': 1, 'blekitne_mleko': 1}
ZAMOZNE = ['wino_korelianskie', 'perfumy', 'bizuteria', 'holonagrania', 'jedwab', 'dziela_sztuki', 'astromechy', 'przyprawy_kuchenne', 'andris', 'drewno_greel',
           'instrumenty_muzyczne', 'bron_lekka', 'luksus', 'amunicja', 'opancerzenie', 'skutery_repulsorowe', 'aurodium', 'ryll_surowy', 'bron_ciezka']
WARTOSC = {4: 2.5e9, 3: 5e8, 2: 1e8, 1: 2.5e7}   # wartość dobowej produkcji planety (kr); zużycie ok. 85% tego

# Profile planet bez opisu, zależnie od odległości od Jądra (parseki od środka mapy).
WEWN = ['przemysl', 'hightech', 'handel', 'rolnictwo', 'budulec', 'chemia', 'tekstylia', 'kultura', 'droidy', 'pojazdy', 'medycyna', 'sady']
SROD = ['rolnictwo', 'przemysl', 'gornictwo', 'handel', 'hodowla', 'ocean', 'paliwa', 'las', 'budulec', 'chemia', 'tekstylia', 'sady', 'bron']
ZEWN = ['gornictwo', 'rolnictwo', 'hodowla', 'las', 'pustkowie', 'lod', 'kopalnie_rzadkie', 'ocean', 'paliwa', 'handel', 'gaz']

seed = set(m.replace("''", "'") for m in re.findall(r"VALUES \(\d+,'((?:[^']|'')*)'", open('api/mapa_seed.sql', encoding='utf-8').read()))
pl = {n: (float(x), float(y)) for _, n, kat, _, x, y, _, _, typ in tsv('pl.tsv') if n in seed and typ == 'planeta' and kat == 'jawna'}
szlak = json.load(open(D + 'naszlaku.json', encoding='utf-8'))
stary = {(n, t): (float(p), float(z)) for n, t, p, z, _ in tsv('ry.tsv')}
majaRynek = {n for n, _ in stary}

plan = {}
for l in open(DANE + 'planety_138.txt', encoding='utf-8'):
    if not l.strip(): continue
    n, poz, prof, extra = l.rstrip('\r\n').split('|')
    if n not in pl: print('brak planety', n); continue
    plan[n] = (int(poz), prof.split(), [extra] if extra else [])
for n in sorted(pl):
    if n in plan or not (szlak.get(n, 9) <= 3 or n in majaRynek): continue
    odl = math.hypot(*pl[n])
    lista = WEWN if odl < 3000 else SROD if odl < 9000 else ZEWN
    poz = 2 if (szlak.get(n) == 1 and los('poz|' + n, 3) == 0) or (odl < 2500 and los('poz|' + n, 2) == 0) else 1
    plan[n] = (poz, [lista[los('prof|' + n, len(lista))]], [])

rynek = {}
def dodaj(n, t, strona, wartosc):
    if (n, t) in stary: return   # wiersze z wcześniejszych migracji zostają
    r = rynek.setdefault((n, t), [0.0, 0.0])
    r[strona] += wartosc / CENA[t] * (0.7 + los(f'{n}|{t}', 61) / 100)
def wybierz(wagi, klucz, ile): return sorted(wagi, key=lambda t: -wagi[t] * 100 - los(f'{klucz}|{t}', 250))[:ile]
for n, (poz, profile, extra) in plan.items():
    W = WARTOSC[poz]
    ile = {4: 5, 3: 4, 2: 3, 1: 2}[poz]
    for pr in profile:
        prod, wsad = PROFILE[pr]
        wyb = wybierz(prod, n + '|p', ile if len(profile) == 1 else max(2, ile - 1))
        s = sum(prod[t] for t in wyb)
        for t in wyb: dodaj(n, t, 0, W / len(profile) * prod[t] / s)
        ws = wybierz(wsad, n + '|w', ile if poz > 1 else 1)
        s = sum(wsad[t] for t in ws)
        for t in ws: dodaj(n, t, 1, 0.35 * W / len(profile) * wsad[t] / s)
    for t in extra: dodaj(n, t, 0, 0.2 * W)
    kon = wybierz(BYTOWE, n + '|b', {4: 13, 3: 8, 2: 5, 1: 3}[poz])
    s = sum(BYTOWE[t] for t in kon)
    for t in kon: dodaj(n, t, 1, 0.35 * W * BYTOWE[t] / s)
    zam = sorted(ZAMOZNE, key=lambda t: los(f'{n}|z|{t}', 9999))[:{4: 10, 3: 6, 2: 2, 1: 0}[poz]]
    for t in zam: dodaj(n, t, 1, 0.15 * W / len(zam))

producenci = {}
for (n, t), (p, z) in list(stary.items()) + list(rynek.items()):
    if p > 0 and n in pl: producenci.setdefault(t, []).append(n)
def ile_t(v): return f'{v:.1f}'.rstrip('0').rstrip('.') if v < 100 else f'{v:.0f}'
wiersze = []
for (n, t), (p, z) in sorted(rynek.items()):
    if p + z < 0.05: continue
    fs = 1 - 0.12 * (p - z) / (p + z)   # rynki sprzed migracji mają 0,30: nowe nie mogą dawać większych marż niż stare
    d = 0.0 if p > 0 else min((math.hypot(pl[n][0] - pl[x][0], pl[n][1] - pl[x][1]) for x in producenci.get(t, [])), default=3000.0)
    ind = round(min(2.5, max(0.5, fs * (1 + 0.00008 * d))), 3)
    wiersze.append(f'({q(n)},{q(t)},{ile_t(p)},{ile_t(z)},{ind:g})')
odbiorcy = {t for (n, t), (p, z) in list(stary.items()) + list(rynek.items()) if z > 0}
print('planet w planie', len(plan), '| nowych wierszy', len(wiersze), '| planet z rynkiem', len({n for n, _ in rynek} | majaRynek),
      '| bez producenta', [t for t in CENA if t not in producenci], '| bez odbiorcy', [t for t in CENA if t not in odbiorcy])

# ---------- giełda ----------
SPOLKI = json.load(open(DANE + 'spolki_138.json', encoding='utf-8'))
for s in SPOLKI:
    if s[5] not in pl and s[5] != 'Nal Hutta': print('spółka bez planety na mapie', s[0], s[5])
sp = {s[0] for s in SPOLKI}
kolizje = sp & ({v[8] for v in NOWE.values()} | {v[0] for v in STARE.values()} | {'COAX', 'BLS', 'CUK997', 'SOL097', 'VELT', 'ORDE', 'DELT'})
assert not kolizje and len(sp) == len(SPOLKI), kolizje

# towary.kategoria to ENUM z ośmioma grupami; pełna kategoria jest w instrumenty.kategoria.
GRUPA = {'surowiec': 'surowce', 'budownictwo': 'surowce', 'chemia': 'surowce', 'przemysl': 'technika', 'pojazdy': 'technika', 'kultura': 'luksus', 'tekstylia': 'luksus', 'rolnictwo': 'zywnosc'}
NAPIS = {'surowiec': 'surowce', 'zywnosc': 'żywność', 'bron': 'broń', 'przemysl': 'przemysł'}
instr = {}
for v in NOWE.values(): instr.setdefault(v[8], (v[0], v[1], v[2], v[9], v[10]))
for k, v in STARE.items(): instr.setdefault(v[0], (stareT[k][0], stareT[k][1], stareT[k][2], v[1], v[2]))
def liczba(v): return f'{v:.4f}'.rstrip('0').rstrip('.')
def paczki(lista, ile=500):
    for i in range(0, len(lista), ile): yield ',\n'.join(lista[i:i + ile])

def sql():
    o = ["""SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 1. Kolumny gosp_towary --
-- gielda_symbol — instrument giełdy CDEX, którego kurs porusza cenami towaru na planetach
-- prog_rynku_t  — najmniejszy „obrót” w cenie z zapasem (NULL = 2000 t jak dotąd); drogie towary mają płytszy rynek
-- kontrabanda   — miejsce na czarny rynek (obieg „czarny” w gosp_rynek); dziś żaden towar go nie ma
DROP PROCEDURE IF EXISTS p_138_kolumny;
DELIMITER $$
CREATE PROCEDURE p_138_kolumny()
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gosp_towary' AND COLUMN_NAME='gielda_symbol') THEN
    ALTER TABLE gosp_towary ADD COLUMN gielda_symbol VARCHAR(16) NULL, ADD COLUMN prog_rynku_t DECIMAL(10,2) NULL, ADD COLUMN kontrabanda TINYINT(1) NOT NULL DEFAULT 0;
  END IF;
END$$
DELIMITER ;
CALL p_138_kolumny();
DROP PROCEDURE p_138_kolumny;

-- 2. Nowe towary --
INSERT INTO gosp_towary (kod,nazwa,kategoria,ladownosc_t,klasa_transportu,zrodlo,cena_bazowa_kr_t,unikat,ladunek_max_t,kapitan_min_ranga,warunki_transportu,gielda_symbol,prog_rynku_t) VALUES"""]
    o.append(',\n'.join(f"({q(k)},{q(v[0])},{q(v[1])},{v[3]},{q(v[4])},'wygenerowane',{v[2]},{int(v[5] is not None)},{v[5] or 'NULL'},{v[6]},{q(v[7])},{q(v[8])},{round(min(2000, 5e7 / v[2]), 2):g})" for k, v in NOWE.items())
             + '\nON DUPLICATE KEY UPDATE nazwa=VALUES(nazwa), kategoria=VALUES(kategoria), gielda_symbol=VALUES(gielda_symbol), prog_rynku_t=VALUES(prog_rynku_t);\n')
    o.append('-- 3. Dotychczasowe towary: symbol notowania --\nUPDATE gosp_towary SET gielda_symbol = CASE kod\n' + '\n'.join(f'  WHEN {q(k)} THEN {q(v[0])}' for k, v in STARE.items()) + '\n  ELSE gielda_symbol END;\n')
    o.append("""-- 4. Rynek planet. Istniejące wiersze zostają bez zmian (INSERT IGNORE) --
DROP TEMPORARY TABLE IF EXISTS t_138_rynek;
CREATE TEMPORARY TABLE t_138_rynek (planeta VARCHAR(160) NOT NULL, towar VARCHAR(40) NOT NULL, p DECIMAL(14,1) NOT NULL, z DECIMAL(14,1) NOT NULL, i DECIMAL(6,3) NOT NULL)
  DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;""")
    for p in paczki(wiersze): o.append('INSERT INTO t_138_rynek VALUES\n' + p + ';')
    o.append("""INSERT IGNORE INTO gosp_rynek (planeta,towar,obieg,produkcja_t_doba,zuzycie_t_doba,cena_indeks,cena_kr_t,szczegolowosc,zrodlo,uwagi)
SELECT m.nazwa, t.towar, 'oficjalny_hurt', t.p, t.z, t.i, ROUND(g.cena_bazowa_kr_t * t.i, 2), 'szacunek', 'wygenerowane', IF(t.p > t.z, 'eksporter (migracja 138)', 'importer (migracja 138)')
FROM t_138_rynek t JOIN gosp_towary g ON g.kod = t.towar JOIN mapa_planety m ON m.nazwa = t.planeta;
DROP TEMPORARY TABLE t_138_rynek;

-- 5. Notowania towarów na giełdzie CDEX (tylko brakujące symbole) --
DROP TEMPORARY TABLE IF EXISTS t_138_instr;
CREATE TEMPORARY TABLE t_138_instr (symbol VARCHAR(16) NOT NULL PRIMARY KEY, nazwa VARCHAR(160) NOT NULL, grupa VARCHAR(20) NOT NULL, kategoria VARCHAR(40) NOT NULL,
  cena DECIMAL(18,4) NOT NULL, gielda VARCHAR(8) NOT NULL, zm DECIMAL(6,3) NOT NULL) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO t_138_instr VALUES""")
    o.append(',\n'.join(f'({q(s)},{q(n[0].upper() + n[1:])},{q(GRUPA.get(k, k))},{q(NAPIS.get(k, k))},{liczba(c)},{q(g)},{z:g})' for s, (n, k, c, g, z) in instr.items()) + ';')
    o.append("""DELETE t FROM t_138_instr t JOIN instrumenty i ON i.symbol = t.symbol;
INSERT INTO towary (nazwa,kategoria,jednostka,cena_bazowa,opis)
SELECT t.nazwa, t.grupa, 't', ROUND(t.cena), 'Towar transportu galaktycznego notowany na CDEX.' FROM t_138_instr t
WHERE NOT EXISTS (SELECT 1 FROM towary x WHERE x.nazwa = t.nazwa);
INSERT IGNORE INTO instrumenty (symbol,nazwa,rodzaj,kategoria,jednostka,pochodzenie,gielda_id,towar_id,cena_bazowa,zmiennosc,notowany)
SELECT t.symbol, t.nazwa, 'towar', t.kategoria, 't', NULL, g.id, w.id, t.cena, t.zm, 1
FROM t_138_instr t JOIN towary w ON w.nazwa = t.nazwa JOIN gielde g ON g.kod = t.gielda;
DROP TEMPORARY TABLE t_138_instr;

-- 6. Spółki na giełdzie CDEX (tylko brakujące symbole) --
DROP TEMPORARY TABLE IF EXISTS t_138_spolki;
CREATE TEMPORARY TABLE t_138_spolki (symbol VARCHAR(16) NOT NULL PRIMARY KEY, nazwa VARCHAR(160) NOT NULL, branza VARCHAR(40) NOT NULL, gielda VARCHAR(8) NOT NULL,
  cena DECIMAL(18,4) NOT NULL, pochodzenie VARCHAR(80) NOT NULL, zm DECIMAL(6,3) NOT NULL, profil VARCHAR(20) NOT NULL) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO t_138_spolki VALUES""")
    o.append(',\n'.join('(' + ','.join(q(x) if isinstance(x, str) else f'{x:g}' for x in s) + ')' for s in SPOLKI) + ';')
    o.append("""DELETE t FROM t_138_spolki t JOIN instrumenty i ON i.symbol = t.symbol;
INSERT INTO podmioty (typ,nazwa,status) SELECT 'firma', t.nazwa, 'aktywny' FROM t_138_spolki t
WHERE NOT EXISTS (SELECT 1 FROM podmioty p WHERE p.typ = 'firma' AND p.nazwa = t.nazwa);
INSERT IGNORE INTO firmy (podmiot_id,profil,kapital_zakladowy,skala)
SELECT MIN(p.id), t.profil, 0, 1 FROM t_138_spolki t JOIN podmioty p ON p.typ = 'firma' AND p.nazwa = t.nazwa GROUP BY t.symbol, t.profil;
INSERT IGNORE INTO instrumenty (symbol,nazwa,rodzaj,kategoria,jednostka,pochodzenie,gielda_id,firma_id,cena_bazowa,zmiennosc,notowany)
SELECT t.symbol, t.nazwa, 'spolka', t.branza, 'akcja', t.pochodzenie, g.id, MIN(f.podmiot_id), t.cena, t.zm, 1
FROM t_138_spolki t JOIN gielde g ON g.kod = t.gielda JOIN podmioty p ON p.typ = 'firma' AND p.nazwa = t.nazwa JOIN firmy f ON f.podmiot_id = p.id
GROUP BY t.symbol, t.nazwa, t.branza, t.pochodzenie, g.id, t.cena, t.zm;
DROP TEMPORARY TABLE t_138_spolki;

INSERT INTO schema_migracje (wersja, opis)
VALUES ('v138-rynki-gielda', 'Transport: nowe kategorie i towary, rynki ponad 1000 planet, ceny powiązane z giełdą CDEX, nowe spółki')
ON DUPLICATE KEY UPDATE opis = VALUES(opis);
""")
    return '\n'.join(o)

tresc = sql()
OPIS = ('-- Nowe kategorie i towary, rynki ponad 1000 planet, ceny towarów powiązane z kursami CDEX, nowe spółki.\n'
        '-- Wygenerowane: narzedzia/gospodarka/rynek_138.py. Ponowne wykonanie bezpieczne.\n')
NAG = '-- 046 · Rynki planet, towary i spółki na giełdzie (migracja 138).\n-- Gdzie: {}. Wymaga transportu (007–012) i giełdy (w instancji 019). Ta sama treść w obu bazach.\n'
for plik, nag in [('api/migracje/138_rynki_gielda.sql', ''), ('SQL/hololink/046_rynki_gielda.sql', NAG.format('hololink (gra właściwa)')),
                  ('SQL/hololink_i1/046_rynki_gielda.sql', NAG.format('hololink_i1 (Od Proklamacji)'))]:
    open(plik, 'w', encoding='utf-8', newline='\n').write(nag + OPIS + '\n' + tresc)
print('SQL', len(tresc.encode()) // 1024, 'KB | instrumentów towarowych', len(instr), '| spółek', len(SPOLKI))
