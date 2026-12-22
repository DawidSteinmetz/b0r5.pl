<?php
// ECONOMY 2.0 — SILNIK ZAKŁADÓW (etap E5): wydobycie, przetwórstwo, magazyny, energia, sprzedaż, koszty i windykacja.
// Projekt: docs/economy2/02_obiekty_towary.md (rozdz. 6.4, 8–10), 04_finanse_polityka.md (rozdz. 5 i 6); różnice w kodzie:
// 05_architektura_wdrozenie.md, 36.5. Tabele: api/migracje/172_zaklady.sql (SQL 092). Akcje graczy: api/zaklady.php.
//
// Woła go gosp_rozlicz_do() pod blokadą nr 0. Odcinek (od, do] dzieli się na równe kroki siatki czasu świata, a w każdym kroku:
//   1. elektrownie graczy kupują i spalają paliwo, potem liczy się zasilanie planet,
//   2. kopalnie wydobywają; huty, rafinerie i fabryki biorą surowce z zakładów tej samej firmy na planecie, potem z rynku,
//   3. wyroby idą na rynek planety, reszta do magazynu; co się nie zmieści, tego nie wydobyto ani nie wyprodukowano,
//   4. naliczają się koszty.
// Rynek, złoża i magazyny żyją w tym czasie w pamięci. Do bazy idzie jeden zapis na końcu, niezależnie od liczby kroków.

declare(strict_types=1);

gosp_wymagaj('gosp_rdzen');

const ZAK_KROKI_S = [21600, 43200, 86400, 172800, 432000, 864000]; // najgęściej co 6 h świata; zaległości rzadziej
const ZAK_KROKOW = 60;          // tyle kroków najwyżej w jednym przebiegu, potem siatka rzednie; przy x86400 połowa (krok: doba)
const ZAK_BUDZET_S = 1.5;       // realnego czasu; resztę dokończy następny przebieg
const ZAK_ZLOZE_SLABNIE = 0.3;  // poniżej tej części złoża wydobycie maleje
const ZAK_ZLOZE_KONIEC = 0.02;  // poniżej tej: wyczerpane
const ZAK_ROK_DOB = 368;
const ZAK_REZERWA_MAGAZYNU = 0.9; // tyle magazynu wyrobów najwyżej czeka na statki; reszta zostaje na bieżącą produkcję
const ZAK_DOSTAWY_RAZY = 3;     // dostawy własnym statkiem mieszczą się do trzykrotności zwykłego zapasu surowca
const ZAK_PALIWO = 'paliwo';
const ZAK_PALIWO_T_MWH = 0.05;
// Podział zużycia prądu planety. Przy niedoborze kolejno: Imperium, szpitale, przemysł, na końcu cywile (decyzja autora O8).
const ZAK_PRAD = ['imperium' => 0.05, 'szpitale' => 0.04, 'przemysl' => 0.35];
const ZAK_KOLEJNOSC = ['elektrownia' => 0, 'kopalnia' => 1, 'wydobycie_gazu' => 1, 'przetwornia' => 2, 'huta' => 3, 'fabryka' => 4];

function zaklady_dostepne(): bool
{
    return tabela_sql_dostepna('gosp_zaklady_historia'); // ostatnia tabela migracji: gdy jest, są wszystkie
}

// ---------- słowniki ----------

function zak_slowniki(): array
{
    static $w = null;
    if ($w !== null) return $w;
    $db = polaczenie_bazy();
    $w = ['profile' => [], 'receptury' => [], 'wylanianie' => []];
    foreach ($db->query('SELECT * FROM gosp_profile')->fetchAll(PDO::FETCH_ASSOC) as $r) {
        foreach (['we_dob', 'wy_dob', 'energia_mw'] as $k) $r[$k] = (float) $r[$k];
        foreach (['wydobycie', 'personel', 'utrzymanie_kr', 'budowa_kr', 'budowa_dob'] as $k) $r[$k] = (int) $r[$k];
        $w['profile'][$r['kod']] = $r;
    }
    foreach ($db->query('SELECT * FROM gosp_receptury ORDER BY nazwa')->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $w['receptury'][$r['kod']] = ['typowa_t_doba' => (float) $r['typowa_t_doba'], 'we' => [], 'wy' => []] + $r;
    }
    foreach ($db->query('SELECT * FROM gosp_receptury_towary')->fetchAll(PDO::FETCH_ASSOC) as $r) {
        if (isset($w['receptury'][$r['receptura']])) $w['receptury'][$r['receptura']][$r['rola']][$r['towar']] = (float) $r['na_tone'];
    }
    foreach ($db->query('SELECT * FROM gosp_wylanianie')->fetchAll(PDO::FETCH_ASSOC) as $r) $w['wylanianie'][$r['towar']] = ['typowa_doba' => (float) $r['typowa_doba']] + $r;
    return $w;
}

// Parametry obiektu przy pełnej mocy: 'dobowa' (t wyrobu albo MW elektrowni), koszty i pojemność. $receptura: inna niż ustawiona.
function zak_parametry(array $z, ?string $receptura = null): array
{
    $s = zak_slowniki();
    $p = $s['profile'][$z['profil']];
    $n = (int) $z['poziom'] - 1;
    $r = $receptura ?? $z['receptura'];
    $typowa = $r !== null && isset($s['receptury'][$r]) ? $s['receptury'][$r]['typowa_t_doba'] : ($s['wylanianie'][$z['towar']]['typowa_doba'] ?? 0.0);
    $w = (float) $z['wielkosc'];
    $u = $z['ulepszenia'] ?? [];
    $dobowa = $w * $typowa * (float) $z['jakosc'] * (1 + 0.25 * $n) * ($u['wydajnosc'] ?? 1.0);
    return [
        'dobowa' => $dobowa,
        'personel' => (int) ceil($p['personel'] * $w * 1.2 ** $n * ($u['personel'] ?? 1.0)),
        'utrzymanie' => $p['utrzymanie_kr'] * $w * 1.25 ** $n,
        'mw' => $p['energia_mw'] * $w * 1.2 ** $n * ($u['energia'] ?? 1.0),
        'we_dob' => $p['we_dob'] * ($u['pojemnosc'] ?? 1.0),
        'wy_t' => $dobowa * max($p['wy_dob'] * ($u['pojemnosc'] ?? 1.0), gosp_bufor_dob()),
        'strata' => $u['strata'] ?? 1.0,
        'wydobycie' => (bool) $p['wydobycie'],
    ];
}

function zak_placa(string $planeta): float
{
    return (float) (rynek_ustawienie($planeta)['placa_kr_doba'] ?? gosp_oplata('placa_kr_doba', 150));
}

// Koszty stałe na dobę przy mocy $m (0–1) i zasilaniu $e: konserwacja, płace, prąd.
function zak_koszt_doby(array $par, string $planeta, float $m, float $e = 1.0): array
{
    return ['konserwacja' => $par['utrzymanie'], 'place' => $par['personel'] * zak_placa($planeta) * ($m > 0 ? 1.0 : gosp_oplata('f_postoju', 0.3)),
        'prad' => $par['mw'] * 24 * (0.1 + 0.9 * $m) * $e * gosp_oplata('energia_taryfa', 37.5)];
}

// ---------- złoże ----------

// Wydobycie przez $dni przy tempie $k t/dobę: najpierw równe, od 30% złoża coraz słabsze (rozwiązanie dokładne, część 2, 9.4).
// Zwraca [wydobyto, doba wyczerpania albo null].
function zak_wydobycie(float $z, float $z0, float $k, float $dni): array
{
    $prog = ZAK_ZLOZE_SLABNIE * $z0;
    $koniec = ZAK_ZLOZE_KONIEC * $z0;
    if ($k <= 0 || $dni <= 0 || $z <= $koniec) return [0.0, $z <= $koniec ? 0.0 : null];
    $start = $z;
    $t = 0.0;
    if ($z > $prog) {
        $t1 = min($dni, ($z - $prog) / $k);
        $z -= $k * $t1;
        $t = $t1;
        if ($t >= $dni) return [$start - $z, null];
    }
    $t2 = $prog / $k * log($z / $koniec);
    if ($t + $t2 <= $dni) return [$start - $koniec, $t + $t2];
    $z *= exp(-$k * ($dni - $t) / $prog);
    return [$start - $z, null];
}

// Ile dób do wyczerpania przy tempie $k.
function zak_dni_do_konca(float $z, float $z0, float $k): float
{
    $prog = ZAK_ZLOZE_SLABNIE * $z0;
    $koniec = ZAK_ZLOZE_KONIEC * $z0;
    if ($k <= 0) return INF;
    if ($z <= $koniec) return 0.0;
    return max(0.0, $z - $prog) / $k + $prog / $k * log(min($z, $prog) / $koniec);
}

// ---------- udział graczy w produkcji planety i wahania tła (decyzja autora O7) ----------

// Mnożnik produkcji tła: bez obiektów przejętych przez graczy i z wahaniami wydobycia. Wołany z rynek_mnozniki().
function zak_mnoznik_tla(string $planeta, string $towar, int $t): float
{
    if (!zaklady_dostepne()) return 1.0;
    static $udzialy = null;
    if ($udzialy === null) {
        $udzialy = [];
        foreach (polaczenie_bazy()->query("SELECT planeta, towar, udzial, udzial_do_s FROM gosp_zaklady WHERE udzial > 0 AND status <> 'npc'")->fetchAll(PDO::FETCH_ASSOC) as $r) {
            $udzialy[mb_strtolower((string) $r['planeta']) . '|' . $r['towar']][] = [(float) $r['udzial'], $r['udzial_do_s'] === null ? PHP_INT_MAX : (int) $r['udzial_do_s']];
        }
    }
    $suma = 0.0;
    foreach ($udzialy[mb_strtolower($planeta) . '|' . $towar] ?? [] as [$u, $do]) if ($do > $t) $suma += $u;
    $m = max(0.0, 1 - $suma);
    $w = zak_slowniki()['wylanianie'][$towar] ?? null;
    if ($w && $w['receptura'] === null) {
        // Listy cen całej galaktyki pytają o każdą planetę, więc produkcję surowca bierzemy jednym zapytaniem na surowiec.
        static $prod = [];
        if (!isset($prod[$towar])) {
            $q = polaczenie_bazy()->prepare('SELECT planeta, produkcja_t_doba FROM gosp_rynek WHERE towar = ? AND obieg = ? AND produkcja_t_doba > 0');
            $q->execute([$towar, TTD_OBIEG]);
            $prod[$towar] = [];
            foreach ($q->fetchAll(PDO::FETCH_KEY_PAIR) as $p => $x) $prod[$towar][mb_strtolower((string) $p)] = (float) $x;
        }
        $n = max(1.0, ($prod[$towar][mb_strtolower($planeta)] ?? 0.0) / max(0.1, $w['typowa_doba']));
        $a = max(0.02, min(0.10, 0.30 / sqrt($n)));
        $okres = intdiv($t, 86400 * 5);
        $j = intdiv($okres, 8);
        $v = fn(int $i) => (ttd_los(mb_strtolower($planeta) . ":{$towar}:wahania", (string) $i, 2001) - 1000) / 1000;
        $m *= 1 + $a * ($v($j) + ($v($j + 1) - $v($j)) * ($okres % 8) / 8);
    }
    return $m;
}

// ---------- energia planety ----------

function zak_energia_stala(string $planeta): array
{
    static $w = [];
    $k = mb_strtolower($planeta);
    if (!isset($w[$k])) {
        $potrzeba = max(500.0, ttd_pkb_bazowe($planeta) / max(1.0, gosp_oplata('energia_mw_na_pkb', 50000)));
        $w[$k] = ['potrzeba' => $potrzeba, 'moc' => $potrzeba * (1.1 + ttd_los($k, 'energia', 301) / 1000)];
    }
    return $w[$k];
}

// Krok energii planety. $e: ['zapas_dob', 'moc_mnoznik'] (zmieniane), $gracze: pobór zakładów (MW), $wlasna: moc elektrowni graczy
// pracujących teraz, $przejeta: moc elektrowni, które gracze przejęli od tła. Zwraca zasilanie przemysłu 0–1.
function zak_energia_krok(array &$e, string $planeta, float $gracze, float $wlasna, float $przejeta, int $t, float $dni): float
{
    $s = zak_energia_stala($planeta);
    $g = gosp_wyd_mnozniki($planeta, $t, ZAK_PALIWO, 'paliwo');
    $tlo = max(0.0, $s['moc'] - $przejeta) * $e['moc_mnoznik'] * ($g['energia_moc'] ?? 1.0);
    $potrzeba = $s['potrzeba'] + $gracze;
    $praca = min($tlo, max(0.0, $potrzeba - $wlasna));
    // NPC dowożą tyle paliwa, ile potrzeba, najwyżej 125% zwykłego zużycia; wydarzenie ogranicza dowóz.
    $dowoz = max(1.0, min(1.25, $praca / $s['potrzeba'] + ($e['zapas_dob'] < 30 ? 0.1 : 0.0))) * ($g['energia_paliwo'] ?? 1.0);
    $zmiana = ($dowoz - $praca / $s['potrzeba']) * $dni;
    if ($e['zapas_dob'] + $zmiana <= 0) {
        $praca = min($praca, $dowoz * $s['potrzeba']);
        $e['zapas_dob'] = 0.0;
    } else {
        $e['zapas_dob'] = min(60.0, $e['zapas_dob'] + $zmiana);
    }
    $jest = min($praca + $wlasna, $potrzeba) - $s['potrzeba'] * (ZAK_PRAD['imperium'] + ZAK_PRAD['szpitale']);
    return max(0.0, min(1.0, $jest / ($s['potrzeba'] * ZAK_PRAD['przemysl'] + $gracze)));
}

// ---------- odczyt i zapis obiektów ----------

function zak_rzutuj(array $r): array
{
    foreach (['id', 'planeta_id', 'poziom', 'moc', 'moc_limit', 'auto_sprzedaz', 'auto_npc', 'auto_zakup', 'zakup_npc', 'cena_zakupu', 'kupiono_s'] as $k) $r[$k] = (int) $r[$k];
    foreach (['wielkosc', 'udzial', 'jakosc'] as $k) $r[$k] = (float) $r[$k];
    foreach (['zasob0_t', 'zasob_t', 'cena_min_kr'] as $k) $r[$k] = $r[$k] === null ? null : (float) $r[$k];
    $r['udzial_do_s'] = $r['udzial_do_s'] === null ? null : (int) $r['udzial_do_s'];
    return $r;
}

// Obiekty z magazynami: [id => obiekt]. $gdzie: warunek SQL z parametrami.
function zak_wczytaj(string $gdzie, array $par = [], bool $blokuj = false): array
{
    $db = polaczenie_bazy();
    $q = $db->prepare("SELECT * FROM gosp_zaklady WHERE {$gdzie} ORDER BY id" . ($blokuj ? ' FOR UPDATE' : ''));
    $q->execute($par);
    $w = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) $w[(int) $r['id']] = zak_rzutuj($r) + ['we' => [], 'wy' => [], 'bud' => []];
    foreach (array_chunk(array_keys($w), 500) as $porcja) {
        foreach ($db->query('SELECT * FROM gosp_stany WHERE zaklad_id IN (' . implode(',', $porcja) . ')' . ($blokuj ? ' FOR UPDATE' : ''))->fetchAll(PDO::FETCH_ASSOC) as $r) {
            $w[(int) $r['zaklad_id']][$r['strefa']][$r['towar']] = (float) $r['ilosc_t'];
        }
    }
    zak_dodatki($w);
    return $w;
}

function zak_zapisz_stany(array $z): void
{
    static $q = null;
    $q ??= polaczenie_bazy()->prepare('INSERT INTO gosp_stany (zaklad_id, strefa, towar, ilosc_t) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE ilosc_t = VALUES(ilosc_t)');
    foreach (['we', 'wy', 'bud'] as $strefa) {
        ksort($z[$strefa]);
        foreach ($z[$strefa] as $towar => $t) $q->execute([$z['id'], $strefa, $towar, round(max(0.0, $t), 4)]);
    }
}

function zak_historia(int $id, int $t, string $co, string $opis, int $kwota = 0, ?string $fid = null, ?string $uid = null): void
{
    polaczenie_bazy()->prepare('INSERT INTO gosp_zaklady_historia (zaklad_id, czas_s, zdarzenie, opis, kwota, firma_id, konto_id) VALUES (?,?,?,?,?,?,?)')
        ->execute([$id, $t, $co, mb_substr($opis, 0, 300), $kwota, $fid, $uid]);
}

// ---------- dostawy własnym statkiem (OPEN TTD, tryb trasy 'zaklad') ----------

// Surowce, których zakład używa (także w zleceniach z kolejki): [towar => t na dobę przy pełnej mocy].
function zak_surowce(array $z): array
{
    if ($z['profil'] === 'elektrownia') return [ZAK_PALIWO => zak_parametry($z)['dobowa'] * 24 * ZAK_PALIWO_T_MWH];
    $w = [];
    foreach (zak_zadania($z) as $zad) {
        $r = $zad['receptura'] !== null ? zak_slowniki()['receptury'][$zad['receptura']] ?? null : null;
        if (!$r) continue;
        $par = zak_parametry($z, $zad['receptura']);
        foreach ($r['we'] as $towar => $na) $w[$towar] = max($w[$towar] ?? 0.0, $na * $par['strata'] * $par['dobowa']);
    }
    return $w;
}

// Ile ton surowca zakład jeszcze przyjmie ze statku. $dob: ile dób pracy nie odjęto jeszcze od magazynu (rozliczenie zakładów
// idzie za kursami, więc bez tego przy szybkim czasie część dostaw trafiałaby na rynek z powodu pozornie pełnego magazynu).
function zak_miejsce_dostawy(array $z, string $towar, float $dob = 0.0): float
{
    $na = zak_surowce($z)[$towar] ?? 0.0;
    return $na <= 0 ? 0.0 : max(0.0, $na * (max(zak_parametry($z)['we_dob'] * ZAK_DOSTAWY_RAZY, gosp_bufor_dob()) + max(0.0, $dob)) - ($z['we'][$towar] ?? 0.0));
}

// Towary, które zakład wydaje na statek: [towar => t na dobę przy pełnej mocy]; resztki w magazynie wyrobów mają 0.
function zak_wyroby(array $z): array
{
    if ($z['profil'] === 'elektrownia') return [];
    $par = zak_parametry($z);
    $w = $par['wydobycie'] ? [$z['towar'] => $z['status'] === 'czynny' ? $par['dobowa'] : 0.0] : [];
    foreach ($par['wydobycie'] ? [] : zak_zadania($z) as $zad) {
        $r = $zad['receptura'] !== null ? zak_slowniki()['receptury'][$zad['receptura']] ?? null : null;
        if (!$r) continue;
        $dobowa = zak_parametry($z, $zad['receptura'])['dobowa'];
        $w[$r['wyrob']] = max($w[$r['wyrob']] ?? 0.0, $dobowa);
        foreach ($r['wy'] as $towar => $na) $w[$towar] = max($w[$towar] ?? 0.0, $na * $dobowa);
    }
    foreach ($z['wy'] as $towar => $t) if ($t >= 0.05) $w[$towar] ??= 0.0;
    return $w;
}

// Ile towaru leży w magazynach wyrobów zakładów firmy na planecie. Null: żaden zakład go nie robi ani nie ma.
function zak_wlasny_towar(array $Z, string $fid, int $planeta, string $towar): ?float
{
    $w = null;
    foreach ($Z as $z) {
        if ((string) $z['firma_id'] !== $fid || $z['planeta_id'] !== $planeta || !isset(zak_wyroby($z)[$towar])) continue;
        $w = ($w ?? 0.0) + max(0.0, $z['wy'][$towar] ?? 0.0);
    }
    return $w;
}

// Załadunek z magazynów wyrobów na statek, po sprawdzeniu ilości przez zak_wlasny_towar().
function zak_zabierz(array &$Z, string $fid, int $planeta, string $towar, float $ile): void
{
    $q = polaczenie_bazy()->prepare("UPDATE gosp_stany SET ilosc_t = GREATEST(0, ilosc_t - ?) WHERE zaklad_id = ? AND strefa = 'wy' AND towar = ?");
    foreach ($Z as $id => $z) {
        if ($ile <= 0) break;
        if ((string) $z['firma_id'] !== $fid || $z['planeta_id'] !== $planeta || ($z['wy'][$towar] ?? 0.0) <= 0) continue;
        $t = min($ile, $z['wy'][$towar]);
        $q->execute([$t, $id, $towar]);
        $Z[$id]['wy'][$towar] -= $t;
        $ile -= $t;
    }
}

// Towar odłożony dla statków, które ładują w zakładach: ['firma|planeta|towar' => t]. Zakład nie sprzedaje go na rynku. Starcza na
// dwa kursy i na te, które statek zrobi między zapisami gospodarki (przy szybkim czasie bywa ich kilka).
function zak_rezerwy(): array
{
    if (!ttd_kol_zrodlo()) return [];
    $w = [];
    foreach (polaczenie_bazy()->query("SELECT firma_id, planeta_a, planeta_b, towar, ilosc_t, tryb, z_zakladu, p_towar, p_ilosc_t, p_tryb, p_z_zakladu, obieg_s FROM ttd_trasy
        WHERE status = 'aktywna' AND (z_zakladu = 1 OR p_z_zakladu = 1)")->fetchAll(PDO::FETCH_ASSOC) as $t) {
        $kursy = 2 + (int) ceil(max(gosp_okno_s(), gosp_bufor_dob() * 86400) / max(3600, (int) $t['obieg_s']));
        foreach ([['z_zakladu', 'planeta_a', 'towar', 'ilosc_t', 'tryb'], ['p_z_zakladu', 'planeta_b', 'p_towar', 'p_ilosc_t', 'p_tryb']] as [$z, $p, $tw, $ile, $tryb]) {
            if (!$t[$z] || $t[$tw] === null || $t[$tryb] === 'fracht') continue;
            $k = "{$t['firma_id']}|{$t[$p]}|{$t[$tw]}";
            $w[$k] = ($w[$k] ?? 0.0) + $kursy * (float) $t[$ile];
        }
    }
    return $w;
}

// Pojemność magazynu na dany wyrób, jak w zak_pelny_magazyn().
function zak_pojemnosc(array $z, array $par, string $towar): float
{
    foreach ($z['zadania'] as $zad) {
        if ($zad['r']['wyrob'] === $towar) return $zad['wy_t'];
        if (isset($zad['r']['wy'][$towar])) return max($zad['wy_t'] * $zad['r']['wy'][$towar], 1.0);
    }
    return $par['wy_t'];
}

// Zakłady podanych firm pod blokadą, do zak_przyjmij(), zak_wlasny_towar() i zak_zabierz(). Wyczerpana kopalnia wydaje to, co jej zostało.
function zak_odbiorcy(array $firmy): array
{
    if (!$firmy || !zaklady_dostepne()) return [];
    return zak_wczytaj("status IN ('czynny','wyczerpany') AND firma_id IN (" . implode(',', array_fill(0, count($firmy), '?')) . ')', array_values($firmy), true);
}

// Rozładunek do magazynów zakładów firmy na planecie: najpierw tam, gdzie surowca zostało na najkrócej. $Z pochodzi z zak_odbiorcy().
// Zwraca [przyjęte tony, nazwy zakładów, które przyjęły, czy jest tu zakład używający tego towaru].
function zak_przyjmij(array &$Z, string $fid, int $planeta, string $towar, float $ile, float $dob): array
{
    $kto = [];
    foreach ($Z as $id => $z) {
        if ((string) $z['firma_id'] !== $fid || $z['planeta_id'] !== $planeta) continue;
        $na = zak_surowce($z)[$towar] ?? 0.0;
        if ($na > 0) $kto[$id] = ($z['we'][$towar] ?? 0.0) / $na;
    }
    asort($kto);
    $q = polaczenie_bazy()->prepare("INSERT INTO gosp_stany (zaklad_id, strefa, towar, ilosc_t) VALUES (?,'we',?,?) ON DUPLICATE KEY UPDATE ilosc_t = ilosc_t + VALUES(ilosc_t)");
    $przyjete = 0.0;
    $nazwy = [];
    foreach (array_keys($kto) as $id) {
        $t = round(min($ile - $przyjete, zak_miejsce_dostawy($Z[$id], $towar, $dob)), 4);
        if ($t < 0.05) continue;
        $q->execute([$id, $towar, $t]);
        $Z[$id]['we'][$towar] = ($Z[$id]['we'][$towar] ?? 0.0) + $t;
        $przyjete += $t;
        $nazwy[] = (string) $Z[$id]['nazwa'];
    }
    return [$przyjete, $nazwy, (bool) $kto];
}

// ---------- cena odkupu ----------

// NPC płacą 65% ceny razy pozostała część złoża. Wyczerpana kopalnia nic nie jest warta, więc nie opłaca się jej wydobyć do
// końca i oddać (część 4, 6.5).
function zak_odkup(array $z): int
{
    if (in_array($z['status'], ['wyczerpany', 'porzucony', 'budowa'], true)) return 0;
    $zloze = $z['zasob0_t'] > 0 ? max(0.0, min(1.0, $z['zasob_t'] / $z['zasob0_t'])) : 1.0;
    return (int) floor(gosp_oplata('obiekt_odkup', 0.65) * $z['cena_zakupu'] * $zloze);
}

// Wartość zakładów firmy do limitu kredytu (ksiega_limit_wylicz).
function zak_majatek(string $fid): int
{
    if (!zaklady_dostepne()) return 0;
    $suma = 0;
    foreach (zak_wczytaj('firma_id = ?', [$fid]) as $z) $suma += zak_odkup($z);
    return $suma;
}

// ---------- rozliczenie ----------

// Pełny przebieg (od, do]. Zwraca jak gosp_rozlicz_do, z listą 'powiadom' do wysłania po zatwierdzeniu transakcji.
function zak_rozlicz(PDO $db, int $od, int $do): array
{
    $nic = ['do' => $do, 'zdarzen' => 0, 'zalegle' => 0];
    if (!zaklady_dostepne() || !rynek_dostepny() || !bank_ksiega()) return $nic;
    gosp_wymagaj('ksiega');
    gosp_wymagaj('gosp_wydarzenia');
    $Z = zak_wczytaj("firma_id IS NOT NULL AND status IN ('budowa','czynny','wyczerpany')", [], true);
    if (!$Z) return $nic;
    $budzet = microtime(true) + ZAK_BUDZET_S;
    rynek_zapomnij();
    $planety = array_values(array_unique(array_column($Z, 'planeta')));
    rynek_wczytaj($planety);
    $s = ['firmy' => zak_firmy($Z), 'energia' => zak_energia_wczytaj($Z), 'transakcje' => [], 'powiadom' => [], 'rezerwy' => zak_rezerwy()];
    foreach ($Z as &$z) $z['S'] = ['czas' => 0.0, 'produkcja' => 0.0, 'sprzedaz' => 0.0, 'przychod' => 0.0, 'surowce' => 0.0, 'oplata' => 0.0, 'utrzymanie' => 0.0];
    unset($z);
    uasort($Z, fn($a, $b) => [ZAK_KOLEJNOSC[$a['profil']] ?? 5, $a['id']] <=> [ZAK_KOLEJNOSC[$b['profil']] ?? 5, $b['id']]);

    $krok = ZAK_KROKI_S[count(ZAK_KROKI_S) - 1];
    foreach (ZAK_KROKI_S as $k) if (($do - $od) / $k <= (gosp_bufor_dob() > 0 ? ZAK_KROKOW / 2 : ZAK_KROKOW)) { $krok = $k; break; }
    $zdarzen = 0;
    for ($a = $od; $a < $do; $a = $b) {
        if ($zdarzen > 0 && microtime(true) > $budzet) break;
        $b = min($do, (intdiv($a, $krok) + 1) * $krok);
        zak_krok($Z, $s, $a, $b);
        $zdarzen++;
    }
    $koniec = $a;
    zak_zapisz($db, $Z, $s, $od, $koniec);
    return ['do' => $koniec, 'zdarzen' => $zdarzen, 'zalegle' => (int) ceil(($do - $koniec) / $krok), 'powiadom' => $s['powiadom']];
}

// Rachunki firm: środki na surowce (saldo i wolny kredyt) i początek najstarszego długu.
function zak_firmy(array $Z): array
{
    $w = [];
    $db = ksiega_db();
    $q = $db->prepare("SELECT MIN(powstala_s) FROM ksiega_zaleglosci WHERE rachunek_id = ? AND status = 'otwarta'");
    $odroczenia = array_map('intval', $db->query('SELECT firma_id, odroczono_do_s FROM gosp_zaklady_windykacja')->fetchAll(PDO::FETCH_KEY_PAIR));
    foreach (array_unique(array_column($Z, 'firma_id')) as $fid) {
        $id = (int) ksiega_rachunek_klucza('f:' . $fid, (string) $fid)['id'];
        $r = $db->query("SELECT saldo, zalegle, kredyt_limit, kredyt_uzyto FROM ksiega_rachunki WHERE id = {$id}")->fetch(PDO::FETCH_ASSOC);
        $dlug = null;
        if ((int) $r['zalegle'] > 0) {
            $q->execute([$id]);
            $dlug = (int) $q->fetchColumn() ?: null;
        }
        $w[$fid] = ['id' => $id, 'srodki' => (float) ((int) $r['zalegle'] > 0 ? 0 : (int) $r['saldo'] + ksiega_wolny_limit($r)), 'dlug_s' => $dlug,
            'odroczono_s' => $odroczenia[$fid] ?? 0, 'przychod' => 0.0, 'surowce' => 0.0, 'oplata' => 0.0, 'utrzymanie' => 0.0];
    }
    return $w;
}

// Dług ogranicza moc zakładów: po 3 dobach świata do połowy, po 10 zatrzymuje.
function zak_moc_dlugu(array $f, int $t): int
{
    if ($f['dlug_s'] === null || $f['odroczono_s'] > $t) return 100;
    $dni = ($t - $f['dlug_s']) / 86400;
    return $dni >= gosp_oplata('windykacja_zatrzymanie_dob', 10) ? 0 : ($dni >= gosp_oplata('windykacja_ograniczenie_dob', 3) ? 50 : 100);
}

function zak_energia_wczytaj(array $Z): array
{
    $w = [];
    foreach ($Z as $z) $w[$z['planeta_id']] ??= ['planeta' => $z['planeta'], 'zapas_dob' => 30.0, 'moc_mnoznik' => 1.0, 'zasilanie' => 1.0, 'przejeta' => 0.0];
    foreach (polaczenie_bazy()->query('SELECT * FROM gosp_energia WHERE planeta_id IN (' . implode(',', array_keys($w)) . ')')->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $e = &$w[(int) $r['planeta_id']];
        $e['zapas_dob'] = (float) $r['zapas_dob'];
        $e['moc_mnoznik'] = (float) $r['moc_mnoznik'];
        unset($e);
    }
    foreach ($Z as $z) if ($z['profil'] === 'elektrownia' && $z['udzial'] > 0) $w[$z['planeta_id']]['przejeta'] += $z['udzial'] * zak_energia_stala($z['planeta'])['moc'];
    return $w;
}

// Rozwój zakładów (SQL 093): kolejka, budowa, ulepszenia. Bez tych tabel zakłady pracują jak w E5.
function zak_rozwoj_dostepny(): bool
{
    return tabela_sql_dostepna('gosp_zaklady_ulepszenia'); // ostatnia tabela migracji 173
}

function zak_ulepszenia(): array
{
    static $w = null;
    if ($w === null) {
        $w = [];
        foreach (polaczenie_bazy()->query('SELECT * FROM gosp_ulepszenia ORDER BY nazwa')->fetchAll(PDO::FETCH_ASSOC) as $r) {
            foreach (['wydajnosc', 'personel', 'energia', 'strata', 'pojemnosc', 'cena_wsp', 'doby'] as $k) $r[$k] = (float) $r[$k];
            $r['profile'] = $r['profile'] === '' ? [] : explode(',', $r['profile']);
            $w[$r['kod']] = $r;
        }
    }
    return $w;
}

// Dopisuje zakładom [id => zakład] kolejkę, trwającą budowę i mnożniki zamontowanych ulepszeń.
function zak_dodatki(array &$Z): void
{
    foreach ($Z as &$z) $z = ['kolejka' => [], 'budowa' => null, 'ulepszenia' => [], 'zamontowane' => []] + $z;
    unset($z);
    if (!$Z || !zak_rozwoj_dostepny()) return;
    $db = polaczenie_bazy();
    foreach (array_chunk(array_keys($Z), 500) as $porcja) {
        $w = 'zaklad_id IN (' . implode(',', array_map('intval', $porcja)) . ')';
        foreach ($db->query("SELECT * FROM gosp_kolejka WHERE {$w} ORDER BY zaklad_id, poz")->fetchAll(PDO::FETCH_ASSOC) as $r) {
            $Z[(int) $r['zaklad_id']]['kolejka'][(int) $r['poz']] = ['receptura' => $r['receptura'], 'ilosc' => $r['ilosc_t'] === null ? null : (float) $r['ilosc_t'], 'zostalo' => $r['zostalo_t'] === null ? null : (float) $r['zostalo_t']];
        }
        foreach ($db->query("SELECT * FROM gosp_budowy WHERE {$w}")->fetchAll(PDO::FETCH_ASSOC) as $r) {
            foreach (['gotowka_kr', 'wartosc_kr', 'zlecono_s'] as $k) $r[$k] = (int) $r[$k];
            $Z[(int) $r['zaklad_id']]['budowa'] = ['doby' => (float) $r['doby'], 'koniec_s' => $r['koniec_s'] === null ? null : (int) $r['koniec_s'], 'materialy' => [], 'zmiana' => ''] + $r;
        }
        foreach ($db->query("SELECT * FROM gosp_budowy_materialy WHERE {$w}")->fetchAll(PDO::FETCH_ASSOC) as $r) $Z[(int) $r['zaklad_id']]['budowa']['materialy'][$r['towar']] = (float) $r['potrzeba_t'];
        foreach ($db->query("SELECT zaklad_id, kod FROM gosp_zaklady_ulepszenia WHERE {$w}")->fetchAll(PDO::FETCH_ASSOC) as $r) zak_zamontuj($Z[(int) $r['zaklad_id']], (string) $r['kod']);
    }
}

function zak_zamontuj(array &$z, string $kod): void
{
    $u = zak_ulepszenia()[$kod] ?? null;
    if (!$u || in_array($kod, $z['zamontowane'], true)) return;
    $z['zamontowane'][] = $kod;
    foreach (['wydajnosc', 'personel', 'energia', 'strata', 'pojemnosc'] as $k) $z['ulepszenia'][$k] = ($z['ulepszenia'][$k] ?? 1.0) * $u[$k];
}

// Budowa w kroku (a, b]: zbiera materiały z rynku i od NPC, potem biegnie czas, na końcu działa skutek.
function zak_budowa_krok(array &$z, array &$s, int $a, int $b): void
{
    $x = &$z['budowa'];
    if ($x['koniec_s'] === null) {
        $f = &$s['firmy'][$z['firma_id']];
        $brakuje = false;
        foreach ($x['materialy'] as $towar => $potrzeba) {
            $towar = (string) $towar;
            foreach ([false, true] as $npc) {
                $brak = $potrzeba - ($z['bud'][$towar] ?? 0.0);
                if ($brak <= 0.001) break;
                $cena = max(0.01, rynek_kwotuj($z['planeta'], $towar, 0.0, $a)['cena_zakupu']) * ($npc ? 1.5 : 1.0);
                $w = rynek_kup($z['planeta'], $towar, min($brak, $f['srodki'] / $cena), $a, ($b - $a) / 86400, $npc);
                $z['bud'][$towar] = ($z['bud'][$towar] ?? 0.0) + $w['t'] + $w['npc_t'];
                // Materiały nie są kosztem bieżącej pracy, więc nie wchodzą do wyników zakładu.
                $f['surowce'] += $w['kr'] + $w['npc_kr'];
                $f['srodki'] = max(0.0, $f['srodki'] - $w['kr'] - $w['npc_kr']);
                zak_transakcja($s, $z, $towar, 'kupno', $w);
            }
            if ($potrzeba - ($z['bud'][$towar] ?? 0.0) > max(0.001, $potrzeba * 1e-6)) $brakuje = true;
        }
        unset($f);
        if ($brakuje) return;
        foreach ($x['materialy'] as $towar => $n) $z['bud'][$towar] = 0.0;
        $x['koniec_s'] = $a + (int) round($x['doby'] * 86400);
        $x['zmiana'] = 'start';
    }
    if ($x['koniec_s'] > $b) return;
    $x['zmiana'] = 'koniec';
    $z['cena_zakupu'] += $x['rodzaj'] === 'nowy' ? 0 : $x['wartosc_kr'];
    if ($x['rodzaj'] === 'nowy') { $z['status'] = 'czynny'; $co = 'Zakład gotowy'; }
    elseif ($x['rodzaj'] === 'poziom') { $z['poziom'] = min(5, $z['poziom'] + 1); $co = "Poziom {$z['poziom']}"; }
    else { zak_zamontuj($z, $x['kod']); $co = 'Zamontowano: ' . (zak_ulepszenia()[$x['kod']]['nazwa'] ?? $x['kod']); }
    $x['skutek'] = $co;
    zak_historia($z['id'], $x['koniec_s'], $x['rodzaj'] === 'nowy' ? 'budowa' : 'ulepszenie', $co, 0, (string) $z['firma_id']);
    $s['powiadom'][] = [(string) $z['firma_id'], "{$co}: {$z['nazwa']}", "{$z['nazwa']} ({$z['planeta']}): {$co}."];
}

// Co robi obiekt w tym kroku: lista zadań ['receptura' => kod, 'zostalo' => t albo null].
function zak_zadania(array $z): array
{
    $w = [];
    foreach ($z['kolejka'] as $nr => $k) {
        if ($k['zostalo'] !== null && $k['zostalo'] < 0.01) continue;
        $w[] = ['nr' => $nr] + $k;
        if ($k['zostalo'] === null) return $w; // pozycja bez końca: dalsze nie ruszą
    }
    $w[] = ['receptura' => $z['receptura'], 'zostalo' => null];
    return $w;
}

function zak_krok(array &$Z, array &$s, int $a, int $b): void
{
    $prad = [];
    $g = [];
    $czas = [];
    $moc = [];
    $par = [];
    foreach ($Z as $id => $z) {
        $czas[$id] = max(0, $b - max($a, $z['kupiono_s'])) / 86400;
        $g[$id] = gosp_wyd_mnozniki($z['planeta'], $a, $z['towar'] === 'energia' ? '' : $z['towar'], rynek_towary()[$z['towar']]['kategoria'] ?? '');
        $par[$id] = zak_parametry($z);
        $moc[$id] = $czas[$id] > 0 && $z['status'] === 'czynny' ? min($z['moc'], $z['moc_limit'], zak_moc_dlugu($s['firmy'][$z['firma_id']], $a)) / 100 : 0.0;
        $Z[$id]['P'] = 0.0;
        $Z[$id]['zadania'] = [];
        if ($czas[$id] > 0 && $z['status'] === 'czynny') {
            $Z[$id]['stan_opis'] = $z['moc'] === 0 ? 'zatrzymany' : ($moc[$id] <= 0 ? ($z['moc_limit'] === 0 ? 'ograniczony' : 'dlug') : ($moc[$id] < $z['moc'] / 100 ? 'ograniczony' : ''));
        }
        $prad[$z['planeta_id']] ??= ['pobor' => 0.0, 'wlasna' => 0.0];
        if ($z['profil'] !== 'elektrownia' && $z['status'] === 'czynny') $prad[$z['planeta_id']]['pobor'] += $par[$id]['mw'] * (0.1 + 0.9 * $moc[$id]);
    }
    unset($z);

    // 1. Budowy, elektrownie, potem zasilanie planet.
    foreach ($Z as $id => &$z) {
        if ($z['budowa'] && $z['budowa']['zmiana'] !== 'koniec' && $czas[$id] > 0) zak_budowa_krok($z, $s, max($a, $z['budowa']['zlecono_s']), $b);
        if ($z['profil'] !== 'elektrownia' || $moc[$id] <= 0) continue;
        $doba = $par[$id]['dobowa'] * $moc[$id] * 24 * ZAK_PALIWO_T_MWH;
        $jest = zak_zaopatrz($Z, $z, $s, [ZAK_PALIWO => $doba], $par[$id]['we_dob'], $czas[$id], $a);
        $cz = min(1.0, $jest[ZAK_PALIWO] / max(1e-9, $doba * $czas[$id]));
        $z['we'][ZAK_PALIWO] -= $doba * $czas[$id] * $cz;
        $z['P'] = $par[$id]['dobowa'] * $moc[$id] * $cz * 24 * $czas[$id]; // MWh
        if ($cz < 0.99) $z['stan_opis'] = 'brak_paliwa';
        $prad[$z['planeta_id']]['wlasna'] += $par[$id]['dobowa'] * $moc[$id] * $cz;
        zak_przychod($z, $s, $z['P'] * gosp_oplata('energia_taryfa', 37.5), 0.0);
    }
    unset($z);
    foreach ($prad as $pid => $p) {
        $e = &$s['energia'][$pid];
        $e['zasilanie'] = zak_energia_krok($e, $e['planeta'], $p['pobor'], $p['wlasna'], $e['przejeta'], $a, ($b - $a) / 86400);
        unset($e);
    }

    // 2. Wydobycie i przetwórstwo, w kolejności łańcucha (kopalnie, rafinerie, huty, fabryki).
    foreach ($Z as $id => &$z) {
        if ($z['profil'] === 'elektrownia') continue;
        $m = $moc[$id];
        if ($m <= 0) continue;
        $e = $s['energia'][$z['planeta_id']]['zasilanie'];
        if ($e < 0.99) $z['stan_opis'] = 'prad';
        if ($par[$id]['wydobycie']) {
            [$z['P']] = zak_wydobycie($z['zasob_t'], $z['zasob0_t'], $par[$id]['dobowa'] * $m * $e * ($g[$id]['wydobycie'] ?? 1.0), $czas[$id]);
            $z['zasob_t'] -= $z['P'];
            $z['wy'][$z['towar']] = ($z['wy'][$z['towar']] ?? 0.0) + $z['P'];
            continue;
        }
        $zostalo = $czas[$id];
        foreach (zak_zadania($z) as $zad) {
            $r = zak_slowniki()['receptury'][$zad['receptura']] ?? null;
            if (!$r || $zostalo <= 1e-9) break;
            $pr = zak_parametry($z, $zad['receptura']);
            $tempo = $pr['dobowa'] * $m * $e * ($g[$id]['produkcja'] ?? 1.0);
            if ($tempo <= 0) break;
            $chce = $tempo * $zostalo;
            if ($zad['zostalo'] !== null) $chce = min($chce, $zad['zostalo']);
            $dni = $chce / $tempo;
            $we = array_map(fn($na) => $na * $pr['strata'], $r['we']);
            $jest = zak_zaopatrz($Z, $z, $s, array_map(fn($na) => $na * $tempo, $we), $pr['we_dob'], $dni, $a);
            $P = $chce;
            foreach ($we as $tw => $na) $P = min($P, $jest[$tw] / $na);
            if ($P < $chce * 0.99) $z['stan_opis'] = 'brak_surowca';
            foreach ($we as $tw => $na) $z['we'][$tw] = max(0.0, $z['we'][$tw] - $P * $na);
            $z['wy'][$r['wyrob']] = ($z['wy'][$r['wyrob']] ?? 0.0) + $P;
            foreach ($r['wy'] as $tw => $na) $z['wy'][$tw] = ($z['wy'][$tw] ?? 0.0) + $P * $na;
            $z['zadania'][] = ['P' => $P, 'we' => $we, 'r' => $r, 'nr' => $zad['nr'] ?? null, 'wy_t' => $pr['wy_t']];
            $z['P'] += $P;
            $zostalo -= $P < $chce * 0.99 ? $zostalo : $dni; // bez surowca zadanie czeka, następne nie wyprzedza
        }
    }
    unset($z);

    // 3. Sprzedaż na miejscu (bez towaru odłożonego dla statków), pełny magazyn, opłata wydobywcza. 4. Koszty.
    $rezerwy = $s['rezerwy'];
    foreach ($Z as $id => &$z) {
        if ($czas[$id] <= 0) continue;
        $z['S']['czas'] += $czas[$id] * 86400;
        if ($z['status'] === 'budowa') continue;
        if ($z['auto_sprzedaz']) {
            foreach ($z['wy'] as $tw => $t) {
                $kr = "{$z['firma_id']}|{$z['planeta_id']}|{$tw}";
                if (($rezerwy[$kr] ?? 0.0) > 0) {
                    $odloz = min($t, $rezerwy[$kr], ZAK_REZERWA_MAGAZYNU * zak_pojemnosc($z, $par[$id], (string) $tw));
                    $rezerwy[$kr] -= $odloz;
                    $t -= $odloz;
                }
                if ($t < 0.001 || ($z['cena_min_kr'] !== null && $tw === $z['towar'] && rynek_kwotuj($z['planeta'], $tw, 0.0, $b)['cena_sprzedazy'] < $z['cena_min_kr'])) continue;
                zak_sprzedaj($z, $s, (string) $tw, $t, $b, $czas[$id], (bool) $z['auto_npc']);
            }
        }
        zak_pelny_magazyn($z, $par[$id]);
        foreach ($z['zadania'] as $zad) if ($zad['nr'] !== null && $z['kolejka'][$zad['nr']]['zostalo'] !== null) $z['kolejka'][$zad['nr']]['zostalo'] -= $zad['P'];
        if ($par[$id]['wydobycie']) {
            $op = gosp_oplata('r_wyd', 0.5) * (rynek_towary()[$z['towar']]['cena'] ?? 0.0) * $z['P'];
            zak_koszt($z, $s, 'oplata', $op);
            if ($z['status'] === 'czynny' && $z['zasob_t'] <= ZAK_ZLOZE_KONIEC * $z['zasob0_t'] * 1.0001) zak_wyczerpane($z, $s, $b);
        }
        $z['S']['produkcja'] += $z['P'];
        $k = zak_koszt_doby($par[$id], $z['planeta'], $moc[$id], $s['energia'][$z['planeta_id']]['zasilanie']);
        if ($z['status'] === 'wyczerpany') $k = ['dozor' => ($k['konserwacja'] + $k['place']) * gosp_oplata('f_postoju', 0.3)];
        zak_koszt($z, $s, 'utrzymanie', array_sum($k) * $czas[$id] * ($g[$id]['koszty'] ?? 1.0));
    }
    unset($z);
}

// Uzupełnia magazyn surowców: $doba to zużycie na dobę. Najpierw zakłady tej samej firmy na planecie, potem rynek, a czego brakuje
// do bieżącej pracy, od NPC. Zwraca stan po uzupełnieniu: [towar => t].
function zak_zaopatrz(array &$Z, array &$z, array &$s, array $doba, float $zapasDob, float $dni, int $t): array
{
    $w = [];
    foreach ($doba as $towar => $na) {
        $potrzeba = $na * $dni;
        $jest = $z['we'][$towar] ?? 0.0;
        $brak = max(0.0, $na * $zapasDob + $potrzeba - $jest);
        foreach (array_keys($Z) as $x) {
            if ($brak <= 0) break;
            if ($x === $z['id'] || $Z[$x]['firma_id'] !== $z['firma_id'] || $Z[$x]['planeta_id'] !== $z['planeta_id'] || ($Z[$x]['wy'][$towar] ?? 0.0) <= 0) continue;
            $bierze = min($brak, $Z[$x]['wy'][$towar]);
            $Z[$x]['wy'][$towar] -= $bierze;
            $jest += $bierze;
            $brak -= $bierze;
        }
        if ($z['auto_zakup'] && $brak > 0.001) {
            $f = &$s['firmy'][$z['firma_id']];
            $cena = max(0.01, rynek_kwotuj($z['planeta'], $towar, 0.0, $t)['cena_zakupu']);
            // Na bieżącą pracę całe środki firmy, na zapas najwyżej połowa: zostaje coś na koszty.
            $stac = $f['srodki'] / $cena;
            $x = rynek_kup($z['planeta'], $towar, min($brak, max(min(max(0.0, $potrzeba - $jest), $stac), $stac / 2)), $t, $dni);
            $jest += zak_kupione($z, $s, $towar, $x);
            if ($z['zakup_npc'] && $jest < $potrzeba) {
                $x = rynek_kup($z['planeta'], $towar, min($potrzeba - $jest, max(0.0, $f['srodki']) / ($cena * 1.5)), $t, $dni, true);
                $jest += zak_kupione($z, $s, $towar, $x);
            }
            unset($f);
        }
        $z['we'][$towar] = $jest;
        $w[$towar] = $jest;
    }
    return $w;
}

function zak_kupione(array &$z, array &$s, string $towar, array $x): float
{
    $kr = $x['kr'] + $x['npc_kr'];
    if ($kr > 0) zak_koszt($z, $s, 'surowce', $kr);
    zak_transakcja($s, $z, $towar, 'kupno', $x);
    return $x['t'] + $x['npc_t'];
}

function zak_sprzedaj(array &$z, array &$s, string $towar, float $ile, int $t, float $dni, bool $npc): array
{
    $x = rynek_sprzedaj($z['planeta'], $towar, $ile, $t, $dni, $npc);
    $z['wy'][$towar] = max(0.0, $z['wy'][$towar] - $x['t'] - $x['npc_t']);
    if ($x['t'] + $x['npc_t'] > 0) {
        zak_przychod($z, $s, $x['kr'] + $x['npc_kr'], $towar === $z['towar'] ? $x['t'] + $x['npc_t'] : 0.0);
        zak_transakcja($s, $z, $towar, 'sprzedaz', $x);
    }
    return $x;
}

function zak_transakcja(array &$s, array $z, string $towar, string $strona, array $x): void
{
    foreach (['rynek' => ['t', 'kr'], 'npc' => ['npc_t', 'npc_kr']] as $kto => [$t, $kr]) {
        if ($x[$t] <= 0) continue;
        $k = "{$z['id']}|{$towar}|{$strona}|{$kto}";
        $s['transakcje'][$k] ??= ['zaklad_id' => $z['id'], 'planeta' => $z['planeta'], 'towar' => $towar, 'strona' => $strona, 'kontrahent' => $kto, 't' => 0.0, 'kr' => 0.0];
        $s['transakcje'][$k]['t'] += $x[$t];
        $s['transakcje'][$k]['kr'] += $x[$kr];
    }
}

function zak_przychod(array &$z, array &$s, float $kr, float $t): void
{
    $z['S']['przychod'] += $kr;
    $z['S']['sprzedaz'] += $t;
    $s['firmy'][$z['firma_id']]['przychod'] += $kr;
    $s['firmy'][$z['firma_id']]['srodki'] += $kr;
}

function zak_koszt(array &$z, array &$s, string $co, float $kr): void
{
    $z['S'][$co] += $kr;
    $s['firmy'][$z['firma_id']][$co] += $kr;
    $s['firmy'][$z['firma_id']]['srodki'] = max(0.0, $s['firmy'][$z['firma_id']]['srodki'] - $kr);
}

// Czego magazyn nie mieści, tego obiekt nie wydobył albo nie wyprodukował: wraca do złoża, a surowce do magazynu.
function zak_pelny_magazyn(array &$z, array $par): void
{
    if ($par['wydobycie']) {
        $nadmiar = min($z['P'], max(0.0, ($z['wy'][$z['towar']] ?? 0.0) - $par['wy_t']));
        if ($nadmiar <= 0) return;
        $z['wy'][$z['towar']] -= $nadmiar;
        $z['zasob_t'] += $nadmiar;
        $z['P'] -= $nadmiar;
        $z['stan_opis'] = 'pelny_magazyn';
        return;
    }
    foreach (array_reverse(array_keys($z['zadania'])) as $i) {
        $x = &$z['zadania'][$i];
        $nadmiar = min($x['P'], max(0.0, ($z['wy'][$x['r']['wyrob']] ?? 0.0) - $x['wy_t']));
        if ($nadmiar > 0) {
            $z['wy'][$x['r']['wyrob']] -= $nadmiar;
            foreach ($x['we'] as $tw => $na) $z['we'][$tw] += $nadmiar * $na;
            foreach ($x['r']['wy'] as $tw => $na) $z['wy'][$tw] = max(0.0, $z['wy'][$tw] - $nadmiar * $na);
            $x['P'] -= $nadmiar;
            $z['P'] -= $nadmiar;
            $z['stan_opis'] = 'pelny_magazyn';
        }
        // Produkt uboczny nie zatrzymuje pracy: nadmiar idzie na hałdę.
        foreach ($x['r']['wy'] as $tw => $na) $z['wy'][$tw] = min($z['wy'][$tw], max($x['wy_t'] * $na, 1.0));
        unset($x);
    }
}

// Złoże wyczerpane w chwili $t. Po 20–90 dobach ktoś znajduje następne i udział wraca do tła (O7).
function zak_wyczerpane(array &$z, array &$s, int $t): void
{
    $z['status'] = 'wyczerpany';
    $z['stan_opis'] = '';
    $z['zasob_t'] = min($z['zasob_t'], ZAK_ZLOZE_KONIEC * $z['zasob0_t']);
    $cz = explode(':', $z['klucz']);
    if ($z['udzial'] > 0 && count($cz) === 4) {
        $cz[3] = (string) ((int) $cz[3] + 1);
        $z['udzial_do_s'] = $t + (20 + ttd_los(implode(':', $cz), 'odkrycie', 71)) * 86400;
    }
    zak_historia($z['id'], $t, 'wyczerpany', 'Złoże wyczerpane', 0, (string) $z['firma_id']);
    $s['powiadom'][] = [(string) $z['firma_id'], 'Złoże wyczerpane: ' . $z['nazwa'], "Kopalnia {$z['nazwa']} ({$z['planeta']}) wydobyła całe złoże. Dalej płacisz za dozór. Porzuć ją w aplikacji Firma, zakładka Zakłady."];
}

// ---------- zapis przebiegu ----------

function zak_zapisz(PDO $db, array $Z, array &$s, int $od, int $do): void
{
    ksort($Z);
    $obiekt = $db->prepare('UPDATE gosp_zaklady SET status = ?, zasob_t = ?, udzial_do_s = ?, stan_opis = ?, poziom = ?, cena_zakupu = ? WHERE id = ?');
    $okno = max(86400, gosp_okno_s());
    $od_okna = intdiv(max($od, $do - 1), $okno) * $okno;
    $dni = $db->prepare('INSERT INTO gosp_zaklady_dni (zaklad_id, okno_s, czas_s, produkcja_t, sprzedaz_t, przychod_kr, surowce_kr, oplata_kr, utrzymanie_kr) VALUES (?,?,?,?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE czas_s = czas_s + VALUES(czas_s), produkcja_t = produkcja_t + VALUES(produkcja_t), sprzedaz_t = sprzedaz_t + VALUES(sprzedaz_t), przychod_kr = przychod_kr + VALUES(przychod_kr),
            surowce_kr = surowce_kr + VALUES(surowce_kr), oplata_kr = oplata_kr + VALUES(oplata_kr), utrzymanie_kr = utrzymanie_kr + VALUES(utrzymanie_kr)');
    foreach ($Z as $z) {
        $obiekt->execute([$z['status'], $z['zasob_t'], $z['udzial_do_s'], $z['stan_opis'], $z['poziom'], $z['cena_zakupu'], $z['id']]);
        zak_zapisz_stany($z);
        $x = $z['S'];
        if ($x['czas'] > 0) $dni->execute([$z['id'], $od_okna, (int) round($x['czas']), $x['produkcja'], $x['sprzedaz'], $x['przychod'], $x['surowce'], $x['oplata'], $x['utrzymanie']]);
    }
    if (random_int(0, 99) === 0) $db->prepare('DELETE FROM gosp_zaklady_dni WHERE okno_s < ? LIMIT 2000')->execute([$do - 400 * $okno]);
    $en = $db->prepare('INSERT INTO gosp_energia (planeta_id, planeta, zapas_dob, zasilanie, stan_s) VALUES (?,?,?,?,?)
        ON DUPLICATE KEY UPDATE zapas_dob = VALUES(zapas_dob), zasilanie = VALUES(zasilanie), stan_s = VALUES(stan_s)');
    ksort($s['energia']);
    foreach ($s['energia'] as $pid => $e) $en->execute([$pid, $e['planeta'], round($e['zapas_dob'], 4), round($e['zasilanie'], 4), $do]);
    zak_dodatki_zapisz($db, $Z, $do);
    zak_ksieguj($s);
    rynek_transakcje_zapisz(array_values($s['transakcje']), $do);
    rynek_zapisz($do);
    zak_windykacja($Z, $s);
}

function zak_dodatki_zapisz(PDO $db, array $Z, int $do): void
{
    if (!zak_rozwoj_dostepny()) return;
    foreach ($Z as $z) {
        foreach ($z['kolejka'] as $nr => $k) {
            if ($k['zostalo'] === null) continue;
            if ($k['zostalo'] < 0.01) $db->prepare('DELETE FROM gosp_kolejka WHERE zaklad_id = ? AND poz = ?')->execute([$z['id'], $nr]);
            else $db->prepare('UPDATE gosp_kolejka SET zostalo_t = ? WHERE zaklad_id = ? AND poz = ?')->execute([round($k['zostalo'], 4), $z['id'], $nr]);
        }
        $x = $z['budowa'];
        if (!$x || $x['zmiana'] === '') continue;
        if ($x['zmiana'] === 'start') {
            $db->prepare('UPDATE gosp_budowy SET koniec_s = ? WHERE zaklad_id = ?')->execute([$x['koniec_s'], $z['id']]);
            continue;
        }
        if ($x['rodzaj'] === 'ulepszenie') $db->prepare('INSERT IGNORE INTO gosp_zaklady_ulepszenia (zaklad_id, kod, od_s) VALUES (?,?,?)')->execute([$z['id'], $x['kod'], $x['koniec_s']]);
        $db->prepare('DELETE FROM gosp_budowy WHERE zaklad_id = ?')->execute([$z['id']]);
    }
}

// Jeden wpis na rodzaj i okno dla firmy, nie na każdy zakład. Najpierw wpływy, potem koszty: koszt sięga po kredyt albo robi dług.
function zak_ksieguj(array $s): void
{
    $okno = intdiv(czas_teraz(), ksiega_okno_s()) * ksiega_okno_s();
    foreach ($s['firmy'] as $f) {
        $kr = (int) round($f['przychod']);
        if ($kr > 0) {
            $w = ksiega_ksieguj("zk:p:{$f['id']}:{$okno}", [$f['id'] => $kr, ksiega_techniczny('rynek') => -$kr], ['rodzaj' => 'zaklady', 'strona' => 'Rynek na miejscu', 'tytul' => 'Sprzedaż z zakładów', 'okno' => true]);
            if ($w !== 'ok') throw new RuntimeException('Sprzedaż z zakładów: ' . $w);
        }
        foreach (['surowce' => ['rynek', 'Dostawcy surowców', 'Surowce dla zakładów'], 'oplata' => ['tlo', 'Skarb Imperium', 'Opłata wydobywcza'],
            'utrzymanie' => ['tlo', 'Utrzymanie zakładów', 'Konserwacja, płace i prąd']] as $co => [$swiat, $strona, $tytul]) {
            $kr = (int) round($f[$co]);
            if ($kr > 0) ksiega_koszt($f['id'], $kr, $swiat, ['rodzaj' => 'zaklady_' . $co, 'strona' => $strona, 'tytul' => $tytul, 'okno' => true], "zk:{$co}:{$f['id']}:{$okno}");
        }
    }
}

// Dług starszy niż 30 dób świata i zakłady stojące z jego powodu co najmniej dobę realną: NPC przejmują obiekty po cenie odkupu,
// od najtańszego, aż dług zniknie.
function zak_windykacja(array $Z, array &$s): void
{
    $db = ksiega_db();
    $t = czas_teraz();
    foreach ($s['firmy'] as $fid => $f) {
        $fid = (string) $fid;
        $r = $db->query("SELECT zalegle, (SELECT MIN(powstala_s) FROM ksiega_zaleglosci z WHERE z.rachunek_id = r.id AND z.status = 'otwarta') AS od_s FROM ksiega_rachunki r WHERE id = {$f['id']}")->fetch(PDO::FETCH_ASSOC);
        if ((int) $r['zalegle'] <= 0) {
            $db->prepare('UPDATE gosp_zaklady_windykacja SET zatrzymano_real_s = 0 WHERE firma_id = ? AND zatrzymano_real_s > 0')->execute([$fid]);
            continue;
        }
        if ($f['dlug_s'] === null) $s['powiadom'][] = [$fid, 'Zakłady mają dług', 'Na rachunku zabrakło na koszty zakładów. Po 3 dobach zakłady zwolnią do połowy mocy, po 10 staną, po 30 przejmie je syndyk.'];
        if (zak_moc_dlugu(['dlug_s' => (int) $r['od_s'], 'odroczono_s' => $f['odroczono_s']], $t) > 0) continue;
        $db->prepare('INSERT INTO gosp_zaklady_windykacja (firma_id, zatrzymano_real_s) VALUES (?,?) ON DUPLICATE KEY UPDATE zatrzymano_real_s = IF(zatrzymano_real_s = 0, VALUES(zatrzymano_real_s), zatrzymano_real_s)')
            ->execute([$fid, time()]);
        $q = $db->prepare('SELECT zatrzymano_real_s FROM gosp_zaklady_windykacja WHERE firma_id = ?');
        $q->execute([$fid]);
        if (($t - (int) $r['od_s']) / 86400 < gosp_oplata('windykacja_zajecie_dob', 30) || time() - (int) $q->fetchColumn() < 3600 * gosp_oplata('windykacja_zajecie_real_h', 24)) continue;
        $moje = array_filter($Z, fn($z) => (string) $z['firma_id'] === $fid && zak_odkup($z) > 0);
        uasort($moje, fn($a, $b) => zak_odkup($a) <=> zak_odkup($b));
        $dlug = (int) $r['zalegle'];
        foreach ($moje as $z) {
            if ($dlug <= 0) break;
            $kr = zak_odkup($z);
            zak_oddaj_npc($z, $t, 'zajecie', $kr, null);
            ksiega_uznaj('f:' . $fid, $kr, 'Bank Galaktyczny', "Zajęcie za dług: {$z['nazwa']}", $fid, ['swiat' => 'tlo', 'rodzaj' => 'sprzedaz_zakladu']);
            $dlug -= $kr;
            $s['powiadom'][] = [$fid, 'Zajęto zakład za dług', "{$z['nazwa']} ({$z['planeta']}) przejął syndyk za " . number_format($kr, 0, ',', ' ') . ' kr. Kwota poszła na dług.'];
        }
    }
}

// Obiekt wraca do NPC. Wyczerpana kopalnia zostaje porzucona, bo jej udział przejmie następne złoże.
function zak_oddaj_npc(array $z, int $t, string $zdarzenie, int $kwota, ?string $uid): void
{
    $db = polaczenie_bazy();
    $status = $z['status'] === 'wyczerpany' || $z['udzial'] <= 0 ? 'porzucony' : 'npc';
    $db->prepare('UPDATE gosp_zaklady SET firma_id = NULL, status = ?, stan_opis = \'\' WHERE id = ?')->execute([$status, $z['id']]);
    $db->prepare('DELETE FROM gosp_stany WHERE zaklad_id = ?')->execute([$z['id']]);
    // Ulepszenia zostają w zakładzie; kolejka i niedokończona przebudowa przepadają.
    if (zak_rozwoj_dostepny()) foreach (['gosp_kolejka', 'gosp_budowy'] as $tab) $db->prepare("DELETE FROM {$tab} WHERE zaklad_id = ?")->execute([$z['id']]);
    zak_historia($z['id'], $t, $zdarzenie, '', $kwota, (string) $z['firma_id'], $uid);
}
