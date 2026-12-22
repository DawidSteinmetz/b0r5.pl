<?php
// ECONOMY 2.0 — RDZEŃ: podmioty gospodarcze, rozliczenie świata, kroki świata, rejestr działań MG, diagnostyka.
// Projekt: docs/economy2/05_architektura_wdrozenie.md (rozdz. 1.2, 1.4, 28.2, 32.2 i 36). Tabele: api/migracje/168_gosp_fundament.sql.
//
// Plik nie jest na liście require w api/index.php: wczytuje go gosp_wymagaj('gosp_rdzen') — dla akcji z prefiksem
// mg_gosp_ (mapa GOSP_AKCJE), z końca ttd_rozlicz() i z crona. Bez migracji 168 (gosp2_dostepna() = false) rozliczenia,
// podmioty i kroki nic nie robią, a reszta gry działa jak dotąd.
//
// Akcje (tylko MG):
//   mg_gosp_procesy  GET   chwila rozliczenia, kroki świata i crona, wersja serwera bazy, test CHECK
//   mg_gosp_rozlicz  POST  {powod}: rozlicza gospodarkę do teraz i zapisuje to w rejestrze
//   mg_gosp_dziennik GET   rejestr działań MG: ?mg= &akcja= &cel= &od_s= &do_s= &przed_id=
//
// Poprawność gospodarki nie zależy od crona ani od CHECK: kod sprawdza warunki pod blokadą, CHECK to druga linia obrony.

declare(strict_types=1);

const GOSP_DZIENNIK_STRONA = 50;
const GOSP_PODMIOTY_RODZAJE = ['gracz', 'firma', 'npc', 'frakcja', 'imperium', 'swiat'];

// Czy baza tego świata ma tabele fundamentu (migracja 168). Nazwa z „2”, bo gosp_dostepna() to dawna gospodarka produkcji.
function gosp2_dostepna(): bool
{
    return tabela_sql_dostepna('gosp_oplaty_slownik'); // ostatnia tabela migracji: gdy jest, są wszystkie
}

function gosp_wymagaj_tabel(): void
{
    if (!gosp2_dostepna()) blad('Brak tabel gospodarki: zaimportuj w phpMyAdmin plik 088_gosp_fundament.sql.', 503);
}

// ---------- podmioty gospodarcze ----------
// Podmiot to para (rodzaj, id). Gracz: ID konta. Firma: id z dokumentu firmy. Nazwa jest tylko do wyświetlania.

function gosp_podmiot_szukaj(string $rodzaj, string $id): ?array
{
    $q = polaczenie_bazy()->prepare('SELECT rodzaj, id, nazwa, status, utworzono_s FROM gosp_podmioty WHERE rodzaj = ? AND id = ?');
    $q->execute([$rodzaj, $id]);
    return $q->fetch(PDO::FETCH_ASSOC) ?: null;
}

function gosp_podmiot(string $rodzaj, string $id): array
{
    return gosp_podmiot_szukaj($rodzaj, $id) ?? blad('Nie ma takiego podmiotu gospodarczego.', 404);
}

// Wiersz podmiotu: zakłada brakujący, a przy zmianie nazwy ją odświeża. Działa też w trwającej transakcji polecenia.
function gosp_podmiot_zaloz(string $rodzaj, string $id, string $nazwa): array
{
    if (!in_array($rodzaj, GOSP_PODMIOTY_RODZAJE, true) || $id === '' || strlen($id) > 40) {
        throw new LogicException("Zły podmiot gospodarczy: {$rodzaj}/{$id}");
    }
    $nazwa = mb_substr(trim($nazwa) !== '' ? trim($nazwa) : $id, 0, 160);
    $jest = gosp_podmiot_szukaj($rodzaj, $id);
    if ($jest && $jest['nazwa'] === $nazwa) return $jest;
    // Dwa równoległe żądania mogą założyć ten sam wiersz: drugie tylko ustawi nazwę.
    polaczenie_bazy()->prepare('INSERT INTO gosp_podmioty (rodzaj, id, nazwa, utworzono_s) VALUES (?,?,?,?)
        ON DUPLICATE KEY UPDATE nazwa = VALUES(nazwa)')->execute([$rodzaj, $id, $nazwa, czas_teraz()]);
    return ['rodzaj' => $rodzaj, 'id' => $id, 'nazwa' => $nazwa, 'status' => $jest['status'] ?? 'aktywny',
        'utworzono_s' => $jest['utworzono_s'] ?? czas_teraz()];
}

// $u: konto z ja() / wymagaj_logowania().
function gosp_podmiot_gracza(array $u): array
{
    return gosp_podmiot_zaloz('gracz', (string) $u['id'], (string) (($u['postac'] ?? '') ?: ($u['login'] ?? '')));
}

function gosp_podmiot_firmy(string $fid): array
{
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) {
        if ((string) $f['id'] === $fid) return gosp_podmiot_zaloz('firma', $fid, (string) $f['nazwa']);
    }
    blad('Nie ma takiej firmy.', 404);
}

// Wartość do strojenia ze słownika (gosp_oplaty_slownik); bez tabeli albo wiersza: $domyslna. Jeden odczyt na żądanie.
function gosp_oplata(string $klucz, float $domyslna): float
{
    static $w = null;
    if ($w === null) {
        $w = gosp2_dostepna() ? array_map('floatval', polaczenie_bazy()->query('SELECT klucz, wartosc FROM gosp_oplaty_slownik')->fetchAll(PDO::FETCH_KEY_PAIR)) : [];
    }
    return $w[$klucz] ?? $domyslna;
}

// Transakcja zmiany w gospodarce; zakleszczenie powtarza. W trwającej transakcji tylko wykonuje.
function gosp_transakcja(callable $fn): mixed
{
    $db = polaczenie_bazy();
    if ($db->inTransaction()) return $fn();
    for ($proba = 1; ; $proba++) {
        $db->beginTransaction();
        try {
            $w = $fn();
            $db->commit();
            return $w;
        } catch (Throwable $e) {
            if ($db->inTransaction()) $db->rollBack();
            if ($proba < 3 && $e instanceof PDOException && in_array((int) ($e->errorInfo[1] ?? 0), [1213, 1205], true)) continue;
            throw $e;
        }
    }
}

// ---------- kroki świata ----------

// Znak życia kroku: 'cron:<krok>' (api/cron.php), 'pora:gosp' (odczyt gracza), 'mg:gosp' (polecenie MG).
// Zapis pomocniczy: błąd trafia do dziennika błędów i nie zatrzymuje gry.
function gosp_krok_zapisz(string $klucz, float $trwalMs, string $wynik): void
{
    try {
        if (!gosp2_dostepna()) return;
        polaczenie_bazy()->prepare('INSERT INTO swiat_kroki (klucz, ostatni_real_s, ostatni_swiat_s, trwal_ms, wynik) VALUES (?,?,?,?,?)
            ON DUPLICATE KEY UPDATE ostatni_real_s = VALUES(ostatni_real_s), ostatni_swiat_s = VALUES(ostatni_swiat_s),
                trwal_ms = VALUES(trwal_ms), wynik = VALUES(wynik)')
            ->execute([mb_substr($klucz, 0, 40), time(), czas_teraz(), max(0, (int) round($trwalMs)), mb_substr($wynik, 0, 200)]);
    } catch (Throwable $e) {
        dziennik_bledow('gosp_krok_zapisz: ' . $e->getMessage());
    }
}

// ---------- rozliczenie świata ----------

// Najrzadszy zapis: co godzinę świata, a przy szybkim tempie co minutę realną (x3600: co 60 h świata), najwyżej co 30 dób (x86400: co 30 s).
const GOSP_OKNO_MAKS_S = 30 * 86400;

function gosp_okno_s(): int
{
    return max(3600, (int) round(min(GOSP_OKNO_MAKS_S, zegar_tempo(zegar_swiata()) * 60)));
}

// Doby, na które muszą starczyć magazyny zakładów, gdy zapisy dzieli więcej dób niż mieści zwykły magazyn (x86400).
// Statki zabierają i dowożą towar między zapisami, więc mały magazyn stałby pusty albo pełny. Do x3600: 0, bez zmian.
function gosp_bufor_dob(): float
{
    $dob = gosp_okno_s() / 86400;
    return $dob > 3 ? 2 * $dob : 0.0;
}

// Wiersz rozliczenia pod blokadą nr 0 (pierwsza w każdej transakcji zmieniającej rynek). Null: zajęty przez kogoś innego.
function gosp_zablokuj(PDO $db, bool $czekaj): ?array
{
    $sql = 'SELECT rynek_do_s, zalegle_zdarzen FROM gosp_rozliczenie WHERE id = 1 FOR UPDATE';
    $nowait = !$czekaj && gosp_wersja_bazy((string) $db->getAttribute(PDO::ATTR_SERVER_VERSION))['nowait'];
    // Czekanie ograniczone: polecenie 3 s; odczyt na starym serwerze bez NOWAIT najwyżej 1 s.
    if (!$nowait) $db->exec('SET SESSION innodb_lock_wait_timeout = ' . ($czekaj ? 3 : 1));
    try {
        $w = $db->query($sql . ($nowait ? ' NOWAIT' : ''))->fetch(PDO::FETCH_ASSOC);
    } catch (PDOException $e) {
        // 3572 = zajęty (MySQL, NOWAIT), 1205 = minął czas oczekiwania (także NOWAIT w MariaDB).
        if (in_array((int) ($e->errorInfo[1] ?? 0), [3572, 1205], true)) return null;
        throw $e;
    } finally {
        if (!$nowait) $db->exec('SET SESSION innodb_lock_wait_timeout = DEFAULT');
    }
    if (!$w) throw new RuntimeException('Brak wiersza gosp_rozliczenie (id = 1).');
    return $w;
}

// Orkiestrator: wszystkie zdarzenia gospodarki z (od, do], w kolejności z rozdz. 1.4. Wołany pod blokadą nr 0.
// Zakłady graczy (api/zaklady_silnik.php). Gdy skończy się budżet, 'do' jest chwilą ostatniego rozliczonego kroku, a 'zalegle'
// liczbą pozostałych. 'powiadom': [[firma, tytuł, treść], …], wysyłane po zatwierdzeniu transakcji.
function gosp_rozlicz_do(PDO $db, int $od, int $do): array
{
    if (!tabela_sql_dostepna('gosp_zaklady_historia')) return ['do' => $do, 'zdarzen' => 0, 'zalegle' => 0];
    gosp_wymagaj('rynek');
    gosp_wymagaj('zaklady_silnik');
    return zak_rozlicz($db, $od, $do);
}

// Rozlicza do chwili $do we własnej transakcji. $wTransakcji(przed, po): dopisek w tej samej transakcji (rejestr MG).
// Stan: 'rozliczone' | 'aktualne' (nic do zrobienia) | 'zajete' (liczy ktoś inny).
function gosp_rozlicz(int $do, bool $czekaj, ?callable $wTransakcji = null): array
{
    $db = polaczenie_bazy();
    if ($db->inTransaction()) throw new LogicException('gosp_rozlicz() wymaga własnej transakcji.');
    // Wiersz kasuje reset świata; zakładamy go przed transakcją, żeby było co zablokować. Zapis tylko, gdy go brakuje:
    // INSERT na istniejącym wierszu czekałby na cudzą blokadę.
    if (!$db->query('SELECT 1 FROM gosp_rozliczenie WHERE id = 1')->fetchColumn()) $db->exec('INSERT IGNORE INTO gosp_rozliczenie (id) VALUES (1)');
    $powiadom = [];
    $db->beginTransaction();
    try {
        $w = gosp_zablokuj($db, $czekaj);
        if ($w === null) {
            $db->rollBack();
            return ['stan' => 'zajete', 'zdarzen' => 0];
        }
        $przed = (int) $w['rynek_do_s'];
        $wynik = ['stan' => 'aktualne', 'przed' => $przed, 'po' => $przed, 'zdarzen' => 0, 'zalegle' => (int) $w['zalegle_zdarzen']];
        // Chwila rozliczenia nigdy się nie cofa. Równoległe żądanie mogło ją przesunąć, zanim dostaliśmy blokadę.
        if ($do > $przed) {
            // 0 = nowy świat albo świeża migracja: od tej chwili zaczyna się liczenie, wstecz nie ma czego rozliczać.
            $r = $przed === 0 ? ['do' => $do, 'zdarzen' => 0, 'zalegle' => 0] : gosp_rozlicz_do($db, $przed, $do);
            $db->prepare('UPDATE gosp_rozliczenie SET rynek_do_s = ?, zalegle_zdarzen = ?, przebieg_real_s = ? WHERE id = 1')
                ->execute([$r['do'], $r['zalegle'], time()]);
            $powiadom = $r['powiadom'] ?? [];
            $wynik = ['stan' => 'rozliczone', 'przed' => $przed, 'po' => $r['do'], 'zdarzen' => $r['zdarzen'], 'zalegle' => $r['zalegle']];
        }
        if ($wTransakcji) $wTransakcji($wynik);
        $db->commit();
    } catch (Throwable $e) {
        if ($db->inTransaction()) $db->rollBack();
        // Zakleszczenie z rozliczeniem transportu: nic nie zapisano, następny przebieg policzy to samo.
        if ($e instanceof PDOException && in_array((int) ($e->errorInfo[1] ?? 0), [1213, 1205], true)) return ['stan' => 'zajete', 'zdarzen' => 0];
        throw $e;
    }
    foreach ($powiadom as [$fid, $tytul, $tresc]) ttd_powiadom_firme($fid, 'zaklady', $tytul, $tresc);
    return $wynik;
}

// Rozliczenie przy odczytach gracza i z crona: do granicy okna, bez czekania na blokadę. Zwykle kończy się na jednym
// zapytaniu po kluczu głównym. $klucz: pod jaką nazwą zapisać krok świata (null — zapisuje wołający).
function gosp_rozlicz_odczyt(?string $klucz = 'pora:gosp'): array
{
    if (!gosp2_dostepna()) return ['stan' => 'brak_tabel', 'zdarzen' => 0];
    if (polaczenie_bazy()->inTransaction()) return ['stan' => 'zajete', 'zdarzen' => 0];
    $okno = gosp_okno_s();
    $do = intdiv(czas_teraz(), $okno) * $okno;
    $jest = polaczenie_bazy()->query('SELECT rynek_do_s FROM gosp_rozliczenie WHERE id = 1')->fetchColumn();
    if ($jest !== false && $do <= (int) $jest) return ['stan' => 'aktualne', 'zdarzen' => 0];
    $t = microtime(true);
    $w = gosp_rozlicz($do, false);
    if ($klucz !== null && $w['stan'] === 'rozliczone') gosp_krok_zapisz($klucz, (microtime(true) - $t) * 1000, gosp_wynik_opis($w));
    return $w;
}

function gosp_wynik_opis(array $w): string
{
    return $w['stan'] . ', zdarzeń ' . $w['zdarzen'] . (!empty($w['zalegle']) ? ', zaległych ' . $w['zalegle'] : '');
}

// ---------- rejestr działań MG ----------

// Powód z żądania: obowiązkowy w każdej akcji MG zmieniającej gospodarkę.
function gosp_powod(): string
{
    $p = wejscie()['powod'] ?? '';
    $p = is_string($p) ? trim($p) : '';
    if (mb_strlen($p) < 3 || mb_strlen($p) > 500) blad('Podaj powód (3–500 znaków).');
    return $p;
}

// Wpis w rejestrze, w tej samej transakcji co zmiana. Rejestr jest tylko dopisywany: nie ma kodu, który go zmienia lub kasuje.
function gosp_mg_zapisz(array $mg, string $akcja, string $celRodzaj, string $celId, string $powod, ?array $przed = null, ?array $po = null, ?string $op = null): int
{
    $db = polaczenie_bazy();
    if (!$db->inTransaction()) throw new LogicException('gosp_mg_zapisz() woła się w transakcji zmiany.');
    $json = fn(?array $d) => $d === null ? null : json_encode($d, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    $db->prepare('INSERT INTO gosp_interwencje_mg (mg_id, czas_s, czas_utc, akcja, cel_rodzaj, cel_id, powod, przed, po, op) VALUES (?,?,?,?,?,?,?,?,?,?)')
        ->execute([(string) $mg['id'], czas_teraz(), gmdate('Y-m-d H:i:s'), $akcja, $celRodzaj, $celId, $powod, $json($przed), $json($po), $op]);
    return (int) $db->lastInsertId();
}

function gosp_dziennik(array $f): array
{
    $gdzie = [];
    $par = [];
    foreach (['mg' => 'mg_id', 'akcja' => 'akcja'] as $pole => $kol) {
        if (($v = trim((string) ($f[$pole] ?? ''))) !== '') { $gdzie[] = "{$kol} = ?"; $par[] = $v; }
    }
    if (($v = trim((string) ($f['cel'] ?? ''))) !== '') { $gdzie[] = '(cel_rodzaj = ? OR cel_id = ?)'; array_push($par, $v, $v); }
    foreach (['od_s' => 'czas_s >= ?', 'do_s' => 'czas_s < ?', 'przed_id' => 'id < ?'] as $pole => $war) {
        if (is_numeric($f[$pole] ?? null)) { $gdzie[] = $war; $par[] = (int) $f[$pole]; }
    }
    $db = polaczenie_bazy();
    $q = $db->prepare('SELECT id, mg_id, czas_s, czas_utc, akcja, cel_rodzaj, cel_id, powod, przed, po, op FROM gosp_interwencje_mg'
        . ($gdzie ? ' WHERE ' . implode(' AND ', $gdzie) : '') . ' ORDER BY id DESC LIMIT ' . (GOSP_DZIENNIK_STRONA + 1));
    $q->execute($par);
    $wpisy = $q->fetchAll(PDO::FETCH_ASSOC);
    $dalej = count($wpisy) > GOSP_DZIENNIK_STRONA;
    if ($dalej) array_pop($wpisy);
    $loginy = array_column(uzytkownicy(), 'login', 'id');
    foreach ($wpisy as &$w) {
        $w['id'] = (int) $w['id'];
        $w['czas_s'] = (int) $w['czas_s'];
        $w['mg'] = $loginy[$w['mg_id']] ?? $w['mg_id'];
        foreach (['przed', 'po'] as $k) $w[$k] = $w[$k] === null ? null : json_decode((string) $w[$k], true);
    }
    unset($w);
    // Listy do filtrów: kto i jakimi akcjami już coś zmieniał.
    $mg = array_map(fn($id) => ['id' => $id, 'login' => $loginy[$id] ?? $id],
        $db->query('SELECT DISTINCT mg_id FROM gosp_interwencje_mg ORDER BY mg_id')->fetchAll(PDO::FETCH_COLUMN));
    $akcje = $db->query('SELECT DISTINCT akcja FROM gosp_interwencje_mg ORDER BY akcja')->fetchAll(PDO::FETCH_COLUMN);
    return ['wpisy' => $wpisy, 'dalej' => $dalej, 'mg' => $mg, 'akcje' => $akcje];
}

// ---------- diagnostyka ----------

// Wersja serwera bazy bieżącego świata i to, co z niej wynika.
function gosp_serwer_bazy(PDO $pdo): array
{
    return gosp_wersja_bazy((string) $pdo->query('SELECT VERSION()')->fetchColumn());
}

// MariaDB podaje sterownikowi wersję z przedrostkiem 5.5.5-, który nic nie znaczy.
function gosp_wersja_bazy(string $wersja): array
{
    $wersja = preg_replace('/^5\.5\.5-(?=\d)/', '', $wersja);
    $mariadb = stripos($wersja, 'mariadb') !== false;
    preg_match('/^(\d+)\.(\d+)\.(\d+)/', $wersja, $m);
    $numer = $m ? sprintf('%d.%d.%d', $m[1], $m[2], $m[3]) : '0.0.0';
    // SELECT … FOR UPDATE NOWAIT: MySQL od 8.0.1, MariaDB od 10.3. Starsze: krótkie czekanie (gosp_zablokuj).
    $nowait = $mariadb ? version_compare($numer, '10.3.0', '>=') : version_compare($numer, '8.0.1', '>=');
    return ['wersja' => $wersja, 'silnik' => $mariadb ? 'MariaDB' : 'MySQL', 'numer' => $numer, 'nowait' => $nowait];
}

// Czy serwer egzekwuje CHECK: próba wpisania złego wiersza do tabeli tymczasowej (znika z połączeniem).
// 'egzekwowany' | 'ignorowany' | 'nieznany' (np. brak uprawnienia CREATE TEMPORARY TABLES).
function gosp_test_check(PDO $pdo): array
{
    $tabela = 'gosp_test_check_' . bin2hex(random_bytes(4));
    try {
        $pdo->exec("CREATE TEMPORARY TABLE `$tabela` (x INT NOT NULL, CONSTRAINT ck_gosp_test CHECK (x >= 0))");
    } catch (PDOException $e) {
        return ['wynik' => 'nieznany', 'opis' => 'Nie udało się założyć tabeli tymczasowej: ' . $e->getMessage()];
    }
    try {
        $pdo->exec("INSERT INTO `$tabela` (x) VALUES (-1)");
        $wynik = ['wynik' => 'ignorowany', 'opis' => 'Serwer przyjął wiersz łamiący CHECK.'];
    } catch (PDOException $e) {
        $kod = (int) ($e->errorInfo[1] ?? 0);
        // 3819 = ER_CHECK_CONSTRAINT_VIOLATED (MySQL), 4025 = ER_CONSTRAINT_FAILED (MariaDB).
        $wynik = in_array($kod, [3819, 4025], true)
            ? ['wynik' => 'egzekwowany', 'opis' => 'Serwer odrzucił wiersz łamiący CHECK.']
            : ['wynik' => 'nieznany', 'opis' => 'Nieoczekiwany błąd: ' . $e->getMessage()];
    }
    try { $pdo->exec("DROP TEMPORARY TABLE IF EXISTS `$tabela`"); } catch (PDOException) {}
    return $wynik;
}

// Chwila rozliczenia i kroki świata dla panelu MG. Null bez migracji 168.
function gosp_stan_rozliczenia(): ?array
{
    if (!gosp2_dostepna()) return null;
    $db = polaczenie_bazy();
    $w = $db->query('SELECT rynek_do_s, zalegle_zdarzen, przebieg_real_s FROM gosp_rozliczenie WHERE id = 1')->fetch(PDO::FETCH_ASSOC) ?: [];
    $do = (int) ($w['rynek_do_s'] ?? 0);
    $kroki = $db->query('SELECT klucz, ostatni_real_s, ostatni_swiat_s, trwal_ms, wynik FROM swiat_kroki ORDER BY klucz')->fetchAll(PDO::FETCH_ASSOC);
    foreach ($kroki as &$k) foreach (['ostatni_real_s', 'ostatni_swiat_s', 'trwal_ms'] as $p) $k[$p] = (int) $k[$p];
    unset($k);
    return [
        'rozliczono_do_s' => $do ?: null,
        'zalegle_zdarzen' => (int) ($w['zalegle_zdarzen'] ?? 0),
        'przebieg_real_s' => (int) ($w['przebieg_real_s'] ?? 0) ?: null,
        'okno_s' => gosp_okno_s(),
        'zegar_cofniety' => $do > czas_teraz(),
        'kroki' => $kroki,
        'podmioty' => array_map('intval', $db->query('SELECT rodzaj, COUNT(*) FROM gosp_podmioty GROUP BY rodzaj')->fetchAll(PDO::FETCH_KEY_PAIR)),
    ];
}

function obsluz_gosp_rdzen(string $akcja, bool $post): void
{
    switch ($akcja) {

        case 'mg_gosp_procesy':
            wymagaj_mg();
            if ($post) blad('Ta akcja tylko odczytuje (GET).', 405);
            $pdo = polaczenie_bazy();
            $kod = instancja_kod();
            odpowiedz([
                'swiat' => $kod ?? 'gra',
                'swiat_nazwa' => instancja_opis($kod)['nazwa'],
                'czas_swiata' => czas_teraz(),
                'czas_realny' => time(),
                'tempo' => zegar_tempo(zegar_swiata()),
                'baza' => gosp_serwer_bazy($pdo),
                'check' => gosp_test_check($pdo),
                'etap' => 'E6',
                'rozliczenie' => gosp_stan_rozliczenia(),
            ]);

        case 'mg_gosp_rozlicz':
            $mg = wymagaj_mg();
            if (!$post) blad('Zła metoda.', 405);
            $powod = gosp_powod();
            gosp_wymagaj_tabel();
            $t = microtime(true);
            $w = gosp_rozlicz(czas_teraz(), true, fn(array $w) => gosp_mg_zapisz($mg, $akcja, 'swiat', instancja_kod() ?? 'gra', $powod,
                ['rozliczono_do_s' => $w['przed']], ['rozliczono_do_s' => $w['po'], 'zdarzen' => $w['zdarzen']]));
            if ($w['stan'] === 'zajete') blad('Gospodarkę rozlicza teraz ktoś inny. Spróbuj za chwilę.', 503);
            gosp_krok_zapisz('mg:gosp', (microtime(true) - $t) * 1000, gosp_wynik_opis($w));
            odpowiedz(['ok' => true, 'wynik' => $w, 'rozliczenie' => gosp_stan_rozliczenia()]);

        case 'mg_gosp_dziennik':
            wymagaj_mg();
            if ($post) blad('Ta akcja tylko odczytuje (GET).', 405);
            gosp_wymagaj_tabel();
            odpowiedz(gosp_dziennik($_GET));

        default:
            blad('Nieznana akcja gospodarki.', 404);
    }
}
