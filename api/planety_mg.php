<?php
// Wygląd powierzchni planet ustalany przez MG (narzedzia/planety/MECHANIKA.md 24, migracja 124). Tylko gra właściwa.
//
//   GET  api/?a=mg_planety                                  (MG) wszystkie planety, które widzi MG
//   GET  api/?a=mg_planeta&id=…                             (MG) dane planety do edytora (prototyp #mg<id>)
//   POST api/?a=mg_planeta_zapisz {id, ziarno?, parametry}  (MG) zapis wyglądu
//   POST api/?a=mg_planeta_przywroc {id}                    (MG) usuwa ustawienia MG
//   GET  api/?a=planeta_powierzchnia&nazwa=…                ziarno planety z map z ustaloną powierzchnią albo null
//
// Edytor nie dostaje żetonu wraku. Zapis MG nie zmienia planety_odkrycia (skan, lądowanie, ziarno powierzchni).

declare(strict_types=1);

// Parametry generatora jak w adresie prototypu: [najmniej, najwięcej].
// k lądy, b brzeg, l las, g góry · d średnica (km), t doba (h), m księżyce · c miasto, u zabudowa (%), o morza, r rejony ·
// p wzór (1 = Coruscant) · v woda i ląd: 0 zwykła, 1 sam ląd, 2 sam ocean
const POWIERZCHNIA_PARAMETRY = ['k' => [1, 12], 'b' => [1, 12], 'l' => [1, 12], 'g' => [1, 12], 'd' => [1000, 40000], 't' => [4, 200],
    'm' => [0, 6], 'c' => [0, 1], 'u' => [5, 100], 'o' => [0, 1], 'r' => [1, 12], 'p' => [0, 1], 'v' => [0, 2]];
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

// Sprawdza parametry. Wzór wyklucza resztę, a miasto ma własne ustawienie mórz, więc wyklucza sam ląd i sam ocean.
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
    if (!empty($w['p'])) return ['p' => 1];
    if (!empty($w['c'])) $w['v'] = 0;
    return $w;
}

// Ustawienia MG planety albo null.
function powierzchnia_parametry(int $planetaId): ?array
{
    if (!powierzchnia_dostepna()) return null;
    $q = polaczenie_bazy()->prepare('SELECT parametry FROM planety_powierzchnia WHERE planeta_id=?');
    $q->execute([$planetaId]);
    $p = $q->fetchColumn();
    $p = $p === false ? null : json_decode((string) $p, true);
    return is_array($p) && $p ? array_map('intval', array_intersect_key($p, POWIERZCHNIA_PARAMETRY)) : null;
}

// Nakłada ustawienia MG na wiersz planety_odkrycia. W bazie wpis odkrywcy zostaje bez zmian.
function powierzchnia_naloz(array $r): array
{
    $p = powierzchnia_parametry(uklad_planeta_id((int) $r['tx'], (int) $r['ty'], (int) $r['nr'], (int) $r['planeta_nr']));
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
    if (!empty($p['p']) || !empty($p['c'])) return null;
    if (!empty($p['v'])) return $p['v'] === 1 ? 1.0 : 0.0;
    return ODKRYCIA_LAD[max(1, min(12, (int) $r['st_lady'])) - 1];
}

function powierzchnia_opis_ladow(array $r): string
{
    $p = $r['parametry'] ?? null ?: [];
    if (!empty($p['p']) || !empty($p['c'])) return 'planeta-miasto';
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
function powierzchnia_planeta(int $ziarno, array $u): ?array
{
    if (!powierzchnia_dostepna()) return null;
    $q = polaczenie_bazy()->prepare('SELECT planeta_id FROM planety_powierzchnia WHERE ziarno=? AND planeta_id < ?');
    $q->execute([$ziarno, UKLAD_ID_OD]);
    $id = (int) $q->fetchColumn();
    if (!$id || !planeta_widoczna_dla($id, $u) || !($m = powierzchnia_wiersz_mapy($id))) return null;
    return powierzchnia_z_mapy($m, $ziarno, powierzchnia_parametry($id));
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
// Planeta gwiazdy szumu dopiero po zapisanym skanie z orbity, żeby okno nie zdradziło lądów. Planeta z map, gdy MG
// ustalił jej powierzchnię, a bieżące konto widzi ją na mapie.
function planeta_wyglad_okna(int $planetaId): ?array
{
    if (!odkrycia_dostepne()) return null;
    if (uklad_z_szumu($planetaId)) {
        $r = powierzchnia_odkrycie($planetaId);
        $widok = $r && $r['skan_utc'] !== null ? planeta_widok($r) : null;
    } else {
        $p = powierzchnia_parametry($planetaId);
        if ($p === null || !mapa_planeta_widoczna($planetaId) || !($m = powierzchnia_wiersz_mapy($planetaId))) return null;
        $q = polaczenie_bazy()->prepare('SELECT ziarno FROM planety_powierzchnia WHERE planeta_id=?');
        $q->execute([$planetaId]);
        $widok = powierzchnia_z_mapy($m, (int) $q->fetchColumn(), $p);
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

// Dane do edytora MG: [widok planety, czy z gwiazdy szumu]. Odmawia, gdy MG jej nie widzi (np. zapieczętowana).
function powierzchnia_dla_mg(int $id, array $u): array
{
    if (!planeta_widoczna_dla($id, $u) || !($m = powierzchnia_wiersz_mapy($id))) blad('Nie ma takiej planety.', 404);
    if (uklad_z_szumu($id)) {
        $r = powierzchnia_odkrycie($id);
        if (!$r) blad('Ta planeta nie ma wpisu w katalogu odkryć.', 404);
        return [['nazwa' => (string) $m['nazwa']] + planeta_widok($r), true];
    }
    $q = polaczenie_bazy()->prepare('SELECT ziarno FROM planety_powierzchnia WHERE planeta_id=?');
    $q->execute([$id]);
    $z = $q->fetchColumn();
    return [powierzchnia_z_mapy($m, $z === false ? powierzchnia_ziarno_domyslne($id) : (int) $z, powierzchnia_parametry($id)), false];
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
    if (!in_array($akcja, ['mg_planety', 'mg_planeta', 'mg_planeta_zapisz', 'mg_planeta_przywroc'], true)) return;
    $u = wymagaj_mg();
    if ($post !== in_array($akcja, ['mg_planeta_zapisz', 'mg_planeta_przywroc'], true)) blad('Zła metoda.', 405);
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
        odpowiedz(['planety' => array_map(fn($p) => ['id' => (int) $p['id'], 'nazwa' => $p['nazwa'], 'kategoria' => $p['kategoria'], 'typ' => $p['typ_planety'],
            'odkryta' => uklad_z_szumu((int) $p['id']), 'ziarno' => $p['ziarno'] === null ? null : (int) $p['ziarno'],
            'zakaz' => $zakazy === null ? null : isset($zakazy[(int) $p['id']]), 'zmienil' => $p['zmienil_login'], 'zmieniono_utc' => $p['zmieniono_utc']], $q->fetchAll(PDO::FETCH_ASSOC))]);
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
        $q = $db->prepare('SELECT 1 FROM planety_powierzchnia WHERE ziarno=? AND planeta_id<>?');
        $q->execute([$ziarno, $id]);
        $zajete = (bool) $q->fetchColumn() || (!$odkryta && planety_odkrycie($ziarno));
        if ($zajete) blad('To ziarno ma już inna planeta. Podaj inne.', 409);
        $db->prepare('INSERT INTO planety_powierzchnia (planeta_id, ziarno, parametry, zmienil_login, zmieniono_utc) VALUES (?, ?, ?, ?, UTC_TIMESTAMP())
            ON DUPLICATE KEY UPDATE ziarno=VALUES(ziarno), parametry=VALUES(parametry), zmienil_login=VALUES(zmienil_login), zmieniono_utc=VALUES(zmieniono_utc)')
            ->execute([$id, $ziarno, json_encode($p), (string) $u['login']]);
    }
    if ($akcja === 'mg_planeta_przywroc') {
        $db->prepare('DELETE FROM planety_powierzchnia WHERE planeta_id=?')->execute([$id]);
    }
    if ($post) [$planeta, $odkryta] = powierzchnia_dla_mg($id, $u);
    odpowiedz(['id' => $id, 'planeta' => $planeta, 'odkryta' => $odkryta, 'zapisane' => $planeta['parametry'] !== null]);
}
