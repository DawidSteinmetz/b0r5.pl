<?php
// DANE PUBLICZNE (migracja 096): to, co każdy — także gość bez konta — może sprawdzić na mapie.
//
// • publiczne_planeta   — rynek planety (produkcja, zużycie, cena lokalna każdego towaru), legalne PKB, stałe
//                         kontrakty przychodzące i wychodzące, linie turystyczne z najbliższymi odjazdami;
// • publiczne_towary    — lista towarów (do wyszukiwarki);
// • publiczne_towar     — kto towar produkuje, kto go kupuje i za ile, kontrakty na ten towar;
// • publiczne_towar_planety — jeden towar na jednej planecie: z czego składa się cena, kurs giełdy w ostatnim roku,
//                         kontrakty, dostawy graczy dzień po dniu (suma, bez firm), receptury i ceny na innych planetach;
// • publiczne_ranking   — planety według legalnego PKB;
// • publiczne_linie     — linie turystyczne: trasy (ze współrzędnymi do rysowania) i najbliższe kursy.
//
// Legalne = zarejestrowane w systemie B0R5 (obieg oficjalny). Szarej strefy nikt nie umie oszacować, więc jej tu
// nie ma. Kontrakty są jawne tylko co do stron, towaru, wielkości i częstotliwości — bez godzin startu i lądowania,
// tras, punktów skoku i konkretnych statków. Planety niejawne (kategoria widoczności, api/widocznosc.php) są pomijane.

declare(strict_types=1);

const PUBL_DNI_ROKU = 368; // rok standardowy galaktyki
const PUBL_PRZETWORSTWO = 0.3; // część PKB: wartość dodana z przetworzenia zużywanych towarów (Kuat prawie nic nie wydobywa, żyje z przetwórstwa)

function publ_zastrzezone(): array
{
    static $z = null;
    if ($z !== null) return $z;
    // Planety niewidoczne dla gościa (kategoria inna niż o trybie „wszyscy”); reguła: api/widocznosc.php.
    $z = [];
    foreach (planety_niewidoczne_dla(null) as $p) $z[mb_strtolower($p['nazwa'])] = true;
    return $z;
}

function publ_jawna(string $planeta): bool
{
    return !isset(publ_zastrzezone()[mb_strtolower($planeta)]);
}

function publ_planeta_param(): string
{
    $p = trim((string) ($_GET['planeta'] ?? ''));
    if ($p === '' || mb_strlen($p) > 160) blad('Podaj planetę.');
    if (!publ_jawna($p)) blad('Brak danych publicznych dla tej planety.', 404);
    return $p;
}

function publ_kontrakt(array $r): array
{
    return [
        'odbiorca_planeta' => $r['odbiorca_planeta'], 'odbiorca' => $r['odbiorca'], 'odbiorca_rodzaj' => $r['odbiorca_rodzaj'],
        'producent' => $r['producent'], 'towar' => $r['towar'], 'towar_nazwa' => $r['towar_nazwa'],
        't_doba' => (float) $r['t_doba'], 'ladownosc_t' => (int) $r['ladownosc_t'], 'klasa' => $r['klasa'],
        'kursow_doba' => round(86400 / max(1, (int) $r['odstep_s']), 1),
    ];
}

// Dostawy na planetę z ostatnich 24 h świata, towar → ['npc' => t, 'gracze' => t]: stałe linie dostaw NPC
// (oficjalny hurt, t/dobę z rozkładu) i rozładunki transportowców graczy (ttd_kursy, OPEN TTD).
function publ_dostawy(string $planeta): array
{
    $w = [];
    $db = polaczenie_bazy();
    try {
        $q = $db->prepare("SELECT l.towar, SUM(l.t_doba) AS t FROM gosp_linie l JOIN gosp_obiekty o ON o.id = l.obiekt_id
            WHERE l.obieg = 'oficjalny_hurt' AND LOWER(o.planeta) = LOWER(?) GROUP BY l.towar");
        $q->execute([$planeta]);
        // Linie wożą tylko taką część rozkładu, na jaką starcza statków w galaktyce (api/ttd_swiat.php).
        $czesc = min(1.0, ttd_zaspokojenie());
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) $w[$r['towar']]['npc'] = round((float) $r['t'] * $czesc);
    } catch (Throwable $e) { /* baza bez linii dostaw */ }
    try {
        $teraz = czas_teraz();
        // Ładunek powrotny (migracja 121) rozładowuje się na planecie A trasy, a towar kursu jest zapisany przy kursie.
        $p = function_exists('ttd_kol_powrot') && ttd_kol_powrot();
        $towar = $p ? 'COALESCE(k.towar, t.towar)' : 't.towar';
        $cel = $p ? 'CASE WHEN k.powrot = 1 THEN t.planeta_a ELSE t.planeta_b END' : 't.planeta_b';
        $q = $db->prepare("SELECT {$towar} AS towar, SUM(k.ilosc_t) AS t FROM ttd_kursy k JOIN ttd_trasy t ON t.id = k.trasa_id JOIN mapa_planety pb ON pb.id = {$cel}
            WHERE pb.nazwa = ? AND k.koniec_s > ? AND k.koniec_s <= ? AND k.ilosc_t > 0 GROUP BY {$towar}");
        $q->execute([$planeta, $teraz - 86400, $teraz]);
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) $w[$r['towar']]['gracze'] = round((float) $r['t']);
    } catch (Throwable $e) { /* baza bez transportu graczy */ }
    return $w;
}

function publ_rynek(?string $planeta = null, ?string $towar = null): array
{
    if (!tabela_sql_dostepna('publiczny_rynek')) return [];
    $war = [];
    $par = [];
    if ($planeta !== null) { $war[] = 'planeta = ?'; $par[] = $planeta; }
    if ($towar !== null) { $war[] = 'towar = ?'; $par[] = $towar; }
    $q = polaczenie_bazy()->prepare('SELECT * FROM publiczny_rynek' . ($war ? ' WHERE ' . implode(' AND ', $war) : '') . ' ORDER BY planeta, towar_nazwa');
    $q->execute($par);
    $w = [];
    if ($planeta === null && tabela_sql_dostepna('gosp_transakcje_rynku')) { gosp_wymagaj('rynek'); rynek_wczytaj_mape(); } // regiony wszystkich planet jednym zapytaniem
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        if (!publ_jawna((string) $r['planeta'])) continue;
        $g = ttd_rynek_mnozniki((string) $r['planeta'], (string) $r['towar']); // wydarzenia i korekty MG, jak w ttd_rynek()
        // Rozwój planety od dostaw transportowców (api/ttd.php) powiększa produkcję i zużycie.
        $m = function_exists('ttd_rozwoj') ? 1 + ttd_rozwoj((string) $r['planeta']) : 1;
        $prod = round((float) $r['produkcja_t_doba'] * $m, 1);
        $zuz = round((float) $r['zuzycie_t_doba'] * $m, 1);
        $cena = (float) $r['cena_kr_t'];
        // Cena dla kupca chodzi za kursem giełdy; PKB liczy się po cenie stałej, żeby nie skakało z notowaniami.
        $kurs = function_exists('gielda_mnoznik_towaru') ? gielda_mnoznik_towaru((string) $r['towar']) : 1.0;
        $c = ttd_rynek_ceny((float) $r['cena_bazowa_kr_t'], (float) $r['cena_indeks'], (float) $r['produkcja_t_doba'] * ($g['podaz'] ?? 1), (float) $r['zuzycie_t_doba'] * ($g['popyt'] ?? 1), $kurs * ($g['cena'] ?? 1), ttd_premia_stoczni((string) $r['planeta'], (string) $r['towar']));
        $w[] = ['planeta' => $r['planeta'], 'towar' => $r['towar'], 'towar_nazwa' => $r['towar_nazwa'], 'kategoria' => $r['kategoria'],
            'jednostka' => towar_jednostka((string) $r['towar']),
            'produkcja_t_doba' => $prod, 'zuzycie_t_doba' => $zuz, 'cena_kr_t' => round($c['cena'], 2), 'marza_kr_t' => round($c['marza'], 3), 'glebia_t' => round($c['glebia'], 2),
            'cena_cdex_kr_t' => round((float) $r['cena_bazowa_kr_t'] * $kurs, 2), // ceny bazowej nie wysyłamy: to wnętrze gry
            'szacunek' => $r['szczegolowosc'] === 'szacunek', 'wartosc_produkcji_doba' => round($prod * $cena),
            'wartosc_pkb_doba' => round(($prod + PUBL_PRZETWORSTWO * $zuz) * $cena)];
    }
    return $w;
}

// Legalne PKB planety (rejestr B0R5): wartość produkcji po cenach lokalnych i przetwórstwo — 30% wartości zużywanych towarów.
function publ_pkb(array $rynek): array
{
    $doba = 0.0;
    foreach ($rynek as $r) $doba += $r['wartosc_pkb_doba'];
    return ['doba_kr' => round($doba), 'rok_kr' => round($doba * PUBL_DNI_ROKU), 'dni_roku' => PUBL_DNI_ROKU];
}

// Linie turystyczne z przystankami (współrzędne planet), czasami przelotu i najbliższymi kursami w obie strony.
// Przelot między przystankami jak w liniach dostaw: wznoszenie i lot do punktu skoku, skok, dolot (godziny).
function publ_linie(int $ileKursow = 3, ?string $planeta = null): array
{
    if (!tabela_sql_dostepna('turystyka_linie') || !tabela_sql_dostepna('turystyka_przystanki')) return [];
    $db = polaczenie_bazy();
    $linie = $db->query('SELECT * FROM turystyka_linie WHERE aktywna = 1 ORDER BY id')->fetchAll(PDO::FETCH_ASSOC);
    $q = $db->query('SELECT s.linia_id, s.kolejnosc, s.planeta, s.postoj_h, p.x, p.y FROM turystyka_przystanki s
        JOIN mapa_planety p ON p.nazwa = s.planeta ORDER BY s.linia_id, s.kolejnosc');
    $przystanki = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $s) $przystanki[(int) $s['linia_id']][] = $s;
    $teraz = czas_teraz();
    $w = [];
    foreach ($linie as $l) {
        $st = $przystanki[(int) $l['id']] ?? [];
        if (count($st) < 2) continue;
        $jawna = true;
        foreach ($st as $s) if (!publ_jawna((string) $s['planeta'])) $jawna = false;
        if (!$jawna) continue;
        if ($planeta !== null && !in_array(mb_strtolower($planeta), array_map(fn($s) => mb_strtolower((string) $s['planeta']), $st), true)) continue;
        $odstep = max(1, (int) round((float) $l['odstep_h'] * 3600));
        $faza = (int) round((float) $l['faza_h'] * 3600);
        $kursy = [];
        foreach (['tam' => $st, 'powrot' => array_reverse($st)] as $kier => $lista) {
            $przes = $kier === 'tam' ? $faza : $faza + intdiv($odstep, 2);
            $n = (int) ceil(($teraz - $przes) / $odstep);
            for ($i = 0; $i < $ileKursow; $i++) {
                $t = $przes + ($n + $i) * $odstep; // odjazd z pierwszego przystanku
                $etapy = [];
                foreach ($lista as $j => $s) {
                    if ($j > 0) {
                        $a = $lista[$j - 1];
                        $pc = hypot((float) $s['x'] - (float) $a['x'], (float) $s['y'] - (float) $a['y']);
                        $t += (int) round((1.5 + min(40, 3 + $pc / 150) + 1.5) * 3600);
                    }
                    $przylot = $j === 0 ? null : $t;
                    $postoj = ($j === 0 || $j === count($lista) - 1) ? 0 : (int) round((float) $s['postoj_h'] * 3600);
                    $odlot = $j === count($lista) - 1 ? null : ($j === 0 ? $t : $t + $postoj);
                    $etapy[] = ['planeta' => $s['planeta'], 'przylot' => $przylot, 'odlot' => $odlot];
                    if ($odlot !== null) $t = $odlot;
                }
                $kursy[] = ['kierunek' => $kier, 'etapy' => $etapy];
            }
        }
        usort($kursy, fn($a, $b) => $a['etapy'][0]['odlot'] <=> $b['etapy'][0]['odlot']);
        $w[] = ['kod' => $l['kod'], 'nazwa' => $l['nazwa'], 'operator' => $l['operator'], 'statek_klasa' => $l['statek_klasa'],
            'pasazerow' => (int) $l['pasazerow'], 'odstep_h' => (float) $l['odstep_h'], 'cena_kr' => (int) $l['cena_kr'], 'opis' => $l['opis'],
            'przystanki' => array_map(fn($s) => ['planeta' => $s['planeta'], 'x' => (float) $s['x'], 'y' => (float) $s['y'], 'postoj_h' => (float) $s['postoj_h']], $st),
            'kursy' => $kursy];
    }
    return $w;
}

// Rozładunki transportowców graczy dzień po dniu, ostatnie $dni dób świata: [dni temu => tony]. Tylko suma, bez firm.
function publ_dostawy_dni(string $planeta, string $towar, int $dni): array
{
    $w = array_fill(0, $dni, 0.0);
    try {
        $teraz = czas_teraz();
        $p = function_exists('ttd_kol_powrot') && ttd_kol_powrot();
        $kod = $p ? 'COALESCE(k.towar, t.towar)' : 't.towar';
        $cel = $p ? 'CASE WHEN k.powrot = 1 THEN t.planeta_a ELSE t.planeta_b END' : 't.planeta_b';
        $q = polaczenie_bazy()->prepare("SELECT FLOOR((? - k.koniec_s) / 86400) AS dni_temu, SUM(k.ilosc_t) AS t FROM ttd_kursy k
            JOIN ttd_trasy t ON t.id = k.trasa_id JOIN mapa_planety pb ON pb.id = {$cel}
            WHERE pb.nazwa = ? AND {$kod} = ? AND k.koniec_s > ? AND k.koniec_s <= ? AND k.ilosc_t > 0 GROUP BY dni_temu");
        $q->execute([$teraz, $planeta, $towar, $teraz - $dni * 86400, $teraz]);
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) if (isset($w[(int) $r['dni_temu']])) $w[(int) $r['dni_temu']] = round((float) $r['t'], 1);
    } catch (Throwable $e) { /* baza bez transportu graczy */ }
    return $w;
}

// Średnia cena towaru w galaktyce według kursu giełdy z ostatnich $dni dni: [[data, kr/t], …]; bez notowania pusto.
function publ_kurs_historia(string $towar, float $baza, int $dni): array
{
    try {
        if (!function_exists('gielda_towary_powiazane') || !gielda_towary_powiazane()) return [];
        $t = czas_teraz();
        $q = polaczenie_bazy()->prepare('SELECT k.data, k.kurs / i.cena_bazowa AS m FROM gosp_towary g JOIN instrumenty i ON i.symbol = g.gielda_symbol
            JOIN kursy_dzienne k ON k.instrument_id = i.id WHERE g.kod = ? AND i.notowany = 1 AND i.cena_bazowa > 0 AND k.data BETWEEN ? AND ? ORDER BY k.data');
        $q->execute([$towar, date('Y-m-d', $t - $dni * 86400), date('Y-m-d', $t)]);
        // Widełki 0,5–2 jak w gielda_mnoznik_towaru().
        return array_map(fn($r) => [(string) $r['data'], round($baza * max(0.5, min(2.0, (float) $r['m'])), 2)], $q->fetchAll(PDO::FETCH_ASSOC));
    } catch (Throwable $e) { return []; }
}

// Receptury z towarem: 'z' — jak powstaje, 'do' — co się z niego robi. Ceny składników z tej planety, gdy są tu notowane.
// Receptury, które trzeba najpierw opracować (technologia), nie są jawne. 'zrodlo' — typowy zakład, który towar wytwarza.
function publ_receptury(string $towar, array $ceny): array
{
    $w = ['z' => [], 'do' => [], 'zrodlo' => null];
    try {
        $db = polaczenie_bazy();
        $q = $db->prepare('SELECT DISTINCT r.kod, r.nazwa, r.wyrob, r.typowa_t_doba, t.nazwa AS wyrob_nazwa FROM gosp_receptury r JOIN gosp_towary t ON t.kod = r.wyrob
            LEFT JOIN gosp_receptury_towary s ON s.receptura = r.kod AND s.rola = ? AND s.towar = ? WHERE r.technologia IS NULL AND (r.wyrob = ? OR s.towar IS NOT NULL) ORDER BY r.nazwa');
        $q->execute(['we', $towar, $towar]);
        $sklad = $db->prepare('SELECT s.towar, t.nazwa, s.na_tone FROM gosp_receptury_towary s JOIN gosp_towary t ON t.kod = s.towar WHERE s.receptura = ? AND s.rola = ? ORDER BY s.na_tone DESC');
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
            $sklad->execute([$r['kod'], 'we']);
            $we = array_map(fn($s) => ['towar' => $s['towar'], 'nazwa' => $s['nazwa'], 'na_tone' => (float) $s['na_tone'], 'cena' => $ceny[$s['towar']] ?? null], $sklad->fetchAll(PDO::FETCH_ASSOC));
            $w[$r['wyrob'] === $towar ? 'z' : 'do'][] = ['nazwa' => $r['nazwa'], 'wyrob' => $r['wyrob'], 'wyrob_nazwa' => $r['wyrob_nazwa'], 'cena' => $ceny[$r['wyrob']] ?? null, 'sklad' => $we];
        }
        $q = $db->prepare('SELECT p.nazwa, p.nazwa_obiektu, p.wydobycie, w.typowa_doba, p.personel, p.energia_mw FROM gosp_wylanianie w JOIN gosp_profile p ON p.kod = w.profil WHERE w.towar = ?');
        $q->execute([$towar]);
        if ($r = $q->fetch(PDO::FETCH_ASSOC)) $w['zrodlo'] = ['nazwa' => $r['nazwa_obiektu'], 'wydobycie' => (bool) $r['wydobycie'], 't_doba' => (float) $r['typowa_doba'], 'personel' => (int) $r['personel'], 'mw' => (float) $r['energia_mw']];
    } catch (Throwable $e) { /* baza bez receptur (SQL 092) */ }
    return $w;
}

function publ_towar_planety(string $p, string $towar): array
{
    $rynek = publ_rynek($p);
    $tu = null;
    foreach ($rynek as $r) if ($r['towar'] === $towar) $tu = $r;
    if (!$tu) blad('Ten towar nie jest notowany na tej planecie.', 404);
    $t = czas_teraz();
    $g = ttd_rynek_mnozniki((string) $tu['planeta'], $towar, $t);
    $gielda = $tu['cena_cdex_kr_t'];
    $baza = $gielda / (function_exists('gielda_mnoznik_towaru') ? gielda_mnoznik_towaru($towar) : 1.0);
    $poWyd = $gielda * ($g['cena'] ?? 1.0);
    $dostawy = publ_dostawy($p)[$towar] ?? [];
    $kontrakty = [];
    if (tabela_sql_dostepna('publiczne_kontrakty')) {
        $q = polaczenie_bazy()->prepare('SELECT * FROM publiczne_kontrakty WHERE towar = ? AND (LOWER(odbiorca_planeta) = LOWER(?) OR LOWER(producent) = LOWER(?)) ORDER BY t_doba DESC LIMIT 200');
        $q->execute([$towar, $p, $p]);
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) if (publ_jawna((string) $r['odbiorca_planeta']) && publ_jawna((string) $r['producent'])) $kontrakty[] = publ_kontrakt($r);
    }
    $wydarzenia = [];
    if (ja() && tabela_sql_dostepna('gosp_transakcje_rynku')) { // wydarzenia planety widzą zalogowani, jak w rynek_planeta
        gosp_wymagaj('gosp_wydarzenia');
        foreach (gosp_wyd_opis((string) $tu['planeta'], $t) as $x) {
            $x['skutki'] = array_values(array_filter($x['skutki'], fn($s) => in_array($s['co'], ['cena', 'popyt', 'podaz'], true)
                && ($s['towar'] === '' || $s['towar'] === $towar) && ($s['kategoria'] === '' || $s['kategoria'] === $tu['kategoria'])));
            if ($x['skutki']) $wydarzenia[] = $x;
        }
    }
    return ['tu' => $tu, 'pkb' => publ_pkb($rynek), 'wycena' => ['srednia' => round($poWyd, 2), 'miejsce' => round($tu['cena_kr_t'] - $poWyd, 2)],
        'dostawy_24h' => ['npc' => $dostawy['npc'] ?? 0, 'gracze' => $dostawy['gracze'] ?? 0], 'dostawy_dni' => publ_dostawy_dni($p, $towar, 30), 'kurs' => publ_kurs_historia($towar, $baza, 368),
        'kontrakty' => $kontrakty, 'kontrakty_czesc' => round(min(1.0, ttd_zaspokojenie()), 3), 'receptury' => publ_receptury($towar, array_column($rynek, 'cena_kr_t', 'towar')), 'wydarzenia' => $wydarzenia,
        'planety' => array_map(fn($r) => ['planeta' => $r['planeta'], 'prod' => $r['produkcja_t_doba'], 'zuz' => $r['zuzycie_t_doba'], 'cena' => $r['cena_kr_t']], publ_rynek(null, $towar)), 'czas' => $t];
}

function obsluz_publiczne(string $akcja, bool $post): void
{
    $akcje = ['publiczne_planeta', 'publiczne_towary', 'publiczne_towar', 'publiczne_towar_planety', 'publiczne_ranking', 'publiczne_linie'];
    if (!in_array($akcja, $akcje, true)) return;
    if ($post) blad('Zła metoda.', 405);
    $db = polaczenie_bazy();
    try {
        switch ($akcja) {
            case 'publiczne_planeta':
                // Planeta zastrzeżona z własnymi źródłami: rynek tylko dla konta, które ją widzi.
                $n = trim((string) ($_GET['planeta'] ?? ''));
                if ($n !== '' && !publ_jawna($n) && ($ja = ja())) {
                    $q = $db->prepare('SELECT id, nazwa FROM mapa_planety WHERE nazwa = ? LIMIT 1');
                    $q->execute([$n]);
                    $wl = $q->fetch(PDO::FETCH_ASSOC);
                    if ($wl && planeta_widoczna_dla((int) $wl['id'], $ja) && ($rynek = ttd_rynek_wlasny((string) $wl['nazwa']))) {
                        odpowiedz(['planeta' => $wl['nazwa'], 'rynek' => $rynek, 'pkb' => publ_pkb([]), 'kontrakty_przychodzace' => [], 'kontrakty_wychodzace' => [], 'linie' => [], 'czas' => czas_teraz()]);
                    }
                }
                $p = publ_planeta_param();
                $rynek = publ_rynek($p);
                $dostawy = publ_dostawy($p);
                foreach ($rynek as &$r) $r['dostawy_24h'] = ['npc' => $dostawy[$r['towar']]['npc'] ?? 0, 'gracze' => $dostawy[$r['towar']]['gracze'] ?? 0];
                unset($r);
                $przych = $wych = [];
                if (tabela_sql_dostepna('publiczne_kontrakty')) {
                    $q = $db->prepare('SELECT * FROM publiczne_kontrakty WHERE LOWER(odbiorca_planeta) = LOWER(?) OR LOWER(producent) = LOWER(?) ORDER BY t_doba DESC');
                    $q->execute([$p, $p]);
                    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
                        if (!publ_jawna((string) $r['odbiorca_planeta']) || !publ_jawna((string) $r['producent'])) continue;
                        if (mb_strtolower((string) $r['odbiorca_planeta']) === mb_strtolower($p)) $przych[] = publ_kontrakt($r);
                        else $wych[] = publ_kontrakt($r);
                    }
                }
                odpowiedz(['planeta' => $p, 'rynek' => $rynek, 'pkb' => publ_pkb($rynek), 'kontrakty_przychodzace' => array_slice($przych, 0, 60),
                    'kontrakty_wychodzace' => array_slice($wych, 0, 60), 'linie' => publ_linie(2, $p), 'czas' => czas_teraz()]);

            case 'publiczne_towary':
                if (!tabela_sql_dostepna('gosp_towary')) odpowiedz(['towary' => []]);
                // Cechy przewozu unikatów (migracja 106) — przed nią zapytanie bez tych kolumn.
                try {
                    $q = $db->query('SELECT kod, nazwa, kategoria, cena_bazowa_kr_t, unikat, ladunek_max_t, kapitan_min_ranga, warunki_transportu
                        FROM gosp_towary ORDER BY kategoria, nazwa');
                } catch (Throwable $e) {
                    $q = $db->query('SELECT kod, nazwa, kategoria, cena_bazowa_kr_t FROM gosp_towary ORDER BY kategoria, nazwa');
                }
                odpowiedz(['towary' => array_map(fn($r) => ['kod' => $r['kod'], 'nazwa' => $r['nazwa'], 'kategoria' => $r['kategoria'], 'jednostka' => towar_jednostka((string) $r['kod']),
                    'cena_cdex_kr_t' => round((float) $r['cena_bazowa_kr_t'] * (function_exists('gielda_mnoznik_towaru') ? gielda_mnoznik_towaru((string) $r['kod']) : 1.0), 2), 'unikat' => !empty($r['unikat']),
                    'ladunek_max_t' => isset($r['ladunek_max_t']) ? (float) $r['ladunek_max_t'] : null,
                    'kapitan_min_ranga' => (int) ($r['kapitan_min_ranga'] ?? 0), 'warunki' => (string) ($r['warunki_transportu'] ?? '')],
                    $q->fetchAll(PDO::FETCH_ASSOC))]);

            case 'publiczne_towar':
                $t = trim((string) ($_GET['towar'] ?? ''));
                if ($t === '' || strlen($t) > 40) blad('Podaj towar.');
                $rynek = publ_rynek(null, $t);
                $producenci = array_values(array_filter($rynek, fn($r) => $r['produkcja_t_doba'] > 0));
                $odbiorcy = array_values(array_filter($rynek, fn($r) => $r['zuzycie_t_doba'] > 0));
                usort($producenci, fn($a, $b) => $a['cena_kr_t'] <=> $b['cena_kr_t']);
                usort($odbiorcy, fn($a, $b) => $b['cena_kr_t'] <=> $a['cena_kr_t']);
                $kontrakty = [];
                if (tabela_sql_dostepna('publiczne_kontrakty')) {
                    $q = $db->prepare('SELECT * FROM publiczne_kontrakty WHERE towar = ? ORDER BY t_doba DESC LIMIT 200');
                    $q->execute([$t]);
                    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
                        if (publ_jawna((string) $r['odbiorca_planeta']) && publ_jawna((string) $r['producent'])) $kontrakty[] = publ_kontrakt($r);
                    }
                }
                odpowiedz(['towar' => $t, 'producenci' => $producenci, 'odbiorcy' => $odbiorcy, 'kontrakty' => $kontrakty]);

            case 'publiczne_towar_planety':
                $t = trim((string) ($_GET['towar'] ?? ''));
                if ($t === '' || strlen($t) > 40) blad('Podaj towar.');
                odpowiedz(publ_towar_planety(publ_planeta_param(), $t));

            case 'publiczne_ranking':
                $pkb = [];
                foreach (publ_rynek() as $r) {
                    $k = mb_strtolower($r['planeta']);
                    $pkb[$k] ??= ['planeta' => $r['planeta'], 'doba_kr' => 0.0, 'szacunek' => false];
                    $pkb[$k]['doba_kr'] += $r['wartosc_pkb_doba'];
                    $pkb[$k]['szacunek'] = $pkb[$k]['szacunek'] || $r['szacunek'];
                }
                $lista = array_values(array_filter($pkb, fn($x) => $x['doba_kr'] > 0));
                usort($lista, fn($a, $b) => $b['doba_kr'] <=> $a['doba_kr']);
                foreach ($lista as &$x) { $x['doba_kr'] = round($x['doba_kr']); $x['rok_kr'] = round($x['doba_kr'] * PUBL_DNI_ROKU); }
                unset($x);
                odpowiedz(['ranking' => array_slice($lista, 0, 50), 'dni_roku' => PUBL_DNI_ROKU]);

            case 'publiczne_linie':
                odpowiedz(['linie' => publ_linie(3), 'czas' => czas_teraz()]);
        }
    } catch (Throwable $e) {
        blad('Dane publiczne są chwilowo niedostępne.', 503);
    }
}
