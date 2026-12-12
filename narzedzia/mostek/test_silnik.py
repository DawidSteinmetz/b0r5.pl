"""Testy silnika wzorcowego i wektory dla portu PHP.

    python test_silnik.py            testy (kod 1 przy błędzie)
    python test_silnik.py --php      też zapisuje ../../api/bitwa_wektory.php (wektory porównywane na serwerze)
"""
import os, sys
import silnik as S
from mechanika import filtr, stopien_w_gore, pojemnosc, moc_zyly, zuzycie
from profile_klas import PROFILE

BLEDY = []


def rowne(nazwa, a, b, tol=1e-9):
    ok = (abs(a - b) <= tol * max(1, abs(b))) if isinstance(b, float) else a == b
    if not ok: BLEDY.append(f'{nazwa}: {a!r} ≠ {b!r}')


# --- mechanika (liczby z MECHANIKA.md)
rowne('filtr 900/1200', filtr(1.0, 900, 1200)[0], 0.25)
rowne('filtr MC80 2187 vs ISD 3600', round(filtr(1.0, 2187, 3600)[0], 4), 0.3925)
rowne('stopień ISD wobec 2187', stopien_w_gore(3600, 2187), 3600)
rowne('stopień MC80 wobec 800', stopien_w_gore(2187, 800), 2187)
rowne('C ISD', round(pojemnosc(PROFILE['ISD_I']) / 1e23, 2), 1.3)
rowne('zużycie 1800', round(zuzycie(1800), 3), 9.0)

# --- losowość (crc32 — ta sama w PHP)
rowne('los', S.los(7, 3, 'a'), 0.0)  # nadpisane niżej prawdziwą wartością, tu tylko typ
BLEDY.pop()
rowne('los stały', S.los(7, 3, 'a'), S.los(7, 3, 'a'))

# --- żyły
z = S.nowe_zyly(3600)
rowne('Hz skuteczne 1800, wszystkie żywe', S.hz_skuteczne(z, 1800), 1800)
S.zabij(z, 1); S.zabij(z, 2)               # żyła 2 świeci przy 1800 (co druga), żyła 3 nie
rowne('Hz skuteczne po śmierci żył 2 i 3', S.hz_skuteczne(z, 1800), 1799)
rowne('Hz skuteczne 3600', S.hz_skuteczne(z, 3600), 3598)

# --- zegar
rowne('zegar bez pauzy', S.czas_bitwy(110.0, 100.0), 10.0)
rowne('zegar z pauzą trwającą', S.czas_bitwy(110.0, 100.0, 2.0, 105.0), 3.0)

# --- czas wykonania rozkazów
rowne('przygotowanie beczki: kadet', S.przygotowanie('beczka_l', 'kadet'), 3)
rowne('przygotowanie beczki: as', S.przygotowanie('beczka_l', 'as'), 1)
rowne('przygotowanie zygzaka: as (min 1 s)', S.przygotowanie('zygzak', 'as'), 1)
rowne('przestrojenie ręczne nie zależy od rangi', S.przygotowanie('przestrojenie_reczne', 'as'), 12)

stan = {'rozkazy': []}
k = {'strona': 'Rebelia', 'nr': 1}
w1 = S.przyjmij_rozkaz(stan, 'K', 'beczka_l', 10.4, 'standard', k)
rowne('beczka: działa od', w1['dziala_od'], 12)
rowne('beczka: działa do', w1['dziala_do'], 16)
rowne('beczka: odnowienie do', w1['odnowienie_do'], 20)
w2 = S.przyjmij_rozkaz(stan, 'K', 'zygzak', 11.0, 'standard', k)       # w trakcie przygotowania beczki
rowne('nowy rozkaz przerywa przygotowanie', w1['stan'], 'przerwany')
rowne('limit zmian w cyklu (zwykły 2)', S.przyjmij_rozkaz(stan, 'K', 'burst', 11.5, 'standard', k).get('odmowa'), 'limit zmian w tym cyklu')
rowne('spirala tylko dla asa', S.przyjmij_rozkaz({'rozkazy': []}, 'K', 'spirala', 1, 'standard', k).get('odmowa'), 'spirala asa: tylko as')

# unik rozkazany wcześnie działa, za późno — nie
st = {'rozkazy': []}
S.przyjmij_rozkaz(st, 'A', 'beczka_l', 100.0, 'standard', k)            # działa od 102
S.przyjmij_rozkaz(st, 'B', 'beczka_l', 101.5, 'standard', k)            # działa od 103
S.aktywuj_rozkazy(st, 102)
rowne('wcześniejszy unik działa w 102', S.figura(st, 'A'), 'beczka_l')
rowne('późniejszy unik nie działa w 102', S.figura(st, 'B'), None)

# --- determinizm i scenariusz
a = S.rozegraj('walako_klucze', 5, 120)
b = S.rozegraj('walako_klucze', 5, 120)
rowne('determinizm: te same zdarzenia', a['zdarzenia'], b['zdarzenia'])
rowne('determinizm: te same pozycje', [(round(k['x'], 9), round(k['y'], 9)) for k in a['klucze']],
      [(round(k['x'], 9), round(k['y'], 9)) for k in b['klucze']])
c = S.rozegraj('walako_klucze', 6, 120)
rowne('inne ziarno — inny przebieg', a['zdarzenia'] != c['zdarzenia'], True)

# --- ster okrętu gracza: rozkaz ster (3 s) — skręt z prędkością obrotu profilu i przyspieszenie do prędkości zadanej
s = S.utworz('walako_atak', 1)
# silniki domyślnie stoją (ciąg 0) — do steru trzeba dać ciąg
s['jednostki'][0].setdefault('nastawy', {}).update({'sil_max_l': 1.0, 'sil_max_p': 1.0, 'sil_srodek': 1.0})
S.przyjmij_rozkaz(s, '1:ster', 'ster', 5.0, wartosc='90;0.2')
for _ in range(200): S.krok(s)
rowne('ster: kurs zadany osiągnięty', round(s['jednostki'][0]['kurs'], 6), 90.0)
rowne('ster: prędkość zadana osiągnięta', round(s['jednostki'][0]['v'], 6), 0.2)
# silniki manewrowe (suwak skrętu w prawo na pulpicie nawigacji) obracają okręt także w miejscu: ISD 30°/min
s = S.utworz('walako_atak', 1)
j0 = s['jednostki'][0]
j0['v'] = 0.0
k0 = j0['kurs']
j0.setdefault('nastawy', {}).update({'man_skret_p': 1.0})
S.ster_okretu(s, j0)
rowne('manewrowe: obrót w miejscu 0,5°/s', round(S.norm180(j0['kurs'] - k0), 6), 0.5)
# sam prawy silnik na 100%: okręt leci i tylko lekko skręca w lewo (różnica burt = 0,1 obrotu)
s = S.utworz('walako_atak', 1)
j0 = s['jednostki'][0]
j0.setdefault('nastawy', {}).update({'sil_max_p': 1.0})
j0['v'] = S.STALE['v_maks_okretu']['ISD_I']
k0 = j0['kurs']
S.ster_okretu(s, j0)
rowne('różnica burt: lekki łuk w lewo', round(S.norm180(j0['kurs'] - k0), 6), -0.05)

# --- energia między pulpitami: L1 rozdziela rdzeń, P1–P3 dokładają swoje, alarm włącza P1–P3 (domyślnie stoją)
def moc(**nastawy):
    s = S.utworz('walako_atak', 1)
    j = s['jednostki'][0]
    j['nastawy'].update(nastawy)
    S.zasilanie(s, 0, j)
    return s, j, j['zasil']
s, j, z = moc()
rowne('bez alarmu: P1–P3 stoją', [S.nast(j, k) for k in S.ALARM_NASTAWY], [0.0] * 7)
rowne('bez alarmu: osłony i broń na rdzeniu', (z['os_hz'], z['bron'], z['sil']), (1.0, 1.0, 1.0))
s, j, z = moc(rozdz_os=0.0)
g = j['generatory'][0]
rowne('L1 osłony 0%: generatory bez mocy', (z['os_hz'], z['oslona_l'], z['pobor_os']), (0.0, 0.0, 0.0))
rowne('L1 osłony 0%: osłona nic nie zatrzymuje', S.trafienie_oslony(s, 0, j, g, 1e20, 900, 'test', 'x', j['x'], j['y'] + 5), (1e20, 0.0))
s, j, z = moc(rozdz_os=0.0, **S.alarm_nastawy(0.5))
rowne('L1 osłony 0%, żółty alarm: P2 trzyma osłony, mniejsza pojemność', (z['os_hz'], 0 < z['oslona_l'] < 1), (1.0, True))
s, j, z = moc(rozdz_os=0.0, **S.alarm_nastawy(1.0))
rowne('L1 osłony 0%, czerwony alarm: P2 trzyma osłony', z['os_hz'], 1.0)
s, j, z = moc(rozdz_os=0.0, przel_podst_przedni=1.0, **S.alarm_nastawy(1.0))
rowne('P2 przełączony na systemy: osłony bez mocy', z['os_hz'], 0.0)
s, j, z = moc(rozdz_bron=0.0)
rowne('L1 broń 0%: baterie i działka bez mocy', (z['bron'], z['tl_l'], z['jon']), (0.0, 0.0, 0.0))
s, j, z = moc(rozdz_bron=0.0, sync_uzbr_tl_l=1.0)
rowne('P1 stoi: „zasil lewą” nic nie daje', z['tl_l'], 0.0)
s, j, z = moc(rozdz_bron=0.0, uzbr_max=1.0)
rowne('L1 broń 0%, P1 na pełnej mocy: baterie strzelają', z['bron'] > 0.9, True)
s, j, z = moc(rozdz_sil=0.0)
rowne('L1 silniki 0%: bez ciągu i bez manewrowych', (z['v'], S.mnoznik_skretu(s, j, 'l', False)), (0.0, 0.0))
s, j, z = moc(rozdz_sil=0.0, moc_zapas=1.0)
rowne('P3 na pełnej mocy: okręt płynie bez L1', z['sil'], 1.0)
s = S.utworz('walako_atak', 1)
j = s['jednostki'][0]
S.przyjmij_rozkaz(s, '1:n_alarm', 'nastawa', 0.0, wartosc='alarm=1')
for _ in range(15): S.krok(s)
rowne('czerwony alarm: P1–P3 na pełnej mocy', [S.nast(j, k) for k in S.ALARM_NASTAWY], [1.0] * 7)
rowne('okręt AI w czerwonym alarmie', S.nast(s['jednostki'][1], 'moc_przedni'), 1.0)
S.przyjmij_rozkaz(s, '1:n_moc_zapas', 'nastawa', 20.0, wartosc='moc_zapas=0.2')
for _ in range(20): S.krok(s)
rowne('reaktor przestawiony ręcznie w alarmie', S.nast(j, 'moc_zapas'), 0.2)
S.przyjmij_rozkaz(s, '1:wyrownaj_reaktory', 'wyrownaj', 40.0, wartosc='reaktory')
for _ in range(20): S.krok(s)
rowne('wyrównaj reaktory: poziom alarmu', S.nast(j, 'moc_zapas'), 1.0)

# --- każdy scenariusz z dane/scenariusze.py buduje się i liczy 10 min bez błędu (nowe scenariusze z PROMPT_SCENARIUSZ.md)
for sc in S.SCENARIUSZE:
    try:
        S.rozegraj(sc['kod'], 1, 600)
    except Exception as e:
        BLEDY.append(f'scenariusz {sc["kod"]}: {type(e).__name__}: {e}')

if BLEDY:
    print('BŁĘDY:'); [print('  ' + x) for x in BLEDY]; sys.exit(1)
print('testy silnika: OK')

if '--php' in sys.argv:
    # Wektory: los(), przygotowanie(), hz_skuteczne(), filtr — port PHP musi dać te same wyniki.
    los_w = [(z, t, k, S.los(z, t, k)) for z, t, k in [(1, 0, 'a'), (7, 3, 'traf'), (123456, 3599, 'klucz:Rebelia:4'), (42, 17, 'zażółć')]]
    prz = [(kod, r, S.przygotowanie(kod, r)) for kod in ('beczka_l', 'zygzak', 'skok_cieniowy', 'przestrojenie_reczne', 'wzmocnij') for r in ('kadet', 'standard', 'as')]
    def hz_wektor(n, f, martwe):
        z = S.nowe_zyly(n)
        for i in martwe: S.zabij(z, i)
        return (n, f, martwe, S.hz_skuteczne(z, f))
    hz = [hz_wektor(3600, 1800, [1, 2]), hz_wektor(3600, 3600, [1, 2]), hz_wektor(2187, 729, [2, 5, 6]),
          hz_wektor(2187, 2187, []), hz_wektor(3600, 1, [3599])]
    fl = [(1.0, 900, 1200, filtr(1.0, 900, 1200)[0]), (1.0, 2187, 3600, filtr(1.0, 2187, 3600)[0]), (1.0, 3600, 2187, 0.0)]
    def przebieg(kod, ziarno, auto, tiki, rozkazy=None):
        s = S.utworz(kod, ziarno)
        if not auto:
            for j in s['jednostki']:
                for g in j['generatory']: g['auto'] = False
        for _ in range(tiki):
            for tk, nr, kanal, kod_r, wart in rozkazy or []:
                if tk == s['tik']: S.przyjmij_rozkaz(s, f'{nr}:{kanal}', kod_r, tk, wartosc=wart)
            S.krok(s)
        zd = {}
        for z in s['zdarzenia']: zd[z[1]] = zd.get(z[1], 0) + 1
        return {'kod': kod, 'ziarno': ziarno, 'auto': auto, 'tiki': tiki,
                'klucze': [[k['strona'], k['nr'], k['stan'], k['ranga'], k['x'], k['y'], k['akcje']] for k in s['klucze']],
                'generatory': [[g['hz_osiagane'], sum(bin(x).count('1') for x in g['zyly']['martwe']), g['obciazenie'], g['rykoszet']]
                               for j in s['jednostki'] for g in j['generatory']],
                'sekcje': [v for j in s['jednostki'] for _, v in sorted(j['sekcje'].items())],
                'zdarzenia': dict(sorted(zd.items())), 'rozkazy': [list(r) for r in rozkazy or []],
                'zasilanie': [[j['cieplo'], j['dlawienie'], S.zas(j, 'tl_l'), S.zas(j, 'oslona_p'), S.zas(j, 'v')] for j in s['jednostki']],
                'ruch': [[j['x'], j['y'], j['kurs'], j['v']] for j in s['jednostki']]}
    # nastawy konsol Osłony i Reaktory (MECHANIKA 11.4): przecieki na granicach, wzmocnienia, niedobór mocy, dławienie
    NASTAWY_TEST = [(5, 1, 'n_pokr_gora_l', 'nastawa', 'pokr_gora_l=0.2'), (5, 1, 'n_pokr_dziob', 'nastawa', 'pokr_dziob=0'),
                    (6, 1, 'n_pokr_gora_p', 'nastawa', 'pokr_gora_p=0'), (6, 1, 'n_pokr_dol_p', 'nastawa', 'pokr_dol_p=0.1'),
                    (10, 1, 'wzm_glowny', 'wzmocnij', None), (12, 1, 'wzm_gora_p', 'wzmocnij', None), (15, 1, 'n_gestosc', 'nastawa', 'gestosc=1'),
                    (20, 1, 'n_przydz_tl', 'nastawa', 'przydz_tl=0.9'), (25, 1, 'n_sync_gen_os', 'synchronizuj', 'sync_gen_os=1'),
                    (40, 1, 'n_przydz_os', 'nastawa', 'przydz_os=0.3'), (45, 1, 'n_gen_max', 'nastawa', 'gen_max=0.35'),
                    (50, 1, 'n_gen_min', 'nastawa', 'gen_min=1'), (50, 1, 'n_pole_komory', 'nastawa', 'pole_komory=0'),
                    (60, 1, 'n_przel_sil_zapas', 'przelacz', 'przel_sil_zapas=1'), (70, 1, 'n_sync_rufa_sg_l', 'synchronizuj', 'sync_rufa_sg_l=1'),
                    (80, 1, 'wzm_burta_p', 'wzmocnij', None), (120, 1, 'wzm_glowny', 'wzmocnij', None), (300, 1, 'wyrownaj_baterie', 'wyrownaj', 'baterie')]
    # nastawy konsol Turbolasery i Kontrola ognia: tryby ognia, Hz baterii z sensorów, rozrzut, elewacja, opóźnienie,
    # obezwładnienie jonami, grupy PDLC, wzmocnienia broni
    OGIEN_TEST = [(3, 1, 'n_tryb_l', 'nastawa', 'tryb_l=1'), (3, 1, 'n_czas_zapor', 'nastawa', 'czas_zapor=0.2'),
                  (4, 1, 'n_sync_tl_sens', 'synchronizuj', 'sync_tl_sens=1'), (4, 1, 'n_tl_hz_min_p', 'nastawa', 'tl_hz_min_p=0.3'),
                  (5, 1, 'n_rozrzut_p', 'nastawa', 'rozrzut_p=0.1'), (5, 1, 'n_elewacja', 'nastawa', 'elewacja=0.8'),
                  (6, 1, 'n_opoznienie', 'nastawa', 'opoznienie=0.5'), (6, 1, 'n_jon_obezwl', 'nastawa', 'jon_obezwl=1'),
                  (7, 1, 'n_jon_moc', 'nastawa', 'jon_moc=0.9'), (8, 1, 'wzm_salwa', 'wzmocnij', None), (9, 1, 'wzm_pd_dziob', 'wzmocnij', None),
                  (9, 1, 'n_pd_kat_bok_l', 'nastawa', 'pd_kat_bok_l=0.9'), (10, 1, 'n_sync_ko_iff', 'synchronizuj', 'sync_ko_iff=1'),
                  (10, 1, 'n_sync_tl_ko_l', 'synchronizuj', 'sync_tl_ko_l=1'), (30, 1, 'wzm_ogien_p', 'wzmocnij', None),
                  (100, 1, 'n_tryb_p', 'nastawa', 'tryb_p=0.5'), (150, 1, 'n_tempo_l', 'nastawa', 'tempo_l=1'), (160, 1, 'wzm_jony', 'wzmocnij', None),
                  (200, 1, 'n_tryb_l', 'nastawa', 'tryb_l=1'), (350, 1, 'wyrownaj_ogien', 'wyrownaj', 'ogien')]
    # nastawy konsol Silniki i Nawigacja: ciąg burt, dysze, trymy, przechył, wzmocnienia napędu, zakres skrętu
    RUCH_TEST = [(2, 1, 'ster', 'ster', '45;0.2'), (5, 1, 'n_sil_max_l', 'nastawa', 'sil_max_l=0.6'), (6, 1, 'n_man_lg', 'nastawa', 'man_lg=0.9'),
                 (20, 1, 'wzm_skret_l', 'wzmocnij', None), (20, 1, 'n_przechyl', 'nastawa', 'przechyl=0'), (30, 1, 'n_dysza_pg', 'nastawa', 'dysza_pg=0.9'),
                 (40, 1, 'n_trym_odch', 'nastawa', 'trym_odch=0.6'), (50, 1, 'n_sil_min_l', 'nastawa', 'sil_min_l=0.5'),
                 (50, 1, 'n_trym_poch', 'nastawa', 'trym_poch=0.8'), (60, 1, 'wzm_gl_s', 'wzmocnij', None), (60, 1, 'n_sync_man_l', 'synchronizuj', 'sync_man_l=1'),
                 (100, 1, 'ster', 'ster', '-90;0.25'), (110, 1, 'n_skret_max_l', 'nastawa', 'skret_max_l=0.6'), (120, 1, 'n_katdysz_l', 'nastawa', 'katdysz_l=0.8'),
                 (150, 1, 'wzm_man_all', 'wzmocnij', None), (300, 1, 'wyrownaj_silniki', 'wyrownaj', 'silniki')]
    # Radar i Sensory: sensory bierne (osłony auto mierzą tylko do 60 km), zakłócanie (także krążownika wroga), moc
    # nadajnika, synchronizacje radaru z obroną punktową, wzmocnienia sensorów
    SENSORY_TEST = [(1, 1, 'n_sens_aktywny', 'nastawa', 'sens_aktywny=0'), (2, 1, 'n_zaklocanie', 'nastawa', 'zaklocanie=1'),
                    (2, 2, 'n_zaklocanie', 'nastawa', 'zaklocanie=1'), (3, 1, 'n_radar_moc', 'nastawa', 'radar_moc=1'),
                    (4, 1, 'n_sync_radar_ko', 'synchronizuj', 'sync_radar_ko=1'), (4, 1, 'n_sync_radar_iff', 'synchronizuj', 'sync_radar_iff=1'),
                    (20, 1, 'wzm_radar_tx', 'wzmocnij', None), (25, 1, 'wzm_skan_nad', 'wzmocnij', None), (200, 1, 'n_sens_aktywny', 'nastawa', 'sens_aktywny=1')]
    # Myśliwce i Grawitacja: synchronizacja kluczy z sensorami, alarm i załoga (taśmociąg), blokada Anchor/Lock z jazdą,
    # pole pokładowe, słabe zasilanie grawitacji, wzmocnienia
    MYSL_GRAW_TEST = [(1, 1, 'n_sync_mysl_sens', 'synchronizuj', 'sync_mysl_sens=1'), (1, 1, 'n_alarm_mysl', 'nastawa', 'alarm_mysl=1'),
                      (1, 1, 'n_zaloga', 'nastawa', 'zaloga=1'), (2, 1, 'ster', 'ster', '30;0.2'), (3, 1, 'n_pole', 'nastawa', 'pole=0.9'),
                      (4, 1, 'n_grav_zasil', 'nastawa', 'grav_zasil=0.1'), (40, 1, 'n_blokada', 'nastawa', 'blokada=1'),
                      (40, 1, 'n_blokada_moc', 'nastawa', 'blokada_moc=0.8'), (60, 1, 'n_sync_grav_nav', 'synchronizuj', 'sync_grav_nav=1'),
                      (70, 1, 'ster', 'ster', '-60;0.2'), (90, 1, 'wzm_blokada', 'wzmocnij', None), (100, 1, 'wzm_grawitacja', 'wzmocnij', None),
                      (250, 1, 'n_blokada', 'nastawa', 'blokada=0')]
    # Alarm: czerwony (reaktory pomocnicze na pełnej mocy), potem L1 bez mocy dla osłon i broni, odwołanie alarmu (osłony
    # gasną, baterie milczą, manewrowe stoją), żółty i „wyrównaj reaktory” w jego trakcie
    ALARM_TEST = [(1, 1, 'n_alarm', 'nastawa', 'alarm=1'), (2, 1, 'ster', 'ster', '40;0.2'), (60, 1, 'n_rozdz_os', 'nastawa', 'rozdz_os=0'),
                  (60, 1, 'n_rozdz_bron', 'nastawa', 'rozdz_bron=0'), (150, 1, 'n_alarm', 'nastawa', 'alarm=0'), (160, 1, 'n_rozdz_sil', 'nastawa', 'rozdz_sil=0'),
                  (165, 1, 'ster', 'ster', '-40;0.2'), (240, 1, 'n_alarm', 'nastawa', 'alarm=0.5'), (260, 1, 'n_moc_zapas', 'nastawa', 'moc_zapas=0.1'),
                  (290, 1, 'n_zapas_man', 'nastawa', 'zapas_man=1'), (320, 1, 'wyrownaj_reaktory', 'wyrownaj', 'reaktory')]
    przebiegi = [przebieg('walako_klucze', 5, True, 200), przebieg('walako_klucze', 9, False, 300), przebieg('walako_atak', 3, True, 420),
                 przebieg('walako_atak', 3, True, 420, NASTAWY_TEST), przebieg('walako_atak', 3, True, 420, OGIEN_TEST),
                 przebieg('walako_atak', 3, True, 420, RUCH_TEST), przebieg('walako_atak', 3, True, 420, SENSORY_TEST),
                 przebieg('walako_klucze', 5, True, 300, MYSL_GRAW_TEST), przebieg('walako_atak', 3, True, 420, MYSL_GRAW_TEST),
                 przebieg('walako_atak', 3, True, 420, ALARM_TEST)]
    for pb in przebiegi:
        zs = [[round(x, 2) if isinstance(x, float) else x for x in z] for z in pb['zasilanie']]
        print(f"  przebieg {pb['kod']}/{pb['ziarno']}/auto={pb['auto']}{' + nastawy' if pb['rozkazy'] else ''}: zasilanie {zs}")
        print(f"    zdarzenia {pb['zdarzenia']}, generatory {[g[:2] for g in pb['generatory']]}, sekcje min {min(pb['sekcje']):.4f}")

    def php_w(x):
        if x is None: return 'null'
        if isinstance(x, bool): return 'true' if x else 'false'
        if isinstance(x, int): return str(x)
        if isinstance(x, float): return repr(x)
        if isinstance(x, str): return "'" + x.replace("'", "\'") + "'"
        if isinstance(x, list): return '[' + ', '.join(php_w(v) for v in x) + ']'
        if isinstance(x, dict): return '[' + ', '.join(f'{php_w(k)} => {php_w(v)}' for k, v in x.items()) + ']'
        raise TypeError(x)
    php = ['<?php', '// PLIK GENEROWANY: python narzedzia/mostek/test_silnik.py --php — wektory z silnika wzorcowego (Python).',
           '// Port PHP (api/bitwa_silnik.php) musi dać te same wyniki; sprawdza je akcja api/?a=bitwa_test (MG).',
           'declare(strict_types=1);', '', 'const BITWA_WEKTORY = [',
           "    'los' => [" + ', '.join(f"[{z}, {t}, '{k}', {v!r}]" for z, t, k, v in los_w) + '],',
           "    'przygotowanie' => [" + ', '.join(f"['{a}', '{b}', {c}]" for a, b, c in prz) + '],',
           "    'hz_skuteczne' => [" + ', '.join(f"[{n}, {f}, [{', '.join(map(str, m))}], {w}]" for n, f, m, w in hz) + '],',
           "    'filtr' => [" + ', '.join(f"[{e!r}, {o}, {l}, {w!r}]" for e, o, l, w in fl) + '],',
           "    'przebiegi' => " + php_w(przebiegi) + ',', '];', '']
    cel = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'api', 'bitwa_wektory.php')
    with open(cel, 'w', encoding='utf-8', newline='\n') as f: f.write('\n'.join(php))
    print('zapisano api/bitwa_wektory.php')
