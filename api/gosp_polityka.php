<?php
declare(strict_types=1);

// Polityka gospodarcza Imperium (Economy 2.0 E8, docs/economy2/04_finanse_polityka.md, rozdz. 8–9; migracja 188, SQL 113).
//
// Wszystkie przepisy ustala MG (Gospodarka → Polityka) i leżą w jednej tabeli gosp_przepisy. Obszar: planeta, region albo cała
// galaktyka; towar: jeden, kategoria albo każdy; czas: od_s–do_s świata. Działają na kursy OPEN TTD (ttd_rozlicz woła pol_*):
//   clo      — % wartości ładunku przy rozładunku (przywóz) albo załadunku (wywóz). Nie dotyczy frachtu ani dostaw kontraktowych.
//   dotacja  — kr za tonę dowiezioną na obszar spoza niego, z budżetem i limitem na gracza. Płaci tylko za dostawy netto:
//              wywiezienie tego samego towaru trzeba najpierw odrobić (gosp_dotacje_salda, po właścicielu, a nie po firmie).
//   licencja — bez niej nie uruchomi się trasy z tym towarem na obszarze; trasa już działająca płaci karę za każdy kurs.
//   blokada  — statki nie rozładują się na planecie (czekają z ładunkiem) ani nie zaczną tam załadunku. Zawsze ma koniec.
//
//   polityka              GET  {firma_id?}: przepisy na widocznych planetach, licencje firm gracza
//   licencja_wniosek      POST {firma_id, przepis_id}: opłata od razu; przy wymaganej zgodzie odmowa ją zwraca
//   mg_polityka           GET  wszystkie przepisy i licencje
//   mg_przepis_nowy       POST {rodzaj, nazwa, opis, obszar, planeta, region, towar, kategoria, kierunek, stawka, budzet_kr, limit_kr, zgoda, waznosc_dni, dni, powod}
//   mg_przepis_zakoncz    POST {id, powod}
//   mg_licencja_decyzja   POST {id, decyzja: aktywna|odrzucona|cofnieta, powod}

const POL_RODZAJE = ['clo' => 'Cło', 'dotacja' => 'Dotacja', 'licencja' => 'Licencja', 'blokada' => 'Blokada'];
const POL_KARA_UDZIAL = 0.1;   // kara za kurs bez licencji: część opłaty za licencję…
const POL_KARA_MIN = 500;      // …ale nie mniej niż tyle kr
const POL_WSTECZ_S = 90 * 86400; // zakończone przepisy jeszcze potrzebne do zaległych rozliczeń

function pol_przepisy(bool $odNowa = false): array
{
    static $w = null;
    if ($odNowa) $w = null;
    if ($w !== null) return $w;
    $w = [];
    $q = polaczenie_bazy()->prepare('SELECT g.*, p.nazwa AS planeta FROM gosp_przepisy g LEFT JOIN mapa_planety p ON p.id = g.planeta_id WHERE g.do_s IS NULL OR g.do_s > ? ORDER BY g.id');
    $q->execute([czas_teraz() - POL_WSTECZ_S]);
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        foreach (['id', 'od_s', 'wyplacono_kr', 'zgoda'] as $k) $r[$k] = (int) $r[$k];
        foreach (['planeta_id', 'region', 'do_s', 'budzet_kr', 'limit_kr', 'waznosc_dni'] as $k) $r[$k] = $r[$k] === null ? null : (int) $r[$k];
        $r['stawka'] = (float) $r['stawka'];
        $w[$r['id']] = $r;
    }
    return $w;
}

function pol_trwa(array $r, int $t): bool
{
    return $r['od_s'] <= $t && ($r['do_s'] === null || $r['do_s'] > $t);
}

// $p: ['id', 'region'] planety.
function pol_obszar(array $r, array $p): bool
{
    if ($r['planeta_id'] !== null) return $r['planeta_id'] === $p['id'];
    return $r['region'] === null || $r['region'] === $p['region'];
}

function pol_towar(array $r, string $towar): bool
{
    if ($r['towar'] !== null) return $r['towar'] === $towar;
    if ($r['kategoria'] === null) return true;
    gosp_wymagaj('rynek');
    return (rynek_towary()[$towar]['kategoria'] ?? null) === $r['kategoria'];
}

function pol_planeta(string $nazwa): array
{
    gosp_wymagaj('rynek');
    return rynek_planeta_mapy($nazwa) ?? ['id' => 0, 'nazwa' => $nazwa, 'region' => -1];
}

// Koniec blokady planety, która trwa w chwili $t (null — planeta otwarta). Nakładające się blokady liczą się jako jedna.
function pol_blokada(string $planeta, int $t): ?int
{
    $p = null;
    $koniec = null;
    do {
        $dalej = false;
        foreach (pol_przepisy() as $r) {
            if ($r['rodzaj'] !== 'blokada' || $r['do_s'] === null || !pol_trwa($r, $koniec ?? $t)) continue;
            if (!pol_obszar($r, $p ??= pol_planeta($planeta))) continue;
            $koniec = $r['do_s'];
            $dalej = true;
        }
    } while ($dalej);
    return $koniec;
}

// ---------- licencje ----------

function pol_licencje_firmy(string $fid): array
{
    static $pamiec = [];
    if (!isset($pamiec[$fid])) {
        $q = polaczenie_bazy()->prepare("SELECT przepis_id, od_s, do_s FROM gosp_licencje WHERE firma_id = ? AND status = 'aktywna'");
        $q->execute([$fid]);
        $pamiec[$fid] = $q->fetchAll(PDO::FETCH_ASSOC);
    }
    return $pamiec[$fid];
}

function pol_licencja_jest(string $fid, int $przepis, int $t): bool
{
    foreach (pol_licencje_firmy($fid) as $l) if ((int) $l['przepis_id'] === $przepis && ($l['do_s'] === null || (int) $l['do_s'] > $t)) return true;
    return false;
}

// Pierwsza licencja, której firmie brakuje na przewóz towaru z $a na $b (null — wolno).
function pol_brak_licencji(string $fid, string $a, string $b, string $towar, int $t): ?array
{
    foreach (pol_przepisy() as $r) {
        if ($r['rodzaj'] !== 'licencja' || !pol_trwa($r, $t) || !pol_towar($r, $towar)) continue;
        if (!pol_obszar($r, pol_planeta($a)) && !pol_obszar($r, pol_planeta($b))) continue;
        if (!pol_licencja_jest($fid, $r['id'], $t)) return $r;
    }
    return null;
}

// Dlaczego trasa nie może ruszyć (null — może). $nogi: [[z, na, towar], ...].
function pol_odmowa_trasy(string $fid, array $nogi): ?string
{
    $t = czas_teraz();
    foreach ($nogi as [$a, $b, $towar]) {
        foreach ([$a, $b] as $p) if ($do = pol_blokada($p, $t)) return "Imperium blokuje {$p} do " . sl_data_gry($do) . '. Trasa ruszy po zniesieniu blokady.';
        if ($r = pol_brak_licencji($fid, $a, $b, $towar, $t)) return "Potrzebna licencja: {$r['nazwa']}. Kupisz ją w panelu firmy, w zakładce Licencje.";
    }
    return null;
}

// ---------- kurs ----------

// Stawki cła i dotacji na tonę dla nogi (projektant tras, okno statku).
function pol_wycena(string $fid, array $n, float $cA, float $cB, int $t): array
{
    [$a, $b] = [pol_planeta((string) $n['a_nazwa']), pol_planeta((string) $n['b_nazwa'])];
    $towar = (string) $n['towar'];
    $clo = $dotacja = 0.0;
    foreach (pol_przepisy() as $r) {
        if (!pol_trwa($r, $t) || !pol_towar($r, $towar)) continue;
        if ($r['rodzaj'] === 'clo' && !in_array($n['tryb'], ['fracht', 'kontrakt'], true)) {
            if ($r['kierunek'] === 'przywoz' && pol_obszar($r, $b)) $clo += $cB * $r['stawka'] / 100;
            if ($r['kierunek'] === 'wywoz' && pol_obszar($r, $a)) $clo += $cA * $r['stawka'] / 100;
        } elseif ($r['rodzaj'] === 'dotacja' && pol_obszar($r, $b) && !pol_obszar($r, $a) && $r['wyplacono_kr'] < (int) $r['budzet_kr']) $dotacja += $r['stawka'];
    }
    $brak = $fid !== '' ? pol_brak_licencji($fid, (string) $n['a_nazwa'], (string) $n['b_nazwa'], $towar, $t) : null;
    return ['clo_kr_t' => round($clo, 4), 'dotacja_kr_t' => round($dotacja, 4), 'licencja' => $brak['nazwa'] ?? null,
        'blokady' => array_values(array_filter(array_map(fn($p) => ($do = pol_blokada((string) $p, $t)) ? ['planeta' => $p, 'do_s' => $do] : null, [$n['a_nazwa'], $n['b_nazwa']])))];
}

// Cła, dotacje i kary rozliczanego kursu, w transakcji ttd_rozlicz. Zwraca ['clo', 'dotacja', 'kara', 'uwaga'].
function pol_kurs(array $firma, array $n, float $zaladowane, float $przewiezione, float $cA, float $cB, int $tk): array
{
    $w = ['clo' => 0, 'dotacja' => 0, 'kara' => 0, 'uwaga' => null];
    if ($zaladowane <= 0 || !pol_przepisy()) return $w;
    [$a, $b] = [pol_planeta((string) $n['a_nazwa']), pol_planeta((string) $n['b_nazwa'])];
    $towar = (string) $n['towar'];
    $clo = 0.0;
    foreach (pol_przepisy() as $r) {
        if (!pol_trwa($r, $tk) || !pol_towar($r, $towar)) continue;
        if ($r['rodzaj'] === 'clo' && !in_array($n['tryb'], ['fracht', 'kontrakt'], true)) {
            if ($r['kierunek'] === 'przywoz' && pol_obszar($r, $b)) $clo += $przewiezione * $cB * $r['stawka'] / 100;
            if ($r['kierunek'] === 'wywoz' && pol_obszar($r, $a)) $clo += $zaladowane * $cA * $r['stawka'] / 100;
        } elseif ($r['rodzaj'] === 'dotacja') $w['dotacja'] += pol_dotacja($r, $firma, pol_obszar($r, $a), pol_obszar($r, $b), $zaladowane, $przewiezione);
    }
    $w['clo'] = (int) round($clo);
    if ($r = pol_brak_licencji((string) $firma['id'], (string) $n['a_nazwa'], (string) $n['b_nazwa'], $towar, $tk)) $w['kara'] = max(POL_KARA_MIN, (int) round($r['stawka'] * POL_KARA_UDZIAL));
    $kr = fn(int $x) => number_format($x, 0, ',', ' ') . ' kr';
    $w['uwaga'] = implode('. ', array_filter([$w['clo'] ? 'Cło ' . $kr($w['clo']) : null, $w['dotacja'] ? 'Dotacja ' . $kr($w['dotacja']) : null, $w['kara'] ? 'Kara za brak licencji ' . $kr($w['kara']) : null])) ?: null;
    return $w;
}

function pol_grupa(array $firma): string
{
    foreach ($firma['czlonkowie'] ?? [] as $c) if (($c['rola'] ?? '') === 'wlasciciel') return 'u:' . $c['uid'];
    return 'f:' . $firma['id'];
}

function pol_dotacja(array $r, array $firma, bool $zObszaru, bool $naObszar, float $zaladowane, float $przewiezione): int
{
    if ($zObszaru === $naObszar) return 0; // przewóz wewnątrz obszaru albo całkiem poza nim
    $db = polaczenie_bazy();
    $grupa = pol_grupa($firma);
    $q = $db->prepare('SELECT wyplacono_kr, budzet_kr FROM gosp_przepisy WHERE id = ? FOR UPDATE');
    $q->execute([$r['id']]);
    [$wyplacono, $budzet] = array_map('intval', $q->fetch(PDO::FETCH_NUM));
    $q = $db->prepare('SELECT dostarczono, wywieziono, oplacono, wyplacono_kr FROM gosp_dotacje_salda WHERE przepis_id = ? AND grupa = ? FOR UPDATE');
    $q->execute([$r['id'], $grupa]);
    $s = array_map('floatval', $q->fetch(PDO::FETCH_ASSOC) ?: ['dostarczono' => 0, 'wywieziono' => 0, 'oplacono' => 0, 'wyplacono_kr' => 0]);
    $kwota = 0;
    if ($zObszaru) $s['wywieziono'] += $zaladowane;
    else {
        $s['dostarczono'] += $przewiezione;
        $tony = max(0.0, min($przewiezione, $s['dostarczono'] - $s['wywieziono'] - $s['oplacono']));
        $kwota = max(0, (int) min(round($tony * $r['stawka']), $budzet - $wyplacono, $r['limit_kr'] === null ? PHP_INT_MAX : $r['limit_kr'] - $s['wyplacono_kr']));
        if ($kwota) { $s['oplacono'] += $tony; $s['wyplacono_kr'] += $kwota; }
    }
    $db->prepare('INSERT INTO gosp_dotacje_salda (przepis_id, grupa, dostarczono, wywieziono, oplacono, wyplacono_kr) VALUES (?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE dostarczono = VALUES(dostarczono), wywieziono = VALUES(wywieziono), oplacono = VALUES(oplacono), wyplacono_kr = VALUES(wyplacono_kr)')
        ->execute([$r['id'], $grupa, $s['dostarczono'], $s['wywieziono'], $s['oplacono'], (int) $s['wyplacono_kr']]);
    if ($kwota) $db->prepare('UPDATE gosp_przepisy SET wyplacono_kr = wyplacono_kr + ? WHERE id = ?')->execute([$kwota, $r['id']]);
    return $kwota;
}

// ---------- panele ----------

function pol_opis(array $r, int $t): array
{
    gosp_wymagaj('rynek');
    return ['id' => $r['id'], 'rodzaj' => $r['rodzaj'], 'nazwa' => $r['nazwa'], 'opis' => $r['opis'], 'planeta' => $r['planeta'], 'region' => $r['region'],
        'towar' => $r['towar'], 'towar_nazwa' => $r['towar'] === null ? null : rynek_towary()[$r['towar']]['nazwa'] ?? $r['towar'], 'kategoria' => $r['kategoria'], 'kierunek' => $r['kierunek'],
        'stawka' => $r['stawka'], 'budzet_kr' => $r['budzet_kr'], 'zostalo_kr' => $r['budzet_kr'] === null ? null : max(0, $r['budzet_kr'] - $r['wyplacono_kr']), 'limit_kr' => $r['limit_kr'],
        'zgoda' => (bool) $r['zgoda'], 'waznosc_dni' => $r['waznosc_dni'], 'od_s' => $r['od_s'], 'do_s' => $r['do_s'], 'trwa' => pol_trwa($r, $t)];
}

function pol_stan_gracza(array $u, array $firmy): array
{
    $t = czas_teraz();
    $w = [];
    foreach (pol_przepisy() as $r) {
        if (!pol_trwa($r, $t) || ($r['planeta_id'] !== null && !mapa_planeta_widoczna($r['planeta_id'], $u))) continue;
        if ($r['rodzaj'] === 'dotacja' && $r['wyplacono_kr'] >= (int) $r['budzet_kr']) continue;
        $w[] = pol_opis($r, $t);
    }
    $licencje = [];
    if ($firmy) {
        $q = polaczenie_bazy()->prepare('SELECT id, przepis_id, firma_id, status, do_s, powod FROM gosp_licencje WHERE firma_id IN (' . implode(',', array_fill(0, count($firmy), '?')) . ') ORDER BY id');
        $q->execute(array_map('strval', array_keys($firmy)));
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $l) {
            if ($l['status'] === 'aktywna' && $l['do_s'] !== null && (int) $l['do_s'] <= $t) $l['status'] = 'wygasla';
            $licencje[] = ['id' => (int) $l['id'], 'przepis_id' => (int) $l['przepis_id'], 'firma_id' => $l['firma_id'], 'status' => $l['status'], 'do_s' => $l['do_s'] === null ? null : (int) $l['do_s'], 'powod' => $l['powod']];
        }
    }
    return ['gotowe' => true, 'przepisy' => $w, 'licencje' => $licencje];
}

function pol_stan_mg(): array
{
    gosp_wymagaj('rynek');
    $t = czas_teraz();
    $firmy = array_column(wczytaj('firmy', firmy_puste())['firmy'] ?? [], 'nazwa', 'id');
    $licencje = array_map(fn($l) => ['id' => (int) $l['id'], 'nazwa' => $l['nazwa'], 'firma' => $firmy[$l['firma_id']] ?? '?', 'status' => $l['status'], 'oplata_kr' => (int) $l['oplata_kr'],
        'od_s' => (int) $l['od_s'], 'do_s' => $l['do_s'] === null ? null : (int) $l['do_s'], 'powod' => $l['powod']],
        polaczenie_bazy()->query("SELECT l.*, g.nazwa FROM gosp_licencje l JOIN gosp_przepisy g ON g.id = l.przepis_id ORDER BY (l.status = 'wniosek') DESC, l.id DESC LIMIT 100")->fetchAll(PDO::FETCH_ASSOC));
    $towary = [];
    foreach (rynek_towary() as $kod => $x) $towary[] = ['kod' => $kod, 'nazwa' => $x['nazwa']];
    usort($towary, fn($a, $b) => strcmp($a['nazwa'], $b['nazwa']));
    $kategorie = array_values(array_unique(array_column(rynek_towary(), 'kategoria')));
    sort($kategorie);
    return ['gotowe' => true, 'przepisy' => array_reverse(array_map(fn($r) => pol_opis($r, $t), array_values(pol_przepisy(true)))), 'licencje' => $licencje, 'towary' => $towary, 'kategorie' => $kategorie];
}

// Firmy, których trasy obejmuje przepis: dostają wiadomość o jego wprowadzeniu i zniesieniu.
function pol_powiadom(array $r, string $tytul, string $tresc): void
{
    gosp_wymagaj('rynek');
    $firmy = [];
    foreach (polaczenie_bazy()->query("SELECT t.firma_id, t.towar, t.p_towar, pa.id AS a, pa.region AS ra, pb.id AS b, pb.region AS rb FROM ttd_trasy t
        JOIN mapa_planety pa ON pa.id = t.planeta_a JOIN mapa_planety pb ON pb.id = t.planeta_b WHERE t.status = 'aktywna'")->fetchAll(PDO::FETCH_ASSOC) as $x) {
        if (!pol_obszar($r, ['id' => (int) $x['a'], 'region' => (int) $x['ra']]) && !pol_obszar($r, ['id' => (int) $x['b'], 'region' => (int) $x['rb']])) continue;
        if ($r['rodzaj'] === 'blokada' || pol_towar($r, (string) $x['towar']) || ($x['p_towar'] && pol_towar($r, (string) $x['p_towar']))) $firmy[(string) $x['firma_id']] = true;
    }
    foreach (array_keys($firmy) as $fid) ttd_powiadom_firme((string) $fid, $r['rodzaj'] === 'blokada' ? 'alarm' : 'ttd', $tytul, $tresc);
}

// Kiedy statek naprawdę dotrze na A: dolot z innego portu albo pusty powrót z B mógł się jeszcze nie skończyć.
function pol_przylot(array $x, int $t): int
{
    $od = null;
    $skad = ['x' => $x['bx'], 'y' => $x['by_']];
    if (!empty($x['dolot_z']) && !empty($x['dolot_od_s'])) {
        $q = polaczenie_bazy()->prepare('SELECT x, y FROM mapa_planety WHERE nazwa = ? LIMIT 1');
        $q->execute([$x['dolot_z']]);
        $skad = $q->fetch(PDO::FETCH_ASSOC) ?: $skad;
        $od = (int) $x['dolot_od_s'];
    } elseif (!ttd_powrot($x) && !empty($x['ostatni_kurs_s'])) $od = (int) $x['ostatni_kurs_s'];
    if ($od === null) return $t;
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) if ((string) $f['id'] === (string) $x['firma_id']) $statek = ttd_statek_firmy($f, (string) $x['statek_id']);
    $kapitan = ttd_kapitanowie_dostepni() ? ttd_kapitan_statku((string) $x['firma_id'], (string) $x['statek_id']) : null;
    return max($t, $od + ttd_czasy(ttd_odl($skad, ['x' => $x['ax'], 'y' => $x['ay']]), (float) ($statek['hipernaped'] ?? 2), $kapitan['bonusy'] ?? null)['lot_s']);
}

function pol_przesun_start(array $r, int $t): void
{
    $db = polaczenie_bazy();
    $q = $db->prepare("SELECT t.id, p.id AS p, p.region, p.nazwa FROM ttd_trasy t JOIN mapa_planety p ON p.id = t.planeta_a WHERE t.status = 'aktywna' AND t.start_s > ? AND t.start_s < ? FOR UPDATE");
    $q->execute([$t, $r['do_s']]);
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $x) {
        if (!pol_obszar($r, ['id' => (int) $x['p'], 'region' => (int) $x['region']])) continue;
        ttd_piraci_odwolaj((int) $x['id'], $t);
        $db->prepare('UPDATE ttd_trasy SET start_s = ?, komunikat = ? WHERE id = ?')
            ->execute([$r['do_s'], "Blokada: {$x['nazwa']} nie przyjmuje statków do " . sl_data_gry($r['do_s']) . '. Załadunek ruszy po blokadzie.', (int) $x['id']]);
    }
}

function pol_nowy(array $u, array $w): int
{
    $powod = gosp_powod();
    $tekst = fn(string $k, int $maks) => mb_substr(trim(is_scalar($w[$k] ?? null) ? (string) $w[$k] : ''), 0, $maks);
    $rodzaj = $tekst('rodzaj', 12);
    if (!isset(POL_RODZAJE[$rodzaj])) blad('Nieznany rodzaj przepisu.');
    $nazwa = $tekst('nazwa', 120);
    if (mb_strlen($nazwa) < 3) blad('Podaj nazwę przepisu (co najmniej 3 znaki).');
    $t = czas_teraz();
    $r = ['rodzaj' => $rodzaj, 'nazwa' => $nazwa, 'opis' => $tekst('opis', 500), 'planeta_id' => null, 'region' => null, 'towar' => null, 'kategoria' => null, 'kierunek' => null,
        'stawka' => 0.0, 'budzet_kr' => null, 'limit_kr' => null, 'zgoda' => 0, 'waznosc_dni' => null, 'od_s' => $t, 'do_s' => null];
    switch ($tekst('obszar', 10)) {
        case 'planeta': $r['planeta_id'] = (rynek_planeta_mapy($tekst('planeta', 160)) ?? blad('Nie ma takiej planety.', 404))['id']; break;
        case 'region': $r['region'] = (int) (rynek_liczba($w['region'] ?? null, 0, 9, 'Region') ?? blad('Wybierz region.')); break;
        case 'galaktyka': break;
        default: blad('Wybierz obszar.');
    }
    if ($rodzaj !== 'blokada') {
        if (($towar = $tekst('towar', 40)) !== '') $r['towar'] = isset(rynek_towary()[$towar]) ? $towar : blad('Nie ma takiego towaru.', 404);
        elseif (($kat = $tekst('kategoria', 40)) !== '') $r['kategoria'] = in_array($kat, array_column(rynek_towary(), 'kategoria'), true) ? $kat : blad('Nie ma takiej kategorii.', 404);
    }
    $dni = rynek_liczba($w['dni'] ?? null, 0.1, 3680, 'Czas trwania');
    if ($dni !== null) $r['do_s'] = $t + (int) round($dni * 86400);
    if ($rodzaj === 'clo') {
        $r['kierunek'] = in_array($w['kierunek'] ?? '', ['przywoz', 'wywoz'], true) ? $w['kierunek'] : blad('Wybierz kierunek cła.');
        $r['stawka'] = rynek_liczba($w['stawka'] ?? null, 0.001, 100, 'Stawka cła') ?? blad('Podaj stawkę cła.');
    } elseif ($rodzaj === 'dotacja') {
        if ($r['planeta_id'] === null && $r['region'] === null) blad('Dotacja musi wskazywać planetę albo region.');
        if ($r['towar'] === null && $r['kategoria'] === null) blad('Dotacja musi wskazywać towar albo kategorię.');
        $r['stawka'] = rynek_liczba($w['stawka'] ?? null, 0.01, 1e7, 'Stawka dotacji') ?? blad('Podaj stawkę dotacji.');
        $r['budzet_kr'] = (int) (rynek_liczba($w['budzet_kr'] ?? null, 1, 1e12, 'Budżet') ?? blad('Podaj budżet dotacji.'));
        $limit = rynek_liczba($w['limit_kr'] ?? null, 1, 1e12, 'Limit na gracza');
        if ($limit !== null) $r['limit_kr'] = (int) $limit;
    } elseif ($rodzaj === 'licencja') {
        if ($r['towar'] === null && $r['kategoria'] === null) blad('Licencja musi wskazywać towar albo kategorię.');
        $r['stawka'] = (float) (rynek_liczba($w['stawka'] ?? null, 0, 1e9, 'Opłata') ?? 0);
        $r['zgoda'] = empty($w['zgoda']) ? 0 : 1;
        $waznosc = rynek_liczba($w['waznosc_dni'] ?? null, 1, 3680, 'Ważność licencji');
        if ($waznosc !== null) $r['waznosc_dni'] = (int) $waznosc;
    } else {
        if ($r['planeta_id'] === null && $r['region'] === null) blad('Blokada musi wskazywać planetę albo region.');
        if ($r['do_s'] === null) blad('Podaj, ile dni potrwa blokada.');
    }
    $db = polaczenie_bazy();
    $db->beginTransaction();
    try {
        $db->prepare('INSERT INTO gosp_przepisy (' . implode(', ', array_keys($r)) . ', autor) VALUES (' . implode(',', array_fill(0, count($r) + 1, '?')) . ')')->execute([...array_values($r), (string) $u['login']]);
        $id = (int) $db->lastInsertId();
        gosp_mg_zapisz($u, 'mg_przepis_nowy', 'przepis', (string) $id, $powod, null, $r);
        // Statki lecące po ładunek na zablokowaną planetę zaczną załadunek po blokadzie.
        if ($rodzaj === 'blokada') pol_przesun_start($r, $t);
        $db->commit();
    } catch (Throwable $e) { if ($db->inTransaction()) $db->rollBack(); throw $e; }
    $nowy = pol_przepisy(true)[$id];
    pol_powiadom($nowy, POL_RODZAJE[$rodzaj] . ': ' . $nazwa, $r['opis'] !== '' ? $r['opis'] : 'Nowy przepis Imperium dotyczy waszych tras. Szczegóły są w oknie planety na mapie.');
    return $id;
}

function pol_zakoncz(array $u, array $w): void
{
    $powod = gosp_powod();
    $t = czas_teraz();
    $r = pol_przepisy()[(int) ($w['id'] ?? 0)] ?? null;
    if (!$r || ($r['do_s'] !== null && $r['do_s'] <= $t)) blad('Ten przepis już nie obowiązuje.', 404);
    $db = polaczenie_bazy();
    $db->beginTransaction();
    try {
        $db->prepare('UPDATE gosp_przepisy SET do_s = ? WHERE id = ?')->execute([$t, $r['id']]);
        gosp_mg_zapisz($u, 'mg_przepis_zakoncz', 'przepis', (string) $r['id'], $powod, ['do_s' => $r['do_s']], ['do_s' => $t]);
        pol_przepisy(true);
        // Statki czekające na koniec blokady na załadunek (start_s = koniec blokady) ruszają od razu.
        if ($r['rodzaj'] === 'blokada') {
            $q = $db->prepare("SELECT t.*, pa.id AS pa, pa.region, pa.nazwa AS a_nazwa, pa.x AS ax, pa.y AS ay, pb.nazwa AS b_nazwa, pb.x AS bx, pb.y AS by_ FROM ttd_trasy t
                JOIN mapa_planety pa ON pa.id = t.planeta_a JOIN mapa_planety pb ON pb.id = t.planeta_b WHERE t.status = 'aktywna' AND t.start_s = ? FOR UPDATE");
            $q->execute([$r['do_s']]);
            foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $x) {
                if (!pol_obszar($r, ['id' => (int) $x['pa'], 'region' => (int) $x['region']])) continue;
                ttd_piraci_odwolaj((int) $x['id'], $t);
                $db->prepare('UPDATE ttd_trasy SET start_s = ?, komunikat = NULL WHERE id = ?')->execute([pol_blokada((string) $x['a_nazwa'], $t) ?? pol_przylot($x, $t), (int) $x['id']]);
            }
        }
        $db->commit();
    } catch (Throwable $e) { if ($db->inTransaction()) $db->rollBack(); throw $e; }
    pol_powiadom($r, 'Koniec: ' . $r['nazwa'], 'Przepis Imperium przestał obowiązywać.');
}

function pol_wniosek(array $u, array $w): void
{
    $firmy = ttd_moje_firmy($u);
    $fid = is_scalar($w['firma_id'] ?? null) ? (string) $w['firma_id'] : '';
    if (!isset($firmy[$fid])) blad('Nie zarządzasz tą firmą.', 403);
    $t = czas_teraz();
    $r = pol_przepisy()[(int) ($w['przepis_id'] ?? 0)] ?? null;
    if (!$r || $r['rodzaj'] !== 'licencja' || !pol_trwa($r, $t) || ($r['planeta_id'] !== null && !mapa_planeta_widoczna($r['planeta_id'], $u))) blad('Nie ma takiej licencji.', 404);
    ttd_rozlicz(); // kursy do teraz jeszcze bez licencji
    $nazwy = bank_wlasciciele();
    $db = polaczenie_bazy();
    $odmowa = null;
    $db->beginTransaction();
    try {
        // Blokada przepisu szereguje dwa jednoczesne wnioski tej samej firmy.
        $db->prepare('SELECT id FROM gosp_przepisy WHERE id = ? FOR UPDATE')->execute([$r['id']]);
        $q = $db->prepare("SELECT status FROM gosp_licencje WHERE firma_id = ? AND przepis_id = ? AND (status = 'wniosek' OR (status = 'aktywna' AND (do_s IS NULL OR do_s > ?))) LIMIT 1");
        $q->execute([$fid, $r['id'], $t]);
        $jest = $q->fetchColumn();
        $oplata = (int) round($r['stawka']);
        if ($jest) $odmowa = $jest === 'wniosek' ? 'Wniosek tej firmy czeka już na decyzję.' : 'Ta firma ma już tę licencję.';
        elseif ($oplata && bank_zmien(fn(&$bank) => bank_obciaz($bank, 'f:' . $fid, $oplata, 'Biuro Licencji Imperium', 'Licencja: ' . $r['nazwa'], $nazwy, ['tryb' => 'zakup', 'rodzaj' => 'inwestycja'])) !== 'ok')
            $odmowa = 'Na rachunku firmy brakuje środków (opłata: ' . number_format($oplata, 0, ',', ' ') . ' kr).';
        else $db->prepare('INSERT INTO gosp_licencje (przepis_id, firma_id, status, oplata_kr, od_s, do_s) VALUES (?,?,?,?,?,?)')
            ->execute([$r['id'], $fid, $r['zgoda'] ? 'wniosek' : 'aktywna', $oplata, $t, $r['zgoda'] || $r['waznosc_dni'] === null ? null : $t + $r['waznosc_dni'] * 86400]);
        if ($odmowa === null) $db->commit(); else $db->rollBack();
    } catch (Throwable $e) { if ($db->inTransaction()) $db->rollBack(); throw $e; }
    if ($odmowa !== null) blad($odmowa, 409);
}

function pol_decyzja(array $u, array $w): void
{
    $powod = gosp_powod();
    $decyzja = is_scalar($w['decyzja'] ?? null) ? (string) $w['decyzja'] : '';
    if (!in_array($decyzja, ['aktywna', 'odrzucona', 'cofnieta'], true)) blad('Nieznana decyzja.');
    ttd_rozlicz();
    $t = czas_teraz();
    $nazwy = bank_wlasciciele();
    $db = polaczenie_bazy();
    $odmowa = null;
    $db->beginTransaction();
    try {
        $q = $db->prepare('SELECT l.*, g.nazwa, g.waznosc_dni FROM gosp_licencje l JOIN gosp_przepisy g ON g.id = l.przepis_id WHERE l.id = ? FOR UPDATE');
        $q->execute([(int) ($w['id'] ?? 0)]);
        $l = $q->fetch(PDO::FETCH_ASSOC);
        if (!$l) $odmowa = 'Nie ma takiej licencji.';
        elseif ($l['status'] !== ($decyzja === 'cofnieta' ? 'aktywna' : 'wniosek')) $odmowa = 'Ta licencja ma już inny stan. Odśwież listę.';
        else {
            $db->prepare('UPDATE gosp_licencje SET status = ?, od_s = ?, do_s = ?, powod = ? WHERE id = ?')
                ->execute([$decyzja, $decyzja === 'aktywna' ? $t : $l['od_s'], $decyzja === 'aktywna' ? ($l['waznosc_dni'] === null ? null : $t + (int) $l['waznosc_dni'] * 86400) : ($decyzja === 'cofnieta' ? $t : null), $powod, (int) $l['id']]);
            if ($decyzja === 'odrzucona' && (int) $l['oplata_kr']) bank_zmien(fn(&$bank) => bank_uznaj($bank, 'f:' . $l['firma_id'], (int) $l['oplata_kr'], 'Biuro Licencji Imperium', 'Zwrot opłaty: ' . $l['nazwa'], $nazwy, ['rodzaj' => 'zwrot']));
            gosp_mg_zapisz($u, 'mg_licencja_decyzja', 'licencja', (string) $l['id'], $powod, ['status' => $l['status']], ['status' => $decyzja]);
        }
        if ($odmowa === null) $db->commit(); else $db->rollBack();
    } catch (Throwable $e) { if ($db->inTransaction()) $db->rollBack(); throw $e; }
    if ($odmowa !== null) blad($odmowa, 409);
    ttd_powiadom_firme((string) $l['firma_id'], $decyzja === 'aktywna' ? 'ttd' : 'alarm', 'Licencja: ' . $l['nazwa'],
        ['aktywna' => 'Imperium przyznało licencję.', 'odrzucona' => 'Imperium odrzuciło wniosek i zwróciło opłatę. Powód: ' . $powod, 'cofnieta' => 'Imperium cofnęło licencję. Powód: ' . $powod][$decyzja]);
}

function obsluz_gosp_polityka(string $akcja, bool $post): void
{
    $u = str_starts_with($akcja, 'mg_') ? wymagaj_mg() : wymagaj_logowania();
    if ($post !== in_array($akcja, ['licencja_wniosek', 'mg_przepis_nowy', 'mg_przepis_zakoncz', 'mg_licencja_decyzja'], true)) blad('Zła metoda.', 405);
    gosp_wymagaj('gosp_rdzen');
    gosp_wymagaj('rynek');
    if (!ttd_polityka()) {
        if (!$post) odpowiedz(['gotowe' => false, 'przepisy' => [], 'licencje' => []]);
        blad('Brak aktualizacji SQL: polityka gospodarcza (113).');
    }
    $w = $post ? wejscie() : $_GET;
    switch ($akcja) {
        case 'polityka':
            odpowiedz(pol_stan_gracza($u, ttd_moje_firmy($u)));

        case 'licencja_wniosek':
            pol_wniosek($u, $w);
            odpowiedz(['ok' => true, 'firmy' => ttd_firmy_stan($u)] + pol_stan_gracza($u, ttd_moje_firmy($u)));

        case 'mg_polityka':
            odpowiedz(pol_stan_mg());

        case 'mg_przepis_nowy':
            ttd_rozlicz(); // kursy do teraz po dawnych przepisach
            odpowiedz(['ok' => true, 'id' => pol_nowy($u, $w)]);

        case 'mg_przepis_zakoncz':
            ttd_rozlicz();
            pol_zakoncz($u, $w);
            odpowiedz(['ok' => true]);

        case 'mg_licencja_decyzja':
            pol_decyzja($u, $w);
            odpowiedz(['ok' => true]);
    }
    blad('Nieznana akcja polityki.', 404);
}
