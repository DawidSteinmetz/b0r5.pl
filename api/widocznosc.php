<?php
// Widoczność planet: jedna reguła serwera „czy konto widzi planetę”.
//
// Kategoria planety (mapa_planety.kategoria -> planety_kategorie.tryb) mówi, kto ją widzi:
//   wszyscy    — każdy, także gość
//   zalogowani — każde zalogowane konto
//   wiedza     — MG oraz konta, które znają planetę (planety_wiedza) albo jej kategorię (planety_wiedza_kategorie)
//   mg         — tylko MG
//   nikt       — nikt (planety zapieczętowane; leżą w mapa_planety_ukryte, której gra nie czyta)
// Wiedzę nadaje MG, kartridż (wgranie egzemplarza) albo odkrycie — zawsze przez wiedza_nadaj().
// Bez migracji 098 działa dawna reguła: planety_gry.zastrzezona + planety_widocznosc_konta.

declare(strict_types=1);

const WIDOCZNOSC_ZRODLA = ['mg', 'kartridz', 'odkrycie', 'migracja'];

function widocznosc_kategorie_dostepne(): bool
{
    return tabela_sql_dostepna('planety_kategorie') && tabela_sql_dostepna('planety_wiedza');
}

// Układy questów, których nikt jeszcze nie odkrył (api/planety_questy.php, migracja 125).
const PLANETA_NIEODKRYTA = 'nieodkryta';

// Końcówka WHERE dla zapytań o planetę po miejscu na mapie (ruch flot, okno): pomija układy nieodkryte, także dla MG.
function planety_sql_odkryte(string $a = ''): string
{
    if ($a !== '' && !preg_match('/^[a-z_][a-z0-9_]*$/i', $a)) throw new InvalidArgumentException('Zły alias tabeli.');
    return widocznosc_kategorie_dostepne() ? ' AND ' . ($a !== '' ? "{$a}." : '') . "kategoria<>'" . PLANETA_NIEODKRYTA . "'" : '';
}

// Warunek SQL: ciało poboczne układu — księżyc (macierz_planeta_id) albo kolejna planeta (uklad_planeta_id, migracja 139).
// W ORDER BY stawia główną planetę układu na początku, choćby inna planeta układu miała niższe id.
function planety_sql_poboczna(string $a = 'mapa_planety'): string
{
    static $kolumny = null;
    if (!preg_match('/^[a-z_][a-z0-9_]*$/i', $a)) throw new InvalidArgumentException('Zły alias tabeli.');
    if ($kolumny === null) {
        $kolumny = [];
        foreach (['macierz_planeta_id', 'uklad_planeta_id'] as $k) {
            try { polaczenie_bazy()->query("SELECT $k FROM planety_cykle LIMIT 0"); $kolumny[] = "gl.$k IS NOT NULL"; } catch (Throwable $e) { }
        }
    }
    return $kolumny ? "EXISTS (SELECT 1 FROM planety_cykle gl WHERE gl.planeta_id = {$a}.id AND (" . implode(' OR ', $kolumny) . '))' : "({$a}.id IS NULL)";
}

function widocznosc_login(?array $u): string
{
    return mb_strtolower(trim((string) ($u['login'] ?? '')));
}

function widocznosc_jest_mg(?array $u): bool
{
    return ($u['rola'] ?? '') === 'mg';
}

// Tryby kategorii, które konto widzi bez żadnej wiedzy.
function widocznosc_tryby_bez_wiedzy(?array $u): array
{
    if (widocznosc_jest_mg($u)) return ['wszyscy', 'zalogowani', 'wiedza', 'mg'];
    if ($u) return ['wszyscy', 'zalogowani'];
    return ['wszyscy'];
}

// Warunek SQL „planeta o aliasie $a jest widoczna dla konta $u” (alias tabeli mapa_planety).
// Zwraca [fragment, parametry]; fragment wstawia się do WHERE lub ON.
function planety_sql_warunek(string $a, ?array $u): array
{
    if (!preg_match('/^[a-z_][a-z0-9_]*$/i', $a)) throw new InvalidArgumentException('Zły alias tabeli.');
    if (!widocznosc_kategorie_dostepne()) {
        if (widocznosc_jest_mg($u)) return ['1=1', []];
        if (!tabela_sql_dostepna('planety_gry')) return ['1=1', []];
        $jawna = "NOT EXISTS (SELECT 1 FROM planety_gry wg WHERE wg.planeta_id={$a}.id AND wg.zastrzezona=1)";
        $login = widocznosc_login($u);
        if ($login === '' || !tabela_sql_dostepna('planety_widocznosc_konta')) return [$jawna, []];
        return ["($jawna OR EXISTS (SELECT 1 FROM planety_widocznosc_konta wd WHERE wd.planeta_id={$a}.id AND LOWER(wd.konto_login)=?))", [$login]];
    }
    $tryby = "'" . implode("','", widocznosc_tryby_bez_wiedzy($u)) . "'";
    $login = widocznosc_login($u);
    if ($login === '' || widocznosc_jest_mg($u)) {
        return ["EXISTS (SELECT 1 FROM planety_kategorie wk WHERE wk.kod={$a}.kategoria AND wk.tryb IN ($tryby))", []];
    }
    $wiedza = "EXISTS (SELECT 1 FROM planety_wiedza ww WHERE ww.planeta_id={$a}.id AND ww.konto_login=?)";
    if (tabela_sql_dostepna('planety_wiedza_kategorie')) {
        $wiedza .= " OR EXISTS (SELECT 1 FROM planety_wiedza_kategorie wwk WHERE wwk.kategoria=wk.kod AND wwk.konto_login=?)";
        $param = [$login, $login];
    } else {
        $param = [$login];
    }
    // Starsze prywatne paczki SQL dopisują dostęp do planety_widocznosc_konta — też się liczy.
    if (tabela_sql_dostepna('planety_widocznosc_konta')) {
        $wiedza .= " OR EXISTS (SELECT 1 FROM planety_widocznosc_konta wd WHERE wd.planeta_id={$a}.id AND LOWER(wd.konto_login)=?)";
        $param[] = $login;
    }
    return ["EXISTS (SELECT 1 FROM planety_kategorie wk WHERE wk.kod={$a}.kategoria AND (wk.tryb IN ($tryby) OR (wk.tryb='wiedza' AND ($wiedza))))", $param];
}

// Zbiór id planet widocznych dla konta: [id => true]. Jedno zapytanie na żądanie i konto.
function planety_widoczne_dla(?array $u): array
{
    static $cache = [];
    $klucz = (widocznosc_jest_mg($u) ? 'mg:' : ($u ? 'k:' : 'g:')) . widocznosc_login($u);
    if (isset($cache[$klucz])) return $cache[$klucz];
    try {
        [$w, $p] = planety_sql_warunek('p', $u);
        $q = polaczenie_bazy()->prepare("SELECT p.id FROM mapa_planety p WHERE $w");
        $q->execute($p);
        $zbior = array_fill_keys(array_map('intval', $q->fetchAll(PDO::FETCH_COLUMN)), true);
    } catch (Throwable $e) {
        $zbior = [];
    }
    return $cache[$klucz] = $zbior;
}

function planeta_widoczna_dla(int $planetaId, ?array $u): bool
{
    return isset(planety_widoczne_dla($u)[$planetaId]);
}

// Pamięć listy niewidocznych planet między żądaniami (filtr każdej odpowiedzi API: ok. 30–70 ms zapytania na hostingu).
// Plik api/dane/pamiec_widocznosc_<świat>_ukryte_<konto>.json jest ważny, póki jest nowszy niż znacznik zmian widoczności
// (widocznosc_zmieniona: wiedza kont, kategorie, kartridże, nasłuch, układy z szumu) i najwyżej WIDOCZNOSC_PAMIEC_S
// (zmiany ręczne w SQL i miejsca bez znacznika). Znacznik dotykany jest od razu i jeszcze raz na końcu żądania (transakcje).
const WIDOCZNOSC_PAMIEC_S = 60;
function widocznosc_pamiec_plik(string $co): string
{
    return __DIR__ . '/dane/pamiec_widocznosc_' . preg_replace('/[^a-z0-9_]/i', '', (instancja_kod() ?? 'gra') . '_' . $co) . '.json';
}

function widocznosc_pamiec_czytaj(string $plik): ?array
{
    $t = @filemtime($plik);
    if ($t === false || time() - $t >= WIDOCZNOSC_PAMIEC_S) return null;
    $znacznik = @filemtime(widocznosc_pamiec_plik('wersja'));
    if ($znacznik !== false && $t <= $znacznik) return null; // ta sama sekunda co zmiana: liczymy od nowa
    $z = json_decode((string) @file_get_contents($plik), true);
    return is_array($z) ? $z : null;
}

function widocznosc_pamiec_zapisz(string $plik, array $dane): void
{
    $tmp = $plik . '.' . getmypid() . '.tmp';
    if (@file_put_contents($tmp, json_encode($dane, JSON_UNESCAPED_UNICODE)) !== false) @rename($tmp, $plik);
}

function widocznosc_zmieniona(): void
{
    @touch(widocznosc_pamiec_plik('wersja'));
    static $poKoncu = false;
    if (!$poKoncu) { $poKoncu = true; register_shutdown_function(fn() => @touch(widocznosc_pamiec_plik('wersja'))); }
}

// Planety z mapy, których konto nie widzi: [['id' => '12', 'nazwa' => '…'], …] (do czyszczenia odpowiedzi API).
function planety_niewidoczne_dla(?array $u): array
{
    if (widocznosc_jest_mg($u) || !tabela_sql_dostepna('mapa_planety')) return [];
    // Raz na żądanie i konto: filtr odpowiedzi, giełda i karty publiczne pytają o to samo.
    static $cache = [];
    $klucz = ($u ? 'k:' : 'g:') . widocznosc_login($u);
    if (isset($cache[$klucz])) return $cache[$klucz];
    $plik = widocznosc_pamiec_plik('ukryte_' . md5($klucz));
    if (($z = widocznosc_pamiec_czytaj($plik)) !== null) return $cache[$klucz] = $z;
    $wynik = [];
    try {
        // Układy z gwiazd szumu (api/planety_uklady.php) ukrywa tylko mapa. Ich nazwy zostają w odpowiedziach, bo karta
        // gwiazdy, widok z orbity i okno muszą działać przed dodaniem układu do mapy. Nieodkryte układy questów są wycinane.
        // Warunek widoczności liczy baza tylko dla tych kandydatów (ok. setki wierszy) — wcześniej PHP pobierał id wszystkich
        // widocznych planet mapy (tysiące wierszy z gwiazd szumu), co kosztowało 30–130 ms na każdej odpowiedzi API.
        // NOT (EXISTS …) jest bezpieczne: EXISTS nigdy nie daje NULL.
        [$w, $p] = planety_sql_warunek('p', $u);
        $sql = widocznosc_kategorie_dostepne()
            ? "SELECT p.id,p.nazwa FROM mapa_planety p WHERE p.kategoria<>'jawna' AND (p.kategoria='" . PLANETA_NIEODKRYTA . "' OR p.id < " . UKLAD_ID_OD . ") AND NOT ($w)"
            : "SELECT p.id,p.nazwa FROM mapa_planety p JOIN planety_gry g ON g.planeta_id=p.id WHERE g.zastrzezona=1 AND NOT ($w)";
        $q = polaczenie_bazy()->prepare($sql);
        $q->execute($p);
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) $wynik[] = ['id' => (string) $r['id'], 'nazwa' => (string) $r['nazwa']];
    } catch (Throwable $e) {
        return [];
    }
    widocznosc_pamiec_zapisz($plik, $wynik);
    return $cache[$klucz] = $wynik;
}

// Nazwy (małymi literami) planet, które widzi każdy, także gość: [nazwa => true].
function planety_jawne_nazwy(): array
{
    static $z = null;
    if ($z !== null) return $z;
    $z = [];
    try {
        [$w, $p] = planety_sql_warunek('p', null);
        $q = polaczenie_bazy()->prepare("SELECT p.nazwa FROM mapa_planety p WHERE $w");
        $q->execute($p);
        foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $n) $z[mb_strtolower((string) $n)] = true;
    } catch (Throwable $e) { /* brak mapy */ }
    return $z;
}

// Nazwy (małymi literami) planet niejawnych z mapy, które konto widzi (np. z kartridża): [nazwa => true].
function planety_niejawne_widoczne_nazwy(?array $u): array
{
    static $cache = [];
    $klucz = widocznosc_login($u);
    if (isset($cache[$klucz])) return $cache[$klucz];
    $z = [];
    if ($u && widocznosc_kategorie_dostepne()) {
        try {
            [$w, $p] = planety_sql_warunek('p', $u);
            $q = polaczenie_bazy()->prepare("SELECT p.nazwa FROM mapa_planety p WHERE p.kategoria<>'jawna' AND $w");
            $q->execute($p);
            foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $n) $z[mb_strtolower((string) $n)] = true;
        } catch (Throwable $e) { /* brak mapy */ }
    }
    return $cache[$klucz] = $z;
}

// Planeta katalogu (dokument 'katalog', tabela katalog_planety): pole widoczna_dla [loginy] ogranicza ją do tych kont i MG.
// Konto widzi ją też, gdy zna niejawną planetę mapy o tej samej nazwie (wiedza od MG, z kartridża, z odkrycia).
function katalog_planeta_widoczna(array $p, ?array $u): bool
{
    if (widocznosc_jest_mg($u)) return true;
    $widoczni = array_values(array_filter(array_map(static fn($x) => mb_strtolower(trim((string) $x)), (array) ($p['widoczna_dla'] ?? []))));
    if (!$widoczni) return true;
    $login = widocznosc_login($u);
    if ($login !== '' && in_array($login, $widoczni, true)) return true;
    return isset(planety_niejawne_widoczne_nazwy($u)[mb_strtolower(trim((string) ($p['nazwa'] ?? '')))]);
}

// Nadaje kontu wiedzę o planecie (i jej księżycach, migracja 132). Zwraca true, gdy wiedza o planecie jest nowa.
function wiedza_nadaj(string $login, int $planetaId, string $zrodlo = 'mg', ?int $zrodloId = null): bool
{
    $login = mb_strtolower(trim($login));
    if ($login === '' || !in_array($zrodlo, WIDOCZNOSC_ZRODLA, true) || !widocznosc_kategorie_dostepne()) return false;
    $q = polaczenie_bazy()->prepare('INSERT IGNORE INTO planety_wiedza (konto_login, planeta_id, zrodlo, zrodlo_id) VALUES (?,?,?,?)');
    $q->execute([$login, $planetaId, $zrodlo, $zrodloId]);
    widocznosc_zmieniona();
    polaczenie_bazy()->prepare('INSERT IGNORE INTO planety_wiedza (konto_login, planeta_id, zrodlo, zrodlo_id)
        SELECT ?, planeta_id, ?, ? FROM planety_cykle WHERE macierz_planeta_id = ?')->execute([$login, $zrodlo, $zrodloId, $planetaId]);
    return $q->rowCount() > 0;
}

function wiedza_nadaj_kategorie(string $login, string $kategoria, string $zrodlo = 'mg', ?int $zrodloId = null): bool
{
    $login = mb_strtolower(trim($login));
    if ($login === '' || !in_array($zrodlo, WIDOCZNOSC_ZRODLA, true) || !tabela_sql_dostepna('planety_wiedza_kategorie')) return false;
    $q = polaczenie_bazy()->prepare('INSERT IGNORE INTO planety_wiedza_kategorie (konto_login, kategoria, zrodlo, zrodlo_id) VALUES (?,?,?,?)');
    $q->execute([$login, $kategoria, $zrodlo, $zrodloId]);
    widocznosc_zmieniona();
    return $q->rowCount() > 0;
}

function wiedza_odbierz(string $login, int $planetaId): void
{
    if (!widocznosc_kategorie_dostepne()) return;
    widocznosc_zmieniona();
    polaczenie_bazy()->prepare('DELETE w FROM planety_wiedza w LEFT JOIN planety_cykle c ON c.planeta_id = w.planeta_id
        WHERE w.konto_login = ? AND (w.planeta_id = ? OR c.macierz_planeta_id = ?)')
        ->execute([mb_strtolower(trim($login)), $planetaId, $planetaId]);
}

function wiedza_odbierz_kategorie(string $login, string $kategoria): void
{
    if (!tabela_sql_dostepna('planety_wiedza_kategorie')) return;
    widocznosc_zmieniona();
    polaczenie_bazy()->prepare('DELETE FROM planety_wiedza_kategorie WHERE konto_login=? AND kategoria=?')
        ->execute([mb_strtolower(trim($login)), $kategoria]);
}

// ----- kartridże -----

// Wgrywa egzemplarz kartridża konta: nadaje wiedzę o planetach i kategoriach z definicji.
// Zwraca listę nazw planet, które konto poznało dzięki temu kartridżowi.
function kartridz_wgraj(int $egzemplarzId, array $u): array
{
    if (!tabela_sql_dostepna('kartridze_egzemplarze')) blad('Datapad nie obsługuje kartridży.');
    $db = polaczenie_bazy();
    $login = widocznosc_login($u);
    $q = $db->prepare('SELECT e.id,e.kartridz_id,e.wgrano FROM kartridze_egzemplarze e WHERE e.id=? AND e.konto_login=?');
    $q->execute([$egzemplarzId, $login]);
    $e = $q->fetch(PDO::FETCH_ASSOC);
    if (!$e) blad('Nie masz takiego kartridża.', 404);
    if ($e['wgrano'] !== null) blad('Ten kartridż jest już wgrany.');
    $kid = (int) $e['kartridz_id'];
    $nowe = [];
    $db->beginTransaction();
    try {
        $q = $db->prepare('SELECT p.id,p.nazwa FROM kartridze_planety k JOIN mapa_planety p ON p.id=k.planeta_id WHERE k.kartridz_id=? ORDER BY p.nazwa');
        $q->execute([$kid]);
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $p) {
            if (wiedza_nadaj($login, (int) $p['id'], 'kartridz', $kid)) $nowe[] = (string) $p['nazwa'];
        }
        $q = $db->prepare('SELECT kategoria FROM kartridze_kategorie WHERE kartridz_id=?');
        $q->execute([$kid]);
        foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $kat) wiedza_nadaj_kategorie($login, (string) $kat, 'kartridz', $kid);
        $db->prepare('UPDATE kartridze_egzemplarze SET wgrano=NOW() WHERE id=?')->execute([$egzemplarzId]);
        $db->commit();
    } catch (Throwable $ex) {
        $db->rollBack();
        throw $ex;
    }
    return $nowe;
}

// Kartridże konta. Gracz widzi nazwę i opis; listę planet dopiero po wgraniu (z tych, które widzi).
function kartridze_konta(array $u): array
{
    if (!tabela_sql_dostepna('kartridze_egzemplarze')) return [];
    $q = polaczenie_bazy()->prepare('SELECT e.id,e.otrzymano,e.wgrano,k.id AS kartridz_id,k.nazwa,k.opis FROM kartridze_egzemplarze e
        JOIN kartridze k ON k.id=e.kartridz_id WHERE e.konto_login=? ORDER BY e.otrzymano DESC, e.id DESC');
    $q->execute([widocznosc_login($u)]);
    $wynik = [];
    $planety = polaczenie_bazy()->prepare('SELECT p.id,p.nazwa FROM kartridze_planety k JOIN mapa_planety p ON p.id=k.planeta_id WHERE k.kartridz_id=? ORDER BY p.nazwa');
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $e) {
        $lista = [];
        if ($e['wgrano'] !== null) {
            $planety->execute([(int) $e['kartridz_id']]);
            foreach ($planety->fetchAll(PDO::FETCH_ASSOC) as $p) {
                if (planeta_widoczna_dla((int) $p['id'], $u)) $lista[] = (string) $p['nazwa'];
            }
        }
        $wynik[] = ['id' => (int) $e['id'], 'nazwa' => (string) $e['nazwa'], 'opis' => (string) $e['opis'],
            'otrzymano' => (string) $e['otrzymano'], 'wgrano' => $e['wgrano'], 'planety' => $lista];
    }
    return $wynik;
}

function widocznosc_planeta_id(string $nazwa): int
{
    $q = polaczenie_bazy()->prepare('SELECT id FROM mapa_planety WHERE nazwa=?');
    $q->execute([trim($nazwa)]);
    $id = $q->fetchColumn();
    if ($id === false) blad('Nie ma planety „' . trim($nazwa) . '” na mapie.');
    return (int) $id;
}

function widocznosc_kategoria_istnieje(string $kod): bool
{
    $q = polaczenie_bazy()->prepare('SELECT 1 FROM planety_kategorie WHERE kod=?');
    $q->execute([$kod]);
    return (bool) $q->fetchColumn();
}

// Akcje API: kartridże gracza oraz panel widoczności MG.
function obsluz_widocznosc(string $akcja, bool $post): void
{
    // Każdy zapis panelu widoczności i kartridży może zmienić, kto widzi planetę: pamięć ukrytych planet od nowa.
    if ($post && in_array($akcja, ['kartridz_wgraj', 'widocznosc_kategoria_zapisz', 'widocznosc_planeta_kategoria', 'widocznosc_wiedza', 'kartridz_zapisz', 'kartridz_daj', 'kartridz_zabierz'], true)) widocznosc_zmieniona();
    switch ($akcja) {
        // Gracz: moje kartridże.
        case 'kartridze':
            $u = wymagaj_logowania();
            odpowiedz(['kartridze' => kartridze_konta($u)]);

        // Gracz: wgranie kartridża do datapadu.
        case 'kartridz_wgraj':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $we = wejscie();
            $nowe = kartridz_wgraj((int) ($we['id'] ?? 0), $u);
            odpowiedz(['ok' => true, 'nowe_planety' => $nowe, 'kartridze' => kartridze_konta($u)]);

        // MG: przegląd kategorii, kartridży i wiedzy.
        case 'widocznosc_mg':
            wymagaj_mg();
            if (!widocznosc_kategorie_dostepne()) blad('Wgraj migrację 098 (kategorie widoczności).');
            $db = polaczenie_bazy();
            $kategorie = $db->query('SELECT k.kod,k.nazwa,k.opis,k.tryb,k.znacznik,k.kolejnosc,
                (SELECT COUNT(*) FROM mapa_planety p WHERE p.kategoria=k.kod) AS planet
                FROM planety_kategorie k ORDER BY k.kolejnosc,k.kod')->fetchAll(PDO::FETCH_ASSOC);
            $planety = $db->query("SELECT id,nazwa,kategoria FROM mapa_planety WHERE kategoria<>'jawna' ORDER BY nazwa")->fetchAll(PDO::FETCH_ASSOC);
            $wiedza = $db->query('SELECT w.konto_login,w.zrodlo,w.zrodlo_id,w.nadano,p.nazwa AS planeta FROM planety_wiedza w
                JOIN mapa_planety p ON p.id=w.planeta_id ORDER BY w.konto_login,p.nazwa')->fetchAll(PDO::FETCH_ASSOC);
            $wiedzaKat = $db->query('SELECT konto_login,kategoria,zrodlo,nadano FROM planety_wiedza_kategorie ORDER BY konto_login,kategoria')->fetchAll(PDO::FETCH_ASSOC);
            $kartridze = $db->query('SELECT k.id,k.kod,k.nazwa,k.opis,
                (SELECT GROUP_CONCAT(p.nazwa ORDER BY p.nazwa SEPARATOR \'\n\') FROM kartridze_planety kp JOIN mapa_planety p ON p.id=kp.planeta_id WHERE kp.kartridz_id=k.id) AS planety,
                (SELECT GROUP_CONCAT(kk.kategoria ORDER BY kk.kategoria SEPARATOR \',\') FROM kartridze_kategorie kk WHERE kk.kartridz_id=k.id) AS kategorie
                FROM kartridze k ORDER BY k.nazwa')->fetchAll(PDO::FETCH_ASSOC);
            $egz = $db->query('SELECT e.id,e.kartridz_id,e.konto_login,e.otrzymano,e.wgrano FROM kartridze_egzemplarze e ORDER BY e.otrzymano DESC LIMIT 500')->fetchAll(PDO::FETCH_ASSOC);
            odpowiedz(['kategorie' => $kategorie, 'planety' => $planety, 'wiedza' => $wiedza, 'wiedza_kategorie' => $wiedzaKat,
                'kartridze' => array_map(static fn($k) => $k + ['lista' => $k['planety'] === null ? [] : explode("\n", (string) $k['planety'])], $kartridze),
                'egzemplarze' => $egz]);

        // MG: dodanie / zmiana kategorii w słowniku.
        case 'widocznosc_kategoria_zapisz':
            if (!$post) blad('Zła metoda.', 405);
            wymagaj_mg();
            $we = wejscie();
            $kod = trim((string) ($we['kod'] ?? ''));
            if (!preg_match('/^[a-z0-9_]{2,40}$/', $kod)) blad('Kod kategorii: 2–40 znaków a–z, 0–9, _.');
            $tryb = (string) ($we['tryb'] ?? 'wiedza');
            if (!in_array($tryb, ['wszyscy', 'zalogowani', 'wiedza', 'mg', 'nikt'], true)) blad('Nieznany tryb.');
            if ($kod === PLANETA_NIEODKRYTA && $tryb !== 'mg') blad('Kategoria „nieodkryta” musi być widoczna tylko dla MG.');
            if ($kod === 'jawna' && $tryb !== 'wszyscy') blad('Kategoria „jawna” musi być widoczna dla wszystkich.');
            polaczenie_bazy()->prepare('INSERT INTO planety_kategorie (kod,nazwa,opis,tryb,znacznik,kolejnosc) VALUES (?,?,?,?,?,?)
                ON DUPLICATE KEY UPDATE nazwa=VALUES(nazwa),opis=VALUES(opis),tryb=VALUES(tryb),znacznik=VALUES(znacznik),kolejnosc=VALUES(kolejnosc)')
                ->execute([$kod, mb_substr(trim((string) ($we['nazwa'] ?? $kod)), 0, 120) ?: $kod, mb_substr(trim((string) ($we['opis'] ?? '')), 0, 500),
                    $tryb, mb_substr(trim((string) ($we['znacznik'] ?? '')), 0, 60), (int) ($we['kolejnosc'] ?? 50)]);
            odpowiedz(['ok' => true]);

        // MG: przypisanie planety do kategorii (po nazwie).
        case 'widocznosc_planeta_kategoria':
            if (!$post) blad('Zła metoda.', 405);
            wymagaj_mg();
            $we = wejscie();
            $kod = trim((string) ($we['kategoria'] ?? ''));
            if (!widocznosc_kategoria_istnieje($kod)) blad('Nie ma takiej kategorii.');
            $id = widocznosc_planeta_id((string) ($we['planeta'] ?? ''));
            // Tę kategorię nadaje i zmienia sama gra: razem z nią zmienia się nazwa planety.
            if ($kod === PLANETA_NIEODKRYTA || uklad_nieodkryty($id)) blad('Kategorię „nieodkryta” nadaje gra, a zmienia ją dopiero odkrycie układu.');
            polaczenie_bazy()->prepare('UPDATE mapa_planety SET kategoria=? WHERE id=?')->execute([$kod, $id]);
            odpowiedz(['ok' => true]);

        // MG: nadanie / odebranie wiedzy (o planecie albo całej kategorii).
        case 'widocznosc_wiedza':
            if (!$post) blad('Zła metoda.', 405);
            wymagaj_mg();
            $we = wejscie();
            $login = trim((string) ($we['login'] ?? ''));
            if ($login === '') blad('Podaj login konta.');
            $odbierz = !empty($we['odbierz']);
            if (trim((string) ($we['kategoria'] ?? '')) !== '') {
                $kod = trim((string) $we['kategoria']);
                if (!widocznosc_kategoria_istnieje($kod)) blad('Nie ma takiej kategorii.');
                $odbierz ? wiedza_odbierz_kategorie($login, $kod) : wiedza_nadaj_kategorie($login, $kod, 'mg');
            } else {
                $id = widocznosc_planeta_id((string) ($we['planeta'] ?? ''));
                $odbierz ? wiedza_odbierz($login, $id) : wiedza_nadaj($login, $id, 'mg');
            }
            odpowiedz(['ok' => true]);

        // MG: utworzenie / zmiana kartridża. planety: lista nazw; kategorie: lista kodów.
        case 'kartridz_zapisz':
            if (!$post) blad('Zła metoda.', 405);
            wymagaj_mg();
            $we = wejscie();
            $kod = trim((string) ($we['kod'] ?? ''));
            if (!preg_match('/^[A-Za-z0-9_-]{2,40}$/', $kod)) blad('Kod kartridża: 2–40 znaków A–Z, 0–9, _ lub -.');
            $nazwa = mb_substr(trim((string) ($we['nazwa'] ?? '')), 0, 160);
            if ($nazwa === '') blad('Podaj nazwę kartridża.');
            $ids = [];
            foreach ((array) ($we['planety'] ?? []) as $n) if (trim((string) $n) !== '') $ids[] = widocznosc_planeta_id((string) $n);
            $kody = [];
            foreach ((array) ($we['kategorie'] ?? []) as $k) {
                $k = trim((string) $k);
                if ($k === '') continue;
                if (!widocznosc_kategoria_istnieje($k)) blad('Nie ma kategorii „' . $k . '”.');
                $kody[] = $k;
            }
            if (!$ids && !$kody) blad('Kartridż musi zawierać choć jedną planetę albo kategorię.');
            $db = polaczenie_bazy();
            $db->beginTransaction();
            try {
                $db->prepare('INSERT INTO kartridze (kod,nazwa,opis) VALUES (?,?,?) ON DUPLICATE KEY UPDATE nazwa=VALUES(nazwa),opis=VALUES(opis)')
                    ->execute([$kod, $nazwa, mb_substr(trim((string) ($we['opis'] ?? '')), 0, 1000)]);
                $q = $db->prepare('SELECT id FROM kartridze WHERE kod=?');
                $q->execute([$kod]);
                $kid = (int) $q->fetchColumn();
                $db->prepare('DELETE FROM kartridze_planety WHERE kartridz_id=?')->execute([$kid]);
                $db->prepare('DELETE FROM kartridze_kategorie WHERE kartridz_id=?')->execute([$kid]);
                $wp = $db->prepare('INSERT IGNORE INTO kartridze_planety (kartridz_id,planeta_id) VALUES (?,?)');
                foreach (array_unique($ids) as $id) $wp->execute([$kid, $id]);
                $wk = $db->prepare('INSERT IGNORE INTO kartridze_kategorie (kartridz_id,kategoria) VALUES (?,?)');
                foreach (array_unique($kody) as $k) $wk->execute([$kid, $k]);
                $db->commit();
            } catch (Throwable $ex) {
                $db->rollBack();
                throw $ex;
            }
            odpowiedz(['ok' => true, 'id' => $kid]);

        // MG: wydanie egzemplarza kartridża kontu.
        case 'kartridz_daj':
            if (!$post) blad('Zła metoda.', 405);
            wymagaj_mg();
            $we = wejscie();
            $login = mb_strtolower(trim((string) ($we['login'] ?? '')));
            if ($login === '') blad('Podaj login konta.');
            $q = polaczenie_bazy()->prepare('SELECT id FROM kartridze WHERE kod=? OR id=?');
            $q->execute([trim((string) ($we['kartridz'] ?? '')), (int) ($we['kartridz'] ?? 0)]);
            $kid = $q->fetchColumn();
            if ($kid === false) blad('Nie ma takiego kartridża.');
            polaczenie_bazy()->prepare('INSERT INTO kartridze_egzemplarze (kartridz_id,konto_login) VALUES (?,?)')->execute([(int) $kid, $login]);
            odpowiedz(['ok' => true, 'id' => (int) polaczenie_bazy()->lastInsertId()]);

        // MG: usunięcie egzemplarza (wiedza już nadana zostaje).
        case 'kartridz_zabierz':
            if (!$post) blad('Zła metoda.', 405);
            wymagaj_mg();
            $we = wejscie();
            polaczenie_bazy()->prepare('DELETE FROM kartridze_egzemplarze WHERE id=?')->execute([(int) ($we['id'] ?? 0)]);
            odpowiedz(['ok' => true]);
    }
}
