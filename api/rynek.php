<?php
// ECONOMY 2.0 — RYNEK PLANETARNY (etap E4). Projekt: docs/economy2/03_rynek_transport.md, rozdz. 3–7; różnice w kodzie:
// 05_architektura_wdrozenie.md, 36.4. Tabele: api/migracje/171_rynek_planety.sql (SQL 091).
//
// Cena, marża i głębokość rynku to dalej ttd_rynek() i ttd_cena() (api/ttd.php): jedna cena dla transportu i dla zakładów.
// Tu dochodzą: wydarzenia i korekty MG, chłonność rynku (ile kupi na dobę od zakładów na miejscu), cena referencyjna,
// NPC ostatniej szansy (skupują taniej i dostarczają drożej, w granicach budżetu i dobowego limitu).
//
// Stan rynku w trakcie rozliczenia żyje w pamięci (rynek_stan) i trafia do bazy raz, na końcu (rynek_zapisz). Zmienia go tylko
// kod trzymający blokadę nr 0 (gosp_rozlicz). Wyjątek to ttd_zapasy: tam pisze też transport, dlatego zapis jest różnicowy.
//
// Akcje:
//   rynek_planeta   GET  ?planeta= : sytuacja, wydarzenia, dla każdego towaru cena sprzedaży i zakupu na miejscu, wolna chłonność
//   rynek_kwota     GET  ?planeta= &towar= &ilosc= (ujemna = kupno): wycena bez zapisu
//   mg_rynek        GET  ustawienia planet i korekty (bez ?planeta=) albo jedna planeta
//   mg_rynek_korekta POST {planeta, towar, co, mnoznik, dni, powod} | {usun: id, powod}
//   mg_planeta_zapisz POST {planeta, bezpieczenstwo, sytuacja, rynek_otwarty, udzial_max, placa_kr_doba, powod}
//   mg_npc_budzet   POST {planeta, mnoznik, odnow, powod}
//   mg_przeplywy    GET  ?planeta= &dni= : co i za ile zakłady kupiły i sprzedały

declare(strict_types=1);

const RYNEK_BEZP_REGIONU = [0 => 5, 1 => 5, 2 => 4, 3 => 4, 4 => 3, 5 => 3, 6 => 2, 7 => 1, 8 => 1, 9 => 1]; // region mapy → bezpieczeństwo
const RYNEK_BEZPIECZENSTWO = [1 => 'bezprawie', 2 => 'słabe', 3 => 'zwykłe', 4 => 'dobre', 5 => 'pełna kontrola Imperium'];
const RYNEK_SYTUACJE = ['stabilna', 'napieta', 'kryzys', 'wojna', 'blokada'];
const RYNEK_CO = ['cena', 'popyt', 'podaz', 'chlonnosc'];
const RYNEK_NPC_ODNOWA_DOB = 7;

function rynek_dostepny(): bool
{
    return tabela_sql_dostepna('gosp_transakcje_rynku'); // ostatnia tabela migracji: gdy jest, są wszystkie
}

function rynek_wymagaj_tabel(): void
{
    if (!rynek_dostepny()) blad('Rynek planet nie jest jeszcze włączony: MG musi zaimportować plik 091_rynek_planety.sql.', 503);
}

// ---------- planeta ----------

// Regiony planet: [nazwa małymi => ['id', 'nazwa', 'region']]. Jedna planeta to jedno zapytanie; rynek_wczytaj_mape() bierze całą mapę.
function &rynek_mapa(): array
{
    static $m = [];
    return $m;
}

function rynek_wczytaj_mape(): void
{
    $m = &rynek_mapa();
    foreach (polaczenie_bazy()->query('SELECT id, nazwa, region FROM mapa_planety ORDER BY id DESC')->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $m[mb_strtolower((string) $r['nazwa'])] = ['id' => (int) $r['id'], 'nazwa' => (string) $r['nazwa'], 'region' => (int) $r['region']];
    }
}

function rynek_planeta_mapy(string $planeta): ?array
{
    $m = &rynek_mapa();
    $k = mb_strtolower($planeta);
    if (!array_key_exists($k, $m)) {
        $q = polaczenie_bazy()->prepare('SELECT id, nazwa, region FROM mapa_planety WHERE nazwa = ? ORDER BY id LIMIT 1');
        $q->execute([$planeta]);
        $r = $q->fetch(PDO::FETCH_ASSOC);
        $m[$k] = $r ? ['id' => (int) $r['id'], 'nazwa' => (string) $r['nazwa'], 'region' => (int) $r['region']] : null;
    }
    return $m[$k];
}

// Wiersze gosp_planety: [nazwa małymi => wiersz]. Jest ich tyle, ile planet zmienił MG albo obsłużyli NPC.
function &rynek_ustawienia(bool $odNowa = false): array
{
    static $w = null;
    if ($w === null || $odNowa) {
        $w = [];
        if (rynek_dostepny()) {
            foreach (polaczenie_bazy()->query('SELECT * FROM gosp_planety')->fetchAll(PDO::FETCH_ASSOC) as $r) {
                foreach (['planeta_id', 'rynek_otwarty', 'npc_s'] as $k) $r[$k] = (int) $r[$k];
                foreach (['npc_mnoznik', 'npc_skup_kr', 'npc_dostawy_kr'] as $k) $r[$k] = (float) $r[$k];
                $w[mb_strtolower((string) $r['planeta'])] = $r;
            }
        }
    }
    return $w;
}

function rynek_ustawienie(string $planeta): array
{
    $w = &rynek_ustawienia();
    return $w[mb_strtolower($planeta)] ?? ['planeta_id' => 0, 'planeta' => $planeta, 'bezpieczenstwo' => null, 'sytuacja' => 'stabilna', 'rynek_otwarty' => 1,
        'udzial_max' => null, 'placa_kr_doba' => null, 'npc_mnoznik' => 1.0, 'npc_budzet_kr' => null, 'npc_s' => 0, 'npc_skup_kr' => 0.0, 'npc_dostawy_kr' => 0.0];
}

// Blokada planety zamyka rynek na miejscu tak samo jak wyłącznik MG.
function rynek_otwarty(string $planeta): bool
{
    $u = rynek_ustawienie($planeta);
    return $u['rynek_otwarty'] && $u['sytuacja'] !== 'blokada';
}

function rynek_bezpieczenstwo(string $planeta): int
{
    $u = rynek_ustawienie($planeta)['bezpieczenstwo'];
    if ($u !== null) return max(1, min(5, (int) $u));
    return RYNEK_BEZP_REGIONU[rynek_planeta_mapy($planeta)['region'] ?? 6] ?? 2;
}

// Zakłada wiersz planety z wartościami domyślnymi. Wołać w transakcji zmiany.
function rynek_planeta_zaloz(string $planeta): array
{
    $p = rynek_planeta_mapy($planeta) ?? blad('Nie ma takiej planety: ' . $planeta, 404);
    $w = &rynek_ustawienia();
    $k = mb_strtolower($p['nazwa']);
    if (!isset($w[$k])) {
        polaczenie_bazy()->prepare('INSERT IGNORE INTO gosp_planety (planeta_id, planeta) VALUES (?,?)')->execute([$p['id'], $p['nazwa']]);
        $w[$k] = ['planeta_id' => $p['id'], 'planeta' => $p['nazwa']] + rynek_ustawienie($p['nazwa']);
    }
    return $p;
}

// ---------- towary, korekty i wydarzenia ----------

function rynek_towary(): array
{
    static $w = null;
    if ($w === null) {
        $w = [];
        foreach (polaczenie_bazy()->query('SELECT kod, nazwa, kategoria, cena_bazowa_kr_t FROM gosp_towary')->fetchAll(PDO::FETCH_ASSOC) as $r) {
            $w[(string) $r['kod']] = ['nazwa' => (string) $r['nazwa'], 'kategoria' => (string) $r['kategoria'], 'cena' => (float) $r['cena_bazowa_kr_t']];
        }
    }
    return $w;
}

function rynek_korekty(): array
{
    static $w = null;
    return $w ??= rynek_dostepny() ? polaczenie_bazy()->query('SELECT * FROM gosp_rynek_korekty ORDER BY id DESC')->fetchAll(PDO::FETCH_ASSOC) : [];
}

// Mnożniki ceny, popytu, podaży i chłonności w chwili $t: wydarzenia razy korekty MG. Bez nich same jedynki.
function rynek_mnozniki(string $planeta, string $towar, int $t): array
{
    static $pamiec = [];
    $t = intdiv($t, 3600) * 3600;
    $k = mb_strtolower($planeta) . '|' . $towar . '|' . $t;
    if (isset($pamiec[$k])) return $pamiec[$k];
    if (count($pamiec) > 20000) $pamiec = [];
    gosp_wymagaj('gosp_wydarzenia');
    $g = gosp_wyd_mnozniki($planeta, $t, $towar, rynek_towary()[$towar]['kategoria'] ?? '');
    $w = [];
    foreach (RYNEK_CO as $co) $w[$co] = $g[$co] ?? 1.0;
    // Tło planety bez tego, co przejęli gracze, i wahania wydobycia (SQL 092).
    if (tabela_sql_dostepna('gosp_zaklady_historia')) { gosp_wymagaj('zaklady_silnik'); $w['podaz'] *= zak_mnoznik_tla($planeta, $towar, $t); }
    foreach (rynek_korekty() as $x) {
        if ($t < (int) $x['od_s'] - 3600 || ($x['do_s'] !== null && $t >= (int) $x['do_s'])) continue;
        if ($x['planeta'] !== '' && mb_strtolower((string) $x['planeta']) !== mb_strtolower($planeta)) continue;
        if ($x['towar'] !== '' && $x['towar'] !== $towar) continue;
        $w[$x['co']] *= (float) $x['mnoznik'];
    }
    foreach ($w as &$m) $m = max(0.05, min(5.0, $m));
    unset($m);
    return $pamiec[$k] = $w;
}

// Rynek w chwili $t (ttd_rynek z wydarzeniami) i to, ile kupi od zakładów na dobę ('chlonnosc'). Pamiętane na godzinę świata.
function rynek_chwila(string $planeta, string $towar, int $t): array
{
    static $pamiec = [];
    $k = mb_strtolower($planeta) . '|' . $towar . '|' . intdiv($t, 3600);
    if (isset($pamiec[$k])) return $pamiec[$k];
    if (count($pamiec) > 5000) $pamiec = [];
    $r = ttd_rynek($planeta, $towar, $t);
    // Udział obrotu: od eksportera (sam ma za dużo) do importera.
    $kE = gosp_oplata('rynek_k_eksport', 0.03);
    $kS = gosp_oplata('rynek_k_srodek', 0.06);
    $kI = gosp_oplata('rynek_k_import', 0.15);
    $p = max(-0.5, min(0.5, $r['poziom'])) * 2;
    $u = $p < 0 ? $kS + ($kS - $kE) * $p : $kS + ($kI - $kS) * $p;
    $baza = max(1.0, (float) (rynek_towary()[$towar]['cena'] ?? $r['baza']));
    $r['min_t'] = gosp_oplata('rynek_min_kr', 100000) / $baza;
    $r['chlonnosc'] = max($r['min_t'], $u * $r['obrot']) * rynek_mnozniki($planeta, $towar, $t)['chlonnosc'];
    $r['delta'] = gosp_oplata('rynek_prowizja', 0.1) * $r['marza'];
    $r['baza_kr_t'] = $baza;
    return $pamiec[$k] = $r;
}

// ---------- stan rynku w pamięci ----------

// [planeta małymi => [towar => stan, '#' => true, gdy wczytano całą planetę]]
function &rynek_pamiec(): array
{
    static $w = [];
    return $w;
}

// Wczytuje stan wszystkich towarów podanych planet jednym zapytaniem na tabelę.
function rynek_wczytaj(array $planety): void
{
    $w = &rynek_pamiec();
    $db = polaczenie_bazy();
    $planety = array_values(array_filter(array_unique($planety), fn($p) => !isset($w[mb_strtolower($p)]['#'])));
    foreach (array_chunk($planety, 200) as $porcja) {
        foreach ($porcja as $p) $w[mb_strtolower($p)] = ['#' => true]; // brak wiersza = nic nie było, bez osobnego pytania
        $lista = implode(',', array_fill(0, count($porcja), '?'));
        $q = $db->prepare("SELECT planeta, towar, zapas_t, czas_s FROM ttd_zapasy WHERE planeta IN ({$lista})");
        $q->execute($porcja);
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
            $s = &rynek_stan((string) $r['planeta'], (string) $r['towar']);
            $s['z0'] = (float) $r['zapas_t'];
            $s['zs'] = (int) $r['czas_s'];
            unset($s);
        }
        $q = $db->prepare("SELECT * FROM gosp_rynek_stan WHERE planeta IN ({$lista})");
        $q->execute($porcja);
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
            $s = &rynek_stan((string) $r['planeta'], (string) $r['towar']);
            $s['ref'] = $r['cena_ref'] === null ? null : (float) $r['cena_ref'];
            $s['ref_s'] = (int) $r['ref_s'];
            $s['skup'] = (float) $r['skup_t'];
            $s['nskup'] = (float) $r['npc_skup_t'];
            $s['ndost'] = (float) $r['npc_dost_t'];
            $s['s'] = (int) $r['stan_s'];
            unset($s);
        }
    }
}

// Stan jednego towaru (referencja). z0/zs: zapas z bazy; d: własna zmiana w chwili 's'; skup, nskup, ndost: zajęte limity.
function &rynek_stan(string $planeta, string $towar): array
{
    $w = &rynek_pamiec();
    $k = mb_strtolower($planeta);
    if (!isset($w[$k]['#'])) rynek_wczytaj([$planeta]);
    if (!isset($w[$k][$towar])) {
        $w[$k][$towar] = ['planeta' => $planeta, 'towar' => $towar, 'z0' => 0.0, 'zs' => 0, 'd' => 0.0, 'ref' => null, 'ref_s' => 0, 'skup' => 0.0, 'nskup' => 0.0,
            'ndost' => 0.0, 's' => 0, 'kup' => 0.0, 'sprz' => 0.0, 'zm' => false];
    }
    return $w[$k][$towar];
}

function rynek_zapas(array $s, int $t): float
{
    return $s['z0'] * 0.5 ** (max(0, $t - $s['zs']) / TTD_ZAPAS_POLOKRES_S) + $s['d'];
}

// Przesuwa stan do chwili $t: wygasa własna zmiana zapasu, zwalniają się limity, średnia idzie za ceną. Zwraca rynek_chwila.
function rynek_do_chwili(array &$s, int $t): array
{
    $t = max($t, $s['s']);
    $r = rynek_chwila($s['planeta'], $s['towar'], $t);
    $dt = $s['s'] > 0 ? $t - $s['s'] : 0;
    if ($dt > 0) {
        $s['d'] *= 0.5 ** ($dt / TTD_ZAPAS_POLOKRES_S);
        $dni = $dt / 86400;
        $s['skup'] = max(0.0, $s['skup'] - $r['chlonnosc'] * $dni);
        $s['nskup'] = max(0.0, $s['nskup'] - rynek_npc_limit($r, 'skup') * $dni);
        $s['ndost'] = max(0.0, $s['ndost'] - rynek_npc_limit($r, 'dostawy') * $dni);
    }
    $s['s'] = $t;
    $cena = ttd_cena($r, rynek_zapas($s, $t));
    if ($s['ref'] === null) $s['ref'] = $cena;
    elseif ($t > $s['ref_s']) $s['ref'] += ($cena - $s['ref']) * (1 - 0.5 ** (($t - $s['ref_s']) / 86400));
    $s['ref_s'] = max($s['ref_s'], $t);
    return $r;
}

// ---------- NPC ostatniej szansy ----------

// Dobowy limit w tonach.
function rynek_npc_limit(array $r, string $co): float
{
    return $co === 'skup'
        ? max($r['min_t'], gosp_oplata('npc_skup_udzial', 0.03) * $r['obrot'])
        : max(gosp_oplata('npc_dostawy_min_kr', 400000) / $r['baza_kr_t'], gosp_oplata('npc_dostawy_udzial', 0.05) * $r['obrot']);
}

// [stan, najwyższy] budżet skupu na planecie w chwili $t.
function rynek_npc_budzet(string $planeta, int $t): array
{
    $u = rynek_ustawienie($planeta);
    $max = $u['npc_mnoznik'] * max(200000.0, gosp_oplata('npc_budzet_beta', 0.0005) * ttd_pkb_bazowe($planeta) * (1 + ttd_rozwoj($planeta)));
    if ($u['npc_budzet_kr'] === null) return [$max, $max];
    return [min($max, (float) $u['npc_budzet_kr'] + $max / RYNEK_NPC_ODNOWA_DOB * max(0, $t - $u['npc_s']) / 86400), $max];
}

// Zmiana budżetu i liczników w pamięci; do bazy idzie w rynek_zapisz().
function rynek_npc_wydaj(string $planeta, int $t, float $skup, float $dostawy): void
{
    [$b] = rynek_npc_budzet($planeta, $t);
    $p = rynek_planeta_zaloz($planeta);
    $w = &rynek_ustawienia();
    $x = &$w[mb_strtolower($p['nazwa'])];
    $x['npc_budzet_kr'] = max(0.0, $b - $skup);
    $x['npc_s'] = max($x['npc_s'], $t);
    $x['npc_skup_kr'] += $skup;
    $x['npc_dostawy_kr'] += $dostawy;
    $x['zm'] = true;
}

// ---------- sprzedaż i kupno na miejscu ----------

// Ile i za ile: wspólny rachunek wyceny i prawdziwej transakcji. $s jest już przesunięty do chwili $t.
// Zwraca ['t', 'kr', 'npc_t', 'npc_kr'].
function rynek_licz(array $s, array $r, bool $sprzedaz, float $q, int $t, float $dni, bool $npc, bool $cale = false): array
{
    $w = ['t' => 0.0, 'kr' => 0.0, 'npc_t' => 0.0, 'npc_kr' => 0.0];
    if ($q <= 0 || !rynek_otwarty($s['planeta'])) return $w;
    $mn = max(1.0, $dni);
    $zapas = rynek_zapas($s, $t);
    if ($sprzedaz) {
        $ile = max(0.0, min($q, $r['chlonnosc'] * $mn - $s['skup'], $r['glebia'] * $mn));
        if ($cale) $ile = floor($ile);
        $cena = max(0.0, ttd_cena($r, $zapas + $ile / 2) - $r['delta']);
    } else {
        // Towar na rynku jak dla transportu (ttd_magazyn): dwie doby produkcji albo pół obrotu, z zapasem po dostawach.
        $ile = max(0.0, min($q, ($r['prod'] > 0 ? 2 * $r['prod'] : 0.5 * $r['obrot']) * $mn + $zapas, $r['glebia'] * $mn));
        if ($cale) $ile = floor($ile);
        $cena = ttd_cena($r, $zapas - $ile / 2) + $r['delta'];
    }
    $w['t'] = $ile;
    $w['kr'] = $ile * $cena;
    $reszta = $q - $ile;
    if (!$npc || $reszta <= 0) return $w;
    [$b, $max] = rynek_npc_budzet($s['planeta'], $t);
    if ($max <= 0) return $w;
    if ($sprzedaz) {
        $n = max(0.0, min($reszta, rynek_npc_limit($r, 'skup') * $mn - $s['nskup']));
        if ($cale) $n = floor($n);
        $wart = $n * $s['ref'];
        $kr = $wart * (0.60 + 0.10 * min(1.0, $b / $max)) / (1 + 0.05 * $wart / $max);
        if ($kr > $b) {
            $n *= $b / $kr;
            if ($cale) {
                $n = floor($n);
                $wart = $n * $s['ref'];
                $kr = $wart * (0.60 + 0.10 * min(1.0, $b / $max)) / (1 + 0.05 * $wart / $max);
            } else $kr = $b;
        }
    } else {
        $limit = rynek_npc_limit($r, 'dostawy') * $mn;
        $n = max(0.0, min($reszta, $limit - $s['ndost']));
        if ($cale) $n = floor($n);
        $kr = $n * $s['ref'] * (1.30 + 0.20 * min(1.0, ($s['ndost'] + $n / 2) / $limit));
    }
    $w['npc_t'] = $n;
    $w['npc_kr'] = $kr;
    return $w;
}

// Planeta kupuje od zakładu najwyżej $q ton. $dni: długość odcinka, z którego pochodzi towar (limit dobowy × dni, najmniej doba).
function rynek_sprzedaj(string $planeta, string $towar, float $q, int $t, float $dni = 0.0, bool $npc = false, bool $cale = false): array
{
    $s = &rynek_stan($planeta, $towar);
    $r = rynek_do_chwili($s, $t);
    $w = rynek_licz($s, $r, true, $q, $s['s'], $dni, $npc, $cale);
    $s['d'] += $w['t'];
    $s['skup'] += $w['t'];
    $s['nskup'] += $w['npc_t'];
    $s['sprz'] += $w['t'] + $w['npc_t'];
    $s['zm'] = $s['zm'] || $w['t'] + $w['npc_t'] > 0;
    if ($w['npc_kr'] > 0) rynek_npc_wydaj($planeta, $s['s'], $w['npc_kr'], 0.0);
    return $w;
}

// Zakład kupuje najwyżej $q ton: najpierw z rynku, reszta (gdy $npc) od dostawców NPC, drożej.
function rynek_kup(string $planeta, string $towar, float $q, int $t, float $dni = 0.0, bool $npc = false, bool $cale = false): array
{
    $s = &rynek_stan($planeta, $towar);
    $r = rynek_do_chwili($s, $t);
    $w = rynek_licz($s, $r, false, $q, $s['s'], $dni, $npc, $cale);
    $s['d'] -= $w['t'];
    $s['ndost'] += $w['npc_t'];
    $s['kup'] += $w['t'] + $w['npc_t'];
    $s['zm'] = $s['zm'] || $w['t'] + $w['npc_t'] > 0;
    if ($w['npc_kr'] > 0) rynek_npc_wydaj($planeta, $s['s'], 0.0, $w['npc_kr']);
    return $w;
}

// Zapis zmienionych stanów, w stałej kolejności. Transport mógł w tym czasie zmienić ttd_zapasy, dlatego dopisujemy różnicę
// do tego, co jest w bazie (wygasłego do wspólnej chwili), i nigdy nie cofamy czasu wiersza.
function rynek_zapisz(int $t): void
{
    $db = polaczenie_bazy();
    $w = &rynek_pamiec();
    ksort($w);
    $zapas = $db->prepare('INSERT INTO ttd_zapasy (planeta, towar, zapas_t, czas_s) VALUES (?,?,?,?)
        ON DUPLICATE KEY UPDATE zapas_t = IF(czas_s <= ?, zapas_t * POW(0.5, (? - czas_s) / ?) + ?, zapas_t + ? * POW(0.5, (czas_s - ?) / ?)),
            czas_s = GREATEST(czas_s, ?)');
    $stan = $db->prepare('INSERT INTO gosp_rynek_stan (planeta, towar, cena_ref, ref_s, skup_t, npc_skup_t, npc_dost_t, stan_s, kupiono_t, sprzedano_t) VALUES (?,?,?,?,?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE cena_ref = VALUES(cena_ref), ref_s = VALUES(ref_s), skup_t = VALUES(skup_t), npc_skup_t = VALUES(npc_skup_t), npc_dost_t = VALUES(npc_dost_t),
            stan_s = VALUES(stan_s), kupiono_t = kupiono_t + VALUES(kupiono_t), sprzedano_t = sprzedano_t + VALUES(sprzedano_t)');
    $h = TTD_ZAPAS_POLOKRES_S;
    foreach (array_keys($w) as $k) {
        $kody = array_filter(array_keys($w[$k]), fn($x) => $x !== '#');
        sort($kody);
        foreach ($kody as $kod) {
            $s = &$w[$k][$kod];
            if ($s['zm']) {
                $r = rynek_do_chwili($s, $t);
                $ts = $s['s'];
                $d = round($s['d'], 1);
                if (abs($d) >= 0.1) {
                    $zapas->execute([$s['planeta'], $kod, $d, $ts, $ts, $ts, $h, $d, $d, $ts, $h, $ts]);
                    if (function_exists('archiwum_notuj')) archiwum_notuj('rynek', "{$s['planeta']}|{$kod}", $ts, ttd_cena($r, rynek_zapas($s, $ts)));
                }
                $stan->execute([$s['planeta'], $kod, round($s['ref'], 4), $s['ref_s'], round($s['skup'], 3), round($s['nskup'], 3), round($s['ndost'], 3), $ts,
                    round($s['kup'], 3), round($s['sprz'], 3)]);
            }
            unset($s);
        }
    }
    $w = []; // następne użycie czyta z bazy
    $u = &rynek_ustawienia();
    ksort($u);
    $q = $db->prepare('UPDATE gosp_planety SET npc_budzet_kr = ?, npc_s = ?, npc_skup_kr = ?, npc_dostawy_kr = ? WHERE planeta_id = ?');
    foreach (array_keys($u) as $k) {
        if (empty($u[$k]['zm'])) continue;
        $q->execute([round((float) $u[$k]['npc_budzet_kr'], 2), $u[$k]['npc_s'], round($u[$k]['npc_skup_kr'], 2), round($u[$k]['npc_dostawy_kr'], 2), $u[$k]['planeta_id']]);
        unset($u[$k]['zm']);
    }
}

// Przed rozliczeniem i po wycofanej transakcji: pamięć nie może się różnić od bazy.
function rynek_zapomnij(): void
{
    $w = &rynek_pamiec();
    $w = [];
    rynek_ustawienia(true);
}

// Transakcje zakładów zbiorczo w oknach (co najmniej doba świata): [['zaklad_id','planeta','towar','strona','kontrahent','t','kr'], …].
function rynek_transakcje_zapisz(array $lista, int $t): void
{
    $okno = max(86400, gosp_okno_s());
    $od = intdiv($t, $okno) * $okno;
    $q = polaczenie_bazy()->prepare('INSERT INTO gosp_transakcje_rynku (okno_s, planeta, towar, strona, kontrahent, zaklad_id, ilosc_t, wartosc_kr, do_s) VALUES (?,?,?,?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE ilosc_t = ilosc_t + VALUES(ilosc_t), wartosc_kr = wartosc_kr + VALUES(wartosc_kr), do_s = GREATEST(do_s, VALUES(do_s))');
    foreach ($lista as $x) if ($x['t'] > 0) $q->execute([$od, $x['planeta'], $x['towar'], $x['strona'], $x['kontrahent'], $x['zaklad_id'], $x['t'], $x['kr'], $t]);
}

// ---------- odczyt dla gracza ----------

// Wycena bez zapisu. $ilosc > 0: zakład sprzedaje, < 0: zakład kupuje.
function rynek_kwotuj(string $planeta, string $towar, float $ilosc, int $t, bool $npc = true): array
{
    $s = rynek_stan($planeta, $towar); // kopia
    $r = rynek_do_chwili($s, $t);
    $cena = ttd_cena($r, rynek_zapas($s, $s['s']));
    $w = ['cena' => $cena, 'cena_sprzedazy' => max(0.0, round($cena - $r['delta'], 2)), 'cena_zakupu' => round($cena + $r['delta'], 2), 'ref' => round($s['ref'], 2),
        'chlonnosc_t_doba' => round($r['chlonnosc'], 1), 'wolne_t' => round(max(0.0, $r['chlonnosc'] - $s['skup']), 1), 'prod_t_doba' => round($r['prod'], 1), 'zuz_t_doba' => round($r['zuz'], 1)];
    if ($ilosc != 0.0) {
        $x = rynek_licz($s, $r, $ilosc > 0, abs($ilosc), $s['s'], 0.0, $npc, $towar === 'smigacze');
        $w += ['ilosc_t' => round($x['t'], 1), 'wartosc' => (int) round($x['kr']), 'npc_t' => round($x['npc_t'], 1), 'npc_wartosc' => (int) round($x['npc_kr'])];
    }
    return $w;
}

// Kody towarów z notowaniem na planecie.
function rynek_towary_planety(string $planeta): array
{
    $q = polaczenie_bazy()->prepare('SELECT towar FROM gosp_rynek WHERE planeta = ? AND obieg = ? AND produkcja_t_doba + zuzycie_t_doba > 0');
    $q->execute([$planeta, TTD_OBIEG]);
    return $q->fetchAll(PDO::FETCH_COLUMN);
}

function rynek_opis_planety(string $planeta, int $t): array
{
    gosp_wymagaj('gosp_wydarzenia');
    $u = rynek_ustawienie($planeta);
    $b = rynek_bezpieczenstwo($planeta);
    return ['planeta' => $planeta, 'bezpieczenstwo' => $b, 'bezpieczenstwo_opis' => RYNEK_BEZPIECZENSTWO[$b], 'sytuacja' => $u['sytuacja'], 'rynek_otwarty' => rynek_otwarty($planeta),
        'npc' => $u['npc_mnoznik'] > 0, 'wydarzenia' => gosp_wyd_opis($planeta, $t)];
}

function rynek_lista_cen(string $planeta, array $kody, int $t): array
{
    $towary = rynek_towary();
    $w = [];
    foreach ($kody as $kod) {
        if (!isset($towary[$kod])) continue;
        $w[] = ['towar' => $kod, 'nazwa' => $towary[$kod]['nazwa'], 'kategoria' => $towary[$kod]['kategoria'], 'jednostka' => towar_jednostka((string) $kod)] + rynek_kwotuj($planeta, $kod, 0.0, $t);
    }
    usort($w, fn($a, $b) => strcmp($a['nazwa'], $b['nazwa']));
    return $w;
}

// ---------- akcje ----------

function rynek_liczba(mixed $v, float $od, float $do, string $co): ?float
{
    if ($v === null || $v === '') return null;
    if (!is_numeric($v) || (float) $v < $od || (float) $v > $do) blad("{$co}: podaj liczbę od {$od} do {$do}.");
    return (float) $v;
}

function obsluz_rynek(string $akcja, bool $post): void
{
    $u = str_starts_with($akcja, 'mg_') ? wymagaj_mg() : wymagaj_logowania();
    gosp_wymagaj('gosp_rdzen');
    rynek_wymagaj_tabel();
    if ($post !== in_array($akcja, ['mg_rynek_korekta', 'mg_planeta_zapisz', 'mg_npc_budzet'], true)) blad('Zła metoda.', 405);
    $db = polaczenie_bazy();
    $t = czas_teraz();
    $w = $post ? wejscie() : $_GET;
    $tekst = fn(string $k) => is_scalar($w[$k] ?? null) ? trim((string) $w[$k]) : '';

    switch ($akcja) {

        case 'rynek_planeta':
            $p = (string) ttd_planeta($tekst('planeta'), $u)['nazwa'];
            odpowiedz(rynek_opis_planety($p, $t) + ['towary' => rynek_lista_cen($p, rynek_towary_planety($p), $t)]);

        case 'rynek_kwota':
            $p = (string) ttd_planeta($tekst('planeta'), $u)['nazwa'];
            if (!isset(rynek_towary()[$tekst('towar')])) blad('Nie ma takiego towaru.', 404);
            odpowiedz(rynek_kwotuj($p, $tekst('towar'), rynek_liczba($w['ilosc'] ?? 0, -1e9, 1e9, 'Ilość') ?? 0.0, $t));

        case 'mg_rynek':
            if ($tekst('planeta') !== '') {
                $p = (rynek_planeta_mapy($tekst('planeta')) ?? blad('Nie ma takiej planety.', 404))['nazwa'];
                [$b, $max] = rynek_npc_budzet($p, $t);
                odpowiedz(['ustawienia' => rynek_ustawienie($p), 'npc_budzet' => round($b), 'npc_budzet_max' => round($max)]
                    + rynek_opis_planety($p, $t) + ['towary' => rynek_lista_cen($p, rynek_towary_planety($p), $t)]);
            }
            $planety = [];
            foreach (rynek_ustawienia() as $x) {
                [$b, $max] = rynek_npc_budzet((string) $x['planeta'], $t);
                $planety[] = $x + ['budzet' => round($b), 'budzet_max' => round($max), 'bezp' => rynek_bezpieczenstwo((string) $x['planeta'])];
            }
            $towary = [];
            foreach (rynek_towary() as $kod => $x) $towary[] = ['kod' => $kod, 'nazwa' => $x['nazwa']];
            usort($towary, fn($a, $b) => strcmp($a['nazwa'], $b['nazwa']));
            odpowiedz(['planety' => $planety, 'korekty' => array_values(array_filter(rynek_korekty(), fn($k) => $k['do_s'] === null || (int) $k['do_s'] > $t)), 'towary' => $towary]);

        case 'mg_rynek_korekta':
            $powod = gosp_powod();
            if (!empty($w['usun'])) {
                $id = (int) $w['usun'];
                gosp_transakcja(function () use ($db, $id, $u, $akcja, $powod, $t) {
                    $q = $db->prepare('SELECT * FROM gosp_rynek_korekty WHERE id = ? FOR UPDATE');
                    $q->execute([$id]);
                    $x = $q->fetch(PDO::FETCH_ASSOC) ?: blad('Nie ma takiej korekty.', 404);
                    $db->prepare('UPDATE gosp_rynek_korekty SET do_s = ? WHERE id = ?')->execute([$t, $id]);
                    gosp_mg_zapisz($u, $akcja, 'korekta', (string) $id, $powod, $x, ['do_s' => $t]);
                });
                odpowiedz(['ok' => true]);
            }
            $planeta = $tekst('planeta') === '' ? '' : (rynek_planeta_mapy($tekst('planeta')) ?? blad('Nie ma takiej planety.', 404))['nazwa'];
            $towar = $tekst('towar');
            if ($towar !== '' && !isset(rynek_towary()[$towar])) blad('Nie ma takiego towaru.', 404);
            $co = $tekst('co');
            if (!in_array($co, RYNEK_CO, true)) blad('Wybierz, co zmienia korekta.');
            $m = rynek_liczba($w['mnoznik'] ?? null, 0.05, 5, 'Mnożnik') ?? blad('Podaj mnożnik.');
            $dni = rynek_liczba($w['dni'] ?? null, 0.1, 3680, 'Czas trwania');
            $do = $dni === null ? null : $t + (int) round($dni * 86400);
            $nowa = gosp_transakcja(function () use ($db, $planeta, $towar, $co, $m, $t, $do, $powod, $u, $akcja) {
                $db->prepare('INSERT INTO gosp_rynek_korekty (planeta, towar, co, mnoznik, od_s, do_s, powod, mg_id) VALUES (?,?,?,?,?,?,?,?)')
                    ->execute([$planeta, $towar, $co, $m, $t, $do, $powod, (string) $u['id']]);
                $id = (int) $db->lastInsertId();
                gosp_mg_zapisz($u, $akcja, 'korekta', (string) $id, $powod, null, ['planeta' => $planeta, 'towar' => $towar, 'co' => $co, 'mnoznik' => $m, 'do_s' => $do]);
                return $id;
            });
            odpowiedz(['ok' => true, 'id' => $nowa]);

        case 'mg_planeta_zapisz':
            $powod = gosp_powod();
            $po = ['bezpieczenstwo' => rynek_liczba($w['bezpieczenstwo'] ?? null, 1, 5, 'Bezpieczeństwo'), 'sytuacja' => $tekst('sytuacja') ?: 'stabilna',
                'rynek_otwarty' => empty($w['rynek_otwarty']) ? 0 : 1, 'udzial_max' => rynek_liczba($w['udzial_max'] ?? null, 0.01, 1, 'Limit udziału'),
                'placa_kr_doba' => rynek_liczba($w['placa_kr_doba'] ?? null, 10, 10000, 'Płaca')];
            if (!in_array($po['sytuacja'], RYNEK_SYTUACJE, true)) blad('Nieznana sytuacja planety.');
            gosp_transakcja(function () use ($db, $tekst, $u, $akcja, $powod, $po, $t) {
                $p = rynek_planeta_zaloz($tekst('planeta'));
                $przed = rynek_ustawienie($p['nazwa']);
                $db->prepare('UPDATE gosp_planety SET bezpieczenstwo = ?, sytuacja = ?, rynek_otwarty = ?, udzial_max = ?, placa_kr_doba = ?, zmieniono_s = ? WHERE planeta_id = ?')
                    ->execute([...array_values($po), $t, $p['id']]);
                gosp_mg_zapisz($u, $akcja, 'planeta', (string) $p['id'], $powod, $przed, ['planeta' => $p['nazwa']] + $po);
            });
            odpowiedz(['ok' => true]);

        case 'mg_npc_budzet':
            $powod = gosp_powod();
            $m = rynek_liczba($w['mnoznik'] ?? null, 0, 20, 'Mnożnik budżetu') ?? 1.0;
            $odnow = !empty($w['odnow']);
            gosp_transakcja(function () use ($db, $tekst, $u, $akcja, $powod, $m, $odnow, $t) {
                $p = rynek_planeta_zaloz($tekst('planeta'));
                $przed = rynek_ustawienie($p['nazwa']);
                $db->prepare('UPDATE gosp_planety SET npc_mnoznik = ?, npc_budzet_kr = IF(? = 1, NULL, npc_budzet_kr), zmieniono_s = ? WHERE planeta_id = ?')->execute([$m, $odnow ? 1 : 0, $t, $p['id']]);
                gosp_mg_zapisz($u, $akcja, 'planeta', (string) $p['id'], $powod, ['npc_mnoznik' => $przed['npc_mnoznik'], 'npc_budzet_kr' => $przed['npc_budzet_kr']], ['npc_mnoznik' => $m, 'odnowiony' => $odnow]);
            });
            odpowiedz(['ok' => true]);

        case 'mg_przeplywy':
            $od = $t - (int) round((rynek_liczba($w['dni'] ?? null, 1, 368, 'Dni') ?? 30) * 86400);
            $q = $db->prepare('SELECT planeta, towar, strona, kontrahent, SUM(ilosc_t) AS t, SUM(wartosc_kr) AS kr FROM gosp_transakcje_rynku WHERE do_s >= ?'
                . ($tekst('planeta') !== '' ? ' AND planeta = ?' : '') . ' GROUP BY planeta, towar, strona, kontrahent ORDER BY SUM(wartosc_kr) DESC LIMIT 200');
            $q->execute($tekst('planeta') !== '' ? [$od, $tekst('planeta')] : [$od]);
            $towary = rynek_towary();
            odpowiedz(['od_s' => $od, 'wiersze' => array_map(fn($r) => ['planeta' => $r['planeta'], 'towar' => $towary[$r['towar']]['nazwa'] ?? $r['towar'], 'strona' => $r['strona'],
                'kontrahent' => $r['kontrahent'], 't' => round((float) $r['t'], 1), 'kr' => round((float) $r['kr'])], $q->fetchAll(PDO::FETCH_ASSOC))]);
    }
    blad('Nieznana akcja rynku.', 404);
}
