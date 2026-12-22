<?php
declare(strict_types=1);

// OPEN TTD: uszkodzenia statku w starciu z piratami i polisy (migracja 187, SQL 112).
//
// Abordaż uszkadza statek: naprawa kosztuje ułamek ceny katalogowej klasy (TTD_USZKODZENIA) i płaci się ją przy rozliczeniu kursu.
// Statek kapitana-armatora naprawia jego właściciel. Trasa może mieć dwie polisy: na ładunek i na statek
// (ttd_trasy.polisa_ladunek_od_s, polisa_statek_od_s):
//
//   składka za kurs = ryzyko napadu na tej nodze (ttd_piraci_ryzyko, tańsza z kontrwywiadem) × przeciętna strata przy stałym
//                     rozkazie trasy × wartość × TTD_POLISA_MARZA × szkodowość firmy × niebezpieczny port
//   szkodowość      — 0,8 bez szkód z ostatnich 60 dni świata, +0,25 za każdą wypłatę, najwyżej 3
//   port            — 1 + 0,1 za każdy napad przy tej planecie z ostatnich 30 dni, najwyżej 2
//
// Odszkodowanie to 90% straty: ładunek po cenie zakupu (fracht: utracona opłata), naprawa statku po rachunku. Polisa obejmuje
// kursy załadowane po jej wykupieniu. Przesyłek poza manifestem (api/ttd_przemyt.php) nikt nie ubezpiecza.
//
//   ttd_trasa_polisa  POST {id, ladunek, statek}: 1 albo 0

const TTD_POLISA_MARZA = 1.3;
const TTD_POLISA_MIN = 10;          // najniższa składka za kurs (kr)
const TTD_POLISA_UDZIAL = 0.9;
const TTD_POLISA_SZKODY_DNI = 60;
const TTD_POLISA_PORT_DNI = 30;
const TTD_UBEZPIECZYCIEL = 'Ubezpieczenia Światów Jądra';
// wynik napadu => [najmniejsze, największe uszkodzenie w % ceny klasy]
const TTD_USZKODZENIA = ['abordaz' => [1.0, 2.0], 'abordaz_odparty' => [0.5, 1.0]];
// Przeciętna strata przy napadzie według stałego rozkazu: [ładunek, statek] jako ułamek wartości.
const TTD_POLISA_STRATA = ['' => [0.12, 0.002], 'targ' => [0.16, 0.005], 'odmowa' => [0.2, 0.007]];

function ttd_polisy_dostepne(): bool
{
    static $jest = null;
    if ($jest === null) {
        try {
            polaczenie_bazy()->query('SELECT polisa_ladunek_od_s, polisa_statek_od_s FROM ttd_trasy LIMIT 0');
            polaczenie_bazy()->query('SELECT naprawa_kr, odszkodowanie_kr FROM ttd_napady LIMIT 0');
            $jest = ttd_piraci_dostepni();
        } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

function ttd_polisa_szkodowosc(string $fid, int $t): float
{
    static $pamiec = [];
    if (!isset($pamiec[$fid])) {
        $q = polaczenie_bazy()->prepare('SELECT przybycie_s FROM ttd_napady WHERE firma_id = ? AND odszkodowanie_kr > 0 AND przybycie_s > ?');
        $q->execute([$fid, $t - 400 * 86400]);
        $pamiec[$fid] = array_map('intval', $q->fetchAll(PDO::FETCH_COLUMN));
    }
    return min(3.0, 0.8 + 0.25 * count(array_filter($pamiec[$fid], fn($x) => $x <= $t && $x > $t - TTD_POLISA_SZKODY_DNI * 86400)));
}

function ttd_polisa_port(string $planeta, int $t): float
{
    static $pamiec = null;
    if ($pamiec === null) {
        $pamiec = [];
        $q = polaczenie_bazy()->prepare('SELECT planeta, przybycie_s FROM ttd_napady WHERE rozliczono = 1 AND przybycie_s > ?');
        $q->execute([$t - 400 * 86400]);
        foreach ($q->fetchAll(PDO::FETCH_NUM) as [$p, $s]) $pamiec[$p][] = (int) $s;
    }
    return min(2.0, 1 + 0.1 * count(array_filter($pamiec[$planeta] ?? [], fn($x) => $x <= $t && $x > $t - TTD_POLISA_PORT_DNI * 86400)));
}

function ttd_polisa_wartosc_statku(?array $statek): int
{
    return (int) (ttd_klasy()[(string) ($statek['klasa'] ?? '')]['cena_kr'] ?? 0);
}

// Składki za nogę $n: [ładunek, statek]. $wartosc — ładunku w kr.
function ttd_polisa_skladki(array $n, ?array $statek, int $kursow, array $kap, float $wartosc, int $t): array
{
    $p = ttd_piraci_ryzyko($n, $statek, !empty($n['kontrwywiad']), $kursow, $kap) * TTD_POLISA_MARZA
        * ttd_polisa_szkodowosc((string) $n['firma_id'], $t) * ttd_polisa_port((string) $n['b_nazwa'], $t);
    [$l, $s] = TTD_POLISA_STRATA[(string) ($n['rozkaz_piraci'] ?? '')] ?? TTD_POLISA_STRATA[''];
    return [max(TTD_POLISA_MIN, (int) round($p * $l * $wartosc)), max(TTD_POLISA_MIN, (int) round($p * $s * ttd_polisa_wartosc_statku($statek)))];
}

// Koszt naprawy po napadzie (kr).
function ttd_uszkodzenia(?array $napad, ?array $statek): int
{
    if (!$napad || !isset(TTD_USZKODZENIA[$napad['wynik'] ?? '']) || ttd_najety((string) $napad['statek_id'])) return 0;
    [$od, $do] = TTD_USZKODZENIA[$napad['wynik']];
    $pct = $od + ($do - $od) * ttd_los("piraci|napad:{$napad['trasa_id']}|{$napad['przybycie_s']}", 'uszkodzenia', 101) / 100;
    return (int) (100 * round(ttd_polisa_wartosc_statku($statek) * $pct / 100 / 100));
}

// Naprawa, składki i odszkodowanie za rozliczany kurs. $od — początek załadunku, $wartosc — całego ładunku, $strata — zabranej części (kr).
// Zwraca ['skladka', 'naprawa', 'odszkodowanie', 'uwaga'].
function ttd_polisa_kurs(array $t, array $n, ?array $statek, ?array $napad, int $kursow, int $od, int $tk, float $wartosc, float $strata): array
{
    $w = ['skladka' => 0, 'naprawa' => $wartosc > 0 ? ttd_uszkodzenia($napad, $statek) : 0, 'odszkodowanie' => 0, 'uwaga' => null];
    $naLadunek = isset($t['polisa_ladunek_od_s']) && $od >= (int) $t['polisa_ladunek_od_s'];
    $naStatek = isset($t['polisa_statek_od_s']) && $od >= (int) $t['polisa_statek_od_s'];
    if (($naLadunek || $naStatek) && $wartosc > 0) {
        [$l, $s] = ttd_polisa_skladki($n, $statek, $kursow, ttd_piraci_kapitan((string) $t['firma_id'], (string) $t['statek_id'], $tk), $wartosc, $tk);
        $w['skladka'] = ($naLadunek ? $l : 0) + ($naStatek ? $s : 0);
        $w['odszkodowanie'] = (int) round(TTD_POLISA_UDZIAL * (($naLadunek ? $strata : 0) + ($naStatek ? $w['naprawa'] : 0)));
    }
    $kr = fn(int $x) => number_format($x, 0, ',', ' ') . ' kr';
    if ($w['naprawa'] || $w['odszkodowanie']) {
        polaczenie_bazy()->prepare('UPDATE ttd_napady SET naprawa_kr = ?, odszkodowanie_kr = ? WHERE id = ?')->execute([$w['naprawa'], $w['odszkodowanie'], (int) $napad['id']]);
        $czesci = array_filter([$w['naprawa'] ? 'Naprawa statku: ' . $kr($w['naprawa']) : null, $w['odszkodowanie'] ? 'Odszkodowanie z polisy: ' . $kr($w['odszkodowanie']) : null]);
        $w['uwaga'] = implode('. ', $czesci);
        ttd_powiadom_firme((string) $t['firma_id'], 'ttd', 'Szkoda: ' . ttd_nazwa_statku((string) $t['firma_id'], (string) $t['statek_id']), $w['uwaga'] . '.');
    }
    return $w;
}

// Polisy trasy dla okna statku. Wartość ładunku po cenie bazowej, jak przy ryzyku napadu.
function ttd_polisa_ocena(array $r, ?array $statek, array $kap): ?array
{
    if (!ttd_polisy_dostepne()) return null;
    $t = czas_teraz();
    $suma = [0, 0];
    foreach (ttd_powrot($r) ? [0, 1] : [0] as $noga) {
        $n = ttd_noga($r, $noga);
        $wart = (float) $n['ilosc_t'] * ($n['tryb'] === 'fracht' ? (float) $n['oplata_kr_t'] : ttd_piraci_cena((string) $n['towar']));
        foreach (ttd_polisa_skladki($n, $statek, (int) ($r['kursow'] ?? 0), $kap, $wart, $t) as $i => $x) $suma[$i] += $x;
    }
    return ['ladunek' => isset($r['polisa_ladunek_od_s']), 'statek' => isset($r['polisa_statek_od_s']), 'ladunek_kr' => $suma[0], 'statek_kr' => $suma[1],
        'najem' => (bool) ttd_najety((string) $r['statek_id']), 'szkodowosc' => round(ttd_polisa_szkodowosc((string) $r['firma_id'], $t), 2), 'udzial' => TTD_POLISA_UDZIAL];
}

function obsluz_ttd_polisy(string $akcja, bool $post): void
{
    if ($akcja !== 'ttd_trasa_polisa') return;
    if (!$post) blad('Zła metoda.', 405);
    $u = wymagaj_logowania();
    if (!ttd_polisy_dostepne()) blad('Brak aktualizacji SQL: ubezpieczenia (112).');
    $w = wejscie();
    $firmy = ttd_moje_firmy($u);
    ttd_rozlicz(); // kursy do teraz po dawnej polisie
    $t = ttd_trasa_pelna((int) ($w['id'] ?? 0));
    if (!$t || !isset($firmy[(string) $t['firma_id']])) blad('Nie ma takiej trasy w twoich firmach.', 404);
    if (!empty($w['statek']) && ttd_najety((string) $t['statek_id'])) blad('Statek kapitana ubezpiecza jego właściciel.');
    // Nowa polisa działa od następnego załadunku, żeby nikt nie ubezpieczał statku już stojącego w blokadzie. Dawna trwa bez zmian.
    $od = fn(string $co) => empty($w[$co]) ? null : ($t["polisa_{$co}_od_s"] ?? czas_teraz());
    polaczenie_bazy()->prepare('UPDATE ttd_trasy SET polisa_ladunek_od_s = ?, polisa_statek_od_s = ? WHERE id = ?')->execute([$od('ladunek'), $od('statek'), (int) $t['id']]);
    odpowiedz(['ok' => true, 'trasy' => ttd_trasy_firm($firmy)]);
}
