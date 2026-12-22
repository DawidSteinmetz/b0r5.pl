<?php
// Dane do narzedzia/testy/api_wszystko.mjs: konta test_mg i test_gracz, firma gracza z gotówką, statkami i trasą.
// TYLKO lokalna baza testowa (127.0.0.1). Uruchomienie: php przygotuj.php [świat], np. php przygotuj.php i1
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$swiat = (string) ($argv[1] ?? '');
if ($swiat !== '') $_COOKIE['dp_instancja'] = $swiat;
const HOLOLINK_TRYB_CRON = true;
require __DIR__ . '/../../api/index.php';
$dsn = (string) (konfiguracja_bazy()['dsn'] ?? '');
if (!str_contains($dsn, 'host=127.0.0.1')) exit("To nie jest lokalna baza.\n");
$GLOBALS['blad_wyjatkiem'] = true;

foreach ([['test_mg', 'mg'], ['test_gracz', 'gracz']] as [$login, $rola]) {
    zmien('uzytkownicy', function (&$us) use ($login, $rola) {
        foreach ($us as $x) if ($x['login'] === $login) return;
        $us[] = ['id' => id(), 'login' => $login, 'hash' => password_hash('test-lokalny', PASSWORD_DEFAULT), 'rola' => $rola, 'postac' => $login,
            'frakcja' => 'Imperium', 'oddzial' => '', 'ranga' => '', 'poziom' => 3, 'premium' => true]; // premium: bez limitu zapytań
    });
}
$gracz = array_values(array_filter(uzytkownicy(), fn($x) => $x['login'] === 'test_gracz'))[0];
$firmy = ttd_moje_firmy($gracz);
if (!$firmy) {
    $flota = [];
    foreach (array_slice(array_filter(ttd_klasy(), fn($k) => empty($k['wycofany']) && $k['od_roku'] <= ttd_rok()), 0, 3, true) as $kod => $k) $flota[] = ttd_statek_nowy((string) $kod, 'Próba ' . $kod, 'Corellia', 50000, czas_teraz());
    zmien('firmy', function (&$w) use ($gracz, $flota) {
        $w['firmy'][] = ['id' => id(), 'nazwa' => 'Firma Próbna', 'profil' => 'transport', 'czlonkowie' => [['uid' => $gracz['id'], 'rola' => 'wlasciciel']],
            'dane' => array_merge(firma_dane_puste('transport'), ['flota' => $flota, 'ttd' => ['zalozyciel' => $gracz['id'], 'zalozono' => czas_teraz(), 'siedziba' => 'Corellia', 'kredyt' => 0, 'skala' => TTD_SKALA]])];
    }, firmy_puste());
    $firmy = ttd_moje_firmy($gracz);
}
$fid = (string) array_key_first($firmy);
if (!bank_ksiega()) { gosp_wymagaj('ksiega'); ksiega_otworz(array_values(array_filter(uzytkownicy(), fn($x) => $x['login'] === 'test_mg'))[0], 'test'); bank_ksiega(true); }
bank_zmien(fn(&$bank) => bank_uznaj($bank, 'f:' . $fid, 50000000, 'Próba', 'Kapitał próbny', bank_wlasciciele(), ['swiat' => 'mg', 'rodzaj' => 'kapital']));
$plik = DANE . '/test_stan.json';
$stan = json_decode((string) @file_get_contents($plik), true) ?: [];
$flota = $firmy[$fid]['dane']['flota'];
$stan[$swiat ?: 'gra'] = ['firma' => $fid, 'gracz' => $gracz['id'], 'statek' => $flota[0]['id'], 'statki' => array_column($flota, 'id'), 'klasa' => $flota[0]['klasa'], 'trasa' => 1];
file_put_contents($plik, json_encode($stan));
echo json_encode($stan[$swiat ?: 'gra']), ' księga: ', bank_ksiega() ? 'tak' : 'nie', ' czas świata: ', gmdate('Y-m-d H:i', czas_teraz()), "\n";
