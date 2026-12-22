<?php
// INSTANCJE: równoległe światy na tym samym kodzie i tych samych mechanikach.
//
// Instancja to osobna baza (konfiguracja-bazy.php → 'instancje') z własnym zegarem (tabela instancja_zegar,
// migracja 100). Gracz wybiera świat przełącznikiem — ciasteczko dp_instancja; konta są wspólne.
// Jedyna różnica w mechanice między grą właściwą a instancją to aktualny czas i tempo.
//
//   ?a=instancje           GET  — lista światów, bieżący świat i jego zegar
//   ?a=instancja_wybierz   POST {kod} — przełącza świat (kod pusty = gra właściwa)
//   ?a=mg_zegar / zegar_ustaw POST {tempo?, wstrzymany?, dogania?, zarzadca?} — MG: tempo, pauza, zarządca czasu;
//                          zarządca czasu (gracz wyznaczony przez MG): tylko x30 / x60 / x3600 / x86400 i pauza

declare(strict_types=1);

function instancja_opis(?string $kod): array
{
    if ($kod === null) return ['kod' => null, 'nazwa' => 'Gra właściwa'];
    $i = instancje_konfiguracja()[$kod] ?? [];
    return ['kod' => $kod, 'nazwa' => (string) ($i['nazwa'] ?? $kod)];
}

// Bieżący świat z zegarem (dla pulpitu i panelu MG).
function instancja_info(): array
{
    $kod = instancja_kod();
    $w = instancja_opis($kod);
    $z = zegar_swiata();
    $u = ja();
    $w['zegar'] = $z ? ['teraz' => $z['teraz'], 'tempo' => zegar_tempo($z), 'tempo_ustawione' => $z['tempo'],
        'wstrzymany' => $z['wstrzymany'], 'dogania' => $z['dogania'], 'dogonil' => $z['dogania'] && $z['teraz'] >= time(),
        'zarzadca' => $z['zarzadca'] ?? null, 'moge_sterowac' => zegar_moge_sterowac($u, $z), 'tempa_gracza' => ZEGAR_TEMPA_ZARZADCY] : null;
    return $w;
}

// Zarządca czasu (gracz wyznaczony przez MG) przełącza tylko między tymi tempami i pauzuje; MG — dowolnie.
const ZEGAR_TEMPA_ZARZADCY = [30, 60, 3600, 86400]; // pół minuty (domyślne, SQL 107), minuta, godzina i doba świata na sekundę

function zegar_moge_sterowac(?array $u, ?array $z): bool
{
    if (!$u || !$z) return false;
    if (($u['rola'] ?? '') === 'mg') return true;
    return ($z['zarzadca'] ?? null) !== null && mb_strtolower((string) $z['zarzadca']) === mb_strtolower((string) $u['login']);
}

function obsluz_instancje(string $akcja, bool $post): void
{
    switch ($akcja) {
        case 'instancje':
            $lista = [instancja_opis(null)];
            foreach (array_keys(instancje_konfiguracja()) as $kod) $lista[] = instancja_opis((string) $kod);
            odpowiedz(['instancje' => $lista, 'biezaca' => instancja_info()]);

        case 'instancja_wybierz':
            if (!$post) blad('Zła metoda.', 405);
            $kod = trim((string) (wejscie()['kod'] ?? ''));
            if ($kod !== '' && !isset(instancje_konfiguracja()[$kod])) blad('Nie ma takiego świata.', 404);
            setcookie(INSTANCJA_CIASTKO, $kod, ['expires' => $kod === '' ? time() - 3600 : time() + 365 * 86400, 'path' => '/',
                'httponly' => true, 'samesite' => 'Strict', 'secure' => !empty($_SERVER['HTTPS'])]);
            odpowiedz(['ok' => true, 'instancja' => instancja_opis($kod === '' ? null : $kod)]);

        case 'mg_zegar':
        case 'zegar_ustaw':
            // MG: tempo, pauza, doganianie i wyznaczenie zarządcy czasu. Zarządca: tylko tempa ZEGAR_TEMPA_ZARZADCY i pauza.
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $z = zegar_swiata();
            if (!$z) blad('Tego zegara nie da się przestawić.');
            $mg = ($u['rola'] ?? '') === 'mg';
            if (!zegar_moge_sterowac($u, $z)) blad('Tempem steruje centrala albo wyznaczony przez nią zarządca czasu.', 403);
            $w = wejscie();
            $tempo = array_key_exists('tempo', $w) ? (float) $w['tempo'] : $z['tempo'];
            if ($tempo <= 0 || $tempo > 100000) blad('Tempo musi być większe od zera (najwyżej 100 000).');
            if (!$mg && array_key_exists('tempo', $w) && !in_array((int) $tempo, ZEGAR_TEMPA_ZARZADCY, true)) {
                blad('Zarządca czasu przełącza tempo tylko na x' . implode(', x', ZEGAR_TEMPA_ZARZADCY) . '.');
            }
            $wstrzymany = array_key_exists('wstrzymany', $w) ? !empty($w['wstrzymany']) : $z['wstrzymany'];
            $dogania = $mg && array_key_exists('dogania', $w) ? !empty($w['dogania']) : $z['dogania'];
            if ($mg && array_key_exists('zarzadca', $w)) {
                if (empty($z['zarzadca_kolumna'])) blad('Brak aktualizacji SQL zarządcy czasu (SQL/016).');
                $login = trim((string) $w['zarzadca']);
                if ($login !== '' && !in_array(mb_strtolower($login), array_map(fn($x) => mb_strtolower((string) $x['login']), uzytkownicy()), true)) {
                    blad('Nie ma takiego konta: ' . $login);
                }
                polaczenie_bazy()->prepare('UPDATE instancja_zegar SET zarzadca_login = ? WHERE id = 1')->execute([$login === '' ? null : $login]);
                $z['zarzadca'] = $login === '' ? null : $login;
            }
            // Nowy punkt odniesienia: teraz realne ↔ bieżący czas świata (zegar nie skacze). Bez NOW() —
            // połączenie instancji ma SET timestamp na czas świata.
            $realny = time();
            $q = polaczenie_bazy()->prepare('UPDATE instancja_zegar SET realny_utc = ?, wirtualny_utc = ?, tempo = ?, wstrzymany = ?, dogania = ? WHERE id = 1');
            $q->execute([gmdate('Y-m-d H:i:s', $realny), gmdate('Y-m-d H:i:s', zegar_licz($z, $realny)), $tempo, $wstrzymany ? 1 : 0, $dogania ? 1 : 0]);
            $GLOBALS['zegar_swiata'] = ['realny' => $realny, 'wirtualny' => zegar_licz($z, $realny), 'tempo' => $tempo,
                'wstrzymany' => $wstrzymany, 'dogania' => $dogania, 'teraz' => $z['teraz'],
                'zarzadca' => $z['zarzadca'] ?? null, 'zarzadca_kolumna' => $z['zarzadca_kolumna'] ?? false];
            odpowiedz(['ok' => true, 'biezaca' => instancja_info()]);
    }
}
