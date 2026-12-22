<?php
// Lot ręczny okrętu w realnej grze (narzedzia/mostek/MECHANIKA.md 11.5). Te same zasady napędu co w symulacji
// (silnik.py ster_okretu, mnoznik_skretu): ciąg silników głównych burt i środkowego z zakresami, różnica ciągu burt
// skręca okręt po łuku, trym odchylenia, dysze manewrowe (przesuw pod skosem), prędkość kątowa skrętu z silników
// manewrowych, przechył, wzmocnienia, blokada Anchor/Lock — ale w skali prędkości przelotowej układu (pełny ciąg =
// prędkość przelotowa w układzie, przyspieszenie z profilu — ISD 2300 g, skręt z napędu jednostki, ISD 30°/min).
//
// Stan: okrety_nastawy (nastawy mostka okrętu, wspólne dla załogi) i okrety_lot_reczny (prędkość, prędkość i kurs
// zadane, chwila ostatniego przeliczenia) — migracja 079. Pozycja w układzie: mapa_obiekty.uklad_kx/uklad_ky (km od
// słońca, oś y w górę), kurs: mapa_obiekty.kurs_deg (matematyczny, od osi x przeciwnie do zegara). Konsole używają
// kursu nawigacyjnego (od północy, zgodnie z zegarem): kurs_nav = 90 − kurs_deg.
// Ręczne przejmuje: ciąg z mostka przerywa lot autopilota i schodzi z orbity; nowy lot albo kurs z mapy przejmuje
// z powrotem (lot — zeruje ciąg, kurs — staje się kursem zadanym). Przeliczanie leniwe, przy każdym odczycie ruchu.

declare(strict_types=1);

require_once __DIR__ . '/kordon.php';   // kordon grawitacyjny: w studniach ciał okręt pełznie

// Przyspieszenie okrętu w przestrzeni (Wookieepedia, Imperial I-class: maks. przyspieszenie > 2300 g). Stałe — rozpęd
// i hamowanie; ciąg ogranicza tylko prędkość. Jedno źródło z bitwą: BITWA_STALE przyspieszenie_okretu (bitwa_silnik.php).
function lot_reczny_przyspieszenie(?string $profil): float
{
    return bitwa_przyspieszenie_kms2($profil);
}
const LOT_RECZNY_KROK_S = 1.0;
const LOT_RECZNY_MAKS_KROKOW = 3000;
const LOT_RECZNY_AUTO_MAKS_KROKOW = 20000;   // autopilot: całkowanie do celu (krok zmienny, długi w przelocie)
const LOT_RECZNY_AUTO_TOLERANCJA_KM = 2000.0;

// Autopilot w układzie na fizyce steru (migracja 137): cel i trasa w okrety_lot_reczny.
function lot_reczny_autopilot_dostepny(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT auto_od_utc, auto_trasa_json, auto_krok FROM okrety_lot_reczny LIMIT 0'); $jest = true; }
        catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// Prędkość kątowa (°/s) z różnicy ciągu burt: pełna różnica = BITWA_SKRET_ROZNICY obrotu jednostki (lekki łuk), już od
// 1/2 prędkości maks. Skręca się silnikami manewrowymi (lot_reczny_parametry: trym). Jak bitwa_ster_okretu.
function lot_reczny_omega(float $roznica, float $obrot, float $v, float $vMaks): float
{
    return $v > 0 ? BITWA_SKRET_ROZNICY * $roznica * $obrot / 60 * min(1.0, 2 * $v / max(1e-9, $vMaks)) : 0.0;
}

// Przepustnice trzech silników głównych na ten sam ciąg (0…1) — rozkaz prędkości z nawigacji, stop, autopilot.
function lot_reczny_przepustnice(int $id, float $ciag): void
{
    $ciag = round(max(0.0, min(1.0, $ciag)), 4);
    $stare = okret_nastawy($id);
    foreach (['sil_max_l', 'sil_max_p', 'sil_srodek'] as $k) if (abs(($stare[$k] ?? 0) - $ciag) > 1e-4) okret_nastawa_ustaw($id, $k, $ciag);
}

function lot_reczny_dostepny(): bool
{
    static $jest = null;
    if ($jest === null) {
        try {
            polaczenie_bazy()->query('SELECT obiekt_id FROM okrety_lot_reczny LIMIT 0');
            polaczenie_bazy()->query('SELECT kod FROM okrety_nastawy LIMIT 0');
            polaczenie_bazy()->query('SELECT uklad_kx FROM mapa_obiekty LIMIT 0');
            $jest = true;
        } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// Nastawy mostka okrętu: kod => wartość (bez wpisów — wartości domyślne silnika, BITWA_NASTAWY).
function okret_nastawy(int $obiektId): array
{
    if (!lot_reczny_dostepny()) return [];
    $q = polaczenie_bazy()->prepare('SELECT kod, wartosc FROM okrety_nastawy WHERE obiekt_id=?');
    $q->execute([$obiektId]);
    $out = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) $out[$r['kod']] = (float) $r['wartosc'];
    // zapis sprzed podziału rufy na lewą i prawą (12.12.2026): jedna wartość dla obu połówek
    if (isset($out['pokr_rufa'])) $out += ['pokr_rufa_l' => $out['pokr_rufa'], 'pokr_rufa_p' => $out['pokr_rufa']];
    unset($out['pokr_rufa']);
    return $out;
}

function okret_nastawa_ustaw(int $obiektId, string $kod, float $v): void
{
    polaczenie_bazy()->prepare('INSERT INTO okrety_nastawy (obiekt_id, kod, wartosc) VALUES (?,?,?) ON DUPLICATE KEY UPDATE wartosc=VALUES(wartosc)')
        ->execute([$obiektId, $kod, $v]);
}

// Alarm okrętu (okrety_alarmy: brak wiersza — bez alarmu, zolty, czerwony) jest jednym alarmem całej gry: ogłasza go
// mostek, patrol albo maszynownia. Nastawa „alarm” i reaktory pomocnicze P1–P3 idą za nim (BITWA_ALARM_NASTAWY);
// zmiana alarmu przestawia je raz, potem załoga może je zmienić na pulpitach.
function okret_alarm_poziom(int $obiektId, array $nastawy): float
{
    if (!function_exists('tabela_sql_dostepna') || !tabela_sql_dostepna('okrety_alarmy')) return bitwa_alarm_poziom((float) ($nastawy['alarm'] ?? 0));
    $q = polaczenie_bazy()->prepare('SELECT poziom FROM okrety_alarmy WHERE obiekt_id=?');
    $q->execute([$obiektId]);
    return ['zolty' => 0.5, 'czerwony' => 1.0][(string) $q->fetchColumn()] ?? 0.0;
}

function okret_alarm_uzgodnij(int $obiektId): void
{
    if (!lot_reczny_dostepny()) return;
    $n = okret_nastawy($obiektId);
    $v = okret_alarm_poziom($obiektId, $n);
    if (isset($n['alarm']) && abs($n['alarm'] - $v) < 1e-6) return;
    foreach (bitwa_alarm_nastawy($v) as $k => $x) okret_nastawa_ustaw($obiektId, $k, $x);
}

function okret_alarm_zapisz(array $u, int $obiektId, float $v): void
{
    $v = bitwa_alarm_poziom($v);
    if (function_exists('tabela_sql_dostepna') && tabela_sql_dostepna('okrety_alarmy')) {
        $db = polaczenie_bazy();
        if ($v <= 0) $db->prepare('DELETE FROM okrety_alarmy WHERE obiekt_id=?')->execute([$obiektId]);
        else $db->prepare('INSERT INTO okrety_alarmy (obiekt_id, poziom, powod, kontakt_json, ogloszono_utc, ogloszony_przez) VALUES (?,?,?,NULL,?,?)
            ON DUPLICATE KEY UPDATE poziom=VALUES(poziom), powod=VALUES(powod), ogloszono_utc=VALUES(ogloszono_utc), ogloszony_przez=VALUES(ogloszony_przez)')
            ->execute([$obiektId, $v >= 1 ? 'czerwony' : 'zolty', 'Ogłoszony z mostka.', czas_utc(czas_teraz()), (string) ($u['login'] ?? '')]);
    }
    if (lot_reczny_dostepny()) foreach (bitwa_alarm_nastawy($v) as $k => $x) okret_nastawa_ustaw($obiektId, $k, $x);
}

// Bilans mocy okrętu w locie (L1 — rozdział rdzenia, P3 — reaktor awaryjny silników) z tego samego wzoru co w bitwie;
// pusta tablica, gdy klasa nie ma danych mechaniki (wtedy silniki mają pełną moc).
function lot_reczny_zasil(array $S, array $j, ?string $profil): array
{
    try {
        if (!$profil || !isset(bitwa_slowniki()['profile'][$profil])) return [];
        $T = ['tik' => $S['tik'], '_dziala' => $S['_dziala'], 'zdarzenia' => [],
            'jednostki' => [['nr' => 0, 'nazwa' => '', 'profil' => $profil, 'generatory' => [], 'cieplo' => 0.0, 'dlawienie' => false, 'nastawy' => $j['nastawy'] ?? []]]];
        bitwa_zasilanie($T, (int) $S['tik'], 0);
        return $T['jednostki'][0]['zasil'] ?? [];
    } catch (Throwable $e) { return []; }
}

// Stan „jak w symulacji” do funkcji silnika (bitwa_nast, bitwa_wzm, bitwa_mnoznik_skretu): jednostka nr 0
// z nastawami okrętu; wzmocnienia działają do chwili zapisanej w nastawie wzm_<cel> (czas uniksowy).
function lot_reczny_stan(int $obiektId, int $teraz): array
{
    $n = okret_nastawy($obiektId);
    $dziala = [];
    foreach ($n as $k => $v) if (str_starts_with($k, 'wzm_') && $v > $teraz) $dziala['0:' . $k] = true;
    $nastawy = array_filter($n, static fn($k) => isset(BITWA_NASTAWY[$k]), ARRAY_FILTER_USE_KEY);
    return [['_dziala' => $dziala, 'tik' => $teraz], ['nr' => 0, 'nastawy' => $nastawy], $n];
}

// Prędkość przelotowa w układzie (km/s) — jak autopilot (floty_czas_lotu_w_ukladzie_s).
function lot_reczny_v_maks(float $pcDoba): float
{
    return max(0.01, $pcDoba) * (defined('LOT_UKLAD_KMS_NA_PC_DOBA') ? LOT_UKLAD_KMS_NA_PC_DOBA : 2833.0);
}

function lot_reczny_wiersz(int $obiektId): ?array
{
    $auto = lot_reczny_autopilot_dostepny() ? 'r.auto_cel_kx, r.auto_cel_ky, r.auto_cel_planeta_id, r.auto_orbita_km, r.auto_trasa_json, r.auto_krok, r.auto_od_utc,'
        : 'NULL AS auto_od_utc,';
    $q = polaczenie_bazy()->prepare('SELECT ' . $auto . ' r.v_kms, r.v_cel_kms, r.kurs_cel_deg, r.ostatnio_utc, o.kurs_deg, o.profil_klasy, o.uklad_kx, o.uklad_ky, o.planeta_id, o.x, o.y,
            o.lot_do_utc, o.manewr_od_utc, o.manewr_do_utc, o.kurs_cel_deg AS manewr_cel, COALESCE(n.obrot_deg_na_min, 90) AS obrot,
            COALESCE(n.podswietlna_pc_doba, 20) AS g
        FROM mapa_obiekty o LEFT JOIN okrety_lot_reczny r ON r.obiekt_id = o.id LEFT JOIN mapa_naped_jednostki n ON n.obiekt_id = o.id WHERE o.id=?');
    $q->execute([$obiektId]);
    return $q->fetch(PDO::FETCH_ASSOC) ?: null;
}

// Parametry ruchu z nastaw (jak silnik.py ster_okretu): prędkość maks., obrót, przyspieszenie, prędkość docelowa,
// różnica ciągu burt, trym odchylenia (°/s), przesuw dyszami (km/s). Wspólne dla przeliczenia i mapy (lot_reczny_mapa).
function lot_reczny_parametry(array $S, array $j, array $r, bool $naOrbicie): array
{
    $j['zasil'] = lot_reczny_zasil($S, $j, $r['profil_klasy'] ?? null);   // silniki ciągną tyle, ile mocy dają L1 i P3
    $n = static fn(string $k): float => bitwa_nast($j, $k);
    $w = static fn(string $c): float => bitwa_wzm($S, $j, $c);
    $vMaks = lot_reczny_v_maks((float) $r['g']);
    $ciag = ($n('sil_max_l') + $n('sil_max_p') + $n('sil_srodek')) / 3;
    $wzmV = 1 + 0.1 * ($w('gl_l') + $w('gl_p') + $w('gl_s'));
    // Przyspieszenie i hamowanie stałe (silniki pracują pełną mocą do osiągnięcia prędkości), ciąg ogranicza prędkość.
    $a = lot_reczny_przyspieszenie($r['profil_klasy'] ?? null) * $wzmV * (1 + 0.1 * ($n('sync_gl_l_s') + $n('sync_gl_p_s')));
    $vGoraPelny = $vMaks * bitwa_zas($j, 'v') * $wzmV * (1 - 0.2 * abs($n('trym_poch') - 0.5));
    // Oba silniki manewrowe na maksa (skręt się znosi) pchają do przodu: do +10% prędkości z ciągu — sztuczka.
    $vGora = $vGoraPelny * $ciag * (1 + BITWA_MAN_NAPOR * min($n('man_skret_l'), $n('man_skret_p')));
    // Przepustnice = ciąg: silniki pracują od razu, okręt przyspiesza (hamuje) do prędkości, jaką daje ciąg.
    // Rozkaz prędkości z nawigacji ustawia przepustnice (lot_reczny_przepustnice), autopilot — tak samo.
    $cel = $vGora;
    $blokada = $n('blokada') >= 0.5;
    if ($blokada || $naOrbicie) $cel = 0.0;
    // Silniki manewrowe (suwaki skrętu na pulpicie nawigacji): obrót także w miejscu, °/s — doliczany do trymu odchylenia.
    $obrotP = (float) $r['obrot'] ?: 90.0;
    // bez zakresu skret_min/max (dawny suwak L6 — ukryta nastawa nie może wyłączyć manewrowych)
    $ml = bitwa_mnoznik_skretu($S, $j, 'l', false);
    $mp = bitwa_mnoznik_skretu($S, $j, 'p', false);
    $man = $blokada ? 0.0 : $obrotP / 60 * ($n('man_skret_p') * $mp - $n('man_skret_l') * $ml);
    $vb = 0.02 / 0.27 * $vMaks * (($n('dysza_pg') + $n('dysza_pd') + $n('katdysz_p')) - ($n('dysza_lg') + $n('dysza_ld') + $n('katdysz_l')));
    return ['v_maks' => $vMaks, 'v_gora_pelny' => $vGoraPelny, 'obrot' => (float) $r['obrot'] ?: 90.0, 'a' => $a, 'cel' => $cel, 'blokada' => $blokada,
        'roznica' => $n('sil_max_l') - $n('sil_max_p'), 'trym' => ($n('trym_odch') - 0.5) * 0.4 + $man, 'man' => $man, 'vb' => $blokada || $naOrbicie ? 0.0 : $vb,
        'ml' => $ml, 'mp' => $mp];
}

// Lot ręczny dla mapy (api/ruch.php mapa_kurs_pola): stan z chwili ostatniego przeliczenia i parametry ruchu, żeby
// tablet przesuwał i obracał znacznik płynnie między odczytami (te same wzory, js/aplikacje/mapa.js recznyTeraz).
// Okręty floty lecące za okrętem z mostka (ta sama pozycja, bez własnego lotu) dostają jego wpis.
function lot_reczny_mapa(int $obiektId): ?array
{
    static $wpisy = null;
    if ($wpisy === null) {
        $wpisy = [];
        if (!lot_reczny_dostepny()) return null;
        try {
            $ids = polaczenie_bazy()->query('SELECT obiekt_id FROM okrety_lot_reczny WHERE v_kms > 0 OR v_cel_kms > 0 OR kurs_cel_deg IS NOT NULL'
                // Skręt suwakami (manewrowe, trym) i otwarty ciąg: okręt rusza bez prędkości i kursu zadanego we wpisie — bez tego
                // okno i mapa dostawały sam kurs co odczyt i obraz skakał.
                . " OR obiekt_id IN (SELECT obiekt_id FROM okrety_nastawy WHERE (kod IN ('man_skret_l','man_skret_p','sil_max_l','sil_max_p','sil_srodek') AND wartosc > 0.000001)"
                . " OR (kod = 'trym_odch' AND ABS(wartosc - 0.5) > 0.000001))"
                . (lot_reczny_autopilot_dostepny() ? ' OR auto_od_utc IS NOT NULL' : ''))->fetchAll(PDO::FETCH_COLUMN);
        } catch (Throwable $e) { return null; }
        $teraz = czas_teraz();
        foreach ($ids as $id) {
            $id = (int) $id;
            $r = lot_reczny_wiersz($id);
            if (!$r || $r['ostatnio_utc'] === null || $r['lot_do_utc'] !== null) continue;
            $naOrbicie = $r['planeta_id'] !== null;
            if (!$naOrbicie && $r['uklad_kx'] === null) continue;
            [$S, $j] = lot_reczny_stan($id, $teraz);
            $p = lot_reczny_parametry($S, $j, $r, $naOrbicie);
            $ap = lot_reczny_autopilot_p(lot_reczny_parametry($S, $j, $r, false));
            // Autopilot: obrót manewrowymi do kursu zadanego (kurs_cel) — dorysowanie skręca do niego i staje, bez trymu manewrowych.
            if ($r['auto_od_utc'] !== null) $p['trym'] -= $p['man'];
            $wpis = ['t0' => czas_z_utc((string) $r['ostatnio_utc']), 'kurs' => 90 - (float) $r['kurs_deg'], 'v' => (float) $r['v_kms'],
                'kurs_cel' => $r['kurs_cel_deg'] !== null ? (float) $r['kurs_cel_deg'] : null, 'orbita' => $naOrbicie,
                'k' => $naOrbicie ? null : [(float) $r['uklad_kx'], (float) $r['uklad_ky']]] + $p;
            // Blokada zostaje we wpisie: przy niej serwer nie obraca do kursu zadanego, więc okno i mapa też nie mogą
            // (inaczej okręt „skręcał” między odczytami i wracał skokiem, 5.12.2026).
            unset($wpis['v_gora_pelny']);
            // Parametry sterownika: mapa liczy przewidywaną trasę autopilota od bieżącego ruchu (js/rdzen/autopilot.js).
            $wpis['ap'] = $ap;
            // Kordon grawitacyjny: studnie układu (km od słońca) i prędkość ślimaka — tablet zwalnia okręt tak jak serwer.
            if (!$naOrbicie && $r['x'] !== null && ($kordon = kordon_dla_mapy((float) $r['x'], (float) $r['y'], $teraz))) {
                $kordon['granice'] = array_map(static fn($g) => [round($g[0], 1), round($g[1], 1), round($g[2], 1)], lot_reczny_granice($id, $r, $teraz));
                $wpis['kordon'] = $kordon;
                $wpis['ap']['kordon'] = $kordon;
            }
            // id okrętu i tempo zegara: skręt zmieniony na tablecie liczy się od chwili zmiany (js/rdzen/orbity.js skretLokalny)
            $wpis['id'] = $id;
            $wpis['tempo'] = function_exists('zegar_tempo') ? zegar_tempo(zegar_swiata()) : 1.0;
            // Autopilot: pozostała trasa (bieżące położenie, punkty pośrednie, cel) — linia kursu na mapie.
            if ($r['auto_od_utc'] !== null && !$naOrbicie) {
                $trasa = json_decode((string) $r['auto_trasa_json'], true);
                $wpis['autopilot'] = ['trasa' => is_array($trasa) ? array_merge([$wpis['k']], array_slice($trasa, max(1, (int) $r['auto_krok']))) : null,
                    'planeta_id' => $r['auto_cel_planeta_id'] !== null ? (int) $r['auto_cel_planeta_id'] : null,
                    'orbita_km' => $r['auto_orbita_km'] !== null ? (float) $r['auto_orbita_km'] : null,
                    'cel' => $r['auto_cel_kx'] !== null ? [(float) $r['auto_cel_kx'], (float) $r['auto_cel_ky']] : null,
                    'planeta' => lot_reczny_nazwa_planety($r['auto_cel_planeta_id'])];
            }
            $wpisy[$id] = $wpis;
            foreach (lot_reczny_eskorta($id, $r) as $f) $wpisy[$f] ??= $wpis;
        }
    }
    return $wpisy[$obiektId] ?? null;
}

// Eskorta okrętu z mostka: okręty tej samej floty w tym samym miejscu, bez własnego lotu (lecą za nim).
function lot_reczny_eskorta(int $id, array $r): array
{
    if (!tabela_sql_dostepna('mapa_floty_jednostki')) return [];
    try {
        $q = polaczenie_bazy()->prepare('SELECT o.id FROM mapa_floty_jednostki f1 JOIN mapa_floty_jednostki f2 ON f2.flota_id = f1.flota_id AND f2.obiekt_id <> f1.obiekt_id
            JOIN mapa_obiekty o ON o.id = f2.obiekt_id LEFT JOIN okrety_lot_reczny r ON r.obiekt_id = o.id
            WHERE f1.obiekt_id = ? AND o.aktywny = 1 AND o.lot_do_utc IS NULL AND COALESCE(r.v_kms, 0) = 0 AND COALESCE(r.v_cel_kms, 0) = 0
              AND o.x <=> ? AND o.y <=> ? AND o.planeta_id <=> ? AND o.uklad_kx <=> ? AND o.uklad_ky <=> ?');
        $q->execute([$id, $r['x'], $r['y'], $r['planeta_id'], $r['uklad_kx'], $r['uklad_ky']]);
        return array_map('intval', $q->fetchAll(PDO::FETCH_COLUMN));
    } catch (Throwable $e) { return []; }
}

// Przelicza ruch okrętów w locie ręcznym do „teraz” (wszystkich albo jednego).
function lot_reczny_aktualizuj(?int $tylko = null): void
{
    if (!lot_reczny_dostepny()) return;
    $db = polaczenie_bazy();
    $q = $db->query('SELECT obiekt_id FROM okrety_lot_reczny' . ($tylko ? ' WHERE obiekt_id=' . (int) $tylko : ''));
    foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $id) lot_reczny_przelicz((int) $id);
}

// Krawędź układu okrętu (km od słońca): krawedz_au gwiazdy (astro_cykl) albo ASTRO_KRAWEDZ_AU; null — bez planet układu.
function lot_reczny_krawedz_km(array $r): ?float
{
    if ($r['x'] === null || $r['y'] === null || !function_exists('floty_planety_ukladu')) return null;
    $planety = floty_planety_ukladu((float) $r['x'], (float) $r['y']);
    if (!$planety) return null;
    $au = function_exists('astro_cykl') ? (astro_cykl((string) $planety[0]['nazwa'])['krawedz_au'] ?? null) : null;
    return (float) ($au ?? (defined('ASTRO_KRAWEDZ_AU') ? ASTRO_KRAWEDZ_AU : 50)) * (defined('ASTRO_KM_NA_AU') ? ASTRO_KM_NA_AU : 149597870.7);
}

// Miejsce poza układem albo nieliczbowe (limbo: mapa nie umie pokazać okrętu) — do naprawy przy przeliczeniu.
function lot_reczny_poza_ukladem(array $r, ?float $kx, ?float $ky): bool
{
    if ($kx === null || $ky === null) return false;
    if (!is_finite($kx) || !is_finite($ky)) return true;
    $R = lot_reczny_krawedz_km($r);
    return $R !== null && hypot($kx, $ky) > $R;
}

// Blokada silników przy planecie: bliska orbita to najniżej, dokąd okręt może podlecieć. Dziobem do planety silniki nie ruszą,
// a okręt schodzący niżej komputer zatrzymuje na bliskiej orbicie. Nie dotyczy jednostek, które umieją lądować.
// Granice: [[kx, ky, promień bliskiej orbity km, nazwa, id planety], ...] (km od słońca) w chwili $t.
function lot_reczny_granice(int $id, array $r, int $t): array
{
    static $laduje = [], $pamiec = [];
    if (($r['x'] ?? null) === null || ($r['y'] ?? null) === null || !function_exists('floty_planety_ukladu') || !function_exists('floty_promien_orbity_km')) return [];
    if (!isset($laduje[$id])) {
        try {
            $q = polaczenie_bazy()->prepare('SELECT moze_ladowac FROM mapa_naped_jednostki WHERE obiekt_id=?');
            $q->execute([$id]);
            $laduje[$id] = (bool) $q->fetchColumn();
        } catch (Throwable $e) { $laduje[$id] = false; }
    }
    if ($laduje[$id]) return [];
    $klucz = "{$r['x']}|{$r['y']}|$t";
    if (!isset($pamiec[$klucz])) {
        $g = [];
        foreach (floty_planety_ukladu((float) $r['x'], (float) $r['y']) as $p) {
            $c = astro_cykl((string) $p['nazwa']);
            [$px, $py] = astro_pozycja_km($c, $t);
            $ro = floty_promien_orbity_km((float) ($c['srednica_km'] ?? 12000) / 2, 'bliska');
            if ($ro !== null && is_finite((float) $px) && is_finite((float) $py)) $g[] = [(float) $px, (float) $py, (float) $ro, (string) $p['nazwa'], (int) $p['id']];
        }
        if (count($pamiec) > 64) array_shift($pamiec);
        $pamiec[$klucz] = $g;
    }
    return $pamiec[$klucz];
}

// Planeta, do której okręt jest za blisko, płynąc w kierunku $kier (° nawigacyjny): na bliskiej orbicie albo niżej
// i kierunek schodzi w dół. Null — wolno lecieć. $zapas — ułamek promienia ponad granicę.
function lot_reczny_za_blisko(array $granice, float $kx, float $ky, float $kier, float $zapas = 0.0): ?array
{
    $k = deg2rad($kier);
    foreach ($granice as $g) {
        $dx = $kx - $g[0]; $dy = $ky - $g[1]; $d = hypot($dx, $dy);
        if ($d <= $g[2] * (1 + $zapas) && ($dx * sin($k) + $dy * cos($k)) < -0.01 * $d) return $g;
    }
    return null;
}

// To samo dla okrętu z bazy (wiersz po przeliczeniu): miejsce na orbicie albo punkt układu, kierunek dziobu ($kurs — inny kurs).
function lot_reczny_blokada_planety(int $id, array $r, int $t, ?float $kurs = null): ?array
{
    if ($r['planeta_id'] !== null) $k = function_exists('floty_miejsce_na_orbicie_km') ? floty_miejsce_na_orbicie_km($id, $t) : null;
    else $k = $r['uklad_kx'] !== null && $r['uklad_ky'] !== null ? [(float) $r['uklad_kx'], (float) $r['uklad_ky']] : null;
    return $k ? lot_reczny_za_blisko(lot_reczny_granice($id, $r, $t), $k[0], $k[1], $kurs ?? 90 - (float) $r['kurs_deg'], 0.02) : null;
}

function lot_reczny_blokada_tekst(array $g): string
{
    return "Blokada silników: okręt jest za blisko planety {$g[3]} i stoi do niej dziobem. Żeby opuścić bliską orbitę, zmień kąt — odwróć dziób od planety.";
}

// Porządek przed ruszeniem z mostka. Lot z mapy, który już się skończył, domyka się tutaj (dotąd robiła to dopiero mapa, a do
// tego czasu mostek zerował ciąg przy każdym odczycie). Okręt w układzie bez planety i punktu dostaje daleką orbitę.
function lot_reczny_domknij_lot(int $id, ?array $r): ?array
{
    static $trwa = false;
    if (!$r || $trwa) return $r;
    $trwa = true;
    try {
        $teraz = czas_teraz();
        if ($r['lot_do_utc'] !== null && ($do = czas_z_utc((string) $r['lot_do_utc'])) <= $teraz && function_exists('floty_aktualizuj_loty')) {
            floty_aktualizuj_loty();
            if ($r['ostatnio_utc'] !== null && czas_z_utc((string) $r['ostatnio_utc']) < $do)
                polaczenie_bazy()->prepare('UPDATE okrety_lot_reczny SET ostatnio_utc=? WHERE obiekt_id=?')->execute([czas_utc($do), $id]);
            $r = lot_reczny_wiersz($id);
        }
        if ($r && $r['lot_do_utc'] === null && $r['planeta_id'] === null && $r['uklad_kx'] === null && $r['x'] !== null && !lot_reczny_w_skoku($id)
            && ($pl = floty_planeta_w_punkcie((float) $r['x'], (float) $r['y']))) {
            polaczenie_bazy()->prepare('UPDATE mapa_obiekty SET planeta_id=?' . (floty_orbita_dostepna() ? ', orbita_deg=COALESCE(orbita_deg, 0)' : '')
                . (floty_nawigacja_dostepna() ? ", podejscie=COALESCE(podejscie, 'daleka')" : '') . ' WHERE id=?')->execute([$pl, $id]);
            $r = lot_reczny_wiersz($id);
        }
    } catch (Throwable $e) {
        if (function_exists('dziennik_bledow')) dziennik_bledow('lot_reczny_domknij_lot: ' . $e->getMessage());
    } finally { $trwa = false; }
    return $r;
}

// Okręt wykonuje rozkaz skoku (zwrot, dojście do punktu albo nadprzestrzeń).
function lot_reczny_w_skoku(int $id): bool
{
    try {
        $q = polaczenie_bazy()->prepare("SELECT 1 FROM mapa_rozkazy_skokow_jednostki WHERE obiekt_id=? AND status='w_nadprzestrzeni' LIMIT 1");
        $q->execute([$id]);
        return (bool) $q->fetchColumn();
    } catch (Throwable $e) { return false; }
}

// Dlaczego silniki nie pociągną okrętu mimo ciągu (napis na pulpitach i odmowa) — null: pociągną. Blokada przy planecie ma własny napis.
function lot_reczny_czemu_stoi(int $id, array $r, array $S, array $j): ?string
{
    if ($r['lot_do_utc'] !== null || $r['auto_od_utc'] !== null) return null;
    if ($r['planeta_id'] === null && $r['uklad_kx'] === null)
        return lot_reczny_w_skoku($id) ? 'Okręt jest w nadprzestrzeni albo przygotowuje skok — silniki podświetlne czekają.'
            : 'Okręt jest w pustce między układami — silnikami podświetlnymi nigdzie nie doleci, potrzebny skok albo lot z mapy.';
    if (bitwa_nast($j, 'blokada') >= 0.5) return 'Blokada grawitacyjna trzyma okręt — wyłącz ją na pulpicie grawitacji.';
    if (bitwa_zas(['zasil' => lot_reczny_zasil($S, $j, $r['profil_klasy'] ?? null)], 'v') <= 1e-9) return 'Silniki bez mocy — L1: suwak silników i wkład paliwa albo reaktor P3.';
    return null;
}

function lot_reczny_przelicz(int $id): void
{
    $db = polaczenie_bazy();
    $r = lot_reczny_domknij_lot($id, lot_reczny_wiersz($id));
    if (!$r || $r['ostatnio_utc'] === null) return;
    $teraz = czas_teraz();
    $od = czas_z_utc((string) $r['ostatnio_utc']);
    $zeruj = static function () use ($db, $id, $teraz) {
        $db->prepare('UPDATE okrety_lot_reczny SET v_kms=0, v_cel_kms=0, kurs_cel_deg=NULL, ostatnio_utc=? WHERE obiekt_id=?')->execute([czas_utc($teraz), $id]);
        lot_reczny_przepustnice($id, 0.0);
        lot_reczny_autopilot_wylacz($id);
    };
    // Lot podświetlny starego typu (jednostki bez mostka, skok między układami): ciąg ręczny wyzerowany.
    if ($r['lot_do_utc'] !== null) { $zeruj(); return; }
    // Kurs wydany z mapy po ostatnim przeliczeniu staje się kursem zadanym lotu ręcznego (i odbiera stery autopilotowi).
    $kursCel = $r['kurs_cel_deg'] !== null ? (float) $r['kurs_cel_deg'] : null;
    $kursZMapy = $r['manewr_do_utc'] !== null && $r['manewr_cel'] !== null && czas_z_utc((string) $r['manewr_od_utc']) >= $od;
    if ($kursZMapy) $kursCel = 90 - (float) $r['manewr_cel'];
    // Ta sama sekunda świata co ostatnie przeliczenie (kilka pulpitów odpytuje naraz) — nie ma czego liczyć.
    if ($teraz <= $od && !$kursZMapy) return;
    if ($r['auto_od_utc'] !== null) {
        if (!$kursZMapy) { lot_reczny_autopilot_lec($id, $r, $od, $teraz); return; }
        lot_reczny_autopilot_wylacz($id);
    }
    // Bez ciągu i prędkości okręt zostaje tam, gdzie jest (na orbicie albo w punkcie układu) — obraca się tylko do
    // kursu zadanego i trymem; przesuw dyszami tylko poza orbitą. Bez kursu zadanego i trymów — tylko chwila przeliczenia.
    $n0 = okret_nastawy($id);
    $ciag = ($n0['sil_max_l'] ?? 0) + ($n0['sil_max_p'] ?? 0) + ($n0['sil_srodek'] ?? 0) > 1e-9;
    if ($ciag) {   // przepustnice otwarte, ale silniki bez mocy (L1 0%, P3 stoi) — okręt nie schodzi z orbity
        [$S0, $j0] = lot_reczny_stan($id, $teraz);
        $ciag = bitwa_zas(['zasil' => lot_reczny_zasil($S0, $j0, $r['profil_klasy'] ?? null)], 'v') > 1e-9;
        // Na bliskiej orbicie dziobem do planety: ciąg czeka, aż okręt się odwróci (obrót działa).
        if ($ciag && $r['planeta_id'] !== null && lot_reczny_blokada_planety($id, $r, $teraz)) { $ciag = false; $r['v_kms'] = 0; }
    }
    $ruch = (float) $r['v_kms'] > 0 || $ciag;
    $trymOdch = abs(($n0['trym_odch'] ?? 0.5) - 0.5) > 1e-9;
    $manewrowe = ($n0['man_skret_l'] ?? 0) > 1e-9 || ($n0['man_skret_p'] ?? 0) > 1e-9;
    $dysze = array_sum(array_map(static fn($k) => abs(($n0[$k] ?? 0.5) - 0.5), ['dysza_pg', 'dysza_pd', 'katdysz_p', 'dysza_lg', 'dysza_ld', 'katdysz_l'])) > 1e-9;
    $naOrbicie = $r['planeta_id'] !== null && !$ruch;
    $limbo = $r['planeta_id'] === null && lot_reczny_poza_ukladem($r, $r['uklad_kx'] !== null ? (float) $r['uklad_kx'] : null, $r['uklad_ky'] !== null ? (float) $r['uklad_ky'] : null);
    if (!$ruch && !$limbo && $kursCel === null && !$trymOdch && !$manewrowe && ($naOrbicie || !$dysze)) {
        $db->prepare('UPDATE okrety_lot_reczny SET kurs_cel_deg=NULL, ostatnio_utc=? WHERE obiekt_id=?')->execute([czas_utc($teraz), $id]);
        return;
    }
    $poprzednio = ['planeta_id' => $r['planeta_id'] !== null ? (int) $r['planeta_id'] : null,
        'kx' => $r['uklad_kx'] !== null ? (float) $r['uklad_kx'] : null, 'ky' => $r['uklad_ky'] !== null ? (float) $r['uklad_ky'] : null, 'x' => $r['x'], 'y' => $r['y']];
    // Zejście z orbity (tylko z ciągiem): punkt planety w układzie (km od słońca).
    $kx = $r['uklad_kx'] !== null ? (float) $r['uklad_kx'] : ($naOrbicie ? 0.0 : null);
    $ky = $r['uklad_ky'] !== null ? (float) $r['uklad_ky'] : ($naOrbicie ? 0.0 : null);
    if ($r['planeta_id'] !== null && !$naOrbicie) {
        // Start z miejsca na orbicie, nie ze środka planety (inaczej okręt przeskakuje o promień orbity).
        $k = function_exists('floty_miejsce_na_orbicie_km') ? floty_miejsce_na_orbicie_km($id, $teraz)
            : (function_exists('floty_planeta_km') ? floty_planeta_km((int) $r['planeta_id'], $teraz) : null);
        if (!$k) { $zeruj(); return; }
        [$kx, $ky] = $k;
        $db->prepare('UPDATE mapa_obiekty SET planeta_id=NULL' . (function_exists('floty_orbita_dostepna') && floty_orbita_dostepna() ? ', orbita_deg=NULL' : '')
            . (function_exists('floty_nawigacja_dostepna') && floty_nawigacja_dostepna() ? ', podejscie=NULL' : '') . ' WHERE id=?')->execute([$id]);
    }
    if ($kx === null || $ky === null) { $zeruj(); return; }   // pusta przestrzeń między układami — tylko autopilot
    [$S, $j] = lot_reczny_stan($id, $teraz);
    $n = static fn(string $k): float => bitwa_nast($j, $k);
    $w = static fn(string $c): float => bitwa_wzm($S, $j, $c);
    $kurs = 90 - (float) $r['kurs_deg'];        // nawigacyjny
    $v = (float) $r['v_kms'];
    if (!is_finite($kurs)) $kurs = 0.0;
    if (!is_finite($v)) $v = 0.0;
    $dobre = [$kx, $ky, $kurs];                  // ostatnie dobre miejsce (gdyby całkowanie dało nie-liczbę)
    ['v_maks' => $vMaks, 'obrot' => $obrot, 'a' => $a, 'cel' => $cel, 'blokada' => $blokada, 'roznica' => $roznica, 'trym' => $trym, 'vb' => $vb,
        'ml' => $ml, 'mp' => $mp] = lot_reczny_parametry($S, $j, $r, $naOrbicie);
    $T = max(0, $teraz - $od);
    $t = 0.0;
    $kroki = 0;
    // Szybkie tempo świata: krok całkowania rośnie z tempem (x3600 — minuta zamiast sekundy). Zakręt i przyspieszenie
    // są obcięte do celu, więc większy krok zaokrągla tor, ale nie przestrzeliwuje.
    $skala = max(1.0, zegar_tempo(zegar_swiata()) / 60);
    // Kordon grawitacyjny (api/kordon.php): w studni ciała prędkość najwyżej ślimacza; rozpędzony okręt zwalnia na jej
    // granicy (krok kończy się na granicy, żeby jej nie przeskoczyć), a ruch ustalony liczy się kawałkami do granic.
    $studnie = !$naOrbicie && $r['x'] !== null && $r['y'] !== null ? kordon_studnie((float) $r['x'], (float) $r['y'], $teraz) : [];
    $vbK = $vb;
    // Bliska orbita — najniżej: krok kończy się na jej granicy, a okręt schodzący niżej zostaje na niej zatrzymany ($nisko).
    $granice = !$naOrbicie ? lot_reczny_granice($id, $r, $teraz) : [];
    $nisko = null;
    $schodzi = static function (float $v0, float $vb0) use (&$kx, &$ky, &$kurs, $granice): ?array {
        return $granice && (abs($v0) > 1e-9 || abs($vb0) > 1e-9) ? lot_reczny_za_blisko($granice, $kx, $ky, $kurs + rad2deg(atan2($vb0, $v0)), 1e-6) : null;
    };
    $doGranicy = static function (float $vr) use (&$kx, &$ky, $granice): float {
        $m = INF;
        foreach ($granice as $g) $m = min($m, abs(hypot($kx - $g[0], $ky - $g[1]) - $g[2]));
        return max(0.5, $m / max(1e-9, $vr));
    };
    while ($t < $T && $kroki < LOT_RECZNY_MAKS_KROKOW) {
        $wStudni = $studnie && kordon_w_studni($kx, $ky, $studnie);
        if ($wStudni) $v = min($v, KORDON_KMS);
        $vbK = $wStudni ? max(-KORDON_KMS, min(KORDON_KMS, $vb)) : $vb;
        $celK = $wStudni ? min($cel, KORDON_KMS) : $cel;
        if ($nisko = $schodzi(max($v, min($celK, 1e-3)), $vbK)) break;
        $ustalony = abs($celK - $v) < 1e-9 && ($kursCel === null || abs(bitwa_norm180($kursCel - $kurs)) < 1e-6);
        if ($ustalony && !$studnie) break;
        if ($ustalony) {
            $omega = lot_reczny_omega($roznica, $obrot, $v, $vMaks) + $trym;
            $vr = hypot($v, $vbK);
            $dt = $vr > 1e-9 ? min($T - $t, max(0.05, kordon_do_granicy($kx, $ky, $studnie) / $vr)) : $T - $t;
            if ($granice && $vr > 1e-9) $dt = min($dt, $doGranicy($vr));
            [$kx, $ky, $kurs] = kordon_luk($kx, $ky, $kurs, $v, $vbK, $omega, $dt);
            $kurs = bitwa_norm180($kurs);
            $t += $dt;
            $kroki++;
            continue;
        }
        $dt = min(($kroki < 600 ? LOT_RECZNY_KROK_S : 10.0) * $skala, $T - $t);
        if ($studnie && !$wStudni && $v > 0) $dt = min($dt, max(0.05, kordon_do_granicy($kx, $ky, $studnie) / $v));
        if ($wStudni && $granice && ($v > 0 || abs($vbK) > 1e-9)) $dt = min($dt, $doGranicy(hypot(min($v + $a * $dt, KORDON_KMS), $vbK)));
        if ($kursCel !== null && !$blokada) {
            $d = bitwa_norm180($kursCel - $kurs);
            // Te same mnożniki burt co we wpisie dla okna, mapy i mostka (lot_reczny_parametry: bez zakresu skret_min/max).
            // Wcześniej tu był zakres: stara ukryta nastawa skret_max = 0 zatrzymywała obrót na serwerze, a ekrany obracały dalej.
            $zw = $obrot / 60 * ($d < 0 ? $ml : $mp) * $dt;
            $kurs = bitwa_norm180($kurs + max(-$zw, min($zw, $d)));
            if (abs(bitwa_norm180($kursCel - $kurs)) < 1e-6) { $kurs = $kursCel; $kursCel = null; }
        }
        $v = $v + max(-$a * $dt, min($a * $dt, $celK - $v));
        $omega = lot_reczny_omega($roznica, $obrot, $v, $vMaks) + $trym;
        $kurs = bitwa_norm180($kurs + $omega * $dt);
        $kr = bitwa_radiany($kurs);
        $kx += ($v * sin($kr) + $vbK * cos($kr)) * $dt;
        $ky += ($v * cos($kr) - $vbK * sin($kr)) * $dt;
        $t += $dt;
        $kroki++;
    }
    if ($studnie && kordon_w_studni($kx, $ky, $studnie)) { $v = min($v, KORDON_KMS); $vb = $vbK; }
    // Ustalony ruch (prędkość osiągnięta, kurs zadany osiągnięty): łuk o stałej prędkości kątowej albo prosta.
    $nisko ??= $schodzi($v, $vb);
    $R = $nisko ? 0 : $T - $t;
    if ($R > 0) {
        $omega = lot_reczny_omega($roznica, $obrot, $v, $vMaks) + $trym;
        $k0 = bitwa_radiany($kurs);
        if (abs($omega) < 1e-9) {
            $kx += ($v * sin($k0) + $vb * cos($k0)) * $R;
            $ky += ($v * cos($k0) - $vb * sin($k0)) * $R;
        } else {
            $wr = bitwa_radiany($omega);
            $k1 = $k0 + $wr * $R;
            $kx += $v / $wr * (cos($k0) - cos($k1)) + $vb / $wr * (sin($k1) - sin($k0));
            $ky += $v / $wr * (sin($k1) - sin($k0)) + $vb / $wr * (cos($k1) - cos($k0));
            $kurs = bitwa_norm180($kurs + $omega * $R);
        }
    }
    // Granica układu: lot ręczny nie wychodzi poza krawędź układu — komputer zatrzymuje okręt na niej (prędkość
    // i prędkość zadana 0). Nie-liczba (błąd całkowania) — okręt w ostatnim dobrym miejscu, bez prędkości.
    $zatrzymaj = false;
    if (!is_finite($kx) || !is_finite($ky) || !is_finite($kurs) || !is_finite($v)) {
        [$kx, $ky, $kurs] = is_finite($dobre[0]) && is_finite($dobre[1]) ? $dobre : [0.0, 0.0, 0.0];
        $v = 0.0; $zatrzymaj = true;
    }
    if (!$naOrbicie && ($R = lot_reczny_krawedz_km($r)) !== null && ($d = hypot($kx, $ky)) > 0.995 * $R) {
        $kx *= 0.995 * $R / $d; $ky *= 0.995 * $R / $d;
        $v = 0.0; $zatrzymaj = true;
    }
    if ($nisko) { $v = 0.0; $zatrzymaj = true; }
    if ($zatrzymaj) {
        if (!$nisko) $kursCel = null;
        $db->prepare('UPDATE okrety_lot_reczny SET v_cel_kms=0 WHERE obiekt_id=?')->execute([$id]);
        lot_reczny_przepustnice($id, 0.0);   // komputer zdejmuje ciąg (inaczej okręt ruszyłby znowu)
    }
    $kursMapy = round(fmod(fmod(90 - $kurs, 360) + 360, 360), 3);
    if ($naOrbicie) {
        // Na orbicie: tylko obrót dziobu (miejsce na orbicie bez zmian).
        $db->prepare('UPDATE mapa_obiekty SET kurs_deg=?, kurs_start_deg=NULL, kurs_cel_deg=NULL, manewr_od_utc=NULL, manewr_do_utc=NULL WHERE id=?')
            ->execute([$kursMapy, $id]);
    } else {
        $db->prepare('UPDATE mapa_obiekty SET uklad_kx=?, uklad_ky=?, kurs_deg=?, kurs_start_deg=NULL, kurs_cel_deg=NULL, manewr_od_utc=NULL, manewr_do_utc=NULL WHERE id=?')
            ->execute([$kx, $ky, $kursMapy, $id]);
    }
    $db->prepare('UPDATE okrety_lot_reczny SET v_kms=?, kurs_cel_deg=?, ostatnio_utc=? WHERE obiekt_id=?')
        ->execute([$v, $kursCel, czas_utc($teraz), $id]);
    $eskorta = lot_reczny_flota_za_okretem($id, $poprzednio, $naOrbicie ? null : [$kx, $ky], $kursMapy);
    // Zatrzymany przy planecie: okręt (z eskortą) zostaje na bliskiej orbicie nad miejscem, w którym zszedł za nisko — w punkcie
    // układu planeta, która krąży, wjechałaby na niego.
    if ($nisko && function_exists('floty_lot_zakoncz') && ($xy = floty_wsp_planety($nisko[4]))) {
        $kat = round(fmod(rad2deg(atan2($ky - $nisko[1], $kx - $nisko[0])) + 360, 360), 2);
        foreach ([$id, ...$eskorta] as $o) {
            floty_lot_zakoncz($db, $o, $xy[0], $xy[1], $nisko[4], $teraz, true, [$kx, $ky], 'bliska');
            if (function_exists('floty_orbita_dostepna') && floty_orbita_dostepna()) $db->prepare('UPDATE mapa_obiekty SET orbita_deg=? WHERE id=?')->execute([$kat, $o]);
        }
    }
}

// Nazwa planety po id SQL (mapa w przeglądarce rozpoznaje ciała po nazwie) albo null.
function lot_reczny_nazwa_planety($id): ?string
{
    if ($id === null) return null;
    $q = polaczenie_bazy()->prepare('SELECT nazwa FROM mapa_planety WHERE id=?');
    $q->execute([(int) $id]);
    $n = $q->fetchColumn();
    return $n === false ? null : (string) $n;
}

// Parametry sterownika autopilota dla przeglądarki (js/rdzen/autopilot.js: mapa i pulpit L6 liczą z nich przewidywaną
// trasę tymi samymi wzorami co lot_reczny_autopilot_lec). trym_odch — trym odchylenia bez manewrowych (te ustawia sternik).
function lot_reczny_autopilot_p(array $pr): array
{
    return ['a' => $pr['a'], 'v_pelny' => $pr['v_gora_pelny'], 'v_maks' => $pr['v_maks'], 'obrot' => $pr['obrot'], 'ml' => $pr['ml'], 'mp' => $pr['mp'],
        'blokada' => $pr['blokada'], 'trym_odch' => $pr['trym'] - $pr['man'], 'tol' => LOT_RECZNY_AUTO_TOLERANCJA_KM];
}

// Stan okrętu na start autopilota (plan lotu z mapy): miejsce (km od słońca; z orbity — miejsce na orbicie, prędkość 0),
// kurs nawigacyjny, prędkość i parametry sterownika — przeglądarka liczy z nich łuk od bieżącego ruchu. null — bez fizyki.
function lot_reczny_autopilot_podglad(int $id, int $teraz): ?array
{
    if (!lot_reczny_dostepny() || !lot_reczny_autopilot_dostepny()) return null;
    lot_reczny_przelicz($id);
    $r = lot_reczny_wiersz($id);
    if (!$r) return null;
    $naOrbicie = $r['planeta_id'] !== null;
    $k = $naOrbicie ? (function_exists('floty_miejsce_na_orbicie_km') ? floty_miejsce_na_orbicie_km($id, $teraz) : null)
        : ($r['uklad_kx'] !== null ? [(float) $r['uklad_kx'], (float) $r['uklad_ky']] : null);
    if (!$k || !lot_reczny_skonczone($k)) return null;
    [$S, $j] = lot_reczny_stan($id, $teraz);
    $p = lot_reczny_autopilot_p(lot_reczny_parametry($S, $j, $r, false));
    // Kordon grawitacyjny: przewidywana trasa na mapie (km od słońca) pełznie przez studnie tak jak lot na serwerze.
    if ($r['x'] !== null && ($kordon = kordon_dla_mapy((float) $r['x'], (float) $r['y'], $teraz))) $p['kordon'] = $kordon;
    return ['t0' => $teraz, 'k' => [(float) $k[0], (float) $k[1]], 'kurs' => 90 - (float) $r['kurs_deg'],
        'v' => $naOrbicie ? 0.0 : (float) ($r['v_kms'] ?? 0), 'p' => $p];
}

// Wyłączenie autopilota (przejęcie sterów, nowy lot, przylot) — prędkość i nastawy zostają, jak były.
function lot_reczny_autopilot_wylacz(int $id): void
{
    if (!lot_reczny_autopilot_dostepny()) return;
    $q = polaczenie_bazy()->prepare('UPDATE okrety_lot_reczny SET auto_cel_kx=NULL, auto_cel_ky=NULL, auto_cel_planeta_id=NULL, auto_orbita_km=NULL,
        auto_trasa_json=NULL, auto_krok=0, auto_od_utc=NULL WHERE obiekt_id=? AND auto_od_utc IS NOT NULL');
    $q->execute([$id]);
    // Autopilot trzymał silniki manewrowe (skręt) — po nim stoją na zero, inaczej okręt kręciłby się dalej.
    if ($q->rowCount() > 0) foreach (['man_skret_l', 'man_skret_p'] as $k) okret_nastawa_ustaw($id, $k, 0.0);
}

// Przerwanie lotu autopilota z mapy: komputer zdejmuje ciąg, okręt wytraca prędkość silnikami (hamuje, nie staje w miejscu).
function lot_reczny_autopilot_przerwij(int $id): bool
{
    if (!lot_reczny_autopilot_dostepny()) return false;
    lot_reczny_przelicz($id);
    $r = lot_reczny_wiersz($id);
    if (!$r || $r['auto_od_utc'] === null) return false;
    lot_reczny_autopilot_wylacz($id);
    polaczenie_bazy()->prepare('UPDATE okrety_lot_reczny SET v_cel_kms=0, kurs_cel_deg=NULL WHERE obiekt_id=?')->execute([$id]);
    foreach (['sil_max_l', 'sil_max_p', 'sil_srodek'] as $k) okret_nastawa_ustaw($id, $k, 0.0);
    return true;
}

// Nowy lot autopilota w układzie (floty_lot) dla okrętu z mostkiem: cel i omijająca ciała trasa (km od słońca, punkt 0 —
// start). Prędkość, kurs i miejsce zostają: okręt w biegu sam wyhamuje albo zawróci po łuku (lot_reczny_autopilot_lec).
function lot_reczny_autopilot_ustaw(int $id, array $trasa, ?array $celK, ?int $planeta, ?float $orbitaKm, int $teraz): void
{
    $db = polaczenie_bazy();
    lot_reczny_przelicz($id);
    $db->prepare('INSERT INTO okrety_lot_reczny (obiekt_id, v_kms, v_cel_kms, kurs_cel_deg, ostatnio_utc, auto_cel_kx, auto_cel_ky, auto_cel_planeta_id,
            auto_orbita_km, auto_trasa_json, auto_krok, auto_od_utc) VALUES (?,0,0,NULL,?,?,?,?,?,?,1,?)
        ON DUPLICATE KEY UPDATE kurs_cel_deg=NULL, ostatnio_utc=VALUES(ostatnio_utc), auto_cel_kx=VALUES(auto_cel_kx), auto_cel_ky=VALUES(auto_cel_ky),
            auto_cel_planeta_id=VALUES(auto_cel_planeta_id), auto_orbita_km=VALUES(auto_orbita_km), auto_trasa_json=VALUES(auto_trasa_json), auto_krok=1,
            auto_od_utc=VALUES(auto_od_utc)')
        ->execute([$id, czas_utc($teraz), $celK[0] ?? null, $celK[1] ?? null, $planeta, $orbitaKm,
            json_encode(array_map(static fn($p) => [round((float) $p[0], 1), round((float) $p[1], 1)], $trasa), JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION),
            czas_utc($teraz)]);
    // Bez kursu z mapy: obrót robi autopilot silnikami; manewrowe (suwaki skrętu) na zero.
    foreach (['man_skret_l', 'man_skret_p'] as $k) okret_nastawa_ustaw($id, $k, 0.0);
    $db->prepare('UPDATE mapa_obiekty SET kurs_start_deg=NULL, kurs_cel_deg=NULL, manewr_od_utc=NULL, manewr_do_utc=NULL WHERE id=?')->execute([$id]);
}

// Sterownik autopilota — decyzja na najbliższą sekundę, tymi samymi kanałami co załoga: pulpit silników (L5, trzy
// silniki główne) i suwaki skrętu na pulpicie nawigacji (L6, silniki manewrowe). Jak sternik: najpierw kurs, potem gaz.
//  - Cel z boku: skręt w tę stronę na maksa; pod sam kurs ułamek (bez przestrzelenia); kurs dobry — skręt wyłączony.
//    Odchyłki w locie poprawia lekkim skrętem.
//  - Na kursie: wszystkie silniki na maksa; gdy droga hamowania dorówna drodze do celu — mniej ciągu (prędkość,
//    z której zdąży stanąć u celu: a·(√(2·droga/a + ¼) − ½), hamowanie krokami 1 s).
//  - W zakręcie (> 10°) skręcają manewrowe; z głównych tylko silnik burty zewnętrznej (w lewo — prawy, w prawo —
//    lewy) jako dopalacz skrętu, i tylko tyle, żeby łuk zmieścił się przed celem (promień v/ω ≤ d / (2·sin e); cel
//    za rufą — d/8) i okręt nie krążył wokół celu.
// $s: e (° od kursu do namiaru celu, + w prawo), d (km do punktu trasy), droga (km do końca trasy), v (km/s);
// $p: a (km/s²), vG (km/s przy pełnym ciągu), obrot (°/min), ml, mp (mnożniki skrętu burt), tol (km).
// Zwraca nastawy 0…1: sil_max_l, sil_max_p, sil_srodek, man_skret_l, man_skret_p.
function lot_reczny_autopilot_steruj(array $s, array $p): array
{
    $e = (float) $s['e'];
    $ae = abs($e);
    $a = max(1e-12, (float) $p['a']);
    $vG = max(1e-12, (float) $p['vG']);
    $w = $p['obrot'] / 60 * ($e < 0 ? $p['ml'] : $p['mp']);   // °/s pełnego skrętu manewrowymi w tę stronę
    // Skręt: pełny, dopóki do kursu więcej niż sekunda obrotu; pod kurs ułamek; odchyłka < 0,05° — wyłączony.
    $man = $ae < 0.05 || $w <= 0 ? 0.0 : min(1.0, $ae / $w);
    // Gaz: prędkość, z której zdąży stanąć u celu, a w zakręcie najwyżej ta, przy której łuk mieści się przed celem.
    $vC = $a * (sqrt(2 * max(0.0, $s['droga'] - $p['tol'] / 2) / $a + 0.25) - 0.5);
    if ($ae > 2 && $w > 0) $vC = min($vC, deg2rad($w) * $s['d'] * ($ae >= 90 ? 0.125 : 1 / (2 * sin(deg2rad($ae)))));
    $c = max(0.0, min(1.0, $vC / $vG));
    // Na kursie (do 10°) wszystkie trzy silniki główne równo. W zakręcie skręcają manewrowe; z głównych pracuje
    // najwyżej silnik burty zewnętrznej (dopalacz skrętu, ⅓ średniego ciągu) — środkowy i wewnętrzny stoją.
    if ($ae <= 10) $sil = [$c, $c, $c];
    else {
        $zew = min(1.0, 3 * $c);
        $sil = $e < 0 ? [0.0, $zew, 0.0] : [$zew, 0.0, 0.0];
    }
    return ['sil_max_l' => $sil[0], 'sil_max_p' => $sil[1], 'sil_srodek' => $sil[2],
        'man_skret_l' => $e < 0 ? $man : 0.0, 'man_skret_p' => $e > 0 ? $man : 0.0];
}

// Lot autopilota: co sekundę sterownik (wyżej) ustawia kanały, a okręt porusza się według nich dokładnie tą samą
// fizyką co przy sterowaniu ręcznym (przelicz): obrót z silników manewrowych i z różnicy ciągu burt, prędkość dąży
// do tej, jaką daje ciąg, ze stałym przyspieszeniem. Nastawy zapisuje na pulpitach — L5 i L6 pokazują, co robi komputer.
function lot_reczny_autopilot_lec(int $id, array $r, int $od, int $teraz): void
{
    $db = polaczenie_bazy();
    $poprzednio = ['planeta_id' => $r['planeta_id'] !== null ? (int) $r['planeta_id'] : null,
        'kx' => $r['uklad_kx'] !== null ? (float) $r['uklad_kx'] : null, 'ky' => $r['uklad_ky'] !== null ? (float) $r['uklad_ky'] : null, 'x' => $r['x'], 'y' => $r['y']];
    $kx = $poprzednio['kx']; $ky = $poprzednio['ky'];
    if ($r['planeta_id'] !== null) {
        // Start z orbity: z miejsca okrętu na orbicie (jak przy ruszeniu ręcznym), nie ze środka planety.
        $k = function_exists('floty_miejsce_na_orbicie_km') ? floty_miejsce_na_orbicie_km($id, $od)
            : (function_exists('floty_planeta_km') ? floty_planeta_km((int) $r['planeta_id'], $od) : null);
        if (!$k) { lot_reczny_autopilot_wylacz($id); return; }
        [$kx, $ky] = $k;
        $db->prepare('UPDATE mapa_obiekty SET planeta_id=NULL' . (function_exists('floty_orbita_dostepna') && floty_orbita_dostepna() ? ', orbita_deg=NULL' : '')
            . (function_exists('floty_nawigacja_dostepna') && floty_nawigacja_dostepna() ? ', podejscie=NULL' : '') . ' WHERE id=?')->execute([$id]);
    }
    if ($kx === null || $ky === null) { lot_reczny_autopilot_wylacz($id); return; }
    [$S, $j] = lot_reczny_stan($id, $teraz);
    $pr = lot_reczny_parametry($S, $j, $r, false);
    ['v_maks' => $vMaks, 'v_gora_pelny' => $vG, 'obrot' => $obrot, 'a' => $a, 'blokada' => $blokada, 'ml' => $ml, 'mp' => $mp] = $pr;
    $trasa = json_decode((string) $r['auto_trasa_json'], true);
    if (!is_array($trasa) || !$trasa) $trasa = [[$kx, $ky]];
    $n = count($trasa);
    $krok = max(1, min($n - 1, (int) $r['auto_krok']));
    $pl = $r['auto_cel_planeta_id'] !== null ? (int) $r['auto_cel_planeta_id'] : null;
    $ro = (float) ($r['auto_orbita_km'] ?? 0);
    $cykl = null;
    if ($pl !== null) {
        $q = $db->prepare('SELECT nazwa FROM mapa_planety WHERE id=?');
        $q->execute([$pl]);
        $nazwa = $q->fetchColumn();
        $cykl = $nazwa !== false && function_exists('astro_cykl') ? astro_cykl((string) $nazwa) : null;
        if (!$cykl) $pl = null;
    }
    $celStaly = [(float) ($r['auto_cel_kx'] ?? $trasa[$n - 1][0]), (float) ($r['auto_cel_ky'] ?? $trasa[$n - 1][1])];
    // Cel końcowy: punkt albo daleka orbita planety od strony okrętu (planeta krąży — liczona na bieżąco).
    $celW = static function (int $t, float $x, float $y) use ($pl, $cykl, $ro, $celStaly): array {
        if ($pl === null) return $celStaly;
        [$px, $py] = astro_pozycja_km($cykl, $t);
        $d = hypot($x - $px, $y - $py);
        // Punkt na promieniu orbity po stronie okrętu — także gdy okręt jest niżej (zmiana orbity w górę).
        return $d > 1e-6 ? [$px + ($x - $px) / $d * $ro, $py + ($y - $py) / $d * $ro] : [$x, $y];
    };
    $kurs = 90 - (float) $r['kurs_deg'];
    $v = (float) ($r['v_kms'] ?? 0);
    if (!is_finite($kurs)) $kurs = 0.0;
    if (!is_finite($v) || $v < 0) $v = 0.0;
    $tol = LOT_RECZNY_AUTO_TOLERANCJA_KM;
    $T = max(0, $teraz - $od);
    $t = 0;
    $kroki = 0;
    $przylot = false;
    $namiar = null;
    $ster = null;
    $sterP = ['a' => $a, 'vG' => $vG, 'obrot' => $obrot, 'ml' => $ml, 'mp' => $mp, 'tol' => $tol];
    $trymOdch = $pr['trym'] - $pr['man'];   // trym odchylenia z pulpitu (stały skręt), poza autopilotem
    $wPor = deg2rad($obrot / 60 * min($ml, $mp));
    $wylicz = static function (float $kx, float $ky, float $kurs, float $v, int $t) use (&$krok, $n, $trasa, $celW, $od, $tol, $wPor): array {
        $cel = $celW($od + $t, $kx, $ky);
        $pkt = static fn(int $i) => $i >= $n - 1 ? $cel : [(float) $trasa[$i][0], (float) $trasa[$i][1]];
        // Punkt pośredni zaliczony, gdy blisko (z zapasem na łuk wejścia w następny odcinek).
        while ($krok < $n - 1) {
            [$px, $py] = $pkt($krok);
            if (hypot($px - $kx, $py - $ky) > max($tol, 0.5 * $v / max(1e-9, $wPor))) break;
            $krok++;
        }
        [$px, $py] = $pkt($krok);
        $dx = $px - $kx; $dy = $py - $ky;
        $d = hypot($dx, $dy);
        $droga = $d;
        for ($i = $krok; $i < $n - 1; $i++) { [$x1, $y1] = $pkt($i); [$x2, $y2] = $pkt($i + 1); $droga += hypot($x2 - $x1, $y2 - $y1); }
        $namiar = $d > 1e-6 ? rad2deg(atan2($dx, $dy)) : $kurs;
        return ['d' => $d, 'droga' => $droga, 'namiar' => $namiar, 'e' => bitwa_norm180($namiar - $kurs), 'koniec' => $krok >= $n - 1];
    };
    $zero = ['sil_max_l' => 0.0, 'sil_max_p' => 0.0, 'sil_srodek' => 0.0, 'man_skret_l' => 0.0, 'man_skret_p' => 0.0];
    // Kordon grawitacyjny (api/kordon.php): w studni ciała okręt pełznie; krok kończy się na granicy studni.
    $studnie = $r['x'] !== null && $r['y'] !== null ? kordon_studnie((float) $r['x'], (float) $r['y'], $teraz) : [];
    while ($t < $T && $kroki < LOT_RECZNY_AUTO_MAKS_KROKOW) {
        $s = $wylicz($kx, $ky, $kurs, $v, (int) floor($t));
        $namiar = $s['namiar'];
        if ($s['koniec'] && $s['d'] < $tol && $v <= max(2 * $a, sqrt(2 * $a * $tol))) { $przylot = true; break; }
        // Decyzja na tę sekundę: kanały pulpitów.
        $ster = $blokada ? $zero : lot_reczny_autopilot_steruj($s + ['v' => $v], $sterP);
        $vT = $vG * ($ster['sil_max_l'] + $ster['sil_max_p'] + $ster['sil_srodek']) / 3;
        $roznica = $ster['sil_max_l'] - $ster['sil_max_p'];
        $omegaMan = $blokada ? 0.0 : $obrot / 60 * ($ster['man_skret_p'] * $mp - $ster['man_skret_l'] * $ml);
        $wStudni = $studnie && kordon_w_studni($kx, $ky, $studnie);
        if ($wStudni) $v = min($v, KORDON_KMS);
        $vRef = $wStudni ? min($vT, KORDON_KMS) : $vT;
        // Krok 1 s; w przelocie (na kursie, bez skrętu, prędkość ustalona) długi — do chwili, gdy trzeba hamować
        // albo wchodzić w zakręt na następny punkt.
        $dt = 1;
        if (abs($s['e']) < 0.2 && $omegaMan == 0.0 && abs($roznica) < 1e-9 && abs($trymOdch) < 1e-9 && abs($v - $vRef) < 1e-6 && $v > 0) {
            $zapas = min($s['d'] - $v / max(1e-9, $wPor) - 2 * $v, $s['droga'] - $v * $v / (2 * $a) - 2 * $v);
            $dt = max(1, (int) floor($zapas / $v / 2));
        }
        if ($studnie && $v > 0) {
            $dg = kordon_do_granicy($kx, $ky, $studnie) / $v;
            $dt = $wStudni ? min($dt, max(1, (int) floor($dg))) : min($dt, max(0.05, $dg));
        }
        $dt = min($dt, $T - $t);
        // Fizyka jak przy sterowaniu ręcznym (przelicz): prędkość ku tej z ciągu, obrót z manewrowych i różnicy burt.
        $v = max(0.0, $v + max(-$a * $dt, min($a * $dt, $vRef - $v)));
        $omega = $omegaMan + ($blokada ? 0.0 : lot_reczny_omega($roznica, $obrot, $v, $vMaks) + $trymOdch);
        $kurs = bitwa_norm180($kurs + $omega * $dt);
        $kr = bitwa_radiany($kurs);
        $kx += $v * sin($kr) * $dt;
        $ky += $v * cos($kr) * $dt;
        $t += $dt;
        $kroki++;
    }
    if (!is_finite($kx) || !is_finite($ky) || !is_finite($kurs) || !is_finite($v)) {
        [$kx, $ky, $kurs, $v] = [$poprzednio['kx'] ?? 0.0, $poprzednio['ky'] ?? 0.0, 90 - (float) $r['kurs_deg'], 0.0];
        $przylot = true; $pl = null; $celStaly = [$kx, $ky];
    }
    if ($przylot) {
        if ($pl === null) [$kx, $ky] = $celStaly;
        $ster = $zero; $v = 0.0;
    }
    $vT = $ster === null ? (float) ($r['v_cel_kms'] ?? 0) : $vG * ($ster['sil_max_l'] + $ster['sil_max_p'] + $ster['sil_srodek']) / 3;
    $kursMapy = round(fmod(fmod(90 - $kurs, 360) + 360, 360), 3);
    $db->prepare('UPDATE mapa_obiekty SET uklad_kx=?, uklad_ky=?, kurs_deg=?, kurs_start_deg=NULL, kurs_cel_deg=NULL, manewr_od_utc=NULL, manewr_do_utc=NULL WHERE id=?')
        ->execute([$kx, $ky, $kursMapy, $id]);
    // Do mapy (recznyStan) idzie prędkość z ciągu i kurs na cel z ostatniej chwili sterownika — tablet dorysowuje ruch.
    $kursCel = $przylot || $namiar === null ? null : round(bitwa_norm180($namiar), 3);
    $chwila = $przylot ? $teraz : $od + (int) floor($t);
    $db->prepare('UPDATE okrety_lot_reczny SET v_kms=?, v_cel_kms=?, kurs_cel_deg=?, ostatnio_utc=?' . ($przylot ? '' : ', auto_krok=?') . ' WHERE obiekt_id=?')
        ->execute([$v, $vT, $kursCel, czas_utc($chwila), ...($przylot ? [] : [$krok]), $id]);
    // Kanały autopilota na pulpitach (zapis tylko przy widocznej zmianie): silniki główne (L5) i manewrowe (L6).
    if ($ster !== null) {
        $stare = okret_nastawy($id);
        foreach ($ster as $k => $w) if (abs(($stare[$k] ?? BITWA_NASTAWY[$k] ?? 0) - $w) > 0.01) okret_nastawa_ustaw($id, $k, round($w, 2));
    }
    $eskorta = lot_reczny_flota_za_okretem($id, $poprzednio, [$kx, $ky], $kursMapy);
    if ($przylot) {
        lot_reczny_autopilot_wylacz($id);
        if ($pl !== null && function_exists('floty_lot_zakoncz') && ($xy = floty_wsp_planety($pl))) {
            // Przylot do planety: wejście na orbitę dokładnie w punkcie przylotu (kąt i wariant z tego punktu), eskorta razem.
            $tPrzylotu = $od + (int) floor($t);
            foreach ([$id, ...$eskorta] as $o) floty_lot_zakoncz($db, $o, $xy[0], $xy[1], $pl, $tPrzylotu, true, [$kx, $ky]);
        }
    }
}

// Flota za okrętem: okręty tej samej floty, które stały w tym samym miejscu (ta sama orbita albo ten sam punkt
// układu) i nie lecą same (autopilot, własny lot ręczny), lecą za okrętem z mostka — ta sama pozycja i kurs; mapa
// rozstawia je w szyku floty. Na orbicie (bez ciągu) tylko obracają się razem z nim.
function lot_reczny_flota_za_okretem(int $id, array $poprzednio, ?array $k, float $kursMapy): array
{
    if (!tabela_sql_dostepna('mapa_floty_jednostki')) return [];
    $przesuniete = [];
    $db = polaczenie_bazy();
    try {
        $q = $db->prepare('SELECT o.id, o.planeta_id, o.uklad_kx, o.uklad_ky, o.x, o.y, o.lot_do_utc, r.v_kms, r.v_cel_kms
            FROM mapa_floty_jednostki f1 JOIN mapa_floty_jednostki f2 ON f2.flota_id = f1.flota_id AND f2.obiekt_id <> f1.obiekt_id
            JOIN mapa_obiekty o ON o.id = f2.obiekt_id LEFT JOIN okrety_lot_reczny r ON r.obiekt_id = o.id
            WHERE f1.obiekt_id = ? AND o.aktywny = 1');
        $q->execute([$id]);
        $wiersze = $q->fetchAll(PDO::FETCH_ASSOC);
    } catch (Throwable $e) { return []; }
    foreach ($wiersze as $o) {
        if ($o['lot_do_utc'] !== null || (float) ($o['v_kms'] ?? 0) > 0 || (float) ($o['v_cel_kms'] ?? 0) > 0) continue;
        if ((string) $o['x'] !== (string) $poprzednio['x'] || (string) $o['y'] !== (string) $poprzednio['y']) continue;
        $tuSamo = $poprzednio['planeta_id'] !== null
            ? (int) $o['planeta_id'] === $poprzednio['planeta_id']
            : $o['planeta_id'] === null && $o['uklad_kx'] !== null && $poprzednio['kx'] !== null
                && hypot((float) $o['uklad_kx'] - $poprzednio['kx'], (float) $o['uklad_ky'] - $poprzednio['ky']) < 50000;
        if (!$tuSamo) continue;
        if ($k === null) {
            $db->prepare('UPDATE mapa_obiekty SET kurs_deg=?, kurs_start_deg=NULL, kurs_cel_deg=NULL, manewr_od_utc=NULL, manewr_do_utc=NULL WHERE id=?')
                ->execute([$kursMapy, $o['id']]);
            continue;
        }
        $db->prepare('UPDATE mapa_obiekty SET planeta_id=NULL, uklad_kx=?, uklad_ky=?, kurs_deg=?, kurs_start_deg=NULL, kurs_cel_deg=NULL,
            manewr_od_utc=NULL, manewr_do_utc=NULL' . (function_exists('floty_orbita_dostepna') && floty_orbita_dostepna() ? ', orbita_deg=NULL' : '')
            . (function_exists('floty_nawigacja_dostepna') && floty_nawigacja_dostepna() ? ', podejscie=NULL' : '') . ' WHERE id=?')
            ->execute([$k[0], $k[1], $kursMapy, $o['id']]);
        $przesuniete[] = (int) $o['id'];
    }
    return $przesuniete;
}

// Lot z mapy na pulpitach (trasę obliczył komputer: lot podświetlny, dojście do punktu skoku, zwrot przed nimi, kurs zadany).
// Okręt nie leci wtedy na fizyce silników, więc położenia suwaków są prognozą z trasy — uproszczoną, tylko do pokazania
// (nic się nie zapisuje). $c — ciąg 0…1, $s — skręt −1…1 (+ w prawo, 1 = pełny obrót okrętu), $silniki — także silniki główne.
function lot_reczny_prognoza_nastawy(float $c, float $s, bool $silniki): array
{
    $l = max(0.0, -$s); $p = max(0.0, $s);
    $o = static fn(float $x): float => round(max(0.0, min(1.0, $x)), 3);
    $n = ['man_skret_l' => $o($l), 'man_skret_p' => $o($p), 'nav_man_l' => $o(0.5 + 0.4 * $l), 'nav_man_p' => $o(0.5 + 0.4 * $p),
        'man_lg' => $o(0.5 + 0.4 * $l), 'man_ld' => $o(0.5 + 0.4 * $l), 'man_pg' => $o(0.5 + 0.4 * $p), 'man_pd' => $o(0.5 + 0.4 * $p),
        'katdysz_l' => $o(0.5 + 0.25 * $l), 'katdysz_p' => $o(0.5 + 0.25 * $p), 'przechyl' => $o(0.5 + 0.35 * $s), 'trym_odch' => $o(0.5 + 0.25 * $s)];
    if (!$silniki) return $n;
    // W zakręcie mocniej ciągnie silnik burty zewnętrznej; na prostej burty idą równo, zsynchronizowane ze środkowym.
    $prosto = abs($s) < 0.03 && $c > 0 ? 1.0 : 0.0;
    return $n + ['sil_max_l' => $o($c + 0.2 * $p - 0.1 * $l), 'sil_max_p' => $o($c + 0.2 * $l - 0.1 * $p), 'sil_srodek' => $o($c),
        'sync_nav_l' => 1.0, 'sync_nav_p' => 1.0, 'sync_man_l' => 1.0, 'sync_man_p' => 1.0, 'sync_gl_l_s' => $prosto, 'sync_gl_p_s' => $prosto];
}

// Odcinki trasy w czasie: [['t0', 't1', 'kurs' (° mapy), 'v' (km/s)], …]. $trasa: [[kx, ky, u?], …].
function lot_reczny_prognoza_odcinki(array $trasa, int $od, int $do): array
{
    $n = count($trasa); $T = max(1, $do - $od);
    $dl = [0.0];
    for ($i = 1; $i < $n; $i++) $dl[] = $dl[$i - 1] + hypot((float) $trasa[$i][0] - (float) $trasa[$i - 1][0], (float) $trasa[$i][1] - (float) $trasa[$i - 1][1]);
    if ($n < 2 || $dl[$n - 1] <= 0) return [];
    $u = static fn(int $i): float => isset($trasa[0][2], $trasa[$i][2]) ? (float) $trasa[$i][2] : $dl[$i] / $dl[$n - 1];
    $out = [];
    for ($i = 1; $i < $n; $i++) {
        $d = $dl[$i] - $dl[$i - 1];
        if ($d <= 0) continue;
        $t0 = $od + $u($i - 1) * $T; $t1 = $od + $u($i) * $T;
        $out[] = ['t0' => $t0, 't1' => $t1, 'kurs' => floty_kat(rad2deg(atan2((float) $trasa[$i][1] - (float) $trasa[$i - 1][1], (float) $trasa[$i][0] - (float) $trasa[$i - 1][0]))),
            'v' => $d / max(1e-6, $t1 - $t0)];
    }
    return $out;
}

// Kurs (° mapy) w chwili t na trasie łamanej: załamanie rozłożone na obrót okrętu ($obrot °/min) wokół punktu zwrotu, a gęste
// małe załamania (łuk) — na całą drogę między punktami, więc suwak skrętu stoi równo zamiast mrugać.
function lot_reczny_prognoza_kurs(array $odcinki, float $obrot, float $t): float
{
    $k = $odcinki[0]['kurs'];
    for ($i = 1; $i < count($odcinki); $i++) {
        $r = floty_kat_roznica($odcinki[$i - 1]['kurs'], $odcinki[$i]['kurs']);
        if (abs($r) < 1e-6) continue;
        $a = $odcinki[$i - 1]; $b = $odcinki[$i];
        $D = max(4.0, abs($r) / max(1.0, $obrot) * 60, min(120.0, $a['t1'] - $a['t0'], $b['t1'] - $b['t0']));
        $k += $r * max(0.0, min(1.0, ($t - $b['t0']) / $D + 0.5));
    }
    return floty_kat($k);
}

// Prognoza okrętu od chwili $t: null — okręt nie leci z mapy i nie wykonuje zwrotu. Wynik: ['co' => s świata między próbkami,
// 'silniki' => bool, 'lot' => opis lotu|null, 'n' => [['v' km/s, 'kurs' ° nawigacyjny, 'kurs_cel', 'n' => nastawy], …]].
function lot_reczny_prognoza(int $id, array $r, int $t): ?array
{
    $db = polaczenie_bazy();
    $q = $db->prepare('SELECT * FROM mapa_obiekty WHERE id=?');
    $q->execute([$id]);
    $o = $q->fetch(PDO::FETCH_ASSOC);
    if (!$o) return null;
    $obrot = max(1.0, (float) $r['obrot']);
    $lot = null; $odcinki = []; $od = $do = 0;
    if (!empty($o['lot_do_utc']) && !empty($o['lot_od_utc'])) {
        $od = czas_z_utc((string) $o['lot_od_utc']); $do = czas_z_utc((string) $o['lot_do_utc']);
        $trasa = !empty($o['lot_trasa_json']) ? json_decode((string) $o['lot_trasa_json'], true) : null;
        $uklad = ($o['lot_start_kx'] ?? null) !== null && ($o['lot_cel_kx'] ?? null) !== null;
        if ($uklad) {
            if (!is_array($trasa) || !isset($trasa[0][0]) || count($trasa) < 2) $trasa = [[$o['lot_start_kx'], $o['lot_start_ky']], [$o['lot_cel_kx'], $o['lot_cel_ky']]];
            $odcinki = lot_reczny_prognoza_odcinki($trasa, $od, $do);
        } else {
            // między układami: kurs stały; w studniach startu i celu (u1, u2) okręt pełznie; prędkość na pulpicie najwyżej maksymalna
            [$u1, $u2] = isset($trasa['kordon'][1]) ? [(float) $trasa['kordon'][0], (float) $trasa['kordon'][1]] : [0.0, 1.0];
            $kurs = floty_kat(rad2deg(atan2((float) $o['lot_cel_y'] - (float) $o['lot_start_y'], (float) $o['lot_cel_x'] - (float) $o['lot_start_x'])));
            $T = max(1, $do - $od); $v = min(lot_reczny_v_maks((float) $r['g']), (float) ($o['lot_km'] ?? 0) / max(1.0, $T * max(1e-6, $u2 - $u1)));
            foreach ([[0.0, $u1, KORDON_KMS], [$u1, $u2, $v], [$u2, 1.0, KORDON_KMS]] as [$a, $b, $vv])
                if ($b > $a) $odcinki[] = ['t0' => $od + $a * $T, 't1' => $od + $b * $T, 'kurs' => $kurs, 'v' => $vv];
        }
        $lot = ['od' => $od, 'do' => $do, 'uklad' => $uklad, 'planeta_id' => $o['lot_cel_planeta_id'] !== null ? (int) $o['lot_cel_planeta_id'] : null, 'km' => (float) ($o['lot_km'] ?? 0)];
    }
    // Skok: zwrot, potem dojście do punktu skoku (pełznie w studni), w nadprzestrzeni silniki podświetlne stoją.
    $skok = null;
    if (!$lot && function_exists('floty_punkt_dostepny') && floty_punkt_dostepny()) try {
        $q = $db->prepare("SELECT s.punkt_od_utc, s.wejscie_utc FROM mapa_rozkazy_skokow_jednostki j JOIN mapa_rozkazy_skokow s ON s.id = j.rozkaz_id
            WHERE j.obiekt_id=? AND j.status='w_nadprzestrzeni' ORDER BY s.id DESC LIMIT 1");
        $q->execute([$id]);
        if (($s = $q->fetch(PDO::FETCH_ASSOC)) && $s['wejscie_utc']) {
            $skok = ['do' => czas_z_utc((string) $s['wejscie_utc'])];
            $skok['od'] = $s['punkt_od_utc'] ? czas_z_utc((string) $s['punkt_od_utc']) : $skok['do'];
        }
    } catch (Throwable $e) { $skok = null; }
    $manewr = !empty($o['manewr_do_utc']) && czas_z_utc((string) $o['manewr_do_utc']) > $t;
    // Kurs zadany z pulpitu (bez lotu z mapy): komputer steru obraca okręt — widać to na suwakach skrętu.
    $kz = !$lot && !$manewr && $r['auto_od_utc'] === null && $r['kurs_cel_deg'] !== null && $r['ostatnio_utc'] !== null ? 90 - (float) $r['kurs_cel_deg'] : null;
    if ($kz !== null && abs(floty_kat_roznica((float) $r['kurs_deg'], $kz)) < 0.05) $kz = null;
    if (!$lot && !$skok && !$manewr && $kz === null) return null;
    $tempo = function_exists('zegar_tempo') ? zegar_tempo(zegar_swiata()) : 1.0;
    $co = max(1.0, $tempo); $W = max(6.0, 2 * $co);
    $vMaks = lot_reczny_v_maks((float) $r['g']);
    $kurs = static function (float $x) use ($lot, $odcinki, $od, $o, $r, $kz, $t, $obrot): float {
        if ($lot && $odcinki && $x >= $od) return lot_reczny_prognoza_kurs($odcinki, $obrot, $x);
        if ($kz !== null) {
            $d = floty_kat_roznica((float) $r['kurs_deg'], $kz); $m = $obrot / 60 * max(0.0, $x - $t);
            return floty_kat((float) $r['kurs_deg'] + max(-$m, min($m, $d)));
        }
        return floty_kurs_teraz($o, (int) round($x));
    };
    $ruch = static function (float $x) use ($lot, $odcinki, $od, $do, $skok, $vMaks): array {
        if ($skok) { $v = $x >= $skok['od'] && $x < $skok['do'] ? KORDON_KMS : 0.0; return [$v, $v > 0 ? 0.35 : 0.0]; }
        if (!$lot || !$odcinki) return [0.0, 0.0];
        $f = max(0.0, min(1.0, min($x - $od, $do - $x) / max(1.0, min(60.0, ($do - $od) / 3))));   // rozpęd i hamowanie
        if ($f <= 0) return [0.0, 0.0];
        $v = end($odcinki)['v'];
        foreach ($odcinki as $s) if ($x < $s['t1']) { $v = $s['v']; break; }
        return [$v * $f, $f * ($v <= KORDON_KMS * 1.05 ? 0.35 : max(0.5, min(1.0, $v / $vMaks)))];
    };
    $silniki = $lot || $skok;
    $n = [];
    for ($i = 0; $i <= 10; $i++) {
        $x = $t + $i * $co;
        // ° mapy rosną w lewo; skręt w prawo dodatni. Kurs zadany z pulpitu nie ma przeszłości — liczy się tylko naprzód.
        $a = $kz !== null ? $x : $x - $W / 2; $b = $a + $W;
        $s = max(-1.0, min(1.0, -floty_kat_roznica($kurs($a), $kurs($b)) / $W / ($obrot / 60)));
        if (abs($s) < 0.005) $s = 0.0;
        [$v, $c] = $ruch($x);
        $n[] = ['v' => round($v, 3), 'kurs' => round(fmod(fmod(90 - $kurs($x), 360) + 360, 360), 3), 'n' => lot_reczny_prognoza_nastawy($c, $s, (bool) $silniki)];
    }
    $cel = $kz ?? ($manewr && ($o['kurs_cel_deg'] ?? null) !== null && !($lot && $t >= $od) ? (float) $o['kurs_cel_deg'] : $kurs($t + max(30.0, $W)));
    return ['co' => $co, 'silniki' => (bool) $silniki, 'lot' => $lot, 'kurs_cel' => round(fmod(fmod(90 - $cel, 360) + 360, 360), 2), 'n' => $n];
}

// Widok mostka bez symulacji (mostek_widok): ruch prawdziwego okrętu i jego nastawy zamiast stanu w spoczynku.
function lot_reczny_do_widoku(array $widok, int $obiektId): array
{
    if (!lot_reczny_dostepny() || empty($widok['jednostki'][0])) return $widok;
    lot_reczny_przelicz($obiektId);
    $r = lot_reczny_wiersz($obiektId);
    if (!$r) return $widok;
    $teraz = czas_teraz();
    [, , $wszystkie] = lot_reczny_stan($obiektId, $teraz);
    $j = &$widok['jednostki'][0];
    $vMaks = lot_reczny_v_maks((float) $r['g']);
    // Mostek liczy w jednostkach bitwy (1 = BITWA_SKALA_KM km) — te same ekrany co w bitwie; L6 (uklad) w km.
    $j['v'] = (float) ($r['v_kms'] ?? 0) / BITWA_SKALA_KM;
    $j['v_cel'] = $r['v_cel_kms'] !== null ? (float) $r['v_cel_kms'] / BITWA_SKALA_KM : null;
    $j['kurs'] = round(fmod(fmod(90 - (float) $r['kurs_deg'], 360) + 360, 360), 2);
    $j['kurs_cel'] = $r['kurs_cel_deg'] !== null ? (float) $r['kurs_cel_deg'] : null;
    $j['v_maks'] = $vMaks / BITWA_SKALA_KM;
    $j['obrot_deg_min'] = (float) $r['obrot'];
    $j['ster'] = true;
    $j['nastawy_mozliwe'] = true;
    $j['nastawy'] = array_filter($wszystkie, static fn($k) => isset(BITWA_NASTAWY[$k]), ARRAY_FILTER_USE_KEY) + BITWA_NASTAWY;
    $wzm = [];
    foreach ($wszystkie as $k => $v) {
        if (!str_starts_with($k, 'wzm_')) continue;
        $cel = substr($k, 4);
        if ($v > $teraz) $wzm[$cel] = ['stan' => 'dziala', 'za_s' => $v - $teraz];
        elseif (($wszystkie['wzo_' . $cel] ?? 0) > $teraz) $wzm[$cel] = ['stan' => 'odnowienie', 'za_s' => $wszystkie['wzo_' . $cel] - $teraz];
    }
    $j['wzmocnienia'] = $wzm;
    $auto = null;
    if ($r['auto_od_utc'] !== null) {
        $trasa = json_decode((string) $r['auto_trasa_json'], true);
        $cel = is_array($trasa) && $trasa ? end($trasa) : null;
        $km = null;
        if ($cel && $r['uklad_kx'] !== null) {
            $km = hypot($cel[0] - (float) $r['uklad_kx'], $cel[1] - (float) $r['uklad_ky']);
        }
        $nazwa = null;
        if ($r['auto_cel_planeta_id'] !== null) {
            $q = polaczenie_bazy()->prepare('SELECT nazwa FROM mapa_planety WHERE id=?');
            $q->execute([(int) $r['auto_cel_planeta_id']]);
            $nazwa = $q->fetchColumn() ?: null;
        }
        $auto = ['cel' => $nazwa ?? 'punkt układu', 'km' => $km !== null ? round($km) : null];
    }
    $j['autopilot'] = $auto;
    // Ruch między odczytami (mostek dorysowuje prędkość, kurs i pozycje kontaktów płynnie): parametry z nastaw, w jednostkach
    // bitwy; tempo — sekundy świata na sekundę realną.
    try {
        [$Sr, $jr] = lot_reczny_stan($obiektId, $teraz);
        $pr = lot_reczny_parametry($Sr, $jr, $r, $r['planeta_id'] !== null);
        $j['v_cel'] = $pr['cel'] / BITWA_SKALA_KM;   // prędkość, do której prowadzi ciąg
        $j['ruch'] = ['a' => $pr['a'] / BITWA_SKALA_KM, 'cel' => $pr['cel'] / BITWA_SKALA_KM, 'v_maks' => $pr['v_maks'] / BITWA_SKALA_KM,
            'obrot' => $pr['obrot'], 'roznica' => $pr['roznica'], 'trym' => $pr['trym'], 'man' => $pr['man'], 'ml' => $pr['ml'], 'mp' => $pr['mp'],
            'blokada' => $pr['blokada'], 'skret_roznicy' => BITWA_SKRET_ROZNICY,
            // autopilot: okręt kręci się suwakami skrętu (trym zawiera manewrowe), kurs zadany tylko zatrzymuje obrót
            'autopilot' => $r['auto_od_utc'] !== null,
            // sterownik autopilota w km i km/s (przewidywana trasa na ekranie układu, js/rdzen/autopilot.js)
            'ap' => lot_reczny_autopilot_p(lot_reczny_parametry($Sr, $jr, $r, false)),
            'tempo' => function_exists('zegar_tempo') ? zegar_tempo(zegar_swiata()) : 1.0];
        // Stan jest z pełnej sekundy: ile sekund świata minęło od niej do wysłania (tablet zaczyna dorysowywać od właściwej chwili).
        $mikro = microtime(true);
        $j['ruch']['wiek_s'] = round((zegar_swiata() ? fmod($mikro, 1.0) : max(0.0, min(3.0, $mikro - $teraz))) * $j['ruch']['tempo'], 3);
        if ($r['planeta_id'] === null && $r['uklad_kx'] !== null && $r['x'] !== null) $j['ruch']['kordon'] = kordon_dla_mapy((float) $r['x'], (float) $r['y'], $teraz);
    } catch (Throwable $e) { $j['ruch'] = null; }
    $j['lot'] = ['autopilot' => $r['lot_do_utc'] !== null || $auto !== null, 'orbita' => $r['planeta_id'] !== null,
        'uklad_km' => $r['uklad_kx'] !== null ? [(float) $r['uklad_kx'], (float) $r['uklad_ky']] : null, 'blokada_planety' => null];
    try { [$Ss, $js] = lot_reczny_stan($obiektId, $teraz); $j['lot']['stoi'] = lot_reczny_czemu_stoi($obiektId, $r, $Ss, $js); } catch (Throwable $e) { }
    if ($r['lot_do_utc'] === null && $auto === null) try { $j['lot']['blokada_planety'] = lot_reczny_blokada_planety($obiektId, $r, $teraz)[3] ?? null; } catch (Throwable $e) { }
    // Lot z mapy: suwaki, przełączniki, prędkość i kurs na pulpitach według trasy obliczonej przez komputer.
    $prog = null;
    try { $prog = lot_reczny_prognoza($obiektId, $r, $teraz); } catch (Throwable $e) { $widok['blad_swiata'][] = 'lot_reczny_prognoza: ' . $e->getMessage(); }
    if ($prog) {
        $j['nastawy'] = array_merge($j['nastawy'], array_intersect_key($prog['n'][0]['n'], $j['nastawy']));
        $j['kurs'] = $prog['n'][0]['kurs'];
        $j['kurs_cel'] = $prog['kurs_cel'];
        if ($prog['silniki']) {
            $j['v'] = $prog['n'][0]['v'] / BITWA_SKALA_KM;
            $j['v_cel'] = max(array_column($prog['n'], 'v')) / BITWA_SKALA_KM;
        }
        if ($prog['lot']) {
            $l = $prog['lot'];
            $km = $l['km'] * max(0.0, min(1.0, ($l['do'] - $teraz) / max(1, $l['do'] - $l['od'])));
            $j['autopilot'] = ['cel' => lot_reczny_nazwa_planety($l['planeta_id']) ?? ($l['uklad'] ? 'punkt układu' : 'punkt na mapie'), 'km' => $l['uklad'] ? round($km) : null, 'mapa' => true];   // między układami to parseki, nie km
        }
        $j['prognoza'] = ['co' => $prog['co'], 'silniki' => $prog['silniki'], 'n' => array_map(static fn($x) => ['v' => $x['v'] / BITWA_SKALA_KM] + $x, $prog['n'])];
    }
    try { $j['galaktyka'] = lot_reczny_galaktyka($obiektId); } catch (Throwable $e) { $j['galaktyka'] = null; }
    unset($j);
    $widok['realny'] = true;
    $widok['skala_km'] = BITWA_SKALA_KM;
    // Etap 4 (MECHANIKA 13.4): klucze w locie i kontakty w układzie względem okrętu (okręt w środku, km, oś y na północ).
    $tu = $r['lot_do_utc'] === null && $r['planeta_id'] === null && $r['uklad_kx'] !== null ? [(float) $r['uklad_kx'], (float) $r['uklad_ky']]
        : (function_exists('klucze_obiekt_km') ? klucze_obiekt_km($obiektId, $teraz) : null);
    // Błąd albo nieliczbowa pozycja w kluczach / kontaktach nie może położyć mostka (pusta odpowiedź JSON): mostek
    // działa dalej bez nich, a przyczyna idzie do widoku (blad_swiata).
    if ($tu && lot_reczny_skonczone($tu)) {
        foreach (['lot_reczny_klucze_do_widoku', 'lot_reczny_kontakty', 'lot_reczny_uklad_do_widoku'] as $f) {
            try {
                $nowy = $f($widok, $obiektId, $tu, $teraz);
                if (json_encode($nowy, JSON_UNESCAPED_UNICODE) === false) throw new RuntimeException(json_last_error_msg());
                $widok = $nowy;
            } catch (Throwable $e) { $widok['blad_swiata'][] = $f . ': ' . $e->getMessage(); }
        }
    }
    return $widok;
}

// Układ wokół okrętu dla pulpitu nawigacji (L6): słońce i planety (km względem okrętu, oś y na północ), promienie
// ciał i studni grawitacyjnych, odległość od słońca (orbita), krawędź układu i trasa autopilota. Cele autopilota
// wybiera się z tej listy (rozkaz autopilot).
function lot_reczny_uklad_do_widoku(array $widok, int $obiektId, array $tu, int $teraz): array
{
    if (!function_exists('floty_planety_ukladu')) return $widok;
    $r = lot_reczny_wiersz($obiektId);
    if (!$r || $r['x'] === null) return $widok;
    $wzgl = static fn(float $x, float $y): array => [round($x - $tu[0], 1), round($y - $tu[1], 1)];
    $planety = [];
    foreach (floty_planety_ukladu((float) $r['x'], (float) $r['y']) as $p) {
        $c = astro_cykl((string) $p['nazwa']);
        [$kx, $ky] = astro_pozycja_km($c, $teraz);
        if (!is_finite((float) $kx) || !is_finite((float) $ky)) continue;
        // prędkość planety (km/s) — przewidywana trasa autopilota goni cel, który krąży
        [$kx2, $ky2] = astro_pozycja_km($c, $teraz + 60);
        $vp = is_finite((float) $kx2) && is_finite((float) $ky2) ? [round(($kx2 - $kx) / 60, 3), round(($ky2 - $ky) / 60, 3)] : [0.0, 0.0];
        $rk = (float) ($c['srednica_km'] ?? 12000) / 2;
        $planety[] = ['id' => (int) $p['id'], 'nazwa' => mb_convert_encoding((string) $p['nazwa'], 'UTF-8', 'UTF-8'), 'k' => $wzgl($kx, $ky),
            'r_km' => round($rk), 'studnia_km' => round($rk * (defined('STUDNIA_PLANETY_R') ? STUDNIA_PLANETY_R : 30)),
            'orbita_km' => round(hypot($kx, $ky)), 'ksiezyc' => !empty($c['macierz']['nazwa']), 'v' => $vp,
            'orbity_km' => ['bliska' => floty_promien_orbity_km($rk, 'bliska'), 'srednia' => floty_promien_orbity_km($rk, 'srednia'), 'daleka' => floty_promien_orbity_km($rk, 'daleka')]];
    }
    if (!$planety) return $widok;
    $glowny = astro_cykl((string) $planety[0]['nazwa']);
    $rs = max(array_map(static fn($g) => (float) ($g['promien_km'] ?? (defined('ASTRO_PROMIEN_SLONCA_KM') ? ASTRO_PROMIEN_SLONCA_KM : 696000)), $glowny['gwiazdy'] ?? [[]]));
    $auto = null;
    if ($r['auto_od_utc'] !== null) {
        $trasa = json_decode((string) $r['auto_trasa_json'], true);
        $auto = ['planeta_id' => $r['auto_cel_planeta_id'] !== null ? (int) $r['auto_cel_planeta_id'] : null,
            'orbita_km' => $r['auto_orbita_km'] !== null ? (float) $r['auto_orbita_km'] : null,
            'cel' => $r['auto_cel_kx'] !== null ? $wzgl((float) $r['auto_cel_kx'], (float) $r['auto_cel_ky']) : null,
            'trasa' => is_array($trasa) ? array_merge([[0.0, 0.0]], array_map(static fn($q) => $wzgl((float) $q[0], (float) $q[1]), array_slice($trasa, max(1, (int) $r['auto_krok'])))) : []];
    }
    // Lot z mapy w układzie: pozostała droga (ta sama, którą rysuje mapa) na ekranie układu.
    if ($r['lot_do_utc'] !== null && function_exists('floty_lot_pozycja') && ($kon = czas_z_utc((string) $r['lot_do_utc'])) > $teraz) {
        $trasa = [];
        for ($i = 0; $i <= 12; $i++) {
            $p = floty_lot_pozycja($obiektId, (int) round($teraz + ($kon - $teraz) * $i / 12));
            if (($p[2] ?? null) === null) { $trasa = []; break; }
            $trasa[] = $wzgl((float) $p[2], (float) $p[3]);
        }
        if ($trasa) $auto = ['planeta_id' => null, 'orbita_km' => null, 'cel' => end($trasa), 'trasa' => $trasa, 'mapa' => true, 'za_s' => $kon - $teraz];
    }
    $widok['uklad'] = ['tu' => [round($tu[0], 1), round($tu[1], 1)], 'slonce' => ['k' => $wzgl(0.0, 0.0), 'r_km' => round($rs),
        'studnia_km' => round($rs * (defined('STUDNIA_SLONCA_R') ? STUDNIA_SLONCA_R : 20))],
        'planety' => $planety, 'krawedz_km' => lot_reczny_krawedz_km($r), 'autopilot' => $auto, 'orbita_planety_id' => $r['planeta_id'] !== null ? (int) $r['planeta_id'] : null];
    return $widok;
}

// Ustawienia mostka zapisane przy okręcie (okrety_nastawy) w stanie silnika: nastawy pulpitów, Hz generatorów osłon
// (g<n>_hz, g<n>_auto, g<n>_min, g<n>_max — n od 1), zasięg sensorów (sens_km). Mostek na co dzień i bitwa ze starcia
// startują z tym, co załoga ustawiła.
function okret_ustawienia_do_stanu(array &$S, int $ji, int $obiektId): void
{
    $ai = !empty($S['jednostki'][$ji]['ai']);   // okręt AI walczy w czerwonym alarmie (bitwa_alarm_ai), niezależnie od zapisanych nastaw
    if (!$ai) okret_alarm_uzgodnij($obiektId);
    $n = okret_nastawy($obiektId);
    if ($ai) $n = array_diff_key($n, array_flip(BITWA_ALARM_NASTAWY));
    if (!$n) return;
    $j = &$S['jednostki'][$ji];
    $j['nastawy'] = array_filter($n, static fn($k) => isset(BITWA_NASTAWY[$k]) && !in_array($k, BITWA_NASTAWY_STANU, true), ARRAY_FILTER_USE_KEY)
        + ($j['nastawy'] ?? []);
    foreach ($j['generatory'] as $gi => &$g) {
        $p = 'g' . ($gi + 1) . '_';
        $zyly = (int) $g['zyly']['n'];
        $ok = static fn($hz) => $hz >= 1 && $zyly % (int) $hz === 0;
        if (isset($n[$p . 'hz']) && $ok($n[$p . 'hz'])) { $g['hz_zadane'] = (int) $n[$p . 'hz']; $g['hz_osiagane'] = (int) $n[$p . 'hz']; }
        if (isset($n[$p . 'auto'])) $g['auto'] = $n[$p . 'auto'] >= 0.5;
        if (isset($n[$p . 'min'], $n[$p . 'max']) && $ok($n[$p . 'min']) && $ok($n[$p . 'max']) && $n[$p . 'min'] <= $n[$p . 'max']) {
            $g['hz_min'] = (int) $n[$p . 'min']; $g['hz_max'] = (int) $n[$p . 'max'];
        }
    }
    unset($g);
    if (isset($n['sens_km']) && in_array((int) $n['sens_km'], BITWA_ZASIEGI_SENSOROW, true)) $j['zasieg_sensorow'] = (int) $n['sens_km'];
    unset($j);
}

// Frakcja jednostki z listy celów (klucze_cele: id, wlasciciel) — kolumna frakcja albo opis właściciela (starcie_frakcja).
function lot_reczny_frakcja(array $c, ?string $frakcja = null): ?string
{
    if ($frakcja === null && !empty($c['id']) && (int) $c['id'] > 0) {
        try {
            $q = polaczenie_bazy()->prepare('SELECT frakcja FROM mapa_obiekty WHERE id=?');
            $q->execute([(int) $c['id']]);
            $frakcja = $q->fetchColumn() ?: null;
        } catch (Throwable $e) { $frakcja = null; }
    }
    return starcie_frakcja(['frakcja' => $frakcja, 'wlasciciel' => $c['wlasciciel'] ?? '']);
}

function lot_reczny_skonczone(?array $p): bool
{
    return $p !== null && isset($p[0], $p[1]) && is_finite((float) $p[0]) && is_finite((float) $p[1]);
}

// Kurs nawigacyjny (od północy, zgodnie z zegarem) i prędkość z dwóch pozycji w układzie.
function lot_reczny_wektor(?array $a, ?array $b, float $dt): array
{
    if (!lot_reczny_skonczone($a) || !lot_reczny_skonczone($b)) return [0.0, 0.0];
    $dx = $b[0] - $a[0]; $dy = $b[1] - $a[1];
    $d = hypot($dx, $dy);
    return [$d > 1e-6 ? round(fmod(rad2deg(atan2($dx, $dy)) + 360, 360), 2) : 0.0, round($d / max(1e-6, $dt), 3)];
}

// Klucze myśliwców okrętu w świecie (mapa_klucze, api/klucze.php) na pulpitach: klucz N mostka = klucz N okrętu
// (rodzaj TIE). W locie — pozycja z trasy klucza względem okrętu, kurs i prędkość z ruchu; przed startem — odliczanie.
function lot_reczny_klucze_do_widoku(array $widok, int $obiektId, array $tu, int $teraz): array
{
    if (!function_exists('klucze_dostepne') || !klucze_dostepne() || empty($widok['klucze'])) return $widok;
    $wiersze = [];
    foreach (klucze_wiersze($obiektId) as $k) if ($k['rodzaj'] === 'tie') $wiersze[(int) $k['numer']] = $k;
    foreach ($widok['klucze'] as &$kl) {
        $k = $wiersze[(int) $kl['nr']] ?? null;
        if (!$k || $kl['z_zewnatrz']) continue;
        $start = czas_z_utc((string) $k['start_utc']);
        $kl['mapa_id'] = (int) $k['id'];
        $kl['maszyny'] = (int) $k['maszyny'];
        $kl['rozkaz'] = $k['rozkaz'];
        $kl['rozkaz_nazwa'] = KLUCZ_ROZKAZY[$k['rozkaz']][0] ?? $k['rozkaz'];
        $kl['cel'] = $k['cel'] ?? null;
        if ($start > $teraz) { $kl['stan'] = 'hangar'; $kl['start_za_s'] = $start - $teraz; continue; }
        $p = klucze_km($k, $teraz);
        if (!lot_reczny_skonczone($p)) continue;
        [$kurs, $v] = lot_reczny_wektor(klucze_km($k, $teraz - 2), $p, 2.0);
        $kl['stan'] = $k['rozkaz'] === 'powrot' ? 'powrot' : 'w_locie';
        $kl['start_za_s'] = null;
        $kl['x'] = round(($p[0] - $tu[0]) / BITWA_SKALA_KM, 6);
        $kl['y'] = round(($p[1] - $tu[1]) / BITWA_SKALA_KM, 6);
        $kl['kurs'] = $kurs;
        $kl['v'] = round($v / BITWA_SKALA_KM, 6);
    }
    unset($kl);
    return $widok;
}

// Kontakty sensorów i radaru: inne jednostki w układzie (bez tych w hangarach i w nadprzestrzeni, z ruchem NPC) do
// trzykrotności największego zasięgu sensorów, najbliższe 40. Strona = frakcja (bez frakcji — „nieznana”, obca dla
// każdego); profil klasy, jeśli jest w danych mechaniki (sylwetka i długość na ekranach).
function lot_reczny_kontakty(array $widok, int $obiektId, array $tu, int $teraz): array
{
    if (!function_exists('klucze_cele')) return $widok;
    $sl = bitwa_slowniki();
    $maks = 3 * max(BITWA_ZASIEGI_SENSOROW) * BITWA_SKALA_KM;   // poziomy sensorów w jednostkach bitwy
    $cele = [];
    foreach (klucze_cele($obiektId) as $c) {
        $p = klucze_obiekt_km((int) $c['id'], $teraz);
        if (!lot_reczny_skonczone($p)) continue;
        $d = hypot($p[0] - $tu[0], $p[1] - $tu[1]);
        if ($d <= $maks) $cele[] = $c + ['p' => $p, 'd' => $d];
    }
    usort($cele, static fn($a, $b) => $a['d'] <=> $b['d']);
    $cele = array_slice($cele, 0, 40);
    $dane = [];
    $ids = array_values(array_filter(array_map(static fn($c) => (int) $c['id'], $cele), static fn($i) => $i > 0));
    if ($ids) {
        $in = implode(',', array_fill(0, count($ids), '?'));
        try {
            $q = polaczenie_bazy()->prepare("SELECT id, frakcja, profil_klasy FROM mapa_obiekty WHERE id IN ($in)");
            $q->execute($ids);
        } catch (Throwable $e) {
            $q = polaczenie_bazy()->prepare("SELECT id, NULL AS frakcja, profil_klasy FROM mapa_obiekty WHERE id IN ($in)");
            $q->execute($ids);
        }
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) $dane[(int) $r['id']] = $r;
    }
    foreach ($cele as $c) {
        $id = (int) $c['id'];
        $r = $dane[$id] ?? [];
        $profil = isset($r['profil_klasy'], $sl['profile'][$r['profil_klasy']]) ? $r['profil_klasy'] : null;
        [$kurs, $v] = lot_reczny_wektor(klucze_obiekt_km($id, $teraz - 2), $c['p'], 2.0);
        $nr = $id > 0 ? 1000000 + $id : 2000000 - $id;
        $widok['jednostki'][] = ['id' => $nr, 'nr_jednostki' => $nr, 'obiekt_id' => $id > 0 ? $id : null, 'kontakt' => true,
            'nazwa' => mb_convert_encoding((string) $c['nazwa'], 'UTF-8', 'UTF-8'), 'strona' => ($id > 0 ? lot_reczny_frakcja($c, $r['frakcja'] ?? null) : null) ?: 'nieznana', 'profil' => $profil ?? 'nieznany',
            'x' => round(($c['p'][0] - $tu[0]) / BITWA_SKALA_KM, 6), 'y' => round(($c['p'][1] - $tu[1]) / BITWA_SKALA_KM, 6), 'kurs' => $kurs, 'v' => round($v / BITWA_SKALA_KM, 6),
            'dlugosc_km' => $profil ? $sl['profile'][$profil]['dlugosc_m'] / 1000 : 0.1, 'stan' => 'w_bitwie', 'ai' => true,
            'nastawy' => [], 'generatory' => [], 'sekcje' => [], 'kadlub' => null, 'wzmocnienia' => [], 'cel_ognia' => null];
    }
    return $widok;
}

// Pulpit P4 (Hiperprzestrzeń): skok galaktyczny okrętu z mostka — ta sama mechanika co rozkaz floty (floty_rozkaz:
// plan = wyliczenie bez rozkazu; bez planu = skok). Rozkaz flotowy wydaje gracz, jeśli dowodzi okrętem, a inaczej
// dowódca floty okrętu (mostek wykonuje jego okręt). Skok bez pełnego dostępu wymaga ZGODY KAPITANA (nastawa hiper_zgoda,
// ustawia ją kapitan albo MG; po skoku wraca na 0); BLOKADA SKOKU W WALCE (hiper_blokada) zatrzymuje skok w trakcie bitwy.
// skok_przerwij — awaryjne wyjście z nadprzestrzeni (floty_przerwij_skok).
function lot_reczny_skok(array $u, int $obiektId, array $w, array $d): array
{
    if (!function_exists('floty_rozkaz')) return ['odmowa' => 'Skoki w nadprzestrzeni są niedostępne.'];
    $db = polaczenie_bazy();
    $kod = (string) ($w['kod'] ?? '');
    $login = (string) $u['login'];
    if (!floty_jednostka_moze($login, $obiektId)) {
        $q = $db->prepare('SELECT flota_id FROM mapa_floty_jednostki WHERE obiekt_id=?');
        $q->execute([$obiektId]);
        $f = (int) $q->fetchColumn();
        $dow = $f ? floty_dowodca($f) : null;
        if (!$dow || str_ends_with($dow, ' (oficer)')) return ['odmowa' => 'Okręt nie ma dowódcy floty, który rozkazałby skok.'];
        $login = $dow;
    }
    $n = okret_nastawy($obiektId);
    $poprzedni = $GLOBALS['blad_wyjatkiem'] ?? false;
    $GLOBALS['blad_wyjatkiem'] = true;
    try {
        if ($kod === 'skok_przerwij') {
            $q = $db->prepare("SELECT rozkaz_id FROM mapa_rozkazy_skokow_jednostki WHERE obiekt_id=? AND status='w_nadprzestrzeni' ORDER BY rozkaz_id DESC LIMIT 1");
            $q->execute([$obiektId]);
            $rid = (int) $q->fetchColumn();
            if (!$rid) return ['odmowa' => 'Okręt nie wykonuje skoku.'];
            $r = floty_przerwij_skok(['login' => $login, 'rola' => ($u['rola'] ?? '') === 'mg' ? 'mg' : ''], $rid);
            return ['ok' => true, 'komunikat' => 'Awaryjne wyjście z nadprzestrzeni — komputer nawigacyjny przelicza wyjście.', 'wynik' => $r];
        }
        $plan = !empty($w['plan']);
        if (!$plan) {
            if (!$d['pelny'] && ($n['hiper_zgoda'] ?? 0) < 0.5) return ['odmowa' => 'Skok wymaga zgody kapitana (ZGODA KAPITANA na pulpicie P4).'];
            if (($n['hiper_blokada'] ?? 0) >= 0.5 && function_exists('bitwa_silnik_gotowy') && bitwa_silnik_gotowy()) {
                $q = $db->prepare("SELECT 1 FROM bitwy_jednostki j JOIN mapa_bitwy b ON b.id = j.bitwa_id WHERE j.obiekt_id = ? AND b.status IN ('przygotowanie','aktywna') LIMIT 1");
                $q->execute([$obiektId]);
                if ($q->fetchColumn()) return ['odmowa' => 'BLOKADA SKOKU W WALCE: okręt jest w bitwie. Zdejmij blokadę (P4), by skoczyć.'];
            }
            desant_ostrzez([$obiektId], $w);
        }
        $wr = ['obiekt_id' => $obiektId, 'plan' => $plan ? 1 : 0, 'studnia' => 1, 'dolec' => !empty($w['dolec']) ? 1 : 0];
        if (trim((string) ($w['cel_planeta'] ?? '')) !== '') { $wr['cel_planeta'] = (string) $w['cel_planeta']; $wr['wariant'] = (string) ($w['wariant'] ?? 'bliska'); }
        else { $wr['x'] = $w['x'] ?? null; $wr['y'] = $w['y'] ?? null; }
        $r = floty_rozkaz($login, $wr);
        if (!$plan) okret_nastawa_ustaw($obiektId, 'hiper_zgoda', 0.0);
        return $r + ['komunikat' => $plan ? 'Skok wyliczony.' : 'Skok rozkazany — okręt obraca się na kurs skoku.'];
    } catch (BladGry $e) {
        return ['odmowa' => $e->getMessage()];
    } finally {
        $GLOBALS['blad_wyjatkiem'] = $poprzedni;
    }
}

// Pozycja okrętu w galaktyce i trwający skok (pulpit P4): parseki, planeta, rozkaz skoku w toku.
function lot_reczny_galaktyka(int $obiektId): ?array
{
    $db = polaczenie_bazy();
    $q = $db->prepare('SELECT o.x, o.y, p.nazwa AS planeta, n.moc_reaktora, n.moc_hipernapedu, n.sprawnosc_reaktora, n.sprawnosc_hipernapedu, n.paliwo, n.paliwo_maks
        FROM mapa_obiekty o LEFT JOIN mapa_planety p ON p.id = o.planeta_id LEFT JOIN mapa_naped_jednostki n ON n.obiekt_id = o.id WHERE o.id = ?');
    $q->execute([$obiektId]);
    $r = $q->fetch(PDO::FETCH_ASSOC);
    if (!$r || $r['x'] === null) return null;
    $moc = $r['moc_reaktora'] !== null ? ((float) $r['moc_reaktora'] * max(0, min(100, (int) $r['sprawnosc_reaktora'])) / 100) / max(0.01, (float) $r['moc_hipernapedu']) : null;
    $g = ['x' => (float) $r['x'], 'y' => (float) $r['y'], 'planeta' => $r['planeta'], 'moc' => $moc !== null ? round($moc, 3) : null,
        'naped' => $r['sprawnosc_hipernapedu'] !== null ? (int) $r['sprawnosc_hipernapedu'] : null,
        'paliwo' => $r['paliwo'] !== null ? round((float) $r['paliwo'], 1) : null, 'paliwo_maks' => $r['paliwo_maks'] !== null ? round((float) $r['paliwo_maks'], 1) : null, 'skok' => null];
    try {
        $q = $db->prepare("SELECT s.id, s.cel_x, s.cel_y, s.wejscie_utc, s.eta_utc, p.nazwa FROM mapa_rozkazy_skokow_jednostki j JOIN mapa_rozkazy_skokow s ON s.id = j.rozkaz_id
            LEFT JOIN mapa_planety p ON p.id = j.planeta_id WHERE j.obiekt_id = ? AND j.status = 'w_nadprzestrzeni' ORDER BY s.id DESC LIMIT 1");
        $q->execute([$obiektId]);
        if ($s = $q->fetch(PDO::FETCH_ASSOC)) {
            $teraz = czas_teraz();
            $g['skok'] = ['cel' => $s['nazwa'] ?? 'punkt', 'x' => (float) $s['cel_x'], 'y' => (float) $s['cel_y'],
                'wejscie_za_s' => max(0, czas_z_utc((string) $s['wejscie_utc']) - $teraz), 'eta_za_s' => max(0, czas_z_utc((string) $s['eta_utc']) - $teraz)];
        }
    } catch (Throwable $e) { /* stara baza bez skoków — P4 bez skoku w toku */ }
    return $g;
}

// Rozkaz z konsoli mostka bez symulacji: ster (kurs nawigacyjny, prędkość km/s), nastawy, wyrównania, wzmocnienia.
// Osłony, sensory i klucze myśliwców — na stanie ze świata (etap 4); ogień i figury kluczy tylko w bitwie.
function lot_reczny_rozkaz(array $u, int $obiektId, array $w): array
{
    if (!lot_reczny_dostepny()) return ['odmowa' => 'Sterowanie okrętem z mostka wymaga migracji 079.'];
    $o = mostek_okret($obiektId);
    $d = mostek_dostep($u, $o);
    $pulpit = (string) ($w['pulpit'] ?? '');
    $kod = (string) ($w['kod'] ?? '');
    // Pilot: przydział „Klucz N” albo „Eskadra N” (klucze 3N−2…3N) pozwala wydawać rozkazy tylko swoim kluczom.
    $nrKlucza = isset($w['klucz_id']) && !isset($w['generator_id']) ? (int) $w['klucz_id'] : 0;
    $pilot = $nrKlucza > 0 && (in_array("Klucz {$nrKlucza}", $d['moje'], true) || in_array('Eskadra ' . intdiv($nrKlucza + 2, 3), $d['moje'], true));
    if (!$d['pelny'] && !stanowisko_obejmuje($d['moje'], $pulpit)) {
        if (!$pilot) return ['odmowa' => "Pulpit {$pulpit} nie jest Twoim stanowiskiem."];
        if (!in_array($kod, ['start', 'patrol', 'ochrona', 'eskorta', 'atak', 'skan', 'powrot', 'przechwyc'], true))
            return ['odmowa' => 'Figury i manewry klucza działają tylko w bitwie — poza nią: patrol, ochrona, atak, skan, powrót.'];
    }
    $db = polaczenie_bazy();
    $teraz = czas_teraz();
    if ($kod === 'skok' || $kod === 'skok_przerwij') return lot_reczny_skok($u, $obiektId, $w, $d);   // P4 Hiperprzestrzeń
    lot_reczny_przelicz($obiektId);
    // Autopilot nawigacji prowadzi okręt i sam ustawia ciąg silników. Konsola silników ma wtedy tylko awaryjny STOP,
    // wzmocnienia i synchronizacje — ciąg, trymy, manewrowe i ster należą do autopilota.
    if ($pulpit === 'Silniki' && lot_reczny_autopilot_dostepny()) {
        $ra = lot_reczny_wiersz($obiektId);
        $wolno = $kod === 'awaryjny_stop' || $kod === 'wzmocnij' || ($kod === 'ster' && isset($w['v']) && (float) $w['v'] <= 0)
            || (in_array($kod, ['nastawa', 'synchronizuj', 'przelacz'], true) && str_starts_with((string) ($w['nastawa'] ?? ''), 'sync_'));
        if ($ra && $ra['auto_od_utc'] !== null && !$wolno)
            return ['odmowa' => 'Autopilot prowadzi okręt — konsola silników: tylko AWARYJNY STOP, wzmocnienia i synchronizacje.'];
        if ($ra && $ra['auto_od_utc'] !== null && $kod === 'ster') $kod = 'awaryjny_stop';
    }
    // Awaryjny STOP: autopilot wyłączony, ciąg trzech silników i manewrowe na 0, hamowanie do zera, koniec skrętu.
    if ($kod === 'awaryjny_stop') {
        $r = lot_reczny_wiersz($obiektId);
        if (!$r) return ['odmowa' => 'Brak okrętu.'];
        if ($r['lot_do_utc'] !== null && function_exists('floty_lot_przerwij')) { try { floty_lot_przerwij([$obiektId]); } catch (Throwable $e) {} }
        lot_reczny_autopilot_wylacz($obiektId);
        foreach (['sil_max_l', 'sil_max_p', 'sil_srodek', 'man_skret_l', 'man_skret_p'] as $k) okret_nastawa_ustaw($obiektId, $k, 0.0);
        $db->prepare('INSERT INTO okrety_lot_reczny (obiekt_id, v_kms, v_cel_kms, kurs_cel_deg, ostatnio_utc) VALUES (?,0,0,NULL,?)
            ON DUPLICATE KEY UPDATE v_cel_kms=0, kurs_cel_deg=NULL, ostatnio_utc=ostatnio_utc')->execute([$obiektId, czas_utc($teraz)]);
        return ['ok' => true, 'dziala_za_s' => 0];
    }
    if ($kod === 'ster') {
        desant_ostrzez([$obiektId], $w);
        $r = lot_reczny_wiersz($obiektId);
        if (!$r) return ['odmowa' => 'Brak okrętu.'];
        $vMaks = lot_reczny_v_maks((float) $r['g']);
        $kurs = isset($w['kurs']) ? bitwa_norm180((float) $w['kurs']) : null;
        $v = isset($w['v']) ? max(0.0, min($vMaks, (float) $w['v'] * BITWA_SKALA_KM)) : null;   // v w jednostkach bitwy/s
        // Za blisko planety: ciąg tylko z kursem od niej (z nowym kursem silniki ruszą, gdy okręt się odwróci). Sam kurs — zawsze.
        if ($v > 0 && $r['lot_do_utc'] === null && ($bl = lot_reczny_blokada_planety($obiektId, $r, $teraz, $kurs))) return ['odmowa' => lot_reczny_blokada_tekst($bl)];
        // Ręczne przejmuje od autopilota: przerwany lot podświetlny, zejście z orbity przy pierwszym przeliczeniu.
        if ($r['lot_do_utc'] !== null && function_exists('floty_lot_przerwij')) { try { floty_lot_przerwij([$obiektId]); } catch (Throwable $e) {} }
        lot_reczny_autopilot_wylacz($obiektId);
        // Prędkość zadana z nawigacji = przepustnice silników głównych (ciąg = v / prędkość maks. przy pełnym ciągu).
        if ($v !== null) {
            [$Sp, $jp] = lot_reczny_stan($obiektId, $teraz);
            $pp = lot_reczny_parametry($Sp, $jp, $r, false);
            lot_reczny_przepustnice($obiektId, $pp['v_gora_pelny'] > 0 ? $v / $pp['v_gora_pelny'] : 0.0);
        }
        $db->prepare('INSERT INTO okrety_lot_reczny (obiekt_id, v_kms, v_cel_kms, kurs_cel_deg, ostatnio_utc) VALUES (?,0,?,?,?)
            ON DUPLICATE KEY UPDATE v_cel_kms=COALESCE(?, v_cel_kms), kurs_cel_deg=COALESCE(?, kurs_cel_deg), ostatnio_utc=ostatnio_utc')
            ->execute([$obiektId, $v ?? 0.0, $kurs, czas_utc($teraz), $v, $kurs]);
        // Kurs zadany prowadzi komputer — suwaki skrętu (manewrowe) wracają na zero, żeby nie kręciły dalej za kurs.
        if ($kurs !== null) foreach (['man_skret_l', 'man_skret_p'] as $k) okret_nastawa_ustaw($obiektId, $k, 0.0);
        return ['ok' => true, 'dziala_za_s' => 0];
    }
    // Autopilot z pulpitu nawigacji (L6): lot do planety układu (daleka orbita) albo do punktu układu (km od słońca) —
    // ta sama droga co rozkaz lotu z mapy (floty_lot), więc okręt z mostkiem leci na fizyce silników.
    if ($kod === 'autopilot') {
        if (!function_exists('floty_lot')) return ['odmowa' => 'Autopilot niedostępny.'];
        $r = lot_reczny_wiersz($obiektId);
        if (!$r || $r['x'] === null) return ['odmowa' => 'Okręt nie ma pozycji w układzie.'];
        [$Sz, $jz] = lot_reczny_stan($obiektId, $teraz);
        if (bitwa_zas(['zasil' => lot_reczny_zasil($Sz, $jz, $r['profil_klasy'] ?? null)], 'v') <= 1e-9)
            return ['odmowa' => 'Silniki nie mają mocy — L1 (rozdział rdzenia: silniki) albo reaktor awaryjny P3.'];
        $cel = [];
        if (!empty($w['planeta_id'])) {
            $q = $db->prepare('SELECT nazwa FROM mapa_planety WHERE id=?');
            $q->execute([(int) $w['planeta_id']]);
            $nazwa = $q->fetchColumn();
            if ($nazwa === false) return ['odmowa' => 'Nie ma takiej planety.'];
            $cel = ['cel_planeta' => (string) $nazwa];
        } elseif (isset($w['kx'], $w['ky']) && is_numeric($w['kx']) && is_numeric($w['ky'])) {
            $cel = ['x' => (float) $r['x'], 'y' => (float) $r['y'], 'kx' => (float) $w['kx'], 'ky' => (float) $w['ky']];
        } else return ['odmowa' => 'Wybierz cel autopilota: planetę albo punkt na ekranie układu.'];
        $poprzednio = $GLOBALS['blad_wyjatkiem'] ?? null;
        $GLOBALS['blad_wyjatkiem'] = true;
        try { $wynik = floty_lot([$obiektId], $cel); }
        catch (Throwable $e) { return ['odmowa' => 'Autopilot: ' . $e->getMessage()]; }
        finally { $GLOBALS['blad_wyjatkiem'] = $poprzednio; }
        $fizyka = in_array($obiektId, array_map('intval', $wynik['fizyka'] ?? []), true);
        return ['ok' => true, 'dziala_za_s' => 0, 'km' => $wynik['km'] ?? null, 'lot_s' => $wynik['lot_s'] ?? null,
            'komunikat' => $fizyka ? 'Autopilot prowadzi okręt: silniki główne (ciąg) i manewrowe (skręt) ustawia komputer.'
                : 'Autopilot poleciał trybem mapy (bez silników okrętu) — lot poza układ albo serwer bez migracji 137 (SQL 043).'];
    }
    if ($kod === 'autopilot_stop') {
        $r = lot_reczny_wiersz($obiektId);
        if ($r && $r['lot_do_utc'] !== null && function_exists('floty_lot_przerwij')) { try { floty_lot_przerwij([$obiektId]); } catch (Throwable $e) {} }
        if (!lot_reczny_autopilot_przerwij($obiektId)) return ['odmowa' => 'Autopilot nie prowadzi okrętu.'];
        return ['ok' => true, 'dziala_za_s' => 0];
    }
    if (in_array($kod, ['nastawa', 'synchronizuj', 'przelacz'], true)) {
        $k = (string) ($w['nastawa'] ?? '');
        if (!isset(BITWA_NASTAWY[$k]) || in_array($k, BITWA_NASTAWY_STANU, true)) return ['odmowa' => 'Nieznana nastawa.'];
        if (str_starts_with($k, 'zrzut_')) return ['odmowa' => 'Poza bitwą rdzeń się nie grzeje — zrzut ciepła działa w bitwie.'];
        if ($k === 'rak_pusk') return ['odmowa' => 'Rakiety odpala się tylko w bitwie.'];
        if ($k === 'hiper_zgoda' && !$d['pelny']) return ['odmowa' => 'Zgodę na skok daje kapitan okrętu albo dowództwo.'];
        $v = max(0.0, min(1.0, (float) ($w['wartosc'] ?? 0)));
        if ($k === 'alarm') {
            if (!$d['pelny'] && !stanowisko_obejmuje($d['moje'], 'Myśliwce')) return ['odmowa' => 'Alarm ogłasza kapitan okrętu, dowództwo albo pulpit myśliwców (P6).'];
            okret_alarm_zapisz($u, $obiektId, $v);
            return ['ok' => true, 'dziala_za_s' => 0];
        }
        if (str_starts_with($k, 'sync_') || str_starts_with($k, 'przel_')) $v = $v >= 0.5 ? 1.0 : 0.0;
        // Lot z mapy prowadzi komputer (suwaki pokazują jego prognozę). Stery odbiera mu STOP, ZATRZYMAJ albo nowy kurs.
        if ($v > 0 && preg_match('/^(sil_|trym_|man_|nav_man_|katdysz_|dysza_|przechyl|sync_nav_|sync_man_|sync_gl_)/', $k)
            && ($rl = lot_reczny_wiersz($obiektId)) && $rl['lot_do_utc'] !== null && czas_z_utc((string) $rl['lot_do_utc']) > $teraz)
            return ['odmowa' => 'Okręt leci trasą z mapy i prowadzi go komputer. Stery przejmiesz przez AWARYJNY STOP, ZATRZYMAJ albo rozkaz kursu.'];
        // Pustka między układami: ciąg i tak by spadł przy następnym odczycie — lepiej od razu powiedzieć dlaczego.
        if ($v > 0 && str_starts_with($k, 'sil_') && ($rp = lot_reczny_domknij_lot($obiektId, lot_reczny_wiersz($obiektId))) && $rp['lot_do_utc'] === null
            && $rp['planeta_id'] === null && $rp['uklad_kx'] === null) {
            [$Sp, $jp] = lot_reczny_stan($obiektId, $teraz);
            if ($txt = lot_reczny_czemu_stoi($obiektId, $rp, $Sp, $jp)) return ['odmowa' => $txt];
        }
        // Silniki główne na bliskiej orbicie dziobem do planety — nie ruszą (ciąg można tylko zmniejszyć).
        if (in_array($k, ['sil_max_l', 'sil_max_p', 'sil_srodek'], true) && $v > (okret_nastawy($obiektId)[$k] ?? BITWA_NASTAWY[$k] ?? 0) + 1e-6
            && ($rb = lot_reczny_wiersz($obiektId)) && $rb['lot_do_utc'] === null && ($bl = lot_reczny_blokada_planety($obiektId, $rb, $teraz)))
            return ['odmowa' => lot_reczny_blokada_tekst($bl)];
        // Ręka na ciągu silników, trymie albo manewrowych odbiera stery autopilotowi (prędkość i kurs zostają, jak były;
        // manewrowe autopilota na zero) — przed zapisem, żeby wyłączenie nie skasowało nowej nastawy.
        if (str_starts_with($k, 'sil_') || str_starts_with($k, 'trym_') || str_starts_with($k, 'man_skret_')) lot_reczny_autopilot_wylacz($obiektId);
        // Okręt, którym jeszcze nikt nie sterował, nie ma wiersza lotu ręcznego — bez niego przepustnice i manewrowe nic nie robiły.
        if (preg_match('/^(sil_|trym_|man_skret_|dysza_|katdysz_)/', $k))
            $db->prepare('INSERT IGNORE INTO okrety_lot_reczny (obiekt_id, v_kms, v_cel_kms, kurs_cel_deg, ostatnio_utc) VALUES (?,0,0,NULL,?)')->execute([$obiektId, czas_utc($teraz)]);
        okret_nastawa_ustaw($obiektId, $k, round($v, 4));
        // Suwak skrętu = ręczny ster: kurs zadany (z rozkazu albo po autopilocie) przestaje obowiązywać — inaczej komputer
        // kręciłby z powrotem do niego pełnym obrotem i znosił skręt manewrowych (okręt stał albo kręcił w drugą stronę).
        if (str_starts_with($k, 'man_skret_'))
            polaczenie_bazy()->prepare('UPDATE okrety_lot_reczny SET kurs_cel_deg=NULL WHERE obiekt_id=?')->execute([$obiektId]);
        if ($k === 'blokada' && $v >= 0.5) okret_nastawa_ustaw($obiektId, 'blokada_od', (float) $teraz);
        return ['ok' => true, 'dziala_za_s' => 0];
    }
    if ($kod === 'wyrownaj') {
        $g = (string) ($w['grupa'] ?? '');
        if (!isset(BITWA_GRUPY_WYROWNANIA[$g])) return ['odmowa' => 'Nieznana grupa wyrównania.'];
        $n = okret_nastawy($obiektId);
        foreach (BITWA_GRUPY_WYROWNANIA[$g] as $k) okret_nastawa_ustaw($obiektId, $k, bitwa_wyrownana($n, $k));
        return ['ok' => true, 'dziala_za_s' => 0];
    }
    if ($kod === 'wzmocnij') {
        $cel = (string) ($w['cel'] ?? '');
        if (!in_array($cel, BITWA_WZMOCNIENIA, true)) return ['odmowa' => 'Nieznany cel wzmocnienia.'];
        $n = okret_nastawy($obiektId);
        if (($n['wzo_' . $cel] ?? 0) > $teraz) return ['odmowa' => 'wzmocnij: odnowienie jeszcze ' . (int) (($n['wzo_' . $cel]) - $teraz) . ' s'];
        okret_nastawa_ustaw($obiektId, 'wzm_' . $cel, (float) ($teraz + 12));
        okret_nastawa_ustaw($obiektId, 'wzo_' . $cel, (float) ($teraz + 36));
        return ['ok' => true, 'dziala_za_s' => 0];
    }
    // Osłony na co dzień: Hz generatora (stopień natywny), tryb automatyczny, zakres automatu — od razu, bez czasu
    // przestrajania (to liczy dopiero bitwa). Generator: id z widoku = numer od 1.
    if (isset($w['generator_id'])) {
        $sl = bitwa_slowniki();
        $p = $sl['profile'][$o['profil_klasy']] ?? null;
        $gn = (int) $w['generator_id'];
        if (!$p || $gn < 1 || $gn > (int) $p['generatory']) return ['odmowa' => 'Nie ma takiego generatora.'];
        $zyly = (int) $p['zyly'];
        $pre = "g{$gn}_";
        if ($kod === 'auto') { okret_nastawa_ustaw($obiektId, $pre . 'auto', 1.0); return ['ok' => true, 'dziala_za_s' => 0]; }
        if ($kod === 'zakres') {
            $min = (int) ($w['hz_min'] ?? 1);
            $max = (int) ($w['hz_max'] ?? $zyly);
            if ($min < 1 || $max < $min || $zyly % $min !== 0 || $zyly % $max !== 0) return ['odmowa' => 'Zakres musi być parą stopni natywnych, MIN ≤ MAX.'];
            okret_nastawa_ustaw($obiektId, $pre . 'min', (float) $min);
            okret_nastawa_ustaw($obiektId, $pre . 'max', (float) $max);
            return ['ok' => true, 'dziala_za_s' => 0];
        }
        $hz = (int) ($w['hz'] ?? 0);
        if ($hz < 1 || $zyly % $hz !== 0) return ['odmowa' => 'To nie jest stopień natywny generatora.'];
        okret_nastawa_ustaw($obiektId, $pre . 'hz', (float) $hz);
        okret_nastawa_ustaw($obiektId, $pre . 'auto', 0.0);
        return ['ok' => true, 'dziala_za_s' => 0];
    }
    if ($kod === 'sensory_zasieg') {
        $km = (int) ($w['zasieg_km'] ?? 0);
        if (!in_array($km, BITWA_ZASIEGI_SENSOROW, true)) return ['odmowa' => 'Nieznany poziom zasięgu sensorów.'];
        okret_nastawa_ustaw($obiektId, 'sens_km', (float) $km);
        return ['ok' => true, 'dziala_za_s' => 0];
    }
    // Myśliwce na co dzień: klucz N pulpitu = klucz N okrętu w świecie (api/klucze.php). Start z hangaru (taśmociąg),
    // rozkazy patrol / ochrona / atak / skan / powrót; atak i skan na cel wskazany na pulpicie albo najbliższy obcy.
    if (isset($w['klucz_id'])) {
        if (!function_exists('klucze_dostepne') || !klucze_dostepne()) return ['odmowa' => 'Klucze myśliwców wymagają migracji 066.'];
        $nr = (int) $w['klucz_id'];
        $q = $db->prepare("SELECT id, start_utc FROM mapa_klucze WHERE okret_id=? AND rodzaj='tie' AND numer=?");
        $q->execute([$obiektId, $nr]);
        $k = $q->fetch(PDO::FETCH_ASSOC);
        if ($kod === 'start') {
            if ($k) return ['odmowa' => "Klucz {$nr} jest już w locie."];
            if ($nr < 1 || $nr > klucze_hangar($obiektId)['tie']['razem']) return ['odmowa' => 'Okręt nie ma takiego klucza w hangarze.'];
            $wynik = klucze_start($u, $obiektId, 'tie', 'automat', true, $nr);
            return ['ok' => true, 'dziala_za_s' => max(0, (int) $wynik['start'] - $teraz), 'nazwa' => $wynik['nazwa']];
        }
        if (!$k) return ['odmowa' => "Klucz {$nr} jest w hangarze — najpierw START."];
        $mapa = ['patrol' => 'patrol', 'ochrona' => 'ochrona', 'eskorta' => 'ochrona', 'atak' => 'atak', 'skan' => 'skan', 'powrot' => 'powrot', 'przechwyc' => 'przechwyc'];
        if (!isset($mapa[$kod])) return ['odmowa' => 'Figury i manewry klucza działają tylko w bitwie — poza nią: patrol, ochrona, atak, skan, powrót.'];
        $cel = null;
        if (in_array($kod, ['atak', 'skan', 'przechwyc'], true)) {
            $cel = (int) ($w['cel_obiekt_id'] ?? 0) ?: null;
            if (!$cel) {
                $tu = klucze_obiekt_km($obiektId, $teraz);
                $moja = starcie_frakcja($o);
                $najblizej = null;
                foreach (klucze_cele($obiektId) as $c) {
                    if ($kod !== 'skan' && empty($c['npc']) && $moja !== null && lot_reczny_frakcja($c) === $moja) continue;
                    $p = klucze_obiekt_km((int) $c['id'], $teraz);
                    if (!$p || !$tu) continue;
                    $d = hypot($p[0] - $tu[0], $p[1] - $tu[1]);
                    if ($najblizej === null || $d < $najblizej[1]) $najblizej = [(int) $c['id'], $d];
                }
                $cel = $najblizej[0] ?? null;
            }
            if (!$cel) return ['odmowa' => 'W układzie nie ma celu dla tego rozkazu.'];
        }
        $wynik = klucze_rozkaz_wydaj($u, [(int) $k['id']], $mapa[$kod], $cel, true);
        return ['ok' => true, 'dziala_za_s' => 0, 'dolot_s' => $wynik['dolot']];
    }
    return ['odmowa' => 'Ten rozkaz działa tylko w bitwie — poza nią pulpity ustawiają napęd, osłony, sensory, nastawy, wzmocnienia i klucze myśliwców.'];
}
