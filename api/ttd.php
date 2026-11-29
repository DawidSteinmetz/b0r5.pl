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
//  • ttd_firmy, ttd_firma_zaloz, ttd_kredyt, ttd_statek_kup — firma przewozowa z kredytem i zakup statków w stoczniach.
// Etap 2 (niżej): kursy tras w czasie świata (ttd_rozlicz), rynek z zapasami, utrzymanie floty i odsetki, ttd_trasa_status.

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
            'oplata_kr_t' => (float) $r['oplata_kr_t'], 'status' => $r['status'],
            'tryb' => $r['tryb'] ?? 'handel', 'start_s' => isset($r['start_s']) ? (int) $r['start_s'] : null,
            'obieg_s' => (int) ($r['obieg_s'] ?? 0), 'lot_s' => (int) ($r['lot_s'] ?? 0), 'ladunek_s' => TTD_LADUNEK_S,
            'kursow' => (int) ($r['kursow'] ?? 0), 'przychod' => (int) ($r['przychod'] ?? 0), 'koszt' => (int) ($r['koszt'] ?? 0),
            'ostatni_kurs_s' => isset($r['ostatni_kurs_s']) ? (int) $r['ostatni_kurs_s'] : null, 'komunikat' => $r['komunikat'] ?? null,
            'ostatnie' => ttd_ostatnie_kursy((int) $r['id'])];
    }
    return $w;
}

function obsluz_ttd(string $akcja, bool $post): void
{
    if (!str_starts_with($akcja, 'ttd_')) return;
    obsluz_ttd_firmy($akcja, $post);
    switch ($akcja) {
        case 'ttd_mapa':
            ttd_rozlicz();
            odpowiedz(['planety' => ttd_pkb_planet(), 'statki' => ttd_statki_w_locie(), 'czas' => czas_teraz()]);

        case 'ttd_trasa_status':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            if (!ttd_etap2()) blad('Brak aktualizacji SQL etapu 2 (kursy tras).');
            ttd_rozlicz();
            $id = (int) (wejscie()['id'] ?? 0);
            $firmy = ttd_moje_firmy($u);
            $q = polaczenie_bazy()->prepare('SELECT firma_id FROM ttd_trasy WHERE id = ?');
            $q->execute([$id]);
            if (!isset($firmy[(string) $q->fetchColumn()])) blad('Nie ma takiej trasy w twoich firmach.', 404);
            if ((wejscie()['status'] ?? '') === 'aktywna') ttd_uruchom($id); else ttd_zatrzymaj($id);
            odpowiedz(['ok' => true, 'trasy' => ttd_trasy_firm($firmy)]);

        case 'ttd_statki':
            $u = wymagaj_logowania();
            $statki = [];
            foreach (ttd_moje_firmy($u) as $f) {
                foreach ($f['dane']['flota'] ?? [] as $s) {
                    $statki[] = ['firma_id' => (string) $f['id'], 'firma' => $f['nazwa'], 'id' => (string) ($s['id'] ?? ''),
                        'nazwa' => (string) ($s['nazwa'] ?? 'Statek'), 'ladownosc_t' => (float) ($s['ladownosc'] ?? 0), 'stan' => (string) ($s['stan'] ?? ''),
                        'hipernaped' => (float) ($s['hipernaped'] ?? 2), 'kategorie' => $s['kategorie'] ?? null, 'planeta' => $s['planeta'] ?? null,
                        'utrzymanie_kr_doba' => (float) ($s['utrzymanie_kr_doba'] ?? 0)];
                }
            }
            odpowiedz(['statki' => $statki]);

        case 'ttd_trasy':
            $u = wymagaj_logowania();
            ttd_rozlicz();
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
            $q = polaczenie_bazy()->prepare('SELECT kategoria FROM gosp_towary WHERE kod = ?');
            $q->execute([$towar]);
            $kategoria = $q->fetchColumn();
            if ($kategoria === false) blad('Nieznany towar.');
            if (is_array($statek['kategorie'] ?? null) && !in_array($kategoria, $statek['kategorie'], true)) blad('Ten statek nie wozi takiego ładunku.');
            $ilosc = round((float) ($w['ilosc_t'] ?? 0), 1);
            $ladownosc = (float) ($statek['ladownosc'] ?? 0);
            if ($ilosc <= 0) blad('Podaj ilość ładunku w tonach.');
            if ($ladownosc > 0 && $ilosc > $ladownosc) blad("Statek zabierze najwyżej {$ladownosc} t.");
            $oplata = round(max(0, (float) ($w['oplata_kr_t'] ?? 0)), 2);
            $tryb = ($w['tryb'] ?? '') === 'fracht' ? 'fracht' : 'handel';
            if ($tryb === 'fracht' && $oplata <= 0) blad('Fracht: podaj opłatę tranzytową w kr/t.');
            $status = in_array($w['status'] ?? '', ['szkic', 'aktywna', 'wstrzymana'], true) ? $w['status'] : 'szkic';
            if ($status === 'aktywna' && !ttd_etap2()) blad('Brak aktualizacji SQL etapu 2 (kursy tras) — zapisz szkic.');
            ttd_rozlicz();
            $db = polaczenie_bazy();
            $id = (int) ($w['id'] ?? 0);
            $kolTryb = ttd_etap2() ? ', tryb=?' : '';
            $stara = null;
            if ($id) {
                $q = $db->prepare('SELECT * FROM ttd_trasy WHERE id = ?');
                $q->execute([$id]);
                $stara = $q->fetch(PDO::FETCH_ASSOC);
                if (!$stara || !isset($firmy[(string) $stara['firma_id']])) blad('Nie ma takiej trasy w twoich firmach.', 404);
                $par = [$fid, $sid, $a['id'], $b['id'], $towar, $ilosc, $oplata];
                if ($kolTryb) $par[] = $tryb;
                $db->prepare("UPDATE ttd_trasy SET firma_id=?, statek_id=?, planeta_a=?, planeta_b=?, towar=?, ilosc_t=?, oplata_kr_t=?{$kolTryb} WHERE id=?")
                    ->execute([...$par, $id]);
            } else {
                $par = [$fid, $sid, $a['id'], $b['id'], $towar, $ilosc, $oplata, 'szkic', (string) $u['login']];
                if ($kolTryb) $par[] = $tryb;
                $db->prepare('INSERT INTO ttd_trasy (firma_id, statek_id, planeta_a, planeta_b, towar, ilosc_t, oplata_kr_t, status, autor_login'
                    . ($kolTryb ? ', tryb' : '') . ') VALUES (?,?,?,?,?,?,?,?,?' . ($kolTryb ? ',?' : '') . ')')->execute($par);
                $id = (int) $db->lastInsertId();
            }
            // Działająca trasa z tymi samymi planetami i statkiem leci dalej (nowy towar, ilość i opłata od następnego kursu);
            // inna zmiana albo uruchomienie — statek leci na nowe A od teraz.
            $bezZmian = $stara && $stara['status'] === 'aktywna' && (int) $stara['planeta_a'] === (int) $a['id']
                && (int) $stara['planeta_b'] === (int) $b['id'] && $stara['statek_id'] === $sid && $stara['firma_id'] === $fid;
            if ($status === 'aktywna') {
                if (!$bezZmian) {
                    if ($stara && $stara['status'] === 'aktywna') ttd_zatrzymaj($id);
                    ttd_uruchom($id);
                }
            } else {
                if ($stara && $stara['status'] === 'aktywna') ttd_zatrzymaj($id, $status);
                else $db->prepare('UPDATE ttd_trasy SET status = ? WHERE id = ?')->execute([$status, $id]);
            }
            odpowiedz(['ok' => true, 'id' => $id, 'trasy' => ttd_trasy_firm($firmy)]);

        case 'ttd_trasa_usun':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $firmy = ttd_moje_firmy($u);
            if (!$firmy || !ttd_dostepna()) blad('Nie ma takiej trasy.', 404);
            if (ttd_etap2()) {
                // Rozlicz to, co już przewiózł, i zostaw statek na planecie załadunku.
                ttd_rozlicz();
                $q = polaczenie_bazy()->prepare('SELECT firma_id FROM ttd_trasy WHERE id = ?');
                $q->execute([(int) (wejscie()['id'] ?? 0)]);
                if (isset($firmy[(string) $q->fetchColumn()])) ttd_zatrzymaj((int) wejscie()['id']);
            }
            $q = polaczenie_bazy()->prepare('DELETE FROM ttd_trasy WHERE id = ? AND firma_id IN (' . implode(',', array_fill(0, count($firmy), '?')) . ')');
            $q->execute([(int) (wejscie()['id'] ?? 0), ...array_keys($firmy)]);
            if (!$q->rowCount()) blad('Nie ma takiej trasy w twoich firmach.', 404);
            odpowiedz(['ok' => true, 'trasy' => ttd_trasy_firm($firmy)]);
    }
}

// ---------- firmy i statki (jak w OpenTTD: założenie firmy z kredytem, zakup pojazdu w doku) ----------
//
// Firma przewozowa to zwykła firma z profilem „transport” (dokument datapad_dane 'firmy', rachunek w banku
// świata 'f:<id>'), z dodatkowym blokiem dane.ttd: siedziba, data założenia, kredyt. Jeden gracz zakłada w jednym
// świecie jedną taką firmę. Statek kupiony w stoczni trafia do dane.flota z klasą z katalogu (ładowność, napęd,
// utrzymanie) i planetą postoju. Odsetki kredytu i utrzymanie floty nalicza ttd_rozlicz (etap 2).

const TTD_KREDYT_START = 100000000;   // kredyt startowy nowej firmy (kr)
const TTD_KREDYT_MAKS = 500000000;    // górny limit kredytu
const TTD_KREDYT_KROK = 10000000;     // pożyczka i spłata w krokach po 10 mln
const TTD_KREDYT_PROCENT_ROK = 4.0;   // oprocentowanie roczne (naliczanie: etap 2)

// Katalog statków. od_roku: rok gry (1|1|0 = Proklamacja), od którego stocznie je sprzedają — jak daty
// wprowadzenia pojazdów w OpenTTD. hipernaped: klasa napędu (1 — dwa razy szybszy skok niż 2, 3 — półtora raza
// wolniejszy). kategorie: jakie ładunki wolno wozić (null — każde).
const TTD_KLASY = [
    'yt1300' => ['nazwa' => 'YT-1300 (lekki frachtowiec)', 'ladownosc_t' => 100, 'cena_kr' => 800000, 'utrzymanie_kr_doba' => 600, 'hipernaped' => 2, 'od_roku' => 0, 'kategorie' => null,
        'opis' => 'Tani i wszędobylski. Mały ładunek, dobry na drogie towary.'],
    'ghtroc720' => ['nazwa' => 'Ghtroc 720', 'ladownosc_t' => 135, 'cena_kr' => 1000000, 'utrzymanie_kr_doba' => 700, 'hipernaped' => 2, 'od_roku' => 0, 'kategorie' => null,
        'opis' => 'Lekki frachtowiec o nieco większej ładowni niż YT-1300.'],
    'chlodniczy' => ['nazwa' => 'Frachtowiec chłodniczy', 'ladownosc_t' => 2000, 'cena_kr' => 30000000, 'utrzymanie_kr_doba' => 9000, 'hipernaped' => 1, 'od_roku' => 0, 'kategorie' => ['zywnosc', 'medycyna'],
        'opis' => 'Szybki, z ładownią chłodzoną: żywność i medykamenty.'],
    'kontenerowiec' => ['nazwa' => 'Frachtowiec kontenerowy', 'ladownosc_t' => 6000, 'cena_kr' => 25000000, 'utrzymanie_kr_doba' => 7000, 'hipernaped' => 2, 'od_roku' => 0, 'kategorie' => null,
        'opis' => 'Uniwersalny przewoźnik dóbr przemysłowych i technicznych.'],
    'gr75' => ['nazwa' => 'GR-75 (transportowiec średni)', 'ladownosc_t' => 19000, 'cena_kr' => 80000000, 'utrzymanie_kr_doba' => 18000, 'hipernaped' => 2, 'od_roku' => 0, 'kategorie' => null,
        'opis' => 'Sprawdzony transportowiec średni.'],
    'tankowiec' => ['nazwa' => 'Tankowiec', 'ladownosc_t' => 30000, 'cena_kr' => 90000000, 'utrzymanie_kr_doba' => 20000, 'hipernaped' => 2, 'od_roku' => 0, 'kategorie' => ['paliwo'],
        'opis' => 'Wyłącznie paliwa: paliwo reaktorowe i gaz tibanna.'],
    'action4' => ['nazwa' => 'Action IV (transportowiec)', 'ladownosc_t' => 75000, 'cena_kr' => 250000000, 'utrzymanie_kr_doba' => 45000, 'hipernaped' => 2, 'od_roku' => 0, 'kategorie' => null,
        'opis' => 'Masowiec CEC — kręgosłup handlu galaktycznego.'],
    'botajef' => ['nazwa' => 'Barka rudowa Botajef', 'ladownosc_t' => 200000, 'cena_kr' => 400000000, 'utrzymanie_kr_doba' => 70000, 'hipernaped' => 3, 'od_roku' => 0, 'kategorie' => ['surowiec'],
        'opis' => 'Powolna, ogromna. Tylko surowce.'],
    'action6' => ['nazwa' => 'Action VI (barka towarowa)', 'ladownosc_t' => 100000, 'cena_kr' => 320000000, 'utrzymanie_kr_doba' => 55000, 'hipernaped' => 2, 'od_roku' => 3, 'kategorie' => null,
        'opis' => 'Nowsza, większa wersja Action IV (od roku 3).'],
    'gozanti_c' => ['nazwa' => 'Gozanti (krążownik transportowy)', 'ladownosc_t' => 8000, 'cena_kr' => 60000000, 'utrzymanie_kr_doba' => 15000, 'hipernaped' => 1, 'od_roku' => 5, 'kategorie' => null,
        'opis' => 'Uzbrojony i szybki — na niebezpieczne szlaki (od roku 5).'],
];

// Stocznie: planety, w których można kupić statek (dok w OpenTTD).
const TTD_STOCZNIE = ['Kuat', 'Corellia', 'Fondor', 'Sluis Van', 'Rendili', 'Bilbringi', 'Balmorra', 'Eriadu', 'Lothal', 'Coruscant'];

// Rok gry teraz: rok kalendarza (czas polski) − 2010; w instancji od Proklamacji zaczyna się od 0.
function ttd_rok(): int
{
    return (int) date('Y', czas_teraz()) - 2010;
}

function ttd_katalog(): array
{
    $rok = ttd_rok();
    $w = [];
    foreach (TTD_KLASY as $kod => $k) $w[] = ['kod' => $kod] + $k + ['dostepny' => $rok >= $k['od_roku']];
    return $w;
}

// Firma, którą gracz założył w tym świecie (jedna na świat).
function ttd_firma_zalozyciela(string $uid): ?array
{
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) {
        if (($f['dane']['ttd']['zalozyciel'] ?? '') === $uid) return $f;
    }
    return null;
}

// Stan firm gracza dla mapy: rachunek, kredyt, flota.
function ttd_firmy_stan(array $u): array
{
    $firmy = ttd_moje_firmy($u);
    $bank = wczytaj('bank', bank_pusty());
    $w = [];
    foreach ($firmy as $id => $f) {
        $konto = $bank['konta']['f:' . $id] ?? null;
        $w[] = ['id' => $id, 'nazwa' => $f['nazwa'], 'profil' => $f['profil'], 'rola' => firma_rola($f, (string) $u['id']) ?? 'mg',
            'saldo' => (int) ($konto['saldo'] ?? 0), 'numer' => $konto['numer'] ?? null,
            'kredyt' => (int) ($f['dane']['ttd']['kredyt'] ?? 0), 'siedziba' => $f['dane']['ttd']['siedziba'] ?? null,
            'flota' => array_map(fn($s) => ['id' => (string) ($s['id'] ?? ''), 'nazwa' => (string) ($s['nazwa'] ?? ''), 'klasa' => $s['klasa'] ?? null,
                'ladownosc_t' => (float) ($s['ladownosc'] ?? 0), 'stan' => (string) ($s['stan'] ?? ''), 'planeta' => $s['planeta'] ?? null,
                'hipernaped' => $s['hipernaped'] ?? null], $f['dane']['flota'] ?? [])];
    }
    return $w;
}

// Zmiana w jednej firmie gracza (zarząd) wewnątrz zmien('firmy').
function ttd_zmien_firme(array $u, string $fid, callable $fn)
{
    if (!isset(ttd_moje_firmy($u)[$fid])) blad('Nie zarządzasz tą firmą.', 403);
    return zmien('firmy', function (&$wszystko) use ($fid, $fn) {
        foreach ($wszystko['firmy'] as &$f) if ((string) $f['id'] === $fid) return $fn($f);
        blad('Nie ma takiej firmy.', 404);
    }, firmy_puste());
}

function obsluz_ttd_firmy(string $akcja, bool $post): void
{
    switch ($akcja) {
        case 'ttd_firmy':
            $u = wymagaj_logowania();
            ttd_rozlicz();
            odpowiedz(['firmy' => ttd_firmy_stan($u), 'zalozona' => (bool) ttd_firma_zalozyciela((string) $u['id']), 'rok' => ttd_rok(),
                'katalog' => ttd_katalog(), 'stocznie' => TTD_STOCZNIE,
                'kredyt' => ['start' => TTD_KREDYT_START, 'maks' => TTD_KREDYT_MAKS, 'krok' => TTD_KREDYT_KROK, 'procent_rok' => TTD_KREDYT_PROCENT_ROK]]);

        case 'ttd_firma_zaloz':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $uid = (string) $u['id'];
            $nazwa = mb_substr(trim((string) (wejscie()['nazwa'] ?? '')), 0, 80);
            if (mb_strlen($nazwa) < 3) blad('Podaj nazwę firmy (co najmniej 3 znaki).');
            $siedziba = ttd_planeta((string) (wejscie()['siedziba'] ?? ''), $u);
            $fid = zmien('firmy', function (&$wszystko) use ($uid, $nazwa, $siedziba) {
                foreach ($wszystko['firmy'] as $f) {
                    if (($f['dane']['ttd']['zalozyciel'] ?? '') === $uid) blad('W tym świecie masz już firmę przewozową: ' . $f['nazwa'] . '.');
                    if (mb_strtolower((string) $f['nazwa']) === mb_strtolower($nazwa)) blad('Firma o tej nazwie już istnieje.');
                }
                $nowa = ['id' => id(), 'nazwa' => $nazwa, 'profil' => 'transport', 'czlonkowie' => [['uid' => $uid, 'rola' => 'wlasciciel']],
                    'dane' => firma_dane_puste('transport') + ['ttd' => ['zalozyciel' => $uid, 'zalozono' => czas_teraz(),
                        'siedziba' => $siedziba['nazwa'], 'kredyt' => TTD_KREDYT_START]]];
                $wszystko['firmy'][] = $nowa;
                return $nowa['id'];
            }, firmy_puste());
            $klucz = 'f:' . $fid;
            zmien('bank', fn(&$bank) => bank_uznaj($bank, $klucz, TTD_KREDYT_START, 'Bank Galaktyczny', 'Kredyt startowy firmy', bank_wlasciciele()), bank_pusty());
            odpowiedz(['ok' => true, 'id' => $fid, 'firmy' => ttd_firmy_stan($u)]);

        case 'ttd_kredyt':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $fid = (string) (wejscie()['firma_id'] ?? '');
            $zmiana = (int) (wejscie()['zmiana'] ?? 0);
            if ($zmiana === 0 || $zmiana % TTD_KREDYT_KROK !== 0) blad('Kredyt zmienia się o wielokrotność 10 mln kr.');
            // Bank i firma to osobne zapisy (zmien() nie zagnieżdża transakcji): najpierw sprawdzenie limitu,
            // potem rachunek, na końcu stan kredytu w firmie.
            $f = ttd_moje_firmy($u)[$fid] ?? null;
            if (!$f) blad('Nie zarządzasz tą firmą.', 403);
            $nowy = (int) ($f['dane']['ttd']['kredyt'] ?? 0) + $zmiana;
            if ($nowy > TTD_KREDYT_MAKS) blad('Bank nie pożyczy więcej: limit to ' . number_format(TTD_KREDYT_MAKS, 0, ',', ' ') . ' kr.');
            if ($nowy < 0) blad('Nie możesz spłacić więcej, niż wynosi kredyt.');
            $klucz = 'f:' . $fid;
            $nazwy = bank_wlasciciele();
            if ($zmiana > 0) {
                zmien('bank', fn(&$bank) => bank_uznaj($bank, $klucz, $zmiana, 'Bank Galaktyczny', 'Kredyt: wypłata transzy', $nazwy), bank_pusty());
            } else {
                $wynik = zmien('bank', fn(&$bank) => bank_obciaz($bank, $klucz, -$zmiana, 'Bank Galaktyczny', 'Kredyt: spłata', $nazwy), bank_pusty());
                if ($wynik !== 'ok') blad('Na rachunku firmy brakuje środków na spłatę.');
            }
            ttd_zmien_firme($u, $fid, function (&$f) use ($zmiana) {
                $f['dane']['ttd']['kredyt'] = (int) ($f['dane']['ttd']['kredyt'] ?? 0) + $zmiana;
            });
            odpowiedz(['ok' => true, 'firmy' => ttd_firmy_stan($u)]);

        case 'ttd_statek_kup':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $w = wejscie();
            $fid = (string) ($w['firma_id'] ?? '');
            $kod = (string) ($w['klasa'] ?? '');
            $klasa = TTD_KLASY[$kod] ?? null;
            if (!$klasa) blad('Nie ma takiego statku w katalogu.', 404);
            if (ttd_rok() < $klasa['od_roku']) blad('Stocznie sprzedają ten statek dopiero od roku ' . $klasa['od_roku'] . '.');
            $stocznia = ttd_planeta((string) ($w['stocznia'] ?? ''), $u);
            if (!in_array($stocznia['nazwa'], TTD_STOCZNIE, true)) blad('Na tej planecie nie ma stoczni sprzedającej statki.');
            $nazwa = mb_substr(trim((string) ($w['nazwa'] ?? '')), 0, 80) ?: $klasa['nazwa'];
            if (!isset(ttd_moje_firmy($u)[$fid])) blad('Nie zarządzasz tą firmą.', 403);
            // Najpierw zapłata (osobny zapis banku), potem statek we flocie; gdyby zapis floty się nie udał — zwrot.
            $klucz = 'f:' . $fid;
            $nazwy = bank_wlasciciele();
            $wynik = zmien('bank', fn(&$bank) => bank_obciaz($bank, $klucz, (int) $klasa['cena_kr'], 'Stocznia ' . $stocznia['nazwa'],
                'Zakup statku: ' . $klasa['nazwa'], $nazwy), bank_pusty());
            if ($wynik !== 'ok') blad('Na rachunku firmy brakuje środków (cena: ' . number_format($klasa['cena_kr'], 0, ',', ' ') . ' kr). Weź kredyt.');
            $s = ['id' => id(), 'nazwa' => $nazwa, 'klasa' => $kod, 'ladownosc' => (int) $klasa['ladownosc_t'], 'stan' => 'sprawny',
                'lokalizacja' => '', 'kapitan' => '', 'planeta' => $stocznia['nazwa'], 'hipernaped' => $klasa['hipernaped'],
                'utrzymanie_kr_doba' => $klasa['utrzymanie_kr_doba'], 'kategorie' => $klasa['kategorie'],
                'cena_zakupu' => $klasa['cena_kr'], 'kupiono' => czas_teraz()];
            try {
                ttd_zmien_firme($u, $fid, function (&$f) use ($s) { $f['dane']['flota'][] = $s; });
            } catch (Throwable $e) {
                zmien('bank', fn(&$bank) => bank_uznaj($bank, $klucz, (int) $klasa['cena_kr'], 'Stocznia ' . $stocznia['nazwa'], 'Zwrot: zakup nieudany', $nazwy), bank_pusty());
                throw $e;
            }
            odpowiedz(['ok' => true, 'statek' => $s, 'firmy' => ttd_firmy_stan($u)]);
    }
}

// ---------- etap 2: kursy w czasie świata, rynek z zapasami, koszty firm ----------
//
// Cykl trasy (sekundy świata od start_s): załadunek na A (3 h) → lot A → B (lot_s) → rozładunek na B (3 h) → powrót.
// Kurs rozlicza się w chwili końca rozładunku. Pierwszy cykl zaczyna się po dolocie statku na A (ze stoczni albo
// z poprzedniego miejsca). Rozliczanie jest leniwe (bez crona): przy każdym odczycie mapy, tras albo firm,
// w jednej transakcji z blokadą tras (FOR UPDATE), więc dwa żądania naraz nie rozliczą kursu dwa razy.
//   handel — firma kupuje ładunek na A po cenie lokalnej (z zapasem) i sprzedaje na B; brak środków wstrzymuje trasę.
//   fracht — nadawcy płacą opłatę tranzytową, jeśli nie przekracza 60% różnicy cen B − A; inaczej statek leci pusty.
// Zapasy (Patrician): dostawa podnosi zapas na B (cena spada), zakup drenuje A (cena rośnie); zapas wygasa
// z półokresem 2 dni świata. Utrzymanie statków i odsetki kredytu schodzą z rachunku w czasie świata — saldo może
// zejść poniżej zera (jak w OpenTTD).

const TTD_LADUNEK_S = 10800;            // załadunek i rozładunek: po 3 h świata
const TTD_ZAPAS_POLOKRES_S = 172800;    // zapas wygasa o połowę co 2 dni świata
const TTD_FRACHT_UDZIAL = 0.6;          // nadawca odda przewoźnikowi najwyżej 60% różnicy cen
const TTD_KURSOW_NA_RAZ = 300;          // tyle kursów rozlicza jedno żądanie (reszta przy następnym)
const TTD_DNI_ROKU = 368;

function ttd_etap2(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT tryb, cykle_od_startu FROM ttd_trasy LIMIT 0'); polaczenie_bazy()->query('SELECT 1 FROM ttd_zapasy LIMIT 0'); $jest = true; }
        catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

function ttd_odl(array $a, array $b): float
{
    return hypot((float) $b['x'] - (float) $a['x'], (float) $b['y'] - (float) $a['y']);
}

// Czasy kursu jak w projektancie (js/aplikacje/mapa_ttd.js, czasKursu): skok 3 h + 1 h na 150 pc (najwyżej 40 h)
// dla hipernapędu klasy 2, plus wznoszenie i dolot po 1,5 h.
function ttd_czasy(float $pc, float $hipernaped): array
{
    $skok = min(40, 3 + $pc / 150) * ($hipernaped / 2);
    $lot = (int) round((1.5 + $skok + 1.5) * 3600);
    return ['lot_s' => $lot, 'obieg_s' => 2 * $lot + 2 * TTD_LADUNEK_S];
}

// Rynek planety dla towaru: cena lokalna i dobowy obrót. Bez wiersza rynku — cena bazowa, mały obrót.
function ttd_rynek(string $planeta, string $towar): array
{
    static $pamiec = [];
    $k = mb_strtolower($planeta) . '|' . $towar;
    if (isset($pamiec[$k])) return $pamiec[$k];
    $db = polaczenie_bazy();
    $q = $db->prepare("SELECT cena_kr_t, produkcja_t_doba, zuzycie_t_doba FROM gosp_rynek WHERE LOWER(planeta) = LOWER(?) AND towar = ? AND obieg = 'oficjalny_hurt'");
    $q->execute([$planeta, $towar]);
    $r = $q->fetch(PDO::FETCH_ASSOC);
    if ($r && (float) $r['cena_kr_t'] > 0) return $pamiec[$k] = ['cena' => (float) $r['cena_kr_t'], 'obrot' => (float) $r['produkcja_t_doba'] + (float) $r['zuzycie_t_doba']];
    $q = $db->prepare('SELECT cena_bazowa_kr_t FROM gosp_towary WHERE kod = ?');
    $q->execute([$towar]);
    return $pamiec[$k] = ['cena' => max(1.0, (float) $q->fetchColumn()), 'obrot' => 0.0];
}

function ttd_zapas(string $planeta, string $towar, int $t): float
{
    $q = polaczenie_bazy()->prepare('SELECT zapas_t, czas_s FROM ttd_zapasy WHERE planeta = ? AND towar = ? FOR UPDATE');
    $q->execute([$planeta, $towar]);
    $r = $q->fetch(PDO::FETCH_ASSOC);
    if (!$r) return 0.0;
    $dt = max(0, $t - (int) $r['czas_s']);
    return (float) $r['zapas_t'] * pow(0.5, $dt / TTD_ZAPAS_POLOKRES_S);
}

function ttd_zapas_zmien(string $planeta, string $towar, float $zmiana, int $t): void
{
    $z = round(ttd_zapas($planeta, $towar, $t) + $zmiana, 1);
    polaczenie_bazy()->prepare('INSERT INTO ttd_zapasy (planeta, towar, zapas_t, czas_s) VALUES (?,?,?,?)
        ON DUPLICATE KEY UPDATE zapas_t = VALUES(zapas_t), czas_s = VALUES(czas_s)')->execute([$planeta, $towar, $z, $t]);
}

// Cena z zapasem: nadwyżka po dostawach obniża, drenaż po zakupach podnosi (0,4–2,0 ceny lokalnej).
function ttd_cena(array $rynek, float $zapas): float
{
    $skala = max(2000.0, $rynek['obrot']) * 3;
    return round($rynek['cena'] * max(0.4, min(2.0, 1 - 0.5 * $zapas / $skala)), 2);
}

// Księgowanie na rachunku firmy, także poniżej zera (koszty, odsetki). Kwota dodatnia — wpływ, ujemna — wydatek.
function ttd_ksieguj(array &$bank, string $klucz, int $kwota, string $strona, string $tytul, array $nazwy): void
{
    if ($kwota === 0) return;
    $konto = bank_konto($bank, $klucz);
    $bank['konta'][$klucz]['saldo'] += $kwota;
    bank_zapisz_transakcje($bank, $kwota > 0
        ? ['typ' => 'wplata', 'od' => null, 'od_nazwa' => $strona, 'od_numer' => '', 'do' => $klucz, 'do_nazwa' => $nazwy[$klucz] ?? '?', 'do_numer' => $konto['numer'], 'kwota' => $kwota, 'tytul' => $tytul]
        : ['typ' => 'wyplata', 'od' => $klucz, 'od_nazwa' => $nazwy[$klucz] ?? '?', 'od_numer' => $konto['numer'], 'do' => null, 'do_nazwa' => $strona, 'do_numer' => '', 'kwota' => -$kwota, 'tytul' => $tytul]);
}

function ttd_statek_firmy(array $firma, string $sid): ?array
{
    foreach ($firma['dane']['flota'] ?? [] as $s) if ((string) ($s['id'] ?? '') === $sid) return $s;
    return null;
}

// Miejsce postoju statku po zatrzymaniu trasy (statek zostaje tam, gdzie zaczyna cykl).
function ttd_statek_postoj(string $fid, string $sid, string $planeta): void
{
    zmien('firmy', function (&$wszystko) use ($fid, $sid, $planeta) {
        foreach ($wszystko['firmy'] as &$f) {
            if ((string) $f['id'] !== $fid) continue;
            foreach ($f['dane']['flota'] as &$s) if ((string) ($s['id'] ?? '') === $sid) $s['planeta'] = $planeta;
        }
    }, firmy_puste());
}

// Rozliczenie wszystkiego, co minęło do teraz: kursy aktywnych tras i koszty firm. Raz na żądanie.
function ttd_rozlicz(): void
{
    static $zrobione = false;
    if ($zrobione || !ttd_dostepna() || !ttd_etap2()) return;
    $zrobione = true;
    $db = polaczenie_bazy();
    $teraz = czas_teraz();
    $wlasna = !$db->inTransaction();
    if ($wlasna) $db->beginTransaction();
    try {
        $trasy = $db->query("SELECT t.*, pa.nazwa AS a_nazwa, pb.nazwa AS b_nazwa FROM ttd_trasy t
            JOIN mapa_planety pa ON pa.id = t.planeta_a JOIN mapa_planety pb ON pb.id = t.planeta_b
            WHERE t.status = 'aktywna' AND t.start_s IS NOT NULL ORDER BY t.id FOR UPDATE")->fetchAll(PDO::FETCH_ASSOC);
        $bank = wczytaj('bank', bank_pusty());
        $saldo = [];
        $ksiegi = []; // klucz rachunku => [[kwota, strona, tytul], ...]
        $wstrzymane = [];
        $insK = $db->prepare('INSERT INTO ttd_kursy (trasa_id, koniec_s, ilosc_t, cena_a, cena_b, przychod, koszt, uwagi) VALUES (?,?,?,?,?,?,?,?)');
        foreach ($trasy as $t) {
            $T = (int) $t['obieg_s'];
            if ($T <= 0) continue;
            $dostawa = TTD_LADUNEK_S + (int) $t['lot_s'] + TTD_LADUNEK_S; // koniec rozładunku w cyklu
            $start = (int) $t['start_s'];
            if ($teraz < $start + $dostawa) continue;
            $nalezne = intdiv($teraz - $start - $dostawa, $T) + 1;
            $ile = min(TTD_KURSOW_NA_RAZ, $nalezne - (int) $t['cykle_od_startu']);
            if ($ile <= 0) continue;
            $klucz = 'f:' . $t['firma_id'];
            $saldo[$klucz] ??= (int) ($bank['konta'][$klucz]['saldo'] ?? 0);
            $rA = ttd_rynek($t['a_nazwa'], $t['towar']);
            $rB = ttd_rynek($t['b_nazwa'], $t['towar']);
            $ilosc = (float) $t['ilosc_t'];
            $sumaP = $sumaK = 0;
            $zrobione_kursy = 0;
            $komunikat = null;
            $status = 'aktywna';
            $ostatni = $t['ostatni_kurs_s'];
            for ($i = 0; $i < $ile; $i++) {
                $nr = (int) $t['cykle_od_startu'] + $i;
                $tk = $start + $nr * $T + $dostawa;
                $cA = ttd_cena($rA, ttd_zapas($t['a_nazwa'], $t['towar'], $tk));
                $cB = ttd_cena($rB, ttd_zapas($t['b_nazwa'], $t['towar'], $tk));
                $przewiezione = $ilosc;
                $uwagi = null;
                if ($t['tryb'] === 'fracht') {
                    $maks = TTD_FRACHT_UDZIAL * max(0, $cB - $cA);
                    $koszt = 0;
                    if ((float) $t['oplata_kr_t'] > $maks) {
                        $przewiezione = 0; $przychod = 0;
                        $uwagi = $komunikat = 'Nadawcy odmówili: opłata ' . round((float) $t['oplata_kr_t']) . ' kr/t, a płacą najwyżej ' . floor($maks) . ' kr/t.';
                    } else {
                        $przychod = (int) round($ilosc * (float) $t['oplata_kr_t']);
                        $komunikat = null;
                    }
                } else {
                    $koszt = (int) round($ilosc * $cA);
                    $przychod = (int) round($ilosc * $cB);
                    if ($saldo[$klucz] < $koszt) {
                        $komunikat = 'Brak środków na zakup ładunku (' . number_format($koszt, 0, ',', ' ') . ' kr) — trasa wstrzymana.';
                        $status = 'wstrzymana';
                        break;
                    }
                    $komunikat = $przychod < $koszt ? 'Kurs na stracie: cena na ' . $t['b_nazwa'] . ' spadła poniżej ceny zakupu.' : null;
                }
                if ($przewiezione > 0) {
                    ttd_zapas_zmien($t['a_nazwa'], $t['towar'], -$przewiezione, $tk);
                    ttd_zapas_zmien($t['b_nazwa'], $t['towar'], $przewiezione, $tk);
                }
                $saldo[$klucz] += $przychod - $koszt;
                $sumaP += $przychod; $sumaK += $koszt;
                $insK->execute([(int) $t['id'], $tk, $przewiezione, $cA, $cB, $przychod, $koszt, $uwagi]);
                $zrobione_kursy++;
                $ostatni = $tk;
            }
            $opis = "{$t['a_nazwa']} → {$t['b_nazwa']}";
            if ($sumaK) $ksiegi[$klucz][] = [-$sumaK, 'Rynek ' . $t['a_nazwa'], "Zakup ładunku ({$zrobione_kursy} kursów): {$opis}"];
            if ($sumaP) $ksiegi[$klucz][] = [$sumaP, $t['tryb'] === 'fracht' ? 'Nadawcy ładunku' : 'Rynek ' . $t['b_nazwa'],
                ($t['tryb'] === 'fracht' ? 'Opłaty tranzytowe' : 'Sprzedaż ładunku') . " ({$zrobione_kursy} kursów): {$opis}"];
            $db->prepare('UPDATE ttd_trasy SET kursow = kursow + ?, cykle_od_startu = cykle_od_startu + ?, przychod = przychod + ?, koszt = koszt + ?,
                ostatni_kurs_s = ?, komunikat = ?, status = ?, start_s = ' . ($status === 'aktywna' ? 'start_s' : 'NULL') . ' WHERE id = ?')
                ->execute([$zrobione_kursy, $zrobione_kursy, $sumaP, $sumaK, $ostatni, $komunikat, $status, (int) $t['id']]);
            if ($status !== 'aktywna') $wstrzymane[] = [$t['firma_id'], $t['statek_id'], $t['a_nazwa']];
        }

        // Koszty firm: utrzymanie statków i odsetki kredytu za czas świata od ostatniego rozliczenia (co najmniej doba).
        $firmy = wczytaj('firmy', firmy_puste())['firmy'] ?? [];
        $rozliczone = [];
        foreach ($firmy as $f) {
            if (!isset($f['dane']['ttd'])) continue;
            $od = (int) ($f['dane']['ttd']['rozliczono_s'] ?? $f['dane']['ttd']['zalozono'] ?? $teraz);
            $dt = $teraz - $od;
            if ($dt < 86400) continue; // raz na dobę świata — bank trzyma każdą transakcję w jednym dokumencie
            $dni = $dt / 86400;
            $utrzymanie = 0;
            foreach ($f['dane']['flota'] ?? [] as $s) $utrzymanie += (float) ($s['utrzymanie_kr_doba'] ?? 0);
            $klucz = 'f:' . $f['id'];
            $u = (int) round($utrzymanie * $dni);
            $o = (int) round((int) ($f['dane']['ttd']['kredyt'] ?? 0) * TTD_KREDYT_PROCENT_ROK / 100 / TTD_DNI_ROKU * $dni);
            if ($u) $ksiegi[$klucz][] = [-$u, 'Doki i załogi', 'Utrzymanie floty (' . round($dni, 1) . ' d)'];
            if ($o) $ksiegi[$klucz][] = [-$o, 'Bank Galaktyczny', 'Odsetki od kredytu (' . round($dni, 1) . ' d)'];
            $rozliczone[(string) $f['id']] = $teraz;
        }
        if ($ksiegi) {
            $nazwy = bank_wlasciciele();
            zmien('bank', function (&$bank) use ($ksiegi, $nazwy) {
                foreach ($ksiegi as $klucz => $lista) foreach ($lista as [$kwota, $strona, $tytul]) ttd_ksieguj($bank, $klucz, $kwota, $strona, $tytul, $nazwy);
            }, bank_pusty());
        }
        if ($rozliczone || $wstrzymane) {
            zmien('firmy', function (&$wszystko) use ($rozliczone, $wstrzymane) {
                foreach ($wszystko['firmy'] as &$f) {
                    $fid = (string) $f['id'];
                    if (isset($rozliczone[$fid])) $f['dane']['ttd']['rozliczono_s'] = $rozliczone[$fid];
                    foreach ($wstrzymane as [$wf, $ws, $pl]) {
                        if ($wf !== $fid) continue;
                        foreach ($f['dane']['flota'] as &$s) if ((string) ($s['id'] ?? '') === $ws) $s['planeta'] = $pl;
                        unset($s);
                    }
                }
            }, firmy_puste());
        }
        if ($wlasna) $db->commit();
    } catch (Throwable $e) {
        if ($wlasna && $db->inTransaction()) $db->rollBack();
        dziennik_bledow('ttd_rozlicz: ' . $e->getMessage() . ' w ' . basename($e->getFile()) . ':' . $e->getLine());
    }
}

// Uruchomienie trasy: statek dolatuje z miejsca postoju na A, potem cykle. Jeden statek — jedna aktywna trasa.
function ttd_uruchom(int $id): void
{
    $db = polaczenie_bazy();
    $q = $db->prepare('SELECT t.*, pa.nazwa AS a_nazwa, pa.x AS ax, pa.y AS ay, pb.x AS bx, pb.y AS by_ FROM ttd_trasy t
        JOIN mapa_planety pa ON pa.id = t.planeta_a JOIN mapa_planety pb ON pb.id = t.planeta_b WHERE t.id = ?');
    $q->execute([$id]);
    $t = $q->fetch(PDO::FETCH_ASSOC);
    if (!$t) blad('Nie ma takiej trasy.', 404);
    $q = $db->prepare("SELECT id FROM ttd_trasy WHERE firma_id = ? AND statek_id = ? AND status = 'aktywna' AND id <> ?");
    $q->execute([$t['firma_id'], $t['statek_id'], $id]);
    if ($inna = $q->fetchColumn()) blad("Ten statek obsługuje już inną aktywną trasę (#{$inna}). Najpierw ją wstrzymaj.");
    $firma = null;
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) if ((string) $f['id'] === $t['firma_id']) $firma = $f;
    $statek = $firma ? ttd_statek_firmy($firma, $t['statek_id']) : null;
    if (!$statek) blad('Statku tej trasy nie ma już we flocie firmy.');
    $hiper = (float) ($statek['hipernaped'] ?? 2);
    $cz = ttd_czasy(ttd_odl(['x' => $t['ax'], 'y' => $t['ay']], ['x' => $t['bx'], 'y' => $t['by_']]), $hiper);
    $dolot = 0;
    $postoj = (string) ($statek['planeta'] ?? '');
    if ($postoj !== '' && mb_strtolower($postoj) !== mb_strtolower($t['a_nazwa'])) {
        $q = $db->prepare('SELECT x, y FROM mapa_planety WHERE LOWER(nazwa) = LOWER(?) LIMIT 1');
        $q->execute([$postoj]);
        if ($p = $q->fetch(PDO::FETCH_ASSOC)) $dolot = ttd_czasy(ttd_odl($p, ['x' => $t['ax'], 'y' => $t['ay']]), $hiper)['lot_s'];
    }
    $db->prepare("UPDATE ttd_trasy SET status = 'aktywna', start_s = ?, obieg_s = ?, lot_s = ?, cykle_od_startu = 0, komunikat = ? WHERE id = ?")
        ->execute([czas_teraz() + $dolot, $cz['obieg_s'], $cz['lot_s'], $dolot ? "Dolot z {$postoj} na {$t['a_nazwa']}." : null, $id]);
}

function ttd_zatrzymaj(int $id, string $status = 'wstrzymana'): void
{
    $db = polaczenie_bazy();
    $q = $db->prepare('SELECT t.firma_id, t.statek_id, t.status, pa.nazwa AS a_nazwa FROM ttd_trasy t JOIN mapa_planety pa ON pa.id = t.planeta_a WHERE t.id = ?');
    $q->execute([$id]);
    $t = $q->fetch(PDO::FETCH_ASSOC);
    if (!$t) return;
    $db->prepare('UPDATE ttd_trasy SET status = ?, start_s = NULL WHERE id = ?')->execute([$status, $id]);
    if ($t['status'] === 'aktywna') ttd_statek_postoj($t['firma_id'], $t['statek_id'], $t['a_nazwa']);
}

function ttd_ostatnie_kursy(int $id, int $ile = 5): array
{
    if (!ttd_etap2()) return [];
    $q = polaczenie_bazy()->prepare('SELECT koniec_s, ilosc_t, cena_a, cena_b, przychod, koszt, uwagi FROM ttd_kursy WHERE trasa_id = ? ORDER BY koniec_s DESC LIMIT ' . $ile);
    $q->execute([$id]);
    return array_map(fn($r) => ['koniec_s' => (int) $r['koniec_s'], 'ilosc_t' => (float) $r['ilosc_t'], 'cena_a' => (float) $r['cena_a'],
        'cena_b' => (float) $r['cena_b'], 'przychod' => (int) $r['przychod'], 'koszt' => (int) $r['koszt'], 'uwagi' => $r['uwagi']], $q->fetchAll(PDO::FETCH_ASSOC));
}

// Statki wszystkich firm na aktywnych trasach (jak pojazdy konkurencji w OpenTTD) — położenie liczy przeglądarka
// z cyklu trasy. Tylko trasy między planetami jawnymi.
function ttd_statki_w_locie(): array
{
    if (!ttd_dostepna() || !ttd_etap2()) return [];
    $nazwy = [];
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) {
        $nazwy[(string) $f['id']] = ['firma' => $f['nazwa'], 'statki' => array_column($f['dane']['flota'] ?? [], 'nazwa', 'id')];
    }
    $q = polaczenie_bazy()->query("SELECT t.id, t.firma_id, t.statek_id, t.towar, t.start_s, t.obieg_s, t.lot_s, pa.nazwa AS a, pa.x AS ax, pa.y AS ay,
            pb.nazwa AS b, pb.x AS bx, pb.y AS by_, g.nazwa AS towar_nazwa
        FROM ttd_trasy t JOIN mapa_planety pa ON pa.id = t.planeta_a JOIN mapa_planety pb ON pb.id = t.planeta_b
        LEFT JOIN gosp_towary g ON g.kod = t.towar WHERE t.status = 'aktywna' AND t.start_s IS NOT NULL");
    $w = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        if (!publ_jawna($r['a']) || !publ_jawna($r['b'])) continue;
        $n = $nazwy[$r['firma_id']] ?? ['firma' => '?', 'statki' => []];
        $w[] = ['trasa' => (int) $r['id'], 'firma' => $n['firma'], 'statek' => $n['statki'][$r['statek_id']] ?? 'statek',
            'towar' => $r['towar_nazwa'] ?? $r['towar'], 'a' => $r['a'], 'b' => $r['b'],
            'ax' => (float) $r['ax'], 'ay' => (float) $r['ay'], 'bx' => (float) $r['bx'], 'by' => (float) $r['by_'],
            'start_s' => (int) $r['start_s'], 'obieg_s' => (int) $r['obieg_s'], 'lot_s' => (int) $r['lot_s'], 'ladunek_s' => TTD_LADUNEK_S];
    }
    return $w;
}
