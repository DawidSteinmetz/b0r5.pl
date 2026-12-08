<?php
// Lot okrętu nad współrzędne planety (narzedzia/planety/MECHANIKA.md 31, migracja 128). Tylko gra właściwa.
//
//   GET  api/?a=lot_nad_plan&okret=…&x=…&y=…        czasy, długość łuku i kurs (nic nie zapisuje)
//   POST api/?a=lot_nad_start {okret, planeta_id, x, y}
//   POST api/?a=lot_nad_stop {okret}                okręt zatrzymuje się nad miejscem, nad którym jest
//
// x, y: kilometry na wschód i na północ od punktu 0/0 na równiku, jak x_km i y_km w tabeli lokalizacje. Na szerokość
// i długość zamienia je astro_wsp_lokacji. Okręt najpierw obraca dziób na kurs, potem leci po łuku wielkiego koła bez
// zmiany wysokości, na końcu zwraca dziób ku planecie i zostaje nad punktem, choć planeta się obraca.
//
// Miejsce wynika z czasu (nad_stan). Dla reszty gry nad_aktualizuj wpisuje je też do mapa_obiekty (orbita_deg, kurs_deg).
// Szerokość geograficzna jest tylko tutaj. Wzory są takie same jak w js/rdzen/planety/lot_nad.js: zmiany rób w obu miejscach.

declare(strict_types=1);

const NAD_LOT_MIN_S = 20;
const NAD_NA_MIEJSCU_DEG = 0.05;                  // tak blisko celu okręt już nie leci, tylko trzyma pozycję

function nad_dostepny(): bool
{
    static $jest = null;
    if ($jest === null) {
        $jest = false;
        if (instancja_kod() === null) {
            try {
                polaczenie_bazy()->query('SELECT kurs_wolny FROM okrety_lot_nad LIMIT 0');
                polaczenie_bazy()->query('SELECT orbita_deg, rozbity, podejscie, lot_do_utc, uklad_kx, ladowisko_id, dok_stanowisko_id, przelot_do_utc FROM mapa_obiekty LIMIT 0');
                $jest = true;
            } catch (Throwable $e) {}
        }
    }
    return $jest;
}

// ---------- geometria: te same wzory co w js/rdzen/planety/lot_nad.js ----------

function nad_il(array $a, array $b): float { return $a[0] * $b[0] + $a[1] * $b[1] + $a[2] * $b[2]; }
function nad_suma(array $a, float $x, array $b, float $y): array
{
    return [$a[0] * $x + $b[0] * $y, $a[1] * $x + $b[1] * $y, $a[2] * $x + $b[2] * $y];
}
function nad_gladko(float $f): float { $x = max(0.0, min(1.0, $f)); return $x * $x * (3 - 2 * $x); }
function nad_kat_miedzy(array $a, array $b): float { return acos(max(-1.0, min(1.0, nad_il($a, $b)))); }

// Najkrótszy łuk na kuli: p0 start, t0 styczna na starcie, sigma długość (rad). Punkt po drugiej stronie: łuk na wschód.
function nad_luk(float $szer0, float $dl0, float $szer1, float $dl1): array
{
    $kula = fn(float $s, float $d): array => [cos(deg2rad($s)) * cos(deg2rad($d)), cos(deg2rad($s)) * sin(deg2rad($d)), sin(deg2rad($s))];
    $p0 = $kula($szer0, $dl0); $p1 = $kula($szer1, $dl1);
    $c = nad_il($p0, $p1);
    $t = nad_suma($p1, 1.0, $p0, -$c);
    $d = sqrt(nad_il($t, $t));
    return ['p0' => $p0, 't0' => $d < 1e-6 ? [-sin(deg2rad($dl0)), cos(deg2rad($dl0)), 0.0] : nad_suma($t, 1 / $d, $t, 0.0), 'sigma' => atan2($d, $c)];
}

// Miejsce po przebyciu kąta $s (rad): [szerokość, długość, dziób [0, na wschód, na północ]].
function nad_na_luku(array $l, float $s): array
{
    $p = nad_suma($l['p0'], cos($s), $l['t0'], sin($s));
    $t = nad_suma($l['p0'], -sin($s), $l['t0'], cos($s));
    $szer = asin(max(-1.0, min(1.0, $p[2]))); $dl = atan2($p[1], $p[0]);
    $e = nad_il($t, [-sin($dl), cos($dl), 0.0]);
    $n = nad_il($t, [-sin($szer) * cos($dl), -sin($szer) * sin($dl), cos($szer)]);
    $d = hypot($e, $n) ?: 1.0;
    return [rad2deg($szer), rad2deg($dl), [0.0, $e / $d, $n / $d]];
}

// Obrót dziobu najkrótszą drogą. Zwrot o 180° prowadzi przez kierunek ku planecie.
function nad_obroc(array $a, array $b, float $f): array
{
    $kat = nad_kat_miedzy($a, $b);
    if ($kat < 1e-6) return $b;
    if ($kat > M_PI - 0.01) return $f < 0.5 ? nad_obroc($a, [1.0, 0.0, 0.0], 2 * $f) : nad_obroc([1.0, 0.0, 0.0], $b, 2 * $f - 1);
    return nad_suma($a, sin((1 - $f) * $kat) / sin($kat), $b, sin($f * $kat) / sin($kat));
}

function nad_roznica_kursu(float $od, float $cel): float
{
    $r = floty_kat($cel - $od);
    if ($r > 180) $r -= 360;
    return abs($r) > 179.99 ? (floty_kat($od) < 180 ? 180.0 : -180.0) : $r;
}

// Gdzie okręt jest i dokąd zwraca dziób w chwili $t. $n: dane z nad_dane (to samo dostaje przeglądarka).
function nad_stan(array $n, int $t): array
{
    $t1 = $n['od'] + $n['obrot']; $t2 = $t1 + $n['lot']; $t3 = $t2 + $n['powrot'];
    $l = nad_luk($n['szer0'], $n['dl0'], $n['szer1'], $n['dl1']);
    [, , $nosStart] = nad_na_luku($l, 0.0);
    $bok = $nosStart[1] >= -1e-9 ? 90.0 : 270.0;
    $szer = $n['szer1']; $dl = $n['dl1'];
    if ($n['lot'] > 0 && $t < $t1) {
        $f = nad_gladko(($t - $n['od']) / max(1, $n['obrot']));
        $faza = 'obrot'; $szer = $n['szer0']; $dl = $n['dl0'];
        $nos = nad_obroc($n['nos'], $nosStart, $f);
        $rel = $n['rel0'] + nad_roznica_kursu($n['rel0'], $bok) * $f;
    } elseif ($n['lot'] > 0 && $t < $t2) {
        [$szer, $dl, $nos] = nad_na_luku($l, $l['sigma'] * nad_gladko(($t - $t1) / $n['lot']));
        $faza = 'lot'; $rel = $bok;
    } else {
        $f = $t < $t3 ? nad_gladko(($t - $t2) / $n['powrot']) : 1.0;
        $rel2 = $n['lot'] > 0 ? $bok : $n['rel0'];
        $faza = $t < $t3 ? 'powrot' : 'nad';
        $nos = nad_obroc($n['lot'] > 0 ? nad_na_luku($l, $l['sigma'])[2] : $n['nos'], [1.0, 0.0, 0.0], $f);
        $rel = $rel2 + nad_roznica_kursu($rel2, 180.0) * $f;
    }
    $c = $n['cykl'];
    $dni = ($t - $c['epoka']) / 86400;
    $orbita = floty_kat($c['faza_orbity'] + 360 * $dni / $c['rok_dni'] + 180 + $c['faza_obrotu'] + 360 * $dni * 24 / $c['doba_h'] + $dl);
    return ['szer' => $szer, 'dl' => $dl, 'nos' => $nos, 'orbita' => $orbita, 'rel' => floty_kat($rel), 'kurs' => floty_kat($orbita + $rel), 'faza' => $faza];
}

// ---------- stan w bazie ----------

// Okręt stoi tam, gdzie wpisała go ta mechanika, i nic innego nim nie ruszyło (o: mapa_obiekty, n: okrety_lot_nad).
const NAD_WAZNY = "(o.aktywny = 1 AND o.planeta_id <=> n.planeta_id AND o.orbita_deg <=> n.orbita_zapis AND o.przelot_do_utc IS NULL
    AND o.lot_do_utc IS NULL AND o.uklad_kx IS NULL AND o.dok_stanowisko_id IS NULL AND o.ladowisko_id IS NULL
    AND COALESCE(o.rozbity, 0) = 0 AND COALESCE(o.podejscie, 'bliska') <> 'krawedz')";
const NAD_KURS_NASZ = '(n.kurs_wolny = 0 AND o.kurs_deg <=> n.kurs_zapis AND o.manewr_do_utc IS NULL)';

// Ważne loty wszystkich okrętów [id okrętu => wiersz]. Jeden odczyt na żądanie, po zmianie od nowa.
function nad_wiersze(bool $odNowa = false): array
{
    static $w = null;
    if ($odNowa) $w = null;
    if ($w === null) {
        $w = [];
        if (nad_dostepny()) {
            $q = polaczenie_bazy()->query('SELECT n.*, p.nazwa AS planeta, ' . NAD_KURS_NASZ . ' AS kurs_nasz FROM okrety_lot_nad n
                JOIN mapa_obiekty o ON o.id = n.okret_id JOIN mapa_planety p ON p.id = n.planeta_id WHERE ' . NAD_WAZNY);
            foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) $w[(int) $r['okret_id']] = $r;
        }
    }
    return $w;
}

function nad_cykl(string $planeta): ?array
{
    $c = astro_cykl($planeta);
    if ($c['doba_h'] <= 0 || $c['rok_dni'] <= 0) return null;
    return array_intersect_key($c, array_flip(['epoka', 'doba_h', 'rok_dni', 'faza_obrotu', 'faza_orbity']));
}

// Dane lotu dla nad_stan i dla przeglądarki.
function nad_dane(array $r): ?array
{
    $cykl = nad_cykl((string) $r['planeta']);
    return $cykl === null ? null : ['od' => czas_z_utc((string) $r['od_utc']), 'obrot' => (int) $r['obrot_s'], 'lot' => (int) $r['lot_s'], 'powrot' => (int) $r['powrot_s'],
        'szer0' => (float) $r['szer0'], 'dl0' => (float) $r['dl0'], 'szer1' => (float) $r['szer1'], 'dl1' => (float) $r['dl1'], 'rel0' => (float) $r['rel0'],
        'nos' => [(float) $r['nos_d'], (float) $r['nos_e'], (float) $r['nos_n']], 'kurs' => (bool) $r['kurs_nasz'], 'cykl' => $cykl];
}

// Lot okrętu albo null. Wołają to też mapa i okno, więc błąd trafia tylko do dziennika.
function nad_okretu(int $okret): ?array
{
    try {
        $r = nad_wiersze()[$okret] ?? null;
        return $r ? nad_dane($r) : null;
    } catch (Throwable $e) {
        dziennik_bledow('lot nad współrzędne: ' . $e->getMessage());
        return null;
    }
}

function nad_szer(int $okret, int $t): float
{
    $n = nad_okretu($okret);
    return $n ? nad_stan($n, $t)['szer'] : 0.0;
}

// Powód, dla którego okręt nie przyjmie teraz innego rozkazu ruchu i nie otworzy hangaru, albo null.
// Po dotarciu nad cel (także w czasie zwrotu ku planecie) nic już nie blokuje.
function nad_w_drodze(int $okret, int $t): ?string
{
    $n = nad_okretu($okret);
    return $n && in_array(nad_stan($n, $t)['faza'], ['obrot', 'lot'], true) ? 'Okręt leci nad współrzędne. Poczekaj do końca lotu albo zatrzymaj okręt w konsoli „Desant”.' : null;
}

function nad_blokada(array $okrety): void
{
    foreach ($okrety as $id) if ($powod = nad_w_drodze((int) $id, czas_teraz())) blad($powod);
}

// Usuwa loty okrętów przestawionych przez coś innego i wpisuje bieżące miejsce do mapa_obiekty. Każdy zapis sprawdza
// i zmienia oba wiersze naraz, więc równoczesne żądania sobie nie przeszkadzają.
function nad_aktualizuj(): void
{
    if (!nad_dostepny()) return;
    try {
        $db = polaczenie_bazy();
        $db->exec('DELETE n FROM okrety_lot_nad n JOIN mapa_obiekty o ON o.id = n.okret_id WHERE NOT ' . NAD_WAZNY);
        $db->exec('UPDATE okrety_lot_nad n JOIN mapa_obiekty o ON o.id = n.okret_id SET n.kurs_wolny = 1 WHERE n.kurs_wolny = 0 AND NOT ' . NAD_KURS_NASZ);
        $teraz = czas_teraz(); $zmiana = false;
        foreach (nad_wiersze(true) as $id => $r) {
            if (!($n = nad_dane($r))) continue;
            $s = nad_stan($n, $teraz);
            $orbita = fmod(round($s['orbita'], 2), 360); $kurs = fmod(round($s['kurs'], 2), 360);
            if (abs($orbita - (float) $r['orbita_zapis']) < 0.005 && (!$n['kurs'] || abs($kurs - (float) $r['kurs_zapis']) < 0.005)) continue;
            $db->prepare('UPDATE okrety_lot_nad n JOIN mapa_obiekty o ON o.id = n.okret_id SET o.orbita_deg = ?, n.orbita_zapis = ?'
                    . ($n['kurs'] ? ', o.kurs_deg = ?, n.kurs_zapis = ?' : '') . ' WHERE n.okret_id = ? AND n.od_utc = ? AND ' . NAD_WAZNY . ($n['kurs'] ? ' AND ' . NAD_KURS_NASZ : ''))
                ->execute([$orbita, $orbita, ...($n['kurs'] ? [$kurs, $kurs] : []), $id, $r['od_utc']]);
            $zmiana = true;
        }
        if ($zmiana) nad_wiersze(true);
    } catch (Throwable $e) { dziennik_bledow('lot nad współrzędne: ' . $e->getMessage()); }
}

// ---------- rozkazy ----------

// Współrzędne (km na wschód, km na północ) miejsca o szerokości i długości w stopniach. Odwrotność astro_wsp_lokacji.
function nad_km(float $szer, float $dl, float $srednica): array
{
    return [round($dl / 360 * M_PI * $srednica, 1), round($szer / 360 * M_PI * $srednica, 1)];
}

// Gdzie okręt jest teraz: [szerokość, długość, dziób, kurs względem orbity, promień km, tempo obrotu °/min, jednostka].
function nad_skad(int $okret, int $teraz): array
{
    $o = przelot_jednostka($okret);
    if ($powod = desant_okret_odmowa($o, $teraz)) blad($powod, 409);
    if (!empty($o['dok_stanowisko_id'])) blad('Okręt stoi w doku. Najpierw oddokuj.', 409);
    $q = polaczenie_bazy()->prepare('SELECT o.kurs_deg, o.kurs_start_deg, o.kurs_cel_deg, o.manewr_od_utc, o.manewr_do_utc, o.rozbity, o.ladowisko_id, COALESCE(n.obrot_deg_na_min, 90) AS obrot
        FROM mapa_obiekty o LEFT JOIN mapa_naped_jednostki n ON n.obiekt_id = o.id WHERE o.id = ?');
    $q->execute([$okret]);
    $d = $q->fetch(PDO::FETCH_ASSOC);
    if (!empty($d['rozbity']) || !empty($d['ladowisko_id'])) blad('Okręt nie jest na orbicie.', 409);
    if (!empty($o['podlot_do_utc']) && czas_z_utc((string) $o['podlot_do_utc']) > $teraz) blad('Okręt zmienia orbitę. Poczekaj na koniec manewru.', 409);
    $cykl = astro_cykl((string) $o['planeta']);
    $r = floty_promien_orbity_km((float) $cykl['srednica_km'] / 2, (string) (floty_podejscie_teraz($o, $teraz) ?: ($o['podejscie'] ?: 'bliska')));
    if ($r === null) blad('Okręt jest na krawędzi układu. Najpierw zejdź na orbitę planety.', 409);
    if (nad_cykl((string) $o['planeta']) === null) blad('Komputer nie ma danych o obrocie tego ciała.', 409);
    $obrot = max(1.0, (float) $d['obrot']);
    if ($n = nad_okretu($okret)) {
        $s = nad_stan($n, $teraz);
        $kurs = $n['kurs'] ? $s['kurs'] : floty_kurs_teraz($d, $teraz);
        return [$s['szer'], $s['dl'], $s['nos'], floty_kat($kurs - $s['orbita']), $r, $obrot, $o];
    }
    [$strona] = przelot_miejsce($o, $teraz);
    return [0.0, atm_dl_pod($cykl, (float) $strona, $teraz), [1.0, 0.0, 0.0], floty_kat(floty_kurs_teraz($d, $teraz) - (float) $strona), $r, $obrot, $o];
}

function nad_czas_obrotu(array $nosA, array $nosB, float $relA, float $relB, float $obrot): int
{
    $kat = max(rad2deg(nad_kat_miedzy($nosA, $nosB)), abs(nad_roznica_kursu($relA, $relB)));
    return $kat < 0.5 ? 0 : floty_czas_manewru($kat, $obrot);
}

// Plan lotu nad punkt x, y (km): [dane dla nad_stan, opis dla konsoli, jednostka]. Przerywa z powodem odmowy.
function nad_plan(int $okret, array $we, int $teraz): array
{
    [$szer0, $dl0, $nos, $rel0, $r, $obrot, $o] = nad_skad($okret, $teraz);
    if (isset($we['planeta_id']) && (int) $we['planeta_id'] !== (int) $o['planeta_id']) blad('Okręt jest już na orbicie innej planety.', 409);
    if (!is_numeric($we['x'] ?? null) || !is_numeric($we['y'] ?? null)) blad('Podaj obie współrzędne w kilometrach.');
    $x = (float) $we['x']; $y = (float) $we['y'];
    $cykl = astro_cykl((string) $o['planeta']);
    $obwod = M_PI * (float) $cykl['srednica_km'];
    if (!is_finite($x) || !is_finite($y) || abs($x) > $obwod / 2 + 0.5 || abs($y) > $obwod / 4 + 0.5) {
        blad('Tych współrzędnych nie ma na tej planecie. X: od −' . floor($obwod / 2) . ' do ' . floor($obwod / 2) . ' km, Y: od −' . floor($obwod / 4) . ' do ' . floor($obwod / 4) . ' km.');
    }
    [$szer1, $dl1] = astro_wsp_lokacji(['x' => $x, 'y' => $y], $cykl);
    $l = nad_luk($szer0, $dl0, $szer1, $dl1);
    $km = $r * $l['sigma'];
    $n = ['od' => $teraz, 'obrot' => 0, 'lot' => 0, 'powrot' => 0, 'szer0' => round($szer0, 5), 'dl0' => round($dl0, 5), 'szer1' => round($szer1, 5), 'dl1' => round($dl1, 5),
        'rel0' => round($rel0, 3), 'nos' => $nos, 'kurs' => true, 'cykl' => nad_cykl((string) $o['planeta'])];
    $przod = [1.0, 0.0, 0.0];
    [, , $nosStart] = nad_na_luku($l, 0.0);
    if (rad2deg($l['sigma']) < NAD_NA_MIEJSCU_DEG) {
        $juz = nad_okretu($okret);
        if ($juz && nad_stan($juz, $teraz)['faza'] === 'nad') blad('Okręt jest już nad tym miejscem.', 409);
        $km = 0.0;
        $n['szer0'] = $n['szer1']; $n['dl0'] = $n['dl1'];
        $n['powrot'] = nad_czas_obrotu($nos, $przod, $rel0, 180.0, $obrot);
    } else {
        $bok = $nosStart[1] >= -1e-9 ? 90.0 : 270.0;
        [, , $nosKoniec] = nad_na_luku($l, $l['sigma']);
        $kms = min(KORDON_KMS, max(10.0, min(200.0, (float) $o['pc_doba'] * 2)));      // jak w przelot_ustaw
        $n['obrot'] = nad_czas_obrotu($nos, $nosStart, $rel0, $bok, $obrot);
        $n['lot'] = max(NAD_LOT_MIN_S, (int) round($km / $kms));
        $n['powrot'] = nad_czas_obrotu($nosKoniec, $przod, $bok, 180.0, $obrot);
    }
    return [$n, ['x' => round($x, 1), 'y' => round($y, 1), 'km' => (int) round($km), 'kurs_lotu' => $km > 0 ? (int) round(floty_kat(rad2deg(atan2($nosStart[1], $nosStart[2])))) % 360 : null,
        'obrot' => $n['obrot'], 'lot' => $n['lot'], 'powrot' => $n['powrot'], 'razem' => $n['obrot'] + $n['lot'] + $n['powrot'], 'nad' => $n], $o];
}

function nad_zapisz(int $okret, int $planetaId, array $n, string $login): void
{
    $db = polaczenie_bazy();
    $s = nad_stan($n, $n['od']);
    $orbita = fmod(round($s['orbita'], 2), 360); $kurs = fmod(round($s['kurs'], 2), 360);
    $db->prepare('UPDATE mapa_obiekty SET orbita_deg = ?, kurs_deg = ?, kurs_start_deg = NULL, kurs_cel_deg = NULL, manewr_od_utc = NULL, manewr_do_utc = NULL WHERE id = ?')
        ->execute([$orbita, $kurs, $okret]);
    $db->prepare('REPLACE INTO okrety_lot_nad (okret_id, planeta_id, od_utc, obrot_s, lot_s, powrot_s, szer0, dl0, szer1, dl1, rel0, nos_d, nos_e, nos_n, orbita_zapis, kurs_zapis, kurs_wolny, wydal_login)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)')
        ->execute([$okret, $planetaId, czas_utc($n['od']), $n['obrot'], $n['lot'], $n['powrot'], $n['szer0'], $n['dl0'], $n['szer1'], $n['dl1'], $n['rel0'], ...$n['nos'], $orbita, $kurs, $login]);
}

// Wykonuje $fn z blokadą okrętu. Odmowa (blad) wycofuje transakcję.
function nad_z_blokada(int $okret, callable $fn): void
{
    $db = polaczenie_bazy();
    $poprzednio = $GLOBALS['blad_wyjatkiem'] ?? false;
    $db->beginTransaction();
    try {
        $db->prepare('SELECT id FROM mapa_obiekty WHERE id = ? FOR UPDATE')->execute([$okret]);
        nad_wiersze(true);
        $GLOBALS['blad_wyjatkiem'] = true;
        try { $fn(); } finally { $GLOBALS['blad_wyjatkiem'] = $poprzednio; }
        $db->commit();
    } catch (Throwable $e) {
        if ($db->inTransaction()) $db->rollBack();
        if ($e instanceof BladGry) blad($e->getMessage(), $e->getCode() ?: 400);
        throw $e;
    }
    nad_wiersze(true);
}

// Miejsca z tabeli lokalizacje, które konto zna, z własnymi współrzędnymi: [{nazwa, x, y}] w km.
function nad_lokacje(array $u, int $planetaId): array
{
    if (!tabela_sql_dostepna('lokalizacje')) return [];
    $q = polaczenie_bazy()->prepare("SELECT id FROM lokalizacje WHERE planeta_id = ? AND status = 'aktywna' AND x_km IS NOT NULL AND y_km IS NOT NULL AND typ NOT IN ('uklad', 'orbita')");
    $q->execute([$planetaId]);
    $ids = array_fill_keys(array_map('intval', $q->fetchAll(PDO::FETCH_COLUMN)), true);
    if (!$ids) return [];
    $lokacje = ruch_lokacje();
    $znane = widocznosc_jest_mg($u) ? $lokacje : ruch_znane((string) $u['id'], karta((string) $u['id']), $lokacje, (string) $planetaId);
    $w = [];
    foreach ($znane as $l) {
        if (isset($l['sql_id']) && isset($ids[$l['sql_id']])) $w[] = ['nazwa' => (string) $l['nazwa'], 'x' => (float) $l['x'], 'y' => (float) $l['y']];
    }
    usort($w, fn($a, $b) => strcoll($a['nazwa'], $b['nazwa']));
    return array_slice($w, 0, 300);
}

// Nawigacja w konsoli „Desant”: średnica do przeliczania współrzędnych, trwający lot, jego cel i znane miejsca.
// Null: brak migracji albo okręt nie jest na orbicie planety.
function nad_nawigacja(array $u, array $o): ?array
{
    if (!nad_dostepny() || !$o['planeta_id'] || nad_cykl((string) $o['planeta']) === null) return null;
    $srednica = (float) astro_cykl((string) $o['planeta'])['srednica_km'];
    $n = nad_okretu((int) $o['id']);
    return ['srednica_km' => $srednica, 'lot' => $n, 'cel' => $n ? nad_km($n['szer1'], $n['dl1'], $srednica) : null, 'lokacje' => nad_lokacje($u, (int) $o['planeta_id'])];
}

function obsluz_lot_nad(string $akcja, bool $post): void
{
    if (!in_array($akcja, ['lot_nad_plan', 'lot_nad_start', 'lot_nad_stop'], true)) return;
    if ($post === ($akcja === 'lot_nad_plan')) blad('Zła metoda.', 405);
    $u = wymagaj_logowania();
    if (!desant_dostepny()) blad('Zaimportuj SQL/hololink/034_desant.sql.', 503);
    if (!nad_dostepny()) blad('Zaimportuj SQL/hololink/036_lot_nad.sql.', 503);
    $we = $post ? wejscie() : $_GET;
    $okret = (int) ($we['okret'] ?? 0);
    desant_wymagaj_rozkazu($u, $okret);
    if (desant_sentinele($okret) === null) blad('Ten okręt nie ma konsoli „Desant”.');
    floty_aktualizuj_ruch();
    $teraz = czas_teraz();
    if ($akcja === 'lot_nad_plan') odpowiedz(nad_plan($okret, $we, $teraz)[1]);
    if ($akcja === 'lot_nad_start') {
        if (!isset($we['planeta_id'])) blad('Brak planety.');
        nad_z_blokada($okret, function () use ($okret, $we, $teraz, $u): void {
            [$n, , $o] = nad_plan($okret, $we, $teraz);
            nad_zapisz($okret, (int) $o['planeta_id'], $n, (string) $u['login']);
        });
    } else {
        nad_z_blokada($okret, function () use ($okret, $teraz, $u): void {
            if (nad_w_drodze($okret, $teraz) === null) blad('Okręt nie jest w drodze nad współrzędne.', 409);
            [$szer, $dl, $nos, $rel, , $obrot, $o] = nad_skad($okret, $teraz);
            $n = ['od' => $teraz, 'obrot' => 0, 'lot' => 0, 'powrot' => nad_czas_obrotu($nos, [1.0, 0.0, 0.0], $rel, 180.0, $obrot),
                'szer0' => round($szer, 5), 'dl0' => round($dl, 5), 'szer1' => round($szer, 5), 'dl1' => round($dl, 5),
                'rel0' => round($rel, 3), 'nos' => $nos, 'kurs' => true, 'cykl' => nad_cykl((string) $o['planeta'])];
            nad_zapisz($okret, (int) $o['planeta_id'], $n, (string) $u['login']);
        });
    }
    odpowiedz(desant_stan($u, $okret, $teraz));
}
