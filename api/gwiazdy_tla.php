<?php
// Gwiazdy tła z ziarna — wierna kopia js/rdzen/gwiazdy_tla.js (wersja generatora 1) po stronie serwera.
// Serwer liczy te same gwiazdy co mapa: ta sama pozycja, klasa i oznaczenie ISK. Arytmetyka 32-bitowa jak
// w JS (Math.imul, >>>), więc zgodność sprawdza test narzedzia/planety/test_gwiazdy_tla.sh (JS vs PHP).
// Zmiana stałych tutaj bez zmiany w JS (i odwrotnie) przesuwa gwiazdy — obie strony muszą mieć tę samą wersję.

declare(strict_types=1);

const GT_WERSJA = 1;
const GT_ZIARNO = 0x484c4b31;
const GT_X0 = -27000, GT_Y0 = 26700, GT_KOL_PC = 2400, GT_WIER_PC = 3000, GT_KAFEL = 300;
const GT_TX = 26 * (GT_KOL_PC / GT_KAFEL), GT_TY = 24 * (GT_WIER_PC / GT_KAFEL);
const GT_K = 1312.4836539999035;
const GT_ODSTEP_PC = 0.5;
const GT_UDZIAL_PODWOJNYCH = 0.3;
const GT_ZNANE_MIN = 0.02, GT_ZX0 = -15000, GT_ZY0 = 17000, GT_ZKOM = 1000;
const GT_ZNANE = [
  '04540000000000000000000000000000000000', '05950000000000000000000000000000000000', '04540000000000454000000000000000000000',
  '00000000000000595454045554554000000000', '00000000000045595595059995995000000000', '00000000004559599595459559595540000000',
  '00000000005959999599595559955950000000', '00000000045599995955999999955540000000', '00000000059599999599999999999540000000',
  '00000000045599999999999999995950000000', '00000000455599999999999999995540000000', '00000000599999999999999999999950454000',
  '00000004599999999999999999999954595000', '00000005959999999999999999999995595000', '00000005995599999999999999999995454000',
  '00000455954599999999999999999554000000', '00000599545999999999999959999555400000', '00000459504599999999999999999999500000',
  '45400059500459999999999999999995400000', '59500059500459999999999999999955400000', '45445445445599999999999999999959500000',
  '00459500459599999999999999999955404540', '00595400599599999999999999999554005950', '00454004555599999999995995999595005950',
  '00000005999999999999999599999954004540', '00004545599595999999999999995554000000', '00045959599999999999999999999595000000',
  '00059545999999999999999999995454000000', '00045404599999999999999599995540000000', '00045545459999999999999959959950000000',
  '00059959599999999995999595995540000000', '00045599599999999999999559995000000000', '00000455599999999999995559554000000000',
  '00000005999999995995595999500000000000', '00000005959999959954455955400000000000', '00000454559999595955595950000000000000',
  '00000595045555999999595540000000000000', '00000454000059999999554000000000000000', '00000000000045555555400000000000000000',
  '00000000000000595540000000000000000000', '00000000000000455950000000000000000000', '00000000000000059950000000000000000000',
  '00000000000000045540000000000000000000', '00000000000000000000000000000000000000',
];
// Klasa, udział, promień (km) — jak KLASY w JS.
const GT_KLASY = [['O', 0.0005, 6960000], ['B', 0.003, 3480000], ['A', 0.01, 1250000], ['F', 0.03, 905000], ['G', 0.076, 696000],
    ['K', 0.12, 557000], ['RG', 0.01, 69600000], ['WD', 0.05, 8400], ['M', 1, 278000]];
const GT_RANGA = ['O' => 0, 'B' => 1, 'A' => 2, 'RG' => 2, 'F' => 3, 'G' => 4, 'K' => 5, 'WD' => 5, 'M' => 6];

function gt_imul(int $a, int $b): int
{
    $a &= 0xFFFFFFFF; $b &= 0xFFFFFFFF;
    return (($a & 0xFFFF) * $b + (((($a >> 16) * $b) & 0xFFFF) << 16)) & 0xFFFFFFFF;
}
function gt_mix(int $x): int
{
    $x &= 0xFFFFFFFF;
    $x ^= $x >> 16; $x = gt_imul($x, 0x7feb352d);
    $x ^= $x >> 15; $x = gt_imul($x, 0x846ca68b);
    $x ^= $x >> 16;
    return $x;
}
function gt_hash32(int $a, int $b, int $c, int $d): int
{
    $m = 0xFFFFFFFF;
    return gt_mix(GT_ZIARNO ^ gt_mix(($a + gt_mix(($b + gt_mix(($c + gt_mix($d)) & $m)) & $m)) & $m));
}
function gt_u01(int $h): float { return $h / 4294967296; }

function gt_szum(float $x, float $y): float
{
    $gx = $x / 1500; $gy = $y / 1500;
    $ix = (int) floor($gx); $iy = (int) floor($gy);
    $fx = $gx - $ix; $fy = $gy - $iy;
    $sx = $fx * $fx * (3 - 2 * $fx); $sy = $fy * $fy * (3 - 2 * $fy);
    $w = fn(int $a, int $b): float => gt_u01(gt_hash32($a, $b, -1, -1));
    $g = $w($ix, $iy) + ($w($ix + 1, $iy) - $w($ix, $iy)) * $sx;
    $d = $w($ix, $iy + 1) + ($w($ix + 1, $iy + 1) - $w($ix, $iy + 1)) * $sx;
    return $g + ($d - $g) * $sy;
}
function gt_znane(float $x, float $y): float
{
    $gx = ($x - GT_ZX0) / GT_ZKOM - 0.5; $gy = (GT_ZY0 - $y) / GT_ZKOM - 0.5;
    $ix = (int) floor($gx); $iy = (int) floor($gy); $fx = $gx - $ix; $fy = $gy - $iy;
    $w = fn(int $i, int $j): float => ($j >= 0 && $j < count(GT_ZNANE) && $i >= 0 && $i < strlen(GT_ZNANE[0])) ? (ord(GT_ZNANE[$j][$i]) - 48) / 9 : 0.0;
    $g = $w($ix, $iy) + ($w($ix + 1, $iy) - $w($ix, $iy)) * $fx; $d = $w($ix, $iy + 1) + ($w($ix + 1, $iy + 1) - $w($ix, $iy + 1)) * $fx;
    return $g + ($d - $g) * $fy;
}
function gt_gestosc(float $x, float $y): float
{
    static $c = null;
    $c ??= ['cos' => cos(120 * M_PI / 180), 'sin' => sin(120 * M_PI / 180), 'tan' => tan(16 * M_PI / 180)];
    $dx = $x - 600; $dy = $y - 300; $r = hypot($dx, $dy);
    $zgrubienie = 4 * exp(-(($r / 1800) ** 2));
    $faza = 2 * (atan2($dy, $dx) - log(max($r, 500) / 500) / $c['tan']);
    $ramie = ((1 + cos($faza)) / 2) ** (2 + $r / 9000);
    $miedzy = 0.35 * exp(-$r / 9000);
    $dysk = exp(-$r / 9000) * ($miedzy + 1.3 * $ramie) * (0.6 + 0.8 * gt_szum($x, $y));
    $ex = $x - 1500; $ey = $y + 3000;
    $q = hypot(($ex * $c['cos'] + $ey * $c['sin']) / 23250, ($ey * $c['cos'] - $ex * $c['sin']) / 18600);
    $brzeg = ($q > 0.75 ? exp(-((($q - 0.75) / 0.25) ** 2)) : 1) * ($r > 17000 ? exp(-((($r - 17000) / 6000) ** 2)) : 1);
    return ($zgrubienie + $dysk) * $brzeg + GT_ZNANE_MIN * gt_znane($x, $y);
}
function gt_liczba_w_kaflu(int $tx, int $ty): int
{
    static $pam = [];
    if ($tx < 0 || $ty < 0 || $tx >= GT_TX || $ty >= GT_TY) return 0;
    $k = $ty * GT_TX + $tx;
    if (!isset($pam[$k])) {
        $l = GT_K * gt_gestosc(GT_X0 + ($tx + 0.5) * GT_KAFEL, GT_Y0 - ($ty + 0.5) * GT_KAFEL);
        $pam[$k] = (int) floor($l) + (gt_u01(gt_hash32($tx, $ty, -2, 0)) < $l - floor($l) ? 1 : 0);
    }
    return $pam[$k];
}
function gt_kafel(int $tx, int $ty): ?array
{
    static $pam = [];
    if ($tx < 0 || $ty < 0 || $tx >= GT_TX || $ty >= GT_TY) return null;
    $k = $ty * GT_TX + $tx;
    if (isset($pam[$k])) return $pam[$k];
    $n = gt_liczba_w_kaflu($tx, $ty); $x0 = GT_X0 + $tx * GT_KAFEL; $yg = GT_Y0 - $ty * GT_KAFEL;
    $komN = (int) ceil(GT_KAFEL / GT_ODSTEP_PC);
    $d = ['xs' => [], 'ys' => [], 'pr' => [], 'siatka' => []];
    for ($i = 0; $i < $n; $i++) {
        $x = $x0 + gt_u01(gt_hash32($tx, $ty, $i, 1)) * GT_KAFEL; $y = $yg - gt_u01(gt_hash32($tx, $ty, $i, 2)) * GT_KAFEL;
        $d['xs'][$i] = $x; $d['ys'][$i] = $y; $d['pr'][$i] = gt_hash32($tx, $ty, $i, 5);
        $kom = min($komN - 1, (int) floor(($x - $x0) / GT_ODSTEP_PC)) * $komN + min($komN - 1, (int) floor(($yg - $y) / GT_ODSTEP_PC));
        $d['siatka'][$kom][] = $i;
    }
    if (count($pam) > 60) array_shift($pam);
    return $pam[$k] = $d;
}
// Czy kandydat i kafla przetrwał regułę minimalnego odstępu (jak zachowane() w JS, dla jednego kandydata).
function gt_zachowana(int $tx, int $ty, int $i): bool
{
    $d = gt_kafel($tx, $ty);
    if (!$d || $i < 0 || $i >= count($d['xs'])) return false;
    $R = GT_ODSTEP_PC; $d2 = $R * $R; $komN = (int) ceil(GT_KAFEL / GT_ODSTEP_PC);
    $x = $d['xs'][$i]; $y = $d['ys'][$i]; $p = $d['pr'][$i]; $ja = ($ty * GT_TX + $tx) * 10000 + $i;
    for ($a = (int) floor(($x - $R - GT_X0) / GT_KAFEL); $a <= (int) floor(($x + $R - GT_X0) / GT_KAFEL); $a++) {
        for ($b = (int) floor((GT_Y0 - $y - $R) / GT_KAFEL); $b <= (int) floor((GT_Y0 - $y + $R) / GT_KAFEL); $b++) {
            $s = ($a === $tx && $b === $ty) ? $d : gt_kafel($a, $b);
            if (!$s) continue;
            $sx0 = GT_X0 + $a * GT_KAFEL; $syg = GT_Y0 - $b * GT_KAFEL;
            $c0 = max(0, (int) floor(($x - $R - $sx0) / $R)); $c1 = min($komN - 1, (int) floor(($x + $R - $sx0) / $R));
            $r0 = max(0, (int) floor(($syg - $y - $R) / $R)); $r1 = min($komN - 1, (int) floor(($syg - $y + $R) / $R));
            for ($c = $c0; $c <= $c1; $c++) for ($r = $r0; $r <= $r1; $r++) {
                foreach ($s['siatka'][$c * $komN + $r] ?? [] as $j) {
                    $q = $s['pr'][$j]; if ($q < $p) continue;
                    $on = ($b * GT_TX + $a) * 10000 + $j;
                    if ($on === $ja || ($q === $p && $on < $ja)) continue;
                    $dx = $s['xs'][$j] - $x; $dy = $s['ys'][$j] - $y;
                    if ($dx * $dx + $dy * $dy < $d2) return false;
                }
            }
        }
    }
    return true;
}
function gt_klasa(int $h): array
{
    $u = gt_u01($h); $s = 0.0;
    foreach (GT_KLASY as $k) { $s = min(1, $s + $k[1]); if ($u < $s) return $k; }
    return GT_KLASY[count(GT_KLASY) - 1];
}
function gt_typ(string $klasa, int $pod): string
{
    return $klasa === 'RG' ? "K{$pod} III" : ($klasa === 'WD' ? "DA{$pod}" : "{$klasa}{$pod} V");
}
function gt_gwiazda(int $tx, int $ty, int $i): array
{
    $x = GT_X0 + $tx * GT_KAFEL + gt_u01(gt_hash32($tx, $ty, $i, 1)) * GT_KAFEL;
    $y = GT_Y0 - $ty * GT_KAFEL - gt_u01(gt_hash32($tx, $ty, $i, 2)) * GT_KAFEL;
    [$klasa, , $promien] = gt_klasa(gt_hash32($tx, $ty, $i, 3));
    $g = ['tx' => $tx, 'ty' => $ty, 'i' => $i, 'x' => $x, 'y' => $y, 'klasa' => $klasa, 'typ' => gt_typ($klasa, gt_hash32($tx, $ty, $i, 4) % 10),
        'promien_km' => $promien, 'towarzysz' => null];
    if (gt_u01(gt_hash32($tx, $ty, $i, 6)) < GT_UDZIAL_PODWOJNYCH) {
        $kt = gt_klasa(gt_hash32($tx, $ty, $i, 7));
        if (GT_RANGA[$kt[0]] < GT_RANGA[$klasa]) $kt = [$klasa];
        $g['towarzysz'] = gt_typ($kt[0], gt_hash32($tx, $ty, $i, 8) % 10);
    }
    $g['oznaczenie'] = gt_oznaczenie($g);
    $g['planety'] = gt_dzikie_planety($g);
    return $g;
}
function gt_oznaczenie(array $s): string
{
    $kafW = GT_KOL_PC / GT_KAFEL; $kafH = GT_WIER_PC / GT_KAFEL;
    $kol = chr(65 + intdiv($s['tx'], $kafW)); $wiersz = intdiv($s['ty'], $kafH) + 1;
    $kafel = ($s['ty'] % $kafH) * $kafW + ($s['tx'] % $kafW) + 1;
    return sprintf('ISK %s%d-%02d·%04d', $kol, $wiersz, $kafel, $s['i']) . ($s['towarzysz'] ? ' AB' : '');
}
// Dzikie (bezludne, nadające się do lądowania) planety gwiazdy: tylko przy F, G, K, M; ok. 35% gwiazd ma 1–2.
// Ziarno planety nr n: gt_hash32(tx, ty, i, 100 + n) — to samo ziarno dostaje prototyp narzedzia/planety/prototyp/#z….
function gt_dzikie_planety(array $g): int
{
    if (!in_array($g['klasa'], ['F', 'G', 'K', 'M'], true)) return 0;
    $h = gt_hash32($g['tx'], $g['ty'], $g['i'], 20);
    return $h % 100 < 35 ? 1 + ($h >> 8) % 2 : 0;
}
function gt_ziarno_planety(array $g, int $nr): int { return gt_hash32($g['tx'], $g['ty'], $g['i'], 100 + $nr); }

// Gwiazdy tła w promieniu R parseków od punktu, od najbliższej.
function gt_przy(float $x, float $y, float $R): array
{
    $wynik = [];
    for ($tx = (int) floor(($x - $R - GT_X0) / GT_KAFEL); $tx <= (int) floor(($x + $R - GT_X0) / GT_KAFEL); $tx++) {
        for ($ty = (int) floor((GT_Y0 - $y - $R) / GT_KAFEL); $ty <= (int) floor((GT_Y0 - $y + $R) / GT_KAFEL); $ty++) {
            $d = gt_kafel($tx, $ty); if (!$d) continue;
            foreach ($d['xs'] as $i => $sx) {
                $odl = hypot($sx - $x, $d['ys'][$i] - $y);
                if ($odl <= $R && gt_zachowana($tx, $ty, $i)) $wynik[] = ['odl' => $odl] + gt_gwiazda($tx, $ty, $i);
            }
        }
    }
    usort($wynik, fn($a, $b) => $a['odl'] <=> $b['odl']);
    return $wynik;
}
