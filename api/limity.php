<?php
// POZIOMY ŁĄCZA (6|12|16): ile zapytań na minutę węzeł przyjmuje od kogo.
//  • gość (bez logowania) — najmniej: publiczna mapa i panel z pamięci (odpowiedz_publiczna, 5 min),
//  • gracz — wolniej, ale do gry wystarcza; jego klient sam odświeża dwa razy rzadziej (js/rdzen/api.js: odstep),
//  • premium (konto z flagą od MG) i MG — bez limitu, pełna prędkość odświeżania.
// Test obciążenia 6|12|16: hosting obsługuje ok. 15–35 zapytań PHP na sekundę dla całej gry. Nadmiar odrzucamy
// od razu kodem 429, zanim zajmie proces PHP — czekanie (sleep) trzymałoby proces i dławiło wszystkich.

declare(strict_types=1);

// Kubełek żetonów: „minuta” — ile zapytań na minutę stale, „seria” — ile naraz (otwarcie mapy to kilkanaście zapytań).
const LACZE_LIMITY = [
    'gosc'  => ['minuta' => 30, 'seria' => 20],
    'gracz' => ['minuta' => 90, 'seria' => 40],
];
// Zawsze przepuszczane: stan konta i logowanie (żeby gość mógł się zalogować, a gracz zobaczyć swój poziom).
// Także wybór świata: bez listy światów gracz nie wróci do swojej instancji.
const LACZE_BEZ_LIMITU = ['stan', 'zaloguj', 'wyloguj', 'zaproszenie_aktywuj', 'konto_zaloz', 'instancje', 'instancja_wybierz'];
// Ile dłużej żyje wspólna pamięć odpowiedzi publicznych (sekundy prawdziwego czasu).
const LACZE_PAMIEC_PUBLICZNA_S = 300;

function lacze_poziom(?array $u): string
{
    if (!$u) return 'gosc';
    if (($u['rola'] ?? '') === 'mg' || !empty($u['premium'])) return 'premium';
    return 'gracz';
}

// Adres gościa. Za pośrednikiem hostingu REMOTE_ADDR bywa adresem pośrednika (wtedy wszyscy goście mieliby jeden
// kubełek) — ostatni wpis X-Forwarded-For dopisuje pośrednik, więc to adres, z którego do niego przyszło zapytanie.
function lacze_adres(): string
{
    $xff = (string) ($_SERVER['HTTP_X_FORWARDED_FOR'] ?? '');
    if ($xff !== '') {
        $czesci = array_map('trim', explode(',', $xff));
        $ostatni = (string) end($czesci);
        if (filter_var($ostatni, FILTER_VALIDATE_IP)) return $ostatni;
    }
    return (string) ($_SERVER['REMOTE_ADDR'] ?? '?');
}

// Zabiera jeden żeton z kubełka w api/dane/limity/. Zwraca 0, gdy wolno, albo liczbę sekund do ponowienia.
function lacze_zeton(string $klucz, array $limit): int
{
    $kat = DANE . '/limity';
    if (!is_dir($kat)) @mkdir($kat, 0775, true);
    if (mt_rand(1, 500) === 1) {
        // Sprzątanie: kubełki nieużywane od godziny są i tak pełne — plik nie jest potrzebny.
        foreach ((array) glob($kat . '/*.php') as $stary) if (@filemtime($stary) < time() - 3600) @unlink($stary);
    }
    $f = @fopen($kat . '/' . sha1($klucz) . '.php', 'c+');
    if (!$f) return 0; // bez zapisu w api/dane nie blokujemy gry
    try {
        flock($f, LOCK_EX);
        $tekst = (string) stream_get_contents($f);
        $stan = str_starts_with($tekst, STRAZNIK) ? json_decode(substr($tekst, strlen(STRAZNIK)), true) : null;
        $teraz = microtime(true);
        $tempo = $limit['minuta'] / 60; // żetonów na sekundę
        $zetony = is_array($stan) && count($stan) === 2
            ? min((float) $limit['seria'], (float) $stan[0] + max(0.0, $teraz - (float) $stan[1]) * $tempo)
            : (float) $limit['seria'];
        $wolno = $zetony >= 1;
        if ($wolno) $zetony -= 1;
        ftruncate($f, 0);
        rewind($f);
        fwrite($f, STRAZNIK . json_encode([round($zetony, 3), $teraz]));
        return $wolno ? 0 : max(1, (int) ceil((1 - $zetony) / $tempo));
    } finally {
        flock($f, LOCK_UN);
        fclose($f);
    }
}

// Wołane przed obsługą każdej akcji. Nagłówek X-Lacze mówi przeglądarce, jak często ma odświeżać w tle.
function lacze_pilnuj(string $akcja): void
{
    $u = ja();
    $poziom = lacze_poziom($u);
    if (!headers_sent()) header('X-Lacze: ' . $poziom);
    if (in_array($akcja, LACZE_BEZ_LIMITU, true) || !isset(LACZE_LIMITY[$poziom])) return;
    $za = lacze_zeton($u ? 'u:' . $u['id'] : 'ip:' . lacze_adres(), LACZE_LIMITY[$poziom]);
    if ($za === 0) return;
    // Odmowa bez odpowiedz(): ta nie liczy filtra planet ani zegara świata — odmowa ma kosztować jak najmniej.
    while (ob_get_level()) ob_end_clean();
    if (!headers_sent()) {
        http_response_code(429);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        header('Retry-After: ' . $za);
    }
    $kto = $poziom === 'gosc' ? 'Łącze gościnne' : 'Łącze standardowe';
    echo json_encode(['blad' => "{$kto} holonetu jest przeciążone. Spróbuj ponownie za {$za} s.", 'ponow_za' => $za, 'lacze' => $poziom], JSON_UNESCAPED_UNICODE);
    exit;
}
