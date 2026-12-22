<?php
// Kordon grawitacyjny (5.12.2026). Każde ciało z polem grawitacyjnym — gwiazdę układu, planetę i księżyc — otacza
// studnia grawitacyjna (floty_studnie: gwiazda 20 promieni, planeta i księżyc 30 promieni). W studni KAŻDA jednostka
// porusza się ograniczoną prędkością: najwyżej KORDON_KMS km/s, bez względu na napęd. Wyjątek: jednostka, która umie latać
// w atmosferze (mapa_naped_jednostki.moze_ladowac) i ląduje — w studni ciała, na którym ląduje, leci normalnie.
//
// Gdzie działa: lot podświetlny w układzie (trasa z czasem przejścia, floty_lot), lot między układami (wyjście ze studni
// startu i wejście w studnię celu), lot do punktu skoku, zmiana orbity (floty_dolot), lot ręczny i autopilot na fizyce steru.
// Nie działa przy wyjściu z nadprzestrzeni: skok przebija się przez studnię, okręt staje od razu na wybranej orbicie.
// Przeglądarka liczy to samo: js/rdzen/kordon.js (mapa, okno mostka, przewidywana trasa autopilota).
// Zmiana tempa ślimaka: KORDON_KMS tu i w js/rdzen/kordon.js jednocześnie.

declare(strict_types=1);

// 200 km/s (9.12.2026, wcześniej 20): miara z ucieczki J-type 327 z Naboo (Epizod I) — od startu z Theed do przejścia
// przez blokadę na niskiej orbicie mija ok. minuty, a w zasięgu turbolaserów pancerników okręt jest tylko chwilę.
// Przy 200 km/s strefę ognia rzędu 10 000 km przecina się w ok. minutę, zmiana orbity średnia → bliska przy Naboo
// trwa ok. półtorej minuty, a wyjście z całej studni (30 promieni, ok. 180 000 km) — ok. kwadransa.
const KORDON_KMS = 200.0;

// Prędkość w studni: ślimacza, ale nigdy szybsza od własnej.
function kordon_v(float $v): float
{
    return min($v, KORDON_KMS);
}

// Studnie układu w punkcie mapy (x, y) w chwili t: [[kx, ky, r, grupa], ...] (km od słońca). $pomin — grupy ciał
// (planeta z księżycami, floty_grupa_planety), których kordon nie dotyczy (ciało, na którym jednostka ląduje).
function kordon_studnie(float $x, float $y, int $t, array $pomin = []): array
{
    if (!function_exists('floty_studnie')) return [];
    static $pamiec = [];
    $klucz = "$x|$y|$t";
    if (!isset($pamiec[$klucz])) {
        try { $pamiec[$klucz] = floty_studnie($x, $y, $t); } catch (Throwable $e) { $pamiec[$klucz] = []; }
        if (count($pamiec) > 64) array_shift($pamiec);
    }
    $out = [];
    foreach ($pamiec[$klucz] as $s) {
        $grupa = (string) ($s[4] ?? '');
        if ($grupa !== '' && in_array($grupa, $pomin, true)) continue;
        $out[] = [(float) $s[0], (float) $s[1], (float) $s[2], $grupa];
    }
    return $out;
}

// Studnie dla przeglądarki: { v: km/s ślimaka, studnie: [[kx, ky, r], ...] } albo null (bez ciał).
function kordon_dla_mapy(float $x, float $y, int $t): ?array
{
    $s = kordon_studnie($x, $y, $t);
    if (!$s) return null;
    return ['v' => KORDON_KMS, 'studnie' => array_map(static fn($w) => [round($w[0], 1), round($w[1], 1), round($w[2], 1)], $s)];
}

function kordon_w_studni(float $kx, float $ky, array $studnie): bool
{
    foreach ($studnie as $s) if (hypot($kx - $s[0], $ky - $s[1]) < $s[2]) return true;
    return false;
}

// Odległość (km) do najbliższej granicy studni — ruch krótszy od niej nie przekracza żadnej granicy.
function kordon_do_granicy(float $kx, float $ky, array $studnie): float
{
    $min = INF;
    foreach ($studnie as $s) $min = min($min, abs(hypot($kx - $s[0], $ky - $s[1]) - $s[2]));
    return $min;
}

// Głębokość punktu w studniach (km do wyjścia promieniem z najgłębszej) — 0 poza studniami.
function kordon_glebokosc(array $k, array $studnie): float
{
    $g = 0.0;
    foreach ($studnie as $s) $g = max($g, $s[2] - hypot($k[0] - $s[0], $k[1] - $s[1]));
    return $g;
}

// Odcinek a → b pocięty na granicach studni: [[t0, t1, w_studni], ...] (t — ułamek długości odcinka).
function kordon_odcinek(array $a, array $b, array $studnie): array
{
    $ax = (float) $a[0]; $ay = (float) $a[1];
    $dx = (float) $b[0] - $ax; $dy = (float) $b[1] - $ay; $l2 = $dx * $dx + $dy * $dy;
    $ts = [0.0, 1.0];
    if ($l2 > 0) foreach ($studnie as $s) {
        $fx = $ax - $s[0]; $fy = $ay - $s[1];
        $B = 2 * ($fx * $dx + $fy * $dy); $C = $fx * $fx + $fy * $fy - $s[2] * $s[2];
        $D = $B * $B - 4 * $l2 * $C;
        if ($D <= 0) continue;
        $q = sqrt($D);
        foreach ([(-$B - $q) / (2 * $l2), (-$B + $q) / (2 * $l2)] as $t) if ($t > 0 && $t < 1) $ts[] = $t;
    }
    sort($ts);
    $out = [];
    for ($i = 0; $i < count($ts) - 1; $i++) {
        if ($ts[$i + 1] - $ts[$i] < 1e-12) continue;
        $tm = ($ts[$i] + $ts[$i + 1]) / 2;
        $out[] = [$ts[$i], $ts[$i + 1], kordon_w_studni($ax + $dx * $tm, $ay + $dy * $tm, $studnie)];
    }
    return $out ?: [[0.0, 1.0, kordon_w_studni($ax, $ay, $studnie)]];
}

// Trasa (łamana w km) z czasem przejścia: [punkty [[kx, ky, u], ...], sekundy ruchu]. u — ułamek czasu lotu w punkcie
// (0 … 1): poza studniami jednostka leci z prędkością v (km/s), w studni — ślimaczo. Punkty dzielone na granicach studni.
function kordon_trasa(array $trasa, array $studnie, float $v): array
{
    $v = max(1e-6, $v);
    $vs = kordon_v($v);
    $p0 = [(float) $trasa[0][0], (float) $trasa[0][1]];
    $punkty = [[$p0[0], $p0[1], 0.0]];
    $t = 0.0;
    for ($i = 0; $i < count($trasa) - 1; $i++) {
        $a = [(float) $trasa[$i][0], (float) $trasa[$i][1]];
        $b = [(float) $trasa[$i + 1][0], (float) $trasa[$i + 1][1]];
        $L = hypot($b[0] - $a[0], $b[1] - $a[1]);
        if ($L <= 0) continue;
        foreach (kordon_odcinek($a, $b, $studnie) as [$t0, $t1, $w]) {
            $t += $L * ($t1 - $t0) / ($w ? $vs : $v);
            $punkty[] = [$a[0] + ($b[0] - $a[0]) * $t1, $a[1] + ($b[1] - $a[1]) * $t1, $t];
        }
    }
    $T = max(1e-9, $t);
    // Pełna precyzja (bez zaokrągleń): koniec trasy leży dokładnie w punkcie celu (api/nawigacja.php).
    return [array_map(static fn($p) => [$p[0], $p[1], min(1.0, $p[2] / $T)], $punkty), $t];
}

// Ułamek drogi po ułamku czasu f na trasie z czasem (punkty [kx, ky, u]); bez u — f.
function kordon_droga_z_czasu(array $punkty, float $f): float
{
    $n = count($punkty);
    if ($n < 2 || !isset($punkty[0][2])) return $f;
    $f = max(0.0, min(1.0, $f));
    $dl = [0.0];
    for ($i = 0; $i < $n - 1; $i++) $dl[] = $dl[$i] + hypot((float) $punkty[$i + 1][0] - (float) $punkty[$i][0], (float) $punkty[$i + 1][1] - (float) $punkty[$i][1]);
    $calosc = $dl[$n - 1];
    if ($calosc <= 0) return $f;
    for ($i = 0; $i < $n - 1; $i++) {
        $u0 = (float) $punkty[$i][2]; $u1 = (float) $punkty[$i + 1][2];
        if ($f <= $u1 || $i === $n - 2) {
            $p = $u1 > $u0 ? max(0.0, min(1.0, ($f - $u0) / ($u1 - $u0))) : 1.0;
            return ($dl[$i] + ($dl[$i + 1] - $dl[$i]) * $p) / $calosc;
        }
    }
    return 1.0;
}

// Lot między układami: ułamek drogi po ułamku czasu f, gdy lot_trasa_json = {"kordon": [u1, u2]} — do u1 jednostka
// wypełza ze studni startu, od u2 pełznie w studni celu (w obu przypadkach na mapie galaktyki stoi w miejscu).
function kordon_postep(float $f, $trasaJson): float
{
    $f = max(0.0, min(1.0, $f));
    $m = is_string($trasaJson) && $trasaJson !== '' ? json_decode($trasaJson, true) : (is_array($trasaJson) ? $trasaJson : null);
    $k = is_array($m) && isset($m['kordon']) && is_array($m['kordon']) ? $m['kordon'] : null;
    if (!$k) return $f;
    $u1 = (float) $k[0]; $u2 = (float) $k[1];
    return $u2 > $u1 ? max(0.0, min(1.0, ($f - $u1) / ($u2 - $u1))) : ($f < $u1 ? 0.0 : 1.0);
}

// Promień orbity wariantu dla kordonu (km od środka planety); krawędź = brzeg studni planety.
function kordon_promien_wariantu(float $R, string $wariant): float
{
    return $wariant === 'krawedz' ? $R * (defined('STUDNIA_PLANETY_R') ? STUDNIA_PLANETY_R : 30)
        : (float) (floty_promien_orbity_km($R, $wariant) ?? $R * 15);
}

// Czas (s) ślimaczego dolotu między wariantami orbity planety o promieniu R (km) — cała droga leży w jej studni.
function kordon_dolot_s(float $R, string $z, string $na): float
{
    return abs(kordon_promien_wariantu($R, $z) - kordon_promien_wariantu($R, $na)) / KORDON_KMS;
}

// Jednostki, które umieją latać w atmosferze (lądują): id => true.
function kordon_atmosferyczne(array $ids): array
{
    $ids = array_values(array_filter(array_map('intval', $ids)));
    if (!$ids) return [];
    try {
        $q = polaczenie_bazy()->prepare('SELECT obiekt_id FROM mapa_naped_jednostki WHERE moze_ladowac = 1 AND obiekt_id IN ('
            . implode(',', array_fill(0, count($ids), '?')) . ')');
        $q->execute($ids);
        return array_fill_keys(array_map('intval', $q->fetchAll(PDO::FETCH_COLUMN)), true);
    } catch (Throwable $e) { return []; }
}

// Ruch ustalony (stała prędkość v, przesuw dyszami vb, prędkość kątowa omega °/s) przez dt sekund od (kx, ky), kurs
// nawigacyjny (°). Te same wzory co reszta lotu ręcznego (lot_reczny_przelicz). Zwraca [kx, ky, kurs].
function kordon_luk(float $kx, float $ky, float $kurs, float $v, float $vb, float $omega, float $dt): array
{
    $k0 = deg2rad($kurs);
    if (abs($omega) < 1e-9) return [$kx + ($v * sin($k0) + $vb * cos($k0)) * $dt, $ky + ($v * cos($k0) - $vb * sin($k0)) * $dt, $kurs];
    $wr = deg2rad($omega);
    $k1 = $k0 + $wr * $dt;
    return [$kx + $v / $wr * (cos($k0) - cos($k1)) + $vb / $wr * (sin($k1) - sin($k0)),
        $ky + $v / $wr * (sin($k1) - sin($k0)) + $vb / $wr * (cos($k1) - cos($k0)), $kurs + $omega * $dt];
}

// Trasa z czasami w punktach ([[t, kx, ky], ...], klucze myśliwców i promów): czasy liczone na nowo z prędkości v poza
// studniami i ślimaczej w studniach; punkty dzielone na granicach studni. Odcinek, który już stał w miejscu (postój),
// zachowuje swój czas.
function kordon_trasa_czasowa(array $trasa, array $studnie, float $v): array
{
    if (count($trasa) < 2 || !$studnie) return $trasa;
    $v = max(1e-6, $v);
    $vs = kordon_v($v);
    $t = (float) $trasa[0][0];
    $out = [[(int) round($t), (float) $trasa[0][1], (float) $trasa[0][2]]];
    for ($i = 0; $i < count($trasa) - 1; $i++) {
        $a = [(float) $trasa[$i][1], (float) $trasa[$i][2]];
        $b = [(float) $trasa[$i + 1][1], (float) $trasa[$i + 1][2]];
        $L = hypot($b[0] - $a[0], $b[1] - $a[1]);
        $tOdc = (float) $trasa[$i + 1][0] - (float) $trasa[$i][0];
        if ($L <= 0) { $t += max(0.0, $tOdc); $out[] = [(int) round($t), $b[0], $b[1]]; continue; }
        // Tempo odcinka z planu (pościg może mieć postoje) — w studniach najwyżej ślimacze.
        $vOdc = $tOdc > 0 ? min($v, $L / $tOdc) : $v;
        foreach (kordon_odcinek($a, $b, $studnie) as [$t0, $t1, $w]) {
            $t += $L * ($t1 - $t0) / ($w ? min($vOdc, $vs) : $vOdc);
            $out[] = [(int) max(end($out)[0] + 1, round($t)), round($a[0] + ($b[0] - $a[0]) * $t1, 1), round($a[1] + ($b[1] - $a[1]) * $t1, 1)];
        }
    }
    return $out;
}
