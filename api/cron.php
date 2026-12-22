<?php
// POSTĘP ŚWIATA BEZ GRACZY. Rozliczenia (kursy TTD, misje wywiadu, giełda, ruch flot, patrole, starcia)
// liczą się dotąd tylko przy odczytach graczy, więc przy tempie x60–x3600 i pustym serwerze zaległości rosną,
// a pierwszy gracz po przerwie czeka na długie nadrabianie. Ten plik robi te same kroki z harmonogramu hostingu.
// Odczyty graczy dalej rozliczają jak dotąd — cron tylko nie pozwala zaległościom urosnąć.
//
// Wywołanie (jeden świat na wywołanie; bez parametru — gra właściwa):
//   CLI:  php api/cron.php            php api/cron.php i1
//   WWW:  https://…/api/cron.php?klucz=KLUCZ            …&swiat=i1
// Przez WWW działa tylko z kluczem 'cron_klucz' z api/konfiguracja-bazy.php (poza repo). Bez klucza w konfiguracji
// wywołanie przez WWW jest zablokowane. Proponowany harmonogram: co 1–5 minut dla każdego świata.

declare(strict_types=1);

const HOLOLINK_TRYB_CRON = true;

$cli = PHP_SAPI === 'cli';
$swiat = $cli ? (string) ($argv[1] ?? '') : (string) ($_GET['swiat'] ?? '');
if ($swiat !== '' && !preg_match('/^[a-z0-9_]{1,32}$/', $swiat)) { http_response_code(400); exit("Zły kod świata.\n"); }
// Świat wybiera ciasteczko instancji (api/polaczenie.php); ustawiamy je, zanim cokolwiek otworzy bazę.
if ($swiat !== '') $_COOKIE['dp_instancja'] = $swiat; else unset($_COOKIE['dp_instancja']);

require __DIR__ . '/index.php';

if (!$cli) {
    $klucz = (string) (konfiguracja_bazy()['cron_klucz'] ?? '');
    if ($klucz === '' || !hash_equals($klucz, (string) ($_GET['klucz'] ?? ''))) {
        while (ob_get_level()) ob_end_clean();
        http_response_code(403);
        exit("Brak dostępu.\n");
    }
}
if ($swiat !== '' && instancja_kod() !== $swiat) {
    while (ob_get_level()) ob_end_clean();
    http_response_code(404);
    exit("Nie ma świata „{$swiat}” w konfiguracji.\n");
}

// Jeden krok naraz na świat: równoległe wywołania crona (zbyt częsty harmonogram) nie nakładają się.
$blokada = @fopen(DANE . '/cron_' . (instancja_kod() ?? 'gra') . '.lock', 'c');
if ($blokada && !flock($blokada, LOCK_EX | LOCK_NB)) {
    while (ob_get_level()) ob_end_clean();
    exit("Poprzedni przebieg jeszcze trwa.\n");
}

// Kroki w kolejności: ruch flot (w nim patrole, starcia, loty nad planetą, lot ręczny), transport, wywiad, giełda, firmy spółek.
// Każdy osobno: błąd jednego trafia do dziennika i nie zatrzymuje pozostałych. blad() rzuca wyjątek zamiast exit.
$kroki = [
    // Dawne dokumenty JSON z datapad_dane do tabel (api/dane_sql.php). Po migracji 146 tabeli już nie ma — nic nie robi.
    'dane' => fn() => dsql_przenies_wszystko(polaczenie_bazy()),
    'floty' => fn() => floty_aktualizuj_ruch(),
    'ttd' => fn() => (function_exists('ttd_dostepna') && ttd_dostepna() && ttd_etap2()) ? ttd_rozlicz() : null,
    // Economy 2.0 (api/gosp_rdzen.php, migracja 168): po transporcie, przed resztą. Zwraca opis wyniku dla panelu MG.
    'gosp' => fn() => gosp_wynik_opis(gosp_rozlicz_odczyt(null)),
    // Księga bankowa (api/ksiega.php): zaległe dochody stałe, archiwum, raz na dobę realną test spójności T1.
    'ksiega' => function () { gosp_wymagaj('ksiega'); return ksiega_krok(); },
    'wywiad' => fn() => wywiad_rozlicz(),
    'gielda' => fn() => gielda_dociagnij(),
    'redakcja' => function () {
        require_once __DIR__ . '/holonet_redakcja.php';
        hn_aktualizuj(polaczenie_bazy(), czas_teraz());
    },
    'spolki' => fn() => firmy_npc_uzgodnij(),
    // Pamięć NPC: rozmywanie zapisów rozmów z czasem gry (api/npc_rozmycie.php, SQL 085).
    'npc' => function () { require_once __DIR__ . '/npc_rozmycie.php'; return npc_rozmyj(polaczenie_bazy()); },
];
gosp_wymagaj('gosp_rdzen'); // moduł spoza listy require: krok gosp i zapis kroków w swiat_kroki (panel MG → Gospodarka)
$GLOBALS['blad_wyjatkiem'] = true;
$raport = [];
foreach ($kroki as $nazwa => $krok) {
    $t = microtime(true);
    try {
        $w = $krok();
        $ms = (microtime(true) - $t) * 1000;
        $raport[] = sprintf('%-7s ok   %6.0f ms', $nazwa, $ms);
        gosp_krok_zapisz('cron:' . $nazwa, $ms, in_array($nazwa, ['gosp', 'ksiega'], true) ? (string) $w : 'ok');
    } catch (Throwable $e) {
        $db = null;
        try { $db = polaczenie_bazy(); } catch (Throwable $e2) {}
        if ($db && $db->inTransaction()) $db->rollBack();
        dziennik_bledow("cron {$nazwa}: " . get_class($e) . ': ' . $e->getMessage());
        $ms = (microtime(true) - $t) * 1000;
        $raport[] = sprintf('%-7s BŁĄD %6.0f ms  %s', $nazwa, $ms, $e->getMessage());
        gosp_krok_zapisz('cron:' . $nazwa, $ms, 'BŁĄD: ' . $e->getMessage());
    }
}
$GLOBALS['blad_wyjatkiem'] = false;
if ($blokada) { flock($blokada, LOCK_UN); fclose($blokada); }

while (ob_get_level()) ob_end_clean();
if (!$cli && !headers_sent()) header('Content-Type: text/plain; charset=utf-8');
echo 'Świat: ' . (instancja_kod() ?? 'gra') . ' · ' . date('Y-m-d H:i:s') . "\n" . implode("\n", $raport) . "\n";
