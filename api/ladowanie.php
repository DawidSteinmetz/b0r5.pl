<?php
// Lądowanie prywatnego statku (narzedzia/planety/MECHANIKA.md 33). Konsola „Lądowanie” dla postaci na pokładzie statku
// z SQL (mapa_obiekty), który może lądować i nie ma hangaru Sentineli: okręty Imperium z Sentinelami mają zamiast tego
// konsolę „Desant” (api/desant.php). Tylko gra właściwa.
//
//   GET  api/?a=ladowanie_stan                 → {statek|null, planeta, ladowiska, miejsca, niebo, odmowa, rozkazy, teraz}
//   POST api/?a=ladowanie_dolot {}             zejście na bliską orbitę (floty_dolot)
//   POST api/?a=ladowanie_start {lokacja_id}   lot w atmosferze na lądowisko (floty_ladowanie, api/atmosfera.php)
//   POST api/?a=ladowanie_przelot {lokacja_id} statek z lądowiska na inne lądowisko tej planety po niskiej orbicie
//        (atm_rodzaj = 'przelot': wznoszenie, łuk z prędkością orbitalną, zejście; migracja 131). Ląduje floty_aktualizuj_hangary.
//
// Na kuli planety są wszystkie miejsca z SQL, które postać zna albo które są publiczne (nad_lokacje), a lądować można na
// każdym takim lądowisku (floty_ladowiska). To nie desant w terenie, więc zgoda MG na planetę z map nie jest potrzebna.
// Rozkaz wydaje właściciel statku, jego kapitan, dowódca floty, konto z dostępem do statku albo MG; reszta załogi widzi podgląd.

declare(strict_types=1);

function ladowanie_dostepne(): bool
{
    return function_exists('floty_ladowanie_dostepne') && floty_ladowanie_dostepne() && desant_dostepny();
}

// Statek, na którego pokładzie jest postać, jeśli może lądować i nie należy do konsoli Desant, albo null.
function ladowanie_statek(array $u): ?array
{
    $id = desant_okret_postaci($u);
    if (!$id || isset(desant_okrety($u)[$id])) return null;
    $q = polaczenie_bazy()->prepare('SELECT o.*, p.nazwa AS planeta, l.nazwa AS ladowisko, l.planeta_id AS lad_planeta_id, lp.nazwa AS lad_planeta,
            COALESCE(n.moze_ladowac, 0) AS moze_ladowac FROM mapa_obiekty o
        LEFT JOIN mapa_planety p ON p.id = o.planeta_id LEFT JOIN lokalizacje l ON l.id = o.ladowisko_id LEFT JOIN mapa_planety lp ON lp.id = l.planeta_id
        LEFT JOIN mapa_naped_jednostki n ON n.obiekt_id = o.id WHERE o.id = ? AND o.aktywny = 1');
    $q->execute([$id]);
    $o = $q->fetch(PDO::FETCH_ASSOC);
    // Statek na lądowisku jest na planecie lądowiska, nawet gdy wiersz okrętu nie ma planety.
    if ($o && $o['ladowisko_id'] && !$o['planeta_id'] && $o['lad_planeta_id']) { $o['planeta_id'] = $o['lad_planeta_id']; $o['planeta'] = $o['lad_planeta']; }
    return $o && (int) $o['moze_ladowac'] ? $o : null;
}

function ladowanie_rozkazy(array $u, array $o): bool
{
    $id = (int) $o['id'];
    if (widocznosc_jest_mg($u) || mb_strtolower((string) ($o['wlasciciel_login'] ?? '')) === mb_strtolower((string) $u['login'])) return true;
    if (floty_jednostka_moze((string) $u['login'], $id) || wskazniki_kapitan('okret:' . $id, $u)) return true;
    $q = polaczenie_bazy()->prepare('SELECT 1 FROM mapa_obiekty_dostep WHERE obiekt_id = ? AND LOWER(konto_login) = LOWER(?) LIMIT 1');
    try { $q->execute([$id, (string) $u['login']]); return (bool) $q->fetchColumn(); } catch (Throwable $e) { return false; }
}

// Znane lądowiska planety z miejscem w km (bez współrzędnych nie da się ich pokazać ani do nich dolecieć).
function ladowanie_ladowiska(array $u, int $planetaId): array
{
    $lok = ruch_lokacje();
    $w = [];
    foreach (floty_ladowiska($planetaId, $u) as $l) {
        $r = $lok['sql:' . (int) $l['id']] ?? null;
        if (!$r || !is_numeric($r['x'] ?? null) || !is_numeric($r['y'] ?? null)) continue;
        $w[] = ['id' => (int) $l['id'], 'nazwa' => (string) $l['nazwa'], 'rodzaj' => (string) ($l['rodzaj'] ?? ''), 'x' => (float) $r['x'], 'y' => (float) $r['y']];
    }
    return $w;
}

// ---------- przelot: lądowisko → lądowisko po niskiej orbicie (MECHANIKA.md 34) ----------
const PRZELOT_KMH = 25000;                                 // ok. 7 km/s: niska orbita, nie lot w atmosferze

function ladowanie_przelot_dostepny(): bool
{
    static $jest = null;
    if ($jest === null) {
        try {
            $q = polaczenie_bazy()->query("SELECT COLUMN_TYPE FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'mapa_obiekty' AND column_name = 'atm_rodzaj'");
            $jest = str_contains((string) $q->fetchColumn(), 'przelot');
        } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// [km po powierzchni, sekundy] przelotu między dwoma lądowiskami planety.
function ladowanie_przelot_czas(int $statekId, string $planeta, int $z, int $do): array
{
    $cykl = astro_cykl($planeta);
    [$s0, $d0] = atm_geo_lokacji($z, $cykl);
    [$s1, $d1] = atm_geo_lokacji($do, $cykl);
    $km = atm_luk_km((float) $cykl['srednica_km'] / 2, $s0, $d0, $s1, $d1);
    return [$km, START_WZNOSZENIE_S + (int) round($km / max(PRZELOT_KMH, atm_predkosc($statekId)) * 3600) + ATM_WEJSCIE_S];
}

// Statek, którym postać może teraz polecieć z lądowiska, na którym stoi (na jego pokładzie albo obok niego), albo null.
function ladowanie_statek_na_ladowisku(array $u, ?array $gdzie): ?array
{
    $o = ladowanie_statek($u);
    if (!$o) {
        if (!preg_match('/^sql:(\d+)$/', (string) ($gdzie['klucz'] ?? ''), $m)) return null;
        $q = polaczenie_bazy()->prepare('SELECT o.*, p.nazwa AS planeta, l.nazwa AS ladowisko, COALESCE(n.moze_ladowac, 0) AS moze_ladowac FROM mapa_obiekty o
            LEFT JOIN mapa_planety p ON p.id = o.planeta_id LEFT JOIN lokalizacje l ON l.id = o.ladowisko_id
            LEFT JOIN mapa_naped_jednostki n ON n.obiekt_id = o.id WHERE o.ladowisko_id = ? AND o.aktywny = 1 AND LOWER(o.wlasciciel_login) = LOWER(?) ORDER BY o.nazwa LIMIT 1');
        $q->execute([(int) $m[1], (string) $u['login']]);
        $o = $q->fetch(PDO::FETCH_ASSOC) ?: null;
        if (!$o || !(int) $o['moze_ladowac']) return null;
    }
    return $o['ladowisko_id'] && ladowanie_rozkazy($u, $o) ? $o : null;
}

// Dla Nawigacji (pulpit „Statkiem”): statek i znane lądowiska tej planety z odległością i czasem przelotu, albo null.
function ladowanie_przeloty(array $u, ?array $gdzie): ?array
{
    if (!ladowanie_dostepne() || !ladowanie_przelot_dostepny() || !($o = ladowanie_statek_na_ladowisku($u, $gdzie))) return null;
    $cele = [];
    foreach (ladowanie_ladowiska($u, (int) $o['planeta_id']) as $l) {
        if ($l['id'] === (int) $o['ladowisko_id']) continue;
        [$km, $s] = ladowanie_przelot_czas((int) $o['id'], (string) $o['planeta'], (int) $o['ladowisko_id'], $l['id']);
        $cele[] = ['id' => $l['id'], 'nazwa' => $l['nazwa'], 'rodzaj' => $l['rodzaj'], 'km' => round($km), 'minuty' => (int) ceil($s / 60)];
    }
    usort($cele, fn($a, $b) => $a['km'] <=> $b['km']);
    return ['statek' => ['id' => (int) $o['id'], 'nazwa' => (string) $o['nazwa'], 'ladowisko' => (string) $o['ladowisko']],
        'na_pokladzie' => desant_okret_postaci($u) === (int) $o['id'], 'cele' => $cele];
}

// Lotem steruje się ze sterowni: kokpit małego statku albo mostek większego (api/poklad.php, plan wnętrza).
function ladowanie_wymagaj_sterowni(array $u, array $o): void
{
    if (function_exists('wnetrze_w_sterowni') && !wnetrze_w_sterowni($u, (int) $o['id']))
        blad('Statkiem steruje się z kokpitu (na większym statku: z mostka). Przejdź tam w Nawigacji: Idź po statku.', 409);
}

function ladowanie_przelot(array $u, int $lokacja): array
{
    if (!ladowanie_przelot_dostepny()) blad('Zaimportuj SQL/hololink/038_przelot_orbitalny.sql.', 503);
    $o = ladowanie_statek($u);
    if (!$o || !$o['ladowisko_id']) blad('Wejdź na pokład statku, który stoi na lądowisku.', 409);
    if (!ladowanie_rozkazy($u, $o)) blad('Lotem kieruje właściciel statku albo jego kapitan.', 403);
    ladowanie_wymagaj_sterowni($u, $o);
    if ($lokacja === (int) $o['ladowisko_id']) blad('Statek już tu stoi.');
    $cel = array_values(array_filter(ladowanie_ladowiska($u, (int) $o['planeta_id']), fn($l) => $l['id'] === $lokacja))[0] ?? null;
    if (!$cel) blad('Nie znasz takiego lądowiska na tej planecie.');
    $id = (int) $o['id'];
    floty_blokada_skoku([$id]);
    $teraz = czas_teraz();
    $cykl = astro_cykl((string) $o['planeta']);
    [$s0, $d0] = atm_geo_lokacji((int) $o['ladowisko_id'], $cykl);
    [$s1, $d1] = atm_geo_lokacji($lokacja, $cykl);
    [$km, $s] = ladowanie_przelot_czas($id, (string) $o['planeta'], (int) $o['ladowisko_id'], $lokacja);
    $kier = round(atm_kierunek($cykl, $d0, $teraz), 2);
    polaczenie_bazy()->prepare("UPDATE mapa_obiekty SET ladowisko_id = NULL, start_utc = ?, podejscie = 'bliska', status = 'w atmosferze',
            orbita_deg = ?, kurs_deg = ?, kurs_start_deg = NULL, kurs_cel_deg = NULL, manewr_od_utc = NULL, manewr_do_utc = NULL,
            atm_rodzaj = 'przelot', atm_od_utc = ?, atm_do_utc = ?, atm_szer0 = ?, atm_dl0 = ?, atm_szer1 = ?, atm_dl1 = ?, atm_orbita_deg = NULL,
            ladowanie_cel_id = ? WHERE id = ? AND ladowisko_id IS NOT NULL")
        ->execute([czas_utc($teraz), $kier, $kier, czas_utc($teraz), czas_utc($teraz + $s), round($s0, 4), round($d0, 4), round($s1, 4), round($d1, 4), $lokacja, $id]);
    return ['ok' => true, 'ladowisko' => $cel['nazwa'], 'km' => round($km), 'koniec' => $teraz + $s];
}

// Nazwa konsoli od ciała, przy którym (albo na którym) jest statek: „Planeta · Kuat”, „Księżyc · Nar Shaddaa”.
function ladowanie_miejsce(string $cialo): string
{
    if ($cialo === '') return 'Lądowanie';
    try { $ksiezyc = !empty(astro_cykl($cialo)['macierz']); } catch (Throwable $e) { $ksiezyc = false; }
    return ($ksiezyc ? 'Księżyc' : 'Planeta') . ' · ' . $cialo;
}

function ladowanie_stan(array $u): array
{
    floty_aktualizuj_ruch();
    $o = ladowanie_statek($u);
    $teraz = czas_teraz();
    if (!$o) return ['statek' => null, 'teraz' => $teraz];
    $atm = !empty($o['atm_do_utc']) && czas_z_utc((string) $o['atm_do_utc']) > $teraz;
    $podejscie = floty_podejscie_teraz($o, $teraz) ?? ($o['podejscie'] ?: null);
    $w = ['teraz' => $teraz, 'rozkazy' => ladowanie_rozkazy($u, $o),
        'sterownia' => !function_exists('wnetrze_w_sterowni') || wnetrze_w_sterowni($u, (int) $o['id']),
        'statek' => ['id' => (int) $o['id'], 'nazwa' => (string) $o['nazwa'], 'klasa' => (string) ($o['klasa'] ?? ''), 'podejscie' => $podejscie,
            'ladowisko' => $o['ladowisko_id'] ? (string) $o['ladowisko'] : null,
            'atmosfera' => $atm ? ['rodzaj' => (string) $o['atm_rodzaj'], 'do' => czas_z_utc((string) $o['atm_do_utc'])] : null,
            'wznosi' => czas_z_utc($o['start_utc'] ?? null) + START_WZNOSZENIE_S > $teraz]];
    $pid = (int) $o['planeta_id'];
    if (!$pid) return $w + ['planeta' => null, 'odmowa' => 'Statek nie jest przy planecie. Leć do niej z mapy galaktyki.'];
    $wyglad = planeta_wyglad_okna($pid);
    $w['planeta'] = ['id' => $pid, 'nazwa' => (string) $o['planeta'], 'widok' => $wyglad ? ['ziarno' => (int) $wyglad['ziarno'], 'parametry' => $wyglad['parametry'] ?? null] : null];
    $w['miejsce'] = ladowanie_miejsce((string) $o['planeta']);
    $w['ladowiska'] = ladowanie_ladowiska($u, $pid);
    $w['miejsca'] = nad_lokacje($u, $pid);
    $w['niebo'] = desant_niebo($o, $teraz);
    // Gdzie statek jest naprawdę (°): na lądowisku albo w locie w atmosferze; kula w konsoli zaczyna widok od tego miejsca.
    // Statek na lądowisku albo w atmosferze nie jest na orbicie: znak na kuli stoi nad tym miejscem, tuż nad powierzchnią
    // (desant_niebo liczy zawsze miejsce na orbicie, a kula rysowała wtedy statek na orbicie z wysokością w km).
    $rp = (float) (astro_cykl((string) $o['planeta'])['srednica_km'] ?? 12000) / 2;
    if ($o['ladowisko_id']) {
        [$s, $d] = atm_geo_lokacji((int) $o['ladowisko_id'], astro_cykl((string) $o['planeta']));
        $w['niebo']['okret'] = ['nad' => ['lat' => round($s, 3), 'lon' => round($d, 3)], 'lon' => round($d, 3), 'lat' => round($s, 3),
            'lot' => null, 'r_km' => $rp, 'wys_km' => 0, 'na_ziemi' => (string) $o['ladowisko']] + $w['niebo']['okret'];
    } elseif ($atm && ($o['atm_szer0'] ?? null) !== null) {
        $od = czas_z_utc((string) $o['atm_od_utc']); $do = czas_z_utc((string) $o['atm_do_utc']);
        $f = max(0.0, min(1.0, ($teraz - $od) / max(1, $do - $od)));
        $d0 = (float) $o['atm_dl0']; $dd = fmod((float) $o['atm_dl1'] - $d0 + 540, 360) - 180;
        $nad = ['lat' => round((float) $o['atm_szer0'] + ((float) $o['atm_szer1'] - (float) $o['atm_szer0']) * $f, 3),
            'lon' => round(fmod($d0 + $dd * $f + 540, 360) - 180, 3)];
        $w['niebo']['okret'] = ['nad' => $nad, 'lon' => $nad['lon'], 'lat' => $nad['lat'], 'lot' => null, 'r_km' => $rp + 30, 'wys_km' => 30,
            'w_atmosferze' => true] + $w['niebo']['okret'];
    }
    // Na lądowisku: przelot na inne lądowisko (czasy jak w pulpicie „Statkiem” Nawigacji).
    if ($o['ladowisko_id'] && ladowanie_przelot_dostepny()) $w['przelot'] = ladowanie_przeloty($u, null)['cele'] ?? [];
    $w['odmowa'] = match (true) {
        (bool) $o['ladowisko_id'] => 'Statek stoi na lądowisku: ' . $o['ladowisko'] . '.' . (isset($w['przelot']) ? ' Wybierz inne lądowisko, żeby tam polecieć.' : ''),
        $atm => 'Statek jest w atmosferze.',
        $w['statek']['wznosi'] => 'Statek jeszcze się wznosi.',
        !empty($o['podlot_do_utc']) && czas_z_utc((string) $o['podlot_do_utc']) > $teraz => 'Statek zmienia orbitę.',
        ($wyglad['parametry']['y'] ?? 0) === 4 => 'To gazowy olbrzym: nie ma powierzchni ani lądowisk.',
        !$w['ladowiska'] => 'Nie znasz na tej planecie żadnego lądowiska.',
        default => null,
    };
    return $w;
}

function obsluz_ladowanie(string $akcja, bool $post): void
{
    if (!in_array($akcja, ['ladowanie_stan', 'ladowanie_dolot', 'ladowanie_start', 'ladowanie_przelot'], true)) return;
    if ($post === ($akcja === 'ladowanie_stan')) blad('Zła metoda.', 405);
    $u = wymagaj_logowania();
    if (!ladowanie_dostepne()) {
        if ($akcja === 'ladowanie_stan') odpowiedz(['statek' => null, 'teraz' => czas_teraz()]);   // bez migracji brak ikony
        blad('Lądowanie nie jest jeszcze dostępne na tym serwerze.', 503);
    }
    if ($akcja === 'ladowanie_stan') odpowiedz(ladowanie_stan($u));
    if ($akcja === 'ladowanie_przelot') { $r = ladowanie_przelot($u, (int) (wejscie()['lokacja_id'] ?? 0)); odpowiedz($r + ['stan' => ladowanie_stan($u)]); }
    $o = ladowanie_statek($u);
    if (!$o) blad('Nie jesteś na pokładzie statku, który może lądować.', 409);
    if (!ladowanie_rozkazy($u, $o)) blad('Lądowaniem kieruje właściciel statku albo jego kapitan.', 403);
    ladowanie_wymagaj_sterowni($u, $o);
    if ($akcja === 'ladowanie_dolot') {
        if (!$o['planeta_id']) blad('Statek nie jest przy planecie.', 409);
        $r = floty_dolot([(int) $o['id']], 'bliska', true);   // zejście do lądowania: statek atmosferyczny bez kordonu
        odpowiedz($r + ['stan' => ladowanie_stan($u)]);
    }
    $lokacja = (int) (wejscie()['lokacja_id'] ?? 0);
    if (!in_array($lokacja, array_column(ladowanie_ladowiska($u, (int) $o['planeta_id']), 'id'), true)) blad('Nie znasz takiego lądowiska na tej planecie.');
    $r = floty_ladowanie([(int) $o['id']], $lokacja);
    odpowiedz($r + ['stan' => ladowanie_stan($u)]);
}
