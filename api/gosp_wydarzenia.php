<?php
// ECONOMY 2.0 — WYDARZENIA GOSPODARCZE: ile dana chwila mnoży popyt, podaż, ceny, wydobycie, produkcję i energię planety.
// Projekt: docs/economy2/04_finanse_polityka.md (rozdz. 12), różnice w kodzie: 05_architektura_wdrozenie.md, 36.3.
//
// Źródła:
//   • wydarzenia MG (api/wydarzenia.php) ze skutkiem „gospodarka”: ten sam dokument, te same daty i narastanie co ceny CDEX,
//   • wydarzenia losowe: czysta funkcja planety i tygodnia świata, bez zapisu. MG odwołuje je wyłączonym wydarzeniem o tym
//     samym identyfikatorze. Działają dopiero po SQL 091 (rynek planetarny); wyłącznik: gosp_oplaty_slownik.wyd_losowe = 0.
//
// Mnożniki są stałe przez dobę świata, więc rozliczenie liczy je raz na odcinek.

declare(strict_types=1);

// Rodzaje losowych wydarzeń: nazwa, skutki (zmiana jako ułamek) i najkrótszy oraz najdłuższy czas trwania w dobach.
const GOSP_WYD_LOSOWE = [
    ['nazwa' => 'Strajk w zakładach', 'skutki' => ['wydobycie' => -0.5, 'produkcja' => -0.5, 'podaz' => -0.2], 'dni' => [2, 5]],
    ['nazwa' => 'Awaria sieci energetycznej', 'skutki' => ['energia_moc' => -0.4], 'dni' => [2, 4]],
    ['nazwa' => 'Ożywienie na rynku', 'skutki' => ['popyt' => 0.3, 'chlonnosc' => 0.3], 'dni' => [4, 7]],
    ['nazwa' => 'Katastrofa przemysłowa', 'skutki' => ['wydobycie' => -0.3, 'produkcja' => -0.6, 'podaz' => -0.3], 'dni' => [3, 6]],
    ['nazwa' => 'Przerwane dostawy paliwa', 'skutki' => ['energia_paliwo' => -0.5], 'dni' => [4, 7]],
];
const GOSP_WYD_TYDZIEN_S = 604800;

// Szansa na wydarzenie w tygodniu, od bezpieczeństwa planety (1 bezprawie … 5 Jądro), w promilach.
const GOSP_WYD_SZANSA = [1 => 60, 2 => 45, 3 => 30, 4 => 20, 5 => 10];

function gosp_wyd_losowe_wlaczone(): bool
{
    static $w = null;
    if ($w === null) {
        gosp_wymagaj('gosp_rdzen');
        $w = tabela_sql_dostepna('gosp_transakcje_rynku') && gosp_oplata('wyd_losowe', 1) > 0;
    }
    return $w;
}

// Losowe wydarzenie planety z tygodnia $tydzien albo null. Ten sam tydzień daje zawsze to samo.
function gosp_wyd_losowe_tygodnia(string $planeta, int $tydzien): ?array
{
    $klucz = 'wyd:' . mb_strtolower($planeta) . ':' . $tydzien;
    if (ttd_los($klucz, 'czy', 1000) >= GOSP_WYD_SZANSA[rynek_bezpieczenstwo($planeta)]) return null;
    $r = GOSP_WYD_LOSOWE[ttd_los($klucz, 'co', count(GOSP_WYD_LOSOWE))];
    $od = $tydzien * GOSP_WYD_TYDZIEN_S + ttd_los($klucz, 'dzien', 7) * 86400;
    $do = $od + ($r['dni'][0] + ttd_los($klucz, 'dni', $r['dni'][1] - $r['dni'][0] + 1)) * 86400;
    return ['id' => sprintf('los-%08x-%d', crc32(mb_strtolower($planeta)), $tydzien), 'nazwa' => $r['nazwa'], 'planeta' => $planeta,
        'od_s' => $od, 'do_s' => $do, 'skutki' => $r['skutki']];
}

// Losowe wydarzenia, które trwają na planecie w chwili $t (bez odwołanych przez MG).
function gosp_wyd_losowe_trwaja(string $planeta, int $t): array
{
    if (!gosp_wyd_losowe_wlaczone()) return [];
    static $odwolane = null;
    $odwolane ??= array_flip(array_filter(array_column(wydarzenia_lista(), 'id'), fn($id) => str_starts_with((string) $id, 'los-')));
    gosp_wymagaj('rynek');
    $w = [];
    $tydzien = intdiv($t, GOSP_WYD_TYDZIEN_S);
    // Najdłuższe trwa 7 dób i zaczyna się najpóźniej w siódmej dobie tygodnia, więc wystarczą dwa poprzednie tygodnie.
    for ($i = $tydzien - 2; $i <= $tydzien; $i++) {
        $x = gosp_wyd_losowe_tygodnia($planeta, $i);
        if ($x && $t >= $x['od_s'] && $t < $x['do_s'] && !isset($odwolane[$x['id']])) $w[] = $x;
    }
    return $w;
}

// Skutki „gospodarka” wydarzeń MG trwających w dniu $dzien: [[planeta, co, kategoria, towar, mnoznik, nazwa], …].
function gosp_wyd_mg(string $dzien): array
{
    static $pamiec = [];
    if (isset($pamiec[$dzien])) return $pamiec[$dzien];
    if (count($pamiec) > 400) $pamiec = [];
    $w = [];
    foreach (wydarzenia_lista() as $e) {
        if (!wydarzenie_trwa($e, $dzien)) continue;
        $dni = (int) floor((strtotime($dzien) - strtotime($e['od'])) / 86400) + 1;
        foreach ($e['skutki'] ?? [] as $s) {
            if (($s['rodzaj_skutku'] ?? '') !== 'gospodarka') continue;
            $narastanie = max(0, (int) ($s['narastanie'] ?? 0));
            $udzial = $narastanie > 0 ? min(1.0, $dni / $narastanie) : 1.0;
            $w[] = ['planeta' => wydarzenia_norm((string) ($s['planeta'] ?? '')), 'co' => (string) ($s['rodzaj'] ?? ''), 'kategoria' => (string) ($s['kategoria'] ?? ''),
                'towar' => (string) ($s['cel'] ?? ''), 'mnoznik' => max(0.05, 1 + (float) ($s['zmiana'] ?? 0) / 100 * $udzial), 'nazwa' => (string) $e['nazwa']];
        }
    }
    return $pamiec[$dzien] = $w;
}

// Wszystkie mnożniki planety w chwili $t: co => mnożnik. $towar i $kategoria zawężają skutki wydarzeń MG do towaru.
function gosp_wyd_mnozniki(string $planeta, int $t, string $towar = '', string $kategoria = ''): array
{
    static $losowe = [];
    $w = [];
    $p = wydarzenia_norm($planeta);
    foreach (gosp_wyd_mg(date('Y-m-d', $t)) as $s) {
        if ($s['planeta'] !== '' && $s['planeta'] !== $p) continue;
        if ($s['kategoria'] !== '' && $s['kategoria'] !== $kategoria) continue;
        if ($s['towar'] !== '' && $s['towar'] !== $towar) continue;
        $w[$s['co']] = ($w[$s['co']] ?? 1.0) * $s['mnoznik'];
    }
    $k = $p . '|' . intdiv($t, 86400);
    if (!isset($losowe[$k])) {
        if (count($losowe) > 20000) $losowe = [];
        $losowe[$k] = [];
        foreach (gosp_wyd_losowe_trwaja($planeta, intdiv($t, 86400) * 86400) as $x) {
            foreach ($x['skutki'] as $co => $z) $losowe[$k][$co] = ($losowe[$k][$co] ?? 1.0) * (1 + $z);
        }
    }
    foreach ($losowe[$k] as $co => $m) $w[$co] = ($w[$co] ?? 1.0) * $m;
    foreach ($w as &$m) $m = max(0.05, min(5.0, $m));
    unset($m);
    return $w;
}

// Co dzieje się na planecie (karta planety, obiekt): [['nazwa' => …, 'skutki' => ['produkcja' => 0.5, …]], …].
function gosp_wyd_opis(string $planeta, int $t): array
{
    $w = [];
    $p = wydarzenia_norm($planeta);
    foreach (gosp_wyd_mg(date('Y-m-d', $t)) as $s) {
        if ($s['planeta'] !== '' && $s['planeta'] !== $p) continue;
        $w[$s['nazwa']]['nazwa'] = $s['nazwa'];
        $w[$s['nazwa']]['skutki'][] = ['co' => $s['co'], 'mnoznik' => round($s['mnoznik'], 3), 'kategoria' => $s['kategoria'], 'towar' => $s['towar']];
    }
    foreach (gosp_wyd_losowe_trwaja($planeta, intdiv($t, 86400) * 86400) as $x) {
        $w[$x['id']] = ['nazwa' => $x['nazwa'], 'do_s' => $x['do_s'],
            'skutki' => array_map(fn($co, $z) => ['co' => $co, 'mnoznik' => round(1 + $z, 3), 'kategoria' => '', 'towar' => ''], array_keys($x['skutki']), $x['skutki'])];
    }
    return array_values($w);
}

// Dla panelu MG: losowe wydarzenia trwające teraz na wszystkich planetach z rynkiem.
function gosp_wyd_losowe_lista(int $t): array
{
    if (!gosp_wyd_losowe_wlaczone()) return [];
    $w = [];
    gosp_wymagaj('rynek');
    rynek_wczytaj_mape();
    foreach (polaczenie_bazy()->query('SELECT DISTINCT planeta FROM gosp_rynek ORDER BY planeta')->fetchAll(PDO::FETCH_COLUMN) as $p) {
        foreach (gosp_wyd_losowe_trwaja((string) $p, intdiv($t, 86400) * 86400) as $x) $w[] = $x;
    }
    return $w;
}
