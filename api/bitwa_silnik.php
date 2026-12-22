<?php
declare(strict_types=1);

// Pętla tików bitwy — przepisana 1:1 z silnika wzorcowego narzedzia/mostek/silnik.py (krok, utworz, rozkazy, AI).
// Bez bazy danych: działa na tablicy stanu $S; zapis i odczyt robi api/bitwa.php. Zmiana tu = zmiana w silnik.py
// (i odwrotnie), a test zgodności api/?a=bitwa_test porównuje przebieg z wektorami z Pythona.
//
// $S: ziarno, tik, rozkazy (lista), po_kanale (kanał → indeksy rozkazów), aktywne (indeksy w przygotowaniu/działaniu),
//     zdarzenia (nowe w tym doliczeniu), jednostki, klucze, profile, maszyny.

const BITWA_TORPEDY = ['X_WING', 'Y_WING', 'B_WING'];
// Maszyny bez sensorów dalekiego zasięgu (jak dane/maszyny.py BEZ_SENSOROW): radar własny 5 km, dalej dane okrętu matki (60 km).
const BITWA_BEZ_SENSOROW = ['TIE_LN', 'TIE_IN', 'TIE_SA'];
const BITWA_RADAR_WLASNY_KM = 5.0;
const BITWA_RADAR_MATKI_KM = 60.0;
const BITWA_UNIKI = ['beczka_l', 'beczka_p', 'zygzak', 'spirala', 'skok_cieniowy', 'split_s', 'petla', 'burst'];

// Skala bitwy: odległości w jednostkach bitwy (1 = BITWA_SKALA_KM prawdziwych km), prędkości w jednostkach na sekundę.
// Ruch okrętu ma parametry gry właściwej (api/lot_reczny.php): przyspieszenie z profilu (ISD 2300 g), prędkość przelotowa
// w układzie (20 pc/dobę × 2833 km/s), ten sam wzór skrętu. Jak silnik.py SKALA_KM.
const BITWA_SKALA_KM = 10000.0;
const BITWA_G_KMS2 = 0.00980665;
const BITWA_V_PRZELOTOWA_KMS = 20 * 2833.0;
// Różnica ciągu burt tylko lekko skręca okręt (ułamek obrotu profilu); skręca się silnikami manewrowymi (nastawy
// man_skret_l / man_skret_p z pulpitu nawigacji: 1 = pełny obrót profilu, także w miejscu). Jak silnik.py SKRET_ROZNICY.
const BITWA_MAN_NAPOR = 0.1;   // oba manewrowe na maksa: +10% prędkości z ciągu silników głównych (sztuczka)
const BITWA_SKRET_ROZNICY = 0.1;
const BITWA_STALE = [
    'odplyw_obciazenia' => 0.98,
    'energia_zabicia_zyly_s' => 1.0,
    'promien_trafienia' => 7,
    'zasieg_ognia_klucza_km' => 3.0,
    'dystans_ataku_km' => 2.0,
    'zasieg_sensorow_km' => 200.0,
    'dystans_walki_km' => 10.0,
    'tasma_s' => 60,
    'zasieg_walki_atak_km' => 12.0,
    'zasieg_walki_ochrona_km' => 8.0,
    'zasieg_walki_patrol_km' => 15.0,
    'ogon_km' => 0.3,
    'stozek_okret_deg' => 30.0,
    'zwrot_as' => 1.25,
    'oslona_nasycenie' => 0.25,
    'oslona_regen' => 0.01,
    'p_min' => 0.01, 'p_maks' => 0.95,
    'prog_unieszkodliwienia' => 25.0,
    'przekroj_okretu' => 0.05,
    'jon' => ['ISD_I' => [4e20, 1, 8], 'MC80' => [2e20, 3, 8]],
    'srednie_lufy' => 2, 'srednie_ladowanie' => 4, 'srednie_zasieg' => 20.0, 'srednie_zasieg_klucz' => 8.0, 'srednie_theta' => 5.0,
    'rakiety_namiar' => 0.3, 'rakiety_zasieg' => 40.0, 'rakiety_v' => 1.5, 'rakiety_ladowanie' => 30, 'rakiety_energia' => 3e22, 'rakiety_hz' => 5400.0, 'rakiety_jon' => 2e22,
    'promien_zasieg' => 12.0, 'promien_zasieg_klucz' => 6.0,
    'torpedy_energia' => 8.0, 'torpedy_hz' => 1.5,
    'wycofanie_km' => 60.0,
    'v_maks_okretu' => ['ISD_I' => BITWA_V_PRZELOTOWA_KMS / BITWA_SKALA_KM, 'MC80' => BITWA_V_PRZELOTOWA_KMS / BITWA_SKALA_KM,
        'ZBIEG' => BITWA_V_PRZELOTOWA_KMS / BITWA_SKALA_KM * 10 / 9],
    'przyspieszenie_okretu' => ['ISD_I' => 2300 * BITWA_G_KMS2 / BITWA_SKALA_KM, 'MC80' => 3450 * BITWA_G_KMS2 / BITWA_SKALA_KM,
        'ZBIEG' => 11500 * BITWA_G_KMS2 / BITWA_SKALA_KM],
    'obrot_okretu' => ['ISD_I' => 30, 'MC80' => 40],  // °/min jak profile_klas.py silniki.obrot_deg_na_min (brak = 60)
    'dowodcy' => [
        'radus' => ['dystans_km' => 6.0, 'odwrot_proc' => 15.0, 'unik' => 0.10, 'nalot' => 'zawsze'],
        'calrissian' => ['dystans_km' => 10.0, 'odwrot_proc' => 35.0, 'unik' => 0.25, 'nalot' => 'hz'],
        'ackbar' => ['dystans_km' => 18.0, 'odwrot_proc' => 55.0, 'unik' => 0.40, 'nalot' => 'ostroznie'],
    ],
    'promien_ochrony_km' => 3.0,
    'promien_patrolu_km' => 8.0,
    'promien_skanu_km' => 10.0,
    'ladowanie_km' => 0.5,
    'kadlub_j' => ['ISD_I' => 1.2e25, 'MC80' => 8e24, 'ZBIEG' => 2e22],
    'xp_akcja' => 0.5,
    'xp_mnoznik' => ['as' => 0.5, 'standard' => 1.0, 'kadet' => 1.5],
    'dryf_k' => ['kadet' => 0.25, 'standard' => 0.25, 'as' => 1 / 3],
    'zmiany_cykl' => ['kadet' => 2, 'standard' => 2, 'as' => 4],
];
const BITWA_CYKL = 12;
// Uzbrojenie dodatkowe z grafiki okrętu (js/aplikacje/schemat_isd.js), jak silnik.py SREDNIE, JON_DOD, WYRZUTNIE, PROMIENIE —
// domyślnie milczy, włączają je pulpity doków. Średnie działa: [nr, widok góra / dół, x, y, łuk — środek i połowa].
const BITWA_SREDNIE = ['ISD_I' => [
    [201, 'g', -0.0224, -0.1677, -90.0, 110.0], [202, 'g', 0.0224, -0.1677, 90.0, 110.0], [203, 'g', 0.0, 0.0182, 0.0, 180.0], [204, 'g', -0.0527, 0.0357, -90.0, 110.0],
    [205, 'g', 0.0527, 0.0357, 90.0, 110.0], [206, 'g', -0.0837, 0.0935, -90.0, 110.0], [207, 'g', 0.0837, 0.0935, 90.0, 110.0], [208, 'g', -0.0601, 0.17, -90.0, 110.0],
    [209, 'g', 0.0601, 0.17, 90.0, 110.0], [210, 'g', -0.1171, 0.3893, -90.0, 110.0], [211, 'g', 0.1171, 0.3893, 90.0, 110.0], [212, 'd', 0.0, -0.2549, 0.0, 180.0],
    [213, 'd', -0.1015, -0.1082, -90.0, 110.0], [214, 'd', 0.1015, -0.1082, 90.0, 110.0], [215, 'd', 0.0, 0.1292, 0.0, 180.0], [216, 'd', -0.1822, 0.2709, -90.0, 110.0],
    [217, 'd', 0.1822, 0.2709, 90.0, 110.0], [218, 'd', -0.1167, 0.3871, -90.0, 110.0], [219, 'd', 0.1167, 0.3871, 90.0, 110.0]]];
const BITWA_JON_DOD = ['ISD_I' => [[21, -0.0372, -0.3198, -90.0, 100.0, 20.0, 6.0, 1800], [22, 0.0372, -0.3198, 90.0, 100.0, 20.0, 6.0, 1800], [23, -0.1023, 0.3536, -90.0, 100.0, 20.0, 6.0, 1800], [24, 0.1023, 0.3536, 90.0, 100.0, 20.0, 6.0, 1800]]];
const BITWA_WYRZUTNIE = ['ISD_I' => 6];
const BITWA_PROMIENIE = ['ISD_I' => 2];
const BITWA_RANGI = ['kadet' => 0, 'standard' => 1, 'as' => 2];
// Figury kursu: zmiana kursu zadanego (°) — jak silnik.py ZMIANA_KURSU.
const BITWA_ZMIANA_KURSU = ['prosto' => 0, 'lagodnie_l' => -30, 'lagodnie_p' => 30, 'ostro_l' => -90, 'ostro_p' => 90, 'petla' => 180, 'split_s' => 180];

function bitwa_stopnie_kat(float $x): float { return $x * 57.29577951308232; }
function bitwa_radiany(float $x): float { return $x * 0.017453292519943295; }
function bitwa_zaokr(float $x): int { return (int) floor($x + 0.5); }

function bitwa_rozrzut(int $ziarno, int $s, string|int ...$klucze): int
{
    return $s ? (int) (bitwa_los($ziarno, 0, 'rozrzut', ...$klucze) * ($s + 1)) : 0;
}

// Słowniki z SQL: profile klas (z sekcjami kadłuba), typy maszyn, stałe skali żył.
function bitwa_slowniki(): array
{
    static $s = null;
    if ($s !== null) return $s;
    $db = polaczenie_bazy();
    $stale = $db->query('SELECT kod, wartosc FROM mechanika_stale')->fetchAll(PDO::FETCH_KEY_PAIR);
    $profile = [];
    foreach ($db->query('SELECT * FROM profile_klas')->fetchAll(PDO::FETCH_ASSOC) as $p) {
        $profile[$p['kod']] = [
            'nazwa' => $p['nazwa'], 'generatory' => (int) $p['generatory_oslon'], 'zyly' => (int) $p['zyly_oslon'],
            'siatka' => $p['siatka_kolumny'] !== null ? (int) $p['siatka_kolumny'] : null,
            'U0' => (float) $p['zyla_u0_v'], 'R0' => (float) $p['zyla_r0_ohm'], 'domyslnie_hz' => (int) $p['oslony_domyslnie_hz'],
            'mysliwce' => (int) $p['mysliwce'], 'dlugosc_m' => (float) $p['dlugosc_m'],
            'lufy' => (int) $p['lufy_na_baterie'], 'ladowanie' => (int) $p['ladowanie_tiki'], 'moc_reaktora_w' => (float) $p['moc_reaktora_w'], 'kadlub' => [],
        ];
    }
    foreach ($db->query('SELECT profil_kod, sekcja, udzial FROM profile_klas_kadlub')->fetchAll(PDO::FETCH_ASSOC) as $k) {
        $profile[$k['profil_kod']]['kadlub'][$k['sekcja']] = (float) $k['udzial'];
    }
    foreach ($profile as &$p) ksort($p['kadlub'], SORT_STRING);
    unset($p);
    $maszyny = [];
    foreach ($db->query('SELECT * FROM typy_maszyn')->fetchAll(PDO::FETCH_ASSOC) as $m) {
        $maszyny[$m['kod']] = ['nazwa' => $m['nazwa'], 'hz' => (int) $m['hz_bazowe'], 'v' => (float) $m['predkosc_km_s'],
            'energia' => (float) $m['energia_strzalu_j'], 'ladowanie' => (int) $m['ladowanie_tiki'],
            'oslona_hz' => (int) $m['oslona_hz'], 'przekroj' => (float) $m['przekroj_m2'],
            'zwrot' => (float) ($m['zwrot_deg_s'] ?? 30), 'zasieg' => (float) ($m['zasieg_ognia_km'] ?? 1.5),
            'stozek' => (float) ($m['stozek_deg'] ?? 15), 'theta' => (float) ($m['theta_mrad'] ?? 4)];
    }
    $pd = $tl = $jon = [];
    try {
        foreach ($db->query("SELECT * FROM profile_klas_uzbrojenie WHERE rodzaj IN ('pd','turbolaser','jon') ORDER BY profil_kod, nr")->fetchAll(PDO::FETCH_ASSOC) as $u) {
            $w = [(int) $u['nr'], (float) $u['x'], (float) $u['y'], (float) $u['luk_srodek_deg'], (float) $u['luk_pol_deg'],
                (float) $u['zasieg_km'], (float) $u['theta_mrad'], (int) $u['hz']];
            if ($u['rodzaj'] === 'pd') $pd[$u['profil_kod']][] = $w;
            elseif ($u['rodzaj'] === 'turbolaser') $tl[$u['profil_kod']][] = $w;
            else $jon[$u['profil_kod']][] = $w;
        }
    } catch (Throwable $e) { $pd = $tl = $jon = []; }
    return $s = ['profile' => $profile, 'maszyny' => $maszyny, 'pd' => $pd, 'tl' => $tl, 'jon' => $jon,
        'e_zyly' => (float) ($stale['energia_zyly_lufy_j'] ?? 8.4e20 / 3600),
        'skala_zyl' => (float) ($stale['skala_zyl'] ?? 1e17), 'tau' => (float) ($stale['tau_pojemnosci_s'] ?? 0.2508)];
}

function bitwa_moc_zyly(array $p): float
{
    return $p['U0'] ** 2 / $p['R0'] * bitwa_slowniki()['skala_zyl'];
}

function bitwa_pojemnosc(array $p): float
{
    return bitwa_slowniki()['tau'] * $p['zyly'] * bitwa_moc_zyly($p);
}

// ------------------------------------------------------------------------------------------------------- rozkazy

// Rozkaz odebrany przez serwer w chwili $czas bitwy; zwraca indeks wpisu albo ['odmowa' => …]. Jak silnik.py przyjmij_rozkaz.
function bitwa_przyjmij(array &$S, string $kanal, string $kod, float $czas, string $ranga = 'standard', ?int $ki = null, array $meta = []): array|int
{
    $r = bitwa_rozkazy_profile()[$kod] ?? null;
    if (!$r) return ['odmowa' => "nieznany rozkaz $kod"];
    $tik = (int) $czas;
    if (BITWA_RANGI[$ranga] < BITWA_RANGI[$r['ranga_min']]) return ['odmowa' => "{$r['nazwa']}: tylko {$r['ranga_min']}"];
    $ten = $S['po_kanale'][$kanal] ?? [];
    foreach ($ten as $i) {
        $w = $S['rozkazy'][$i];
        if ($w['kod'] === $kod && $w['stan'] !== 'przerwany' && $w['odnowienie_do'] && $tik < $w['odnowienie_do']) {
            return ['odmowa' => "{$r['nazwa']}: odnowienie jeszcze " . ($w['odnowienie_do'] - $tik) . ' s'];
        }
    }
    if ($ki !== null && $r['grupa'] !== 'okret') {
        $cykl = intdiv($tik, BITWA_CYKL);
        $zmiany = 0;
        foreach ($ten as $i) if (intdiv($S['rozkazy'][$i]['tik'], BITWA_CYKL) === $cykl) $zmiany++;
        if ($zmiany >= BITWA_STALE['zmiany_cykl'][$ranga]) return ['odmowa' => 'limit zmian w tym cyklu'];
    }
    foreach ($ten as $i) {
        if ($S['rozkazy'][$i]['stan'] === 'przygotowanie') {
            $S['rozkazy'][$i]['stan'] = 'przerwany';
            $S['rozkazy'][$i]['zmieniony'] = true;
            unset($S['aktywne'][$i]);
        }
    }
    $c = bitwa_przygotowanie($kod, $ranga);
    $d = $r['dzialanie_s'] !== null ? (int) $r['dzialanie_s'] : null;
    $o = (int) $r['odnowienie_s'];
    $S['rozkazy'][] = $meta + [
        'id' => null, 'kanal' => $kanal, 'kod' => $kod, 'tik' => $tik, 'czas_s' => $czas, 'stan' => 'przygotowanie', 'ranga' => $ranga,
        'dziala_od' => $tik + $c, 'dziala_do' => $d !== null ? $tik + $c + $d : null,
        'odnowienie_do' => $o ? $tik + $c + ($d ?? 0) + $o : null, 'ki' => $ki, 'zmieniony' => true,
    ];
    $idx = array_key_last($S['rozkazy']);
    $S['po_kanale'][$kanal][] = $idx;
    $S['aktywne'][$idx] = true;
    return $idx;
}

function bitwa_aktywuj(array &$S, int $tik): array
{
    $nowe = [];
    ksort($S['aktywne']);
    foreach (array_keys($S['aktywne']) as $i) {
        if (!isset($S['aktywne'][$i])) continue;
        $w = $S['rozkazy'][$i];
        if ($w['stan'] === 'przygotowanie' && $tik >= $w['dziala_od']) {
            foreach ($S['po_kanale'][$w['kanal']] as $j) {
                if ($j !== $i && $S['rozkazy'][$j]['stan'] === 'dziala') {
                    $S['rozkazy'][$j]['stan'] = 'zakonczony';
                    $S['rozkazy'][$j]['zmieniony'] = true;
                    unset($S['aktywne'][$j]);
                }
            }
            $S['rozkazy'][$i]['stan'] = 'dziala';
            $S['rozkazy'][$i]['zmieniony'] = true;
            $nowe[] = $i;
        } elseif ($w['stan'] === 'dziala' && $w['dziala_do'] !== null && $tik >= $w['dziala_do']) {
            $S['rozkazy'][$i]['stan'] = 'zakonczony';
            $S['rozkazy'][$i]['zmieniony'] = true;
            unset($S['aktywne'][$i]);
        }
    }
    return $nowe;
}

function bitwa_figura(array $S, string $kanal): ?string
{
    $prof = bitwa_rozkazy_profile();
    foreach (array_reverse($S['po_kanale'][$kanal] ?? []) as $i) {
        $w = $S['rozkazy'][$i];
        if ($w['stan'] === 'dziala' && $prof[$w['kod']]['grupa'] !== 'okret') return $w['kod'];
    }
    return null;
}

// ------------------------------------------------------------------------------------------------------- stan

// Stan początkowy ze scenariusza (jak silnik.py utworz). $sc: wiersze scenariusza z SQL (strony, jednostki, klucze).
function bitwa_stan_ze_scenariusza(array $sc, int $ziarno): array
{
    $sl = bitwa_slowniki();
    $S = ['ziarno' => $ziarno, 'tik' => 0, 'rozkazy' => [], 'po_kanale' => [], 'aktywne' => [], 'zdarzenia' => [], 'jednostki' => [], 'klucze' => []];
    foreach ($sc['jednostki'] as $j) {
        $p = $sl['profile'][$j['profil_kod']];
        $gen = [];
        for ($g = 0; $g < $p['generatory']; $g++) {
            $gen[] = ['kod' => 'oslona_' . ($g + 1), 'hz_zadane' => $p['domyslnie_hz'], 'hz_osiagane' => $p['domyslnie_hz'], 'hz_min' => 1,
                'hz_max' => $p['zyly'], 'obciazenie' => 0.0, 'rykoszet' => 0.0, 'zyly' => bitwa_zyly_nowe($p['zyly']), 'auto' => true];
        }
        $nr = (int) $j['nr'];
        $S['jednostki'][] = ['nr' => $nr, 'strona' => $j['strona'], 'profil' => $j['profil_kod'], 'nazwa' => $j['nazwa'],
            'x' => (float) $j['x_km'], 'y' => (float) $j['y_km'], 'kurs' => (float) $j['kurs_deg'], 'v' => (float) $j['predkosc_km_s'],
            'wejscie' => (int) $j['wejscie_s'] + bitwa_rozrzut($ziarno, (int) $j['wejscie_rozrzut_s'], 'j', $nr),
            'generatory' => $gen, 'sekcje' => array_fill_keys(array_keys($p['kadlub']), 100.0),
            'stan' => (int) $j['wejscie_s'] + bitwa_rozrzut($ziarno, (int) $j['wejscie_rozrzut_s'], 'j', $nr) > 0 ? 'oczekuje' : 'w_bitwie',
            'obiekt_id' => $j['obiekt_id'] ?? null, 'ai' => false, 'kurs_cel' => null, 'v_cel' => null, 'cel_ognia' => null,
            'nastawy' => [], 'cieplo' => 0.0, 'dlawienie' => false];
    }
    $strony = [];
    foreach ($sc['strony'] as $s) $strony[$s['strona']] = $s;
    foreach ($S['jednostki'] as $ji => $j) {
        $S['jednostki'][$ji]['ai'] = ($strony[$j['strona']]['dowodzenie'] ?? 'gracze') !== 'gracze';
        if ($S['jednostki'][$ji]['ai']) $S['jednostki'][$ji]['nastawy'] = bitwa_alarm_ai();   // okręty AI walczą w czerwonym alarmie
    }
    $klucze = $sc['klucze'];
    usort($klucze, static fn($a, $b) => strcmp($a['strona'], $b['strona']) ?: ((int) $a['fala'] <=> (int) $b['fala']) ?: strcmp($a['typ_maszyny'], $b['typ_maszyny']));
    $numery = [];
    foreach ($klucze as $kl) {
        $st = $strony[$kl['strona']];
        for ($i = 0; $i < (int) $kl['liczba_kluczy']; $i++) {
            $numery[$kl['strona']] = ($numery[$kl['strona']] ?? 0) + 1;
            $nr = $numery[$kl['strona']];
            $mac = null;
            foreach ($S['jednostki'] as $j) if ($kl['jednostka_nr'] !== null && $j['nr'] === (int) $kl['jednostka_nr']) { $mac = $j; break; }
            $l = bitwa_los($ziarno, 0, 'ranga', $kl['strona'], $nr);
            $ranga = $l < (int) $st['asy_proc'] / 100 ? 'as' : ($l < ((int) $st['asy_proc'] + (int) $st['kadeci_proc']) / 100 ? 'kadet' : 'standard');
            $S['klucze'][] = ['strona' => $kl['strona'], 'nr' => $nr, 'typ' => $kl['typ_maszyny'], 'maszyny' => 4, 'ranga' => $ranga, 'moc' => 1.0,
                'stan' => 'hangar', 'start' => (int) $kl['start_s'] + bitwa_rozrzut($ziarno, (int) $kl['start_rozrzut_s'], 'k', $kl['strona'], $nr),
                'x' => (float) ($kl['x_km'] ?? $mac['x']), 'y' => (float) ($kl['y_km'] ?? $mac['y']), 'kurs' => 0.0, 'rozkaz' => $kl['rozkaz'],
                'macierzysta' => $kl['jednostka_nr'] !== null ? (int) $kl['jednostka_nr'] : null, 'ladunek' => 0, 'akcje' => 0,
                'ai' => $st['dowodzenie'] !== 'gracze', 'oslona_pkt' => 0.0, 'kurs_zadany' => null];
        }
    }
    $S['dowodcy'] = array_map(static fn($s) => $s['dowodzenie'], $strony);
    bitwa_tasmociag($S);
    return $S;
}

// Taśmociąg okrętu: klucze z jednego okrętu startują w kolejności planu, co najmniej tasma_s sekund po sobie.
function bitwa_tasmociag(array &$S): void
{
    $S['tasma'] = [];
    $kol = [];
    foreach ($S['klucze'] as $i => $k) if ($k['macierzysta'] !== null && $k['start'] !== null) $kol[] = $i;
    $kl = $S['klucze'];
    usort($kol, static fn($a, $b) => ($kl[$a]['start'] <=> $kl[$b]['start']) ?: ($a <=> $b));
    foreach ($kol as $i) {
        $m = $S['klucze'][$i]['macierzysta'];
        if (isset($S['tasma'][$m])) $S['klucze'][$i]['start'] = max($S['klucze'][$i]['start'], $S['tasma'][$m] + BITWA_STALE['tasma_s']);
        $S['tasma'][$m] = $S['klucze'][$i]['start'];
    }
}

// Kanał figur klucza (manewry).
function bitwa_kanal_klucza(array $k): string
{
    return "klucz:{$k['strona']}:{$k['nr']}";
}

// Kanał rozkazów klucza (ochrona, patrol, atak, skan, powrót, start) — osobny od figur.
function bitwa_kanal_rozkazu(array $k): string
{
    return "rozkaz:{$k['strona']}:{$k['nr']}";
}

function bitwa_macierzysta(array $S, array $k): ?int
{
    foreach ($S['jednostki'] as $i => $j) if ($j['nr'] === $k['macierzysta'] && $j['stan'] === 'w_bitwie') return $i;
    return null;
}

// Dokąd leci klucz i w jakim promieniu krąży (jak silnik.py cel_klucza): [indeks jednostki|null, promień km].
function bitwa_norm180(float $a): float
{
    $r = fmod($a + 180, 360);
    if ($r < 0) $r += 360;
    return $r - 180;
}

function bitwa_namiar(array $a, array $b): float
{
    return bitwa_stopnie_kat(atan2($b['x'] - $a['x'], $b['y'] - $a['y']));
}

// Indeks najbliższego klucza (z listy indeksów) do punktu ref w promieniu rMax — przy remisie pierwszy (jak silnik.py).
function bitwa_najblizszy_klucz(array $S, array $indeksy, array $ref, float $rMax): ?int
{
    $naj = null;
    $dn = null;
    foreach ($indeksy as $i) {
        $d = bitwa_odleglosc($ref, $S['klucze'][$i]);
        if ($d <= $rMax && ($dn === null || $d < $dn)) { $naj = $i; $dn = $d; }
    }
    return $naj;
}

function bitwa_wrogie_klucze(array $S, string $strona): array
{
    $w = [];
    foreach ($S['klucze'] as $i => $k) if ($k['strona'] !== $strona && $k['stan'] === 'w_locie') $w[] = $i;
    return $w;
}

// Czy klucz zna położenie obiektu (jak silnik.py widzi).
function bitwa_widzi(array $S, array $k, array $o): bool
{
    if (!in_array($k['typ'], BITWA_BEZ_SENSOROW, true) || bitwa_odleglosc($k, $o) <= BITWA_RADAR_WLASNY_KM) return true;
    $mac = bitwa_macierzysta($S, $k);
    return $mac !== null && bitwa_odleglosc($S['jednostki'][$mac], $o) <= BITWA_RADAR_MATKI_KM;
}

// Cel klucza z rozkazu (jak silnik.py cel_klucza): ['k'|'j', indeks, promień km, rodzaj] albo [null, null, 0.0, null].
function bitwa_cel_klucza(array $S, array $k): array
{
    $mac = bitwa_macierzysta($S, $k);
    $r = $k['rozkaz'];
    if ($r === 'powrot' && $mac !== null) return ['j', $mac, 0.0, 'powrot'];
    $wk = array_values(array_filter(bitwa_wrogie_klucze($S, $k['strona']), static fn($i) => bitwa_widzi($S, $k, $S['klucze'][$i])));
    $wjw = array_values(array_filter(bitwa_wrogowie($S, $k['strona']), static fn($i) => bitwa_widzi($S, $k, $S['jednostki'][$i])));
    if ($r === 'nalot') {
        $wj = $wjw;
        if ($wj) return ['j', bitwa_najblizsza($S, $k, $wj), BITWA_STALE['dystans_ataku_km'], 'okret'];
    }
    if ($r === 'atak' || $r === 'nalot' || $mac === null) {
        $kt = bitwa_najblizszy_klucz($S, $wk, $k, BITWA_STALE['zasieg_walki_atak_km']);
        if ($kt !== null) return ['k', $kt, BITWA_STALE['ogon_km'], 'klucz'];
        $wj = $wjw;
        if ($wj) return ['j', bitwa_najblizsza($S, $k, $wj), BITWA_STALE['dystans_ataku_km'], 'okret'];
        // nic nie widać: cel domyślny z danych wywiadu (jak silnik.py)
        $wj = bitwa_wrogowie($S, $k['strona']);
        if ($wj) return ['j', bitwa_najblizsza($S, $k, $wj), BITWA_STALE['dystans_ataku_km'], 'okret'];
        $kt = bitwa_najblizszy_klucz($S, bitwa_wrogie_klucze($S, $k['strona']), $k, 1e9);
        if ($kt !== null) return ['k', $kt, BITWA_STALE['ogon_km'], 'klucz'];
        if ($mac !== null) return ['j', $mac, BITWA_STALE['promien_ochrony_km'], 'macierzysta'];
        return [null, null, 0.0, null];
    }
    if ($r === 'skan') {
        $wj = $wjw;
        if ($wj) return ['j', bitwa_najblizsza($S, $k, $wj), BITWA_STALE['promien_skanu_km'], 'okret'];
    }
    $zasieg = $r === 'patrol' ? BITWA_STALE['zasieg_walki_patrol_km'] : BITWA_STALE['zasieg_walki_ochrona_km'];
    $kt = bitwa_najblizszy_klucz($S, $wk, $S['jednostki'][$mac], $zasieg);
    if ($kt !== null) return ['k', $kt, BITWA_STALE['ogon_km'], 'klucz'];
    return ['j', $mac, $r === 'patrol' ? BITWA_STALE['promien_patrolu_km'] : BITWA_STALE['promien_ochrony_km'], 'macierzysta'];
}

function bitwa_obiekt(array $S, array $cel): array
{
    return $cel[0] === 'k' ? $S['klucze'][$cel[1]] : $S['jednostki'][$cel[1]];
}

// MECHANIKA 4.3: p = 1 − exp(−A / (2π σ²)), σ = R · θ_eff, w granicach p_min … p_maks.
function bitwa_celnosc(float $thetaRad, float $rKm, float $przekroj): float
{
    $sigma = max(0.05, $rKm) * 1000 * $thetaRad;
    return min(BITWA_STALE['p_maks'], max(BITWA_STALE['p_min'], 1 - exp(-$przekroj / (2 * M_PI * $sigma * $sigma))));
}

// Trafienie maszyny klucza (jak silnik.py traf_maszyne): osłona przepuszcza 1 − osłona/Hz, zatrzymane nasycają osłonę.
function bitwa_traf_maszyne(array &$S, int $tik, int $ti, float $hz, string $kan, int $i, string $sprawca): void
{
    $t = &$S['klucze'][$ti];
    $osl = bitwa_slowniki()['maszyny'][$t['typ']]['oslona_hz'];
    $frac = $osl === 0 ? 1.0 : max(0.0, 1 - $osl / $hz);
    if ($frac < 1) $t['oslona_pkt'] = min(1.0, $t['oslona_pkt'] + BITWA_STALE['oslona_nasycenie'] * (1 - $frac));
    if (bitwa_los($S['ziarno'], $tik, 'zniszcz', $kan, $i) < $frac + (1 - $frac) * $t['oslona_pkt']) {
        $t['maszyny']--;
        $S['zdarzenia'][] = ['tik' => $tik, 'rodzaj' => 'zestrzelenie', 'opis' => "$sprawca zestrzeliwuje maszynę: {$t['strona']} klucz {$t['nr']} ({$t['maszyny']}/4)", 'wartosc' => $t['maszyny']];
        if ($t['maszyny'] <= 0) {
            $t['stan'] = 'stracony';
            $S['zdarzenia'][] = ['tik' => $tik, 'rodzaj' => 'klucz_stracony', 'opis' => "{$t['strona']}: klucz {$t['nr']} ({$t['typ']}) stracony", 'wartosc' => null];
        }
    }
    unset($t);
}

// Salwa klucza w klucz (jak silnik.py strzal_w_klucz): rozrzut × geometria (ogon 0,5 … przecięcie 2,5) × figury.
function bitwa_strzal_w_klucz(array &$S, int $tik, int $ki, int $ti): void
{
    $sl = bitwa_slowniki();
    $prof = bitwa_rozkazy_profile();
    $k = $S['klucze'][$ki];
    $t = $S['klucze'][$ti];
    $m = $sl['maszyny'][$k['typ']];
    $mt = $sl['maszyny'][$t['typ']];
    $ft = bitwa_figura($S, bitwa_kanal_klucza($t));
    $fk = bitwa_figura($S, bitwa_kanal_klucza($k));
    $geom = 0.5 + 2 * abs(sin(bitwa_radiany($t['kurs'] - $k['kurs'])));
    $theta = $m['theta'] / 1000 * $geom * ($ft && $prof[$ft]['theta_mn'] !== null ? (float) $prof[$ft]['theta_mn'] : 1)
        * ($fk && $prof[$fk]['theta_wlasna_mn'] !== null ? (float) $prof[$fk]['theta_wlasna_mn'] : 1);
    foreach ($S['jednostki'] as $mac) {
        if ($mac['nr'] === $k['macierzysta']) { if (bitwa_nast($mac, 'sync_mysl_sens') >= 0.5) $theta *= 0.9; break; }
    }
    $p = bitwa_celnosc($theta, bitwa_odleglosc($k, $t), $mt['przekroj']);
    $kan = bitwa_kanal_klucza($k);
    for ($i = 0; $i < $k['maszyny']; $i++) {
        if ($S['klucze'][$ti]['maszyny'] <= 0) break;
        if (bitwa_los($S['ziarno'], $tik, 'strzal', $kan, $i) < $p) bitwa_traf_maszyne($S, $tik, $ti, bitwa_hz_klucza($k), $kan, $i, "{$k['strona']} {$k['nr']}");
    }
}

// Położenie punktu kadłuba (x, y w długościach okrętu, dziób −y) w polu bitwy — jak silnik.py punkt_na_kadlubie.
function bitwa_punkt_na_kadlubie(array $j, float $x, float $y): array
{
    $dl = bitwa_slowniki()['profile'][$j['profil']]['dlugosc_m'] / 1000;
    $s = sin(bitwa_radiany($j['kurs']));
    $c = cos(bitwa_radiany($j['kurs']));
    return ['x' => $j['x'] + $s * (-$y) * $dl + $c * $x * $dl, 'y' => $j['y'] + $c * (-$y) * $dl - $s * $x * $dl];
}

// Najbliższy wrogi okręt w zasięgu i łuku baterii: [indeks|null, odległość|null].
function bitwa_cel_baterii(array $S, array $j, array $dzialo, float $lukS, float $lukP, float $zasieg): array
{
    $cel = null;
    $dn = null;
    foreach (bitwa_wrogowie($S, $j['strona']) as $wi) {
        $w = $S['jednostki'][$wi];
        $d = bitwa_odleglosc($dzialo, $w);
        if ($d > $zasieg) continue;
        if (abs(bitwa_norm180(bitwa_norm180(bitwa_namiar($dzialo, $w) - $j['kurs']) - $lukS)) > $lukP) continue;
        if (($j['cel_ognia'] ?? null) !== null && $w['nr'] === $j['cel_ognia']) return [$wi, $d];
        if ($dn !== null && $d >= $dn) continue;
        $cel = $wi;
        $dn = $d;
    }
    return [$cel, $dn];
}

// Baterie okrętu (jak silnik.py ogien_okretu): turbolasery przez filtr osłon celu, jony obciążają generator celu.
function bitwa_ogien_okretu(array &$S, int $tik, int $ji): void
{
    $sl = bitwa_slowniki();
    $j = $S['jednostki'][$ji];
    $p = $sl['profile'][$j['profil']];
    $n = static fn(string $k): float => bitwa_nast($j, $k);
    foreach ($sl['tl'][$j['profil']] ?? [] as [$nr, $x, $y, $lukS, $lukP, $zasieg, $theta, $hz]) {
        $bb = $x < 0 ? 'l' : 'p';
        $tryb = $n('tryb_' . $bb);
        if (bitwa_zas($j, 'tl_' . $bb) <= 0) continue;   // baterie bez mocy milczą
        $rate = bitwa_zas($j, 'tl_' . $bb) * bitwa_tempo_ognia($j, $bb) * (bitwa_wzm($S, $j, 'ogien_' . $bb) ? 1.25 : 1.0) * ($tryb >= 0.75 ? 1.5 : 1.0)
            * ($n('jon_bron_do') > $tik ? 0.5 : 1.0) * bitwa_sprawnosc_sekcji($j, 'burta_' . $bb, 0.5);   // broń trafiona jonami (P5 cel: broń), uszkodzona burta
        $interwal = max(2, bitwa_zaokr(($p['ladowanie'] ?: 6) / max(0.05, $rate)));
        $faza = $tik + $nr + ($bb === 'p' ? bitwa_zaokr($n('opoznienie') * $interwal) : 0);
        if ($faza % $interwal) continue;
        $dzialo = bitwa_punkt_na_kadlubie($j, $x, $y);
        [$ci, $dn] = bitwa_cel_baterii($S, $j, $dzialo, $lukS, $lukP, $zasieg);
        if ($ci === null) continue;
        $gi = bitwa_generator_od_strony($S['jednostki'][$ci], $dzialo['x'], $dzialo['y']);
        $hzB = bitwa_stopien_baterii($hz, $n('tl_hz_max_' . $bb));
        if ($n('sync_tl_sens') >= 0.5) {
            $hzO = $S['jednostki'][$ci]['generatory'][$gi]['hz_osiagane'];
            $hzB = max(bitwa_stopien_baterii($hz, $n('tl_hz_min_' . $bb)), min($hzB, bitwa_stopien_baterii($hz, min(1.0, 1.5 * $hzO / $hz))));
        }
        $r = $n('rozrzut_' . $bb);
        $th = $theta * (0.5 + 0.5 * $hzB / $hz) * ($S['jednostki'][$ci]['v'] <= 0.05 ? (0.5 + $r) : (1.5 - $r)) * (1 + abs($n('elewacja') - 0.5));
        if ($n('sync_tl_ko_' . $bb) >= 0.5) $th *= 0.85;
        if ($n('sync_ko_sens') >= 0.5) $th *= 0.9;
        if (bitwa_nast($S['jednostki'][$ci], 'zaklocanie') >= 0.5) $th *= 1.25;
        $th *= bitwa_mnoznik_platformy($S, $j);
        $q = bitwa_namiar_na($j, $S['jednostki'][$ci]);
        $th *= (1 - 0.35 * $q) * (1 - 0.2 * bitwa_uchwyt_na($j, $S['jednostki'][$ci]));
        $pojedynczy = $tryb >= 0.25 && $tryb < 0.75;
        if ($pojedynczy) $th *= 0.7;
        if ($tryb >= 0.75) $th *= 1.5;
        $pc = bitwa_celnosc($th / 1000, $dn, $sl['profile'][$S['jednostki'][$ci]['profil']]['dlugosc_m'] ** 2 * BITWA_STALE['przekroj_okretu']);
        $kan = "tl:{$j['nr']}:$nr";
        $lufy = $pojedynczy ? max(1, intdiv($p['lufy'], 4)) : $p['lufy'];
        $trafienia = 0;
        for ($i = 0; $i < $lufy; $i++) if (bitwa_los($S['ziarno'], $tik, 'tl', $kan, $i) < $pc) $trafienia++;
        if (isset($S['_ostrzal'])) {   // sam odczyt dla dźwięków (bitwa_ostrzal): bez skutków
            $S['_ostrzal'][] = ['tik' => $tik, 'bron' => 'tl', 'profil' => $j['profil'], 'z' => $j['nr'], 'do' => $S['jednostki'][$ci]['nr'], 'burta' => $bb, 'hz' => (int) $hzB, 'lufy' => $lufy, 'trafienia' => $trafienia];
            continue;
        }
        if ($trafienia) {
            $mn = (bitwa_wzm($S, $j, 'tl_' . $bb) ? 1.25 : 1.0) * (bitwa_wzm($S, $j, 'salwa') ? 1.15 : 1.0) * ($n('sync_tl_os_' . $bb) >= 0.5 ? 1.1 : 1.0);
            bitwa_trafienie($S, $tik, $ci, $gi, $trafienia * $sl['e_zyly'] * $hzB * $mn, (float) $hzB, "{$j['nazwa']} TL $nr", $kan, $dzialo['x'], $dzialo['y'], [$n('nam_sekcja'), $q]);
        }
    }
    [$energia, $lufy, $ladowanie] = BITWA_STALE['jon'][$j['profil']] ?? [0, 0, 8];
    // P5 Kontrola jonu (nastawy domyślne = dawne zachowanie): ogień wieży lewej / prawej, ogień ciągły (szybciej, mniej
    // celnie), Hz prawej wieży (energia ∝ Hz, 450 Hz = dotychczasowa), synchronizacja (lewa na Hz prawej, salwy razem)
    // i podsystem celu (osłony — obciążenie generatora, silniki / broń — wyłączone do połowy na 12–36 s, reaktor — ciepło).
    $ciagly = $n('jon_ciagly') >= 0.5;
    $sync = $n('jon_sync') >= 0.5;
    $hzPrawej = 2 * $n('jon_hz_p');
    $podsystem = $n('jon_obezwl') >= 0.5 ? 3 : bitwa_zaokr($n('jon_cel') * 4) % 4;
    $tempoBroni = $n('jon_bron_do') > $tik ? 0.5 : 1.0;
    foreach (array_merge($sl['jon'][$j['profil']] ?? [], $n('jon_dod') >= 0.5 ? BITWA_JON_DOD[$j['profil']] ?? [] : []) as [$nr, $x, $y, $lukS, $lukP, $zasieg, $theta, $hz]) {
        $bj = $x < 0 ? 'l' : 'p';
        if ($n('jon_ogien_' . $bj) < 0.5 || bitwa_zas($j, 'jon') <= 0) continue;
        $interwal = max(2, bitwa_zaokr($ladowanie / max(0.05, bitwa_zas($j, 'jon') * (bitwa_wzm($S, $j, 'jony') ? 1.5 : 1.0) * ($ciagly ? 1.5 : 1.0) * $tempoBroni)));
        if (($tik + ($sync ? 0 : $nr)) % $interwal) continue;
        $dzialo = bitwa_punkt_na_kadlubie($j, $x, $y);
        [$ci, $dn] = bitwa_cel_baterii($S, $j, $dzialo, $lukS, $lukP, $zasieg);
        if ($ci === null) continue;
        $hzF = ($bj === 'p' || $sync ? $hzPrawej : 1.0) * ($nr > 20 ? 0.5 : 1.0);   // wieże dodatkowe: pół energii
        $pc = bitwa_celnosc($theta * ($ciagly ? 1.5 : 1.0) * (1 - 0.35 * bitwa_namiar_na($j, $S['jednostki'][$ci])) / 1000, $dn, $sl['profile'][$S['jednostki'][$ci]['profil']]['dlugosc_m'] ** 2 * BITWA_STALE['przekroj_okretu']);
        $kan = "jon:{$j['nr']}:$nr";
        $trafienia = 0;
        for ($i = 0; $i < $lufy; $i++) if (bitwa_los($S['ziarno'], $tik, 'jon', $kan, $i) < $pc) $trafienia++;
        if (isset($S['_ostrzal'])) {   // sam odczyt dla dźwięków: Hz wieży, natężenie i tryb, bez skutków
            $S['_ostrzal'][] = ['tik' => $tik, 'bron' => 'jon', 'profil' => $j['profil'], 'z' => $j['nr'], 'do' => $S['jednostki'][$ci]['nr'], 'burta' => $bj, 'hz' => (int) round($hz * $hzF),
                'lufy' => $lufy, 'trafienia' => $trafienia, 'moc' => round($n('jon_moc'), 2), 'obezwl' => $n('jon_obezwl') >= 0.5, 'ciagly' => $ciagly];
            continue;
        }
        if ($trafienia && $podsystem === 3) {
            $S['jednostki'][$ci]['cieplo'] = min(150.0, $S['jednostki'][$ci]['cieplo'] + $trafienia * 3 * (0.5 + $n('jon_moc')) * $hzF);
        } elseif ($trafienia && ($podsystem === 1 || $podsystem === 2)) {
            // silniki albo broń celu pracują na pół mocy przez 12–36 s (MECHANIKA, decyzja 7: jon wyłącza na 12–36 tików)
            $pole = $podsystem === 1 ? 'jon_silniki_do' : 'jon_bron_do';
            $do = $tik + min(36, 12 + bitwa_zaokr(4 * $trafienia * $hzF));
            if ($do > bitwa_nast($S['jednostki'][$ci], $pole)) {   // w nastawach, żeby skutek przetrwał zapis bitwy
                $S['jednostki'][$ci]['nastawy'][$pole] = (float) $do;
                $S['zdarzenia'][] = ['tik' => $tik, 'rodzaj' => 'jon', 'opis' => "{$j['nazwa']}: jony w " . ($podsystem === 1 ? 'silniki' : 'broń')
                    . " {$S['jednostki'][$ci]['nazwa']} — pół mocy do " . ($do - $tik) . ' s', 'wartosc' => $trafienia];
            }
        } elseif ($trafienia) {
            $gi = bitwa_generator_od_strony($S['jednostki'][$ci], $dzialo['x'], $dzialo['y']);
            $g = &$S['jednostki'][$ci]['generatory'][$gi];
            $g['obciazenie'] += $trafienia * $energia * (0.5 + $n('jon_moc')) * $hzF;
            $c = bitwa_pojemnosc($sl['profile'][$S['jednostki'][$ci]['profil']]) * bitwa_mnoznik_oslony($S['jednostki'][$ci], $gi);
            if ($g['obciazenie'] > $c) {
                $g['rykoszet'] += $g['obciazenie'] - $c;
                $g['obciazenie'] = $c;
            }
            unset($g);
        }
    }
}

// Siła chwytu promieni okrętu $j na okręcie $cel (0 — trzyma coś innego albo nic).
function bitwa_uchwyt_na(array $j, array $cel): float
{
    return (int) bitwa_nast($j, 'prom_na') === (int) $cel['nr'] ? bitwa_nast($j, 'prom_uchwyt') : 0.0;
}

// Najsilniejszy chwyt promieni wroga na obiekcie strony ($znak: nr okrętu, klucz: nr + 1000).
function bitwa_trzymany(array $S, string $strona, int $znak): float
{
    $h = 0.0;
    foreach ($S['jednostki'] as $w) {
        if ($w['strona'] !== $strona && $w['stan'] === 'w_bitwie' && (int) bitwa_nast($w, 'prom_na') === $znak) $h = max($h, bitwa_nast($w, 'prom_uchwyt'));
    }
    return $h;
}

// PP4 Promienie ściągające (jak silnik.py promienie): chwyt (0…1) rośnie 0,1/s do granicy z liczby wiązek, mocy i stosunku
// długości okrętów; chwycony okręt leci do 60% wolniej, klucz do 80%, przyciąganie zbliża go do okrętu.
function bitwa_promienie(array &$S, int $tik, int $ji): void
{
    $j = $S['jednostki'][$ji];
    if (!isset(BITWA_PROMIENIE[$j['profil']])) return;
    $n = static fn(string $k): float => bitwa_nast($j, $k);
    $ile = ($n('prom_l') >= 0.5 ? 1 : 0) + ($n('prom_p') >= 0.5 ? 1 : 0);
    $cel = $tab = $naj = null;
    $znak = 0.0;
    $rozmiar = 1.0;
    if ($ile && $n('prom_cel') >= 0.5) {
        foreach (bitwa_wrogie_klucze($S, $j['strona']) as $ki) {
            $d = bitwa_odleglosc($j, $S['klucze'][$ki]);
            if ($d > BITWA_STALE['promien_zasieg_klucz']) continue;
            if ($S['klucze'][$ki]['nr'] + 1000 === (int) $n('prom_na')) $d = -1.0;   // chwycony klucz zostaje w wiązce
            if ($naj === null || $d < $naj) { $cel = $ki; $naj = $d; }
        }
        if ($cel !== null) { $tab = 'klucze'; $znak = (float) ($S['klucze'][$cel]['nr'] + 1000); }
    } elseif ($ile) {
        foreach (bitwa_wrogowie($S, $j['strona']) as $wi) {
            $d = bitwa_odleglosc($j, $S['jednostki'][$wi]);
            if ($d > BITWA_STALE['promien_zasieg']) continue;
            if (($j['cel_ognia'] ?? null) !== null && $S['jednostki'][$wi]['nr'] === $j['cel_ognia']) $d = -1.0;
            if ($naj === null || $d < $naj) { $cel = $wi; $naj = $d; }
        }
        if ($cel !== null) {
            $tab = 'jednostki';
            $znak = (float) $S['jednostki'][$cel]['nr'];
            $prof = bitwa_slowniki()['profile'];
            $rozmiar = min(1.0, $prof[$j['profil']]['dlugosc_m'] / $prof[$S['jednostki'][$cel]['profil']]['dlugosc_m']);
        }
    }
    $h = $n('prom_uchwyt');
    if ($znak !== $n('prom_na')) {
        if ($h > 0 || $znak > 0) $S['jednostki'][$ji]['nastawy']['prom_na'] = $znak;
        $h = 0.0;
        if ($znak > 0) $S['zdarzenia'][] = ['tik' => $tik, 'rodzaj' => 'promien', 'opis' => "{$j['nazwa']}: promień ściągający chwyta "
            . ($tab === 'klucze' ? 'klucz ' . $S['klucze'][$cel]['nr'] : $S['jednostki'][$cel]['nazwa']), 'wartosc' => null];
    }
    $granica = 0.0;
    if ($cel !== null) {
        $granica = min(1.0, $ile / 2 * (0.5 + $n('prom_moc')) * min(1.0, bitwa_zas($j, 'podst')) * (bitwa_wzm($S, $j, 'promien') ? 1.25 : 1.0)
            * bitwa_sprawnosc_sekcji($j, 'hangar', 0.3) * $rozmiar);
    }
    $h = $h < $granica ? min($granica, $h + 0.1) : max($granica, $h - 0.1);
    if ($h !== $n('prom_uchwyt')) $S['jednostki'][$ji]['nastawy']['prom_uchwyt'] = $h;
    if ($cel !== null && $n('prom_ciag') >= 0.5) {
        $d = bitwa_odleglosc($j, $S[$tab][$cel]);
        if ($d > 1.5) {
            $r = ($tab === 'klucze' ? 0.05 : 0.02) * $h / $d;
            $S[$tab][$cel]['x'] += ($j['x'] - $S[$tab][$cel]['x']) * $r;
            $S[$tab][$cel]['y'] += ($j['y'] - $S[$tab][$cel]['y']) * $r;
        }
    }
}

// PP5 Średnie działa (jak silnik.py srednie_dziala): ogień do najbliższych kluczy (8) albo do okrętu (20, cel jak baterie);
// Hz 900…2700, tempo z mocy.
function bitwa_srednie_dziala(array &$S, int $tik, int $ji): void
{
    $j = $S['jednostki'][$ji];
    $n = static fn(string $k): float => bitwa_nast($j, $k);
    if ($n('sr_tryb') < 0.25 || bitwa_zas($j, 'bron') <= 0) return;
    $sl = bitwa_slowniki();
    $rozk = bitwa_rozkazy_profile();
    $hz = (float) bitwa_zaokr(900 + 1800 * $n('sr_hz'));
    foreach (BITWA_SREDNIE[$j['profil']] ?? [] as [$nr, $widok, $x, $y, $lukS, $lukP]) {
        if ($n($widok === 'g' ? 'sr_gora' : 'sr_dol') < 0.5) continue;
        $tempo = bitwa_zas($j, 'bron') * (0.5 + $n('sr_moc')) * (bitwa_wzm($S, $j, 'srednie') ? 1.5 : 1.0) * ($n('jon_bron_do') > $tik ? 0.5 : 1.0)
            * bitwa_sprawnosc_sekcji($j, $x < 0 ? 'burta_l' : 'burta_p', 0.5);
        if (($tik + $nr) % max(2, bitwa_zaokr(BITWA_STALE['srednie_ladowanie'] / max(0.05, $tempo)))) continue;
        $dzialo = bitwa_punkt_na_kadlubie($j, $x, $y);
        $kan = "sr:{$j['nr']}:$nr";
        if ($n('sr_tryb') >= 0.75) {
            [$ci, $dn] = bitwa_cel_baterii($S, $j, $dzialo, $lukS, $lukP, BITWA_STALE['srednie_zasieg']);
            if ($ci === null) continue;
            $cel = $S['jednostki'][$ci];
            $q = bitwa_namiar_na($j, $cel);
            $th = BITWA_STALE['srednie_theta'] * (1 - 0.35 * $q) * (1 - 0.2 * bitwa_uchwyt_na($j, $cel)) * (bitwa_nast($cel, 'zaklocanie') >= 0.5 ? 1.25 : 1.0);
            $p = bitwa_celnosc($th / 1000, $dn, $sl['profile'][$cel['profil']]['dlugosc_m'] ** 2 * BITWA_STALE['przekroj_okretu']);
            $trafienia = 0;
            for ($i = 0; $i < BITWA_STALE['srednie_lufy']; $i++) if (bitwa_los($S['ziarno'], $tik, 'sr', $kan, $i) < $p) $trafienia++;
            if ($trafienia) {
                bitwa_trafienie($S, $tik, $ci, bitwa_generator_od_strony($cel, $dzialo['x'], $dzialo['y']), $trafienia * $sl['e_zyly'] * $hz, $hz,
                    "{$j['nazwa']} działo $nr", $kan, $dzialo['x'], $dzialo['y'], [$n('nam_sekcja'), $q]);
            }
            continue;
        }
        $ci = $dn = null;
        foreach (bitwa_wrogie_klucze($S, $j['strona']) as $ki) {
            $d = bitwa_odleglosc($dzialo, $S['klucze'][$ki]);
            if ($d > BITWA_STALE['srednie_zasieg_klucz'] || ($dn !== null && $d >= $dn)) continue;
            if (abs(bitwa_norm180(bitwa_norm180(bitwa_namiar($dzialo, $S['klucze'][$ki]) - $j['kurs']) - $lukS)) > $lukP) continue;
            $ci = $ki;
            $dn = $d;
        }
        if ($ci === null) continue;
        $ft = bitwa_figura($S, bitwa_kanal_klucza($S['klucze'][$ci]));
        $p = bitwa_celnosc(BITWA_STALE['srednie_theta'] / 1000 * ($ft && $rozk[$ft]['theta_mn'] !== null ? (float) $rozk[$ft]['theta_mn'] : 1), $dn,
            $sl['maszyny'][$S['klucze'][$ci]['typ']]['przekroj']);
        for ($i = 0; $i < BITWA_STALE['srednie_lufy']; $i++) {
            if ($S['klucze'][$ci]['maszyny'] > 0 && bitwa_los($S['ziarno'], $tik, 'sr', $kan, $i) < $p) bitwa_traf_maszyne($S, $tik, $ci, $hz, $kan, $i, "{$j['nazwa']} działo $nr");
        }
    }
}

// PP3 Rakiety (jak silnik.py rakiety): pusk wypuszcza po jednej z każdej uzbrojonej i załadowanej wyrzutni do okrętu namierzanego
// przez PP6 (namiar ≥ 30%). U celu część strąca obrona punktowa, część chybia (namiar z chwili pusku); głowica uderzeniowa ma
// wysokie Hz, jonowa obciąża osłony.
function bitwa_rakiety(array &$S, int $tik, int $ji): void
{
    $j = $S['jednostki'][$ji];
    $ileW = BITWA_WYRZUTNIE[$j['profil']] ?? 0;
    if (!$ileW) return;
    $n = static function (string $k) use (&$S, $ji): float { return bitwa_nast($S['jednostki'][$ji], $k); };
    $sl = bitwa_slowniki();
    $wr = bitwa_wrogowie($S, $j['strona']);
    if ($n('rak_lot_ile') > 0 && $tik >= $n('rak_lot_do')) {
        $ile = (int) $n('rak_lot_ile');
        $q = $n('rak_lot_q');
        $S['jednostki'][$ji]['nastawy']['rak_lot_ile'] = 0.0;
        $ci = null;
        foreach ($wr as $wi) if ((int) $S['jednostki'][$wi]['nr'] === (int) $n('rak_lot_na')) { $ci = $wi; break; }
        $stracone = $trafione = 0;
        if ($ci !== null) {
            $cel = $S['jednostki'][$ci];
            $strac = min(0.8, 0.012 * count($sl['pd'][$cel['profil']] ?? []) * min(1.0, bitwa_zas($cel, 'bron')));
            $traf = (0.4 + 0.6 * $q) * (bitwa_nast($cel, 'zaklocanie') >= 0.5 ? 0.7 : 1.0);
            for ($i = 0; $i < $ile; $i++) {
                $kan = "rak:{$j['nr']}:$i";
                if (bitwa_los($S['ziarno'], $tik, 'rak_pd', $kan) < $strac) { $stracone++; continue; }
                if (bitwa_los($S['ziarno'], $tik, 'rak', $kan) >= $traf) continue;
                $trafione++;
                $gi = bitwa_generator_od_strony($S['jednostki'][$ci], $j['x'], $j['y']);
                if ($n('rak_lot_glow') >= 0.5) {
                    $c = bitwa_pojemnosc($sl['profile'][$cel['profil']]) * bitwa_mnoznik_oslony($S['jednostki'][$ci], $gi);
                    $g = &$S['jednostki'][$ci]['generatory'][$gi];
                    $g['obciazenie'] += BITWA_STALE['rakiety_jon'];
                    if ($g['obciazenie'] > $c) {
                        $g['rykoszet'] += $g['obciazenie'] - $c;
                        $g['obciazenie'] = $c;
                    }
                    unset($g);
                } else {
                    bitwa_trafienie($S, $tik, $ci, $gi, BITWA_STALE['rakiety_energia'], BITWA_STALE['rakiety_hz'], "{$j['nazwa']} rakieta", $kan, $j['x'], $j['y'], [$n('nam_sekcja'), $q]);
                }
            }
        }
        $S['zdarzenia'][] = ['tik' => $tik, 'rodzaj' => 'rakiety', 'opis' => "{$j['nazwa']}: salwa rakiet — trafione $trafione, strącone $stracone z $ile", 'wartosc' => $trafione];
    }
    if ($n('rak_pusk') < 0.5) return;
    $S['jednostki'][$ji]['nastawy']['rak_pusk'] = 0.0;
    $ci = null;
    foreach ($wr as $wi) if (bitwa_namiar_na($S['jednostki'][$ji], $S['jednostki'][$wi]) >= BITWA_STALE['rakiety_namiar']) { $ci = $wi; break; }
    $gotowe = [];
    for ($i = 1; $i <= $ileW; $i++) if ($n("rak_w$i") >= 0.5 && $n("rak_zapas_$i") >= 1 && $tik >= $n("rak_do_$i")) $gotowe[] = $i;
    $powod = $ci === null ? 'brak namiaru' : (bitwa_odleglosc($j, $S['jednostki'][$ci]) > BITWA_STALE['rakiety_zasieg'] ? 'cel za daleko'
        : ($n('rak_lot_ile') > 0 ? 'poprzednia salwa w locie' : (!$gotowe ? 'żadna wyrzutnia nie jest gotowa' : null)));
    if ($powod !== null) {
        $S['zdarzenia'][] = ['tik' => $tik, 'rodzaj' => 'rakiety_odmowa', 'opis' => "{$j['nazwa']}: rakiety nie wystartowały — $powod", 'wartosc' => null];
        return;
    }
    $cel = $S['jednostki'][$ci];
    $q = bitwa_namiar_na($S['jednostki'][$ji], $cel);
    $ust = [];
    foreach ($gotowe as $i) {
        $ust["rak_zapas_$i"] = $n("rak_zapas_$i") - 1;
        $ust["rak_do_$i"] = (float) ($tik + BITWA_STALE['rakiety_ladowanie']);
    }
    $ust += ['rak_lot_do' => (float) ($tik + max(3, bitwa_zaokr(bitwa_odleglosc($j, $cel) / BITWA_STALE['rakiety_v']))), 'rak_lot_ile' => (float) count($gotowe),
        'rak_lot_na' => (float) $cel['nr'], 'rak_lot_glow' => $n('rak_glow'), 'rak_lot_q' => $q];
    $S['jednostki'][$ji]['nastawy'] = $ust + $S['jednostki'][$ji]['nastawy'];
    $S['zdarzenia'][] = ['tik' => $tik, 'rodzaj' => 'rakiety_start', 'opis' => "{$j['nazwa']}: salwa rakiet w drodze do {$cel['nazwa']} (" . count($gotowe) . ')', 'wartosc' => count($gotowe)];
}

// Obrona punktowa okrętu (jak silnik.py obrona_punktowa): każde działko raz na tik w najbliższy klucz w zasięgu i łuku.
function bitwa_obrona_punktowa(array &$S, int $tik, int $ji): void
{
    $sl = bitwa_slowniki();
    $prof = bitwa_rozkazy_profile();
    $j = $S['jednostki'][$ji];
    if (bitwa_zas($j, 'bron') <= 0) return;   // działka bez mocy milczą
    $dl = $sl['profile'][$j['profil']]['dlugosc_m'] / 1000;
    $s = sin(bitwa_radiany($j['kurs']));
    $c = cos(bitwa_radiany($j['kurs']));
    foreach ($sl['pd'][$j['profil']] ?? [] as [$nr, $x, $y, $lukS, $lukP, $zasieg, $theta, $hz]) {
        $isd = $j['profil'] === 'ISD_I' && $nr >= 101 && $nr <= 160;
        $konsola = $isd ? ($nr <= 130 ? 'lp' : 'pp') . (intdiv(($nr - 101) % 30, 5) + 1) : null;   // pulpit LP1–PP6 działka
        if ($isd && (bitwa_zaokr(bitwa_nast($j, 'pd_wyl_' . $konsola) * 31) >> (($nr - 101) % 5)) & 1) continue;   // działko wyłączone
        $srodek = $isd ? bitwa_nast($j, 'pd_srodek_' . $konsola) : 0.0;
        $g = bitwa_grupa_pd($nr, $x, $y, $isd);
        $kat = 0.5 + bitwa_nast($j, 'pd_kat_' . $g);
        $lukP = $lukP * $kat;
        $theta = $theta * $kat;
        if (bitwa_nast($j, 'sync_tl_iff_' . ($x < 0 ? 'l' : 'p')) >= 0.5) $theta *= 0.8;
        if (bitwa_nast($j, 'sync_ko_iff') >= 0.5) $theta *= 0.9;
        if (bitwa_nast($j, 'sync_radar_ko') >= 0.5) $theta *= 0.9;
        if (bitwa_nast($j, 'sync_radar_iff') >= 0.5) $theta *= 0.95;
        if (bitwa_wzm($S, $j, 'pd_' . $g)) $theta /= 1.5;
        $dzialko = ['x' => $j['x'] + $s * (-$y) * $dl + $c * $x * $dl, 'y' => $j['y'] + $c * (-$y) * $dl - $s * $x * $dl];
        $cel = null;
        $dn = null;
        $wSkupieniu = false;
        foreach (bitwa_wrogie_klucze($S, $j['strona']) as $ti) {
            $d = bitwa_odleglosc($dzialko, $S['klucze'][$ti]);
            if ($d > $zasieg) continue;
            $kier = bitwa_norm180(bitwa_namiar($dzialko, $S['klucze'][$ti]) - $j['kurs']);
            if (abs(bitwa_norm180($kier - $lukS)) > $lukP) continue;
            // centrum skupienia: cel do 30° od niego ma pierwszeństwo przed bliższym
            $sk = $srodek > 0 && abs(bitwa_norm180($kier - ($srodek * 360 - 180))) <= 30;
            if ($cel !== null && ($sk === $wSkupieniu ? $d >= $dn : !$sk)) continue;
            $cel = $ti;
            $dn = $d;
            $wSkupieniu = $sk;
        }
        if ($cel === null) continue;
        if ($srodek > 0) $theta *= $wSkupieniu ? 0.85 : 1.15;
        $ft = bitwa_figura($S, bitwa_kanal_klucza($S['klucze'][$cel]));
        $p = bitwa_celnosc($theta / 1000 * ($ft && $prof[$ft]['theta_mn'] !== null ? (float) $prof[$ft]['theta_mn'] : 1), $dn,
            $sl['maszyny'][$S['klucze'][$cel]['typ']]['przekroj']);
        $kan = "pd:{$j['nr']}:$nr";
        if (isset($S['_ostrzal'])) {   // sam odczyt dla dźwięków: działko strzela w tej sekundzie, bez skutków
            $S['_ostrzal'][] = ['tik' => $tik, 'bron' => 'pd', 'profil' => $j['profil'], 'z' => $j['nr'], 'do' => null, 'burta' => $x < 0 ? 'l' : 'p', 'hz' => (int) $hz, 'lufy' => 1,
                'trafienia' => 0, 'wzm' => bitwa_wzm($S, $j, 'pd_' . $g)];
            continue;
        }
        if (bitwa_los($S['ziarno'], $tik, 'pd', $kan) < $p) bitwa_traf_maszyne($S, $tik, $cel, (float) $hz, $kan, 0, "{$j['nazwa']} PD");
    }
}

// Indeksy jednostek wroga w bitwie (kolejność jak w stanie).
function bitwa_wrogowie(array $S, string $strona): array
{
    $w = [];
    foreach ($S['jednostki'] as $i => $j) if ($j['strona'] !== $strona && $j['stan'] === 'w_bitwie') $w[] = $i;
    return $w;
}

function bitwa_odleglosc(array $a, array $b): float
{
    return hypot($a['x'] - $b['x'], $a['y'] - $b['y']);
}

function bitwa_hz_klucza(array $k): float
{
    return bitwa_slowniki()['maszyny'][$k['typ']]['hz'] * (1 + BITWA_STALE['dryf_k'][$k['ranga']] * $k['moc']);
}

// Najbliższa jednostka z listy indeksów (pierwsza przy remisie — jak min() w Pythonie).
function bitwa_najblizsza(array $S, array $k, array $indeksy): int
{
    $naj = $indeksy[0];
    $dn = bitwa_odleglosc($k, $S['jednostki'][$naj]);
    foreach ($indeksy as $i) {
        $d = bitwa_odleglosc($k, $S['jednostki'][$i]);
        if ($d < $dn) { $naj = $i; $dn = $d; }
    }
    return $naj;
}

// ------------------------------------------------------------------------------------------------------- zasilanie
// Nastawy konsol Osłony i Reaktory i bilans mocy — port 1:1 silnik.py (MECHANIKA 11.4): NASTAWY, zasilanie,
// sektor_trafienia, mnoznik_oslony. Domyślne nastawy nie zmieniają przebiegu bitwy.
// Rufa dzieli się na lewą i prawą — każdą trzyma generator swojej burty (bitwa_generator_od_strony); połówki liczą się do
// poboru i ciepła po pół sektora (bitwa_waga_sektora).
const BITWA_SEKTORY = ['dziob', 'gora_l', 'gora_p', 'dol_l', 'dol_p', 'rufa_l', 'rufa_p', 'hangar'];
const BITWA_GRUPY_PD = ['dziob', 'przod_l', 'przod_p', 'bok_l', 'bok_p', 'dol', 'rufa'];
const BITWA_WZM_BRONI = ['tl_l', 'tl_p', 'ogien_l', 'ogien_p', 'salwa', 'jony', 'srednie', 'pd_dziob', 'pd_przod_l', 'pd_przod_p', 'pd_bok_l', 'pd_bok_p', 'pd_dol', 'pd_rufa'];
const BITWA_WZM_SILNIKOW = ['gl_l', 'gl_p', 'gl_s', 'man_lg', 'man_pg', 'man_ld', 'man_pd', 'man_all', 'skret_l', 'skret_p'];
const BITWA_WZM_SENSOROW = ['radar_tx', 'radar_rx', 'skan_nad', 'skan_rozdz', 'grawitacja', 'blokada', 'tasma_l', 'tasma_p', 'namiar', 'naprawy', 'promien'];
const BITWA_WZMOCNIENIA = ['dziob', 'gora_l', 'gora_p', 'dol_l', 'dol_p', 'rufa_l', 'rufa_p', 'hangar', 'glowny', 'generator', 'uzbr', 'przedni', 'zapas', 'burta_l', 'burta_p',
    'tl_l', 'tl_p', 'ogien_l', 'ogien_p', 'salwa', 'jony', 'srednie', 'pd_dziob', 'pd_przod_l', 'pd_przod_p', 'pd_bok_l', 'pd_bok_p', 'pd_dol', 'pd_rufa',
    'gl_l', 'gl_p', 'gl_s', 'man_lg', 'man_pg', 'man_ld', 'man_pd', 'man_all', 'skret_l', 'skret_p', 'radar_tx', 'radar_rx', 'skan_nad', 'skan_rozdz', 'grawitacja', 'blokada', 'tasma_l', 'tasma_p', 'namiar', 'naprawy', 'promien'];
const BITWA_SYNC_OSLON = ['sync_os_tl_l', 'sync_os_tl_p', 'sync_os_pr_l', 'sync_os_pr_p', 'sync_rufa_sg_l', 'sync_rufa_sg_p', 'sync_rufa_sm_l', 'sync_rufa_sm_p'];
// Kontrola uszkodzeń (LP3): dokąd idą ekipy — sekcje kadłuba, żyły osłon, systemy; grodzie zamyka się na sekcjach
const BITWA_SEKCJE_NAPRAW = ['burta_l', 'burta_p', 'dziob', 'hangar', 'nadbudowka', 'rufa'];
const BITWA_NAPRAWY = ['burta_l', 'burta_p', 'dziob', 'hangar', 'nadbudowka', 'rufa', 'oslony', 'systemy'];
// Stan silnika trzymany w nastawach — nie ustawia go żadna konsola i nie przechodzi z okrętu do bitwy.
const BITWA_NASTAWY_STANU = ['zapor_do_l', 'zapor_do_p', 'blokada_od', 'nam_jakosc', 'nam_na', 'nam_opt', 'jon_silniki_do', 'jon_bron_do',
    'prom_uchwyt', 'prom_na', 'rak_zapas_1', 'rak_zapas_2', 'rak_zapas_3', 'rak_zapas_4', 'rak_zapas_5', 'rak_zapas_6', 'rak_do_1', 'rak_do_2', 'rak_do_3', 'rak_do_4', 'rak_do_5', 'rak_do_6',
    'rak_lot_do', 'rak_lot_ile', 'rak_lot_na', 'rak_lot_glow', 'rak_lot_q'];
const BITWA_NASTAWY = [
    // LP1–PP6: wyłączone działka (maska / 31, bit 0 = pierwsze) i centrum skupienia ognia ((kąt od dziobu + 180) / 360; 0 — brak)
    'pd_wyl_lp1' => 0.0, 'pd_wyl_lp2' => 0.0, 'pd_wyl_lp3' => 0.0, 'pd_wyl_lp4' => 0.0, 'pd_wyl_lp5' => 0.0, 'pd_wyl_lp6' => 0.0, 'pd_wyl_pp1' => 0.0, 'pd_wyl_pp2' => 0.0, 'pd_wyl_pp3' => 0.0, 'pd_wyl_pp4' => 0.0, 'pd_wyl_pp5' => 0.0, 'pd_wyl_pp6' => 0.0,
    'pd_srodek_lp1' => 0.0, 'pd_srodek_lp2' => 0.0, 'pd_srodek_lp3' => 0.0, 'pd_srodek_lp4' => 0.0, 'pd_srodek_lp5' => 0.0, 'pd_srodek_lp6' => 0.0, 'pd_srodek_pp1' => 0.0, 'pd_srodek_pp2' => 0.0, 'pd_srodek_pp3' => 0.0, 'pd_srodek_pp4' => 0.0, 'pd_srodek_pp5' => 0.0, 'pd_srodek_pp6' => 0.0,
    // awaryjny zrzut ciepła (L1 rdzeń, P1–P3 reaktory pomocnicze)
    'zrzut_glowny' => 0.0, 'zrzut_uzbr' => 0.0, 'zrzut_przedni' => 0.0, 'zrzut_zapas' => 0.0,
    'pokr_dziob' => 1.0, 'pokr_gora_l' => 1.0, 'pokr_gora_p' => 1.0, 'pokr_dol_l' => 1.0, 'pokr_dol_p' => 1.0, 'pokr_rufa_l' => 1.0, 'pokr_rufa_p' => 1.0, 'pokr_hangar' => 1.0,
    'sync_os_tl_l' => 0.0, 'sync_os_tl_p' => 0.0, 'sync_os_pr_l' => 0.0, 'sync_os_pr_p' => 0.0,
    'sync_rufa_sg_l' => 0.0, 'sync_rufa_sg_p' => 0.0, 'sync_rufa_sm_l' => 0.0, 'sync_rufa_sm_p' => 0.0,
    'przydz_tl' => 0.5, 'przydz_jon' => 0.5, 'przydz_sil' => 0.5, 'przydz_os' => 1.0, 'przydz_hiper' => 0.0,
    'alarm' => 0.0, 'moc_przedni' => 0.0, 'moc_przedni_1' => 0.0, 'moc_przedni_2' => 0.0, 'zapas_man' => 0.0, 'reak_auto' => 0.0, 'hiper_zgoda' => 0.0, 'hiper_blokada' => 0.0,
    'jon_ogien_l' => 1.0, 'jon_ogien_p' => 1.0, 'jon_cel' => 0.0, 'jon_ciagly' => 0.0, 'jon_sync' => 0.0, 'jon_hz_p' => 0.5, 'moc_zapas' => 0.0, 'czest_gen' => 0.5, 'napiecie_gen' => 0.5, 'gestosc' => 0.5, 'pole_komory' => 0.5, 'wklad_paliwa' => 1.0, 'rozdz_os' => 1.0, 'rozdz_bron' => 1.0, 'rozdz_sil' => 1.0,
    'czest_bazowa' => 0.5, 'rez_salwa' => 0.0, 'rez_awaryjna' => 0.0, 'uzbr_min' => 0.0, 'uzbr_max' => 0.0, 'gen_min' => 0.0, 'gen_max' => 1.0,
    'sync_przedni_pr' => 0.0, 'sync_zapas_sil' => 0.0, 'sync_uzbr_tl_l' => 0.0, 'sync_uzbr_tl_p' => 0.0, 'sync_gen_sil' => 0.0, 'sync_gen_os' => 0.0,
    'sync_uzbr_glowny' => 0.0, 'sync_glowny_pom' => 0.0, 'sync_glowny_gen' => 0.0, 'sync_gen_glowny' => 0.0,
    'przel_sil_zapas' => 0.0, 'przel_podst_przedni' => 0.0,
    'tl_hz_max_l' => 1.0, 'tl_hz_min_l' => 0.0, 'tl_hz_max_p' => 1.0, 'tl_hz_min_p' => 0.0,
    'pd_kat_dziob' => 0.5, 'pd_kat_przod_l' => 0.5, 'pd_kat_przod_p' => 0.5, 'pd_kat_bok_l' => 0.5, 'pd_kat_bok_p' => 0.5, 'pd_kat_dol' => 0.5, 'pd_kat_rufa' => 0.5,
    'sync_tl_iff_l' => 0.0, 'sync_tl_iff_p' => 0.0, 'sync_tl_os_l' => 0.0, 'sync_tl_os_p' => 0.0, 'sync_tl_ko_l' => 0.0, 'sync_tl_ko_p' => 0.0,
    'sync_tl_sens' => 0.0,
    'tempo_l' => 0.5, 'tempo_min_l' => 0.0, 'tempo_max_l' => 1.0, 'tempo_p' => 0.5, 'tempo_min_p' => 0.0, 'tempo_max_p' => 1.0,
    'rozrzut_l' => 0.5, 'rozrzut_p' => 0.5, 'tryb_l' => 0.0, 'tryb_p' => 0.0, 'czas_zapor' => 0.5, 'opoznienie' => 0.0, 'elewacja' => 0.5,
    'jon_moc' => 0.5, 'jon_obezwl' => 0.0, 'sync_ko_iff' => 0.0, 'sync_ko_sens' => 0.0,
    'zapor_do_l' => 0.0, 'zapor_do_p' => 0.0,
    'sil_max_l' => 0.0, 'sil_min_l' => 0.0, 'sil_max_p' => 0.0, 'sil_min_p' => 0.0, 'sil_srodek' => 0.0,
    'man_lg' => 0.5, 'man_pg' => 0.5, 'man_ld' => 0.5, 'man_pd' => 0.5, 'dysza_lg' => 0.5, 'dysza_pg' => 0.5, 'dysza_ld' => 0.5, 'dysza_pd' => 0.5,
    'trym_poch' => 0.5, 'trym_odch' => 0.5, 'sync_man_l' => 0.0, 'sync_man_p' => 0.0, 'sync_gl_l_s' => 0.0, 'sync_gl_p_s' => 0.0,
    'skret_max_l' => 1.0, 'skret_min_l' => 0.0, 'skret_max_p' => 1.0, 'skret_min_p' => 0.0, 'nav_man_l' => 0.5, 'nav_man_p' => 0.5,
    'man_skret_l' => 0.0, 'man_skret_p' => 0.0,
    'katdysz_l' => 0.5, 'katdysz_p' => 0.5, 'przechyl' => 0.5, 'sync_nav_l' => 0.0, 'sync_nav_p' => 0.0,
    'radar_aktywny' => 1.0, 'sens_aktywny' => 1.0, 'zaklocanie' => 0.0, 'radar_moc' => 0.5, 'sens_nad' => 0.5,
    'sync_radar_ko' => 0.0, 'sync_radar_iff' => 0.0, 'sync_sens_nav' => 0.0,
    'radar_zasieg_max' => 1.0, 'radar_zasieg_min' => 0.0, 'radar_rx' => 0.5, 'radar_czul_max' => 1.0, 'radar_czul_min' => 0.5,
    'prog_zblizenia' => 0.3, 'prog_kolizji' => 0.3333, 'radar_tempo' => 0.3333, 'radar_tlumienie' => 0.0, 'radar_zrodlo' => 0.0,
    'sens_pasmo' => 0.5, 'sens_hz_max' => 1.0, 'sens_hz_min' => 0.0, 'sens_integr' => 0.5, 'sens_probki' => 0.5, 'skan_min' => 0.0, 'skan_poziom' => 0.0,
    'tasma_tempo' => 0.5, 'tasma_min' => 0.0, 'tasma_max' => 1.0, 'alarm_mysl' => 0.0, 'zaloga' => 0.0,
    'ile_kluczy' => 0.0, 'ile_min' => 0.0, 'ile_max' => 1.0, 'sklad' => 0.5, 'sync_mysl_sens' => 0.0,
    'pole' => 0.5, 'pole_min' => 0.0, 'pole_max' => 1.0, 'grav_zasil' => 0.5, 'blokada' => 0.0, 'blokada_od' => 0.0,
    'blokada_moc' => 0.5, 'blokada_min' => 0.0, 'blokada_max' => 1.0, 'blokada_rez' => 0.0, 'sync_grav_reak' => 0.0, 'sync_grav_nav' => 0.0,
    // Namierzanie (PP6): śledzenie celu, moc, wyprzedzenie (0,5 — w cel; automat sam), sekcja celu (nr / 10, alfabetycznie; 0 — cały kadłub)
    'nam_tryb' => 0.0, 'nam_moc' => 0.5, 'nam_wyprz' => 0.5, 'nam_auto' => 1.0, 'nam_sekcja' => 0.0, 'sync_nam_sens' => 0.0,
    // stan silnika: jakość namiaru, namierzany okręt, właściwe wyprzedzenie, koniec skutku jonów
    'nam_jakosc' => 0.0, 'nam_na' => 0.0, 'nam_opt' => 0.5, 'jon_silniki_do' => 0.0, 'jon_bron_do' => 0.0,
    // Kontrola uszkodzeń (LP3): podział ekip (wagi), grodzie sekcji
    'nap_burta_l' => 0.0, 'nap_burta_p' => 0.0, 'nap_dziob' => 0.0, 'nap_hangar' => 0.0, 'nap_nadbudowka' => 0.0, 'nap_rufa' => 0.0, 'nap_oslony' => 0.0, 'nap_systemy' => 0.0,
    'grodz_burta_l' => 0.0, 'grodz_burta_p' => 0.0, 'grodz_dziob' => 0.0, 'grodz_hangar' => 0.0, 'grodz_nadbudowka' => 0.0, 'grodz_rufa' => 0.0,
    // Dodatkowe wieże jonowe (P5)
    'jon_dod' => 0.0,
    // Średnie działa (PP5): tryb (0 wstrzymane, 0,5 klucze, 1 okręty), moc, Hz (900…2700), stanowiska górne i dolne
    'sr_tryb' => 0.0, 'sr_moc' => 0.5, 'sr_hz' => 0.5, 'sr_gora' => 1.0, 'sr_dol' => 1.0,
    // Promienie ściągające (PP4): wiązki, moc, cel (0 okręt, 1 klucz), przyciąganie; stan: siła chwytu i chwycony (klucz: nr + 1000)
    'prom_l' => 0.0, 'prom_p' => 0.0, 'prom_moc' => 0.5, 'prom_cel' => 0.0, 'prom_ciag' => 1.0, 'prom_uchwyt' => 0.0, 'prom_na' => 0.0,
    // Rakiety (PP3): uzbrojone wyrzutnie, głowica (0 uderzeniowa, 1 jonowa), pusk; stan: zapas i gotowość wyrzutni, salwa w locie
    'rak_w1' => 1.0, 'rak_w2' => 1.0, 'rak_w3' => 1.0, 'rak_w4' => 1.0, 'rak_w5' => 1.0, 'rak_w6' => 1.0, 'rak_glow' => 0.0, 'rak_pusk' => 0.0,
    'rak_zapas_1' => 4.0, 'rak_zapas_2' => 4.0, 'rak_zapas_3' => 4.0, 'rak_zapas_4' => 4.0, 'rak_zapas_5' => 4.0, 'rak_zapas_6' => 4.0,
    'rak_do_1' => 0.0, 'rak_do_2' => 0.0, 'rak_do_3' => 0.0, 'rak_do_4' => 0.0, 'rak_do_5' => 0.0, 'rak_do_6' => 0.0,
    'rak_lot_do' => 0.0, 'rak_lot_ile' => 0.0, 'rak_lot_na' => 0.0, 'rak_lot_glow' => 0.0, 'rak_lot_q' => 0.0,
];
const BITWA_GRUPY_WYROWNANIA = [
    'baterie' => ['przydz_tl', 'przydz_jon', 'rez_salwa'],
    'reaktory' => ['moc_przedni', 'moc_przedni_1', 'moc_przedni_2', 'moc_zapas', 'uzbr_min', 'uzbr_max', 'gen_min', 'gen_max'],
    'dystrybucja' => ['przydz_tl', 'przydz_jon', 'przydz_sil', 'przydz_os', 'przydz_hiper', 'rez_salwa', 'rez_awaryjna'],
    'oslony' => ['pokr_dziob', 'pokr_gora_l', 'pokr_gora_p', 'pokr_dol_l', 'pokr_dol_p', 'pokr_rufa_l', 'pokr_rufa_p', 'pokr_hangar'],
    'turbolasery' => ['tl_hz_max_l', 'tl_hz_min_l', 'tl_hz_max_p', 'tl_hz_min_p', 'pd_kat_dziob', 'pd_kat_przod_l', 'pd_kat_przod_p', 'pd_kat_bok_l',
        'pd_kat_bok_p', 'pd_kat_dol', 'pd_kat_rufa'],
    'ogien' => ['tempo_l', 'tempo_min_l', 'tempo_max_l', 'tempo_p', 'tempo_min_p', 'tempo_max_p', 'rozrzut_l', 'rozrzut_p', 'opoznienie', 'elewacja'],
    'silniki' => ['sil_max_l', 'sil_min_l', 'sil_max_p', 'sil_min_p', 'sil_srodek', 'man_lg', 'man_pg', 'man_ld', 'man_pd',
        'dysza_lg', 'dysza_pg', 'dysza_ld', 'dysza_pd', 'trym_poch', 'trym_odch'],
    'nawigacja' => ['skret_max_l', 'skret_min_l', 'skret_max_p', 'skret_min_p', 'nav_man_l', 'nav_man_p', 'man_skret_l', 'man_skret_p', 'katdysz_l', 'katdysz_p', 'przechyl'],
    'sensory' => ['sens_pasmo', 'sens_hz_max', 'sens_hz_min', 'sens_integr', 'sens_probki', 'sens_nad', 'skan_min'],
    'grawitacja' => ['pole', 'pole_min', 'pole_max', 'grav_zasil'],
    'namiar' => ['nam_tryb', 'nam_moc', 'nam_wyprz', 'nam_auto', 'nam_sekcja'],
    'naprawy' => ['nap_burta_l', 'nap_burta_p', 'nap_dziob', 'nap_hangar', 'nap_nadbudowka', 'nap_rufa', 'nap_oslony', 'nap_systemy'],
];

// Alarm okrętu (nastawa alarm: 0 — brak, 0,5 — żółty, 1 — czerwony) ustawia reaktory pomocnicze P1–P3 i gotowość
// myśliwców: bez alarmu stoją, żółty — połowa mocy, czerwony — pełna. Potem każdą nastawę można zmienić na pulpicie.
const BITWA_ALARM_NASTAWY = ['alarm', 'alarm_mysl', 'moc_przedni', 'moc_przedni_1', 'moc_przedni_2', 'moc_zapas', 'uzbr_max'];

function bitwa_alarm_poziom(float $v): float
{
    return $v >= 0.75 ? 1.0 : ($v >= 0.25 ? 0.5 : 0.0);
}

function bitwa_alarm_nastawy(float $v): array
{
    return array_fill_keys(BITWA_ALARM_NASTAWY, bitwa_alarm_poziom($v));
}

function bitwa_alarm_ai(): array
{
    return array_diff_key(bitwa_alarm_nastawy(1.0), ['alarm_mysl' => 0]);
}

// Wartość po „wyrównaj”: reaktory pomocnicze wracają do poziomu alarmu, reszta — do wartości domyślnej.
function bitwa_wyrownana(array $nastawy, string $k): float
{
    return in_array($k, BITWA_ALARM_NASTAWY, true) ? (float) ($nastawy['alarm'] ?? 0.0) : BITWA_NASTAWY[$k];
}

// Odstęp startów z taśmociągu (jak silnik.py interwal_tasmy).
function bitwa_interwal_tasmy(array $S, array $k): int
{
    $j = null;
    foreach ($S['jednostki'] as $x) if ($x['nr'] === $k['macierzysta']) { $j = $x; break; }
    if ($j === null) return (int) BITWA_STALE['tasma_s'];
    $mult = 0.5 + min(max(bitwa_nast($j, 'tasma_tempo'), bitwa_nast($j, 'tasma_min')), bitwa_nast($j, 'tasma_max'));
    if (bitwa_wzm($S, $j, $k['nr'] <= 15 ? 'tasma_l' : 'tasma_p')) $mult *= 2.0;
    if (bitwa_nast($j, 'zaloga') >= 0.5) $mult *= 1.25;
    $a = bitwa_nast($j, 'alarm_mysl');
    if ($a >= 0.75) $mult *= 1.5;
    elseif ($a >= 0.25) $mult *= 1.25;
    $mult *= bitwa_sprawnosc_sekcji($j, 'hangar', 0.3) * (bitwa_nast($j, 'grodz_hangar') >= 0.5 ? 0.5 : 1.0);   // uszkodzony hangar, zamknięta gródź
    return max(5, bitwa_zaokr(BITWA_STALE['tasma_s'] / $mult));
}

function bitwa_stan_blokady(array $S, array $j): string
{
    if (bitwa_nast($j, 'blokada') < 0.5) return 'zwolniona';
    $moc = min(max(bitwa_nast($j, 'blokada_moc'), bitwa_nast($j, 'blokada_min')), bitwa_nast($j, 'blokada_max'));
    if (bitwa_wzm($S, $j, 'blokada') || $S['tik'] - bitwa_nast($j, 'blokada_od') >= 10 / (0.5 + $moc)) return 'utrzymana';
    return 'stabilizowanie';
}

function bitwa_mnoznik_platformy(array $S, array $j): float
{
    $f = 1 + 0.2 * abs(min(max(bitwa_nast($j, 'pole'), bitwa_nast($j, 'pole_min')), bitwa_nast($j, 'pole_max')) - 0.5);
    if (bitwa_stan_blokady($S, $j) === 'utrzymana') $f *= bitwa_wzm($S, $j, 'blokada') ? 0.85 : 0.9;
    if (bitwa_nast($j, 'grav_zasil') < 0.3 && bitwa_nast($j, 'sync_grav_reak') < 0.5) $f *= 1.1;
    if (bitwa_wzm($S, $j, 'grawitacja')) $f *= 0.95;
    return $f;
}

// Mnożnik prędkości kątowej skrętu w stronę $b (jak silnik.py mnoznik_skretu).
// $zakres: kurs zadany (komputer steru) w zakresie suwaków skret_min/max; silniki manewrowe z suwaków skrętu
// (man_skret_*) — bez zakresu, żeby ukryta nastawa nie mogła ich wyłączyć.
function bitwa_mnoznik_skretu(array $S, array $j, string $b, bool $zakres = true): float
{
    $n = static fn(string $k): float => bitwa_nast($j, $k);
    $f = (0.5 + ($n('man_' . $b . 'g') + $n('man_' . $b . 'd')) / 2) * (0.5 + $n('nav_man_' . $b));
    if ($zakres) $f = min(max($f, $n('skret_min_' . $b)), $n('skret_max_' . $b));
    if (bitwa_wzm($S, $j, 'skret_' . $b)) $f *= 1.5;
    if (bitwa_wzm($S, $j, 'man_' . $b . 'g')) $f *= 1.25;
    if (bitwa_wzm($S, $j, 'man_' . $b . 'd')) $f *= 1.25;
    if (bitwa_wzm($S, $j, 'man_all')) $f *= 1.3;
    if ($n('sync_man_' . $b) >= 0.5) $f *= 1.1;
    // manewrowe potrzebują mocy silników (L1, P3); P3 „zasil manewrowe” — pełna moc z reaktora awaryjnego i +10%
    $f *= $n('zapas_man') >= 0.5 && $n('moc_zapas') > 0 ? 1.1 : min(1.0, bitwa_zas($j, 'sil'));
    if ($n('sync_nav_' . $b) >= 0.5) $f *= 1.1;
    if ($n('sync_sens_nav') >= 0.5) $f *= 1.05;   // L4: nawigacja z sensorami i z kompensatorami grawitacji
    if ($n('sync_grav_nav') >= 0.5) $f *= 1.05;
    $pr = $n('przechyl');
    if ($pr < 0.25) $f *= $b === 'l' ? 1.15 : 0.9;
    elseif ($pr > 0.75) $f *= $b === 'p' ? 1.15 : 0.9;
    return $f;
}

function bitwa_grupa_pd(int $nr, float $x, float $y, bool $isd = false): string
{
    $b = $x < 0 ? 'l' : 'p';
    // ISD: grupy jak pulpity — LP/PP 1–2 przód burty, 3–4 bok, 5–6 rufa (po 10 działek)
    if ($isd) return ['przod_' . $b, 'bok_' . $b, 'rufa'][intdiv(($nr - 101) % 30, 10)];
    if ($y < -0.38) return 'dziob';
    if ($y < -0.1) return 'przod_' . $b;
    if ($y < 0.25) return $nr % 2 === 0 ? 'dol' : 'bok_' . $b;
    return 'rufa';
}

function bitwa_tempo_ognia(array $j, string $b): float
{
    return 0.5 + min(max(bitwa_nast($j, 'tempo_' . $b), bitwa_nast($j, 'tempo_min_' . $b)), bitwa_nast($j, 'tempo_max_' . $b));
}

function bitwa_stopien_baterii(int $n, float $frac): int
{
    return bitwa_stopien_w_gore($n, max(1.0, $frac * $n)) ?? $n;
}

function bitwa_nast(array $j, string $k): float
{
    return (float) ($j['nastawy'][$k] ?? BITWA_NASTAWY[$k]);
}

function bitwa_wzm(array $S, array $j, string $cel): float
{
    return isset($S['_dziala']["{$j['nr']}:wzm_$cel"]) ? 1.0 : 0.0;
}

function bitwa_zas(array $j, string $k): float
{
    return (float) ($j['zasil'][$k] ?? 1.0);
}

// Skutek uszkodzeń sekcji kadłuba (jak silnik.py sprawnosc_sekcji): do 50% integralności pełna sprawność, niżej maleje do $min przy 0%.
function bitwa_sprawnosc_sekcji(array $j, string $sek, float $min): float
{
    $v = (float) ($j['sekcje'][$sek] ?? 100.0);
    return $v >= 50 ? 1.0 : $min + (1 - $min) * $v / 50;
}

// PP6 Namierzanie (jak silnik.py namierzanie): jakość namiaru (0…1) na wskazany okręt (bez wskazania — najbliższy) rośnie
// w zasięgu sensorów; poza nim, po zmianie celu i bez śledzenia ginie. Granica: 0,7 z automatem, ręcznie 1 − 2 × błąd
// wyprzedzenia; zakłócanie celu × 0,6.
function bitwa_namierzanie(array &$S, int $tik, int $ji): void
{
    $j = $S['jednostki'][$ji];
    $n = static fn(string $k): float => bitwa_nast($j, $k);
    if ($n('nam_tryb') < 0.5) {
        if ($n('nam_jakosc') > 0) $S['jednostki'][$ji]['nastawy']['nam_jakosc'] = 0.0;
        return;
    }
    $wr = bitwa_wrogowie($S, $j['strona']);
    $ci = null;
    foreach ($wr as $wi) if (($j['cel_ognia'] ?? null) !== null && $S['jednostki'][$wi]['nr'] === $j['cel_ognia']) { $ci = $wi; break; }
    if ($ci === null && $wr) $ci = bitwa_najblizsza($S, $j, $wr);
    $q = $n('nam_jakosc');
    $nr = $ci !== null ? (float) $S['jednostki'][$ci]['nr'] : 0.0;
    if ($nr !== $n('nam_na')) {
        $q = 0.0;
        $S['jednostki'][$ji]['nastawy']['nam_na'] = $nr;
    }
    $granica = 0.0;
    $cel = $ci !== null ? $S['jednostki'][$ci] : null;
    if ($cel && bitwa_odleglosc($j, $cel) <= ($n('sens_aktywny') >= 0.5 ? BITWA_STALE['zasieg_sensorow_km'] : 60.0)) {
        // wyprzedzenie: prędkość celu względem okrętu w poprzek linii strzału (w prawo +), pełna skala = 0,5 km/s
        $lin = bitwa_radiany(bitwa_namiar($j, $cel));
        $vx = $cel['v'] * sin(bitwa_radiany($cel['kurs'])) - $j['v'] * sin(bitwa_radiany($j['kurs']));
        $vy = $cel['v'] * cos(bitwa_radiany($cel['kurs'])) - $j['v'] * cos(bitwa_radiany($j['kurs']));
        $opt = min(1.0, max(0.0, 0.5 + ($vx * cos($lin) - $vy * sin($lin))));
        $S['jednostki'][$ji]['nastawy']['nam_opt'] = $opt;
        $granica = $n('nam_auto') >= 0.5 ? 0.7 : max(0.0, 1 - 2 * abs($n('nam_wyprz') - $opt));
        if (bitwa_nast($cel, 'zaklocanie') >= 0.5) $granica *= 0.6;
    }
    $przyrost = (0.02 + 0.04 * $n('nam_moc')) * min(1.0, bitwa_zas($j, 'podst')) * (bitwa_wzm($S, $j, 'namiar') ? 1.5 : 1.0)
        * ($n('sync_nam_sens') >= 0.5 && $n('sens_aktywny') >= 0.5 ? 1.5 : 1.0) * bitwa_sprawnosc_sekcji($j, 'dziob', 0.4);
    $S['jednostki'][$ji]['nastawy']['nam_jakosc'] = $q < $granica ? min($granica, $q + $przyrost) : max($granica, $q - 0.05);
}

// Jakość namiaru okrętu $j na okręt $cel (0, gdy namierza inny albo żaden).
function bitwa_namiar_na(array $j, array $cel): float
{
    return bitwa_nast($j, 'nam_tryb') >= 0.5 && (int) bitwa_nast($j, 'nam_na') === (int) $cel['nr'] ? bitwa_nast($j, 'nam_jakosc') : 0.0;
}

// LP3 Kontrola uszkodzeń (jak silnik.py naprawy): ekipy dzielą się wagami nap_*. Sekcja kadłuba +0,05%/s przy wszystkich
// ekipach (do 90% — prowizorka), za zamkniętą grodzią o połowę wolniej; żyły osłon 1/s; systemy: krótszy skutek jonów i chłodzenie rdzenia.
function bitwa_naprawy(array &$S, int $tik, int $ji): void
{
    $j = $S['jednostki'][$ji];
    $wagi = [];
    foreach (BITWA_NAPRAWY as $k) $wagi[$k] = bitwa_nast($j, 'nap_' . $k);
    $suma = array_sum($wagi);
    if ($suma <= 0) return;
    $moc = min(1.0, bitwa_zas($j, 'podst')) * (bitwa_nast($j, 'zaloga') >= 0.5 ? 1.25 : 1.0) * (bitwa_wzm($S, $j, 'naprawy') ? 1.5 : 1.0) / max(1.0, $suma);
    foreach (BITWA_SEKCJE_NAPRAW as $s) {
        if ($wagi[$s] <= 0 || !isset($j['sekcje'][$s]) || $j['sekcje'][$s] >= 90) continue;
        $v = min(90.0, $j['sekcje'][$s] + 0.05 * $wagi[$s] * $moc * (bitwa_nast($j, 'grodz_' . $s) >= 0.5 ? 0.5 : 1.0));
        $S['jednostki'][$ji]['sekcje'][$s] = $v;
        if ($v >= 90) $S['zdarzenia'][] = ['tik' => $tik, 'rodzaj' => 'naprawa', 'opis' => "{$j['nazwa']}: sekcja " . (BITWA_NAZWY_SEKCJI[$s] ?? $s) . ' załatana', 'wartosc' => $v];
    }
    $u = $wagi['oslony'] * $moc;
    if ($u > 0 && $tik % max(1, bitwa_zaokr(1 / $u)) === 0) {
        $naj = null;
        $ile = 0;
        foreach ($j['generatory'] as $gi => $g) {
            $m = bitwa_martwe($g['zyly']);
            if ($m > $ile) { $naj = $gi; $ile = $m; }
        }
        if ($naj !== null) bitwa_zyla_ozyw_pierwsza($S['jednostki'][$ji]['generatory'][$naj]['zyly']);
    }
    $u = $wagi['systemy'] * $moc;
    if ($u > 0) {
        foreach (['jon_silniki_do', 'jon_bron_do'] as $k) if (bitwa_nast($j, $k) > $tik) $S['jednostki'][$ji]['nastawy'][$k] = bitwa_nast($j, $k) - 2 * $u;
        $S['jednostki'][$ji]['cieplo'] = max(0.0, $j['cieplo'] - 0.3 * $u);
    }
}

// Naprawia pierwszą martwą żyłę (najmniejszy numer).
function bitwa_zyla_ozyw_pierwsza(array &$z): void
{
    $i = strspn($z['martwe'], "\0");
    if ($i >= strlen($z['martwe'])) return;
    $b = ord($z['martwe'][$i]);
    $z['martwe'][$i] = chr($b & ($b - 1));
}
const BITWA_NAZWY_SEKCJI = ['burta_l' => 'lewa burta', 'burta_p' => 'prawa burta', 'dziob' => 'dziób', 'hangar' => 'hangar', 'nadbudowka' => 'nadbudówka', 'rufa' => 'rufa'];

function bitwa_koszt_sensorow_silnik(int $km): float
{
    return floor(0.245 * ($km / 1000) ** 1.618 * 100 + 0.5) / 100;
}

function bitwa_zasilanie(array &$S, int $tik, int $ji): void
{
    foreach (['l', 'p'] as $b) {
        $jj = $S['jednostki'][$ji];
        if (bitwa_nast($jj, 'tryb_' . $b) >= 0.75 && $tik >= bitwa_nast($jj, 'zapor_do_' . $b)) {
            $S['jednostki'][$ji]['nastawy']['tryb_' . $b] = 0.0;
            $S['zdarzenia'][] = ['tik' => $tik, 'rodzaj' => 'zaporowy', 'opis' => "{$jj['nazwa']}: koniec ognia zaporowego (" . ($b === 'l' ? 'lewa' : 'prawa') . ' bateria)', 'wartosc' => null];
        }
    }
    $j = $S['jednostki'][$ji];
    $p = bitwa_slowniki()['profile'][$j['profil']];
    // L1 strojenie AUTO (reak_auto): co 10 s Hz bazowe rdzenia idzie za zapotrzebowaniem z poprzedniego tiku (+10%,
    // najbliższy stopień natywny ≥ 100 Hz) — jak pulpit (hzDoZapotrzebowania), także gdy nikt nie patrzy na L1.
    if (bitwa_nast($j, 'reak_auto') >= 0.5 && $tik % 10 === 0 && !empty($j['zasil']['zrodla']) && function_exists('bitwa_stopnie')) {
        $potrzeba = 3600 * ($j['zasil']['zapotrzebowanie'] / $j['zasil']['zrodla']) * 1.1;
        $stopnie = array_values(array_filter(bitwa_stopnie((int) ($p['zyly'] ?? 3600)), static fn($x) => $x >= 100));
        $wybor = end($stopnie);
        foreach ($stopnie as $x) if ($x >= $potrzeba) { $wybor = $x; break; }
        $S['jednostki'][$ji]['nastawy']['czest_bazowa'] = $wybor / 3600;
        $j = $S['jednostki'][$ji];
    }
    $n = static fn(string $k): float => bitwa_nast($j, $k);
    $w = static fn(string $c): float => bitwa_wzm($S, $j, $c);
    $spraw = 1 - 0.2 * (abs($n('czest_gen') - 0.5) + abs($n('napiecie_gen') - 0.5)) + 0.03 * $n('sync_glowny_gen') + 0.03 * $n('sync_gen_glowny');
    // wkład paliwa: jaka część mocy rdzenia (100 = moc_reaktora_w z SQL) jest włączona i idzie do rozdziału
    $glowny = 100 * $n('wklad_paliwa') * (0.8 + 0.4 * $n('gestosc')) * (1 + 0.15 * $w('glowny')) * (1 + 0.1 * $w('generator')) * $spraw * ($j['dlawienie'] ? 0.7 : 1.0);
    $uzbr = 15 * (1 + 0.3 * $w('uzbr'));
    $przedni = 20 * $n('moc_przedni') * (1 + 0.3 * $w('przedni'));
    $zapas = 20 * $n('moc_zapas') * (1 + 0.3 * $w('zapas'));
    // Awaryjny zrzut ciepła: rdzeń na pół mocy (4°/s), reaktor pomocniczy bez mocy (po 1,5°/s) — aż rdzeń ostygnie do 20°.
    $zrzut = 0.0;
    if ($n('zrzut_glowny') >= 0.5) { $glowny *= 0.5; $zrzut += 4; }
    if ($n('zrzut_uzbr') >= 0.5) { $uzbr = 0.0; $zrzut += 1.5; }
    if ($n('zrzut_przedni') >= 0.5) { $przedni = 0.0; $zrzut += 1.5; }
    if ($n('zrzut_zapas') >= 0.5) { $zapas = 0.0; $zrzut += 1.5; }
    $os = 0.0;
    foreach ($j['generatory'] as $g) $os += $g['hz_osiagane'] * bitwa_moc_zyly($p);
    $os = $j['generatory'] ? 100 * $os / $p['moc_reaktora_w'] : 0.0;
    $osGen = $os;
    foreach (BITWA_SEKTORY as $s) $os += bitwa_waga_sektora($s) * (4 * $w($s) + 2 * $n('pokr_' . $s));
    foreach (BITWA_SYNC_OSLON as $k) $os += $n($k);
    // Suwaki P1 (turbolasery) i P3 (silniki) tylko dopalają ponad normę: mocy danej przez L1 nie odcinają
    $przTl = max(0.5, $n('przydz_tl'));
    $przSil = max(0.5, $n('przydz_sil'));
    $tl = 20 * $przTl * ((bitwa_tempo_ognia($j, 'l') + bitwa_tempo_ognia($j, 'p')) / 2) + 5 * ($w('burta_l') + $w('burta_p'));
    foreach (BITWA_WZM_BRONI as $cw) $tl += 4 * $w($cw);
    $tl += 2 * ($n('sync_tl_os_l') + $n('sync_tl_os_p'));
    $jon = 10 * $n('przydz_jon') * (0.5 + $n('jon_moc'));
    if ($n('jon_dod') >= 0.5) $jon += 5;
    if ($n('sr_tryb') >= 0.25) $tl += 9 * (0.5 + $n('sr_moc'));   // PP5 średnie działa
    $sil = 15 * $przSil;
    foreach (BITWA_WZM_SILNIKOW as $cw) $sil += 3 * $w($cw);
    $podst = bitwa_koszt_sensorow_silnik((int) ($j['zasieg_sensorow'] ?? 1000)) + 10 * $n('przydz_hiper') + 3 * $n('sync_przedni_pr') + 4 * $n('pole_komory');
    $podst += 4 * ($n('radar_moc') - 0.5) + 4 * ($n('sens_nad') - 0.5) - 2 * (1 - $n('radar_aktywny')) - 2 * (1 - $n('sens_aktywny')) + 6 * $n('zaklocanie');
    foreach (BITWA_WZM_SENSOROW as $cw) $podst += 2 * $w($cw);
    $ekipy = 0.0;
    foreach (BITWA_NAPRAWY as $k) $ekipy += $n('nap_' . $k);
    $podst += 4 * $n('nam_tryb') * $n('nam_moc') + 3 * min(1.0, $ekipy);   // namierzanie i ekipy napraw
    $podst += 3 * ($n('prom_l') + $n('prom_p')) * (0.5 + $n('prom_moc'));   // PP4 promienie ściągające
    $mocBl = min(max($n('blokada_moc'), $n('blokada_min')), $n('blokada_max'));
    $podst += 10 * $mocBl * $n('blokada') + 4 * ($n('pole') - 0.5) + 4 * ($n('grav_zasil') - 0.5) * ($n('sync_grav_reak') >= 0.5 ? 0.5 : 1.0) + 10 * $n('blokada_rez');
    $podst = max(0.0, $podst);
    // przełączenie na reaktor, który stoi, nie działa — odbiorca zostaje na mocy z L1
    $przelSil = $n('przel_sil_zapas') >= 0.5 && $zapas > 0;
    $przelPodst = $n('przel_podst_przedni') >= 0.5 && $przedni > 0;
    $bron = $tl + $jon;
    $zUzbr = max(min($bron, $uzbr * $n('uzbr_max')), $uzbr * $n('uzbr_min'));
    $zUzbrBron = min($zUzbr, $bron);
    $c = $j['generatory'] ? bitwa_pojemnosc($p) : 0.0;
    $alarm = false;
    foreach ($j['generatory'] as $g) if ($g['obciazenie'] > 0.9 * $c) $alarm = true;
    // Rozdział mocy rdzenia (L1): 10% zawsze dla systemów podstawowych, 90% dzielą suwaki osłon, broni i silników —
    // każdy na maksa daje 30%, sam jeden (reszta na 0) 90%; suma nastaw ponad 1 dzieli 90% proporcjonalnie. Jak silnik.py.
    $rdzen = max(0.0, $glowny * $n('gen_max') - ($alarm ? 0.0 : 20 * $n('rez_awaryjna')));
    $fr = ['os' => $n('rozdz_os'), 'bron' => $n('rozdz_bron'), 'sil' => $n('rozdz_sil')];
    $sumaFr = max(1.0, $fr['os'] + $fr['bron'] + $fr['sil']);
    $budz = [];
    foreach ($fr as $k => $v) $budz[$k] = 0.9 * $rdzen * $v / $sumaFr;
    $budz['podst'] = 0.1 * $rdzen;
    // P2 — reaktor osłon dokłada się do mocy z L1; suwak przydz_os (P2) mówi, ile jego mocy idzie na osłony — mocy z L1 nie odcina
    if (!$przelPodst) $budz['os'] += $przedni * $n('przydz_os');
    if (!$przelSil) $budz['sil'] += $zapas * ($n('sync_zapas_sil') >= 0.5 ? 1.0 : 0.5);   // P3 — reaktor awaryjny silników
    if ($n('sync_uzbr_glowny') >= 0.5) $budz['podst'] += $zUzbr - $zUzbrBron;
    $pula = $budz['os'] + $budz['bron'] + $budz['sil'] + $budz['podst'];
    // osłony biorą cały swój przydział (1 J osłony zatrzymuje 1 J bolta, ile — decyduje filtr Hz); pozostali tyle, ile potrzebują
    $pop = ['os' => $os > 0 ? $budz['os'] : 0.0, 'bron' => $bron - $zUzbrBron,
        'sil' => $przelSil ? 0.0 : $sil, 'podst' => $przelPodst ? 0.0 : $podst];
    $dost = [];
    foreach ($pop as $k => $v) $dost[$k] = min($v, $budz[$k]);
    $reszta = 0.0;
    foreach ($budz as $k => $v) $reszta += $v - $dost[$k];
    // niewykorzystany przydział: najpierw silniki zsynchronizowane z generatorem, rezerwa na salwę, potem osłony z synchronizacją
    if ($n('sync_gen_sil') >= 0.5) {
        $d = min($pop['sil'] - $dost['sil'], $reszta);
        $dost['sil'] += $d;
        $reszta -= $d;
    }
    $d = min($pop['bron'] - $dost['bron'], 10 * $n('rez_salwa'), $reszta);
    $dost['bron'] += $d;
    $reszta -= $d;
    if ($n('sync_gen_os') >= 0.5 && $pop['os'] > 0) {
        $dost['os'] += $reszta;
        $reszta = 0.0;
    }
    $frac = static fn(string $k): float => $pop[$k] > 0 ? $dost[$k] / $pop[$k] : 1.0;
    // mnożnik osłony: moc dostarczona na generator wobec poboru generatora przy pełnych żyłach (pojemność C ∝ dżulom osłony)
    $nZyl = 0;
    foreach ($j['generatory'] as $g) $nZyl += $g['zyly']['n'];
    $nom = $j['generatory'] ? 100 * $nZyl * bitwa_moc_zyly($p) / $p['moc_reaktora_w'] : 0.0;
    $fOs = $nom > 0 ? $dost['os'] / $nom : 0.0;
    // zasilanie generatorów osłon: ile z Hz, na które są ustawione, utrzymuje dostarczona moc (przy dużym poborze wystarcza
    // 25% rdzenia); 0 — osłony zgaszone
    $osHz = $dost['os'] <= 1e-9 ? 0.0 : ($osGen > 0 ? min(1.0, $dost['os'] / min($osGen, 25.0)) : 1.0);
    $fBron = $bron > 0 ? ($zUzbrBron + $dost['bron']) / $bron : 1.0;
    $fSil = $przelSil ? ($sil > 0 ? min(1.0, $zapas / $sil) : 1.0) : $frac('sil');
    $fPodst = $przelPodst ? ($podst > 0 ? min(1.0, $przedni / $podst) : 1.0) : $frac('podst');
    $zas = ['os' => $fOs, 'os_hz' => $osHz, 'bron' => $fBron, 'sil' => $fSil, 'podst' => $fPodst, 'jon' => 10 * $n('przydz_jon') / 5 * $fBron,
        'v' => min(1.2, 15 * $przSil / 7.5 * $fSil),
        'zrodla' => $pula, 'zapotrzebowanie' => $pop['os'] + $pop['bron'] + $pop['sil'] + $pop['podst'],
        'uzyte' => $dost['os'] + $dost['bron'] + $dost['sil'] + $dost['podst'],
        'pobor_os' => $dost['os'], 'pobor_bron' => $dost['bron'] + $zUzbrBron, 'pobor_sil' => $dost['sil'], 'pobor_podst' => $dost['podst'],
        'budzet_os' => $budz['os'], 'budzet_bron' => $budz['bron'], 'budzet_sil' => $budz['sil'], 'budzet_podst' => $budz['podst'],
        'moc_W' => $rdzen / 100 * $p['moc_reaktora_w'], 'nom_W' => (float) $p['moc_reaktora_w']];
    $nadb = bitwa_sprawnosc_sekcji($j, 'nadbudowka', 0.6);   // generatory osłon stoją na nadbudówce
    foreach (['l', 'p'] as $b) {
        $zas['tl_' . $b] = 20 * $przTl / 10 * ($n('sync_uzbr_tl_' . $b) >= 0.5 && $zUzbr > 0 ? 1.0 : $fBron) * (1 + 0.1 * $w('burta_' . $b));
        $zas['oslona_' . $b] = $fOs * (1 + 0.08 * ($n('sync_os_tl_' . $b) + $n('sync_os_pr_' . $b))) * (1 + 0.1 * $w('burta_' . $b)) * $nadb;
    }
    $S['jednostki'][$ji]['zasil'] = $zas;
    $wyk = $pula > 0 ? max($n('gen_min'), min(1.0, $zas['uzyte'] / $pula)) : 1.0;
    $przyrost = ($wyk - 0.85) * 2 + 0.5 * $w('glowny') + 0.3 * $w('generator') + 0.2 * ($w('uzbr') + $w('przedni') + $w('zapas'));
    foreach (BITWA_SEKTORY as $s) $przyrost += 0.2 * bitwa_waga_sektora($s) * $w($s);
    foreach (BITWA_WZM_BRONI as $cw) $przyrost += 0.2 * $w($cw);
    foreach (BITWA_WZM_SILNIKOW as $cw) $przyrost += 0.2 * $w($cw);
    foreach (BITWA_WZM_SENSOROW as $cw) $przyrost += 0.2 * $w($cw);
    $przyrost += 0.1 * $n('zaklocanie');
    foreach (['l', 'p'] as $b) if ($n('tryb_' . $b) >= 0.75) $przyrost += 0.3;
    if ($przyrost > 0) $przyrost *= (1.5 - $n('pole_komory')) * ($n('sync_glowny_pom') >= 0.5 ? 0.8 : 1.0);
    // auto-balans Hz: osłony (osiągnięte) i obie baterie na częstotliwości bazowej rdzenia — rdzeń regeneruje się szybciej
    $baza = $n('czest_bazowa');
    $zgodne = (bool) $j['generatory'];
    foreach ($j['generatory'] as $g) if (abs($g['hz_osiagane'] / $g['zyly']['n'] - $baza) >= 1e-3) $zgodne = false;
    if ($zgodne && abs($n('tl_hz_max_l') - $baza) < 1e-3 && abs($n('tl_hz_max_p') - $baza) < 1e-3) $przyrost -= 0.5;
    $cieplo = min(150.0, max(0.0, $j['cieplo'] + $przyrost - $zrzut));
    $S['jednostki'][$ji]['cieplo'] = $cieplo;
    if ($zrzut > 0 && $cieplo <= 20) {
        foreach (['zrzut_glowny', 'zrzut_uzbr', 'zrzut_przedni', 'zrzut_zapas'] as $k) $S['jednostki'][$ji]['nastawy'][$k] = 0.0;
        $S['zdarzenia'][] = ['tik' => $tik, 'rodzaj' => 'zrzut', 'opis' => "{$j['nazwa']}: koniec awaryjnego zrzutu ciepła — reaktory wracają do mocy", 'wartosc' => round($cieplo, 1)];
    }
    if (!$j['dlawienie'] && $cieplo >= 100) {
        $S['jednostki'][$ji]['dlawienie'] = true;
        $S['zdarzenia'][] = ['tik' => $tik, 'rodzaj' => 'dlawienie', 'opis' => "{$j['nazwa']}: przegrzany rdzeń — dławienie reaktora", 'wartosc' => round($cieplo, 1)];
    } elseif ($j['dlawienie'] && $cieplo < 60) {
        $S['jednostki'][$ji]['dlawienie'] = false;
        $S['zdarzenia'][] = ['tik' => $tik, 'rodzaj' => 'dlawienie', 'opis' => "{$j['nazwa']}: rdzeń ostygł — koniec dławienia", 'wartosc' => round($cieplo, 1)];
    }
}

// Sektor osłony trafienia z punktu (x, y) i burta: [sektor, 'l'|'p'] (jak silnik.py sektor_trafienia).
function bitwa_sektor_trafienia(array $S, int $tik, array $j, float $x, float $y, string $ziarnoKlucz): array
{
    $kat = bitwa_radiany($j['kurs']);
    $dx = $x - $j['x'];
    $dy = $y - $j['y'];
    $wzdl = $dx * sin($kat) + $dy * cos($kat);
    $wBok = $dx * cos($kat) - $dy * sin($kat);
    $r = $wzdl / (hypot($dx, $dy) ?: 1.0);
    $burta = $wBok >= 0 ? 'p' : 'l';
    if ($r > 0.7) return ['dziob', $burta];
    if ($r < -0.7) return ['rufa_' . $burta, $burta];
    if (bitwa_los($S['ziarno'], $tik, 'pion', $ziarnoKlucz) < 0.5) return ['gora_' . $burta, $burta];
    if (abs($r) < 0.3) return ['hangar', $burta];
    return ['dol_' . $burta, $burta];
}

function bitwa_waga_sektora(string $s): float
{
    return str_starts_with($s, 'rufa') ? 0.5 : 1.0;
}

function bitwa_mnoznik_oslony(array $j, int $gi): float
{
    return bitwa_zas($j, 'oslona_' . ($gi < max(1, intdiv(count($j['generatory']), 2)) ? 'l' : 'p'));
}

function bitwa_generator_od_strony(array $j, float $x, float $y): int
{
    $kat = bitwa_radiany($j['kurs']);
    $dx = $x - $j['x'];
    $dy = $y - $j['y'];
    $wzdl = $dx * sin($kat) + $dy * cos($kat);
    $wBok = $dx * cos($kat) - $dy * sin($kat);
    $g = count($j['generatory']);
    $burta = $wBok >= 0 ? 1 : 0;
    if ($g === 1) return 0;
    if ($g === 2) return $burta;
    $naBurte = intdiv($g, 2);
    $odl = hypot($dx, $dy) ?: 1.0;
    $czesc = min($naBurte - 1, (int) ((1 - ($wzdl / $odl + 1) / 2) * $naBurte));
    return $burta * $naBurte + $czesc;
}

// Hz, na których osłona naprawdę pracuje: Hz żywych żył × zasilanie generatorów (0% z L1 i stojący P2 — 0 Hz, osłony zgaszone).
function bitwa_hz_zasilone(array $j, array $g): int
{
    return $g['hz_osiagane'] ? (int) (bitwa_hz_skuteczne($g['zyly'], $g['hz_osiagane']) * bitwa_zas($j, 'os_hz')) : 0;
}

// Ostrzał z ostatnich sekund dla dźwięków gry: kto strzelał, do kogo i ile luf trafiło. Los silnika zależy tylko od
// ziarna i tiku, więc odtwarzamy go na kopii stanu — każdy gracz dostaje to samo, bez zapisu w bazie.
function bitwa_ostrzal(array $S, int $sekund = 4): array
{
    $S['_ostrzal'] = [];
    $S['_dziala'] = [];
    foreach (array_keys($S['aktywne']) as $i) if ($S['rozkazy'][$i]['stan'] === 'dziala') $S['_dziala'][$S['rozkazy'][$i]['kanal']] = true;
    $walczace = array_keys(array_filter($S['jednostki'], static fn($j) => $j['stan'] === 'w_bitwie'));
    foreach ($walczace as $ji) if (!isset($S['jednostki'][$ji]['zasil'])) bitwa_zasilanie($S, (int) $S['tik'], $ji);
    for ($t = max(0, $S['tik'] - $sekund); $t < $S['tik']; $t++) foreach ($walczace as $ji) {
        bitwa_obrona_punktowa($S, $t, $ji);
        bitwa_ogien_okretu($S, $t, $ji);
    }
    // Wieże tej samej burty strzelające w tej samej sekundzie do tego samego celu — jedna salwa; działka PD burty — jedna seria.
    $razem = [];
    foreach ($S['_ostrzal'] as $o) {
        $k = $o['bron'] === 'pd' ? "{$o['tik']}:{$o['z']}:pd:{$o['burta']}" : "{$o['tik']}:{$o['z']}:{$o['do']}:{$o['burta']}:{$o['hz']}:{$o['bron']}";
        if (!isset($razem[$k])) { $razem[$k] = $o; continue; }
        $razem[$k]['lufy'] += $o['lufy'];
        $razem[$k]['trafienia'] += $o['trafienia'];
        if (!empty($o['wzm'])) $razem[$k]['wzm'] = true;
    }
    return array_values($razem);
}

function bitwa_trafienie(array &$S, int $tik, int $ji, int $gi, float $energia, float $hzL, string $sprawca, string $ziarnoKlucz, float $zx, float $zy, array $celowanie = [0.0, 0.0]): void
{
    [$sektor, $burta] = bitwa_sektor_trafienia($S, $tik, $S['jednostki'][$ji], $zx, $zy, $ziarnoKlucz);
    $wzmSektora = bitwa_wzm($S, $S['jednostki'][$ji], $sektor);
    $j = &$S['jednostki'][$ji];
    $gen = &$j['generatory'][$gi];
    $p = bitwa_slowniki()['profile'][$j['profil']];
    $hzO = bitwa_hz_zasilone($j, $gen);
    [$doKadluba, $doGen] = $hzO ? bitwa_filtr($energia, (float) $hzO, $hzL) : [$energia, 0.0];
    $pokr = bitwa_nast($j, 'pokr_' . $sektor);
    if ($pokr < 1 && $doGen > 0 && bitwa_los($S['ziarno'], $tik, 'granica', $ziarnoKlucz) < 0.2) {
        $przeciek = $doGen * 0.5 * (1 - $pokr);
        $doGen -= $przeciek;
        $doKadluba += $przeciek;
    }
    if ($wzmSektora) $doKadluba *= 0.6;
    if (str_starts_with($sektor, 'rufa')) {
        if (bitwa_nast($j, 'sync_rufa_sg_' . $burta) >= 0.5) $doKadluba *= 0.9;
        if (bitwa_nast($j, 'sync_rufa_sm_' . $burta) >= 0.5) $doKadluba *= 0.9;
    }
    $gen['obciazenie'] += $doGen;
    $c = bitwa_pojemnosc($p) * bitwa_mnoznik_oslony($j, $gi);
    if ($gen['obciazenie'] > $c) {
        $gen['rykoszet'] += $gen['obciazenie'] - $c;
        $gen['obciazenie'] = $c;
    }
    if ($doKadluba > 0) {
        $pz = bitwa_moc_zyly($p) * BITWA_STALE['energia_zabicia_zyly_s'];
        $n = $gen['zyly']['n'];
        $bok = $p['siatka'] ?? (int) sqrt($n);
        $z0 = $S['ziarno'];
        $srodek = (int) (bitwa_los($z0, $tik, 'traf', $ziarnoKlucz) * $n);
        $zabite = (int) ($doKadluba / $pz);
        for ($i = 0; $i < $zabite; $i++) {
            $a = bitwa_los($z0, $tik, 'zyla', $ziarnoKlucz, $i) * 2 * M_PI;
            $r = sqrt(-2 * log(max(1e-12, bitwa_los($z0, $tik, 'r', $ziarnoKlucz, $i)))) * BITWA_STALE['promien_trafienia'] / 2;
            $z = $srodek + bitwa_zaokr($r * sin($a)) * $bok + bitwa_zaokr($r * cos($a));
            if ($z >= 0 && $z < $n) bitwa_zyla_zabij($gen['zyly'], $z);
        }
        $sekcje = array_keys($j['sekcje']);
        $sek = $sekcje[(int) (bitwa_los($z0, $tik, 'sekcja', $ziarnoKlucz) * count($sekcje))];
        // PP6 Namierzanie: salwa z dobrym namiarem siada w wybranej sekcji
        [$nrS, $q] = [bitwa_zaokr($celowanie[0] * 10), $celowanie[1]];
        if ($nrS >= 1 && $nrS <= count($sekcje) && $q > 0 && bitwa_los($z0, $tik, 'namiar', $ziarnoKlucz) < 0.8 * $q) {
            sort($sekcje, SORT_STRING);
            $sek = $sekcje[$nrS - 1];
        }
        $ubytek = 100 * $doKadluba / (BITWA_STALE['kadlub_j'][$j['profil']] * $p['kadlub'][$sek]);
        if (in_array($sek, BITWA_SEKCJE_NAPRAW, true) && bitwa_nast($j, 'grodz_' . $sek) >= 0.5) $ubytek *= 0.7;   // LP3: zamknięta gródź
        $j['sekcje'][$sek] = max(0.0, $j['sekcje'][$sek] - $ubytek);
        $S['zdarzenia'][] = ['tik' => $tik, 'rodzaj' => 'przebicie', 'opis' => "$sprawca przebija osłonę {$j['nazwa']} ({$gen['kod']})",
            'wartosc' => round($doKadluba / $energia, 4)];
        $kadlub = 0.0;
        foreach ($j['sekcje'] as $s => $v) $kadlub += $v * $p['kadlub'][$s];
        if ($kadlub < BITWA_STALE['prog_unieszkodliwienia'] && $j['stan'] === 'w_bitwie') {
            $j['stan'] = 'unieszkodliwiona';
            $S['zdarzenia'][] = ['tik' => $tik, 'rodzaj' => 'unieszkodliwienie', 'opis' => "{$j['strona']}: {$j['nazwa']} unieszkodliwiony", 'wartosc' => round($kadlub, 2)];
        }
    }
    unset($gen, $j);
}

function bitwa_ai_oslony(array &$S, int $tik, int $ji): void
{
    $zasieg = bitwa_nast($S['jednostki'][$ji], 'sens_aktywny') >= 0.5 ? BITWA_STALE['zasieg_sensorow_km'] : 60.0;
    foreach ($S['jednostki'][$ji]['generatory'] as $gi => $gen) {
        if (!$gen['auto']) continue;
        $j = $S['jednostki'][$ji];
        $hz = [];
        foreach ($S['klucze'] as $k) {
            if ($k['strona'] !== $j['strona'] && $k['stan'] === 'w_locie' && bitwa_odleglosc($k, $j) < $zasieg) $hz[] = bitwa_hz_klucza($k);
        }
        foreach (bitwa_wrogowie($S, $j['strona']) as $wi) {
            $w = $S['jednostki'][$wi];
            $tlw = bitwa_slowniki()['tl'][$w['profil']] ?? [];
            if ($tlw && bitwa_odleglosc($w, $j) < $zasieg) $hz[] = max(array_map(static fn($u) => $u[7], $tlw));
        }
        if (!$hz) continue;
        $cel = bitwa_stopien_w_gore($gen['zyly']['n'], max($hz)) ?: $gen['hz_max'];
        $cel = min(max($cel, $gen['hz_min']), $gen['hz_max']);
        $kanal = "{$j['nr']}:{$gen['kod']}";
        $wPrzyg = false;
        foreach ($S['po_kanale'][$kanal] ?? [] as $i) if ($S['rozkazy'][$i]['stan'] === 'przygotowanie') { $wPrzyg = true; break; }
        if ($cel !== $gen['hz_zadane'] && !$wPrzyg) {
            $S['jednostki'][$ji]['generatory'][$gi]['hz_zadane'] = $cel;
            bitwa_przyjmij($S, $kanal, 'przestrojenie_auto', (float) $tik, 'standard', null, ['ai' => true]);
        }
    }
}

function bitwa_dowodca(array $S, string $strona): array
{
    return BITWA_STALE['dowodcy'][$S['dowodcy'][$strona] ?? ''] ?? BITWA_STALE['dowodcy']['calrissian'];
}

function bitwa_w_przygotowaniu(array $S, string $kanal): bool
{
    foreach ($S['po_kanale'][$kanal] ?? [] as $i) if ($S['rozkazy'][$i]['stan'] === 'przygotowanie') return true;
    return false;
}

// SI klucza strony AI (jak silnik.py ai_klucza, MECHANIKA 11): uniki z ogonem wroga, nalot / walka / ochrona według Hz
// osłon okrętu gracza i dowódcy, torpedy w nalocie, uniki i przelot przy okręcie.
function bitwa_ai_klucza(array &$S, int $tik, int $ki): void
{
    $k = $S['klucze'][$ki];
    $kan = bitwa_kanal_klucza($k);
    $kanr = bitwa_kanal_rozkazu($k);
    if (bitwa_w_przygotowaniu($S, $kan) || bitwa_w_przygotowaniu($S, $kanr)) return;
    $cfg = bitwa_dowodca($S, $k['strona']);
    $z0 = $S['ziarno'];
    $fig = bitwa_figura($S, $kan);
    $wk = bitwa_wrogie_klucze($S, $k['strona']);
    foreach ($wk as $ti) {
        $t = $S['klucze'][$ti];
        if (bitwa_odleglosc($k, $t) <= 1.5 && abs(bitwa_norm180(bitwa_namiar($k, $t) - $k['kurs'])) > 135) {
            if (!in_array($fig, BITWA_UNIKI, true) && bitwa_los($z0, $tik, 'ai_ogon', $kan) < 2 * $cfg['unik']) {
                $kod = $k['ranga'] === 'as' ? 'spirala' : (bitwa_los($z0, $tik, 'ai_ogon2', $kan) < 0.35 ? 'split_s'
                    : (bitwa_los($z0, $tik, 'ai_ogon3', $kan) < 0.5 ? 'beczka_l' : 'beczka_p'));
                bitwa_przyjmij($S, $kan, $kod, (float) $tik, $k['ranga'], $ki, ['ai' => true]);
            }
            return;
        }
    }
    $wj = bitwa_wrogowie($S, $k['strona']);
    if (in_array($k['typ'], BITWA_TORPEDY, true) && $wj) {
        $okret = $S['jednostki'][bitwa_najblizsza($S, $k, $wj)];
        $hzO = 0;
        foreach ($okret['generatory'] as $g) $hzO = max($hzO, $g['hz_osiagane']);
        $przebija = bitwa_hz_klucza($k) * BITWA_STALE['torpedy_hz'] > $hzO;
        $mysliwce = bitwa_najblizszy_klucz($S, $wk, $k, 10.0) !== null;
        if ($cfg['nalot'] === 'zawsze') $chce = 'nalot';
        elseif ($cfg['nalot'] === 'hz') $chce = $przebija ? 'nalot' : 'atak';
        else $chce = $przebija && !$mysliwce ? 'nalot' : ($mysliwce ? 'atak' : 'ochrona');
    } else {
        $chce = $cfg['nalot'] !== 'ostroznie' ? 'atak' : 'ochrona';
    }
    if ($chce === 'ochrona' && bitwa_macierzysta($S, $k) === null) $chce = 'atak';
    if ($k['rozkaz'] !== $chce && bitwa_los($z0, $tik, 'ai_rozkaz', $kan) < 0.1) {
        bitwa_przyjmij($S, $kanr, $chce, (float) $tik, $k['ranga'], $ki, ['ai' => true]);
        return;
    }
    $cel = bitwa_cel_klucza($S, $k);
    if ($cel[0] === null || !in_array($cel[3], ['klucz', 'okret'], true)) return;
    $o = bitwa_obiekt($S, $cel);
    $d = bitwa_odleglosc($k, $o);
    if ($cel[3] === 'okret' && in_array($k['typ'], BITWA_TORPEDY, true) && $k['rozkaz'] === 'nalot' && $d <= BITWA_STALE['zasieg_ognia_klucza_km']
        && abs(bitwa_norm180(bitwa_namiar($k, $o) - $k['kurs'])) <= BITWA_STALE['stozek_okret_deg'] && $fig !== 'torpedy'
        && bitwa_los($z0, $tik, 'ai_torp', $kan) < 0.5) {
        bitwa_przyjmij($S, $kan, 'torpedy', (float) $tik, $k['ranga'], $ki, ['ai' => true]);
        return;
    }
    if ($cel[3] === 'okret' && $d < 8 && !in_array($fig, array_merge(BITWA_UNIKI, ['przelot', 'torpedy']), true) && bitwa_los($z0, $tik, 'ai', $kan) < $cfg['unik']) {
        $kod = bitwa_los($z0, $tik, 'ai2', $kan) < 0.5 ? 'beczka_l' : 'zygzak';
        bitwa_przyjmij($S, $kan, $kod, (float) $tik, $k['ranga'], $ki, ['ai' => true]);
    } elseif ($cel[3] === 'okret' && $d < BITWA_STALE['zasieg_ognia_klucza_km'] && !in_array($fig, ['przelot', 'torpedy'], true) && bitwa_los($z0, $tik, 'ai3', $kan) < 0.2) {
        bitwa_przyjmij($S, $kan, 'przelot', (float) $tik, $k['ranga'], $ki, ['ai' => true]);
    }
}

// Parametry ruchu okrętu w prawdziwych jednostkach (km/s, km/s², °/min) — wspólne dla bitwy i gry właściwej.
function bitwa_v_maks_kms(?string $profil): float { return (BITWA_STALE['v_maks_okretu'][(string) $profil] ?? BITWA_V_PRZELOTOWA_KMS / BITWA_SKALA_KM) * BITWA_SKALA_KM; }
function bitwa_przyspieszenie_kms2(?string $profil): float { return (BITWA_STALE['przyspieszenie_okretu'][(string) $profil] ?? 2300 * BITWA_G_KMS2 / BITWA_SKALA_KM) * BITWA_SKALA_KM; }
function bitwa_obrot_deg_min(?string $profil): ?float { return isset(BITWA_STALE['obrot_okretu'][(string) $profil]) ? (float) BITWA_STALE['obrot_okretu'][(string) $profil] : null; }

// Okręt gracza: skręt do kursu zadanego i zmiana prędkości do zadanej (jak silnik.py ster_okretu).
function bitwa_ster_okretu(array &$S, int $ji): void
{
    $j = $S['jednostki'][$ji];
    $n = static fn(string $k): float => bitwa_nast($j, $k);
    $bl = bitwa_stan_blokady($S, $j);
    if ($bl !== 'zwolniona') {
        $S['jednostki'][$ji]['v'] = $bl === 'utrzymana' ? 0.0 : max(0.0, $j['v'] - 0.01);
        if ($n('sync_grav_nav') >= 0.5 && ($j['kurs_cel'] ?? null) !== null) {
            $zw = (BITWA_STALE['obrot_okretu'][$j['profil']] ?? 60) / 60;
            $S['jednostki'][$ji]['kurs'] = bitwa_norm180($j['kurs'] + max(-$zw, min($zw, bitwa_norm180($j['kurs_cel'] - $j['kurs']))));
        }
        return;
    }
    // bez rozkazu sternika okręt sam wykonuje manewr burtowy (kurs; prędkość — gdy nikt nie ruszał przepustnic)
    $auto = ($j['kurs_cel'] ?? null) === null ? bitwa_manewr_burtowy($S, $ji) : null;
    $kursCel = $j['kurs_cel'] ?? ($auto[0] ?? null);
    if ($kursCel !== null) {
        $zwrot0 = (BITWA_STALE['obrot_okretu'][$j['profil']] ?? 60) / 60;
        $d = bitwa_norm180($kursCel - $j['kurs']);
        $zwrot = $zwrot0 * bitwa_mnoznik_skretu($S, $j, $d < 0 ? 'l' : 'p');
        $j['kurs'] = bitwa_norm180($j['kurs'] + max(-$zwrot, min($zwrot, $d)));
    }
    $vMaks = BITWA_STALE['v_maks_okretu'][$j['profil']] ?? 0.3;
    $ciag = ($n('sil_max_l') + $n('sil_max_p') + $n('sil_srodek')) / 3;
    $wzmV = 1 + 0.1 * (bitwa_wzm($S, $j, 'gl_l') + bitwa_wzm($S, $j, 'gl_p') + bitwa_wzm($S, $j, 'gl_s'));
    // Przepustnice silników głównych = ciąg (jak silnik.py): okręt od razu przyspiesza do prędkości z ciągu; bez
    // ustawionych przepustnic (scenariusz) trzyma prędkość startową.
    $nj = $j['nastawy'] ?? [];
    if (isset($nj['sil_max_l']) || isset($nj['sil_max_p']) || isset($nj['sil_srodek'])) {
        $a = (BITWA_STALE['przyspieszenie_okretu'][$j['profil']] ?? 0.005) * $wzmV * (1 + 0.1 * ($n('sync_gl_l_s') + $n('sync_gl_p_s')));
        // sztuczka: oba silniki manewrowe naraz (skręt się znosi) pchają do przodu — do +10% prędkości z ciągu
        $cel = $vMaks * bitwa_zas($j, 'v') * ($n('jon_silniki_do') > $S['tik'] ? 0.5 : 1.0) * bitwa_sprawnosc_sekcji($j, 'rufa', 0.4) * $ciag * $wzmV * (1 - 0.2 * abs($n('trym_poch') - 0.5))
            * (1 + BITWA_MAN_NAPOR * min($n('man_skret_l'), $n('man_skret_p')));
        $j['v'] = $j['v'] + max(-$a, min($a, $cel - $j['v']));
    } elseif ($auto && ($j['v_cel'] ?? null) === null) {
        $a = BITWA_STALE['przyspieszenie_okretu'][$j['profil']] ?? 0.005;
        $j['v'] = $j['v'] + max(-$a, min($a, $auto[1] - $j['v']));
    }
    $roznica = $n('sil_max_l') - $n('sil_max_p');
    if ($roznica != 0 && $j['v'] > 0) {
        $obr = (BITWA_STALE['obrot_okretu'][$j['profil']] ?? 60) / 60;
        $j['kurs'] = bitwa_norm180($j['kurs'] + BITWA_SKRET_ROZNICY * $roznica * $obr * min(1.0, 2 * $j['v'] / $vMaks));
    }
    $man = $n('man_skret_p') * bitwa_mnoznik_skretu($S, $j, 'p', false) - $n('man_skret_l') * bitwa_mnoznik_skretu($S, $j, 'l', false);
    if ($man != 0) $j['kurs'] = bitwa_norm180($j['kurs'] + $man * (BITWA_STALE['obrot_okretu'][$j['profil']] ?? 60) / 60);
    if ($n('trym_odch') != 0.5) $j['kurs'] = bitwa_norm180($j['kurs'] + ($n('trym_odch') - 0.5) * 0.4);
    $vb = 0.02 * (($n('dysza_pg') + $n('dysza_pd') + $n('katdysz_p')) - ($n('dysza_lg') + $n('dysza_ld') + $n('katdysz_l')));
    if ($vb != 0) {
        $j['x'] += $vb * cos(bitwa_radiany($j['kurs']));
        $j['y'] -= $vb * sin(bitwa_radiany($j['kurs']));
    }
    foreach (['kurs', 'v', 'x', 'y'] as $k) $S['jednostki'][$ji][$k] = $j[$k];
}

// Średnia ważona integralność kadłuba (sekcje alfabetycznie — jak silnik.py kadlub).
function bitwa_kadlub(array $j): float
{
    $u = bitwa_slowniki()['profile'][$j['profil']]['kadlub'];
    $w = 0.0;
    $sek = $j['sekcje'];
    ksort($sek, SORT_STRING);
    foreach ($sek as $s => $v) $w += $v * $u[$s];
    return $w;
}

// Domyślny manewr okrętu (jak silnik.py manewr_burtowy) — AI i okręt graczy, póki sternik nie da rozkazu: z daleka
// dojście stycznie (mija wroga w 2 × dystansie walki dowódcy), od 4 × dystansu — trzymanie stanowiska burta w burtę:
// punkt na trawersie najbliższego okrętu wroga, w dystansie walki po tej stronie, po której już jesteśmy; kurs wroga
// z poprawką na odchyłkę od tej linii, prędkość wroga z poprawką na wysunięcie (wróg przed nami — szybciej). Prędkość
// bojowa z promienia skrętu (ISD przy 10 km — ok. 0,13 km/s). Nie za wszelką cenę: przeciążone osłony burty od
// strony wroga — dystans × 1,5, nadwyrężony kadłub — × 1,3; wróg prawie stoi — krąży wolno w dystansie walki.
// Zwraca [kurs, prędkość] albo null (brak wroga).
function bitwa_manewr_burtowy(array $S, int $ji): ?array
{
    $j = $S['jednostki'][$ji];
    $wj = bitwa_wrogowie($S, $j['strona']);
    if (!$wj) return null;
    $cfg = bitwa_dowodca($S, $j['strona']);
    $w = $S['jednostki'][bitwa_najblizsza($S, $j, $wj)];
    $d = max(1e-6, bitwa_odleglosc($j, $w));
    $nam = bitwa_namiar($j, $w);
    $vMaks = BITWA_STALE['v_maks_okretu'][$j['profil']] ?? 0.3;
    $s = bitwa_norm180($nam - $j['kurs']) >= 0 ? 1.0 : -1.0;   // wróg na prawej (1) albo lewej (−1) burcie
    $c = max(1e-9, bitwa_pojemnosc(bitwa_slowniki()['profile'][$j['profil']]));
    $pol = intdiv(count($j['generatory']), 2) ?: 1;
    $ob = 0.0;
    $ile = 0;
    foreach ($j['generatory'] as $gi => $g) {
        if (($gi < $pol) === ($s < 0)) { $ob += $g['obciazenie'] / $c; $ile++; }
    }
    $D = (float) $cfg['dystans_km'];
    if ($ile && $ob / $ile > 0.75) $D *= 1.5;
    if (bitwa_kadlub($j) < 1.5 * $cfg['odwrot_proc']) $D *= 1.3;
    $om = max(1e-6, bitwa_radiany((BITWA_STALE['obrot_okretu'][$j['profil']] ?? 60) / 60));
    $vb = max(0.05, min($vMaks, 1.5 * $D * $om));
    $wolny = $w['v'] < 0.5 * $vb;
    if ($wolny || $d >= 4 * $D) {
        $P = $wolny ? $D : 2 * $D;
        $a = $d >= $P ? bitwa_stopnie_kat(asin($P / $d)) : 90 + min(45.0, 90 * ($P - $d) / $P);
        return [bitwa_norm180($nam - $s * $a), $wolny && $d < 4 * $D ? $vb / 1.5 : min($vMaks, 2 * $vb)];
    }
    $kw = bitwa_radiany($w['kurs']);
    $str = bitwa_norm180(bitwa_namiar($w, $j) - $w['kurs']) >= 0 ? 1.0 : -1.0;   // po której stronie wroga jesteśmy
    $ex = $w['x'] + $D * $str * cos($kw) - $j['x'];
    $ey = $w['y'] - $D * $str * sin($kw) - $j['y'];
    $ea = $ex * sin($kw) + $ey * cos($kw);   // stanowisko przed nami (+) / za nami (−) wzdłuż kursu wroga
    $ec = $ex * cos($kw) - $ey * sin($kw);   // stanowisko na prawo (+) / lewo (−) od naszej linii
    $kurs = $w['kurs'] + max(-75.0, min(75.0, bitwa_stopnie_kat(atan2($ec, 3 * $D))));
    return [bitwa_norm180($kurs), max(0.4 * $vb, min($vMaks, 2.5 * $vb, $w['v'] + 0.01 * $ea))];
}

// SI okrętu strony AI (jak silnik.py ai_okretu): manewr burtowy (dystans walki dowódcy, burta w burtę), odwrót.
function bitwa_ai_okretu(array &$S, int $tik, int $ji): void
{
    $j = $S['jednostki'][$ji];
    $cfg = bitwa_dowodca($S, $j['strona']);
    $wj = bitwa_wrogowie($S, $j['strona']);
    $zwrot = (BITWA_STALE['obrot_okretu'][$j['profil']] ?? 60) / 60;
    $chce = $j['kurs'];
    if (bitwa_kadlub($j) < $cfg['odwrot_proc']) {
        $daleko = true;
        foreach ($wj as $wi) if (bitwa_odleglosc($j, $S['jednostki'][$wi]) <= BITWA_STALE['wycofanie_km']) { $daleko = false; break; }
        if ($daleko) {
            $S['jednostki'][$ji]['stan'] = 'wycofana';
            $S['zdarzenia'][] = ['tik' => $tik, 'rodzaj' => 'wycofanie', 'opis' => "{$j['strona']}: {$j['nazwa']} wycofuje się z bitwy", 'wartosc' => null];
            return;
        }
        $chce = bitwa_namiar($S['jednostki'][bitwa_najblizsza($S, $j, $wj)], $j);
    } elseif ($m = bitwa_manewr_burtowy($S, $ji)) {
        $chce = $m[0];
        $a = BITWA_STALE['przyspieszenie_okretu'][$j['profil']] ?? 0.005;
        $S['jednostki'][$ji]['v'] = $j['v'] + max(-$a, min($a, $m[1] - $j['v']));
    }
    $S['jednostki'][$ji]['kurs'] = bitwa_norm180($j['kurs'] + max(-$zwrot, min($zwrot, bitwa_norm180($chce - $j['kurs']))));
}

// Jeden tik: rozkazy → ruch → ogień → straty → zdarzenia (jak silnik.py krok).
function bitwa_krok(array &$S): void
{
    $tik = $S['tik'];
    $prof = bitwa_rozkazy_profile();
    // wyjście ze skoku (jak silnik.py): jednostka czekająca w nadprzestrzeni wchodzi do bitwy
    foreach ($S['jednostki'] as $ji => $j) {
        if ($j['stan'] === 'oczekuje' && $tik >= $j['wejscie']) {
            $S['jednostki'][$ji]['stan'] = 'w_bitwie';
            $S['zdarzenia'][] = ['tik' => $tik, 'rodzaj' => 'wejscie', 'opis' => "{$j['strona']}: {$j['nazwa']} wychodzi z nadprzestrzeni", 'wartosc' => null];
        }
    }
    $masz = bitwa_slowniki()['maszyny'];
    $nowe = bitwa_aktywuj($S, $tik);
    $S['_dziala'] = [];
    foreach (array_keys($S['aktywne']) as $i) if ($S['rozkazy'][$i]['stan'] === 'dziala') $S['_dziala'][$S['rozkazy'][$i]['kanal']] = true;
    foreach ($nowe as $i) {
        $w = $S['rozkazy'][$i];
        if ($w['ki'] !== null) {
            $ki = $w['ki'];
            $S['klucze'][$ki]['akcje']++;
            if ($prof[$w['kod']]['grupa'] === 'rozkaz_klucza') {
                if ($w['kod'] === 'start') {
                    if ($S['klucze'][$ki]['stan'] === 'hangar' && $S['klucze'][$ki]['start'] === null) {
                        $m = $S['klucze'][$ki]['macierzysta'];
                        $S['klucze'][$ki]['start'] = max($tik, ($S['tasma'][$m] ?? -1000000000) + bitwa_interwal_tasmy($S, $S['klucze'][$ki]));
                        $S['tasma'][$m] = $S['klucze'][$ki]['start'];
                    }
                } else {
                    $S['klucze'][$ki]['rozkaz'] = $w['kod'];
                    $S['klucze'][$ki]['kurs_zadany'] = null;
                    if ($w['kod'] === 'powrot' && $S['klucze'][$ki]['stan'] === 'w_locie') $S['klucze'][$ki]['stan'] = 'powrot';
                }
            } elseif (isset(BITWA_ZMIANA_KURSU[$w['kod']])) {
                $S['klucze'][$ki]['kurs_zadany'] = $S['klucze'][$ki]['kurs'] + BITWA_ZMIANA_KURSU[$w['kod']];
            }
        }
        if ($w['kod'] === 'ster' || $w['kod'] === 'cel_ognia') {
            $nr = (int) explode(':', $w['kanal'], 2)[0];
            foreach ($S['jednostki'] as $ji => $j) {
                if ($j['nr'] !== $nr) continue;
                if ($w['kod'] === 'ster') {
                    [$kc, $vc] = array_map('floatval', explode(';', (string) ($w['wartosc'] ?? '0;0')) + [0, 0]);
                    // nowa prędkość zadana = przepustnice trzech silników głównych (jak silnik.py)
                    if (($j['v_cel'] ?? null) === null || abs($j['v_cel'] - $vc) > 1e-9) {
                        $c = max(0.0, min(1.0, $vc / (BITWA_STALE['v_maks_okretu'][$j['profil']] ?? 0.3)));
                        foreach (['sil_max_l', 'sil_max_p', 'sil_srodek'] as $k) $S['jednostki'][$ji]['nastawy'][$k] = $c;
                    }
                    $S['jednostki'][$ji]['kurs_cel'] = $kc;
                    $S['jednostki'][$ji]['v_cel'] = $vc;
                } else {
                    $S['jednostki'][$ji]['cel_ognia'] = ($w['wartosc'] ?? '') !== '' ? (int) $w['wartosc'] : null;
                }
                break;
            }
        }
        if (in_array($w['kod'], ['nastawa', 'synchronizuj', 'przelacz', 'wyrownaj'], true)) {
            $nr = (int) explode(':', $w['kanal'], 2)[0];
            foreach ($S['jednostki'] as $ji => $j) {
                if ($j['nr'] !== $nr) continue;
                if ($w['kod'] === 'wyrownaj') {
                    foreach (BITWA_GRUPY_WYROWNANIA[(string) $w['wartosc']] ?? [] as $k) $S['jednostki'][$ji]['nastawy'][$k] = bitwa_wyrownana($S['jednostki'][$ji]['nastawy'], $k);
                } else {
                    [$k, $v] = explode('=', (string) $w['wartosc'], 2) + ['', '0'];
                    if ($k === 'alarm') $S['jednostki'][$ji]['nastawy'] = bitwa_alarm_nastawy((float) $v) + $S['jednostki'][$ji]['nastawy'];
                    elseif (isset(BITWA_NASTAWY[$k])) $S['jednostki'][$ji]['nastawy'][$k] = (float) $v;
                    if ($k === 'blokada' && (float) $v >= 0.5) $S['jednostki'][$ji]['nastawy']['blokada_od'] = (float) $tik;
                    if (str_starts_with($k, 'tryb_') && (float) $v >= 0.75) {
                        $S['jednostki'][$ji]['nastawy']['zapor_do_' . substr($k, -1)] = (float) ($tik + 10 + bitwa_zaokr(50 * bitwa_nast($S['jednostki'][$ji], 'czas_zapor')));
                    }
                }
                break;
            }
        }
        if (str_starts_with($w['kod'], 'przestrojenie')) {
            [$nr, $gk] = explode(':', $w['kanal'], 2);
            foreach ($S['jednostki'] as $ji => $j) {
                if ((string) $j['nr'] !== $nr) continue;
                foreach ($j['generatory'] as $gi => $g) {
                    if ($g['kod'] !== $gk) continue;
                    $S['jednostki'][$ji]['generatory'][$gi]['hz_osiagane'] = $g['hz_zadane'];
                    $S['zdarzenia'][] = ['tik' => $tik, 'rodzaj' => 'przestrojenie', 'opis' => "{$j['nazwa']}: {$gk} na {$g['hz_zadane']} Hz", 'wartosc' => $g['hz_zadane']];
                }
                break;
            }
        }
    }
    // ruch
    foreach ($S['klucze'] as $ki => $k) {
        if ($k['stan'] === 'hangar' && $k['start'] !== null && $tik >= $k['start']) {
            $k['stan'] = 'w_locie';
            if ($k['rozkaz'] === 'powrot') $k['rozkaz'] = 'ochrona';
            $mac = bitwa_macierzysta($S, $k);
            if ($mac !== null) { $k['x'] = $S['jednostki'][$mac]['x']; $k['y'] = $S['jednostki'][$mac]['y']; }
            $S['zdarzenia'][] = ['tik' => $tik, 'rodzaj' => 'start', 'opis' => "{$k['strona']}: klucz {$k['nr']} ({$k['typ']}) startuje", 'wartosc' => null];
        }
        if ($k['stan'] !== 'w_locie' && $k['stan'] !== 'powrot') { $S['klucze'][$ki] = $k; continue; }
        $fig = bitwa_figura($S, bitwa_kanal_klucza($k));
        $m = $masz[$k['typ']];
        $v = $m['v'] * ($fig && $prof[$fig]['predkosc_mn'] !== null ? (float) $prof[$fig]['predkosc_mn'] : 1) * (1 - 0.8 * bitwa_trzymany($S, $k['strona'], $k['nr'] + 1000));
        $celK = bitwa_cel_klucza($S, $k);
        $promien = $celK[2];
        $chce = $k['kurs'];
        if ($celK[0] !== null) {
            $cel = bitwa_obiekt($S, $celK);
            $d = bitwa_odleglosc($k, $cel);
            if ($k['stan'] === 'powrot' && $d <= BITWA_STALE['ladowanie_km']) {
                $k['stan'] = 'hangar';
                $k['start'] = null;
                $k['x'] = $cel['x'];
                $k['y'] = $cel['y'];
                $S['zdarzenia'][] = ['tik' => $tik, 'rodzaj' => 'ladowanie', 'opis' => "{$k['strona']}: klucz {$k['nr']} ({$k['typ']}) ląduje w hangarze", 'wartosc' => null];
                $S['klucze'][$ki] = $k;
                continue;
            }
            $chce = $d > $promien ? bitwa_namiar($k, $cel) : bitwa_namiar($k, $cel) + 90;
        }
        if ($k['kurs_zadany'] !== null && $k['stan'] === 'w_locie') $chce = $k['kurs_zadany'];
        $zwrot = $m['zwrot'] * ($k['ranga'] === 'as' ? BITWA_STALE['zwrot_as'] : 1);
        $k['kurs'] = bitwa_norm180($k['kurs'] + max(-$zwrot, min($zwrot, bitwa_norm180($chce - $k['kurs']))));
        $k['x'] += $v * sin(bitwa_radiany($k['kurs']));
        $k['y'] += $v * cos(bitwa_radiany($k['kurs']));
        $S['klucze'][$ki] = $k;
    }
    foreach (array_keys($S['jednostki']) as $ji) {
        if ($S['jednostki'][$ji]['stan'] === 'w_bitwie') bitwa_zasilanie($S, $tik, $ji);
        else unset($S['jednostki'][$ji]['zasil']);
    }
    foreach ($S['jednostki'] as $ji => $j) {
        if ($j['stan'] !== 'w_bitwie') continue;
        if (!empty($j['ai'])) {
            bitwa_ai_okretu($S, $tik, $ji);
            if ($S['jednostki'][$ji]['stan'] !== 'w_bitwie') continue;
        } else {
            bitwa_ster_okretu($S, $ji);
        }
        $j = $S['jednostki'][$ji];
        $vt = $j['v'] * (1 - 0.6 * bitwa_trzymany($S, $j['strona'], (int) $j['nr']));   // promienie ściągające wroga
        $S['jednostki'][$ji]['x'] += $vt * sin(bitwa_radiany($j['kurs']));
        $S['jednostki'][$ji]['y'] += $vt * cos(bitwa_radiany($j['kurs']));
    }
    // ogień kluczy w osłony okrętów
    foreach (array_keys($S['klucze']) as $ki) {
        $k = $S['klucze'][$ki];
        if ($k['stan'] !== 'w_locie') continue;
        $fig = bitwa_figura($S, bitwa_kanal_klucza($k));
        if ($fig && (int) $prof[$fig]['ogien_wylaczony']) continue;
        $S['klucze'][$ki]['ladunek']++;
        $m = $masz[$k['typ']];
        if ($S['klucze'][$ki]['ladunek'] < $m['ladowanie']) continue;
        $celK = bitwa_cel_klucza($S, $k);
        if ($celK[0] === null) continue;
        $cel = bitwa_obiekt($S, $celK);
        $d = bitwa_odleglosc($k, $cel);
        $odchyl = abs(bitwa_norm180(bitwa_namiar($k, $cel) - $k['kurs']));
        if ($celK[3] === 'klucz' && $d <= $m['zasieg'] && $odchyl <= $m['stozek']) {
            $S['klucze'][$ki]['ladunek'] = 0;
            bitwa_strzal_w_klucz($S, $tik, $ki, $celK[1]);
        } elseif ($celK[3] === 'okret' && $d <= BITWA_STALE['zasieg_ognia_klucza_km'] && $odchyl <= BITWA_STALE['stozek_okret_deg']) {
            $S['klucze'][$ki]['ladunek'] = 0;
            $torp = $fig === 'torpedy' && in_array($k['typ'], BITWA_TORPEDY, true);
            $gi = bitwa_generator_od_strony($cel, $k['x'], $k['y']);
            bitwa_trafienie($S, $tik, $celK[1], $gi, $m['energia'] * $k['maszyny'] * ($torp ? BITWA_STALE['torpedy_energia'] : 1),
                bitwa_hz_klucza($k) * ($torp ? BITWA_STALE['torpedy_hz'] : 1), "{$k['strona']} {$k['nr']}" . ($torp ? ' torpedy' : ''), bitwa_kanal_klucza($k),
                $k['x'], $k['y']);
        }
    }
    foreach (array_keys($S['jednostki']) as $ji) {
        if ($S['jednostki'][$ji]['stan'] === 'w_bitwie') bitwa_namierzanie($S, $tik, $ji);
    }
    foreach (array_keys($S['jednostki']) as $ji) {
        if ($S['jednostki'][$ji]['stan'] === 'w_bitwie') bitwa_promienie($S, $tik, $ji);
    }
    foreach (array_keys($S['jednostki']) as $ji) {
        if ($S['jednostki'][$ji]['stan'] === 'w_bitwie') bitwa_obrona_punktowa($S, $tik, $ji);
    }
    foreach (array_keys($S['jednostki']) as $ji) {
        if ($S['jednostki'][$ji]['stan'] === 'w_bitwie') bitwa_ogien_okretu($S, $tik, $ji);
    }
    foreach (array_keys($S['jednostki']) as $ji) {
        if ($S['jednostki'][$ji]['stan'] === 'w_bitwie') bitwa_srednie_dziala($S, $tik, $ji);
    }
    foreach (array_keys($S['jednostki']) as $ji) {
        if ($S['jednostki'][$ji]['stan'] === 'w_bitwie') bitwa_rakiety($S, $tik, $ji);
    }
    foreach (array_keys($S['klucze']) as $ki) {
        if ($S['klucze'][$ki]['oslona_pkt'] > 0) $S['klucze'][$ki]['oslona_pkt'] = max(0.0, $S['klucze'][$ki]['oslona_pkt'] - BITWA_STALE['oslona_regen']);
    }
    // osłony: odpływ obciążenia, AI osłon
    foreach (array_keys($S['jednostki']) as $ji) {
        foreach (array_keys($S['jednostki'][$ji]['generatory']) as $gi) $S['jednostki'][$ji]['generatory'][$gi]['obciazenie'] *= BITWA_STALE['odplyw_obciazenia'];
        if ($S['jednostki'][$ji]['stan'] === 'w_bitwie') {
            bitwa_ai_oslony($S, $tik, $ji);
            bitwa_naprawy($S, $tik, $ji);
        }
    }
    foreach (array_keys($S['klucze']) as $ki) {
        if ($S['klucze'][$ki]['stan'] === 'w_locie' && $S['klucze'][$ki]['ai']) bitwa_ai_klucza($S, $tik, $ki);
    }
    $S['tik'] = $tik + 1;
}

// Liczba martwych żył (do podglądu).
function bitwa_martwe(array $z): int
{
    $ile = 0;
    for ($i = 0, $n = strlen($z['martwe']); $i < $n; $i++) $ile += substr_count(decbin(ord($z['martwe'][$i])), '1');
    return $ile;
}
