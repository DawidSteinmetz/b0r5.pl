<?php
// „Stan faktyczny” postaci: gdzie jest i co widzi w tle datapada (scena ustawiana przez MG).
//   scena:     kosmos | wejscie | nadswietlna | wyjscie | orbita
//   planeta:   typ planety (pustynna, lodowa, oceaniczna, lesna, wulkaniczna, gazowa, miasto, bagienna, skalista)
//   odleglosc: blisko | srednio | daleko
//   miejsce:   nazwa miejsca (np. planety z katalogu) — wpływa też na wygląd powierzchni
//   opis:      krótki tekst na pulpicie, np. „Kurs: Kashyyyk”
// Datapady pytają o scenę co kilka sekund, więc zmiana MG pojawia się na tabletach w trakcie sesji.

declare(strict_types=1);

const SCENY = ['kosmos', 'wejscie', 'nadswietlna', 'wyjscie', 'orbita', 'powierzchnia', 'start'];
const WNETRZA = ['', 'biuro', 'hotel', 'kantyna', 'sklep', 'garaz', 'hangar', 'port', 'inne'];
const TYPY_PLANET = ['pustynna', 'lodowa', 'oceaniczna', 'lesna', 'wulkaniczna', 'gazowa', 'miasto', 'bagienna', 'skalista'];
const ODLEGLOSCI = ['blisko', 'srednio', 'daleko'];

function scena_domyslna(): array
{
    return ['scena' => 'kosmos', 'planeta' => 'oceaniczna', 'odleglosc' => 'srednio', 'miejsce' => '', 'opis' => '', 'wnetrze' => '', 'zmieniono' => 0];
}

// Co widzi postać: krajobraz planety, na której stoi (z okna, z hangaru), albo scenę MG / lotu.
// Wygrywa nowsza zmiana: dotarcie na miejsce (pozycja) albo ustawienie sceny (MG, start, skok).
// SCENA NA POKŁADZIE OKRĘTU (SQL) — liczona automatycznie ze stanu okrętu, bez kliknięć MG:
//   manewr przed skokiem → widok z mostka obraca się (kurs z manewrem),
//   wejście w nadprzestrzeń (wejscie_utc) → animacja skoku, potem tunel,
//   wyjście (przylot_utc) → animacja wyjścia, podejście: planeta mała (do 5 min), średnia (do 15 min),
//   potem orbita z dużą planetą; rozbity okręt → powierzchnia planety.
// ISD ma okno mostka (`okno` = 'isd'). `widok` (kurs, orbita, cykl planety) pozwala tabletowi
// liczyć na bieżąco, gdzie w oknie jest planeta i słońce.
const PODEJSCIE_DALEKO_MIN = 5;
const PODEJSCIE_SREDNIO_MIN = 15;
const PODEJSCIE_KONIEC_MIN = 25;

// Planeta, w której układzie leżą współrzędne (do 2 jednostek mapy), widoczna dla konta.
function scena_planeta_przy(float $x, float $y): ?array
{
    if (!tabela_sql_dostepna('mapa_planety')) return null;
    $gry = tabela_sql_dostepna('planety_gry');
    $q = polaczenie_bazy()->prepare('SELECT p.id, p.nazwa' . ($gry ? ', g.typ_planety' : '') . ' FROM mapa_planety p'
        . ($gry ? ' LEFT JOIN planety_gry g ON g.planeta_id=p.id' : '')
        . ' WHERE ABS(p.x-?) < ? AND ABS(p.y-?) < ?' . planety_sql_odkryte('p') . ' ORDER BY POW(p.x-?,2)+POW(p.y-?,2), ' . planety_sql_poboczna('p') . ', p.id LIMIT 1');
    // Planeta za oknem tylko w strefie grawitacyjnej jej układu.
    $s = defined('STREFA_UKLADU_PC') ? STREFA_UKLADU_PC : 0.05;
    $q->execute([$x, $s, $y, $s, $x, $y]);
    $p = $q->fetch(PDO::FETCH_ASSOC);
    if (!$p || !mapa_planeta_widoczna((int) $p['id'])) return null;
    return ['nazwa' => (string) $p['nazwa'], 'typ' => (string) (($p['typ_planety'] ?? '') ?: 'skalista')];
}

// Gwiazdy sąsiednich układów widoczne przez okno: kierunek (układ mapy), odległość w pc,
// stała wysokość w oknie i odcień z nazwy (mapa jest płaska). Tablet dobiera jasność do odległości:
// do 50 pc jasna z poświatą, 50–300 pc jasny punkt, 300–1000 pc słaby punkt, dalej — tło.
const GWIAZDY_ZASIEG_PC = 1000;
const GWIAZDY_MAKS = 40;

function scena_gwiazdy(float $x, float $y): array
{
    if (!tabela_sql_dostepna('mapa_planety')) return [];
    $z = GWIAZDY_ZASIEG_PC;
    // Jedna gwiazda na układ: księżyce i kolejne planety leżą we współrzędnych głównej planety (planety_sql_poboczna).
    $q = polaczenie_bazy()->prepare('SELECT id, nazwa, x, y FROM mapa_planety p
        WHERE id < ' . UKLAD_ID_OD . ' AND x BETWEEN ? AND ? AND y BETWEEN ? AND ?
          AND NOT ' . planety_sql_poboczna('p') . '
        ORDER BY POW(x-?,2)+POW(y-?,2) LIMIT ' . (GWIAZDY_MAKS + 20));
    $q->execute([$x - $z, $x + $z, $y - $z, $y + $z, $x, $y]);
    $wynik = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $p) {
        $dx = (float) $p['x'] - $x; $dy = (float) $p['y'] - $y;
        $d = hypot($dx, $dy);
        if ($d < 2 || $d > $z) continue; // własny układ (słońce rysuje się osobno) i poza zasięgiem
        $h = crc32(mb_strtolower((string) $p['nazwa']));
        // Typ gwiazdy: kolor i jasność; „de” = odległość pozorna (jasny olbrzym wygląda na bliższy).
        $typ = astro_typ_gwiazdy((string) $p['nazwa']);
        $g = astro_gwiazda($typ);
        $gw = ['k' => round(fmod(rad2deg(atan2($dy, $dx)) + 360, 360), 2), 'd' => round($d, 1),
            'de' => round($d / sqrt($g['L']), 1), 'rgb' => $g['rgb'],
            'w' => round(($h % 2000) / 1000 - 1, 3), 'o' => ($h >> 11) % 3,
            'typ' => $typ . (astro_hash((string) $p['nazwa'], 77) % 10)];
        // Układ znany graczowi: nazwa. Nieznany (zastrzeżony): sama gwiazda i znacznik do skanu —
        // dla gracza to jedna z milionów gwiazd.
        if (mapa_planeta_widoczna((int) $p['id'])) $gw['n'] = (string) $p['nazwa'];
        else $gw['t'] = scena_znacznik_gwiazdy((int) $p['id']);
        $wynik[] = $gw;
        if (count($wynik) >= GWIAZDY_MAKS) break;
    }
    return $wynik;
}

// Skatalogowane gwiazdy szumu w zasięgu czujników (KATALOG_ZASIEG_PC): kierunek, odległość, klasa i barwa jak w
// api/astro.php. Przeglądarka rysuje je duże i jasne, bliższe większe. $wUkladzie: okręt jest w układzie (przy planecie
// albo w jego punkcie), więc własną gwiazdę rysuje słońce i tu się ją pomija. Katalog tylko w grze właściwej.
// Zawsze dodaje `pc` (pozycja okrętu na mapie): z niej tablet liczy niebo z gwiazd szumu (js/rdzen/gwiazdy_tla.js).
function scena_bliskie_gwiazdy(float $x, float $y, float $kurs, bool $wUkladzie = false): array
{
    $pc = ['pc' => [round($x, 3), round($y, 3)]];
    if (instancja_kod() !== null || !function_exists('katalog_w_zasiegu')) return $pc;
    $lista = [];
    foreach (katalog_w_zasiegu($x, $y) as $g) {
        if ($wUkladzie && $g['odl'] < UKLAD_TOLERANCJA_PC) continue;
        $kat = $g['odl'] > 1e-6 ? rad2deg(atan2((float) $g['y'] - $y, (float) $g['x'] - $x)) : $kurs;   // dokładnie w gwieździe: przed dziobem
        $klasa = (string) $g['klasa'];
        $w = ['k' => round(floty_kat($kat), 2), 'd' => round($g['odl'], 3), 'nazwa' => (string) $g['oznaczenie'], 'klasa' => $klasa,
            'typ' => in_array($klasa, ['RG', 'WD'], true) ? $klasa : strtok((string) $g['typ'], ' '), 'rgb' => astro_gwiazda($klasa)['rgb']];
        // Towarzysz w układzie podwójnym: klasa z typu widmowego („K2 III” = czerwony olbrzym, „DA5” = biały karzeł).
        $t = (string) ($g['towarzysz'] ?? '');
        if ($t !== '') $w['towarzysz'] = astro_gwiazda(str_ends_with($t, ' III') ? 'RG' : (str_starts_with($t, 'DA') ? 'WD' : $t[0]))['rgb'];
        $lista[] = $w;
    }
    return $pc + ($lista ? ['bliskie' => $lista] : []);
}

// Gwiazdy nad planetą (widok z powierzchni): te same listy co w oknie okrętu — układy, gwiazdy w zasięgu czujników
// i `pc` (miejsce na mapie), z którego tablet liczy resztę nieba. Kierunki liczy js/rdzen/niebo_ziemi.js. $id: mapa_planety.id.
function scena_niebo_planety(int $id): ?array
{
    if (!$id || !tabela_sql_dostepna('mapa_planety')) return null;
    $q = polaczenie_bazy()->prepare('SELECT x, y FROM mapa_planety WHERE id = ?');
    $q->execute([$id]);
    if (!($p = $q->fetch(PDO::FETCH_ASSOC))) return null;
    return ['gwiazdy' => scena_gwiazdy((float) $p['x'], (float) $p['y'])] + scena_bliskie_gwiazdy((float) $p['x'], (float) $p['y'], 0.0, true);
}

// Znacznik nieznanej gwiazdy (do skanu): id układu podpisane kluczem sesji — gracz nie zgadnie innych.
function scena_znacznik_gwiazdy(int $id): string
{
    if (empty($_SESSION['gwiazdy_sol'])) $_SESSION['gwiazdy_sol'] = bin2hex(random_bytes(16));
    return $id . '.' . substr(hash_hmac('sha256', (string) $id, (string) $_SESSION['gwiazdy_sol']), 0, 12);
}

// Skan gwiazdy z okna: ile planet ma układ (bez nazw i bez śladów cywilizacji).
function scena_skan_gwiazdy(string $znacznik): array
{
    [$id] = explode('.', $znacznik . '.');
    $id = (int) $id;
    if ($id <= 0 || !hash_equals(scena_znacznik_gwiazdy($id), $znacznik)) blad('Skaner nie namierza tej gwiazdy.');
    $q = polaczenie_bazy()->prepare('SELECT nazwa, x, y FROM mapa_planety WHERE id=?');
    $q->execute([$id]);
    $p = $q->fetch(PDO::FETCH_ASSOC);
    if (!$p) blad('Skaner nie namierza tej gwiazdy.');
    $s = defined('STREFA_UKLADU_PC') ? STREFA_UKLADU_PC : 0.05;
    $q = polaczenie_bazy()->prepare('SELECT COUNT(*) FROM mapa_planety WHERE ABS(x-?) < ? AND ABS(y-?) < ?' . planety_sql_odkryte());
    $q->execute([(float) $p['x'], $s, (float) $p['y'], $s]);
    // Ciała z mapy (planeta i księżyce) plus planety, których mapa nie notuje (stałe dla układu).
    $planety = (int) $q->fetchColumn() + astro_hash((string) $p['nazwa'], 78) % 6;
    return ['planety' => $planety];
}

// Okręt to ISD (okno mostka), jeśli klasa albo nazwa na to wskazuje.
function scena_jest_isd(string $tekst): bool
{
    return (bool) preg_match('/imperial|\bisd\b|niszczyciel/i', $tekst);
}

// Rodzaj okna z kokpitu/mostka według klasy: 'isd', 'komrk', 'lambda' albo '' (pełny ekran).
function scena_okno(string $tekst): string
{
    // Prom Lambda przed ISD: nazwa promu bywa np. „Lambda z ISD Walako”.
    if (preg_match('/lambda/iu', $tekst)) return 'lambda';
    if (scena_jest_isd($tekst)) return 'isd';
    if (preg_match("/kom'?rk/iu", $tekst)) return 'komrk';
    return '';
}

// Widok z punktu układu (km od słońca): planeta i gwiazda w kierunkach i rozmiarach z prawdziwych odległości.
function scena_z_punktu_ukladu(array $o, array $gwiazdy, string $planeta, float $kx, float $ky, int $teraz, bool $wyjscie): array
{
    $cykl = astro_cykl($planeta);
    [$px, $py] = astro_pozycja_km($cykl, $teraz);
    $d = max(1.0, hypot($kx - $px, $ky - $py));
    $widok = array_replace(mapa_kurs_pola($o), ['gwiazdy' => $gwiazdy, 'cykl' => $cykl,
        'orbita' => round(floty_kat(rad2deg(atan2($ky - $py, $kx - $px))), 2),
        'wysokosc_km' => max(NISKA_ORBITA_KM, $d - (float) $cykl['srednica_km'] / 2),
        'slonce' => ['kat' => round(floty_kat(rad2deg(atan2(-$ky, -$kx))), 2), 'km' => round(max(1.0, hypot($kx, $ky)))] ]);
    $widok += scena_bliskie_gwiazdy((float) ($o['x'] ?? 0), (float) ($o['y'] ?? 0), (float) ($widok['kurs'] ?? 0), true);
    $kraw = (float) ($cykl['krawedz_au'] ?? 50) * ASTRO_KM_NA_AU;
    $typ = 'skalista'; // typ planety: z katalogu gry, gdy dostępny
    if (tabela_sql_dostepna('planety_gry')) {
        $q = polaczenie_bazy()->prepare('SELECT g.typ_planety FROM planety_gry g JOIN mapa_planety p ON p.id = g.planeta_id WHERE p.nazwa = ?');
        $q->execute([$planeta]);
        $typ = (string) ($q->fetchColumn() ?: $typ);
    }
    return ['scena' => $wyjscie ? 'wyjscie' : 'orbita', 'planeta' => $typ,
        'odleglosc' => hypot($kx, $ky) > $kraw * 0.8 ? 'krawedz' : 'daleko', 'miejsce' => $planeta, 'widok' => $widok];
}

// ---------- grafiki miejsc (panel MG → Grafiki lokacji) ----------
// Przypisanie: klucz lokacji (pomieszczenie okrętu i lokacja SQL: „sql:<id>”, inne: klucz z ruch_lokacje) → plik
// w assets/ (albo „brak”: bez grafiki, także bez reguł). Reguły: fragment nazwy → plik, pierwsza pasująca wygrywa.
function grafiki_dane(): array
{
    $g = wczytaj('grafiki_lokacji', []);
    return ['przypisania' => (array) ($g['przypisania'] ?? []), 'reguly' => array_values((array) ($g['reguly'] ?? []))];
}

function grafika_poprawna(string $plik): bool
{
    return (bool) preg_match('#^assets/wnetrza/(wlasne/)?[a-z0-9_-]+\.(svg|png|jpg|webp)$#', $plik) && is_file(dirname(__DIR__) . '/' . $plik);
}

// Biblioteka: grafiki z listy (nazwy, reguły domyślne) i własne pliki MG.
function grafiki_lista(): array
{
    $baza = dirname(__DIR__) . '/assets/wnetrza';
    $lista = is_file($baza . '/lista.json') ? (json_decode((string) file_get_contents($baza . '/lista.json'), true) ?: []) : [];
    $znane = array_column($lista, 'plik');
    $pliki = array_filter(array_merge(glob($baza . '/*') ?: [], glob($baza . '/wlasne/*') ?: []), fn($f) => preg_match('/\.(svg|png|jpg|webp)$/', $f));
    foreach ($pliki as $f) {
        $p = 'assets/wnetrza/' . (str_contains($f, '/wlasne/') ? 'wlasne/' : '') . basename($f);
        if (!in_array($p, $znane, true)) $lista[] = ['plik' => $p, 'nazwa' => pathinfo($f, PATHINFO_FILENAME), 'reguly' => [], 'wlasna' => true];
    }
    return $lista;
}

// Grafika miejsca, w którym jest postać: pomieszczenie okrętu (w drodze — korytarz) albo lokacja z pozycji.
function grafika_miejsca(string $uid): ?string
{
    $g = grafiki_dane();
    if (!$g['przypisania'] && !$g['reguly']) return null;
    $karta = karta($uid);
    $gdzie = ruch_gdzie($karta, ruch_lokacje());
    $klucz = null; $nazwa = '';
    if ($gdzie && !empty($gdzie['okret_id']) && function_exists('wnetrze_postaci') && ($st = wnetrze_postaci($uid, (int) $gdzie['okret_id']))) {
        if ($st['przejscie']) { $nazwa = 'korytarz'; }
        else {
            $w = wnetrze_wezly($st['plan']);
            $klucz = 'sql:' . $st['pomieszczenie'];
            $nazwa = (string) ($w[$st['pomieszczenie']]['krotka'] ?? '');
        }
    } elseif ($gdzie) {
        $klucz = (string) ($karta['pozycja']['lokacja'] ?? '') ?: null;
        $nazwa = (string) ($gdzie['nazwa'] ?? '');
    }
    if ($klucz && isset($g['przypisania'][$klucz])) {
        $p = $g['przypisania'][$klucz];
        return $p !== 'brak' && grafika_poprawna($p) ? $p : null;
    }
    $n = mb_strtolower($nazwa);
    if ($n === '') return null;
    foreach ($g['reguly'] as $r) if (mb_strpos($n, (string) $r['tekst']) !== false && grafika_poprawna((string) $r['plik'])) return (string) $r['plik'];
    return null;
}

// ---------- widoki z wybranych lokacji ----------
// Planeta → nazwa lokacji → klucz widoku (WIDOKI_MIEJSC w js/rdzen/scena.js, obrazy w assets/widoki).
// Ten sam widok mają miejsca wewnątrz lokacji (kompleksy, budynki i ich wnętrza — po rodzic_id).
// Bez wpisu tutaj klucz widoku podaje kolumna lokalizacje.widok (migracja 190): najbliższa lokacja w górę, która ją ma;
// „-” = bez własnego widoku i bez dziedziczenia (np. huta, na którą patrzy się z okna miejsca nadrzędnego).
const SCENA_WIDOKI_MIEJSC = [
    'Nar Shaddaa' => [
        'Sektor Kontroli i Bezpieczeństwa — Kwartał Obserwacyjny' => 'nar-shaddaa-kwartal-obserwacyjny',
        // Cała wieża (też wnętrza dodane później) ma widok ze szczytu; salony wybierają stronę świata.
        'Wieża Centralna Nar Shaddaa' => 'nar-shaddaa-wieza-zachod',
        'Wieża Centralna — Salon Zachodni' => 'nar-shaddaa-wieza-zachod',
        'Wieża Centralna — Salon Wschodni' => 'nar-shaddaa-wieza-wschod',
    ],
];

function scena_widok_miejsca(string $planeta, array $gdzie): ?string
{
    $widoki = SCENA_WIDOKI_MIEJSC[$planeta] ?? [];
    if (isset($widoki[$gdzie['nazwa'] ?? ''])) return $widoki[$gdzie['nazwa']];
    $id = (int) ($gdzie['sql_id'] ?? 0);
    if (!$id || !tabela_sql_dostepna('lokalizacje')) return null;
    $db = polaczenie_bazy();
    try {
        $q = $db->prepare('SELECT nazwa, rodzic_id, widok FROM lokalizacje WHERE id = ?');
        $q->execute([$id]);
    } catch (Throwable $e) {                      // baza sprzed migracji 190
        if (!$widoki) return null;
        $q = $db->prepare('SELECT nazwa, rodzic_id, NULL AS widok FROM lokalizacje WHERE id = ?');
    }
    for ($i = 0; $id && $i < 12; $i++) {
        $q->execute([$id]);
        if (!($l = $q->fetch(PDO::FETCH_ASSOC))) return null;
        if (isset($widoki[$l['nazwa']])) return $widoki[$l['nazwa']];
        if ((string) $l['widok'] === '-') return null;
        if ((string) $l['widok'] !== '') return (string) $l['widok'];
        $id = (int) $l['rodzic_id'];
    }
    return null;
}

// Miejsca znane postaci konta: z karty (`znane`: klucz „sql:<id>” albo nazwa) i to, w którym stoi, z miejscami nadrzędnymi.
// Zwraca ['id' => [id => true], 'nazwy' => [nazwa małymi literami => true]].
function scena_miejsca_znane(array $u): array
{
    $w = ['id' => [], 'nazwy' => []];
    if (empty($u['id']) || !function_exists('karta')) return $w;
    $karta = karta((string) $u['id']);
    foreach ((array) ($karta['znane'] ?? []) as $z) {
        if (preg_match('/^sql:(\d+)$/', (string) $z, $m)) $w['id'][(int) $m[1]] = true;
        elseif (is_string($z) && $z !== '') $w['nazwy'][mb_strtolower($z)] = true;
    }
    if (preg_match('/^sql:(\d+)$/', (string) ($karta['pozycja']['lokacja'] ?? ''), $m)) {
        $q = polaczenie_bazy()->prepare('SELECT rodzic_id FROM lokalizacje WHERE id = ?');
        for ($id = (int) $m[1], $i = 0; $id && $i < 12; $i++) {
            $w['id'][$id] = true;
            $q->execute([$id]);
            $id = (int) $q->fetchColumn();
        }
    }
    return $w;
}

// Miejsca pokazywane na tarczy planety (lokalizacje.na_mapie, migracja 191). Tylko planety widoczne dla konta; miejsca
// niepubliczne widzi MG. na_mapie = 2: miejsce ukryte, jego znacznik dostaje tylko MG i postać, która je zna albo w nim jest
// (scena_miejsca_znane). `okno` (tylko MG): miejsce ma własny widok z okna, można go podejrzeć (gm/mostek.html?miejsce=).
function scena_miejsca_mapy(array $u): array
{
    if (!tabela_sql_dostepna('lokalizacje')) return [];
    $mg = ($u['rola'] ?? '') === 'mg';
    try {
        $rows = polaczenie_bazy()->query("SELECT l.id, l.nazwa, l.opis, l.planeta_id, l.x_km, l.y_km, l.publiczna, l.na_mapie, l.rodzic_id, n.nazwa AS rodzic, p.nazwa AS planeta
            FROM lokalizacje l JOIN mapa_planety p ON p.id = l.planeta_id LEFT JOIN lokalizacje n ON n.id = l.rodzic_id
            WHERE l.na_mapie IN (1, 2) AND l.status = 'aktywna' AND l.x_km IS NOT NULL AND l.y_km IS NOT NULL
            ORDER BY (l.widok IS NULL), l.id")->fetchAll(PDO::FETCH_ASSOC);
    } catch (Throwable $e) { return []; }          // baza sprzed migracji 191
    $w = [];
    $znane = null;
    foreach ($rows as $r) {
        if (!$mg) {
            if (!mapa_planeta_widoczna((int) $r['planeta_id'], $u)) continue;
            if ((int) $r['na_mapie'] === 2) {
                // Kto zna miejsce nadrzędne (bazę), widzi też jego części.
                $znane ??= scena_miejsca_znane($u);
                if (!isset($znane['id'][(int) $r['id']]) && !isset($znane['id'][(int) $r['rodzic_id']])
                    && !isset($znane['nazwy'][mb_strtolower((string) $r['nazwa'])]) && !isset($znane['nazwy'][mb_strtolower((string) $r['rodzic'])])) continue;
            } elseif (!(int) $r['publiczna']) continue;
        }
        $x = (float) $r['x_km'];
        $y = (float) $r['y_km'];
        try { [$szer, $dl] = astro_wsp_lokacji(['x' => $x, 'y' => $y], astro_cykl((string) $r['planeta'])); }
        catch (Throwable $e) { continue; }
        $w[] = ['id' => (int) $r['id'], 'nazwa' => $r['nazwa'], 'planeta' => $r['planeta'], 'x' => $x, 'y' => $y, 'szer' => $szer, 'dl' => $dl,
            'opis' => trim((string) preg_replace('/^\[LORE[^\]]*\]\s*/u', '', (string) $r['opis']))]
            + ($mg ? ['okno' => scena_widok_miejsca((string) $r['planeta'], ['nazwa' => $r['nazwa'], 'sql_id' => (int) $r['id']]) !== null] : []);
    }
    return $w;
}

// Miejsca planety albo księżyca z własnym widokiem z okna (lista dla MG w karcie planety): kolumna `widok` i SCENA_WIDOKI_MIEJSC.
function scena_miejsca_z_widokiem(string $planeta): array
{
    if ($planeta === '' || !tabela_sql_dostepna('lokalizacje')) return [];
    $db = polaczenie_bazy();
    $nazwy = array_keys(SCENA_WIDOKI_MIEJSC[$planeta] ?? []);
    $lista = $nazwy ? 'l.nazwa IN (' . implode(',', array_fill(0, count($nazwy), '?')) . ')' : '0';
    foreach (["($lista OR COALESCE(l.widok, '') NOT IN ('', '-'))", $lista] as $warunek) {   // drugi: baza sprzed migracji 190
        try {
            $q = $db->prepare("SELECT l.id, l.nazwa FROM lokalizacje l JOIN mapa_planety p ON p.id = l.planeta_id
                WHERE p.nazwa = ? AND l.status = 'aktywna' AND $warunek ORDER BY l.nazwa");
            $q->execute([$planeta, ...$nazwy]);
            return array_map(static fn($r) => ['id' => (int) $r['id'], 'nazwa' => $r['nazwa']], $q->fetchAll(PDO::FETCH_ASSOC));
        } catch (Throwable $e) {}
    }
    return [];
}

function scena_okretu(int $okretId, int $zmianaPozycjiMs): ?array
{
    if (!function_exists('floty_orbita_dostepna') || !tabela_sql_dostepna('mapa_obiekty')
        || !floty_kurs_dostepny() || !floty_orbita_dostepna()) return null;
    if (tabela_sql_dostepna('mapa_rozkazy_skokow_jednostki')) floty_aktualizuj_ruch();
    $db = polaczenie_bazy();
    // Prom w hangarze okrętu: za oknem to samo co z okrętu, ale przez wrota hangaru (bez okna mostka).
    if (function_exists('floty_hangar_dostepny') && floty_hangar_dostepny()) {
        $q = $db->prepare('SELECT p.nazwa, p.okret_macierzysty_id, o.nazwa AS okret FROM mapa_obiekty p JOIN mapa_obiekty o ON o.id = p.okret_macierzysty_id
            WHERE p.id = ? AND p.w_hangarze = 1');
        $q->execute([$okretId]);
        if (($prom = $q->fetch(PDO::FETCH_ASSOC)) && (int) $prom['okret_macierzysty_id'] !== $okretId) {
            $s = scena_okretu((int) $prom['okret_macierzysty_id'], $zmianaPozycjiMs);
            if ($s) return ['okno' => '', 'wnetrze' => 'hangar', 'opis' => $prom['nazwa'] . ' · hangar ' . $prom['okret']] + $s;
        }
    }
    $gry = tabela_sql_dostepna('planety_gry');
    $nav = floty_nawigacja_dostepna();
    $lad = function_exists('floty_ladowanie_dostepne') && floty_ladowanie_dostepne();
    $q = $db->prepare('SELECT m.id,m.nazwa,m.klasa,m.planeta_id,m.x,m.y,m.przylot_utc,p.nazwa AS planeta'
        . ($lad ? ',m.ladowisko_id,m.start_utc,(SELECT nazwa FROM lokalizacje WHERE id=m.ladowisko_id) AS ladowisko,'
            . '(SELECT x_km FROM lokalizacje WHERE id=m.ladowisko_id) AS lad_x,(SELECT y_km FROM lokalizacje WHERE id=m.ladowisko_id) AS lad_y,'
            . '(SELECT COALESCE(rodzaj, typ) FROM lokalizacje WHERE id=m.ladowisko_id) AS lad_rodzaj,'
            . '(SELECT p2.nazwa FROM lokalizacje l2 JOIN mapa_planety p2 ON p2.id=l2.planeta_id WHERE l2.id=m.ladowisko_id) AS lad_planeta' : '')
        . ($lad && $gry ? ',(SELECT g2.typ_planety FROM lokalizacje l3 JOIN planety_gry g2 ON g2.planeta_id=l3.planeta_id WHERE l3.id=m.ladowisko_id) AS lad_typ' : '')
        . ($nav ? ',m.podejscie,m.podlot_start,m.podlot_cel,m.podlot_od_utc,m.podlot_do_utc' : '') . ($gry ? ',g.typ_planety' : '') . mapa_kurs_sql() . '
        FROM mapa_obiekty m LEFT JOIN mapa_planety p ON p.id=m.planeta_id'
        . ($gry ? ' LEFT JOIN planety_gry g ON g.planeta_id=m.planeta_id' : '') . ' WHERE m.id=?');
    $q->execute([$okretId]);
    $o = $q->fetch(PDO::FETCH_ASSOC);
    if (!$o) return null;
    // Statek na lądowisku stoi na planecie lądowiska, nawet gdy w wierszu okrętu nie ma planety (inaczej okno pokazywało
    // przestrzeń albo punkt układu zamiast lądowiska).
    if (!empty($o['ladowisko_id']) && empty($o['planeta']) && !empty($o['lad_planeta'])) {
        $o['planeta'] = $o['lad_planeta'];
        $o['typ_planety'] = (string) ($o['lad_typ'] ?? '');
    }
    // Okręt bez przypisanej planety, ale stojący w jej układzie (te same współrzędne): to ta planeta.
    if (empty($o['planeta']) && empty($o['planeta_id']) && ($o['uklad_kx'] ?? null) === null) {
        $pl = scena_planeta_przy((float) ($o['x'] ?? 0), (float) ($o['y'] ?? 0));
        if ($pl) { $o['planeta'] = $pl['nazwa']; $o['typ_planety'] = $pl['typ']; }
    }

    $teraz = czas_teraz();
    $baza = ['okno' => scena_okno($o['klasa'] . ' ' . $o['nazwa']), 'wnetrze' => '', 'opis' => (string) $o['nazwa']];
    $typ = (string) (($o['typ_planety'] ?? '') ?: 'skalista');
    $planeta = (string) ($o['planeta'] ?? '');
    $przylot = czas_z_utc($o['przylot_utc'] ?? null);
    $zmieniono = max($przylot * 1000, $zmianaPozycjiMs);

    // Skok w toku: po wejściu w nadprzestrzeń tunel (animacja gra na tabletach włączonych w tej chwili).
    $q = $db->prepare("SELECT COALESCE(r.wejscie_utc, r.wydano_utc) AS wejscie, j.start_x, j.start_y FROM mapa_rozkazy_skokow_jednostki j
        JOIN mapa_rozkazy_skokow r ON r.id=j.rozkaz_id WHERE j.obiekt_id=? AND j.status='w_nadprzestrzeni' AND r.status='w_nadprzestrzeni' LIMIT 1");
    $q->execute([$okretId]);
    $skok = $q->fetch(PDO::FETCH_ASSOC) ?: null;
    $wejscie = czas_z_utc($skok['wejscie'] ?? null);
    $podejscie = $nav ? floty_podejscie_teraz($o, $teraz) : null;
    $odlWariantu = ['bliska' => 'blisko', 'srednia' => 'srednio', 'daleka' => 'daleko', 'krawedz' => 'krawedz'];
    if ($wejscie && $wejscie <= $teraz) {
        // Widok wejścia licz z rzeczywistego punktu skoku w układzie. Samo start_x/start_y
        // wskazuje tylko układ (środek słońca), a bez kąta i odległości planeta byłaby
        // rysowana domyślnie na kursie dziobu — nawet jeśli leży za okrętem.
        $start = scena_planeta_przy((float) $skok['start_x'], (float) $skok['start_y']);
        $gwiazdyStartu = scena_gwiazdy((float) $skok['start_x'], (float) $skok['start_y']);
        $widok = mapa_kurs_pola($o) + ['gwiazdy' => $gwiazdyStartu];
        $widacPlanete = false;
        $odlegloscWejscia = $odlWariantu[$podejscie ?? ''] ?? 'srednio';
        if ($start && ($o['uklad_kx'] ?? null) !== null && ($o['uklad_ky'] ?? null) !== null) {
            $zPunktu = scena_z_punktu_ukladu($o, $gwiazdyStartu, $start['nazwa'], (float) $o['uklad_kx'], (float) $o['uklad_ky'], $teraz, false);
            $widok = $zPunktu['widok'];
            $widacPlanete = true;
            $promien = (float) ($widok['cykl']['srednica_km'] ?? 12000) / 2;
            $d = $promien + (float) ($widok['wysokosc_km'] ?? 0);
            $odlegloscWejscia = $d < $promien * 5 ? 'blisko' : ($d < $promien * 20 ? 'srednio' : 'daleko');
        }
        // Wejście jest krótkim zdarzeniem, nie stanem całego skoku. Jeśli API zwracałoby je
        // przez cały lot, ponowne otwarcie pulpitu odtwarzałoby hiper_wejscie.mp3 w kółko.
        $scenaSkoku = ($teraz - $wejscie) * 1000 < 3600 ? 'wejscie' : 'nadswietlna';
        $widok += scena_bliskie_gwiazdy((float) $skok['start_x'], (float) $skok['start_y'], (float) ($widok['kurs'] ?? 0), (bool) $start);
        return $baza + ['scena' => $scenaSkoku, 'hiper' => true, 'planeta' => $start['typ'] ?? $typ,
            'odleglosc' => $odlegloscWejscia, 'miejsce' => 'Nadprzestrzeń',
            'zmieniono' => max($wejscie * 1000, $zmianaPozycjiMs), 'widok' => $widok + ($widacPlanete ? [] : ['bez_planety' => true])];
    }
    $gwiazdy = scena_gwiazdy((float) ($o['x'] ?? 0), (float) ($o['y'] ?? 0));
    $lotOd = czas_z_utc($o['lot_od_utc'] ?? null); $lotDo = czas_z_utc($o['lot_do_utc'] ?? null);
    if ($lotDo && $teraz >= $lotOd && $teraz < $lotDo && ($o['lot_start_kx'] ?? null) !== null && ($o['lot_cel_kx'] ?? null) !== null
        && function_exists('floty_planety_ukladu')) {
        // Lot podświetlny w obrębie układu: okręt naprawdę się przemieszcza (km od słońca), więc gwiazda i planety
        // rosną albo maleją zgodnie z odległością. Pokazujemy planetę celu albo najbliższą planetę układu.
        $f = floty_lot_ulamek(($teraz - $lotOd) / max(1, $lotDo - $lotOd));
        $kx = (float) $o['lot_start_kx'] + ((float) $o['lot_cel_kx'] - (float) $o['lot_start_kx']) * $f;
        $ky = (float) $o['lot_start_ky'] + ((float) $o['lot_cel_ky'] - (float) $o['lot_start_ky']) * $f;
        if (function_exists('floty_lot_pozycja')) {
            $pozLotu = floty_lot_pozycja((int) $o['id'], $teraz);
            if ($pozLotu && $pozLotu[2] !== null) {
                $kx = (float) $pozLotu[2]; $ky = (float) $pozLotu[3];
                // Mostek śledzi styczną kursu na łuku; planeta przesuwa się w dół widoku,
                // kiedy okręt przechodzi nad jej północną krawędzią.
                if (isset($pozLotu[4])) $o['kurs_deg'] = (float) $pozLotu[4];
            }
        }
        $planety = floty_planety_ukladu((float) $o['lot_start_x'], (float) $o['lot_start_y']);
        $pl = null; $min = INF;
        foreach ($planety as $p) {
            if (!empty($o['lot_cel_planeta_id']) && (int) $p['id'] === (int) $o['lot_cel_planeta_id']) { $pl = $p; break; }
            // Księżyce (migracja 132) nie są ciałem głównym widoku: okno rysuje je przy planecie. Inaczej przy przelocie
            // obok księżyca znikała planeta, a potem pojawiała się znikąd, gdy stała się bliższa.
            $c = astro_cykl((string) $p['nazwa']);
            if (!empty($c['macierz'])) continue;
            [$px, $py] = astro_pozycja_km($c, $teraz);
            if (($d = hypot($kx - $px, $ky - $py)) < $min) { $min = $d; $pl = $p; }
        }
        if ($pl) return $baza + scena_z_punktu_ukladu($o, $gwiazdy, (string) $pl['nazwa'], $kx, $ky, $teraz, false)
            + ['zmieniono' => max($lotOd * 1000, $zmianaPozycjiMs)];
    }
    if ($lotDo && $teraz >= $lotOd && $teraz < $lotDo) {
        // Lot podświetlny: cel przed dziobem rośnie w miarę zbliżania (rozmiar z kąta na tablecie).
        $cel = !empty($o['lot_cel_planeta_id']) ? ruch_planeta((string) $o['lot_cel_planeta_id']) : [];
        $widok = mapa_kurs_pola($o) + ['gwiazdy' => $gwiazdy];
        if (!empty($cel['nazwa'])) {
            $cykl = astro_cykl((string) $cel['nazwa']);
            // Kordon grawitacyjny: w studni startu i celu okręt pełznie (api/kordon.php kordon_postep).
            $zostalo = (float) ($o['lot_km'] ?? 0) * (1 - kordon_postep(floty_lot_ulamek(($teraz - $lotOd) / max(1, $lotDo - $lotOd)), $o['lot_trasa_json'] ?? null));
            $widok['orbita'] = floty_kat((float) ($widok['kurs'] ?? 0) + 180);
            $widok['cykl'] = $cykl;
            $widok['wysokosc_km'] = max(NISKA_ORBITA_KM, $zostalo + (float) $cykl['srednica_km'] * 15 / 2);
            return $baza + ['scena' => 'orbita', 'planeta' => (string) (($cel['typ_planety'] ?? '') ?: 'skalista'), 'odleglosc' => 'daleko',
                'miejsce' => (string) $cel['nazwa'], 'zmieniono' => max($lotOd * 1000, $zmianaPozycjiMs), 'widok' => $widok];
        }
        $widok += scena_bliskie_gwiazdy((float) ($o['x'] ?? 0), (float) ($o['y'] ?? 0), (float) ($widok['kurs'] ?? 0), $planeta !== '');
        return $baza + ['scena' => 'kosmos', 'planeta' => 'skalista', 'odleglosc' => 'srednio', 'miejsce' => 'Przestrzeń',
            'zmieniono' => max($lotOd * 1000, $zmianaPozycjiMs), 'widok' => $widok];
    }
    if ($planeta === '' && ($o['uklad_kx'] ?? null) !== null && ($pl = scena_planeta_przy((float) $o['x'], (float) $o['y']))) {
        // Punkt w układzie (np. między planetą a słońcem, krawędź układu): planeta i słońce widziane
        // z tego miejsca — kierunek i rozmiar z odległości (km od słońca i od planety).
        // Świeże wyjście ze skoku w tym punkcie: animacja wyjścia z nadprzestrzeni.
        $swieze = $przylot && $teraz - $przylot < 8;
        return $baza + scena_z_punktu_ukladu($o, $gwiazdy, (string) $pl['nazwa'], (float) $o['uklad_kx'], (float) $o['uklad_ky'], $teraz, $swieze)
            + ['hiper' => $swieze, 'zmieniono' => $zmieniono];
    }
    if ($planeta === '') {
        // Świeże wyjście ze skoku w pustej przestrzeni (także awaryjne): animacja wyjścia bez planety.
        $swieze = $przylot && $teraz - $przylot < 8;
        return $baza + ['scena' => $swieze ? 'wyjscie' : 'kosmos', 'hiper' => $swieze, 'planeta' => 'skalista', 'odleglosc' => 'srednio', 'miejsce' => 'Przestrzeń', 'zmieniono' => $zmieniono,
            'widok' => mapa_kurs_pola($o) + ['gwiazdy' => $gwiazdy] + ($swieze ? ['bez_planety' => true] : [])
                + scena_bliskie_gwiazdy((float) ($o['x'] ?? 0), (float) ($o['y'] ?? 0), (float) ($o['kurs_deg'] ?? 0))];
    }
    if (!empty($o['ladowisko_id'])) {
        // Na lądowisku: za oknem kokpitu powierzchnia planety (dzień/noc z cyklu planety i miejsca). W hangarze (port,
        // hangar albo „hangar” w nazwie) — wnętrze hangaru z otwartymi wrotami, a za nimi krajobraz (zabudowa) planety.
        $wHangarze = in_array((string) ($o['lad_rodzaj'] ?? ''), ['hangar', 'port'], true)
            || preg_match('/hangar/iu', (string) ($o['ladowisko'] ?? ''));
        return ['wnetrze' => $wHangarze ? 'hangar' : ''] + $baza + ['scena' => 'powierzchnia', 'planeta' => $typ, 'odleglosc' => 'srednio', 'miejsce' => $planeta,
            'opis' => (string) ($o['ladowisko'] ?? 'Lądowisko'), 'zmieniono' => $zmieniono,
            'swiatlo' => astro_swiatlo($planeta, ['x' => (float) ($o['lad_x'] ?? 0), 'y' => (float) ($o['lad_y'] ?? 0)])];
    }
    $start = czas_z_utc($o['start_utc'] ?? null);
    if ($start && $teraz - $start < START_WZNOSZENIE_S) {
        // Start z lądowiska: wznoszenie przez atmosferę (animacja na tablecie, potem orbita).
        return $baza + ['scena' => 'start', 'planeta' => $typ, 'odleglosc' => 'blisko', 'miejsce' => $planeta,
            'opis' => 'Start', 'zmieniono' => max($start * 1000, $zmianaPozycjiMs)];
    }
    if (!empty($o['rozbity'])) {
        return $baza + ['scena' => 'powierzchnia', 'planeta' => $typ, 'odleglosc' => 'srednio', 'miejsce' => $planeta,
            'opis' => 'Wrak: ' . $o['nazwa'], 'zmieniono' => $zmieniono, 'swiatlo' => astro_swiatlo($planeta, ['x' => 0, 'y' => 0])];
    }
    $minuty = $przylot ? ($teraz - $przylot) / 60 : PODEJSCIE_KONIEC_MIN;
    // Wariant orbity (po skoku z automatu albo dolocie): bliska → duża planeta, krawędź układu → punkt.
    $odleglosc = $podejscie !== null
        ? $odlWariantu[$podejscie] ?? 'blisko'
        : ($minuty < PODEJSCIE_DALEKO_MIN ? 'daleko' : ($minuty < PODEJSCIE_SREDNIO_MIN ? 'srednio' : 'blisko'));
    return $baza + [
        'scena' => $minuty < ($podejscie !== null ? 2 : PODEJSCIE_KONIEC_MIN) ? 'wyjscie' : 'orbita',
        'planeta' => $typ,
        'odleglosc' => $odleglosc,
        'miejsce' => $planeta,
        'zmieniono' => $zmieniono,
        'widok' => mapa_kurs_pola($o) + ['cykl' => astro_cykl($planeta), 'gwiazdy' => $gwiazdy]
            + scena_bliskie_gwiazdy((float) ($o['x'] ?? 0), (float) ($o['y'] ?? 0), (float) ($o['kurs_deg'] ?? 0), true)
            // Pierścień orbitalny planety (np. stocznie Kuat) — widać go przez okno.
            + (function_exists('doki_pierscien_planety') && !empty($o['planeta_id']) && ($pr = doki_pierscien_planety((int) $o['planeta_id']))
                ? ['pierscien' => ['nazwa' => $pr['nazwa'], 'wysokosc_km' => $pr['wysokosc_km']]] : []),
    ];
}

// LICZNIKI POKŁADOWE na pulpicie (tylko na pokładzie): odliczanie bieżącego procesu, paliwo,
// obciążenie reaktora, osłony i kadłub (okręty z SQL); statki firm graczy: odliczanie i paliwo.
function liczniki_dostepne(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT oslony, kadlub FROM mapa_naped_jednostki LIMIT 0'); $jest = true; }
        catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

function liczniki_okretu(int $id): ?array
{
    if (!function_exists('floty_kurs_dostepny') || !floty_kurs_dostepny()) return null;
    $db = polaczenie_bazy();
    $nav = floty_nawigacja_dostepna();
    $l = liczniki_dostepne();
    $q = $db->prepare('SELECT o.kurs_cel_deg,o.manewr_od_utc,o.manewr_do_utc' . ($nav ? ',o.podlot_cel,o.podlot_do_utc' : '')
        . (function_exists('floty_ladowanie_dostepne') && floty_ladowanie_dostepne() ? ',o.ladowisko_id,o.start_utc' : '')
        . (function_exists('floty_lot_dostepny') && floty_lot_dostepny() ? ',o.lot_od_utc,o.lot_do_utc,(SELECT nazwa FROM mapa_planety WHERE id=o.lot_cel_planeta_id) AS lot_cel' : '') . ',
            n.paliwo,n.paliwo_maks,n.moc_reaktora,n.moc_hipernapedu,n.sprawnosc_reaktora' . ($l ? ',n.oslony,n.kadlub' : '') . '
        FROM mapa_obiekty o LEFT JOIN mapa_naped_jednostki n ON n.obiekt_id=o.id WHERE o.id=?');
    $q->execute([$id]);
    $o = $q->fetch(PDO::FETCH_ASSOC);
    if (!$o) return null;
    $teraz = czas_teraz();
    $pk = function_exists('floty_punkt_dostepny') && floty_punkt_dostepny();
    $q = $db->prepare('SELECT COALESCE(r.wejscie_utc, r.wydano_utc) AS wejscie, ' . ($pk ? 'r.punkt_od_utc, ' : '') . ($l ? 'COALESCE(r.eta_plan_utc, j.eta_utc)' : 'j.eta_utc') . " AS eta
        FROM mapa_rozkazy_skokow_jednostki j JOIN mapa_rozkazy_skokow r ON r.id=j.rozkaz_id
        WHERE j.obiekt_id=? AND j.status='w_nadprzestrzeni' AND r.status='w_nadprzestrzeni' LIMIT 1");
    $q->execute([$id]);
    $skok = $q->fetch(PDO::FETCH_ASSOC) ?: null;

    $odliczanie = null;
    $reaktor = 15; // postój
    $manewrOd = czas_z_utc($o['manewr_od_utc'] ?? null);
    $manewrDo = czas_z_utc($o['manewr_do_utc'] ?? null);
    $wariantNazwy = ['bliska' => 'bliską orbitę', 'srednia' => 'średnią orbitę', 'daleka' => 'daleką orbitę', 'krawedz' => 'krawędź układu'];
    if ($skok) {
        $wejscie = czas_z_utc($skok['wejscie']);
        if ($teraz >= $wejscie) {
            $odliczanie = ['etykieta' => 'Wyjście z nadprzestrzeni', 'koniec' => czas_z_utc($skok['eta']), 'od' => $wejscie];
            $wzgl = (float) ($o['moc_hipernapedu'] ?? 80) / max(1, (float) ($o['moc_reaktora'] ?? 100) * max(0.1, (int) ($o['sprawnosc_reaktora'] ?? 100) / 100));
            $reaktor = (int) round(70 + 25 * min(1, $wzgl));
        } elseif ($manewrOd && $teraz < $manewrOd) {
            $odliczanie = ['etykieta' => 'Obliczenia skoku', 'koniec' => $manewrOd];
            $reaktor = 25;
        } elseif (($punktOd = czas_z_utc($skok['punkt_od_utc'] ?? null)) && $teraz >= $punktOd && $punktOd < $wejscie) {
            $odliczanie = ['etykieta' => 'Lot do punktu skoku', 'koniec' => $wejscie, 'od' => $punktOd];
            $reaktor = 60;
        } else {
            $odliczanie = ['etykieta' => 'Obrót na kurs skoku', 'koniec' => ($punktOd ?? 0) ?: $wejscie, 'od' => $manewrOd];
            $reaktor = 40;
        }
    } elseif (czas_z_utc($o['lot_do_utc'] ?? null) > $teraz && czas_z_utc($o['lot_od_utc'] ?? null) <= $teraz) {
        $odliczanie = ['etykieta' => 'Lot podświetlny' . (!empty($o['lot_cel']) ? ' → ' . $o['lot_cel'] : ''), 'koniec' => czas_z_utc($o['lot_do_utc']), 'od' => czas_z_utc($o['lot_od_utc'])];
        $reaktor = 65;
    } elseif (!empty($o['ladowisko_id'])) {
        $reaktor = 5; // na lądowisku: zasilanie postojowe
    } elseif (czas_z_utc($o['start_utc'] ?? null) + START_WZNOSZENIE_S > $teraz) {
        $odliczanie = ['etykieta' => 'Wznoszenie', 'koniec' => czas_z_utc($o['start_utc']) + START_WZNOSZENIE_S, 'od' => czas_z_utc($o['start_utc'])];
        $reaktor = 80;
    } elseif ($manewrDo > $teraz) {
        $odliczanie = ['etykieta' => 'Obrót na kurs ' . round((float) $o['kurs_cel_deg']) . '°', 'koniec' => $manewrDo];
        $reaktor = 40;
    } elseif ($nav && czas_z_utc($o['podlot_do_utc'] ?? null) > $teraz) {
        $odliczanie = ['etykieta' => 'Dolot na ' . ($wariantNazwy[$o['podlot_cel']] ?? 'orbitę'), 'koniec' => czas_z_utc($o['podlot_do_utc'])];
        $reaktor = 55;
    }
    // Osłony ustawione na konsoli kokpitu (api/kokpit.php) obciążają reaktor ponad bieżący etap lotu.
    if (function_exists('kokpit_pobor_oslon')) $reaktor = min(100, $reaktor + (int) round(100 * kokpit_pobor_oslon($id)));
    // Uzbrojone baterie (pulpit uzbrojenia kokpitu) też biorą moc reaktora.
    if (function_exists('kokpit_pobor_uzbrojenia')) $reaktor = min(100, $reaktor + (int) round(100 * kokpit_pobor_uzbrojenia($id)));
    // Pulpit reaktora (moc rdzeni, api/kokpit.php) zmienia, jaką część mocy to zapotrzebowanie zajmuje.
    if (function_exists('kokpit_obciazenie_reaktora')) $reaktor = kokpit_obciazenie_reaktora($id, $reaktor);
    $maks = (float) ($o['paliwo_maks'] ?? 0);
    return array_filter([
        'odliczanie' => $odliczanie,
        'paliwo' => $maks > 0 ? (int) round(100 * (float) $o['paliwo'] / $maks) : null,
        'reaktor' => $reaktor,
        'oslony' => $l ? (int) $o['oslony'] : null,
        'kadlub' => $l ? (int) $o['kadlub'] : null,
        // Naprawy w stoczni: osobny kafelek na każdą pracę w toku (prognoza) i łączna prognoza okrętu.
        'naprawa' => function_exists('floty_naprawy_okretu') ? floty_naprawy_okretu($id) : null,
    ], fn($v) => $v !== null);
}

function liczniki_statku(string $klucz): ?array
{
    $s = ruch_statek($klucz);
    if (!$s) return null;
    $teraz = czas_teraz();
    $odliczanie = null;
    if (!empty($s['cel']) && !empty($s['skok'])) {
        $odliczanie = ['etykieta' => 'Wyjście z nadprzestrzeni', 'koniec' => (int) ($s['skok']['eta_plan'] ?? $s['skok']['eta']), 'od' => (int) ($s['skok']['start'] ?? 0)];
    } elseif (!empty($s['przygotowanie']) && (int) $s['przygotowanie']['gotowy'] > $teraz) {
        $odliczanie = ['etykieta' => 'Obsługa naziemna', 'koniec' => (int) $s['przygotowanie']['gotowy'], 'od' => (int) ($s['przygotowanie']['start'] ?? 0)];
    }
    return array_filter(['odliczanie' => $odliczanie, 'paliwo' => (int) ($s['paliwo'] ?? 100)], fn($v) => $v !== null);
}

// ZGODY NA WSKAŹNIKI: liczniki widzi kapitan swojego okrętu (dowódca floty okrętu; na statku firmy
// właściciel albo menedżer). Gość na pokładzie — nawet wyższy stopniem — tylko za zgodą kapitana
// albo MG (tabela wskazniki_zgody). Bez zgody serwer w ogóle nie wysyła liczników.

// Okręt, na którego pokładzie jest postać: klucz okret:<id> albo s:<firma>:<statek>.
function wskazniki_klucz_postaci(string $uid, ?array $lokacje = null): ?string
{
    $karta = karta($uid);
    $klucz = (string) ($karta['pozycja']['lokacja'] ?? '');
    if (str_starts_with($klucz, 's:')) return $klucz;
    $gdzie = ruch_gdzie($karta, $lokacje ?? ruch_lokacje());
    return $gdzie && !empty($gdzie['okret_id']) ? 'okret:' . (int) $gdzie['okret_id'] : null;
}

function wskazniki_kapitan(string $klucz, array $u): bool
{
    if (str_starts_with($klucz, 'okret:')) {
        if (!tabela_sql_dostepna('mapa_obiekty') || !function_exists('floty_czy_dowodca')) return false;
        $q = polaczenie_bazy()->prepare('SELECT flota_id FROM mapa_floty_jednostki WHERE obiekt_id=?');
        $q->execute([(int) substr($klucz, 6)]);
        $fid = (int) $q->fetchColumn();
        return $fid > 0 && floty_czy_dowodca($fid, (string) $u['login']);
    }
    if (str_starts_with($klucz, 's:')) {
        [, $fid] = explode(':', $klucz) + ['', ''];
        foreach (wczytaj('firmy', ['firmy' => []])['firmy'] as $f) {
            if ($f['id'] === $fid) return in_array(firma_rola($f, (string) $u['id']), ['wlasciciel', 'menedzer'], true);
        }
    }
    return false;
}

function wskazniki_zgoda(string $klucz, string $login): bool
{
    if (!tabela_sql_dostepna('wskazniki_zgody')) return false;
    $q = polaczenie_bazy()->prepare('SELECT 1 FROM wskazniki_zgody WHERE klucz=? AND LOWER(konto_login)=LOWER(?)');
    $q->execute([$klucz, $login]);
    return (bool) $q->fetchColumn();
}

function wskazniki_nazwa(string $klucz): string
{
    if (str_starts_with($klucz, 'okret:')) {
        $q = polaczenie_bazy()->prepare('SELECT nazwa FROM mapa_obiekty WHERE id=?');
        $q->execute([(int) substr($klucz, 6)]);
        return (string) ($q->fetchColumn() ?: 'Okręt');
    }
    return (string) (ruch_statek($klucz)['nazwa'] ?? 'Statek');
}

function liczniki_postaci(string $uid): ?array
{
    $klucz = wskazniki_klucz_postaci($uid);
    if ($klucz === null) return null;
    $u = null;
    foreach (uzytkownicy() as $k) if ($k['id'] === $uid) $u = $k;
    if (!$u || (!wskazniki_kapitan($klucz, $u) && !wskazniki_zgoda($klucz, (string) $u['login']))) return null;
    return str_starts_with($klucz, 's:') ? liczniki_statku($klucz) : liczniki_okretu((int) substr($klucz, 6));
}

// Okręty z gośćmi na pokładzie, którymi zarządza konto (MG: wszystkie): [{klucz, nazwa, goscie}].
function wskazniki_poklad(array $u): array
{
    $mg = ($u['rola'] ?? '') === 'mg';
    $lokacje = ruch_lokacje();
    $okrety = [];
    foreach (uzytkownicy() as $k) {
        if (($k['rola'] ?? '') === 'mg') continue;
        $klucz = wskazniki_klucz_postaci((string) $k['id'], $lokacje);
        if ($klucz !== null) $okrety[$klucz][] = $k;
    }
    $wynik = [];
    foreach ($okrety as $klucz => $osoby) {
        if (!$mg && !wskazniki_kapitan($klucz, $u)) continue;
        $goscie = [];
        foreach ($osoby as $k) {
            if (wskazniki_kapitan($klucz, $k)) continue;
            $goscie[] = ['login' => $k['login'], 'postac' => $k['postac'] ?? $k['login'], 'zgoda' => wskazniki_zgoda($klucz, (string) $k['login'])];
        }
        if ($goscie) $wynik[] = ['klucz' => $klucz, 'nazwa' => wskazniki_nazwa($klucz), 'goscie' => $goscie];
    }
    return $wynik;
}

// Okno miejsca na powierzchni (pozycja z ruch_lokacje).
function scena_z_miejsca(array $gdzie, int $zmieniono): array
{
    $pl = ruch_planeta($gdzie['planeta']);
    $ziemia = [
        'scena' => 'powierzchnia', 'planeta' => $pl['typ'] ?? 'skalista', 'odleglosc' => 'srednio',
        'miejsce' => $pl['nazwa'], 'opis' => $gdzie['nazwa'], 'wnetrze' => $gdzie['typ'],
        'zmieniono' => $zmieniono,
    ];
    // Dzień i noc liczone z cyklu planety i współrzędnych lokacji (js/rdzen/astro.js).
    $nazwaPlanety = (string) ($pl['nazwa'] ?? ($gdzie['planeta_nazwa'] ?? ''));
    if ($nazwaPlanety !== '') {
        try { $ziemia['swiatlo'] = astro_swiatlo($nazwaPlanety, $gdzie); } catch (Throwable $e) {}
        try { $ziemia['widok_miejsca'] = scena_widok_miejsca($nazwaPlanety, $gdzie); } catch (Throwable $e) {}
    }
    return $ziemia;
}

function scena_efektywna(string $uid): array
{
    $zapisana = (wczytaj('sceny', [])[$uid] ?? []) + scena_domyslna();
    $karta = karta($uid);
    $gdzie = ruch_gdzie($karta, ruch_lokacje());
    // Na pokładzie okrętu z SQL: scena ze stanu okrętu. Ręczna scena MG wygrywa, jeśli jest nowsza.
    if ($gdzie && !empty($gdzie['okret_id'])) {
        $zmianaPozycji = (int) ($karta['pozycja']['zmieniono'] ?? 0);
        $okret = scena_okretu((int) $gdzie['okret_id'], $zmianaPozycji);
        if (!$okret) {
            // Bez migracji 015/016: pokład nigdy nie pokazuje powierzchni ani hangaru, tylko przestrzeń
            // albo orbitę planety, przy której stoi okręt.
            $pl = ($gdzie['planeta'] ?? '') !== '' ? ruch_planeta((string) $gdzie['planeta']) : null;
            if (!$pl || ($pl['id'] ?? '') === '') {
                $przy = scena_planeta_przy((float) ($gdzie['x'] ?? 0), (float) ($gdzie['y'] ?? 0));
                $pl = $przy ? ['nazwa' => $przy['nazwa'], 'typ' => $przy['typ']] : null;
            }
            $okret = ['scena' => $pl ? 'orbita' : 'kosmos', 'planeta' => $pl['typ'] ?? 'skalista', 'odleglosc' => 'blisko',
                'miejsce' => $pl['nazwa'] ?? 'Przestrzeń', 'opis' => (string) ($gdzie['nazwa'] ?? ''), 'wnetrze' => '',
                'okno' => scena_okno(($gdzie['klasa'] ?? '') . ' ' . ($gdzie['nazwa'] ?? '')), 'zmieniono' => $zmianaPozycji];
        }
        // Pomieszczenie na okręcie z planem wnętrza: okna mostka, boczne iluminatory, wrota hangaru albo brak okien.
        if (function_exists('wnetrze_widok') && ($wid = wnetrze_widok($uid, (int) $gdzie['okret_id']))) {
            $okret['opis'] = $wid['nazwa'];
            // Kajuty i pomieszczenia burtowe są zamknięte (pełne ściany, bez widoku na zewnątrz); okna ma tylko mostek.
            if ($wid['okno'] === 'lewa' || $wid['okno'] === 'prawa') $okret = ['okno' => 'brak'] + $okret;
            // Hangar: wrota z widokiem; w ISD — szyb startowy w brzuchu okrętu (widok w dół, poszycie dookoła).
            elseif ($wid['okno'] === 'hangar') $okret = ['okno' => '', 'wnetrze' => 'hangar',
                'kadlub' => scena_okno(($gdzie['klasa'] ?? '') . ' ' . ($gdzie['nazwa'] ?? '')) === 'isd' ? 'isd' : ''] + $okret;
            elseif ($wid['okno'] === 'brak') $okret = ['okno' => 'brak'] + $okret;
        }
        return $okret['zmieniono'] >= (int) $zapisana['zmieniono'] ? $okret : $zapisana;
    }
    if ($gdzie && !ruch_w_locie($karta['pozycja']['lokacja'] ?? '')) {
        $ziemia = scena_z_miejsca($gdzie, (int) ($karta['pozycja']['zmieniono'] ?? 0));
        if ($ziemia['zmieniono'] >= (int) $zapisana['zmieniono']) return $ziemia;
    }
    return $zapisana;
}

// Dodaje do sceny wygląd planety z ziarna (MECHANIKA.md 29). Wspólne dla wszystkich widoków z planetą w oknie, także
// w locie i w punkcie układu. Błąd trafia do dziennika, a okno rysuje planetę po staremu.
function scena_z_wygladem(array $s): array
{
    // Z powierzchni: gwiazdy nad planetą i wygląd ciał na jej niebie. Błąd zostawia zwykłe tło.
    if (($s['scena'] ?? '') === 'powierzchnia' && !empty($s['swiatlo']['cykl'])) {
        try {
            if ($niebo = scena_niebo_planety((int) ($s['swiatlo']['cykl']['mapa_id'] ?? 0))) $s['niebo'] = $niebo;
            if (instancja_kod() === null && function_exists('ciala_wyglad_do_cyklu')) $s['swiatlo']['cykl'] = ciala_wyglad_do_cyklu($s['swiatlo']['cykl']);
        } catch (Throwable $e) { dziennik_bledow('niebo z powierzchni: ' . $e->getMessage()); }
    }
    // Słońca i księżyce (api/ciala_wyglad.php): klucze i nadpisania MG. Księżyc skalny rysuje się jak księżyc, nie planeta.
    if (!empty($s['widok']['cykl']) && instancja_kod() === null && function_exists('ciala_wyglad_do_cyklu')) {
        try { $s['widok']['cykl'] = ciala_wyglad_do_cyklu($s['widok']['cykl']); }
        catch (Throwable $e) { dziennik_bledow('słońca i księżyce w oknie: ' . $e->getMessage()); }
        if (!empty($s['widok']['cykl']['wyglad_ciala'])) return $s;
    }
    $id = (int) ($s['widok']['cykl']['mapa_id'] ?? 0);
    if (!$id || instancja_kod() !== null || !empty($s['widok']['bez_planety']) || !function_exists('planeta_wyglad_okna')) return $s;
    try {
        if ($wyglad = planeta_wyglad_okna($id)) $s['widok']['wyglad'] = $wyglad;
    } catch (Throwable $e) { dziennik_bledow('planeta w oknie: ' . $e->getMessage()); }
    return $s;
}

// Dźwięk pokładu (js/rdzen/dzwiek_pokladu.js): na ISD — stan pięciu reaktorów z nastaw mostka (okrety_nastawy, bez wpisu
// wartości domyślne BITWA_NASTAWY) i czas dojścia postaci do ich pomieszczeń (min, jak wnetrze_info); na Kom'rku —
// nastawy pulpitu reaktora (kokpit_reaktor) i pomieszczenie postaci. Poza tymi okrętami null.
// Reaktor pomocniczy „pracuje”, gdy jest włączony w obieg: uzbrojenia — synchronizacja z baterią albo z reaktorem
// głównym; generator — synchronizacja z reaktorem głównym albo z konsolą osłon / silników; zapasowy — silniki na
// zasilaniu zapasowym albo synchronizacja z silnikiem środkowym; przedni — moc > 0. Hz z suwaków konsoli Reaktory.
const DZWIEK_POKLADU_POMIESZCZENIA = [
    'glowny' => 'Główna komora reaktora', 'uzbr' => 'Pomieszczenie zasilania baterii uzbrojenia',
    'generator' => 'Rozdzielnia główna', 'zapas' => 'Główna maszynownia', 'przedni' => 'Obsługa przedniego projektora traktora',
];

function dzwiek_pokladu(string $uid): ?array
{
    $gdzie = ruch_gdzie(karta($uid), ruch_lokacje());
    $id = (int) ($gdzie['okret_id'] ?? 0);
    if (!$id) return null;
    $rodzaj = scena_okno(($gdzie['klasa'] ?? '') . ' ' . ($gdzie['nazwa'] ?? ''));
    $st = function_exists('wnetrze_postaci') ? wnetrze_postaci($uid, $id) : null;
    $w = $st ? wnetrze_wezly($st['plan']) : [];
    $tu = $st ? (string) ($w[$st['pomieszczenie']]['krotka'] ?? '') : '';
    if ($rodzaj === 'komrk') {
        return ['rodzaj' => 'komrk', 'okret_id' => $id, 'pomieszczenie' => $st && $st['przejscie'] ? 'korytarz' : $tu,
            'nastawy' => function_exists('kokpit_reaktor_nastawy') ? kokpit_reaktor_nastawy($id) : null];
    }
    if ($rodzaj !== 'isd') return null;
    if (function_exists('okret_alarm_uzgodnij')) okret_alarm_uzgodnij($id);   // reaktory pomocnicze słychać, gdy alarm je włączył
    $n = dzwiek_pokladu_bitwa($id) + (function_exists('okret_nastawy') ? okret_nastawy($id) : []) + (defined('BITWA_NASTAWY') ? BITWA_NASTAWY : []);
    $v = static fn(string $k, float $d = 0.0): float => (float) ($n[$k] ?? $d);
    $tak = static fn(string ...$k): bool => (bool) array_filter($k, static fn($x) => $v($x) >= 0.5);
    $reaktory = [
        'glowny' => ['wl' => true, 'hz' => round(3600 * $v('czest_bazowa', 0.5))],
        'uzbr' => ['wl' => true, 'hz' => round(3600 * $v('uzbr_max'))],   // reaktory pomocnicze: pracuje, gdy ma moc
        'generator' => ['wl' => $tak('sync_gen_glowny', 'sync_glowny_gen', 'sync_gen_os', 'sync_gen_sil'), 'hz' => round(3600 * $v('gen_max', 1))],
        'zapas' => ['wl' => true, 'hz' => round(3600 * $v('moc_zapas'))],
        'przedni' => ['wl' => true, 'hz' => round(1200 * $v('moc_przedni'))],
    ];
    foreach ($reaktory as &$r) if ($r['hz'] < 1) $r['wl'] = false;
    unset($r);
    $odl = [];
    foreach (DZWIEK_POKLADU_POMIESZCZENIA as $kod => $nazwa) {
        $cel = $st ? wnetrze_szukaj($w, $nazwa) : null;
        $odl[$kod] = $cel === null ? null : round(wnetrze_czas_s($w, (int) $st['pomieszczenie'], $cel) / 60, 2);
    }
    // Surowe nastawy reaktorów: klient liczy z nich to samo co wyżej, gdy konsola poda zmianę przed zapisem.
    $klucze = ['czest_bazowa', 'wklad_paliwa', 'uzbr_max', 'gen_max', 'moc_zapas', 'moc_przedni', 'sync_uzbr_tl_l', 'sync_uzbr_tl_p', 'sync_uzbr_glowny',
        'sync_gen_glowny', 'sync_glowny_gen', 'sync_gen_os', 'sync_gen_sil', 'przel_sil_zapas', 'sync_zapas_sil'];
    $nastawy = [];
    foreach ($klucze as $k) $nastawy[$k] = round($v($k), 4);
    return ['rodzaj' => 'isd', 'okret_id' => $id, 'pomieszczenie' => $tu, 'reaktory' => $reaktory, 'nastawy' => $nastawy, 'odl' => $odl];
}

// Okręt w trwającym starciu (bitwa rzeczywista): konsole piszą wtedy do nastaw bitwy (bitwy_nastawy), nie okrętu —
// dźwięk bierze je stamtąd. Poza bitwą pusta tablica.
function dzwiek_pokladu_bitwa(int $id): array
{
    if (!function_exists('bitwa_nastawy_dostepne') || !bitwa_nastawy_dostepne()) return [];
    try {
        $q = polaczenie_bazy()->prepare("SELECT j.id FROM bitwy_jednostki j JOIN mapa_bitwy b ON b.id = j.bitwa_id
            WHERE j.obiekt_id = ? AND b.rodzaj = 'rzeczywista' AND b.status = 'aktywna' ORDER BY b.id DESC LIMIT 1");
        $q->execute([$id]);
        $jid = (int) $q->fetchColumn();
        if (!$jid) return [];
        $q = polaczenie_bazy()->prepare('SELECT kod, wartosc FROM bitwy_nastawy WHERE bitwa_jednostka_id = ?');
        $q->execute([$jid]);
        $out = [];
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) $out[(string) $r['kod']] = (float) $r['wartosc'];
        return $out;
    } catch (Throwable $e) {
        return [];
    }
}

function teraz_ms(): int
{
    // Milisekundy świata (instancja: jej zegar); ułamek sekundy z zegara realnego, żeby kolejne zapisy rosły.
    return czas_teraz() * 1000 + (int) (fmod(microtime(true), 1.0) * 1000);
}

function obsluz_sceny(string $akcja, bool $post): void
{
    switch ($akcja) {

        case 'scena':
            $u = wymagaj_logowania();
            $testowanyOkret = (int) ($_GET['obiekt'] ?? 0);
            if ($testowanyOkret > 0) {
                if (($u['rola'] ?? '') !== 'mg') blad('Widok mostka dowolnej jednostki jest dostępny tylko dla MG.', 403);
                $teraz = teraz_ms();
                $podglad = scena_okretu($testowanyOkret, $teraz);
                if (!$podglad) blad('Nie udało się odczytać widoku tej jednostki. Sprawdź, czy obsługuje scenę mostka i czy wykonano wymagane migracje.');
                odpowiedz(['scena' => scena_z_wygladem($podglad), 'teraz' => $teraz]);
            }
            $podgladMiejsca = (int) ($_GET['miejsce'] ?? 0);
            if ($podgladMiejsca > 0) {
                if (($u['rola'] ?? '') !== 'mg') blad('Brak dostępu.', 403);
                $gdzie = ruch_lokacje()['sql:' . $podgladMiejsca] ?? blad('Nie ma takiego miejsca.', 404);
                odpowiedz(['scena' => scena_z_wygladem(scena_z_miejsca($gdzie, 1)), 'teraz' => teraz_ms()]);
            }
            ruch_dokoncz($u['id']);
            // Przy szybkim tempie (powyżej x60) świat nadrabiany krokami, nie przy każdym odpytaniu (czas.php, swiat_pora).
            if (swiat_pora('skoki')) ruch_skoki_dokoncz();
            // Patrol floty trwa także bez otwartej mapy (api/patrol.php).
            if (function_exists('patrol_tik') && swiat_pora('patrol')) patrol_tik();
            // Transport (OPEN TTD): kurs rozliczony zaraz po rozładunku, także gdy nikt nie ma otwartej mapy.
            try { ttd_rozlicz_z_odczytu(); } catch (Throwable $e) {} // najwyżej raz na kilka sekund (api/index.php)
            $liczniki = null;
            try { $liczniki = liczniki_postaci($u['id']); } catch (Throwable $e) {}
            $scena = scena_z_wygladem(scena_efektywna($u['id']));
            // Grafika miejsca (pomieszczenie okrętu albo lokacja), przypisana przez MG: tło pulpitu zamiast rysunku.
            try { $scena['grafika'] = grafika_miejsca((string) $u['id']); } catch (Throwable $e) {}
            // Reaktory słyszane na pokładzie (ISD, Kom'rk).
            $poklad = null;
            try { $poklad = dzwiek_pokladu((string) $u['id']); } catch (Throwable $e) {}
            odpowiedz(['scena' => $scena, 'teraz' => teraz_ms(), 'liczniki' => $liczniki, 'poklad' => $poklad,
                'powiadomienia' => function_exists('powiadomienia_nowe') ? powiadomienia_nowe($u, 5) : []]);

        case 'mg_grafiki':
            wymagaj_mg();
            odpowiedz(grafiki_dane() + ['lista' => grafiki_lista()]);

        case 'mg_grafiki_zapisz':
            // Przypisania (klucz lokacji → plik) i reguły po nazwie ([{tekst, plik}], w kolejności).
            if (!$post) blad('Zła metoda.', 405);
            wymagaj_mg();
            $w = wejscie();
            $przyp = [];
            foreach ((array) ($w['przypisania'] ?? []) as $k => $plik) {
                $k = mb_substr((string) $k, 0, 80);
                if ($k === '' || !preg_match('/^(sql|l|b|okret|flota):/', $k)) continue;
                if ($plik === 'brak') { $przyp[$k] = 'brak'; continue; }
                if (grafika_poprawna((string) $plik)) $przyp[$k] = (string) $plik;
            }
            $reguly = [];
            foreach ((array) ($w['reguly'] ?? []) as $r) {
                $t = mb_strtolower(trim((string) ($r['tekst'] ?? '')));
                if ($t !== '' && grafika_poprawna((string) ($r['plik'] ?? ''))) $reguly[] = ['tekst' => mb_substr($t, 0, 60), 'plik' => (string) $r['plik']];
            }
            zmien('grafiki_lokacji', function (&$g) use ($przyp, $reguly) { $g = ['przypisania' => $przyp, 'reguly' => array_slice($reguly, 0, 200)]; });
            odpowiedz(['ok' => true]);

        case 'mg_grafika_wgraj':
            // Własny obraz (PNG/JPG/WebP do 3 MB) do assets/wnetrza/wlasne/ — od razu dostępny w bibliotece.
            if (!$post) blad('Zła metoda.', 405);
            wymagaj_mg();
            $w = wejscie();
            $dane = base64_decode((string) preg_replace('/^data:[^,]*,/', '', (string) ($w['dane'] ?? '')), true);
            if ($dane === false || strlen($dane) < 100) blad('Nieprawidłowy plik.');
            if (strlen($dane) > 3 * 1024 * 1024) blad('Plik większy niż 3 MB.');
            $info = @getimagesizefromstring($dane);
            $roz = ['image/png' => 'png', 'image/jpeg' => 'jpg', 'image/webp' => 'webp'][$info['mime'] ?? ''] ?? null;
            if (!$roz) blad('Dozwolone są obrazy PNG, JPG albo WebP.');
            $nazwa = trim((string) preg_replace('/[^a-z0-9_-]+/', '-', mb_strtolower(iconv('UTF-8', 'ASCII//TRANSLIT', (string) ($w['nazwa'] ?? 'grafika')) ?: 'grafika')), '-') ?: 'grafika';
            $katalog = dirname(__DIR__) . '/assets/wnetrza/wlasne';
            if (!is_dir($katalog) && !@mkdir($katalog, 0775, true)) blad('Serwer nie pozwala utworzyć katalogu assets/wnetrza/wlasne.');
            $plik = mb_substr($nazwa, 0, 40) . '-' . substr(bin2hex(random_bytes(3)), 0, 6) . '.' . $roz;
            if (@file_put_contents($katalog . '/' . $plik, $dane) === false) blad('Nie udało się zapisać pliku na serwerze (uprawnienia katalogu).');
            odpowiedz(['ok' => true, 'plik' => 'assets/wnetrza/wlasne/' . $plik]);

        case 'gwiazda_skan':
            if (!$post) blad('Zła metoda.', 405);
            wymagaj_logowania();
            odpowiedz(scena_skan_gwiazdy((string) (wejscie()['t'] ?? '')));

        case 'wskazniki_poklad':
            $u = wymagaj_logowania();
            odpowiedz(['okrety' => wskazniki_poklad($u), 'dostepne' => tabela_sql_dostepna('wskazniki_zgody')]);

        case 'wskazniki_zgoda':
            // Kapitan (albo MG) udziela albo cofa gościowi zgodę na wskaźniki pokładowe.
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            if (!tabela_sql_dostepna('wskazniki_zgody')) blad('Brak tabeli wskazniki_zgody — zaimportuj migrację 020.');
            $w = wejscie();
            $klucz = mb_substr(trim((string) ($w['klucz'] ?? '')), 0, 120);
            $login = mb_substr(trim((string) ($w['login'] ?? '')), 0, 64);
            if ($klucz === '' || $login === '') blad('Brak okrętu albo osoby.');
            if (($u['rola'] ?? '') !== 'mg' && !wskazniki_kapitan($klucz, $u)) blad('Tylko kapitan tego okrętu może udostępniać wskaźniki.', 403);
            if (!empty($w['zgoda'])) {
                polaczenie_bazy()->prepare('INSERT INTO wskazniki_zgody (klucz, konto_login, nadal_login, nadano_utc) VALUES (?, ?, ?, UTC_TIMESTAMP())
                    ON DUPLICATE KEY UPDATE nadal_login = ?, nadano_utc = UTC_TIMESTAMP()')->execute([$klucz, $login, $u['login'], $u['login']]);
            } else {
                polaczenie_bazy()->prepare('DELETE FROM wskazniki_zgody WHERE klucz=? AND LOWER(konto_login)=LOWER(?)')->execute([$klucz, $login]);
            }
            odpowiedz(['ok' => true]);

        case 'mg_widoki':
            // Miejsca wskazanej planety albo księżyca, z których MG może podejrzeć widok z okna.
            wymagaj_mg();
            odpowiedz(['miejsca' => scena_miejsca_z_widokiem(trim((string) ($_GET['planeta'] ?? '')))]);

        case 'mg_sceny':
            wymagaj_mg();
            $sceny = wczytaj('sceny', []);
            $lista = [];
            foreach (uzytkownicy() as $us) {
                if (($us['rola'] ?? '') === 'mg') continue;
                $lista[] = ['uid' => $us['id'], 'postac' => $us['postac'], 'frakcja' => $us['frakcja'], 'scena' => scena_efektywna($us['id'])];
            }
            odpowiedz(['postacie' => $lista]);

        case 'mg_scena_ustaw':
            // Jedna zmiana dla wielu postaci naraz (np. cała drużyna na pokładzie jednego statku).
            if (!$post) blad('Zła metoda.', 405);
            wymagaj_mg();
            $w = wejscie();
            $scena = (string) ($w['scena'] ?? '');
            if (!in_array($scena, SCENY, true)) blad('Nieznana scena.');
            $nowa = [
                'scena' => $scena,
                'planeta' => in_array($w['planeta'] ?? '', TYPY_PLANET, true) ? $w['planeta'] : 'oceaniczna',
                'odleglosc' => in_array($w['odleglosc'] ?? '', ODLEGLOSCI, true) ? $w['odleglosc'] : 'srednio',
                'miejsce' => pole('miejsce', 80),
                'opis' => pole('opis', 120),
                'wnetrze' => in_array($w['wnetrze'] ?? '', WNETRZA, true) ? $w['wnetrze'] : '',
                'zmieniono' => teraz_ms(),
            ];
            $uids = array_values(array_intersect((array) ($w['uids'] ?? []), array_column(uzytkownicy(), 'id')));
            if (!$uids) blad('Wybierz co najmniej jedną postać.');
            zmien('sceny', function (&$s) use ($uids, $nowa) {
                foreach ($uids as $uid) {
                    $s[$uid] = $nowa;
                }
            });
            odpowiedz(['ok' => true, 'ile' => count($uids)]);
    }
}
