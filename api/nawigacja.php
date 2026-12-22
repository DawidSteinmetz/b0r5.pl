<?php
// Rdzeń nawigacji w układzie (9.12.2026). Czyste obliczenia, bez bazy — testy: narzedzia/nawigacja/testy.php
// (te same przypadki sprawdza js/rdzen/nawigacja.js: narzedzia/nawigacja/testy.mjs).
//
// Model pozycji statku w układzie (km od słońca, osie mapy: 0° = wschód, 90° = północ, liczby double bez zaokrągleń):
//  • na orbicie: ciało, wariant orbity (bliska R+300 km, średnia 4R, daleka 15R) i kąt miejsca — statek trzyma się
//    orbity, gdy ciało krąży: pozycja = ciało(t) + promień w kierunku kąta;
//  • poza orbitą: bezwzględny punkt (uklad_kx/ky) — stoi w miejscu, ciała przesuwają się obok;
//  • w locie: trasa (łamana [kx, ky, u], u — ułamek czasu ruchu, kordon grawitacyjny) w układzie odniesienia lotu.
//    Lot na orbitę ciała liczy się względem tego ciała (lot_rama_planeta_id): planeta krąży wokół słońca ok. 30 km/s,
//    a w studni statek ma ograniczoną prędkość (KORDON_KMS) — w nieruchomym układzie celowałby obok. Pozycja w chwili t =
//    ciało(t) + punkt trasy; koniec trasy leży dokładnie na promieniu wybranej orbity, więc przylot wchodzi na orbitę
//    bez przeskoku. Lot do punktu układu (i lot bez celu-ciała) — w nieruchomym układzie słońca.

declare(strict_types=1);

const NAV_NISKA_ORBITA_KM = 300.0;
const NAV_ROZPED_S = 120;           // rozpęd i hamowanie razem (jak LOT_ROZPED_S)

// Promień orbity wariantu (km od środka ciała o promieniu $R).
function nav_promien_orbity(float $R, string $wariant): float
{
    return match ($wariant) {
        'srednia' => $R * 4,
        'daleka' => $R * 15,
        default => $R + NAV_NISKA_ORBITA_KM,
    };
}

// Miejsce na orbicie: środek ciała + promień wariantu w kierunku kąta (°).
function nav_punkt_orbity(array $srodek, float $R, string $wariant, float $katDeg): array
{
    $ro = nav_promien_orbity($R, $wariant);
    $a = deg2rad($katDeg);
    return [(float) $srodek[0] + cos($a) * $ro, (float) $srodek[1] + sin($a) * $ro];
}

// Kąt (°, 0–360) wektora.
function nav_kat(float $dx, float $dy): float
{
    $k = fmod(rad2deg(atan2($dy, $dx)) + 360.0, 360.0);
    return $k >= 360.0 ? 0.0 : $k;
}

function nav_dlugosc(array $trasa): float
{
    $km = 0.0;
    for ($i = 0; $i < count($trasa) - 1; $i++) $km += hypot((float) $trasa[$i + 1][0] - (float) $trasa[$i][0], (float) $trasa[$i + 1][1] - (float) $trasa[$i][1]);
    return $km;
}

// Punkt trasy po ułamku czasu f (0–1): [kx, ky, kurs°]. Trasa z czasem przejścia [kx, ky, u] — po czasie, inaczej po drodze.
function nav_punkt_trasy(array $trasa, float $f): ?array
{
    $n = count($trasa);
    if ($n < 2) return $n ? [(float) $trasa[0][0], (float) $trasa[0][1], 0.0] : null;
    $f = max(0.0, min(1.0, $f));
    $dl = [0.0];
    for ($i = 0; $i < $n - 1; $i++) $dl[] = $dl[$i] + hypot((float) $trasa[$i + 1][0] - (float) $trasa[$i][0], (float) $trasa[$i + 1][1] - (float) $trasa[$i][1]);
    $calosc = $dl[$n - 1];
    if ($calosc <= 0) return [(float) $trasa[0][0], (float) $trasa[0][1], 0.0];
    $s = $f * $calosc;
    if (isset($trasa[0][2])) {
        // Czas → droga: w obrębie odcinka między punktami z u ruch jest jednostajny.
        $s = $calosc;
        for ($i = 0; $i < $n - 1; $i++) {
            $u0 = (float) $trasa[$i][2]; $u1 = (float) $trasa[$i + 1][2];
            if ($f <= $u1 || $i === $n - 2) {
                $p = $u1 > $u0 ? max(0.0, min(1.0, ($f - $u0) / ($u1 - $u0))) : 1.0;
                $s = $dl[$i] + ($dl[$i + 1] - $dl[$i]) * $p;
                break;
            }
        }
    }
    for ($i = 0; $i < $n - 1; $i++) {
        $d = $dl[$i + 1] - $dl[$i];
        if ($d <= 0) continue;
        if ($s <= $dl[$i + 1] || $i === $n - 2) {
            $p = max(0.0, min(1.0, ($s - $dl[$i]) / $d));
            $a = $trasa[$i]; $b = $trasa[$i + 1];
            return [(float) $a[0] + ((float) $b[0] - (float) $a[0]) * $p, (float) $a[1] + ((float) $b[1] - (float) $a[1]) * $p,
                nav_kat((float) $b[0] - (float) $a[0], (float) $b[1] - (float) $a[1])];
        }
    }
    $a = $trasa[$n - 2]; $b = $trasa[$n - 1];
    return [(float) $b[0], (float) $b[1], nav_kat((float) $b[0] - (float) $a[0], (float) $b[1] - (float) $a[1])];
}

// Pozycja w locie w chwili t (km od słońca): układ odniesienia lotu w chwili t (przed startem — w chwili startu,
// po przylocie — w chwili przylotu) + punkt trasy. $rama — położenie ciała odniesienia w chwili t albo null (słońce).
function nav_pozycja_lotu(array $trasa, int $od, int $do, float $t, ?callable $rama): ?array
{
    $p = nav_punkt_trasy($trasa, $do > $od ? ($t - $od) / ($do - $od) : 1.0);
    if (!$p) return null;
    $o = $rama ? $rama(min(max($t, $od), $do)) : [0.0, 0.0];
    return [$p[0] + (float) $o[0], $p[1] + (float) $o[1], $p[2]];
}

// Plan lotu w układzie od punktu $start (km od słońca, w chwili $t0 — gdy statek rusza) do:
//   $cel = ['cialo' => fn(t): [kx, ky], 'R' => promień ciała, 'wariant' => …, 'kat' => kąt, gdy start leży w środku ciała]
//   albo $cel = ['k' => [kx, ky]] (punkt układu).
// $przeszkody(t): ciała do omijania [[kx, ky, r, opis], …]; $studnie(t): studnie kordonu [[kx, ky, r, …], …] (km od słońca);
// $trasaFn(ciała, a, b): łamana omijająca ciała albo null; $kordonFn(trasa, studnie, v): [trasa z u, sekundy ruchu].
// Wynik (w układzie odniesienia lotu: względem ciała celu albo słońca): ['trasa' => [[kx, ky, u], …], 'km', 'ruch_s',
// 'czas_s' (z rozpędem), 'kat' (kąt miejsca na orbicie po przylocie) | null, 'wzgledny' => bool] albo null (brak trasy).
function nav_plan(array $start, int $t0, array $cel, callable $przeszkody, callable $studnie, float $v, callable $trasaFn, callable $kordonFn): ?array
{
    $cialo = $cel['cialo'] ?? null;
    $O = static fn(float $t): array => $cialo ? $cialo((int) round($t)) : [0.0, 0.0];
    $o0 = $O($t0);
    $a = [(float) $start[0] - $o0[0], (float) $start[1] - $o0[1]];
    $kat = null;
    if ($cialo) {
        $d = hypot($a[0], $a[1]);
        $kat = $d > 1e-6 ? nav_kat($a[0], $a[1]) : (float) ($cel['kat'] ?? 0.0);
        $b = nav_punkt_orbity([0.0, 0.0], (float) $cel['R'], (string) $cel['wariant'], $kat);
    } else {
        $b = [(float) $cel['k'][0], (float) $cel['k'][1]];
    }
    $wzgl = static function (array $lista, array $o): array {
        return array_map(static fn($c) => [(float) $c[0] - $o[0], (float) $c[1] - $o[1], ...array_slice($c, 2)], $lista);
    };
    // Ciała i studnie w układzie odniesienia lotu — w połowie lotu (dwa przybliżenia: czas zależy od trasy).
    $tSr = (float) $t0; $wynik = null;
    for ($i = 0; $i < 3; $i++) {
        $oSr = $O($tSr);
        $trasa = $trasaFn($wzgl($przeszkody((int) round($tSr)), $oSr), $a, $b);
        if (!$trasa) return null;
        [$trasaU, $ruch] = $kordonFn($trasa, $wzgl($studnie((int) round($tSr)), $oSr), $v);
        // Końce dokładnie w punktach startu i celu (bez zaokrągleń).
        $trasaU[0][0] = $a[0]; $trasaU[0][1] = $a[1];
        $n = count($trasaU) - 1; $trasaU[$n][0] = $b[0]; $trasaU[$n][1] = $b[1];
        $wynik = ['trasa' => $trasaU, 'km' => nav_dlugosc($trasa), 'ruch_s' => (float) $ruch, 'czas_s' => NAV_ROZPED_S + (float) $ruch,
            'kat' => $kat, 'wzgledny' => (bool) $cialo];
        $tSr = $t0 + $wynik['czas_s'] / 2;
    }
    return $wynik;
}

// Wejście na orbitę z punktu względem ciała: [kąt°, wariant] — wariant podany albo ten, którego promień najbliżej.
function nav_orbita_z_punktu(array $wzgl, float $R, ?string $wariant = null): array
{
    $d = max(1.0, hypot((float) $wzgl[0], (float) $wzgl[1]));
    if (!in_array($wariant, ['bliska', 'srednia', 'daleka'], true)) {
        $wariant = 'daleka'; $naj = INF;
        foreach (['bliska', 'srednia', 'daleka'] as $w) {
            $e = abs(log($d / max(1.0, nav_promien_orbity($R, $w))));
            if ($e < $naj) { $naj = $e; $wariant = $w; }
        }
    }
    return [nav_kat((float) $wzgl[0], (float) $wzgl[1]), $wariant];
}
