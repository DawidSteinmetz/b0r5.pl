<?php
// KOKPIT KOM'RKA: dane dla panelu pokładowego (aplikacja Kokpit, js/aplikacje/kokpit.js; panel rysuje
// js/aplikacje/kokpit_panel.js, podgląd z symulacją: gm/komrk-panel.html). Tylko gra właściwa.
//
//   GET api/?a=kokpit_stan → {statek|null, odmowa?, liczniki, naped, ruch, radar, ladownia, bitwa, teraz}
//
// Panel działa w kokpicie (sterowni) statku klasy Kom'rk; poza kokpitem przychodzi tylko `odmowa`.
// Liczniki (reaktor, paliwo, osłony, kadłub, odliczanie) i napęd dostaje tylko ten, kto widzi wskaźniki okrętu
// (kapitan albo gość za zgodą: liczniki_postaci). Radar to kontakty z radar_kontakty() i własne jednostki w zasięgu
// radaru tego statku, więc kokpit nie pokazuje niczego, czego gracz nie zobaczyłby na mapie.

declare(strict_types=1);

const KOKPIT_MIEJSCA = 24;        // Kom'rk: miejsca desantu w ładowni
const KOKPIT_KONTAKTY_MAKS = 40;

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

function kokpit_naped(int $id): ?array
{
    if (!tabela_sql_dostepna('mapa_naped_jednostki')) return null;
    $q = polaczenie_bazy()->prepare('SELECT * FROM mapa_naped_jednostki WHERE obiekt_id = ?');
    $q->execute([$id]);
    $n = $q->fetch(PDO::FETCH_ASSOC);
    if (!$n) return null;
    $liczba = fn($k) => isset($n[$k]) && $n[$k] !== '' ? (float) $n[$k] : null;
    return ['moc_reaktora' => $liczba('moc_reaktora'), 'moc_hipernapedu' => $liczba('moc_hipernapedu'),
        'sprawnosc_reaktora' => $liczba('sprawnosc_reaktora'), 'sprawnosc_hipernapedu' => $liczba('sprawnosc_hipernapedu'),
        'klasa_hipernapedu' => $liczba('klasa_hipernapedu')];
}

// Ruch: kurs i manewr, lot podświetlny, lądowisko, atmosfera (jak na mapie) oraz orbita, wznoszenie i skok.
function kokpit_ruch(array $o, int $teraz): array
{
    $r = mapa_kurs_pola($o) + ['planeta' => $o['planeta'] ?? null];
    if (function_exists('floty_podejscie_teraz')) $r['podejscie'] = floty_podejscie_teraz($o, $teraz) ?? (($o['podejscie'] ?? null) ?: null);
    $r['wznosi'] = defined('START_WZNOSZENIE_S') && czas_z_utc($o['start_utc'] ?? null) + START_WZNOSZENIE_S > $teraz;
    if (tabela_sql_dostepna('mapa_rozkazy_skokow_jednostki')) {
        $q = polaczenie_bazy()->prepare("SELECT COALESCE(r.wejscie_utc, r.wydano_utc) FROM mapa_rozkazy_skokow_jednostki j
            JOIN mapa_rozkazy_skokow r ON r.id = j.rozkaz_id WHERE j.obiekt_id = ? AND j.status = 'w_nadprzestrzeni' AND r.status = 'w_nadprzestrzeni' LIMIT 1");
        $q->execute([(int) $o['id']]);
        $wejscie = $q->fetchColumn();
        // Tylko czy skok trwa i czy już w nadprzestrzeni; czasy są w licznikach (dla uprawnionych).
        if ($wejscie !== false) $r['skok'] = ['w_nadprzestrzeni' => czas_z_utc((string) $wejscie) <= $teraz];
    }
    return $r;
}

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

function kokpit_ladownia(int $id): array
{
    $osoby = 0;
    foreach (uzytkownicy() as $k) if (($k['rola'] ?? '') !== 'mg' && bitwa_na_pokladzie($k) === $id) $osoby++;
    return ['osoby' => $osoby, 'miejsca' => KOKPIT_MIEJSCA, 'ladunek' => count((array) (wczytaj('ladownie', [])[$id] ?? []))];
}

function kokpit_w_bitwie(int $id): bool
{
    if (!tabela_sql_dostepna('mapa_bitwy') || !tabela_sql_dostepna('mapa_bitwy_uczestnicy')) return false;
    $q = polaczenie_bazy()->prepare("SELECT 1 FROM mapa_bitwy_uczestnicy bu JOIN mapa_bitwy b ON b.id = bu.bitwa_id
        WHERE bu.obiekt_id = ? AND b.status = 'aktywna' LIMIT 1");
    $q->execute([$id]);
    return (bool) $q->fetchColumn();
}

function kokpit_stan(array $u): array
{
    $teraz = czas_teraz();
    if (function_exists('floty_aktualizuj_ruch')) floty_aktualizuj_ruch();
    $o = kokpit_statek($u);
    if (!$o) return ['statek' => null, 'teraz' => $teraz];
    $id = (int) $o['id'];
    $w = ['teraz' => $teraz, 'statek' => ['id' => $id, 'nazwa' => (string) $o['nazwa'], 'klasa' => (string) ($o['klasa'] ?? '')]];
    if (function_exists('wnetrze_w_sterowni') && !wnetrze_w_sterowni($u, $id)) return $w + ['odmowa' => 'Panel działa w kokpicie. Przejdź do kokpitu.'];
    $l = liczniki_postaci((string) $u['id']);
    return $w + ['liczniki' => $l, 'naped' => $l !== null ? kokpit_naped($id) : null, 'ruch' => kokpit_ruch($o, $teraz),
        'radar' => kokpit_radar($u, $o), 'ladownia' => kokpit_ladownia($id), 'bitwa' => kokpit_w_bitwie($id)];
}

function obsluz_kokpit(string $akcja, bool $post): void
{
    if ($akcja !== 'kokpit_stan') return;
    if ($post) blad('Zła metoda.', 405);
    odpowiedz(kokpit_stan(wymagaj_logowania()));
}
