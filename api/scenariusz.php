<?php
// Misje solo: scenariusze na scenie wypraw (js/rdzen/misje/scenariusz.js, narzedzia/misje/SCENARIUSZE.md, migracje 178 i 179). Tylko gra właściwa.
//
//   GET  api/?a=scenariusze                               lista misji tego konta (MG: wszystkie misje i lista graczy z przydziałami)
//   GET  api/?a=scenariusz&kod=…                          dane jednej misji; bez kart postaci AI
//   POST api/?a=scenariusz_dostep {kod, gracz, ma}        (MG) daje albo odbiera graczowi misję premium
//   POST api/?a=scenariusz_mow {kod, sesja, tekst, …}     następna kwestia rozmowy prowadzonej przez AI (api/scenariusz_czat.php)
//
// Misje są premium: gra w nie MG i ten, komu MG dał przydział (scenariusze_gracze). Treść siedzi tylko w bazie (SQL/hololink/*.prywatne.sql).
// Historie, cele i sekrety postaci AI (osoby[].karta, czat.swiat) nie opuszczają serwera, więc nie da się ich podejrzeć w przeglądarce.

declare(strict_types=1);

function scenariusz_wolno(array $u, string $kod): bool
{
    if (($u['rola'] ?? '') === 'mg') return true;
    $q = polaczenie_bazy()->prepare('SELECT 1 FROM scenariusze_gracze WHERE scenariusz = ? AND gracz_id = ?');
    $q->execute([$kod, (string) $u['id']]);
    return (bool) $q->fetchColumn();
}

// Dane misji z bazy albo odmowa. Ta sama odpowiedź na brak misji i brak przydziału: gracz nie dowie się, jakie misje istnieją.
function scenariusz_dane(array $u, string $kod): array
{
    $q = polaczenie_bazy()->prepare('SELECT dane FROM scenariusze WHERE kod = ?');
    $q->execute([$kod]);
    $dane = $q->fetchColumn();
    if ($dane === false || !scenariusz_wolno($u, $kod)) blad('Nie masz dostępu do tego nagrania.', 404);
    return json_decode((string) $dane, true, 512, JSON_THROW_ON_ERROR);
}

function obsluz_scenariusz(string $akcja, bool $post): void
{
    if (!in_array($akcja, ['scenariusze', 'scenariusz', 'scenariusz_dostep', 'scenariusz_mow'], true)) return;
    $u = wymagaj_logowania();
    $mg = ($u['rola'] ?? '') === 'mg';
    if (!tabela_sql_dostepna('scenariusze') || !tabela_sql_dostepna('scenariusze_gracze')) {
        if ($akcja === 'scenariusze') odpowiedz(['scenariusze' => [], 'mg' => $mg, 'brak_bazy' => $mg]);
        blad('Misje solo ruszą po aktualizacji bazy (SQL 100).', 503);
    }
    $db = polaczenie_bazy();
    switch ($akcja) {
        case 'scenariusze':
            if ($mg) {
                $l = $db->query('SELECT kod, tytul, opis FROM scenariusze ORDER BY tytul')->fetchAll(PDO::FETCH_ASSOC);
                $ma = [];
                foreach ($db->query('SELECT scenariusz, gracz_id FROM scenariusze_gracze')->fetchAll(PDO::FETCH_ASSOC) as $w) $ma[$w['scenariusz']][] = (string) $w['gracz_id'];
                foreach ($l as &$s) $s['gracze'] = $ma[$s['kod']] ?? [];
                unset($s);
                $gracze = [];
                foreach (uzytkownicy() as $g) if (($g['rola'] ?? '') !== 'mg') $gracze[] = ['id' => (string) $g['id'], 'nazwa' => trim((string) ($g['postac'] ?? '')) ?: (string) $g['login'], 'login' => (string) $g['login']];
                usort($gracze, fn($a, $b) => strcasecmp($a['nazwa'], $b['nazwa']));
                odpowiedz(['scenariusze' => $l, 'mg' => true, 'gracze' => $gracze]);
            }
            $q = $db->prepare('SELECT s.kod, s.tytul, s.opis FROM scenariusze s JOIN scenariusze_gracze g ON g.scenariusz = s.kod WHERE g.gracz_id = ? ORDER BY s.tytul');
            $q->execute([(string) $u['id']]);
            odpowiedz(['scenariusze' => $q->fetchAll(PDO::FETCH_ASSOC), 'mg' => false]);

        case 'scenariusz':
            $d = scenariusz_dane($u, (string) ($_GET['kod'] ?? ''));
            foreach ($d['osoby'] as &$o) unset($o['karta']);
            unset($o, $d['czat']['swiat'], $d['czat']['gracz']);
            odpowiedz(['dane' => $d]);

        case 'scenariusz_dostep':
            if (!$post) blad('Zła metoda.', 405);
            wymagaj_mg();
            $w = wejscie();
            $kod = (string) ($w['kod'] ?? '');
            $gid = (string) ($w['gracz'] ?? '');
            $q = $db->prepare('SELECT 1 FROM scenariusze WHERE kod = ?');
            $q->execute([$kod]);
            if (!$q->fetchColumn()) blad('Nie ma takiej misji.', 404);
            if (empty($w['ma'])) {
                $db->prepare('DELETE FROM scenariusze_gracze WHERE scenariusz = ? AND gracz_id = ?')->execute([$kod, $gid]);
            } else {
                if (!array_filter(uzytkownicy(), fn($g) => (string) $g['id'] === $gid)) blad('Nie ma takiego gracza.', 404);
                $db->prepare('INSERT IGNORE INTO scenariusze_gracze (scenariusz, gracz_id) VALUES (?, ?)')->execute([$kod, $gid]);
            }
            odpowiedz(['ok' => true]);

        case 'scenariusz_mow':
            if (!$post) blad('Zła metoda.', 405);
            $w = wejscie();
            $d = scenariusz_dane($u, (string) ($w['kod'] ?? ''));
            require_once __DIR__ . '/scenariusz_czat.php';      // leniwie: bez OPcache każdy plik kosztuje każde żądanie
            scenariusz_mow($u, $d, $w);
    }
}
