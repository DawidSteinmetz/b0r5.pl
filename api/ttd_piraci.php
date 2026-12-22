<?php
declare(strict_types=1);

// Piraci na szlakach (OPEN TTD, migracja 183, tabela ttd_napady, kolumny ttd_trasy.kontrwywiad i rozkaz_piraci).
//
// Piraci nie wyciągają statków z nadprzestrzeni: czekają tam, gdzie transport z niej wychodzi — na dalekiej orbicie albo na
// krawędzi systemu docelowego. Muszą więc znać godzinę przylotu (mają własny wywiad) i opłaca im się to tylko przy dużym łupie.
// Blokują drogę i stawiają ultimatum: wyrzućcie część ładunku albo ostrzelamy statek. Cała akcja trwa godzinę świata,
// statek w tym czasie stoi (dłuższy rozładunek w cyklu trasy). Gracz przy grze wydaje rozkaz (ttd_napad_decyzja: wyrzucić,
// targować się, przebić się). Bez niego kapitan wykonuje stały rozkaz trasy (ttd_trasa_rozkaz), a bez stałego rozkazu ustępuje
// i wyrzuca, ile żądają (10–14%). Abordaż to ostateczność: po nieudanej próbie przebicia albo gdy targi się załamią.
//
// Rozkazy rozstrzygają rzuty EotE kapitana (jak misje szpiegów, api/wywiad.php): pula z cechy i rangi umiejętności, przeciw
// kościom trudności i wyzwania piratów (ttd_piraci_testy). Najemna ochrona na pokładzie (TTD_OCHRONA, flota firmy: 'ochrona')
// wzmacnia obronę przed abordażem. Kapitan bez pełnej karty (z przydziału, armator) dostaje ją z sumy kontrolnej
// (ttd_kapitan_karta_z_rang), premium — z karty NPC, uzupełnionej o umiejętność obronną, jeśli jej nie ma.
//
// Ryzyko napadu przy jednym przylocie (ttd_piraci_ryzyko):
//   p = 15% × region × łup × rutyna × (1 − 0,08 × uzbrojenie klasy) × działka × syndykat × imperium × kapitan × kontrwywiad
//   region      — TTD_PIRACI_REGION: Zewnętrzne Rubieże 1, Światy Jądra 0,05;
//   łup         — wartość ładunku po cenie bazowej: do 100 tys. kr 0, 1 mln 0,5, od 10 mln 1;
//   rutyna      — 0,4 na nowej trasie, 1 po 20 kursach (stały rozkład łatwiej namierzyć);
//   działka     — dokupione przez firmę (api/ttd_dzialka.php): z obsługą ×0,85, automatyczne ×0,9;
//   syndykat, imperium — poparcie na planecie docelowej (brak danych: 1);
//   kapitan     — 1 − 0,05 × najwyższa ranga z Czujności, Wiedzy: Półświatek i wiedzy o regionie celu (zmienia punkt wyjścia);
//   półświatek  — do 0,6 przy pełnym zaufaniu przemytników (ttd_przemyt_oslona, api/ttd_przemyt.php);
//   kontrwywiad — 0,1: ochrona myli trop i podmienia dokumenty przewozowe. Stała opłata za każde zawinięcie do portu
//                 (ttd_kontrwywiad_port), bez związku z wartością ładunku: na dzikich planetach wyższa, w Jądrze grosze.
// Napady planuje się na początku cyklu (ttd_piraci_plan), razem z czasami portów, i zapisuje (ttd_piraci_zapisz): tylko zapisany
// napad wydłuża postój i odbiera ładunek. Losowania zależą od trasy i chwili przylotu, więc ponowione rozliczenie daje ten sam wynik.

const TTD_PIRACI_POSTOJ_S = 3600;      // tyle trwa blokada z ultimatum (czas świata)
const TTD_PIRACI_BAZA = 0.15;          // ryzyko przy największym łupie, na rutynowej trasie w Zewnętrznych Rubieżach
const TTD_PIRACI_REGION = [0 => 0.02, 1 => 0.05, 2 => 0.15, 3 => 0.3, 4 => 0.5, 5 => 0.7, 6 => 1.0, 7 => 1.3, 8 => 0.8, 9 => 1.1];
const TTD_PIRACI_DNI_MAPY = 7;         // tyle dni świata mapa pokazuje ostatnie napady
const TTD_KONTRWYWIAD_PORT_KR = 20;    // koszt ochrony za zawinięcie do portu: stała część (kr)…
const TTD_KONTRWYWIAD_DZICZ_KR = 200;  // …i część zależna od dzikości planety (× TTD_PIRACI_REGION × wpływy syndykatu)
const TTD_KONTRWYWIAD_MNOZNIK = 0.1;   // tyle zostaje z ryzyka pod ochroną

// Najemna ochrona na pokładzie: koszt na dobę, ulepszenia puli obrony przed abordażem i kości wzmocnienia.
const TTD_OCHRONA = [
    1 => ['nazwa' => 'Dwóch strażników', 'kr_doba' => 300, 'ulepszenia' => 1, 'wzmocnienia' => 1],
    2 => ['nazwa' => 'Czterech najemników', 'kr_doba' => 900, 'ulepszenia' => 2, 'wzmocnienia' => 1],
    3 => ['nazwa' => 'Oddział sześciu weteranów', 'kr_doba' => 2400, 'ulepszenia' => 3, 'wzmocnienia' => 2],
];

// Umiejętności obronne: każdy kapitan ma co najmniej jedną (ttd_kapitan_karta_z_rang, ttd_kapitan_losuj, karta NPC premium).
const TTD_UMIEJ_OBRONA = ['artyleria', 'zastraszanie', 'bron_lekka', 'czujnosc', 'oszustwo', 'w_polswiatek'];

// Umiejętność EotE → [nazwa, cecha] (jak js/rdzen/eote.js) — tylko te, których używają piraci.
const TTD_PIRACI_UMIEJ = [
    'negocjacje' => ['Negocjacje', 'prezencja'], 'oszustwo' => ['Oszustwo', 'spryt'], 'zastraszanie' => ['Zastraszanie', 'wola'],
    'pilotaz_kosm' => ['Pilotaż (kosmiczny)', 'zwinnosc'], 'artyleria' => ['Artyleria', 'zwinnosc'],
    'bron_lekka' => ['Broń dystansowa (lekka)', 'zwinnosc'], 'przywodztwo' => ['Przywództwo', 'prezencja'], 'dyscyplina' => ['Dyscyplina', 'wola'],
    'walka_wrecz' => ['Walka wręcz', 'krzepa'],
];

// Ściany kości EotE (jak WYWIAD_KOSCI): [sukcesy (porażki ujemne), przewagi (zagrożenia ujemne), triumf, rozpacz].
const TTD_KOSCI = [
    'w' => [[0, 0], [0, 0], [1, 0], [1, 1], [0, 2], [0, 1]],
    'p' => [[0, 0], [0, 0], [-1, 0], [-1, 0], [0, -1], [0, -1]],
    'z' => [[0, 0], [1, 0], [1, 0], [2, 0], [0, 1], [0, 1], [1, 1], [0, 2]],
    't' => [[0, 0], [-1, 0], [-2, 0], [0, -1], [0, -1], [0, -1], [0, -2], [-1, -1]],
    'b' => [[0, 0], [1, 0], [1, 0], [2, 0], [2, 0], [0, 1], [1, 1], [1, 1], [1, 1], [0, 2], [0, 2], [1, 0, 1, 0]],
    'y' => [[0, 0], [-1, 0], [-1, 0], [-2, 0], [-2, 0], [0, -1], [0, -1], [-1, -1], [-1, -1], [0, -2], [0, -2], [-1, 0, 0, 1]],
];

function ttd_kol_kontrwywiad(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT kontrwywiad, rozkaz_piraci FROM ttd_trasy LIMIT 0'); $jest = true; } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

function ttd_piraci_dostepni(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { $jest = ttd_kol_kontrwywiad() && ttd_kol_rozladunek() && (bool) polaczenie_bazy()->query('SELECT wynik FROM ttd_napady LIMIT 0'); }
        catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// ---------- kapitan: karta EotE ----------

// Karta kapitana bez karty NPC (z przydziału, armator): cechy i umiejętności stałe dla klucza. Rangi bonusowe zostają,
// dochodzą dwie inne umiejętności i jedna obronna.
function ttd_kapitan_karta_z_rang(string $klucz, array $rangi): array
{
    $cechy = ['krzepa' => 2, 'zwinnosc' => 2, 'intelekt' => 2, 'spryt' => 2, 'wola' => 2, 'prezencja' => 2];
    $cechy[['zwinnosc', 'intelekt', 'prezencja'][ttd_los($klucz, 'cecha', 3)]]++;
    $cechy[['spryt', 'wola', 'krzepa'][ttd_los($klucz, 'cecha2', 3)]]++;
    $um = array_filter(array_map(fn($x) => (int) (is_array($x) ? ($x['ranga'] ?? 0) : $x), $rangi));
    for ($i = 0; $i < 2; $i++) $um[TTD_UMIEJ_INNE[ttd_los($klucz, 'inna' . $i, count(TTD_UMIEJ_INNE))]] ??= 1 + ttd_los($klucz, 'inna_r' . $i, 2);
    $um[TTD_UMIEJ_OBRONA[ttd_los($klucz, 'obrona', count(TTD_UMIEJ_OBRONA))]] ??= 1 + ttd_los($klucz, 'obrona_r', 2);
    return ['cechy' => $cechy, 'umiejetnosci' => $um];
}

// Karta NPC kapitana premium → cechy i rangi. Bez umiejętności obronnej dostaje jedną na stałe (zapis karty NPC).
function ttd_kapitan_eote(int $osoba, ?array $karta): array
{
    $um = [];
    foreach ((array) ($karta['umiejetnosci'] ?? []) as $k => $u) {
        $r = (int) (is_array($u) ? ($u['ranga'] ?? 0) : $u);
        if ($r > 0) $um[(string) $k] = $r;
    }
    if ($karta && !array_intersect(array_keys($um), TTD_UMIEJ_OBRONA)) {
        $klucz = "kapitan|{$osoba}";
        $k = TTD_UMIEJ_OBRONA[ttd_los($klucz, 'obrona', count(TTD_UMIEJ_OBRONA))];
        $um[$k] = 1 + ttd_los($klucz, 'obrona_r', 2);
        $karta['umiejetnosci'][$k] = ['ranga' => $um[$k]];
        if (function_exists('eote_npc_zapisz')) {
            try { eote_npc_zapisz($osoba, $karta); } catch (Throwable $e) { dziennik_bledow('ttd_kapitan_eote: ' . $e->getMessage()); }
        }
    }
    $cechy = [];
    foreach (['krzepa', 'zwinnosc', 'intelekt', 'spryt', 'wola', 'prezencja'] as $c) $cechy[$c] = max(1, min(6, (int) ($karta['cechy'][$c] ?? 2)));
    return ['cechy' => $cechy, 'umiejetnosci' => $um];
}

// Karta EotE kapitana na pokładzie w chwili $t.
function ttd_piraci_kapitan(string $fid, string $sid, ?int $t = null): array
{
    return ttd_kapitan_statku($fid, $sid, $t)['eote'] ?? ttd_kapitan_karta_z_rang("kapitan|{$fid}|{$sid}", []);
}

// ---------- kości ----------

// Najlepsza pula z dopuszczonych umiejętności: max(cecha, ranga) kości, z czego min(cecha, ranga) biegłości (jak wywiad_pula).
function ttd_piraci_pula(array $e, array $umiej): array
{
    $best = null;
    foreach ($umiej as $k) {
        $c = max(1, min(6, (int) ($e['cechy'][TTD_PIRACI_UMIEJ[$k][1] ?? 'spryt'] ?? 2)));
        $r = max(0, min(5, (int) ($e['umiejetnosci'][$k] ?? 0)));
        $b = min($c, $r);
        $z = max($c, $r) - $b;
        $wart = $z + 1.6 * $b + 0.01 * $r;
        if (!$best || $wart > $best['wart']) $best = ['umiejetnosc' => $k, 'z' => $z, 'b' => $b, 'ranga' => $r, 'wart' => $wart];
    }
    unset($best['wart']);
    return $best + ['w' => 0, 't' => 0, 'y' => 0, 'p' => 0];
}

function ttd_piraci_rzut(array $pula, int $ziarno): array
{
    $s = ($ziarno & 0x7fffffff) ?: 1;
    $w = ['s' => 0, 'a' => 0, 'tr' => 0, 'de' => 0];
    foreach (['z', 'b', 'w', 't', 'y', 'p'] as $k) {
        for ($i = 0; $i < (int) ($pula[$k] ?? 0); $i++) {
            $s = ($s * 1103515245 + 12345) & 0x7fffffff;
            $sc = TTD_KOSCI[$k][intdiv($s, 7) % count(TTD_KOSCI[$k])];
            $w['s'] += $sc[0]; $w['a'] += $sc[1]; $w['tr'] += $sc[2] ?? 0; $w['de'] += $sc[3] ?? 0;
        }
    }
    return $w;
}

// Szansa sukcesu puli (prognoza z 400 rzutów, jak prognoza misji szpiegów).
function ttd_piraci_szansa(array $pula): float
{
    static $pamiec = [];
    $k = implode(',', array_map(fn($x) => (int) ($pula[$x] ?? 0), ['z', 'b', 'w', 't', 'y', 'p']));
    if (isset($pamiec[$k])) return $pamiec[$k];
    $ok = 0;
    for ($i = 1; $i <= 400; $i++) if (ttd_piraci_rzut($pula, $i * 7919)['s'] > 0) $ok++;
    return $pamiec[$k] = $ok / 400;
}

function ttd_piraci_pula_opis(array $p): string
{
    return (TTD_PIRACI_UMIEJ[$p['umiejetnosc']][0] ?? $p['umiejetnosc']) . ' ' . $p['ranga'] . ' (' . $p['b'] . ' biegł. + ' . $p['z'] . ' zdoln.'
        . ($p['w'] ? ' + ' . $p['w'] . ' wzm.' : '') . ')';
}

// Testy rozkazów: targ — Negocjacje, Oszustwo albo Zastraszanie; przebicie — Pilotaż (kosmiczny), wzmocnienia za szybki napęd,
// uzbrojenie (z dokupionymi działkami) i kapitana z Artylerią albo strzelców przy działkach; abordaż — najlepsza umiejętność walki albo dowodzenia, ulepszona przez najemną ochronę.
function ttd_piraci_testy(array $kap, ?array $statek): array
{
    $uzbr = ttd_uzbrojenie($statek);
    $hn = (float) ($statek['hipernaped'] ?? 2);
    $targ = ['t' => 2, 'y' => 1] + ttd_piraci_pula($kap, ['negocjacje', 'oszustwo', 'zastraszanie']);
    $przebicie = ['t' => $uzbr >= 4 ? 2 : 3] + ttd_piraci_pula($kap, ['pilotaz_kosm']);
    $przebicie['w'] = ($hn <= 1 ? 1 : 0) + ($uzbr >= 3 ? 1 : 0) + ((int) ($kap['umiejetnosci']['artyleria'] ?? 0) > 0 || ttd_dzialka($statek)['zalogowe'] ? 1 : 0);
    $abordaz = ['t' => 2, 'y' => 1] + ttd_piraci_pula($kap, ['bron_lekka', 'przywodztwo', 'dyscyplina', 'walka_wrecz']);
    $o = TTD_OCHRONA[(int) ($statek['ochrona'] ?? 0)] ?? null;
    if ($o) {
        for ($i = 0; $i < $o['ulepszenia']; $i++) { if ($abordaz['z'] > 0) $abordaz['z']--; $abordaz['b']++; }
        $abordaz['w'] += $o['wzmocnienia'];
    }
    return ['targ' => $targ, 'przebicie' => $przebicie, 'abordaz' => $abordaz];
}

// Pule i szanse dla okna statku.
function ttd_piraci_pule(array $kap, ?array $statek): array
{
    $w = [];
    foreach (ttd_piraci_testy($kap, $statek) as $k => $p) $w[$k] = ['opis' => ttd_piraci_pula_opis($p), 'szansa' => round(ttd_piraci_szansa($p), 2)];
    if (!empty($statek['ochrona']) && isset(TTD_OCHRONA[(int) $statek['ochrona']])) $w['abordaz']['opis'] .= ' · ' . TTD_OCHRONA[(int) $statek['ochrona']]['nazwa'];
    return $w;
}

// ---------- ryzyko i plan ----------

// Region i poparcie frakcji planety (do ryzyka). Bez kolumn poparcia — sam region.
function ttd_piraci_planeta(string $nazwa): array
{
    static $pamiec = [];
    $k = mb_strtolower($nazwa);
    if (isset($pamiec[$k])) return $pamiec[$k];
    $r = null;
    try {
        $q = polaczenie_bazy()->prepare('SELECT region, poparcie_syndykat_pct AS syndykat, poparcie_imperium_pct AS imperium FROM mapa_planety WHERE nazwa = ? LIMIT 1');
        $q->execute([$nazwa]);
        $r = $q->fetch(PDO::FETCH_ASSOC) ?: null;
    } catch (Throwable $e) {
        $q = polaczenie_bazy()->prepare('SELECT region FROM mapa_planety WHERE nazwa = ? LIMIT 1');
        $q->execute([$nazwa]);
        $r = $q->fetch(PDO::FETCH_ASSOC) ?: null;
    }
    return $pamiec[$k] = ['region' => (int) ($r['region'] ?? 6), 'syndykat' => isset($r['syndykat']) ? (float) $r['syndykat'] : null,
        'imperium' => isset($r['imperium']) ? (float) $r['imperium'] : null];
}

function ttd_piraci_cena(string $towar): float
{
    static $ceny = null;
    if ($ceny === null) {
        $ceny = [];
        try { $ceny = array_map('floatval', polaczenie_bazy()->query('SELECT kod, cena_bazowa_kr_t FROM gosp_towary')->fetchAll(PDO::FETCH_KEY_PAIR)); }
        catch (Throwable $e) { /* bez cen bazowych — nie ma łupu do oceny */ }
    }
    return $ceny[$towar] ?? 0.0;
}

// Wpływy syndykatu na planecie: mnożnik 0,6–2 (brak danych: 1).
function ttd_piraci_syndykat(array $pl): float
{
    return $pl['syndykat'] === null ? 1.0 : max(0.6, min(2.0, 0.6 + $pl['syndykat'] / 25));
}

// Opłata za ochronę kontrwywiadowczą przy jednym zawinięciu do portu (kr, do pełnych 5).
function ttd_kontrwywiad_port(string $planeta): int
{
    $pl = ttd_piraci_planeta($planeta);
    return (int) (5 * round((TTD_KONTRWYWIAD_PORT_KR + TTD_KONTRWYWIAD_DZICZ_KR * (TTD_PIRACI_REGION[$pl['region']] ?? 0.5) * ttd_piraci_syndykat($pl)) / 5));
}

// Opłata za nogę trasy: port rozładunku, a bez ładunku powrotnego także port A, do którego statek wraca pusty.
// Cały obieg to zawsze jedno zawinięcie do A i jedno do B, więc koszt na dobę rośnie z prędkością statku i maleje z odległością.
function ttd_kontrwywiad_noga(array $t, int $noga): int
{
    $n = ttd_noga($t, $noga);
    return ttd_kontrwywiad_port((string) $n['b_nazwa']) + (ttd_powrot($t) ? 0 : ttd_kontrwywiad_port((string) $n['a_nazwa']));
}

// Ryzyko napadu przy przylocie nogi $n (port docelowy b_nazwa) — ułamek 0–0,5. $kap: karta EotE kapitana (wiedza o piratach).
function ttd_piraci_ryzyko(array $n, ?array $statek, bool $kontrwywiad, int $kursow, ?array $kap = null): float
{
    $ilosc = (float) ($n['ilosc_t'] ?? 0);
    if ($ilosc <= 0 || empty($n['towar'])) return 0.0;
    $wartosc = $ilosc * ttd_piraci_cena((string) $n['towar']);
    $lup = max(0.0, min(1.0, (log10(max(1.0, $wartosc)) - 5) / 2));
    if ($lup <= 0) return 0.0;
    $pl = ttd_piraci_planeta((string) $n['b_nazwa']);
    $region = TTD_PIRACI_REGION[$pl['region']] ?? 0.5;
    $rutyna = 0.4 + 0.6 * min(1.0, $kursow / 20);
    $uzbr = (int) (ttd_klasy()[$statek['klasa'] ?? '']['uzbrojenie'] ?? 0);
    $obrona = max(0.5, 1 - 0.08 * $uzbr) * ttd_dzialka_ryzyko($statek);
    $synd = ttd_piraci_syndykat($pl);
    $imp = $pl['imperium'] === null ? 1.0 : max(0.6, min(1.2, 1.2 - 0.6 * $pl['imperium'] / 100));
    $u = $kap['umiejetnosci'] ?? [];
    $wiedza = max((int) ($u['czujnosc'] ?? 0), (int) ($u['w_polswiatek'] ?? 0),
        $pl['region'] <= 2 ? (int) ($u['w_jadro'] ?? 0) : ($pl['region'] >= 5 ? (int) ($u['w_rubieze'] ?? 0) : 0));
    $kapitan = 1 - 0.05 * min(5, $wiedza);
    return min(0.5, TTD_PIRACI_BAZA * $region * $lup * $rutyna * $obrona * $synd * $imp * $kapitan * ttd_przemyt_oslona((string) ($n['firma_id'] ?? '')) * ($kontrwywiad ? TTD_KONTRWYWIAD_MNOZNIK : 1));
}

// Napady w cyklu od $S (czasy $cz z ttd_czasy_cyklu): dopisuje godzinę postoju do rozładunku nogi i listę 'napady'.
// $nogi: które nogi cyklu jeszcze przed statkiem (start z B z ładunkiem powrotnym — tylko [1]).
function ttd_piraci_plan(array $t, ?array $statek, array $cz, int $S, array $nogi = [0, 1]): array
{
    $cz['napady'] = [];
    if (empty($t['id']) || !ttd_piraci_dostepni() || !isset($cz['rozladunek_s'])) return $cz;
    $kw = !empty($t['kontrwywiad']);
    $kursow = (int) ($t['kursow'] ?? 0);
    $kap = ttd_piraci_kapitan((string) $t['firma_id'], (string) $t['statek_id'], $S);
    foreach ($nogi as $noga) {
        if ($noga === 1 && !ttd_powrot($t)) continue;
        $n = ttd_noga($t, $noga);
        $p = ttd_piraci_ryzyko($n, $statek, $kw, $kursow, $kap);
        if ($p <= 0) continue;
        $przylot = $S + (int) $cz['ladunek_s'] + (int) $cz['lot_s']
            + ($noga ? (int) $cz['rozladunek_s'] + (int) ($cz['p_ladunek_s'] ?? 0) + (int) $cz['lot_s'] : 0);
        $klucz = "piraci|trasa:{$t['id']}|przylot:{$przylot}";
        if (ttd_los($klucz, 'napad', 100000) >= (int) round($p * 100000)) continue;
        $cz[$noga ? 'p_rozladunek_s' : 'rozladunek_s'] = (int) ($cz[$noga ? 'p_rozladunek_s' : 'rozladunek_s'] ?? 0) + TTD_PIRACI_POSTOJ_S;
        $cz['obieg_s'] += TTD_PIRACI_POSTOJ_S;
        $cz['napady'][] = ['noga' => $noga, 'przybycie_s' => $przylot, 'planeta' => (string) $n['b_nazwa'], 'towar' => (string) $n['towar'],
            'ilosc_t' => (float) $n['ilosc_t'], 'zadanie_pct' => 10 + ttd_los($klucz, 'zadanie', 5)]; // żądanie 10–14%
    }
    return $cz;
}

// Zapis zaplanowanych napadów. $od: od tej chwili nieruszone plany trasy są nieaktualne (nowe czasy cyklu) — kasowane.
function ttd_piraci_zapisz(array $t, array $cz, ?int $od = null): void
{
    if (empty($t['id']) || !ttd_piraci_dostepni()) return;
    if ($od !== null) ttd_piraci_odwolaj((int) $t['id'], $od);
    if (empty($cz['napady'])) return;
    $q = polaczenie_bazy()->prepare('INSERT IGNORE INTO ttd_napady (trasa_id, firma_id, statek_id, noga, przybycie_s, planeta, towar, ilosc_t, zadanie_pct) VALUES (?,?,?,?,?,?,?,?,?)');
    foreach ($cz['napady'] as $n) {
        $q->execute([(int) $t['id'], (string) $t['firma_id'], (string) $t['statek_id'], $n['noga'], $n['przybycie_s'], mb_substr($n['planeta'], 0, 160),
            mb_substr($n['towar'], 0, 40), $n['ilosc_t'], $n['zadanie_pct']]);
    }
}

// Plany, które się jeszcze nie zaczęły (zatrzymanie trasy, nowy kapitan, nowe czasy cyklu).
function ttd_piraci_odwolaj(int $trasa, int $od): void
{
    if (!ttd_piraci_dostepni()) return;
    polaczenie_bazy()->prepare('DELETE FROM ttd_napady WHERE trasa_id = ? AND przybycie_s >= ? AND decyzja IS NULL AND powiadomiono = 0 AND rozliczono = 0')
        ->execute([$trasa, $od]);
}

// Napad przy przylocie w chwili $przybycie (null — przylot spokojny).
function ttd_piraci_napad(int $trasa, int $przybycie): ?array
{
    if (!ttd_piraci_dostepni()) return null;
    $q = polaczenie_bazy()->prepare('SELECT * FROM ttd_napady WHERE trasa_id = ? AND przybycie_s = ?');
    $q->execute([$trasa, $przybycie]);
    return $q->fetch(PDO::FETCH_ASSOC) ?: null;
}

// ---------- rozkazy i ich wynik ----------

// Wynik rozkazu: [strata w %, rodzaj]. 'wyrzuc' i brak rozkazu — kapitan oddaje, ile żądają.
function ttd_piraci_wynik(array $r, ?string $decyzja, array $kap, ?array $statek): array
{
    $klucz = "piraci|napad:{$r['trasa_id']}|{$r['przybycie_s']}";
    $ziarno = crc32($klucz);
    $z = (float) $r['zadanie_pct'];
    $testy = ttd_piraci_testy($kap, $statek);
    $abordaz = function () use ($testy, $ziarno, $klucz): array {
        $w = ttd_piraci_rzut($testy['abordaz'], $ziarno + 3);
        return $w['s'] > 0 ? [0.0, 'abordaz_odparty'] : [(float) min(60, 35 + 5 * min(4, -$w['s']) + ttd_los($klucz, 'abordaz', 11)), 'abordaz'];
    };
    if ($decyzja === 'targ') {
        $w = ttd_piraci_rzut($testy['targ'], $ziarno + 1);
        if ($w['s'] >= 3) return [round($z / 4, 1), 'targ_super'];
        if ($w['s'] > 0) return [round($z / 2, 1), 'targ_ok'];
        if ($w['de'] > 0) return $abordaz(); // targi się załamały: piraci tracą cierpliwość
        return [$z + 4, 'targ_zle'];
    }
    if ($decyzja === 'odmowa') return ttd_piraci_rzut($testy['przebicie'], $ziarno + 2)['s'] > 0 ? [0.0, 'przebicie'] : $abordaz();
    return [$z, $decyzja === 'wyrzuc' ? 'wyrzuc' : 'kapitan'];
}

// Wynik napadu do rozliczenia kursu: rozkaz gracza (zapisany przy decyzji), stały rozkaz trasy albo ustępstwo kapitana.
// Uzupełnia strata_pct, wynik i kto ('gracz' | 'rozkaz' | 'kapitan').
function ttd_piraci_ustal(array $r, ?array $statek, string $rozkaz): array
{
    if ($r['strata_pct'] !== null && $r['wynik'] !== null) return $r + ['kto' => $r['decyzja'] !== null ? 'gracz' : (in_array($rozkaz, ['targ', 'odmowa'], true) ? 'rozkaz' : 'kapitan')];
    $staly = in_array($rozkaz, ['targ', 'odmowa'], true) ? $rozkaz : null;
    $kap = ttd_piraci_kapitan((string) $r['firma_id'], (string) $r['statek_id'], (int) $r['przybycie_s']);
    [$pct, $rodzaj] = ttd_piraci_wynik($r, $staly, $kap, $statek);
    return ['strata_pct' => $pct, 'wynik' => $rodzaj, 'kto' => $staly ? 'rozkaz' : 'kapitan'] + $r;
}

function ttd_piraci_opis(string $rodzaj, string $statek, string $planeta, float $tony, float $pct): string
{
    $ile = number_format($tony, 0, ',', ' ') . ' t ładunku (' . str_replace('.', ',', (string) round($pct, 1)) . '%)';
    return match ($rodzaj) {
        'kapitan' => "Piraci zablokowali {$statek} przy wyjściu z nadprzestrzeni na krawędzi systemu {$planeta}. Kapitan ustąpił i wyrzucił {$ile}, resztę dowiózł.",
        'wyrzuc' => "Na twój rozkaz kapitan wyrzucił {$ile}. Piraci zabrali łup i odlecieli.",
        'targ_super' => "Kapitan zbił żądanie do ćwierci: wyrzucił {$ile}. Piraci odlecieli.",
        'targ_ok' => "Kapitan wytargował połowę: wyrzucił {$ile}. Piraci odlecieli.",
        'targ_zle' => "Piraci nie ustąpili i za zwłokę zażądali więcej: kapitan wyrzucił {$ile}.",
        'przebicie' => "{$statek} przebił się przez blokadę przy {$planeta} i dowiózł cały ładunek.",
        'abordaz_odparty' => "Piraci weszli na pokład {$statek}, ale załoga odparła abordaż. Ładunek jest cały.",
        default => "Piraci ostrzelali {$statek} i weszli na pokład. Zabrali {$ile}.",
    };
}

// Strata w % dla rozliczenia kursu.
function ttd_piraci_procent(array $r): float
{
    return (float) ($r['strata_pct'] ?? 0);
}

// Napad rozliczony razem z kursem ($r z ttd_piraci_ustal): utrwala wynik z prawdziwym tonażem; bez rozkazu gracza na żywo —
// powiadomienie po fakcie. Zwraca dopisek do historii kursu.
function ttd_piraci_rozlicz(array $r, float $zaladowane, float $przewiezione): string
{
    $pct = ttd_piraci_procent($r);
    $nazwa = ttd_nazwa_statku((string) $r['firma_id'], (string) $r['statek_id']);
    if ($przewiezione <= 0) {
        $opis = "Piraci zatrzymali {$nazwa} przy {$r['planeta']}, ale ładownia była pusta i odlecieli.";
        $pct = 0.0;
    } else {
        $opis = ttd_piraci_opis((string) $r['wynik'], $nazwa, (string) $r['planeta'], max(0.0, $zaladowane - $przewiezione), $pct);
        if ($r['kto'] === 'rozkaz') $opis = "Piraci zablokowali {$nazwa} przy {$r['planeta']}. Kapitan wykonał stały rozkaz. " . $opis;
    }
    if (empty($r['rozliczono'])) {
        polaczenie_bazy()->prepare('UPDATE ttd_napady SET strata_pct = ?, wynik = ?, opis = ?, rozliczono = 1 WHERE id = ?')
            ->execute([$pct, (string) $r['wynik'], mb_substr($opis, 0, 255), (int) $r['id']]);
        if ($r['kto'] !== 'gracz') ttd_powiadom_firme((string) $r['firma_id'], 'alarm', 'Piraci: ' . $nazwa, $opis);
    }
    return $przewiezione <= 0 ? 'Piraci przy ' . $r['planeta'] . ': ładownia pusta'
        : 'Piraci przy ' . $r['planeta'] . ': utracono ' . number_format(max(0.0, $zaladowane - $przewiezione), 0, ',', ' ') . ' t';
}

// Ultimatum właśnie się zaczęło: alarm na pulpit zarządu firmy, raz na napad. Wołane z częstych odczytów (pulpit, mapa).
function ttd_piraci_powiadom(): void
{
    static $zrobione = false;
    if ($zrobione || !ttd_piraci_dostepni()) return;
    $zrobione = true;
    $teraz = czas_teraz();
    try {
        $db = polaczenie_bazy();
        $q = $db->prepare("SELECT n.*, t.rozkaz_piraci FROM ttd_napady n JOIN ttd_trasy t ON t.id = n.trasa_id AND t.status = 'aktywna' AND t.start_s IS NOT NULL
            WHERE n.powiadomiono = 0 AND n.przybycie_s <= ? AND n.przybycie_s > ? ORDER BY n.przybycie_s LIMIT 20");
        $q->execute([$teraz, $teraz - TTD_PIRACI_POSTOJ_S]);
        $oznacz = $db->prepare('UPDATE ttd_napady SET powiadomiono = 1 WHERE id = ? AND powiadomiono = 0');
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
            $oznacz->execute([(int) $r['id']]);
            if (!$oznacz->rowCount()) continue;
            $nazwa = ttd_nazwa_statku((string) $r['firma_id'], (string) $r['statek_id']);
            $bez = ['targ' => 'Bez rozkazu kapitan spróbuje się targować.', 'odmowa' => 'Bez rozkazu kapitan spróbuje się przebić.'][$r['rozkaz_piraci'] ?? ''] ?? 'Bez rozkazu kapitan ustąpi.';
            ttd_powiadom_firme((string) $r['firma_id'], 'alarm', 'Piraci: ' . $nazwa,
                "Piraci zablokowali {$nazwa} na krawędzi systemu {$r['planeta']} i żądają wyrzucenia " . number_format((float) $r['zadanie_pct'], 0) . "% ładunku, inaczej ostrzelają statek. "
                . 'Rozkaz wydasz w oknie statku w Transporcie. ' . $bez);
        }
    } catch (Throwable $e) { dziennik_bledow('ttd_piraci_powiadom: ' . $e->getMessage()); }
}

// Ostatni napad każdej trasy z dwóch dni świata (tylko te, które już się zaczęły) — do okna statku.
function ttd_piraci_trasy(array $ids): array
{
    if (!$ids || !ttd_piraci_dostepni()) return [];
    $teraz = czas_teraz();
    $q = polaczenie_bazy()->prepare('SELECT n.*, g.nazwa AS towar_nazwa FROM ttd_napady n LEFT JOIN gosp_towary g ON g.kod = n.towar
        WHERE n.trasa_id IN (' . implode(',', array_fill(0, count($ids), '?')) . ') AND n.przybycie_s <= ? AND n.przybycie_s > ? ORDER BY n.przybycie_s');
    $q->execute([...array_map('intval', $ids), $teraz, $teraz - 2 * 86400]);
    $w = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $koniec = (int) $r['przybycie_s'] + TTD_PIRACI_POSTOJ_S;
        $w[(int) $r['trasa_id']] = ['id' => (int) $r['id'], 'noga' => (int) $r['noga'], 'planeta' => $r['planeta'], 'przybycie_s' => (int) $r['przybycie_s'],
            'koniec_s' => $koniec, 'towar_nazwa' => $r['towar_nazwa'] ?? $r['towar'], 'ilosc_t' => (float) $r['ilosc_t'], 'zadanie_pct' => (float) $r['zadanie_pct'],
            'decyzja' => $r['decyzja'], 'strata_pct' => $r['strata_pct'] === null ? null : (float) $r['strata_pct'], 'opis' => $r['opis'],
            'trwa' => $r['decyzja'] === null && empty($r['rozliczono']) && $teraz < $koniec];
    }
    return $w;
}

// Ocena zagrożenia trasy dla okna statku: ryzyko przylotu każdej nogi (bez ochrony kontrwywiadu), koszt tej ochrony,
// stały rozkaz, najemna ochrona statku i pule kapitana na trzy rozkazy.
function ttd_piraci_ocena(array $r, ?array $statek): ?array
{
    if (!ttd_piraci_dostepni()) return null;
    $kap = ttd_piraci_kapitan((string) $r['firma_id'], (string) $r['statek_id']);
    $w = ['kontrwywiad' => !empty($r['kontrwywiad']), 'rozkaz' => (string) ($r['rozkaz_piraci'] ?? ''), 'ochrona' => (int) ($statek['ochrona'] ?? 0), 'nogi' => []];
    foreach (ttd_powrot($r) ? [0, 1] : [0] as $noga) {
        $n = ttd_noga($r, $noga);
        $w['nogi'][] = ['ryzyko' => round(ttd_piraci_ryzyko($n, $statek, false, (int) ($r['kursow'] ?? 0), $kap), 4)];
    }
    // Ochrona kontrwywiadowcza: stawka każdego portu i koszt na dobę przy obecnym czasie obiegu.
    $w['kw_porty'] = array_map(fn($p) => ['planeta' => (string) $p, 'kr' => ttd_kontrwywiad_port((string) $p)], [$r['a_nazwa'], $r['b_nazwa']]);
    $w['kw_kr_doba'] = (int) round(array_sum(array_column($w['kw_porty'], 'kr')) * 86400 / max(3600, (int) ($r['obieg_s'] ?? 0)));
    $w['mnoznik'] = TTD_KONTRWYWIAD_MNOZNIK;
    $w['ochrony'] = array_map(fn($o, $poziom) => ['poziom' => $poziom, 'nazwa' => $o['nazwa'], 'kr_doba' => $o['kr_doba']], TTD_OCHRONA, array_keys(TTD_OCHRONA));
    $w['pule'] = ttd_piraci_pule($kap, $statek);
    $w['polisy'] = ttd_polisa_ocena($r, $statek, $kap); // null: baza bez SQL 112
    return $w;
}

// Koszt najemnej ochrony statku na dobę.
function ttd_piraci_ochrona_kr(array $s): float
{
    return (float) (TTD_OCHRONA[(int) ($s['ochrona'] ?? 0)]['kr_doba'] ?? 0);
}

// Napady z ostatnich dni na mapie: planety jawne, liczba napadów i ostatni.
function ttd_piraci_mapa(): array
{
    if (!ttd_piraci_dostepni()) return [];
    $teraz = czas_teraz();
    try {
        $q = polaczenie_bazy()->prepare('SELECT n.planeta, COUNT(*) AS ile, MAX(n.przybycie_s) AS ostatni, MAX(p.x) AS x, MAX(p.y) AS y FROM ttd_napady n
            JOIN mapa_planety p ON p.nazwa = n.planeta WHERE n.przybycie_s <= ? AND n.przybycie_s > ? GROUP BY n.planeta');
        $q->execute([$teraz, $teraz - TTD_PIRACI_DNI_MAPY * 86400]);
        $w = [];
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
            if (!publ_jawna((string) $r['planeta'])) continue;
            $w[] = ['planeta' => $r['planeta'], 'x' => (float) $r['x'], 'y' => (float) $r['y'], 'ile' => (int) $r['ile'], 'ostatni_s' => (int) $r['ostatni']];
        }
        return $w;
    } catch (Throwable $e) { dziennik_bledow('ttd_piraci_mapa: ' . $e->getMessage()); return []; }
}

function obsluz_ttd_piraci(string $akcja, bool $post): void
{
    switch ($akcja) {
        case 'ttd_napad_decyzja':
            // Rozkaz dla kapitana w czasie ultimatum: wyrzuc (oddać, ile żądają), targ (targować się), odmowa (przebić się).
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            if (!ttd_piraci_dostepni()) blad('Brak aktualizacji SQL: piraci (183).');
            ttd_rozlicz();
            $w = wejscie();
            $decyzja = (string) ($w['decyzja'] ?? '');
            if (!in_array($decyzja, ['wyrzuc', 'targ', 'odmowa'], true)) blad('Nieznany rozkaz.');
            $firmy = ttd_moje_firmy($u);
            $db = polaczenie_bazy();
            $q = $db->prepare('SELECT * FROM ttd_napady WHERE id = ?');
            $q->execute([(int) ($w['id'] ?? 0)]);
            $r = $q->fetch(PDO::FETCH_ASSOC);
            if (!$r || !isset($firmy[(string) $r['firma_id']])) blad('Nie ma takiego zdarzenia w twoich firmach.', 404);
            $teraz = czas_teraz();
            if ($r['decyzja'] !== null || !empty($r['rozliczono']) || $teraz >= (int) $r['przybycie_s'] + TTD_PIRACI_POSTOJ_S) blad('Za późno: kapitan już zdecydował.');
            if ($teraz < (int) $r['przybycie_s']) blad('Nie ma takiego zdarzenia w twoich firmach.', 404);
            $statek = ttd_statek_firmy($firmy[(string) $r['firma_id']], (string) $r['statek_id']);
            [$pct, $rodzaj] = ttd_piraci_wynik($r, $decyzja, ttd_piraci_kapitan((string) $r['firma_id'], (string) $r['statek_id'], $teraz), $statek);
            $opis = ttd_piraci_opis($rodzaj, (string) ($statek['nazwa'] ?? 'statek'), (string) $r['planeta'], (float) $r['ilosc_t'] * $pct / 100, $pct);
            $db->prepare('UPDATE ttd_napady SET decyzja = ?, decyzja_s = ?, strata_pct = ?, wynik = ?, opis = ?, powiadomiono = 1 WHERE id = ? AND decyzja IS NULL')
                ->execute([$decyzja, $teraz, $pct, $rodzaj, mb_substr($opis, 0, 255), (int) $r['id']]);
            odpowiedz(['ok' => true, 'opis' => $opis, 'trasy' => ttd_trasy_firm($firmy)]);

        case 'ttd_trasa_kontrwywiad':
        case 'ttd_trasa_rozkaz':
            // Ochrona kontrwywiadowcza trasy (wl 1/0) i stały rozkaz na wypadek blokady (rozkaz: '' — ustąpić, targ, odmowa).
            // Kontrwywiad obejmuje przyloty od najbliższego cyklu (plany napadów są z początku cyklu).
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            if (!ttd_kol_kontrwywiad()) blad('Brak aktualizacji SQL: piraci (183).');
            $w = wejscie();
            $firmy = ttd_moje_firmy($u);
            $q = polaczenie_bazy()->prepare('SELECT firma_id FROM ttd_trasy WHERE id = ?');
            $q->execute([(int) ($w['id'] ?? 0)]);
            if (!isset($firmy[(string) $q->fetchColumn()])) blad('Nie ma takiej trasy w twoich firmach.', 404);
            if ($akcja === 'ttd_trasa_kontrwywiad') {
                polaczenie_bazy()->prepare('UPDATE ttd_trasy SET kontrwywiad = ? WHERE id = ?')->execute([empty($w['wl']) ? 0 : 1, (int) $w['id']]);
            } else {
                $rozkaz = (string) ($w['rozkaz'] ?? '');
                if (!in_array($rozkaz, ['', 'targ', 'odmowa'], true)) blad('Nieznany rozkaz.');
                polaczenie_bazy()->prepare('UPDATE ttd_trasy SET rozkaz_piraci = ? WHERE id = ?')->execute([$rozkaz === '' ? null : $rozkaz, (int) $w['id']]);
            }
            odpowiedz(['ok' => true, 'trasy' => ttd_trasy_firm($firmy)]);

        case 'ttd_statek_ochrona':
            // Najemna ochrona na pokładzie: poziom 0 (bez ochrony) – 3. Płatna z kosztami stałymi firmy, od razu.
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $w = wejscie();
            $fid = (string) ($w['firma_id'] ?? '');
            $sid = (string) ($w['statek_id'] ?? '');
            $poziom = (int) ($w['poziom'] ?? 0);
            if ($poziom !== 0 && !isset(TTD_OCHRONA[$poziom])) blad('Nie ma takiej ochrony.');
            $firmy = ttd_moje_firmy($u);
            if (!isset($firmy[$fid]) || !ttd_statek_firmy($firmy[$fid], $sid)) blad('Nie ma takiego statku w twoich firmach.', 404);
            ttd_rozlicz(); // koszty stałe do teraz po starej stawce
            zmien('firmy', function (&$wszystko) use ($fid, $sid, $poziom) {
                foreach ($wszystko['firmy'] as &$f) {
                    if ((string) $f['id'] !== $fid) continue;
                    foreach ($f['dane']['flota'] as &$s) {
                        if ((string) ($s['id'] ?? '') !== $sid) continue;
                        if ($poziom) $s['ochrona'] = $poziom; else unset($s['ochrona']);
                    }
                }
            }, firmy_puste());
            odpowiedz(['ok' => true, 'trasy' => ttd_trasy_firm(ttd_moje_firmy($u))]);
    }
}
