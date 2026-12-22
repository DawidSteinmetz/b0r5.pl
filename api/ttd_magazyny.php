<?php
// OPEN TTD: magazyny firm na planetach (migracja 185, SQL 110).
// Firma buduje magazyn na dowolnej widocznej planecie, jeden na planetę, i może go powiększać. Trasa z włączoną opcją
// (ttd_trasy.magazyn_strata) nie sprzedaje ładunku poniżej kosztu zakupu: składa go w magazynie w porcie rozładunku.
// Magazyn wyprzedaje towar sam, gdy cena na planecie pokryje koszt zakupu i wybrany zysk. Sprzedaje tylko tyle, żeby
// własną dostawą nie zbić ceny poniżej tej granicy; reszta czeka, aż rynek wchłonie dostawę.
//
//   ttd_magazyny         GET  {planeta?}: magazyny firm gracza, cennik
//   ttd_magazyn_buduj    POST {firma_id, planeta, rozmiar, cena_max}: budowa albo rozbudowa za różnicę ceny
//   ttd_magazyn_ustaw    POST {id, auto, zysk}
//   ttd_magazyn_sprzedaj POST {id, towar}: cały towar od razu po cenie rynku
//   ttd_magazyn_rozbierz POST {id}: tylko pusty, zwrot połowy dzisiejszej ceny budowy
// Polecenia przyjmują też planeta: planeta otwartego okna, dla której odpowiedź podaje cennik.
//   ttd_trasa_magazyn    POST {id, wl}

const TTD_MAGAZYNY = [ // pojemność (t) => cena budowy przy przeciętnych cenach materiałów (kr) i utrzymanie na dobę (kr)
    500 => ['cena' => 40000, 'doba' => 50],
    5000 => ['cena' => 150000, 'doba' => 200],
    50000 => ['cena' => 800000, 'doba' => 1200],
    500000 => ['cena' => 5000000, 'doba' => 6000],
];
const TTD_MAGAZYN_ZYSKI = [0, 1, 2, 5, 10]; // progi wyprzedaży: % ponad koszt zakupu
const TTD_MAGAZYN_CO_S = 3600;             // próba wyprzedaży najwyżej co godzinę świata
const TTD_MAGAZYN_ZWROT = 0.5;
const TTD_MAGAZYN_MATERIALY = ['permabeton' => 0.4, 'durastal' => 0.4, 'prefabrykaty' => 0.2]; // udział w cenie budowy
// Cena materiału z dowozem względem bazowej: indeks z rynku planety (producent ok. 0,8–0,9). Gdzie materiału nie ma w handlu,
// indeks liczy się jak u importerów: z odległości do najbliższego producenta (tak samo powstały indeksy w gosp_rynek).
const TTD_MAGAZYN_DOWOZ = 1.12;
const TTD_MAGAZYN_DOWOZ_PC = 0.00009;
const TTD_MAGAZYN_DOWOZ_MAKS = 2.2;
const TTD_MAGAZYN_PRZECIETNIE = 1.3; // przeciętny indeks w galaktyce: przy nim obowiązuje cena z TTD_MAGAZYNY

function ttd_magazyny_dostepne(): bool
{
    static $jest = null;
    if ($jest === null) {
        try {
            polaczenie_bazy()->query('SELECT magazyn_strata FROM ttd_trasy LIMIT 0');
            polaczenie_bazy()->query('SELECT zysk_pct FROM ttd_magazyny LIMIT 0');
            polaczenie_bazy()->query('SELECT koszt_kr FROM ttd_magazyny_towary LIMIT 0');
            polaczenie_bazy()->query('SELECT koszt_kr FROM ttd_magazyny_sprzedaz LIMIT 0');
            $jest = true;
        } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// Magazyny z towarem: "firma|planeta_id" => wiersz + 'towary' [kod => [ilosc, koszt]]. $firmy = null: wszystkie.
function ttd_magazyny_wczytaj(?array $firmy = null, bool $blokada = false): array
{
    if (!ttd_magazyny_dostepne() || $firmy === []) return [];
    $db = polaczenie_bazy();
    $q = $db->prepare('SELECT m.*, p.nazwa AS planeta, p.x, p.y FROM ttd_magazyny m JOIN mapa_planety p ON p.id = m.planeta_id'
        . ($firmy === null ? '' : ' WHERE m.firma_id IN (' . implode(',', array_fill(0, count($firmy), '?')) . ')') . ' ORDER BY m.id' . ($blokada ? ' FOR UPDATE' : ''));
    $q->execute($firmy === null ? [] : array_map('strval', array_values($firmy)));
    $w = [];
    $klucze = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $m) {
        $k = $m['firma_id'] . '|' . (int) $m['planeta_id'];
        $w[$k] = ['id' => (int) $m['id'], 'pojemnosc_t' => (int) $m['pojemnosc_t'], 'auto' => (int) $m['auto'], 'zysk_pct' => (float) $m['zysk_pct'],
            'sprawdzono_s' => (int) $m['sprawdzono_s'], 'towary' => []] + $m;
        $klucze[(int) $m['id']] = $k;
    }
    if (!$w) return [];
    $q = $db->query('SELECT * FROM ttd_magazyny_towary WHERE magazyn_id IN (' . implode(',', array_keys($klucze)) . ') AND ilosc_t > 0 ORDER BY towar');
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $x) $w[$klucze[(int) $x['magazyn_id']]]['towary'][$x['towar']] = ['ilosc' => (float) $x['ilosc_t'], 'koszt' => (int) $x['koszt_kr']];
    return $w;
}

function ttd_magazyn_zajete(array $m): float
{
    return array_sum(array_column($m['towary'], 'ilosc'));
}

function ttd_magazyn_zapisz_towar(array $m, string $towar): void
{
    $x = $m['towary'][$towar] ?? null;
    if (!$x) polaczenie_bazy()->prepare('DELETE FROM ttd_magazyny_towary WHERE magazyn_id = ? AND towar = ?')->execute([$m['id'], $towar]);
    else polaczenie_bazy()->prepare('INSERT INTO ttd_magazyny_towary (magazyn_id, towar, ilosc_t, koszt_kr) VALUES (?,?,?,?)
        ON DUPLICATE KEY UPDATE ilosc_t = VALUES(ilosc_t), koszt_kr = VALUES(koszt_kr)')->execute([$m['id'], $towar, $x['ilosc'], $x['koszt']]);
}

// Składa towar z kursu, ile się zmieści. Zwraca przyjęte tony; $kosztT — zapłacono za tonę.
function ttd_magazyn_przyjmij(array &$m, string $towar, float $tony, float $kosztT): float
{
    $ile = min($tony, max(0.0, $m['pojemnosc_t'] - ttd_magazyn_zajete($m)));
    $ile = towar_jednostka($towar) === 'szt' ? floor($ile) : round($ile, 1, PHP_ROUND_HALF_DOWN);
    if ($ile <= 0) return 0.0;
    $x = $m['towary'][$towar] ?? ['ilosc' => 0.0, 'koszt' => 0];
    $m['towary'][$towar] = ['ilosc' => round($x['ilosc'] + $ile, 1), 'koszt' => $x['koszt'] + (int) round($ile * $kosztT)];
    ttd_magazyn_zapisz_towar($m, $towar);
    return $ile;
}

// Wydaje towar na rynek planety: stan, zapas rynku i historia sprzedaży. Zwraca kwotę; pieniądze księguje wołający.
function ttd_magazyn_wydaj(array &$m, string $towar, float $ile, int $t): int
{
    $x = $m['towary'][$towar];
    $kwota = (int) round($ile * ttd_magazyn_cena((string) $m['planeta'], $towar, $ile, $t));
    $calosc = $x['ilosc'] - $ile < 0.05;
    $koszt = $calosc ? $x['koszt'] : (int) round($x['koszt'] * $ile / $x['ilosc']);
    if ($calosc) unset($m['towary'][$towar]);
    else $m['towary'][$towar] = ['ilosc' => round($x['ilosc'] - $ile, 1), 'koszt' => $x['koszt'] - $koszt];
    ttd_magazyn_zapisz_towar($m, $towar);
    ttd_zapas_zmien((string) $m['planeta'], $towar, $ile, $t);
    polaczenie_bazy()->prepare('INSERT INTO ttd_magazyny_sprzedaz (firma_id, magazyn_id, towar, doba, ilosc_t, kwota_kr, koszt_kr) VALUES (?,?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE ilosc_t = ilosc_t + VALUES(ilosc_t), kwota_kr = kwota_kr + VALUES(kwota_kr), koszt_kr = koszt_kr + VALUES(koszt_kr)')
        ->execute([$m['firma_id'], $m['id'], $towar, intdiv($t, 86400), $ile, $kwota, $koszt]);
    return $kwota;
}

// Średnia cena sprzedaży $ile ton naraz: dostawa obniża cenę, stąd pół ładunku (jak ttd_ceny_nogi).
function ttd_magazyn_cena(string $planeta, string $towar, float $ile, int $t): float
{
    return ttd_cena(ttd_rynek($planeta, $towar, $t), ttd_zapas($planeta, $towar, $t) + $ile / 2);
}

// Cena, od której magazyn sprzedaje: średni koszt zakupu i wybrany zysk.
function ttd_magazyn_prog(array $m, array $x): float
{
    return $x['koszt'] / max(0.1, $x['ilosc']) * (1 + $m['zysk_pct'] / 100);
}

// Ile ton można sprzedać teraz, żeby cena po sprzedaży nie spadła poniżej $prog.
function ttd_magazyn_ile(array $rynek, float $zapas, float $ilosc, float $prog, bool $sztuki): float
{
    if (ttd_cena($rynek, $zapas) < $prog) return 0.0;
    if (ttd_cena($rynek, $zapas + $ilosc) >= $prog) return $ilosc;
    [$od, $do] = [0.0, $ilosc];
    for ($i = 0; $i < 40; $i++) {
        $s = ($od + $do) / 2;
        if (ttd_cena($rynek, $zapas + $s) >= $prog) $od = $s; else $do = $s;
    }
    $od = $sztuki ? floor($od) : floor($od * 10) / 10;
    return $od >= 1 ? $od : 0.0;
}

// Krok wyprzedaży wszystkich magazynów, wołany z ttd_rozlicz() w jego transakcji. Dopisuje wpływy do $ksiegi, metal dla stoczni do $metal.
function ttd_magazyny_wyprzedaj(array &$magazyny, array $firmy, int $t, array &$ksiegi, array &$metal): void
{
    foreach ($magazyny as &$m) {
        if (!$m['auto'] || !$m['towary'] || $t - $m['sprawdzono_s'] < TTD_MAGAZYN_CO_S || !isset($firmy[(string) $m['firma_id']])) continue;
        foreach ($m['towary'] as $towar => $x) {
            $towar = (string) $towar;
            $ile = ttd_magazyn_ile(ttd_rynek((string) $m['planeta'], $towar, $t), ttd_zapas((string) $m['planeta'], $towar, $t), $x['ilosc'], ttd_magazyn_prog($m, $x), towar_jednostka($towar) === 'szt');
            if ($ile <= 0) continue;
            $kwota = ttd_magazyn_wydaj($m, $towar, $ile, $t);
            $ksiegi['f:' . $m['firma_id']][] = [$kwota, 'Rynek ' . $m['planeta'], 'Sprzedaż ładunku z magazynu: ' . $m['planeta']];
            if (isset(TTD_METALE[$towar], TTD_POCHYLNIE[$m['planeta']])) $metal[] = [$m['planeta'], $towar, $ile];
        }
        $m['sprawdzono_s'] = $t;
        polaczenie_bazy()->prepare('UPDATE ttd_magazyny SET sprawdzono_s = ? WHERE id = ?')->execute([$t, $m['id']]);
    }
}

function ttd_magazyny_koszt_doby(string $fid): float
{
    if (!ttd_magazyny_dostepne()) return 0.0;
    $q = polaczenie_bazy()->prepare('SELECT pojemnosc_t FROM ttd_magazyny WHERE firma_id = ?');
    $q->execute([$fid]);
    return (float) array_sum(array_map(fn($p) => TTD_MAGAZYNY[(int) $p]['doba'] ?? 0, $q->fetchAll(PDO::FETCH_COLUMN)));
}

// Sprzedaż z magazynów firmy w okresie, dla wykresu finansów: [[chwila, kwota, koszt zakupu], ...].
function ttd_magazyny_finanse(string $fid, int $od, int $do): array
{
    if (!ttd_magazyny_dostepne()) return [];
    $q = polaczenie_bazy()->prepare('SELECT doba, SUM(kwota_kr), SUM(koszt_kr) FROM ttd_magazyny_sprzedaz WHERE firma_id = ? AND doba >= ? AND doba < ? GROUP BY doba');
    $q->execute([$fid, intdiv($od, 86400), intdiv($do, 86400)]);
    return array_map(fn($r) => [(int) $r[0] * 86400, (int) $r[1], (int) $r[2]], $q->fetchAll(PDO::FETCH_NUM));
}

// Ceny materiałów budowlanych na planecie względem przeciętnych: [towar => 1.0 = przeciętnie]. $p: nazwa, x, y.
function ttd_magazyn_materialy(array $p, int $t): array
{
    static $bazowe = null, $producenci = [];
    $kody = array_keys(TTD_MAGAZYN_MATERIALY);
    if ($bazowe === null) {
        $db = polaczenie_bazy();
        $pyt = implode(',', array_fill(0, count($kody), '?'));
        $q = $db->prepare("SELECT kod, cena_bazowa_kr_t FROM gosp_towary WHERE kod IN ($pyt)");
        $q->execute($kody);
        $bazowe = $q->fetchAll(PDO::FETCH_KEY_PAIR);
        $q = $db->prepare("SELECT r.towar, m.x, m.y FROM gosp_rynek r JOIN mapa_planety m ON m.nazwa = r.planeta WHERE r.obieg = ? AND r.produkcja_t_doba > r.zuzycie_t_doba AND r.towar IN ($pyt)");
        $q->execute([TTD_OBIEG, ...$kody]);
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) $producenci[$r['towar']][] = ['x' => (float) $r['x'], 'y' => (float) $r['y']];
    }
    $w = [];
    foreach ($kody as $kod) {
        $r = ttd_rynek_bazowy((string) $p['nazwa'], $kod);
        $indeks = $r['indeks'];
        if ($r['obrot'] <= 0 && !empty($producenci[$kod])) {
            $daleko = min(array_map(fn($x) => ttd_odl(['x' => (float) $p['x'], 'y' => (float) $p['y']], $x), $producenci[$kod]));
            $indeks = min(TTD_MAGAZYN_DOWOZ_MAKS, TTD_MAGAZYN_DOWOZ + TTD_MAGAZYN_DOWOZ_PC * $daleko);
        }
        // Kurs giełdowy, wydarzenia i miejscowa marża: cena teraz względem bazowej.
        $teraz = ttd_rynek((string) $p['nazwa'], $kod, $t)['cena'] / max(1.0, (float) ($bazowe[$kod] ?? 1));
        $w[$kod] = $indeks * $teraz / TTD_MAGAZYN_PRZECIETNIE;
    }
    return $w;
}

// Cennik magazynów na planecie: pojemność => cena (do pełnych 100 kr).
function ttd_magazyn_cennik(array $p, int $t): array
{
    $m = 0.0;
    foreach (ttd_magazyn_materialy($p, $t) as $kod => $x) $m += TTD_MAGAZYN_MATERIALY[$kod] * $x;
    return array_map(fn($r) => (int) (100 * round($r['cena'] * $m / 100)), TTD_MAGAZYNY);
}

// To samo dla panelu: rozmiary z cenami i odchylenie materiałów od przeciętnej ceny w %.
function ttd_magazyn_oferta(array $p, int $t, array $nazwy): array
{
    $w = ['rozmiary' => [], 'materialy' => []];
    foreach (ttd_magazyn_cennik($p, $t) as $poj => $cena) $w['rozmiary'][] = ['pojemnosc_t' => $poj, 'cena' => $cena, 'doba' => TTD_MAGAZYNY[$poj]['doba']];
    foreach (ttd_magazyn_materialy($p, $t) as $kod => $x) $w['materialy'][] = ['nazwa' => $nazwy[$kod] ?? $kod, 'proc' => (int) round(100 * ($x - 1))];
    return $w;
}

// Magazyny firm gracza dla panelu. $planeta — planeta otwartego okna: jej cennik budowy.
function ttd_magazyny_stan(array $firmy, ?array $planeta = null): array
{
    $t = czas_teraz();
    $db = polaczenie_bazy();
    $nazwy = $db->query('SELECT kod, nazwa FROM gosp_towary')->fetchAll(PDO::FETCH_KEY_PAIR);
    $q = $db->prepare('SELECT towar, doba, ilosc_t, kwota_kr, koszt_kr FROM ttd_magazyny_sprzedaz WHERE firma_id = ? AND magazyn_id = ? ORDER BY doba DESC, towar LIMIT 10');
    $w = [];
    foreach (ttd_magazyny_wczytaj(array_keys($firmy)) as $m) {
        $towary = [];
        foreach ($m['towary'] as $kod => $x) {
            $kod = (string) $kod;
            $towary[] = ['towar' => $kod, 'nazwa' => $nazwy[$kod] ?? $kod, 'ilosc_t' => $x['ilosc'], 'koszt_kr' => $x['koszt'], 'koszt_t' => round($x['koszt'] / max(0.1, $x['ilosc']), 2),
                'cena' => ttd_magazyn_cena((string) $m['planeta'], $kod, 0.0, $t), 'prog' => round(ttd_magazyn_prog($m, $x), 2),
                'za_calosc' => (int) round($x['ilosc'] * ttd_magazyn_cena((string) $m['planeta'], $kod, $x['ilosc'], $t))];
        }
        $q->execute([$m['firma_id'], $m['id']]);
        $tu = ttd_magazyn_oferta(['nazwa' => $m['planeta']] + $m, $t, $nazwy);
        $w[] = $tu + ['id' => $m['id'], 'firma_id' => $m['firma_id'], 'firma' => $firmy[$m['firma_id']]['nazwa'] ?? '?', 'planeta' => $m['planeta'], 'pojemnosc_t' => $m['pojemnosc_t'],
            'zajete_t' => round(ttd_magazyn_zajete($m), 1), 'auto' => (bool) $m['auto'], 'zysk' => $m['zysk_pct'], 'doba' => TTD_MAGAZYNY[$m['pojemnosc_t']]['doba'] ?? 0, 'zwrot' => ttd_magazyn_zwrot($m, $t), 'towary' => $towary,
            'sprzedaz' => array_map(fn($r) => ['nazwa' => $nazwy[$r['towar']] ?? $r['towar'], 'towar' => $r['towar'], 'czas_s' => (int) $r['doba'] * 86400, 'ilosc_t' => (float) $r['ilosc_t'],
                'kwota' => (int) $r['kwota_kr'], 'zysk' => (int) $r['kwota_kr'] - (int) $r['koszt_kr']], $q->fetchAll(PDO::FETCH_ASSOC))];
    }
    return ['magazyny' => $w, 'zyski' => TTD_MAGAZYN_ZYSKI] + ($planeta ? ttd_magazyn_oferta($planeta, $t, $nazwy) : []);
}

function ttd_magazyn_zwrot(array $m, int $t): int
{
    return (int) round((ttd_magazyn_cennik(['nazwa' => $m['planeta']] + $m, $t)[$m['pojemnosc_t']] ?? 0) * TTD_MAGAZYN_ZWROT);
}

function obsluz_ttd_magazyny(string $akcja, bool $post): void
{
    if (!in_array($akcja, ['ttd_magazyny', 'ttd_magazyn_buduj', 'ttd_magazyn_ustaw', 'ttd_magazyn_sprzedaj', 'ttd_magazyn_rozbierz', 'ttd_trasa_magazyn'], true)) return;
    $u = wymagaj_logowania();
    $firmy = ttd_moje_firmy($u);
    $tu = (string) ($_GET['planeta'] ?? ($post ? wejscie()['planeta'] ?? '' : ''));
    $p = $tu !== '' && $akcja !== 'ttd_trasa_magazyn' ? ttd_planeta($tu, $u) : null;
    if ($akcja === 'ttd_magazyny') {
        if (!ttd_magazyny_dostepne()) odpowiedz(['gotowe' => false, 'magazyny' => []]);
        ttd_rozlicz_odczyt();
        odpowiedz(['gotowe' => true] + ttd_magazyny_stan($firmy, $p));
    }
    if (!$post) blad('Zła metoda.', 405);
    if (!ttd_magazyny_dostepne()) blad('Brak aktualizacji SQL: magazyny (110).');
    $w = wejscie();
    $db = polaczenie_bazy();
    if ($akcja === 'ttd_trasa_magazyn') {
        $q = $db->prepare('SELECT firma_id FROM ttd_trasy WHERE id = ?');
        $q->execute([(int) ($w['id'] ?? 0)]);
        if (!isset($firmy[(string) $q->fetchColumn()])) blad('Nie ma takiej trasy w twoich firmach.', 404);
        ttd_rozlicz(); // kursy do teraz po dawnym ustawieniu
        $db->prepare('UPDATE ttd_trasy SET magazyn_strata = ? WHERE id = ?')->execute([empty($w['wl']) ? 0 : 1, (int) $w['id']]);
        odpowiedz(['ok' => true, 'trasy' => ttd_trasy_firm($firmy)]);
    }
    ttd_rozlicz();
    $t = czas_teraz();
    $nazwy = bank_wlasciciele();
    if ($akcja === 'ttd_magazyn_buduj') {
        $fid = (string) ($w['firma_id'] ?? '');
        if (!isset($firmy[$fid])) blad('Nie zarządzasz tą firmą.', 403);
        if (!$p) blad('Wybierz planetę.');
        $rozmiar = (int) ($w['rozmiar'] ?? 0);
        if (!isset(TTD_MAGAZYNY[$rozmiar])) blad('Nie ma takiego rozmiaru magazynu.');
    }
    // Magazyn i zapłata w jednej transakcji: odmowa banku cofa wszystko.
    $odmowa = null;
    $db->beginTransaction();
    try {
        $klucze = $akcja === 'ttd_magazyn_buduj' ? [$fid] : array_keys($firmy);
        $moje = ttd_magazyny_wczytaj($klucze, true);
        if ($akcja === 'ttd_magazyn_buduj') {
            $jest = $moje[$fid . '|' . (int) $p['id']] ?? null;
            $cennik = ttd_magazyn_cennik($p, $t);
            $cena = $cennik[$rozmiar] - ($jest ? $cennik[$jest['pojemnosc_t']] ?? 0 : 0);
            if ($jest && $rozmiar <= $jest['pojemnosc_t']) $odmowa = 'Na tej planecie masz już taki magazyn.';
            elseif (isset($w['cena_max']) && $cena > (int) $w['cena_max']) $odmowa = 'Materiały zdrożały: magazyn kosztuje teraz ' . number_format($cena, 0, ',', ' ') . ' kr. Sprawdź ofertę jeszcze raz.';
            elseif (bank_zmien(fn(&$bank) => bank_obciaz($bank, 'f:' . $fid, $cena, 'Budowa magazynów', ($jest ? 'Rozbudowa magazynu: ' : 'Budowa magazynu: ') . $p['nazwa'], $nazwy,
                ['tryb' => 'zakup', 'rodzaj' => 'inwestycja'])) !== 'ok') $odmowa = 'Na rachunku firmy brakuje środków (cena: ' . number_format($cena, 0, ',', ' ') . ' kr).';
            elseif ($jest) $db->prepare('UPDATE ttd_magazyny SET pojemnosc_t = ? WHERE id = ?')->execute([$rozmiar, $jest['id']]);
            else $db->prepare('INSERT INTO ttd_magazyny (firma_id, planeta_id, pojemnosc_t, zbudowano_s) VALUES (?,?,?,?)')->execute([$fid, (int) $p['id'], $rozmiar, $t]);
        } else {
            $m = null;
            foreach ($moje as $x) if ($x['id'] === (int) ($w['id'] ?? 0)) $m = $x;
            $towar = (string) ($w['towar'] ?? '');
            if (!$m) $odmowa = 'Nie ma takiego magazynu w twoich firmach.';
            elseif ($akcja === 'ttd_magazyn_ustaw') {
                $zysk = (int) ($w['zysk'] ?? 0);
                if (!in_array($zysk, TTD_MAGAZYN_ZYSKI, true)) $odmowa = 'Nieznany próg zysku.';
                // sprawdzono_s = 0: nowe ustawienie działa od razu, bez czekania na następną godzinę
                else $db->prepare('UPDATE ttd_magazyny SET auto = ?, zysk_pct = ?, sprawdzono_s = 0 WHERE id = ?')->execute([empty($w['auto']) ? 0 : 1, $zysk, $m['id']]);
            } elseif ($akcja === 'ttd_magazyn_sprzedaj') {
                if (!isset($m['towary'][$towar])) $odmowa = 'Tego towaru nie ma już w magazynie.';
                else {
                    $kwota = ttd_magazyn_wydaj($m, $towar, $m['towary'][$towar]['ilosc'], $t);
                    bank_zmien(fn(&$bank) => bank_uznaj($bank, 'f:' . $m['firma_id'], $kwota, 'Rynek ' . $m['planeta'], 'Sprzedaż ładunku z magazynu: ' . $m['planeta'], $nazwy, ['swiat' => 'rynek', 'rodzaj' => 'sprzedaz']));
                }
            } elseif ($m['towary']) $odmowa = 'Magazyn nie jest pusty. Najpierw sprzedaj towar.';
            else {
                $db->prepare('DELETE FROM ttd_magazyny WHERE id = ?')->execute([$m['id']]);
                bank_zmien(fn(&$bank) => bank_uznaj($bank, 'f:' . $m['firma_id'], ttd_magazyn_zwrot($m, $t), 'Budowa magazynów', 'Rozbiórka magazynu: ' . $m['planeta'], $nazwy, ['rodzaj' => 'zwrot']));
            }
        }
        if ($odmowa === null) $db->commit(); else $db->rollBack();
    } catch (Throwable $e) {
        if ($db->inTransaction()) $db->rollBack();
        throw $e;
    }
    if ($odmowa !== null) blad($odmowa, 409);
    odpowiedz(['ok' => true, 'gotowe' => true, 'firmy' => ttd_firmy_stan($u)] + ttd_magazyny_stan($firmy, $p));
}
