<?php
// TRANSPORT GALAKTYCZNY (wątek „OPEN TTD”): mechaniki z OpenTTD i Patriciana, oparte o mapę galaktyki.
// Wspólne dla gry właściwej i instancji — czas wyłącznie z czas_teraz(), bez warunków „jeśli instancja”.
//
// Etap 1:
//  • ttd_mapa         GET (także gość)  — legalne PKB planet i jego struktura według kategorii towarów
//                                         (publiczny_rynek: produkcja × cena lokalna); na mapie wykresy kołowe.
//  • ttd_statki       GET               — statki firm, w których gracz jest właścicielem albo menedżerem.
//  • ttd_trasy        GET               — trasy tych firm.
//  • ttd_trasa_zapisz POST              — nowa albo zmieniona trasa (planeta A → B, towar, statek, ilość, opłata).
//  • ttd_trasa_usun   POST
// Trasy nikt jeszcze nie obsługuje w czasie świata — to etap 2 (kursy, przychody, ocena stacji).

declare(strict_types=1);

const TTD_ROLE_ZARZADU = ['wlasciciel', 'menedzer'];

function ttd_dostepna(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT 1 FROM ttd_trasy LIMIT 0'); $jest = true; } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// PKB planet według kategorii towarów (kr na dobę). Tylko planety jawne dla gościa (publ_rynek pomija resztę).
function ttd_pkb_planet(): array
{
    $w = [];
    foreach (publ_rynek() as $r) {
        if ($r['wartosc_produkcji_doba'] <= 0) continue;
        $k = mb_strtolower($r['planeta']);
        $w[$k] ??= ['planeta' => $r['planeta'], 'doba_kr' => 0.0, 'kategorie' => [], 'szacunek' => false];
        $w[$k]['doba_kr'] += $r['wartosc_produkcji_doba'];
        $kat = (string) ($r['kategoria'] ?: 'inne');
        $w[$k]['kategorie'][$kat] = ($w[$k]['kategorie'][$kat] ?? 0) + $r['wartosc_produkcji_doba'];
        $w[$k]['szacunek'] = $w[$k]['szacunek'] || $r['szacunek'];
    }
    foreach ($w as &$p) {
        arsort($p['kategorie']);
        $p['doba_kr'] = round($p['doba_kr']);
        $p['kategorie'] = array_map('round', $p['kategorie']);
    }
    unset($p);
    $w = array_values($w);
    usort($w, fn($a, $b) => $b['doba_kr'] <=> $a['doba_kr']);
    return $w;
}

// Firmy, którymi gracz zarządza (MG — wszystkie).
function ttd_moje_firmy(array $u): array
{
    $mg = ($u['rola'] ?? '') === 'mg';
    $w = [];
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) {
        if ($mg || in_array(firma_rola($f, (string) $u['id']), TTD_ROLE_ZARZADU, true)) $w[(string) $f['id']] = $f;
    }
    return $w;
}

function ttd_planeta(string $nazwa, array $u): array
{
    $q = polaczenie_bazy()->prepare('SELECT id, nazwa, x, y FROM mapa_planety WHERE LOWER(nazwa) = LOWER(?) LIMIT 1');
    $q->execute([trim($nazwa)]);
    $p = $q->fetch(PDO::FETCH_ASSOC);
    if (!$p || !mapa_planeta_widoczna((int) $p['id'], $u)) blad('Nie ma takiej planety na twojej mapie: ' . $nazwa, 404);
    return $p;
}

function ttd_trasy_firm(array $firmy): array
{
    if (!$firmy || !ttd_dostepna()) return [];
    $ids = array_keys($firmy);
    $q = polaczenie_bazy()->prepare('SELECT t.*, pa.nazwa AS a_nazwa, pa.x AS ax, pa.y AS ay, pb.nazwa AS b_nazwa, pb.x AS bx, pb.y AS by_,
            g.nazwa AS towar_nazwa
        FROM ttd_trasy t JOIN mapa_planety pa ON pa.id = t.planeta_a JOIN mapa_planety pb ON pb.id = t.planeta_b
        LEFT JOIN gosp_towary g ON g.kod = t.towar
        WHERE t.firma_id IN (' . implode(',', array_fill(0, count($ids), '?')) . ') ORDER BY t.id');
    $q->execute($ids);
    $w = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $f = $firmy[$r['firma_id']] ?? null;
        $statek = null;
        foreach ($f['dane']['flota'] ?? [] as $s) if ((string) ($s['id'] ?? '') === $r['statek_id']) $statek = $s;
        $w[] = ['id' => (int) $r['id'], 'firma_id' => $r['firma_id'], 'firma' => $f['nazwa'] ?? '?', 'statek_id' => $r['statek_id'],
            'statek' => $statek['nazwa'] ?? '(statek usunięty z floty)', 'a' => $r['a_nazwa'], 'b' => $r['b_nazwa'],
            'ax' => (float) $r['ax'], 'ay' => (float) $r['ay'], 'bx' => (float) $r['bx'], 'by' => (float) $r['by_'],
            'towar' => $r['towar'], 'towar_nazwa' => $r['towar_nazwa'] ?? $r['towar'], 'ilosc_t' => (float) $r['ilosc_t'],
            'oplata_kr_t' => (float) $r['oplata_kr_t'], 'status' => $r['status']];
    }
    return $w;
}

function obsluz_ttd(string $akcja, bool $post): void
{
    if (!str_starts_with($akcja, 'ttd_')) return;
    switch ($akcja) {
        case 'ttd_mapa':
            odpowiedz(['planety' => ttd_pkb_planet(), 'czas' => czas_teraz()]);

        case 'ttd_statki':
            $u = wymagaj_logowania();
            $statki = [];
            foreach (ttd_moje_firmy($u) as $f) {
                foreach ($f['dane']['flota'] ?? [] as $s) {
                    $statki[] = ['firma_id' => (string) $f['id'], 'firma' => $f['nazwa'], 'id' => (string) ($s['id'] ?? ''),
                        'nazwa' => (string) ($s['nazwa'] ?? 'Statek'), 'ladownosc_t' => (float) ($s['ladownosc'] ?? 0), 'stan' => (string) ($s['stan'] ?? '')];
                }
            }
            odpowiedz(['statki' => $statki]);

        case 'ttd_trasy':
            $u = wymagaj_logowania();
            odpowiedz(['trasy' => ttd_trasy_firm(ttd_moje_firmy($u)), 'dostepna' => ttd_dostepna()]);

        case 'ttd_trasa_zapisz':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            if (!ttd_dostepna()) blad('Brak tabeli tras: zaimportuj aktualizację SQL z folderu SQL/.');
            $w = wejscie();
            $firmy = ttd_moje_firmy($u);
            $fid = (string) ($w['firma_id'] ?? '');
            if (!isset($firmy[$fid])) blad('Nie zarządzasz tą firmą.', 403);
            $sid = (string) ($w['statek_id'] ?? '');
            $statek = null;
            foreach ($firmy[$fid]['dane']['flota'] ?? [] as $s) if ((string) ($s['id'] ?? '') === $sid) $statek = $s;
            if (!$statek) blad('Ten statek nie należy do floty firmy.', 404);
            $a = ttd_planeta((string) ($w['a'] ?? ''), $u);
            $b = ttd_planeta((string) ($w['b'] ?? ''), $u);
            if ((int) $a['id'] === (int) $b['id']) blad('Trasa musi łączyć dwie różne planety.');
            $towar = (string) ($w['towar'] ?? '');
            $q = polaczenie_bazy()->prepare('SELECT 1 FROM gosp_towary WHERE kod = ?');
            $q->execute([$towar]);
            if (!$q->fetchColumn()) blad('Nieznany towar.');
            $ilosc = round((float) ($w['ilosc_t'] ?? 0), 1);
            $ladownosc = (float) ($statek['ladownosc'] ?? 0);
            if ($ilosc <= 0) blad('Podaj ilość ładunku w tonach.');
            if ($ladownosc > 0 && $ilosc > $ladownosc) blad("Statek zabierze najwyżej {$ladownosc} t.");
            $oplata = round(max(0, (float) ($w['oplata_kr_t'] ?? 0)), 2);
            $status = in_array($w['status'] ?? '', ['szkic', 'aktywna', 'wstrzymana'], true) ? $w['status'] : 'szkic';
            $db = polaczenie_bazy();
            $id = (int) ($w['id'] ?? 0);
            if ($id) {
                $q = $db->prepare('UPDATE ttd_trasy SET firma_id=?, statek_id=?, planeta_a=?, planeta_b=?, towar=?, ilosc_t=?, oplata_kr_t=?, status=?
                    WHERE id=? AND firma_id IN (' . implode(',', array_fill(0, count($firmy), '?')) . ')');
                $q->execute([$fid, $sid, $a['id'], $b['id'], $towar, $ilosc, $oplata, $status, $id, ...array_keys($firmy)]);
                if (!$q->rowCount()) {
                    $q = $db->prepare('SELECT firma_id FROM ttd_trasy WHERE id = ?');
                    $q->execute([$id]);
                    if (!isset($firmy[(string) $q->fetchColumn()])) blad('Nie ma takiej trasy w twoich firmach.', 404);
                }
            } else {
                $q = $db->prepare('INSERT INTO ttd_trasy (firma_id, statek_id, planeta_a, planeta_b, towar, ilosc_t, oplata_kr_t, status, autor_login)
                    VALUES (?,?,?,?,?,?,?,?,?)');
                $q->execute([$fid, $sid, $a['id'], $b['id'], $towar, $ilosc, $oplata, $status, (string) $u['login']]);
                $id = (int) $db->lastInsertId();
            }
            odpowiedz(['ok' => true, 'id' => $id, 'trasy' => ttd_trasy_firm($firmy)]);

        case 'ttd_trasa_usun':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $firmy = ttd_moje_firmy($u);
            if (!$firmy || !ttd_dostepna()) blad('Nie ma takiej trasy.', 404);
            $q = polaczenie_bazy()->prepare('DELETE FROM ttd_trasy WHERE id = ? AND firma_id IN (' . implode(',', array_fill(0, count($firmy), '?')) . ')');
            $q->execute([(int) (wejscie()['id'] ?? 0), ...array_keys($firmy)]);
            if (!$q->rowCount()) blad('Nie ma takiej trasy w twoich firmach.', 404);
            odpowiedz(['ok' => true, 'trasy' => ttd_trasy_firm($firmy)]);
    }
}
