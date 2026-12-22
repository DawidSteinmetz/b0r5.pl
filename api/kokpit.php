<?php
// KOKPIT KOM'RKA: konsola osłon (aplikacja Kokpit, js/aplikacje/kokpit.js; panel i mechanika osłon:
// js/aplikacje/kokpit_panel.js, podgląd bez serwera: gm/komrk-panel.html). Tylko gra właściwa.
//
//   GET  api/?a=kokpit_stan                → {statek|null, odmowa?, liczniki, radar, oslony: {nastawy, sterowanie, pobor}, teraz}
//   POST api/?a=kokpit_oslony {nastawy}    zapis nastaw osłon (suwaki Hz, pokrętła odległości, przełączniki trybów)
//   POST api/?a=kokpit_reaktor {nastawy}   zapis nastaw głównego reaktora (aplikacja Reaktor, js/aplikacje/reaktor.js;
//                                          pulpit i mechanika: js/aplikacje/reaktor_panel.js, podgląd: gm/reaktor-panel.html)
//   GET  api/?a=kokpit_biblioteka          → stanowisko 6, biblioteka i archiwum: kontakty, planety, frakcje, archiwum,
//                                          dziennik, migawki taśmy czasu, kartridże (pulpit: js/aplikacje/biblioteka_panel.js)
//   POST api/?a=kokpit_biblioteka {op, …}  nastawy {nastawy} | skanuj / zapisz / ukryj / przekaz {klucz} | kartridz {id}
//   GET  api/?a=kokpit_nawigacja           → stanowisko 4, nawigacja automatyczna: ruch, cele, plan lotu (etapy),
//                                          wyliczenie kursu, nastawy (pulpit: js/aplikacje/nawigacja_panel.js)
//   POST api/?a=kokpit_nawigacja {op, …}   nastawy {nastawy} | dodaj {rodzaj, cel_id | wariant | lokacja_id} | usun {kod} |
//                                          wyczysc | wyznacz | start | stop — ruch zwykłymi rozkazami floty_* (bez kolejki)
//   GET  api/?a=kokpit_maszynownia         → stanowisko 3, maszynownia: podzespoły, napęd, paliwo, naprawa polowa, stocznia,
//                                          alarm okrętu, nastawy (pulpit: js/aplikacje/maszynownia_panel.js)
//   POST api/?a=kokpit_maszynownia {op, …} nastawy {nastawy} | napraw {podzespol} | stocznia | odbierz | alarm {poziom, powod}
//   GET  api/?a=kokpit_uzbrojenie          → stanowisko 5, uzbrojenie: nastawy grup broni, rakiety, pobór, moc reaktora,
//                                          radar (cele), alarm (pulpit: js/aplikacje/uzbrojenie_panel.js)
//   POST api/?a=kokpit_uzbrojenie {op, …}  nastawy {nastawy} (właściciel albo kapitan) | uzupelnij (rakiety, na lądowisku)
//
// Panel działa w kokpicie (sterowni) statku klasy Kom'rk; poza kokpitem przychodzi tylko `odmowa`.
// Liczniki (reaktor, osłony, kadłub) dostaje ten, kto widzi wskaźniki okrętu (kapitan albo gość za zgodą:
// liczniki_postaci). Radar: kontakty z radar_kontakty() i własne jednostki w zasięgu radaru statku — nic ponad mapę.
// Nastawy osłon zmienia właściciel, kapitan, dowódca floty, konto z dostępem do statku albo MG; reszta widzi.
// Nastawy leżą w tabeli kokpit_oslony (dokument `kokpit_oslony`, api/dane_sql.php) pod id statku. Pobór osłon dolicza się do obciążenia reaktora
// w licznikach (liczniki_okretu → kokpit_pobor_oslon), więc kafelek stanu na pulpicie też go pokazuje.
// Nastawy reaktora (dokument `kokpit_reaktor`) dają moc reaktora (kokpit_moc_reaktora): obciążenie w licznikach to
// zapotrzebowanie statku podzielone przez tę moc — wyłączone rdzenie albo reset podnoszą je, maks. moc obniża.

declare(strict_types=1);

const KOKPIT_KONTAKTY_MAKS = 40;
// Mechanika jak w js/aplikacje/kokpit_panel.js (OSLONY, obliczOslony): zmiana tu = zmiana tam.
const KOKPIT_HZ_MAKS = 1200;
const KOKPIT_POBOR_CWIARTKI = 0.06;
const KOKPIT_CWIARTKI = ['LP' => 'L', 'PP' => 'P', 'LT' => 'L', 'PT' => 'P'];
const KOKPIT_TRYBY = ['fluktuacje', 'rownaj', 'pelna', 'wylacz'];
// Reaktor jak w js/aplikacje/reaktor_panel.js (REAKTOR, obliczReaktor): zmiana tu = zmiana tam.
const KOKPIT_RDZENIE = ['R1' => 'L', 'R2' => 'P', 'R3' => 'L', 'R4' => 'P'];
const KOKPIT_REAKTOR_HZ_NOM = 900;
const KOKPIT_REAKTOR_RESET_S = 20;
const KOKPIT_REAKTOR_REGEN_S = 60;
const KOKPIT_REAKTOR_PRZEGRZANIE = 100;
const KOKPIT_REAKTOR_MOC_NOM = 0.72; // moc przy nastawach domyślnych (4 × 900 Hz, chłodzenie 50%) — obciążenie liczy się względem niej

// Kom'rk, na którego pokładzie jest postać, albo null.
function kokpit_statek(array $u): ?array
{
    if (!tabela_sql_dostepna('mapa_obiekty')) return null;
    $id = bitwa_na_pokladzie($u);
    if (!$id) return null;
    $q = polaczenie_bazy()->prepare('SELECT m.*, p.nazwa AS planeta' . mapa_kurs_sql() . '
        FROM mapa_obiekty m LEFT JOIN mapa_planety p ON p.id = m.planeta_id WHERE m.id = ? AND m.aktywny = 1');
    $q->execute([$id]);
    $o = $q->fetch(PDO::FETCH_ASSOC);
    return $o && scena_okno((string) ($o['klasa'] ?? '') . ' ' . (string) $o['nazwa']) === 'komrk' ? $o : null;
}

function kokpit_rozkazy(array $u, array $o): bool
{
    $id = (int) $o['id'];
    if (widocznosc_jest_mg($u) || mb_strtolower((string) ($o['wlasciciel_login'] ?? '')) === mb_strtolower((string) $u['login'])) return true;
    if (function_exists('floty_jednostka_moze') && floty_jednostka_moze((string) $u['login'], $id)) return true;
    if (wskazniki_kapitan('okret:' . $id, $u)) return true;
    if (!tabela_sql_dostepna('mapa_obiekty_dostep')) return false;
    $q = polaczenie_bazy()->prepare('SELECT 1 FROM mapa_obiekty_dostep WHERE obiekt_id = ? AND LOWER(konto_login) = LOWER(?) LIMIT 1');
    $q->execute([$id, (string) $u['login']]);
    return (bool) $q->fetchColumn();
}

// ---------- osłony ----------

function kokpit_nastawy_popraw($n): array
{
    $n = is_array($n) ? $n : [];
    $hz = is_array($n['hz'] ?? null) ? $n['hz'] : [];
    $odl = is_array($n['odl'] ?? null) ? $n['odl'] : [];
    $w = ['hz' => [], 'odl' => [], 'L' => [], 'P' => []];
    foreach (array_keys(KOKPIT_CWIARTKI) as $k) $w['hz'][$k] = (int) (round(max(0.0, min((float) KOKPIT_HZ_MAKS, (float) ($hz[$k] ?? 900))) / 10) * 10);
    foreach (['L', 'P'] as $s) {
        $w['odl'][$s] = round(max(0.0, min(1.0, (float) ($odl[$s] ?? 0.5))), 3);
        $tr = is_array($n[$s] ?? null) ? $n[$s] : [];
        foreach (KOKPIT_TRYBY as $t) $w[$s][$t] = !empty($tr[$t]);
        if ($w[$s]['fluktuacje'] && $w[$s]['rownaj']) $w[$s]['rownaj'] = false;
    }
    return $w;
}

function kokpit_nastawy(int $id): array
{
    return kokpit_nastawy_popraw(wczytaj('kokpit_oslony', [])[(string) $id] ?? null);
}

// Pobór osłon jako część mocy reaktora (0–~0,46). Statek bez zapisanych nastaw: 0 (nikt nie włączał konsoli).
function kokpit_pobor_oslon(int $id): float
{
    $zapis = wczytaj('kokpit_oslony', [])[(string) $id] ?? null;
    if (!is_array($zapis)) return 0.0;
    $n = kokpit_nastawy_popraw($zapis);
    $suma = 0.0;
    foreach (KOKPIT_CWIARTKI as $k => $s) {
        $tr = $n[$s];
        if ($tr['wylacz']) continue;
        $mnoz = $tr['pelna'] ? 1.2 : ($tr['rownaj'] ? 0.85 : ($tr['fluktuacje'] ? 0.75 : 1.0));
        $hz = $tr['pelna'] ? KOKPIT_HZ_MAKS : $n['hz'][$k];
        $suma += KOKPIT_POBOR_CWIARTKI * ($hz / KOKPIT_HZ_MAKS) * (0.4 + 1.2 * $n['odl'][$s]) * $mnoz;
    }
    return $suma;
}

// ---------- reaktor ----------

function kokpit_reaktor_popraw($n): array
{
    $n = is_array($n) ? $n : [];
    $w = ['hz' => [], 'wl' => [], 'podzial' => [], 'chlodz' => [], 'tlum' => [], 'zrzut' => []];
    $ulamek = fn($v, float $d): float => round(max(0.0, min(1.0, is_numeric($v) ? (float) $v : $d)), 3);
    foreach (array_keys(KOKPIT_RDZENIE) as $k) {
        $hz = $n['hz'][$k] ?? KOKPIT_REAKTOR_HZ_NOM;
        $w['hz'][$k] = (int) (round(max(0.0, min((float) KOKPIT_HZ_MAKS, is_numeric($hz) ? (float) $hz : 0.0)) / 10) * 10);
        $w['wl'][$k] = !array_key_exists($k, is_array($n['wl'] ?? null) ? $n['wl'] : []) || !empty($n['wl'][$k]);
    }
    $w['podzial'] = ['naped' => $ulamek($n['podzial']['naped'] ?? null, 0.5), 'oslony' => $ulamek($n['podzial']['oslony'] ?? null, 0.3)];
    foreach (['L', 'P'] as $s) {
        $w['chlodz'][$s] = $ulamek($n['chlodz'][$s] ?? null, 0.5);
        $w['tlum'][$s] = !empty($n['tlum'][$s]);
        $w['zrzut'][$s] = !empty($n['zrzut'][$s]);
    }
    $w['regen'] = !empty($n['regen']);
    $w['maks'] = !empty($n['maks']) && !$w['regen'];
    $w['regen_od'] = is_numeric($n['regen_od'] ?? null) ? (float) $n['regen_od'] : 0.0;
    $w['reset_od'] = is_numeric($n['reset_od'] ?? null) ? (float) $n['reset_od'] : 0.0;
    return $w;
}

function kokpit_reaktor_nastawy(int $id): array
{
    return kokpit_reaktor_popraw(wczytaj('kokpit_reaktor', [])[(string) $id] ?? null);
}

// Moc reaktora (część nominalnej, 0–~1,25) z zapisanych nastaw; null, gdy nikt nie ustawiał pulpitu (moc nominalna).
function kokpit_moc_reaktora(int $id, ?float $teraz = null): ?float
{
    $zapis = wczytaj('kokpit_reaktor', [])[(string) $id] ?? null;
    if (!is_array($zapis)) return null;
    $n = kokpit_reaktor_popraw($zapis);
    $teraz ??= (float) czas_teraz();
    $regen = $n['regen'] && $teraz - $n['regen_od'] >= 0 && $teraz - $n['regen_od'] < KOKPIT_REAKTOR_REGEN_S;
    $odResetu = $n['reset_od'] > 0 ? $teraz - $n['reset_od'] : INF;
    $rozruch = $odResetu >= 0 && $odResetu < KOKPIT_REAKTOR_RESET_S ? $odResetu / KOKPIT_REAKTOR_RESET_S : 1.0;
    $suma = 0.0;
    foreach (KOKPIT_RDZENIE as $k => $s) {
        if (!$n['wl'][$k]) continue;
        $f = ($regen ? KOKPIT_REAKTOR_HZ_NOM : $n['hz'][$k]) / KOKPIT_HZ_MAKS;
        $tl = $n['tlum'][$s];
        $temp = 30 + 75 * $f ** 1.5 * ($n['maks'] ? 1.3 : 1) * ($tl ? 0.7 : 1) * $rozruch - 30 * $n['chlodz'][$s] - ($n['zrzut'][$s] ? 25 : 0);
        $suma += $f * ($tl ? 0.6 : 1) * ($n['maks'] ? 1.25 : 1) * ($temp > KOKPIT_REAKTOR_PRZEGRZANIE ? 0.7 : 1) * $rozruch;
    }
    $koszt = 0.0;
    foreach (['L' => ['R1', 'R3'], 'P' => ['R2', 'R4']] as $s => [$a, $b]) {
        if ($n['wl'][$a] || $n['wl'][$b]) $koszt += 0.03 * $n['chlodz'][$s] + ($n['zrzut'][$s] ? 0.04 : 0);
    }
    return max(0.0, $suma / 4 * ($regen ? 0.85 : 1) - $koszt * $rozruch);
}

// Obciążenie reaktora (%) przy zapotrzebowaniu statku `$zapotrzebowanie` (% mocy nominalnej) i nastawach pulpitu.
// Nastawy domyślne = moc nominalna = obciążenie bez zmian.
function kokpit_obciazenie_reaktora(int $id, int $zapotrzebowanie): int
{
    $moc = kokpit_moc_reaktora($id);
    if ($moc === null) return min(100, $zapotrzebowanie);
    if ($moc < 0.01) return $zapotrzebowanie > 0 ? 100 : 0;
    return min(100, (int) round($zapotrzebowanie * KOKPIT_REAKTOR_MOC_NOM / $moc));
}

// ---------- radar ----------

// Kontakty w zasięgu radaru statku: odległość (pc) i namiar względem dziobu (stopnie, dodatnie w lewo).
// Jednostki w tym samym punkcie (ta sama orbita) dostają stały pseudolosowy namiar i `blisko`.
function kokpit_radar(array $u, array $o): ?array
{
    if (!function_exists('radar_dostepny') || !radar_dostepny() || ($o['x'] ?? null) === null) return null;
    $id = (int) $o['id'];
    $x0 = (float) $o['x']; $y0 = (float) $o['y'];
    $zasieg = radar_zasieg($o);
    $kurs = (float) ($o['kurs_deg'] ?? 0);
    $kontakty = [];
    $dodaj = function (array $r, string $strona) use (&$kontakty, $id, $x0, $y0, $zasieg, $kurs): void {
        if (!isset($r['x'], $r['y']) || (int) ($r['id'] ?? 0) === $id) return;
        $dx = (float) $r['x'] - $x0; $dy = (float) $r['y'] - $y0;
        $d = hypot($dx, $dy);
        if ($d > $zasieg) return;
        $blisko = $d < 1e-4;
        $namiar = $blisko ? (float) (crc32((string) ($r['id'] ?? $r['nazwa'] ?? '')) % 360) : floty_kat_roznica($kurs, rad2deg(atan2($dy, $dx)));
        $kontakty[] = ['klucz' => (string) ($r['id'] ?? ($r['nazwa'] ?? '')), 'nazwa' => (string) ($r['nazwa'] ?? ''), 'klasa' => (string) ($r['klasa'] ?? ''),
            'strona' => $strona, 'pc' => round($d, 4), 'namiar' => round($namiar, 1), 'blisko' => $blisko];
    };
    foreach (radar_kontakty($u, []) as $r) $dodaj($r, (string) ($r['strona'] ?? 'neutralny'));
    foreach (radar_moje_okrety($u) as $m) $dodaj($m, 'wlasny');
    usort($kontakty, fn($a, $b) => $a['pc'] <=> $b['pc']);
    return ['zasieg_pc' => round($zasieg, 2), 'kontakty' => array_slice($kontakty, 0, KOKPIT_KONTAKTY_MAKS)];
}

// ---------- biblioteka i archiwum (stanowisko 6) ----------
// Pokładowa baza danych statku: kontakty radaru, statki, planety i stacje w pobliżu, frakcje, archiwum i dziennik.
// Dokument `kokpit_biblioteka_<id statku>`: nastawy konsoli (skan pasywny, auto-zapis, filtry stron, śledzony kontakt),
// archiwum wpisów (klucz: s<id> statek/jednostka, p<id> planeta, i<id> stacja, f<nazwa> frakcja), dziennik pokładowy
// i migawki radaru dla taśmy czasu. Auto-zapis dopisuje kontakty i migawki przy każdym odczycie konsoli.
// Bez skanu pasywnego konsola pokazuje tylko nazwę, stronę i odległość; skan aktywny (Skanuj) daje szczegóły wpisu.

const KOKPIT_BIBL_ARCHIWUM_MAKS = 150;
const KOKPIT_BIBL_DZIENNIK_MAKS = 120;
const KOKPIT_BIBL_MIGAWKI_MAKS = 36;
const KOKPIT_BIBL_MIGAWKA_KONTAKTY = 25;
const KOKPIT_BIBL_MIGAWKA_S = 600;   // co ile sekund gry auto-zapis robi migawkę radaru
const KOKPIT_BIBL_ODCZYT_S = 60;     // auto-zapis odświeża wpis kontaktu nie częściej niż co tyle
const KOKPIT_BIBL_SKAN_S = 8;        // skan aktywny
const KOKPIT_BIBL_PLANETY = 8;
const KOKPIT_BIBL_STRONY = ['wrog', 'sojusznik', 'neutralny', 'nieznany'];

function kokpit_bibl_dok(int $id): string
{
    return 'kokpit_biblioteka_' . $id;
}

function kokpit_bibl_nastawy_popraw($n): array
{
    $n = is_array($n) ? $n : [];
    $f = is_array($n['filtry'] ?? null) ? $n['filtry'] : [];
    $filtry = [];
    foreach (KOKPIT_BIBL_STRONY as $s) $filtry[$s] = array_key_exists($s, $f) ? (bool) $f[$s] : true;
    return ['skan' => array_key_exists('skan', $n) ? (bool) $n['skan'] : true, 'autozapis' => array_key_exists('autozapis', $n) ? (bool) $n['autozapis'] : true,
        'filtry' => $filtry, 'sledz' => mb_substr((string) ($n['sledz'] ?? ''), 0, 60)];
}

function kokpit_bibl_norm($d): array
{
    $d = is_array($d) ? $d : [];
    $d['nastawy'] = kokpit_bibl_nastawy_popraw($d['nastawy'] ?? null);
    foreach (['archiwum', 'dziennik', 'migawki'] as $k) if (!is_array($d[$k] ?? null)) $d[$k] = [];
    return $d;
}

function kokpit_bibl_wpis(array &$d, int $t, string $tekst, string $rodzaj = 'system'): void
{
    $d['dziennik'][] = ['t' => $t, 'tekst' => mb_substr($tekst, 0, 200), 'rodzaj' => $rodzaj];
    if (count($d['dziennik']) > KOKPIT_BIBL_DZIENNIK_MAKS) $d['dziennik'] = array_slice($d['dziennik'], -KOKPIT_BIBL_DZIENNIK_MAKS);
}

// Archiwum ponad limit: najpierw znikają najdawniej widziane wpisy auto-zapisu (zapisane ręcznie zostają).
function kokpit_bibl_przytnij(array &$d): void
{
    if (count($d['archiwum']) <= KOKPIT_BIBL_ARCHIWUM_MAKS) return;
    $auto = array_filter($d['archiwum'], fn($a) => empty($a['zapisany']));
    uasort($auto, fn($a, $b) => ($a['ostatni'] ?? 0) <=> ($b['ostatni'] ?? 0));
    foreach (array_keys($auto) as $k) {
        if (count($d['archiwum']) <= KOKPIT_BIBL_ARCHIWUM_MAKS) break;
        unset($d['archiwum'][$k]);
    }
}

function kokpit_bibl_opis(array $k): string
{
    return trim((string) ($k['nazwa'] ?? '') . (($k['klasa'] ?? '') !== '' ? ' (' . $k['klasa'] . ')' : ''));
}

// Wpis archiwum z obiektu konsoli (kontakt, planeta, stacja, frakcja): dane bieżące nadpisują stare, licznik odczytów rośnie.
function kokpit_bibl_rekord(array $k, int $t, ?array $stary): array
{
    $r = $stary ?? ['klucz' => (string) $k['klucz'], 'pierwszy' => $t, 'ile' => 0, 'zapisany' => false, 'ukryty' => false];
    foreach (['rodzaj', 'nazwa', 'klasa', 'strona', 'frakcja', 'planeta'] as $p) {
        $v = (string) ($k[$p] ?? '');
        if ($v !== '' || !isset($r[$p])) $r[$p] = $v;
    }
    if (isset($k['pc'])) $r['pc'] = $k['pc'];
    $r['ostatni'] = $t;
    $r['ile'] = (int) ($r['ile'] ?? 0) + 1;
    return $r;
}

// Kontakty w zasięgu radaru statku (jak kokpit_radar, z klasą, kursem, frakcją i identyfikacją radaru).
function kokpit_bibl_kontakty(array $u, array $o): array
{
    if (!function_exists('radar_dostepny') || !radar_dostepny() || ($o['x'] ?? null) === null) return [];
    $id = (int) $o['id'];
    $x0 = (float) $o['x']; $y0 = (float) $o['y'];
    $zasieg = radar_zasieg($o);
    $kurs = (float) ($o['kurs_deg'] ?? 0);
    $w = [];
    $dodaj = function (array $r, string $strona) use (&$w, $id, $x0, $y0, $zasieg, $kurs): void {
        if (!isset($r['x'], $r['y']) || (int) ($r['id'] ?? 0) === $id) return;
        $dx = (float) $r['x'] - $x0; $dy = (float) $r['y'] - $y0;
        $d = hypot($dx, $dy);
        if ($d > $zasieg) return;
        $blisko = $d < 1e-4;
        $klucz = 's' . (string) ($r['id'] ?? ($r['nazwa'] ?? ''));
        $frakcja = (string) ($r['frakcja'] ?? '');
        if ($frakcja === 'brak') $frakcja = '';
        if ($strona === 'neutralny' && $frakcja === '') $strona = 'nieznany';
        $radar = is_array($r['radar'] ?? null) ? $r['radar'] : [];
        $w[] = ['klucz' => $klucz, 'id' => (int) ($r['id'] ?? 0), 'rodzaj' => (string) ($r['typ'] ?? 'statek'), 'nazwa' => (string) ($r['nazwa'] ?? ''),
            'klasa' => (string) ($r['klasa'] ?? ''), 'strona' => $strona, 'frakcja' => $frakcja, 'pc' => round($d, 4),
            'namiar' => round($blisko ? (float) (crc32($klucz) % 360) : floty_kat_roznica($kurs, rad2deg(atan2($dy, $dx))), 1), 'blisko' => $blisko,
            'kurs' => isset($r['kurs']) ? round((float) $r['kurs'], 1) : null, 'planeta' => (string) ($r['planeta'] ?? ''),
            'zidentyfikowany' => !empty($radar['zidentyfikowany']), 'poszukiwany' => $radar['poszukiwany'] ?? null];
    };
    foreach (radar_kontakty($u, []) as $r) $dodaj($r, (string) ($r['strona'] ?? 'neutralny'));
    foreach (radar_moje_okrety($u) as $m) $dodaj($m + ['typ' => 'statek'], 'wlasny');
    usort($w, fn($a, $b) => $a['pc'] <=> $b['pc']);
    return array_slice($w, 0, KOKPIT_KONTAKTY_MAKS);
}

// Najbliższe planety, które konto zna, i stacje (instalacje) w zasięgu radaru albo przy tej samej planecie.
function kokpit_bibl_planety(array $u, array $o): array
{
    if (($o['x'] ?? null) === null || !tabela_sql_dostepna('mapa_planety')) return [];
    $db = polaczenie_bazy();
    $x0 = (float) $o['x']; $y0 = (float) $o['y'];
    $tu = (int) ($o['planeta_id'] ?? 0);
    $widoczne = planety_widoczne_dla($u);
    $q = $db->prepare('SELECT id,nazwa,x,y,grawitacja,slonca,ksiezyce,doba,rok,srednica FROM mapa_planety ORDER BY POW(x-?,2)+POW(y-?,2) LIMIT 60');
    $q->execute([$x0, $y0]);
    $w = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $p) {
        if (!isset($widoczne[(int) $p['id']])) continue;
        $w[] = ['klucz' => 'p' . $p['id'], 'rodzaj' => 'planeta', 'nazwa' => (string) $p['nazwa'], 'pc' => round(hypot((float) $p['x'] - $x0, (float) $p['y'] - $y0), 2),
            'orbita' => (int) $p['id'] === $tu, 'dane' => ['grawitacja' => (float) $p['grawitacja'], 'slonca' => (int) $p['slonca'], 'ksiezyce' => (int) $p['ksiezyce'],
                'doba' => (float) $p['doba'], 'rok' => (float) $p['rok'], 'srednica' => (float) $p['srednica']]];
        if (count($w) >= KOKPIT_BIBL_PLANETY) break;
    }
    $zasieg = function_exists('radar_zasieg') ? radar_zasieg($o) : 0.5;
    $q = $db->prepare("SELECT m.id,m.nazwa,m.klasa,m.rodzaj,m.x,m.y,m.planeta_id,p.nazwa AS planeta FROM mapa_obiekty m LEFT JOIN mapa_planety p ON p.id=m.planeta_id
        WHERE m.aktywny=1 AND m.typ='instalacja' AND m.x IS NOT NULL ORDER BY POW(m.x-?,2)+POW(m.y-?,2) LIMIT 12");
    $q->execute([$x0, $y0]);
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $s) {
        $d = hypot((float) $s['x'] - $x0, (float) $s['y'] - $y0);
        $pl = (int) ($s['planeta_id'] ?? 0);
        if ($d > $zasieg && !($pl && $pl === $tu)) continue;
        if ($pl && !isset($widoczne[$pl])) continue;
        $w[] = ['klucz' => 'i' . $s['id'], 'rodzaj' => 'instalacja', 'nazwa' => (string) $s['nazwa'], 'pc' => round($d, 4), 'planeta' => (string) ($s['planeta'] ?? ''),
            'orbita' => $pl && $pl === $tu, 'dane' => ['klasa' => (string) ($s['klasa'] ?? ''), 'typ' => (string) ($s['rodzaj'] ?? ''), 'planeta' => (string) ($s['planeta'] ?? '')]];
    }
    return $w;
}

function kokpit_bibl_frakcje(array $u, array $kontakty, array $archiwum): array
{
    $ja = in_array($u['frakcja'] ?? '', FRAKCJE, true) ? $u['frakcja'] : null;
    $w = [];
    foreach ([...FRAKCJE, ''] as $f) {
        $w[] = ['klucz' => 'f' . ($f === '' ? '-' : $f), 'rodzaj' => 'frakcja', 'nazwa' => $f === '' ? 'Bez przynależności' : $f,
            'strona' => $f === '' ? 'nieznany' : ($ja === null ? 'neutralny' : mapa_relacja($ja, $f)), 'twoja' => $ja !== null && $ja === $f,
            'kontakty' => count(array_filter($kontakty, fn($k) => $k['frakcja'] === $f)),
            'archiwum' => count(array_filter($archiwum, fn($a) => ($a['frakcja'] ?? '') === $f && str_starts_with((string) ($a['klucz'] ?? ''), 's')))];
    }
    return $w;
}

// Auto-zapis kontaktów i migawki radaru, zmiana orbity, utrata śledzonego kontaktu. Zwraca, czy dokument się zmienił.
function kokpit_bibl_aktualizuj(array &$d, array $o, array $kontakty, int $t): bool
{
    $zm = false;
    $n = $d['nastawy'];
    if ($n['autozapis']) {
        foreach ($kontakty as $k) {
            $r = $d['archiwum'][$k['klucz']] ?? null;
            if ($r && ($r['ostatni'] ?? 0) > $t - KOKPIT_BIBL_ODCZYT_S) continue;
            if (!$r) kokpit_bibl_wpis($d, $t, 'Nowy kontakt: ' . kokpit_bibl_opis($k) . '.', 'kontakt');
            $d['archiwum'][$k['klucz']] = kokpit_bibl_rekord($k, $t, $r);
            $zm = true;
        }
        $ost = $d['migawki'] ? $d['migawki'][count($d['migawki']) - 1] : null;
        if (!$ost || (int) $ost['t'] <= $t - KOKPIT_BIBL_MIGAWKA_S) {
            $d['migawki'][] = ['t' => $t, 'k' => array_map(fn($k) => [$k['klucz'], $k['nazwa'], $k['strona'], $k['pc'], $k['namiar']],
                array_slice($kontakty, 0, KOKPIT_BIBL_MIGAWKA_KONTAKTY))];
            if (count($d['migawki']) > KOKPIT_BIBL_MIGAWKI_MAKS) $d['migawki'] = array_slice($d['migawki'], -KOKPIT_BIBL_MIGAWKI_MAKS);
            $zm = true;
        }
    }
    $pl = (string) ($o['planeta'] ?? '');
    if (!array_key_exists('planeta', $d)) { $d['planeta'] = $pl; $zm = true; }
    elseif ($pl !== (string) $d['planeta']) {
        kokpit_bibl_wpis($d, $t, $pl !== '' ? "Wejście na orbitę: $pl." : 'Opuszczono orbitę ' . $d['planeta'] . '.', 'lot');
        $d['planeta'] = $pl;
        $zm = true;
    }
    if (str_starts_with($n['sledz'], 's')) {
        $jest = (bool) array_filter($kontakty, fn($k) => $k['klucz'] === $n['sledz']);
        $nazwa = (string) ($d['archiwum'][$n['sledz']]['nazwa'] ?? $n['sledz']);
        if (!$jest && empty($d['sledz_utracony'])) { kokpit_bibl_wpis($d, $t, "Śledzony kontakt poza zasięgiem: $nazwa.", 'sledz'); $d['sledz_utracony'] = true; $zm = true; }
        elseif ($jest && !empty($d['sledz_utracony'])) { kokpit_bibl_wpis($d, $t, "Śledzony kontakt znów w zasięgu: $nazwa.", 'sledz'); $d['sledz_utracony'] = false; $zm = true; }
    }
    if ($zm) kokpit_bibl_przytnij($d);
    return $zm;
}

// Skan aktywny wpisu: null, trwający {trwa: koniec} albo gotowy {t, dane}.
function kokpit_bibl_skan(?array $rek, int $t): ?array
{
    $s = $rek['skan'] ?? null;
    if (!is_array($s)) return null;
    return (int) $s['do'] > $t ? ['trwa' => (int) $s['do'], 'od' => (int) $s['od']] : ['t' => (int) $s['do'], 'dane' => $s['dane'] ?? []];
}

function kokpit_bibl_skan_dane(array $ob): array
{
    if (in_array($ob['rodzaj'] ?? '', ['planeta', 'instalacja'], true)) return $ob['dane'] ?? [];
    $w = ['klasa' => (string) ($ob['klasa'] ?? ''), 'kurs' => $ob['kurs'] ?? null, 'frakcja' => (string) ($ob['frakcja'] ?? '')];
    $id = (int) ($ob['id'] ?? 0);
    if ($id > 0) {
        $dl = function_exists('mapa_dlugosc_dostepna') && mapa_dlugosc_dostepna() ? ',dlugosc_m' : '';
        $q = polaczenie_bazy()->prepare("SELECT klasa,rodzaj{$dl} FROM mapa_obiekty WHERE id=?");
        $q->execute([$id]);
        if ($r = $q->fetch(PDO::FETCH_ASSOC)) {
            if ((string) $r['klasa'] !== '') $w['klasa'] = (string) $r['klasa'];
            $w['typ'] = (string) ($r['rodzaj'] ?? '');
            if (isset($r['dlugosc_m'])) $w['dlugosc_m'] = (float) $r['dlugosc_m'];
        }
    }
    if (($ob['poszukiwany'] ?? null) !== null) $w['poszukiwany'] = (int) $ob['poszukiwany'];
    return $w;
}

// Obiekt bieżący (kontakt w zasięgu, planeta lub stacja z listy, frakcja) o danym kluczu albo null.
function kokpit_bibl_obiekt(array $u, array $kontakty, array $planety, string $klucz): ?array
{
    foreach ([$kontakty, $planety, kokpit_bibl_frakcje($u, $kontakty, [])] as $lista) {
        foreach ($lista as $k) if ($k['klucz'] === $klucz) return $k;
    }
    return null;
}

// Bez skanu pasywnego (i bez skanu aktywnego wpisu) — tylko nazwa, strona i odległość.
function kokpit_bibl_jawne(array $k, bool $pasywny, ?array $skan): array
{
    if (!$pasywny && !($skan['dane'] ?? null)) {
        foreach (['klasa', 'kurs', 'frakcja', 'dane'] as $p) unset($k[$p]);
        $k['ukryte'] = true;
    }
    if (!isset($skan['dane'])) unset($k['poszukiwany']);
    if ($skan) $k['skan'] = $skan;
    return $k;
}

function kokpit_biblioteka(array $u): array
{
    $teraz = czas_teraz();
    if (function_exists('floty_aktualizuj_ruch')) floty_aktualizuj_ruch();
    $o = kokpit_statek($u);
    if (!$o) return ['statek' => null, 'teraz' => $teraz];
    $id = (int) $o['id'];
    $w = ['teraz' => $teraz, 'statek' => ['id' => $id, 'nazwa' => (string) $o['nazwa'], 'klasa' => (string) ($o['klasa'] ?? ''),
        'dlugosc_m' => isset($o['dlugosc_m']) ? (float) $o['dlugosc_m'] : null, 'zasieg_pc' => function_exists('radar_zasieg') ? round(radar_zasieg($o), 2) : null,
        'planeta' => (string) ($o['planeta'] ?? '')]];
    if (function_exists('wnetrze_w_sterowni') && !wnetrze_w_sterowni($u, $id)) return $w + ['odmowa' => 'Konsola działa w kokpicie. Przejdź do kokpitu.'];
    $kontakty = kokpit_bibl_kontakty($u, $o);
    $planety = kokpit_bibl_planety($u, $o);
    $d = kokpit_bibl_norm(wczytaj(kokpit_bibl_dok($id), []));
    $proba = $d;
    if (kokpit_bibl_aktualizuj($proba, $o, $kontakty, $teraz)) {
        $d = zmien(kokpit_bibl_dok($id), function (&$x) use ($o, $kontakty, $teraz) {
            $x = kokpit_bibl_norm($x);
            kokpit_bibl_aktualizuj($x, $o, $kontakty, $teraz);
            return $x;
        });
    }
    $pas = $d['nastawy']['skan'];
    $arch = $d['archiwum'];
    $archiwum = [];
    foreach ($arch as $r) {
        $s = kokpit_bibl_skan($r, $teraz);
        unset($r['skan']);
        $archiwum[] = $r + ($s ? ['skan' => $s] : []);
    }
    $kartridze = function_exists('kartridze_konta') ? array_map(fn($k) => ['id' => $k['id'], 'nazwa' => $k['nazwa'], 'opis' => $k['opis'],
        'wgrano' => $k['wgrano'] !== null, 'planety' => $k['planety']], kartridze_konta($u)) : [];
    return $w + ['sterowanie' => true, 'nastawy' => $d['nastawy'],
        'kontakty' => array_map(fn($k) => kokpit_bibl_jawne($k, $pas, kokpit_bibl_skan($arch[$k['klucz']] ?? null, $teraz)), $kontakty),
        'planety' => array_map(fn($k) => kokpit_bibl_jawne($k, $pas, kokpit_bibl_skan($arch[$k['klucz']] ?? null, $teraz)), $planety),
        'frakcje' => kokpit_bibl_frakcje($u, $kontakty, $arch), 'archiwum' => $archiwum, 'dziennik' => $d['dziennik'], 'migawki' => $d['migawki'],
        'kartridze' => $kartridze];
}

// Działania konsoli: nastawy, skanuj, zapisz, ukryj, przekaz, kartridz. Zwraca komunikat dla pulpitu.
function kokpit_bibl_dzialaj(array $u, array $o, string $op, array $we): string
{
    $id = (int) $o['id'];
    $t = czas_teraz();
    $dok = kokpit_bibl_dok($id);
    if ($op === 'nastawy') {
        $n = kokpit_bibl_nastawy_popraw($we['nastawy'] ?? null);
        $ob = $n['sledz'] !== '' ? kokpit_bibl_obiekt($u, kokpit_bibl_kontakty($u, $o), [], $n['sledz']) : null;
        zmien($dok, function (&$d) use ($n, $t, $ob) {
            $d = kokpit_bibl_norm($d);
            $s = $d['nastawy'];
            if ($n['sledz'] !== $s['sledz']) {
                if ($ob) $d['archiwum'][$ob['klucz']] = kokpit_bibl_rekord($ob, $t, $d['archiwum'][$ob['klucz']] ?? null);
                $nazwa = (string) ($d['archiwum'][$n['sledz']]['nazwa'] ?? $n['sledz']);
                kokpit_bibl_wpis($d, $t, $n['sledz'] === '' ? 'Śledzenie zakończone.' : "Śledzenie kontaktu: $nazwa.", 'sledz');
                $d['sledz_utracony'] = false;
            }
            if ($n['skan'] !== $s['skan']) kokpit_bibl_wpis($d, $t, $n['skan'] ? 'Skan pasywny włączony.' : 'Skan pasywny wyłączony.');
            if ($n['autozapis'] !== $s['autozapis']) kokpit_bibl_wpis($d, $t, $n['autozapis'] ? 'Auto-zapis włączony.' : 'Auto-zapis wyłączony.');
            $d['nastawy'] = $n;
            kokpit_bibl_przytnij($d);
        });
        return '';
    }
    if ($op === 'kartridz') {
        if (!function_exists('kartridz_wgraj')) blad('Konsola nie obsługuje kartridży.');
        $kid = (int) ($we['id'] ?? 0);
        $nazwa = '';
        foreach (kartridze_konta($u) as $k) if ($k['id'] === $kid) $nazwa = $k['nazwa'];
        $nowe = kartridz_wgraj($kid, $u);
        zmien($dok, function (&$d) use ($t, $nazwa, $nowe) {
            $d = kokpit_bibl_norm($d);
            kokpit_bibl_wpis($d, $t, "Kartridż wgrany: $nazwa" . ($nowe ? ' · nowe planety: ' . implode(', ', $nowe) : '') . '.', 'kartridz');
        });
        return $nowe ? 'Kartridż wgrany. Nowe planety: ' . implode(', ', $nowe) . '.' : 'Kartridż wgrany.';
    }
    if (!in_array($op, ['skanuj', 'zapisz', 'ukryj', 'przekaz'], true)) blad('Nieznane działanie konsoli.');
    $klucz = mb_substr((string) ($we['klucz'] ?? ''), 0, 60);
    if ($klucz === '') blad('Wybierz wpis.');
    $kontakty = kokpit_bibl_kontakty($u, $o);
    $planety = kokpit_bibl_planety($u, $o);
    $ob = kokpit_bibl_obiekt($u, $kontakty, $planety, $klucz);
    $stary = kokpit_bibl_norm(wczytaj($dok, []))['archiwum'][$klucz] ?? null;
    if (!$ob && !$stary) blad('Tego wpisu nie ma ani na radarze, ani w archiwum.');

    if ($op === 'skanuj') {
        if (!$ob || ($ob['rodzaj'] ?? '') === 'frakcja') blad('Skan aktywny działa tylko na obiekt w zasięgu czujników.');
        if (($stary['skan']['do'] ?? 0) > $t) blad('Skan tego obiektu już trwa.');
        $dane = kokpit_bibl_skan_dane($ob);
        return zmien($dok, function (&$d) use ($ob, $t, $dane) {
            $d = kokpit_bibl_norm($d);
            $r = kokpit_bibl_rekord($ob, $t, $d['archiwum'][$ob['klucz']] ?? null);
            $r['skan'] = ['od' => $t, 'do' => $t + KOKPIT_BIBL_SKAN_S, 'dane' => $dane];
            $d['archiwum'][$ob['klucz']] = $r;
            kokpit_bibl_wpis($d, $t, 'Skan aktywny: ' . kokpit_bibl_opis($ob) . '.', 'skan');
            kokpit_bibl_przytnij($d);
            return 'Skan aktywny: ' . KOKPIT_BIBL_SKAN_S . ' s.';
        });
    }
    if ($op === 'zapisz' || $op === 'ukryj') {
        return zmien($dok, function (&$d) use ($ob, $klucz, $t, $op) {
            $d = kokpit_bibl_norm($d);
            $r = $d['archiwum'][$klucz] ?? null;
            if ($ob) $r = kokpit_bibl_rekord($ob, $t, $r);
            if (!$r) return 'Wpisu nie ma już w archiwum.';
            if ($op === 'zapisz') {
                if (!empty($r['zapisany'])) { $d['archiwum'][$klucz] = $r; return 'Wpis jest już w archiwum.'; }
                $r['zapisany'] = true;
                $r['zapisano'] = $t;
                kokpit_bibl_wpis($d, $t, 'Zapisano w archiwum: ' . kokpit_bibl_opis($r) . '.', 'archiwum');
                $msg = 'Zapisano w archiwum statku.';
            } else {
                $r['ukryty'] = empty($r['ukryty']);
                kokpit_bibl_wpis($d, $t, ($r['ukryty'] ? 'Ukryto wpis: ' : 'Przywrócono wpis: ') . kokpit_bibl_opis($r) . '.', 'archiwum');
                $msg = $r['ukryty'] ? 'Wpis ukryty — widać go tylko w archiwum.' : 'Wpis przywrócony.';
            }
            $d['archiwum'][$klucz] = $r;
            kokpit_bibl_przytnij($d);
            return $msg;
        });
    }
    // przekaz: kopia wpisu do archiwów pozostałych jednostek gracza (jego flota i statki z dostępem)
    $cele = array_filter(radar_moje_okrety($u), fn($m) => (int) $m['id'] !== $id);
    if (!$cele) blad('Brak innych jednostek, do których można przekazać wpis.');
    $r = $ob ? kokpit_bibl_rekord($ob, $t, $stary) : $stary;
    unset($r['skan'], $r['ukryty']);
    $zrodlo = (string) $o['nazwa'];
    foreach ($cele as $c) {
        zmien(kokpit_bibl_dok((int) $c['id']), function (&$d) use ($r, $t, $zrodlo, $klucz) {
            $d = kokpit_bibl_norm($d);
            $d['archiwum'][$klucz] = array_merge($d['archiwum'][$klucz] ?? [], $r, ['zapisany' => true, 'zrodlo' => $zrodlo, 'ostatni' => $t]);
            kokpit_bibl_wpis($d, $t, "Odebrano wpis od $zrodlo: " . kokpit_bibl_opis($r) . '.', 'przekaz');
            kokpit_bibl_przytnij($d);
        });
    }
    $nazwy = implode(', ', array_map(fn($c) => (string) $c['nazwa'], $cele));
    zmien($dok, function (&$d) use ($r, $klucz, $t, $nazwy) {
        $d = kokpit_bibl_norm($d);
        $d['archiwum'][$klucz] = array_merge($d['archiwum'][$klucz] ?? [], $r, ['przekazano' => $t]);
        kokpit_bibl_wpis($d, $t, 'Przekazano ' . kokpit_bibl_opis($r) . " do: $nazwy.", 'przekaz');
    });
    return "Przekazano do: $nazwy.";
}

// ---------- nawigacja automatyczna (stanowisko 4) ----------
// Plan lotu z etapów; nawikomputer wyznacza kurs następnego etapu, a pilot (albo auto-etap pulpitu) wydaje go zwykłymi
// rozkazami ruchu: lot podświetlny (floty_lot), skok (floty_rozkaz), zmiana orbity (floty_dolot), lądowanie
// (floty_ladowanie). Serwer nie prowadzi kolejki rozkazów: etap „w toku” kończy się, gdy statek przestaje się ruszać.
// Dokument `kokpit_nawigacja_<id statku>`: etapy, etap w toku, ostatnie wyliczenie, wykonane etapy, nastawy pulpitu.

const KOKPIT_NAWI_ETAPY_MAKS = 12;
const KOKPIT_NAWI_CELE_MAKS = 24;
const KOKPIT_NAWI_WYKONANE_MAKS = 6;
const KOKPIT_NAWI_WYLICZENIE_S = 600;  // wyliczenie kursu ważne tyle sekund gry
const KOKPIT_NAWI_RODZAJE = ['lot', 'skok', 'orbita', 'ladowanie'];

function kokpit_nawi_dok(int $id): string
{
    return 'kokpit_nawigacja_' . $id;
}

function kokpit_nawi_nastawy_popraw($n): array
{
    $n = is_array($n) ? $n : [];
    $b = fn(string $k, bool $dom) => array_key_exists($k, $n) ? (bool) $n[$k] : $dom;
    return ['auto' => $b('auto', false), 'wrogowie' => $b('wrogowie', true), 'bliska' => $b('bliska', true), 'uklad' => $b('uklad', true)];
}

function kokpit_nawi_norm($d): array
{
    $d = is_array($d) ? $d : [];
    $d['nastawy'] = kokpit_nawi_nastawy_popraw($d['nastawy'] ?? null);
    foreach (['etapy', 'wykonane'] as $k) if (!is_array($d[$k] ?? null)) $d[$k] = [];
    $d['etapy'] = array_values(array_filter($d['etapy'], fn($e) => is_array($e) && in_array($e['rodzaj'] ?? '', KOKPIT_NAWI_RODZAJE, true)));
    $d['w_toku'] = is_array($d['w_toku'] ?? null) ? $d['w_toku'] : null;
    $d['wyliczenie'] = is_array($d['wyliczenie'] ?? null) ? $d['wyliczenie'] : null;
    return $d;
}

// Trwający ruch statku: skok, lot podświetlny, zmiana orbity, przejście przez atmosferę, obrót na kurs — albo null.
function kokpit_nawi_ruch(array $o, int $t): ?array
{
    $id = (int) $o['id'];
    $db = polaczenie_bazy();
    if (tabela_sql_dostepna('mapa_rozkazy_skokow_jednostki')) {
        $q = $db->prepare("SELECT r.id, r.wydano_utc, r.wejscie_utc, j.eta_utc, j.wyjscie_x, j.wyjscie_y, j.planeta_id, p.nazwa AS planeta
            FROM mapa_rozkazy_skokow_jednostki j JOIN mapa_rozkazy_skokow r ON r.id = j.rozkaz_id LEFT JOIN mapa_planety p ON p.id = j.planeta_id
            WHERE j.obiekt_id = ? AND j.status = 'w_nadprzestrzeni' ORDER BY r.id DESC LIMIT 1");
        $q->execute([$id]);
        if ($r = $q->fetch(PDO::FETCH_ASSOC)) {
            return ['rodzaj' => 'skok', 'rozkaz_id' => (int) $r['id'], 'od' => czas_z_utc((string) $r['wydano_utc']),
                'wejscie' => $r['wejscie_utc'] ? czas_z_utc((string) $r['wejscie_utc']) : null, 'do' => czas_z_utc((string) $r['eta_utc']),
                'cel' => $r['planeta'] !== null ? (string) $r['planeta'] : null, 'x' => (float) $r['wyjscie_x'], 'y' => (float) $r['wyjscie_y']];
        }
    }
    $czas = fn(string $k) => !empty($o[$k]) ? czas_z_utc((string) $o[$k]) : 0;
    if ($czas('lot_do_utc') > $t) {
        $cel = null;
        if (!empty($o['lot_cel_planeta_id'])) $cel = (string) (ruch_planeta((string) $o['lot_cel_planeta_id'])['nazwa'] ?? '') ?: null;
        return ['rodzaj' => 'lot', 'od' => $czas('lot_od_utc'), 'do' => $czas('lot_do_utc'), 'cel' => $cel,
            'x' => isset($o['lot_cel_x']) ? (float) $o['lot_cel_x'] : null, 'y' => isset($o['lot_cel_y']) ? (float) $o['lot_cel_y'] : null];
    }
    if ($czas('podlot_do_utc') > $t) return ['rodzaj' => 'orbita', 'od' => $czas('podlot_od_utc'), 'do' => $czas('podlot_do_utc'), 'cel' => (string) ($o['podlot_cel'] ?? '') ?: null];
    if ($czas('atm_do_utc') > $t) return ['rodzaj' => 'ladowanie', 'od' => $czas('atm_od_utc') ?: $t, 'do' => $czas('atm_do_utc'), 'cel' => (string) ($o['atm_rodzaj'] ?? '') ?: null];
    if ($czas('manewr_do_utc') > $t) return ['rodzaj' => 'manewr', 'od' => $czas('manewr_od_utc'), 'do' => $czas('manewr_do_utc'), 'cel' => null];
    return null;
}

// Znane planety i księżyce wokół statku: w układzie (lot podświetlny, z położeniem w km od słońca) i poza nim (skok).
function kokpit_nawi_cele(array $u, array $o, int $t): array
{
    if (($o['x'] ?? null) === null || !tabela_sql_dostepna('mapa_planety')) return [];
    $x0 = (float) $o['x']; $y0 = (float) $o['y'];
    $widoczne = planety_widoczne_dla($u);
    $q = polaczenie_bazy()->prepare('SELECT id, nazwa, x, y FROM mapa_planety WHERE 1' . planety_sql_odkryte() . ' ORDER BY POW(x-?,2)+POW(y-?,2), ' . planety_sql_poboczna() . ', id LIMIT 120');
    $q->execute([$x0, $y0]);
    $uklad = function_exists('floty_uklad_dostepny') && floty_uklad_dostepny();
    $w = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $p) {
        $pid = (int) $p['id'];
        if (!isset($widoczne[$pid])) continue;
        $pc = hypot((float) $p['x'] - $x0, (float) $p['y'] - $y0);
        $wUkladzie = $pc < STREFA_UKLADU_PC;
        $k = null;
        if ($wUkladzie && $uklad) { try { $k = array_map(fn($v) => round((float) $v), floty_planeta_km($pid, $t)); } catch (Throwable $e) { $k = null; } }
        $w[] = ['id' => $pid, 'nazwa' => (string) $p['nazwa'], 'x' => (float) $p['x'], 'y' => (float) $p['y'], 'pc' => round($pc, 3),
            'uklad' => $wUkladzie, 'k' => $k, 'tu' => $pid === (int) ($o['planeta_id'] ?? 0)];
        if (count($w) >= KOKPIT_NAWI_CELE_MAKS) break;
    }
    return $w;
}

// Planeta, przy której statek będzie po wszystkich etapach (dla lądowisk ostatniego etapu).
function kokpit_nawi_planeta_konca(array $o, array $etapy): int
{
    $p = (int) ($o['planeta_id'] ?? 0);
    foreach ($etapy as $e) if (in_array($e['rodzaj'], ['lot', 'skok'], true)) $p = (int) ($e['cel_id'] ?? 0);
    return $p;
}

// Zamyka etap w toku, gdy statek przestał się ruszać. Zwraca true, gdy coś zmienił.
function kokpit_nawi_aktualizuj(array &$d, ?array $ruch, int $t): bool
{
    $wt = $d['w_toku'];
    if (!$wt || $ruch !== null || $t < (int) ($wt['od'] ?? 0) + 3) return false;
    $i = array_search((string) ($wt['etap'] ?? ''), array_column($d['etapy'], 'kod'), true);
    if ($i !== false) {
        $e = $d['etapy'][$i];
        array_splice($d['etapy'], $i, 1);
        $d['wykonane'][] = ['opis' => kokpit_nawi_opis($e), 'rodzaj' => $e['rodzaj'], 't' => $t];
        $d['wykonane'] = array_slice($d['wykonane'], -KOKPIT_NAWI_WYKONANE_MAKS);
    }
    $d['w_toku'] = null;
    $d['wyliczenie'] = null;
    return true;
}

function kokpit_nawi_opis(array $e): string
{
    $w = ['bliska' => 'bliska', 'srednia' => 'średnia', 'daleka' => 'daleka', 'krawedz' => 'krawędź układu'];
    return match ($e['rodzaj']) {
        'lot' => 'Lot → ' . ($e['nazwa'] ?? '?'),
        'skok' => 'Skok → ' . ($e['nazwa'] ?? '?') . ' (' . ($w[$e['wariant'] ?? ''] ?? 'bliska') . ')',
        'orbita' => 'Orbita: ' . ($w[$e['wariant'] ?? ''] ?? '?'),
        'ladowanie' => 'Lądowanie: ' . ($e['nazwa'] ?? '?'),
        default => '?',
    };
}

function kokpit_nawigacja(array $u): array
{
    $teraz = czas_teraz();
    if (function_exists('floty_aktualizuj_ruch')) floty_aktualizuj_ruch();
    $o = kokpit_statek($u);
    if (!$o) return ['statek' => null, 'teraz' => $teraz];
    $id = (int) $o['id'];
    $w = ['teraz' => $teraz, 'statek' => ['id' => $id, 'nazwa' => (string) $o['nazwa'], 'planeta' => (string) ($o['planeta'] ?? '') ?: null,
        'planeta_id' => (int) ($o['planeta_id'] ?? 0) ?: null, 'x' => isset($o['x']) ? (float) $o['x'] : null, 'y' => isset($o['y']) ? (float) $o['y'] : null,
        'podejscie' => (function_exists('floty_podejscie_teraz') ? floty_podejscie_teraz($o, $teraz) : null) ?? (($o['podejscie'] ?? '') ?: null),
        'ladowisko' => !empty($o['ladowisko_id']) ? (string) ($o['ladowisko'] ?? 'lądowisko') : null,
        'kurs' => function_exists('floty_kurs_teraz') ? round(floty_kurs_teraz($o, $teraz), 1) : (float) ($o['kurs_deg'] ?? 0)]];
    if (function_exists('wnetrze_w_sterowni') && !wnetrze_w_sterowni($u, $id)) return $w + ['odmowa' => 'Konsola działa w kokpicie. Przejdź do kokpitu.'];
    if (!function_exists('floty_lot')) return $w + ['odmowa' => 'Nawikomputer nie ma połączenia z napędem (brak modułu flot).'];
    $k = null;
    if (function_exists('floty_uklad_dostepny') && floty_uklad_dostepny() && function_exists('floty_poz_km')) {
        $poz = function_exists('floty_lot_pozycja') ? floty_lot_pozycja($id, $teraz) : null;
        $k = $poz && $poz[2] !== null ? [round($poz[2]), round($poz[3])] : floty_poz_km($o, $teraz);
        if ($poz) { $w['statek']['x'] = $poz[0]; $w['statek']['y'] = $poz[1]; }
    }
    $w['statek']['k'] = $k ? array_map(fn($v) => round((float) $v), $k) : null;
    $ruch = kokpit_nawi_ruch($o, $teraz);
    $d = kokpit_nawi_norm(wczytaj(kokpit_nawi_dok($id), []));
    $proba = $d;
    if (kokpit_nawi_aktualizuj($proba, $ruch, $teraz)) {
        $d = zmien(kokpit_nawi_dok($id), function (&$x) use ($ruch, $teraz) {
            $x = kokpit_nawi_norm($x);
            kokpit_nawi_aktualizuj($x, $ruch, $teraz);
            return $x;
        });
    }
    [$klasa, $stan, $automat] = floty_komputer([$id]);
    $konca = kokpit_nawi_planeta_konca($o, $d['etapy']);
    $ladowiska = $konca && function_exists('ladowanie_ladowiska') && function_exists('ladowanie_dostepne') && ladowanie_dostepne() ? ladowanie_ladowiska($u, $konca) : [];
    $wyl = $d['wyliczenie'];
    if ($wyl && ((int) ($wyl['t'] ?? 0) + KOKPIT_NAWI_WYLICZENIE_S < $teraz || ($wyl['etap'] ?? '') !== ($d['etapy'][0]['kod'] ?? ''))) $wyl = null;
    return $w + ['sterowanie' => kokpit_rozkazy($u, $o), 'komputer' => ['klasa' => $klasa, 'stan' => $stan, 'automat' => $automat],
        'ruch' => $ruch, 'cele' => kokpit_nawi_cele($u, $o, $teraz), 'ladowiska' => array_map(fn($l) => ['id' => $l['id'], 'nazwa' => $l['nazwa']], $ladowiska),
        'etapy' => array_map(fn($e) => $e + ['opis' => kokpit_nawi_opis($e)], $d['etapy']), 'w_toku' => $d['w_toku'], 'wyliczenie' => $wyl,
        'wykonane' => $d['wykonane'], 'nastawy' => $d['nastawy']];
}

// Wydaje (albo z $plan tylko wylicza) pierwszy etap planu zwykłym rozkazem ruchu.
function kokpit_nawi_rozkaz(array $u, array $o, array $e, bool $plan): array
{
    $id = (int) $o['id'];
    $t = czas_teraz();
    if ($e['rodzaj'] === 'skok') {
        $r = floty_rozkaz((string) $u['login'], ['obiekt_id' => $id, 'cel_planeta' => (string) $e['nazwa'], 'wariant' => (string) ($e['wariant'] ?? 'bliska'), 'dolec' => 1] + ($plan ? ['plan' => 1] : []));   // w studni: doleć i skocz
        return ['eta' => (int) $r['eta'], 'wejscie' => (int) ($r['wejscie'] ?? 0), 'obliczenia_s' => (int) ($r['obliczenia_s'] ?? 0),
            'manewr_s' => (int) ($r['manewr_s'] ?? 0), 'tryb' => (string) ($r['tryb'] ?? ''), 'paliwo' => $r['jednostki'][0]['paliwo'] ?? null];
    }
    if (function_exists('floty_blokada_hangaru')) floty_blokada_hangaru([$id]);
    if ($e['rodzaj'] === 'lot') {
        $r = floty_lot([$id], ['cel_planeta' => (string) $e['nazwa']] + ($plan ? ['plan' => 1] : []));
        return ['eta' => (int) $r['eta'], 'km' => (int) ($r['km'] ?? 0), 'predkosc_kms' => (int) ($r['predkosc_kms'] ?? 0), 'manewr_s' => (int) ($r['manewr_s'] ?? 0)];
    }
    if ($e['rodzaj'] === 'orbita') {
        if (empty($o['planeta_id']) && ($e['wariant'] ?? '') !== 'krawedz') blad('Statek nie jest przy planecie: orbitę zmienisz po dolocie.');
        if ($plan) {
            $z = (string) ((function_exists('floty_podejscie_teraz') ? floty_podejscie_teraz($o, $t) : null) ?? ($o['podejscie'] ?: 'daleka'));
            if ($z === $e['wariant']) blad('Statek już jest na tej orbicie.');
            // Kordon grawitacyjny: dolot w studni planety jest ślimaczy (floty_dolot, api/kordon.php).
            $s = floty_dolot_minuty($z, (string) $e['wariant'], 90.0) * 60;
            if (!empty($o['planeta_id']) && function_exists('kordon_dolot_s')) {
                $Rk = (float) (astro_cykl((string) (ruch_planeta((string) $o['planeta_id'])['nazwa'] ?? ''))['srednica_km'] ?? 12000) / 2;
                $s = max($s, kordon_dolot_s($Rk, $z, (string) $e['wariant']));
            }
            return ['eta' => $t + (int) round($s)];
        }
        $r = floty_dolot([$id], (string) $e['wariant']);
        return ['eta' => (int) ($r['koniec'] ?? $t)];
    }
    if (empty($o['planeta_id'])) blad('Statek nie jest przy planecie: lądować można po dolocie.');
    if ($plan) {
        $l = array_filter(ladowanie_ladowiska($u, (int) $o['planeta_id']), fn($x) => $x['id'] === (int) $e['lokacja_id']);
        if (!$l) blad('To lądowisko nie leży na planecie, przy której jest statek.');
        return ['eta' => null];
    }
    $r = floty_ladowanie([$id], (int) $e['lokacja_id']);
    return ['eta' => (int) ($r['koniec'] ?? $t)];
}

function kokpit_nawi_dzialaj(array $u, array $o, string $op, array $we): string
{
    $id = (int) $o['id'];
    $t = czas_teraz();
    $dok = kokpit_nawi_dok($id);
    if ($op === 'nastawy') {
        $n = kokpit_nawi_nastawy_popraw($we['nastawy'] ?? null);
        zmien($dok, function (&$x) use ($n) { $x = kokpit_nawi_norm($x); $x['nastawy'] = $n; return $x; });
        return '';
    }
    if (!kokpit_rozkazy($u, $o)) blad('Nawigacją steruje właściciel statku albo jego kapitan.', 403);
    $d = kokpit_nawi_norm(wczytaj($dok, []));
    if ($op === 'dodaj') {
        if (count($d['etapy']) >= KOKPIT_NAWI_ETAPY_MAKS) blad('Plan lotu ma już ' . KOKPIT_NAWI_ETAPY_MAKS . ' etapów.');
        $rodzaj = (string) ($we['rodzaj'] ?? '');
        if (!in_array($rodzaj, KOKPIT_NAWI_RODZAJE, true)) blad('Nieznany rodzaj etapu.');
        $e = ['kod' => bin2hex(random_bytes(4)), 'rodzaj' => $rodzaj];
        if ($rodzaj === 'lot' || $rodzaj === 'skok') {
            $pid = (int) ($we['cel_id'] ?? 0);
            $q = polaczenie_bazy()->prepare('SELECT id, nazwa FROM mapa_planety WHERE id = ?' . planety_sql_odkryte());
            $q->execute([$pid]);
            $p = $q->fetch(PDO::FETCH_ASSOC);
            if (!$p || !mapa_planeta_widoczna($pid, $u)) blad('Nawikomputer nie zna tego celu.');
            if ($pid === kokpit_nawi_planeta_konca($o, $d['etapy'])) blad('Statek będzie już przy ' . $p['nazwa'] . '.');
            $e += ['cel_id' => $pid, 'nazwa' => (string) $p['nazwa']];
            if ($rodzaj === 'skok') $e['wariant'] = in_array($we['wariant'] ?? '', NAV_WARIANTY, true) && $we['wariant'] !== 'krawedz' ? $we['wariant'] : 'bliska';
        } elseif ($rodzaj === 'orbita') {
            if (!in_array($we['wariant'] ?? '', NAV_WARIANTY, true)) blad('Wybierz orbitę.');
            $e['wariant'] = (string) $we['wariant'];
        } else {
            $pl = kokpit_nawi_planeta_konca($o, $d['etapy']);
            $l = $pl ? array_values(array_filter(ladowanie_ladowiska($u, $pl), fn($x) => $x['id'] === (int) ($we['lokacja_id'] ?? 0))) : [];
            if (!$l) blad('Nie znasz takiego lądowiska przy planecie końca trasy.');
            $e += ['lokacja_id' => $l[0]['id'], 'nazwa' => $l[0]['nazwa']];
        }
        zmien($dok, function (&$x) use ($e) { $x = kokpit_nawi_norm($x); $x['etapy'][] = $e; return $x; });
        return 'Dodano etap: ' . kokpit_nawi_opis($e) . '.';
    }
    if ($op === 'usun') {
        $kod = (string) ($we['kod'] ?? '');
        if ($d['w_toku'] && ($d['w_toku']['etap'] ?? '') === $kod) blad('Ten etap jest w toku. Najpierw go przerwij.');
        $usuniety = null;
        zmien($dok, function (&$x) use ($kod, &$usuniety) {
            $x = kokpit_nawi_norm($x);
            foreach ($x['etapy'] as $i => $e) if ($e['kod'] === $kod) { $usuniety = $e; array_splice($x['etapy'], $i, 1); break; }
            return $x;
        });
        if (!$usuniety) blad('Nie ma takiego etapu.');
        return 'Usunięto etap: ' . kokpit_nawi_opis($usuniety) . '.';
    }
    if ($op === 'wyczysc') {
        zmien($dok, function (&$x) { $x = kokpit_nawi_norm($x); $x['etapy'] = $x['w_toku'] ? array_values(array_filter($x['etapy'], fn($e) => $e['kod'] === $x['w_toku']['etap'])) : []; $x['wyliczenie'] = null; return $x; });
        return 'Plan lotu wyczyszczony.';
    }
    if ($op === 'stop') {
        $ruch = kokpit_nawi_ruch($o, $t);
        if (!$ruch) blad('Statek się nie rusza.');
        if ($ruch['rodzaj'] === 'skok') floty_przerwij_skok($u, (int) $ruch['rozkaz_id']);
        elseif ($ruch['rodzaj'] === 'lot') floty_lot_przerwij([$id]);
        else blad('Tego manewru nie da się przerwać — poczekaj do końca.');
        zmien($dok, function (&$x) { $x = kokpit_nawi_norm($x); $x['w_toku'] = null; $x['wyliczenie'] = null; return $x; });
        return $ruch['rodzaj'] === 'skok' ? 'Przerwanie skoku: nawikomputer liczy wyjście awaryjne.' : 'Lot przerwany.';
    }
    if ($op !== 'wyznacz' && $op !== 'start') blad('Nieznane polecenie nawikomputera.');
    $e = $d['etapy'][0] ?? null;
    if (!$e) blad('Plan lotu jest pusty. Dodaj etap.');
    if ($d['w_toku']) blad('Etap jest w toku. Poczekaj na koniec albo go przerwij.');
    if (kokpit_nawi_ruch($o, $t)) blad('Statek jest w ruchu. Poczekaj na koniec manewru.');
    if ($op === 'wyznacz') {
        $r = kokpit_nawi_rozkaz($u, $o, $e, true);
        zmien($dok, function (&$x) use ($r, $e, $t) { $x = kokpit_nawi_norm($x); $x['wyliczenie'] = $r + ['etap' => $e['kod'], 't' => $t]; return $x; });
        return 'Kurs wyznaczony: ' . kokpit_nawi_opis($e) . ($r['eta'] ? ', ETA ' . sl_data_gry((int) $r['eta']) : '') . '.';
    }
    $wyl = $d['wyliczenie'];
    if ($e['rodzaj'] === 'skok' && (!$wyl || ($wyl['etap'] ?? '') !== $e['kod'] || (int) $wyl['t'] + KOKPIT_NAWI_WYLICZENIE_S < $t)) {
        blad('Skok wymaga świeżo wyznaczonego kursu. Wciśnij „Wyznacz kurs”.');
    }
    $r = kokpit_nawi_rozkaz($u, $o, $e, false);
    zmien($dok, function (&$x) use ($e, $t, $r) { $x = kokpit_nawi_norm($x); $x['w_toku'] = ['etap' => $e['kod'], 'od' => $t, 'eta' => $r['eta']]; $x['wyliczenie'] = null; return $x; });
    return 'Start: ' . kokpit_nawi_opis($e) . '.';
}

// ---------- maszynownia (stanowisko 3) ----------
// Napęd, paliwo i uszkodzenia statku na jednym pulpicie. Dane z istniejących mechanik: podzespoły i paliwo
// (poklad_podzespoly, mapa_naped_jednostki), naprawa polowa (poklad_naprawa_polowa — test Mechaniki raz na 12 h),
// stocznia naprawcza (floty_naprawy_*) i alarm okrętu (okrety_alarmy, migracja 099). Tankowania w przestrzeni nie ma:
// paliwo uzupełnia obsługa naziemna na lądowisku. Dokument `kokpit_maszynownia_<id statku>`: nastawy pulpitu
// (rezerwa paliwa w %, ostrzeganie, wybrana strefa).

const KOKPIT_MASZ_STREFY = ['reaktor', 'hipernaped', 'oslony', 'kadlub', 'komputer'];

function kokpit_masz_dok(int $id): string
{
    return 'kokpit_maszynownia_' . $id;
}

function kokpit_masz_nastawy_popraw($n): array
{
    $n = is_array($n) ? $n : [];
    $r = is_numeric($n['rezerwa'] ?? null) ? (int) round((float) $n['rezerwa'] / 5) * 5 : 20;
    return ['rezerwa' => max(0, min(50, $r)), 'ostrzegaj' => array_key_exists('ostrzegaj', $n) ? (bool) $n['ostrzegaj'] : true,
        'strefa' => in_array($n['strefa'] ?? '', KOKPIT_MASZ_STREFY, true) ? (string) $n['strefa'] : 'reaktor'];
}

function kokpit_masz_alarm(int $id): ?array
{
    if (!tabela_sql_dostepna('okrety_alarmy')) return null;
    $q = polaczenie_bazy()->prepare('SELECT poziom, powod, ogloszono_utc, ogloszony_przez FROM okrety_alarmy WHERE obiekt_id = ?');
    $q->execute([$id]);
    $a = $q->fetch(PDO::FETCH_ASSOC);
    return $a ? ['poziom' => (string) $a['poziom'], 'powod' => (string) $a['powod'], 'od' => czas_z_utc((string) $a['ogloszono_utc']), 'kto' => (string) $a['ogloszony_przez']] : null;
}

function kokpit_maszynownia(array $u): array
{
    $teraz = czas_teraz();
    if (function_exists('floty_aktualizuj_ruch')) floty_aktualizuj_ruch();
    $o = kokpit_statek($u);
    if (!$o) return ['statek' => null, 'teraz' => $teraz];
    $id = (int) $o['id'];
    $w = ['teraz' => $teraz, 'statek' => ['id' => $id, 'nazwa' => (string) $o['nazwa'], 'klasa' => (string) ($o['klasa'] ?? ''),
        'planeta' => (string) ($o['planeta'] ?? '') ?: null, 'ladowisko' => !empty($o['ladowisko_id'])]];
    if (function_exists('wnetrze_w_sterowni') && !wnetrze_w_sterowni($u, $id)) return $w + ['odmowa' => 'Konsola działa w kokpicie. Przejdź do kokpitu.'];
    $p = function_exists('poklad_podzespoly') ? poklad_podzespoly($id) : null;
    if (!$p) return $w + ['odmowa' => 'Ten statek nie ma profilu napędu.'];
    $q = polaczenie_bazy()->prepare('SELECT * FROM mapa_naped_jednostki WHERE obiekt_id = ?');
    $q->execute([$id]);
    $n = $q->fetch(PDO::FETCH_ASSOC) ?: [];
    $naPc = max(0.0001, (float) ($n['paliwo_na_parsek'] ?? 0.01));
    $d = wczytaj(kokpit_masz_dok($id), []);
    $nastawy = kokpit_masz_nastawy_popraw($d['nastawy'] ?? null);
    $uid = (string) $u['id'];
    $ost = (int) (karta($uid)['naprawy_polowe'][$id] ?? 0);
    $mech = poklad_ranga_umiejetnosci($u, 'mechanika');
    $stocznia = null;
    if (function_exists('floty_naprawy_okretu')) {
        $kolejka = floty_naprawy_okretu($id);
        $mozna = $kolejka ? null : floty_naprawy_mozliwosc($id);
        $stocznia = ['kolejka' => $kolejka, 'powod' => $mozna['powod'] ?? null, 'stocznia' => $mozna['stocznia'] ?? null,
            'uszkodzenia' => $mozna['uszkodzenia'] ?? null];
    }
    $podz = [];
    foreach ($p['podzespoly'] as $k => [$nazwa, $wartosc]) $podz[$k] = ['nazwa' => $nazwa, 'wartosc' => $wartosc];
    return $w + ['sterowanie' => kokpit_rozkazy($u, $o), 'nastawy' => $nastawy, 'podzespoly' => $podz,
        'naped' => ['moc_reaktora' => (float) ($n['moc_reaktora'] ?? 100), 'moc_hipernapedu' => (float) ($n['moc_hipernapedu'] ?? 80),
            'klasa_hipernapedu' => (float) ($n['klasa_hipernapedu'] ?? 1), 'podswietlna_kms' => isset($n['predkosc_podswietlna_kms']) ? (float) $n['predkosc_podswietlna_kms'] : null,
            'obrot' => isset($n['obrot_deg_na_min']) ? (float) $n['obrot_deg_na_min'] : null, 'jakosc' => $p['jakosc'],
            'moc_pulpitu' => round(kokpit_moc_reaktora($id) ?? KOKPIT_REAKTOR_MOC_NOM, 4)],
        'paliwo' => ['stan' => $p['paliwo'], 'maks' => $p['paliwo_maks'], 'na_pc' => $naPc, 'zasieg_pc' => round($p['paliwo'] / $naPc, 1),
            'do_rezerwy_pc' => round(max(0.0, $p['paliwo'] - $p['paliwo_maks'] * $nastawy['rezerwa'] / 100) / $naPc, 1)],
        'komputer' => $p['komputer'],
        'polowa' => ['mechanika' => $mech, 'szansa' => min(90, 45 + 10 * $mech), 'maks' => NAPRAWA_POLOWA_MAKS,
            'nastepna' => $ost + NAPRAWA_POLOWA_PRZERWA_S > $teraz ? $ost + NAPRAWA_POLOWA_PRZERWA_S : null],
        'stocznia' => $stocznia, 'alarm' => kokpit_masz_alarm($id)];
}

function kokpit_masz_dzialaj(array $u, array $o, string $op, array $we): string
{
    $id = (int) $o['id'];
    if ($op === 'nastawy') {
        $n = kokpit_masz_nastawy_popraw($we['nastawy'] ?? null);
        zmien(kokpit_masz_dok($id), function (&$x) use ($n) { $x = is_array($x) ? $x : []; $x['nastawy'] = $n; return $x; });
        return '';
    }
    if ($op === 'napraw') {
        // Naprawa polowa: każdy w kokpicie (to praca rąk z umiejętnością Mechaniki, nie rozkaz).
        $r = poklad_naprawa_polowa($u, $id, (string) ($we['podzespol'] ?? ''));
        return $r['udane'] ? "Naprawa udana: {$r['podzespol']} {$r['od']}% → {$r['do']}% (szansa {$r['szansa']}%)."
            : "Naprawa nieudana: {$r['podzespol']} {$r['od']}% → {$r['do']}%. Spróbuj za 12 godzin.";
    }
    if (!kokpit_rozkazy($u, $o)) blad('To decyzja właściciela statku albo jego kapitana.', 403);
    if ($op === 'stocznia') {
        if (!function_exists('floty_naprawy_zglos')) blad('Stocznie naprawcze nie są dostępne.');
        $r = floty_naprawy_zglos((string) $u['login'], [$id]);
        return 'Statek oddany do naprawy: ' . ($r['naprawa']['stocznia'] ?? 'stocznia') . (isset($r['naprawa']['koniec']) ? ', prognoza końca ' . sl_data_gry((int) $r['naprawa']['koniec']) : '') . '.';
    }
    if ($op === 'odbierz') {
        if (!function_exists('floty_naprawy_przerwij')) blad('Stocznie naprawcze nie są dostępne.');
        floty_naprawy_przerwij([$id]);
        return 'Statek odebrany z doku. Naprawione podzespoły zostają naprawione.';
    }
    if ($op === 'alarm') {
        if (!tabela_sql_dostepna('okrety_alarmy')) blad('Alarmy okrętów wymagają migracji 099.');
        $poziom = (string) ($we['poziom'] ?? '');
        $db = polaczenie_bazy();
        if ($poziom === '') {
            $db->prepare('DELETE FROM okrety_alarmy WHERE obiekt_id = ?')->execute([$id]);
            return 'Alarm odwołany.';
        }
        if (!in_array($poziom, ['zolty', 'czerwony'], true)) blad('Nieznany poziom alarmu.');
        $powod = mb_substr(trim((string) ($we['powod'] ?? '')) ?: 'Ogłoszony z maszynowni.', 0, 400);
        $db->prepare('INSERT INTO okrety_alarmy (obiekt_id, poziom, powod, kontakt_json, ogloszono_utc, ogloszony_przez) VALUES (?,?,?,NULL,?,?)
            ON DUPLICATE KEY UPDATE poziom=VALUES(poziom), powod=VALUES(powod), ogloszono_utc=VALUES(ogloszono_utc), ogloszony_przez=VALUES(ogloszony_przez)')
            ->execute([$id, $poziom, $powod, czas_utc(czas_teraz()), (string) $u['login']]);
        return $poziom === 'czerwony' ? 'CZERWONY ALARM ogłoszony.' : 'Żółty alarm ogłoszony.';
    }
    blad('Nieznane polecenie maszynowni.');
}

// ---------- uzbrojenie (stanowisko 5) ----------
// Nastawy uzbrojenia: grupy broni (włączona, Hz, stożek ostrzału), tryb ognia, cel z radaru, synchronizacje
// (osłony, radar, IFF), przełącznik UZBROJENIE i zapas rakiet. Poza bitwą broń nie strzela (MECHANIKA.md 11.5:
// rozkazy baterii działają tylko w symulacji): pulpit szykuje statek do walki, a uzbrojone baterie biorą moc reaktora
// jak osłony (kokpit_pobor_uzbrojenia, doliczany do obciążenia w api/sceny.php). Na lądowisku broń jest zablokowana;
// rakiety uzupełnia tam obsługa naziemna. Dokument `kokpit_uzbrojenie_<id statku>`.
// Mechanika jak w js/aplikacje/uzbrojenie_panel.js (GRUPY, TRYBY, poborUzbrojenia): zmiana tu = zmiana tam.

const KOKPIT_UZBR_GRUPY = [
    'dziob' => ['hz' => true, 'stozki' => [15, 30], 'pobor' => 0.10],
    'wiez_g' => ['hz' => true, 'stozki' => [30, 60, 360], 'pobor' => 0.05],
    'wiez_d' => ['hz' => true, 'stozki' => [30, 60, 360], 'pobor' => 0.05],
    'rakiety' => ['hz' => false, 'stozki' => [30, 60], 'pobor' => 0.01],
    'jon' => ['hz' => true, 'stozki' => [15, 30], 'pobor' => 0.08],
];
const KOKPIT_UZBR_TRYBY = ['salwa' => 1.0, 'pojedynczy' => 0.6, 'zaporowy' => 1.3, 'wstrzymaj' => 0.15];
const KOKPIT_UZBR_RAKIETY = [8, 16]; // wyrzutnia, zapas

function kokpit_uzbr_dok(int $id): string
{
    return 'kokpit_uzbrojenie_' . $id;
}

function kokpit_uzbr_nastawy_popraw($n): array
{
    $n = is_array($n) ? $n : [];
    $g = is_array($n['grupy'] ?? null) ? $n['grupy'] : [];
    $w = ['grupy' => []];
    foreach (KOKPIT_UZBR_GRUPY as $k => $def) {
        $x = is_array($g[$k] ?? null) ? $g[$k] : [];
        $hz = is_numeric($x['hz'] ?? null) ? (float) $x['hz'] : 600;
        $s = is_numeric($x['stozek'] ?? null) ? (int) $x['stozek'] : 0;
        $w['grupy'][$k] = ['wl' => array_key_exists('wl', $x) ? (bool) $x['wl'] : $k !== 'jon',
            'hz' => (int) (round(max(0.0, min((float) KOKPIT_HZ_MAKS, $hz)) / 10) * 10),
            'stozek' => max(0, min(count($def['stozki']) - 1, $s))];
    }
    $w['grupa'] = array_key_exists((string) ($n['grupa'] ?? ''), KOKPIT_UZBR_GRUPY) ? (string) $n['grupa'] : 'dziob';
    $w['tryb'] = array_key_exists((string) ($n['tryb'] ?? ''), KOKPIT_UZBR_TRYBY) ? (string) $n['tryb'] : 'wstrzymaj';
    $w['uzbrojone'] = !empty($n['uzbrojone']);
    $sy = is_array($n['sync'] ?? null) ? $n['sync'] : [];
    $w['sync'] = ['oslony' => !empty($sy['oslony']), 'radar' => !empty($sy['radar']), 'iff' => !array_key_exists('iff', $sy) || !empty($sy['iff'])];
    $cel = trim((string) ($n['cel'] ?? ''));
    $w['cel'] = $cel === '' ? null : mb_substr($cel, 0, 64);
    return $w;
}

// Średni Hz przednich ćwiartek osłon (synchronizacja baterii z osłonami).
function kokpit_uzbr_hz_oslon(int $id): int
{
    $o = kokpit_nastawy($id);
    return (int) round(($o['hz']['LP'] + $o['hz']['PP']) / 2);
}

// Pobór uzbrojenia jako część mocy reaktora (0–~0,38); 0, gdy broń zabezpieczona albo nikt nie ustawiał pulpitu.
function kokpit_pobor_uzbrojenia(int $id, ?array $n = null): float
{
    if ($n === null) {
        $d = wczytaj(kokpit_uzbr_dok($id), []);
        if (!is_array($d['nastawy'] ?? null)) return 0.0;
        $n = kokpit_uzbr_nastawy_popraw($d['nastawy']);
    }
    if (!$n['uzbrojone']) return 0.0;
    $hzOslon = $n['sync']['oslony'] ? kokpit_uzbr_hz_oslon($id) : null;
    $suma = 0.0;
    foreach (KOKPIT_UZBR_GRUPY as $k => $def) {
        $g = $n['grupy'][$k];
        if (!$g['wl']) continue;
        $hz = $def['hz'] ? ($hzOslon ?? $g['hz']) / KOKPIT_HZ_MAKS : 1.0;
        $suma += $def['pobor'] * $hz * KOKPIT_UZBR_TRYBY[$n['tryb']];
    }
    return $suma;
}

function kokpit_uzbrojenie(array $u): array
{
    $teraz = czas_teraz();
    if (function_exists('floty_aktualizuj_ruch')) floty_aktualizuj_ruch();
    $o = kokpit_statek($u);
    if (!$o) return ['statek' => null, 'teraz' => $teraz];
    $id = (int) $o['id'];
    $ladowisko = !empty($o['ladowisko_id']);
    $w = ['teraz' => $teraz, 'statek' => ['id' => $id, 'nazwa' => (string) $o['nazwa'], 'klasa' => (string) ($o['klasa'] ?? ''),
        'planeta' => (string) ($o['planeta'] ?? '') ?: null, 'ladowisko' => $ladowisko]];
    if (function_exists('wnetrze_w_sterowni') && !wnetrze_w_sterowni($u, $id)) return $w + ['odmowa' => 'Konsola działa w kokpicie. Przejdź do kokpitu.'];
    $d = wczytaj(kokpit_uzbr_dok($id), []);
    $n = kokpit_uzbr_nastawy_popraw($d['nastawy'] ?? null);
    $r = is_array($d['rakiety'] ?? null) ? $d['rakiety'] : KOKPIT_UZBR_RAKIETY;
    $reaktor = kokpit_reaktor_nastawy($id);
    return $w + ['sterowanie' => kokpit_rozkazy($u, $o), 'nastawy' => $n,
        'rakiety' => ['wyrzutnia' => max(0, min(KOKPIT_UZBR_RAKIETY[0], (int) ($r[0] ?? 0))), 'zapas' => max(0, min(KOKPIT_UZBR_RAKIETY[1], (int) ($r[1] ?? 0))),
            'maks' => KOKPIT_UZBR_RAKIETY],
        'pobor' => round(kokpit_pobor_uzbrojenia($id, $n), 4), 'oslony_pobor' => round(kokpit_pobor_oslon($id), 4),
        'oslony_hz' => kokpit_uzbr_hz_oslon($id), 'moc' => round(kokpit_moc_reaktora($id) ?? KOKPIT_REAKTOR_MOC_NOM, 4),
        'podzial' => $reaktor['podzial'], 'radar' => kokpit_radar($u, $o), 'alarm' => kokpit_masz_alarm($id)];
}

function kokpit_uzbr_dzialaj(array $u, array $o, string $op, array $we): string
{
    $id = (int) $o['id'];
    $ladowisko = !empty($o['ladowisko_id']);
    if ($op === 'uzupelnij') {
        // Uzupełnienie rakiet: obsługa naziemna na lądowisku, zamawia każdy w kokpicie.
        if (!$ladowisko) blad('Rakiety uzupełnia obsługa naziemna na lądowisku.');
        zmien(kokpit_uzbr_dok($id), function (&$x) { $x = is_array($x) ? $x : []; $x['rakiety'] = KOKPIT_UZBR_RAKIETY; return $x; });
        return 'Obsługa naziemna uzupełniła rakiety: wyrzutnia ' . KOKPIT_UZBR_RAKIETY[0] . ', zapas ' . KOKPIT_UZBR_RAKIETY[1] . '.';
    }
    if ($op !== 'nastawy') blad('Nieznane polecenie uzbrojenia.');
    if (!kokpit_rozkazy($u, $o)) blad('Uzbrojeniem steruje właściciel statku albo jego kapitan.', 403);
    $n = kokpit_uzbr_nastawy_popraw($we['nastawy'] ?? null);
    $komunikat = '';
    if ($n['uzbrojone'] && $ladowisko) { $n['uzbrojone'] = false; $komunikat = 'Na lądowisku broń jest zablokowana.'; }
    zmien(kokpit_uzbr_dok($id), function (&$x) use ($n, $u) { $x = is_array($x) ? $x : []; $x['nastawy'] = $n; $x['kto'] = (string) $u['login']; return $x; });
    return $komunikat;
}

// ---------- obsługa ----------

// Statek, przy którym postać może pracować na konsoli (w kokpicie), albo odpowiedź bez statku / z odmową.
function kokpit_stan(array $u): array
{
    $teraz = czas_teraz();
    if (function_exists('floty_aktualizuj_ruch')) floty_aktualizuj_ruch();
    $o = kokpit_statek($u);
    if (!$o) return ['statek' => null, 'teraz' => $teraz];
    $id = (int) $o['id'];
    $w = ['teraz' => $teraz, 'statek' => ['id' => $id, 'nazwa' => (string) $o['nazwa'], 'klasa' => (string) ($o['klasa'] ?? '')]];
    if (function_exists('wnetrze_w_sterowni') && !wnetrze_w_sterowni($u, $id)) return $w + ['odmowa' => 'Konsola działa w kokpicie. Przejdź do kokpitu.'];
    return $w + ['liczniki' => liczniki_postaci((string) $u['id']), 'radar' => kokpit_radar($u, $o),
        'oslony' => ['nastawy' => kokpit_nastawy($id), 'sterowanie' => ($ster = kokpit_rozkazy($u, $o)), 'pobor' => round(kokpit_pobor_oslon($id), 4)],
        'reaktor' => ['nastawy' => kokpit_reaktor_nastawy($id), 'sterowanie' => $ster, 'moc' => round(kokpit_moc_reaktora($id) ?? KOKPIT_REAKTOR_MOC_NOM, 4)]];
}

function obsluz_kokpit(string $akcja, bool $post): void
{
    if (!in_array($akcja, ['kokpit_stan', 'kokpit_oslony', 'kokpit_reaktor', 'kokpit_biblioteka', 'kokpit_nawigacja', 'kokpit_maszynownia', 'kokpit_uzbrojenie'], true)) return;
    if (!in_array($akcja, ['kokpit_biblioteka', 'kokpit_nawigacja', 'kokpit_maszynownia', 'kokpit_uzbrojenie'], true) && $post === ($akcja === 'kokpit_stan')) blad('Zła metoda.', 405);
    $u = wymagaj_logowania();
    if ($akcja === 'kokpit_stan') odpowiedz(kokpit_stan($u));
    if ($akcja === 'kokpit_biblioteka' && !$post) odpowiedz(kokpit_biblioteka($u));
    if ($akcja === 'kokpit_nawigacja' && !$post) odpowiedz(kokpit_nawigacja($u));
    if ($akcja === 'kokpit_maszynownia' && !$post) odpowiedz(kokpit_maszynownia($u));
    if ($akcja === 'kokpit_uzbrojenie' && !$post) odpowiedz(kokpit_uzbrojenie($u));

    $o = kokpit_statek($u);
    if (!$o) blad("Nie jesteś na pokładzie Kom'rka.", 409);
    $id = (int) $o['id'];
    if (function_exists('wnetrze_w_sterowni') && !wnetrze_w_sterowni($u, $id)) blad('Konsola działa w kokpicie.', 409);
    if ($akcja === 'kokpit_biblioteka') {
        // Bibliotekę obsługuje każdy w kokpicie (to baza danych, nie sterowanie statkiem).
        $we = wejscie();
        $komunikat = kokpit_bibl_dzialaj($u, $o, (string) ($we['op'] ?? 'nastawy'), $we);
        odpowiedz(['ok' => true, 'komunikat' => $komunikat] + kokpit_biblioteka($u));
    }
    if ($akcja === 'kokpit_nawigacja') {
        // Nastawy pulpitu zmienia każdy w kokpicie; rozkazy ruchu — tylko kto steruje statkiem (kokpit_nawi_dzialaj).
        $we = wejscie();
        $komunikat = kokpit_nawi_dzialaj($u, $o, (string) ($we['op'] ?? 'nastawy'), $we);
        odpowiedz(['ok' => true, 'komunikat' => $komunikat] + kokpit_nawigacja($u));
    }
    if ($akcja === 'kokpit_maszynownia') {
        // Nastawy i naprawa polowa — każdy w kokpicie; stocznia i alarm — kto steruje statkiem (kokpit_masz_dzialaj).
        $we = wejscie();
        $komunikat = kokpit_masz_dzialaj($u, $o, (string) ($we['op'] ?? 'nastawy'), $we);
        odpowiedz(['ok' => true, 'komunikat' => $komunikat] + kokpit_maszynownia($u));
    }
    if ($akcja === 'kokpit_uzbrojenie') {
        // Nastawy — kto steruje statkiem; uzupełnienie rakiet — każdy w kokpicie (kokpit_uzbr_dzialaj).
        $we = wejscie();
        $komunikat = kokpit_uzbr_dzialaj($u, $o, (string) ($we['op'] ?? 'nastawy'), $we);
        odpowiedz(['ok' => true, 'komunikat' => $komunikat] + kokpit_uzbrojenie($u));
    }
    if ($akcja === 'kokpit_reaktor') {
        if (!kokpit_rozkazy($u, $o)) blad('Reaktorem steruje właściciel statku albo jego kapitan.', 403);
        $n = kokpit_reaktor_popraw(wejscie()['nastawy'] ?? null);
        zmien('kokpit_reaktor', function (&$d) use ($id, $n, $u) {
            $d[(string) $id] = $n + ['zmieniono' => czas_teraz(), 'kto' => (string) $u['login']];
        });
        odpowiedz(['ok' => true, 'nastawy' => $n, 'moc' => round(kokpit_moc_reaktora($id) ?? KOKPIT_REAKTOR_MOC_NOM, 4)]);
    }
    if (!kokpit_rozkazy($u, $o)) blad('Osłonami steruje właściciel statku albo jego kapitan.', 403);
    $n = kokpit_nastawy_popraw(wejscie()['nastawy'] ?? null);
    zmien('kokpit_oslony', function (&$d) use ($id, $n, $u) {
        $d[(string) $id] = $n + ['zmieniono' => czas_teraz(), 'kto' => (string) $u['login']];
    });
    odpowiedz(['ok' => true, 'nastawy' => $n, 'pobor' => round(kokpit_pobor_oslon($id), 4)]);
}
