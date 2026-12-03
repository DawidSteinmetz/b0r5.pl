<?php
// Oddziały desantu: rozkazy, porucznicy, obóz i ostrzeżenie przed odlotem okrętu (narzedzia/planety/MECHANIKA.md 27,
// migracja 127). Akcje obsługuje api/desant.php.
//
//   POST api/?a=desant_rozkaz {id, rodzaj, x?, y?, trasa?, pas?}   rozkaz dla oddziału jednego Sentinela
//   POST api/?a=desant_porucznik {id, login}                       kapitan oddaje oddział graczowi (pusty login: odwołuje)
//
// Każdy Sentinel to osobny oddział. Serwer zapisuje rozkaz, trasę i czasy, a miejsce i stan oddziału zawsze z nich wynikają,
// więc oddział działa bez otwartej konsoli i tak samo dla wszystkich. Trasę po terenie liczy przeglądarka (serwer nie zna
// terenu). Serwer sprawdza jej odstępy i długość oraz sam liczy czas marszu.

declare(strict_types=1);

const ODDZIAL_ROZKAZY = ['marsz', 'przeczesz', 'kordon', 'obrona', 'kryj', 'skan', 'baza', 'powrot'];      // „stoj” tylko przerywa
const ODDZIAL_IDZIE = ['marsz', 'przeczesz', 'kordon', 'powrot'];
const ODDZIAL_TRZYMA = ['kordon', 'obrona', 'kryj'];  // po zajęciu pozycji trzymane do nowego rozkazu, póki jest łączność
const ODDZIAL_NARADA_S = 20;
const ODDZIAL_V_MARSZ = 2.8;                        // m/s, średnio z terenem
const ODDZIAL_V_PRZECZES = 1.8;
// baza: rozstawienie obozu z nadajnikiem dalekiego zasięgu (maszt, antena, generator) trwa 20 minut
const ODDZIAL_ZADANIE_S = ['marsz' => 10, 'przeczesz' => 5, 'kordon' => 60, 'obrona' => 60, 'kryj' => 40, 'skan' => 20, 'baza' => 1200, 'powrot' => 10];
const ODDZIAL_ODCINEK_M = 100.0;                    // największy odstęp punktów trasy
const ODDZIAL_TRASA_M = 12000.0;
const ODDZIAL_PRZY_PROMIE_M = 60.0;                 // tak blisko promu oddział może wejść na pokład

function oddzialy_dostepne(): bool
{
    static $jest = null;
    if ($jest === null) {
        try {
            polaczenie_bazy()->query('SELECT porucznik_login FROM desanty LIMIT 0');
            polaczenie_bazy()->query('SELECT przerwano_utc FROM desanty_rozkazy LIMIT 0');
            $jest = true;
        } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// ---------- miejsce i stan z czasu ----------

function oddzial_dlugosc(array $punkty, float $obwod = 0.0): float
{
    $s = 0.0;
    for ($i = 1; $i < count($punkty); $i++) $s += oddzial_odleglosc($punkty[$i - 1], $punkty[$i], $obwod);
    return $s;
}

// Odległość dwóch punktów; mapa zawija się na wschód i zachód co $obwod metrów (0: bez zawijania).
function oddzial_odleglosc(array $a, array $b, float $obwod = 0.0): float
{
    $dx = abs($a[0] - $b[0]);
    if ($obwod > 0) $dx = min($dx, abs($obwod - $dx));
    return hypot($dx, $a[1] - $b[1]);
}

// Punkt na łamanej po przejściu ułamka $f jej długości.
function oddzial_na_trasie(array $punkty, float $f): array
{
    $cel = oddzial_dlugosc($punkty) * max(0.0, min(1.0, $f));
    for ($i = 1; $i < count($punkty); $i++) {
        $d = oddzial_odleglosc($punkty[$i - 1], $punkty[$i]);
        if ($d > 0 && $cel <= $d) {
            $u = $cel / $d;
            return [$punkty[$i - 1][0] + ($punkty[$i][0] - $punkty[$i - 1][0]) * $u, $punkty[$i - 1][1] + ($punkty[$i][1] - $punkty[$i - 1][1]) * $u];
        }
        $cel -= $d;
    }
    return $punkty[count($punkty) - 1];
}

function oddzial_ostatni_rozkaz(int $desantId): ?array
{
    $q = polaczenie_bazy()->prepare('SELECT * FROM desanty_rozkazy WHERE desant_id=? ORDER BY id DESC LIMIT 1');
    $q->execute([$desantId]);
    return $q->fetch(PDO::FETCH_ASSOC) ?: null;
}

// Rozkaz z bazy w chwili $t: {start, trasa, pas, od, narada_do, marsz_do, do, koniec, faza, x, y}. faza: narada, marsz, zadanie, koniec.
function oddzial_przebieg(array $r, int $t): array
{
    $tr = json_decode((string) $r['trasa'], true) ?: [];
    $start = [(float) $r['start_x'], (float) $r['start_y']];
    $trasa = array_merge([$start], $tr['m'] ?? []);
    $pas = array_merge([$trasa[count($trasa) - 1]], $tr['p'] ?? []);
    $od = czas_z_utc($r['wydano_utc']);
    $naradaDo = $od + (int) $r['narada_s']; $marszDo = $naradaDo + (int) $r['marsz_s']; $do = $marszDo + (int) $r['zadanie_s'];
    $koniec = $r['przerwano_utc'] === null ? $do : min($do, czas_z_utc($r['przerwano_utc']));
    $c = min($t, $koniec);                                   // przerwany rozkaz zostawia oddział tam, gdzie wtedy był
    [$faza, $p] = match (true) {
        $c < $naradaDo => ['narada', $start],
        $c < $marszDo => ['marsz', oddzial_na_trasie($trasa, ($c - $naradaDo) / max(1, $marszDo - $naradaDo))],
        default => ['zadanie', oddzial_na_trasie($pas, ($c - $marszDo - 4) / max(1, $do - $marszDo - 4))],
    };
    return ['start' => $start, 'trasa' => $trasa, 'pas' => $pas, 'od' => $od, 'narada_do' => $naradaDo, 'marsz_do' => $marszDo, 'do' => $do,
        'koniec' => $koniec, 'faza' => $t >= $koniec ? 'koniec' : $faza, 'x' => $p[0], 'y' => $p[1]];
}

// Oddział desantu $d w chwili $t: {x, y, stan, od, rozkaz}. stan: rozkaz (w toku), trzyma (kordon albo obrona), oboz.
// Bez rozkazu, po wykonaniu rozkazu i po odlocie okrętu oddział zakłada obóz, patroluje i czeka.
function oddzial_stan(array $d, int $t, bool $przyOkrecie): array
{
    $r = oddzialy_dostepne() ? oddzial_ostatni_rozkaz((int) $d['id']) : null;
    if (!$r) return ['x' => (float) $d['cel_x'], 'y' => (float) $d['cel_y'], 'stan' => 'oboz', 'od' => czas_z_utc($d['ladowanie_utc']), 'rozkaz' => null];
    $p = oddzial_przebieg($r, $t);
    $wToku = $p['faza'] !== 'koniec';
    $trzyma = !$wToku && $przyOkrecie && $r['przerwano_utc'] === null && in_array($r['rodzaj'], ODDZIAL_TRZYMA, true);
    return ['x' => round($p['x'], 2), 'y' => round($p['y'], 2), 'stan' => $wToku ? 'rozkaz' : ($trzyma ? 'trzyma' : 'oboz'), 'od' => $wToku ? $p['od'] : $p['koniec'],
        'rozkaz' => $wToku || $trzyma ? ['id' => (int) $r['id'], 'rodzaj' => $r['rodzaj'], 'x' => (float) $r['cel_x'], 'y' => (float) $r['cel_y'],
            'od_porucznika' => (bool) $r['od_porucznika'], 'trasa' => $p['trasa'], 'pas' => $p['pas'], 'od' => $p['od'],
            'narada_do' => $p['narada_do'], 'marsz_do' => $p['marsz_do'], 'do' => $p['do']] : null];
}

// Baza oddziału w chwili $t: {x, y, od, do, gotowa} albo null. Bazę stawia rozkaz „baza” w miejscu, gdzie oddział stoi;
// jest gotowa, gdy budowa dobiegła końca, zanim przerwał ją inny rozkaz. Zostaje, gdy oddział odejdzie, i znika z desantem.
function oddzial_baza(array $d, int $t): ?array
{
    if (!oddzialy_dostepne()) return null;
    $q = polaczenie_bazy()->prepare("SELECT * FROM desanty_rozkazy WHERE desant_id=? AND rodzaj='baza' ORDER BY id DESC");
    $q->execute([(int) $d['id']]);
    $budowa = null;
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $p = oddzial_przebieg($r, $t);
        $w = ['x' => (float) $r['cel_x'], 'y' => (float) $r['cel_y'], 'od' => $p['marsz_do'], 'do' => $p['do']];
        if ($p['koniec'] >= $p['do'] && $t >= $p['do']) return $w + ['gotowa' => true];
        if ($p['faza'] !== 'koniec' && !$budowa) $budowa = $w + ['gotowa' => false];      // trwa budowa, wcześniejszej bazy nie ma
    }
    return $budowa;
}

// ---------- kto dowodzi ----------

function oddzial_jest_porucznikiem(array $u, array $d): bool
{
    $p = (string) ($d['porucznik_login'] ?? '');
    return $p !== '' && mb_strtolower($p) === mb_strtolower((string) $u['login']);
}

// Czy konto prowadzi jako porucznik trwający desant z tego okrętu (widzi wtedy konsolę także poza pokładem).
function oddzial_porucznik_okretu(array $u, int $okret): bool
{
    if (!oddzialy_dostepne()) return false;
    $q = polaczenie_bazy()->prepare('SELECT 1 FROM desanty WHERE okret_id=? AND aktywny=1 AND LOWER(porucznik_login)=LOWER(?) LIMIT 1');
    $q->execute([$okret, (string) $u['login']]);
    return (bool) $q->fetchColumn();
}

// Powód, dla którego konto nie może teraz wydać rozkazu oddziałowi, albo null. $stan: z oddzial_stan.
function oddzial_odmowa(array $u, ?string $rola, array $d, array $stan, bool $przyOkrecie, int $t): ?string
{
    $dowodzi = in_array($rola, ['mg', 'kapitan', 'zastepca'], true);
    if (!$dowodzi && !oddzial_jest_porucznikiem($u, $d)) return 'Tym oddziałem dowodzi jego porucznik, a rozkazy wydaje kapitan.';
    if (czas_z_utc($d['ladowanie_utc']) > $t) return 'Oddział jest jeszcze na pokładzie Sentinela.';
    if ($d['powrot_do_utc'] !== null) return 'Oddział wraca na okręt.';
    if (!$przyOkrecie) return 'Okręt odleciał, nie ma łączności. Oddział kończy rozkaz, potem obozuje, patroluje i czeka. Baza z nadajnikiem dałaby łączność z daleka.';
    if (!$dowodzi && $stan['rozkaz'] && !$stan['rozkaz']['od_porucznika']) return 'Trwa rozkaz kapitana. Porucznik pilnuje jego wykonania.';
    return null;
}

// Oddział dla konsoli: stan, nazwisko porucznika i to, co może zrobić konto.
function oddzial_widok(array $u, ?string $rola, array $d, bool $przyOkrecie, int $t): array
{
    $stan = oddzial_stan($d, $t, $przyOkrecie);
    $porucznik = null;
    if (!empty($d['porucznik_login'])) {
        $porucznik = ['login' => (string) $d['porucznik_login'], 'postac' => (string) $d['porucznik_login'], 'ja' => oddzial_jest_porucznikiem($u, $d)];
        foreach (uzytkownicy() as $k) {
            if (mb_strtolower((string) $k['login']) === mb_strtolower($porucznik['login'])) $porucznik['postac'] = (string) ($k['postac'] ?? $k['login']);
        }
    }
    return $stan + ['porucznik' => $porucznik, 'baza' => oddzial_baza($d, $t), 'odmowa' => oddzialy_dostepne() ? oddzial_odmowa($u, $rola, $d, $stan, $przyOkrecie, $t) : 'Brak łączności z oddziałem.'];
}

// Czy oddział jest przy promie i nie wykonuje rozkazu (warunek powrotu na okręt). Trzymany kordon można zwinąć.
function oddzial_gotowy_do_powrotu(array $d, int $t): bool
{
    $s = oddzial_stan($d, $t, true);
    return $s['stan'] !== 'rozkaz' && hypot($s['x'] - (float) $d['cel_x'], $s['y'] - (float) $d['cel_y']) <= ODDZIAL_PRZY_PROMIE_M;
}

// ---------- rozkazy ----------

// Punkty trasy od przeglądarki: [[x, y], …], odstępy do 100 m od $od, na planecie. Zwraca [punkty, długość].
function oddzial_punkty($we, array $od, float $obwod): array
{
    if ($we === null) return [[], 0.0];
    if (!is_array($we) || count($we) > 400) blad('Oddział nie może przyjąć tej trasy.');
    $w = []; $s = 0.0;
    foreach ($we as $p) {
        if (!is_array($p) || !is_numeric($p[0] ?? null) || !is_numeric($p[1] ?? null)) blad('Oddział nie może przyjąć tej trasy.');
        $n = [round((float) $p[0], 1), round((float) $p[1], 1)];
        if (!is_finite($n[0]) || !is_finite($n[1]) || abs($n[0]) > $obwod || abs($n[1]) > $obwod / 4 + 1) blad('Ta trasa wychodzi poza planetę.');
        $d = oddzial_odleglosc($od, $n);
        if ($d > ODDZIAL_ODCINEK_M) blad('Oddział jest już gdzie indziej. Wydaj rozkaz jeszcze raz.', 409);
        $s += $d; $w[] = $n; $od = $n;
    }
    if ($s > ODDZIAL_TRASA_M) blad('To za daleko na jeden marsz. Wskaż bliższe miejsce.');
    return [$w, $s];
}

// Wykonuje $fn(wiersz desantu) z blokadą wiersza. Odmowa (blad) w środku wycofuje zmiany.
function oddzial_z_blokada(int $id, callable $fn): void
{
    $db = polaczenie_bazy();
    $db->beginTransaction();
    $poprzednio = $GLOBALS['blad_wyjatkiem'] ?? false;
    $GLOBALS['blad_wyjatkiem'] = true;
    $odmowa = null;
    try {
        $q = $db->prepare('SELECT * FROM desanty WHERE id=? AND aktywny=1 FOR UPDATE');
        $q->execute([$id]);
        $d = $q->fetch(PDO::FETCH_ASSOC);
        if (!$d) blad('Nie ma takiego desantu.', 404);
        $fn($d);
        $db->commit();
    } catch (BladGry $e) {
        $odmowa = $e;
    } finally {
        $GLOBALS['blad_wyjatkiem'] = $poprzednio;
        if ($db->inTransaction()) $db->rollBack();
    }
    if ($odmowa) blad($odmowa->getMessage(), $odmowa->getCode() ?: 400);
}

function oddzial_rozkaz(array $u, array $we): never
{
    $teraz = czas_teraz();
    $okret = 0;
    oddzial_z_blokada((int) ($we['id'] ?? 0), function (array $d) use ($u, $we, $teraz, &$okret): void {
        $okret = (int) $d['okret_id'];
        $rola = desant_rola($u, $okret);
        if ($rola === null) blad('Nie ma takiego desantu.', 404);
        $przy = desant_lacznosc($d, $teraz);
        $stan = oddzial_stan($d, $teraz, $przy);
        if ($powod = oddzial_odmowa($u, $rola, $d, $stan, $przy, $teraz)) blad($powod, 409);
        $rodzaj = (string) ($we['rodzaj'] ?? '');
        $db = polaczenie_bazy();
        if ($rodzaj !== 'stoj' && !in_array($rodzaj, ODDZIAL_ROZKAZY, true)) blad('Nieznany rozkaz.');
        $przerwij = function () use ($db, $d, $teraz): void {        // dotyczy też trzymanego kordonu: miejsce zostaje, pozycje się zwijają
            $db->prepare('UPDATE desanty_rozkazy SET przerwano_utc=? WHERE desant_id=? AND przerwano_utc IS NULL')->execute([czas_utc($teraz), (int) $d['id']]);
        };
        if ($rodzaj === 'stoj') { $przerwij(); return; }
        if ($rodzaj === 'baza' && ($b = oddzial_baza($d, $teraz))) blad($b['gotowa'] ? 'Oddział ma już bazę z nadajnikiem.' : 'Oddział właśnie stawia bazę.', 409);

        $tu = [$stan['x'], $stan['y']];
        $prom = [(float) $d['cel_x'], (float) $d['cel_y']];
        $p = desant_planeta((int) $d['planeta_id']);
        $obwod = desant_obwod($p['widok'] ?? ['srednica' => 12742]);
        $cel = match ($rodzaj) { 'kordon', 'powrot' => $prom, 'obrona', 'kryj', 'skan', 'baza' => $tu, default => null };
        if ($cel === null) {
            if (!is_numeric($we['x'] ?? null) || !is_numeric($we['y'] ?? null)) blad('Wskaż cel rozkazu.');
            $cel = [(float) $we['x'], (float) $we['y']];
            if (!is_finite($cel[0]) || !is_finite($cel[1]) || abs($cel[0]) > $obwod || abs($cel[1]) > $obwod / 4 + 1) blad('Ten cel leży poza planetą.');
        }
        $trasa = $pas = []; $dl = $dlPas = 0.0;
        if (in_array($rodzaj, ODDZIAL_IDZIE, true)) {
            [$trasa, $dl] = oddzial_punkty($we['trasa'] ?? null, $tu, $obwod);
            $meta = $trasa ? $trasa[count($trasa) - 1] : $tu;
            // Pod prom trzeba naprawdę dojść: od tego zależy powrót na okręt.
            if (in_array($rodzaj, ['kordon', 'powrot'], true) && oddzial_odleglosc($meta, $prom, $obwod) > ODDZIAL_PRZY_PROMIE_M) {
                blad('Oddział nie znajduje drogi pod prom. Przeprowadź go najpierw w inne miejsce.', 409);
            }
            if ($rodzaj === 'marsz' && !$trasa && oddzial_odleglosc($tu, $cel, $obwod) > ODDZIAL_ODCINEK_M) blad('Oddział nie znajduje drogi do tego miejsca.', 409);
            if ($rodzaj === 'przeczesz') {
                [$pas, $dlPas] = oddzial_punkty($we['pas'] ?? null, $meta, $obwod);
                if (!$pas) blad('Tego terenu nie da się przeczesać. Wskaż inne miejsce.', 409);
            }
        }
        $przerwij();
        $db->prepare('INSERT INTO desanty_rozkazy (desant_id, rodzaj, start_x, start_y, cel_x, cel_y, trasa, login, od_porucznika, wydano_utc, narada_s, marsz_s, zadanie_s)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')->execute([(int) $d['id'], $rodzaj, $tu[0], $tu[1], round($cel[0], 1), round($cel[1], 1),
            json_encode(['m' => $trasa, 'p' => $pas]), (string) $u['login'], in_array($rola, ['mg', 'kapitan', 'zastepca'], true) ? 0 : 1, czas_utc($teraz),
            ODDZIAL_NARADA_S, (int) ceil($dl / ODDZIAL_V_MARSZ), ODDZIAL_ZADANIE_S[$rodzaj] + (int) ceil($dlPas / ODDZIAL_V_PRZECZES)]);
    });
    odpowiedz(desant_stan($u, $okret, $teraz));
}

function oddzial_wyznacz_porucznika(array $u, array $we): never
{
    $okret = 0;
    $login = trim((string) ($we['login'] ?? ''));
    oddzial_z_blokada((int) ($we['id'] ?? 0), function (array $d) use ($u, $login, &$okret): void {
        $okret = (int) $d['okret_id'];
        $rola = desant_rola($u, $okret);
        if ($rola === null) blad('Nie ma takiego desantu.', 404);
        if (!in_array($rola, ['mg', 'kapitan', 'zastepca'], true)) blad('Porucznika wyznacza kapitan okrętu.', 403);
        $db = polaczenie_bazy();
        if ($login === '') { $db->prepare('UPDATE desanty SET porucznik_login=NULL WHERE id=?')->execute([(int) $d['id']]); return; }
        $kto = null;
        foreach (uzytkownicy() as $k) if (mb_strtolower((string) $k['login']) === mb_strtolower($login)) $kto = $k;
        if (!$kto || ($kto['rola'] ?? '') === 'mg' || desant_okret_postaci($kto) !== $okret) blad('Porucznikiem może być tylko ktoś z załogi na pokładzie.');
        if (wskazniki_kapitan('okret:' . $okret, $kto)) blad('Kapitan dowodzi całą operacją, nie jednym oddziałem.');
        $q = $db->prepare('SELECT 1 FROM desanty WHERE aktywny=1 AND id<>? AND LOWER(porucznik_login)=LOWER(?) LIMIT 1');
        $q->execute([(int) $d['id'], $login]);
        if ($q->fetchColumn()) blad('Ten oficer prowadzi już inny oddział.', 409);
        $db->prepare('UPDATE desanty SET porucznik_login=? WHERE id=?')->execute([(string) $kto['login'], (int) $d['id']]);
    });
    odpowiedz(desant_stan($u, $okret, czas_teraz()));
}

// ---------- odlot okrętu ----------

// Przed rozkazem odlotu: gdy na planecie zostają oddziały, serwer odsyła pytanie. Przeglądarka pokazuje je graczowi i po
// zgodzie ponawia ten sam rozkaz z potwierdz_desant (js/rdzen/api.js). Samo wyliczenie trasy (plan) niczego nie pyta.
function desant_ostrzez(array $okrety, array $we): void
{
    if (instancja_kod() !== null || !empty($we['plan']) || !empty($we['potwierdz_desant']) || !$okrety) return;
    $lista = [];
    try {
        if (!desant_dostepny()) return;
        desant_domknij();
        $q = polaczenie_bazy()->prepare('SELECT d.okret_id, d.planeta_id, d.numer, o.nazwa FROM desanty d JOIN mapa_obiekty o ON o.id=d.okret_id
            WHERE d.aktywny=1 AND d.okret_id IN (' . implode(',', array_fill(0, count($okrety), '?')) . ') ORDER BY o.nazwa, d.numer');
        $q->execute(array_values(array_map('intval', $okrety)));
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $d) {
            if (desant_okret_przy((int) $d['okret_id'], (int) $d['planeta_id'], czas_teraz())) $lista[(string) $d['nazwa']][] = 'Sentinel ' . (int) $d['numer'];
        }
    } catch (Throwable $e) {
        dziennik_bledow('ostrzeżenie przed odlotem: ' . $e->getMessage());      // awaria desantu nie może unieruchomić floty
        return;
    }
    if (!$lista) return;
    $opis = implode('; ', array_map(fn($o, $s) => $o . ': ' . implode(', ', $s), array_keys($lista), $lista));
    odpowiedz(['blad' => 'Oddziały są poza okrętem (' . $opis . '). Po odlocie wykonają bieżące rozkazy, a potem założą obóz, będą patrolować i czekać na powrót okrętu. Prom, który nie zdąży wrócić, zostanie na planecie.',
        'potwierdz' => 'desant'], 409);
}
