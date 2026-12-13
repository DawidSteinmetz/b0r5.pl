<?php
// Desant z okrętu na planetę (narzedzia/planety/MECHANIKA.md 26, migracja 126). Tylko gra właściwa.
//
//   GET  api/?a=desant_stan[&okret=…]                       okręt, planeta, hangar Sentineli i trwające desanty
//   GET  api/?a=desant_plan&okret=…&x=…&y=…                 czasy lotu do wskazanego miejsca (nic nie zapisuje)
//   POST api/?a=desant_start {okret, planeta_id, x, y}      start jednego Sentinela; kolejny to kolejny rozkaz
//   POST api/?a=desant_powrot {id}                          powrót Sentinela z powierzchni do hangaru
//   POST api/?a=desant_zastepca {okret, login}              kapitan wyznacza pierwszego oficera (pusty login: odwołuje)
//   POST api/?a=mg_desant_zakaz {planeta_id, zakaz}         (MG) rozkaz „nie desantować się na tej planecie”
//   Rozkazy oddziałów: api/desant_oddzial.php, doświadczenie drużyn: api/desant_xp.php.
//
// Sentinele są wyposażeniem hangaru (mapa_floty_jednostki.sentinel_liczba). Etap lotu zawsze wynika z czasów zapisanych
// przy starcie, więc jest ten sam dla wszystkich i nie zależy od tego, kto ma otwartą grę. x, y: metry świata gry
// z prototypu planety (x na wschód, y na południe, 0 = południk 0 i równik).

declare(strict_types=1);

require_once __DIR__ . '/desant_oddzial.php';
require_once __DIR__ . '/desant_xp.php';

const DESANT_HANGAR_S = 120;                  // wyjście z hangaru albo wejście do niego
const DESANT_PRZELOT_S = [60, 300];           // przelot po orbicie nad cel: najbliżej i na drugą stronę planety
const DESANT_ATMOSFERA_S = 180;               // wejście w atmosferę i lądowanie albo start i wznoszenie
const DESANT_OBROT = 120.0;                   // zwrotność promu do czasu dolotu (jak Lambda)
const DESANT_ODSTEP_M = 60.0;                 // najmniejsza odległość między lądowiskami
const DESANT_POGODA = 'Brak odczytu powierzchni tej planety.';
const DESANT_ZAKAZ = 'Rozkazy mówią wyraźnie: nie desantować się na tej planecie.';

function desant_dostepny(): bool
{
    static $jest = null;
    if ($jest === null) {
        try {
            $db = polaczenie_bazy();
            $db->query('SELECT ladowanie_utc, powrot_do_utc FROM desanty LIMIT 0');
            $db->query('SELECT login FROM okrety_zastepcy LIMIT 0');
            $db->query('SELECT planeta_id FROM planety_desant_zakaz LIMIT 0');
            $db->query('SELECT sentinel_liczba FROM mapa_floty_jednostki LIMIT 0');
            $jest = odkrycia_dostepne();
        } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// ---------- łańcuch dowodzenia ----------

// Okręt, na którym jest postać konta (0: na żadnym). Odczyt jest kosztowny, więc raz na żądanie dla każdego konta.
function desant_okret_postaci(array $u): int
{
    static $cache = [];
    return $cache[(string) $u['id']] ??= bitwa_na_pokladzie($u);
}

function desant_zastepca(int $okret): ?string
{
    $q = polaczenie_bazy()->prepare('SELECT login FROM okrety_zastepcy WHERE obiekt_id=?');
    $q->execute([$okret]);
    $login = $q->fetchColumn();
    return $login === false ? null : (string) $login;
}

// Kapitan jest obecny, gdy jego postać jest na pokładzie tego okrętu. Kapitan NPC albo jego brak liczy się jak nieobecność.
function desant_kapitan_obecny(int $okret): bool
{
    foreach (uzytkownicy() as $k) {
        if (($k['rola'] ?? '') !== 'mg' && wskazniki_kapitan('okret:' . $okret, $k) && desant_okret_postaci($k) === $okret) return true;
    }
    return false;
}

// Rola konta w desancie: mg, kapitan, zastepca (pierwszy oficer, gdy kapitana nie ma), zaloga (tylko patrzy) albo null.
function desant_rola(array $u, int $okret): ?string
{
    if (widocznosc_jest_mg($u)) return 'mg';
    if (wskazniki_kapitan('okret:' . $okret, $u)) return 'kapitan';
    $tu = desant_okret_postaci($u) === $okret;
    $zastepca = desant_zastepca($okret);
    if ($tu && $zastepca !== null && mb_strtolower($zastepca) === mb_strtolower((string) $u['login']) && !desant_kapitan_obecny($okret)) return 'zastepca';
    if ($tu || oddzial_porucznik_okretu($u, $okret)) return 'zaloga';
    $q = polaczenie_bazy()->prepare('SELECT 1 FROM mapa_obiekty_dostep WHERE obiekt_id=? AND LOWER(konto_login)=LOWER(?) LIMIT 1');
    $q->execute([$okret, (string) $u['login']]);
    return $q->fetchColumn() ? 'zaloga' : null;
}

function desant_wymagaj_rozkazu(array $u, int $okret): string
{
    $rola = desant_rola($u, $okret);
    if (!in_array($rola, ['mg', 'kapitan', 'zastepca'], true)) blad('Rozkaz wydaje kapitan okrętu, a pod jego nieobecność pierwszy oficer.', 403);
    return $rola;
}

// ---------- okręt, planeta, hangar ----------

// Ile Sentineli ma okręt; null: to nie jest okręt z ich hangarem.
function desant_sentinele(int $okret): ?int
{
    $q = polaczenie_bazy()->prepare('SELECT j.sentinel_liczba FROM mapa_floty_jednostki j JOIN mapa_obiekty o ON o.id=j.obiekt_id WHERE j.obiekt_id=? AND o.aktywny=1');
    $q->execute([$okret]);
    $n = $q->fetchColumn();
    return $n === false || $n === null ? null : (int) $n;
}

function desant_zakazany(int $planetaId): bool
{
    $q = polaczenie_bazy()->prepare('SELECT 1 FROM planety_desant_zakaz WHERE planeta_id=?');
    $q->execute([$planetaId]);
    return (bool) $q->fetchColumn();
}

// Planeta pod okrętem: {id, nazwa, odmowa, widok, odkrycie}. widok (jak planeta_widok): null tylko wtedy, gdy planety nie ma
// na mapie. odkrycie: wiersz planety_odkrycia albo null przy planecie z map. odmowa: powód albo null.
// Desant jest możliwy na każdej znanej planecie z powierzchnią: planeta z map bez ustawień MG dostaje teren z ziarna
// domyślnego i typu planety (jak okno okrętu), planeta gwiazdy szumu bez wpisu odkrycia dostaje go odtworzonego z gwiazdy.
function desant_planeta(int $planetaId): array
{
    $m = powierzchnia_wiersz_mapy($planetaId);
    $widok = null; $odkrycie = null;
    if ($m && uklad_z_szumu($planetaId)) {
        $odkrycie = powierzchnia_odkrycie($planetaId);
        if (!$odkrycie && odkrycia_dostepne()) {
            $n = $planetaId - UKLAD_ID_OD; $kafel = intdiv(intdiv($n, 2), 10000);
            planety_okresl(gt_gwiazda($kafel % GT_TX, intdiv($kafel, GT_TX), intdiv($n, 2) % 10000), null);
            $odkrycie = powierzchnia_odkrycie($planetaId);
        }
        if ($odkrycie) $widok = ['nazwa' => (string) $m['nazwa']] + planeta_widok($odkrycie);
    } elseif ($m) {
        $widok = powierzchnia_z_mapy($m, ...powierzchnia_mapy_ziarno($planetaId, $m));
    }
    $odmowa = match (true) {
        desant_zakazany($planetaId) => DESANT_ZAKAZ,
        $widok === null => DESANT_POGODA,
        ($widok['parametry']['v'] ?? 0) === 2 => 'Pod nami jest tylko ocean. Prom nie ma gdzie wylądować.',
        ($widok['parametry']['y'] ?? 0) === 4 => 'To gazowy olbrzym: nie ma powierzchni, prom nie ma gdzie wylądować.',
        $odkrycie !== null && $odkrycie['skan_utc'] === null => 'Najpierw potrzebny jest skan planety z orbity.',
        default => null,
    };
    return ['id' => $planetaId, 'nazwa' => (string) ($m['nazwa'] ?? ''), 'odmowa' => $odmowa, 'widok' => $widok, 'odkrycie' => $odkrycie];
}

// Czy okręt był przy planecie w chwili $t. W skoku wiersz okrętu ma jeszcze planetę startu, więc liczy się chwila odlotu.
function desant_okret_przy(int $okret, int $planetaId, int $t): bool
{
    $db = polaczenie_bazy();
    $q = $db->prepare('SELECT planeta_id' . (floty_lot_dostepny() ? ', lot_od_utc, lot_do_utc' : ', NULL AS lot_od_utc, NULL AS lot_do_utc') . ' FROM mapa_obiekty WHERE id=?');
    $q->execute([$okret]);
    $o = $q->fetch(PDO::FETCH_ASSOC);
    if (!$o || (int) $o['planeta_id'] !== $planetaId) return false;
    if ($o['lot_do_utc'] !== null && czas_z_utc($o['lot_od_utc']) <= $t) return false;
    return !desant_okret_w_skoku($okret, $t);
}

// Czy okręt był w chwili $t w nadprzestrzeni.
function desant_okret_w_skoku(int $okret, int $t): bool
{
    if (!tabela_sql_dostepna('mapa_rozkazy_skokow_jednostki')) return false;
    $q = polaczenie_bazy()->prepare("SELECT 1 FROM mapa_rozkazy_skokow_jednostki j JOIN mapa_rozkazy_skokow r ON r.id=j.rozkaz_id
        WHERE j.obiekt_id=? AND j.status='w_nadprzestrzeni' AND r.status='w_nadprzestrzeni' AND COALESCE(r.wejscie_utc, r.wydano_utc)<=? LIMIT 1");
    $q->execute([$okret, czas_utc($t)]);
    return (bool) $q->fetchColumn();
}

// Łączność okrętu z oddziałem desantu $d w chwili $t: okręt przy planecie albo gotowa baza oddziału z nadajnikiem
// dalekiego zasięgu (przekaźnik holonetu). Przez bazę łączność jest z każdego miejsca galaktyki, poza nadprzestrzenią.
function desant_lacznosc(array $d, int $t, ?bool $przy = null): bool
{
    if ($przy ?? desant_okret_przy((int) $d['okret_id'], (int) $d['planeta_id'], $t)) return true;
    return (oddzial_baza($d, $t)['gotowa'] ?? false) && !desant_okret_w_skoku((int) $d['okret_id'], $t);
}

// Powód, dla którego okręt nie może teraz wypuścić ani przyjąć promu, albo null.
function desant_okret_odmowa(array $o, int $teraz): ?string
{
    if (floty_w_skoku((int) $o['id'])) return 'Okręt jest w nadprzestrzeni. Wrota hangaru są zamknięte.';
    if (floty_lot_dostepny()) {
        $q = polaczenie_bazy()->prepare('SELECT lot_do_utc FROM mapa_obiekty WHERE id=?');
        $q->execute([(int) $o['id']]);
        if ($q->fetchColumn()) return 'Okręt jest w locie. Wrota hangaru są zamknięte.';
    }
    if (!empty($o['przelot_do_utc']) && czas_z_utc((string) $o['przelot_do_utc']) > $teraz) return 'Okręt wykonuje manewr na orbicie.';
    return $o['planeta_id'] ? null : 'Okręt nie jest na orbicie żadnej planety.';
}

// Czasy lotu (s) między okrętem na orbicie a miejscem x, y: {hangar, dolot, przelot, atmosfera, razem}.
function desant_czasy(array $o, array $widok, float $x, float $y, int $teraz): array
{
    $obwod = desant_obwod($widok);
    $cykl = astro_cykl((string) $o['planeta']);
    $podejscie = floty_podejscie_teraz($o, $teraz) ?: 'bliska';
    [$strona] = przelot_miejsce($o, $teraz) ?? [90.0];
    $kat = atm_luk_km(1.0, nad_szer((int) $o['id'], $teraz), atm_dl_pod($cykl, (float) $strona, $teraz), -$y / $obwod * 360, $x / $obwod * 360);   // promień 1, więc radiany 0…π
    $c = ['hangar' => DESANT_HANGAR_S, 'dolot' => (int) round(60 * floty_dolot_minuty($podejscie, 'bliska', DESANT_OBROT)),
        'przelot' => (int) round(DESANT_PRZELOT_S[0] + (DESANT_PRZELOT_S[1] - DESANT_PRZELOT_S[0]) * min(1.0, $kat / M_PI)), 'atmosfera' => DESANT_ATMOSFERA_S];
    return $c + ['razem' => array_sum($c)];
}

function desant_obwod(array $widok): float
{
    return powierzchnia_obwod((float) $widok['srednica'], $widok['parametry'] ?? null);      // OBW_M w prototypie
}

// Wspólna kontrola planu i startu: [okręt, planeta, x, y, czasy]. Przerywa z powodem odmowy.
function desant_sprawdz(int $okret, array $we, int $teraz): array
{
    if (desant_sentinele($okret) === null) blad('Ten okręt nie ma hangaru Sentineli.');
    $o = przelot_jednostka($okret);
    if ($powod = desant_okret_odmowa($o, $teraz) ?? nad_w_drodze($okret, $teraz)) blad($powod, 409);
    if (isset($we['planeta_id']) && (int) $we['planeta_id'] !== (int) $o['planeta_id']) blad('Okręt jest już na orbicie innej planety.', 409);
    $p = desant_planeta((int) $o['planeta_id']);
    if ($p['odmowa']) blad($p['odmowa'], 409);
    if (!is_numeric($we['x'] ?? null) || !is_numeric($we['y'] ?? null)) blad('Wskaż miejsce lądowania.');
    $x = (float) $we['x']; $y = (float) $we['y'];
    $obwod = desant_obwod($p['widok']);
    if (!is_finite($x) || !is_finite($y) || abs($x) > $obwod / 2 + 1 || abs($y) > $obwod / 4 + 1) blad('To miejsce leży poza planetą.');
    $q = polaczenie_bazy()->prepare('SELECT cel_x, cel_y FROM desanty WHERE planeta_id=? AND aktywny=1');
    $q->execute([(int) $o['planeta_id']]);
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $d) {
        $dx = abs((float) $d['cel_x'] - $x);                              // mapa zawija się na wschód i zachód
        if (hypot(min($dx, $obwod - $dx), (float) $d['cel_y'] - $y) < DESANT_ODSTEP_M) blad('Za blisko innego Sentinela. Wskaż miejsce co najmniej 60 m dalej.', 409);
    }
    return [$o, $p, $x, $y, desant_czasy($o, $p['widok'], $x, $y, $teraz)];
}

// ---------- przebieg ----------

// Powiadomienie (migracja 099) dla konta, które wysłało Sentinela. Błąd trafia tylko do dziennika.
function desant_powiadom(array $d, string $co, string $tresc): void
{
    try { patrol_powiadom((string) $d['wydal_login'], 'desant', 'Sentinel ' . (int) $d['numer'] . ' ' . $co, $tresc, (int) $d['okret_id']); }
    catch (Throwable $e) { dziennik_bledow('powiadomienie o desancie: ' . $e->getMessage()); }
}

// Domyka loty, których czas minął. Woła to też ruch flot, zanim przesunie okręty: prom, który zdążył przed odlotem,
// jest wtedy w hangarze. Jeśli okrętu nie ma już przy planecie, prom wraca na lądowisko.
function desant_domknij(): void
{
    if (!desant_dostepny()) return;
    $db = polaczenie_bazy();
    $teraz = czas_teraz();
    try { xp_rozlicz($teraz); }                                     // XP drużyn za ukończone rozkazy, przed zamknięciem powrotów
    catch (Throwable $e) { dziennik_bledow('XP drużyn: ' . $e->getMessage()); }
    $q = $db->prepare('SELECT id, okret_id, numer, planeta_id, cel_x, cel_y, wydal_login, ladowanie_utc FROM desanty WHERE aktywny=1 AND wyladowano=0 AND ladowanie_utc<=? ORDER BY ladowanie_utc, id');
    $q->execute([czas_utc($teraz)]);
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $d) {
        // Pierwsze lądowanie na odkrytej planecie trafia do katalogu (etap 3). Najpierw katalog, potem znacznik: po błędzie zapis się ponowi.
        if ($r = powierzchnia_odkrycie((int) $d['planeta_id'])) {
            $db->prepare('UPDATE planety_odkrycia SET lad_x=?, lad_y=?, lad_konto=?, lad_utc=? WHERE ziarno=? AND lad_utc IS NULL')
                ->execute([(float) $d['cel_x'], (float) $d['cel_y'], (string) $d['wydal_login'], $d['ladowanie_utc'], (int) $r['ziarno']]);
        }
        $u = $db->prepare('UPDATE desanty SET wyladowano=1 WHERE id=? AND wyladowano=0');
        $u->execute([(int) $d['id']]);
        if ($u->rowCount()) desant_powiadom($d, 'wylądował', 'Oddział wychodzi na powierzchnię i czeka na rozkazy.');
    }
    $q = $db->prepare('SELECT id, okret_id, numer, planeta_id, wydal_login, powrot_do_utc FROM desanty WHERE aktywny=1 AND powrot_do_utc<=?');
    $q->execute([czas_utc($teraz)]);
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $d) {
        $w_hangarze = desant_okret_przy((int) $d['okret_id'], (int) $d['planeta_id'], czas_z_utc($d['powrot_do_utc']));
        $u = $db->prepare($w_hangarze ? 'UPDATE desanty SET aktywny=NULL, zakonczono_utc=powrot_do_utc WHERE id=? AND aktywny=1'
            : 'UPDATE desanty SET powrot_od_utc=NULL, powrot_do_utc=NULL WHERE id=? AND aktywny=1 AND powrot_do_utc IS NOT NULL');
        $u->execute([(int) $d['id']]);
        if ($u->rowCount()) desant_powiadom($d, $w_hangarze ? 'jest w hangarze' : 'nie zastał okrętu', $w_hangarze ? 'Oddział wrócił na pokład.' : 'Prom wrócił na lądowisko. Oddział rozbija obóz i czeka.');
    }
}

// Jak desant_domknij, ale błąd trafia tylko do dziennika (nie może zatrzymać ruchu flot).
function desant_domknij_cicho(): void
{
    if (instancja_kod() !== null) return;
    try { desant_domknij(); }
    catch (Throwable $e) { dziennik_bledow('desant: ' . $e->getMessage()); }
}

// Desant dla przeglądarki. Etapy w kolejności, od–do w sekundach uniksowych czasu świata.
function desant_widok(array $u, ?string $rola, array $d, int $teraz): array
{
    $przy = desant_okret_przy((int) $d['okret_id'], (int) $d['planeta_id'], $teraz);
    $lacznosc = desant_lacznosc($d, $teraz, $przy);
    $start = czas_z_utc($d['start_utc']);
    $etapy = []; $t = $start;
    foreach (['hangar' => 'hangar_s', 'dolot' => 'dolot_s', 'przelot' => 'przelot_s', 'atmosfera' => 'atmosfera_s'] as $etap => $pole) {
        if ((int) $d[$pole] > 0) $etapy[] = ['etap' => $etap, 'od' => $t, 'do' => $t += (int) $d[$pole]];
    }
    $ladowanie = czas_z_utc($d['ladowanie_utc']);
    $powrot = $d['powrot_do_utc'] === null ? null : ['od' => czas_z_utc($d['powrot_od_utc']), 'do' => czas_z_utc($d['powrot_do_utc'])];
    return ['id' => (int) $d['id'], 'nazwa' => 'Sentinel ' . (int) $d['numer'], 'numer' => (int) $d['numer'],
        'planeta_id' => (int) $d['planeta_id'], 'planeta' => (string) $d['planeta'], 'przy_okrecie' => $przy, 'lacznosc' => $lacznosc,
        'x' => (float) $d['cel_x'], 'y' => (float) $d['cel_y'], 'start' => $start, 'ladowanie' => $ladowanie, 'etapy' => $etapy,
        'stan' => $teraz < $ladowanie ? 'w_locie' : ($powrot ? 'powrot' : 'na_powierzchni'), 'powrot' => $powrot,
        'oddzial' => $teraz < $ladowanie ? null : oddzial_widok($u, $rola, $d, $lacznosc, $teraz), 'gotowy' => oddzial_gotowy_do_powrotu($d, $teraz),
        // Łączność przez bazę z daleka: konsola pokazuje wtedy powierzchnię planety oddziału, nie planety pod okrętem.
        'widok' => $lacznosc && !$przy ? (desant_planeta((int) $d['planeta_id'])['widok'] ?? null) : null];
}

function desant_lista(array $u, ?string $rola, int $okret, int $teraz): array
{
    $q = polaczenie_bazy()->prepare('SELECT d.*, p.nazwa AS planeta FROM desanty d
        JOIN mapa_planety p ON p.id=d.planeta_id WHERE d.okret_id=? AND d.aktywny=1 ORDER BY d.numer');
    $q->execute([$okret]);
    return array_map(fn($d) => desant_widok($u, $rola, $d, $teraz), $q->fetchAll(PDO::FETCH_ASSOC));
}

// Okręty z hangarem Sentineli, które konto może oglądać: [id => nazwa]. Pierwszy jest ten, na którym jest postać.
function desant_okrety(array $u): array
{
    $tu = widocznosc_jest_mg($u) ? 0 : desant_okret_postaci($u);
    $q = polaczenie_bazy()->prepare('SELECT o.id, o.nazwa FROM mapa_floty_jednostki j JOIN mapa_obiekty o ON o.id=j.obiekt_id
        WHERE j.sentinel_liczba IS NOT NULL AND o.aktywny=1 ORDER BY (o.id=?) DESC, o.nazwa, o.id');
    $q->execute([$tu]);
    $w = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $o) if (desant_rola($u, (int) $o['id']) !== null) $w[(int) $o['id']] = (string) $o['nazwa'];
    return $w;
}

// Okręt i księżyce dla kuli w konsoli, z tych samych danych co okno mostka (astro_cykl): lon to długość geograficzna (°),
// nad którą ciało teraz jest (orbity leżą w płaszczyźnie równika), r_km to odległość od środka planety. Okręt po locie nad
// współrzędne może być też na północ albo południe od równika (lat), a jego bieżące miejsce kula liczy z `lot` (api/lot_nad.php).
function desant_niebo(array $o, int $teraz): array
{
    $cykl = astro_cykl((string) $o['planeta']);
    [$strona, $r] = przelot_miejsce($o, $teraz) ?? [90.0, (float) $cykl['srednica_km']];
    $dni = ($teraz - $cykl['epoka']) / 86400;
    return ['okret' => ['lon' => round(atm_dl_pod($cykl, (float) $strona, $teraz), 3), 'lat' => round(nad_szer((int) $o['id'], $teraz), 3), 'lot' => nad_okretu((int) $o['id']), 'r_km' => round((float) $r, 1), 'wys_km' => round((float) $r - (float) $cykl['srednica_km'] / 2),
            // Dziób względem kierunku na planetę (°, w płaszczyźnie orbity, dodatni ku wschodowi): obrót okrętu widać na kuli.
            'kurs' => round(floty_kat_roznica((float) $strona + 180, floty_kurs_teraz($o, $teraz)), 2)],
        'ksiezyce' => array_map(fn($k) => ['nazwa' => (string) $k['nazwa'], 'r_km' => (float) $k['promien_km'], 'srednica_km' => (float) ($k['srednica_km'] ?: 3000),
            'lon' => round(atm_dl_pod($cykl, (float) $k['faza'] + 360 * $dni / max(0.01, (float) $k['okres_dni']), $teraz), 3)], $cykl['ksiezyce'])];
}

function desant_stan(array $u, int $okret, int $teraz): array
{
    $rola = desant_rola($u, $okret);
    $razem = desant_sentinele($okret);
    if ($rola === null || $razem === null) blad('Nie masz dostępu do hangaru tego okrętu.', 403);
    $o = przelot_jednostka($okret);
    $desanty = desant_lista($u, $rola, $okret, $teraz);
    $odmowa = desant_okret_odmowa($o, $teraz);
    $planeta = $odmowa === null ? desant_planeta((int) $o['planeta_id']) : null;
    unset($planeta['odkrycie']);
    $wynik = ['okret' => ['id' => $okret, 'nazwa' => (string) $o['nazwa']], 'rola' => $rola, 'rozkazy' => $rola !== 'zaloga',
        'odmowa' => $odmowa ?? nad_w_drodze($okret, $teraz) ?? $planeta['odmowa'], 'planeta' => $planeta, 'niebo' => $planeta ? desant_niebo($o, $teraz) : null,
        'nawigacja' => $planeta ? nad_nawigacja($u, $o) : null,
        'sentinele' => ['razem' => $razem, 'w_hangarze' => max(0, $razem - count($desanty))], 'desanty' => $desanty, 'teraz' => $teraz];
    if ($rola !== 'zaloga') {                                       // kogo można wyznaczyć na pierwszego oficera i porucznika
        $zaloga = [];
        foreach (uzytkownicy() as $k) {
            if (($k['rola'] ?? '') === 'mg' || wskazniki_kapitan('okret:' . $okret, $k) || desant_okret_postaci($k) !== $okret) continue;
            $zaloga[] = ['login' => (string) $k['login'], 'postac' => (string) ($k['postac'] ?? $k['login'])];
        }
        $wynik += ['zaloga' => $zaloga] + ($rola === 'zastepca' ? [] : ['zastepca' => desant_zastepca($okret)]);
    }
    return $wynik;
}

function desant_start(array $u, array $we): never
{
    $okret = (int) ($we['okret'] ?? 0);
    desant_wymagaj_rozkazu($u, $okret);
    if (!isset($we['planeta_id'])) blad('Brak planety desantu.');
    $teraz = czas_teraz();
    $db = polaczenie_bazy();
    $db->beginTransaction();
    try {
        // Blokada planety: dwa starty naraz (także z różnych okrętów) nie wybiorą tego samego miejsca.
        $db->prepare('SELECT id FROM mapa_planety WHERE id=? FOR UPDATE')->execute([(int) $we['planeta_id']]);
        $poprzednio = $GLOBALS['blad_wyjatkiem'] ?? false;
        $GLOBALS['blad_wyjatkiem'] = true;                           // odmowa ma wycofać transakcję
        try { [$o, $p, $x, $y, $c] = desant_sprawdz($okret, $we, $teraz); }
        finally { $GLOBALS['blad_wyjatkiem'] = $poprzednio; }
        $q = $db->prepare('SELECT numer FROM desanty WHERE okret_id=? AND aktywny=1');
        $q->execute([$okret]);
        $zajete = array_map('intval', $q->fetchAll(PDO::FETCH_COLUMN));
        $numer = 1;
        while (in_array($numer, $zajete, true)) $numer++;
        if ($numer > (int) desant_sentinele($okret)) throw new BladGry('W hangarze nie ma wolnego Sentinela.', 409);
        // Ziarno powierzchni musi być znane przed lądowaniem (widok podejścia). Zostaje to, które zapisano pierwsze.
        if ($p['odkrycie']) {
            $db->prepare('UPDATE planety_odkrycia SET powierzchnia_ziarno=? WHERE ziarno=? AND powierzchnia_ziarno IS NULL')
                ->execute([random_int(1, 4294967295), (int) $p['odkrycie']['ziarno']]);
        }
        $db->prepare('INSERT INTO desanty (okret_id, numer, planeta_id, cel_x, cel_y, wydal_login, start_utc, hangar_s, dolot_s, przelot_s, atmosfera_s, ladowanie_utc)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')->execute([$okret, $numer, (int) $o['planeta_id'], round($x, 2), round($y, 2), (string) $u['login'],
            czas_utc($teraz), $c['hangar'], $c['dolot'], $c['przelot'], $c['atmosfera'], czas_utc($teraz + $c['razem'])]);
        $db->commit();
    } catch (Throwable $e) {
        if ($db->inTransaction()) $db->rollBack();
        if ($e instanceof BladGry) blad($e->getMessage(), $e->getCode() ?: 400);
        if ($e instanceof PDOException && ($e->errorInfo[1] ?? 0) === 1062) blad('Ten Sentinel właśnie wystartował. Ponów rozkaz.', 409);
        throw $e;
    }
    odpowiedz(['numer' => $numer] + desant_stan($u, $okret, $teraz));
}

function desant_powrot(array $u, array $we): never
{
    $db = polaczenie_bazy();
    $q = $db->prepare('SELECT id, okret_id, planeta_id, cel_x, cel_y, ladowanie_utc, powrot_do_utc FROM desanty WHERE id=? AND aktywny=1');
    $q->execute([(int) ($we['id'] ?? 0)]);
    $d = $q->fetch(PDO::FETCH_ASSOC);
    // Ten sam komunikat dla desantu nieistniejącego i cudzego.
    if (!$d || desant_rola($u, (int) $d['okret_id']) === null) blad('Nie ma takiego desantu.', 404);
    $okret = (int) $d['okret_id'];
    desant_wymagaj_rozkazu($u, $okret);
    $teraz = czas_teraz();
    if (czas_z_utc($d['ladowanie_utc']) > $teraz) blad('Sentinel jeszcze nie wylądował.', 409);
    if ($d['powrot_do_utc'] !== null) blad('Sentinel już wraca na okręt.', 409);
    $o = przelot_jednostka($okret);
    if ($powod = desant_okret_odmowa($o, $teraz) ?? nad_w_drodze($okret, $teraz)) blad($powod, 409);
    if ((int) $o['planeta_id'] !== (int) $d['planeta_id']) blad('Okręt nie jest na orbicie tej planety. Prom nie miałby dokąd wrócić.', 409);
    $p = desant_planeta((int) $d['planeta_id']);                     // powrót jest możliwy także po późniejszym zakazie
    $c = desant_czasy($o, $p['widok'] ?? ['srednica' => 12742], (float) $d['cel_x'], (float) $d['cel_y'], $teraz);
    // Blokada jak przy rozkazach oddziału: nikt nie wyda rozkazu w chwili startu i nikt nie zostanie na planecie.
    oddzial_z_blokada((int) $d['id'], function (array $w) use ($teraz, $c): void {
        if ($w['powrot_do_utc'] !== null) blad('Sentinel już wraca na okręt.', 409);
        if (!oddzial_gotowy_do_powrotu($w, $teraz)) blad('Oddział musi najpierw wrócić pod prom.', 409);
        $db = polaczenie_bazy();
        if (oddzialy_dostepne()) {                                   // zwija trzymany kordon
            if (skany_dostepne()) $db->prepare('DELETE FROM oddzialy_skany WHERE desant_id=? AND czas_utc>?')->execute([(int) $w['id'], czas_utc($teraz)]);   // skany, do których nie doszło
            $db->prepare('DELETE FROM desanty_rozkazy WHERE desant_id=? AND wydano_utc>?')->execute([(int) $w['id'], czas_utc($teraz)]);   // kolejki przepadają
            $db->prepare('UPDATE desanty_rozkazy SET przerwano_utc=? WHERE desant_id=? AND przerwano_utc IS NULL')->execute([czas_utc($teraz), (int) $w['id']]);
        }
        $db->prepare('UPDATE desanty SET powrot_od_utc=?, powrot_do_utc=? WHERE id=?')->execute([czas_utc($teraz), czas_utc($teraz + $c['razem']), (int) $w['id']]);
    });
    odpowiedz(desant_stan($u, $okret, $teraz));
}

function desant_wyznacz_zastepce(array $u, array $we): never
{
    $okret = (int) ($we['okret'] ?? 0);
    if (!in_array(desant_rola($u, $okret), ['mg', 'kapitan'], true)) blad('Pierwszego oficera wyznacza kapitan okrętu.', 403);
    if (desant_sentinele($okret) === null) blad('Ten okręt nie ma hangaru Sentineli.');
    $login = trim((string) ($we['login'] ?? ''));
    $db = polaczenie_bazy();
    if ($login === '') {
        $db->prepare('DELETE FROM okrety_zastepcy WHERE obiekt_id=?')->execute([$okret]);
    } else {
        $kto = null;
        foreach (uzytkownicy() as $k) if (mb_strtolower((string) $k['login']) === mb_strtolower($login)) $kto = $k;
        if (!$kto || ($kto['rola'] ?? '') === 'mg' || desant_okret_postaci($kto) !== $okret) blad('Pierwszym oficerem może być tylko ktoś z załogi na pokładzie.');
        if (wskazniki_kapitan('okret:' . $okret, $kto)) blad('Kapitan nie może być swoim zastępcą.');
        $db->prepare('INSERT INTO okrety_zastepcy (obiekt_id, login, wyznaczyl, zmieniono_utc) VALUES (?, ?, ?, UTC_TIMESTAMP())
            ON DUPLICATE KEY UPDATE login=VALUES(login), wyznaczyl=VALUES(wyznaczyl), zmieniono_utc=VALUES(zmieniono_utc)')
            ->execute([$okret, (string) $kto['login'], (string) $u['login']]);
    }
    odpowiedz(desant_stan($u, $okret, czas_teraz()));
}

function obsluz_desant(string $akcja, bool $post): void
{
    if (!in_array($akcja, ['desant_stan', 'desant_plan', 'desant_start', 'desant_powrot', 'desant_zastepca', 'desant_rozkaz', 'desant_porucznik', 'desant_podziel', 'desant_polacz', 'desant_quest', 'desant_xp_premia', 'mg_desant_zakaz'], true)) return;
    if ($post === in_array($akcja, ['desant_stan', 'desant_plan'], true)) blad('Zła metoda.', 405);
    $u = $akcja === 'mg_desant_zakaz' ? wymagaj_mg() : wymagaj_logowania();
    if (!desant_dostepny()) {
        if ($akcja === 'desant_stan') odpowiedz(['okrety' => []]);   // bez migracji 126 ikona po prostu się nie pojawia
        blad('Zaimportuj SQL/hololink/034_desant.sql.', 503);
    }
    if ($akcja === 'mg_desant_zakaz') {
        $we = wejscie();
        $id = (int) ($we['planeta_id'] ?? 0);
        if (!planeta_widoczna_dla($id, $u)) blad('Nie ma takiej planety.', 404);
        if (empty($we['zakaz'])) polaczenie_bazy()->prepare('DELETE FROM planety_desant_zakaz WHERE planeta_id=?')->execute([$id]);
        else polaczenie_bazy()->prepare('INSERT IGNORE INTO planety_desant_zakaz (planeta_id, ustawil_login, ustawiono_utc) VALUES (?, ?, UTC_TIMESTAMP())')
            ->execute([$id, (string) $u['login']]);
        odpowiedz(['ok' => true, 'zakaz' => desant_zakazany($id)]);
    }
    floty_aktualizuj_ruch();                                         // domyka też loty promów, zanim przesunie okręty
    desant_domknij();
    if ($akcja === 'desant_stan') {
        $okrety = desant_okrety($u);
        $okret = (int) ($_GET['okret'] ?? 0) ?: (int) array_key_first($okrety);
        if (!$okrety) odpowiedz(['okrety' => []]);
        if (!isset($okrety[$okret])) blad('Nie masz dostępu do hangaru tego okrętu.', 403);
        odpowiedz(['okrety' => array_map(fn($id, $n) => ['id' => $id, 'nazwa' => $n], array_keys($okrety), $okrety)] + desant_stan($u, $okret, czas_teraz()));
    }
    if ($akcja === 'desant_plan') {
        desant_wymagaj_rozkazu($u, (int) ($_GET['okret'] ?? 0));
        [, , $x, $y, $c] = desant_sprawdz((int) ($_GET['okret'] ?? 0), $_GET, czas_teraz());
        odpowiedz(['x' => $x, 'y' => $y, 'czasy' => $c]);
    }
    $we = wejscie();
    if ($akcja === 'desant_start') desant_start($u, $we);
    if ($akcja === 'desant_powrot') desant_powrot($u, $we);
    if (in_array($akcja, ['desant_rozkaz', 'desant_porucznik', 'desant_podziel', 'desant_polacz'], true) && !oddzialy_dostepne()) blad('Zaimportuj SQL/hololink/035_desant_oddzialy.sql.', 503);
    if (in_array($akcja, ['desant_podziel', 'desant_polacz', 'desant_quest', 'desant_xp_premia'], true) && !grupy_dostepne()) blad('Zaimportuj SQL/hololink/041_desant_grupy.sql.', 503);
    if (in_array($akcja, ['desant_quest', 'desant_xp_premia'], true) && !xp_dostepne()) blad('Zaimportuj SQL/hololink/042_oddzialy_xp.sql.', 503);
    if ($akcja === 'desant_rozkaz') oddzial_rozkaz($u, $we);
    if ($akcja === 'desant_porucznik') oddzial_wyznacz_porucznika($u, $we);
    if ($akcja === 'desant_podziel') oddzial_podziel($u, $we);
    if ($akcja === 'desant_polacz') oddzial_polacz($u, $we);
    if ($akcja === 'desant_quest') oddzial_quest($u, $we);
    if ($akcja === 'desant_xp_premia') oddzial_xp_premia($u, $we);
    desant_wyznacz_zastepce($u, $we);
}
