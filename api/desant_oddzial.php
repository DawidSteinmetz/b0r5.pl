<?php
// Oddziały desantu: rozkazy, porucznicy, obóz i ostrzeżenie przed odlotem okrętu (narzedzia/planety/MECHANIKA.md 27,
// migracja 127). Akcje obsługuje api/desant.php.
//
//   POST api/?a=desant_rozkaz {id, rodzaj, x?, y?, trasa?, pas?, drogi?, r?}   rozkaz dla oddziału jednego Sentinela
//   POST api/?a=desant_porucznik {id, login}                       kapitan oddaje oddział graczowi (pusty login: odwołuje)
//   POST api/?a=desant_podziel {id, grupa, druzyny: [0..5]}         z grupy odchodzą wskazane drużyny jako nowa grupa
//   POST api/?a=desant_polacz {id, grupa, do}                       grupa dołącza do grupy „do” (stoją najwyżej 60 m od siebie)
//
// Każdy Sentinel to osobny oddział. Serwer zapisuje rozkaz, trasę i czasy, a miejsce i stan oddziału zawsze z nich wynikają,
// więc oddział działa bez otwartej konsoli i tak samo dla wszystkich. Trasę po terenie liczy przeglądarka (serwer nie zna
// terenu). Serwer sprawdza jej odstępy i długość oraz sam liczy czas marszu.
//
// Grupy (migracja 135): oddział można dzielić na grupy z całych drużyn (najmniejsza grupa to drużyna, 12 szturmowców).
// Każda grupa dostaje własne rozkazy; dowodzenie (3 osoby) zostaje w grupie 0. Bez migracji oddział jest jedną grupą 0.

declare(strict_types=1);

const ODDZIAL_ROZKAZY = ['marsz', 'przeczesz', 'kordon', 'obrona', 'kryj', 'skan', 'baza', 'powrot', 'okop', 'analiza', 'oslona'];      // „stoj” tylko przerywa
const ODDZIAL_IDZIE = ['marsz', 'przeczesz', 'kordon', 'powrot', 'analiza', 'oslona'];
const ODDZIAL_TRZYMA = ['kordon', 'obrona', 'kryj', 'okop', 'analiza', 'oslona'];  // po zajęciu pozycji trzymane do nowego rozkazu, póki jest łączność
const ODDZIAL_NARADA_S = 20;
const ODDZIAL_V_MARSZ = 2.8;                        // m/s, średnio z terenem
const ODDZIAL_V_PRZECZES = 1.8;
// baza: rozstawienie obozu z nadajnikiem dalekiego zasięgu (maszt, antena, generator) trwa 20 minut; okop: 10 minut kopania
// podział: wiersz nowej grupy, który tylko ustala jej miejsce (bez narady, marszu i zadania)
const ODDZIAL_ZADANIE_S = ['marsz' => 10, 'przeczesz' => 5, 'kordon' => 60, 'obrona' => 60, 'kryj' => 40, 'skan' => 20, 'baza' => 1200, 'powrot' => 10, 'okop' => 600, 'analiza' => 0, 'oslona' => 60];
const ODDZIAL_ODCINEK_M = 100.0;                    // największy odstęp punktów trasy
const ODDZIAL_TRASA_M = 12000.0;
const ODDZIAL_PRZY_PROMIE_M = 60.0;                 // tak blisko promu oddział może wejść na pokład
const ODDZIAL_BUDOWA_PROMIEN_M = ['baza' => 100.0, 'okop' => 25.0];   // tak blisko zaczętej bazy albo okopów oddział je dokańcza
const ODDZIAL_OSLONA_M = 400.0;                      // ochrona bazy i promu naraz: najdalej tyle od bazy do promu
const ODDZIAL_DRUZYN = 6;                           // drużyny po 12 szturmowców; dowodzenie (3 osoby) zawsze w grupie 0
const ODDZIAL_LACZENIE_M = 60.0;                     // tak blisko muszą stać grupy, żeby się połączyć
const ODDZIAL_KOLEJKA = 8;                           // najwięcej rozkazów czekających w kolejce grupy (Shift)
// Skoordynowana analiza obszaru (migracja 144): grupa idzie na środek koła o promieniu z ODDZIAL_ANALIZA_R, drużyny rozchodzą
// się każda swoją trasą (przeglądarka liczy ją po lądzie, wodę obchodząc brzegiem) i co jakiś czas stają na skan. Na końcu
// wracają do gotowej bazy (bez niej pod prom) i trzymają tam pozycje. Czas: najdłuższa trasa drużyny marszem plus postoje.
const ODDZIAL_ANALIZA_R = [1000, 2000, 3000, 5000];
const ODDZIAL_SKAN_M = 600.0;                        // zasięg skanu na poziomie 1 (+10% za poziom grupy)
const ODDZIAL_SKAN_POSTOJ_S = 60;                    // tyle drużyna stoi w punkcie skanu
const ODDZIAL_ANALIZA_PUNKTY = 4000;                 // najwięcej punktów wszystkich tras drużyn
const ODDZIAL_ANALIZA_SKANY = 220;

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

function skany_dostepne(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT czas_utc FROM oddzialy_skany LIMIT 0'); $jest = true; }
        catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// Skany oddziałów na planecie desantu do chwili $t: [{x, y, r, t}] (holomapa w widoku oddziału).
function oddzial_skany(array $d, int $t): array
{
    if (!skany_dostepne()) return [];
    $q = polaczenie_bazy()->prepare('SELECT x, y, r, czas_utc FROM oddzialy_skany WHERE planeta_id=? AND czas_utc<=? ORDER BY id DESC LIMIT 3000');
    $q->execute([(int) $d['planeta_id'], czas_utc($t)]);
    return array_map(fn($r) => ['x' => round((float) $r['x'], 1), 'y' => round((float) $r['y'], 1), 'r' => round((float) $r['r']), 't' => czas_z_utc($r['czas_utc'])], $q->fetchAll(PDO::FETCH_ASSOC));
}

// Zasięg skanu grupy: ODDZIAL_SKAN_M i 10% więcej za każdy poziom grupy ponad pierwszy.
function oddzial_zasieg_skanu(int $poziom): float
{
    return ODDZIAL_SKAN_M * (1 + 0.1 * ($poziom - 1));
}

function grupy_dostepne(): bool
{
    static $jest = null;
    if ($jest === null) {
        try {
            polaczenie_bazy()->query('SELECT grupa FROM desanty_rozkazy LIMIT 0');
            polaczenie_bazy()->query('SELECT druzyny FROM desanty_grupy LIMIT 0');
            $jest = true;
        } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// Grupy oddziału: [nr => maska drużyn], od 0. Bez podziału jedna grupa 0 ze wszystkimi drużynami.
function oddzial_grupy(array $d): array
{
    $w = [];
    if (oddzialy_dostepne() && grupy_dostepne()) {
        $q = polaczenie_bazy()->prepare('SELECT nr, druzyny FROM desanty_grupy WHERE desant_id=? ORDER BY nr');
        $q->execute([(int) $d['id']]);
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) $w[(int) $r['nr']] = (int) $r['druzyny'];
    }
    return $w ?: [0 => (1 << ODDZIAL_DRUZYN) - 1];
}

function oddzial_druzyny_listy(int $maska): array
{
    return array_values(array_filter(range(0, ODDZIAL_DRUZYN - 1), fn($i) => ($maska >> $i) & 1));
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

// Ostatni rozkaz grupy wydany do chwili $t (rozkazy z kolejki mają wydano_utc w przyszłości); bez $t: ostatni w ogóle.
function oddzial_ostatni_rozkaz(int $desantId, int $grupa = 0, ?int $t = null): ?array
{
    $g = grupy_dostepne();
    $q = polaczenie_bazy()->prepare('SELECT * FROM desanty_rozkazy WHERE desant_id=?' . ($g ? ' AND grupa=?' : '') . ($t !== null ? ' AND wydano_utc<=?' : '') . ' ORDER BY wydano_utc DESC, id DESC LIMIT 1');
    $q->execute(array_merge([$desantId], $g ? [$grupa] : [], $t !== null ? [czas_utc($t)] : []));
    return $q->fetch(PDO::FETCH_ASSOC) ?: null;
}

// Kolejka grupy w chwili $t (Shift przy rozkazie): rozkazy, które zaczną się po bieżącym, [{rodzaj, x, y, kx, ky, od}].
function oddzial_kolejka(int $desantId, int $grupa, int $t): array
{
    $g = grupy_dostepne();
    $q = polaczenie_bazy()->prepare('SELECT rodzaj, cel_x, cel_y, wydano_utc FROM desanty_rozkazy WHERE desant_id=?' . ($g ? ' AND grupa=?' : '') . ' AND wydano_utc>? AND przerwano_utc IS NULL ORDER BY wydano_utc, id');
    $q->execute(array_merge([$desantId], $g ? [$grupa] : [], [czas_utc($t)]));
    return array_map(function (array $r): array {                   // kx, ky: gdzie grupa skończy ten rozkaz
        $p = oddzial_przebieg($r, PHP_INT_MAX);
        return ['rodzaj' => $r['rodzaj'], 'x' => (float) $r['cel_x'], 'y' => (float) $r['cel_y'], 'kx' => round($p['x'], 1), 'ky' => round($p['y'], 1), 'od' => $p['od']];
    }, $q->fetchAll(PDO::FETCH_ASSOC));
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
    return ['start' => $start, 'trasa' => $trasa, 'pas' => $pas, 'drogi' => $tr['d'] ?? null, 'r' => $tr['r'] ?? null, 'zasieg' => $tr['z'] ?? null,
        'od' => $od, 'narada_do' => $naradaDo, 'marsz_do' => $marszDo, 'do' => $do,
        'koniec' => $koniec, 'faza' => $t >= $koniec ? 'koniec' : $faza, 'x' => $p[0], 'y' => $p[1]];
}

// Grupa $grupa oddziału desantu $d w chwili $t: {x, y, stan, od, rozkaz}. stan: rozkaz (w toku), trzyma (kordon, obrona,
// krycie, okop, ochrona bazy i promu), oboz. Bez rozkazu, po wykonaniu rozkazu i po odlocie okrętu grupa zakłada obóz, patroluje i czeka.
function oddzial_stan(array $d, int $t, bool $przyOkrecie, int $grupa = 0): array
{
    $r = oddzialy_dostepne() ? oddzial_ostatni_rozkaz((int) $d['id'], $grupa, $t) : null;
    if (!$r) return ['x' => (float) $d['cel_x'], 'y' => (float) $d['cel_y'], 'stan' => 'oboz', 'od' => czas_z_utc($d['ladowanie_utc']), 'rozkaz' => null, 'kolejka' => []];
    $p = oddzial_przebieg($r, $t);
    $wToku = $p['faza'] !== 'koniec';
    $trzyma = !$wToku && $przyOkrecie && $r['przerwano_utc'] === null && in_array($r['rodzaj'], ODDZIAL_TRZYMA, true);
    return ['x' => round($p['x'], 2), 'y' => round($p['y'], 2), 'stan' => $wToku ? 'rozkaz' : ($trzyma ? 'trzyma' : 'oboz'), 'od' => $wToku ? $p['od'] : $p['koniec'],
        'rozkaz' => $wToku || $trzyma ? ['id' => (int) $r['id'], 'rodzaj' => $r['rodzaj'], 'x' => (float) $r['cel_x'], 'y' => (float) $r['cel_y'],
            'od_porucznika' => (bool) $r['od_porucznika'], 'trasa' => $p['trasa'], 'pas' => $p['pas'], 'od' => $p['od'],
            'narada_do' => $p['narada_do'], 'marsz_do' => $p['marsz_do'], 'do' => $p['do'], 'tempo' => (float) ($r['tempo'] ?? 1)]
            + ($p['drogi'] ? ['drogi' => $p['drogi'], 'r' => $p['r'], 'zasieg' => $p['zasieg'], 'v' => ODDZIAL_V_MARSZ, 'postoj' => ODDZIAL_SKAN_POSTOJ_S] : []) : null,
        'kolejka' => $wToku ? oddzial_kolejka((int) $d['id'], $grupa, $t) : []];
}

// Budowy oddziału w chwili $t, od najstarszej: {x, y, zrobione_s, w_toku, od, do, postep, gotowa}. $rodzaj: baza albo okop.
// Rozkazy tego rodzaju w promieniu ODDZIAL_BUDOWA_PROMIEN_M od pierwszego są jedną budową, którejkolwiek grupy: przerwany
// rozkaz zostawia wykonaną pracę, a następny w tym miejscu dokańcza tylko resztę. Rozkazy zostają w desanty_rozkazy, więc
// postęp jest zapisany w bazie. Gdy budowa trwa, od/do obejmują całą budowę (od: chwila, w której zaczęłaby się bez przerw).
function oddzial_budowy(array $d, int $t, string $rodzaj = 'baza'): array
{
    if (!oddzialy_dostepne()) return [];
    $q = polaczenie_bazy()->prepare('SELECT * FROM desanty_rozkazy WHERE desant_id=? AND rodzaj=? ORDER BY id');
    $q->execute([(int) $d['id'], $rodzaj]);
    $calosc = ODDZIAL_ZADANIE_S[$rodzaj];
    $budowy = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $p = oddzial_przebieg($r, $t);
        if ($p['od'] > $t) continue;                                 // z kolejki, jeszcze się nie zaczął
        $miejsce = [(float) $r['cel_x'], (float) $r['cel_y']];
        $i = null;
        foreach ($budowy as $k => $b) if (oddzial_odleglosc([$b['x'], $b['y']], $miejsce) <= ODDZIAL_BUDOWA_PROMIEN_M[$rodzaj]) { $i = $k; break; }
        if ($i === null) { $budowy[] = ['x' => $miejsce[0], 'y' => $miejsce[1], 'zrobione_s' => 0, 'w_toku' => false, 'od' => null, 'do' => null]; $i = array_key_last($budowy); }
        $budowy[$i]['zrobione_s'] += (int) floor(max(0, min($t, $p['koniec']) - $p['marsz_do']) * (float) ($r['tempo'] ?? 1));   // tempo: poziom drużyn
        if ($p['faza'] !== 'koniec') { $budowy[$i]['w_toku'] = true; $budowy[$i]['od'] = $p['do'] - (int) ceil($calosc / (float) ($r['tempo'] ?? 1)); $budowy[$i]['do'] = $p['do']; }
    }
    foreach ($budowy as &$b) {
        $b['zrobione_s'] = min($calosc, $b['zrobione_s']);
        $b['gotowa'] = $b['zrobione_s'] >= $calosc;
        if ($b['gotowa']) $b['w_toku'] = false;
        $b['postep'] = round($b['zrobione_s'] / $calosc, 3);
    }
    unset($b);
    return $budowy;
}

// Baza oddziału w chwili $t: gotowa, a bez niej budowa w toku, a bez niej ostatnia przerwana budowa; null, gdy żadnej nie ma.
// Gotowa baza zostaje, gdy oddział odejdzie, i znika z desantem.
function oddzial_baza(array $d, int $t): ?array
{
    $budowy = oddzial_budowy($d, $t);
    foreach ($budowy as $b) if ($b['gotowa']) return $b;
    foreach ($budowy as $b) if ($b['w_toku']) return $b;
    return $budowy ? $budowy[count($budowy) - 1] : null;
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

// Oddział dla konsoli: stan grupy 0 (jak przed podziałem), wszystkie grupy, okopy, nazwisko porucznika i to, co może
// zrobić konto. grupy[]: {nr, druzyny, ludzie, x, y, stan, od, rozkaz, odmowa}.
function oddzial_widok(array $u, ?string $rola, array $d, bool $przyOkrecie, int $t): array
{
    $stan = oddzial_stan($d, $t, $przyOkrecie);
    $grupy = [];
    foreach (oddzial_grupy($d) as $nr => $maska) {
        $s = $nr === 0 ? $stan : oddzial_stan($d, $t, $przyOkrecie, $nr);
        $dr = oddzial_druzyny_listy($maska);
        $grupy[] = ['nr' => $nr, 'druzyny' => $dr, 'ludzie' => 12 * count($dr) + ($nr === 0 ? 3 : 0), 'poziom' => xp_grupa($d, $maska)['poziom']] + $s
            + ['odmowa' => oddzialy_dostepne() ? oddzial_odmowa($u, $rola, $d, $s, $przyOkrecie, $t) : null];
    }
    $okopy = array_map(fn($b) => ['x' => $b['x'], 'y' => $b['y'], 'postep' => $b['postep'], 'gotowe' => $b['gotowa']], oddzial_budowy($d, $t, 'okop'));
    $porucznik = null;
    if (!empty($d['porucznik_login'])) {
        $porucznik = ['login' => (string) $d['porucznik_login'], 'postac' => (string) $d['porucznik_login'], 'ja' => oddzial_jest_porucznikiem($u, $d)];
        foreach (uzytkownicy() as $k) {
            if (mb_strtolower((string) $k['login']) === mb_strtolower($porucznik['login'])) $porucznik['postac'] = (string) ($k['postac'] ?? $k['login']);
        }
    }
    return $stan + ['porucznik' => $porucznik, 'baza' => oddzial_baza($d, $t), 'grupy' => $grupy, 'okopy' => $okopy, 'druzyny_xp' => xp_widok($d), 'questy' => xp_questy($d), 'skany' => oddzial_skany($d, $t), 'odmowa' => oddzialy_dostepne() ? oddzial_odmowa($u, $rola, $d, $stan, $przyOkrecie, $t) : 'Brak łączności z oddziałem: baza nie ma rozkazów oddziałów (zaimportuj SQL/hololink/035_desant_oddzialy.sql).'];
}

// Czy cały oddział, każda grupa, jest przy promie i nie wykonuje rozkazu (warunek powrotu na okręt). Trzymany kordon
// można zwinąć. Prom nie zostawia nikogo na planecie.
function oddzial_gotowy_do_powrotu(array $d, int $t): bool
{
    foreach (array_keys(oddzial_grupy($d)) as $nr) {
        $s = oddzial_stan($d, $t, true, $nr);
        if ($s['stan'] === 'rozkaz' || hypot($s['x'] - (float) $d['cel_x'], $s['y'] - (float) $d['cel_y']) > ODDZIAL_PRZY_PROMIE_M) return false;
    }
    return true;
}

// ---------- rozkazy ----------

// Punkty trasy od przeglądarki: [[x, y], …], odstępy do 100 m od $od, na planecie. Zwraca [punkty, długość].
// Trasy przychodzą jako napis „x,y[,s];x,y[,s];…” (drogi analizy: trasy drużyn rozdzielone „|”). Filtr hostingu
// (ModSecurity) liczy każdy element tablicy JSON jako argument i odrzuca żądanie z kilkoma tysiącami liczb kodem 400
// bez treści. Tablice też są przyjmowane (starsze strony).
function oddzial_rozpakuj_punkty($we)
{
    if (!is_string($we)) return $we;
    if (strlen($we) > 400000) blad('Oddział nie może przyjąć tej trasy.');
    return $we === '' ? [] : array_map(fn($p) => explode(',', $p), explode(';', $we));
}
function oddzial_rozpakuj_drogi($we)
{
    if (!is_string($we)) return $we;
    if (strlen($we) > 400000) blad('Oddział nie może przyjąć tych tras.');
    return array_map('oddzial_rozpakuj_punkty', explode('|', $we));
}
function oddzial_punkty($we, array $od, float $obwod): array
{
    $we = oddzial_rozpakuj_punkty($we);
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

// Wstawia rozkaz grupy. $tu: gdzie grupa jest, $cel, trasa marszu i pas przeczesywania, czasy etapów w sekundach.
function oddzial_zapisz_rozkaz(array $d, int $grupa, string $rodzaj, array $tu, array $cel, array $trasa, array $pas, string $login, bool $odPorucznika,
    int $teraz, int $narada, int $marsz, int $zadanie, float $tempo = 1.0, array $dodatki = []): int
{
    $g = grupy_dostepne(); $x = $g && xp_dostepne();
    $db = polaczenie_bazy();
    $db->prepare('INSERT INTO desanty_rozkazy (desant_id, ' . ($g ? 'grupa, ' : '') . ($x ? 'tempo, ' : '') . 'rodzaj, start_x, start_y, cel_x, cel_y, trasa, login, od_porucznika, wydano_utc, narada_s, marsz_s, zadanie_s)
        VALUES (?, ' . ($g ? '?, ' : '') . ($x ? '?, ' : '') . '?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')->execute(array_merge([(int) $d['id']], $g ? [$grupa] : [], $x ? [$tempo] : [], [$rodzaj, round($tu[0], 1), round($tu[1], 1),
        round($cel[0], 1), round($cel[1], 1), json_encode(['m' => $trasa, 'p' => $pas] + $dodatki), $login, $odPorucznika ? 1 : 0, czas_utc($teraz), $narada, $marsz, $zadanie]));
    return (int) $db->lastInsertId();
}

// Trasy drużyn analizy obszaru: po jednej na drużynę grupy, [[x, y, skan], …] (skan 1: drużyna staje tu na skan). Każda
// zaczyna się przy $od (środek obszaru), ma odstępy do 100 m, punkty skanu w kole o promieniu $r (z zapasem) i kończy się
// przy $koniec. Zwraca [drogi, czasy w sekundach przy tempie 1].
function oddzial_drogi($we, int $ile, array $od, array $koniec, float $r, float $obwod): array
{
    $we = oddzial_rozpakuj_drogi($we);
    if (!is_array($we) || count($we) !== $ile) blad('Oddział nie może przyjąć tych tras. Wydaj rozkaz jeszcze raz.', 409);
    $drogi = []; $czasy = []; $punkty = 0; $skany = 0;
    foreach ($we as $droga) {
        if (!is_array($droga) || count($droga) < 2) blad('Oddział nie może przyjąć tych tras.');
        $punkty += count($droga);
        if ($punkty > ODDZIAL_ANALIZA_PUNKTY) blad('Ten obszar ma za długie trasy. Wybierz mniejszy.');
        $w = []; $dl = 0.0; $n = 0; $p0 = $od;
        foreach ($droga as $p) {
            if (!is_array($p) || !is_numeric($p[0] ?? null) || !is_numeric($p[1] ?? null)) blad('Oddział nie może przyjąć tych tras.');
            $q = [round((float) $p[0], 1), round((float) $p[1], 1), !empty($p[2]) ? 1 : 0];
            if (!is_finite($q[0]) || !is_finite($q[1]) || abs($q[0]) > $obwod || abs($q[1]) > $obwod / 4 + 1) blad('Ta trasa wychodzi poza planetę.');
            $o = oddzial_odleglosc($p0, $q, $obwod);
            if ($o > ODDZIAL_ODCINEK_M) blad('Oddział jest już gdzie indziej. Wydaj rozkaz jeszcze raz.', 409);
            if ($q[2] && oddzial_odleglosc($od, $q, $obwod) > $r + 200) blad('Punkt skanu leży poza obszarem.');
            $dl += $o; $n += $q[2]; $w[] = $q; $p0 = $q;
        }
        if (oddzial_odleglosc($p0, $koniec, $obwod) > ODDZIAL_PRZY_PROMIE_M) blad('Trasa drużyny nie wraca do bazy. Wydaj rozkaz jeszcze raz.', 409);
        $skany += $n;
        $drogi[] = $w; $czasy[] = $dl / ODDZIAL_V_MARSZ + $n * ODDZIAL_SKAN_POSTOJ_S;
    }
    if ($skany > ODDZIAL_ANALIZA_SKANY) blad('Za dużo punktów skanu. Wybierz mniejszy obszar.');
    return [$drogi, $czasy];
}

// Chwile końca skanów na trasie drużyny, która wychodzi ze środka w chwili $t0: [[x, y, chwila], …].
function oddzial_chwile_skanow(array $droga, array $od, int $t0, float $tempo, float $obwod): array
{
    $w = []; $s = 0.0; $p0 = $od;
    foreach ($droga as $p) {
        $s += oddzial_odleglosc($p0, $p, $obwod) / ODDZIAL_V_MARSZ; $p0 = $p;
        if ($p[2]) { $s += ODDZIAL_SKAN_POSTOJ_S; $w[] = [$p[0], $p[1], $t0 + (int) ceil($s / $tempo)]; }
    }
    return $w;
}

// Zapisuje skany rozkazu z chwilami, w których się skończą. $skany: [[x, y, chwila], …].
function oddzial_zapisz_skany(array $d, int $rozkazId, array $skany, float $r): void
{
    if (!skany_dostepne() || !$skany) return;
    $q = polaczenie_bazy()->prepare('INSERT INTO oddzialy_skany (planeta_id, desant_id, rozkaz_id, x, y, r, czas_utc) VALUES (?, ?, ?, ?, ?, ?, ?)');
    foreach ($skany as [$x, $y, $t]) $q->execute([(int) $d['planeta_id'], (int) $d['id'], $rozkazId, $x, $y, $r, czas_utc((int) $t)]);
}

// Przerywa bieżący rozkaz grupy (także trzymane pozycje: miejsce zostaje, pozycje się zwijają).
function oddzial_przerwij(array $d, int $grupa, int $teraz): void
{
    $g = grupy_dostepne();
    if (skany_dostepne()) polaczenie_bazy()->prepare('DELETE s FROM oddzialy_skany s JOIN desanty_rozkazy r ON r.id=s.rozkaz_id WHERE r.desant_id=?' . ($g ? ' AND r.grupa=?' : '') . ' AND s.czas_utc>?')
        ->execute($g ? [(int) $d['id'], $grupa, czas_utc($teraz)] : [(int) $d['id'], czas_utc($teraz)]);   // skany, do których drużyny nie doszły
    polaczenie_bazy()->prepare('DELETE FROM desanty_rozkazy WHERE desant_id=?' . ($g ? ' AND grupa=?' : '') . ' AND wydano_utc>?')   // kolejka przepada
        ->execute($g ? [(int) $d['id'], $grupa, czas_utc($teraz)] : [(int) $d['id'], czas_utc($teraz)]);
    polaczenie_bazy()->prepare('UPDATE desanty_rozkazy SET przerwano_utc=? WHERE desant_id=?' . ($g ? ' AND grupa=?' : '') . ' AND przerwano_utc IS NULL')
        ->execute($g ? [czas_utc($teraz), (int) $d['id'], $grupa] : [czas_utc($teraz), (int) $d['id']]);
}

// Wspólne sprawdzenie przed rozkazem, podziałem i łączeniem: [rola, łączność, grupy, stan grupy]. Odmowa przerywa.
function oddzial_przed_rozkazem(array $u, array $d, int $grupa, int $teraz): array
{
    $rola = desant_rola($u, (int) $d['okret_id']);
    if ($rola === null) blad('Nie ma takiego desantu.', 404);
    $grupy = oddzial_grupy($d);
    if (!isset($grupy[$grupa])) blad('Nie ma takiej grupy. Odśwież konsolę.', 409);
    $przy = desant_lacznosc($d, $teraz);
    $stan = oddzial_stan($d, $teraz, $przy, $grupa);
    if ($powod = oddzial_odmowa($u, $rola, $d, $stan, $przy, $teraz)) blad($powod, 409);
    return [$rola, $przy, $grupy, $stan];
}

function oddzial_rozkaz(array $u, array $we): never
{
    $teraz = czas_teraz();
    $okret = 0;
    oddzial_z_blokada((int) ($we['id'] ?? 0), function (array $d) use ($u, $we, $teraz, &$okret): void {
        $okret = (int) $d['okret_id'];
        $grupa = (int) ($we['grupa'] ?? 0);
        [$rola, , $grupy, $stan] = oddzial_przed_rozkazem($u, $d, $grupa, $teraz);
        ['tempo' => $tempo, 'poziom' => $poziom] = xp_grupa($d, $grupy[$grupa]);   // doświadczenie drużyn przyspiesza grupę
        $rodzaj = (string) ($we['rodzaj'] ?? '');
        if ($rodzaj !== 'stoj' && !in_array($rodzaj, ODDZIAL_ROZKAZY, true)) blad('Nieznany rozkaz.');
        if ($rodzaj === 'stoj') { oddzial_przerwij($d, $grupa, $teraz); return; }
        $zadanie = ODDZIAL_ZADANIE_S[$rodzaj];
        // Shift: rozkaz do kolejki. Zaczyna się, gdy skończy się ostatni rozkaz grupy, w miejscu, w którym ten się kończy.
        $od = $teraz;
        if (!empty($we['kolejka'])) {
            $ogon = oddzial_ostatni_rozkaz((int) $d['id'], $grupa);
            $po = $ogon && $ogon['przerwano_utc'] === null ? oddzial_przebieg($ogon, PHP_INT_MAX) : null;
            if ($po && $po['do'] > $teraz) {
                if (count(oddzial_kolejka((int) $d['id'], $grupa, $teraz)) >= ODDZIAL_KOLEJKA) blad('Kolejka grupy jest pełna (' . ODDZIAL_KOLEJKA . ' rozkazów).', 409);
                $od = $po['do']; $stan['x'] = $po['x']; $stan['y'] = $po['y'];
            }
        }
        if ($rodzaj === 'analiza' && !skany_dostepne()) blad('Zaimportuj SQL/hololink/062_oddzialy_skany.sql.', 503);
        if ($rodzaj === 'baza') {
            $b = oddzial_baza($d, $teraz);
            if ($b && ($b['gotowa'] || $b['w_toku'])) blad($b['gotowa'] ? 'Oddział ma już bazę z nadajnikiem.' : 'Oddział właśnie stawia bazę.', 409);
        }

        $tu = [$stan['x'], $stan['y']];
        $prom = [(float) $d['cel_x'], (float) $d['cel_y']];
        $p = desant_planeta((int) $d['planeta_id']);
        $obwod = desant_obwod($p['widok'] ?? ['srednica' => 12742]);
        $cel = match ($rodzaj) { 'kordon', 'powrot' => $prom, 'obrona', 'kryj', 'skan', 'baza', 'okop' => $tu, default => null };
        if (in_array($rodzaj, ['baza', 'okop'], true)) {             // zaczęta budowa albo okopy obok: grupa je dokańcza
            foreach (oddzial_budowy($d, $teraz, $rodzaj) as $b) {
                if ($b['gotowa'] && $rodzaj === 'baza') continue;
                if (oddzial_odleglosc($tu, [$b['x'], $b['y']], $obwod) > ODDZIAL_BUDOWA_PROMIEN_M[$rodzaj]) continue;
                $cel = [$b['x'], $b['y']]; $zadanie -= $b['zrobione_s'];
                if ($rodzaj === 'okop') $tu = $cel;                     // obsadza gotowe okopy, nie kopie obok
                break;
            }
        }
        if ($rodzaj === 'oslona') {                                  // ochrona bazy i promu: grupa idzie do bazy i obstawia jedno i drugie
            $b = oddzial_baza($d, $od);                               // z kolejki: baza, jaka będzie, gdy rozkaz się zacznie
            if (!$b) blad('Oddział nie ma bazy. Najpierw postawcie bazę z nadajnikiem.', 409);
            if (!$b['gotowa'] && (!$b['w_toku'] || ($od === $teraz && ($stan['rozkaz']['rodzaj'] ?? '') === 'baza'))) blad('Baza nie jest gotowa. Najpierw dokończcie budowę.', 409);
            $cel = [$b['x'], $b['y']];
            if (oddzial_odleglosc($cel, $prom, $obwod) > ODDZIAL_OSLONA_M) blad('Baza i prom są za daleko od siebie (najwyżej ' . (int) ODDZIAL_OSLONA_M . ' m). Podziel oddział: jedna grupa do bazy, druga do kordonu.', 409);
        }
        if ($cel === null) {
            if (!is_numeric($we['x'] ?? null) || !is_numeric($we['y'] ?? null)) blad('Wskaż cel rozkazu.');
            $cel = [(float) $we['x'], (float) $we['y']];
            if (!is_finite($cel[0]) || !is_finite($cel[1]) || abs($cel[0]) > $obwod || abs($cel[1]) > $obwod / 4 + 1) blad('Ten cel leży poza planetą.');
        }
        $trasa = $pas = []; $dl = $dlPas = 0.0; $dodatki = []; $analiza = null;
        if (in_array($rodzaj, ODDZIAL_IDZIE, true)) {
            [$trasa, $dl] = oddzial_punkty($we['trasa'] ?? null, $tu, $obwod);
            $meta = $trasa ? $trasa[count($trasa) - 1] : $tu;
            // Pod prom trzeba naprawdę dojść: od tego zależy powrót na okręt.
            if (in_array($rodzaj, ['kordon', 'powrot'], true) && oddzial_odleglosc($meta, $prom, $obwod) > ODDZIAL_PRZY_PROMIE_M) {
                blad('Oddział nie znajduje drogi pod prom. Przeprowadź go najpierw w inne miejsce.', 409);
            }
            if ($rodzaj === 'oslona' && oddzial_odleglosc($meta, $cel, $obwod) > ODDZIAL_PRZY_PROMIE_M) blad('Oddział nie znajduje drogi do bazy.', 409);
            if ($rodzaj === 'marsz' && !$trasa && oddzial_odleglosc($tu, $cel, $obwod) > ODDZIAL_ODCINEK_M) blad('Oddział nie znajduje drogi do tego miejsca.', 409);
            if ($rodzaj === 'przeczesz') {
                [$pas, $dlPas] = oddzial_punkty($we['pas'] ?? null, $meta, $obwod);
                if (!$pas) blad('Tego terenu nie da się przeczesać. Wskaż inne miejsce.', 409);
            }
            if ($rodzaj === 'analiza') {                             // drużyny rozchodzą się ze środka i wracają do bazy albo pod prom
                $r = (float) ($we['r'] ?? 0);
                if (!in_array((int) $r, ODDZIAL_ANALIZA_R, true)) blad('Wybierz wielkość obszaru.');
                $b = oddzial_baza($d, $teraz);
                $koniec = $b && $b['gotowa'] ? [$b['x'], $b['y']] : $prom;
                [$drogi, $czasy] = oddzial_drogi($we['drogi'] ?? null, count(oddzial_druzyny_listy($grupy[$grupa])), $meta, $koniec, $r, $obwod);
                $i = array_keys($czasy, max($czasy))[0];             // grupa na mapie: drużyna z najdłuższą trasą
                $pas = array_map(fn($q) => [$q[0], $q[1]], $drogi[$i]);
                $zadanie = (int) ceil(max($czasy));

                $zasieg = oddzial_zasieg_skanu($poziom);
                $dodatki = ['d' => $drogi, 'r' => (int) $r, 'z' => round($zasieg)];
                $analiza = ['drogi' => $drogi, 'meta' => $meta, 'zasieg' => $zasieg];
            }
        }
        if ($od === $teraz) oddzial_przerwij($d, $grupa, $teraz);
        $narada = (int) ceil(ODDZIAL_NARADA_S / $tempo); $marsz = (int) ceil($dl / (ODDZIAL_V_MARSZ * $tempo));
        $id = oddzial_zapisz_rozkaz($d, $grupa, $rodzaj, $tu, $cel, $trasa, $pas, (string) $u['login'], !in_array($rola, ['mg', 'kapitan', 'zastepca'], true), $od,
            $narada, $marsz, (int) ceil(max(1, $zadanie) / $tempo) + (int) ceil($dlPas / (ODDZIAL_V_PRZECZES * $tempo)), $tempo, $dodatki);
        // Skany trafiają do bazy od razu, z chwilą, w której się skończą; przerwanie rozkazu usuwa te, do których nie doszło.
        if ($analiza) {
            $skany = [];
            foreach ($analiza['drogi'] as $droga) $skany = array_merge($skany, oddzial_chwile_skanow($droga, $analiza['meta'], $od + $narada + $marsz, $tempo, $obwod));
            oddzial_zapisz_skany($d, $id, $skany, $analiza['zasieg']);
        } elseif ($rodzaj === 'skan') {
            oddzial_zapisz_skany($d, $id, [[$tu[0], $tu[1], $od + $narada + $marsz + (int) ceil(max(1, $zadanie) / $tempo)]], oddzial_zasieg_skanu($poziom));
        }
    });
    odpowiedz(desant_stan($u, $okret, $teraz));
}

// Podział: wskazane drużyny odchodzą z grupy jako nowa grupa i stają tam, gdzie grupa jest. Grupa macierzysta wykonuje
// dalej swój rozkaz. Najmniejsza grupa to drużyna (12 szturmowców); grupa 0 zatrzymuje dowodzenie i co najmniej drużynę.
function oddzial_podziel(array $u, array $we): never
{
    $teraz = czas_teraz();
    $okret = 0;
    oddzial_z_blokada((int) ($we['id'] ?? 0), function (array $d) use ($u, $we, $teraz, &$okret): void {
        $okret = (int) $d['okret_id'];
        $grupa = (int) ($we['grupa'] ?? 0);
        [$rola, , $grupy, $stan] = oddzial_przed_rozkazem($u, $d, $grupa, $teraz);
        $maska = 0;
        foreach ((array) ($we['druzyny'] ?? []) as $i) {
            if (!is_numeric($i) || (int) $i < 0 || (int) $i >= ODDZIAL_DRUZYN) blad('Nie ma takiej drużyny.');
            $maska |= 1 << (int) $i;
        }
        if (!$maska) blad('Wskaż drużyny, które odchodzą.');
        if (($grupy[$grupa] & $maska) !== $maska) blad('Te drużyny są w innej grupie. Odśwież konsolę.', 409);
        if ($maska === $grupy[$grupa]) blad('Przy grupie musi zostać co najmniej jedna drużyna.');
        $nr = 1; while (isset($grupy[$nr])) $nr++;
        $db = polaczenie_bazy();
        $zapisz = $db->prepare('INSERT INTO desanty_grupy (desant_id, nr, druzyny, utworzono_utc) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE druzyny=VALUES(druzyny)');
        $zapisz->execute([(int) $d['id'], $grupa, $grupy[$grupa] & ~$maska, czas_utc($teraz)]);
        $zapisz->execute([(int) $d['id'], $nr, $maska, czas_utc($teraz)]);
        $tu = [$stan['x'], $stan['y']];                              // nowa grupa staje w miejscu: obóz, patrol, czeka na rozkazy
        oddzial_zapisz_rozkaz($d, $nr, 'podzial', $tu, $tu, [], [], (string) $u['login'], !in_array($rola, ['mg', 'kapitan', 'zastepca'], true), $teraz, 0, 0, 0);
    });
    odpowiedz(desant_stan($u, $okret, $teraz));
}

// Łączenie: grupa dołącza do grupy „do”, gdy stoją najwyżej ODDZIAL_LACZENIE_M od siebie. Jej rozkaz się kończy, a drużyny
// przechodzą pod rozkaz grupy „do”. Grupa 0 nie znika: dołączając do innej, przejmuje ją (dowodzenie zostaje w grupie 0).
function oddzial_polacz(array $u, array $we): never
{
    $teraz = czas_teraz();
    $okret = 0;
    oddzial_z_blokada((int) ($we['id'] ?? 0), function (array $d) use ($u, $we, $teraz, &$okret): void {
        $okret = (int) $d['okret_id'];
        $grupa = (int) ($we['grupa'] ?? 0); $doGrupy = (int) ($we['do'] ?? -1);
        [, $przy, $grupy, $stan] = oddzial_przed_rozkazem($u, $d, $grupa, $teraz);
        if (!isset($grupy[$doGrupy]) || $doGrupy === $grupa) blad('Nie ma takiej grupy. Odśwież konsolę.', 409);
        $cel = oddzial_stan($d, $teraz, $przy, $doGrupy);
        $p = desant_planeta((int) $d['planeta_id']);
        if (oddzial_odleglosc([$stan['x'], $stan['y']], [$cel['x'], $cel['y']], desant_obwod($p['widok'] ?? ['srednica' => 12742])) > ODDZIAL_LACZENIE_M) {
            blad('Grupy są za daleko od siebie. Doprowadź jedną do drugiej (najwyżej ' . (int) ODDZIAL_LACZENIE_M . ' m).', 409);
        }
        // Znika grupa inna niż 0; jeśli łączy się grupa 0, to ona zostaje i przejmuje rozkaz drugiej.
        [$zostaje, $znika] = $doGrupy === 0 || $grupa === 0 ? [0, $grupa === 0 ? $doGrupy : $grupa] : [$doGrupy, $grupa];
        $db = polaczenie_bazy();
        $r = $grupa === 0 ? oddzial_ostatni_rozkaz((int) $d['id'], $znika, $teraz) : null;   // odczyt przed przerwaniem (kolejka przepada)
        oddzial_przerwij($d, $znika, $teraz);
        if ($grupa === 0) {                                          // grupa 0 dołącza do innej: przejmuje jej rozkaz i miejsce
            oddzial_przerwij($d, 0, $teraz);
            if ($r) {
                // Kopia z XP: skończony rozkaz już dał (albo da) XP oryginałem, przerwany oryginał nie da nic, więc XP daje kopia.
                $x = xp_dostepne(); $skonczony = oddzial_przebieg($r, $teraz)['faza'] === 'koniec';
                $db->prepare('INSERT INTO desanty_rozkazy (desant_id, grupa, rodzaj, start_x, start_y, cel_x, cel_y, trasa, login, od_porucznika, wydano_utc, narada_s, marsz_s, zadanie_s, przerwano_utc' . ($x ? ', tempo, xp_utc' : '') . ')
                    SELECT desant_id, 0, rodzaj, start_x, start_y, cel_x, cel_y, trasa, login, od_porucznika, wydano_utc, narada_s, marsz_s, zadanie_s, NULL' . ($x ? ', tempo, ' . ($skonczony ? 'UTC_TIMESTAMP()' : 'NULL') : '') . ' FROM desanty_rozkazy WHERE id=?')
                    ->execute([(int) $r['id']]);
                if ($r['przerwano_utc'] !== null) $db->prepare('UPDATE desanty_rozkazy SET przerwano_utc=? WHERE desant_id=? AND grupa=0 AND przerwano_utc IS NULL')
                    ->execute([$r['przerwano_utc'], (int) $d['id']]);
            }
        }
        $db->prepare('UPDATE desanty_grupy SET druzyny=? WHERE desant_id=? AND nr=?')->execute([$grupy[$zostaje] | $grupy[$znika], (int) $d['id'], $zostaje]);
        $db->prepare('DELETE FROM desanty_grupy WHERE desant_id=? AND nr=?')->execute([(int) $d['id'], $znika]);
        if (count($grupy) === 2) $db->prepare('DELETE FROM desanty_grupy WHERE desant_id=?')->execute([(int) $d['id']]);   // znów jeden oddział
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
