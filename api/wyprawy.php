<?php
// Wyprawy na nieznane planety (narzedzia/misje/PROJEKT.md, migracja 152). Tylko gra właściwa.
//
//   GET  api/?a=wyprawy                                             lista wypraw i moja postać (bez ziaren planet)
//   POST api/?a=wyprawa_postac {karta, wyglad}                      postać z kreatora (kreator/kreator.js)
//   POST api/?a=wyprawa_wejscie {id}                                wejście na pokład: świat wyprawy i moja postać
//   POST api/?a=wyprawa_przejmij {id, kompan}                       po śmierci: kompan, którego prowadzę dalej; MG bez postaci także bez śmierci
//   POST api/?a=wyprawa_zapis {postac, zeton, w, x, y, rany, pelny?, zdarzenia: [[nr, typ, dane], …]}
//   POST api/?a=wyprawa_nowa {nazwa}                                (MG) nowa wyprawa
//   POST api/?a=wyprawa_mg {id, stan?, jedzenie?}                   (MG) otwarcie, zamknięcie, racje
//   POST api/?a=wyprawa_premium {login, przylot: 1|0}               (MG) czy konto ma „Leć do mnie”
//   POST api/?a=wyprawa_usun {id}                                 (MG) kasuje wyprawę na zawsze; żywe postacie graczy wracają przed wylot
//   POST api/?a=wyprawa_zapros {id, login, zabierz: 1|0}            (MG) kto leci; bierze kartę konta taką, jaka jest, z całym doświadczeniem
//   POST api/?a=wyprawa_ladowisko {id, ziarno, x, y, nazwa, przes, zaloga}  (MG) planeta, lądowisko i załoga, tylko raz
//   POST api/?a=wyprawa_orbita {id, x?, y?}                       na orbicie: propozycje lądowiska; z x, y: moja propozycja
//   POST api/?a=wyprawa_laduj {id, x, y}                          (MG, dowódca, poparcie połowy) z orbity na wybrane miejsce, tylko raz
//   POST api/?a=wyprawa_werbunek {id, zaloga}                       (MG) punkt kontrolny: kompani na puste miejsca
//
// Ekwipunek trzyma serwer. Przeglądarka nie przysyła jego stanu, tylko numerowane zdarzenia, więc powtórzone żądanie
// niczego nie podwoi. Zdarzenie, którego nie da się wykonać (np. ktoś był szybszy przy szafce), jest pomijane, a odpowiedź
// niesie wtedy pełny stan do wczytania. Kolor i jakość kryształu liczy serwer z ziarna planety. Walkę liczy na razie
// przeglądarka: serwer sprawdza granice, nie rzuty (PROJEKT.md 9). Sprzęt: ten sam spis co w js/rdzen/misje/sprzet.js.

declare(strict_types=1);

const WYPRAWY_MIEJSC = 12;                                                    // załoga razem z kompanami
const WYPRAWY_KOLORY = ['czerwony', 'niebieski', 'zielony', 'zolty', 'fioletowy', 'bialy', 'pomaranczowy', 'indygo', 'czarny'];
// Spis sprzętu. waga: kg, sloty: gniazda na kryształy, mag: początek nazwy pasującego magazynka, dziala: kolory, które coś dają.
const WYPRAWY_RZECZY = [
    'pistolet_blastech' => ['waga' => 1.0, 'sloty' => 2, 'mag' => 'mag_pistolet_blastech', 'dziala' => WYPRAWY_KOLORY],
    'pistolet_sorosuub' => ['waga' => 1.0, 'sloty' => 2, 'mag' => 'mag_pistolet_sorosuub', 'dziala' => WYPRAWY_KOLORY],
    'karabin_blastech' => ['waga' => 3.5, 'sloty' => 3, 'mag' => 'mag_karabin_blastech', 'dziala' => WYPRAWY_KOLORY],
    'wibronoz' => ['waga' => 0.5, 'sloty' => 1, 'dziala' => WYPRAWY_KOLORY],
    'lornetka' => ['waga' => 1.0, 'sloty' => 1, 'mag' => 'mag_pistolet', 'dziala' => ['czerwony', 'niebieski', 'zolty', 'fioletowy', 'bialy', 'indygo']],
    'skaner' => ['waga' => 1.0, 'sloty' => 1, 'mag' => 'mag_pistolet', 'dziala' => ['zolty', 'fioletowy', 'indygo']],
    'modul_danych' => ['waga' => 0.3, 'sloty' => 0],      // przesył odkrytej mapy między graczami (wyprawa_dane)
    'wydobywak' => ['waga' => 2.5, 'sloty' => 1, 'mag' => 'mag_pistolet', 'dziala' => ['czerwony', 'niebieski', 'zielony', 'zolty', 'fioletowy', 'indygo']],
    'ladowarka_sloneczna' => ['waga' => 2.0, 'sloty' => 0, 'mag' => 'mag_'],
    'mag_pistolet_blastech' => ['waga' => 0.2, 'poj' => 20, 'h' => 1],
    'mag_pistolet_sorosuub' => ['waga' => 0.2, 'poj' => 16, 'h' => 1],
    'mag_karabin_blastech' => ['waga' => 0.5, 'poj' => 30, 'h' => 2],
];
// Szafki na początku wyprawy: [typ, sztuk, magazynków na sztukę (pierwszy w środku)].
const WYPRAWY_SZAFKI = [['pistolet_blastech', 6, 3], ['pistolet_sorosuub', 6, 3], ['karabin_blastech', 2, 2], ['wibronoz', 12, 0],
    ['lornetka', 4, 0], ['skaner', 12, 0], ['wydobywak', 2, 0], ['ladowarka_sloneczna', 1, 0], ['modul_danych', 6, 0]];
// Ubiór na jedenaście miejsc, typ rzeczy „zestaw_miejsce”. Te same liczby co w js/rdzen/misje/ubior.js: kilogramy i sztuk w szafkach, udział miejsca w wadze.
const WYPRAWY_UBIOR = ['zwiad' => [5, 4], 'kompozyt' => [16, 2], 'lowca' => [10, 2]];
const WYPRAWY_CIALO = ['glowa' => 0.12, 'gora' => 0.3, 'pas' => 0.05, 'spodnie' => 0.08, 'buty' => 0.07, 'kolana' => 0.05, 'barki' => 0.08, 'ramiona' => 0.06, 'przedramie' => 0.06, 'uda' => 0.08, 'golenie' => 0.05];
const WYPRAWY_SCHOWEK = ['skoraD' => 0, 'skoraR' => 0, 'plyty' => 0, 'krysztaly' => []];      // łupy w szafce statku (SQL 078)
const WYPRAWY_STOJAK = 6;                                                     // miejsc w stojaku do ładowania
const WYPRAWY_SLONCE_H = 4;                                                   // tyle godzin dnia ładuje jeden magazynek
const WYPRAWY_WZMOCNIENIA = ['skoraD' => 2, 'skoraR' => 2, 'plyty' => 1];      // ile sztuk na jedno wzmocnienie pancerza
const WYPRAWY_WAGI = ['krysztal' => 0.3, 'skoraD' => 1.5, 'skoraR' => 1.5, 'plyty' => 1.0, 'medpakiety' => 0.5];
const WYPRAWY_KRATKI = 72;                                                    // szafka: siatka 6 × 12 kratek (SQL 083)
const WYPRAWY_STATEK_M = 30;                                                  // tak blisko statku działają szafki, stoły i medyk
// Części munduru ISB: [waga, zajęte miejsca na ciele]. Postać w białym mundurze dostaje je raz na wyprawę (wyprawa_przydzial). Te same liczby co OSOBNE w js/rdzen/misje/ubior.js.
const WYPRAWY_OSOBNE = ['isb_napiersnik' => [5.0, ['gora', 'barki', 'ramiona', 'przedramie']], 'isb_czapka' => [0.2, ['glowa']]];
const WYPRAWY_PLECAK = ['medpakiety' => 0, 'krysztaly' => [], 'skoraD' => 0, 'skoraR' => 0, 'plyty' => 0, 'pancerz' => [null, null], 'stroj' => []];      // stroj: [miejsce na ciele => numer rzeczy, wlasny => 1]
// Gatunki z js/rdzen/eote.js (Bith: migracja 148): cechy w kolejności WYPRAWY_CECHY, próg ran, PD na start, darmowe rangi, talent gatunku.
const WYPRAWY_CECHY = ['krzepa', 'zwinnosc', 'intelekt', 'spryt', 'wola', 'prezencja'];
const WYPRAWY_GATUNKI = [
    'czlowiek' => [[2, 2, 2, 2, 2, 2], 10, 110, 8, ''], 'bith' => [[1, 2, 2, 2, 2, 2], 9, 110, 6, ''],
    'bothanin' => [[1, 2, 2, 3, 2, 2], 10, 100, 7, 'Przekonujący'], 'rodianin' => [[2, 3, 2, 2, 1, 2], 10, 100, 7, 'Tropiciel'],
    'trandoshanin' => [[3, 1, 2, 2, 2, 2], 12, 90, 7, ''], 'twilek' => [[1, 2, 2, 2, 2, 3], 10, 100, 7, ''],
];

function wyprawy_dostepne(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT klucz FROM wyprawy_zloza LIMIT 0'); $jest = true; }
        catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

function wyprawy_sklad_dostepny(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT login FROM wyprawy_zaproszeni LIMIT 0'); $jest = true; }
        catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// Początek na orbicie i propozycje lądowiska (SQL 076). Bez tego wyprawa zaczyna się od razu na ziemi.
function wyprawy_orbita_dostepna(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT p.login, w.orbita FROM wyprawy w LEFT JOIN wyprawy_propozycje p ON p.wyprawa_id=w.id LIMIT 0'); $jest = true; }
        catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// Eskorta szturmowców (premium, SQL 075): cecha wyprawy, którą ustawia MG.
function wyprawy_eskorta_dostepna(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT eskorta FROM wyprawy LIMIT 0'); $jest = true; }
        catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// Premium kont na wyprawach (SQL 077). przylot: „Leć do mnie”, statek siada tam, gdzie stoi gracz. Zaznacza MG.
function wyprawy_premium_dostepne(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT przylot FROM wyprawy_premium LIMIT 0'); $jest = true; }
        catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

function wyprawa_ma_przylot(array $u): bool
{
    if (($u['rola'] ?? '') === 'mg') return true;
    if (!wyprawy_premium_dostepne()) return false;
    $q = polaczenie_bazy()->prepare('SELECT przylot FROM wyprawy_premium WHERE login=?');
    $q->execute([(string) $u['login']]);
    return (bool) $q->fetchColumn();
}

// Transakcja, którą odmowa (blad) wycofuje, zamiast zostawić otwartą.
function wyprawa_transakcja(callable $f)
{
    $db = polaczenie_bazy();
    $bylo = $GLOBALS['blad_wyjatkiem'] ?? false;
    $GLOBALS['blad_wyjatkiem'] = true;
    $db->beginTransaction();
    try { $o = $f($db); $db->commit(); $GLOBALS['blad_wyjatkiem'] = $bylo; return $o; }
    catch (Throwable $e) {
        if ($db->inTransaction()) $db->rollBack();
        $GLOBALS['blad_wyjatkiem'] = $bylo;
        if ($e instanceof BladGry) blad($e->getMessage(), $e->getCode() ?: 400);
        throw $e;
    }
}

// ---------- Karta i wygląd z kreatora ----------

// Z karty przysłanej przez przeglądarkę zostają tylko znane pola i tylko to, na co stać świeżą postać. Null: zła karta.
// $mg: karta z serwera, którą wybrał MG (np. kapitan z setkami PD). Wtedy bez rachunku PD i z rangami do 5.
function wyprawa_karta($k, bool $mg = false): ?array
{
    if (!is_array($k)) return null;
    $g = WYPRAWY_GATUNKI[$k['gatunek'] ?? ''] ?? null;
    $imie = trim(preg_replace('/\s+/u', ' ', (string) ($k['imie'] ?? '')) ?? '');
    if ($mg) $imie = mb_substr(trim(preg_replace("/[^\p{L}\p{M}\p{N}' .-]+/u", '', $imie) ?? ''), 0, 40);      // karta od MG: bez cudzysłowów, ale z cyframi
    $klucz = fn($v): string => is_string($v) && preg_match('/^[a-z_]{2,30}$/', $v) ? $v : '';
    if (!$g || !($mg ? $imie !== '' : preg_match("/^\p{L}[\p{L}\p{M}' .-]{1,39}$/u", $imie)) || $klucz($k['kariera'] ?? '') === '') return null;
    [$baza, , $pd, $wolne, $dar] = $g;
    $cechy = $um = $talenty = [];
    foreach (WYPRAWY_CECHY as $i => $c) {
        $v = (int) ($k['cechy'][$c] ?? 0);
        if ($v < ($mg ? 1 : $baza[$i]) || $v > ($mg ? 7 : 5)) return null;
        for ($n = $baza[$i] + 1; $n <= $v; $n++) $pd -= 10 * $n;
        $cechy[$c] = $v;
    }
    foreach (is_array($k['umiejetnosci'] ?? null) ? $k['umiejetnosci'] : [] as $n => $u) {
        $r = (int) ($u['ranga'] ?? 0);
        if ($klucz($n) === '' || $r < 1 || $r > ($mg ? 5 : 3)) continue;
        $um[$n] = ['ranga' => $r]; $wolne -= $r;
        foreach (['wK', 'wS', 'wD', 'wG'] as $f) if (!empty($u[$f])) $um[$n][$f] = true;
    }
    foreach (array_slice(is_array($k['talenty'] ?? null) ? $k['talenty'] : [], 0, $mg ? 80 : 20) as $t) {
        $n = (string) ($t['nazwa'] ?? '');
        if (isset($talenty[$n]) || !preg_match('/^[\p{L} -]{3,40}$/u', $n)) { if ($mg) continue; return null; }
        $talenty[$n] = ['nazwa' => $n, 'poziom' => 1, 'ranga' => $mg ? max(1, min(5, (int) ($t['ranga'] ?? 1))) : 1] + ($n === $dar ? ['gatunku' => true] : []);
        if ($n !== $dar) $pd -= 5;
    }
    if ((!$mg && ($pd < 0 || $wolne < 0)) || !$um) return null;
    $slowo = fn($v): string => mb_substr(trim((string) $v), 0, 40);
    return ['wersja' => 1, 'tryb' => 'gracz', 'imie' => $imie, 'gatunek' => $k['gatunek'], 'kariera' => $k['kariera'], 'specjalizacje' => $mg ? (array_values(array_filter(array_map($klucz, array_slice(is_array($k['specjalizacje'] ?? null) ? $k['specjalizacje'] : [], 0, 10)))) ?: ['']) : [$klucz($k['specjalizacje'][0] ?? '')],
        'cechy' => $cechy, 'umiejetnosci' => $um, 'talenty' => array_values($talenty),
        'zobowiazanie' => ['typ' => $slowo($k['zobowiazanie']['typ'] ?? '')], 'motywacja' => ['typ' => $slowo($k['motywacja']['typ'] ?? ''), 'szczegol' => $slowo($k['motywacja']['szczegol'] ?? '')]];
}

function wyprawa_wyglad($w): array
{
    $o = ['plec' => ($w['plec'] ?? '') === 'k' ? 'k' : 'm', 'skora' => preg_match('/^#[0-9a-f]{6}$/i', (string) ($w['skora'] ?? '')) ? $w['skora'] : ''];
    foreach (['glowa', 'gora', 'dol', 'caly'] as $k) $o[$k] = preg_match('/^[a-z0-9_]{1,60}(:\d)?$/', (string) ($w[$k] ?? '')) ? $w[$k] : '';
    return $o;
}

function wyprawa_prog(array $karta, array $plecak): int
{
    $z = 0;
    foreach ($karta['talenty'] as $t) if ($t['nazwa'] === 'Zahartowany') $z++;
    return WYPRAWY_GATUNKI[$karta['gatunek']][1] + $karta['cechy']['krzepa'] + 2 * $z + 2 * count(array_keys($plecak['pancerz'], 'skoraR', true)) + (int) ($plecak['wzm']['skoraR'] ?? 0);
}

// Ulepszenia zbroi na sobie (zdarzenie „ulepsz”, SQL 079): [skoraD, skoraR, plyty] w pełnych punktach. Te same liczby co UBIOR.wzm() w js/rdzen/misje/ubior.js.
const WYPRAWY_PARZYSTE = ['barki', 'ramiona', 'przedramie', 'uda', 'kolana', 'golenie', 'buty'];
const WYPRAWY_SILA = ['skoraD' => 4, 'skoraR' => 8, 'plyty' => 3];
function wyprawa_zbroja(string $typ): bool { return $typ !== 'isb_czapka' && wyprawa_ubranie($typ) !== null; }      // czapka to ubiór, reszta części to zbroja
function wyprawa_wzm(array $s, array $R): array
{
    $w = ['skoraD' => 0.0, 'skoraR' => 0.0, 'plyty' => 0.0];
    foreach (array_unique(array_filter(array_diff_key($s['stroj'], ['wlasny' => 0]), 'is_int')) as $r) {
        if (!isset($R[$r]) || empty($R[$r]['ulepszenia'])) continue;
        foreach ((array) json_decode((string) $R[$r]['ulepszenia'], true) as $x => $k) {
            [$m, $b] = explode(':', (string) $x, 2) + [1 => ''];
            if (isset(WYPRAWY_CIALO[$m], WYPRAWY_SILA[$k])) $w[$k] += WYPRAWY_CIALO[$m] * ($b === '' ? 1 : 0.5) * WYPRAWY_SILA[$k];
        }
    }
    return array_map(fn($v) => (int) floor($v + 1e-6), $w);
}

// ---------- Odczyt ----------

function wyprawa_wiersz(int $id, array $u, bool $blokada = false): array
{
    $q = polaczenie_bazy()->prepare('SELECT * FROM wyprawy WHERE id=?' . ($blokada ? ' FOR UPDATE' : ''));
    $q->execute([$id]);
    $w = $q->fetch(PDO::FETCH_ASSOC);
    if (!$w || ($w['stan'] !== 'otwarta' && ($u['rola'] ?? '') !== 'mg')) blad('Tej wyprawy nie ma albo jest zamknięta.', 404);
    return $w;
}

// Moja żywa postać, w dowolnej wyprawie albo jeszcze przed nią. Null: nie mam jej.
function wyprawa_moja(string $login, bool $blokada = false): ?array
{
    $q = polaczenie_bazy()->prepare("SELECT * FROM wyprawy_postacie WHERE login=? AND stan='zywa'" . ($blokada ? ' FOR UPDATE' : ''));
    $q->execute([$login]);
    $p = $q->fetch(PDO::FETCH_ASSOC);
    return $p ? wyprawa_rozpakuj($p) : null;
}

function wyprawa_rozpakuj(array $p): array
{
    foreach (['karta', 'wyglad', 'plecak'] as $k) $p[$k] = json_decode($p[$k], true);
    $p['plecak'] += WYPRAWY_PLECAK;
    return $p;
}

// Filtr ukrytych planet w odpowiedz() wycina z list wartości null, więc puste gniazdo wychodzi jako 0.
function wyprawa_bez_null($v)
{
    return is_array($v) ? array_map('wyprawa_bez_null', $v) : ($v ?? 0);
}

function wyprawa_rzeczy(int $wid): array
{
    $q = polaczenie_bazy()->prepare('SELECT * FROM wyprawy_rzeczy WHERE wyprawa_id=? ORDER BY id');
    $q->execute([$wid]);
    $R = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $r['krysztaly'] = $r['krysztaly'] === null ? null : json_decode($r['krysztaly'], true);
        foreach (['id', 'postac_id', 'w_id'] as $k) $r[$k] = $r[$k] === null ? null : (int) $r[$k];
        $r['energia'] = $r['energia'] === null ? null : (float) $r['energia'];
        $R[$r['id']] = $r;
    }
    return $R;
}

// Energia magazynka teraz: w stojaku rośnie z czasem, także gdy nikt nie gra.
function wyprawa_energia(array $r): float
{
    $s = WYPRAWY_RZECZY[$r['typ']];
    $e = (float) $r['energia'];
    return $r['od_utc'] === null ? $e : min($s['poj'], $e + $s['poj'] * max(0, time() - czas_z_utc($r['od_utc'])) / 3600 / $s['h']);
}

// Rzecz w odpowiedzi: r: id, t: typ, e: energia, k: kryształy, mag: magazynek w środku, s: 1 = w stojaku, mx, my: na ziemi.
function wyprawa_rzecz_widok(array $r, array $R): array
{
    $o = ['r' => $r['id'], 't' => $r['typ']];
    if ($r['energia'] !== null) $o['e'] = round(wyprawa_energia($r), 3);
    if ($r['krysztaly'] !== null) $o['k'] = wyprawa_bez_null($r['krysztaly']);
    if (!empty($r['ulepszenia'])) $o['u'] = json_decode((string) $r['ulepszenia'], true);      // ulepszenia zbroi (SQL 079)
    if ($r['miejsce'] === 'stojak') $o['s'] = 1;
    if ($r['miejsce'] === 'ziemia') $o += ['mx' => (float) $r['x'], 'my' => (float) $r['y']];
    if (($r['szafka'] ?? null) !== null) $o += ['sz' => (int) $r['szafka'], 'p' => (int) $r['poz'], 'o' => (int) $r['obr']];      // szafka i kratka (SQL 083)
    foreach ($R as $m) if ($m['w_id'] === $r['id']) $o['mag'] = wyprawa_rzecz_widok($m, []);
    return $o;
}

function wyprawa_rzeczy_gdzie(array $R, callable $ktore): array
{
    return array_map(fn($r) => wyprawa_rzecz_widok($r, $R), array_values(array_filter($R, fn($r) => $r['w_id'] === null && $ktore($r))));
}

function wyprawa_postac_widok(array $p, array $R): array
{
    $id = (int) $p['id'];
    return ['id' => $id, 'imie' => $p['imie'], 'karta' => $p['karta'], 'wyglad' => $p['wyglad'], 'rany' => (int) $p['rany'], 'krytyczne' => (int) $p['krytyczne'],
        'plecak' => wyprawa_bez_null($p['plecak']), 'rzeczy' => wyprawa_rzeczy_gdzie($R, fn($r) => $r['postac_id'] === $id)]
        + ($p['x'] === null ? [] : ['mx' => (float) $p['x'], 'my' => (float) $p['y']]);
}

// Szturmowiec z eskorty słucha oficera i niesie za niego ładunek (zdarzenia „przekaz” i „odbierz”).
function wyprawa_tragarz(array $p): bool { return ($p['wyglad']['gora'] ?? '') === 'szturmowiec'; }

function wyprawa_torba_pusta(array $s): bool { return !$s['krysztaly'] && !($s['skoraD'] + $s['skoraR'] + $s['plyty'] + $s['medpakiety']); }

// Gdzie stoi statek: po pierwszym locie inaczej niż pierwsze lądowisko (migracja 153).
function wyprawa_statek(array $w): array { return [(float) ($w['stat_x'] ?? $w['lad_x']), (float) ($w['stat_y'] ?? $w['lad_y'])]; }

// Wspólny świat: ubytki złóż, ciała, szafki statku i załoga. Wysyłany przy wejściu i gdy zmienił się od ostatniego zapisu.
// Inni gracze, którzy grali w ostatnich 2 minutach: imię, wygląd i ostatnie zapisane miejsce (przeglądarka dochodzi do niego płynnie).
// Ścieżka ruchu gracza z ostatnich 15 s w pliku tymczasowym serwera: [czas serwera ms, x, y]. Nie trzeba jej trzymać w bazie, bo po 15 s jest nieważna.
function wyprawa_slad_plik(int $wid, int $id): string { return sys_get_temp_dir() . "/hololink_slad_{$wid}_{$id}.json"; }
function wyprawa_slad_czytaj(int $wid, int $id, int $teraz): array
{
    $l = @json_decode((string) @file_get_contents(wyprawa_slad_plik($wid, $id)), true);
    return is_array($l) ? array_values(array_filter($l, fn($p) => is_array($p) && count($p) >= 3 && $p[0] > $teraz - 20000)) : [];
}
function wyprawa_slad_zapisz(int $wid, int $id, $we, float $x, float $y): void
{
    if (!is_array($we) || !$we) return;
    $teraz = (int) round(microtime(true) * 1000); $l = wyprawa_slad_czytaj($wid, $id, $teraz); $ost = $l ? end($l)[0] : 0;
    foreach (array_slice($we, -120) as $p) {
        if (!is_array($p) || count($p) < 3 || !is_numeric($p[0]) || !is_numeric($p[1]) || !is_numeric($p[2])) continue;
        $t = $teraz - max(0, min(60000, (int) $p[0]));
        if ($t <= $ost || hypot((float) $p[1] - $x, (float) $p[2] - $y) > 400) continue;      // tylko blisko zapisanego miejsca
        $e = [];                                          // eskorta gracza prowadzącego: [id, x, y, stan], najwyżej 12 osób
        if (isset($p[3]) && is_array($p[3])) foreach (array_slice($p[3], 0, 12) as $k) if (is_array($k) && count($k) === 4 && is_numeric($k[0]) && is_numeric($k[1]) && is_numeric($k[2]) && hypot((float) $k[1] - $x, (float) $k[2] - $y) < 400) $e[] = [(int) $k[0], round((float) $k[1], 2), round((float) $k[2], 2), (int) $k[3]];
        $l[] = isset($p[3]) ? [$t, round((float) $p[1], 2), round((float) $p[2], 2), $e] : [$t, round((float) $p[1], 2), round((float) $p[2], 2)]; $ost = $t;
    }
    @file_put_contents(wyprawa_slad_plik($wid, $id), json_encode(array_slice($l, -120)), LOCK_EX);
}

// Przesył danych mapy (moduł przesyłu danych): nadawca i odbiorca muszą mieć moduł przy sobie. Paczka czeka w pliku tymczasowym serwera
// (najwyżej 3 na odbiorcę, do 400 kB), aż odbiorca zapisze grę z modułem przy sobie; wtedy idzie do niego i znika z serwera.
function wyprawa_dane_plik(int $wid, int $id): string { return sys_get_temp_dir() . "/hololink_dane_{$wid}_{$id}.json"; }
function wyprawa_dane(array $w, array $p, array $R, $we): array
{
    $wid = (int) $w['id']; $ja = (int) $p['id']; $o = [];
    $ma = function (int $id) use ($R): bool { foreach ($R as $r) if ($r['postac_id'] === $id && $r['typ'] === 'modul_danych') return true; return false; };
    if (!$ma($ja)) return $o;
    if (is_array($we) && isset($we['do'], $we['p']) && is_array($we['p'])) {
        $do = (int) $we['do']; $j = json_encode($we['p']);
        $q = polaczenie_bazy()->prepare("SELECT 1 FROM wyprawy_postacie WHERE id=? AND wyprawa_id=? AND login IS NOT NULL AND stan='zywa'");
        $q->execute([$do, $wid]);
        if ($do !== $ja && $q->fetchColumn() && strlen($j) <= 400000) {
            $l = @json_decode((string) @file_get_contents(wyprawa_dane_plik($wid, $do)), true);
            $l = is_array($l) ? $l : [];
            $l[] = ['od' => $p['imie'], 'p' => $we['p']];
            @file_put_contents(wyprawa_dane_plik($wid, $do), json_encode(array_slice($l, -3)), LOCK_EX);
            $o['dane_ok'] = 1;
        } else $o['dane_ok'] = 0;
    }
    $f = wyprawa_dane_plik($wid, $ja);
    if (is_file($f)) { $l = @json_decode((string) @file_get_contents($f), true); @unlink($f); if (is_array($l) && $l) $o['dane'] = $l; }
    return $o;
}

function wyprawa_gracze(int $wid, int $ja): array
{
    $teraz = (int) round(microtime(true) * 1000);
    $q = polaczenie_bazy()->prepare("SELECT id, imie, x, y, wyglad FROM wyprawy_postacie WHERE wyprawa_id=? AND id<>? AND stan='zywa' AND login IS NOT NULL AND x IS NOT NULL AND zapisano_utc > UTC_TIMESTAMP() - INTERVAL 120 SECOND");
    $q->execute([$wid, $ja]);
    return array_map(fn($r) => ['id' => (int) $r['id'], 'imie' => $r['imie'], 'x' => round((float) $r['x'], 2), 'y' => round((float) $r['y'], 2), 'wyglad' => json_decode((string) $r['wyglad'], true), 'slad' => wyprawa_slad_czytaj($wid, (int) $r['id'], $teraz)], $q->fetchAll(PDO::FETCH_ASSOC));
}

function wyprawa_swiat(array $w, array $R): array
{
    $db = polaczenie_bazy();
    $q = $db->prepare('SELECT klucz, zabrane FROM wyprawy_zloza WHERE wyprawa_id=?');
    $q->execute([$w['id']]);
    $zloza = array_map(fn($r) => [$r[0], (int) $r[1]], $q->fetchAll(PDO::FETCH_NUM));      // pary: pusta tablica z kluczami wyszłaby jako lista
    $q = $db->prepare("SELECT * FROM wyprawy_postacie WHERE wyprawa_id=? AND stan<>'pusta' ORDER BY id");
    $q->execute([$w['id']]);
    $ciala = $ekipa = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $p) {
        $p = wyprawa_rozpakuj($p);
        if ($p['stan'] === 'martwa') $ciala[] = wyprawa_postac_widok($p, $R);
        else $ekipa[] = ['id' => (int) $p['id'], 'imie' => $p['imie'], 'kompan' => $p['login'] === null, 'karta' => $p['karta'], 'wyglad' => $p['wyglad']]
            + ($p['login'] === null && isset($p['przy']) ? ['przy' => (int) $p['przy']] : [])      // przydział eskorty (SQL 082)
            + ($p['login'] === null && wyprawa_tragarz($p) ? ['plecak' => wyprawa_bez_null($p['plecak']), 'rzeczy' => wyprawa_rzeczy_gdzie($R, fn($r) => $r['postac_id'] === (int) $p['id'])] : []);
    }
    [$sx, $sy] = wyprawa_statek($w);
    return ['w' => (int) $w['zmiana'], 'orbita' => !empty($w['orbita']), 'przes' => (float) $w['doba_przes'], 'sx' => $sx, 'sy' => $sy, 'jedzenie' => (int) $w['jedzenie'], 'medpakiety' => (int) $w['medpakiety'], 'zloza' => $zloza, 'ciala' => $ciala, 'ekipa' => $ekipa, 'dowodca' => isset($w['dowodca']) ? (int) $w['dowodca'] : null,
        'szafki' => wyprawa_rzeczy_gdzie($R, fn($r) => $r['miejsce'] === 'szafka' || $r['miejsce'] === 'stojak'), 'ziemia' => wyprawa_rzeczy_gdzie($R, fn($r) => $r['miejsce'] === 'ziemia')]
        + (array_key_exists('schowek', $w) ? ['schowek' => wyprawa_schowek($w)] : [])
        + (wyprawa_szafki($w) ? ['szafki_wl' => array_values(array_map(fn($s) => [$s['nr'], $s['postac_id'], $s['zamek']], wyprawa_szafki($w)))] : []);
}

// Szafki statku (SQL 083): [nr => wiersz]. Postaci bez szafki (gracze i kompani, w kolejności numerów) dostają pierwszą wolną. Pusta tablica: bez SQL 083.
function wyprawa_szafki(array $w, bool $odnow = false): array
{
    static $pam = [];
    $id = (int) $w['id'];
    if (isset($pam[$id]) && !$odnow) return $pam[$id];
    $db = polaczenie_bazy();
    try { $q = $db->prepare('SELECT nr, postac_id, zamek, szyfr FROM wyprawy_szafki WHERE wyprawa_id=?'); $q->execute([$id]); } catch (PDOException $e) { return $pam[$id] = []; }
    $S = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $s) $S[(int) $s['nr']] = ['nr' => (int) $s['nr'], 'postac_id' => $s['postac_id'] === null ? null : (int) $s['postac_id'], 'zamek' => $s['zamek'], 'szyfr' => $s['szyfr']];
    $q = $db->prepare("SELECT id FROM wyprawy_postacie WHERE wyprawa_id=? AND stan<>'pusta' ORDER BY login IS NULL, id");
    $q->execute([$id]);
    $maja = array_column($S, 'postac_id');
    foreach (array_map('intval', $q->fetchAll(PDO::FETCH_COLUMN)) as $p) {
        if (in_array($p, $maja, true)) continue;
        for ($nr = 1; $nr <= 12 && isset($S[$nr]) && $S[$nr]['postac_id'] !== null; $nr++);
        if ($nr > 12) break;
        $db->prepare("INSERT INTO wyprawy_szafki (wyprawa_id, nr, postac_id) VALUES (?,?,?) ON DUPLICATE KEY UPDATE postac_id=VALUES(postac_id)")->execute([$id, $nr, $p]);
        $S[$nr] = ['nr' => $nr, 'postac_id' => $p, 'zamek' => 'otwarta', 'szyfr' => null]; $maja[] = $p;
    }
    ksort($S);
    return $pam[$id] = $S;
}

// ---------- Orbita: gdzie wylądować ----------

// Stan orbity dla ekranu wyboru. Gracz pyta o niego co kilka sekund, dopóki statek nie usiądzie.
function wyprawa_orbita_stan(array $w, string $login): array
{
    [$x, $y] = wyprawa_statek($w);
    $o = ['orbita' => !empty($w['orbita']), 'lx' => $x, 'ly' => $y, 'przes' => (float) $w['doba_przes'], 'propozycje' => [], 'ekipa' => []];
    if (!$o['orbita']) return $o;
    $db = polaczenie_bazy();
    $q = $db->prepare("SELECT login, imie, id FROM wyprawy_postacie WHERE wyprawa_id=? AND login IS NOT NULL AND stan='zywa' ORDER BY id");
    $q->execute([$w['id']]);
    $imiona = [];
    foreach ($q->fetchAll(PDO::FETCH_NUM) as [$l, $imie, $pid]) {
        if ((int) ($w['dowodca'] ?? 0) === (int) $pid) $imiona = [(string) $l => $imie] + $imiona;      // mianowany dowódca (SQL 082) idzie na początek
        else $imiona[(string) $l] = $imie;
    }
    $o['ekipa'] = array_values($imiona);
    $q = $db->prepare('SELECT login, x, y FROM wyprawy_propozycje WHERE wyprawa_id=? ORDER BY zmieniono_utc, login');
    $q->execute([$w['id']]);
    $l = [];
    // Głosy na to samo miejsce: propozycje bliżej niż WYPRAWY_TO_SAMO m od pierwszej liczą się razem (każdy klika globus trochę gdzie indziej)
    foreach ($q->fetchAll(PDO::FETCH_NUM) as [$kto, $px, $py]) {
        $kl = sprintf('%.2f,%.2f', $px, $py);
        foreach ($l as $k2 => $v) if (hypot($v['x'] - (float) $px, $v['y'] - (float) $py) < WYPRAWY_TO_SAMO) { $kl = $k2; break; }
        $l[$kl] ??= ['x' => round((float) $px, 2), 'y' => round((float) $py, 2), 'kto' => [], 'moja' => false];
        $l[$kl]['kto'][] = $imiona[(string) $kto] ?? 'Kurier';      // MG bez postaci przemawia ustami kuriera
        if ((string) $kto === $login) $l[$kl]['moja'] = true;
    }
    usort($l, fn($a, $b) => count($b['kto']) <=> count($a['kto']));
    $o['propozycje'] = $l;
    // Kto może posadzić statek, gdy MG nie ma: dowódca (mianowany, a bez niego pierwszy gracz na pokładzie) zawsze, reszta, gdy miejsce poprze co najmniej połowa graczy.
    $o['dowodca'] = (string) array_key_first($imiona) === $login || !$imiona;
    $o['potrzeba'] = max(1, (int) ceil(count($imiona) / 2));
    return $o;
}

const WYPRAWY_TO_SAMO = 400;      // m: tyle dzieli propozycje lądowiska, które liczą się jako jedno miejsce (js/rdzen/misje/ekrany.js, zgoda)

function wyprawa_miejsce(array $we): array
{
    $x = $we['x'] ?? null; $y = $we['y'] ?? null;
    foreach ([$x, $y] as $v) if (!is_numeric($v) || !is_finite((float) $v) || abs((float) $v) > 1e9) blad('Złe współrzędne lądowiska.');
    return [round((float) $x, 2), round((float) $y, 2)];
}

// Odczyt, a z x i y także moja propozycja (jedna na konto, nowa zastępuje poprzednią).
function wyprawa_orbita(array $u, array $we, int $id): never
{
    if (!wyprawy_orbita_dostepna()) blad('Orbita ruszy po aktualizacji bazy (SQL 076).', 503);
    $login = (string) $u['login'];
    $w = wyprawa_wiersz($id, $u);
    $p = wyprawa_moja($login);
    if (($u['rola'] ?? '') !== 'mg' && (!$p || (int) $p['wyprawa_id'] !== $id)) blad('Nie ma cię na pokładzie.', 403);
    if (!empty($w['orbita']) && isset($we['x'])) {
        [$x, $y] = wyprawa_miejsce($we);
        polaczenie_bazy()->prepare('INSERT INTO wyprawy_propozycje (wyprawa_id, login, x, y, zmieniono_utc) VALUES (?,?,?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE x=VALUES(x), y=VALUES(y), zmieniono_utc=VALUES(zmieniono_utc)')
            ->execute([$id, $login, sprintf('%.2f', $x), sprintf('%.2f', $y)]);
    }
    odpowiedz(wyprawa_orbita_stan($w, $login));
}

// MG (kurier), dowódca albo gracz z poparciem połowy załogi sadza statek. Tylko raz: dalsze loty to zdarzenie „lot”. Kto był na pokładzie, wysiada przy statku.
function wyprawa_laduj(array $u, array $we, int $id): never
{
    if (!wyprawy_orbita_dostepna()) blad('Orbita ruszy po aktualizacji bazy (SQL 076).', 503);
    [$x, $y] = wyprawa_miejsce($we);
    wyprawa_transakcja(function (PDO $db) use ($u, $id, $x, $y) {
        $w = wyprawa_wiersz($id, $u, true);
        if (empty($w['orbita'])) return;
        if (($u['rola'] ?? '') !== 'mg') {      // gracz: dowódca albo miejsce z poparciem połowy załogi
            $o = wyprawa_orbita_stan($w, (string) $u['login']); $p = wyprawa_moja((string) $u['login']);
            if (!$p || (int) $p['wyprawa_id'] !== $id) blad('Nie ma cię na pokładzie.', 403);
            $glosy = 0; foreach ($o['propozycje'] as $q) if (hypot($q['x'] - $x, $q['y'] - $y) < WYPRAWY_TO_SAMO) $glosy = max($glosy, count($q['kto']));
            if (!$o['dowodca'] && $glosy < $o['potrzeba']) blad("To miejsce musi poprzeć co najmniej {$o['potrzeba']} z załogi albo dowódca.", 409);
        }
        $db->prepare('UPDATE wyprawy SET orbita=0, lad_x=?, lad_y=?, zmiana=zmiana+1' . (array_key_exists('stat_x', $w) ? ', stat_x=NULL, stat_y=NULL' : '') . ' WHERE id=?')->execute([sprintf('%.2f', $x), sprintf('%.2f', $y), $id]);
        $db->prepare("UPDATE wyprawy_postacie SET x=NULL, y=NULL WHERE wyprawa_id=? AND stan='zywa'")->execute([$id]);
        $db->prepare('DELETE FROM wyprawy_propozycje WHERE wyprawa_id=?')->execute([$id]);
    });
    odpowiedz(wyprawa_orbita_stan(wyprawa_wiersz($id, $u), (string) $u['login']));
}

// ---------- Wejście na pokład ----------

// Podstawowy zestaw z szafek: pistolet z zapasowym magazynkiem, wibronóż i medpakiet, jeśli jeszcze są. Resztę bierze gracz.
function wyprawa_wydaj(array &$w, int $postacId): void
{
    $db = polaczenie_bazy();
    $R = wyprawa_rzeczy((int) $w['id']);
    $wolne = array_filter($R, fn($r) => $r['miejsce'] === 'szafka' && $r['w_id'] === null);
    $daj = [];
    $pistolety = array_filter($wolne, fn($r) => str_starts_with($r['typ'], 'pistolet'));
    if ($pistolety) {
        $p = reset($pistolety); $daj[] = $p['id'];
        foreach ($wolne as $r) if ($r['typ'] === WYPRAWY_RZECZY[$p['typ']]['mag']) { $daj[] = $r['id']; break; }
    }
    foreach ($wolne as $r) if ($r['typ'] === 'wibronoz') { $daj[] = $r['id']; break; }
    $q = $db->prepare("UPDATE wyprawy_rzeczy SET miejsce='postac', postac_id=? WHERE wyprawa_id=? AND (id=? OR w_id=?)");
    foreach ($daj as $id) $q->execute([$postacId, $w['id'], $id, $id]);
    if ($w['medpakiety'] > 0) {
        $w['medpakiety'] = (int) $w['medpakiety'] - 1;
        $db->prepare('UPDATE wyprawy SET medpakiety=? WHERE id=?')->execute([$w['medpakiety'], $w['id']]);
        $db->prepare("UPDATE wyprawy_postacie SET plecak=JSON_SET(plecak, '$.medpakiety', JSON_EXTRACT(plecak, '$.medpakiety') + 1) WHERE id=?")->execute([$postacId]);
    }
}

function wyprawa_mundur_isb(array $p): bool
{
    return ($p['wyglad']['caly'] ?? '') === '' && preg_match('/^mundur_bialy(_pancerz)?_gora$/', (string) ($p['wyglad']['gora'] ?? '')) === 1;
}

// Postać w białym mundurze dostaje raz na wyprawę napierśnik i czapkę, także wtedy, gdy wyprawa już trwa. Kto ma w wyglądzie mundur z pancerzem, ma napierśnik od razu na sobie.
function wyprawa_przydzial(array $u, int $id): void
{
    $brak = fn(?array $p): bool => $p && (int) $p['wyprawa_id'] === $id && ($p['plecak']['przydzial'] ?? 0) !== $id && wyprawa_mundur_isb($p);
    if (!$brak(wyprawa_moja((string) $u['login']))) return;
    wyprawa_transakcja(function (PDO $db) use ($u, $id, $brak) {
        wyprawa_wiersz($id, $u, true);
        $p = wyprawa_moja((string) $u['login'], true);
        if (!$brak($p)) return;
        $s = $p['plecak']; $s['przydzial'] = $id;
        // Zbroja i czapka czekają w szafie na statku; napierśnik od razu na sobie ma tylko ten, kto ma go w wyglądzie.
        $q = $db->prepare('INSERT INTO wyprawy_rzeczy (wyprawa_id, typ, miejsce, postac_id) VALUES (?,?,?,?)');
        foreach (WYPRAWY_OSOBNE as $typ => [, $miejsca]) {
            $na = $typ === 'isb_napiersnik' && $p['wyglad']['gora'] === 'mundur_bialy_pancerz_gora' && !array_intersect_key($s['stroj'], array_flip($miejsca));
            $q->execute([$id, $typ, $na ? 'postac' : 'szafka', $na ? $p['id'] : null]);
            $r = (int) $db->lastInsertId();
            if ($na) foreach ($miejsca as $m) $s['stroj'][$m] = $r;
        }
        $db->prepare('UPDATE wyprawy_postacie SET plecak=? WHERE id=?')->execute([json_encode($s), $p['id']]);
        $db->prepare('UPDATE wyprawy SET zmiana=zmiana+1 WHERE id=?')->execute([$id]);
    });
}

function wyprawa_odpowiedz_wejscia(array $u, int $id): never
{
    wyprawa_przydzial($u, $id);
    $w = wyprawa_wiersz($id, $u);
    $R = wyprawa_rzeczy($id);
    $o = ['wyprawa' => ['id' => $id, 'tytul' => $w['nazwa'], 'ziarno' => (int) $w['ziarno'], 'lx' => (float) $w['lad_x'], 'ly' => (float) $w['lad_y'], 'przes' => (float) $w['doba_przes']],
        'mg' => ($u['rola'] ?? '') === 'mg', 'przylot' => wyprawa_ma_przylot($u), 'swiat' => wyprawa_swiat($w, $R)];
    $p = wyprawa_moja((string) $u['login']);
    if ($p && (int) $p['wyprawa_id'] === $id) {
        $p = wyprawa_karta_odswiez($p, $u);
        $zeton = bin2hex(random_bytes(8));
        polaczenie_bazy()->prepare('UPDATE wyprawy_postacie SET zeton=? WHERE id=?')->execute([$zeton, $p['id']]);
        $o += ['postac' => wyprawa_pd_konta(wyprawa_postac_widok($p, $R), $u), 'zeton' => $zeton, 'ostatnie' => (int) $p['ostatnie'], 'gracze' => wyprawa_gracze($id, (int) $p['id']), 'teraz' => (int) round(microtime(true) * 1000)];
    }
    else $o['wybor'] = !wyprawa_zaloba((string) $u['login'], $id);      // prawda: MG bez postaci wybiera, kim leci
    odpowiedz($o);                                         // bez pola postac: moja zginęła albo jej nie było, pora wybrać kompana
}

// PD postaci gracza: zawsze z jego karty w grze (konsola MG, pole „PD zdobyte w grze”), tak jak dodatkowe PD za zobowiązanie.
// Karta wyprawy (wyprawa_karta) trzyma tylko to, co liczy planeta, więc bez tego rachunek w grze odejmował wydane PD od samych PD startowych
// i wychodził na minus. Wyprawy PD nie dają, więc nic się nie rozjeżdża: obie strony czytają tę samą liczbę.
function wyprawa_pd_konta(array $widok, array $u): array
{
    $karta = function_exists('eote_gracz_odczytaj') ? eote_gracz_odczytaj((string) ($u['id'] ?? '')) : null;
    if (!is_array($karta)) return $widok;
    $widok['karta']['pd'] = ['zdobyte' => max(0, (int) ($karta['pd']['zdobyte'] ?? 0))];
    $widok['karta']['zobowiazanie']['dodatki'] = ['pd' => (int) ($karta['zobowiazanie']['dodatki']['pd'] ?? 0)];
    return $widok;
}

// MG może w każdej chwili poprawić postać w konsoli (cechy do 7, umiejętności do 5, talenty, specjalizacje), także w trakcie wyprawy.
// Przy każdym wejściu karta wyprawy bierze to, co jest teraz w karcie konta. Konto bez karty w konsoli (postać z kreatora) zostaje bez zmian.
function wyprawa_karta_odswiez(array $p, array $u): array
{
    if (!function_exists('eote_gracz_odczytaj') || ($p['login'] ?? null) === null) return $p;
    $karta = eote_gracz_odczytaj((string) ($u['id'] ?? ''));
    if (!is_array($karta)) return $p;
    if (trim((string) ($karta['imie'] ?? '')) === '') $karta['imie'] = $p['imie'];
    $k = wyprawa_karta($karta, true);
    if (!$k || json_encode($k, JSON_UNESCAPED_UNICODE) === json_encode($p['karta'], JSON_UNESCAPED_UNICODE)) return $p;
    polaczenie_bazy()->prepare('UPDATE wyprawy_postacie SET imie=?, karta=? WHERE id=?')->execute([$k['imie'], json_encode($k, JSON_UNESCAPED_UNICODE), $p['id']]);
    $p['karta'] = $k; $p['imie'] = $k['imie'];
    return $p;
}

// Czy to konto straciło postać na tej wyprawie: wtedy dalej gra się kompanem, a nie nową postacią.
function wyprawa_zaloba(string $login, int $id): bool
{
    $q = polaczenie_bazy()->prepare("SELECT 1 FROM wyprawy_postacie WHERE login=? AND wyprawa_id=? AND stan<>'zywa' LIMIT 1");
    $q->execute([$login, $id]);
    return (bool) $q->fetchColumn();
}

// ---------- Skład: wybiera MG ----------

function wyprawa_zaproszeni(array $ids): array                // [wyprawa => [loginy]]
{
    if (!$ids || !wyprawy_sklad_dostepny()) return [];
    $l = [];
    foreach (polaczenie_bazy()->query('SELECT wyprawa_id, login FROM wyprawy_zaproszeni WHERE wyprawa_id IN (' . implode(',', array_map('intval', $ids)) . ') ORDER BY login')->fetchAll(PDO::FETCH_NUM) as [$w, $login]) $l[(int) $w][] = (string) $login;
    return $l;
}

// Karta konta w formacie wypraw: [karta albo null, wygląd, czemu karty nie da się zabrać albo null].
function wyprawa_karta_konta(array $konto): array
{
    $karta = eote_gracz_odczytaj((string) $konto['id']);
    if ($karta === null) return [null, [], null];
    if (trim((string) ($karta['imie'] ?? '')) === '') $karta['imie'] = trim((string) ($konto['postac'] ?? '')) ?: (string) $konto['login'];
    $k = wyprawa_karta($karta, true);
    $powod = $k ? null : (isset(WYPRAWY_GATUNKI[$karta['gatunek'] ?? '']) ? 'Karty tej postaci nie da się zabrać: brakuje w niej kariery albo umiejętności. Uzupełnij ją w konsoli MG.'
        : 'Na wyprawy latają na razie ludzie, Bithowie, Bothanie, Rodianie, Trandoshanie i Twi\'lekowie. Gatunek tej postaci nie ma jeszcze wyglądu na planecie.');
    return [$k, wyprawa_wyglad(is_array($karta['awatar'] ?? null) ? $karta['awatar'] : []), $powod];
}

function wyprawa_nowa_postac(PDO $db, string $login, array $k, array $wyglad): void
{
    $db->prepare('INSERT INTO wyprawy_postacie (login, imie, karta, wyglad, plecak, utworzono_utc, zapisano_utc) VALUES (?,?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP())')
        ->execute([$login, $k['imie'], json_encode($k, JSON_UNESCAPED_UNICODE), json_encode($wyglad), json_encode(WYPRAWY_PLECAK)]);
}

// MG wpisuje konto na listę albo je skreśla. Wpisane konto z kartą dostaje od razu postać na wyprawy, taką jak w karcie.
// Bez karty: zostaje na liście i samo tworzy postać w kreatorze.
function wyprawa_zapros(array $u, array $we, int $id): never
{
    if (!wyprawy_sklad_dostepny()) blad('Wybór załogi ruszy po wykonaniu SQL 074.', 503);
    $konto = null;
    foreach (uzytkownicy() as $k) if ((string) $k['login'] === (string) ($we['login'] ?? '')) { $konto = $k; break; }
    if (!$konto) blad('Nie ma takiego konta.', 404);
    $login = (string) $konto['login'];
    if (empty($we['zabierz'])) {
        $p = wyprawa_moja($login);
        if ($p && (int) $p['wyprawa_id'] === $id) blad($p['imie'] . ' jest już na pokładzie.', 409);
        polaczenie_bazy()->prepare('DELETE FROM wyprawy_zaproszeni WHERE wyprawa_id=? AND login=?')->execute([$id, $login]);
        odpowiedz(['ok' => true]);
    }
    [$k, $wyglad, $powod] = wyprawa_karta_konta($konto);
    if ($powod !== null) blad($powod, 409);
    $odp = wyprawa_transakcja(function (PDO $db) use ($u, $id, $login, $k, $wyglad): array {
        wyprawa_wiersz($id, $u, true);
        $p = wyprawa_moja($login, true);
        if ($p && $p['wyprawa_id'] !== null && (int) $p['wyprawa_id'] !== $id) {
            $q = $db->prepare('SELECT nazwa, stan FROM wyprawy WHERE id=?');
            $q->execute([$p['wyprawa_id']]);
            $inna = $q->fetch(PDO::FETCH_ASSOC);
            blad($p['imie'] . ' jest na wyprawie „' . $inna['nazwa'] . '”' . ($inna['stan'] === 'zamknieta' ? ', już zakończonej. Skasuj ją, a postać będzie wolna.' : '.'), 409);
        }
        if ($k && (!$p || $p['wyprawa_id'] === null) && !(!$p && wyprawa_zaloba($login, $id))) {
            if ($p) $db->prepare('UPDATE wyprawy_postacie SET imie=?, karta=?, wyglad=?, zapisano_utc=UTC_TIMESTAMP() WHERE id=?')->execute([$k['imie'], json_encode($k, JSON_UNESCAPED_UNICODE), json_encode($wyglad), $p['id']]);
            else wyprawa_nowa_postac($db, $login, $k, $wyglad);
        }
        $db->prepare('INSERT IGNORE INTO wyprawy_zaproszeni (wyprawa_id, login, dodano_utc) VALUES (?,?,UTC_TIMESTAMP())')->execute([$id, $login]);
        return ['ok' => true, 'bez_karty' => !$k && !$p];
    });
    odpowiedz($odp);
}

// Kasuje wyprawę z planetą, kompanami, ciałami i sprzętem. Żywe postacie graczy zostają: wracają przed wylot, zdrowe i z plecakiem.
function wyprawa_usun(array $u, int $id): never
{
    $db = polaczenie_bazy();
    if (wyprawa_wiersz($id, $u)['stan'] === 'otwarta') {             // jak przy zakończeniu: kto stracił postać, może stworzyć nową
        $db->prepare("UPDATE wyprawy SET stan='zamknieta' WHERE id=?")->execute([$id]);
        wyprawa_otworz_kreator($db, $id);
    }
    $wolne = wyprawa_transakcja(function (PDO $db) use ($u, $id): int {
        wyprawa_wiersz($id, $u, true);
        $q = $db->prepare("UPDATE wyprawy_postacie SET wyprawa_id=NULL, x=NULL, y=NULL, rany=0, krytyczne=0, zeton=NULL, zapisano_utc=UTC_TIMESTAMP() WHERE wyprawa_id=? AND login IS NOT NULL AND stan='zywa'");
        $q->execute([$id]);
        $ile = $q->rowCount();
        // Polegli gracze zostają w archiwum postaci (stan bez zmian, bez wyprawy): śmierć ani skasowanie wyprawy nie usuwają postaci konta (SQL 081)
        $db->prepare('UPDATE wyprawy_postacie SET wyprawa_id=NULL, zeton=NULL, zapisano_utc=UTC_TIMESTAMP() WHERE wyprawa_id=? AND login IS NOT NULL')->execute([$id]);
        $db->prepare('DELETE FROM wyprawy WHERE id=?')->execute([$id]);      // resztę zabiera baza (ON DELETE CASCADE): kompani bez konta, rzeczy, złoża
        return $ile;
    });
    odpowiedz(['ok' => true, 'wolne' => $wolne]);
}

function wyprawa_wejscie(array $u, int $id): never
{
    $login = (string) $u['login'];
    $w = wyprawa_wiersz($id, $u);
    if ($w['ziarno'] === null) odpowiedz(['wyprawa' => ['id' => $id, 'tytul' => $w['nazwa'], 'eskorta' => !empty($w['eskorta'])], 'mg' => true, 'bez_planety' => true]);      // tu dochodzi tylko MG
    $mg = ($u['rola'] ?? '') === 'mg';
    $naLiscie = in_array($login, wyprawa_zaproszeni([$id])[$id] ?? [], true);
    [$k, $wyglad, $powod] = $naLiscie && !wyprawa_moja($login) ? wyprawa_karta_konta($u) : [null, [], null];      // karta powstała po wpisaniu na listę
    wyprawa_transakcja(function (PDO $db) use ($u, $login, $id, $mg, $naLiscie, $k, $wyglad, $powod) {
        $w = wyprawa_wiersz($id, $u, true);
        $p = wyprawa_moja($login, true);
        if (!$p) {
            if (wyprawa_zaloba($login, $id)) return;
            if ($k) { wyprawa_nowa_postac($db, $login, $k, $wyglad); $p = wyprawa_moja($login, true); }
            elseif ($mg) return;                           // MG bez własnej postaci wybiera kompana (wyprawa_przejmij)
            else blad(!$naLiscie ? 'O składzie wyprawy decyduje kurier. Nie ma cię na liście.' : ($powod ?? 'Najpierw stwórz postać w kreatorze.'), $naLiscie ? 409 : 403);
        }
        if ((int) $p['wyprawa_id'] === $id) return;
        if ($p['wyprawa_id'] !== null) blad('Twoja postać jest na innej wyprawie.', 409);
        if (!$mg && !$naLiscie) blad('O składzie wyprawy decyduje kurier. Nie ma cię na liście.', 403);
        // Gracz zajmuje miejsce kompana, najlepiej takiego, który niczego nie niesie. Miejsca po zmarłych zostają puste do punktu kontrolnego.
        $q = $db->prepare("SELECT * FROM wyprawy_postacie WHERE wyprawa_id=? AND login IS NULL AND stan='zywa' ORDER BY id DESC FOR UPDATE");
        $q->execute([$id]);
        $R = wyprawa_rzeczy($id); $kompan = null;
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $c) {
            $c = wyprawa_rozpakuj($c);
            $wolny = wyprawa_torba_pusta($c['plecak']) && !array_filter($R, fn($r) => $r['postac_id'] === (int) $c['id']);
            if (!$kompan || $wolny) $kompan = $c;
            if ($wolny) break;
        }
        if ($kompan && !wyprawa_torba_pusta($kompan['plecak'])) {      // wszyscy coś niosą: torbę przejmuje wchodzący gracz, a sprzęt wraca do szafek
            $s = $p['plecak']; $s['krysztaly'] = array_merge($s['krysztaly'], $kompan['plecak']['krysztaly']);
            foreach (['skoraD', 'skoraR', 'plyty', 'medpakiety'] as $k1) $s[$k1] += (int) $kompan['plecak'][$k1];
            $db->prepare('UPDATE wyprawy_postacie SET plecak=? WHERE id=?')->execute([json_encode($s), $p['id']]);
        }
        if ($kompan) {
            $db->prepare("UPDATE wyprawy_rzeczy SET miejsce='szafka', postac_id=NULL WHERE wyprawa_id=? AND postac_id=?")->execute([$id, $kompan['id']]);
            $kompan = $kompan['id'];
        }
        if (!$kompan) blad('Na statku nie ma wolnego miejsca. Kurier uzupełni załogę na cywilizowanej planecie.', 409);
        $db->prepare('DELETE FROM wyprawy_postacie WHERE id=?')->execute([$kompan]);
        $db->prepare('UPDATE wyprawy_postacie SET wyprawa_id=?, x=NULL, y=NULL, zapisano_utc=UTC_TIMESTAMP() WHERE id=?')->execute([$id, $p['id']]);
        wyprawa_wydaj($w, (int) $p['id']);
        $db->prepare('UPDATE wyprawy SET zmiana=zmiana+1 WHERE id=?')->execute([$id]);
    });
    wyprawa_odpowiedz_wejscia($u, $id);
}

function wyprawa_przejmij(array $u, int $id, int $kompan): never
{
    $login = (string) $u['login'];
    wyprawa_transakcja(function (PDO $db) use ($u, $login, $id, $kompan) {
        $w = wyprawa_wiersz($id, $u, true);
        if (wyprawa_moja($login)) blad('Masz już żywą postać.', 409);
        if (($u['rola'] ?? '') !== 'mg' && !wyprawa_zaloba($login, $id)) blad('Najpierw stwórz postać w kreatorze.', 409);
        $q = $db->prepare("UPDATE wyprawy_postacie SET login=?, x=NULL, y=NULL, zapisano_utc=UTC_TIMESTAMP() WHERE id=? AND wyprawa_id=? AND login IS NULL AND stan='zywa'");
        $q->execute([$login, $kompan, $id]);
        if (!$q->rowCount()) blad('Tego kompana prowadzi już ktoś inny.', 409);
        wyprawa_wydaj($w, $kompan);
        $db->prepare('UPDATE wyprawy SET zmiana=zmiana+1 WHERE id=?')->execute([$id]);
    });
    wyprawa_odpowiedz_wejscia($u, $id);
}

// Czemu konto nie może teraz wystawić nowej postaci. Null: może. $p: jego żywa postać albo null.
function wyprawa_odmowa_postaci(PDO $db, string $login, ?array $p): ?string
{
    if ($p) return $p['wyprawa_id'] === null ? null : $p['imie'] . ' jest już na wyprawie. Jedno konto prowadzi jedną postać.';
    $q = $db->prepare("SELECT 1 FROM wyprawy_postacie p JOIN wyprawy w ON w.id=p.wyprawa_id WHERE p.login=? AND p.stan<>'zywa' AND w.stan='otwarta' LIMIT 1");
    $q->execute([$login]);
    return $q->fetchColumn() ? 'Na tej wyprawie przejmujesz kompana. Nową postać stworzysz, gdy się skończy.' : null;
}

// Wystawia postać konta na wyprawy (albo podmienia tę, która jeszcze nie wyleciała). Null: zapisane, tekst: powód odmowy.
// Nie kończy żądania; woła ją też kreator (api/kreator.php). Ma własną transakcję, więc nie wołać jej wewnątrz innej.
function wyprawa_postac_wstaw(array $u, array $karta, array $wyglad): ?string
{
    $login = (string) $u['login'];
    $k = wyprawa_karta($karta);
    if (!$k) return 'Ta karta nie zgadza się z zasadami tworzenia postaci. Otwórz ją w kreatorze i popraw.';
    if (($premium = stroj_premium_odmowa($u, $wyglad)) !== null) return $premium;      // api/kreator.php
    $g = json_encode(wyprawa_wyglad($wyglad));
    return wyprawa_transakcja(function (PDO $db) use ($login, $k, $g): ?string {
        $p = wyprawa_moja($login, true);
        $odmowa = wyprawa_odmowa_postaci($db, $login, $p);
        if ($odmowa !== null) return $odmowa;
        $j = json_encode($k, JSON_UNESCAPED_UNICODE);
        if ($p) $db->prepare('UPDATE wyprawy_postacie SET imie=?, karta=?, wyglad=?, zapisano_utc=UTC_TIMESTAMP() WHERE id=?')->execute([$k['imie'], $j, $g, $p['id']]);
        else $db->prepare('INSERT INTO wyprawy_postacie (login, imie, karta, wyglad, plecak, utworzono_utc, zapisano_utc) VALUES (?,?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP())')
            ->execute([$login, $k['imie'], $j, $g, json_encode(WYPRAWY_PLECAK)]);
        return null;
    });
}

function wyprawa_postac_zapisz(array $u, array $we): never
{
    $karta = is_array($we['karta'] ?? null) ? $we['karta'] : [];
    $odmowa = wyprawa_postac_wstaw($u, $karta, is_array($we['wyglad'] ?? null) ? $we['wyglad'] : []);
    if ($odmowa !== null) blad($odmowa, 409);
    odpowiedz(['ok' => true, 'imie' => trim((string) ($karta['imie'] ?? ''))]);
}

// Koniec wyprawy: konta, którym zginęła postać, mogą stworzyć nową (kreator_otworz z api/kreator.php, jeśli jest wgrany).
function wyprawa_otworz_kreator(PDO $db, int $id): void
{
    if (!function_exists('kreator_otworz')) return;
    $q = $db->prepare("SELECT DISTINCT login FROM wyprawy_postacie WHERE wyprawa_id=? AND login IS NOT NULL AND stan<>'zywa'");
    $q->execute([$id]);
    $loginy = array_filter($q->fetchAll(PDO::FETCH_COLUMN), fn($l) => !wyprawa_moja((string) $l) && wyprawa_odmowa_postaci($db, (string) $l, null) === null);
    foreach (uzytkownicy() as $k) if (in_array((string) $k['login'], $loginy, true)) kreator_otworz((string) $k['id']);
}

// Kompani na wolne miejsca, do dwunastu żywych osób.
function wyprawa_dodaj_zaloge(PDO $db, int $id, $zaloga): int
{
    $q = $db->prepare("SELECT COUNT(*) FROM wyprawy_postacie WHERE wyprawa_id=? AND stan='zywa'");
    $q->execute([$id]);
    $wolne = WYPRAWY_MIEJSC - (int) $q->fetchColumn(); $ile = 0;
    $q = $db->prepare('INSERT INTO wyprawy_postacie (wyprawa_id, imie, karta, wyglad, plecak, utworzono_utc, zapisano_utc) VALUES (?,?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP())');
    foreach (array_slice(is_array($zaloga) ? $zaloga : [], 0, WYPRAWY_MIEJSC) as $z) {
        if ($ile >= $wolne) break;
        // Szturmowiec ma zamiast nazwiska numer (TK-1234). Reszta karty przechodzi te same zasady co każda inna.
        $numer = is_array($z['karta'] ?? null) && preg_match('/^TK-\d{4}$/', (string) ($z['karta']['imie'] ?? '')) ? $z['karta']['imie'] : '';
        if ($numer !== '') $z['karta']['imie'] = 'Szturmowiec';
        $k = wyprawa_karta($z['karta'] ?? null);
        if (!$k) continue;
        if ($numer !== '') $k['imie'] = $numer;
        $q->execute([$id, $k['imie'], json_encode($k, JSON_UNESCAPED_UNICODE), json_encode(wyprawa_wyglad($z['wyglad'] ?? [])), json_encode(WYPRAWY_PLECAK)]); $ile++;
    }
    return $ile;
}

function wyprawa_napelnij_szafki(PDO $db, int $id): void
{
    $q = $db->prepare('INSERT INTO wyprawy_rzeczy (wyprawa_id, typ, w_id, energia, krysztaly) VALUES (?,?,?,?,?)');
    foreach (WYPRAWY_SZAFKI as [$typ, $sztuk, $mag]) for ($i = 0; $i < $sztuk; $i++) {
        $s = WYPRAWY_RZECZY[$typ];
        $q->execute([$id, $typ, null, null, $s['sloty'] ? json_encode(array_fill(0, $s['sloty'], null)) : null]);
        $r = (int) $db->lastInsertId();
        for ($m = 0; $m < $mag; $m++) $q->execute([$id, $s['mag'], $m ? null : $r, WYPRAWY_RZECZY[$s['mag']]['poj'], null]);
    }
    foreach (WYPRAWY_UBIOR as $z => [, $ile]) for ($i = 0; $i < $ile; $i++) foreach (WYPRAWY_CIALO as $m => $_) $q->execute([$id, "{$z}_{$m}", null, null, null]);
}

// ---------- Zdarzenia ----------

function wyprawa_krysztal($k): ?array
{
    if (!is_array($k) || !in_array($k['kolor'] ?? null, WYPRAWY_KOLORY, true)) return null;
    $j = (int) ($k['j'] ?? 0);
    return $j >= 1 && $j <= 3 ? ['kolor' => $k['kolor'], 'j' => $j] : null;
}

// Wyjmuje z torby jeden taki kryształ. False: nie ma go.
function wyprawa_z_torby(array &$s, array $k): bool
{
    foreach ($s['krysztaly'] as $i => $t) if ($t['kolor'] === $k['kolor'] && (int) $t['j'] === $k['j']) { array_splice($s['krysztaly'], $i, 1); return true; }
    return false;
}

// Złoże z ziarna planety, te same wzory co zlozeKratki() w js/rdzen/misje/misja.js. Null: w tym miejscu go nie ma.
function wyprawa_zloze(array $w, string $kl, float $x, float $y): ?array
{
    $S = (int) $w['ziarno'];
    $los = fn(int $s, int $i, int $j): float => proto_hash($S + $s, $i, $j) / 4294967296;
    if ($kl === 'pierwsze') {
        $d = hypot($x - (float) $w['lad_x'], $y - (float) $w['lad_y']);
        return $d > 160 && $d < 270 ? ['kolor' => ['czerwony', 'zielony', 'zolty', 'fioletowy'][proto_hash($S + 762, 0, 0) % 4], 'j' => 1, 'ile' => 3] : null;
    }
    if (!preg_match('/^(-?\d{1,7}),(-?\d{1,7})$/', $kl, $m)) return null;
    $i = (int) $m[1]; $j = (int) $m[2];
    if ($los(740, $i, $j) >= 0.62) return null;
    $blisko = false;
    for ($k = 0; $k < 5 && !$blisko; $k++) $blisko = hypot(($i + 0.1 + $los(744, $i, $j * 8 + $k) * 0.8) * 420 - $x, ($j + 0.1 + $los(745, $i, $j * 8 + $k) * 0.8) * 420 - $y) < 8;
    if (!$blisko) return null;
    $r = $los(741, $i, $j); $q = $los(746, $i, $j);
    $kolor = $los(748, $i, $j) < 0.25 ? 6 + proto_hash($S + 749, $i, $j) % 3 : ($r < 0.66 ? proto_hash($S + 742, $r < 0.36 ? 1 : 2, 0) % 6 : proto_hash($S + 743, $i, $j) % 6);      // co czwarte złoże: nowe kolory
    return ['kolor' => WYPRAWY_KOLORY[$kolor], 'j' => $q < 0.68 ? 1 : ($q < 0.95 ? 2 : 3), 'ile' => 2 + proto_hash($S + 747, $i, $j) % 3];
}

// Część ubioru: [zestaw, zajęte miejsca na ciele, waga]. Null: to zwykły sprzęt.
function wyprawa_ubranie(string $typ): ?array
{
    if (isset(WYPRAWY_OSOBNE[$typ])) return ['isb', WYPRAWY_OSOBNE[$typ][1], WYPRAWY_OSOBNE[$typ][0]];
    [$z, $m] = explode('_', $typ, 2) + [1 => ''];
    return isset(WYPRAWY_UBIOR[$z], WYPRAWY_CIALO[$m]) ? [$z, [$m], floor(WYPRAWY_UBIOR[$z][0] * WYPRAWY_CIALO[$m] * 10 + 0.500001) / 10] : null;
}

// Łupy odłożone w szafce statku, wspólne dla załogi. Null: bez SQL 078 schowka nie ma.
function wyprawa_schowek(array $w): ?array
{
    return array_key_exists('schowek', $w) ? (json_decode((string) $w['schowek'], true) ?: []) + WYPRAWY_SCHOWEK : null;
}

function wyprawa_waga(array $p, array $R): float
{
    $s = $p['plecak']; $w = count($s['krysztaly']) * WYPRAWY_WAGI['krysztal'];
    foreach (['skoraD', 'skoraR', 'plyty', 'medpakiety'] as $k) $w += $s[$k] * WYPRAWY_WAGI[$k];
    foreach ($R as $r) if ($r['postac_id'] === (int) $p['id']) {
        $u = wyprawa_ubranie($r['typ']);                  // to, co na ciele, ciąży o połowę mniej
        $w += $u ? $u[2] * (in_array($r['id'], $s['stroj'], true) ? 0.5 : 1) : (WYPRAWY_RZECZY[$r['typ']]['waga'] ?? 0);
    }
    return $w;
}

// Jedno zdarzenie. $p: wiersz postaci, $w: wiersz wyprawy, $R: cały sprzęt wyprawy; $z['rz']: numery zmienionych rzeczy.
// Wiersz wyprawy jest zablokowany, więc nikt inny nie zmienia teraz sprzętu. False: zdarzenie pominięte.
function wyprawa_zdarzenie(array &$p, array &$w, array &$R, array &$z, string $typ, array $d): bool
{
    if ($p['stan'] !== 'zywa' || ($z['orbita'] && in_array($typ, ['wydobycie', 'skora', 'lot', 'wezwij', 'przylec', 'upadek', 'smierc', 'cialo'], true))) return false;      // na orbicie działa tylko wnętrze statku
    $db = polaczenie_bazy();
    $ja = (int) $p['id'];
    $s = &$p['plecak'];
    foreach (['x', 'y'] as $o) if (isset($d[$o]) && !is_numeric($d[$o])) return false;
    // Miejsce zdarzenia. Droga od ostatniego zapisu nie może być dłuższa, niż da się przebiec.
    if (!$z['orbita'] && isset($d['x'], $d['y']) && !($p['x'] !== null && hypot((float) $d['x'] - $p['x'], (float) $d['y'] - $p['y']) > $z['droga'])) { $p['x'] = (float) $d['x']; $p['y'] = (float) $d['y']; }
    [$sx, $sy] = wyprawa_statek($w);
    $statek = $p['x'] === null || hypot($p['x'] - $sx, $p['y'] - $sy) <= WYPRAWY_STATEK_M;
    $moja = fn(int $id): bool => isset($R[$id]) && $R[$id]['postac_id'] === $ja;
    // Przenosi rzecz razem z magazynkiem w środku.
    $przenies = function (int $id, string $miejsce, ?int $postac = null) use (&$R, &$z, &$s, $ja, $p): void {
        $u = wyprawa_ubranie($R[$id]['typ']);             // oddana część ubioru schodzi z ciała
        if ($u && $postac !== $ja) foreach ($u[1] as $m) if (($s['stroj'][$m] ?? 0) === $id) unset($s['stroj'][$m]);
        foreach ($R as $k => $r) if ($k === $id || $r['w_id'] === $id) {
            if ($r['od_utc'] !== null) { $R[$k]['energia'] = wyprawa_energia($r); $R[$k]['od_utc'] = null; }
            $R[$k]['miejsce'] = $miejsce; $R[$k]['postac_id'] = $postac;
            if (array_key_exists('szafka', $r)) { $R[$k]['szafka'] = $R[$k]['poz'] = null; $R[$k]['obr'] = 0; }      // przeglądarka położy ją na kratce (zdarzenie „uklad”)
            [$R[$k]['x'], $R[$k]['y']] = $miejsce === 'ziemia' ? [$p['x'] ?? 0.0, $p['y'] ?? 0.0] : [null, null];
            $z['rz'][$k] = true;
        }
    };
    // Czy ta postać może otworzyć szafkę nr: właściciel, MG, otwarta albo podany szyfr (kod: { nr: szyfr }). Bez SQL 083 szafek nie ma.
    $kody = is_array($d['kod'] ?? null) ? $d['kod'] : [];
    $dostep = function ($nr) use ($db, $w, $z, $ja, $kody): bool {
        if ($nr === null) return true;
        $nr = (int) $nr; $s = wyprawa_szafki($w)[$nr] ?? null;
        return !$s || $s['postac_id'] === $ja || ($z['u']['rola'] ?? '') === 'mg' || $s['zamek'] === 'otwarta' || ($s['zamek'] === 'szyfr' && (string) ($kody[$nr] ?? '') === $s['szyfr']);
    };
    $r = (int) ($d['r'] ?? 0);
    switch ($typ) {
        case 'wydobycie':                                  // j: jakość, którą udało się uratować; najwyżej o stopień niższa niż w złożu
            $kl = (string) ($d['kl'] ?? '');
            $zl = isset($d['x'], $d['y']) && (float) $d['x'] === $p['x'] ? wyprawa_zloze($w, $kl, $p['x'], $p['y']) : null;
            $j = (int) ($d['j'] ?? 0);
            if (!$zl || $j > $zl['j'] || $j < $zl['j'] - 2) return false;
            $narzedzie = (bool) array_filter($R, fn($q) => $q['postac_id'] === $ja && $q['typ'] === 'wydobywak');
            if ($j === 3 && !$narzedzie) return false;      // rdzeń w całości tylko narzędziem
            $q = $db->prepare('SELECT zabrane FROM wyprawy_zloza WHERE wyprawa_id=? AND klucz=?');
            $q->execute([$w['id'], $kl]);
            if ((int) $q->fetchColumn() >= $zl['ile']) return false;
            $db->prepare('INSERT INTO wyprawy_zloza (wyprawa_id, klucz, zabrane, zmieniono_utc) VALUES (?,?,1,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE zabrane=zabrane+1, zmieniono_utc=UTC_TIMESTAMP()')->execute([$w['id'], $kl]);
            if ($j > 0) $s['krysztaly'][] = ['kolor' => $zl['kolor'], 'j' => $j];
            $w['zmiana']++;
            return true;
        case 'skora':
            $co = (string) ($d['co'] ?? '');
            if ($co !== '' && $co !== 'skoraD' && $co !== 'skoraR') return false;
            if ($co !== '') $s[$co] = min(999, $s[$co] + 1);
            if (!empty($d['plyta'])) $s['plyty'] = min(999, $s['plyty'] + 1);
            return true;
        case 'medpakiet':
            if ($s['medpakiety'] < 1) return false;
            $s['medpakiety']--;
            return true;
        case 'energia':                                    // [[rzecz, zostało], …]: tylko w dół; w górę wyłącznie w ładowarce słonecznej
            foreach (array_slice(is_array($d['e'] ?? null) ? $d['e'] : [], 0, 80) as $e) {
                $id = (int) ($e[0] ?? 0);
                if (!$moja($id) || $R[$id]['energia'] === null || !is_numeric($e[1] ?? null)) continue;
                $host = $R[$id]['w_id']; $poj = WYPRAWY_RZECZY[$R[$id]['typ']]['poj'];
                $gora = $R[$id]['energia'] + ($host !== null && $R[$host]['typ'] === 'ladowarka_sloneczna' ? $poj * ($z['sekund'] + 30) / 3600 / WYPRAWY_SLONCE_H : 0);
                $R[$id]['energia'] = max(0.0, min($poj, $gora, (float) $e[1])); $z['rz'][$id] = true;
            }
            return true;
        case 'magazynek':                                  // m: nowy magazynek albo 0 (samo wyjęcie), z: 1 = stary spada na ziemię
            $m = (int) ($d['m'] ?? 0);
            $pasuje = $moja($r) ? (WYPRAWY_RZECZY[$R[$r]['typ']]['mag'] ?? null) : null;
            if ($pasuje === null || ($m && (!$moja($m) || $R[$m]['w_id'] !== null || !str_starts_with($R[$m]['typ'], $pasuje)))) return false;
            foreach ($R as $k => $q) if ($q['w_id'] === $r) {
                $R[$k]['w_id'] = null; $z['rz'][$k] = true;
                if (!empty($d['z'])) { $przenies($k, 'ziemia'); $w['zmiana']++; }
            }
            if ($m) { $R[$m]['w_id'] = $r; $z['rz'][$m] = true; }
            return true;
        case 'wez':                                        // z szafki, stojaka, z ziemi albo od zmarłej osoby
            if (!isset($R[$r]) || $R[$r]['w_id'] !== null || $moja($r)) return false;
            $q = $R[$r];
            if ($q['miejsce'] === 'postac') {
                $sp = $db->prepare("SELECT x, y FROM wyprawy_postacie WHERE id=? AND stan='martwa'");
                $sp->execute([$q['postac_id']]);
                $c = $sp->fetch(PDO::FETCH_ASSOC);
                if (!$c || hypot((float) $c['x'] - $p['x'], (float) $c['y'] - $p['y']) > 15) return false;
            } elseif ($q['miejsce'] === 'ziemia') { if (hypot((float) $q['x'] - $p['x'], (float) $q['y'] - $p['y']) > 15) return false; }
            elseif (!$statek || ($q['miejsce'] === 'szafka' && !$dostep($q['szafka'] ?? null))) return false;
            $przenies($r, 'postac', $ja);
            if (wyprawa_waga($p, $R) > wyprawa_udzwig($p) + 0.01) { $przenies($r, $q['miejsce'], $q['postac_id']); $R[$r]['x'] = $q['x']; $R[$r]['y'] = $q['y']; return false; }
            if ($q['miejsce'] === 'postac') wyprawa_oprozniona((int) $q['postac_id'], $R);
            $w['zmiana']++;
            return true;
        case 'odloz':                                      // gdzie: szafka, stojak albo ziemia
            $g = (string) ($d['gdzie'] ?? '');
            if (!$moja($r) || $R[$r]['w_id'] !== null || !in_array($g, ['szafka', 'stojak', 'ziemia'], true) || ($g !== 'ziemia' && !$statek)) return false;
            if (!$statek && wyprawa_zbroja($R[$r]['typ']) && in_array($r, $s['stroj'], true)) return false;      // zbroję zdejmuje się na statku
            if ($g === 'stojak' && ($R[$r]['energia'] === null || count(array_filter($R, fn($q) => $q['miejsce'] === 'stojak')) >= WYPRAWY_STOJAK)) return false;
            $przenies($r, $g);
            if ($g === 'stojak') $R[$r]['od_utc'] = gmdate('Y-m-d H:i:s');
            $w['zmiana']++;
            return true;
        case 'uklad':                                      // l: [[rzecz, szafka, kratka, obrót], …]: gdzie leżą rzeczy w szafkach (SQL 083)
            if (!$statek || !is_array($d['l'] ?? null)) return false;
            $byl = false;
            foreach (array_slice($d['l'], 0, 120) as $e) {
                if (!is_array($e) || count($e) < 3) continue;
                $k = (int) $e[0]; $nr = (int) $e[1]; $poz = (int) $e[2];
                if (!isset($R[$k]) || !array_key_exists('szafka', $R[$k]) || $R[$k]['miejsce'] !== 'szafka' || $R[$k]['w_id'] !== null || $nr < 1 || $nr > 12 || $poz < 0 || $poz >= WYPRAWY_KRATKI) continue;
                if (!$dostep($R[$k]['szafka']) || !$dostep($nr)) continue;
                $R[$k]['szafka'] = $nr; $R[$k]['poz'] = $poz; $R[$k]['obr'] = empty($e[3]) ? 0 : 1; $z['rz'][$k] = true; $byl = true;
            }
            if ($byl) $w['zmiana']++;
            return true;                                   // pominięte wpisy (cudza zamknięta szafka) nie cofają całej gry: bez pełnego wczytania w kółko
        case 'zamek':                                      // nr: szafka, zamek: otwarta, klucz albo szyfr (4 cyfry). Tylko właściciel albo MG
            $nr = (int) ($d['nr'] ?? 0); $s = wyprawa_szafki($w)[$nr] ?? null; $zm = (string) ($d['zamek'] ?? '');
            if (!$s || ($s['postac_id'] !== $ja && ($z['u']['rola'] ?? '') !== 'mg') || !in_array($zm, ['otwarta', 'klucz', 'szyfr'], true)) return false;
            $kod = $zm === 'szyfr' ? (string) ($d['szyfr'] ?? '') : null;
            if ($zm === 'szyfr' && !preg_match('/^\d{4}$/', $kod)) return false;
            $db->prepare('UPDATE wyprawy_szafki SET zamek=?, szyfr=? WHERE wyprawa_id=? AND nr=?')->execute([$zm, $kod, $w['id'], $nr]);
            wyprawa_szafki($w, true); $w['zmiana']++;
            return true;
        case 'osadz':                                      // kr: kryształ z torby albo 0 (samo wyjęcie); stary wraca do torby
            $i = (int) ($d['i'] ?? -1);
            if (!$moja($r) || !is_array($R[$r]['krysztaly']) || $i < 0 || $i >= count($R[$r]['krysztaly'])) return false;
            $k = empty($d['kr']) ? null : wyprawa_krysztal($d['kr']);
            if (!empty($d['kr']) && (!$k || !in_array($k['kolor'], WYPRAWY_RZECZY[$R[$r]['typ']]['dziala'], true) || !wyprawa_z_torby($s, $k))) return false;
            if ($R[$r]['krysztaly'][$i]) $s['krysztaly'][] = $R[$r]['krysztaly'][$i];
            $R[$r]['krysztaly'][$i] = $k; $z['rz'][$r] = true;
            return true;
        case 'pancerz':
            $k = (string) ($d['k'] ?? ''); $i = (int) ($d['i'] ?? -1); $ile = WYPRAWY_WZMOCNIENIA[$k] ?? 0;
            $sch = wyprawa_schowek($w);                  // czego nie ma w plecaku, to ze schowka
            if (!$ile || !$statek || !array_key_exists($i, $s['pancerz']) || $s['pancerz'][$i] || $s[$k] + ($sch[$k] ?? 0) < $ile) return false;
            $moje = min($s[$k], $ile); $s[$k] -= $moje; $s['pancerz'][$i] = $k;
            if ($ile > $moje) { $sch[$k] -= $ile - $moje; $w['schowek'] = json_encode($sch); $w['zmiana']++; }
            return true;
        case 'schowek':                                    // k: skoraD, skoraR, plyty albo krysztal (wtedy kr); n > 0 odkłada, n < 0 bierze
            $k = (string) ($d['k'] ?? ''); $n = (int) ($d['n'] ?? 0); $sch = wyprawa_schowek($w);
            if (!$sch || !$statek || !$n || abs($n) > 999) return false;
            if ($k === 'krysztal') {
                $kr = wyprawa_krysztal($d['kr'] ?? null);
                if (!$kr || ($n > 0 ? !wyprawa_z_torby($s, $kr) : !wyprawa_z_torby($sch, $kr))) return false;
                if ($n > 0) $sch['krysztaly'][] = $kr; else $s['krysztaly'][] = $kr;
                if ($n < 0 && wyprawa_waga($p, $R) > wyprawa_udzwig($p) + 0.01) { wyprawa_z_torby($s, $kr); return false; }
            } else {
                if (!isset(WYPRAWY_WZMOCNIENIA[$k]) || ($n > 0 ? $s[$k] < $n : $sch[$k] < -$n)) return false;
                $s[$k] -= $n; $sch[$k] += $n;
                if ($n < 0 && wyprawa_waga($p, $R) > wyprawa_udzwig($p) + 0.01) { $s[$k] += $n; return false; }
            }
            $w['schowek'] = json_encode($sch); $w['zmiana']++;
            return true;
        case 'ubierz':                                     // l: części z plecaka, a przy statku także z szafek. Zdjęta wraca przy statku do szafki
        case 'zdejmij':                                    // l: miejsca na ciele
            $kopia = [$R, $s];
            foreach (array_slice(is_array($d['l'] ?? null) ? $d['l'] : [], 0, 11) as $co) {
                if ($typ === 'ubierz') {
                    $co = (int) $co; $u = isset($R[$co]) ? wyprawa_ubranie($R[$co]['typ']) : null;
                    if (!$u || (!$moja($co) && !($statek && $R[$co]['miejsce'] === 'szafka'))) { [$R, $s] = $kopia; return false; }
                    if ($R[$co]['typ'] === 'isb_napiersnik' && !wyprawa_mundur_isb($p)) { [$R, $s] = $kopia; return false; }
                    if (!$statek && wyprawa_zbroja($R[$co]['typ'])) { [$R, $s] = $kopia; return false; }      // zbroję zakłada się tylko na statku
                    $miejsca = $u[1];
                } else { if (!isset(WYPRAWY_CIALO[(string) $co])) continue; $miejsca = [(string) $co]; }
                $stare = array_unique(array_filter(array_map(fn($m) => (int) ($s['stroj'][$m] ?? 0), $miejsca)));
                foreach ($stare as $stara) if (!$statek && isset($R[$stara]) && wyprawa_zbroja($R[$stara]['typ'])) { [$R, $s] = $kopia; return false; }      // i tylko tam zdejmuje
                foreach ($stare as $stara) {             // jedna rzecz może zajmować kilka miejsc: schodzi ze wszystkich
                    foreach (array_keys(WYPRAWY_CIALO) as $m) if (($s['stroj'][$m] ?? 0) === $stara) unset($s['stroj'][$m]);
                    if ($moja($stara) && $statek && ($typ === 'zdejmij' || $stara !== $co)) $przenies($stara, 'szafka');
                }
                if ($typ === 'ubierz') { if (!$moja($co)) $przenies($co, 'postac', $ja); foreach ($miejsca as $m) $s['stroj'][$m] = $co; }
            }
            if (wyprawa_waga($p, $R) > wyprawa_udzwig($p) + 0.01) { [$R, $s] = $kopia; return false; }
            if ($typ === 'ubierz') unset($s['stroj']['wlasny']);
            $s['wzm'] = wyprawa_wzm($s, $R);
            $w['zmiana']++;
            return true;
        case 'ulepsz':                                     // r: część zbroi, m: miejsce na niej („barki:l”, „gora”), k: materiał. Jedna sztuka, na stałe; najpierw z plecaka, potem ze schowka
            $k = (string) ($d['k'] ?? ''); $m = (string) ($d['m'] ?? ''); $sch = wyprawa_schowek($w);
            if (!$statek || !isset(WYPRAWY_SILA[$k], $R[$r]) || !array_key_exists('ulepszenia', $R[$r]) || !wyprawa_zbroja($R[$r]['typ']) || !($moja($r) || $R[$r]['miejsce'] === 'szafka')) return false;
            [$mi, $b] = explode(':', $m, 2) + [1 => ''];
            if (!in_array($mi, wyprawa_ubranie($R[$r]['typ'])[1], true) || (in_array($mi, WYPRAWY_PARZYSTE, true) ? !in_array($b, ['l', 'p'], true) : $b !== '')) return false;
            $ul = (array) (json_decode((string) ($R[$r]['ulepszenia'] ?? ''), true) ?: []);
            if (isset($ul[$m]) || $s[$k] + ($sch[$k] ?? 0) < 1) return false;
            if ($s[$k] > 0) $s[$k]--; else { $sch[$k]--; $w['schowek'] = json_encode($sch); }
            $ul[$m] = $k; $R[$r]['ulepszenia'] = json_encode($ul); $z['ul'][$r] = true;
            $s['wzm'] = wyprawa_wzm($s, $R);
            $w['zmiana']++;
            return true;
        case 'uchwyt':                                     // broń w ręku, przy pasie i odłożony karabin: numery własnych rzeczy albo 0
            $u = [];
            foreach (['reka', 'pas', 'bylo'] as $k) { $n = (int) ($d[$k] ?? 0); if ($n && !$moja($n)) return false; $u[$k] = $n; }
            $s['uchwyt'] = $u;
            return true;
        case 'plecak':                                     // z: 1 = plecak zdjęty (przy statku leży w szafie, w terenie na ziemi), 0 = znów na plecach
            if (!empty($d['z'])) $s['zdjety'] = $statek ? 'statek' : [(float) ($p['x'] ?? 0), (float) ($p['y'] ?? 0)];
            else unset($s['zdjety']);
            return true;
        case 'wlasny':                                     // w: 1 = postać pokazuje własny strój zamiast części zestawów
            if (!empty($d['w'])) $s['stroj']['wlasny'] = 1; else unset($s['stroj']['wlasny']);
            return true;
        case 'statek':                                     // leczenie kosztuje rację; bez racji tylko do połowy progu
            if (!$statek) return false;
            if ($w['jedzenie'] > 0) { $w['jedzenie']--; $p['rany'] = 0; $p['krytyczne'] = 0; $w['zmiana']++; }
            else $p['rany'] = min((int) $p['rany'], (int) ceil(wyprawa_prog($p['karta'], $s) / 2));
            return true;
        case 'apteczka':                                   // medpakiety ze statku, w ręku najwyżej trzy
            if (!$statek || $w['medpakiety'] < 1 || $s['medpakiety'] >= 3) return false;
            $w['medpakiety']--; $s['medpakiety']++; $w['zmiana']++;
            return true;
        case 'racje':
            $k = wyprawa_krysztal($d['kr'] ?? null);
            if (!$k || !$statek || !wyprawa_z_torby($s, $k)) return false;
            $w['jedzenie'] = min(9999, $w['jedzenie'] + 2 * $k['j']); $w['zmiana']++;
            return true;
        case 'przekaz':                                    // k: szturmowiec, r: rzecz albo 0 (torba, tyle, ile uniesie)
        case 'odbierz':                                    // to samo w drugą stronę; torbę oddaje całą
            $q = $db->prepare("SELECT * FROM wyprawy_postacie WHERE id=? AND wyprawa_id=? AND login IS NULL AND stan='zywa' FOR UPDATE");
            $q->execute([(int) ($d['k'] ?? 0), $w['id']]);
            $c = $q->fetch(PDO::FETCH_ASSOC);
            if (!$c || !wyprawa_tragarz($c = wyprawa_rozpakuj($c))) return false;
            $kto = (int) $c['id']; $daje = $typ === 'przekaz';
            if ($r) {
                if (!isset($R[$r]) || $R[$r]['w_id'] !== null || $R[$r]['postac_id'] !== ($daje ? $ja : $kto)) return false;
                $przenies($r, 'postac', $daje ? $kto : $ja);
                $n = $daje ? $c : $p;
                if (wyprawa_waga($n, $R) > wyprawa_udzwig($n) + 0.01) { $przenies($r, 'postac', $daje ? $ja : $kto); return false; }
            } else {
                $t = $c['plecak']; $wolne = wyprawa_udzwig($c) - wyprawa_waga($c, $R) + 0.01;
                if ($daje) {                                // ta sama kolejność co w js/rdzen/misje/ladunek.js; l: 1 = same łupy, bez kryształów
                    while (empty($d['l']) && $s['krysztaly'] && $wolne >= WYPRAWY_WAGI['krysztal']) { $t['krysztaly'][] = array_shift($s['krysztaly']); $wolne -= WYPRAWY_WAGI['krysztal']; }
                    foreach (['skoraD', 'skoraR', 'plyty'] as $k) while ($s[$k] > 0 && $wolne >= WYPRAWY_WAGI[$k]) { $s[$k]--; $t[$k]++; $wolne -= WYPRAWY_WAGI[$k]; }
                } else {
                    $s['krysztaly'] = array_merge($s['krysztaly'], $t['krysztaly']); $t['krysztaly'] = [];
                    foreach (['skoraD', 'skoraR', 'plyty', 'medpakiety'] as $k) { $s[$k] += (int) $t[$k]; $t[$k] = 0; }
                }
                $db->prepare('UPDATE wyprawy_postacie SET plecak=? WHERE id=?')->execute([json_encode($t), $kto]);
            }
            $w['zmiana']++;
            return true;
        case 'dowodca':                                    // id: postać gracza, która od teraz rozdziela eskortę; 0 = kurier. Mianuje MG albo obecny dowódca (SQL 082)
            if (!array_key_exists('dowodca', $w)) return false;
            if (($z['u']['rola'] ?? '') !== 'mg' && (int) ($w['dowodca'] ?? 0) !== $ja) return false;
            $nowy = (int) ($d['id'] ?? 0);
            if ($nowy) { $q = $db->prepare("SELECT 1 FROM wyprawy_postacie WHERE id=? AND wyprawa_id=? AND login IS NOT NULL AND stan='zywa'"); $q->execute([$nowy, $w['id']]); if (!$q->fetchColumn()) return false; }
            $w['dowodca'] = $nowy ?: null; $w['zmiana']++;
            $db->prepare('UPDATE wyprawy SET dowodca=? WHERE id=?')->execute([$w['dowodca'], $w['id']]);
            return true;
        case 'przydziel':                                  // k: kompan, do: postać gracza, przy której idzie, 0 = pilnuje statku. Tylko dowódca albo MG (SQL 082)
            if (!array_key_exists('dowodca', $w) || (($z['u']['rola'] ?? '') !== 'mg' && (int) ($w['dowodca'] ?? 0) !== $ja)) return false;
            $k = (int) ($d['k'] ?? 0); $do = (int) ($d['do'] ?? 0);
            if ($do) { $q = $db->prepare("SELECT 1 FROM wyprawy_postacie WHERE id=? AND wyprawa_id=? AND login IS NOT NULL AND stan='zywa'"); $q->execute([$do, $w['id']]); if (!$q->fetchColumn()) return false; }
            $q = $db->prepare("SELECT 1 FROM wyprawy_postacie WHERE id=? AND wyprawa_id=? AND login IS NULL AND stan='zywa'"); $q->execute([$k, $w['id']]); if (!$q->fetchColumn()) return false;
            $db->prepare('UPDATE wyprawy_postacie SET przy=? WHERE id=?')->execute([$do, $k]);
            $w['zmiana']++;
            return true;
        case 'lot':                                        // sx, sy: nowe miejsce statku; zostaje: kurier leci sam. Kto stoi przy statku, leci z nim
        case 'wezwij':                                     // kurier przylatuje do obozu, chyba że ktoś inny jest właśnie przy statku
        case 'przylec':                                    // premium „Leć do mnie”: to samo, ale bez obozu
            if ($typ === 'przylec' && !wyprawa_ma_przylot($z['u'])) return false;
            if (!is_numeric($d['sx'] ?? null) || !is_numeric($d['sy'] ?? null) || abs((float) $d['sx']) > 1e9 || abs((float) $d['sy']) > 1e9) return false;
            $nx = (float) $d['sx']; $ny = (float) $d['sy'];
            $przy = "wyprawa_id=? AND stan='zywa' AND login IS NOT NULL AND id<>? AND x IS NOT NULL AND ABS(x - ?) <= 16 AND ABS(y - ?) <= 16";
            if ($typ !== 'lot') {
                if ($p['x'] === null || hypot($nx - $p['x'], $ny - $p['y']) > 400) return false;
                // Blokuje tylko ktoś, kto gra teraz (zapis co 20 s); postać zostawiona na pokładzie przez kogoś, kto wyszedł z gry, nie trzyma statku.
                $q = $db->prepare("SELECT 1 FROM wyprawy_postacie WHERE $przy AND zapisano_utc > UTC_TIMESTAMP() - INTERVAL 60 SECOND LIMIT 1");
                $q->execute([$w['id'], $ja, $sx, $sy]);
                if ($q->fetchColumn()) return false;
            } else {
                if (!$statek) return false;
                if (empty($d['zostaje'])) {
                    $p['x'] = $nx + 8; $p['y'] = $ny + 11;
                    $db->prepare("UPDATE wyprawy_postacie SET x=?, y=? WHERE $przy")->execute([$p['x'], $p['y'], $w['id'], $ja, $sx, $sy]);
                }
            }
            $w['stat_x'] = $nx; $w['stat_y'] = $ny; $w['zmiana']++;
            $db->prepare('UPDATE wyprawy SET stat_x=?, stat_y=? WHERE id=?')->execute([$nx, $ny, $w['id']]);
            return true;
        case 'upadek':
            $p['krytyczne'] = min(20, (int) $p['krytyczne'] + 1);
            if ($s['medpakiety'] > 0) $s['medpakiety']--;
            return true;
        case 'smierc':
            $p['stan'] = 'martwa'; $p['przyczyna'] = mb_substr(trim((string) ($d['przez'] ?? '')), 0, 80); $w['zmiana']++;
            return true;
        case 'cialo':                                      // torba zmarłej osoby; jej sprzęt bierze się zdarzeniami „wez”
            $q = $db->prepare("SELECT * FROM wyprawy_postacie WHERE id=? AND wyprawa_id=? AND stan='martwa'");
            $q->execute([(int) ($d['id'] ?? 0), $w['id']]);
            $c = $q->fetch(PDO::FETCH_ASSOC);
            if (!$c || hypot((float) $c['x'] - $p['x'], (float) $c['y'] - $p['y']) > 15) return false;
            $c = wyprawa_rozpakuj($c); $t = $c['plecak'];
            $s['krysztaly'] = array_merge($s['krysztaly'], $t['krysztaly']);
            foreach (['skoraD', 'skoraR', 'plyty', 'medpakiety'] as $k) $s[$k] += (int) $t[$k];
            $db->prepare('UPDATE wyprawy_postacie SET plecak=? WHERE id=?')->execute([json_encode(['pancerz' => $t['pancerz'], 'stroj' => $t['stroj']] + WYPRAWY_PLECAK), $c['id']]);
            wyprawa_oprozniona((int) $c['id'], $R); $w['zmiana']++;
            return true;
    }
    return false;
}

function wyprawa_udzwig(array $p): float { return 35 + 3 * ($p['karta']['cechy']['krzepa'] - 2); }

// Zmarła osoba bez sprzętu i torby znika z listy ciał.
function wyprawa_oprozniona(int $id, array $R): void
{
    foreach ($R as $r) if ($r['postac_id'] === $id) return;
    $db = polaczenie_bazy();
    $q = $db->prepare('SELECT plecak FROM wyprawy_postacie WHERE id=?');
    $q->execute([$id]);
    $s = json_decode((string) $q->fetchColumn(), true) + WYPRAWY_PLECAK;
    if (wyprawa_torba_pusta($s)) $db->prepare("UPDATE wyprawy_postacie SET stan='pusta' WHERE id=?")->execute([$id]);
}

function wyprawa_zapis(array $u, array $we): never
{
    $o = wyprawa_transakcja(function (PDO $db) use ($u, $we): array {
        $q = $db->prepare('SELECT wyprawa_id FROM wyprawy_postacie WHERE id=? AND login=?');
        $q->execute([(int) ($we['postac'] ?? 0), (string) $u['login']]);
        $wid = (int) $q->fetchColumn();
        if (!$wid) blad('To nie jest twoja postać.', 403);
        $w = wyprawa_wiersz($wid, $u, true);               // zawsze najpierw wyprawa, potem postać: bez zakleszczeń
        $q = $db->prepare('SELECT * FROM wyprawy_postacie WHERE id=? FOR UPDATE');
        $q->execute([(int) $we['postac']]);
        $p = wyprawa_rozpakuj($q->fetch(PDO::FETCH_ASSOC));
        if ($p['zeton'] === null || !hash_equals($p['zeton'], (string) ($we['zeton'] ?? ''))) blad('Ta postać jest otwarta w innej karcie. Tu nic się już nie zapisze.', 409);
        foreach (['jedzenie', 'medpakiety', 'zmiana'] as $k) $w[$k] = (int) $w[$k];
        foreach (['x', 'y'] as $k) $p[$k] = $p[$k] === null ? null : (float) $p[$k];
        $R = wyprawa_rzeczy($wid);
        $sekund = max(0, time() - czas_z_utc($p['zapisano_utc']));
        // Przeglądarka, która nie wie jeszcze o lądowaniu (orb), nie może zapisać miejsca sprzed niego.
        $z = ['orbita' => !empty($w['orbita']) || !empty($we['orb']), 'rz' => [], 'sekund' => $sekund, 'droga' => 80 + 15 * $sekund, 'u' => $u];
        $lupy = 6 + intdiv($sekund, 2);                    // łup nie szybciej, niż da się go zebrać, z zapasem na spóźnione żądania
        $bylo = $p['stan']; $odrzucone = [];
        foreach (array_slice(is_array($we['zdarzenia'] ?? null) ? $we['zdarzenia'] : [], 0, 100) as $e) {
            if (!is_array($e) || !isset($e[0], $e[1])) continue;
            $nr = (int) $e[0];
            if ($nr <= (int) $p['ostatnie']) continue;     // już przyjęte: powtórzone żądanie
            $p['ostatnie'] = $nr;
            $lup = in_array($e[1], ['wydobycie', 'skora'], true);
            if (($lup && --$lupy < 0) || !wyprawa_zdarzenie($p, $w, $R, $z, (string) $e[1], is_array($e[2] ?? null) ? $e[2] : [])) $odrzucone[] = $nr;
        }
        if ($p['stan'] === 'zywa') {                       // stan po zdarzeniach z tej samej paczki
            $x = $we['x'] ?? null; $y = $we['y'] ?? null;
            if ($z['orbita']) { /* statek krąży, miejsca na ziemi nie ma */ }
            elseif (is_numeric($x) && is_numeric($y) && abs((float) $x) < 1e9 && abs((float) $y) < 1e9 && ($p['x'] === null || hypot($x - $p['x'], $y - $p['y']) <= $z['droga'])) { $p['x'] = (float) $x; $p['y'] = (float) $y; }
            elseif (is_numeric($x) && is_numeric($y) && hypot($x - $p['x'], $y - $p['y']) > 300) $miejsce = [$p['x'], $p['y']];      // statek odleciał z tą postacią
            if (isset($we['rany'])) $p['rany'] = max(0, min(wyprawa_prog($p['karta'], $p['plecak']), (int) $we['rany']));
        }
        $umarla = $bylo === 'zywa' && $p['stan'] === 'martwa';
        $db->prepare('UPDATE wyprawy_postacie SET stan=?, rany=?, krytyczne=?, x=?, y=?, plecak=?, ostatnie=?, przyczyna=?, zapisano_utc=UTC_TIMESTAMP()' . ($umarla ? ', zmarla_utc=UTC_TIMESTAMP()' : '') . ' WHERE id=?')
            ->execute([$p['stan'], $p['rany'], $p['krytyczne'], $p['x'], $p['y'], json_encode($p['plecak']), $p['ostatnie'], $p['przyczyna'], $p['id']]);
        $q = $db->prepare('UPDATE wyprawy_rzeczy SET miejsce=?, postac_id=?, w_id=?, x=?, y=?, energia=?, krysztaly=?, od_utc=? WHERE id=?');
        foreach (array_keys($z['rz']) as $id) { $r = $R[$id]; $q->execute([$r['miejsce'], $r['postac_id'], $r['w_id'], $r['x'], $r['y'], $r['energia'], $r['krysztaly'] === null ? null : json_encode($r['krysztaly']), $r['od_utc'], $id]); }
        if ($z['rz'] && array_key_exists('szafka', $R[array_key_first($z['rz'])])) { $q = $db->prepare('UPDATE wyprawy_rzeczy SET szafka=?, poz=?, obr=? WHERE id=?'); foreach (array_keys($z['rz']) as $id) $q->execute([$R[$id]['szafka'], $R[$id]['poz'], $R[$id]['obr'], $id]); }      // SQL 083
        if (!empty($z['ul'])) { $q = $db->prepare('UPDATE wyprawy_rzeczy SET ulepszenia=? WHERE id=?'); foreach (array_keys($z['ul']) as $id) $q->execute([$R[$id]['ulepszenia'], $id]); }      // SQL 079
        $db->prepare('UPDATE wyprawy SET jedzenie=?, medpakiety=?, zmiana=? WHERE id=?')->execute([$w['jedzenie'], $w['medpakiety'], $w['zmiana'], $w['id']]);
        if (array_key_exists('schowek', $w)) $db->prepare('UPDATE wyprawy SET schowek=? WHERE id=?')->execute([$w['schowek'], $w['id']]);
        if ($p['stan'] === 'zywa' && !$z['orbita'] && $p['x'] !== null) wyprawa_slad_zapisz((int) $w['id'], (int) $p['id'], $we['slad'] ?? null, $p['x'], $p['y']);
        $o = ['ostatnie' => (int) $p['ostatnie'], 'gracze' => wyprawa_gracze((int) $w['id'], (int) $p['id']), 'teraz' => (int) round(microtime(true) * 1000)];
        if ($p['stan'] === 'zywa') $o += wyprawa_dane($w, $p, $R, $we['dane'] ?? null);
        if (isset($miejsce)) $o['miejsce'] = $miejsce;
        if ($odrzucone) $o['odrzucone'] = $odrzucone;
        $pelny = $odrzucone || !empty($we['pelny']);
        if ($pelny && $p['stan'] === 'zywa') $o['postac'] = wyprawa_postac_widok($p, $R);
        if ($pelny || (int) ($we['w'] ?? 0) !== $w['zmiana']) $o['swiat'] = wyprawa_swiat($w, $R);
        return $o;
    });
    odpowiedz($o);
}

// ---------- Lista dla aplikacji „Wyprawa” ----------

function wyprawy_lista(array $u): never
{
    $mg = ($u['rola'] ?? '') === 'mg'; $login = (string) $u['login'];
    $db = polaczenie_bazy();
    $q = $db->prepare('SELECT * FROM wyprawy' . ($mg ? '' : " WHERE stan<>'zamknieta'") . ' ORDER BY id DESC LIMIT 30');
    $q->execute();
    $l = [];                                               // gracz widzi też wyprawę, która nie ma jeszcze planety; wejść na nią nie może (wyprawa_wiersz)
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $w) $l[(int) $w['id']] = ['id' => (int) $w['id'], 'tytul' => $w['nazwa'], 'stan' => $w['stan'], 'swiat' => (string) $w['planeta_nazwa'], 'ma_planete' => $w['ziarno'] !== null, 'eskorta' => !empty($w['eskorta']), 'orbita' => !empty($w['orbita']),
        'jedzenie' => (int) $w['jedzenie'], 'medpakiety' => (int) $w['medpakiety'], 'zaloga' => []];
    foreach (wyprawa_zaproszeni(array_keys($l)) as $wid => $loginy) {
        if (in_array($login, $loginy, true)) $l[$wid]['zaproszony'] = true;
        if ($mg) $l[$wid]['zaproszeni'] = $loginy;
    }
    if ($l) {
        $q = $db->query('SELECT * FROM wyprawy_postacie WHERE wyprawa_id IN (' . implode(',', array_keys($l)) . ') ORDER BY login IS NULL, id');
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $p) {
            $p = wyprawa_rozpakuj($p);
            $l[(int) $p['wyprawa_id']]['zaloga'][] = ['imie' => $p['imie'], 'kariera' => $p['karta']['kariera'], 'gatunek' => $p['karta']['gatunek'], 'stan' => $p['stan'], 'kompan' => $p['login'] === null, 'moja' => $p['login'] === $login,
                'rany' => (int) $p['rany'], 'prog' => wyprawa_prog($p['karta'], $p['plecak']), 'krytyczne' => (int) $p['krytyczne'], 'przyczyna' => (string) $p['przyczyna'], 'czas' => czas_z_utc($p['zmarla_utc'] ?? $p['zapisano_utc'])] + ($mg && $p['login'] !== null ? ['gracz' => $p['login']] : []);
        }
    }
    $o = ['wyprawy' => array_values($l), 'mg' => $mg];
    if ($mg) $o['eskorta_baza'] = wyprawy_eskorta_dostepna();
    if ($mg) {
        $o['premium_baza'] = wyprawy_premium_dostepne();
        $maja = $o['premium_baza'] ? $db->query('SELECT login FROM wyprawy_premium WHERE przylot=1')->fetchAll(PDO::FETCH_COLUMN) : [];
        $o['konta'] = array_map(fn($k) => ['login' => (string) $k['login'], 'postac' => (string) ($k['postac'] ?? ''), 'mg' => ($k['rola'] ?? '') === 'mg', 'przylot' => in_array((string) $k['login'], $maja, true)], array_values(uzytkownicy()));
    }
    $p = wyprawa_moja($login);
    if ($p) $o['moja'] = ['imie' => $p['imie'], 'wyprawa' => (int) $p['wyprawa_id'], 'karta' => $p['karta'], 'wyglad' => $p['wyglad']];
    odpowiedz($o);
}

function obsluz_wyprawy(string $akcja, bool $post): void
{
    if (!in_array($akcja, ['wyprawy', 'wyprawa_postac', 'wyprawa_wejscie', 'wyprawa_przejmij', 'wyprawa_zapis', 'wyprawa_nowa', 'wyprawa_mg', 'wyprawa_ladowisko', 'wyprawa_orbita', 'wyprawa_laduj', 'wyprawa_werbunek', 'wyprawa_zapros', 'wyprawa_premium', 'wyprawa_usun'], true)) return;
    $u = wymagaj_logowania();
    if (!wyprawy_dostepne()) {
        if ($akcja === 'wyprawy') odpowiedz(['wyprawy' => [], 'mg' => false, 'brak_bazy' => ($u['rola'] ?? '') === 'mg']);
        blad('Wyprawy ruszą po aktualizacji bazy (SQL 072).', 503);
    }
    if ($akcja === 'wyprawy') wyprawy_lista($u);
    if (!$post) blad('Zła metoda.', 405);
    $we = wejscie();
    $id = (int) ($we['id'] ?? 0);
    if ($akcja === 'wyprawa_postac') wyprawa_postac_zapisz($u, $we);
    if ($akcja === 'wyprawa_wejscie') wyprawa_wejscie($u, $id);
    if ($akcja === 'wyprawa_przejmij') wyprawa_przejmij($u, $id, (int) ($we['kompan'] ?? 0));
    if ($akcja === 'wyprawa_zapis') wyprawa_zapis($u, $we);
    if ($akcja === 'wyprawa_orbita') wyprawa_orbita($u, $we, $id);

    wymagaj_mg();
    $db = polaczenie_bazy();
    if ($akcja === 'wyprawa_nowa') {
        $nazwa = mb_substr(trim((string) ($we['nazwa'] ?? '')), 0, 80);
        if ($nazwa === '') blad('Podaj nazwę wyprawy.');
        if (!empty($we['eskorta']) && !wyprawy_eskorta_dostepna()) blad('Eskorta szturmowców ruszy po aktualizacji bazy (SQL 075).', 503);
        $db->prepare('INSERT INTO wyprawy (nazwa, utworzyl_login, utworzono_utc) VALUES (?,?,UTC_TIMESTAMP())')->execute([$nazwa, (string) $u['login']]);
        $nowa = (int) $db->lastInsertId();
        if (!empty($we['eskorta'])) $db->prepare('UPDATE wyprawy SET eskorta=1 WHERE id=?')->execute([$nowa]);
        odpowiedz(['id' => $nowa]);
    }
    if ($akcja === 'wyprawa_zapros') wyprawa_zapros($u, $we, $id);
    if ($akcja === 'wyprawa_premium') {
        if (!wyprawy_premium_dostepne()) blad('„Leć do mnie” ruszy po aktualizacji bazy (SQL 077).', 503);
        $login = null;
        foreach (uzytkownicy() as $k) if ((string) $k['login'] === (string) ($we['login'] ?? '')) $login = (string) $k['login'];
        if ($login === null) blad('Nie ma takiego konta.', 404);
        $db->prepare('INSERT INTO wyprawy_premium (login, przylot, zmieniono_utc) VALUES (?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE przylot=VALUES(przylot), zmieniono_utc=UTC_TIMESTAMP()')->execute([$login, empty($we['przylot']) ? 0 : 1]);
        odpowiedz(['ok' => true]);
    }
    if ($akcja === 'wyprawa_usun') wyprawa_usun($u, $id);
    if ($akcja === 'wyprawa_laduj') wyprawa_laduj($u, $we, $id);
    if ($akcja === 'wyprawa_ladowisko') {
        $z = $we['ziarno'] ?? null; $x = $we['x'] ?? null; $y = $we['y'] ?? null; $przes = $we['przes'] ?? 0;
        if (!is_int($z) || $z < 0 || $z > 4294967295) blad('Złe ziarno planety.');
        foreach ([$x, $y, $przes] as $v) if (!is_numeric($v) || !is_finite((float) $v) || abs((float) $v) > 1e9) blad('Złe współrzędne lądowiska.');
        wyprawa_transakcja(function (PDO $db) use ($u, $we, $id, $z, $x, $y, $przes) {
            $w = wyprawa_wiersz($id, $u, true);
            if ($w['ziarno'] !== null) return;             // planety nie da się podmienić pod nogami ekipy
            $db->prepare("UPDATE wyprawy SET ziarno=?, lad_x=?, lad_y=?, doba_przes=?, planeta_nazwa=?, stan='otwarta' WHERE id=?")
                ->execute([$z, (float) $x, (float) $y, (float) $przes, mb_substr((string) ($we['nazwa'] ?? ''), 0, 80), $id]);
            if (wyprawy_orbita_dostepna()) $db->prepare('UPDATE wyprawy SET orbita=1 WHERE id=?')->execute([$id]);
            wyprawa_napelnij_szafki($db, $id);
            if (!wyprawa_dodaj_zaloge($db, $id, $we['zaloga'] ?? null)) blad('Nie udało się dobrać załogi.');
        });
        odpowiedz(['ok' => true]);
    }
    if ($akcja === 'wyprawa_werbunek') {
        $ile = wyprawa_transakcja(function (PDO $db) use ($u, $we, $id): int {
            $w = wyprawa_wiersz($id, $u, true);
            if ($w['ziarno'] === null) blad('Najpierw wybierz planetę.', 409);
            $ile = wyprawa_dodaj_zaloge($db, $id, $we['zaloga'] ?? null);
            $db->prepare('UPDATE wyprawy SET medpakiety=GREATEST(medpakiety, 12), zmiana=zmiana+1 WHERE id=?')->execute([$id]);
            return $ile;
        });
        odpowiedz(['ile' => $ile]);
    }
    $w = wyprawa_wiersz($id, $u);
    if (isset($we['stan'])) {
        if (!in_array($we['stan'], ['otwarta', 'zamknieta'], true)) blad('Zły stan wyprawy.');
        if ($w['ziarno'] === null) blad('Najpierw wybierz planetę.', 409);
        $db->prepare('UPDATE wyprawy SET stan=? WHERE id=?')->execute([$we['stan'], $id]);
        if ($we['stan'] === 'zamknieta') wyprawa_otworz_kreator($db, $id);
    }
    if (isset($we['eskorta'])) {
        if (!wyprawy_eskorta_dostepna()) blad('Eskorta szturmowców ruszy po aktualizacji bazy (SQL 075).', 503);
        // Zmiana załogi: wolni kompani schodzą na ląd, a na ich miejsce wchodzą nowi z przeglądarki MG. Postacie graczy zostają.
        wyprawa_transakcja(function (PDO $db) use ($u, $we, $id) {
            $w = wyprawa_wiersz($id, $u, true);
            $db->prepare('UPDATE wyprawy SET eskorta=?, zmiana=zmiana+1 WHERE id=?')->execute([!empty($we['eskorta']) ? 1 : 0, $id]);
            if ($w['ziarno'] === null) return;
            $q = $db->prepare("SELECT * FROM wyprawy_postacie WHERE wyprawa_id=? AND login IS NULL AND stan='zywa'");
            $q->execute([$id]);
            $R = wyprawa_rzeczy($id);
            foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $c) {
                $c = wyprawa_rozpakuj($c);
                if (!wyprawa_torba_pusta($c['plecak']) || array_filter($R, fn($r) => $r['postac_id'] === (int) $c['id'])) blad($c['imie'] . ' niesie ładunek gracza. Niech gracz najpierw go odbierze.', 409);
            }
            $db->prepare("DELETE FROM wyprawy_postacie WHERE wyprawa_id=? AND login IS NULL AND stan='zywa'")->execute([$id]);
            if (!wyprawa_dodaj_zaloge($db, $id, $we['zaloga'] ?? null)) blad('Nie udało się dobrać załogi.');
        });
    }
    if (isset($we['jedzenie'])) $db->prepare('UPDATE wyprawy SET jedzenie=?, zmiana=zmiana+1 WHERE id=?')->execute([max(0, min(9999, (int) $we['jedzenie'])), $id]);
    odpowiedz(['ok' => true]);
}
