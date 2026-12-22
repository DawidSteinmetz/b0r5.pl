<?php
// Nasłuch sygnału awaryjnego wraku Jedi i czujniki po skoku w nieznane (narzedzia/planety/MECHANIKA.md 14).
// Migracja 120 (wymaga 118: wrak w planety_wraki).
//
// Wrak nadaje cichutki sygnał awaryjny, który ginie w szumie galaktyki. Żeby wyłowić nadawcę, trzeba ustawić
// 12 parametrów nasłuchu (liczby całkowite) w czterech etapach: nośna → demodulacja → dekodowanie → odszyfrowanie.
// Właściwe wartości wynikają z ziarna wraku i nigdy nie trafiają do przeglądarki gracza (MG je widzi). Serwer
// odsyła tylko jakość każdego etapu; etap ujawnia się dopiero, gdy poprzednie trzymają sygnał. Wszystkie 12
// dokładnie → treść wiadomości i współrzędne nadawcy z błędem 0,3–0,6 pc (gwiazdę katalog łapie z 1 pc).
//
//   GET  api/?a=nasluch_dostep                 → {przyznano, zainstalowano, odkodowano, parametry?, mg?}
//   POST api/?a=nasluch_instaluj               → kartridż w tablecie, aplikacja „Nasłuch” na pulpicie
//   POST api/?a=nasluch_strojenie {wartosci}   → {etapy:[{lacznie, etap|null}], tekst, wspolrzedne?}
//   POST api/?a=nasluch_przyznaj {login}       (MG) przyznaje kartridż kolejnemu kontu
//   GET  api/?a=czujniki_odkrycia              → ostatnie odczyty czujników jednostek konta po skokach

declare(strict_types=1);

require_once __DIR__ . '/planety.php';

// [klucz, nazwa, jednostka, min, max, szerokość odbioru, kąt (zawija się)]
const NASLUCH_PARAMETRY = [
    ['nosna', 'Częstotliwość nośnej', 'MHz', 1000, 9999, 2000, false],
    ['pasmo', 'Szerokość pasma', 'kHz', 1, 250, 60, false],
    ['polaryzacja', 'Polaryzacja', '°', 0, 359, 90, true],
    ['modulacja', 'Indeks modulacji', '', 1, 99, 25, false],
    ['symbole', 'Szybkość symboli', 'Bd', 10, 9999, 2500, false],
    ['faza', 'Przesunięcie fazy', '°', 0, 359, 90, true],
    ['kod', 'Kod rozpraszający', '', 1, 4095, 1000, false],
    ['przeplot', 'Głębokość przeplotu', '', 1, 256, 64, false],
    ['korekcja', 'Korekcja błędów', '', 1, 64, 16, false],
    ['klucz_a', 'Klucz A', '', 0, 999, 250, false],
    ['klucz_b', 'Klucz B', '', 0, 999, 250, false],
    ['klucz_c', 'Klucz C', '', 0, 999, 250, false],
];
const NASLUCH_ETAPY = ['Nośna', 'Demodulacja', 'Dekodowanie', 'Odszyfrowanie'];
const NASLUCH_ZACZEP = 0.35;          // tyle musi trzymać łańcuch poprzednich etapów, żeby było widać następny

function nasluch_dostepny(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT konto_login FROM nasluch_moduly LIMIT 0'); polaczenie_bazy()->query('SELECT id FROM czujniki_odkrycia LIMIT 0'); $jest = true; }
        catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

function nasluch_modul(string $login): ?array
{
    if (!nasluch_dostepny()) return null;
    $q = polaczenie_bazy()->prepare('SELECT * FROM nasluch_moduly WHERE LOWER(konto_login)=LOWER(?)');
    $q->execute([$login]);
    return $q->fetch(PDO::FETCH_ASSOC) ?: null;
}

// Właściwe ustawienia z ziarna wraku.
function nasluch_rozwiazanie(array $wrak): array
{
    $z = (int) $wrak['ziarno_wraku'];
    $w = [];
    foreach (NASLUCH_PARAMETRY as $i => [, , , $min, $max]) $w[] = $min + proto_hash($z, $i, 1301) % ($max - $min + 1);
    return $w;
}

// Jakość odbioru jednego parametru: szeroki stok (słychać, że gdzieś tu jest) i ostry szczyt przy samym celu,
// żeby różnica o 1 była widoczna.
function nasluch_jakosc_parametru(int $v, int $cel, array $p): float
{
    $e = abs($v - $cel);
    if ($p[6]) $e = min($e, 360 - $e);
    return (0.75 + 0.25 / (1 + $e * $e)) / (1 + ($e / $p[5]) ** 2);
}

// Współrzędne nadawcy z błędem 0,3–0,6 pc (stałym dla wraku), zaokrąglone do 0,1 pc.
function nasluch_wspolrzedne(array $wrak): array
{
    $z = (int) $wrak['ziarno_wraku'];
    $kat = proto_hash($z, 5, 1307) / 4294967296 * 2 * M_PI;
    $r = 0.3 + 0.3 * proto_hash($z, 6, 1307) / 4294967296;
    return ['x' => round($wrak['x'] + cos($kat) * $r, 1), 'y' => round($wrak['y'] + sin($kat) * $r, 1)];
}

function nasluch_tekst(array $wrak, float $jakosc, bool $pelny): string
{
    $wsp = nasluch_wspolrzedne($wrak);
    $t = sprintf('…tu Rycerz Jedi Saar Velunn z pokładu „Gwiezdnego Pielgrzyma”. Rozbici na %d. planecie od gwiazdy %s. '
        . 'Pozycja w przybliżeniu X %s, Y %s. Napęd zniszczony, ocaleni idą ku wzgórzom. Holokron zabezpieczony. '
        . 'Kto to słyszy: niech Moc będzie z wami…',
        (int) $wrak['planeta_nr'] + 1, $pelny ? $wrak['gwiazda'] : '????', number_format($wsp['x'], 1, ',', ''), number_format($wsp['y'], 1, ',', ''));
    if ($pelny) return $t;
    // Zakłócenia: znak przechodzi, gdy jego „próg” z ziarna jest poniżej jakości; cyfry dopiero blisko celu,
    // żeby z częściowego odbioru nie dało się odczytać pozycji.
    $znaki = mb_str_split($t); $szum = mb_str_split('░▒▓·:;/\\|#');
    $z = (int) $wrak['ziarno_wraku'];
    foreach ($znaki as $i => $c) {
        if ($c === ' ') continue;
        $prog = proto_hash($z, $i, 1311) / 4294967296;
        if (ctype_digit($c) || $c === '?') $prog = 0.97 + 0.03 * $prog;
        if ($jakosc < $prog) $znaki[$i] = $szum[proto_hash($z + (int) floor($jakosc * 50), $i, 1313) % count($szum)];
    }
    return implode('', $znaki);
}

function nasluch_strojenie(array $wrak, array $wartosci): array
{
    $cel = nasluch_rozwiazanie($wrak);
    $etapy = []; $lacznie = 1.0; $dokladnie = true;
    for ($e = 0; $e < 4; $e++) {
        $q = 1.0;
        for ($k = 0; $k < 3; $k++) {
            $i = $e * 3 + $k; $p = NASLUCH_PARAMETRY[$i];
            $v = max($p[3], min($p[4], (int) ($wartosci[$i] ?? $p[3])));
            $q *= nasluch_jakosc_parametru($v, $cel[$i], $p);
            if ($v !== $cel[$i]) $dokladnie = false;
        }
        $widac = $lacznie >= NASLUCH_ZACZEP;
        $lacznie *= $q;
        $etapy[] = ['nazwa' => NASLUCH_ETAPY[$e], 'etap' => $widac ? round($q, 5) : null, 'lacznie' => $widac ? round($lacznie, 5) : null];
    }
    $wynik = ['etapy' => $etapy, 'jakosc' => round($lacznie, 5), 'tekst' => nasluch_tekst($wrak, $lacznie, $dokladnie), 'odkodowano' => $dokladnie];
    if ($dokladnie) $wynik['wspolrzedne'] = nasluch_wspolrzedne($wrak);
    return $wynik;
}

// ---------- czujniki po wyjściu ze skoku ----------

// Konta, które widzą jednostkę (jej załoga i dowódcy).
function czujniki_konta(int $obiektId): array
{
    $q = polaczenie_bazy()->prepare('SELECT konto_login FROM mapa_obiekty_dostep WHERE obiekt_id=?');
    $q->execute([$obiektId]);
    return array_map('strval', $q->fetchAll(PDO::FETCH_COLUMN));
}

// Ukryta planeta z bazy staje się znana kontom jednostki. Zwraca true, gdy choć jedno konto jej nie znało.
function czujniki_odkryj_planete(int $planetaId, array $konta): bool
{
    $nowa = false;
    $q = polaczenie_bazy()->prepare('INSERT IGNORE INTO planety_widocznosc_konta (planeta_id, konto_login) VALUES (?, ?)');
    widocznosc_zmieniona(); // api/widocznosc.php: pamięć ukrytych planet od nowa
    foreach ($konta as $login) {
        if (mapa_planeta_widoczna($planetaId, ['login' => $login, 'rola' => ''])) continue;
        $q->execute([$planetaId, $login]);
        $nowa = $nowa || $q->rowCount() > 0;
    }
    return $nowa;
}

function czujniki_zapisz(int $obiektId, string $rodzaj, string $opis, float $x, float $y, ?int $planeta = null): void
{
    polaczenie_bazy()->prepare('INSERT INTO czujniki_odkrycia (obiekt_id, rodzaj, opis, x, y, planeta_id, utc) VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())')
        ->execute([$obiektId, $rodzaj, mb_substr($opis, 0, 255), $x, $y, $planeta]);
}

// Wołane z floty.php po każdym zakończonym skoku jednostki. $planeta — planeta, przy której jednostka wyszła
// (także ukryta: skok w nieznane prosto w układ, którego konto nie zna). Ta sama procedura dla gwiazd szumu
// i dla planet z bazy, których gracz nie ma: czujniki sięgają KATALOG_ZASIEG_PC. Pusta przestrzeń też trafia
// do dziennika, żeby gracz wiedział, że skok nic nie dał. Błąd nie może zatrzymać ruchu floty.
function czujniki_po_skoku(float $x, float $y, int $obiektId, ?int $planeta): void
{
    try {
        // Wprost na orbitę nieodkrytej planety może skoczyć tylko MG. Jej gwiazda też trafia wtedy do katalogu.
        $gwiazda = $planeta && !uklad_nieodkryty($planeta) ? null : katalog_po_skoku($x, $y, $obiektId);
        if (!nasluch_dostepny()) return;
        $konta = czujniki_konta($obiektId);
        $db = polaczenie_bazy();
        $cos = false;
        if ($planeta && uklad_z_szumu($planeta)) {              // tylko zapis wizyty: do swojej mapy gracz dodaje układ sam
            $q = $db->prepare('SELECT 1 FROM czujniki_odkrycia WHERE obiekt_id=? AND planeta_id=? LIMIT 1');
            $q->execute([$obiektId, $planeta]);
            if (!$q->fetchColumn()) {
                $n = $db->prepare('SELECT nazwa FROM mapa_planety WHERE id=?'); $n->execute([$planeta]);
                czujniki_zapisz($obiektId, 'planeta', 'Układ z katalogu: ' . $n->fetchColumn() . '. Można go dodać do własnej mapy.', $x, $y, $planeta);
            }
            return;
        }
        if ($planeta) {
            if (czujniki_odkryj_planete($planeta, $konta)) {
                $n = $db->prepare('SELECT nazwa FROM mapa_planety WHERE id=?'); $n->execute([$planeta]);
                czujniki_zapisz($obiektId, 'planeta', 'Nieznany układ: ' . $n->fetchColumn() . '. Dodano do map nawigacyjnych.', $x, $y, $planeta);
            }
            return;                                         // w znanym układzie czujniki nie mają czego notować
        }
        if ($gwiazda) {
            czujniki_zapisz($obiektId, 'gwiazda', ($gwiazda['nowa'] ? 'Nowa gwiazda w katalogu: ' : 'Gwiazda z katalogu: ') . $gwiazda['oznaczenie']
                . ' (' . $gwiazda['typ'] . ', planet: ' . $gwiazda['planety'] . ').' . planety_opis_krotki($gwiazda), (float) $gwiazda['x'], (float) $gwiazda['y']);
            $cos = true;
        }
        $r = KATALOG_ZASIEG_PC;
        $q = $db->prepare('SELECT id, nazwa, x, y FROM mapa_planety WHERE x BETWEEN ? AND ? AND y BETWEEN ? AND ? AND POW(x-?,2)+POW(y-?,2) <= ?');
        $q->execute([$x - $r, $x + $r, $y - $r, $y + $r, $x, $y, $r * $r]);
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $p) {
            if (uklad_z_szumu((int) $p['id']) || !czujniki_odkryj_planete((int) $p['id'], $konta)) continue;
            czujniki_zapisz($obiektId, 'planeta', 'Nieznany układ w zasięgu czujników: ' . $p['nazwa'] . '. Dodano do map nawigacyjnych.', (float) $p['x'], (float) $p['y'], (int) $p['id']);
            $cos = true;
        }
        if (!$cos) czujniki_zapisz($obiektId, 'pusto', 'Pusta przestrzeń. W zasięgu czujników nie ma gwiazd ani planet.', $x, $y);
    } catch (Throwable $e) {
        dziennik_bledow('czujniki po skoku: ' . $e->getMessage());
    }
}

function obsluz_nasluch(string $akcja, bool $post): void
{
    if (!in_array($akcja, ['nasluch_dostep', 'nasluch_instaluj', 'nasluch_strojenie', 'nasluch_przyznaj', 'czujniki_odkrycia'], true)) return;
    $u = wymagaj_logowania();
    $mg = ($u['rola'] ?? '') === 'mg';
    if (!nasluch_dostepny()) {
        if ($akcja === 'nasluch_dostep') odpowiedz(['przyznano' => false]);
        blad('Zaimportuj api/migracje/120_nasluch_sygnal.sql.', 503);
    }
    $login = (string) $u['login'];
    $m = nasluch_modul($login);
    $parametry = array_map(fn($p) => ['klucz' => $p[0], 'nazwa' => $p[1], 'jednostka' => $p[2], 'min' => $p[3], 'max' => $p[4], 'kat' => $p[6]], NASLUCH_PARAMETRY);

    if ($akcja === 'nasluch_dostep') {
        if ($m && instancja_kod() === null) quest_wrak_zapewnij();
        $o = ['przyznano' => (bool) $m, 'zainstalowano' => (bool) ($m['zainstalowano_utc'] ?? null), 'odkodowano' => (bool) ($m['odkodowano_utc'] ?? null), 'mg' => $mg];
        if ($o['zainstalowano'] || $mg) $o += ['parametry' => $parametry, 'etapy' => NASLUCH_ETAPY];
        if ($mg) {
            $w = wrak_jedi();
            $o['rozwiazanie'] = $w ? nasluch_rozwiazanie($w) : null;
            $o['wspolrzedne'] = $w ? nasluch_wspolrzedne($w) : null;
            $o['moduly'] = polaczenie_bazy()->query('SELECT konto_login, przyznano_utc, zainstalowano_utc, proby, odkodowano_utc FROM nasluch_moduly ORDER BY przyznano_utc')->fetchAll(PDO::FETCH_ASSOC);
        }
        odpowiedz($o);
    }
    if ($akcja === 'czujniki_odkrycia') {
        $q = polaczenie_bazy()->prepare($mg
            ? 'SELECT c.rodzaj, c.opis, c.x, c.y, c.utc, o.nazwa AS jednostka FROM czujniki_odkrycia c JOIN mapa_obiekty o ON o.id=c.obiekt_id ORDER BY c.id DESC LIMIT 30'
            : 'SELECT c.rodzaj, c.opis, c.x, c.y, c.utc, o.nazwa AS jednostka FROM czujniki_odkrycia c JOIN mapa_obiekty o ON o.id=c.obiekt_id
               JOIN mapa_obiekty_dostep d ON d.obiekt_id=c.obiekt_id AND LOWER(d.konto_login)=LOWER(?) ORDER BY c.id DESC LIMIT 30');
        $q->execute($mg ? [] : [$login]);
        odpowiedz(['odczyty' => $q->fetchAll(PDO::FETCH_ASSOC)]);
    }
    if (!$post) blad('Zła metoda.', 405);
    $we = wejscie();
    if ($akcja === 'nasluch_przyznaj') {
        wymagaj_mg();
        $kto = trim((string) ($we['login'] ?? ''));
        if ($kto === '') blad('Podaj login konta.');
        polaczenie_bazy()->prepare('INSERT IGNORE INTO nasluch_moduly (konto_login, przyznano_utc, przyznal) VALUES (?, UTC_TIMESTAMP(), ?)')->execute([$kto, $login]);
        if (instancja_kod() === null) quest_wrak_zapewnij();
        odpowiedz(['ok' => true]);
    }
    if (!$m && !$mg) blad('Tablet nie ma modułu nasłuchu.', 403);
    if ($akcja === 'nasluch_instaluj') {
        if ($m) polaczenie_bazy()->prepare('UPDATE nasluch_moduly SET zainstalowano_utc=COALESCE(zainstalowano_utc, UTC_TIMESTAMP()) WHERE konto_login=?')->execute([$m['konto_login']]);
        odpowiedz(['ok' => true]);
    }
    // nasluch_strojenie
    if ($m && !$m['zainstalowano_utc']) blad('Najpierw zainstaluj kartridż nasłuchu.');
    $wartosci = $we['wartosci'] ?? null;
    if (!is_array($wartosci) || count($wartosci) !== count(NASLUCH_PARAMETRY)) blad('Podaj 12 parametrów nasłuchu.');
    $w = wrak_jedi();
    if (!$w) blad('W eterze tylko szum.', 503);
    $r = nasluch_strojenie($w, array_map('intval', array_values($wartosci)));
    if ($m) polaczenie_bazy()->prepare('UPDATE nasluch_moduly SET proby=proby+1' . ($r['odkodowano'] ? ', odkodowano_utc=COALESCE(odkodowano_utc, UTC_TIMESTAMP())' : '') . ' WHERE konto_login=?')
        ->execute([$m['konto_login']]);
    odpowiedz($r);
}
