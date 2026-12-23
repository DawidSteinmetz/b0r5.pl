<?php
// Kreator myśloodsiewni: gracz sam zakłada własną postać (strona silnik/kreator/, adres <strona>/kreator/).
// GET: katalog (umiejętności, nazwy pokoi, pisma) z silnik/szablony/kreator.json; GET ?adres=x: czy adres jest wolny.
// POST JSON: zakłada folder <strona>/<adres>/ z szablonów i od razu loguje właściciela (api/_konto.php).
// Ochrona: ukryte pole "www" (boty je wypełniają), najwyżej 3 nowe myśloodsiewnie z jednego adresu IP na dobę i 40 w ogóle.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
define('SILNIK', dirname(__DIR__));
define('STRONA', dirname(SILNIK));
require __DIR__ . '/_konto.php';

const KR_IP_DOBA = 3, KR_WSZYSTKIE_DOBA = 40;

function kr_odp($d, $kod = 200) { http_response_code($kod); echo json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); exit; }
function kr_blad($t, $pole = '', $kod = 400) { kr_odp(['ok' => false, 'tekst' => $t, 'pole' => $pole], $kod); }
function kr_json($p) { $j = json_decode((string)@file_get_contents($p), true); return is_array($j) ? $j : null; }
$KAT = kr_json(SILNIK . '/szablony/kreator.json') ?: kr_blad('Brak katalogu kreatora.', '', 500);

function kr_adres_blad($a, $KAT) {
    if (!preg_match('/^[a-z][a-z0-9-]{2,23}$/', $a) || substr($a, -1) === '-') return 'Adres: 3–24 znaki, małe litery bez ogonków, cyfry i myślnik, na początku litera.';
    if (in_array($a, $KAT['zastrzezone'] ?? [], true) || file_exists(STRONA . "/$a")) return 'Ten adres jest już zajęty.';
    return '';
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    if (isset($_GET['adres'])) { $b = kr_adres_blad((string)$_GET['adres'], $KAT); kr_odp(['wolny' => $b === '', 'tekst' => $b]); }
    unset($KAT['zastrzezone'], $KAT['_opis']);
    kr_odp($KAT);
}

if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) kr_blad('Zły format.');
$we = json_decode((string)file_get_contents('php://input'), true);
if (!is_array($we)) kr_blad('Zły format.');
if (!empty($we['www'])) kr_blad('Mgła nie przyjęła tej kartki.');           // pułapka na boty

// --- dane od gracza
$imie = konto_linia($we['imie'] ?? '', 40);
$kogo = konto_linia($we['kogo'] ?? '', 40) ?: $imie;
$komu = konto_linia($we['komu'] ?? '', 40) ?: $imie;
$nazwisko = konto_linia($we['nazwisko'] ?? '', 40);
$ona = ($we['plec'] ?? '') === 'ona';
$rok = (int)($we['rok'] ?? 1914);
$miasto = konto_linia($we['miasto'] ?? '', 40);
$adres = (string)($we['adres'] ?? '');
$haslo = (string)($we['haslo'] ?? '');
if ($imie === '') kr_blad('Jak ma na imię Twoja postać?', 'imie');
if ($rok < 1000 || $rok > 2100) kr_blad('Rok: od 1000 do 2100.', 'rok');
if (($b = kr_adres_blad($adres, $KAT)) !== '') kr_blad($b, 'adres');
if (mb_strlen($haslo) < 6) kr_blad('Hasło musi mieć co najmniej 6 znaków.', 'haslo');
$nazwa = konto_linia($we['nazwa'] ?? '', 80) ?: 'Myśloodsiewnia ' . $kogo;

$pisma = array_column($KAT['pisma'], null, 'id');
$pismo = $pisma[(string)($we['pismo'] ?? '')] ?? reset($pisma);

// pokoje: podstawa zawsze, a do tego po jednym na umiejętność; nazwa to indeks z listy "nazwy"
$wybrane = is_array($we['umiejetnosci'] ?? null) ? $we['umiejetnosci'] : [];
$pokoje = [];
$nazwy = $KAT['podstawa']['nazwy'];
$pokoje[] = ['szablon' => $KAT['podstawa']['pokoj'], 'n' => $nazwy[(int)($we['podstawa'] ?? 0)] ?? $nazwy[0]];
foreach ($KAT['umiejetnosci'] as $u) {
    if (!array_key_exists($u['id'], $wybrane)) continue;
    $pokoje[] = ['szablon' => $u['pokoj'], 'n' => $u['nazwy'][(int)$wybrane[$u['id']]] ?? $u['nazwy'][0]];
}

// --- limity zakładania
$kat_dane = SILNIK . '/_dane';
if (!is_dir($kat_dane)) @mkdir($kat_dane, 0775, true);
$h = fopen("$kat_dane/kreator.json", 'c+');
if (!$h) kr_blad('Kreator chwilowo nie działa.', '', 500);
flock($h, LOCK_EX);
$log = json_decode(stream_get_contents($h), true) ?: [];
$log = array_values(array_filter($log, function ($z) { return ($z['ts'] ?? 0) > time() - 86400; }));
$ip = substr(sha1(($_SERVER['REMOTE_ADDR'] ?? '') . 'myslodsiewnia'), 0, 10);
if (count(array_filter($log, function ($z) use ($ip) { return $z['ip'] === $ip; })) >= KR_IP_DOBA) kr_blad('Z tego miejsca założono dziś już dość myśloodsiewni. Wróć jutro.', '', 429);
if (count($log) >= KR_WSZYSTKIE_DOBA) kr_blad('Mgła jest dziś zmęczona. Wróć jutro.', '', 429);

// --- budowa: najpierw w folderze tymczasowym, a na końcu jedno przemianowanie (adres nie zostanie w połowie)
function kr_kopiuj($z, $do) {
    @mkdir($do, 0775, true);
    foreach (scandir($z) as $f) {
        if ($f === '.' || $f === '..' || $f === 'README.md') continue;
        if (is_dir("$z/$f")) kr_kopiuj("$z/$f", "$do/$f"); else copy("$z/$f", "$do/$f");
    }
}
function kr_usun($k) {
    if (!is_dir($k)) return;
    foreach (scandir($k) as $f) { if ($f === '.' || $f === '..') continue; is_dir("$k/$f") ? kr_usun("$k/$f") : @unlink("$k/$f"); }
    @rmdir($k);
}
// Słowa postaci (imię, "kupiłam", Kuchnia: garnek i spiżarnia) od razu w kartkach pokoi; teksty mechanik podmienia silnik w locie.
function kr_slowa_w_kartkach($kat, $slowa) {
    uksort($slowa, function ($a, $b) { return mb_strlen($b) <=> mb_strlen($a); });
    $re = '/(?<![\p{L}\p{N}])(' . implode('|', array_map(function ($k) { return preg_quote($k, '/'); }, array_keys($slowa))) . ')(?![\p{L}\p{N}])/u';
    foreach (glob("$kat/*/*.md") ?: [] as $f) {
        $t = preg_replace_callback($re, function ($m) use ($slowa) { return $slowa[$m[1]]; }, (string)file_get_contents($f));
        if ($t !== null) file_put_contents($f, $t);
    }
}
$tmp = STRONA . '/_nowa_' . bin2hex(random_bytes(4));
try {
    kr_kopiuj(SILNIK . '/szablony/postac', $tmp);
    @mkdir("$tmp/radio", 0775);

    // słowa mechanik: Henryk -> imię postaci w trzech przypadkach, a dla postaci kobiecej formy czasowników
    $slowa = ['_opis' => 'Mechaniki z silnika mówią słowami Henryka; tu są słowa tej postaci. Lista słów: silnik/README.md.'];
    if ($imie !== 'Henryk') $slowa += ['Henryk' => $imie, 'Henryka' => $kogo, 'Henrykowi' => $komu];
    if ($ona) $slowa += $KAT['plec']['ona'];

    $f = $pismo;
    $css = "/* Pismo postaci ($f[nazwa]): kroje tekstu, tytułów i ręki we wszystkich pokojach. Bez internetu zostaje Georgia. */\n"
        . "@import url('https://fonts.googleapis.com/css2?$f[import]&display=swap');\n:root{\n"
        . "  --pismo-tekst:'$f[tekst]',Georgia,\"Times New Roman\",serif;\n"
        . "  --pismo-tytul:'$f[tytul]',Georgia,\"Times New Roman\",serif;\n  --pismo-tytul-waga:$f[waga];\n"
        . "  --pismo-reka:'$f[reka]',Georgia,\"Times New Roman\",serif;\n  --pismo-reka-skala:$f[skala];\n}\n";
    file_put_contents("$tmp/pismo.css", $css);

    foreach ($pokoje as $i => $r) {
        $id = $r['szablon']; $n = $r['n'];
        kr_kopiuj(SILNIK . "/szablony/pokoje/$id", "$tmp/$id");
        $pj = kr_json("$tmp/$id/pokoj.json") ?: [];
        $pj['nazwa'] = $n['nazwa']; $pj['gdzie'] = $n['gdzie']; $pj['opis'] = $n['opis'];
        if (!empty($n['ikona'])) $pj['ikona'] = $n['ikona'];
        if (!empty($n['slowa'])) $slowa += $n['slowa'];     // słowa nazwy (Kuchnia: garnek, spiżarnia) dla całej postaci
        $pj['kolejnosc'] = $i + 1;
        konto_json_zapisz("$tmp/$id/pokoj.json", $pj);
        if (!empty($n['plan']) && is_file("$tmp/$id/_logika/tabele/ogrod.json")) {
            $o = kr_json("$tmp/$id/_logika/tabele/ogrod.json");
            $o['plan'] = $n['plan'];
            konto_json_zapisz("$tmp/$id/_logika/tabele/ogrod.json", $o);
        }
    }
    $p = kr_json("$tmp/postac.json") ?: [];
    $p = array_merge($p, ['nazwa' => $nazwa, 'postac' => trim("$imie $nazwisko"), 'rok' => $rok]);
    if ($miasto !== '') $p['miasto'] = $miasto;
    $p['slowa'] = $slowa;
    $p['utworzono'] = date('c');
    konto_json_zapisz("$tmp/postac.json", $p);
    if (count($slowa) > 1) foreach ($pokoje as $r) kr_slowa_w_kartkach("$tmp/$r[szablon]", array_diff_key($slowa, ['_opis' => 1]));
    if (!konto_ustaw_haslo($haslo, $tmp)) throw new Exception('hasło');
    if (file_exists(STRONA . "/$adres") || !@rename($tmp, STRONA . "/$adres")) throw new Exception('adres');
} catch (Throwable $e) {
    kr_usun($tmp);
    kr_blad($e->getMessage() === 'adres' ? 'Ten adres właśnie ktoś zajął.' : 'Nie udało się zbudować myśloodsiewni.', '', 500);
}
$log[] = ['ts' => time(), 'ip' => $ip, 'adres' => $adres];
ftruncate($h, 0); rewind($h); fwrite($h, json_encode($log)); fflush($h); flock($h, LOCK_UN); fclose($h);

konto_zaloguj(STRONA . "/$adres");
kr_odp(['ok' => true, 'adres' => $adres, 'tekst' => 'Myśloodsiewnia gotowa.']);
