<?php
// Wyprawy na dzikie planety z ziarna (narzedzia/planety/MECHANIKA.md 12). Teren, obiekty i desant liczy przeglądarka
// z ziarna (narzedzia/planety/prototyp/index.html), serwer tylko łączy graczy: kto jest na której planecie, które
// miejsce w oddziale zajmuje (0–7 piesi, 8–11 na śmigaczach) i gdzie jest. Migracja 116.
//
//   POST api/?a=wyprawa_dolacz {ziarno, slot?, rola}  → {wyprawa, slot, start_s, gracze}
//        dołącza do trwającej wyprawy na tę planetę (aktywność w ostatnich 30 min) albo zakłada nową; slot zajęty
//        przez innego gracza → pierwszy wolny (najpierw śmigacze, potem piesi).
//   POST api/?a=wyprawa_stan {wyprawa, stan:{x,y,vx,vy,j,sx,sy,kat,kier,d}} → {slot, gracze}
//        zapisuje własny stan (ok. 4 razy na sekundę) i zwraca stan pozostałych.
//   POST api/?a=wyprawa_opusc {wyprawa}
//
// Ochrona przed teleportami: pozycja może przesunąć się najwyżej o PLANETY_V_MAKS m/s (śmigacz w turbo: 140 m/s)
// od ostatniego zapisu; dalszy skok jest przycinany. Jazda na śmigaczu tylko na miejscach 8–11.

declare(strict_types=1);

const PLANETY_SLOTY = 12;
const PLANETY_KOLEJNOSC = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0];
const PLANETY_V_MAKS = 160.0;          // m/s, z zapasem nad turbo śmigacza
const PLANETY_ZNIKA_S = 15;            // brak stanu przez tyle sekund zwalnia miejsce
const PLANETY_WYPRAWA_MIN = 30;        // wyprawa bez aktywności dłużej się kończy

function planety_dostepne(): bool
{
    static $jest = null;
    if ($jest === null) {
        try {
            polaczenie_bazy()->query('SELECT id FROM planety_wyprawy LIMIT 0');
            polaczenie_bazy()->query('SELECT slot FROM planety_wyprawy_gracze LIMIT 0');
            $jest = true;
        } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

function planety_rola(mixed $r): string
{
    return in_array($r, ['zwiadowca', 'naukowiec'], true) ? $r : 'zwiadowca';
}

// Pozostali gracze wyprawy (bez pytającego), z wiekiem ostatniego stanu w ms.
function planety_gracze(int $wyprawa, string $login): array
{
    $q = polaczenie_bazy()->prepare('SELECT slot, konto_login, rola, stan, UNIX_TIMESTAMP(dolaczyl_utc) AS od,
            TIMESTAMPDIFF(MICROSECOND, ts_utc, UTC_TIMESTAMP(3)) DIV 1000 AS wiek
        FROM planety_wyprawy_gracze WHERE wyprawa_id=? AND konto_login<>? AND ts_utc > UTC_TIMESTAMP(3) - INTERVAL ' . PLANETY_ZNIKA_S . ' SECOND');
    $q->execute([$wyprawa, $login]);
    $wynik = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $w) {
        $stan = json_decode((string) $w['stan'], true) ?: [];
        $wynik[] = ['slot' => (int) $w['slot'], 'nick' => (string) $w['konto_login'], 'rola' => (string) $w['rola'],
            'od' => (int) $w['od'], 'wiek' => max(0, (int) $w['wiek'])] + $stan;
    }
    return $wynik;
}

function planety_dolacz(array $u, array $we): never
{
    $db = polaczenie_bazy();
    $login = (string) $u['login'];
    $ziarno = (int) ($we['ziarno'] ?? -1);
    if ($ziarno < 0 || $ziarno > 4294967295) blad('Złe ziarno planety.');
    $rola = planety_rola($we['rola'] ?? null);
    $q = $db->prepare('SELECT id, TIMESTAMPDIFF(SECOND, utworzono_utc, UTC_TIMESTAMP()) FROM planety_wyprawy
        WHERE ziarno=? AND aktywnosc_utc > UTC_TIMESTAMP(3) - INTERVAL ' . PLANETY_WYPRAWA_MIN . ' MINUTE ORDER BY id DESC LIMIT 1');
    $q->execute([$ziarno]);
    [$id, $start] = $q->fetch(PDO::FETCH_NUM) ?: [0, 0];
    $id = (int) $id;
    if (!$id) {
        $db->prepare('INSERT INTO planety_wyprawy (ziarno, utworzono_utc, aktywnosc_utc) VALUES (?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))')->execute([$ziarno]);
        $id = (int) $db->lastInsertId();
        $start = 0;
    }
    // Zwalniamy miejsca nieaktywnych i własne poprzednie (gracz mógł zmienić miejsce albo przeładować stronę).
    $db->prepare('DELETE FROM planety_wyprawy_gracze WHERE wyprawa_id=? AND (konto_login=? OR ts_utc < UTC_TIMESTAMP(3) - INTERVAL ' . PLANETY_ZNIKA_S . ' SECOND)')
        ->execute([$id, $login]);
    $chce = isset($we['slot']) ? (int) $we['slot'] : 11;
    $kolejnosc = array_values(array_unique(array_merge([$chce], PLANETY_KOLEJNOSC)));
    $slot = null;
    $wstaw = $db->prepare('INSERT INTO planety_wyprawy_gracze (wyprawa_id, slot, konto_login, rola, dolaczyl_utc, ts_utc)
        VALUES (?, ?, ?, ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))');
    foreach ($kolejnosc as $s) {
        if ($s < 0 || $s >= PLANETY_SLOTY) continue;
        try { $wstaw->execute([$id, $s, $login, $rola]); $slot = $s; break; }
        catch (PDOException $e) { if (($e->errorInfo[1] ?? 0) !== 1062) throw $e; }   // miejsce zajęte: następne
    }
    if ($slot === null) blad('Oddział jest pełny: wszystkie 12 miejsc zajętych.', 409);
    $db->prepare('UPDATE planety_wyprawy SET aktywnosc_utc=UTC_TIMESTAMP(3) WHERE id=?')->execute([$id]);
    odpowiedz(['wyprawa' => $id, 'slot' => $slot, 'start_s' => (int) $start, 'gracze' => planety_gracze($id, $login)]);
}

function planety_stan(array $u, array $we): never
{
    $db = polaczenie_bazy();
    $login = (string) $u['login'];
    $id = (int) ($we['wyprawa'] ?? 0);
    $q = $db->prepare('SELECT slot, x, y, TIMESTAMPDIFF(MICROSECOND, ts_utc, UTC_TIMESTAMP(3)) / 1e6 FROM planety_wyprawy_gracze WHERE wyprawa_id=? AND konto_login=?');
    $q->execute([$id, $login]);
    $moj = $q->fetch(PDO::FETCH_NUM);
    if (!$moj) odpowiedz(['slot' => null, 'gracze' => [], 'komunikat' => 'Twoje miejsce w oddziale wygasło. Dołącz ponownie.']);
    [$slot, $x0, $y0, $dt] = [(int) $moj[0], (float) $moj[1], (float) $moj[2], max(0.05, (float) $moj[3])];
    $s = is_array($we['stan'] ?? null) ? $we['stan'] : [];
    $liczba = fn($k, $d = 0.0) => is_numeric($s[$k] ?? null) && is_finite((float) $s[$k]) ? (float) $s[$k] : $d;
    $x = $liczba('x', $x0); $y = $liczba('y', $y0);
    $d = hypot($x - $x0, $y - $y0);
    $maks = PLANETY_V_MAKS * $dt + 5.0;
    if ($d > $maks && ($x0 != 0.0 || $y0 != 0.0)) { $x = $x0 + ($x - $x0) * $maks / $d; $y = $y0 + ($y - $y0) * $maks / $d; }
    $jazda = !empty($s['j']) && $slot >= 8;
    $stan = ['x' => round($x, 2), 'y' => round($y, 2), 'vx' => round($liczba('vx'), 2), 'vy' => round($liczba('vy'), 2), 'j' => $jazda,
        'sx' => round($jazda ? $x : $liczba('sx', $x), 2), 'sy' => round($jazda ? $y : $liczba('sy', $y), 2),
        'kat' => round($liczba('kat'), 3), 'kier' => $liczba('kier') < 0 ? -1 : 1, 'd' => !empty($s['d'])];
    $db->prepare('UPDATE planety_wyprawy_gracze SET x=?, y=?, stan=?, rola=?, ts_utc=UTC_TIMESTAMP(3) WHERE wyprawa_id=? AND konto_login=?')
        ->execute([$x, $y, json_encode($stan), planety_rola($we['rola'] ?? null), $id, $login]);
    $db->prepare('UPDATE planety_wyprawy SET aktywnosc_utc=UTC_TIMESTAMP(3) WHERE id=?')->execute([$id]);
    odpowiedz(['slot' => $slot, 'gracze' => planety_gracze($id, $login)]);
}

function obsluz_planety(string $akcja, bool $post): void
{
    if (!in_array($akcja, ['wyprawa_dolacz', 'wyprawa_stan', 'wyprawa_opusc'], true)) return;
    if (!$post) blad('Zła metoda.', 405);
    $u = wymagaj_logowania();
    if (!planety_dostepne()) blad('Zaimportuj api/migracje/116_planety_wyprawy.sql.', 503);
    $we = wejscie();
    if ($akcja === 'wyprawa_dolacz') planety_dolacz($u, $we);
    if ($akcja === 'wyprawa_stan') planety_stan($u, $we);
    polaczenie_bazy()->prepare('DELETE FROM planety_wyprawy_gracze WHERE wyprawa_id=? AND konto_login=?')
        ->execute([(int) ($we['wyprawa'] ?? 0), (string) $u['login']]);
    odpowiedz(['ok' => true]);
}
