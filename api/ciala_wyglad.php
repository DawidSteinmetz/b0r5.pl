<?php
// Wygląd słońc i księżyców ustalany przez MG (edytor narzedzia/planety/ciala.html, rysuje js/rdzen/ciala.js; migracja 134).
// Tylko gra właściwa. Serwer przechowuje i wysyła wyłącznie nadpisania MG: kilka liczb na ciało. Bez wpisu wygląd wynika
// z nazwy ciała i liczy go przeglądarka, więc nic tu nie obciąża serwera.
//
//   GET  api/?a=mg_ciala&id=…                                   (MG) słońca i księżyce planety (mapa_planety.id) do edytora
//   POST api/?a=mg_cialo_zapisz {id, rodzaj, klucz, parametry}  (MG) zapis wyglądu słońca albo księżyca
//   POST api/?a=mg_cialo_przywroc {id, rodzaj, klucz}           (MG) usuwa wpis: wraca wygląd z nazwy
//
// Klucz słońca: nazwa planety (u księżyca: planety macierzystej) małymi literami + „#” + numer słońca (0 główne).
// Klucz księżyca: jego nazwa małymi literami. Te same klucze dostaje scena w cykl.gwiazdy[].klucz i cykl.ksiezyce[].klucz.

declare(strict_types=1);

// [najmniej, najwięcej]; znaczenie w js/rdzen/ciala.js (PARAMETRY).
const CIALA_PARAMETRY = [
    'slonce' => ['z' => [0, 4294967295], 'g' => [1, 12], 'p' => [0, 12], 'j' => [0, 12], 'c' => [0, 12], 'f' => [0, 12], 'o' => [0, 12], 'k' => [0, 12]],
    'ksiezyc' => ['z' => [0, 4294967295], 'b' => [1, 12], 'o' => [0, 5], 'k' => [0, 12], 'm' => [0, 12], 'r' => [0, 12], 'j' => [0, 12], 'l' => [0, 12]],
];
// Księżyc, na którego orbicie stoi okręt, rysuje się jako księżyc (skała z kraterami), gdy ma jeden z tych typów
// (migracja 132 losuje je księżycom) i MG nie ustalił mu powierzchni planety. Inne (np. księżyc-miasto) — jak planeta.
const CIALA_KSIEZYC_SKALNY = ['', 'skalista', 'lodowa', 'pustynna', 'wulkaniczna'];

function ciala_wyglad_dostepne(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT klucz FROM ciala_wyglad LIMIT 0'); $jest = true; }
        catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

function ciala_klucz(string $nazwa): string
{
    return mb_substr(mb_strtolower(trim($nazwa)), 0, 120);
}

// Klucze ciał w cyklu planety: [['slonce'|'ksiezyc', klucz, opis], …]. Słońca księżyca to słońca planety macierzystej.
function ciala_klucze_cyklu(array $cykl): array
{
    $uklad = ciala_klucz((string) ($cykl['slonce_od'] ?? $cykl['macierz']['nazwa'] ?? $cykl['nazwa'] ?? ''));
    $w = [];
    foreach (array_values($cykl['gwiazdy'] ?? []) as $i => $g) if (($g['typ'] ?? '') !== 'BH') $w[] = ['slonce', $uklad . '#' . $i];
    foreach ($cykl['ksiezyce'] ?? [] as $k) $w[] = ['ksiezyc', ciala_klucz((string) $k['nazwa'])];
    foreach ($cykl['macierz']['ksiezyce'] ?? [] as $k) $w[] = ['ksiezyc', ciala_klucz((string) $k['nazwa'])];
    if (!empty($cykl['macierz'])) $w[] = ['ksiezyc', ciala_klucz((string) ($cykl['nazwa'] ?? ''))];
    return $w;
}

// Nadpisania MG dla kluczy: ['slonce|klucz' => parametry].
function ciala_wyglad_wczytaj(array $klucze): array
{
    if (!$klucze || !ciala_wyglad_dostepne()) return [];
    $warunki = [];
    $par = [];
    foreach ($klucze as [$r, $k]) { $warunki[] = '(rodzaj=? AND klucz=?)'; array_push($par, $r, $k); }
    $q = polaczenie_bazy()->prepare('SELECT rodzaj, klucz, parametry FROM ciala_wyglad WHERE ' . implode(' OR ', $warunki));
    $q->execute($par);
    $w = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $p = json_decode((string) $r['parametry'], true);
        if (is_array($p)) $w[$r['rodzaj'] . '|' . $r['klucz']] = array_map('intval', array_intersect_key($p, CIALA_PARAMETRY[$r['rodzaj']] ?? []));
    }
    return $w;
}

// Dopisuje do cyklu klucze i nadpisania MG słońc i księżyców, a u księżyca, na którego orbicie stoi okręt, także
// wyglad_ciala (wtedy okno rysuje go jak księżyc, nie jak planetę z ziarna).
function ciala_wyglad_do_cyklu(array $cykl): array
{
    $klucze = ciala_klucze_cyklu($cykl);
    $mg = ciala_wyglad_wczytaj($klucze);
    $uklad = ciala_klucz((string) ($cykl['slonce_od'] ?? $cykl['macierz']['nazwa'] ?? $cykl['nazwa'] ?? ''));
    foreach ($cykl['gwiazdy'] ?? [] as $i => $g) {
        $k = $uklad . '#' . $i;
        $cykl['gwiazdy'][$i]['klucz'] = $k;
        $cykl['gwiazdy'][$i]['wyglad'] = $mg['slonce|' . $k] ?? null;
    }
    foreach ($cykl['ksiezyce'] ?? [] as $i => $m) {
        $k = ciala_klucz((string) $m['nazwa']);
        $cykl['ksiezyce'][$i]['klucz'] = $k;
        $cykl['ksiezyce'][$i]['wyglad'] = $mg['ksiezyc|' . $k] ?? null;
    }
    foreach ($cykl['macierz']['ksiezyce'] ?? [] as $i => $m) {
        $k = ciala_klucz((string) $m['nazwa']);
        $cykl['macierz']['ksiezyce'][$i]['klucz'] = $k;
        $cykl['macierz']['ksiezyce'][$i]['wyglad'] = $mg['ksiezyc|' . $k] ?? null;
    }
    $id = (int) ($cykl['mapa_id'] ?? 0);
    if (!empty($cykl['macierz']) && $id && ciala_ksiezyc_skalny($id)) {
        $k = ciala_klucz((string) ($cykl['nazwa'] ?? ''));
        $cykl['wyglad_ciala'] = ['klucz' => $k, 'wyglad' => $mg['ksiezyc|' . $k] ?? null];
    }
    return $cykl;
}

function ciala_ksiezyc_skalny(int $id): bool
{
    if (function_exists('powierzchnia_parametry') && powierzchnia_parametry($id) !== null) return false;
    $typ = '';
    try {
        $q = polaczenie_bazy()->prepare('SELECT typ_planety FROM planety_gry WHERE planeta_id=?');
        $q->execute([$id]);
        $typ = (string) ($q->fetchColumn() ?: '');
    } catch (Throwable $e) { /* bez planety_gry: księżyc skalny */ }
    return in_array($typ, CIALA_KSIEZYC_SKALNY, true);
}

function ciala_sprawdz(string $rodzaj, $we): array
{
    if (!is_array($we) || !$we) blad('Brak parametrów.');
    $w = [];
    foreach ($we as $k => $v) {
        if (!is_string($k) || !isset(CIALA_PARAMETRY[$rodzaj][$k])) blad('Nieznany parametr.');
        $v = filter_var($v, FILTER_VALIDATE_INT);
        [$min, $maks] = CIALA_PARAMETRY[$rodzaj][$k];
        if ($v === false || $v < $min || $v > $maks) blad("Parametr „{$k}” musi być liczbą całkowitą od {$min} do {$maks}.");
        $w[$k] = $v;
    }
    return $w;
}

// Słońca i księżyce planety dla edytora.
function ciala_planety(int $id): array
{
    $q = polaczenie_bazy()->prepare('SELECT id, nazwa, typ_ciala FROM mapa_planety WHERE id=?');
    $q->execute([$id]);
    $p = $q->fetch(PDO::FETCH_ASSOC);
    if (!$p) blad('Nie ma takiej planety.', 404);
    if (($p['typ_ciala'] ?? '') === 'czarna_dziura') blad('Czarna dziura nie ma słońca ani księżyców.', 409);
    $c = ciala_wyglad_do_cyklu(astro_cykl((string) $p['nazwa']));
    $slonca = [];
    foreach ($c['gwiazdy'] ?? [] as $g) if (($g['typ'] ?? '') !== 'BH') $slonca[] = ['rodzaj' => 'slonce', 'klucz' => $g['klucz'], 'nazwa' => $g['nazwa'] ?? '',
        'typ' => $g['typ'] ?? 'G', 'rgb' => $g['rgb'] ?? [255, 244, 225], 'promien_km' => $g['promien_km'] ?? null, 'wyglad' => $g['wyglad']];
    $ksiezyce = [];
    if (!empty($c['wyglad_ciala'])) $ksiezyce[] = ['rodzaj' => 'ksiezyc', 'klucz' => $c['wyglad_ciala']['klucz'], 'nazwa' => $p['nazwa'], 'sam' => true,
        'srednica_km' => $c['srednica_km'] ?? null, 'wyglad' => $c['wyglad_ciala']['wyglad']];
    foreach ($c['ksiezyce'] ?? [] as $k) $ksiezyce[] = ['rodzaj' => 'ksiezyc', 'klucz' => $k['klucz'], 'nazwa' => $k['nazwa'], 'srednica_km' => $k['srednica_km'] ?? null, 'wyglad' => $k['wyglad']];
    return ['planeta' => ['id' => (int) $p['id'], 'nazwa' => $p['nazwa'], 'ksiezyc_od' => $c['macierz']['nazwa'] ?? null], 'slonca' => $slonca, 'ksiezyce' => $ksiezyce];
}

function obsluz_ciala_wyglad(string $akcja, bool $post): void
{
    $zmiany = ['mg_cialo_zapisz', 'mg_cialo_przywroc'];
    if ($akcja !== 'mg_ciala' && !in_array($akcja, $zmiany, true)) return;
    $u = wymagaj_mg();
    if ($post !== in_array($akcja, $zmiany, true)) blad('Zła metoda.', 405);
    $we = $post ? wejscie() : $_GET;
    $id = (int) ($we['id'] ?? 0);
    if ($akcja === 'mg_ciala') odpowiedz(['dostepne' => ciala_wyglad_dostepne()] + ciala_planety($id));
    if (!ciala_wyglad_dostepne()) blad('Zaimportuj SQL/hololink/040_ciala_wyglad.sql.', 503);
    $rodzaj = (string) ($we['rodzaj'] ?? '');
    $klucz = (string) ($we['klucz'] ?? '');
    if (!isset(CIALA_PARAMETRY[$rodzaj])) blad('Nieznany rodzaj ciała.');
    $dane = ciala_planety($id);                              // klucz musi należeć do tej planety
    if (!in_array($klucz, array_column(array_merge($dane['slonca'], $dane['ksiezyce']), 'klucz'), true)) blad('To ciało nie należy do tej planety.', 409);
    $db = polaczenie_bazy();
    if ($akcja === 'mg_cialo_zapisz') {
        $p = ciala_sprawdz($rodzaj, $we['parametry'] ?? null);
        $db->prepare('INSERT INTO ciala_wyglad (rodzaj, klucz, parametry, zmienil_login, zmieniono_utc) VALUES (?, ?, ?, ?, UTC_TIMESTAMP())
            ON DUPLICATE KEY UPDATE parametry=VALUES(parametry), zmienil_login=VALUES(zmienil_login), zmieniono_utc=VALUES(zmieniono_utc)')
            ->execute([$rodzaj, $klucz, json_encode($p), (string) $u['login']]);
    } else {
        $db->prepare('DELETE FROM ciala_wyglad WHERE rodzaj=? AND klucz=?')->execute([$rodzaj, $klucz]);
    }
    odpowiedz(['dostepne' => true] + ciala_planety($id));
}
