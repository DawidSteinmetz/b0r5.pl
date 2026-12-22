<?php
declare(strict_types=1);

// OPEN TTD: czarny rynek (migracja 186, SQL 111).
//
// Statek wozi zakazane przesyłki w skrytkach poza manifestem, obok zwykłego ładunku. Przesyłka należy do zleceniodawcy
// z półświatka: firma nic nie kupuje, dostaje zapłatę za dostarczenie. Na każdej nodze trasy może jechać inna przesyłka
// (ttd_trasy.przesylka: A → B, p_przesylka: B → A, tylko z ładunkiem powrotnym).
//
//   zapłata  = tony × stawka × odległość (0,5 + skok w godzinach / 20) × kierunek × zaufanie półświatka (0,8–1,4)
//   kierunek — ttd_przemyt_kierunek: przesyłki „do centrum” płacą najlepiej z dzikiej planety na pilnowaną, „na rubieże” odwrotnie
//   kontrola — ttd_przemyt_ryzyko: najwyżej 60%, zależy od nadzoru na planecie docelowej (albo połowy nadzoru na planecie
//              załadunku, jeśli jest większa), podejrzeń wobec firmy, rodzaju i wielkości przesyłki, kapitana (Oszustwo, Wiedza: Półświatek) i ochrony kontrwywiadowczej (połowa ryzyka)
//
// Kontrolę rozstrzyga stały rozkaz trasy (ttd_trasy.rozkaz_kontrola) i rzut EotE kapitana, jak przy piratach:
//   ''       — liczyć na skrytki: Oszustwo albo Dyscyplina; porażka to konfiskata, grzywna i odszkodowanie dla zleceniodawcy
//   lapowka  — Negocjacje albo Oszustwo; sukces kosztuje łapówkę, porażka to konfiskata i grzywna wyższa o połowę
//   wyrzuc   — kapitan wyrzuca przesyłkę przed kontrolą: bez grzywny, ale zleceniodawca żąda odszkodowania
//
// Reputacja firmy (ttd_polswiatek): podejrzenia Imperium (0–100, spadają z czasem) podnoszą ryzyko kontroli, a od
// TTD_PRZEMYT_PROG_KONTRAKTOW zamykają drogę do kontraktów Imperialnych. Zaufanie półświatka (0–100) podnosi zapłatę
// i zniechęca piratów (ttd_przemyt_oslona). Losowania zależą od trasy i chwili rozładunku, więc ponowione rozliczenie daje to samo.
//
//   ttd_przemyt          GET  {trasa_id}: oferta przesyłek na nogi trasy, ryzyko, szanse kapitana, skrytki, reputacja, ostatnie kontrole
//   ttd_przemyt_ustaw    POST {trasa_id, przesylka?, p_przesylka?, rozkaz?}
//   ttd_skrytki_dobuduj  POST {trasa_id, tony}: dodatkowe skrytki na statku tej trasy

// kierunek: centrum — z planet bez nadzoru na pilnowane, rubieze — odwrotnie, oba — każda różnica nadzoru;
// uwaga: jak bardzo szukają tego celnicy (mnożnik ryzyka); maks_t: większych przesyłek nikt nie zleca
const TTD_PRZESYLKI = [
    'przyprawa' => ['nazwa' => 'Przyprawa z Kessel', 'stawka' => 1100, 'kierunek' => 'centrum', 'uwaga' => 1.0, 'maks_t' => 99],
    'artefakty' => ['nazwa' => 'Artefakty z zakazanych stanowisk', 'stawka' => 1700, 'kierunek' => 'centrum', 'uwaga' => 1.5, 'maks_t' => 2],
    'bron' => ['nazwa' => 'Broń bez rejestracji', 'stawka' => 900, 'kierunek' => 'rubieze', 'uwaga' => 1.3, 'maks_t' => 99],
    'leki' => ['nazwa' => 'Bakta poza przydziałem', 'stawka' => 700, 'kierunek' => 'rubieze', 'uwaga' => 0.6, 'maks_t' => 99],
    'transpondery' => ['nazwa' => 'Podrobione transpondery i dokumenty', 'stawka' => 2000, 'kierunek' => 'oba', 'uwaga' => 0.8, 'maks_t' => 1],
];
const TTD_PRZEMYT_NADZOR = [0 => 1.0, 1 => 0.9, 2 => 0.75, 3 => 0.6, 4 => 0.45, 5 => 0.3, 6 => 0.15, 7 => 0.08, 8 => 0.1, 9 => 0.12]; // region → nadzór Imperium
const TTD_PRZEMYT_RYZYKO = 0.25;
const TTD_PRZEMYT_RYZYKO_MAKS = 0.6;
const TTD_PRZEMYT_GRZYWNA = 3.0;      // × zapłata za przesyłkę
const TTD_PRZEMYT_ODSZKODOWANIE = 1.0; // × zapłata: zaliczka zleceniodawcy
const TTD_PRZEMYT_LAPOWKA = 0.25;
const TTD_PRZEMYT_STYGNIE = 1.5;      // podejrzenia spadają o tyle na dobę świata
const TTD_PRZEMYT_PROG_KONTRAKTOW = 60;
const TTD_SKRYTKI_DOMYSLNE = ['yt1300' => 2, 'ghtroc720' => 2, 'hwk290' => 2, 'wayfarer' => 2, 'yt2400' => 4]; // klasy bez pola skrytki_t
const TTD_SKRYTKI_CENA_T = 15000;     // dobudowa skrytek: kr za tonę miejsca
const TTD_SKRYTKI_MAKS = 15;          // najwyżej tyle ton dobudowy, nie więcej niż 4% ładowni

function ttd_przemyt_dostepny(): bool
{
    static $jest = null;
    if ($jest === null) {
        try {
            polaczenie_bazy()->query('SELECT przesylka, p_przesylka, przesylka_od_s, p_przesylka_od_s, rozkaz_kontrola FROM ttd_trasy LIMIT 0');
            polaczenie_bazy()->query('SELECT zaufanie FROM ttd_polswiatek LIMIT 0');
            polaczenie_bazy()->query('SELECT wynik FROM ttd_kontrole LIMIT 0');
            $jest = ttd_piraci_dostepni();
        } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// ---------- skrytki ----------

function ttd_skrytki_klasy(?array $statek): int
{
    $k = (string) ($statek['klasa'] ?? '');
    return (int) (ttd_klasy()[$k]['skrytki_t'] ?? TTD_SKRYTKI_DOMYSLNE[$k] ?? 0);
}

function ttd_skrytki(?array $statek): int
{
    return ttd_skrytki_klasy($statek) + (int) ($statek['skrytki'] ?? 0);
}

function ttd_skrytki_dobudowa_maks(array $statek): int
{
    return max(0, min(TTD_SKRYTKI_MAKS, (int) floor((float) ($statek['ladownosc'] ?? 0) * 0.04)));
}

// ---------- reputacja ----------

// Stan firmy w chwili $t: podejrzenia po ostygnięciu.
function ttd_polswiatek(string $fid, int $t, bool $blokada = false): array
{
    $q = polaczenie_bazy()->prepare('SELECT * FROM ttd_polswiatek WHERE firma_id = ?' . ($blokada ? ' FOR UPDATE' : ''));
    $q->execute([$fid]);
    $r = $q->fetch(PDO::FETCH_ASSOC) ?: null;
    return ttd_polswiatek_ostygnij(['podejrzenia' => (float) ($r['podejrzenia'] ?? 0), 'zaufanie' => (float) ($r['zaufanie'] ?? 0),
        'dostaw' => (int) ($r['dostaw'] ?? 0), 'wpadek' => (int) ($r['wpadek'] ?? 0), 'zmiana_s' => (int) ($r['zmiana_s'] ?? $t)], $t);
}

function ttd_polswiatek_ostygnij(array $r, int $t): array
{
    if ($t <= $r['zmiana_s']) return $r;
    $r['podejrzenia'] = max(0.0, $r['podejrzenia'] - TTD_PRZEMYT_STYGNIE * ($t - $r['zmiana_s']) / 86400);
    $r['zmiana_s'] = $t;
    return $r;
}

function ttd_polswiatek_zapisz(string $fid, array $r): void
{
    polaczenie_bazy()->prepare('INSERT INTO ttd_polswiatek (firma_id, podejrzenia, zaufanie, dostaw, wpadek, zmiana_s) VALUES (?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE podejrzenia = VALUES(podejrzenia), zaufanie = VALUES(zaufanie), dostaw = VALUES(dostaw), wpadek = VALUES(wpadek), zmiana_s = VALUES(zmiana_s)')
        ->execute([$fid, round($r['podejrzenia'], 2), round($r['zaufanie'], 2), $r['dostaw'], $r['wpadek'], $r['zmiana_s']]);
}

// Piraci zostawiają w spokoju przewoźników, których zna półświatek: mnożnik ryzyka napadu 0,6–1.
function ttd_przemyt_oslona(string $fid): float
{
    static $pamiec = [];
    if ($fid === '' || !ttd_przemyt_dostepny()) return 1.0;
    return $pamiec[$fid] ??= 1 - 0.4 * ttd_polswiatek($fid, czas_teraz())['zaufanie'] / 100;
}

// Odmowa kontraktu Imperialnego dla podejrzanej firmy (null — wolno).
function ttd_przemyt_blokuje_kontrakt(string $fid): ?string
{
    if (!ttd_przemyt_dostepny() || ttd_polswiatek($fid, czas_teraz())['podejrzenia'] < TTD_PRZEMYT_PROG_KONTRAKTOW) return null;
    return 'Imperium podejrzewa firmę o przemyt i nie przyjmie od niej dostaw. Poczekaj, aż podejrzenia opadną.';
}

// ---------- zapłata i ryzyko ----------

// Nadzór Imperium na planecie, 0,03–1: region, a gdzie znane, poparcie Imperium i syndykatu.
function ttd_przemyt_nadzor(string $planeta): float
{
    $pl = ttd_piraci_planeta($planeta);
    $n = TTD_PRZEMYT_NADZOR[$pl['region']] ?? 0.3;
    if ($pl['imperium'] !== null) $n = 0.5 * $n + 0.5 * $pl['imperium'] / 100;
    if ($pl['syndykat'] !== null) $n -= 0.3 * $pl['syndykat'] / 100;
    return max(0.03, min(1.0, $n));
}

function ttd_przemyt_kierunek(string $kod, float $a, float $b): float
{
    $r = match (TTD_PRZESYLKI[$kod]['kierunek']) { 'centrum' => $b - $a, 'rubieze' => $a - $b, default => 0.7 * abs($a - $b) };
    return 0.35 + 1.3 * max(0.0, $r);
}

// Ile ton przesyłki zabierze statek.
function ttd_przemyt_tony(string $kod, ?array $statek): int
{
    return min(ttd_skrytki($statek), TTD_PRZESYLKI[$kod]['maks_t']);
}

function ttd_przemyt_zaplata(string $kod, array $n, int $tony, float $zaufanie): int
{
    $skok = min(40, 3 + ttd_odl(['x' => $n['ax'], 'y' => $n['ay']], ['x' => $n['bx'], 'y' => $n['by_']]) / 150);
    $kr = $tony * TTD_PRZESYLKI[$kod]['stawka'] * (0.5 + $skok / 20)
        * ttd_przemyt_kierunek($kod, ttd_przemyt_nadzor((string) $n['a_nazwa']), ttd_przemyt_nadzor((string) $n['b_nazwa'])) * (0.8 + 0.6 * $zaufanie / 100);
    return (int) (10 * round($kr / 10));
}

function ttd_przemyt_ryzyko(string $kod, array $n, int $tony, float $podejrzenia, array $kap): float
{
    $wiedza = max((int) ($kap['umiejetnosci']['oszustwo'] ?? 0), (int) ($kap['umiejetnosci']['w_polswiatek'] ?? 0));
    $nadzor = max(ttd_przemyt_nadzor((string) $n['b_nazwa']), 0.5 * ttd_przemyt_nadzor((string) $n['a_nazwa']));
    return min(TTD_PRZEMYT_RYZYKO_MAKS, TTD_PRZEMYT_RYZYKO * TTD_PRZESYLKI[$kod]['uwaga'] * $nadzor * (0.6 + 1.6 * $podejrzenia / 100)
        * (0.8 + 0.4 * min(1.0, $tony / 10)) * (1 - 0.05 * min(5, $wiedza)) * (!empty($n['kontrwywiad']) ? 0.5 : 1));
}

// Pule kapitana na oba rozkazy. Skrytki z fabryki są lepiej ukryte niż dobudowane.
function ttd_przemyt_testy(array $kap, ?array $statek, float $nadzor, float $podejrzenia): array
{
    $skrytki = ['t' => 2, 'y' => $nadzor >= 0.7 ? 1 : 0] + ttd_piraci_pula($kap, ['oszustwo', 'dyscyplina']);
    $skrytki['w'] = ttd_skrytki($statek) <= ttd_skrytki_klasy($statek) ? 2 : 1;
    $lapowka = ['t' => $nadzor >= 0.5 ? 2 : 1, 'y' => $podejrzenia >= 50 ? 1 : 0] + ttd_piraci_pula($kap, ['negocjacje', 'oszustwo']);
    return ['skrytki' => $skrytki, 'lapowka' => $lapowka];
}

// ---------- rozliczenie kursu ----------

// Przesyłka na nodze zakończonej w $tk, załadowanej od $od. $stany: reputacja firm w tym rozliczeniu (zapisuje ttd_przemyt_zapisz_stany).
// Zwraca ['przychod', 'koszt', 'uwaga'] albo null, gdy skrytki jechały puste.
function ttd_przemyt_kurs(array &$stany, array $t, int $noga, array $n, ?array $statek, int $od, int $tk): ?array
{
    $kod = (string) ($t[$noga ? 'p_przesylka' : 'przesylka'] ?? '');
    if (!isset(TTD_PRZESYLKI[$kod]) || $od < (int) ($t[$noga ? 'p_przesylka_od_s' : 'przesylka_od_s'] ?? 0)) return null;
    $tony = ttd_przemyt_tony($kod, $statek);
    if ($tony <= 0) return null;
    $fid = (string) $t['firma_id'];
    $r = ttd_polswiatek_ostygnij($stany[$fid] ?? ttd_polswiatek($fid, $tk, true), $tk);
    $kap = ttd_piraci_kapitan($fid, (string) $t['statek_id'], $tk);
    $zaplata = ttd_przemyt_zaplata($kod, $n, $tony, $r['zaufanie']);
    $klucz = "kontrola|trasa:{$t['id']}|{$tk}";
    $kontrola = ttd_los($klucz, 'jest', 100000) < (int) round(100000 * ttd_przemyt_ryzyko($kod, $n, $tony, $r['podejrzenia'], $kap));
    $co = mb_strtolower(mb_substr(TTD_PRZESYLKI[$kod]['nazwa'], 0, 1)) . mb_substr(TTD_PRZESYLKI[$kod]['nazwa'], 1) . " ({$tony} t)";
    if (!$kontrola) {
        $r['zaufanie'] = min(100.0, $r['zaufanie'] + 1);
        $r['dostaw']++;
        $stany[$fid] = $r;
        return ['przychod' => $zaplata, 'koszt' => 0, 'uwaga' => "Skrytki: {$co}"];
    }
    $rozkaz = (string) ($t['rozkaz_kontrola'] ?? '');
    $testy = ttd_przemyt_testy($kap, $statek, ttd_przemyt_nadzor((string) $n['b_nazwa']), $r['podejrzenia']);
    $kr = fn(int $x) => number_format($x, 0, ',', ' ') . ' kr';
    $lapowka = $grzywna = $odszkodowanie = 0;
    $gdzie = "Kontrola celna na {$n['b_nazwa']}. ";
    if ($rozkaz === 'wyrzuc') {
        $wynik = 'wyrzucono';
        $odszkodowanie = (int) round($zaplata * TTD_PRZEMYT_ODSZKODOWANIE);
        $opis = $gdzie . "Kapitan wyrzucił przesyłkę przed kontrolą: {$co}. Zleceniodawca żąda odszkodowania: {$kr($odszkodowanie)}.";
        $r['podejrzenia'] += 2;
        $r['zaufanie'] = max(0.0, $r['zaufanie'] - 3);
    } elseif (ttd_piraci_rzut($testy[$rozkaz === 'lapowka' ? 'lapowka' : 'skrytki'], crc32($klucz) + 1)['s'] > 0) {
        $wynik = $rozkaz === 'lapowka' ? 'lapowka' : 'czysto';
        if ($rozkaz === 'lapowka') $lapowka = max(200, (int) round($zaplata * TTD_PRZEMYT_LAPOWKA));
        $opis = $gdzie . ($lapowka ? "Inspektor wziął {$kr($lapowka)} i nie zajrzał do skrytek." : 'Inspektorzy nie znaleźli skrytek.');
        $r['podejrzenia'] += 2;
        $r['zaufanie'] = min(100.0, $r['zaufanie'] + 2);
        $r['dostaw']++;
    } else {
        $wynik = 'konfiskata';
        $grzywna = (int) round($zaplata * TTD_PRZEMYT_GRZYWNA * ($rozkaz === 'lapowka' ? 1.5 : 1));
        $odszkodowanie = (int) round($zaplata * TTD_PRZEMYT_ODSZKODOWANIE);
        $opis = $gdzie . ($rozkaz === 'lapowka' ? 'Inspektor odmówił łapówki. ' : 'Inspektorzy znaleźli skrytki. ')
            . "Konfiskata: {$co}. Grzywna: {$kr($grzywna)}. Odszkodowanie dla zleceniodawcy: {$kr($odszkodowanie)}.";
        $r['podejrzenia'] += $rozkaz === 'lapowka' ? 23 : 15;
        $r['zaufanie'] = max(0.0, $r['zaufanie'] - 5);
        $r['wpadek']++;
    }
    $r['podejrzenia'] = min(100.0, $r['podejrzenia']);
    $stany[$fid] = $r;
    $dostarczono = in_array($wynik, ['czysto', 'lapowka'], true);
    $q = polaczenie_bazy()->prepare('INSERT IGNORE INTO ttd_kontrole (trasa_id, firma_id, statek_id, czas_s, planeta, przesylka, ilosc_t, wynik, lapowka_kr, grzywna_kr, odszkodowanie_kr, opis)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
    $q->execute([(int) $t['id'], $fid, (string) $t['statek_id'], $tk, mb_substr((string) $n['b_nazwa'], 0, 160), $kod, $tony, $wynik, $lapowka, $grzywna, $odszkodowanie, mb_substr($opis, 0, 400)]);
    ttd_powiadom_firme($fid, $dostarczono ? 'ttd' : 'alarm', 'Kontrola: ' . ttd_nazwa_statku($fid, (string) $t['statek_id']), $opis);
    return ['przychod' => $dostarczono ? $zaplata : 0, 'koszt' => $lapowka + $grzywna + $odszkodowanie,
        'uwaga' => ['czysto' => 'Kontrola nic nie znalazła', 'lapowka' => 'Kontrola: łapówka ' . $kr($lapowka), 'wyrzucono' => 'Kontrola: przesyłka wyrzucona'][$wynik] ?? 'Kontrola: konfiskata, grzywna ' . $kr($grzywna)];
}

function ttd_przemyt_zapisz_stany(array $stany): void
{
    foreach ($stany as $fid => $r) ttd_polswiatek_zapisz((string) $fid, $r);
}

// ---------- okno statku ----------

function ttd_przemyt_oferta(array $t, array $firma): array
{
    $teraz = czas_teraz();
    $fid = (string) $t['firma_id'];
    $statek = ttd_statek_firmy($firma, (string) $t['statek_id']) ?? [];
    $r = ttd_polswiatek($fid, $teraz);
    $tony = ttd_skrytki($statek);
    $kap = ttd_piraci_kapitan($fid, (string) $t['statek_id'], $teraz);
    $nogi = [];
    $testy = null;
    foreach (ttd_powrot($t) ? [0, 1] : [0] as $noga) {
        $n = ttd_noga($t, $noga);
        $nadzor = ttd_przemyt_nadzor((string) $n['b_nazwa']);
        $lista = [];
        foreach (TTD_PRZESYLKI as $kod => $x) {
            $ile = ttd_przemyt_tony($kod, $statek);
            $lista[] = ['kod' => $kod, 'nazwa' => $x['nazwa'], 'ilosc_t' => $ile, 'zaplata' => ttd_przemyt_zaplata($kod, $n, $ile, $r['zaufanie']),
                'ryzyko' => round(ttd_przemyt_ryzyko($kod, $n, max(1, $ile), $r['podejrzenia'], $kap), 3)];
        }
        usort($lista, fn($a, $b) => $b['zaplata'] <=> $a['zaplata']);
        $nogi[] = ['noga' => $noga, 'z' => $n['a_nazwa'], 'na' => $n['b_nazwa'], 'nadzor' => round($nadzor, 2), 'wybrana' => (string) ($t[$noga ? 'p_przesylka' : 'przesylka'] ?? ''), 'przesylki' => $lista];
        if ($testy === null || $nadzor > $testy[0]) $testy = [$nadzor, ttd_przemyt_testy($kap, $statek, $nadzor, $r['podejrzenia'])];
    }
    $q = polaczenie_bazy()->prepare('SELECT czas_s, opis, wynik FROM ttd_kontrole WHERE trasa_id = ? ORDER BY czas_s DESC LIMIT 5');
    $q->execute([(int) $t['id']]);
    $dobudowano = (int) ($statek['skrytki'] ?? 0);
    return ['gotowe' => true, 'trasa_id' => (int) $t['id'], 'firma_id' => $fid, 'statek_id' => (string) $t['statek_id'], 'nogi' => $nogi, 'rozkaz' => (string) ($t['rozkaz_kontrola'] ?? ''),
        'skrytki_t' => $tony, 'dobudowa_maks_t' => max(0, ttd_skrytki_dobudowa_maks($statek) - $dobudowano), 'cena_t' => TTD_SKRYTKI_CENA_T, 'najem' => (bool) ttd_najety((string) $t['statek_id']),
        'podejrzenia' => (int) round($r['podejrzenia']), 'zaufanie' => (int) round($r['zaufanie']), 'dostaw' => $r['dostaw'], 'wpadek' => $r['wpadek'], 'prog_kontraktow' => TTD_PRZEMYT_PROG_KONTRAKTOW,
        'szanse' => array_map(fn($p) => ['opis' => ttd_piraci_pula_opis($p), 'szansa' => round(ttd_piraci_szansa($p), 2)], $testy[1]),
        'kontrole' => array_map(fn($x) => ['czas_s' => (int) $x['czas_s'], 'opis' => $x['opis'], 'zla' => in_array($x['wynik'], ['konfiskata', 'wyrzucono'], true)], $q->fetchAll(PDO::FETCH_ASSOC))];
}

function obsluz_ttd_przemyt(string $akcja, bool $post): void
{
    if (!in_array($akcja, ['ttd_przemyt', 'ttd_przemyt_ustaw', 'ttd_skrytki_dobuduj'], true)) return;
    $u = wymagaj_logowania();
    if ($akcja === 'ttd_przemyt' && !ttd_przemyt_dostepny()) odpowiedz(['gotowe' => false]);
    if ($akcja !== 'ttd_przemyt' && !$post) blad('Zła metoda.', 405);
    if (!ttd_przemyt_dostepny()) blad('Brak aktualizacji SQL: czarny rynek (111).');
    $firmy = ttd_moje_firmy($u);
    $w = $post ? wejscie() : $_GET;
    if ($post) ttd_rozlicz(); else ttd_rozlicz_odczyt(); // kursy do teraz po dawnym ustawieniu
    $t = ttd_trasa_pelna((int) ($w['trasa_id'] ?? 0));
    if (!$t || !isset($firmy[(string) $t['firma_id']])) blad('Nie ma takiej trasy w twoich firmach.', 404);
    $fid = (string) $t['firma_id'];
    $sid = (string) $t['statek_id'];
    $db = polaczenie_bazy();
    if ($akcja === 'ttd_przemyt_ustaw') {
        $zm = [];
        foreach (['przesylka', 'p_przesylka'] as $pole) {
            if (!array_key_exists($pole, $w)) continue;
            $kod = is_string($w[$pole]) ? $w[$pole] : '';
            if ($kod !== '' && !isset(TTD_PRZESYLKI[$kod])) blad('Nie ma takiej przesyłki.');
            if ($kod !== '' && !ttd_skrytki(ttd_statek_firmy($firmy[$fid], $sid))) blad('Ten statek nie ma skrytek. Najpierw je dobuduj.');
            $zm[$pole] = $kod === '' ? null : $kod;
            $zm[$pole . '_od_s'] = czas_teraz(); // od następnego załadunku: statku w drodze nie da się doładować
        }
        if (array_key_exists('rozkaz', $w)) {
            if (!in_array($w['rozkaz'], ['', 'lapowka', 'wyrzuc'], true)) blad('Nieznany rozkaz.');
            $zm['rozkaz_kontrola'] = $w['rozkaz'] === '' ? null : $w['rozkaz'];
        }
        if (!$zm) blad('Nic do zapisania.');
        $db->prepare('UPDATE ttd_trasy SET ' . implode(', ', array_map(fn($k) => "$k = ?", array_keys($zm))) . ' WHERE id = ?')->execute([...array_values($zm), (int) $t['id']]);
    } elseif ($akcja === 'ttd_skrytki_dobuduj') {
        $tony = (int) ($w['tony'] ?? 0);
        $nazwy = bank_wlasciciele();
        $odmowa = null;
        $db->beginTransaction();
        try {
            zmien('firmy', function (&$wszystko) use ($fid, $sid, $tony, &$odmowa) {
                foreach ($wszystko['firmy'] as &$f) {
                    if ((string) $f['id'] !== $fid) continue;
                    foreach ($f['dane']['flota'] as &$s) {
                        if ((string) ($s['id'] ?? '') !== $sid) continue;
                        if (ttd_najety($sid)) $odmowa = 'To statek kapitana, a nie firmy.';
                        elseif ($tony < 1 || $tony > ttd_skrytki_dobudowa_maks($s) - (int) ($s['skrytki'] ?? 0)) $odmowa = 'Tyle skrytek się na tym statku nie zmieści.';
                        else $s['skrytki'] = (int) ($s['skrytki'] ?? 0) + $tony;
                        return;
                    }
                }
                $odmowa = 'Nie ma takiego statku w twoich firmach.';
            }, firmy_puste());
            $cena = $tony * TTD_SKRYTKI_CENA_T;
            if ($odmowa === null && bank_zmien(fn(&$bank) => bank_obciaz($bank, 'f:' . $fid, $cena, 'Warsztat poza rejestrem', 'Przeróbka ładowni', $nazwy,
                ['tryb' => 'zakup', 'rodzaj' => 'inwestycja'])) !== 'ok') $odmowa = 'Na rachunku firmy brakuje środków (cena: ' . number_format($cena, 0, ',', ' ') . ' kr).';
            if ($odmowa === null) $db->commit(); else $db->rollBack();
        } catch (Throwable $e) {
            if ($db->inTransaction()) $db->rollBack();
            throw $e;
        }
        if ($odmowa !== null) blad($odmowa, 409);
        $firmy = ttd_moje_firmy($u);
    }
    odpowiedz(['ok' => true] + ttd_przemyt_oferta(ttd_trasa_pelna((int) $t['id']), $firmy[$fid]));
}
