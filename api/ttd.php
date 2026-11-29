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
    obsluz_ttd_firmy($akcja, $post);
    switch ($akcja) {
        case 'ttd_mapa':
            odpowiedz(['planety' => ttd_pkb_planet(), 'czas' => czas_teraz()]);

        case 'ttd_statki':
            $u = wymagaj_logowania();
            $statki = [];
            foreach (ttd_moje_firmy($u) as $f) {
                foreach ($f['dane']['flota'] ?? [] as $s) {
                    $statki[] = ['firma_id' => (string) $f['id'], 'firma' => $f['nazwa'], 'id' => (string) ($s['id'] ?? ''),
                        'nazwa' => (string) ($s['nazwa'] ?? 'Statek'), 'ladownosc_t' => (float) ($s['ladownosc'] ?? 0), 'stan' => (string) ($s['stan'] ?? ''),
                        'hipernaped' => (float) ($s['hipernaped'] ?? 2), 'kategorie' => $s['kategorie'] ?? null, 'planeta' => $s['planeta'] ?? null];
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

// ---------- firmy i statki (jak w OpenTTD: założenie firmy z kredytem, zakup pojazdu w doku) ----------
//
// Firma przewozowa to zwykła firma z profilem „transport” (dokument datapad_dane 'firmy', rachunek w banku
// świata 'f:<id>'), z dodatkowym blokiem dane.ttd: siedziba, data założenia, kredyt. Jeden gracz zakłada w jednym
// świecie jedną taką firmę. Statek kupiony w stoczni trafia do dane.flota z klasą z katalogu (ładowność, napęd,
// utrzymanie) i planetą postoju. Odsetki kredytu i koszty utrzymania naliczy etap 2 (obsługa w czasie świata).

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
