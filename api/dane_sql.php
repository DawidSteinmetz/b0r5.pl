<?php
// Dane aplikacji w tabelach SQL (zastępują dawne dokumenty JSON w datapad_dane).
//
// wczytaj($nazwa) i zmien($nazwa, fn) zostają takie jak dawniej: kod pracuje na tablicy PHP. Tablicę składa się
// z tabel opisanych w api/dane_sql_specy.php, a zmiana zapisuje tylko różnicę: wiersze nowe, zmienione i usunięte.
//
// Każda tabela kolekcji ma kolumny _rodzic (ścieżka rekordu nadrzędnego), _klucz (klucz w mapie albo id na liście)
// i _nr (kolejność na liście), a dalej kolumny znanych pól. Pole bez kolumny (dopisane przez edytor MG, nowa funkcja,
// wartość innego typu niż kolumna) trafia do tabeli dane_reszta jako ścieżka–typ–wartość — nic nie ginie.
//
// Spec węzła:
//   kolekcja: ['t' => tabela, 'jak' => 'mapa'|'lista', 'k' => [pole => typ], 'id' => pole (lista: klucz rekordu),
//              'dzieci' => [pole => węzeł]]
//   obiekt:   ['jak' => 'obiekt', 'dzieci' => [pole => węzeł]]   (bez tabeli; pola proste idą do reszty)
//   rekord:   ['t' => tabela, 'jak' => 'rekord', 'k' => …, 'dzieci' => …]   (jeden wiersz o kluczu '')
//   W kolekcji zamiast 'k': 'skalar' => typ (element to wartość prosta w kolumnie `wartosc`) albo 'el' => węzeł
//   (element to kolekcja, np. mapa konto → lista).
// Typy kolumn: s (napis), t (długi napis), i (liczba całkowita), f (ułamek), b (tak/nie). Sufiks „?”: NULL czyta się
// jako pole z wartością null; bez sufiksu NULL oznacza brak pola.

declare(strict_types=1);

require_once __DIR__ . '/dane_sql_specy.php';

const DSQL_SEP = '/';

// ---------- spec dokumentu ----------

// Nazwa dokumentu → [spec korzenia, ścieżka korzenia]. Dokumenty z numerem (kokpit_biblioteka_19217) dzielą tabele,
// a ich wiersze rozróżnia ścieżka korzenia (numer).
function dsql_dokument(string $nazwa): array
{
    if (isset(DSQL_DOKUMENTY[$nazwa])) return [DSQL_DOKUMENTY[$nazwa], ''];
    if (preg_match('/^(.+)_(\d+)$/', $nazwa, $m) && isset(DSQL_DOKUMENTY_NUMEROWANE[$m[1]])) return [DSQL_DOKUMENTY_NUMEROWANE[$m[1]], $m[2]];
    throw new RuntimeException("Dokument „{$nazwa}” nie ma tabel SQL (api/dane_sql_specy.php).");
}

// Klucz właściciela reszty dla pól prostych korzenia dokumentu.
function dsql_tabela_korzenia(string $nazwa): string
{
    return '#' . preg_replace('/_\d+$/', '', $nazwa);
}

// Wszystkie tabele kolekcji w specu (do odczytu i do budowy schematu).
function dsql_tabele(array $spec, array &$w = []): array
{
    if (isset($spec['t'])) $w[$spec['t']] = $spec;
    foreach ($spec['dzieci'] ?? [] as $d) dsql_tabele($d, $w);
    if (isset($spec['el'])) dsql_tabele($spec['el'], $w);
    return $w;
}

// ---------- ścieżki ----------

function dsql_seg($k): string
{
    return strtr((string) $k, ['%' => '%25', DSQL_SEP => '%2F']);
}

function dsql_odseg(string $s): string
{
    return strtr($s, ['%2F' => DSQL_SEP, '%25' => '%']);
}

function dsql_sciezka(string $a, $b): string
{
    return $a === '' ? dsql_seg($b) : $a . DSQL_SEP . dsql_seg($b);
}

// ---------- spłaszczanie: tablica PHP → wiersze ----------

// $w = ['tabele' => [tabela => [klucz wiersza => wiersz]], 'reszta' => [hash => wiersz]]
function dsql_splaszcz(string $nazwa, $dane): array
{
    [$spec, $korzen] = dsql_dokument($nazwa);
    $w = ['tabele' => [], 'reszta' => []];
    foreach (dsql_tabele($spec) as $t => $_) $w['tabele'][$t] = [];
    $wl = ['t' => dsql_tabela_korzenia($nazwa), 'r' => $korzen, 'k' => ''];
    if (!is_array($dane)) {
        dsql_reszta($w, $wl, '', $dane);
        return $w;
    }
    if (!$dane) {
        dsql_reszta_znacznik($w, $wl, '');
        return $w;
    }
    dsql_wezel($w, $spec, $dane, $korzen, $wl, '');
    return $w;
}

// Węzeł o wartości tablicowej. $wl — właściciel reszty (rekord albo korzeń), $p — ścieżka w reszcie właściciela.
function dsql_wezel(array &$w, array $spec, array $v, string $rodzic, array $wl, string $p): void
{
    // Rekord: jedna pozycja mapy o kluczu ''.
    if (($spec['jak'] ?? '') === 'rekord') {
        dsql_wezel($w, ['jak' => 'mapa'] + $spec, ['' => $v], $rodzic, $wl, $p);
        return;
    }
    if (($spec['jak'] ?? '') === 'obiekt') {
        if (!$v) { dsql_reszta_znacznik($w, $wl, $p); return; }
        foreach ($v as $pole => $x) {
            $sp = $spec['dzieci'][$pole] ?? null;
            $pp = dsql_sciezka($p, $pole);
            if ($sp !== null && is_array($x)) dsql_wezel($w, $sp, $x, dsql_sciezka($rodzic, '.' . $pole), $wl, $pp);
            else dsql_reszta($w, $wl, $pp, $x);
        }
        return;
    }
    // Kolekcja. Pusta: znacznik w reszcie właściciela, żeby po odczycie pole było pustą tablicą, a nie brakiem pola.
    if (!$v) { dsql_reszta_znacznik($w, $wl, $p); return; }
    $t = $spec['t'];
    $lista = ($spec['jak'] ?? 'lista') === 'lista';
    // Lista z kluczami tekstowymi (ktoś zrobił z niej mapę) — w całości do reszty, żeby klucze nie zginęły.
    if ($lista && !array_is_list($v)) { dsql_reszta($w, $wl, $p, $v); return; }
    $id = $spec['id'] ?? null;
    if ($lista && $id !== null) {
        // Klucz wiersza z pola id; powtórzone albo puste id — klucze z pozycji, żeby nic nie zginęło.
        $ids = [];
        foreach ($v as $x) {
            $k = is_array($x) && isset($x[$id]) && (is_string($x[$id]) || is_int($x[$id])) ? (string) $x[$id] : '';
            if ($k === '' || isset($ids[$k]) || mb_strlen($k) > 180 || $k[0] === '#') { $id = null; break; }
            $ids[$k] = true;
        }
    }
    $nr = 0;
    foreach ($v as $klucz => $x) {
        $k = $lista ? ($id !== null ? (string) $x[$id] : '#' . $nr) : (string) $klucz;
        if (mb_strlen($k) > 190) throw new RuntimeException("Klucz dłuższy niż 190 znaków w tabeli {$t}.");
        $wiersz = ['_rodzic' => $rodzic, '_klucz' => $k, '_nr' => $nr++];
        foreach ($spec['k'] ?? [] as $pole => $typ) $wiersz[$pole] = null;
        $wlR = ['t' => $t, 'r' => $rodzic, 'k' => $k];
        if (isset($spec['skalar'])) {
            $wiersz['wartosc'] = null;
            if (!is_array($x) && dsql_pasuje($spec['skalar'], $x)) $wiersz['wartosc'] = is_bool($x) ? (int) $x : $x;
            else dsql_reszta($w, $wlR, '', $x);
        } elseif (isset($spec['el'])) {
            if (is_array($x) && $x) dsql_wezel($w, $spec['el'], $x, dsql_sciezka($rodzic, $k), $wlR, '');
            else dsql_reszta($w, $wlR, '', $x);
        } elseif (!is_array($x)) {
            dsql_reszta($w, $wlR, '', $x);
        } elseif (!$x) {
            dsql_reszta_znacznik($w, $wlR, '');
        } else {
            $sciezkaR = dsql_sciezka($rodzic, $k);
            foreach ($x as $pole => $wart) {
                if (isset($spec['dzieci'][$pole]) && is_array($wart)) {
                    dsql_wezel($w, $spec['dzieci'][$pole], $wart, dsql_sciezka($sciezkaR, '.' . $pole), $wlR, dsql_seg($pole));
                } else {
                    dsql_pole($w, $wiersz, $spec['k'], (string) $pole, $wart, $wlR, dsql_seg($pole));
                }
            }
        }
        $w['tabele'][$t][$rodzic . "\x1F" . $k] = $wiersz;
    }
}

// Pole rekordu: kolumna, obiekt rozłożony na kolumny z przedrostkiem „pole__” albo reszta.
function dsql_pole(array &$w, array &$wiersz, array $kol, string $nazwa, $wart, array $wlR, string $p): void
{
    $typ = $kol[$nazwa] ?? null;
    if ($typ !== null && dsql_pasuje($typ, $wart)) {
        $wiersz[$nazwa] = is_bool($wart) ? (int) $wart : $wart;
        return;
    }
    if (is_array($wart) && $wart && dsql_ma_przedrostek($kol, $nazwa . '__')) {
        foreach ($wart as $pod => $x) dsql_pole($w, $wiersz, $kol, $nazwa . '__' . $pod, $x, $wlR, dsql_sciezka($p, $pod));
        return;
    }
    dsql_reszta($w, $wlR, $p, $wart);
}

function dsql_ma_przedrostek(array $kol, string $pre): bool
{
    static $cache = [];
    $k = md5(implode(',', array_keys($kol))) . $pre;
    if (!isset($cache[$k])) {
        $cache[$k] = false;
        foreach ($kol as $c => $_) if (str_starts_with($c, $pre)) { $cache[$k] = true; break; }
    }
    return $cache[$k];
}

function dsql_pasuje(string $typ, $v): bool
{
    if ($v === null) return str_ends_with($typ, '?');
    return match ($typ[0]) {
        's' => is_string($v) && mb_strlen($v) <= 255, // dłuższy napis — do reszty (kolumna VARCHAR(255))
        't' => is_string($v),
        'i' => is_int($v),
        'f' => is_float($v) || is_int($v),
        'b' => is_bool($v),
        default => false,
    };
}

// Wartość (także całe poddrzewo) w reszcie właściciela.
function dsql_reszta(array &$w, array $wl, string $p, $v): void
{
    if (is_array($v)) {
        if (!$v) { dsql_reszta_znacznik($w, $wl, $p); return; }
        foreach ($v as $k => $x) dsql_reszta($w, $wl, dsql_sciezka($p, $k), $x);
        return;
    }
    [$typ, $wart] = match (true) {
        $v === null => ['n', null],
        is_bool($v) => ['b', $v ? '1' : '0'],
        is_int($v) => ['i', (string) $v],
        is_float($v) => ['f', var_export($v, true)],
        default => ['s', (string) $v],
    };
    dsql_reszta_wiersz($w, $wl, $p, $typ, $wart);
}

function dsql_reszta_znacznik(array &$w, array $wl, string $p): void
{
    dsql_reszta_wiersz($w, $wl, $p, 'a', null);
}

function dsql_reszta_wiersz(array &$w, array $wl, string $p, string $typ, ?string $wart): void
{
    $h = md5($wl['t'] . "\x1F" . $wl['r'] . "\x1F" . $wl['k'] . "\x1F" . $p, true);
    $w['reszta'][$h] = ['h' => $h, 'tabela' => $wl['t'], 'rodzic' => $wl['r'], 'klucz' => $wl['k'], 'sciezka' => $p, 'typ' => $typ, 'wartosc' => $wart];
}

// ---------- odczyt: wiersze → tablica PHP ----------

// Zwraca null, gdy dokument nie ma żadnego wiersza (wczytaj() odda wtedy wartość domyślną).
function dsql_wczytaj(PDO $db, string $nazwa)
{
    [$spec, $korzen] = dsql_dokument($nazwa);
    $tabele = dsql_tabele($spec);
    $wiersze = [];
    $jest = false;
    foreach ($tabele as $t => $st) {
        $q = $korzen === ''
            ? $db->query("SELECT * FROM `{$t}` ORDER BY `_rodzic`, `_nr`")
            : $db->prepare("SELECT * FROM `{$t}` WHERE `_rodzic` = ? OR `_rodzic` LIKE ? ORDER BY `_rodzic`, `_nr`");
        if ($korzen !== '') $q->execute([$korzen, addcslashes($korzen, '%_\\') . DSQL_SEP . '%']);
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
            $wiersze[$t][$r['_rodzic']][] = $r;
            $nr[$t][$r['_rodzic'] . "\x1F" . $r['_klucz']] = (int) $r['_nr'];
            $jest = true;
        }
    }
    $GLOBALS['dsql_nr'][dsql_klucz_nr($db, $nazwa)] = $nr ?? [];
    // Reszta: pola proste korzenia i rekordów.
    $wlasciciele = array_merge([dsql_tabela_korzenia($nazwa)], array_keys($tabele));
    $in = implode(',', array_fill(0, count($wlasciciele), '?'));
    $sql = "SELECT tabela, rodzic, klucz, sciezka, typ, wartosc FROM dane_reszta WHERE tabela IN ({$in})";
    $par = $wlasciciele;
    if ($korzen !== '') {
        $sql .= ' AND (rodzic = ? OR rodzic LIKE ?)';
        array_push($par, $korzen, addcslashes($korzen, '%_\\') . DSQL_SEP . '%');
    }
    $q = $db->prepare($sql);
    $q->execute($par);
    $reszta = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $reszta[$r['tabela'] . "\x1F" . $r['rodzic'] . "\x1F" . $r['klucz']][] = $r;
        $jest = true;
    }
    if (!$jest) return null;
    $kontekst = ['wiersze' => $wiersze, 'reszta' => $reszta];
    $wl = dsql_tabela_korzenia($nazwa) . "\x1F" . $korzen . "\x1F";
    $wynik = dsql_zloz_wezel($kontekst, $spec, $korzen, $reszta[$wl] ?? [], '');
    return dsql_reszta_naloz($wynik ?? null, $reszta[$wl] ?? [], '');
}

// Składa węzeł spod ścieżki $rodzic. $resztaWl — wiersze reszty właściciela, $p — ścieżka węzła w tej reszcie.
// Zwraca null, gdy węzeł nie ma wierszy (o obecności pustego decyduje znacznik w reszcie).
function dsql_zloz_wezel(array &$ctx, array $spec, string $rodzic, array $resztaWl, string $p): ?array
{
    if (($spec['jak'] ?? '') === 'rekord') {
        $m = dsql_zloz_wezel($ctx, ['jak' => 'mapa'] + $spec, $rodzic, $resztaWl, $p);
        return $m === null ? null : (is_array($m['']) ? $m[''] : null);
    }
    if (($spec['jak'] ?? '') === 'obiekt') {
        $o = [];
        foreach ($spec['dzieci'] ?? [] as $pole => $sp) {
            $x = dsql_zloz_wezel($ctx, $sp, dsql_sciezka($rodzic, '.' . $pole), $resztaWl, dsql_sciezka($p, $pole));
            if ($x !== null) $o[$pole] = $x;
        }
        return $o ?: null;
    }
    $t = $spec['t'];
    $lista = ($spec['jak'] ?? 'lista') === 'lista';
    $wiersze = $ctx['wiersze'][$t][$rodzic] ?? [];
    if (!$wiersze) return null;
    $wynik = [];
    foreach ($wiersze as $r) {
        $rR = $ctx['reszta'][$t . "\x1F" . $rodzic . "\x1F" . $r['_klucz']] ?? [];
        if (isset($spec['skalar']) || isset($spec['el'])) {
            $rek = isset($spec['skalar'])
                ? ($r['wartosc'] === null ? null : dsql_typuj($spec['skalar'], $r['wartosc']))
                : dsql_zloz_wezel($ctx, $spec['el'], dsql_sciezka($rodzic, $r['_klucz']), $rR, '');
            $rek = dsql_reszta_naloz($rek, $rR, '');
            if ($lista) $wynik[] = $rek;
            else $wynik[$r['_klucz']] = $rek;
            continue;
        }
        $rek = [];
        foreach ($spec['k'] as $pole => $typ) {
            $v = $r[$pole];
            if ($v === null && !str_ends_with($typ, '?')) continue;
            $v = $v === null ? null : dsql_typuj($typ, $v);
            if (!str_contains($pole, '__')) { $rek[$pole] = $v; continue; }
            $ref = &$rek;
            $czesci = explode('__', $pole);
            foreach ($czesci as $i => $c) {
                if ($i === count($czesci) - 1) { $ref[$c] = $v; break; }
                if (!isset($ref[$c]) || !is_array($ref[$c])) $ref[$c] = [];
                $ref = &$ref[$c];
            }
            unset($ref);
        }
        $sciezkaR = dsql_sciezka($rodzic, $r['_klucz']);
        foreach ($spec['dzieci'] ?? [] as $pole => $sp) {
            $x = dsql_zloz_wezel($ctx, $sp, dsql_sciezka($sciezkaR, '.' . $pole), $rR, dsql_seg($pole));
            if ($x !== null) $rek[$pole] = $x;
        }
        $rek = dsql_reszta_naloz($rek, $rR, '');
        if ($lista) $wynik[] = $rek;
        else $wynik[$r['_klucz']] = $rek;
    }
    return $wynik;
}

// Nakłada wiersze reszty (ścieżki pod $p) na wartość. Wartość prosta zapisana pod samą ścieżką $p zastępuje całość.
function dsql_reszta_naloz($v, array $resztaWl, string $p)
{
    $pre = $p === '' ? '' : $p . DSQL_SEP;
    foreach ($resztaWl as $r) {
        $s = $r['sciezka'];
        if ($s === $p) {
            $x = dsql_reszta_wartosc($r);
            if ($r['typ'] === 'a') { if (!is_array($v)) $v = []; continue; }
            $v = $x;
            continue;
        }
        if ($pre !== '' && !str_starts_with($s, $pre)) continue;
        $czesci = array_map('dsql_odseg', explode(DSQL_SEP, substr($s, strlen($pre))));
        if (!is_array($v)) $v = [];
        $ref = &$v;
        foreach ($czesci as $i => $c) {
            if ($i === count($czesci) - 1) {
                if ($r['typ'] === 'a') { if (!isset($ref[$c]) || !is_array($ref[$c])) $ref[$c] = []; }
                else $ref[$c] = dsql_reszta_wartosc($r);
            } else {
                if (!isset($ref[$c]) || !is_array($ref[$c])) $ref[$c] = [];
                $ref = &$ref[$c];
            }
        }
        unset($ref);
    }
    return is_array($v) ? dsql_listy($v) : $v;
}

// Klucze 0..n-1 w kolejności → lista (tak samo, jak dawniej oddawał json_decode).
function dsql_listy(array $v): array
{
    foreach ($v as $k => $x) if (is_array($x)) $v[$k] = dsql_listy($x);
    $n = count($v);
    if ($n && !array_is_list($v) && count(array_filter(array_keys($v), 'is_int')) === $n) {
        $s = $v;
        ksort($s);
        if (array_keys($s) === range(0, $n - 1)) return $s;
    }
    return $v;
}

// Ułamek całkowity wraca jako int: przy strict_types int wolno podać tam, gdzie funkcja chce float, a odwrotnie nie.
function dsql_typuj(string $typ, $v)
{
    if ($typ[0] === 'f') {
        $f = (float) $v;
        return floor($f) === $f && abs($f) < 9.0e15 ? (int) $f : $f;
    }
    return match ($typ[0]) { 'i' => (int) $v, 'b' => (bool) (int) $v, default => (string) $v };
}

function dsql_reszta_wartosc(array $r)
{
    return match ($r['typ']) {
        'n' => null,
        'b' => $r['wartosc'] === '1',
        'i' => (int) $r['wartosc'],
        'f' => (float) $r['wartosc'],
        'a' => [],
        default => (string) $r['wartosc'],
    };
}

// ---------- zapis różnicy ----------

function dsql_zapisz(PDO $db, string $nazwa, $stare, $nowe): void
{
    $a = $stare === null ? ['tabele' => [], 'reszta' => []] : dsql_splaszcz($nazwa, $stare);
    $b = dsql_splaszcz($nazwa, $nowe);
    [$spec] = dsql_dokument($nazwa);
    $kNr = dsql_klucz_nr($db, $nazwa);
    $nrBazy = $stare === null ? [] : ($GLOBALS['dsql_nr'][$kNr] ?? []);
    $nrPo = [];
    foreach (dsql_tabele($spec) as $t => $st) {
        $stareW = $a['tabele'][$t] ?? [];
        // Kolejność w bazie (z ostatniego odczytu), nie z pozycji w tablicy: _nr po usunięciach ma luki.
        foreach ($stareW as $k => &$r) if (isset($nrBazy[$t][$k])) $r['_nr'] = $nrBazy[$t][$k];
        unset($r);
        $noweW = $b['tabele'][$t] ?? [];
        dsql_kolejnosc($stareW, $noweW);
        $usun = array_diff_key($stareW, $noweW);
        $wstaw = [];
        foreach ($noweW as $k => $r) {
            if (!isset($stareW[$k]) || dsql_rozne($stareW[$k], $r)) $wstaw[] = $r;
            $nrPo[$t][$k] = $r['_nr'];
        }
        dsql_usun($db, $t, array_values($usun));
        dsql_wstaw($db, $t, $wstaw);
    }
    $GLOBALS['dsql_nr'][$kNr] = $nrPo;
    $usun = array_diff_key($a['reszta'], $b['reszta']);
    foreach (array_chunk(array_keys($usun), 300) as $paczka) {
        $db->prepare('DELETE FROM dane_reszta WHERE h IN (' . implode(',', array_fill(0, count($paczka), '?')) . ')')->execute($paczka);
    }
    $wstaw = [];
    foreach ($b['reszta'] as $h => $r) if (!isset($a['reszta'][$h]) || $a['reszta'][$h] !== $r) $wstaw[] = $r;
    dsql_wstaw($db, 'dane_reszta', $wstaw);
}

// Porównanie ścisłe (1 i '1', 0 i null to dla bazy różne wartości).
function dsql_rozne(array $a, array $b): bool
{
    foreach ($b as $k => $v) if (($a[$k] ?? null) !== $v) return true;
    return false;
}

function dsql_klucz_nr(PDO $db, string $nazwa): string
{
    return spl_object_id($db) . ':' . $nazwa;
}

// Kolejność listy: rekordy, które zostają, zachowują dawny _nr, jeśli kolejność się nie zmieniła, a nowe dostają
// kolejne numery — usunięcie początku długiej listy (np. historii banku) nie przepisuje wszystkich wierszy.
function dsql_kolejnosc(array $stare, array &$nowe): void
{
    $wg = [];
    foreach ($nowe as $k => $r) $wg[$r['_rodzic']][] = $k;
    foreach ($wg as $klucze) {
        $prev = -1;
        $ok = true;
        $max = -1;
        $poNowym = false;
        foreach ($klucze as $k) {
            if (isset($stare[$k])) {
                $n = $stare[$k]['_nr'];
                if ($n <= $prev || $poNowym) { $ok = false; break; }
                $prev = $n;
                $max = max($max, $n);
            } else {
                $poNowym = true;
            }
        }
        if (!$ok) continue; // zostaje numeracja 0..n-1 ze spłaszczenia
        foreach ($klucze as $k) $nowe[$k]['_nr'] = isset($stare[$k]) ? $stare[$k]['_nr'] : ++$max;
    }
}

function dsql_usun(PDO $db, string $t, array $wiersze): void
{
    foreach (array_chunk($wiersze, 200) as $paczka) {
        $war = implode(' OR ', array_fill(0, count($paczka), '(`_rodzic` = ? AND `_klucz` = ?)'));
        $par = [];
        foreach ($paczka as $r) array_push($par, $r['_rodzic'], $r['_klucz']);
        $db->prepare("DELETE FROM `{$t}` WHERE {$war}")->execute($par);
    }
}

function dsql_wstaw(PDO $db, string $t, array $wiersze): void
{
    if (!$wiersze) return;
    $kol = array_keys($wiersze[0]);
    $lista = '`' . implode('`,`', $kol) . '`';
    $akt = implode(',', array_map(fn($c) => "`{$c}` = VALUES(`{$c}`)", $kol));
    $jeden = '(' . implode(',', array_fill(0, count($kol), '?')) . ')';
    foreach (array_chunk($wiersze, 200) as $paczka) {
        $par = [];
        foreach ($paczka as $r) foreach ($kol as $c) $par[] = $r[$c];
        $db->prepare("INSERT INTO `{$t}` ({$lista}) VALUES " . implode(',', array_fill(0, count($paczka), $jeden)) . " ON DUPLICATE KEY UPDATE {$akt}")->execute($par);
    }
}

// ---------- przeniesienie dawnego dokumentu JSON (jednorazowe, do usunięcia po migracji 146) ----------

// Dokument jeszcze bez wierszy w tabelach, a z wierszem w datapad_dane: przepisuje go do tabel i kasuje wiersz JSON.
function dsql_przenies_json(PDO $db, string $nazwa)
{
    static $jestTabela = [];
    $kl = spl_object_id($db);
    if (!array_key_exists($kl, $jestTabela)) {
        try {
            $jestTabela[$kl] = (bool) $db->query("SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'datapad_dane'")->fetchColumn();
        } catch (Throwable $e) {
            $jestTabela[$kl] = false;
        }
    }
    if (!$jestTabela[$kl]) return null;
    $wlasna = !$db->inTransaction();
    if ($wlasna) $db->beginTransaction();
    try {
        $q = $db->prepare('SELECT payload FROM datapad_dane WHERE nazwa = ? FOR UPDATE');
        $q->execute([$nazwa]);
        $p = $q->fetchColumn();
        if ($p === false) {
            if ($wlasna) $db->commit();
            return null;
        }
        $dane = json_decode((string) $p, true);
        // Stare CV graczy w karcie postaci (sprzed tabel eote_cv_*) idą do tabel CV, nie do kart.
        if ($nazwa === 'karty' && is_array($dane) && function_exists('eote_sql_zapisz')) {
            foreach ($dane as $uid => &$k) {
                if (!is_array($k['eote'] ?? null)) continue;
                if (eote_sql_odczytaj('legacy_uid', (string) $uid) === null) eote_sql_zapisz('legacy_uid', (string) $uid, $k['eote']);
                unset($k['eote']);
            }
            unset($k);
        }
        if (dsql_wczytaj($db, $nazwa) === null && $dane !== null) dsql_zapisz($db, $nazwa, null, $dane);
        $db->prepare('DELETE FROM datapad_dane WHERE nazwa = ?')->execute([$nazwa]);
        if ($wlasna) $db->commit();
        return $dane;
    } catch (Throwable $e) {
        if ($wlasna && $db->inTransaction()) $db->rollBack();
        throw $e;
    }
}

// Wszystkie dokumenty z datapad_dane naraz (cron, panel MG). Zwraca nazwy przeniesionych.
function dsql_przenies_wszystko(PDO $db): array
{
    try {
        $nazwy = $db->query('SELECT nazwa FROM datapad_dane')->fetchAll(PDO::FETCH_COLUMN);
    } catch (Throwable $e) {
        return [];
    }
    $w = [];
    foreach ($nazwy as $n) {
        try {
            dsql_dokument((string) $n);
        } catch (Throwable $e) {
            continue; // dokument martwy (np. dawna giełda) — usuwa go migracja 146
        }
        dsql_przenies_json($db, (string) $n);
        $w[] = (string) $n;
    }
    return $w;
}

// ---------- wczytaj() / zmien() ----------

function baza_dokumentu(string $nazwa): PDO
{
    return in_array($nazwa, DOKUMENTY_WSPOLNE, true) ? polaczenie_kont() : polaczenie_bazy();
}

function wczytaj(string $nazwa, $domyslne = [])
{
    if (function_exists('pomiar_licz')) pomiar_licz($nazwa); // licznik odczytów (api/pomiar), jeśli jest
    $db = baza_dokumentu($nazwa);
    $v = dsql_wczytaj($db, $nazwa) ?? dsql_przenies_json($db, $nazwa);
    return $v ?? $domyslne;
}

// Blokada dokumentu. Najpierw SELECT … FOR UPDATE: INSERT IGNORE na istniejącym wierszu bierze blokadę wspólną i dwa
// jednoczesne zapisy zakleszczały się przy jej podnoszeniu (gracz dostawał błąd 500). Wiersz powstaje tylko raz.
function dsql_zablokuj(PDO $db, string $nazwa): void
{
    $q = $db->prepare('SELECT nazwa FROM dane_blokady WHERE nazwa = ? FOR UPDATE');
    $q->execute([$nazwa]);
    if ($q->fetchColumn() !== false) return;
    $db->prepare('INSERT IGNORE INTO dane_blokady (nazwa) VALUES (?)')->execute([$nazwa]);
    $q->execute([$nazwa]);
}

// Odczyt-zmiana-zapis w transakcji z blokadą dokumentu, żeby zapisy się nie nadpisały.
function zmien(string $nazwa, callable $fn, $domyslne = [])
{
    $db = baza_dokumentu($nazwa);
    // Zapis wewnątrz innego zapisu na tym samym połączeniu (np. bank w trakcie zmiany firm) dołącza do
    // zewnętrznej transakcji — PDO nie pozwala otworzyć drugiej. Zatwierdza i wycofuje ten zewnętrzny.
    $zagniezdzony = $db->inTransaction();
    // Zakleszczenie (1213) albo za długie czekanie na blokadę (1205), zanim $fn cokolwiek policzy: jeszcze raz od początku.
    for ($proba = 1; ; $proba++) {
        if (!$zagniezdzony) $db->beginTransaction();
        try {
            dsql_zablokuj($db, $nazwa);
            break;
        } catch (Throwable $e) {
            if (!$zagniezdzony && $db->inTransaction()) $db->rollBack();
            if (!$zagniezdzony && $proba < 3 && $e instanceof PDOException && in_array((int) ($e->errorInfo[1] ?? 0), [1213, 1205], true)) continue;
            throw $e;
        }
    }
    try {
        $stare = dsql_wczytaj($db, $nazwa) ?? dsql_przenies_json($db, $nazwa);
        $dane = $stare ?? $domyslne;
        $wynik = $fn($dane);
        dsql_zapisz($db, $nazwa, $stare, $dane);
        if (!$zagniezdzony) $db->commit();
        if ($nazwa === 'uzytkownicy') unset($GLOBALS['uzytkownicy_pamiec']); // uzytkownicy(): wczytaj na nowo
        if ($nazwa === 'katalog' && function_exists('katalog_ograniczone_zapomnij')) katalog_ograniczone_zapomnij(); // api/firmy.php
        return $wynik;
    } catch (Throwable $e) {
        if (!$zagniezdzony && $db->inTransaction()) $db->rollBack();
        if ($nazwa === 'uzytkownicy') unset($GLOBALS['uzytkownicy_pamiec']);
        throw $e;
    }
}
