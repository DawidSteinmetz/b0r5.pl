<?php
// OKRĘTY WOJSKOWE W PANELU MG (gm/statki.js): katalog klas i tworzenie okrętów na mapie.
//
// Klasa to tylko wzór: nowy okręt dostaje z niej własne wiersze w mapa_obiekty i mapa_naped_jednostki (a we flocie także
// myśliwce i promy w mapa_floty_jednostki), więc zmiana albo usunięcie klasy nie rusza istniejących okrętów.
// Klasy MG są w dokumencie 'okrety_klasy_mg' (tabela klasy_okretow_mg, osobna w każdym świecie).
//
//   ttd_mg_okrety        GET   katalog, floty, planety, okręty utworzone w panelu
//   ttd_mg_okret_klasa   POST  nowa albo zmieniona klasa MG;  ttd_mg_okret_klasa_usun
//   ttd_mg_okret_dodaj   POST  nowe okręty (1–12) przy planecie, w przestrzeni albo we flocie;  ttd_mg_okret_usun

declare(strict_types=1);

const OKRETY_KATEGORIE = ['mysliwiec' => 'Myśliwce i promy', 'eskorta' => 'Korwety i eskortowce', 'krazownik' => 'Fregaty i krążowniki', 'liniowy' => 'Niszczyciele i okręty liniowe'];
const OKRETY_PROFILE = ['' => 'bez mostka', 'ISD_I' => 'jak ISD I', 'MC80' => 'jak MC80'];

// Pola liczbowe klasy: opis, najmniej, najwięcej. Wszystkie oprócz dlugosc_m i liczby maszyn to kolumny mapa_naped_jednostki.
const OKRETY_POLA = [
    'dlugosc_m' => ['Długość', 1, 20000], 'klasa_hipernapedu' => ['Hipernapęd', 0.5, 20], 'predkosc_podswietlna_kms' => ['Prędkość podświetlna', 10, 10000],
    'przyspieszenie_g' => ['Przyspieszenie', 100, 10000], 'obrot_deg_na_min' => ['Obrót', 1, 720], 'komputer_klasa' => ['Komputer', 1, 5],
    'podswietlna_pc_doba' => ['Lot bez skoku', 0, 100], 'mysliwce' => ['Myśliwce', 0, 99], 'lambdy' => ['Promy Lambda', 0, 50], 'sentinele' => ['Sentinele', 0, 50],
];

// [nazwa, kategoria, rodzaj, frakcja, długość m, hipernapęd, km/s, przyspieszenie g, obrót °/min, komputer, pc/dobę, myśliwce, Lambdy, Sentinele, ląduje, profil]
// Wartości ISD I, Arquitensa, Gozanti i Lambdy są takie same jak okrętów z migracji.
const OKRETY_KLASY = [
    'lambda' => ['Lambda T-4a', 'mysliwiec', 'prom', 'Imperium', 20, 1, 1500, 1400, 120, 3, 15, 0, 0, 0, 1, ''],
    'sentinel' => ['Sentinel', 'mysliwiec', 'prom desantowy', 'Imperium', 38, 1, 1500, 1500, 120, 3, 15, 0, 0, 0, 1, ''],
    'x_wing' => ['X-wing T-65', 'mysliwiec', 'myśliwiec', 'Rebelia', 12.5, 1, 3000, 3700, 360, 3, 30, 0, 0, 0, 1, ''],
    'y_wing' => ['Y-wing BTL', 'mysliwiec', 'bombowiec', 'Rebelia', 16, 1, 2400, 2700, 240, 3, 25, 0, 0, 0, 1, ''],
    'a_wing' => ['A-wing RZ-1', 'mysliwiec', 'myśliwiec', 'Rebelia', 9.6, 1, 3500, 5100, 480, 3, 35, 0, 0, 0, 1, ''],
    'u_wing' => ['U-wing UT-60D', 'mysliwiec', 'prom desantowy', 'Rebelia', 25, 1, 2400, 2500, 240, 3, 25, 0, 0, 0, 1, ''],
    'gozanti' => ['Gozanti', 'eskorta', 'okręt', 'Imperium', 64, 1, 2000, 2500, 90, 3, 20, 4, 0, 0, 1, ''],
    'raider' => ['Raider', 'eskorta', 'korweta', 'Imperium', 150, 1.5, 2200, 3200, 100, 3, 28, 0, 0, 0, 0, ''],
    'cr90' => ['CR90', 'eskorta', 'korweta', 'Rebelia', 150, 2, 2200, 2800, 90, 3, 25, 0, 0, 0, 0, ''],
    'hammerhead' => ['Hammerhead', 'eskorta', 'korweta', 'Rebelia', 116, 2, 1900, 2500, 80, 3, 22, 0, 0, 0, 0, ''],
    'gr75_wojskowy' => ['GR-75', 'eskorta', 'transportowiec', 'Rebelia', 90, 4, 1400, 1400, 60, 3, 15, 0, 0, 0, 1, ''],
    'arquitens' => ['Arquitens', 'krazownik', 'okręt', 'Imperium', 450, 1, 2000, 3000, 60, 4, 28, 0, 0, 0, 0, ''],
    'nebulon_b' => ['Nebulon-B', 'krazownik', 'fregata', 'Rebelia', 300, 2, 1700, 2200, 60, 4, 22, 24, 0, 0, 0, ''],
    'dreadnaught' => ['Dreadnaught', 'krazownik', 'krążownik', 'Imperium', 600, 2, 1300, 1600, 35, 4, 16, 12, 0, 0, 0, ''],
    'quasar_fire' => ['Quasar Fire', 'krazownik', 'lotniskowiec', 'Imperium', 340, 2, 1400, 1800, 45, 4, 18, 48, 0, 0, 0, ''],
    'immobilizer' => ['Immobilizer 418', 'krazownik', 'krążownik', 'Imperium', 600, 2, 1400, 1900, 40, 4, 20, 24, 0, 0, 0, ''],
    'isd_i' => ['ISD I', 'liniowy', 'okręt', 'Imperium', 1600, 1, 1500, 2300, 30, 5, 22, 72, 4, 4, 0, 'ISD_I'],
    'isd_ii' => ['ISD II', 'liniowy', 'okręt', 'Imperium', 1600, 1, 1500, 2300, 30, 5, 22, 72, 4, 4, 0, 'ISD_I'],
    'victory' => ['Victory', 'liniowy', 'niszczyciel', 'Imperium', 900, 1, 1300, 1800, 35, 4, 18, 24, 2, 2, 0, ''],
    'venator' => ['Venator', 'liniowy', 'niszczyciel', 'Imperium', 1137, 1, 1500, 3000, 35, 4, 22, 99, 4, 4, 0, ''],
    'mc80' => ['MC80', 'liniowy', 'krążownik', 'Rebelia', 1200, 1, 1500, 3450, 40, 5, 22, 36, 0, 0, 0, 'MC80'],
];

function okrety_klasy(): array
{
    $w = [];
    $pola = ['nazwa', 'kat', 'rodzaj', 'frakcja', 'dlugosc_m', 'klasa_hipernapedu', 'predkosc_podswietlna_kms', 'przyspieszenie_g', 'obrot_deg_na_min', 'komputer_klasa',
        'podswietlna_pc_doba', 'mysliwce', 'lambdy', 'sentinele', 'moze_ladowac', 'profil'];
    foreach (OKRETY_KLASY as $kod => $k) $w[$kod] = array_combine($pola, $k);
    return $w + (array) wczytaj('okrety_klasy_mg', []);
}

function okrety_klasa_z_formularza(array $w): array
{
    $tekst = fn(string $p, int $n) => mb_substr(trim((string) ($w[$p] ?? '')), 0, $n);
    $k = ['nazwa' => $tekst('nazwa', 80), 'kat' => $tekst('kat', 20), 'rodzaj' => $tekst('rodzaj', 60) ?: 'okręt', 'frakcja' => $tekst('frakcja', 20)];
    if (mb_strlen($k['nazwa']) < 2) blad('Podaj nazwę klasy.');
    if (!isset(OKRETY_KATEGORIE[$k['kat']])) blad('Wybierz kategorię.');
    if (!in_array($k['frakcja'], [...FRAKCJE, 'neutralna'], true)) blad('Wybierz frakcję.');
    foreach (OKRETY_POLA as $p => [$opis, $min, $maks]) {
        $v = $w[$p] ?? null;
        if (!is_numeric($v) || $v < $min || $v > $maks) blad("$opis: podaj liczbę od " . str_replace('.', ',', (string) $min) . " do $maks.");
        $k[$p] = in_array($p, ['komputer_klasa', 'mysliwce', 'lambdy', 'sentinele'], true) ? (int) $v : round((float) $v, 2);
    }
    $k['moze_ladowac'] = empty($w['moze_ladowac']) ? 0 : 1;
    $k['profil'] = isset(OKRETY_PROFILE[$w['profil'] ?? '']) ? (string) ($w['profil'] ?? '') : '';
    return $k;
}

function okrety_mg_stan(): array
{
    $db = polaczenie_bazy();
    $ile = $db->query("SELECT LOWER(klasa), COUNT(*) FROM mapa_obiekty WHERE aktywny = 1 AND typ IN ('statek','jednostka') AND klasa IS NOT NULL GROUP BY LOWER(klasa)")->fetchAll(PDO::FETCH_KEY_PAIR);
    $klasy = [];
    foreach (okrety_klasy() as $kod => $k) $klasy[] = ['kod' => $kod, 'mg' => !isset(OKRETY_KLASY[$kod]), 'sztuk' => (int) ($ile[mb_strtolower($k['nazwa'])] ?? 0)] + $k;
    return ['ok' => true, 'klasy' => $klasy, 'kategorie' => OKRETY_KATEGORIE, 'profile' => OKRETY_PROFILE, 'frakcje' => [...FRAKCJE, 'neutralna'],
        'floty' => $db->query("SELECT f.id, f.nazwa, COUNT(j.obiekt_id) AS okretow FROM mapa_floty f LEFT JOIN mapa_floty_jednostki j ON j.flota_id = f.id WHERE f.status <> 'nieaktywna' GROUP BY f.id, f.nazwa ORDER BY f.nazwa")->fetchAll(PDO::FETCH_ASSOC),
        'planety' => $db->query('SELECT nazwa FROM mapa_planety ORDER BY nazwa')->fetchAll(PDO::FETCH_COLUMN),
        'okrety' => $db->query("SELECT o.id, o.nazwa, o.klasa, o.frakcja, o.x, o.y, p.nazwa AS planeta, f.nazwa AS flota FROM mapa_obiekty o LEFT JOIN mapa_planety p ON p.id = o.planeta_id
            LEFT JOIN mapa_floty_jednostki j ON j.obiekt_id = o.id LEFT JOIN mapa_floty f ON f.id = j.flota_id WHERE o.aktywny = 1 AND o.kod LIKE 'mg-okret-%' ORDER BY o.nazwa")->fetchAll(PDO::FETCH_ASSOC)];
}

// INSERT tylko do kolumn, które ta baza już ma (światy mogą być na różnych migracjach).
function okrety_wstaw(PDO $db, string $tabela, array $dane): int
{
    static $kolumny = [];
    $kolumny[$tabela] ??= array_flip($db->query("SHOW COLUMNS FROM $tabela")->fetchAll(PDO::FETCH_COLUMN));
    $dane = array_intersect_key($dane, $kolumny[$tabela]);
    $db->prepare("INSERT INTO $tabela (" . implode(',', array_keys($dane)) . ') VALUES (' . implode(',', array_fill(0, count($dane), '?')) . ')')->execute(array_values($dane));
    return (int) $db->lastInsertId();
}

function okrety_w_skoku(PDO $db, int $id): bool
{
    $q = $db->prepare("SELECT 1 FROM mapa_rozkazy_skokow_jednostki WHERE obiekt_id = ? AND status = 'w_nadprzestrzeni' LIMIT 1");
    $q->execute([$id]);
    return (bool) $q->fetchColumn();
}

// Miejsce nowego okrętu: obok prowadzącego wybranej floty, przy planecie albo w punkcie przestrzeni.
function okrety_miejsce(PDO $db, int $flota, array $w): array
{
    if ($flota) {
        $q = $db->prepare('SELECT o.* FROM mapa_floty_jednostki j JOIN mapa_obiekty o ON o.id = j.obiekt_id WHERE j.flota_id = ? ORDER BY j.kolejnosc, o.id LIMIT 1');
        $q->execute([$flota]);
        if ($o = $q->fetch(PDO::FETCH_ASSOC)) {
            foreach (['lot_do_utc', 'manewr_do_utc', 'podlot_do_utc', 'atm_do_utc', 'przelot_do_utc', 'dok_do_utc'] as $p) {
                if (!empty($o[$p]) && czas_z_utc((string) $o[$p]) > czas_teraz()) blad('Ta flota jest w ruchu. Poczekaj, aż skończy manewr albo lot.');
            }
            if (okrety_w_skoku($db, (int) $o['id'])) blad('Ta flota jest w nadprzestrzeni. Poczekaj na koniec skoku.');
            if (!empty($o['ladowisko_id']) || !empty($o['w_hangarze'])) blad('Prowadzący tej floty stoi na lądowisku albo w hangarze. Najpierw musi wystartować.');
            return array_intersect_key($o, array_flip(['planeta_id', 'x', 'y', 'kurs_deg', 'orbita_deg', 'podejscie', 'uklad_kx', 'uklad_ky']));
        }
    }
    $nazwa = trim((string) ($w['planeta'] ?? ''));
    if ($nazwa !== '') {
        $q = $db->prepare('SELECT id, x, y FROM mapa_planety WHERE LOWER(nazwa) = LOWER(?) LIMIT 1');
        $q->execute([$nazwa]);
        $p = $q->fetch(PDO::FETCH_ASSOC);
        if (!$p) blad('Nie ma takiej planety: ' . $nazwa . '.', 404);
        return ['planeta_id' => $p['id'], 'x' => $p['x'], 'y' => $p['y'], 'orbita_deg' => 90, 'podejscie' => 'bliska'];
    }
    if (!is_numeric($w['x'] ?? null) || !is_numeric($w['y'] ?? null)) blad('Podaj planetę albo współrzędne X i Y.');
    return ['planeta_id' => null, 'x' => round((float) $w['x'], 1), 'y' => round((float) $w['y'], 1)];
}

function okrety_mg_dodaj(array $w): int
{
    $k = okrety_klasy()[(string) ($w['kod'] ?? '')] ?? null;
    if (!$k) blad('Wybierz klasę okrętu.', 404);
    $ile = (int) ($w['ile'] ?? 1);
    if ($ile < 1 || $ile > 12) blad('Utwórz od 1 do 12 okrętów naraz.');
    $nazwa = mb_substr(trim((string) ($w['nazwa'] ?? '')), 0, 150);
    if ($nazwa === '') blad('Podaj nazwę okrętu.');
    $frakcja = (string) ($w['frakcja'] ?? $k['frakcja']);
    if (!in_array($frakcja, [...FRAKCJE, 'neutralna'], true)) blad('Wybierz frakcję.');
    $db = polaczenie_bazy();
    $flota = (int) ($w['flota_id'] ?? 0);
    $nowaFlota = mb_substr(trim((string) ($w['nowa_flota'] ?? '')), 0, 160);
    $dowodca = null;
    if ($flota) {
        $q = $db->prepare("SELECT dowodca_login FROM mapa_floty WHERE id = ? AND status <> 'nieaktywna'");
        $q->execute([$flota]);
        if (($dowodca = $q->fetchColumn()) === false) blad('Nie ma takiej floty.', 404);
    }
    $miejsce = okrety_miejsce($db, $flota, $w);
    // Profil daje pulpity mostka i uzbrojenie; plan wnętrza okręt ISD bierze z istniejącego ISD.
    $profil = null;
    if ($k['profil'] !== '') {
        try { $q = $db->prepare('SELECT kod FROM profile_klas WHERE kod = ?'); $q->execute([$k['profil']]); $profil = $q->fetchColumn() ?: null; } catch (Throwable $e) { /* baza bez profili */ }
    }
    $plan = null;
    if (function_exists('wnetrze_dostepne') && wnetrze_dostepne()) {
        $q = $db->prepare("SELECT plan_wnetrza_id FROM mapa_obiekty WHERE plan_wnetrza_id IS NOT NULL AND okret_macierzysty_id IS NULL AND (LOWER(klasa) = LOWER(?) OR (? = 'ISD_I' AND klasa LIKE 'ISD%')) ORDER BY id LIMIT 1");
        $q->execute([$k['nazwa'], $k['profil']]);
        $plan = $q->fetchColumn() ?: null;
    }
    $db->beginTransaction();
    try {
        if (!$flota && $nowaFlota !== '') $flota = okrety_wstaw($db, 'mapa_floty', ['kod' => 'flota-' . bin2hex(random_bytes(8)), 'nazwa' => $nowaFlota]);
        $kolejnosc = 0;
        if ($flota) {
            $q = $db->prepare('SELECT COALESCE(MAX(kolejnosc) + 1, 0) FROM mapa_floty_jednostki WHERE flota_id = ?');
            $q->execute([$flota]);
            $kolejnosc = (int) $q->fetchColumn();
        }
        for ($i = 1; $i <= $ile; $i++) {
            $id = okrety_wstaw($db, 'mapa_obiekty', ['kod' => 'mg-okret-' . bin2hex(random_bytes(8)), 'typ' => 'statek', 'nazwa' => $ile > 1 ? "$nazwa $i" : $nazwa, 'rodzaj' => $k['rodzaj'], 'klasa' => $k['nazwa'],
                'wlasciciel' => $frakcja === 'neutralna' ? null : $frakcja, 'frakcja' => $frakcja, 'status' => 'sprawny', 'kolor' => '#00ff66', 'znacznik' => 'trojkat', 'aktywny' => 1,
                'dlugosc_m' => min(20000, $k['dlugosc_m']), 'profil_klasy' => $profil, 'plan_wnetrza_id' => $plan] + $miejsce);
            $maly = $k['dlugosc_m'] < 100; // małe jednostki mają małe zbiorniki, jak Lambda
            okrety_wstaw($db, 'mapa_naped_jednostki', ['obiekt_id' => $id, 'moze_ladowac' => $k['moze_ladowac'], 'atmosferyczna_kmh' => $k['kat'] === 'mysliwiec' ? 1000 : 800]
                + ($maly && $k['kat'] === 'mysliwiec' ? ['moc_hipernapedu' => 60, 'paliwo' => 4000, 'paliwo_maks' => 4000, 'paliwo_na_parsek' => 0.4] : [])
                + array_diff_key(array_intersect_key($k, OKRETY_POLA), ['dlugosc_m' => 1, 'mysliwce' => 1, 'lambdy' => 1, 'sentinele' => 1]));
            if (!$flota) continue;
            okrety_wstaw($db, 'mapa_floty_jednostki', ['obiekt_id' => $id, 'flota_id' => $flota, 'rola' => $kolejnosc ? 'okręt ' . ($kolejnosc + 1) : 'okręt flagowy', 'kolejnosc' => $kolejnosc++,
                'tie_liczba' => $k['mysliwce'] ?: null, 'lambda_liczba' => $k['lambdy'] ?: null, 'sentinel_liczba' => $k['sentinele'] ?: null]);
            if ($dowodca) $db->prepare('INSERT IGNORE INTO mapa_obiekty_dostep (obiekt_id, konto_login) VALUES (?, ?)')->execute([$id, $dowodca]);
        }
        $db->commit();
    } catch (Throwable $e) {
        if ($db->inTransaction()) $db->rollBack();
        throw $e;
    }
    return $ile;
}

function obsluz_okrety_mg(string $akcja, bool $post): void
{
    if (!str_starts_with($akcja, 'ttd_mg_okret')) return;
    wymagaj_mg();
    if ($akcja === 'ttd_mg_okrety') odpowiedz(okrety_mg_stan());
    if (!$post) blad('Zła metoda.', 405);
    $w = wejscie();
    $kod = (string) ($w['kod'] ?? '');
    switch ($akcja) {
        case 'ttd_mg_okret_klasa': // bez kodu — nowa klasa
            if (isset(OKRETY_KLASY[$kod])) blad('Wbudowanych klas nie można zmieniać. Utwórz nową na wzór tej.');
            if ($kod !== '' && !isset(okrety_klasy()[$kod])) blad('Nie ma takiej klasy.', 404);
            $nowa = okrety_klasa_z_formularza($w);
            foreach (okrety_klasy() as $inny => $x) if ((string) $inny !== $kod && mb_strtolower($x['nazwa']) === mb_strtolower($nowa['nazwa'])) blad('Klasa o tej nazwie już jest w katalogu.');
            zmien('okrety_klasy_mg', function (&$d) use ($kod, $nowa) { $d[$kod ?: 'mg_' . id()] = $nowa; }, []);
            odpowiedz(okrety_mg_stan());

        case 'ttd_mg_okret_klasa_usun':
            if (isset(OKRETY_KLASY[$kod])) blad('Wbudowanych klas nie można usuwać.');
            zmien('okrety_klasy_mg', function (&$d) use ($kod) { unset($d[$kod]); }, []);
            odpowiedz(okrety_mg_stan());

        case 'ttd_mg_okret_dodaj':
            okrety_mg_dodaj($w);
            odpowiedz(okrety_mg_stan());

        case 'ttd_mg_okret_usun': // tylko okręty utworzone w panelu; znikają z mapy i z floty, wiersz zostaje w bazie
            $db = polaczenie_bazy();
            $id = (int) ($w['id'] ?? 0);
            $q = $db->prepare("SELECT id FROM mapa_obiekty WHERE id = ? AND aktywny = 1 AND kod LIKE 'mg-okret-%'");
            $q->execute([$id]);
            if (!$q->fetchColumn()) blad('Nie ma takiego okrętu utworzonego w panelu.', 404);
            if (okrety_w_skoku($db, $id)) blad('Okręt jest w nadprzestrzeni. Poczekaj na koniec skoku.');
            $q = $db->prepare("SELECT nazwa FROM mapa_obiekty WHERE aktywny = 1 AND (na_pokladzie_id = ? OR okret_macierzysty_id = ?) LIMIT 1");
            $q->execute([$id, $id]);
            if ($kto = $q->fetchColumn()) blad("Na pokładzie jest: $kto. Najpierw przenieś go w inne miejsce.");
            $q = $db->prepare("SELECT 1 FROM mapa_bitwy_uczestnicy u JOIN mapa_bitwy b ON b.id = u.bitwa_id WHERE u.obiekt_id = ? AND b.status = 'aktywna' LIMIT 1");
            $q->execute([$id]);
            if ($q->fetchColumn()) blad('Okręt bierze udział w bitwie. Najpierw ją zakończ.');
            $db->beginTransaction();
            try {
                $db->prepare('DELETE FROM mapa_floty_jednostki WHERE obiekt_id = ?')->execute([$id]);
                $db->prepare('UPDATE mapa_obiekty SET aktywny = 0 WHERE id = ?')->execute([$id]);
                $db->commit();
            } catch (Throwable $e) { if ($db->inTransaction()) $db->rollBack(); throw $e; }
            odpowiedz(okrety_mg_stan());
    }
}
