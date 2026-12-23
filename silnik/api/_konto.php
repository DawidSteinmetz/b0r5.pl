<?php
// Właściciel myśloodsiewni: hasło i znak zalogowania. Wymaga KORZEN (z _baza.php albo ustawionego przez kreator).
// Hasło leży w <postać>/_dane/wlasciciel.json jako PBKDF2-SHA256 (ten sam zapis umie silnik/narzedzia/haslo.py).
// Postać bez tego pliku nie ma właściciela: nikt się do niej nie zaloguje (tak jest z pokazowymi, dopóki nie ustawisz hasła).
// Zalogowanie to podpisane ciasteczko wl_<postać> (bez sesji PHP, więc nie wygasa po kwadransie bezczynności):
// postać|ważność|podpis HMAC tajnym kluczem silnika i odciskiem hasła. Zmiana hasła unieważnia wszystkie ciasteczka.

const KONTO_DNI = 60;          // tyle dni pamięta się zalogowanie
const KONTO_ITER = 120000;     // iteracje PBKDF2

function konto_plik($korzen = null) { return ($korzen ?? KORZEN) . '/_dane/wlasciciel.json'; }
function konto_dane($korzen = null) {
    $t = @file_get_contents(konto_plik($korzen));
    $j = $t === false ? null : json_decode($t, true);
    return is_array($j) && !empty($j['hash']) && !empty($j['sol']) ? $j : null;
}
function konto_hash($haslo, $sol, $iter) { return hash_pbkdf2('sha256', (string)$haslo, (string)$sol, (int)$iter, 64); }
function konto_ustaw_haslo($haslo, $korzen = null) {
    $kat = dirname(konto_plik($korzen));
    if (!is_dir($kat)) @mkdir($kat, 0775, true);
    $sol = bin2hex(random_bytes(16));
    $d = ['alg' => 'pbkdf2-sha256', 'iter' => KONTO_ITER, 'sol' => $sol, 'hash' => konto_hash($haslo, $sol, KONTO_ITER), 'zmienione' => date('c')];
    return @file_put_contents(konto_plik($korzen), json_encode($d, JSON_PRETTY_PRINT) . "\n", LOCK_EX) !== false;
}
function konto_sprawdz($haslo, $korzen = null) {
    $d = konto_dane($korzen);
    return $d && hash_equals($d['hash'], konto_hash($haslo, $d['sol'], $d['iter'] ?? KONTO_ITER));
}

// Tajny klucz silnika do podpisywania ciasteczek: tworzy się sam przy pierwszym użyciu.
function konto_sekret() {
    $kat = dirname(__DIR__) . '/_dane';
    $p = "$kat/sekret.txt";
    $s = @file_get_contents($p);
    if ($s !== false && strlen(trim($s)) >= 32) return trim($s);
    if (!is_dir($kat)) @mkdir($kat, 0775, true);
    $s = bin2hex(random_bytes(32));
    @file_put_contents($p, $s, LOCK_EX);
    return $s;
}
function konto_postac($korzen = null) { return basename($korzen ?? KORZEN); }
function konto_podpis($postac, $do, $korzen = null) {
    $d = konto_dane($korzen);
    return hash_hmac('sha256', "$postac|$do|" . ($d ? substr($d['hash'], 0, 16) : ''), konto_sekret());
}
function konto_ciastko($postac, $wartosc, $do) {
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    setcookie('wl_' . $postac, $wartosc, ['expires' => $do, 'path' => '/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Lax']);
}
function konto_zaloguj($korzen = null) {
    $p = konto_postac($korzen); $do = time() + KONTO_DNI * 86400;
    konto_ciastko($p, "$do." . konto_podpis($p, $do, $korzen), $do);
}
function konto_wyloguj($korzen = null) { konto_ciastko(konto_postac($korzen), '', time() - 3600); }
function konto_zalogowany($korzen = null) {
    $p = konto_postac($korzen);
    if (!konto_dane($korzen)) return false;
    $c = (string)($_COOKIE['wl_' . $p] ?? '');
    if (!preg_match('/^(\d+)\.([0-9a-f]{64})$/', $c, $m) || (int)$m[1] < time()) return false;
    return hash_equals(konto_podpis($p, $m[1], $korzen), $m[2]);
}

// Polskie litery na łacińskie: do adresów folderów i nazw plików.
function konto_slug($t, $max = 40) {
    $t = mb_strtolower((string)$t, 'UTF-8');
    $t = strtr($t, ['ą' => 'a', 'ć' => 'c', 'ę' => 'e', 'ł' => 'l', 'ń' => 'n', 'ó' => 'o', 'ś' => 's', 'ź' => 'z', 'ż' => 'z']);
    $t = preg_replace('/[^a-z0-9]+/', '-', $t);
    return substr(trim($t, '-'), 0, $max);
}
// Tekst od gracza: bez znaków sterujących, przycięty.
function konto_tekst($t, $max) {
    $t = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', str_replace("\r", '', (string)$t));
    return mb_substr(trim((string)$t), 0, $max, 'UTF-8');
}
function konto_linia($t, $max) { return konto_tekst(preg_replace('/\s+/u', ' ', (string)$t), $max); }
function konto_json_zapisz($p, $d) {
    return @file_put_contents($p, json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT) . "\n", LOCK_EX) !== false;
}
