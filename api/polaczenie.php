<?php
declare(strict_types=1);

// POŁĄCZENIA I ZEGAR ŚWIATA.
//
// Gra właściwa i instancje (np. „Od Proklamacji”, baza hololink_i1) działają na tym samym kodzie i tych
// samych mechanikach. Różnią się tylko bazą świata i zegarem (aktualny czas i tempo, tabela instancja_zegar).
//   polaczenie_bazy() — baza świata wybranego przez gracza (ciasteczko dp_instancja; brak = gra właściwa),
//   polaczenie_kont() — zawsze baza główna: konta są wspólne dla wszystkich światów.
// Instancje opisuje konfiguracja-bazy.php, klucz 'instancje' (zob. konfiguracja-bazy.example.php).
//
// Zegar instancji jest zamrażany na czas jednego żądania: PHP (czas_teraz) i MySQL (SET timestamp)
// widzą tę samą chwilę świata, także przy tempie x60.

const INSTANCJA_CIASTKO = 'dp_instancja';
const DOKUMENTY_WSPOLNE = ['uzytkownicy']; // dokumenty (api/dane_sql.php) czytane zawsze z bazy głównej

function konfiguracja_bazy(): array
{
    static $k = null;
    if ($k !== null) return $k;
    $k = [];
    if (is_file(__DIR__ . '/konfiguracja-bazy.php')) {
        $v = require __DIR__ . '/konfiguracja-bazy.php';
        if (is_array($v)) $k = $v;
    }
    $dsn = getenv('HOLOLINK_DB_DSN') ?: '';
    if ($dsn !== '') {
        $k['dsn'] = $dsn;
        $k['uzytkownik'] = getenv('HOLOLINK_DB_USER') ?: '';
        $k['haslo'] = getenv('HOLOLINK_DB_PASSWORD') ?: '';
    }
    return $k;
}

// Instancje z konfiguracji: [kod => ['nazwa', 'dsn', 'uzytkownik', 'haslo']].
function instancje_konfiguracja(): array
{
    $w = [];
    foreach ((array) (konfiguracja_bazy()['instancje'] ?? []) as $kod => $i) {
        if (is_array($i) && preg_match('/^[a-z0-9_]{1,20}$/', (string) $kod) && !empty($i['dsn'])) $w[(string) $kod] = $i;
    }
    return $w;
}

// Kod instancji bieżącego żądania albo null (gra właściwa).
function instancja_kod(): ?string
{
    static $kod = false;
    if ($kod !== false) return $kod;
    $c = (string) ($_COOKIE[INSTANCJA_CIASTKO] ?? '');
    $kod = ($c !== '' && isset(instancje_konfiguracja()[$c])) ? $c : null;
    return $kod;
}

function baza_otworz(string $dsn, string $uzytkownik, string $haslo): PDO
{
    if ($dsn === '') throw new RuntimeException('Brak konfiguracji bazy danych.');
    $pdo = new PDO($dsn, $uzytkownik, $haslo, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    // Sortowanie jak w tabelach (MySQL 8 domyślnie daje utf8mb4_0900_ai_ci i porównania kończą się #1267).
    $pdo->exec('SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci');
    return $pdo;
}

// Baza główna: konta, a w grze właściwej także cały świat.
function polaczenie_kont(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) return $pdo;
    $k = konfiguracja_bazy();
    $pdo = baza_otworz((string) ($k['dsn'] ?? ''), (string) ($k['uzytkownik'] ?? ''), (string) ($k['haslo'] ?? ''));
    return $pdo;
}

// Nowe połączenie z bazą podanego świata (null = gra właściwa), bez zegara — np. podgląd banku innego świata dla MG.
function polaczenie_swiata(?string $kod): PDO
{
    if ($kod === null) return polaczenie_kont();
    $k = konfiguracja_bazy();
    $i = instancje_konfiguracja()[$kod];
    return baza_otworz((string) $i['dsn'], (string) ($i['uzytkownik'] ?? $k['uzytkownik'] ?? ''), (string) ($i['haslo'] ?? $k['haslo'] ?? ''));
}

function polaczenie_bazy(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) return $pdo;
    $kod = instancja_kod();
    if ($kod === null) return $pdo = polaczenie_kont();

    $pdo = polaczenie_swiata($kod);
    $z = zegar_wczytaj($pdo);
    if ($z) {
        $GLOBALS['zegar_swiata'] = $z;
        $pdo->exec('SET timestamp = ' . (int) $z['teraz']);
    }
    return $pdo;
}

// Stan zegaru instancji (przed SET timestamp, więc liczony z czasu realnego PHP). null = brak wiersza.
function zegar_wczytaj(PDO $pdo): ?array
{
    try {
        // SELECT * — zarzadca_login (gracz od tempa, migracja 109) może jeszcze nie istnieć.
        $r = $pdo->query('SELECT * FROM instancja_zegar WHERE id = 1')->fetch();
    } catch (Throwable $e) {
        return null; // baza bez migracji 100 — świat płynie z czasem realnym
    }
    if (!$r) return null;
    $z = ['realny' => (int) strtotime($r['realny_utc'] . ' UTC'), 'wirtualny' => (int) strtotime($r['wirtualny_utc'] . ' UTC'),
        'tempo' => (float) $r['tempo'], 'wstrzymany' => (bool) $r['wstrzymany'], 'dogania' => (bool) $r['dogania'],
        'zarzadca' => array_key_exists('zarzadca_login', $r) ? ($r['zarzadca_login'] === null ? null : (string) $r['zarzadca_login']) : null,
        'zarzadca_kolumna' => array_key_exists('zarzadca_login', $r)];
    $z['teraz'] = zegar_licz($z, time());
    return $z;
}

// Koniec kalendarza świata: 31|12|27. SET timestamp przyjmuje w starszych bazach czas najwyżej do stycznia 2038 (INT ze znakiem).
// Przy x86400 bez doganiania świat dochodzi tam w kilka godzin. Zegar wtedy staje, zamiast wywracać każde żądanie.
const ZEGAR_KONIEC_S = 2145830400;

function zegar_licz(array $z, int $realny): int
{
    if ($z['wstrzymany']) return $z['wirtualny'];
    $t = $z['wirtualny'] + (int) floor(($realny - $z['realny']) * $z['tempo']);
    return min($z['dogania'] ? min($t, $realny) : $t, ZEGAR_KONIEC_S);
}

// Zegar świata bieżącego żądania: null w grze właściwej (albo w instancji bez wiersza zegara).
function zegar_swiata(): ?array
{
    if (instancja_kod() === null) return null;
    polaczenie_bazy();
    return $GLOBALS['zegar_swiata'] ?? null;
}

// „Teraz” świata w sekundach UTC. Gra właściwa: czas realny.
function zegar_teraz(): int
{
    $z = zegar_swiata();
    return $z ? (int) $z['teraz'] : time();
}

// Tempo, które widzi przeglądarka: po dogonieniu czasu realnego instancja płynie x1.
function zegar_tempo(?array $z): float
{
    if (!$z) return 1.0;
    if ($z['wstrzymany'] || $z['teraz'] >= ZEGAR_KONIEC_S) return 0.0;
    return ($z['dogania'] && $z['teraz'] >= time()) ? 1.0 : $z['tempo'];
}
