<?php
// Testy rdzenia nawigacji (api/nawigacja.php) bez bazy. Uruchom: php narzedzia/nawigacja/testy.php
// Zapisuje też przypadki dla przeglądarki (przypadki.json) — sprawdza je narzedzia/nawigacja/testy.mjs (node).

declare(strict_types=1);
require __DIR__ . '/../../api/floty.php'; // nawigacja.php, kordon.php i geometria omijania ciał (bez bazy)

$bledy = 0; $ile = 0;
function ok(bool $w, string $opis): void
{
    global $bledy, $ile; $ile++;
    if (!$w) { $bledy++; echo "BŁĄD: $opis\n"; }
}
function blisko(float $a, float $b, float $tol, string $opis): void { ok(abs($a - $b) <= $tol, "$opis: $a ≠ $b (±$tol)"); }

// Planeta krąży wokół słońca 30 km/s (promień 1 j.a.), R = 4000 km; księżyc 400 000 km od niej.
const AU = 149597870.7;
$planeta = static function (float $t): array { $w = 30.0 / AU; return [AU * cos($w * $t), AU * sin($w * $t)]; };
$ksiezyc = static function (float $t) use ($planeta): array { $p = $planeta($t); $w = 1.0 / 400000; return [$p[0] + 400000 * cos($w * $t + 1), $p[1] + 400000 * sin($w * $t + 1)]; };
$R = 4000.0; $Rk = 1700.0;
$przeszkody = static fn(int $t): array => [[0.0, 0.0, 700000.0 * 3, 'gwiazdę'], [...$planeta($t), $R + 50, 'planetę'], [...$ksiezyc($t), $Rk + 50, 'księżyc']];
$studnie = static fn(int $t): array => [[0.0, 0.0, 700000.0 * 20, ''], [...$planeta($t), $R * 30, 'p'], [...$ksiezyc($t), $Rk * 30, 'p']];
$trasaFn = 'floty_trasa_antykolizyjna';
$kordonFn = 'kordon_trasa';
$v = 62326.0;

// 1. Zmiana orbity przy krążącej planecie: średnia → bliska, bliska → średnia, średnia → daleka. Kąt miejsca stały,
//    droga po promieniu, przylot dokładnie na promieniu wybranej orbity, bez przeskoku na końcu.
foreach ([['srednia', 'bliska', 3 * $R - 300], ['bliska', 'srednia', 3 * $R - 300], ['srednia', 'daleka', 11 * $R]] as [$z, $na, $km]) {
    $t0 = 1000000; $kat0 = 135.0;
    $start = nav_punkt_orbity($planeta($t0), $R, $z, $kat0);
    $p = nav_plan($start, $t0, ['cialo' => $planeta, 'R' => $R, 'wariant' => $na], $przeszkody, $studnie, $v, $trasaFn, $kordonFn);
    ok($p !== null, "plan $z → $na");
    blisko($p['km'], $km, 1e-6, "droga $z → $na");
    blisko($p['kat'], $kat0, 1e-9, "kąt orbity $z → $na");
    blisko($p['ruch_s'], $km / KORDON_KMS, 1e-6, "czas w studni $z → $na (KORDON_KMS)");
    $t1 = $t0 + (int) ceil($p['czas_s']);
    $rama = static fn($t) => $planeta($t);
    $poz0 = nav_pozycja_lotu($p['trasa'], $t0, $t1, $t0, $rama);
    blisko(hypot($poz0[0] - $start[0], $poz0[1] - $start[1]), 0, 1e-6, "start lotu $z → $na w miejscu na orbicie");
    $poz1 = nav_pozycja_lotu($p['trasa'], $t0, $t1, $t1, $rama);
    $cel = nav_punkt_orbity($planeta($t1), $R, $na, $kat0);
    blisko(hypot($poz1[0] - $cel[0], $poz1[1] - $cel[1]), 0, 1e-6, "przylot $z → $na na orbicie");
    [$katP, $warP] = nav_orbita_z_punktu([$poz1[0] - $planeta($t1)[0], $poz1[1] - $planeta($t1)[1]], $R);
    ok($warP === $na, "wariant po przylocie $z → $na ($warP)");
    blisko($katP, $kat0, 1e-6, "kąt po przylocie $z → $na");
    // Odległość od planety zmienia się monotonicznie (bez zawracania).
    $poprz = null; $mono = true;
    for ($t = $t0; $t <= $t1; $t += 7) {
        $q = nav_pozycja_lotu($p['trasa'], $t0, $t1, $t, $rama); $pl = $planeta($t);
        $d = hypot($q[0] - $pl[0], $q[1] - $pl[1]);
        if ($poprz !== null && ($na === 'bliska' ? $d > $poprz + 1e-6 : $d < $poprz - 1e-6)) $mono = false;
        $poprz = $d;
    }
    ok($mono, "promień zmienia się monotonicznie $z → $na");
}

// 2. Lot z orbity planety na orbitę księżyca: względem księżyca, przylot na wybranej orbicie od strony nadlotu, trasa
//    omija planetę.
$t0 = 2000000;
$start = nav_punkt_orbity($planeta($t0), $R, 'daleka', 270.0);
$p = nav_plan($start, $t0, ['cialo' => $ksiezyc, 'R' => $Rk, 'wariant' => 'srednia'], $przeszkody, $studnie, $v, $trasaFn, $kordonFn);
ok($p !== null && $p['wzgledny'], 'plan planeta → księżyc');
$t1 = $t0 + (int) ceil($p['czas_s']);
$poz1 = nav_pozycja_lotu($p['trasa'], $t0, $t1, $t1, $ksiezyc);
$k1 = $ksiezyc($t1);
blisko(hypot($poz1[0] - $k1[0], $poz1[1] - $k1[1]), 4 * $Rk, 1e-6, 'przylot na średnią orbitę księżyca');
$kol = false;
for ($t = $t0; $t <= $t1; $t += 10) {
    $q = nav_pozycja_lotu($p['trasa'], $t0, $t1, $t, $ksiezyc); $pl = $planeta($t);
    if (hypot($q[0] - $pl[0], $q[1] - $pl[1]) < $R) $kol = true;
}
ok(!$kol, 'lot do księżyca nie przechodzi przez planetę');

// 3. Lot z orbity do punktu układu: w układzie słońca, koniec dokładnie w punkcie.
$t0 = 3000000;
$start = nav_punkt_orbity($planeta($t0), $R, 'bliska', 10.0);
$cel = [$start[0] + 250000.123456789, $start[1] - 99999.987654321];
$p = nav_plan($start, $t0, ['k' => $cel], $przeszkody, $studnie, $v, $trasaFn, $kordonFn);
ok($p !== null && !$p['wzgledny'] && $p['kat'] === null, 'plan do punktu');
$t1 = $t0 + (int) ceil($p['czas_s']);
$k = nav_pozycja_lotu($p['trasa'], $t0, $t1, $t1 + 50, null);
ok($k[0] === $cel[0] && $k[1] === $cel[1], 'przylot dokładnie w punkcie (bez zaokrągleń)');

// 4. Start w środku ciała (brak kierunku): kąt awaryjny.
$p = nav_plan($planeta(0), 0, ['cialo' => $planeta, 'R' => $R, 'wariant' => 'daleka', 'kat' => 42.0], static fn($t) => [], static fn($t) => [], $v, $trasaFn, $kordonFn);
blisko($p['kat'], 42.0, 1e-9, 'kąt awaryjny');

// 5. Przypadki wspólne z przeglądarką: punkt trasy i pozycja w locie.
$przypadki = [];
$trasy = [
    [[0.0, 0.0], [1000.0, 0.0], [1000.0, 500.0]],
    [[10.5, -3.25, 0.0], [5000.0, 120.0, 0.2], [9000.0, 9000.0, 0.9], [9100.0, 9050.0, 1.0]],
    [[-1.0e8, 3.3e7, 0.0], [-1.0e8 + 12345.678, 3.3e7 + 0.001, 1.0]],
];
foreach ($trasy as $i => $tr) foreach ([0.0, 0.1, 0.2, 0.37, 0.5, 0.9, 0.95, 1.0] as $f) {
    $przypadki[] = ['typ' => 'punkt', 'trasa' => $tr, 'f' => $f, 'wynik' => nav_punkt_trasy($tr, $f)];
}
$lot = nav_plan(nav_punkt_orbity($planeta(5000), $R, 'srednia', 300.0), 5000, ['cialo' => $planeta, 'R' => $R, 'wariant' => 'bliska'], $przeszkody, $studnie, $v, $trasaFn, $kordonFn);
$od = 5000; $do = 5000 + (int) ceil($lot['czas_s']);
foreach ([4000, 5000, 5100, 5300, $do - 1, $do, $do + 100] as $t) {
    $przypadki[] = ['typ' => 'lot', 'trasa' => $lot['trasa'], 'od' => $od, 'do' => $do, 't' => $t, 'wynik' => nav_pozycja_lotu($lot['trasa'], $od, $do, $t, $planeta)];
}
foreach (['bliska', 'srednia', 'daleka'] as $w) foreach ([0.0, 33.3, 271.0] as $kat) {
    $przypadki[] = ['typ' => 'orbita', 'srodek' => [1.5e8, -2.0e7], 'R' => $R, 'wariant' => $w, 'kat' => $kat, 'wynik' => nav_punkt_orbity([1.5e8, -2.0e7], $R, $w, $kat)];
}
file_put_contents(__DIR__ . '/przypadki.json', json_encode($przypadki, JSON_PRESERVE_ZERO_FRACTION | JSON_PRETTY_PRINT));

echo $bledy ? "$bledy z $ile testów nie przeszło.\n" : "OK: $ile testów.\n";
exit($bledy ? 1 : 0);
