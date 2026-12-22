<?php
// Skok ze studni grawitacyjnej (8.12.2026). Hipernapęd wejdzie w nadprzestrzeń także w studni ciała (floty_studnie), ale
// bierze wtedy więcej mocy: tym więcej, im głębiej, i tym więcej, im bardziej kurs skoku odchyla się od kierunku prosto
// od ciała. Bokiem (90° i więcej) albo w stronę ciała ze studni skoczyć się nie da.
//
// Głębokość: f = odległość od środka ciała / promień studni (planeta i księżyc: 30 promieni, gwiazda: 20 promieni).
// Odchylenie kursu o kąt a działa jak większa głębokość: 1 − f dzieli się przez cos a.
// Bezpieczna moc zależy od klasy hipernapędu (STUDNIA_KLASY). Przeciążenie dokłada do niej 25 albo 50 punktów: ryzyko
// uszkodzenia hipernapędu i reaktora oraz większy błąd wyjścia (migracja 140). Opis: narzedzia/mostek/MECHANIKA.md 11.7.

declare(strict_types=1);

// [klasa hipernapędu do, bezpieczna moc (1 = moc znamionowa)] — sprawny napęd; dalsze klasy: 100%.
const STUDNIA_KLASY = [[1.0, 1.50], [2.0, 1.30], [5.0, 1.15]];
// [f, potrzebna moc] przy kursie prosto od ciała; między punktami liniowo. Planeta: 30, 20, 15, 10, 5 i 0 promieni.
const STUDNIA_MOC = [[1.0, 1.0], [2 / 3, 1.15], [1 / 2, 1.30], [1 / 3, 1.50], [1 / 6, 1.80], [0.0, 2.50]];
const STUDNIA_PRZECIAZENIA = [0, 25, 50];
const STUDNIA_RYZYKO = 1.2;                                                  // szansa uszkodzeń na 100 punktów ponad limit
const STUDNIA_USZKODZENIA = ['naped' => [10, 25], 'reaktor' => [5, 15]];     // punkty sprawności

function studnia_przeciazenie_dostepne(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT uszk_reaktor, uszk_naped FROM mapa_rozkazy_skokow_jednostki LIMIT 0'); $jest = true; }
        catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// Bezpieczna moc hipernapędu: z klasy, zapas ponad 100% maleje ze sprawnością napędu (0–1).
function studnia_limit_klasy(float $klasa, float $sprawnosc): float
{
    foreach (STUDNIA_KLASY as [$do, $moc]) if ($klasa <= $do + 1e-6) return 1 + ($moc - 1) * max(0.0, min(1.0, $sprawnosc));
    return 1.0;
}

// Potrzebna moc skoku przy głębokości f i kursie odchylonym o kąt, którego cosinus to c. INF: skok niemożliwy.
function studnia_moc(float $f, float $c): float
{
    if ($f >= 1) return 1.0;
    if ($c < 1e-3) return INF;
    $f = 1 - (1 - $f) / $c;
    if ($f < -1e-9) return INF;
    $f = max(0.0, $f);
    for ($i = 1; $i < count(STUDNIA_MOC); $i++) {
        [$f0, $p0] = STUDNIA_MOC[$i - 1]; [$f1, $p1] = STUDNIA_MOC[$i];
        if ($f >= $f1) return $p0 + ($p1 - $p0) * ($f0 - $f) / ($f0 - $f1);
    }
    return INF;
}

// Odwrotność: najmniejsze f, z którego moc wystarcza przy kursie prosto od ciała.
function studnia_glebokosc(float $moc): float
{
    if ($moc <= 1) return 1.0;
    for ($i = 1; $i < count(STUDNIA_MOC); $i++) {
        [$f0, $p0] = STUDNIA_MOC[$i - 1]; [$f1, $p1] = STUDNIA_MOC[$i];
        if ($moc <= $p1) return $f0 - ($f0 - $f1) * ($moc - $p0) / ($p1 - $p0);
    }
    return 0.0;
}

// Miejsca, z których można skoczyć z orbity (km i stopnie względem planety), od najbliższego: [[kąt, odległość, moc], ...].
// $R — promień planety, $ro — promień orbity, $orbita — kąt miejsca na orbicie, $kurs — kurs skoku, $mocMaks — moc do użycia.
// Prosto ku celowi można skoczyć najniżej; bliżej swojej strony orbity trzeba odlecieć wyżej, ale droga bywa krótsza.
function studnia_punkty(float $R, float $ro, float $orbita, float $kurs, float $mocMaks): array
{
    $Rs = $R * STUDNIA_PLANETY_R;
    $f0 = studnia_glebokosc($mocMaks);
    $delta = fmod($orbita - $kurs + 540, 360) - 180;
    $out = [];
    for ($i = 0; $i <= 12; $i++) {
        $fi = $delta * $i / 12;
        if (abs($fi) > 85) break;
        $c = cos(deg2rad($fi));
        $d = max($ro, $Rs * (1 - (1 - $f0) * $c));
        // Długość przelotu; gdy planeta stoi na drodze, dochodzi jej obejście.
        $b = deg2rad($delta - $fi);
        $dx = $d - $ro * cos($b); $dy = -$ro * sin($b); $km = hypot($dx, $dy);
        $t = $km > 0 ? max(0.0, min(1.0, -($ro * cos($b) * $dx + $ro * sin($b) * $dy) / ($km * $km))) : 0.0;
        if (hypot($ro * cos($b) + $dx * $t, $ro * sin($b) + $dy * $t) < $R * 1.02) $km += M_PI * $R;
        $out[] = [$kurs + $fi, $d, min($mocMaks, studnia_moc($d / $Rs, $c)), $km];
    }
    usort($out, static fn($a, $b) => $a[3] <=> $b[3]);
    return $out;
}

// Studnie, w których leży punkt $k (z listy floty_studnie): ['moc' => najwyższa potrzebna, 'nazwa' => ciało] albo null.
// $pomin — grupa planety, z której orbity jednostka startuje. Z planety i jej księżyców liczy się najmniejsza studnia.
function studnia_w_punkcie(array $studnie, array $k, float $kurs, string $pomin = '#'): ?array
{
    $grupy = [];
    foreach ($studnie as $s) {
        if ($s[4] !== '' && $s[4] === $pomin) continue;
        if (hypot($k[0] - $s[0], $k[1] - $s[1]) < $s[2] && (!isset($grupy[$s[4]]) || $s[2] < $grupy[$s[4]][2])) $grupy[$s[4]] = $s;
    }
    $wynik = null;
    foreach ($grupy as $s) {
        $dx = $k[0] - $s[0]; $dy = $k[1] - $s[1]; $d = hypot($dx, $dy);
        $c = $d > 0 ? ($dx * cos(deg2rad($kurs)) + $dy * sin(deg2rad($kurs))) / $d : 0.0;
        $moc = studnia_moc($d / $s[2], $c);
        if (!$wynik || $moc > $wynik['moc']) $wynik = ['moc' => $moc, 'nazwa' => $s[4] === '' ? 'słońca układu' : 'planety ' . $s[3]];
    }
    return $wynik;
}

// „Doleć i skocz”: miejsca w układzie startu, z których skok jest możliwy: [[[kx, ky], moc], ...] (bez kolejności).
// $cel — punkt celu w tym samym układzie (km) albo null: skok do innego układu stałym kursem $kurs (°).
// $grupaCelu — planeta celu w tym układzie (jej studnię skok przebija). $studnie i $ciala: floty_studnie, floty_ciala.
// Sprawdzane: wyjścia ze studni, w których stoi jednostka (pierścień za brzegiem i miejsca, gdzie moc już wystarcza),
// oraz przesunięcia w bok, po których linia skoku mija studnię stojącą na drodze.
function studnia_miejsca_skoku(array $studnie, array $ciala, array $k0, ?array $cel, float $kurs, string $grupaCelu, float $mocMaks): array
{
    $u = [cos(deg2rad($kurs)), sin(deg2rad($kurs))];
    $w = static fn(array $k, array $s): bool => hypot($k[0] - $s[0], $k[1] - $s[1]) < $s[2];
    $koniec = static fn(array $k): array => $cel ?? [$k[0] + $u[0] * DALEKO_KM, $k[1] + $u[1] * DALEKO_KM];
    $naDrodze = static fn(array $k): array => array_values(array_filter($studnie, static fn($s) => ($s[4] === '' || $s[4] !== $grupaCelu)
        && !$w($k, $s) && floty_odcinek_studnia([$s], $k, $koniec($k)) !== null));
    // Cel w studni, w której jednostka już jest: tam leci się podświetlnie.
    foreach ($studnie as $s) if ($s[4] !== '' && $s[4] === $grupaCelu && $w($k0, $s)) return [];
    $punkty = [$k0];
    $f0 = studnia_glebokosc($mocMaks);
    foreach ($studnie as $s) {
        if (!$w($k0, $s)) continue;
        $promien = atan2($k0[1] - $s[1], $k0[0] - $s[0]);
        for ($i = 0; $i < 24; $i++) $punkty[] = [$s[0] + cos($promien + $i * M_PI / 12) * $s[2] * 1.02, $s[1] + sin($promien + $i * M_PI / 12) * $s[2] * 1.02];
        $ks = $cel ? atan2($cel[1] - $k0[1], $cel[0] - $k0[0]) : deg2rad($kurs);
        $katy = array_map('deg2rad', range(-80, 80, 10));
        $katy[] = $promien - $ks;
        foreach ($katy as $fi) {
            if (cos($fi) < 0.1) continue;
            $d = $s[2] * (1.01 - (1 - $f0) * cos($fi));
            $punkty[] = [$s[0] + cos($ks + $fi) * $d, $s[1] + sin($ks + $fi) * $d];
        }
    }
    // Dwie rundy przesunięć: po ominięciu jednej studni na drodze może stać następna.
    $nowe = $punkty;
    for ($runda = 0; $runda < 2 && count($punkty) < 1500; $runda++) {
        $dalej = [];
        foreach ($nowe as $k) foreach ($naDrodze($k) as $s) foreach ([-1, 1] as $bok) {
            $r = $s[2] * 1.02;
            if ($cel) {
                $D = hypot($s[0] - $cel[0], $s[1] - $cel[1]);
                if ($D <= $r) continue;
                $a = atan2($s[1] - $cel[1], $s[0] - $cel[0]) + $bok * asin($r / $D);
                $t = max(0.0, ($k[0] - $cel[0]) * cos($a) + ($k[1] - $cel[1]) * sin($a));
                $dalej[] = [$cel[0] + cos($a) * $t, $cel[1] + sin($a) * $t];
            } else {
                $t = ($k[0] - $s[0]) * $u[0] + ($k[1] - $s[1]) * $u[1];
                $dalej[] = [$s[0] - $u[1] * $r * $bok + $u[0] * $t, $s[1] + $u[0] * $r * $bok + $u[1] * $t];
            }
        }
        $nowe = array_slice($dalej, 0, 1000);
        $punkty = array_merge($punkty, $nowe);
    }
    $out = [];
    foreach ($punkty as $k) {
        if (floty_odcinek_cialo($ciala, $k, $k) || $naDrodze($k)) continue;
        $kursK = $cel ? rad2deg(atan2($cel[1] - $k[1], $cel[0] - $k[0])) : $kurs;
        $st = studnia_w_punkcie($studnie, $k, $kursK);
        if ($st && $st['moc'] > $mocMaks + 1e-6) continue;
        // Samo ciało na linii skoku (np. planeta za księżycem, z którego studni jednostka startuje).
        if (floty_odcinek_cialo($cel ? array_values(array_filter($ciala, static fn($c) => !$w($cel, $c))) : $ciala, $k, $koniec($k))) continue;
        $out[] = [$k, $st ? $st['moc'] : 1.0];
    }
    return $out;
}
