<?php
// Pióro właściciela: logowanie i pisanie w myśloodsiewni z przeglądarki (?postac=<folder>).
// GET: {wlasciciel, ma_haslo}. POST JSON {akcja, ...}:
//   zaloguj {haslo} · wyloguj · haslo {stare, nowe}
//   kartka {kid?, pokoj, tresc}  nowa kartka w pierwszym folderze przedmiotów pokoju albo poprawka istniejącej (kid)
//   wyrzuc {kid}                 usuwa kartkę (tylko przedmioty i książki)
//   pokoj {pokoj?, nazwa, gdzie, opis}  nowy pokój (bez pokoj) albo zmiana nazwy i opisu
//   postac {nazwa}               nazwa myśloodsiewni
// Wszystko poza zaloguj wymaga ciasteczka właściciela (api/_konto.php).
require __DIR__ . '/_baza.php';
require __DIR__ . '/_konto.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

const WL_MAX_KARTKA = 20000, WL_MAX_POKOI = 24, WL_MAX_KARTEK = 400;
const WL_IKONA = '<path d="M30 88V22a6 6 0 0 1 6-6h28a6 6 0 0 1 6 6v66M22 88h56"/><circle cx="60" cy="54" r="2.5"/>';

function wl_odp($d, $kod = 200) { http_response_code($kod); echo json_encode($d, JSON_UNESCAPED_UNICODE); exit; }
function wl_blad($t, $kod = 400) { wl_odp(['ok' => false, 'tekst' => $t], $kod); }

if ($_SERVER['REQUEST_METHOD'] !== 'POST') wl_odp(['wlasciciel' => konto_zalogowany(), 'ma_haslo' => konto_dane() !== null]);

if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) wl_blad('Zły format.');
$we = json_decode((string)file_get_contents('php://input'), true);
if (!is_array($we)) wl_blad('Zły format.');
$akcja = (string)($we['akcja'] ?? '');

if ($akcja === 'zaloguj') {
    if (!konto_dane()) wl_blad('Ta myśloodsiewnia nie ma jeszcze właściciela.');
    $q = baza()->prepare("SELECT COUNT(*) FROM zdarzenia WHERE typ='zle_haslo' AND ip=? AND ts>?");
    $q->execute([ip_hash(), time() - 900]);
    if ((int)$q->fetchColumn() >= 6) wl_blad('Pióro nie słucha. Spróbuj za kwadrans.', 429);
    if (!konto_sprawdz((string)($we['haslo'] ?? ''))) { dodaj_zdarzenie('zle_haslo'); wl_blad('To nie to hasło.'); }
    konto_zaloguj();
    wl_odp(['ok' => true, 'tekst' => 'Pióro jest Twoje.']);
}
if ($akcja === 'wyloguj') { konto_wyloguj(); wl_odp(['ok' => true, 'tekst' => 'Pióro odłożone.']); }

if (!konto_zalogowany()) wl_blad('Pióro słucha tylko właściciela.', 403);

// pokój tej postaci (bez "_" na początku) albo błąd
function wl_pokoj($id) {
    $id = (string)$id;
    if (!bezpieczne($id) || $id[0] === '_' || !is_file(KORZEN . "/$id/pokoj.json")) wl_blad('Nie ma takiego pokoju.');
    return $id;
}
function wl_foldery($p) {
    return (isset($p['foldery']) && is_array($p['foldery']) && count($p['foldery'])) ? $p['foldery'] : [['nazwa' => 'przedmioty', 'rodzaj' => 'przedmiot']];
}
// rodzaj folderu elementu "pokoj/folder/plik" według pokoj.json
function wl_rodzaj($kid) {
    [$pid, $fol] = explode('/', $kid);
    foreach (wl_foldery(pokoj_dane($pid)) as $f) if (($f['nazwa'] ?? '') === $fol) return (string)($f['rodzaj'] ?? 'przedmiot');
    return null;
}
function wl_tytul($tresc) { return preg_match('/^\s*#\s+(.+)$/mu', $tresc, $m) ? trim($m[1]) : ''; }

switch ($akcja) {
case 'haslo':
    if (!konto_sprawdz((string)($we['stare'] ?? ''))) wl_blad('Stare hasło się nie zgadza.');
    $nowe = (string)($we['nowe'] ?? '');
    if (mb_strlen($nowe) < 6) wl_blad('Nowe hasło musi mieć co najmniej 6 znaków.');
    if (!konto_ustaw_haslo($nowe)) wl_blad('Nie udało się zapisać hasła.', 500);
    konto_zaloguj();
    wl_odp(['ok' => true, 'tekst' => 'Hasło zmienione.']);

case 'kartka':
    $tresc = konto_tekst($we['tresc'] ?? '', WL_MAX_KARTKA);
    $tytul = wl_tytul($tresc);
    if ($tytul === '') {
        $pierwsza = trim(strtok($tresc, "\n") ?: '');
        if ($pierwsza === '') wl_blad('Kartka jest pusta.');
        $tytul = mb_substr($pierwsza, 0, 60);
        $tresc = "# $tytul\n\n" . trim(mb_substr($tresc, mb_strlen($pierwsza)));
    }
    $tresc = rtrim($tresc) . "\n";
    if (!empty($we['kid'])) {                                   // poprawka istniejącej kartki
        $kid = (string)$we['kid'];
        $plik = sciezka_elementu($kid);
        if (!$plik || !is_file(KORZEN . '/' . explode('/', $kid)[0] . '/pokoj.json')) wl_blad('Nie ma takiej kartki.');
        if (@file_put_contents($plik, $tresc, LOCK_EX) === false) wl_blad('Nie udało się zapisać.', 500);
        dodaj_zdarzenie('pioro', $kid, '', ['co' => 'poprawka']);
        wl_odp(['ok' => true, 'tekst' => 'Poprawione.', 'kid' => $kid, 'tytul' => $tytul]);
    }
    $pid = wl_pokoj($we['pokoj'] ?? '');
    if (count(glob(KORZEN . '/*/*/*.md') ?: []) >= WL_MAX_KARTEK) wl_blad('W myśloodsiewni nie zmieści się więcej kartek.');
    $fol = null;
    foreach (wl_foldery(pokoj_dane($pid)) as $f) {
        if (($f['rodzaj'] ?? 'przedmiot') === 'przedmiot' && bezpieczne($f['nazwa'] ?? '') && $f['nazwa'][0] !== '_') { $fol = $f['nazwa']; break; }
    }
    if ($fol === null) wl_blad('W tym pokoju nie ma gdzie położyć kartki.');
    $kat = KORZEN . "/$pid/$fol";
    if (!is_dir($kat)) @mkdir($kat, 0775, true);
    $nr = 0;                                                   // numer po ostatniej kartce, z pominięciem listów (8xx)
    foreach (glob("$kat/*.md") ?: [] as $f) { $n = (int)basename($f); if ($n < 800 || $n > 899) $nr = max($nr, $n); }
    $nr = $nr + 1 >= 800 && $nr < 900 ? 900 : $nr + 1;
    $slug = konto_slug($tytul) ?: 'kartka';
    $nazwa = sprintf('%03d-%s', $nr, $slug);
    if (@file_put_contents("$kat/$nazwa.md", $tresc, LOCK_EX) === false) wl_blad('Nie udało się zapisać.', 500);
    dodaj_zdarzenie('pioro', "$pid/$fol/$nazwa", '', ['co' => 'nowa']);
    wl_odp(['ok' => true, 'tekst' => 'Kartka uniosła się w mgle.', 'kid' => "$pid/$fol/$nazwa", 'tytul' => $tytul]);

case 'wyrzuc':
    $kid = (string)($we['kid'] ?? '');
    $plik = sciezka_elementu($kid);
    if (!$plik) wl_blad('Nie ma takiej kartki.');
    if (!in_array(wl_rodzaj($kid), ['przedmiot', 'ksiazka'], true)) wl_blad('Tego pióro nie wyrzuci.');
    if (przenosne_grupa($kid) !== null) wl_blad('Przedmiotu przenośnego pióro nie wyrzuci.');
    if (!@unlink($plik)) wl_blad('Nie udało się wyrzucić.', 500);
    dodaj_zdarzenie('pioro', $kid, '', ['co' => 'wyrzucona']);
    wl_odp(['ok' => true, 'tekst' => 'Kartka rozwiała się we mgle.']);

case 'pokoj':
    $nazwa = konto_linia($we['nazwa'] ?? '', 40);
    $gdzie = konto_linia($we['gdzie'] ?? '', 50);
    $opis = konto_linia($we['opis'] ?? '', 200);
    if ($nazwa === '') wl_blad('Pokój musi mieć nazwę.');
    if (!empty($we['pokoj'])) {                                // zmiana nazwy i opisu
        $pid = wl_pokoj($we['pokoj']);
        $p = pokoj_dane($pid);
        $p['nazwa'] = $nazwa; $p['opis'] = $opis;
        if ($gdzie !== '') $p['gdzie'] = $gdzie; else unset($p['gdzie']);
        if (!konto_json_zapisz(KORZEN . "/$pid/pokoj.json", $p)) wl_blad('Nie udało się zapisać.', 500);
        wl_odp(['ok' => true, 'tekst' => 'Zapisane.']);
    }
    $pokoje = glob(KORZEN . '/*/pokoj.json') ?: [];
    if (count($pokoje) >= WL_MAX_POKOI) wl_blad('Więcej pokoi się nie zmieści.');
    $id = konto_slug($nazwa, 24) ?: 'pokoj';
    if ($id[0] === '_' || is_dir(SILNIK . "/mechaniki/$id")) $id = "pokoj-$id";
    $baza = $id; $i = 2;
    while (file_exists(KORZEN . "/$id")) $id = $baza . '-' . $i++;
    $kol = 0;
    foreach ($pokoje as $f) $kol = max($kol, (int)((wczytaj_json($f) ?: [])['kolejnosc'] ?? 0));
    $kat = KORZEN . "/$id";
    if (!@mkdir("$kat/przedmioty", 0775, true)) wl_blad('Nie udało się zbudować pokoju.', 500);
    $html = @file_get_contents(SILNIK . '/szablony/pokoj/index.html');
    @file_put_contents("$kat/index.html", str_replace('__ID__', $id, (string)$html));
    $p = ['nazwa' => $nazwa, 'opis' => $opis, 'ikona' => WL_IKONA, 'kolejnosc' => $kol + 1, 'foldery' => [['nazwa' => 'przedmioty', 'rodzaj' => 'przedmiot']]];
    if ($gdzie !== '') $p['gdzie'] = $gdzie;
    konto_json_zapisz("$kat/pokoj.json", $p);
    dodaj_zdarzenie('pioro', $id, '', ['co' => 'pokoj']);
    wl_odp(['ok' => true, 'tekst' => 'Pokój stoi.', 'pokoj' => $id]);

case 'postac':
    $nazwa = konto_linia($we['nazwa'] ?? '', 80);
    if ($nazwa === '') wl_blad('Myśloodsiewnia musi mieć nazwę.');
    $p = wczytaj_json(KORZEN . '/postac.json') ?: [];
    $p['nazwa'] = $nazwa;
    if (!konto_json_zapisz(KORZEN . '/postac.json', $p)) wl_blad('Nie udało się zapisać.', 500);
    wl_odp(['ok' => true, 'tekst' => 'Zapisane.']);
}
wl_blad('Pióro nie zna takiego ruchu.');
