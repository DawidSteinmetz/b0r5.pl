<?php
// INSTANCJE: równoległe światy na tym samym kodzie i tych samych mechanikach.
//
// Instancja to osobna baza (konfiguracja-bazy.php → 'instancje') z własnym zegarem (tabela instancja_zegar,
// migracja 100). Gracz wybiera świat przełącznikiem — ciasteczko dp_instancja; konta są wspólne.
// Jedyna różnica w mechanice między grą właściwą a instancją to aktualny czas i tempo.
//
//   ?a=instancje           GET  — lista światów, bieżący świat i jego zegar
//   ?a=instancja_wybierz   POST {kod} — przełącza świat (kod pusty = gra właściwa)
//   ?a=mg_zegar            POST {tempo?, wstrzymany?, dogania?} — MG: tempo i pauza bieżącej instancji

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
    $w['zegar'] = $z ? ['teraz' => $z['teraz'], 'tempo' => zegar_tempo($z), 'tempo_ustawione' => $z['tempo'],
        'wstrzymany' => $z['wstrzymany'], 'dogania' => $z['dogania'], 'dogonil' => $z['dogania'] && $z['teraz'] >= time()] : null;
    return $w;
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
            if (!$post) blad('Zła metoda.', 405);
            wymagaj_mg();
            $z = zegar_swiata();
            if (!$z) blad('Gra właściwa płynie z czasem realnym — zegar ma tylko instancja.');
            $w = wejscie();
            $tempo = array_key_exists('tempo', $w) ? (float) $w['tempo'] : $z['tempo'];
            if ($tempo <= 0 || $tempo > 100000) blad('Tempo musi być większe od zera (najwyżej 100 000).');
            $wstrzymany = array_key_exists('wstrzymany', $w) ? !empty($w['wstrzymany']) : $z['wstrzymany'];
            $dogania = array_key_exists('dogania', $w) ? !empty($w['dogania']) : $z['dogania'];
            // Nowy punkt odniesienia: teraz realne ↔ bieżący czas świata (zegar nie skacze). Bez NOW() —
            // połączenie instancji ma SET timestamp na czas świata.
            $realny = time();
            $q = polaczenie_bazy()->prepare('UPDATE instancja_zegar SET realny_utc = ?, wirtualny_utc = ?, tempo = ?, wstrzymany = ?, dogania = ? WHERE id = 1');
            $q->execute([gmdate('Y-m-d H:i:s', $realny), gmdate('Y-m-d H:i:s', zegar_licz($z, $realny)), $tempo, $wstrzymany ? 1 : 0, $dogania ? 1 : 0]);
            $GLOBALS['zegar_swiata'] = ['realny' => $realny, 'wirtualny' => zegar_licz($z, $realny), 'tempo' => $tempo,
                'wstrzymany' => $wstrzymany, 'dogania' => $dogania, 'teraz' => $z['teraz']];
            odpowiedz(['ok' => true, 'biezaca' => instancja_info()]);
    }
}
