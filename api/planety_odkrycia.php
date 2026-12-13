<?php
// Odkrycia dzikich planet etapami (narzedzia/planety/MECHANIKA.md 22, migracja 122). Tylko gra właściwa.
//
//   GET  api/?a=planeta_dane&ziarno=…                              → {planeta, w, mg, cykl, teraz}: dane dla widoku z orbity
//        cykl: obrót, obieg i księżyce jak w oknie okrętu (albo null), teraz: czas serwera w sekundach
//   POST api/?a=planeta_skan {ziarno, lad, morze, lod, las, gory}  → {planeta, pierwszy}: koniec skanu z orbity (%)
//   POST api/?a=planeta_ladowanie {ziarno, x, y}                   → {planeta, pierwsze}: ziarno powierzchni
//
// Planeta musi być w katalogu (skok floty do jej gwiazdy), więc samo wpisanie ziarna w adresie niczego nie otwiera.
// Parametry wynikają z ziarna planety; w bazie zostają takie, jakie były przy odkryciu. Pierwszy wpis etapu wygrywa.

declare(strict_types=1);

// Udział lądu dla stopni 1–12 (LAD_UDZIAL w prototypie) i opisy stopni do kart.
const ODKRYCIA_LAD = [0.30, 0.33, 0.35, 0.35, 0.34, 0.32, 0.29, 0.35, 0.33, 0.25, 0.12, 0.06];
const ODKRYCIA_LAD_TOLERANCJA = 0.15;
const ODKRYCIA_LADY = ['jeden duży kontynent otoczony wodą', 'dwa duże kontynenty', 'trzy kontynenty', 'cztery kontynenty', 'pięć kontynentów',
    'sześć kontynentów', 'siedem kontynentów', 'wiele średnich lądów wśród oceanów', 'bardzo dużo lądów różnej wielkości',
    'mrowie dużych wysp', 'setki wysepek', 'mrowie malutkich wysepek, wiele wulkanicznych'];

// Rodzaj dzikiej planety z ziarna, w setnych częściach (MECHANIKA.md 32). Tylko przy nowych wpisach katalogu: dawne odkrycia
// mają typ „umiarkowana” i taki zostaje. Oceaniczne i leśne powstają z ziarna wśród umiarkowanych (stopnie lądów i lasu).
const ODKRYCIA_RODZAJE = ['umiarkowana' => 34, 'pustynna' => 14, 'lodowa' => 12, 'wulkaniczna' => 8, 'gazowa' => 14, 'bagienna' => 6, 'skalista' => 12];

function planeta_rodzaj(int $z): string
{
    $r = proto_hash($z, 19, 0) % 100;
    foreach (ODKRYCIA_RODZAJE as $typ => $udzial) {
        if ($r < $udzial) return $typ;
        $r -= $udzial;
    }
    return 'umiarkowana';
}

function odkrycia_dostepne(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT powierzchnia_ziarno FROM planety_odkrycia LIMIT 0'); $jest = true; }
        catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// Te same wzory co planeta() w prototypie (hash(z, n, 0)); klasa pochodzi od prawdziwej gwiazdy, nie z ziarna planety.
function planeta_parametry(int $z): array
{
    $l = 'ABCDEFGHJKLMNPRSTVXZ';
    $h = fn(int $n): int => proto_hash($z, $n, 0);
    return [
        'nazwa' => $l[$h(2) % 20] . $l[$h(3) % 20] . '-' . str_pad((string) ($h(4) % 10000), 4, '0', STR_PAD_LEFT) . ' ' . 'bcd'[$h(5) % 3],
        'srednica' => (int) (floor((6000 + $h(17) % 14000) / 100 + 0.5) * 100),
        'doba' => 18 + $h(9) % 20,
        'ksiezyce' => $h(18) % 4,
        'lady' => 1 + $h(12) % 12, 'brzeg' => 1 + $h(13) % 12, 'las' => 1 + $h(14) % 12, 'gory' => 1 + $h(15) % 12,
    ];
}

// Etap 1: planety skatalogowanej gwiazdy. $utc: data odkrycia gwiazdy (dawne wpisy) albo null = teraz.
function planety_okresl(array $g, ?int $obiektId, ?string $utc = null): void
{
    if (!odkrycia_dostepne() || !$g['planety']) return;
    $q = polaczenie_bazy()->prepare('INSERT IGNORE INTO planety_odkrycia (wersja, tx, ty, nr, planeta_nr, ziarno, gwiazda, gwiazda_typ, gwiazda_klasa,
        nazwa, typ, srednica_km, doba_h, ksiezyce, st_lady, st_brzeg, st_las, st_gory, odkryl_obiekt_id, odkryto_utc)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, UTC_TIMESTAMP()))');
    for ($n = 0; $n < $g['planety']; $n++) {
        $z = gt_ziarno_planety($g, $n);
        $p = planeta_parametry($z);
        $q->execute([GT_WERSJA, $g['tx'], $g['ty'], $g['i'], $n, $z, $g['oznaczenie'], $g['typ'], $g['klasa'], $p['nazwa'], planeta_rodzaj($z), $p['srednica'],
            $p['doba'], $p['ksiezyce'], $p['lady'], $p['brzeg'], $p['las'], $p['gory'], $obiektId, $utc]);
    }
}

// Krótki opis planet gwiazdy do dziennika czujników (etap 1).
function planety_opis_krotki(array $g): string
{
    $o = [];
    for ($n = 0; $n < $g['planety']; $n++) {
        $p = planeta_parametry(gt_ziarno_planety($g, $n));
        $o[] = "{$p['nazwa']}: {$p['srednica']} km, doba {$p['doba']} h, księżyce: {$p['ksiezyce']}";
    }
    return $o ? ' ' . implode('; ', $o) . '.' : '';
}

function planety_odkrycie(int $ziarno): ?array
{
    $q = polaczenie_bazy()->prepare('SELECT p.*, o.nazwa AS okret FROM planety_odkrycia p
        LEFT JOIN mapa_obiekty o ON o.id = p.odkryl_obiekt_id WHERE p.ziarno=? LIMIT 1');
    $q->execute([$ziarno]);
    $r = $q->fetch(PDO::FETCH_ASSOC);
    return $r ? powierzchnia_naloz($r) : null;             // z ustawieniami MG (api/planety_mg.php)
}

// Co już wiadomo: etapy 1–3 (bez stopni terenu i ziarna powierzchni, te są tylko w planeta_widok).
function planety_etapy(array $r): array
{
    return [
        'nr' => (int) $r['planeta_nr'], 'ziarno' => (int) $r['ziarno'], 'nazwa' => $r['nazwa'], 'typ' => $r['typ'],
        'srednica' => (int) $r['srednica_km'], 'doba' => (int) $r['doba_h'], 'ksiezyce' => (int) $r['ksiezyce'],
        'okret' => $r['okret'] ?? null, 'odkryto_utc' => $r['odkryto_utc'],
        'skan' => $r['skan_utc'] === null ? null : [
            'lad' => (int) $r['skan_lad'], 'morze' => (int) $r['skan_morze'], 'lod' => (int) $r['skan_lod'],
            'las' => (int) $r['skan_las'], 'gory' => (int) $r['skan_gory'],
            'opis' => powierzchnia_opis_ladow($r), 'konto' => $r['skan_konto'], 'utc' => $r['skan_utc'],
        ],
        'ladowanie' => $r['lad_utc'] === null ? null : [
            'x' => (float) $r['lad_x'], 'y' => (float) $r['lad_y'], 'konto' => $r['lad_konto'], 'utc' => $r['lad_utc'],
        ],
    ];
}

// Dane dla widoku planety: etapy oraz to, z czego przeglądarka rysuje teren.
function planeta_widok(array $r): array
{
    return planety_etapy($r) + [
        'gwiazda' => $r['gwiazda'], 'gwiazda_typ' => $r['gwiazda_typ'], 'klasa' => $r['gwiazda_klasa'],
        'preset' => ['kont' => (int) $r['st_lady'], 'brzeg' => (int) $r['st_brzeg'], 'las' => (int) $r['st_las'], 'gory' => (int) $r['st_gory']],
        'powierzchnia' => $r['powierzchnia_ziarno'] === null ? null : (int) $r['powierzchnia_ziarno'],
        'parametry' => $r['parametry'] ?? null,
    ];
}

function planety_skan(array $u, array $r, array $we): never
{
    $v = [];
    foreach (['lad', 'morze', 'lod', 'las', 'gory'] as $k) {
        if (!is_numeric($we[$k] ?? null)) blad('Skan jest niepełny.');
        $v[$k] = (int) round((float) $we[$k]);
        if ($v[$k] < 0 || $v[$k] > 100) blad('Skan jest uszkodzony.');
    }
    // Wynik liczy przeglądarka, więc musi się zgadzać z tym, co wynika z ziarna planety.
    $suma = $v['lad'] + $v['morze'];
    $cel = powierzchnia_udzial_ladu($r);
    $lodu = ($r['parametry']['y'] ?? 0) === 2 ? 60 : 20;   // planeta lodowa ma duże czapy
    if (abs($suma + $v['lod'] - 100) > 2 || $v['lod'] > $lodu || $suma < 1 || ($cel !== null && abs($v['lad'] / $suma - $cel) > ODKRYCIA_LAD_TOLERANCJA)) blad('Skan nie zgadza się z pomiarami mostka.');
    $q = polaczenie_bazy()->prepare('UPDATE planety_odkrycia SET skan_lad=?, skan_morze=?, skan_lod=?, skan_las=?, skan_gory=?, skan_konto=?, skan_utc=UTC_TIMESTAMP()
        WHERE ziarno=? AND skan_utc IS NULL');
    $q->execute([$v['lad'], $v['morze'], $v['lod'], $v['las'], $v['gory'], (string) $u['login'], (int) $r['ziarno']]);
    odpowiedz(['planeta' => planeta_widok(planety_odkrycie((int) $r['ziarno'])), 'pierwszy' => $q->rowCount() > 0]);
}

function planety_ladowanie(array $u, array $r, array $we): never
{
    if ($r['skan_utc'] === null) blad('Najpierw potrzebny jest skan planety z orbity.', 409);
    if (($r['parametry']['v'] ?? 0) === 2) blad('Planeta jest cała pod wodą: prom nie ma gdzie wylądować.', 409);
    if (($r['parametry']['y'] ?? 0) === 4) blad('Gazowy olbrzym nie ma powierzchni: prom nie ma gdzie wylądować.', 409);
    if (!is_numeric($we['x'] ?? null) || !is_numeric($we['y'] ?? null)) blad('Nie wskazano lądowiska.');
    $x = (float) $we['x']; $y = (float) $we['y'];
    $obwod = powierzchnia_obwod((float) $r['srednica_km'], $r['parametry'] ?? null);      // m świata gry, jak OBW_M w prototypie
    if (!is_finite($x) || !is_finite($y) || abs($x) > $obwod / 2 + 1 || abs($y) > $obwod / 4 + 1) blad('Lądowisko leży poza planetą.');
    $q = polaczenie_bazy()->prepare('UPDATE planety_odkrycia SET powierzchnia_ziarno=COALESCE(powierzchnia_ziarno, ?), lad_x=?, lad_y=?, lad_konto=?, lad_utc=UTC_TIMESTAMP()
        WHERE ziarno=? AND lad_utc IS NULL');
    $q->execute([random_int(1, 4294967295), $x, $y, (string) $u['login'], (int) $r['ziarno']]);
    odpowiedz(['planeta' => planeta_widok(planety_odkrycie((int) $r['ziarno'])), 'pierwsze' => $q->rowCount() > 0]);
}

function obsluz_odkrycia(string $akcja, bool $post): void
{
    if (!in_array($akcja, ['planeta_dane', 'planeta_skan', 'planeta_ladowanie'], true)) return;
    if ($post !== ($akcja !== 'planeta_dane')) blad('Zła metoda.', 405);
    $u = wymagaj_logowania();
    if (!odkrycia_dostepne()) blad('Zaimportuj SQL/hololink/030_planety_odkrycia.sql.', 503);
    $we = $post ? wejscie() : $_GET;
    $ziarno = is_numeric($we['ziarno'] ?? null) ? (int) $we['ziarno'] : -1;
    $r = $ziarno >= 0 && $ziarno <= 4294967295 ? planety_odkrycie($ziarno) : null;
    // Planeta z map galaktyki z powierzchnią ustaloną przez MG: bez etapów odkrycia i bez wraku.
    if (!$r && $akcja === 'planeta_dane' && ($mapowa = powierzchnia_planeta($ziarno, $u, (int) ($we['planeta'] ?? 0)))) {
        odpowiedz(['planeta' => $mapowa, 'mg' => widocznosc_jest_mg($u), 'w' => planety_zeton($ziarno, null),
            'cykl' => planeta_cykl_widoku((string) $mapowa['nazwa']), 'teraz' => czas_teraz()]);
    }
    if (!$r) blad('Tej planety nie ma w katalogu. Otwórz ją z mapy, przy skatalogowanej gwieździe.', 404);
    if ($akcja === 'planeta_skan') planety_skan($u, $r, $we);
    if ($akcja === 'planeta_ladowanie') planety_ladowanie($u, $r, $we);
    $w = wrak_jedi();
    // Nazwa z mapy może się różnić od katalogowej (gdy ta była zajęta), a cykl szuka planety po nazwie z mapy.
    $m = powierzchnia_wiersz_mapy(uklad_planeta_id((int) $r['tx'], (int) $r['ty'], (int) $r['nr'], (int) $r['planeta_nr']));
    odpowiedz(['planeta' => planeta_widok($r), 'mg' => ($u['rola'] ?? '') === 'mg',
        'cykl' => $m ? planeta_cykl_widoku((string) $m['nazwa']) : null, 'teraz' => czas_teraz(),
        'w' => planety_zeton($ziarno, $w && $w['ziarno_planety'] === $ziarno ? $w['ziarno_wraku'] : null)]);
}
