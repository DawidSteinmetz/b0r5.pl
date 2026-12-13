<?php
// Wygląd powierzchni planet ustalany przez MG (narzedzia/planety/MECHANIKA.md 24, migracja 124). Tylko gra właściwa.
//
//   GET  api/?a=mg_planety                                  (MG) wszystkie planety, które widzi MG
//   GET  api/?a=mg_planeta&id=…                             (MG) dane planety do edytora (prototyp #mg<id>)
//   POST api/?a=mg_planeta_zapisz {id, ziarno?, parametry}  (MG) zapis wyglądu
//   POST api/?a=mg_planeta_przywroc {id}                    (MG) usuwa ustawienia MG (wraca wygląd z typu planety)
//   POST api/?a=mg_planeta_generuj {id}                     (MG) planeta z map: nowe ziarno, te same ustawienia (migracja 130)
//   POST api/?a=mg_planeta_cofnij {id}                      (MG) przywraca stan sprzed ostatniej zmiany z historii (migracja 130)
//   GET  api/?a=planeta_powierzchnia&nazwa=…                ziarno planety z map z ustaloną powierzchnią albo null
//
// Edytor nie dostaje żetonu wraku. Zapis MG nie zmienia planety_odkrycia (skan, lądowanie, ziarno powierzchni).
//
// Wygląd z typu (MECHANIKA.md 32): planeta z map bez wpisu MG ma w oknie wygląd z ziarna domyślnego i z typ_planety. To tylko
// obraz: desant na planetę z map nadal wymaga wpisu MG (zapisu w edytorze albo „Wygeneruj ponownie”).

declare(strict_types=1);

// Parametry generatora jak w adresie prototypu: [najmniej, najwięcej].
// k lądy, b brzeg, l las, g góry · d średnica (km), t doba (h), m księżyce · c miasto, u zabudowa (%), o morza, r rejony ·
// p wzór (1 = Coruscant) · v woda i ląd: 0 zwykła, 1 sam ląd, 2 sam ocean
const POWIERZCHNIA_PARAMETRY = ['k' => [1, 12], 'b' => [1, 12], 'l' => [1, 12], 'g' => [1, 12], 'd' => [1000, 40000], 't' => [4, 200],
    'm' => [0, 6], 'c' => [0, 1], 'u' => [5, 100], 'o' => [0, 1], 'r' => [1, 16], 'p' => [0, 1], 'v' => [0, 2], 'y' => [0, 6],
    'e' => [0, 1],                                      // prawdziwy obwód zamiast pomniejszonego (MECHANIKA.md 37), tylko pustynna bez mórz
    'h' => [0, 12], 'f' => [1, 12], 's' => [0, 12], 'n' => [0, 9999], 'j' => [0, 6]];      // chmury: zachmurzenie, wielkość, wiatr, układ, burze piaskowe (MECHANIKA.md 36)
// y: rodzaj planety (RODZAJE w js/rdzen/planety/teren.js). 0 umiarkowana, reszta jak niżej.
const POWIERZCHNIA_RODZAJE = [1 => 'pustynna', 2 => 'lodowa', 3 => 'wulkaniczna', 4 => 'gazowa', 5 => 'bagienna', 6 => 'skalista'];
// Typ planety (planety_gry.typ_planety, planety_odkrycia.typ) → ustawienia generatora. Reszta z ziarna. Te same podpowiedzi
// daje edytor MG po wyborze rodzaju (prototyp, generatorUI).
const POWIERZCHNIA_Z_TYPU = [
    'pustynna' => ['y' => 1, 'v' => 1, 'l' => 1, 'e' => 1], 'lodowa' => ['y' => 2, 'l' => 2], 'wulkaniczna' => ['y' => 3, 'g' => 10],
    'gazowa' => ['y' => 4], 'bagienna' => ['y' => 5, 'l' => 10, 'g' => 2], 'skalista' => ['y' => 6, 'v' => 1, 'l' => 1],
    'oceaniczna' => ['k' => 11], 'lesna' => ['l' => 11], 'miasto' => ['c' => 1, 'u' => 70, 'o' => 1, 'r' => 6],
    'pionowe_miasto' => ['c' => 1, 'u' => 100, 'o' => 0, 'r' => 8],
];

// Prawdziwy obwód ma tylko planeta pustynna bez mórz z ustawieniem e = 1 (ten sam warunek co P.pelna w js/rdzen/planety/teren.js).
function powierzchnia_prawdziwa_skala(?array $p): bool
{
    return (int) ($p['e'] ?? 0) === 1 && (int) ($p['y'] ?? 0) === 1 && (int) ($p['v'] ?? 0) === 1 && empty($p['c']) && empty($p['p']);
}

// Obwód świata planety w metrach: prawdziwy albo pomniejszony (64 km na 12 742 km średnicy). Jak OBW_M w teren.js.
function powierzchnia_obwod(float $srednicaKm, ?array $p): float
{
    return (float) round(powierzchnia_prawdziwa_skala($p) ? M_PI * 1000 * $srednicaKm : 64000 * $srednicaKm / 12742);
}

function powierzchnia_z_typu(?string $typ): array
{
    return POWIERZCHNIA_Z_TYPU[(string) $typ] ?? [];
}

function powierzchnia_historia_dostepna(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT ziarno FROM planety_powierzchnia_historia LIMIT 0'); $jest = true; }
        catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}
const POWIERZCHNIA_WZOR = ['d' => 12240, 't' => 24, 'm' => 4];      // wzór Coruscant (WZORY w prototypie)

function powierzchnia_dostepna(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT ziarno FROM planety_powierzchnia LIMIT 0'); $jest = true; }
        catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// Sprawdza parametry. Wzór wyklucza resztę oprócz chmur, a miasto ma własne ustawienie mórz, więc wyklucza sam ląd i sam ocean.
function powierzchnia_sprawdz($we): array
{
    if (!is_array($we) || !$we) blad('Brak parametrów planety.');
    $w = [];
    foreach ($we as $k => $v) {
        if (!is_string($k) || !isset(POWIERZCHNIA_PARAMETRY[$k])) blad('Nieznany parametr planety.');
        $v = filter_var($v, FILTER_VALIDATE_INT);
        [$min, $maks] = POWIERZCHNIA_PARAMETRY[$k];
        if ($v === false || $v < $min || $v > $maks) blad("Parametr „{$k}” musi być liczbą całkowitą od {$min} do {$maks}.");
        $w[$k] = $v;
    }
    if (!empty($w['p'])) return ['p' => 1] + array_intersect_key($w, ['h' => 1, 'f' => 1, 's' => 1, 'n' => 1, 'j' => 1]);
    if (!empty($w['c'])) { $w['v'] = 0; unset($w['y']); }
    if (!empty($w['e']) && !powierzchnia_prawdziwa_skala($w)) unset($w['e']);   // 0 zostaje: MG wybrał pomniejszony
    return $w;
}

// Ustawienia MG planety albo null, gdy MG ich nie ustalił ([] = wpis MG z samym ziarnem, np. planeta umiarkowana po „Wygeneruj”).
function powierzchnia_parametry(int $planetaId): ?array
{
    if (!powierzchnia_dostepna()) return null;
    $q = polaczenie_bazy()->prepare('SELECT parametry FROM planety_powierzchnia WHERE planeta_id=?');
    $q->execute([$planetaId]);
    $p = $q->fetchColumn();
    if ($p === false) return null;
    $p = json_decode((string) $p, true);
    return is_array($p) ? array_map('intval', array_intersect_key($p, POWIERZCHNIA_PARAMETRY)) : [];
}

// Nakłada ustawienia MG na wiersz planety_odkrycia, a bez nich ustawienia z typu (rodzaj losowany przy odkryciu, od migracji
// 130; dawne odkrycia mają typ „umiarkowana”). W bazie wpis odkrywcy zostaje bez zmian. parametry_mg: czy ustawił je MG.
function powierzchnia_naloz(array $r): array
{
    $p = powierzchnia_parametry(uklad_planeta_id((int) $r['tx'], (int) $r['ty'], (int) $r['nr'], (int) $r['planeta_nr']));
    $r['parametry_mg'] = $p !== null;
    $p ??= powierzchnia_z_typu((string) ($r['typ'] ?? '')) ?: null;
    $r['parametry'] = $p;
    if (!$p) return $r;
    foreach (['d' => 'srednica_km', 't' => 'doba_h', 'm' => 'ksiezyce', 'k' => 'st_lady', 'b' => 'st_brzeg', 'l' => 'st_las', 'g' => 'st_gory'] as $k => $pole) {
        $v = !empty($p['p']) ? (POWIERZCHNIA_WZOR[$k] ?? null) : ($p[$k] ?? null);
        if ($v !== null) $r[$pole] = $v;
    }
    return $r;
}

// Udział lądu, z którym porównuje się skan (0–1), albo null, gdy nie da się go przewidzieć (miasto, wzór).
function powierzchnia_udzial_ladu(array $r): ?float
{
    $p = $r['parametry'] ?? null ?: [];
    if (!empty($p['p']) || !empty($p['c']) || ($p['y'] ?? 0) === 4) return null;
    if (!empty($p['v'])) return $p['v'] === 1 ? 1.0 : 0.0;
    return ODKRYCIA_LAD[max(1, min(12, (int) $r['st_lady'])) - 1];
}

function powierzchnia_opis_ladow(array $r): string
{
    $p = $r['parametry'] ?? null ?: [];
    if (!empty($p['p']) || !empty($p['c'])) return 'planeta-miasto';
    if (($p['y'] ?? 0) === 4) return 'gazowy olbrzym, bez powierzchni';
    if (!empty($p['v'])) return $p['v'] === 1 ? 'sam ląd, bez mórz' : 'sam ocean, bez lądu';
    return ODKRYCIA_LADY[max(1, min(12, (int) $r['st_lady'])) - 1];
}

function powierzchnia_ziarno_domyslne(int $planetaId): int
{
    return gt_hash32($planetaId, 0, 0, 2000);
}

// Planeta z map (nie z gwiazd szumu) w kształcie planeta_widok. Nie ma etapów odkrycia: ziarno powierzchni = ziarno.
function powierzchnia_z_mapy(array $m, int $ziarno, ?array $p): array
{
    $b = planeta_parametry($ziarno);
    $cykl = astro_cykl((string) $m['nazwa']);
    $typ = (string) ($cykl['gwiazdy'][0]['typ'] ?? 'G');
    $wartosc = fn(string $k, $domyslna) => !empty($p['p']) ? (POWIERZCHNIA_WZOR[$k] ?? $domyslna) : ($p[$k] ?? $domyslna);
    $srednica = (float) $m['srednica'] > 0 ? (float) $m['srednica'] : $b['srednica'];
    $doba = (float) $m['doba'] > 0 ? (float) $m['doba'] : $b['doba'];
    return [
        'nr' => 0, 'ziarno' => $ziarno, 'nazwa' => (string) $m['nazwa'], 'typ' => (string) (($m['typ_planety'] ?? '') ?: 'planeta'),
        'srednica' => (int) $wartosc('d', max(1000, min(40000, (int) round($srednica)))),
        'doba' => (int) $wartosc('t', max(4, min(200, (int) round($doba)))),
        'ksiezyce' => (int) $wartosc('m', max(0, min(6, (int) $m['ksiezyce']))),
        'okret' => null, 'odkryto_utc' => null, 'skan' => null, 'ladowanie' => null, 'z_mapy' => true,
        'gwiazda' => (string) $m['nazwa'], 'gwiazda_typ' => $typ,
        // Prototyp ma światło gwiazd F, G, K i M: gorętsze gwiazdy dostają światło F, pozostałe najbliższe.
        'klasa' => ['O' => 'F', 'B' => 'F', 'A' => 'F', 'WD' => 'F', 'RG' => 'M'][$typ] ?? (in_array($typ, ['F', 'G', 'K', 'M'], true) ? $typ : 'G'),
        'preset' => ['kont' => (int) $wartosc('k', $b['lady']), 'brzeg' => (int) $wartosc('b', $b['brzeg']),
            'las' => (int) $wartosc('l', $b['las']), 'gory' => (int) $wartosc('g', $b['gory'])],
        'powierzchnia' => $ziarno, 'parametry' => $p,
    ];
}

function powierzchnia_wiersz_mapy(int $planetaId): ?array
{
    $gry = tabela_sql_dostepna('planety_gry');
    $q = polaczenie_bazy()->prepare('SELECT p.id, p.nazwa, p.doba, p.srednica, p.ksiezyce, p.typ_ciala' . ($gry ? ', g.typ_planety' : '') . ' FROM mapa_planety p'
        . ($gry ? ' LEFT JOIN planety_gry g ON g.planeta_id=p.id' : '') . ' WHERE p.id=?');
    $q->execute([$planetaId]);
    $m = $q->fetch(PDO::FETCH_ASSOC);
    return $m && ($m['typ_ciala'] ?? '') !== 'czarna_dziura' ? $m : null;
}

// Planeta z map, której powierzchnię ustalił MG, po ziarnie. Tylko dla konta, które widzi ją na swojej mapie.
// $planetaId: planeta bez wpisu MG (konsola Lądowanie) — pasuje, gdy $ziarno to jej ziarno domyślne; wygląd z typu planety.
function powierzchnia_planeta(int $ziarno, array $u, int $planetaId = 0): ?array
{
    if (!powierzchnia_dostepna()) return null;
    $q = polaczenie_bazy()->prepare('SELECT planeta_id FROM planety_powierzchnia WHERE ziarno=? AND planeta_id < ?');
    $q->execute([$ziarno, UKLAD_ID_OD]);
    $id = (int) $q->fetchColumn();
    if (!$id && $planetaId > 0 && $planetaId < UKLAD_ID_OD && powierzchnia_parametry($planetaId) === null && powierzchnia_ziarno_domyslne($planetaId) === $ziarno) $id = $planetaId;
    if (!$id || !planeta_widoczna_dla($id, $u) || !($m = powierzchnia_wiersz_mapy($id))) return null;
    return powierzchnia_z_mapy($m, ...powierzchnia_mapy_ziarno($id, $m));
}

// Wiersz planety_odkrycia planety z gwiazdy szumu (miejsce gwiazdy z powrotem z id). Null = planeta z map.
function powierzchnia_odkrycie(int $planetaId): ?array
{
    if (!uklad_z_szumu($planetaId)) return null;
    $n = $planetaId - UKLAD_ID_OD;
    $kafel = intdiv(intdiv($n, 2), 10000);
    $q = polaczenie_bazy()->prepare('SELECT ziarno FROM planety_odkrycia WHERE wersja=? AND tx=? AND ty=? AND nr=? AND planeta_nr=?');
    $q->execute([GT_WERSJA, $kafel % GT_TX, intdiv($kafel, GT_TX), intdiv($n, 2) % 10000, $n % 2]);
    $z = $q->fetchColumn();
    return $z === false ? null : planety_odkrycie((int) $z);
}

// Z czego okno okrętu rysuje planetę z ziarna (MECHANIKA.md 29) albo null: wtedy rysuje ją po staremu, z typu planety.
// Planeta gwiazdy szumu dopiero po zapisanym skanie z orbity, żeby okno nie zdradziło lądów. Planeta z map, gdy bieżące
// konto widzi ją na mapie: z ustawień MG, a bez nich z ziarna domyślnego i typu planety (MECHANIKA.md 32).
function planeta_wyglad_okna(int $planetaId): ?array
{
    if (!odkrycia_dostepne()) return null;
    if (uklad_z_szumu($planetaId)) {
        $r = powierzchnia_odkrycie($planetaId);
        $widok = $r && $r['skan_utc'] !== null ? planeta_widok($r) : null;
    } else {
        if (!mapa_planeta_widoczna($planetaId) || !($m = powierzchnia_wiersz_mapy($planetaId))) return null;
        $widok = powierzchnia_z_mapy($m, ...powierzchnia_mapy_ziarno($planetaId, $m));
    }
    return $widok ? array_intersect_key($widok, array_flip(['ziarno', 'srednica', 'klasa', 'preset', 'parametry'])) : null;
}

// Obrót, obieg i księżyce planety o nazwie z mapy dla widoku z orbity: ten sam cykl co w oknie okrętu. Null, gdy planety
// nie ma na mapie (układ jeszcze nie powstał); prototyp ma wtedy własny zegar.
function planeta_cykl_widoku(string $nazwa): ?array
{
    $c = astro_cykl($nazwa);
    if (empty($c['mapa_id']) || $c['doba_h'] <= 0 || $c['rok_dni'] <= 0) return null;
    return array_intersect_key($c, array_flip(['epoka', 'doba_h', 'rok_dni', 'faza_obrotu', 'faza_orbity', 'ksiezyce', 'srednica_km']));   // srednica_km: do współrzędnych
}

// Ziarno i ustawienia planety z map: z wpisu MG albo (bez niego) ziarno domyślne i ustawienia z typu planety.
function powierzchnia_mapy_ziarno(int $id, array $m): array
{
    $p = powierzchnia_parametry($id);
    if ($p !== null) {
        $q = polaczenie_bazy()->prepare('SELECT ziarno FROM planety_powierzchnia WHERE planeta_id=?');
        $q->execute([$id]);
        return [(int) $q->fetchColumn(), $p];
    }
    return [powierzchnia_ziarno_domyslne($id), powierzchnia_z_typu($m['typ_planety'] ?? null)];
}

// Dane do edytora MG: [widok planety, czy z gwiazdy szumu]. Odmawia, gdy MG jej nie widzi (np. zapieczętowana).
function powierzchnia_dla_mg(int $id, array $u): array
{
    if (!planeta_widoczna_dla($id, $u) || !($m = powierzchnia_wiersz_mapy($id))) blad('Nie ma takiej planety.', 404);
    if (uklad_z_szumu($id)) {
        $r = powierzchnia_odkrycie($id);
        if (!$r) blad('Ta planeta nie ma wpisu w katalogu odkryć.', 404);
        return [['nazwa' => (string) $m['nazwa']] + planeta_widok($r), true];
    }
    return [powierzchnia_z_mapy($m, ...powierzchnia_mapy_ziarno($id, $m)), false];
}

// Zapisuje w historii obecny stan planety (wpis MG albo jego brak) przed zmianą. Bez tabeli historii nic nie robi.
function powierzchnia_zapamietaj(int $id, array $u): void
{
    if (!powierzchnia_historia_dostepna()) return;
    $db = polaczenie_bazy();
    $q = $db->prepare('SELECT ziarno, parametry, zmienil_login, zmieniono_utc FROM planety_powierzchnia WHERE planeta_id=?');
    $q->execute([$id]);
    $r = $q->fetch(PDO::FETCH_ASSOC) ?: ['ziarno' => null, 'parametry' => null, 'zmienil_login' => null, 'zmieniono_utc' => null];
    $db->prepare('INSERT INTO planety_powierzchnia_historia (planeta_id, ziarno, parametry, zmienil_login, zmieniono_utc, zastapil_login, zastapiono_utc)
        VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())')->execute([$id, $r['ziarno'], $r['parametry'], $r['zmienil_login'], $r['zmieniono_utc'], (string) $u['login']]);
}

// Czy ziarno ma już inna planeta z wpisem MG.
function powierzchnia_ziarno_zajete_mapa(int $ziarno, int $id): bool
{
    $q = polaczenie_bazy()->prepare('SELECT 1 FROM planety_powierzchnia WHERE ziarno=? AND planeta_id<>?');
    $q->execute([$ziarno, $id]);
    return (bool) $q->fetchColumn();
}

// To samo i dodatkowo planety z katalogu odkryć (dla planet z map; odkryta znalazłaby w katalogu samą siebie).
function powierzchnia_ziarno_zajete(int $ziarno, int $id): bool
{
    return powierzchnia_ziarno_zajete_mapa($ziarno, $id) || planety_odkrycie($ziarno) !== null;
}

function powierzchnia_wpisz(int $id, int $ziarno, array $p, string $login): void
{
    polaczenie_bazy()->prepare('INSERT INTO planety_powierzchnia (planeta_id, ziarno, parametry, zmienil_login, zmieniono_utc) VALUES (?, ?, ?, ?, UTC_TIMESTAMP())
        ON DUPLICATE KEY UPDATE ziarno=VALUES(ziarno), parametry=VALUES(parametry), zmienil_login=VALUES(zmienil_login), zmieniono_utc=VALUES(zmieniono_utc)')
        ->execute([$id, $ziarno, json_encode($p ?: new stdClass()), $login]);
}

// Do ostrzeżenia przed zmianą terenu: lokacje z kilometrami i desanty na planecie oraz liczba zmian w historii.
function powierzchnia_liczniki(): array
{
    $db = polaczenie_bazy();
    $grupuj = function (string $sql) use ($db): array {
        try { return array_map('intval', $db->query($sql)->fetchAll(PDO::FETCH_KEY_PAIR)); } catch (Throwable $e) { return []; }
    };
    return [
        'lokacje' => tabela_sql_dostepna('lokalizacje') ? $grupuj("SELECT planeta_id, COUNT(*) FROM lokalizacje WHERE status='aktywna' AND x_km IS NOT NULL GROUP BY planeta_id") : [],
        'desanty' => desant_dostepny() ? $grupuj('SELECT planeta_id, COUNT(*) FROM desanty GROUP BY planeta_id') : [],
        'historia' => powierzchnia_historia_dostepna() ? $grupuj('SELECT planeta_id, COUNT(*) FROM planety_powierzchnia_historia GROUP BY planeta_id') : [],
    ];
}

// Gwiazdy skatalogowane przed migracją 122 albo 123 nie mają jeszcze planet w bazie (najwyżej 50 na jedno otwarcie listy).
function powierzchnia_uzupelnij_uklady(): void
{
    if (!katalog_dostepny() || !uklady_dostepne()) return;
    $jest = array_fill_keys(array_map('intval', polaczenie_bazy()->query('SELECT id FROM mapa_planety WHERE id >= ' . UKLAD_ID_OD . planety_sql_odkryte())->fetchAll(PDO::FETCH_COLUMN)), true);
    $q = polaczenie_bazy()->prepare('SELECT tx, ty, nr, planety, odkryl_obiekt_id, odkryto_utc FROM gwiazdy_katalog WHERE wersja=? AND planety > 0');
    $q->execute([GT_WERSJA]);
    $ile = 0;
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $k) {
        $ostatnia = uklad_planeta_id((int) $k['tx'], (int) $k['ty'], (int) $k['nr'], (int) $k['planety'] - 1);
        if (isset($jest[$ostatnia])) continue;
        $g = gt_gwiazda((int) $k['tx'], (int) $k['ty'], (int) $k['nr']);
        planety_okresl($g, $k['odkryl_obiekt_id'] === null ? null : (int) $k['odkryl_obiekt_id'], $k['odkryto_utc']);
        uklad_utworz_cicho($g);
        if (++$ile >= 50) break;
    }
}

function obsluz_planety_mg(string $akcja, bool $post): void
{
    if ($akcja === 'planeta_powierzchnia') {               // karta planety na mapie: czy da się wejść na jej orbitę
        $u = wymagaj_logowania();
        if (!powierzchnia_dostepna()) odpowiedz(['ziarno' => null]);
        $q = polaczenie_bazy()->prepare('SELECT s.planeta_id, s.ziarno FROM planety_powierzchnia s JOIN mapa_planety p ON p.id=s.planeta_id
            WHERE p.nazwa=? AND p.id < ? LIMIT 1');
        $q->execute([trim((string) ($_GET['nazwa'] ?? '')), UKLAD_ID_OD]);
        $r = $q->fetch(PDO::FETCH_ASSOC);
        odpowiedz(['ziarno' => $r && planeta_widoczna_dla((int) $r['planeta_id'], $u) ? (int) $r['ziarno'] : null]);
    }
    $zmiany = ['mg_planeta_zapisz', 'mg_planeta_przywroc', 'mg_planeta_generuj', 'mg_planeta_cofnij'];
    if ($akcja !== 'mg_planety' && $akcja !== 'mg_planeta' && !in_array($akcja, $zmiany, true)) return;
    $u = wymagaj_mg();
    if ($post !== in_array($akcja, $zmiany, true)) blad('Zła metoda.', 405);
    if (!powierzchnia_dostepna() || !odkrycia_dostepne()) blad('Zaimportuj SQL/hololink/032_planety_powierzchnia.sql.', 503);
    $db = polaczenie_bazy();

    if ($akcja === 'mg_planety') {
        powierzchnia_uzupelnij_uklady();
        [$warunek, $par] = planety_sql_warunek('p', $u);
        $q = $db->prepare("SELECT p.id, p.nazwa, p.kategoria, g.typ_planety, s.ziarno, s.zmienil_login, s.zmieniono_utc FROM mapa_planety p
            LEFT JOIN planety_gry g ON g.planeta_id=p.id LEFT JOIN planety_powierzchnia s ON s.planeta_id=p.id
            WHERE $warunek AND COALESCE(p.typ_ciala,'') <> 'czarna_dziura' ORDER BY p.nazwa");
        $q->execute($par);
        $zakazy = desant_dostepny() ? array_fill_keys(array_map('intval', $db->query('SELECT planeta_id FROM planety_desant_zakaz')->fetchAll(PDO::FETCH_COLUMN)), true) : null;
        $l = powierzchnia_liczniki();
        odpowiedz(['historia' => powierzchnia_historia_dostepna(), 'planety' => array_map(fn($p) => ['id' => (int) $p['id'], 'nazwa' => $p['nazwa'], 'kategoria' => $p['kategoria'], 'typ' => $p['typ_planety'],
            'odkryta' => uklad_z_szumu((int) $p['id']), 'ziarno' => $p['ziarno'] === null ? null : (int) $p['ziarno'],
            'zakaz' => $zakazy === null ? null : isset($zakazy[(int) $p['id']]), 'zmienil' => $p['zmienil_login'], 'zmieniono_utc' => $p['zmieniono_utc'],
            'lokacje' => $l['lokacje'][(int) $p['id']] ?? 0, 'desanty' => $l['desanty'][(int) $p['id']] ?? 0, 'zmian' => $l['historia'][(int) $p['id']] ?? 0], $q->fetchAll(PDO::FETCH_ASSOC))]);
    }

    $we = $post ? wejscie() : $_GET;
    $id = (int) ($we['id'] ?? 0);
    [$planeta, $odkryta] = powierzchnia_dla_mg($id, $u);
    if ($akcja === 'mg_planeta_zapisz') {
        $p = powierzchnia_sprawdz($we['parametry'] ?? null);
        $ziarno = (int) $planeta['ziarno'];
        if (!$odkryta && isset($we['ziarno'])) {           // ziarno odkrytej planety wynika z jej gwiazdy, więc się nie zmienia
            $ziarno = filter_var($we['ziarno'], FILTER_VALIDATE_INT);
            if ($ziarno === false || $ziarno < 0 || $ziarno > 4294967295) blad('Ziarno musi być liczbą od 0 do 4294967295.');
        }
        if ($odkryta ? powierzchnia_ziarno_zajete_mapa($ziarno, $id) : powierzchnia_ziarno_zajete($ziarno, $id)) blad('To ziarno ma już inna planeta. Podaj inne.', 409);
        powierzchnia_zapamietaj($id, $u);
        powierzchnia_wpisz($id, $ziarno, $p, (string) $u['login']);
    }
    if ($akcja === 'mg_planeta_przywroc') {
        powierzchnia_zapamietaj($id, $u);
        $db->prepare('DELETE FROM planety_powierzchnia WHERE planeta_id=?')->execute([$id]);
    }
    if ($akcja === 'mg_planeta_generuj') {                  // nowe ziarno, ustawienia bez zmian (z wpisu MG albo z typu planety)
        if ($odkryta) blad('Ziarno odkrytej planety wynika z jej gwiazdy. Zmień jej wygląd w edytorze.', 409);
        if (!powierzchnia_historia_dostepna()) blad('Zaimportuj SQL/hololink/037_planety_rodzaje.sql: bez historii nie da się cofnąć zmiany.', 503);
        $proba = 0;
        do { $ziarno = random_int(1, 4294967295); } while (powierzchnia_ziarno_zajete($ziarno, $id) && ++$proba < 20);
        powierzchnia_zapamietaj($id, $u);
        powierzchnia_wpisz($id, $ziarno, $planeta['parametry'] ?? [], (string) $u['login']);
    }
    if ($akcja === 'mg_planeta_cofnij') {
        if (!powierzchnia_historia_dostepna()) blad('Zaimportuj SQL/hololink/037_planety_rodzaje.sql.', 503);
        $q = $db->prepare('SELECT * FROM planety_powierzchnia_historia WHERE planeta_id=? ORDER BY id DESC LIMIT 1');
        $q->execute([$id]);
        $h = $q->fetch(PDO::FETCH_ASSOC);
        if (!$h) blad('Ta planeta nie ma zapisanych zmian do cofnięcia.', 409);
        if ($h['ziarno'] === null) $db->prepare('DELETE FROM planety_powierzchnia WHERE planeta_id=?')->execute([$id]);
        else {
            if (powierzchnia_ziarno_zajete_mapa((int) $h['ziarno'], $id)) blad('Dawne ziarno ma teraz inna planeta. Nie da się go przywrócić.', 409);
            $db->prepare('INSERT INTO planety_powierzchnia (planeta_id, ziarno, parametry, zmienil_login, zmieniono_utc) VALUES (?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE ziarno=VALUES(ziarno), parametry=VALUES(parametry), zmienil_login=VALUES(zmienil_login), zmieniono_utc=VALUES(zmieniono_utc)')
                ->execute([$id, (int) $h['ziarno'], (string) $h['parametry'], (string) $h['zmienil_login'], (string) $h['zmieniono_utc']]);
        }
        $db->prepare('DELETE FROM planety_powierzchnia_historia WHERE id=?')->execute([(int) $h['id']]);
    }
    if ($post) [$planeta, $odkryta] = powierzchnia_dla_mg($id, $u);
    odpowiedz(['id' => $id, 'planeta' => $planeta, 'odkryta' => $odkryta, 'zapisane' => powierzchnia_parametry($id) !== null]);
}
