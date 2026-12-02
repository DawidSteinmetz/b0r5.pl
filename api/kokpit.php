<?php
// KOKPIT KOM'RKA: konsola osłon (aplikacja Kokpit, js/aplikacje/kokpit.js; panel i mechanika osłon:
// js/aplikacje/kokpit_panel.js, podgląd bez serwera: gm/komrk-panel.html). Tylko gra właściwa.
//
//   GET  api/?a=kokpit_stan                → {statek|null, odmowa?, liczniki, radar, oslony: {nastawy, sterowanie, pobor}, teraz}
//   POST api/?a=kokpit_oslony {nastawy}    zapis nastaw osłon (suwaki Hz, pokrętła odległości, przełączniki trybów)
//   POST api/?a=kokpit_reaktor {nastawy}   zapis nastaw głównego reaktora (aplikacja Reaktor, js/aplikacje/reaktor.js;
//                                          pulpit i mechanika: js/aplikacje/reaktor_panel.js, podgląd: gm/reaktor-panel.html)
//
// Panel działa w kokpicie (sterowni) statku klasy Kom'rk; poza kokpitem przychodzi tylko `odmowa`.
// Liczniki (reaktor, osłony, kadłub) dostaje ten, kto widzi wskaźniki okrętu (kapitan albo gość za zgodą:
// liczniki_postaci). Radar: kontakty z radar_kontakty() i własne jednostki w zasięgu radaru statku — nic ponad mapę.
// Nastawy osłon zmienia właściciel, kapitan, dowódca floty, konto z dostępem do statku albo MG; reszta widzi.
// Nastawy leżą w dokumencie `kokpit_oslony` (datapad_dane) pod id statku. Pobór osłon dolicza się do obciążenia reaktora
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
    if (!in_array($akcja, ['kokpit_stan', 'kokpit_oslony', 'kokpit_reaktor'], true)) return;
    if ($post === ($akcja === 'kokpit_stan')) blad('Zła metoda.', 405);
    $u = wymagaj_logowania();
    if ($akcja === 'kokpit_stan') odpowiedz(kokpit_stan($u));

    $o = kokpit_statek($u);
    if (!$o) blad("Nie jesteś na pokładzie Kom'rka.", 409);
    $id = (int) $o['id'];
    if (function_exists('wnetrze_w_sterowni') && !wnetrze_w_sterowni($u, $id)) blad('Konsola działa w kokpicie.', 409);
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
