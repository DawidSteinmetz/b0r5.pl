<?php
// Jedno wspólne API dla całego datapada i panelu MG.
// Wywołanie: api/?a=<akcja>   (GET do odczytu, POST z JSON-em do zmian)
// Trwałe dane aplikacji przechowuje SQL (dane gry: api/dane_sql.php). W api/dane/ leżą tylko dziennik błędów,
// limity zapytań i podręczna pamięć odpowiedzi.

declare(strict_types=1);

const DANE = __DIR__ . '/dane';
const FRAKCJE = ['Rebelia', 'Imperium', 'Syndykat'];
const STRAZNIK = "<?php http_response_code(404); exit; ?>\n";
const DZIENNIK_BLEDOW = __DIR__ . '/dane/bledy.log';
require_once __DIR__ . '/jednostki_towarow.php';

// POMIAR (Server-Timing): ile trwa każdy etap zapytania i ile razy czytano dokumenty — widać w narzędziach
// przeglądarki i w narzedzia/obciazenie/pomiar.sh. pomiar('etap') zapisuje czas od poprzedniego znacznika.
function pomiar(string $etap): void
{
    $teraz = microtime(true);
    $GLOBALS['pomiar_etapy'][$etap] = ($GLOBALS['pomiar_etapy'][$etap] ?? 0) + ($teraz - ($GLOBALS['pomiar_ostatni'] ?? (float) $_SERVER['REQUEST_TIME_FLOAT']));
    $GLOBALS['pomiar_ostatni'] = $teraz;
}
function pomiar_licz(string $co): void
{
    $GLOBALS['pomiar_liczniki'][$co] = ($GLOBALS['pomiar_liczniki'][$co] ?? 0) + 1;
}
function pomiar_naglowek(): string
{
    $czesci = [];
    foreach ($GLOBALS['pomiar_etapy'] ?? [] as $etap => $s) $czesci[] = $etap . ';dur=' . round($s * 1000, 1);
    $czesci[] = 'razem;dur=' . round((microtime(true) - (float) $_SERVER['REQUEST_TIME_FLOAT']) * 1000, 1);
    $l = $GLOBALS['pomiar_liczniki'] ?? [];
    // OPcache: „wl+” = włączony i ten plik jest w pamięci, „wl-” = włączony, ale pliku brak, „wyl” = wyłączony,
    // „brak” = rozszerzenie niezaładowane. Bez niego każde zapytanie kompiluje ~1,8 MB kodu API od nowa.
    $oc = !extension_loaded('Zend OPcache') ? 'brak' : (!ini_get('opcache.enable') ? 'wyl'
        : ((function_exists('opcache_is_script_cached') && @opcache_is_script_cached(__FILE__)) ? 'wl+' : 'wl-'));
    // Diagnostyka 7|12|16 (PHP jako moduł Apache, OPcache „wl-”): czy pamięć OPcache jest pełna, czy status jest
    // zablokowany przez hosting (restrict_api) i jak sprawdza zmiany plików. Do skrócenia po diagnozie.
    $st = function_exists('opcache_get_status') ? @opcache_get_status(false) : null;
    if (is_array($st)) {
        $s = $st['opcache_statistics'] ?? [];
        $oc .= ' skrypty=' . ($s['num_cached_scripts'] ?? '?') . ' pelna=' . (empty($st['cache_full']) ? 0 : 1)
            . ' wolneMB=' . round(($st['memory_usage']['free_memory'] ?? 0) / 1048576) . ' traf%=' . round((float) ($s['opcache_hit_rate'] ?? -1));
    } else $oc .= ' status=zablokowany';
    foreach (['validate_timestamps' => 'ts', 'revalidate_freq' => 'freq', 'memory_consumption' => 'pamMB', 'max_accelerated_files' => 'plikow', 'file_cache_only' => 'tylko_plik'] as $k => $n) {
        $oc .= ' ' . $n . '=' . preg_replace('/[^0-9a-z]/i', '', (string) ini_get('opcache.' . $k));
    }
    $czesci[] = 'opcache;desc="' . $oc . ' ' . PHP_SAPI . '"';
    if ($l) $czesci[] = 'liczniki;desc="' . implode(' ', array_map(fn($k, $v) => preg_replace('/[^a-z0-9_]/i', '_', (string) $k) . '=' . $v, array_keys($l), $l)) . '"';
    return implode(', ', $czesci);
}

// DZIENNIK BŁĘDÓW: ostrzeżenia i błędy PHP nie trafiają do odpowiedzi (psułyby JSON i tablet widziałby
// „Węzeł holonetu nie odpowiada”), tylko do api/dane/bledy.log (katalog zablokowany dla przeglądarki).
// MG widzi ostatnie wpisy w zakładce Czas. Gracz dostaje komunikat w języku świata.
function dziennik_bledow(string $tekst): void
{
    $akcja = (string) ($_GET['a'] ?? '');
    $wpis = date('Y-m-d H:i:s') . " [{$akcja}] " . preg_replace('/\s+/', ' ', $tekst) . "\n";
    if (@filesize(DZIENNIK_BLEDOW) > 300000) {
        $stare = (string) @file_get_contents(DZIENNIK_BLEDOW);
        @file_put_contents(DZIENNIK_BLEDOW, substr($stare, -100000), LOCK_EX);
    }
    if (@file_put_contents(DZIENNIK_BLEDOW, $wpis, FILE_APPEND | LOCK_EX) === false) error_log('HOLOLINK ' . $wpis);
}
ini_set('display_errors', '0');
ob_start();
set_error_handler(function (int $nr, string $tresc, string $plik, int $linia): bool {
    if (!(error_reporting() & $nr)) return false;
    dziennik_bledow("ostrzeżenie: {$tresc} w " . basename($plik) . ":{$linia}");
    return true;
});
set_exception_handler(function (Throwable $e): void {
    dziennik_bledow(get_class($e) . ': ' . $e->getMessage() . ' w ' . basename($e->getFile()) . ':' . $e->getLine());
    while (ob_get_level()) ob_end_clean();
    if (!headers_sent()) { http_response_code(500); header('Content-Type: application/json; charset=utf-8'); }
    echo json_encode(['blad' => 'Węzeł holonetu nie odpowiada. Spróbuj ponownie.'], JSON_UNESCAPED_UNICODE);
});
register_shutdown_function(function (): void {
    $e = error_get_last();
    if (!$e || !in_array($e['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR], true)) return;
    dziennik_bledow("błąd krytyczny: {$e['message']} w " . basename($e['file']) . ":{$e['line']}");
    while (ob_get_level()) ob_end_clean();
    if (!headers_sent()) { http_response_code(500); header('Content-Type: application/json; charset=utf-8'); }
    echo json_encode(['blad' => 'Węzeł holonetu nie odpowiada. Spróbuj ponownie.'], JSON_UNESCAPED_UNICODE);
});
require_once __DIR__ . '/polaczenie.php';
require_once __DIR__ . '/dane_sql.php';

date_default_timezone_set('Europe/Warsaw');
require __DIR__ . '/widocznosc.php'; pomiar('m_widocznosc');
require __DIR__ . '/bank.php'; pomiar('m_bank');
require __DIR__ . '/firmy.php'; pomiar('m_firmy');
require __DIR__ . '/handel.php'; pomiar('m_handel');
require __DIR__ . '/komorka.php'; pomiar('m_komorka');
require __DIR__ . '/agencja.php'; pomiar('m_agencja');
require __DIR__ . '/kanaly.php'; pomiar('m_kanaly');
require __DIR__ . '/sceny.php'; pomiar('m_sceny');
require __DIR__ . '/karty.php'; pomiar('m_karty');
require __DIR__ . '/ruch.php'; pomiar('m_ruch');
require __DIR__ . '/floty.php'; pomiar('m_floty');
require __DIR__ . '/patrol.php'; pomiar('m_patrol');
require __DIR__ . '/klucze.php'; pomiar('m_klucze');
require __DIR__ . '/poklad.php'; pomiar('m_poklad');
require __DIR__ . '/wydarzenia.php'; pomiar('m_wydarzenia');
require __DIR__ . '/gielda.php'; pomiar('m_gielda');
require __DIR__ . '/archiwum_cen.php'; pomiar('m_archiwum_cen');
require __DIR__ . '/czas.php'; pomiar('m_czas');
require __DIR__ . '/radar.php'; pomiar('m_radar');
require __DIR__ . '/doki.php'; pomiar('m_doki');
require __DIR__ . '/atmosfera.php'; pomiar('m_atmosfera');
require __DIR__ . '/gospodarka.php'; pomiar('m_gospodarka');
require __DIR__ . '/astro.php'; pomiar('m_astro');
require __DIR__ . '/gwiazdy.php'; pomiar('m_gwiazdy');
require __DIR__ . '/bitwa.php'; pomiar('m_bitwa');
require __DIR__ . '/ai.php'; pomiar('m_ai');
require __DIR__ . '/sledztwa.php'; pomiar('m_sledztwa');
require __DIR__ . '/publiczne.php'; pomiar('m_publiczne');
require __DIR__ . '/limity.php'; pomiar('m_limity');
require __DIR__ . '/instancje.php'; pomiar('m_instancje');
require __DIR__ . '/planety.php'; pomiar('m_planety');
require __DIR__ . '/nasluch.php'; pomiar('m_nasluch');
require __DIR__ . '/zaplecze.php'; pomiar('m_zaplecze');
require __DIR__ . '/desant.php'; pomiar('m_desant');
require __DIR__ . '/lot_nad.php'; pomiar('m_lot_nad');
require __DIR__ . '/ladowanie.php'; pomiar('m_ladowanie');
require __DIR__ . '/kokpit.php'; pomiar('m_kokpit');
require __DIR__ . '/kreator.php'; pomiar('m_kreator');
require __DIR__ . '/wyprawy.php'; pomiar('m_wyprawy');
require __DIR__ . '/scenariusz.php'; pomiar('m_scenariusz');
require __DIR__ . '/ekwipunek.php'; pomiar('m_ekwipunek');
require __DIR__ . '/ciala_wyglad.php'; pomiar('m_ciala_wyglad');
pomiar('moduly');

// api/cron.php wczytuje ten plik tylko po moduły i funkcje: bez sesji, nagłówków i obsługi akcji (zob. niżej).
if (!defined('HOLOLINK_TRYB_CRON')) {
    session_set_cookie_params(['httponly' => true, 'samesite' => 'Strict', 'secure' => !empty($_SERVER['HTTPS'])]);
    session_name('dp_sesja');
    session_start();
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    pomiar('sesja');
}

// ---------- narzędzia ----------

function odpowiedz($dane, int $kod = 200): never
{
    pomiar('akcja');
    // Dane z odpowiedz_publiczna() są już przefiltrowane dla gościa — gościowi nie filtrujemy ich drugi raz.
    $juzDlaGoscia = !empty($GLOBALS['przefiltrowane_dla_goscia']) && ja() === null;
    if (!$juzDlaGoscia && function_exists('odpowiedz_bez_ukrytych_planet')) {
        $dane = odpowiedz_bez_ukrytych_planet($dane, ja());
    }
    if (function_exists('eote_odpowiedz_ksztaltuj')) $dane = eote_odpowiedz_ksztaltuj($dane);
    pomiar('filtr');
    while (ob_get_level()) ob_end_clean(); // przypadkowe wyjście (ostrzeżenia) nie psuje JSON
    // Zegar świata dla przeglądarki (js/rdzen/narzedzia.js: ustawZegar): instancja;teraz_s;tempo (0 = pauza).
    try { $z = zegar_swiata(); } catch (Throwable $e) { $z = null; } // np. baza niedostępna — odpowiedź bez zegara
    // Świat, z którego jest ta odpowiedź: kod („gra” = gra właściwa) i nazwa (js/rdzen/api.js, ustawSwiat).
    if (!headers_sent()) header('X-Swiat: ' . (instancja_kod() ?? 'gra') . ';' . rawurlencode(instancja_opis(instancja_kod())['nazwa']));
    if (!headers_sent() && $z) header('X-Zegar: ' . instancja_kod() . ';' . $z['teraz'] . ';' . zegar_tempo($z));
    pomiar('zegar');
    $json = json_encode($dane, JSON_UNESCAPED_UNICODE);
    if ($json === false) {   // np. NAN/INF albo zły UTF-8: bez tego przeglądarka dostaje pustą odpowiedź, a dziennik nic
        dziennik_bledow('json_encode: ' . json_last_error_msg());
        $json = json_encode($dane, JSON_UNESCAPED_UNICODE | JSON_PARTIAL_OUTPUT_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE);
    }
    pomiar('json');
    if (!headers_sent()) header('Server-Timing: ' . pomiar_naglowek());
    http_response_code($kod);
    echo $json;
    exit;
}

// Wspólna pamięć ciężkich odpowiedzi publicznych (dla każdego gościa takich samych, np. mapa i panel publiczny).
// Test obciążenia 6|12|16: publiczny_panel liczył się 7–8 s, a dwa naraz już kolejkowały się po 10–14 s, więc kilku
// gości z otwartą mapą zajmowało wszystkie procesy PHP hostingu. Teraz wynik (już po filtrze ukrytych planet dla
// gościa) leży w api/dane/pamiec/ przez $ttl sekund prawdziwego czasu. Liczy go jedno żądanie naraz: pozostałe
// dostają w tym czasie poprzednią wersję, a gdy jej jeszcze nie ma — czekają na zamek zamiast liczyć to samo.
// Po wygaśnięciu pierwszy pytający też dostaje poprzednią wersję, a nową liczy po wysłaniu odpowiedzi (PHP-FPM).
// Zalogowany dostaje te same dane, ale odpowiedz() filtruje je jeszcze według jego widoczności.
function odpowiedz_publiczna(string $klucz, int $ttl, callable $licz, array $doklej = []): never
{
    $kat = DANE . '/pamiec';
    if (!is_dir($kat)) @mkdir($kat, 0775, true);
    $plik = $kat . '/' . preg_replace('/[^a-z0-9_]/', '_', strtolower((instancja_kod() ?? 'gra') . '_' . $klucz)) . '.php';
    $czytaj = function () use ($plik, $ttl): ?array {
        $t = @file_get_contents($plik);
        if ($t === false || !str_starts_with($t, STRAZNIK)) return null;
        $v = json_decode(substr($t, strlen(STRAZNIK)), true);
        if (!is_array($v) || !isset($v['t']) || !is_array($v['d'] ?? null)) return null;
        $v['swieze'] = time() - (int) $v['t'] < $ttl;
        return $v;
    };
    $policz = fn(): array => function_exists('odpowiedz_bez_ukrytych_planet') ? (array) odpowiedz_bez_ukrytych_planet($licz(), null) : $licz();
    $zapisz = function (array $dane) use ($plik): void {
        $json = json_encode(['t' => time(), 'd' => $dane], JSON_UNESCAPED_UNICODE);
        $tmp = $plik . '.' . getmypid() . '.tmp';
        if ($json !== false && @file_put_contents($tmp, STRAZNIK . $json) !== false) @rename($tmp, $plik);
        else @unlink($tmp);
    };
    $GLOBALS['przefiltrowane_dla_goscia'] = true;
    $wpis = $czytaj();
    if ($wpis && $wpis['swieze']) { pomiar_licz('pamiec_trafiona'); odpowiedz($wpis['d'] + $doklej); }
    $zamek = @fopen($plik . '.zamek', 'c');
    if (!$zamek) odpowiedz($policz() + $doklej); // bez zapisu w api/dane — liczymy jak dawniej, bez pamięci
    if (!flock($zamek, LOCK_EX | LOCK_NB)) {
        // Ktoś właśnie liczy nową wersję: wystarczy poprzednia. Bez niej (pierwsze liczenie) czekamy na jego wynik.
        if ($wpis) { fclose($zamek); pomiar_licz('pamiec_stara'); odpowiedz($wpis['d'] + $doklej); }
        flock($zamek, LOCK_EX);
    }
    $swiezy = $czytaj(); // mógł go właśnie zapisać ten, na kogo czekaliśmy
    if ($swiezy && $swiezy['swieze']) { flock($zamek, LOCK_UN); fclose($zamek); odpowiedz($swiezy['d'] + $doklej); }
    if ($wpis && function_exists('fastcgi_finish_request')) {
        // Wygasła, ale jest poprzednia wersja: gracz dostaje ją od razu, a nową liczymy już po wysłaniu odpowiedzi
        // (nikt nie czeka 8 s na przeliczenie panelu). Sesję zamykamy, żeby nie blokowała jego kolejnych zapytań.
        register_shutdown_function(function () use ($zamek, $policz, $zapisz): void {
            ignore_user_abort(true);
            if (session_status() === PHP_SESSION_ACTIVE) session_write_close();
            fastcgi_finish_request();
            try { $zapisz($policz()); }
            catch (Throwable $e) { dziennik_bledow('pamięć publiczna: ' . get_class($e) . ': ' . $e->getMessage()); }
            finally { flock($zamek, LOCK_UN); fclose($zamek); }
        });
        pomiar_licz('pamiec_w_tle');
        odpowiedz($wpis['d'] + $doklej);
    }
    try { $dane = $policz(); $zapisz($dane); }
    finally { flock($zamek, LOCK_UN); fclose($zamek); }
    pomiar_licz('pamiec_policzona');
    odpowiedz($dane + $doklej);
}

// Błąd gry rzucany zamiast odpowiedzi, gdy kod działa w tle (np. patrol wydaje rozkaz w cudzym żądaniu: patrol_jako).
class BladGry extends RuntimeException {}

// Komunikat o brakującej aktualizacji bazy widzi w całości tylko MG; pozostali dostają krótki tekst z numerem do zgłoszenia.
function blad_dla_gracza(string $komunikat): string
{
    static $w = false;
    if ($w || !preg_match('~\bmigracj|\bSQL\b|\.sql\b~iu', $komunikat)) return $komunikat;
    $w = true; // ja() czyta bazę i samo może zgłosić błąd
    try { if ((ja()['rola'] ?? '') === 'mg') return $komunikat; } catch (Throwable $e) { /* bez konta: jak gracz */ } finally { $w = false; }
    return 'Ten moduł jest jeszcze nieczynny' . (preg_match('~\d{3}~', $komunikat, $m) ? " (kod {$m[0]})." : '.');
}

function blad(string $komunikat, int $kod = 400): never
{
    $komunikat = blad_dla_gracza($komunikat);
    if (!empty($GLOBALS['blad_wyjatkiem'])) throw new BladGry($komunikat, $kod);
    odpowiedz(['blad' => $komunikat], $kod);
}

// Czy tabela jest w bazie tego świata. Bez spisu nazw: pominięta nazwa po cichu wyłączała funkcję (wyprawy, wywiad, zaplecze).
// Spis tabel: jedno SHOW TABLES zamiast zapytania do information_schema dla każdej nazwy (na hostingu 10–30 ms każde,
// a zwykłe żądanie sprawdzało ich kilka). Spis leży w api/dane/pamiec_tabele_<świat>.json najwyżej TABELE_PAMIEC_S;
// nazwy spoza spisu odświeżają go, gdy ma ponad TABELE_BRAK_S (tabela z nowej migracji działa najpóźniej po tylu sekundach).
const TABELE_PAMIEC_S = 600;
const TABELE_BRAK_S = 30;
function tabela_sql_dostepna(string $nazwa): bool
{
    static $spis = null, $wiek = 0;
    $nazwa = strtolower($nazwa); // information_schema porównywał nazwy bez rozróżniania wielkości liter
    $plik = __DIR__ . '/dane/pamiec_tabele_' . preg_replace('/[^a-z0-9_]/i', '', instancja_kod() ?? 'gra') . '.json';
    if ($spis === null) {
        $t = @filemtime($plik);
        if ($t !== false && time() - $t < TABELE_PAMIEC_S && is_array($z = json_decode((string) @file_get_contents($plik), true))) {
            $spis = $z;
            $wiek = time() - $t;
        }
    }
    if ($spis !== null && (isset($spis[$nazwa]) || $wiek < TABELE_BRAK_S)) return isset($spis[$nazwa]);
    try {
        $spis = array_fill_keys(array_map('strtolower', polaczenie_bazy()->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN)), true);
        $wiek = 0;
        if (function_exists('pomiar_licz')) pomiar_licz('spis_tabel');
        $tmp = $plik . '.' . getmypid() . '.tmp';
        if (@file_put_contents($tmp, json_encode($spis, JSON_UNESCAPED_UNICODE)) !== false) @rename($tmp, $plik);
    } catch (Throwable $e) {
        return false;
    }
    return isset($spis[$nazwa]);
}

function mapa_planeta_widoczna(int $planetaId, ?array $u = null): bool
{
    // Jedna reguła widoczności: api/widocznosc.php (kategorie planet + wiedza kont).
    return planeta_widoczna_dla($planetaId, $u ?? ja());
}

function mapa_planety_ukryte_dla(?array $u): array
{
    return planety_niewidoczne_dla($u);
}

// Dane aplikacji (dawne dokumenty JSON): wczytaj() i zmien() w api/dane_sql.php.

function wejscie(): array
{
    static $w = null;
    if ($w === null) {
        $w = json_decode((string) file_get_contents('php://input'), true);
        if (!is_array($w)) {
            $w = [];
        }
    }
    return $w;
}

function pole(string $nazwa, int $max = 2000): string
{
    $v = wejscie()[$nazwa] ?? '';
    $v = is_scalar($v) ? trim((string) $v) : ''; // lista albo obiekt zamiast tekstu: jak puste pole
    return mb_substr($v, 0, $max);
}

function id(): string
{
    return bin2hex(random_bytes(6));
}

function uzytkownicy(): array
{
    // Raz na zapytanie: ja() woła to 3–5 razy (pomiar 7|12|16), a każde wczytanie to zapytanie SQL i dekodowanie
    // całego dokumentu kont. zmien('uzytkownicy') czyści tę pamięć, więc zapis w tym samym zapytaniu jest widoczny.
    return $GLOBALS['uzytkownicy_pamiec'] ??= wczytaj('uzytkownicy');
}

function bez_hasla(array $u): array
{
    unset($u['hash'], $u['zaproszenie']);
    return $u;
}

// Zaproszenie nowego gracza: jednorazowy kod (w danych tylko jego hash), ważny ZAPROSZENIE_DNI dni.
// Gracz podaje login, kod i sam ustawia hasło; do tego czasu konto ma losowe hasło, którego nikt nie zna.
const ZAPROSZENIE_DNI = 7;
// Konta zakładane samemu na ekranie logowania (konto_zaloz). False: tylko zaproszenia od MG.
const REJESTRACJA_OTWARTA = true;
const REJESTRACJA_NA_DOBE = 30;
function zaproszenie_kod(): string
{
    $znaki = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    $k = '';
    for ($i = 0; $i < 8; $i++) $k .= $znaki[random_int(0, strlen($znaki) - 1)];
    return substr($k, 0, 4) . '-' . substr($k, 4);
}
function zaproszenie_nowe(): array
{
    $kod = zaproszenie_kod();
    return [$kod, ['hash' => password_hash($kod, PASSWORD_DEFAULT), 'wazne_do' => time() + ZAPROSZENIE_DNI * 86400, 'wydano' => time()]];
}
// Gotowość gracza do gry (panel MG): konto aktywowane, pozycja ustawiona, przewodnik przejrzany.
function gotowosc_gracza(array $u): array
{
    $z = $u['zaproszenie'] ?? null;
    $konto = $z ? (time() > (int) $z['wazne_do'] ? 'wygaslo' : 'zaproszenie') : 'aktywne';
    $karta = karta((string) $u['id']);
    $poz = $karta['pozycja'] ?? [];
    $przewodnik = null;
    if (function_exists('tabela_sql_dostepna') && tabela_sql_dostepna('ustawienia_kont')) {
        $q = polaczenie_bazy()->prepare('SELECT wartosc FROM ustawienia_kont WHERE konto_login=? AND klucz=?');
        $q->execute([(string) $u['login'], 'przewodnik']);
        $v = $q->fetchColumn();
        $przewodnik = $v === false ? null : json_decode((string) $v, true);
    }
    return ['samo' => (int) ($u['zalozone'] ?? 0), 'konto' => $konto, 'zaproszenie_do' => $z ? (int) $z['wazne_do'] : null,
        'pozycja' => ($poz['planeta'] ?? '') !== '' || ($poz['lokacja'] ?? '') !== '',
        'stroje' => function_exists('stroje_premium_lista') ? stroje_premium_lista($u) : null,     // api/kreator.php
        'postac' => function_exists('kreator_zrodlo_konta') ? kreator_zrodlo_konta((string) $u['id'], $karta['eote'] ?? null) : null,     // api/kreator.php
        'awatar' => !empty($karta['eote']['awatar']),
        'przewodnik' => !empty($przewodnik['ukonczony']) ? 'ukonczony' : (!empty($przewodnik['pominiety']) ? 'pominiety' : 'nie')];
}

function ja(): ?array
{
    pomiar_licz('ja');
    // Działanie w imieniu innego konta (patrol w tle: rozkaz z uprawnieniami i widocznością kapitana).
    if (array_key_exists('ja_zastepcze', $GLOBALS) && is_array($GLOBALS['ja_zastepcze'])) return $GLOBALS['ja_zastepcze'];
    $uid = $_SESSION['uid'] ?? null;
    if (!$uid) {
        return null;
    }
    foreach (uzytkownicy() as $u) {
        if ($u['id'] === $uid) {
            return $u;
        }
    }
    return null;
}

// Planety pod władzą frakcji z rejestru SQL (planety_wladza): frakcja zarządcy z jego tytułu
// (np. „Moff” → Imperium). Dołącza lokacje na planecie i okręty frakcji na orbicie; łączy się
// z planetami wpisanymi ręcznie przez MG (po nazwie).
function frakcja_planety_z_rejestru(string $frakcja, array $planety, array $u): array
{
    if (!tabela_sql_dostepna('mapa_planety') || !function_exists('mapa_frakcja_z_opisu')) return $planety;
    try {
        $db = polaczenie_bazy();
        $wiersze = $db->query("SELECT w.planeta_id, p.nazwa, w.nazwa_zarzadcy, w.funkcja FROM planety_wladza w
            JOIN mapa_planety p ON p.id = w.planeta_id WHERE w.do_utc IS NULL OR w.do_utc > UTC_TIMESTAMP()")->fetchAll(PDO::FETCH_ASSOC);
    } catch (Throwable $e) { return $planety; }
    $indeks = [];
    foreach ($planety as $i => $p) $indeks[mb_strtolower((string) ($p['nazwa'] ?? ''))] = $i;
    foreach ($wiersze as $w) {
        if (mapa_frakcja_z_opisu($w['nazwa_zarzadcy'] . ' ' . $w['funkcja']) !== $frakcja) continue;
        if (!mapa_planeta_widoczna((int) $w['planeta_id'], $u)) continue;
        $instalacje = [['nazwa' => $w['nazwa_zarzadcy'], 'typ' => $w['funkcja'], 'stan' => 'władza planetarna']];
        if (tabela_sql_dostepna('lokalizacje')) {
            $q = $db->prepare("SELECT nazwa, COALESCE(NULLIF(rodzaj,''), typ) AS typ FROM lokalizacje WHERE planeta_id = ? AND status = 'aktywna' ORDER BY nazwa");
            $q->execute([(int) $w['planeta_id']]);
            foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $l) $instalacje[] = ['nazwa' => $l['nazwa'], 'typ' => $l['typ'], 'stan' => ''];
        }
        if (tabela_sql_dostepna('mapa_obiekty')) {
            $q = $db->prepare("SELECT nazwa, klasa, wlasciciel" . (function_exists('mapa_frakcja_dostepna') && mapa_frakcja_dostepna() ? ', frakcja' : '') . "
                FROM mapa_obiekty WHERE planeta_id = ? AND aktywny = 1 AND typ IN ('statek','jednostka') ORDER BY nazwa");
            $q->execute([(int) $w['planeta_id']]);
            foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $o) {
                $fr = ($o['frakcja'] ?? null) ?: mapa_frakcja_z_opisu((string) $o['wlasciciel']);
                if ($fr === $frakcja) $instalacje[] = ['nazwa' => $o['nazwa'], 'typ' => $o['klasa'] ?: 'okręt', 'stan' => 'na orbicie'];
            }
        }
        $klucz = mb_strtolower($w['nazwa']);
        if (isset($indeks[$klucz])) {
            $i = $indeks[$klucz];
            $planety[$i]['instalacje'] = array_merge($planety[$i]['instalacje'] ?? [], $instalacje);
        } else {
            $planety[] = ['nazwa' => $w['nazwa'], 'opis' => 'Planeta pod władzą frakcji.', 'instalacje' => $instalacje];
            $indeks[$klucz] = count($planety) - 1;
        }
    }
    return $planety;
}

function wymagaj_logowania(): array
{
    $u = ja();
    if (!$u) {
        blad('Sesja wygasła. Odblokuj urządzenie ponownie.', 401);
    }
    return $u;
}

// Zgadywanie haseł: licznik w sesji znika razem z ciasteczkiem, więc próby liczymy też według adresu i loginu.
// Z adresu 15 prób od ręki, potem 6 na minutę; na jeden login ze wszystkich adresów 60 od ręki, potem 20 na minutę.
function logowanie_pilnuj(string $login): void
{
    if (!function_exists('lacze_zeton')) return;
    $za = max(lacze_zeton('log:' . lacze_adres(), ['minuta' => 6, 'seria' => 15]),
        lacze_zeton('login:' . $login, ['minuta' => 20, 'seria' => 60]));
    if ($za > 0) blad("Za dużo prób logowania. Spróbuj ponownie za {$za} s.", 429);
}

function wymagaj_mg(): array
{
    $u = wymagaj_logowania();
    if (($u['rola'] ?? '') !== 'mg') {
        blad('Brak uprawnień.', 403);
    }
    return $u;
}

// ---------- Economy 2.0: moduły wczytywane leniwie ----------
// Hosting nie ma OPcache, więc każdy plik na liście require wyżej kosztuje każde żądanie (także Śledztwa, Desant,
// mostek). Nowe moduły gospodarki nie trafiają na tę listę: wczytuje je gosp_wymagaj(), gdy akcja albo inny moduł
// ich potrzebuje (docs/economy2/05_architektura_wdrozenie.md, rozdz. 32.1). Między modułami wołamy tylko przez
// gosp_wymagaj(), nigdy przez function_exists() — przy leniwym wczytywaniu taki warunek po cichu pominąłby kod.

const GOSP_MODULY = ['gosp_rdzen' => 1, 'ksiega' => 1, 'gosp_wydarzenia' => 1, 'rynek' => 1, 'zaklady' => 1, 'zaklady_silnik' => 1, 'kontrakty' => 1, 'gosp_polityka' => 1];

// Prefiks akcji → moduł (wygrywa najdłuższy pasujący prefiks). Kolejne etapy dopisują tu swoje prefiksy;
// nie wolno dodać prefiksu, który pasuje do akcji istniejącego modułu (np. mg_wydarzenie_ należy do wydarzenia.php).
const GOSP_AKCJE = [
    'mg_gosp_' => 'gosp_rdzen',
    'ksiega_' => 'ksiega',
    'mg_ksiega_' => 'ksiega',
    'rynek_' => 'rynek',
    'mg_rynek' => 'rynek',
    'mg_planeta_zapisz' => 'rynek',
    'mg_npc_budzet' => 'rynek',
    'mg_przeplywy' => 'rynek',
    'zaklad' => 'zaklady', // zaklady, zaklad, zaklad_*
    'mg_zaklad' => 'zaklady',
    'mg_windykacja_' => 'zaklady',
    'mg_zaleglosc_' => 'zaklady',
    'mg_kredyt_limit' => 'zaklady',
    'mg_technologia' => 'zaklady',
    'kontrakty' => 'kontrakty',
    'mg_kontrakt' => 'kontrakty', // mg_kontrakty, mg_kontrakt_*
    'polityka' => 'gosp_polityka',
    'licencja_' => 'gosp_polityka',
    'mg_polityka' => 'gosp_polityka',
    'mg_przepis_' => 'gosp_polityka',
    'mg_licencja_' => 'gosp_polityka',
];

// ---------- Transport (OPEN TTD) i wywiad: wczytywane leniwie ----------
// api/ttd.php (z ttd_swiat, ttd_piraci, statki_mg) i api/wywiad.php to ok. 0,5 MB kodu — bez OPcache kompilowane przy
// każdym żądaniu, także w Śledztwach, Desancie i na mostku. Wczytują je: akcje ttd_*, wywiad_*, mg_wywiad*, publiczne_*,
// moduły Economy 2.0 (gosp_wymagaj), Bank i Firma przed odczytem rachunku, giełda przy kursach spółek, cron i pulpit
// (ttd_rozlicz_z_odczytu). Inne moduły wołają funkcje ttd_* / wywiad_* tylko po ttd_wczytaj() / wywiad_wczytaj(),
// nigdy przez function_exists() — przy leniwym wczytywaniu taki warunek po cichu pominąłby kod.
function ttd_wczytaj(): void
{
    static $jest = false;
    if ($jest) return;
    $jest = true;
    pomiar('przed_ttd'); // praca przed wczytaniem osobno, m_ttd to samo wczytanie
    require_once __DIR__ . '/ttd.php';
    pomiar('m_ttd');
}

function wywiad_wczytaj(): void
{
    static $jest = false;
    if ($jest) return;
    $jest = true;
    ttd_wczytaj();
    pomiar('akcja');
    require_once __DIR__ . '/wywiad.php';
    pomiar('m_wywiad');
}

// Rozliczenie kursów z odczytów odpytywanych co kilka sekund (pulpit): najwyżej raz na TTD_ODCZYT_S sekund realnych
// na świat — tylko to żądanie płaci za wczytanie transportu. Kurs rozlicza się najpóźniej kilka sekund po rozładunku.
const TTD_ODCZYT_S = 5;
function ttd_rozlicz_z_odczytu(): void
{
    $plik = __DIR__ . '/dane/krok_' . preg_replace('/[^a-z0-9_]/i', '', instancja_kod() ?? 'gra') . '_ttd_odczyt.txt';
    $ostatni = @filemtime($plik);
    if ($ostatni !== false && time() - $ostatni < TTD_ODCZYT_S) return;
    @touch($plik);
    ttd_wczytaj();
    ttd_rozlicz_jesli_trzeba();
}

function gosp_wymagaj(string $modul): void
{
    if (!isset(GOSP_MODULY[$modul])) throw new LogicException('Nieznany moduł gospodarki: ' . $modul);
    wywiad_wczytaj(); // moduły gospodarki wołają ttd_* (stałe TTD_* także w deklaracjach) i wy_t z wywiadu
    require_once __DIR__ . '/' . $modul . '.php';
}

function gosp_modul_akcji(string $akcja): ?string
{
    $modul = null;
    $dlugosc = 0;
    foreach (GOSP_AKCJE as $prefiks => $m) {
        if (strlen($prefiks) > $dlugosc && str_starts_with($akcja, $prefiks)) {
            $modul = $m;
            $dlugosc = strlen($prefiks);
        }
    }
    return $modul;
}

// ---------- obsługa żądania ----------

// Tryb crona: wszystko powyżej (funkcje, stałe, moduły) jest już wczytane, transport i wywiad dochodzą tutaj; obsługi zapytania nie ma.
if (defined('HOLOLINK_TRYB_CRON')) { wywiad_wczytaj(); return; }

$akcja = (string) ($_GET['a'] ?? '');
$post = $_SERVER['REQUEST_METHOD'] === 'POST';

// Ochrona przed wysyłaniem formularzy z obcych stron: każdy POST musi mieć nasz nagłówek.
if ($post && ($_SERVER['HTTP_X_DATAPAD'] ?? '') !== '1') {
    blad('Odrzucono żądanie.', 403);
}

// Świat wybiera ciasteczko wspólne dla wszystkich kart przeglądarki. Karta otwarta w innym świecie niż wybrany teraz
// nie może nic zapisać — pieniądze i zmiany trafiłyby do świata, którego ta karta nie pokazuje.
$swiatStrony = (string) ($_SERVER['HTTP_X_SWIAT'] ?? '');
if ($post && $swiatStrony !== '' && $swiatStrony !== (instancja_kod() ?? 'gra') && !in_array($akcja, ['instancja_wybierz', 'wyloguj'], true)) {
    blad('W innej karcie przeglądarki wybrano inny świat (teraz: ' . instancja_opis(instancja_kod())['nazwa'] . '). Nic nie zapisano. Odśwież stronę.', 409);
}
// Poziomy łącza (api/limity.php): gość i gracz mają limit zapytań na minutę, premium i MG — bez limitu.
lacze_pilnuj($akcja);
pomiar('lacze');
// Economy 2.0: akcja nowego modułu wczytuje tylko ten moduł; jego obsługa kończy żądanie przez odpowiedz().
if (($gospModul = gosp_modul_akcji($akcja)) !== null) {
    gosp_wymagaj($gospModul);
    pomiar('m_' . $gospModul);
    ('obsluz_' . $gospModul)($akcja, $post);
}

obsluz_instancje($akcja, $post);
obsluz_wydarzenia($akcja, $post);
obsluz_bank($akcja, $post);
obsluz_firmy($akcja, $post);
obsluz_komorka($akcja, $post);
obsluz_agencja($akcja, $post);
obsluz_kanaly($akcja, $post);
obsluz_sceny($akcja, $post);
obsluz_karty($akcja, $post);
obsluz_ruch($akcja, $post);
obsluz_floty($akcja, $post);
obsluz_patrol($akcja, $post);
obsluz_klucze($akcja, $post);
obsluz_poklad($akcja, $post);
obsluz_gielda($akcja, $post);
obsluz_archiwum_cen($akcja, $post);
obsluz_czas($akcja, $post);
obsluz_astro($akcja, $post);
obsluz_gwiazdy($akcja, $post);
obsluz_bitwa($akcja, $post);
obsluz_ai($akcja, $post);
obsluz_sledztwa($akcja, $post);
if (str_starts_with($akcja, 'publiczne_')) ttd_wczytaj(); // karty planet i towarów liczą rynek transportu
obsluz_publiczne($akcja, $post);
if (str_starts_with($akcja, 'ttd_')) { ttd_wczytaj(); obsluz_ttd($akcja, $post); }
if (str_starts_with($akcja, 'wywiad_') || str_starts_with($akcja, 'mg_wywiad')) { wywiad_wczytaj(); obsluz_wywiad($akcja, $post); }
obsluz_widocznosc($akcja, $post);
// Planety z ziarna, wrak Jedi i nasłuch: tylko gra właściwa (instancje nie mają tabel 117–120, 122 i 124–128 ani układów z 123).
obsluz_kreator($akcja, $post);       // w każdym świecie: konto jest wspólne, karta osobna
// Logowanie i stan konta nie zależą od tych modułów: ich awaria (np. plik ucięty przy wgrywaniu) nie może zamknąć całej gry.
// Brak modułu trafia do dziennika błędów i do nagłówka Server-Timing (licznik brak_<moduł>); reszta gry działa dalej.
const AKCJE_KONTA = ['stan', 'zaloguj', 'wyloguj', 'zaproszenie_aktywuj', 'konto_zaloz', 'mg_zaloz'];
if (instancja_kod() === null) {
    foreach (['planety', 'nasluch', 'zaplecze', 'desant', 'lot_nad', 'ladowanie', 'kokpit', 'wyprawy', 'scenariusz', 'ekwipunek', 'ciala_wyglad'] as $modulGry) {
        $obsluga = 'obsluz_' . $modulGry;
        if (!function_exists($obsluga)) {
            pomiar_licz('brak_' . $modulGry);
            dziennik_bledow("moduł api/{$modulGry}.php na serwerze jest pusty albo niepełny (brak {$obsluga}) — wgraj plik ponownie");
        } elseif (!in_array($akcja, AKCJE_KONTA, true)) $obsluga($akcja, $post);
    }
}

switch ($akcja) {

    // ----- ustawienia interfejsu konta (np. kultury w Kalendarzu) -----

    case 'ustawienie':
        $u = wymagaj_logowania();
        if (!tabela_sql_dostepna('ustawienia_kont')) odpowiedz(['wartosc' => null]);
        $q = polaczenie_bazy()->prepare('SELECT wartosc FROM ustawienia_kont WHERE konto_login=? AND klucz=?');
        $q->execute([(string) $u['login'], mb_substr((string) ($_GET['klucz'] ?? ''), 0, 60)]);
        $v = $q->fetchColumn();
        odpowiedz(['wartosc' => $v === false ? null : json_decode((string) $v, true)]);

    case 'ustawienie_zapisz':
        if (!$post) blad('Zła metoda.', 405);
        $u = wymagaj_logowania();
        if (!tabela_sql_dostepna('ustawienia_kont')) odpowiedz(['ok' => false]);
        $klucz = mb_substr(trim((string) (wejscie()['klucz'] ?? '')), 0, 60);
        $wartosc = json_encode(wejscie()['wartosc'] ?? null, JSON_UNESCAPED_UNICODE);
        if ($klucz === '' || strlen($wartosc) > 2000) blad('Nieprawidłowe ustawienie.');
        polaczenie_bazy()->prepare('INSERT INTO ustawienia_kont (konto_login, klucz, wartosc) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE wartosc = ?')
            ->execute([(string) $u['login'], $klucz, $wartosc, $wartosc]);
        odpowiedz(['ok' => true]);

    case 'publiczny_panel':
        if ($post) blad('Zła metoda.', 405);
        // Publiczny wycinek: jawne układy, imperialne ISD z prawdziwym transponderem,
        // notowania bez portfeli/sald oraz wyłącznie modelowe, regularne linie dostaw.
        // Liczy się kilka sekund (giełda z historią kursów), więc wynik bierzemy ze wspólnej pamięci (5 min).
        odpowiedz_publiczna('publiczny_panel', LACZE_PAMIEC_PUBLICZNA_S, function (): array {
            $db = polaczenie_bazy();
            $znane = ['Alderaan','Bespin','Corellia','Coruscant','Dantooine','Endor','Eriadu','Fondor','Hoth','Kashyyyk','Kuat','Mandalore','Mattri','Mon Cala','Naboo','Ord Mantell','Ryloth','Tatooine','Yavin'];
            $ph = implode(',', array_fill(0, count($znane), '?'));
            $regiony = ['Głębokie Jądro','Światy Jądra','Kolonie','Wewnętrzne Rubieże','Obszar Ekspansji','Środkowe Rubieże','Zewnętrzne Rubieże','Przestrzeń Huttów','Nieznane Regiony','Dzika Przestrzeń'];
            $planety = [];
            // Gość widzi tylko kategorie o trybie „wszyscy” (warunek bez parametrów).
            [$jawnaP] = planety_sql_warunek('p', null);
            [$jawnaDest] = planety_sql_warunek('dest', null);
            [$jawnaProd] = planety_sql_warunek('prod', null);
            try {
                $q = $db->prepare("SELECT p.nazwa,p.region,p.x,p.y FROM mapa_planety p
                    WHERE $jawnaP AND (p.nazwa IN ($ph) OR EXISTS (SELECT 1 FROM gielde ge WHERE ge.planeta_id=p.id AND ge.aktywna=1))
                    ORDER BY EXISTS (SELECT 1 FROM gielde ge WHERE ge.planeta_id=p.id AND ge.aktywna=1) DESC, p.nazwa LIMIT 32");
                $q->execute($znane);
                $planety = array_map(fn($p) => ['nazwa'=>$p['nazwa'],'region'=>$regiony[(int)$p['region']] ?? '', 'x'=>(float)$p['x'],'y'=>(float)$p['y']], $q->fetchAll(PDO::FETCH_ASSOC));
            } catch (Throwable $e) {
                // Giełda nie jest wymagana do rejestru planet; awaryjnie podajemy znane, niezajęte planety.
                $q = $db->prepare("SELECT p.nazwa,p.region,p.x,p.y FROM mapa_planety p WHERE $jawnaP AND p.nazwa IN ($ph) ORDER BY p.nazwa");
                $q->execute($znane);
                $planety = array_map(fn($p) => ['nazwa'=>$p['nazwa'],'region'=>$regiony[(int)$p['region']] ?? '', 'x'=>(float)$p['x'],'y'=>(float)$p['y']], $q->fetchAll(PDO::FETCH_ASSOC));
            }
            $isd = [];
            try {
                $q = $db->query("SELECT o.nazwa,o.klasa,p.nazwa AS planeta FROM mapa_obiekty o JOIN mapa_planety p ON p.id=o.planeta_id
                    WHERE $jawnaP AND o.aktywny=1 AND o.typ IN ('statek','jednostka') AND (o.frakcja='Imperium' OR o.wlasciciel='Imperium')
                      AND (o.klasa LIKE '%ISD%' OR o.nazwa LIKE '%ISD%') AND o.transponder_nazwa IS NULL
                    ORDER BY p.nazwa,o.nazwa LIMIT 40");
                $isd = array_map(fn($o) => ['nazwa'=>$o['nazwa'],'klasa'=>$o['klasa'],'planeta'=>$o['planeta']], $q->fetchAll(PDO::FETCH_ASSOC));
            } catch (Throwable $e) { /* starsza baza: brak publicznego rejestru ISD */ }
            $gieldy = $notowania = [];
            try {
                $g = gielda_dla_widza(gielda_definicje(), null);
                $historia = gielda_dociagnij();
                $gieldy = array_map(fn($x) => ['id'=>$x['id'],'nazwa'=>$x['nazwa'],'planeta'=>$x['planeta']], $g['gieldy']);
                $rynek = array_column($gieldy, null, 'id');
                $licznikiRynkow = [];
                foreach ($g['instrumenty'] as $i) {
                    if (empty($i['notowana']) || !isset($rynek[$i['gielda']]) || ($licznikiRynkow[$i['gielda']] ?? 0) >= 5) continue;
                    $licznikiRynkow[$i['gielda']] = ($licznikiRynkow[$i['gielda']] ?? 0) + 1;
                    $c = $historia[$i['symbol']]['c'] ?? [(float)$i['cena']];
                    $akt = (float)end($c); $pop = (float)($c[count($c)-2] ?? $akt);
                    $notowania[] = ['symbol'=>$i['symbol'],'nazwa'=>$i['nazwa'],'rodzaj'=>$i['rodzaj'],'planeta'=>$rynek[$i['gielda']]['planeta'],
                        'kurs'=>$akt,'zmiana'=>$pop > 0 ? ($akt-$pop)/$pop*100 : 0,'jednostka'=>$i['jednostka']];
                }
                usort($notowania, fn($a,$b) => strcasecmp($a['planeta'],$b['planeta']) ?: strcasecmp($a['nazwa'],$b['nazwa']));
                $notowania = array_slice($notowania, 0, 36);
            } catch (Throwable $e) { $gieldy = $notowania = []; }
            $kontrakty = [];
            $trasyPubliczne = [];
            try {
                $q = $db->query("SELECT dest.nazwa AS planeta,o.nazwa AS odbiorca,l.producent,t.nazwa AS towar,l.ladownosc_t,l.odstep_s,l.klasa,
                        dest.x AS x1,dest.y AS y1,prod.x AS x2,prod.y AS y2
                    FROM gosp_linie l JOIN gosp_obiekty o ON o.id=l.obiekt_id JOIN gosp_towary t ON t.kod=l.towar
                    JOIN mapa_planety dest ON dest.nazwa=o.planeta JOIN gielde ge ON ge.planeta_id=dest.id AND ge.aktywna=1
                    JOIN mapa_planety prod ON prod.nazwa=l.producent
                    WHERE $jawnaDest AND $jawnaProd
                    ORDER BY dest.nazwa,l.t_doba DESC LIMIT 48");
                $wiersze = $q->fetchAll(PDO::FETCH_ASSOC);
                $kontrakty = array_map(fn($x) => ['planeta'=>$x['planeta'],'odbiorca'=>$x['odbiorca'],'producent'=>$x['producent'],'towar'=>$x['towar'],
                    'ladownosc_t'=>(int)$x['ladownosc_t'],'odstep_h'=>round((int)$x['odstep_s']/3600,1),'klasa'=>$x['klasa']], $wiersze);
                $trasyPubliczne = array_map(fn($x) => ['planeta'=>$x['planeta'],'producent'=>$x['producent'],'towar'=>$x['towar'],
                    'odbiorca'=>$x['odbiorca'],'ladownosc_t'=>(float)$x['ladownosc_t'],'odstep_h'=>round((int)$x['odstep_s']/3600,1),'klasa'=>$x['klasa'],
                    'x1'=>(float)$x['x1'],'y1'=>(float)$x['y1'],'x2'=>(float)$x['x2'],'y2'=>(float)$x['y2']], $wiersze);
            } catch (Throwable $e) { /* giełda bez uruchomionej gospodarki */ }
            return ['planety'=>$planety,'isd'=>$isd,'gieldy'=>$gieldy,'notowania'=>$notowania,'kontrakty'=>$kontrakty,'trasy'=>$trasyPubliczne];
        }, ['czas' => czas_teraz()]);

    case 'mapa_dane':
        $trybPubliczny = ($_GET['publiczny'] ?? '') === '1';
        $u = $trybPubliczny ? null : ja();
        // Gość widzi tylko układy jawne. Galaktyczne, niepowiązane trasy mogą zdradzać
        // położenie tajnych światów; publiczne kontrakty pobiera osobny, filtrowany feed.
        // Gość: ta sama lista dla wszystkich (~290 KB, filtr ukrytych planet idzie po każdym polu) — ze wspólnej pamięci (5 min).
        // Odkrycia i zmiany widoczności gość zobaczy więc najpóźniej po 5 minutach.
        if (!$u) odpowiedz_publiczna('mapa_dane_gosc', LACZE_PAMIEC_PUBLICZNA_S, function (): array {
            if (!tabela_sql_dostepna('planety_gry') && !widocznosc_kategorie_dostepne()) {
                $jawne = ['Alderaan','Bespin','Corellia','Coruscant','Dantooine','Endor','Eriadu','Fondor','Hoth','Kashyyyk','Kuat','Mandalore','Mattri','Mon Cala','Naboo','Ord Mantell','Ryloth','Tatooine','Yavin'];
                $ph = implode(',', array_fill(0, count($jawne), '?'));
                $q = polaczenie_bazy()->prepare("SELECT nazwa,region,x,y,grawitacja,slonca,ksiezyce,doba,rok,srednica,typ_ciala FROM mapa_planety WHERE nazwa IN ($ph) ORDER BY id");
                $q->execute($jawne);
                return ['planety' => $q->fetchAll(PDO::FETCH_NUM), 'szlaki' => []];
            }
            [$warunek, $parametry] = planety_sql_warunek('p', null);
            $q = polaczenie_bazy()->prepare("SELECT p.nazwa,p.region,p.x,p.y,p.grawitacja,p.slonca,p.ksiezyce,p.doba,p.rok,p.srednica,p.typ_ciala
                FROM mapa_planety p WHERE $warunek ORDER BY " . planety_sql_poboczna('p') . ", p.id");
            $q->execute($parametry);
            return ['planety' => $q->fetchAll(PDO::FETCH_NUM), 'szlaki' => []];
        });
        [$warunek, $parametry] = planety_sql_warunek('p', $u);
        $q = polaczenie_bazy()->prepare("SELECT p.nazwa,p.region,p.x,p.y,p.grawitacja,p.slonca,p.ksiezyce,p.doba,p.rok,p.srednica,p.typ_ciala
            FROM mapa_planety p WHERE $warunek ORDER BY " . planety_sql_poboczna('p') . ", p.id");
        $q->execute($parametry);
        $planety = $q->fetchAll(PDO::FETCH_NUM);
        $szlaki = polaczenie_bazy()->query('SELECT nazwa,waznosc,dlugosc,sciezki FROM mapa_szlaki ORDER BY id')->fetchAll();
        $szlaki = array_map(fn($s) => ['n' => $s['nazwa'], 'z' => (int) $s['waznosc'], 'dl' => (float) $s['dlugosc'], 'p' => json_decode($s['sciezki'], true)], $szlaki);
        odpowiedz(['planety' => $planety, 'szlaki' => $szlaki]);

    // ----- sesja -----

    case 'stan':
        $u = ja();
        $mg_istnieje = (bool) array_filter(uzytkownicy(), fn($x) => ($x['rola'] ?? '') === 'mg');
        odpowiedz(['uzytkownik' => $u ? bez_hasla($u) : null, 'mgIstnieje' => $mg_istnieje, 'instancja' => instancja_info()]);

    case 'zaloguj':
        if (!$post) blad('Zła metoda.', 405);
        $proby = $_SESSION['proby'] ?? 0;
        if ($proby >= 5) {
            sleep(2);
        }
        $login = mb_strtolower(pole('login', 64));
        logowanie_pilnuj($login);
        $klucz = (string) (wejscie()['klucz'] ?? '');
        foreach (uzytkownicy() as $u) {
            if (mb_strtolower($u['login']) === $login && password_verify($klucz, $u['hash'])) {
                session_regenerate_id(true);
                $_SESSION['uid'] = $u['id'];
                $_SESSION['proby'] = 0;
                odpowiedz(['uzytkownik' => bez_hasla($u)]);
            }
        }
        $_SESSION['proby'] = $proby + 1;
        usleep(400000);
        blad('Odmowa dostępu. Nieprawidłowy identyfikator lub klucz.', 401);

    case 'zaproszenie_aktywuj':
        // Pierwsze wejście z zaproszenia: login + jednorazowy kod + własne hasło (dwa razy).
        if (!$post) blad('Zła metoda.', 405);
        $proby = $_SESSION['proby'] ?? 0;
        if ($proby >= 5) sleep(2);
        $w = wejscie();
        $login = mb_strtolower(pole('login', 64));
        logowanie_pilnuj($login);
        $kod = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string) ($w['kod'] ?? '')));
        $kod = strlen($kod) === 8 ? substr($kod, 0, 4) . '-' . substr($kod, 4) : $kod;
        $klucz = (string) ($w['klucz'] ?? '');
        if (mb_strlen($klucz) < 6) blad('Hasło musi mieć co najmniej 6 znaków.');
        if ($klucz !== (string) ($w['klucz2'] ?? '')) blad('Hasła się różnią.');
        $wynik = zmien('uzytkownicy', function (&$us) use ($login, $kod, $klucz) {
            foreach ($us as &$x) {
                if (mb_strtolower($x['login']) !== $login || empty($x['zaproszenie'])) continue;
                if (time() > (int) $x['zaproszenie']['wazne_do']) return 'wygaslo';
                if (!password_verify($kod, $x['zaproszenie']['hash'])) return null;
                $x['hash'] = password_hash($klucz, PASSWORD_DEFAULT);
                unset($x['zaproszenie']);
                return $x;
            }
            return null;
        });
        if ($wynik === 'wygaslo') blad('Zaproszenie wygasło. Poproś o nowy kod.');
        if (!is_array($wynik)) {
            $_SESSION['proby'] = $proby + 1;
            usleep(400000);
            blad('Nieprawidłowy identyfikator albo kod zaproszenia.', 401);
        }
        session_regenerate_id(true);
        $_SESSION['uid'] = $wynik['id'];
        $_SESSION['proby'] = 0;
        odpowiedz(['uzytkownik' => bez_hasla($wynik), 'nowe_konto' => true]);

    case 'konto_zaloz':
        // Nowy gracz z ekranu logowania: sam login i hasło, potem od razu kreator postaci (api/kreator.php).
        // Konto nie ma frakcji, oddziału ani rangi (więc i ich dokumentów), przydziela je MG w zakładce Konta.
        if (!$post) blad('Zła metoda.', 405);
        if (!REJESTRACJA_OTWARTA) blad('Nowe konta powstają teraz tylko z zaproszenia. Poproś o kod.', 403);
        $w = wejscie();
        $login = pole('login', 64);
        $klucz = (string) ($w['klucz'] ?? '');
        if (!preg_match('/^[\p{L}\d][\p{L}\d._-]{2,23}$/u', $login)) blad('Identyfikator: od 3 do 24 znaków, litery, cyfry, kropka, myślnik albo podkreślenie.');
        if (mb_strlen($klucz) < 6) blad('Hasło musi mieć co najmniej 6 znaków.');
        if ($klucz !== (string) ($w['klucz2'] ?? '')) blad('Hasła się różnią.');
        // Z jednego adresu: 3 konta od ręki, potem jedno na 20 minut.
        if (function_exists('lacze_zeton') && lacze_zeton('konto:' . lacze_adres(), ['minuta' => 0.05, 'seria' => 3]) > 0) blad('Z tego łącza założono już kilka kont. Spróbuj później albo poproś o zaproszenie.', 429);
        $nowe = ['id' => id(), 'hash' => password_hash($klucz, PASSWORD_DEFAULT), 'login' => $login, 'postac' => $login, 'frakcja' => '', 'oddzial' => '',
            'ranga' => '', 'poziom' => 1, 'rola' => 'gracz', 'premium' => false, 'zalozone' => time()];
        $wynik = zmien('uzytkownicy', function (&$us) use ($nowe) {
            $dzis = 0;
            foreach ($us as $x) {
                if (in_array(mb_strtolower($nowe['login']), [mb_strtolower((string) $x['login']), mb_strtolower((string) ($x['postac'] ?? ''))], true)) return 'zajety';
                if ((int) ($x['zalozone'] ?? 0) > time() - 86400) $dzis++;
            }
            if (!$us) return 'pusto';                       // pierwsze konto w grze to MG (zaloz_mg)
            if ($dzis >= REJESTRACJA_NA_DOBE) return 'limit';
            $us[] = $nowe;
            return 'ok';
        });
        if ($wynik === 'zajety') blad('Ten identyfikator jest już zajęty. Wybierz inny.', 409);
        if ($wynik !== 'ok') blad('Dziś nie przyjmujemy już nowych kont. Spróbuj jutro albo poproś o zaproszenie.', 429);
        session_regenerate_id(true);
        $_SESSION['uid'] = $nowe['id'];
        $_SESSION['proby'] = 0;
        odpowiedz(['uzytkownik' => bez_hasla($nowe), 'nowe_konto' => true]);

    case 'wyloguj':
        if (!$post) blad('Zła metoda.', 405);
        $_SESSION = [];
        session_destroy();
        odpowiedz(['ok' => true]);

    case 'holonet_news':
        if ($post) blad('Zła metoda.', 405);
        require_once __DIR__ . '/holonet_redakcja.php';
        odpowiedz(hn_wydanie(polaczenie_bazy()));

    // ----- holonet (komunikaty) -----

    case 'holonet':
        if ($post) blad('Zła metoda.', 405);
        $k = wczytaj('holonet');
        if (($_GET['publiczny'] ?? '') === '1' || !ja()) $k = array_values(array_filter($k, fn($x) => !empty($x['publiczny'])));
        usort($k, fn($a, $b) => strcmp($b['data'], $a['data']));
        odpowiedz(['komunikaty' => $k]);

    // ----- harmonogram -----

    case 'harmonogram':
        wymagaj_logowania();
        odpowiedz(['wpisy' => wczytaj('harmonogram')]);

    case 'harmonogram_dodaj':
        if (!$post) blad('Zła metoda.', 405);
        $u = wymagaj_logowania();
        $data = pole('data', 10);
        $status = pole('status', 20);
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $data)) blad('Nieprawidłowa data.');
        if (!in_array($status, ['dostepny', 'niepewny', 'nieobecny'], true)) blad('Nieprawidłowy status.');
        $wpis = [
            'id' => id(),
            'data' => $data,
            'status' => $status,
            'notatka' => pole('notatka', 120),
            'uid' => $u['id'],
            // Można zgłosić dowolną postać (domyślnie własną), jak w dawnym kalendarzu.
            'postac' => pole('postac', 40) ?: $u['postac'],
            'czas' => date('c', czas_teraz()),
        ];
        zmien('harmonogram', function (&$w) use ($wpis) {
            // Jedna deklaracja danego użytkownika dla konkretnej postaci na dzień.
            $w = array_values(array_filter($w, fn($x) => !($x['uid'] === $wpis['uid'] && $x['data'] === $wpis['data'] && mb_strtolower($x['postac']) === mb_strtolower($wpis['postac']))));
            $w[] = $wpis;
        });
        odpowiedz(['wpis' => $wpis]);

    case 'harmonogram_usun':
        if (!$post) blad('Zła metoda.', 405);
        $u = wymagaj_logowania();
        $wid = pole('id', 32);
        zmien('harmonogram', function (&$w) use ($wid, $u) {
            $w = array_values(array_filter($w, fn($x) => !($x['id'] === $wid && ($x['uid'] === $u['id'] || $u['rola'] === 'mg'))));
        });
        odpowiedz(['ok' => true]);

    // ----- dekoder -----

    case 'dekoder':
        $u = wymagaj_logowania();
        $skrzynki = wczytaj('skrzynki');
        $moja = $skrzynki[$u['id']] ?? ['foldery' => ['Odebrane'], 'pliki' => []];
        $dok = [];
        foreach (wczytaj('dokumenty') as $d) {
            $dok[$d['sygnatura']] = $d;
        }
        $pliki = [];
        foreach ($moja['pliki'] as $p) {
            if (isset($dok[$p['sygnatura']])) {
                $pliki[] = $p + ['tytul' => $dok[$p['sygnatura']]['tytul'], 'poziom' => $dok[$p['sygnatura']]['poziom']];
            }
        }
        odpowiedz(['foldery' => $moja['foldery'], 'pliki' => $pliki]);

    case 'dekoder_pobierz':
        if (!$post) blad('Zła metoda.', 405);
        $u = wymagaj_logowania();
        $syg = mb_strtoupper(pole('sygnatura', 64));
        $znaleziony = null;
        foreach (wczytaj('dokumenty') as $d) {
            if (mb_strtoupper($d['sygnatura']) === $syg) {
                $znaleziony = $d;
            }
        }
        if (!$znaleziony) blad('Nie odnaleziono transmisji o podanej sygnaturze.', 404);
        if (!empty($znaleziony['frakcja']) && $znaleziony['frakcja'] !== $u['frakcja'] && $u['rola'] !== 'mg') {
            blad('Transmisja zaszyfrowana kluczem innej sieci.', 403);
        }
        if ((int) $znaleziony['poziom'] > (int) $u['poziom']) {
            blad('Niewystarczający poziom uprawnień do odbioru.', 403);
        }
        zmien('skrzynki', function (&$s) use ($u, $znaleziony) {
            $m = $s[$u['id']] ?? ['foldery' => ['Odebrane'], 'pliki' => []];
            foreach ($m['pliki'] as $p) {
                if ($p['sygnatura'] === $znaleziony['sygnatura']) return;
            }
            $m['pliki'][] = ['sygnatura' => $znaleziony['sygnatura'], 'folder' => $m['foldery'][0], 'odebrano' => date('c', czas_teraz())];
            $s[$u['id']] = $m;
        });
        odpowiedz(['ok' => true, 'sygnatura' => $znaleziony['sygnatura']]);

    case 'dekoder_otworz':
        $u = wymagaj_logowania();
        $syg = (string) ($_GET['s'] ?? '');
        $moja = wczytaj('skrzynki')[$u['id']] ?? ['pliki' => []];
        if (!in_array($syg, array_column($moja['pliki'], 'sygnatura'), true)) blad('Brak pliku w pamięci urządzenia.', 404);
        foreach (wczytaj('dokumenty') as $d) {
            if ($d['sygnatura'] === $syg) odpowiedz(['dokument' => $d]);
        }
        blad('Plik uszkodzony lub usunięty z sieci.', 404);

    case 'dekoder_folder':
        if (!$post) blad('Zła metoda.', 405);
        $u = wymagaj_logowania();
        $nazwa = pole('nazwa', 40);
        $stara = pole('stara', 40);
        if ($nazwa === '') blad('Podaj nazwę katalogu.');
        zmien('skrzynki', function (&$s) use ($u, $nazwa, $stara) {
            $m = $s[$u['id']] ?? ['foldery' => ['Odebrane'], 'pliki' => []];
            if ($stara !== '' && in_array($stara, $m['foldery'], true)) {
                $m['foldery'] = array_map(fn($f) => $f === $stara ? $nazwa : $f, $m['foldery']);
                foreach ($m['pliki'] as &$p) {
                    if ($p['folder'] === $stara) $p['folder'] = $nazwa;
                }
            } elseif (!in_array($nazwa, $m['foldery'], true)) {
                $m['foldery'][] = $nazwa;
            }
            $s[$u['id']] = $m;
        });
        odpowiedz(['ok' => true]);

    case 'dekoder_przenies':
        if (!$post) blad('Zła metoda.', 405);
        $u = wymagaj_logowania();
        $syg = pole('sygnatura', 64);
        $folder = pole('folder', 40);
        zmien('skrzynki', function (&$s) use ($u, $syg, $folder) {
            $m = $s[$u['id']] ?? null;
            if (!$m || !in_array($folder, $m['foldery'], true)) return;
            foreach ($m['pliki'] as &$p) {
                if ($p['sygnatura'] === $syg) $p['folder'] = $folder;
            }
            $s[$u['id']] = $m;
        });
        odpowiedz(['ok' => true]);

    // ----- sieć frakcji -----

    case 'frakcja':
        $u = wymagaj_logowania();
        $f = wczytaj('frakcje')[$u['frakcja']] ?? ['planety' => [], 'zasoby' => [], 'kadry' => []];
        $f['planety'] = frakcja_planety_z_rejestru((string) $u['frakcja'], $f['planety'] ?? [], $u);
        odpowiedz(['frakcja' => $u['frakcja'], 'dane' => $f]);

    case 'frakcja_zasob':
        if (!$post) blad('Zła metoda.', 405);
        $u = wymagaj_logowania();
        $i = (int) (wejscie()['indeks'] ?? -1);
        $ilosc = (int) (wejscie()['ilosc'] ?? 0);
        $wynik = zmien('frakcje', function (&$fr) use ($u, $i, $ilosc) {
            if (!isset($fr[$u['frakcja']]['zasoby'][$i])) return false;
            $fr[$u['frakcja']]['zasoby'][$i]['ilosc'] = max(0, $ilosc);
            return true;
        });
        if (!$wynik) blad('Nie odnaleziono pozycji.', 404);
        odpowiedz(['ok' => true]);

    // ----- panel MG -----

    case 'mg_zaloz':
        // Pierwsze uruchomienie: zakłada konto MG, tylko gdy jeszcze żadnego nie ma.
        if (!$post) blad('Zła metoda.', 405);
        $login = pole('login', 64);
        $klucz = (string) (wejscie()['klucz'] ?? '');
        if ($login === '' || strlen($klucz) < 8) blad('Login i hasło (min. 8 znaków) są wymagane.');
        $nowy = zmien('uzytkownicy', function (&$us) use ($login, $klucz) {
            foreach ($us as $x) {
                if (($x['rola'] ?? '') === 'mg') return null;
            }
            $u = ['id' => id(), 'login' => $login, 'hash' => password_hash($klucz, PASSWORD_DEFAULT),
                'rola' => 'mg', 'postac' => 'Operator', 'frakcja' => 'Syndykat', 'oddzial' => '', 'ranga' => '', 'poziom' => 9];
            $us[] = $u;
            return $u;
        });
        if (!$nowy) blad('Konto MG już istnieje.', 409);
        session_regenerate_id(true);
        $_SESSION['uid'] = $nowy['id'];
        odpowiedz(['uzytkownik' => bez_hasla($nowy)]);

    case 'mg_uzytkownicy':
        wymagaj_mg();
        odpowiedz(['uzytkownicy' => array_map(fn($u) => bez_hasla($u) + (($u['rola'] ?? '') === 'mg' ? [] : ['gotowosc' => gotowosc_gracza($u)]), uzytkownicy())]);

    case 'mg_zaproszenie_nowe':
        // Nowy kod zaproszenia dla istniejącego konta (zgubiony albo wygasły kod; reset hasła gracza).
        if (!$post) blad('Zła metoda.', 405);
        wymagaj_mg();
        $uid = (string) (wejscie()['id'] ?? '');
        [$kod, $zapr] = zaproszenie_nowe();
        $ok = zmien('uzytkownicy', function (&$us) use ($uid, $zapr) {
            foreach ($us as &$x) if ($x['id'] === $uid && ($x['rola'] ?? '') !== 'mg') { $x['zaproszenie'] = $zapr; $x['hash'] = password_hash(bin2hex(random_bytes(16)), PASSWORD_DEFAULT); return true; }
            return false;
        });
        if (!$ok) blad('Nie ma takiego konta gracza.', 404);
        odpowiedz(['ok' => true, 'kod' => $kod, 'wazne_do' => $zapr['wazne_do']]);

    case 'mg_uzytkownik_zapisz':
        if (!$post) blad('Zła metoda.', 405);
        wymagaj_mg();
        $w = wejscie();
        $frakcja = (string) ($w['frakcja'] ?? '');
        if ($frakcja !== '' && !in_array($frakcja, FRAKCJE, true)) blad('Nieznana frakcja.');
        $dane = [
            'login' => pole('login', 64),
            'postac' => pole('postac', 80),
            'frakcja' => $frakcja,
            'oddzial' => pole('oddzial', 80),
            'ranga' => pole('ranga', 60),
            'poziom' => max(1, min(9, (int) ($w['poziom'] ?? 1))),
            'rola' => ($w['rola'] ?? '') === 'mg' ? 'mg' : 'gracz',
            // Pełna prędkość łącza bez limitu zapytań (api/limity.php) — nadaje MG.
            'premium' => !empty($w['premium']) && (string) $w['premium'] !== '0',
        ];
        if ($dane['login'] === '' || $dane['postac'] === '') blad('Login i postać są wymagane.');
        $klucz = (string) ($w['klucz'] ?? '');
        $uid = (string) ($w['id'] ?? '');
        // Nowe konto gracza z zaproszeniem: bez hasła od MG — gracz ustawi je sam kodem jednorazowym.
        $zaproszenie = $uid === '' && !empty($w['zaproszenie']) && $dane['rola'] === 'gracz' ? zaproszenie_nowe() : null;
        $noweId = id();
        $wynik = zmien('uzytkownicy', function (&$us) use ($dane, $klucz, $uid, $zaproszenie, $noweId) {
            foreach ($us as $x) {
                if (mb_strtolower($x['login']) === mb_strtolower($dane['login']) && $x['id'] !== $uid) return 'zajety';
            }
            if ($uid === '') {
                if ($zaproszenie) {
                    $us[] = ['id' => $noweId, 'hash' => password_hash(bin2hex(random_bytes(16)), PASSWORD_DEFAULT), 'zaproszenie' => $zaproszenie[1]] + $dane;
                    return 'ok';
                }
                if ($klucz === '') return 'brak_klucza';
                $us[] = ['id' => $noweId, 'hash' => password_hash($klucz, PASSWORD_DEFAULT)] + $dane;
                return 'ok';
            }
            foreach ($us as &$x) {
                if ($x['id'] === $uid) {
                    // Bez MG w grze konto MG mógłby założyć każdy (mg_zaloz).
                    if (($x['rola'] ?? '') === 'mg' && $dane['rola'] !== 'mg'
                        && count(array_filter($us, fn($y) => ($y['rola'] ?? '') === 'mg')) < 2) return 'ostatni_mg';
                    $x = array_merge($x, $dane);
                    if ($klucz !== '') $x['hash'] = password_hash($klucz, PASSWORD_DEFAULT);
                    return 'ok';
                }
            }
            return 'brak';
        });
        if ($wynik === 'zajety') blad('Taki login już istnieje.');
        if ($wynik === 'ostatni_mg') blad('To jedyne konto MG. Najpierw nadaj rolę MG innemu kontu.', 409);
        if ($wynik === 'brak_klucza') blad('Nowe konto potrzebuje hasła.');
        if ($wynik === 'brak') blad('Nie ma takiego konta.', 404);
        odpowiedz(['ok' => true, 'id' => $uid ?: $noweId] + ($zaproszenie ? ['kod' => $zaproszenie[0], 'wazne_do' => $zaproszenie[1]['wazne_do']] : []));

    case 'mg_uzytkownik_usun':
        if (!$post) blad('Zła metoda.', 405);
        $mg = wymagaj_mg();
        $uid = pole('id', 32);
        if ($uid === $mg['id']) blad('Nie możesz usunąć własnego konta.');
        zmien('uzytkownicy', function (&$us) use ($uid) {
            $us = array_values(array_filter($us, fn($x) => $x['id'] !== $uid));
        });
        odpowiedz(['ok' => true]);

    case 'mg_dokumenty':
        wymagaj_mg();
        odpowiedz(['dokumenty' => wczytaj('dokumenty')]);

    case 'mg_dokument_zapisz':
        if (!$post) blad('Zła metoda.', 405);
        wymagaj_mg();
        $w = wejscie();
        $frakcja = (string) ($w['frakcja'] ?? '');
        $d = [
            'sygnatura' => mb_strtoupper(pole('sygnatura', 64)),
            'tytul' => pole('tytul', 120),
            'tresc' => pole('tresc', 20000),
            'poziom' => max(1, min(9, (int) ($w['poziom'] ?? 1))),
            'frakcja' => in_array($frakcja, FRAKCJE, true) ? $frakcja : '',
            // Plik deszyfrujący: linie „kod | odmiana = znaczenie” (zobacz kanaly.php).
            'slownik' => slownik_z_tekstu((string) ($w['slownik'] ?? '')),
        ];
        if ($d['sygnatura'] === '' || $d['tytul'] === '') blad('Sygnatura i tytuł są wymagane.');
        $stara = mb_strtoupper(pole('stara', 64));
        zmien('dokumenty', function (&$ds) use ($d, $stara) {
            $klucz = $stara !== '' ? $stara : $d['sygnatura'];
            $ds = array_values(array_filter($ds, fn($x) => $x['sygnatura'] !== $klucz && $x['sygnatura'] !== $d['sygnatura']));
            $ds[] = $d;
        });
        odpowiedz(['ok' => true]);

    case 'mg_dokument_usun':
        if (!$post) blad('Zła metoda.', 405);
        wymagaj_mg();
        $syg = pole('sygnatura', 64);
        zmien('dokumenty', function (&$ds) use ($syg) {
            $ds = array_values(array_filter($ds, fn($x) => $x['sygnatura'] !== $syg));
        });
        odpowiedz(['ok' => true]);

    case 'mg_frakcje':
        wymagaj_mg();
        $fr = wczytaj('frakcje');
        foreach (FRAKCJE as $f) {
            $fr[$f] ??= ['planety' => [], 'zasoby' => [], 'kadry' => []];
        }
        odpowiedz(['frakcje' => $fr]);

    case 'mg_frakcja_zapisz':
        if (!$post) blad('Zła metoda.', 405);
        wymagaj_mg();
        $w = wejscie();
        $f = (string) ($w['frakcja'] ?? '');
        $dane = $w['dane'] ?? null;
        if (!in_array($f, FRAKCJE, true) || !is_array($dane)) blad('Nieprawidłowe dane.');
        foreach (['planety', 'zasoby', 'kadry'] as $k) {
            if (!isset($dane[$k]) || !is_array($dane[$k])) blad("Brak listy: $k");
        }
        zmien('frakcje', function (&$fr) use ($f, $dane) {
            $fr[$f] = $dane;
        });
        odpowiedz(['ok' => true]);

    case 'mg_holonet_zapisz':
        if (!$post) blad('Zła metoda.', 405);
        wymagaj_mg();
        $k = ['id' => pole('id', 32) ?: id(), 'tytul' => pole('tytul', 160), 'tresc' => pole('tresc', 8000),
            'zrodlo' => pole('zrodlo', 80), 'data' => pole('data', 10) ?: date('Y-m-d', czas_teraz()), 'publiczny' => !empty(wejscie()['publiczny'])];
        if ($k['tytul'] === '') blad('Tytuł jest wymagany.');
        zmien('holonet', function (&$h) use ($k) {
            $h = array_values(array_filter($h, fn($x) => $x['id'] !== $k['id']));
            $h[] = $k;
        });
        odpowiedz(['ok' => true]);

    case 'mg_holonet_usun':
        if (!$post) blad('Zła metoda.', 405);
        wymagaj_mg();
        $kid = pole('id', 32);
        zmien('holonet', function (&$h) use ($kid) {
            $h = array_values(array_filter($h, fn($x) => $x['id'] !== $kid));
        });
        odpowiedz(['ok' => true]);

    default:
        blad('Nieznana operacja.', 404);
}

