<?php
// Doświadczenie drużyn desantu (narzedzia/planety/MECHANIKA.md 27, migracja 136). Akcje obsługuje api/desant.php.
//
//   POST api/?a=desant_quest {id, grupa, quest, ziarno, w}      grupa dotarła do celu questa (wrak: żeton jak w wrak_zglos)
//   POST api/?a=desant_xp_premia {id, druzyny, xp, powod}        (MG) premia XP dla drużyn Sentinela za quest albo akcję
//
// XP zdobywa drużyna (12 szturmowców): drużyna d Sentinela nr N okrętu O przechodzi z desantu na desant. XP to suma wpisów
// w oddzialy_xp. Za każdy ukończony rozkaz w terenie drużyny grupy dostają stałą kwotę (przerwany rozkaz nie daje nic),
// za cel questa dużą premię, a MG może dać premię za quest, którego serwer sam nie rozpozna. Poziom drużyny przyspiesza
// grupę: naradę, marsz, przeczesywanie, budowę bazy i kopanie okopów.

declare(strict_types=1);

const ODDZIAL_XP_ROZKAZ = ['marsz' => 5, 'przeczesz' => 15, 'kordon' => 5, 'obrona' => 5, 'kryj' => 5, 'skan' => 10, 'baza' => 30, 'powrot' => 3, 'okop' => 15, 'analiza' => 40, 'oslona' => 5];
const ODDZIAL_XP_QUEST = ['wrak_jedi' => [100, 'Odnaleziony wrak statku Jedi']];
const ODDZIAL_XP_PROGI = [0, 100, 250, 500, 1000];   // XP potrzebne do poziomu 1, 2, 3, 4, 5
const ODDZIAL_XP_TEMPO = 0.08;                        // tyle szybciej za każdy poziom ponad pierwszy

function xp_dostepne(): bool
{
    static $jest = null;
    if ($jest === null) {
        try {
            polaczenie_bazy()->query('SELECT xp_utc, tempo FROM desanty_rozkazy LIMIT 0');
            polaczenie_bazy()->query('SELECT klucz FROM oddzialy_xp LIMIT 0');
            $jest = true;
        } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

function xp_poziom(int $xp): int
{
    $p = 0;
    foreach (ODDZIAL_XP_PROGI as $i => $prog) if ($xp >= $prog) $p = $i + 1;
    return max(1, $p);
}

// XP drużyn Sentinela: [0 => xp, …, 5 => xp].
function xp_druzyn(int $okret, int $sentinel): array
{
    $w = array_fill(0, ODDZIAL_DRUZYN, 0);
    if (!xp_dostepne()) return $w;
    $q = polaczenie_bazy()->prepare('SELECT druzyna, SUM(xp) FROM oddzialy_xp WHERE okret_id=? AND sentinel=? GROUP BY druzyna');
    $q->execute([$okret, $sentinel]);
    foreach ($q->fetchAll(PDO::FETCH_NUM) as [$dr, $xp]) if (isset($w[(int) $dr])) $w[(int) $dr] = max(0, (int) $xp);
    return $w;
}

// Poziom grupy (średni poziom jej drużyn, w dół) i jej tempo: 1 + 8% za poziom ponad pierwszy.
function xp_grupa(array $d, int $maska): array
{
    $xp = xp_druzyn((int) $d['okret_id'], (int) $d['numer']);
    $p = []; foreach (oddzial_druzyny_listy($maska) as $i) $p[] = xp_poziom($xp[$i]);
    $poziom = $p ? (int) floor(array_sum($p) / count($p)) : 1;
    return ['poziom' => $poziom, 'tempo' => 1 + ODDZIAL_XP_TEMPO * ($poziom - 1)];
}

// Dopisuje XP drużynom. $klucz: znacznik zdarzenia, które daje XP raz na drużynę (null: zawsze nowy wpis).
function xp_dodaj(int $okret, int $sentinel, array $druzyny, int $xp, string $powod, ?string $klucz, ?string $login): int
{
    $q = polaczenie_bazy()->prepare('INSERT IGNORE INTO oddzialy_xp (okret_id, sentinel, druzyna, xp, powod, klucz, login, utworzono_utc) VALUES (?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())');
    $n = 0;
    foreach ($druzyny as $dr) {
        $q->execute([$okret, $sentinel, (int) $dr, $xp, mb_substr($powod, 0, 160), $klucz === null ? null : $klucz . 'd' . (int) $dr, $login]);
        $n += $q->rowCount();
    }
    return $n;
}

// Rozlicza ukończone rozkazy: drużyny grupy dostają XP za rodzaj rozkazu. Przerwany przed końcem nie daje nic.
// Woła to desant_domknij, zanim zamknie powroty, więc XP trafia też za rozkaz skończony tuż przed odlotem.
function xp_rozlicz(int $teraz): void
{
    if (!oddzialy_dostepne() || !grupy_dostepne() || !xp_dostepne()) return;
    $db = polaczenie_bazy();
    $q = $db->prepare('SELECT r.id, r.desant_id, r.grupa, r.rodzaj, r.wydano_utc, r.narada_s + r.marsz_s + r.zadanie_s AS s, r.przerwano_utc, d.okret_id, d.numer
        FROM desanty_rozkazy r JOIN desanty d ON d.id=r.desant_id WHERE r.xp_utc IS NULL ORDER BY r.id LIMIT 200');
    $q->execute();
    $oznacz = $db->prepare('UPDATE desanty_rozkazy SET xp_utc=? WHERE id=?');
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $do = czas_z_utc($r['wydano_utc']) + (int) $r['s'];
        $przerwany = $r['przerwano_utc'] !== null && czas_z_utc($r['przerwano_utc']) < $do;
        $xp = ODDZIAL_XP_ROZKAZ[$r['rodzaj']] ?? 0;
        if (!$przerwany && $xp && $do > $teraz) continue;         // jeszcze trwa
        if (!$przerwany && $xp) {
            $maska = oddzial_grupy(['id' => (int) $r['desant_id']])[(int) $r['grupa']] ?? 0;
            if ($maska) xp_dodaj((int) $r['okret_id'], (int) $r['numer'], oddzial_druzyny_listy($maska), $xp, 'Rozkaz w terenie: ' . $r['rodzaj'], 'r' . (int) $r['id'], null);
        }
        $oznacz->execute([czas_utc($teraz), (int) $r['id']]);
    }
}

// Drużyny Sentinela dla konsoli: [{dr, xp, poziom, do_nastepnego}].
function xp_widok(array $d): array
{
    $w = [];
    foreach (xp_druzyn((int) $d['okret_id'], (int) $d['numer']) as $dr => $xp) {
        $p = xp_poziom($xp);
        $w[] = ['dr' => $dr, 'xp' => $xp, 'poziom' => $p, 'nastepny' => ODDZIAL_XP_PROGI[$p] ?? null];
    }
    return $w;
}

// Questy zaliczone przez drużyny Sentinela: [quest => [dr, …]] (scena nie melduje ich drugi raz).
function xp_questy(array $d): array
{
    if (!xp_dostepne()) return [];
    $q = polaczenie_bazy()->prepare("SELECT klucz FROM oddzialy_xp WHERE okret_id=? AND sentinel=? AND klucz LIKE 'q:%'");
    $q->execute([(int) $d['okret_id'], (int) $d['numer']]);
    $w = [];
    foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $k) if (preg_match('/^q:([a-z_]+):\d+:\d+:d(\d+)$/', (string) $k, $m)) $w[$m[1]][] = (int) $m[2];
    return $w;
}

// Grupa dotarła do celu questa. Wrak Jedi: przeglądarka zna jego miejsce z ziarna, serwer sprawdza żeton jak w wrak_zglos
// i to, że desant jest na planecie wraku. Premia raz na drużynę i quest; przy okazji zapisuje znalazcę wraku.
function oddzial_quest(array $u, array $we): never
{
    $teraz = czas_teraz();
    $okret = 0;
    oddzial_z_blokada((int) ($we['id'] ?? 0), function (array $d) use ($u, $we, $teraz, &$okret): void {
        $okret = (int) $d['okret_id'];
        if (desant_rola($u, $okret) === null) blad('Nie ma takiego desantu.', 404);
        $quest = (string) ($we['quest'] ?? '');
        if (!isset(ODDZIAL_XP_QUEST[$quest])) blad('Nieznany cel.');
        $grupy = oddzial_grupy($d);
        $grupa = (int) ($we['grupa'] ?? 0);
        if (!isset($grupy[$grupa])) blad('Nie ma takiej grupy. Odśwież konsolę.', 409);
        $w = function_exists('wrak_jedi') ? wrak_jedi() : null;
        $ziarno = (int) ($w['ziarno_planety'] ?? -1);
        $p = desant_planeta((int) $d['planeta_id']);
        $ok = $w && (int) ($we['ziarno'] ?? -2) === $ziarno && (int) ($p['widok']['ziarno'] ?? -3) === $ziarno
            && (int) ($we['w'] ?? 0) === planety_zeton($ziarno, $w['ziarno_wraku']);
        if (!$ok) blad('Meldunek się nie zgadza.', 409);
        [$xp, $opis] = ODDZIAL_XP_QUEST[$quest];
        xp_dodaj($okret, (int) $d['numer'], oddzial_druzyny_listy($grupy[$grupa]), $xp, $opis, "q:$quest:$okret:" . (int) $d['numer'] . ':', (string) $u['login']);
        if (!$w['odnaleziono_utc']) polaczenie_bazy()->prepare("UPDATE planety_wraki SET odnaleziono_utc=UTC_TIMESTAMP(), odnalazl_konto=? WHERE rodzaj='jedi_zephyria' AND odnaleziono_utc IS NULL")
            ->execute([(string) $u['login']]);
    });
    odpowiedz(desant_stan($u, $okret, $teraz));
}

// Premia MG: dowolne drużyny Sentinela, kwota od −500 do 1000 XP i powód (widać go w historii drużyny).
function oddzial_xp_premia(array $u, array $we): never
{
    $q = polaczenie_bazy()->prepare('SELECT * FROM desanty WHERE id=?');
    $q->execute([(int) ($we['id'] ?? 0)]);
    $d = $q->fetch(PDO::FETCH_ASSOC);
    if (!$d || desant_rola($u, (int) $d['okret_id']) !== 'mg') blad('Premię XP przyznaje MG.', 403);
    $xp = (int) ($we['xp'] ?? 0);
    if ($xp === 0 || $xp < -500 || $xp > 1000) blad('Podaj XP od −500 do 1000.');
    $powod = trim((string) ($we['powod'] ?? ''));
    if ($powod === '') blad('Podaj powód premii.');
    $druzyny = array_values(array_unique(array_filter(array_map('intval', (array) ($we['druzyny'] ?? [])), fn($i) => $i >= 0 && $i < ODDZIAL_DRUZYN)));
    if (!$druzyny) blad('Wskaż drużyny.');
    xp_dodaj((int) $d['okret_id'], (int) $d['numer'], $druzyny, $xp, 'Dowództwo: ' . $powod, null, (string) $u['login']);
    odpowiedz(desant_stan($u, (int) $d['okret_id'], czas_teraz()));
}
